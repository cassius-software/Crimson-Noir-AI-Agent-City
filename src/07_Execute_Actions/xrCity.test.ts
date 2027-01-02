// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It runs the city's own frame for somebody who wears a headset: the real engine (its frame,
 * the wearer's hands, the rows of their menu, what the session's host is told), the real input, headset mapper, head and
 * words, over stand-ins for the rest: a realm that only writes down what it is sent, controllers and a head made of
 * numbers, a view that keeps what it was given to draw. A row that does nothing, a press that is swallowed and a word
 * that goes nowhere fail here; the tests of the parts cannot see them, and xrWiring.test.ts can only read the lines.
 * No headset has run any of this: UNCONFIRMED on real hardware.
 * What breaks if it is removed? 'Leave the headset' could do nothing, or an agent's question never reach whoever wears
 * it, with every other test green.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { PerspectiveCamera } from 'three/webgpu'
import { PAD } from '../04_Connect_Hardware/gamepad.ts'
import { HalBus } from '../04_Connect_Hardware/hal.ts'
import { Input } from '../04_Connect_Hardware/input.ts'
import type { XrInputSourceLike } from '../04_Connect_Hardware/web-hardware.d.ts'
import { PINCH, XR_BUTTON, XrMapper } from '../04_Connect_Hardware/xrInput.ts'
import { XR_PULSES, type XrPulseKind } from '../04_Connect_Hardware/xrHaptics.ts'
import { KIND } from './car.ts'
import { EYE_HEIGHT, HeadRig } from './head.ts'
import { HEADSET_NOTICE_SHORT } from './headsetNotice.ts'
import { MODES, POSE, RUN, WALK, type DriveControls, type FootControls } from './simProtocol.ts'
import { nextComfort, XR_COMFORT_DEFAULTS, XR_COMFORT_FIELDS, XR_FADE_BLACK, type XrComfort } from './xrComfort.ts'
import { menuRowAt, wearerMenu, XR_PACE } from './xrMenu.ts'
import type { XrHost } from './xrSession.ts'
import { menuPanel, type XrViewFrame } from './xrView.ts'
import { WEARER, XrWearer, type WearerQuestion } from './xrWearer.ts'

// Vite's own imports, for Node: the crowd's WGSL as text (crowdCompute.test.ts's hook), and the physics worker, which
// nothing here starts, as an empty class.
registerHooks({
  load(url, context, nextLoad) {
    if (url.endsWith('.wgsl?raw')) return { format: 'module', source: `export default ${JSON.stringify(readFileSync(fileURLToPath(url.slice(0, -'?raw'.length)), 'utf8'))}`, shortCircuit: true }
    if (url.includes('?worker')) return { format: 'module', source: 'export default class {}', shortCircuit: true }
    return nextLoad(url, context)
  },
})
const { Engine } = await import('./engine.ts')

/** One clock for the page, the pads and the frames, ms. */
let clock = 0
Object.defineProperty(performance, 'now', { value: () => clock, configurable: true })
const MS = 1000 / 72

const nothing = (): void => {}
class Page extends EventTarget { pointerLockElement: unknown = null; activeElement: unknown = null; visibilityState = 'visible'; exitPointerLock(): void {} }

type Hand = 'left' | 'right'
interface Button { pressed: boolean; touched: boolean; value: number }
const idle = (): Button => ({ pressed: false, touched: false, value: 0 })
/** A tracked controller with a stick and `faces` buttons for the thumb, and what its motor was asked to do. */
function controller(handedness: Hand, felt: string[], faces = 2) {
  const pulse = (strength: number, ms: number): Promise<boolean> => { felt.push(`${handedness} ${strength} ${ms}`); return Promise.resolve(true) }
  return {
    handedness, targetRayMode: 'tracked-pointer', profiles: ['generic-trigger-squeeze-thumbstick'],
    gamepad: { mapping: 'xr-standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 4 + faces }, idle), hapticActuators: [{ pulse }] },
  }
}
/** A pad as the browser lists it. */
const pad = () => ({ id: 'Some Wireless Controller (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', timestamp: 1, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, idle) })

/** What this file reaches of the engine, its private parts by name. */
interface Inside {
  frame(now: number): void
  xrHost(): XrHost
  toast(title: string, body: string): void
  askWearer(q: WearerQuestion | null): void
  setComfort(c: XrComfort): void
  setWearerMic(mic: 'live' | 'muted' | 'off'): void
  setMatrix(on: boolean): string
  debugSetHour(h: number): void
  cityKnobs(): { rain(on: boolean): void }
  xrCommand(arg: 'recentre'): string
  halt(reason: string): void
  onBeat: ((now: number) => void) | null
  captions: { lines(): object[]; clear(): void }
  readonly hours: number
  readonly matrixOn: boolean
  readonly captionsOn: boolean
  readonly comfort: XrComfort
  readonly errors: string[]
  netRoom: boolean
  readonly shops: object[]
  readonly homes: object[]
  readonly recorder: { state: { active: boolean } }
}

