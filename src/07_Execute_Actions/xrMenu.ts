// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? A wearer in the experimental headset mode cannot reach one button of the page: they cannot
 * turn captions on, recentre, change a comfort setting, answer a question an agent asked, or leave, except by taking the
 * headset off. This is the one thing they are offered instead, a short list in the city: the wearer's own menu
 * (wearerMenu) and every question put to them (askMenu) are the same thing. XrMenu keeps the list, the highlighted row
 * and the rows on show; it is moved by a stick held up or down, by a pointer or a gaze resting on a row (menuRowAt says
 * which), or by both, and one press picks. The words that are only read, and never picked, are xrPlate.ts's.
 * Pure: it imports nothing, reads no browser global, draws nothing, and is handed every time and ray. The comfort
 * settings arrive as plain labels and values: this file knows none of them.
 * One rule runs through it: a press made by accident, or one made for what stood there a moment ago, must not do what
 * cannot be taken back. So the list never wraps, an opening menu waits for the stick to come to rest, a question opens
 * on Refuse and does so again for a wearer who has been away from it, a pointer that merely happened to rest on Allow
 * does not choose it, and a page turned once too often never has the way out under the finger that turned it.
 * The words are English literals, as the HUD's are, in plain letters any font has.
 * UNCONFIRMED on real hardware: no wearer has used this menu; its times and thresholds are proposals.
 * What breaks if it is removed? A wearer can change nothing and cannot leave without taking the headset off, and an agent
 * that asks for something waits for an answer they have no way to give.
 */

/** One row. `value` is what the setting stands at now, drawn beside the label. */
export interface XrMenuItem {
  id: string
  label: string
  value?: string
  /** The menu stays open after this row is picked (a setting stepped to its next value, the clock moved an hour). */
  keep?: boolean
  /**
   * A pointer that rests where this row comes up as the menu opens, or as the wearer sees it again (XrMenu.unseen), does
   * not highlight it: it has to come onto the row from somewhere else. For the answer that cannot be taken back (askMenu)
   * and the row that ends the session (wearerMenu).
   */
  guard?: boolean
}

/**
 * The menu's numbers, all proposals.
 *
 * - `push`, `rest`: how far the stick is tilted to move the highlight, and how far back it must come to count as let go
 *   (0..1; the same as a snap turn's, 04_Connect_Hardware/xrInput.ts XR_TURN).
 * - `firstRepeatMs`, `repeatMs`: a stick held on moves again after the first, then every second one. 340 ms is just
 *   under three rows a second, on purpose (XR_PACE), and it leaves a wearer with an unsteady hand the time to stop.
 * - `dwellMs`: how long a pointer rests on a row before the row lights. A head that trembles four times a second or
 *   faster is never on one side of a line for this long (half of a quarter second is 125 ms), so it lights nothing, and
 *   neither does one that only passes over the rows on its way to something else.
 * - `rowsShown`: the rows of a page, its "More" rows among them (XrMenu).
 */
export const XR_MENU: Readonly<{
  push: number
  rest: number
  firstRepeatMs: number
  repeatMs: number
  dwellMs: number
  rowsShown: number
}> = Object.freeze({ push: 0.6, rest: 0.3, firstRepeatMs: 500, repeatMs: 340, dwellMs: 130, rowsShown: 8 })

/**
 * The flash rule as this mode keeps it (docs/headset.md, part 5): no place in the wearer's view changes more than
 * `changes` times in any second, however small it is. `spanMs` is that second and a frame or two, since a frame is
 * seldom shown exactly when it was due.
 */
export const XR_PACE: Readonly<{ changes: number; spanMs: number }> = Object.freeze({ changes: 3, spanMs: 1020 })

/**
 * One place in the wearer's view, and when what is drawn there last changed. Ask it before something else is drawn
 * there (may), and tell it when it was (mark). Changes made in the same moment are one: they are seen in one picture.
 * Only the distance between two times counts, so a clock that was set back does not hold a place until the old time has
 * come round again.
 */
export class XrPace {
  /** The last changes, the newest first, ms. */
  private readonly at: number[] = Array.from({ length: XR_PACE.changes }, () => Number.NEGATIVE_INFINITY)

