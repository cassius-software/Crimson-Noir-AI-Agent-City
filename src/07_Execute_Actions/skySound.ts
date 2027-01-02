// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the sound of everything over and round the street that is not on it: the trains on
 * the elevated loop, the drones on their corridors, the air taxis between the roofs, the planes that circle over the
 * lot, the ferries on the lake and their horn, and the birds in the street's trees. The realm has flown and sailed
 * them all in silence. Two halves, both plain maths. The first renders what each kind sounds like close to, as one
 * stretch of samples (no recording: every sound here is worked out from what makes it), which the soundscape
 * (audio.ts) plays round and round, higher or lower and louder or softer as the thing moves. The second (Overhead)
 * reads the realm's craft stream and the trees, and names the few that matter most to one pair of ears: where each
 * was when the sound now arriving left it, how it moved, and how hard it was working.
 *
 * What each is made of is taken from measurements of the real thing, not from ears: see SKY's entries. What it is not:
 * a recording of any craft, line or maker, or a claim about how loud one would be in a real street. The levels are set
 * for a city one can talk in.
 *
 * No I/O, no clock, no Web Audio, nothing drawn: it runs in Node and is unit-tested.
 * What breaks if it is removed? The city has no sky to hear: a train passes overhead, nine metres up, without a sound.
 */
import { createRng } from '../02_Define_The_Rules/degrees.ts'
import { DOME } from './dome.ts'
import { TRACK_KINDS, TRACK_POSE } from './simProtocol.ts'

/**
 * Everything the sky and the lake sound with: a `squeal` is a train's wheels in a tight curve and a `horn` a ferry's as
 * it sails, each placed as a thing of its own; a `song` and a `chirp` are two birds.
 */
export const SKY_KINDS = ['train', 'squeal', 'drone', 'vtol', 'plane', 'ferry', 'horn', 'song', 'chirp'] as const
export type SkyKind = (typeof SKY_KINDS)[number]

/** What one kind sounds with. */
export interface SkySound {
  /** The rendered stretch, s; whether it plays round and round or once. */
  readonly seconds: number
  readonly loops: boolean
  /** Its level (the stretch has unit power where it sounds) at `ref` m, within which it grows no louder; before the volume, as every level in audio.ts. */
  readonly level: number
  readonly ref: number
  /** How many of them may be heard at once, and from how far, m. */
  readonly most: number
  readonly reach: number
  /** Whoever is heard already gives way only to one of its kind this many times as loud: no swapping to and fro. */
  readonly hold: number
  /**
   * How much more of it is heard than its level says, since a street leaves its part of the sound free: a bird is heard
   * over a street that drowns a train ten times as strong. Whoever has too few voices for all of them goes by this
   * (audio.ts). Measured on the city's own quiet street: how far each stands over it in its clearest third of an octave,
   * against a train.
   */
  readonly clear: number
  /** How much of a building's shadow it stands in: a thing low over the street all of it, a plane far up little. */
  readonly shade: number
  /** It flies free of everything, so the pavement gives it back to the ear a moment later (dome.ts groundLate). */
  readonly flies: boolean
  /** Within this distance, m, it is worth a caption (0: never one of its own). */
  readonly named: number
}

/**
 * The kinds. Sources, for what each is made of:
 *
 * - train: rolling noise of a metro on a viaduct lies between 400 and 1,000 Hz with its peak near 630, the bridge under
 *   it gives 100 to 315 Hz, and the wheels only count above 2 kHz (Li, Thompson and others, University of Southampton,
 *   eprints 411757). Rolling noise grows with thirty times the logarithm of the speed, and the bands move up with it,
 *   since it is a roughness of a given length that is rolled over.
 * - squeal: tones at the wheels' own ways of ringing, 1 to 5 kHz, each coming and going as the wheel that slides
 *   sideways in a tight curve grips and lets go; measured on curves of 17.5 m and up (Thompson and others' review,
 *   eprints 421407). The loop's corners are arcs of 15 m.
 * - drone: a small four-rotor craft in forward flight has its two front rotors' blades passing at about 175 Hz and its
 *   two rear ones' at about 225, with the harmonics between 350 and 1,000 Hz the strongest, 63 dB(A) at 15 m (Cabell,
 *   McSwain and Grosveld, NASA, NOISE-CON 2016). These are quieter: seventy are within a hundred metres of a street, and
 *   the nearest two are heard.
 * - vtol: an electric craft on six five-bladed propellers; low tones under 500 Hz over a broad rush while it hovers, and
 *   more than 6 dB quieter in cruise (NASA's acoustic flight test of such a craft, NTRS 20220006729).
 * - plane: an airliner's jets, a roar that peaks near 200 Hz, swelling and sinking as the air between moves.
 * - ferry: a slow diesel and the wash along the hull. Its horn's lowest note lies where the collision regulations put a
 *   vessel of 20 to 75 m, between 250 and 700 Hz (C.R.C., c. 1416, Annex III); one long blast on leaving the berth.
 * - song and chirp: a songbird's whistles and trills and a sparrow's chirps, 3 to 6 kHz: the sounds in the street an
 *   ear can place in height best of all, since that is the band height is heard in.
 */
