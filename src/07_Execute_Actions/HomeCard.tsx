// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the card on a home's doorstep: B, E or the HUD's chip inside one of the seven homes
 * (01_Initialize_World/properties.ts) opens it. For a visitor it shows that home's deed (storeCatalog.ts, line 224 +
 * the home's index): the home's name and the address the host supplies, a line about the home (homeView.ts CITY_LINES),
 * its level and its price, and then Buy, or Claim (free) for the free loft, through the one shopkeeper (shopkeeper.ts),
 * so the doorstep and Lintel & Lumen's card can never disagree about what is owned or what it cost. When the gate
 * refuses, the card shows its reason instead; an owner sees "Yours". The purse line says whose credits these are, as
 * the store card's does. The Penthouse and the Sky-Mansion each have a sky floor up the tower in the city (homeGrid.ts
 * rooms 7, 8): a floor row rides there and back (FurnishHooks.tower).
 *
 * For the owner it is where the home is furnished, unless the engine says why not yet: in a network room, which replays
 * the walk and knows nothing of the furniture, the deed view says so (leaving the home or putting on a headset closes
 * the card: App). The furnishing view has five tabs: the furniture (all nine of Lintel & Lumen's lines, each owned one
 * with how many of its cap stand here, each other one with its price and Order, through the same shopkeeper's gate, or
 * the gate's reason; and the pieces the saved layout keeps that are not placed here, with Clear), the floor and the
 * walls (free finishes), Rest (a rest at home, in the host's words), Staff (the player's own agents posted at the
 * workstations here, through the host), and Tower (the ride). Under them is the floor plan, 32 by 32 cells (a sky
 * floor's 20 by 20; 02_Define_The_Rules/homeGrid.ts): the back at the top and the doorway at the bottom under an arrow,
 * only this home's own rows (a smaller home a shorter plan), the apron in front of the doorway hatched, every piece in
 * its finish's colour with its initial, a workstation's seat dotted, the people standing in the home as dots, and the
 * cursor with the piece in hand, green where it fits, crimson and crossed out where not, the reason said under the plan
 * (homeLayout.ts canPlace, in words). The engine shows the same draft in the city: the piece in hand as a ghost and a
 * camera under the ceiling looking at the cursor (setDraft), and a press on the city's canvas picks a cell through that
 * camera (a mouse hovering the plan moves the cursor; hovering the city does not, since that camera follows the
 * cursor). The visit, its state and every edit, is furnishVisit.ts's Visit: every committed edit goes to the host as
 * the whole record, which saves it and redraws the homes and their solids; a piece picked up leaves the home until it
 * is placed again, and Undo, another line or closing the card puts it back where it was. Undo takes back 20 edits.
 * Esc, B, the close button or Done puts it away through the host. The listeners run in the capture phase, as the store
 * card's does, and take only the keys they handle, never H (the HUD's) nor ` (the console's, whose opening puts the
 * card away). In the deed view a pad's south face button presses the focused button and its d-pad moves focus
 * (padNav.ts); its east button and Menu close. In the furnishing view the card reads the pad itself, every animation
 * frame (padEdges: a button held when the view opens counts only from its next press, and the focus walk is off so one
 * press never both presses a button and places): the d-pad and the left stick move the cursor, A places, X removes, Y
 * turns, the shoulders change the piece (or the finish), the triggers the tab, View undoes, the right stick turns the
 * camera. Every button is at least 48 px for a finger, 8 px apart. Every word is the catalogs' (../lang/en/home.ts),
 * read as it renders (useLang); what the city hands it ready made (a name, a rest's words, a refusal) stays as handed.
 * What breaks if it is removed? A home's deed can be bought only at the design house, the free loft cannot be claimed
 * where it stands, a visitor walking into a home has nothing to tell them what it is or what it costs, and nothing
 * can be furnished.
 */
import { useEffect, useMemo, useReducer, useRef, useState, type RefObject } from 'react'
import { SHOP_INFO } from '../01_Initialize_World/storefronts.ts'
import { DEPTH, GRID, HOME_PIECES, deedOf, planOf } from '../02_Define_The_Rules/homeGrid.ts'
import { FLOORS, WALLS, footprint, pieceCells, shapeOf, type Finish, type Piece } from '../02_Define_The_Rules/homeLayout.ts'
import { isEditableTarget } from '../04_Connect_Hardware/input.ts'
import { TOUCH } from '../04_Connect_Hardware/touchLayout.ts'
import { finishOf, freshHomes, type HomeRecord } from '../05_Observe_Environment/homeStore.ts'
import {
  FocusOrigin, REST_TAB, STAFF_TAB, STICK, TABS, TOWER_TAB, Visit, clamp, finishWords, nameOf, placeWords, skyWalls, stickStep, tabWord, verdictWords, type Act, type FurnishHooks, type StickState,
} from './furnishVisit.ts'
import { tr, type MsgKey } from '../lang/store.ts'
import { useLang } from '../lang/useLang.ts'
import { type Draft, type FloorWhere } from './homeView.ts'
import { padEdges, padsFor, readPads, usePadNav } from './padNav.ts'
import { buyWords, cr, whyWords } from './shopWords.ts'
import type { Shopkeeper } from './shopkeeper.ts'
import { GATE, itemById } from './storeCatalog.ts'

/** What the card needs of the engine to furnish a home (furnishVisit.ts): App builds it over engine.ts. */
export type { FurnishHooks }

export interface HomeCardProps {
  /** Show the card (the host passes false while the veil covers the page, the console is open or the city is halted). */
  visible: boolean
  /** The room whose card it is (a hall by its property index 0..6, or a sky floor's 7 or 8), or null: the deed shown is deedOf(room). */
  room: number | null
  /** The one shopkeeper the page buys through. */
  keeper: Shopkeeper
  /** The home's name and its street address, as the host knows them (the city's grid, or a region's own places). */
  homeInfo?: { name: string; address: string }
  /** Once the hour's glass (night or day). The glass is one black now, so it picks nothing; the host may still pass it. */
  dark?: boolean
  /**
   * Whether the card reads the pad (padNav.ts): the host passes false while a city action waits for its OK, so the act
   * card alone answers the pad and one press never answers both cards.
   */
  pad?: boolean
  /**
   * Which pads are the player's, by index (stable across renders): in split screen the card is player 1's, so another
   * seat's pad, busy with its own car door and clock, never presses or moves through it. Absent: every pad.
   */
  padFrom?: (padIndex: number) => boolean
  /** The saved furnishing of the seven homes (homeStore.ts), as the host keeps it. */
  record?: HomeRecord
  /** A committed edit: the whole record with this home's layout replaced; the host saves it and redraws the homes. */
  onRecord?: (next: HomeRecord) => void
  /** The engine's side of furnishing (stable across renders); absent, an owner sees the deed view only. */
  furnish?: FurnishHooks | null
  onClose: () => void
}

/** Home `h`'s deed is catalogue line DEED + h, and its property bit is h (storeCatalog.ts). */
const DEED = 224

/** No home furnished: the record when the host hands none. */
const NO_RECORD: HomeRecord = freshHomes()

/**
 * The two tower deeds, by home, and their branch of the catalog's line (home.skyNote): the residence at the foot of the
 * tower, with a sky floor up it (in the city); where the map has none (Lakefront Metro), home.noSky says so instead.
 */
const SKY_NOTES: Readonly<Record<number, string>> = Object.freeze({ 3: 'tower', 6: 'spire' })
/**
 * Each home's one sentence under its name, by home (properties.ts PROPERTY_KINDS order): homeView.ts CITY_LINES in
 * English, which the city shares (homeCard.test.ts holds the two to the letter).
 */
const TAGLINES: readonly MsgKey[] = Object.freeze([
  'home.taglineMicroLoft', 'home.taglineBrownstone', 'home.taglineTimberLoft', 'home.taglinePenthouse', 'home.taglineGlassVilla',
  'home.taglineEstate', 'home.taglineSkyMansion',
])

/**
 * Whether a key press puts the card away: Esc, or B (the key that opens it) unless it is held down, chorded or typed
 * into a field. No other key is the card's, so H and ` always reach the page.
 */
function closes(e: KeyboardEvent): boolean {
  if (e.key === 'Escape') return true
  return e.code === 'KeyB' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !isEditableTarget(e.target)
}

/**
 * What stands on the card's glass (brand/tokens.css), the same at every hour: the store card's. A pill is a control,
 * clear glass in a hairline; the chosen one's crimson edge and wash come from its aria state, so `pillOn` is the same
 * control. `buy` is the one filled crimson button of the view shown (Buy or Claim on the deed; Place, Post, Rest or the
 * ride in the furnishing toolbar). `more` is an action beside it or one every row repeats (the deed view's ride, Order
 * on each line): a control with a crimson edge. `off` is the plain control a disabled button is, dimmed by the class,
 * the same box either way; `primary` is the plain button Done is. Yours is the go signal, as an edge and its word. A
 * rule is a hairline: a divider, or the edge of an inset.
 */
function themeOf(_dark: boolean) {
  return {
    muted: 'text-noir-titanium-300',
    rule: 'border-noir-divider',
    pill: 'noir-control',
    pillOn: 'noir-control',
    buy: 'noir-button-primary',
    more: 'noir-control border-noir-crimson text-white',
    off: 'noir-control',
    yours: 'border-noir-go text-noir-go',
    primary: 'noir-button',
  }
}
type Theme = ReturnType<typeof themeOf>

/**
 * A button a finger, a mouse and a pad's focus can all use: 48 px tall, with the palette's focus ring (2 px, set off
 * 2 px) from a keyboard, a pad or switch scanning. Its fill and edge are the theme's control or button on the glass.
 */
const BUTTON = 'min-h-12 rounded-full text-[13px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-noir-crimson-tint'
/** The least a square icon button measures, and the room between two targets (touchLayout.ts TOUCH: 48 px, 8 px). */
const TARGET = Object.freeze({ minWidth: TOUCH.minTarget, minHeight: TOUCH.minTarget })
const GAP = Object.freeze({ gap: TOUCH.gap })

/** The card's size: the deed view's, and the furnishing view's (a bottom sheet on a phone, so the draft shows above it). */
const DEED_SIZE = 'max-h-[min(42rem,100%)] w-[min(26rem,100%)]'
const FURNISH_SIZE = 'max-h-[56%] w-full sm:max-h-[min(46rem,100%)] sm:w-[min(26rem,100%)]'

// ---------------------------------------------------------------- the furnishing view's pad, colours and keys

/** The standard mapping's buttons the card reads itself: the face buttons, the shoulders, the triggers, View, Menu, the d-pad. */
const BTN = Object.freeze({ a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, view: 8, menu: 9, up: 12, down: 13, left: 14, right: 15 })
/** Every button the furnishing view reads (one list, so each poll's held set is the next poll's). */
const PAD_BUTTONS: readonly number[] = Object.freeze(Object.values(BTN))
/** The deed view reads only East (B) and Menu itself, to close (usePadNav has A and the d-pad). */
const CLOSE_BUTTONS: readonly number[] = Object.freeze([BTN.b, BTN.menu])

/** A finish's colour on the plan and on its swatch (glass, for walls with no panels, has its own). */
const FINISH_COLOUR: Readonly<Record<Finish, string>> = Object.freeze({
  concrete: '#9ca3af',
  deck: '#b07a4a',
  trim: '#e2d9c3',
  masonry: '#a3543a',
  rail: '#3f4652',
  lit: '#38bdf8',
  planted: '#3fa34d',
})
const GLASS_COLOUR = '#bfdbfe'

/**
 * The plan's own colours, the palette's (brand/tokens.css), one dark plan at every hour: the floor (ink-3), the grid
 * lines (white at 8%), the apron's hatching (titanium-600), people (amber), the cursor (titanium-100), fits (go) and
 * does not (crimson, which drawPlan also dashes and crosses out, since crimson is the chosen control's edge too), the
 * doorway's arrow (titanium-200), an agent's disc (titanium-100), and the two inks a mark is written in: the palette's
 * ink on a light colour, titanium-100 on a dark one.
 */
const PLAN = Object.freeze({
  floor: '#121216', line: 'rgba(255,255,255,0.08)',
  hatch: '#5a5a60', person: '#d89a2a', cursor: '#e7e9ec', ok: '#3fcf8e', bad: '#e8203a', door: '#c8c8cc',
  staff: '#e7e9ec',
  ink: '#050507', light: '#e7e9ec',
})
/** The ink a mark takes on `colour` (six hex digits): the dark one on a light colour, the light one on a dark colour. */
function inkOn(colour: string): string {
  const n = parseInt(colour.slice(1), 16)
  const luma = (0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255
  return luma > 0.4 ? PLAN.ink : PLAN.light
}
/** The dashes of the outline round a piece that does not fit, px: the second cue, with the cross, that is not its hue. */
const NO_FIT_DASH: readonly number[] = Object.freeze([4, 3])
/** The band under the plan where the doorway's arrow stands, px. */
const DOOR_BAND = 14

/** The four directions the left stick moves the cursor: toward the back, +v, the doorway, −v. */
const STEP: readonly (readonly [number, number])[] = Object.freeze([[0, -1], [1, 0], [0, 1], [-1, 0]])

/** What each pad button asks of the furnishing view (section 7 of the plan). */
const PAD_ACT: Readonly<Record<number, Act>> = Object.freeze({
  [BTN.a]: 'place', [BTN.b]: 'close', [BTN.menu]: 'close', [BTN.x]: 'remove', [BTN.y]: 'rotate', [BTN.lb]: 'prev', [BTN.rb]: 'next',
  [BTN.lt]: 'tabPrev', [BTN.rt]: 'tabNext', [BTN.view]: 'undo',
  [BTN.up]: { move: STEP[0] }, [BTN.right]: { move: STEP[1] }, [BTN.down]: { move: STEP[2] }, [BTN.left]: { move: STEP[3] },
})

/**
 * The furnishing view's action for a key press: the arrows or W A S D move the cursor (Shift: four cells), Enter or
 * Space places (or picks up; in the Rest tab, rests; in the Staff tab, posts; in the Tower tab, rides), R turns, Delete, Backspace or X removes
 * (in the Staff tab, stands down), Q and E change the piece (in the Staff tab, the agent), 1 to 5 the tab (6 Tower, of `tabs` tabs), Z or Ctrl+Z undoes, C turns the camera. In the Floor and Walls tabs ← and → choose the finish
 * instead. Never H (the HUD's) nor ` (the console's), never Esc or B (the card's close listener has those), and no
 * chord but Ctrl (or Cmd) + Z.
 * Null: not this view's key, so the page gets it.
 */
function keyAct(e: KeyboardEvent, tab: number, tabs: number = TABS.length): Act | null {
  if (e.code === 'KeyZ' && !e.altKey) return 'undo'
  if (e.ctrlKey || e.metaKey || e.altKey) return null
  const n = e.shiftKey ? 4 : 1
  const finish = tab === 1 || tab === 2
  switch (e.code) {
    case 'ArrowUp': case 'KeyW': return { move: [0, -n] }
    case 'ArrowDown': case 'KeyS': return { move: [0, n] }
    case 'ArrowLeft': return finish ? 'prev' : { move: [-n, 0] }
    case 'ArrowRight': return finish ? 'next' : { move: [n, 0] }
    case 'KeyA': return { move: [-n, 0] }
    case 'KeyD': return { move: [n, 0] }
    case 'Enter': case 'NumpadEnter': case 'Space': return 'place'
    case 'KeyR': return 'rotate'
    case 'Delete': case 'Backspace': case 'KeyX': return 'remove'
    case 'KeyQ': return 'prev'
    case 'KeyE': return 'next'
    case 'Digit1': return { tab: 0 }
    case 'Digit2': return { tab: 1 }
    case 'Digit3': return { tab: 2 }
    case 'Digit4': return { tab: 3 }
    case 'Digit5': return { tab: 4 }
    case 'Digit6': return tabs > TOWER_TAB ? { tab: TOWER_TAB } : null
    case 'KeyC': return 'view'
    default: return null
  }
}

/** The people a blocked-cells table shows (engine.ts blockedCells): one point per patch of touching cells, at its middle, in cells. */
function people(blocked: Uint8Array): { x: number; y: number }[] {
  const seen = new Uint8Array(blocked.length)
  const out: { x: number; y: number }[] = []
  for (let i = 0; i < blocked.length; i++) {
    if (!blocked[i] || seen[i]) continue
    let sx = 0, sy = 0, n = 0
    const stack = [i]
    seen[i] = 1
    while (stack.length > 0) {
      const at = stack.pop()!, c = at % GRID, r = (at - c) / GRID
      sx += c; sy += r; n++
      for (const [dc, dr] of STEP) {
        const nc = c + dc, nr = r + dr, j = nr * GRID + nc
        if (nc >= 0 && nc < GRID && nr >= 0 && nr < GRID && blocked[j] && !seen[j]) { seen[j] = 1; stack.push(j) }
      }
    }
    out.push({ x: sx / n + 0.5, y: sy / n + 0.5 })
  }
  return out
}

/** What the plan draws. */
interface PlanScene {
  /** The room (its plan: homeGrid.ts planOf). */
  home: number
  /** One cell's side, CSS px. */
  cell: number
  placed: readonly Piece[]
  hand: Piece | null
  ok: boolean
  cursor: { c: number; r: number }
  blocked: Uint8Array
  /** Once the hour's glass. The plan is one dark plan now, so it picks nothing; the card still hands it over. */
  dark: boolean
  /** The agents posted here (Visit.staffMarks), and the workstation under the cursor in the Staff tab. */
  staff: readonly { x: number; y: number; initial: string; out: boolean }[]
  seat: Piece | null
}

/**
 * Fills piece `p`'s cells: those its solid blocks in `colour`, the walkable rest fainter, a seat dotted in the light
 * ink (a seat is walkable, so the dark floor shows through it), and its initial in the ink that reads on `colour`.
 * `_dark` was the hour's glass; the plan is one dark plan now.
 */
function drawPiece(ctx: CanvasRenderingContext2D, p: Piece, s: number, colour: string, _dark: boolean): void {
  const { cells, blocked, seat } = pieceCells(p)
  ctx.fillStyle = colour
  for (const at of cells) {
    const c = at % GRID, r = (at - c) / GRID
    ctx.globalAlpha = blocked.includes(at) ? 1 : 0.4
    ctx.fillRect(c * s + 0.5, r * s + 0.5, s - 1, s - 1)
  }
  ctx.globalAlpha = 1
  ctx.fillStyle = PLAN.light
  for (const at of seat) {
    const c = at % GRID, r = (at - c) / GRID
    for (const [dx, dy] of [[0.3, 0.3], [0.7, 0.3], [0.3, 0.7], [0.7, 0.7]]) ctx.fillRect((c + dx) * s - 1, (r + dy) * s - 1, 2, 2)
  }
  const f = footprint(p)
  if (!f) return
  ctx.font = `600 ${Math.max(8, Math.floor(s * 0.9))}px system-ui, sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = inkOn(colour)
  ctx.fillText(nameOf(p.id).charAt(0), (f.c + f.cols / 2) * s, (f.r + f.rows / 2) * s)
}

/**
 * Draws the floor plan: the back wall at the top and the doorway at the bottom (an arrow under the apron pointing in),
 * column c growing to the right as seen from the doorway; only the room's own rows and columns (a shallower home is a
 * shorter plan, so the first screen is never a dark band of rows the home does not have; a sky floor's is its own 20 by
 * 20), the apron (a sky floor's arrival) hatched, every piece, the people standing here as dots, and the cursor with the
 * piece in hand, green where it fits and crimson where it does not, there with a dashed outline and a cross as well (a
 * cue that is not hue). One dark plan at every hour (PLAN). Drawn in the grid's own rows and columns, shifted by the
 * plan's first row and column. Sharp at the screen's pixel ratio.
 */
function drawPlan(el: HTMLCanvasElement | null, o: PlanScene): void {
  const ctx = el?.getContext('2d')
  const p = planOf(o.home)
  if (!el || !ctx || !p) return
  const first = p.r0, end = p.r1 + 1, left = p.c0, right = p.c1 + 1, keep = p.keep
  const s = o.cell, w = (right - left) * s, h = (end - first) * s + DOOR_BAND
  const ratio = clamp(Math.round(globalThis.devicePixelRatio || 1), 1, 3)
  if (el.width !== w * ratio || el.height !== h * ratio) { el.width = w * ratio; el.height = h * ratio }
  ctx.setTransform(ratio, 0, 0, ratio, -left * s * ratio, -first * s * ratio)
  ctx.clearRect(left * s, first * s, w, h)
  ctx.fillStyle = PLAN.floor
  ctx.fillRect(left * s, first * s, w, (end - first) * s)
  ctx.strokeStyle = PLAN.line
  ctx.lineWidth = 1
  ctx.beginPath()
  for (let i = left; i <= right; i++) { ctx.moveTo(i * s + 0.5, first * s); ctx.lineTo(i * s + 0.5, end * s) }
  for (let r = first; r <= end; r++) { ctx.moveTo(left * s, r * s + 0.5); ctx.lineTo(right * s, r * s + 0.5) }
  ctx.stroke()
  // The apron (a sky floor's arrival), hatched: nothing is ever placed on the way in.
  const ax = keep.c0 * s, ay = keep.r0 * s, aw = (keep.c1 - keep.c0 + 1) * s, ah = (keep.r1 - keep.r0 + 1) * s
  ctx.save()
  ctx.beginPath()
  ctx.rect(ax, ay, aw, ah)
  ctx.clip()
  ctx.strokeStyle = PLAN.hatch
  ctx.beginPath()
  for (let d = -ah; d < aw; d += 6) { ctx.moveTo(ax + d, ay + ah); ctx.lineTo(ax + d + ah, ay) }
  ctx.stroke()
  ctx.restore()
  for (const p of o.placed) drawPiece(ctx, p, s, FINISH_COLOUR[shapeOf(p.id)?.boxes[0]?.finish ?? 'concrete'], o.dark)
  ctx.fillStyle = PLAN.person
  for (const { x, y } of people(o.blocked)) {
    ctx.beginPath()
    ctx.arc(x * s, y * s, Math.max(2.5, s * 0.32), 0, Math.PI * 2)
    ctx.fill()
  }
  // The agents posted here: a titanium disc ringed in ink (so it stands off a pale finish under it) with their initial
  // at the station, faded while they are out with the player.
  ctx.font = `700 ${Math.max(8, Math.floor(s * 0.8))}px system-ui, sans-serif`
  ctx.strokeStyle = PLAN.ink
  ctx.lineWidth = 1
  for (const m of o.staff) {
    ctx.globalAlpha = m.out ? 0.45 : 1
    ctx.fillStyle = PLAN.staff
    ctx.beginPath()
    ctx.arc(m.x * s, m.y * s, Math.max(4, s * 0.55), 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = inkOn(PLAN.staff)
    ctx.fillText(m.initial, m.x * s, m.y * s)
  }
  ctx.globalAlpha = 1
  // The piece in hand where it would go, and the cursor round its footprint (one cell with nothing in hand).
  const colour = o.hand === null ? PLAN.cursor : o.ok ? PLAN.ok : PLAN.bad
  if (o.hand) {
    ctx.globalAlpha = 0.55
    drawPiece(ctx, o.hand, s, colour, o.dark)
    ctx.globalAlpha = 1
  }
  const f = (o.hand && footprint(o.hand)) ?? (o.seat && footprint(o.seat)) ?? { c: o.cursor.c, r: o.cursor.r, cols: 1, rows: 1 }
  // A piece that does not fit is told twice over, never by its hue alone: its outline is dashed and it is crossed out.
  const crossed = o.hand !== null && !o.ok
  const fx = f.c * s + 1, fy = f.r * s + 1, fw = f.cols * s - 2, fh = f.rows * s - 2
  ctx.strokeStyle = colour
  ctx.lineWidth = 2
  ctx.setLineDash(crossed ? NO_FIT_DASH : [])
  ctx.strokeRect(fx, fy, fw, fh)
  ctx.setLineDash([])
  if (crossed) {
    ctx.beginPath()
    ctx.moveTo(fx, fy)
    ctx.lineTo(fx + fw, fy + fh)
    ctx.moveTo(fx + fw, fy)
    ctx.lineTo(fx, fy + fh)
    ctx.stroke()
  }
  const mid = ((keep.c0 + keep.c1 + 1) / 2) * s
  ctx.fillStyle = PLAN.door
  ctx.beginPath()
  ctx.moveTo(mid, end * s + 2)
  ctx.lineTo(mid - 7, end * s + DOOR_BAND - 1)
  ctx.lineTo(mid + 7, end * s + DOOR_BAND - 1)
  ctx.closePath()
  ctx.fill()
}

/**
 * The card's width in its own CSS px while `active` (the plan's cells are sized from it); 416 until it is measured.
 * `offsetWidth`, not the bounding rect's: inside the zoomed layer (.ui-zoom) the rect is in the window's px, the zoom
 * times as wide, and a plan sized from it stood wider than the card's room from a zoom of 1.02 up.
 */
function useWidth(ref: RefObject<HTMLElement | null>, active: boolean): number {
  const [width, setWidth] = useState(416)
  useEffect(() => {
    const el = ref.current
    if (!active || !el) return
    const read = () => setWidth(el.offsetWidth || 416)
    read()
    if (typeof ResizeObserver !== 'function') return
    const watch = new ResizeObserver(read)
    watch.observe(el)
    return () => watch.disconnect()
  }, [ref, active])
  return width
}

// ---------------------------------------------------------------- the sky floor's row

/** The ride's button words for a screen reader: up to the sky floor and how far, or down inside the doorway. */
function rideLabel(f: FloorWhere): string {
  return tr('home.rideLabel', { up: f.up ? 'yes' : 'no', metres: f.metres })
}
/** A button's name with its key for a screen reader ("Undo (Z)"): the key's name is the keyboard's, kept as it is. */
function keyed(label: string, key: string): string {
  return tr('home.withKey', { label, key })
}

/**
 * The sky floor's row (the deed view's, and the Tower tab's panel): how far up it is, and why the ride waits (a live
 * line the button points at); in the deed view the ride's button (`onRide`), in the Tower tab how its keys ride (the
 * toolbar has its button there).
 */
function FloorRow({ id, f, t, onRide }: { id: string; f: FloorWhere; t: Theme; onRide?: () => void }) {
  const off = f.why !== null
  return (
    <div className={`mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-noir-control border px-3 py-2 ${t.rule}`} data-floor={f.up ? 'up' : 'down'}>
      <div className="min-w-0 flex-1">
        <div className="font-semibold">{tr('home.skyFloor')}</div>
        <p className="text-[12px] leading-snug">{tr(f.up ? 'home.floorUp' : 'home.floorHere', { metres: f.metres })}</p>
        {!onRide && <p className={`text-[12px] leading-snug ${t.muted}`}>{tr('home.rideKeys')}</p>}
        <p id={id} className={`text-[12px] leading-snug ${t.muted}`} role="status" aria-live="polite" data-floor-why>{f.why ?? ''}</p>
      </div>
      {onRide && (
        <button type="button" onClick={onRide} disabled={off} aria-label={rideLabel(f)} aria-describedby={off ? id : undefined} className={`${BUTTON} px-5 font-semibold ${off ? `${t.off} cursor-not-allowed` : t.more}`} data-action="floor" data-touch>
          {tr('home.ride', { up: f.up ? 'yes' : 'no' })}
        </button>
      )}
    </div>
  )
}

// ---------------------------------------------------------------- the furnishing view

interface FurnisherProps {
  /** The room furnished: a hall's property index, or a sky floor's 7 or 8. */
  home: number
  keeper: Shopkeeper
  record: HomeRecord
  onRecord: (next: HomeRecord) => void
  hooks: FurnishHooks
  pad: boolean
  padFrom?: (padIndex: number) => boolean
  width: number
  dark: boolean
  t: Theme
  onClose: () => void
}

function Furnisher({ home, keeper, record, onRecord, hooks, pad, padFrom, width, dark, t, onClose }: FurnisherProps) {
  const [, changed] = useReducer((n: number) => n + 1, 0)
  const [visit] = useState(() => new Visit(home, record, { keeper, onRecord, hooks, onClose, changed }))
  // The visit reaches each committed render's props, and builds on a record handed in that it did not make.
  useEffect(() => { visit.connect({ keeper, onRecord, hooks, onClose, changed }) }, [visit, keeper, onRecord, hooks, onClose])
  useEffect(() => { visit.adopt(record) }, [visit, record])

  // ------------------------------------------------ what this render shows
  const fit = visit.fit()
  const hand = visit.hand()
  const verdict = visit.verdict(fit)
  const staffTab = visit.tab === STAFF_TAB, seat = staffTab ? visit.station(fit) : null
  const under = hand ? null : visit.pieceAt(fit.placed, visit.cursor.c, visit.cursor.r)
  const finish = finishOf(visit.record, home)
  const counts = new Map<number, number>()
  for (const p of fit.placed) counts.set(p.id, (counts.get(p.id) ?? 0) + 1)
  const rows = keeper.rows('designHouse', null).filter((r) => r.item.kind === 'furniture')
  // The purse as it is now, for why a line waits (as the shopkeeper's rows say it).
  const balance = keeper.purse.credits()
  const plan = visit.plan, cols = plan.c1 - plan.c0 + 1, sky = home >= DEPTH.length
  const cell = Math.max(9, Math.floor(Math.min(width - 40, 384) / cols))
  const floor = hooks.tower?.where(home) ?? null
  const where = placeWords(home, visit.cursor)
  const reason = visit.said
    || (staffTab ? visit.staffLine() : hand && verdict ? tr('home.reasonHand', { piece: nameOf(hand.id), where, verdict: verdictWords(verdict, hand.id, home) })
      : under ? tr('home.reasonUnder', { piece: nameOf(under.id), where })
        : tr('home.reasonEmpty', { where }))
  const { c, r } = visit.cursor
  // The piece's id read from the visit itself, not from `hand`: the React Compiler's lint (preserve-manual-memoization)
  // takes `hand`, which the card's words read further down, for a value that may change after this memo.
  const handId = visit.hand()?.id ?? null, rot = visit.rot, view = visit.view, ok = verdict === 'ok'
  const draft = useMemo((): Draft => ({ home, cursor: { c, r }, piece: handId === null ? null : { id: handId, c, r, rot }, ok, view }), [home, c, r, handId, rot, ok, view])

  // Furnishing begins in the engine (harmless when it already has), the draft follows every cursor, piece and view
  // change, and the visit settles when it ends.
  useEffect(() => { hooks.begin(home) }, [hooks, home])
  useEffect(() => { hooks.setDraft(draft) }, [hooks, draft])
  useEffect(() => () => visit.settle(), [visit])

  // The keys: captured, and only this view's (keyAct), never H nor `; Esc and B are the card's close listener's. How
  // a button got the focus is followed as the focus moves (FocusOrigin), since by its keydown a button a mouse
  // clicked already reads :focus-visible.
  useEffect(() => {
    const origin = new FocusOrigin()
    const onPointer = (e: PointerEvent) => {
      const active = document.activeElement
      origin.pointerDown(active && e.target instanceof Node && active.contains(e.target) ? active : null)
    }
    const onClick = () => origin.click()
    const onFocus = (e: FocusEvent) => origin.focusIn(e.target)
    const onBlur = () => origin.blur()
    const onKey = (e: KeyboardEvent) => {
      origin.key(e.code)
      if (isEditableTarget(e.target)) return
      const a = keyAct(e, visit.tab, visit.tabCount)
      if (a === null) return
      // A button reached with Tab keeps Enter and Space: they press it, as they press any button. One a pointer left
      // focused does not: they place.
      if (a === 'place' && origin.byKeys(e.target)) return
      e.preventDefault()
      e.stopPropagation()
      // Held down, only the cursor keeps moving; a held Place, Remove or Undo acts once.
      if (e.repeat && typeof a === 'string') return
      visit.run(a)
    }
    document.addEventListener('pointerdown', onPointer, true)
    document.addEventListener('click', onClick, true)
    document.addEventListener('focusin', onFocus, true)
    window.addEventListener('blur', onBlur)
    window.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('pointerdown', onPointer, true)
      document.removeEventListener('click', onClick, true)
      document.removeEventListener('focusin', onFocus, true)
      window.removeEventListener('blur', onBlur)
      window.removeEventListener('keydown', onKey, true)
    }
  }, [visit])

  // The pad, every animation frame: padEdges, so a button already held when the view opened counts from its next
  // press; the sticks as the plan says. And a few times a second, who stands where.
  useEffect(() => {
    let raf = 0
    let prev: Set<string> = new Set()
    let frame = 0
    const stick: StickState = { armed: false, dir: -1, next: 0 }
    const turn = { armed: false, held: false }
    const poll = (now: number) => {
      if (++frame % 10 === 0) visit.refreshBlocked()
      if (pad) {
        const pads = padsFor(readPads(), padFrom)
        const { held, down } = padEdges(prev, pads, PAD_BUTTONS)
        prev = held
        for (const b of down) {
          const a = PAD_ACT[b]
          if (!a) continue
          visit.run(a)
          if (a === 'close') return
        }
        // The sticks of the standard-mapped pads only (another pad's axes may be pedals); a stick held as the view
        // opens counts once it has been let go (stickStep).
        let lx = 0, ly = 0, rx = 0
        for (const p of pads) {
          if (!p || p.mapping !== 'standard') continue
          const [ax = 0, ay = 0, bx = 0] = p.axes
          if (Math.hypot(ax, ay) > Math.hypot(lx, ly)) { lx = ax; ly = ay }
          if (Math.abs(bx) > Math.abs(rx)) rx = bx
        }
        const dir = stickStep(stick, lx, ly, now)
        if (dir >= 0) visit.run({ move: STEP[dir] })
        if (Math.abs(rx) < STICK.dead) { turn.armed = true; turn.held = false }
        else if (turn.armed && !turn.held) { turn.held = true; visit.run(rx > 0 ? 'view' : 'unview') }
      }
      raf = requestAnimationFrame(poll)
    }
    raf = requestAnimationFrame(poll)
    return () => cancelAnimationFrame(raf)
  }, [visit, pad, padFrom])

  // A pointer on the city's canvas, through the draft camera (pickCell): a press on the cursor's cell places, a press
  // elsewhere moves the cursor there, the right button removes, the wheel turns. Hovering it does not move the cursor:
  // the draft camera follows the cursor, so the cell under a resting pointer changes with every move, and a hover
  // that moved the cursor would chase itself across the room (the plan below takes the hover instead).
  useEffect(() => {
    const canvas = hooks.canvas()
    if (!canvas) return
    const pick = (e: PointerEvent) => visit.io.hooks.pickCell(e.clientX, e.clientY)
    const onDown = (e: PointerEvent) => {
      if (e.button === 2) { e.preventDefault(); visit.run({ removeAt: pick(e) }); return }
      if (e.button === 0) visit.run({ press: pick(e) })
    }
    const onMenu = (e: Event) => e.preventDefault()
    const onWheel = (e: WheelEvent) => { e.preventDefault(); visit.run({ wheel: e.deltaY }) }
    canvas.addEventListener('pointerdown', onDown)
    canvas.addEventListener('contextmenu', onMenu)
    canvas.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      canvas.removeEventListener('pointerdown', onDown)
      canvas.removeEventListener('contextmenu', onMenu)
      canvas.removeEventListener('wheel', onWheel)
    }
  }, [visit, hooks])

  // The same on the plan, by its own cells, where a mouse's hover also moves the cursor (the plan stays still).
  const planRef = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const el = planRef.current
    if (!el) return
    const cellOf = (e: PointerEvent): { c: number; r: number } | null => {
      const p = visit.plan, b = el.getBoundingClientRect(), size = b.width / (p.c1 - p.c0 + 1)
      if (!(size > 0)) return null
      const at = { c: p.c0 + Math.floor((e.clientX - b.left) / size), r: p.r0 + Math.floor((e.clientY - b.top) / size) }
      return at.c >= p.c0 && at.c <= p.c1 && at.r >= p.r0 && at.r <= p.r1 ? at : null
    }
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return
      const at = cellOf(e)
      if (at) visit.run({ to: at })
    }
    const onDown = (e: PointerEvent) => {
      if (e.button === 2) { e.preventDefault(); visit.run({ removeAt: cellOf(e) }); return }
      if (e.button === 0) visit.run({ press: cellOf(e) })
    }
    const onMenu = (e: Event) => e.preventDefault()
    const onWheel = (e: WheelEvent) => { e.preventDefault(); visit.run({ wheel: e.deltaY }) }
    el.addEventListener('pointermove', onMove)
    el.addEventListener('pointerdown', onDown)
    el.addEventListener('contextmenu', onMenu)
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      el.removeEventListener('pointermove', onMove)
      el.removeEventListener('pointerdown', onDown)
      el.removeEventListener('contextmenu', onMenu)
      el.removeEventListener('wheel', onWheel)
    }
  }, [visit])
  useEffect(() => {
    drawPlan(planRef.current, { home, cell, placed: fit.placed, hand, ok, cursor: { c, r }, blocked: visit.blocked, dark, staff: visit.staffMarks(), seat: seat?.p ?? null })
  })

  const restId = `home-rest-${home}`
  const staffId = `home-staff-${home}`
  const towerId = `home-tower-${home}`
  const inHandName = visit.inHand()
  const swatch = (colour: string) => <span aria-hidden="true" className={`inline-block h-5 w-5 shrink-0 rounded-full border ${t.rule}`} style={{ background: colour }} />
  const undoOff = visit.undoSteps.length === 0
  /** What ◀ and ▶ step through: the agents, the finishes, or the pieces. */
  const cycles = staffTab ? 'agent' : visit.tab === 1 || visit.tab === 2 ? 'finish' : 'piece'
  return (
    <>
      <div
        className="min-h-0 flex-1 overflow-y-auto px-5 pb-2"
        data-furnishing
        data-cursor={`${c},${r}`}
        data-piece={handId ?? ''}
        data-rot={rot}
        data-fit={verdict ?? ''}
        data-placed={fit.placed.length}
        data-view={view}
      >
        <div role="tablist" aria-label={tr('home.tabs', { tower: floor ? 'yes' : 'no' })} className="mt-2 flex flex-wrap" style={GAP}>
          {(floor ? [...TABS, 'Tower'] : TABS).map((name, i) => (
            <button
              key={name}
              type="button"
              role="tab"
              aria-selected={visit.tab === i}
              onClick={() => visit.run({ tab: i })}
              className={`${BUTTON} flex-1 px-3 ${visit.tab === i ? t.pillOn : t.pill}`}
              data-action="tab"
              data-tab={i}
              data-touch
            >
              {tabWord(i)}
            </button>
          ))}
        </div>

        {visit.tab === 0 && (
          <ul className="mt-3 flex overflow-x-auto pb-1" style={GAP} aria-label={tabWord(0)} data-strip>
            {rows.map(({ item, verdict: gate, owned }) => {
              const cap = shapeOf(item.id)?.cap ?? 0
              const n = counts.get(item.id) ?? 0
              const chosen = visit.lifted === null && visit.sel === item.id
              return (
                <li key={item.id} className={`flex w-36 shrink-0 flex-col rounded-noir-control border p-2 ${t.rule}`} style={GAP} data-line={item.id} data-owned={owned || undefined}>
                  <button
                    type="button"
                    onClick={() => visit.run({ pick: item.id })}
                    aria-pressed={chosen}
                    aria-label={tr('home.pickLabel', { owned: owned ? 'yes' : 'no', item: item.name, n, cap, price: cr(item.price) })}
                    className={`${BUTTON} flex items-center gap-2 px-3 text-start ${chosen ? t.pillOn : t.pill}`}
                    data-action="pick"
                    data-touch
                  >
                    {swatch(FINISH_COLOUR[shapeOf(item.id)?.boxes[0]?.finish ?? 'concrete'])}
                    <span className="min-w-0 flex-1 leading-tight">
                      <span className="block line-clamp-2 break-words text-[12px] font-semibold">{nameOf(item.id)}</span>
                      <span className="block text-[11px]" data-count>{owned ? tr('home.placedCount', { n, cap }) : cr(item.price)}</span>
                    </span>
                  </button>
                  {!owned && (gate === GATE.bought ? (
                    <button
                      type="button"
                      onClick={() => visit.run({ order: item.id })}
                      aria-label={tr('home.orderLabel', { item: item.name, price: cr(item.price) })}
                      className={`${BUTTON} px-3 font-semibold ${t.more}`}
                      data-action="order"
                      data-touch
                    >
                      {tr('home.order')}
                    </button>
                  ) : (
                    <span className={`text-[11px] leading-snug ${t.muted}`} data-why>{whyWords(item, gate, balance)}</span>
                  ))}
                </li>
              )
            })}
          </ul>
        )}

        {visit.tab === 2 && sky && <p className={`mt-3 text-[12px] leading-snug ${t.muted}`} data-finishes="walls">{skyWalls()}.</p>}

        {(visit.tab === 1 || (visit.tab === 2 && !sky)) && (
          <div className="mt-3 grid grid-cols-2" style={GAP} role="radiogroup" aria-label={tabWord(visit.tab)} data-finishes={visit.tab === 1 ? 'floor' : 'walls'}>
            {(visit.tab === 1 ? FLOORS : WALLS).map((line, i) => {
              const on = (visit.tab === 1 ? finish.floor : finish.wall) === i
              return (
                <button
                  key={line.name}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => visit.run(visit.tab === 1 ? { floor: i } : { wall: i })}
                  className={`${BUTTON} flex items-center gap-2 px-3 text-start ${on ? t.pillOn : t.pill}`}
                  data-action={visit.tab === 1 ? 'floor' : 'wall'}
                  data-finish={i}
                  data-touch
                >
                  {swatch(line.style ? FINISH_COLOUR[line.style] : GLASS_COLOUR)}
                  <span className="min-w-0 flex-1 truncate">{finishWords(line)}</span>
                </button>
              )
            })}
          </div>
        )}

        {visit.tab === REST_TAB && (
          <div id={restId} className={`mt-3 rounded-noir-control border px-3 py-2 text-[12px] leading-snug ${t.rule}`} data-rest>
            {(hooks.rest?.offer(home).lines ?? [tr('home.noRest')]).map((line) => <p key={line}>{line}</p>)}
            <p className={`mt-1 ${t.muted}`}>{tr('home.restKeys')}</p>
          </div>
        )}

        {visit.tab === TOWER_TAB && floor && <FloorRow id={towerId} f={floor} t={t} />}

        {staffTab && (
          <div id={staffId} className="mt-3" data-staff>
            <div role="group" className="flex overflow-x-auto pb-1" style={GAP} aria-label={tr('home.agents')} data-agents>
              {visit.staffAgents().map((a) => {
                const at = visit.whereIs(a)
                return (
                  <button
                    key={a.name}
                    type="button"
                    onClick={() => visit.run({ agent: a.name })}
                    aria-pressed={inHandName === a.name}
                    aria-label={tr('home.agentLabel', { name: a.name, where: at })}
                    className={`${BUTTON} shrink-0 px-3 text-start leading-tight ${inHandName === a.name ? t.pillOn : t.pill}`}
                    data-action="agent"
                    data-name={a.name}
                    data-touch
                  >
                    <span className="block font-semibold">{a.name}</span>
                    <span className="block text-[12px]" data-where>{at}</span>
                  </button>
                )
              })}
            </div>
            <div role="group" className="mt-2 grid grid-cols-2" style={GAP} aria-label={tr('home.stations')} data-stations>
              {visit.stations(fit).map((p, i) => {
                const who = visit.who(p)?.name ?? tr('home.nobody')
                return (
                  <button
                    key={`${p.c},${p.r}`}
                    type="button"
                    onClick={() => visit.run({ press: { c: p.c, r: p.r } })}
                    aria-pressed={seat?.n === i + 1}
                    aria-label={tr('home.stationLabel', { n: i + 1, where: placeWords(home, p), who })}
                    className={`${BUTTON} min-w-0 break-words border px-3 text-start leading-tight ${seat?.n === i + 1 ? t.pillOn : t.pill}`}
                    data-action="station"
                    data-seat={`${p.c},${p.r}`}
                    data-touch
                  >
                    {tr('home.stationRow', { n: i + 1, who })}
                  </button>
                )
              })}
            </div>
            <p className={`mt-2 text-[12px] leading-snug ${t.muted}`}>{tr('home.staffHelp')}</p>
          </div>
        )}

        {fit.stored.length > 0 && (
          <div className={`mt-3 flex flex-wrap items-center rounded-noir-control border px-3 py-2 ${t.rule}`} style={GAP} data-stored={fit.stored.length}>
            <span className="min-w-0 flex-1 text-[12px] leading-snug">
              {tr('home.notPlaced', { n: fit.stored.length })} · <span className={t.muted}>{fit.stored.map((p) => nameOf(p.id)).join(', ')}</span>
            </span>
            <button type="button" onClick={() => visit.run('clear')} aria-label={tr('home.clearLabel')} className={`${BUTTON} px-4 ${t.pill}`} data-action="clear" data-touch>{tr('home.clear')}</button>
          </div>
        )}

        <canvas
          ref={planRef}
          role="img"
          aria-label={tr('home.planLabel', {
            sky: sky ? 'yes' : 'no', placed: fit.placed.length, max: HOME_PIECES, where,
            staff: staffTab ? 'yes' : 'no', staffed: staffTab ? visit.staffMarks().length : 0, stations: staffTab ? visit.stations(fit).length : 0,
          })}
          className="mx-auto mt-3 block touch-none select-none"
          style={{ width: cols * cell, height: (plan.r1 - plan.r0 + 1) * cell + DOOR_BAND }}
          data-plan
        />
        <p className="mt-2 min-h-[2.5rem] text-[12px] leading-snug" role="status" aria-live="polite" data-reason>{reason}</p>
      </div>

      <div role="toolbar" aria-label={tr('home.toolbar')} className={`flex flex-wrap items-center border-t px-5 pt-3 ${t.rule}`} style={GAP}>
        <button type="button" onClick={() => visit.run('prev')} aria-label={keyed(tr('home.prevLabel', { what: cycles }), 'Q')} className={`${BUTTON} rtl:-scale-x-100 ${t.pill}`} style={TARGET} data-action="prev" data-touch>◀</button>
        <button type="button" onClick={() => visit.run('next')} aria-label={keyed(tr('home.nextLabel', { what: cycles }), 'E')} className={`${BUTTON} rtl:-scale-x-100 ${t.pill}`} style={TARGET} data-action="next" data-touch>▶</button>
        <button type="button" onClick={() => visit.run('rotate')} aria-label={keyed(tr('home.rotateLabel'), 'R')} className={`${BUTTON} px-3 ${t.pill}`} style={TARGET} data-action="rotate" data-touch>{tr('home.rotate')}</button>
        {visit.tab === REST_TAB ? (
          <button type="button" onClick={() => visit.run('place')} aria-label={keyed(tr('home.restLabel'), 'Enter')} aria-describedby={restId} className={`${BUTTON} px-4 font-semibold ${t.buy}`} style={TARGET} data-action="rest" data-touch>{tr('home.restButton')}</button>
        ) : visit.tab === TOWER_TAB && floor ? (
          <button type="button" onClick={() => visit.run('place')} disabled={floor.why !== null} aria-label={keyed(rideLabel(floor), 'Enter')} aria-describedby={towerId} className={`${BUTTON} px-4 font-semibold ${floor.why !== null ? `${t.off} cursor-not-allowed` : t.buy}`} style={TARGET} data-action="floor" data-touch>{tr('home.ride', { up: floor.up ? 'yes' : 'no' })}</button>
        ) : (
          <button type="button" onClick={() => visit.run('place')} aria-label={keyed(staffTab ? (inHandName ? tr('home.postLabel', { name: inHandName }) : tr('home.post')) : hand ? tr('home.placeLabel', { piece: nameOf(hand.id) }) : tr('home.pickUpLabel'), 'Enter')} aria-describedby={staffTab ? staffId : undefined} className={`${BUTTON} px-4 font-semibold ${t.buy}`} style={TARGET} data-action="place" data-touch>{tr(staffTab ? 'home.post' : 'home.place')}</button>
        )}
        <button type="button" onClick={() => visit.run('remove')} aria-label={keyed(tr(staffTab ? 'home.standDownLabel' : 'home.removeLabel'), 'Delete')} className={`${BUTTON} px-3 ${t.pill}`} style={TARGET} data-action="remove" data-touch>{tr(staffTab ? 'home.standDown' : 'home.remove')}</button>
        <button type="button" onClick={() => visit.run('undo')} disabled={undoOff} aria-label={keyed(tr('home.undo'), 'Z')} className={`${BUTTON} px-3 ${undoOff ? `${t.off} cursor-not-allowed` : t.pill}`} style={TARGET} data-action="undo" data-touch>{tr('home.undo')}</button>
        <button type="button" onClick={() => visit.run('view')} aria-label={keyed(tr('home.viewLabel'), 'C')} className={`${BUTTON} px-3 ${t.pill}`} style={TARGET} data-action="view" data-touch>{tr('home.view')}</button>
        <button type="button" onClick={onClose} aria-label={keyed(tr('shop.done'), 'Esc')} className={`${BUTTON} px-4 font-semibold ${t.primary}`} style={TARGET} data-action="done" data-touch>{tr('shop.done')}</button>
      </div>
    </>
  )
}

