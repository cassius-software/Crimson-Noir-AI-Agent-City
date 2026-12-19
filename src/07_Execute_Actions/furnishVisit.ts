// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the furnishing view's state and every edit, without the page (HomeCard.tsx draws it
 * and feeds it the keys, the pad, the pointers and the buttons): one visit to a home its owner furnishes (Visit), the
 * words it says (the plan's verdict words and each furniture line's short name), the left stick's repeat (stickStep)
 * and how a card button got the focus (FocusOrigin). Kept apart from the card's markup so Node runs it as the page does
 * (furnishVisit.test.ts): a piece picked up goes back where it was, a press on no cell does nothing, a held diagonal
 * repeats on the plan's timer, and Enter places after a mouse click on a button. Its fourth tab is a rest at home: Place
 * there asks the host to rest (RestHooks), which says what it gave, and edits nothing. Its fifth, Staff, posts one of
 * the player's own agents at the workstation under the cursor through the host (StaffHooks), or stands them down; that
 * is no furniture edit and not on Undo. A home with a sky floor in this map has a sixth, Tower: Place there rides between
 * the hall and the sky floor through the host (FurnishHooks.tower), and edits nothing. A visit is to a room: a hall, or
 * a sky floor (rooms 7 and 8), whose plan, arrival and windows the words follow. Every word comes from the catalogs
 * (../lang/en/home.ts) at the moment it is said, never at load, so a language chosen mid-visit takes the next line.
 * Every committed edit (a piece placed, picked up, moved, removed, a finish, Clear, Undo) goes to the host as the whole
 * record (homeStore.ts withHome and layoutOf: the placed pieces first, then those not placed here). A piece picked up
 * leaves the home until it is placed again; Undo, switching line or closing the card puts it back at its place in the
 * saved order, so the home is drawn as it was before. Undo takes back 20 edits.
 * What breaks if it is removed? The card has nothing to furnish with: no cursor, no piece in hand, no edit, no Undo.
 */
import { CELL, DEPTH, GRID, GRID_HALF, planOf, type Plan } from '../02_Define_The_Rules/homeGrid.ts'
import {
  FLOORS, SHAPE_IDS, WALLS, canPlace, cellIndex, fitLayout, pieceCells, shapeOf, stationOf, stationsIn, type Piece, type Verdict,
} from '../02_Define_The_Rules/homeLayout.ts'
import { finishOf, layoutOf, withHome, type HomeLayout, type HomeRecord } from '../05_Observe_Environment/homeStore.ts'
import type { Draft, FloorWhere } from './homeView.ts'
import { tr, type MsgKey } from '../lang/store.ts'
import { buyWords, cr } from './shopWords.ts'
import type { Shopkeeper } from './shopkeeper.ts'
import { GATE, itemById } from './storeCatalog.ts'

/**
 * What the card needs of the engine to furnish a home (App builds it over engine.ts): why furnishing is refused now
 * (furnishRefusal, null when it is allowed), the ask to begin (setHomeCard with furnish), the draft it draws and poses
 * the camera from (setHomeDraft), the cells someone stands on (blockedCells), the cell under a point of the city's
 * canvas (pickCell), and that canvas itself.
 */
export interface FurnishHooks {
  refusal(home: number): string | null
  begin(home: number): void
  setDraft(draft: Draft | null): void
  blocked(home: number): Uint8Array
  pickCell(clientX: number, clientY: number): { c: number; r: number } | null
  canvas(): HTMLCanvasElement | null
  /** A rest at home through the page's keeper (App); absent, the Rest tab says it is not offered. */
  rest?: RestHooks
  /** Staffing the workstations through the host (App); absent, the Staff tab says it is not offered. */
  staff?: StaffHooks
  /**
   * The ride between a home's hall and its sky floor (App over engine.ts floorWhere and goFloor): where the floor is
   * from room `room` (null: no sky floor in this map), and the ride, answering null when it went or the sentence why not.
   */
  tower?: { where(room: number): FloorWhere | null; ride(room: number): string | null }
}

/**
 * A rest at home, as the host offers it (App over the page's keeper, progress.ts restOffer and restTake): the words
 * for home `home` now (why not, null when it may, and the lines the Rest tab shows), and the rest itself, which
 * answers with the sentence the reason line says.
 */
export interface RestHooks {
  offer(home: number): { readonly why: string | null; readonly lines: readonly string[] }
  take(home: number): string
}

/** One of the player's own agents as the Staff tab lists them: the roster's name, whether hired now, and where posted (or null). */
export interface StaffAgent { readonly name: string; readonly out: boolean; readonly post: { readonly home: number; readonly c: number; readonly r: number } | null }

