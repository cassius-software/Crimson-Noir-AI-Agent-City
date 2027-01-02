// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It proves the headset's pulses (xrHaptics.ts) against fake input sources: that a pulse
 * goes to the older actuator where a browser has one and to the newer one where it has only that; that strength and
 * length are bounded; that no actuator, however badly it behaves (it throws, it rejects, it hands back nonsense, it
 * is not there), and no broken source or list can throw into the session's frame or leave a rejection unheard; that
 * the wearer's level is kept ('off' sends nothing, 'alerts' only the alert kinds, 'full' all); that the same kind is
 * not sent twice to one source within the gap, whichever way the clock moves; that the hand asked for gets it, and a
 * wearer with one controller still gets it; that the
 * steady hum is rate limited and gives way to an alert; that sources that come and go are not kept alive; and that
 * the table stays under its ceiling.
 * No headset here: the sources are fakes named by the actuator they carry, never by maker. UNCONFIRMED on real
 * hardware: nothing in this file shows that a motor turns, or how any of these numbers feels.
 * What breaks if it is removed? A browser whose actuator rejects could stop the frame loop of a person wearing a
 * headset; a setting of 'off' could still buzz; the hum could flood a controller every frame.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { setFlagsFromString } from 'node:v8'
import { runInNewContext } from 'node:vm'
import {
  pulse, XR_HUM, XR_PULSE_CEILING, XR_PULSE_GAP_MS, XR_PULSE_MAX_MS, XR_PULSES, XrHaptics, type XrPulseKind, type XrVibration,
} from './xrHaptics.ts'
import type { XrGamepadLike, XrInputSourceLike } from './web-hardware.d.ts'

/** What a fake actuator was asked for: by which of the two shapes, how strong, how long (and the weak magnitude of an effect). */
interface Sent { via: 'pulse' | 'effect'; strength: number; ms: number; weak?: number }
interface Fake { readonly source: XrInputSourceLike; readonly sent: Sent[] }

const PAD = { mapping: 'xr-standard', axes: [0, 0, 0, 0], buttons: [] }
/** A tracked controller of `hand` whose gamepad is whatever the test says (hostile shapes included, hence unknown). */
const sourceOf = (hand: string, gamepad: unknown): XrInputSourceLike => ({ handedness: hand, targetRayMode: 'tracked-pointer', profiles: [], gamepad: gamepad as XrGamepadLike | null })

const olderActuator = (sent: Sent[]) => ({ pulse: (strength: number, ms: number) => { sent.push({ via: 'pulse', strength, ms }); return Promise.resolve(true) } })
const newerActuator = (sent: Sent[]) => ({
  playEffect: (type: string, p: { duration?: number; strongMagnitude?: number; weakMagnitude?: number }) => {
    assert.equal(type, 'dual-rumble')
    sent.push({ via: 'effect', strength: p.strongMagnitude ?? NaN, ms: p.duration ?? NaN, weak: p.weakMagnitude })
    return Promise.resolve('complete')
  },
})
/** A controller with the Gamepad Extensions' actuator only. */
function older(hand = 'right'): Fake {
  const sent: Sent[] = []
  return { sent, source: sourceOf(hand, { ...PAD, hapticActuators: [olderActuator(sent)] }) }
}
/** A controller with the Gamepad specification's actuator only. */
function newer(hand = 'right'): Fake {
  const sent: Sent[] = []
  return { sent, source: sourceOf(hand, { ...PAD, vibrationActuator: newerActuator(sent) }) }
}
/** A controller with both, as one emulator models it. */
function both(hand = 'right'): Fake {
  const sent: Sent[] = []
  return { sent, source: sourceOf(hand, { ...PAD, hapticActuators: [olderActuator(sent)], vibrationActuator: newerActuator(sent) }) }
}
/** A tracked hand: a gamepad for its pinch, nothing that vibrates. */
const handOf = (hand: string): XrInputSourceLike => ({ handedness: hand, targetRayMode: 'tracked-pointer', profiles: [], hand: {}, gamepad: { mapping: '', axes: [], buttons: [] } })

const KINDS = Object.keys(XR_PULSES) as XrPulseKind[]
const ALERTS: readonly XrPulseKind[] = ['contact', 'notice', 'refused']

