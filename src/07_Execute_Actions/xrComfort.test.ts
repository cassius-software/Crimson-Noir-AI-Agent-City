// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It proves the headset mode's comfort arithmetic (xrComfort.ts) in Node: that settings
 * come out of anything at all as nine choices from their lists, and that only those nine are ever written; that rigFor
 * puts the wearer's head over the body, checked against three's own objects for seeded heads near the middle of their
 * space and far from it, tilted, and with yaws many turns round; that flatYaw agrees with three and holds steady where
 * the Euler yaw swings; and that the fade keeps the flash rule and always gives the view back, under storms of dip()
 * calls, late stamps, a clock that is set back and a page that sleeps, all counted in the wearer's own time. The
 * numbers are seeded, so a failure repeats. No headset has run any of this: UNCONFIRMED on real hardware.
 * What breaks if it is removed? A stored value off its list could reach the stick or the rig, a recentre could leave
 * the wearer beside the seat or turned away from the windscreen, and a change to the fade could flash the whole view
 * faster than the rule allows, or leave it black, with nothing to notice.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { Euler, Matrix4, Object3D, PerspectiveCamera, Quaternion, Vector3 } from 'three/webgpu'
import type { XrVibration as HardwareVibration } from '../04_Connect_Hardware/xrHaptics.ts'
import { RUN, WALK } from './simProtocol.ts'
import {
  breakDue, centreFrom, comfortText, flatYaw, footScale, loadComfort, nextComfort, parseComfort, rigFor, saveComfort, strayed,
  XR_COMFORT_CHOICES, XR_COMFORT_DEFAULTS, XR_COMFORT_FIELDS, XR_COMFORT_KEY, XR_FADE, XR_FADE_BLACK, XR_FLAT_YAW_CONE_DEG,
  XR_NO_CENTRE, XR_STRAY_M, XrFade,
  type XrCentre, type XrComfort, type XrLocalHead, type XrVibration,
} from './xrComfort.ts'

const TAU = Math.PI * 2
const DEG = Math.PI / 180
const near = (a: number, b: number, eps = 1e-9) => Math.abs(a - b) <= eps
/** An angle wrapped into [-pi, pi). */
const wrap = (a: number) => a - TAU * Math.floor((a + Math.PI) / TAU)
const sameAngle = (a: number, b: number, eps = 1e-8) => Math.abs(wrap(a - b)) <= eps
const BROKEN = [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]
const DEFAULTS: XrComfort = { ...XR_COMFORT_DEFAULTS }
/** Every field off its default, so that a fallback is seen to touch its own field only. */
const OTHERS: XrComfort = { posture: 'seated', snapDeg: 45, walk: 2, run: 5.2, fade: false, snapFade: true, ride: false, vibration: 'alerts', breakMin: 45 }

