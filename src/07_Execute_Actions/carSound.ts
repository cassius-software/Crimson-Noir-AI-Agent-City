// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is what each kind of vehicle sounds like, as plain numbers and pure functions: no
 * recording and no Web Audio (audio.ts maps it onto its graph). A piston engine is a train of exhaust pulses, one a
 * cylinder every two turns of the crank, so its sound is worked out from where in those 720 degrees each cylinder
 * fires and which pipe its pulse leaves by (exhaustWave): four cylinders into one pipe fire evenly and hum at twice
 * the crank's rate; a cross-plane eight fires evenly as a whole and unevenly on each bank, which is the lope under
 * its note; a six's two banks each fire every 240 degrees and growl at one and a half times the crank's rate. The
 * pulses then ring in the pipe: resonances that stay where they are while the note moves through them (formants),
 * which is what makes a rising engine sound like an engine and not like a tone going up. A diesel adds the knock of
 * its combustion; a turbocharger its whistle, which trails the throttle; an electric motor has no pulses at all, only
 * the whine of its poles and its gears, far above them, and the alert tone a quiet vehicle plays at walking pace.
 * Each powertrain has its own gearbox: the revs a driver hears rise through a gear and fall at the shift, and at a
 * standstill they rise with the throttle against the torque converter. The Garage's exhaust (carBuild.ts, the
 * `exhaust` slot) changes the pipe: louder, brighter, with the crackle of unburnt fuel on a lifted throttle, and
 * moved to where the tips are (the side, the stacks). Tyres squeal by how fast they slide sideways.
 * What breaks if it is removed? Every vehicle is the one four-cylinder audio.ts used to play for all of them: the
 * coach, the courier robot and the coupe alike, with nothing from the exhaust and nothing when a tyre lets go.
 */
import { CAR, VEHICLE_KINDS, type VehicleKind } from './car.ts'

export type PowertrainId = 'four' | 'six' | 'eight' | 'dieselFour' | 'dieselSix' | 'motor' | 'smallMotor'

/** One resonance of a pipe: its centre, Hz; its lift, dB; its sharpness (a peaking filter's Q). */
export type Formant = readonly [hz: number, db: number, q: number]

export interface Powertrain {
  readonly id: PowertrainId
  readonly fuel: 'petrol' | 'diesel' | 'electric'
  /**
   * Where each cylinder fires, degrees of crank in [0, 720), grouped by the exhaust pipe its pulse leaves by (one
   * group: one collector). Empty for an electric motor.
   */
  readonly banks: readonly (readonly number[])[]
  /** How much of another bank's pulse reaches a pipe through the crossover, 0 (separate pipes) to 1 (one collector). */
  readonly cross: number
  /** How far one cylinder's pulse may differ from the next, as a share (no engine fires every cylinder alike). */
  readonly uneven: number
  readonly idleRpm: number
  readonly redlineRpm: number
  /**
   * The automatic's shift points in light driving (a floored throttle holds each gear towards the redline and kicks
   * down: gearOf), and the revs the converter lets the engine reach at a standstill.
   */
  readonly upshiftRpm: number
  readonly downshiftRpm: number
  readonly stallRpm: number
  readonly gears: readonly number[]
  readonly finalDrive: number
  /** How sharp the exhaust pulse is: the power its harmonics fall off by past the firing rate (lower is brighter). */
  readonly pulse: number
  /** The pipe's two resonances. */
  readonly formants: readonly [Formant, Formant]
  /** The exhaust's low-pass: Hz at no revs, Hz per rpm, Hz at full load. */
  readonly cut: readonly [base: number, perRpm: number, perLoad: number]
  /** Loudness of the exhaust and of the engine itself (intake, valve gear), before distance. */
  readonly exhaust: number
  readonly engine: number
  /** Combustion's roughness: noise that follows the pulses, its band (Hz) and its level; a diesel's is its knock. */
  readonly rasp: readonly [hz: number, level: number]
  /** A turbocharger's whistle, 0 for none. */
  readonly turbo: number
  /** How readily unburnt fuel crackles in the pipe on a lifted throttle, 0 for never. */
  readonly pops: number
  /** An electric motor's turns for one of the wheel, the order of its whine (cycles a motor turn), and its level. */
  readonly reduction: number
  readonly whineOrder: number
  readonly whine: number
  /** Air brakes: a hiss as it comes to rest. */
  readonly air: boolean
}

const pt = (p: Powertrain): Powertrain => Object.freeze({ ...p, banks: Object.freeze(p.banks.map((b) => Object.freeze([...b]))), gears: Object.freeze([...p.gears]) })
const flat = (hz: number): Formant => Object.freeze([hz, 0, 1] as const)
const NONE: readonly [Formant, Formant] = Object.freeze([flat(100), flat(200)] as const)

/**
 * The seven powertrains. The four's gearbox, idle and shift points are the ones audio.ts always played (its ENGINE),
 * so a sedan shifts where it did. Firing angles follow each layout's usual order: 1-3-4-2 for a four; 1-8-4-3-6-5-7-2
 * for a cross-plane eight, whose left bank then fires at 0, 270, 450 and 540 degrees; 1-2-3-4-5-6 across the banks
 * of a six.
 */