/** Rejections nobody handled, heard here as well as by the test runner (which fails the test that was running). */
const unheard: unknown[] = []
process.on('unhandledRejection', (reason) => { unheard.push(reason) })
/** One full turn of the event loop: by then a rejection with no handler has been reported. */
const turn = (): Promise<void> => new Promise((done) => { setImmediate(done) })

test('a pulse goes to the older actuator where there is one, and to that one only', () => {
  const c = both()
  assert.equal(pulse(c.source, 0.5, 30), true)
  assert.deepEqual(c.sent, [{ via: 'pulse', strength: 0.5, ms: 30 }])
  const o = older()
  assert.equal(pulse(o.source, 0.25, 12), true)
  assert.deepEqual(o.sent, [{ via: 'pulse', strength: 0.25, ms: 12 }])
})

test('where only the newer actuator can take it, the pulse is one dual-rumble effect, both magnitudes at the strength', () => {
  const n = newer()
  assert.equal(pulse(n.source, 0.5, 30), true)
  assert.deepEqual(n.sent, [{ via: 'effect', strength: 0.5, ms: 30, weak: 0.5 }])
  // An older list that holds nothing usable is no actuator: the newer one is still found behind it.
  for (const [what, list] of [['an empty list', []], ['an entry with no pulse', [{}]], ['a pulse that is not a function', [{ pulse: 5 }]], ['a null entry', [null]], ['null', null], ['an object that is no list', {}], ['a string', 'x']] as const) {
    const sent: Sent[] = []
    const s = sourceOf('left', { ...PAD, hapticActuators: list, vibrationActuator: newerActuator(sent) })
    assert.equal(pulse(s, 0.4, 20), true, what)
    assert.deepEqual(sent, [{ via: 'effect', strength: 0.4, ms: 20, weak: 0.4 }], what)
  }
})

test('false, and nothing sent, where there is nothing to drive', () => {
  assert.equal(pulse(undefined, 0.5, 30), false)
  assert.equal(pulse(null, 0.5, 30), false)
  assert.equal(pulse({ handedness: 'left', targetRayMode: 'gaze', profiles: [] }, 0.5, 30), false, 'no gamepad')
  assert.equal(pulse(handOf('left'), 0.5, 30), false, 'a tracked hand')
  for (const [what, pad] of [
    ['a null gamepad', null], ['a gamepad that is a number', 7], ['neither shape', { ...PAD }], ['an empty older list', { ...PAD, hapticActuators: [] }],
    ['a null newer actuator', { ...PAD, vibrationActuator: null }], ['a newer actuator with no playEffect', { ...PAD, vibrationActuator: {} }],
    ['a playEffect that is not a function', { ...PAD, vibrationActuator: { playEffect: 'yes' } }], ['both shapes empty', { ...PAD, hapticActuators: [{}], vibrationActuator: {} }],
  ] as const) assert.equal(pulse(sourceOf('right', pad), 0.5, 30), false, what)
})

test('strength is clamped to 0..1 and the length to the bound; a pulse of no strength or no length is not sent', () => {
  assert.equal(XR_PULSE_MAX_MS, 200, 'the stated bound')
  for (const make of [older, newer]) {
    const c = make()
    assert.equal(pulse(c.source, 7, 30), true)
    assert.equal(pulse(c.source, 0.3, 5000), true)
    assert.equal(pulse(c.source, 1, Infinity), true)
    assert.deepEqual(c.sent.map((s) => [s.strength, s.ms]), [[1, 30], [0.3, XR_PULSE_MAX_MS], [1, XR_PULSE_MAX_MS]])
    c.sent.length = 0
    for (const [strength, ms] of [[0, 30], [-1, 30], [NaN, 30], [-Infinity, 30], [0.5, 0], [0.5, -5], [0.5, NaN], [0.5, -Infinity]]) {
      assert.equal(pulse(c.source, strength, ms), false, `${strength} for ${ms} ms`)
    }
    assert.deepEqual(c.sent, [])
  }
})

