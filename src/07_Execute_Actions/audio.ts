// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the city's sound, fully procedural (no audio files): HRTF-panned engine
 * notes and tyre noise for the nearest cars (each kind of vehicle its own powertrain, carSound.ts: the engine at its
 * nose, the exhaust at its tips, the whine of a motor or a turbocharger, the squeal of a tyre that slides), a crowd
 * murmur from the nearest sidewalks, accessible-
 * pedestrian-signal tones at the nearest intersection while a walk phase runs, a short cue where someone
 * the operator asked over stands (08_Swarm/recruitment.ts), and speech from the operator's local speech server said
 * by a tethered person, placed at their head and following them as they walk (operator.ts gatedSay), muffled by any
 * building of the physics realm's own geometry that stands between them and the listener, and placed in the room it
 * is said from (acoustics.ts: the street canyon's reverberation through two convolvers that cross over where the
 * street changes, with per-group sends; the through-the-wall coupling of a voice in another street). What flies over the street, runs above it or sails off its
 * end (skySound.ts: trains, drones, planes, air taxis, ferries, birds) is heard from up there, off the pavement a
 * moment later, dulled by the air between and where it was when the sound left it (dome.ts). A peer's voice (a MediaStream the host hands in; no
 * connection is opened here) is placed in the same space. One sound is head-locked: the chime, a short arpeggio or
 * chord that confirms a successful check (02_Define_The_Rules/progression.ts), or two falling notes when a headset's
 * step out of a moving car is refused, joined straight to the master so the volume and the limiter apply but the
 * street's panners, the cabin and the room do not. Every sound's
 * start, change and stop is reported to one listener (`onSound`, a plain event with the sound's world point, NaN for
 * the cabin and the chime) so the HUD can caption it (captions.ts). The maths
 * (gearbox, gain curves, voice assignment, Doppler, synthesis) is exported as pure functions and unit-tested; the
 * Soundscape class only maps it onto a small, fixed Web Audio graph built once on the first user gesture. In local
 * split screen each player has a soundscape of their own over one shared context, in head space (SoundscapeOptions):
 * Web Audio has one listener per context, so that listener stays put and every source is placed relative to each
 * player's head (toHeadSpace), with smaller voice and bed pools per player. On an output with six channels the same
 * graph plays through six speakers instead of two headphone channels (speakers.ts): every sound gets a share in each
 * of the five speakers round the listener, the room's tail comes from front and back, the subwoofer gets the bottom
 * of it all, and the limiter is one per pair of speakers; an output with two channels gets exactly the graph it had.
 * What breaks if it is removed? The city is silent: approaching traffic gives no spatial cue, the walk
 * signal has no audible counterpart for players who cannot see it, and a successful check is not heard.
 */
import { CITY, type Box } from '../01_Initialize_World/city.ts'
import { createRng } from '../02_Define_The_Rules/degrees.ts'
import { eavesdrop, imageOf, impulseLength, renderEarsImpulse, renderImpulse, sabineRt60, tailSeconds, tailStep, transmissionLoss, ACOUSTICS, TAIL_STEP, type Room } from './acoustics.ts'
import { CAPTIONS, type CaptionEvent, type SoundKind, type SoundPhase } from './captions.ts'
import {
  DOOR, POWERTRAINS, STARTER, VENT, airBrakesOn, alertHz, blowOffOf, boostToward, crackleOf, doorLength, emittersOf, engineCutoff as blockCutoff, engineLevel as blockLevel,
  engineWave as blockWave, exhaustCutoff, exhaustLevel, exhaustWave, gearOf, loadOf, loudnessOf, pipeOf, powertrainOf, raspLevel, revsToward, rpmOf, sideSlip,
  renderDoor, squealHz, squealLevel, starterAt, starterWave, wheelRadiusOf, whineOf, whineWave,
  type Powertrain, type PowertrainId, type Start, type Vent,
} from './carSound.ts'
import { DOME, LAP_SECONDS, aboveGain, airCut, dopplerRatio, earsParts, groundLate, groundShare, headTurn, heightOf, lapAt } from './dome.ts'
import { FLIGHT, SKY, SKY_KINDS, skyLength, skyParts, type SkySample } from './skySound.ts'
import { OUTPUT_HINT, SPEAKERS, ringGains, speakerCount, type OutputKind, type SoundGrade } from './speakers.ts'
import { BEEP, beepSamples, gapsOf, type CityFacts } from './soundCheck.ts'

export interface AudioFrame {
  dt: number
  listener: { x: number; y: number; z: number; yaw: number; pitch: number } // camera; forward = (-sin yaw·cos pitch, sin pitch, -cos yaw·cos pitch)
  /** The listener's whole turn as a unit quaternion (x, y, z, w), a headset's: tilt and all. It wins over yaw and pitch. */
  turn?: ArrayLike<number>
  /**
   * The fleet: forward = (sin h, 0, cos h). The rest is what a car sounds like, each optional (absent: a sedan with a
   * factory pipe, its load read from how it gathers speed): its kind (car.ts VEHICLE_KINDS index), its throttle
   * (−1..1, the sign is the direction), its velocity over the ground (a tyre squeals by how fast it slides sideways),
   * its handbrake, the exhaust its build wears (carBuild.ts `exhaust`), and whether its engine runs (false: a parked
   * car with nobody at its wheel, which is silent; the pass it turns true the door shuts and the engine is started).
   * `shade` is how far behind the buildings it is from this listener, 0 in the open to 1 deep behind a block
   * (acoustics.ts shadowOf; absent: in the open). `bounce` says which of the facades of the listener's street give
   * its sound a clear bounce to the listener, as bits (acoustics.ts bounces; absent: both, wherever the room has them).
   */
  cars: readonly { x: number; z: number; heading: number; speed: number; player: boolean; kind?: number; throttle?: number; vx?: number; vz?: number; handbrake?: boolean; pipe?: number; running?: boolean; shade?: number; bounce?: number }[]
  crowd: { near: number; waiting: number; crossing: number }   // agents drawn near the camera, waiting, crossing
  daylight: number                                              // 0 night … 1 day
  walk: { ew: boolean; ns: boolean }                            // walk signal active per axis
  intersection: { x: number; z: number }                        // nearest intersection centre to the listener
  interior: boolean                                             // listener is inside the car being driven
  /** The room the listener stands in (acoustics.ts roomAt); absent: dry, no reverberation. */
  room?: Room
  /** Where the person speaking stands (NaN: nobody; `y`: their mouth's height, else SPEECH.height), the walls between (wallsBetween), and their room. */
  speaker?: { x: number; y?: number; z: number; walls?: number; room?: Room }
  /** Where each attached peer voice (attachPeer) stands, the walls between, and their room; unknown ids are ignored. */
  peers?: readonly { id: number; x: number; z: number; walls?: number; room?: Room }[]
  /** What flies, runs overhead or sails within earshot, loudest first (skySound.ts Overhead); absent: an empty sky. */
  sky?: readonly SkySample[]
}

/** A peer's voice in the space (attachPeer): where its player stands, and how to let it go. */
export interface PeerVoice {
  /** Puts (or moves) the voice at (x, z), head height, muffled by `walls` and placed in `room`. */
  place(x: number, z: number, walls?: number, room?: Room): void
  /** Fades the voice out and releases its nodes; idempotent. */
  detach(): void
}

export type CarSample = AudioFrame['cars'][number]

export type AudioState = 'locked' | 'running' | 'suspended' | 'unsupported' | 'off'

/** One AudioContext held by several soundscapes (sharedAudioContext): opened by the first to acquire it, closed by the last to release it. */
export interface AudioContextShare {
  /** `kind`: the output asked for if this call is the one that opens the context (speakers.ts OutputKind; quick if none). */
  acquire(kind?: OutputKind): AudioContext
  release(): void
}

/**
 * How a Soundscape is built: alone, over a context of its own, with the context's listener following the head (the
 * default, 'world' space); or as one of several players' soundscapes over one shared context in 'head' space (local
 * split screen). Web Audio has exactly one listener per context, so in head space the listener stays at the identity and
 * every source is placed relative to that player's head instead (toHeadSpace): a rigid move, so distances, the voice
 * pool and the Doppler read the same numbers in either space. Smaller pools per player keep the panner count in hand.
 */
export interface SoundscapeOptions {
  /** A shared context (sharedAudioContext()); absent: the soundscape opens and closes a context of its own. */
  context?: AudioContextShare
  /** 'world' (default): the context's listener is the head. 'head': the listener stays put and the sources move. */
  space?: 'world' | 'head'
  /** Car voices in the pool, 1..MAX_VOICES (default VOICE.count). */
  voices?: number
  /** Murmur beds, 1..MURMUR.sources (default MURMUR.sources). */
  beds?: number
  /** Voices for the sky, 1..the full grade's (GRADES; the default). */
  sky?: number
  /** Where the limiter goes (default: the context's destination). */
  output?: AudioNode
  /** The output is a small speaker, a phone's or a tablet's own (LEVEL.small): the lows come off and the rest is lifted. */
  small?: boolean
}

/**
 * A context shared by reference count: acquire() opens it on the first call (or again after it was closed) and counts a
 * holder; release() lets one holder go and closes the context with the last. Each holder releases once (its teardown).
 */
export function sharedAudioContext(): AudioContextShare {
  let ctx: AudioContext | null = null
  let holders = 0
  return Object.freeze({
    acquire: (kind: OutputKind = 'quick'): AudioContext => {
      if (!ctx || ctx.state === 'closed') {
        ctx = new AudioContext({ latencyHint: OUTPUT_HINT[kind] })
        holders = 0
      }
      holders++
      return ctx
    },
    release: (): void => {
      if (holders <= 0) return
      holders--
      if (holders > 0 || !ctx) return
      const c = ctx
      ctx = null
      if (c.state !== 'closed') {
        try { void c.close().catch(noop) } catch { /* already closing */ }
      }
    },
  })
}

/** Pooled car voices and the hysteresis that keeps them from hopping between cars. */
export const VOICE = {
  /** HRTF car voices. The driven car, if any, always holds one. */
  count: 5,
  /** Cars further than this are never voiced; a voiced car is released beyond maxDistance · release. */
  maxDistance: 70,
  release: 1.15,
  /** Loudness advantage (≈ +3.5 dB) a voiced car keeps over a challenger. */
  keep: 1.5,
  /** Seconds a voice stays on its car before another car can take it over. */
  minHold: 0.6,
  /** Fade time constant on release or hand-over, s; the switch happens after six of them (≈ −52 dB). */
  fade: 0.03,
  /** Inverse distance model shared by the car panners and the loudness estimate used for selection. */
  refDistance: 4,
  rolloff: 1.2,
  /** Engine bay ahead of the car's origin, m (where the voice sits). */
  nose: 1.2,
  height: 0.6,
  /**
   * The exhaust sounds from its own tips for a car within `tail[0]` m of the listener and from the engine's place
   * beyond `tail[1]` m, where the ear cannot tell a car's two ends apart (a panner fed nothing costs nothing).
   */
  tail: [14, 26],
  /** What a car whose engine is off must still come to at the listener to be given a voice (its tyres, rolling). */
  heard: 1e-4,
} as const

/**
 * What the pool adds to a powertrain's numbers (carSound.ts): the roughness noise's steady share and how deeply the
 * engine's pulses modulate it, the squeal's level and sharpness, the torque cut of an upshift under load (s, and what
 * is left of the load), and the rev a Garage gives a car whose exhaust has just been changed (s, and how far up).
 */
export const TRAIN = {
  rasp: 0.8,
  raspDepth: 1,
  /** The pool's own trim on every exhaust and on every engine's own note, beside the tyres and the rest of the city. */
  pipe: 0.7,
  block: 0.9,
  squeal: 7,
  squealQ: 24,
  shiftCut: 0.09,
  shiftLoad: 0.3,
  blip: 0.7,
  blipTo: 0.55,
  /**
   * A crackle's bang: a band of noise (its centre through the factory pipe, Hz, and its sharpness) let out at the
   * tips, its level at full strength before the pipe's own loudness, and the time constant it dies with, s. The load
   * a lift is judged against is the hardest of the last `pull` seconds or so (its time constant).
   */
  pop: 0.5,
  popHz: 520,
  popQ: 0.7,
  popTau: 0.011,
  pull: 0.6,
  /** A squeal loud enough to caption (squealLevel). */
  squealHeard: 0.3,
} as const

/**
 * Four-stroke inline-four with a five-speed automatic that shifts early, as in light city driving. The
 * oscillator runs at half the crank rate so its wave can carry the half orders that give an engine its
 * uneven burble; the firing order (2nd crank order) is the wave's 4th harmonic.
 */
export const ENGINE = {
  idleRpm: 780,
  redlineRpm: 6200,
  upshiftRpm: 2500,
  downshiftRpm: 1300,
  /** Matches CAR.wheelRadius in vehicles.ts (not imported: that module pulls in Rapier). */
  wheelRadius: 0.34,
  finalDrive: 3.9,
  gears: [3.6, 2.1, 1.4, 1.0, 0.78],
  /** Oscillator hertz per rpm: half the crank rate. */
  fundamental: 1 / 120,
} as const

/** Crowd babble beds placed on the sidewalks around the listener. */
export const MURMUR = {
  sources: 4,
  /** Metres along the sidewalk either side of the listener. */
  spread: 7,
  height: 1.6,
  /** How long the beds take to come over from one street's sidewalks to the next one's (a time constant, s). */
  over: 0.3,
  /** Near agents at which the murmur reaches 63 % of full level. */
  crowdScale: 60,
  level: 0.3,
  refDistance: 5,
  rolloff: 1,
  seconds: 8,
  talkers: 6,
} as const

/**
 * Accessible pedestrian signal tones, following the long-standing Canadian convention: a two-note
 * "cuckoo" for north–south crossings and a rising "chirp" for east–west ones. Notes are
 * [start s, length s, start Hz, end Hz]; each pattern loops every `period` seconds, and every note
 * fades in over `rise` and out over `fall` seconds. Deliberately quiet.
 */
export const APS = {
  level: 0.07,
  height: 1.4,
  refDistance: 3,
  rolloff: 1.4,
  ns: { period: 1.5, amplitude: 0.55, overtone: 0.22, rise: 0.008, fall: 0.04, notes: [[0, 0.2, 1100, 1100], [0.3, 0.26, 880, 880]] },
  ew: { period: 1.0, amplitude: 0.45, overtone: 0.08, rise: 0.004, fall: 0.025, notes: [[0, 0.09, 2000, 2800], [0.16, 0.09, 2000, 2800]] },
} as const

/** Inside the driven car: everything outside is muffled and quieter, the own engine comes through the firewall. */
export const CABIN = {
  cutoff: 750,
  open: 18000,
  outside: 0.55,
  ownEngine: 0.45,
  ownTyres: 0.21,
  /** The driver's own exhaust, behind them. */
  ownExhaust: 0.41,
  /** Own engine sits this far ahead of the listener, m. */
  engineBay: 1.8,
  /** Own engine sits this far under the listener's ears, m (with engineBay: where the seat is from the car's voices). */
  drop: 0.5,
  /** A voice within this distance of the listener, m, is in the car with them; one further off is outside its glass. */
  seat: 2.5,
} as const

/**
 * A car behind the buildings (AudioFrame.cars `shade`, 0..1): what reaches the ear has bent round a corner or come
 * down the street off the walls, so it is duller, quieter and more of it is the street's own echo. At full shade the
 * voice's low-pass sits at `deep` Hz and its level at `level`; between, both move by ratio (half the shade is half
 * the way in octaves and in decibels). The echo is fed what got round the corner, and its send rises by `wetter` of
 * itself at full shade. `glide` is slow beside a voice's wall (OCCLUSION.glide): a car goes behind a corner by degrees.
 */
export const BEHIND = {
  open: 20000,
  deep: 650,
  level: 0.32,
  wetter: 0.8,
  glide: 0.25,
} as const

/**
 * The first echo of a car off each facade of the listener's street (acoustics.ts imageOf): the voice again, later
 * by the longer way round and from behind the wall, at `gain` of itself before the longer way's own loss (a facade
 * throws most of a sound back, scattered). Only what is above `from` Hz is echoed: an engine's lowest notes, thrown
 * back a few metres late, would cancel and swell with every step the listener took, and it is the bark, the crackle
 * and the door that a street is heard to answer. The echo's delay is never over `maxDelay` s (a wall further off
 * than that gives none), it comes and goes over `glide` s as a wall begins and ends beside the bounce, and its
 * delay follows the car over `slew` s, which is what bends its pitch as a car goes by.
 */
export const ECHO = {
  gain: 0.6,
  from: 160,
  maxDelay: 0.25,
  glide: 0.08,
  slew: 0.05,
} as const

/** How much later than the direct sound an echo by a way `image` m long arrives, the direct way being `direct` m, s. */
export function echoDelay(direct: number, image: number): number {
  const late = (image - direct) / SPEED_OF_SOUND
  return late > 0 ? late : 0
}

/** A shade made safe: 0 when absent or not a number, never under 0 or over 1. */
export function shadeOf(shade: number | undefined): number {
  return shade !== undefined && shade > 0 ? (shade < 1 ? shade : 1) : 0
}

/** The low-pass a car's voice is heard through at `shade` (0..1), Hz: BEHIND.open in the open, BEHIND.deep at 1. */
export function behindCutoff(shade: number): number {
  return BEHIND.open * (BEHIND.deep / BEHIND.open) ** shadeOf(shade)
}

/** The level factor of a car's voice at `shade` (0..1): 1 in the open, BEHIND.level at 1. */
export function behindLevel(shade: number): number {
  return BEHIND.level ** shadeOf(shade)
}

/**
 * The recruitment cue: a soft rising pair of notes placed where someone the operator asked over stands, so the
 * operator hears who is coming before they see them. One shot per request; a few may overlap.
 */
export const CUE = {
  /** Cues that can sound at once (each on its own panner). */
  slots: 2,
  /** [start s, length s, start Hz, end Hz]: D5 then G5, a gentle "over here". */
  notes: [[0, 0.16, 587.33, 587.33], [0.2, 0.3, 783.99, 783.99]] as readonly (readonly [number, number, number, number])[],
  rise: 0.012,
  fall: 0.12,
  amplitude: 0.32,
  overtone: 0.2,
  /** Head height, m, and the panners' inverse distance model. */
  height: 1.6,
  refDistance: 2,
  rolloff: 1,
} as const

/**
 * The ping's cue (08_Swarm/ping.ts): two short notes a fifth higher than the recruitment cue (C6 then G6), so the ear
 * tells a mark the operator set from someone coming over. Sounds on the recruitment cue's panners.
 */
export const PING = {
  /** [start s, length s, start Hz, end Hz]. */
  notes: [[0, 0.1, 1046.5, 1046.5], [0.14, 0.18, 1567.98, 1567.98]] as readonly (readonly [number, number, number, number])[],
  rise: 0.008,
  fall: 0.08,
  amplitude: 0.26,
  overtone: 0.12,
} as const

/**
 * The chime: a short confirmation when the operator's check succeeds (02_Define_The_Rules/progression.ts), or a refusal
 * when a headset's step out of a moving car is not done, head-locked, so it is heard in the ears rather than placed on
 * the street. A success is a quick rising C5, E5, G5 arpeggio; a critical success is one open chord of C4, C6 and G6
 * (notes with the same start add into a chord). One fixed sound per degree and none for a failed check: it confirms, it
 * does not escalate; the refusal is two low notes falling a fourth, at the success's level. It never covers a sound the
 * player acts on: at the ear it stays under the recruitment cue from anyone near enough to be asked over, it waits for
 * a cue or a ping that is still sounding, and a cue or a ping that starts over it fades it out (Soundscape.chime and
 * shot).
 */
export const CHIME = {
  /**
   * The chime's own gain, joined straight to the master: on/off, the volume and the limiter apply, not the cabin. The
   * chime reaches both ears whole, while the recruitment cue loses level to its panner: the inverse distance (0.4 at
   * AUDIBLE_RADIUS, 5 m, the farthest anyone is asked over from) and an equal-power pan (about 0.71 an ear). So the
   * level is set against the cue as heard from there, its peak of about 0.28 times both, near 0.08; the loudest of the
   * chimes, the chord at about 0.2, comes out near 0.06.
   */
  level: 0.3,
  /** The fade's time constant, s, when a cue or a ping starts over a chime; the chime stops six of them later. */
  fade: 0.008,
  /** [start s, length s, start Hz, end Hz]: three short notes in a row, the last held a little. */
  success: {
    notes: [[0, 0.09, 523.25, 523.25], [0.1, 0.09, 659.25, 659.25], [0.2, 0.22, 783.99, 783.99]] as readonly (readonly [number, number, number, number])[],
    rise: 0.006,
    fall: 0.08,
    amplitude: 0.18,
    overtone: 0.15,
  },
  /** Three notes at once, each quieter, so the summed chord peaks under 3 × amplitude and still under the cue. */
  critical: {
    notes: [[0, 0.45, 261.63, 261.63], [0, 0.45, 1046.5, 1046.5], [0, 0.45, 1567.98, 1567.98]] as readonly (readonly [number, number, number, number])[],
    rise: 0.008,
    fall: 0.3,
    amplitude: 0.08,
    overtone: 0.1,
  },
  /**
   * Two short notes falling a fourth, low: something asked was not done (a headset's step out of a moving car), heard
   * where nothing else says so (the page's panels do not show inside a headset).
   */
  refused: {
    notes: [[0, 0.08, 329.63, 329.63], [0.11, 0.14, 246.94, 246.94]] as readonly (readonly [number, number, number, number])[],
    rise: 0.006,
    fall: 0.06,
    amplitude: 0.18,
    overtone: 0.15,
  },
} as const

/** The chimes: a check's success or critical success, and a refusal. */
export type ChimeKind = 'success' | 'critical' | 'refused'

/**
 * The room's reverberation (acoustics.ts): a send per sound group, into one of two convolvers. When the listener's room
 * rings audibly longer or shorter (tailStep), what is sent moves over to the other one, which has the new tail, while
 * the first rings out as the street behind you does. Every tail is the same noise under another decay (renderImpulse),
 * so half way over is a tail half way between and never a dip; a convolver that has fallen silent costs nothing.
 */
export const REVERB = {
  /** How what is sent moves over from one tail to the next, as a time constant, s. */
  cross: 0.15,
  /** Glide of a send towards its wetness, s. */
  glide: 0.1,
  /** Impulses kept rendered, by their keys: room for every step of a tail, for one ear and for two. */
  cache: 32,
  /** Seed of every rendered impulse (same room, same tail). */
  seed: 0x1337,
} as const

/** Seconds between the repeated `start` events that keep a long sound's caption alive (captions.ts CAPTIONS.ttl). */
export const CAPTION_REFRESH = 3

/**
 * Speech (say): one voice at a time, at the speaker's head, following them. The audio comes whole from the operator's
 * local speech server (09_Cognition/localSpeech.ts); only its placement and level are decided here.
 */
export const SPEECH = {
  height: 1.6,
  /** Full level within this distance; tethered people stand about 1.5 m away. */
  refDistance: 1.5,
  rolloff: 1,
  /** Under the master make-up gain: a speech server's full-scale audio lands near the limiter's knee, not through it. */
  level: 0.5,
  /**
   * The share of a voice's or a cue's own reverberation that is sent to the room: the room comes back with the city,
   * brought up as a street is (LEVEL), while the voice itself goes round it.
   */
  wet: 0.5,
  /** Position glide as the speaker walks, s. */
  follow: 0.05,
  /** Fade when speech is cut (a stop, a broken tether), s: no click, and gone within a few tens of milliseconds. */
  fade: 0.015,
} as const

/**
 * Speech heard past buildings: each solid box of the city (the geometry the physics realm builds its colliders from)
 * that the line from the listener's head to the speaker's crosses closes a low-pass and lowers the level, as a voice
 * heard through or around a building sounds. Two or more walls sound the same.
 */
export const OCCLUSION = {
  /** Low-pass cutoff with nothing between, Hz: above hearing, no filtering. */
  open: 20000,
  one: { cutoff: 900, gain: 0.35 },
  more: { cutoff: 450, gain: 0.18 },
  /** Glide as the line opens or closes while the speaker walks, s. */
  glide: 0.08,
} as const

/**
 * How many boxes the straight line from `a` to `b` passes through (a slab test per box), counting up to `limit`. A box
 * below or above the line (a pier's deck, a seawall, a railing under head height) is not in the way.
 */
export function wallsBetween(boxes: readonly Box[], a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }, limit = 2): number {
  const minX = Math.min(a.x, b.x), maxX = Math.max(a.x, b.x), minZ = Math.min(a.z, b.z), maxZ = Math.max(a.z, b.z)
  const d = [b.x - a.x, b.y - a.y, b.z - a.z]
  const p = [a.x, a.y, a.z]
  let n = 0
  for (const box of boxes) {
    if (box[3] < minX || box[0] > maxX || box[5] < minZ || box[2] > maxZ) continue
    let t0 = 0, t1 = 1
    for (let k = 0; k < 3 && t0 <= t1; k++) {
      const lo = box[k], hi = box[k + 3]
      if (Math.abs(d[k]) < 1e-9) {
        if (p[k] < lo || p[k] > hi) t1 = -1
        continue
      }
      const ta = (lo - p[k]) / d[k], tb = (hi - p[k]) / d[k]
      t0 = Math.max(t0, Math.min(ta, tb))
      t1 = Math.min(t1, Math.max(ta, tb))
    }
    if (t0 <= t1 && ++n >= limit) return n
  }
  return n
}

/**
 * The speech voice's low-pass cutoff and level factor with `walls` in the way (none, one, or more): the masonry table
 * of acoustics.ts, which is OCCLUSION number for number.
 */
export function muffle(walls: number): { cutoff: number; gain: number } {
  return transmissionLoss(walls, 'masonry')
}

/**
 * The same `loss` heard from inside a car, for a voice `distance` m from the listener: whoever is out of reach of a
 * seat (CABIN.seat) is outside the glass, and as dull and as quiet as the rest of the street is in there. Somebody in
 * the car, or in the operator's ear, is as clear as on foot. (Voices do not pass the cabin's own low-pass: the city
 * does, and steps aside for them.)
 */
export function throughGlass<L extends { cutoff: number; gain: number }>(loss: L, inside: boolean, distance: number): L {
  if (!inside || !(distance > CABIN.seat)) return loss
  return { ...loss, cutoff: Math.min(loss.cutoff, CABIN.cutoff), gain: loss.gain * CABIN.outside }
}

/**
 * The city's air: the roar of the traffic too far away to be given a voice, which a street is never without. One
 * rendered loop (renderAir) played by two beds at different rates, so they never line up, one to the east of the
 * listener and one to the west: turning the head turns the city. They join the bus as everything outdoors does, so a
 * cabin muffles them, and a night keeps only a share. The air is the ground the other sounds stand on: it is not
 * counted among status().voices and is not captioned.
 */
export const AIR = {
  /** The loop, s; the band its roar lies in, Hz (a road heard from far off sits under 1 kHz); how deep its swell goes. */
  seconds: 8,
  low: 90,
  high: 900,
  swell: 0.25,
  /** The crossfade that closes the loop, s. */
  seam: 0.25,
  /** How far east and west of the listener the two beds stand, m (their panners' reference distance: no loss). */
  distance: 40,
  /** Each bed's playback rate; as many beds as rates. */
  rates: [0.94, 1.07],
  /** Its level by day before the master (the loop has unit power), and the share of it a night keeps. */
  level: 0.0028,
  night: 0.5,
  /** Seconds its level takes to follow the hour and the cabin. */
  glide: 0.8,
} as const

