// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It runs the on-screen keys' mind (keysDesk.ts) against stand-in fields, clocks and pads,
 * and holds it to the rules a player would notice: the keys open when asked for and are only offered when a card took
 * the focus by itself; a phone's prompt gets them at a tap and a chat line keeps the phone's keyboard; a real key
 * typed puts them away; one stroke goes per task; a field taken away gets nothing; a card swapping one field for
 * another keeps them open; a held Backspace repeats and comes up once; the device's own keyboard is kept down only
 * while ours serve the field and is handed the field when asked; an OK card folds them; the pads are lent only while
 * they stand open; and the pad's buttons type, shift, change layer and put them away. The clipboard as well: Copy and
 * Cut take the field's selection (a password's never) or lines selected on the page, to the device's clipboard and to
 * a shelf of the keys' own; Paste falls back to that shelf where the browser keeps its clipboard; a cut never loses
 * text that is kept nowhere. And the finger: a key held offers its other characters, a slide picks one, a lift types
 * it; a slide along the space bar walks the caret; each is answered with a buzz, and a mouse or a pad with none.
 * And a controller attached: the prompt gets the keys open by itself, at the focus or at the attaching; any other
 * field is offered them and gets them at a press; put away they stay away; a keyboard typed on keeps them down.
 * What breaks if it is removed? A change to when the keys show, or to where their strokes go, would reach a player
 * holding a pad or a phone before anything noticed.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DESK, KeysDesk, type DeskEnv, type DeskHands, type SenseLike } from './keysDesk.ts'
import { keysServe, type KeysFacts, type KeysSetting, type LastDevice } from './keyboardSense.ts'
import type { EntryEnv, FieldLike, FormLike } from './textEntry.ts'

/** A clock and its timers, run by hand. */
class Clock {
  now = 1000
  private timers: { at: number; fn: () => void; id: number }[] = []
  private seq = 0
  timer = (fn: () => void, ms: number): (() => void) => {
    const id = ++this.seq
    this.timers.push({ at: this.now + ms, fn, id })
    return () => { this.timers = this.timers.filter((t) => t.id !== id) }
  }
  /** Moves the clock on, running each timer due, in order (a timer that sets another due within the span runs it too). */
  advance(ms = 0): void {
    const end = this.now + ms
    for (;;) {
      this.timers.sort((a, b) => a.at - b.at || a.id - b.id)
      const t = this.timers[0]
      if (!t || t.at > end) break
      this.timers.shift()
      this.now = Math.max(this.now, t.at)
      t.fn()
    }
    this.now = end
  }
}

/** A text field: its value, selection, attributes, liveness and the keys it heard. */
class Field extends EventTarget implements FieldLike {
  tagName: string
  type: string
  maxLength = -1
  readOnly = false
  disabled = false
  form: FormLike | null = null
  selectionStart: number | null = 0
  selectionEnd: number | null = 0
  selectionDirection: string | null = 'none'
  isConnected = true
  shown = true
  inert = false
  attrs = new Map<string, string>()
  keys: string[] = []
  value = ''
  constructor(attrs: Record<string, string> = {}, tagName = 'INPUT', type = 'text') {
    super()
    this.tagName = tagName
    this.type = type
    for (const [k, v] of Object.entries(attrs)) this.attrs.set(k, v)
    this.addEventListener('keydown', (e) => { this.keys.push(`down:${(e as Event & { key: string }).key}${(e as Event & { repeat?: boolean }).repeat ? '*' : ''}`) })
    this.addEventListener('keyup', (e) => { this.keys.push(`up:${(e as Event & { key: string }).key}`) })
  }
  getAttribute(name: string): string | null { return this.attrs.get(name) ?? null }
  setSelectionRange(a: number, b: number, direction = 'none'): void { this.selectionStart = a; this.selectionEnd = b; this.selectionDirection = a === b ? 'none' : direction }
  /** Puts text in the field with a selection, as a test's starting point. */
  holds(value: string, a: number, b = a): this { this.value = value; this.selectionStart = a; this.selectionEnd = b; this.selectionDirection = 'none'; return this }
  get selected(): string { return this.value.slice(this.selectionStart ?? 0, this.selectionEnd ?? 0) }
  closest(sel: string): object | null { return sel.includes('inert') && this.inert ? {} : null }
  checkVisibility(): boolean { return this.shown }
}

/** The console's prompt: the writing aids off. */
const prompt = (): Field => new Field({ autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'go' }, 'TEXTAREA', 'textarea')
/** One of the on-screen keys (inside their root). */
const KEY_EL = { closest: (sel: string) => (sel.includes('data-screen-keys') ? {} : null) }
const PAGE_BUTTON = { closest: () => null }
/** A line of the console, beside its prompt. */
const AROUND = { closest: () => null }

interface Rig {
  clock: Clock
  desk: KeysDesk
  sense: { last: LastDevice | null; pointerAt: number; touchFirst: boolean; keyboardLately: boolean; padAttached: boolean }
  marks: Map<FieldLike, boolean>
  lends: boolean[]
  said: string[]
  shown: FieldLike[]
  focus: { el: unknown }
  consoles: number
  clip: { text: string; reads: number; writes: string[] }
  fields: Field[]
  scopes: Map<FieldLike, unknown>
  /** The buzzes asked for, by kind, and what is selected on the page outside any field. */
  buzzes: string[]
  page: { selection: string }
}

/** The clipboard: a browser's that answers, one that refuses a write (`refuseClip`) or a read (`refuseRead`), or none at all (`noClip`). */
function rig(opts: { touchFirst?: boolean; hands?: Partial<DeskHands>; console?: Field | null | true; refuseClip?: boolean; refuseRead?: boolean; noClip?: boolean } = {}): Rig {
  const clock = new Clock()
  const marks = new Map<FieldLike, boolean>()
  const lends: boolean[] = []
  const said: string[] = []
  const shown: FieldLike[] = []
  const focus = { el: null as unknown }
  const fields: Field[] = []
  const scopes = new Map<FieldLike, unknown>()
  const clip = { text: 'pasted', reads: 0, writes: [] as string[] }
  const buzzes: string[] = []
  const page = { selection: '' }
  const s = { last: null as LastDevice | null, pointerAt: -Infinity, touchFirst: opts.touchFirst === true, keyboardLately: false, padAttached: false }
  const sense: SenseLike = {
    get last() { return s.last },
    get pointerAt() { return s.pointerAt },
    get padAttached() { return s.padAttached },
    facts: (setting: KeysSetting, codeField: boolean, hands: { scan?: boolean; dwell?: boolean }): KeysFacts =>
      ({ setting, last: s.last, keyboardLately: s.keyboardLately, touchFirst: s.touchFirst, codeField, scan: hands.scan === true, dwell: hands.dwell === true, padAttached: s.padAttached }),
  }
  const entry: EntryEnv = {
    key: (type, st, repeat) => Object.assign(new Event(type, { bubbles: true, cancelable: true }), { key: st.key, code: st.code, shiftKey: st.shift === true, ctrlKey: st.ctrl === true, repeat }),
    input: (type, inputType, data) => Object.assign(new Event(type, { bubbles: true, cancelable: type === 'beforeinput' }), { inputType, data }),
    later: (fn) => { clock.timer(fn, 0) },
    active: () => null,
  }
  const r: Rig = { clock, desk: null as unknown as KeysDesk, sense: s, marks, lends, said, shown, focus, consoles: 0, clip, fields, scopes, buzzes, page }
  const env: DeskEnv = {
    entry,
    now: () => clock.now,
    timer: clock.timer,
    active: () => focus.el,
    scopeOf: (f) => scopes.get(f) ?? 'card',
    nextField: (f, back) => {
      const i = fields.indexOf(f as Field)
      return i < 0 ? null : fields[i + (back ? -1 : 1)] ?? null
    },
    firstField: () => fields[0] ?? null,
    focus: (f) => { focus.el = f; r.desk.focusIn(f) },
    hovered: () => false,
    around: (_f, target) => target === AROUND,
    mark: (f, on) => { marks.set(f, on) },
    showSystem: (f) => { shown.push(f) },
    lend: (on) => { lends.push(on) },
    openConsole: () => {
      if (opts.console === undefined) return false
      r.consoles++
      return true
    },
    readClip: () => { if (opts.noClip) return null; clip.reads++; return opts.refuseRead ? Promise.reject(new Error('refused')) : Promise.resolve(clip.text) },
    writeClip: (t) => { if (opts.noClip) return null; if (opts.refuseClip) return Promise.reject(new Error('refused')); clip.text = t; clip.writes.push(t); return Promise.resolve() },
    pageSelection: () => page.selection,
    buzz: (kind) => { buzzes.push(kind) },
    say: (t) => { said.push(t) },
  }
  r.desk = new KeysDesk(env, sense)
  r.desk.setHands({ setting: 'auto', scan: false, dwell: false, system: opts.touchFirst === true, ...opts.hands })
  return r
}