export const POWERTRAINS: Readonly<Record<PowertrainId, Powertrain>> = Object.freeze({
  four: pt({
    id: 'four', fuel: 'petrol', banks: [[0, 180, 360, 540]], cross: 1, uneven: 0.07,
    idleRpm: 780, redlineRpm: 6200, upshiftRpm: 2500, downshiftRpm: 1300, stallRpm: 2100, gears: [3.6, 2.1, 1.4, 1.0, 0.78], finalDrive: 3.9,
    pulse: 1.7, formants: [[128, 5, 1.8], [310, 3, 2]], cut: [240, 0.2, 900], exhaust: 0.8, engine: 1, rasp: [950, 0.1], turbo: 0.6, pops: 0.15,
    reduction: 0, whineOrder: 0, whine: 0, air: false,
  }),
  six: pt({
    id: 'six', fuel: 'petrol', banks: [[0, 240, 480], [120, 360, 600]], cross: 0.45, uneven: 0.06,
    idleRpm: 700, redlineRpm: 6200, upshiftRpm: 2400, downshiftRpm: 1250, stallRpm: 2000, gears: [4.2, 2.5, 1.6, 1.15, 0.86, 0.69], finalDrive: 3.5,
    pulse: 1.55, formants: [[104, 6, 1.8], [255, 4, 2]], cut: [230, 0.2, 1000], exhaust: 1, engine: 0.9, rasp: [820, 0.12], turbo: 0, pops: 0.25,
    reduction: 0, whineOrder: 0, whine: 0, air: false,
  }),
  eight: pt({
    id: 'eight', fuel: 'petrol', banks: [[0, 270, 450, 540], [90, 180, 360, 630]], cross: 0.3, uneven: 0.06,
    idleRpm: 650, redlineRpm: 6600, upshiftRpm: 2800, downshiftRpm: 1300, stallRpm: 2300, gears: [3.1, 1.9, 1.35, 1.0, 0.76, 0.62], finalDrive: 3.4,
    pulse: 1.35, formants: [[78, 7, 1.6], [205, 5, 1.8]], cut: [260, 0.22, 1300], exhaust: 1.25, engine: 0.85, rasp: [700, 0.16], turbo: 0, pops: 0.6,
    reduction: 0, whineOrder: 0, whine: 0, air: false,
  }),
  dieselFour: pt({
    id: 'dieselFour', fuel: 'diesel', banks: [[0, 180, 360, 540]], cross: 1, uneven: 0.12,
    idleRpm: 820, redlineRpm: 4400, upshiftRpm: 2200, downshiftRpm: 1200, stallRpm: 1700, gears: [4.4, 2.6, 1.6, 1.1, 0.84, 0.7], finalDrive: 3.9,
    pulse: 1.9, formants: [[96, 6, 1.8], [240, 3, 2]], cut: [190, 0.16, 520], exhaust: 0.8, engine: 1.15, rasp: [2400, 0.15], turbo: 0.8, pops: 0,
    reduction: 0, whineOrder: 0, whine: 0, air: false,
  }),
  dieselSix: pt({
    id: 'dieselSix', fuel: 'diesel', banks: [[0, 240, 480], [120, 360, 600]], cross: 0.8, uneven: 0.1,
    idleRpm: 620, redlineRpm: 2600, upshiftRpm: 1700, downshiftRpm: 1000, stallRpm: 1300, gears: [6.2, 3.8, 2.4, 1.6, 1.15, 0.85], finalDrive: 3.4,
    pulse: 1.8, formants: [[62, 7, 1.6], [150, 5, 1.8]], cut: [160, 0.2, 420], exhaust: 0.95, engine: 1.1, rasp: [1900, 0.16], turbo: 1, pops: 0,
    reduction: 0, whineOrder: 0, whine: 0, air: true,
  }),
  motor: pt({
    id: 'motor', fuel: 'electric', banks: [], cross: 0, uneven: 0,
    idleRpm: 0, redlineRpm: 16000, upshiftRpm: 0, downshiftRpm: 0, stallRpm: 0, gears: [1], finalDrive: 9.1,
    pulse: 2, formants: NONE, cut: [20000, 0, 0], exhaust: 0, engine: 0.55, rasp: [1000, 0], turbo: 0, pops: 0,
    reduction: 9.1, whineOrder: 24, whine: 0.5, air: false,
  }),
  smallMotor: pt({
    id: 'smallMotor', fuel: 'electric', banks: [], cross: 0, uneven: 0,
    idleRpm: 0, redlineRpm: 9000, upshiftRpm: 0, downshiftRpm: 0, stallRpm: 0, gears: [1], finalDrive: 14,
    pulse: 2, formants: NONE, cut: [20000, 0, 0], exhaust: 0, engine: 0.4, rasp: [1000, 0], turbo: 0, pops: 0,
    reduction: 14, whineOrder: 16, whine: 0.4, air: false,
  }),
})

/** Which powertrain each kind of vehicle has (car.ts VEHICLE_KINDS). */
export const KIND_POWERTRAIN: Readonly<Record<VehicleKind['id'], PowertrainId>> = Object.freeze({
  sedan: 'four', coupe: 'eight', suv: 'six', van: 'dieselFour', utility: 'dieselFour', coach: 'dieselSix', truck: 'dieselSix',
  pod: 'motor', courier: 'smallMotor', agv: 'smallMotor', forklift: 'smallMotor',
})

