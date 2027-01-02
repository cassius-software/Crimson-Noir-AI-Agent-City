// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It decides what a person inside the headset is told, asked and allowed, frame by frame: the
 * page's cards and panels are never shown there, so without this a wearer meets buttons that do nothing and questions
 * they cannot see. It holds the wearer's comfort settings, the black that hides a jump of the view (xrComfort.ts
 * XrFade), the safety form and the notices on the plate (xrPlate.ts), the wearer's own menu and the questions put to
 * them (xrMenu.ts), the reminder to take a break, and where the words and the menu stand. It draws nothing
 * (xrView.ts does) and acts on nothing (engine.ts does): it is handed the clock, the head's place in the headset's own
 * space and a few facts, and it answers with what to show and which row was picked.
 *
 * The words and the menu are placed in the headset's own space (the wearer's room), and the head rig carries that space
 * through the city: so they stand still for the wearer while a stick walks them, a snap turns them or a car drives them,
 * and move only when the wearer's own head has turned or stepped away.
 *
 * While the menu or a question is up, or the wearer cannot see the city (the headset's own menu over it, the headset off
 * the head), the body stands and a car is braked (`holding`): nothing walks on behind a wearer's back. What they were to
 * read waits for them (pass): the safety form for the first who puts the headset on, however late, and for whoever has it
 * on after it was off for a while.
 *
 * The flash rule (docs/headset.md, part 5) is kept here for all that the mode draws or turns: the rows of the menu have a
 * clock each (xrMenu.ts XrPace), and everything round them one between them: the words, the speed, the light of the whole
 * city where a press of the wearer's changes it (light), and every turn and jump of the view that black does not hide
 * (turned, jumped). What a hand does comes before what the city has to say: the words always leave it one change.
 * Privacy: the head's place is read to put words in front of it and is kept nowhere.
 * Nothing here has been seen in a physical headset: the times and distances are proposals.
 * What breaks if it is removed? A wearer sees no word, has no menu, cannot leave from inside, and every seat they take
 * jumps the view in plain sight.
 */
import { HEADSET_NOTICE_SHORT } from './headsetNotice.ts'
import { breakDue, comfortText, nextComfort, XR_COMFORT_DEFAULTS, XR_COMFORT_FIELDS, XR_FADE, XR_FADE_BLACK, XrFade, type XrComfort, type XrLocalHead } from './xrComfort.ts'
import { askMenu, menuRowAt, wearerMenu, XrMenu, XrPace, type XrMenuItem } from './xrMenu.ts'
import { dashText, PlateFollow, plateKey, plateRows, wheelPose, type PlatePose, type PlateRow, type PlateSize } from './xrPlate.ts'

/** The wearer's times (ms) and places (m). Proposals: none has been tried on a headset. */
export const WEARER = Object.freeze({
  /** The short safety form stands alone on the plate this long at a session's start, when the wearer asks for it, and for
   *  whoever has the headset on after nobody had for `backMs`. Only the time it stands before their eyes counts. */
  safetyMs: 12_000,
  /** After it, how the menu is opened stays on the plate this long, or until it has been opened. */
  hintMs: 20_000,
  /** A notice's time on the plate: the page's own toast's. */
  noteMs: 6_000,
  /** The newest notices kept. */
  notes: 3,
  /** The view stays black at a session's start until the headset has given a pose and this many frames after it have come
   *  one on another with less than `stallMs` between them (the first frame that draws the city builds what it is drawn
   *  with, and stands still while it does), but never longer than `blindMs`; then it eases clear (xrComfort.ts XR_FADE
   *  startHoldMs, startInMs). */
  steadyFrames: 3,
  stallMs: 100,
  blindMs: 3_000,
  /** The reminder to take a break stays this long. */
  breakMs: 20_000,
  /** Longer than this without a frame, nobody wore it: a headset that is off the head draws none. A frame that took the
   *  machine so long counts for this much, so that a slow one is neither left in the dark nor told that it was gone. */
  goneMs: 1_000,
  /** Nobody saw the city for this long: the next to see it may be somebody else, and is told what the first was told. */
  backMs: 10_000,
  /** So long without it is a break taken. */
  restMs: 600_000,
  /** A press this soon after the menu or a question came up was meant for the city: it picks nothing. */
  settleMs: 500,
  /** After a press was taken the next waits this long: a finger that shakes takes a row once. So does a turn of the view
   *  after the last one, and the words after any change round them: three that come fast are spread over the second. */
  againMs: 340,
  /**
   * How often the city's facts are read again, for the plate and the speed: just under twice a second. At speed the metres
   * of a caption and the figures of the dash are others every time they are asked, and of the three changes a second that
   * the flash rule allows a place (xrMenu.ts XR_PACE) one is kept for the wearer's own hand (free). What the wearer or the
   * city does by itself (a notice, a question, a setting) is read at once, and shown when the rule allows: half a second
   * later at most while nothing but the words changes, and with the next turn while the wearer turns the view.
   */
  readMs: 510,
  /** The menu: this far in front of the eyes, its middle this far under them. A question's answers stand lower, so that
   *  its words, over them (xrView.ts), are what a level look meets first. */
  menuAhead: 1.3,
  menuDrop: 0.12,
  askDrop: 0.33,
  /** The menu comes back in front of a wearer who has turned this far from it (rad) or moved this far (m). */
  menuTurn: 1,
  menuStray: 0.7,
  /** The speed at the wheel, like an instrument: this far ahead of the driver's eye and this far under it. */
  dash: Object.freeze({ ahead: 0.9, down: 0.44 }),
})