/** Focuses a field as the page would, after `pointer` (a press on the page) when given. */
test('a real key typed puts away keys a pad asked for; the pad asks again', () => {
  const r = rig()
  r.sense.last = 'gamepad'
  const p = prompt()
  focusOn(r, p)
  r.desk.summon()
  assert.equal(r.desk.get().mode, 'open')
  r.sense.last = 'keyboard'
  r.sense.keyboardLately = true
  r.desk.deviceChanged()
  assert.equal(r.desk.get().mode, 'hidden', 'asked for or not, a keyboard under the hands puts them away')
  r.sense.last = 'gamepad'
  r.desk.deviceChanged()
  assert.equal(r.desk.get().mode, 'peek', 'a pad button only offers them again')
  r.desk.summon()
  assert.equal(r.desk.get().mode, 'open', 'select asks again')
})

test('keys on, opened with the keyboard already the last device: the next real key still folds them to the chip', () => {
  const r = rig({ hands: { setting: 'on' } })
  r.sense.last = 'keyboard'
  r.sense.keyboardLately = true
  const p = prompt()
  focusOn(r, p)
  assert.equal(r.desk.get().mode, 'peek', 'on: offered on every field')
  r.desk.summon()
  assert.equal(r.desk.get().mode, 'open')
  // The watcher tells every real key (keyboardSense.ts onKey), though the last device has not changed.
  r.desk.deviceChanged()
  assert.equal(r.desk.get().mode, 'peek', 'put away to the chip, as after any other device')
})

test('a pad\'s press that opens the console opens the keys on its prompt; a card that focuses its own field is only offered', () => {
  const r = rig()
  r.sense.last = 'gamepad'
  r.desk.padPressed()
  r.clock.advance(400)
  const p = prompt()
  focusOn(r, p)
  assert.equal(r.desk.get().mode, 'open', 'the card\'s button or the pad\'s menu opened the console for typing')
  r.desk.padAsk({ control: 'close', repeat: false })
  const f = new Field()
  r.desk.padPressed()
  r.clock.advance(400)
  focusOn(r, f)
  assert.equal(r.desk.get().mode, 'peek', 'a chat line a press brought up is offered, not thrown over the screen')
  const q = prompt()
  r.clock.advance(DESK.summonMs + 1)
  focusOn(r, q)
  assert.equal(r.desk.get().mode, 'peek', 'long after the press, with no controller the browser lists (a headset\'s), a prompt that takes the focus is only offered')
})

/** A controller the browser lists comes to the page (the frame loop tells the watcher, the watcher the desk). */
function attach(r: Rig, on = true): void {
  r.sense.padAttached = on
  r.desk.deviceChanged()
}

test('a controller attached: the prompt gets the keys open by itself, however it took the focus; a chat line is offered and opens at a click', () => {
  for (const last of ['mouse', 'touch', 'pen', 'gamepad', null] as const) {
    const r = rig()
    r.sense.last = last
    attach(r)
    assert.equal(r.desk.get().mode, 'hidden', `${last}: no field, nothing on screen`)
    const p = prompt()
    focusOn(r, p)
    assert.equal(r.desk.get().mode, 'open', `${last}: no press on the page, no pad's press, no summon: the controller being attached is the asking`)
    assert.deepEqual(r.lends, [true], `${last}: the pads are the keys' while they stand open`)
    assert.equal(r.marks.get(p), true)
    // A chat line a card focused by itself, in another card, long after: offered on the chip.
    const f = new Field()
    r.scopes.set(f, 'chat')
    r.clock.advance(5000)
    focusOn(r, f)
    assert.equal(r.desk.get().mode, 'peek', `${last}: a chat line that took the focus by itself is offered, not covered`)
    assert.deepEqual(r.lends, [true, false])
    r.sense.pointerAt = r.clock.now
    r.desk.pointerDown(f)
    assert.equal(r.desk.get().mode, 'open', `${last}: a press on it opens them`)
  }
})

test('a controller first attached with the caret in the prompt opens the keys there; put away, they stay away while it stays', () => {
  const r = rig()
  const p = prompt()
  focusOn(r, p)
  assert.equal(r.desk.get().mode, 'hidden', 'a desktop, nothing used yet: no keys')
  // The press that showed the page the pad: it is the device in use, and it is attached.
  r.sense.last = 'gamepad'
  attach(r)
  assert.equal(r.desk.get().mode, 'open')
  assert.equal(r.desk.get().at, 'g', 'with the pad\'s highlight from the start')
  assert.equal(r.desk.get().pad, true)
  assert.deepEqual(r.lends, [true])
  r.desk.padAsk({ control: 'press', repeat: false })
  assert.equal(p.value, 'g')
  r.desk.padAsk({ control: 'close', repeat: false })
  assert.equal(r.desk.get().mode, 'peek', 'B puts them away to the chip')
  r.desk.deviceChanged()
  r.desk.refresh()
  assert.equal(r.desk.get().mode, 'peek', 'and nothing brings them back while the controller stays attached')
  assert.equal(r.focus.el, p)
  // Asleep and awake again (a wireless pad): attached anew, with the caret still in the prompt.
  attach(r, false)
  assert.equal(r.desk.get().mode, 'peek', 'gone: the pad was the last thing used, the chip stays')
  attach(r)
  assert.equal(r.desk.get().mode, 'open', 'picked up again')
})

test('a controller attached with the caret in a chat line is offered the keys there, not covered by them', () => {
  const r = rig()
  const f = new Field()
  focusOn(r, f)
  assert.equal(r.desk.get().mode, 'hidden')
  attach(r)
  assert.equal(r.desk.get().mode, 'peek', 'the chip: Sloane\'s question is not covered because a pad woke')
  assert.deepEqual(r.lends, [], 'and the pads stay the game\'s')
  r.desk.summon()
  assert.equal(r.desk.get().mode, 'open', 'the pad\'s select opens them')
})

test('a controller attached beside a keyboard that is typed on raises nothing; the mouse after the keyboard neither', () => {
  const r = rig()
  r.sense.last = 'keyboard'
  r.sense.keyboardLately = true
  const p = prompt()
  focusOn(r, p)
  attach(r)
  assert.equal(r.desk.get().mode, 'hidden', 'typing in the console when a pad is plugged in')
  r.sense.last = 'mouse'
  r.desk.deviceChanged()
  assert.equal(r.desk.get().mode, 'hidden')
  const q = prompt()
  r.scopes.set(q, 'another console')
  r.clock.advance(5000)
  focusOn(r, q, true)
  assert.equal(r.desk.get().mode, 'hidden', 'a click into a prompt, the keyboard typed on a minute ago')
  assert.deepEqual(r.lends, [])
  // Ten minutes after the last key the keyboard is no longer taken to be there: the prompt in the caret is offered,
  // and one focused from then on opens.
  r.sense.keyboardLately = false
  r.desk.refresh()
  assert.equal(r.desk.get().mode, 'peek')
  const t = prompt()
  r.scopes.set(t, 'a third console')
  r.clock.advance(5000)
  focusOn(r, t)
  assert.equal(r.desk.get().mode, 'open')
})

