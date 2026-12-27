// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the wardrobe card's undo (Customizer.tsx): what was done to one person's look, and to
 * the eight saved looks from their tab, as a list of steps that can be taken back and done again. A step holds what was
 * there before and after it. A look is taken back row by row (carried): only the rows the step changed, and only where
 * they are still as it left them, so a coat bought in a shop or a word typed at the console since then stays on. A step
 * taken back is kept as it went (asItWent), so doing it again comes back to the very look it was taken back from. A saved
 * look is put back only while its place still holds what the step left there (putPlace), so taking a step back never
 * writes over a look saved since. A slider's moves close together are one step, or one drag would be thirty. Pure: no
 * React, no clock of its own (the caller gives the time), no storage; the card keeps one history per person (Histories)
 * for as long as the page lives.
 * What breaks if it is removed? One press of a preset, a shuffle or Delete loses a look someone spent ten minutes on.
 */
import { LAYER, LOOK_SLOTS, lookSize, validateLook, type Look, type LookBody, type LookSlot } from '../03_Spawn_Agents/look.ts'
import type { SavedLook, SavedLooks } from '../05_Observe_Environment/savedLooks.ts'
import type { Roster } from '../08_Swarm/roster.ts'

/** How many steps can be taken back; the oldest goes first. */
export const HISTORY_STEPS = 50
/** The same slider moved again within this many milliseconds is the same step. */
export const SLIDER_PAUSE = 600

/** What someone wears: a look, or null for the one the city's own hash gives them (an agent left as the city dresses them). */
export type Worn = Look | null
/** Whether two looks are the same, row for row. */
export const sameLook = (a: Look, b: Look): boolean => a === b || LOOK_SLOTS.every((s) => a[s] === b[s])
export const sameWorn = (a: Worn, b: Worn): boolean => a === b || (a !== null && b !== null && sameLook(a, b))

interface StepBase {
  /** What was done, as the buttons say it after "Undo: " ("hair colour"). */
  readonly label: string
  /** The saved look last worn or saved, before the step and after it. */
  readonly markBefore: Look | null
  readonly markAfter: Look | null
}
/**
 * The look changed; `slider` is the slider that did it (null for anything else) and `at` its last move, ms. `bare` is the
 * look the city's own hash gave them then, which a null before or after stands for (null: not said).
 */
export interface WornStep extends StepBase {
  readonly kind: 'look'; readonly before: Worn; readonly after: Worn; readonly bare: Look | null; readonly slider: LookSlot | null; readonly at: number
}
/** One of the eight saved places changed. */
export interface PlaceStep extends StepBase { readonly kind: 'place'; readonly slot: number; readonly before: SavedLook | null; readonly after: SavedLook | null }
export type HistoryStep = WornStep | PlaceStep

/** One person's steps. */
export class LookHistory {
  #past: HistoryStep[] = []
  #future: HistoryStep[] = []
  #mark: Look | null = null