type Rnd = () => number
/** A small seeded generator (mulberry32): the same seed gives the same numbers, so a failing case can be run again. */
function seeded(seed: number): Rnd {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const between = (rnd: Rnd, lo: number, hi: number) => lo + (hi - lo) * rnd()

// ---------------------------------------------------------------------------------------------------------------------
// The settings

test('the defaults, the key, the fields and the choices are the ones the design names, and none of them can be changed', () => {
  assert.deepEqual(XR_COMFORT_DEFAULTS, { posture: 'auto', snapDeg: 30, walk: 1.4, run: 2.8, fade: true, snapFade: false, ride: true, vibration: 'full', breakMin: 30 })
  assert.equal(XR_COMFORT_KEY, 'civic-simulation:headset:v1')
  assert.deepEqual(XR_COMFORT_FIELDS, ['posture', 'snapDeg', 'walk', 'run', 'fade', 'snapFade', 'ride', 'vibration', 'breakMin'])
  assert.deepEqual(XR_COMFORT_CHOICES, {
    posture: ['auto', 'standing', 'seated'], snapDeg: [15, 22.5, 30, 45], walk: [1, 1.4, 2], run: [2.8, 5.2],
    fade: [true, false], snapFade: [true, false], ride: [true, false], vibration: ['off', 'alerts', 'full'], breakMin: [0, 20, 30, 45],
  })
  for (const o of [XR_COMFORT_DEFAULTS, XR_COMFORT_FIELDS, XR_COMFORT_CHOICES, ...Object.values(XR_COMFORT_CHOICES)]) assert.ok(Object.isFrozen(o))
  // The realm's own speeds are on the lists, so a wearer can have the flat page's pace back.
  assert.equal(Math.max(...XR_COMFORT_CHOICES.walk), WALK)
  assert.equal(Math.max(...XR_COMFORT_CHOICES.run), RUN)
})

test('the vibration levels are one type with the hardware stage\'s own, though each file declares them', () => {
  type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false
  // Does not compile (tsc -b checks this file) once either union gains, loses or renames a member.
  const same: Same<XrVibration, HardwareVibration> = true
  assert.ok(same)
})

test('parseComfort: whatever is not a record of choices reads as the defaults, a fresh record each time', () => {
  const junk: unknown[] = [
    null, undefined, 0, Number.NaN, '', '{"posture":"seated"}', true, Symbol('posture'), 10n, () => ({ posture: 'seated' }),
    ['seated'], Object.assign([], { posture: 'seated' }), new Map([['posture', 'seated']]), new Date(0), Object.create(null),
  ]
  // The message names the place in the list: not every one of these can be turned into text.
  junk.forEach((j, i) => assert.deepEqual(parseComfort(j), DEFAULTS, `junk ${i}, ${typeof j}`))
  const mine = parseComfort(null)
  mine.posture = 'seated' // throws if the frozen defaults themselves were handed out
  assert.equal(parseComfort(null).posture, 'auto')
})

test('parseComfort: each field takes exactly the values on its list, compared strictly, and falls back by itself', () => {
  const flags: unknown[] = [0, 1, 'true', 'false', null, undefined, [], {}, Object(true)]
  const strangers: Record<keyof XrComfort, unknown[]> = {
    posture: ['Seated', ' seated', 'lying', '', 1, null, ['seated'], { toString: () => 'seated' }, Object('seated')],
    snapDeg: ['30', 29.999, 90, 0, -30, ...BROKEN, null, [30], Object(30), 30n, true],
    walk: ['1.4', 1.5, 0, -1.4, 5.2, Number.NaN, true],
    run: ['2.8', 1.4, 0, 100, -5.2, Number.NaN],
    fade: flags, snapFade: flags, ride: flags,
    vibration: ['Full', 'on', '', 0, true, null, ['full']],
    breakMin: ['30', '0', 10, 60, -20, 0.5, ...BROKEN, false, null, [30]],
  }
  for (const f of XR_COMFORT_FIELDS) {
    for (const v of XR_COMFORT_CHOICES[f]) assert.deepEqual(parseComfort({ [f]: v }), { ...DEFAULTS, [f]: v }, `${f} = ${v}`)
    strangers[f].forEach((v, i) => assert.deepEqual(parseComfort({ ...OTHERS, [f]: v }), { ...OTHERS, [f]: DEFAULTS[f] }, `${f}, stranger ${i}, ${typeof v}`))
  }
  assert.ok(Object.is(parseComfort({ breakMin: -0 }).breakMin, 0), 'the list\'s own zero comes back, not the stranger\'s negative one')
})

test('parseComfort: extra keys are dropped, inherited values do not count, and a property that throws costs only itself', () => {
  assert.deepEqual(parseComfort({ ...OTHERS, headY: 1.62, centre: { x: 0.4 }, yaw: 0.3, '': 0 }), OTHERS)
  // Inherited: a prototype carrying choices, a class's getters, and the JSON spellings of the same trick.
  assert.deepEqual(parseComfort(Object.create({ posture: 'seated', fade: false })), DEFAULTS)
  class Getters { get posture() { return 'seated' } }
  assert.deepEqual(parseComfort(new Getters()), DEFAULTS)
  assert.deepEqual(parseComfort(JSON.parse('{"__proto__":{"posture":"seated","fade":false},"snapDeg":45}')), { ...DEFAULTS, snapDeg: 45 })
  assert.deepEqual(parseComfort(JSON.parse('{"constructor":{"prototype":{"posture":"seated"}}}')), DEFAULTS)
  assert.equal(({} as { posture?: unknown }).posture, undefined, 'nothing was written onto Object.prototype')
  assert.equal(parseComfort(Object.assign(Object.create(null), { posture: 'seated' })).posture, 'seated', 'a record with no prototype at all is read')
  assert.equal(parseComfort({ hasOwnProperty: () => false, posture: 'seated' }).posture, 'seated', 'the record is never asked about itself')
  // A polluted Object.prototype must not leak into the settings of a record that says nothing.
  const proto = Object.prototype as unknown as Record<string, unknown>
  try {
    proto.posture = 'seated'; proto.fade = false
    assert.deepEqual(parseComfort({}), DEFAULTS)
    assert.deepEqual(loadComfort({ getItem: () => '{"walk":2}' }), { ...DEFAULTS, walk: 2 })
  } finally {
    delete proto.posture; delete proto.fade
  }
  // Throwing: two getters, a proxy whose every trap throws, a revoked proxy.
  const boom = () => { throw new Error('no') }
  assert.deepEqual(parseComfort({ get posture() { return boom() }, snapDeg: 45, get walk() { return boom() }, breakMin: 20 }), { ...DEFAULTS, snapDeg: 45, breakMin: 20 })
  assert.deepEqual(parseComfort(new Proxy({}, { get: boom, has: boom, getOwnPropertyDescriptor: boom, ownKeys: boom, getPrototypeOf: boom })), DEFAULTS)
  const gone = Proxy.revocable({}, {})
  gone.revoke()
  assert.deepEqual(parseComfort(gone.proxy), DEFAULTS)
})

/** A store in memory, noting every key it is asked about. */
function memory(initial?: string) {
  const kept = new Map<string, string>(), asked: string[] = []
  if (initial !== undefined) kept.set(XR_COMFORT_KEY, initial)
  return {
    kept, asked,
    getItem: (k: string): string | null => { asked.push(k); return kept.get(k) ?? null },
    setItem: (k: string, v: string): void => { asked.push(k); kept.set(k, v) },
  }
}

test('loadComfort never throws: no store, a store that throws and every kind of rubbish under the key read as the defaults', () => {
  assert.deepEqual(loadComfort(null), DEFAULTS)
  assert.deepEqual(loadComfort({ getItem: () => { throw new Error('storage refused') } }), DEFAULTS)
  for (const raw of ['', 'not json', '{', 'null', '[]', '"seated"', '42', '[{"posture":"seated"}]', '{"posture":"lying","snapDeg":null,"walk":1e999}', '\u0000']) {
    assert.deepEqual(loadComfort(memory(raw)), DEFAULTS, JSON.stringify(raw))
  }
  for (const odd of [undefined, 5, ['{}'], { posture: 'seated' }]) assert.deepEqual(loadComfort({ getItem: () => odd as unknown as string }), DEFAULTS, typeof odd)
  const store = memory('{"posture":"seated","snapDeg":22.5,"walk":7,"extra":[1,2,3]}')
  assert.deepEqual(loadComfort(store), { ...DEFAULTS, posture: 'seated', snapDeg: 22.5 }, 'each field by itself')
  assert.deepEqual(store.asked, [XR_COMFORT_KEY], 'one key, asked for once')
  assert.deepEqual(loadComfort(memory(`{"posture":"seated"${' '.repeat(600)}}`)), DEFAULTS, 'far longer than anything saveComfort writes: not parsed at all')
})

test('saveComfort never throws and writes the nine choices and nothing else; every combination comes back as it went in', () => {
  for (const setItem of [() => { throw new Error('quota') }, undefined]) assert.doesNotThrow(() => saveComfort({ setItem } as unknown as { setItem(k: string, v: string): void }, DEFAULTS))
  assert.doesNotThrow(() => saveComfort(null, DEFAULTS))
  // 2 * 4 * 3 * 2 * 2 * 2 * 2 * 3 * 4 = 4608 records.
  let every: Record<string, unknown>[] = [{}]
  for (const f of XR_COMFORT_FIELDS) every = every.flatMap((c) => XR_COMFORT_CHOICES[f].map((v) => ({ ...c, [f]: v })))
  assert.equal(every.length, 6912)
  for (const c of every) {
    const store = memory()
    saveComfort(store, c as unknown as XrComfort)
    assert.deepEqual(loadComfort(store), c)
    assert.deepEqual([...store.kept.keys()], [XR_COMFORT_KEY])
  }
  // A measurement riding on the record never reaches storage (the design's privacy rule: a choice may be kept, a pose,
  // a centre or a height may not), and a value off its list is written as its default.
  const store = memory()
  saveComfort(store, { ...DEFAULTS, posture: 'seated', snapDeg: 33, headY: 1.6283, centre: { x: 0.41, yaw: 0.9 } } as unknown as XrComfort)
  assert.equal(store.kept.get(XR_COMFORT_KEY), JSON.stringify({ ...DEFAULTS, posture: 'seated' }))
  // A record that cannot be read at all is written as the defaults.
  for (const bad of [null, 'seated', new Proxy({}, { getOwnPropertyDescriptor: () => { throw new Error('trap') } })]) {
    const s = memory()
    saveComfort(s, bad as unknown as XrComfort)
    assert.deepEqual(JSON.parse(s.kept.get(XR_COMFORT_KEY)!), DEFAULTS)
  }
})

test('nextComfort steps one field through its list and wraps, changing nothing else and never the record it was handed', () => {
  const presses: { [K in keyof XrComfort]: XrComfort[K][] } = {
    posture: ['standing', 'seated', 'auto'], snapDeg: [45, 15, 22.5, 30], walk: [2, 1, 1.4], run: [5.2, 2.8], fade: [false, true],
    snapFade: [true, false], ride: [false, true], vibration: ['off', 'alerts', 'full'], breakMin: [45, 0, 20, 30],
  }
  for (const f of XR_COMFORT_FIELDS) {
    let c: XrComfort = XR_COMFORT_DEFAULTS // frozen: a step taken in place would throw
    for (const want of presses[f]) {
      c = nextComfort(c, f)
      assert.deepEqual(c, { ...DEFAULTS, [f]: want }, `${f} to ${want}`)
    }
  }
  assert.deepEqual(nextComfort({ ...DEFAULTS, snapDeg: 33, walk: 9 } as unknown as XrComfort, 'snapDeg'), { ...DEFAULTS, snapDeg: 45 }, 'a value off its list counts as the default before the step')
  for (const name of ['nope', '__proto__', 'constructor']) assert.deepEqual(nextComfort(OTHERS, name as keyof XrComfort), OTHERS, name)
})

test('comfortText: a name and a value in plain words for every field and every choice', () => {
  const WORDS: { [K in keyof XrComfort]: [string, string[]] } = {
    posture: ['Posture', ['Automatic', 'Standing', 'Seated']],
    snapDeg: ['Snap turn', ['15 degrees', '22.5 degrees', '30 degrees', '45 degrees']],
    walk: ['Walking speed', ['Slow, 1.0 m/s', 'Normal, 1.4 m/s', 'Brisk, 2.0 m/s']],
    run: ['Running speed', ['Steady, 2.8 m/s', 'Fast, 5.2 m/s']],
    fade: ['Fade on view jumps', ['On', 'Off']],
    snapFade: ['Fade on snap turns', ['On', 'Off']],
    ride: ['Smooth kerbs and steps', ['On', 'Off']],
    vibration: ['Vibration', ['Off', 'Alerts only', 'Full']],
    breakMin: ['Break reminder', ['Off', '20 minutes', '30 minutes', '45 minutes']],
  }
  for (const f of XR_COMFORT_FIELDS) {
    const [label, values] = WORDS[f]
    XR_COMFORT_CHOICES[f].forEach((v, i) => assert.deepEqual(comfortText(f, { ...DEFAULTS, [f]: v }), { label, value: values[i] }, `${f} = ${v}`))
    for (const text of [label, ...values]) {
      // Short, plain ASCII (no button symbol, no long dash, nothing a system font may lack), and no promise about how
      // the mode feels or what it runs on.
      assert.match(text, /^[\x20-\x7e]{2,22}$/)
      assert.doesNotMatch(text, /comfortable|\bsafe|ready|works with|\bfps\b|\bhz\b/i)
    }
  }
  assert.equal(comfortText('snapDeg', { ...DEFAULTS, snapDeg: 33 } as unknown as XrComfort).value, '30 degrees', 'a value off its list reads as the default')
  assert.equal(comfortText('breakMin', null as unknown as XrComfort).value, '30 minutes')
  assert.deepEqual(comfortText('constructor' as keyof XrComfort, DEFAULTS), { label: '', value: '' })
})

test('footScale: a full push moves the body at the chosen speed, never faster than the realm allows, and 1 where there is nothing to scale against', () => {
  for (const walk of XR_COMFORT_CHOICES.walk) assert.ok(near(footScale({ ...DEFAULTS, walk }, false, WALK, RUN) * WALK, walk), `walk ${walk}`)
  for (const run of XR_COMFORT_CHOICES.run) assert.ok(near(footScale({ ...DEFAULTS, run }, true, WALK, RUN) * RUN, run), `run ${run}`)
  assert.equal(footScale(OTHERS, false, WALK, RUN), 1, 'the realm\'s own speed is exactly 1')
  assert.equal(footScale(DEFAULTS, false, 0.5, RUN), 1, 'a cap under the chosen speed')
  assert.equal(footScale(DEFAULTS, true, WALK, 2), 1)
  // No cap to divide by: 1, never NaN or Infinity on the stick. Only the cap of the gait in use is read.
  for (const cap of [0, -2, ...BROKEN]) {
    assert.equal(footScale(DEFAULTS, false, cap, RUN), 1, `walk cap ${cap}`)
    assert.equal(footScale(DEFAULTS, true, WALK, cap), 1, `run cap ${cap}`)
    assert.ok(near(footScale(DEFAULTS, false, WALK, cap), 0.7) && near(footScale(DEFAULTS, true, cap, RUN), 2.8 / 5.2))
  }
  for (const cap of [Number.MIN_VALUE, 1e-6, 1e6, Number.MAX_VALUE]) {
    const scale = footScale(DEFAULTS, false, cap, cap)
    assert.ok(scale > 0 && scale <= 1, `cap ${cap}: ${scale}`)
  }
  assert.ok(near(footScale({ ...DEFAULTS, walk: 99 } as unknown as XrComfort, false, WALK, RUN), 0.7), 'a speed off its list counts as the default')
  assert.ok(near(footScale(null as unknown as XrComfort, false, WALK, RUN), 0.7))
})

// ---------------------------------------------------------------------------------------------------------------------
// The centre

interface Place { x: number; y: number; z: number; yaw: number }
interface HeadCase extends Place { pitch: number; roll: number }
const fresh = (): Place => ({ x: 0, y: 0, z: 0, yaw: 0 })

/**
 * What the head rig does (head.ts), with three's real objects: the rig placed and turned, the camera under it at the
 * headset's pose. `local` is the head as the rig would measure it; the rest is where it is and looks in the city, by
 * three's own arithmetic.
 */
function look(rigAt: Place, head: HeadCase) {
  const rig = new Object3D(), camera = new PerspectiveCamera()
  rig.position.set(rigAt.x, rigAt.y, rigAt.z)
  rig.rotation.set(0, rigAt.yaw, 0, 'YXZ')
  rig.add(camera)
  camera.position.set(head.x, head.y, head.z)
  camera.rotation.set(head.pitch, head.yaw, head.roll, 'YXZ')
  rig.updateMatrixWorld(true)
  const q = camera.quaternion, forward = new Vector3(0, 0, -1).transformDirection(camera.matrixWorld)
  const local: XrLocalHead = { x: head.x, y: head.y, z: head.z, yaw: flatYaw(q.x, q.y, q.z, q.w, Number.NaN) }
  return {
    rig, local, at: new Vector3().setFromMatrixPosition(camera.matrixWorld),
    turn: new Quaternion().setFromRotationMatrix(camera.matrixWorld), facing: Math.atan2(-forward.x, -forward.z),
  }
}

/**
 * Seeded heads, centres and bodies, no two numbers alike: the head tilted and rolled any way that is not within the
 * flatYaw cone, every fourth one hundreds of metres from its space's origin, yaws up to ten turns round either way.
 */
function* cases(seed: number, count: number) {
  const rnd = seeded(seed), turns = () => between(rnd, -60, 60)
  for (let i = 0; i < count; i++) {
    const room = i % 4 === 0 ? 400 : 2, spot = () => between(rnd, -room, room)
    const head: HeadCase = { x: spot(), y: between(rnd, -0.5, 2.1), z: spot(), yaw: turns(), pitch: between(rnd, -77, 77) * DEG, roll: turns() }
    const was: XrCentre = Object.freeze({ x: spot(), y: between(rnd, -1, 1), z: spot(), yaw: turns() })
    const base = { x: between(rnd, -900, 900), y: between(rnd, -30, 30), z: between(rnd, -900, 900) }
    yield { i, head, was, base, bodyYaw: turns(), eye: between(rnd, 1.2, 2.2), snap: between(rnd, -3, 3) }
  }
}

test('rigFor against three: the rig is T(base) Ry(bodyYaw - centre.yaw) T(-centre), so the centre stands on the base and a head facing centre.yaw faces the body\'s way', () => {
  for (const { i, head, was, base, bodyYaw } of cases(1, 300)) {
    const out = fresh()
    assert.equal(rigFor(base.x, base.y, base.z, bodyYaw, was, out), out, 'written into the object handed in')
    const { rig, at, facing } = look(out, head)
    const product = new Matrix4().makeTranslation(base.x, base.y, base.z)
      .multiply(new Matrix4().makeRotationY(bodyYaw - was.yaw))
      .multiply(new Matrix4().makeTranslation(-was.x, -was.y, -was.z))
    product.elements.forEach((e, n) => assert.ok(near(e, rig.matrixWorld.elements[n]), `case ${i}, element ${n}: ${e} against ${rig.matrixWorld.elements[n]}`))
    assert.ok(new Vector3(was.x, was.y, was.z).applyMatrix4(rig.matrixWorld).distanceTo(new Vector3(base.x, base.y, base.z)) < 1e-9, `case ${i}: the centre`)
    assert.ok(near(at.y, base.y + head.y - was.y), `case ${i}: height ${at.y}`)
    assert.ok(sameAngle(facing, bodyYaw + head.yaw - was.yaw), `case ${i}: facing ${facing}`)
  }
})

test('a capture puts the head over the body at the height asked for: with the facing it looks the body\'s way, without it the view does not turn, and a snap turn then pivots about the head', () => {
  for (const { i, head, was, base, bodyYaw, eye, snap } of cases(2, 300)) {
    // The head is measured under whatever centre was in force.
    const before = look(rigFor(base.x, base.y, base.z, bodyYaw, was, fresh()), head)
    for (const want of [eye, null]) for (const takeFacing of [true, false]) {
      const say = `case ${i}, eye ${want}, facing ${takeFacing}`
      const centre = centreFrom(before.local, want, takeFacing, was)
      const after = look(rigFor(base.x, base.y, base.z, bodyYaw, centre, fresh()), head)
      assert.ok(near(after.at.x, base.x) && near(after.at.z, base.z), `${say}: ${after.at.x - base.x}, ${after.at.z - base.z} off the body`)
      assert.ok(near(after.at.y, base.y + (want ?? head.y)), `${say}: ${after.at.y - base.y} above the floor`)
      if (takeFacing) assert.ok(sameAngle(after.facing, bodyYaw), `${say}: faces ${after.facing}`)
      else assert.ok(after.turn.angleTo(before.turn) < 1e-7, `${say}: the view turned`)
      const turned = look(rigFor(base.x, base.y, base.z, bodyYaw + snap, centre, fresh()), head)
      assert.ok(turned.at.distanceTo(after.at) < 1e-9 && sameAngle(turned.facing, after.facing + snap), `${say}: the snap`)
    }
  }
})

test('with no centre the rig is exactly what it was before there was one; a broken number holds the last good turn, place or centre', () => {
  assert.deepEqual(XR_NO_CENTRE, fresh())
  assert.ok(Object.isFrozen(XR_NO_CENTRE))
  // On the body and turned its way, bit for bit.
  for (const { base, bodyYaw } of cases(3, 50)) assert.deepEqual(rigFor(base.x, base.y, base.z, bodyYaw, XR_NO_CENTRE, fresh()), { ...base, yaw: bodyYaw })

  const centre: XrCentre = { x: 0.3, y: 0.1, z: -0.2, yaw: 0.5 }
  const was: XrCentre = Object.freeze({ x: 1, y: 0.25, z: -1, yaw: 0.7 })
  const head: XrLocalHead = { x: 0.4, y: 1.6, z: -0.3, yaw: -1.1 }
  for (const b of BROKEN) {
    // The place: all of it is held, the turn too (the rig turned about its old place would swing the head off the body).
    for (const [x, y, z, c] of [[b, 2, 3, centre], [1, b, 3, centre], [1, 2, b, centre], [1, 2, 3, { ...centre, x: b }], [1, 2, 3, { ...centre, y: b }], [1, 2, 3, { ...centre, z: b }]] as const) {
      assert.deepEqual(rigFor(x, y, z, 0.4, c, { x: 7, y: 8, z: 9, yaw: 1 }), { x: 7, y: 8, z: 9, yaw: 1 })
    }
    // The yaw: the rig keeps its turn and goes on standing over a body that walks on.
    for (const [bodyYaw, c] of [[b, centre], [0.4, { ...centre, yaw: b }]] as const) {
      const out = rigFor(1, 2, 3, bodyYaw, c, { x: 7, y: 8, z: 9, yaw: 1 })
      assert.equal(out.yaw, 1)
      const { at } = look(out, { ...head, x: centre.x, y: centre.y, z: centre.z, pitch: 0, roll: 0 })
      assert.ok(at.distanceTo(new Vector3(1, 2, 3)) < 1e-9, `left behind at ${at.toArray()}`)
    }
    // A capture from a broken pose: that part of the old centre stands.
    assert.deepEqual(centreFrom({ ...head, x: b }, 1.2, true, was), { x: 1, y: 1.6 - 1.2, z: -1, yaw: -1.1 }, 'a broken place holds both floor coordinates')
    assert.deepEqual(centreFrom({ ...head, z: b }, 1.2, true, was), { x: 1, y: 1.6 - 1.2, z: -1, yaw: -1.1 })
    assert.deepEqual(centreFrom({ ...head, y: b }, 1.2, true, was), { x: 0.4, y: 0.25, z: -0.3, yaw: -1.1 })
    assert.deepEqual(centreFrom({ ...head, y: b }, null, true, was), { x: 0.4, y: 0, z: -0.3, yaw: -1.1 }, 'one\'s own height needs no measuring')
    assert.deepEqual(centreFrom(head, b, true, was), { x: 0.4, y: 0.25, z: -0.3, yaw: -1.1 })
    assert.deepEqual(centreFrom({ ...head, yaw: b }, 1.2, true, was), { x: 0.4, y: 1.6 - 1.2, z: -0.3, yaw: 0.7 })
  }
  assert.deepEqual(centreFrom(head, null, false), { x: 0.4, y: 0, z: -0.3, yaw: 0 }, '`was` may be left out: no centre, no turn')
})

test('flatYaw against three, for any rotation at all: the forward laid flat, or the fallback when it is too close to vertical', () => {
  const rnd = seeded(5), flatMin = Math.sin(XR_FLAT_YAW_CONE_DEG * DEG)
  let inside = 0
  for (let i = 0; i < 4000; i++) {
    // Upside down, rolled over, past the vertical, and of any length.
    const [x, y, z, w] = [between(rnd, -1, 1), between(rnd, -1, 1), between(rnd, -1, 1), between(rnd, -1, 1)]
    const forward = new Vector3(0, 0, -1).applyQuaternion(new Quaternion(x, y, z, w).normalize())
    const flat = Math.hypot(forward.x, forward.z), got = flatYaw(x, y, z, w, 9)
    assert.equal(flatYaw(-x, -y, -z, -w, 9), got, 'a quaternion and its negative are one rotation')
    if (near(flat, flatMin, 1e-6)) continue
    if (flat < flatMin) { inside++; assert.equal(got, 9, `case ${i}: flat part ${flat}`) }
    else assert.ok(Math.abs(got) <= Math.PI && sameAngle(got, Math.atan2(-forward.x, -forward.z)), `case ${i}: ${got}`)
  }
  assert.ok(inside > 40, `${inside} inside the cone`)
})

test('flatYaw at the cone\'s edge and at the wrap: the yaw the head was built from up to 78 degrees of pitch whatever the roll, the fallback past it, and no swing where the Euler yaw swings', () => {
  const pose = (yaw: number, pitchDeg: number, roll: number) => new Quaternion().setFromEuler(new Euler(pitchDeg * DEG, yaw, roll, 'YXZ'))
  const read = (q: Quaternion, fallback = 9) => flatYaw(q.x, q.y, q.z, q.w, fallback)
  assert.equal(XR_FLAT_YAW_CONE_DEG, 12)
  for (const yaw of [0, 0.5, -Math.PI / 2, 3.1, Math.PI, -Math.PI, Math.PI - 1e-9, -Math.PI - 1e-9, 5 * Math.PI, -12.345]) for (const roll of [0, 0.7, -2.5, Math.PI]) {
    for (const pitch of [0, 60, -60, 77.99, -77.99]) {
      const q = pose(yaw, pitch, roll), got = read(q)
      assert.ok(Math.abs(got) <= Math.PI && sameAngle(got, yaw), `yaw ${yaw}, pitch ${pitch}, roll ${roll}: ${got}`)
      assert.ok(sameAngle(got, new Euler().setFromQuaternion(q, 'YXZ').y), 'what the head rig read before, so nothing changes away from vertical')
    }
    for (const pitch of [78.01, -78.01, 85, -89.9, 90, -90]) assert.equal(read(pose(yaw, pitch, roll)), 9, `pitch ${pitch}`)
  }
  assert.ok(read(pose(0.5, 0, 0)) > 0, 'to the left is positive: three\'s convention, the head rig\'s')
  // A nod of a fifth of a degree through straight up: the Euler yaw jumps by half a turn, and "forward" on the stick
  // with it. flatYaw gives back the heading it was handed, both times.
  const a = pose(0.4, 89.9, 0), b = a.clone().multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 0.2 * DEG))
  const euler = (q: Quaternion) => new Euler().setFromQuaternion(q, 'YXZ').y
  assert.ok(Math.abs(wrap(euler(b) - euler(a))) > 3)
  assert.equal(read(a, 0.4), 0.4)
  assert.equal(read(b, 0.4), 0.4)
  // No direction to read: the fallback, whatever it is.
  for (const s of [0, 1e-170, 1e200, ...BROKEN]) assert.equal(flatYaw(s, 0, 0, s, 7.5), 7.5, `${s}`)
  for (const n of BROKEN) for (const q of [[n, 0, 0, 1], [0, n, 0, 1], [0, 0, n, 1], [0, 0, 0, n]]) assert.equal(flatYaw(q[0], q[1], q[2], q[3], 7.5), 7.5, `${q}`)
})

