// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It pins how the language reaches the page (the modules are tested beside them; this is
 * the React and start-up side no Node test can run): main.tsx chooses the language after the air gap and before the
 * first draw; nothing in src/lang reads a browser global at load, and only browserLangEnv reads one at all; every
 * surface that draws catalog words subscribes with useLang() and makes its words while drawing, never at load; the
 * Menu, the pad's menu and Sloane's card carry the Language item; both consoles know `lang`; and the Menu's items keep
 * the ids the smoke, the stylesheet and the first walk find them by. The Menu's English words are pinned in
 * store.test.ts.
 * What breaks if it is removed? A surface that keeps its old words after a switch, a language read before the page
 * could know it, or a Menu item that a test finds by its English text and loses in French, with every unit test green.
 */
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { LANG_ARGS } from '../07_Execute_Actions/terminal/commands.ts'
import { offered } from './locales.ts'
import { languageName, setLang, stateFor, tr } from './store.ts'

const read = (p: string): string => readFileSync(new URL(p, import.meta.url), 'utf8')
/** Source without its comments, so a word in a comment is not taken for code. */
const code = (src: string): string => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1')
const between = (s: string, a: string, b: string): string => {
  const i = s.indexOf(a)
  assert.ok(i >= 0, a)
  const j = s.indexOf(b, i + a.length)
  assert.ok(j >= 0, b)
  return s.slice(i, j)
}

const MAIN = read('../main.tsx')
const APP = read('../App.tsx')
const CONCIERGE = read('../07_Execute_Actions/Concierge.tsx')
const TOUCH = read('../04_Connect_Hardware/TouchControls.tsx')
const PAD_MENU = read('../07_Execute_Actions/PadMenu.tsx')
const HUD = read('../07_Execute_Actions/Hud.tsx')
const HUD_WORDS = read('../07_Execute_Actions/hudWords.ts')
const ACT_CARD = read('../07_Execute_Actions/ActCard.tsx')
const STORE_CARD = read('../07_Execute_Actions/StoreCard.tsx')
const SHOP_WORDS = read('../07_Execute_Actions/shopWords.ts')
const HOME_CARD = read('../07_Execute_Actions/HomeCard.tsx')
const FURNISH_VISIT = read('../07_Execute_Actions/furnishVisit.ts')
const GLYPHS = read('../07_Execute_Actions/glyphs.ts')
const CUSTOMIZER = read('../07_Execute_Actions/Customizer.tsx')
const WARDROBE_WORDS = read('../07_Execute_Actions/wardrobeWords.ts')
const ONBOARDING = read('../07_Execute_Actions/onboarding/Onboarding.tsx')
const ONBOARDING_SCRIPT = read('../07_Execute_Actions/onboarding/script.ts')
const FIRST_WALK = read('../09_Cognition/firstWalk.ts')
const FIRST_WALK_HOOK = read('../07_Execute_Actions/onboarding/useFirstWalk.ts')
const FIRST_WALK_CARD = read('../07_Execute_Actions/onboarding/FirstWalk.tsx')
const MENU_ITEMS = read('../04_Connect_Hardware/menuItems.ts')
const COMMANDS = read('../07_Execute_Actions/terminal/commands.ts')
const CONSOLE_BRIDGE = read('../07_Execute_Actions/terminal/consoleBridge.ts')

