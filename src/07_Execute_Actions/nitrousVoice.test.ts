// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It pins when Sloane says the nitrous is on (nitrousVoice.ts): once as a burn lights, not
 * again while it burns, not again until she has rested, never over her own voice or a street conversation, and never
 * late; that the line is the page's own plain words; and that the page says it through her one mouth and shows it.
 * What breaks if it is removed? She could say it at every tap of the valve, over another line, or under a maker's
 * name the product may not carry.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { NITROUS_VOICE, NitrousVoice } from './nitrousVoice.ts'

test('once as the burn lights, not while it burns, and not again until she has rested', () => {
  const v = new NitrousVoice()
  assert.equal(v.next(false, 0, false), null, 'no burn, no word')
  assert.equal(v.next(true, 1000, false), NITROUS_VOICE.line, 'the reading that first shows the burn')
  for (let t = 1250; t < 5000; t += 250) assert.equal(v.next(true, t, false), null, 'said once per lighting')
  assert.equal(v.next(false, 5000, false), null)
  // Feathered: lit again within the rest.
  assert.equal(v.next(true, 6000, false), null)
  assert.equal(v.next(false, 6500, false), null)
  assert.equal(v.next(true, 1000 + NITROUS_VOICE.restMs - 1, false), null, 'a moment short of the rest')
  assert.equal(v.next(false, 1000 + NITROUS_VOICE.restMs, false), null)
  assert.equal(v.next(true, 1000 + NITROUS_VOICE.restMs + 250, false), NITROUS_VOICE.line, 'rested: said again')
  assert.ok(NITROUS_VOICE.restMs >= 15_000, 'not at every tap of the valve')
})

test('never over a line or a conversation, and never late; a broken clock says nothing', () => {
  const v = new NitrousVoice()
  assert.equal(v.next(true, 0, true), null, 'she is speaking, or the player is talking to someone')
  assert.equal(v.next(true, 250, false), null, 'the burn goes on: its moment has passed, the line is not saved up')
  assert.equal(v.next(false, 500, false), null)
  assert.equal(v.next(true, 750, false), NITROUS_VOICE.line, 'the next lighting: the missed one did not start a rest')
  const w = new NitrousVoice()
  assert.equal(w.next(true, Number.NaN, false), null)
  assert.equal(w.next(false, 10, false), null)
  assert.equal(w.next(true, 20, false), NITROUS_VOICE.line)
  // Anything but true is not a burn.
  const x = new NitrousVoice()
  assert.equal(x.next(undefined as unknown as boolean, 0, false), null)
  assert.equal(x.next(1 as unknown as boolean, 10, false), null)
})

test('the line is the page\'s own plain words: no maker\'s name, nothing borrowed', () => {
  assert.equal(NITROUS_VOICE.line, 'Nitrous system online.')
  assert.doesNotMatch(NITROUS_VOICE.line, /\bN\.?O\.?S\b/i, 'the three letters are a maker\'s registered name')
  assert.ok(Object.isFrozen(NITROUS_VOICE))
})

test('wiring: the page asks at each HUD reading, says it through Sloane\'s own speaker and shows it as a toast', () => {
  const app = readFileSync(new URL('../App.tsx', import.meta.url), 'utf8')
  assert.match(app, /import \{ NitrousVoice \} from '\.\/07_Execute_Actions\/nitrousVoice\.ts'/)
  assert.match(app, /const lit = nitrousVoice\.next\(s\.customer\.nitrous\?\.burning === true, now, speaker\.speaking \|\| talkingRef\.current\)\n\s+if \(lit\) \{ void speaker\.speak\(lit\); engine\.toast\('Sloane', lit\) \}/)
  assert.equal((app.match(/new NitrousVoice\(\)/g) ?? []).length, 1, 'one voice a city')
  // The engine knows nothing of the line: the valve, the tank and the burn are the realm's, the words the page's.
  for (const f of ['./engine.ts', './simCore.ts', './vehicles.ts', './carRig.ts']) assert.doesNotMatch(readFileSync(new URL(f, import.meta.url), 'utf8'), /nitrousVoice|NITROUS_VOICE/, f)
})