test('strayed: more than the limit from the centre on the floor plane, height and yaw not counted, a broken pose never', () => {
  assert.equal(XR_STRAY_M, 0.75)
  const centre: XrCentre = { x: 0.2, y: 0.4, z: -0.3, yaw: 1 }
  for (let k = 0; k < 16; k++) {
    const at = (d: number): XrLocalHead => ({ x: centre.x + d * Math.sin(k), y: k - 8, z: centre.z + d * Math.cos(k), yaw: k })
    // A limit that is not a positive finite number counts as the default.
    for (const limit of [undefined, 0, -1, ...BROKEN]) assert.deepEqual([strayed(at(0.74), centre, limit), strayed(at(0.76), centre, limit)], [false, true], `bearing ${k}, limit ${limit}`)
    assert.deepEqual([strayed(at(0.29), centre, 0.3), strayed(at(0.31), centre, 0.3)], [false, true])
  }
  assert.equal(strayed({ x: 0.75, y: 0, z: 0, yaw: 0 }, XR_NO_CENTRE), false, 'at the limit is not past it')
  for (const b of BROKEN) {
    assert.equal(strayed({ x: b, y: 1.6, z: 5, yaw: 0 }, centre), false)
    assert.equal(strayed({ x: 5, y: 1.6, z: 5, yaw: 0 }, { ...centre, z: b }), false)
    assert.equal(strayed({ x: 5, y: b, z: 5, yaw: b }, centre), true, 'height and yaw are not read at all')
  }
})

