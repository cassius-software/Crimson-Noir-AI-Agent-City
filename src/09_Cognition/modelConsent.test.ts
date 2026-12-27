// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It holds the web copy's one question before its first download by itself to what it
 * promises (modelConsent.ts): the line names the model, its size, where it comes from, where it is kept and that its
 * later updates come too until a Stop, in words that pass the 14A screen with no exclamation mark and no syntax; the
 * yes is kept with the words and the time, read back on the next visit, refused when it cannot be read, kept for the
 * visit where the storage refuses it, and taken back at the visitor's own Stop of any download of the model; the
 * question shows until its first answer, gives the same answer to a second open, and goes away unanswered when
 * dismissed. It also pins the line's view (ModelAskBar.tsx) and its place in App.tsx, Concierge.tsx, Hud.tsx and
 * PadMenu.tsx at the source level, as the other wiring tests do: Not now before Get it, no focus taken, the keyboard
 * handed back, one announcement, its foot published for Sloane's chip and card and the toasts, no key or pad of the
 * game's, the web copy alone asking, another tab's answer heard, and the pad's menu answering while it shows with its
 * highlight on its item.
 * What breaks if it is removed? The line could lose the size, the source or the word on updates the law check asks
 * for, a yes could be lost between visits (asking every time), read from a record that is not one, or outlive the
 * visitor's Stop, or the bar could take the game's controls or stand over Sloane's card, unnoticed.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { screen } from '../02_Define_The_Rules/conduct.ts'
import { CONSENT_KEY, GET_IT, NOT_NOW, askLine, createAsk, createConsent, withdrawOnStop, type ConsentStore } from './modelConsent.ts'
import { createSiteJob, type SiteGet } from './siteJob.ts'
import { SITE_MODEL } from './siteModel.ts'

const read = (rel: string): string => readFileSync(new URL(rel, import.meta.url), 'utf8')