test('main.tsx chooses the language after the air gap and before the first draw', () => {
  assert.match(MAIN, /^import \{ browserLangEnv, startLanguage \} from '\.\/lang\/browser\.ts'$/m)
  const gap = MAIN.indexOf('\ninstallAirgap(globalThis)\n')
  const lang = MAIN.indexOf('\nstartLanguage(browserLangEnv())\n')
  const root = MAIN.indexOf('\ncreateRoot(')
  assert.ok(gap > 0 && lang > gap && root > lang, 'air gap, then the language, then React')
  assert.equal(MAIN.match(/startLanguage\(/g)?.length, 1, 'chosen once')
})

test('nothing in src/lang reads a browser global at load; only browserLangEnv reads one at all', () => {
  const dir = new URL('./', import.meta.url)
  const files: string[] = []
  const walk = (rel: string): void => {
    for (const e of readdirSync(new URL(rel, dir), { withFileTypes: true })) {
      if (e.isDirectory()) walk(`${rel}${e.name}/`)
      else if (/\.tsx?$/.test(e.name) && !e.name.endsWith('.test.ts')) files.push(`${rel}${e.name}`)
    }
  }
  walk('./')
  assert.ok(files.length >= 15, files.join(', '))
  const GLOBALS = /\b(?:navigator|window|document|localStorage|sessionStorage|location|globalThis|self)\b/
  for (const f of files) {
    let src = code(read(f))
    if (f === './browser.ts') src = src.replace(between(src, 'export function browserLangEnv(): LangEnv {', '\n}\n'), '')
    assert.doesNotMatch(src, GLOBALS, `${f} reads no browser global`)
  }
})

test('every surface with catalog words subscribes and makes its words while drawing, never at load', () => {
  assert.match(between(APP, 'function GuiShell(', 'const canvasRef = useRef'), /\n {2}useLang\(\)\n/)
  assert.match(between(CONCIERGE, 'export function Concierge(', 'const small = useSyncExternalStore'), /\n {2}useLang\(\)\n/)
  assert.match(between(TOUCH, 'function MenuButton(', 'return ('), /\n {2}useLang\(\)\n/)
  assert.match(between(TOUCH, 'function MenuSheet(', 'const items = menuItems(host, input)'), /\n {2}useLang\(\)\n/)
  assert.match(between(PAD_MENU, 'function Panel(', 'const [at, setAt]'), /\n {2}useLang\(\)\n/)
  // The HUD: before its early return (a hook is called on every draw), and its pill and badge are drawn inside it.
  assert.match(between(HUD, 'export function Hud(', '  if (!s) return null'), /\n {2}useLang\(\)\n/)
  assert.ok(!/\bmemo\(/.test(HUD), 'no part of the HUD is memoised past a switch of language')
  // The cards: the city action card, a shop's and a home's, each before anything it draws (a home's before its early
  // return; its furnishing view is drawn inside it, and the visit's words are made as they are said).
  assert.match(between(ACT_CARD, 'export function ActCard(', '// One decision'), /\n {2}useLang\(\)\n/)
  assert.match(between(STORE_CARD, 'export function StoreCard(', 'if (!visible || !shop) return null'), /\n {2}useLang\(\)\n/)
  assert.match(between(HOME_CARD, 'export function HomeCard(', 'if (!open || home === null || room === null || !item) return null'), /\n {2}useLang\(\)\n/)
  // The wardrobe: before its early return, with no part memoised past a switch (its memos hold shapes, not words).
  assert.match(between(CUSTOMIZER, 'export function Customizer(', '  if (!visible) return null'), /\n {2}useLang\(\)\n/)
  assert.ok(!/\bmemo\(/.test(CUSTOMIZER), 'no part of the wardrobe is memoised past a switch of language')
  // The first-visit card: before its first state, and the script makes its words when asked (lineFor, said), so a
  // switch of language redraws the whole conversation; its choices' memo holds the step's list, not words.
  assert.match(between(ONBOARDING, 'export function Onboarding(', 'const [step, setStep]'), /\n {2}const lang = useLang\(\)\n/)
  // The first walk: its hook before its first state (a switch turns the card and Sloane's newest line), its card before
  // anything it draws; the walk's script makes its words when asked (cardFor, lineOf), never at load.
  assert.match(between(FIRST_WALK_HOOK, 'export function useFirstWalk(', 'const walk = useRef'), /\n {2}const lang = useLang\(\)\n/)
  assert.match(between(FIRST_WALK_CARD, 'export function FirstWalkCard(', 'const compact = useSyncExternalStore'), /\n {2}useLang\(\)\n/)
  assert.ok(!/\bmemo\(/.test(FIRST_WALK_CARD), 'no part of the first walk\'s card is memoised past a switch of language')
  assert.ok(!/\bmemo\(/.test(ONBOARDING), 'no part of the first-visit card is memoised past a switch of language')
  // A word made at load would stay in the language of the moment the page started.
  for (const [name, src] of [['App.tsx', APP], ['Concierge.tsx', CONCIERGE], ['TouchControls.tsx', TOUCH], ['PadMenu.tsx', PAD_MENU], ['menuItems.ts', MENU_ITEMS], ['Hud.tsx', HUD], ['hudWords.ts', HUD_WORDS], ['ActCard.tsx', ACT_CARD], ['StoreCard.tsx', STORE_CARD], ['shopWords.ts', SHOP_WORDS], ['HomeCard.tsx', HOME_CARD], ['furnishVisit.ts', FURNISH_VISIT], ['glyphs.ts', GLYPHS], ['Customizer.tsx', CUSTOMIZER], ['wardrobeWords.ts', WARDROBE_WORDS], ['Onboarding.tsx', ONBOARDING], ['onboarding/script.ts', ONBOARDING_SCRIPT], ['firstWalk.ts', FIRST_WALK], ['useFirstWalk.ts', FIRST_WALK_HOOK], ['FirstWalk.tsx', FIRST_WALK_CARD]] as const) {
    assert.doesNotMatch(code(src), /^(?:export )?(?:const|let|var) [^\n]*\btr(?:Parts)?\(/m, `${name}: no catalog word at load`)
  }
})

test('the Language item: in the Menu while open, in the pad\'s menu, on Sloane\'s card, on the first-visit card, and in both consoles', () => {
  // The first-visit card: at its foot, before the first answer, the same step as the Menu's (Auto, then each language).
  assert.match(ONBOARDING, /<button type="button" onClick=\{\(\) => cycleLanguage\(\)\} [^\n]* data-onboarding-lang>\n\s+<LanguageGlyph \/>\{tr\('menu\.language', \{ name: languageName\(\) \}\)\}\n\s+<\/button>/)
  assert.match(between(APP, 'const menuHost: TouchMenuHost | null = ', '} : null'), /\n(?:\s*\/\/[^\n]*\n)*\s+onLanguage: \(\) => \{ cycleLanguage\(\) \},\n/)
  assert.match(APP, /onLook=\{openLook\}\n\s+onLanguage=\{cycleLanguage\}\n/)
  assert.match(CONCIERGE, /\{onLanguage && \(\n\s+<button type="button" onClick=\{onLanguage\} className=\{link\} data-action="language">\n\s+<LanguageGlyph \/>\{tr\('menu\.language', \{ name: languageName\(\) \}\)\}\n\s+<\/button>\n\s+\)\}/)
  assert.match(APP, /access: accessBridge\([^\n]*\),\n\s+lang: langBridge\(\),\n/, 'the city\'s console')
  assert.match(between(APP, 'function ttyBridge(vram: string | null): TerminalBridge {', '\n}\n'), /\n\s+lang: langBridge\(\),\n/, 'the console alone')
  assert.match(CONSOLE_BRIDGE, /\.\.\.\(deps\.lang && \{ lang: deps\.lang \}\)/)
  assert.match(COMMANDS, /\{ name: 'lang', usage: 'lang \[list\|auto\|<tag>\]'/)
  assert.deepEqual([...LANG_ARGS], ['auto', 'list', ...offered().map((r) => r.tag)].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)), 'the console completes every offered language')
  // The sheet and the pad's menu draw the globe beside the item, and its words through menuText.
  for (const src of [TOUCH, PAD_MENU]) {
    assert.match(src, /\{it\.icon === 'language' && <LanguageGlyph \/>\}\n\s+\{menuText\(it\)\}/)
    assert.match(src, /key=\{it\.id\}/)
    assert.match(src, /aria-label=\{tr\('menu\.label'\)\}/)
  }
  assert.match(TOUCH, /data-menu-item=\{it\.id\}/, 'index.css and the smoke find the Console item by its id')
})

test('the Menu\'s items keep their ids in every language, and their words follow the language', () => {
  // menuItems.ts imports TouchControls.tsx's types, which this project's Node checks cannot compile, so its list is
  // read as written: each item's id and the catalog line it shows, in the Menu's order.
  const list = between(MENU_ITEMS, 'export function menuItems(', '\n}\n')
  const items = [...list.matchAll(/\{ id: '([^']+)', label: tr\('(menu\.[A-Za-z]+)'/g)].map((m) => [m[1], m[2]])
  assert.deepEqual(items, [
    ['console', 'menu.console'], ['garage', 'menu.garage'], ['model-file', 'menu.modelFile'], ['clock-back', 'menu.clockBack'], ['clock-forward', 'menu.clockForward'],
    ['ghost', 'menu.ghost'], ['rain', 'menu.rain'], ['mic', 'menu.mic'], ['headset', 'menu.headset'], ['contrast', 'menu.contrast'],
    ['solid-glass', 'menu.solidGlass'], ['text-size', 'menu.textSize'], ['auto-fade', 'menu.autoFade'], ['language', 'menu.language'], ['hud', 'menu.hud'],
  ])
  assert.match(list, /\.\.\.\(host\.onLanguage \? \[\{ id: 'language', label: tr\('menu\.language', \{ name: languageName\(\) \}\), run: host\.onLanguage, keep: true, icon: 'language' as const \}\] : \[\]\),/, 'no step, no item; open while it steps')
  assert.match(MENU_ITEMS, /export function menuText\(it: Pick<MenuItem, 'label' \| 'on'>\): string \{\n\s+return it\.on === undefined \? it\.label : tr\('menu\.state', \{ item: it\.label, on: it\.on \? 'yes' : 'no' \}\)\n\}/)
  setLang(stateFor('en', 'default'))
  assert.equal(tr('menu.language', { name: languageName() }), 'Language · Auto (English)')
  setLang(stateFor('fr', 'kept'))
  assert.equal(tr('menu.state', { item: tr('menu.ghost'), on: 'no' }), 'Vue fantôme · Désactivé')
  assert.equal(tr('menu.language', { name: languageName() }), 'Langue · Français (aperçu)')
  setLang(stateFor('en', 'default'))
})
