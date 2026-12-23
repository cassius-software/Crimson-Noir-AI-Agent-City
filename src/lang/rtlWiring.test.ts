// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It holds the surfaces already laid out for both directions to the logical sides: on them
 * a margin, a padding or an alignment is written as start and end (ms-, me-, ps-, pe-, text-start, text-end), never
 * as left and right, so the page turns round under <html dir="rtl"> (src/lang/browser.ts applyRoot; `?lang=ar-XB`
 * shows it in English). An arrow that points along the line turns with it (rtl:-scale-x-100).
 * The screens over the city (the HUD, Sloane's card, the talk layer, the first walk, the shell and the touch
 * controls) turn inside their panels the same way, but where each panel stands stays as it is, as a game's HUD does:
 * the minimap, the readouts, Sloane's card and the talk labels keep their corners, and the stick stays under the left
 * thumb and the buttons under the right, so a player's eyes and thumbs find the same places in every language. Those
 * corners are the screen's own (each takes its edge's safe-area inset or a touch pad's measured edge), so there a left
 * or a right is a place on the glass, not a side of a line.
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

/** A side along the line inside a panel: a margin, a padding, an alignment, a border or a rounding. */
const INNER = /(?<=[\s"'`{:(])(-?(?:m[lr]|p[lr]|scroll-[mp][lr])-[\w./[\]%()-]+|text-(?:left|right)\b|rounded-(?:[lr]|tl|tr|bl|br)(?=[-\s"'`}])(?:-[\w./[\]-]+)?|border-[lr](?:-[\w./[\]-]+)?(?=[\s"'`}])|(?:float|clear)-(?:left|right)\b)/g

/** The screens over the city: turned inside their panels; their panels keep the screen's corners. */
const OVER_THE_CITY = [
  '../App.tsx',
  '../04_Connect_Hardware/TouchControls.tsx',
  '../07_Execute_Actions/Concierge.tsx',
  '../07_Execute_Actions/Hud.tsx',
  '../07_Execute_Actions/TalkLayer.tsx',
  '../07_Execute_Actions/onboarding/FirstWalk.tsx',
] as const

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

test('the screens over the city name no side along the line inside a panel; their corners stay the screen\'s', () => {
  for (const file of OVER_THE_CITY) {
    const src = code(read(file))
    const found = [...src.matchAll(INNER)].map((m) => m[1])
    assert.deepEqual(found, [], `${file}: inside a panel write start and end (ms- me- ps- pe- text-start text-end rounded-s- border-s-)`)
  }
  const probe = (s: string): string[] => [...` ${s} `.matchAll(INNER)].map((m) => m[1])
  assert.deepEqual(probe('pr-2.5 last-of-type:rounded-r-full border-l -mr-2 text-left left-0 right-[max(0.75rem,env(safe-area-inset-right))]'), ['pr-2.5', 'rounded-r-full', 'border-l', '-mr-2', 'text-left'])
  // The corners: the readouts and the minimap keep theirs, Sloane's card keeps clear of the buttons by their measured
  // left edge, and the stick and the look zone keep their halves of the screen.
  const hud = code(read('../07_Execute_Actions/Hud.tsx'))
  assert.match(hud, /className=\{`absolute top-0 right-0 w-72 px-5 py-4 \$\{panel\}`\}/, 'the readouts: top right')
  assert.match(hud, /className=\{`absolute bottom-0 left-0 h-52 w-52 overflow-hidden rounded-full/, 'the minimap: bottom left')
  const touch = code(read('../04_Connect_Hardware/TouchControls.tsx'))
  assert.match(touch, /absolute top-0 right-0 bottom-0 w-1\/2`\}/, 'the look zone: the right half')
  // The controls' layer runs left to right in every language (the Menu button keeps its corner, Run stays outermost);
  // the Menu's sheet is drawn outside it and reads in the language's direction.
  const layer = touch.indexOf('<div ref={layer} dir="ltr" className="pointer-events-none absolute inset-0 z-10 select-none" style={ROOT_STYLE}>')
  assert.ok(layer > 0, 'the controls\' layer is left to right')
  assert.match(touch.slice(layer), /\n {6}<\/div>\n {6}\{menu && menuAt && <MenuSheet /, 'the sheet stands beside the layer, not in it')
  // A corner's stack hugs its corner both ways: the chips under the header stay against the left edge, the minimap's
  // column against the right.
  for (const stack of ['absolute top-0 left-0 flex flex-col items-start gap-2 rtl:items-end', 'absolute top-0 left-0 flex max-w-full flex-col items-start gap-2 rtl:items-end', 'absolute top-0 right-0 flex flex-col items-end gap-2 rtl:items-start']) {
    assert.ok(hud.includes(`className="${stack}"`), stack)
  }
  assert.match(code(read('../04_Connect_Hardware/TouchControls.tsx')), /page\.setProperty\('--touch-left', `\$\{Math\.round\(window\.innerWidth - r\.left\)\}px`\)/, 'the buttons\' left edge, measured on the glass')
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
