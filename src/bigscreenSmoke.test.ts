// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? The browser smoke's `bigscreen` scenario (tools/browser/smoke.mjs) resizes one page
 * through screens larger than 1920 by 1080 and checks that the interface keeps its share of each. The fit it expects
 * at each size is written in the scenario beside the size; this holds every one of those figures to the rule itself
 * (07_Execute_Actions/screenFit.ts), the scenario to the kinds of screen its checks name (1440p, an ultrawide, 4K, 5K,
 * a screen stood on end, a laptop), and its comparisons to what makes them mean something: the same view read twice,
 * a least number of boxes, each named part asked for by its name, and both pages' health. It reads the smoke as text:
 * the smoke needs a browser, this does not. The two comparisons themselves (fitDiffers, fitWidths) are built from
 * that text and run on readings made up here, CI's first failure among them; the page expression that reads a view
 * (FIT_BOXES) is run on a page made up here, a card cut down from the first walk's with the two lines of main's
 * failed run on it.
 * What breaks if it is removed? The rule could change (another base, another rounding) with the scenario's own
 * figures left behind, and the first to say so would be a browser job forty minutes later; or a comparison could be
 * loosened to pass on an empty page.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { SCREEN_FIT, screenFactor, uiZoom } from './07_Execute_Actions/screenFit.ts'

const SMOKE = readFileSync(new URL('../tools/browser/smoke.mjs', import.meta.url), 'utf8')

/** The scenario's body: from its header to the next method of SCENARIOS. */
const BODY = (() => {
  const from = SMOKE.indexOf('\n  async bigscreen(chrome, origin) {\n')
  assert.ok(from >= 0, 'smoke.mjs has the bigscreen scenario')
  const to = SMOKE.indexOf('\n  },\n', from)
  assert.ok(to > from, 'the bigscreen scenario ends')
  return SMOKE.slice(from, to)
})()

/** A function of the smoke by its name, as its source: the smoke starts a browser when it is loaded, so it is not imported. */
const source = (name: string) => {
  const m = new RegExp(`^function ${name}\\([^)]*\\) \\{\\n(?:.*\\n)*?\\}$`, 'm').exec(SMOKE)
  assert.ok(m, `smoke.mjs has ${name}`)
  return m[0]
}

type Box = { key: string; l: number; t: number; w: number; h: number; num: boolean; says: string }
type Reading = { boxes: Box[]; parts: { name: string; l: number; r: number }[] }
/** The scenario's two comparisons and the names they go by, built here from the smoke's own source. */
const { fitDiffers, fitWidths, FIT_NAMED, FIT_WORDED } = (() => {
  const names = /^const FIT_NAMED = .*\nconst FIT_HUD = .*\n\/\*\*.*\*\/\nconst FIT_WORDED = .*$/m.exec(SMOKE)
  assert.ok(names, 'smoke.mjs names the parts')
  return new Function(`${names[0]}\n${source('fitDiffers')}\n${source('fitWidths')}\nreturn { fitDiffers, fitWidths, FIT_NAMED, FIT_WORDED }`)() as {
    fitDiffers: (a: Pick<Reading, 'boxes'>, b: Pick<Reading, 'boxes'>, f: number) => { same: number; bad: string[] }
    fitWidths: (a: Pick<Reading, 'parts'>, b: Pick<Reading, 'parts'>, f: number) => { same: string[]; bad: string[] }
    FIT_NAMED: string[]
    FIT_WORDED: string[]
  }
})()

/** Every `[width, height, fit]` the scenario writes, in its order. */
const SIZES = [...BODY.matchAll(/\[(\d{3,5}), (\d{3,5}), (\d(?:\.\d+)?)\]/g)].map((m) => [Number(m[1]), Number(m[2]), Number(m[3])] as const)

