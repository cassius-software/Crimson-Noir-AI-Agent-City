// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It proves how the head rig (head.ts) keeps a person who wears a headset inside their body
 * in the city, against a real three.js camera and a stand-in for the headset: they begin over the body's feet or in the
 * driver's seat, wherever in their room they are and whichever way they face there; every step, lean, duck, turn and
 * tilt of theirs is the view's own from then on; the body comes after a wearer who walks in their own room and the view
 * does not move for it, not even while the body slides along a wall; a kerb is eased, a snap turn pivots about the
 * wearer's own eyes; whoever strays where the body cannot come is put over it again; a view that has to jump says so,
 * once; and nothing of it is left when the headset is taken off.
 * The poses here are made up, as the emulator's are: no headset has run any of this. UNCONFIRMED on real hardware.
 * What breaks if it is removed? A wearer could sit beside the driver's seat or stand in the road at a child's height,
 * be dragged about by a body that walks after them, or have the view jump in plain sight, with every other test green.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PerspectiveCamera, Quaternion, Vector3 } from 'three/webgpu'
import { KIND, kindOf } from './car.ts'
import { DRIVER_EYE, EYE_HEIGHT, HEADSET_BODY, HeadRig, PITCH_LIMIT, yawFacing, type AimRay } from './head.ts'
import { Physics } from './physics.ts'
import { Avatar } from './player.ts'
import { WALK } from './simProtocol.ts'
import { XR_STRAY_M } from './xrComfort.ts'

const H = 1 / 72
const near = (a: number, b: number, eps = 1e-9) => Math.abs(a - b) <= eps
const TAU = Math.PI * 2
const wrap = (a: number) => a - TAU * Math.floor((a + Math.PI) / TAU)

/** The headset and the person in it: where the head is in the headset's own space, and three's way of composing it. */
class Wearer {
  x = 0; y = 1.62; z = 0; yaw = 0; pitch = 0; roll = 0
  /** Whether a frame holds a pose of the head; without one three's camera keeps the last. */
  tracked = true
  /** How often the view was composed. */
  composed = 0
  private readonly last = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 }
  constructor(at: Partial<Pick<Wearer, 'x' | 'y' | 'z' | 'yaw' | 'pitch' | 'roll'>> = {}) { Object.assign(this, at) }
  readonly compose = (camera: PerspectiveCamera): boolean => {
    assert.ok(camera.parent, 'composed under the rig')
    this.composed++
    if (this.tracked) Object.assign(this.last, { x: this.x, y: this.y, z: this.z, yaw: this.yaw, pitch: this.pitch, roll: this.roll })
    const p = this.last
    camera.position.set(p.x, p.y, p.z)
    camera.rotation.set(p.pitch, p.yaw, p.roll, 'YXZ')
    camera.updateMatrixWorld(true)
    return this.tracked
  }
}

/** A rig worn by `w`, over a body that stands at (x, y, z) turned `yaw`. */
class Worn {
  readonly rig = new HeadRig()
  readonly cam = new PerspectiveCamera()
  readonly w: Wearer
  readonly feet: { x: number; y: number; z: number }
  yaw: number
  constructor(w: Wearer, feet = { x: 10, y: 0.5, z: -4 }, yaw = 0, floorless = false) {
    this.w = w; this.feet = { ...feet }; this.yaw = yaw
    this.rig.setHeadset(w.compose, floorless)
  }
  /** One frame on foot. */
  walk(dt = H, walking = true): void { this.rig.onFoot(this.cam, this.feet.x, this.feet.y, this.feet.z, this.yaw, 0.3, dt, walking) }
  /** Frames on foot for `s` seconds. */
  stand(s: number): void { for (let t = 0; t < s; t += H) this.walk(H, false) }
  eye(): [number, number, number] { return this.cam.position.toArray() }
}

const closeTo = (got: readonly number[], want: readonly number[], what: string, eps = 1e-9) => {
  got.forEach((v, i) => assert.ok(near(v, want[i], eps), `${what}: ${got.map((n) => n.toFixed(4))}, expected ${want.map((n) => n.toFixed(4))}`))
}

test('a session begins over the body\'s feet, at the wearer\'s own height, looking the way the page looked: wherever in the room they stand and whichever way they face there', () => {
  for (const [x, z, facing] of [[0, 0, 0], [1.4, -2.1, 0.9], [-3, 0.2, -2.7], [0.3, 5, 9.1]]) for (const yaw of [0, Math.PI / 2, -2.2]) {
    const t = new Worn(new Wearer({ x, z, yaw: facing, y: 1.71 }), undefined, yaw)
    assert.equal(t.rig.headset, true)
    assert.equal(t.rig.posed, false, 'nothing yet')
    t.walk()
    assert.equal(t.rig.posed, true)
    closeTo(t.eye(), [10, 0.5 + 1.71, -4], `room ${x}, ${z} facing ${facing}, body ${yaw}`)
    assert.ok(near(wrap(t.rig.pose.yaw - yaw), 0, 1e-9) && near(wrap(t.rig.facing - yaw), 0, 1e-9), `${t.rig.pose.yaw} for ${yaw}`)
    assert.equal(t.w.composed, 2, 'placed again from the very pose that was measured: no frame is drawn between the two')
    assert.equal(t.cam.parent, null, 'let go of, with its world transform as its own')
    assert.deepEqual([t.rig.takeJump(), t.rig.takeJump()], [true, false], 'the view jumped, said once')
    closeTo([t.rig.body.x, t.rig.body.y, t.rig.body.z, t.rig.body.yaw], [10, 0.5, -4, yaw], 'the body')
    t.walk()
    assert.equal(t.w.composed, 3, 'and then once a frame')
    assert.equal(t.rig.takeJump(), false)
  }
})