/**
 * How loud the city is, between the bus and the volume. A street is tens of decibels quieter than a cabin with its
 * engine running, and a loudspeaker has no such range to give, so a leveller closes most of the gap, as an ear settles
 * into a quiet place: a compressor whose threshold lies under everything there is to hear, so it always works, with a
 * ratio gentle enough and ears slow enough that a walk signal does not push the whole street down at every chirp (the
 * node adds a make-up gain of its own, which `lift` sets right). A small speaker (a phone's or a tablet's,
 * SoundscapeOptions.small) plays next to nothing under a few hundred hertz, so there the lows are taken off before the
 * leveller, which would otherwise hold everything down for a rumble nobody hears, and the result is lifted, voices
 * with it (`near`): a phone is held at arm's length in a room with a noise of its own. Six speakers share one leveller
 * (levelledSix) behind a gain of their own (`six`).
 *
 * What it comes to at the volume the city starts with, rendered offline and measured as broadcasters measure loudness
 * (ITU-R BS.1770, momentary, LUFS): a quiet street -31, a car idling at the wheel -28, pulling away -21, flat out -19;
 * on a small speaker -28, -25, -18 and -15. For scale: a broadcast programme sits at -23 (EBU R 128), and
 * recommendations from within the game industry run from -24 to -23 for a console at home and from -18 to -16 for
 * something held in the hand. The volume and the limiter come after all of it, so half the volume is a quarter of the
 * level (12 dB) for a loud passage as for a quiet one.
 */
export const LEVEL = {
  threshold: -60,
  knee: 12,
  ratio: 2.5,
  attack: 0.05,
  release: 0.8,
  lift: 0.63,
  small: { cut: 110, lift: 1.06, near: 1.6 },
  six: 6,
} as const

/**
 * The room the city makes for a voice: for as long as somebody speaks (a person or a peer in the street, the browser's
 * own voice or the operator at their microphone, Soundscape.makeRoom) everything that is not a voice is held at
 * `street` of itself, or at `cabin` in a car, whose engine is the louder of the two. It is down within `down` s or so,
 * under the first syllable, and comes back over `back` s once nobody has spoken for `hold` s, so a pause between two
 * sentences does not swing it to and fro. Nine decibels are what a voice at arm's length has over a street it is easily
 * followed in.
 *
 * Where an open microphone hears the city out of this device's own loudspeaker (setOverheard: a phone, whose echo
 * canceller is off) it comes back by `slow` dB a second instead. A detector of speech takes for a voice whatever
 * grows faster than the noise it is used to, and the page's own (vad.ts) gets used to 3.2 dB more a second: a street
 * back in a third of a second was handed to the recogniser as words, and a phone that tries to read a street has no
 * time left to play it.
 */
export const ASIDE = { street: 0.355, cabin: 0.25, down: 0.06, back: 0.3, hold: 0.35, slow: 2 } as const

/**
 * The voices of the sky (AudioFrame.sky): one comes up over `rise` s and is let go over `fall` s (time constants),
 * and follows its place and its level over `follow` s in between. Nothing that would be heard under `least` gets one
 * (the city's air is some twenty times that). The sounds themselves are rendered as the page goes along, each when the
 * first of its kind comes within earshot, in `work` s of a control pass.
 */
export const OVERHEAD = { rise: 0.35, fall: 0.25, follow: 0.08, least: 1.5e-4, work: 0.0012 } as const

/**
 * The flight that shows what the sound can do (Soundscape.fly; dome.ts lapAt says where it goes): what flies (skySound.ts
 * SKY), at `level`, straight to the ear and not through the city's leveller: about as loud as the inside of a car at
 * speed, clear of a street that has stepped back and no louder than the city ever is. If its sound is not worked out
 * yet, that is done ahead of everything else, in `rush` s of a control pass. `step` s before and after a moment say how
 * fast it moves.
 */
export const LAP = { kind: 'drone', level: 0.03, rush: 0.008, step: 0.02 } as const
const LAP_KIND = SKY_KINDS.indexOf(LAP.kind)
/** Who the city makes room for while it flies (makeRoom). */
const LAP_WHO = 'flight'

/**
 * The page worn on the listener's head (Soundscape.setWorn). As it is put on or taken off the listener is somewhere else
 * from one moment to the next, so the city falls silent within `hush` s and, `still` s later, in which its graph may be
 * made anew, comes back up over `wake` s (time constants); where a microphone hears it (ASIDE.slow), from `least` of
 * itself on.
 *
 * A head that turns must find the street where it left it. Listeners make more errors in saying where a sound is from
 * 73 ms of delay on, and hardly anybody notices less than 30 (Brungart, Kordik and Simpson, J. Audio Eng. Soc. 54,
 * 2006); over every setting another test tried, the average listener noticed 108 ms and the keenest 52 (Lindau, NAG/DAGA
 * 2009). The browser's own crossfade between two directions takes some 40 of them. So every frame is heard, and the head
 * is aimed where it will be when the line a pass draws arrives there, if it goes on turning as it did since the last
 * frame: no further than `ahead` s on, and not at all over a gap of `lapse` s or more, or half a turn, which are no
 * turning.
 */
export const WORN = { hush: 0.03, still: 0.2, wake: 0.8, least: 0.1, ahead: 0.05, lapse: 0.1 } as const

/** The meter at the graph's exit (Soundscape.level): how many samples one reading takes in. */
export const METER = 2048

/** Sample rate of the pre-rendered buffers (≥ 22.05 kHz for older WebKit; everything synthesized sits below 7 kHz). */
export const SYNTH_RATE = 24000
const SPEED_OF_SOUND = 343
/** update() runs its control pass at most this often (60 Hz displays run it every frame). */
const CONTROL_INTERVAL = 1 / 75
/**
 * The pace of the control passes, which is the picture's: a page that draws five frames a second sets every level, place
 * and rev five times a second. Up to `quick` seconds between two passes a glide is left as it is. Slower than that, one
 * whose time constant is under `drawn` of the wait is drawn out into a line (Knob) that arrives `reach` waits ahead, so
 * a pass a quarter late still finds it moving, and never later than `most` s; a line lasts `least` s or longer. The wait
 * is taken from the sound's own clock: at once when it grows, by `ease` of the way a pass when it shrinks. What a pass
 * works out for itself over time (revs, boost, load) is given no more than `step` s at once.
 */
export const PACE = {
  quick: 1 / 45,
  drawn: 2,
  reach: 1.25,
  most: 0.5,
  least: 0.005,
  ease: 0.1,
  step: 0.25,
} as const
/** Make-up gain after the volume taper; the limiter catches the rare pile-up. */
const MASTER_TRIM = 2
const MAX_VOICES = 16
/**
 * Sound the device loses, and when that is taken for more than it can play (SoundClock, Soundscape.keepUp): every
 * `window` s the time lost in it is read, and `lost` s or more, `times` windows running, makes the sound lighter
 * (GRADES). The first `grace` s count for nothing, after a start, a wake or a lightening: everything begins at once
 * then. Two clocks further apart from one reading to the next than `slept` s have slept, not stumbled. A buffer of
 * `bite` s or longer is worth bridging (SoundClock.read).
 */
export const WATCH = { window: 1, lost: 0.03, times: 2, grace: 3, slept: 2, bite: 0.015 } as const

/**
 * How much of itself the city sounds with, from all of it to the least that is still a street: how many cars have a
 * voice, how many beds the crowd and how many voices the sky, whether the street's walls answer a car (ECHO) and the
 * pavement what flies over it, how long the room's tail may be (s) and in how many channels it is worked out: one for
 * each ear, or one for both. A phone's processor plays the whole of it only in pieces, so Android
 * starts light (speakers.ts soundGrade); any other device that turns out to lose sound is made lighter as it plays,
 * a step at a time, and stays so: a city that thins out a little beats one full of holes.
 */
export const GRADES = [
  { word: 'full', voices: MAX_VOICES, beds: MURMUR.sources, sky: 6, echoes: true, tail: 2.2, channels: 2 },
  { word: 'light', voices: 3, beds: 2, sky: 2, echoes: false, tail: 0.45, channels: 1 },
  { word: 'least', voices: 2, beds: 1, sky: 1, echoes: false, tail: 0, channels: 1 },
] as const satisfies readonly { word: SoundGrade; voices: number; beds: number; sky: number; echoes: boolean; tail: number; channels: number }[]

/**
 * The sound's clock (AudioContext.currentTime) held against the wall's, for two things a control pass needs.
 *
 * Where the sound has got to. That clock moves in bites, one for each buffer the output asks for, and a steady output's
 * are long: every pass between two of them reads the same moment, and what those passes asked for would all be played in
 * one step at the next bite, however often the page draws. So between two bites the reading runs on with the wall's
 * clock, never further than the bite there is (`bite`, the context's baseLatency): the ear is given each value when it
 * was due.
 *
 * What it has lost. Where the browser counts its own gaps (`missed`, soundCheck.ts gapsOf, s) it is believed. Elsewhere
 * the two clocks tell: they keep step for as long as every buffer is ready when the output wants it, and one that is not
 * is played as silence, for which the sound's clock stands still. So the least the two have been apart in one WATCH
 * window against the least in the next is the sound lost between them, less a bite, which is how far a page that draws
 * seldom may read the least wrong.
 */
export class SoundClock {
  private least = Infinity
  private before = Infinity
  private opened = 0
  private apart = Number.NaN
  private missed = 0
  private at = 0
  /** Seconds of sound lost in the window this reading closed; −1 where it closed none. */
  lost = -1
  /** This reading was the first since the sound started or woke. */
  woke = false

  read(sound: number, wall: number, bite = 0, missed?: number): number {
    const apart = wall - sound
    this.lost = -1
    this.woke = !(Math.abs(apart - this.apart) < WATCH.slept)
    if (this.woke) {
      this.least = apart; this.before = Infinity; this.opened = wall; this.missed = missed ?? 0
    } else {
      if (apart < this.least) this.least = apart
      if (wall - this.opened >= WATCH.window) {
        this.lost = Math.max(0, missed !== undefined ? missed - this.missed : this.before < Infinity ? this.least - this.before - bite : 0)
        this.before = this.least; this.least = apart; this.opened = wall; this.missed = missed ?? 0
      }
    }
    this.apart = apart
    const run = bite >= WATCH.bite ? Math.min(bite, Math.max(0, apart - Math.min(this.least, this.before))) : 0
    this.at = Math.max(this.at, sound + run)
    return this.at
  }

  /** The sound slept (switched off, the page out of sight): what the wall's clock did meanwhile was not lost. */
  rest(): void {
    this.apart = Number.NaN
  }
}
/** Slightly different playback rates keep the beds (one shared babble loop) from phasing into each other. */
const BED_RATES = [0.97, 1, 1.025, 0.985] as const
/** Web Audio's listener as it starts: at the origin, looking down −z, +y up (where head space keeps it). */
const IDENTITY_LISTENER = [0, 0, 0, 0, 0, -1, 0, 1, 0] as const

/** NaN-safe: a bad input reads as 0, never reaches an AudioParam. */
const clamp01 = (v: number) => (v > 0 ? (v < 1 ? v : 1) : 0)

/** Web Audio's 'inverse' distance model, so the selection estimate and the panners agree. */
export function distanceGain(d: number, ref: number, rolloff: number): number {
  return ref / (ref + rolloff * (Math.max(d, ref) - ref))
}

/** Perceptual taper for the 0..1 volume control. */
export function volumeToGain(v: number): number {
  const c = clamp01(v)
  return c * c
}

function wheelRpm(speed: number): number {
  return (Math.abs(speed) / (2 * Math.PI * ENGINE.wheelRadius)) * 60
}

/** Gear index (0 = first) for `speed`, with separate up/down thresholds so a car cruising at a shift point holds its gear. */
export function selectGear(speed: number, gear: number, scale = 1): number {
  const top = ENGINE.gears.length - 1
  let g = Math.max(0, Math.min(top, Math.trunc(gear) || 0))
  const w = wheelRpm(speed) * ENGINE.finalDrive * scale
  while (g < top && w * ENGINE.gears[g] > ENGINE.upshiftRpm) g++
  while (g > 0 && w * ENGINE.gears[g] < ENGINE.downshiftRpm) g--
  return g
}

/** Engine rpm: wheel-driven rpm blended into idle (a torque converter slips at low speed), capped at the redline. */
export function engineRpm(speed: number, gear: number, scale = 1): number {
  const g = ENGINE.gears[Math.max(0, Math.min(ENGINE.gears.length - 1, Math.trunc(gear) || 0))]
  const w = wheelRpm(speed) * ENGINE.finalDrive * scale * g
  return Math.min(ENGINE.redlineRpm, Math.sqrt(ENGINE.idleRpm * ENGINE.idleRpm + w * w))
}

/** Engine load 0..1 from longitudinal acceleration (m/s²): coasting and braking are light, pulling away is heavy. */
export function engineLoad(accel: number): number {
  return clamp01(0.3 + accel * 0.35)
}

/** Engine note amplitude before distance. */
export function engineLevel(rpm: number, load: number): number {
  const rise = clamp01((rpm - ENGINE.idleRpm) / (3500 - ENGINE.idleRpm))
  return (0.16 + 0.34 * rise) * (0.5 + 0.5 * clamp01(load))
}

/** Low-pass cutoff on the engine note, Hz: brighter with revs and load. */
export function engineCutoff(rpm: number, load: number): number {
  return 160 + rpm * 0.22 + clamp01(load) * 700
}

/**
 * Tyre and road noise amplitude: negligible at walking pace, level with a cruising engine at about 50 km/h and over it
 * beyond (an engine pulling hard stays the louder of the two: the dynamics of a drive are the engine's).
 */
export function tyreLevel(speed: number): number {
  return Math.min(0.9, Math.pow(Math.abs(speed) / 14, 1.7) * 0.4)
}

/** Centre of the tyre-noise band, Hz: a road's roar sits near 1 kHz at speed, not up in the hiss. */
export function tyreCutoff(speed: number): number {
  return Math.min(2600, 420 + 32 * Math.abs(speed))
}

/**
 * A car's loudness before distance, for choosing which cars get a voice: a sedan in light driving, its engine's share
 * scaled by `loud` (carSound.ts loudnessOf: a coach is louder than a sedan, a pod is mostly its tyres).
 */
export function carLoudness(speed: number, loud = 1): number {
  return engineLevel(engineRpm(speed, selectGear(speed, 0)), 0.45) * loud + tyreLevel(speed)
}

/** Stable per-car pitch scale in [0.92, 1.08], so the fleet does not sound like one engine. */
export function carTimbre(index: number): number {
  let h = Math.imul((index | 0) + 1, 0x9e3779b1) >>> 0
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b) >>> 0
  h = (h ^ (h >>> 13)) >>> 0
  return 0.92 + (h / 4294967296) * 0.16
}

/**
 * Frequency ratio heard for a source at (sx, sz) moving with (svx, svz), listener at (lx, lz) moving with
 * (lvx, lvz): (c − v_listener·u) / (c − v_source·u), u = unit vector source → listener. Clamped.
 */
export function dopplerFactor(sx: number, sz: number, svx: number, svz: number, lx: number, lz: number, lvx: number, lvz: number): number {
  const dx = lx - sx, dz = lz - sz
  const d = Math.sqrt(dx * dx + dz * dz)
  if (!(d > 1e-3)) return 1
  const ux = dx / d, uz = dz / d
  const f = (SPEED_OF_SOUND - (lvx * ux + lvz * uz)) / (SPEED_OF_SOUND - (svx * ux + svz * uz))
  return f > 1.25 ? 1.25 : f < 0.8 ? 0.8 : f
}

/** Listener forward (0..2) and up (3..5) vectors for the camera's yaw and pitch (three.js 'YXZ' order). */
export function listenerBasis(yaw: number, pitch: number, out: Float32Array | number[]): void {
  const sy = Math.sin(yaw), cy = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch)
  out[0] = -sy * cp; out[1] = sp; out[2] = -cy * cp
  out[3] = sy * sp; out[4] = cp; out[5] = cy * sp
}

/**
 * A world point as a head at (lx, ly, lz) with the listener basis `basis` (forward 0..2, up 3..5, right = forward × up)
 * hears it: its coordinates in the frame Web Audio's listener holds at the identity (x to the right, y up, −z ahead),
 * written into `out`. The inverse of listenerBasis as a rotation, after the translation to the head: rigid, so the
 * distance to the head is unchanged, and the panners' distance model, the voice pool and the Doppler read as in world
 * space; only the azimuth and elevation come from the head.
 */
export function toHeadSpace(basis: ArrayLike<number>, lx: number, ly: number, lz: number, x: number, y: number, z: number, out: { x: number; y: number; z: number }): void {
  const fx = basis[0], fy = basis[1], fz = basis[2], ux = basis[3], uy = basis[4], uz = basis[5]
  const rx = fy * uz - fz * uy, ry = fz * ux - fx * uz, rz = fx * uy - fy * ux
  const dx = x - lx, dy = y - ly, dz = z - lz
  out.x = dx * rx + dy * ry + dz * rz
  out.y = dx * ux + dy * uy + dz * uz
  out.z = -(dx * fx + dy * fy + dz * fz)
}

/** Murmur level 0..1: saturating in the number of people near the camera, lower at night, busier while people cross. */
export function murmurLevel(near: number, waiting: number, crossing: number, daylight: number): number {
  const density = 1 - Math.exp(-Math.max(0, near || 0) / MURMUR.crowdScale)
  const busy = Math.max(0, crossing || 0) / Math.max(1, (waiting || 0) + (crossing || 0))
  return density * (0.3 + 0.7 * clamp01(daylight)) * (0.85 + 0.15 * clamp01(busy))
}

/**
 * Where the murmur beds sit: both sidewalks of the street the listener is on, `spread` metres ahead of and
 * behind them. Near an intersection that lands close to its four corners whichever street is chosen, so
 * the layout does not jump when the choice flips. Writes (x, z) pairs into out[0..7].
 */
export function murmurLayout(lx: number, lz: number, out: Float32Array | number[]): void {
  const p = CITY.pitch
  const sx = Math.round(lx / p) * p, sz = Math.round(lz / p) * p
  const alongX = Math.abs(lz - sz) <= Math.abs(lx - sx)
  let o = 0
  for (let side = -1; side <= 1; side += 2) {
    for (let a = -1; a <= 1; a += 2) {
      if (alongX) { out[o++] = lx + a * MURMUR.spread; out[o++] = sz + side * CITY.lane }
      else { out[o++] = sx + side * CITY.lane; out[o++] = lz + a * MURMUR.spread }
    }
  }
}

/** Slow swell (0.55..1) on murmur bed `i`: crowds ebb and flow over tens of seconds. */
export function murmurSwell(t: number, i: number): number {
  const w = 0.6 * Math.sin(2 * Math.PI * 0.07 * t + i * 1.9) + 0.4 * Math.sin(2 * Math.PI * 0.19 * t + i * 4.1)
  return 0.775 + 0.225 * w
}

/** The air's level 0..1 for the hour: whole by day, AIR.night of it in the dead of night. */
export function airLevel(daylight: number): number {
  return AIR.night + (1 - AIR.night) * clamp01(daylight)
}

/** Samples in the air's loop at `sampleRate`. */
export function airLength(sampleRate: number): number {
  return Math.round(sampleRate * AIR.seconds)
}

/**
 * The air's loop: noise through a high-pass at AIR.low and two low-passes at AIR.high (a far road's roar, with no
 * hiss on top of it), swelling slowly by AIR.swell, at unit power. The swell runs a whole number of times through the
 * loop and the seam is an equal-power crossfade into what the noise did next, so `out` loops without a click.
 */
export function renderAir(out: Float32Array, sampleRate: number, seed: number): void {
  const n = out.length
  if (n === 0) return
  const rng = createRng(seed)
  const seam = Math.min(n, Math.round(sampleRate * AIR.seam))
  const settle = Math.round(sampleRate * 0.1)
  const lowpass = 1 - Math.exp((-2 * Math.PI * AIR.high) / sampleRate), highpass = 1 - Math.exp((-2 * Math.PI * AIR.low) / sampleRate)
  const tail = new Float32Array(seam)
  let a = 0, b = 0, under = 0
  for (let i = -settle; i < n + seam; i++) {
    const white = rng() * 2 - 1
    a += lowpass * (white - a)
    b += lowpass * (a - b)
    under += highpass * (b - under)
    const y = b - under
    if (i < 0) continue
    if (i < n) out[i] = y
    else tail[i - n] = y
  }
  // What followed the loop's end is faded out over the loop's start as the start fades in: the end runs on into it.
  for (let i = 0; i < seam; i++) {
    const t = (i + 0.5) / seam
    out[i] = out[i] * Math.sin((t * Math.PI) / 2) + tail[i] * Math.cos((t * Math.PI) / 2)
  }
  let power = 0
  for (let i = 0; i < n; i++) {
    const t = (i / n) * 2 * Math.PI
    out[i] *= 1 + AIR.swell * (0.6 * Math.sin(t + 0.7) + 0.4 * Math.sin(3 * t + 2.1))
    power += out[i] * out[i]
  }
  const k = power > 0 ? 1 / Math.sqrt(power / n) : 0
  for (let i = 0; i < n; i++) out[i] *= k
}

/**
 * A reading of the meter: the mean (root mean square) and the peak of `samples` in dB relative to full level,
 * floored at −120 (silence, or a sample that is not a number, which counts as nothing).
 */
export function levelOf(samples: ArrayLike<number>): { rms: number; peak: number } {
  let sum = 0, peak = 0
  for (let i = 0; i < samples.length; i++) {
    const v = samples[i]
    if (!(v === v)) continue
    sum += v * v
    const m = v < 0 ? -v : v
    if (m > peak) peak = m
  }
  const db = (x: number): number => (x > 1e-6 ? 20 * Math.log10(x) : -120)
  return { rms: samples.length > 0 ? db(Math.sqrt(sum / samples.length)) : -120, peak: db(peak) }
}

/** The meter's phone band (Soundscape.bandLevel): a phone's own loudspeaker plays almost nothing under about this, Hz. */
export const BAND_LOW = 450
/** Seconds of the band's filters left out at the start of each reading, so the window's own start is no step (the
 *  filters' ring has fallen some 50 dB by then). */
const BAND_SETTLE = 0.003

/**
 * A reading of the meter in the band a phone's own loudspeaker plays: `samples` (at `rate` Hz) through two
 * second-order high-passes at `lowHz` (Butterworth, as such a speaker rolls off its lows), then the mean and the peak
 * in dB relative to full level as levelOf reads them. The filters start as if the first sample had always been there,
 * and their first BAND_SETTLE seconds are left out. A sample that is not a number counts as nothing; a rate or a band
 * that makes no sense reads the whole band (levelOf). Allocation-free. Soundscape.bandLevel reads the meter with it.
 */
export function bandLevelOf(samples: ArrayLike<number>, rate: number, lowHz: number = BAND_LOW): { rms: number; peak: number } {
  if (!(rate > 0) || !(lowHz > 0) || !(lowHz < rate / 2)) return levelOf(samples)
  const w = (2 * Math.PI * lowHz) / rate, c = Math.cos(w), al = Math.sin(w) * Math.SQRT1_2, a0 = 1 + al
  const b0 = (1 + c) / 2 / a0, b1 = -(1 + c) / a0, a1 = (-2 * c) / a0, a2 = (1 - al) / a0
  const n = samples.length, skip = Math.min(n, Math.ceil(rate * BAND_SETTLE))
  const at0 = n > 0 ? samples[0] : 0
  let x1 = at0 === at0 ? at0 : 0, x2 = x1, y1 = 0, y2 = 0, u1 = 0, u2 = 0, z1 = 0, z2 = 0
  let sum = 0, peak = 0
  for (let i = 0; i < n; i++) {
    let x = samples[i]
    if (!(x === x)) x = 0
    const y = b0 * x + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2
    x2 = x1; x1 = x; y2 = y1; y1 = y
    const z = b0 * y + b1 * u1 + b0 * u2 - a1 * z1 - a2 * z2
    u2 = u1; u1 = y; z2 = z1; z1 = z
    if (i < skip) continue
    sum += z * z
    const m = z < 0 ? -z : z
    if (m > peak) peak = m
  }
  const db = (v: number): number => (v > 1e-6 ? 20 * Math.log10(v) : -120)
  return { rms: n > skip ? db(Math.sqrt(sum / (n - skip))) : -120, peak: db(peak) }
}

const topCar = new Int32Array(MAX_VOICES)
const topScore = new Float64Array(MAX_VOICES)
const before = new Int32Array(MAX_VOICES)

/**
 * Chooses which cars the voice pool plays, in place: `slots[j]` is voice j's car index (−1 = idle) and
 * `age[j]` how long it has held it. The loudest cars at the listener win (the driven car always does);
 * a voiced car keeps a `VOICE.keep` advantage and cannot be displaced for `VOICE.minHold` seconds, and a car
 * that keeps its voice keeps the same slot. New cars take idle slots before just-released ones, which
 * still have to fade. A car marked in `spent` (its engine off and run down) is heard only by its tyres, so one that
 * stands takes no voice. Allocation-free (module scratch). Returns how many slots changed.
 */
export function assignVoices(cars: readonly CarSample[], lx: number, lz: number, dt: number, slots: Int32Array, age: Float32Array, spent?: Uint8Array): number {
  const k = Math.min(slots.length, age.length, MAX_VOICES)
  const step = dt > 0 ? dt : 0
  let n = 0
  for (let j = 0; j < k; j++) before[j] = slots[j]
  for (let i = 0; i < cars.length; i++) {
    const c = cars[i]
    if (!Number.isFinite(c.x + c.z + c.speed + c.heading)) continue
    let held = -1
    for (let j = 0; j < k; j++) if (slots[j] === i) { held = j; break }
    let s: number
    if (c.player) s = Infinity
    else {
      const dx = c.x - lx, dz = c.z - lz
      const d = Math.sqrt(dx * dx + dz * dz)
      if (!(d <= (held >= 0 ? VOICE.maxDistance * VOICE.release : VOICE.maxDistance))) continue
      const quiet = spent !== undefined && spent[i] === 1
      s = carLoudness(c.speed, quiet ? 0 : c.kind === undefined ? 1 : loudnessOf(powertrainOf(c.kind))) * distanceGain(d, VOICE.refDistance, VOICE.rolloff)
      if (quiet && !(s > VOICE.heard)) continue
      if (held >= 0) s = age[held] < VOICE.minHold ? 1e9 : s * VOICE.keep
    }
    if (n === k && !(s > topScore[k - 1])) continue
    let p = n < k ? n++ : k - 1
    while (p > 0 && s > topScore[p - 1]) { topScore[p] = topScore[p - 1]; topCar[p] = topCar[p - 1]; p-- }
    topScore[p] = s
    topCar[p] = i
  }
  let idle = 0
  for (let j = 0; j < k; j++) {
    const car = slots[j]
    if (car < 0) { idle |= 1 << j; continue }
    let kept = false
    for (let t = 0; t < n; t++) if (topCar[t] === car) { kept = true; break }
    if (!kept) slots[j] = -1
  }
  for (let t = 0; t < n; t++) {
    const car = topCar[t]
    let placed = false
    for (let j = 0; j < k; j++) if (slots[j] === car) { placed = true; break }
    if (placed) continue
    let free = -1
    for (let j = 0; j < k; j++) if (slots[j] < 0 && (idle & (1 << j)) !== 0) { free = j; break }
    if (free < 0) for (let j = 0; j < k; j++) if (slots[j] < 0) { free = j; break }
    if (free < 0) break
    slots[free] = car
  }
  let changes = 0
  for (let j = 0; j < k; j++) {
    if (slots[j] !== before[j]) { changes++; age[j] = 0 }
    else age[j] = slots[j] < 0 ? 0 : age[j] + step
  }
  return changes
}

