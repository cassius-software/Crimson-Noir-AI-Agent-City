// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It pins store.ts, the page's one language state and tr(): English until something sets
 * another (whatever the machine's LANG), each English line word for word (the browser smoke and the first walk find
 * the Menu's buttons by them), a translation shown only where it is current, English formatted as English, a key
 * shown for a line that does not exist, the pseudo-language, the Language item's name, the listeners, and that no
 * line of any language throws.
 * What breaks if it is removed? A reworded English line that the smoke relies on, a stale translation shown as
 * current, or a switch that redraws nothing, would all pass unseen.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { englishLines, type MsgKey } from './catalog.ts'
import { EN } from './en/index.ts'
import { LOCALES } from './locales.ts'
import { pseudo } from './pseudo.ts'
import { activeLang, coverage, languageName, onLang, setLang, stateFor, tr, trParts } from './store.ts'

const ENGLISH = stateFor('en', 'default')
const reset = (): void => setLang(ENGLISH)
const NBSP = String.fromCodePoint(0xa0)

test('English until something sets another, whatever the machine\'s LANG', () => {
  const s = activeLang()
  assert.equal(s.tag, 'en')
  assert.equal(s.intl, 'en')
  assert.equal(s.dir, 'ltr')
  assert.equal(s.how, 'default')
  assert.equal(s.auto, true)
  assert.deepEqual(s.asked, [])
  assert.ok(Object.isFrozen(s) && Object.isFrozen(s.asked))
})

test('every English line of the Menu, word for word (the smoke and the first walk find the buttons by these)', () => {
  reset()
  const want: [MsgKey, Record<string, string | number>, string][] = [
    ['menu.console', {}, 'Console'],
    ['menu.garage', {}, 'Garage'],
    ['menu.modelFile', {}, 'Model file'],
    ['menu.clockBack', {}, 'Clock −1 h'],
    ['menu.clockForward', {}, 'Clock +1 h'],
    ['menu.ghost', {}, 'Ghost view'],
    ['menu.rain', {}, 'Rain mode'],
    ['menu.mic', {}, 'Microphone'],
    ['menu.headset', {}, 'Headset'],
    ['menu.contrast', {}, 'High contrast'],
    ['menu.solidGlass', {}, 'Solid glass'],
    ['menu.autoFade', {}, 'Auto-fade'],
    ['menu.textSize', { size: 125 }, 'Text size 125 %'],
    ['menu.hud', { shown: 'yes' }, 'Hide HUD'],
    ['menu.hud', { shown: 'no' }, 'Show HUD'],
    ['menu.state', { item: 'Ghost view', on: 'yes' }, 'Ghost view · On'],
    ['menu.state', { item: 'Rain mode', on: 'no' }, 'Rain mode · Off'],
    ['menu.language', { name: 'English' }, 'Language · English'],
    ['menu.keyboard', {}, 'Keyboard'],
    ['menu.label', {}, 'Menu'],
    ['menu.gestureNote', { item: 'Headset' }, 'Headset: press it again with a key, a click or a tap. The browser allows it only inside a person\'s own press.'],
    ['menu.padHint', { choose: 'A', close: 'B or Start' }, 'A choose · B or Start close'],
    ['lang.auto', { name: 'English' }, 'Auto (English)'],
    ['lang.preview', { name: 'Français' }, 'Français (preview)'],
  ]
  for (const [key, args, line] of want) assert.equal(tr(key, args), line, key)
  // The HUD's lines are pinned the same way beside it (07_Execute_Actions/hudWords.test.ts).
  const pinned = englishLines(EN).filter(([k]) => k.startsWith('menu.') || k.startsWith('lang.'))
  assert.equal(new Set(want.map(([k]) => k)).size, pinned.length, 'every Menu and Language line is pinned here')
})

test('a key that does not exist shows as itself; a missing value as its name; nothing throws', () => {
  reset()
  assert.equal(tr('menu.nope' as MsgKey), 'menu.nope')
  assert.deepEqual(trParts('nope' as MsgKey), ['nope'])
  assert.equal(tr('menu.textSize'), 'Text size {size} %')
  for (const row of LOCALES) {
    setLang(stateFor(row.tag, 'kept', ['fr-CA', 'de-AT', 'pt-PT', 'es-MX', 'en-GB']))
    for (const [key] of englishLines(EN)) {
      const line = tr(key)
      assert.ok(line.length > 0 && line !== key, `${row.tag} ${key}`)
    }
  }
  reset()
})

test('a translation where it is current, formatted in the device\'s region of that language', () => {
  setLang(stateFor('fr', 'kept', ['fr-CA']))
  assert.equal(activeLang().intl, 'fr-CA')
  assert.equal(tr('menu.ghost'), 'Vue fantôme')
  assert.equal(tr('menu.textSize', { size: 125 }), `Taille du texte 125${NBSP}%`)
  assert.equal(tr('menu.hud', { shown: 'yes' }), 'Masquer le HUD')
  assert.equal(tr('menu.state', { item: 'Vue fantôme', on: 'yes' }), 'Vue fantôme · Activé')
  setLang(stateFor('de', 'kept'))
  assert.equal(tr('menu.console'), 'Konsole')
  assert.equal(tr('menu.textSize', { size: 1000 }), `Textgröße 1.000${NBSP}%`, 'German digits')
  setLang(stateFor('pt-BR', 'kept', ['pt-PT']))
  assert.equal(activeLang().intl, 'pt-BR', 'Brazilian Portuguese is not formatted as Portugal\'s')
  assert.equal(tr('menu.keyboard'), 'Teclado')
  setLang(stateFor('es', 'kept'))
  assert.equal(tr('menu.label'), 'Menú')
  reset()
})

test('English is formatted in the device\'s English; a tag the page has no catalog for is English', () => {
  setLang(stateFor('en', 'device', ['en-IN']))
  assert.equal(tr('menu.textSize', { size: 100000 }), 'Text size 1,00,000 %')
  const unknown = stateFor('xx', 'kept')
  assert.equal(unknown.tag, 'en')
  reset()
})

test('the pseudo-language: letters accented, values kept, a third longer, between ⟦ ⟧', () => {
  assert.deepEqual(pseudo(['abc ', { arg: 'n', text: '5' }]), ['⟦', 'áƀç ', { arg: 'n', text: '5' }, ' ··⟧'])
  assert.deepEqual(pseudo([]), ['⟦', ' ·⟧'], 'never an empty pad')
  setLang(stateFor('en-XA', 'url'))
  assert.equal(tr('menu.console'), '⟦Çöñšöļé ···⟧')
  assert.match(tr('menu.textSize', { size: 125 }), /^⟦Ţéẋţ šîžé 125 % ·+⟧$/)
  assert.equal(languageName(), 'Ëñĝļîšĥ (pseudo)')
  reset()
})

test('the Language item names the language in its own words: a preview marked, the device\'s choice as Auto', () => {
  reset()
  assert.equal(languageName(), 'Auto (English)')
  setLang(stateFor('en', 'kept'))
  assert.equal(languageName(), 'English')
  setLang(stateFor('fr', 'kept'))
  assert.equal(languageName(), 'Français (aperçu)')
  setLang(stateFor('de', 'url'))
  assert.equal(languageName(), 'Deutsch (Vorschau)')
  assert.equal(languageName(stateFor('es', 'device')), 'Automatisch (Español (Vorschau))', 'named in the words of the language in use (German here)')
  reset()
})

test('listeners hear each change once, never a repeat of the same choice; one that throws does not stop the rest', () => {
  reset()
  const heard: string[] = []
  const errors: unknown[] = []
  const was = console.error
  console.error = (e: unknown) => { errors.push(e) }
  try {
    const stopBad = onLang(() => { throw new Error('bad listener') })
    const stop = onLang(() => { heard.push(activeLang().tag) })
    const before = activeLang()
    setLang(stateFor('en', 'default'))
    assert.equal(activeLang(), before, 'the same choice: the same object, no call')
    setLang(stateFor('fr', 'kept'))
    setLang(stateFor('fr', 'kept'))
    setLang(stateFor('fr', 'kept', ['fr-BE']))
    setLang(stateFor('fr', 'url', ['fr-BE']))
    stop()
    stopBad()
    setLang(stateFor('de', 'kept'))
    assert.deepEqual(heard, ['fr', 'fr', 'fr'], 'a new tag, a new region, a new way of choosing: each heard')
    assert.equal(errors.length, 3)
  } finally {
    console.error = was
    reset()
  }
})

test('coverage: every English line for English, every current line of a translation, none for a tag without one', () => {
  const total = englishLines(EN).length
  assert.deepEqual(coverage('en'), { done: total, total })
  for (const tag of ['fr', 'es', 'pt-BR', 'de']) assert.deepEqual(coverage(tag), { done: total, total }, tag)
  assert.deepEqual(coverage('xx'), { done: 0, total })
})