export const SKY: Readonly<Record<SkyKind, SkySound>> = Object.freeze({
  train: Object.freeze({ seconds: 8, loops: true, level: 0.065, ref: 10, most: 1, reach: 320, hold: 1.4, clear: 1, shade: 1, flies: false, named: 70 }),
  squeal: Object.freeze({ seconds: 4, loops: true, level: 0.03, ref: 10, most: 1, reach: 220, hold: 1.4, clear: 4, shade: 1, flies: false, named: 70 }),
  drone: Object.freeze({ seconds: 4, loops: true, level: 0.009, ref: 10, most: 2, reach: 130, hold: 2, clear: 3.5, shade: 1, flies: true, named: 0 }),
  vtol: Object.freeze({ seconds: 6, loops: true, level: 0.06, ref: 10, most: 1, reach: 320, hold: 2, clear: 1.5, shade: 1, flies: true, named: 110 }),
  plane: Object.freeze({ seconds: 8, loops: true, level: 0.15, ref: 10, most: 1, reach: 1400, hold: 1.4, clear: 2.3, shade: 0.4, flies: true, named: 520 }),
  ferry: Object.freeze({ seconds: 6, loops: true, level: 0.06, ref: 10, most: 1, reach: 420, hold: 1.4, clear: 1.5, shade: 1, flies: false, named: 120 }),
  horn: Object.freeze({ seconds: 4.8, loops: false, level: 0.22, ref: 10, most: 1, reach: 900, hold: 1.4, clear: 2, shade: 0.7, flies: false, named: 450 }),
  song: Object.freeze({ seconds: 8, loops: true, level: 0.02, ref: 3, most: 1, reach: 34, hold: 1.4, clear: 9, shade: 0, flies: false, named: 0 }),
  chirp: Object.freeze({ seconds: 7, loops: true, level: 0.016, ref: 3, most: 1, reach: 34, hold: 1.4, clear: 6, shade: 0, flies: false, named: 0 }),
})

/** How the things in the sky move their sounds (Overhead). */
export const FLIGHT = Object.freeze({
  /** The speed a train's stretch was rendered at, m/s: its pitch follows the speed, its level the speed to the power 1.5. */
  rail: 12,
  /** Half a train set, m: near by it is heard all along itself, not from its middle (lineCentre). */
  halfTrain: 12,
  /** A curve tighter than this squeals, m of radius, from `slip` m/s up. */
  curve: 40,
  slip: 3,
  /** An air taxi's rotors: the pitch and the level of them on a pad, climbing or coming down, and under way. */
  vtol: Object.freeze({ pad: [0.5, 0.2], climb: [1.06, 1.35], cruise: [0.84, 1] }),
  /** A ferry's engine: the pitch and the level alongside, and at full speed (`full` m/s). */
  ferry: Object.freeze({ berth: [0.8, 0.45], sail: [1.02, 1], full: 6 }),
  /** A ferry that has begun to move has blown its horn. */
  sails: 0.05,
  /**
   * The birds: one tree in so many has a bird in it (`share`) for `stay` s at a time, `up` m over the ground in a tree of
   * the usual size; none sings before the day has got to `dawn` of its light, and all of them have by `day`. One in
   * `songs` of them sings, the others chirp.
   */
  bird: Object.freeze({ share: 0.3, stay: 26, up: 4.4, dawn: 0.2, day: 0.6, songs: 0.4 }),
  /** A voice that has something of the sky keeps it until something else is this many times as clear (audio.ts). */
  hold: 1.4,
} as const)

const TAU = 2 * Math.PI
const clamp01 = (v: number): number => (v > 0 ? (v < 1 ? v : 1) : 0)

// ---------------------------------------------------------------- the rendered stretches

/** Samples in a kind's stretch at `rate`. */
export const skyLength = (kind: SkyKind, rate: number): number => (rate > 0 && Number.isFinite(rate) ? Math.round(SKY[kind].seconds * rate) : 0)

/** One sample of a stretch: `i` its number, `u` how far through the stretch it is, 0 to 1. */
type Voice = (i: number, u: number) => number
/** What makes a kind's sound: gets everything ready, a part at a time, and says how a sample of it is worked out. */
type Maker = (n: number, rate: number, noise: Float32Array, rng: () => number) => Generator<void, Voice, void>
/** A filter run a sample at a time. */
type Filter = (x: number) => number

/** A second-order low-pass or high-pass (the usual bilinear forms), as sharp as a Butterworth's. */
function pass(kind: 'low' | 'high', hz: number, rate: number): Filter {
  const w = TAU * Math.min(hz / rate, 0.49), cos = Math.cos(w), a = Math.sin(w) / Math.SQRT2, a0 = 1 + a
  const b1 = (kind === 'low' ? 1 - cos : -(1 + cos)) / a0, b0 = Math.abs(b1) / 2, a1 = (-2 * cos) / a0, a2 = (1 - a) / a0
  let s1 = 0, s2 = 0
  return (x) => {
    const y = b0 * x + s1
    s1 = b1 * x - a1 * y + s2
    s2 = b0 * x - a2 * y
    return y
  }
}