/** Uniform white noise in [−1, 1). */
export function renderNoise(out: Float32Array, seed: number): void {
  const rng = createRng(seed)
  for (let i = 0; i < out.length; i++) out[i] = rng() * 2 - 1
}

/**
 * Unintelligible crowd babble: `talkers` synthetic voices, each a glottal buzz plus breath through two
 * random formant resonators, gated into syllables (≈ 4 Hz) and words with pauses. Band-limited to the
 * speech band by the resonators; the loop seam is an equal-power crossfade, so `out` loops without a click.
 * Rendered in small steps (about `chunk` voiced samples each, ~1 ms) so the Soundscape can spread the work
 * over frames instead of stalling the gesture that unlocks audio; renderBabble() runs every step at once.
 */
export class BabbleRender {
  readonly out: Float32Array
  private readonly mix: Float32Array
  private readonly rng: () => number
  private readonly sampleRate: number
  private readonly work: Generator<void, void, void>
  private finished = false

  constructor(out: Float32Array, sampleRate: number, seed: number, talkers: number = MURMUR.talkers, chunk = Math.round(sampleRate / 4)) {
    this.out = out
    this.sampleRate = sampleRate
    this.rng = createRng(seed)
    // Rendered past the loop end by the seam length, which is folded back into the head at the end.
    this.mix = new Float32Array(out.length + Math.min(out.length >> 2, Math.round(sampleRate * 0.25)))
    this.work = this.run(talkers, Math.max(1, chunk))
  }

  get done(): boolean {
    return this.finished
  }

  /** Renders the next chunk (the last step folds the seam and normalises into `out`). True once finished. */
  step(): boolean {
    if (!this.finished && this.work.next().done) this.finished = true
    return this.finished
  }

  private *run(talkers: number, chunk: number): Generator<void, void, void> {
    const { mix, rng, sampleRate } = this
    const total = mix.length
    let budget = 0
    for (let k = 0; k < talkers; k++) {
      const f0 = rng() < 0.5 ? 95 + rng() * 45 : 175 + rng() * 60
      let phase = rng()
      let i = Math.floor(rng() * sampleRate * 0.4)
      while (i < total) {
        const syllables = 1 + Math.floor(rng() * 4)
        const wordPitch = f0 * (0.9 + rng() * 0.2)
        for (let s = 0; s < syllables && i < total; s++) {
          const len = Math.round(sampleRate * (0.11 + rng() * 0.2))
          const f1 = 300 + rng() * 500, f2 = 900 + rng() * 1400
          const voiced = 0.6 + rng() * 0.35
          const amp = 0.5 + rng() * 0.5
          phase = syllable(mix, i, Math.min(len, total - i), len, phase, wordPitch, f1, f2, voiced, amp, sampleRate, rng)
          i += len
          budget += len
          if (budget >= chunk) { budget = 0; yield }
        }
        i += Math.round(sampleRate * (0.08 + rng() * 0.45))
      }
    }
    yield
    this.finish()
  }

  private finish(): void {
    const { mix, out } = this
    const n = out.length, fade = mix.length - n
    for (let t = 0; t < n; t++) out[t] = mix[t]
    for (let t = 0; t < fade; t++) {
      const a = (t / fade) * Math.PI * 0.5
      out[t] = mix[t] * Math.sin(a) + mix[n + t] * Math.cos(a)
    }
    let sum = 0, peak = 0
    for (let t = 0; t < n; t++) { sum += out[t] * out[t]; peak = Math.max(peak, Math.abs(out[t])) }
    const rms = Math.sqrt(sum / Math.max(1, n))
    const gain = rms > 0 ? Math.min(0.2 / rms, 0.95 / peak) : 0
    for (let t = 0; t < n; t++) out[t] *= gain
  }
}

/** One-shot babble render (see BabbleRender). */
export function renderBabble(out: Float32Array, sampleRate: number, seed: number, talkers: number = MURMUR.talkers): void {
  const job = new BabbleRender(out, sampleRate, seed, talkers)
  while (!job.step()) { /* next chunk */ }
}

/**
 * Adds one syllable (`count` of its `len` samples, from `start`) to `mix`: buzz at `pitch` falling ~15 %
 * plus breath, through band-pass resonators at formants f1 and f2 (RBJ constant-peak, Q 6 and 8), under a
 * sin² envelope. The envelope follows the resonators and is zero at both edges, so starting each syllable
 * from fresh filter state cannot click. Returns the buzz phase to carry into the next syllable.
 */
function syllable(mix: Float32Array, start: number, count: number, len: number, phase: number, pitch: number, f1: number, f2: number, voiced: number, amp: number, sampleRate: number, rng: () => number): number {
  const w1 = (2 * Math.PI * f1) / sampleRate, al1 = Math.sin(w1) / 12, n1 = 1 + al1
  const w2 = (2 * Math.PI * f2) / sampleRate, al2 = Math.sin(w2) / 16, n2 = 1 + al2
  const a1 = (-2 * Math.cos(w1)) / n1, a2 = (1 - al1) / n1, b1 = al1 / n1
  const c1 = (-2 * Math.cos(w2)) / n2, c2 = (1 - al2) / n2, d1 = al2 / n2
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0, z1 = 0, z2 = 0
  for (let t = 0; t < count; t++) {
    const u = t / len
    phase += (pitch * (1.08 - 0.16 * u)) / sampleRate
    if (phase >= 1) phase -= 1
    const x = voiced * (2 * phase - 1) + (1 - voiced) * (rng() * 2 - 1)
    const y = b1 * (x - x2) - a1 * y1 - a2 * y2
    const z = d1 * (x - x2) - c1 * z1 - c2 * z2
    x2 = x1; x1 = x; y2 = y1; y1 = y; z2 = z1; z1 = z
    const env = Math.sin(Math.PI * u)
    mix[start + t] += amp * env * env * (0.7 * y + 0.45 * z)
  }
  return phase
}

/** Samples in one loop of the signal tone for `axis`. */
export function signalToneLength(axis: 'ew' | 'ns', sampleRate: number): number {
  return Math.round(APS[axis].period * sampleRate)
}

/**
 * One loop of the walk tone for `axis`: soft-edged notes (raised-cosine rise and fall), a quiet
 * overtone, silence between them, so the loop point is click-free.
 */
export function renderSignalTone(axis: 'ew' | 'ns', sampleRate: number, out: Float32Array): void {
  renderNotes(APS[axis], sampleRate, out)
}

/** Samples in the recruitment cue: its last note, and a little silence so it ends on nothing. */
export function cueLength(sampleRate: number): number {
  const end = Math.max(...CUE.notes.map(([start, length]) => start + length))
  return Math.round((end + 0.02) * sampleRate)
}

/** The recruitment cue, rendered like the walk tones (raised-cosine edges, a quiet overtone). */
export function renderCue(sampleRate: number, out: Float32Array): void {
  renderNotes(CUE, sampleRate, out)
}

/** Samples in the ping's cue: its last note, and a little silence so it ends on nothing. */
export function pingLength(sampleRate: number): number {
  const end = Math.max(...PING.notes.map(([start, length]) => start + length))
  return Math.round((end + 0.02) * sampleRate)
}

/** The ping's cue, rendered like the recruitment cue. */
export function renderPing(sampleRate: number, out: Float32Array): void {
  renderNotes(PING, sampleRate, out)
}

/** Samples in the check chime of `kind`: its last note, and a little silence so it ends on nothing. */
export function chimeLength(kind: ChimeKind, sampleRate: number): number {
  const end = Math.max(...CHIME[chimeSpec(kind)].notes.map(([start, length]) => start + length))
  return Math.round((end + 0.02) * sampleRate)
}

/** The check chime of `kind`, rendered like the recruitment cue (raised-cosine edges, a quiet overtone). */
export function renderChime(kind: ChimeKind, sampleRate: number, out: Float32Array): void {
  renderNotes(CHIME[chimeSpec(kind)], sampleRate, out)
}

/** A chime's spec by kind; anything unknown is a success's, as before there were three. */
const chimeSpec = (kind: ChimeKind): ChimeKind => (kind === 'critical' || kind === 'refused' ? kind : 'success')

interface NoteSpec {
  notes: readonly (readonly [number, number, number, number])[]
  rise: number
  fall: number
  amplitude: number
  overtone: number
}

function renderNotes(spec: NoteSpec, sampleRate: number, out: Float32Array): void {
  out.fill(0)
  for (const [start, length, f0, f1] of spec.notes) {
    const first = Math.round(start * sampleRate), count = Math.round(length * sampleRate)
    const rise = Math.max(1, Math.round(spec.rise * sampleRate)), fall = Math.max(1, Math.round(spec.fall * sampleRate))
    let phase = 0
    for (let t = 0; t < count && first + t < out.length; t++) {
      const u = t / count
      phase += (2 * Math.PI * (f0 + (f1 - f0) * u)) / sampleRate
      let env = 1
      if (t < rise) env = 0.5 - 0.5 * Math.cos((Math.PI * t) / rise)
      else if (t >= count - fall) env = 0.5 - 0.5 * Math.cos((Math.PI * (count - t)) / fall)
      out[first + t] += spec.amplitude * env * (Math.sin(phase) + spec.overtone * Math.sin(2 * phase)) / (1 + spec.overtone)
    }
  }
}

const noop = (): void => {}

/** A pool size option: an integer within 1..max, the default when absent or not a number. */
const poolSize = (v: number | undefined, fallback: number, max: number): number =>
  (v === undefined || !Number.isFinite(v) ? fallback : Math.max(1, Math.min(max, Math.floor(v))))

/**
 * Web Audio takes single-precision floats (WebIDL `float`): NaN, ±Infinity and any double that rounds past
 * ±3.4e38 throw a TypeError, which inside update() would take the frame loop down. False for all of them.
 */
const representable = (v: number): boolean => v > -3.4e38 && v < 3.4e38

/**
 * k-rate where the browser supports it. Chrome and WebKit otherwise take the per-sample path while a glide
 * runs: panner azimuth and distance for all 128 samples of every quantum (on every panner as soon as the
 * listener moves, which is every frame) and biquad coefficients per sample. HRTF pans per quantum anyway,
 * and 2.7 ms steps under a 12–100 ms glide are inaudible. Gains stay a-rate so fades remain smooth.
 */
function kRate(p: AudioParam): AudioParam {
  if ('automationRate' in p) try { p.automationRate = 'k-rate' } catch { /* a fixed-rate param */ }
  return p
}

/**
 * A filter worked out once a block: all four of its parameters k-rate, since one left as it comes has Chromium work
 * the filter's coefficients out for every sample while any of them moves.
 */
function filterOn(ctx: AudioContext): BiquadFilterNode {
  const f = ctx.createBiquadFilter()
  for (const p of [f.frequency, f.detune, f.Q, f.gain] as (AudioParam | undefined)[]) if (p) kRate(p)
  return f
}

/**
 * The control pass under way, as its glides need to know it: how long passes take to come round (`gap`, s), whether that
 * is `slow` (PACE.quick), and how far ahead of it a line is drawn (`lead`, s). Set as a pass begins and cleared as it
 * ends (one pass runs at a time, whoever's): a glide asked for from anywhere else goes as it always did.
 */
const PASS = { gap: 0, lead: 0, slow: false }

/**
 * An AudioParam that follows the city. It has a dead band (no automation event for a change nobody would hear) and
 * never schedules a value Web Audio cannot hold.
 *
 * A glide closes in on its value: fast at first, then slower, and there. Passes that come round faster than that make
 * one smooth movement of many glides. Passes that come round slower (PACE) would make a stair of them, a rush and a
 * wait at every pass, in every place, level and rev at once: a city that stutters along with its picture. There a
 * value goes in a straight line instead, which arrives no sooner than the next pass is due, and the next line starts
 * where this one ends: the ear is given the way between two passes that the eye is not.
 *
 * A place (`straight`) goes in lines at every pace. Chromium works a glide on a k-rate parameter out step by step, one
 * step each time the value is read, and a block reads the listener's once for every panner: the listener would run ahead
 * of the panners, and the more of them there are the further. Where a line stands is a matter of the time alone, so the
 * listener and every sound keep the distances they were given.
 */
class Knob {
  readonly param: AudioParam
  /** Where the value is bound for (NaN: not known). */
  private last = Number.NaN
  private readonly eps: number
  private readonly rel: number
  private readonly straight: boolean
  /**
   * The way there: from `a` at `t` in a line to `due`, or, with a `tau`, closing in from `t` on. Nothing is scheduled
   * before `due`, so while a line is under way the next movement starts at its end; `pa` at `pt` is where the one
   * under way until `t` began.
   */
  private a = Number.NaN
  private t = -Infinity
  private due = -Infinity
  private tau = 0
  private pa = Number.NaN
  private pt = -Infinity

  constructor(param: AudioParam, eps: number, rel = 0, straight = false) {
    this.param = param
    this.eps = eps
    this.rel = rel
    this.straight = straight
  }

  /** The value at time `x` (NaN where nobody knows: after a burst, or before the first value). */
  private at(x: number): number {
    if (x < this.t) return x <= this.pt ? this.pa : this.pa + ((this.a - this.pa) * (x - this.pt)) / (this.t - this.pt)
    if (this.tau > 0) {
      const left = Math.exp((this.t - x) / this.tau)
      return left < 1e-3 ? this.last : this.last + (this.a - this.last) * left
    }
    return x >= this.due ? this.last : this.a + ((this.last - this.a) * (x - this.t)) / (this.due - this.t)
  }

  /** The value sets off from `a` at `from` for `v`: in a line to `due`, or closing in with `tau`. */
  private go(a: number, from: number, v: number, due: number, tau: number): void {
    this.pa = this.a; this.pt = this.t
    this.a = a; this.t = from; this.last = v; this.due = due; this.tau = tau
  }

  glide(v: number, now: number, tau: number): void {
    if (!representable(v) || Math.abs(v - this.last) <= this.eps + this.rel * Math.abs(v)) return
    const from = Math.max(now, this.due), a = this.at(from)
    if (PASS.lead > 0 && (this.straight || (PASS.slow && tau < PACE.drawn * PASS.gap)) && a === a) {
      const due = Math.max(now + PASS.lead, from + PACE.least)
      if (from === now) this.param.setValueAtTime(a, now)
      this.param.linearRampToValueAtTime(v, due)
      this.go(a, from, v, due, 0)
    } else {
      this.param.setTargetAtTime(v, from, tau)
      this.go(a, from, v, from, tau)
    }
  }

  /** A glide no later pass follows up (a voice let go of, a switch thrown): it starts now, whatever line was under way. */
  fade(v: number, now: number, tau: number): void {
    const drawn = this.due > now
    if (!representable(v) || (!drawn && Math.abs(v - this.last) <= this.eps + this.rel * Math.abs(v))) return
    const a = this.at(now)
    if (drawn) this.hold(a, now)
    this.param.setTargetAtTime(v, now, tau)
    this.go(a, now, v, now, tau)
  }

  /** Calls off everything still to come, and leaves the value at `a`, where it has got to. */
  private hold(a: number, now: number): void {
    this.param.cancelScheduledValues(now)
    if (a === a) this.param.setValueAtTime(a, now)
  }

  jump(v: number, now: number): void {
    if (!representable(v)) return
    this.param.cancelScheduledValues(now)
    this.param.setValueAtTime(v, now)
    this.settle(v, now)
  }

  /** As jump(), but in a few `tau` instead of in no time: whatever was scheduled is called off, and the value goes over. */
  snap(v: number, now: number, tau: number): void {
    if (!representable(v)) return
    const a = this.at(now)
    if (this.due > now) this.hold(a, now)
    else this.param.cancelScheduledValues(now)
    this.param.setTargetAtTime(v, now, tau)
    this.go(a, now, v, now, tau)
  }

  /** A burst: at `when` the value steps to `v`, then dies away with `tau`. The next glide or jump is always sent. */
  strike(v: number, when: number, tau: number): void {
    if (!representable(v)) return
    this.param.setValueAtTime(v, when)
    this.param.setTargetAtTime(0, when + 0.002, tau)
    this.settle(Number.NaN, -Infinity)
  }

  /** Calls off every burst still to come and lets what sounds die away with `tau`. */
  hush(now: number, tau: number): void {
    this.param.cancelScheduledValues(now)
    this.param.setTargetAtTime(0, now, tau)
    this.settle(0, now)
  }

  /** The value stands at `v` from `now` on (NaN: nobody knows where it is). */
  private settle(v: number, now: number): void {
    this.a = this.last = this.pa = v
    this.t = this.pt = now
    this.due = now
    this.tau = 0
  }
}

/**
 * A soundscape in head space (SoundscapeOptions.space 'head'): the head every panner is placed against. `at` is the
 * listener's world position (0..2, NaN before the first control pass) and `basis` its forward and up; `on` once a pass
 * has set them; `cut` for the pass after a turn of 90° or more, when every source jumps instead of sweeping round the
 * head; `out` the scratch toHeadSpace writes into. A surround output has one in either space (`ring`): its speakers
 * stand round the head, so every sound is placed against the head, as a share for each speaker.
 */
interface HeadFrame {
  on: boolean
  cut: boolean
  ring: boolean
  readonly at: Float32Array
  readonly basis: Float32Array
  readonly out: { x: number; y: number; z: number }
}

/** The six gains ringGains writes for the Spatial being placed (one at a time: a scratch). */
const SHARES = new Float32Array(SPEAKERS.channels)

/**
 * A sound's place. For two channels: an HRTF panner positioned through its AudioParams, or setPosition() where those
 * are missing; `node` is the panner, which a source joins and which sounds. On a surround output (HeadFrame.ring):
 * the sound, taken as one channel, through a gain for each ring speaker into the six channels of `out` (speakers.ts
 * ringGains, with the distance the panner would have applied); a source joins `node`, and `out` sounds.
 */
class Spatial {
  readonly node: AudioNode
  readonly out: AudioNode
  hrtf: boolean
  private readonly panner: PannerNode | null
  private readonly px: Knob | null
  private readonly py: Knob | null
  private readonly pz: Knob | null
  /** A surround output's gains by channel (null at the subwoofer's), or null: a panner places the sound. */
  private readonly shares: readonly (Knob | null)[] | null
  private readonly ref: number
  private readonly rolloff: number
  /** The head this panner is placed relative to (head space), or null: world coordinates go straight to the node. */
  private readonly head: HeadFrame | null
  /** Last position sent; NaN until the first placement, which jumps instead of sweeping in from the origin. */
  private lx = Number.NaN
  private ly = Number.NaN
  private lz = Number.NaN

  constructor(ctx: AudioContext, ref: number, rolloff: number, head: HeadFrame | null = null, model: PanningModelType = 'HRTF') {
    this.head = head
    this.ref = ref
    this.rolloff = rolloff
    if (head && head.ring) {
      // One channel in, whatever joins (a peer's stream may have two): each speaker plays a share of the one sound.
      const input = ctx.createGain()
      input.channelCount = 1
      input.channelCountMode = 'explicit'
      const merger = ctx.createChannelMerger(SPEAKERS.channels)
      const shares: (Knob | null)[] = new Array<Knob | null>(SPEAKERS.channels).fill(null)
      for (const [channel] of SPEAKERS.ring) {
        const g = ctx.createGain()
        g.gain.value = 0
        input.connect(g)
        g.connect(merger, 0, channel)
        shares[channel] = new Knob(g.gain, 1e-4, 0.01)
      }
      this.node = input
      this.out = merger
      this.shares = shares
      this.panner = null
      this.hrtf = false
      this.px = this.py = this.pz = null
      return
    }
    const p = ctx.createPanner()
    try { p.panningModel = model } catch { /* keeps equalpower */ }
    p.distanceModel = 'inverse'
    p.refDistance = ref
    p.rolloffFactor = rolloff
    p.maxDistance = 10000
    this.node = p
    this.out = p
    this.panner = p
    this.shares = null
    this.hrtf = p.panningModel === 'HRTF'
    const params = typeof (p as Partial<PannerNode>).positionX === 'object'
    this.px = params ? new Knob(kRate(p.positionX), 0.01, 0, true) : null
    this.py = params ? new Knob(kRate(p.positionY), 0.01, 0, true) : null
    this.pz = params ? new Knob(kRate(p.positionZ), 0.01, 0, true) : null
    // Which way the source faces never changes (these are points, not horns), but its three parameters are a-rate as
    // they come, and one a-rate parameter is enough for Chromium to work the whole panner out again for every sample
    // while anything moves (panner_handler.cc, IsAudioRate over all six): some seven times the work of an HRTF panner
    // and seventeen of an equal-power one, measured, and more than a phone's audio thread has to give.
    for (const facing of [p.orientationX, p.orientationY, p.orientationZ] as (AudioParam | undefined)[]) if (facing) kRate(facing)
  }

  /** From now on weighed left against right instead of heard through a head's own filtering (a fraction of the work). */
  flatten(): void {
    if (!this.panner || !this.hrtf) return
    try { this.panner.panningModel = 'equalpower' } catch { return }
    this.hrtf = false
  }

  /** World coordinates in; in head space they are taken relative to the head before they reach the node. */
  place(x: number, y: number, z: number, now: number, tau: number): void {
    const h = this.head
    if (h && h.on) {
      toHeadSpace(h.basis, h.at[0], h.at[1], h.at[2], x, y, z, h.out)
      x = h.out.x; y = h.out.y; z = h.out.z
      // The head turned round in one pass: every source is on the other side now, nothing sweeps through the head.
      if (h.cut) { this.put(x, y, z, now, this.shares ? SPEAKERS.cut : undefined); return }
    }
    this.put(x, y, z, now, tau)
  }

  private put(x: number, y: number, z: number, now: number, tau?: number): void {
    const shares = this.shares
    if (shares) {
      if (!representable(x) || !representable(y) || !representable(z)) return
      // Where a panner would be set at once, the speakers' gains move in SPEAKERS.snap: a step in a gain is a click
      // if anything sounds through it, and a sound that starts a hundredth of a second on finds them arrived. Only
      // the first placement, with nothing behind it, is a step.
      const first = Number.isNaN(this.lx)
      this.lx = x; this.ly = y; this.lz = z
      ringGains(x, y, z, distanceGain(Math.hypot(x, y, z), this.ref, this.rolloff), SHARES)
      for (let c = 0; c < shares.length; c++) {
        const k = shares[c]
        if (!k) continue
        if (first) k.jump(SHARES[c], now)
        else if (tau === undefined) k.snap(SHARES[c], now, SPEAKERS.snap)
        else k.glide(SHARES[c], now, tau)
      }
      return
    }
    if (tau === undefined || Number.isNaN(this.lx)) {
      if (this.px && this.py && this.pz) {
        if (!representable(x) || !representable(y) || !representable(z)) return
        this.px.jump(x, now); this.py.jump(y, now); this.pz.jump(z, now)
        this.lx = x; this.ly = y; this.lz = z
      } else this.set(x, y, z)
      return
    }
    if (this.px && this.py && this.pz) {
      this.px.glide(x, now, tau); this.py.glide(y, now, tau); this.pz.glide(z, now, tau)
      this.lx = x; this.ly = y; this.lz = z
    } else this.set(x, y, z)
  }

  private set(x: number, y: number, z: number): void {
    // `!(… <= ε)`: the NaN of the first call must count as a move.
    if (!this.panner || !representable(x) || !representable(y) || !representable(z)) return
    if (!(Math.abs(x - this.lx) + Math.abs(y - this.ly) + Math.abs(z - this.lz) <= 0.01)) {
      this.lx = x; this.ly = y; this.lz = z
      this.panner.setPosition(x, y, z)
    }
  }

  /** World coordinates in, as place(); the node is set at once, never glided. */
  jump(x: number, y: number, z: number, now: number): void {
    const h = this.head
    if (h && h.on) {
      toHeadSpace(h.basis, h.at[0], h.at[1], h.at[2], x, y, z, h.out)
      x = h.out.x; y = h.out.y; z = h.out.z
    }
    this.put(x, y, z, now)
  }
}

/** One echo of a voice: the whole of it, delayed, at its mirror image in a facade. */
interface Echo {
  pan: Spatial
  delay: Knob
  gain: Knob
}

interface CarVoice {
  /** The engine's place: its own note, the roughness, the whine and the tyres sound from here. */
  pan: Spatial
  /** The exhaust's tips, for a car near enough to tell its tail from its nose (VOICE.tail). */
  tail: Spatial
  freq: Knob
  engineCut: Knob
  engineGain: Knob
  tyreCut: Knob
  tyreGain: Knob
  /** The exhaust: its oscillator's rate, its low-pass, and its level into the tail panner (near) and the engine's (far). */
  pipeFreq: Knob
  pipeCut: Knob
  pipeNear: Knob
  pipeFar: Knob
  /** The pipe's two resonances and the roughness noise's band: set when the voice takes a car, while it is silent. */
  formants: readonly [BiquadFilterNode, BiquadFilterNode]
  raspBand: BiquadFilterNode
  /** Combustion's roughness: its steady level, and how deeply the engine's pulses modulate it. */
  raspGain: Knob
  raspDepth: Knob
  /** A motor's or a turbocharger's whine. */
  whineFreq: Knob
  whineGain: Knob
  /** A sliding tyre's squeal. */
  squealCut: Knob
  squealGain: Knob
  /** The buildings between the car and the ear (BEHIND): both panners pass through this low-pass and this level. */
  wallCut: Knob
  wallGain: Knob
  /** Its echo off each facade of the listener's street (ECHO), null where the browser has no delay line; and what feeds them. */
  echoes: readonly [Echo, Echo] | null
  echoIn: GainNode | null
  /** No echo before this: what a delay line still holds is the car the voice has just left. */
  echoFrom: number
  /** A crackle's bangs: a band of the noise let out at the tips (struck, never held), and the band, which the pipe sets. */
  popGain: Knob
  popBand: BiquadFilterNode
  /** One band of the noise struck once: a turbocharger's sigh, air brakes (carSound.ts VENT). */
  airBand: BiquadFilterNode
  airGain: Knob
  /** The three oscillators (engine, exhaust, whine), each given its powertrain's wave when the voice takes a car. */
  oscs: readonly [OscillatorNode, OscillatorNode, OscillatorNode]
  /** The powertrain those waves are of ('' before the first car), and the car's own (carSound.ts). */
  waves: PowertrainId | ''
  train: Powertrain
  /** The car's kind, its wheels' rolling radius (m) and the exhaust it wears (carBuild.ts `exhaust`). */
  kind: number
  wheel: number
  pipe: number
  /** The revs the ear follows, the turbocharger's boost, the load of the last pass, and how loud the squeal is. */
  rpm: number
  boost: number
  load: number
  /** Until when an upshift cuts the torque, and when the Garage's rev began (−Infinity: none). */
  cutUntil: number
  blipAt: number
  /** The hardest the engine has pulled lately (a lift after it crackles), and the fastest the car has rolled since it last stood. */
  pull: number
  rolled: number
  /** Its tyres' squeal is captioned. */
  squeal: boolean
  /** The turn of the key (Soundscape.turnedAt) whose door has been heard (NaN: none). */
  door: number
  /** The whine's oscillator plays the starter motor's wave. */
  cranked: boolean
  sources: AudioScheduledSourceNode[]
  /** Car index currently sounding (−1 = idle); the pool's assignment is in Soundscape.slots. */
  car: number
  fading: boolean
  switchAt: number
  gear: number
  speed: number
  accel: number
  scale: number
  /** Its reverb send (null without a convolver). */
  send: Knob | null
  /** The voice's one way out, what it joins (the bus, and the reverb send), and whether it is joined (plug()). */
  out: AudioNode
  joins: readonly AudioNode[]
  plugged: boolean
  /** Where the voice last sounded, for its captions. */
  x: number
  z: number
  /** The caption's motion word ('approaching', 'passing', 'idle'; '' before the first; 'own' for the driven car, uncaptioned). */
  word: string
  /** The tyres are captioned (their noise is louder than the engine's). */
  tyres: boolean
  /** When the engine caption was last started or refreshed. */
  captionAt: number
}

