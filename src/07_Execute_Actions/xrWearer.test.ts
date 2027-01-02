// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It proves what a person inside the headset is told, asked and allowed (xrWearer.ts), with the
 * real head rig, menu and panel sizes and a made-up head: black until the headset sees and clear soon after; the short
 * safety form alone at the start of every session; notices that wait for it; the menu that opens where the wearer looks,
 * stands still in their room and rides along with the city; a press too soon after it came up that picks nothing; a
 * question that opens on Refuse, is answered once, and is refused when it is sent away; hands with no stick that point
 * with the head or the eyes; the break reminder; and a body that stands while the wearer is busy or cannot see. Nothing
 * here has been seen in a physical headset.
 * What breaks if it is removed? A question could be answered by a press meant for a door, the safety form could be
 * missed, or a wearer could be left in the dark or with no way out of the headset, and nothing would say so.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PerspectiveCamera, Vector3 } from 'three/webgpu'
import { HeadRig, type AimRay } from './head.ts'
import { HEADSET_NOTICE_SHORT } from './headsetNotice.ts'
import { XR_COMFORT_DEFAULTS, XR_COMFORT_FIELDS, XR_FADE, XR_FADE_BLACK } from './xrComfort.ts'
import { XR_MENU, XR_PACE } from './xrMenu.ts'
import { PLATE_PLACE } from './xrPlate.ts'
import { menuPanel } from './xrView.ts'
import { WEARER, XrWearer, type WearerFacts, type WearerQuestion, type WearerView } from './xrWearer.ts'

const DT = 1 / 72, MS = 1000 / 72
const near = (a: number, b: number, eps = 1e-9) => Math.abs(a - b) <= eps

/** A wearer in the city: a head the test moves, the real rig over a body it moves, and a clock. */
class Scene {
  readonly rig = new HeadRig()
  readonly cam = new PerspectiveCamera()
  readonly w = new XrWearer(menuPanel)
  readonly head = { x: 0, y: 1.62, z: 0, yaw: 0, pitch: 0 }
  readonly feet = { x: 0, y: 0, z: 0 }
  yaw = 0
  tracked = true
  now = 5000
  reads = 0
  facts: WearerFacts = { prompt: null, captions: [], captionsOn: false, mic: 'off', driving: null, clock: '18:00', menuBy: 'lower left button' }
  view!: WearerView
  reminders = 0
  constructor(begin = true) {
    this.rig.setHeadset((camera) => {
      if (!this.tracked) return false
      const h = this.head
      camera.position.set(h.x, h.y, h.z)
      camera.rotation.set(h.pitch, h.yaw, 0, 'YXZ')
      camera.updateMatrixWorld(true)
      return true
    })
    if (begin) this.w.begin(this.now)
  }
  /** One frame, as engine.ts makes it: the head is posed where the view may be, and a view that has jumped is told of. */
  frame(): WearerView {
    this.now += MS
    this.rig.mayJump = this.w.mayJump(this.now)
    this.rig.onFoot(this.cam, this.feet.x, this.feet.y, this.feet.z, this.yaw, 0, DT, true)
    if (this.rig.takeJump()) this.w.jumped(this.now)
    this.view = this.w.frame(this.now, DT, this.rig, () => { this.reads++; return this.facts }, () => { this.reminders++ })
    return this.view
  }
  run(ms: number): WearerView {
    for (const until = this.now + ms; this.now < until;) this.frame()
    return this.view
  }
  /** Past the session's first black (which hides the form for half a second) and its safety form. */
  settled(): this { this.run(WEARER.safetyMs + 900); return this }
  text(): string[] { return this.view.plate?.rows.map((r) => r.text) ?? [] }
  /** Where the menu on show (or the plate) stands in the wearer's own room, whatever the rig does with that. */
  menuInRoom(p = this.view.menu!.pose): number[] {
    const o = this.rig.toCity({ x: 0, y: 0, z: 0, yaw: 0 }, { x: 0, y: 0, z: 0, yaw: 0 })
    const x = p.x - o.x, z = p.z - o.z, c = Math.cos(o.yaw), n = Math.sin(o.yaw)
    return [x * c - z * n, p.y - o.y, x * n + z * c, Math.cos(p.yaw - o.yaw), Math.sin(p.yaw - o.yaw)]
  }
  /** The yaw the head has in the city. */
  gazeYaw(): number { const e = this.cam.matrixWorld.elements; return Math.atan2(e[8], e[10]) }
  /** Where the head points, in the city. */
  gaze(): AimRay {
    const d = this.cam.getWorldDirection(new Vector3()), p = this.cam.position
    return { ox: p.x, oy: p.y, oz: p.z, dx: d.x, dy: d.y, dz: d.z }
  }
  /** A ray from the eye to the middle of a row of the menu on show. */
  to(row: number): AimRay {
    const m = this.view.menu
    assert.ok(m, 'the menu is up')
    const p = menuPanel(m.pose, m.rows.length), e = this.cam.position
    return { ox: e.x, oy: e.y, oz: e.z, dx: p.x - e.x, dy: p.y + p.top - (row + 0.5) * p.rowHeight - e.y, dz: p.z - e.z }
  }
  /** The menu up, long enough for a press to count. */
  open(): this { this.w.toggle(this.now); this.run(WEARER.settleMs + 50); return this }
  /** One push of the stick and back, `way` 1 down and -1 up, and a third of a second for the next, or until it shows. */
  push(way = 1): boolean {
    this.w.steer(0, this.now)
    let moved = this.w.steer(way, this.now)
    for (const from = this.now; this.now < from + (moved ? WEARER.againMs : 1100);) { this.frame(); if (this.w.steer(0, this.now)) moved = true }
    this.frame()
    return moved
  }
  /** The id of the row that is lit in the picture. */
  lit(): string | undefined { const m = this.view.menu; return m?.rows[m.highlight]?.id }
  /** Down to a row of the menu by the stick. */
  down(id: string): this { while (this.lit() !== id) assert.equal(this.push(), true, `on the way to ${id}`); return this }
  /** The head points at a row of the menu until its light has come. */
  look(row: number): this { for (const until = this.now + XR_MENU.dwellMs + 20; this.now < until;) { this.w.aim(this.to(row), this.now); this.frame() } return this }
}

/** A question that remembers how it was answered. */
const question = (title = 'City action'): WearerQuestion & { answers: boolean[] } => {
  const answers: boolean[] = []
  return { title, body: 'Mara (agent 17) wants to move your parked car.', settle: (yes) => { answers.push(yes) }, answers }
}

/** Where the view stands, x: the body's, with a head that is over it. */
const where = (s: Scene): number => s.cam.position.x

/** Frames until the view is clear, which must only ever get clearer; how long that took. */
const clears = (s: Scene): number => {
  let last = 1
  const from = s.now
  while (s.frame().fade > 0) { assert.ok(s.view.fade <= last); last = s.view.fade; assert.ok(s.now - from < 2000, 'it ends') }
  return s.now - from
}

test('a session begins in black and stays black until the headset has said where the head is, then eases clear; one that never says it is let go after three seconds', () => {
  const s = new Scene()
  s.tracked = false
  for (let t = 0; t < 1500; t += MS) assert.equal(s.frame().fade, 1, 'nothing worth seeing yet')
  assert.equal(s.view.menu, null)
  s.tracked = true
  for (let i = 0; i < WEARER.steadyFrames; i++) assert.equal(s.frame().fade, 1)
  assert.ok(near(clears(s), XR_FADE.startHoldMs + XR_FADE.startInMs, 2 * MS))
  const blind = new Scene()
  blind.tracked = false
  blind.run(WEARER.blindMs - 50)
  assert.equal(blind.view.fade, 1)
  blind.run(1000)
  assert.equal(blind.view.fade, 0, 'a view of nothing much is better than none for ever')
})