/** The part between two pitches of a noise that is even in [−1, 1), scaled to unit power whatever the band. */
function band(from: number, to: number, rate: number): Filter {
  const high = pass('high', from, rate), low = pass('low', to, rate)
  // Such a noise has a power of a third, spread evenly up to half the rate; the edges let a little more by.
  const level = Math.sqrt((3 * (rate / 2)) / (1.11 * Math.max(1, to - from)))
  return (x) => low(high(x)) * level
}

const TURN = 4096
/** One turn of a wheel, a shaft or an engine as a table: partials by number (how many to a turn) and strength, phases drawn. */
function turning(partials: readonly (readonly [number, number])[], rng: () => number): Float32Array {
  const table = new Float32Array(TURN + 1)
  for (const [k, a] of partials) {
    // Each partial turns on by the same angle from entry to entry.
    const phase = TAU * rng(), cos = Math.cos((TAU * k) / TURN), sin = Math.sin((TAU * k) / TURN)
    let c = a * Math.cos(phase), s = a * Math.sin(phase)
    for (let i = 0; i < TURN; i++) {
      table[i] += s
      const next = c * cos - s * sin
      s = c * sin + s * cos
      c = next
    }
  }
  table[TURN] = table[0]
  return table
}
/** That table `turn` turns on (any number; only its fraction counts). */
function read(table: Float32Array, turn: number): number {
  const x = (turn - Math.floor(turn)) * TURN, i = x | 0
  return table[i] + (table[i + 1] - table[i]) * (x - i)
}

/** A slow wandering about nothing, of about unit power, that comes round with the stretch: `from` to `to` swings in it (read it at `u`). */
function sway(rng: () => number, from: number, to: number): Float32Array {
  const n = Math.min(9, to - from + 1)
  return turning(Array.from({ length: n }, (_, i) => [from + Math.round((i * (to - from)) / Math.max(1, n - 1)), Math.sqrt(2 / n)] as const), rng)
}

/** The first `count` partials of a note, each so strong as `of` says of its number. */
const partials = (count: number, of: (k: number) => number, step = 1): (readonly [number, number])[] => Array.from({ length: count }, (_, k) => [step * (k + 1), of(k + 1)] as const)