test('from there every step, lean, duck, turn and tilt is the wearer\'s own: past the mouse\'s limit, never smoothed, the tilt on the camera and not in the pose', () => {
  const t = new Worn(new Wearer({ x: 1, z: 1, yaw: 0.4 }), undefined, Math.PI / 2)
  t.walk(); t.rig.takeJump()
  // The room was turned so that 0.4 there is the body's way here: a step along the room's own axes is turned by the rest.
  const turn = Math.PI / 2 - 0.4, c = Math.cos(turn), s = Math.sin(turn)
  for (const [dx, dy, dz, dyaw, pitch, roll] of [[0.2, 0, 0, 0, 0, 0], [0.1, -0.7, -0.15, 1.1, -1.55, 0], [-0.05, 0.1, 0.2, -2.9, 1.52, 0.3]]) {
    Object.assign(t.w, { x: 1 + dx, y: 1.62 + dy, z: 1 + dz, yaw: 0.4 + dyaw, pitch, roll })
    t.walk()
    closeTo(t.eye(), [10 + dx * c + dz * s, 0.5 + 1.62 + dy, -4 + dz * c - dx * s], `${dx}, ${dy}, ${dz}`)
    assert.ok(near(wrap(t.rig.pose.yaw - (Math.PI / 2 + dyaw)), 0, 1e-9))
    assert.ok(near(t.rig.pose.pitch, pitch, 1e-9), 'the headset\'s pitch, never clamped')
    assert.ok(near(t.cam.rotation.z, roll, 1e-9), 'a tilted head tilts the view')
    assert.equal(t.cam.rotation.order, 'YXZ')
    assert.equal(t.rig.takeJump(), false, 'nothing jumped')
  }
  assert.ok(1.55 > PITCH_LIMIT)
})

test('the body carries the wearer: a step of the sticks moves the view at once, a kerb is eased unless they would rather not, a teleport is a jump, a snap turn pivots about them', () => {
  const t = new Worn(new Wearer({ x: 2, z: -1, yaw: 1 }))
  t.walk(); t.rig.takeJump()
  t.feet.x += 0.03; t.feet.z -= 0.02
  t.walk()
  closeTo(t.eye(), [10.03, 2.12, -4.02], 'walked')
  t.yaw += Math.PI / 6
  t.walk()
  closeTo(t.eye(), [10.03, 2.12, -4.02], 'a snap turn moves nobody who stands over their body')
  assert.ok(near(wrap(t.rig.pose.yaw - Math.PI / 6), 0, 1e-9))
  // Up a kerb of 15 cm: never faster than an ease, and there within half a second.
  t.feet.y += 0.15
  let last = t.eye()[1]
  for (let i = 0; i < 36; i++) {
    t.walk()
    const y = t.eye()[1]
    assert.ok(y >= last && y - last < 0.03, `frame ${i}: ${(y - last).toFixed(4)} m`)
    last = y
  }
  assert.ok(near(last, 0.65 + 1.62, 0.001))
  assert.equal(t.rig.takeJump(), false)
  t.rig.ride = false
  t.feet.y += 0.15
  t.walk()
  assert.ok(near(t.eye()[1], 0.8 + 1.62), 'at once, as asked')
  t.rig.ride = true
  // Carried off: the view goes with the body in one frame, and says so.
  for (const [dx, dy] of [[40, 0], [0, 12], [0.6, 0]]) {
    t.feet.x += dx; t.feet.y += dy
    t.walk()
    closeTo(t.eye(), [t.feet.x, t.feet.y + 1.62, t.feet.z], `carried ${dx}, ${dy}`, 0.002)
    assert.equal(t.rig.takeJump(), true)
  }
})

test('a wearer who walks in their own room is followed by the body, no faster than a walk, and nothing they see moves for it; a lean or a shuffle is not followed', () => {
  const t = new Worn(new Wearer({ x: 0.5, z: 0.5, yaw: -0.7 }), undefined, 0.6)
  t.walk(); t.rig.takeJump()
  const out = { x: 0, z: 0 }
  // The realm answers a frame late, as the page and its worker do.
  let owed = { x: 0, z: 0 }
  const frame = (): number => {
    t.feet.x += owed.x * H; t.feet.z += owed.z * H
    out.x = 0; out.z = 0
    const asked = t.rig.follow(out, WALK)
    owed = asked ? { ...out } : { x: 0, z: 0 }
    t.walk(H, false)
    return Math.hypot(owed.x, owed.z)
  }
  const gap = () => Math.hypot(t.eye()[0] - t.feet.x, t.eye()[2] - t.feet.z)
  t.w.x += HEADSET_BODY.from * 0.6; t.w.z -= HEADSET_BODY.from * 0.6
  for (let i = 0; i < 100; i++) assert.equal(frame(), 0, 'a lean of 21 cm: the body stands')
  // A metre and a half across the room.
  t.w.x += 1.1; t.w.z += 0.9
  frame()
  const seen = t.eye()
  let fastest = 0, frames = 0
  for (; frames < 400 && (gap() > HEADSET_BODY.to || frames < 2); frames++) {
    fastest = Math.max(fastest, frame())
    closeTo(t.eye(), seen, `frame ${frames}: the view stands still while the body comes`, 1e-9)
  }
  assert.ok(frames < 200, `under them after ${frames} frames, ${gap().toFixed(3)} m away`)
  assert.ok(fastest > 1 && fastest <= WALK + 1e-9, `at most a walk: ${fastest.toFixed(2)} m/s`)
  for (let i = 0; i < 50; i++) frame()
  assert.ok(gap() <= HEADSET_BODY.to + 1e-9 && owed.x === 0 && owed.z === 0, 'and then it stands')
  closeTo(t.eye(), seen, 'still', 1e-9)
  assert.equal(t.rig.takeJump(), false, 'nothing to hide')
  // The body is where they are now: a snap turn swings them by no more than what is left of the gap.
  t.yaw += Math.PI / 2
  t.walk()
  assert.ok(Math.hypot(t.eye()[0] - seen[0], t.eye()[2] - seen[2]) <= HEADSET_BODY.to * Math.SQRT2 + 1e-9)
})

