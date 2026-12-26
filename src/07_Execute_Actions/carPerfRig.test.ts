// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It proves a build's numbers on the real car in real Rapier (carRig.ts fitPerf and
 * drivetrain, vehicles.ts Fleet.setPerf). The fleet's own car is untouched to the bit: a car given a build and then
 * made the fleet's own again drives exactly as one that never had it. A built car pulls harder, runs out at its
 * gearing, stops shorter and never longer than the fleet's whatever the pedal, weighs what its shell weighs, stands
 * at the height it stood at on stiffer springs, and carries its tyres to the wheels together with the fleet's own
 * tuning; a rebuild keeps the build; and whatever is sent for a record is clamped, frozen and never the caller's.
 * What breaks if it is removed? A part could lengthen a stop past the envelope the First Law assumes of every car,
 * or the cars nobody built could drift from the ones a network room replays.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Physics } from './physics.ts'
import { CAR, Fleet, type Vehicle } from './vehicles.ts'
import { PERF_RANGE, STOCK_PERF, type CarPerf } from './car.ts'
import { SPRING, comHeight } from './carRig.ts'
import { KERNEL } from '../02_Define_The_Rules/civic.ts'

const H = 1 / 60
const SEED = 11
const NO_FURNITURE = { lamps: [], trees: [], signals: [] }
const BUILT: CarPerf = { power: 2, force: 1.8, grip: 1.35, brake: 1.3, mass: 0.87, stiffness: 2.4, damping: 1.3, topSpeed: 40 }

async function world(count = 4) {
  const physics = await Physics.create([], NO_FURNITURE)
  const fleet = new Fleet(physics, count, SEED, { exposeRig: true })
  const step = (frames = 1) => { for (let k = 0; k < frames; k++) physics.step(H, (h) => fleet.updateControllers(h)) }
  return { physics, fleet, step }
}
/** Car `v` on open ground heading +z, at rest and settled, in the operator's hands. */
function ready(fleet: Fleet, step: (frames?: number) => void, v: Vehicle, perf: CarPerf | null, x = -600): void {
  fleet.recover(v, x, -900, 0)
  v.mode = 'player'
  fleet.setPerf(v, perf)
  for (let k = 0; k < 120; k++) { fleet.drive(v, { throttle: 0, brake: 4, steer: 0 }, false, true); step() }
}
function run(fleet: Fleet, step: (frames?: number) => void, v: Vehicle, frames: number, throttle: number, brake = 0): void {
  for (let k = 0; k < frames; k++) { fleet.drive(v, { throttle, brake, steer: 0 }, false, true); step() }
}
const sedan = (fleet: Fleet): Vehicle => fleet.vehicles.find((c) => !c.suv)!

test('a car made the fleet\'s own again drives exactly as one that never had a build', async () => {
  const states: string[] = []
  for (const dressed of [false, true]) {
    const { fleet, step } = await world()
    const v = sedan(fleet)
    fleet.recover(v, -600, -900, 0)
    v.mode = 'player'
    if (dressed) {
      assert.deepEqual(fleet.setPerf(v, BUILT), BUILT)
      assert.equal(fleet.setPerf(v, null), null)
    }
    assert.equal(fleet.perfOf(v), null)
    run(fleet, step, v, 60, 0, 4)
    run(fleet, step, v, 240, 1)
    for (let k = 0; k < 120; k++) { fleet.drive(v, { throttle: 0.6, brake: 0, steer: 0.2 }, false, true); step() }
    run(fleet, step, v, 120, 0, KERNEL.maxBrake)
    states.push(JSON.stringify(fleet.bodyState(v)))
    assert.equal(fleet.rig(v).mass, CAR.mass)
  }
  assert.equal(states[0], states[1], 'to the bit')
})

