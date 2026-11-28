// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? The painted light (paintedLight.ts) is the only light a lite phone's region has after
 * dark, and a picture baked from numbers can be wrong in ways only a night walk would show: a pool beside its lamp
 * instead of under its head, a frontage lighting the inside of its own building, a dark seam round a room's glass or at
 * a facade's foot where a wall falls between two texels, a room's floor in the channel the real fixtures switch off,
 * light painted past the picture's edge as far as the ground goes. These tests hold the picture to what stands on the
 * map, first on small made-up scenes where every texel can be worked out from the laws (poolAt, spillAt), then on the
 * generated map exactly as the page builds it: every lamp of the whole map over a lit pool, every room, shop and home
 * lit inside, nothing painted at the picture's edge, the pools within a stated distance of the exact law everywhere,
 * and the pools, the spill and the floors each in the channel the materials read (regionWorld.ts paintedGlow).
 * What breaks if it is removed? A change to the bake could leave the phone's streets dark again, or light them where
 * nothing stands, and only a phone at night would show it.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { ClampToEdgeWrapping, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RGBAFormat, UnsignedByteType, Vector2, type MeshStandardNodeMaterial } from 'three/webgpu'
import { uniform } from 'three/tsl'
import { CITY } from '../city.ts'
import { LAMP, lampHead } from '../cityLights.ts'
import { FbmSet } from '../fbmTexture.ts'
import { ROOM, toLocal, toWorld } from '../interiors.ts'
import { ZONE, generateLakefront, type Zone } from '../lakefront.ts'
import { WALK_BLOCKS, packOf } from '../lakefrontPack.ts'
import type { Pt } from './clip.ts'
import { PAINT_MARGIN, PAINT_MAX_BLOCKS, PAINT_TEXEL, POOL, SPILL, bakePaintedLight, paintAt, paintGrid, poolAt, spillAt, type PaintInput, type PaintedLight } from './paintedLight.ts'
import { regionPlacement } from './placement.ts'
import { SEG, WINDOW_BLOCKS, hSeg, mapStreetGrid, streetGridOf, vSeg, windowFurniture } from './streets.ts'

// Vite's `?raw` import, for Node: regionWorld.ts imports a module that takes WGSL that way.
registerHooks({
  load(url, context, nextLoad) {
    if (!url.endsWith('.wgsl?raw')) return nextLoad(url, context)
    const text = readFileSync(fileURLToPath(url.slice(0, -'?raw'.length)), 'utf8')
    return { format: 'module', source: `export default ${JSON.stringify(text)}`, shortCircuit: true }
  },
})
const { PAINT_LIGHT, RegionPlaces, SILL, SURFACE, hollowLots, layoutOf, paintBounds, paintTexture, regionFrontages, regionMeshes, regionStart } = await import('./regionWorld.ts')
const { regionTransit } = await import('./transit.ts')

const P = CITY.pitch
const T = PAINT_TEXEL
const WINDOW = { originX: 2000, originZ: 3000, blocks: WINDOW_BLOCKS }
const EXTENT = WINDOW_BLOCKS * P
const scene = (over: Partial<PaintInput>): PaintInput => ({ window: WINDOW, lamps: [], frontages: [], interiors: [], ...over })
const near = (got: number, want: number, slack: number, what: string): void => assert.ok(Math.abs(got - want) <= slack, `${what}: ${got} is not within ${slack} of ${want}`)
/** Texel (i, j)'s centre, engine metres, and its channel c as 0..1. */
const centreOf = (p: PaintedLight, i: number, j: number): [number, number] => [p.originX + (i + 0.5) * T, p.originZ + (j + 0.5) * T]
const byte = (p: PaintedLight, i: number, j: number, c: number): number => p.data[(j * p.size + i) * 4 + c]
/** Every texel but the dark outermost ring holds round(255 · law(its centre)), give or take one (the tables, the float sums). */
function everyTexel(p: PaintedLight, c: number, law: (x: number, z: number) => number, what: string): void {
  let worst = 0
  for (let j = 1; j < p.size - 1; j++) {
    for (let i = 1; i < p.size - 1; i++) {
      const [x, z] = centreOf(p, i, j)
      const off = Math.abs(byte(p, i, j, c) - Math.round(Math.min(1, law(x, z)) * 255))
      if (off > worst) worst = off
      if (off > 1) assert.fail(`${what}: texel ${i},${j} (${x},${z}) holds ${byte(p, i, j, c)}, the law ${Math.round(law(x, z) * 255)}`)
    }
  }
  assert.ok(worst <= 1, what)
}
/** A rectangle's spill at a place (the law the bake paints): outside, by the distance to it; inside, within `apron` of a wall, by that distance. */
function boxLaw(x: number, z: number, [x0, z0, x1, z1]: readonly [number, number, number, number], apron: number): number {
  const dx = Math.max(x0 - x, 0, x - x1), dz = Math.max(z0 - z, 0, z - z1)
  if (dx > 0 || dz > 0) return spillAt(Math.hypot(dx, dz))
  const inside = Math.min(x - x0, x1 - x, z - z0, z1 - z)
  return inside <= apron ? spillAt(inside) : 0
}
/** A rectangle's ring, counter-clockwise. */
const ringOf = ([x0, z0, x1, z1]: readonly [number, number, number, number]): Pt[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]

test('the picture is its grid and the margin round it, a texel every two metres, and dark where nothing stands', () => {
  const p = bakePaintedLight(scene({}))
  assert.equal(T, 2)
  assert.equal(PAINT_MARGIN % T, 0, 'the margin is whole texels')
  assert.equal(p.size, (EXTENT + 2 * PAINT_MARGIN) / T)
  assert.equal(p.size, 344)
  assert.equal(p.originX, WINDOW.originX - PAINT_MARGIN)
  assert.equal(p.originZ, WINDOW.originZ - PAINT_MARGIN)
  assert.equal(p.data.length, p.size * p.size * 4)
  assert.ok(p.data.every((b) => b === 0), 'an empty grid paints nothing, in any channel')
  assert.deepEqual(paintBounds(WINDOW), { x0: p.originX, z0: p.originZ, x1: p.originX + p.size * T, z1: p.originZ + p.size * T })
})

test('paintGrid: the whole map up to PAINT_MAX_BLOCKS a side, else the window, and nothing without either', () => {
  const map = { blocks: 64 }, big = { blocks: PAINT_MAX_BLOCKS + 16 }, window = { blocks: WINDOW_BLOCKS }
  assert.ok(PAINT_MAX_BLOCKS >= WALK_BLOCKS, 'Lakefront\'s map is painted whole')
  assert.equal(paintGrid(map, window), map)
  assert.equal(paintGrid({ blocks: PAINT_MAX_BLOCKS }, window)?.blocks, PAINT_MAX_BLOCKS)
  assert.equal(paintGrid(big, window), window, 'a map too big paints its window')
  assert.equal(paintGrid(null, window), window, 'no map: the window')
  assert.equal(paintGrid(map, null), map)
  assert.equal(paintGrid(big, null), null, 'a map too big and no window: nothing')
  assert.equal(paintGrid(null, null), null)
})

