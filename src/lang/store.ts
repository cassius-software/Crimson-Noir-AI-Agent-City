// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the page's one language state and the call every surface makes for its words:
 * `tr('menu.console')`, `tr('menu.textSize', { size: 125 })`. The state is which catalog is shown, the tag numbers are
 * formatted in (the device's own region where it matches), the direction, and how it was chosen (the URL for one
 * visit, a kept choice, the device, or the default). A line comes from the chosen language where its translation is
 * current (catalog.ts fingerprint), else from English, else it is the key itself: never a throw, never an empty
 * string. React reads the state through useLang.ts, which re-renders on a switch; plain code calls tr() when it
 * builds its words, never at module load (a word made then would stay in the language of the moment the page started).
 * This file reads no global: no navigator, window, document or storage (browser.ts hands the device's answers in), so
 * under Node, whatever the machine's LANG, the state is English until a test sets another.
 * What breaks if it is removed? Every translated surface: tr() is how each one finds its words.
 */
import { currentLines, englishLines, type MsgKey } from './catalog.ts'
import { TRANSLATIONS } from './catalogs.ts'
import { EN } from './en/index.ts'
import { PSEUDO, rowOf, SOURCE, type Dir, type LocaleRow } from './locales.ts'
import { formatNumber, formatParts, type Args, type NumberStyle, type Part } from './message.ts'
import { formatTagFor } from './negotiate.ts'
import { pseudo } from './pseudo.ts'

export type { MsgKey } from './catalog.ts'

/** How the language in use was chosen. */
export type How = 'url' | 'kept' | 'device' | 'default'

export interface LangState {
  /** The catalog shown (locales.ts tag). */
  readonly tag: string
  /** The tag numbers are formatted in and <html lang> names: the device's own where it is the same language. */
  readonly intl: string
  readonly dir: Dir
  readonly row: LocaleRow
  readonly how: How
  /** Following the device: no choice kept and none in the URL. */
  readonly auto: boolean
  /** The device's languages, best first, as it gave them (the console shows them). */
  readonly asked: readonly string[]
}

/** The state for a catalog chosen in a given way, for a device asking for these languages. */
export function stateFor(tag: string, how: How, asked: readonly string[] = []): LangState {
  const row = rowOf(tag) ?? rowOf(SOURCE)!
  return Object.freeze({ tag: row.tag, intl: formatTagFor(row.tag, asked), dir: row.dir, row, how, auto: how === 'device' || how === 'default', asked: Object.freeze([...asked]) })
}

const ENGLISH: ReadonlyMap<MsgKey, string> = new Map(englishLines(EN))
const current = new Map<string, ReadonlyMap<MsgKey, string>>()

/** A language's lines whose translation is current, made once per language (on its first use, never at load). */
function linesOf(tag: string): ReadonlyMap<MsgKey, string> {
  let lines = current.get(tag)
  if (!lines) {
    const catalog = TRANSLATIONS[tag]
    lines = catalog ? currentLines(catalog, EN) : new Map()
    current.set(tag, lines)
  }
  return lines
}

/** How much of a language is translated and current: lines done of all the English lines. */
export function coverage(tag: string): { done: number; total: number } {
  return { done: tag === SOURCE ? ENGLISH.size : linesOf(tag).size, total: ENGLISH.size }
}

let state: LangState = stateFor(SOURCE, 'default')
const listeners = new Set<() => void>()

/** The language in use: the same object until it changes (useSyncExternalStore compares it). */
export function activeLang(): LangState {
  return state
}

/** Calls `fn` after every change of language; returns the call that stops it. */
export function onLang(fn: () => void): () => void {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}

/** Puts a language in use and tells every listener; nothing happens when it is the same choice. */
export function setLang(next: LangState): void {
  if (next.tag === state.tag && next.intl === state.intl && next.how === state.how && next.asked.join() === state.asked.join()) return
  state = next
  for (const fn of [...listeners]) {
    try {
      fn()
    } catch (e) {
      console.error(e)
    }
  }
}

/**
 * A line in the language in use, as parts: text, and the text each value became (so a caller may wrap a name in a
 * <bdi> or a button's name in a <b>). From the translation where it is current, else English, else the key.
 */
export function trParts(key: MsgKey, args?: Args): Part[] {
  const english = ENGLISH.get(key)
  if (english === undefined) return [key]
  if (state.tag !== SOURCE && state.tag !== PSEUDO) {
    const line = linesOf(state.tag).get(key)
    if (line !== undefined) {
      try {
        return formatParts(state.intl, line, args)
      } catch (e) {
        console.error(`lang: ${state.tag} ${key}: ${e instanceof Error ? e.message : String(e)}`)
      }
    }
  }
  try {
    // English is formatted in English, even under another language: its numbers belong to its sentence.
    const parts = formatParts(state.tag === SOURCE ? state.intl : 'en', english, args)
    return state.tag === PSEUDO ? pseudo(parts) : parts
  } catch (e) {
    console.error(`lang: ${key}: ${e instanceof Error ? e.message : String(e)}`)
    return [key]
  }
}

/** A line in the language in use, as one string (see trParts). */
export function tr(key: MsgKey, args?: Args): string {
  return trParts(key, args).map((p) => (typeof p === 'string' ? p : p.text)).join('')
}

/**
 * A way of saying a line: `tr` (the page's language) or `trEnglish` (English, for a line spoken aloud or handed to a
 * model). Code that builds sentences from lines takes one, so the same code writes the card's words and the voice's.
 */
export type Say = (key: MsgKey, args?: Args) => string

/**
 * A line in English whatever the language in use, as tr would write it in English: for words that go where only
 * English is read or heard (a configured model, which is asked and answers in English; Sloane's voice, which speaks
 * English while the card shows the player's language). The key itself where the line is missing or will not format.
 */
export function trEnglish(key: MsgKey, args?: Args): string {
  const english = ENGLISH.get(key)
  if (english === undefined) return key
  try {
    return formatParts(state.tag === SOURCE ? state.intl : 'en', english, args).map((p) => (typeof p === 'string' ? p : p.text)).join('')
  } catch (e) {
    console.error(`lang: ${key}: ${e instanceof Error ? e.message : String(e)}`)
    return key
  }
}

/**
 * A number on its own (a count beside its label, no sentence around it) in the language in use's digits and
 * separators: 12 345 in French, 12.345 in German, 12,345 in English. `style` as a line's `{n, number, ...}` (message.ts).
 */
export function num(n: number, style: NumberStyle = 'plain'): string {
  return formatNumber(state.intl, n, style)
}

/**
 * The language in use as the Language item names it: its own name, marked as a preview where it is one, and as the
 * device's where it follows the device ("Auto (English)", "Français (aperçu)").
 */
export function languageName(s: LangState = state): string {
  const name = s.row.stage === 'preview' ? tr('lang.preview', { name: s.row.endonym }) : s.row.endonym
  return s.auto ? tr('lang.auto', { name }) : name
}