test('with a controller attached a real key still puts the keys away, off is still off, and an OK card still comes first', () => {
  const r = rig()
  attach(r)
  const p = prompt()
  focusOn(r, p)
  assert.equal(r.desk.get().mode, 'open')
  r.sense.last = 'keyboard'
  r.sense.keyboardLately = true
  r.desk.deviceChanged()
  assert.equal(r.desk.get().mode, 'hidden', 'a real keyboard under the hands')
  assert.deepEqual(r.lends, [true, false])

  const off = rig({ hands: { setting: 'off' } })
  attach(off)
  focusOn(off, prompt())
  assert.equal(off.desk.get().mode, 'hidden', 'access keys off')
  const late = rig({ hands: { setting: 'off' } })
  focusOn(late, prompt())
  attach(late)
  assert.equal(late.desk.get().mode, 'hidden', 'attached later, still off')

  const b = rig()
  b.desk.setBlocked(true)
  attach(b)
  focusOn(b, prompt())
  assert.equal(b.desk.get().mode, 'peek', 'a card that must be answered first keeps the screen and the pads')
  assert.deepEqual(b.lends, [])
  b.desk.setBlocked(false)
  assert.equal(b.desk.get().mode, 'open', 'answered, the keys the prompt was owed stand open')
})

test('with a controller attached, a prompt swapped inside its card or given the focus back stays as the player left it', () => {
  const r = rig()
  r.sense.last = 'gamepad'
  attach(r)
  const p = prompt()
  focusOn(r, p)
  assert.equal(r.desk.get().mode, 'open')
  r.desk.padAsk({ control: 'close', repeat: false })
  assert.equal(r.desk.get().mode, 'peek')
  // The card swaps the prompt for another (the same card, at once): put away stays put away.
  const q = prompt()
  r.focus.el = q
  r.desk.focusOut(p, q)
  r.desk.focusIn(q)
  assert.equal(r.desk.get().mode, 'peek', 'not thrown open again under the thumb that closed them')
  // The pad's menu takes the focus and gives it back: as it was.
  r.focus.el = null
  r.desk.focusOut(q, PAGE_BUTTON)
  r.desk.focusIn(PAGE_BUTTON)
  r.clock.advance(2000)
  focusOn(r, q)
  assert.equal(r.desk.get().mode, 'peek', 'the menu closing does not open them either')
  // Long after (the console closed and opened again): a prompt focused afresh gets them.
  r.focus.el = null
  r.desk.focusOut(q, PAGE_BUTTON)
  r.desk.focusIn(PAGE_BUTTON)
  r.clock.advance(DESK.graceMs + DESK.returnMs + 1)
  focusOn(r, q)
  assert.equal(r.desk.get().mode, 'open')
})

test('a field handed to the device\'s own keyboard stays handed over when a controller is attached', () => {
  const r = rig({ touchFirst: true })
  r.sense.last = 'touch'
  const p = prompt()
  focusOn(r, p, true)
  r.desk.press('edit')
  r.desk.press('system')
  assert.equal(r.desk.get().mode, 'hidden')
  attach(r)
  assert.equal(r.desk.get().mode, 'hidden', 'the player chose the phone\'s keyboard for this field')
  assert.equal(r.marks.get(p), false)
})

function focusOn(r: Rig, f: Field, pointer = false): void {
  if (pointer) r.sense.pointerAt = r.clock.now
  r.focus.el = f
  r.desk.focusIn(f)
}

test('a pad player: a card that takes the focus by itself gets the chip; asked for, the keys open and borrow the pads', () => {
  const r = rig()
  r.sense.last = 'gamepad'
  const f = new Field()
  focusOn(r, f)
  assert.equal(r.desk.get().mode, 'peek', 'offered, not thrown over the screen')
  assert.deepEqual(r.lends, [], 'the pads stay the game\'s')
  assert.equal(r.marks.get(f), true, 'the device\'s keyboard is kept down meanwhile')
  r.desk.summon()
  assert.equal(r.desk.get().mode, 'open')
  assert.deepEqual(r.lends, [true])
  assert.equal(r.desk.get().at, 'g', 'the highlight starts in the middle of the letters')
  assert.equal(r.desk.get().pad, true)
  r.desk.padAsk({ control: 'press', repeat: false })
  assert.equal(f.value, 'g')
  r.desk.padAsk({ control: 'close', repeat: false })
  assert.equal(r.desk.get().mode, 'peek')
  assert.deepEqual(r.lends, [true, false], 'given back when they close')
  assert.equal(r.focus.el, f, 'closing never takes the caret from the field')
})

test('a phone: a tap on the console\'s prompt opens the keys; a chat line keeps the phone\'s own keyboard', () => {
  const r = rig({ touchFirst: true })
  r.sense.last = 'touch'
  const p = prompt()
  focusOn(r, p, true)
  assert.equal(r.desk.get().mode, 'open')
  assert.equal(r.marks.get(p), true)
  const chat = new Field({ enterkeyhint: 'send' })
  r.scopes.set(chat, 'sloane')
  r.clock.advance(5000)
  focusOn(r, chat, true)
  assert.equal(r.desk.get().mode, 'hidden')
  assert.equal(r.marks.get(p), false, 'the prompt\'s own attributes are given back')
  assert.equal(r.marks.has(chat), false, 'the chat line is never marked')
  // Focused by a card's own effect, with no tap: offered, not opened.
  r.clock.advance(5000)
  const q = prompt()
  r.scopes.set(q, 'other')
  focusOn(r, q)
  assert.equal(r.desk.get().mode, 'peek')
  r.desk.pointerDown(q)
  assert.equal(r.desk.get().mode, 'open', 'a tap on the field asks for them')
  r.desk.padAsk({ control: 'close', repeat: false })
  r.desk.tap(AROUND, 'mouse')
  assert.equal(r.desk.get().mode, 'peek', 'a mouse beside the prompt asks nothing')
  r.desk.tap(PAGE_BUTTON, 'touch')
  assert.equal(r.desk.get().mode, 'peek', 'a finger elsewhere on the page asks nothing')
  r.desk.pointerDown(AROUND)
  assert.equal(r.desk.get().mode, 'peek', 'a finger going down on the console\'s lines (a swipe to read them, perhaps) asks nothing yet')
  r.desk.tap(AROUND, 'touch')
  assert.equal(r.desk.get().mode, 'open', 'a tap on the console\'s lines, beside the prompt, asks for them')
})

test('a real key typed puts the keys away and gives the field its attributes back', () => {
  const r = rig({ touchFirst: true })
  r.sense.last = 'touch'
  const p = prompt()
  focusOn(r, p, true)
  assert.equal(r.desk.get().mode, 'open')
  r.sense.last = 'keyboard'
  r.sense.keyboardLately = true
  r.desk.refresh()
  assert.equal(r.desk.get().mode, 'hidden')
  assert.equal(r.marks.get(p), false)
  assert.deepEqual(r.lends, [true, false])
})

test('one stroke per task: the first goes at once, the next after the page has had its turn', () => {
  const r = rig()
  r.sense.last = 'gamepad'
  const f = new Field()
  focusOn(r, f)
  r.desk.summon()
  r.desk.press('h')
  r.desk.press('i')
  assert.equal(f.value, 'h', 'the second waits')
  assert.deepEqual(f.keys, ['down:h'])
  r.clock.advance(0)
  assert.equal(f.value, 'hi')
  assert.deepEqual(f.keys, ['down:h', 'up:h', 'down:i', 'up:i'], 'each key comes up in a later task, in order')
})

test('a field taken off the page or hidden gets nothing, and the keys let it go', () => {
  const r = rig()
  r.sense.last = 'gamepad'
  const f = new Field()
  focusOn(r, f)
  r.desk.summon()
  f.isConnected = false
  r.desk.press('a')
  assert.equal(f.value, '')
  assert.equal(r.desk.get().mode, 'hidden')
  assert.deepEqual(r.lends, [true, false])
  const g = prompt()
  focusOn(r, g)
  r.desk.summon()
  g.inert = true
  r.desk.refresh()
  assert.equal(r.desk.get().mode, 'hidden', 'a console closed under the keys')
  assert.equal(r.marks.get(g), false)
})

