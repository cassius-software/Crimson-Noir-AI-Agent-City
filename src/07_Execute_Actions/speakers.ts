// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is a surround output's speakers as pure maths, so the soundscape (audio.ts) can place a
 * sound in a room full of loudspeakers the way it places one round a head in headphones. Headphones get a head's own
 * filtering of every direction; six speakers stand round the listener and are the directions themselves, so a sound
 * needs only the right share of itself in each of them. Here are the layout (five full-range speakers on a ring, in
 * the channel order a six-channel output has, and the subwoofer no sound is ever panned to), the share each ring
 * speaker gets of a sound at a place given in the head's own frame (the two speakers the direction lies between, by
 * the vector law, at constant power; evenly from all five as the sound comes overhead or inside the head, where a ring
 * on the floor has no direction to give), and the one decision of which layout an output is driven as. No I/O, no
 * clock, no Web Audio: every function here runs in Node and is unit-tested.
 * What breaks if it is removed? On a surround output every sound would be folded from two headphone channels into the
 * front pair: nothing behind the listener would ever come from behind.
 */

export const SPEAKERS = {
  /** A surround output's channels: left, right, centre, subwoofer, left surround, right surround (Web Audio's order). */
  channels: 6,
  /** The subwoofer's channel. Nothing is panned to it: it is fed the bottom of everything the ring plays (`sub`). */
  low: 3,
  /**
   * The ring, going round clockwise from the left surround: each speaker's channel and where it stands, in degrees to
   * the right of straight ahead. The usual living-room layout: the centre ahead, left and right 30° to either side, the
   * surrounds a little behind the listener's shoulders. No gap is as wide as a half turn, so every direction lies
   * between exactly two of them.
   */
  ring: [[4, -110], [0, -30], [2, 0], [1, 30], [5, 110]] as readonly (readonly [number, number])[],
  /** A sound nearer the head than this spreads into every speaker, wholly at the head itself, m. */
  near: 1,
  /** A head that turned round in one pass: every sound moves to its new speakers in this, s (a step would click). */
  cut: 0.008,
  /** A sound set down somewhere new at once (a cue, a voice taking another car): its gains arrive in this, s. */
  snap: 0.002,
  /**
   * The subwoofer's feed: everything the ring plays, mixed to one channel, under `cut` Hz (two second-order low-passes
   * in a row), at `level`. Quiet on purpose: a receiver plays this channel about 10 dB hotter than the others, and one
   * with small speakers already sends their bass here by itself; the feed adds weight under an engine, not a second
   * copy of its bass.
   */
  sub: { cut: 110, level: 0.16 },
  /**
   * The room's tail, which the convolver returns in two channels: `front` of it to left and right, `rear` of it to the
   * surrounds, each later by its `delays` entry (s) so the back of the room is not the front again. front² + rear² = 1:
   * the tail is as loud as on two channels, only it comes from all round.
   */
  tail: { front: 0.8, rear: 0.6, delays: [0.017, 0.023] as readonly [number, number] },
} as const

/**
 * What the sound comes out of, as far as the three choices below can tell: the system's own word (bootFailure.ts
 * platformOf), or 'headset' where the browser runs on a headset itself and says so, with a `VR` in its user agent. Under
 * such a one is a phone's system, but its speakers sit at the wearer's ears, and nothing about them is small; a street
 * that is to stay put as the head turns wants the quick output, since the steady one's long buffer would have it swim
 * after the head; and its processor is a phone's too, so it starts light.
 */
export function soundDevice(ua: string, os: string): string {
  return /\bVR\b/.test(ua) ? 'headset' : os
}

/**
 * Whether the output is taken for a small speaker (audio.ts LEVEL.small): a phone's or a tablet's own, which plays
 * next to nothing under a few hundred hertz. The page cannot ask what is plugged in, so the system decides: Android
 * and iOS are small, everything else is not. `word` is the visitor's own say (?speaker=small or ?speaker=full) and
 * wins either way: headphones on a phone are not small.
 */
export function smallSpeaker(word: string | null | undefined, os: string): boolean {
  if (word === 'small') return true
  if (word === 'full') return false
  return os === 'android' || os === 'ios'
}

/**
 * The two kinds of sound output a page can ask a browser for, by what they are for. Quick is the short-delay output a
 * call or an instrument wants (Web Audio's 'balanced' hint; 'interactive' is quicker still); steady is the one a
 * video's sound takes ('playback'): a longer buffer, a little later, and far harder to starve.
 */
export type OutputKind = 'quick' | 'steady'
/** The hint that asks for each (AudioContext latencyHint). */
export const OUTPUT_HINT: Readonly<Record<OutputKind, 'balanced' | 'playback'>> = Object.freeze({ quick: 'balanced', steady: 'playback' })
/** Where a visitor's own choice of output is kept (the sound check's switch writes it). */
export const OUTPUT_KEY = 'civic-simulation:sound-output:v1'

/**
 * Which kind the city's sound asks for, and who said so. On Android it is the steady one. There Chrome plays the two
 * kinds through different outputs of the phone (chromium media/audio/android/aaudio_stream_wrapper.cc: 'playback' in
 * the power-saving mode every video and song uses, the others in the low-latency mode calls use), and where the
 * low-latency one cannot be opened it plays into nothing and reports no fault (media/audio/audio_output_resampler.cc:
 * "fall back to a fake audio output device"): the sound's state reads `running`, its clock moves, its meter reads a
 * level, and the phone is silent. A city is no instrument: a tenth of a second later is nothing to it, and a phone
 * busy drawing it starves a short buffer first. Everywhere else quick, as before. `word` is the address's own say
 * (?output=steady or ?output=quick), then the kept choice (OUTPUT_KEY), then the system.
 */