const MAKERS: Readonly<Record<SkyKind, Maker>> = {
  *train(n, rate, noise, rng) {
    const rail = band(360, 820, rate), bridge = band(90, 315, rate), wheel = band(1900, 4600, rate)
    // 96 m of line at the speed it is rendered for: 36 turns of a wheel of 0.84 m, five spans of 19.2 m, and gears that
    // mesh 128 times a turn: the note that climbs as a train pulls out.
    const mesh = turning([[1, 1], [2, 0.32], [3, 0.12]], rng), uneven = sway(rng, 2, 14)
    yield
    // A knock: the girder under the joint, the rail and the wheel, each ringing for as long as it does.
    const knock = new Float32Array(Math.round(0.16 * rate))
    for (let i = 0; i < knock.length; i++) {
      const t = i / rate
      knock[i] = (1 - Math.exp(-t / 0.0012)) * (1.5 * Math.exp(-t / 0.045) * Math.sin(TAU * 96 * t) + 0.8 * Math.exp(-t / 0.022) * Math.sin(TAU * 420 * t) + 0.4 * Math.exp(-t / 0.014) * Math.sin(TAU * 1130 * t))
    }
    yield
    const knocks = new Float32Array(n)
    for (let span = 0; span < 5; span++) {
      // Each joint is met by one axle after another, 1.9 m apart in a bogie and 5 m from bogie to bogie.
      for (const [m, a] of [[0, 1], [1.9, 0.85], [5, 0.5], [6.9, 0.45], [8, 0.3], [9.9, 0.25]]) {
        const at = Math.round((((span * 19.2 + m) / 96) % 1) * n), how = a * (0.8 + 0.4 * rng())
        for (let i = 0; i < knock.length; i++) knocks[(at + i) % n] += how * knock[i]
      }
      yield
    }
    return (i, u) => {
      const x = noise[i], round = 1 + 0.2 * Math.sin(TAU * 36 * u) + 0.12 * read(uneven, u)
      return round * (rail(x) + 0.85 * bridge(x) + 0.26 * wheel(x)) + 2.4 * knocks[i] + 0.34 * read(mesh, 4608 * u)
    }
  },
  *squeal(_n, rate, noise, rng) {
    const hiss = band(2500, 7000, rate)
    // The four ways of ringing of a wheel this size that a curve sets off, turns in a stretch, how strong, and how often
    // each comes and goes.
    const ways: { turns: number; a: number; grip: Float32Array; stray: Float32Array; ring: Float32Array }[] = []
    for (const [turns, a, from, to] of [[4210, 0.5, 3, 24], [7930, 1, 4, 30], [12390, 0.55, 5, 34], [17210, 0.25, 5, 36]]) {
      ways.push({ turns, a, grip: sway(rng, from, to), stray: sway(rng, 7, 60), ring: turning([[1, 1], [2, 0.08]], rng) })
      yield
    }
    return (i, u) => {
      let s = 0, all = 0
      for (const w of ways) {
        // It sings while it slides and falls silent as it grips; its note strays as the load on it does.
        const g = read(w.grip, u), on = g > 0 ? (g * g) / (1 + g * g) : 0
        s += w.a * on * read(w.ring, w.turns * u + 0.5 * read(w.stray, u))
        all += w.a * on
      }
      return s + 0.1 * all * hiss(noise[i])
    }
  },
  *drone(_n, rate, noise, rng) {
    const rush = band(1300, 7200, rate)
    // One turn of a rotor: two blades, each passing, so the even partials are the note; the odd ones are a rotor a
    // little out of true, and the 42nd its motor's coils.
    const note = [0.8, 1, 0.9, 0.75, 0.5, 0.38, 0.27, 0.2, 0.14, 0.1, 0.07, 0.05]
    const rotor = turning([...note.map((a, k) => [2 * (k + 1), a] as const), [1, 0.12], [3, 0.1], [5, 0.06], [42, 0.05]], rng)
    yield
    const rotors: { turns: number; start: number; wander: Float32Array }[] = []
    for (const turns of [348, 357, 447, 457]) {
      rotors.push({ turns, start: rng(), wander: sway(rng, 1, 13) })
      yield
    }
    return (i, u) => {
      let tone = 0, blades = 0
      for (const r of rotors) {
        const at = r.start + r.turns * u + 0.35 * read(r.wander, u)
        tone += read(rotor, at)
        blades += Math.cos(TAU * 2 * at)
      }
      return tone * 0.42 + 0.62 * (1 + 0.14 * blades) * rush(noise[i])
    }
  },
  *vtol(_n, rate, noise, rng) {
    const rush = band(380, 2400, rate), air = band(2400, 7000, rate)
    const prop = turning([...partials(12, (k) => Math.exp(-0.5 * (k - 1)), 5), [1, 0.05], [2, 0.03], [3, 0.03], [7, 0.03], [11, 0.02], [70, 0.035], [140, 0.012]], rng)
    yield
    const props: { turns: number; start: number; wander: Float32Array }[] = []
    for (const turns of [102, 103, 105, 106, 108, 109]) {
      props.push({ turns, start: rng(), wander: sway(rng, 1, 8) })
      yield
    }
    return (i, u) => {
      let tone = 0, chop = 0
      for (const p of props) {
        const at = p.start + p.turns * u + 0.06 * read(p.wander, u), c = 0.5 + 0.5 * Math.cos(TAU * 5 * at)
        tone += read(prop, at)
        chop += c * c
      }
      const x = noise[i], blades = 0.35 + 0.29 * chop
      return tone * 0.45 + blades * (0.7 * rush(x) + 0.34 * air(x))
    }
  },
  *plane(_n, rate, noise, rng) {
    const roar = band(70, 420, rate), body = band(420, 1700, rate), hiss = band(1700, 5200, rate)
    const fan = turning([[1, 1], [2, 0.4]], rng), swell = sway(rng, 2, 14), high = sway(rng, 3, 22)
    yield
    return (i, u) => {
      // The air between, never still: the roar swells and sinks by a few decibels, the highs by more and sooner.
      const x = noise[i], s = Math.exp(0.2 * read(swell, u)), h = Math.exp(0.3 * read(high, u))
      return s * (roar(x) + 0.55 * h * body(x) + 0.3 * h * h * hiss(x) + 0.05 * (read(fan, 9440 * u) + read(fan, 9532 * u)))
    }
  },
  *ferry(_n, rate, noise, rng) {
    const beat = band(70, 420, rate), wash = band(300, 2600, rate)
    // Six cylinders, one firing each sixth of the table's turn, which is two of the crank's; no two are quite alike.
    const engine = turning(partials(48, (k) => (k % 6 === 0 ? 1 : 0.16) * Math.exp(-(k - 1) / 14)), rng)
    const sea = sway(rng, 1, 5), start = rng()
    yield
    return (i, u) => {
      const at = start + 38 * u, fire = 0.5 + 0.5 * Math.cos(TAU * 6 * at), x = noise[i]
      return read(engine, at) * 0.8 + 0.7 * fire * beat(x) + 0.4 * (1 + 0.35 * read(sea, u)) * wash(x)
    }
  },
  *horn(n, rate, noise, rng) {
    const breath = band(500, 3000, rate)
    const reed = turning(partials(14, (k) => 1 / k ** 1.1), rng), second = turning(partials(14, (k) => 0.8 / k ** 1.1), rng)
    yield
    let a = 0, b = 0
    return (i) => {
      // It speaks as the air reaches it, holds, and dies in the trumpet: a note a little flat at both ends.
      const t = i / rate, left = n / rate - t
      const on = Math.min(1, t / 0.28) ** 1.6 * Math.min(1, left / 0.55) ** 2
      const bend = (1 - 0.05 * Math.exp(-t / 0.09) - 0.06 * Math.exp(-left / 0.16)) / rate
      a += 311 * bend; b += 392 * bend
      return on * (read(reed, a) + read(second, b) + 0.06 * breath(noise[i]))
    }
  },
  *song(n, rate, _noise, rng) {
    // Phrases with rests between them: falling whistles, a trill, slurs that rise and fall.
    const song = new Float32Array(n), whistle = whistler(song, rate)
    for (let k = 0; k < 3; k++) whistle(0.15 + 0.17 * k, 0.11, 4300 - 160 * k, 4500 - 160 * k, 3500 - 120 * k, 0.9)
    yield
    for (let k = 0; k < 9; k++) whistle(0.72 + 0.066 * k, 0.05, 4700, 5600, 5000, 0.55 + 0.03 * k)
    yield
    for (let k = 0; k < 2; k++) whistle(2.45 + 0.31 * k, 0.24, 3100, 4700, 3500, 1)
    yield
    whistle(3.1, 0.16, 5200, 5400, 3900, 0.8)
    for (let k = 0; k < 4; k++) whistle(4.6 + 0.2 * k + 0.03 * rng(), 0.09, 3700 + 380 * k, 4100 + 380 * k, 3600 + 380 * k, 0.8)
    yield
    for (let k = 0; k < 12; k++) whistle(5.46 + 0.052 * k, 0.04, 4100, 4900, 4300, 0.75 - 0.03 * k)
    whistle(6.3, 0.3, 4400, 5100, 3000, 0.9)
    yield
    return (i) => song[i]
  },
  *chirp(n, rate, _noise, rng) {
    // A sparrow says one thing, over and over, never twice the same nor quite in time.
    const said = new Float32Array(n), whistle = whistler(said, rate)
    for (let t = 0.2; t < 6.4; t += 0.32 + 0.42 * rng()) {
      const high = 0.92 + 0.16 * rng(), a = 0.55 + 0.45 * rng()
      whistle(t, 0.045 + 0.02 * rng(), 3000 * high, 5300 * high, 3900 * high, a)
      whistle(t + 0.05, 0.05 + 0.03 * rng(), 4200 * high, 4500 * high, 2700 * high, 0.8 * a)
      if (rng() < 0.3) t += 0.5
      yield
    }
    return (i) => said[i]
  },
}