test('the first frames that draw the city stand still while they build it: that passes in the black, and the view still eases clear after it', () => {
  // The city's first frame takes 900 ms, the one after it 400: a clear that had begun with the first pose would be over
  // by then, and the city would be there at a stroke.
  const s = new Scene()
  s.frame()
  s.now += 900
  assert.equal(s.frame().fade, 1)
  s.now += 400
  for (let i = 0; i <= WEARER.steadyFrames; i++) assert.equal(s.frame().fade, 1)
  assert.ok(near(clears(s), XR_FADE.startHoldMs + XR_FADE.startInMs, 2 * MS))
  // A machine that never draws ten frames a second is not left in the dark, and it too sees the city come up.
  const slow = new Scene()
  let shades = 0, t = 0
  for (; t < WEARER.blindMs + 1500; t += 150) { slow.now += 150 - MS; const f = slow.frame().fade; if (f > 0 && f < 1) shades++ }
  assert.equal(slow.view.fade, 0)
  assert.ok(shades >= 2, `${shades} frames between black and clear`)
  // A stall later on is no reason for black: nothing comes back up but a dip that was asked for.
  s.now += 5000
  assert.equal(s.frame().fade, 0)
})

test('whichever way the wearer stands in their room as a session starts, the words are before them from the moment the black begins to lift', () => {
  for (const yaw of [0, 2.1, -3]) {
    const s = new Scene()
    // The headset says where the head is only after a while; until then the rig's head is at the bare origin.
    s.tracked = false
    s.run(300)
    s.tracked = true
    Object.assign(s.head, { x: 0.8, y: 1.7, z: -0.4, yaw })
    let seen = 0
    for (let k = 0; k < 200; k++) {
      const v = s.frame()
      if (v.fade >= 1) continue
      seen++
      const at = v.plate!.pose, eye = s.cam.position
      const off = Math.abs(((Math.atan2(eye.x - at.x, eye.z - at.z) - s.gazeYaw() + 3 * Math.PI) % (2 * Math.PI)) - Math.PI)
      assert.ok(off < 1e-6, `${(off * 180 / Math.PI).toFixed(1)} degrees aside at a fade of ${v.fade.toFixed(2)}`)
    }
    assert.ok(seen > 100)
  }
})

test('the short safety form stands alone at the start of every session and whenever it is asked for; what was said meanwhile comes after it, whole', () => {
  const s = new Scene()
  s.facts = { ...s.facts, prompt: 'Enter the car: trigger', captions: ['> tram, ahead'] }
  s.frame()
  assert.deepEqual(s.text(), [...HEADSET_NOTICE_SHORT])
  assert.ok(s.view.plate!.rows.every((r) => r.kind === 'safety'))
  s.w.say('Rewards', 'Ten coins', s.now)
  while (s.view.fade >= 0.5) s.frame()
  const from = s.now
  s.run(WEARER.safetyMs - 1000)
  assert.deepEqual(s.text(), [...HEADSET_NOTICE_SHORT], 'and nothing beside it')
  s.facts = { ...s.facts, mic: 'live' }
  while (s.text().includes(HEADSET_NOTICE_SHORT[0])) s.frame()
  const stood = s.now - from
  assert.ok(stood >= WEARER.safetyMs && stood < WEARER.safetyMs + WEARER.readMs + 2 * MS, `${stood} ms before their eyes`)
  assert.deepEqual(s.text(), ['Rewards', 'Ten coins', 'Enter the car: trigger', '> tram, ahead', 'Microphone live'])
  s.run(WEARER.noteMs + WEARER.readMs)
  assert.deepEqual(s.text(), ['Enter the car: trigger', '> tram, ahead', 'Microphone live'], 'its own time, and gone')
  s.w.safety(s.now)
  s.frame()
  assert.deepEqual(s.text(), [...HEADSET_NOTICE_SHORT, 'Microphone live'], 'asked for again')
  // The next session, whoever wears it: again.
  s.w.end()
  s.facts = { ...s.facts, mic: 'off' }
  s.w.begin(s.now)
  s.frame()
  assert.deepEqual(s.text(), [...HEADSET_NOTICE_SHORT])
})

test('how to open the menu is said once the safety form has gone, until it has been opened or the time is up; with nothing to say there is no plate', () => {
  const s = new Scene().settled()
  assert.deepEqual(s.text(), ['Menu: lower left button'])
  s.run(WEARER.hintMs)
  assert.equal(s.view.plate, null)
  const t = new Scene().settled()
  t.w.toggle(t.now); t.frame(); t.w.toggle(t.now); t.run(400)
  assert.equal(t.view.plate, null, 'they have found it')
  // What the hands hold may have no menu at all: nothing is promised.
  const u = new Scene()
  u.facts = { ...u.facts, menuBy: '' }
  u.settled()
  assert.equal(u.view.plate, null)
})

test('a notice is for whoever wears the headset: none is kept from before, the newest shows, each for its own time', () => {
  const s = new Scene(false)
  s.w.say('Before', 'nobody wears it', s.now)
  s.w.begin(s.now)
  s.settled()
  assert.ok(!s.text().includes('Before'))
  s.run(1000)
  for (const n of ['one', 'two', 'three', 'four']) s.w.say(n, '', s.now)
  s.frame()
  assert.equal(s.text()[0], 'four')
  s.run(WEARER.noteMs + WEARER.readMs + 50)
  assert.ok(!s.text().some((t) => ['one', 'two', 'three', 'four'].includes(t)))
})

test('the menu opens where the wearer looks, on Resume; a press too soon picks nothing; the stick moves it; a setting is stepped and the highlight stays; sent away, it is gone', () => {
  const s = new Scene().settled()
  assert.equal(s.w.holding, false)
  s.w.toggle(s.now)
  assert.equal(s.w.holding, true, 'the body stands')
  s.frame()
  const m = s.view.menu!
  assert.equal(m.title, 'Headset menu')
  assert.deepEqual([m.rows[m.highlight].id, s.view.plate], ['resume', null], 'and the plate makes way')
  assert.equal(s.w.pick(s.now), null, 'a press already on its way')
  assert.equal(s.w.menu.open, true)
  // In front of the eyes, a little under them, facing them.
  const e = s.cam.position
  assert.ok(near(m.pose.x, e.x) && near(m.pose.y, e.y - WEARER.menuDrop) && near(m.pose.z, e.z - WEARER.menuAhead) && near(m.pose.yaw, 0), JSON.stringify(m.pose))
  s.run(WEARER.settleMs)
  // Down to the first setting, as a stick does it: a push a row.
  s.down('posture')
  assert.equal(s.w.pick(s.now), 'posture')
  assert.equal(s.w.menu.open, true, 'a setting is pressed until it is right')
  assert.equal(s.w.turn('posture')?.posture, 'standing')
  s.w.refresh()
  s.frame()
  assert.deepEqual(s.view.menu!.rows[s.view.menu!.highlight], { id: 'posture', label: 'Posture', value: 'Standing', keep: true })
  assert.equal(s.w.turn('leave'), null, 'no setting')
  assert.deepEqual(s.w.comfort, { ...XR_COMFORT_DEFAULTS, posture: 'standing' })
  s.w.toggle(s.now)
  s.frame()
  assert.equal(s.view.menu, null)
  assert.equal(s.w.holding, false)
  assert.equal(s.w.pick(s.now), null)
})

test('a press taken is taken once: the next waits, so a finger that shakes steps a setting once and the clock changes the city\'s light less than three times a second', () => {
  const s = new Scene().settled().open()
  // Down to the clock, on the menu's last page.
  s.down('clockForward')
  // A trigger hammered twenty times a second for ten seconds.
  const taken: number[] = []
  for (let k = 0; k < 200; k++) { s.run(50); if (s.w.pick(s.now) !== null) taken.push(s.now) }
  assert.ok(taken.length > 20, 'an honest press still counts')
  for (let i = 3; i < taken.length; i++) assert.ok(taken[i] - taken[i - 3] > 1000, `${taken[i] - taken[i - 3]} ms for four of them`)
  assert.equal(s.w.menu.open, true)
})