export function outputKind(word: string | null | undefined, os: string, kept?: string | null): { kind: OutputKind; why: 'address' | 'kept' | 'system' } {
  if (word === 'steady' || word === 'quick') return { kind: word, why: 'address' }
  if (kept === 'steady' || kept === 'quick') return { kind: kept, why: 'kept' }
  return { kind: os === 'android' ? 'steady' : 'quick', why: 'system' }
}

/** How much of itself the city sounds with (audio.ts GRADES): all of it, a light version of it, or the least that is a street. */
export type SoundGrade = 'full' | 'light' | 'least'

/**
 * The grade the sound starts at. Android starts light, and so does a headset's own browser: the whole of the city's sound takes 6 to 9 % of a server's core,
 * which is a good part of one of the small cores most Android phones are made of, with everything else they have to do,
 * and a sound worked out too late is a gap. Everything else starts with all of it, and is made lighter as it plays if it turns out
 * to lose sound (audio.ts WATCH). `word` is the address's own say (?sound=full, ?sound=light or ?sound=least).
 */
export function soundGrade(word: string | null | undefined, os: string): SoundGrade {
  if (word === 'full' || word === 'light' || word === 'least') return word
  return os === 'android' || os === 'headset' ? 'light' : 'full'
}

/** The part of a key-value store read here (localStorage is one; a test passes its own). */
export interface OutputStore { getItem(key: string): string | null; setItem(key: string, value: string): void }
function pageStore(): OutputStore | null {
  try { return typeof localStorage === 'undefined' ? null : localStorage } catch { return null }
}
/** The kept choice of output, or null: none kept, no store, or a store that will not be read. */
export function keptOutput(store: OutputStore | null = pageStore()): string | null {
  try { return store ? store.getItem(OUTPUT_KEY) : null } catch { return null }
}
/** Keeps a choice of output for the next visit. False where it could not be kept. */
export function keepOutput(kind: OutputKind, store: OutputStore | null = pageStore()): boolean {
  try { if (!store) return false; store.setItem(OUTPUT_KEY, kind); return true } catch { return false }
}

const RAD = Math.PI / 180
/** Each ring speaker's direction as a unit vector in plan (x to the right, y ahead), and its channel. */
const RING = SPEAKERS.ring.map(([channel, deg]) => ({ channel, deg, x: Math.sin(deg * RAD), y: Math.cos(deg * RAD) }))
const EVEN = 1 / RING.length

/**
 * How many channels an output is driven as: 6 where it has at least six and the host has not asked for two, else 2.
 * `max` is the output's own channel count (AudioDestinationNode.maxChannelCount); anything that is not a number of at
 * least six, a missing reading included, is two.
 */
export function speakerCount(max: number | undefined, want: 'auto' | 'stereo' = 'auto'): 2 | 6 {
  return want !== 'stereo' && typeof max === 'number' && max >= SPEAKERS.channels ? 6 : 2
}

/**
 * The share of a sound each speaker plays, for a sound at (x, y, z) in the head's frame (x to the right, y up, −z
 * ahead, metres: what toHeadSpace writes), each multiplied by `level`, written into out[channel] for all six channels
 * (the subwoofer's is 0). The squares of the five add up to level²: wherever a sound goes it is as loud, only
 * elsewhere. Its direction in plan lies between two ring speakers, which share it by the vector law (the two gains
 * that, laid along the speakers' own directions, add up to the sound's direction), so a sound at a speaker plays from
 * that speaker alone. The ring has no height: a sound overhead or underfoot, or inside the head, has no direction
 * in plan worth the name, and goes evenly to all five as it gets there (by the fourth power of the sine of its
 * elevation, and within SPEAKERS.near of the head). A place that is not a number is silence.
 */
export function ringGains(x: number, y: number, z: number, level: number, out: Float32Array | number[]): void {
  for (let i = 0; i < SPEAKERS.channels; i++) out[i] = 0
  const plan = x * x + z * z, d2 = plan + y * y
  if (!(d2 >= 0) || !Number.isFinite(d2) || !Number.isFinite(level)) return
  let spread = 1
  if (d2 > 1e-12) {
    const up = (y * y) / d2
    const close = Math.max(0, 1 - Math.sqrt(d2) / SPEAKERS.near)
    spread = 1 - (1 - up * up) * (1 - close * close)
  }
  if (plan > 1e-12 && spread < 1) {
    // The sound's direction in plan, as a unit vector (x to the right, y ahead).
    const r = Math.sqrt(plan), ux = x / r, uy = -z / r
    const deg = Math.atan2(ux, uy) / RAD
    // The pair it lies between, going round clockwise: the last speaker at or before it, and the next (the last pair
    // spans the gap behind the listener, from the right surround round to the left).
    let a = RING.length - 1
    for (let i = 0; i < RING.length; i++) if (deg >= RING[i].deg) a = i
    const A = RING[a], B = RING[(a + 1) % RING.length]
    // ga·A + gb·B = u, solved: both come out at zero or above, since no pair is a half turn apart.
    const det = A.x * B.y - A.y * B.x
    const ga = Math.max(0, (ux * B.y - uy * B.x) / det), gb = Math.max(0, (A.x * uy - A.y * ux) / det)
    const n = ga * ga + gb * gb
    out[A.channel] = ((1 - spread) * ga * ga) / n
    out[B.channel] = ((1 - spread) * gb * gb) / n
  }
  // `out` holds each speaker's share of the power so far: the even spread joins it, then the level.
  for (const s of RING) out[s.channel] = level * Math.sqrt(out[s.channel] + spread * EVEN)
}