test('a card that swaps one field for another keeps the keys open; a field in another card is only offered', () => {
  const r = rig()
  r.sense.last = 'gamepad'
  const goal = new Field()
  focusOn(r, goal)
  r.desk.summon()
  assert.equal(r.desk.get().mode, 'open')
  // The goal field goes, and the chat line the same card shows takes the focus a moment later.
  r.focus.el = null
  r.desk.focusOut(goal, null)
  r.clock.advance(DESK.graceMs + 10)
  assert.equal(r.desk.get().mode, 'hidden', 'the focus went nowhere: the keys let the field go')
  const chat = new Field()
  r.clock.advance(300)
  focusOn(r, chat)
  assert.equal(r.desk.get().mode, 'open', 'the same card, within a second: still open')
  // Straight from one field to another of another card: offered.
  const other = new Field()
  r.scopes.set(other, 'elsewhere')
  focusOn(r, other)
  assert.equal(r.desk.get().mode, 'peek')
  // A card's field focused long after the last one left: offered.
  r.desk.summon()
  r.focus.el = null
  r.desk.focusOut(other, null)
  r.clock.advance(DESK.stickyMs + 500)
  const late = new Field()
  r.scopes.set(late, 'elsewhere')
  focusOn(r, late)
  assert.equal(r.desk.get().mode, 'peek')
})

test('the focus on one of the keys keeps the field; a scanning player\'s round keeps it while it is shown', () => {
  const r = rig({ hands: { scan: true } })
  r.sense.last = 'mouse'
  const f = prompt()
  focusOn(r, f)
  assert.equal(r.desk.get().mode, 'peek', 'scan on: the keys serve the field')
  r.desk.switchOn(f)
  assert.equal(r.desk.get().mode, 'open', 'the switch pressed on the field asks for them')
  r.focus.el = KEY_EL
  r.desk.focusOut(f, KEY_EL)
  r.desk.focusIn(KEY_EL)
  r.clock.advance(1000)
  assert.equal(r.desk.get().field, f)
  r.desk.press('l')
  assert.equal(f.value, 'l', 'a key pressed with the focus on it types into the field')
  r.focus.el = PAGE_BUTTON
  r.desk.focusIn(PAGE_BUTTON)
  r.clock.advance(1000)
  assert.equal(r.desk.get().field, f, 'the round going on past the page\'s buttons keeps the field')
  f.shown = false
  r.desk.refresh()
  assert.equal(r.desk.get().mode, 'hidden')
})

test('without scanning, the focus going to the page lets the field go after a moment', () => {
  const r = rig()
  r.sense.last = 'gamepad'
  const f = new Field()
  focusOn(r, f)
  r.desk.summon()
  r.focus.el = PAGE_BUTTON
  r.desk.focusOut(f, PAGE_BUTTON)
  r.desk.focusIn(PAGE_BUTTON)
  r.clock.advance(DESK.graceMs - 1)
  assert.equal(r.desk.get().mode, 'open', 'not at once')
  r.clock.advance(2)
  assert.equal(r.desk.get().mode, 'hidden')
})

test('a held Backspace acts at once, again after a pause, then steadily, and comes up once', () => {
  const r = rig()
  r.sense.last = 'gamepad'
  const f = new Field()
  focusOn(r, f)
  r.desk.summon()
  f.value = 'abcdef'
  f.selectionStart = f.selectionEnd = 6
  r.desk.holdStart('Backspace')
  assert.equal(f.value, 'abcde')
  assert.equal(r.desk.get().held, 'Backspace')
  r.clock.advance(DESK.delayMs - 1)
  assert.equal(f.value, 'abcde')
  r.clock.advance(1)
  assert.equal(f.value, 'abcd')
  r.clock.advance(DESK.rateMs * 2)
  assert.equal(f.value, 'ab')
  r.desk.holdEnd('Backspace')
  r.clock.advance(1000)
  assert.equal(f.value, 'ab')
  assert.equal(r.desk.get().held, null)
  assert.deepEqual(f.keys, ['down:Backspace', 'down:Backspace*', 'down:Backspace*', 'down:Backspace*', 'up:Backspace'])
  r.desk.holdStart('a')
  assert.equal(f.value, 'ab', 'a letter is no held key')
})

test('a press on a field the keys will serve marks it before it takes the focus; a press that focuses nothing gives the marks back', () => {
  const r = rig({ touchFirst: true })
  r.sense.last = 'touch'
  const p = prompt()
  r.desk.pointerDown(p)
  assert.equal(r.marks.get(p), true, 'marked before the focus, so the phone\'s keyboard does not rise')
  r.clock.advance(DESK.premarkMs * 2)
  assert.equal(r.marks.get(p), true, 'a finger resting before it lifts keeps the marks')
  r.desk.pointerUp()
  r.clock.advance(DESK.premarkMs - 1)
  r.desk.pointerDown(p)
  r.desk.pointerUp()
  r.clock.advance(DESK.premarkMs - 1)
  assert.equal(r.marks.get(p), true, 'a second tap starts the time again')
  r.clock.advance(1)
  assert.equal(r.marks.get(p), false)
  const chat = new Field()
  r.desk.pointerDown(chat)
  assert.equal(r.marks.has(chat), false, 'a chat line is the phone keyboard\'s')
  r.desk.pointerDown(p)
  focusOn(r, p, true)
  r.clock.advance(DESK.premarkMs * 2)
  assert.equal(r.marks.get(p), true, 'focused and served: the marks stay')
})

test('the system key hands the field to the device\'s keyboard inside the press, and a pad\'s select takes it back', () => {
  const r = rig({ touchFirst: true })
  r.sense.last = 'touch'
  const p = prompt()
  focusOn(r, p, true)
  assert.ok(!r.desk.get().board.rows.flat().some((k) => k.id === 'system'), 'not among the letters: the space bar keeps its room')
  r.desk.press('edit')
  assert.ok(r.desk.get().board.rows.flat().some((k) => k.id === 'system'), 'a touch-first device has the key, on the editing board')
  r.desk.press('system')
  assert.deepEqual(r.shown, [p], 'at once, not in a later task')
  assert.equal(r.desk.get().mode, 'hidden')
  assert.equal(r.marks.get(p), false)
  r.desk.pointerDown(p)
  assert.equal(r.desk.get().mode, 'hidden', 'a tap on it now is the device keyboard\'s')
  r.sense.last = 'gamepad'
  r.desk.summon()
  assert.equal(r.desk.get().mode, 'open')
  // A pad's south button on the key: no gesture, so no device keyboard either; the keys stay.
  r.desk.padAsk({ control: 'close', repeat: false })
  r.desk.summon()
  const sys = r.desk.get().board.rows.findIndex((row) => row.some((k) => k.id === 'system'))
  const rowOf = (id: string | null): number => r.desk.get().board.rows.findIndex((row) => row.some((k) => k.id === id))
  for (let i = 0; i < 8 && rowOf(r.desk.get().at) !== sys; i++) r.desk.padAsk({ control: 'down', repeat: false })
  for (let i = 0; i < 12 && r.desk.get().at !== 'system'; i++) r.desk.padAsk({ control: 'left', repeat: false })
  assert.ok(sys >= 0 && r.desk.get().at === 'system', `the highlight reached the key (${r.desk.get().at})`)
  r.desk.padAsk({ control: 'press', repeat: false })
  assert.equal(r.desk.get().mode, 'open', 'a pad cannot hand the field over')
  assert.deepEqual(r.shown, [p])
  assert.match(r.said.at(-1) ?? '', /from a tap on this key/)
})

test('a field handed to the device\'s keyboard is handed over while it keeps the caret, not for good', () => {
  const r = rig({ touchFirst: true })
  r.sense.last = 'touch'
  const p = prompt()
  focusOn(r, p, true)
  r.desk.press('edit')
  r.desk.press('system')
  assert.equal(r.desk.get().mode, 'hidden')
  r.focus.el = null
  r.desk.focusOut(p, null)
  r.clock.advance(DESK.graceMs)
  r.clock.advance(5000)
  r.desk.pointerDown(p)
  focusOn(r, p, true)
  assert.equal(r.desk.get().mode, 'open', 'tapped again after it lost the caret: the keys serve it again')
})