test('a lamp\'s pool is the light of a point its height up: full under the head, half at 4.5 m, an eighth at 10 m, gone at its reach', () => {
  assert.equal(poolAt(0), 1)
  const law = (d: number): number => (1 + (d * d) / (LAMP.height * LAMP.height)) ** -1.5
  for (const d of [1, 3, 5, 8, POOL.fade]) near(poolAt(d), law(d), 1e-12, `the cosine-cubed law at ${d} m`)
  near(poolAt(4.5), 0.5, 0.01, 'half')
  near(poolAt(10), 0.125, 0.01, 'an eighth')
  for (let d = 0; d < POOL.reach; d += 0.25) assert.ok(poolAt(d) > poolAt(d + 0.25), `it only falls (${d} m)`)
  assert.ok(poolAt(POOL.reach - 0.01) < 1e-6 && poolAt(POOL.reach) === 0 && poolAt(POOL.reach + 5) === 0, 'it ends where it says, without a step')
  // The outermost row of heads stands the kerb's 3.9 m less the arm's reach past the grid's outer street line.
  assert.ok(POOL.fade < POOL.reach && POOL.reach + (3.9 - LAMP.reach) <= PAINT_MARGIN - 2 * T, 'the margin holds the pool of the outermost row of heads, with two texels to spare')
})

test('a lit ground floor\'s spill is the light of a long strip the glazing\'s height, faded to nothing at its reach', () => {
  const strip = (d: number): number => 1 - d / Math.hypot(d, SPILL.height)
  for (const d of [0, 1, 2.5, 4, 6]) near(spillAt(d), strip(d), 1e-12, `the strip's law at ${d} m`)
  for (let d = 0; d < SPILL.reach; d += 0.25) assert.ok(spillAt(d) > spillAt(d + 0.25), `it only falls (${d} m)`)
  assert.ok(spillAt(SPILL.reach - 0.01) < 1e-4 && spillAt(SPILL.reach) === 0 && spillAt(SPILL.reach + 3) === 0 && spillAt(Number.NaN) === 0, 'it ends where it says')
})

test('a lamp paints its pool under its head, every texel by the law', () => {
  // A lamp on the south kerb of an east-west street, its arm reaching north over the road (windowFurniture's yaw).
  const lamp: [number, number, number] = [2210, 3203.9, Math.PI]
  const [hx, , hz] = lampHead(lamp)
  near(hz, 3202.5, 1e-9, 'the head hangs 1.4 m toward the street')
  const p = bakePaintedLight(scene({ lamps: [lamp] }))
  everyTexel(p, 0, (x, z) => poolAt(Math.hypot(x - hx, z - hz)), 'the pool')
  for (const c of [1, 2, 3]) assert.ok(p.data.every((b, i) => i % 4 !== c || b === 0), `a lamp paints the pools' channel alone (channel ${c})`)
  assert.ok(paintAt(p, hx, hz)[0] > paintAt(p, lamp[0], lamp[1])[0], 'the pool is under the head, not under the pole')
  // Read through the filter, along and across the street: within 0.05 of the law at the place itself (a texel every
  // two metres rounds the pool's shoulder a little).
  for (const d of [2, 4, 6, 8, 12]) {
    near(paintAt(p, hx + d, hz)[0], poolAt(d), 0.05, `${d} m along the street`)
    near(paintAt(p, hx, hz - d)[0], poolAt(d), 0.05, `${d} m across it`)
  }
  assert.equal(paintAt(p, hx + POOL.reach + 2 * T, hz)[0], 0, 'nothing past its reach')
  assert.equal(paintAt(p, hx, hz - POOL.reach - 2 * T)[0], 0)
  // Wherever the head falls between texel centres, the filter reads it bright: about the law at the half-diagonal of a
  // texel, at worst. 1,024 phases, a sixteenth of a metre apart along each axis: four bakes of 256 lamps 36 m apart, so
  // no two pools meet (POOL.reach 16), each at lamp's phase on the grid plus its own.
  assert.ok(36 > 2 * POOL.reach, 'the lamps\' pools do not meet')
  let dimmest = 1, phases = 0
  for (let qa = 0; qa < 2; qa++) {
    for (let qb = 0; qb < 2; qb++) {
      const lamps: [number, number, number][] = []
      for (let a = 0; a < 16; a++) for (let b = 0; b < 16; b++) lamps.push([2030 + 36 * a + ((2 * a + qa) * T) / 32, 3033.9 + 36 * b + ((2 * b + qb) * T) / 32, Math.PI])
      const many = bakePaintedLight(scene({ lamps }))
      for (const l of lamps) { const [mx, , mz] = lampHead(l); dimmest = Math.min(dimmest, paintAt(many, mx, mz)[0]); phases++ }
    }
  }
  assert.equal(phases, 1024)
  assert.ok(dimmest > poolAt((T * Math.SQRT2) / 2) - 2 / 255 && dimmest > 0.91, `the dimmest head over 1,024 phases reads ${dimmest}`)
})

test('two pools that meet brighten each other and never pass full', () => {
  // The two lamps facing each other across a street: heads 5 m apart.
  const south: [number, number, number] = [2210, 3203.9, Math.PI], north: [number, number, number] = [2210, 3196.1, 0]
  const one = bakePaintedLight(scene({ lamps: [south] })), other = bakePaintedLight(scene({ lamps: [north] }))
  const both = bakePaintedLight(scene({ lamps: [south, north] }))
  const mid = paintAt(both, 2210, 3200)[0]
  assert.ok(mid > paintAt(one, 2210, 3200)[0] + 0.1, 'the road between two heads is brighter than under one')
  // Screened, texel by texel: 1 − (1 − a)(1 − b), not their sum (which would pass full where two pools of a half meet).
  let screened = 0
  for (let i = 0; i < both.data.length; i += 4) {
    const a = one.data[i] / 255, b = other.data[i] / 255
    if (a === 0 && b === 0) { assert.equal(both.data[i], 0); continue }
    near(both.data[i] / 255, 1 - (1 - a) * (1 - b), 1.5 / 255, `texel ${i / 4}`)
    if (a > 0.3 && b > 0.3) screened++
  }
  assert.ok(screened > 8, `the two pools overlap where both are bright (${screened} texels), so the screen is tested`)
  // Twelve lamps on one spot still read full, not past it (a byte cannot, but the sum must not wrap either).
  const many = bakePaintedLight(scene({ lamps: Array.from({ length: 12 }, () => south) }))
  near(paintAt(many, 2210, 3202.5)[0], 1, 0.01, 'twelve pools on one spot')
  // The order the lamps come in does not change the picture beyond a byte's rounding.
  const swapped = bakePaintedLight(scene({ lamps: [north, south] }))
  assert.ok(both.data.every((b, i) => Math.abs(b - swapped.data[i]) <= 1))
})

test('a frontage spills light on the ground before it and a texel into its own solid, never further in, whichever way its ring is wound', () => {
  // A building 20 m square: its walls fall midway between two texel centres.
  const rect = [2100, 3100, 2120, 3120] as const
  const ccw = ringOf(rect), cw = [...ccw].reverse()
  const a = bakePaintedLight(scene({ frontages: [ccw] })), b = bakePaintedLight(scene({ frontages: [cw] }))
  assert.deepEqual(a.data, b.data, 'the winding does not matter')
  everyTexel(a, 1, (x, z) => boxLaw(x, z, rect, T), 'the spill')
  for (const c of [0, 2, 3]) assert.ok(a.data.every((v, i) => i % 4 !== c || v === 0), `a frontage paints the spill's channel alone (channel ${c})`)
  // Before the middle of each wall, by the distance from it, read through the filter (at its very foot: the next test).
  for (const d of [1.5, 3.5, 5.5]) {
    const want = spillAt(d)
    for (const [x, z] of [[2110, 3100 - d], [2110, 3120 + d], [2100 - d, 3110], [2120 + d, 3110]]) near(paintAt(a, x, z)[1], want, 0.03, `${d} m before a wall`)
  }
  assert.ok(paintAt(a, 2110, 3098)[1] > paintAt(a, 2110, 3095)[1] && paintAt(a, 2110, 3095)[1] > paintAt(a, 2110, 3092)[1], 'it falls off with the distance')
  assert.equal(paintAt(a, 2110, 3100 - SPILL.reach - 2 * T)[1], 0, 'and ends at its reach')
  // Inside, nothing two texels or more from every wall: the apron lies under the facade's foot alone.
  for (let x = rect[0] + 2 * T; x <= rect[2] - 2 * T; x += 0.5) for (let z = rect[1] + 2 * T; z <= rect[3] - 2 * T; z += 0.5) assert.equal(paintAt(a, x, z)[1], 0, `nothing inside at ${x},${z}`)
  // A convex corner is rounded by its two walls: the diagonal reads by its distance from the corner.
  near(paintAt(a, 2122.5, 3122.5)[1], spillAt(Math.hypot(2.5, 2.5)), 0.03, 'off a corner')
})