test('the menu\'s rows say how things stand now, in the frame after a press and when the city changes by itself, and a stick held meanwhile goes on', () => {
  const s = new Scene().settled()
  s.facts = { ...s.facts, mic: 'live' }
  s.open()
  const value = (id: string) => s.view.menu!.rows.find((x) => x.id === id)?.value
  // A press on the captions, and what the engine does with it.
  s.down('captions')
  assert.equal(value('captions'), 'Off')
  assert.equal(s.w.pick(s.now), 'captions')
  s.facts = { ...s.facts, captionsOn: true }
  s.w.refresh()
  s.frame()
  assert.deepEqual([value('captions'), s.view.menu!.rows[s.view.menu!.highlight].id], ['On', 'captions'])
  // Muted from elsewhere, a key or the page: nobody pressed the row, and it says so all the same.
  assert.equal(value('mic'), 'Live')
  s.facts = { ...s.facts, mic: 'muted' }
  s.run(WEARER.readMs + 50)
  assert.equal(value('mic'), 'Muted')
  // The clock's rows say the time they change, and the city's minutes going by do not stop a held stick.
  s.w.steer(0, s.now)
  let moves = 0
  for (let k = 0; k < 144; k++) {
    s.facts = { ...s.facts, clock: `18:${10 + Math.floor(k / 3)}` }
    if (s.w.steer(1, s.now)) moves++
    s.frame()
  }
  assert.ok(moves >= 5, `${moves} rows in two seconds`)
  s.w.steer(0, s.now)
  s.down('clockForward')
  s.run(1000)
  s.facts = { ...s.facts, clock: '19:00' }
  s.w.refresh()
  s.frame()
  assert.equal(value('clockForward'), '19:00')
  // Never turned on: the row lets the menu go, so that the plate can say where it is done.
  s.w.toggle(s.now)
  s.facts = { ...s.facts, mic: 'off' }
  s.run(WEARER.readMs + 50)
  s.open().down('mic')
  assert.deepEqual([value('mic'), s.w.pick(s.now), s.w.menu.open], ['Off', 'mic', false])
  // One that is stepped faster than it may change ends as it stands.
  s.run(1100)
  s.open()
  const from = s.now
  for (let k = 0; k < 8; k++) { s.facts = { ...s.facts, captionsOn: k % 2 === 1 }; s.w.refresh(); s.run(60) }
  assert.equal(value('captions'), 'Off', 'the third change of this second')
  while (value('captions') !== 'On') s.frame()
  assert.ok(s.now - from <= XR_PACE.spanMs + 3 * MS, `as soon as it may: ${s.now - from} ms`)
  s.run(1100)
  s.facts = { ...s.facts, captionsOn: false }
  s.w.refresh()
  s.frame()
  assert.equal(value('captions'), 'Off')
})

test('every row of the menu can be reached and taken with the eyes alone, the way out of the headset too', () => {
  const taken: string[] = []
  const s = new Scene().settled()
  for (const want of ['resume', 'leave', 'recentre', 'captions', 'mic', ...XR_COMFORT_FIELDS, 'clockBack', 'clockForward', 'safety']) {
    if (!s.w.menu.open) s.open()
    // The gaze is asked every frame, and has been elsewhere: the way out is not lit by one that rested there.
    for (let k = 0; k < 2; k++) s.w.aim({ ...s.gaze(), dy: 9 }, s.now)
    for (let tries = 0; ; tries++) {
      assert.ok(tries < 8, `${want} was never on show`)
      s.frame()
      const rows = s.view.menu!.rows, row = rows.findIndex((r) => r.id === want), at = row >= 0 ? row : rows.findIndex((r) => r.id === 'moreBelow')
      const id = s.w.tap(s.to(at), s.now)
      if (row >= 0) { assert.equal(id, want); taken.push(want); break }
      assert.equal(id, 'moreBelow')
      s.run(WEARER.againMs)
    }
    if (s.w.menu.open) s.w.toggle(s.now)
  }
  assert.equal(taken.length, 17)
})

test('a question opens on Refuse, with what is asked on the plate; a press from before it came is nobody\'s; it is answered once, and refused when it is sent away', () => {
  const s = new Scene().settled()
  const q = question(), came = s.reminders
  s.w.put(q)
  s.frame()
  assert.equal(s.reminders, came + 1, 'the hands feel that something came up')
  const m = s.view.menu!
  assert.deepEqual([m.title, m.rows.map((r) => r.id), m.highlight], ['City action', ['refuse', 'allow'], 0])
  assert.deepEqual(s.text().slice(0, 2), ['City action', q.body])
  assert.equal(s.w.holding, true)
  assert.equal(s.w.pick(s.now), null)
  assert.deepEqual(q.answers, [], 'too soon: the finger was on its way to a door')
  s.run(WEARER.settleMs)
  assert.equal(s.w.pick(s.now), null, 'the answer is the question\'s, no row of the engine\'s')
  assert.deepEqual(q.answers, [false], 'the row it opened on')
  assert.equal(s.w.menu.open, false)
  assert.equal(s.w.pick(s.now), null)
  assert.deepEqual(q.answers, [false], 'once')
  s.facts = { ...s.facts, prompt: 'Enter the car: trigger' }
  s.run(1000)
  assert.deepEqual(s.text(), ['Enter the car: trigger'])
  s.open()
  assert.deepEqual([s.view.menu!.title, s.view.plate], ['Headset menu', null], 'their own menu has nothing over it')
  s.w.toggle(s.now)
  // Allowed on purpose, by the stick.
  s.run(1000)
  const yes = question()
  s.w.put(yes); s.run(WEARER.settleMs + 20)
  assert.equal(s.push(), true)
  s.w.pick(s.now)
  assert.deepEqual(yes.answers, [true])
  // Sent away with the menu's own button.
  s.run(1000)
  const away = question()
  s.w.put(away); s.run(WEARER.settleMs + 20)
  s.w.toggle(s.now)
  assert.deepEqual(away.answers, [false])
  // Answered or withdrawn elsewhere: it takes no answer any more, and nobody here has given one.
  s.run(1000)
  const gone = question()
  s.w.put(gone); s.run(WEARER.settleMs + 20)
  assert.equal(s.w.menu.open, true)
  s.w.put(null)
  assert.equal(s.w.menu.open, false)
  s.w.pick(s.now); s.w.tap(s.gaze(), s.now)
  assert.deepEqual(gone.answers, [])
  s.frame()
  assert.deepEqual([s.view.menu, s.text().includes(gone.body)], [null, false])
})

test('a question that comes while the wearer\'s own menu is up takes its place, and nothing they had under their finger answers it; one still open when the session ends is the page\'s again', () => {
  const s = new Scene().settled().open()
  const q = question()
  s.w.put(q)
  s.frame()
  assert.equal(s.view.menu!.title, 'City action')
  assert.equal(s.w.pick(s.now), null)
  assert.deepEqual(q.answers, [])
  s.w.end()
  assert.deepEqual(q.answers, [], 'not answered for them')
  assert.equal(s.w.holding, false)
  const page = new Scene(false)
  page.w.put(question())
  assert.equal(page.w.menu.open, false, 'nobody wears it: the page\'s card asks')
})

test('nobody answers a question they have not been able to read: one that waited comes up when the first black and the safety form have gone, and what the hands did meanwhile was for something else', () => {
  const s = new Scene(false), q = question()
  s.w.put(q)
  s.w.begin(s.now)
  // Everything a hand can do, all through the black and the safety form: the stick held down, the trigger pulled in
  // every frame, a pinch where the head points.
  const all = (t: Scene): void => { t.w.steer(1, t.now); t.w.aim(t.gaze(), t.now); t.w.pick(t.now); t.w.late(t.now); t.w.tap(null, t.now); t.w.tap(t.gaze(), t.now) }
  const from = s.now
  let form = 0
  s.frame()
  while (!s.w.menu.open) { if (s.text().includes(HEADSET_NOTICE_SHORT[0])) form = s.now; all(s); s.frame(); assert.ok(s.now - from < WEARER.safetyMs + 1000) }
  assert.ok(form - from > WEARER.safetyMs, 'what is read first')
  assert.deepEqual([s.view.menu!.title, s.view.menu!.highlight], ['City action', 0])
  assert.deepEqual(s.text().slice(0, 2), ['City action', q.body])
  for (const until = s.now + WEARER.settleMs - 150; s.now < until;) { all(s); s.frame() }
  assert.deepEqual([q.answers, s.view.menu!.highlight], [[], 0], 'the stick was pushed before it came')
  s.w.steer(0, s.now)
  s.run(200)
  s.w.pick(s.now)
  assert.deepEqual(q.answers, [false])
  // One that is up as the headset goes off the head, or its own menu comes over the city: on Allow by then, it is on
  // Refuse again, and the press that brought the wearer back is not its answer.
  const t = new Scene().settled(), back = question()
  t.w.put(back)
  t.run(WEARER.settleMs + WEARER.againMs)
  t.push()
  assert.equal(t.view.menu!.highlight, 1)
  t.w.looking(false)
  for (let i = 0; i < 100; i++) { all(t); t.frame() }
  t.w.looking(true)
  all(t); t.frame(); all(t); t.frame()
  assert.deepEqual([back.answers, t.w.menu.open, t.view.menu!.highlight], [[], true, 0])
  t.run(WEARER.settleMs)
  t.w.pick(t.now)
  assert.deepEqual(back.answers, [false])
})