/** The powertrain of kind index `kind` (the sedan's for an index that is no kind). */
export function powertrainOf(kind: number): Powertrain {
  const k = VEHICLE_KINDS[Number.isInteger(kind) && kind >= 0 && kind < VEHICLE_KINDS.length ? kind : 0]
  return POWERTRAINS[KIND_POWERTRAIN[k.id]]
}

/** The rolling radius of kind index `kind`'s wheels, m. */
export function wheelRadiusOf(kind: number): number {
  const k = VEHICLE_KINDS[Number.isInteger(kind) && kind >= 0 && kind < VEHICLE_KINDS.length ? kind : 0]
  return CAR.wheelRadius * k.wheel
}

const clamp01 = (v: number): number => (v > 0 ? (v < 1 ? v : 1) : 0)
/** A number in [0, 1) from two integers: every draw here is the same on every machine and every visit. */
function draw(a: number, b: number): number {
  let h = (Math.imul(a | 0, 0x9e3779b1) ^ Math.imul((b | 0) + 0x7f4a7c15, 0x85ebca6b)) >>> 0
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39) >>> 0
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296
}

/**
 * How strongly a train of pulses at crank angles `angles` (degrees in [0, 720), each with its own strength) sounds at
 * harmonic `k` of the cycle (one cycle is two turns: harmonic k is crank order k / 2): the length of the sum of the
 * pulses' phasors. Pulses evenly spread cancel everywhere but at multiples of their count.
 */
export function pulseStrength(angles: readonly number[], k: number, weights?: readonly number[]): number {
  let re = 0, im = 0
  for (let j = 0; j < angles.length; j++) {
    const phi = (-Math.PI * k * angles[j]) / 360, w = weights ? weights[j] : 1
    re += w * Math.cos(phi)
    im += w * Math.sin(phi)
  }
  return Math.hypot(re, im)
}

/** How loud a powertrain is beside the sedan's four (1), for choosing which cars are voiced. */
export const loudnessOf = (p: Powertrain): number => (p.exhaust + p.engine) / (POWERTRAINS.four.exhaust + POWERTRAINS.four.engine)

/** How many cylinders a powertrain has. */
export const cylindersOf = (p: Powertrain): number => p.banks.reduce((n, b) => n + b.length, 0)

/**
 * The spectrum at the tailpipes: for each harmonic of the cycle, the root mean square over the pipes of what reaches
 * each (its own bank whole, the other banks through the crossover), under the pulse's own roll-off past the firing
 * rate. Index k is harmonic k; index 0 is 0. Scaled so the strongest harmonic is 1.
 */
export function exhaustSpectrum(p: Powertrain, harmonics: number): Float32Array {
  const out = new Float32Array(harmonics + 1)
  const n = cylindersOf(p)
  if (n === 0) return out
  const angles: number[] = [], bankOf: number[] = [], strength: number[] = []
  p.banks.forEach((b, i) => b.forEach((a, j) => { angles.push(a); bankOf.push(i); strength.push(1 + p.uneven * (draw(i * 16 + j, n) * 2 - 1)) }))
  let top = 0
  for (let k = 1; k <= harmonics; k++) {
    let power = 0
    for (let pipe = 0; pipe < p.banks.length; pipe++) {
      const s = pulseStrength(angles, k, strength.map((w, j) => (bankOf[j] === pipe ? w : w * p.cross)))
      power += s * s
    }
    const roll = 1 / (1 + Math.pow(k / (n * 1.5), p.pulse))
    out[k] = Math.sqrt(power / p.banks.length) * roll
    if (out[k] > top) top = out[k]
  }
  if (top > 0) for (let k = 1; k <= harmonics; k++) out[k] /= top
  return out
}

/**
 * The spectrum at the engine itself: every cylinder breathes through one intake, so the firing rate and its
 * multiples, brighter than the exhaust, over a floor of every half order (the valve gear, the injectors, the
 * accessories: what makes an engine whirr as well as hum). Scaled so the strongest harmonic is 1.
 */
export function engineSpectrum(p: Powertrain, harmonics: number): Float32Array {
  const out = new Float32Array(harmonics + 1)
  const n = cylindersOf(p)
  if (n === 0) return out
  const angles = p.banks.flat()
  const strength = angles.map((_a, j) => 1 + p.uneven * 0.5 * (draw(j, n + 64) * 2 - 1))
  let top = 0
  for (let k = 1; k <= harmonics; k++) {
    const fired = (pulseStrength(angles, k, strength) / n) / (1 + Math.pow(k / (n * 3), 1.1))
    const gear = (0.07 / Math.pow(k, 0.45)) * (0.6 + 0.4 * draw(k, n + 128))
    out[k] = fired + gear
    if (out[k] > top) top = out[k]
  }
  if (top > 0) for (let k = 1; k <= harmonics; k++) out[k] /= top
  return out
}

/** Harmonics a wave carries: a multi-bank engine's firing rate is a higher harmonic of the cycle, so it gets more. */
export const harmonicsOf = (p: Powertrain): number => (cylindersOf(p) > 4 ? 96 : 64)