test('a facade\'s foot is lit near the law wherever its wall falls between two texel centres', () => {
  // A building 20 m by 12 m, moved an eighth of a metre at a time across two texels: 0.25 m before the middle of each
  // wall the filter reads 0.74 or more, against the law's 0.94 there, never the dark band a texel behind the wall would
  // leave (0.07).
  let dimmest = 1
  for (let k = 0; k < 16; k++) {
    const s = (k * T) / 16
    const rect = [2100 + s, 3100 + s, 2120 + s, 3112 + s] as const
    const p = bakePaintedLight(scene({ frontages: [ringOf(rect)] }))
    const cx = (rect[0] + rect[2]) / 2, cz = (rect[1] + rect[3]) / 2
    for (const [x, z] of [[cx, rect[1] - 0.25], [cx, rect[3] + 0.25], [rect[0] - 0.25, cz], [rect[2] + 0.25, cz]]) dimmest = Math.min(dimmest, paintAt(p, x, z)[1])
  }
  assert.ok(dimmest >= 0.74, `the dimmest facade foot over 16 phases reads ${dimmest} (the law: ${spillAt(0.25)})`)
})

test('a frontage that is not a rectangle square to the axes is lit wall by wall, by the same law', () => {
  // An L, wound clockwise, and a square turned an eighth of a turn.
  const ell: Pt[] = [[2100, 3100], [2100, 3130], [2110, 3130], [2110, 3110], [2130, 3110], [2130, 3100]]
  const turned: Pt[] = [[2200, 3180], [2215, 3195], [2200, 3210], [2185, 3195]]
  const p = bakePaintedLight(scene({ frontages: [ell, turned] }))
  // The law, wall by wall: on a wall's outer side by the distance to it; behind it, within a texel, by that distance.
  const wallsOf = (r: Pt[]) => {
    let s2 = 0
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) s2 += r[j][0] * r[i][1] - r[i][0] * r[j][1]
    return r.map((a, k) => {
      const b = r[(k + 1) % r.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / len, uz = (b[1] - a[1]) / len
      // The solid is on the left of a counter-clockwise ring's edges: the outer normal is the right-hand one.
      return { a, ux, uz, len, nx: s2 > 0 ? uz : -uz, nz: s2 > 0 ? -ux : ux }
    })
  }
  const walls = [...wallsOf(ell), ...wallsOf(turned)]
  const law = (x: number, z: number): number => {
    let best = 0
    for (const w of walls) {
      const px = x - w.a[0], pz = z - w.a[1], out = px * w.nx + pz * w.nz
      const t = Math.min(w.len, Math.max(0, px * w.ux + pz * w.uz)), d = Math.hypot(px - w.ux * t, pz - w.uz * t)
      if (out < -T || (out < 0 && d > T)) continue
      best = Math.max(best, spillAt(d))
    }
    return best
  }
  everyTexel(p, 1, law, 'the spill of an L and a turned square')
  // The inside corner of the L is lit from both its walls, the ground between its arms by the nearer.
  near(paintAt(p, 2113, 3113)[1], spillAt(3), 0.04, 'in the L\'s inside corner')
  assert.equal(paintAt(p, 2104.5, 3120)[1], 0, 'nothing inside the L\'s arm two texels from its walls')
  // A rectangle square to the axes is lit as its four walls one by one would light it: given with a fifth corner on a
  // wall (so it is not taken as a rectangle), it paints the same bytes, give or take one.
  const rect = [2300, 3300, 2318, 3311] as const
  const four = bakePaintedLight(scene({ frontages: [ringOf(rect)] }))
  const five = bakePaintedLight(scene({ frontages: [[[2300, 3300], [2309, 3300], [2318, 3300], [2318, 3311], [2300, 3311]]] }))
  let differ = 0
  for (let i = 1; i < four.data.length; i += 4) { assert.ok(Math.abs(four.data[i] - five.data[i]) <= 1, `texel ${(i - 1) / 4}`); if (four.data[i] !== five.data[i]) differ++ }
  assert.ok(four.data.some((v) => v > 0) && differ < 10, `${differ} texels a byte apart`)
})

test('a lit lot paints its floor inside the glass, by whether real fixtures hang there, and spills through its glass', () => {
  const room = { cx: 2000 + 2.5 * P, cz: 3000 + 3.5 * P, fixtures: true }, shop = { cx: 2000 + 5.5 * P, cz: 3000 + 3.5 * P, fixtures: false }
  const p = bakePaintedLight(scene({ interiors: [room, shop] }))
  const h = CITY.lotHalf
  assert.deepEqual(paintAt(p, room.cx, room.cz).slice(2), [1, 0], 'a workplace\'s floor is in the channel the fixtures switch off')
  assert.deepEqual(paintAt(p, shop.cx, shop.cz).slice(2), [0, 1], 'a shop\'s or a home\'s is always shown')
  for (const lot of [room, shop]) {
    const c = lot.fixtures ? 2 : 3
    // Every texel: the floor falls to nothing over the last texel before the glass's outer face.
    everyTexel(p, c, (x, z) => (Math.hypot(x - lot.cx, z - lot.cz) < 2 * P ? Math.min(1, Math.max(0, (h - Math.max(Math.abs(x - lot.cx), Math.abs(z - lot.cz))) / T)) : 0), `the floor of the lot at ${lot.cx},${lot.cz}`)
    assert.equal(paintAt(p, lot.cx + h - ROOM.wall - 1.5, lot.cz - h + ROOM.wall + 1.5)[c], 1, 'lit to the glass')
    for (const [x, z] of [[lot.cx + h + 0.01, lot.cz], [lot.cx - h - 0.01, lot.cz], [lot.cx, lot.cz + h + 0.01], [lot.cx, lot.cz - h - 0.01]]) assert.equal(paintAt(p, x, z)[c], 0, `no floor light past the glass (${x},${z})`)
    assert.equal(paintAt(p, lot.cx, lot.cz)[1], 0, 'no spill inside the lot')
    near(paintAt(p, lot.cx + h + 2.5, lot.cz)[1], spillAt(2.5), 0.03, 'the glass spills on the forecourt')
    assert.equal(paintAt(p, lot.cx, lot.cz)[0], 0)
  }
})