interface Bed {
  pan: Spatial
  /** Where it stands from the listener, m east and south (NaN: not placed yet): it walks and drives along with them. */
  dx: number
  dz: number
  input: GainNode
  gain: Knob
  /** Started once the babble buffer has finished rendering. */
  source: AudioBufferSourceNode | null
}

/** One voice of the sky (OVERHEAD): whatever it has been given sounds through the air between, from its place. */
interface SkyVoice {
  pan: Spatial
  /** What a sound joins: the low-pass of the air it comes through, or of the buildings it stands behind. */
  input: BiquadFilterNode
  cut: Knob
  /** Its level where it is heard, distance and buildings and all (the panner only says from where). */
  gain: Knob
  /** The way by the ground (dome.ts groundLate): how much later, and how much of it. Null where the sound is light. */
  late: Knob | null
  ground: Knob | null
  /** The band that says "above" on six speakers (dome.ts aboveGain); null on two channels, whose panner filters as a head does. */
  above: Knob | null
  send: Knob | null
  /** What it sounds with now, how fast that is played, and who it is (skySound.ts SkySample; −1: nobody). */
  source: AudioBufferSourceNode | null
  rate: Knob | null
  id: number
  kind: number
  since: number
  fading: boolean
  switchAt: number
  out: AudioNode
  joins: readonly AudioNode[]
  plugged: boolean
}

/** The flight under way (LAP): its voice (null until its sound is worked out, and between two graphs), when it took off (NaN: not yet), and which way the head faced then. */
interface Lap {
  voice: SkyVoice | null
  began: number
  yaw: number
  sample: SkySample
}

/** One bed of the city's air (AIR): its loop, playing from the moment the graph is built, its level and its place. */
interface Air {
  pan: Spatial
  gain: Knob
  source: AudioBufferSourceNode
}

interface Tone {
  axis: 'ew' | 'ns'
  buffer: AudioBuffer
  /** Shared level (APS.level, muffled in the cabin); only ever glides. */
  gain: GainNode
  level: Knob
  /** This walk phase's loop and its own envelope, so a stopping tail fades on its own gain. */
  source: AudioBufferSourceNode | null
  envelope: GainNode | null
  on: boolean
  captionAt: number
}

/** One cue voice: its panner and gain, the shot playing on it (a recruitment cue or a ping), where, and when it is over. */
interface Cue {
  pan: Spatial
  gain: GainNode
  source: AudioBufferSourceNode | null
  until: number
  kind: 'cue' | 'ping'
  x: number
  z: number
}

/** The speech voice: its panner, level and wall filter, and the utterance on it (its envelope, and how to tell it ended). */
interface Speech {
  pan: Spatial
  gain: GainNode
  level: Knob
  /** The low-pass the walls between close (OCCLUSION), between the level and the panner. */
  wall: BiquadFilterNode
  cut: Knob
  send: Knob | null
  source: AudioBufferSourceNode | null
  envelope: GainNode | null
  /** Resolves the playing utterance's `ended`. */
  done: (() => void) | null
  /** The utterance's caption: who, their words, where it was last heard, whether a wall muffles it. */
  agent: number
  label: string | undefined
  text: string | undefined
  x: number
  z: number
  muffled: boolean
  captionAt: number
}

/** A peer's voice: the host's MediaStream through a level, a wall filter and its own HRTF panner (attachPeer). */
interface Peer {
  /** The attachment, whatever graph its way leads through (remake()): what the host's PeerVoice answers for. */
  key: object
  id: number
  label: string | undefined
  source: MediaStreamAudioSourceNode
  gain: GainNode
  level: Knob
  wall: BiquadFilterNode
  cut: Knob
  pan: Spatial
  send: Knob | null
  /** Placed and audible (the level is up): counted as a voice. */
  live: boolean
  /** Detached: when its nodes may be disconnected (the fade is done); Infinity while attached. */
  detachAt: number
  x: number
  z: number
  muffled: boolean
  captionAt: number
}

/** One of the reverberation's two tails: its convolver, and the gate everything sent into the room reaches it by. */
interface Tail {
  convolver: ConvolverNode
  gate: Knob
  /** The impulse it holds: the step of its tail (acoustics.ts tailStep), and whether it has one for each ear; '' for none. */
  key: string
  step: number
  /** When its gate has closed, and when what came in before that has rung out (audio clock, s). */
  shut: number
  silent: number
}

/** The room's reverberation: its two tails, which of them the street sounds through, and every impulse rendered so far. */
interface Reverb {
  /** Where every send joins. */
  hall: GainNode
  tails: readonly [Tail, Tail]
  /** The tail that sounds; null until the first room. */
  on: Tail | null
  /** A convolver would not take an impulse: the room is given up (every send stays at nothing), the city is not. */
  refused: boolean
  cache: Map<string, AudioBuffer>
  /** The group sends (the car voices, the speech voice and the peers carry their own). */
  beds: Knob
  tones: Knob
  cues: Knob
}

/** A surround output's leveller (levelledSix): the gain all six pass, and the node whose reading it follows. */
interface Ride {
  gain: Knob
  ear: DynamicsCompressorNode
}

interface Graph {
  /** The volume and the switch, last before the limiter: what the operator turns down is what they hear, whatever the leveller does. */
  master: Knob
  /** The city's own level under a voice (ASIDE): everything in the street and the cabin passes it, no voice does. */
  aside: Knob
  /** Null on two channels, whose leveller stands in the way itself. */
  ride: Ride | null
  cabin: Knob
  /** The shared bus every panner joins (the cabin low-pass); peers attach to it later. */
  bus: AudioNode
  limiter: DynamicsCompressorNode
  /** What leaves for the output: the limiter, or a surround output's six channels (`six`) with a limiter a pair. */
  exit: AudioNode
  six: boolean
  /** Voiced for a small speaker (LEVEL.small). */
  small: boolean
  /** The meter at the exit (level()), where the browser has an AnalyserNode. */
  meter: AnalyserNode | null
  /** What is said to the operator joins here, past the cabin, the leveller and the city's stepping aside: voices, cues, the chime, the sound check's beep. */
  near: GainNode
  air: Air[]
  /** The sky's voices, and what is worked out for them and for the rooms a little a pass (prepare()). */
  sky: SkyVoice[]
  works: Works
  voices: CarVoice[]
  /** Each powertrain's three waves (engine, exhaust, whine); a motor has no exhaust (null: the oscillator keeps its last, at no level). */
  waves: Readonly<Record<PowertrainId, readonly [PeriodicWave, PeriodicWave | null, PeriodicWave]>>
  /** A starter motor's wave, lent to a voice's whine oscillator while its engine is turned over. */
  starter: PeriodicWave
  /** A door shut (carSound.ts renderDoor), played by a fresh source each time. */
  door: AudioBuffer
  beds: Bed[]
  babble: AudioBuffer
  /** Babble still rendering (one ~1 ms chunk per control pass); null once the beds play. */
  babbleJob: BabbleRender | null
  tones: { ew: Tone; ns: Tone }
  tonePan: Spatial
  cue: AudioBuffer
  ping: AudioBuffer
  cues: Cue[]
  /**
   * The chime: its gain into the master, its three rendered buffers, the sources still sounding (chimes overlap
   * rather than cut each other) and when the last of them ends. Kept apart from `cues`: it has no slot and no place.
   */
  chime: { gain: GainNode; success: AudioBuffer; critical: AudioBuffer; refused: AudioBuffer; playing: AudioBufferSourceNode[]; until: number }
  speech: Speech
  /** Null where the browser has no ConvolverNode: every voice is dry, nothing else changes. */
  reverb: Reverb | null
  peers: Map<number, Peer>
  /** Detached peers still fading out. */
  fading: Peer[]
  listener: Knob[] | null
  hrtf: boolean
}

export class Soundscape {
  private ctx: AudioContext | null = null
  private graph: Graph | null = null
  private enabled = true
  private volume = 0.8
  private failed = false
  /** Why the sound stack was released (fail): the error's own words, for the sound check's report. '' while it stands. */
  private failure = ''
  private disposed = false
  private pending = 0
  private suspendTimer: ReturnType<typeof setTimeout> | undefined
  private readonly supported: boolean
  private readonly slots: Int32Array
  private readonly age: Float32Array
  private readonly basis = new Float32Array(6)
  private readonly layout = new Float32Array(MURMUR.sources * 2)
  /** Last listener position (0..2) and forward/up basis (3..8) sent; NaN until the first control pass. */
  private readonly listenerAt = new Float32Array(9).fill(Number.NaN)
  /**
   * The frame every sound is placed against, or null: world coordinates go to the panners and the context's listener
   * is the head. Head space (SoundscapeOptions) has one for good (`spaceHead`); a surround output has one in either
   * space for as long as its graph stands (build()), since its speakers stand round the head, not round the city, and
   * so has a browser whose listener cannot be moved smoothly.
   */
  private head: HeadFrame | null
  private readonly spaceHead: HeadFrame | null
  /** Six speakers where the output has them ('auto'), or the two-channel graph whatever it has (setSpeakers). */
  private want: 'auto' | 'stereo' = 'auto'
  /** The kind of output asked of the browser when the context is made (setOutputKind; speakers.ts outputKind). */
  private kind: OutputKind = 'quick'
  /** How much of itself the city sounds with: an entry of GRADES, set before the start (setGrade) and only ever lightened after it (keepUp). */
  private grade = 0
  /** The sound's clock against the wall's; until when lost sound counts for nothing; and how many windows running lost too much. */
  private readonly pulse = new SoundClock()
  private calm = 0
  private strikes = 0
  /** When the last control pass was, and how long they take to come round (PACE), s. */
  private passAt = Number.NaN
  private gap = 0
  /**
   * The page is worn on the listener's head (setWorn): whether the graph is still the one made for other ears, when it
   * may be made anew (Infinity: nobody has asked for quiet yet), until when the city is only waking; and which way the head
   * faced and where its crown pointed in the last frame, and when (aim()).
   */
  private worn = false
  private misfit = false
  private remakeAt = Infinity
  private wakingUntil = -Infinity
  private readonly faced = new Float32Array(6)
  private facedAt = Number.NaN
  /** The visitor wears headphones (setHeadphones). */
  private phones = false
  /** What flies round the listener's head to show what the sound can do (fly()), or null. */
  private lap: Lap | null = null
  /** Who the city makes room for (makeRoom), and until when it does so after the last of them. */
  private readonly talkers = new Set<string>()
  private hushedUntil = -Infinity
  /** How much of itself the city gives beside them (ASIDE), 1 with nobody talking; and whether a microphone hears it (setOverheard). */
  private given = 1
  private overheard = false
  /** The shared context this soundscape holds (SoundscapeOptions.context), released at teardown; null: a context of its own. */
  private readonly share: AudioContextShare | null
  private held = false
  private readonly voiceCount: number
  private readonly bedCount: number
  private readonly skyCount: number
  private readonly output: AudioNode | null
  /** Whether the output is taken for a small speaker (SoundscapeOptions.small; LEVEL.small): read by the browser check. */
  readonly small: boolean
  private murmur = 0
  /**
   * The host's one listener for every sound's start, change and stop (captions.ts CaptionTrack.push), called with a
   * fresh event carrying the sound's world point and this clock's time; what it throws is caught, never the sound's.
   */
  onSound: ((e: CaptionEvent) => void) | null = null
  /** The clock's last reading (currentTime), kept once the context is gone so `clock` never runs backwards. */
  private lastTime = 0
  /** The listener's room as of the last control pass (speak() and attachPeer() place against it). */
  private room: Room | undefined
  /** Caption states: the cabin, and the murmur bed with its hysteresis (CAPTIONS.ambientOn/Off, busy). */
  private cabinOn = false
  /**
   * Each car's engine as of the last pass (1 running, 0 off, −1 not yet seen), when it last changed (−Infinity: not
   * since it was first seen), and whether it is off and run down, so it holds no voice.
   */
  private ran = new Int8Array(0)
  private turnedAt = new Float64Array(0)
  private spent = new Uint8Array(0)
  /** The draws a crackle is made from: the soundscape's own sequence, so the same drive crackles the same way. */
  private seed = 0x5eed1e
  private readonly draw = (): number => {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0
    return this.seed / 4294967296
  }
  /** Whom of the sky the captions name (−1: nobody), what they last said of them, and when. */
  private skyId = -1
  private skyWord = ''
  private skyAt = -Infinity
  private murmurOn = false
  private murmurBusy = false
  private murmurAt = -Infinity
  private readonly onVisibility = (): void => {
    const ctx = this.ctx
    if (!ctx || ctx.state === 'closed') return
    if (this.unseen) void ctx.suspend().catch(noop)
    else if (this.enabled) void ctx.resume().catch(noop)
  }

  constructor(opts: SoundscapeOptions = {}) {
    this.supported = typeof AudioContext === 'function' && typeof PannerNode === 'function'
    this.share = opts.context ?? null
    this.voiceCount = poolSize(opts.voices, VOICE.count, MAX_VOICES)
    this.bedCount = poolSize(opts.beds, MURMUR.sources, MURMUR.sources)
    this.skyCount = poolSize(opts.sky, GRADES[0].sky, GRADES[0].sky)
    this.output = opts.output ?? null
    this.small = opts.small === true
    this.slots = new Int32Array(this.voiceCount).fill(-1)
    this.age = new Float32Array(this.voiceCount)
    this.spaceHead = opts.space === 'head' ? { on: false, cut: false, ring: false, at: this.listenerAt, basis: this.basis, out: { x: 0, y: 0, z: 0 } } : null
    this.head = this.spaceHead
  }

  /**
   * Call from a user gesture (click, key, touchend). Idempotent: creates the context once (or takes its hold on the
   * shared one), resumes it after that.
   */
  unlock(): void {
    if (!this.supported || this.failed || this.disposed) return
    if (!this.ctx) {
      try {
        const ctx = this.share ? this.share.acquire(this.kind) : new AudioContext({ latencyHint: OUTPUT_HINT[this.kind] })
        this.held = this.share !== null
        this.ctx = ctx
        this.graph = this.build(ctx)
        if (typeof document !== 'undefined') document.addEventListener('visibilitychange', this.onVisibility)
        // Disabled before the first gesture: keep the (possibly already running) context asleep.
        if (!this.enabled) void ctx.suspend().catch(noop)
      } catch (e) {
        this.fail(e)
        return
      }
    }
    if (this.enabled && !this.unseen && this.ctx.state !== 'running') void this.ctx.resume().catch(noop)
  }

  update(f: AudioFrame): void {
    const ctx = this.ctx, g = this.graph
    if (!ctx || !g || !this.enabled || ctx.state !== 'running') { this.pulse.rest(); return }
    this.pending += f.dt > 0 ? f.dt : 0
    if (this.pending < (this.worn ? 1e-3 : CONTROL_INTERVAL)) return
    const dt = Math.min(this.pending, PACE.step)
    this.pending = 0
    // Sound is never worth the frame: an audio stack that throws is switched off for good instead.
    try { this.control(f, ctx, g, dt) } catch (e) { this.fail(e) } finally { PASS.gap = PASS.lead = 0; PASS.slow = false }
  }

  /**
   * The moment this pass sets the sound for, on the sound's clock, and how the pass's glides go (PASS): what the page
   * says of the time between two frames is not asked, since it is cut short on a slow page, where it matters.
   */
  private beat(ctx: AudioContext): number {
    const bite = seconds((ctx as { baseLatency?: unknown }).baseLatency)
    const now = this.pulse.read(ctx.currentTime, performance.now() / 1000, bite, gapsOf(ctx)?.seconds)
    const wait = now - this.passAt
    this.passAt = now
    if (wait > 0) this.gap = Math.max(Math.min(wait, PACE.most), this.gap + (wait - this.gap) * PACE.ease)
    PASS.gap = this.gap
    PASS.slow = this.gap > PACE.quick
    PASS.lead = Math.min(PACE.most, this.gap * PACE.reach + bite)
    return now
  }

  /** Makes the sound lighter where the device keeps losing some of it (WATCH, GRADES). */
  private keepUp(g: Graph, now: number): void {
    const { lost, woke } = this.pulse
    if (woke) { this.calm = now + WATCH.grace; this.strikes = 0 }
    if (lost < 0) return
    this.strikes = now >= this.calm && lost >= WATCH.lost ? this.strikes + 1 : 0
    if (this.strikes >= WATCH.times && this.grade < GRADES.length - 1) this.lighten(g, this.grade + 1, now)
  }

  /**
   * The graph as it stands made as light as `grade` asks: the cars past its voices are let go as any car is that has
   * gone out of earshot (control()), the crowd's beds past its own fade out for good, the walls stop answering, the
   * room's tail crosses over to a short one or is closed (reverberate()), and the panners stop filtering as a head does.
   */
  private lighten(g: Graph, grade: number, now: number): void {
    this.grade = grade
    this.strikes = 0
    this.calm = now + WATCH.grace
    const r = GRADES[grade]
    this.slots.fill(-1, Math.min(r.voices, this.slots.length))
    for (const b of g.beds.splice(r.beds)) {
      b.gain.fade(0, now, VOICE.fade * 2)
      if (b.source) stopQuietly(b.source, now + VOICE.fade * 12)
    }
    if (!r.echoes) {
      for (const v of g.voices) {
        v.echoIn?.disconnect()
        v.echoes = null
        v.echoIn = null
      }
      for (const v of g.sky) {
        v.ground?.fade(0, now, VOICE.fade)
        v.ground = v.late = null
      }
    }
    if (r.tail === 0 && g.reverb) g.reverb.refused = true
    if (this.flat) {
      for (const v of g.voices) { v.pan.flatten(); v.tail.flatten() }
      for (const v of g.sky) v.pan.flatten()
      for (const b of g.beds) b.pan.flatten()
      g.tonePan.flatten()
      for (const c of g.cues) c.pan.flatten()
      g.speech.pan.flatten()
      for (const p of g.peers.values()) p.pan.flatten()
      g.hrtf = false
    }
  }

  /** Whether sounds are only weighed left against right: on the least there is, and on a small speaker that must go light, which could not play a head's filtering anyway. */
  private get flat(): boolean {
    return this.grade === GRADES.length - 1 || (this.grade > 0 && this.tiny)
  }

  /** Whether the sound is voiced for a small speaker: not while it plays at the listener's ears. */
  private get tiny(): boolean {
    return this.small && !this.atEars
  }

  /** Whether the sound plays at the listener's own ears, whatever else this device and its output are: a headset worn, or headphones. */
  private get atEars(): boolean {
    return this.worn || this.phones
  }

  /** Whether nobody is there to hear the page: hidden, and not on somebody's head (a headset may call the page behind it hidden). */
  private get unseen(): boolean {
    return typeof document !== 'undefined' && document.hidden && !this.worn
  }