// ---------------------------------------------------------------------------------------------------------------------
// The fade and the break reminder

/** The level `ms` into an ease of `inMs`. */
const eased = (ms: number, inMs: number = XR_FADE.inMs) => 1 - (ms / inMs) ** 2 * (3 - 2 * (ms / inMs))

test('XR_FADE: the times, and the arithmetic that ties them to the flash rule', () => {
  assert.deepEqual(XR_FADE, { holdMs: 120, inMs: 250, startHoldMs: 250, startInMs: 500, minGapMs: 1000, perSecond: 1, maxMs: 1000 })
  assert.ok(Object.isFrozen(XR_FADE))
  assert.equal(XR_FADE.perSecond, 1000 / XR_FADE.minGapMs, 'the gap and the count say the same thing')
  assert.ok(XR_FADE.perSecond + 2 <= 3, 'beside the amber beacon\'s own two a second, no more than the three the rule allows')
  assert.ok(XR_FADE.holdMs + XR_FADE.inMs < XR_FADE.minGapMs, 'an ordinary dip is over before another may begin')
  assert.ok(XR_FADE.startHoldMs + XR_FADE.startInMs < XR_FADE.minGapMs, 'and so is a session\'s first')
  assert.equal(XR_FADE_BLACK, 0.999)
})