test('the real body, with a wall in its way: it comes as far as it can and slides, and a wearer who stays where it cannot come is over it again after a second, looking the way they looked', async () => {
  // A wall two metres ahead of the body (towards -z), four metres wide.
  const physics = await Physics.create([[-2, 0, -2.5, 2, 3, -2]], { lamps: [], trees: [], signals: [] })
  const body = new Avatar(physics, 0, 0)
  const feet = () => body.body.translation().y - body.person.halfHeight - body.person.radius
  const w = new Wearer({ x: 3, z: 3 }), rig = new HeadRig(), cam = new PerspectiveCamera(), out = { x: 0, z: 0 }
  rig.setHeadset(w.compose)
  const frame = (): void => {
    out.x = 0; out.z = 0
    rig.follow(out, WALK)
    physics.step(H, (h) => body.move(out.x, out.z, h))
    rig.onFoot(cam, body.x, feet(), body.z, 0, 0, H, false)
  }
  for (let i = 0; i < 40; i++) frame()
  rig.takeJump()
  // One metre ahead: open ground, the body arrives.
  w.z -= 1
  for (let i = 0; i < 150; i++) frame()
  assert.ok(near(cam.position.z, -1, 1e-3) && near(cam.position.x, 0, 1e-3), `the view is the wearer's: ${cam.position.toArray()}`)
  assert.ok(Math.hypot(body.x - cam.position.x, body.z - cam.position.z) <= HEADSET_BODY.to + 0.01, `body at ${body.z.toFixed(3)}`)
  assert.equal(rig.takeJump(), false)
  // Through the wall: the head goes where the head goes, the body does not, and it is not for long.
  w.z -= 1.6; w.yaw = 0.5
  frame()
  assert.ok(near(cam.position.z, -2.6, 0.02), 'nobody can stop a person in their own room')
  let jumpedAt = -1
  for (let i = 1; i < 150 && jumpedAt < 0; i++) {
    frame()
    assert.ok(body.z > -2 - 1e-6, 'the body stays on its side')
    if (rig.takeJump()) jumpedAt = i * H
  }
  assert.ok(jumpedAt > HEADSET_BODY.hold * 0.9 && jumpedAt < HEADSET_BODY.hold + 0.2, `put back after ${jumpedAt.toFixed(2)} s`)
  closeTo([cam.position.x, cam.position.z], [body.x, body.z], 'over the body again', 1e-6)
  assert.ok(near(rig.pose.yaw, 0.5, 1e-9), 'looking the way they looked')
})

test('leaning over a wall, a counter or a table that the body meets at a slant: the body slides along it, and nothing the wearer sees goes with it, at any rate and whatever steps the realm answers with', async () => {
  for (const hz of [72, 90, 120]) for (const [what, top, half, lean, aside] of [
    ['a wall', 3, 40, 0.5, 15], ['a wall, nearly along it', 3, 40, 0.7, 65], ['a counter', 1.1, 40, 0.45, 15], ['a table', 0.75, 0.8, 0.45, 25],
  ] as const) {
    // Its near face is half a metre ahead of the body (towards -z).
    const physics = await Physics.create([[-half, 0, -1.3, half, top, -0.5]], { lamps: [], trees: [], signals: [] })
    const body = new Avatar(physics, 0, 0), start = [body.x, body.z] as const
    const h = 1 / hz, w = new Wearer({ x: -1, z: 2, yaw: 1.2 }), rig = new HeadRig(), cam = new PerspectiveCamera(), out = { x: 0, z: 0 }
    rig.setHeadset(w.compose)
    // Answers come a frame late, and now and then two at once after a frame that brought none.
    const owed: { x: number; z: number }[] = []
    let n = 0
    const frame = (): void => {
      if (n++ % 5 !== 3) for (const ask of owed.splice(0)) physics.step(h, (dt) => body.move(ask.x, ask.z, dt))
      out.x = 0; out.z = 0
      rig.follow(out, WALK)
      owed.push({ ...out })
      rig.onFoot(cam, body.x, body.body.translation().y - body.person.halfHeight - body.person.radius, body.z, 0, 0, h, false)
    }
    for (let i = 0; i < hz / 2; i++) frame()
    rig.takeJump()
    // The lean, within half a second, along the room's own axes: the room is turned by -1.2 to the city.
    const a = (aside * Math.PI) / 180, cx = Math.sin(a) * lean, cz = -Math.cos(a) * lean, c = Math.cos(1.2), s = Math.sin(1.2)
    const from = cam.position.clone(), at = { x: w.x, z: w.z }
    const n0 = Math.round(hz / 2)
    for (let i = 1; i <= n0; i++) { w.x = at.x + ((cx * c + cz * s) * i) / n0; w.z = at.z + ((cz * c - cx * s) * i) / n0; frame() }
    const say = `${what} at ${hz} Hz`
    for (let i = 0; i < hz * 3; i++) {
      frame()
      closeTo([cam.position.x, cam.position.z], [from.x + cx, from.z + cz], `${say}, frame ${i} of standing still`, 1e-6)
    }
    assert.ok(Math.hypot(body.x - start[0], body.z - start[1]) > 0.08, `${say}: the body went ${(body.x - start[0]).toFixed(2)}, ${(body.z - start[1]).toFixed(2)}`)
    assert.equal(rig.takeJump(), false, say)
  }
})