/** A spectrum as a periodic wave's coefficients, each harmonic at a phase of its own so the wave's crest stays low. */
function waveOf(spectrum: Float32Array, seed: number): { real: Float32Array; imag: Float32Array } {
  const real = new Float32Array(spectrum.length), imag = new Float32Array(spectrum.length)
  for (let k = 1; k < spectrum.length; k++) {
    const phi = draw(k, seed) * Math.PI * 2
    real[k] = spectrum[k] * Math.cos(phi)
    imag[k] = spectrum[k] * Math.sin(phi)
  }
  return { real, imag }
}

/** The exhaust's wave of a piston powertrain (an oscillator at the cycle's rate, rpm / 120 Hz, plays it). */
export function exhaustWave(p: Powertrain): { real: Float32Array; imag: Float32Array } {
  return waveOf(exhaustSpectrum(p, harmonicsOf(p)), 0xe8a + cylindersOf(p))
}

/**
 * The engine's own wave. A piston engine's is its intake and valve gear, at the cycle's rate. An electric motor's is
 * the alert tone a quiet vehicle plays at low speed: a soft chord of three partials (the oscillator's rate is
 * alertHz).
 */
export function engineWave(p: Powertrain): { real: Float32Array; imag: Float32Array } {
  if (p.fuel === 'electric') {
    const s = new Float32Array(9)
    s[1] = 1; s[2] = 0.42; s[3] = 0.3; s[5] = 0.12; s[8] = 0.05
    return waveOf(s, 0xa1e47)
  }
  return waveOf(engineSpectrum(p, harmonicsOf(p)), 0x1a7a + cylindersOf(p))
}

/**
 * The whine's wave: an electric motor's pole-passing tone with its second and third partials (the gear's mesh rides
 * near them), or, for a turbocharger, a plain tone with a breath of its octave.
 */
export function whineWave(p: Powertrain): { real: Float32Array; imag: Float32Array } {
  const s = new Float32Array(5)
  if (p.fuel === 'electric') { s[1] = 1; s[2] = 0.55; s[3] = 0.18; s[4] = 0.08 } else { s[1] = 1; s[2] = 0.12 }
  return waveOf(s, 0x3b1e + (p.fuel === 'electric' ? 1 : 0))
}

/** A starter motor's wave: its own whir and the mesh of its pinion on the flywheel's ring, partial upon partial. */
export function starterWave(): { real: Float32Array; imag: Float32Array } {
  const s = new Float32Array(11)
  for (let k = 1; k <= 10; k++) s[k] = 1 / Math.pow(k, 0.7)
  s[3] *= 1.5; s[6] *= 1.3
  return waveOf(s, 0x57a7)
}

/** Wheel turns a minute at `speed` m/s on wheels of `radius` m. */
export const wheelRpmOf = (speed: number, radius: number): number => (Math.abs(speed) / (2 * Math.PI * radius)) * 60

/** How far up the rev range a floored throttle holds a gear, and how far up it kicks down, as shares of the redline. */
export const KICKDOWN = Object.freeze({ hold: 0.93, down: 0.5 })

/**
 * The two shift points at `throttle` (0..1), rpm: the light-driving ones with the pedal up, and with it down the
 * gear is held towards the redline and the box kicks down sooner (the square of the pedal: half throttle is still
 * mostly light driving).
 */
export function shiftPoints(p: Powertrain, throttle: number, out: { up: number; down: number }): void {
  const t = clamp01(throttle), k = t * t
  out.up = p.upshiftRpm + (p.redlineRpm * KICKDOWN.hold - p.upshiftRpm) * k
  out.down = p.downshiftRpm + Math.max(0, p.redlineRpm * KICKDOWN.down - p.downshiftRpm) * k
}

const POINTS = { up: 0, down: 0 }

/**
 * The gear (0 is first) a powertrain's automatic holds at `speed`, coming from `gear`: up past the upshift point, down
 * under the downshift point, so a car cruising at a shift point holds its gear. `scale` is the car's own pitch. The
 * points move with the throttle (shiftPoints): lifting off lets the box shift up, flooring it kicks down.
 */
export function gearOf(p: Powertrain, speed: number, gear: number, radius: number, scale = 1, throttle = 0): number {
  const top = p.gears.length - 1
  let g = Math.max(0, Math.min(top, Math.trunc(gear) || 0))
  if (top === 0) return 0
  shiftPoints(p, throttle, POINTS)
  const w = wheelRpmOf(speed, radius) * p.finalDrive * scale
  while (g < top && w * p.gears[g] > POINTS.up) g++
  while (g > 0 && w * p.gears[g] < POINTS.down) g--
  return g
}

/**
 * The revs a powertrain turns at `speed` in `gear` with the throttle at `throttle` (0..1). A piston engine never
 * falls under its idle; at a standstill the converter lets the throttle raise it towards the stall speed, and the
 * wheels take over as the car moves off (by 6 m/s the converter has locked). An electric motor turns with the wheels.
 */
