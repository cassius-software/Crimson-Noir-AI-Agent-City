// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It holds the Garage's dyno (carDyno.ts) to the car it describes. The sheet's times are
 * the physics' equations integrated on paper; here the real car is driven in the real physics (Rapier, in Node),
 * stock and built, a light class and a heavy one, on good tyres and on the tyres it came on, and its 0 to 100 km/h,
 * its quarter mile, its trap speed and its stop from 100 km/h must each be the sheet's within a few per cent. It
 * also holds the sheet to itself: parts that add power make every time shorter, tyres decide the launch of a car
 * with more engine than grip, gearing that runs out sets the top speed of the kinds it does, the city's ceiling
 * sets everyone else's, and the curve's power never passes what the engine has.
 * What breaks if it is removed? The Garage could print times no car drives.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Physics } from './physics.ts'
import { Fleet, type Vehicle } from './vehicles.ts'
import { CAR, STOCK_PERF, VEHICLE_KINDS, type VehicleKind } from './car.ts'
import { STOCK, type Build } from './carBuild.ts'
import { DYNO, dynoOf, kmh, seconds } from './carDyno.ts'
import { perfOf } from './carPerf.ts'
import { KERNEL } from '../02_Define_The_Rules/civic.ts'
import { RING0 } from '../02_Define_The_Rules/ring0.ts'

const H = 1 / 60
const SEED = 11
const FULL: Build = { ...STOCK, intake: 3, exhaustSystem: 3, engine: 3, boost: 2, map: 3, finalDrive: 1, compound: 3, brakes: 3, springs: 3, weight: 3 }
/** The same engine on the tyres the car came on: more force than they hold. */
const FULL_ON_TOURING: Build = { ...FULL, compound: 0 }
const within = (got: number, want: number, share: number, what: string): void => {
  assert.ok(Math.abs(got - want) <= share * want, `${what}: the car ${got.toFixed(3)}, the sheet ${want.toFixed(3)} (±${(share * 100).toFixed(0)} %)`)
}

/** Drives car `v` in the real physics as `build` makes it: a standing start to the quarter mile's line, then a stop from 100 km/h. */
function drive(physics: Physics, fleet: Fleet, v: Vehicle, build: Build | null) {
  const kind = VEHICLE_KINDS[v.kind].id
  const step = () => physics.step(H, (h) => fleet.updateControllers(h))
  const cmd = (throttle: number, brake: number) => fleet.drive(v, { throttle, brake, steer: 0 }, false, true)
  fleet.recover(v, -600, -900, 0)
  v.mode = 'player'
  fleet.setPerf(v, build ? perfOf(build, kind) : null)
  for (let k = 0; k < 120; k++) { cmd(0, 4); step() }
  const rideHeight = fleet.position(v).y
  const z0 = fleet.position(v).z
  let t = 0, hundred: number | null = null, quarter: number | null = null, trap = 0
  while (t < 60 && quarter === null) {
    cmd(1, 0); step(); fleet.clampSpeed(v, RING0.maxVelocity)
    t += H
    const s = fleet.speed(v)
    if (hundred === null && s >= DYNO.hundred) hundred = t
    if (fleet.position(v).z - z0 >= DYNO.quarter) { quarter = t; trap = s }
  }
  // Down to 100 km/h on a closed throttle, then the pedal to the floor.
  let guard = 0
  while (fleet.speed(v) > DYNO.hundred && guard++ < 6000) { cmd(0, 0); step() }
  const from = fleet.speed(v), zb = fleet.position(v).z
  while (fleet.speed(v) > 0.05 && guard++ < 12000) { cmd(0, KERNEL.maxBrake); step() }
  const stop = fleet.position(v).z - zb
  fleet.setPerf(v, null)
  return { kind, rideHeight, hundred, quarter, trap, from, stop }
}

