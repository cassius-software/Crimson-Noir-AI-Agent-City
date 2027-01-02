// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is what the way from a sound to a head does to it, as pure maths, so the soundscape
 * (audio.ts) can place a sound anywhere on the dome over and round a listener and not only on the ring at their
 * shoulders. A browser's own panner filters a sound as a head and its outer ears would from every side and, measured
 * here (Chrome 159, all 240 directions it holds), from above: what reaches the ears from overhead has some 7 dB more
 * between 6 and 9 kHz and 12 dB less above 12 kHz than the same sound from ahead, which is what tells an ear that a
 * sound is above it (Blauert's directional bands: 8 kHz for above; Kim, Pontynen and Pulkki, ICA 2022, find 2.5 to
 * 8 kHz the region that carries height). What it leaves out is here:
 *
 * - The ground. A sound from above is heard twice, straight and off the pavement, a few milliseconds apart, and the
 *   two together have a comb of dips whose spacing closes up as the sound climbs: the wash of a plane going over.
 *   NASA's own simulations of aircraft over a listener are made of these same two paths (Rizzi, Christian and
 *   Rafaelof, NTRS 20200002352).
 * - The air, which takes the highs first: what a sound loses on its way by ISO 9613-1, drawn with one low-pass.
 * - The way's length. A plane 600 m off is heard where it was two seconds ago, and at the pitch it had there.
 * - The room behind the sounds. A tail that is the same in both ears stands in the middle of the head; one whose two
 *   ears differ as they would in a sound field that comes from everywhere puts the street outside it (Catic, Santurette
 *   and Dau 2015 and Leclere, Lavandier and Perrin 2019, both read in Best et al., Trends in Hearing 24, 2020). How
 *   alike two ears are in such a field, by frequency, is Lindevald and Benade's formula (1986, as given by Schwarz and
 *   Kellermann, arXiv 1506.03604), set to the head the browser's panner has, so the room and the sounds in it are
 *   heard by the same listener.
 * - The head itself, tilted any way it likes: a headset's pose as the two directions a listener is given.
 * - Whoever talks to a wearer without being in the street: a place for that voice a step ahead of the head and out in
 *   the world, since a sound that stays put as the head moves is heard outside it (Brimijoin, Boyd and Akeroyd 2013,
 *   as read in Best et al. 2020).
 * - A way to hear all of that at once: something that flies round the listener's head and over it when asked.
 *
 * No I/O, no clock, no Web Audio: every function here runs in Node and is unit-tested.
 * What breaks if it is removed? The sky is silent and the room is inside the listener's head: everything the city
 * plays comes from the ring at street level.
 */
import { createRng } from '../02_Define_The_Rules/degrees.ts'

export const DOME = {
  /** The speed of sound, m/s (audio.ts and acoustics.ts have the same). */
  sound: 343,
  /** How much of a sound the pavement gives back: nearly all of it, less what its grain scatters. */
  ground: 0.75,
  /** The longest the way by the ground takes over the straight one, s: an ear at 4 m under a sound overhead. */
  groundMost: 0.025,
  /** The ear's height, m, from which on the ground gives less, and at which it gives nothing: from a roof the street below is an echo. */
  groundEar: [4, 12],
  /** The air's low-pass at `d` m is `at`·d^`fall` Hz: within 3 dB of ISO 9613-1 (20 °C, 70 % humidity) up to 4 kHz, from 20 to 800 m. */
  air: { at: 87000, fall: -0.625, open: 20000 },
  /**
   * How alike two ears are in a sound field from everywhere (twoEars): Lindevald and Benade's two factors, and the
   * length (m) that puts the first frequency at which the ears have nothing in common where the browser's own head has
   * it, 500 Hz.
   */
  ears: { alpha: 2.2, beta: 0.5, length: 0.155 },
  /** One stretch of the room's noise is worked out at a time, samples (a power of two): 23 Hz to a step at 48 kHz. */
  stretch: 2048,
  /**
   * Overhead without a head's own filtering (six speakers on a ring): the band that says "above", Hz, its sharpness,
   * and what a sound straight overhead gets of it, dB.
   */
  above: { hz: 7600, q: 1.1, most: 7 },
  /**
   * A voice that keeps a headset's wearer company (Company): `ahead` m in front of the ears. A head that turns away from
   * it by less than slack[0] degrees leaves it standing; past that it comes round after the head, by slack[1] with all
   * it has, a third of what is left every `after` s or so. After `lost` s unheard it begins in front again.
   */
  company: { ahead: 1.1, slack: [12, 40], after: 0.45, lost: 3 },
  /**
   * The flight that shows what the sound can do (lapAt), `far` m from the head all the way: `still` s ahead, `up` m over
   * the ears; once round, clockwise, in `round` s; then from the front over the head and down behind it in `over` s, and
   * `still` s there. It comes up and dies away in `edge` s.
   */
  lap: { far: 3, up: 0.4, still: 1, round: 9, over: 6, edge: 0.7 },
} as const