export function rpmOf(p: Powertrain, speed: number, gear: number, throttle: number, radius: number, scale = 1): number {
  const g = p.gears[Math.max(0, Math.min(p.gears.length - 1, Math.trunc(gear) || 0))]
  const w = wheelRpmOf(speed, radius) * p.finalDrive * scale * g
  if (p.fuel === 'electric') return Math.min(p.redlineRpm, w)
  const slip = 1 - clamp01(Math.abs(speed) / 6)
  const free = p.idleRpm + (p.stallRpm - p.idleRpm) * clamp01(throttle) * slip
  return Math.min(p.redlineRpm, Math.sqrt(free * free + w * w))
}

/**
 * The revs the ear follows, from `rpm` towards `target` over `dt` seconds: an engine has a flywheel, so it gathers
 * revs faster than it sheds them, and neither at once.
 */
export function revsToward(rpm: number, target: number, dt: number): number {
  if (!(dt > 0) || !Number.isFinite(rpm)) return target
  const tau = target > rpm ? 0.11 : 0.24
  return target + (rpm - target) * Math.exp(-dt / tau)
}

/**
 * How hard the engine is working, 0..1: the throttle where it is known, and what the car's own acceleration (m/s²)
 * says where it is not or says more (a car pulling away is under load whatever the pedal reports).
 */
export function loadOf(throttle: number, accel: number): number {
  return clamp01(Math.max(clamp01(throttle) * 0.9 + 0.1, 0.3 + accel * 0.35))
}

/** How far up its range the engine is, 0 at idle to 1 at eight tenths of the redline (where it is in full voice). */
export const riseOf = (p: Powertrain, rpm: number): number => clamp01((rpm - p.idleRpm) / Math.max(1, p.redlineRpm * 0.8 - p.idleRpm))

/**
 * The exhaust's loudness before distance: with the revs, and much more with the load (a floored throttle is more
 * than twice an idling one at the same revs; a closed one on the overrun falls away to a third).
 */
export function exhaustLevel(p: Powertrain, rpm: number, load: number): number {
  if (p.exhaust <= 0) return 0
  return p.exhaust * (0.13 + 0.33 * riseOf(p, rpm)) * (0.3 + Math.pow(clamp01(load), 1.2))
}

/** The engine's own loudness before distance. An electric motor's is its alert tone: full to 5 m/s, gone by 9 m/s. */
export function engineLevel(p: Powertrain, rpm: number, load: number, speed: number): number {
  if (p.fuel === 'electric') {
    const s = Math.abs(speed)
    return p.engine * 0.2 * (s < 0.15 ? s / 0.15 : 1 - clamp01((s - 5) / 4))
  }
  return p.engine * (0.1 + 0.2 * riseOf(p, rpm)) * (0.55 + 0.45 * clamp01(load))
}

/** The exhaust low-pass's cutoff, Hz: brighter with revs and load, and by the pipe's own factor (the Garage's exhaust). */
export function exhaustCutoff(p: Powertrain, rpm: number, load: number, bright = 1): number {
  return Math.min(16000, (p.cut[0] + rpm * p.cut[1] + clamp01(load) * p.cut[2]) * bright)
}

/** The engine low-pass's cutoff, Hz. */
export function engineCutoff(p: Powertrain, rpm: number, load: number): number {
  if (p.fuel === 'electric') return 2400
  return 260 + rpm * 0.3 + clamp01(load) * 900
}

/** The rate an electric vehicle's alert tone plays at, Hz: it rises with the speed, as a listener expects a motor to. */
export const alertHz = (speed: number): number => 196 * (1 + Math.min(12, Math.abs(speed)) * 0.055)

/**
 * A turbocharger's boost, 0..1, `dt` seconds on: it follows the load once the engine is past 1,400 rpm, slowly up
 * (the turbine has to gather speed) and quickly down.
 */
export function boostToward(boost: number, load: number, rpm: number, dt: number): number {
  const target = clamp01(load) * clamp01((rpm - 1400) / 1800)
  if (!(dt > 0) || !Number.isFinite(boost)) return target
  const tau = target > boost ? 0.45 : 0.14
  return target + (boost - target) * Math.exp(-dt / tau)
}

/**
 * The whine's rate, Hz, and level. An electric motor's follows its turns (order `whineOrder`) and its torque; a
 * turbocharger's follows the boost.
 */
export function whineOf(p: Powertrain, speed: number, load: number, boost: number, radius: number, out: { hz: number; level: number }): void {
  if (p.fuel === 'electric') {
    const turns = (wheelRpmOf(speed, radius) * p.reduction) / 60
    out.hz = Math.min(9000, Math.max(40, turns * p.whineOrder))
    out.level = p.whine * clamp01(Math.abs(speed) / 2.5) * (0.35 + 0.65 * clamp01(load)) * 0.16
  } else {
    out.hz = 2300 + 5200 * clamp01(boost)
    out.level = p.turbo * clamp01(boost) * clamp01(boost) * 0.05
  }
}

/**
 * The roughness noise's level: an engine is never only its note (the valve gear, the injectors, the belts are heard
 * at idle), a petrol one rasps more the harder it is driven, and a diesel knocks loudest at idle.
 */
export function raspLevel(p: Powertrain, rpm: number, load: number): number {
  const r = riseOf(p, rpm)
  return p.fuel === 'diesel' ? p.rasp[1] * (1 - 0.55 * r) * (0.6 + 0.4 * clamp01(load)) : p.rasp[1] * (0.5 + 0.5 * clamp01(load)) * (0.55 + 0.45 * r)
}