test('one dip: black at once, held, then eased clear along a smoothstep that only falls; black is true exactly while the level is at or above XR_FADE_BLACK', () => {
  const fade = new XrFade()
  assert.equal(fade.tick(0), 0)
  assert.equal(fade.dip(1000), true)
  assert.deepEqual([fade.level, fade.black], [1, true], 'black as dip returns: the view may move in this same frame')
  let last = 1
  for (let t = 1000; t <= 1500; t += 0.5) {
    const level = fade.tick(t), into = t - 1000 - XR_FADE.holdMs
    assert.equal(level, fade.level)
    assert.ok(near(level, into <= 0 ? 1 : into >= XR_FADE.inMs ? 0 : eased(into), 1e-12), `at ${t}: ${level}`)
    assert.ok(level < last || level === 1 || level === 0, `at ${t}: ${level} after ${last}`)
    assert.equal(fade.black, level >= XR_FADE_BLACK)
    last = level
  }
  // The session's first dip, with its own times; a time that is negative or no number counts as the usual one; zero is
  // a real choice.
  for (const [hold, inMs, held, ease] of [
    [XR_FADE.startHoldMs, XR_FADE.startInMs, 250, 500], [-5, Number.NaN, 120, 250], [Number.NaN, -1, 120, 250],
    [Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, 120, 250], [0, 100, 0, 100],
  ]) {
    const f = new XrFade()
    assert.equal(f.dip(0, hold, inMs), true)
    assert.equal(f.tick(held), 1)
    assert.ok(near(f.tick(held + ease / 2), 0.5, 1e-12), `${hold}, ${inMs}`)
    assert.equal(f.tick(held + ease), 0)
  }
  const cut = new XrFade()
  cut.dip(0, 100, 0)
  assert.deepEqual([cut.tick(99.9), cut.tick(100)], [1, 0], 'no ease: clear at the end of the hold')
})