  /** The saved look last worn or saved here (the card marks its place "changed" once the look has moved on), or null. */
  get mark(): Look | null { return this.#mark }
  /** What Undo would take back and Redo do again, or null for nothing. */
  get undoLabel(): string | null { return this.#past.at(-1)?.label ?? null }
  get redoLabel(): string | null { return this.#future.at(-1)?.label ?? null }
  get length(): number { return this.#past.length }

  /** The look went from `before` to `after`. A step that changed nothing is not one. */
  wore(label: string, before: Worn, after: Worn, { bare = null, slider = null, at = 0, mark = this.#mark }: { bare?: Look | null; slider?: LookSlot | null; at?: number; mark?: Look | null } = {}): void {
    const last = this.#past.at(-1)
    if (slider !== null && this.#future.length === 0 && last?.kind === 'look' && last.slider === slider && at - last.at <= SLIDER_PAUSE && sameWorn(last.after, before)) {
      // Slid back to where it started: nothing left to take back.
      if (sameWorn(last.before, after)) this.#past.pop()
      else this.#past[this.#past.length - 1] = Object.freeze({ ...last, after, at })
      return
    }
    if (sameWorn(before, after)) { this.#mark = mark; return }
    this.#add({ kind: 'look', label, before, after, bare, slider, at, markBefore: this.#mark, markAfter: mark })
  }

  /** Saved place `slot` went from `before` to `after` (null: empty). */
  placed(label: string, slot: number, before: SavedLook | null, after: SavedLook | null, mark: Look | null = this.#mark): void {
    this.#add({ kind: 'place', label, slot, before, after, markBefore: this.#mark, markAfter: mark })
  }

  /**
   * Takes the last step back: `apply` does it and returns the step as it went (asItWent), or null where it could not.
   * One that could not is dropped, so the button is never stuck on it. Returns the step, or null when there is none.
   */
  undo(apply: (step: HistoryStep) => HistoryStep | null): HistoryStep | null {
    const step = this.#past.pop()
    if (!step) return null
    const went = apply(step)
    if (went) { this.#future.push(Object.freeze(went)); this.#mark = step.markBefore }
    return step
  }

  /** Does the last step taken back again, as undo() takes one back. */
  redo(apply: (step: HistoryStep) => HistoryStep | null): HistoryStep | null {
    const step = this.#future.pop()
    if (!step) return null
    const went = apply(step)
    if (went) { this.#past.push(Object.freeze(went)); this.#mark = step.markAfter }
    return step
  }

  #add(step: HistoryStep): void {
    this.#past.push(Object.freeze(step))
    if (this.#past.length > HISTORY_STEPS) this.#past.shift()
    this.#future = []
    this.#mark = step.markAfter
  }
}

/**
 * Everyone's steps, for as long as the page lives. An agent's follow them through a new name and go when they do, so
 * another of the same name later has nothing of theirs to undo: at the console as on the card (follow).
 */
export class Histories {
  readonly #steps = new Map<string, LookHistory>()
  readonly #followed = new WeakSet<object>()
  /** The key of one of the player's agents ('you' is the player's), so an agent named You is still their own. */
  static agent(name: string): string { return `agent:${name}` }

  of(who: string): LookHistory {
    const have = this.#steps.get(who)
    if (have) return have
    const made = new LookHistory()
    this.#steps.set(who, made)
    return made
  }

  follow(roster: Pick<Roster, 'list' | 'onChange'>): void {
    if (this.#followed.has(roster)) return
    this.#followed.add(roster)
    let names = roster.list().map((a) => a.name)
    roster.onChange(() => {
      const now = roster.list().map((a) => a.name)
      // The roster tells of one change at a time: as many as before, and another name in someone's place, is a new name.
      names.forEach((name, i) => {
        if (now.includes(name)) return
        const theirs = this.#steps.get(Histories.agent(name))
        this.#steps.delete(Histories.agent(name))
        if (theirs && now.length === names.length) this.#steps.set(Histories.agent(now[i]), theirs)
      })
      names = now
    })
  }
}

/** The rows whose options are the body's own (look.ts lookOptions): each goes with its body. */
export const BODY_ROWS: ReadonlySet<LookSlot> = new Set<LookSlot>(['body', 'top', 'bottom', 'shirt', 'shoes', 'bottomCut', 'bottomWeave'])
/** The rows that are one outer garment together (a trim is a piece of its own). */
export const GARMENT_ROWS: ReadonlySet<LookSlot> = new Set<LookSlot>(['layer', 'cut', 'top', 'topWeave'])
const isCoat = (l: Look): boolean => l.layer === LAYER.coat
/** Whose colours the top's row picks from: the coats', one list on every body, or the body's own jackets'. */
const clothOf = (l: Look): number => (isCoat(l) ? -1 : l.body)

/**
 * `worn` with a step taken back, or done again: the rows that differ between `from` and `to` as `to` has them, where
 * they are still as the step left them (`from`); `to` itself when nothing changed the look since. A row changed since,
 * in a shop or at the console, stays as it is now. A body put on since keeps the rows that are its own, and a coat put
 * on since stays whole: no coat is ever left with a jacket's cut, or a jacket with a coat's.
 */
export function carried(worn: Look, from: Look, to: Look): Look {
  const out: Record<LookSlot, number> = { ...worn }
  const bodyStays = worn.body !== from.body
  // Another garment by now: it stays where the step put a coat on or took one off (unless its coat is off already), and
  // so does a coat put on since over what was none.
  const garmentStays = bodyStays || ([...GARMENT_ROWS].some((s) => worn[s] !== from[s])
    && (isCoat(from) === isCoat(to) ? isCoat(worn) && !isCoat(from) : isCoat(worn) || !isCoat(from)))
  for (const s of LOOK_SLOTS) {
    if (s === 'top' || (bodyStays && BODY_ROWS.has(s)) || (garmentStays && GARMENT_ROWS.has(s))) continue
    if ((BODY_ROWS.has(s) && from.body !== to.body) || (from[s] !== to[s] && worn[s] === from[s])) out[s] = to[s]
  }
  // The top's number names a colour of its own cloth: it goes with a cloth that goes, and with its own row otherwise.
  const cloth = clothOf(out as Look)
  if (!garmentStays && cloth === clothOf(to) && (cloth !== clothOf(worn) || worn.top === from.top)) out.top = to.top
  // A coat put on since, on the body that was there before it: in the nearest colour that body's coats have (withLookSlot).
  for (const s of LOOK_SLOTS) out[s] = Math.min(out[s], lookSize(out.body as LookBody, s) - 1)
  return validateLook(out) ?? worn
}

/**
 * What to wear for step `s` taken back, or done again, on what is worn now: the step's own look where nothing changed
 * since; still null where the city dresses them again since, which was a change of the whole look. `bare` is the look
 * the city's hash gives them now. It is another than it was for someone hired since, or given a new name: their first
 * change taken back leaves them in the look they had, or taking back a haircut would make them someone else.
 */
export function reworn(way: 'undo' | 'redo', s: WornStep, worn: Worn, bare: Look): Worn {
  const then = s.bare ?? bare
  const from = way === 'undo' ? s.after : s.before
  const to = way === 'redo' ? s.after : s.before ?? (sameLook(then, bare) ? null : then)
  if (sameWorn(worn, from)) return to
  return worn === null ? null : carried(worn, from ?? then, to ?? bare)
}

/**
 * Step `s` as it went: `was` worn before it was taken back (or done again) and `now` after. What the shops hold and what
 * changed since make either another look than the step's own, and the way back is to `was`.
 */
export const asItWent = (way: 'undo' | 'redo', s: WornStep, was: Worn, now: Worn): WornStep =>
  ({ ...s, ...(way === 'undo' ? { before: now, after: was } : { before: was, after: now }) })

/** Puts `to` back in place `slot`, which a step left holding `from`; returns why it could not, in words, or null. */
export function putPlace(saved: Pick<SavedLooks, 'slots' | 'save' | 'remove'>, slot: number, from: SavedLook | null, to: SavedLook | null): string | null {
  const now = saved.slots()[slot] ?? null
  if (now === null ? from !== null : from === null || now.name !== from.name || !sameLook(now.look, from.look)) return `Place ${slot + 1} has changed since, so it stays as it is.`
  try {
    if (to === null) saved.remove(slot)
    else saved.save(to.look, to.name, slot)
    return null
  } catch (e) {
    const why = e instanceof Error ? e.message : String(e)
    return `${why[0].toUpperCase()}${why.slice(1)}.`
  }
}

/**
 * What a key press asks of the history: Ctrl+Z or Cmd+Z undoes; with Shift, or Ctrl+Y, redoes. Null for any other. The
 * letter is the one typed; on a layout that types no Latin letters (Cyrillic, Greek, Hebrew, Arabic, Thai), the key's
 * place. A sign typed without Shift is a Latin layout's, which has a Z of its own (Dvorak's semicolon stands where an
 * English Z does); with Shift, Arabic and Thai type signs there too.
 */
export function historyKey(e: {
  readonly key: string; readonly code: string; readonly ctrlKey: boolean; readonly metaKey: boolean; readonly shiftKey: boolean; readonly altKey: boolean
}): 'undo' | 'redo' | null {
  if (e.altKey || !(e.ctrlKey || e.metaKey)) return null
  const typed = e.key.toLowerCase()
  const byLetter = /^\p{Script=Latin}$/u.test(typed) || (!e.shiftKey && /^[!-~]$/.test(typed))
  const key = byLetter ? typed : e.code === 'KeyZ' ? 'z' : e.code === 'KeyY' ? 'y' : typed
  if (key === 'z') return e.shiftKey ? 'redo' : 'undo'
  return key === 'y' && e.ctrlKey && !e.metaKey && !e.shiftKey ? 'redo' : null
}
