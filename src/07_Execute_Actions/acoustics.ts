// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the room acoustics of the city as pure maths, so the soundscape (audio.ts) can give
 * every voice the space it stands in: the 'room' a listener or a speaker occupies (there are no interiors; buildings
 * are solid boxes, so a room is the street canyon, the intersection's clear square or the open ground the probe stands
 * on, bounded by the nearest building faces of the physics realm's own geometry), its reverberation time by Sabine's
 * formula with the open sky as a fully absorbent ceiling, the transmission loss of the walls a voice is heard through
 * (the masonry table is exactly the occlusion table audio.ts has always used, so muffle() can delegate here without
 * changing a number), the through-the-wall eavesdropping path (fainter across rooms, never silent, wetter with
 * distance), a deterministic rendered impulse response for the convolver (no audio files: exponentially decaying noise,
 * predelay, high frequencies fading first, unit energy), and the steps those tails come in, so another is taken only
 * when an ear would hear the room change. Among a generated region's separate houses the room is read from a fan of
 * lines all round the ear (roomIn), since one line a side slips through every alley. It is also the shadow a building
 * throws on a sound that is not a voice in a room (a car down the next street): how far behind the buildings a source
 * is from an ear, by how far to the side the nearest way round a corner is and whether the roof is low enough to come
 * over, on an index of the boxes by block so that every car in earshot can be asked every frame; and the first echo
 * off a street's two facades, as the mirror image of the source in each and whether a wall really stands where the
 * sound would strike it. No I/O, no clock, no Web Audio: every function here runs in Node and is unit-tested.
 * What breaks if it is removed? Every voice sounds dry and the same everywhere; a voice behind a building could only
 * be muffled by a wall count, never placed in another street; the convolver would have nothing to convolve with.
 */
import { CITY, type Box } from '../01_Initialize_World/city.ts'
import { createRng } from '../02_Define_The_Rules/degrees.ts'

export const ACOUSTICS = {
  /** Height the room probe is taken at, m: a standing listener's ears, a speaker's mouth. */
  probeHeight: 1.6,
  /** A face further than this from the probe along its axis does not bound the room, m: that side is open. */
  maxSpan: 120,
  /** A probe with no box nearer than this (in plan, at probe height) stands in the open, m. */
  openReach: 20,
  /** The ceiling an open room is given, m (the sky absorbs everything anyway; this sets the open tail's bucket). */
  openHeight: 12,
  /**
   * Sabine absorption coefficients: facades, pavement, and the sky (an open top is a fully absorbent surface). A
   * facade's is not its stone's (0.04, which made every street ring too long) but what it takes out of the street, the
   * sound its ledges and windows throw up at the sky among it, set by a street that was measured: 7.9 m wide and 18 m
   * high, its reverberation time 1.2 to 1.4 s at 1 kHz (Picaut et al. 2005, as Lee and Kang report it, Acta Acustica
   * united with Acustica 101, 2015). Here such a street gets 1.3 s.
   */
  absorption: { wall: 0.25, ground: 0.03, sky: 1 },
  /** Reverberation time clamp, s. */
  rt60: { min: 0.08, max: 2.2 },
  /** The reverb send rises with distance as wetMax·d/(d + wetDistance): near voices dry, far voices wet. */
  wetDistance: 8,
  wetMax: 0.35,
  /** Level factor of a voice heard from another room (on top of the wall loss): fainter still, never silent. */
  coupling: 0.5,
  /** Transmission loss by wall kind: the low-pass cutoff and level factor through one wall, and through more. */
  wall: {
    /** Cutoff with nothing between, Hz: above hearing, no filtering. */
    open: 20000,
    masonry: { one: { cutoff: 900, gain: 0.35 }, more: { cutoff: 450, gain: 0.18 } },
    glass: { one: { cutoff: 1800, gain: 0.5 }, more: { cutoff: 900, gain: 0.25 } },
  },
  impulse: {
    /** The longest tail rendered, s (the rt60 clamp's ceiling). */
    maxSeconds: 2.2,
    /** Silence before the first reflection, s. */
    predelay: 0.012,
    /** High frequencies fade in this fraction of the broadband rt60. */
    hfDecay: 0.6,
    /** The tail's low-pass starts here (or at 0.45 × the sample rate, whichever is lower), Hz, and falls with time. */
    cutoff: 8000,
    /** The low-pass never falls below this, Hz: the late tail is a low rumble, not a wander about zero. */
    floor: 200,
  },
} as const

export type WallKind = 'masonry' | 'glass'
export type RoomKind = 'canyon' | 'crossing' | 'open'

/** An axis-aligned room in plan (x0..x1 × z0..z1, m), its height, and what kind of space it is. */
export interface Room {
  x0: number
  z0: number
  x1: number
  z1: number
  height: number
  kind: RoomKind
  /** Its reverberation time, s, where it was worked out from the walls all round (roomIn); left out: sabineRt60 works it out from the box. */
  rings?: number
  /** How much of a walled street's tail comes back here at all, 0 to 1 (roomIn); left out: all of it. */
  live?: number
}

/** A crossing's clear square is wider than a street between lots plus one road width each way, m. */
const CROSSING_WIDTH = 2 * (CITY.pitch / 2 - CITY.lotHalf) + 2 * CITY.roadHalf

/** −ln(10⁻⁶): the decay rate that reaches −60 dB at t = rt60. */
const DECAY_60 = 6.907755278982137

const OPEN_ROOM = (x: number, z: number): Room => ({
  x0: x - ACOUSTICS.maxSpan, z0: z - ACOUSTICS.maxSpan, x1: x + ACOUSTICS.maxSpan, z1: z + ACOUSTICS.maxSpan,
  height: ACOUSTICS.openHeight, kind: 'open',
})

/**
 * The room the probe (x, z, y) stands in: along each of ±x and ±z, the nearest face of a box whose other-axis span
 * and y-range contain the probe (one pass over `boxes` with the same early rejects as wallsBetween: a few
 * microseconds for the city's few hundred boxes; callers cache by cell). A face further than maxSpan does not bound
 * that side. With no box nearer than openReach the probe is in the open; with both spans wider than a crossing's
 * clear square (the rays escape down the street arms) it is at a crossing; otherwise it is in a canyon. The height is
 * the lowest top among the bounding faces, else among the near boxes, else openHeight. A non-finite probe never
 * throws: it is in the open.
 */
export function roomAt(boxes: readonly Box[], x: number, z: number, y: number = ACOUSTICS.probeHeight): Room {
  if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(y)) return OPEN_ROOM(x, z)
  const reach = ACOUSTICS.maxSpan
  let left = x - reach, right = x + reach, back = z - reach, front = z + reach
  let faceTop = Infinity, nearTop = Infinity, nearest = Infinity
  for (const b of boxes) {
    if (b[1] > y || b[4] < y) continue
    if (b[0] > right || b[3] < left || b[2] > front || b[5] < back) continue
    const inZ = b[2] <= z && z <= b[5], inX = b[0] <= x && x <= b[3]
    if (inZ && b[0] > x && b[0] < right) { right = b[0]; faceTop = Math.min(faceTop, b[4]) }
    else if (inZ && b[3] < x && b[3] > left) { left = b[3]; faceTop = Math.min(faceTop, b[4]) }
    if (inX && b[2] > z && b[2] < front) { front = b[2]; faceTop = Math.min(faceTop, b[4]) }
    else if (inX && b[5] < z && b[5] > back) { back = b[5]; faceTop = Math.min(faceTop, b[4]) }
    const dx = Math.max(b[0] - x, 0, x - b[3]), dz = Math.max(b[2] - z, 0, z - b[5])
    const d = Math.hypot(dx, dz)
    if (d <= ACOUSTICS.openReach) { nearTop = Math.min(nearTop, b[4]); nearest = Math.min(nearest, d) }
  }
  if (!(nearest <= ACOUSTICS.openReach)) return OPEN_ROOM(x, z)
  const kind: RoomKind = right - left > CROSSING_WIDTH && front - back > CROSSING_WIDTH ? 'crossing' : 'canyon'
  const height = Number.isFinite(faceTop) ? faceTop : Number.isFinite(nearTop) ? nearTop : ACOUSTICS.openHeight
  return { x0: left, z0: back, x1: right, z1: front, height, kind }
}