test('hands with no stick: the head points, a pinch takes the row it rests on and nothing beside the menu; eyes that say where they were take that row and no other', () => {
  const s = new Scene().settled().open()
  // The head turned down to the fourth row, then a pinch.
  const m = s.view.menu!, p = menuPanel(m.pose, m.rows.length), fourth = p.y + p.top - 3.5 * p.rowHeight
  s.head.pitch = Math.atan2(fourth - s.cam.position.y, WEARER.menuAhead)
  s.frame()
  assert.equal(s.w.aim(s.gaze(), s.now), false, 'the light follows a head that has come to rest')
  s.run(XR_MENU.dwellMs)
  assert.equal(s.w.aim(s.gaze(), s.now), true)
  s.frame()
  assert.equal(s.view.menu!.highlight, 3)
  assert.equal(s.w.aim(s.gaze(), s.now), false, 'it rests')
  assert.equal(s.w.tap(null, s.now), 'captions')
  // Past the menu's edge: a hand pinches for many reasons.
  s.head.yaw = 0.8
  s.frame()
  s.w.aim(s.gaze(), s.now)
  assert.equal(s.w.tap(null, s.now), null)
  assert.equal(s.w.tap(s.gaze(), s.now), null)
  assert.equal(s.w.menu.open, true)
  // The eyes on the first row while the head still points elsewhere, once the last pinch is done with.
  assert.equal(s.w.tap(s.to(0), s.now), null)
  s.run(WEARER.againMs)
  assert.equal(s.w.tap(s.to(0), s.now), 'resume')
  assert.equal(s.w.menu.open, false)
  // A question the eyes happened to rest on as it came: Allow is not taken with it, nor is Refuse for it.
  const q = question()
  s.head.yaw = 0; s.head.pitch = 0
  s.w.put(q)
  s.frame()
  s.now += WEARER.settleMs + 1
  s.view = s.w.frame(s.now, DT, s.rig, () => s.facts)
  assert.equal(s.w.tap(s.to(1), s.now), null)
  assert.deepEqual(q.answers, [])
  assert.equal(s.w.tap(s.to(1), s.now), null, 'the answer is told to the question')
  assert.deepEqual(q.answers, [true], 'a second pinch means it')
})

test('the words and the menu stand still in the wearer\'s room and ride along when the city moves under them: a snap turn, a walk, a glance do not shift them on the eye; a turn away brings them round', () => {
  const s = new Scene().settled().open()
  s.facts = { ...s.facts, prompt: 'Enter the car: trigger' }
  /** Where something stands as the eye sees it: ahead, to the right, up. */
  const seen = (p: { x: number; y: number; z: number }): number[] => {
    s.cam.updateMatrixWorld(true)
    return new Vector3(p.x, p.y, p.z).applyMatrix4(s.cam.matrixWorldInverse).toArray()
  }
  const same = (a: number[], b: number[], what: string) => a.forEach((v, i) => assert.ok(near(v, b[i], 1e-6), `${what}: ${a} against ${b}`))
  const menu = seen(s.view.menu!.pose)
  s.yaw += Math.PI / 6; s.feet.x += 0.4; s.feet.z -= 0.3
  s.frame()
  same(seen(s.view.menu!.pose), menu, 'the menu, turned and walked')
  // A glance aside, half a radian: it stays in the room, so the eye sees it swing.
  const at = { ...s.w.menu.window() }, room = { ...s.view.menu!.pose }
  s.head.yaw = 0.5
  s.frame()
  assert.ok(near(s.view.menu!.pose.x, room.x, 1e-9) && near(s.view.menu!.pose.z, room.z, 1e-9), 'still')
  assert.equal(s.w.menu.window().at, at.at)
  s.head.yaw = 1.2
  s.frame()
  same(seen(s.view.menu!.pose).map((v, i) => (i === 1 ? 0 : v)), [0, 0, -WEARER.menuAhead], 'turned well away: in front of them again')
  s.w.toggle(s.now)
  s.run(400)
  const plate = seen(s.view.plate!.pose)
  s.yaw -= 1; s.feet.x += 0.4
  s.frame()
  same(seen(s.view.plate!.pose), plate, 'the plate likewise')
  s.head.yaw += 0.2
  s.frame()
  assert.ok(Math.abs(seen(s.view.plate!.pose)[0] - plate[0]) > 0.05, 'and a small turn leaves it where it is')
})

test('at the wheel the plate and the speed belong to the car, whatever the head does; on foot there is no speed', () => {
  const s = new Scene().settled()
  s.facts = { ...s.facts, prompt: 'Leave: upper right button', driving: { kmh: 48, gear: 'D', limitKmh: 50 } }
  s.run(WEARER.readMs + 50)
  const plate = { ...s.view.plate!.pose }, dash = { ...s.view.dash!.pose }
  assert.equal(s.view.dash!.text, '48 km/h  D  limit 50')
  const b = s.rig.body
  assert.ok(near(dash.x, b.x) && near(dash.y, b.y - WEARER.dash.down) && near(dash.z, b.z - WEARER.dash.ahead))
  Object.assign(s.head, { x: 0.3, y: 1.5, yaw: 1.4 })
  s.frame()
  assert.deepEqual([{ ...s.view.plate!.pose }, { ...s.view.dash!.pose }], [plate, dash], 'the car stands')
  s.feet.x += 0.2
  s.frame()
  assert.ok(near(s.view.dash!.pose.x, dash.x + 0.2) && near(s.view.plate!.pose.x, plate.x + 0.2), 'and takes them along')
  // Out of the car the plate is in front of the wearer in the very frame they stand on the pavement, wherever they had
  // turned at the wheel, and stays there: it does not come round to them from where it stood before the drive.
  s.run(1100)
  s.facts = { ...s.facts, driving: null, prompt: 'Enter the car: trigger' }
  s.w.refresh()
  s.frame()
  assert.equal(s.view.dash, null)
  const at = { ...s.view.plate!.pose }, eye = s.cam.position
  assert.ok(near(at.yaw, s.gazeYaw()), `the plate faces ${at.yaw.toFixed(3)}, the wearer ${s.gazeYaw().toFixed(3)}`)
  assert.ok(near(Math.hypot(at.x - eye.x, at.z - eye.z), PLATE_PLACE.distance * Math.cos(PLATE_PLACE.dropRad), 1e-6))
  s.run(500)
  assert.deepEqual({ ...s.view.plate!.pose }, at)
})