/** A city with two cars and one person, who can put a headset on. Its frames are the engine's own. */
class City {
  readonly e: Inside
  readonly host: XrHost
  readonly xi = new XrMapper(() => clock)
  readonly rig = new HeadRig()
  readonly input: Input
  /** A pad, for the wearer who has one and nothing else in their hands. */
  readonly pads: ReturnType<typeof pad>[] = []
  /** The head in the headset's own space. */
  readonly head = { x: 0, y: 1.62, z: 0, yaw: 0, pitch: 0, tracked: true }
  /** What the realm was sent, what the page was told and what the hands felt, in order. */
  readonly sent: string[] = []
  readonly told: string[] = []
  readonly felt: string[] = []
  readonly left = controller('left', this.felt)
  readonly right = controller('right', this.felt)
  readonly poses = new Float32Array(2 * POSE.stride)
  readonly st = { simTime: 0, poses: this.poses, driving: -1, drivings: [-1], avatar: { x: 0, z: 0, feetY: 0, speed: 0 }, haptics: { trigger: 0, limited: false, thump: false } }
  readonly contacts = { count: 0, update: nothing }
  /** What the frame asked of the body and the car. */
  readonly foot: FootControls = { x: 0, z: 0, heading: 0 } as FootControls
  readonly drive: DriveControls = { steer: 0, fwd: 0, back: 0, handbrake: false }
  private readonly session: { presenting: boolean; state: string }
  kept: XrComfort | null = null
  shown = { fade: 1 } as XrViewFrame
  /** The blackest the picture was since this was last put to 0. */
  black = 0
  /** Done before each frame: what a session does with its hands. */
  before: () => void = nothing

  constructor() {
    const g = globalThis as { document?: unknown; window?: unknown }
    g.document = new Page(); g.window = new EventTarget()
    this.input = new Input(new EventTarget() as HTMLCanvasElement, new HalBus({ navigator: { getGamepads: () => this.pads } }), () => clock)
    this.input.setXr(this.xi)
    // Far off, one parked and one with a driver.
    this.car(0, 500, MODES.indexOf('parked')).car(1, 600, MODES.indexOf('ai'))
    const camera = new PerspectiveCamera(), head = this.head
    const renderer = {
      toneMappingExposure: 1,
      xr: {
        getFrame: () => ({ getViewerPose: () => (head.tracked ? {} : null) }), getReferenceSpace: () => ({}), getCamera: () => ({ cameras: [] }),
        updateCamera: (c: PerspectiveCamera) => { if (head.tracked) { c.position.set(head.x, head.y, head.z); c.rotation.set(head.pitch, head.yaw, 0, 'YXZ') } c.updateMatrixWorld(true) },
      },
    }
    const xr = { presenting: false, state: 'off', floorless: false, refusal: null, exit: (): Promise<void> => { this.told.push('exit'); this.off(); return Promise.resolve() } }
    this.session = xr
    const say = (what: string) => (...rest: unknown[]): void => { this.told.push([what, ...rest].join(' ')) }
    this.e = Object.assign(Object.create(Engine.prototype) as object, {
      disposed: false, halted: false, lockReason: null, errors: [], toasts: [], toastId: 0, options: { dayMinutes: 1e9, post: true }, rendering: false, lastMs: -1, simTime: 0, hours: 9,
      clock: { push: nothing }, frameRate: { push: nothing }, gpu: { renderer }, world: { camera }, views: [{}], input: this.input, rig: this.rig, xrInput: this.xi, xr,
      wearer: new XrWearer(menuPanel), xrView: { begin: nothing, end: nothing, update: (f: XrViewFrame) => { this.shown = f; this.black = Math.max(this.black, f.fade) } }, xrShown: { camera, exposure: 1 },
      wearerMic: 'off', wearerPace: { walk: WALK, run: RUN }, felt: { atWheel: false, contacts: 0 }, gaze: { ox: 0, oy: 0, oz: 0, dx: 0, dy: 0, dz: -1 }, rainKept: false, matrixOn: false, marked: false,
      sim: { state: this.st, meta: { count: 2, kind: [KIND.sedan, KIND.sedan] }, pending: false, request: () => true, send: (m: { c: string }) => { this.sent.push(m.c) } },
      foot: this.foot, drive: this.drive, carPos: { x: 0, y: 0, z: 0 }, carRot: { x: 0, y: 0, z: 0, w: 1 }, carSeen: { speed: 0, at: 0 }, carHeading: 0, clockOwed: 0, clockSet: null, doorOwed: false,
      shops: [], homes: [], rooms: [], shopHere: -1, homeHere: -1, homeCard: null, drainNext: false, furnishHome: null, showroom: null, carShow: null, scriptedWalk: { x: 0, z: 0, until: -1 }, built: { dropOf: () => 0 },
      netClient: null, netRoom: false, netSent: {}, recorder: { state: { active: false } }, ghost: { on: false }, pulseUntil: 0, rewardAt: -1e9, rewardTaps: 0, hapticsOn: true, pendingDt: 0, trigger: { set: nothing }, pacer: null, robots: { panic: nothing }, netLetGo: nothing,
      captionsOn: true, captions: { lines: () => [], clear: nothing }, audio: { clock: 0, chime: say('chime'), dispose: nothing }, contactPulse: this.contacts, dissolve: { update: nothing }, cpuMs: 0, postMs: 0,
      // No business of a headset's: what is drawn and heard, and what a pad feels.
      applyTier: nothing, resize: nothing, rumble: nothing, lookAtOperator: nothing, contactNow: nothing, dissolveNow: nothing, netFrame: nothing, present: nothing, listen: nothing, pingAt: say('ping'), pingKindFor: () => 'go',
      onMute: say('mute'), onTalk: say('talk'), onPadUi: say('page'), onWorn: say('worn'), onDeed: say('deed'), onBeat: null, onBrowse: say('browse'), onHome: say('home'), onHalt: say('halt'),
      onComfort: (c: XrComfort) => { this.kept = c }, deed: say('deed'),
    }) as unknown as Inside
    this.host = this.e.xrHost()
    this.e.setComfort(XR_COMFORT_DEFAULTS)
  }

