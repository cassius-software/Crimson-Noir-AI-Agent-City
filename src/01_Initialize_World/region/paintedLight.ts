// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? A region's streets are lit by paint wherever no real light reaches them: on a lite boot
 * (an entry-level phone builds no lights at all, world.ts LITE_WORLD), under a headset, and on every other tier past
 * the lamps that tier lights. The procedural city paints its lamp pools from a pixel's place on the grid
 * (materials.ts lampPool): every one of its streets has lamps. A region's map has streets missing, lots turned into
 * rooms and buildings standing wherever the map put them, so its paint is a picture instead: the map's street grid
 * seen from above (paintGrid: the whole map, along every street of which the region's lamps stand, or the street
 * window for a map too big to hold), a texel every PAINT_TEXEL metres, baked once at boot from what really stands there
 * and read by the region's asphalt, pavement and lawn with one texture sample (regionWorld.ts). Three kinds of light, a
 * channel each:
 * - red, the street lamps' pools: the light a lamp's head (cityLights.ts lampHead) throws on the ground under it, by
 *   the law a point of light LAMP.height up obeys, ended at POOL.reach; two pools that meet brighten each other
 *   without ever passing full, so a junction between eight lamps is lit and the middle of a block is not black;
 * - green, the light a lit ground floor spills on the ground before it: every building with shopfronts (the facade's
 *   ground-floor glazing, materials.ts buildingMaterial) and the glass round every room, shop and home. It falls off
 *   as the light of a long lit strip SPILL.height tall does on the ground at its foot, and ends at SPILL.reach;
 * - blue, the floor inside a workplace, under the ceiling its real fixtures hang from (cityLights.ts roomFixtures):
 *   shown only while those are off, so the paint stands in for them and never lies under them;
 * - alpha, the floor inside a shop or a home, whose ceilings show the same lit panels and hang no light at all.
 * Two texels: the picture of a 2.56 km map at a metre a texel would be 27 MB before its mips, too much for a phone, and
 * the light it paints is soft (a pool is 32 m across, a spill 10 m deep), so PAINT_TEXEL is 2 m. Two things would show
 * the coarser texel and are drawn so they do not: the light at a facade's foot (the wall falls anywhere between two
 * texel centres, and the texel behind it would be dark: each frontage's spill runs one texel into its own solid, which
 * no one sees, so whatever the phase the filter reads the foot near the law, at worst about four fifths of it) and the
 * light across a lot's glass (the glass of every lot lies on a texel centre, PAINT_MARGIN and the lots' grid keep it
 * there, and that texel takes both the glass's spill and the floor's edge, so no dark seam runs round a room; the
 * filter carries that spill up to a texel inside, which a workplace's floor drops while its real fixtures are lit,
 * regionWorld.ts paintedGlow).
 * A floor is painted only on a lot the picture holds whole: a lot the picture's edge ran through would be lit to a
 * straight line across the room and dark past it. The map's picture holds every lot; the window's (a map too big)
 * does not hold the lots of the ring of blocks round it. Such a lot's glass still spills on the ground the picture
 * holds, as every frontage's does.
 * Pure: numbers in, bytes out, nothing of three; regionWorld.ts makes the texture and the materials' glow from it.
 * What breaks if it is removed? After dark a lite phone's region is lamp heads and shop windows that light nothing:
 * the streets under them are black, and so is every room.
 */
import { CITY } from '../city.ts'
import { LAMP, lampHead } from '../cityLights.ts'
import type { Pt } from './clip.ts'

/** Metres a texel of the picture covers (the header says why two). */
export const PAINT_TEXEL = 2
/**
 * Metres the picture reaches past its street grid on every side. The lamps of the grid's outer streets stand on both
 * kerbs, so one row of heads is outside it (by the kerb's 3.9 m less the arm's 1.4 m), and a pool ends POOL.reach from
 * its head: this margin holds all of it with two texels to spare, and the picture's outermost texels are written dark
 * whatever stands there (the sampler clamps to them, so nothing is painted past the picture). A whole number of texels,
 * so the grid's lots keep their glass on texel centres (the header).
 */