test('a wearer who cannot see the city: the body stands, no press and no menu; back in it, their menu is as they left it', () => {
  const s = new Scene().settled()
  s.w.looking(false)
  assert.deepEqual([s.w.away, s.w.holding], [true, true])
  s.w.toggle(s.now)
  assert.equal(s.w.menu.open, false)
  s.w.looking(true)
  assert.deepEqual([s.w.away, s.w.holding], [false, false])
  s.open()
  s.w.looking(false)
  s.w.steer(0, s.now)
  assert.equal(s.w.steer(1, s.now), false)
  assert.equal(s.w.pick(s.now), null)
  assert.equal(s.w.tap(s.to(0), s.now), null)
  s.w.toggle(s.now)
  assert.equal(s.w.menu.open, true)
  s.w.looking(true)
  assert.equal(s.w.pick(s.now), 'resume')
  // Asked for in a second that has had its three changes, the menu is on its way; asked away, or gone from, it is not.
  const busy = (): void => { for (let k = 0; k < 3; k++) { s.run(k ? WEARER.againMs + MS : 1100); s.w.turned(s.now) } s.frame() }
  busy()
  s.w.toggle(s.now)
  assert.deepEqual([s.w.menu.open, s.w.holding], [false, true], 'the body stands from the press')
  s.run(1100)
  assert.equal(s.w.menu.open, true)
  s.w.toggle(s.now)
  busy()
  s.w.toggle(s.now); s.frame(); assert.equal(s.w.menu.open, false); s.w.toggle(s.now)
  assert.equal(s.w.holding, false, 'and goes on with the second')
  s.run(1100)
  assert.equal(s.w.menu.open, false, 'twice is not at all')
  busy()
  s.w.toggle(s.now); s.frame()
  s.w.looking(false); s.run(1100); s.w.looking(true); s.run(1100)
  assert.equal(s.w.menu.open, false)
  // A question that comes while nobody looks is felt when somebody does.
  const q = question(), felt = s.reminders
  s.w.looking(false); s.w.put(q); s.run(3000)
  assert.deepEqual([s.reminders, s.w.menu.open], [felt, false])
  s.w.looking(true); s.run(100)
  assert.deepEqual([s.reminders, s.w.menu.open], [felt + 1, true])
  // A session that starts without the end of the last one starts clean all the same.
  s.w.begin(s.now)
  s.frame()
  assert.deepEqual([s.w.menu.open, s.view.menu, s.view.fade], [false, null, 1])
  // Nobody wears it: nothing is away and nothing is held.
  s.w.end()
  s.w.looking(false)
  assert.deepEqual([s.w.worn, s.w.away, s.w.holding], [false, false, false])
})

test('a break is asked for after half an hour in the headset, for a while, and again half an hour later; a new session counts anew', () => {
  const s = new Scene()
  /** So many minutes in the city, two frames a second for the sake of the test's own time. */
  const spend = (minutes: number) => { for (const until = s.now + minutes * 60_000; s.now < until;) { s.now += 500 - MS; s.frame() } }
  spend(29.9)
  assert.deepEqual([s.reminders, s.text().includes('Time for a break')], [0, false])
  spend(0.2)
  assert.deepEqual([s.reminders, s.text().includes('Time for a break')], [1, true])
  s.run(WEARER.breakMs)
  assert.equal(s.text().includes('Time for a break'), false)
  spend(29.3)
  assert.equal(s.reminders, 1)
  spend(0.6)
  assert.equal(s.reminders, 2)
  s.w.end()
  s.w.begin(s.now)
  spend(29.9)
  assert.equal(s.reminders, 2)
  spend(0.2)
  assert.equal(s.reminders, 3)
  s.w.comfort = { ...XR_COMFORT_DEFAULTS, breakMin: 0 }
  spend(70)
  assert.equal(s.reminders, 3, 'never, if they would rather not be told')
})

test('what is drawn changes twice a second at most by itself, however fast the city does; what is said to the wearer shows in the next frame, or a third of a second after the last change', () => {
  const s = new Scene().settled()
  let v = 0
  s.reads = 0
  const at: number[] = []
  let was = `undefined ${s.view.plate?.key}`
  for (let i = 0; i < 72 * 4; i++) {
    s.facts = { ...s.facts, driving: { kmh: v++ % 90, gear: 'D', limitKmh: 50 }, captions: [`> tram, ahead, ${v} m`] }
    s.frame()
    const is = `${s.view.dash?.text} ${s.view.plate?.key}`
    if (is !== was) at.push(s.now)
    was = is
  }
  assert.ok(s.reads >= 7 && s.reads <= 8 && at.length <= 9, `${s.reads} reads, ${at.length} pictures in four seconds`)
  assert.ok(at.slice(2).every((t, i) => t - at[i] > 1000), 'which leaves one of the three changes in any second for the hand')
  for (const wait of [0, 100, 200, 300, 400, 500]) {
    s.run(1000 + wait)
    s.w.say('Now', `at once ${wait}`, s.now)
    const said = s.now
    while (!s.text().includes(`at once ${wait}`)) s.frame()
    assert.ok(s.now - said <= WEARER.againMs + 2 * MS, `${s.now - said} ms`)
  }
  // Nothing has changed for a while: at once.
  s.facts = { ...s.facts, driving: null, captions: [] }
  s.run(WEARER.noteMs + 1500)
  s.w.say('Then', '', s.now)
  s.frame()
  assert.equal(s.text()[0], 'Then')
  // And the next a third of a second after it, so that three in a row do not use up what the hand may need.
  const from = s.now
  s.w.say('And', '', s.now)
  while (s.text()[0] !== 'And') s.frame()
  assert.ok(s.now - from >= WEARER.againMs)
})

test('the times the pages about the headset name are these', () => {
  // docs/headset.md, MANUAL.md and HEADSET_NOTICE say them in words.
  assert.deepEqual([WEARER.safetyMs, WEARER.blindMs, WEARER.backMs, WEARER.restMs, WEARER.menuAhead], [12_000, 3_000, 10_000, 600_000, 1.3])
})

test('whoever puts the headset on late reads the whole safety form: nobody wearing it, no pose, no frames, the time does not run', () => {
  const ways: ((s: Scene, ms: number) => void)[] = [
    // The headset's own menu over the city, or the headset beside the wearer.
    (s, ms) => { s.w.looking(false); s.run(ms); s.w.looking(true) },
    // It draws, and does not say where the head is.
    (s, ms) => { s.tracked = false; s.run(ms); s.tracked = true },
    // It drew the city once, then nothing at all, and nobody was told.
    (s, ms) => { s.frame(); s.now += ms },
  ]
  for (const [way, late] of ways.entries()) for (const ms of [0, 900, 8_000, 15_000, 40_000]) {
    const s = new Scene(), q = question()
    late(s, ms)
    s.w.put(q)
    let from = Number.NaN
    for (const until = s.now + WEARER.safetyMs + 5000; s.now < until && !s.w.menu.open;) {
      s.frame()
      if (Number.isNaN(from) && s.view.fade < 0.5 && s.text()[0] === HEADSET_NOTICE_SHORT[0]) from = s.now
    }
    const stood = s.now - from
    assert.ok(stood >= WEARER.safetyMs && stood < WEARER.safetyMs + 700, `way ${way}, ${ms} ms late: ${stood.toFixed(0)} ms of the form`)
    assert.equal(s.w.menu.open, true, 'and then what waited for it')
  }
})

test('a headset that comes back onto a head after ten seconds or more is a new wearer: the form again, whole, then how the menu is opened; after less they go on where they were', () => {
  const gone: ((s: Scene, ms: number) => void)[] = [
    (s, ms) => { s.w.looking(false); s.run(ms); s.w.looking(true) },
    (s, ms) => { s.w.looking(false); s.now += ms; s.w.looking(true) },
    (s, ms) => { s.now += ms },
  ]
  for (const away of gone) {
    const s = new Scene().settled()
    s.run(WEARER.hintMs + 1000)
    s.w.say('Rewards', 'Ten coins', s.now)
    s.run(2000)
    // Shorter: the rest of the notice's time, and no form.
    away(s, WEARER.backMs - 1500)
    s.run(1000)
    assert.deepEqual(s.text(), ['Rewards', 'Ten coins'])
    s.run(WEARER.noteMs - 3000 + WEARER.readMs + 2 * MS)
    assert.deepEqual(s.text(), [], 'six seconds in all before their eyes')
    s.open()
    away(s, WEARER.backMs + WEARER.goneMs + 100)
    s.frame()
    assert.deepEqual([s.text(), s.w.menu.open], [[...HEADSET_NOTICE_SHORT], false])
    const from = s.now
    while (s.text()[0] === HEADSET_NOTICE_SHORT[0]) s.frame()
    assert.ok(s.now - from >= WEARER.safetyMs - MS && s.now - from < WEARER.safetyMs + WEARER.readMs + 2 * MS, `${s.now - from}`)
    assert.deepEqual(s.text(), ['Menu: lower left button'])
    // What was said just before they went is there after the form, for its whole time.
    s.w.say('Rewards', 'Ten coins', s.now)
    s.run(WEARER.noteMs - 1000)
    away(s, WEARER.backMs + WEARER.goneMs + 100)
    s.run(WEARER.safetyMs + WEARER.readMs + 100)
    assert.equal(s.text()[0], 'Rewards')
    s.run(WEARER.noteMs - WEARER.readMs - 200)
    assert.equal(s.text()[0], 'Rewards')
  }
})