/** What the plate and the menu read of the city, a few times a second. */
export interface WearerFacts {
  /** What the hand's press would do now ('Enter the car: trigger'), or null. */
  prompt: string | null
  /** The caption lines of the moment, the most important first; empty with captions off. */
  captions: readonly string[]
  captionsOn: boolean
  mic: 'live' | 'muted' | 'off'
  driving: { kmh: number; gear: string; limitKmh: number } | null
  clock: string | null
  /** What opens the wearer's menu, in words (xrInput.ts XrWords.menu), or '' where nothing does. */
  menuBy: string
}

/** A question the city waits on: two answers, the safe one first and highlighted. */
export interface WearerQuestion {
  title: string
  body: string
  settle(yes: boolean): void
}

/** How the wearer reads: the page's caption size and contrast settings, and the system's wish for less motion. */
export interface WearerReading { size: PlateSize; contrast: boolean; calm: boolean }

/** What the head rig (head.ts HeadRig) lends for a frame: the head in the headset's space, the body's point in the city, the way from one to the other. */
export interface WearerRig {
  readonly posed: boolean
  readonly headAt: Readonly<XrLocalHead>
  readonly body: Readonly<PlatePose>
  toCity(p: Readonly<PlatePose>, out: PlatePose): PlatePose
}

/** What the wearer is shown this frame (xrView.ts XrViewFrame, less the camera and its exposure). */
export interface WearerView {
  contrast: boolean
  /** 0 clear, 1 black. */
  fade: number
  plate: { key: string; rows: readonly PlateRow[]; size: PlateSize; pose: PlatePose } | null
  dash: { text: string; pose: PlatePose } | null
  menu: { key: string; title: string; rows: readonly XrMenuItem[]; highlight: number; above: boolean; below: boolean; pose: PlatePose } | null
}

/** A menu panel as menuRowAt reads it (xrView.ts menuPanel makes one for a pose and a number of rows). */
export type WearerPanel = Parameters<typeof menuRowAt>[1]
type Ray = Parameters<typeof menuRowAt>[0]

interface Note { title: string; body: string; until: number; told: boolean }

/** What the plate and the speed say, written from one reading of the city. */
interface Words {
  readonly rows: readonly PlateRow[]
  readonly key: string
  readonly dash: string | null
  readonly driving: boolean
  readonly size: PlateSize
  readonly contrast: boolean
  /** The newest notice, where one is among the rows, and the question they put. */
  readonly note: Note | null
  readonly ask: WearerQuestion | null
}

const pose = (): PlatePose => ({ x: 0, y: 0, z: 0, yaw: 0 })
const TAU = Math.PI * 2
const wrap = (a: number): number => a - TAU * Math.floor((a + Math.PI) / TAU)
const NO_FACTS: WearerFacts = Object.freeze({ prompt: null, captions: Object.freeze([]), captionsOn: false, mic: 'off', driving: null, clock: null, menuBy: '' })
const NO_WORDS: Words = Object.freeze({ rows: Object.freeze([]), key: plateKey([]), dash: null, driving: false, size: 'normal', contrast: false, note: null, ask: null })