/** The act card's screens (actWiring.test.ts): no mark of another's, nothing violent, no syntax. */
const BANNED = /agent city|\bgta\b|matrix|pathfinder|pf2e|paizo|alpine|\bkill|attack|weapon|target|shoot|\bguns?\b|violen|injur|maim|wound|blood|\bdie\b|\bdead|death|crash|smash/i
const SYNTAX = /[`~/\\$<>{}|]|\.ts\b|\.tsx\b|--|\bnpm\b|\bsudo\b/

function memoryStore(broken = false): ConsentStore & { map: Map<string, string> } {
  const map = new Map<string, string>()
  const fail = (): never => { throw new Error('storage refused') }
  return {
    map,
    getItem: (k) => (broken ? fail() : map.get(k) ?? null),
    setItem: (k, v) => { if (broken) fail(); map.set(k, v) },
    removeItem: (k) => { if (broken) fail(); map.delete(k) },
  }
}

test('the line says what, how big, from where, where kept, and that later updates come until a Stop, in plain words', () => {
  const line = askLine(SITE_MODEL.title, '553 MB')
  assert.equal(line, 'Get Sloane’s model? Qwen3.5 0.8B, 553 MB, from this site, kept in this browser. Its later updates come too, until you press Stop on her card.')
  for (const words of [line, GET_IT, NOT_NOW]) {
    assert.deepEqual(screen(words), { admissible: true }, words)
    assert.doesNotMatch(words, BANNED, words)
    assert.doesNotMatch(words, SYNTAX, words)
    assert.ok(!words.includes('!'), `no exclamation mark: ${words}`)
  }
  assert.equal(GET_IT, 'Get it')
  assert.equal(NOT_NOW, 'Not now')
})

test('the yes is kept with its words and time, read on the next visit, and taken back', () => {
  const store = memoryStore()
  const words = askLine('Model', '1 KB')
  const c = createConsent(store, words)
  assert.equal(c.given(), false, 'none at first')
  c.give(42)
  assert.equal(c.given(), true)
  assert.deepEqual(JSON.parse(store.map.get(CONSENT_KEY) ?? 'null'), { v: 1, at: 42, words })
  assert.equal(createConsent(store, words).given(), true, 'the next visit reads it')
  assert.equal(createConsent(store, 'other words').given(), true, 'a yes is not tied to the words of a later pin')
  c.withdraw()
  assert.equal(c.given(), false)
  assert.equal(store.map.has(CONSENT_KEY), false)
  assert.equal(createConsent(store, words).given(), false, 'and the next visit asks again')
})

test('a record that is not a yes is none', () => {
  for (const raw of ['', 'yes', 'null', '[]', '{}', '{"v":2,"at":1,"words":"x"}', '{"v":1,"words":"x"}', '{"v":1,"at":"1","words":"x"}', '{"v":1,"at":1}', '{"v":1,"at":1,"words":""}', '{"v":1,"at":null,"words":"x"}']) {
    const store = memoryStore()
    store.map.set(CONSENT_KEY, raw)
    assert.equal(createConsent(store, 'x').given(), false, raw)
  }
  const store = memoryStore()
  store.map.set(CONSENT_KEY, '{"v":1,"at":1,"words":"x"}')
  assert.equal(createConsent(store, 'x').given(), true)
})

test('where the storage refuses, the yes lasts for this visit; with none, there is none to read', () => {
  const broken = createConsent(memoryStore(true), 'x')
  assert.equal(broken.given(), false)
  broken.give(1)
  assert.equal(broken.given(), true, 'for this visit')
  broken.withdraw()
  assert.equal(broken.given(), false)
  const none = createConsent(null, 'x')
  assert.equal(none.given(), false)
  none.give(1)
  assert.equal(none.given(), true)
})

test('the question shows until its first answer, gives a second open the same answer, and can go away unanswered', async () => {
  const ask = createAsk('words')
  let told = 0
  const off = ask.subscribe(() => { told++ })
  assert.equal(ask.line(), null)
  const first = ask.open()
  assert.equal(ask.line(), 'words')
  assert.equal(told, 1)
  assert.equal(ask.open(), first, 'asked again while it shows, the same answer')
  ask.answer(false)
  ask.answer(true)
  assert.equal(await first, false, 'the first answer counts')
  assert.equal(ask.line(), null)
  assert.equal(told, 2)
  const second = ask.open()
  ask.dismiss()
  assert.equal(await second, null)
  ask.dismiss()
  ask.answer(true)
  assert.equal(told, 4, 'an answer or a dismiss with nothing open tells nobody')
  off()
  const third = ask.open()
  assert.equal(told, 4, 'unsubscribed')
  ask.answer(true)
  assert.equal(await third, true)
  // A listener that throws is its own fault: the others are still told.
  const b = createAsk('w')
  let heard = 0
  b.subscribe(() => { throw new Error('a bad listener') })
  b.subscribe(() => { heard++ })
  void b.open()
  assert.equal(heard, 1)
})

test('the visitor\'s Stop of any download of the model takes the yes back; a Stop the page made does not', async () => {
  const store = memoryStore()
  const consent = createConsent(store, askLine('Model', '1 KB'))
  // A download that waits until it is stopped, as a real one does while it comes.
  const get: SiteGet = (_how, _progress, signal) => new Promise<string>((_resolve, reject) => {
    signal.addEventListener('abort', () => reject(new DOMException('stopped', 'AbortError')), { once: true })
  })
  const job = createSiteJob(get)
  const off = withdrawOnStop(job, consent)
  for (const how of ['tap', 'auto'] as const) {
    consent.give(1)
    // The page's own Stops: the connection turned costly, the city ended, another model chosen.
    for (const by of ['network', 'page', 'choice'] as const) {
      const run = job.start(how)
      assert.ok(job.stop(by))
      await run
      assert.equal(consent.given(), true, `${how}, stopped by ${by}: the yes stays`)
    }
    const run = job.start(how)
    assert.ok(job.stop('person'))
    assert.equal((await run).phase, 'stopped')
    assert.equal(consent.given(), false, `${how}, the visitor's Stop: the yes goes`)
    assert.equal(store.map.has(CONSENT_KEY), false)
  }
  off()
  consent.give(2)
  const run = job.start('tap')
  job.stop('person')
  await run
  assert.equal(consent.given(), true, 'unsubscribed, it hears nothing')
})