/**
 * Staffing a home's workstations, as the host offers it (App over staffStore.ts, the roster and the engine): the
 * agents, a home's name, and a post or a stand-down, each answering null when done or the sentence why not.
 */
export interface StaffHooks {
  agents(): readonly StaffAgent[]
  homeName(home: number): string
  post(home: number, c: number, r: number, name: string): string | null
  standDown(home: number, c: number, r: number): string | null
}

/** The furnishing view's tabs, in order: 1 to 5 on the keyboard, the pad's triggers step through them (and Tower, below). */
export const TABS = Object.freeze(['Furniture', 'Floor', 'Walls', 'Rest', 'Staff'] as const)
/** The sixth tab, Tower, where the home has a sky floor in this map (6 on the keyboard): Place there rides up or down. */
export const TOWER_TAB = 5
/** The Rest tab: Place there rests (RestHooks) instead of placing. */
export const REST_TAB = 3
/** The Staff tab: Place there posts the agent chosen at the workstation under the cursor, Remove stands them down. */
export const STAFF_TAB = 4
/** Each tab's branch of the catalog's tab line (home.tab), in TABS order; the Tower tab is the line's other. */
const TAB_KEYS = Object.freeze(['furniture', 'floor', 'walls', 'rest', 'staff'] as const)
/** Tab `i`'s name in the language in use (TABS stays the English, the tabs' order and count). */
export function tabWord(i: number): string {
  return tr('home.tab', { tab: TAB_KEYS[i] ?? 'tower' })
}
/** What the Walls tab says on a sky floor, whose walls are its clear glass. */
export function skyWalls(): string {
  return tr('home.skyWalls')
}

/** How many committed edits Undo can take back in one visit. */
export const UNDO_STEPS = 20

/**
 * The left stick moves the cursor once past `dead`, again after `first` ms and then every `repeat` ms while held. Near
 * a diagonal it keeps its direction until the other axis leads by `turn`, so the stick's own noise never turns it.
 */
export const STICK = Object.freeze({ dead: 0.5, first: 300, repeat: 120, turn: 0.15 })

/** Each verdict's line in the catalogs (home.verdict*); a sky floor's doorway verdict is the arrival's line. */
const VERDICT_KEYS: Readonly<Record<Verdict | 'arrival', MsgKey>> = Object.freeze({
  ok: 'home.verdictOk', outside: 'home.verdictOutside', overlap: 'home.verdictOverlap', doorway: 'home.verdictDoorway',
  arrival: 'home.verdictArrival', wall: 'home.verdictWall', copies: 'home.verdictCopies', full: 'home.verdictFull',
  you: 'home.verdictYou', sealed: 'home.verdictSealed', seat: 'home.verdictSeat', unowned: 'home.verdictUnowned',
})

/**
 * Each furniture line's branch of the catalog's short names (home.piece): on the plan (its first letter is the piece's
 * initial there), the strip and the reason line.
 */
const SHORT: Readonly<Record<number, string>> = Object.freeze({
  160: 'desk',
  161: 'console',
  162: 'holo-table',
  163: 'sofa',
  164: 'bookcase',
  165: 'espresso-bar',
  166: 'piano',
  167: 'green-wall',
  168: 'workstation',
})

/** Line `id`'s short name in the language in use; a line with none, its catalogue name (or its number, unknown). */
export const nameOf = (id: number): string => {
  const name = itemById(id)?.name ?? `line ${id}`
  return SHORT[id] ? tr('home.piece', { piece: SHORT[id], name }) : name
}
/** What canPlace's verdict says under the plan; on a sky floor the doorway's kept block is the arrival. */
export const verdictWords = (v: Verdict, id: number, room = 0): string =>
  tr(VERDICT_KEYS[v === 'doorway' && room >= DEPTH.length ? 'arrival' : v], { cap: shapeOf(id)?.cap ?? 0 })
export const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x))
/** Where the cursor is, in words: columns from the room's left as seen from the doorway, rows from its back (wall or glass), from 1. */
export const placeWords = (home: number, at: { c: number; r: number }): string => {
  const p = planOf(home)!
  return tr('home.where', { c: at.c - p.c0 + 1, r: at.r - p.r0 + 1 })
}
/** A floor's or walls' finish line's name in the language in use (the home's rules name it in English). */
export const finishWords = (line: { readonly name: string }): string =>
  tr('home.finish', { finish: line.name.toLowerCase().replaceAll(' ', '-'), name: line.name })