test('what is not the follow\'s own takes the wearer along: a body that is pushed, or put somewhere else while it follows', () => {
  const t = new Worn(new Wearer(), { x: 0, y: 0, z: 0 })
  t.walk(); t.rig.takeJump()
  // Nobody asked for a walk (the body stands, or is on record): a push moves the view with the body.
  for (let i = 0; i < 20; i++) { t.feet.x += 0.01; t.walk(H, false) }
  closeTo([t.eye()[0], t.eye()[2]], [0.2, 0], 'pushed aside at 0.7 m/s')
  // Following, and carried a quarter of a metre in one frame: only what a walk covers is the follow's.
  t.w.z -= 0.6
  const out = { x: 0, z: 0 }
  t.walk(H, false)
  assert.equal(t.rig.follow(out, WALK), true)
  const before = t.eye()
  t.feet.x += 0.25
  t.walk(H, false)
  const went = t.eye()[0] - before[0], most = WALK * (H + HEADSET_BODY.slack)
  assert.ok(near(went, 0.25 - most, 1e-9), `the view went ${went.toFixed(3)} m of 0.25`)
  // The follow over (the wearer is over the body again): its last answers are still its own, and a push later is not.
  t.w.z += 0.6; t.w.x += 0.25 - went
  for (let i = 0; i < 40; i++) t.walk(H, false)
  assert.equal(t.rig.follow(out, WALK), false)
  const stood = t.eye()
  t.feet.z += 0.05
  t.walk(H, false)
  closeTo([t.eye()[0], t.eye()[2]], [stood[0], stood[2] + 0.05], 'pushed again')
})

test('a snap turn turns the city about the wearer\'s eyes, wherever in their room they stand off the body: the eyes stay in their place, the way they look turns by the step, and a turn back gives it all back', () => {
  for (const [dx, dz] of [[0.24, 0], [-0.1, 0.2], [0.5, -0.55]]) for (const by of [Math.PI / 6, -Math.PI / 4]) {
    const t = new Worn(new Wearer({ x: 2, z: -1, yaw: 0.8 }), undefined, -0.4)
    t.walk(); t.rig.takeJump()
    t.w.x += dx; t.w.z += dz; t.w.yaw += 0.3
    t.walk(H, false)
    const eye = t.eye(), looked = t.rig.pose.yaw
    for (let i = 1; i <= 5; i++) {
      t.yaw += by
      t.walk(H, false)
      closeTo(t.eye(), eye, `${dx}, ${dz}: turn ${i} by ${by.toFixed(2)}`)
      assert.ok(near(wrap(t.rig.pose.yaw - looked - i * by), 0, 1e-9))
    }
    assert.equal(t.rig.takeJump(), false, 'a turn is not a jump')
    // The body stands where it stood, so a wearer who walks back over it is over it.
    t.w.x -= dx; t.w.z -= dz
    t.yaw -= 5 * by
    t.walk(H, false)
    closeTo([t.eye()[0], t.eye()[2]], [10, -4], 'back over the feet')
  }
  // Out of a car the body may be turned any way: the place is captured then, and nothing is turned twice.
  const t = new Worn(new Wearer({ x: 1, z: 1 }), undefined, 2)
  t.walk()
  t.w.x += 0.2
  t.rig.inVehicle(t.cam, { x: 0, y: 0.56, z: 0 }, FLAT, KIND.sedan, -1, 0, H)
  t.yaw = -1
  t.walk()
  closeTo([t.eye()[0], t.eye()[2]], [10, -4], 'on the pavement')
})

test('the turn between the headset\'s own space and the body\'s is what the last capture found', () => {
  const t = new Worn(new Wearer({ yaw: 1.3 }), undefined, -0.6)
  assert.equal(t.rig.roomYaw, 0, 'nothing measured yet')
  t.walk()
  assert.ok(near(wrap(t.rig.roomYaw - 1.3), 0, 1e-9))
  t.w.yaw = 2; t.yaw = 0.4
  t.walk()
  assert.ok(near(wrap(t.rig.roomYaw - 1.3), 0, 1e-9), 'a turn of the head or of the body is not a capture')
  t.rig.recentre(); t.walk()
  assert.ok(near(wrap(t.rig.roomYaw - 2), 0, 1e-9))
  t.rig.setHeadset(null)
  assert.equal(t.rig.roomYaw, 0, 'forgotten')
})

const FLAT = { x: 0, y: 0, z: 0, w: 1 }