  /** One control pass: listener, room, car voices, murmur beds, walk tones, speech and peers; their captions. */
  private control(f: AudioFrame, ctx: AudioContext, g: Graph, dt: number): void {
    const L = f.listener
    if (!Number.isFinite(L.x + L.y + L.z + L.yaw + L.pitch)) return
    const was = this.passAt, now = this.beat(ctx), drawn = dt
    if (now > was) dt = Math.min(Math.max(dt, now - was), PACE.step)
    this.lastTime = now
    if (this.misfit && this.remake(ctx, g, now)) return
    this.keepUp(g, now)
    if (g.babbleJob) this.renderBabbleStep(ctx, g, now)
    this.listen(g, ctx, L.x, L.y, L.z, L.yaw, L.pitch, now, f.turn, drawn)
    this.room = f.room
    // The room's tail: set at once for the first room, crossed over to after that. Without a room every send stays at
    // nothing (dry): a surveyed region, where nobody drives.
    const rv = g.reverb
    if (rv) this.reverberate(rv, ctx, f.room, now)
    const wet = rv && !rv.refused && rv.on ? f.room?.live ?? 1 : 0

    const cars = f.cars
    let lvx = 0, lvz = 0, player = -1
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i]
      if (c.player && Number.isFinite(c.speed + c.heading)) { player = i; lvx = Math.sin(c.heading) * c.speed; lvz = Math.cos(c.heading) * c.speed; break }
    }
    const interior = f.interior && player >= 0
    g.cabin.glide(interior ? CABIN.cutoff : CABIN.open, now, 0.12)
    if (g.ride) g.ride.gain.glide(LEVEL.six * 10 ** (g.ride.ear.reduction / 20), now, LEVEL.attack)
    // Room for whoever speaks: the city steps back while they do, and comes back once they have been quiet for a moment.
    if (g.speech.source || this.talkers.size > 0) {
      this.hushedUntil = now + ASIDE.hold
      this.given = interior ? ASIDE.cabin : ASIDE.street
      g.aside.fade(this.given, now, ASIDE.down)
    } else if (now >= this.hushedUntil) {
      this.given = this.overheard ? Math.min(1, this.given * 10 ** ((ASIDE.slow * dt) / 20)) : 1
      g.aside.glide(this.given, now, now < this.wakingUntil ? WORN.wake : ASIDE.back)
    }
    if (interior !== this.cabinOn) {
      this.cabinOn = interior
      this.emit('cabin', interior ? 'start' : 'stop', 0, Number.NaN, Number.NaN, now)
    }
    const outside = interior ? CABIN.outside : 1

    // Whose engine runs. One just turned on has its door shut and is started; one switched off runs down, and then
    // holds no voice. A car first seen is taken as it is found: the city does not start every engine at once.
    if (this.ran.length !== cars.length) {
      this.ran = new Int8Array(cars.length).fill(-1)
      this.turnedAt = new Float64Array(cars.length).fill(-Infinity)
      this.spent = new Uint8Array(cars.length)
    }
    for (let i = 0; i < cars.length; i++) {
      const on = cars[i].running === false ? 0 : 1
      if (this.ran[i] !== on) {
        if (this.ran[i] >= 0) this.turnedAt[i] = now
        this.ran[i] = on
      }
      this.spent[i] = on === 0 && now - this.turnedAt[i] > STARTER.runDown + STARTER.leave ? 1 : 0
    }
    const most = Math.min(g.voices.length, GRADES[this.grade].voices)
    assignVoices(cars, L.x, L.z, dt, most < this.slots.length ? this.slots.subarray(0, most) : this.slots, this.age, this.spent)
    for (let j = 0; j < g.voices.length; j++) {
      const v = g.voices[j]
      const next = this.slots[j]
      if (v.car !== next) {
        if (v.car < 0) this.attach(v, next, cars, now, L.x, L.z, lvx, lvz)
        else if (!v.fading) {
          v.fading = true
          v.switchAt = now + VOICE.fade * 6
          for (const k of gainsOf(v)) k.fade(0, now, VOICE.fade)
          // A crackle's later bangs, or a door's thud, are still to come: they belong to the car the voice is leaving.
          v.popGain.hush(now, VOICE.fade)
          v.airGain.hush(now, VOICE.fade)
          this.silenceVoice(v, now)
        } else if (now >= v.switchAt) this.attach(v, next, cars, now, L.x, L.z, lvx, lvz)
      } else if (v.fading) v.fading = false
      if (v.car < 0 || v.fading || v.car >= cars.length) {
        v.send?.glide(0, now, REVERB.glide)
        if (v.car < 0) this.plug(v, false)
        continue
      }

      const c = cars[v.car]
      const train = v.train, electric = train.fuel === 'electric'
      // Its engine: running, being started (the door, the key, the starter, the flare), or switched off and running down.
      const runs = c.running !== false
      const speed = Math.abs(c.speed)
      let turned = this.turnedAt[v.car]
      let starting = runs && starterAt(train, now - turned, START)
      // A driver who pulls away before the engine has caught is not made to wait for it: it is simply running.
      if (starting && (speed > 1 || pedalOf(c) > 0.15)) { starting = false; turned = this.turnedAt[v.car] = -Infinity }
      const alive = starting ? START.alive : runs ? 1 : 0
      v.accel += ((speed - v.speed) / dt - v.accel) * Math.min(1, dt / 0.25)
      v.speed = speed
      const throttle = pedalOf(c)
      const gear = gearOf(train, speed, v.gear, v.wheel, v.scale, throttle)
      const shift = gear > v.gear ? 'up' : gear < v.gear ? 'down' : null
      // An upshift under load cuts the torque for a moment: the note drops out, then comes back lower.
      if (shift === 'up' && v.load > 0.5) v.cutUntil = now + TRAIN.shiftCut
      v.gear = gear
      let target = rpmOf(train, speed, gear, throttle, v.wheel, v.scale)
      let load = loadOf(throttle, v.accel)
      if (now < v.cutUntil) load *= TRAIN.shiftLoad
      // The exhaust a build wears; changed on a car that stands (the Garage), the engine is revved once to hear it.
      const worn = pipeIndex(c)
      if (worn !== v.pipe) {
        v.pipe = worn
        this.fitPipe(v, now)
        if (c.player && speed < 0.5 && !electric) v.blipAt = now
      }
      const blip = (now - v.blipAt) / TRAIN.blip
      // The pedal as the pipe feels it: the driver's, or the Garage's own foot while it revs the engine.
      let pedal = throttle
      if (blip >= 0 && blip < 1 && speed < 0.5) {
        const rev = Math.sin(Math.PI * Math.min(1, blip * 1.6)) * (blip < 0.3125 ? 1 : 0.6)
        target = Math.max(target, train.idleRpm + (train.redlineRpm * TRAIN.blipTo - train.idleRpm) * rev)
        load = Math.max(load, blip < 0.3125 ? 0.9 : 0.15)
        if (blip < 0.3125) pedal = 1
      }
      if (starting) { target = START.rpm; load = START.load } else if (!runs) { target = 0; load = 0 }
      v.rpm = revsToward(v.rpm, target, dt)
      if (!electric && v.rpm < STARTER.stopRpm) v.rpm = STARTER.stopRpm
      v.load = load
      const rpm = v.rpm
      const pipe = pipeOf(v.pipe)
      const fx = Math.sin(c.heading), fz = Math.cos(c.heading)
      const own = interior && v.car === player
      emittersOf(v.kind, pipe, EMIT)
      const eng = EMIT.engine, exh = EMIT.exhaust
      let x: number, y: number, z: number, tx: number, ty: number, tz: number, doppler = 1, near = 1
      if (own) {
        // The seat is where the old cabin had it: CABIN.engineBay behind the sedan's engine and CABIN.drop above it.
        const ox = L.x - fx * (VOICE.nose - CABIN.engineBay), oy = L.y - VOICE.height - CABIN.drop, oz = L.z - fz * (VOICE.nose - CABIN.engineBay)
        x = ox + fx * eng[0]; y = oy + eng[1]; z = oz + fz * eng[0]
        tx = ox + fx * exh[0] - fz * exh[2]; ty = oy + exh[1]; tz = oz + fz * exh[0] + fx * exh[2]
      } else {
        x = c.x + fx * eng[0]; y = eng[1]; z = c.z + fz * eng[0]
        tx = c.x + fx * exh[0] - fz * exh[2]; ty = exh[1]; tz = c.z + fz * exh[0] + fx * exh[2]
        doppler = dopplerFactor(x, z, fx * c.speed, fz * c.speed, L.x, L.z, lvx, lvz)
        near = clamp01((VOICE.tail[1] - Math.hypot(c.x - L.x, c.z - L.z)) / (VOICE.tail[1] - VOICE.tail[0]))
      }
      const wobble = 1 + (0.003 * Math.sin(now * 7.1 + j * 2.3) + 0.002 * Math.sin(now * 12.7 + j)) * (electric ? 0 : train.uneven / POWERTRAINS.four.uneven)
      v.pan.place(x, y, z, now, 0.03)
      v.tail.place(tx, ty, tz, now, 0.03)
      // Its echo off each facade of the listener's street: from the car's mirror image in the wall, later by the
      // longer way. The driver in the cabin hears none (the cabin is its own small room).
      if (v.echoes) {
        const direct = Math.hypot(c.x - L.x, y - L.y, c.z - L.z)
        for (let side = 0; side < 2; side++) {
          const e = v.echoes[side]
          const on = !own && now >= v.echoFrom && ((c.bounce ?? 3) & (1 << side)) !== 0 && imageOf(f.room, side as 0 | 1, c.x, c.z, IMAGE)
          const late = on ? echoDelay(direct, Math.hypot(IMAGE.x - L.x, y - L.y, IMAGE.z - L.z)) : Infinity
          if (!(late <= ECHO.maxDelay)) { e.gain.glide(0, now, ECHO.glide); continue }
          e.pan.place(IMAGE.x, y, IMAGE.z, now, 0.03)
          e.delay.glide(late, now, ECHO.slew)
          e.gain.glide(ECHO.gain, now, ECHO.glide)
        }
      }
      const hz = rpm * ENGINE.fundamental * v.scale * doppler * wobble
      v.freq.glide(electric ? alertHz(speed) * v.scale * doppler : hz, now, 0.05)
      if (!electric) v.pipeFreq.glide(hz, now, 0.05)
      v.engineCut.glide(blockCutoff(train, rpm, load), now, 0.1)
      v.pipeCut.glide(exhaustCutoff(train, rpm, load, pipe.bright), now, 0.1)
      v.tyreCut.glide(tyreCutoff(speed) * doppler, now, 0.1)
      const block = own ? CABIN.ownEngine : outside, rubber = own ? CABIN.ownTyres : outside
      const engine = blockLevel(train, rpm, load, speed) * TRAIN.block * alive, exhaust = exhaustLevel(train, rpm, load) * pipe.gain * TRAIN.pipe * alive, tyres = tyreLevel(speed)
      // An engine switched off dies away slower than a running one follows its pedal: the run-down is heard.
      const tau = runs ? 0.08 : 0.2
      v.engineGain.glide(engine * block, now, tau)
      const piped = exhaust * (own ? CABIN.ownExhaust : outside)
      v.pipeNear.glide(piped * Math.sqrt(near), now, tau)
      v.pipeFar.glide(piped * Math.sqrt(1 - near), now, tau)
      v.tyreGain.glide(tyres * rubber, now, 0.08)
      const rasp = raspLevel(train, rpm, load) * block * alive
      v.raspGain.glide(rasp * TRAIN.rasp, now, tau)
      v.raspDepth.glide(rasp * TRAIN.raspDepth, now, tau)
      v.x = x; v.z = z
      // A door shuts as somebody takes the wheel (before the key is turned) or leaves it (once the engine has run
      // down): the latch and a thud at the car, once for each turn of the key.
      const since = now - turned
      const doorDue = v.door !== turned && since < (runs ? STARTER.key : STARTER.runDown + STARTER.leave)
      if (doorDue && (runs || since >= STARTER.runDown)) {
        v.door = turned
        this.slam(ctx, g, v, block, now)
        // Getting in, the door is the first word of the line the starter then takes over; getting out, its last.
        if (!own && !runs) this.emit('engine', 'change', v.car, x, z, now, { detail: 'door' })
      }
      // Its engine's line ends when it is off and the door, if one is still to come, has been heard.
      const ended = !runs && (v.door === turned || !doorDue)
      // A throttle that shuts after a pull: the turbocharger lets its boost go, and unburnt fuel crackles in the pipe.
      const shut = c.throttle === undefined ? load <= 0.25 : pedal < 0.05
      if (runs && !starting && shut && v.pull >= 0.6) {
        const sigh = blowOffOf(train, v.boost, 0)
        if (sigh > 0) this.vent(v, VENT.blowOff, sigh * block, now)
        const bangs = crackleOf(train, pipe, rpm, v.pull, 0, this.draw, BANGS)
        const bang = TRAIN.pop * train.exhaust * pipe.gain * (own ? CABIN.ownExhaust : outside)
        for (let b = 0; b < bangs; b++) v.popGain.strike(BANGS[b * 2 + 1] * bang, now + BANGS[b * 2], TRAIN.popTau)
        if (bangs > 0 && !own) { v.captionAt = now; this.emit('engine', 'change', v.car, x, z, now, { detail: 'crackle' }) }
        v.pull = 0
      } else v.pull = Math.max(runs && !starting ? load : 0, v.pull * Math.exp(-dt / TRAIN.pull))
      // Air brakes exhaust as a heavy vehicle comes to rest.
      if (airBrakesOn(train, v.rolled, speed)) {
        v.rolled = 0
        this.vent(v, VENT.brakes, block, now)
        if (!own && runs) { v.captionAt = now; this.emit('engine', 'change', v.car, x, z, now, { detail: 'air' }) }
      } else if (speed > v.rolled) v.rolled = speed
      if (train.turbo > 0) v.boost = boostToward(v.boost, load, rpm, dt)
      whineOf(train, speed, load, v.boost, v.wheel, WHINE)
      // The starter motor's whir takes the whine's oscillator while it turns the engine: its wave goes on with the key
      // and comes off once the engine has settled, both while the whine is at nothing.
      if (starting !== v.cranked) {
        v.cranked = starting
        v.oscs[2].setPeriodicWave(starting ? g.starter : g.waves[train.id][2])
      }
      const whir = starting && START.whir > 0
      v.whineFreq.glide((whir ? START.whirHz : WHINE.hz) * v.scale * doppler, now, whir ? 0.012 : 0.05)
      v.whineGain.glide((whir ? START.whir : WHINE.level * alive) * block, now, whir ? 0.02 : 0.08)
      const slip = slipOf(c)
      const squeal = squealLevel(slip, speed, c.handbrake === true)
      v.squealCut.glide(squealHz(slip) * v.scale * doppler, now, 0.05)
      v.squealGain.glide(squeal * TRAIN.squeal * rubber, now, 0.05)
      // Behind the buildings it is duller and quieter, and more of what is heard is the street's echo of it; and the
      // air takes the highs of one far off.
      const shade = c.player ? 0 : shadeOf(c.shade)
      v.wallCut.glide(Math.min(behindCutoff(shade), airCut(Math.hypot(x - L.x, z - L.z))), now, BEHIND.glide)
      v.wallGain.glide(behindLevel(shade), now, BEHIND.glide)
      v.send?.glide(own ? 0 : wet * eavesdrop(Math.hypot(x - L.x, z - L.z), 0).reverbSend * (1 + BEHIND.wetter * shade), now, REVERB.glide)
      this.captionVoice(v, own, !ended, starting ? (START.alive > 0 ? 'starting' : 'door') : '', speed, doppler, shift, tyres > engine + exhaust, squeal >= TRAIN.squealHeard, now)
    }

    const level = murmurLevel(f.crowd.near, f.crowd.waiting, f.crowd.crossing, f.daylight)
    this.murmur = level * MURMUR.level * outside
    murmurLayout(L.x, L.z, this.layout)
    // The beds keep up with the listener, and are eased over to the next street's sidewalks when that is the nearer one.
    const over = 1 - Math.exp(-dt / MURMUR.over)
    for (let i = 0; i < g.beds.length; i++) {
      const b = g.beds[i], dx = this.layout[i * 2] - L.x, dz = this.layout[i * 2 + 1] - L.z
      b.dx = b.dx === b.dx ? b.dx + (dx - b.dx) * over : dx
      b.dz = b.dz === b.dz ? b.dz + (dz - b.dz) * over : dz
      b.pan.place(L.x + b.dx, MURMUR.height, L.z + b.dz, now, 0.03)
      b.gain.glide(this.murmur * murmurSwell(now, i), now, 0.4)
    }
    rv?.beds.glide(wet * eavesdrop(MURMUR.spread, 0).reverbSend, now, REVERB.glide)
    this.captionMurmur(g.babbleJob ? 0 : level * outside, now)

    // The city's air, east and west of the head at its own height: lower at night, and in a cabin with the rest.
    const airNow = airLevel(f.daylight) * AIR.level * outside
    for (let i = 0; i < g.air.length; i++) {
      const a = g.air[i]
      a.pan.place(L.x + (i % 2 === 0 ? AIR.distance : -AIR.distance), L.y, L.z, now, 0.03)
      a.gain.glide(airNow, now, AIR.glide)
    }

    this.overhead(g, ctx, f, interior, outside, wet, lvx, lvz, now)
    if (this.lap) this.flyOn(this.lap, g, ctx, f, lvx, lvz, now)

    if (Number.isFinite(f.intersection.x + f.intersection.z)) {
      g.tonePan.place(f.intersection.x, APS.height, f.intersection.z, now, 0.05)
      rv?.tones.glide(wet * eavesdrop(Math.hypot(f.intersection.x - L.x, f.intersection.z - L.z), 0).reverbSend, now, REVERB.glide)
    }
    this.tone(ctx, g.tones.ew, f.walk.ew, outside, now, f.intersection.x, f.intersection.z)
    this.tone(ctx, g.tones.ns, f.walk.ns, outside, now, f.intersection.x, f.intersection.z)
    if (rv) {
      let nearest = Number.NaN
      for (const c of g.cues) if (c.source && c.until > now) { const d = Math.hypot(c.x - L.x, c.z - L.z); if (!(d >= nearest)) nearest = d }
      if (Number.isFinite(nearest)) rv.cues.glide(wet * eavesdrop(nearest, 0).reverbSend * SPEECH.wet, now, REVERB.glide)
    }
    // The voice stays at the speaker's head as they walk (where they were last seen, if a reading is missing), muffled
    // by the walls between them and the listener, fainter still from another room, wetter with distance.
    const sp = f.speaker
    const s = g.speech
    if (s.source && sp && Number.isFinite(sp.x + sp.z)) {
      s.pan.place(sp.x, sp.y ?? SPEECH.height, sp.z, now, SPEECH.follow)
      const walls = sp.walls ?? 0
      const away = Math.hypot(sp.x - L.x, sp.z - L.z)
      const m = throughGlass(eavesdrop(away, walls, f.room, sp.room), interior, away)
      s.cut.glide(m.cutoff, now, OCCLUSION.glide)
      s.level.glide(SPEECH.level * m.gain, now, OCCLUSION.glide)
      s.send?.glide(wet * m.reverbSend * SPEECH.wet, now, REVERB.glide)
      const muffled = walls >= 1
      const moved = Math.hypot(sp.x - s.x, sp.z - s.z) > 0.5
      if (moved || muffled !== s.muffled || now - s.captionAt >= CAPTION_REFRESH) {
        s.x = sp.x; s.z = sp.z; s.muffled = muffled; s.captionAt = now
        this.emit('speech', 'change', s.agent, sp.x, sp.z, now, { text: s.text, label: s.label, agent: s.agent, detail: muffled ? 'muffled' : 'clear' })
      }
    }
    if (f.peers) for (const p of f.peers) {
      const peer = g.peers.get(p.id)
      if (peer && Number.isFinite(p.x + p.z)) this.movePeer(peer, p.x, p.z, p.walls ?? 0, p.room, now, SPEECH.follow)
    }
    for (const peer of g.peers.values()) {
      if (peer.live && now - peer.captionAt >= CAPTION_REFRESH) {
        peer.captionAt = now
        this.emit('peer', 'start', peer.id, peer.x, peer.z, now, { label: peer.label, agent: peer.id })
      }
      peer.send?.glide(peer.live ? wet * eavesdrop(Math.hypot(peer.x - L.x, peer.z - L.z), 0).reverbSend * SPEECH.wet : 0, now, REVERB.glide)
    }
    for (let i = g.fading.length - 1; i >= 0; i--) {
      if (now >= g.fading[i].detachAt) { releasePeer(g.fading[i]); g.fading.splice(i, 1) }
    }
  }

  /**
   * The room's tail: the first room has it at once (the sends are still at nothing). A room whose tail is another step
   * after that is given the other convolver, and what is sent moves over (REVERB.cross); one still ringing with a street
   * before that keeps its impulse until it is silent, since setting another would cut it off, and the tail that sounds
   * goes on meanwhile. Two rooms side by side, passed to and fro, need no impulse set again.
   */
  private reverberate(rv: Reverb, ctx: AudioContext, room: Room | undefined, now: number): void {
    if (!room || rv.refused) return
    const { tail, channels } = GRADES[this.grade]
    // A grade that has got too light for the tail a convolver still rings with does not wait for its end.
    for (const t of rv.tails) if (t !== rv.on && t.key !== '' && now >= t.shut && tailSeconds(t.step) > tail * TAIL_STEP) { t.convolver.buffer = null; t.key = '' }
    // A tail for each ear is another tail, once its noise is there: the sound changes over as from street to street.
    const ears = channels === 2 ? this.graph?.works.ears ?? null : null
    const step = tailStep(Math.min(sabineRt60(room), tail), rv.on?.step)
    const key = ears ? `${step} ears` : `${step}`
    if (key === rv.on?.key) return
    const next = rv.on === rv.tails[0] ? rv.tails[1] : rv.tails[0]
    if (key !== next.key) {
      if (now < next.silent) return
      let buffer = rv.cache.get(key)
      if (!buffer) {
        if (rv.cache.size >= REVERB.cache) rv.cache.clear()
        const rt60 = Math.min(tailSeconds(step), tail)
        // A convolver takes an impulse at its context's own rate and no other (it refuses the rest outright, where a
        // looped source would resample), so the tail is rendered at that rate and not at the synthesis rate.
        const rate = ctx.sampleRate
        buffer = ctx.createBuffer(ears ? 2 : 1, impulseLength(rt60, rate), rate)
        if (ears) renderEarsImpulse(rt60, rate, ears, [buffer.getChannelData(0), buffer.getChannelData(1)])
        else renderImpulse(rt60, rate, REVERB.seed, buffer.getChannelData(0))
        rv.cache.set(key, buffer)
      }
      // An impulse the convolver will not take costs the room, never the sound: a throw here used to end the whole pass.
      try { next.convolver.buffer = buffer } catch { rv.refused = true; return }
      next.key = key
      next.step = step
    }
    const last = rv.on
    if (last) {
      last.gate.fade(0, now, REVERB.cross)
      last.shut = now + REVERB.cross * 5
      last.silent = last.shut + tailSeconds(last.step)
      next.gate.fade(1, now, REVERB.cross)
    } else next.gate.jump(1, now)
    rv.on = next
  }

  /**
   * A car voice's captions: its motion word (with a Doppler dead band so a crossing car does not flap), an engine
   * being started, gear shifts, and its tyres (their roll where it is louder than the engine, their squeal).
   */
  private captionVoice(v: CarVoice, own: boolean, runs: boolean, starting: '' | 'door' | 'starting', speed: number, doppler: number, shift: 'up' | 'down' | null, tyres: boolean, squeal: boolean, now: number): void {
    if (own) {
      // The driver's own car is not captioned (the cabin line says it all); a voice that becomes the driven car ends its line.
      if (v.word !== 'own') { this.silenceVoice(v, now); v.word = 'own' }
      return
    }
    const word = starting !== '' ? starting : speed < 0.5 ? 'idle' : doppler > 1.01 ? 'approaching' : doppler < 0.99 ? 'passing' : v.word === 'approaching' || v.word === 'passing' ? v.word : 'passing'
    if (!runs) {
      // An engine switched off ends its line (its tyres may still be heard: a parked car shoved along).
      if (v.word !== '') {
        if (v.word !== 'own') this.emit('engine', 'stop', v.car, v.x, v.z, now)
        v.word = ''
      }
    } else if (v.word === '' || v.word === 'own') {
      v.word = word
      v.captionAt = now
      this.emit('engine', 'start', v.car, v.x, v.z, now, { detail: word })
    } else if (word !== v.word) {
      v.word = word
      v.captionAt = now
      this.emit('engine', 'change', v.car, v.x, v.z, now, { detail: word })
    } else if (shift !== null) {
      v.captionAt = now
      this.emit('engine', 'change', v.car, v.x, v.z, now, { detail: shift })
    } else if (now - v.captionAt >= CAPTION_REFRESH) {
      v.captionAt = now
      this.emit('engine', 'start', v.car, v.x, v.z, now, { detail: word })
      if (v.tyres || v.squeal) this.emit('tyres', 'start', v.car, v.x, v.z, now, v.squeal ? SQUEAL : undefined)
    }
    if (tyres !== v.tyres || squeal !== v.squeal) {
      const had = v.tyres || v.squeal, has = tyres || squeal
      v.tyres = tyres
      v.squeal = squeal
      this.emit('tyres', has ? (had ? 'change' : 'start') : 'stop', v.car, v.x, v.z, now, squeal ? SQUEAL : undefined)
    }
  }

  /** A door shut at a voice's car: one fresh source of the rendered sound into the voice's panner, gone when it ends. */
  private slam(ctx: AudioContext, g: Graph, v: CarVoice, level: number, now: number): void {
    if (!representable(level) || !(level > 0)) return
    const src = ctx.createBufferSource()
    src.buffer = g.door
    const gain = ctx.createGain()
    gain.gain.value = DOOR.level * level
    src.connect(gain)
    gain.connect(v.pan.node)
    // A door's thud is what a street throws back best.
    if (v.echoIn) gain.connect(v.echoIn)
    src.onended = () => { src.disconnect(); gain.disconnect() }
    src.start(now)
  }

  /** Strikes a voice's one band of air once at `when` (carSound.ts VENT): its centre and sharpness, then the burst. */
  private vent(v: CarVoice, kind: Vent, level: number, when: number): void {
    setParam(v.airBand.frequency, kind.hz, when)
    setParam(v.airBand.Q, kind.q, when)
    v.airGain.strike(kind.level * level, when, kind.tau)
  }

  /**
   * A voice joined to the graph, or taken out of it. One with no car is out: a browser works a source out for as long
   * as something is there to take it, silent or not, and a street has most of its voices waiting most of the time.
   * What is out stands still, and goes on from there.
   */
  private plug(v: { out: AudioNode; joins: readonly AudioNode[]; plugged: boolean }, on: boolean): void {
    if (v.plugged === on) return
    v.plugged = on
    if (on) for (const to of v.joins) v.out.connect(to)
    else v.out.disconnect()
  }

  /**
   * What is worked out as the page goes along: a little of it each pass (OVERHEAD.work), so nothing is held up by it.
   * First the noise of a room for two ears, then what the sky sounds with, as the first of each kind comes along; a sky
   * with anything in it but birds will have the rest of it before long. What somebody is waiting to hear (fly()) comes
   * before all of that.
   */
  private prepare(g: Graph, ctx: AudioContext, sky: readonly SkySample[]): void {
    const w = g.works
    const rush = this.lap !== null && !w.loops[LAP_KIND]
    if (!w.job) {
      const rv = g.reverb
      if (rush) w.job = skyLoop(w, ctx, LAP_KIND)
      else if (rv && !w.ears && !rv.refused && GRADES[this.grade].channels === 2) w.job = roomNoise(w, ctx.sampleRate)
      else {
        let want = -1, busy = false
        for (const s of sky) if (s.kind >= 0) {
          if (want < 0 && !w.loops[s.kind]) want = s.kind
          if (SKY[SKY_KINDS[s.kind]].reach > SKY.song.reach) busy = true
        }
        if (want < 0 && busy) want = w.loops.indexOf(null)
        if (want < 0) return
        w.job = skyLoop(w, ctx, want)
      }
    }
    const until = performance.now() + (rush ? LAP.rush : OVERHEAD.work) * 1000
    do {
      if (w.job.next().done) { w.job = null; return }
    } while (performance.now() < until)
  }

  /**
   * The sky over the listener and the lake beside them (AudioFrame.sky): what stands clearest of the street there
   * (skySound.ts `clear`), as many as the sound has voices for. A voice stays with what it has until that is out of
   * hearing or something else is a good deal clearer, and lets go of it before it takes another.
   */
  private overhead(g: Graph, ctx: AudioContext, f: AudioFrame, inside: boolean, outside: number, wet: number, lvx: number, lvz: number, now: number): void {
    const sky = f.sky ?? EMPTY_SKY
    this.prepare(g, ctx, sky)
    const most = Math.min(g.sky.length, GRADES[this.grade].sky)
    let n = 0
    for (const s of sky) {
      if (s.kind < 0 || !g.works.loops[s.kind]) continue
      let rank = s.score * behindLevel(s.shade) * outside
      if (!(rank >= OVERHEAD.least)) continue
      rank *= SKY[SKY_KINDS[s.kind]].clear
      for (const v of g.sky) if (v.id === s.id && !v.fading) rank *= FLIGHT.hold
      if (n === most && !(rank > RANKS[n - 1])) continue
      let i = n < most ? n++ : n - 1
      for (; i > 0 && rank > RANKS[i - 1]; i--) { RANKS[i] = RANKS[i - 1]; CHOSEN[i] = CHOSEN[i - 1] }
      RANKS[i] = rank; CHOSEN[i] = s
    }
    for (const v of g.sky) {
      if (v.id < 0) continue
      let i = 0
      while (i < n && CHOSEN[i]?.id !== v.id) i++
      const s = i < n ? CHOSEN[i] : null
      if (s) {
        CHOSEN[i] = null
        v.fading = false
        this.carry(v, s, f, inside, outside, wet, lvx, lvz, now)
      } else if (!v.fading) {
        v.fading = true
        v.switchAt = now + OVERHEAD.fall * 6
        v.gain.fade(0, now, OVERHEAD.fall)
        v.send?.fade(0, now, OVERHEAD.fall)
      } else if (now >= v.switchAt) {
        if (v.source) { stopQuietly(v.source); v.source.disconnect() }
        v.source = v.rate = null
        v.id = -1
        v.fading = false
        this.plug(v, false)
      }
    }
    for (let i = 0; i < n; i++) {
      const s = CHOSEN[i], buffer = s ? g.works.loops[s.kind] : null
      CHOSEN[i] = null
      const v = s && buffer ? g.sky.find((w) => w.id < 0) : undefined
      if (!s || !buffer || !v) continue
      this.take(v, s, buffer, ctx, now)
      this.carry(v, s, f, inside, outside, wet, lvx, lvz, now)
      this.plug(v, true)
    }
    this.captionSky(sky, f.listener, now)
  }

  /** A sky voice given something to sound with, from now on: a stretch that goes round is taken up anywhere in it, so two of a kind are never in step; a call where it has got to. */
  private take(v: SkyVoice, s: SkySample, buffer: AudioBuffer, ctx: AudioContext, now: number): void {
    const { loops, seconds } = SKY[SKY_KINDS[s.kind]]
    v.id = s.id; v.kind = s.kind; v.since = now
    v.source = ctx.createBufferSource()
    v.source.buffer = buffer
    v.source.loop = loops
    v.rate = new Knob(kRate(v.source.playbackRate), 0, 0.0005)
    v.source.connect(v.input)
    v.source.start(now, loops ? ((s.id * 0.618034) % 1) * seconds : s.since)
  }

  /** A sky voice set where its sound is now, and for what lies between; one just taken is there at once and comes up from nothing. */
  private carry(v: SkyVoice, s: SkySample, f: AudioFrame, inside: boolean, outside: number, wet: number, lvx: number, lvz: number, now: number): void {
    const L = f.listener, sound = SKY[SKY_KINDS[s.kind]]
    const dx = s.x - L.x, dy = s.y - L.y, dz = s.z - L.z, d = Math.hypot(dx, dy, dz), shade = shadeOf(s.shade)
    const rate = s.rate * dopplerRatio(dx, dy, dz, s.vx, s.vy, s.vz, lvx, lvz)
    const cut = Math.min(airCut(d), behindCutoff(shade))
    const late = groundLate(Math.hypot(dx, dz), s.y, L.y), above = aboveGain(heightOf(dx, dy, dz))
    if (v.since === now) {
      v.pan.jump(s.x, s.y, s.z, now)
      v.rate?.jump(rate, now)
      v.cut.jump(cut, now)
      v.late?.jump(late, now)
      v.above?.jump(above, now)
      v.gain.jump(0, now)
    } else {
      v.pan.place(s.x, s.y, s.z, now, 0.03)
      v.rate?.glide(rate, now, OVERHEAD.follow)
      v.cut.glide(cut, now, BEHIND.glide)
      v.late?.glide(late, now, OVERHEAD.follow)
      v.above?.glide(above, now, OVERHEAD.follow)
    }
    v.ground?.glide(sound.flies && !inside ? groundShare(L.y) : 0, now, OVERHEAD.follow)
    const level = sound.level * s.power * distanceGain(d, sound.ref, 1) * behindLevel(shade) * outside
    v.gain.glide(level, now, !sound.loops ? VOICE.fade / 2 : now - v.since < OVERHEAD.rise * 4 ? OVERHEAD.rise : OVERHEAD.follow)
    v.send?.glide(wet * eavesdrop(d, 0).reverbSend * (1 + BEHIND.wetter * shade), now, REVERB.glide)
  }

  /**
   * The sky's one caption line: the loudest thing in it near enough to be worth one (skySound.ts `named`), with whether
   * it is overhead, until it has gone a fifth further off than that.
   */
  private captionSky(sky: readonly SkySample[], L: AudioFrame['listener'], now: number): void {
    let who: SkySample | null = null
    for (const s of sky) {
      if (s.kind < 0) continue
      const d = Math.hypot(s.x - L.x, s.y - L.y, s.z - L.z) / behindLevel(s.shade), near = SKY[SKY_KINDS[s.kind]].named
      if (s.id === this.skyId && d <= near * 1.2) { who = s; break }
      if (!who && d <= near) who = s
    }
    if (!who) {
      if (this.skyId >= 0) this.emit('craft', 'stop', 0, Number.NaN, Number.NaN, now)
      this.skyId = -1
      return
    }
    const height = heightOf(who.x - L.x, who.y - L.y, who.z - L.z)
    const over = height > (this.skyId === who.id && this.skyWord.endsWith(' overhead') ? 0.45 : 0.6)
    const word = over ? `${SKY_KINDS[who.kind]} overhead` : SKY_KINDS[who.kind]
    const fresh = this.skyId < 0
    if (fresh || word !== this.skyWord || who.id !== this.skyId || now - this.skyAt >= CAPTION_REFRESH) {
      this.emit('craft', fresh ? 'start' : 'change', 0, who.x, who.z, now, { detail: word })
      this.skyId = who.id
      this.skyWord = word
      this.skyAt = now
    }
  }

  /** Ends a car voice's captions (released, fading, or become the driven car). */
  private silenceVoice(v: CarVoice, now: number): void {
    if (v.word !== '' && v.word !== 'own') this.emit('engine', 'stop', v.car, v.x, v.z, now)
    if (v.tyres || v.squeal) this.emit('tyres', 'stop', v.car, v.x, v.z, now)
    v.word = ''
    v.tyres = false
    v.squeal = false
  }

  /** The murmur's caption, at the first bed: on past ambientOn, off under ambientOff, 'busy' past CAPTIONS.busy. */
  private captionMurmur(level: number, now: number): void {
    const x = this.layout[0], z = this.layout[1]
    if (!this.murmurOn) {
      if (level < CAPTIONS.ambientOn) return
      this.murmurOn = true
      this.murmurBusy = level >= CAPTIONS.busy
      this.murmurAt = now
      this.emit('murmur', 'start', 0, x, z, now, { detail: this.murmurBusy ? 'busy' : 'quiet' })
      return
    }
    if (level < CAPTIONS.ambientOff) {
      this.murmurOn = false
      this.emit('murmur', 'stop', 0, x, z, now)
      return
    }
    const busy = level >= CAPTIONS.busy
    if (busy !== this.murmurBusy) {
      this.murmurBusy = busy
      this.murmurAt = now
      this.emit('murmur', 'change', 0, x, z, now, { detail: busy ? 'busy' : 'quiet' })
    } else if (now - this.murmurAt >= CAPTION_REFRESH) {
      this.murmurAt = now
      this.emit('murmur', 'start', 0, x, z, now, { detail: busy ? 'busy' : 'quiet' })
    }
  }

  /** Reports one sound event to `onSound` (a fresh object each time); a listener that throws cannot take the pass down. */
  private emit(kind: SoundKind, phase: SoundPhase, source: number, x: number, z: number, t: number, extra?: { text?: string; label?: string; agent?: number; detail?: string }): void {
    const fn = this.onSound
    if (!fn) return
    const e: CaptionEvent = { kind, phase, source, x, z, t }
    if (extra) {
      if (extra.text !== undefined) e.text = extra.text
      if (extra.label !== undefined) e.label = extra.label
      if (extra.agent !== undefined) e.agent = extra.agent
      if (extra.detail !== undefined) e.detail = extra.detail
    }
    try { fn(e) } catch { /* the listener's fault, never the sound's */ }
  }

  /** The clock every onSound event's `t` is on (the audio context's time, s); held where it stopped once the context is gone. */
  get clock(): number {
    const ctx = this.ctx
    if (ctx && ctx.state !== 'closed') this.lastTime = Math.max(this.lastTime, ctx.currentTime)
    return this.lastTime
  }

  /**
   * How an output with six channels or more is driven: 'auto' (the default) as six speakers (speakers.ts), 'stereo' as
   * the two channels every other output gets (headphones on a surround sound card, a device that makes its own
   * surround of two). Read when the graph is built, at the first gesture: after that it changes nothing.
   */
  setSpeakers(want: 'auto' | 'stereo'): void {
    this.want = want === 'stereo' ? 'stereo' : 'auto'
  }

  /**
   * The kind of output asked of the browser (speakers.ts outputKind): 'quick', the default, or 'steady', the one a
   * video's sound takes, which a phone plays through another output of its own. Read when the context is made, at the
   * first gesture: after that it changes nothing.
   */
  setOutputKind(kind: OutputKind): void {
    this.kind = kind === 'steady' ? 'steady' : 'quick'
  }

  /**
   * How much of itself the city sounds with from the start (GRADES; speakers.ts soundGrade says what a device is given).
   * Read when the graph is built, at the first gesture: after that only the sound itself makes itself lighter (keepUp).
   */
  setGrade(grade: SoundGrade): void {
    if (this.graph) return
    this.grade = Math.max(0, GRADES.findIndex((r) => r.word === grade))
  }

  /** The grade the city sounds with now (GRADES): what it was given, or lighter if the device lost sound (WATCH). */
  get graded(): SoundGrade {
    return GRADES[this.grade].word
  }

  /**
   * The city steps aside (ASIDE) for as long as anybody `who` has turned on is still on: a voice that does not come
   * through here (the browser's own speech), or the operator, talking. A voice that does (speak()) needs no word. It
   * comes back a moment after the last of them, so a pause between two sentences does not swing it to and fro.
   */
  makeRoom(who: string, on: boolean): void {
    if (on) this.talkers.add(who)
    else this.talkers.delete(who)
  }

  /**
   * Whether an open microphone hears the city from this device's own loudspeaker, with no echo canceller to take it
   * out again (microphone.ts Microphone.echoOff). While one does, the city comes back after a voice slowly enough not
   * to be taken for one (ASIDE.slow).
   */
  setOverheard(on: boolean): void {
    this.overheard = on
  }

  /**
   * The page is worn on the listener's head (a headset's session began), or is taken off. For as long as it is worn the
   * head is heard from in every frame, however it tilts (AudioFrame.turn), and aimed a moment ahead (WORN); the city is
   * played for two ears, filtered as a head filters it, not for speakers round a room or for a phone's own, and a graph
   * made for those is made anew once nobody is being heard (remake()); and it plays on where the browser calls the page
   * behind the headset hidden. Either way the city falls silent first and comes back up.
   */
  setWorn(on: boolean): void {
    if (on === this.worn) return
    this.worn = on
    this.facedAt = Number.NaN
    const ctx = this.ctx, g = this.graph
    if (!ctx || !g || ctx.state === 'closed') return
    const now = ctx.currentTime
    this.refit(ctx, g)
    this.given = WORN.least
    g.aside.fade(0, now, WORN.hush)
    this.hushedUntil = Math.max(this.hushedUntil, now + WORN.still)
    this.wakingUntil = this.hushedUntil + 4 * WORN.wake
    if (this.unseen) void ctx.suspend().catch(noop)
    else if (this.enabled && ctx.state !== 'running') void ctx.resume().catch(noop)
  }

  /**
   * The visitor wears headphones, or has taken them off, as they or their device say (listening.ts): with them
   * on the city is played for two ears, filtered as a head filters it, where it would be voiced for this device's own
   * small speaker or played round a room. While it plays, its graph is made anew for them (remake()).
   */
  setHeadphones(on: boolean): void {
    if (on === this.phones) return
    this.phones = on
    if (this.ctx && this.graph && this.ctx.state !== 'closed') this.refit(this.ctx, this.graph)
  }

  /** What headphones change here (setHeadphones): the voicing of a small speaker, six speakers, or nothing at all. */
  get heardOn(): 'small' | 'six' | 'ears' {
    return this.small ? 'small' : !this.output && this.ctx && surrounds(this.ctx, this.want) ? 'six' : 'ears'
  }

  /** Whether the graph is made for ears it has not got any more, asked anew as what it plays to changes. */
  private refit(ctx: AudioContext, g: Graph): void {
    this.misfit = g.six !== this.wantsSix(ctx) || g.small !== this.tiny
    this.remakeAt = Infinity
  }

  /** Whether this output is one the city should be played through as six speakers, as things stand. */
  private wantsSix(ctx: AudioContext): boolean {
    return !this.output && !this.atEars && surrounds(ctx, this.want)
  }

  /**
   * The graph made anew on the output it has, for ears it was not made for: once nobody is being heard (a sentence, a
   * cue or a chime would break off) and the city has fallen silent. What was worked out for the sky and the rooms is the
   * output's and stays (Works), and so do the peers' streams, each on a way of its own through the new graph. A flight
   * goes on: out of this graph with the city, and into the next where it has got to by then (flyOn()), so that whoever
   * says headphones while it flies hears what they change. Returns whether it did: the pass that does goes no further.
   */
  private remake(ctx: AudioContext, g: Graph, now: number): boolean {
    if (g.speech.source || g.chime.until > now || g.cues.some((c) => c.source !== null && c.until > now)) return false
    if (this.remakeAt === Infinity) {
      g.aside.fade(0, now, WORN.hush)
      this.remakeAt = now + WORN.still
      if (this.lap) this.grounded(this.lap)
    }
    this.hushedUntil = Math.max(this.hushedUntil, this.remakeAt)
    this.wakingUntil = this.hushedUntil + 4 * WORN.wake
    if (now < this.remakeAt) return false
    this.misfit = false
    const peers = [...g.peers.values()]
    g.peers.clear()
    this.strip(g)
    if (g.six) try { ctx.destination.channelCount = 2 } catch { /* as the browser has it */ }
    this.listenerAt.fill(Number.NaN)
    const next = this.graph = this.build(ctx)
    for (const p of peers) {
      releasePeer(p)
      next.peers.set(p.id, this.peerOn(ctx, next, p.source, p.id, p.label, p.key))
    }
    this.calm = now + WATCH.grace
    this.strikes = 0
    return true
  }

  /** The channels the graph plays through: 6 on a surround output, else 2 (as before the first gesture). */
  get speakers(): 2 | 6 {
    return this.graph?.six ? 6 : 2
  }

  setEnabled(on: boolean): void {
    this.enabled = on
    const ctx = this.ctx, g = this.graph
    if (!ctx || !g || ctx.state === 'closed') return
    const now = ctx.currentTime
    g.master.glide(on ? volumeToGain(this.volume) * MASTER_TRIM : 0, now, 0.05)
    clearTimeout(this.suspendTimer)
    this.suspendTimer = undefined
    if (on) {
      if (!this.unseen) void ctx.resume().catch(noop)
    } else {
      this.suspendTimer = setTimeout(() => {
        if (!this.enabled && ctx.state === 'running') void ctx.suspend().catch(noop)
      }, 300)
    }
  }

  setVolume(v: number): void {
    this.volume = clamp01(Number.isFinite(v) ? v : 0)
    const ctx = this.ctx, g = this.graph
    if (ctx && g && this.enabled) g.master.glide(volumeToGain(this.volume) * MASTER_TRIM, ctx.currentTime, 0.05)
  }

  /**
   * The recruitment cue where (x, z) is: someone the operator asked over. Sounds only while the soundscape does
   * (unlocked, on, running); a coordinate Web Audio cannot hold is refused. Returns whether it sounded.
   */
  cue(x: number, z: number): boolean {
    return this.shot('cue', x, z)
  }

  /** The ping's cue where (x, z) is (08_Swarm/ping.ts): a mark the operator set. As cue(), on the same voices. */
  cuePing(x: number, z: number, label?: string): boolean {
    return this.shot('ping', x, z, label)
  }

  /**
   * The chime (CHIME): a success's arpeggio, a critical success's chord or a refusal's two falling notes, head-locked,
   * so it has no panner, no room and no place, and its caption is the text alone. Sounds only while the soundscape does
   * (unlocked, on, running), like cue(). A fresh source per play from a buffer rendered at build time, so a check
   * earned inside a worker message or a frame costs one node and no allocation per sample. A cue or a ping still
   * sounding goes first (the console's `ping go` earns in the same task that cues the mark), and the chime starts as
   * the last of them ends. Chimes that overlap mix instead of cutting each other mid-note, and the caption stops with
   * the last of them. `label` (the skill's title, or what was refused: 'step out') names it in its caption. Returns
   * whether it sounded or is waiting to.
   */
  chime(kind: ChimeKind, label?: string): boolean {
    const ctx = this.ctx, g = this.graph
    if (!ctx || !g || !this.enabled || ctx.state !== 'running') return false
    try {
      const now = ctx.currentTime, ch = g.chime
      const k = chimeSpec(kind)
      const buffer = ch[k]
      const src = ctx.createBufferSource()
      src.buffer = buffer
      src.connect(ch.gain)
      src.onended = () => {
        src.disconnect()
        const i = ch.playing.indexOf(src)
        if (i < 0) return
        ch.playing.splice(i, 1)
        if (ch.playing.length === 0) this.emit('chime', 'stop', 0, Number.NaN, Number.NaN, this.clock)
      }
      let start = now + 0.01
      for (const c of g.cues) if (c.source && c.until > start) start = c.until
      src.start(start)
      ch.playing.push(src)
      ch.until = Math.max(ch.until, start + buffer.length / buffer.sampleRate)
      const detail = k
      this.emit('chime', 'start', 0, Number.NaN, Number.NaN, now, label === undefined ? { detail } : { detail, label })
      return true
    } catch (e) {
      this.fail(e)
      return false
    }
  }

  /**
   * Fades out every chime sounding or waiting (CHIME.fade), stops them once silent and sets the chime's level back
   * then. The next chime waits for the cue that caused this, so it starts whole. Their caption stops here, once.
   */
  private giveWay(ch: Graph['chime'], now: number): void {
    if (ch.playing.length === 0) return
    const level = ch.gain.gain, end = now + 6 * CHIME.fade
    level.cancelScheduledValues(now)
    level.setTargetAtTime(0, now, CHIME.fade)
    level.setValueAtTime(CHIME.level, end)
    for (const s of ch.playing) stopQuietly(s, end)
    ch.playing.length = 0
    ch.until = Math.min(ch.until, end)
    this.emit('chime', 'stop', 0, Number.NaN, Number.NaN, now)
  }

  /** One shot on the cue voices; `label` names it in its caption (a ping's word and what it marked). */
  private shot(kind: 'cue' | 'ping', x: number, z: number, label?: string): boolean {
    const ctx = this.ctx, g = this.graph
    if (!ctx || !g || !this.enabled || ctx.state !== 'running' || !representable(x) || !representable(z)) return false
    try {
      const now = ctx.currentTime
      const buffer = kind === 'ping' ? g.ping : g.cue
      // A free voice, or else the one closest to finishing (its shot is cut: the newest request matters more).
      let slot = g.cues[0]
      for (const c of g.cues) if (c.until < slot.until) slot = c
      const index = g.cues.indexOf(slot)
      if (slot.source) {
        stopQuietly(slot.source)
        this.emit(slot.kind, 'stop', index, slot.x, slot.z, now)
      }
      slot.pan.jump(x, CUE.height, z, now)
      const src = ctx.createBufferSource()
      src.buffer = buffer
      src.connect(slot.gain)
      src.onended = () => {
        src.disconnect()
        if (slot.source === src) {
          slot.source = null
          this.emit(slot.kind, 'stop', index, slot.x, slot.z, this.clock)
        }
      }
      src.start(now + 0.01)
      slot.source = src
      slot.kind = kind
      slot.x = x
      slot.z = z
      slot.until = now + 0.01 + buffer.length / buffer.sampleRate
      // Something placed to act on starts: a chime sounding or waiting fades out under it instead of covering it.
      this.giveWay(g.chime, now)
      this.emit(kind, 'start', index, x, z, now, label === undefined ? undefined : { label })
      return true
    } catch (e) {
      this.fail(e)
      return false
    }
  }

  /**
   * A peer's voice (a MediaStream the host received; nothing is opened here) placed in the space like speech: its own
   * HRTF panner, level and wall filter, and a reverb send where there is one. Null, never a throw, when the soundscape
   * cannot sound or the browser has no MediaStream source. The voice is silent until `place()` puts it somewhere; it
   * then follows AudioFrame.peers. A second attach of the same id lets the first go.
   */
  attachPeer(stream: MediaStream, id: number, label?: string): PeerVoice | null {
    const ctx = this.ctx, g = this.graph
    if (!ctx || !g || this.silence() !== null || typeof ctx.createMediaStreamSource !== 'function' || !Number.isFinite(id)) return null
    try {
      const had = g.peers.get(id)
      if (had) this.detachPeer(g, had)
      const key = {}
      g.peers.set(id, this.peerOn(ctx, g, ctx.createMediaStreamSource(stream), id, label, key))
      const mine = (): Peer | null => {
        const peer = this.graph?.peers.get(id)
        return peer?.key === key ? peer : null
      }
      return Object.freeze({
        place: (x: number, z: number, walls = 0, room?: Room) => {
          const c = this.ctx, peer = mine()
          if (c && peer && representable(x) && representable(z)) this.movePeer(peer, x, z, walls, room, c.currentTime, SPEECH.follow)
        },
        detach: () => {
          const gg = this.graph, peer = mine()
          if (gg && peer) this.detachPeer(gg, peer)
        },
      })
    } catch {
      return null
    }
  }

  /** A peer's way through graph `g`: a level, a wall and a place in the street, silent until it has one. */
  private peerOn(ctx: AudioContext, g: Graph, source: MediaStreamAudioSourceNode, id: number, label: string | undefined, key: object): Peer {
    const pan = new Spatial(ctx, SPEECH.refDistance, SPEECH.rolloff, this.head, this.flat ? 'equalpower' : 'HRTF')
    pan.out.connect(g.near)
    const wall = filterOn(ctx)
    wall.type = 'lowpass'
    wall.Q.value = 0.7
    wall.frequency.value = OCCLUSION.open
    wall.connect(pan.node)
    const gain = ctx.createGain()
    gain.gain.value = 0
    gain.connect(wall)
    source.connect(gain)
    return {
      key, id, label, source, gain, level: new Knob(gain.gain, 0.001), wall, cut: new Knob(kRate(wall.frequency), 1), pan,
      send: g.reverb ? sendFor(ctx, pan.out, g.reverb.hall) : null,
      live: false, detachAt: Infinity, x: Number.NaN, z: Number.NaN, muffled: false, captionAt: -Infinity,
    }
  }

  /** Places a peer's voice (the first placement jumps and swells the level in; after that it glides), and captions it. */
  private movePeer(peer: Peer, x: number, z: number, walls: number, room: Room | undefined, now: number, tau: number): void {
    if (peer.detachAt < Infinity) return
    const L = this.listenerAt
    const away = Math.hypot(x - L[0], z - L[2])
    const m = throughGlass(eavesdrop(away, walls, this.room, room), this.cabinOn, away)
    const muffled = walls >= 1
    peer.pan.place(x, SPEECH.height, z, now, tau)
    if (!peer.live) {
      peer.live = true
      peer.cut.jump(m.cutoff, now)
      peer.level.glide(SPEECH.level * m.gain, now, 0.05)
      peer.x = x; peer.z = z; peer.muffled = muffled; peer.captionAt = now
      this.emit('peer', 'start', peer.id, x, z, now, { label: peer.label, agent: peer.id })
      return
    }
    peer.cut.glide(m.cutoff, now, OCCLUSION.glide)
    peer.level.glide(SPEECH.level * m.gain, now, OCCLUSION.glide)
    if (Math.hypot(x - peer.x, z - peer.z) > 0.5 || muffled !== peer.muffled) {
      peer.x = x; peer.z = z; peer.muffled = muffled; peer.captionAt = now
      this.emit('peer', 'change', peer.id, x, z, now, { label: peer.label, agent: peer.id, detail: muffled ? 'muffled' : 'clear' })
    }
  }

  /** Fades a peer's voice out; its nodes are released once the fade is inaudible (the next control pass past it). */
  private detachPeer(g: Graph, peer: Peer): void {
    g.peers.delete(peer.id)
    const now = this.clock
    peer.level.fade(0, now, SPEECH.fade)
    peer.send?.fade(0, now, SPEECH.fade)
    peer.detachAt = now + SPEECH.fade * 6
    if (peer.live) this.emit('peer', 'stop', peer.id, peer.x, peer.z, now, { label: peer.label, agent: peer.id })
    peer.live = false
    g.fading.push(peer)
  }

  /** Why speech cannot sound now, or null when it can (the soundscape unlocked, on and running). */
  private silence(): string | null {
    const st = this.status().state
    if (st === 'running') return null
    if (st === 'off') return "the city's sound is off: type audio on"
    if (st === 'unsupported') return "this browser cannot play the city's sound"
    if (st === 'locked') return "the city's sound starts with the first click or key press on the page"
    return "the city's sound is paused while the page is hidden"
  }

  /**
   * Decodes speech audio (a WAV from the local speech server; any format the browser reads) for speak(). Rejects when
   * the soundscape cannot sound or the bytes are not audio. The caller's bytes are left intact (a copy is decoded).
   */
  decodeSpeech(bytes: ArrayBuffer): Promise<AudioBuffer> {
    const why = this.silence()
    if (why !== null) return Promise.reject(new Error(why))
    const ctx = this.ctx!
    return ctx.decodeAudioData(bytes.slice(0)).catch(() => {
      throw new Error("the speech server's audio could not be decoded")
    })
  }

  /**
   * Says `buffer` at (x, z), head height, now, muffled by `walls` in the way (wallsBetween): the voice then follows
   * AudioFrame.speaker each control pass. One utterance at a time: a new one cuts the one playing (it fades out, and
   * its `ended` resolves). `stop` fades it out within a few tens of milliseconds; `ended` resolves when it has played
   * out or been stopped, and never rejects. Throws when the soundscape cannot sound, or when (x, z) is not a position
   * Web Audio can hold. `text` (the words, already screened) and `who` (the speaker's number and label) go to the
   * caption only; the room the speaker stands in reaches the voice with the next AudioFrame.speaker.
   */
  speak(buffer: AudioBuffer, x: number, z: number, walls = 0, text?: string, who?: { agent?: number; label?: string }): { readonly ended: Promise<void>; stop(): void } {
    const why = this.silence()
    if (why !== null) throw new Error(why)
    if (!representable(x) || !representable(z)) throw new Error('the speaker has no position to speak from')
    const ctx = this.ctx!, g = this.graph!
    const sp = g.speech
    const now = ctx.currentTime
    this.hush(sp, now)
    sp.pan.jump(x, SPEECH.height, z, now)
    const m = throughGlass(muffle(walls), this.cabinOn, Math.hypot(x - this.listenerAt[0], z - this.listenerAt[2]))
    sp.cut.jump(m.cutoff, now)
    sp.level.jump(SPEECH.level * m.gain, now)
    sp.send?.jump(0, now)
    sp.agent = who?.agent !== undefined && Number.isFinite(who.agent) ? who.agent : 0
    sp.label = who?.label
    sp.text = text
    sp.x = x; sp.z = z; sp.muffled = walls >= 1; sp.captionAt = now
    this.emit('speech', 'start', sp.agent, x, z, now, { text, label: sp.label, agent: sp.agent, detail: sp.muffled ? 'muffled' : 'clear' })
    const envelope = ctx.createGain()
    envelope.connect(sp.gain)
    const src = ctx.createBufferSource()
    src.buffer = buffer
    src.connect(envelope)
    let finish: () => void = noop
    const ended = new Promise<void>((resolve) => { finish = resolve })
    const end = (): void => {
      finish()
      if (sp.source === src) {
        sp.source = null; sp.envelope = null; sp.done = null
        this.emit('speech', 'stop', sp.agent, sp.x, sp.z, this.clock, { agent: sp.agent })
      }
    }
    src.onended = () => {
      src.disconnect()
      envelope.disconnect()
      end()
    }
    src.start(now + 0.01)
    sp.source = src
    sp.envelope = envelope
    sp.done = end
    return Object.freeze({
      ended,
      stop: () => {
        const c = this.ctx, gg = this.graph
        if (c && gg && gg.speech.source === src) this.hush(gg.speech, c.currentTime)
      },
    })
  }

  /** Whether an utterance is playing. */
  get speaking(): boolean {
    return this.graph?.speech.source != null
  }

  /** Fades the utterance on `sp` out and ends it now (its source stops once the fade is inaudible). */
  private hush(sp: Speech, now: number): void {
    const src = sp.source, envelope = sp.envelope, done = sp.done
    sp.source = null
    sp.envelope = null
    sp.done = null
    if (!src || !envelope) return
    envelope.gain.setTargetAtTime(0, now, SPEECH.fade)
    stopQuietly(src, now + SPEECH.fade * 6)
    this.emit('speech', 'stop', sp.agent, sp.x, sp.z, now, { agent: sp.agent })
    done?.()
  }

  /**
   * `voices` counts sources currently audible: car voices, the sky's, murmur beds, walk tones, cues, chimes, speech and
   * placed peers.
   */
  status(): { state: AudioState; voices: number; hrtf: boolean; volume: number } {
    const g = this.graph
    let state: AudioState
    if (!this.supported || this.failed) state = 'unsupported'
    else if (!this.enabled || this.disposed) state = 'off'
    else if (!this.ctx) state = 'locked'
    else state = this.ctx.state === 'running' ? 'running' : 'suspended'
    let voices = 0
    if (g && state === 'running') {
      for (const v of g.voices) if (v.car >= 0 && !v.fading) voices++
      if (this.murmur > 1e-3 && !g.babbleJob) voices += g.beds.length
      if (g.tones.ew.on) voices++
      if (g.tones.ns.on) voices++
      for (const v of g.sky) if (v.id >= 0 && !v.fading) voices++
      const now = this.ctx!.currentTime
      for (const c of g.cues) if (c.source && c.until > now) voices++
      if (g.chime.until > now) voices += g.chime.playing.length
      if (g.speech.source) voices++
      for (const p of g.peers.values()) if (p.live) voices++
    }
    return { state, voices, hrtf: g?.hrtf ?? false, volume: this.volume }
  }

  /**
   * What the output is being given at this moment: the mean and the peak of the last METER samples at the graph's
   * exit, after the limiter, in dB relative to full level (levelOf). Null while nothing sounds (not running) or where
   * the browser has no AnalyserNode. status() says the sound runs; this says whether there is anything to hear.
   */
  level(): { rms: number; peak: number } | null {
    const g = this.graph, ctx = this.ctx
    if (!g || !g.meter || !ctx || ctx.state !== 'running' || !this.enabled) return null
    g.meter.getFloatTimeDomainData(METERED)
    return levelOf(METERED)
  }

  /**
   * What the sound says of itself, for the sound check's report (soundCheck.ts): the state, the output's own word for
   * its state (a browser has more than this file's three: a phone can interrupt an output), its rate, delays and
   * clock, the switch and the volume, the voicing, the level, the gaps it has had (a sound that costs more than the
   * device has breaks off and comes back), and why the stack was released if it was.
   */
  probe(): CityFacts {
    const ctx = this.ctx, g = this.graph
    const st = this.status()
    const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : -1)
    return {
      state: st.state,
      kind: this.kind,
      context: ctx ? String(ctx.state) : '',
      rate: ctx ? ctx.sampleRate : 0,
      baseLatency: ctx ? num((ctx as { baseLatency?: number }).baseLatency) : -1,
      outputLatency: ctx ? num((ctx as { outputLatency?: number }).outputLatency) : -1,
      time: ctx ? ctx.currentTime : 0,
      channels: ctx ? num(ctx.destination?.channelCount) : 0,
      mostChannels: ctx ? num(ctx.destination?.maxChannelCount) : 0,
      enabled: this.enabled,
      volume: this.volume,
      small: this.small,
      speakers: this.speakers,
      hrtf: g?.hrtf ?? false,
      voices: st.voices,
      failure: this.failure,
      level: this.level(),
      grade: this.graded,
      gaps: gapsOf(ctx),
    }
  }

  /**
   * The sound check's beep (soundCheck.ts beepSamples) through the city's own mixer: it joins what is said to the
   * operator as the chime does, so the switch, the volume and the limiter apply, and it leaves by the output everything
   * else leaves by. False where nothing can sound (no gesture yet, switched off, the output asleep).
   */
  beep(): boolean {
    const ctx = this.ctx, g = this.graph
    if (!ctx || !g || !this.enabled || ctx.state !== 'running') return false
    try {
      const samples = beepSamples(ctx.sampleRate)
      const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate)
      buffer.getChannelData(0).set(samples)
      const src = ctx.createBufferSource()
      src.buffer = buffer
      const gain = ctx.createGain()
      gain.gain.value = BEEP.city
      src.connect(gain)
      gain.connect(g.near)
      src.onended = () => { src.disconnect(); gain.disconnect() }
      src.start(ctx.currentTime + 0.01)
      return true
    } catch (e) {
      this.fail(e)
      return false
    }
  }

  /**
   * Shows what the sound can do: a drone flies once round the listener's head and then over it (LAP), and the city steps
   * back for it as it does for a voice. It takes off once its sound is worked out, which the first time takes a moment.
   * False where nothing can sound, as beep(). Asked again while it flies, it flies on.
   */
  fly(): boolean {
    const ctx = this.ctx, g = this.graph
    if (!ctx || !g || !this.enabled || ctx.state !== 'running') return false
    this.lap ??= { voice: null, began: Number.NaN, yaw: 0, sample: { kind: LAP_KIND, id: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rate: 1, power: 0, shade: 0, score: 0, since: 0 } }
    this.makeRoom(LAP_WHO, true)
    return true
  }

  /** The flight ended where it is, if one is under way. */
  land(): void {
    if (this.lap) this.grounded(this.lap)
    this.lap = null
    this.makeRoom(LAP_WHO, false)
  }

  /** What `lap` sounds through, let go of: it fades and leaves the graph. */
  private grounded(lap: Lap): void {
    const v = lap.voice, ctx = this.ctx
    lap.voice = null
    if (!v?.source) return
    v.source.onended = () => this.plug(v, false)
    if (!ctx) { stopQuietly(v.source); return }
    v.gain.fade(0, ctx.currentTime, VOICE.fade)
    stopQuietly(v.source, ctx.currentTime + VOICE.fade * 8)
  }

  /**
   * Where the flight is now as it is heard (what the output still holds back allowed for), written into `out` as metres
   * from the head it took off round: x to its right, y up, z behind it. 'off' where none is under way, 'soon' before it
   * has taken off.
   */
  flight(out: { x: number; y: number; z: number }): 'off' | 'soon' | 'flying' {
    const lap = this.lap, ctx = this.ctx
    if (!lap || !ctx) return 'off'
    lapAt(ctx.currentTime - this.latency - lap.began, out)
    return Number.isFinite(lap.began) ? 'flying' : 'soon'
  }

  /** The flight a pass further on: placed from the listener, who takes it along, as the head faced when it took off. */
  private flyOn(lap: Lap, g: Graph, ctx: AudioContext, f: AudioFrame, lvx: number, lvz: number, now: number): void {
    const L = f.listener, s = lap.sample, buffer = g.works.loops[LAP_KIND]
    if (now - lap.began > LAP_SECONDS) { this.land(); return }
    // Without its sound yet, or in a graph about to give way to another (remake()): the next pass, or that graph.
    if (!buffer || (this.misfit && lap.voice === null)) return
    const fresh = lap.voice === null
    if (Number.isNaN(lap.began)) {
      // Which way the head faces, from the two directions listen() has just found for it; one that looks straight up or down faces north.
      const fx = this.basis[0], fz = this.basis[2]
      lap.yaw = Math.hypot(fx, fz) > 1e-3 ? Math.atan2(-fx, -fz) : 0
      lap.began = now
    }
    const v = lap.voice ??= this.skyVoice(ctx, g.six, GRADES[this.grade].echoes, [g.near], null), t = now - lap.began
    const cos = Math.cos(lap.yaw), sin = Math.sin(lap.yaw)
    lapAt(t + LAP.step, SPOT)
    const tx = SPOT.x, ty = SPOT.y, tz = SPOT.z
    s.power = (LAP.level / SKY[LAP.kind].level) * lapAt(t, SPOT)
    const rate = 1 / LAP.step, dx = (tx - SPOT.x) * rate, dz = (tz - SPOT.z) * rate
    s.x = L.x + cos * SPOT.x + sin * SPOT.z
    s.y = L.y + SPOT.y
    s.z = L.z - sin * SPOT.x + cos * SPOT.z
    s.vx = lvx + cos * dx + sin * dz
    s.vy = (ty - SPOT.y) * rate
    s.vz = lvz - sin * dx + cos * dz
    if (fresh) this.take(v, s, buffer, ctx, now)
    this.carry(v, s, f, false, 1, 0, lvx, lvz, now)
    if (fresh) this.plug(v, true)
  }

  /**
   * The same meter read in the band a phone's own loudspeaker plays (bandLevelOf over the same last METER samples,
   * above `lowHz`): what a microphone beside that speaker hears of the city, where the leveller's lifted lows that fill
   * level() are not. Null as level() is. Read-only: the graph is not touched (cityCover.ts reads it on Android).
   */
  bandLevel(lowHz: number = BAND_LOW): { rms: number; peak: number } | null {
    const g = this.graph, ctx = this.ctx
    if (!g || !g.meter || !ctx || ctx.state !== 'running' || !this.enabled) return null
    g.meter.getFloatTimeDomainData(METERED)
    return bandLevelOf(METERED, ctx.sampleRate, lowHz)
  }

  /**
   * How long after the meter reads a sound the speakers play it, seconds: the audio context's baseLatency and
   * outputLatency as the browser reports them (each counted only as a finite number of 0 or more), 0 with no context.
   * Read when asked (an output that changes changes it). Read-only (cityCover.ts adds it to its hold).
   */
  get latency(): number {
    const ctx = this.ctx as (AudioContext & { baseLatency?: unknown; outputLatency?: unknown }) | null
    if (!ctx) return 0
    const part = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0)
    try {
      return part(ctx.baseLatency) + part(ctx.outputLatency)
    } catch {
      return 0
    }
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.teardown()
  }

  /** The audio stack threw (at creation or mid-frame): release it and report 'unsupported' from now on. */
  private fail(why?: unknown): void {
    this.failed = true
    this.failure = why instanceof Error ? `${why.name}: ${why.message}` : why === undefined ? 'not said' : String(why)
    this.teardown()
  }

  /** Stops every source, closes the context and drops the listener and timer; closing frees the whole graph. */
  private teardown(): void {
    clearTimeout(this.suspendTimer)
    this.suspendTimer = undefined
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', this.onVisibility)
    const g = this.graph, ctx = this.ctx
    this.graph = null
    this.ctx = null
    this.land()
    if (g) this.strip(g)
    if (this.held && this.share) {
      this.held = false
      this.share.release()
    } else if (ctx && ctx.state !== 'closed') {
      try { void ctx.close().catch(noop) } catch { /* already closing */ }
    }
  }

  /** Stops everything graph `g` plays and takes it off the output, which may live on: for other players, or for the graph that follows. */
  private strip(g: Graph): void {
    g.babbleJob = null
    for (const v of g.sky) if (v.source) stopQuietly(v.source)
    for (const v of g.voices) for (const s of v.sources) stopQuietly(s)
    for (const b of g.beds) if (b.source) stopQuietly(b.source)
    for (const a of g.air) stopQuietly(a.source)
    if (g.tones.ew.source) stopQuietly(g.tones.ew.source)
    if (g.tones.ns.source) stopQuietly(g.tones.ns.source)
    for (const c of g.cues) if (c.source) stopQuietly(c.source)
    for (const s of g.chime.playing) stopQuietly(s)
    g.chime.playing.length = 0
    // A closing context's sources may never report their end, so the utterance ends here.
    const sp = g.speech
    if (sp.source) stopQuietly(sp.source)
    sp.done?.()
    sp.source = null; sp.envelope = null; sp.done = null
    // The peers' voices with it (their captions end; the streams themselves are the host's).
    for (const p of g.peers.values()) this.detachPeer(g, p)
    for (const p of g.fading) releasePeer(p)
    g.fading.length = 0
    try { g.exit.disconnect(); g.meter?.disconnect(); g.ride?.ear.disconnect() } catch { /* already gone */ }
  }

  private build(ctx: AudioContext): Graph {
    const now = ctx.currentTime
    const grade = GRADES[this.grade]
    // Six speakers where the output has them and two were not asked for (speakers.ts); a host's own output node is two
    // channels, as ever. Their sounds are placed against the head in either space: the speakers stand round it.
    const six = this.wantsSix(ctx) && surroundOutput(ctx)
    const small = this.tiny
    // And so they are where the listener cannot be moved smoothly (Firefox gives it no AudioParams, only a call that
    // sets it at once): the whole city would step with the picture, a jolt at every frame drawn. Its panners' own places
    // move smoothly there as anywhere, so the listener stays where it is and they are given how each sound stands to it.
    const l = ctx.listener
    const moves = typeof (l as Partial<AudioListener>).positionX === 'object'
    this.head = this.spaceHead ?? (six || !moves ? { on: false, cut: false, ring: six, at: this.listenerAt, basis: this.basis, out: { x: 0, y: 0, z: 0 } } : null)
    if (this.head) this.head.ring = six
    // A gentle safety limiter; its time constants stay at the defaults (3 ms in, 250 ms out).
    const limit = (): DynamicsCompressorNode => {
      const c = ctx.createDynamicsCompressor()
      c.threshold.value = -10
      c.knee.value = 6
      c.ratio.value = 8
      return c
    }
    const limiter = limit()
    if (!six) limiter.connect(this.output ?? ctx.destination)
    const master = ctx.createGain()
    master.gain.value = this.enabled ? volumeToGain(this.volume) * MASTER_TRIM : 0
    if (!six) master.connect(limiter)
    const exit: AudioNode = six ? sixWayOut(ctx, master, limiter, limit) : limiter
    // Everything in the street and the cabin comes this way: the car's glass (its low-pass, open on foot), the
    // leveller, and the step the city takes aside while somebody speaks, which starts from nothing: the first gesture
    // brings the city up softly. The volume comes after them all.
    const aside = ctx.createGain()
    aside.gain.value = 0
    aside.connect(master)
    const cabin = filterOn(ctx)
    cabin.type = 'lowpass'
    cabin.frequency.value = CABIN.open
    cabin.Q.value = 0.707
    const ride = six ? levelledSix(ctx, cabin, aside) : null
    if (!six) leveller(ctx, cabin, aside, small)
    const bus: AudioNode = cabin
    // What is said to the operator goes round it all: voices, the cues of who comes and what was marked, the chime.
    // The volume and the limiter apply to them, and a small speaker's lift; the leveller, the cabin's low-pass and
    // the city's stepping aside do not.
    const near = ctx.createGain()
    if (small) near.gain.value = LEVEL.small.near
    near.connect(master)
    // The meter hears what the output is given. It runs on into the output through a gain of nothing: an engine that
    // only works the nodes on a path to the output works this one too.
    let meter: AnalyserNode | null = null
    if (typeof ctx.createAnalyser === 'function') {
      meter = ctx.createAnalyser()
      meter.fftSize = METER
      meter.smoothingTimeConstant = 0
      exit.connect(meter)
      const unheard = ctx.createGain()
      unheard.gain.value = 0
      meter.connect(unheard)
      unheard.connect(ctx.destination)
    }
    // The check chime is head-locked: it joins the master itself, never the cabin bus, a panner or a reverb send, so
    // on/off, the volume and the limiter apply while the car's low-pass and the street's room do not.
    const chimeGain = ctx.createGain()
    chimeGain.gain.value = CHIME.level
    chimeGain.connect(near)
    // The room's reverberation, where the browser has a convolver: every group's send fans into one node, that into the
    // two tails (REVERB), and they return to the bus (muffled with everything else in the cabin). Without one the graph
    // is exactly the dry graph.
    let hall: GainNode | null = null, tails: readonly [Tail, Tail] | null = null
    if (grade.tail > 0 && typeof ctx.createConvolver === 'function') {
      hall = foldedInto(ctx)
      const back = six ? allRound(ctx, bus) : bus
      tails = [tailFrom(ctx, hall, back), tailFrom(ctx, hall, back)]
    }
    const send = (from: AudioNode): Knob | null => (hall ? sendFor(ctx, from, hall) : null)
    const model: PanningModelType = this.flat ? 'equalpower' : 'HRTF'

    const noise = ctx.createBuffer(1, SYNTH_RATE * 2, SYNTH_RATE)
    renderNoise(noise.getChannelData(0), 0x5eed)
    const waveOf = (w: { real: Float32Array; imag: Float32Array }): PeriodicWave => ctx.createPeriodicWave(w.real, w.imag)
    const waves = Object.fromEntries(Object.values(POWERTRAINS).map((p) => [p.id, [waveOf(blockWave(p)), p.exhaust > 0 ? waveOf(exhaustWave(p)) : null, waveOf(whineWave(p))] as const])) as Graph['waves']
    const first = POWERTRAINS.four
    const door = ctx.createBuffer(1, doorLength(SYNTH_RATE), SYNTH_RATE)
    renderDoor(SYNTH_RATE, door.getChannelData(0))
    let hrtf = true
    const voices: CarVoice[] = []
    for (let j = 0; j < Math.min(this.voiceCount, grade.voices); j++) {
      // Both of a car's places are heard through whatever stands between the car and the ear (BEHIND): one low-pass
      // and one level after the panners, open and at 1 for a car in plain view. The echo's send is taken after them:
      // what sets this street ringing is what got round the corner, not the car as it sounds in its own street.
      const wall = filterOn(ctx)
      wall.type = 'lowpass'
      wall.frequency.value = BEHIND.open
      wall.Q.value = 0.707
      const wallGain = ctx.createGain()
      wall.connect(wallGain)
      const pan = new Spatial(ctx, VOICE.refDistance, VOICE.rolloff, this.head, model)
      hrtf &&= pan.hrtf
      pan.out.connect(wall)
      const tail = new Spatial(ctx, VOICE.refDistance, VOICE.rolloff, this.head, model)
      hrtf &&= tail.hrtf
      tail.out.connect(wall)
      // The echoes off the street's two facades (ECHO): everything the voice sounds, mixed once, through a delay line
      // a facade, each placed at the car's mirror image in its wall and heard through the same buildings as the car.
      // Their panners need no ear's detail: a wall is to one side or the other.
      const echoIn = grade.echoes && typeof ctx.createDelay === 'function' ? ctx.createGain() : null
      const thin = echoIn ? filterOn(ctx) : null
      if (echoIn && thin) {
        thin.type = 'highpass'
        thin.frequency.value = ECHO.from
        thin.Q.value = 0.707
        echoIn.connect(thin)
      }
      const echoes = echoIn && thin ? ([0, 1] as const).map((): Echo => {
        const line = ctx.createDelay(ECHO.maxDelay)
        const level = ctx.createGain()
        level.gain.value = 0
        const at = new Spatial(ctx, VOICE.refDistance, VOICE.rolloff, this.head, 'equalpower')
        thin.connect(line)
        line.connect(level)
        level.connect(at.node)
        at.out.connect(wall)
        return { pan: at, delay: new Knob(line.delayTime, 0.0002), gain: new Knob(level.gain, 0.002) }
      }) as [Echo, Echo] : null
      const osc = ctx.createOscillator()
      osc.setPeriodicWave(waves[first.id][0])
      osc.frequency.value = ENGINE.idleRpm * ENGINE.fundamental
      const engineFilter = filterOn(ctx)
      engineFilter.type = 'lowpass'
      engineFilter.Q.value = 0.9
      const engineGain = ctx.createGain()
      engineGain.gain.value = 0
      osc.connect(engineFilter)
      engineFilter.connect(engineGain)
      engineGain.connect(pan.node)
      // The exhaust: its own oscillator in step with the engine's, through the pipe's two resonances and a low-pass,
      // out at the tips for a car close by and at the engine's place for one far off.
      const pipeOsc = ctx.createOscillator()
      pipeOsc.setPeriodicWave(waves[first.id][1]!)
      pipeOsc.frequency.value = ENGINE.idleRpm * ENGINE.fundamental
      const formants = [filterOn(ctx), filterOn(ctx)] as const
      for (const f of formants) { f.type = 'peaking'; kRate(f.frequency) }
      const pipeFilter = filterOn(ctx)
      pipeFilter.type = 'lowpass'
      pipeFilter.Q.value = 0.8
      const pipeNear = ctx.createGain(), pipeFar = ctx.createGain()
      pipeNear.gain.value = 0
      pipeFar.gain.value = 0
      pipeOsc.connect(formants[0])
      formants[0].connect(formants[1])
      formants[1].connect(pipeFilter)
      pipeFilter.connect(pipeNear)
      pipeFilter.connect(pipeFar)
      pipeNear.connect(tail.node)
      pipeFar.connect(pan.node)
      const hiss = ctx.createBufferSource()
      hiss.buffer = noise
      hiss.loop = true
      const tyreFilter = filterOn(ctx)
      tyreFilter.type = 'bandpass'
      tyreFilter.Q.value = 0.6
      const tyreGain = ctx.createGain()
      tyreGain.gain.value = 0
      hiss.connect(tyreFilter)
      tyreFilter.connect(tyreGain)
      tyreGain.connect(pan.node)
      // Combustion's roughness: the same hiss through a band, its level riding the engine's own pulses.
      const raspBand = filterOn(ctx)
      raspBand.type = 'bandpass'
      raspBand.Q.value = 0.9
      kRate(raspBand.frequency)
      const raspGain = ctx.createGain(), raspDepth = ctx.createGain()
      raspGain.gain.value = 0
      raspDepth.gain.value = 0
      hiss.connect(raspBand)
      raspBand.connect(raspGain)
      raspGain.connect(pan.node)
      osc.connect(raspDepth)
      raspDepth.connect(raspGain.gain)
      // The whine of a motor or a turbocharger, and the squeal of a tyre that slides: a narrow band of the hiss.
      const whineOsc = ctx.createOscillator()
      whineOsc.setPeriodicWave(waves[first.id][2])
      whineOsc.frequency.value = 2000
      const whineGain = ctx.createGain()
      whineGain.gain.value = 0
      whineOsc.connect(whineGain)
      whineGain.connect(pan.node)
      const squealFilter = filterOn(ctx)
      squealFilter.type = 'bandpass'
      squealFilter.Q.value = TRAIN.squealQ
      const squealGain = ctx.createGain()
      squealGain.gain.value = 0
      hiss.connect(squealFilter)
      squealFilter.connect(squealGain)
      squealGain.connect(pan.node)
      // A crackle is a band of the noise let out at the tips for an instant, as loud as the pipe is and no quieter for
      // the engine having just come off its load; a sigh of air, or a door, is one more band, struck at the engine's place.
      const popBand = filterOn(ctx)
      popBand.type = 'bandpass'
      popBand.Q.value = TRAIN.popQ
      kRate(popBand.frequency)
      const popGain = ctx.createGain()
      popGain.gain.value = 0
      hiss.connect(popBand)
      popBand.connect(popGain)
      popGain.connect(tail.node)
      const airBand = filterOn(ctx)
      airBand.type = 'bandpass'
      kRate(airBand.frequency)
      const airGain = ctx.createGain()
      airGain.gain.value = 0
      hiss.connect(airBand)
      airBand.connect(airGain)
      airGain.connect(pan.node)
      if (echoIn) for (const heard of [engineGain, pipeNear, pipeFar, tyreGain, raspGain, whineGain, squealGain, popGain, airGain]) heard.connect(echoIn)
      osc.start(now)
      pipeOsc.start(now)
      whineOsc.start(now)
      hiss.start(now, (j * 0.37) % 2)
      // A voice joins the bus and the room when it takes a car (plug()).
      const wet = hall ? sendInto(ctx, hall) : null
      voices.push({
        pan, tail,
        freq: new Knob(kRate(osc.frequency), 0, 0.001),
        engineCut: new Knob(kRate(engineFilter.frequency), 0, 0.01),
        engineGain: new Knob(engineGain.gain, 0.002),
        tyreCut: new Knob(kRate(tyreFilter.frequency), 0, 0.01),
        tyreGain: new Knob(tyreGain.gain, 0.002),
        pipeFreq: new Knob(kRate(pipeOsc.frequency), 0, 0.001),
        pipeCut: new Knob(kRate(pipeFilter.frequency), 0, 0.01),
        pipeNear: new Knob(pipeNear.gain, 0.002),
        pipeFar: new Knob(pipeFar.gain, 0.002),
        formants, raspBand,
        raspGain: new Knob(raspGain.gain, 0.001),
        raspDepth: new Knob(raspDepth.gain, 0.001),
        whineFreq: new Knob(kRate(whineOsc.frequency), 0, 0.001),
        whineGain: new Knob(whineGain.gain, 0.0005),
        squealCut: new Knob(kRate(squealFilter.frequency), 0, 0.01),
        squealGain: new Knob(squealGain.gain, 0.002),
        wallCut: new Knob(kRate(wall.frequency), 0, 0.01), wallGain: new Knob(wallGain.gain, 0.002), echoes, echoIn, echoFrom: -Infinity,
        popGain: new Knob(popGain.gain, 0.002), popBand, airBand, airGain: new Knob(airGain.gain, 0.002),
        oscs: [osc, pipeOsc, whineOsc],
        waves: first.id, train: first, kind: 0, wheel: wheelRadiusOf(0), pipe: 0, rpm: first.idleRpm, boost: 0, load: 0.3, cutUntil: -Infinity, blipAt: -Infinity,
        pull: 0, rolled: 0, squeal: false, door: Number.NaN, cranked: false,
        sources: [osc, pipeOsc, whineOsc, hiss],
        car: -1, fading: false, switchAt: 0, gear: 0, speed: 0, accel: 0, scale: 1,
        send: wet ? new Knob(wet.gain, 0.002) : null, out: wallGain, joins: wet ? [bus, wet] : [bus], plugged: false,
        x: Number.NaN, z: Number.NaN, word: '', tyres: false, captionAt: -Infinity,
      })
    }

    const babble = ctx.createBuffer(1, SYNTH_RATE * MURMUR.seconds, SYNTH_RATE)
    const babbleJob = new BabbleRender(babble.getChannelData(0), SYNTH_RATE, 0xb4bb1e)
    const beds: Bed[] = []
    const bedSend = hall ? ctx.createGain() : null
    if (bedSend && hall) { bedSend.gain.value = 0; bedSend.connect(hall) }
    for (let i = 0; i < Math.min(this.bedCount, grade.beds); i++) {
      const pan = new Spatial(ctx, MURMUR.refDistance, MURMUR.rolloff, this.head, model)
      hrtf &&= pan.hrtf
      pan.out.connect(bus)
      if (bedSend) pan.out.connect(bedSend)
      const input = ctx.createGain()
      input.gain.value = 0
      input.connect(pan.node)
      beds.push({ pan, dx: Number.NaN, dz: Number.NaN, input, gain: new Knob(input.gain, 0.002), source: null })
    }

    // The city's air plays from the first moment, at a day's level until the first control pass says what hour it is:
    // a soundscape that is running is never silent. Its panners only weigh left against right (no HRTF: it has no
    // place to be heard at, and two more convolutions would be spent on a roar).
    const airLoop = ctx.createBuffer(1, airLength(SYNTH_RATE), SYNTH_RATE)
    renderAir(airLoop.getChannelData(0), SYNTH_RATE, 0xa1e5)
    const air: Air[] = AIR.rates.map((rate, i) => {
      const pan = new Spatial(ctx, AIR.distance, 1, this.head, 'equalpower')
      pan.out.connect(bus)
      const input = ctx.createGain()
      input.gain.value = 0
      input.connect(pan.node)
      const source = ctx.createBufferSource()
      source.buffer = airLoop
      source.loop = true
      source.playbackRate.value = rate
      source.connect(input)
      source.start(now, (i * AIR.seconds) / AIR.rates.length)
      const gain = new Knob(input.gain, 0, 0.02)
      gain.glide(AIR.level, now, AIR.glide)
      return { pan, gain, source }
    })

    // The sky's voices (OVERHEAD): out of the graph until something flies over. Their panners only say from where; how
    // loud a thing is up there is worked out for its kind.
    const sky: SkyVoice[] = []
    for (let j = 0; j < Math.min(this.skyCount, grade.sky); j++) {
      const v = this.skyVoice(ctx, six, grade.echoes, [bus], hall ? sendInto(ctx, hall) : null)
      hrtf &&= v.pan.hrtf
      sky.push(v)
    }

    const tonePan = new Spatial(ctx, APS.refDistance, APS.rolloff, this.head, model)
    hrtf &&= tonePan.hrtf
    tonePan.out.connect(bus)
    const toneSend = send(tonePan.out)
    const tone = (axis: 'ew' | 'ns'): Tone => {
      const buffer = ctx.createBuffer(1, signalToneLength(axis, SYNTH_RATE), SYNTH_RATE)
      renderSignalTone(axis, SYNTH_RATE, buffer.getChannelData(0))
      const gain = ctx.createGain()
      gain.gain.value = APS.level
      gain.connect(tonePan.node)
      return { axis, buffer, gain, level: new Knob(gain.gain, 0.002), source: null, envelope: null, on: false, captionAt: -Infinity }
    }

    const cue = ctx.createBuffer(1, cueLength(SYNTH_RATE), SYNTH_RATE)
    renderCue(SYNTH_RATE, cue.getChannelData(0))
    const ping = ctx.createBuffer(1, pingLength(SYNTH_RATE), SYNTH_RATE)
    renderPing(SYNTH_RATE, ping.getChannelData(0))
    const chimeBuffer = (kind: ChimeKind): AudioBuffer => {
      const buffer = ctx.createBuffer(1, chimeLength(kind, SYNTH_RATE), SYNTH_RATE)
      renderChime(kind, SYNTH_RATE, buffer.getChannelData(0))
      return buffer
    }
    const chime: Graph['chime'] = { gain: chimeGain, success: chimeBuffer('success'), critical: chimeBuffer('critical'), refused: chimeBuffer('refused'), playing: [], until: -Infinity }
    const cues: Cue[] = []
    const cueSend = hall ? ctx.createGain() : null
    if (cueSend && hall) { cueSend.gain.value = 0; cueSend.connect(hall) }
    for (let i = 0; i < CUE.slots; i++) {
      const pan = new Spatial(ctx, CUE.refDistance, CUE.rolloff, this.head, model)
      hrtf &&= pan.hrtf
      pan.out.connect(near)
      if (cueSend) pan.out.connect(cueSend)
      const gain = ctx.createGain()
      gain.connect(pan.node)
      cues.push({ pan, gain, source: null, until: -Infinity, kind: 'cue', x: Number.NaN, z: Number.NaN })
    }

    const speechPan = new Spatial(ctx, SPEECH.refDistance, SPEECH.rolloff, this.head, model)
    hrtf &&= speechPan.hrtf
    speechPan.out.connect(near)
    const speechWall = filterOn(ctx)
    speechWall.type = 'lowpass'
    speechWall.Q.value = 0.7
    speechWall.frequency.value = OCCLUSION.open
    speechWall.connect(speechPan.node)
    const speechGain = ctx.createGain()
    speechGain.gain.value = SPEECH.level
    speechGain.connect(speechWall)
    const speech: Speech = {
      pan: speechPan, gain: speechGain, level: new Knob(speechGain.gain, 0.001), wall: speechWall, cut: new Knob(kRate(speechWall.frequency), 1),
      send: send(speechPan.out), source: null, envelope: null, done: null,
      agent: 0, label: undefined, text: undefined, x: Number.NaN, z: Number.NaN, muffled: false, captionAt: -Infinity,
    }

    const reverb: Reverb | null = hall && tails && bedSend && toneSend && cueSend
      ? { hall, tails, on: null, refused: false, cache: new Map(), beds: new Knob(bedSend.gain, 0.002), tones: toneSend, cues: new Knob(cueSend.gain, 0.002) }
      : null

    const listener = moves
      ? [l.positionX, l.positionY, l.positionZ, l.forwardX, l.forwardY, l.forwardZ, l.upX, l.upY, l.upZ].map((p, i) => new Knob(kRate(p), i < 3 ? 0.01 : 0.001, 0, true))
      : null
    return {
      master: new Knob(master.gain, 0.0005), aside: new Knob(aside.gain, 0.002), ride, cabin: new Knob(kRate(cabin.frequency), 0, 0.01), bus, limiter, exit, six, small, meter, air, sky, works: worksOf(ctx), voices, waves, starter: waveOf(starterWave()), door, beds, babble, babbleJob,
      tones: { ew: tone('ew'), ns: tone('ns') }, tonePan, cue, ping, cues, chime, speech, reverb, peers: new Map(), fading: [], listener, hrtf,
      near,
    }
  }

  /** One voice of the sky (SkyVoice), joined to `joins` and to the room's send `wet` once something takes it. */
  private skyVoice(ctx: AudioContext, six: boolean, echoes: boolean, joins: readonly AudioNode[], wet: GainNode | null): SkyVoice {
    const pan = new Spatial(ctx, 1, 0, this.head, this.flat ? 'equalpower' : 'HRTF')
    const input = filterOn(ctx)
    input.type = 'lowpass'
    input.frequency.value = DOME.air.open
    input.Q.value = 0.707
    const level = ctx.createGain()
    level.gain.value = 0
    input.connect(level)
    const high = six ? filterOn(ctx) : null
    if (high) {
      high.type = 'peaking'
      high.frequency.value = DOME.above.hz
      high.Q.value = DOME.above.q
      high.gain.value = 0
      high.connect(pan.node)
    }
    const into = high ?? pan.node
    level.connect(into)
    // Off the pavement: the same again, a few milliseconds late.
    const line = echoes && typeof ctx.createDelay === 'function' ? ctx.createDelay(DOME.groundMost) : null
    const share = line ? ctx.createGain() : null
    if (line && share) {
      share.gain.value = 0
      level.connect(line)
      line.connect(share)
      share.connect(into)
    }
    const out = ctx.createGain()
    pan.out.connect(out)
    return {
      pan, input, cut: new Knob(kRate(input.frequency), 0, 0.01), gain: new Knob(level.gain, 1e-5, 0.01),
      late: line ? new Knob(kRate(line.delayTime), 1e-5, 0, true) : null, ground: share ? new Knob(share.gain, 0.002) : null,
      above: high ? new Knob(kRate(high.gain), 0.05) : null, send: wet ? new Knob(wet.gain, 0.002) : null,
      source: null, rate: null, id: -1, kind: -1, since: 0, fading: false, switchAt: 0,
      out, joins: wet ? [...joins, wet] : joins, plugged: false,
    }
  }

  /** One babble chunk per control pass; when the buffer is complete, the beds start looping it. */
  private renderBabbleStep(ctx: AudioContext, g: Graph, now: number): void {
    if (!g.babbleJob || !g.babbleJob.step()) return
    g.babbleJob = null
    for (let i = 0; i < g.beds.length; i++) {
      const b = g.beds[i]
      const s = ctx.createBufferSource()
      s.buffer = g.babble
      s.loop = true
      s.playbackRate.value = BED_RATES[i % BED_RATES.length]
      s.connect(b.input)
      // The loops open mid-waveform and the bed gains have been following the crowd while silent: start
      // from zero so this pass's glide swells them in instead of switching them on with a click.
      b.gain.jump(0, now)
      s.start(now, (i * MURMUR.seconds) / MURMUR.sources + 0.31 * i)
      b.source = s
    }
  }

  private listen(g: Graph, ctx: AudioContext, x: number, y: number, z: number, yaw: number, pitch: number, now: number, turn?: ArrayLike<number>, drawn = 0): void {
    const b = this.basis
    if (!turn || !headTurn(turn, b)) listenerBasis(yaw, pitch, b)
    if (this.worn) this.aim(b, now, drawn)
    const at = this.listenerAt
    const k = g.listener
    const head = this.head
    if (head) {
      // Head space: the context's one listener (shared with the other players' soundscapes) stays at the identity, set
      // once on this graph's first pass; the head's pose is kept here and every panner is placed relative to it.
      const first = Number.isNaN(at[0])
      if (first) {
        if (k) { for (let i = 0; i < 9; i++) k[i].jump(IDENTITY_LISTENER[i], now) }
        else { ctx.listener.setPosition(0, 0, 0); ctx.listener.setOrientation(0, 0, -1, 0, 1, 0) }
      }
      // A turn of 90° or more in one pass (entering a car): every source jumps to its new side this pass.
      head.cut = !first && !(b[0] * at[3] + b[1] * at[4] + b[2] * at[5] > 0)
      for (let i = 0; i < 6; i++) at[3 + i] = b[i]
      at[0] = x; at[1] = y; at[2] = z
      head.on = true
      return
    }
    if (!k) return
    // A worn head is never kept waiting for a picture that was late a moment ago.
    const lead = PASS.lead
    if (this.worn) PASS.lead = Math.min(lead, WORN.ahead)
    if (Number.isNaN(at[0])) { k[0].jump(x, now); k[1].jump(y, now); k[2].jump(z, now) }
    else { k[0].glide(x, now, 0.03); k[1].glide(y, now, 0.03); k[2].glide(z, now, 0.03) }
    // A glide between orientations 90° or more apart sweeps the forward vector through (or near) zero
    // length, where the panners' azimuth is undefined: camera cuts (entering a car) jump instead.
    const cut = !(b[0] * at[3] + b[1] * at[4] + b[2] * at[5] > 0)
    for (let i = 0; i < 6; i++) {
      if (cut) k[3 + i].jump(b[i], now)
      else k[3 + i].glide(b[i], now, 0.012)
      at[3 + i] = b[i]
    }
    PASS.lead = lead
    at[0] = x; at[1] = y; at[2] = z
  }

  /**
   * Turns a worn head's two directions on by as much as they will have turned by the time they are heard (WORN), at the
   * pace they had over the last frame, `drawn` s long: the page's own word, since the sound's clock moves in bites.
   */
  private aim(b: Float32Array, now: number, drawn: number): void {
    const was = this.faced, gone = now - this.facedAt
    this.facedAt = now
    const on = drawn > 0 && gone < WORN.lapse && b[0] * was[0] + b[1] * was[1] + b[2] * was[2] > 0 ? Math.min(PASS.lead, WORN.ahead) / drawn : 0
    for (let i = 0; i < 6; i++) { const v = b[i]; b[i] = on > 0 ? v + (v - was[i]) * on : v; was[i] = v }
    if (on === 0) return
    // Two directions at right angles again, each of length one.
    const f = 1 / Math.hypot(b[0], b[1], b[2])
    b[0] *= f; b[1] *= f; b[2] *= f
    const lean = b[3] * b[0] + b[4] * b[1] + b[5] * b[2]
    b[3] -= lean * b[0]; b[4] -= lean * b[1]; b[5] -= lean * b[2]
    const u = 1 / Math.hypot(b[3], b[4], b[5])
    b[3] *= u; b[4] *= u; b[5] *= u
  }

  /**
   * Voice `v` takes car `next` (−1 = none) while silent: parameters jump to the new car, then the gains fade in. Its
   * caption starts with the car's motion word as heard from the listener at (lx, lz) moving with (lvx, lvz).
   */
  private attach(v: CarVoice, next: number, cars: readonly CarSample[], now: number, lx: number, lz: number, lvx: number, lvz: number): void {
    v.car = next
    v.fading = false
    for (const k of gainsOf(v)) k.jump(0, now)
    v.word = ''
    v.tyres = false
    v.squeal = false
    if (next < 0 || next >= cars.length) { v.car = -1; return }
    this.plug(v, true)
    const c = cars[next]
    const speed = Math.abs(c.speed)
    const kind = c.kind ?? 0
    const train = powertrainOf(kind)
    v.kind = kind
    v.train = train
    v.wheel = wheelRadiusOf(kind)
    v.pipe = pipeIndex(c)
    v.scale = carTimbre(next)
    v.speed = speed
    v.accel = 0
    v.boost = 0
    v.load = 0.3
    v.cutUntil = -Infinity
    v.blipAt = -Infinity
    v.pull = 0
    v.rolled = speed
    v.door = Number.NaN
    const throttle = pedalOf(c)
    v.gear = gearOf(train, speed, 0, v.wheel, v.scale, throttle)
    // An engine that is off, or only now being started, is taken from the bottom of its run-down, not from its idle.
    const cold = train.fuel !== 'electric' && (c.running === false || starterAt(train, now - (next < this.turnedAt.length ? this.turnedAt[next] : -Infinity), START))
    const rpm = cold ? STARTER.stopRpm : rpmOf(train, speed, v.gear, throttle, v.wheel, v.scale)
    v.rpm = rpm
    // The voice is silent here: its oscillators take the powertrain's waves and its pipe the car's resonances.
    const g = this.graph
    if (g && (v.waves !== train.id || v.cranked)) {
      const w = g.waves[train.id]
      v.oscs[0].setPeriodicWave(w[0])
      if (w[1]) v.oscs[1].setPeriodicWave(w[1])
      v.oscs[2].setPeriodicWave(w[2])
      v.waves = train.id
      v.cranked = false
    }
    this.fitPipe(v, now)
    setParam(v.raspBand.frequency, train.rasp[0], now)
    // Taken where it is: a voice handed from a car in plain view to one behind a block does not sweep down to it.
    const shade = c.player ? 0 : shadeOf(c.shade)
    v.wallCut.jump(Math.min(behindCutoff(shade), airCut(Math.hypot(c.x - lx, c.z - lz))), now)
    v.wallGain.jump(behindLevel(shade), now)
    // The delay lines still hold the last car's sound: the echoes wait until it has run out of them.
    v.echoFrom = now + ECHO.maxDelay
    const fx = Math.sin(c.heading), fz = Math.cos(c.heading)
    emittersOf(kind, pipeOf(v.pipe), EMIT)
    const x = c.x + fx * EMIT.engine[0], z = c.z + fz * EMIT.engine[0]
    v.pan.jump(x, EMIT.engine[1], z, now)
    v.tail.jump(c.x + fx * EMIT.exhaust[0] - fz * EMIT.exhaust[2], EMIT.exhaust[1], c.z + fz * EMIT.exhaust[0] + fx * EMIT.exhaust[2], now)
    const electric = train.fuel === 'electric'
    v.freq.jump(electric ? alertHz(speed) * v.scale : rpm * ENGINE.fundamental * v.scale, now)
    if (!electric) v.pipeFreq.jump(rpm * ENGINE.fundamental * v.scale, now)
    v.engineCut.jump(blockCutoff(train, rpm, 0.3), now)
    v.pipeCut.jump(exhaustCutoff(train, rpm, 0.3, pipeOf(v.pipe).bright), now)
    v.tyreCut.jump(tyreCutoff(speed), now)
    v.x = x; v.z = z
    if (c.player) { v.word = 'own'; return }
    // A car whose engine is off has no line until it is started (its tyres, if it rolls, the next pass captions), and
    // one being started takes its first word from the start itself: the door, then the starter.
    if (cold) return
    const doppler = dopplerFactor(x, z, fx * c.speed, fz * c.speed, lx, lz, lvx, lvz)
    v.word = speed < 0.5 ? 'idle' : doppler >= 1 ? 'approaching' : 'passing'
    v.captionAt = now
    this.emit('engine', 'start', next, x, z, now, { detail: v.word })
    if (tyreLevel(speed) > blockLevel(train, rpm, 0.3, speed) * TRAIN.block + exhaustLevel(train, rpm, 0.3) * pipeOf(v.pipe).gain * TRAIN.pipe) {
      v.tyres = true
      this.emit('tyres', 'start', next, x, z, now)
    }
  }

  /** The pipe a voice's car wears: its two resonances, lifted by the pipe's own ring. Called while the note can take it (silent, or a change of exhaust). */
  private fitPipe(v: CarVoice, now: number): void {
    const ring = pipeOf(v.pipe).ring
    setParam(v.popBand.frequency, TRAIN.popHz * Math.sqrt(pipeOf(v.pipe).bright), now)
    for (let i = 0; i < 2; i++) {
      const f = v.train.formants[i], node = v.formants[i]
      setParam(node.frequency, f[0], now)
      setParam(node.gain, f[1] > 0 ? f[1] + ring : 0, now)
      setParam(node.Q, f[2], now)
    }
  }

  /**
   * Walk tone for one axis: a fresh looping source per walk phase, so the pattern starts on its first note
   * (the loop opens on silence). Each phase fades out on its own envelope, so a phase that starts while the
   * previous one's tail is still fading (a clock jump) neither revives that tail nor cuts it off. Captioned at the
   * intersection (x, z), the north–south tone as source 0 and the east–west one as 1.
   */
  private tone(ctx: AudioContext, t: Tone, want: boolean, outside: number, now: number, x: number, z: number): void {
    t.level.glide(APS.level * outside, now, 0.03)
    const source = t.axis === 'ns' ? 0 : 1
    if (want && !t.on) {
      const envelope = ctx.createGain()
      envelope.connect(t.gain)
      const s = ctx.createBufferSource()
      s.buffer = t.buffer
      s.loop = true
      s.connect(envelope)
      s.start(now + 0.02)
      t.source = s
      t.envelope = envelope
      t.on = true
      t.captionAt = now
      this.emit('walk-signal', 'start', source, x, z, now, { detail: t.axis })
    } else if (!want && t.on) {
      t.on = false
      const s = t.source, envelope = t.envelope
      t.source = null
      t.envelope = null
      if (s && envelope) {
        envelope.gain.setTargetAtTime(0, now, 0.08)
        s.onended = () => { s.disconnect(); envelope.disconnect() }
        stopQuietly(s, now + 0.6)
      }
      this.emit('walk-signal', 'stop', source, x, z, now, { detail: t.axis })
    } else if (t.on && now - t.captionAt >= CAPTION_REFRESH) {
      t.captionAt = now
      this.emit('walk-signal', 'start', source, x, z, now, { detail: t.axis })
    }
  }
}