test('no dark seam runs round a lot\'s glass: the floor\'s light hands over to the spill\'s', () => {
  // A lot's glass lies on texel centres (the lots' grid and PAINT_MARGIN keep it there), and that texel takes the
  // glass's spill: across it the light a surface takes (paintedGlow: the floor's gain on its channel, the spill's on
  // green) never dips below four fifths of the lower of its two sides, 11 m and 14 m from the lot's middle.
  const room = { cx: 2000 + 2.5 * P, cz: 3000 + 3.5 * P, fixtures: true }, shop = { cx: 2000 + 5.5 * P, cz: 3000 + 3.5 * P, fixtures: false }
  const p = bakePaintedLight(scene({ interiors: [room, shop] }))
  for (const lot of [room, shop]) {
    near((((lot.cx + CITY.lotHalf - p.originX) / T - 0.5) % 1 + 1) % 1, 0, 1e-9, 'the glass on a texel centre')
    const c = lot.fixtures ? 2 : 3
    for (const [ux, uz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const light = (d: number): number => { const v = paintAt(p, lot.cx + ux * d, lot.cz + uz * d); return PAINT_LIGHT.floor.gain * v[c] + PAINT_LIGHT.spill.gain * v[1] }
      const floor = 0.8 * Math.min(light(11), light(14))
      assert.ok(floor > 0.25, `both sides are lit (${light(11)}, ${light(14)})`)
      for (let d = 11; d <= 14; d += 0.125) assert.ok(light(d) >= floor, `the lot at ${lot.cx},${lot.cz}, ${d} m out along ${ux},${uz}: ${light(d)} against ${floor}`)
    }
  }
})

test('a workplace\'s floor takes no spill and no floor paint while its real fixtures are lit, and its doorway hands the spill back without an edge', () => {
  // The glass's texel takes its full spill, and the filter carries it up to a texel into the room: three quarters of it
  // at the glass's inner face, more in a corner. Under real fixtures that band would be a painted rim along the inside
  // of the glass, so the pavement of a workplace's floor (its `fixtures`, 1: regionWorld.ts paintedGlow) drops it with
  // the floor's own paint while they are lit, and takes both while they are off. (A lamp's pool still reaches in
  // through the glass, as a real lamp's light would: no lamp stands in this scene.) The sum below is the shader's,
  // copied: the next test holds the shader to it, and the geometry to the `fixtures` used here.
  const room = { cx: 2000 + 2.5 * P, cz: 3000 + 3.5 * P, fixtures: true }
  const p = bakePaintedLight(scene({ interiors: [room] }))
  const face = CITY.lotHalf - ROOM.wall
  assert.ok(paintAt(p, room.cx + face, room.cz)[1] > 0.7 && paintAt(p, room.cx + face, room.cz + face)[1] > 0.9, 'the band is there')
  // paintedGlow's sum for the spill and the floors, as the pavement takes it (no pool lies in this scene).
  const glow = (v: number[], floors: number, fixtures: number): number => PAINT_LIGHT.spill.gain * v[1] * (1 - (1 - floors) * fixtures) + PAINT_LIGHT.floor.gain * (v[2] * floors + v[3])
  for (let dx = -face; dx <= face; dx += 0.25) {
    for (let dz = -face; dz <= face; dz += 0.25) {
      const v = paintAt(p, room.cx + dx, room.cz + dz)
      assert.equal(glow(v, 0, 1), 0, `fixtures lit: no paint on the floor at ${dx},${dz}`)
      assert.ok(glow(v, 1, 1) > 0.4, `fixtures off: the paint stands in for them at ${dx},${dz}`)
    }
  }
  // Outside the glass the pavement and the lawn take the spill as baked, whatever the fixtures do.
  for (const d of [0.5, 2.5, 5]) { const v = paintAt(p, room.cx + CITY.lotHalf + d, room.cz); near(glow(v, 0, 0), PAINT_LIGHT.spill.gain * spillAt(d), 0.04, `${d} m out`) }
  // Out through a doorway (here on the glass at +x), no wall stands on the glass's line: the floor's `fixtures` 1
  // meets the forecourt's 0 there. The threshold's patch takes it from 1 on the room's side of the glass wall to 0 on
  // the forecourt's (regionWorld.ts regionMeshes), so with the fixtures lit the light rises across the threshold's
  // half metre and never steps. Without the patch it would step by more than two fifths of the surface's own colour.
  const h = CITY.lotHalf
  const fixturesAt = (u: number, threshold: boolean): number => (u < face ? 1 : u > h ? 0 : threshold ? (h - u) / ROOM.wall : 1)
  const across = (threshold: boolean): number => {
    let worst = 0, last = Number.NaN
    for (let u = h - 3; u <= h + 3 + 1e-9; u += 0.01) {
      const light = glow(paintAt(p, room.cx + u, room.cz), 0, fixturesAt(u, threshold))
      if (Number.isFinite(last)) worst = Math.max(worst, Math.abs(light - last))
      last = light
    }
    return worst
  }
  assert.ok(across(true) < 0.015, `with the threshold the light moves at most ${across(true)} a centimetre`)
  assert.ok(across(false) > 0.4, `without it, a step of ${across(false)}`)
})

test('a lot the picture\'s edge runs through paints no floor at all, never one lit to a line, and its glass still spills inside', () => {
  // A street window's picture (a map too big to paint whole): its edge, PAINT_MARGIN past the window, runs through the
  // lots of the ring of blocks round it.
  const h = CITY.lotHalf, x1 = WINDOW.originX + EXTENT + PAINT_MARGIN
  const straddling = [
    { cx: x1, cz: 3000 + 3.5 * P, fixtures: false },
    { cx: x1 - 6, cz: 3000 + 6.5 * P, fixtures: true },
    { cx: 2000 + 7.5 * P, cz: WINDOW.originZ - PAINT_MARGIN + 4, fixtures: false },
  ]
  const held = { cx: x1 - h, cz: 3000 + 9.5 * P, fixtures: false }
  const p = bakePaintedLight(scene({ interiors: [...straddling, held] }))
  for (const lot of straddling) {
    for (let dx = -h; dx <= h; dx += 0.5) {
      for (let dz = -h; dz <= h; dz += 0.5) {
        const got = paintAt(p, lot.cx + dx, lot.cz + dz)
        assert.deepEqual(got.slice(2), [0, 0], `no floor at ${lot.cx + dx},${lot.cz + dz}`)
      }
    }
  }
  // Its glass on the window's side still lights the pavement before it.
  near(paintAt(p, x1 - h - 2.5, 3000 + 3.5 * P)[1], spillAt(2.5), 0.03, 'the straddling shop\'s glass spills on the window\'s side')
  // A lot the picture holds whole, to its very edge, is lit inside as ever.
  assert.equal(paintAt(p, held.cx, held.cz)[3], 1, 'a lot held to the edge is lit')
  assert.equal(paintAt(p, held.cx + h - ROOM.wall - 3, held.cz)[3], 1, 'to its glass, short of the picture\'s dark edge')
})

test('nothing is painted on the picture\'s outermost texels, whatever stands there', () => {
  // A lamp, a frontage and a lot right on the picture's corner.
  const x = WINDOW.originX - PAINT_MARGIN, z = WINDOW.originZ - PAINT_MARGIN
  const p = bakePaintedLight(scene({ lamps: [[x + 1, z + 1, 0]], frontages: [[[x - 5, z + 3], [x + 5, z + 3], [x + 5, z + 9], [x - 5, z + 9]]], interiors: [{ cx: x + 3, cz: z + 3, fixtures: false }] }))
  for (let i = 0; i < p.size; i++) {
    for (const [tx, tz] of [[i, 0], [i, p.size - 1], [0, i], [p.size - 1, i]]) {
      const o = (tz * p.size + tx) * 4
      assert.deepEqual([...p.data.subarray(o, o + 4)], [0, 0, 0, 0], `texel ${tx},${tz}`)
    }
  }
  assert.ok(paintAt(p, x + 3, z + 3)[0] > 0.5, 'while the texels inside are lit')
  assert.deepEqual(paintAt(p, x - 40, z - 40), [0, 0, 0, 0], 'and a place past the picture reads its dark edge')
  // Something wholly outside the picture is skipped, not wrapped in.
  const far = bakePaintedLight(scene({ lamps: [[x - 200, z - 200, 0], [x + p.size * T + 200, z + 5, 0]], frontages: [[[x - 300, z], [x - 280, z], [x - 280, z + 20], [x - 300, z + 20]], [[x - 300, z], [x - 290, z + 15], [x - 280, z]]], interiors: [{ cx: x - 300, cz: z - 300, fixtures: true }] }))
  assert.ok(far.data.every((b) => b === 0))
})

test('the bake is deterministic and leaves its input alone', () => {
  const input = scene({ lamps: [[2210, 3203.9, Math.PI], [2230, 3203.9, Math.PI]], frontages: [[[2100, 3100], [2120, 3100], [2120, 3120], [2100, 3120]], [[2150, 3150], [2160, 3170], [2140, 3170]]], interiors: [{ cx: 2300, cz: 3300, fixtures: true }] })
  const before = JSON.stringify(input)
  const a = bakePaintedLight(input), b = bakePaintedLight(input)
  assert.deepEqual(a, b)
  assert.equal(JSON.stringify(input), before)
})

// ---------------------------------------------------------------------------------------------------
// The generated map, as the page builds it (engine.ts Engine.create, world.ts buildWorld)

function generated(seed = 1337, zone: Zone = ZONE.metropolis) {
  const pack = packOf(generateLakefront(seed, 64), zone)
  const layout = layoutOf(pack)
  const placement = regionPlacement(pack, layout, seed)
  assert.ok(placement, 'the map has its places')
  const start = regionStart(pack, layout, new RegionPlaces(pack, layout), placement)
  const window = streetGridOf(pack, layout.offset, start)
  const map = mapStreetGrid(pack, layout.offset)
  assert.ok(window && map, 'the start has a street window and the map its grid')
  const grid = paintGrid(map, window)
  assert.equal(grid, map, 'the map is painted whole')
  const hollow = hollowLots(pack, layout, placement.workplaces, placement.shops, placement.homes)
  // The lamps the page draws: the whole map's (world.ts, tiled; the order does not change the picture).
  const lamps = windowFurniture(map, seed).lamps
  const interiors = [...hollow.rooms.map(({ cx, cz }) => ({ cx, cz, fixtures: true })), ...[...hollow.shops, ...hollow.homes].map(({ cx, cz }) => ({ cx, cz, fixtures: false }))]
  const frontages = regionFrontages(hollow.pack, layout, paintBounds(map), SPILL.reach)
  const baking = performance.now()
  const picture = bakePaintedLight({ window: map, lamps, frontages, interiors })
  return { seed, map, window, start, lamps, interiors, frontages, hollow, layout, picture, ms: performance.now() - baking }
}
const METROPOLIS = generated()
const SEVEN = generated(7)

test('the map: every lamp it draws stands over a lit pool, the streets between them are lit, and a street the map does not have is dark', () => {
  const { lamps, picture, start, map } = METROPOLIS
  assert.equal(picture.size, (map.blocks * P + 2 * PAINT_MARGIN) / T)
  assert.equal(picture.size, 1304, 'Lakefront\'s 64 blocks and the margin, a texel every two metres')
  assert.deepEqual([picture.originX, picture.originZ], [map.originX - PAINT_MARGIN, map.originZ - PAINT_MARGIN])
  assert.ok(lamps.length > 20_000, `the map has its lamps (${lamps.length})`)
  let dimmest = 1
  for (const lamp of lamps) {
    const [hx, , hz] = lampHead(lamp)
    dimmest = Math.min(dimmest, paintAt(picture, hx, hz)[0])
  }
  assert.ok(dimmest > 0.9, `the dimmest pool under a head reads ${dimmest}`)
  // The pools are pools, not a wash, and the street between them is lit, not black: the middle of a block, 10 m from
  // the lamp either side of it on this kerb and 11 m from the two across the road, reads between a quarter and a half.
  const lamp = lamps.reduce((best, l) => (Math.hypot(l[0] - start.x, l[1] - start.z) < Math.hypot(best[0] - start.x, best[1] - start.z) ? l : best))
  const [hx, , hz] = lampHead(lamp)
  const alongX = Math.abs(Math.sin(lamp[2])) < 0.5
  // The lamps stand 10 and 30 m into a block: from the first the middle is further on, from the second further back.
  const into = (((alongX ? hx - map.originX : hz - map.originZ) % P) + P) % P
  near(Math.min(Math.abs(into - 10), Math.abs(into - 30)), 0, 1e-6, 'a lamp stands 10 or 30 m into its block')
  const step = into < 20 ? 10 : -10
  const between = alongX ? paintAt(picture, hx + step, hz)[0] : paintAt(picture, hx, hz + step)[0]
  assert.ok(between > 0.25 && between < 0.5 && between < paintAt(picture, hx, hz)[0] - 0.4, `between two lamps reads ${between}`)
  assert.ok(Math.hypot(lamp[0] - start.x, lamp[1] - start.z) < 20, 'a pool is within a lamp\'s spacing of the start')
  // A crossing with all four streets has eight lamps 10 m from its middle: it is lit, everywhere on the map.
  let crossings = 0
  for (let m = 1; m < map.blocks; m++) {
    for (let k = 1; k < map.blocks; k++) {
      if (!(hSeg(map, k - 1, m) & hSeg(map, k, m) & vSeg(map, k, m - 1) & vSeg(map, k, m) & SEG.walk)) continue
      crossings++
      const mid = paintAt(picture, map.originX + k * P, map.originZ + m * P)[0]
      assert.ok(mid > 0.55 && mid < 0.75, `the crossing ${k},${m} reads ${mid}`)
    }
  }
  assert.ok(crossings > 1000, `the map has its crossings (${crossings})`)
  // A street the map does not hold has no lamps and no pools: the middle of every missing east-west segment is dark
  // (the lamps of the segments either side of it stand 30 m off, and the heads of a crossing street 20 m: a pool ends
  // POOL.reach from its head).
  let missing = 0
  for (let m = 0; m <= map.blocks; m++) {
    for (let k = 0; k < map.blocks; k++) {
      if (hSeg(map, k, m) & SEG.walk) continue
      missing++
      assert.equal(paintAt(picture, map.originX + (k + 0.5) * P, map.originZ + m * P)[0], 0, `segment ${k},${m} has no street and no pool`)
    }
  }
  assert.ok(missing > 0, 'the map has streets missing (superblocks, water): the picture follows the map, not the grid')
})

test('the map: the pools are within a stated distance of the exact law everywhere on the streets', () => {
  // 2,000 places along the map's streets, each two texels or more from every building: the picture through the filter
  // against the exact screen of every head's poolAt.
  const { lamps, picture, map, frontages } = METROPOLIS
  const heads = lamps.map((l) => lampHead(l))
  const cell = new Map<string, number[][]>()
  for (const h of heads) { const key = `${Math.floor(h[0] / P)},${Math.floor(h[2] / P)}`; (cell.get(key) ?? cell.set(key, []).get(key)!).push(h) }
  const exact = (x: number, z: number): number => {
    let dark = 1
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const h of cell.get(`${Math.floor(x / P) + a},${Math.floor(z / P) + b}`) ?? []) dark *= 1 - poolAt(Math.hypot(x - h[0], z - h[2]))
    return 1 - dark
  }
  // The frontages' boxes grown by two texels, by the 40 m cells they touch.
  const boxes = new Map<string, number[][]>()
  for (const r of frontages) {
    const xs = r.map((p) => p[0]), zs = r.map((p) => p[1])
    const box = [Math.min(...xs) - 2 * T, Math.min(...zs) - 2 * T, Math.max(...xs) + 2 * T, Math.max(...zs) + 2 * T]
    for (let a = Math.floor(box[0] / P); a <= Math.floor(box[2] / P); a++) for (let c = Math.floor(box[1] / P); c <= Math.floor(box[3] / P); c++) { const key = `${a},${c}`; (boxes.get(key) ?? boxes.set(key, []).get(key)!).push(box) }
  }
  const near2T = (x: number, z: number): boolean => (boxes.get(`${Math.floor(x / P)},${Math.floor(z / P)}`) ?? []).some((b) => x > b[0] && x < b[2] && z > b[1] && z < b[3])
  let seed = 12345
  const random = (): number => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648 }
  let worst = 0, checked = 0
  while (checked < 2000) {
    // A place on a street line, anywhere along it, up to 8 m to either side of its middle.
    const k = Math.floor(random() * (map.blocks + 1)), m = Math.floor(random() * map.blocks), along = random() * P, side = (random() - 0.5) * 16
    const vertical = random() < 0.5
    if (!((vertical ? vSeg(map, k, m) : hSeg(map, m, k)) & SEG.walk)) continue
    const x = vertical ? map.originX + k * P + side : map.originX + m * P + along
    const z = vertical ? map.originZ + m * P + along : map.originZ + k * P + side
    if (near2T(x, z)) continue
    worst = Math.max(worst, Math.abs(paintAt(picture, x, z)[0] - exact(x, z)))
    checked++
  }
  assert.ok(worst <= 0.05, `the pools read within ${worst.toFixed(3)} of the exact law at 2,000 places`)
})

