// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It proves the headset mapper (xrInput.ts) against fake sources of every input shape the
 * WebXR input profiles registry describes (MIT; its 46 profiles reduce to the anonymous shapes below, named here by what
 * they hold, never by maker): which sources are controllers and which are pointers, each controller pair and each
 * controller alone (of any hand) able to walk, turn, enter and leave a car, ping and drive; the sticks in the head's
 * frame on foot only; snap turns by flick, by touchpad click and by sector, at the wearer's own angle; the run latch and
 * when it goes; the step out of a car held or refused; a pad's right stick snapping inside a headset; the pinch's drag,
 * tap and hold (PinchDrag), the way the hand goes wherever in their room the wearer faces; the wearer's menu, asked for
 * and steered, and what was held as it closed doing nothing until it is let go; and the words for what to press, tried
 * against what pressing it does. No headset here: UNCONFIRMED on real hardware.
 * What breaks if it is removed? A regression could leave a headset's player unable to walk or enter a car, walk the
 * body where the headset does not look, or snap every frame.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createAnalog, LetGo, PAD_EDGE, STICK_REST } from './gamepad.ts'
import {
  isController, isPointerOnly, neckOf, PINCH, PinchDrag, pinchKindOf, roleOf, shapeOf, XR_AXIS, XR_BUTTON, XR_DEADZONE, XR_HOLD_OUT_MS,
  XR_MENU_EDGE, XR_MENU_HOLD_MS, XR_PAD_DEADZONE, XR_SECTOR, XR_TRIGGER_JOLT, XR_TRIGGER_LET_GO_MS, XR_TURN, XrMapper, type XrPoint,
} from './xrInput.ts'
import type { XrInputSourceLike } from './web-hardware.d.ts'

const close = (a: number, b: number, eps = 1e-9) => Math.abs(a - b) < eps

interface Btn { pressed: boolean; value: number; touched: boolean }
interface Fake extends XrInputSourceLike {
  readonly axes: number[]
  readonly buttons: Btn[]
}

/** A tracked controller with the xr-standard mapping, `buttons` long and `axes` long (live arrays the test edits). */
function ctl(handedness: 'left' | 'right' | 'none', buttons: number, axes: number): Fake {
  const a = Array.from({ length: axes }, () => 0)
  const b = Array.from({ length: buttons }, () => ({ pressed: false, value: 0, touched: false }))
  return { handedness, targetRayMode: 'tracked-pointer', profiles: [], gamepad: { mapping: 'xr-standard', axes: a, buttons: b }, gripSpace: {}, targetRaySpace: {}, axes: a, buttons: b }
}
const down = (c: Fake, i: number, on = true) => { const b = c.buttons[i]; b.pressed = on; b.value = on ? 1 : 0; b.touched = on || b.touched }
const touch = (c: Fake, x: number, y: number) => { c.axes[XR_AXIS.touchpadX] = x; c.axes[XR_AXIS.touchpadY] = y; c.buttons[XR_BUTTON.touchpad].touched = true }
const untouch = (c: Fake) => { c.axes[XR_AXIS.touchpadX] = 0; c.axes[XR_AXIS.touchpadY] = 0; c.buttons[XR_BUTTON.touchpad].touched = false }

/**
 * The registry's controller shapes, as (buttons, axes): trailing placeholders trimmed as the Gamepads Module says.
 * stick6..8: a thumbstick and two face buttons (6), with a bumper (7), with a thumbrest and a menu (8); stickPad: a
 * thumbstick and a touchpad, no face button; stickPadA: the same with one face button; stickOnly: a thumbstick and no
 * face button (button 2 a placeholder); wand: a touchpad and no thumbstick, trigger and squeeze; padSingle: a touchpad and
 * a trigger only; padMenu: a touchpad and a trigger with a menu button at 4.
 */
const SHAPES = {
  stick6: [6, 4], stick7: [7, 4], stick8: [8, 4], stickPad: [4, 4], stickPadA: [5, 4], stickOnly: [4, 4],
  wand: [3, 2], padSingle: [3, 2], padMenu: [5, 2],
} as const
type ShapeName = keyof typeof SHAPES

test('controllers are xr-standard tracked pointers with axes; hands, styluses, screens, gazes and pinches are pointers', () => {
  for (const [name, [b, a]] of Object.entries(SHAPES)) assert.equal(isController(ctl('left', b, a)), true, name)
  const pointer = (o: Partial<XrInputSourceLike> & { gamepad?: XrInputSourceLike['gamepad'] }): XrInputSourceLike => ({ handedness: 'none', targetRayMode: 'tracked-pointer', profiles: [], ...o })
  const pad = (mapping: string, buttons: number, axes: number) => ({ mapping, axes: Array.from({ length: axes }, () => 0), buttons: Array.from({ length: buttons }, () => ({ pressed: false, value: 0 })) })
  const pointers: [string, XrInputSourceLike][] = [
    ['a hand with only its pinch', pointer({ hand: {}, gamepad: pad('xr-standard', 1, 0), gripSpace: {} })],
    ['a hand with a pinch and a grasp at 4', pointer({ hand: {}, gamepad: pad('xr-standard', 5, 0), gripSpace: {} })],
    ['a hand with gestures up to 9', pointer({ hand: {}, gamepad: pad('xr-standard', 10, 0), gripSpace: {} })],
    ['a hand that only carries a pose', pointer({ hand: {}, gamepad: null, gripSpace: {} })],
    ['a controller with no axes (a trigger)', pointer({ gamepad: pad('xr-standard', 1, 0), gripSpace: {} })],
    ['a stylus (tip force at 5)', pointer({ gamepad: pad('xr-standard', 7, 0), gripSpace: {} })],
    ['a single button, no mapping', pointer({ gamepad: pad('', 1, 0), gripSpace: {} })],
    ['a touchpad with no mapping (its press at 2)', pointer({ gamepad: pad('', 3, 2), gripSpace: {} })],
    ['a touchpad with no mapping (its press at 0)', pointer({ gamepad: pad('', 1, 2), gripSpace: {} })],
    ['a phone screen', pointer({ targetRayMode: 'screen', gamepad: pad('', 3, 2) })],
    ['a gaze-and-pinch transient pointer', pointer({ targetRayMode: 'transient-pointer', gamepad: pad('', 1, 0), gripSpace: {} })],
    ['a gaze button', pointer({ targetRayMode: 'gaze', gamepad: null })],
  ]
  for (const [name, s] of pointers) assert.equal(isPointerOnly(s), true, name)
  assert.deepEqual(pointers.map(([, s]) => pinchKindOf(s)), ['grip', 'grip', 'grip', 'grip', 'grip', 'grip', 'grip', 'grip', 'grip', 'tap', 'grip', 'tap'])
  assert.equal(pinchKindOf(pointer({ targetRayMode: 'transient-pointer', gripSpace: null })), 'tap', 'a transient pointer drags by its grip only: its ray swings with the wrist')
  assert.equal(pinchKindOf(pointer({ gripSpace: null })), 'ray', 'a tracked pointer with no grip drags by its ray')
  assert.deepEqual([roleOf({ handedness: 'left' }), roleOf({ handedness: 'right' }), roleOf({ handedness: 'none' }), roleOf({ handedness: '' })], ['left', 'right', 'both', 'both'])
  assert.deepEqual(XR_BUTTON, { trigger: 0, squeeze: 1, touchpad: 2, thumbstick: 3, primary: 4, secondary: 5 })
  assert.deepEqual(XR_AXIS, { touchpadX: 0, touchpadY: 1, thumbX: 2, thumbY: 3 })
  assert.deepEqual(shapeOf(ctl('left', 6, 4)), { stick: true, padWalks: false, pad: true, faces: 2 })
  assert.deepEqual(shapeOf(ctl('left', 3, 2)), { stick: false, padWalks: true, pad: true, faces: 0 })
  assert.deepEqual(shapeOf(ctl('left', 5, 4)), { stick: true, padWalks: false, pad: true, faces: 1 })
})

/** A rig: a mapper on a clock, with a helper that presses one button for a frame and returns the edges. */
/** `step`: ms the clock moves on at every read (0, the default, holds it still between ticks). */
function rig(sources: Fake[], step = 0) {
  let t = 1000
  const m = new XrMapper(() => (t += step))
  m.sources = sources
  m.read() // first sight: what is held is learned, nothing pressed
  return {
    m,
    tick: (ms: number) => { t += ms },
    now: () => t,
    tap: (c: Fake, b: number) => { down(c, b); const e = m.read(); down(c, b, false); m.read(); return e },
  }
}

/** Every way a source of this shape could do something, tried one at a time: the buttons, then a held walking click. */
function probe(name: ShapeName, hands: ('left' | 'right' | 'none')[], ctx: { driving?: boolean; nearCar?: boolean; stopped?: boolean }) {
  const [b, a] = SHAPES[name]
  const cs = hands.map((h) => ctl(h, b, a))
  const r = rig(cs)
  Object.assign(r.m, { driving: false, nearCar: false, stopped: true, ...ctx })
  let edges = 0
  for (const c of cs) for (let i = 0; i < Math.min(6, b); i++) edges |= r.tap(c, i)
  // The walking hand's click held for a second (the step out of a stopped car).
  for (const c of cs) {
    const click = a >= 4 ? XR_BUTTON.thumbstick : XR_BUTTON.touchpad
    if (click >= b) continue
    down(c, click)
    edges |= r.m.read()
    r.tick(XR_HOLD_OUT_MS + 1)
    edges |= r.m.read()
    down(c, click, false)
    r.m.read()
  }
  return edges
}

/** Whether a frame with the walking surface pushed forward walks (or drives forward). */
function walks(name: ShapeName, hands: ('left' | 'right' | 'none')[], driving = false): boolean {
  const [b, a] = SHAPES[name]
  const cs = hands.map((h) => ctl(h, b, a))
  const r = rig(cs)
  r.m.driving = driving
  let best = 0
  for (const c of cs) {
    if (a >= 4) c.axes[XR_AXIS.thumbY] = -1
    else touch(c, 0, -1)
    r.m.read()
    best = Math.max(best, r.m.analog.moveY)
    if (a >= 4) c.axes[XR_AXIS.thumbY] = 0
    else untouch(c)
  }
  return best > 0.5
}

/** Whether some input turns the body on foot (a flick, or a touchpad's edge click). */
function turns(name: ShapeName, hands: ('left' | 'right' | 'none')[]): boolean {
  const [b, a] = SHAPES[name]
  const cs = hands.map((h) => ctl(h, b, a))
  const r = rig(cs)
  for (const c of cs) {
    if (a >= 4) { c.axes[XR_AXIS.thumbX] = 1; r.m.read(); if (r.m.turn !== 0) return true; c.axes[XR_AXIS.thumbX] = 0; r.m.read() }
    else { touch(c, 0.9, 0); down(c, XR_BUTTON.touchpad); r.m.read(); if (r.m.turn !== 0) return true; down(c, XR_BUTTON.touchpad, false); untouch(c); r.m.read() }
  }
  return false
}

test('every registry controller shape, as a pair and alone in either hand or none, can walk, turn, enter and leave a car, ping and drive', () => {
  const sets: ('left' | 'right' | 'none')[][] = [['left', 'right'], ['left'], ['right'], ['none'], ['left', 'left'], ['none', 'none']]
  for (const name of Object.keys(SHAPES) as ShapeName[]) {
    for (const hands of sets) {
      const what = `${name} as ${hands.join('+')}`
      assert.ok(walks(name, hands), `${what}: walks`)
      assert.ok(walks(name, hands, true), `${what}: drives forward`)
      assert.ok(turns(name, hands), `${what}: turns`)
      assert.ok(probe(name, hands, { nearCar: true }) & PAD_EDGE.interact, `${what}: enters a car`)
      assert.ok(probe(name, hands, {}) & PAD_EDGE.ping, `${what}: pings`)
      assert.ok(probe(name, hands, { driving: true, stopped: true }) & PAD_EDGE.interact, `${what}: leaves a stopped car`)
    }
  }
})

test('the walking hand walks and steers past the dead zone, in the head\'s frame on foot and the car\'s at the wheel', () => {
  const left = ctl('left', 6, 4), right = ctl('right', 6, 4)
  const { m } = rig([left, right])
  left.axes[XR_AXIS.thumbY] = -1
  m.read()
  assert.ok(close(m.analog.moveY, 1) && close(m.analog.moveX, 0) && close(m.analog.steer, 0), 'stick up is forward')
  assert.equal(m.active, true)
  assert.equal(m.used, true)
  left.axes[XR_AXIS.thumbY] = 0
  left.axes[XR_AXIS.thumbX] = 1
  m.read()
  assert.ok(close(m.analog.moveX, 1) && close(m.analog.steer, -1), 'stick right strafes right and steers (a pad\'s sign)')
  left.axes[XR_AXIS.thumbX] = XR_DEADZONE / 2
  m.read()
  assert.equal(m.analog.moveX, 0, 'inside the dead zone: still')
  // The head looks a quarter turn left of the body: forward on the stick is the head's forward.
  left.axes[XR_AXIS.thumbX] = 0
  left.axes[XR_AXIS.thumbY] = -1
  m.headOffset = Math.PI / 2
  m.read()
  assert.ok(close(m.analog.moveX, -1, 1e-9) && close(m.analog.moveY, 0, 1e-9), `turned: ${m.analog.moveX}, ${m.analog.moveY}`)
  m.driving = true
  m.read()
  assert.ok(close(m.analog.moveY, 1, 1e-9), 'at the wheel the stick is never turned by the head: back always brakes')
  m.driving = false
  m.headOffset = 0
})