export class XrWearer {
  /** How the wearer plays (xrComfort.ts), from the page's store or the menu. */
  comfort: XrComfort = XR_COMFORT_DEFAULTS
  reading: WearerReading = { size: 'normal', contrast: false, calm: false }
  /** The dip through black, a fresh one each session. */
  fade = new XrFade()
  /** The clock of the flash rule for all that is not a row of the menu: the words, the speed, the city's light, its turns. */
  private readonly around = new XrPace()
  readonly menu = new XrMenu(this.around)
  /** When the wearer's hand last made the whole city another picture: a turn, an hour, a jump that showed. */
  private turnedAt = Number.NEGATIVE_INFINITY

  private readonly panelOf: (pose: PlatePose, rows: number) => WearerPanel
  private readonly plateFollow = new PlateFollow()
  private readonly notes: Note[] = []
  private question: WearerQuestion | null = null
  /** The question is what the menu shows and takes an answer to (it is not the wearer's own). */
  private asking = false
  /** What is in the picture as a menu is a question's, answered or not: its words are on the plate. */
  private asked = false
  /** The wearer asked for their menu, and the flash rule has not let it come up yet. */
  private wanted = false
  /** A press that was made while the light was still on its way (pick): to the row the head had come to, or null for a
   *  push of the stick; and the row that was lit as it was made. */
  private waiting: { row: number | null; lit: string | undefined } | null = null
  private facts: WearerFacts = NO_FACTS
  /** When the session began on the frames' clock, moved on by the time nobody wore it; NaN outside one. */
  private began = Number.NaN
  /** The last frame's time. */
  private frameAt = 0
  /** The session's first black has been let go of: the headset has said where the head is and the frames flow, or it has taken too long. */
  private begun = false
  /** Frames in a row, up to the last at `lastAt`, that had a pose and came without a stall (while the first black lasts). */
  private steady = 0
  private lastAt = Number.NaN
  private seen = true
  /** The first black still hides more than it shows. */
  private dark = false
  /** What is drawn is before the wearer's eyes: as of the last frame. */
  private sight = false
  /** Somebody has seen the city in this session. */
  private met = false
  /** How long nobody has worn it, since somebody last saw the city. */
  private gone = 0
  /** The plate stood before the wearer's eyes in the last frame. */
  private readable = false
  private safetyUntil = Number.NEGATIVE_INFINITY
  private hintUntil = Number.NEGATIVE_INFINITY
  /** Session time the last break reminder came up at, and when it goes. */
  private breakAt = 0
  private breakUntil = Number.NEGATIVE_INFINITY
  private openedAt = Number.NEGATIVE_INFINITY
  /** When a press last took a row. */
  private pickedAt = Number.NEGATIVE_INFINITY
  /** The gaze rested on a row when it was last asked (aim). */
  private onRow = false
  private readAt = Number.NEGATIVE_INFINITY
  /** Something was said, asked or changed: the city is read at the next frame, whatever readMs says. */
  private stale = false
  /** The menu's rows have not been given the newest facts yet. */
  private behind = false
  /** The words in the picture, and the newest ones, until they are. */
  private words: Words = NO_WORDS
  private next: Words | null = null

  /** Where the menu stands in the headset's own space. */
  private readonly menuAt = pose()
  private readonly platePose = pose()
  private readonly dashPose = pose()
  private readonly menuPose = pose()
  private readonly view: WearerView = { contrast: false, fade: 0, plate: null, dash: null, menu: null }

  constructor(panelOf: (pose: PlatePose, rows: number) => WearerPanel) {
    this.panelOf = panelOf
  }

  /** A headset is worn: a session is up. */
  get worn(): boolean {
    return !Number.isNaN(this.began)
  }

  /** The body stands and presses are not the city's: the menu or a question is up, or the menu is on its way, or the wearer cannot see the city. */
  get holding(): boolean {
    return this.worn && (!this.seen || this.menu.open || this.wanted)
  }

  /** The wearer cannot see the city (`looking`): their presses are nobody's, the menu's neither. */
  get away(): boolean {
    return this.worn && !this.seen
  }

