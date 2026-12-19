// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is where the page's language meets the device. As the page starts (main.tsx, right
 * after the air gap) it chooses the language once, in this order: `?lang=` for this visit (a tag, or `auto`), else
 * the player's kept choice (LANG_KEY), else the first of the device's languages (navigator.languages) that the page
 * has complete (locales.ts stage 'source' or 'auto'), else English. A preview language is shown only when chosen. The
 * choice is written onto <html> as lang (the device's own tag where it is the same language, so a screen reader
 * speaks it with the right voice and a browser picks the right letter forms) and dir. Later choices come from the
 * Menu's Language item and Sloane's controls card (cycleLanguage: Auto, then each offered language in turn) and from
 * the console (`lang`, langBridge); each is kept between visits, and `auto` forgets it. Every global is read through
 * browserLangEnv() inside a try, so a webview without storage or without navigator.languages still starts, in English.
 * What breaks if it is removed? The page would start in English whatever the device or the kept choice, and nothing
 * could switch it.
 */
import type { LangBridge } from '../07_Execute_Actions/terminal/bridge.ts'
import { automatic, LOCALES, offered, rowOf, type LocaleRow } from './locales.ts'
import { canonical, MAX_ASKED, negotiate } from './negotiate.ts'
import { activeLang, coverage, setLang, stateFor, type LangState } from './store.ts'

/** Where the player's choice of language is kept between visits: a catalog tag; absent while the device decides. */
export const LANG_KEY = 'civic-simulation:lang:v1'

export interface KeyStore { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem(key: string): void }
export interface RootLike { lang: string; dir: string }

/** What the page reads of the device, handed in (a test hands in its own). */
export interface LangEnv {
  readonly query: URLSearchParams
  readonly store: KeyStore | null
  /** The device's languages, best first. */
  readonly device: readonly string[]
  readonly root: RootLike | null
}

/** The kept choice: a tag the page has a catalog for, else null (the device decides). */
export function loadLang(store: KeyStore | null): string | null {
  try {
    const v = store?.getItem(LANG_KEY) ?? null
    return v !== null && v.length <= 32 ? rowOf(v)?.tag ?? null : null
  } catch {
    return null
  }
}

/** Keeps a choice (a catalog tag), or forgets it (null: the device decides again). A store that refuses is passed over. */
export function saveLang(store: KeyStore | null, tag: string | null): void {
  try {
    if (tag === null) store?.removeItem(LANG_KEY)
    else store?.setItem(LANG_KEY, tag)
  } catch {
    // Private browsing, a full store, a webview without one: the choice lasts this visit.
  }
}

/** `?lang=` for this visit: a catalog tag, 'auto', or null (absent or not a language the page has). */
export function langFromQuery(query: URLSearchParams): string | null {
  const v = query.get('lang')
  if (v === null || v.length > 32) return null
  if (v.trim().toLowerCase() === 'auto') return 'auto'
  return rowOf(v.trim())?.tag ?? null
}

/** The language for a visit, from the URL's word, the kept choice and the device's list (in that order). */
export function resolveLang(url: string | null, kept: string | null, device: readonly string[]): LangState {
  if (url !== null && url !== 'auto') return stateFor(url, 'url', device)
  if (url === null && kept !== null) return stateFor(kept, 'kept', device)
  const match = negotiate(device, automatic().map((r) => r.tag))
  return match ? stateFor(match.tag, 'device', device) : stateFor('en', 'default', device)
}

/** Writes the language onto the page's root: lang (the format tag) and dir. */
export function applyRoot(root: RootLike | null, s: LangState): void {
  if (!root) return
  try {
    root.lang = s.intl
    root.dir = s.dir
  } catch {
    // A root that refuses the write keeps its own.
  }
}

let env: LangEnv | null = null

/** The page's start: the language chosen once (URL, kept, device, English), put in use and written onto <html>. */
export function startLanguage(e: LangEnv): LangState {
  env = e
  const s = resolveLang(langFromQuery(e.query), loadLang(e.store), e.device)
  setLang(s)
  applyRoot(e.root, s)
  return s
}