test('the turning hand snap-turns once per flick, re-armed under the off threshold, and never at the wheel', () => {
  const left = ctl('left', 6, 4), right = ctl('right', 6, 4)
  const { m } = rig([left, right])
  right.axes[XR_AXIS.thumbX] = XR_TURN.on
  m.read()
  assert.ok(close(m.turn, XR_TURN.step), 'a flick to the right: one step')
  m.read()
  assert.equal(m.turn, 0, 'held past the threshold: no second step')
  right.axes[XR_AXIS.thumbX] = (XR_TURN.on + XR_TURN.off) / 2
  m.read()
  assert.equal(m.turn, 0, 'between the thresholds: not re-armed yet')
  right.axes[XR_AXIS.thumbX] = XR_TURN.off - 0.01
  m.read()
  right.axes[XR_AXIS.thumbX] = -1
  m.read()
  assert.ok(close(m.turn, -XR_TURN.step), 're-armed: a flick to the left steps the other way')
  assert.equal(m.analog.moveX, 0, 'the turning stick never walks')
  right.axes[XR_AXIS.thumbX] = 0
  m.read()
  m.driving = true
  right.axes[XR_AXIS.thumbX] = 1
  m.read()
  assert.equal(m.turn, 0, 'at the wheel the body faces the car\'s way: no snap')
})

test('a pair drives: right trigger throttles, squeeze brakes, the lower face button pings, the upper enters; left squeeze is the handbrake, left trigger pings, the left upper face button resets a car', () => {
  const left = ctl('left', 6, 4), right = ctl('right', 6, 4)
  const r = rig([left, right])
  const { m } = r
  right.buttons[XR_BUTTON.trigger].value = 0.6
  m.read()
  assert.ok(m.analog.throttle > 0.5 && m.analog.throttle < 0.7, `throttle from the trigger's value: ${m.analog.throttle}`)
  right.buttons[XR_BUTTON.trigger].value = 0
  down(right, XR_BUTTON.squeeze)
  m.read()
  assert.equal(m.analog.brake, 1)
  assert.equal(m.analog.handbrake, false, 'the right squeeze is the brake, not the handbrake')
  down(right, XR_BUTTON.squeeze, false)
  down(left, XR_BUTTON.squeeze)
  m.read()
  assert.equal(m.analog.handbrake, true)
  assert.equal(m.analog.brake, 0, 'the left squeeze never brakes')
  down(left, XR_BUTTON.squeeze, false)
  assert.equal(r.tap(right, XR_BUTTON.primary), PAD_EDGE.ping, 'the lower face button pings')
  assert.equal(r.tap(right, XR_BUTTON.secondary), PAD_EDGE.interact, 'the upper one enters or leaves')
  assert.equal(r.tap(left, XR_BUTTON.trigger), PAD_EDGE.ping, 'the left trigger pings')
  assert.equal(r.tap(left, XR_BUTTON.secondary), 0, 'the left upper face button on foot: nothing')
  m.driving = true
  assert.equal(r.tap(left, XR_BUTTON.secondary), PAD_EDGE.reset, 'at the wheel it rights the car')
  assert.equal(r.tap(right, XR_BUTTON.thumbstick), PAD_EDGE.mute, 'the right stick\'s click is the microphone\'s mute, as a pad\'s')
  assert.equal(r.tap(right, XR_BUTTON.trigger), 0, 'the trigger at the wheel is the throttle alone')
})

test('a controller alone, of any hand: forward and back walk, sideways snaps, never both; at the wheel it steers and drives', () => {
  for (const hand of ['left', 'right', 'none'] as const) {
    const c = ctl(hand, 6, 4)
    const r = rig([c])
    const { m } = r
    c.axes[XR_AXIS.thumbX] = 1
    m.read()
    assert.equal(m.analog.moveX, 0, `${hand}: sideways never strafes`)
    assert.ok(close(m.turn, XR_TURN.step), `${hand}: sideways snaps`)
    c.axes[XR_AXIS.thumbX] = 0
    m.read()
    c.axes[XR_AXIS.thumbY] = -1
    m.read()
    assert.ok(close(m.analog.moveY, 1) && m.turn === 0, `${hand}: up walks, no turn`)
    // A diagonal push: the sectors give it to one or the other, never both.
    const at = (deg: number) => { c.axes[XR_AXIS.thumbX] = Math.cos((deg * Math.PI) / 180); c.axes[XR_AXIS.thumbY] = -Math.sin((deg * Math.PI) / 180); m.read() }
    at(0); at(90) // re-arm
    c.axes[XR_AXIS.thumbX] = 0; c.axes[XR_AXIS.thumbY] = 0; m.read()
    at((XR_SECTOR.snap * 180) / Math.PI - 5)
    assert.ok(m.turn !== 0 && m.analog.moveY === 0, `${hand}: near sideways snaps only`)
    c.axes[XR_AXIS.thumbX] = 0; c.axes[XR_AXIS.thumbY] = 0; m.read()
    at(90 - (XR_SECTOR.walk * 180) / Math.PI + 5)
    assert.ok(m.turn === 0 && m.analog.moveY > 0, `${hand}: near forward walks only`)
    c.axes[XR_AXIS.thumbX] = 0; c.axes[XR_AXIS.thumbY] = 0; m.read()
    // At the wheel: x steers (and rides moveX, so a merge by the larger move keeps it), y drives, no snap.
    m.driving = true
    c.axes[XR_AXIS.thumbX] = -1
    m.read()
    assert.ok(close(m.analog.steer, 1) && m.turn === 0, `${hand}: steers left`)
    c.axes[XR_AXIS.thumbX] = 0
    c.axes[XR_AXIS.thumbY] = 1
    m.read()
    assert.ok(close(m.analog.moveY, -1), `${hand}: back brakes`)
    c.axes[XR_AXIS.thumbY] = 0
    // Its squeeze brakes (never the handbrake too), its stick's click is the handbrake at the wheel.
    down(c, XR_BUTTON.squeeze)
    m.read()
    assert.ok(m.analog.brake === 1 && !m.analog.handbrake, `${hand}: the squeeze is the brake alone`)
    down(c, XR_BUTTON.squeeze, false)
    down(c, XR_BUTTON.thumbstick)
    m.read()
    assert.equal(m.analog.handbrake, true, `${hand}: the stick's click is the handbrake at the wheel`)
    down(c, XR_BUTTON.thumbstick, false)
    m.read()
    // The trigger: throttle at the wheel with no edge; on foot what is at hand.
    assert.equal(r.tap(c, XR_BUTTON.trigger), 0, `${hand}: no edge from the throttle`)
    m.driving = false
    assert.equal(r.tap(c, XR_BUTTON.trigger), PAD_EDGE.ping, `${hand}: on foot with nothing at hand, a ping`)
    m.nearCar = true
    assert.equal(r.tap(c, XR_BUTTON.trigger), PAD_EDGE.interact, `${hand}: beside a car, its door`)
  }
})

test('out of a car: the hold counts only while stopped, a lone controller with an upper face button keeps its click for the handbrake, and every door is refused at speed with a buzz', () => {
  // A lone stick controller with no upper face button: its stick's click held while the car stays stopped is its door.
  const c = ctl('none', 4, 4)
  const r = rig([c])
  r.m.driving = true
  r.m.stopped = false
  down(c, XR_BUTTON.thumbstick)
  assert.equal(r.m.read(), 0)
  r.tick(XR_HOLD_OUT_MS + 200)
  assert.equal(r.m.read(), 0, 'moving: held on, nothing')
  r.m.stopped = true
  assert.equal(r.m.read(), 0, 'the car has only now stopped: the second starts here, no exit while it was still rolling')
  assert.equal(r.m.analog.handbrake, false, 'and the click is no handbrake on a controller whose click is its door')
  r.tick(XR_HOLD_OUT_MS / 2)
  assert.equal(r.m.read(), 0)
  r.m.stopped = false
  r.m.read()
  r.m.stopped = true
  r.tick(XR_HOLD_OUT_MS / 2 + 10)
  assert.equal(r.m.read(), 0, 'rolling again restarts the second')
  r.tick(XR_HOLD_OUT_MS + 10)
  assert.equal(r.m.read(), PAD_EDGE.interact, 'a full second stopped: out')
  r.tick(XR_HOLD_OUT_MS + 10)
  assert.equal(r.m.read(), 0, 'once per hold')
  down(c, XR_BUTTON.thumbstick, false)
  r.m.read()
  // A click held into the wheel (it was down before the car was) never counts.
  const k = ctl('none', 4, 4)
  const q = rig([k])
  down(k, XR_BUTTON.thumbstick)
  q.m.read()
  q.m.driving = true
  q.m.read()
  q.tick(XR_HOLD_OUT_MS + 10)
  assert.equal(q.m.read(), 0, 'held from before the wheel: no step out')
  // A lone controller with an upper face button: the click is the handbrake, held as long as you like; the button is the door.
  const h = ctl('right', 6, 4)
  const w = rig([h])
  w.m.driving = true
  down(h, XR_BUTTON.thumbstick)
  w.m.read()
  w.tick(XR_HOLD_OUT_MS * 3)
  assert.equal(w.m.read(), 0, 'a handbrake held through a stop is no exit')
  assert.equal(w.m.analog.handbrake, true)
  down(h, XR_BUTTON.thumbstick, false)
  w.m.read()
  // Every door at speed is refused, said once and buzzed on the controller that asked; stopped, it opens.
  const pulses: number[] = []
  const buzzing = (c: Fake) => Object.assign(c.gamepad as object, { hapticActuators: [{ pulse: (v: number) => { pulses.push(v); return Promise.resolve(true) } }] })
  const cases: [string, Fake[], (cs: Fake[]) => [Fake, number]][] = [
    ['the upper face button, alone', [ctl('none', 6, 4)], (cs) => [cs[0], XR_BUTTON.secondary]],
    ['the right upper face button of a pair', [ctl('left', 6, 4), ctl('right', 6, 4)], (cs) => [cs[1], XR_BUTTON.secondary]],
    ['a touchpad alone', [ctl('none', 3, 2)], (cs) => [cs[0], XR_BUTTON.touchpad]],
    ['the right touchpad of a wand pair', [ctl('left', 3, 2), ctl('right', 3, 2)], (cs) => [cs[1], XR_BUTTON.touchpad]],
    ['the touchpad beside a lone stick', [ctl('none', 4, 4)], (cs) => [cs[0], XR_BUTTON.touchpad]],
  ]
  for (const [what, cs, pick] of cases) {
    const t = rig(cs)
    const [src, button] = pick(cs)
    buzzing(src)
    if (button === XR_BUTTON.touchpad) touch(src, 0, 0)
    t.m.driving = true
    t.m.stopped = false
    pulses.length = 0
    assert.equal(t.tap(src, button), 0, `${what}: not at speed`)
    assert.equal(t.m.takeRefused(), true, `${what}: said`)
    assert.equal(t.m.takeRefused(), false, `${what}: said once`)
    assert.equal(pulses.length, 1, `${what}: buzzed once`)
    t.m.stopped = true
    assert.equal(t.tap(src, button), PAD_EDGE.interact, `${what}: stopped, out`)
  }
  // A controller with no actuator is refused just the same, without a throw.
  const bare = ctl('none', 6, 4)
  const u = rig([bare])
  u.m.driving = true
  u.m.stopped = false
  assert.equal(u.tap(bare, XR_BUTTON.secondary), 0)
  assert.equal(u.m.takeRefused(), true)
})

test('the trigger that opened the door gives no throttle where it is held; one held as a controller wakes at the wheel neither', () => {
  for (const [hands, b, a] of [[['none'], 6, 4], [['left', 'right'], 4, 4], [['none'], 3, 2]] as const) {
    const cs = hands.map((h) => ctl(h, b, a))
    const r = rig(cs)
    const src = cs[cs.length - 1]
    r.m.nearCar = true
    down(src, XR_BUTTON.trigger)
    assert.equal(r.m.read(), PAD_EDGE.interact, `${hands.join('+')} ${b}/${a}: the trigger opens the door`)
    r.m.nearCar = false
    r.m.driving = true
    r.m.read()
    assert.equal(r.m.analog.throttle, 0, 'seated with the trigger still held: no lurch')
    r.m.read()
    assert.equal(r.m.analog.throttle, 0, 'nor on the frames after, while it is held')
    down(src, XR_BUTTON.trigger, false)
    r.m.read()
    down(src, XR_BUTTON.trigger)
    r.m.read()
    assert.equal(r.m.analog.throttle, 1, 'let go and pulled again: the throttle')
  }
  const c = ctl('none', 6, 4)
  const r = rig([])
  r.m.driving = true
  r.m.read()
  down(c, XR_BUTTON.trigger)
  r.m.sources = [c]
  r.m.read()
  assert.equal(r.m.analog.throttle, 0, 'woke at the wheel with the trigger held: nothing')
})