  /** A session starts: black until the headset sees, the safety form first, nothing left over from an earlier one. */
  begin(now: number): void {
    this.fade = new XrFade()
    this.begun = false
    this.steady = 0
    this.lastAt = Number.NaN
    this.dark = true
    this.sight = false
    this.met = false
    this.gone = 0
    this.readable = false
    this.notes.length = 0
    this.facts = NO_FACTS
    this.words = NO_WORDS
    this.next = null
    this.began = now
    this.frameAt = now
    this.seen = true
    this.breakAt = 0
    this.breakUntil = Number.NEGATIVE_INFINITY
    this.close()
    this.menu.reset()
    this.safety(now)
    this.hintUntil = this.safetyUntil + WEARER.hintMs
  }

  /** The session ended: nothing is shown and nothing is held. A question still waiting is the page's again. */
  end(): void {
    this.began = Number.NaN
    this.close()
    this.menu.reset()
    this.notes.length = 0
    this.fade = new XrFade()
  }

  /**
   * Something the wearer is shown has changed: a setting, a mute, a seat taken or left (whose black hides the plate's
   * going). The city and the menu's rows are read again at the next frame.
   */
  refresh(): void {
    this.stale = true
  }

  /** Whether the wearer sees the city (xrSession.ts XrHost.looking). */
  looking(on: boolean): void {
    this.seen = on
  }

  /** The short safety form, alone on the plate for a while. */
  safety(now: number): void {
    this.safetyUntil = now + WEARER.safetyMs
    this.stale = true
  }

  /** One of the page's toasts, for a wearer who cannot see the page; one said under the safety form waits for it to go. */
  say(title: string, body: string, now: number): void {
    if (!this.worn) return
    this.notes.push({ title, body, until: Math.max(now, this.safetyUntil) + WEARER.noteMs, told: false })
    if (this.notes.length > WEARER.notes) this.notes.shift()
    this.stale = true
  }

  /**
   * A question the city waits on, or null when it was answered or withdrawn elsewhere: then what is still in the picture
   * of the last one takes no answer any more. It comes up in the headset at the first frame that finds the wearer able to
   * see it, with the safety form gone (frame): until then it waits, and no press answers what nobody has read.
   */
  put(question: WearerQuestion | null): void {
    this.question = question
    this.stale = true
    if (this.asking) this.close()
  }

  /** What is up as a menu takes nothing from now on, and goes from the picture as the flash rule lets it (xrMenu.ts tick). */
  private close(): void {
    this.asking = false
    this.wanted = false
    this.waiting = null
    this.menu.hide()
    this.stale = true
  }

  /** The question comes up; false while the flash rule holds it back. */
  private putUp(now: number): boolean {
    if (!this.raise(this.question!.title, askMenu(), now)) return false
    this.asking = true
    this.asked = true
    return true
  }

  /** A list comes up: a press already on its way picks nothing, and it is placed at the next pose, before the wearer. */
  private raise(title: string, items: readonly XrMenuItem[], now: number): boolean {
    const m = this.menu, was = m.drawn ? m.title : null
    if (!m.show(title, items, now)) return false
    // One that was closed a moment ago and is still in the picture stays where it stands: its rows may be others, no more.
    if (was !== title) this.menuAt.yaw = Number.NaN
    this.openedAt = now
    this.onRow = false
    this.wanted = false
    this.waiting = null
    this.stale = true
    return true
  }

  /**
   * The wearer asked for their menu, or asked it away; a question sent away is refused. `from`: when the press began, for
   * one that has to be held. One that began before a question was up, or as it had just come, was meant for what was there
   * before and refuses nothing: nobody has read it.
   */
  toggle(now: number, from = now): void {
    if (!this.worn || !this.seen) return
    if (!this.menu.open) { this.wanted = !this.wanted; this.open(now); return }
    if (!this.asking) this.close()
    else if (this.settled(from)) this.settle(false)
  }

  /** The wearer's own menu, once it was asked for and may come up. */
  private open(now: number): void {
    if (!this.wanted || !this.raise('Headset menu', this.items(), now)) return
    this.asked = false
    this.hintUntil = Number.NEGATIVE_INFINITY
  }