/** One thing the keys, the pad, a pointer or a button asks of the furnishing view. */
export type Act =
  | 'place' | 'rotate' | 'remove' | 'undo' | 'prev' | 'next' | 'view' | 'unview' | 'tabPrev' | 'tabNext' | 'clear' | 'close'
  | { move: readonly [number, number] }
  | { tab: number }
  | { to: { c: number; r: number } }
  | { press: { c: number; r: number } | null }
  | { removeAt: { c: number; r: number } | null }
  | { wheel: number }
  | { pick: number }
  | { order: number }
  | { floor: number }
  | { wall: number }
  | { agent: string }

/**
 * One step Undo takes back: the home's layout before an edit, the piece then picked up and its place in the saved
 * order, and the turn then in hand.
 */
interface Step { layout: HomeLayout | null; lifted: Piece | null; at: number; rot: number }

/** What a visit reaches the page through: this render's shopkeeper, host and engine hooks, and the redraw. */
export interface VisitIo {
  keeper: Pick<Shopkeeper, 'owns' | 'buy' | 'purse'>
  onRecord: (next: HomeRecord) => void
  hooks: FurnishHooks
  onClose: () => void
  changed: () => void
}

/** The cells a table marks as a key (which ones, in order): a change in who stands where redraws the plan. */
function cellsKey(cells: ArrayLike<number>): string {
  let key = ''
  for (let i = 0; i < cells.length; i++) if (cells[i]) key += `${i},`
  return key
}

/**
 * One visit's furnishing: its state and every edit, in one place the keys, the pad's loop, a pointer and the buttons
 * all read and change (so none of them ever acts on a stale copy); each change asks for a redraw. The record it edits
 * is the one it last committed (or was handed), so two edits in one frame build on each other.
 */
export class Visit {
  /** The room visited: a hall's property index, or a sky floor's 7 or 8. */
  readonly home: number
  /** The room's floor plan (homeGrid.ts planOf): the cursor stays inside it. */
  readonly plan: Plan
  /** The room's first row (its back wall's): the cursor stays in rows first to the plan's last. */
  readonly first: number
  io: VisitIo
  tab = 0
  cursor: { c: number; r: number }
  /** The line chosen in the strip (the piece in hand when nothing is picked up), or null. */
  sel: number | null
  rot = 0
  /** A placed piece picked up: out of the home's layout, in hand, put back where it was by Undo, a line chosen or closing. */
  lifted: Piece | null = null
  /**
   * Where the piece picked up stood in the saved order (its index among the placed pieces): put back there, fitLayout
   * gives the layout it gave before the pickup, so a stored piece that fits only while it is out stays stored.
   */
  liftedAt = 0
  view: 0 | 1 | 2 | 3 = 0
  /** What the last press did, in words, until the cursor or the piece changes; then the reason line says the verdict. */
  said = ''
  /** The agent chosen in the Staff tab (a roster name), or null for the first not posted. */
  agent: string | null = null
  readonly undoSteps: Step[] = []
  record: HomeRecord
  blocked: Uint8Array
  private blockedKey: string
  private wheelSum = 0
  private wheelAt = 0
  /** The records this visit handed the host: one coming back as a prop is never newer than `record`. */
  private readonly produced = new WeakSet<HomeRecord>()

  constructor(home: number, record: HomeRecord, io: VisitIo) {
    this.home = home
    this.plan = planOf(home)!
    this.first = this.plan.r0
    this.io = io
    this.record = record
    // In hand at first: the first line owned that has room left here, else the first owned, else nothing.
    const placed = this.fit().placed
    const mine = SHAPE_IDS.filter((id) => this.owns(id))
    this.sel = mine.find((id) => placed.filter((p) => p.id === id).length < (shapeOf(id)?.cap ?? 0)) ?? mine[0] ?? null
    this.cursor = { c: GRID / 2 - 1, r: this.first + Math.floor((this.plan.r1 - this.first + 1) / 2) - 1 }
    this.blocked = io.hooks.blocked(home)
    this.blockedKey = cellsKey(this.blocked)
  }