function stopQuietly(s: AudioScheduledSourceNode, when?: number): void {
  try { s.stop(when) } catch { /* already stopped */ }
}

/** Whether `ctx`'s output has six speakers to be driven as (speakers.ts speakerCount), and the browser everything the graph for them is made of. */
function surrounds(ctx: AudioContext, want: 'auto' | 'stereo'): boolean {
  const out = ctx.destination as Partial<AudioDestinationNode> | undefined
  return !!out && speakerCount(out.maxChannelCount, want) === SPEAKERS.channels
    && typeof ctx.createChannelMerger === 'function' && typeof ctx.createChannelSplitter === 'function' && typeof ctx.createDelay === 'function'
}

/**
 * Sets an output that surrounds() up as six speakers: six channels, read as speakers. False where the output will not
 * take the six channels it says it has: the graph is then the two-channel one, exactly.
 */
function surroundOutput(ctx: AudioContext): boolean {
  const out = ctx.destination
  try {
    // An output that is six channels already (one that renders to a file is, and may not be set at all) is left be.
    if (out.channelCount !== SPEAKERS.channels) out.channelCount = SPEAKERS.channels
    if (out.channelInterpretation !== 'speakers') out.channelInterpretation = 'speakers'
    return out.channelCount === SPEAKERS.channels
  } catch {
    return false
  }
}