  /** Whether something else may be drawn here at `nowMs`. */
  may(nowMs: number): boolean {
    return nowMs === this.at[0] || this.left(nowMs) > 0
  }

  /** How many more changes this place may make after `nowMs`, once what it shows now is drawn. */
  left(nowMs: number): number {
    let n = 0
    for (const t of this.at) if (!(Math.abs(nowMs - t) <= XR_PACE.spanMs)) n++
    return n
  }

  /** How long ago the newest change was, ms: 0 in the moment of it, Infinity where there was none. */
  since(nowMs: number): number {
    return Math.abs(nowMs - this.at[0])
  }

  mark(nowMs: number): void {
    if (nowMs === this.at[0]) return
    for (let i = this.at.length - 1; i > 0; i--) this.at[i] = this.at[i - 1]
    this.at[0] = nowMs
  }

  /** What was drawn at `other` is drawn here from now on, or was a moment ago: this place has been through all that either has. */
  join(other: XrPace): void {
    const all = [...new Set([...this.at, ...other.at])].sort((a, b) => b - a)
    for (let i = 0; i < this.at.length; i++) this.at[i] = all[i] ?? Number.NEGATIVE_INFINITY
  }

  clear(): void {
    this.at.fill(Number.NEGATIVE_INFINITY)
  }
}

/** What fills a page under the last item. */
const BLANK: XrMenuItem = Object.freeze({ id: '', label: '' })

/** `index` brought onto a list of `n` rows; anything that is no row is the first. */
const onList = (index: number, n: number): number =>
  Number.isInteger(index) && index > 0 ? Math.min(index, Math.max(0, n - 1)) : 0

/**
 * The list a wearer picks from, and the row that is highlighted. Feed it once a frame while it is open: first pick() on
 * a press, which was made for the row that was lit in the frame before and must not take one that lights only in this
 * one; then stick() with the stick, and aim() with the row under the pointer (or null); then tick(). Whichever of stick
 * and pointer moved last has the highlight, so a hand that merely rests, pointing at the panel, does not fight the other
 * hand's stick.
 *
 * A list longer than XR_MENU.rowsShown comes in pages. Where there is more, the top row of a page reads "More above" or
 * the bottom one "More below", with how many: picking it turns the page. A wearer with bare hands or a gaze has no stick
 * to scroll with, and without these rows could never reach what is on the later pages. A stick passes over them and
 * turns the page by itself. Every page has the same number of rows, the last filled up with empty ones, so nothing
 * shifts under a pointer as it turns; and since the bottom row of a page is "More below" or an empty one, a finger that
 * presses there once too often picks nothing.
 *
 * Everything that alters the picture goes through one door (redraw), which keeps a clock for every row (XrPace): each
 * may change three times in any second and no more, whatever hands, head and city do at once. What a wearer does by hand
 * is never lost to it, only drawn later: a push is owed (one at most), a page that was asked for turns, and a menu that
 * was closed takes no press from that moment on and goes from the picture when it may.
 */
export class XrMenu {
  /** What is being asked or offered, drawn above the rows. */
  title = ''
  /** It takes the wearer's hand: up, and not closed. */
  open = false
  /** It is in the picture: while it is open, and after that for as long as the flash rule keeps it there (tick). */
  drawn = false
  /**
   * The highlighted item's place in `items`; while a "More" row or nothing is highlighted, the item a stick goes on
   * from. Read it: show(), stick(), aim() and pick() move it. To draw the highlight, use window().at.
   */
  index = 0
  /** The row on show the pointer was last seen on, or null. Read it, for menuRowAt's `held`: aim() sets it. */
  aimed: number | null = null
  /**
   * The row the pointer has come onto and that is not lit yet: it has not rested there for XR_MENU.dwellMs, or the light
   * may not move so soon. Null when there is none, so when the light has caught up with the pointer. Read it: a press
   * made while it is set was made for a light that is still on its way.
   */
  coming: number | null = null

