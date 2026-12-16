// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? screenFit.ts is the one rule that sizes the interface for a screen: this holds its
 * numbers for the screens people have (a laptop, 1080p, 1440p, an ultrawide, 4K, a screen stood on end, 8K), the
 * promise the layouts rest on (above the base size an overlay's own box is never smaller than 1920 by 1080), and
 * the page's wiring: one zoom on the root, followed on every resize, and the same number handed to the cards that
 * work out their room from it.
 * What breaks if it is removed? The rule could be changed to shrink the interface, or App could stop following the
 * window, with every test passing.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { ACCESS_DEFAULTS, applyAccess } from './access.ts'
import { SCREEN_FIT, screenFactor, uiZoom } from './screenFit.ts'

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8')

test('the factor: 1 up to a 1920 by 1080 window, then the window\'s tighter side against that screen', () => {
  assert.deepEqual({ ...SCREEN_FIT }, { width: 1920, height: 1080, max: 4 })
  for (const [w, h, f, what] of [
    [390, 844, 1, 'a phone held upright'], [874, 402, 1, 'a phone lying down'], [1024, 1366, 1, 'a tablet held upright'],
    [1366, 768, 1, 'a laptop'], [1536, 864, 1, 'a 1080p laptop at 125 %'], [1920, 1080, 1, '1080p'], [1920, 1200, 1, '16:10'],
    [2560, 1080, 1, 'an ultrawide 1080p: no taller'], [1080, 1920, 1, '1080p stood on end: no wider'],
    [2560, 1440, 1.333, '1440p'], [2560, 1300, 1.203, '1440p under a browser\'s bars'], [3440, 1440, 1.333, 'an ultrawide 1440p'],
    [1440, 2560, 1, '1440p stood on end'], [2560, 1600, 1.333, '16:10 at 1600'], [3840, 2160, 2, '4K'], [3840, 1600, 1.481, 'an ultrawide 1600'],
    [5120, 2880, 2.666, '5K'], [7680, 4320, 4, '8K'], [15360, 8640, 4, 'no further than the most'],
  ] as [number, number, number, string][]) assert.equal(screenFactor(w, h), f, `${w}x${h}, ${what}`)
  // No window, a window not laid out, a broken reading: the plain size.
  for (const [w, h] of [[0, 0], [Number.NaN, 1080], [1920, Number.NaN], [Number.POSITIVE_INFINITY, 1080], [-1, -1]]) assert.equal(screenFactor(w, h), 1, `${w}x${h}`)
})

test('above the base an overlay\'s own box is never smaller than 1920 by 1080, and is the base on the tighter side', () => {
  let seen = 0
  for (let w = 1280; w <= 7680; w += 37) {
    for (let h = 720; h <= 4320; h += 41) {
      const f = screenFactor(w, h)
      assert.ok(f >= 1 && f <= SCREEN_FIT.max, `${w}x${h}: ${f}`)
      assert.ok(Math.abs(f * 1000 - Math.round(f * 1000)) < 1e-9, `${w}x${h}: ${f} has three decimals`)
      if (f === 1) continue
      seen++
      const bw = w / f, bh = h / f
      // (Less a millionth of a pixel: the division's own rounding, on a factor that needed no cut.)
      assert.ok(bw > SCREEN_FIT.width - 1e-6 && bh > SCREEN_FIT.height - 1e-6, `${w}x${h} at ${f}: a box of ${bw.toFixed(3)} by ${bh.toFixed(3)}`)
      if (f < SCREEN_FIT.max) assert.ok(Math.min(bw - SCREEN_FIT.width, bh - SCREEN_FIT.height) < 2, `${w}x${h} at ${f}: the tighter side is the base, within two pixels`)
    }
  }
  assert.ok(seen > 1000, `${seen} windows above the base tried`)
  // Wider or taller never makes the interface smaller.
  for (const h of [1080, 1440, 2160]) for (let w = 1920; w < 7680; w += 64) assert.ok(screenFactor(w + 64, h) >= screenFactor(w, h))
})

test('the zoom on the root is the text size times the factor, with no float dust', () => {
  assert.equal(uiZoom(100, 1), 1)
  assert.equal(uiZoom(150, 1), 1.5)
  assert.equal(uiZoom(100, 2), 2)
  assert.equal(uiZoom(200, 2), 4)
  assert.equal(uiZoom(125, 1.333), 1.66625)
  assert.equal(uiZoom(175, 1.203), 2.10525)
  const root = { dataset: {} as { contrast?: string; pad?: string; keys?: string; assist?: string }, style: { vars: {} as Record<string, string>, setProperty(n: string, v: string) { this.vars[n] = v } } }
  applyAccess(ACCESS_DEFAULTS, false, root, 2)
  assert.equal(root.style.vars['--ui-zoom'], '2', 'a 4K window at 100 % text')
  applyAccess({ ...ACCESS_DEFAULTS, scale: 150 }, false, root, 1.333)
  assert.equal(root.style.vars['--ui-zoom'], '1.9995', '150 % of the size that fits a 1440p window')
  applyAccess({ ...ACCESS_DEFAULTS, scale: 150 }, false, root)
  assert.equal(root.style.vars['--ui-zoom'], '1.5', 'no factor given: the text size alone')
})

test('App follows the window: one store on resize, the factor written with the settings, the same zoom handed on', () => {
  const app = read('../App.tsx'), css = read('../index.css')
  assert.match(app, /const SCREEN = \{\n\s+subscribe\(onChange: \(\) => void\) \{\n\s+window\.addEventListener\('resize', onChange\)\n\s+return \(\) => window\.removeEventListener\('resize', onChange\)\n\s+\},\n\s+factor: \(\) => screenFactor\(window\.innerWidth, window\.innerHeight\),\n\s+server: \(\) => 1,\n\}/)
  assert.match(app, /const fit = useSyncExternalStore\(SCREEN\.subscribe, SCREEN\.factor, SCREEN\.server\)\n\s+useEffect\(\(\) => \{ applyAccess\(access, prefersMore, document\.documentElement, fit\) \}, \[access, prefersMore, fit\]\)/)
  assert.match(app, /const zoom = uiZoom\(access\.scale, useSyncExternalStore\(SCREEN\.subscribe, SCREEN\.factor, SCREEN\.server\)\)/)
  assert.equal(app.match(/screenFactor\(/g)?.length, 1, 'the window is read in one place')
  assert.equal(app.match(/access\.scale \/ 100/g), null, 'nothing in App takes the text size alone for the zoom')
  // Every overlay takes its size from the one variable, so the factor reaches all of them.
  assert.match(css, /\.ui-zoom \{\n\s+zoom: var\(--ui-zoom\);/)
  assert.match(read('./access.ts'), /root\.style\.setProperty\('--ui-zoom', String\(uiZoom\(s\.scale, fit\)\)\)/)
})