/** Adds one whistle to `into` at `at` s, `len` s long: from one pitch over another to a third, swelling and dying away. */
function whistler(into: Float32Array, rate: number): (at: number, len: number, from: number, over: number, to: number, a: number) => void {
  return (at, len, from, over, to, a) => {
    const count = Math.round(len * rate), first = Math.round(at * rate)
    let turn = 0
    for (let i = 0; i < count; i++) {
      const v = i / count, s = Math.sin(Math.PI * v)
      turn += (v < 0.5 ? from + (over - from) * s : to + (over - to) * s) / rate
      into[(first + i) % into.length] += a * s * s * (Math.sin(TAU * turn) + 0.12 * Math.sin(2 * TAU * turn))
    }
  }
}

/**
 * Renders one kind's stretch into `out` (skyLength samples) and gives back between two parts of about `chunk` samples,
 * so that whoever wants it can take their time over it and no one frame is held up. A stretch that plays round and
 * round ends where it began: its turns come out even, and its noise has been through the filters once before it
 * counts. Unit power where it sounds. The same kind and rate give the same samples.
 */
export function* skyParts(kind: SkyKind, out: Float32Array, rate: number, chunk = 512): Generator<void, void, void> {
  const n = out.length
  if (n === 0 || !(rate > 0)) return
  const rng = createRng(0x51c4 + SKY_KINDS.indexOf(kind) * 7919)
  const noise = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    noise[i] = 2 * rng() - 1
    if (i % (8 * chunk) === 0) yield
  }
  const voice = yield* MAKERS[kind](n, rate, noise, rng)
  // The filters are run in on the end of the stretch, which is what comes before its start.
  if (SKY[kind].loops) {
    for (let i = Math.max(0, n - Math.round(0.25 * rate)); i < n; i++) {
      voice(i, i / n)
      if (i % chunk === 0) yield
    }
  }
  let power = 0, sounding = 0
  for (let i = 0; i < n; i++) {
    const s = voice(i, i / n)
    out[i] = s
    if (s * s > 1e-6) { power += s * s; sounding++ }
    if (i % chunk === 0) yield
  }
  const k = power > 0 ? 1 / Math.sqrt(power / sounding) : 0
  for (let i = 0; i < n; i++) {
    out[i] *= k
    if (i % (16 * chunk) === 0) yield
  }
}

/** A kind's whole stretch at once. */
export function renderSky(kind: SkyKind, rate: number): Float32Array<ArrayBuffer> {
  const out = new Float32Array(skyLength(kind, rate)), parts = skyParts(kind, out, rate)
  while (!parts.next().done) { /* on to the next part */ }
  return out
}

// ---------------------------------------------------------------- who is heard