test('touchpads walk only while touched, past their own dead zone, snap only on an edge click, and run at the rim', () => {
  const left = ctl('left', 3, 2), right = ctl('right', 3, 2)
  const r = rig([left, right])
  const { m } = r
  // An untouched pad (axes zero, touched false) and a resting thumb inside the dead zone: still.
  m.read()
  assert.equal(m.analog.moveY, 0)
  touch(left, 0, -XR_PAD_DEADZONE / 2)
  m.read()
  assert.equal(m.analog.moveY, 0, 'a resting thumb does not walk')
  touch(left, 0, -0.8)
  m.read()
  assert.ok(m.analog.moveY > 0.5 && !m.analog.run, 'touched forward walks')
  touch(left, 0, -0.95)
  m.read()
  assert.equal(m.analog.run, true, 'at the rim it runs')
  untouch(left)
  m.read()
  assert.equal(m.analog.moveY, 0, 'lifted: still')
  // The left pad's click latches a run.
  assert.equal(r.tap(left, XR_BUTTON.touchpad), 0)
  m.read()
  assert.equal(m.analog.run, true, 'latched')
  r.tap(left, XR_BUTTON.touchpad)
  m.read()
  assert.equal(m.analog.run, false, 'unlatched')
  // The right pad: a thumb at the edge without a click never snaps; an edge click does; a centre click enters.
  touch(right, 0.9, 0)
  m.read()
  assert.equal(m.turn, 0, 'touch alone never snaps')
  down(right, XR_BUTTON.touchpad)
  m.read()
  assert.ok(close(m.turn, XR_TURN.step), 'an edge click snaps')
  down(right, XR_BUTTON.touchpad, false)
  m.read()
  touch(right, 0, 0)
  m.nearCar = true
  assert.equal(r.tap(right, XR_BUTTON.touchpad), PAD_EDGE.interact, 'a centre click is the door')
  // A touchpad alone does not walk while its click is down (the click deflects the pad).
  const one = ctl('none', 3, 2)
  const s = rig([one])
  touch(one, 0, -0.9)
  down(one, XR_BUTTON.touchpad)
  s.m.read()
  assert.equal(s.m.analog.moveY, 0, 'clicking, not walking')
})

test('roles come from the whole list: two of one hand split by order; a controller beside a hand is alone; first sight teaches', () => {
  const a = ctl('left', 6, 4), b = ctl('left', 6, 4)
  const r = rig([a, b])
  b.axes[XR_AXIS.thumbX] = 1
  r.m.read()
  assert.ok(r.m.turn !== 0 && r.m.analog.moveX === 0, 'the second left controller turns')
  const hand: XrInputSourceLike = { handedness: 'left', targetRayMode: 'tracked-pointer', profiles: [], hand: {}, gamepad: { mapping: 'xr-standard', axes: [], buttons: [{ pressed: false, value: 0 }] } }
  const c = ctl('right', 6, 4)
  const q = rig([c])
  q.m.sources = [hand, c]
  c.axes[XR_AXIS.thumbY] = -1
  q.m.read()
  assert.ok(close(q.m.analog.moveY, 1), 'a right controller beside a hand walks: it is alone')
  // A controller that comes back with B held gives no press on its first frame.
  const d = ctl('right', 6, 4)
  down(d, XR_BUTTON.secondary)
  q.m.sources = [d]
  assert.equal(q.m.read(), 0, 'first sight: no edge')
  down(d, XR_BUTTON.secondary, false)
  q.m.read()
  down(d, XR_BUTTON.secondary)
  assert.equal(q.m.read(), PAD_EDGE.interact, 'pressed again: the edge')
})

test('the run latch goes when no controller that could latch it is left; reset stills everything', () => {
  const left = ctl('left', 6, 4), right = ctl('right', 6, 4)
  const r = rig([left, right])
  r.tap(left, XR_BUTTON.thumbstick)
  r.m.read()
  assert.equal(r.m.analog.run, true)
  const hand: XrInputSourceLike = { handedness: 'right', targetRayMode: 'tracked-pointer', profiles: [], hand: {}, gamepad: null }
  r.m.sources = [hand]
  r.m.read()
  assert.equal(r.m.analog.run, false, 'put down for hands: the run goes with them')
  r.m.sources = [left, right]
  right.axes[XR_AXIS.thumbX] = 1
  r.m.read()
  assert.ok(r.m.turn !== 0)
  r.m.reset()
  assert.equal(r.m.analog.run, false)
  assert.equal(r.m.turn, 0)
  assert.equal(r.m.active, false)
  r.m.sources = null
  r.m.turn = 1
  assert.equal(r.m.read(), 0)
  assert.equal(r.m.turn, 0, 'no sources: the turn is cleared')
})

test('a pad\'s right stick inside a headset snaps once per flick', () => {
  const m = new XrMapper()
  assert.ok(close(m.padSnap(0.9), XR_TURN.step))
  assert.equal(m.padSnap(0.9), 0, 'held: once')
  assert.equal(m.padSnap(XR_TURN.off - 0.01), 0)
  assert.ok(close(m.padSnap(-1), -XR_TURN.step), 're-armed')
})

// ── The pinch ─────────────────────────────────────────────────────────────────────────────────────────────────────

const P = (x: number, z: number, y = 1.2): XrPoint => ({ x, y, z })
const HEAD = P(0, 0, 1.6)

test('a quick still pinch is a tap; a slow one, a moved one, one that lost its pose, or one dropped by a recentre is not', () => {
  const d = new PinchDrag()
  const id = {}
  d.start(id, 'grip', false, 0, P(0, -0.3))
  d.sample(id, 16, P(0.005, -0.3), HEAD)
  assert.equal(d.end(id, 200, P(0.01, -0.3)), 'tap')
  d.start(id, 'grip', false, 0, P(0, -0.3))
  assert.equal(d.end(id, PINCH.tapMs + 1, P(0, -0.3)), 'none', 'held too long: nothing')
  d.start(id, 'grip', false, 0, P(0, -0.3))
  assert.equal(d.end(id, XR_MENU_HOLD_MS - 1, P(0, -0.3)), 'none', 'nor yet a hold')
  d.start(id, 'grip', false, 0, P(0, -0.3))
  assert.equal(d.end(id, XR_MENU_HOLD_MS, P(0.01, -0.3)), 'hold', 'held long and still: the wearer\'s menu')
  d.start(id, 'grip', false, 0, P(0, -0.3))
  d.sample(id, 16, P(PINCH.tapM + 0.001, -0.3), HEAD)
  assert.equal(d.end(id, 2000, P(0, -0.3)), 'none', 'held long but moved: neither')
  d.start(id, 'grip', false, 0, P(0, -0.3))
  d.sample(id, 1990, null, HEAD)
  assert.equal(d.end(id, 2000, null), 'none', 'held long and lost from view: neither')
  d.start(id, 'grip', false, 0, P(0, -0.3))
  d.sample(id, 16, P(0, -0.3, 1.2 + PINCH.tapM + 0.001), HEAD)
  assert.equal(d.end(id, 100, P(0, -0.3)), 'none', 'moved (even up and back): not a tap')
  d.start(id, 'grip', false, 0, P(0, -0.3))
  d.sample(id, 16, null, HEAD)
  assert.equal(d.end(id, 100, P(0, -0.3)), 'none', 'the pose was lost a moment ago: maybe a hand leaving view')
  d.start(id, 'grip', true, 0, P(0, -0.3))
  assert.equal(d.end(id, 100, P(0.04, -0.3)), 'tap', 'a transient pointer\'s release jump is not counted')
  d.start(id, 'grip', true, 0, null)
  d.sample(id, 16, null, HEAD)
  assert.equal(d.end(id, 100, null), 'tap', 'nor does its tap wait on a pose: it is the system\'s own pinch')
  d.start(id, 'grip', true, 0, P(0, -0.3))
  d.sample(id, 16, P(0, -0.3 - PINCH.tapM - 0.01), HEAD)
  assert.equal(d.end(id, 100, null), 'none', 'but one that moved is no tap')
  d.start(id, 'grip', false, 0, P(0, -0.3))
  d.clear()
  assert.equal(d.end(id, 100, P(0, -0.3)), 'none', 'dropped by a recentre or the menu: no tap when let go')
  assert.equal(d.end({}, 100, null), 'tap', 'a select never seen to start keeps the old behaviour')
  d.start(id, 'tap', false, 0, null)
  assert.equal(d.end(id, XR_MENU_HOLD_MS - 1, null), 'tap', 'a screen or a gaze button has no pose to move: it taps')
  d.start(id, 'tap', false, 0, null)
  assert.equal(d.end(id, 5000, null), 'hold', 'or is held')
  d.start(id, 'grip', false, 0, P(0, -0.3))
  d.cancel(id)
  assert.equal(d.size, 0)
})

test('a drag walks in steps of speed, against the head (a lean does not walk), in its sector; sideways snaps once; far runs', () => {
  const d = new PinchDrag()
  const id = {}
  const out = createAnalog()
  const walk = (x: number, z: number, t: number, head: XrPoint = HEAD) => { d.sample(id, t, P(x, z), head); out.moveX = 0; out.moveY = 0; out.run = false; out.steer = 0; return d.read(out, false) }
  d.start(id, 'grip', false, 0, P(0, -0.3))
  walk(0, -0.3, 10) // the anchor
  assert.equal(walk(0, -0.3 - 0.02, 20), false, 'inside the dead zone: still')
  walk(0, -0.3 - 0.07, 40)
  assert.ok(close(out.moveY, 0.5) && close(out.moveX, 0, 1e-6), `half speed forward: ${out.moveY}`)
  walk(0, -0.3 - 0.14, 60)
  assert.ok(close(out.moveY, 1), 'full speed')
  walk(0, -0.3 - 0.11, 80)
  assert.ok(close(out.moveY, 1), 'a little back: still full (hysteresis)')
  walk(0, -0.3 - 0.25, 100)
  assert.equal(out.run, true, 'drawn far: runs')
  // A lean: the head and the hand move together; nothing changes against the head.
  const e = new PinchDrag()
  e.start(id, 'grip', false, 0, P(0, -0.3))
  e.sample(id, 10, P(0, -0.3), HEAD)
  e.sample(id, 20, P(0, -0.5), P(0, -0.2, 1.6))
  const o2 = createAnalog()
  assert.equal(e.read(o2, false), false, 'leaning forward does not walk')
  // Sideways past the turn's reach: one snap, re-armed back near the middle; no walking there.
  const f = new PinchDrag()
  f.start(id, 'grip', false, 0, P(0, -0.3))
  f.sample(id, 10, P(0, -0.3), HEAD)
  f.sample(id, 20, P(PINCH.turnM + 0.01, -0.3), HEAD)
  const o3 = createAnalog()
  f.read(o3, false)
  assert.ok(close(f.takeTurn(), XR_TURN.step) && o3.moveX === 0, 'one snap right, no strafe')
  f.sample(id, 30, P(PINCH.turnM + 0.02, -0.3), HEAD)
  f.read(o3, false)
  assert.equal(f.takeTurn(), 0, 'held out there: once')
  f.sample(id, 40, P(0.01, -0.3), HEAD)
  f.read(o3, false)
  f.sample(id, 50, P(-PINCH.turnM - 0.01, -0.3), HEAD)
  f.read(o3, false)
  assert.ok(close(f.takeTurn(), -XR_TURN.step), 're-armed: left')
  // At the wheel: x steers, z drives.
  const g = new PinchDrag()
  g.start(id, 'grip', false, 0, P(0, -0.3))
  g.sample(id, 10, P(0, -0.3), HEAD)
  g.sample(id, 20, P(-0.13, -0.43), HEAD)
  const o4 = createAnalog()
  assert.equal(g.read(o4, true), true)
  assert.ok(close(o4.steer, 1, 1e-6) && close(o4.moveY, 1, 1e-6), `steer ${o4.steer} drive ${o4.moveY}`)
  // A lost pose mid-drag stands still, never walking on blind.
  walk(0, -0.3 - 0.14, 120)
  d.sample(id, 140, null, HEAD)
  const o5 = createAnalog()
  assert.equal(d.read(o5, false), false, 'no pose: still')
})

test('one pinch walks at a time; a second can still tap; the mapper merges the drag with the sticks by the larger', () => {
  const m = new XrMapper()
  const handA = {}, handB = {}
  m.sources = []
  m.pinches.start(handA, 'grip', false, 0, P(0, -0.3))
  m.pinches.sample(handA, 10, P(0, -0.3), HEAD)
  m.pinches.start(handB, 'grip', false, 10, P(0.3, -0.3))
  m.pinches.sample(handA, 20, P(0, -0.45), HEAD)
  m.pinches.sample(handB, 20, P(0.3, -0.3), HEAD)
  m.read()
  assert.ok(close(m.analog.moveY, 1), 'the first drags')
  assert.equal(m.pinches.end(handB, 100, P(0.3, -0.3)), 'tap', 'the second taps')
  assert.equal(m.active, true)
  m.reset()
  assert.equal(m.pinches.size, 0, 'reset drops every pinch')
  m.read()
  assert.equal(m.analog.moveY, 0)
})

test('a lone touchpad: a thumb resting at the edge before and after its click turns once, never three times', () => {
  const c = ctl('none', 3, 2)
  const r = rig([c])
  let total = 0
  touch(c, 0.9, 0)
  r.m.read(); total += r.m.turn
  assert.equal(r.m.turn, 0, 'a thumb at the edge alone never turns')
  down(c, XR_BUTTON.touchpad)
  r.m.read(); total += r.m.turn
  down(c, XR_BUTTON.touchpad, false)
  r.m.read(); total += r.m.turn
  r.m.read(); total += r.m.turn
  untouch(c)
  r.m.read(); total += r.m.turn
  assert.ok(close(total, XR_TURN.step), `one click, one step: ${total}`)
  assert.equal(r.m.analog.moveX, 0, 'and never a strafe')
})

