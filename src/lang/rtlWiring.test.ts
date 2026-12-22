// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It holds the surfaces already laid out for both directions to the logical sides: on them
 * a margin, a padding or an alignment is written as start and end (ms-, me-, ps-, pe-, text-start, text-end), never
 * as left and right, so the page turns round under <html dir="rtl"> (src/lang/browser.ts applyRoot; `?lang=ar-XB`
 * shows it in English). An arrow that points along the line turns with it (rtl:-scale-x-100).
 * Still laid out left to right, and turned in a later slice: the HUD (Hud.tsx), Sloane's card (Concierge.tsx), the
 * talk layer (TalkLayer.tsx), the first walk (FirstWalk.tsx), the shell (App.tsx) and the touch controls
 * (TouchControls.tsx). Their panels sit against the screen's physical edges (the safe-area insets, the touch pads),
 * so each needs its own reading of which edge is the start, not a rename.
 * What breaks if it is removed? A card already turned could take a left or a right again, and a right-to-left
 * language would find it the wrong way round.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const read = (rel: string): string => readFileSync(new URL(rel, import.meta.url), 'utf8')
/** The source without its comments, its strings kept (a class list lives in one). */
const code = (src: string): string => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:"'`])\/\/[^\n]*/g, '$1')

/** A Tailwind class that names a physical side along the line. */
const PHYSICAL = /(?<=[\s"'`{:(])(-?(?:m[lr]|p[lr]|scroll-[mp][lr]|left|right|inset-[lr])-[\w./[\]%()-]+|text-(?:left|right)\b|rounded-(?:[lr]|tl|tr|bl|br)(?:-[\w./[\]-]+)?|border-[lr](?:-[\w./[\]-]+)?(?=[\s"'`}])|(?:float|clear)-(?:left|right)\b)/g

const TURNED = [
  '../07_Execute_Actions/ActCard.tsx',
  '../07_Execute_Actions/Customizer.tsx',
  '../07_Execute_Actions/HomeCard.tsx',
  '../07_Execute_Actions/PadMenu.tsx',
  '../07_Execute_Actions/RecoveryCard.tsx',
  '../07_Execute_Actions/StoreCard.tsx',
  '../07_Execute_Actions/TitleBar.tsx',
  '../07_Execute_Actions/onboarding/Onboarding.tsx',
  './LanguageGlyph.tsx',
] as const

test('the surfaces laid out for both directions name no physical side along the line', () => {
  for (const file of TURNED) {
    const found = [...code(read(file)).matchAll(PHYSICAL)].map((m) => m[1])
    assert.deepEqual(found, [], `${file}: write start and end (ms- me- ps- pe- text-start text-end start- end- rounded-s- border-s-), not left and right`)
  }
  // The pattern itself: it finds what it is meant to, and leaves the logical sides and words alone.
  const probe = (s: string): string[] => [...` ${s} `.matchAll(PHYSICAL)].map((m) => m[1])
  assert.deepEqual(probe('ml-1 pointer-coarse:pr-2 -mr-3 text-right left-0 rounded-l-full border-l'), ['ml-1', 'pr-2', '-mr-3', 'text-right', 'left-0', 'rounded-l-full', 'border-l'])
  assert.deepEqual(probe('ms-1 pe-2 text-start start-0 rounded-s-full border-s left hand mx-2 px-3'), [])
})

test('an arrow along the line turns round with it: the home card\'s previous and next', () => {
  const home = code(read('../07_Execute_Actions/HomeCard.tsx'))
  for (const [action, glyph] of [['prev', '◀'], ['next', '▶']] as const) {
    const i = home.indexOf(`data-action="${action}" data-touch>${glyph}</button>`)
    assert.ok(i > 0, action)
    const button = home.slice(home.lastIndexOf('<button', i), i)
    assert.match(button, /rtl:-scale-x-100/, `${action}: its arrow points the way the toolbar runs`)
  }
})

test('the wardrobe\'s look code runs left to right in every language; what a player types follows its own text', () => {
  const card = code(read('../07_Execute_Actions/Customizer.tsx'))
  assert.match(card, /<code dir="ltr" className="[^"]*" data-look-code>\{code6\}<\/code>/)
  for (const [value, dir] of [['code', 'ltr'], ['role', 'auto'], ['voiceText', 'auto'], ['newName', 'auto']] as const) {
    assert.match(card, new RegExp(`<input\\n\\s+dir="${dir}"\\n\\s+value=\\{${value}\\}`), value)
  }
})

test('the root takes the direction of the language in use, and the mirrored check is a hidden row', () => {
  const browser = read('./browser.ts')
  assert.match(browser, /\n {4}root\.dir = s\.dir\n/)
  const locales = read('./locales.ts')
  assert.match(locales, /\{ tag: PSEUDO_RTL, endonym: '[^']+', english: '[^']+', dir: 'rtl', stage: 'hidden' \}/)
})