/**
 * Sabine's reverberation time, s: RT60 = 0.161·V/A with V = W·L·H and A the absorption of the facades (2H(W + L)),
 * the pavement (W·L) and the open sky (W·L, fully absorbent: that is what keeps a street from ringing like a hall),
 * clamped to ACOUSTICS.rt60. Monotonic in H. An open room has no facades to reflect, so no diffuse field: it gets the
 * shortest tail. A degenerate room (a zero span, a non-finite number) also gets the shortest tail.
 */
export function sabineRt60(room: Room): number {
  const { min, max } = ACOUSTICS.rt60
  if (room.kind === 'open') return min
  if (room.rings !== undefined) return room.rings > min ? Math.min(room.rings, max) : min
  const w = Math.abs(room.x1 - room.x0), l = Math.abs(room.z1 - room.z0), h = room.height
  const { wall, ground, sky } = ACOUSTICS.absorption
  const v = w * l * h
  const a = wall * 2 * h * (w + l) + (ground + sky) * w * l
  const t = 0.161 * v / a
  if (!(t > min)) return min
  return t < max ? t : max
}

/** The low-pass cutoff and level factor of a voice heard through `walls` walls of `kind` (none, one, or more). */
export function transmissionLoss(walls: number, kind: WallKind = 'masonry'): { cutoff: number; gain: number } {
  if (!(walls >= 1)) return { cutoff: ACOUSTICS.wall.open, gain: 1 }
  const table = ACOUSTICS.wall[kind] ?? ACOUSTICS.wall.masonry
  return walls >= 2 ? { ...table.more } : { ...table.one }
}

