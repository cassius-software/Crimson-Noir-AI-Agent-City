// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? Rain mode's falling code, as numbers: the particles of rainParticles.wgsl computed on the
 * processor, the same way, so what the shader draws can be reasoned about and tested without a GPU. The rain is a
 * field of streams round the eye. A stream stands at one place in the world and a head falls down it, a whole number
 * of cells a second; behind the head hangs a trail of glyphs, each a '0' or a '1' standing still in its own cell,
 * bright as the head passes and fading as it leaves. Where a head meets the street a few bits splash up and fall
 * back. Nothing is stored: a particle is a pure function of its index, the clock and the eye, so the GPU keeps no
 * buffer, the processor does no work a frame, and the budget (how many streams) is one number a tier can change
 * without a recompile.
 * - The field is a square of `side` metres that repeats across the world; the copy of each stream nearest the eye is
 *   the one drawn, so a stream stays where it is as the eye moves and only ever changes hands at the field's edge,
 *   where every particle has already faded to nothing.
 * - The window is the same idea upright: a stream's heads are `period` cells apart all the way up, and the one in the
 *   window round the eye is the one drawn. On the street the window stands on the street; high up it follows the eye.
 * - The hash is whole-number arithmetic (the PCG output function), so the shader and this file get the same bits.
 * Pure and three-free. What breaks if it is removed? rainParticles.ts has no budget to draw, and nothing says where
 * a particle is but the shader itself.
 */

/** The rain's numbers. Frozen: the shader's constants are these (rainParticles.test.ts compares them). */
export const RAIN = Object.freeze({
  /** A glyph's cell, m: one step of a head's fall. A glyph stands in the middle of its cell. */
  cell: 0.4,
  /** A glyph's box, m (0.64 as wide as tall, the binary alphabet's own shape: codeDissolve.ts BINARY_GLYPHS). */
  glyphWidth: 0.2176,
  glyphHeight: 0.34,
  /**
   * Cells between one head of a stream and the next above it, and the seconds the rain's clock wraps after: a head
   * falls a whole number of cells a second, so after `period` seconds every head is a whole number of periods lower,
   * which is where it started. The clock is wrapped on the processor (rainClock) and stays exact for as long as the
   * page runs.
   */
  period: 96,
  /** A head's fall, cells a second: a whole number from speedMin to speedMax, the stream's own. */
  speedMin: 6,
  speedMax: 18,
  /** Streams a square metre of street, while the field is smaller than sideMax. */
  density: 0.32,
  /** The field's side, m: never smaller, never larger (past sideMax a bigger budget falls denser, not farther). */
  sideMin: 24,
  sideMax: 128,
  /** The share of the field's radius a particle fades out over, at its edge. */
  edge: 0.25,
  /** A particle nearer the eye than near0 is not drawn; from near1 it is whole, m. */
  near0: 0.9,
  near1: 2.2,
  /** Street level, m: where the window stands and the splashes land. */
  floor: 0,
  /** How far below the eye the window reaches when the eye is high, m. */
  below: 12,
  /** The window's fade at its foot and at its top, m. */
  fadeLow: 2,
  fadeHigh: 5,
  /** A stream's own trail is this share of the budget's at its shortest (and never under three glyphs). */
  short: 0.45,
  /** The trail's fade is this power of what is left of it. */
  gamma: 1.5,
  /** The head's white: whole until an age of lead0 cells, gone by lead1. */
  lead0: 0.6,
  lead1: 1.6,
  /** A new glyph grows to its size over this share of the head's first cell. */
  grow: 0.3,
  /** How often a glyph's digit is drawn again, times a second. */
  flip: 1.5,
  /** A splash's bits: how fast they leave the foot of the stream (m/s), how fast they rise, what pulls them back, how big they are. */
  splashOut0: 0.5,
  splashOut1: 1.5,
  splashUp0: 1.6,
  splashUp1: 3,
  gravity: 9.8,
  splashSize: 0.55,
})

/** What a budget draws: its streams, the glyphs of a trail, the bits of a splash, the field's side and the instances in all. */
export interface RainBudget {
  streams: number
  trail: number
  splash: number
  side: number
  instances: number
}

/**
 * The budget for `streams` streams (governor.ts rainStreams): a small budget draws short trails and no splashes on a
 * small field, a large one long trails and three bits a splash, on a field that grows with the count at one density
 * until it is sideMax wide. 0 streams (or anything not a number) draws nothing.
 */