test('a card that must be answered first folds the keys to the chip and takes the pads back', () => {
  const r = rig()
  r.sense.last = 'gamepad'
  const f = new Field()
  focusOn(r, f)
  r.desk.summon()
  r.desk.setBlocked(true)
  assert.equal(r.desk.get().mode, 'peek')
  assert.deepEqual(r.lends, [true, false])
  r.desk.setBlocked(false)
  assert.equal(r.desk.get().mode, 'open', 'and they come back when it is gone')
})

test('Tab goes to the card\'s next field and the keys stay open there; Ctrl+C copies and Ctrl+V pastes', async () => {
  const r = rig()
  r.sense.last = 'gamepad'
  const a = new Field(), b = new Field()
  r.fields.push(a, b)
  focusOn(r, a)
  r.desk.summon()
  r.desk.press('Tab')
  assert.equal(r.focus.el, b)
  assert.equal(r.desk.get().field, b)
  assert.equal(r.desk.get().mode, 'open')
  r.clock.advance(0)
  b.value = 'hello world'
  b.selectionStart = 6
  b.selectionEnd = 11
  r.desk.press('ctrl')
  r.desk.press('c')
  r.clock.advance(0)
  assert.equal(r.clip.text, 'world')
  // The clipboard has answered: what it holds from now on (something copied in another app) is what Ctrl+V pastes.
  await Promise.resolve()
  await Promise.resolve()
  b.selectionStart = b.selectionEnd = 11
  r.clip.text = '!'
  r.desk.press('ctrl')
  r.desk.press('v')
  await Promise.resolve()
  await Promise.resolve()
  r.clock.advance(0)
  assert.equal(b.value, 'hello world!')
  assert.equal(r.clip.reads, 1)
})

/** Lets promises settle and the tasks they queue run. */
async function settle(r: Rig): Promise<void> {
  for (let i = 0; i < 4; i++) { await Promise.resolve(); r.clock.advance(0) }
}

/** A pad player with the keys open on a field (a pad's press is no person's press on the page, the hardest case for a clipboard). */
function opened(opts: Parameters<typeof rig>[0] = {}, field: Field = new Field()): { r: Rig; f: Field } {
  const r = rig(opts)
  r.sense.last = 'gamepad'
  r.fields.push(field)
  focusOn(r, field)
  r.desk.summon()
  assert.equal(r.desk.get().mode, 'open')
  return { r, f: field }
}

/** The copies the editing board shows as keys, by what a screen reader hears. */
const shelfOf = (r: Rig): string[] => r.desk.get().board.rows.flat().filter((k) => k.kind === 'clip' && k.clip !== -1).map((k) => k.say.replace(/^Paste: /, ''))

