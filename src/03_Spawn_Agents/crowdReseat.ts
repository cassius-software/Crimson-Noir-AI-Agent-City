// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? When a generated region's crowd window steps (crowdWindow.ts follow), the people it leaves
 * outside must be set down inside it, and the people near the edge it left whose goal went with it must be given one
 * inside (crowdApply.wgsl does both, on the GPU, from rows). This plans those rows on the worker's CPU from the newest
 * readback: who is set down, where, and in what state, and who is re-aimed at which corner. Every position it writes is
 * at least `hide` metres from every player (HIDE: beyond the crowd's draw cap, so nobody is seen to appear or vanish),
 * on a sidewalk of a street the window has, outside every car and, where it can be, well clear of moving ones;
 * nobody it does not name is written, and nobody protected (the visitor's own figure, anyone asked over or walking with
 * the operator) is ever named. Given the start window's density, it holds every window to it: where the new window has
 * fewer streets, people out of sight rest (crowdRows.ts REST: below the floor, far off, left as they are), the
 * people it leaves first; where it has more, resting people are set down, out of sight. A move it cannot make so is
 * refused (null), and the window waits; with a density to keep, someone with nowhere to go rests instead. Pure: no GPU,
 * no clock; the same input plans the same rows.
 * What breaks if it is removed? A moving window would leave its people held at its edge, or set them down in sight.
 */
import { CITY } from '../01_Initialize_World/city.ts'
import { SEG, WINDOW_BLOCKS, type StreetGrid } from '../01_Initialize_World/region/streets.ts'
import { cornerAt, cornerExists, cornerNear } from '../01_Initialize_World/region/workplaces.ts'
import type { CarState } from './crowdCompute.ts'
import { isResting, OP_PLACE, OP_REAIM, REST, ROW_FLOATS, writeRow } from './crowdRows.ts'
import type { CrowdMove, CrowdWindow as CrowdWindowStamp } from './crowdSensor.ts'
import type { CrowdWindow, WindowCorner } from './crowdWindow.ts'

const P = CITY.pitch
const B = WINDOW_BLOCKS
/** The window's side, m. */
const SIDE = B * P
/** How far past the window's streets the crowd's containment reaches (crowd.wgsl clampCity), m: the keep box's margin. */
export const KEEP_MARGIN = 6.5

/**
 * How far the crowd is drawn round a travelling window's camera, m (the engine holds a region's cull to it): a window's
 * people are all within its 640 m anyway, and a person 250 m off is a few pixels tall. HIDE keeps clear of it.
 */
export const REGION_REACH = 250
/** The same on a screen shared by two to four players, whose views are smaller. */
export const REGION_REACH_SPLIT = 160
/**
 * No position is written within this of any player, m: past REGION_REACH, with 27 m for lag and the camera and 3 m to
 * spare. Not applied in a cut, which a landing hold covers. It cannot grow much: after a step the visitor stands 4 m
 * past the window's centre, so the people it leaves are some 320 m off.
 */
export const HIDE = REGION_REACH + 30
/** The same with two to four players on one screen, whose window covers them all (REGION_REACH_SPLIT). */
export const HIDE_SPLIT = REGION_REACH_SPLIT + 30
/** People this far inside an edge the window left are re-aimed (a goal is a corner at most a block and a lane away), m. */
export const REAIM_BAND = 45
/** A placement is wanted at least this far from every moving car, m (its corridor, a step's travel, a person's walk). */
export const CAR_CLEAR = 52
/** The margin round a car's footprint a placement keeps, m. */
export const CAR_PAD = 0.35
/** A car this slow or slower stands, m/s (crowd.wgsl CAR_STANDING: the crowd steps round it as round a wall). */
export const STANDING = 1
/** Throws for a placement on the fresh streets: the first ones keep CAR_CLEAR, the rest may not (the car is then held). */
export const CLEAR_THROWS = 8
export const THROWS = 16
/** The most people a segment takes from a move while it can be helped, as a multiple of the window's mean. */
export const SEGMENT_CAP = 2
/**
 * The most it ever takes from a move, people: where the streets out of sight are few (the window's far side over the
 * lake or past the map's last street), two sidewalks of some 20 m between the crosswalks, a person to 3 m of each.
 */
export const SEGMENT_FULL = 12
/** The lateral spread round the lane of someone set down, m (crowd.wgsl spawn: ±0.7). */
export const LANE_SPREAD = 0.7

/** What a move is planned from: the crowd's newest readback and the world round it. */
export interface PlanInput {
  agentCount: number
  /** Every pedestrian's (x, z) in the readback measured in the window being left (CrowdReadout.xz). */
  xz: Float32Array
  /** Every local player's anchor (the avatar on foot, the car at the wheel). */
  anchors: readonly { x: number; z: number }[]
  /** Pedestrians no row may name (0 is always protected): those asked over, walking with the operator, held by physics. */
  protect?: ReadonlySet<number>
  /** The fleet as the crowd senses it (vehicles.ts crowdStates). */
  cars?: readonly CarState[]
  /** HIDE, or HIDE_SPLIT on a shared screen. */
  hide?: number
  /** A jump (a teleport): everyone is set down anew over the whole window, with no `hide`. */
  cut?: boolean
  /**
   * The people a walkable segment holds (the start window's: its crowd over its walkable segments). Given, the move
   * keeps the window at it as far as the crowd goes: where the new window has fewer streets, people out of sight rest
   * (crowdRows.ts REST), the people it leaves first; where it has more, resting people are set down. Absent,
   * nobody rests or wakes.
   */
  density?: number
  /** Scratch rows to plan into ((agentCount − 1) · ROW_FLOATS floats or more); a new array otherwise. */
  rows?: Float32Array
}

/** A planned move and what it costs the fleet. */
export interface Plan {
  move: CrowdMove
  /** Cars within CAR_CLEAR of someone set down (by fleet index): the caller holds them a step, as a recovered car is. */
  holdCars: number[]
  /** Set down from where they stood, or woken from resting. */
  placed: number
  reaimed: number
  /** Sent to rest (counted apart from `placed`), and woken (counted in `placed` too). */
  rested: number
  woken: number
}

/** A street segment of a window: line `line` of axis `axis` (0: east-west, along x; 1: north-south), between `a` and a + 1. */
interface Segment {
  axis: 0 | 1
  line: number
  a: number
}

/**
 * Plans the move of a crowd from window `from` (the one its readback measured) to `to`, or refuses it (null): someone
 * to be set down stands within `hide` of a player, or nowhere in the window takes them out of every player's sight.
 */
export function planMove(win: CrowdWindow, from: CrowdWindowStamp, to: WindowCorner, input: PlanInput): Plan | null {
  const n = input.agentCount
  const hide = input.cut ? 0 : (input.hide ?? HIDE)
  const anchors = input.anchors
  const cars = input.cars ?? []
  // Per car, the square of the furthest a spot can be and still lie in its padded footprint or within CAR_CLEAR of it.
  const carReach2 = cars.map((c) => Math.max(CAR_CLEAR ** 2, (c.halfLength + CAR_PAD) ** 2 + (c.halfWidth + CAR_PAD) ** 2))
  const protect = input.protect
  const packs = win.packs(to)
  const g = packs.grid
  const ox = g.originX, oz = g.originZ
  const keep = [ox - KEEP_MARGIN, oz - KEEP_MARGIN, ox + SIDE + KEEP_MARGIN, oz + SIDE + KEEP_MARGIN] as const
  const kept = (x: number, z: number) => x >= keep[0] && x <= keep[2] && z >= keep[1] && z <= keep[3]
  const hide2 = hide * hide
  const seen = (x: number, z: number) => {
    for (const a of anchors) {
      const dx = a.x - x, dz = a.z - z
      if (dx * dx + dz * dz < hide2) return true
    }
    return false
  }
  const rows = input.rows && input.rows.length >= (n - 1) * ROW_FLOATS ? input.rows : new Float32Array(Math.max(1, n - 1) * ROW_FLOATS)
  const epoch = from.epoch + 1
  const lane = g.lane

  // The window's walkable segments, and those of the fresh streets (the segments the old window's grid did not hold;
  // all of them in a cut, or when the two do not overlap).
  const oldX = from.k0 * P, oldZ = from.m0 * P
  const fresh: Segment[] = [], all: Segment[] = []
  const inOld = (x: number, z: number) => x >= oldX && x <= oldX + SIDE && z >= oldZ && z <= oldZ + SIDE
  for (let m = 0; m <= B; m++) for (let k = 0; k < B; k++) {
    if (!(g.h[m * B + k] & SEG.walk)) continue
    const s: Segment = { axis: 0, line: m, a: k }
    all.push(s)
    if (input.cut || !inOld(ox + (k + 0.5) * P, oz + m * P)) fresh.push(s)
  }
  for (let k = 0; k <= B; k++) for (let m = 0; m < B; m++) {
    if (!(g.v[k * B + m] & SEG.walk)) continue
    const s: Segment = { axis: 1, line: k, a: m }
    all.push(s)
    if (input.cut || !inOld(ox + k * P, oz + (m + 0.5) * P)) fresh.push(s)
  }
  if (all.length === 0) return null
  // How many already stand on each segment (the people the move keeps), and the most one takes.
  const key = (s: Segment) => (s.axis * (B + 1) + s.line) * B + s.a
  const load = new Int32Array(2 * (B + 1) * B)
  // Each segment's two sidewalk corners on each side (crowd.wgsl cornerPos), worked out once a plan: x0, z0, x1, z1.
  const ends = new Float64Array(2 * (B + 1) * B * 2 * 4)
  const endsKnown = new Uint8Array(2 * (B + 1) * B * 2)
  const endsOf = (s: Segment, side: 1 | -1): number => {
    const e = key(s) * 2 + (side > 0 ? 1 : 0)
    if (!endsKnown[e]) {
      const c0 = s.axis === 0 ? cornerXZ(g, s.a, s.line, 1, side) : cornerXZ(g, s.line, s.a, side, 1)
      const c1 = s.axis === 0 ? cornerXZ(g, s.a + 1, s.line, -1, side) : cornerXZ(g, s.line, s.a + 1, side, -1)
      ends[4 * e] = c0.x; ends[4 * e + 1] = c0.z; ends[4 * e + 2] = c1.x; ends[4 * e + 3] = c1.z
      endsKnown[e] = 1
    }
    return 4 * e
  }
  // The key of the segment a spot stands on, or -1 off the window's streets.
  const segAt = (x: number, z: number): number => {
    const lx = x - ox, lz = z - oz
    const k = Math.round(lx / P), m = Math.round(lz / P)
    const dx = Math.abs(lx - k * P), dz = Math.abs(lz - m * P)
    if (dz <= dx) {
      const a = Math.floor(lx / P)
      return m >= 0 && m <= B && a >= 0 && a < B ? m * B + a : -1
    }
    const a = Math.floor(lz / P)
    return k >= 0 && k <= B && a >= 0 && a < B ? ((B + 1) + k) * B + a : -1
  }
  // How many the window is to hold: the crowd, or the density over its walkable segments when one is given.
  const dense = input.density !== undefined && Number.isFinite(input.density) && input.density >= 0
  const target = dense ? Math.min(n - 1, Math.round(input.density! * all.length)) : n - 1
  const cap = Math.max(2, Math.ceil((SEGMENT_CAP * Math.max(1, target)) / all.length))

  // Who leaves: everyone unprotected outside the new window's containment (in a cut, everyone unprotected). Who rests
  // stays resting (resting people stand far off every window), unless woken below; anyone protected stays as they are.
  const leaving: number[] = []
  const keptAt: number[] = []
  const resting: number[] = []
  let present = 0
  for (let i = 1; i < n; i++) {
    const x = input.xz[2 * i], z = input.xz[2 * i + 1]
    if (isResting(x)) {
      if (!protect?.has(i)) resting.push(i)
      continue
    }
    if (protect?.has(i)) { present++; continue }
    const known = Number.isFinite(x) && Number.isFinite(z)
    if (input.cut || !known || !kept(x, z)) {
      // Taken from where they stand: never in sight.
      if (known && seen(x, z)) return null
      leaving.push(i)
    } else {
      keptAt.push(i)
      const s = segAt(x, z)
      if (s >= 0 && !input.cut) load[s]++
    }
  }

  const holdCars = new Set<number>()
  let count = 0
  // A place for pedestrian i on one of `segs`, by throws: on the lane of a sidewalk of the segment, between its corners,
  // out of sight, outside every car's footprint, and for the first CLEAR_THROWS throws CAR_CLEAR from every moving car
  // (a later throw holds the car instead); the segment under `limit`.
  const place = (i: number, segs: readonly Segment[], salt: number, limit: number): boolean => {
    if (segs.length === 0) return false
    for (let t = 0; t < THROWS; t++) {
      const s = segs[hash3(epoch, i, salt + t * 8) % segs.length]
      const sk = key(s)
      if (load[sk] >= limit) continue
      const side: 1 | -1 = hash3(epoch, i, salt + t * 8 + 1) & 1 ? 1 : -1
      const along = 0.1 + 0.8 * unit(epoch, i, salt + t * 8 + 2)
      const across = side * lane + (unit(epoch, i, salt + t * 8 + 3) - 0.5) * 2 * LANE_SPREAD
      // The segment's two corners on that side (crowd.wgsl cornerPos), and the spot between them.
      const e = endsOf(s, side)
      const c0x = ends[e], c0z = ends[e + 1], c1x = ends[e + 2], c1z = ends[e + 3]
      const x = s.axis === 0 ? c0x + (c1x - c0x) * along : ox + s.line * P + across
      const z = s.axis === 0 ? oz + s.line * P + across : c0z + (c1z - c0z) * along
      if (seen(x, z)) continue
      // Never in a car, moving or standing; a moving one near is held if it cannot be helped.
      let near: number[] | null = []
      for (let c = 0; c < cars.length && near; c++) {
        const car = cars[c], dx = car.x - x, dz = car.z - z
        // Beyond both the footprint's corners and CAR_CLEAR: nothing to say (the same answers, for a pass over the fleet).
        if (dx * dx + dz * dz > carReach2[c]) continue
        if (inFootprint(car, x, z, CAR_PAD)) near = null
        else if (Math.abs(car.speed) > STANDING && Math.hypot(car.x - x, car.z - z) < CAR_CLEAR) near.push(c)
      }
      if (!near || (near.length > 0 && t < CLEAR_THROWS)) continue
      for (const c of near) holdCars.add(c)
      const goal = hash3(epoch, i, salt + t * 8 + 4) & 1 ? { x: c1x, z: c1z } : { x: c0x, z: c0z }
      const heading = Math.atan2(goal.x - x, goal.z - z)
      writeRow(rows, count++, {
        agent: i, op: OP_PLACE,
        pos: [x, 0, z, heading],
        vel: [0, 0, unit(epoch, i, salt + t * 8 + 5) * 2 * Math.PI, 0],
        pose: [0, 0, 0, 0],
        // Their own pace is kept by the pass; the rest of the brain as the spawn starts it.
        brain: [goal.x, goal.z],
      })
      load[sk]++
      return true
    }
    return false
  }
  // The segments with a stretch out of every player's sight (a sidewalk's ends or middle, on either side): the far ring.
  const far = hide > 0 ? all.filter((s) => {
    for (const side of [1, -1] as const) {
      const e = endsOf(s, side)
      for (const f of [0.1, 0.5, 0.9]) if (!seen(ends[e] + (ends[e + 2] - ends[e]) * f, ends[e + 1] + (ends[e + 3] - ends[e + 1]) * f)) return true
    }
    return false
  }) : all
  const named = new Uint8Array(n)
  const rest = (i: number) => {
    writeRow(rows, count++, { agent: i, op: OP_PLACE, pos: [REST.x, REST.y, REST.z, 0], vel: [0, 0, 0, 0], pose: [0, 0, 0, 0] })
    named[i] = 1
  }
  let rested = 0, woken = 0
  // Too many for the window's streets: the people it leaves rest first (out of sight already), then people kept out
  // of sight, from the most crowded segments down.
  let surplus = dense ? present + keptAt.length + leaving.length - target : 0
  const goers: number[] = []
  for (const i of leaving) {
    if (surplus > 0) { rest(i); rested++; surplus-- } else goers.push(i)
  }
  if (surplus > 0 && !input.cut) {
    const unseen = keptAt.filter((i) => !seen(input.xz[2 * i], input.xz[2 * i + 1]))
    const crowding = (i: number) => {
      const s = segAt(input.xz[2 * i], input.xz[2 * i + 1])
      return s >= 0 ? load[s] : 0
    }
    unseen.sort((a, b) => crowding(b) - crowding(a) || a - b)
    for (const i of unseen) {
      if (surplus <= 0) break
      const s = segAt(input.xz[2 * i], input.xz[2 * i + 1])
      if (s >= 0) load[s]--
      rest(i); rested++; surplus--
    }
  }
  for (const i of goers) {
    // The fresh streets first; failing them, the far ring under the cap, then the far ring as full as a segment gets;
    // failing all, with a density to keep, they rest (out of sight already).
    if (place(i, fresh, 0, cap) || place(i, far, 1000, cap) || place(i, far, 2000, Math.max(cap, SEGMENT_FULL))) { named[i] = 1; continue }
    if (!dense) return null
    rest(i); rested++
  }
  // Too few: resting people are set down, out of sight, on the fresh streets first, while segments take them.
  for (let deficit = -surplus, r = 0; dense && deficit > 0 && r < resting.length; r++) {
    const i = resting[r]
    if (!(place(i, fresh, 5000, cap) || place(i, far, 6000, cap))) break
    named[i] = 1; woken++; deficit--
  }

  // Who is re-aimed: the people kept within REAIM_BAND inside an edge the window left (their goal may have left with
  // it; the pass re-aims only those whose goal did), at their own corner, which must exist.
  let reaimed = 0
  if (!input.cut) {
    const left = { w: to.k0 > from.k0, e: to.k0 < from.k0, n: to.m0 > from.m0, s: to.m0 < from.m0 }
    for (const i of keptAt) {
      if (named[i]) continue
      const x = input.xz[2 * i], z = input.xz[2 * i + 1]
      const near = (left.w && x < ox + REAIM_BAND) || (left.e && x > ox + SIDE - REAIM_BAND) || (left.n && z < oz + REAIM_BAND) || (left.s && z > oz + SIDE - REAIM_BAND)
      if (!near) continue
      const corner = ownCorner(g, x, z)
      if (corner && kept(corner.x, corner.z)) {
        writeRow(rows, count++, { agent: i, op: OP_REAIM, brain: [corner.x, corner.z] })
        reaimed++
        continue
      }
      // No corner of their own in the new window (the streets of their block's corner went with the edge): set down as someone it leaves is, out of sight; resting with a density to keep and nowhere to go;
      // otherwise (or seen where they stand) the move waits, as it would leave them walking into the window's edge.
      if (seen(x, z)) return null
      if (place(i, fresh, 3000, cap) || place(i, far, 4000, cap) || place(i, far, 4500, Math.max(cap, SEGMENT_FULL))) { named[i] = 1; continue }
      if (!dense) return null
      rest(i); rested++
    }
  }

  const move: CrowdMove = {
    window: { k0: to.k0, m0: to.m0, epoch }, originX: ox, originZ: oz,
    streets: packs.streets, ...(packs.rooms && { rooms: packs.rooms }), ...(packs.routes && { routes: packs.routes }),
    rows, count, absent: packs.absent, keep,
  }
  return { move, holdCars: [...holdCars].sort((a, b) => a - b), placed: count - reaimed - rested, reaimed, rested, woken }
}


/** crowd.wgsl cornerPos: the sidewalk corner of intersection (k, m) of window `g` in quadrant (sx, sz), engine metres. */
const cornerXZ = (g: StreetGrid, k: number, m: number, sx: 1 | -1, sz: 1 | -1): { x: number; z: number } => cornerAt(g, { k, m, sx, sz })

/**
 * The corner someone at (x, z) walks the graph from (crowd.wgsl cornerOf: the nearest on their own block), as a goal,
 * engine metres, or null when window `g` has no such corner (neither of its two streets has a sidewalk there). A corner
 * that exists always has a way on (crowd.wgsl nextCorner): along the sidewalk that makes it exist.
 */
export function ownCorner(g: StreetGrid, x: number, z: number): { x: number; z: number } | null {
  const c = cornerNear(g, { x, z })
  return cornerExists(g, c.k, c.m, c.sx, c.sz) ? cornerAt(g, c) : null
}

/** Whether (x, z) lies in car `car`'s footprint grown by `pad` on every side (forward = (sin heading, cos heading)). */
export function inFootprint(car: CarState, x: number, z: number, pad: number): boolean {
  const dx = x - car.x, dz = z - car.z
  const s = Math.sin(car.heading), c = Math.cos(car.heading)
  const along = dx * s + dz * c, side = dx * c - dz * s
  return Math.abs(along) <= car.halfLength + pad && Math.abs(side) <= car.halfWidth + pad
}

/** crowd.wgsl pcg, on whole numbers mod 2^32. */
function pcg(v: number): number {
  const s = (Math.imul(v >>> 0, 747796405) + 2891336453) >>> 0
  const w = Math.imul(((s >>> ((s >>> 28) + 4)) ^ s) >>> 0, 277803737) >>> 0
  return ((w >>> 22) ^ w) >>> 0
}
/** Three numbers' dice (crowd.wgsl hash2, one more deep): the same three, the same throw. */
const hash3 = (a: number, b: number, c: number): number => pcg((a ^ pcg((b ^ pcg((c + 0x9e3779b9) >>> 0)) >>> 0)) >>> 0)
/** The same as a number in [0, 1) (crowd.wgsl rand). */
const unit = (a: number, b: number, c: number): number => (hash3(a, b, c) >>> 8) / 16777216