  /** Frames for `s` seconds, one at least. */
  run(s = 0): this {
    const until = clock + s * 1000
    do { clock += MS; this.st.simTime += MS / 1000; this.before(); this.e.frame(clock) } while (clock < until - 1e-6)
    return this
  }
  /** The headset goes on, and the city is seen. */
  on(sources: readonly unknown[] = this.pads.length > 0 ? [] : [this.left, this.right]): this {
    Object.assign(this.session, { presenting: true, state: 'vr' })
    this.xi.sources = sources as readonly XrInputSourceLike[]
    this.host.started('immersive-vr', 'opaque')
    this.host.looking!(true)
    this.run(1).told.length = 0
    return this
  }
  /** It has been on for a while: past the safety form, and the line on how the menu is opened. */
  wear(sources?: readonly unknown[]): this { return this.on(sources).run((WEARER.safetyMs + WEARER.hintMs) / 1000 + 2) }
  /** It goes off, as the session's end tells it. */
  off(): this {
    Object.assign(this.session, { presenting: false, state: 'off' })
    this.xi.sources = null
    this.host.ended()
    return this
  }

  /** A button held, or let go: a controller's, or the pad's. */
  hold(on: boolean, hand: Hand | 'pad', button: number): this {
    const b = (hand === 'pad' ? this.pads[0] : this[hand].gamepad).buttons[button]
    b.pressed = on; b.touched = on; b.value = on ? 1 : 0
    return this
  }
  press(hand: Hand | 'pad', button: number): this { return this.hold(true, hand, button).run().hold(false, hand, button).run() }
  /** One push of the stick that moves the light, and time for the light to follow. */
  push(way: number): this {
    const axes = this.pads.length > 0 ? this.pads[0].axes : this.right.gamepad.axes, i = this.pads.length > 0 ? 1 : 3
    axes[i] = way
    this.run()
    axes[i] = 0
    return this.run(0.4)
  }
  /** What a hand does in the city that needs nothing at hand: a ping. */
  ping(): this { return this.press('right', XR_BUTTON.primary) }
  menu(): this { return (this.pads.length > 0 ? this.press('pad', PAD.start) : this.press('left', XR_BUTTON.primary)).run(1) }
  pick(): this { return (this.pads.length > 0 ? this.press('pad', PAD.south) : this.press('right', XR_BUTTON.trigger)).run(1) }
  /** What is up as a menu, by its title, and the row that is lit. */
  title(): string | null { return this.shown.menu?.title ?? null }
  lit(): string | undefined { const m = this.shown.menu; return m?.rows[m.highlight]?.id }
  /** The row `id` of what is up, or of the wearer's own menu, found with the stick and taken. */
  take(id: string): this {
    if (!this.shown.menu) this.menu()
    for (let i = 0; i < 40 && this.lit() !== id; i++) this.push(i < 20 ? 1 : -1)
    assert.equal(this.lit(), id, 'the row is there and can be reached')
    return this.pick()
  }
  /** How steeply down from the eyes the row `id` of the menu stands, before a wearer who has not moved since it came up; null where it is not on show. */
  way(id: string): number | null {
    const rows = this.shown.menu!.rows, at = rows.findIndex((r) => r.id === id)
    const panel = menuPanel({ x: 0, y: this.head.y - WEARER.menuDrop, z: -WEARER.menuAhead, yaw: 0 }, rows.length)
    const meets = (dy: number): boolean => menuRowAt({ ox: 0, oy: this.head.y, oz: 0, dx: 0, dy, dz: -1 }, panel) === at
    for (let dy = 0.6; at >= 0 && dy > -0.8; dy -= 0.005) if (meets(dy) && meets(dy - 0.02)) return dy - 0.01
    return null
  }
  /** What the plate says. */
  words(): string { return (this.shown.plate?.rows ?? []).map((r) => r.text).join(' | ') }

  /** Car `i` at x (far off, beside the wearer or under them), standing. */
  car(i: number, x: number, mode?: number): this {
    const o = i * POSE.stride
    this.poses[o + POSE.x] = x; this.poses[o + POSE.qw] = 1
    if (mode !== undefined) this.poses[o + POSE.mode] = mode
    return this
  }
  /** The wearer takes the wheel of car 0, where it stands, at `v` metres a second to the side. */
  sit(v = 0): this {
    Object.assign(this.st, { driving: 0, drivings: [0] })
    this.car(0, this.poses[POSE.x], MODES.indexOf('player'))
    this.poses[POSE.speed] = v; this.poses[POSE.vx] = v
    this.before = () => { this.poses[POSE.x] += (v * MS) / 1000 }
    return this.run(1.5)
  }
  /** How often each hand was given the pulse of `kind` since `from` (the length of `felt` then). */
  pulses(kind: XrPulseKind, from = 0): { left: number; right: number } {
    const p = XR_PULSES[kind], of = (h: Hand): number => this.felt.slice(from).filter((f) => f === `${h} ${p.strength} ${p.ms}`).length
    return { left: of('left'), right: of('right') }
  }
}

const near = (a: number, b: number, by = 1e-3): boolean => Math.abs(a - b) < by
/** The shortest way round from one angle to another. */
const turned = (from: number, to: number): number => Math.atan2(Math.sin(to - from), Math.cos(to - from))