/** Every way an actuator was thought able to misbehave: [what, the gamepad, whether a call counts as made]. */
function hostile(): [string, unknown, boolean][] {
  const boom = (): never => { throw new Error('the actuator threw') }
  const rejects = (): Promise<never> => Promise.reject(new Error('the actuator rejected'))
  /** A thenable with no `catch`, rejecting through the callback it was handed. */
  const bareThenable = () => ({ then: (_ok: unknown, no: (e: Error) => void) => { no(new Error('a bare thenable rejected')) } })
  const throwingThen = () => ({ then: boom })
  /** A real promise, rejected, with a `then` of its own hung on it: only the language's own `then` still hears it. */
  const hung = (then: unknown) => () => Object.assign(rejects(), { then })
  /** A rejected promise that is no instance of this realm's Promise (one made in a frame, or by another world of the browser). */
  const foreign = (): unknown => runInNewContext('Promise.reject(new Error("another realm rejected"))')
  const mute = new Proxy({}, { get: boom, has: boom })
  return [
    ['pulse throws', { ...PAD, hapticActuators: [{ pulse: boom }] }, false],
    ['pulse rejects', { ...PAD, hapticActuators: [{ pulse: rejects }] }, true],
    ['pulse rejects later', { ...PAD, hapticActuators: [{ pulse: () => new Promise((_ok, no) => { setImmediate(() => no(new Error('late'))) }) }] }, true],
    ['pulse hands back nothing', { ...PAD, hapticActuators: [{ pulse: () => undefined }] }, true],
    ['pulse hands back null', { ...PAD, hapticActuators: [{ pulse: () => null }] }, true],
    ['pulse hands back a number', { ...PAD, hapticActuators: [{ pulse: () => 1 }] }, true],
    ['pulse hands back a thenable with no catch', { ...PAD, hapticActuators: [{ pulse: bareThenable }] }, true],
    ['pulse hands back a thenable whose then throws', { ...PAD, hapticActuators: [{ pulse: throwingThen }] }, true],
    ['pulse hands back a frozen promise that rejects', { ...PAD, hapticActuators: [{ pulse: () => Object.freeze(rejects()) }] }, true],
    ['pulse rejects through a promise whose own then throws', { ...PAD, hapticActuators: [{ pulse: hung(boom) }] }, true],
    ['pulse rejects through a promise whose own then does nothing', { ...PAD, hapticActuators: [{ pulse: hung(() => {}) }] }, true],
    ['pulse rejects through a promise whose own then is no function', { ...PAD, hapticActuators: [{ pulse: hung(5) }] }, true],
    ['pulse rejects through a promise of another realm', { ...PAD, hapticActuators: [{ pulse: foreign }] }, true],
    ['pulse hands back an object that throws on every read', { ...PAD, hapticActuators: [{ pulse: () => mute }] }, true],
    ['the older list throws on being read', { ...PAD, get hapticActuators(): never { return boom() } }, false],
    ['the first older actuator throws on being read', { ...PAD, hapticActuators: { get 0(): never { return boom() } } }, false],
    ['the pulse member throws on being read', { ...PAD, hapticActuators: [{ get pulse(): never { return boom() } }] }, false],
    ['playEffect throws', { ...PAD, vibrationActuator: { playEffect: boom } }, false],
    ['playEffect rejects', { ...PAD, vibrationActuator: { playEffect: rejects } }, true],
    ['playEffect hands back nothing', { ...PAD, vibrationActuator: { playEffect: () => undefined } }, true],
    ['playEffect hands back a thenable with no catch', { ...PAD, vibrationActuator: { playEffect: bareThenable } }, true],
    ['the newer actuator throws on being read', { ...PAD, get vibrationActuator(): never { return boom() } }, false],
    ['pulse throws and playEffect rejects', { ...PAD, hapticActuators: [{ pulse: boom }], vibrationActuator: { playEffect: rejects } }, true],
    ['both throw', { ...PAD, hapticActuators: [{ pulse: boom }], vibrationActuator: { playEffect: boom } }, false],
    ['a frozen gamepad with a frozen older actuator that rejects', Object.freeze({ ...PAD, hapticActuators: Object.freeze([Object.freeze({ pulse: rejects })]) }), true],
    ['a frozen gamepad with a frozen newer actuator that rejects', Object.freeze({ ...PAD, vibrationActuator: Object.freeze({ playEffect: rejects }) }), true],
    ['a gamepad that throws on every read', mute, false],
  ]
}