test('a built car pulls harder, is lighter, and runs out where its gearing does', async () => {
  const { fleet, step } = await world()
  const v = sedan(fleet)
  const speeds: number[] = []
  for (const perf of [null, BUILT]) {
    ready(fleet, step, v, perf)
    assert.equal(fleet.rig(v).mass, CAR.mass * (perf ? perf.mass : 1))
    assert.ok(Math.abs(fleet.rig(v).body.mass() - CAR.mass * (perf ? perf.mass : 1)) < 1e-3, 'the chassis itself weighs it')
    run(fleet, step, v, 120, 1)
    speeds.push(fleet.speed(v))
  }
  // Two seconds flat out: 4 m/s² as it came; a built car is held by its tyres or its engine well above that.
  assert.ok(Math.abs(speeds[0] - 8) < 0.5, `as it came ${speeds[0].toFixed(2)} m/s`)
  assert.ok(speeds[1] > speeds[0] * 1.7, `built ${speeds[1].toFixed(2)} m/s`)
  // On to the gearing's end: 40 m/s is the redline in top gear, and the drive fades to nothing over its last 4 %.
  run(fleet, step, v, 60 * 25, 1)
  const top = fleet.speed(v)
  assert.ok(top > 40 * 0.96 && top < 40, `settled at ${top.toFixed(2)} m/s`)
  // The fleet's own car has no such end below the city's ceiling.
  ready(fleet, step, v, null)
  run(fleet, step, v, 60 * 25, 1)
  assert.ok(fleet.speed(v) > 45)
})

test('a built car stops shorter, and no record makes any pedal stop longer than the fleet\'s', async () => {
  const { fleet, step } = await world()
  const v = sedan(fleet)
  const stop = (perf: CarPerf | null, pedal: number): number => {
    ready(fleet, step, v, perf)
    fleet.rig(v).body.setLinvel({ x: 0, y: 0, z: 30 }, true)
    step()
    const z0 = fleet.position(v).z
    let guard = 0
    while (fleet.speed(v) > 0.05 && guard++ < 3000) { fleet.drive(v, { throttle: 0, brake: pedal, steer: 0 }, false, true); step() }
    return fleet.position(v).z - z0
  }
  const brakesOnly: CarPerf = { ...STOCK_PERF, brake: 1.3 }
  const worst: CarPerf = { ...STOCK_PERF, power: 2.25, force: 2, mass: 0.8, stiffness: 3, damping: 1.6 }
  for (const pedal of [KERNEL.maxBrake, 4]) {
    const fleets = stop(null, pedal)
    assert.ok(stop(BUILT, pedal) < fleets * 0.82, `pedal ${pedal}: race brakes on slicks`)
    // Brakes with no tyres to match: better, by what the tyres it came on let through (μ·g against 8 m/s²).
    const b = stop(brakesOnly, pedal)
    assert.ok(b < fleets && (pedal < KERNEL.maxBrake || b > fleets * (KERNEL.maxBrake / 9.81) * 0.97), `pedal ${pedal}: brakes alone ${b.toFixed(1)} m against ${fleets.toFixed(1)} m`)
    // Everything that could make a car harder to stop, and nothing that helps: still no longer than the fleet's.
    assert.ok(stop(worst, pedal) <= fleets * 1.005, `pedal ${pedal}: the lightest, stiffest, strongest car`)
  }
})