test('the sheet\'s times are the real car\'s: a standing quarter mile and a stop from 100 km/h in the physics', async () => {
  const physics = await Physics.create([], { lamps: [], trees: [], signals: [] })
  const fleet = new Fleet(physics, 8, SEED, { exposeRig: true })
  for (const suv of [false, true]) {
    const v = fleet.vehicles.find((c) => c.suv === suv)
    assert.ok(v)
    const heights: number[] = []
    for (const [name, build] of [['as it came', null], ['fully built', FULL], ['fully built on touring tyres', FULL_ON_TOURING]] as const) {
      const real = drive(physics, fleet, v, build)
      const sheet = dynoOf({ kind: real.kind, perf: perfOf(build, real.kind) })
      const what = `${real.kind} ${name}`
      assert.ok(real.hundred !== null && real.quarter !== null && sheet.zeroTo100 !== null && sheet.quarter !== null, what)
      within(real.hundred, sheet.zeroTo100, 0.03, `${what}, 0 to 100 km/h`)
      within(real.quarter, sheet.quarter.time, 0.02, `${what}, quarter mile`)
      within(real.trap, sheet.quarter.speed, 0.02, `${what}, trap speed`)
      // The stop is measured from the speed the car really had when the pedal went down (a step under 100 km/h).
      within(real.stop * (DYNO.hundred / real.from) ** 2, sheet.braking, 0.03, `${what}, stop from 100 km/h`)
      heights.push(real.rideHeight)
    }
    // Stiffer, shorter springs and a lighter shell: the car stands where it stood.
    for (const y of heights) assert.ok(Math.abs(y - heights[0]) < 0.005, `ride height ${y.toFixed(4)} against ${heights[0].toFixed(4)}`)
  }
})

test('a car as it came: the sheet of the fleet\'s own numbers', () => {
  const sedan = dynoOf({ kind: 'sedan', perf: perfOf(null, 'sedan') })
  assert.equal(sedan.mass, CAR.mass)
  assert.ok(Math.abs(sedan.peakPower - CAR.power / 1000) < 1e-9, 'the whole 90 kW reaches the road')
  assert.equal(sedan.peakThrust, 2 * CAR.engine)
  assert.ok(Math.abs(sedan.powerToWeight - 90 / 1.3) < 1e-9)
  assert.ok(Math.abs(sedan.launch - (2 * CAR.engine) / CAR.mass) < 1e-9)
  assert.equal(sedan.launchLimit, 'engine')
  assert.ok(sedan.zeroTo100 !== null && sedan.zeroTo100 > 7 && sedan.zeroTo100 < 10)
  assert.ok(sedan.quarter !== null && sedan.quarter.time > 15 && sedan.quarter.time < 18)
  // The kernel's 8 m/s² with the air and the tyres' rolling helping: v²/2a is 48.2 m at 8 m/s² alone.
  assert.ok(sedan.braking > 44 && sedan.braking < 48.2)
  assert.equal(sedan.brakingFrom, DYNO.hundred)
  assert.equal(sedan.cornering, CAR.frictionSlip)
  assert.deepEqual([sedan.topSpeed, sedan.topSpeedLimit], [RING0.maxVelocity, 'city'])
  const suv = dynoOf({ kind: 'suv', perf: perfOf(null, 'suv') })
  assert.equal(suv.mass, CAR.suvMass)
  assert.equal(suv.peakThrust, 2 * CAR.engine * 1.25)
  assert.ok(Math.abs(suv.peakPower - CAR.suvPower / 1000) < 1e-9)
})

test('what sets the top speed: the gearing where it runs out, the city\'s ceiling everywhere else', () => {
  const tops = Object.fromEntries(VEHICLE_KINDS.map((k) => {
    const s = dynoOf({ kind: k.id, perf: perfOf(null, k.id) })
    return [k.id, s]
  })) as Record<VehicleKind['id'], ReturnType<typeof dynoOf>>
  for (const kind of ['sedan', 'coupe', 'suv', 'van', 'utility', 'pod'] as const) assert.equal(tops[kind].topSpeedLimit, 'city', kind)
  for (const kind of ['coach', 'truck', 'courier', 'agv', 'forklift'] as const) {
    const s = tops[kind]
    assert.equal(s.topSpeedLimit, 'gearing', kind)
    const redline = perfOf(null, kind).topSpeed
    assert.ok(s.topSpeed > redline * 0.96 && s.topSpeed < redline, `${kind} settles inside its limiter's last 4 %`)
    assert.ok(s.topSpeed < RING0.maxVelocity)
  }
  // A robot that never sees 100 km/h has no 0 to 100, and stops from what it does reach.
  assert.equal(tops.courier.zeroTo100, null)
  assert.ok(tops.courier.brakingFrom < DYNO.hundred && tops.courier.braking < 15)
  assert.ok(tops.courier.quarter !== null && tops.courier.quarter.time > 25)
  // A long final drive lets the coach run on; a short one gives it away for force.
  const long = dynoOf({ kind: 'coach', perf: perfOf({ ...STOCK, finalDrive: 2 }, 'coach') })
  const short = dynoOf({ kind: 'coach', perf: perfOf({ ...STOCK, finalDrive: 1 }, 'coach') })
  assert.ok(long.topSpeed > tops.coach.topSpeed && short.topSpeed < tops.coach.topSpeed)
  assert.ok(short.launch > tops.coach.launch && long.launch < tops.coach.launch)
  // No sheet ever promises more than the city lets a vehicle do.
  for (const s of Object.values(tops)) assert.ok(s.topSpeed <= RING0.maxVelocity)
})

