// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the Garage's dyno: what a build does to a car, in the numbers a tuner reads. From
 * a car's class and the record a build makes of it (car.ts CarPerf, carPerf.ts perfOf) it draws the thrust and the
 * power at the wheels against road speed, with the gear the car's own gearbox holds there (carSound.ts, the gearbox
 * the car is heard to shift), and it times the car: 0 to 100 km/h, the quarter mile and its trap speed, the top
 * speed and what sets it, the stop from 100 km/h, the cornering limit and the power for its weight.
 *
 * Nothing here is a second opinion of the car: every number is the physics' own equations (carRig.ts drivetrain and
 * roadLoads) integrated along a straight, level road.
 *
 *   m · dv/dt = F_drive(v) − ½·ρ·C_d·A·v² − C_rr·m·g
 *   F_drive(v) = min( 2·F_peak , P / v ) · limiter(v), and no more than the driven tyres hold
 *
 * the road-load equation of Gillespie, Fundamentals of Vehicle Dynamics (1992), chapter 2, with the power-limited
 * and the traction-limited regimes of his equations 2-9 and 2-25. The driven (rear) tyres hold μ times their load,
 * and their load grows with the drive force itself, which acts at the road while the car's mass sits h above it:
 * N_rear = m·g/2 + F·h/L, so the most the rear tyres ever pass on is μ·m·g/2 / (1 − μ·h/L). The stop is the brakes'
 * deceleration (never more than μ·g) with the same drag and rolling resistance helping. carDyno.test.ts drives the
 * real car in the real physics and holds every time here to within a few per cent of it.
 *
 * The city holds every vehicle to RING0.maxVelocity (the kernel's ceiling, 180 km/h): the sheet says so where that,
 * and not the engine or the gearing, is what stops a car going faster.
 * Pure: no DOM, no three.js, no physics library.
 * What breaks if it is removed? The Garage sells parts with nothing to show what they are worth.
 */
import { CAR, RIDE_HEIGHT, VEHICLE_KINDS, chassisBox, revLimit, type CarPerf, type VehicleKind } from './car.ts'
import { KIND_POWERTRAIN, POWERTRAINS, gearOf, rpmOf, wheelRadiusOf } from './carSound.ts'
import { KERNEL } from '../02_Define_The_Rules/civic.ts'
import { RING0 } from '../02_Define_The_Rules/ring0.ts'

const AIR_DENSITY = 1.225
const GRAVITY = 9.81
/** 100 km/h and a quarter of a statute mile. */
export const DYNO = Object.freeze({ hundred: 100 / 3.6, quarter: 402.336, step: 1 / 240, longest: 90 })

/** One point of the sheet's curves. */
export interface DynoPoint {
  /** Road speed, m/s. */
  speed: number
  /** Drive force at the road with the throttle wide open, N (what the tyres pass on of it). */
  thrust: number
  /** That force's power, kW. */
  power: number
  /** The gear the car's gearbox holds there at full throttle (0 is first) and the engine's speed in it, rpm. */
  gear: number
  rpm: number
}

/** What stops a car going faster: its power against the air, its gearing at the redline, or the city's ceiling. */
export type TopSpeedLimit = 'power' | 'gearing' | 'city'

export interface DynoSheet {
  /** Kerb mass, kg. */
  mass: number
  /** Peak power at the wheels, kW, and peak drive force at the road, N. */
  peakPower: number
  peakThrust: number
  /** kW per tonne. */
  powerToWeight: number
  /** Seconds from rest to 100 km/h; null for a car that never gets there. */
  zeroTo100: number | null
  /** The standing quarter mile: seconds, and the speed over the line, m/s; null for a car that takes over DYNO.longest. */
  quarter: { time: number; speed: number } | null
  /** m/s, and what sets it. */
  topSpeed: number
  topSpeedLimit: TopSpeedLimit
  /** Metres to stop from 100 km/h (from the top speed where the car cannot reach 100). */
  braking: number
  brakingFrom: number
  /** The tyres' cornering limit, g. */
  cornering: number
  /** The launch: the car's first acceleration, m/s², and whether its tyres or its engine set it. */
  launch: number
  launchLimit: 'tyres' | 'engine'
  curve: readonly DynoPoint[]
}

/** A car on the dyno: its class, what a build makes of it, and its kind (for the gearbox drawn on the curve). */
export interface DynoCar {
  kind: VehicleKind['id']
  perf: CarPerf
}

interface Model { mass: number; peak: number; power: number; top: number; mu: number; cda: number; hl: number; brake: number }

function modelOf(car: DynoCar): Model {
  const suv = (VEHICLE_KINDS.find((k) => k.id === car.kind) ?? VEHICLE_KINDS[0]).heavy
  const p = car.perf
  const mu = CAR.frictionSlip * p.grip
  return {
    mass: (suv ? CAR.suvMass : CAR.mass) * p.mass,
    // Both driven wheels.
    peak: 2 * CAR.engine * (suv ? 1.25 : 1) * p.force,
    power: (suv ? CAR.suvPower : CAR.power) * p.power,
    top: p.topSpeed,
    mu,
    cda: suv ? CAR.suvDragCoefficient * CAR.suvFrontalArea : CAR.dragCoefficient * CAR.frontalArea,
    hl: (RIDE_HEIGHT + chassisBox(suv).y) / CAR.wheelbase,
    brake: Math.max(KERNEL.maxBrake, Math.min(KERNEL.maxBrake * p.brake, GRAVITY * mu)),
  }
}

/** What the engine and gearing offer at `v`, N, before the tyres have their say. */
const offered = (m: Model, v: number): number => Math.min(m.peak, m.power / Math.max(1, v)) * revLimit(v, m.top)
/** The most the driven tyres pass on, N: μ·N_rear with the load the drive itself moves to the rear. */
const held = (m: Model): number => (m.mu * m.mass * GRAVITY) / 2 / (1 - Math.min(0.95, m.mu * m.hl))
/** Drive force at the road at `v` with the throttle wide open, N. */
const thrustAt = (m: Model, v: number): number => Math.min(offered(m, v), held(m))
/** Aerodynamic drag and rolling resistance at `v`, N (the rolling resistance fades in below 0.5 m/s, as the physics' does). */
const loadsAt = (m: Model, v: number): number => 0.5 * AIR_DENSITY * m.cda * v * v + CAR.rollingResistance * m.mass * GRAVITY * Math.min(1, v / 0.5)

/**
 * The speed a car settles at with the throttle wide open, m/s, and what sets it: where its thrust meets its road
 * loads (bisected: the difference only falls with speed), or the gearing's redline speed when the thrust is cut
 * first, and never more than the city's ceiling.
 */
function topOf(m: Model): { speed: number; limit: TopSpeedLimit } {
  const ceiling = RING0.maxVelocity
  const net = (v: number): number => Math.min(m.peak, m.power / Math.max(1, v)) - loadsAt(m, v)
  let lo = 1, hi = 200
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2
    if (net(mid) > 0) lo = mid
    else hi = mid
  }
  const byPower = lo
  // Under the limiter the car settles where what is left of the thrust meets the loads: inside the last 4 % of the gearing.
  let geared = m.top
  if (byPower > m.top * 0.96) {
    let a = m.top * 0.96, b = m.top
    for (let i = 0; i < 50; i++) {
      const mid = (a + b) / 2
      if (thrustAt(m, mid) - loadsAt(m, mid) > 0) a = mid
      else b = mid
    }
    geared = a
  }
  const own = Math.min(byPower, geared)
  if (own >= ceiling) return { speed: ceiling, limit: 'city' }
  return { speed: own, limit: byPower <= geared ? 'power' : 'gearing' }
}