test('stiffer, shorter springs: the car stands where it stood, and its tyres and springs are the record\'s', async () => {
  const { fleet, step } = await world()
  const v = sedan(fleet)
  ready(fleet, step, v, null)
  const stood = fleet.position(v).y
  type Wheels = { wheelFrictionSlip(i: number): number | null; wheelSuspensionStiffness(i: number): number | null; wheelSuspensionRestLength(i: number): number | null; wheelSuspensionCompression(i: number): number | null; wheelSuspensionRelaxation(i: number): number | null }
  const wheels = (): Wheels => fleet.rig(v).controller as unknown as Wheels
  const near = (a: number | null, b: number) => assert.ok(a !== null && Math.abs(a - b) < 1e-4, `${a} against ${b}`)
  for (const perf of [BUILT, { ...STOCK_PERF, stiffness: 3, damping: 1.6, mass: 0.8 }]) {
    ready(fleet, step, v, perf)
    assert.ok(Math.abs(fleet.position(v).y - stood) < 0.004, `stands at ${fleet.position(v).y.toFixed(4)} m against ${stood.toFixed(4)} m`)
    for (let w = 0; w < 4; w++) {
      near(wheels().wheelFrictionSlip(w), CAR.frictionSlip * perf.grip)
      near(wheels().wheelSuspensionStiffness(w), SPRING.stiffness * perf.stiffness)
      near(wheels().wheelSuspensionCompression(w), SPRING.compression * Math.sqrt(perf.stiffness) * perf.damping)
      near(wheels().wheelSuspensionRelaxation(w), SPRING.relaxation * Math.sqrt(perf.stiffness) * perf.damping)
      near(wheels().wheelSuspensionRestLength(w), CAR.suspension - (9.81 / (4 * SPRING.stiffness)) * (1 - 1 / perf.stiffness))
    }
  }
  // The fleet's tyre tuning and the build's compound multiply, whichever is set last; a rebuild keeps the build.
  ready(fleet, step, v, BUILT)
  assert.equal(fleet.setTuning('grip', 1.2), 1.2)
  for (let w = 0; w < 4; w++) near(wheels().wheelFrictionSlip(w), 1.2 * BUILT.grip)
  const other = fleet.vehicles.find((c) => c !== v)!
  near((fleet.rig(other).controller as unknown as Wheels).wheelFrictionSlip(0), 1.2)
  fleet.rebuild(v)
  assert.deepEqual(fleet.perfOf(v), BUILT)
  assert.equal(fleet.rig(v).mass, CAR.mass * BUILT.mass)
  for (let w = 0; w < 4; w++) {
    near(wheels().wheelFrictionSlip(w), 1.2 * BUILT.grip)
    near(wheels().wheelSuspensionStiffness(w), SPRING.stiffness * BUILT.stiffness)
  }
  // And back: the fleet's own springs, tyres and mass.
  fleet.setPerf(v, null)
  fleet.setTuning('grip', 1)
  assert.equal(fleet.rig(v).mass, CAR.mass)
  for (let w = 0; w < 4; w++) {
    near(wheels().wheelFrictionSlip(w), CAR.frictionSlip)
    near(wheels().wheelSuspensionStiffness(w), SPRING.stiffness)
    near(wheels().wheelSuspensionRestLength(w), CAR.suspension)
  }
  assert.ok(Math.abs(comHeight(false) - 0.86) < 1e-9 && comHeight(true) > comHeight(false))
})

test('whatever is sent for a record is clamped, frozen and not the caller\'s; only that car is touched', async () => {
  const { fleet } = await world()
  const [a, b] = fleet.vehicles
  const sent = { power: 99, force: 99, grip: 0.2, brake: 0.1, mass: 3, stiffness: 99, damping: 99, topSpeed: 1e6 }
  const got = fleet.setPerf(a, sent)
  assert.deepEqual(got, { power: PERF_RANGE.power[1], force: PERF_RANGE.force[1], grip: 1, brake: 1, mass: 1, stiffness: PERF_RANGE.stiffness[1], damping: PERF_RANGE.damping[1], topSpeed: PERF_RANGE.topSpeed[1] })
  assert.ok(Object.isFrozen(got))
  assert.equal(fleet.perfOf(a), got)
  sent.grip = 1.5
  assert.equal(fleet.perfOf(a)!.grip, 1, 'the caller\'s record is not the car\'s')
  assert.throws(() => { (fleet.perfOf(a) as CarPerf).brake = 0.1 }, TypeError)
  assert.equal(fleet.perfOf(b), null)
  for (const garbage of ['fast', 42, [], {}]) assert.deepEqual(fleet.setPerf(a, garbage), STOCK_PERF)
  assert.equal(fleet.setPerf(a, undefined), null)
  assert.equal(fleet.perfOf(a), null)
})