export const PAINT_MARGIN = 24
/**
 * The most blocks a side whose picture is painted whole (paintGrid): Lakefront's map, 64 (lakefrontPack.ts
 * WALK_BLOCKS), is 1304 texels a side, about 9 MB with its mips on every tier. A bigger map paints its street window.
 */
export const PAINT_MAX_BLOCKS = 64
/**
 * A lamp's pool on the ground: where it starts to fade, m from under the head, and where it ends. Inside `fade` it is
 * the cosine-cubed law of a point of light LAMP.height up (poolAt): half at 4.5 m, an eighth at 10 m. The procedural
 * city's painted pool (materials.ts lampPool) is a narrower bell that leaves its junctions dark; a region's picture can
 * afford the lamp's real spread, because it is baked once and costs a frame nothing.
 */
export const POOL = Object.freeze({ fade: 10, reach: 16 })
/** The spill of a lit ground floor: the glazing's height, m (materials.ts: the shopfront's glass ends at 3.9 m), and how far it reaches. */
export const SPILL = Object.freeze({ height: 3.9, reach: 10 })

/** The picture: RGBA bytes, row by row from the origin toward +z, each row toward +x. */
export interface PaintedLight {
  /** The engine metres of the picture's corner (its first texel's outer corner). */
  originX: number
  originZ: number
  /** Texels per edge. */
  size: number
  /** Red the lamps' pools, green the spill, blue the floors under real fixtures, alpha the floors under none. */
  data: Uint8Array<ArrayBuffer>
}

export interface PaintInput {
  /** The street grid the picture covers (region/streets.ts StreetGrid, paintGrid): its corner, engine metres, and its
   *  blocks per axis. */
  window: { originX: number; originZ: number; blocks: number }
  /** The lamps as the furniture lists them, [x, z, yaw] (streets.ts windowFurniture over that grid). */
  lamps: readonly (readonly [number, number, number])[]
  /** The outer ring of every building whose ground floor is lit glazing, engine metres, wound either way. */
  frontages: readonly (readonly Pt[])[]
  /** The centre of every lot that is a room, a shop or a home (CITY.lotHalf each way, glass all round), and whether
   *  its ceiling hangs real fixtures (a workplace's does: its floor goes to blue; a shop's and a home's go to alpha).
   *  Any lot on the map may come: a lot the picture does not hold whole has no floor painted (see the header). */
  interiors: readonly { cx: number; cz: number; fixtures: boolean }[]
}

/**
 * The street grid a region's picture covers: the whole map's (streets.ts mapStreetGrid), along every street of which
 * the region's lamps stand (world.ts), when it is at most PAINT_MAX_BLOCKS a side; otherwise, or with no map, the
 * street window's. Null with neither.
 */
export function paintGrid<G extends { blocks: number }>(map: G | null, window: G | null): G | null {
  return map && map.blocks <= PAINT_MAX_BLOCKS ? map : window
}

/**
 * A lamp's light on the ground `d` metres from under its head, 1 under it: cos³ of the angle from the vertical (the
 * inverse square of the slant distance times the cosine of incidence), faded to nothing between POOL.fade and
 * POOL.reach.
 */
export function poolAt(d: number): number {
  return poolAtSquare(d * d)
}

/** poolAt by the distance's square: the bake's inner loop, which takes a root only where the pool fades. */
function poolAtSquare(d2: number): number {
  if (d2 >= POOL.reach * POOL.reach) return 0
  const q = 1 + d2 / (LAMP.height * LAMP.height)
  const law = 1 / (q * Math.sqrt(q))
  if (d2 <= POOL.fade * POOL.fade) return law
  const t = (POOL.reach - Math.sqrt(d2)) / (POOL.reach - POOL.fade)
  return law * t * t * (3 - 2 * t)
}

/** poolAtSquare by the square, in steps of 1/POOL_STEPS m² (linear between them: within 1e-5 of the law). */
const POOL_STEPS = 16
const POOL_TABLE = Float64Array.from({ length: POOL.reach * POOL.reach * POOL_STEPS + 2 }, (_, i) => poolAtSquare(i / POOL_STEPS))

/** The light of a long lit strip `height` tall on the ground `d` metres from its foot, 1 at the foot. */
const strip = (d: number, height: number): number => 1 - d / Math.sqrt(d * d + height * height)