  /** How many tabs this visit has: six where the home has a sky floor in this map (Tower), else five. */
  get tabCount(): number {
    return this.io.hooks.tower?.where(this.home) ? TABS.length + 1 : TABS.length
  }
  /** Whether the player owns line `id`: the shopkeeper's word, read afresh. */
  owns(id: number): boolean {
    return this.io.keeper.owns(id)
  }
  /** The saved layout fitted as the engine draws it (fitLayout with the lines owned): what stands here and what does not. */
  fit(): { placed: Piece[]; stored: Piece[] } {
    return fitLayout(this.home, this.record[this.home]?.pieces ?? [], (id) => this.owns(id))
  }
  /** The piece in hand at the cursor: the one picked up, else the chosen line; null for none. */
  hand(): Piece | null {
    if (this.tab === STAFF_TAB) return null
    const id = this.lifted ? this.lifted.id : this.sel
    return id === null ? null : Object.freeze({ id, c: this.cursor.c, r: this.cursor.r, rot: this.rot })
  }
  /** Whether the piece in hand may go where it is (canPlace, with who stands where and what is owned); null with nothing in hand. */
  verdict(fit = this.fit()): Verdict | null {
    const h = this.hand()
    return h && canPlace(this.home, fit.placed, h, this.blocked, (id) => this.owns(id))
  }
  /** The placed piece whose footprint covers cell (c, r), or null. */
  pieceAt(placed: readonly Piece[], c: number, r: number): Piece | null {
    const at = cellIndex(c, r)
    return placed.find((p) => pieceCells(p).cells.includes(at)) ?? null
  }
  /** The page this visit reaches: each committed render's shopkeeper, host, hooks and close. */
  connect(io: VisitIo): void {
    this.io = io
  }
  /** A record handed in that this visit did not make (nothing else edits the homes today, but a host may): edits build on it. */
  adopt(record: HomeRecord): void {
    if (record === this.record || this.produced.has(record)) return
    this.record = record
    this.io.changed()
  }

  private say(text: string): void {
    this.said = text
    this.io.changed()
  }
  private quiet(): void {
    this.said = ''
    this.io.changed()
  }
  /** The record with this home's layout replaced, handed to the host (which saves it and redraws the homes). */
  private send(layout: HomeLayout | null): void {
    this.record = withHome(this.record, this.home, layout)
    this.produced.add(this.record)
    this.io.onRecord(this.record)
  }
  /**
   * A committed edit: the layout before it kept for Undo (20 steps), the piece in hand set (with its place in the saved
   * order), and the new layout sent.
   */
  private commit(next: { placed: readonly Piece[]; stored: readonly Piece[]; floor?: number; wall?: number } | null, lifted: Piece | null, at = this.liftedAt): void {
    this.undoSteps.push({ layout: this.record[this.home] ?? null, lifted: this.lifted, at: this.liftedAt, rot: this.rot })
    if (this.undoSteps.length > UNDO_STEPS) this.undoSteps.shift()
    this.lifted = lifted
    this.liftedAt = at
    if (!next) return
    const f = finishOf(this.record, this.home)
    this.send(layoutOf(next.floor ?? f.floor, next.wall ?? f.wall, next.placed, next.stored))
  }