test('a run latched by a wand pair goes when the partner leaves, since a lone touchpad cannot unlatch it', () => {
  const left = ctl('left', 3, 2), right = ctl('right', 3, 2)
  const r = rig([left, right])
  touch(left, 0, 0)
  r.tap(left, XR_BUTTON.touchpad)
  r.m.read()
  assert.equal(r.m.analog.run, true, 'latched')
  r.m.sources = [left]
  r.m.read()
  assert.equal(r.m.analog.run, false, 'alone it could never be unlatched: it goes')
  // A lone stick controller can unlatch, so its latch stays.
  const a = ctl('left', 6, 4), b = ctl('right', 6, 4)
  const q = rig([a, b])
  q.tap(a, XR_BUTTON.thumbstick)
  q.m.sources = [a]
  q.m.read()
  assert.equal(q.m.analog.run, true, 'a lone stick keeps it: its click toggles it')
  q.tap(a, XR_BUTTON.thumbstick)
  q.m.read()
  assert.equal(q.m.analog.run, false)
})

test('a pinch is judged as the head faces: a player turned in the room walks where they look by pinch, and a sideways draw snaps', () => {
  const id = {}
  // The head looks along the body's right (+x of the space): headOffset −π/2.
  const d = new PinchDrag()
  d.start(id, 'grip', false, 0, P(0, -0.3))
  d.sample(id, 10, P(0, -0.3), HEAD)
  d.sample(id, 20, P(0.15, -0.3), HEAD)
  const o = createAnalog()
  assert.equal(d.read(o, false, -Math.PI / 2), true)
  assert.ok(close(o.moveX, 1, 1e-6) && close(o.moveY, 0, 1e-6), `walks to the body's right, where the head looks: ${o.moveX}, ${o.moveY}`)
  assert.equal(d.takeTurn(), 0, 'and no snap')
  // The same draw with the head straight ahead is sideways: a snap to the right, no walk.
  const e = new PinchDrag()
  e.start(id, 'grip', false, 0, P(0, -0.3))
  e.sample(id, 10, P(0, -0.3), HEAD)
  e.sample(id, 20, P(0.15, -0.3), HEAD)
  const o2 = createAnalog()
  assert.equal(e.read(o2, false, 0), false)
  assert.ok(close(e.takeTurn(), XR_TURN.step))
  // Turned: a draw along the body's forward is the head's left: a snap to the left.
  const f = new PinchDrag()
  f.start(id, 'grip', false, 0, P(0, -0.3))
  f.sample(id, 10, P(0, -0.3), HEAD)
  f.sample(id, 20, P(0, -0.45), HEAD)
  f.read(createAnalog(), false, -Math.PI / 2)
  assert.ok(close(f.takeTurn(), -XR_TURN.step))
  // No dead band: a draw 58° round from forward (past the walk sector) and far enough sideways snaps.
  const g = new PinchDrag()
  const ang = (58 * Math.PI) / 180
  g.start(id, 'grip', false, 0, P(0, -0.3))
  g.sample(id, 10, P(0, -0.3), HEAD)
  g.sample(id, 20, P(0.15 * Math.sin(ang), -0.3 - 0.15 * Math.cos(ang)), HEAD)
  assert.equal(g.read(createAnalog(), false, 0), false, 'outside the walk sector: no walk')
  assert.ok(close(g.takeTurn(), XR_TURN.step), 'the rest of the circle is the turn\'s')
  // The mapper hands the drag its head offset on foot, none at the wheel.
  const m = new XrMapper()
  m.sources = []
  m.headOffset = -Math.PI / 2
  m.pinches.start(id, 'grip', false, 0, P(0, -0.3))
  m.pinches.sample(id, 10, P(0, -0.3), HEAD)
  m.pinches.sample(id, 20, P(0.15, -0.3), HEAD)
  m.read()
  assert.ok(close(m.analog.moveX, 1, 1e-6) && m.turn === 0, 'through the mapper too')
})

test('a hand that drops out of tracking mid-drag stands still; after a blink it resumes against its first anchor, after a long loss it is spent', () => {
  const id = {}
  for (const driving of [false, true]) {
    for (const frames of [1, 3]) {
      const d = new PinchDrag()
      d.start(id, 'grip', false, 0, P(0, -0.3))
      d.sample(id, 10, P(0, -0.3), HEAD)
      d.sample(id, 20, P(0, -0.45), HEAD)
      assert.equal(d.read(createAnalog(), driving), true, 'drawn forward: going')
      let t = 20
      for (let k = 0; k < frames; k++) d.sample(id, (t += 11), k % 2 ? P(0, -0.45) : null, k % 2 ? null : HEAD)
      const o = createAnalog()
      assert.equal(d.read(o, driving), false, `${frames} frame(s) without the hand or the head: still`)
      assert.ok(o.moveY === 0 && o.steer === 0)
      d.sample(id, (t += 11), P(0, -0.45), HEAD)
      const o2 = createAnalog()
      assert.equal(d.read(o2, driving), true, 'back where it was: it resumes, against the first anchor')
      assert.ok(close(o2.moveY, 1), `${o2.moveY}`)
      // Eased back to where the pinch began: it stops. Never a walk (or a reverse) the other way.
      let least = 1
      for (const z of [-0.42, -0.38, -0.34, -0.31, -0.3]) {
        d.sample(id, (t += 11), P(0, z), HEAD)
        const o3 = createAnalog()
        d.read(o3, driving)
        least = Math.min(least, o3.moveY)
      }
      assert.ok(least >= 0, `${driving ? 'driving' : 'walking'}, ${frames} frame(s): eased back never goes backward (${least})`)
    }
    // Untracked longer than lostMs: spent. It comes back anywhere and never walks again until pinched afresh.
    const d = new PinchDrag()
    d.start(id, 'grip', false, 0, P(0, -0.3))
    d.sample(id, 10, P(0, -0.3), HEAD)
    d.sample(id, 20, P(-0.1, -0.43), HEAD)
    for (let t = 30; t < 30 + PINCH.lostMs + 20; t += 11) d.sample(id, t, null, HEAD)
    assert.equal(d.read(createAnalog(), driving), false)
    for (const z of [-0.55, -0.3, -0.1, -0.5]) {
      d.sample(id, 600, P(0, z), HEAD)
      assert.equal(d.read(createAnalog(), driving), false, 'spent: wherever it comes back, nothing')
    }
    assert.equal(d.takeTurn(), 0)
    assert.equal(d.end(id, 900, P(0, -0.5)), 'none', 'and its release is no tap')
    // A fresh pinch walks again.
    d.start(id, 'grip', false, 1000, P(0, -0.3))
    d.sample(id, 1010, P(0, -0.3), HEAD)
    d.sample(id, 1020, P(0, -0.45), HEAD)
    assert.equal(d.read(createAnalog(), driving), true, 'pinched afresh: it goes')
  }
})

test('a glance aside mid-drag changes nothing: the drag is judged against the way the head faced when it began', () => {
  const id = {}
  const d = new PinchDrag()
  d.start(id, 'grip', false, 0, P(0, -0.3))
  d.sample(id, 10, P(0, -0.3), HEAD)
  d.sample(id, 20, P(0, -0.42), HEAD)
  const o = createAnalog()
  assert.equal(d.read(o, false, 0), true)
  for (const glance of [0.6, 1.05, -1.05, 0.96, 0]) {
    d.sample(id, 30, P(0, -0.42), HEAD)
    const g = createAnalog()
    assert.equal(d.read(g, false, glance), true, `a glance of ${glance} rad: still walking`)
    assert.ok(close(g.moveY, 1, 1e-6), `forward: ${g.moveY}`)
  }
  assert.equal(d.takeTurn(), 0, 'and never a snap')
})

test('when the walking pinch is let go, a second one held meanwhile starts afresh instead of jumping by how far it drifted', () => {
  const a = {}, b = {}
  const d = new PinchDrag()
  d.start(a, 'grip', false, 0, P(0, -0.3))
  d.start(b, 'grip', false, 0, P(0.3, -0.3))
  d.sample(a, 10, P(0, -0.3), HEAD)
  d.sample(b, 10, P(0.3, -0.3), HEAD)
  d.sample(a, 20, P(0, -0.45), HEAD)
  d.sample(b, 20, P(0.47, -0.3), HEAD) // drifted 17 cm while the other walked
  d.read(createAnalog(), false)
  d.takeTurn()
  d.end(a, 500, P(0, -0.45))
  d.sample(b, 520, P(0.47, -0.3), HEAD)
  const o = createAnalog()
  assert.equal(d.read(o, false), false, 'no walk')
  assert.equal(d.takeTurn(), 0, 'and no snap the frame after')
  d.sample(b, 540, P(0.47, -0.45), HEAD)
  assert.equal(d.read(o, false), true, 'it walks once it is drawn itself')
})

test('neckOf: the point the head turns about, whatever the head does, from the eyes and the head\'s orientation', () => {
  const at = (yaw: number, pitch = 0) => {
    // Yaw about y (+ to the left), then pitch about x (+ up): q = qy · qx.
    const cy = Math.cos(yaw / 2), sy = Math.sin(yaw / 2), cx = Math.cos(pitch / 2), sx = Math.sin(pitch / 2)
    return { x: cy * sx, y: sy * cx, z: -sy * sx, w: cy * cx }
  }
  /** v turned by q. */
  const turn = (q: { x: number; y: number; z: number; w: number }, v: [number, number, number]) => {
    const [vx, vy, vz] = v
    const cx = q.y * vz - q.z * vy, cy = q.z * vx - q.x * vz, cz = q.x * vy - q.y * vx
    return { x: vx + 2 * (q.w * cx + q.y * cz - q.z * cy), y: vy + 2 * (q.w * cy + q.z * cx - q.x * cz), z: vz + 2 * (q.w * cz + q.x * cy - q.y * cx) }
  }
  const neck = { x: 1, y: 1.5, z: 2 }
  const eyesAt = (q: { x: number; y: number; z: number; w: number }) => { const e = turn(q, [0, PINCH.eyeUpM, -PINCH.eyeFwdM]); return { x: neck.x + e.x, y: neck.y + e.y, z: neck.z + e.z } }
  for (const yaw of [0, 0.7, Math.PI / 2, -2.5, Math.PI]) {
    for (const pitch of [0, 0.5, -0.6, Math.PI / 2, -Math.PI / 2]) {
      const q = at(yaw, pitch)
      const n = neckOf({ position: eyesAt(q), orientation: q })
      assert.ok(close(n.x, neck.x, 1e-9) && close(n.y, neck.y, 1e-9) && close(n.z, neck.z, 1e-9), `yaw ${yaw}, pitch ${pitch}: ${JSON.stringify(n)}`)
    }
  }
  const eyes = { x: 1, y: 1.6, z: 2 }
  assert.deepEqual(neckOf({ position: eyes }), eyes, 'no orientation: the eyes')
  assert.deepEqual(neckOf({ position: eyes, orientation: { x: 0, y: 0, z: 0, w: 0 } }), eyes, 'a broken one: the eyes')
  const unnormalised = neckOf({ position: eyesAt(at(0.4, 0.2)), orientation: { x: at(0.4, 0.2).x * 2, y: at(0.4, 0.2).y * 2, z: at(0.4, 0.2).z * 2, w: at(0.4, 0.2).w * 2 } })
  assert.ok(close(unnormalised.x, neck.x, 1e-9) && close(unnormalised.z, neck.z, 1e-9), 'an unnormalised one is normalised')
  // Turning and nodding with the hand still, looking up as in a city of tall buildings: the neck stays, nothing walks.
  for (const pitch of [0, 0.52, 0.7, -0.5]) {
    const id = {}
    const d = new PinchDrag()
    d.start(id, 'grip', false, 0, P(0.2, -0.35))
    let t = 0
    for (let k = 0; k <= 30; k++) { const q = at((k / 30) * (Math.PI / 2), pitch); d.sample(id, (t += 11), P(0.2, -0.35), neckOf({ position: eyesAt(q), orientation: q })) }
    assert.equal(d.read(createAnalog(), false), false, `pitched ${pitch}, a look a quarter round does not walk`)
    assert.equal(d.dragging, false)
    assert.equal(d.takeTurn(), 0)
  }
})

test('the step-out hold at speed is refused like any door, once per hold, then waits for the car to stop', () => {
  const c = ctl('none', 4, 4)
  const pulses: number[] = []
  Object.assign(c.gamepad as object, { hapticActuators: [{ pulse: (v: number) => { pulses.push(v) } }] })
  const r = rig([c])
  r.m.driving = true
  r.m.stopped = false
  down(c, XR_BUTTON.thumbstick)
  r.m.read()
  r.tick(XR_HOLD_OUT_MS - 10)
  r.m.read()
  assert.equal(r.m.takeRefused(), false, 'under a second: not yet')
  r.tick(20)
  assert.equal(r.m.read(), 0)
  assert.equal(r.m.takeRefused(), true, 'a second held at speed: said')
  assert.equal(pulses.length, 1, 'and buzzed')
  r.tick(XR_HOLD_OUT_MS * 2)
  r.m.read()
  assert.equal(r.m.takeRefused(), false, 'once per hold')
  assert.equal(pulses.length, 1)
  r.m.stopped = true
  r.m.read()
  r.tick(XR_HOLD_OUT_MS + 5)
  assert.equal(r.m.read(), PAD_EDGE.interact, 'held on through the stop: a second stopped, out')
})

