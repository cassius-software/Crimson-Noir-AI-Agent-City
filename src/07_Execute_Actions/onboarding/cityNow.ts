// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It holds the rules of "The city now": the three tiles Sloane shows when the visitor taps
 * that button on Sloane's card (the town preview, `?town=1`; CityTiles.tsx draws them). The tiles are the city clock,
 * the people in the city, and bars for what people are doing right now. Everything a visitor reads is in one table
 * here (CITY_WORDS); the figures are five, read once from the snapshot the page already keeps for the HUD (never a
 * new one asked of the engine), under the names and the rounding the page's other reader of them uses (CityFigures); a tile shows a
 * figure as it is, with no sum and no share; Sloane's one line is built from the same strings the clock and people
 * tiles draw, so the line can hold no figure the tiles do not; and the order the tiles come forward in is a function
 * of real milliseconds since the tap alone (the city's own clock runs slow on a slow phone). Pure: no React, no
 * page, no model, no clock of its own, and nothing here throws: a snapshot that cannot be read gives empty tiles.
 * What breaks if it is removed? The button has nothing to show, and its words, figures and timing have no test.
 */
import type { SipocSnapshot } from '../../05_Observe_Environment/telemetry.ts'

/** The three tiles, in the order they stand and come forward. */
export type TileKind = 'clock' | 'people' | 'bars'
/** A tile is ready (it has its figures) or empty (the snapshot could not be read). */
export type TileState = 'ready' | 'empty'
/** The bars of the third tile, in the order they stand. */
export type BarKind = 'waiting' | 'crossing' | 'working'

export const TILE_ORDER: readonly TileKind[] = Object.freeze(['clock', 'people', 'bars'])
export const BAR_ORDER: readonly BarKind[] = Object.freeze(['waiting', 'crossing', 'working'])

/** Every word a visitor reads or hears from this piece. English only; the language files take them when her card's do. */
export const CITY_WORDS = Object.freeze({
  /** The button on Sloane's card, and the tiles' name for a screen reader. */
  button: 'The city now',
  /** Tile titles. */
  clock: 'City clock',
  people: 'People in the city',
  bars: 'Right now',
  /** Bar labels: sixteen letters at most, so each stays on one line beside its bar on a 360 px phone. */
  waiting: 'Waiting to cross',
  crossing: 'Crossing',
  working: 'At work',
  /** In place of the At work bar and its count on a map that counts nobody at work. */
  uncounted: 'Not counted here',
  /** What an empty tile shows in place of its figures. */
  empty: 'No figure',
  /** Sloane's line when the snapshot could not be read. */
  none: 'There are no city figures to show right now.',
  /** How to clear the tiles sooner, by touch and by mouse or keys. */
  clearTouch: 'Touch to clear.',
  clearKeys: 'Click or press Esc to clear.',
})

/** The five figures, under the names and meanings the page's other reader of the screen uses (a record with these
 *  members and more can be handed to cityShow as it is). clock is the city clock as the top bar writes it, "21:40";
 *  people is the field the wide HUD shows as its population; working is null on a map that counts nobody at work. */
export interface CityFigures {
  readonly clock: string
  readonly people: number
  readonly waiting: number
  readonly crossing: number
  readonly working: number | null
}

/** The corners of the HUD's snapshot the figures are read from, and no more (SipocSnapshot fits it). */
export interface CitySource {
  readonly customer: Pick<SipocSnapshot['customer'], 'clock'>
  readonly process: Pick<SipocSnapshot['process'], 'pedestrians' | 'waiting' | 'crossing' | 'working'>
}

export interface CityBar {
  readonly kind: BarKind
  readonly label: string
  /** Whether the city counts this: false only for At work on a map that counts nobody at work. */
  readonly counted: boolean
  /** The count as drawn, "1,204"; '' when not counted. */
  readonly value: string
  /** The bar's length, whole per cent of the track, against the largest of the three counts: 0 for a count of 0 or
   *  none, at least 2 for any other (so one person is still a mark), 100 for the largest. Never printed. */
  readonly width: number
}

export interface CityTile {
  readonly kind: TileKind
  readonly state: TileState
  readonly title: string
  /** The one figure of a clock or people tile, as drawn; '' on the bars tile and on an empty tile. */
  readonly value: string
  /** The bars tile's three bars, in BAR_ORDER. Empty on the other tiles and on an empty tile. */
  readonly bars: readonly CityBar[]
}

/** The "show this" order: what the layer draws, read once at the tap and never changed while it is shown. */
export interface CityShow {
  /** Always the three tiles, in TILE_ORDER. */
  readonly tiles: readonly CityTile[]
  /** Sloane's one line: the clock and the people, in the strings their tiles draw, and no other figure. */
  readonly line: string
}

/** A whole count of zero or more: anything that is not a finite number above zero is 0. */
const whole = (n: unknown): number => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.round(n) : 0)

/** A count as drawn: thousands apart with commas, whatever the browser's own language (so the line and the tiles agree). */
export function figure(n: number): string {
  return String(whole(n)).replace(/\B(?=(\d{3})+$)/g, ',')
}

/** The five figures of the HUD's snapshot, or null when there is none or it cannot be read. Never throws. */
export function cityFigures(s: CitySource | null | undefined): CityFigures | null {
  try {
    if (!s) return null
    const clock: unknown = s.customer.clock
    const working: unknown = s.process.working
    return {
      clock: typeof clock === 'string' ? clock : '',
      people: whole(s.process.pedestrians),
      waiting: whole(s.process.waiting),
      crossing: whole(s.process.crossing),
      working: typeof working === 'number' ? whole(working) : null,
    }
  } catch {
    return null
  }
}