  moveTo(c: number, r: number): void {
    const at = { c: clamp(c, this.plan.c0, this.plan.c1), r: clamp(r, this.first, this.plan.r1) }
    if (at.c === this.cursor.c && at.r === this.cursor.r) return
    this.cursor = at
    this.quiet()
  }
  /**
   * The saved layout with piece `p` (the one picked up) back at its place in the saved order, fitted: what fitLayout
   * gave before the pickup, since every piece ahead of it is where it was.
   */
  private returned(p: Piece): { placed: Piece[]; stored: Piece[] } {
    const saved = this.record[this.home]?.pieces ?? []
    const at = clamp(this.liftedAt, 0, saved.length)
    return fitLayout(this.home, [...saved.slice(0, at), p, ...saved.slice(at)], (id) => this.owns(id))
  }
  /** The piece picked up goes back where it was (before another line is taken in hand). */
  private putBack(): void {
    const p = this.lifted
    if (!p) return
    this.commit(this.returned(p), null)
    this.rot = p.rot
  }
  private pickUp(p: Piece): void {
    const fit = this.fit()
    this.commit({ placed: fit.placed.filter((x) => x !== p), stored: fit.stored }, p, fit.placed.indexOf(p))
    this.rot = p.rot
    this.cursor = { c: p.c, r: p.r }
    const w = shapeOf(p.id)?.station ? this.who(p) : null
    this.say(tr('home.pickedUp', { piece: nameOf(p.id), waits: w ? 'yes' : 'no', name: w?.name ?? '' }))
  }
  /** Place the piece in hand where it fits; else pick up the piece under the cursor; else say why not. */
  place(): void {
    if (this.tab === STAFF_TAB) { this.post(); return }
    const fit = this.fit()
    const hand = this.hand()
    const verdict = this.verdict(fit)
    if (hand && verdict === 'ok') {
      const moved = this.lifted !== null
      this.commit({ placed: [...fit.placed, hand], stored: fit.stored }, null)
      this.say(tr('home.placed', { piece: nameOf(hand.id), moved: moved ? 'yes' : 'no', where: placeWords(this.home, this.cursor) }))
      return
    }
    const under = this.lifted ? null : this.pieceAt(fit.placed, this.cursor.c, this.cursor.r)
    if (under) { this.pickUp(under); return }
    this.say(hand && verdict ? verdictWords(verdict, hand.id, this.home) : tr('home.nothingToPick'))
  }
  /** Rest here (the Rest tab's Place): the host rests and says what it gave, or why not; nothing in the home changes. */
  rest(): void {
    this.say(this.io.hooks.rest?.take(this.home) ?? tr('home.noRest'))
  }
  /** Ride up or down (the Tower tab's Place): the host rides, closing the card, or says why not; nothing in the home changes. */
  ride(): void {
    const why = this.io.hooks.tower ? this.io.hooks.tower.ride(this.home) : tr('home.noSkyFloor')
    if (why) this.say(why)
  }
  /** The workstations standing here (pieces with a station), in reading order: back row first, then left to right. */
  stations(fit = this.fit()): Piece[] {
    return stationsIn(fit.placed)
  }
  /** The workstation under the cursor and its number here (from 1), or null. */
  station(fit = this.fit()): { p: Piece; n: number } | null {
    const at = cellIndex(this.cursor.c, this.cursor.r), list = this.stations(fit)
    const i = list.findIndex((p) => pieceCells(p).cells.includes(at))
    return i < 0 ? null : { p: list[i], n: i + 1 }
  }
  /** The host's agents, read afresh; none without staff hooks. */
  staffAgents(): readonly StaffAgent[] {
    return this.io.hooks.staff?.agents() ?? []
  }
  /** Who is posted at workstation `p` of this home, or null. */
  who(p: Piece): StaffAgent | null {
    return this.staffAgents().find((a) => a.post?.home === this.home && a.post.c === p.c && a.post.r === p.r) ?? null
  }
  /** The agent chosen: the one picked while listed, else the first not posted, else the first; null with none. */
  inHand(): string | null {
    const list = this.staffAgents()
    return list.find((a) => a.name === this.agent)?.name ?? list.find((a) => !a.post)?.name ?? list[0]?.name ?? null
  }
  /**
   * Where post `p` stands, in words, `start` at the start of a line (Workstation N, else workstation N): another home's
   * name (hooks.staff), or workstation N here; null for none, and for one here whose workstation is moved or put away.
   */
  private postWords(p: StaffAgent['post'], start: boolean): string | null {
    if (!p) return null
    if (p.home !== this.home) return this.io.hooks.staff!.homeName(p.home)
    const n = this.stations().findIndex((s) => s.c === p.c && s.r === p.r)
    return n < 0 ? null : tr('home.station', { start: start ? 'yes' : 'no', n: n + 1 })
  }
  /**
   * Where agent `a` is, as the strip says under the name: Free, Workstation N, another home's name, or Workstation
   * moved or put away; then " · out with you" while hired.
   */
  whereIs(a: StaffAgent): string {
    const at = this.postWords(a.post, true) ?? (a.post ? tr('home.stationGone') : tr('home.stationFree'))
    return a.out ? tr('home.outWithYou', { where: at }) : at
  }
  /** The next or previous agent (Q, E, the shoulders), or one by name (a tap in the strip). */
  pickAgent(d: 1 | -1 | string): void {
    const list = this.staffAgents()
    if (typeof d === 'string') this.agent = d
    else if (list.length > 0) { const i = list.findIndex((a) => a.name === this.inHand()); this.agent = list[(i + d + list.length) % list.length].name }
    this.quiet()
  }
  /** Why the Staff tab cannot act off a workstation; `name`, the agent chosen, is said where the line is the reason line's. */
  private offStation(name: string | null = null): string {
    return tr('home.nothingToStaff', { where: placeWords(this.home, this.cursor), post: name ? 'yes' : 'no', name: name ?? '' })
  }
  /** The workstation under the cursor and its number, or why the Staff tab cannot act there (no hooks, no workstation). */
  private staffAt(fit = this.fit()): { p: Piece; n: number } | string {
    return !this.io.hooks.staff ? tr('home.notStaffed') : this.station(fit) ?? this.offStation()
  }
  /** Post the agent chosen at the workstation under the cursor (the Staff tab's Place), through the host. */
  post(): void {
    const d = this.staffAt(), name = this.inHand()
    if (typeof d === 'string') { this.say(d); return }
    if (!name) { this.say(tr('home.noAgents')); return }
    const me = this.staffAgents().find((a) => a.name === name)!, was = this.who(d.p)
    if (was?.name === name) { this.say(tr('home.alreadyAt', { name, n: d.n })); return }
    const from = this.postWords(me.post, false)
    this.say(this.io.hooks.staff!.post(this.home, d.p.c, d.p.r, name)
      ?? tr('home.posted', { name, n: d.n, moved: from ? 'yes' : 'no', from: from ?? '', freed: was ? 'yes' : 'no', was: was?.name ?? '', out: me.out ? 'yes' : 'no' }))
  }
  /** Stand down whoever is at the workstation under the cursor (the Staff tab's Remove), through the host. */
  standDown(): void {
    const d = this.staffAt()
    if (typeof d === 'string') { this.say(d); return }
    const was = this.who(d.p)
    if (!was) { this.say(tr('home.nobodyAt', { n: d.n })); return }
    this.say(this.io.hooks.staff!.standDown(this.home, d.p.c, d.p.r) ?? tr('home.left', { name: was.name, n: d.n }))
  }
  /** What the reason line says in the Staff tab while nothing was just said. */
  staffLine(): string {
    if (!this.io.hooks.staff) return tr('home.notStaffed')
    const fit = this.fit(), d = this.station(fit)
    // Off a workstation the line still names the agent chosen, so Q and E are heard wherever the cursor is.
    const name = this.inHand()
    if (this.stations(fit).length === 0) return tr('home.noStation', { post: name ? 'yes' : 'no', name: name ?? '' })
    if (!d) return this.offStation(name)
    const who = this.who(d.p)?.name ?? null
    if (!name) return tr('home.noAgents')
    return tr('home.stationLine', {
      n: d.n, where: placeWords(this.home, d.p), here: who ? 'yes' : 'no', who: who ?? '', mine: who === name ? 'yes' : 'no', name,
    })
  }
  /** Each agent posted here as the plan marks them: the station's point in cells, their initial, and whether out with the player. */
  staffMarks(): { x: number; y: number; initial: string; out: boolean }[] {
    const out: { x: number; y: number; initial: string; out: boolean }[] = []
    for (const p of this.stations()) {
      const a = this.who(p), s = a && stationOf(p)
      if (a && s) out.push({ x: (s.v + GRID_HALF) / CELL, y: (s.u + GRID_HALF) / CELL, initial: [...a.name][0].toUpperCase(), out: a.out })
    }
    return out
  }
  /** Take the piece picked up out of the home, or the piece under the cursor. */
  remove(): void {
    if (this.tab === STAFF_TAB) { this.standDown(); return }
    if (this.lifted) {
      const p = this.lifted
      this.commit(null, null)
      this.say(tr('home.takenOut', { piece: nameOf(p.id) }))
      return
    }
    const fit = this.fit()
    const under = this.pieceAt(fit.placed, this.cursor.c, this.cursor.r)
    if (!under) { this.say(tr('home.nothingToRemove')); return }
    this.commit({ placed: fit.placed.filter((x) => x !== under), stored: fit.stored }, null)
    this.say(tr('home.removed', { piece: nameOf(under.id) }))
  }
  rotate(): void {
    if (this.tab === STAFF_TAB) { this.say(tr('home.turnInFurniture')); return }
    if (!this.hand()) { this.say(tr('home.nothingToTurn')); return }
    this.rot = (this.rot + 1) & 3
    this.quiet()
  }
  choose(id: number): void {
    this.putBack()
    this.sel = id
    this.quiet()
  }
  setFinish(floor: number | undefined, wall: number | undefined): void {
    const f = finishOf(this.record, this.home)
    if ((floor ?? f.floor) === f.floor && (wall ?? f.wall) === f.wall) return
    const fit = this.fit()
    this.commit({ placed: fit.placed, stored: fit.stored, floor, wall }, this.lifted)
    this.say(tr('home.finishSet', floor !== undefined ? { part: 'floor', finish: finishWords(FLOORS[floor]) } : { part: 'walls', finish: finishWords(WALLS[wall ?? 0]) }))
  }
  /** The next or previous piece (the lines owned, in catalogue order; all nine while none is), or finish in its tab. */
  cycle(d: 1 | -1): void {
    if (this.tab === STAFF_TAB) { this.pickAgent(d); return }
    if (this.tab === 2 && this.home >= DEPTH.length) { this.say(skyWalls()); return }
    const f = finishOf(this.record, this.home)
    if (this.tab === 1) { this.setFinish((f.floor + d + FLOORS.length) % FLOORS.length, undefined); return }
    if (this.tab === 2) { this.setFinish(undefined, (f.wall + d + WALLS.length) % WALLS.length); return }
    const mine = SHAPE_IDS.filter((id) => this.owns(id))
    const list = mine.length > 0 ? mine : SHAPE_IDS
    const at = this.sel === null ? -1 : list.indexOf(this.sel)
    this.choose(list[at < 0 ? (d > 0 ? 0 : list.length - 1) : (at + d + list.length) % list.length])
  }
  undo(): void {
    const step = this.undoSteps.pop()
    if (!step) { this.say(tr('home.nothingToUndo')); return }
    this.lifted = step.lifted
    this.liftedAt = step.at
    this.rot = step.rot
    if ((this.record[this.home] ?? null) !== step.layout) this.send(step.layout)
    this.say(tr('home.undone'))
  }
  /**
   * Buy line `id` through the shopkeeper's gate (the same as the design house's), and take it in hand. What it says is
   * the shopkeeper's message (shopWords.ts buyWords for a refusal; for a purchase its price and what is left, then where
   * it goes), in the language in use.
   */
  order(id: number): void {
    const r = this.io.keeper.buy(id), item = itemById(id), left = this.io.keeper.purse.credits()
    if (!item || r.verdict !== GATE.bought) { this.say(item ? buyWords(item, r.verdict, left) : r.message); return }
    this.choose(id)
    this.say(tr('home.ordered', { item: item.name, price: cr(item.price), left: cr(left) }))
  }
  clear(): void {
    const fit = this.fit()
    if (fit.stored.length === 0) return
    this.commit({ placed: fit.placed, stored: [] }, this.lifted)
    this.say(tr('home.cleared'))
  }
  turnView(d: 1 | -1): void {
    this.view = ((this.view + d + 4) & 3) as 0 | 1 | 2 | 3
    this.quiet()
  }
  toTab(i: number): void {
    const n = this.tabCount
    this.tab = (i + n) % n
    this.quiet()
  }
  /**
   * A press on a cell (the plan or the city): on the cursor's cell it places (or picks up); elsewhere the cursor goes
   * there. In the Staff tab a press on any cell of the workstation under the cursor posts, as Place does there.
   */
  press(cell: { c: number; r: number } | null): void {
    if (!cell) return
    const d = this.tab === STAFF_TAB ? this.station() : null
    if (d && pieceCells(d.p).cells.includes(cellIndex(cell.c, cell.r))) { this.post(); return }
    if (cell.c === this.cursor.c && cell.r === this.cursor.r) this.place()
    else this.moveTo(cell.c, cell.r)
  }
  /**
   * A right press on a cell (the plan or the city) removes what stands there. A press on no cell (the ray past the
   * room's floor, a wall, the doorway's band under the plan) does nothing, as a left press there does: Delete, X, the
   * pad's X and Remove take the piece under the cursor.
   */
  removeAt(cell: { c: number; r: number } | null): void {
    if (!cell) return
    this.moveTo(cell.c, cell.r)
    this.remove()
  }
  /** The wheel turns the piece: once per notch's worth of travel, and not faster than five times a second. */
  wheel(dy: number): void {
    const now = performance.now()
    this.wheelSum += dy
    if (Math.abs(this.wheelSum) < 40 || now - this.wheelAt < 200) return
    this.wheelSum = 0
    this.wheelAt = now
    this.rotate()
  }
  run(a: Act): void {
    if (typeof a === 'string') {
      switch (a) {
        case 'place': if (this.tab === REST_TAB) this.rest(); else if (this.tab === TOWER_TAB) this.ride(); else this.place(); return
        case 'rotate': this.rotate(); return
        case 'remove': this.remove(); return
        case 'undo': this.undo(); return
        case 'prev': this.cycle(-1); return
        case 'next': this.cycle(1); return
        case 'view': this.turnView(1); return
        case 'unview': this.turnView(-1); return
        case 'tabPrev': this.toTab(this.tab - 1); return
        case 'tabNext': this.toTab(this.tab + 1); return
        case 'clear': this.clear(); return
        case 'close': this.io.onClose(); return
      }
    }
    if ('move' in a) this.moveTo(this.cursor.c + a.move[0], this.cursor.r + a.move[1])
    else if ('tab' in a) this.toTab(a.tab)
    else if ('to' in a) this.moveTo(a.to.c, a.to.r)
    else if ('press' in a) this.press(a.press)
    else if ('removeAt' in a) this.removeAt(a.removeAt)
    else if ('wheel' in a) this.wheel(a.wheel)
    else if ('pick' in a) this.choose(a.pick)
    else if ('order' in a) this.order(a.order)
    else if ('floor' in a) this.setFinish(a.floor, undefined)
    else if ('wall' in a) this.setFinish(undefined, a.wall)
    else if ('agent' in a) this.pickAgent(a.agent)
  }
  /** Someone stepping onto or off the cells by a piece changes what may go there ('you'): the pad's loop asks a few times a second. */
  refreshBlocked(): void {
    const b = this.io.hooks.blocked(this.home)
    const key = cellsKey(b)
    if (key === this.blockedKey) return
    this.blocked = b
    this.blockedKey = key
    this.io.changed()
  }
  /**
   * The visit ends (Done, Esc, the console, leaving the home, a room joined): a piece in hand goes back where it was
   * (its place in the saved order), so closing never loses one nor lets another take its spot, and the draft is taken away.
   */
  settle(): void {
    const p = this.lifted
    if (p) {
      const back = this.returned(p)
      this.lifted = null
      const f = finishOf(this.record, this.home)
      this.send(layoutOf(f.floor, f.wall, back.placed, back.stored))
    }
    this.io.hooks.setDraft(null)
  }
}

