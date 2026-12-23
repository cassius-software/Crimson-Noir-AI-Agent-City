// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It pins a nitrous burn as drawn from outside (burnView.ts) and from the driver's seat
 * (fleetView.ts cabinLamps): every kind's pipes open behind its own tail and above the road; a slot's flames stand at
 * the pipes of the car its player drives, at no size until that player's tank burns, growing and falling away on
 * their time constants; the light on the road lies level under the rear wheels, behind the car whichever way it
 * faces; nothing is drawn while nobody drives or in rain mode; a slot moved to another car starts cold; and the
 * cabin's lamp follows the slot's heat on the driven car alone. On a car the workshop has built (builtCar.ts) the
 * flames come out of the exhaust tips its build wears, where the kit draws them, blowing the way the tip points and
 * sitting down with the body, and the built car's own cabin has the lamp.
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
import { CAR, KIND, RIDE_HEIGHT, VEHICLE_KINDS, WHEELS } from './car.ts'
import { BUILD_SLOTS, STOCK, fitBuild } from './carBuild.ts'
import { kitShapes } from './carKit.ts'
import { PIPES as SOUND_PIPES } from './carSound.ts'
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
const { BurnView, FLAME, PIPES, flameLength, flamesOf, heatStep, pipesOf } = await import('./burnView.ts')
const { BuiltCars } = await import('./builtCar.ts')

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

test('flamesOf: a car as it came has its two pipes; a build\'s flames stand at the mouths of the tips its kit draws, blowing the way they point', () => {
  const BEVEL = 0.06
  for (const kind of VEHICLE_KINDS) {
    const [sx, sy, sz] = kind.scale
    const pipes = pipesOf(kind)
    const came = flamesOf(kind)
    assert.equal(came.way, 'back')
    assert.deepEqual(came.mouths, [{ x: pipes.x, y: pipes.y, z: pipes.z }, { x: pipes.x, y: pipes.y, z: -pipes.z }], `${kind.id}: the pipes it came with`)
    assert.equal(flamesOf(kind, 0), came, 'worked out once')
    for (const odd of [-1, 1.5, Number.NaN, 99]) assert.equal(flamesOf(kind, odd).mouths.length, 2, `${kind.id}: no such tip (${odd}) is the pipes it came with`)
    const tail = Math.min(...PROFILES[kind.id].map(([x]) => x))
    for (let option = 1; option < SOUND_PIPES.length; option++) {
      const fitted = fitBuild({ ...STOCK, exhaust: option }, kind.id)
      const flames = flamesOf(kind, option)
      const where = `${kind.id}, tips ${option}`
      // A kind that cannot wear the tips (an electric pod has no exhaust) keeps the pipes it came with.
      if (fitted.exhaust !== option) { assert.deepEqual(flames, came, where); continue }
      const tips = kitShapes(kind.id, fitted).filter((shape) => shape.part === 'exhaust')
      assert.ok(tips.length > 0, where)
      assert.ok(flames.mouths.length >= 1 && flames.mouths.length <= 2, `${where}: one flame or two (the view has two to a slot)`)
      const at = SOUND_PIPES[option].at
      assert.equal(flames.way, at === 'side' ? 'side' : at === 'stack' ? 'up' : 'back', `${where}: the flame blows where the sound says the pipe is`)
      for (const m of flames.mouths) {
        if (flames.way === 'back') {
          // Behind everything the body and its kit draw, level with the tips, and within the car's width.
          assert.ok(m.x < (tail - BEVEL) * sx - 1e-9, `${where}: behind the tail's bevel (${m.x})`)
          assert.ok(Math.abs(m.z) < CAR.halfWidth * sz, where)
          const level = tips.some((shape) => shape.axis === 'x' && Math.min(...shape.poly.map(([, y]) => y)) <= m.y / sy + RIDE_HEIGHT && m.y / sy + RIDE_HEIGHT <= Math.max(...shape.poly.map(([, y]) => y)))
          assert.ok(level, `${where}: at the height of a tip`)
        } else if (flames.way === 'side') {
          // Out past the body's skin and its bevel, on the side the tube ends, under the sill.
          assert.ok(Math.abs(m.z) > (CAR.halfWidth + BEVEL) * sz - 0.03, `${where}: outside the skin (${m.z})`)
          assert.ok(tips.some((shape) => shape.axis === 'z' && Math.sign(shape.a1) === Math.sign(m.z)), `${where}: on the tube's side`)
          assert.ok(m.y + RIDE_HEIGHT > 0.05 && m.y + RIDE_HEIGHT < 0.6, `${where}: under the sill, above the road`)
        } else {
          // Over the top of a stack, above the driver's eye.
          const top = Math.max(...tips.flatMap((shape) => shape.poly.map(([, y]) => y)))
          near(m.y, (top - RIDE_HEIGHT) * sy + FLAME.tip, 1e-9, `${where}: at the stack's top`)
          assert.ok(m.y + RIDE_HEIGHT > 1.6, `${where}: above the cab's glass (${m.y + RIDE_HEIGHT})`)
        }
      }
    }
  }
  // The sedan's, by its numbers: one tip to the right, two side by side, four as a flame to each side, two at the middle.
  const sedan = VEHICLE_KINDS[KIND.sedan]
  const names = BUILD_SLOTS.exhaust.options
  const tips = (name: string) => flamesOf(sedan, names.indexOf(name))
  assert.deepEqual(tips('single').mouths.map((m) => +m.z.toFixed(3)), [0.52])
  assert.deepEqual(tips('twin').mouths.map((m) => +m.z.toFixed(3)), [0.44, 0.57])
  assert.deepEqual(tips('quad').mouths.map((m) => +m.z.toFixed(3)), [-0.505, 0.505])
  assert.deepEqual(tips('centre twin').mouths.map((m) => +m.z.toFixed(3)), [-0.065, 0.065])
  near(tips('single').mouths[0].x, pipesOf(sedan).x, 1e-9, 'as far behind the tail as the pipes it came with')
  assert.ok(tips('single').mouths[0].y < pipesOf(sedan).y - 0.05, 'and lower: the tips hang under the bumper')
  assert.equal(tips('side exit').mouths.length, 1)
  assert.ok(tips('side exit').mouths[0].z > 0 && tips('side exit').mouths[0].x > -CAR.wheelbase / 2, 'out of the right sill, ahead of the rear wheel')
  assert.deepEqual(flamesOf(VEHICLE_KINDS[KIND.truck], names.indexOf('stacks')).mouths.map((m) => Math.sign(m.z)), [1, -1])
})