export function rainBudget(streams: number): RainBudget {
  const n = Number.isFinite(streams) ? Math.max(0, Math.floor(streams)) : 0
  if (n === 0) return { streams: 0, trail: 0, splash: 0, side: 0, instances: 0 }
  const trail = n < 512 ? 8 : n < 2048 ? 12 : 16
  const splash = n < 512 ? 0 : n < 2048 ? 2 : 3
  const side = Math.min(RAIN.sideMax, Math.max(RAIN.sideMin, Math.round(Math.sqrt(n / RAIN.density))))
  return { streams: n, trail, splash, side, instances: n * (trail + splash) }
}

/** The rain's clock for a time in seconds: the time wrapped to [0, period), 0 for anything not a number. */
export function rainClock(seconds: number): number {
  if (!Number.isFinite(seconds)) return 0
  const t = seconds % RAIN.period
  return t < 0 ? t + RAIN.period : t
}

/** The hash both sides share: the PCG output function on 32 bits (rainParticles.wgsl rainHash). */
export function rainHash(n: number): number {
  let x = (Math.imul(n >>> 0, 747796405) + 2891336453) >>> 0
  x = Math.imul(((x >>> ((x >>> 28) + 4)) ^ x) >>> 0, 277803737) >>> 0
  return ((x >>> 22) ^ x) >>> 0
}

/** The hash as a number in [0, 1): its top 24 bits, so the shader's f32 holds the same value exactly. */
export const rainUnit = (n: number): number => (rainHash(n) >>> 8) / 16777216

/** A room the rain keeps out of: its centre (x, z) and half its size each way, m; halfX 0 for no room. */
export interface RainShelter { x: number; z: number; halfX: number; halfZ: number }

/** No room. */
export const NO_SHELTER: Readonly<RainShelter> = Object.freeze({ x: 0, z: 0, halfX: 0, halfZ: 0 })

/** One particle as the shader places it: where its middle is, how large it is drawn, and its ink. */
export interface RainGlyph {
  x: number
  y: number
  z: number
  /** The glyph's scale: 0 = nothing is drawn. */
  size: number
  /** How bright the glyph is, 0..1 (the trail's fade). */
  light: number
  /** How much of the head's white it carries, 0..1. */
  lead: number
  /** 0 or 1: which digit. */
  digit: number
  /** How much of it shows, 0..1: the field's edge, the window's ends and the eye's own space; 0 = not drawn. */
  fade: number
  /** Which stream it belongs to, and whether it is a bit of a splash. */
  stream: number
  splash: boolean
}

const smoothstep = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const mix = (a: number, b: number, t: number): number => a + (b - a) * t
const fract = (x: number): number => x - Math.floor(x)

/** A particle that is not drawn (the shader folds its quad onto the eye). */
const hidden = (eye: { x: number; y: number; z: number }, stream: number, splash: boolean): RainGlyph =>
  ({ x: eye.x, y: eye.y, z: eye.z, size: 0, light: 0, lead: 0, digit: 0, fade: 0, stream, splash })

/** Where a stream stands for an eye: the copy of it nearest the eye, and its distance from the eye across the street. */
export function rainStreamAt(stream: number, eye: { x: number; z: number }, side: number): { x: number; z: number; away: number } {
  const key = Math.imul(stream, 8) >>> 0
  const relX = (fract((rainUnit(key) * side - eye.x) / side + 0.5) - 0.5) * side
  const relZ = (fract((rainUnit(key + 1) * side - eye.z) / side + 0.5) - 0.5) * side
  return { x: eye.x + relX, z: eye.z + relZ, away: Math.hypot(relX, relZ) }
}

/** The foot of the window for an eye at height `eyeY`, m: the street, or `below` under the eye once that is higher. */
export const rainWindowLow = (eyeY: number): number => Math.max(RAIN.floor, eyeY - RAIN.below)

/** A stream's head for an eye: its height in cells (inside the window), and its fall in cells a second. */
export function rainHead(stream: number, eyeY: number, clock: number, trail: number): { head: number; speed: number; bottom: number } {
  const key = Math.imul(stream, 8) >>> 0
  const bottom = (rainWindowLow(eyeY) - RAIN.fadeLow) / RAIN.cell - trail
  const speed = Math.floor(mix(RAIN.speedMin, RAIN.speedMax + 1, rainUnit(key + 2)))
  const fall = rainUnit(key + 3) * RAIN.period - speed * clock
  const head = bottom + (fall - bottom) - Math.floor((fall - bottom) / RAIN.period) * RAIN.period
  return { head, speed, bottom }
}