const finite = (v: number): boolean => v - v === 0

/** Where the air's low-pass stands for a sound `d` m away, Hz (open for one at hand, and for a distance that is no number). */
export function airCut(d: number): number {
  return d > 0 ? Math.min(DOME.air.open, DOME.air.at * d ** DOME.air.fall) : DOME.air.open
}

/**
 * How much later a sound arrives by way of the ground than straight, s: the source `up` m over the ground and `plan` m
 * away along it, the ear `ear` m over it. The second way is as long as the straight one from the source's mirror image
 * under the ground. Nothing for a sound on the ground itself, 2 · ear / c for one straight overhead.
 */
export function groundLate(plan: number, up: number, ear: number): number {
  if (!finite(plan + up + ear) || up <= 0 || ear <= 0) return 0
  return Math.min(DOME.groundMost, (Math.hypot(plan, up + ear) - Math.hypot(plan, up - ear)) / DOME.sound)
}

/** How much of a sound that flies the pavement gives back to an ear `ear` m over it (DOME.ground, less from DOME.groundEar up). */
export function groundShare(ear: number): number {
  const [full, none] = DOME.groundEar
  return ear > full ? DOME.ground * Math.max(0, (none - ear) / (none - full)) : ear > 0 ? DOME.ground : 0
}

/** How far above the horizon a sound stands as heard from the ear, −1 (straight below) to 1 (straight overhead): the sine of its elevation. */
export function heightOf(dx: number, dy: number, dz: number): number {
  const d = Math.hypot(dx, dy, dz)
  return d > 1e-6 && finite(d) ? dy / d : 0
}

/** What a sound at that height gets of the band that says "above" (DOME.above), dB: nothing at the horizon and under it, all overhead. */
export function aboveGain(height: number): number {
  return height > 0 ? DOME.above.most * Math.min(1, height) ** 2 : 0
}

/**
 * The frequency ratio heard for a sound that stands (dx, dy, dz) from the ear and moves with (vx, vy, vz), the ear
 * itself moving with (lvx, lvz) along the ground: (c + v_ear · u) / (c + v_sound · u), u the direction from the ear to
 * the sound. In all three dimensions: something that passes 400 m overhead does not swoop as something on the street
 * would that passes as fast. Clamped to 0.8 … 1.25, as a car's is (audio.ts dopplerFactor).
 */
export function dopplerRatio(dx: number, dy: number, dz: number, vx: number, vy: number, vz: number, lvx = 0, lvz = 0): number {
  const d = Math.hypot(dx, dy, dz)
  if (!(d > 1e-6)) return 1
  const c = DOME.sound
  const r = (c + (lvx * dx + lvz * dz) / d) / (c + (vx * dx + vy * dy + vz * dz) / d)
  return r > 0.8 ? (r < 1.25 ? r : 1.25) : r === r ? 0.8 : 1
}

/**
 * How alike a listener's two ears are at `hz` in a sound field that comes from everywhere: 1 where both hear the same
 * (long waves, which take no notice of a head), 0 where they have nothing in common, a little under 0 between.
 */
export function twoEars(hz: number): number {
  const x = (2 * Math.PI * Math.abs(hz) * DOME.ears.length) / DOME.sound
  if (!(x > 1e-6)) return 1
  const a = DOME.ears.alpha * x, b = DOME.ears.beta * x
  return Math.sin(a) / a / Math.sqrt(1 + b * b * b * b)
}

/**
 * The room's noise for two ears: `left` and `right` filled with as many samples of white noise, each at unit power,
 * that are as alike as two ears are in a sound field from everywhere (twoEars) and no more. Menzer and Faller's way
 * (as given in DAFx 2024, paper 63, equations 3 to 5): what the ears share and what tells them apart are two noises
 * that have nothing to do with each other, and one ear has their sum, the other their difference, each weighted so
 * that the likeness comes out. Worked out a stretch at a time as spectra, each stretch faded into the next by windows
 * whose powers add up to one, and given back between two stretches, so that whoever wants it can take their time over
 * it. The same seed and rate give the same noise.
 */