test('a trigger held as it takes on the throttle (its partner left) gives none where it is held', () => {
  const left = ctl('left', 6, 4), right = ctl('right', 6, 4)
  const r = rig([left, right])
  r.m.driving = true
  r.m.read()
  down(left, XR_BUTTON.trigger)
  r.m.read()
  assert.equal(r.m.analog.throttle, 0, 'the left trigger is no throttle in a pair')
  r.m.sources = [left]
  r.m.read()
  assert.equal(r.m.analog.throttle, 0, 'alone now, the held trigger does not become the throttle')
  down(left, XR_BUTTON.trigger, false)
  r.m.read()
  down(left, XR_BUTTON.trigger)
  r.m.read()
  assert.equal(r.m.analog.throttle, 1, 'let go and pulled: the throttle')
})

test('a blink while a draw is held out to the side is no second snap, and a blink in the speed band keeps full speed', () => {
  const id = {}
  for (const lose of ['hand', 'head'] as const) {
    for (const frames of [1, 3, 20]) {
      const d = new PinchDrag()
      d.start(id, 'grip', false, 0, P(0, -0.3))
      d.sample(id, 10, P(0, -0.3), HEAD)
      let t = 10, total = 0
      const frame = (hand: XrPoint | null, head: XrPoint | null) => { d.sample(id, (t += 11), hand, head); d.read(createAnalog(), false); total += d.takeTurn() }
      frame(P(0.11, -0.3), HEAD)
      frame(P(0.11, -0.3), HEAD)
      for (let k = 0; k < frames; k++) frame(lose === 'hand' ? null : P(0.11, -0.3), lose === 'head' ? null : HEAD)
      for (let k = 0; k < 4; k++) frame(P(0.11, -0.3), HEAD)
      assert.ok(close(total, XR_TURN.step), `${lose} lost for ${frames} frame(s): one snap in all (${total})`)
    }
  }
  // Drawn into the band where the speed holds (between the steps' hysteresis), a blink comes back at the same speed.
  const d = new PinchDrag()
  d.start(id, 'grip', false, 0, P(0, -0.3))
  d.sample(id, 10, P(0, -0.3), HEAD)
  d.sample(id, 20, P(0, -0.45), HEAD)
  d.sample(id, 30, P(0, -0.405), HEAD) // back to 10.5 cm: still full speed by hysteresis
  const o = createAnalog()
  d.read(o, false)
  assert.ok(close(o.moveY, 1, 1e-6), `held in the band: ${o.moveY}`)
  d.sample(id, 41, null, HEAD)
  assert.equal(d.read(createAnalog(), false), false)
  d.sample(id, 52, P(0, -0.405), HEAD)
  const o2 = createAnalog()
  d.read(o2, false)
  assert.ok(close(o2.moveY, 1, 1e-6), `after the blink: still full (${o2.moveY})`)
})

test('a light pull on a trigger as it takes on the throttle gives nothing where it is too', () => {
  for (const value of [0.2, 0.3, 0.45]) {
    const left = ctl('left', 6, 4), right = ctl('right', 6, 4)
    const r = rig([left, right])
    r.m.driving = true
    r.m.read()
    left.buttons[XR_BUTTON.trigger].value = value
    r.m.read()
    r.m.sources = [left]
    r.m.read()
    assert.equal(r.m.analog.throttle, 0, `a ${value} pull: no throttle as it takes over`)
    left.buttons[XR_BUTTON.trigger].value = 0
    r.m.read()
    left.buttons[XR_BUTTON.trigger].value = value
    r.m.read()
    assert.ok(r.m.analog.throttle > 0, 'let go and pulled again: it drives')
  }
})

test('a hand that crosses its pinch unseen during a blink walks the way it now lies, never on the old way', () => {
  const id = {}
  for (const [back, level] of [[0.15, 1], [0.08, 0.5]] as const) {
    for (const side of [0, 0.001, 0.02]) {
      const d = new PinchDrag()
      d.start(id, 'grip', false, 0, P(0, -0.3))
      d.sample(id, 10, P(0, -0.3), HEAD)
      d.sample(id, 21, P(0, -0.45), HEAD)
      const o = createAnalog()
      d.read(o, false)
      assert.ok(close(o.moveY, 1, 1e-6), `walking forward first (${o.moveY})`)
      let t = 21
      for (let k = 0; k < 8; k++) d.sample(id, (t += 11), null, HEAD)
      // Back behind where the pinch began (z grows backward), a little to the side.
      d.sample(id, (t += 11), P(side, -0.3 + back), HEAD)
      const o2 = createAnalog()
      d.read(o2, false)
      assert.ok(o2.moveY < 0, `${back} m behind, ${side} m aside: walks back on the first frame (${o2.moveY})`)
      assert.ok(close(Math.hypot(o2.moveX, o2.moveY), level >= 1 ? 1 : 0.5, 1e-6), `at the speed step a pass through the middle reaches (${o2.moveX}, ${o2.moveY})`)
    }
  }
  // Overshot only a little past the middle (5 cm behind): as if seen passing through the dead zone, it stands still.
  const d = new PinchDrag()
  d.start(id, 'grip', false, 0, P(0, -0.3))
  d.sample(id, 10, P(0, -0.3), HEAD)
  d.sample(id, 21, P(0, -0.45), HEAD)
  let t = 21
  for (let k = 0; k < 8; k++) d.sample(id, (t += 11), null, HEAD)
  for (let k = 0; k < 90; k++) {
    d.sample(id, (t += 11), P(0.002, -0.25), HEAD)
    assert.equal(d.read(createAnalog(), false), false, `5 cm behind after the blink, frame ${k}: stands still`)
  }
})

test('tracking that drops every other frame still smooths the direction (no jitter from the blinks)', () => {
  const id = {}
  const d = new PinchDrag()
  d.start(id, 'grip', false, 0, P(0, -0.3))
  d.sample(id, 10, P(0, -0.3), HEAD)
  let t = 10
  for (let k = 0; k < 20; k++) d.sample(id, (t += 11), P(0, -0.45), HEAD)
  // Swung 30 degrees right (still the same side) with every other frame lost: each frame seen turns only part way.
  const aim = (30 * Math.PI) / 180
  d.sample(id, (t += 11), null, HEAD)
  d.sample(id, (t += 11), P(0.15 * Math.sin(aim), -0.3 - 0.15 * Math.cos(aim)), HEAD)
  const o = createAnalog()
  assert.ok(d.read(o, false))
  assert.ok(o.moveX > 0.05 && o.moveX < 0.5 * Math.sin(aim) + 0.25, `part way round after one blink (${o.moveX})`)
  assert.ok(o.moveX < Math.sin(aim) - 0.1, `not all the way at once (${o.moveX})`)
})

test('a light pull below a twentieth as a controller takes the throttle is held too, and a tremor never lifts it', () => {
  // Raw values just inside the throttle's range (the dead zone is 0.04): each gives some throttle, so each is held.
  for (const value of [0.045, 0.06, 0.085]) {
    const lone = ctl('right', 6, 4)
    const r = rig([lone])
    r.m.read()
    lone.buttons[XR_BUTTON.trigger].value = value
    r.m.driving = true
    r.m.read()
    assert.equal(r.m.analog.throttle, 0, `${value} raw as it took the wheel: no throttle`)
  }
  // Held at a light pull, a finger's tremor around it (under the dead zone's width) gives nothing; a real pull past it
  // drives, a full one fully; let go, it counts from nothing again.
  const lone = ctl('right', 6, 4)
  const r = rig([lone], 11)
  r.m.read()
  lone.buttons[XR_BUTTON.trigger].value = 0.095
  r.m.driving = true
  r.m.read()
  for (const value of [0.095, 0.086, 0.07, 0.095, 0.105, 0.08, ...Array.from({ length: 12 }, () => 0.1)]) {
    lone.buttons[XR_BUTTON.trigger].value = value
    r.m.read()
    assert.equal(r.m.analog.throttle, 0, `a tremor to ${value}: still nothing`)
  }
  lone.buttons[XR_BUTTON.trigger].value = 0.6
  r.m.read()
  assert.ok(r.m.analog.throttle > 0.4 && r.m.analog.throttle < 0.6, `pulled on past it: some throttle (${r.m.analog.throttle})`)
  lone.buttons[XR_BUTTON.trigger].value = 1
  r.m.read()
  assert.ok(close(r.m.analog.throttle, 1), 'a full pull: full throttle')
  lone.buttons[XR_BUTTON.trigger].value = 0.03
  for (let k = 0; k * 11 <= XR_TRIGGER_LET_GO_MS + 11; k++) {
    r.m.read()
    assert.equal(r.m.analog.throttle, 0)
  }
  lone.buttons[XR_BUTTON.trigger].value = 0.3
  r.m.read()
  assert.ok(close(r.m.analog.throttle, (0.3 - 0.04) / 0.96, 1e-9), 'let go, then pulled: the plain throttle')
})

test('a worn trigger resting above the dead zone never creeps and still drives; nor does a finger lying on one', () => {
  for (const rest of [0.06, 0.08, 0.15]) {
    const lone = ctl('right', 6, 4)
    lone.buttons[XR_BUTTON.trigger].value = rest
    const r = rig([lone], 11)
    for (let k = 0; k < 3; k++) r.m.read() // on foot, resting (or a finger lying on it) at `rest`
    r.m.driving = true
    for (let k = 0; k < 90; k++) {
      r.m.read()
      assert.equal(r.m.analog.throttle, 0, `into the wheel resting at ${rest}, frame ${k}: nothing`)
    }
    lone.buttons[XR_BUTTON.trigger].value = 1
    r.m.read()
    assert.ok(close(r.m.analog.throttle, 1), `then pulled: full throttle (${r.m.analog.throttle})`)
    lone.buttons[XR_BUTTON.trigger].value = rest
    r.m.read()
    assert.equal(r.m.analog.throttle, 0, `back at its rest: nothing (${rest})`)
  }
  // The door opened with a full press, then the trigger springs back to a worn rest: nothing there, and it drives.
  const worn = ctl('right', 6, 4)
  worn.buttons[XR_BUTTON.trigger].value = 0.06
  const w = rig([worn])
  w.m.read()
  worn.buttons[XR_BUTTON.trigger].value = 1
  w.m.driving = true
  w.m.read()
  for (let k = 0; k < 30; k++) {
    worn.buttons[XR_BUTTON.trigger].value = k === 0 ? 0.5 : 0.06 + (k % 2) * 0.01
    w.tick(11)
    w.m.read()
    assert.equal(w.m.analog.throttle, 0, `sprung back from the press, frame ${k}: nothing`)
  }
  worn.buttons[XR_BUTTON.trigger].value = 1
  w.m.read()
  assert.ok(close(w.m.analog.throttle, 1), 'pulled again: full throttle')
  // A finger that has lain half way down a trigger since it woke on foot, taking the wheel there: nothing where it is.
  const half = ctl('right', 6, 4)
  half.buttons[XR_BUTTON.trigger].value = 0.3
  const h = rig([half])
  h.m.read()
  h.m.driving = true
  for (let k = 0; k < 4; k++) {
    h.m.read()
    assert.equal(h.m.analog.throttle, 0, `woke on foot at 0.3 and took the wheel there, frame ${k}: nothing`)
  }
  // A controller that wakes at the wheel with a finger resting lightly on its trigger: nothing where it is either.
  const woke = ctl('right', 6, 4)
  woke.buttons[XR_BUTTON.trigger].value = 0.085
  w.m.sources = [woke]
  for (let k = 0; k < 4; k++) {
    w.m.read()
    assert.equal(w.m.analog.throttle, 0, `woke at the wheel with a light pull, frame ${k}: nothing`)
  }
})

test('a hand sweeping round on one side through a blink keeps its speed (no crossing read from the lagging heading)', () => {
  const id = {}
  const d = new PinchDrag()
  d.start(id, 'grip', false, 0, P(0, -0.3))
  d.sample(id, 10, P(0, -0.3), HEAD)
  let t = 10
  const at = (deg: number, r: number) => P(r * Math.sin((deg * Math.PI) / 180), -0.3 - r * Math.cos((deg * Math.PI) / 180))
  d.sample(id, (t += 11), at(0, 0.07), HEAD)
  for (let k = 0; k < 20; k++) d.sample(id, (t += 11), at(0, 0.055), HEAD)
  // Round the right side at 5.5 cm, 0 to 155 degrees over 22 frames, frames 17 to 21 unseen.
  for (let k = 1; k <= 22; k++) d.sample(id, (t += 11), k >= 17 && k <= 21 ? null : at((155 * k) / 22, 0.055), HEAD)
  let walking = 0
  for (let k = 0; k < 90; k++) {
    d.sample(id, (t += 11), at(155, 0.055), HEAD)
    const o = createAnalog()
    if (d.read(o, false)) { walking++; assert.ok(close(Math.hypot(o.moveX, o.moveY), 0.5, 1e-6), `half speed kept (${o.moveX}, ${o.moveY})`) }
  }
  assert.ok(walking > 60, `walks on at half speed as when seen (${walking}/90)`)
})