/**
 * A choice made by the player: a catalog tag (kept between visits) or 'auto' (forgotten: the device decides again,
 * also over a `?lang=` of this visit). An error for a word that is not a language the page has.
 */
export function chooseLanguage(choice: string): { state: LangState } | { error: string } {
  const device = env?.device ?? activeLang().asked
  let next: LangState
  if (choice.trim().toLowerCase() === 'auto') {
    saveLang(env?.store ?? null, null)
    next = resolveLang(null, null, device)
  } else {
    const row = rowOf(choice.trim())
    if (!row) return { error: `no language '${choice}' (lang list shows them)` }
    saveLang(env?.store ?? null, row.tag)
    next = stateFor(row.tag, 'kept', device)
  }
  setLang(next)
  applyRoot(env?.root ?? null, next)
  return { state: next }
}

/** The Menu's step: Auto, then each offered language in the Menu's order, then Auto again. */
export function cycleLanguage(): LangState {
  const steps = ['auto', ...offered().map((r) => r.tag)]
  const now = activeLang()
  const at = now.auto ? 0 : steps.indexOf(now.tag)
  const r = chooseLanguage(steps[(at + 1) % steps.length])
  return 'state' in r ? r.state : activeLang()
}

/** The device and page as the browser has them; every read inside a try, so a bare webview still starts. */
export function browserLangEnv(): LangEnv {
  const g = globalThis as { location?: { search?: string }; localStorage?: KeyStore; navigator?: { languages?: readonly string[]; language?: string }; document?: { documentElement?: RootLike } }
  let query = new URLSearchParams()
  try { query = new URLSearchParams(g.location?.search ?? '') } catch { /* no address */ }
  let store: KeyStore | null = null
  try { store = g.localStorage ?? null } catch { /* storage refused */ }
  let device: string[] = []
  try {
    const n = g.navigator
    const list = n?.languages && n.languages.length > 0 ? n.languages : n?.language ? [n.language] : []
    device = list.slice(0, MAX_ASKED).filter((t): t is string => typeof t === 'string')
  } catch { /* no navigator */ }
  let root: RootLike | null = null
  try { root = g.document?.documentElement ?? null } catch { /* no document */ }
  return { query, store, device, root }
}

/** A language's line in the console's list: tag, own name, English name, stage and how much is translated. */
function listLine(r: LocaleRow, now: LangState): string {
  const c = coverage(r.tag)
  const stage = r.stage === 'source' ? 'source' : r.stage === 'auto' ? 'complete' : r.stage === 'preview' ? `preview, ${c.done} of ${c.total} lines` : 'hidden check'
  const mark = r.tag === now.tag ? '*' : ' '
  return `${mark} ${r.tag.padEnd(6)} ${r.endonym} (${r.english}) - ${stage}`
}

/** The console's `lang` (terminal/commands.ts), in the console's own English. */
export function langBridge(): LangBridge {
  return {
    status: () => {
      const s = activeLang()
      const how = s.how === 'url' ? 'chosen for this visit (?lang=)' : s.how === 'kept' ? 'chosen, kept between visits' : s.how === 'device' ? 'following the device' : 'the default (no language of the device is complete here)'
      const asked = s.asked.map((t) => canonical(t) ?? t).join(', ')
      return [
        `language: ${s.row.endonym} (${s.tag}), ${how}; numbers and <html lang> as ${s.intl}`,
        `device asks for: ${asked || 'nothing it says'}`,
        `languages: ${offered().map((r) => r.tag).join(' ')} (lang list for each; lang <tag> to choose; lang auto to follow the device)`,
      ]
    },
    list: () => {
      const now = activeLang()
      return LOCALES.filter((r) => r.stage !== 'hidden' || r.tag === now.tag).map((r) => listLine(r, now))
    },
    set: (choice: string) => {
      const r = chooseLanguage(choice)
      if ('error' in r) return r
      const s = r.state
      const name = `${s.row.endonym} (${s.tag})${s.row.stage === 'preview' ? ', a preview: what is not translated yet shows in English' : ''}`
      return { line: s.auto ? `following the device: ${name}` : `${name}, kept between visits` }
    },
  }
}