/** The order for the figures: three tiles and Sloane's line. With no figures (null), three empty tiles. Never throws. */
export function cityShow(now: CityFigures | null): CityShow {
  const empty = (kind: TileKind): CityTile => ({ kind, state: 'empty', title: CITY_WORDS[kind], value: '', bars: [] })
  if (!now) return { tiles: TILE_ORDER.map(empty), line: CITY_WORDS.none }
  const clock = typeof now.clock === 'string' ? now.clock.trim() : ''
  const people = whole(now.people)
  const counts: Record<BarKind, number | null> = { waiting: whole(now.waiting), crossing: whole(now.crossing), working: typeof now.working === 'number' ? whole(now.working) : null }
  const most = Math.max(0, ...BAR_ORDER.map((k) => counts[k] ?? 0))
  const bars: CityBar[] = BAR_ORDER.map((kind) => {
    const n = counts[kind]
    return { kind, label: CITY_WORDS[kind], counted: n !== null, value: n === null ? '' : figure(n), width: !n ? 0 : Math.max(2, Math.round((100 * n) / most)) }
  })
  const here = people === 1 ? '1 person is in the city.' : `${figure(people)} people are in the city.`
  return {
    tiles: [
      clock === '' ? empty('clock') : { kind: 'clock', state: 'ready', title: CITY_WORDS.clock, value: clock, bars: [] },
      { kind: 'people', state: 'ready', title: CITY_WORDS.people, value: figure(people), bars: [] },
      { kind: 'bars', state: 'ready', title: CITY_WORDS.bars, value: '', bars },
    ],
    line: clock === '' ? here : `It is ${clock} and ${here}`,
  }
}

/** The schedule, in real milliseconds since the tap: all three tiles stand from 0; the first comes forward at firstMs
 *  and each next one eachMs after the one before; after the last has had its eachMs none is forward; at clearMs the
 *  tiles go by themselves. openMs is their first moment, when a touch clears nothing (the tap that opened them, or an
 *  impatient second one). Once they have gone their box stays, unseen, for a touch already on its way: catchMs when
 *  their time was up; releaseMs after a finger lifts (for the click that may follow, and a second tap), and as much
 *  again as the page was late with that lift (lateBy); heldMs at most while a finger it took is still down
 *  (boxStays, below). */
export const CITY_SHOW = Object.freeze({ firstMs: 1_500, eachMs: 3_000, clearMs: 12_000, openMs: 700, catchMs: 700, releaseMs: 350, heldMs: 3_000 })

/**
 * The unseen box's rules, on real milliseconds of one clock (CityTiles.tsx keeps the timers and the fingers). `went`
 * is when the tiles went out of sight and `until` the end of the box's moment: went + catchMs when their time was
 * up, liftMoment when they went on a lift, moved on by afterLift.
 *
 * keptPress: whether a press that began at `at` is one the box keeps hold of until it lifts. One that began before
 * `until` was on its way. A later one is a new press: the box takes it (it is over the box) and keeps nothing for it,
 * so a visitor who pushes the stick again is not held up by it.
 */
export function keptPress(at: number, until: number): boolean {
  return at < until
}

/**
 * How late the page is with an event: `now` less the event's own time `at`, never below zero and never above catchMs.
 * A page that handles a lift a quarter of a second late will handle the second tap of a double tap as late, so the
 * box's moment after a lift is that much longer (a slow phone gets the time a fast one does not need). A time that is
 * not a number, or one from another clock (far in the future), counts as on time.
 */
export function lateBy(now: number, at: number): number {
  const late = now - at
  return late > 0 ? Math.min(late, CITY_SHOW.catchMs) : 0
}

/** The box's moment after a lift handled at `now`, `late` after it happened (lateBy): releaseMs and that lateness
 *  from now. */
export function liftMoment(now: number, late: number): number {
  return now + CITY_SHOW.releaseMs + late
}

/** The box's moment after a finger it kept has lifted: liftMoment, never earlier than it was. */
export function afterLift(now: number, late: number, until: number): number {
  return Math.max(until, liftMoment(now, late))
}

/** Whether the unseen box still stands at `now`: to `until`, and past it while a finger it kept is down (`down` of
 *  them), heldMs after the tiles went at the most. A time that is not a number lets it go. */
export function boxStays(now: number, went: number, until: number, down: number): boolean {
  return now - went < CITY_SHOW.heldMs && (down > 0 || now < until)
}

export interface ShowStep {
  /** The tile brought forward now; null before the first, after the last and once done. */
  readonly forward: TileKind | null
  /** Whether the tiles have had their time and clear. */
  readonly done: boolean
}

/** Where the show is `elapsedMs` real milliseconds after the tap. A time that is not a number counts as done, so a
 *  broken clock clears the tiles instead of leaving them up. */
export function stepAt(elapsedMs: number): ShowStep {
  if (!(elapsedMs < CITY_SHOW.clearMs)) return { forward: null, done: true }
  const at = Math.floor((elapsedMs - CITY_SHOW.firstMs) / CITY_SHOW.eachMs)
  return { forward: elapsedMs < CITY_SHOW.firstMs ? null : (TILE_ORDER[at] ?? null), done: false }
}

/** Milliseconds from `elapsedMs` to the next change of stepAt (the next tile forward, the rest, the clear): never
 *  less than 1, and 1 once done or for a time that is not a number. */
export function untilNextStep(elapsedMs: number): number {
  if (!(elapsedMs < CITY_SHOW.clearMs)) return 1
  const marks = [CITY_SHOW.firstMs, ...TILE_ORDER.map((_, i) => CITY_SHOW.firstMs + (i + 1) * CITY_SHOW.eachMs), CITY_SHOW.clearMs]
  const next = marks.find((m) => m > elapsedMs) ?? CITY_SHOW.clearMs
  return Math.max(1, Math.ceil(next - elapsedMs))
}
