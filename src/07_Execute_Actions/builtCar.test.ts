// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It holds the built car's view (builtCar.ts) to the fleet it stands in for: a table of
 * numbers for every option a build can name, so no option reads past its table; one built car a body style, in the
 * place of the fleet's own instance and wheels (taken out by a zero scale) and given back when the build is the car as
 * it came; the body, its kit, its wells and its glow at the vehicle's pose, set down by the stance while the wheels
 * stay on the road, each wheel at the fleet's own place less the tuck and out by the track, at the size the build
 * asks; the dissolve's amounts carried over; and the geometry it makes (a wheel, a hub, the four wells) finite, zoned
 * and where the body's arch is.
 * What breaks if it is removed? A new rim could read a table one short, a dressed car could be drawn twice (the
 * fleet's and the built one in the same place), or a lowered car could leave its wheels hanging.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { Matrix4, Quaternion, Vector3 } from 'three/webgpu'
import { uniform } from 'three/tsl'
import { CAR, RIDE_HEIGHT, VEHICLE_KINDS, WHEELS } from './car.ts'
import { BUILD_PRESETS, CABIN_GLOWS, GLOWS, PAINTS, STOCK, fitBuild, optionCount, presetById, sameBuild } from './carBuild.ts'
import { RIM_FILL } from './carBlueprint.ts'
import { WHEEL_TUCK, archOf, kitShapes, stanceOf, wheelSpec } from './carKit.ts'
import { POSE } from './simProtocol.ts'

// Vite's `?raw` import, for Node: the built car takes rain mode, whose WGSL is imported that way.
registerHooks({
  load(url, context, nextLoad) {
    if (!url.endsWith('.wgsl?raw')) return nextLoad(url, context)
    const text = readFileSync(fileURLToPath(url.slice(0, -'?raw'.length)), 'utf8')
    return { format: 'module', source: `export default ${JSON.stringify(text)}`, shortCircuit: true }
  },
})
const { FleetView } = await import('./fleetView.ts')
const { BuiltCar, BuiltCars, FINISHES, GLOW, RIMS, TABLES, createBuildUniforms, faceRadius, hubGeometry, kitGeometry, linear, wellGeometry, wheelGeometry, writeBuildUniforms } = await import('./builtCar.ts')

const SHOW = presetById('show')!.build

/** A fleet of `kinds` (indices into VEHICLE_KINDS), car i at x = 10 i, upright, heading along +x, its wheels at rest. */
function fleetOf(kinds: number[]): { view: InstanceType<typeof FleetView>; poses: Float32Array } {
  const view = new FleetView(kinds, kinds.map((_k, i) => 0x102030 + i), uniform(0))
  const poses = new Float32Array(kinds.length * POSE.stride)
  for (let i = 0; i < kinds.length; i++) {
    const o = i * POSE.stride
    poses[o + POSE.x] = 10 * i
    poses[o + POSE.y] = RIDE_HEIGHT
    poses[o + POSE.qw] = 1
    for (let w = 0; w < 4; w++) poses[o + POSE.wheels + 3 * w] = RIDE_HEIGHT - CAR.wheelRadius
  }
  return { view, poses }
}
const matrixAt = (mesh: { getMatrixAt(i: number, m: Matrix4): void }, i: number): Matrix4 => { const m = new Matrix4(); mesh.getMatrixAt(i, m); return m }
const isZero = (m: Matrix4): boolean => m.elements.slice(0, 11).every((v) => v === 0)

test('a table of numbers for every option a build can name', () => {
  assert.equal(TABLES.finishes, optionCount('finish'))
  assert.equal(FINISHES.length, optionCount('finish'))
  assert.equal(TABLES.glass, optionCount('glass'))
  assert.equal(TABLES.cabins, optionCount('cabin'))
  assert.equal(TABLES.headlamps, optionCount('headlamp'))
  assert.equal(TABLES.rimFinishes, optionCount('rimFinish'))
  assert.equal(TABLES.rimLips, optionCount('rimLip'))
  assert.equal(TABLES.calipers, optionCount('caliper'))
  assert.equal(TABLES.rims, optionCount('rim'))
  assert.equal(RIMS.length, optionCount('rim'))
  assert.equal(TABLES.vinylFinishes, optionCount('vinylFinish'))
  assert.equal(TABLES.vinylFinishes, optionCount('vinyl2Finish'))
  assert.equal(TABLES.paints, PAINTS.length)
  assert.equal(optionCount('paint'), PAINTS.length + 1, 'the factory colour and every paint')
  assert.equal(optionCount('glow'), GLOWS.length + 1)
  assert.equal(optionCount('cabinGlow'), CABIN_GLOWS.length + 1)
  // The card's side drawing fills a rim with the colour the view paints it.
  assert.deepEqual([...TABLES.rimColours], [...RIM_FILL])
  // Gloss is the fleet's own paint, number for number (fleetView.ts bodyMaterial).
  assert.deepEqual({ ...FINISHES[0] }, { metal: 0.55, rough: 0.28, coat: 0, flake: 0, shift: 0, power: 1 })
  for (const f of FINISHES) assert.ok(f.metal >= 0 && f.metal <= 1 && f.rough > 0 && f.rough <= 1 && f.coat >= 0 && f.coat <= 1 && f.power >= 1)
  for (const r of RIMS) {
    assert.ok(Object.isFrozen(r))
    if (r.solid) assert.ok(r.holes >= 0 && r.hole >= 0 && r.at + r.hole < 1, 'a disc\'s holes are inside its face')
    else assert.ok(r.count >= 3 && r.hub > 0 && r.hub < r.band && r.band < 1 && r.w0 > 0 && r.w1 > 0, 'a spoked rim has a hub, spokes and a band')
  }
})

test('the uniforms a build writes: its paint, its glow or none, its rim and its tyre', () => {
  const u = createBuildUniforms()
  const sedan = VEHICLE_KINDS[0]
  writeBuildUniforms(u, sedan, STOCK, 0x336699)
  const factory = linear(0x336699)
  assert.ok(u.paint.value.distanceTo(factory) < 1e-9, 'the car as it came wears the fleet\'s own paint')
  assert.deepEqual(u.glow.value.toArray().slice(0, 3), [0, 0, 0], 'no glow')
  assert.deepEqual(u.surface.value.toArray(), [0.55, 0.28, 0, 0])
  assert.equal(u.twoTone.value, 0)
  assert.equal(u.rimLip.value.w, 0)
  assert.equal(u.caliper.value.w, 0)
  assert.equal(u.wall.value.w, 0)
  assert.equal(u.running.value.w, 0)
  assert.equal(u.vinyl.value.x, 0)
  const build = fitBuild({ ...STOCK, paint: 3, finish: 1, glow: 2, glowMode: 3, rim: 5, rimSize: 4, rimFinish: 7, caliper: 1, tyre: 1, rimLip: 2, vinyl: 6, vinylFinish: 1, twoTone: 1 }, 'sedan')
  writeBuildUniforms(u, sedan, build, 0x336699)
  assert.ok(u.paint.value.distanceTo(linear(PAINTS[2].hex)) < 1e-9)
  assert.ok(u.rimColour.value.distanceTo(u.paint.value) < 1e-9, 'a body-colour rim')
  assert.ok(new Vector3(u.glow.value.x, u.glow.value.y, u.glow.value.z).distanceTo(linear(GLOWS[1].hex)) < 1e-9)
  assert.equal(u.glow.value.w, 3)
  assert.deepEqual(u.rimA.value.toArray(), [RIMS[5].count, RIMS[5].twist, RIMS[5].w0, RIMS[5].w1])
  const spec = wheelSpec(build)
  assert.deepEqual(u.rimRadius.value.toArray(), [spec.rim, faceRadius(spec)])
  assert.equal(u.caliper.value.w, 1)
  assert.equal(u.wall.value.w, 1)
  assert.equal(u.rimLip.value.w, 1)
  assert.deepEqual([u.vinyl.value.x, u.vinyl.value.y, u.vinyl.value.z], [6, 0, 0.85], 'the design and its matte finish')
  assert.equal(u.twoTone.value, 1)
  assert.ok(u.roofLine.value > 1 && u.roofLine.value < 1.6, 'the roof line is under the roof')
  for (const v of Object.values(u)) {
    const value = (v as { value: number | { toArray(): number[] } }).value
    for (const n of typeof value === 'number' ? [value] : value.toArray()) assert.ok(Number.isFinite(n), 'every uniform is a number')
  }
})

test('one built car a body style, in the fleet\'s place: dressed, moved to another car of its kind, and given back', () => {
  // Two sedans, a coach and an SUV.
  const { view, poses } = fleetOf([0, 0, 3, 5])
  const built = new BuiltCars(view, [0x111111, 0x222222, 0x333333, 0x444444], uniform(0))
  assert.equal(built.group.name, 'BuiltCars')
  assert.equal(built.dress(0, STOCK), false, 'the car as it came stays the fleet\'s')
  assert.equal(built.dress(0, null), false)
  assert.equal(built.group.children.length, 0, 'and nothing is made for it')
  for (const bad of [-1, 4, 1.5, Number.NaN]) assert.equal(built.dress(bad, SHOW), false, `no vehicle ${bad}`)
  assert.equal(built.dress(0, SHOW), true)
  assert.ok(sameBuild(built.buildOf(0)!, fitBuild(SHOW, 'sedan')))
  assert.equal(built.buildOf(1), null)
  assert.equal(built.carOf(0), 0)
  assert.equal(built.dropOf(0), stanceOf(SHOW).drop)
  assert.equal(built.dropOf(1), 0)
  assert.equal(built.dropOf(-1), 0)
  assert.equal(built.dropOf(99), 0)
  // The same kind's other car takes the build over: one built car a body style.
  assert.equal(built.dress(1, SHOW), true)
  assert.equal(built.carOf(0), 1)
  assert.equal(built.buildOf(0), null, 'the first is the fleet\'s again')
  const objects = built.group.children.length
  assert.equal(objects, 3, 'a group (body, kit, wells, glow), the wheels and the hubs')
  // Another body style has its own.
  assert.equal(built.dress(2, SHOW), true)
  assert.equal(built.group.children.length, 6)
  assert.ok(sameBuild(built.buildOf(2)!, fitBuild(SHOW, 'coach')), 'fitted to its body')
  // A build of only what a body cannot carry is that body as it came.
  assert.equal(built.dress(2, { ...STOCK, bonnet: 2 }), false)
  assert.equal(built.carOf(3), -1)
  // Sync: the built sedan stands at car 1's pose; that car and its wheels are out of the fleet's meshes, car 0 is not.
  view.sync(poses)
  built.sync(poses)
  assert.ok(isZero(matrixAt(view.bodies[0], view.slotOf[1])), 'the dressed car is out of the fleet\'s mesh')
  assert.ok(!isZero(matrixAt(view.bodies[0], view.slotOf[0])), 'the other sedan is drawn by the fleet')
  assert.ok(!isZero(matrixAt(view.bodies[3], view.slotOf[2])), 'the coach, given back, is the fleet\'s')
  for (let w = 0; w < 4; w++) {
    assert.ok(isZero(matrixAt(view.wheels, 4 + w)), `wheel ${w} of the dressed car is out of the fleet's wheels`)
    assert.ok(!isZero(matrixAt(view.wheels, w)))
  }
  // Given back: the fleet's own sync draws it again.
  assert.equal(built.dress(1, STOCK), false)
  assert.equal(built.buildOf(1), null)
  view.sync(poses)
  built.sync(poses)
  assert.ok(!isZero(matrixAt(view.bodies[0], view.slotOf[1])))
  for (let w = 0; w < 4; w++) assert.ok(!isZero(matrixAt(view.wheels, 4 + w)))
  built.dispose()
  assert.equal(built.group.children.length, 0)
  assert.equal(built.carOf(0), -1)
})

test('a built car stands at its vehicle\'s pose: the body down by the stance, the wheels on the road at the size and the track the build asks', () => {
  for (const [k, build] of [[0, { ...STOCK, paint: 3, ride: 3, camber: 2, track: 3, rimSize: 6, rim: 5, glow: 1 }], [5, SHOW], [2, presetById('overland')!.build]] as const) {
    const kind = VEHICLE_KINDS[k]
    const { view, poses } = fleetOf([k, k])
    const built = new BuiltCars(view, [0x808080, 0x808080], uniform(0))
    assert.equal(built.dress(1, build), true, kind.id)
    const fitted = built.buildOf(1)!
    const stance = stanceOf(fitted), spec = wheelSpec(fitted)
    view.sync(poses)
    built.sync(poses)
    const [group, wheels, hubs] = built.group.children as unknown as [InstanceType<typeof BuiltCar>['group'], InstanceType<typeof BuiltCar>['wheels'], InstanceType<typeof BuiltCar>['hubs']]
    assert.deepEqual(group.position.toArray(), [10, Math.fround(RIDE_HEIGHT), 0], `${kind.id}: at the vehicle's pose`)
    assert.deepEqual(group.scale.toArray(), [...kind.scale], `${kind.id}: the kind's scale`)
    const shell = group.children[0]
    assert.ok(Math.abs(shell.position.y * kind.scale[1] + stance.drop) < 1e-9, `${kind.id}: the shell is ${stance.drop} m down`)
    assert.deepEqual(shell.children.map((c) => c.name), [`Built:${kind.id}`, `Built:${kind.id}:kit`, `Built:${kind.id}:wells`])
    assert.equal(shell.children[1].visible, kitShapes(kind.id, fitted).length > 0)
    const glow = group.children[1]
    assert.equal(glow.name, `Built:${kind.id}:glow`)
    assert.equal(glow.visible, fitted.glow > 0)
    assert.ok(Math.abs(glow.position.y * kind.scale[1] - (-RIDE_HEIGHT + GLOW.height)) < 1e-9, 'the glow lies on the road, whatever the stance')
    const r = kind.wheel * spec.radius
    for (let w = 0; w < 4; w++) {
      const m = matrixAt(wheels, w)
      const p = new Vector3(), q = new Quaternion(), s = new Vector3()
      m.decompose(p, q, s)
      const [wx, wz] = WHEELS[w]
      const out = wz > 0 ? 1 : -1
      assert.ok(Math.abs(p.x - (10 + wx * kind.scale[0])) < 1e-6, `${kind.id}: wheel ${w} at its axle`)
      assert.ok(Math.abs(p.y - CAR.wheelRadius * r) < 1e-6, `${kind.id}: wheel ${w} stands on the road (${p.y.toFixed(4)} for a radius of ${(CAR.wheelRadius * r).toFixed(4)})`)
      assert.ok(Math.abs(p.z - (wz * kind.scale[2] + out * (stance.track - WHEEL_TUCK))) < 1e-6, `${kind.id}: wheel ${w} tucked, and out by the track`)
      assert.ok(Math.abs(s.x - r) < 1e-6 && Math.abs(s.y - r) < 1e-6 && Math.abs(s.z - 1) < 1e-6, `${kind.id}: wheel ${w} at the build's size, its width its own`)
      const hub = new Vector3().setFromMatrixPosition(matrixAt(hubs, w))
      assert.ok(hub.distanceTo(p) < 1e-9, 'the hub is in its wheel')
      // The camber leans the top of the wheel in: the wheel's own up, turned, points towards the car's middle.
      const hq = new Quaternion()
      matrixAt(hubs, w).decompose(new Vector3(), hq, new Vector3())
      const up = new Vector3(0, 1, 0).applyQuaternion(hq)
      assert.ok(Math.abs(up.z * out + Math.sin(stance.camber)) < 1e-6, `${kind.id}: wheel ${w} leans in by the camber`)
    }
    // A wheel the car as it came would stand in the same place, a tuck further out.
    const stockWheel = new Vector3().setFromMatrixPosition(matrixAt(view.wheels, 0))
    assert.ok(Math.abs(stockWheel.x - WHEELS[0][0] * kind.scale[0]) < 1e-6 && Math.abs(stockWheel.y - CAR.wheelRadius * kind.wheel) < 1e-6)
    built.dispose()
  }
})

test('the dissolve\'s amounts are the fleet\'s own for that vehicle, and the brake is the pose\'s', () => {
  const { view, poses } = fleetOf([0, 5])
  const built = new BuiltCars(view, [0x808080, 0x808080], uniform(0))
  built.dress(1, SHOW)
  const bodies = new Float32Array([0.9, 0.25]), wheels = new Float32Array([1, 1, 1, 1, 0.1, 0.4, 0.2, 0.3])
  built.flushDissolve(bodies, wheels)
  poses[POSE.stride + POSE.brake] = 1
  built.sync(poses)
  const car = (built as unknown as { cars: (InstanceType<typeof BuiltCar> | null)[] }).cars[5]!
  assert.equal(car.uniforms.dissolve.value, 0.25)
  assert.equal(car.uniforms.wheelDissolve.value, Math.fround(0.4), 'the most dissolved of its four wheels')
  assert.equal(car.uniforms.brake.value, 1)
  poses[POSE.stride + POSE.brake] = 0
  built.sync(poses)
  assert.equal(car.uniforms.brake.value, 0)
  // Nothing dressed: sync and the dissolve touch nothing and do not throw.
  const idle = new BuiltCars(view, [0x808080, 0x808080], uniform(0))
  idle.flushDissolve(bodies, wheels)
  idle.sync(poses)
  assert.equal(idle.group.children.length, 0)
})

test('a wheel, a hub and the wells: finite, zoned, and where the body\'s arch is', () => {
  for (let rimSize = 0; rimSize < optionCount('rimSize'); rimSize++) {
    for (const rim of [0, 5, 9]) {
      const spec = wheelSpec({ ...STOCK, rimSize, rim })
      const wheel = wheelGeometry(spec), hub = hubGeometry(spec)
      for (const g of [wheel, hub]) {
        const pos = g.getAttribute('position').array as Float32Array, nor = g.getAttribute('normal').array as Float32Array, zone = g.getAttribute('zone').array as Float32Array
        assert.ok(pos.length > 0 && pos.length % 9 === 0 && nor.length === pos.length && zone.length === pos.length / 3)
        assert.ok(pos.every(Number.isFinite) && nor.every(Number.isFinite))
        for (let i = 0; i < pos.length; i += 3) {
          assert.ok(Math.hypot(pos[i], pos[i + 1]) <= CAR.wheelRadius + 1e-6, 'inside the tyre')
          assert.ok(Math.abs(pos[i + 2]) <= 0.12 + 1e-6, 'inside the wheel\'s width')
        }
      }
      assert.deepEqual([...new Set(wheel.getAttribute('zone').array as Float32Array)].sort(), [0, 1], 'the tyre and the rim')
      assert.deepEqual([...new Set(hub.getAttribute('zone').array as Float32Array)].sort(), [0, 1, 2], 'the backing, the disc and the caliper')
      assert.ok(faceRadius(spec) < CAR.wheelRadius * spec.rim, 'the face is inside the rim\'s lip')
    }
  }
  for (const kind of VEHICLE_KINDS) {
    const arch = archOf(kind)
    const pos = wellGeometry(kind).getAttribute('position').array as Float32Array
    assert.ok(pos.length > 0 && pos.length % 9 === 0 && pos.every(Number.isFinite), kind.id)
    const quarters = new Set<string>()
    for (let i = 0; i < pos.length; i += 3) {
      const x = pos[i], y = pos[i + 1] + RIDE_HEIGHT, z = pos[i + 2]
      const cx = x > 0 ? arch.x : -arch.x
      const e = ((x - cx) / arch.rx) ** 2 + ((y - arch.cy) / arch.ry) ** 2
      assert.ok(e <= 1.03 && y >= arch.floor - 1e-6, `${kind.id}: a well stays in its arch, above the underside`)
      assert.ok(Math.abs(z) >= arch.inner - 1e-6 && Math.abs(z) <= CAR.halfWidth + 1e-6, `${kind.id}: between its wall and the skin`)
      quarters.add(`${Math.sign(x)},${Math.sign(z)}`)
    }
    assert.equal(quarters.size, 4, `${kind.id}: four wells`)
  }
  assert.equal(kitGeometry('sedan', STOCK), null, 'the car as it came has no kit')
  const kit = kitGeometry('sedan', BUILD_PRESETS[3].build)!
  assert.ok(kit.getAttribute('position').count > 0 && kit.getAttribute('tone').count === kit.getAttribute('position').count)
})