test('every row of the wearer\'s menu does what it says, in the city', () => {
  const c = new City().wear(), tried = new Set<string>()
  const take = (id: string): void => { tried.add(id); c.take(id) }
  assert.equal(c.menu().lit(), 'resume')
  assert.equal(c.push(1).lit(), 'leave', 'a stick held down goes down')
  take('resume')
  assert.equal(c.title(), null, 'Resume: the menu goes')

  // The body comes round to where they look, and the view does not go round with it.
  c.head.yaw = 1.1
  c.run(0.5)
  const view = c.rig.pose.yaw, body = c.input.yaw
  assert.ok(near(turned(body, view), 1.1), 'they look aside')
  take('recentre')
  assert.ok(near(turned(view, c.input.yaw), 0) && near(turned(view, c.rig.pose.yaw), 0))

  for (const on of [false, true]) { take('captions'); assert.equal(c.e.captionsOn, on) }
  c.e.setWearerMic('live')
  take('mic')
  assert.equal(c.told.at(-1), 'mute', 'the page turns the microphone')
  for (const field of XR_COMFORT_FIELDS) {
    const want = nextComfort(c.e.comfort, field)
    take(field)
    assert.deepEqual([c.e.comfort, c.kept], [want, want], `${field}: another choice, and the page keeps it`)
  }
  const hour = c.e.hours
  take('clockForward')
  assert.ok(near(c.e.hours, hour + 1))
  take('clockBack')
  take('clockBack')
  assert.ok(near(c.e.hours, hour - 1))
  take('safety')
  assert.equal(c.title(), null)
  assert.ok(c.words().startsWith(HEADSET_NOTICE_SHORT[0]), 'the short safety form again')
  c.run(WEARER.safetyMs / 1000)
  take('leave')
  assert.deepEqual(c.told.slice(-2), ['exit', 'worn false'], 'the session is over, and the page knows')
  assert.equal(c.rig.headset, false)

  const all = wearerMenu({ comfort: XR_COMFORT_FIELDS.map((id) => ({ id, label: '', value: '' })), captions: true, mic: 'live', driving: false, clock: null })
  assert.deepEqual([...tried].sort(), all.map((r) => r.id).sort(), 'a new row needs a line here')
})

test('a setting is in force at once', () => {
  const c = new City().wear()
  const turn = (): number => {
    const was = c.input.yaw
    c.right.gamepad.axes[2] = 1
    c.run()
    c.right.gamepad.axes[2] = 0
    c.run(0.5)
    return (-turned(was, c.input.yaw) * 180) / Math.PI
  }
  const pace = (): number => {
    c.left.gamepad.axes[3] = -1
    const v = Math.hypot(c.run(0.1).foot.x, c.foot.z)
    c.left.gamepad.axes[3] = 0
    c.run(0.1)
    return v
  }
  assert.ok(near(turn(), 30))
  c.take('snapDeg').menu()
  assert.ok(near(turn(), 45), 'the angle of a turn')

  assert.ok(near(pace(), 1.4))
  c.take('walk').menu()
  assert.ok(near(pace(), 2), 'the walk')
  c.press('left', XR_BUTTON.thumbstick)
  assert.ok(near(pace(), 2.8))
  c.take('run').menu()
  assert.ok(near(pace(), 5.2), 'the run')

  c.black = 0
  turn()
  assert.equal(c.black, 0)
  c.take('snapFade').menu()
  turn()
  assert.equal(c.black, 1, 'the black over a turn')
  c.run(1).black = 0
  c.take('fade').menu()
  c.car(0, 1).sit()
  assert.equal(c.black, 0, 'no black over a seat taken')

  assert.ok(c.rig.ride)
  c.take('ride')
  assert.ok(!c.rig.ride)
  c.take('vibration')
  const felt = c.felt.length
  c.push(1).menu()
  assert.equal(c.felt.length, felt, 'and nothing felt')

  // Low in a chair the city lifts them to the body's own eyes; Standing lets them see from their own.
  const low = new City()
  low.head.y = 1.2
  low.wear()
  assert.ok(near(low.rig.pose.y, EYE_HEIGHT, 0.02))
  low.take('posture').run(2)
  assert.equal(low.e.comfort.posture, 'standing')
  assert.ok(near(low.rig.pose.y, 1.2, 0.02))
})

test('an agent\'s question reaches whoever wears the headset, and their answer the agent', () => {
  const c = new City(), answers: boolean[] = []
  const ask = (): City => {
    c.e.askWearer({ title: 'Allow this?', body: 'Rosa wants to put up a wall at block 12.', settle: (yes) => { answers.push(yes) } })
    return c.run(1)
  }
  // Asked before anybody had it on: it waits for them, and for the safety form to be read.
  ask().on()
  assert.equal(c.title(), null)
  c.run(WEARER.safetyMs / 1000 + 1)
  assert.deepEqual([c.title(), c.lit()], ['Allow this?', 'refuse'])
  assert.match(c.words(), /Rosa wants to put up a wall at block 12\./)
  c.pick()
  assert.deepEqual([answers, c.title()], [[false], null])
  ask().take('allow')
  assert.deepEqual(answers, [false, true])
  ask().press('left', XR_BUTTON.primary)
  assert.deepEqual(answers, [false, true, false], 'sent away with the menu\'s button: refused')
  c.run(1)
  // Answered or withdrawn on the page: nothing is left to answer, and the press is the city's again.
  ask()
  c.e.askWearer(null)
  c.run(1)
  assert.equal(c.title(), null)
  c.pick()
  assert.equal(answers.length, 3)
  assert.deepEqual([c.sent, c.told], [[], []], 'and none of the answers was a press in the city')
  c.ping()
  assert.equal(c.told.at(-1), 'ping go')
})

test('what the page says reaches the wearer: a toast, a caption, the door at hand, the speed at the wheel', () => {
  const c = new City().wear()
  c.e.toast('Parcel', 'Delivered to your door.')
  assert.match(c.run(0.5).words(), /Parcel.*Delivered to your door\./)
  assert.deepEqual(c.pulses('notice'), { left: 1, right: 1 }, 'and is felt, once')
  c.e.captions.lines = () => [{ text: 'A horn', arrow: '\u2190', word: 'left', metres: 12 }]
  assert.match(c.run(1).words(), /\u2190 A horn \u00b7 left, 12 m/)
  c.car(0, 1.5).run(1)
  assert.match(c.words(), /Enter the car: upper right button( \||$)/)
  for (const [mic, says] of [['live', /Microphone live/], ['muted', /Microphone muted/]] as const) {
    c.e.setWearerMic(mic)
    assert.match(c.run(1).words(), says, 'whether they are heard')
  }
  c.press('right', XR_BUTTON.secondary)
  assert.deepEqual(c.sent, ['interact'], 'the door')
  c.sit()
  for (const [v, says] of [[5, /^18 km\/h +D/], [10, /^36 km\/h +D/], [0, /^0 km\/h +N/], [-2, /^7 km\/h +R/]] as const) {
    c.poses[POSE.speed] = v
    assert.match(c.run(1).shown.dash?.text ?? '', says)
  }
})

