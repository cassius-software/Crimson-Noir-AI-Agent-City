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
 * is said from (acoustics.ts: the street canyon's reverberation through one convolver with per-group sends, the
 * through-the-wall coupling of a voice in another street). A peer's voice (a MediaStream the host hands in; no
 * connection is opened here) is placed in the same space. One sound is head-locked: the chime, a short arpeggio or
 * chord that confirms a successful check (02_Define_The_Rules/progression.ts), or two falling notes when a headset's
 * step out of a moving car is refused, joined straight to the master so the volume and the limiter apply but the
 * street's panners, the cabin and the room do not. A car's nitrous burning (car.ts NITROUS; BURN below) is a voice of
 * its own at that car's exhaust: a jet, a fluttering roar and a rising whine through one HRTF panner with its own send
 * to the street's room, dulled by the buildings between as that car's engine is, the valve's opening and its shutting
 * as two rendered shots, and, for the car the listener drives, the line's hiss in the cabin beside them. Every sound's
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
import { eavesdrop, imageOf, impulseLength, renderImpulse, roomKey, sabineRt60, transmissionLoss, type Room } from './acoustics.ts'
import { CAPTIONS, type CaptionEvent, type SoundKind, type SoundPhase } from './captions.ts'
import {
  DOOR, POWERTRAINS, STARTER, VENT, airBrakesOn, alertHz, blowOffOf, boostToward, crackleOf, doorLength, emittersOf, engineCutoff as blockCutoff, engineLevel as blockLevel,
  engineWave as blockWave, exhaustCutoff, exhaustLevel, exhaustWave, gearOf, loadOf, loudnessOf, pipeOf, powertrainOf, raspLevel, revsToward, rpmOf, sideSlip,
  renderDoor, squealHz, squealLevel, starterAt, starterWave, wheelRadiusOf, whineOf, whineWave,
  type Powertrain, type PowertrainId, type Start, type Vent,
} from './carSound.ts'
import { OUTPUT_HINT, SPEAKERS, ringGains, speakerCount, type OutputKind } from './speakers.ts'
import { BEEP, beepSamples, type CityFacts } from './soundCheck.ts'

export interface AudioFrame {
  dt: number
  listener: { x: number; y: number; z: number; yaw: number; pitch: number } // camera; forward = (-sin yaw·cos pitch, sin pitch, -cos yaw·cos pitch)
  /**
   * The fleet: forward = (sin h, 0, cos h). The rest is what a car sounds like, each optional (absent: a sedan with a
   * factory pipe, its load read from how it gathers speed): its kind (car.ts VEHICLE_KINDS index), its throttle
   * (−1..1, the sign is the direction), its velocity over the ground (a tyre squeals by how fast it slides sideways),
   * its handbrake, the exhaust its build wears (carBuild.ts `exhaust`), and whether its engine runs (false: a parked
   * car with nobody at its wheel, which is silent; the pass it turns true the door shuts and the engine is started).
   * `shade` is how far behind the buildings it is from this listener, 0 in the open to 1 deep behind a block
   * (acoustics.ts shadowOf; absent: in the open). `bounce` says which of the facades of the listener's street give
   * its sound a clear bounce to the listener, as bits (acoustics.ts bounces; absent: both, wherever the room has them).
   * `burn`: the car's nitrous tank while it burns, 1 (full) down to 0 (car.ts NITROUS); absent or negative while
   * nothing burns.
   */
  cars: readonly { x: number; z: number; heading: number; speed: number; player: boolean; kind?: number; throttle?: number; vx?: number; vz?: number; handbrake?: boolean; pipe?: number; running?: boolean; shade?: number; bounce?: number; burn?: number }[]
  crowd: { near: number; waiting: number; crossing: number }   // agents drawn near the camera, waiting, crossing
  daylight: number                                              // 0 night … 1 day
  walk: { ew: boolean; ns: boolean }                            // walk signal active per axis
  intersection: { x: number; z: number }                        // nearest intersection centre to the listener
  interior: boolean                                             // listener is inside the car being driven
  /** The room the listener stands in (acoustics.ts roomAt); absent: dry, no reverberation. */
  room?: Room
  /** Where the person speaking stands (NaN: nobody), the walls between (wallsBetween), and their room. */
  speaker?: { x: number; z: number; walls?: number; room?: Room }
  /** Where each attached peer voice (attachPeer) stands, the walls between, and their room; unknown ids are ignored. */
  peers?: readonly { id: number; x: number; z: number; walls?: number; room?: Room }[]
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
  /** Nitrous burn voices, 1..BURN.slots (default BURN.slots). */
  burns?: number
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
  level: 0.16,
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
  ownEngine: 1.25,
  ownTyres: 0.6,
  /** The driver's own exhaust, behind them. */
  ownExhaust: 1.15,
  /** Own engine sits this far ahead of the listener, m. */
  engineBay: 1.8,
  /** Own engine sits this far under the listener's ears, m (with engineBay: where the seat is from the car's voices). */
  drop: 0.5,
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
 * A nitrous burn (car.ts NITROUS), heard where it happens: at the burning car's exhaust, behind its bumper, through an
 * HRTF panner of its own, so a car burning past is heard to come, pass and go, Doppler and all, and the driver's own
 * burn roars from behind their seat. Three layers run for as long as the tank burns: the jet (band-passed noise whose
 * centre climbs as the tank empties and the engine winds up), the roar under it (low noise that flutters like a flame
 * in a pipe) and a thin whine rising over the whole tank, which is what tells the ear how much is left. Two shots
 * mark its ends: the valve opening (a solenoid's click and a burst of gas) and shutting (a breath out, then two pops
 * in the pipe). Outside the car all of it is on the panner, with a send to the street's room, so buildings throw it
 * back. For the car the listener drives the exhaust is behind them and outside, so it comes through the cabin's
 * low-pass like everything else out there; what is in the cabin with them, the line's hiss and the valve's click and
 * burst, is heard past that filter, head-locked like the chime. Levels sit under the limiter with the engine at full
 * load: the burn is the loudest thing the car does, not louder than the mix can carry.
 */
export const BURN = {
  /** Burn voices per soundscape (SoundscapeOptions.burns): the driven car's, and another burning car's near the listener. */
  slots: 2,
  /** A burning car further than this is not voiced, m; a voiced one is let go beyond maxDistance · VOICE.release. */
  maxDistance: 150,
  /** The exhaust: metres behind the car's origin, and its height, m. */
  tail: 2.4,
  height: 0.35,
  /** Inside the driven car the exhaust is this far behind the listener and this far below their ears, m. */
  behind: 2.6,
  below: 0.8,
  /** The panners' inverse distance model: a burn carries further than an engine. */
  refDistance: 5,
  rolloff: 1.1,
  /** Time constants of the layers' fade in and out, s. */
  attack: 0.03,
  release: 0.12,
  /** The jet: band-passed noise, its centre `low` Hz on a full tank and `high` on an empty one. */
  jet: { low: 820, high: 2200, q: 0.8, level: 0.3 },
  /**
   * The roar: noise between `floor` and `cutoff` Hz (a small speaker has nothing under the floor, and rumble there
   * only costs the mix its headroom) that flutters `flutter` times a second by `depth` of its level, in a loop of
   * `seconds`.
   */
  roar: { floor: 90, cutoff: 300, level: 0.4, flutter: 27, depth: 0.32, seconds: 2 },
  /** The whine: a sawtooth through a band-pass at its own pitch, `low` Hz on a full tank and `high` on an empty one. */
  whine: { low: 340, high: 1080, q: 3, level: 0.035 },
  /** A burning car's engine, times its level: the tank is the engine's too. */
  engine: 1.2,
  /** The valve opening: a click at `click` Hz, then gas that falls away in `fall` s; `seconds` in all. */
  open: { seconds: 0.42, click: 2100, fall: 0.07 },
  /** The valve shutting: a breath out that falls away in `fall` s, then pops in the pipe as [start s, Hz]; `seconds` in all. */
  close: { seconds: 0.62, fall: 0.06, pops: [[0.11, 96], [0.25, 78]] as readonly (readonly [number, number])[] },
  /** The two shots' level on the panner. */
  shot: 0.8,
  /**
   * In the cabin of the driven car: the line's hiss above `highpass` Hz and its level, the opening shot's level there,
   * and the whine's level times `whine` (it comes through the firewall with the engine, where the street's is lost to
   * the cabin's low-pass).
   */
  inside: { highpass: 3600, level: 0.03, shot: 0.35, whine: 3 },
  /** The driven car's burn in the street's room (its reverb send, with a room): the exhaust is outside the cabin. */
  ownSend: 0.5,
} as const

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
 * The room's reverberation (acoustics.ts): one convolver fed by a send per sound group, its impulse swapped when the
 * listener's room bucket changes, the sends held at nothing while the swap waits so it cannot click.
 */
export const REVERB = {
  /** Seconds the sends are held silent before a new impulse is set. */
  swap: 0.15,
  /** Glide of a send towards its wetness, s. */
  glide: 0.1,
  /** Impulses kept rendered, by room key; the cache is emptied when it is full. */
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
 * The way out, between the master and the limiter. A street is tens of decibels quieter than a cabin with its engine
 * running, and a loudspeaker has no such range to give: before this stage the city on foot reached the output about
 * 54 dB under full level, which no phone plays and few rooms let through. The leveller is a compressor with a low
 * threshold and a gentle ratio that listens slowly: it leaves the loud passages near where they were and brings the
 * quiet ones up (the node adds its own make-up gain), as an ear settles into a quiet street. A small speaker (a
 * phone's or a tablet's, SoundscapeOptions.small) plays next to nothing under a few hundred hertz, so there the lows
 * are taken off before the leveller, which would otherwise hold everything down for a rumble nobody hears, and the
 * result is lifted. Six speakers have no leveller (the node takes two channels): their master is trimmed up instead.
 */
export const LEVEL = {
  threshold: -50,
  knee: 12,
  ratio: 4,
  attack: 0.05,
  release: 0.8,
  small: { cut: 110, lift: 2 },
  six: 2.5,
} as const

/** The meter at the graph's exit (Soundscape.level): how many samples one reading takes in. */
export const METER = 2048

/** Sample rate of the pre-rendered buffers (≥ 22.05 kHz for older WebKit; everything synthesized sits below 7 kHz). */
export const SYNTH_RATE = 24000
const SPEED_OF_SOUND = 343
/** update() runs its control pass at most this often (60 Hz displays run it every frame). */
const CONTROL_INTERVAL = 1 / 75
/** Make-up gain after the volume taper; the limiter catches the rare pile-up. */
const MASTER_TRIM = 2
const MAX_VOICES = 16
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

/** A tank reading held to 0..1; anything that is not a number is an empty tank. */
const tankOf = (tank: number | undefined): number => (tank !== undefined && tank >= 0 ? Math.min(1, tank) : 0)

/** True while `c`'s nitrous burns (AudioFrame.cars `burn`: a tank reading of 0 or more). */
export function burning(c: CarSample): boolean {
  return c.burn !== undefined && c.burn >= 0
}

/** The jet's centre, Hz: BURN.jet.low on a full tank, climbing to BURN.jet.high as it empties (fastest at the start, as pressure falls). */
export function burnJetHz(tank: number | undefined): number {
  return BURN.jet.low + (BURN.jet.high - BURN.jet.low) * Math.pow(1 - tankOf(tank), 0.7)
}

/** The whine's pitch, Hz: BURN.whine.low on a full tank, rising evenly on a musical scale (a constant ratio per second) to BURN.whine.high. */
export function burnWhineHz(tank: number | undefined): number {
  return BURN.whine.low * Math.pow(BURN.whine.high / BURN.whine.low, 1 - tankOf(tank))
}

/**
 * Which burning car each burn voice sounds, into `slots` (a car index, or −1: idle), from the slots as the last pass
 * left them. A voice stays on its car for as long as that car burns within BURN.maxDistance · VOICE.release of the
 * listener, so a burn is never cut by a nearer one; a free voice then takes the driven car's burn first, and after it
 * the nearest burning car within BURN.maxDistance that no voice has. A car whose place is not a number is never voiced.
 */
export function assignBurns(cars: readonly CarSample[], lx: number, lz: number, slots: Int32Array): void {
  const far = BURN.maxDistance * VOICE.release
  const reach = (c: CarSample, max: number): boolean => burning(c) && (c.player || Math.hypot(c.x - lx, c.z - lz) <= max)
  for (let j = 0; j < slots.length; j++) {
    const i = slots[j]
    if (i < 0) continue
    // A slot naming a car that is gone, no longer burning, too far, or held by an earlier slot already is free again.
    let twice = false
    for (let k = 0; k < j; k++) if (slots[k] === i) twice = true
    if (i >= cars.length || twice || !reach(cars[i], far)) slots[j] = -1
  }
  for (let j = 0; j < slots.length; j++) {
    if (slots[j] >= 0) continue
    let best = -1, bestD = Infinity
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i]
      if (!reach(c, BURN.maxDistance)) continue
      let held = false
      for (let k = 0; k < slots.length; k++) if (slots[k] === i) held = true
      if (held) continue
      const d = c.player ? -1 : Math.hypot(c.x - lx, c.z - lz)
      if (d < bestD) { bestD = d; best = i }
    }
    if (best < 0) break
    slots[j] = best
  }
}