/** True when the two rooms' plan rectangles overlap (a non-finite rectangle overlaps nothing). */
export function sameRoom(a: Room, b: Room): boolean {
  return a.x0 <= b.x1 && b.x0 <= a.x1 && a.z0 <= b.z1 && b.z0 <= a.z1
}

/**
 * The through-the-wall path from a source `distance` m away with `walls` walls between: the wall table's cutoff; its
 * level factor, halved again (ACOUSTICS.coupling) when the two rooms are known and differ, so a voice in another
 * street is fainter still but never silent; and the reverb send wetMax·d/(d + wetDistance), 0 at the ear and rising
 * with distance, which is what tells the ear the size of the space. With no rooms given it is exactly the wall table.
 */
export function eavesdrop(distance: number, walls: number, listener?: Room, source?: Room, kind: WallKind = 'masonry'): { gain: number; cutoff: number; reverbSend: number } {
  const loss = transmissionLoss(walls, kind)
  const coupled = listener !== undefined && source !== undefined && !sameRoom(listener, source)
  const d = distance > 0 ? distance : 0
  const reverbSend = Number.isFinite(d) ? ACOUSTICS.wetMax * d / (d + ACOUSTICS.wetDistance) : ACOUSTICS.wetMax
  return { gain: loss.gain * (coupled ? ACOUSTICS.coupling : 1), cutoff: loss.cutoff, reverbSend }
}

/**
 * A building's shadow on a sound out of doors. Sound bends round a corner, and the further it has to bend the less
 * of it arrives and the duller it is, so a source is not simply hidden or not: when the straight line is stopped, the
 * source and the ear are each tried a little to either side, then further, and the shadow is as deep as the first
 * step that finds a way round is far. One line raised above both ends tells a single storey, which sound also comes
 * over, from a tower.
 */
export const SHADOW = {
  /** Side of the index's cells, m: a block's pitch, so the line to a source in earshot crosses a handful of them. */
  cell: CITY.pitch,
  /** A box over more cells than this is kept apart and tried for every line (a seawall, a region's long shed). */
  wide: 64,
  /** A box whose top is lower than this throws no shadow, m: a kerb, a planter, a railing, a deck underfoot. */
  low: 2.5,
  /**
   * How far to either side, across the line of sight, the source and then the ear are moved to look for a way round,
   * m, nearest first. A way found at step k of n makes the shadow (k + 1)/(n + 1) deep; none makes it 1.
   */
  sides: [2, 6, 14],
  /** The raised line runs this far above the ear and above the source, m: over a single storey, not over a block. */
  over: 6,
  /** The deepest shadow of a building the raised line clears: sound comes over its roof as well as round it. */
  roofed: 0.7,
} as const

/** The boxes by the cells of a square grid they stand in (boxGrid), for lines that are short beside the city. */
export interface BoxGrid {
  cell: number
  cells: Map<number, Box[]>
  /** Boxes too wide to be listed cell by cell: tried for every line. */
  wide: Box[]
}

const GRID_SPAN = 32768
const cellKey = (ix: number, iz: number): number => (ix + GRID_SPAN) * (2 * GRID_SPAN) + (iz + GRID_SPAN)

/**
 * Indexes `boxes` by the `cell`-metre squares their footprints touch (a box on a line between two cells is in both).
 * A box with a number that is not finite is left out, and so is one lower than SHADOW.low: neither is in a sound's
 * way. Built once for a city's buildings.
 */