test('time without the headset is no time in it: the break is due after half an hour of wearing it, and ten minutes away were one', () => {
  const spend = (s: Scene, minutes: number) => { for (const until = s.now + minutes * 60_000; s.now < until;) { s.now += 500 - MS; s.frame() } }
  const s = new Scene()
  spend(s, 20)
  s.w.looking(false); spend(s, 9.5); s.w.looking(true)
  spend(s, 9.8)
  assert.equal(s.reminders, 0)
  spend(s, 0.4)
  assert.equal(s.reminders, 1)
  spend(s, 20)
  s.w.looking(false); spend(s, 10.1); s.w.looking(true)
  spend(s, 29.8)
  assert.equal(s.reminders, 1, 'they had one')
  spend(s, 0.4)
  assert.equal(s.reminders, 2)
})

test('a machine that draws a frame in a second and a half is neither left in the dark nor told that nobody wears it', () => {
  const s = new Scene()
  const slow = (ms: number) => { for (const until = s.now + ms; s.now < until;) { s.now += 1500 - MS; s.frame() } }
  slow(9000)
  assert.equal(s.view.fade, 0)
  slow(30_000)
  assert.deepEqual(s.text(), ['Menu: lower left button'], 'the form came once')
  s.w.toggle(s.now)
  slow(3000)
  assert.equal(s.w.menu.open, true)
  assert.equal(s.w.pick(s.now), 'resume')
})

test('a question: the hint of what the hand would do at the car is gone from beside it, and its words stand with its answers at the wheel too, wherever the wearer looks', () => {
  const s = new Scene().settled(), q = question()
  s.facts = { ...s.facts, prompt: 'Leave: trigger', captions: ['> tram, ahead'], driving: { kmh: 30, gear: 'D', limitKmh: 50 } }
  s.run(1000)
  // Looking over the shoulder at the wheel, where the plate is on the dash behind them.
  s.head.yaw = 2
  s.frame()
  s.w.put(q)
  s.frame()
  assert.deepEqual(s.text().slice(0, 3), ['City action', q.body, '> tram, ahead'])
  assert.ok(!s.text().includes('Leave: trigger'), 'the trigger would be the answer')
  assert.deepEqual(s.view.plate!.pose, s.view.menu!.pose)
  const at = s.view.menu!.pose, eye = s.cam.position
  assert.ok(near(Math.atan2(eye.x - at.x, eye.z - at.z), s.gazeYaw(), 1e-6), 'before their eyes')
  s.run(1000)
  s.w.pick(s.now)
  assert.deepEqual(q.answers, [false])
  s.run(1100)
  assert.ok(s.text().includes('Leave: trigger'))
  assert.ok(!near(s.view.plate!.pose.yaw, s.gazeYaw(), 0.5), 'and the plate is the car\'s again')
})

test('the button for the menu refuses no question that nobody has read: neither a press as it comes up nor a hold that began before it', () => {
  const s = new Scene().settled(), q = question()
  s.run(1000)
  const began = s.now
  s.run(300)
  s.w.put(q)
  s.run(100)
  s.w.toggle(s.now)
  assert.deepEqual([q.answers, s.w.menu.open], [[], true], 'a press too soon')
  s.run(600)
  s.w.toggle(s.now, began)
  assert.deepEqual([q.answers, s.w.menu.open], [[], true], 'held since before it came')
  s.w.toggle(s.now, s.now - 100)
  assert.deepEqual([q.answers, s.w.menu.open], [[false], false], 'and one that was meant')
  // Their own menu is no question: sent away at once.
  s.run(1100)
  s.w.toggle(s.now)
  s.frame()
  assert.equal(s.w.menu.open, true)
  s.w.toggle(s.now, began)
  assert.equal(s.w.menu.open, false)
})

test('a question that follows another at once takes no answer until its own words are there to be read', () => {
  const s = new Scene().settled(), first = question(), second: ReturnType<typeof question> = { ...question(), body: 'Ilan (agent 4) wants to sell your parked car.' }
  s.run(1100)
  s.w.put(first)
  s.frame()
  // The menu comes round twice to a head that turns: with its coming that makes the three changes of this second, and
  // the words of the other question have to wait for the next.
  for (const yaw of [1.5, 3]) { s.head.yaw = yaw; s.frame() }
  s.w.put(second)
  let read = Number.NaN
  for (const until = s.now + 3000; s.now < until && second.answers.length === 0;) {
    s.frame()
    if (Number.isNaN(read) && s.text()[1] === second.body) read = s.now
    s.w.steer(0, s.now)
    s.w.pick(s.now)
    s.w.tap(s.view.menu ? s.to(0) : null, s.now)
    s.w.toggle(s.now)
  }
  assert.deepEqual([first.answers, second.answers], [[], [false]])
  assert.ok(s.now - read >= WEARER.settleMs, `read at ${read}, answered at ${s.now}`)
})

test('the hands feel a notice when it can be read, once: not under the safety form, not behind the wearer\'s own menu', () => {
  const s = new Scene()
  s.run(3000)
  s.w.say('Rewards', 'Ten coins', s.now)
  s.run(5000)
  assert.equal(s.reminders, 0, 'the form is there')
  while (!s.text().includes('Rewards')) s.frame()
  assert.equal(s.reminders, 1)
  s.run(1000)
  assert.equal(s.reminders, 1)
  s.open()
  s.w.say('Rewards', 'Five more', s.now)
  s.run(8000)
  assert.equal(s.reminders, 1, 'their menu is there')
  s.w.toggle(s.now)
  s.run(1000)
  assert.deepEqual([s.reminders, s.text().slice(0, 2)], [2, ['Rewards', 'Five more']])
})

test('a press made as the head comes to a row is that row\'s, once its light is there; not the one\'s they have left, nor any after they have gone on; the way out has to be lit as it is pressed', () => {
  const s = new Scene().settled().open()
  /** The head comes to a row and the hand pinches at once; what is taken in the next third of a second, with the head going on after `ms`. */
  const pinch = (row: number, then: number | null = row, ms = 400): (string | null)[] => {
    const taken: (string | null)[] = []
    s.w.aim(s.to(row), s.now)
    taken.push(s.w.tap(null, s.now))
    for (const from = s.now; s.now < from + 400;) {
      s.frame()
      const to = s.now - from < ms ? row : then
      s.w.aim(to === null ? { ...s.gaze(), dy: 9 } : s.to(to), s.now)
      taken.push(s.w.late(s.now))
    }
    s.run(1000)
    return taken.filter((id) => id !== null)
  }
  s.w.aim({ ...s.gaze(), dy: 9 }, s.now)
  assert.deepEqual(pinch(3), ['captions'])
  assert.deepEqual(pinch(4, 2, 60), [], 'on to another row before the light came')
  assert.deepEqual(pinch(4, null, 60), [], 'away from all of them')
  assert.deepEqual(pinch(1), [], 'the way out')
  assert.equal(s.lit(), 'leave')
  s.w.aim(s.to(1), s.now)
  assert.equal(s.w.tap(null, s.now), 'leave')
  // By the stick: a push that is owed is waited for in the same way, and one that is taken back is not.
  const t = new Scene()
  t.facts = { ...t.facts, mic: 'live' }
  t.settled().open().down('captions')
  t.run(1100)
  const push = (y: number) => { t.w.steer(0, t.now); t.w.steer(y, t.now) }
  const shake = (ways: number[]) => { for (const y of ways) { t.frame(); push(y) } return [t.w.describe().highlighted, t.w.menu.owes] }
  assert.deepEqual(shake([1, -1, 1, -1]), ['mic', true], 'three changes in this second, and the way back is owed')
  assert.equal(t.w.pick(t.now), null)
  let id: string | null = null
  for (const until = t.now + 1500; t.now < until && id === null;) { t.frame(); t.w.steer(0, t.now); id = t.w.late(t.now) }
  assert.equal(id, 'captions')
  t.run(1500)
  assert.deepEqual(shake([1, -1, 1, -1, 1]), ['mic', false])
  assert.equal(t.w.pick(t.now), 'mic')
  t.run(1500)
  t.push(-1)
  t.run(1500)
  assert.deepEqual(shake([1, -1, 1, -1]), ['mic', true])
  assert.equal(t.w.pick(t.now), null)
  push(1)
  assert.equal(t.w.menu.owes, false, 'taken back')
  for (let k = 0; k < 100; k++) { assert.equal(t.w.late(t.now), null, 'and the press with it'); t.frame() }
})