test('a hand that crosses from one snap side to the other unseen snaps back the other way, as when seen', () => {
  const id = {}
  const d = new PinchDrag()
  d.start(id, 'grip', false, 0, P(0, -0.3))
  d.sample(id, 10, P(0, -0.3), HEAD)
  let t = 10, turns = ''
  const frame = (hand: XrPoint | null) => { d.sample(id, (t += 11), hand, HEAD); d.read(createAnalog(), false); const n = d.takeTurn(); if (n) turns += n > 0 ? 'R' : 'L' }
  for (let x = 0.02; x <= 0.1001; x += 0.02) frame(P(x, -0.3))
  for (let k = 0; k < 10; k++) frame(P(0.1, -0.3))
  for (let k = 0; k < 12; k++) frame(null)
  for (let k = 0; k < 10; k++) frame(P(-0.1, -0.3))
  assert.equal(turns, 'RL')
})

test('back from a blink a hand last seen in the dead zone takes the way it lies now outright', () => {
  const id = {}
  const d = new PinchDrag()
  d.start(id, 'grip', false, 0, P(0, -0.3))
  d.sample(id, 10, P(0, -0.3), HEAD)
  let t = 10
  d.sample(id, (t += 11), P(0.04, -0.3), HEAD) // engages, in the dead zone, heading right
  for (let k = 0; k < 10; k++) d.sample(id, (t += 11), P(0.02, -0.3), HEAD)
  for (let k = 0; k < 5; k++) d.sample(id, (t += 11), null, HEAD)
  d.sample(id, (t += 11), P(0, -0.45), HEAD) // straight ahead
  const o = createAnalog()
  assert.ok(d.read(o, false))
  assert.ok(Math.abs(o.moveX) < 1e-6 && close(o.moveY, 1, 1e-6), `straight ahead at once (${o.moveX}, ${o.moveY})`)
})

test('the point a trigger counts from is taken afresh at every car and every takeover, never kept from before', () => {
  // A worn trigger (resting at 0.06) drives one car, steps out, walks, and opens the next car's door with a press.
  const lone = ctl('none', 6, 4)
  lone.buttons[XR_BUTTON.trigger].value = 0.06
  const r = rig([lone], 11)
  r.m.driving = true
  for (let k = 0; k < 12; k++) r.m.read()
  lone.buttons[XR_BUTTON.trigger].value = 1
  r.m.read()
  assert.ok(close(r.m.analog.throttle, 1), 'the first car drives')
  lone.buttons[XR_BUTTON.trigger].value = 0.06
  r.m.read()
  r.m.driving = false
  for (let k = 0; k < 20; k++) r.m.read()
  lone.buttons[XR_BUTTON.trigger].value = 1
  r.m.read()
  r.m.driving = true
  for (const value of [1, 1, 0.8, 0.5, 0.3, 0.3]) {
    lone.buttons[XR_BUTTON.trigger].value = value
    r.m.read()
    assert.equal(r.m.analog.throttle, 0, `the next car, the door's press easing to ${value}: nothing`)
  }
  // A pair whose worn left trigger was taken in at the wheel, held hard as its partner leaves: nothing where it is.
  const left = ctl('left', 6, 4), right = ctl('right', 6, 4)
  left.buttons[XR_BUTTON.trigger].value = 0.06
  const p = rig([left, right])
  p.m.driving = true
  for (let k = 0; k < 10; k++) p.m.read()
  for (const value of [1, 0.6]) {
    left.buttons[XR_BUTTON.trigger].value = value
    p.m.sources = [left, right]
    p.m.read()
    p.m.sources = [left]
    for (let k = 0; k < 5; k++) {
      p.m.read()
      assert.equal(p.m.analog.throttle, 0, `held at ${value} as it takes on the throttle, frame ${k}: nothing`)
    }
    left.buttons[XR_BUTTON.trigger].value = 0
    p.m.read()
  }
})

test('a press held near the stop that wobbles is no lurch: the stretch past the eased point is at most twice the plain gain', () => {
  const lone = ctl('none', 6, 4)
  const r = rig([lone])
  r.m.nearCar = true
  down(lone, XR_BUTTON.trigger)
  r.m.read()
  r.m.nearCar = false
  r.m.driving = true
  r.m.read()
  const b = lone.buttons[XR_BUTTON.trigger]
  b.pressed = false
  for (const value of [0.95, 1, 1, 0.9, 0.97, 1]) {
    b.value = value
    r.m.read()
    const plain = (value - 0.04) / 0.96
    assert.ok(r.m.analog.throttle <= plain + 1e-9, `never more than the plain pull (${value}: ${r.m.analog.throttle})`)
    assert.ok(r.m.analog.throttle < 0.2, `a wobble near the stop gives little (${value}: ${r.m.analog.throttle})`)
  }
})

test('a jolt that dips a resting finger, even off the trigger for a moment, never lowers the point it counts from', () => {
  for (const rest of [0.15, 0.1, 0.06]) {
    const lone = ctl('none', 6, 4)
    lone.buttons[XR_BUTTON.trigger].value = rest
    const r = rig([lone])
    r.m.driving = true
    const frame = (value: number) => { lone.buttons[XR_BUTTON.trigger].value = value; r.tick(11); r.m.read(); return r.m.analog.throttle }
    for (let k = 0; k < 3; k++) assert.equal(frame(rest), 0, `a finger resting at ${rest} as it took the wheel: nothing`)
    for (const dip of [[0.05], [0.03, 0.02], [0.1, 0, 0.06, 0.03, 0, 0.01], [0, 0, 0, 0, 0, 0, 0, 0]]) {
      for (const v of dip) frame(Math.min(v, rest))
      for (let k = 0; k < 10; k++) assert.equal(frame(rest), 0, `rest ${rest}, after the jolt ${dip.join(' ')}: still nothing`)
    }
  }
  // A finger resting deeper than a jolt's margin is still kept from a dip within it.
  const lone = ctl('none', 6, 4)
  lone.buttons[XR_BUTTON.trigger].value = 0.3
  const r = rig([lone])
  r.m.driving = true
  const frame = (value: number) => { lone.buttons[XR_BUTTON.trigger].value = value; r.tick(11); r.m.read(); return r.m.analog.throttle }
  for (let k = 0; k < 3; k++) frame(0.3)
  frame(0.3 - XR_TRIGGER_JOLT + 0.01)
  assert.equal(frame(0.3), 0, 'a dip within the margin: nothing back at the rest')
  // Let go for longer than a jolt: it counts from nothing again.
  for (let k = 0; k * 11 <= XR_TRIGGER_LET_GO_MS + 11; k++) frame(0.02)
  assert.ok(close(frame(0.3), (0.3 - 0.04) / 0.96, 1e-9), 'let go, then pulled: the plain throttle')
})

test('a press eased back and pulled again drives from where it came to rest, soon after, and a pull is never taken for the rest', () => {
  const run = (path: number[]) => {
    const lone = ctl('none', 6, 4)
    lone.buttons[XR_BUTTON.trigger].value = 1
    const r = rig([lone])
    r.m.driving = true
    const out: number[] = []
    for (const v of path) { lone.buttons[XR_BUTTON.trigger].value = v; r.tick(11); r.m.read(); out.push(r.m.analog.throttle) }
    return out
  }
  const ramp = (from: number, to: number, frames: number) => Array.from({ length: frames }, (_, k) => from + ((to - from) * (k + 1)) / frames)
  const hold = (v: number, frames: number) => Array.from({ length: frames }, () => v)
  // Released over 66 ms to a worn rest, then pulled straight to the stop over 99 ms and held.
  let t = run([...hold(1, 2), ...ramp(1, 0.06, 6), ...ramp(0.06, 1, 9), ...hold(1, 30)])
  assert.ok(close(t[t.length - 1], 1), `released and pulled straight back: full throttle (${t[t.length - 1]})`)
  // Eased to 0.3 over 99 ms and held still for 165 ms, then a full pull.
  t = run([...ramp(1, 0.3, 9), ...hold(0.3, 15), ...ramp(0.3, 1, 5), ...hold(1, 30)])
  assert.ok(close(t[t.length - 1], 1), `eased, held, pulled: full throttle (${t[t.length - 1]})`)
  // Released to a resting finger at 0.1, rested 200 ms, then pulled to 0.6 and held: it drives for as long as it is held.
  t = run([...ramp(1, 0.1, 6), ...hold(0.1, 18), ...ramp(0.1, 0.6, 5), ...hold(0.6, 180)])
  const from = 0.1 + XR_TRIGGER_JOLT + 0.04
  const at = (0.6 - from) / (1 - from)
  for (const v of t.slice(-170)) assert.ok(close(v, at, 1e-9), `pulled to 0.6 from a 0.1 rest: ${at} throughout (${v})`)
  // A slow ease to 0.1 over 300 ms, then a pull to 0.5 held for a second.
  t = run([...ramp(1, 0.1, 27), ...ramp(0.1, 0.5, 5), ...hold(0.5, 90)])
  assert.ok(t.slice(-80).every((v) => close(v, (0.5 - from) / (1 - from), 1e-9)), `after a slow ease, a pull to 0.5 drives (${t[t.length - 1]})`)
})

test('a door press still travelling as the car is taken is followed to the stop: held there it gives nothing', () => {
  // Linear 150 ms presses; one with a reading served twice and one that dips 0.005 on the way; a 400 ms squeeze.
  const shapes: [string, number, (t: number) => number][] = [
    ['linear', 150, (t) => Math.min(1, t / 150)],
    ['a repeated reading', 150, (t) => Math.min(1, (t > 50 && t < 70 ? 50 : t) / 150)],
    ['a small dip', 150, (t) => Math.min(1, t / 150) - (t > 60 && t < 75 ? 0.005 : 0)],
    ['a slow squeeze', 400, (t) => { const x = Math.min(1, t / 400); return x * x * (3 - 2 * x) }],
  ]
  for (const [name, ms, shape] of shapes) for (const [hz, lag] of [[60, 1], [72, 2], [90, 1], [120, 2]] as const) {
    const lone = ctl('none', 6, 4)
    const r = rig([lone])
    const dt = 1000 / hz
    r.m.nearCar = true
    const b = lone.buttons[XR_BUTTON.trigger]
    let opened = -1
    const frames = Math.ceil(ms / dt)
    for (let k = 1; k <= frames + 30; k++) {
      b.value = shape(k * dt)
      b.pressed = b.value > 0.5
      r.tick(dt)
      // The engine sees the car taken `lag` frames after the press that opened it.
      if (opened >= 0 && k === opened + lag) r.m.driving = true
      const e = r.m.read()
      if (e === PAD_EDGE.interact && opened < 0) { opened = k; r.m.nearCar = false }
      if (r.m.driving) assert.equal(r.m.analog.throttle, 0, `${name}, ${hz} Hz, ${lag} frame(s) late, frame ${k} at ${b.value.toFixed(3)}: nothing`)
    }
    assert.ok(opened > 0 && r.m.driving)
  }
})

test('a press let go quickly and pulled straight back drives at once from about its rest', () => {
  for (const hz of [72, 90]) {
    for (const [rest, to] of [[0.1, 0.6], [0.06, 1]] as const) {
      const lone = ctl('none', 6, 4)
      lone.buttons[XR_BUTTON.trigger].value = 1
      const r = rig([lone])
      r.m.driving = true
      const dt = 1000 / hz
      const path = [1, 1, (1 + rest) / 2, rest, rest + (to - rest) / 3, rest + ((to - rest) * 2) / 3, ...Array.from({ length: 60 }, () => to)]
      let last = 0
      for (const v of path) { lone.buttons[XR_BUTTON.trigger].value = v; r.tick(dt); r.m.read(); last = r.m.analog.throttle }
      const from = rest + XR_TRIGGER_JOLT + 0.04
      const want = Math.min(1, (to - from) / (1 - from))
      assert.ok(close(last, want, 1e-9), `${hz} Hz, rest ${rest}, pulled to ${to}: ${want} (${last})`)
    }
  }
})

test('a press held part way that creeps or trembles stops being followed after a tenth of a second, so a pull then drives', () => {
  for (const wobble of [(k: number) => 0.001 * k, (k: number) => 0.01 * Math.sin(k * 1.3), (k: number) => (k % 2 ? 0.008 : -0.008)]) {
    const lone = ctl('none', 6, 4)
    const r = rig([lone], 11)
    r.m.nearCar = true
    const b = lone.buttons[XR_BUTTON.trigger]
    b.value = 0.7; b.pressed = true
    r.m.read()
    r.m.nearCar = false
    r.m.driving = true
    b.pressed = false
    for (let k = 0; k < 27; k++) { b.value = 0.7 + wobble(k); r.m.read() }
    for (let k = 1; k <= 6; k++) { b.value = 0.7 + (0.3 * k) / 6; r.m.read() }
    for (let k = 0; k < 30; k++) r.m.read()
    assert.ok(r.m.analog.throttle > 0.4, `held part way with a wobble, then pulled to the stop: it drives (${r.m.analog.throttle})`)
  }
})

// ── The wearer's menu, the snap angle, the pulses ─────────────────────────────────────────────────────────────────