export function boxGrid(boxes: readonly Box[], cell: number = SHADOW.cell): BoxGrid {
  const size = cell > 0 && Number.isFinite(cell) ? cell : SHADOW.cell
  const grid: BoxGrid = { cell: size, cells: new Map(), wide: [] }
  for (const b of boxes) {
    if (!Number.isFinite(b[0] + b[1] + b[2] + b[3] + b[4] + b[5]) || b[4] < SHADOW.low) continue
    const x0 = Math.floor(b[0] / size), x1 = Math.floor(b[3] / size), z0 = Math.floor(b[2] / size), z1 = Math.floor(b[5] / size)
    if (!(x0 > -GRID_SPAN && x1 < GRID_SPAN && z0 > -GRID_SPAN && z1 < GRID_SPAN) || (x1 - x0 + 1) * (z1 - z0 + 1) > SHADOW.wide) { grid.wide.push(b); continue }
    for (let ix = x0; ix <= x1; ix++) {
      for (let iz = z0; iz <= z1; iz++) {
        const key = cellKey(ix, iz)
        const list = grid.cells.get(key)
        if (list) list.push(b)
        else grid.cells.set(key, [b])
      }
    }
  }
  return grid
}

/** True when the straight line from a to b passes through `box` (the slab test of audio.ts wallsBetween). */
function crosses(box: Box, ax: number, ay: number, az: number, dx: number, dy: number, dz: number): boolean {
  let t0 = 0, t1 = 1
  for (let k = 0; k < 3; k++) {
    const p = k === 0 ? ax : k === 1 ? ay : az, d = k === 0 ? dx : k === 1 ? dy : dz
    const lo = box[k], hi = box[k + 3]
    if (Math.abs(d) < 1e-9) {
      if (p < lo || p > hi) return false
      continue
    }
    const ta = (lo - p) / d, tb = (hi - p) / d
    t0 = Math.max(t0, Math.min(ta, tb))
    t1 = Math.min(t1, Math.max(ta, tb))
    if (t0 > t1) return false
  }
  return true
}

/**
 * True when any box of the grid stands in the straight line from (ax, ay, az) to (bx, by, bz): the cells under the
 * line's own rectangle are looked through, then the wide boxes. A box below or above the line is not in the way.
 * A line with a number that is not finite is stopped by nothing.
 */
export function blocked(grid: BoxGrid, ax: number, ay: number, az: number, bx: number, by: number, bz: number): boolean {
  const dx = bx - ax, dy = by - ay, dz = bz - az
  if (!Number.isFinite(ax + ay + az + dx + dy + dz)) return false
  const size = grid.cell
  const x0 = Math.floor(Math.min(ax, bx) / size), x1 = Math.floor(Math.max(ax, bx) / size)
  const z0 = Math.floor(Math.min(az, bz) / size), z1 = Math.floor(Math.max(az, bz) / size)
  // A line longer than the index is worth (a thousand cells) is tried against every cell that has a box instead.
  if ((x1 - x0 + 1) * (z1 - z0 + 1) > 1024) {
    for (const list of grid.cells.values()) for (const b of list) if (crosses(b, ax, ay, az, dx, dy, dz)) return true
  } else {
    for (let ix = x0; ix <= x1; ix++) {
      for (let iz = z0; iz <= z1; iz++) {
        const list = grid.cells.get(cellKey(ix, iz))
        if (list) for (const b of list) if (crosses(b, ax, ay, az, dx, dy, dz)) return true
      }
    }
  }
  for (const b of grid.wide) if (crosses(b, ax, ay, az, dx, dy, dz)) return true
  return false
}

/**
 * How far behind the buildings a source is from an ear: 0 when the straight line is clear, then deeper by steps the
 * further to the side the nearest way round is (SHADOW.sides: the source moved across the line of sight, or the ear,
 * since a sound's shadow is the same from either end), 1 when there is none in reach. A building low enough for the
 * raised line to clear is never deeper than SHADOW.roofed. So a car driving behind a block dulls by degrees, and one
 * behind a single-storey shop is never as hidden as one behind a tower. A place that is not a number is in the open.
 */