  private list: readonly XrMenuItem[] = Object.freeze([])
  /** What the highlight is on: the item at `index`, a "More" row of that item's page, or (an empty row) nothing. */
  private on: 'item' | 'above' | 'below' | 'nothing' = 'item'
  /** The way the stick is held: 1 down, -1 up, 0 let go. */
  private held = 0
  /** The stick has been at rest since the menu opened. */
  private rested = false
  /** When a held stick moves the highlight again, ms. */
  private nextAt = 0
  /** A push that has not moved the highlight yet: 1 down, -1 up, 0 none. */
  private owed = 0
  /** How often the pointer has been asked since the wearer could first see these rows, up to 2. */
  private looks = 0
  /** When the pointer came onto the row that is `coming`. */
  private cameAt = 0
  /** The pointer put the highlight where it is, not the stick. */
  private pointed = false
  /** The "More" row that was picked and whose page has not turned yet, or null. */
  private turning: number | null = null
  /** The clock of each row on show, from the top. */
  private readonly places: readonly XrPace[] = Array.from({ length: XR_MENU.rowsShown }, () => new XrPace())
  /** The clock of what changes as the menu comes and goes and is no row of it (xrWearer.ts: the words behind it). */
  private readonly around: XrPace

  constructor(around: XrPace = new XrPace()) {
    this.around = around
  }

  get items(): readonly XrMenuItem[] {
    return this.list
  }

  /** A push of the stick is owed: the highlight will move as soon as it may. */
  get owes(): boolean {
    return this.owed !== 0
  }

  /**
   * Opens the menu at `nowMs`, or replaces what it holds, with the item at `index` highlighted. A stick that is held as
   * this is called moves nothing until it has come back to rest once: it was pushed for something else (walking, most
   * often). Called again with rows of the same ids and `menu.index`, it leaves the page, the highlight and what is known
   * of the pointer as they are; but it waits for the stick anew, so for a changed value there is renew(). False, and
   * nothing done, while the picture may not change: ask again at the next frame.
   */
  show(title: string, items: readonly XrMenuItem[], nowMs: number, index = 0): boolean {
    const at = onList(index, items.length), same = this.open && this.sameRows(items)
    const up = this.redraw(nowMs, () => {
      if (!same || at !== this.index) this.on = 'item'
      this.list = Object.freeze([...items])
      this.title = title
      this.index = at
      this.drawn = true
    })
    if (!up) return false
    if (!same) { this.aimed = null; this.coming = null; this.looks = 0; this.pointed = false }
    this.letGo()
    this.open = true
    return true
  }

  /**
   * The same rows with their values as they are now (a setting stepped, the clock gone on). It touches nothing else, a held
   * stick included, so it may be called as often as the values are read. False, and nothing changed, when the menu is
   * closed, when the rows are not the same ones (that is another menu, for show()), or while one of the rows that differ
   * may not change yet.
   */
  renew(items: readonly XrMenuItem[], nowMs: number): boolean {
    if (!this.open || !this.sameRows(items)) return false
    return this.redraw(nowMs, () => { this.list = Object.freeze([...items]) })
  }

  /** Closed: it takes nothing from now on, and tick() takes it out of the picture. */
  hide(): void {
    this.open = false
    this.letGo()
  }

  /** Closed, gone and forgotten at once, the clocks with it: for a session's start and its end, when nobody is looking. */
  reset(): void {
    this.hide()
    this.drawn = false
    this.around.clear()
    for (const p of this.places) p.clear()
  }

  /** Once a frame, after the hands: a menu that was closed leaves the picture, and a page that was asked for turns. */
  tick(nowMs: number): void {
    if (this.drawn && !this.open) this.redraw(nowMs, () => { this.drawn = false })
    const at = this.turning
    if (at === null || !this.redraw(nowMs, () => this.turn(at))) return
    this.turning = null
    this.coming = null
  }