test('a press of the wearer\'s that changes the light of the city shares its clock with the words: three changes in any second at most, and none is lost', () => {
  const s = new Scene().settled()
  s.run(1100)
  const at: number[] = []
  let owed = 9
  for (let k = 0; k < 72 * 6; k++) {
    if (k % 20 === 0) s.w.say(`${k}`, '', s.now)
    const was = s.view.plate?.key
    s.frame()
    let changed = s.view.plate?.key !== was
    if (owed > 0 && s.w.light(s.now)) { owed--; changed = true }
    if (changed) at.push(s.now)
  }
  assert.equal(owed, 0)
  assert.ok(at.every((t, i) => i < 3 || t - at[i - 3] > 1000), at.map((t) => t.toFixed(0)).join(' '))
  // Nobody wears it: the clock is the page's.
  s.w.end()
  assert.deepEqual([1, 2, 3, 4, 5].map((k) => s.w.light(s.now + k)), [true, true, true, true, true])
})

test('turned by the stick, lit by the clock or written on, no place is another picture more than three times in any second; the stick waits for no words, and brings the ones that wait', () => {
  const s = new Scene().settled(), at: number[] = []
  let lit = 9, turns = 0, wrote = 0
  for (let k = 0; k < 72 * 8; k++) {
    if (k % 20 === 0) s.w.say(`${k}`, '', s.now)
    const was = s.view.plate?.key
    s.frame()
    if (s.view.plate?.key !== was) { wrote++; at.push(s.now) }
    // Now one is asked for first, now the other.
    if (k < 72 * 6 && k % 11 === 0 && s.w.mayTurn(s.now)) { s.w.turned(s.now); turns++; at.push(s.now) }
    else if (lit > 0 && k % 7 === 3 && s.w.light(s.now)) { lit--; at.push(s.now) }
  }
  assert.ok(lit === 0 && turns > 5 && wrote > 2, `${lit} hours owed, ${turns} turns, ${wrote} times other words`)
  assert.ok(at.every((t, i) => i < 3 || t - at[i - 3] > 1000), at.map((t) => t.toFixed(0)).join(' '))
  // As much as the city can have to say, one word on another, leaves the stick its answer in the very next frame.
  s.run(1500)
  for (let k = 0; k < 72 * 3; k++) {
    if (k % 6 === 0) s.w.say(`${k}`, '', s.now)
    s.frame()
    assert.ok(s.w.mayTurn(s.now + MS), `after ${k} frames`)
  }
  // While the view is turned as often as it may be, other words come in the same picture as a turn, and never between two.
  s.run(1500)
  const from = s.now, turned: number[] = [], written: number[] = []
  for (let k = 0; s.now < from + 5000; k++) {
    const was = s.view.plate?.key
    if (s.w.mayTurn(s.now + MS)) { s.w.turned(s.now + MS); turned.push(s.now + MS) }
    if (k % 50 === 0) s.w.say(`${k}`, '', s.now)
    s.frame()
    if (s.view.plate?.key !== was) written.push(s.now)
  }
  assert.ok(written.length > 5 && written.every((t) => turned.includes(t)), `${written.length} of them`)
  // And the turns are spread over the second, not three at once and then a wait.
  assert.ok(turned.length > 12 && turned.every((t, i) => i === 0 || t - turned[i - 1] >= WEARER.againMs), turned.map((t) => t.toFixed(0)).join(' '))
})

test('a jump of the view that black hides is not seen, and one that shows is counted with the turns: a body thrown about by a room, a door pressed on and on, all of it waits for its turn', () => {
  for (const every of [1, 9]) {
    const s = new Scene().settled()
    s.run(1100)
    const at: number[] = []
    let dips = 0, held = 0, was = where(s), dark = false
    for (let k = 0; k < 72 * 6; k++) {
      // Another place every so many frames, and the stick now and then.
      if (k % every === 0) s.feet.x += 10
      if (k % 25 === 3 && s.w.mayTurn(s.now + MS)) { s.yaw += 0.5; s.w.turned(s.now + MS); at.push(s.now + MS) }
      s.frame()
      const black = s.view.fade >= XR_FADE_BLACK
      if (black && !dark) dips++
      if (where(s) !== was && !black && at.at(-1) !== s.now) at.push(s.now)
      if (where(s) !== s.feet.x) held++
      was = where(s); dark = black
    }
    assert.ok(dips >= 1 && dips <= 6, `${dips} dips to black in six seconds`)
    assert.ok(held > 72 && at.length > 9, `${held} frames behind the body, ${at.length} changes seen`)
    assert.ok(at.every((t, i) => i < 3 || t - at[i - 3] > 1000), at.map((t) => t.toFixed(0)).join(' '))
    s.run(1100)
    assert.equal(where(s), s.feet.x, 'and the view is where the body is')
  }
  const s = new Scene().settled()
  s.run(1500)
  s.feet.x += 10
  s.frame()
  assert.deepEqual([where(s), s.view.fade, s.w.mayTurn(s.now + MS)], [s.feet.x, 1, true], 'nobody saw it, so nothing waits for it')
  // Who wants no black sees every jump, and each one counts.
  s.run(1500)
  s.w.comfort = { ...s.w.comfort, fade: false }
  for (let k = 0; k < 3; k++) { s.feet.x += 10; s.frame(); assert.deepEqual([where(s), s.view.fade], [s.feet.x, 0]); s.run(k < 2 ? WEARER.againMs : 100) }
  const stood = s.feet.x
  s.feet.x += 10
  s.frame()
  assert.deepEqual([s.w.mayJump(s.now), s.w.mayTurn(s.now), where(s)], [false, false, stood])
  s.run(1100)
  assert.equal(where(s), s.feet.x)
})

test('what the wearer has to act on is kept from them by no turn and no jump: their menu comes and goes, and a question is read and answered, however the view is thrown about', () => {
  for (const fade of [true, false]) {
    const s = new Scene().settled()
    s.w.comfort = { ...s.w.comfort, fade }
    /** A second of it: the stick thrown over as often as it is answered, by a wearer in a room that moves them in every frame. */
    const storm = (until: () => boolean): number => {
      const from = s.now
      while (!until()) {
        if (s.w.mayTurn(s.now + MS)) { s.yaw += 0.5; s.w.turned(s.now + MS) }
        s.feet.x += 10
        s.frame()
        assert.ok(s.now - from < 1100, 'a second is the most')
      }
      return s.now - from
    }
    storm(() => s.now > 0)
    for (let k = 0; k < 3; k++) {
      s.w.toggle(s.now)
      storm(() => s.view.menu !== null)
      s.w.toggle(s.now)
      assert.equal(s.w.menu.open, false)
      storm(() => s.view.menu === null)
    }
    const q = question()
    s.w.put(q)
    storm(() => s.view.menu !== null)
    assert.equal(s.view.menu!.title, 'City action')
    storm(() => s.text().includes('City action'))
    const read = s.now
    storm(() => s.now >= read + WEARER.settleMs)
    s.w.pick(s.now)
    assert.deepEqual(q.answers, [false])
    // The menu that has to come after a wearer who has turned round does so too.
    s.w.toggle(s.now)
    storm(() => s.view.menu?.title === 'Headset menu')
    s.head.yaw += 3
    const behind = s.menuInRoom()
    storm(() => Math.hypot(...s.menuInRoom().map((x, i) => x - behind[i])) > 1)
  }
})