export function shadowOf(grid: BoxGrid, ex: number, ey: number, ez: number, sx: number, sy: number, sz: number): number {
  if (!Number.isFinite(ex + ey + ez + sx + sy + sz)) return 0
  if (!blocked(grid, ex, ey, ez, sx, sy, sz)) return 0
  const sides = SHADOW.sides
  let shade = 1
  const dx = sx - ex, dz = sz - ez
  const d = Math.hypot(dx, dz)
  if (d > 1e-6) {
    // Across the line of sight, in plan.
    const px = -dz / d, pz = dx / d
    for (let k = 0; k < sides.length; k++) {
      const ox = px * sides[k], oz = pz * sides[k]
      if (!blocked(grid, ex, ey, ez, sx + ox, sy, sz + oz) || !blocked(grid, ex, ey, ez, sx - ox, sy, sz - oz)
        || !blocked(grid, ex + ox, ey, ez + oz, sx, sy, sz) || !blocked(grid, ex - ox, ey, ez - oz, sx, sy, sz)) {
        shade = (k + 1) / (sides.length + 1)
        break
      }
    }
  }
  if (shade > SHADOW.roofed && !blocked(grid, ex, ey + SHADOW.over, ez, sx, sy + SHADOW.over, sz)) shade = SHADOW.roofed
  return shade
}

/**
 * The room among separate houses. The city's blocks are walls from corner to corner, and one line to a side finds them
 * (roomAt). A generated region's streets are houses, sheds and towers with alleys and gardens between: there one line
 * slips through every gap, and the same street is a canyon at one step and a crossing at the next, thirty times in two
 * hundred metres. So the walls are looked for along a fan of lines all round the ear, and the room is what they find
 * together: a gap moves one line in twenty-four.
 */
export const FAN = {
  /** Lines, evenly all round and none of them along an axis. */
  lines: 24,
  /** A wall further off than this sends back an echo, and is no part of a room, m. */
  reach: 60,
  /** A facade is looked for this far up the street and this far down it, m: wider than an alley, narrower than a side street. */
  strip: 6,
  /** The widest street, facade to facade, that is still a canyon, m. */
  widest: 32,
  /** Houses that stand back from the nearest facade by no more than this are of the same row, m. */
  row: 3,
  /** The rows are followed this far to either side of the ear, m, and a canyon's fill at least `filled` of both. */
  along: 30,
  filled: 0.3,
  /** The share of the sky behind walls in a street of the city's own (measured with this fan, 0.45 to 0.63 between its crossings). */
  walled: 0.5,
  /** With less of its sky behind walls than this a place is open ground. */
  open: 0.04,
} as const

const LINE_X = Float64Array.from({ length: FAN.lines }, (_, i) => 1 / Math.cos(((i + 0.5) / FAN.lines) * 2 * Math.PI))
const LINE_Z = Float64Array.from({ length: FAN.lines }, (_, i) => 1 / Math.sin(((i + 0.5) / FAN.lines) * 2 * Math.PI))
/** What roomIn is finding, line by line: how far the first wall stands, and how steep the highest edge is over it. */
const AWAY = new Float64Array(FAN.lines), STEEP = new Float64Array(FAN.lines)
/** The boxes in reach of it, each once. */
const NEAR: Box[] = []
/** The nearest facade on each side, up the street and down it: right, left, front, back, two each, m. */
const SIDES = new Float64Array(8)
/** How far off side `k`'s facade is where there is one both up the street and down it; Infinity where it ends here. */
const facade = (k: number): number => (Number.isFinite(SIDES[2 * k] + SIDES[2 * k + 1]) ? Math.min(SIDES[2 * k], SIDES[2 * k + 1]) : Infinity)
/** Side `k`'s facade is `off` m away, along the street from `lo` to `hi`. */
const sided = (k: number, off: number, lo: number, hi: number): void => {
  if (lo <= 0 && hi >= -FAN.strip && off < SIDES[2 * k]) SIDES[2 * k] = off
  if (hi >= 0 && lo <= FAN.strip && off < SIDES[2 * k + 1]) SIDES[2 * k + 1] = off
}

/** How much of the stretch from −`half` to `half` lies between `a` and `b`. */
const overlap = (a: number, b: number, half: number): number => Math.max(0, Math.min(b, half) - Math.max(a, -half))

/**
 * The share of a sound that comes back to a place with `share` of its sky behind walls, all the times it does, against
 * its first way out: what leaves toward a wall comes back but for what the wall takes, and does so again (a geometric
 * series).
 */
const comesBack = (share: number): number => {
  const q = share * (1 - ACOUSTICS.absorption.wall)
  return q / (1 - q)
}

/**
 * The room the ear at (x, z, y) is in, among the boxes of `grid`. Its height is the mean over every direction of the
 * wall that would hide as much sky from where the first one stands (a tower behind a shed counts for what of it is
 * seen), nothing where there is no wall, so a street with half its houses rings half as long; `live` is how much of a
 * walled street's tail comes back at all, from the share of the sky behind walls. Its kind: open ground where next to
 * none of the sky is hidden; a canyon where there is a facade on both sides, each within FAN.strip up the street and
 * down it, so an alley beside the ear does not open it and a side street does, and houses in a row with them, along the
 * axis whose rows are the longer; a crossing otherwise. A place that is not a number is in the open.
 */