test('the driver\'s seat: the eyes land on the driver\'s eye point facing the windscreen, whoever sits or stands in their room and whichever way; then a lean to the window is theirs; out of the car they are over their feet, looking the way they looked', () => {
  for (const [name, w] of [['a tall one, standing', { x: -2, y: 1.86, z: 0.7, yaw: 2.4 }], ['one in a chair', { x: 0.4, y: 1.17, z: 0.1, yaw: -0.2 }]] as const) {
    for (const kind of [KIND.sedan, KIND.suv]) {
      const t = new Worn(new Wearer(w))
      t.walk(); t.rig.takeJump()
      const heading = 0.8, rot = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), heading - Math.PI / 2)
      const [, sy, sz] = kindOf(kind).scale
      const eye = new Vector3(DRIVER_EYE.x, DRIVER_EYE.y * sy, DRIVER_EYE.z * sz).applyQuaternion(rot).add(new Vector3(5, 0.56, 7)).toArray()
      const drive = (at = { x: 5, y: 0.56, z: 7 }) => t.rig.inVehicle(t.cam, at, rot, kind, yawFacing(heading), 0, H)
      drive()
      closeTo(t.eye(), eye, `${name}: at the wheel`)
      assert.ok(near(wrap(t.rig.pose.yaw - yawFacing(heading)), 0, 1e-9), `${name}: facing the windscreen`)
      assert.equal(t.rig.takeJump(), true, 'the seat is a jump')
      closeTo([t.rig.body.x, t.rig.body.y, t.rig.body.z], eye, 'what an instrument is placed against')
      // To the window (the wearer's left) and down a little, looking over the shoulder: carried by the car, not by a clamp.
      const back = w.yaw
      t.w.x += -0.3 * Math.cos(back); t.w.z += 0.3 * Math.sin(back); t.w.y -= 0.1; t.w.yaw += 2.6
      drive({ x: 6, y: 0.56, z: 7 })
      // The car's own left is (cos h, -sin h) for a heading h (forward (sin h, cos h)).
      closeTo(t.eye(), [eye[0] + 1 + 0.3 * Math.cos(heading), eye[1] - 0.1, eye[2] - 0.3 * Math.sin(heading)], `${name}: leaning out`)
      assert.ok(near(wrap(t.rig.pose.yaw - yawFacing(heading) - 2.6), 0, 1e-9))
      assert.equal(t.rig.takeJump(), false)
      assert.equal(t.rig.follow({ x: 0, z: 0 }, WALK), false, 'nobody walks after them at the wheel')
      // Out: the page turns the body to nothing new, so what they look at stays where it is.
      const looked = t.rig.pose.yaw
      Object.assign(t.feet, { x: 7.5, y: 0.02, z: 8 })
      t.yaw = yawFacing(heading)
      t.walk()
      closeTo([t.eye()[0], t.eye()[2]], [7.5, 8], `${name}: on the pavement`)
      assert.ok(near(wrap(t.rig.pose.yaw - looked), 0, 1e-9), `${name}: nothing swings`)
      assert.equal(t.rig.takeJump(), true)
    }
  }
})

test('up out of the seat, or down from it, for a second: put back at the driver\'s eye; a quick duck is not touched', () => {
  const t = new Worn(new Wearer({ y: 1.2 }))
  const drive = () => t.rig.inVehicle(t.cam, { x: 0, y: 0.56, z: 0 }, FLAT, KIND.sedan, 0, 0, H)
  drive()
  const eye = t.eye()
  t.rig.takeJump()
  t.w.y += 0.5
  for (let i = 0; i < 0.8 / H; i++) drive()
  assert.ok(near(t.eye()[1], eye[1] + 0.5) && !t.rig.takeJump(), 'for a moment: through the roof, if they like')
  t.w.y -= 0.5
  for (let i = 0; i < 0.8 / H; i++) drive()
  assert.equal(t.rig.takeJump(), false, 'and down again: the count began anew')
  t.w.y += 0.5
  for (let i = 0; i < 1.1 / H; i++) drive()
  closeTo(t.eye(), eye, 'stood up for good')
  assert.equal(t.rig.takeJump(), true)
})

test('a car set elsewhere under the wearer is a jump of the view: put aside, turned round, or back on its wheels; what it can have driven since the last frame is none, however late the frame came', () => {
  const t = new Worn(new Wearer({ y: 1.2 }))
  const up = new Vector3(0, 1, 0), along = new Vector3(1, 0, 0)
  let x = 0, h = 0.8, roll = 0
  const drive = (dx: number, reach?: number, turn = 0): boolean => {
    x += dx; h += turn
    const rot = new Quaternion().setFromAxisAngle(up, h - Math.PI / 2).multiply(new Quaternion().setFromAxisAngle(along, roll))
    t.rig.inVehicle(t.cam, { x, y: 0.56, z: 7 }, rot, KIND.sedan, yawFacing(h), 0, H, reach)
    return t.rig.takeJump()
  }
  assert.equal(drive(0, 0), true, 'the seat taken')
  for (let i = 0; i < 90; i++) assert.equal(drive(11.2 * H, 11.2 * H, 0.03), false, 'round a corner')
  assert.equal(drive(11.2 * 0.3, 11.2 * 0.3), false, 'a frame that came a third of a second late')
  assert.equal(drive(HEADSET_BODY.carried - 0.02, 0), false, 'pushed out of a wall')
  for (const d of [HEADSET_BODY.carried + 0.02, 6, -400]) {
    assert.equal(drive(d, 0), true, `a room puts the car ${d} m aside`)
    assert.equal(drive(0, 0), false, 'once')
  }
  assert.equal(drive(4, 11.2 * H), true, 'further than it can have driven')
  assert.equal(drive(0, 0, HEADSET_BODY.swung - 0.02), false)
  assert.equal(drive(0, 0, HEADSET_BODY.swung + 0.02), true, 'turned on the spot')
  assert.equal(drive(0, 0, 2 * Math.PI - 0.1), false, 'the same way round, counted on')
  roll = Math.PI; drive(0, 0)
  roll = 0
  assert.equal(drive(0, 0), true, 'back on its wheels')
  // A broken number holds the last place, here as everywhere in the rig.
  t.rig.inVehicle(t.cam, { x: Number.NaN, y: 0.56, z: 7 }, FLAT, KIND.sedan, Number.NaN, 0, H, 0)
  assert.equal(t.rig.takeJump(), false)
  assert.equal(drive(0, 0), false)
  // Another car, on another street, is no jump of this kind to a caller who does not say how far it can have come.
  assert.equal(drive(50), false)
})