test('the map: every room, shop and home is lit inside, on every seed and region tried, and nothing is painted at the picture\'s edge', () => {
  for (const g of [METROPOLIS, SEVEN, generated(1337, ZONE.northRidge)]) {
    const { interiors, frontages, picture, hollow, map, lamps } = g
    assert.equal(interiors.length, hollow.rooms.length + hollow.shops.length + hollow.homes.length)
    assert.equal(interiors.length, 28, 'all 28 places')
    const kinds = new Set<boolean>()
    for (const lot of interiors) {
      assert.deepEqual(paintAt(picture, lot.cx, lot.cz).slice(2), lot.fixtures ? [1, 0] : [0, 1], `seed ${g.seed}: the lot at ${lot.cx},${lot.cz}`)
      kinds.add(lot.fixtures)
      // The lots' glass lies on texel centres (the header): their grid and the margin keep it there.
      for (const edge of [lot.cx - CITY.lotHalf, lot.cx + CITY.lotHalf]) near((((edge - picture.originX) / T - 0.5) % 1 + 1) % 1, 0, 1e-9, `the glass at x ${edge}`)
      for (const edge of [lot.cz - CITY.lotHalf, lot.cz + CITY.lotHalf]) near((((edge - picture.originZ) / T - 0.5) % 1 + 1) % 1, 0, 1e-9, `the glass at z ${edge}`)
    }
    assert.deepEqual([...kinds].sort(), [false, true], 'a room with fixtures and a shop or home without')
    // Everything the picture paints lies two texels or more inside it: every pool, every frontage's spill, every lot.
    const b = paintBounds(map), inside = (x0: number, z0: number, x1: number, z1: number) => x0 >= b.x0 + 2 * T && z0 >= b.z0 + 2 * T && x1 <= b.x1 - 2 * T && z1 <= b.z1 - 2 * T
    for (const l of lamps) { const [hx, , hz] = lampHead(l); assert.ok(inside(hx - POOL.reach, hz - POOL.reach, hx + POOL.reach, hz + POOL.reach), `the pool at ${hx},${hz}`) }
    for (const r of frontages) {
      const xs = r.map((p) => p[0]), zs = r.map((p) => p[1])
      assert.ok(inside(Math.min(...xs) - SPILL.reach, Math.min(...zs) - SPILL.reach, Math.max(...xs) + SPILL.reach, Math.max(...zs) + SPILL.reach), `the frontage at ${xs[0]},${zs[0]}`)
    }
    for (const lot of interiors) assert.ok(inside(lot.cx - CITY.lotHalf - SPILL.reach, lot.cz - CITY.lotHalf - SPILL.reach, lot.cx + CITY.lotHalf + SPILL.reach, lot.cz + CITY.lotHalf + SPILL.reach), `the lot at ${lot.cx},${lot.cz}`)
    const S = picture.size
    for (let r = 0; r < 3; r++) for (let k = 0; k < S; k++) for (const [x, z] of [[r, k], [S - 1 - r, k], [k, r], [k, S - 1 - r]]) for (let c = 0; c < 4; c++) assert.equal(picture.data[(z * S + x) * 4 + c], 0, `seed ${g.seed}: texel ${x},${z}`)
    // The frontages are the map's buildings, and none of a hollowed lot's.
    assert.ok(frontages.length > 10_000, `the map has its frontages (${frontages.length})`)
    for (const ring of frontages) {
      const cx = ring.reduce((s, p) => s + p[0], 0) / ring.length, cz = ring.reduce((s, p) => s + p[1], 0) / ring.length
      for (const lot of interiors) assert.ok(Math.max(Math.abs(cx - lot.cx), Math.abs(cz - lot.cz)) > CITY.lotHalf - 1e-6 || ring.length !== 4, 'no frontage stands on a hollowed lot')
    }
    // Light reaches the pavement: a fair share of the picture is under some spill, and a fair share under none.
    let lit = 0
    for (let i = 1; i < picture.data.length; i += 4) if (picture.data[i] > 25) lit++
    const share = lit / (S * S)
    assert.ok(share > 0.1 && share < 0.7, `seed ${g.seed}: ${Math.round(share * 100)}% of the picture is under a frontage's spill`)
  }
})