  /**
   * The stick's up or down this frame (`y` in -1..1, +y down, as a pad's; xrInput.ts XrMapper.menuY) at `nowMs`. One
   * push moves the highlight one row; held, it moves again after XR_MENU.firstRepeatMs and then every XR_MENU.repeatMs.
   * It stops at both ends and never wraps: a stick held a moment too long comes to rest on a row the wearer can expect.
   * A push the picture may not follow yet is owed, one at most, and moves the highlight as soon as it may, unless it is
   * taken back by a push the other way. True when the highlight moved (the moment for a tick in the hand). A reading
   * that is no number changes nothing.
   */
  stick(y: number, nowMs: number): boolean {
    if (!this.open || !Number.isFinite(y) || !Number.isFinite(nowMs)) return false
    const tilt = Math.abs(y), way = y > 0 ? 1 : -1
    if (tilt < XR_MENU.rest) { this.held = 0; this.rested = true }
    else if (this.rested && this.held !== way) {
      // From rest, or thrown across to the other side between two readings: a new push, once it is far enough out.
      this.held = tilt >= XR_MENU.push ? way : 0
      this.nextAt = nowMs + XR_MENU.firstRepeatMs
      if (this.held !== 0) { this.owed = Math.max(-1, Math.min(1, this.owed + way)); this.coming = null }
    } else if (this.rested) {
      // A clock that stepped back must not hold the next move for as long as it stepped.
      if (this.nextAt - nowMs > XR_MENU.firstRepeatMs) this.nextAt = nowMs + XR_MENU.repeatMs
      // From now, not from when it was due: a page that slept moves one row on waking, not ten.
      if (nowMs >= this.nextAt) { this.nextAt = nowMs + XR_MENU.repeatMs; this.owed = way }
    }
    const due = this.owed
    let moved = false
    if (due === 0 || this.turning !== null || !this.redraw(nowMs, () => { moved = this.move(due) })) return false
    this.owed = 0
    return moved
  }

  /**
   * The row on show under a pointer or the gaze at `nowMs` (menuRowAt's answer: 0 is the first row of window()), or null
   * for none. It takes the highlight once it has come onto a row and rested there for XR_MENU.dwellMs, and not again for
   * as long as it stays, so the stick can still move it on. null leaves the highlight where it is, unless the pointer had
   * put it on a guarded row (XrMenuItem.guard): then it goes back to the first, so that a press that is meant for nothing
   * any more does not do what cannot be taken back. An empty row takes the highlight away, so that a press there picks
   * nothing. True when the highlight moved.
   *
   * null must mean that the pointer is beside rows the wearer can see. While they cannot see them, say so (unseen)
   * instead: told null, this class takes the pointer to have been elsewhere, and lets it onto a guarded row next.
   */
  aim(row: number | null, nowMs: number): boolean {
    if (!this.open) return false
    // Where the pointer already was as the menu opened (XrMenuItem.guard). Two looks and not one: in the frame the menu
    // opens the panel may not have its place yet, and then meets nothing wherever the pointer is.
    const early = this.looks < 2
    if (early) this.looks++
    if (row !== this.aimed) {
      const { rows, at } = this.window(), item = row === null ? undefined : rows[row]
      this.aimed = row
      this.coming = null
      if (row === null) {
        if (this.pointed && rows[at]?.guard === true) return this.redraw(nowMs, () => this.first())
      } else if (item !== undefined && !(early && item.guard === true)) {
        // It moved last: a push that is still owed is not wanted any more.
        this.owed = 0
        if (row !== at) { this.coming = row; this.cameAt = nowMs }
      }
    }
    const to = this.coming
    if (to === null || this.turning !== null || Math.abs(nowMs - this.cameAt) < XR_MENU.dwellMs) return false
    if (!this.redraw(nowMs, () => this.light(to))) return false
    this.coming = null
    this.pointed = true
    return true
  }

  /**
   * The wearer cannot see the rows: the headset has not said where the head is, so the panel has no place yet; or the
   * headset's own menu is over the city; or it is off the head. Call it when that begins, and in place of aim() for as
   * long as it lasts, which nobody can know. A question may wait through all of it, and to the wearer it comes up when
   * they see it. So it is then as it opened: a guarded row (XrMenuItem.guard) has lost the highlight to the first row,
   * and what the hands were doing meanwhile was for something else: the stick has to come to rest once, and a pointer
   * that is on the guarded row already has to come onto it again. Any other highlight stays where they left it.
   */
  unseen(nowMs: number): void {
    this.aimed = null
    this.coming = null
    this.looks = 0
    this.letGo()
    if (this.on === 'item' && this.list[this.index]?.guard === true) this.redraw(nowMs, () => this.first(), 'now')
  }