test('BurnView on a built car: the flames at its tips, set down with its stance, blowing their way; the pool where they blow; the lamp in its own cabin', () => {
  const kinds = [KIND.sedan, KIND.sedan, KIND.truck]
  const view = new BurnView(uniform(1))
  const poses = new Float32Array(kinds.length * POSE.stride)
  setPose(poses, 0, 10, RIDE_HEIGHT, 0)
  setPose(poses, 1, 40, RIDE_HEIGHT, -5, Math.PI / 2)
  setPose(poses, 2, 80, RIDE_HEIGHT, 0)
  const names = BUILD_SLOTS.exhaust.options
  const wears: ({ exhaust: number; drop: number } | null)[] = [{ exhaust: names.indexOf('single'), drop: 0.09 }, { exhaust: names.indexOf('side exit'), drop: 0.03 }, { exhaust: names.indexOf('stacks'), drop: -0.04 }]
  const worn = { buildOf: (i: number) => wears[i] ?? null, dropOf: (i: number) => wears[i]?.drop ?? 0 }
  const burn = (drivings: number[], from: number): void => { for (let t = from; t <= from + 0.5; t += 1 / 60) view.sync(poses, kinds, drivings, drivings.map(() => BURNING), t, true, worn) }

  // One tip under the tail to the right: one flame there, lowered with the body; the slot's other flame has no size.
  burn([0], 0)
  const single = flamesOf(VEHICLE_KINDS[KIND.sedan], wears[0]!.exhaust).mouths[0]
  const one = instance(view.flames, 0)
  near(one.at.x, 10 + single.x, 1e-5); near(one.at.y, RIDE_HEIGHT + single.y - 0.09, 1e-5); near(one.at.z, single.z, 1e-5)
  assert.ok(one.scale.x > 0.5)
  near(one.x.x, 1, 1e-6, 'blowing back')
  assert.equal(instance(view.flames, 1).scale.length(), 0, 'one mouth, one flame')
  const pool = instance(view.pool, 0)
  near(pool.at.x, 10 + single.x - FLAME.pool.behind, 1e-5, 'the light behind the tip')
  near(pool.at.z, single.z, 1e-5, 'and to its side of the car')

  // The same car as the fleet draws it (no build): the two pipes it came with, at their own height.
  view.sync(poses, kinds, [0], [BURNING], 0.6, true, { buildOf: () => null, dropOf: () => 0 })
  const stock = pipesOf(VEHICLE_KINDS[KIND.sedan])
  near(instance(view.flames, 0).at.y, RIDE_HEIGHT + stock.y, 1e-5)
  assert.ok(instance(view.flames, 1).scale.x > 0.5, 'two flames again')

  // A side exit on a car turned a quarter turn (its right is the world's −x): the flame blows out to its right, from
  // under the sill, and the pool lies beside the car on that side, lengthways across it.
  burn([1], 1)
  const side = flamesOf(VEHICLE_KINDS[KIND.sedan], wears[1]!.exhaust).mouths[0]
  const out = instance(view.flames, 0)
  near(out.at.x, 40 + side.z, 1e-4); near(out.at.z, -5 - side.x, 1e-4); near(out.at.y, RIDE_HEIGHT + side.y - 0.03, 1e-5)
  // The flame's own −x is the way it blows: the car's right.
  near(-out.x.x, 1, 1e-6, 'out to the car\'s right (the world\'s +x after a quarter turn)')
  near(out.x.z, 0, 1e-6)
  assert.equal(instance(view.flames, 1).scale.length(), 0)
  const beside = instance(view.pool, 0)
  near(beside.at.x, 40 + side.z + FLAME.pool.behind, 1e-4, 'beside the car, where the flame blows')
  near(beside.at.z, -5 - side.x, 1e-4)
  near(Math.abs(beside.x.x), 1, 1e-6, 'lying the flame\'s way')
  near(beside.scale.x, FLAME.pool.length, 1e-5)

  // Stacks on the truck, its body raised: a flame up out of each, above the cab; the light round the car beneath.
  burn([2], 2)
  const stacks = flamesOf(VEHICLE_KINDS[KIND.truck], wears[2]!.exhaust).mouths
  for (const [i, m] of stacks.entries()) {
    const up = instance(view.flames, i)
    near(up.at.x, 80 + m.x, 1e-5); near(up.at.y, RIDE_HEIGHT + m.y + 0.04, 1e-5); near(up.at.z, m.z, 1e-5)
    near(-up.x.y, 1, 1e-6, 'blowing up')
    assert.ok(up.scale.x > 0.5)
  }
  const under = instance(view.pool, 0)
  near(under.at.x, 80 + stacks[0].x, 1e-5); near(under.at.z, 0, 1e-5); near(under.at.y, FLAME.pool.lift, 1e-5)

  // The lamp: a built car is not the fleet's instance, so its own material carries it (the same light, cabinLampLight).
  const fleet = new FleetView(kinds, kinds.map(() => 0x808080), uniform(0))
  const built = new BuiltCars(fleet, kinds.map(() => 0x808080), uniform(0))
  assert.equal(built.dress(1, { ...STOCK, exhaust: names.indexOf('twin'), ride: 2 }), true)
  const lampOf = (index: number): number => (built as unknown as { cars: ({ index: number; uniforms: { burn: { value: number } } } | null)[] }).cars.find((c) => c?.index === index)!.uniforms.burn.value
  assert.equal(lampOf(1), 0)
  const heat = [0.25, 0.75]
  const of = { heat: (k: number) => heat[k] ?? 0 }
  built.cabinLamps([0, 1], of)
  assert.equal(lampOf(1), 0.75, 'the second player drives the built sedan: their slot\'s level')
  built.cabinLamps([1, -1], of)
  assert.equal(lampOf(1), 0.25, 'whichever player drives it')
  built.cabinLamps([0, 2], of)
  assert.equal(lampOf(1), 0, 'dark once nobody drives it')
  // The flames read what the built cars hold, as the engine hands it over: the tips and the drop of the car dressed.
  view.sync(poses, kinds, [1], [BURNING], 3, true, built)
  const twin = flamesOf(VEHICLE_KINDS[KIND.sedan], names.indexOf('twin')).mouths
  near(instance(view.flames, 0).at.y, RIDE_HEIGHT + twin[0].y - built.dropOf(1), 1e-5)
  assert.ok(built.dropOf(1) > 0)
  built.dispose()
})
