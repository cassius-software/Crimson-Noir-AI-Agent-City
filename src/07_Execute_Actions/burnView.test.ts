// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It pins a nitrous burn as drawn from outside (burnView.ts) and from the driver's seat
 * (fleetView.ts cabinLamps): every kind's pipes open behind its own tail and above the road; a slot's flames stand at
 * the pipes of the car its player drives, at no size until that player's tank burns, growing and falling away on
 * their time constants; the light on the road lies level under the rear wheels, behind the car whichever way it
 * faces; nothing is drawn while nobody drives or in rain mode; a slot moved to another car starts cold; and the
 * cabin's lamp follows the slot's heat on the driven car alone.
 * What breaks if it is removed? A flame could hang in the air where a car was, light from inside a body, or stay lit
 * on a car its driver left.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { uniform } from 'three/tsl'
import { Quaternion, Vector3 } from 'three/webgpu'
import { CAR, RIDE_HEIGHT, VEHICLE_KINDS, WHEELS } from './car.ts'
import { POSE, type NitrousState } from './simProtocol.ts'

// Vite's `?raw` import, for Node: fleetView.ts takes rain mode, whose WGSL is imported that way.
registerHooks({
  load(url, context, nextLoad) {
    if (!url.endsWith('.wgsl?raw')) return nextLoad(url, context)
    const text = readFileSync(fileURLToPath(url.slice(0, -'?raw'.length)), 'utf8')
    return { format: 'module', source: `export default ${JSON.stringify(text)}`, shortCircuit: true }
  },
})
const { FleetView, PROFILES } = await import('./fleetView.ts')
const { BurnView, FLAME, PIPES, flameLength, heatStep, pipesOf } = await import('./burnView.ts')

const near = (a: number, b: number, tol: number, msg?: string) => assert.ok(Math.abs(a - b) <= tol, msg ?? `${a} ≉ ${b} (±${tol})`)

/** The suspension's length in every test pose, m: the road is this and a wheel's radius under the chassis origin. */
const SUSPENSION = RIDE_HEIGHT - CAR.wheelRadius

/** One car's pose at (x, y, z), turned `yaw` about the world's up, settled on its wheels. */
function setPose(poses: Float32Array, i: number, x: number, y: number, z: number, yaw = 0): void {
  const o = i * POSE.stride
  const q = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), yaw)
  poses[o + POSE.x] = x; poses[o + POSE.y] = y; poses[o + POSE.z] = z
  poses[o + POSE.qx] = q.x; poses[o + POSE.qy] = q.y; poses[o + POSE.qz] = q.z; poses[o + POSE.qw] = q.w
  for (let w = 0; w < 4; w++) poses[o + POSE.wheels + 3 * w] = SUSPENSION
}

/** An instance's matrix as its position, the lengths of its three axes, and its own x axis in the world (read from the columns: a matrix of no size has no rotation to decompose). */
function instance(mesh: { instanceMatrix: { array: ArrayLike<number> } }, i: number): { at: Vector3; scale: Vector3; x: Vector3 } {
  const e = Array.from(mesh.instanceMatrix.array).slice(16 * i, 16 * i + 16)
  const scale = new Vector3(Math.hypot(e[0], e[1], e[2]), Math.hypot(e[4], e[5], e[6]), Math.hypot(e[8], e[9], e[10]))
  const x = scale.x > 0 ? new Vector3(e[0] / scale.x, e[1] / scale.x, e[2] / scale.x) : new Vector3()
  return { at: new Vector3(e[12], e[13], e[14]), scale, x }
}

const BURNING: NitrousState = { tank: 1, burning: true }
const SHUT: NitrousState = { tank: 0.5, burning: false }

test('every kind has two pipes behind its own tail, above the road and inside its width', () => {
  assert.equal(PIPES.length, VEHICLE_KINDS.length)
  for (const [i, kind] of VEHICLE_KINDS.entries()) {
    const p = pipesOf(kind)
    assert.deepEqual(PIPES[i], p)
    const [sx, sy, sz] = kind.scale
    const tail = Math.min(...PROFILES[kind.id].map(([x]) => x)) * sx
    // Clear of the body's bevel (0.06 m out from the profile), so no flame begins inside the shell; and no further than a hand's width.
    assert.ok(p.x < tail - 0.06 && p.x > tail - 0.15, `${kind.id}: the pipes open just behind the tail (${p.x} against ${tail})`)
    // Above the road as drawn (the body's floor is RIDE_HEIGHT under the chassis origin, stretched by the kind).
    assert.ok(p.y > -RIDE_HEIGHT * sy + 0.2, `${kind.id}: ${p.y + RIDE_HEIGHT * sy} m above the road`)
    assert.ok(p.z > 0.25 && p.z < CAR.halfWidth * sz, `${kind.id}: inside the body's width`)
  }
  assert.ok(Object.isFrozen(FLAME) && Object.isFrozen(FLAME.pipe) && Object.isFrozen(FLAME.pool) && Object.isFrozen(PIPES))
})