  /**
   * The panel is about to stand somewhere else, or to look otherwise altogether: whether it may at `nowMs`, and if so it
   * counts as a change of every row.
   */
  shift(nowMs: number): boolean {
    return this.redraw(nowMs, () => {}, 'whole')
  }

  /**
   * The highlighted row, taken at `nowMs`: its item, and the menu closes unless the item has `keep`. Null when the menu
   * is closed or nothing is highlighted. A "More" row (id 'moreAbove' or 'moreBelow') turns the page here and is returned
   * like any other, so that the press is felt and heard; there is nothing for the caller to do. The highlight stays on
   * the row it was on, where the finger is, whatever that row has become; a stick still pushed as the press came moves it
   * no further until it has been let go, so the row that was just pressed is the one a second press finds.
   *
   * `row`: a pointer says with the press which row on show it means (a pinch of eyes that rest there). That one is taken
   * wherever the highlight is, except a guarded one (XrMenuItem.guard) before anything has been pointed at: it may have
   * come up where the eyes were, and a second press means it.
   */
  pick(nowMs: number, row?: number): XrMenuItem | null {
    if (!this.open) return null
    const { rows, at } = this.window(), taken = row ?? at, item = rows[taken]
    if (item === undefined || item === BLANK) return null
    if (row !== undefined && item.guard === true && this.looks < 2) { this.looks = 2; return null }
    this.letGo()
    this.coming = null
    if (item.id === 'moreAbove' || item.id === 'moreBelow') this.turning = taken
    else if (item.keep !== true) this.open = false
    else if (taken !== at) this.redraw(nowMs, () => this.light(taken))
    this.tick(nowMs)
    return item
  }

  /**
   * What to draw: the rows on show, all of a short list or one page of a long one (XrMenu above; an empty row has the
   * id ''), which of them is highlighted (`at`, -1 for none), and which item the first row is or hides (`first`).
   */
  window(): { first: number; rows: readonly XrMenuItem[]; at: number } {
    const n = this.list.length, m = XR_MENU.rowsShown, i = this.index
    if (n <= m) return { first: 0, rows: this.list, at: n === 0 ? -1 : i }
    // A page in the middle holds m - 2 items between its two "More" rows; the first has one more, on its top row.
    const first = Math.max(0, Math.floor((i - 1) / (m - 2))) * (m - 2), last = m - 1
    const more = (id: string, label: string, hidden: number): XrMenuItem => ({ id, label, value: String(hidden), keep: true })
    const rows = Array.from({ length: m }, (_, k) => this.list[first + k] ?? BLANK)
    if (first > 0) rows[0] = more('moreAbove', 'More above', first + 1)
    if (first + last < n) rows[last] = more('moreBelow', 'More below', n - first - last)
    const at = this.on === 'item' ? i - first : this.on === 'above' ? 0 : this.on === 'below' ? last : -1
    return { first, rows, at }
  }

  /** Changes exactly when the picture does: the title, the rows on show with their values, the highlight. '' when it is not in the picture. */
  key(): string {
    if (!this.drawn) return ''
    const { rows, at } = this.window()
    return JSON.stringify([this.title, at, rows.map((r) => [r.label, r.value ?? ''])])
  }