/** The meter's scratch (Soundscape.level). */
const METERED = new Float32Array(METER)

/**
 * The city's way to two speakers: `from`, through the leveller (LEVEL), into `to`. A small speaker has its lows taken
 * off before the leveller and its level lifted after it.
 */
function leveller(ctx: AudioContext, city: AudioNode, to: AudioNode, small: boolean): void {
  let from: AudioNode = city
  if (small) {
    const lows = filterOn(ctx)
    lows.type = 'highpass'
    lows.frequency.value = LEVEL.small.cut
    lows.Q.value = 0.707
    from.connect(lows)
    from = lows
  }
  const level = levellerNode(ctx)
  from.connect(level)
  const lift = ctx.createGain()
  lift.gain.value = small ? LEVEL.small.lift : LEVEL.lift
  level.connect(lift)
  lift.connect(to)
}

/**
 * The leveller of six speakers: `city` through one gain into `to`. The node that levels two channels takes no more than
 * two, and one for each pair of speakers would lean every loud sound toward the quieter pair. So one listens to the
 * city folded into two, unheard, and what it takes off is taken off all six at once by the control pass (control()).
 */
function levelledSix(ctx: AudioContext, city: AudioNode, to: AudioNode): Ride {
  const gain = ctx.createGain()
  gain.gain.value = LEVEL.six
  city.connect(gain)
  gain.connect(to)
  const ear = levellerNode(ctx)
  city.connect(ear)
  const unheard = ctx.createGain()
  unheard.gain.value = 0
  ear.connect(unheard)
  unheard.connect(ctx.destination)
  return { gain: new Knob(gain.gain, 0, 0.01), ear }
}