export function* earsParts(left: Float32Array, right: Float32Array, sampleRate: number, seed: number): Generator<void, void, void> {
  const n = Math.min(left.length, right.length)
  left.fill(0); right.fill(0)
  if (n === 0 || !(sampleRate > 0) || !finite(sampleRate)) return
  const N = DOME.stretch, half = N / 2
  const rng = createRng(finite(seed) ? seed : 0)
  const shared = new Float64Array(half), apart = new Float64Array(half), window = new Float64Array(N)
  for (let k = 0; k < half; k++) {
    const alike = twoEars((k * sampleRate) / N)
    shared[k] = Math.sqrt((1 + alike) / 2)
    apart[k] = Math.sqrt((1 - alike) / 2)
  }
  for (let i = 0; i < N; i++) window[i] = Math.sin((Math.PI * (i + 0.5)) / N)
  const re = new Float64Array(N), im = new Float64Array(N), turns = twiddles(N)
  // Every bin from 1 to half − 1 is there twice, at unit size: that is N − 2 of N, and the rest is made up.
  const level = 1 / Math.sqrt(N - 2)
  for (let at = -half; at < n; at += half) {
    re.fill(0); im.fill(0)
    for (let k = 1; k < half; k++) {
      const p = 2 * Math.PI * rng(), q = 2 * Math.PI * rng()
      const cr = shared[k] * Math.cos(p), ci = shared[k] * Math.sin(p), dr = apart[k] * Math.cos(q), di = apart[k] * Math.sin(q)
      const lr = cr + dr, li = ci + di, rr = cr - dr, ri = ci - di
      // Two real signals from one transform: the left ear in the real part, the right one in the imaginary.
      re[k] = lr - ri; im[k] = li + rr
      re[N - k] = lr + ri; im[N - k] = rr - li
    }
    transform(re, im, turns)
    for (let i = Math.max(0, -at), end = Math.min(N, n - at); i < end; i++) {
      const w = window[i] * level
      left[at + i] += re[i] * w
      right[at + i] += im[i] * w
    }
    yield
  }
}

/** All of that noise at once. */
export function renderEars(left: Float32Array, right: Float32Array, sampleRate: number, seed: number): void {
  const parts = earsParts(left, right, sampleRate, seed)
  while (!parts.next().done) { /* on to the next stretch */ }
}

/** The turns a transform of N points is made of: cos and sin of 2πk/N for the first half. */
function twiddles(N: number): { cos: Float64Array; sin: Float64Array } {
  const cos = new Float64Array(N / 2), sin = new Float64Array(N / 2)
  for (let k = 0; k < N / 2; k++) { cos[k] = Math.cos((2 * Math.PI * k) / N); sin[k] = Math.sin((2 * Math.PI * k) / N) }
  return { cos, sin }
}

/** The inverse Fourier transform of N = 2^m points, in place and not scaled (radix 2). */
function transform(re: Float64Array, im: Float64Array, { cos, sin }: { cos: Float64Array; sin: Float64Array }): void {
  const N = re.length
  for (let i = 1, j = 0; i < N; i++) {
    let bit = N >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) { const a = re[i], b = im[i]; re[i] = re[j]; im[i] = im[j]; re[j] = a; im[j] = b }
  }
  for (let size = 2; size <= N; size <<= 1) {
    const half = size >> 1, step = N / size
    for (let i = 0; i < N; i += size) {
      for (let k = 0, t = 0; k < half; k++, t += step) {
        const a = i + k, b = a + half
        const xr = re[b] * cos[t] - im[b] * sin[t], xi = re[b] * sin[t] + im[b] * cos[t]
        re[b] = re[a] - xr; im[b] = im[a] - xi
        re[a] += xr; im[a] += xi
      }
    }
  }
}

/**
 * Which way a head faces and which way its crown points (x, y, z each, into `out`), from its whole turn as a unit
 * quaternion (x, y, z, w; three.js's: a head at rest looks along −z with y up). This is a headset's pose, tilt and all;
 * audio.ts listenerBasis has the two directions of a camera that only turns and nods. False, with `out` untouched,
 * where the four numbers are no turn at all.
 */
export function headTurn(q: ArrayLike<number>, out: Float32Array | number[]): boolean {
  const n = q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + q[3] * q[3]
  if (!(n > 1e-6) || !finite(n)) return false
  const s = 2 / n, x = q[0], y = q[1], z = q[2], w = q[3]
  out[0] = -s * (x * z + w * y); out[1] = -s * (y * z - w * x); out[2] = -1 + s * (x * x + y * y)
  out[3] = s * (x * y - w * z); out[4] = 1 - s * (x * x + z * z); out[5] = s * (y * z + w * x)
  return true
}