/**
 * One thing in the sky, or on the lake, as one pair of ears has it: who it is (`id`, the same from frame to frame), its
 * kind (an index of SKY_KINDS; −1: none, the entry is empty), where it was when the sound now arriving left it and how it
 * was moving, how hard it works (`power`, a share of its level) and how fast its stretch is to be played (`rate`), how
 * long ago it began (s: a horn, a bird), how loud it comes out there before any building (`score`), and how far behind
 * the buildings it is (`shade`, 0 to 1).
 */
export interface SkySample {
  id: number; kind: number
  x: number; y: number; z: number
  vx: number; vy: number; vz: number
  power: number; rate: number; since: number; score: number; shade: number
}

const blank = (): SkySample => ({ id: -1, kind: -1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, power: 0, rate: 1, since: 0, score: 0, shade: 0 })

/** How many things can be heard at once at the very most: every kind's `most`, together. */
export const SKY_MOST = SKY_KINDS.reduce((n, k) => n + SKY[k].most, 0)

const CODE = Object.freeze(Object.fromEntries(SKY_KINDS.map((k, i) => [k, i]))) as Readonly<Record<SkyKind, number>>
/** The sound of each kind of the craft stream (TRACK_KINDS), −1 for one with none there (a car has a voice of its own). */
const OF_TRACK = TRACK_KINDS.map((k) => (k === 'car' ? -1 : CODE[k]))
/** Where the ids of the things the stream does not have begin: above any craft's. */
const IDS = Object.freeze({ squeal: 1e6, horn: 2e6, bird: 3e6 })
/** The reach of a bird's voice, m. */
const EARSHOT_BIRD = Math.max(SKY.song.reach, SKY.chirp.reach)

/** A number in [0, 1) from two whole ones, the same every time. */
function lot(a: number, b: number): number {
  let h = Math.imul(a + 1, 0x9e3779b1) ^ Math.imul(b + 7, 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d)
  h ^= h >>> 12
  return ((Math.imul(h, 0x297a2d39) ^ (h >>> 9)) >>> 0) / 4294967296
}

/**
 * Where a line of sound is heard from, m from its middle along it: the line `half` m long each way, the ear abreast of
 * a point `a` m along it and `beside` m off it. The centre of what reaches the ear, each stretch of the line weighed by
 * the square of its nearness: the part abreast of an ear close by, the middle for one far off, and no jump between.
 */
export function lineCentre(a: number, beside: number, half: number): number {
  const q = Math.max(1, beside), n = half - a, f = half + a
  const all = (Math.atan(n / q) + Math.atan(f / q)) / q
  const c = all > 1e-9 ? a + Math.log((q * q + n * n) / (q * q + f * f)) / (2 * all) : 0
  return c > -half ? (c < half ? c : half) : c <= -half ? -half : 0
}

/**
 * What one pair of ears hears of the sky: `read` goes through the realm's craft and the trees near by and leaves the
 * loudest of each kind in `heard` (SKY's `most`), loudest first, the rest of it empty (kind −1). It remembers of every
 * craft what the stream does not say, whether it climbs, turns or has just cast off, and whom it heard last, who give
 * way only to one of their kind a good deal louder (SKY's `hold`). One for each pair of ears.
 *
 * How far behind the buildings each stands is whoever has the buildings' to say (`shadow`), and dear to ask: of
 * something new it is asked at once, and of one of the others each time round.
 */
export class Overhead {
  readonly heard: SkySample[] = Array.from({ length: SKY_MOST }, blank)
  /** The best so far of each kind, best first, and by how much each is: its score, more for one heard already. */
  private readonly best: { s: SkySample; rank: number }[][] = SKY_KINDS.map((k) => Array.from({ length: SKY[k].most }, () => ({ s: blank(), rank: 0 })))
  /** Whom the last reading heard, how far behind the buildings each was, and whose turn it is to be asked again. */
  private readonly last = new Set<number>()
  private readonly shades = new Map<number, number>()
  private next = 0
  private readonly trees = new Map<number, number[]>()
  private readonly wood: readonly (readonly [number, number, number])[]
  /** Of every craft as the realm last had it: its height, its heading, its speed; how fast it climbs and turns; when it last cast off. */
  private was = new Float32Array(0)
  private climb = new Float32Array(0)
  private turn = new Float32Array(0)
  private sailed = new Float64Array(0)
  private at = Number.NaN

  /** `trees`: x, z and size of each tree a bird may sit in (none: no birds). */
  constructor(trees: readonly (readonly [number, number, number])[] = []) {
    this.wood = trees
    for (let i = 0; i < trees.length; i++) {
      const key = cellAt(trees[i][0], trees[i][1]), list = this.trees.get(key)
      if (list) list.push(i); else this.trees.set(key, [i])
    }
  }