// ---------------------------------------------------------------------------------------------------
// The wiring (regionWorld.ts regionMeshes, world.ts buildWorld, engine.ts Engine.create)

/** The surfaces the painted light lies on, by the mesh's name. */
const PAINTED = ['RegionGround', 'RegionSidewalks', 'RegionSidewalkJunctions', 'RegionRoads', 'RegionRoadJunctions', 'RegionMarkings']

test('the picture is a texture the ground can read at any distance: bytes as baked, filtered, mipmapped, clamped, linear', () => {
  const { picture } = METROPOLIS
  const tex = paintTexture(picture)
  assert.equal(tex.image.data, picture.data, 'the bake\'s own bytes, not a copy')
  assert.deepEqual([tex.image.width, tex.image.height], [picture.size, picture.size])
  assert.deepEqual([tex.format, tex.type, tex.colorSpace], [RGBAFormat, UnsignedByteType, NoColorSpace], 'four channels of linear data: the format the FBM textures have')
  assert.deepEqual([tex.wrapS, tex.wrapT], [ClampToEdgeWrapping, ClampToEdgeWrapping])
  assert.deepEqual([tex.magFilter, tex.minFilter, tex.generateMipmaps], [LinearFilter, LinearMipmapLinearFilter, true], 'a pool a street away is smaller than a pixel')
  assert.ok(tex.version > 0, 'marked for upload')
  // What every device holds for it, a lite phone too: the most a map PAINT_MAX_BLOCKS a side can be, under 9.5 MiB
  // with its mips (Lakefront's: 1304 texels a side, 8.65 MiB).
  const most = (PAINT_MAX_BLOCKS * P + 2 * PAINT_MARGIN) / T
  assert.ok(most * most * 4 * (4 / 3) < 9.5 * 1024 * 1024, `the most a painted map can be: ${most} texels a side and a third again of mips`)
  assert.ok(picture.size <= most)
  assert.ok((picture.data.length * 4) / 3 < 9.5 * 1024 * 1024, `${picture.data.length} bytes and a third again of mips`)
})

