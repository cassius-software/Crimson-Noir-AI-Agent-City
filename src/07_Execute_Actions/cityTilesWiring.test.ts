// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? "The city now" (the town preview's tiles: onboarding/cityNow.ts, CityTiles.tsx) is wired
 * into three shared files, and what it promises lives in that wiring: with no `?town=1` there is no button and the
 * tiles can never be up; the button is the only way in; the figures are read once, at the tap; no model is asked;
 * the tiles clear on the click that ends a tap, never on the press; they clear and stay cleared when Sloane's layer is
 * hidden; and the layer watches nothing with an observer. These are pins on the source, read as text, so they run
 * without a browser; what a browser must show is the smoke test's `town` scenario (tools/browser/smoke.mjs).
 * What breaks if it is removed? An edit to Sloane's card or the page could show the button to every visitor, or let
 * a tap on a tile press what is under it, with every other test green.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8')
/** A source's code: block comments and whole-line comments taken out, so a word in a comment is not taken for code. */
const code = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
const count = (text: string, part: string) => text.split(part).length - 1

const APP = code(read('../App.tsx'))
const CONCIERGE = code(read('./Concierge.tsx'))
const TILES = code(read('./CityTiles.tsx'))
/** Sloane's mount in the page: from `<Concierge` to the first `/>`. */
const MOUNT = (() => {
  const from = APP.indexOf('<Concierge\n')
  assert.ok(from > 0, 'App.tsx mounts Sloane')
  return APP.slice(from, APP.indexOf('/>', from))
})()