export function roomIn(grid: BoxGrid, x: number, z: number, y: number = ACOUSTICS.probeHeight): Room {
  if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(y)) return { ...OPEN_ROOM(x, z), live: 0 }
  const reach = FAN.reach, size = grid.cell
  AWAY.fill(reach)
  STEEP.fill(0)
  NEAR.length = 0
  SIDES.fill(Infinity)
  const look = (b: Box): void => {
    if (b[1] > y || b[4] <= y) return
    const lx = b[0] - x, hx = b[3] - x, lz = b[2] - z, hz = b[5] - z
    if (lx > reach || hx < -reach || lz > reach || hz < -reach) return
    NEAR.push(b)
    if (lx > 0) sided(0, lx, lz, hz)
    else if (hx < 0) sided(1, -hx, lz, hz)
    if (lz > 0) sided(2, lz, lx, hx)
    else if (hz < 0) sided(3, -hz, lx, hx)
    for (let i = 0; i < FAN.lines; i++) {
      const ax = lx * LINE_X[i], bx = hx * LINE_X[i], az = lz * LINE_Z[i], bz = hz * LINE_Z[i]
      const into = Math.max(Math.min(ax, bx), Math.min(az, bz)), out = Math.min(Math.max(ax, bx), Math.max(az, bz))
      if (into > out || into <= 0 || into >= reach) continue
      if (into < AWAY[i]) AWAY[i] = into
      const steep = (b[4] - y) / into
      if (steep > STEEP[i]) STEEP[i] = steep
    }
  }
  const ix0 = Math.floor((x - reach) / size), ix1 = Math.floor((x + reach) / size)
  const iz0 = Math.floor((z - reach) / size), iz1 = Math.floor((z + reach) / size)
  for (let ix = ix0; ix <= ix1; ix++) {
    for (let iz = iz0; iz <= iz1; iz++) {
      const list = grid.cells.get(cellKey(ix, iz))
      // A box in several cells is taken in the first of them looked through.
      if (list) for (const b of list) if (ix === Math.max(ix0, Math.floor(b[0] / size)) && iz === Math.max(iz0, Math.floor(b[2] / size))) look(b)
    }
  }
  for (const b of grid.wide) look(b)
  let hidden = 0, height = 0, close = 0
  for (let i = 0; i < FAN.lines; i++) {
    const steep = STEEP[i]
    if (steep > 0) { hidden += steep / Math.hypot(1, steep); height += y + steep * AWAY[i]; close += 1 / AWAY[i] }
  }
  hidden /= FAN.lines
  height /= FAN.lines
  const live = Math.min(1, Math.sqrt(comesBack(hidden) / comesBack(FAN.walled)))
  if (hidden < FAN.open) return { ...OPEN_ROOM(x, z), live }
  // Sabine's formula over a street without an end: V/A, a square metre of ground at a time. As wide as a street whose
  // walls stood as close, all the lines taken together, would be.
  const width = 4 * FAN.lines / (Math.PI * close), { wall, ground, sky } = ACOUSTICS.absorption
  const rings = 0.161 * height / (ground + sky + 2 * wall * height / width)
  // How long the rows are that the facades belong to: on both sides across x, and across z.
  const right = facade(0), left = facade(1), front = facade(2), back = facade(3), half = FAN.along, row = FAN.row
  let rowsX = 0, rowsZ = 0
  for (const b of NEAR) {
    const lx = b[0] - x, hx = b[3] - x, lz = b[2] - z, hz = b[5] - z
    if ((lx >= right && lx <= right + row) || (-hx >= left && -hx <= left + row)) rowsX += overlap(lz, hz, half)
    if ((lz >= front && lz <= front + row) || (-hz >= back && -hz <= back + row)) rowsZ += overlap(lx, hx, half)
  }
  const least = FAN.filled * 4 * half
  const acrossX = left + right <= FAN.widest && rowsX >= least, acrossZ = front + back <= FAN.widest && rowsZ >= least
  const across = acrossX && (!acrossZ || rowsX >= rowsZ) ? 1 : acrossZ ? 2 : 0
  return {
    x0: x - (across === 1 ? left : reach), z0: z - (across === 2 ? back : reach),
    x1: x + (across === 1 ? right : reach), z1: z + (across === 2 ? front : reach),
    height, kind: across > 0 ? 'canyon' : 'crossing', rings, live,
  }
}

