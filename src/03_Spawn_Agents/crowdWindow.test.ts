// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? crowdWindow.ts says where a generated region's crowd window goes as the players walk: a
 * block at a time behind them, straight to where someone stands, never past the map's streets, with the tables the crowd
 * walks it with. These tests hold that on made-up maps (the edges: a map exactly a window across, a map whose streets
 * lie on one line, a map with none) and on seed 1337's real metropolis: the refusals, the corners it may take
 * (streets.ts windowOrigin's own), recentre (windowOrigin's corner for anyone anywhere), follow (a step past FOLLOW and
 * not before, one block per axis, no step back after a step, the player never further than FOLLOW and a stride from
 * the centre while the window can follow, clamped at the map's edge) and packs (the tables the crowd boots with where
 * it boots, the rooms off the window absent, kept for a few corners, frozen, the caller's rooms left alone).
 * What breaks if it is removed? The window could run past the map's streets, step back and forth under a player who
 * stands still, fall behind a player who walks, or hand the crowd rooms it has no lot for, and no test would say.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { CITY } from '../01_Initialize_World/city.ts'
import { packRooms, workplacesAt } from '../01_Initialize_World/interiors.ts'
import { generateLakefront, ZONE } from '../01_Initialize_World/lakefront.ts'
import { packOf } from '../01_Initialize_World/lakefrontPack.ts'
import { regionPlacement } from '../01_Initialize_World/region/placement.ts'
import { lotInWindow, mapStreetGrid, packStreets, SEG, streetGridOf, windowOf, windowOrigin, WINDOW_BLOCKS, WINDOW_GEOMETRY, type StreetGrid } from '../01_Initialize_World/region/streets.ts'
import { packRoutes } from '../01_Initialize_World/region/workplaces.ts'
import { CrowdWindow, FOLLOW, type WindowCorner } from './crowdWindow.ts'

// Vite's `?raw` import, for Node: regionWorld.ts (the visitor's start) imports a module that takes WGSL that way.
registerHooks({
  load(url, context, nextLoad) {
    if (!url.endsWith('.wgsl?raw')) return nextLoad(url, context)
    const text = readFileSync(fileURLToPath(url.slice(0, -'?raw'.length)), 'utf8')
    return { format: 'module', source: `export default ${JSON.stringify(text)}`, shortCircuit: true }
  },
})
const { layoutOf, RegionPlaces, regionStart } = await import('../01_Initialize_World/region/regionWorld.ts')

const P = CITY.pitch
const B = WINDOW_BLOCKS
const SIDE = B * P
const all = SEG.walk | SEG.drive

/** Seed 1337's metropolis: its whole map, its rooms and the window its crowd boots in. */
const METRO = (() => {
  const pack = packOf(generateLakefront(1337, 64), ZONE.metropolis)
  const layout = layoutOf(pack)
  const placement = regionPlacement(pack, layout, 1337)!
  const start = regionStart(pack, layout, new RegionPlaces(pack, layout), placement)
  // The realm's rooms from the placement's lots, as simCore.ts builds them.
  const rooms = workplacesAt(placement.workplaces)
  return { start, rooms, map: mapStreetGrid(pack, layout.offset)!, boot: streetGridOf(pack, layout.offset, start)! }
})()

/** A made-up map S blocks across at street lines (K0, M0), every segment a street unless `fill` says otherwise. */
function madeMap(S: number, K0: number, M0: number, fill: (axis: 'h' | 'v', line: number, along: number) => number = () => all): StreetGrid {
  const h = new Uint8Array((S + 1) * S), v = new Uint8Array((S + 1) * S)
  for (let line = 0; line <= S; line++) for (let a = 0; a < S; a++) { h[line * S + a] = fill('h', line, a); v[line * S + a] = fill('v', line, a) }
  return { originX: K0 * P, originZ: M0 * P, blocks: S, ...WINDOW_GEOMETRY, h, v }
}

/** The window's centre, engine metres. */
const centreOf = (c: WindowCorner) => ({ x: c.k0 * P + SIDE / 2, z: c.m0 * P + SIDE / 2 })

test('a crowd map that is not a whole grid at least a window across, on the pitch, is refused', () => {
  const sound = madeMap(24, 50, 120)
  assert.doesNotThrow(() => new CrowdWindow(sound, null))
  assert.doesNotThrow(() => new CrowdWindow(madeMap(B, 100, 100), null), 'a map exactly a window across')
  assert.throws(() => new CrowdWindow(madeMap(B - 1, 100, 100), null), RangeError, 'a map smaller than the window')
  // A fractional width whose (S + 1) · S still lands on a whole number of segments in floating point.
  const S = 16.12077013859466
  assert.equal((S + 1) * S, 276)
  assert.throws(() => new CrowdWindow({ ...madeMap(B, 0, 0), blocks: S, h: new Uint8Array(276), v: new Uint8Array(276) }, null), RangeError, 'blocks not whole')
  assert.throws(() => new CrowdWindow({ ...sound, h: sound.h.subarray(1) }, null), RangeError, 'h one short')
  assert.throws(() => new CrowdWindow({ ...sound, v: new Uint8Array(sound.v.length + 1) }, null), RangeError, 'v one long')
  assert.throws(() => new CrowdWindow({ ...sound, originX: sound.originX + 13 }, null), RangeError, 'corner off the pitch on x')
  assert.throws(() => new CrowdWindow({ ...sound, originZ: sound.originZ - 20 }, null), RangeError, 'corner off the pitch on z')
  assert.throws(() => new CrowdWindow({ ...sound, blocks: Number.NaN }, null), RangeError, 'blocks NaN')
})

test("the corners the window may take are streets.ts windowOrigin's, at both ends of each axis, on every kind of map", () => {
  const far = [-1e7, -3000, 0, 1e7]
  const maps: [string, StreetGrid, { k0: [number, number]; m0: [number, number] }][] = [
    ['a map larger than the window', madeMap(24, 50, 120), { k0: [50, 58], m0: [120, 128] }],
    ['a map exactly the window', madeMap(B, 100, 100), { k0: [100, 100], m0: [100, 100] }],
    // Its only streets: one north-south line (k = 5) from m = 2 to m = 20. The window cannot move east-west at all.
    ['streets on one line', madeMap(24, 50, 120, (axis, line, a) => (axis === 'v' && line === 5 && a >= 2 && a < 20 ? all : 0)), { k0: [55, 55], m0: [122, 124] }],
    // No street at all: the grid's own square.
    ['no streets', madeMap(20, -10, 7, () => 0), { k0: [-10, -6], m0: [7, 11] }],
    // Streets only in a corner smaller than the window: it starts at their lowest line and stays.
    ['streets in a small corner', madeMap(30, 0, 0, (_axis, line, a) => (line >= 20 && line <= 26 && a >= 20 && a < 26 ? all : 0)), { k0: [20, 20], m0: [20, 20] }],
  ]
  for (const [what, map, bounds] of maps) {
    const w = new CrowdWindow(map, null)
    assert.deepEqual(w.bounds, bounds, what)
    for (const x of far) for (const z of far) {
      const o = windowOrigin(map, { x, z })
      assert.ok(o.k0 >= w.bounds.k0[0] && o.k0 <= w.bounds.k0[1] && o.m0 >= w.bounds.m0[0] && o.m0 <= w.bounds.m0[1], `${what}: windowOrigin at (${x}, ${z}) inside the bounds`)
    }
    assert.ok(Object.isFrozen(w.bounds) && Object.isFrozen(w.bounds.k0) && Object.isFrozen(w.bounds.m0), `${what}: bounds frozen`)
  }
  const metro = new CrowdWindow(METRO.map, METRO.rooms)
  const lo = windowOrigin(METRO.map, { x: -1e9, z: -1e9 }), hi = windowOrigin(METRO.map, { x: 1e9, z: 1e9 })
  assert.deepEqual(metro.bounds, { k0: [lo.k0, hi.k0], m0: [lo.m0, hi.m0] })
  assert.ok(hi.k0 - lo.k0 >= 8 && hi.m0 - lo.m0 >= 8, `the metropolis is room to travel: ${JSON.stringify(metro.bounds)}`)
})

test("recentre is windowOrigin's corner for anyone anywhere, on and off the map", () => {
  const maps = [madeMap(24, 50, 120), madeMap(B, 100, 100), METRO.map, madeMap(24, 50, 120, (axis, line, a) => (axis === 'v' && line === 5 && a >= 2 && a < 20 ? all : 0))]
  for (const map of maps) {
    const w = new CrowdWindow(map, null)
    const x0 = map.originX - 600, x1 = map.originX + map.blocks * P + 600, z0 = map.originZ - 600, z1 = map.originZ + map.blocks * P + 600
    for (let x = x0; x <= x1; x += 17.3) for (let z = z0; z <= z1; z += 61.7) {
      assert.deepEqual(w.recentre({ x, z }), windowOrigin(map, { x, z }), `(${x}, ${z})`)
    }
    // A block's half-way lines (Math.round's ties) and far away.
    for (const x of [map.originX + 20, map.originX + 60, -1e9, 1e9]) for (const z of [map.originZ + 20, map.originZ - 20, -1e9, 1e9]) {
      assert.deepEqual(w.recentre({ x, z }), windowOrigin(map, { x, z }), `(${x}, ${z})`)
    }
  }
  const metro = new CrowdWindow(METRO.map, null)
  const boot = metro.recentre(METRO.start)
  assert.deepEqual(boot, { k0: METRO.boot.originX / P, m0: METRO.boot.originZ / P }, 'the boot window is the start\'s')
})

test('follow steps a block towards players past FOLLOW, not before, one block per axis, and gives back the same corner when it stays', () => {
  const w = new CrowdWindow(madeMap(64, 0, 0), null)
  const at = Object.freeze({ k0: 20, m0: 20, epoch: 3 })
  const c = centreOf(at)
  assert.equal(w.follow(at, c), at, 'at the centre: the same object')
  assert.equal(w.follow(at, { x: c.x + FOLLOW, z: c.z - FOLLOW }), at, 'exactly FOLLOW away: no step')
  assert.equal(w.follow(at, { x: c.x + FOLLOW - 0.01, z: c.z }), at)
  assert.deepEqual(w.follow(at, { x: c.x + FOLLOW + 0.01, z: c.z }), { k0: 21, m0: 20 }, 'east')
  assert.deepEqual(w.follow(at, { x: c.x - FOLLOW - 0.01, z: c.z }), { k0: 19, m0: 20 }, 'west')
  assert.deepEqual(w.follow(at, { x: c.x, z: c.z + FOLLOW + 0.01 }), { k0: 20, m0: 21 }, 'south')
  assert.deepEqual(w.follow(at, { x: c.x, z: c.z - FOLLOW - 0.01 }), { k0: 20, m0: 19 }, 'north')
  assert.deepEqual(w.follow(at, { x: c.x + 500, z: c.z - 900 }), { k0: 21, m0: 19 }, 'far off: still one block per axis')
  const moved = w.follow(at, { x: c.x + 37, z: c.z })
  assert.notEqual(moved, at)
  assert.equal('epoch' in moved, false, 'a new corner carries no epoch of the old window')
  assert.deepEqual(at, { k0: 20, m0: 20, epoch: 3 }, 'the corner given is left alone')
  for (const bad of [{ x: Number.NaN, z: c.z + 100 }, { x: c.x + 100, z: Number.POSITIVE_INFINITY }, { x: Number.NEGATIVE_INFINITY, z: Number.NaN }]) {
    assert.equal(w.follow(at, bad), at, `no step for ${JSON.stringify(bad)}`)
  }
})

test('after a step the players stand past the new centre on the near side, so standing still never steps back', () => {
  const w = new CrowdWindow(madeMap(64, 0, 0), null)
  const at = { k0: 20, m0: 20 }
  const c = centreOf(at)
  for (const off of [36.01, 37, 39.99]) {
    const to = w.follow(at, { x: c.x + off, z: c.z - off })
    assert.deepEqual(to, { k0: 21, m0: 19 })
    const n = centreOf(to)
    const now = { x: c.x + off - n.x, z: c.z - off - n.z }
    assert.ok(now.x < 0 && now.x > -FOLLOW && now.z > 0 && now.z < FOLLOW, `${off}: ${JSON.stringify(now)}`)
    assert.equal(w.follow(to, { x: c.x + off, z: c.z - off }), to, `${off}: standing still, no step back`)
  }
  // Pacing to and fro across the line where it stepped: one step, never back, for as far as a block less the band.
  let here: WindowCorner = at
  let steps = 0
  for (let t = 0; t < 400; t++) {
    const x = c.x + FOLLOW + 2 * Math.sin(t / 7) + 1
    const next = w.follow(here, { x, z: c.z })
    if (next !== here) steps++
    here = next
  }
  assert.equal(steps, 1)
  assert.deepEqual(here, { k0: 21, m0: 20 })
})

test('a player walking the whole map is never further than FOLLOW and a stride from the window centre, until the map ends', () => {
  const map = madeMap(48, -4, 10)
  const w = new CrowdWindow(map, null)
  const stride = 1.4
  for (const [dx, dz] of [[1, 0], [0, 1], [-1, 0], [0, -1], [Math.SQRT1_2, Math.SQRT1_2], [0.6, -0.8]]) {
    const x0 = map.originX + map.blocks * P * (dx < 0 ? 1 : dx > 0 ? 0 : 0.5), z0 = map.originZ + map.blocks * P * (dz < 0 ? 1 : dz > 0 ? 0 : 0.5)
    let at: WindowCorner = w.recentre({ x: x0, z: z0 })
    let back = 0
    const inside = (p: { x: number; z: number }) => p.x >= map.originX && p.x <= map.originX + map.blocks * P && p.z >= map.originZ && p.z <= map.originZ + map.blocks * P
    let p = { x: x0, z: z0 }
    for (let s = 0; inside(p); s++, p = { x: x0 + dx * s * stride, z: z0 + dz * s * stride }) {
      const next = w.follow(at, p)
      if ((next.k0 - at.k0) * dx < 0 || (next.m0 - at.m0) * dz < 0) back++
      assert.ok(Math.abs(next.k0 - at.k0) <= 1 && Math.abs(next.m0 - at.m0) <= 1)
      at = next
      assert.ok(at.k0 >= w.bounds.k0[0] && at.k0 <= w.bounds.k0[1] && at.m0 >= w.bounds.m0[0] && at.m0 <= w.bounds.m0[1], 'inside the bounds')
      const c = centreOf(at)
      // Where the window can still follow along an axis, the player is within FOLLOW and a stride of its centre.
      const freeX = at.k0 > w.bounds.k0[0] && at.k0 < w.bounds.k0[1], freeZ = at.m0 > w.bounds.m0[0] && at.m0 < w.bounds.m0[1]
      if (freeX) assert.ok(Math.abs(p.x - c.x) <= FOLLOW + stride, `(${dx}, ${dz}) step ${s}: x ${p.x - c.x}`)
      if (freeZ) assert.ok(Math.abs(p.z - c.z) <= FOLLOW + stride, `(${dx}, ${dz}) step ${s}: z ${p.z - c.z}`)
    }
    assert.equal(back, 0, `(${dx}, ${dz}): never a step back`)
    // The walk ends at the map's far edge on the axis it left by, with the window at that edge.
    const left = { x: p.x < map.originX ? 0 : p.x > map.originX + map.blocks * P ? 1 : -1, z: p.z < map.originZ ? 0 : p.z > map.originZ + map.blocks * P ? 1 : -1 }
    assert.ok(left.x >= 0 || left.z >= 0)
    if (left.x >= 0) assert.equal(at.k0, w.bounds.k0[left.x], `(${dx}, ${dz}): east-west edge`)
    if (left.z >= 0) assert.equal(at.m0, w.bounds.m0[left.z], `(${dx}, ${dz}): north-south edge`)
  }
})

test("follow stops at the map's edge: past it, the same corner", () => {
  const w = new CrowdWindow(madeMap(24, 50, 120), null)
  const ne = { k0: w.bounds.k0[1], m0: w.bounds.m0[0] }
  const c = centreOf(ne)
  assert.equal(w.follow(ne, { x: c.x + 900, z: c.z - 900 }), ne, 'east and north at their ends')
  assert.deepEqual(w.follow(ne, { x: c.x + 900, z: c.z + 900 }), { k0: ne.k0, m0: ne.m0 + 1 }, 'south still free')
  const exact = new CrowdWindow(madeMap(B, 100, 100), null)
  const only = { k0: 100, m0: 100 }
  for (const p of [{ x: 0, z: 0 }, { x: 1e6, z: -1e6 }, centreOf(only)]) assert.equal(exact.follow(only, p), only, 'a map one window across never moves it')
  // A window standing outside the bounds (as no planner puts it) is brought back in a block at a time, never past.
  const outside = { k0: w.bounds.k0[1] + 3, m0: w.bounds.m0[0] }
  assert.deepEqual(w.follow(outside, centreOf(outside)), { k0: w.bounds.k0[1], m0: w.bounds.m0[0] })
})

test('packs are the tables the crowd boots with where it boots, and the rooms off the window are absent', () => {
  const w = new CrowdWindow(METRO.map, METRO.rooms)
  const boot = { k0: METRO.boot.originX / P, m0: METRO.boot.originZ / P }
  const p = w.packs(boot)
  assert.deepEqual(p.grid, METRO.boot, 'the boot window is the map\'s window where it stands')
  // crowdHost.ts and crowdSim.ts build the crowd's own tables this way from the boot window.
  assert.deepEqual(p.streets, packStreets(METRO.boot))
  assert.deepEqual(p.rooms, packRooms(METRO.rooms, undefined, (room) => lotInWindow(METRO.boot, room.k, room.m)))
  assert.deepEqual(p.routes, packRoutes(METRO.rooms, METRO.boot))
  let absent = 0
  METRO.rooms.forEach((room, r) => { if (!lotInWindow(METRO.boot, room.k, room.m)) absent |= 1 << r })
  assert.equal(p.absent, absent)
  assert.ok(absent !== 0 && absent !== (1 << METRO.rooms.length) - 1, `some rooms on the boot window and some off it: ${absent.toString(2)}`)
  // Across the whole map: every corner's tables are its window's, and every room is on some window.
  let seen = 0
  for (let k0 = w.bounds.k0[0]; k0 <= w.bounds.k0[1]; k0 += 3) for (let m0 = w.bounds.m0[0]; m0 <= w.bounds.m0[1]; m0 += 3) {
    const q = w.packs({ k0, m0 })
    const g = windowOf(METRO.map, k0, m0)
    assert.deepEqual(q.grid, g)
    assert.deepEqual(q.streets, packStreets(g))
    let off = 0
    METRO.rooms.forEach((room, r) => { if (!lotInWindow(g, room.k, room.m)) off |= 1 << r })
    assert.equal(q.absent, off, `(${k0}, ${m0})`)
    assert.ok(q.absent >= 0, 'absent is unsigned')
    seen |= ~q.absent & ((1 << METRO.rooms.length) - 1)
  }
  assert.equal(seen, (1 << METRO.rooms.length) - 1, 'every room stands on some window')
})

test('packs with no rooms carry no rooms or routes, and absent is 0', () => {
  for (const rooms of [null, []]) {
    const p = new CrowdWindow(madeMap(24, 50, 120), rooms).packs({ k0: 52, m0: 121 })
    assert.equal('rooms' in p, false)
    assert.equal('routes' in p, false)
    assert.equal(p.absent, 0)
    assert.deepEqual(p.streets, packStreets(windowOf(madeMap(24, 50, 120), 52, 121)))
  }
})

test("packs are kept for the last few corners, frozen, and the caller's rooms are copied, not frozen", () => {
  const rooms = [...METRO.rooms]
  const w = new CrowdWindow(METRO.map, rooms)
  assert.ok(Object.isFrozen(w.rooms))
  assert.notEqual(w.rooms, rooms)
  rooms.push(rooms[0])
  assert.equal(rooms.length, METRO.rooms.length + 1, "the caller's array still takes a push")
  assert.equal(w.rooms.length, METRO.rooms.length, 'the window keeps the rooms it was given')
  const [k, m] = [w.bounds.k0[0], w.bounds.m0[0]]
  const first = w.packs({ k0: k, m0: m })
  assert.ok(Object.isFrozen(first))
  assert.equal(w.packs({ k0: k, m0: m }), first, 'asked again: the same tables')
  assert.equal(w.packs(Object.freeze({ k0: k, m0: m, epoch: 9 }) as WindowCorner), first, 'a stamped corner is the same corner')
  for (let i = 1; i <= 7; i++) w.packs({ k0: k + (i % 3), m0: m + Math.floor(i / 3) + 1 })
  assert.equal(w.packs({ k0: k, m0: m }), first, 'eight corners kept')
  for (let i = 1; i <= 8; i++) w.packs({ k0: k + 4, m0: m + i })
  const again = w.packs({ k0: k, m0: m })
  assert.notEqual(again, first, 'a corner not asked for in eight others is packed afresh')
  assert.deepEqual(again, first, 'to the same tables')
})
