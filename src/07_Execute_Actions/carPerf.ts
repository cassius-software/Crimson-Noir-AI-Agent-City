// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It says what each part of a build's Performance group (carBuild.ts) does to a car, as
 * numbers the physics can be given (car.ts CarPerf): the power and the drive force at the wheels, the tyres' grip, the
 * brakes, the mass, the springs and dampers, and the speed the gearing runs out at. One table a slot, each row an
 * option, each number argued from the vehicle-dynamics and engine literature rather than picked to feel fast (below).
 * Pure: no DOM, no three.js, no physics. The page asks perfOf for the car it dresses and sends the record to the
 * physics worker (engine.ts, simCore.ts 'carPerf'); the dyno integrates the same record (carDyno.ts).
 * What breaks if it is removed? A Performance part is a word on a card: the car that wears it drives as it came.
 *
 * - Power. An engine's power is its air flow times what the fuel gives: P = η_f · η_v · ρ_a,i · V_d · N · Q_HV · (F/A) / n_R
 *   (Heywood, Internal Combustion Engine Fundamentals, 2nd ed., 2018, section 2.9). An intake and an exhaust act on
 *   the volumetric efficiency η_v, by a few per cent each (his chapter 6: flow losses, ram and tuning effects, and the
 *   back pressure the burnt gas leaves against); a ported head and cams on η_v at high speed; a longer stroke on the
 *   displaced volume V_d, which is torque at every speed; forced induction on the inlet air density ρ_a,i. A
 *   compressor at a pressure ratio of 1.5, cooled back to 50 °C, gives air 1.5 × 298 / 323 = 1.38 times as dense, and
 *   the turbine's back pressure or the supercharger's own drive takes some of that back: 1.30 for one turbocharger,
 *   1.28 for a supercharger (which is driven from idle, so its force comes with it), 1.42 for two turbochargers at a
 *   higher ratio. A map leans on what is there: a few per cent on an engine that breathes at one atmosphere, about
 *   twice that on one whose boost it can raise.
 * - Grip. The peak friction of a road tyre on dry asphalt is 0.8 to 1.0 (Wong, Theory of Ground Vehicles, 4th ed.,
 *   2008, table 1.2; Bosch Automotive Handbook, 9th ed., 2014, "Adhesion to the road"), and a racing tyre's reaches
 *   1.8 (the same Bosch table). The class's tyre is 1.0 (car.ts CAR.frictionSlip); sport, semi-slick and slick
 *   compounds are 1.08, 1.2 and 1.35 times it.
 * - Brakes. One stop from road speed is limited by the tyres, not the brakes (Limpert, Brake Design and Safety, 3rd
 *   ed., 2011, chapter 7): the class's brakes give 8 m/s² (KERNEL.maxBrake) under a tyre limit of 9.8, so better
 *   brakes are worth up to that limit and no more until the tyres are better too. The table says so by itself.
 * - Mass. Stripping a cabin, light panels and a bare shell take about 4, 8 and 13 per cent of a road car's kerb mass.
 * - Springs. Ride frequency f = (1/2π)·√(K/m) is 1.0 to 1.5 Hz for a road car, 1.5 to 2.5 Hz for a sports or
 *   non-aero race car and 2.0 to 3.0 Hz and over with downforce (Milliken and Milliken, Race Car Vehicle Dynamics,
 *   1995, chapter 16; the same ranges in dampers' makers' notes). The rig's four springs of 30 s⁻² each times the
 *   chassis mass give f = √(4·30)/2π = 1.74 Hz, a firm road car; the three steps are 2.0, 2.3 and 2.7 Hz, so the
 *   stiffness is their square over 1.74's. Dampers hold their damping ratio over the stiffer spring (their
 *   coefficient grows with its root) and each step adds a little to the ratio, as a race damper does (the same
 *   chapter 22: 0.65 to 0.7 of critical against a road car's 0.2 to 0.4 in ride).
 * - Gearing. The road speed at the redline in top gear is v = N_redline · 2π · r / (60 · g_top · g_final), from the
 *   same gearbox the car is heard to shift (carSound.ts POWERTRAINS). A shorter final drive multiplies the force at
 *   the wheels and divides that speed by the same number; a longer one the other way.
 */
import { CAR, PERF_RANGE, STOCK_PERF, VEHICLE_KINDS, clampPerf, type CarPerf, type VehicleKind } from './car.ts'
import type { Build } from './carBuild.ts'
import { KIND_POWERTRAIN, POWERTRAINS, type Powertrain } from './carSound.ts'

/** [power, force] an option multiplies the engine's by. */
type Engine = readonly [power: number, force: number]

/** What each option of each Performance slot is worth, by option index (0 is the car as it came). */
export const PERF_PARTS = Object.freeze({
  intake: [[1, 1], [1.02, 1.01], [1.04, 1.02], [1.07, 1.03]] as readonly Engine[],
  exhaustSystem: [[1, 1], [1.02, 1.01], [1.04, 1.02], [1.06, 1.03]] as readonly Engine[],
  engine: [[1, 1], [1.06, 1.03], [1.1, 1.06], [1.16, 1.14]] as readonly Engine[],
  /** One turbocharger, two, a supercharger: the turbine wakes late (less force for its power), the belt does not. */
  boost: [[1, 1], [1.3, 1.15], [1.42, 1.24], [1.28, 1.28]] as readonly Engine[],
  /** The share a map adds on an engine at one atmosphere; MAP_ON_BOOST times it on one whose boost it can raise. */
  map: [0, 0.03, 0.05, 0.07] as readonly number[],
  /** What the same map adds to an electric motor's power and force: the inverter's current limit raised. */
  mapElectric: [0, 0.05, 0.1, 0.15] as readonly number[],
  /** The final drive's ratio against the factory's: factory, short, long. */
  finalDrive: [1, 1.12, 0.9] as readonly number[],
  compound: [1, 1.08, 1.2, 1.35] as readonly number[],
  brakes: [1, 1.1, 1.2, 1.3] as readonly number[],
  /** Ride frequency, Hz: the rig's own, then three steps. */
  springs: [1.74, 2.0, 2.3, 2.7] as readonly number[],
  /** What each step multiplies the damping ratio by. */
  dampers: [1, 1.07, 1.19, 1.31] as readonly number[],
  weight: [1, 0.96, 0.92, 0.87] as readonly number[],
})
export const MAP_ON_BOOST = 2.2

const at = <T>(list: readonly T[], i: number): T => list[Number.isInteger(i) && i >= 0 && i < list.length ? i : 0]

/** The powertrain a kind of vehicle has (the sedan's for an id that is no kind). */
function trainOf(kind: VehicleKind['id']): { train: Powertrain; wheel: number } {
  const k = VEHICLE_KINDS.find((v) => v.id === kind) ?? VEHICLE_KINDS[0]
  return { train: POWERTRAINS[KIND_POWERTRAIN[k.id]], wheel: CAR.wheelRadius * k.wheel }
}

/** The road speed at which `kind`'s engine reaches its redline in top gear on the factory's final drive, m/s. */
export function redlineSpeed(kind: VehicleKind['id']): number {
  const { train, wheel } = trainOf(kind)
  const overall = train.gears[train.gears.length - 1] * train.finalDrive
  return ((train.redlineRpm / overall) * 2 * Math.PI * wheel) / 60
}

/**
 * What `build` makes of a car of `kind`: the record the physics is given (inside PERF_RANGE). A build of none, or one
 * whose Performance slots are all as the car came, is the car as it came, with its own gearing's top speed. An
 * electric kind's intake, exhaust system, engine build and forced induction count for nothing, whatever the record
 * says (carBuild.ts fits drops them before a build is worn; this does not rely on it).
 */
export function perfOf(build: Build | null, kind: VehicleKind['id']): CarPerf {
  const { train } = trainOf(kind)
  const top = redlineSpeed(kind)
  if (!build) return clampPerf({ ...STOCK_PERF, topSpeed: top })
  const electric = train.fuel === 'electric'
  let power = 1, force = 1
  if (electric) {
    const m = 1 + at(PERF_PARTS.mapElectric, build.map)
    power *= m; force *= m
  } else {
    for (const [p, f] of [at(PERF_PARTS.intake, build.intake), at(PERF_PARTS.exhaustSystem, build.exhaustSystem), at(PERF_PARTS.engine, build.engine), at(PERF_PARTS.boost, build.boost)]) {
      power *= p; force *= f
    }
    const m = 1 + at(PERF_PARTS.map, build.map) * (build.boost > 0 ? MAP_ON_BOOST : 1)
    power *= m; force *= m
  }
  const drive = at(PERF_PARTS.finalDrive, build.finalDrive)
  const hz = at(PERF_PARTS.springs, build.springs)
  return clampPerf({
    power,
    force: force * drive,
    grip: at(PERF_PARTS.compound, build.compound),
    brake: at(PERF_PARTS.brakes, build.brakes),
    mass: at(PERF_PARTS.weight, build.weight),
    stiffness: (hz / PERF_PARTS.springs[0]) ** 2,
    damping: at(PERF_PARTS.dampers, build.springs),
    topSpeed: top / drive,
  })
}

/** Whether `perf` is a car as it came in everything but its gearing's own top speed. */
export function isStockPerf(perf: CarPerf): boolean {
  return perf.power === 1 && perf.force === 1 && perf.grip === 1 && perf.brake === 1 && perf.mass === 1 && perf.stiffness === 1 && perf.damping === 1
}

export { PERF_RANGE, STOCK_PERF }