test('the wearer\'s menu is asked for by the left lower face button; by a held press where no button is free; never by one held as the controller woke', () => {
  // A pair with face buttons: the left lower one, on foot and at the wheel, once a press, and no ping with it.
  const l = ctl('left', 6, 4), rt = ctl('right', 6, 4)
  const a = rig([l, rt])
  for (const driving of [false, true]) {
    a.m.driving = driving
    a.tick(100)
    assert.equal(a.tap(l, XR_BUTTON.primary), 0, 'no other duty')
    assert.equal(a.m.takeMenu(), XR_MENU_EDGE.toggle, driving ? 'at the wheel' : 'on foot')
    assert.equal(a.m.menuFrom, a.now(), 'pressed just now')
    assert.equal(a.m.takeMenu(), 0, 'taken once')
  }
  a.m.driving = false
  assert.equal(a.tap(rt, XR_BUTTON.primary), PAD_EDGE.ping, 'the right hand\'s still pings')
  assert.equal(a.m.takeMenu(), 0)
  // Held a while: where there is one controller its lower face button (which pings as it goes down), else the squeeze on foot.
  const held = (what: string, cs: Fake[], c: Fake, b: number, edge: number, driving = false) => {
    down(c, b, false)
    const r = rig(cs)
    r.m.driving = driving
    r.tick(50)
    down(c, b)
    const from = r.now()
    assert.equal(r.m.read(), edge, what)
    r.tick(XR_MENU_HOLD_MS - 1)
    r.m.read()
    assert.equal(r.m.takeMenu(), 0, `${what}: not before its time`)
    r.tick(1)
    r.m.read()
    assert.equal(r.m.takeMenu(), XR_MENU_EDGE.toggle, `${what}: asked`)
    assert.equal(r.m.menuFrom, from, `${what}: by a press that began then`)
    r.tick(5 * XR_MENU_HOLD_MS)
    r.m.read()
    assert.equal(r.m.takeMenu(), 0, `${what}: once a press`)
    down(c, b, false)
    r.m.read()
    down(c, b)
    r.m.read()
    r.tick(XR_MENU_HOLD_MS)
    r.m.read()
    assert.equal(r.m.takeMenu(), XR_MENU_EDGE.toggle, `${what}: again after it was let go`)
  }
  const one = ctl('none', 6, 4), bare = ctl('none', 4, 4), pad = ctl('right', 3, 2), wandL = ctl('left', 3, 2)
  held('a controller alone', [one], one, XR_BUTTON.primary, PAD_EDGE.ping)
  held('a controller alone, at the wheel', [one], one, XR_BUTTON.primary, PAD_EDGE.ping, true)
  held('alone with no face button', [bare], bare, XR_BUTTON.squeeze, 0)
  held('a touchpad alone', [pad], pad, XR_BUTTON.squeeze, 0)
  held('the left of a pair of touchpads', [wandL, ctl('right', 3, 2)], wandL, XR_BUTTON.squeeze, 0)
  // At the wheel the squeeze is the brake and the handbrake: never the menu, however long.
  for (const [c, cs] of [[bare, [bare]], [wandL, [wandL, ctl('right', 3, 2)]]] as [Fake, Fake[]][]) {
    for (const b of c.buttons) { b.pressed = false; b.value = 0 }
    const r = rig(cs)
    r.m.driving = true
    down(c, XR_BUTTON.squeeze)
    r.m.read()
    r.tick(10 * XR_MENU_HOLD_MS)
    r.m.read()
    assert.equal(r.m.takeMenu(), 0, 'a long brake is a brake')
  }
  // Down as it woke: no press.
  const woke = ctl('none', 6, 4)
  down(woke, XR_BUTTON.primary)
  const w = rig([woke])
  w.tick(10 * XR_MENU_HOLD_MS)
  w.m.read()
  assert.equal(w.m.takeMenu(), 0)
})

test('while the menu is up the controllers are its own: the stick moves the highlight, a trigger picks, the upper face button closes; nothing walks, turns, drives or opens a door, and nothing held as it closes acts', () => {
  const l = ctl('left', 6, 4), rt = ctl('right', 6, 4)
  const r = rig([l, rt])
  r.m.driving = true
  r.m.stopped = true
  r.m.menuUp = true
  l.axes[XR_AXIS.thumbY] = -0.5
  rt.axes[XR_AXIS.thumbY] = 1
  rt.axes[XR_AXIS.thumbX] = 0
  assert.equal(r.m.read(), 0)
  assert.ok(close(r.m.menuY, 1), `the stick pushed furthest, +y down: ${r.m.menuY}`)
  assert.equal(r.tap(rt, XR_BUTTON.trigger), 0)
  assert.equal(r.m.takeMenu(), XR_MENU_EDGE.pick)
  assert.equal(r.tap(l, XR_BUTTON.trigger), 0, 'the left trigger picks too, and does not ping')
  assert.equal(r.m.takeMenu(), XR_MENU_EDGE.pick)
  r.tick(100)
  assert.equal(r.tap(rt, XR_BUTTON.secondary), 0, 'the door button is no door')
  assert.equal(r.m.takeMenu(), XR_MENU_EDGE.toggle)
  assert.equal(r.m.menuFrom, r.now())
  // Everything held at once: the analog is at rest, the run latch untouched, no snap.
  for (const c of [l, rt]) for (const b of [XR_BUTTON.trigger, XR_BUTTON.squeeze, XR_BUTTON.thumbstick]) down(c, b)
  rt.axes[XR_AXIS.thumbX] = 1
  rt.axes[XR_AXIS.thumbY] = 0
  assert.equal(r.m.read(), PAD_EDGE.mute, 'the right stick\'s click still mutes the microphone, and nothing else gets through')
  const { throttle, brake, moveX, moveY, steer, run, handbrake } = r.m.analog
  assert.deepEqual({ throttle, brake, moveX, moveY, steer, run, handbrake }, { throttle: 0, brake: 0, moveX: 0, moveY: 0, steer: 0, run: false, handbrake: false })
  assert.equal(r.m.turn, 0)
  assert.equal(r.m.padSnap(1), 0, 'nor does a pad\'s stick turn')
  // It closes with all of that still held: the trigger that picked gives no throttle, the stick no snap, until let go.
  r.m.menuUp = false
  for (const b of [XR_BUTTON.squeeze, XR_BUTTON.thumbstick]) { down(l, b, false); down(rt, b, false) }
  down(l, XR_BUTTON.trigger, false)
  r.m.read()
  assert.equal(r.m.analog.throttle, 0, 'no lurch')
  assert.equal(r.m.menuY, 0)
  r.m.menuUp = true
  r.m.driving = false
  r.m.read()
  r.m.menuUp = false
  r.m.read()
  assert.equal(r.m.turn, 0, 'no snap out of the menu')
  assert.equal(r.m.padSnap(1), 0)
  rt.axes[XR_AXIS.thumbX] = 0
  r.m.read()
  r.m.padSnap(0)
  rt.axes[XR_AXIS.thumbX] = 1
  r.m.read()
  assert.ok(close(r.m.turn, XR_TURN.step), 'back through the middle, it turns')
  assert.ok(close(r.m.padSnap(1), XR_TURN.step))
  r.m.menuUp = true
  r.tap(l, XR_BUTTON.primary)
  r.m.reset()
  assert.equal(r.m.takeMenu(), 0, 'a session that ended leaves nothing asked')
})

test('what is held as the menu closes does nothing until it has been let go once: a stick, a thumb on a touchpad, a squeeze at a stand, a drawn pinch; a brake held at speed goes on braking', () => {
  // A pair's left stick, still down from moving the highlight; the right hand's trigger has just picked.
  for (const driving of [false, true]) {
    const l = ctl('left', 6, 4), r = rig([l, ctl('right', 6, 4)])
    Object.assign(r.m, { driving, stopped: true, menuUp: true })
    l.axes[XR_AXIS.thumbY] = 1; l.axes[XR_AXIS.thumbX] = 0.4
    r.m.read()
    assert.ok(r.m.menuY > 0.9)
    r.m.menuUp = false
    for (let i = 0; i < 40; i++) {
      r.m.read()
      const { moveX, moveY, steer } = r.m.analog
      assert.deepEqual([moveX, moveY, steer], [0, 0, 0], `${driving ? 'at the wheel' : 'on foot'}, read ${i}`)
    }
    // Never quite back to the middle (a worn stick), and pushed again: the wearer's own.
    l.axes[XR_AXIS.thumbX] = 0; l.axes[XR_AXIS.thumbY] = 0.3
    r.m.read()
    l.axes[XR_AXIS.thumbY] = 1
    r.m.read()
    assert.ok(r.m.analog.moveY < -0.9, 'pushed afresh')
  }
  // Touchpads: a thumb left lying at the rim neither walks nor runs, for a pair and for one alone.
  for (const hands of [['left', 'right'], ['none']] as ('left' | 'right' | 'none')[][]) {
    const cs = hands.map((h) => ctl(h, 3, 2)), r = rig(cs)
    r.m.menuUp = true
    touch(cs[0], 0, 0.95)
    r.m.read()
    r.m.menuUp = false
    r.m.read()
    assert.deepEqual([r.m.analog.moveY, r.m.analog.run], [0, false], hands.join(' and '))
    untouch(cs[0]); r.m.read()
    touch(cs[0], 0, 0.95); r.m.read()
    assert.ok(r.m.analog.moveY < -0.9 && r.m.analog.run, `${hands.join(' and ')}: laid down again, it walks and runs`)
  }
  // The squeeze that brakes: at a stand it is the reverse gear, so it waits; at speed the car goes on being braked.
  for (const hands of [['left', 'right'], ['none']] as ('left' | 'right' | 'none')[][]) for (const stopped of [true, false]) {
    const cs = hands.map((h) => ctl(h, 4, 4)), c = cs[cs.length - 1], r = rig(cs), what = `${hands.join(' and ')}, ${stopped ? 'standing' : 'rolling'}`
    Object.assign(r.m, { driving: true, stopped, menuUp: true })
    down(c, XR_BUTTON.squeeze)
    r.m.read()
    assert.equal(r.m.analog.brake, 0, `${what}: the menu's`)
    r.m.menuUp = false
    r.m.read()
    assert.equal(r.m.analog.brake, stopped ? 0 : 1, what)
    r.tick(3000); r.m.read()
    assert.equal(r.m.analog.brake, stopped ? 0 : 1, `${what}: however long`)
    down(c, XR_BUTTON.squeeze, false); r.m.read()
    down(c, XR_BUTTON.squeeze); r.m.read()
    assert.equal(r.m.analog.brake, 1, `${what}: squeezed afresh`)
  }
  // A pinch drawn while the other hand took the row: dropped once as the menu closes, and not before (a pinch takes rows too).
  const r = rig([]), d = r.m.pinches, a = {}, b = {}
  r.m.menuUp = true
  d.start(a, 'grip', false, 0, P(0, -0.3))
  d.sample(a, 10, P(0, -0.3), HEAD); d.sample(a, 20, P(0, -0.3 - PINCH.fullM), HEAD)
  d.start(b, 'grip', false, 20, P(0.2, -0.3))
  r.m.read()
  assert.equal(d.size, 2, 'held')
  assert.equal(d.end(b, 120, P(0.2, -0.3)), 'tap', 'the row is taken')
  r.m.menuUp = false
  r.m.read()
  assert.deepEqual([d.size, r.m.analog.moveX, r.m.analog.moveY], [0, 0, 0], 'and the drawn hand walks nobody')
  assert.equal(d.end(a, 200, P(0, -0.3)), 'none', 'nor taps')
  d.start(a, 'grip', false, 300, P(0, -0.3))
  d.sample(a, 310, P(0, -0.3), HEAD); d.sample(a, 320, P(0, -0.3 - PINCH.fullM), HEAD)
  r.m.read()
  assert.ok(r.m.analog.moveY > 0.4, 'a new one walks')
})

test('what waits to be let go waits for near rest, and a brake only at a stand', () => {
  const g = new LetGo()
  assert.deepEqual([g.moves(1), g.drives(1), g.brakes(1, true)], [true, true, true], 'nothing held back at first')
  g.hold()
  assert.deepEqual([g.moves(1), g.drives(1), g.brakes(1, true)], [false, false, false])
  assert.deepEqual([g.moves(STICK_REST), g.drives(STICK_REST), g.brakes(STICK_REST, true)], [false, false, false])
  assert.deepEqual([g.moves(STICK_REST - 0.01), g.drives(STICK_REST - 0.01), g.brakes(STICK_REST - 0.01, true)], [true, true, true], 'let go')
  assert.deepEqual([g.moves(1), g.drives(1), g.brakes(1, true)], [true, true, true], 'and used again')
  g.hold()
  assert.deepEqual([g.brakes(1, false), g.brakes(1, true)], [true, true], 'braking to a stand goes on as on any day')
  assert.equal(g.drives(1), false, 'each on its own')
})

