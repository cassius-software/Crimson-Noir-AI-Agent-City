// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It pins browser.ts, where the page meets the device: the order a visit's language is
 * chosen in (?lang=, the kept choice, the device's own where a catalog is complete for it, English), what is kept
 * between visits and what is forgotten, <html lang dir>, the Menu's cycle, a store or a document that refuses, and the
 * console's `lang` lines. Every read goes through a fake environment, so no test depends on the machine's LANG.
 * What breaks if it is removed? A visit could start in a half-translated language nobody chose, a choice could be
 * lost between visits, or <html lang> could name the wrong language to a screen reader, with nothing failing.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { browserLangEnv, chooseLanguage, cycleLanguage, LANG_KEY, langBridge, langFromQuery, loadLang, resolveLang, saveLang, startLanguage, type KeyStore, type LangEnv, type RootLike } from './browser.ts'
import { englishLines } from './catalog.ts'
import { EN } from './en/index.ts'
import { offered } from './locales.ts'
import { activeLang, tr } from './store.ts'

class MemoryStore implements KeyStore {
  readonly map = new Map<string, string>()
  getItem(k: string): string | null { return this.map.get(k) ?? null }
  setItem(k: string, v: string): void { this.map.set(k, v) }
  removeItem(k: string): void { this.map.delete(k) }
}

const REFUSING: KeyStore = {
  getItem: () => { throw new Error('denied') },
  setItem: () => { throw new Error('denied') },
  removeItem: () => { throw new Error('denied') },
}

function env(search: string, device: string[], kept: string | null = null): LangEnv & { store: MemoryStore; root: RootLike } {
  const store = new MemoryStore()
  if (kept !== null) store.setItem(LANG_KEY, kept)
  return { query: new URLSearchParams(search), store, device, root: { lang: 'en', dir: 'ltr' } }
}

test('the kept choice: a tag the page has, in its own case; anything else, or a store that refuses, is none', () => {
  const s = new MemoryStore()
  assert.equal(loadLang(null), null)
  assert.equal(loadLang(s), null)
  s.setItem(LANG_KEY, 'PT-br')
  assert.equal(loadLang(s), 'pt-BR')
  s.setItem(LANG_KEY, 'xx')
  assert.equal(loadLang(s), null)
  s.setItem(LANG_KEY, 'f'.repeat(40))
  assert.equal(loadLang(s), null)
  assert.equal(loadLang(REFUSING), null)
  saveLang(s, 'de')
  assert.equal(s.getItem(LANG_KEY), 'de')
  saveLang(s, null)
  assert.equal(s.getItem(LANG_KEY), null)
  assert.doesNotThrow(() => { saveLang(REFUSING, 'fr'); saveLang(REFUSING, null); saveLang(null, 'fr') })
})

test('?lang= for this visit: a tag the page has, or auto; anything else is passed over', () => {
  assert.equal(langFromQuery(new URLSearchParams('lang=fr')), 'fr')
  assert.equal(langFromQuery(new URLSearchParams('lang=pt-br')), 'pt-BR')
  assert.equal(langFromQuery(new URLSearchParams('lang=en-xa')), 'en-XA', 'the hidden pseudo-language is reachable by its tag')
  assert.equal(langFromQuery(new URLSearchParams('lang=AUTO')), 'auto')
  assert.equal(langFromQuery(new URLSearchParams('lang=xx')), null)
  assert.equal(langFromQuery(new URLSearchParams('lang=')), null)
  assert.equal(langFromQuery(new URLSearchParams(`lang=${'f'.repeat(40)}`)), null)
  assert.equal(langFromQuery(new URLSearchParams('')), null)
})

test('a visit\'s language: the URL, else the kept choice, else the device\'s where a catalog is complete, else English', () => {
  assert.deepEqual([resolveLang('de', 'fr', ['es']).tag, resolveLang('de', 'fr', ['es']).how], ['de', 'url'])
  assert.deepEqual([resolveLang(null, 'fr', ['es']).tag, resolveLang(null, 'fr', ['es']).how], ['fr', 'kept'])
  const auto = resolveLang('auto', 'fr', ['en-GB'])
  assert.deepEqual([auto.tag, auto.how, auto.intl, auto.auto], ['en', 'device', 'en-GB', true], '?lang=auto passes over the kept choice for this visit')
  // A preview is never given without a choice: a French device starts in English until its player picks French.
  const french = resolveLang(null, null, ['fr-CA'])
  assert.deepEqual([french.tag, french.how, french.intl], ['en', 'default', 'en'])
  const both = resolveLang(null, null, ['fr-CA', 'en-AU'])
  assert.deepEqual([both.tag, both.how, both.intl], ['en', 'device', 'en-AU'])
  assert.deepEqual(resolveLang(null, null, []).how, 'default')
  assert.deepEqual(resolveLang(null, null, ['fr-CA']).asked, ['fr-CA'], 'the device\'s list is kept for the console')
})

test('the start: chosen once, put in use and written onto <html lang dir>; a root that refuses keeps its own', () => {
  const e = env('?lang=fr', ['fr-CA'])
  const s = startLanguage(e)
  assert.equal(s, activeLang())
  assert.deepEqual([s.tag, s.how, s.intl], ['fr', 'url', 'fr-CA'])
  assert.deepEqual(e.root, { lang: 'fr-CA', dir: 'ltr' })
  assert.equal(e.store.getItem(LANG_KEY), null, 'a visit\'s ?lang= is not kept')
  const stubborn = { get lang() { return 'en' }, set lang(_: string) { throw new Error('read only') }, dir: 'ltr' }
  assert.doesNotThrow(() => startLanguage({ ...env('', []), root: stubborn }))
  assert.doesNotThrow(() => startLanguage({ query: new URLSearchParams(), store: REFUSING, device: [], root: null }))
  assert.equal(activeLang().tag, 'en')
})

test('a player\'s choice is kept between visits; auto forgets it; a word that is not a language changes nothing', () => {
  const e = env('', ['de-AT', 'en-US'], 'es')
  assert.equal(startLanguage(e).tag, 'es')
  const fr = chooseLanguage('fr')
  assert.ok('state' in fr)
  assert.deepEqual([fr.state.tag, fr.state.how, fr.state.intl], ['fr', 'kept', 'fr'])
  assert.equal(e.store.getItem(LANG_KEY), 'fr')
  assert.equal(e.root.lang, 'fr')
  const de = chooseLanguage(' DE ')
  assert.ok('state' in de)
  assert.equal(de.state.intl, 'de-AT', 'the device\'s own region of the chosen language')
  assert.equal(e.root.lang, 'de-AT')
  const bad = chooseLanguage('martian')
  assert.deepEqual(bad, { error: 'no language \'martian\' (lang list shows them)' })
  assert.equal(activeLang().tag, 'de')
  const auto = chooseLanguage('auto')
  assert.ok('state' in auto)
  assert.deepEqual([auto.state.tag, auto.state.how, auto.state.intl], ['en', 'device', 'en-US'])
  assert.equal(e.store.getItem(LANG_KEY), null)
})

test('the Menu\'s step: Auto, then each offered language, then Auto again; the hidden one steps back to Auto', () => {
  const e = env('', ['en-CA'])
  startLanguage(e)
  const seen: string[] = []
  for (let i = 0; i < 6; i++) {
    const s = cycleLanguage()
    seen.push(s.auto ? 'auto' : s.tag)
  }
  assert.deepEqual(seen, ['en', 'fr', 'es', 'pt-BR', 'de', 'auto'])
  assert.equal(e.store.getItem(LANG_KEY), null, 'back to the device: nothing kept')
  startLanguage(env('?lang=en-XA', []))
  assert.equal(cycleLanguage().auto, true)
})

test('the mirrored pseudo-language: right to left on the root, English words, never offered', () => {
  const e = env('?lang=ar-XB', ['en-CA'])
  const s = startLanguage(e)
  assert.equal(s.tag, 'ar-XB')
  assert.equal(s.dir, 'rtl')
  assert.deepEqual([e.root.lang, e.root.dir], ['ar-XB', 'rtl'])
  assert.equal(tr('menu.console'), EN.menu.console, 'its words are English')
  assert.ok(!offered().some((r) => r.tag === 'ar-XB'), 'a check, never offered')
  assert.equal(resolveLang(null, null, ['ar-SA', 'ar']).tag, 'en', 'a device asking for Arabic is not given the check')
  startLanguage(env('', ['en-CA']))
})

test('the browser\'s environment: every read guarded, so a bare webview or a refusing document still starts', () => {
  const plain = browserLangEnv()
  assert.ok(plain.query instanceof URLSearchParams)
  assert.ok(Array.isArray(plain.device) && plain.device.every((t) => typeof t === 'string'))
  const had = Object.getOwnPropertyDescriptor(globalThis, 'document')
  Object.defineProperty(globalThis, 'document', { configurable: true, get() { throw new Error('denied') } })
  try {
    assert.equal(browserLangEnv().root, null)
  } finally {
    if (had) Object.defineProperty(globalThis, 'document', had)
    else delete (globalThis as { document?: unknown }).document
  }
})

test('the console\'s lines: where the language stands, the list with each one\'s coverage, and a switch\'s line', () => {
  const e = env('', ['fr-CA', 'en-GB'])
  startLanguage(e)
  const b = langBridge()
  const total = englishLines(EN).length
  assert.deepEqual(b.status(), [
    'language: English (en), following the device; numbers and <html lang> as en-GB',
    'device asks for: fr-CA, en-GB',
    'languages: en fr es pt-BR de (lang list for each; lang <tag> to choose; lang auto to follow the device)',
  ])
  assert.deepEqual(b.list(), [
    '* en     English (English) - source',
    `  fr     Français (French) - preview, ${total} of ${total} lines`,
    `  es     Español (Spanish) - preview, ${total} of ${total} lines`,
    `  pt-BR  Português (Brasil) (Portuguese (Brazil)) - preview, ${total} of ${total} lines`,
    `  de     Deutsch (German) - preview, ${total} of ${total} lines`,
  ])
  assert.deepEqual(b.set('fr'), { line: 'Français (fr), a preview: what is not translated yet shows in English, kept between visits' })
  assert.match(b.status()[0], /^language: Français \(fr\), chosen, kept between visits; numbers and <html lang> as fr-CA$/)
  assert.deepEqual(b.set('en'), { line: 'English (en), kept between visits' })
  assert.deepEqual(b.set('auto'), { line: 'following the device: English (en)' })
  assert.deepEqual(b.set('xx'), { error: 'no language \'xx\' (lang list shows them)' })
  startLanguage(env('?lang=en-XA', []))
  assert.deepEqual(b.list().at(-1), '* en-XA  Ëñĝļîšĥ (pseudo) (Pseudo-English) - hidden check', 'the hidden one is listed only while it is in use')
  assert.match(b.status()[0], /chosen for this visit \(\?lang=\)/)
  assert.equal(b.status()[1], 'device asks for: nothing it says')
  startLanguage(env('', []))
})