// ---------------------------------------------------------------- the left stick

/** The left stick between polls: armed once it has rested inside the dead zone, the direction it moves (−1: none), and when next. */
export interface StickState { armed: boolean; dir: number; next: number }

/**
 * One poll of the left stick at (lx, ly), at `now` ms: the direction the cursor moves this poll (an index into the
 * card's four steps: 0 toward the back, 1 to +c, 2 toward the doorway, 3 to −c), or −1 for none. Past STICK.dead it
 * moves at once, again after STICK.first ms and then every STICK.repeat ms while held; a stick held as the view opens
 * counts once it has been let go. The axis that leads picks the direction, and the direction held keeps it until the
 * other axis leads by STICK.turn: near a diagonal the stick's own noise would hand the lead from one axis to the other
 * every frame, and each change of direction moves at once, so the cursor would move every frame.
 */
export function stickStep(s: StickState, lx: number, ly: number, now: number): number {
  const ax = Math.abs(lx), ay = Math.abs(ly)
  if (Math.max(ax, ay) < STICK.dead) { s.armed = true; s.dir = -1; return -1 }
  if (!s.armed) return -1
  const across = s.dir < 0 ? ax >= ay : (s.dir & 1) === 1 ? ax + STICK.turn >= ay : ax >= ay + STICK.turn
  const dir = across ? (lx > 0 ? 1 : 3) : (ly > 0 ? 2 : 0)
  if (dir !== s.dir) { s.dir = dir; s.next = now + STICK.first; return dir }
  if (now < s.next) return -1
  s.next = now + STICK.repeat
  return dir
}