  /**
   * The door every change of the picture goes through. `change` is made when every row it alters may change at `nowMs`,
   * and undone when one may not: false, and nothing is different. A menu that comes, goes or is replaced by another list
   * changes everywhere, and what stood behind it or comes back changes with it: all the clocks are then one.
   *
   * While the light is on a guarded row, that row and the first keep one change in hand, because the light must be able to
   * go back at any moment (unseen, aim). `how`: 'whole' counts every row as altered, 'now' waits for nobody.
   */
  private redraw(nowMs: number, change: () => void, how: 'rows' | 'whole' | 'now' = 'rows'): boolean {
    const { title, list, index, on, drawn, pointed, places, around } = this, was = this.picture()
    change()
    const is = this.picture()
    const whole = how === 'whole' || was.title !== is.title || was.rows.length !== is.rows.length
    const alters = (k: number): boolean => whole || was.rows[k] !== is.rows[k]
    const may = (p: XrPace, k: number): boolean => {
      const alter = alters(k), kept = is.guarded >= 0 && (k === 0 || k === is.guarded) ? 1 : 0
      return (!alter || p.may(nowMs)) && p.left(nowMs) - (alter && p.since(nowMs) !== 0 ? 1 : 0) >= kept
    }
    if (how !== 'now' && !(places.every(may) && (!whole || around.may(nowMs)))) {
      Object.assign(this, { title, list, index, on, drawn, pointed })
      return false
    }
    if (whole) {
      for (const p of places) around.join(p)
      around.mark(nowMs)
      for (const p of places) p.join(around)
    } else places.forEach((p, k) => { if (alters(k)) p.mark(nowMs) })
    return true
  }

  /** The picture as the clocks read it: what each row shows, and the guarded row that is lit, or -1. */
  private picture(): { title: string | null; rows: readonly string[]; guarded: number } {
    if (!this.drawn) return { title: null, rows: [], guarded: -1 }
    const { rows, at } = this.window()
    return { title: this.title, rows: rows.map((r, k) => JSON.stringify([r.label, r.value ?? '', k === at])), guarded: rows[at]?.guard === true ? at : -1 }
  }

  private sameRows(items: readonly XrMenuItem[]): boolean {
    return items.length === this.list.length && items.every((it, i) => it.id === this.list[i].id)
  }

  /** What the hand on the stick was doing is over: it moves nothing until it has been let go, and nothing is owed to it. */
  private letGo(): void {
    this.held = 0
    this.rested = false
    this.owed = 0
    this.turning = null
  }

  private first(): void {
    this.on = 'item'
    this.index = 0
    this.pointed = false
  }

  /** The highlight onto a row on show. */
  private light(row: number): void {
    const { first, rows } = this.window(), { id } = rows[row]
    this.on = id === 'moreAbove' ? 'above' : id === 'moreBelow' ? 'below' : rows[row] === BLANK ? 'nothing' : 'item'
    // Beside a "More" row stands the item from which one more step leads onto the other page.
    if (this.on === 'above') this.index = first + 1
    else if (this.on === 'below') this.index = first + row - 1
    else if (this.on === 'item') this.index = first + row
  }

  /** The page a "More" row stands for: onto the item behind it, which is on the other page, with the light where it was. */
  private turn(row: number): void {
    this.light(row)
    this.index += this.on === 'below' ? 1 : -1
    this.light(row)
  }

  /** One row up or down, onto an item always; false at the end of the list. */
  private move(way: number): boolean {
    const beside = this.on === 'nothing' || (this.on === 'above' && way > 0) || (this.on === 'below' && way < 0)
    const to = beside ? this.index : onList(this.index + way, this.list.length)
    if (this.on === 'item' && to === this.index) return false
    this.on = 'item'
    this.index = to
    this.pointed = false
    return true
  }
}

/** How far past its edge a row keeps the pointer it has, in rows: half a degree where a row is 3.5. A proposal. */
const GRIP = 0.15

/**
 * Which row a ray meets on a menu panel: 0 for the topmost of the rows on show, or null. Hand it to XrMenu.aim.
 *
 * The panel is an upright rectangle: its centre (x, y, z), turned by `yaw` as three turns a plane (rotation.y; at yaw 0
 * it faces +z), `width` metres across, with `rows` rows of `rowHeight` metres each, the first beginning `top` metres
 * above the centre and the rest below it (what is drawn over the first row, the title, is then no row). The ray starts
 * at (ox, oy, oz) and runs along (dx, dy, dz), of any length. A ray that starts behind the panel, runs along it, points
 * away from it or passes it by meets nothing, and neither does one with a number that is not finite. A line between two
 * rows belongs to the lower one.
 *
 * `held` is the row a pointer that is asked every frame was on already (XrMenu.aimed): that row keeps it a little past
 * its edges. No head and no hand is ever quite still, and one that rests on the line between two rows would otherwise
 * throw the highlight to and fro many times a second, where the flash rule allows three. A single pinch or tap that
 * brings a ray of its own means the row it met: leave `held` out.
 */