  /**
   * `craft`: the realm's stream (TRACK_POSE), or null without one; `t`: its clock, s; (x, y, z): the ears; `daylight` 0
   * to 1; `shadow`: how far behind the buildings a place is from those ears, 0 to 1 (absent: everything is in the open).
   */
  read(craft: Float32Array | null, t: number, x: number, y: number, z: number, daylight: number, shadow?: (x: number, y: number, z: number) => number): readonly SkySample[] {
    this.last.clear()
    for (const s of this.heard) if (s.kind >= 0) this.last.add(s.id)
    for (const list of this.best) for (const b of list) { b.s.kind = -1; b.rank = 0 }
    if (Number.isFinite(x + y + z + t)) {
      if (craft) { this.follow(craft, t); this.listen(craft, t, x, y, z) }
      if (daylight > FLIGHT.bird.dawn) this.birds(t, x, y, z, daylight)
    }
    let n = 0
    for (const list of this.best) for (const b of list) if (b.s.kind >= 0) Object.assign(this.heard[n++], b.s)
    for (let i = n; i < this.heard.length; i++) { this.heard[i].kind = -1; this.heard[i].id = -1; this.heard[i].score = 0 }
    // Loudest first: a dozen entries at most, nearly in order from frame to frame.
    for (let i = 1; i < n; i++) for (let j = i; j > 0 && this.heard[j].score > this.heard[j - 1].score; j--) {
      const s = this.heard[j]; this.heard[j] = this.heard[j - 1]; this.heard[j - 1] = s
    }
    if (shadow && n > 0) this.hide(n, shadow)
    return this.heard
  }

  /** How far behind the buildings each of the first `n` heard is. */
  private hide(n: number, shadow: (x: number, y: number, z: number) => number): void {
    const again = this.next++ % n
    for (let i = 0; i < n; i++) {
      const s = this.heard[i], share = SKY[SKY_KINDS[s.kind]].shade
      let deep = share > 0 ? this.shades.get(s.id) : 0
      if (deep === undefined || (i === again && share > 0)) deep = clamp01(shadow(s.x, s.y, s.z))
      this.shades.set(s.id, deep)
      s.shade = deep * share
    }
    if (this.shades.size > 2 * SKY_MOST) for (const id of this.shades.keys()) if (!this.heard.some((s) => s.kind >= 0 && s.id === id)) this.shades.delete(id)
  }

  /** What has changed since the realm's last word on every craft. */
  private follow(craft: Float32Array, t: number): void {
    const n = Math.floor(craft.length / TRACK_POSE.stride)
    if (this.climb.length !== n) {
      this.was = new Float32Array(n * 3).fill(Number.NaN)
      this.climb = new Float32Array(n)
      this.turn = new Float32Array(n)
      this.sailed = new Float64Array(n).fill(-Infinity)
      this.at = Number.NaN
    }
    if (t === this.at) return
    const dt = t - this.at, fresh = dt > 0 && dt < 1
    this.at = t
    for (let i = 0; i < n; i++) {
      const o = i * TRACK_POSE.stride, w = i * 3
      // Nothing of a drone's or a plane's sound hangs on what it did before, and a drone is nearly every one of them.
      const kind = OF_TRACK[craft[o + TRACK_POSE.kind]] ?? -1
      if (kind !== CODE.train && kind !== CODE.vtol && kind !== CODE.ferry) continue
      const y = craft[o + TRACK_POSE.y], h = craft[o + TRACK_POSE.heading], v = craft[o + TRACK_POSE.speed]
      if (fresh && this.was[w] === this.was[w]) {
        this.climb[i] = (y - this.was[w]) / dt
        let d = h - this.was[w + 1]
        if (d > Math.PI) d -= TAU; else if (d < -Math.PI) d += TAU
        this.turn[i] = d / dt
        if (v > FLIGHT.sails && !(this.was[w + 2] > FLIGHT.sails)) this.sailed[i] = t
      } else { this.climb[i] = 0; this.turn[i] = 0 }
      this.was[w] = y; this.was[w + 1] = h; this.was[w + 2] = v
    }
  }