test('no actuator can throw into the frame or leave a rejection unheard, by any road in', async () => {
  const before = unheard.length
  let t = 0
  const h = new XrHaptics(() => t)
  for (const [what, pad, made] of hostile()) {
    const s = sourceOf('left', pad)
    let answer: boolean | undefined
    assert.doesNotThrow(() => { answer = pulse(s, 0.5, 30) }, what)
    assert.equal(answer, made, `${what}: whether a call was made`)
    t += 1000
    assert.doesNotThrow(() => { assert.equal(h.fire('contact', [s]), made ? 1 : 0, what) }, what)
    t += 1000
    assert.doesNotThrow(() => { assert.equal(h.fire('door', [s], 'right'), made ? 1 : 0, what) }, `${what}, passed on from the other hand`)
    t += 1000
    assert.doesNotThrow(() => { assert.equal(h.fireOn('refused', s), made, what) }, what)
    t += 1000
    assert.doesNotThrow(() => { assert.equal(h.hum([s], 0.2), made ? 1 : 0, what) }, what)
  }
  // A source that throws when its gamepad is read (a browser object after its session has gone).
  const gone = { handedness: 'left', targetRayMode: 'tracked-pointer', profiles: [], get gamepad(): never { throw new Error('gone') } } as XrInputSourceLike
  assert.doesNotThrow(() => { assert.equal(pulse(gone, 0.5, 30), false) })
  assert.doesNotThrow(() => { assert.equal(h.fire('contact', [gone]), 0) })
  // Its hand may throw as well as its gamepad: it is passed over, and the good controller beside it still gets the pulse.
  t += 1000
  const nameless = { targetRayMode: 'tracked-pointer', profiles: [], get handedness(): never { throw new Error('gone') }, get gamepad(): never { throw new Error('gone') } } as XrInputSourceLike
  const good = older('left')
  for (const hand of ['left', 'right', 'any'] as const) {
    t += 1000
    assert.doesNotThrow(() => { assert.equal(h.fire('contact', [nameless, good.source], hand), 1, hand) }, `a source whose hand throws, ${hand} asked`)
  }
  assert.equal(good.sent.length, 3)
  // So may the list, on its length or on one of its places.
  t += 1000
  const endless = { get length(): never { throw new Error('gone') } } as ArrayLike<XrInputSourceLike>
  const broken = { length: 2, get 0(): never { throw new Error('gone') }, 1: good.source } as ArrayLike<XrInputSourceLike>
  for (const hand of ['left', 'right', 'any'] as const) assert.doesNotThrow(() => { assert.equal(h.fire('contact', endless, hand), 0) }, hand)
  assert.doesNotThrow(() => { assert.equal(h.hum(endless, 0.2), 0) })
  assert.doesNotThrow(() => { assert.equal(h.hum(broken, 0.2), 1) })
  assert.doesNotThrow(() => { assert.equal(h.fire('contact', broken, 'left'), 1) })
  // A frozen source is remembered without a mark being made on it: its gap holds.
  t += 1000
  const ice = Object.freeze(older('left').source)
  assert.equal(h.fire('door', [ice]), 1)
  assert.equal(h.fire('door', [ice]), 0)
  // What is in the list need not be a source at all.
  const junk = [null, undefined, 7, 'left', () => {}] as unknown as XrInputSourceLike[]
  assert.doesNotThrow(() => { assert.equal(h.fire('contact', junk), 0) })
  assert.doesNotThrow(() => { assert.equal(h.fire('contact', junk, 'left'), 0) })
  assert.doesNotThrow(() => { assert.equal(h.hum(junk, 0.2), 0) })
  for (const s of junk) assert.doesNotThrow(() => { assert.equal(h.fireOn('contact', s), false) })
  await turn()
  await turn()
  await turn()
  assert.deepEqual(unheard.slice(before), [], 'every rejection was heard')
})

test('an actuator that throws on the older shape is tried on the newer one', () => {
  const sent: Sent[] = []
  const s = sourceOf('right', { ...PAD, hapticActuators: [{ pulse: () => { throw new Error('not supported') } }], vibrationActuator: newerActuator(sent) })
  assert.equal(pulse(s, 0.6, 60), true)
  assert.deepEqual(sent, [{ via: 'effect', strength: 0.6, ms: 60, weak: 0.6 }])
})