// ---------------------------------------------------------------- the card

export function HomeCard({ visible, room, keeper, homeInfo, dark = false, pad = true, padFrom, record = NO_RECORD, onRecord, furnish = null, onClose }: HomeCardProps) {
  const cardRef = useRef<HTMLElement>(null)
  const home = room === null ? null : deedOf(room)
  // The shopkeeper's every change (a purchase here or at the design house, a reset from the console) redraws the card.
  const [, setVersion] = useState(0)
  useEffect(() => keeper.onChange(() => setVersion((v) => v + 1)), [keeper])
  // What the last press did, said once (a live region), at the home it was said at (another home's card starts quiet).
  const [said, setSaid] = useState<{ home: number | null; text: string }>({ home: null, text: '' })
  const item = home !== null ? itemById(DEED + home) : null
  const open = visible && item !== null && item.kind === 'deed'
  const owned = item !== null && keeper.owns(item.id)
  // The owner furnishes here, unless the engine says why not yet (then the deed view says it).
  const refusal = open && owned && furnish !== null && room !== null ? furnish.refusal(room) : null
  const furnishing = open && owned && furnish !== null && onRecord !== undefined && refusal === null
  usePadNav(cardRef, open && pad && !furnishing, padFrom)
  const width = useWidth(cardRef, open)
  // Drawn again when the language changes (before the early return, so every render subscribes).
  useLang()

  // The engine's refusals change by themselves (a network room joined or left, a headset put on): an owner's furnishing
  // and the ride's, read every frame while the card is open, and the card drawn again when one changes.
  useEffect(() => {
    if (!open || !furnish || room === null) return
    let raf = 0
    const read = () => `${owned ? furnish.refusal(room) : ''}|${furnish.tower?.where(room)?.why}`
    let last = read()
    const poll = () => {
      const now = read()
      if (now !== last) { last = now; setVersion((v) => v + 1) }
      raf = requestAnimationFrame(poll)
    }
    raf = requestAnimationFrame(poll)
    return () => cancelAnimationFrame(raf)
  }, [open, owned, furnish, room])

  // Esc and B put the card away (captured, so the game's own key handling never sees them while the card is open).
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (!closes(e)) return
      e.preventDefault()
      e.stopPropagation()
      onClose()
    }
    window.addEventListener('keydown', onKey, true)
    cardRef.current?.focus()
    return () => window.removeEventListener('keydown', onKey, true)
  }, [open, room, onClose])

  // The deed view's pad: East (B) and Menu close it (the furnishing view reads its own pad).
  useEffect(() => {
    if (!open || !pad || furnishing) return
    let raf = 0
    let prev: Set<string> = new Set()
    const poll = () => {
      const { held, down } = padEdges(prev, padsFor(readPads(), padFrom), CLOSE_BUTTONS)
      prev = held
      if (down.has(BTN.b) || down.has(BTN.menu)) { onClose(); return }
      raf = requestAnimationFrame(poll)
    }
    raf = requestAnimationFrame(poll)
    return () => cancelAnimationFrame(raf)
  }, [open, pad, furnishing, padFrom, onClose])

  if (!open || home === null || room === null || !item) return null
  const t = themeOf(dark)
  const name = homeInfo?.name ?? item.name
  const address = homeInfo?.address ?? ''
  const row = keeper.rows(item.shop, null).find((r) => r.item.id === item.id)
  const verdict = row?.verdict ?? GATE.unavailable
  const free = item.price === 0
  const w = keeper.purse
  const sky = SKY_NOTES[home]
  // Why the deed waits, as the shopkeeper's row says it (row.why, whyOf), in the language in use (shopWords.ts).
  const why = row ? whyWords(item, verdict, w.credits()) : tr('shop.why', { why: 'unsold' })
  const floor = furnish?.tower?.where(room) ?? null

  const buy = () => {
    const r = keeper.buy(item.id)
    setSaid({ home, text: r.verdict === GATE.bought ? (address ? tr('shop.yoursAt', { item: name, place: address }) : tr('shop.yours', { item: name })) : buyWords(item, r.verdict, w.credits()) })
  }

  return (
    <div className="ui-zoom pointer-events-none absolute inset-0 z-30 flex items-end justify-end p-4 font-noir-text text-[13px] antialiased sm:items-center">
      <aside
        ref={cardRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="false"
        aria-label={furnishing ? tr('home.furnishTitle', { home: name }) : name}
        data-home={home}
        data-room={room}
        data-verdict={verdict}
        data-owned={owned || undefined}
        data-furnish={furnishing || undefined}
        className={`pointer-events-auto flex ${furnishing ? FURNISH_SIZE : DEED_SIZE} flex-col rounded-noir-panel noir-glass-card outline-none`}
      >
        <div className="flex items-start gap-3 px-5 pt-4">
          <div className="min-w-0 flex-1">
            <div className="text-base font-semibold leading-tight">{name}</div>
            {address && <div className={`text-[11px] uppercase tracking-wide ${t.muted}`} data-place>{address}</div>}
          </div>
          {furnishing && <span className={`shrink-0 self-center rounded-full border px-3 py-1 text-[12px] font-semibold ${t.yours}`} data-yours>{tr('home.yours')}</span>}
          <button type="button" onClick={onClose} aria-label={tr('shop.close')} className={`${BUTTON} min-w-12 shrink-0 ${t.pill}`} data-touch>×</button>
        </div>

        {furnishing && furnish && onRecord ? (
          <Furnisher key={room} home={room} keeper={keeper} record={record} onRecord={onRecord} hooks={furnish} pad={pad} padFrom={padFrom} width={width} dark={dark} t={t} onClose={onClose} />
        ) : (
          <>
            <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-2">
              <p className="mt-2 leading-snug" data-tagline>{tr(TAGLINES[home])}</p>
              {sky && <p className={`mt-1 text-[12px] leading-snug ${t.muted}`} data-sky>{floor ? tr('home.skyNote', { tower: sky }) : tr('home.noSky')}</p>}
              {floor && <FloorRow id={`home-floor-${room}`} f={floor} t={t} onRide={() => { const why = furnish?.tower?.ride(room); if (why) setSaid({ home, text: why }) }} />}

              <div className={`mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-noir-control border px-3 py-2 ${t.rule}`} data-item={item.id}>
                <div className="min-w-0 flex-1">
                  <div className="font-semibold">{tr('shop.terms', { level: item.level, price: free ? tr('home.free') : cr(item.price) })}</div>
                  {!owned && verdict !== GATE.bought && <div className={`text-[11px] leading-snug ${t.muted}`} data-why>{why}</div>}
                </div>
                {owned ? (
                  <span className={`rounded-full border px-4 py-1.5 text-[13px] font-semibold ${t.yours}`} data-yours>{tr('home.yours')}</span>
                ) : (
                  <button
                    type="button"
                    onClick={buy}
                    disabled={verdict !== GATE.bought}
                    title={verdict !== GATE.bought ? why : undefined}
                    className={`${BUTTON} px-5 font-semibold ${verdict === GATE.bought ? t.buy : `${t.off} cursor-not-allowed`}`}
                    data-action="buy"
                    data-touch
                  >
                    {free ? tr('home.claim') : tr('shop.buy')}
                  </button>
                )}
              </div>
              {owned && refusal && <p className={`mt-2 text-[12px] leading-snug ${t.muted}`} data-refusal>{refusal}</p>}
              {owned && refusal && furnish?.rest && <p className={`mt-1 text-[12px] leading-snug ${t.muted}`} data-rest-wait>{tr('home.restWaits')}</p>}

              <div className={`mt-2 flex items-baseline justify-between gap-2 rounded-noir-control border px-3 py-2 ${t.rule}`} data-purse>
                <span className="font-semibold">{tr('shop.purse', { level: w.level(), credits: cr(w.credits()) })}</span>
                <span className={`text-[11px] ${t.muted}`}>{tr('shop.purseNote')}</span>
              </div>
              {!owned && <p className={`mt-2 text-[11px] leading-snug ${t.muted}`} data-also>{tr('home.alsoSold', { shop: SHOP_INFO.designHouse.name })}</p>}
            </div>

            <p className={`min-h-[1.25rem] px-5 text-[12px] ${t.muted}`} role="status" aria-live="polite" data-said>{said.home === home ? said.text : ''}</p>
          </>
        )}
        {furnishing ? (
          <div className={`px-5 py-3 text-[11px] ${t.muted}`} data-saved>{tr('home.saved')}</div>
        ) : (
          <div className={`flex items-center justify-between gap-2 border-t px-5 py-3 ${t.rule}`}>
            <span className={`text-[11px] ${t.muted}`}>{tr('home.closes')}</span>
            <button type="button" onClick={onClose} className={`${BUTTON} px-5 font-semibold ${t.primary}`} data-action="done" data-touch>{tr('shop.done')}</button>
          </div>
        )}
      </aside>
    </div>
  )
}