  private listen(craft: Float32Array, t: number, x: number, y: number, z: number): void {
    const n = Math.floor(craft.length / TRACK_POSE.stride)
    for (let i = 0; i < n; i++) {
      const o = i * TRACK_POSE.stride
      const kind = OF_TRACK[craft[o + TRACK_POSE.kind]] ?? -1
      if (kind < 0) continue
      const sound = SKY[SKY_KINDS[kind]]
      let px = craft[o + TRACK_POSE.x], pz = craft[o + TRACK_POSE.z]
      const py = craft[o + TRACK_POSE.y]
      const far = Math.max(sound.reach, kind === CODE.ferry ? SKY.horn.reach : 0)
      if (!(Math.abs(px - x) <= far && Math.abs(pz - z) <= far)) continue
      const h = craft[o + TRACK_POSE.heading], v = craft[o + TRACK_POSE.speed], sin = Math.sin(h), cos = Math.cos(h)
      if (kind === CODE.train) {
        // A train is as long as the street is wide, three times over: near by it goes past end by end, far off it is a point.
        const a = (x - px) * sin + (z - pz) * cos, along = lineCentre(a, Math.hypot((x - px) * cos - (z - pz) * sin, py - y), FLIGHT.halfTrain)
        px += sin * along; pz += cos * along
        const roll = v / FLIGHT.rail
        this.offer(kind, i, px, py + 0.5, pz, sin * v, 0, cos * v, roll * Math.sqrt(roll), Math.max(0.06, roll), 0, x, y, z)
        // Its wheels sing while it takes a curve as tight as this, the harder the faster.
        if (v > FLIGHT.slip && Math.abs(this.turn[i]) * FLIGHT.curve > v) this.offer(CODE.squeal, IDS.squeal + i, px, py, pz, sin * v, 0, cos * v, clamp01((v - FLIGHT.slip) / 6), 0.96 + 0.05 * lot(i, 3), 0, x, y, z)
      } else if (kind === CODE.vtol) {
        const c = this.climb[i], up = clamp01(Math.abs(c) / 3), on = clamp01(v / 6)
        const { pad, climb, cruise } = FLIGHT.vtol
        // Standing on its pad its rotors idle; it works hardest going straight up or coming down.
        const pitch = Math.max(pad[0] + (climb[0] - pad[0]) * up, pad[0] + (cruise[0] - pad[0]) * on)
        const power = Math.max(pad[1] + (climb[1] - pad[1]) * up, pad[1] + (cruise[1] - pad[1]) * on)
        this.offer(kind, i, px, py, pz, sin * v, c, cos * v, power, pitch, 0, x, y, z)
      } else if (kind === CODE.ferry) {
        const { berth, sail, full } = FLIGHT.ferry, w = clamp01(v / full)
        this.offer(kind, i, px, py + 2, pz, sin * v, 0, cos * v, berth[1] + (sail[1] - berth[1]) * w, berth[0] + (sail[0] - berth[0]) * w, 0, x, y, z)
        const since = t - this.sailed[i]
        if (since < SKY.horn.seconds + SKY.horn.reach / DOME.sound) this.offer(CODE.horn, IDS.horn + i, px, py + 7, pz, sin * v, 0, cos * v, 1, 1, since, x, y, z)
      } else {
        // No two drones turn their rotors alike, nor two airliners their fans.
        const own = 0.93 + 0.14 * lot(i, 1)
        this.offer(kind, i, px, py, pz, sin * v, 0, cos * v, 1, own, 0, x, y, z)
      }
    }
  }

  private birds(t: number, x: number, y: number, z: number, daylight: number): void {
    const { share, stay, up, dawn, day, songs } = FLIGHT.bird
    const awake = share * clamp01((daylight - dawn) / (day - dawn)), cx = Math.floor(x / CELL), cz = Math.floor(z / CELL)
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const list = this.trees.get(keyOf(cx + a, cz + b))
      if (!list) continue
      for (const i of list) {
        const [tx, tz, size] = this.wood[i]
        if (!(Math.abs(tx - x) <= EARSHOT_BIRD && Math.abs(tz - z) <= EARSHOT_BIRD)) continue
        // Each tree keeps its own hours: a bird is in it for a while, and then perhaps another, and then perhaps none.
        const clock = t / stay + lot(i, 11), turn = Math.floor(clock)
        if (lot(i, turn) >= awake) continue
        this.offer(lot(i, turn + 3) < songs ? CODE.song : CODE.chirp, IDS.bird + i * 64 + (turn & 63), tx, up * size, tz, 0, 0, 0, 0.7 + 0.3 * lot(i, turn + 5), 0.88 + 0.24 * lot(i, turn + 9), (clock - turn) * stay, x, y, z)
      }
    }
  }

  /** One thing put forward for its kind: kept if it is among the loudest there. */
  private offer(kind: number, id: number, px: number, py: number, pz: number, vx: number, vy: number, vz: number, power: number, rate: number, since: number, x: number, y: number, z: number): void {
    const sound = SKY[SKY_KINDS[kind]]
    // Heard where it was: the sound arriving now left it as long ago as the way takes.
    const late = Math.hypot(px - x, py - y, pz - z) / DOME.sound
    px -= vx * late; py -= vy * late; pz -= vz * late
    const d = Math.hypot(px - x, py - y, pz - z)
    if (!(d <= sound.reach) || !(power > 0)) return
    if (!sound.loops) {
      since -= late
      if (!(since >= 0 && since < sound.seconds)) return
    }
    const score = (sound.level * power * sound.ref) / Math.max(d, sound.ref), rank = this.last.has(id) ? score * sound.hold : score
    const list = this.best[kind]
    let j = list.length - 1
    if (!(rank > list[j].rank)) return
    const b = list[j]
    for (; j > 0 && rank > list[j - 1].rank; j--) list[j] = list[j - 1]
    list[j] = b
    b.rank = rank
    const s = b.s
    s.id = id; s.kind = kind; s.x = px; s.y = py; s.z = pz; s.vx = vx; s.vy = vy; s.vz = vz
    s.power = power; s.rate = rate; s.since = since; s.score = score; s.shade = 0
  }
}

/** The trees by cells of 40 m, as the nine round a listener hold every tree a bird is heard from. */
const CELL = 40
const keyOf = (i: number, j: number): number => (i + 2048) * 4096 + (j + 2048)
const cellAt = (x: number, z: number): number => keyOf(Math.floor(x / CELL), Math.floor(z / CELL))