test('the table: every kind has a pulse under the ceiling, the alerts are the three named, and no alert is the fainter', () => {
  assert.deepEqual([...KINDS].sort(), ['contact', 'door', 'move', 'notice', 'pick', 'ping', 'refused', 'snap'])
  // The ceiling itself may come down after a device has been tried, never go up without one: nothing above 0.8, nothing past 120 ms.
  assert.ok(XR_PULSE_CEILING.strength <= 0.8 && XR_PULSE_CEILING.ms <= 120)
  assert.ok(XR_PULSE_MAX_MS >= XR_PULSE_CEILING.ms, 'the bound cuts no pulse of the table short')
  for (const k of KINDS) {
    const p = XR_PULSES[k]
    assert.ok(p.strength > 0 && p.strength <= XR_PULSE_CEILING.strength, `${k}: strength ${p.strength}`)
    assert.ok(p.ms > 0 && p.ms <= XR_PULSE_CEILING.ms, `${k}: ${p.ms} ms`)
    assert.ok(Object.isFrozen(p), `${k} cannot be changed at run time`)
  }
  assert.ok(Object.isFrozen(XR_PULSES) && Object.isFrozen(XR_PULSE_CEILING) && Object.isFrozen(XR_HUM))
  assert.deepEqual(KINDS.filter((k) => XR_PULSES[k].alert).sort(), [...ALERTS].sort())
  const faintestAlert = Math.min(...ALERTS.map((k) => XR_PULSES[k].strength))
  for (const k of KINDS) if (!XR_PULSES[k].alert) assert.ok(XR_PULSES[k].strength <= faintestAlert, `${k} is no stronger than an alert`)
  for (const k of KINDS) assert.ok(XR_PULSES[k].strength <= XR_PULSES.contact.strength, `a contact is the strongest (${k})`)
  // What repeats or merely ticks is the faintest.
  for (const k of KINDS) if (k !== 'move' && k !== 'snap') assert.ok(XR_PULSES[k].strength > XR_PULSES.snap.strength && XR_PULSES[k].strength > XR_PULSES.move.strength, k)
  // The hum stays under every alert, is no longer than the table allows, and its pulses never overlap (see XR_HUM).
  assert.ok(XR_HUM.max > 0 && XR_HUM.max < faintestAlert)
  assert.ok(XR_HUM.ms > 0 && XR_HUM.ms <= XR_PULSE_CEILING.ms && XR_HUM.ms <= XR_HUM.gapMs)
})

test('the level: full sends every kind as the table says, alerts only the alert kinds, off nothing', () => {
  let t = 0
  const h = new XrHaptics(() => t)
  assert.equal(h.level, 'full', 'full until a setting says otherwise')
  for (const make of [older, newer]) {
    for (const k of KINDS) {
      const c = make()
      h.level = 'full'
      assert.equal(h.fire(k, [c.source]), 1, k)
      assert.deepEqual(c.sent.map((s) => [s.strength, s.ms]), [[XR_PULSES[k].strength, XR_PULSES[k].ms]], k)
      t += 1000
      c.sent.length = 0
      h.level = 'alerts'
      const alert = ALERTS.includes(k)
      assert.equal(h.fire(k, [c.source]), alert ? 1 : 0, `${k} at alerts`)
      assert.equal(h.fireOn(k, c.source), false, `${k}: sent a moment ago or not let through`)
      assert.equal(c.sent.length, alert ? 1 : 0, `${k} at alerts`)
      t += 1000
      c.sent.length = 0
      h.level = 'off'
      assert.equal(h.fire(k, [c.source]), 0, `${k} at off`)
      assert.equal(h.fireOn(k, c.source), false, `${k} at off`)
      assert.equal(h.hum([c.source], 0.2), 0, 'no hum at off')
      // A level that is none of the three (a stored value read wrongly) is silence, not everything.
      h.level = 'loud' as XrVibration
      assert.equal(h.fire(k, [c.source]), 0, `${k} at an unknown level`)
      assert.equal(h.hum([c.source], 0.2), 0)
      assert.deepEqual(c.sent, [], `${k}: nothing reached the actuator`)
      t += 1000
    }
  }
  // A kind that is not in the table (a caller that is not type-checked) sends nothing and does not throw.
  h.level = 'full'
  const c = older()
  for (const word of ['', 'thump', 'constructor', 'toString', '__proto__']) {
    assert.equal(h.fire(word as XrPulseKind, [c.source]), 0, word)
    assert.equal(h.fireOn(word as XrPulseKind, c.source), false, word)
  }
  assert.deepEqual(c.sent, [])
})