test('Ctrl+X cuts once the text is kept somewhere: at once onto the keys\' shelf, and a refused clipboard loses nothing', async () => {
  const { r, f } = opened()
  f.holds('keep this', 5, 9)
  r.desk.press('ctrl')
  r.desk.press('x')
  r.clock.advance(0)
  assert.equal(f.value, 'keep ', 'cut at once: the shelf has the text')
  await settle(r)
  assert.equal(r.clip.text, 'this', 'and the device\'s clipboard has it too')
  assert.equal(r.said.at(-1), 'Cut')
  r.desk.press('edit')
  assert.deepEqual(shelfOf(r), ['this'])
  // The clipboard refuses (a browser that wants a person's own press for it): the text is cut to the shelf, and said so.
  const refused = opened({ refuseClip: true })
  refused.f.holds('secret plan', 0, 6)
  refused.r.desk.press('ctrl')
  refused.r.desk.press('x')
  await settle(refused.r)
  assert.equal(refused.f.value, ' plan')
  assert.match(refused.r.said.at(-1) ?? '', /^Cut to the keys' own shelf only/)
  refused.r.desk.press('edit')
  refused.r.desk.press('paste')
  await settle(refused.r)
  assert.equal(refused.f.value, 'secret plan', 'and Paste puts it back: the clipboard holds something older')
  assert.equal(refused.r.clip.reads, 0, 'the clipboard was not asked')
  assert.equal(refused.r.said.at(-1), 'Pasted the latest copy kept on the keys')
  // Too long for the shelf and refused by the clipboard: kept nowhere, so nothing is cut.
  const long = opened({ refuseClip: true }, new Field({}, 'TEXTAREA', 'textarea'))
  const text = 'x'.repeat(DESK.clipMax + 1)
  long.f.holds(text, 0, text.length)
  long.r.desk.press('ctrl')
  long.r.desk.press('x')
  await settle(long.r)
  assert.equal(long.f.value, text)
  assert.match(long.r.said.at(-1) ?? '', /nothing was cut/)
  // Too long for the shelf, and the clipboard takes it: cut once the clipboard has answered, not before.
  const big = opened({}, new Field({}, 'TEXTAREA', 'textarea'))
  big.f.holds(text, 0, text.length)
  big.r.desk.press('ctrl')
  big.r.desk.press('x')
  big.r.clock.advance(0)
  assert.equal(big.f.value, text, 'not before the clipboard has it')
  await settle(big.r)
  assert.equal(big.f.value, '')
  assert.equal(big.r.clip.text, text)
  // What was selected changed while the clipboard was answering: the cut is not made on other text.
  const moved = opened({}, new Field({}, 'TEXTAREA', 'textarea'))
  moved.f.holds(text, 0, text.length)
  moved.r.desk.press('ctrl')
  moved.r.desk.press('x')
  moved.f.selectionStart = 3
  await settle(moved.r)
  assert.equal(moved.f.value, text)
})

test('Copy takes the field\'s selection, or lines selected on the page; a password\'s never; nothing selected says so', async () => {
  const { r, f } = opened()
  r.desk.press('edit')
  f.holds('echo hello', 5, 10)
  r.desk.press('copy')
  await settle(r)
  assert.equal(r.clip.text, 'hello')
  assert.equal(r.said.at(-1), 'Copied')
  assert.equal(f.value, 'echo hello', 'a copy changes nothing')
  assert.deepEqual([f.selectionStart, f.selectionEnd], [5, 10], 'and leaves the selection')
  assert.deepEqual(shelfOf(r), ['hello'])
  // Nothing selected in the field, lines selected in the console's output: those are copied.
  f.holds('echo hello', 10)
  r.page.selection = 'total 4\ndrwxr-xr-x  home'
  r.desk.press('copy')
  await settle(r)
  assert.equal(r.clip.text, 'total 4\ndrwxr-xr-x  home')
  assert.deepEqual(shelfOf(r), ['total 4 drwxr-xr-x home', 'hello'], 'shown on one line; the text itself keeps its lines')
  // The field's own selection comes first.
  f.holds('echo hello', 0, 4)
  r.desk.press('copy')
  await settle(r)
  assert.equal(r.clip.text, 'echo')
  // Cut never takes the page's lines: they are not the field's to remove.
  f.holds('echo hello', 10)
  r.desk.press('cut')
  await settle(r)
  assert.equal(r.said.at(-1), 'Nothing is selected to cut')
  assert.equal(f.value, 'echo hello')
  // Nothing selected anywhere.
  r.page.selection = ''
  r.desk.press('copy')
  assert.equal(r.said.at(-1), 'Nothing is selected to copy')
  assert.equal(r.clip.writes.length, 3, 'nothing was written for it')
  // A password is never copied or cut, to the clipboard or to the shelf.
  const secret = opened({}, new Field({}, 'INPUT', 'password'))
  secret.f.holds('hunter2', 0, 7)
  secret.r.desk.press('edit')
  secret.r.desk.press('copy')
  secret.r.desk.press('cut')
  secret.r.desk.press('ctrl')
  secret.r.desk.press('ArrowLeft')
  await settle(secret.r)
  assert.equal(secret.r.clip.writes.length, 0)
  assert.deepEqual(shelfOf(secret.r), [])
  assert.equal(secret.f.value, 'hunter2')
  assert.match(secret.r.said.join('|'), /A password is never copied\|A password is never cut/)
})

test('a word about the clipboard stands above the keys for a moment, for the eye; a pad\'s step along the keys is only spoken', async () => {
  const { r, f } = opened()
  assert.equal(r.desk.get().note, null)
  r.desk.press('edit')
  r.desk.press('copy')
  assert.equal(r.desk.get().note, 'Nothing is selected to copy', 'at once: nothing else on the screen changed')
  assert.equal(r.said.at(-1), 'Nothing is selected to copy', 'and a screen reader has the same words')
  r.clock.advance(DESK.noteMs - 1)
  assert.equal(r.desk.get().note, 'Nothing is selected to copy')
  // A later word takes its place and its own full moment.
  f.holds('echo hello', 5, 10)
  r.desk.press('copy')
  await settle(r)
  assert.equal(r.desk.get().note, 'Copied')
  r.clock.advance(DESK.noteMs - 1)
  assert.equal(r.desk.get().note, 'Copied', 'the first word\'s clock does not take the second away early')
  r.clock.advance(1)
  assert.equal(r.desk.get().note, null)
  // A pad's highlight names each key it lands on to a screen reader; that is never a note.
  const before = r.said.length
  r.desk.padAsk({ control: 'right', repeat: false })
  assert.ok(r.said.length > before, 'the key under the highlight is spoken')
  assert.equal(r.desk.get().note, null)
  // The keys put away take their word with them.
  r.desk.press('copy')
  await settle(r)
  assert.equal(r.desk.get().note, 'Copied')
  r.desk.press('hide')
  assert.equal(r.desk.get().mode !== 'open' && r.desk.get().note === null, true)
  // Gone with the desk: its clock is stopped, and a clipboard that answers late writes nothing.
  const { r: q, f: g } = opened()
  g.holds('late', 0, 4)
  q.desk.press('edit')
  q.desk.press('copy')
  q.desk.dispose()
  const said = q.said.length
  await settle(q)
  q.clock.advance(DESK.noteMs * 2)
  assert.equal(q.said.length, said, 'nothing is said by a desk the page let go')
  assert.equal(q.desk.get().note, null)
})

test('the shelf keeps the last three copies, each once, the latest first; a copy\'s key puts it back in; Clear forgets them', async () => {
  const { r, f } = opened()
  r.desk.press('edit')
  assert.equal(r.desk.get().board.rows.flat().find((k) => k.kind === 'clip')?.say, 'Nothing copied yet')
  r.desk.press('clip:none')
  assert.equal(r.said.at(-1), 'Nothing copied yet')
  for (const word of ['one', 'two', 'three', 'two', 'four']) {
    f.holds(word, 0, word.length)
    r.desk.press('copy')
    await settle(r)
  }
  assert.deepEqual(shelfOf(r), ['four', 'two', 'three'], 'three kept, "two" moved to the front when copied again, "one" pushed off')
  f.holds('say ', 4)
  r.desk.press('clip:2')
  await settle(r)
  assert.equal(f.value, 'say three')
  assert.equal(r.clip.text, 'four', 'putting a kept copy in does not touch the device\'s clipboard')
  assert.deepEqual(shelfOf(r), ['four', 'two', 'three'], 'nor the order')
  // Over a selection, as any paste.
  f.holds('say three', 4, 9)
  r.desk.press('clip:0')
  await settle(r)
  assert.equal(f.value, 'say four')
  r.desk.press('clear')
  assert.deepEqual(shelfOf(r), [])
  assert.match(r.said.at(-1) ?? '', /forgotten/)
  assert.ok(!r.desk.get().board.rows.flat().some((k) => k.kind === 'clear'))
  // The shelf is the desk's, not the field's: another field of the page gets the same copies.
  f.holds('kept', 0, 4)
  r.desk.press('copy')
  await settle(r)
  const other = new Field()
  r.fields.push(other)
  focusOn(r, other)
  r.desk.summon()
  r.desk.press('edit')
  assert.deepEqual(shelfOf(r), ['kept'])
})

test('Paste puts in the device\'s clipboard, and the keys\' latest copy where the browser keeps its clipboard from the page', async () => {
  // A browser that hands it over: what is on the device's clipboard goes in, whatever the shelf holds.
  const ok = opened()
  ok.f.holds('abc', 0, 3)
  ok.r.desk.press('edit')
  ok.r.desk.press('copy')
  await settle(ok.r)
  ok.r.clip.text = 'from another app'
  ok.f.holds('', 0)
  ok.r.desk.press('paste')
  await settle(ok.r)
  assert.equal(ok.f.value, 'from another app', 'the clipboard took the copy, so it is asked, and holds something newer')
  // A browser that refuses the read (a pad's press is no person's press; a permission not given).
  const refused = opened({ refuseRead: true })
  refused.r.desk.press('edit')
  refused.r.desk.press('paste')
  await settle(refused.r)
  assert.equal(refused.f.value, '')
  assert.equal(refused.r.said.at(-1), 'The clipboard could not be read')
  refused.f.holds('ls -la', 0, 6)
  refused.r.desk.press('copy')
  await settle(refused.r)
  refused.f.holds('', 0)
  refused.r.desk.press('paste')
  await settle(refused.r)
  assert.equal(refused.f.value, 'ls -la', 'what was copied here can be pasted here')
  assert.equal(refused.r.said.at(-1), 'Pasted the latest copy kept on the keys')
  // The same from Ctrl+V, among the letters.
  refused.r.desk.press('edit')
  refused.r.desk.press('ctrl')
  refused.r.desk.press('v')
  await settle(refused.r)
  assert.equal(refused.f.value, 'ls -lals -la')
  // A page with no clipboard at all (an insecure origin): copy and paste work from the shelf, and say so.
  const none = opened({ noClip: true })
  none.r.desk.press('edit')
  none.r.desk.press('paste')
  assert.equal(none.r.said.at(-1), 'Pasting is not allowed here')
  none.f.holds('pwd', 0, 3)
  none.r.desk.press('copy')
  assert.match(none.r.said.at(-1) ?? '', /^Copied to the keys' own shelf only/)
  none.f.holds('', 0)
  none.r.desk.press('paste')
  await settle(none.r)
  assert.equal(none.f.value, 'pwd')
  none.f.holds('pwd', 0, 3)
  none.r.desk.press('cut')
  await settle(none.r)
  assert.equal(none.f.value, '', 'cut to the shelf')
  assert.match(none.r.said.at(-1) ?? '', /^Cut to the keys' own shelf only/)
  // An empty clipboard and an empty shelf.
  const empty = opened()
  empty.r.clip.text = ''
  empty.r.desk.press('edit')
  empty.r.desk.press('paste')
  await settle(empty.r)
  assert.equal(empty.r.said.at(-1), 'The clipboard is empty')
})

test('Ctrl+C with lines of the page selected copies them, and the prompt never hears it as a stop', async () => {
  const p = prompt()
  const { r } = opened({}, p)
  let stops = 0
  // The console's prompt: Ctrl+C with nothing selected in it stops the job (and takes the key).
  p.addEventListener('keydown', (e) => {
    const k = e as Event & { key: string; ctrlKey: boolean }
    if (k.ctrlKey && k.key === 'c' && p.selectionStart === p.selectionEnd) { stops++; e.preventDefault() }
  })
  r.page.selection = 'drwxr-xr-x  home'
  r.desk.press('ctrl')
  r.desk.press('c')
  await settle(r)
  assert.equal(stops, 0)
  assert.equal(r.clip.text, 'drwxr-xr-x  home')
  assert.ok(!p.keys.includes('down:c'), 'the key never went to the prompt')
  assert.equal(r.desk.get().keys.ctrl, false, 'Ctrl was used up')
  // Nothing selected on the page: it is the prompt's stop, as before.
  r.page.selection = ''
  r.desk.press('ctrl')
  r.desk.press('c')
  await settle(r)
  assert.equal(stops, 1)
  assert.equal(r.clip.writes.length, 1)
  // Selected in the prompt itself: the page leaves it, and the keys copy it (the page's lines are not asked about).
  p.holds('cat notes', 4, 9)
  r.page.selection = 'something else'
  r.desk.press('ctrl')
  r.desk.press('c')
  await settle(r)
  assert.equal(stops, 1)
  assert.equal(r.clip.text, 'notes')
})

test('Select and the arrows stretch a selection through the field; Cut takes it and selecting ends', async () => {
  const { r, f } = opened()
  f.holds('rm -rf build dist', 17)
  r.desk.press('edit')
  r.desk.press('select')
  assert.equal(r.desk.get().keys.select, true)
  for (let i = 0; i < 4; i++) { r.desk.press('ArrowLeft'); r.clock.advance(0) }
  assert.equal(f.selected, 'dist')
  assert.equal(f.selectionDirection, 'backward')
  r.desk.press('ctrl')
  r.desk.press('ArrowLeft')
  r.clock.advance(0)
  assert.equal(f.selected, 'build dist', 'Ctrl goes with it: a word more')
  r.desk.press('ArrowRight')
  r.clock.advance(0)
  assert.equal(f.selected, 'uild dist', 'the moving end comes back')
  assert.ok(f.keys.includes('down:ArrowLeft'), 'the field heard the arrows as keys')
  r.desk.press('Home')
  r.clock.advance(0)
  assert.equal(f.selected, 'rm -rf build dist')
  r.desk.press('cut')
  await settle(r)
  assert.equal(f.value, '')
  assert.equal(r.clip.text, 'rm -rf build dist')
  assert.equal(r.desk.get().keys.select, false, 'the cut ends selecting')
  // All selects everything, as Ctrl+A does.
  f.holds('one two', 3)
  r.desk.press('all')
  r.clock.advance(0)
  assert.equal(f.selected, 'one two')
  // Off, the arrows only move the caret.
  r.desk.press('ArrowLeft')
  r.clock.advance(0)
  assert.deepEqual([f.selectionStart, f.selectionEnd], [0, 0])
})

test('a key held offers its other characters: a slide picks one and a lift types it; slid away, nothing; a quick tap, the key', () => {
  const { r, f } = opened()
  // A quick tap: down, up before the wait is over.
  r.desk.keyDown('e', true)
  r.clock.advance(DESK.moreMs - 1)
  assert.equal(r.desk.get().more, null)
  r.desk.keyLeft()
  r.desk.press('e')
  r.clock.advance(DESK.moreMs)
  assert.equal(f.value, 'e')
  assert.equal(r.desk.get().more, null, 'the wait ended with the tap')
  // Held: the digit first, then the accents; the first is the one a lift types.
  r.desk.keyDown('e', true)
  r.clock.advance(DESK.moreMs)
  assert.deepEqual(r.desk.get().more, { key: 'e', options: ['3', 'é', 'è', 'ê', 'ë', 'ē', 'ę', 'ě'], at: 0 })
  r.desk.moreEnd(true)
  r.clock.advance(0)
  assert.equal(f.value, 'e3')
  assert.equal(r.desk.get().more, null)
  // A slide to another, then the lift.
  r.desk.keyDown('e', true)
  r.clock.advance(DESK.moreMs)
  r.desk.morePick(1)
  assert.equal(r.desk.get().more?.at, 1)
  r.desk.morePick(99)
  assert.equal(r.desk.get().more?.at, 7, 'no further than the last')
  r.desk.morePick(1)
  r.desk.moreEnd(true)
  r.clock.advance(0)
  assert.equal(f.value, 'e3é')
  assert.deepEqual(f.keys.slice(-2), ['down:é', 'up:é'], 'typed as a key of its own')
  // Slid away from all of them, or the press cancelled: nothing is typed, the key itself included.
  r.desk.keyDown('e', true)
  r.clock.advance(DESK.moreMs)
  r.desk.morePick(-1)
  r.desk.moreEnd(true)
  r.desk.keyDown('e', true)
  r.clock.advance(DESK.moreMs)
  r.desk.moreEnd(false)
  r.clock.advance(0)
  assert.equal(f.value, 'e3é')
  // The finger left the key before the wait was over: nothing is offered.
  r.desk.keyDown('e', true)
  r.desk.keyLeft()
  r.clock.advance(DESK.moreMs * 2)
  assert.equal(r.desk.get().more, null)
  // A capital offers capitals, and its accent uses up a one-letter Shift as the letter would.
  r.desk.press('shift')
  r.desk.keyDown('e', true)
  r.clock.advance(DESK.moreMs)
  assert.deepEqual(r.desk.get().more?.options.slice(0, 2), ['3', 'É'])
  r.desk.morePick(1)
  r.desk.moreEnd(true)
  r.clock.advance(0)
  assert.equal(f.value, 'e3éÉ')
  assert.equal(r.desk.get().keys.shift, 'off')
  // A key that acts while held (Backspace) and a key that types nothing offer none, however long held.
  for (const id of ['Backspace', 'shift', 'Enter', 'space']) {
    r.desk.keyDown(id, true)
    r.clock.advance(DESK.moreMs * 2)
    assert.equal(r.desk.get().more, null, id)
    r.desk.keyLeft()
  }
  // Another finger's press puts an offer away; the keys put away take it with them.
  r.desk.keyDown('a', true)
  r.clock.advance(DESK.moreMs)
  assert.equal(r.desk.get().more?.key, 'a')
  r.desk.keyDown('s', true)
  assert.equal(r.desk.get().more, null)
  r.clock.advance(DESK.moreMs)
  assert.equal(r.desk.get().more?.key, 's')
  r.desk.padAsk({ control: 'close', repeat: false })
  assert.equal(r.desk.get().more, null)
  assert.equal(r.desk.get().mode, 'peek')
  r.desk.moreEnd(true)
  r.clock.advance(0)
  assert.equal(f.value, 'e3éÉ', 'nothing left to type')
})

test('a finger on a key is answered on the hand: a letter, a key that types nothing, an offer, each step; a mouse is not', () => {
  const { r } = opened()
  r.desk.keyDown('a', true)
  r.desk.keyLeft()
  r.desk.keyDown('shift', true)
  r.desk.keyDown('Backspace', true)
  r.desk.keyDown('space', true)
  assert.deepEqual(r.buzzes, ['key', 'mod', 'mod', 'key'])
  // A mouse, a switch's click and a pad press nothing with a finger: no buzz, though a held key still offers its characters.
  r.buzzes.length = 0
  r.desk.keyDown('a', false)
  r.desk.press('a')
  r.desk.padAsk({ control: 'press', repeat: false })
  assert.deepEqual(r.buzzes, [])
  r.desk.keyDown('o', false)
  r.clock.advance(DESK.moreMs)
  assert.equal(r.desk.get().more?.key, 'o')
  assert.deepEqual(r.buzzes, ['more'], 'the offer itself is felt')
  r.desk.morePick(2)
  r.desk.morePick(2)
  r.desk.morePick(-1)
  r.desk.morePick(0)
  assert.deepEqual(r.buzzes, ['more', 'step', 'step'], 'one for each character reached, none for the same again or for none')
  r.desk.moreEnd(false)
  // Away or only offered, the keys answer nothing.
  r.buzzes.length = 0
  r.desk.padAsk({ control: 'close', repeat: false })
  r.desk.keyDown('a', true)
  r.desk.caretStep(1)
  assert.deepEqual(r.buzzes, [])
})

test('a slide along the space bar walks the caret, a character a step, and stretches the selection while selecting is on', () => {
  const { r, f } = opened()
  f.holds('hello', 5)
  r.desk.caretStep(-1)
  r.desk.caretStep(-1)
  r.clock.advance(0)
  r.clock.advance(0)
  assert.equal(f.selectionStart, 3)
  r.desk.caretStep(1)
  r.clock.advance(0)
  assert.equal(f.selectionStart, 4)
  assert.deepEqual(r.buzzes, ['step', 'step', 'step'])
  assert.equal(f.value, 'hello', 'no space was typed')
  r.desk.press('edit')
  r.desk.press('select')
  r.desk.caretStep(-1)
  r.desk.caretStep(-1)
  r.clock.advance(0)
  r.clock.advance(0)
  assert.equal(f.selected, 'll')
})

test('off is never on screen, even summoned; a card that must be answered first is not covered by a summon', () => {
  const r = rig({ console: true, hands: { setting: 'off' } })
  r.sense.last = 'gamepad'
  const f = new Field()
  focusOn(r, f)
  r.desk.summon()
  assert.equal(r.desk.get().mode, 'hidden')
  assert.deepEqual(r.lends, [])
  const b = rig({ console: true })
  b.sense.last = 'gamepad'
  b.desk.setBlocked(true)
  b.desk.summon()
  assert.equal(b.consoles, 0, 'no console opened under the card')
})

test('asked for a field the keys do not serve is not kept: a pad picked up later offers them on a chat line, and opens them on the prompt', () => {
  const r = rig()
  r.sense.last = 'mouse'
  const f = new Field()
  focusOn(r, f, true)
  assert.equal(r.desk.get().mode, 'hidden', 'a desktop\'s click into a chat line: no keys')
  r.clock.advance(3000)
  r.sense.last = 'gamepad'
  attach(r)
  assert.equal(r.desk.get().mode, 'peek', 'the chip, not the keys thrown open: the click was not kept as an asking')
  assert.deepEqual(r.lends, [])

  const c = rig()
  c.sense.last = 'mouse'
  const p = prompt()
  focusOn(c, p, true)
  assert.equal(c.desk.get().mode, 'hidden', 'a desktop\'s click into the console: no keys')
  c.clock.advance(3000)
  c.sense.last = 'gamepad'
  attach(c)
  assert.equal(c.desk.get().mode, 'open', 'the prompt is what a pad picked up there is for')
  // A headset\'s controller is in no list the browser gives the page: in use without being attached, it is offered.
  const h = rig()
  h.sense.last = 'mouse'
  const hp = prompt()
  focusOn(h, hp, true)
  h.clock.advance(3000)
  h.sense.last = 'headset'
  h.desk.deviceChanged()
  assert.equal(h.desk.get().mode, 'peek')
})

test('reopened on another board, the pad\'s highlight is on its first key and the pad types', () => {
  const r = rig()
  r.sense.last = 'gamepad'
  const f = new Field()
  focusOn(r, f)
  r.desk.summon()
  r.desk.padAsk({ control: 'layer', repeat: false })
  assert.equal(r.desk.get().keys.layer, 'numbers')
  r.desk.padAsk({ control: 'close', repeat: false })
  r.desk.summon()
  const at = r.desk.get().at
  assert.ok(at !== null, 'a highlight on the numbers board')
  r.desk.padAsk({ control: 'press', repeat: false })
  r.clock.advance(0)
  assert.equal(f.value.length, at === 'Escape' || at === 'Tab' ? 0 : 1, `pressed ${at}`)
})

test('summoned after the pad\'s menu took the focus, the keys go back to the field the player was in', () => {
  const r = rig()
  r.sense.last = 'gamepad'
  const a = new Field(), b = new Field()
  r.fields.push(a, b)
  focusOn(r, b)
  r.focus.el = null
  r.desk.focusOut(b, PAGE_BUTTON)
  r.desk.focusIn(PAGE_BUTTON)
  r.clock.advance(DESK.graceMs + 1)
  assert.equal(r.desk.get().field, null)
  r.desk.summon()
  assert.equal(r.focus.el, b, 'not the first field on the page')
  assert.equal(r.desk.get().mode, 'open')
})

test('the prompt given the focus back as the pad\'s menu closes is as it was: offered stays offered', () => {
  const r = rig()
  r.sense.last = 'gamepad'
  const p = prompt()
  focusOn(r, p)
  assert.equal(r.desk.get().mode, 'peek')
  r.focus.el = null
  r.desk.focusOut(p, PAGE_BUTTON)
  r.desk.focusIn(PAGE_BUTTON)
  r.clock.advance(2000)
  r.desk.padPressed()
  r.clock.advance(100)
  focusOn(r, p)
  assert.equal(r.desk.get().mode, 'peek', 'choosing Ghost view on the menu does not throw the keys open over the console')
})

test('the pad types: the highlight steps, Shift and the layer change the board, a held south button repeats letters only', () => {
  const r = rig()
  r.sense.last = 'gamepad'
  const f = new Field()
  focusOn(r, f)
  r.desk.summon()
  r.desk.padAsk({ control: 'right', repeat: false })
  assert.equal(r.desk.get().at, 'h')
  assert.equal(r.said.at(-1), 'h', 'the highlighted key is said')
  r.desk.padAsk({ control: 'shift', repeat: false })
  assert.equal(r.desk.get().keys.shift, 'once')
  r.desk.padAsk({ control: 'press', repeat: false })
  r.clock.advance(0)
  assert.equal(f.value, 'H')
  r.desk.padAsk({ control: 'press', repeat: true })
  r.clock.advance(0)
  assert.equal(f.value, 'Hh', 'held, it types again')
  r.desk.padAsk({ control: 'layer', repeat: false })
  assert.equal(r.desk.get().board.layer, 'numbers')
  r.desk.padAsk({ control: 'layer', repeat: false })
  assert.equal(r.desk.get().board.layer, 'symbols')
  r.desk.padAsk({ control: 'layer', repeat: false })
  assert.equal(r.desk.get().board.layer, 'edit', 'the editing board comes round after the symbols')
  r.desk.padAsk({ control: 'layer', repeat: false })
  assert.equal(r.desk.get().board.layer, 'letters')
  r.desk.padAsk({ control: 'space', repeat: false })
  r.desk.padAsk({ control: 'back', repeat: false })
  r.clock.advance(0)
  assert.equal(f.value, 'Hh')
  // On the Shift key itself, a held south button does not flip it on and off.
  r.desk.padAsk({ control: 'down', repeat: false })
  for (let i = 0; i < 12 && r.desk.get().at !== 'shift'; i++) r.desk.padAsk({ control: 'left', repeat: false })
  assert.equal(r.desk.get().at, 'shift')
  r.desk.padAsk({ control: 'press', repeat: false })
  assert.equal(r.desk.get().keys.shift, 'once')
  r.desk.padAsk({ control: 'press', repeat: true })
  assert.equal(r.desk.get().keys.shift, 'once')
  r.desk.padAsk({ control: 'enter', repeat: false })
  r.clock.advance(0)
  assert.deepEqual(f.keys.slice(-2), ['down:Enter', 'up:Enter'])
})

test('summoned with no field: the first field shown, else the console, whose prompt then opens them', () => {
  const r = rig({ console: prompt() })
  r.sense.last = 'gamepad'
  const a = new Field()
  r.fields.push(a)
  r.desk.summon()
  assert.equal(r.focus.el, a)
  assert.equal(r.desk.get().mode, 'open')
  const r2 = rig({ console: prompt() })
  r2.sense.last = 'gamepad'
  r2.desk.summon()
  assert.equal(r2.consoles, 1)
  r2.clock.advance(300)
  const p = prompt()
  focusOn(r2, p)
  assert.equal(r2.desk.get().mode, 'open', 'the prompt the console focuses gets them open')
  const r3 = rig()
  r3.sense.last = 'gamepad'
  r3.desk.summon()
  assert.equal(r3.desk.get().mode, 'hidden', 'nowhere to type: nothing')
})

test('the keys serve under the policy keyboardSense.ts sets (the desk adds no rule of its own)', () => {
  for (const last of ['keyboard', 'mouse', 'touch', 'pen', 'gamepad', 'headset', null] as const) for (const touchFirst of [true, false]) for (const code of [true, false]) for (const padAttached of [true, false]) for (const keyboardLately of [true, false]) {
    const r = rig({ touchFirst })
    r.sense.last = last
    r.sense.padAttached = padAttached
    r.sense.keyboardLately = keyboardLately
    const f = code ? prompt() : new Field()
    focusOn(r, f, true)
    const served = keysServe({ setting: 'auto', last, keyboardLately, touchFirst, codeField: code, scan: false, dwell: false, padAttached })
    assert.equal(r.desk.get().mode !== 'hidden', served, `${last} touch=${touchFirst} code=${code} pad=${padAttached} keyboard lately=${keyboardLately}`)
  }
})

test('let go, the desk gives everything back', () => {
  const r = rig()
  r.sense.last = 'gamepad'
  const f = new Field()
  focusOn(r, f)
  r.desk.summon()
  r.desk.dispose()
  assert.equal(r.marks.get(f), false)
  assert.deepEqual(r.lends, [true, false])
})