test('the line\'s view: Not now before Get it, dead after the first press, no focus, key or pad taken, above the walk, under every card answered first', () => {
  const bar = read('../07_Execute_Actions/ModelAskBar.tsx')
  assert.ok(bar.indexOf('data-action="model-not-now"') < bar.indexOf('data-action="model-get"'), 'Not now first')
  // A press of the mouse or a tap takes no focus (Sloane's name question keeps the keyboard).
  assert.match(bar, /disabled=\{answered\} onMouseDown=\{keepFocus\} onClick=\{\(\) => answer\(false\)\}/)
  assert.match(bar, /disabled=\{answered\} onMouseDown=\{keepFocus\} onClick=\{\(\) => answer\(true\)\}/)
  assert.match(bar, /const keepFocus = \(e: MouseEvent\): void => \{ e\.preventDefault\(\) \}/)
  assert.doesNotMatch(bar, /usePadNav|autoFocus|addEventListener\('(?:key|pointer|mouse|touch|focus|gamepad)|onKeyDown|exitPointerLock/, 'no focus, key or pad of the game\'s')
  // Its one focus call hands the keyboard back, and only where the keyboard is on the line when it is answered: to
  // where it was before it came to the line from outside (a move between the two buttons is not that).
  assert.equal(bar.split('.focus(').length, 2, 'one focus call')
  assert.match(bar, /if \(section\.current\?\.contains\(document\.activeElement\)\) \{\n\s+const to = before\.current\n\s+if \(to\?\.isConnected\) to\.focus\(\{ preventScroll: true \}\)/)
  assert.match(bar, /if \(from instanceof HTMLElement && !e\.currentTarget\.contains\(from\)\) before\.current = from/)
  assert.match(bar, /ref=\{section\}\n\s+role="region"\n\s+aria-labelledby=\{label\}\n\s+onFocus=\{cameFrom\}/)
  // Hidden, not gone, while it may not show; its words reach the live region once, when it first shows.
  assert.match(bar, /className=\{`ui-zoom pointer-events-none absolute inset-x-0 top-0 z-\[1055\] \$\{shown \? 'flex' : 'hidden'\} items-start justify-center/)
  assert.match(bar, /if \(!shown \|\| told\) return\n\s+const frame = requestAnimationFrame\(\(\) => setTold\(true\)\)\n\s+return \(\) => cancelAnimationFrame\(frame\)\n\s+\}, \[shown, told\]\)/)
  assert.match(bar, /<p className="sr-only" aria-live="polite" data-ask-told>\{told \? line : ''\}<\/p>/)
  assert.match(bar, /aria-hidden="true">\{line\}<\/p>/, 'the words on screen are not read twice')
  // Its foot, published while it shows and taken away after.
  assert.match(bar, /if \(!shown \|\| !el\) return/)
  assert.match(bar, /const foot = `\$\{Math\.round\(el\.getBoundingClientRect\(\)\.bottom\)\}px`\n\s+if \(root\.getPropertyValue\(ASK_BOTTOM\) !== foot\) root\.setProperty\(ASK_BOTTOM, foot\)/)
  assert.match(bar, /root\.removeProperty\(ASK_BOTTOM\)/)
  assert.match(bar, /export const ASK_BOTTOM = '--ask-bottom'/)
  // Its layer: above the first walk's card, under the touch Menu's sheet, and so under every card answered first.
  const layer = (src: string, re: RegExp): number => Number(re.exec(src)?.[1] ?? NaN)
  const ask = layer(bar, /pointer-events-none absolute inset-x-0 top-0 z-\[(\d+)\]/)
  const walk = layer(read('../07_Execute_Actions/onboarding/FirstWalk.tsx'), /ui-zoom pointer-events-none absolute inset-0 z-\[(\d+)\]/)
  const menu = layer(read('../04_Connect_Hardware/TouchControls.tsx'), /ui-zoom pointer-events-none absolute inset-0 z-\[(\d+)\] select-none/)
  const card = layer(read('../07_Execute_Actions/PadMenu.tsx'), /ui-zoom pointer-events-none absolute inset-0 z-\[(\d+)\]/)
  assert.ok(walk < ask && ask < menu && menu < card, `walk ${walk} < line ${ask} < touch Menu ${menu} < cards ${card}`)
})

test('what stands at the top makes way: the HUD held upright, Sloane\'s chip and every card of hers, the conversation\'s panel, the walk\'s card and the wide toasts stand under the line, sideways it keeps off the minimap, and a press on it is not a step away from her card', () => {
  // The line's foot, the upright frame's top and the place under its minimap are written once, in the stylesheet, and
  // every place reads them. The frame moves under the line only where the screen above the touch buttons (latched at
  // its highest, less the on-screen keys) holds the line, the HUD's 7.5 rem and 12 rem of her card; else it stays at
  // the top (a large text size on a small phone).
  const css = read('../index.css')
  assert.ok(css.includes('  --ask-floor: calc(calc(var(--ask-bottom, 0px) / var(--ui-zoom, 1)) + 0.5rem);\n'), '--ask-floor')
  assert.ok(css.includes('  --frame-top: max(max(0.75rem, env(safe-area-inset-top)), calc(var(--ask-floor) - clamp(0px, calc((var(--ask-floor) + 19.5rem - calc(calc(calc(100dvh - var(--keys-height, 0px)) / var(--ui-zoom, 1)) - calc(var(--touch-top-peak, var(--touch-top, 0px)) / var(--ui-zoom, 1)))) * 10000), 100vh)));\n'), '--frame-top')
  assert.ok(css.includes('  --under-map: max(calc(var(--frame-top) + 7.5rem), var(--ask-floor));\n'), '--under-map')
  const hud = read('../07_Execute_Actions/Hud.tsx')
  const concierge = read('../07_Execute_Actions/Concierge.tsx')
  const talk = read('../07_Execute_Actions/TalkLayer.tsx')
  const walk = read('../07_Execute_Actions/onboarding/FirstWalk.tsx')
  for (const [name, src] of [['Hud', hud], ['Concierge', concierge], ['TalkLayer', talk], ['FirstWalk', walk]] as const) {
    assert.ok(!src.includes('var(--ask-bottom'), `${name} reads the line's foot from the stylesheet alone`)
  }
  // Held upright the HUD's frame starts there, so its header, the walk's strip, the minimap and the microphone's
  // badge stay in reach; its panels' foot is published again when it moves (its own height changes then).
  assert.ok(hud.includes(`'absolute top-[var(--frame-top)] right-[max(0.75rem,env(safe-area-inset-right))] ' +`), 'FRAME_UPRIGHT')
  assert.match(hud, /\{visible && compact && \(\n\s+<div className=\{upright \? FRAME_UPRIGHT : FRAME_COMPACT\} data-hud-frame>/)
  // A frame later, so what reads that foot (her chip, the conversation's probes) resizes in an observer pass of its
  // own, never in the frame's (the browser reports that as a loop).
  assert.match(hud, /const frame = el\.closest\('\[data-hud-frame\]'\)\n\s+let later = 0\n\s+const moved = typeof ResizeObserver === 'function' && frame \? new ResizeObserver\(\(\) => \{\n\s+cancelAnimationFrame\(later\)\n\s+later = requestAnimationFrame\(publish\)\n\s+\}\) : null\n\s+if \(frame\) moved\?\.observe\(frame\)\n/)
  assert.match(hud, /moved\?\.disconnect\(\)\n\s+cancelAnimationFrame\(later\)\n/)
  assert.ok(hud.includes('<div className="absolute top-[max(0px,calc(var(--ask-floor)_-_max(1.25rem,env(safe-area-inset-top))))] left-1/2 flex w-96 -translate-x-1/2 flex-col gap-2">{toasts}</div>'), 'the wide toasts')
  // The buttons' top the step reads is latched, on foot and at the wheel apart, and on foot it counts the room Enter
  // car takes before it shows (stacked over the Menu under 376 px across), so Enter car never moves the frame. It is
  // measured in a layout effect, so the last mode's observer never latches the new mode's buttons.
  const touch = read('../04_Connect_Hardware/TouchControls.tsx')
  assert.match(touch, /const mode = driving \? 'wheel' : 'foot'\n\s+const row = root\.querySelector<HTMLElement>\('\[data-touch-enter-row\]'\)\n\s+const rem = parseFloat\(getComputedStyle\(document\.documentElement\)\.fontSize\) \|\| 16\n\s+const rowStyle = row && getComputedStyle\(row\)\n\s+const unseen = mode === 'foot' && !nearVehicle && row !== null && rowStyle\n\s+\? row\.childElementCount === 0 \? ENTER_REM \* rem : rowStyle\.flexDirection === 'column-reverse' \? ENTER_REM \* rem \+ \(parseFloat\(rowStyle\.rowGap\) \|\| 0\) : 0\n\s+: 0\n\s+const peak = nextFootPeak\(touchPeaks\.get\(mode\) \?\? null, `\$\{window\.innerWidth\}x\$\{window\.innerHeight\}`, Math\.round\(top \+ unseen\)\)\n\s+touchPeaks\.set\(mode, peak\)\n\s+page\.setProperty\('--touch-top-peak', `\$\{peak\.peak\}px`\)/)
  // In rem of the page's text size (a phone's text scaling draws h-12 at 60 px at 1.25), never fixed pixels.
  assert.match(touch, /const ENTER_REM = 3\n/)
  assert.doesNotMatch(touch, /ENTER_PX|ENTER_GAP_PX/)
  assert.match(touch, /<div className="flex items-end gap-3 portrait:max-\[376px\]:flex-col-reverse" data-touch-enter-row>\n\s+\{menuButton\}\n\s+\{nearVehicle && <TapButton label="Enter car"/)
  assert.match(touch, /'h-12 min-w-\[88px\] px-5 /, 'Enter car is 3 rem tall (h-12), as ENTER_REM says')
  assert.match(touch, /useLayoutEffect\(\(\) => \{\n\s+const el = cluster\.current, root = layer\.current\n\s+if \(!el \|\| !root\) return\n\s+const page = document\.documentElement\.style\n\s+const publish = \(\) => \{\n\s+if \(!el\.isConnected\) return\n/)
  assert.match(touch, /page\.removeProperty\('--touch-top-peak'\)/)
  // Her cards upright hang from under the moved minimap; sideways and on a wide screen they grow up to the line's
  // foot.
  assert.equal(concierge.split('top-[var(--under-map)]').length, 3, 'CARD_AT.tall and tallTouch')
  assert.equal(concierge.split('_-_var(--under-map)_-_').length, 3, 'their heights')
  assert.equal(concierge.split('_-_max(max(0.75rem,env(safe-area-inset-top)),var(--ask-floor)))]').length, 4, 'CARD_AT.short, shortDriving, shortRaised')
  assert.equal(concierge.split('_-_max(max(1.25rem,env(safe-area-inset-top)),var(--ask-floor))_-_').length, 3, 'WIDE_CARD_AT, both heights')
  // Her chip: upright on foot and at the wheel from the moved frame; in a low window without the touch buttons (the
  // frame does not move there) under the minimap and the line; sideways and during the walk under the line, but
  // always ending above the touch buttons.
  const HUD_FOOT = 'calc(calc(var(--hud-bottom, 0px) / var(--ui-zoom, 1)) + 0.5rem)'
  const CAP_SP = 'calc(calc(100dvh / var(--ui-zoom, 1)) - calc(var(--touch-top, 0px) / var(--ui-zoom, 1)) - 2.5rem)'
  assert.ok(concierge.includes(`foot: 'min(max(var(--under-map), ${HUD_FOOT}), ${CAP_SP})',`), 'foot')
  assert.ok(concierge.includes(`driving: 'min(max(calc(var(--frame-top) + 11.75rem), ${HUD_FOOT}, var(--ask-floor)), ${CAP_SP})',`), 'driving')
  assert.ok(concierge.includes(`low: 'min(max(calc(max(0.75rem, env(safe-area-inset-top)) + 7.5rem), ${HUD_FOOT}, var(--ask-floor)), ${CAP_SP})',`), 'low')
  assert.match(concierge, /const chipTop = layout === 'wide' \|\| sideways \? null : CHIP_TOP\[layout === 'short' \? 'low' : driving \? 'driving' : 'foot'\]/)
  assert.ok(concierge.includes('[--chip-top:min(max(calc(max(0.75rem,env(safe-area-inset-top))_+_7.5rem),var(--ask-floor)),'), 'shortTouch')
  assert.ok(concierge.includes(`walk: 'max(max(max(0.75rem, env(safe-area-inset-top)), min(var(--ask-floor), ${CAP_SP})), calc(min(max(calc(max(0.75rem, env(safe-area-inset-top)) + 7.5rem), var(--ask-floor)), ${CAP_SP})`), 'walk')
  // The conversation's panel: upright under the moved minimap or her chip, and no place of it reaches above the
  // line's foot (the whole height, sideways, raised in a low window, the wide column's card).
  const block = (name: string) => new RegExp(`const ${name} = \\{([\\s\\S]*?)\\n\\} as const`).exec(talk)?.[1] ?? ''
  const panels = block('PANEL_AT').split('\n').filter((l) => /^ {2}(tall|short)/.test(l))
  const probes = block('PROBE_AT').split('\n').filter((l) => /^ {2}\w+:/.test(l))
  assert.equal(panels.length, 9)
  assert.equal(probes.length, 5)
  for (const l of [...panels, ...probes]) {
    assert.ok(!l.includes('calc(max(0.75rem,env(safe-area-inset-top))_+_7.5rem)'), `${l.slice(0, 16)}: no top under an unmoved minimap`)
    assert.equal(l.split('max(0.75rem,env(safe-area-inset-top))').length, l.split('max(max(0.75rem,env(safe-area-inset-top)),var(--ask-floor))').length, `${l.slice(0, 16)}: the top inset is never above the line's foot`)
  }
  assert.equal(talk.split('top-[max(var(--under-map),calc(var(--chip-bottom,0px)_+_0.5rem))]').length, 3, 'tall and tallTouch')
  assert.equal(talk.split("Map: 'top-[var(--under-map)] ").length, 3, 'tallMap and tallTouchMap')
  assert.equal(talk.split("Tucked: 'top-[max(max(0.75rem,env(safe-area-inset-top)),var(--ask-floor))] ").length, 3, 'tallTucked and tallTouchTucked')
  const wideCard = /const WIDE_CARD = '([^']*)'/.exec(talk)?.[1] ?? ''
  assert.equal(wideCard.split('_-_max(max(1.25rem,env(safe-area-inset-top)),var(--ask-floor))_-_').length, 3, 'the wide card, both heights')
  // The first walk's card held upright: its top never under the line.
  assert.equal(walk.split('max(max(0.75rem,env(safe-area-inset-top)),var(--ask-floor),calc(calc(var(--chip-bottom,0px)_+_0.5rem)_-_clamp(').length, 3, 'AT.touch and touchMore')
  // Sideways the line keeps left of the minimap's column (where the microphone's badge takes taps).
  const bar = read('../07_Execute_Actions/ModelAskBar.tsx')
  assert.ok(bar.includes(`[@media(max-height:499px)]:pr-[calc(max(0.75rem,env(safe-area-inset-right))_+_7.5rem)]`))
  assert.match(bar, /\$\{SAFE_SIDES\}/)
  // Its foot is measured again when the window or the text size changes, and the buttons wrap at a large text size.
  assert.match(bar, /if \(now === zoom\) return/)
  assert.match(bar, /zoomed\?\.observe\(document\.documentElement, \{ attributes: true, attributeFilter: \['style'\] \}\)/)
  assert.match(bar, /window\.addEventListener\('resize', publish\)/)
  assert.match(bar, /window\.removeEventListener\('resize', publish\)/)
  assert.match(bar, /<div className="ml-auto flex min-w-0 flex-wrap justify-end gap-2">/)
  // A press, or Space on one of its buttons, is an answer, not a step away from her card.
  assert.match(concierge, /\|\| insideKeys\(e\.target\) \|\| insideAsk\(e\.target\)\) return/)
  assert.match(concierge, /\(cardRef\.current\?\.contains\(e\.target\) \|\| insideAsk\(e\.target\)\)/)
  assert.match(concierge, /el\.closest\(ASK_ROOT\) !== null/)
})

test('the pad\'s menu keeps its highlight on its item when the two answers come or go above it', () => {
  const menu = read('../07_Execute_Actions/PadMenu.tsx')
  assert.match(menu, /const found = at\.id === null \? -1 : items\.findIndex\(\(it\) => it\.id === at\.id\)\n\s+return found >= 0 \? found : Math\.min\(at\.i, items\.length - 1\)/)
  assert.match(menu, /const here = placeOf\(at, items\)/)
  assert.match(menu, /setAt\(\(a\) => \{\n\s+const i = \(placeOf\(a, items\) \+ by \+ n\) % n\n\s+return \{ id: items\[i\]\?\.id \?\? null, i \}/)
  assert.match(menu, /case 'up': case 'left': step\(-1\);/)
  assert.match(menu, /case 'down': case 'right': step\(1\);/)
  assert.match(menu, /useEffect\(\(\) => \{ buttons\.current\[here\]\?\.focus\(\{ preventScroll: true \}\) \}, \[here, hereId\]\)/)
  assert.doesNotMatch(menu, /setAt\(\(a\) => \(|setAt\(i\)|Math\.min\(at, n - 1\)/, 'no move by place alone')
})

test('App.tsx: the web copy alone asks, the line shows where Sloane\'s chip could, and the pad\'s menu answers it', () => {
  const app = read('../App.tsx')
  assert.match(app, /const consent = source\.from === 'site' \? createConsent\(autoStore\(\), askWords\) : null\n\s+const unStop = consent \? withdrawOnStop\(siteJob, consent\) : noop/, 'any Stop of the visitor\'s takes the yes back')
  assert.match(app, /consent,\n\s+ask: \(moot: AbortSignal\) => \{\n\s+moot\.addEventListener\('abort', \(\) => siteAsk\.dismiss\(\), \{ once: true \}\)\n\s+return siteAsk\.open\(\)/, 'taken away once the start finds it moot')
  // Only the line's Get it gives the yes: a tap on Sloane's card is a yes to that download alone.
  assert.doesNotMatch(app, /\.give\(/)
  assert.doesNotMatch(read('../07_Execute_Actions/Concierge.tsx'), /\.give\(/)
  const start = read('./siteAuto.ts')
  assert.equal(start.split('.give(').length, 2, 'one yes given in the start')
  assert.match(start, /if \(yes === true\) \{\n\s+h\.consent\.give\(h\.now\(\)\)/)
  assert.match(app, /const unAsk = siteAsk\.subscribe\(\(\) => \{\n\s+setModelAsk\(siteAsk\.line\(\)\)\n\s+brainHeard\(\)\n\s+\}\)/, 'the brain readout is told when it shows or goes')
  assert.match(app, /const unAskJob = siteJob\.subscribe\(\(\) => \{ if \(siteJob\.state\(\)\?\.phase === 'running'\) siteAsk\.dismiss\(\) \}\)/, 'a download from the card takes the line away')
  assert.match(app, /siteEnd\.signal\.addEventListener\('abort', \(\) => siteAsk\.dismiss\(\), \{ once: true \}\)/, 'and the city\'s end')
  assert.match(app, /if \(ev\.key === CONSENT_KEY && consent\?\.given\(\)\) siteAsk\.answer\(true\)\n\s+else if \(ev\.key === AUTO_KEY \|\| ev\.key === null\) siteAsk\.dismiss\(\)\n\s+\}\n\s+window\.addEventListener\('storage', onAskStorage\)/, 'another tab\'s answer')
  assert.match(app, /unAsk\(\)\n\s+unAskJob\(\)\n\s+unStop\(\)\n\s+window\.removeEventListener\('storage', onAskStorage\)/, 'all let go with the city')
  assert.match(app, /const askShown = sloaneShown && !garageOpen && !blocked/)
  assert.match(app, /\{modelAsk !== null && <ModelAskBar key=\{modelAsk\} line=\{modelAsk\} shown=\{askShown\} onAnswer=\{answerModelAsk\} \/>\}\n\s+\{\/\* The pad's own menu[^}]+\*\/\}\n\s+<PadMenu /, 'mounted just before the pad\'s menu')
  assert.match(app, /\.\.\.\(modelAsk !== null && askShown \? \[\n\s+\{ id: 'model-not-now', label: `\$\{ASK_LABEL\}: \$\{NOT_NOW\}`, run: \(\) => answerModelAsk\(false\) \},\n\s+\{ id: 'model-get', label: `\$\{ASK_LABEL\}: \$\{GET_IT\}`, run: \(\) => answerModelAsk\(true\) \},/)
  assert.match(app, /asking: modelAskRef\.current\?\.line\(\) != null,/, 'the brain readout hears it')
})