test('the same kind is not sent twice to one source inside the gap; another kind, another source and a later moment are', () => {
  assert.equal(XR_PULSE_GAP_MS, 40)
  let t = 5000
  const h = new XrHaptics(() => t)
  const a = older('left'), b = older('right')
  assert.equal(h.fire('door', [a.source]), 1)
  t += XR_PULSE_GAP_MS - 1
  assert.equal(h.fire('door', [a.source]), 0, 'held back: it would be felt as one longer pulse')
  assert.equal(h.fireOn('door', a.source), false, 'by the other road too')
  assert.equal(h.fire('ping', [a.source]), 1, 'another kind is not held back')
  assert.equal(h.fire('door', [b.source]), 1, 'nor is another source')
  assert.equal(h.fire('door', [a.source, b.source]), 0, 'both inside their gap now')
  t += 1
  assert.equal(h.fire('door', [a.source]), 1, 'at the gap it goes again')
  assert.equal(h.fire('door', [b.source]), 0, 'the other source has its own time')
  assert.deepEqual(a.sent.map((s) => s.ms), [XR_PULSES.door.ms, XR_PULSES.ping.ms, XR_PULSES.door.ms])
  // A clock that jumps back (a page restored, a different time base) must not still a hand for good.
  t = 10
  assert.equal(h.fire('door', [a.source]), 1)
  // A second instance keeps its own times.
  assert.equal(new XrHaptics(() => t).fire('door', [a.source]), 1)
})

test('the gaps hold whichever way the clock moves, and a step back never costs more than twice the gap', () => {
  /** The true time (ms) of each pulse one controller got in a second of 10 ms frames, the module reading `clock(true time)`. */
  const run = (clock: (real: number) => number, act: (h: XrHaptics, s: XrInputSourceLike) => void): number[] => {
    let real = 0
    const at: number[] = []
    const s = sourceOf('left', { ...PAD, hapticActuators: [{ pulse: () => { at.push(real) } }] })
    const h = new XrHaptics(() => clock(real))
    for (; real < 1000; real += 10) act(h, s)
    return at
  }
  const roads: [string, number, (h: XrHaptics, s: XrInputSourceLike) => void][] = [
    ['a kind', XR_PULSE_GAP_MS, (h, s) => { h.fire('door', [s]) }], ['a kind on one source', XR_PULSE_GAP_MS, (h, s) => { h.fireOn('door', s) }], ['the hum', XR_HUM.gapMs, (h, s) => { h.hum([s], 0.2) }],
  ]
  for (const [what, gap, act] of roads) {
    for (const [how, clock] of [
      ['runs true', (r: number) => r], ['runs backwards', (r: number) => 1e6 - r], ['slips back a little every other frame', (r: number) => r - (r % 20 === 0 ? 0 : 12)],
    ] as const) {
      const at = run(clock, act)
      assert.ok(at.length > 5, `${what}, a clock that ${how}: ${at.length} pulses in a second`)
      for (let i = 1; i < at.length; i++) assert.ok(at[i] - at[i - 1] >= gap, `${what}, a clock that ${how}: ${at[i] - at[i - 1]} ms apart`)
    }
    // One step back of any size just after a pulse: asked again from the next frame (10 ms) on, it waits two gaps at most.
    for (const back of [1, gap - 1, gap, gap + 1, 5000]) {
      const at = run((r) => (r < 10 ? 1e6 : 1e6 - back) + r, act)
      assert.ok(at[1] - 10 <= 2 * gap, `${what}, stepped back ${back} ms: held back for ${at[1] - 10} ms`)
    }
  }
})