test('the flash rule at the door: a new darkening only more than minGapMs after the last began, and a refusal changes nothing', () => {
  const fade = new XrFade()
  assert.equal(fade.dip(0), true)
  for (const [t, level] of [[130, eased(10)], [245, 0.5], [400, 0], [XR_FADE.minGapMs, 0]]) {
    assert.equal(fade.dip(t), false, `${t} ms after the last began`)
    assert.ok(near(fade.level, level, 1e-12), 'the refused call left the ease where a tick would')
  }
  assert.equal(fade.dip(XR_FADE.minGapMs + 0.001), true, 'the refusals did not push the door shut')
  assert.equal(fade.level, 1)
  // The gap runs from when the dark began, so a long dip may be followed by another before it is over.
  const long = new XrFade()
  long.dip(0, 700, 900)
  assert.ok(near(long.tick(1010), eased(310, 900), 1e-12))
  assert.equal(long.dip(1010), true)
  assert.equal(long.dip(1010 + 120 + 100), false)
})

test('a dip asked for while black lengthens the black: no flash, never shorter, and the longer of the two eases', () => {
  const fade = new XrFade()
  fade.dip(0)
  assert.equal(fade.dip(100), true, 'inside the gap, but the view is already black')
  assert.equal(fade.tick(220), 1, 'the hold now ends 120 ms after the second call')
  assert.ok(near(fade.tick(220 + 125), 0.5, 1e-12))
  const kept = new XrFade()
  kept.dip(0, 900, 250)
  assert.equal(kept.dip(100, 0, 0), true)
  assert.equal(kept.tick(899), 1, 'a shorter request does not cut the black short')
  assert.ok(near(kept.tick(1025), 0.5, 1e-12), 'nor the ease')
  const longer = new XrFade()
  longer.dip(0, 100, 100)
  longer.dip(50, 100, 400)
  assert.ok(longer.tick(150) === 1 && near(longer.tick(350), 0.5, 1e-12))
})

test('the wearer is never left in the dark: no black and no ease is longer than maxMs, and a caller that asks on every frame gets one black and then the view', () => {
  const greedy = new XrFade()
  assert.equal(greedy.dip(0, 1e12, 1e12), true)
  assert.equal(greedy.tick(XR_FADE.maxMs), 1)
  assert.ok(near(greedy.tick(XR_FADE.maxMs * 1.5), 0.5, 1e-12))
  assert.equal(greedy.tick(XR_FADE.maxMs * 2), 0)
  for (const fps of [10, 36, 72, 90, 120]) {
    const fade = new XrFade()
    let t = 0, lastDark = 0, lastGiven = 0
    for (; t < 30000; t += 1000 / fps) {
      if (fade.dip(t)) lastGiven = t
      if (fade.tick(t) > 0) lastDark = t
    }
    assert.ok(lastDark > 900 && lastDark <= XR_FADE.maxMs + XR_FADE.inMs, `${fps} a second: last dark at ${lastDark}`)
    assert.ok(lastGiven <= XR_FADE.maxMs + 5, `${fps} a second: the last yes at ${lastGiven}`)
    // A gap without asking, and the next jump is hidden as usual.
    assert.equal(fade.dip(t + 300), false)
    assert.equal(fade.dip(t + 300 + XR_FADE.minGapMs), false)
    assert.equal(fade.dip(t + 300 + XR_FADE.minGapMs * 2 + 1), true)
  }
})

test('whether a dip would be given may be asked as often as anyone likes: that is no ask, and holds nothing back', () => {
  const f = new XrFade()
  assert.equal(f.ready(0), true)
  assert.equal(f.level, 0, 'and the view is as it was')
  // A black lengthened to the most it may be is over, and comes again once nobody has asked for a second.
  for (let t = 0; t <= XR_FADE.maxMs; t += 10) f.dip(t)
  assert.equal(f.ready(XR_FADE.maxMs + 5), false)
  let first = Number.NaN
  for (let t = XR_FADE.maxMs + 10; Number.isNaN(first) && t < 5000; t += 10) if (f.ready(t)) first = t
  assert.equal(first, XR_FADE.maxMs + XR_FADE.minGapMs + 10)
  assert.equal(f.dip(first), true)
  assert.equal(f.ready(Number.NaN), false)
  assert.equal(f.level, 1, 'a time that is no time touches nothing')
})

interface Sample { t: number; v: number }
interface Change { t: number; dir: 1 | -1 }

/**
 * Every change of a tenth or more in a series of levels, as the flash rule counts them, found without knowing how the
 * fade works: the level is followed to each extreme, and a change is recorded at the moment it has moved a tenth away
 * from the last extreme in the other direction. Up (dir 1) is darker. The changes alternate by construction, and a
 * flash is a pair of them.
 */
function changes(series: readonly Sample[], tenth = 0.1): Change[] {
  const out: Change[] = []
  let dir: 0 | 1 | -1 = 0
  let extreme = series[0].v
  for (const s of series) {
    const moved = s.v - extreme
    if (dir === 0 ? Math.abs(moved) >= tenth : moved * dir <= -tenth) { dir = moved > 0 ? 1 : -1; extreme = s.v; out.push({ t: s.t, dir }) }
    else if (moved * dir > 0) extreme = s.v
  }
  return out
}

/**
 * The worst one-second window of a run: the most darkenings, the most flashes (pairs of opposing changes) and the
 * most whole clear-to-black-to-clear cycles any window holds. Windows are closed at both ends and start at each
 * change: any other window holds no more than the one starting at its first change.
 */
function worstSecond(all: readonly Change[]): { darkenings: number; flashes: number; cycles: number } {
  const worst = { darkenings: 0, flashes: 0, cycles: 0 }
  for (let i = 0; i < all.length; i++) {
    let j = i, ups = 0, whole = 0
    for (; j < all.length && all[j].t <= all[i].t + 1000; j++) {
      if (all[j].dir === 1) ups++
      else if (ups > whole) whole++
    }
    worst.darkenings = Math.max(worst.darkenings, ups)
    worst.flashes = Math.max(worst.flashes, Math.floor((j - i) / 2))
    worst.cycles = Math.max(worst.cycles, whole)
  }
  return worst
}