test('out of a car that stands, and not out of one that moves', () => {
  const c = new City().wear()
  c.car(0, 1).sit(8).felt.length = 0
  c.press('right', XR_BUTTON.secondary)
  assert.match(c.run(0.5).words(), /Headset.*Stop the car to step out/)
  assert.deepEqual([c.sent, c.told.at(-1), c.pulses('refused')], [[], 'chime refused step out', { left: 0, right: 1 }], 'said, heard, and felt in the hand that asked')
  c.sit(0).press('right', XR_BUTTON.secondary)
  assert.deepEqual(c.sent, ['interact'])
})

test('a press that would do nothing is answered, on the plate and in the hand', () => {
  const c = new City().wear(), says = (what: RegExp): void => {
    assert.match(c.run(0.5).words(), what)
    assert.deepEqual(c.pulses('refused'), { left: 1, right: 1 })
    c.felt.length = 0
    c.run(8)
  }
  c.press('right', XR_BUTTON.secondary)
  says(/Door.*None in reach\./)
  c.input.press('talk')
  c.run()
  says(/Talk.*Not in the headset yet\./)
  // A shop's catalogue and a home's card are the page's.
  const room = { cx: 0, cz: 0, side: 0, home: 0, sky: null }
  c.e.shops.push(room)
  c.press('right', XR_BUTTON.secondary)
  assert.match(c.run(0.5).words(), /Shop.*Its catalogue opens on the page, not in the headset\./)
  c.e.shops.length = 0
  c.run(8).e.homes.push(room)
  c.press('right', XR_BUTTON.secondary)
  assert.match(c.run(0.5).words(), /Home.*Its card opens on the page, not in the headset\./)
  c.e.homes.length = 0
  c.run(8).felt.length = 0
  // A door that is there is no such press.
  c.car(0, 1.5).press('right', XR_BUTTON.secondary).run(0.5)
  assert.doesNotMatch(c.words(), /None in reach/)
  assert.deepEqual(c.pulses('refused'), { left: 0, right: 0 })
  // The on-screen keys, which a pad asks for.
  const held = new City()
  held.pads.push(pad())
  held.wear().press('pad', PAD.select)
  assert.match(held.run(0.5).words(), /Keys.*They open on the page, not in the headset\./)
})

test('with nothing but a pad the wearer has the words, the menu, its rows and the city', () => {
  const c = new City()
  c.pads.push(pad())
  c.on().run(WEARER.safetyMs / 1000 + 1)
  assert.match(c.words(), /Menu: the .* button/)
  assert.equal(c.menu().push(1).lit(), 'leave', 'its stick held down goes down too')
  c.take('clockForward')
  assert.ok(near(c.e.hours, 10))
  c.take('resume')
  assert.equal(c.title(), null)
  c.car(0, 1.5).run(0.6)
  assert.match(c.words(), /Enter the car: /)
  assert.deepEqual(c.sent, [])
  c.press('pad', PAD.south)
  assert.deepEqual(c.sent, ['interact'])
})

test('while the menu is up the body stands, the car is braked, and no press reaches the city', () => {
  const c = new City().wear()
  c.left.gamepad.axes[3] = -1
  c.run(0.1)
  assert.ok(c.foot.z < -1)
  c.menu()
  assert.deepEqual([c.foot.x, c.foot.z], [0, 0])
  c.ping().press('right', XR_BUTTON.squeeze)
  c.left.gamepad.axes[3] = 0
  assert.equal(c.run(1).title(), 'Headset menu')
  c.press('right', XR_BUTTON.secondary).run(1)
  assert.equal(c.title(), null, 'the upper button puts it away')
  assert.deepEqual([c.sent, c.told], [[], []], 'and opens no door')
  // A key pressed in the frame that it comes up, while it is up, and in the one that it goes.
  c.input.press('ping')
  c.menu()
  c.input.press('ping')
  c.run(1).input.press('ping')
  c.press('left', XR_BUTTON.primary).run(1)
  assert.deepEqual([c.title(), c.told], [null, []])
  c.input.press('ping')
  c.run()
  assert.deepEqual(c.told, ['ping go'], 'and one after that is the city\'s')

  c.car(0, 1).sit(8)
  c.hold(true, 'right', XR_BUTTON.trigger).run(0.2)
  assert.ok(c.drive.fwd > 0.9 && c.drive.back === 0)
  c.hold(true, 'left', XR_BUTTON.primary).run()
  assert.ok(c.drive.fwd === 0 && c.drive.back > 0.3, 'at the wheel it brakes')
  c.hold(false, 'left', XR_BUTTON.primary).run(1)
  assert.equal(c.title(), 'Headset menu')
  c.press('left', XR_BUTTON.primary).run(1)
  assert.equal(c.title(), null)
  assert.equal(c.drive.fwd, 0, 'the trigger that was held all the while is not the throttle again')
  c.hold(false, 'right', XR_BUTTON.trigger).run(0.1).hold(true, 'right', XR_BUTTON.trigger).run(0.2)
  assert.ok(c.drive.fwd > 0.9, 'until it was let go')
})