/** Samples in the roar's loop. */
export function burnRoarLength(sampleRate: number): number {
  return Math.round(BURN.roar.seconds * sampleRate)
}

/**
 * The roar's loop: white noise through two one-pole low-passes at BURN.roar.cutoff (12 dB an octave above it) and a
 * one-pole high-pass at BURN.roar.floor, its level fluttering BURN.roar.flutter times a second by BURN.roar.depth, the flutter's own pace wandering a little so
 * it never reads as a tone. The flutter runs a whole number of beats over the loop and the last 20 ms are the lead-in
 * of the first, so `out` loops without a click. Peak 0.9. Deterministic for a seed.
 */
export function renderBurnRoar(out: Float32Array, sampleRate: number, seed: number): void {
  const rng = createRng(seed)
  const n = out.length
  if (n === 0) return
  const lead = Math.min(n, Math.round(0.02 * sampleRate))
  const a = 1 - Math.exp((-2 * Math.PI * BURN.roar.cutoff) / sampleRate)
  const under = 1 - Math.exp((-2 * Math.PI * BURN.roar.floor) / sampleRate)
  const beats = Math.max(1, Math.round((BURN.roar.flutter * n) / sampleRate))
  const head = new Float32Array(lead)
  let y1 = 0, y2 = 0, rumble = 0
  // n + lead samples of one stream: the last `lead` of them, which follow sample n − 1, are folded into the first.
  for (let i = 0; i < n + lead; i++) {
    y1 += a * (rng() * 2 - 1 - y1)
    y2 += a * (y1 - y2)
    rumble += under * (y2 - rumble)
    const u = (i % n) / n
    const flutter = 1 - BURN.roar.depth * (0.5 + 0.5 * Math.sin(2 * Math.PI * (beats * u + 0.35 * Math.sin(2 * Math.PI * 3 * u))))
    const v = (y2 - rumble) * flutter
    if (i < n) out[i] = v
    else head[i - n] = v
  }
  for (let k = 0; k < lead; k++) {
    const w = k / lead
    out[k] = out[k] * w + head[k] * (1 - w)
  }
  let peak = 0
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(out[i]))
  if (peak > 0) for (let i = 0; i < n; i++) out[i] *= 0.9 / peak
}

/** Samples in the valve's opening shot. */
export function burnOpenLength(sampleRate: number): number {
  return Math.round(BURN.open.seconds * sampleRate)
}

/**
 * The valve opening: a solenoid's click (a few milliseconds of a damped tone at BURN.open.click Hz), then the gas, noise
 * with its lows taken out, that bursts in 3 ms and falls away in BURN.open.fall s over a thinner tail. Starts and ends
 * on nothing (the last 15 ms fade), peak 0.9. Deterministic.
 */