/**
 * The first echo off a street's facades: a sound in a canyon is heard again from behind each wall, as if a second
 * source stood as far behind the wall as the first stands in front of it (its mirror image). The bounce point is
 * taken `clear` m off the facade, and a facade is looked for from there to `behind` m behind its face.
 */
export const BOUNCE = {
  clear: 0.2,
  behind: 0.6,
} as const

/** True when the canyon runs along z: its facades are the faces at x0 and x1 (the narrower span is across it). */
const alongZ = (room: Room): boolean => room.x1 - room.x0 <= room.z1 - room.z0

/**
 * The mirror image of a source at (sx, sz) in one of a canyon's two facades (`side` 0: the one at the low end of
 * its narrow span, 1: the high end), written to `out`. False, with `out` untouched, when the room is no canyon (a
 * crossing's and the open ground's walls are too far or not there) or the source is not between the facades (a car
 * in another street has no echo off this one's walls).
 */
export function imageOf(room: Room | undefined, side: 0 | 1, sx: number, sz: number, out: { x: number; z: number }): boolean {
  if (!room || room.kind !== 'canyon') return false
  if (alongZ(room)) {
    if (!(sx > room.x0 && sx < room.x1) || !Number.isFinite(sz)) return false
    out.x = 2 * (side === 0 ? room.x0 : room.x1) - sx
    out.z = sz
  } else {
    if (!(sz > room.z0 && sz < room.z1) || !Number.isFinite(sx)) return false
    out.x = sx
    out.z = 2 * (side === 0 ? room.z0 : room.z1) - sz
  }
  return true
}

const IMAGE = { x: 0, z: 0 }

/**
 * Which of the ear's canyon's two facades give a single clear bounce from a source to the ear, as bits (1: side 0,
 * 2: side 1): the line from the ear to the source's image crosses the facade where there is a wall (not at the mouth
 * of a cross street, where the sound goes on down it), and nothing stands in the way to the bounce point or from it.
 * 0 outside a canyon, for a source in another street, and for a place that is not a number.
 */
export function bounces(grid: BoxGrid, room: Room | undefined, ex: number, ey: number, ez: number, sx: number, sy: number, sz: number): number {
  if (!room || !Number.isFinite(ex + ey + ez + sx + sy + sz)) return 0
  let bits = 0
  for (let side = 0; side < 2; side++) {
    if (!imageOf(room, side as 0 | 1, sx, sz, IMAGE)) continue
    const z = alongZ(room)
    const wall = z ? (side === 0 ? room.x0 : room.x1) : (side === 0 ? room.z0 : room.z1)
    const from = z ? ex : ez, to = z ? IMAGE.x : IMAGE.z
    const t = (wall - from) / (to - from)
    if (!(t > 0 && t < 1)) continue
    // Where it strikes the facade, and the points a little into the street and a little into the wall from there.
    const px = ex + (IMAGE.x - ex) * t, py = ey + (sy - ey) * t, pz = ez + (IMAGE.z - ez) * t
    const n = side === 0 ? 1 : -1
    const qx = z ? px + n * BOUNCE.clear : px, qz = z ? pz : pz + n * BOUNCE.clear
    const bx = z ? px - n * BOUNCE.behind : px, bz = z ? pz : pz - n * BOUNCE.behind
    if (!blocked(grid, qx, py, qz, bx, py, bz)) continue
    if (blocked(grid, ex, ey, ez, qx, py, qz) || blocked(grid, qx, py, qz, sx, sy, sz)) continue
    bits |= 1 << side
  }
  return bits
}

/** rt60 made safe for rendering: within [rt60.min, impulse.maxSeconds], the minimum when not a number. */
function renderable(rt60: number): number {
  const lo = ACOUSTICS.rt60.min, hi = ACOUSTICS.impulse.maxSeconds
  if (!(rt60 > lo)) return lo
  return rt60 < hi ? rt60 : hi
}

/** Samples of an impulse response for `rt60` at `sampleRate`: the predelay plus the tail to −60 dB (0 for a bad rate). */
export function impulseLength(rt60: number, sampleRate: number): number {
  if (!(sampleRate > 0) || !Number.isFinite(sampleRate)) return 0
  return Math.max(1, Math.round((ACOUSTICS.impulse.predelay + renderable(rt60)) * sampleRate))
}