test('with less motion asked for, the plate jumps after the head, and each jump is counted with the words on it', () => {
  for (const [turn, speak] of [[16, 24], [36, 40]]) {
    const s = new Scene().settled()
    s.w.reading = { size: 'normal', contrast: false, calm: true }
    s.facts = { ...s.facts, prompt: 'Enter the car: trigger' }
    s.run(1100)
    const at: number[] = [], places = new Set<string>()
    let was = ''
    for (let k = 0; k < 72 * 8; k++) {
      if (k % turn === 0) s.head.yaw = (k / turn) % 2 === 0 ? 0 : 1.2
      if (k % speak === 0) s.w.say(`${k}`, '', s.now)
      s.frame()
      const p = s.view.plate!, is = JSON.stringify([p.key, s.menuInRoom(p.pose).map((x) => Math.round(x * 1e4))])
      if (is !== was) at.push(s.now)
      was = is
      places.add(p.pose.yaw.toFixed(2))
    }
    assert.ok(at.length > 12 && places.size === 2, `${at.length} changes, ${places.size} places`)
    assert.ok(at.every((t, i) => i < 3 || t - at[i - 3] > 1000), at.map((t) => t.toFixed(0)).join(' '))
  }
})

test('the flash rule through storms: whatever the hands, the head, the city and the page do at once, no row, no word and no light changes more than three times in any second; and when it is quiet all of it is as it should be', () => {
  for (let seed = 1; seed <= 24; seed++) {
    let r = seed * 7919
    const rnd = (): number => { r = (Math.imul(r, 1103515245) + 12345) >>> 0; return (r >>> 8) / 0x1000000 }
    const chance = (p: number): boolean => rnd() < p, one = <T>(of: readonly T[]): T => of[Math.floor(rnd() * of.length)]
    const s = new Scene().settled(), calm = seed % 2 === 0
    s.w.reading = { ...s.w.reading, calm }
    let lights = 0, n = 0, y = 0, on = true, row = 0, open: WearerQuestion | null = null
    const at: number[][] = Array.from({ length: XR_MENU.rowsShown + 2 }, () => []), was: string[] = []
    const look = (): void => {
      // A place that the words may come to or go from is the city's too: its light, and where and how the rig stands in
      // it, which a turn of the stick and a jump of the view alter, and nothing else here: nobody walks.
      const at0 = s.rig.toCity({ x: 0, y: 0, z: 0, yaw: 0 }, { x: 0, y: 0, z: 0, yaw: 0 }), stands = [at0.x, at0.y, at0.z, at0.yaw].map((x) => Math.round(x * 1e4))
      // With less motion asked for the plate jumps after the head, and where it stands in the wearer's room counts too.
      const v = s.view, m = v.menu, plate = calm && v.plate ? s.menuInRoom(v.plate.pose).map((x) => Math.round(x * 1e4)) : null
      const words = JSON.stringify([v.plate?.key, v.plate?.size, v.contrast, v.dash?.text, lights, stands, plate])
      const room = m && [m.title, m.rows.length, ...s.menuInRoom().map((x) => Math.round(x * 1e4)), v.contrast]
      const own = m !== null && v.plate === null
      // Nothing of the city's light comes through the menu (xrView.ts NOIR); all else stands in it.
      const is = Array.from({ length: XR_MENU.rowsShown }, (_, k) => (m ? JSON.stringify([room, m.rows[k], k === m.highlight]) : words))
      is.push(own ? JSON.stringify([v.dash?.text, lights, stands]) : words, JSON.stringify([m?.title, lights, stands]))
      is.forEach((x, k) => { if (was[k] !== undefined && was[k] !== x && v.fade < XR_FADE_BLACK) at[k].push(s.now); was[k] = x })
    }
    /** What comes before the next frame is made at that frame's time; a button or a pinch may come between two. */
    const act = (t: number): void => {
      if (chance(0.06)) s.w.toggle(t - rnd() * MS, chance(0.5) ? t : t - 700)
      if (chance(0.03)) { open = chance(0.6) ? question(one(['City action', 'Swarm'])) : null; s.w.put(open) }
      if (chance(0.1)) s.w.say(one(['Rewards', 'Captions', 'Clock']), `${n++}`, t)
      if (chance(0.02)) { s.w.reading = { size: one(['normal', 'large']), contrast: chance(0.5), calm }; s.w.refresh() }
      if (chance(0.02)) { on = !on; s.w.looking(on) }
      if (chance(0.01)) s.w.safety(t)
      if (chance(0.03)) Object.assign(s.head, { x: rnd() * 2 - 1, z: rnd() * 2 - 1, yaw: rnd() * 6 - 3 })
      if (chance(0.01)) s.w.fade.dip(t)
      if (chance(0.25)) y = one([-1, 0, 0, 1])
      s.facts = {
        prompt: chance(0.5) ? `Enter the car: ${n}` : null, captions: chance(0.7) ? [`> tram, ${n++} m`] : [], captionsOn: chance(0.5),
        mic: one(['live', 'muted', 'off']), driving: chance(0.5) ? { kmh: n % 90, gear: 'D', limitKmh: 50 } : null, clock: `${n % 24}:00`, menuBy: 'y',
      }
      s.w.steer(y, t)
      if (chance(0.3)) row = Math.floor(rnd() * 9)
      if (s.view.menu) s.w.aim(row < s.view.menu.rows.length ? s.to(row) : { ...s.gaze(), dy: 9 }, t)
      const id = chance(0.1) ? s.w.pick(t) : chance(0.1) ? s.w.tap(s.view.menu && chance(0.5) ? s.to(0) : null, t) : s.w.late(t)
      if (id !== null && XR_COMFORT_FIELDS.some((f) => f === id)) s.w.turn(id)
      if (chance(0.3) && s.w.light(t)) lights++
      if (chance(0.02) && s.w.mayTurn(t)) { s.yaw += 0.5; s.w.turned(t) }
      if (chance(0.02)) s.feet.x += 10
      if (chance(0.01)) s.rig.recentre()
    }
    for (let k = 0; k < 1500; k++) {
      if (chance(0.02)) s.now += rnd() * 300
      act(s.now + MS)
      s.frame()
      look()
    }
    for (const [k, times] of at.entries()) {
      assert.ok(times.length > 15, `seed ${seed}: place ${k} was not tried`)
      for (let i = 3; i < times.length; i++) assert.ok(times[i] - times[i - 3] > 1000, `seed ${seed}, place ${k}: four changes from ${times[i - 3].toFixed(0)} to ${times[i].toFixed(0)}`)
    }
    // Quiet: the wearer looks, nothing is asked, and what is there is what there is to say.
    s.w.looking(true); s.w.put(null)
    s.run(1100)
    if (s.w.menu.open) s.w.toggle(s.now)
    s.facts = { prompt: 'Enter the car: trigger', captions: [], captionsOn: true, mic: 'live', driving: null, clock: '09:00', menuBy: '' }
    s.run(WEARER.safetyMs + WEARER.noteMs + WEARER.breakMs + 3000)
    assert.deepEqual([s.text(), s.view.menu, s.view.dash, s.w.holding, s.view.fade], [['Enter the car: trigger', 'Microphone live'], null, null, false, 0], `seed ${seed}`)
  }
})

test('what the check and the page\'s readout may ask says what is shown and set, and nothing of where the wearer is', () => {
  const s = new Scene().settled().open()
  Object.assign(s.head, { x: 1.234, y: 1.777, z: -0.987, yaw: 0.654 })
  s.frame()
  const d = s.w.describe()
  assert.deepEqual(Object.keys(d).sort(), ['asking', 'away', 'comfort', 'fade', 'highlighted', 'menu', 'rows', 'worn'])
  assert.deepEqual([d.worn, d.away, d.menu, d.highlighted, d.asking, d.fade], [true, false, 'Headset menu', 'resume', false, 0])
  assert.doesNotMatch(JSON.stringify(d), /1\.2|1\.7|0\.98|0\.65/)
})