test('bare hands: a pinch on a row takes it, one in the city pings or opens a door, and none steps out at speed', () => {
  const c = new City(), hand = { handedness: 'right', targetRayMode: 'tracked-pointer', profiles: ['generic-hand'], hand: {} } as unknown as XrInputSourceLike
  c.wear([hand])
  c.host.select(hand, null)
  c.run()
  assert.equal(c.told.at(-1), 'ping go')
  c.car(0, 1.5).run()
  c.host.select(hand, null)
  c.run()
  assert.deepEqual(c.sent, ['interact'])

  // Their menu, held out by a still pinch. A headset that says where the eyes were as they pinched: that row.
  const menu = (): City => { c.host.menu!(hand, clock); return c.run(1) }
  const pinch = (id: string): boolean => {
    const dy = c.way(id)
    if (dy !== null) { c.host.select(hand, { ox: 0, oy: c.head.y, oz: 0, dx: 0, dy, dz: -1 }); c.run(1) }
    return dy !== null
  }
  menu()
  for (let i = 0; i < 4 && !pinch('clockForward'); i++) assert.ok(pinch('moreBelow'), 'and so the page is turned')
  assert.ok(near(c.e.hours, 10))
  for (let i = 0; i < 4 && !pinch('resume'); i++) assert.ok(pinch('moreAbove'))
  assert.equal(c.title(), null)
  // One that does not say: the row their head is turned to, once it lights; a pinch just before that waits for it.
  const look = (id: string): City => { c.head.pitch = Math.atan(c.way(id)!); return c }
  menu()
  assert.equal(look('captions').run(0.4).lit(), 'captions')
  c.host.select(hand, null)
  c.run(1)
  assert.equal(c.e.captionsOn, false)
  look('mic').run(0.05).host.select(hand, null)
  c.run(1)
  assert.equal(c.told.at(-1), 'mute')
  c.head.pitch = 0

  c.sit(8)
  c.sent.length = 0
  c.host.select(hand, null)
  assert.match(c.run(0.5).words(), /Headset.*Stop the car to step out/)
  assert.deepEqual([c.sent, c.told.at(-1)], [[], 'chime refused step out'])
})

test('a drawn pinch goes where the wearer looks, whichever way they faced as the city was put round them', () => {
  for (const yaw of [0, 1.2, -2.5]) {
    const c = new City(), id = {}, at = { x: 0.2, y: 1.2, z: -0.3 }
    c.head.yaw = yaw
    c.wear([{ handedness: 'right', targetRayMode: 'tracked-pointer', profiles: ['generic-hand'], hand: {} }])
    c.xi.pinches.start(id, 'grip', false, clock, { ...at })
    c.before = () => c.xi.pinches.sample(id, clock, { ...at }, { x: 0, y: 1.5, z: 0 })
    c.run()
    // Drawn a full reach the way the head faces, in the headset's own space.
    at.x -= Math.sin(yaw) * (PINCH.fullM + 0.02)
    at.z -= Math.cos(yaw) * (PINCH.fullM + 0.02)
    c.run(1)
    const ahead = c.rig.pose.yaw
    assert.ok(near(c.foot.x, -Math.sin(ahead) * 1.4, 0.01) && near(c.foot.z, -Math.cos(ahead) * 1.4, 0.01), `faced ${yaw}: (${c.foot.x}, ${c.foot.z})`)
    // Their headset's own recentre: the space is another, and the hand has to pinch afresh.
    c.host.recentred!()
    c.run(0.5)
    assert.deepEqual([c.foot.x, c.foot.z], [0, 0])
  }
})

test('the body goes after a wearer who has walked in their own room, unless its place is sent or saved, or nobody has the headset on', () => {
  const c = new City().wear()
  const goes = (): number => { const f = c.run(0.1).foot; return Math.hypot(f.x, f.z) }
  assert.equal(goes(), 0)
  c.head.x = 0.4
  assert.ok(goes() > 1)
  c.host.looking!(false)
  assert.equal(goes(), 0)
  c.host.looking!(true)
  assert.ok(goes() > 1)
  for (const on of [(is: boolean) => { c.e.netRoom = is }, (is: boolean) => { c.e.recorder.state.active = is }]) {
    on(true)
    assert.equal(goes(), 0, 'what a headset measures of a person is not sent and not saved')
    c.head.yaw = 1
    c.run(0.1)
    const body = c.input.yaw
    assert.equal(c.e.xrCommand('recentre'), 'recentred')
    assert.equal(c.input.yaw, body, 'nor the way they face')
    c.run(1)
    assert.ok(near(turned(body, c.rig.pose.yaw), 0), 'the view comes round to the body instead')
    on(false)
    c.head.yaw = 0
    c.head.x += 0.4
    assert.ok(goes() > 1)
  }
})

test('nobody is put anywhere before the headset has said where the head is', () => {
  const c = new City()
  assert.match(c.e.xrCommand('recentre'), /^off/)
  c.head.tracked = false
  c.on()
  const body = c.input.yaw
  assert.match(c.e.xrCommand('recentre'), /^not yet/)
  assert.equal(c.input.yaw, body)
  c.head.tracked = true
  assert.equal(c.run(0.1).e.xrCommand('recentre'), 'recentred')
})

