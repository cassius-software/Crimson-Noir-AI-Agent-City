// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the wardrobe card's undo (Customizer.tsx): what was done to one person's look, and to
 * the eight saved looks from their tab, as a list of steps that can be taken back and done again. A step holds what was
 * there before and after it. A look is taken back row by row (carried): only the rows the step changed go back, so a
 * coat bought in a shop or a word typed at the console since then stays on. A saved look is put back only while its
 * place still holds what the step left there (putPlace), so taking a step back never writes over a look saved since. A
 * slider's moves close together are one step, or one drag would be thirty. Pure: no React, no clock of its own (the
 * caller gives the time), no storage; the card keeps one history per person for as long as the page lives.
 * What breaks if it is removed? One press of a preset, a shuffle or Delete loses a look someone spent ten minutes on.
 */
import { LOOK_SLOTS, validateLook, type Look, type LookSlot } from '../03_Spawn_Agents/look.ts'
import type { SavedLook, SavedLooks } from '../05_Observe_Environment/savedLooks.ts'

/** How many steps can be taken back; the oldest goes first. */
export const HISTORY_STEPS = 50
/** The same slider moved again within this many milliseconds is the same step. */
export const SLIDER_PAUSE = 600

/** Whether two looks are the same, row for row. */
export const sameLook = (a: Look, b: Look): boolean => a === b || LOOK_SLOTS.every((s) => a[s] === b[s])

interface StepBase {
  /** What was done, as the buttons say it after "Undo: " ("hair colour"). */
  readonly label: string
  /** The saved look last worn or saved, before the step and after it. */
  readonly markBefore: Look | null
  readonly markAfter: Look | null
}
/** The look changed; `slider` is the slider that did it (null for anything else) and `at` its last move, ms. */
export interface WornStep extends StepBase { readonly kind: 'look'; readonly before: Look; readonly after: Look; readonly slider: LookSlot | null; readonly at: number }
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
  wore(label: string, before: Look, after: Look, { slider = null, at = 0, mark = this.#mark }: { slider?: LookSlot | null; at?: number; mark?: Look | null } = {}): void {
    const last = this.#past.at(-1)
    if (slider !== null && this.#future.length === 0 && last?.kind === 'look' && last.slider === slider && at - last.at <= SLIDER_PAUSE && sameLook(last.after, before)) {
      // Slid back to where it started: nothing left to take back.
      if (sameLook(last.before, after)) this.#past.pop()
      else this.#past[this.#past.length - 1] = Object.freeze({ ...last, after, at })
      return
    }
    if (sameLook(before, after)) { this.#mark = mark; return }
    this.#add({ kind: 'look', label, before, after, slider, at, markBefore: this.#mark, markAfter: mark })
  }

  /** Saved place `slot` went from `before` to `after` (null: empty). */
  placed(label: string, slot: number, before: SavedLook | null, after: SavedLook | null, mark: Look | null = this.#mark): void {
    this.#add({ kind: 'place', label, slot, before, after, markBefore: this.#mark, markAfter: mark })
  }

  /**
   * Takes the last step back: `apply` does it and says whether it could. One that could not is dropped, so the button
   * is never stuck on it. Returns the step, or null when there is none.
   */
  undo(apply: (step: HistoryStep) => boolean): HistoryStep | null {
    const step = this.#past.pop()
    if (!step) return null
    if (apply(step)) { this.#future.push(step); this.#mark = step.markBefore }
    return step
  }

  /** Does the last step taken back again, as undo() takes one back. */
  redo(apply: (step: HistoryStep) => boolean): HistoryStep | null {
    const step = this.#future.pop()
    if (!step) return null
    if (apply(step)) { this.#past.push(step); this.#mark = step.markAfter }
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
 * `worn` with the rows that differ between `from` and `to` as `to` has them: `to` itself when nothing else changed the
 * look since. Where the two do not fit together (the body changed elsewhere, and a colour is not one of its own), `to`.
 */
export function carried(worn: Look, from: Look, to: Look): Look {
  const out: Record<LookSlot, number> = { ...worn }
  for (const s of LOOK_SLOTS) if (from[s] !== to[s]) out[s] = to[s]
  return validateLook(out) ?? to
}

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

/** What a key press asks of the history: Ctrl+Z or Cmd+Z undoes; with Shift, or Ctrl+Y, redoes. Null for any other. */
export function historyKey(e: { readonly key: string; readonly ctrlKey: boolean; readonly metaKey: boolean; readonly shiftKey: boolean; readonly altKey: boolean }): 'undo' | 'redo' | null {
  if (e.altKey || !(e.ctrlKey || e.metaKey)) return null
  const key = e.key.toLowerCase()
  if (key === 'z') return e.shiftKey ? 'redo' : 'undo'
  return key === 'y' && e.ctrlKey && !e.metaKey && !e.shiftKey ? 'redo' : null
}