test('the change counter itself: it finds the flashes in series whose answer is known', () => {
  const series = (seconds: number, level: (ms: number) => number): Sample[] => Array.from({ length: seconds * 1000 + 1 }, (_, t) => ({ t, v: level(t) }))
  const square = (periodMs: number) => changes(series(6, (t) => (t % periodMs >= periodMs / 2 ? 1 : 0)))
  // Four blinks a second are four flashes. The fifth darkening is the one at the closed window's far end: a second
  // that starts on a darkening ends on one too, which is why the fade's gap is MORE than minGapMs and not equal to it.
  assert.deepEqual(worstSecond(square(250)), { darkenings: 5, flashes: 4, cycles: 4 })
  assert.deepEqual(worstSecond(square(500)), { darkenings: 3, flashes: 2, cycles: 2 }, 'exactly two a second')
  assert.deepEqual(worstSecond(square(1000)), { darkenings: 2, flashes: 1, cycles: 1 })
  assert.deepEqual(changes(series(3, (t) => 0.5 + 0.04 * Math.sin(t / 5))), [], 'a swing of less than a tenth is not a flash')
  assert.deepEqual(changes(series(1, (t) => t / 1000)).map((c) => c.dir), [1], 'one long rise is one change')
  assert.deepEqual(changes(series(1, (t) => Math.abs(1 - t / 500))).map((c) => c.dir), [-1, 1], 'down and up again are two')
})

interface Storm {
  name: string
  seed: number
  frames: number
  /** True time from one frame to the next, ms: what the wearer lives through, and what the rule is counted in. */
  step: (rnd: Rnd) => number
  /** The chance that a frame asks for a dip. */
  asks: number
  /** The hold and the ease asked for; undefined takes the default. */
  times: (rnd: Rnd) => [number | undefined, number | undefined]
  /** How old a stamp may be by the time it is used, ms, each call by its own amount: a frame's and an ask's (no age unless given). */
  late?: { frame: number; ask: number }
  /** How far the clock is set back before this frame, ms (never unless given). */
  back?: (rnd: Rnd) => number
  /** Not an empty proof: the storm darkened the view at least this often, and at least this many calls were refused. */
  least: { given: number; refused: number }
}

const any = <T>(rnd: Rnd, ...of: T[]): T => of[Math.floor(rnd() * of.length)]
const frame = (rnd: Rnd) => between(rnd, 2, 30)
const STORMS: Storm[] = [
  { name: 'no hold and no ease, asked every millisecond and several times in one', seed: 11, frames: 40000, step: (r) => any(r, 0, 1), asks: 1, times: () => [0, 0], least: { given: 15, refused: 30000 } },
  {
    name: 'holds and eases of every kind, the usual ones and broken numbers among them', seed: 13, frames: 12000, step: frame, asks: 0.1,
    times: (r) => [any(r, 0, 1, 50, undefined, Number.NaN, -3), any(r, 0, 1, 10, 100, undefined, Number.NaN)], least: { given: 120, refused: 500 },
  },
  { name: 'long holds and long eases', seed: 14, frames: 20000, step: frame, asks: 0.03, times: (r) => [between(r, 0, 1500), between(r, 0, 1500)], least: { given: 90, refused: 5 } },
  {
    name: 'a clock that is set back and a page that sleeps', seed: 15, frames: 12000, step: (r) => (r() < 0.99 ? frame(r) : between(r, 100, 1e7)), asks: 0.1,
    times: (r) => [any(r, 0, 50, undefined), any(r, 0, 100, undefined)], back: (r) => (r() < 0.02 ? 10 ** between(r, 3.1, 9) : 0), least: { given: 120, refused: 500 },
  },
  // The engine's two readings of one clock, performance.now() and a frame's own time, which is as old as the frame's work
  // is long: seconds, in a stall.
  { name: 'frames stamped up to three seconds late among asks stamped on time', seed: 16, frames: 20000, step: (r) => between(r, 2, 12), asks: 1, times: () => [0, 0], late: { frame: 3000, ask: 0 }, least: { given: 100, refused: 15000 } },
  { name: 'every stamp late by up to 40 ms', seed: 17, frames: 20000, step: (r) => between(r, 2, 12), asks: 1, times: () => [0, 0], late: { frame: 40, ask: 40 }, least: { given: 100, refused: 15000 } },
]

for (const storm of STORMS) {
  test(`a storm of dips keeps the flash rule: ${storm.name}`, () => {
    const rnd = seeded(storm.seed), fade = new XrFade(), late = storm.late ?? { frame: 0, ask: 0 }
    const series: Sample[] = [{ t: 0, v: 0 }], given: number[] = []
    let real = 0, offset = 0, refused = 0
    const stamp = (age: number) => real + offset - between(rnd, 0, age)
    for (let i = 0; i < storm.frames; i++) {
      real += storm.step(rnd)
      offset -= storm.back?.(rnd) ?? 0
      const was = fade.level, now = fade.tick(stamp(late.frame))
      assert.ok(now >= 0 && now <= was, `frame ${i}: a tick took the level from ${was} to ${now}`)
      if (!storm.late && !storm.back) assert.ok(!fade.black || real - given[given.length - 1] <= XR_FADE.maxMs * 1.02, `frame ${i}: black since ${given[given.length - 1]}, now ${real}`)
      series.push({ t: real, v: now })
      if (rnd() >= storm.asks) continue
      const dark = fade.black, [hold, ease] = storm.times(rnd), at = stamp(late.ask), will = fade.ready(at)
      assert.equal(fade.ready(at), will, 'asked whether it would, it does nothing')
      if (fade.dip(at, hold, ease)) {
        assert.ok(will, `frame ${i}: given, and it had said no`)
        assert.equal(fade.level, 1)
        if (!dark) given.push(real)
      } else {
        // (The call's own stamp may be the newer one, and then the ease has moved on a little: late stamps only.)
        assert.ok(!will && (storm.late ? fade.level <= now : !dark && fade.level === now), `frame ${i}: refused, ${now} to ${fade.level}`)
        refused++
      }
      series.push({ t: real, v: fade.level })
    }
    const worst = worstSecond(changes(series)), said = `${given.length} given, ${refused} refused, worst second ${JSON.stringify(worst)}`
    assert.ok(given.length >= storm.least.given && refused >= storm.least.refused, said)
    // In the wearer's own time no two darkenings begin within the gap and no three within a second. An ask that was
    // itself stamped late may cost its age, once: it must not add up from dip to dip, and two in a second is the most.
    for (const k of [1, 2]) for (let i = k; i < given.length; i++) assert.ok(given[i] - given[i - k] > k * XR_FADE.minGapMs - late.ask, `${given[i - k]} then ${given[i]}: ${said}`)
    const most = late.ask > 0 ? XR_FADE.perSecond + 1 : XR_FADE.perSecond
    assert.ok(worst.darkenings <= most && worst.flashes <= most && worst.cycles <= most, said)
  })
}