test('the hand asked for takes the pulse; a hand with nothing to drive passes it to whatever can', () => {
  let t = 0
  const h = new XrHaptics(() => t)
  const next = (): void => { t += 1000 }
  const l = older('left'), r = newer('right')
  const pair = [l.source, r.source]
  assert.equal(h.fire('door', pair, 'left'), 1)
  assert.deepEqual([l.sent.length, r.sent.length], [1, 0])
  next()
  assert.equal(h.fire('door', pair, 'right'), 1)
  assert.deepEqual([l.sent.length, r.sent.length], [1, 1])
  next()
  assert.equal(h.fire('door', pair, 'any'), 2)
  assert.equal(h.fire('ping', pair), 2, 'any hand when none is named')
  assert.deepEqual([l.sent.length, r.sent.length], [3, 3])
  // Held back by the gap is not "nothing to drive": the left hand's second door is dropped, not moved to the right.
  next()
  assert.equal(h.fire('door', pair, 'left'), 1)
  t += 10
  assert.equal(h.fire('door', pair, 'left'), 0)
  assert.deepEqual([l.sent.length, r.sent.length], [4, 3])
  // One controller for both duties, whatever hand it says: every pulse lands on it.
  for (const hand of ['left', 'right', 'none']) {
    next()
    const alone = older(hand)
    assert.equal(h.fire('door', [alone.source], 'left'), 1, `a ${hand} controller alone, asked as the left`)
    next()
    assert.equal(h.fire('snap', [alone.source], 'right'), 1, `a ${hand} controller alone, asked as the right`)
    assert.equal(alone.sent.length, 2)
  }
  // A tracked hand on the side that asked, a controller in the other: the controller carries it.
  next()
  const held = older('right')
  assert.equal(h.fire('refused', [handOf('left'), held.source], 'left'), 1)
  assert.equal(held.sent.length, 1)
  // Two hands and no controller: nothing is felt, and the count says so (a sound or a word must carry it).
  assert.equal(h.fire('refused', [handOf('left'), handOf('right')], 'left'), 0)
  assert.equal(h.fire('refused', [handOf('left'), handOf('right')]), 0)
  // No session, an empty list, a list with holes.
  assert.equal(h.fire('refused', null), 0)
  assert.equal(h.fire('refused', undefined, 'left'), 0)
  assert.equal(h.fire('refused', []), 0)
  assert.equal(h.fireOn('refused', null), false)
  assert.equal(h.fireOn('refused', undefined), false)
  next()
  const holed = older('left')
  assert.equal(h.fire('refused', [undefined, holed.source, null] as unknown as XrInputSourceLike[], 'left'), 1)
  // The live list a session keeps is array-like, not an array.
  next()
  const live = { length: 2, 0: l.source, 1: r.source } as ArrayLike<XrInputSourceLike>
  assert.equal(h.fire('notice', live), 2)
  // One source, the one that pressed.
  next()
  assert.equal(h.fireOn('pick', r.source), true)
  assert.deepEqual(r.sent.at(-1), { via: 'effect', strength: XR_PULSES.pick.strength, ms: XR_PULSES.pick.ms, weak: XR_PULSES.pick.strength })
  assert.equal(h.fireOn('pick', handOf('right')), false)
})