test('an hour for every press, and never a light that flashes', () => {
  const c = new City().wear(), when: number[] = []
  const watch = (frames: () => void): void => {
    let hour = c.e.hours
    const beat = c.e.onBeat
    c.e.onBeat = () => { if (!near(c.e.hours, hour, 0.5)) { when.push(clock); hour = c.e.hours } }
    frames()
    c.e.onBeat = beat
  }
  watch(() => { for (let i = 0; i < 20; i++) { c.input.press('timeForward'); c.run(0.05) } c.run(2) })
  assert.ok(near(c.e.hours, (9 + 20) % 24), 'every hour that was asked for')
  assert.match(c.words(), /Clock/, 'and said')
  const fromKeys = when.length
  c.menu()
  while (c.lit() !== 'clockBack') c.push(1)
  watch(() => { for (let i = 0; i < 12; i++) c.press('right', XR_BUTTON.trigger).run(WEARER.againMs / 1000) ; c.run(2) })
  assert.ok(near(c.e.hours, (9 + 20 - 12) % 24))
  assert.ok(when.length > fromKeys + 3 && fromKeys > 3)
  for (const t of when) assert.ok(when.filter((u) => u >= t && u <= t + XR_PACE.spanMs).length <= XR_PACE.changes, 'three changes in a second, no more')
  // A stick flicked eight times a second: the first turns at once, none is lost, and the whole view is another one no
  // more than three times in any second.
  c.press('left', XR_BUTTON.primary).run(1)
  const turns: number[] = [], from = c.input.yaw
  for (let i = 0; i < 72 * 3; i++) {
    const was = c.input.yaw
    c.right.gamepad.axes[2] = i < 144 && i % 9 < 4 ? 1 : 0
    c.run()
    if (c.input.yaw !== was) turns.push(clock)
    if (i === 0) assert.equal(turns.length, 1)
  }
  assert.ok(near(from - c.input.yaw, (16 * Math.PI) / 6), 'sixteen turns of 30 degrees')
  assert.ok(turns.length >= 6)
  for (const t of turns) assert.ok(turns.filter((u) => u >= t && u <= t + XR_PACE.spanMs).length <= XR_PACE.changes)
  // On the page, when they are back there, nothing holds the light.
  c.off().run()
  for (let i = 1; i <= 5; i++) { c.input.press('timeForward'); c.run(); assert.ok(near(c.e.hours, 17 + i)) }
})

test('a car\'s door pressed again and again moves the view no more often than the flash rule allows, and a press that waits is not lost', () => {
  for (const fade of [true, false]) {
    const c = new City().wear()
    if (!fade) c.take('fade').menu()
    // The realm answers a frame later: into the car that stands beside them, and out of it again.
    c.car(0, 1, MODES.indexOf('parked')).run(1)
    let answered = 0
    c.sent.length = 0
    c.before = () => {
      if (answered >= c.sent.length) return
      answered = c.sent.length
      const to = c.st.driving < 0 ? 0 : -1
      Object.assign(c.st, { driving: to, drivings: [to] })
      c.car(0, 1, MODES.indexOf(to < 0 ? 'parked' : 'player'))
    }
    // The seat is a metre from where they stood: the view is here, or there.
    const seen: number[] = [], dips: number[] = []
    let was = c.rig.pose.x, dark = false
    for (let k = 0; k < 72 * 5; k++) {
      c.hold(k < 288 && k % 9 < 4, 'right', XR_BUTTON.secondary).run()
      if (k === 0) assert.deepEqual(c.sent, ['interact'], 'the first is taken at once')
      const black = c.shown.fade >= XR_FADE_BLACK
      if (black && !dark) dips.push(clock)
      if (!near(c.rig.pose.x, was) && !black) seen.push(clock)
      was = c.rig.pose.x; dark = black
    }
    assert.ok(seen.length > 6, `${seen.length} seen, ${dips.length} hidden`)
    assert.deepEqual([dips.length > 2, c.sent.length < 32], [fade, true])
    for (const t of seen) assert.ok(seen.filter((u) => u >= t && u <= t + XR_PACE.spanMs).length <= XR_PACE.changes, 'three in a second')
    for (const [i, t] of dips.entries()) assert.ok(i === 0 || t - dips[i - 1] > 1000)
  }
  // Three turns in the last second hold no door whose jump black can hide.
  const quick = new City().wear()
  quick.car(0, 1, MODES.indexOf('parked')).run(1).sent.length = 0
  for (let i = 0; i < 3; i++) { quick.right.gamepad.axes[2] = 1; quick.run(); quick.right.gamepad.axes[2] = 0; quick.run(i < 2 ? 0.34 : 0) }
  quick.press('right', XR_BUTTON.secondary)
  assert.deepEqual(quick.sent, ['interact'])
  // With no car there the one press has one answer, however long it waited for it.
  const c = new City().wear().take('fade').menu(), from = c.felt.length
  const spin = (): void => { for (let i = 0; i < 3; i++) { c.right.gamepad.axes[2] = 1; c.run(); c.right.gamepad.axes[2] = 0; c.run(i < 2 ? 0.34 : 0) } }
  spin()
  c.press('right', XR_BUTTON.secondary)
  assert.equal(c.pulses('refused', from).right, 0, 'three turns in this second: it waits')
  assert.match(c.run(1.5).words(), /Door.*None in reach/)
  assert.equal(c.pulses('refused', from).right, 1)
  // Nor does one that waited as the menu came up open a door behind it, or after it.
  c.car(0, 1, MODES.indexOf('parked')).run(1)
  spin()
  c.sent.length = 0
  c.press('right', XR_BUTTON.secondary).menu()
  c.run(1).press('left', XR_BUTTON.primary).run(1)
  assert.deepEqual([c.title(), c.sent], [null, []])
  // Nor for whoever wears it next.
  spin()
  c.press('right', XR_BUTTON.secondary)
  c.off().on().run(1)
  assert.deepEqual(c.sent, [])
})