test('the region\'s lawn, pavement, asphalt and road markings glow by the picture when handed one, and nothing glows without', () => {
  const { hollow, layout, window: streets, picture } = METROPOLIS
  const fbm = new FbmSet(1, [64])
  const transit = regionTransit(hollow.pack, layout, streets)
  assert.ok(transit.markings.length > 0, 'the window has road markings')
  const paint = { originX: picture.originX, originZ: picture.originZ, size: picture.size, map: paintTexture(picture), night: uniform(1), real: { focus: uniform(new Vector2()), radius: uniform(0) }, floors: uniform(1) }
  const drawn = { ...layout, floors: hollow.floors }
  const lit = new Map(regionMeshes(hollow.pack, drawn, fbm, paint.night, null, transit, paint).meshes.map((m) => [m.name, m.material as MeshStandardNodeMaterial]))
  const dark = new Map(regionMeshes(hollow.pack, drawn, fbm, paint.night, null, transit).meshes.map((m) => [m.name, m.material as MeshStandardNodeMaterial]))
  for (const name of PAINTED) {
    assert.ok(lit.get(name), `${name} is drawn`)
    assert.ok(lit.get(name)!.emissiveNode, `${name} takes the painted light`)
    assert.equal(dark.get(name)!.emissiveNode, null, `${name} without a picture glows by nothing`)
  }
  assert.equal(lit.get('RegionSidewalks'), lit.get('RegionSidewalkJunctions'), 'one pavement material')
  assert.equal(lit.get('RegionRoads'), lit.get('RegionRoadJunctions'), 'one asphalt material')
  // Nothing else is painted: the water, the facades and the rest keep what they had.
  for (const [name, m] of lit) if (!PAINTED.includes(name)) assert.equal(m.emissiveNode === null, dark.get(name)!.emissiveNode === null, `${name} is as it was`)
  // The strengths: each a share of the surface's own colour, the pools the city ground's own.
  assert.deepEqual(PAINT_LIGHT.pool, { color: [1.0, 0.8, 0.55], gain: 0.7 })
  for (const k of ['pool', 'spill', 'floor'] as const) assert.ok(PAINT_LIGHT[k].gain > 0 && PAINT_LIGHT[k].gain <= 1 && PAINT_LIGHT[k].color.every((c) => c > 0 && c <= 1), k)
})

/** Every node a material's nodes reach (three's Node.getChildren): what its shaders read. */
function nodesOf(material: object): object[] {
  const out: object[] = [], seen = new Set<object>()
  const walk = (n: unknown): void => {
    if (!n || typeof n !== 'object' || seen.has(n) || !(n as { isNode?: boolean }).isNode) return
    seen.add(n)
    out.push(n)
    for (const c of (n as { getChildren(): Iterable<unknown> }).getChildren()) walk(c)
  }
  for (const v of Object.values(material)) walk(v)
  return out
}