/**
 * A lit ground floor's light on the ground `d` metres before its glass, 1 at its foot: the strip's law, faded to
 * nothing over the last 40% of SPILL.reach.
 */
export function spillAt(d: number): number {
  if (!(d < SPILL.reach)) return 0
  const t = Math.min(1, Math.max(0, (SPILL.reach - Math.max(0, d)) / (0.4 * SPILL.reach)))
  return strip(Math.max(0, d), SPILL.height) * t * t * (3 - 2 * t)
}

/** spillAt in steps of 1/SPILL_STEPS m (linear between them: within 1e-4 of the law). */
const SPILL_STEPS = 64
const SPILL_TABLE = Float64Array.from({ length: SPILL.reach * SPILL_STEPS + 2 }, (_, i) => spillAt(i / SPILL_STEPS))

/** Twice a ring's signed area in (x, z): positive when counter-clockwise (the solid on the left of every edge). */
const area2 = (r: readonly Pt[]): number => {
  let s = 0
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += r[j][0] * r[i][1] - r[i][0] * r[j][1]
  return s
}

/**
 * Bakes the picture. Deterministic: the same grid, lamps, frontages and interiors give the same bytes. The cost is
 * about 200 texels a lamp and as many a frontage (Lakefront's map: some 23,000 lamps and 15,600 frontages, every one a
 * rectangle square to the axes), once, at boot: the laws are read from tables (POOL_TABLE, SPILL_TABLE) and a
 * rectangle's four walls are lit in one pass. The pools are summed in floats (two meet by the screen below); the spill
 * and the floors keep their brightest value, so they go to their bytes straight (rounding keeps the order of values).
 */