// ---------------------------------------------------------------- how a button got the focus

/** Whether `t` is a button (a DOM one, or anything that says it is), which Enter and Space press natively. */
const isButton = (t: EventTarget | null): boolean => (t as { tagName?: unknown } | null)?.tagName === 'BUTTON'

/**
 * How the focused control got the focus, decided when the focus moves (input.ts's rule): Chromium counts a key as
 * keyboard use (:focus-visible) before the key's own handlers run, so a button a mouse clicked reads as reached with
 * the keyboard inside the very next keydown. A focus that arrives while a pointer press is under way is the pointer's:
 * from pointerdown until its click (a finger's tap focuses only once it lifts), a Tab or the window losing focus. A
 * press on the control that already has the focus moves no focus, so it is the pointer's too. Focus coming back to
 * the control that had it (the window regained) keeps what it was. Enter and Space press a button reached with Tab,
 * and stay Place over one the pointer left focused.
 */
export class FocusOrigin {
  private pressing = false
  private pointer: EventTarget | null = null

  /** A pointer press begins; `focused` is the control that already has the focus when the press lands on it, else null. */
  pointerDown(focused: EventTarget | null): void {
    this.pressing = true
    if (focused) this.pointer = focused
  }
  /** The press ended in its click. */
  click(): void {
    this.pressing = false
  }
  /** A key goes down: Tab ends a press under way, so the focus it moves is the keyboard's. */
  key(code: string): void {
    if (code === 'Tab') this.pressing = false
  }
  /** The window lost the focus. */
  blur(): void {
    this.pressing = false
  }
  /** `target` takes the focus. */
  focusIn(target: EventTarget | null): void {
    if (target !== this.pointer) this.pointer = this.pressing ? target : null
  }
  /** Whether `t` is a button the keyboard gave the focus to (Tab, or the page itself), which Enter and Space press. */
  byKeys(t: EventTarget | null): boolean {
    return isButton(t) && t !== this.pointer
  }
}