/** The leveller itself, set as LEVEL says. */
function levellerNode(ctx: AudioContext): DynamicsCompressorNode {
  const level = ctx.createDynamicsCompressor()
  level.threshold.value = LEVEL.threshold
  level.knee.value = LEVEL.knee
  level.ratio.value = LEVEL.ratio
  level.attack.value = LEVEL.attack
  level.release.value = LEVEL.release
  return level
}

/**
 * The master's way out to six speakers; returns what joins the output. The master carries six channels whatever joins
 * it (a sound with no place, the chime, is the centre speaker's). The limiter is a two-channel node, so there is one
 * for left and right (`front`, the graph's own), one for the two surrounds, one for the centre and one for the
 * subwoofer, all set alike (`limit`): each adds the same make-up gain and holds its sound back the same few
 * milliseconds, so the six stay in step. Each pair is held down together; a loud sound between a front speaker and a
 * surround leans a little toward the quieter of the two while its limiter works, which is the price of a limiter a
 * pair. The subwoofer's feed is everything the ring plays, as one channel, low-passed twice (SPEAKERS.sub).
 */
function sixWayOut(ctx: AudioContext, master: GainNode, front: DynamicsCompressorNode, limit: () => DynamicsCompressorNode): AudioNode {
  master.channelCount = SPEAKERS.channels
  master.channelCountMode = 'explicit'
  master.channelInterpretation = 'speakers'
  const split = ctx.createChannelSplitter(SPEAKERS.channels)
  master.connect(split)
  const out = ctx.createChannelMerger(SPEAKERS.channels)
  const pair = (limiter: DynamicsCompressorNode, a: number, b: number): void => {
    const two = ctx.createChannelMerger(2)
    split.connect(two, a, 0)
    split.connect(two, b, 1)
    two.connect(limiter)
    const back = ctx.createChannelSplitter(2)
    limiter.connect(back)
    back.connect(out, 0, a)
    back.connect(out, 1, b)
  }
  pair(front, 0, 1)
  pair(limit(), 4, 5)
  const centre = limit()
  split.connect(centre, 2)
  centre.connect(out, 0, 2)
  const low = ctx.createGain()
  low.channelCount = 1
  low.channelCountMode = 'explicit'
  low.channelInterpretation = 'speakers'
  low.gain.value = SPEAKERS.sub.level
  master.connect(low)
  let from: AudioNode = low
  for (let i = 0; i < 2; i++) {
    const under = filterOn(ctx)
    under.type = 'lowpass'
    under.frequency.value = SPEAKERS.sub.cut
    under.Q.value = 0.707
    from.connect(under)
    from = under
  }
  const sub = limit()
  from.connect(sub)
  sub.connect(out, 0, SPEAKERS.low)
  out.connect(ctx.destination)
  return out
}

/**
 * The room's tail on six speakers: what the tails return in two channels goes to the front pair and, a little later and
 * a little lower, to the surround on the same side (SPEAKERS.tail), so the room is all round the listener and no louder
 * than it was on two. Returns the node they come back to.
 */
function allRound(ctx: AudioContext, bus: AudioNode): AudioNode {
  // Two channels whatever a tail gives (one, while it is not one for each ear).
  const two = ctx.createGain()
  two.channelCount = 2
  two.channelCountMode = 'explicit'
  two.channelInterpretation = 'speakers'
  const split = ctx.createChannelSplitter(2)
  two.connect(split)
  const round = ctx.createChannelMerger(SPEAKERS.channels)
  for (let side = 0; side < 2; side++) {
    const front = ctx.createGain()
    front.gain.value = SPEAKERS.tail.front
    split.connect(front, side)
    front.connect(round, 0, side)
    const late = ctx.createDelay(0.1)
    late.delayTime.value = SPEAKERS.tail.delays[side]
    const rear = ctx.createGain()
    rear.gain.value = SPEAKERS.tail.rear
    split.connect(late, side)
    late.connect(rear)
    rear.connect(round, 0, 4 + side)
  }
  round.connect(bus)
  return two
}

/** A reverb send's gain, at nothing (a-rate, so it fades smoothly), into the room. */
function sendInto(ctx: AudioContext, hall: AudioNode): GainNode {
  const g = ctx.createGain()
  g.gain.value = 0
  g.connect(hall)
  return g
}

/** A reverb send: `from` → its gain → the room. */
function sendFor(ctx: AudioContext, from: AudioNode, hall: AudioNode): Knob {
  const g = sendInto(ctx, hall)
  from.connect(g)
  return new Knob(g.gain, 0.002)
}

/**
 * Where everything sent into the room joins, folded into one channel: a room's tail comes from all round, whichever side
 * the sound was on, and what tells one ear's from the other's is the tail (GRADES `channels`), not what is sent into it.
 */
function foldedInto(ctx: AudioContext): GainNode {
  const g = ctx.createGain()
  g.channelCount = 1
  g.channelCountMode = 'explicit'
  return g
}

/** One of the room's two tails (Tail): what is sent into the room, through a gate that starts shut, a convolver without an impulse yet, and back. */
function tailFrom(ctx: AudioContext, hall: AudioNode, back: AudioNode): Tail {
  const gate = ctx.createGain(), convolver = ctx.createConvolver()
  gate.gain.value = 0
  // The rendered impulse has unit energy: the sends alone set the wetness.
  try { convolver.normalize = false } catch { /* read-only in some engines: the tail is then a little louder */ }
  hall.connect(gate)
  gate.connect(convolver)
  convolver.connect(back)
  return { convolver, gate: new Knob(gate.gain, 0), key: '', step: 0, shut: -Infinity, silent: -Infinity }
}

/**
 * What takes too long to be worked out before the first sound, so that it is worked out a little a pass
 * (Soundscape.prepare), once for everybody who plays through the same context (split screen): the noise a room's tail is
 * made of, one for each ear (dome.ts earsParts), what each kind of thing in the sky sounds like (skySound.ts; null: not
 * yet), and what is being worked on now, by whoever's pass it is.
 */
interface Works {
  ears: readonly [Float32Array, Float32Array] | null
  readonly loops: (AudioBuffer | null)[]
  job: Generator<void, void, void> | null
}
const WORKS = new WeakMap<object, Works>()
function worksOf(ctx: AudioContext): Works {
  let w = WORKS.get(ctx)
  if (!w) WORKS.set(ctx, (w = { ears: null, loops: SKY_KINDS.map(() => null), job: null }))
  return w
}

/** Work for prepare(): the noise a room's tail is made of, one for each ear, as long as the longest tail there is. */
function* roomNoise(w: Works, rate: number): Generator<void, void, void> {
  const n = impulseLength(ACOUSTICS.impulse.maxSeconds, rate), left = new Float32Array(n), right = new Float32Array(n)
  yield* earsParts(left, right, rate, REVERB.seed)
  w.ears = [left, right]
}

/** Work for prepare(): what one kind of thing in the sky sounds like (skySound.ts), into its place in `loops`. */
function* skyLoop(w: Works, ctx: AudioContext, kind: number): Generator<void, void, void> {
  const name = SKY_KINDS[kind], buffer = ctx.createBuffer(1, skyLength(name, SYNTH_RATE), SYNTH_RATE)
  yield* skyParts(name, buffer.getChannelData(0), SYNTH_RATE)
  w.loops[kind] = buffer
}

/** A reading of the browser's in seconds, or 0 where it gives none. */
const seconds = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0)

/** Every level of a car voice: what fades to nothing before the voice changes car, and starts from nothing on the next. */
function gainsOf(v: CarVoice): readonly Knob[] {
  const own = [v.engineGain, v.tyreGain, v.pipeNear, v.pipeFar, v.raspGain, v.raspDepth, v.whineGain, v.squealGain, v.popGain, v.airGain]
  return v.echoes ? [...own, v.echoes[0].gain, v.echoes[1].gain] : own
}

/** A car's throttle as the engine feels it, 0..1 (the sign is only the direction; absent or unreadable: closed). */
function pedalOf(c: CarSample): number {
  const t = c.throttle
  return t === undefined || !Number.isFinite(t) ? 0 : Math.min(1, Math.abs(t))
}

/** The exhaust a car's build wears (0, the factory pipe, for none or an unreadable one). */
function pipeIndex(c: CarSample): number {
  const p = c.pipe
  return p === undefined || !Number.isInteger(p) || p < 0 ? 0 : p
}

/** How fast a car slides sideways, m/s (0 where its velocity is not given). */
function slipOf(c: CarSample): number {
  const vx = c.vx, vz = c.vz
  return vx === undefined || vz === undefined || !Number.isFinite(vx + vz) ? 0 : sideSlip(vx, vz, c.heading)
}

/** Sets a parameter of a voice's filter at once (only ever while the voice is silent or the change is the point). */
function setParam(p: AudioParam, v: number, now: number): void {
  if (representable(v)) p.setValueAtTime(v, now)
}

/** The sky with nothing in it, and the ones that get a voice this pass, clearest first (Soundscape.overhead). */
const EMPTY_SKY: readonly SkySample[] = Object.freeze([])
const CHOSEN: (SkySample | null)[] = new Array<SkySample | null>(GRADES[0].sky).fill(null)
const RANKS = new Float64Array(GRADES[0].sky)
/** Where the flight is, from the head (flyOn's scratch). */
const SPOT = { x: 0, y: 0, z: 0 }
const EMIT = { engine: [0, 0, 0] as [number, number, number], exhaust: [0, 0, 0] as [number, number, number] }
const WHINE = { hz: 0, level: 0 }
/** Scratch for a car's mirror image in a facade (acoustics.ts imageOf). */
const IMAGE = { x: 0, z: 0 }
const START: Start = { alive: 1, rpm: 0, load: 0, whirHz: 0, whir: 0 }
const SQUEAL = Object.freeze({ detail: 'squeal' })
/** A crackle's bangs (carSound.ts crackleOf): up to twelve pairs of a time and a strength. */
const BANGS = new Float32Array(24)

/**
 * Disconnects a detached peer's nodes once its fade is inaudible (the stream itself stays the host's; its send, fed by
 * nothing, is inert). Both ends of its place: on two channels they are one node, on six speakers the six channels
 * that join the bus are another than the one its voice joins.
 */
function releasePeer(p: Peer): void {
  try { p.source.disconnect(); p.gain.disconnect(); p.wall.disconnect(); p.pan.out.disconnect() } catch { /* already gone */ }
  if (p.pan.node !== p.pan.out) try { p.pan.node.disconnect() } catch { /* already gone */ }
}