test('a jump that may not be made yet is not: the wearer stays where they were and only their own head moves the view, and as soon as it may be they are where the body is by then', () => {
  const drive = (t: Worn, x: number): void => { t.rig.inVehicle(t.cam, { x, y: 0.56, z: 7 }, FLAT, KIND.sedan, 1.2, 0, H, 0.2) }
  const eyes = (() => { const t = new Worn(new Wearer()); drive(t, 0); return t.eye() })()
  /** What happens to the body meanwhile, frame by frame, and where the wearer is when they may jump. */
  const ways: Record<string, { before?: (t: Worn) => void; meanwhile: (t: Worn, k: number) => void; then: (t: Worn) => [number, number, number] }> = {
    'carried off by a room': { meanwhile: (t, k) => { t.feet.x = 30 + 3 * k; t.walk() }, then: (t) => [t.feet.x, 0.5 + 1.62, -4] },
    'thrown up in the air': { meanwhile: (t) => { t.feet.y = 9; t.walk() }, then: () => [10, 9 + 1.62, -4] },
    'seated in a car that drives off': { meanwhile: (t, k) => drive(t, 30 + k), then: () => [30 + 19 + eyes[0], eyes[1], eyes[2]] },
    'out of a car': { before: (t) => drive(t, 30), meanwhile: (t, k) => { t.feet.x = 32 + k * 0.01; t.walk() }, then: (t) => [t.feet.x, 0.5 + 1.62, -4] },
    'a car put back on its wheels': { before: (t) => drive(t, 30), meanwhile: (t) => drive(t, 34), then: () => [34 + eyes[0], eyes[1], eyes[2]] },
    'into a car and out again': { meanwhile: (t, k) => { if (k < 10) { drive(t, 30); t.yaw = 1.2 } else t.walk() }, then: () => [10, 0.5 + 1.62, -4] },
    'carried off and back': { meanwhile: (t, k) => { t.feet.x = k < 10 ? 50 : 10; t.walk() }, then: () => [10, 0.5 + 1.62, -4] },
  }
  for (const [name, { before, meanwhile, then }] of Object.entries(ways)) {
    const t = new Worn(new Wearer({ x: 0.3, z: -0.2 }))
    t.walk(); before?.(t); t.rig.takeJump()
    const stood = t.eye(), yaw = t.rig.pose.yaw, composed = t.w.composed
    t.rig.mayJump = false
    for (let k = 0; k < 20; k++) {
      // A lean to the wearer's own right and a look aside, which are theirs all the while.
      const lean = 0.01 * k
      t.w.x = 0.3 + lean; t.w.yaw = 0.02 * k
      meanwhile(t, k)
      const back = before ? 1.2 : 0
      closeTo(t.eye(), [stood[0] + lean * Math.cos(back), stood[1], stood[2] - lean * Math.sin(back)], `${name}, frame ${k}: they stay`, 1e-6)
      assert.ok(near(wrap(t.rig.pose.yaw - yaw - 0.02 * k), 0, 1e-6), `${name}: and look where they look`)
      assert.equal(t.rig.takeJump(), false, name)
    }
    assert.equal(t.w.composed, composed + 20, 'composed once a frame')
    t.w.x = 0.3; t.w.yaw = 0
    meanwhile(t, 19)
    t.rig.mayJump = true
    meanwhile(t, 19)
    assert.equal(t.rig.takeJump(), true, `${name}: and there they are`)
    closeTo(t.eye(), then(t), name, 1e-6)
    meanwhile(t, 19)
    assert.equal(t.rig.takeJump(), false, 'once')
  }
  // What the body does by itself is no jump, and waits for nothing: a walk, a kerb, a turn, the drive.
  const t = new Worn(new Wearer())
  t.walk(); t.rig.takeJump()
  t.rig.mayJump = false
  for (let k = 0; k < 50; k++) { t.feet.x += 0.05; t.yaw += 0.02; t.walk() }
  closeTo(t.eye(), [12.5, 2.12, -4], 'walked along', 1e-6)
  // A new centre waits as well: asked for, strayed to, or for another posture.
  const captures: Record<string, (t: Worn) => void> = {
    recentre: (t) => t.rig.recentre(), posture: (t) => t.rig.setPosture('seated'), strayed: (t) => { for (let s = 0; s < 1.5; s += H) t.walk() },
  }
  for (const [name, ask] of Object.entries(captures)) {
    const t = new Worn(new Wearer())
    t.walk(); t.rig.takeJump()
    t.w.x = XR_STRAY_M + 0.1
    t.rig.mayJump = false
    ask(t)
    for (let k = 0; k < 20; k++) t.walk()
    closeTo(t.eye(), [10 + XR_STRAY_M + 0.1, 2.12, -4], `${name}: not yet`, 1e-6)
    // A turn in between goes round their eyes, as ever.
    const eye = t.eye()
    t.yaw += 0.5; t.walk()
    closeTo(t.eye(), eye, `${name}: a turn leaves the eyes where they are`, 1e-6)
    assert.equal(t.rig.takeJump(), false)
    t.rig.mayJump = true
    t.walk()
    assert.equal(t.rig.takeJump(), true, name)
    closeTo([t.eye()[0], t.eye()[2]], [10, -4], `${name}: over the body`, 1e-6)
  }
})