test('a script that sets the clock and a room that moves the wearer, both in every frame, show them no more than three changes in any second and keep them from no way out; and when it is over all is as it was asked to be', () => {
  for (const fade of [true, false]) {
    const c = new City().wear(), seen: number[] = []
    if (!fade) c.take('fade').menu()
    let k = 0, hour = c.e.hours, x = c.rig.pose.x, stir = true
    c.before = () => {
      // What the last frame showed, and then the next thing that is done to them.
      if (!c.rig.headset) return
      if ((!near(c.e.hours, hour) || !near(c.rig.pose.x, x)) && c.shown.fade < XR_FADE_BLACK) seen.push(clock)
      hour = c.e.hours; x = c.rig.pose.x
      if (!stir) return
      k++
      c.e.debugSetHour(k % 24)
      c.st.avatar.x = (k % 50) * 10
    }
    c.run(5)
    assert.ok(seen.length > 9, `${seen.length} changes`)
    c.menu()
    assert.equal(c.title(), 'Headset menu', 'their menu comes up in between')
    c.press('left', XR_BUTTON.primary).run(1)
    assert.equal(c.title(), null, 'and goes')
    stir = false
    c.run(1.1)
    assert.ok(near(c.e.hours, k % 24) && near(c.rig.pose.x, c.st.avatar.x), 'the last of both')
    c.input.press('timeForward')
    c.run(1.1)
    assert.ok(near(c.e.hours, (k + 1) % 24), 'and the clock is the wearer\'s again')
    stir = true
    c.take('leave')
    assert.ok(c.told.includes('exit'))
    for (const t of seen) assert.ok(seen.filter((u) => u >= t && u <= t + XR_PACE.spanMs).length <= XR_PACE.changes, 'three in a second')
    c.before = nothing
    c.e.debugSetHour(5)
    assert.ok(near(c.e.hours, 5), 'on the page at once')
  }
})

test('rain mode does not fall in a headset, says so to whoever asks, and is given back', () => {
  const c = new City()
  c.e.setMatrix(true)
  c.wear()
  assert.equal(c.e.matrixOn, false)
  assert.throws(() => c.e.cityKnobs().rain(true), /rain mode is off: not drawn in a headset/, 'an agent\'s act has failed, and says why')
  c.told.length = 0
  c.input.press('matrix')
  assert.match(c.run(0.5).words(), /Rain mode.*not drawn in a headset/)
  assert.deepEqual([c.e.matrixOn, c.told], [false, []], 'and nothing is earned by it')
  c.off()
  assert.equal(c.e.matrixOn, true, 'as it was before')
  c.wear()
  c.e.cityKnobs().rain(false)
  c.off()
  assert.equal(c.e.matrixOn, false, 'put off by somebody in between, it stays off')
})

test('off the head nobody\'s press does anything, and the page is told that nobody sees the city', () => {
  const c = new City().wear()
  c.host.looking!(false)
  assert.equal(c.told.at(-1), 'worn false')
  c.told.length = 0
  c.left.gamepad.axes[3] = -1
  c.ping().press('right', XR_BUTTON.secondary).press('left', XR_BUTTON.primary)
  c.host.select(c.right as never, null)
  c.host.menu!(c.right as never, clock)
  c.run(1)
  assert.deepEqual([c.sent, c.told, c.title(), c.foot.x, c.foot.z], [[], [], null, 0, 0])
  c.left.gamepad.axes[3] = 0
  c.car(0, 1).sit(8)
  c.host.select(c.right as never, null)
  c.run()
  assert.deepEqual([c.sent, c.told], [[], []], 'nor is a pinch told to stop the car')
  c.car(0, 500, MODES.indexOf('parked')).before = nothing
  Object.assign(c.st, { driving: -1, drivings: [-1] })
  c.run()
  c.host.looking!(true)
  assert.equal(c.told.at(-1), 'worn true')
  c.run(0.5).ping()
  assert.equal(c.told.at(-1), 'ping go')
})

test('a car that is set elsewhere under the wearer goes there in the black, and one that drives does not', () => {
  const c = new City().wear()
  c.car(0, 1).sit(11)
  c.run(2).black = 0
  c.run(3)
  assert.equal(c.black, 0, 'three seconds of driving')
  clock += 400
  c.st.simTime += 0.4
  c.poses[POSE.x] += 11 * 0.4
  c.run(0.3)
  assert.equal(c.black, 0, 'nor a picture that hung while it drove on')
  c.poses[POSE.x] += 40
  c.run(0.3)
  assert.ok(c.black >= XR_FADE_BLACK)
})

test('the hands feel the door, a blow, a turn, the menu and the limiter', () => {
  const c = new City().wear()
  let from = c.felt.length
  const both = { left: 1, right: 1 }, none = { left: 0, right: 0 }
  c.right.gamepad.axes[2] = 1
  c.run(0.3)
  c.right.gamepad.axes[2] = 0
  c.run(0.3)
  assert.deepEqual(c.pulses('snap', from), { left: 0, right: 1 }, 'the hand that turned')
  c.contacts.count++
  c.run(0.3)
  assert.deepEqual(c.pulses('contact', from), both)
  from = c.felt.length
  c.menu()
  assert.deepEqual([c.pulses('move', from), c.pulses('pick', from)], [none, none])
  c.push(1)
  assert.deepEqual(c.pulses('move', from), both)
  c.push(-1).pick()
  assert.deepEqual(c.pulses('pick', from), both)
  from = c.felt.length
  c.car(0, 1).sit(5)
  assert.deepEqual(c.pulses('door', from), both)
  from = c.felt.length
  c.run(1)
  assert.equal(c.felt.length, from)
  c.st.haptics.limited = true
  c.run(1)
  assert.ok(c.felt.length - from >= 16, 'a hum in both')
  c.st.haptics.limited = false
})

test('the page\'s own turn of a frame may fail without the wearer losing theirs, and is recorded once', () => {
  const c = new City().wear()
  let beats = 0
  c.e.onBeat = () => { beats++; throw new Error('a card of the page') }
  c.run(1)
  assert.ok(beats > 70)
  assert.deepEqual(c.e.errors, ['beat: a card of the page'])
})

test('a city that stops lets its wearer out', () => {
  const c = new City().wear()
  c.e.halt('a broken invariant')
  assert.deepEqual(c.told.slice(-3), ['exit', 'worn false', 'halt a broken invariant'])
})