test('heat: up fast when the tank lights, away slower when it shuts, the same curve at any step, settled at both ends', () => {
  near(heatStep(0, true, FLAME.rise), 1 - Math.exp(-1), 1e-12)
  near(heatStep(1, false, FLAME.fall), Math.exp(-1), 1e-12)
  assert.ok(FLAME.rise < FLAME.fall)
  let h = 0, steps = 0
  while (h < 1) { h = heatStep(h, true, 1 / 60); assert.ok(++steps < 30, 'never full') }
  steps = 0
  while (h > 0) { h = heatStep(h, false, 1 / 60); assert.ok(++steps < 90, 'never out') }
  for (const dt of [0, -1, Number.NaN, Infinity]) assert.equal(heatStep(0.3, true, dt), 0.3, `dt ${dt}`)
  assert.equal(heatStep(Number.NaN, true, 0), 0)
  assert.equal(heatStep(9, false, 0), 1)
  // The flame shortens as the bottle empties, and no tank reading makes it longer or shorter than its ends.
  assert.equal(flameLength(1), FLAME.length[0])
  assert.equal(flameLength(0), FLAME.length[1])
  assert.ok(flameLength(0.5) < FLAME.length[0] && flameLength(0.5) > FLAME.length[1])
  assert.equal(flameLength(7), FLAME.length[0])
  assert.equal(flameLength(Number.NaN), FLAME.length[1])
})