test('the switch reaches Sloane as one prop: the page reads ?town=1 once and hands the HUD\'s kept snapshot only while it is on', () => {
  assert.equal(count(APP, 'townPreview('), 1, 'the address is read in one place')
  assert.match(APP, /\nconst town = townPreview\(new URLSearchParams\(window\.location\.search\)\)\n/, 'one constant of the page, outside any component, so no effect depends on it')
  assert.match(MOUNT, /\n\s+onOpen=\{setSloaneOpen\}\n\s+city=\{town && act === null && !garageOpen \? hud : null\}\n\s*$/, 'the last prop: off, an action card up or the garage open hands null')
  assert.equal(count(MOUNT, 'city='), 1)
  assert.doesNotMatch(MOUNT, /travelled=/, 'distance travelled is not passed to Sloane\'s card')
  assert.doesNotMatch(MOUNT, /engine\.snapshot\(|\.snapshot\(/, 'the snapshot is the one the page already keeps')
})

test('with no city handed down nothing is drawn or reachable: the default is null, and the button and the tiles both ask for it', () => {
  assert.match(CONCIERGE, /, onOpen, city = null \}: ConciergeProps\) \{\n/)
  assert.match(CONCIERGE, /\n {2}city\?: CitySource \| null\n/)
  assert.match(CONCIERGE, /\{city && phase === 'goal' && !driving && \(\n\s+<div className="mt-2">\n\s+<button type="button" onClick=\{showCity\} className=\{chip\} data-city-now>\{CITY_WORDS\.button\}<\/button>\n/, 'offered on the fresh goal prompt only, never at the wheel')
  assert.equal(count(CONCIERGE, 'data-city-now'), 1, 'one button')
  assert.equal(count(CONCIERGE, 'showCity'), 2, 'declared once, used once: the button is the only way in')
  assert.equal(count(CONCIERGE, "open('show')"), 1, 'and the only place the tiles open')
  assert.doesNotMatch(CONCIERGE, /The city now/, 'the words come from the one table, and the button is no entry in her goals')
  assert.match(CONCIERGE, /\n {2}const showCity = \(\) => \{\n {4}if \(!city\) return\n {4}inputRef\.current\?\.blur\(\)\n {4}const show = cityShow\(cityFigures\(city\)\)\n {4}setShown\(show\)\n {4}open\('show'\)\n {4}onSay\?\.\(show\.line\)\n {2}\}\n/, 'the field lets go (a phone\'s keyboard drops), the figures are read once, the line is said through her voice')
  assert.equal(count(CONCIERGE, 'cityFigures('), 1, 'read once, at the tap')
  assert.doesNotMatch(CONCIERGE, /heardGoal\([^)]*show|'show'\s*\?\s*heard/, 'no heard or typed phrase opens them')
})

test('the tiles stand in place of the card, clear when her layer is hidden or the host stops offering them, and stay cleared', () => {
  assert.match(CONCIERGE, /\n {2}if \(view === 'show' && \(!visible \|\| !city \|\| !shown\)\) settle\(\)\n/)
  const hidden = CONCIERGE.indexOf('\n  if (!visible) return null\n')
  const tiles = CONCIERGE.indexOf("\n  if (view === 'show' && shown) return <CityTiles show={shown} place={layout === 'wide' && beside && roomy ? 'beside' : layout} touch={overlay} mark={<SloaneMark size={28} speaking />} boxRef={cardRef} onClear={settle} />\n")
  const chip = CONCIERGE.indexOf("\n  if (view === 'chip') {\n")
  assert.ok(hidden > 0 && tiles === hidden + '\n  if (!visible) return null'.length && tiles < chip, 'after every hook, straight after the hidden layer\'s return and before the chip: one Sloane on screen')
  assert.equal(count(CONCIERGE, '<CityTiles '), 1)
  // The card's own rules cover the new view: any view but the chip listens for Esc and the walking keys (for the
  // tiles even where another listener took the key's default), getting into a car settles it, and a nudge waits its
  // turn. A press outside is the tiles' own to judge (their first moment), so the card's listener leaves it.
  assert.match(CONCIERGE, /\n {2}const listening = visible && view !== 'chip'\n/)
  assert.match(CONCIERGE, /if \(\(e\.defaultPrevented && view !== 'show'\) \|\| e\.isComposing \|\| isEditable\(e\.target\)\) return\n/)
  assert.match(CONCIERGE, /const onWindowPointer = useEffectEvent\(\(e: PointerEvent\) => \{\n\s+if \(view === 'show'\) return\n\s+if \(e\.pointerType === 'mouse' \|\| cardRef\.current\?\.contains\(e\.target as Node\) \|\| insideKeys\(e\.target\)\) return\n\s+settle\(\)\n/)
  assert.match(CONCIERGE, /if \(view === 'chip' \|\| view === 'greet' \|\| view === 'help' \|\| view === 'nudge'\) open\('nudge'\)/, 'a nudge does not open over the tiles')
  assert.match(CONCIERGE, /if \(!visible \|\| \(view !== 'greet' && view !== 'nudge' && !padAsk\)\) return\n/, 'her own settle timer leaves the tiles to theirs')
  assert.equal(count(CONCIERGE, '.answer('), 2, 'no new call of a model')
})

test('the layer: one zoomed root that takes no pointer, a box that does, and nothing that goes on a press', () => {
  assert.equal(count(TILES, 'className="ui-zoom pointer-events-none absolute inset-0 z-30 '), 1)
  assert.match(TILES, /<section\n\s+ref=\{boxRef\}\n\s+aria-label=\{CITY_WORDS\.button\}\n\s+aria-describedby=\{lineId\}\n\s+aria-hidden=\{gone \|\| undefined\}\n\s+tabIndex=\{-1\}\n\s+data-city-tiles=\{place\}\n/)
  assert.match(TILES, /className=\{`@container pointer-events-auto absolute flex touch-none flex-col outline-none select-none \$\{BOX_AT\[place\]\} \$\{gone \? 'opacity-0' : ''\}`\}\n\s+onClick=\{click\}\n\s+onPointerDown=\{down\}\n\s+onPointerUp=\{up\}\n\s+onPointerCancel=\{up\}\n\s+onLostPointerCapture=\{lost\}\n/)
  assert.doesNotMatch(TILES, /onTouchStart|onTouchEnd|onMouseDown/)
  const down = TILES.slice(TILES.indexOf('  const down = '), TILES.indexOf('  const up = '))
  assert.ok(down.length > 0 && !/leave\(|clearRef|setGone/.test(down), 'nothing goes on the press: the box is still there when the finger lifts')
  assert.match(TILES, /if \(!\(e\.target instanceof Node\) \|\| boxRef\.current\?\.contains\(e\.target\) \|\| early\(e\)\) return\n\s+clearRef\.current\(\)\n/, 'a press outside, by a finger or a mouse, clears at once: all but one in the first moment')
  assert.doesNotMatch(TILES, /data-concierge|data-fade/, 'not Sloane\'s card to anything that looks for it, and not a piece of the quiet screen')
})

test('however the tiles go, their box outlasts them: a touch already on its way finds the box, never the control under it', () => {
  // By themselves, on a lift and on a click with no lift: out of sight at once (leave), the box kept for its moment.
  // Nothing on the box takes the box: only the wait's end does.
  assert.match(TILES, /if \(stepAt\(ms\)\.done\) \{ leave\(performance\.now\(\) \+ CITY_SHOW\.catchMs\); return \}/, 'their time being up does not take the box')
  assert.match(TILES, /\n {2}const up = \(e: ReactPointerEvent<HTMLElement>\) => \{\n {4}const kept = held\.current\.delete\(e\.pointerId\)\n {4}if \(goneRef\.current\) \{ if \(kept\) until\.current = afterLift\(performance\.now\(\), lateBy\(performance\.now\(\), e\.nativeEvent\.timeStamp\), until\.current\) \}\n {4}else if \(!early\(e\.nativeEvent\)\) leave\(moment\(e\.nativeEvent\)\)\n {2}\}\n/,
    'the lift: the tiles go and the box waits; the lift of a finger the unseen box kept moves its moment on, any other lift moves nothing')
  assert.match(TILES, /\n {4}if \(!goneRef\.current && !early\(e\.nativeEvent\)\) leave\(moment\(e\.nativeEvent\)\)\n/, 'the click: a lift with no finger; once they are out of sight it changes nothing')
  assert.match(TILES, /const moment = \(e: Event\): number => \{ const now = performance\.now\(\); return liftMoment\(now, lateBy\(now, e\.timeStamp\)\) \}\n/, 'after a lift the moment is releaseMs and as much again as the page was late with it')
  assert.match(TILES, /\n {4}if \(goneRef\.current && !keptPress\(e\.nativeEvent\.timeStamp, until\.current\)\) return\n {4}held\.current\.add\(e\.pointerId\)\n/, 'a press that begins after the box\'s moment is not kept: a new push is never held up by it')
  assert.match(TILES, /\n {2}const lost = \(e: ReactPointerEvent<HTMLElement>\) => \{ held\.current\.delete\(e\.pointerId\) \}\n/, 'a finger taken away with no lift is no longer down')
  const leave = TILES.slice(TILES.indexOf('  const leave = useCallback('), TILES.indexOf('  const [elapsed, setElapsed]'))
  assert.match(leave, /if \(goneRef\.current\) return\n/, 'once')
  assert.match(leave, /const went = performance\.now\(\)\n\s+until\.current = end\n/)
  assert.match(leave, /if \(boxStays\(now, went, until\.current, held\.current\.size\)\) \{\n\s+tail\.current = window\.setTimeout\(wait, held\.current\.size > 0 \? 100 : Math\.max\(1, Math\.ceil\(until\.current - now\)\)\)\n\s+return\n\s+\}\n\s+clearRef\.current\(\)\n/, 'the rules are cityNow.ts\'s; the layer only looks again')
  assert.match(leave, /tail\.current = window\.setTimeout\(wait, Math\.max\(1, Math\.ceil\(end - went\)\)\)\n/)
  assert.equal(count(TILES, 'clearRef.current()'), 2, 'the box goes in two places only: the wait\'s end, and a press outside it')
  assert.match(TILES, /useEffect\(\(\) => \(\) => window\.clearTimeout\(tail\.current\), \[\]\)/, 'and the wait dies with the layer')
  // The first moment: by the event's own time against the moment the tiles stood.
  assert.match(TILES, /const early = \(e: Event\): boolean => e\.timeStamp < openedAt\.current \+ CITY_SHOW\.openMs\n/)
  assert.match(TILES, /openedAt\.current = performance\.now\(\)\n\s+boxRef\.current\?\.focus\(\{ preventScroll: true \}\)\n/, 'and a reader lands on the box, which her line describes')
  assert.match(TILES, /<p id=\{lineId\} /)
  assert.match(TILES, /if \(document\.activeElement === boxRef\.current\) boxRef\.current\?\.blur\(\)\n/, 'never hidden from a reader while it holds the reader\'s place')
})

test('the layer keeps its promises to a slow phone: the real clock, no observer, no model, the box measured on open, on resize and on a new place', () => {
  assert.match(TILES, /const from = performance\.now\(\)\n/)
  assert.match(TILES, /const ms = performance\.now\(\) - from\n\s+if \(stepAt\(ms\)\.done\) \{ leave\(performance\.now\(\) \+ CITY_SHOW\.catchMs\); return \}\n\s+setElapsed\(ms\)\n\s+id = window\.setTimeout\(tick, untilNextStep\(ms\)\)\n/)
  assert.match(TILES, /\n {2}if \(place !== placed\) \{\n {4}setPlaced\(place\)\n {4}setFit\(null\)\n {2}\}\n/, 'a turned phone: the new place comes after its resize was handled, and is measured for itself')
  assert.match(TILES, /\n {2}beside: 'top-1\/2 right-\[calc\(max\(1\.25rem,env\(safe-area-inset-right\)\)_\+_20\.75rem\)\] left-\[15\.25rem\] mx-auto /, 'beside the first walk\'s card: the two sides of WIDE_BESIDE')
  assert.match(CONCIERGE, /left-\[15\.25rem\] right-\[calc\(max\(1\.25rem,env\(safe-area-inset-right\)\)_\+_20\.75rem\)\] mx-auto /, 'which are these')
  assert.doesNotMatch(TILES, /Date\.now|requestAnimationFrame|setInterval/)
  assert.doesNotMatch(TILES, /ResizeObserver|MutationObserver|IntersectionObserver/, 'no observer in this layer')
  assert.match(TILES, /window\.addEventListener\('resize', again\)/)
  assert.doesNotMatch(TILES, /\.answer\(|\bfetch\(|import\(/)
  assert.doesNotMatch(TILES, /\btransition|\banimate-|\bduration-/, 'nothing moves: a tile comes forward in one frame')
  assert.doesNotMatch(TILES, /\btext-left\b|\btext-right\b|\bm[lr]-|\bborder-[lr]-/, 'words and gaps by start and end, never by left and right')
  assert.match(TILES, /\{touch \? CITY_WORDS\.clearTouch : CITY_WORDS\.clearKeys\}/)
  assert.doesNotMatch(TILES, />\s*[A-Z][a-z]+ [a-z]+[^<{]*</, 'no words of its own in the markup: every one is in CITY_WORDS')
})

test('the manual names the switch, and says the tiles are a preview', () => {
  const manual = read('../../MANUAL.md')
  assert.match(manual, /^\| `\?town=1` \| /m)
  assert.match(manual, /\*\*The city now \(a preview, off unless the link says `\?town=1`\)\.\*\*/)
})