test('a pinch goes the way the hand goes, whichever way in their room the wearer faced when the city put them in place: on foot, at the wheel, and for a snap', () => {
  const step = (m: XrMapper, id: object, room: number, right: number, ahead: number) => {
    // The hand moves `right` and `ahead` as the wearer has it; they face `room` in the headset's own space.
    const c = Math.cos(room), s = Math.sin(room), d = m.pinches
    d.start(id, 'grip', false, 0, P(0, -0.3))
    d.sample(id, 10, P(0, -0.3), HEAD)
    // A step to the right is (cos, -sin) there, one ahead (-sin, -cos).
    d.sample(id, 20, P(right * c - ahead * s, -0.3 - right * s - ahead * c), HEAD)
    m.read()
    const a = { ...m.analog, turn: m.turn }
    d.cancel(id)
    m.read()
    return a
  }
  for (const room of [0, 0.5, Math.PI / 2, 2.6, Math.PI, -Math.PI / 2, -0.8]) {
    const m = new XrMapper(() => 0), id = {}, what = `room ${room.toFixed(2)}`
    m.sources = []
    m.room = room
    const ahead = step(m, id, room, 0, PINCH.fullM)
    assert.ok(close(ahead.moveX, 0, 1e-6) && close(ahead.moveY, 1, 1e-6) && ahead.turn === 0, `${what}: ahead walks ahead, ${ahead.moveX}, ${ahead.moveY}`)
    const slant = step(m, id, room, 0.05, 0.12)
    assert.ok(close(Math.atan2(slant.moveX, slant.moveY), Math.atan2(0.05, 0.12), 1e-6), `${what}: aslant`)
    assert.ok(step(m, id, room, PINCH.turnM + 0.02, 0).turn > 0, `${what}: to the right turns right`)
    assert.ok(step(m, id, room, -PINCH.turnM - 0.02, 0).turn < 0, `${what}: to the left turns left`)
    m.driving = true
    const push = step(m, id, room, 0, PINCH.fullM), pull = step(m, id, room, 0, -PINCH.fullM), left = step(m, id, room, -0.09, 0)
    assert.ok(close(push.moveY, 1, 1e-6) && close(push.steer, 0, 1e-6), `${what}: a push drives`)
    assert.ok(close(pull.moveY, -1, 1e-6), `${what}: a pull brakes`)
    assert.ok(left.steer > 0.6 && close(left.moveY, 0, 1e-6), `${what}: to the left steers left`)
  }
  // A turn that is no number is none.
  const m = new XrMapper(() => 0)
  m.sources = []; m.room = Number.NaN
  assert.ok(close(step(m, {}, 0, 0, PINCH.fullM).moveY, 1, 1e-6))
  // Held through a drive and out of the car again: the head's way is taken afresh there, not kept from before.
  const k = new XrMapper(() => 0), id = {}
  k.sources = []
  k.headOffset = 1.5
  k.pinches.start(id, 'grip', false, 0, P(0, -0.3)); k.pinches.sample(id, 10, P(0, -0.3), HEAD); k.pinches.sample(id, 20, P(0, -0.3 - PINCH.fullM), HEAD)
  k.read()
  k.driving = true; k.read()
  k.driving = false; k.headOffset = 0; k.read()
  assert.ok(close(k.analog.moveY, 1, 1e-6), 'ahead')
})

test('a turn that may not be made yet is owed: every flick, a pad\'s and a pinch\'s too, in one turn as soon as it may be; none is left for a menu, a car or another session', () => {
  const c = ctl('right', 6, 4), r = rig([ctl('left', 6, 4), c])
  const flick = (way: number): number => { c.axes[XR_AXIS.thumbX] = way; r.m.read(); const t = r.m.turn; c.axes[XR_AXIS.thumbX] = 0; r.m.read(); return t + r.m.turn }
  assert.ok(close(flick(1), XR_TURN.step), 'at once where it may')
  r.m.mayTurn = false
  assert.equal(flick(1) + flick(1) + r.m.padSnap(1) + r.m.padSnap(0), 0)
  r.m.mayTurn = true
  r.m.read()
  assert.ok(close(r.m.turn, 3 * XR_TURN.step), 'two flicks and a pad\'s')
  r.m.read()
  assert.equal(r.m.turn, 0, 'once')
  // There and back again is no turn at all.
  r.m.mayTurn = false
  flick(1); flick(-1)
  r.m.mayTurn = true
  r.m.read()
  assert.ok(close(r.m.turn, 0))
  for (const [what, gone] of [
    ['the menu', () => { r.m.menuUp = true; r.m.read(); r.m.menuUp = false; r.m.read() }],
    ['a car', () => { r.m.driving = true; r.m.read(); r.m.driving = false }],
    ['the end', () => { r.m.reset() }],
  ] as const) {
    r.m.mayTurn = false
    flick(1)
    r.m.drag(0.9 * XR_TURN.step)
    gone()
    r.m.mayTurn = true
    r.m.drag(0.2 * XR_TURN.step)
    r.m.read()
    assert.equal(r.m.turn, 0, what)
    r.m.reset()
  }
})

test('the snap angle is the wearer\'s, for a stick, a touchpad\'s edge, a pad and a pinch; a broken one is the usual step', () => {
  const c = ctl('right', 6, 4), r = rig([ctl('left', 6, 4), c])
  const step = Math.PI / 12
  r.m.snapTo(step)
  c.axes[XR_AXIS.thumbX] = 1
  r.m.read()
  assert.ok(close(r.m.turn, step), 'a stick')
  assert.ok(close(r.m.padSnap(-1), -step), 'a pad')
  const wand = ctl('right', 3, 2), w = rig([ctl('left', 3, 2), wand])
  w.m.snapTo(step)
  touch(wand, 0.9, 0)
  down(wand, XR_BUTTON.touchpad)
  w.m.read()
  assert.ok(close(w.m.turn, step), 'a touchpad\'s edge')
  const id = {}, out = createAnalog()
  const d = w.m.pinches
  d.start(id, 'grip', false, 0, P(0, -0.3))
  d.sample(id, 10, P(0, -0.3), HEAD)
  d.sample(id, 20, P(PINCH.turnM + 0.02, -0.3), HEAD)
  d.read(out, false)
  assert.ok(close(d.takeTurn(), step), 'a pinch')
  for (const bad of [Number.NaN, 0, -1, Infinity]) {
    r.m.snapTo(bad)
    r.m.padSnap(0)
    assert.ok(close(r.m.padSnap(1), XR_TURN.step), `${bad}`)
  }
})

test('a refused door is felt at the wearer\'s own level: off sends nothing, alerts still says it', () => {
  const c = ctl('none', 6, 4)
  const pulses: number[] = []
  Object.assign(c.gamepad as object, { hapticActuators: [{ pulse: (v: number) => { pulses.push(v) } }] })
  const r = rig([c])
  r.m.driving = true
  r.m.stopped = false
  const refused = () => { pulses.length = 0; r.tick(1000); r.tap(c, XR_BUTTON.secondary); assert.equal(r.m.takeRefused(), true, 'said whatever the level'); return pulses.length }
  assert.equal(refused(), 1)
  r.m.haptics.level = 'alerts'
  assert.equal(refused(), 1)
  r.m.haptics.level = 'off'
  assert.equal(refused(), 0)
})

test('what to press, in words: for every shape, as a pair and alone, the press the words name does what they say it does', () => {
  /** The button a phrase names, on which of the controllers held, and whether it is held down. */
  const read = (phrase: string, name: ShapeName, cs: Fake[]): { c: Fake; b: number; long: boolean } => {
    const click = SHAPES[name][1] >= 4 ? XR_BUTTON.thumbstick : XR_BUTTON.touchpad
    const what: [RegExp, number][] = [[/\bupper\b/, XR_BUTTON.secondary], [/\blower\b/, XR_BUTTON.primary], [/\btrigger\b/, XR_BUTTON.trigger], [/\bsqueeze\b/, XR_BUTTON.squeeze], [/\btouchpad click\b/, XR_BUTTON.touchpad], [/\bstick click\b/, click]]
    const b = what.find(([re]) => re.test(phrase))
    assert.ok(b, `${name}: ${phrase}`)
    return { c: cs.length === 1 ? cs[0] : cs[/\bleft\b/.test(phrase) ? 0 : 1], b: b[1], long: /\bheld\b/.test(phrase) }
  }
  for (const name of Object.keys(SHAPES) as ShapeName[]) for (const hands of [['left', 'right'], ['none'], ['left'], ['right']] as ('left' | 'right' | 'none')[][]) {
    const said = `${name}, ${hands.join(' and ')}`
    const [buttons, axes] = SHAPES[name]
    const cs = hands.map((h) => ctl(h, buttons, axes)), r = rig(cs), w = r.m.words()
    assert.ok(Object.isFrozen(w) || w !== r.m.words(), `${said}: nobody's to change`)
    for (const [key, phrase] of Object.entries(w)) assert.match(phrase, /^[a-z ,]{3,30}$/, `${said}: ${key}, plain words`)
    if (cs.length === 1) assert.ok(!/\b(left|right)\b/.test(Object.values(w).join(' ')), `${said}: one hand is not told which`)
    /** Presses what the words name in this state; the edges of the game, and of the menu. */
    const press = (phrase: string, state: Partial<XrMapper>): [number, number] => {
      Object.assign(r.m, { driving: false, nearCar: false, stopped: true, ...state })
      for (const c of cs) for (const b of c.buttons) { b.pressed = false; b.value = 0 }
      r.m.read(); r.m.takeMenu()
      const { c, b, long } = read(phrase, name, cs)
      if (b >= c.buttons.length) assert.fail(`${said}: ${phrase} names a button that is not there`)
      down(c, b)
      let edges = r.m.read()
      if (long) { r.tick(XR_HOLD_OUT_MS + 1); edges |= r.m.read() }
      down(c, b, false)
      r.m.read()
      return [edges, r.m.takeMenu()]
    }
    assert.ok(press(w.enter, { nearCar: true })[0] & PAD_EDGE.interact, `${said}: into a car by ${w.enter}`)
    assert.ok(press(w.leave, { driving: true })[0] & PAD_EDGE.interact, `${said}: out of it by ${w.leave}`)
    assert.equal(press(w.menu, {})[1], XR_MENU_EDGE.toggle, `${said}: the menu by ${w.menu}`)
    // At the wheel the words name a press that opens it there too, or none, where none does.
    r.m.driving = true
    const there = r.m.words().menu
    if (there !== '') assert.equal(press(there, { driving: true })[1], XR_MENU_EDGE.toggle, `${said}: at the wheel by ${there}`)
    else for (const c of cs) for (let b = 0; b < c.buttons.length; b++) {
      for (const each of cs) for (const x of each.buttons) { x.pressed = false; x.value = 0 }
      r.m.read(); r.m.takeMenu()
      down(c, b); r.m.read(); r.tick(XR_HOLD_OUT_MS + 1); r.m.read(); down(c, b, false); r.m.read()
      assert.equal(r.m.takeMenu(), 0, `${said}: at the wheel nothing is named, and button ${b} opens nothing`)
    }
    r.m.driving = false
    for (const [phrase, pedal] of [[w.drive, 'throttle'], [w.brake, 'brake']] as const) {
      Object.assign(r.m, { driving: true, stopped: true })
      r.tick(2000); r.m.read(); r.tick(2000); r.m.read()
      const { c, b } = read(phrase, name, cs)
      if (b >= c.buttons.length) continue // a pointing controller with no squeeze has nothing to brake with but the drive let go
      down(c, b)
      r.m.read()
      assert.ok(r.m.analog[pedal] > 0.9, `${said}: ${pedal} by ${phrase}: ${r.m.analog[pedal]}`)
      down(c, b, false)
      r.m.read()
    }
  }
  // Hands, a gaze and a phone's screen have no buttons to name.
  const m = new XrMapper(() => 0)
  const hand: XrInputSourceLike = { handedness: 'left', targetRayMode: 'tracked-pointer', profiles: [], hand: {}, gripSpace: {} }
  const other = (targetRayMode: XrInputSourceLike['targetRayMode']) => ({ ...hand, hand: undefined, gripSpace: undefined, targetRayMode })
  for (const [list, enter, menu] of [
    [null, 'pinch', 'a still pinch, held'], [[], 'pinch', 'a still pinch, held'], [[hand], 'pinch', 'a still pinch, held'],
    [[other('transient-pointer')], 'pinch', 'a still pinch, held'], [[other('screen')], 'tap', 'long tap'], [[other('gaze')], 'press', 'long press'],
  ] as const) {
    m.sources = list as XrInputSourceLike[] | null
    const w = m.words()
    assert.deepEqual([w.enter, w.menu], [enter, menu])
    assert.equal(w.drive === '', enter !== 'pinch', 'only a pinch can be drawn to drive')
  }
})

test('a controller with a stick or a touchpad steers the menu, a pointer does not; under the menu a pad\'s stick is not turned by the head', () => {
  const hand: XrInputSourceLike = { handedness: 'left', targetRayMode: 'tracked-pointer', profiles: [], hand: {}, gripSpace: {} }
  const m = new XrMapper(() => 0)
  for (const [list, steers] of [[null, false], [[], false], [[hand], false], [[ctl('left', 3, 2)], true], [[hand, ctl('right', 6, 4)], true], [[hand], false]] as [XrInputSourceLike[] | null, boolean][]) {
    m.sources = list
    m.read()
    assert.equal(m.steers, steers, `${list?.length}`)
  }
  m.headOffset = Math.PI / 2
  const a = { moveX: 0, moveY: 1 }
  m.menuUp = true
  m.toHead(a)
  assert.deepEqual(a, { moveX: 0, moveY: 1 }, 'up is up on the menu, wherever the head has turned')
  m.menuUp = false
  m.toHead(a)
  assert.ok(close(a.moveX, -1) && close(a.moveY, 0), 'and where the head looks in the city')
})