/**
 * The Garage's exhaust options as pipes (carBuild.ts `exhaust`: hidden, single, twin, quad, centre twin, side exit,
 * stacks): the loudness and the brightness each multiplies the factory pipe's by, the lift it adds to the pipe's
 * resonances (dB), how much more readily it crackles, and where its tips are.
 */
export interface Pipe { readonly gain: number; readonly bright: number; readonly ring: number; readonly pops: number; readonly at: 'tail' | 'side' | 'stack' }
export const PIPES: readonly Pipe[] = Object.freeze([
  { gain: 1, bright: 1, ring: 0, pops: 1, at: 'tail' },
  { gain: 1.08, bright: 1.12, ring: 0.5, pops: 1.2, at: 'tail' },
  { gain: 1.15, bright: 1.22, ring: 1, pops: 1.5, at: 'tail' },
  { gain: 1.3, bright: 1.5, ring: 3, pops: 2.4, at: 'tail' },
  { gain: 1.25, bright: 1.7, ring: 2, pops: 2.8, at: 'tail' },
  { gain: 1.4, bright: 2, ring: 2, pops: 3.2, at: 'side' },
  { gain: 1.35, bright: 1.4, ring: 4, pops: 1, at: 'stack' },
].map((p) => Object.freeze(p) as Pipe))

/**
 * The Garage's exhaust systems behind those tips (carBuild.ts `exhaustSystem`: factory, sport, straight-through,
 * race), as what each does to the pipe it feeds. A silencer is an acoustic low-pass filter, rated by its insertion
 * loss: the level at the tail with it against the level with a plain pipe in its place (Munjal, Acoustics of Ducts
 * and Mufflers, 2nd ed., 2014, sections 2.10 and 3.6 for the measure, 2.19 to 2.21 for chambers as low-pass
 * filters). Fewer and freer chambers lose less and cut off higher: so each step is louder and brighter, lifts the
 * pipe's resonances a little, and leaves more unburnt fuel to crackle on a lifted throttle.
 */
export const PIPE_SYSTEMS: readonly Omit<Pipe, 'at'>[] = Object.freeze([
  { gain: 1, bright: 1, ring: 0, pops: 1 },
  { gain: 1.08, bright: 1.1, ring: 0.5, pops: 1.4 },
  { gain: 1.18, bright: 1.22, ring: 1, pops: 2 },
  { gain: 1.3, bright: 1.38, ring: 1.5, pops: 2.8 },
].map((p) => Object.freeze(p)))
/** No pipe is louder than the loudest tips alone: what the mix leaves room for (audio.ts TRAIN.pipe). */
const LOUDEST_PIPE = Math.max(...PIPES.map((p) => p.gain))
/** Every system behind every tip, system by system: index tip + PIPES.length × system. The factory system's are PIPES' own. */
const SYSTEM_PIPES: readonly Pipe[] = Object.freeze(PIPE_SYSTEMS.flatMap((s, i) => PIPES.map((p) => (i === 0 ? p : Object.freeze({
  gain: Math.min(LOUDEST_PIPE, p.gain * s.gain), bright: p.bright * s.bright, ring: p.ring + s.ring, pops: p.pops * s.pops, at: p.at,
})))))

/** The number of the pipe a build's exhaust tips (`tip`) on its exhaust system (`system`) make; a number that is no option counts as the factory's. */
export function pipeIndexOf(tip: number, system: number): number {
  const t = Number.isInteger(tip) && tip >= 0 && tip < PIPES.length ? tip : 0
  const s = Number.isInteger(system) && system >= 0 && system < PIPE_SYSTEMS.length ? system : 0
  return t + PIPES.length * s
}

/**
 * The pipe of number `option`: an exhaust tips option alone (0 to 6, the factory system behind it), or pipeIndexOf's
 * number for tips on a system. The factory's for a number that is neither.
 */
export const pipeOf = (option: number): Pipe => SYSTEM_PIPES[Number.isInteger(option) && option >= 0 && option < SYSTEM_PIPES.length ? option : 0]

/**
 * How many crackles a lifted throttle sets off: none unless the engine was pulling above 2,400 rpm and the pedal
 * came right up; then, as often as the powertrain and the pipe are ready to (`u` is a draw in [0, 1)), one to four,
 * and more of them the readier the two are.
 */
export function popsOnLift(p: Powertrain, pipe: Pipe, rpm: number, loadBefore: number, loadNow: number, u: number): number {
  if (p.pops <= 0 || rpm < 2400 || loadBefore < 0.6 || loadNow > 0.25) return 0
  const ready = Math.min(1, p.pops * pipe.pops * 0.4)
  return u < ready ? 1 + Math.min(3, Math.floor(u * 4)) : 0
}

/**
 * The crackle a lifted throttle sets off, as bangs written into `out` in pairs (seconds after the lift, strength
 * 0..1); returns how many. The bangs popsOnLift counts come first, a tenth of a second or so apart; a pipe and an
 * engine ready enough to crackle on most lifts then trail off in smaller ones, closer together. `draw` gives the
 * numbers in [0, 1) the whole burst is made from, so the same draws make the same burst.
 */