test('the pavement knows a workplace\'s floor: its vertices carry `fixtures` 1 there and 0 everywhere else, and only its glow reads it', () => {
  const { hollow, layout, window: streets, picture } = METROPOLIS
  const fbm = new FbmSet(1, [64])
  const transit = regionTransit(hollow.pack, layout, streets)
  const floors = uniform(1)
  const paint = { originX: picture.originX, originZ: picture.originZ, size: picture.size, map: paintTexture(picture), night: uniform(1), real: { focus: uniform(new Vector2()), radius: uniform(0) }, floors }
  const drawn = { ...layout, floors: hollow.floors }
  // hollowLots marks a room's own floor, never its forecourt, a shop's or a home's.
  assert.deepEqual(hollow.floors.map((f) => f.fixtures === true), [...hollow.rooms.flatMap(() => [true, false]), ...[...hollow.shops, ...hollow.homes].flatMap(() => [false, false])])
  const lit = regionMeshes(hollow.pack, drawn, fbm, paint.night, null, transit, paint).meshes
  const named = (n: string) => lit.find((m) => m.name === n)!
  const walks = named('RegionSidewalks').geometry, at = walks.getAttribute('position'), fixtures = walks.getAttribute('fixtures')
  assert.ok(fixtures && fixtures.count === at.count, 'one value a vertex')
  const h = CITY.lotHalf, inSquare = (x: number, z: number, c: { cx: number; cz: number }) => Math.abs(x - c.cx) <= h + 1e-6 && Math.abs(z - c.cz) <= h + 1e-6
  const perRoom = new Map(hollow.rooms.map((r) => [r, 0]))
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i), z = at.getZ(i), f = fixtures.getX(i)
    assert.ok(f === 0 || f === 1, `vertex ${i}: ${f}`)
    if (f === 0) continue
    const room = hollow.rooms.find((r) => inSquare(x, z, r))
    assert.ok(room, `vertex ${i} (${x},${z}) is marked and lies on no workplace's floor`)
    perRoom.set(room, perRoom.get(room)! + 1)
    for (const other of [...hollow.shops, ...hollow.homes]) assert.ok(!inSquare(x, z, other), `vertex ${i} is marked on a shop's or a home's floor`)
  }
  // Every room's floor is marked, its four corners too, and every one alike (the same ribbon).
  const counts = [...perRoom.values()]
  assert.ok(counts.length > 0 && counts.every((c) => c >= 4 && c === counts[0]), `marked vertices by room: ${counts}`)
  for (const r of hollow.rooms) {
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      let found = false
      for (let i = 0; i < at.count && !found; i++) found = fixtures.getX(i) === 1 && Math.abs(at.getX(i) - (r.cx + sx * h)) < 1e-4 && Math.abs(at.getZ(i) - (r.cz + sz * h)) < 1e-4
      assert.ok(found, `the room at ${r.cx},${r.cz}: its corner ${sx},${sz} is marked`)
    }
  }
  // Each room's doorway: a sill at the junctions' height, from the glass wall's inner face to SILL past its outer one
  // between the two pieces of the doorway wall, its `fixtures` 1 on the room's side, 0 at the glass's outer face and on
  // past it. Every other junction patch is 0. Its triangles cover it whole, every one facing up.
  const patches = named('RegionSidewalkJunctions').geometry, pat = patches.getAttribute('position'), junctions = patches.getAttribute('fixtures')
  assert.ok(junctions && junctions.count === pat.count)
  const key = (x: number, z: number) => `${x.toFixed(3)},${z.toFixed(3)}`
  const doorway = new Map<string, number>()
  for (const r of hollow.rooms) {
    for (const [u, value] of [[h - ROOM.wall, 1], [h, 0], [h + SILL, 0]] as const) for (const v of [-ROOM.door, ROOM.door]) { const w = toWorld(r, u, v); doorway.set(key(w.x, w.z), value) }
  }
  let corners = 0
  for (let i = 0; i < pat.count; i++) {
    const k = key(pat.getX(i), pat.getZ(i)), f = junctions.getX(i)
    if (doorway.has(k) && Math.abs(pat.getY(i) - SURFACE.sidewalkJunction) < 1e-9) { assert.equal(f, doorway.get(k), `the doorway's corner ${k}`); corners++ } else assert.equal(f, 0, `junction vertex ${i} (${k})`)
  }
  assert.equal(corners, 6 * hollow.rooms.length, 'every room has its sill, six corners each')
  const index = patches.getIndex()!
  for (const r of hollow.rooms) {
    let area = 0, triangles = 0
    for (let t = 0; t < index.count; t += 3) {
      const [a, b, c] = [index.getX(t), index.getX(t + 1), index.getX(t + 2)].map((i) => ({ x: pat.getX(i), z: pat.getZ(i), ...toLocal(r, pat.getX(i), pat.getZ(i)) }))
      if (![a, b, c].every((p) => p.u >= h - ROOM.wall - 1e-6 && p.u <= h + SILL + 1e-6 && Math.abs(p.v) <= ROOM.door + 1e-6)) continue
      const cross = (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z)
      assert.ok(cross > 0, `the room at ${r.cx},${r.cz}: a sill's triangle faces up`)
      area += cross / 2
      triangles++
    }
    assert.equal(triangles, 4, `the room at ${r.cx},${r.cz}: its sill in four triangles`)
    near(area, (ROOM.wall + SILL) * 2 * ROOM.door, 1e-6, `the room at ${r.cx},${r.cz}: its sill covered whole`)
  }
  // Unpainted, the pavement carries no such attribute.
  const dark = regionMeshes(hollow.pack, drawn, fbm, paint.night, null, transit).meshes
  assert.equal(dark.find((m) => m.name === 'RegionSidewalks')!.geometry.getAttribute('fixtures'), undefined)
  // The pavement's glow reads it, with the fixtures' switch; the lawn's, the asphalt's and the markings' do not.
  const reads = (name: string) => nodesOf(named(name).material).some((n) => (n as { _attributeName?: string })._attributeName === 'fixtures')
  assert.ok(reads('RegionSidewalks'), 'the pavement')
  for (const name of ['RegionGround', 'RegionRoads', 'RegionMarkings']) assert.ok(!reads(name), name)
  // And it reads it where the spill is taken: the picture's green times (1 − (1 − floors) · fixtures), found in the
  // pavement's own node graph.
  // (three keeps each operator's result in a VarNode: what it holds is the operator.)
  type Op = { op?: string; aNode?: unknown; bNode?: unknown; components?: string; _attributeName?: string; isVarNode?: boolean; node?: unknown }
  const held = (n: unknown): Op | undefined => { let x = n as Op | undefined; while (x?.isVarNode) x = x.node as Op; return x }
  const graph = nodesOf(named('RegionSidewalks').material).map(held) as Op[]
  const isFixtures = (n: unknown) => held(n)?._attributeName === 'fixtures'
  const isOff = (n: unknown) => held(n)?.op === '-' && held(held(n)!.bNode) === held(floors)
  const share = graph.find((n) => n.op === '*' && ((isFixtures(n.aNode) && isOff(n.bNode)) || (isFixtures(n.bNode) && isOff(n.aNode))))
  const gate = share && graph.find((n) => n.op === '-' && held(n.bNode) === share)
  const gated = gate && graph.find((n) => n.op === '*' && held(n.bNode) === gate)
  assert.ok(gated, 'the spill times one less the fixtures\' share while they are lit')
  // three names a swizzle by xyzw: the picture's green is its y.
  const channels = (nodesOf({ spilt: gated.aNode }) as (Op & { isTextureNode?: boolean })[]).filter((n) => n.components !== undefined && (held(n.node) as { isTextureNode?: boolean } | undefined)?.isTextureNode)
  assert.ok(channels.length > 0 && channels.every((n) => n.components === 'y'), `and what it multiplies is the picture's green alone, the spill (${channels.map((n) => n.components)}): the pools and the floors stay out of it`)
  // The sum, as the shader takes it: the spill times one less the fixtures' share while they are lit (source pins).
  const region = readFileSync(new URL('./regionWorld.ts', import.meta.url), 'utf8').replace(/\s+/g, ' ')
  assert.ok(region.includes('return (base, fixtures) => base.mul(fixtures ? pools.add(spilt.mul(float(1).sub(float(1).sub(paint.floors).mul(fixtures)))).add(floors).mul(shown) : lit)'))
  assert.ok(region.includes("if (glow) m.emissiveNode = glow(colour, attribute('fixtures', 'float') as unknown as F)"))
  assert.ok(region.includes("const floors = vec3(...floor.color).mul(picture.b.mul(paint.floors).add(picture.a).mul(floor.gain))"))
})

test('the world bakes the picture over the grid paintGrid picks and hands it to the region; the engine sends the lit lots (source pins)', () => {
  const read = (p: string): string => readFileSync(new URL(p, import.meta.url), 'utf8').replace(/\s+/g, ' ')
  const world = read('../world.ts'), engine = read('../../07_Execute_Actions/engine.ts'), region = read('./regionWorld.ts')
  // The whole map's lamps, the ones the page draws, when the map is painted (propTiles.test.ts holds every one over its
  // pool on a full and a lite world); a window painted alone takes the window's own (World.sensors), whose pools the
  // window's picture holds whole.
  assert.ok(world.includes('const paintOn = region ? paintGrid(region.map ?? null, region.streets ?? null) : null if (region && paintOn) {'), 'the grid paintGrid picks')
  assert.ok(world.includes('const picture = bakePaintedLight({ window: paintOn, lamps: paintOn === propGrid ? furniture.lamps : sensors.lamps, interiors: region.interiors ?? [], frontages: regionFrontages(region.pack, region.layout, paintBounds(paintOn), SPILL.reach), })'), 'baked from the lamps drawn on it, the lit lots and the frontages round it')
  assert.ok(world.includes('const map = paintTexture(picture) renderer.initTexture(map)'), 'uploaded at boot, not at the first night frame')
  assert.ok(world.includes('paint = { originX: picture.originX, originZ: picture.originZ, size: picture.size, map, night, real: realLight, floors: paintFloors, props: tiled ? { focus: propFocus, reach: propReach } : null, }'), 'with the night, the real light\'s reach, the fixtures\' switch and the props\' focus and reach')
  assert.ok(world.includes('regionMeshes(region.pack, region.layout, fbm, night, matrixMode.globalState, region.transit ?? null, paint)'))
  // The floors under real fixtures show only while those are off; the glow of the city joins the fill only then too.
  assert.ok(world.includes('for (const l of fixtureLights) l.visible = litLamps > 0 paintFloors.value = litLamps > 0 ? 0 : 1'))
  assert.ok(world.includes('if (litLamps === 0 && day < 1) { const glow = (1 - day) / (0.04 + 0.16 * day)'))
  assert.ok(engine.includes('const interiors = hollow ? [...hollow.rooms.map(({ cx, cz }) => ({ cx, cz, fixtures: true })), ...[...hollow.shops, ...hollow.homes].map(({ cx, cz }) => ({ cx, cz, fixtures: false }))] : []'), 'a workplace hangs fixtures, a shop and a home none')
  // The glow is set before rain mode wraps the material (matrixMode.ts multiplies the emissive it finds).
  for (const make of ['groundMaterial(fbm, glow)', 'sidewalkMaterial(fbm, glow)', 'asphaltMaterial(fbm, glow)', 'markingMaterial(glow)']) assert.ok(region.includes(`moded(${make})`), make)
})