/**
 * Renders a deterministic impulse response into `out` (normally impulseLength samples): `predelay` of silence, then
 * noise under the envelope exp(−6.908·t/rt60), which is −60 dB at t = rt60, through a one-pole low-pass whose cutoff
 * falls with time so high frequencies fade first (at about hfDecay·rt60); the filter's loss of energy is compensated
 * so the broadband envelope stays exact and the tilt only moves energy toward the low end, as air and facades do.
 * The whole response is scaled to unit energy, so the send gain alone sets how wet a voice is. Same seed, same rate,
 * same rt60: the same samples. Cheap: a few tens of thousands of samples, well under a millisecond.
 */
export function renderImpulse(rt60: number, sampleRate: number, seed: number, out: Float32Array): void {
  const rng = createRng(Number.isFinite(seed) ? seed : 0)
  shape(rt60, sampleRate, () => 2 * rng() - 1, out)
}

/**
 * The same tail for two ears: each its own, of the same room, made of a noise of its own (`noise`: dome.ts renderEars,
 * as alike as two ears are in a sound field from everywhere; white, as long as the longest tail or repeated). What
 * is in both ears alike is heard in the middle of the head, and what is not is heard outside it. Each at unit energy,
 * so either ear has as much of the room as it had of the one tail.
 */
export function renderEarsImpulse(rt60: number, sampleRate: number, noise: readonly [Float32Array, Float32Array], out: readonly [Float32Array, Float32Array]): void {
  for (let ear = 0; ear < 2; ear++) {
    const from = noise[ear]
    let i = 0
    if (from.length > 0) shape(rt60, sampleRate, () => from[i++ % from.length], out[ear])
    else out[ear].fill(0)
  }
}

/** The tail itself (renderImpulse), of whatever white noise `draw` hands over a sample at a time. */
function shape(rt60: number, sampleRate: number, draw: () => number, out: Float32Array): void {
  const n = out.length
  if (n === 0) return
  const rate = sampleRate > 0 && Number.isFinite(sampleRate) ? sampleRate : 1
  const t60 = renderable(rt60)
  const pre = Math.min(n, Math.round(ACOUSTICS.impulse.predelay * rate))
  const fc0 = Math.min(ACOUSTICS.impulse.cutoff, 0.45 * rate)
  // The low-pass cutoff falls so that power well above it (∝ cutoff once compensated) reaches −60 dB at hfDecay·rt60.
  const fcRate = DECAY_60 * 2 * (1 / ACOUSTICS.impulse.hfDecay - 1) / t60
  const BLOCK = 32
  let y = 0, a = 0, g = 1, energy = 0
  for (let i = 0; i < pre; i++) out[i] = 0
  for (let i = pre; i < n; i++) {
    const t = (i - pre) / rate
    if ((i - pre) % BLOCK === 0) {
      const fc = Math.max(Math.min(ACOUSTICS.impulse.floor, fc0), fc0 * Math.exp(-fcRate * t))
      a = Math.exp(-2 * Math.PI * fc / rate)
      g = Math.sqrt((1 + a) / (1 - a)) * Math.exp(-DECAY_60 * t / t60)
    }
    y = a * y + (1 - a) * draw()
    const s = y * g
    out[i] = s
    energy += s * s
  }
  if (energy > 0) {
    const k = 1 / Math.sqrt(energy)
    for (let i = pre; i < n; i++) out[i] *= k
  }
}

/**
 * The tails the rooms are given come in steps, each this many times shorter than the one before: a change in how long
 * noise rings on is heard from about a quarter (24.5 % on average, for tails of 1 to 3 s: Blevins, Buck, Peng and Wang,
 * International Symposium on Room Acoustics 2013; speech and music in a hall, side by side, from less). A step is kept
 * until a room asks for one more than TAIL_HOLD of a step away, so a room on the edge between two does not swing
 * between them, and the whole city needs sixteen impulses, each rendered once.
 */
export const TAIL_STEP = 1.25
export const TAIL_HOLD = 0.8

/** The step of a tail of `rt60` seconds, 0 the longest (ACOUSTICS.rt60.max); `held`, the step sounding now, is kept while it is near enough. */
export function tailStep(rt60: number, held?: number): number {
  const { min, max } = ACOUSTICS.rt60
  const at = Math.log(max / (rt60 > min ? Math.min(rt60, max) : min)) / Math.log(TAIL_STEP)
  return held !== undefined && Math.abs(at - held) < TAIL_HOLD ? held : Math.round(at)
}

/** How long step `step` rings, s. */
export function tailSeconds(step: number): number {
  return Math.max(ACOUSTICS.rt60.min, ACOUSTICS.rt60.max / TAIL_STEP ** step)
}