test('the hum: one pulse per gap per source at full only, capped, and it gives way to a pulse of a kind', () => {
  let t = 1000
  const h = new XrHaptics(() => t)
  const l = older('left'), r = newer('right')
  const wheel = [l.source, r.source]
  // Called every frame while the limiter holds: one pulse per gap on each hand.
  let sent = 0
  for (let frame = 0; frame < 30; frame++, t += 10) sent += h.hum(wheel, 0.2)
  assert.equal(sent, 6, 'three gaps of 100 ms in 300 ms, two hands')
  assert.deepEqual(l.sent, [0, 1, 2].map(() => ({ via: 'pulse', strength: 0.2, ms: XR_HUM.ms })))
  assert.deepEqual(r.sent.map((s) => [s.via, s.strength, s.ms, s.weak]), [0, 1, 2].map(() => ['effect', 0.2, XR_HUM.ms, 0.2]))
  // Never stronger than its cap, whatever is asked.
  t += 1000
  l.sent.length = 0
  r.sent.length = 0
  assert.equal(h.hum(wheel, 0.9), 2)
  assert.equal(l.sent[0].strength, XR_HUM.max)
  // No strength, no pulse: the hum ends by not being asked for.
  t += 1000
  for (const none of [0, -0.2, NaN]) assert.equal(h.hum(wheel, none), 0, String(none))
  assert.equal(h.hum(null, 0.2), 0)
  assert.equal(h.hum([], 0.2), 0)
  assert.equal(h.hum([handOf('left')], 0.2), 0, 'a tracked hand has nothing to hum')
  // Only at full: at 'alerts' a steady feel is not an alert.
  h.level = 'alerts'
  assert.equal(h.hum(wheel, 0.2), 0)
  h.level = 'full'
  // An alert on one hand: the hum leaves that hand alone until the alert has played, and carries on in the other.
  t += 1000
  l.sent.length = 0
  r.sent.length = 0
  assert.equal(h.fire('contact', wheel, 'left'), 1)
  t += 10
  assert.equal(h.hum(wheel, 0.2), 1)
  assert.deepEqual([l.sent.length, r.sent.length], [1, 1], 'the left still plays its contact, the right hums')
  t += XR_PULSES.contact.ms - 11
  assert.equal(h.hum(wheel, 0.2), 0, 'one ms before the contact ends')
  t += 1
  assert.equal(h.hum(wheel, 0.2), 1, 'the contact has ended: the left hums again (the right is inside its own gap)')
  assert.deepEqual(l.sent.map((s) => s.strength), [XR_PULSES.contact.strength, 0.2])
  // The hum never holds back a pulse of a kind.
  t += 1
  assert.equal(h.fire('refused', wheel), 2)
  // A clock that steps back must not still the hum behind an alert that "ends" far in the future.
  t += 1000
  assert.equal(h.fire('contact', wheel), 2)
  t = 0
  assert.equal(h.hum(wheel, 0.2), 2)
})

// A collector on demand, whether or not this process was started with --expose-gc (as 10_Network/churn.node.test.ts does).
setFlagsFromString('--expose_gc')
const gc = runInNewContext('gc') as unknown

test('sources that come and go are not kept alive: what is remembered of one goes with it', async (ctx) => {
  if (typeof gc !== 'function') { ctx.skip('no collector on demand in this runtime'); return }
  let t = 0
  const h = new XrHaptics(() => t)
  const kept = older('left')
  const gone: WeakRef<object>[] = []
  // A long session's worth of controllers, each a new object, each pulsed and hummed and then dropped.
  const churn = (): void => {
    for (let i = 0; i < 500; i++) {
      const c = i % 2 ? older('left') : newer('right')
      assert.equal(h.fire('door', [c.source]), 1)
      t += 500
      assert.equal(h.hum([c.source], 0.2), 1)
      gone.push(new WeakRef(c.source))
    }
  }
  churn()
  assert.equal(h.fire('door', [kept.source]), 1)
  let alive = gone.length
  for (let round = 0; round < 20 && alive > 0; round++) {
    await turn()
    ;(gc as () => void)()
    alive = 0
    for (const ref of gone) if (ref.deref() !== undefined) alive++
  }
  assert.equal(alive, 0, `${alive} of ${gone.length} dropped sources were still held`)
  // The one still in use is still remembered: its gap stands.
  assert.equal(h.fire('door', [kept.source]), 0)
})

test('the module is the hardware layer\'s and pure: one type import, no browser global, no store, no network, no clock of its own', () => {
  const text = readFileSync(new URL('./xrHaptics.ts', import.meta.url), 'utf8')
  /** The code without its comments (a line comment starts at // not preceded by a colon). */
  const code = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
  const imports = [...code.matchAll(/^\s*import\b[^\n]*$/gm)].map((m) => m[0].trim())
  assert.deepEqual(imports, ["import type { XrGamepadLike, XrInputSourceLike } from './web-hardware.d.ts'"], 'nothing from 07_Execute_Actions, nothing at run time')
  assert.doesNotMatch(code, /\bimport\s*\(|\brequire\s*\(/, 'no import made while running')
  // No pose is read here at all, and nothing could store or send one (no head pose, hand pose or height may ever be).
  assert.doesNotMatch(code, /\b(?:navigator|window|document|globalThis|self|location|localStorage|sessionStorage|indexedDB|caches|fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|postMessage)\b/)
  assert.doesNotMatch(code, /\b(?:performance|Date|setTimeout|setInterval|requestAnimationFrame)\b/, 'the clock is handed in')
  assert.doesNotMatch(code, /\b(?:getPose|getViewerPose|transform|orientation|gripSpace|targetRaySpace)\b/, 'no pose')
})