export function renderBurnOpen(sampleRate: number, out: Float32Array): void {
  const rng = createRng(0xb0771e)
  const n = out.length
  const a = 1 - Math.exp((-2 * Math.PI * 2400) / sampleRate)
  const fade = Math.max(1, Math.round(0.015 * sampleRate))
  let low = 0, peak = 0
  for (let i = 0; i < n; i++) {
    const t = i / sampleRate
    const white = rng() * 2 - 1
    low += a * (white - low)
    const gas = (white - low) * (1 - Math.exp(-t / 0.003)) * (Math.exp(-t / BURN.open.fall) + 0.22 * Math.exp(-t / 0.16))
    const click = 0.8 * Math.sin(2 * Math.PI * BURN.open.click * t) * Math.exp(-t / 0.004)
    const end = i >= n - fade ? (n - 1 - i) / fade : 1
    out[i] = (click + gas) * end
    peak = Math.max(peak, Math.abs(out[i]))
  }
  if (peak > 0) for (let i = 0; i < n; i++) out[i] *= 0.9 / peak
}

/** Samples in the valve's shutting shot. */
export function burnCloseLength(sampleRate: number): number {
  return Math.round(BURN.close.seconds * sampleRate)
}

/**
 * The valve shutting: a breath out (noise through a low-pass that closes from 6 kHz to 500 Hz as it falls away in
 * BURN.close.fall s), then the pops of BURN.close.pops in the pipe, each a low damped thump, a shorter one two and a
 * half times higher (what a small speaker carries of it) and a few milliseconds of crackle. Starts and ends on nothing, peak 0.9. Deterministic.
 */