export function crackleOf(p: Powertrain, pipe: Pipe, rpm: number, loadBefore: number, loadNow: number, draw: () => number, out: Float32Array): number {
  const room = out.length >> 1
  const bangs = Math.min(room, popsOnLift(p, pipe, rpm, loadBefore, loadNow, draw()))
  if (bangs <= 0) return 0
  let n = 0, t = 0.05 + 0.07 * draw()
  for (let i = 0; i < bangs; i++) {
    out[n * 2] = t; out[n * 2 + 1] = 0.6 + 0.4 * draw(); n++
    t += 0.07 + 0.15 * draw()
  }
  const trail = Math.min(room - n, Math.max(0, Math.floor((p.pops * pipe.pops * 0.4 - 0.3) * 14)))
  for (let i = 0; i < trail; i++) {
    out[n * 2] = t; out[n * 2 + 1] = (0.16 + 0.3 * draw()) * (1 - i / (trail + 2)); n++
    t += 0.035 + 0.075 * draw()
  }
  return n
}

/**
 * Starting an engine. The door shuts and `key` seconds pass; the starter motor turns the engine at `crankRpm` for
 * `crank` seconds (a diesel takes longer), whirring, and every compression drags both down by `drag`; then the engine
 * catches, flares `flare` times past its idle and settles with `settle`. Switched off, it runs down to `stopRpm` in
 * `runDown` seconds and is silent; the door then shuts behind whoever left it, and `leave` seconds later the car is
 * as quiet as any parked one. A driver who pulls away before the engine has caught is not made to wait for it.
 */
export const STARTER = Object.freeze({
  key: 0.32,
  crankRpm: 230,
  crank: Object.freeze({ petrol: 0.55, diesel: 0.9 }),
  drag: 0.14,
  flare: 1.9,
  settle: 0.32,
  /** The starter motor's own whir (starterWave): its rate, Hz, and its level before distance. */
  whirHz: 410,
  whir: 0.07,
  stopRpm: 140,
  runDown: 0.8,
  leave: 0.4,
})

/**
 * What a starting engine does at one moment: whether it sounds yet (0 before the key is turned), the revs it is
 * turned at or flares to, its load, and the starter's whir.
 */
export interface Start { alive: number; rpm: number; load: number; whirHz: number; whir: number }

/**
 * An engine `t` seconds after its key was turned, written into `out`; false once it runs by itself (and at once for
 * an electric motor, which has nothing to turn over).
 */
export function starterAt(p: Powertrain, t: number, out: Start): boolean {
  if (p.fuel === 'electric' || !(t >= 0)) return false
  const crank = STARTER.crank[p.fuel === 'diesel' ? 'diesel' : 'petrol']
  out.alive = 1
  if (t < STARTER.key) { out.alive = 0; out.rpm = STARTER.stopRpm; out.load = 0; out.whirHz = STARTER.whirHz * 0.6; out.whir = 0; return true }
  t -= STARTER.key
  if (t < crank) {
    // One compression for every two cylinders each turn: the beat a listener knows a starter by.
    const beats = (STARTER.crankRpm / 60) * (cylindersOf(p) / 2)
    const dragged = 1 - STARTER.drag * (0.5 - 0.5 * Math.cos(2 * Math.PI * beats * t))
    out.rpm = STARTER.crankRpm * dragged
    out.load = 0.2
    out.whirHz = STARTER.whirHz * dragged * (0.6 + 0.4 * clamp01(t / 0.12))
    out.whir = STARTER.whir
    return true
  }
  const since = t - crank
  if (since > STARTER.settle * 5) return false
  out.rpm = p.idleRpm * (1 + (STARTER.flare - 1) * Math.exp(-since / STARTER.settle))
  out.load = 0.3 + 0.5 * Math.exp(-since / 0.1)
  out.whirHz = STARTER.whirHz
  out.whir = STARTER.whir * (1 - clamp01(since / 0.08))
  return true
}

/**
 * Air let go, as a band of noise struck once that dies away (its centre, Hz; its sharpness; its level before
 * distance; the time constant it dies with, s): a petrol engine's turbocharger dumping its boost when the throttle shuts (a
 * diesel has no throttle to shut, so it does not), and a heavy vehicle's air brakes exhausting as it comes to rest.
 */
export const VENT = Object.freeze({
  blowOff: Object.freeze({ hz: 4600, q: 1.4, level: 0.7, tau: 0.09 }),
  brakes: Object.freeze({ hz: 3400, q: 0.8, level: 1.1, tau: 0.2 }),
})
export interface Vent { readonly hz: number; readonly q: number; readonly level: number; readonly tau: number }

/**
 * A door shut, as a short rendered sound (no band of noise can thud): the latch's click, and `gap` seconds on the
 * door in its frame, which is a few low partials that die within a tenth of a second and the puff of the cabin's air.
 * `level` is its loudness before distance.
 */
export const DOOR = Object.freeze({
  seconds: 0.2,
  gap: 0.022,
  level: 0.28,
  /** The latch: partials (Hz, strength) that die with `latchTau`. */
  latch: Object.freeze([[1700, 0.22], [2350, 0.16], [3100, 0.1]] as const),
  latchTau: 0.004,
  /** The door in its frame: partials (Hz, strength, the time constant each dies with). */
  thud: Object.freeze([[92, 1, 0.034], [141, 0.6, 0.024], [212, 0.32, 0.014]] as const),
  puff: 0.22,
  puffTau: 0.02,
})