  /** The wearer's own rows, as things stand now. */
  private items(): XrMenuItem[] {
    const c = this.comfort, f = this.facts
    return wearerMenu({
      comfort: XR_COMFORT_FIELDS.map((field) => ({ id: field, ...comfortText(field, c) })),
      captions: f.captionsOn, mic: f.mic, driving: f.driving !== null, clock: f.clock,
    })
  }

  /** The wearer sees what is drawn: the session's first black is over, and neither the headset is off nor its own menu over the city. */
  private get sees(): boolean {
    return this.sight && this.seen
  }

  /** The stick's push on the highlight (-1..1, +y down); true when it moved. */
  steer(y: number, now: number): boolean {
    return this.sees && this.menu.stick(y, now)
  }

  /** The row of the menu a ray in the city meets, or null; `held`: the one a gaze rested on already (xrMenu.ts menuRowAt). */
  private rowAt(ray: Ray, held: number | null = null): number | null {
    if (!this.menu.open || !this.sees || Number.isNaN(this.menuAt.yaw)) return null
    return menuRowAt(ray, this.panelOf(this.menuPose, this.menu.window().rows.length), held)
  }

  /**
   * Where the wearer looks, for hands with no stick, or null while a hand holds one: the row it comes to rest on is
   * highlighted. True when the highlight moved.
   */
  aim(ray: Ray | null, now: number): boolean {
    if (!this.sees) return false
    const row = ray && this.rowAt(ray, this.menu.aimed)
    this.onRow = row !== null
    return this.menu.aim(row, now)
  }

  /** What is up has been there long enough for a press to be meant for it, a question with its own words over it. */
  private settled(now: number): boolean {
    return now - this.openedAt >= WEARER.settleMs && (!this.asking || this.words.ask === this.question)
  }

  /** A press may take a row: the menu is up and seen, and neither it nor the last press is too fresh. */
  private ready(now: number): boolean {
    return this.menu.open && this.sees && this.settled(now) && now - this.pickedAt >= WEARER.againMs
  }

  /**
   * The highlighted row taken: its id for the engine to act on, or null (nothing up, a press too soon after it came up
   * or after the last one, or a question, which is answered here). While the light is still on its way, to the row the
   * wearer has just turned their head to or by a push of the stick that is owed, the press waits for it (late): it was
   * not made for the row they have left.
   */
  pick(now: number): string | null {
    const m = this.menu
    this.waiting = null
    if (!this.ready(now)) return null
    if (m.coming !== null || m.owes) { this.waiting = { row: m.coming, lit: this.lit?.id }; return null }
    return this.taken(m.pick(now), now)
  }

  /**
   * The press that waited for the light (pick), once the light has come: ask once a frame, after steer() and aim().
   * Nothing for a row that is guarded (xrMenu.ts XrMenuItem.guard), which has to be lit as it is pressed; nothing once the
   * head has gone on to another row or from all of them, or the push was taken back.
   */
  late(now: number): string | null {
    const w = this.waiting, m = this.menu, ready = this.ready(now)
    if (w === null || (ready && (w.row === null ? m.owes : m.coming === w.row))) return null
    this.waiting = null
    const item = this.lit, meant = w.row === null ? item?.id !== w.lit : m.coming === null && this.onRow
    return ready && meant && item?.guard !== true ? this.taken(m.pick(now), now) : null
  }

  /** The row that is lit. */
  private get lit(): XrMenuItem | undefined {
    const { rows, at } = this.menu.window()
    return rows[at]
  }

  /**
   * A pinch or a tap, with no stick to have moved the highlight. A gaze-and-pinch headset says where the eyes were
   * (`ray`): that row and no other. A bare hand takes the row the wearer's head is turned to. One that is on no row
   * takes nothing: a hand pinches for many reasons.
   */
  tap(ray: Ray | null, now: number): string | null {
    if (!ray) return this.onRow ? this.pick(now) : null
    const row = this.ready(now) ? this.rowAt(ray) : null
    return row === null ? null : this.taken(this.menu.pick(now, row), now)
  }

  private taken(item: XrMenuItem | null, now: number): string | null {
    if (!item) return null
    this.pickedAt = now
    this.stale = true
    if (!this.asking) return item.id
    this.settle(item.id === 'allow')
    return null
  }

  /** The question answered, once. */
  private settle(yes: boolean): void {
    const q = this.question
    this.question = null
    this.close()
    q?.settle(yes)
  }