test('every size the scenario tries is written with the fit the rule gives it', () => {
  assert.ok(SIZES.length >= 15, `${SIZES.length} sizes with their fit in the scenario`)
  for (const [w, h, fit] of SIZES) assert.equal(screenFactor(w, h), fit, `${w}x${h}`)
  // The sizes named in the calls that take no table: the base, and 4K with the text size on top.
  assert.match(BODY, /^ {6}let base = await take\(1920, 1080, 1\)$/m)
  assert.deepEqual([SCREEN_FIT.width, SCREEN_FIT.height, screenFactor(1920, 1080)], [1920, 1080, 1])
  assert.match(BODY, /await p\.command\('access text 150', /)
  assert.match(BODY, /^ {8}const zoomed = await take\(3840, 2160, 2, 3\)$/m)
  assert.equal(uiZoom(150, screenFactor(3840, 2160)), 3)
  // The zoom itself, nothing of it off screen, and the HUD's own named parts there (no pass on an empty page).
  assert.match(BODY, /^ {8}const zOff = fitOff\(zoomed\), zNone = fitMissing\(zoomed, FIT_HUD\)$/m)
  assert.match(BODY, /^ {8}check\(!!said && zoomed\.zoom === '3' && zOff\.length === 0 && zNone\.length === 0, /m)
})

test('the desktop page is tried at twice the base, at fractions of it, on an ultrawide, on a screen stood on end and under the base', () => {
  const table = (name: string) => {
    const m = new RegExp(`^ {4}const ${name} = (\\[.*\\])$`, 'm').exec(BODY)
    assert.ok(m, `the scenario keeps ${name} on one line`)
    return JSON.parse(m[1]) as number[] | number[][]
  }
  const whole = table('WHOLE') as number[], scaled = table('SCALED') as number[][], plain = table('PLAIN') as number[][]
  assert.deepEqual(whole, [3840, 2160, 2], 'every box is compared where the fit is a whole number')
  assert.ok(scaled.every(([, , f]) => f > 1 && !Number.isInteger(f)) && scaled.length >= 3, 'the named parts are compared where it is a fraction')
  assert.ok(scaled.some(([w, h]) => w / h > 2.3), 'an ultrawide above the base')
  assert.ok(scaled.some(([w, h, f]) => w > 3840 && h > 2160 && f > 2), 'a screen larger than 4K')
  assert.ok(plain.every(([, , f]) => f === 1) && plain.length >= 3, 'three sizes the fit leaves alone')
  assert.ok(plain.some(([w, h]) => h > w && h > SCREEN_FIT.width), 'a large screen stood on end')
  assert.ok(plain.some(([w, h]) => w > SCREEN_FIT.width && h <= SCREEN_FIT.height), 'wider than the base but no taller')
  assert.ok(plain.some(([w, h]) => w < SCREEN_FIT.width && h < SCREEN_FIT.height), 'a laptop')
  // Each table is used: the fit and the named parts' place are read at every one of them.
  assert.match(BODY, /^ {6}let big = await take\(\.\.\.WHOLE\)$/m)
  assert.match(BODY, /^ {6}for \(const \[w, h, fit\] of SCALED\) \{$/m)
  assert.match(BODY, /^ {6}for \(const \[w, h, fit\] of PLAIN\) seen\(w, h, fit, await take\(w, h, fit\)\)$/m)
})

test('a comparison passes only on the same view read twice, with boxes enough to be the interface, and a reading must hold its named parts by name', () => {
  // The six named parts, the HUD's four first; a reading lacks a name it does not hold exactly once.
  assert.match(SMOKE, /^const FIT_NAMED = \["the microphone's pill", 'the progress line', 'the capture line', 'the minimap', "Sloane's card", "the first walk's card"\]\nconst FIT_HUD = FIT_NAMED\.slice\(0, 4\)$/m)
  assert.match(SMOKE, /^function fitMissing\(t, names = FIT_NAMED\) \{\n {2}return names\.filter\(\(n\) => t\.parts\.filter\(\(x\) => x\.name === n\)\.length !== 1\)\n\}$/m)
  // The first check: the walk's card answered and all six stand in the base reading.
  assert.match(BODY, /^ {6}const lacking = fitMissing\(base\)\n {6}check\(walkCard && lacking\.length === 0, /m)
  // The two every-box comparisons: the view's signature equal, nothing off, and at least sixty boxes alike; the first
  // also holds each of the six named parts to twice its width (the minimap is a canvas and is in no box).
  assert.match(BODY, /^ {6}const d = fitDiffers\(base, big, WHOLE\[2\]\), dw = fitWidths\(base, big, WHOLE\[2\]\)\n {6}check\(big\.sig === base\.sig && d\.bad\.length === 0 && d\.same >= 60 && dw\.bad\.length === 0 && dw\.same\.length === FIT_NAMED\.length,$/m)
  assert.match(BODY, /^ {6}check\(talking && tBig\.sig === tBase\.sig && td\.bad\.length === 0 && td\.same >= 60 && tOff\.length === 0 && tBig\.parts\.some\(\(x\) => x\.name === 'the conversation'\),$/m)
  // A named part missing is a fault of its own: all six from the base's size up, the HUD's four under it, and all
  // six in every comparison of widths.
  assert.match(BODY, /^ {8}const none = fitMissing\(at, w >= 1920 && h >= 1080 \? FIT_NAMED : FIT_HUD\)\n {8}if \(none\.length\) off\.push\(/m)
  assert.match(BODY, /^ {8}if \(m\.same\.length \+ m\.bad\.length !== FIT_NAMED\.length\) wide\.push\(/m)
  // An element set in tabular figures and every box inside it are read and held by top and height alone; none is
  // skipped (the walk goes on into it, handing the mark down).
  assert.match(SMOKE, /^ {4}const num = inNum \|\| \/\(\^\| \)tabular-nums\( \|\$\)\/\.test\(cls\)$/m)
  assert.match(SMOKE, /^ {4}for \(const c of el\.children\) walk\(c, key \+ '\/' \+ c\.tagName\.toLowerCase\(\) \+ i\+\+, num\)$/m)
  assert.doesNotMatch(SMOKE, /^ {4}if \(num\) return$/m)
  assert.match(SMOKE, /^ {4}if \(\(x\.num \? \[d\[1\], d\[3\]\] : d\)\.some\(\(v\) => Math\.abs\(v\) > tol\)\) bad\.push\(/m)
  // What a box may be off by: the rounding of a zoom, not a share of its size. A named part's width likewise, but
  // for the three lines as wide as their words, which get a hundredth of their width more, and only where the fit is
  // no whole number (hairlines drawn in whole pixels, words not exactly in proportion); the minimap and the two
  // cards never do.
  assert.match(SMOKE, /^function fitDiffers\(a, b, f\) \{\n(?:.*\n)*? {2}const tol = f \+ 0\.5\n/m)
  assert.match(SMOKE, /^const FIT_HUD = FIT_NAMED\.slice\(0, 4\)\n\/\*\*.*\*\/\nconst FIT_WORDED = FIT_NAMED\.slice\(0, 3\)$/m)
  assert.match(SMOKE, /^ {4}const worded = !Number\.isInteger\(f\) && FIT_WORDED\.includes\(name\) \? 0\.01 \* f \* w : 0\n {4}if \(Math\.abs\(B\.get\(name\) - f \* w\) > 2 \* f \+ 2 \+ worded\) bad\.push\(/m)
  // The console's three measures, each with its own bound.
  for (const line of [
    /^ {10}if \(Math\.abs\(c\.fromFoot\) > 2\) cons\.push\(/m,
    /^ {10}if \(Math\.abs\(c\.height - 0\.45 \* h\) > 3\) cons\.push\(/m,
    /^ {10}if \(line0 > 0 && Math\.abs\(c\.line - line0 \* fit\) > 0\.75\) cons\.push\(/m,
  ]) assert.match(BODY, line)
})

test('the two comparisons, run here on readings made up: what each lets pass, what it does not, and what it names first', () => {
  const box = (key: string, l: number, t: number, w: number, h: number, more: Partial<Box> = {}): Box => ({ key, l, t, w, h, num: false, says: '', ...more })
  // A panel, a row in it, a label in the row, and a line of figures beside them.
  const base = { boxes: [box('main/div0', 100, 20, 288, 322), box('main/div0/div2', 121, 232, 64, 33), box('main/div0/div2/div0', 121, 232, 64, 16.5, { says: 'Sensor flips' }), box('main/div1', 300, 20, 40, 16.5, { num: true })] }
  const times = (f: number, by: (b: Box) => Partial<Box> = () => ({})) => ({ boxes: base.boxes.map((b) => ({ ...b, l: f * b.l, t: f * b.t, w: f * b.w, h: f * b.h, ...by({ ...b, l: f * b.l, t: f * b.t, w: f * b.w, h: f * b.h }) })) })
  assert.deepEqual(fitDiffers(base, times(2), 2), { same: 4, bad: [] }, 'every box doubled')
  assert.equal(fitDiffers(base, times(2, (b) => ({ w: b.w + 2.5 })), 2).bad.length, 0, 'a zoom\'s rounding passes: 2.5 px at twice the size')
  assert.equal(fitDiffers(base, times(2, (b) => ({ w: b.w + 2.6 })), 2).bad.length, 3, 'more does not, but for the line of figures, whose width is its digits\'')
  assert.equal(fitDiffers(base, times(2, (b) => (b.num ? { l: b.l + 40, w: b.w + 30 } : {})), 2).bad.length, 0, 'a line of figures may be wider and stand elsewhere across')
  assert.equal(fitDiffers(base, times(2, (b) => (b.num ? { t: b.t + 3 } : {})), 2).bad.length, 1, 'but not lower')
  // CI's first run: the label a line taller at twice the size, and the row and the panel with it. The label's own
  // box is listed first and by its words; the boxes off because of it follow.
  const wrapped = fitDiffers(base, times(2, (b) => (b.num ? {} : { h: b.h + 33 })), 2)
  assert.equal(wrapped.same, 1)
  assert.deepEqual(wrapped.bad, [
    'main/div0/div2/div0 (“Sensor flips”) is off by 0.0, 0.0, 0.0, 33.0 px (left, top, width, height)',
    'main/div0 is off by 0.0, 0.0, 0.0, 33.0 px (left, top, width, height)',
    'main/div0/div2 is off by 0.0, 0.0, 0.0, 33.0 px (left, top, width, height)',
  ])
  const fewer = fitDiffers(base, { boxes: [...times(2).boxes.slice(1), box('main/div9', 0, 0, 10, 10)] }, 2)
  assert.deepEqual(fewer.bad, ['main/div0 is gone', 'main/div9 is new'])

  // The named parts' widths. The figures are the capture line's in DejaVu Sans: 492.53125 px at 1920x1080 and
  // 1305.75 px at 5120x2880, which is 7.34 px under 2.666 times and failed CI's first run by a hundredth of a pixel.
  assert.deepEqual(FIT_WORDED, ["the microphone's pill", 'the progress line', 'the capture line'])
  const widths = [180, 240, 492.53125, 208, 608, 416]
  const reading = (f: number, off: Partial<Record<string, number>> = {}) => ({ parts: FIT_NAMED.map((name, i) => ({ name, l: 10, r: 10 + f * widths[i]! + (off[name] ?? 0) })) })
  const one = reading(1)
  assert.deepEqual(fitWidths(one, reading(2.666), 2.666), { same: FIT_NAMED, bad: [] })
  assert.deepEqual(fitWidths(one, reading(2.666, { 'the capture line': 1305.75 - 2.666 * 492.53125 }), 2.666).bad, [], 'the capture line as CI\'s font draws it at 5120x2880')
  assert.deepEqual(fitWidths(one, reading(2.666, { 'the minimap': -7.34 }), 2.666).bad, ['the minimap is 547 px wide, not 555'], 'a part of a set width gets no hundredth')
  assert.deepEqual(fitWidths(one, reading(2.666, { "Sloane's card": 7.34 }), 2.666).bad.length, 1, 'nor does a card')
  assert.deepEqual(fitWidths(one, reading(2, { 'the capture line': -6.1 }), 2).bad, ['the capture line is 979 px wide, not 985'], 'at a whole fit a line of words gets none either: 6 px')
  assert.deepEqual(fitWidths(one, reading(2, { 'the capture line': -5.9 }), 2).bad, [])
  // The most a line of words may be off at a fit that is no whole number: 2 px of the smaller window, 2 more, and a
  // hundredth of its width. A line the fit did not reach is far outside it.
  const most = 2 * 2.666 + 2 + 0.01 * 2.666 * 492.53125
  assert.deepEqual(fitWidths(one, reading(2.666, { 'the capture line': -(most - 0.01) }), 2.666).bad, [])
  assert.equal(fitWidths(one, reading(2.666, { 'the capture line': -(most + 0.01) }), 2.666).bad.length, 1)
  assert.equal(fitWidths(one, { parts: reading(1).parts }, 1.333).bad.length, FIT_NAMED.length, 'nothing enlarged: every part is off')
  // A part that a reading holds twice, or not at all, is compared by neither list (the scenario counts them).
  const twice = { parts: [...reading(2).parts, { name: 'the minimap', l: 0, r: 5 }] }
  const m = fitWidths(one, twice, 2)
  assert.equal(m.same.length + m.bad.length, FIT_NAMED.length - 1)
})

test('the first check prints the font the words are drawn in, and both every-box checks list six boxes, a text\'s own first', () => {
  assert.match(BODY, /^ {6}let base = await take\(1920, 1080, 1\)\n {6}const font = await fitFont\(p\)\n {6}const lacking = fitMissing\(base\)$/m)
  assert.match(BODY, /; words drawn in \$\{font\}`\)$/m)
  assert.match(SMOKE, /^async function fitFont\(p\) \{\n {2}try \{\n(?:.*\n)*? {4}const \{ fonts \} = await p\.b\.send\('CSS\.getPlatformFontsForNode', \{ nodeId \}\)\n/m)
  assert.match(BODY, /\[\.\.\.d\.bad\.slice\(0, 6\), \.\.\.dw\.bad\]/)
  assert.match(BODY, /\[\.\.\.td\.bad\.slice\(0, 6\), \.\.\.tOff\]/)
  assert.match(SMOKE, /^ {2}const worded = bad\.filter\(\(x\) => x\.includes\(' \(“'\)\)\n {2}return \{ same, bad: \[\.\.\.worded, \.\.\.bad\.filter\(\(x\) => !worded\.includes\(x\)\)\] \}\n\}$/m)
})

test('the touch page is no phone, keeps its buttons\' size, is judged by the page itself, and walks; both pages answer for their health', () => {
  assert.match(BODY, /^ {6}await p\.b\.send\('Emulation\.setUserAgentOverride', \{ userAgent: 'Mozilla\/5\.0 \(Windows NT 10\.0; Win64; x64\) [^']+',$/m)
  assert.match(BODY, /^ {6}await p\.b\.send\('Emulation\.setTouchEmulationEnabled', \{ enabled: true, maxTouchPoints: 5 \}\)$/m)
  assert.match(BODY, /^ {8}if \(t\.verdict !== 'valid'\) wrong\.push\(/m)
  assert.match(BODY, /^ {8}if \(sizes\(t\) !== sizes\(t0\) \|\| sizes\(t\) === ''\) wrong\.push\(/m)
  assert.match(BODY, /^ {8}if \(!went\) wrong\.push\(/m)
  assert.match(BODY, /^ {6}const profile = await p\.eval\('window\.__SIM__\.engine\.profile'\)\n {6}const desk = profile\?\.mobile === false$/m)
  assert.match(BODY, /^ {6}check\(touched && desk && !!t0 && t0\.verdict === 'valid' && wrong\.length === 0,$/m)
  assert.deepEqual(BODY.match(/^ {6}p\.health\('bigscreen, [^']+'\)$/gm), ["      p.health('bigscreen, a desktop')", "      p.health('bigscreen, a touch screen')"])
})

/**
 * An element of a page made up here: as much of one as FIT_BOXES asks of it. A string among its children is a text
 * node of its own (React writes `{name}: ` as two, side by side), `{ comment }` a comment node.
 */
type Made = {
  tagName: string
  attributes: { name: string; value: string }[]
  getAttribute(name: string): string | null
  children: Made[]
  childNodes: { nodeType: number; textContent: string }[]
  textContent: string
  getBoundingClientRect(): { left: number; top: number; width: number; height: number; right: number; bottom: number }
  shown: boolean
  /** The boxes its text is drawn in, one a text node a line: what a range over it answers. */
  textRects: { top: number }[]
}
type Kid = Made | string | { comment: string }
const made = (tag: string, attrs: Record<string, string>, [l, t, w, h]: readonly [number, number, number, number], ...kids: Kid[]): Made => {
  const isEl = (k: Kid): k is Made => typeof k !== 'string' && 'tagName' in k
  const textContent = kids.map((k) => (typeof k === 'string' ? k : isEl(k) ? k.textContent : '')).join('')
  return {
    tagName: tag.toUpperCase(),
    attributes: Object.entries(attrs).map(([name, value]) => ({ name, value })),
    getAttribute: (name) => attrs[name] ?? null,
    children: kids.filter(isEl),
    childNodes: kids.map((k) => (typeof k === 'string' ? { nodeType: 3, textContent: k } : isEl(k) ? { nodeType: 1, textContent: k.textContent } : { nodeType: 8, textContent: k.comment })),
    textContent,
    getBoundingClientRect: () => ({ left: l, top: t, width: w, height: h, right: l + w, bottom: t + h }),
    shown: attrs.hidden === undefined,
    textRects: kids.filter((k) => typeof k === 'string').map(() => ({ top: t })),
  }
}
/** The element with its text on `n` lines of 16.5 px: each text node drawn in a box on every line. */
const onLines = (el: Made, n: number): Made => {
  const top = el.getBoundingClientRect().top
  return { ...el, textRects: Array.from({ length: n }, (_, i) => el.textRects.map(() => ({ top: top + 16.5 * i }))).flat() }
}
type View = { sig: string; geo: string; said: string[]; boxes: Box[] }
/** FIT_BOXES, the smoke's own page expression, run on a page made up here whose <main> is `main`. */
const readView = (() => {
  const m = /^const FIT_BOXES = (`[^`]*`)$/m.exec(SMOKE)
  assert.ok(m, 'smoke.mjs has FIT_BOXES, one template')
  assert.ok(!m[1]!.includes('${'), 'with nothing put into it')
  const expression = new Function(`return ${m[1]}`)() as string
  const run = new Function('document', 'getComputedStyle', 'innerWidth', 'innerHeight', `return ${expression}`)
  return (main: Made): View => run(
    {
      querySelector: (q: string) => (q === 'main' ? main : null), querySelectorAll: () => [], body: main, documentElement: {},
      createRange: () => { let of: Made | null = null; return { selectNodeContents: (el: Made) => { of = el }, getClientRects: () => of?.textRects ?? [] } },
    },
    (el: Partial<Made>) => ({ display: el.shown === false ? 'none' : 'block', visibility: 'visible', getPropertyValue: () => ' 1 ' }),
    1920, 1080,
  ) as View
})()

// The first walk's two lines on its first stage, at a keyboard (09_Cognition/firstWalk.ts askFor, hintFor).
const ASK = 'Welcome in. Let’s start with your eyes and your feet: hold the mouse button down and drag and the whole view turns with you; then walk a few steps with W A S D or the arrow keys.'
const HINT = 'Nothing has moved yet. First hold the mouse button down and drag, then walk a few steps with W A S D or the arrow keys; three steps is plenty.'
type CardOptions = { count?: string; fps?: string; assist?: boolean; title?: string; mic?: string; rate?: Made; key?: Kid[] }
/**
 * A page with a card cut down from the first walk's (07_Execute_Actions/onboarding/FirstWalk.tsx; the page's own has a
 * bar, a table of the machine and a last line besides, so its line is p3 there and p2 here): a header with a count in
 * tabular figures, the title, the line (Sloane's name and a colon in a span, as React writes them, then the line
 * itself in the paragraph's own text), what the stage is, a line of keys, the button; under the card a microphone's
 * pill in tabular figures and a line of figures. The line stands on `lines` lines of 20 px.
 */
const page = (line: string, lines: number, o: CardOptions = {}): Made => {
  const under = 96 + 20 * lines + 10
  return made('main', {}, [0, 0, 1920, 1080],
    made('div', { class: 'ui-zoom' }, [0, 0, 1920, 1080],
      made('section', { 'data-walk': 'move', 'data-walk-index': '1' }, [1480, 40, 416, under + 110],
        made('header', {}, [1494, 54, 388, 18],
          made('span', { class: 'noir-label' }, [1508, 54, 100, 18], 'Your first walk'),
          made('span', { class: 'ml-auto text-[12px] tabular-nums' }, [1840, 54, 42, 18], ...(o.count ?? '1 of 6').split(/(?<= of)/))),
        made('h2', {}, [1494, 64, 388, 22], o.title ?? 'Look and walk'),
        made('p', { 'data-walk-line': 'true' }, [1494, 96, 388, 20 * lines], made('span', {}, [1494, 96, 52, 20], 'Sloane', ': '), line),
        made('p', {}, [1494, under, 388, 54], 'This is you, in the city.'),
        made('span', { hidden: '' }, [0, 0, 10, 10], 'not drawn'),
        made('span', { class: 'sr-only' }, [0, 0, 1, 1], 'for a screen reader alone'),
        made('div', { class: 'keys' }, [1494, under + 64, 388, 18], ...(o.key ?? ['Hold ', made('kbd', {}, [1530, under + 64, 40, 18], 'Mouse'), ' to look'])),
        made('button', { 'data-walk-show': 'true', ...(o.assist ? { 'data-walk-assist': 'true' } : {}) }, [1494, under + 90, 120, 36], 'Walk for me')),
      made('div', { class: 'pill tabular-nums', 'data-hint': 'voice' }, [24, 100, 160, 28], made('span', {}, [48, 106, 60, 16], o.mic ?? 'No mic')),
      o.rate ?? made('div', { class: 'text-[11px] tabular-nums' }, [24, 1040, 246, 16.5], o.fps ?? '12', ' fps · ', '83.3', ' ms')))
}
const LINE = 'main/div0/section0/p2', KEYS = 'main/div0/section0/div6', RATE = 'main/div0/div2'

test('a view is known by its words, those beside a child element too (the first walk\'s line): a line that changes between two readings is another view', () => {
  const asked = readView(page(ASK, 6)), hinted = readView(page(HINT, 5))
  // What is not drawn, or is there for a screen reader alone, is no box of the view.
  assert.equal(asked.boxes.length, 16)
  // Main's failure, 2026-12-16: twenty seconds into the stage Sloane's hint takes the line's place, five lines of
  // text for six. It is another view, though no element came or went and no element without children says
  // anything new.
  assert.notEqual(hinted.sig, asked.sig, 'the line changed: the view did')
  assert.notEqual(readView(page(HINT, 6)).sig, asked.sig, 'and would have at the same height')
  assert.deepEqual(asked.said.filter((x) => !hinted.said.includes(x)), [`${LINE}|data-walk-line=true|${ASK}`])
  assert.deepEqual(hinted.said.filter((x) => !asked.said.includes(x)), [`${LINE}|data-walk-line=true|${HINT}`])
  // The signature is the view without its sizes: the same line on a line fewer is the same view, of another size.
  const shorter = readView(page(ASK, 5))
  assert.equal(shorter.sig, asked.sig)
  assert.notEqual(shorter.geo, asked.geo)
  const tall = (h: number) => readView(made('main', {}, [0, 0, 1920, 1080], made('p', {}, [10, 10, 100, h], 'One box, nothing under it')))
  assert.deepEqual([tall(20).sig === tall(40).sig, tall(20).geo === tall(40).geo, tall(20).geo === tall(20.4).geo], [true, false, true], 'a height alone, to the pixel')
  // A box names its own words as they stand: text nodes side by side are one run (the span's name and colon), a
  // child element between two is a space, a comment and text that is only space are nothing.
  const says = (v: View, key: string) => v.boxes.find((b) => b.key === key)?.says
  assert.equal(says(asked, LINE), ASK.slice(0, 32))
  assert.equal(says(asked, `${LINE}/span0`), 'Sloane:')
  assert.equal(says(asked, KEYS), 'Hold to look')
  assert.equal(says(asked, `${KEYS}/kbd0`), 'Mouse')
  assert.equal(says(readView(page(ASK, 6, { key: ['un', made('b', {}, [1530, 380, 40, 18], 'believ'), 'able'] })), KEYS), 'un able', 'a child element parts the words on its two sides')
  assert.equal(says(asked, 'main/div0/section0/header0'), '', 'an element with no text of its own says nothing')
  const kbd = () => made('kbd', {}, [1530, 380, 40, 18], 'Mouse')
  assert.equal(readView(page(ASK, 6, { key: ['  ', { comment: 'a mark of the server\'s' }, 'Hold', ' ', kbd(), '\n  to ', 'look', '  '] })).sig, asked.sig, 'the same words in other nodes')
  assert.notEqual(readView(page(ASK, 6, { key: ['Drag ', kbd(), ' to look'] })).sig, asked.sig, 'the words before a child element')
  assert.notEqual(readView(page(ASK, 6, { key: ['Hold ', kbd(), ' to turn'] })).sig, asked.sig, 'and those after it')
  // Had the two been compared, the line's own box is named first, by its words.
  const d = fitDiffers(asked, { boxes: hinted.boxes.map((b) => ({ ...b, l: 2 * b.l, t: 2 * b.t, w: 2 * b.w, h: 2 * b.h })) }, 2)
  assert.equal(d.bad[0], `${LINE} (“${ASK.slice(0, 32)}”) is off by 0.0, 0.0, 0.0, -40.0 px (left, top, width, height)`)
  // A word, a mark or an element is another view, as before.
  assert.notEqual(readView(page(ASK, 6, { title: 'Say hello' })).sig, asked.sig, 'the words of an element without children')
  assert.notEqual(readView(page(ASK, 6, { assist: true })).sig, asked.sig, 'a data attribute')
})

test('what changes by itself is no other view: figures, and words in tabular figures; a text in tabular figures that takes another line is one', () => {
  const asked = readView(page(ASK, 6))
  assert.equal(readView(page(ASK, 6, { count: '2 of 6' })).sig, asked.sig, 'a count in tabular figures')
  assert.equal(readView(page(ASK, 6, { fps: '9' })).sig, asked.sig, 'a figure fewer in a line of figures')
  assert.equal(readView(page(ASK, 6, { mic: 'Listening' })).sig, asked.sig, 'words without a figure inside an element in tabular figures (the microphone\'s pill)')
  assert.equal(readView(page(ASK, 6, { title: 'Stage 1' })).sig, readView(page(ASK, 6, { title: 'Level 2 of 6' })).sig, 'words that hold a figure are left out whole')
  // The limit of that: two lines that both hold a figure are one view. No stage's first line holds one
  // (firstWalk.ts askFor), so a hint that does is still seen to replace it.
  const withFigure = (line: string) => readView(page(line, 2)).sig
  assert.equal(withFigure('The nearest is the lab, about 12 metres to the north.'), withFigure('The key is the one left of 1, under Esc.'))
  assert.notEqual(withFigure('The key is the one left of 1, under Esc.'), readView(page(ASK, 2)).sig)
  // A line of figures on one line and on two (a figure gained a digit and the line no longer fits): another view,
  // told by the lines its text is drawn on. Its height alone is not: a zoom rounds it.
  const rate = (h: number, lines: number, ...text: string[]) => onLines(made('div', { class: 'text-[11px] tabular-nums' }, [24, 1040, 246, h], ...text), lines)
  const one = readView(page(ASK, 6, { rate: rate(16.5, 1, '12', ' fps · ', '83.3', ' ms · ', '9', ' drawn') }))
  assert.equal(one.sig, asked.sig)
  assert.ok(one.said.includes(`${RATE}||1`) && asked.said.includes(`${RATE}||1`))
  const two = readView(page(ASK, 6, { rate: rate(33, 2, '12', ' fps · ', '83.3', ' ms · ', '10', ' drawn') }))
  assert.notEqual(two.sig, asked.sig, 'a line more')
  assert.ok(two.said.includes(`${RATE}||2`))
  assert.equal(readView(page(ASK, 6, { rate: rate(18, 1, '12', ' fps · ', '83.3', ' ms · ', '9', ' drawn') })).sig, asked.sig, 'a taller box with its text on one line still')
  // Inside an element in tabular figures a box gives its place and its lines, no words and no marks.
  assert.ok(asked.said.includes('main/div0/div1|data-hint=voice|') && asked.said.includes('main/div0/div1/span0|1'))
})

test('a comparison reads both sizes again while it has two views, and one that still has two says what changed', () => {
  assert.match(BODY, /^ {6}for \(let i = 0; i < 3 && big\.sig !== base\.sig; i\+\+\) \{ base = await take\(1920, 1080, 1\); big = await take\(\.\.\.WHOLE\) \}$/m)
  assert.match(BODY, /^ {6}for \(let i = 0; i < 3 && tBig\.sig !== tBase\.sig; i\+\+\) \{ tBase = await take\(1920, 1080, 1\); tBig = await take\(3840, 2160, 2\) \}$/m)
  assert.match(BODY, /\(big\.sig !== base\.sig \? \[[^\]]*, \.\.\.fitChanged\(base, big\)\] : /)
  assert.match(BODY, /\(tBig\.sig !== tBase\.sig \? \[[^\]]*, \.\.\.fitChanged\(tBase, tBig\)\] : /)
  const fitChanged = new Function(`${source('fitChanged')}\nreturn fitChanged`)() as (a: Pick<View, 'said'>, b: Pick<View, 'said'>) => string[]
  const asked = readView(page(ASK, 6)), hinted = readView(page(HINT, 5))
  assert.deepEqual(fitChanged(asked, asked), [])
  // A short line whole; a long one with its head (the element, its marks, its first words) and its end.
  assert.deepEqual(fitChanged(asked, readView(page(ASK, 6, { assist: true }))), ['was main/div0/section0/button7|data-walk-show=true|Walk for me', 'now main/div0/section0/button7|data-walk-show=true,data-walk-assist=true|Walk for me'])
  const [was, now, ...rest] = fitChanged(asked, hinted)
  assert.deepEqual(rest, [])
  assert.ok(was!.startsWith(`was ${LINE}|data-walk-line=true|Welcome in. Let’s start with your eyes`) && was!.endsWith(` … ${ASK.slice(-44).trimStart()}`), was)
  assert.ok(now!.startsWith(`now ${LINE}|data-walk-line=true|Nothing has moved yet. First hold the mouse`) && now!.endsWith(` … ${HINT.slice(-44).trimStart()}`), now)
  assert.ok(was!.length <= 4 + 92 + 3 + 44 && now!.length <= 4 + 92 + 3 + 44)
  // Two of each at the most, and how many more: the log's row is cut at 900 characters.
  const lines = (...names: string[]) => ({ said: names.map((n) => `main/${n}||words`) })
  assert.deepEqual(fitChanged(lines('a', 'b', 'c', 'd', 'e'), lines('a', 'v', 'w', 'x', 'y', 'z')),
    ['was main/b||words', 'was main/c||words', 'was 2 more', 'now main/v||words', 'now main/w||words', 'now 3 more'])
})