/** How many samples a door shut takes at `sampleRate`. */
export const doorLength = (sampleRate: number): number => (sampleRate > 0 && Number.isFinite(sampleRate) ? Math.round(DOOR.seconds * sampleRate) : 0)

/** Renders a door shut into `out` (normally doorLength samples): the same samples for the same rate, silent at both ends. */
export function renderDoor(sampleRate: number, out: Float32Array): void {
  const n = out.length
  if (n === 0 || !(sampleRate > 0)) return
  const at = Math.round(DOOR.gap * sampleRate), fade = Math.max(1, Math.round(0.02 * sampleRate))
  let low = 0, peak = 0
  for (let i = 0; i < n; i++) {
    const t = i / sampleRate
    let s = 0
    // The latch starts on a rising edge of half a millisecond, so nothing steps.
    const click = Math.exp(-t / DOOR.latchTau) * Math.min(1, t / 0.0005)
    for (const [hz, a] of DOOR.latch) s += a * click * Math.sin(2 * Math.PI * hz * t)
    if (i >= at) {
      const u = (i - at) / sampleRate, rise = 1 - Math.exp(-u / 0.0015)
      for (const [hz, a, tau] of DOOR.thud) s += a * rise * Math.exp(-u / tau) * Math.sin(2 * Math.PI * hz * u)
      // The cabin's air: noise through a low-pass near 400 Hz.
      low += (draw(i, 0xd002) * 2 - 1 - low) * Math.min(1, (2 * Math.PI * 400) / sampleRate)
      s += DOOR.puff * 4 * low * rise * Math.exp(-u / DOOR.puffTau)
    }
    if (i >= n - fade) s *= (n - 1 - i) / fade
    out[i] = s
    if (Math.abs(s) > peak) peak = Math.abs(s)
  }
  if (peak > 0) for (let i = 0; i < n; i++) out[i] /= peak
}

/** How hard a turbocharger sighs when the throttle shuts, 0..1: by the boost it was holding, nothing under 0.4 of it. */
export function blowOffOf(p: Powertrain, boostBefore: number, loadNow: number): number {
  if (p.fuel !== 'petrol' || p.turbo <= 0 || loadNow > 0.25 || !(boostBefore >= 0.4)) return 0
  return Math.min(1, p.turbo * clamp01(boostBefore))
}

/** Whether air brakes exhaust now: a vehicle that has them, at rest (under 0.3 m/s) after rolling faster than 2 m/s. */
export const airBrakesOn = (p: Powertrain, fastest: number, speed: number): boolean => p.air && fastest > 2 && Math.abs(speed) < 0.3

/**
 * How fast a car slides sideways, m/s: its velocity across its own heading (forward is (sin h, 0, cos h)).
 */
export const sideSlip = (vx: number, vz: number, heading: number): number => Math.abs(vx * Math.cos(heading) - vz * Math.sin(heading))

/**
 * How loud the tyres squeal, 0..1: from 1.2 m/s of sideways slide, full at 5 m/s; or with the wheels locked by the
 * handbrake above walking pace. A car that is not moving does not squeal.
 */
export function squealLevel(slip: number, speed: number, locked: boolean): number {
  const slide = clamp01((Math.abs(slip) - 1.2) / 3.8)
  return Math.max(slide, locked ? 0.8 * clamp01((Math.abs(speed) - 1.5) / 3) : 0)
}

/** The squeal's pitch, Hz: a tyre sings higher the harder it slides. */
export const squealHz = (slip: number): number => 1050 + 520 * clamp01(slip / 6)

/**
 * Where a vehicle's two voices sit in its own frame, m: the engine (ahead of the origin, x forward) and the exhaust's
 * tips for a pipe (behind; at the sill for a side exit; up behind the cab for stacks), each with its height. An
 * electric vehicle's motor is under its floor.
 */
export function emittersOf(kind: number, pipe: Pipe, out: { engine: [number, number, number]; exhaust: [number, number, number] }): void {
  const k = VEHICLE_KINDS[Number.isInteger(kind) && kind >= 0 && kind < VEHICLE_KINDS.length ? kind : 0]
  const sx = k.scale[0], sy = k.scale[1], sz = k.scale[2]
  const p = POWERTRAINS[KIND_POWERTRAIN[k.id]]
  // x ahead, y up, z to the right.
  if (p.fuel === 'electric') { out.engine[0] = 0; out.engine[1] = 0.3; out.engine[2] = 0 } else { out.engine[0] = 1.2 * sx; out.engine[1] = 0.6; out.engine[2] = 0 }
  if (pipe.at === 'side') { out.exhaust[0] = 0.5 * sx; out.exhaust[1] = 0.3; out.exhaust[2] = CAR.halfWidth * sz }
  else if (pipe.at === 'stack') { out.exhaust[0] = 0.4 * sx; out.exhaust[1] = 1.9 * sy; out.exhaust[2] = 0.6 * sz }
  else { out.exhaust[0] = -CAR.halfLength * sx; out.exhaust[1] = 0.32; out.exhaust[2] = 0.35 * sz }
}