  /** The setting `field` moved on to its next choice; the new settings, or null for a row that is no setting. */
  turn(field: string): XrComfort | null {
    const f = XR_COMFORT_FIELDS.find((x) => x === field)
    if (!f) return null
    this.comfort = nextComfort(this.comfort, f)
    return this.comfort
  }

  /**
   * Whether the city may turn round the wearer at `now`, by a snap of the stick: ask before the hands are read (xrInput.ts
   * mayTurn). Every point of the view shows something else then; as it does in another light, or after a jump that shows.
   * A turn is never what keeps the menu or a word waiting: what comes in the same frame is one change with it (XrPace).
   */
  mayTurn(now: number): boolean {
    return this.around.since(now) === 0 || (this.around.left(now) >= 1 && Math.abs(now - this.turnedAt) >= WEARER.againMs)
  }

  /** It has. */
  turned(now: number): void {
    this.around.mark(now)
    this.turnedAt = now
  }

  /**
   * Whether the light of the whole city may change at `now` (somebody has put the clock on, or back), and if so it counts
   * as a turn does. False: ask again at the next frame.
   */
  light(now: number): boolean {
    if (!this.worn) return true
    if (!this.mayTurn(now)) return false
    this.turned(now)
    return true
  }

  /**
   * Whether the view may jump at `now`: into a seat or out of one, back over the body, or to wherever a room or a program
   * has put it. Black hides that where the wearer wants it to and the last black is long enough ago; a jump that would
   * show waits its turn. Ask before a press that moves the body, and before the head is posed (head.ts mayJump).
   */
  mayJump(now: number): boolean {
    return (this.comfort.fade && this.fade.ready(now)) || this.mayTurn(now)
  }

  /** It has (head.ts takeJump). */
  jumped(now: number): void {
    if (!(this.comfort.fade && this.fade.dip(now))) this.turned(now)
  }

  /**
   * The words may change now: one change is left for the wearer's hand after theirs, so that the stick is answered at once
   * however much the city has to say; and the last change round them is not too fresh, or is this very moment's.
   */
  private free(now: number): boolean {
    const since = this.around.since(now)
    return since === 0 || (this.around.left(now) >= 2 && since >= WEARER.againMs)
  }

  /**
   * The time since the last frame, given to what it belongs to. The session's own time (its first black, the break) is
   * the time somebody wore it, and the words' time is the time they could be read: under a black, while the headset is
   * off the head or its own menu lies over the city, and behind the wearer's own menu, it stands still.
   */
  private pass(now: number): void {
    const from = this.frameAt, since = Math.max(0, now - from), worn = this.seen ? Math.min(since, WEARER.goneMs) : 0
    this.frameAt = now
    this.began += since - worn
    this.gone += since - worn
    const unread = this.readable ? since - worn : since
    if (unread === 0) return
    if (this.safetyUntil > from) this.safetyUntil += unread
    if (this.hintUntil > from) this.hintUntil += unread
    if (this.breakUntil > from) this.breakUntil += unread
    for (const n of this.notes) n.until += unread
  }

  /** Whether the wearer sees the menu now. What their hands did while they could not was for something else (xrMenu.ts unseen), and a press on its way as they can again picks nothing. */
  private look(now: number, posed: boolean): void {
    if (this.dark && this.begun && this.view.fade < 0.5) this.dark = false
    const sight = this.seen && posed && !this.dark
    // A page that drew nothing for so long may never have been told that the headset was off.
    if (sight && (!this.sight || this.gone >= WEARER.backMs)) this.back(now)
    if (sight) this.gone = 0
    if (!this.seen) this.wanted = false
    if (!sight && this.menu.open) { this.menu.unseen(now); this.onRow = false; this.waiting = null }
    this.sight = sight
  }

  /**
   * Somebody sees the city, for the first time or again. After WEARER.backMs that nobody did it may be somebody else, and
   * nothing outside can tell: so the safety form comes again, and after it how the menu is opened. What was up waits
   * behind the form, a question to be asked anew, the wearer's own menu to be opened anew.
   */
  private back(now: number): void {
    this.openedAt = now
    if (this.gone >= WEARER.restMs) this.breakAt = now - this.began
    if (this.met && this.gone >= WEARER.backMs) {
      if (this.menu.open) this.close()
      this.safety(now)
      this.hintUntil = this.safetyUntil + WEARER.hintMs
      for (const n of this.notes) n.until = this.safetyUntil + WEARER.noteMs
    }
    this.met = true
  }