const FACING = new Float32Array(6)
/** An angle's equal between minus and plus half a turn, radians. */
const halfTurn = (a: number): number => a - 2 * Math.PI * Math.round(a / (2 * Math.PI))

/**
 * Where a voice stands that keeps a listener company without being in the street (DOME.company): a step ahead, at the
 * height of the ears, moving with the listener's steps and, in a car, with the car's turns. Between those it stays put,
 * like somebody who is there, and only a head that has turned well away brings it round to the front again.
 */
export class Company {
  /** Which way it stands from the ears, radians as a camera's yaw (0 is −z, a quarter turn is −x), and when it was last asked. */
  private bearing = Number.NaN
  private at = -Infinity
  /** The way the listener's car faced then (NaN on foot). */
  private frame = Number.NaN

  /**
   * Writes where the voice stands into `out`, for ears at `ear` in a head turned `q` (a unit quaternion, headTurn), in a
   * car that faces `frame` (radians as a yaw; NaN on foot), at time `t`, s. False, with `out` untouched, for ears that
   * are nowhere.
   */
  place(ear: { readonly x: number; readonly y: number; readonly z: number }, q: ArrayLike<number>, frame: number, t: number, out: { x: number; y?: number; z: number }): boolean {
    if (!finite(ear.x + ear.y + ear.z)) return false
    const { ahead, slack, after, lost } = DOME.company
    const gone = t - this.at
    this.at = t
    if (finite(frame - this.frame)) this.bearing += halfTurn(frame - this.frame)
    this.frame = frame
    // A head that looks at its feet or at the sky faces no way in particular: the voice stays where it was.
    const level = headTurn(q, FACING) ? Math.hypot(FACING[0], FACING[2]) : 0
    const yaw = level > 0.3 ? Math.atan2(-FACING[0], -FACING[2]) : Number.NaN
    if (!finite(this.bearing) || !(gone >= 0 && gone < lost)) this.bearing = finite(yaw) ? yaw : finite(this.bearing) ? this.bearing : 0
    else if (finite(yaw)) {
      const off = halfTurn(yaw - this.bearing), away = Math.abs(off) * (180 / Math.PI)
      const pull = Math.min(1, Math.max(0, (away - slack[0]) / (slack[1] - slack[0])))
      this.bearing = halfTurn(this.bearing + off * (1 - Math.exp((-pull * gone) / after)))
    }
    out.x = ear.x - ahead * Math.sin(this.bearing)
    out.y = ear.y
    out.z = ear.z - ahead * Math.cos(this.bearing)
    return true
  }
}

/** How long the flight takes from end to end, s. */
export const LAP_SECONDS = DOME.lap.still * 2 + DOME.lap.round + DOME.lap.over

/**
 * Where the flight (DOME.lap) is `t` s after it began, into `out` as metres from a head that looks along −z: x to its
 * right, y up, z behind it. Returns how much of it is heard there, 0 to 1: it comes up at the start and dies away at
 * the end, and is nothing before and after, where it stands at the end it is nearer to.
 */
export function lapAt(t: number, out: { x: number; y: number; z: number }): number {
  const { far, up, still, round, over, edge } = DOME.lap
  const at = t > 0 ? Math.min(t, LAP_SECONDS) : 0
  // Round the head at one height, then up over it and down to the same height behind.
  const low = Math.asin(up / far)
  const about = 2 * Math.PI * Math.min(1, Math.max(0, (at - still) / round))
  const climb = low + (Math.PI - 2 * low) * Math.min(1, Math.max(0, (at - still - round) / over))
  out.x = far * Math.cos(low) * Math.sin(about)
  out.y = far * Math.sin(climb)
  out.z = at > still + round ? -far * Math.cos(climb) : -far * Math.cos(low) * Math.cos(about)
  const heard = Math.min(1, at / edge, (LAP_SECONDS - at) / edge)
  return heard > 0 ? heard * heard * (3 - 2 * heard) : 0
}

/** Where a sound stands for a listener, in one word: over the head from 45 degrees up, else the quarter of the ring it is in. */
export type Side = 'over' | 'ahead' | 'right' | 'behind' | 'left'
export function sideOf(x: number, y: number, z: number): Side {
  if (y > Math.hypot(x, z)) return 'over'
  return Math.abs(x) > Math.abs(z) ? (x > 0 ? 'right' : 'left') : z > 0 ? 'behind' : 'ahead'
}