test('the clock: a late stamp passes no time, a clock set back goes on from there, a leap ends the dip, and a time that is no number shows the view', () => {
  // Late: nothing moves, however often it happens, and the gap has not run out any sooner for it.
  const late = new XrFade()
  late.dip(0)
  assert.ok(near(late.tick(245), 0.5, 1e-12))
  for (let i = 0; i < 100; i++) assert.equal(late.tick(i % 2 ? 245 : 220), 0.5, `call ${i}`)
  assert.equal(late.tick(370), 0)
  assert.equal(late.dip(1000), false)
  assert.equal(late.dip(1000.5), true)
  // The ask may be the late one: it is black for its whole hold all the same, counted from the newest stamp.
  const asked = new XrFade()
  asked.tick(1000)
  assert.equal(asked.dip(800), true)
  assert.equal(asked.tick(1000 + XR_FADE.holdMs), 1)
  assert.ok(near(asked.tick(1000 + 245), 0.5, 1e-12))

  // A stall: the ask was stamped after two seconds of a frame's work, and then the frame's own stamp came. The way
  // forward from there is seen a second time, and still does not count toward the gap.
  const stalled = new XrFade()
  stalled.dip(2000)
  stalled.tick(0)
  assert.equal(stalled.tick(2450), 0)
  assert.equal(stalled.dip(3000), false)
  assert.equal(stalled.dip(3000.5), true)

  // Set back during the hold: the 70 ms of black that were left are still 70 ms, and so for what was left of the gap.
  const held = new XrFade()
  held.dip(10000)
  held.tick(10050)
  assert.deepEqual([held.tick(3), held.tick(3 + 70)], [1, 1], 'still black, and not for ten seconds more')
  assert.ok(near(held.tick(3 + 70 + 125), 0.5, 1e-9))
  assert.equal(held.tick(3 + 70 + 250), 0)
  assert.equal(held.dip(3 + 950), false, 'the door does not open early')
  assert.equal(held.dip(3 + 950.5), true, 'and is not locked')
  // Set back during the ease, by a little more than a stamp can be late or by years: no rise, no wait.
  for (const back of [1001, 1e4, 1e12]) {
    const easing = new XrFade()
    easing.dip(0)
    const mid = easing.tick(245), after = easing.tick(245 - back)
    assert.ok(after <= mid && near(after, mid, 1e-5), `back ${back}: ${mid} to ${after}`)
    assert.equal(easing.tick(245 - back + 126), 0)
  }
  // Set back after a caller has worn out its black by asking on and on: its pause is counted on the new clock.
  const worn = new XrFade()
  for (let t = 1e6; t < 1e6 + 2000; t += 10) worn.dip(t)
  assert.equal(worn.tick(50), 0)
  assert.equal(worn.dip(50 + XR_FADE.minGapMs + 1), true)

  // A leap ends the dip; so does the way back from the wildest stamp there is.
  const slept = new XrFade()
  slept.dip(0)
  assert.equal(slept.tick(1e15), 0)
  assert.equal(slept.dip(1e15 + 1), true)
  assert.equal(slept.dip(Number.MAX_VALUE), true)
  assert.equal(slept.tick(5 + 371), 0, 'not black for ever at a time too large to add to')
  assert.equal(slept.dip(5 + 371 + 1001), true)
  assert.equal(slept.tick(5 + 371 + 1001 + 370), 0)

  for (const bad of BROKEN) {
    const fade = new XrFade()
    assert.equal(fade.dip(bad), false)
    assert.equal(fade.tick(bad), 0)
    assert.equal(fade.dip(0), true)
    assert.equal(fade.dip(bad), false)
    assert.equal(fade.level, 1, 'the refused call changed nothing')
    assert.equal(fade.tick(bad), 0, 'never left black with no way back')
    assert.equal(fade.tick(60), 0, 'that dip is over')
    assert.equal(fade.dip(100), false, 'and the flash rule still counts from when it began')
    assert.equal(fade.dip(1000.5), true)
  }
})

test('breakDue: after breakMin minutes of the session, again that long after it was last shown, and never for 0', () => {
  const MIN = 60000
  // A session as the engine would run it: asked every second for two hours and ten minutes, stamped when shown.
  for (const [minutes, want] of [[20, [20, 40, 60, 80, 100, 120]], [30, [30, 60, 90, 120]], [45, [45, 90]], [0, []]] as const) {
    const shown: number[] = []
    let last = 0
    for (let t = 0; t <= 130 * MIN; t += 1000) if (breakDue(t, last, minutes)) { shown.push(t / MIN); last = t }
    assert.deepEqual(shown, want, `every ${minutes} minutes`)
  }
  assert.deepEqual([breakDue(30 * MIN - 1, 0, 30), breakDue(30 * MIN, 0, 30)], [false, true], 'on the minute')
  for (const off of [-30, ...BROKEN]) assert.equal(breakDue(1e9, 0, off), false, `breakMin ${off}`)
  for (const bad of [-5 * MIN, ...BROKEN]) assert.equal(breakDue(bad, 0, 30), false, `session ${bad}`)
  // "Not shown yet" however it is spelled, and a stamp later than now (from an earlier, longer session), count from the start.
  for (const never of [-1e9, 50 * MIN, ...BROKEN]) {
    assert.deepEqual([breakDue(30 * MIN - 1, never, 30), breakDue(30 * MIN, never, 30)], [false, true], `stamp ${never}`)
  }
  // A stamp this session could have made is believed, whoever made it: the caller sets it back to 0 at a session's start.
  assert.equal(breakDue(45 * MIN, 30 * MIN, 30), false)
})

// ---------------------------------------------------------------------------------------------------------------------
// Purity

test('xrComfort.ts imports nothing, names no browser global and no clock of its own, and touches a store in two places only, under its own key', () => {
  const text = readFileSync(new URL('./xrComfort.ts', import.meta.url), 'utf8')
  // The code without its comments (the comments may name what the code must not use).
  const code = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
  assert.ok(code.includes('export class XrFade'), 'the code was read')
  assert.doesNotMatch(code, /^\s*import\b|\b(?:require|import)\s*\(|\bfrom\s+['"]/m)
  assert.doesNotMatch(code, /\b(?:localStorage|sessionStorage|indexedDB|caches|cookie|document|window|navigator|globalThis|self|fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|postMessage|performance|Date|setTimeout|setInterval|requestAnimationFrame|console|process|crypto|random)\b/)
  // The legal memo's privacy rule for headset files: one read, one write, one key, and what is written is the parsed record.
  assert.equal(code.match(/\bgetItem\(/g)?.length, 2, 'the parameter\'s type and the one call')
  assert.equal(code.match(/\bsetItem\(/g)?.length, 2, 'the parameter\'s type and the one call')
  assert.ok(code.includes('store.getItem(XR_COMFORT_KEY)') && code.includes('store.setItem(XR_COMFORT_KEY, JSON.stringify(parseComfort(c)))'))
})