test('parts move the numbers the way they move the car', () => {
  const sheet = (build: Build | null) => dynoOf({ kind: 'coupe', perf: perfOf(build, 'coupe') })
  const stock = sheet(null), full = sheet(FULL), touring = sheet(FULL_ON_TOURING)
  assert.ok(full.zeroTo100! < stock.zeroTo100! * 0.6, 'a whole build takes well over a third off 0 to 100')
  assert.ok(full.quarter!.time < stock.quarter!.time && full.quarter!.speed > stock.quarter!.speed)
  assert.ok(full.braking < stock.braking * 0.82 && full.cornering > stock.cornering && full.mass < stock.mass)
  assert.ok(full.peakPower > stock.peakPower * 2)
  // More engine than the tyres it came on hold: the launch is the tyres', and the same engine on slicks is quicker.
  assert.equal(touring.launchLimit, 'tyres')
  assert.equal(full.launchLimit, 'engine')
  assert.ok(touring.launch < full.launch && touring.zeroTo100! > full.zeroTo100!)
  // μ·g/2 / (1 − μ·h/L): the rear tyres' hold with the load the drive moves onto them.
  const hl = (0.56 + 0.3) / CAR.wheelbase
  assert.ok(Math.abs(touring.launch - (9.81 / 2) / (1 - hl)) < 1e-9)
  // Brakes alone are worth what the tyres let through: race brakes on touring tyres stop no harder than μ·g.
  const brakes = sheet({ ...STOCK, brakes: 3 }), both = sheet({ ...STOCK, brakes: 3, compound: 3 })
  assert.ok(brakes.braking < stock.braking && both.braking < brakes.braking)
  const d = (a: number) => DYNO.hundred ** 2 / (2 * a)
  assert.ok(brakes.braking < d(9.81) && brakes.braking > d(9.81) * 0.93, 'μ·g, with the air and the rolling helping a little')
  assert.ok(both.braking < d(KERNEL.maxBrake * 1.3) && both.braking > d(KERNEL.maxBrake * 1.3) * 0.93)
  // One part at a time, each makes the car quicker or leaves its time alone; none slows it but a long final drive.
  for (const slot of ['intake', 'exhaustSystem', 'engine', 'boost', 'map', 'weight'] as const) {
    let last = stock.zeroTo100!
    for (let v = 1; v < 4; v++) {
      const t = sheet({ ...STOCK, [slot]: v }).zeroTo100!
      assert.ok(slot === 'boost' ? t < stock.zeroTo100! : t < last, `${slot} ${v}: ${t.toFixed(2)} s`)
      last = t
    }
  }
  assert.ok(sheet({ ...STOCK, finalDrive: 1 }).zeroTo100! < stock.zeroTo100!)
  assert.ok(sheet({ ...STOCK, finalDrive: 2 }).zeroTo100! > stock.zeroTo100!)
})

test('the curves: thrust falls and power rises to the engine\'s own, gear by gear, and the same car gives the same sheet', () => {
  for (const kind of ['sedan', 'coupe', 'truck', 'pod'] as const) {
    for (const build of [null, FULL]) {
      const perf = perfOf(build, kind)
      const s = dynoOf({ kind, perf }, 64)
      assert.equal(s.curve.length, 64)
      assert.equal(s.curve[0].speed, 0)
      assert.ok(Math.abs(s.curve[63].speed - s.topSpeed) < 1e-9)
      let gear = 0
      for (let i = 0; i < s.curve.length; i++) {
        const p = s.curve[i]
        assert.ok(p.thrust >= 0 && p.thrust <= s.peakThrust + 1e-9)
        assert.ok(p.power <= s.peakPower + 1e-9 && Math.abs(p.power - (p.thrust * p.speed) / 1000) < 1e-9)
        if (i > 0) assert.ok(p.thrust <= s.curve[i - 1].thrust + 1e-9, 'thrust never grows with speed')
        assert.ok(p.gear >= gear, 'the gearbox only shifts up on the way to the top speed')
        gear = p.gear
        assert.ok(p.rpm >= 0 && Number.isFinite(p.rpm))
      }
      assert.deepEqual(dynoOf({ kind, perf }, 64), s)
    }
  }
  assert.ok(dynoOf({ kind: 'sedan', perf: STOCK_PERF }, 1).curve.length >= 2, 'never fewer than two points')
  assert.equal(seconds(7.94), '7.9 s')
  assert.equal(seconds(null), 'n/a')
  assert.equal(kmh(50), '180 km/h')
})