test('BurnView: a slot per player behind the car they drive; no size until the tank burns; the flames at the pipes, the pool level on the road', () => {
  const kinds = [0, 5, 8]
  const view = new BurnView(uniform(1))
  assert.equal(view.flames.count, FLAME.slots * 2)
  assert.equal(view.pool.count, FLAME.slots)
  assert.deepEqual(view.meshes.map((m) => m.name), ['NitrousFlames', 'NitrousGlow'])
  // Hidden from the start: the boot compiles and draws what is shown, and these two are built when a wheel is first
  // taken instead (the boot's one first frame on a software adapter had no room for them: burnView.ts).
  for (const m of view.meshes) assert.ok(!m.castShadow && !m.frustumCulled && !m.visible, `${m.name}: light casts no shadow, and the boot neither compiles nor draws it`)
  const poses = new Float32Array(kinds.length * POSE.stride)
  setPose(poses, 0, 10, RIDE_HEIGHT, 0)
  // The SUV faces +z's opposite: turned a quarter turn, so its tail points along +z.
  setPose(poses, 1, 40, RIDE_HEIGHT + 2, -5, Math.PI / 2)
  setPose(poses, 2, 80, RIDE_HEIGHT, 0)

  // Nobody drives: nothing is drawn.
  view.sync(poses, kinds, [-1], [null], 0)
  assert.ok(!view.flames.visible && !view.pool.visible)
  for (let i = 0; i < FLAME.slots * 2; i++) assert.equal(instance(view.flames, i).scale.length(), 0)

  // Player 1 sits in car 0, the tank shut: the slot stands at the pipes at no size, so its history is the car's.
  view.sync(poses, kinds, [0], [SHUT], 1)
  assert.ok(view.flames.visible && view.pool.visible)
  assert.equal(view.heat(0), 0)
  const sedan = pipesOf(VEHICLE_KINDS[0])
  for (const [side, z] of [[0, sedan.z], [1, -sedan.z]] as const) {
    const f = instance(view.flames, side)
    near(f.at.x, 10 + sedan.x, 1e-5); near(f.at.y, RIDE_HEIGHT + sedan.y, 1e-5); near(f.at.z, z, 1e-5)
    assert.equal(f.scale.length(), 0, 'no size while the tank is shut')
  }
  assert.equal(instance(view.pool, 0).scale.length(), 0)

  // The tank lights: within a tenth of a second the flames stand near full, the pool is laid.
  for (let t = 1; t <= 1.1; t += 1 / 60) view.sync(poses, kinds, [0], [BURNING], t)
  assert.ok(view.heat(0) > 0.8, `heat ${view.heat(0)}`)
  for (let t = 1.1; t <= 1.5; t += 1 / 60) view.sync(poses, kinds, [0], [BURNING], t)
  assert.equal(view.heat(0), 1)
  const flame = instance(view.flames, 0)
  assert.ok(flame.scale.x > FLAME.length[0] * (1 - FLAME.waver) - 1e-6 && flame.scale.x < FLAME.length[0] * (1 + FLAME.waver) + 1e-6, `as long as a full tank's flame (${flame.scale.x})`)
  assert.ok(flame.scale.y > FLAME.radius * (1 - FLAME.waver) - 1e-6 && flame.scale.y < FLAME.radius * (1 + FLAME.waver) + 1e-6)
  near(flame.x.x, 1, 1e-6, 'along the car: the shell runs back from the pipe (its own −x)')
  const heats = [...(view.flames.geometry.getAttribute('heat').array as Float32Array)]
  assert.deepEqual(heats.slice(0, 2), [1, 1])
  assert.ok(heats.slice(2).every((h) => h === 0), 'the other slots are cold')
  const pool = instance(view.pool, 0)
  near(pool.at.y, FLAME.pool.lift, 1e-5, 'on the road under the rear wheels, lifted clear of it')
  near(pool.at.x, 10 + sedan.x - FLAME.pool.behind, 1e-5, 'behind the tail')
  near(pool.at.z, 0, 1e-5)
  near(pool.scale.x, FLAME.pool.length, 1e-5); near(pool.scale.z, FLAME.pool.width, 1e-5)
  // Behind the tail at its near edge too: the pool reaches under the bumper and no further forward than the rear axle.
  assert.ok(pool.at.x + FLAME.pool.length / 2 < 10 + WHEELS[2][0] + 1.5, 'the pool does not reach the cabin')

  // It shuts: the heat falls away and the flames end at no size.
  for (let t = 1.5; t <= 3; t += 1 / 60) view.sync(poses, kinds, [0], [SHUT], t)
  assert.equal(view.heat(0), 0)
  assert.equal(instance(view.flames, 0).scale.length(), 0)
  assert.equal(instance(view.pool, 0).scale.length(), 0)

  // Two players: the second in the SUV, raised and turned; its slot is 1, its pool level and behind it along +z.
  for (let t = 3; t <= 3.5; t += 1 / 60) view.sync(poses, kinds, [0, 1], [SHUT, BURNING], t)
  assert.equal(view.heat(0), 0)
  assert.equal(view.heat(1), 1)
  const suv = pipesOf(VEHICLE_KINDS[5])
  const second = instance(view.flames, 2)
  near(second.at.x, 40 + suv.z * Math.sin(Math.PI / 2), 1e-4)
  near(second.at.z, -5 - suv.x, 1e-4, 'a quarter turn about up carries the car\'s −x to +z')
  near(second.at.y, RIDE_HEIGHT + 2 + suv.y, 1e-5)
  const pool2 = instance(view.pool, 1)
  near(pool2.at.y, 2 + FLAME.pool.lift, 1e-5, 'level on its own road')
  near(pool2.at.x, 40, 1e-4)
  near(pool2.at.z, -5 - (suv.x - FLAME.pool.behind), 1e-4)
  near(Math.abs(pool2.x.z), 1, 1e-6, 'turned the car\'s way')
  near(pool2.x.y, 0, 1e-9, 'and level')

  // The second player takes the truck mid-burn: the slot starts cold behind it (its heat was the SUV's).
  view.sync(poses, kinds, [0, 2], [SHUT, BURNING], 3.5 + 1 / 60)
  assert.ok(view.heat(1) > 0 && view.heat(1) < 0.5, `cold start: ${view.heat(1)}`)
  near(instance(view.flames, 2).at.x, 80 + pipesOf(VEHICLE_KINDS[8]).x, 1e-4)

  // Rain mode: every slot is out at once and nothing is drawn.
  view.sync(poses, kinds, [0, 2], [BURNING, BURNING], 3.6, false)
  assert.ok(!view.flames.visible && !view.pool.visible)
  assert.equal(view.heat(0), 0)
  assert.equal(view.heat(1), 0)
  // A car index the poses do not hold, and a tank that is not there: nothing, and no throw.
  view.sync(poses, kinds, [7, 0], undefined, 3.7)
  assert.equal(view.heat(0), 0)
  assert.equal(view.heat(1), 0)
  assert.equal(instance(view.flames, 0).scale.length(), 0)
})

test('the cabin lamp follows its slot on the driven car alone, and goes dark on a car its driver left', () => {
  const kinds = [0, 0, 5]
  const fleet = new FleetView(kinds, kinds.map(() => 0x808080), uniform(0))
  const lamp = (k: number) => [...(fleet.bodies[k].geometry.getAttribute('burn').array as Float32Array)]
  for (const body of fleet.bodies) assert.ok(body.geometry.getAttribute('burn'), `${body.name} carries the lamp's attribute (its material reads it)`)
  assert.deepEqual(lamp(0), [0, 0])
  const heat = [0.75, 0.5]
  const of = { heat: (k: number) => heat[k] ?? 0 }
  fleet.cabinLamps([1, 2], of)
  assert.deepEqual(lamp(0), [0, 0.75], 'player 1 drives the second sedan')
  assert.deepEqual(lamp(5), [0.5], 'player 2 the SUV')
  // Player 1 steps out mid-burn; player 2 moves to the first sedan.
  heat[1] = 1
  fleet.cabinLamps([-1, 0], of)
  assert.deepEqual(lamp(0), [1, 0], 'the car left goes dark, the car taken is lit')
  assert.deepEqual(lamp(5), [0])
  // Out of range and non-numbers are nobody's car.
  fleet.cabinLamps([99, Number.NaN], of)
  assert.deepEqual(lamp(0), [0, 0])
})
