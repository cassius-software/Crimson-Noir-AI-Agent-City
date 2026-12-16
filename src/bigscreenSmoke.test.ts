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
 * the smoke needs a browser, this does not.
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
  // What a box may be off by: the rounding of a zoom, not a share of its size.
  assert.match(SMOKE, /^function fitDiffers\(a, b, f\) \{\n(?:.*\n)*? {2}const tol = f \+ 0\.5\n/m)
  assert.match(SMOKE, /^ {4}if \(Math\.abs\(B\.get\(name\) - f \* w\) > 2 \* f \+ 2\) bad\.push\(/m)
  // The console's three measures, each with its own bound.
  for (const line of [
    /^ {10}if \(Math\.abs\(c\.fromFoot\) > 2\) cons\.push\(/m,
    /^ {10}if \(Math\.abs\(c\.height - 0\.45 \* h\) > 3\) cons\.push\(/m,
    /^ {10}if \(line0 > 0 && Math\.abs\(c\.line - line0 \* fit\) > 0\.75\) cons\.push\(/m,
  ]) assert.match(BODY, line)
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