  /** A row of the plate reminds the wearer to take a break; true once, as it comes up. */
  private remind(now: number): boolean {
    const session = now - this.began
    if (!breakDue(session, this.breakAt, this.comfort.breakMin)) return false
    this.breakAt = session
    this.breakUntil = now + WEARER.breakMs
    this.stale = true
    return true
  }

  /**
   * One headset frame, after the hands and once the head is posed: what to show. `read` is asked for the city's facts
   * every WEARER.readMs, and at once when something was said, asked or changed. The same object is handed back every
   * frame. `came` is told, once a frame at most, when something comes up that wants the wearer's eyes: a question, a
   * notice on the plate, a break that falls due.
   */
  frame(now: number, dt: number, rig: WearerRig, read: () => WearerFacts, came?: () => void): WearerView {
    const v = this.view
    this.pass(now)
    // Nothing but black until the headset has seen: the view before that stands at the bare origin and means nothing.
    // The first frames that draw the city may stand still while they build what it is drawn with: that passes in the
    // black too. Once frames with a pose follow one on another it eases clear, however long that took to come.
    if (!this.begun) {
      this.steady = rig.posed && now - this.lastAt < WEARER.stallMs ? this.steady + 1 : 0
      this.lastAt = now
      if (this.steady >= WEARER.steadyFrames || !(now - this.began < WEARER.blindMs)) {
        this.begun = true
        this.fade = new XrFade()
        this.fade.dip(now, XR_FADE.startHoldMs, XR_FADE.startInMs)
      }
    }
    v.fade = this.begun ? this.fade.tick(now) : 1
    this.look(now, rig.posed)
    this.menu.tick(now)
    this.open(now)
    let news = false
    if (this.question && !this.asking && this.sees && now >= this.safetyUntil && this.putUp(now)) news = true
    if (this.remind(now)) news = true
    if (this.stale || now - this.readAt >= WEARER.readMs) {
      this.stale = false
      this.readAt = now
      this.facts = read()
      this.next = this.write(now)
      this.behind = true
    }
    if (this.behind && (this.asking || !this.menu.open || this.menu.renew(this.items(), now))) this.behind = false
    const own = this.menu.drawn && !this.asked
    this.draw(now, v.fade >= XR_FADE_BLACK, own)
    const w = this.words
    v.contrast = w.contrast
    v.menu = this.menu.drawn && rig.posed ? this.menuView(rig, now) : null
    // The plate: in front of the wearer on foot, following their head after a pause; an instrument of the car at the
    // wheel. Out of the way while their own menu is up, but not while a question is: it holds what is asked, and stands
    // with the answers, wherever the wearer was looking as it came.
    const plate = w.rows.length > 0 && !own, over = plate && v.menu !== null
    if (over) Object.assign(this.platePose, this.menuPose)
    else if (plate && w.driving) wheelPose(rig.body, rig.body.yaw, this.platePose)
    // In full black it is put before the wearer, not sent there: the first pose of a session is not where it stood.
    else if (plate) {
      const f = this.plateFollow
      rig.toCity(v.fade >= 1 ? f.snap(rig.headAt) : f.update(rig.headAt, dt, this.reading.calm, this.free(now)), this.platePose)
      if (f.jumped) this.around.mark(now)
    }
    v.plate = plate ? { key: w.key, rows: w.rows, size: w.size, pose: this.platePose } : null
    // Where it would come up on foot is kept before the wearer while it is not there, so that it is in front of them as
    // it appears and as they step out of a car, and does not come round from where it last stood.
    if (!plate || over || w.driving) this.plateFollow.snap(rig.headAt)
    if (w.dash !== null) {
      const b = rig.body, d = WEARER.dash
      this.dashPose.x = b.x - Math.sin(b.yaw) * d.ahead
      this.dashPose.y = b.y - d.down
      this.dashPose.z = b.z - Math.cos(b.yaw) * d.ahead
      this.dashPose.yaw = b.yaw
      v.dash = { text: w.dash, pose: this.dashPose }
    } else v.dash = null
    this.readable = plate && this.sees && v.fade < 0.5
    // A notice is felt as it can first be read: not under the safety form, nor behind the wearer's own menu.
    if (this.readable && w.note && !w.note.told) { w.note.told = true; news = true }
    if (news) came?.()
    return v
  }