test('posture: a standing wearer keeps their own height, a seated one or a headset with no floor has the body\'s, and automatic tells them apart by the height of the head at each capture', () => {
  const heightOf = (posture: 'auto' | 'standing' | 'seated', y: number, floorless = false): number => {
    const t = new Worn(new Wearer({ y }), { x: 0, y: 0, z: 0 }, 0, floorless)
    t.rig.setPosture(posture)
    t.walk()
    return t.eye()[1]
  }
  assert.ok(near(heightOf('standing', 1.2), 1.2) && near(heightOf('standing', 1.9), 1.9))
  assert.ok(near(heightOf('seated', 1.2), EYE_HEIGHT) && near(heightOf('seated', 1.9), EYE_HEIGHT))
  assert.ok(near(heightOf('auto', HEADSET_BODY.seatedBelow - 0.01), EYE_HEIGHT), 'a low head sits')
  assert.ok(near(heightOf('auto', HEADSET_BODY.seatedBelow + 0.01), HEADSET_BODY.seatedBelow + 0.01), 'a higher one stands')
  for (const p of ['auto', 'standing', 'seated'] as const) assert.ok(near(heightOf(p, 0.03, true), EYE_HEIGHT), `${p}, a space that begins at the head`)
  // Automatic, and they stand up from the chair: on their own feet a second later.
  const t = new Worn(new Wearer({ y: 1.15 }), { x: 0, y: 0, z: 0 })
  t.walk(); t.rig.takeJump()
  assert.ok(near(t.eye()[1], EYE_HEIGHT))
  t.w.y = 1.66
  t.stand(1.1)
  assert.ok(near(t.eye()[1], 1.66), `${t.eye()[1]}`)
  assert.equal(t.rig.takeJump(), true)
  // Crouching for as long as they like is only crouching: nothing is captured for it.
  t.w.y = 0.9
  t.stand(5)
  assert.ok(near(t.eye()[1], 0.9))
  assert.equal(t.rig.takeJump(), false)
  // Sitting down for good: the menu's Recentre, or the setting, takes it.
  t.rig.recentre()
  t.walk()
  assert.ok(near(t.eye()[1], EYE_HEIGHT))
  t.rig.setPosture('standing')
  t.walk()
  assert.ok(near(t.eye()[1], 0.9), 'a change of posture counts at the next frame')
  // A taller body lifts the seated view with it (the wardrobe's height).
  t.rig.setPosture('seated')
  t.rig.setEyeHeight(1.9)
  t.walk()
  assert.ok(near(t.eye()[1], 1.9))
})

test('recentre: over the body, facing what the body faces; with the body turned to the wearer first, the view does not turn', () => {
  const t = new Worn(new Wearer({ x: 1, z: 1, yaw: 0.2 }), undefined, 1)
  t.walk(); t.rig.takeJump()
  Object.assign(t.w, { x: 1.2, z: 0.9, yaw: 1.4 })
  t.walk()
  const looked = t.rig.facing
  t.yaw = t.rig.facing // as the engine does (engine.ts recentre)
  t.rig.recentre()
  t.walk()
  closeTo([t.eye()[0], t.eye()[2]], [10, -4], 'over the feet')
  assert.ok(near(wrap(t.rig.pose.yaw - looked), 0, 1e-9))
  assert.equal(t.rig.takeJump(), true)
  // Where the body may not be turned by a head (a shared room, a recording), the view turns to the body.
  t.w.yaw = -2
  t.walk()
  t.rig.recentre()
  t.walk()
  assert.ok(near(wrap(t.rig.pose.yaw - t.yaw), 0, 1e-9))
  const bare = new HeadRig()
  bare.recentre()
  assert.equal(bare.takeJump(), false, 'nothing to recentre without a headset')
})

test('a headset that does not see: nothing is measured before the first pose, a capture due while tracking is lost is made from the last pose and again from the next real one', () => {
  const t = new Worn(new Wearer({ x: 2, z: 2, yaw: 1 }))
  t.w.tracked = false
  for (let i = 0; i < 5; i++) t.walk()
  assert.equal(t.rig.posed, false)
  assert.equal(t.rig.takeJump(), false, 'nothing captured')
  assert.equal(t.rig.follow({ x: 0, z: 0 }, WALK), false)
  t.w.tracked = true
  t.walk()
  closeTo(t.eye(), [10, 2.12, -4], 'the first pose')
  assert.equal(t.rig.takeJump(), true)
  // Lost as the seat is taken: placed by the last pose, and set right by the first new one.
  t.w.tracked = false
  const drive = () => t.rig.inVehicle(t.cam, { x: 0, y: 0.56, z: 0 }, FLAT, KIND.sedan, 0, 0, H)
  drive()
  const eye = [DRIVER_EYE.x, 0.56 + DRIVER_EYE.y, DRIVER_EYE.z]
  closeTo(t.eye(), eye, 'by the last pose')
  assert.equal(t.rig.takeJump(), true)
  drive()
  assert.equal(t.rig.takeJump(), false, 'once')
  Object.assign(t.w, { tracked: true, x: 2.3, y: 1.1, z: 1.7, yaw: -1 })
  drive()
  closeTo(t.eye(), eye, 'by the new one')
  assert.ok(near(wrap(t.rig.pose.yaw), 0, 1e-9))
  assert.equal(t.rig.takeJump(), true)
  drive()
  assert.equal(t.rig.takeJump(), false)
})