export function bakePaintedLight(input: PaintInput): PaintedLight {
  const { window: w, lamps, frontages, interiors } = input
  const size = Math.round((w.blocks * CITY.pitch + 2 * PAINT_MARGIN) / PAINT_TEXEL)
  const originX = w.originX - PAINT_MARGIN, originZ = w.originZ - PAINT_MARGIN
  const pools = new Float32Array(size * size)
  const data = new Uint8Array(size * size * 4)
  // The brightest value a texel's channel has been given, as a byte.
  const keep = (i: number, channel: number, v: number): void => {
    const b = Math.round(Math.min(1, v) * 255), o = i * 4 + channel
    if (b > data[o]) data[o] = b
  }
  // A texel's centre along one axis, engine metres, and the texels a span covers (clamped to the picture).
  const centre = (i: number, origin: number): number => origin + (i + 0.5) * PAINT_TEXEL
  const span = (lo: number, hi: number, origin: number): [number, number] => [
    Math.max(0, Math.floor((lo - origin) / PAINT_TEXEL)), Math.min(size - 1, Math.ceil((hi - origin) / PAINT_TEXEL) - 1),
  ]

  // The pools. Each lamp's box of texels, its squared distances along x taken once (the inner loop is the bake's
  // longest: some six million texels on Lakefront's map).
  const reach2 = POOL.reach * POOL.reach
  const across = new Float64Array(Math.ceil((2 * POOL.reach) / PAINT_TEXEL) + 2)
  for (const lamp of lamps) {
    const [hx, , hz] = lampHead(lamp)
    const [x0, x1] = span(hx - POOL.reach, hx + POOL.reach, originX), [z0, z1] = span(hz - POOL.reach, hz + POOL.reach, originZ)
    for (let x = x0; x <= x1; x++) { const dx = centre(x, originX) - hx; across[x - x0] = dx * dx }
    for (let z = z0; z <= z1; z++) {
      const row = z * size, dz = centre(z, originZ) - hz, dz2 = dz * dz
      if (dz2 >= reach2) continue
      for (let x = x0; x <= x1; x++) {
        const d2 = across[x - x0] + dz2
        if (d2 >= reach2) continue
        const f = d2 * POOL_STEPS, i = f | 0, v = POOL_TABLE[i] + (POOL_TABLE[i + 1] - POOL_TABLE[i]) * (f - i)
        // Two pools that meet: 1 − (1 − a)(1 − b), brighter than either and never past full.
        pools[row + x] += (1 - pools[row + x]) * v
      }
    }
  }

  // The spill: before every wall, on the side away from the solid, by the distance to the wall (so a convex corner is
  // rounded by its two walls); the brightest wall wins, since two walls of one frontage light one pavement. A texel on
  // the wall's own line is lit (a lot's glass lies on texel centres: the header). `apron`: how far the light also runs
  // into the solid behind the wall, by the distance to it, as a mirror: a frontage's is a texel, so the filter reads
  // the foot of a facade near the law (about four fifths of it at worst) wherever the wall falls between two texel
  // centres (the solid hides the apron; a place outside a building is nearer some wall of it, whose light is brighter,
  // than the apron of another); a lot's glass has none, because its inside is a floor in plain view.
  const wall = (a: Pt, b: Pt, outLeft: boolean, apron: number): void => {
    const ex = b[0] - a[0], ez = b[1] - a[1], len = Math.hypot(ex, ez)
    if (!(len > 1e-3)) return
    const ux = ex / len, uz = ez / len
    // Left of the edge is (−ez, ex).
    const nx = outLeft ? -uz : uz, nz = outLeft ? ux : -ux
    // The texels that can be lit: within the reach of the wall on its outer side and the apron on its inner, so the box
    // of the wall's ends pushed out along the wall, of those pushed out from it, and of those pushed in.
    const r = SPILL.reach
    const xs = [a[0] - ux * r, b[0] + ux * r, a[0] - ux * r + nx * r, b[0] + ux * r + nx * r, a[0] - nx * apron, b[0] - nx * apron]
    const zs = [a[1] - uz * r, b[1] + uz * r, a[1] - uz * r + nz * r, b[1] + uz * r + nz * r, a[1] - nz * apron, b[1] - nz * apron]
    const [x0, x1] = span(Math.min(...xs), Math.max(...xs), originX), [z0, z1] = span(Math.min(...zs), Math.max(...zs), originZ)
    for (let z = z0; z <= z1; z++) {
      const pz = centre(z, originZ) - a[1], row = z * size
      for (let x = x0; x <= x1; x++) {
        const px = centre(x, originX) - a[0]
        const out = px * nx + pz * nz
        if (out < -apron) continue
        const t = Math.min(len, Math.max(0, px * ux + pz * uz))
        const ox = px - ux * t, oz = pz - uz * t, d2 = ox * ox + oz * oz
        if (d2 >= r * r) continue
        // Behind the wall, only the apron's depth (a texel past the wall's end, behind it, is no nearer than that).
        if (out < 0 && d2 > apron * apron) continue
        const f = Math.sqrt(d2) * SPILL_STEPS, i = f | 0
        const b = ((SPILL_TABLE[i] + (SPILL_TABLE[i + 1] - SPILL_TABLE[i]) * (f - i)) * 255 + 0.5) | 0, o = (row + x) * 4 + 1
        if (b > data[o]) data[o] = b
      }
    }
  }
  // A rectangle square to the axes (every frontage of a generated map, and every lot): its four walls at once. Outside
  // it, the nearest wall whose outer side a texel is on is the rectangle's nearest point, so the brightest of the four
  // is the light at the distance to the rectangle; inside it, the apron's, by the distance to the nearest wall. The
  // same light as the four walls one by one (spillAt falls with the distance), over one box instead of four.
  const box = (x0: number, z0: number, x1: number, z1: number, apron: number): void => {
    const r = SPILL.reach
    const [i0, i1] = span(x0 - r, x1 + r, originX), [j0, j1] = span(z0 - r, z1 + r, originZ)
    for (let j = j0; j <= j1; j++) {
      const z = centre(j, originZ), dz = Math.max(z0 - z, 0, z - z1), inZ = Math.min(z - z0, z1 - z), row = j * size
      if (dz >= r) continue
      for (let i = i0; i <= i1; i++) {
        const x = centre(i, originX), dx = Math.max(x0 - x, 0, x - x1)
        let d: number
        if (dx > 0 || dz > 0) d = dz === 0 ? dx : dx === 0 ? dz : Math.sqrt(dx * dx + dz * dz)
        else {
          // Inside, or on a wall (the light at its foot: a lot's glass lies on texel centres).
          d = Math.min(x - x0, x1 - x, inZ)
          if (d > apron) continue
        }
        if (d >= r) continue
        const f = d * SPILL_STEPS, k = f | 0
        const b = ((SPILL_TABLE[k] + (SPILL_TABLE[k + 1] - SPILL_TABLE[k]) * (f - k)) * 255 + 0.5) | 0, o = (row + i) * 4 + 1
        if (b > data[o]) data[o] = b
      }
    }
  }
  const ring = (r: readonly Pt[], apron: number): void => {
    if (r.length < 3) return
    if (r.length === 4) {
      const xs = r.map((p) => p[0]), zs = r.map((p) => p[1])
      const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs)
      const square = r.every((p, k) => {
        const q = r[(k + 1) % 4]
        return (p[0] === q[0] && p[1] !== q[1]) || (p[1] === q[1] && p[0] !== q[0])
      }) && r.every((p) => (p[0] === x0 || p[0] === x1) && (p[1] === z0 || p[1] === z1))
      if (square && x1 > x0 && z1 > z0) { box(x0, z0, x1, z1, apron); return }
    }
    // Counter-clockwise: the solid is on the left of every edge, so the street is on the right.
    const outLeft = !(area2(r) > 0)
    for (let k = 0; k < r.length; k++) wall(r[k], r[(k + 1) % r.length], outLeft, apron)
  }
  for (const r of frontages) ring(r, PAINT_TEXEL)
  const h = CITY.lotHalf
  for (const { cx, cz } of interiors) ring([[cx - h, cz - h], [cx + h, cz - h], [cx + h, cz + h], [cx - h, cz + h]], 0)

  // The lit floors: inside the glass, falling to nothing over the last texel before its outer face (so the texel on
  // the glass takes its spill alone, and no floor light lies past it), on the lots the picture holds whole.
  const extent = size * PAINT_TEXEL
  const held = (cx: number, cz: number): boolean =>
    cx - h >= originX && cx + h <= originX + extent && cz - h >= originZ && cz + h <= originZ + extent
  for (const { cx, cz, fixtures } of interiors) {
    if (!held(cx, cz)) continue
    const channel = fixtures ? 2 : 3
    const [x0, x1] = span(cx - h, cx + h, originX), [z0, z1] = span(cz - h, cz + h, originZ)
    for (let z = z0; z <= z1; z++) {
      const dz = Math.abs(centre(z, originZ) - cz), row = z * size
      for (let x = x0; x <= x1; x++) {
        const v = Math.min(1, Math.max(0, (h - Math.max(Math.abs(centre(x, originX) - cx), dz)) / PAINT_TEXEL))
        if (v > 0) keep(row + x, channel, v)
      }
    }
  }

  for (let z = 0; z < size; z++) {
    for (let x = 0; x < size; x++) {
      const i = z * size + x, o = i * 4
      // The outermost texels stay dark: the sampler clamps to them.
      if (x === 0 || z === 0 || x === size - 1 || z === size - 1) {
        data[o] = data[o + 1] = data[o + 2] = data[o + 3] = 0
        continue
      }
      data[o] = Math.round(Math.min(1, pools[i]) * 255)
    }
  }
  return { originX, originZ, size, data }
}

/**
 * The picture at a place, engine metres: [pools, spill, floors under fixtures, floors under none], each 0..1, filtered
 * as the GPU's bilinear sampler filters it and clamped to the picture's edge as the sampler is. For the tests and the
 * probes.
 */
export function paintAt(p: PaintedLight, x: number, z: number): [number, number, number, number] {
  const u = (x - p.originX) / PAINT_TEXEL - 0.5, v = (z - p.originZ) / PAINT_TEXEL - 0.5
  const clamp = (i: number): number => Math.max(0, Math.min(p.size - 1, i))
  const x0 = Math.floor(u), z0 = Math.floor(v), tx = u - x0, tz = v - z0
  const at = (ix: number, iz: number, c: number): number => p.data[(clamp(iz) * p.size + clamp(ix)) * 4 + c] / 255
  const out: [number, number, number, number] = [0, 0, 0, 0]
  for (let c = 0; c < 4; c++) {
    const top = at(x0, z0, c) * (1 - tx) + at(x0 + 1, z0, c) * tx
    const bottom = at(x0, z0 + 1, c) * (1 - tx) + at(x0 + 1, z0 + 1, c) * tx
    out[c] = top * (1 - tz) + bottom * tz
  }
  return out
}