  /** The newest words into the picture, as soon as the flash rule lets them (free); at once where nobody sees them change. */
  private draw(now: number, black: boolean, own: boolean): void {
    const n = this.next, w = this.words
    if (!n) return
    const looks = n.size !== w.size || n.contrast !== w.contrast
    const same = !looks && n.key === w.key && n.dash === w.dash && n.driving === w.driving
    const hidden = black || (own && !looks && n.dash === w.dash && n.driving === w.driving)
    if (!same && !hidden) {
      // Other letters or colours change the menu as well.
      if (!this.free(now) || (looks && this.menu.drawn && !this.menu.shift(now))) return
      this.around.mark(now)
    }
    // From here on the question can be read, and so answered.
    if (n.ask !== w.ask) this.openedAt = now
    this.words = n
    this.next = null
  }

  private menuView(rig: WearerRig, now: number): NonNullable<WearerView['menu']> {
    this.place(rig.headAt, now)
    rig.toCity(this.menuAt, this.menuPose)
    const m = this.menu, w = m.window()
    const above = w.rows[0]?.id === 'moreAbove', below = w.rows[w.rows.length - 1]?.id === 'moreBelow'
    return { key: m.key(), title: m.title, rows: w.rows, highlight: w.at, above, below, pose: this.menuPose }
  }

  /** The menu stands where it came up, in the wearer's room, until they have turned or stepped away from it. */
  private place(h: Readonly<XrLocalHead>, now: number): void {
    const at = this.menuAt
    if (!Number.isNaN(at.yaw)) {
      const dx = at.x - h.x, dz = at.z - h.z, d = Math.hypot(dx, dz)
      const toward = Math.atan2(-dx, -dz)
      if (Math.abs(d - WEARER.menuAhead) <= WEARER.menuStray && Math.abs(wrap(toward - h.yaw)) <= WEARER.menuTurn) return
      if (!this.menu.shift(now)) return
    }
    at.x = h.x - Math.sin(h.yaw) * WEARER.menuAhead
    at.y = h.y - (this.asked ? WEARER.askDrop : WEARER.menuDrop)
    at.z = h.z - Math.cos(h.yaw) * WEARER.menuAhead
    at.yaw = h.yaw
  }

  /** What the plate and the speed have to say, from the newest facts and what is waiting to be said. */
  private write(now: number): Words {
    const f = this.facts, notes = this.notes
    while (notes.length > 0 && notes[0].until <= now) notes.shift()
    const q = this.asking ? this.question : null
    const hint = f.menuBy !== '' && now < this.hintUntil ? `Menu: ${f.menuBy}` : null
    const rows = plateRows({
      safety: now < this.safetyUntil ? HEADSET_NOTICE_SHORT : null,
      ask: q ? { title: q.title, body: q.body } : null,
      notices: notes,
      // Not beside a question: the press it speaks of would be the answer.
      prompt: q ? null : f.prompt ?? hint,
      captions: f.captions,
      mic: f.mic,
      driving: f.driving,
      clock: f.clock,
      breakDue: now < this.breakUntil,
    })
    return {
      rows, key: plateKey(rows), dash: f.driving ? dashText(f.driving) : null, driving: f.driving !== null,
      size: this.reading.size, contrast: this.reading.contrast,
      note: rows.some((r) => r.kind === 'notice') ? notes[notes.length - 1] ?? null : null, ask: q,
    }
  }

  /** For the page's ?debug readout and the browser check: what is shown and set, and nothing of where the wearer is. */
  describe(): { worn: boolean; away: boolean; menu: string | null; highlighted: string | null; asking: boolean; rows: string[]; fade: number; comfort: XrComfort } {
    const m = this.menu
    return {
      worn: this.worn, away: this.away, menu: m.open ? m.title : null, highlighted: m.open ? this.lit?.id ?? null : null,
      asking: this.asking, rows: this.worn ? this.words.rows.map((r) => r.text) : [], fade: this.view.fade, comfort: this.comfort,
    }
  }
}