/**
 * Particle `index` of a budget, for an eye, at a clock (rainClock) and with rain mode on: the processor's copy of
 * rainParticles.wgsl rainGlyph, branch for branch. The instances of a stream are its trail's glyphs (the head first)
 * and then its splash's bits.
 */
export function rainGlyphAt(index: number, eye: { x: number; y: number; z: number }, clock: number, budget: RainBudget, shelter: Readonly<RainShelter> = NO_SHELTER): RainGlyph {
  const { streams, trail, splash, side } = budget
  const slots = trail + splash
  if (slots === 0 || side <= 0) return hidden(eye, -1, false)
  const stream = Math.floor(index / slots), slot = index - stream * slots
  if (stream >= streams) return hidden(eye, stream, slot >= trail)
  const key = Math.imul(stream, 8) >>> 0
  const at = rainStreamAt(stream, eye, side)
  if (shelter.halfX > 0 && Math.abs(at.x - shelter.x) < shelter.halfX && Math.abs(at.z - shelter.z) < shelter.halfZ) return hidden(eye, stream, slot >= trail)
  const radius = side * 0.5
  const edge = 1 - smoothstep(radius * (1 - RAIN.edge), radius, at.away)
  if (edge <= 0) return hidden(eye, stream, slot >= trail)
  const low = rainWindowLow(eye.y)
  const { head, speed, bottom } = rainHead(stream, eye.y, clock, trail)
  const headCell = Math.floor(head)
  if (slot < trail) {
    const own = Math.max(3, Math.floor(trail * mix(RAIN.short, 1, rainUnit(key + 4)) + 0.5))
    if (slot >= own) return hidden(eye, stream, false)
    const cell = headCell + slot
    const age = cell + 1 - head
    const y = (cell + 0.5) * RAIN.cell
    const top = (bottom + RAIN.period) * RAIN.cell
    const up = smoothstep(low - RAIN.fadeLow, low, y) * (1 - smoothstep(top - RAIN.fadeHigh, top, y))
    const near = smoothstep(RAIN.near0, RAIN.near1, Math.hypot(at.x - eye.x, y - eye.y, at.z - eye.z))
    const fade = edge * up * near
    if (fade <= 0) return hidden(eye, stream, false)
    const light = Math.pow(Math.min(1, Math.max(0, 1 - (age - 1) / (own - 1))), RAIN.gamma)
    const lead = 1 - smoothstep(RAIN.lead0, RAIN.lead1, age)
    const cellKey = (rainHash(key + 5) + Math.imul(cell | 0, 2246822519)) >>> 0
    const roll = Math.floor(clock * RAIN.flip + rainUnit(cellKey) * 8) >>> 0
    const digit = rainHash((cellKey + Math.imul(roll, 3266489917)) >>> 0) & 1
    return { x: at.x, y, z: at.z, size: smoothstep(0, RAIN.grow, age), light, lead, digit, fade, stream, splash: false }
  }
  // A splash: only while the window stands on the street, and from the moment the head passes street level.
  if (low > RAIN.floor) return hidden(eye, stream, true)
  const since = (RAIN.floor / RAIN.cell - head) / speed
  if (since <= 0) return hidden(eye, stream, true)
  const bitKey = (rainHash(key + 6) + Math.imul(slot - trail, 4)) >>> 0
  const turn = rainUnit(bitKey) * (Math.PI * 2)
  const out = mix(RAIN.splashOut0, RAIN.splashOut1, rainUnit(bitKey + 1))
  const rise = mix(RAIN.splashUp0, RAIN.splashUp1, rainUnit(bitKey + 2))
  const life = (2 * rise) / RAIN.gravity
  if (since >= life) return hidden(eye, stream, true)
  const x = at.x + Math.cos(turn) * out * since
  const z = at.z + Math.sin(turn) * out * since
  const y = RAIN.floor + rise * since - 0.5 * RAIN.gravity * since * since + 0.5 * RAIN.glyphHeight * RAIN.splashSize
  const near = smoothstep(RAIN.near0, RAIN.near1, Math.hypot(x - eye.x, y - eye.y, z - eye.z))
  const fade = edge * near
  if (fade <= 0) return hidden(eye, stream, true)
  const left = 1 - since / life
  const digit = rainHash(bitKey + 3) & 1
  return { x, y, z, size: RAIN.splashSize, light: left, lead: left * left, digit, fade, stream, splash: true }
}