export function renderBurnClose(sampleRate: number, out: Float32Array): void {
  const rng = createRng(0xc105ed)
  const n = out.length
  const fade = Math.max(1, Math.round(0.015 * sampleRate))
  let low = 0, peak = 0
  for (let i = 0; i < n; i++) {
    const t = i / sampleRate
    const white = rng() * 2 - 1
    const cutoff = 500 + 5500 * Math.exp(-t / 0.08)
    low += (1 - Math.exp((-2 * Math.PI * cutoff) / sampleRate)) * (white - low)
    let v = 0.8 * low * (1 - Math.exp(-t / 0.002)) * Math.exp(-t / BURN.close.fall)
    for (const [start, hz] of BURN.close.pops) {
      const d = t - start
      if (d < 0) continue
      v += Math.sin(2 * Math.PI * hz * d) * Math.exp(-d / 0.035) + 0.5 * Math.sin(2 * Math.PI * 2.5 * hz * d) * Math.exp(-d / 0.02) + 0.45 * white * Math.exp(-d / 0.005)
    }
    const end = i >= n - fade ? (n - 1 - i) / fade : 1
    out[i] = v * end
    peak = Math.max(peak, Math.abs(out[i]))
  }
  if (peak > 0) for (let i = 0; i < n; i++) out[i] *= 0.9 / peak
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

/** A dead-banded AudioParam: skips automation events that would not be heard, never schedules unrepresentable values. */
class Knob {
  readonly param: AudioParam
  private last = Number.NaN
  private readonly eps: number
  private readonly rel: number

  constructor(param: AudioParam, eps: number, rel = 0) {
    this.param = param
    this.eps = eps
    this.rel = rel
  }

  glide(v: number, now: number, tau: number): void {
    if (!representable(v) || Math.abs(v - this.last) <= this.eps + this.rel * Math.abs(v)) return
    this.last = v
    this.param.setTargetAtTime(v, now, tau)
  }

  jump(v: number, now: number): void {
    if (!representable(v)) return
    this.last = v
    this.param.cancelScheduledValues(now)
    this.param.setValueAtTime(v, now)
  }

  /** As jump(), but in a few `tau` instead of in no time: whatever was scheduled is called off, and the value goes over. */
  snap(v: number, now: number, tau: number): void {
    if (!representable(v)) return
    this.last = v
    this.param.cancelScheduledValues(now)
    this.param.setTargetAtTime(v, now, tau)
  }

  /** A burst: at `when` the value steps to `v`, then dies away with `tau`. The next glide or jump is always sent. */
  strike(v: number, when: number, tau: number): void {
    if (!representable(v)) return
    this.last = Number.NaN
    this.param.setValueAtTime(v, when)
    this.param.setTargetAtTime(0, when + 0.002, tau)
  }

  /** Calls off every burst still to come and lets what sounds die away with `tau`. */
  hush(now: number, tau: number): void {
    this.last = 0
    this.param.cancelScheduledValues(now)
    this.param.setTargetAtTime(0, now, tau)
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
  readonly hrtf: boolean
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
    this.px = params ? new Knob(kRate(p.positionX), 0.01) : null
    this.py = params ? new Knob(kRate(p.positionY), 0.01) : null
    this.pz = params ? new Knob(kRate(p.positionZ), 0.01) : null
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

/**
 * One nitrous burn voice (BURN): its panner at the burning car's exhaust, the three layers' knobs, the gain its two
 * shots play through, the sources that run for the graph's life (silent while it is idle) and the shots still
 * sounding.
 */
interface BurnVoice {
  pan: Spatial
  jetCut: Knob
  jetGain: Knob
  roarGain: Knob
  whineFreq: Knob
  whineCut: Knob
  whineGain: Knob
  /** What stands between the burning car and the ear (BEHIND): the low-pass and the level after the panner. */
  wallCut: Knob
  wallGain: Knob
  shot: GainNode
  sources: AudioScheduledSourceNode[]
  shots: AudioBufferSourceNode[]
  /** Car index burning on this voice (−1: idle); the pool's assignment is in Soundscape.burnSlots. */
  car: number
  /** Lit: the opening shot has been played and the layers are up. */
  lit: boolean
  /** The burn is the driven car's, heard from its cabin. */
  own: boolean
  /** When the shutting shot it last played is over, and the car it played for: the voice takes no other car before. */
  coolUntil: number
  last: number
  send: Knob | null
  x: number
  z: number
  captionAt: number
}

interface Bed {
  pan: Spatial
  input: GainNode
  gain: Knob
  /** Started once the babble buffer has finished rendering. */
  source: AudioBufferSourceNode | null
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

/** The room's reverberation: the convolver, the impulse it holds (by room key) and the one waiting to replace it. */
interface Reverb {
  convolver: ConvolverNode
  /** The room key of the impulse set; '' until the first room. */
  key: string
  pendingKey: string | null
  swapAt: number
  /** The convolver would not take an impulse: the room is given up (every send stays at nothing), the city is not. */
  refused: boolean
  cache: Map<string, AudioBuffer>
  /** The group sends (the car voices, the speech voice and the peers carry their own). */
  beds: Knob
  tones: Knob
  cues: Knob
}

interface Graph {
  master: Knob
  cabin: Knob
  /** The shared bus every panner joins (the cabin low-pass); peers attach to it later. */
  bus: AudioNode
  limiter: DynamicsCompressorNode
  /** What leaves for the output: the limiter, or a surround output's six channels (`six`) with a limiter a pair. */
  exit: AudioNode
  six: boolean
  /** The master's make-up gain: MASTER_TRIM, and LEVEL.six times it on six speakers, which have no leveller. */
  trim: number
  /** The meter at the exit (level()), where the browser has an AnalyserNode. */
  meter: AnalyserNode | null
  /** The master's node itself: the sound check's beep joins it as the chime does (beep()). */
  mix: GainNode
  air: Air[]
  voices: CarVoice[]
  /** Each powertrain's three waves (engine, exhaust, whine); a motor has no exhaust (null: the oscillator keeps its last, at no level). */
  waves: Readonly<Record<PowertrainId, readonly [PeriodicWave, PeriodicWave | null, PeriodicWave]>>
  /** A starter motor's wave, lent to a voice's whine oscillator while its engine is turned over. */
  starter: PeriodicWave
  /** A door shut (carSound.ts renderDoor), played by a fresh source each time. */
  door: AudioBuffer
  /** The nitrous burn voices, their two shots, and what the driver hears of their own burn in the cabin (BURN.inside). */
  burns: BurnVoice[]
  burnOpen: AudioBuffer
  burnClose: AudioBuffer
  inside: { hiss: Knob; shot: GainNode; source: AudioScheduledSourceNode; shots: AudioBufferSourceNode[] }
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
   * space for as long as its graph stands (build()), since its speakers stand round the head, not round the city.
   */
  private head: HeadFrame | null
  private readonly spaceHead: HeadFrame | null
  /** Six speakers where the output has them ('auto'), or the two-channel graph whatever it has (setSpeakers). */
  private want: 'auto' | 'stereo' = 'auto'
  /** The kind of output asked of the browser when the context is made (setOutputKind; speakers.ts outputKind). */
  private kind: OutputKind = 'quick'
  /** The shared context this soundscape holds (SoundscapeOptions.context), released at teardown; null: a context of its own. */
  private readonly share: AudioContextShare | null
  private held = false
  private readonly voiceCount: number
  private readonly bedCount: number
  private readonly burnCount: number
  /** Per burn voice: the burning car it sounds, or −1 (assignBurns). */
  private readonly burnSlots: Int32Array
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
  private murmurOn = false
  private murmurBusy = false
  private murmurAt = -Infinity
  private readonly onVisibility = (): void => {
    const ctx = this.ctx
    if (!ctx || ctx.state === 'closed') return
    if (document.hidden) void ctx.suspend().catch(noop)
    else if (this.enabled) void ctx.resume().catch(noop)
  }

  constructor(opts: SoundscapeOptions = {}) {
    this.supported = typeof AudioContext === 'function' && typeof PannerNode === 'function'
    this.share = opts.context ?? null
    this.voiceCount = poolSize(opts.voices, VOICE.count, MAX_VOICES)
    this.bedCount = poolSize(opts.beds, MURMUR.sources, MURMUR.sources)
    this.burnCount = poolSize(opts.burns, BURN.slots, BURN.slots)
    this.burnSlots = new Int32Array(this.burnCount).fill(-1)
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
    const hidden = typeof document !== 'undefined' && document.hidden
    if (this.enabled && !hidden && this.ctx.state !== 'running') void this.ctx.resume().catch(noop)
  }

  update(f: AudioFrame): void {
    const ctx = this.ctx, g = this.graph
    if (!ctx || !g || !this.enabled || ctx.state !== 'running') return
    this.pending += f.dt > 0 ? f.dt : 0
    if (this.pending < CONTROL_INTERVAL) return
    const dt = Math.min(this.pending, 0.1)
    this.pending = 0
    // Sound is never worth the frame: an audio stack that throws is switched off for good instead.
    try { this.control(f, ctx, g, dt) } catch (e) { this.fail(e) }
  }

  /** One control pass: listener, room, car voices, murmur beds, walk tones, speech and peers; their captions. */
  private control(f: AudioFrame, ctx: AudioContext, g: Graph, dt: number): void {
    const L = f.listener
    if (!Number.isFinite(L.x + L.y + L.z + L.yaw + L.pitch)) return
    const now = ctx.currentTime
    this.lastTime = now
    if (g.babbleJob) this.renderBabbleStep(ctx, g, now)
    this.listen(g, ctx, L.x, L.y, L.z, L.yaw, L.pitch, now)
    this.room = f.room
    // The room's tail: set at once for the first room, swapped behind silent sends after that. Without a room every
    // send stays at nothing (dry): a region has no page-side geometry to find rooms in.
    const rv = g.reverb
    if (rv) this.reverberate(rv, ctx, f.room, now)
    const wet = rv && !rv.refused && rv.key !== '' && rv.pendingKey === null ? 1 : 0

    const cars = f.cars
    let lvx = 0, lvz = 0, player = -1
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i]
      if (c.player && Number.isFinite(c.speed + c.heading)) { player = i; lvx = Math.sin(c.heading) * c.speed; lvz = Math.cos(c.heading) * c.speed; break }
    }
    const interior = f.interior && player >= 0
    g.cabin.glide(interior ? CABIN.cutoff : CABIN.open, now, 0.12)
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
    assignVoices(cars, L.x, L.z, dt, this.slots, this.age, this.spent)
    for (let j = 0; j < g.voices.length; j++) {
      const v = g.voices[j]
      const next = this.slots[j]
      if (v.car !== next) {
        if (v.car < 0) this.attach(v, next, cars, now, L.x, L.z, lvx, lvz)
        else if (!v.fading) {
          v.fading = true
          v.switchAt = now + VOICE.fade * 6
          for (const k of gainsOf(v)) k.glide(0, now, VOICE.fade)
          // A crackle's later bangs, or a door's thud, are still to come: they belong to the car the voice is leaving.
          v.popGain.hush(now, VOICE.fade)
          v.airGain.hush(now, VOICE.fade)
          this.silenceVoice(v, now)
        } else if (now >= v.switchAt) this.attach(v, next, cars, now, L.x, L.z, lvx, lvz)
      } else if (v.fading) v.fading = false
      if (v.car < 0 || v.fading || v.car >= cars.length) { v.send?.glide(0, now, REVERB.glide); continue }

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
      // A car burning its nitrous is at full load whatever its pedal and its speed are doing, and louder for it
      // (BURN.engine); an upshift still cuts it for a moment.
      const lit = burning(c)
      let load = lit ? 1 : loadOf(throttle, v.accel)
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
      const fed = lit ? BURN.engine : 1
      const engine = blockLevel(train, rpm, load, speed) * TRAIN.block * alive * fed, exhaust = exhaustLevel(train, rpm, load) * pipe.gain * TRAIN.pipe * alive * fed, tyres = tyreLevel(speed)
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
      // Behind the buildings it is duller and quieter, and more of what is heard is the street's echo of it.
      const shade = c.player ? 0 : shadeOf(c.shade)
      v.wallCut.glide(behindCutoff(shade), now, BEHIND.glide)
      v.wallGain.glide(behindLevel(shade), now, BEHIND.glide)
      v.send?.glide(own ? 0 : wet * eavesdrop(Math.hypot(x - L.x, z - L.z), 0).reverbSend * (1 + BEHIND.wetter * shade), now, REVERB.glide)
      this.captionVoice(v, own, !ended, starting ? (START.alive > 0 ? 'starting' : 'door') : '', speed, doppler, shift, tyres > engine + exhaust, squeal >= TRAIN.squealHeard, now)
    }

    this.burn(cars, ctx, g, L, now, interior, player, lvx, lvz, outside, wet)

    const level = murmurLevel(f.crowd.near, f.crowd.waiting, f.crowd.crossing, f.daylight)
    this.murmur = level * MURMUR.level * outside
    murmurLayout(L.x, L.z, this.layout)
    for (let i = 0; i < g.beds.length; i++) {
      const b = g.beds[i]
      b.pan.place(this.layout[i * 2], MURMUR.height, this.layout[i * 2 + 1], now, 0.3)
      b.gain.glide(this.murmur * murmurSwell(now, i), now, 0.4)
    }
    rv?.beds.glide(wet * eavesdrop(MURMUR.spread, 0).reverbSend, now, REVERB.glide)
    this.captionMurmur(g.babbleJob ? 0 : level * outside, now)

    // The city's air, east and west of the head at its own height: lower at night, and in a cabin with the rest.
    const airNow = airLevel(f.daylight) * AIR.level * outside
    for (let i = 0; i < g.air.length; i++) {
      const a = g.air[i]
      a.pan.place(L.x + (i % 2 === 0 ? AIR.distance : -AIR.distance), L.y, L.z, now, 0.3)
      a.gain.glide(airNow, now, AIR.glide)
    }

    if (Number.isFinite(f.intersection.x + f.intersection.z)) {
      g.tonePan.place(f.intersection.x, APS.height, f.intersection.z, now, 0.05)
      rv?.tones.glide(wet * eavesdrop(Math.hypot(f.intersection.x - L.x, f.intersection.z - L.z), 0).reverbSend, now, REVERB.glide)
    }
    this.tone(ctx, g.tones.ew, f.walk.ew, outside, now, f.intersection.x, f.intersection.z)
    this.tone(ctx, g.tones.ns, f.walk.ns, outside, now, f.intersection.x, f.intersection.z)
    if (rv) {
      let nearest = Number.NaN
      for (const c of g.cues) if (c.source && c.until > now) { const d = Math.hypot(c.x - L.x, c.z - L.z); if (!(d >= nearest)) nearest = d }
      if (Number.isFinite(nearest)) rv.cues.glide(wet * eavesdrop(nearest, 0).reverbSend, now, REVERB.glide)
    }
    // The voice stays at the speaker's head as they walk (where they were last seen, if a reading is missing), muffled
    // by the walls between them and the listener, fainter still from another room, wetter with distance.
    const sp = f.speaker
    const s = g.speech
    if (s.source && sp && Number.isFinite(sp.x + sp.z)) {
      s.pan.place(sp.x, SPEECH.height, sp.z, now, SPEECH.follow)
      const walls = sp.walls ?? 0
      const m = eavesdrop(Math.hypot(sp.x - L.x, sp.z - L.z), walls, f.room, sp.room)
      s.cut.glide(m.cutoff, now, OCCLUSION.glide)
      s.level.glide(SPEECH.level * m.gain, now, OCCLUSION.glide)
      s.send?.glide(wet * m.reverbSend, now, REVERB.glide)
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
      peer.send?.glide(peer.live ? wet * eavesdrop(Math.hypot(peer.x - L.x, peer.z - L.z), 0).reverbSend : 0, now, REVERB.glide)
    }
    for (let i = g.fading.length - 1; i >= 0; i--) {
      if (now >= g.fading[i].detachAt) { releasePeer(g.fading[i]); g.fading.splice(i, 1) }
    }
  }

  /**
   * The nitrous burn voices (BURN) for one control pass: each follows the burning car assignBurns gives it. A voice
   * taking a car jumps to its exhaust, plays the valve's opening and brings its three layers up; while the car burns it
   * stays at the exhaust (behind the listener's seat for the car they drive), its jet and whine climbing as the tank
   * empties, Doppler-shifted for a car passing; when the car stops burning (or goes out of reach) the layers fall away
   * and the valve's shutting plays where the exhaust was, and the voice takes no other car until that shot is over.
   * The cabin's own hiss runs while the driven car burns.
   */
  private burn(cars: readonly CarSample[], ctx: AudioContext, g: Graph, L: AudioFrame['listener'], now: number, interior: boolean, player: number, lvx: number, lvz: number, outside: number, wet: number): void {
    assignBurns(cars, L.x, L.z, this.burnSlots)
    let ownLit = false
    for (let j = 0; j < g.burns.length; j++) {
      const b = g.burns[j]
      let next = this.burnSlots[j]
      if (b.car !== next) {
        if (b.car >= 0) this.quench(ctx, g, b, now)
        // Still sounding another car's shutting valve where that car was: this one waits (assignBurns offers it again
        // every pass). The same car lighting again has the same exhaust, and waits for nothing.
        if (next >= 0 && next !== b.last && now < b.coolUntil) { this.burnSlots[j] = -1; next = -1 }
        b.car = next
        b.lit = false
      }
      if (b.car < 0) { b.send?.glide(0, now, REVERB.glide); continue }
      const c = cars[b.car]
      if (!Number.isFinite(c.x + c.z + c.heading + c.speed)) continue
      const own = interior && b.car === player
      const fx = Math.sin(c.heading), fz = Math.cos(c.heading)
      let x: number, y: number, z: number, doppler = 1
      if (own) { x = L.x - fx * BURN.behind; y = L.y - BURN.below; z = L.z - fz * BURN.behind }
      else {
        x = c.x - fx * BURN.tail; y = BURN.height; z = c.z - fz * BURN.tail
        doppler = dopplerFactor(x, z, fx * c.speed, fz * c.speed, L.x, L.z, lvx, lvz)
      }
      b.own = own
      b.x = x; b.z = z
      // Behind the buildings another car's burn is duller and quieter, and more of what is heard of it is the street's
      // echo, as its engine is (BEHIND). The engine asks what stands between out to an engine's reach (AudioFrame.cars
      // `shade`); a burn heard from further off than that is in the open. Nothing hides a car from its own driver.
      const shade = c.player ? 0 : shadeOf(c.shade)
      if (!b.lit) {
        b.lit = true
        b.pan.jump(x, y, z, now)
        b.wallCut.jump(behindCutoff(shade), now)
        b.wallGain.jump(behindLevel(shade), now)
        this.burnShot(ctx, b.shots, g.burnOpen, b.shot, now)
        if (own) this.burnShot(ctx, g.inside.shots, g.burnOpen, g.inside.shot, now)
        b.captionAt = now
        this.emit('nitrous', 'start', b.car, own ? Number.NaN : x, own ? Number.NaN : z, now, { detail: own ? 'own' : 'near' })
      } else {
        b.pan.place(x, y, z, now, 0.03)
        b.wallCut.glide(behindCutoff(shade), now, BEHIND.glide)
        b.wallGain.glide(behindLevel(shade), now, BEHIND.glide)
        if (now - b.captionAt >= CAPTION_REFRESH) {
          b.captionAt = now
          this.emit('nitrous', 'start', b.car, own ? Number.NaN : x, own ? Number.NaN : z, now, { detail: own ? 'own' : 'near' })
        }
      }
      const level = own ? 1 : outside
      const whine = burnWhineHz(c.burn) * doppler
      b.jetCut.glide(burnJetHz(c.burn) * doppler, now, 0.08)
      b.jetGain.glide(BURN.jet.level * level, now, BURN.attack)
      b.roarGain.glide(BURN.roar.level * level, now, BURN.attack)
      b.whineFreq.glide(whine, now, 0.08)
      b.whineCut.glide(whine, now, 0.08)
      b.whineGain.glide(BURN.whine.level * (own ? BURN.inside.whine : outside), now, BURN.attack)
      b.send?.glide(wet * (own ? BURN.ownSend : eavesdrop(Math.hypot(x - L.x, z - L.z), 0).reverbSend * (1 + BEHIND.wetter * shade)), now, REVERB.glide)
      if (own) ownLit = true
    }
    g.inside.hiss.glide(ownLit ? BURN.inside.level : 0, now, ownLit ? BURN.attack : BURN.release)
  }

  /** A burn voice's burn is over: its layers fall away, the valve's shutting plays where the exhaust was, its caption ends. */
  private quench(ctx: AudioContext, g: Graph, b: BurnVoice, now: number): void {
    b.jetGain.glide(0, now, BURN.release)
    b.roarGain.glide(0, now, BURN.release)
    b.whineGain.glide(0, now, BURN.release)
    if (b.lit) {
      this.burnShot(ctx, b.shots, g.burnClose, b.shot, now)
      b.coolUntil = now + g.burnClose.length / g.burnClose.sampleRate
      b.last = b.car
      this.emit('nitrous', 'stop', b.car, b.own ? Number.NaN : b.x, b.own ? Number.NaN : b.z, now)
    }
    b.lit = false
  }

  /** One of the valve's two shots into `to`, kept in `playing` until it ends (teardown stops what still sounds). */
  private burnShot(ctx: AudioContext, playing: AudioBufferSourceNode[], buffer: AudioBuffer, to: AudioNode, now: number): void {
    const src = ctx.createBufferSource()
    src.buffer = buffer
    src.connect(to)
    src.onended = () => {
      src.disconnect()
      const i = playing.indexOf(src)
      if (i >= 0) playing.splice(i, 1)
    }
    src.start(now)
    playing.push(src)
  }

  /**
   * The room's impulse: the first room sets it at once (the sends are still at nothing); a bucket change after that
   * waits REVERB.swap while the sends glide to nothing, then swaps. A room returning to the set bucket cancels the wait.
   */
  private reverberate(rv: Reverb, ctx: AudioContext, room: Room | undefined, now: number): void {
    if (!room || rv.refused) return
    const key = roomKey(room)
    if (key === rv.key) { rv.pendingKey = null; return }
    if (rv.key !== '') {
      if (rv.pendingKey !== key) { rv.pendingKey = key; rv.swapAt = now + REVERB.swap; return }
      if (now < rv.swapAt) return
    }
    let buffer = rv.cache.get(key)
    if (!buffer) {
      if (rv.cache.size >= REVERB.cache) rv.cache.clear()
      const rt60 = sabineRt60(room)
      // A convolver takes an impulse at its context's own rate and no other (it refuses the rest outright, where a
      // looped source would resample), so the tail is rendered at that rate and not at the synthesis rate.
      const rate = ctx.sampleRate
      buffer = ctx.createBuffer(1, impulseLength(rt60, rate), rate)
      renderImpulse(rt60, rate, REVERB.seed, buffer.getChannelData(0))
      rv.cache.set(key, buffer)
    }
    // An impulse the convolver will not take costs the room, never the sound: a throw here used to end the whole pass.
    try { rv.convolver.buffer = buffer } catch { rv.refused = true; return }
    rv.key = key
    rv.pendingKey = null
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
    if (ctx && ctx.state !== 'closed') this.lastTime = ctx.currentTime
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

  /** The channels the graph plays through: 6 on a surround output, else 2 (as before the first gesture). */
  get speakers(): 2 | 6 {
    return this.graph?.six ? 6 : 2
  }

  setEnabled(on: boolean): void {
    this.enabled = on
    const ctx = this.ctx, g = this.graph
    if (!ctx || !g || ctx.state === 'closed') return
    const now = ctx.currentTime
    g.master.glide(on ? volumeToGain(this.volume) * g.trim : 0, now, 0.05)
    clearTimeout(this.suspendTimer)
    this.suspendTimer = undefined
    if (on) {
      if (typeof document === 'undefined' || !document.hidden) void ctx.resume().catch(noop)
    } else {
      this.suspendTimer = setTimeout(() => {
        if (!this.enabled && ctx.state === 'running') void ctx.suspend().catch(noop)
      }, 300)
    }
  }

  setVolume(v: number): void {
    this.volume = clamp01(Number.isFinite(v) ? v : 0)
    const ctx = this.ctx, g = this.graph
    if (ctx && g && this.enabled) g.master.glide(volumeToGain(this.volume) * g.trim, ctx.currentTime, 0.05)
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
      const source = ctx.createMediaStreamSource(stream)
      const pan = new Spatial(ctx, SPEECH.refDistance, SPEECH.rolloff, this.head)
      pan.out.connect(g.bus)
      const wall = ctx.createBiquadFilter()
      wall.type = 'lowpass'
      wall.Q.value = 0.7
      wall.frequency.value = OCCLUSION.open
      wall.connect(pan.node)
      const gain = ctx.createGain()
      gain.gain.value = 0
      gain.connect(wall)
      source.connect(gain)
      const peer: Peer = {
        id, label, source, gain, level: new Knob(gain.gain, 0.001), wall, cut: new Knob(kRate(wall.frequency), 1), pan,
        send: g.reverb ? sendFor(ctx, pan.out, g.reverb.convolver) : null,
        live: false, detachAt: Infinity, x: Number.NaN, z: Number.NaN, muffled: false, captionAt: -Infinity,
      }
      g.peers.set(id, peer)
      return Object.freeze({
        place: (x: number, z: number, walls = 0, room?: Room) => {
          const c = this.ctx
          if (c && this.graph?.peers.get(id) === peer && representable(x) && representable(z)) this.movePeer(peer, x, z, walls, room, c.currentTime, SPEECH.follow)
        },
        detach: () => {
          const gg = this.graph
          if (gg && gg.peers.get(id) === peer) this.detachPeer(gg, peer)
        },
      })
    } catch {
      return null
    }
  }

  /** Places a peer's voice (the first placement jumps and swells the level in; after that it glides), and captions it. */
  private movePeer(peer: Peer, x: number, z: number, walls: number, room: Room | undefined, now: number, tau: number): void {
    if (peer.detachAt < Infinity) return
    const L = this.listenerAt
    const m = eavesdrop(Math.hypot(x - L[0], z - L[2]), walls, this.room, room)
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
    peer.level.glide(0, now, SPEECH.fade)
    peer.send?.glide(0, now, SPEECH.fade)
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
    const m = muffle(walls)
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
   * `voices` counts sources currently audible: car voices, murmur beds, walk tones, cues, chimes, speech and placed
   * peers.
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
      for (const b of g.burns) if (b.car >= 0 && b.lit) voices++
      if (this.murmur > 1e-3 && !g.babbleJob) voices += g.beds.length
      if (g.tones.ew.on) voices++
      if (g.tones.ns.on) voices++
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
   * clock, the switch and the volume, the voicing, the level, and why the stack was released if it was.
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
    }
  }

  /**
   * The sound check's beep (soundCheck.ts beepSamples) through the city's own mixer: it joins the master as the chime
   * does, so the switch, the volume, the leveller and the limiter apply, and it leaves by the output everything else
   * leaves by. False where nothing can sound (no gesture yet, switched off, the output asleep).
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
      gain.connect(g.mix)
      src.onended = () => { src.disconnect(); gain.disconnect() }
      src.start(ctx.currentTime + 0.01)
      return true
    } catch (e) {
      this.fail(e)
      return false
    }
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
    if (g) {
      g.babbleJob = null
      for (const v of g.voices) for (const s of v.sources) stopQuietly(s)
      for (const b of g.burns) {
        for (const s of b.sources) stopQuietly(s)
        for (const s of b.shots) stopQuietly(s)
        b.shots.length = 0
      }
      stopQuietly(g.inside.source)
      for (const s of g.inside.shots) stopQuietly(s)
      g.inside.shots.length = 0
      for (const b of g.beds) if (b.source) stopQuietly(b.source)
      for (const a of g.air) stopQuietly(a.source)
      if (g.tones.ew.source) stopQuietly(g.tones.ew.source)
      if (g.tones.ns.source) stopQuietly(g.tones.ns.source)
      for (const c of g.cues) if (c.source) stopQuietly(c.source)
      for (const s of g.chime.playing) stopQuietly(s)
      g.chime.playing.length = 0
      // The context is closing: its sources may never report their end, so the utterance ends here.
      const sp = g.speech
      if (sp.source) stopQuietly(sp.source)
      sp.done?.()
      sp.source = null; sp.envelope = null; sp.done = null
      // The peers' voices with it (their captions end; the streams themselves are the host's).
      for (const p of g.peers.values()) this.detachPeer(g, p)
      for (const p of g.fading) releasePeer(p)
      g.fading.length = 0
      // A shared context lives on for the other players: this graph leaves it instead.
      if (this.held) try { g.exit.disconnect() } catch { /* already gone */ }
    }
    if (this.held && this.share) {
      this.held = false
      this.share.release()
    } else if (ctx && ctx.state !== 'closed') {
      try { void ctx.close().catch(noop) } catch { /* already closing */ }
    }
  }

  private build(ctx: AudioContext): Graph {
    const now = ctx.currentTime
    // Six speakers where the output has them and two were not asked for (speakers.ts); a host's own output node is two
    // channels, as ever. Their sounds are placed against the head in either space: the speakers stand round it.
    const six = !this.output && surroundOutput(ctx, this.want)
    this.head = this.spaceHead ?? (six ? { on: false, cut: false, ring: true, at: this.listenerAt, basis: this.basis, out: { x: 0, y: 0, z: 0 } } : null)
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
    const trim = six ? MASTER_TRIM * LEVEL.six : MASTER_TRIM
    const master = ctx.createGain()
    master.gain.value = this.enabled ? volumeToGain(this.volume) * trim : 0
    if (!six) leveller(ctx, master, limiter, this.small)
    const exit: AudioNode = six ? sixWayOut(ctx, master, limiter, limit) : limiter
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
    chimeGain.connect(master)
    const cabin = ctx.createBiquadFilter()
    cabin.type = 'lowpass'
    cabin.frequency.value = CABIN.open
    cabin.Q.value = 0.707
    cabin.connect(master)
    const bus: AudioNode = cabin
    // The room's reverberation, where the browser has a convolver: every group's send fans into it, and it returns to
    // the bus (muffled with everything else in the cabin). Without one the graph is exactly the dry graph.
    let convolver: ConvolverNode | null = null
    if (typeof ctx.createConvolver === 'function') {
      convolver = ctx.createConvolver()
      // The rendered impulse has unit energy: the sends alone set the wetness.
      try { convolver.normalize = false } catch { /* read-only in some engines: the tail is then a little louder */ }
      if (six) allRound(ctx, convolver, bus)
      else convolver.connect(bus)
    }
    const send = (from: AudioNode): Knob | null => (convolver ? sendFor(ctx, from, convolver) : null)

    const noise = ctx.createBuffer(1, SYNTH_RATE * 2, SYNTH_RATE)
    renderNoise(noise.getChannelData(0), 0x5eed)
    const waveOf = (w: { real: Float32Array; imag: Float32Array }): PeriodicWave => ctx.createPeriodicWave(w.real, w.imag)
    const waves = Object.fromEntries(Object.values(POWERTRAINS).map((p) => [p.id, [waveOf(blockWave(p)), p.exhaust > 0 ? waveOf(exhaustWave(p)) : null, waveOf(whineWave(p))] as const])) as Graph['waves']
    const first = POWERTRAINS.four
    const door = ctx.createBuffer(1, doorLength(SYNTH_RATE), SYNTH_RATE)
    renderDoor(SYNTH_RATE, door.getChannelData(0))
    let hrtf = true
    const voices: CarVoice[] = []
    for (let j = 0; j < this.voiceCount; j++) {
      // Both of a car's places are heard through whatever stands between the car and the ear (BEHIND): one low-pass
      // and one level after the panners, open and at 1 for a car in plain view. The echo's send is taken after them:
      // what sets this street ringing is what got round the corner, not the car as it sounds in its own street.
      const wall = ctx.createBiquadFilter()
      wall.type = 'lowpass'
      wall.frequency.value = BEHIND.open
      wall.Q.value = 0.707
      const wallGain = ctx.createGain()
      wall.connect(wallGain)
      wallGain.connect(bus)
      const pan = new Spatial(ctx, VOICE.refDistance, VOICE.rolloff, this.head)
      hrtf &&= pan.hrtf
      pan.out.connect(wall)
      const tail = new Spatial(ctx, VOICE.refDistance, VOICE.rolloff, this.head)
      hrtf &&= tail.hrtf
      tail.out.connect(wall)
      // The echoes off the street's two facades (ECHO): everything the voice sounds, mixed once, through a delay line
      // a facade, each placed at the car's mirror image in its wall and heard through the same buildings as the car.
      // Their panners need no ear's detail: a wall is to one side or the other.
      const echoIn = typeof ctx.createDelay === 'function' ? ctx.createGain() : null
      const thin = echoIn ? ctx.createBiquadFilter() : null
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
      const engineFilter = ctx.createBiquadFilter()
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
      const formants = [ctx.createBiquadFilter(), ctx.createBiquadFilter()] as const
      for (const f of formants) { f.type = 'peaking'; kRate(f.frequency) }
      const pipeFilter = ctx.createBiquadFilter()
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
      const tyreFilter = ctx.createBiquadFilter()
      tyreFilter.type = 'bandpass'
      tyreFilter.Q.value = 0.6
      const tyreGain = ctx.createGain()
      tyreGain.gain.value = 0
      hiss.connect(tyreFilter)
      tyreFilter.connect(tyreGain)
      tyreGain.connect(pan.node)
      // Combustion's roughness: the same hiss through a band, its level riding the engine's own pulses.
      const raspBand = ctx.createBiquadFilter()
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
      const squealFilter = ctx.createBiquadFilter()
      squealFilter.type = 'bandpass'
      squealFilter.Q.value = TRAIN.squealQ
      const squealGain = ctx.createGain()
      squealGain.gain.value = 0
      hiss.connect(squealFilter)
      squealFilter.connect(squealGain)
      squealGain.connect(pan.node)
      // A crackle is a band of the noise let out at the tips for an instant, as loud as the pipe is and no quieter for
      // the engine having just come off its load; a sigh of air, or a door, is one more band, struck at the engine's place.
      const popBand = ctx.createBiquadFilter()
      popBand.type = 'bandpass'
      popBand.Q.value = TRAIN.popQ
      kRate(popBand.frequency)
      const popGain = ctx.createGain()
      popGain.gain.value = 0
      hiss.connect(popBand)
      popBand.connect(popGain)
      popGain.connect(tail.node)
      const airBand = ctx.createBiquadFilter()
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
        send: convolver ? sendFor(ctx, wallGain, convolver) : null, x: Number.NaN, z: Number.NaN, word: '', tyres: false, captionAt: -Infinity,
      })
    }

    // The nitrous burn voices (BURN): the jet (the shared noise through a band-pass), the roar (its own fluttering
    // loop through a low-pass that takes the last of its highs) and the whine (a sawtooth through a band-pass at its
    // own pitch), each behind a gain at nothing, into one panner; the valve's two shots play through `shot`.
    const roar = ctx.createBuffer(1, burnRoarLength(SYNTH_RATE), SYNTH_RATE)
    renderBurnRoar(roar.getChannelData(0), SYNTH_RATE, 0xf1a3e)
    const burnOpen = ctx.createBuffer(1, burnOpenLength(SYNTH_RATE), SYNTH_RATE)
    renderBurnOpen(SYNTH_RATE, burnOpen.getChannelData(0))
    const burnClose = ctx.createBuffer(1, burnCloseLength(SYNTH_RATE), SYNTH_RATE)
    renderBurnClose(SYNTH_RATE, burnClose.getChannelData(0))
    const burns: BurnVoice[] = []
    for (let j = 0; j < this.burnCount; j++) {
      const pan = new Spatial(ctx, BURN.refDistance, BURN.rolloff, this.head)
      hrtf &&= pan.hrtf
      // What stands between a burning car and the ear dulls and quiets its burn as it does its engine (BEHIND): one
      // low-pass and one level after the panner, open and at 1 in plain view, with the room's send taken after them.
      const wall = ctx.createBiquadFilter()
      wall.type = 'lowpass'
      wall.frequency.value = BEHIND.open
      wall.Q.value = 0.707
      const wallGain = ctx.createGain()
      pan.out.connect(wall)
      wall.connect(wallGain)
      wallGain.connect(bus)
      const layer = (from: AudioNode, type: BiquadFilterType, hz: number, q: number): { filter: BiquadFilterNode; gain: GainNode } => {
        const filter = ctx.createBiquadFilter()
        filter.type = type
        kRate(filter.frequency).value = hz
        filter.Q.value = q
        const gain = ctx.createGain()
        gain.gain.value = 0
        from.connect(filter)
        filter.connect(gain)
        gain.connect(pan.node)
        return { filter, gain }
      }
      const jetNoise = ctx.createBufferSource()
      jetNoise.buffer = noise
      jetNoise.loop = true
      const jet = layer(jetNoise, 'bandpass', BURN.jet.low, BURN.jet.q)
      const roarLoop = ctx.createBufferSource()
      roarLoop.buffer = roar
      roarLoop.loop = true
      const low = layer(roarLoop, 'lowpass', BURN.roar.cutoff * 2, 0.707)
      const saw = ctx.createOscillator()
      saw.type = 'sawtooth'
      saw.frequency.value = BURN.whine.low
      const whine = layer(saw, 'bandpass', BURN.whine.low, BURN.whine.q)
      const shot = ctx.createGain()
      shot.gain.value = BURN.shot
      shot.connect(pan.node)
      jetNoise.start(now, (0.5 + j * 0.61) % 2)
      roarLoop.start(now, (j * 0.83) % BURN.roar.seconds)
      saw.start(now)
      burns.push({
        pan,
        jetCut: new Knob(jet.filter.frequency, 0, 0.01),
        jetGain: new Knob(jet.gain.gain, 0.002),
        roarGain: new Knob(low.gain.gain, 0.002),
        whineFreq: new Knob(kRate(saw.frequency), 0, 0.002),
        whineCut: new Knob(whine.filter.frequency, 0, 0.01),
        whineGain: new Knob(whine.gain.gain, 0.0005),
        wallCut: new Knob(kRate(wall.frequency), 0, 0.01), wallGain: new Knob(wallGain.gain, 0.002),
        shot, sources: [jetNoise, roarLoop, saw], shots: [],
        car: -1, lit: false, own: false, coolUntil: -Infinity, last: -1, send: send(wallGain), x: Number.NaN, z: Number.NaN, captionAt: -Infinity,
      })
    }
    // In the cabin of the driven car (BURN.inside): the line's hiss and the valve's opening, joined to the master past
    // the cabin's low-pass, as the chime is: they are in the car with the driver, not out on the street.
    const line = ctx.createBufferSource()
    line.buffer = noise
    line.loop = true
    const lineFilter = ctx.createBiquadFilter()
    lineFilter.type = 'highpass'
    kRate(lineFilter.frequency).value = BURN.inside.highpass
    lineFilter.Q.value = 0.707
    const lineGain = ctx.createGain()
    lineGain.gain.value = 0
    line.connect(lineFilter)
    lineFilter.connect(lineGain)
    lineGain.connect(master)
    const insideShot = ctx.createGain()
    insideShot.gain.value = BURN.inside.shot
    insideShot.connect(master)
    line.start(now, 1.13)
    const inside: Graph['inside'] = { hiss: new Knob(lineGain.gain, 0.0005), shot: insideShot, source: line, shots: [] }

    const babble = ctx.createBuffer(1, SYNTH_RATE * MURMUR.seconds, SYNTH_RATE)
    const babbleJob = new BabbleRender(babble.getChannelData(0), SYNTH_RATE, 0xb4bb1e)
    const beds: Bed[] = []
    const bedSend = convolver ? ctx.createGain() : null
    if (bedSend && convolver) { bedSend.gain.value = 0; bedSend.connect(convolver) }
    for (let i = 0; i < this.bedCount; i++) {
      const pan = new Spatial(ctx, MURMUR.refDistance, MURMUR.rolloff, this.head)
      hrtf &&= pan.hrtf
      pan.out.connect(bus)
      if (bedSend) pan.out.connect(bedSend)
      const input = ctx.createGain()
      input.gain.value = 0
      input.connect(pan.node)
      beds.push({ pan, input, gain: new Knob(input.gain, 0.002), source: null })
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

    const tonePan = new Spatial(ctx, APS.refDistance, APS.rolloff, this.head)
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
    const cueSend = convolver ? ctx.createGain() : null
    if (cueSend && convolver) { cueSend.gain.value = 0; cueSend.connect(convolver) }
    for (let i = 0; i < CUE.slots; i++) {
      const pan = new Spatial(ctx, CUE.refDistance, CUE.rolloff, this.head)
      hrtf &&= pan.hrtf
      pan.out.connect(bus)
      if (cueSend) pan.out.connect(cueSend)
      const gain = ctx.createGain()
      gain.connect(pan.node)
      cues.push({ pan, gain, source: null, until: -Infinity, kind: 'cue', x: Number.NaN, z: Number.NaN })
    }

    const speechPan = new Spatial(ctx, SPEECH.refDistance, SPEECH.rolloff, this.head)
    hrtf &&= speechPan.hrtf
    speechPan.out.connect(bus)
    const speechWall = ctx.createBiquadFilter()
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

    const reverb: Reverb | null = convolver && bedSend && toneSend && cueSend
      ? { convolver, key: '', pendingKey: null, swapAt: 0, refused: false, cache: new Map(), beds: new Knob(bedSend.gain, 0.002), tones: toneSend, cues: new Knob(cueSend.gain, 0.002) }
      : null

    const l = ctx.listener
    const params = typeof (l as Partial<AudioListener>).positionX === 'object'
    const listener = params
      ? [l.positionX, l.positionY, l.positionZ, l.forwardX, l.forwardY, l.forwardZ, l.upX, l.upY, l.upZ].map((p, i) => new Knob(kRate(p), i < 3 ? 0.01 : 0.001))
      : null
    return {
      master: new Knob(master.gain, 0.0005), cabin: new Knob(kRate(cabin.frequency), 0, 0.01), bus, limiter, exit, six, trim, meter, air, voices, waves, starter: waveOf(starterWave()), door, burns, burnOpen, burnClose, inside, beds, babble, babbleJob,
      tones: { ew: tone('ew'), ns: tone('ns') }, tonePan, cue, ping, cues, chime, speech, reverb, peers: new Map(), fading: [], listener, hrtf,
      mix: master,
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

  private listen(g: Graph, ctx: AudioContext, x: number, y: number, z: number, yaw: number, pitch: number, now: number): void {
    const b = this.basis
    listenerBasis(yaw, pitch, b)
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
    if (k) {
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
      at[0] = x; at[1] = y; at[2] = z
      return
    }
    const l = ctx.listener
    if (!(Math.abs(x - at[0]) + Math.abs(y - at[1]) + Math.abs(z - at[2]) <= 0.01) && representable(x) && representable(y) && representable(z)) {
      at[0] = x; at[1] = y; at[2] = z
      l.setPosition(x, y, z)
    }
    let turn = 0
    for (let i = 0; i < 6; i++) turn += Math.abs(b[i] - at[3 + i])
    if (!(turn <= 0.002)) {
      for (let i = 0; i < 6; i++) at[3 + i] = b[i]
      l.setOrientation(b[0], b[1], b[2], b[3], b[4], b[5])
    }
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
    v.wallCut.jump(behindCutoff(shade), now)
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

/** A reverb send: `from` → a gain at nothing (a-rate, so it fades smoothly) → the convolver. */
/**
 * Whether `ctx`'s output is to be driven as six speakers (speakers.ts speakerCount), and set up as that if so: six
 * channels, read as speakers. False wherever anything the six-speaker graph is made of is missing, and where the
 * output will not take the six channels it says it has: the graph is then the two-channel one, exactly.
 */
function surroundOutput(ctx: AudioContext, want: 'auto' | 'stereo'): boolean {
  const out = ctx.destination as Partial<AudioDestinationNode> | undefined
  if (!out || speakerCount(out.maxChannelCount, want) !== SPEAKERS.channels) return false
  if (typeof ctx.createChannelMerger !== 'function' || typeof ctx.createChannelSplitter !== 'function' || typeof ctx.createDelay !== 'function') return false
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
 * The master's way out to two speakers: through the leveller into the limiter (LEVEL). A small speaker has its lows
 * taken off before the leveller and its level lifted after it.
 */
function leveller(ctx: AudioContext, master: GainNode, limiter: DynamicsCompressorNode, small: boolean): void {
  let from: AudioNode = master
  if (small) {
    const lows = ctx.createBiquadFilter()
    lows.type = 'highpass'
    lows.frequency.value = LEVEL.small.cut
    lows.Q.value = 0.707
    from.connect(lows)
    from = lows
  }
  const level = ctx.createDynamicsCompressor()
  level.threshold.value = LEVEL.threshold
  level.knee.value = LEVEL.knee
  level.ratio.value = LEVEL.ratio
  level.attack.value = LEVEL.attack
  level.release.value = LEVEL.release
  from.connect(level)
  from = level
  if (small) {
    const lift = ctx.createGain()
    lift.gain.value = LEVEL.small.lift
    from.connect(lift)
    from = lift
  }
  from.connect(limiter)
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
    const under = ctx.createBiquadFilter()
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
 * The room's tail on six speakers: the convolver returns two channels (its sends folded to left and right), which go
 * to the front pair and, a little later and a little lower, to the surround on the same side (SPEAKERS.tail), so the
 * room is all round the listener and no louder than it was on two.
 */
function allRound(ctx: AudioContext, convolver: ConvolverNode, bus: AudioNode): void {
  // Two channels whatever the convolver gives (one, while every send into it is one).
  const two = ctx.createGain()
  two.channelCount = 2
  two.channelCountMode = 'explicit'
  two.channelInterpretation = 'speakers'
  convolver.connect(two)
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
}

function sendFor(ctx: AudioContext, from: AudioNode | readonly AudioNode[], convolver: ConvolverNode): Knob {
  const g = ctx.createGain()
  g.gain.value = 0
  for (const node of from instanceof Array ? from : [from as AudioNode]) node.connect(g)
  g.connect(convolver)
  return new Knob(g.gain, 0.002)
}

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