export function menuRowAt(
  ray: { ox: number; oy: number; oz: number; dx: number; dy: number; dz: number },
  panel: { x: number; y: number; z: number; yaw: number; width: number; rowHeight: number; rows: number; top: number },
  held: number | null = null,
): number | null {
  const s = Math.sin(panel.yaw), c = Math.cos(panel.yaw)
  // How fast the ray closes on the panel's front (its normal is (s, 0, c)), and how far in front of it the ray starts.
  const closing = -(ray.dx * s + ray.dz * c)
  const before = (ray.ox - panel.x) * s + (ray.oz - panel.z) * c
  if (!(before > 0) || !(closing > 1e-6 * Math.hypot(ray.dx, ray.dy, ray.dz))) return null
  const t = before / closing
  const across = (ray.ox + t * ray.dx - panel.x) * c - (ray.oz + t * ray.dz - panel.z) * s
  if (!(Math.abs(across) <= panel.width / 2)) return null
  // In rows, down from the first one's top edge.
  const down = (panel.y + panel.top - ray.oy - t * ray.dy) / panel.rowHeight
  const row = held !== null && down > held - GRIP && down < held + 1 + GRIP ? held : Math.floor(down)
  return panel.rowHeight > 0 && row >= 0 && row < panel.rows ? row : null
}

/**
 * The wearer's own menu, top to bottom. The way back to the city is first, under the highlight as it opens, and the way
 * out of the headset is next to it, on the first page: somebody who feels sick must find it at once, with a stick or
 * with a look, and not at the end of seventeen rows. Nobody is put out by a gaze that happened to rest there
 * (XrMenuItem.guard), and leaving by mistake costs a second notice, no more.
 *
 * `comfort` is the settings as rows of plain words (xrComfort.ts comfortText, one for each of XR_COMFORT_FIELDS); they
 * keep their ids, so a pick names the field to step. The rows that only change a setting, and the clock's (each says the
 * city's time, `clock`), leave the menu open: they are pressed until the value is right. A microphone that was never
 * turned on cannot be from in here, so its row closes the menu, and the plate says where it is done.
 */
export function wearerMenu(state: {
  comfort: readonly { id: string; label: string; value: string }[]
  captions: boolean
  mic: 'live' | 'muted' | 'off'
  driving: boolean
  clock: string | null
}): XrMenuItem[] {
  const clock = { value: state.clock ?? undefined, keep: true }
  return [
    { id: 'resume', label: 'Resume' },
    { id: 'leave', label: 'Leave the headset', guard: true },
    { id: 'recentre', label: state.driving ? 'Recentre in the seat' : 'Recentre the view' },
    { id: 'captions', label: 'Captions', value: state.captions ? 'On' : 'Off', keep: true },
    { id: 'mic', label: 'Microphone', value: state.mic === 'live' ? 'Live' : state.mic === 'muted' ? 'Muted' : 'Off', keep: state.mic !== 'off' },
    ...state.comfort.map(({ id, label, value }) => ({ id, label, value, keep: true })),
    { id: 'clockBack', label: 'Clock back an hour', ...clock },
    { id: 'clockForward', label: 'Clock forward an hour', ...clock },
    { id: 'safety', label: 'Safety notice' },
  ]
}

/**
 * The answers to a question (the question itself is on the plate: xrPlate.ts PlateInput.ask). Refuse is first and so is
 * highlighted as it opens, which is why it may come up at any moment: a press meant for a door or a ping refuses, and a
 * refusal can be asked again. Allow does what was asked, so a pointer that merely happened to rest there as the question
 * came up does not highlight it (XrMenuItem.guard).
 */
export function askMenu(): XrMenuItem[] {
  return [
    { id: 'refuse', label: 'Refuse' },
    { id: 'allow', label: 'Allow', guard: true },
  ]
}