test('straying is counted in time, on the floor, and only past the limit; a frame of no length counts nothing', () => {
  const t = new Worn(new Wearer({ y: 1.7 }))
  t.walk(); t.rig.takeJump()
  // The body is held (nobody asks follow): a wearer just inside the limit is left alone for good.
  t.w.x = XR_STRAY_M - 0.01
  t.stand(3)
  assert.equal(t.rig.takeJump(), false)
  t.w.x = XR_STRAY_M + 0.01
  for (let i = 0; i < 500; i++) t.walk(0, false)
  assert.equal(t.rig.takeJump(), false, 'no time has passed')
  t.stand(1.05)
  assert.equal(t.rig.takeJump(), true)
  closeTo([t.eye()[0], t.eye()[2]], [10, -4], 'over the body')
})

test('the way the wearer looks is laid flat, and held while they look at the sky or at their feet: forward on a stick does not swing', () => {
  const t = new Worn(new Wearer({ yaw: 0.3 }), undefined, 1)
  t.walk()
  for (const pitch of [0, 0.9, -1.2, 1.3]) {
    Object.assign(t.w, { yaw: 0.8, pitch })
    t.walk()
    assert.ok(near(wrap(t.rig.facing - 1.5), 0, 1e-9), `pitch ${pitch}: ${t.rig.facing}`)
  }
  // Straight down, the pose's own yaw may be anything.
  Object.assign(t.w, { yaw: -2.5, pitch: -1.55 })
  t.walk()
  assert.ok(near(wrap(t.rig.facing - 1.5), 0, 1e-9))
})

test('a place and a ray of the wearer\'s own space, taken to the city, agree with the view: what stands a metre ahead of them there stands a metre ahead here', () => {
  const t = new Worn(new Wearer({ x: 1, y: 1.5, z: -2, yaw: 0.9 }), undefined, -1.1)
  t.walk()
  Object.assign(t.w, { x: 1.3, y: 1.44, z: -2.2, yaw: 2 })
  t.walk()
  const h = t.rig.headAt, out = { x: 0, y: 0, z: 0, yaw: 0 }
  closeTo([h.x, h.y, h.z, wrap(h.yaw)], [1.3, 1.44, -2.2, 2], 'the head in its own space')
  t.rig.toCity({ x: h.x - Math.sin(h.yaw), y: h.y - 0.2, z: h.z - Math.cos(h.yaw), yaw: h.yaw }, out)
  const f = t.cam.getWorldDirection(new Vector3()), e = t.eye()
  closeTo([out.x, out.y, out.z], [e[0] + f.x, e[1] - 0.2, e[2] + f.z], 'a metre ahead', 1e-6)
  assert.ok(near(wrap(out.yaw - t.rig.pose.yaw), 0, 1e-9))
  const self = { x: 1.3, y: 1.44, z: -2.2, yaw: 2 }
  assert.equal(t.rig.toCity(self, self), self)
  closeTo([self.x, self.y, self.z], e, 'written over itself', 1e-9)
  const ray: AimRay = { ox: 0, oy: 0, oz: 0, dx: 0, dy: 0, dz: 0 }
  t.rig.rayToCity({ ox: h.x, oy: h.y, oz: h.z, dx: -Math.sin(2) * 0.6, dy: 0.8, dz: -Math.cos(2) * 0.6 }, ray)
  closeTo([ray.ox, ray.oy, ray.oz], e, 'from the eye', 1e-9)
  closeTo([ray.dx, ray.dy, ray.dz], [f.x * 0.6, 0.8, f.z * 0.6], 'up and ahead', 1e-6)
})

test('broken numbers hold the last good place or turn, and never blank the view', () => {
  const t = new Worn(new Wearer({ yaw: 0.52 }), undefined, Math.PI / 2)
  t.walk()
  const e = t.eye(), yaw = t.rig.pose.yaw
  t.yaw = Number.NaN
  t.walk()
  closeTo([...t.eye(), t.rig.pose.yaw], [...e, yaw], 'a yaw that is none')
  t.yaw = Math.PI / 2
  for (const bad of [Number.NaN, Number.POSITIVE_INFINITY]) {
    t.feet.x = bad
    t.walk()
    closeTo(t.eye(), e, `feet at ${bad}`)
  }
  t.feet.x = 10
  t.walk()
  closeTo(t.eye(), e, 'and on it goes')
})

test('taken off: the next frame is the flat page\'s again, snapped, at the body\'s own eye, and nothing measured is left; put on again, it begins again', () => {
  const t = new Worn(new Wearer({ x: 3, y: 1.8, z: 3, yaw: 2 }))
  t.walk(); t.w.x += 0.4; t.walk()
  t.rig.setHeadset(null)
  assert.equal(t.rig.headset, false)
  assert.equal(t.rig.posed, false)
  closeTo([t.rig.headAt.x, t.rig.headAt.y, t.rig.headAt.z, t.rig.headAt.yaw], [0, 0, 0, 0], 'forgotten')
  assert.equal(t.rig.takeJump(), false)
  t.rig.onFoot(t.cam, 0, 0, 0, 0, 0.3, H)
  closeTo(t.eye(), [0, EYE_HEIGHT, 0], 'the body\'s eye')
  assert.deepEqual(t.rig.pose, { x: 0, y: EYE_HEIGHT, z: 0, yaw: 0, pitch: 0.3 })
  // Somebody else puts it on, sitting on the other side of the room.
  const other = new Wearer({ x: -4, y: 1.1, z: 0, yaw: -3 })
  t.rig.setHeadset(other.compose)
  t.rig.onFoot(t.cam, 1, 0, 1, 0.7, 0, H)
  closeTo(t.eye(), [1, EYE_HEIGHT, 1], 'over the feet, at the body\'s eye')
  assert.ok(near(wrap(t.rig.pose.yaw - 0.7), 0, 1e-9))
  assert.equal(t.rig.takeJump(), true)
})