/**
 * The dyno sheet of `car`: its curves sampled at `samples` speeds from rest to its top speed, and its times. The same
 * car always gives the same sheet.
 */
export function dynoOf(car: DynoCar, samples = 48): DynoSheet {
  const m = modelOf(car)
  const top = topOf(m)
  const kind = VEHICLE_KINDS.findIndex((k) => k.id === car.kind)
  const train = POWERTRAINS[KIND_POWERTRAIN[VEHICLE_KINDS[Math.max(0, kind)].id]]
  const wheel = wheelRadiusOf(Math.max(0, kind))
  // The gearbox drawn is the one heard: its final drive is the factory's times what the build's gearing did to the
  // redline speed (carPerf.ts: topSpeed = redline speed / ratio).
  const factoryTop = ((train.redlineRpm / (train.gears[train.gears.length - 1] * train.finalDrive)) * 2 * Math.PI * wheel) / 60
  const ratio = factoryTop / m.top

  const n = Math.max(2, Math.floor(samples))
  const curve: DynoPoint[] = []
  let peakPower = 0, peakThrust = 0, gear = 0
  for (let i = 0; i < n; i++) {
    const speed = (top.speed * i) / (n - 1)
    const thrust = thrustAt(m, speed)
    const power = (thrust * speed) / 1000
    gear = gearOf(train, speed, gear, wheel, ratio, 1)
    curve.push({ speed, thrust, power, gear, rpm: rpmOf(train, speed, gear, 1, wheel, ratio) })
    if (power > peakPower) peakPower = power
    if (thrust > peakThrust) peakThrust = thrust
  }
  // The engine's whole power reaches the road from the speed where neither its peak force nor the tyres hold it back,
  // if the car gets there under its limiter: the peak may sit between two samples, so it is not left to them.
  const whole = Math.max(1, m.power / m.peak, m.power / held(m))
  if (whole <= Math.min(top.speed, m.top * 0.96)) peakPower = m.power / 1000

  // The run: from rest, throttle wide open, to the quarter mile's line.
  let v = 0, x = 0, t = 0
  let zeroTo100: number | null = null
  let quarter: DynoSheet['quarter'] = null
  const h = DYNO.step
  while (t < DYNO.longest && quarter === null) {
    const a = (thrustAt(m, v) - loadsAt(m, v)) / m.mass
    const next = Math.min(RING0.maxVelocity, Math.max(0, v + a * h))
    const dx = ((v + next) / 2) * h
    if (zeroTo100 === null && next >= DYNO.hundred) zeroTo100 = t + (next > v ? ((DYNO.hundred - v) / (next - v)) * h : h)
    if (x + dx >= DYNO.quarter) {
      const part = dx > 0 ? (DYNO.quarter - x) / dx : 1
      quarter = { time: t + part * h, speed: v + (next - v) * part }
    }
    v = next; x += dx; t += h
  }

  // The stop: brakes at their most from 100 km/h (or from the top speed of a car that never reaches it), the
  // throttle closed, so the engine's own braking helps with the air and the tyres' rolling.
  const from = Math.min(DYNO.hundred, top.speed)
  let bv = from, braking = 0
  while (bv > 0) {
    const a = m.brake + (loadsAt(m, bv) + CAR.engineBraking * bv) / m.mass
    const next = Math.max(0, bv - a * h)
    braking += ((bv + next) / 2) * (next > 0 ? h : bv / a)
    bv = next
  }

  const launch0 = (thrustAt(m, 0) - loadsAt(m, 0)) / m.mass
  return {
    mass: m.mass,
    peakPower,
    peakThrust,
    powerToWeight: m.power / m.mass,
    zeroTo100,
    quarter,
    topSpeed: top.speed,
    topSpeedLimit: top.limit,
    braking,
    brakingFrom: from,
    cornering: m.mu,
    launch: launch0,
    launchLimit: held(m) < offered(m, 0) ? 'tyres' : 'engine',
    curve,
  }
}

/** A time in seconds as the sheet prints it ("7.9 s"), a dash for none. */
export const seconds = (t: number | null): string => (t === null ? 'n/a' : `${t.toFixed(1)} s`)
/** A speed in m/s as km/h, whole. */
export const kmh = (v: number): string => `${Math.round(v * 3.6)} km/h`
