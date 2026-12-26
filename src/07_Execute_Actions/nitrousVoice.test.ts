// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It pins when Sloane says the nitrous is on (nitrousVoice.ts): once in a visit, as a burn
 * lights, never over her own voice or within a minute of it, never in the first walk, a conversation or over a card
 * that asks something, never late, and by real seconds; that the line is the page's own plain words; and that the
 * page keeps one voice for its whole life, says the line through her one mouth and shows it.
 * What breaks if it is removed? She could say it at every burn, over another line or a card that waits for an answer,
 * or under a maker's name the product may not carry.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { NITROUS_VOICE, NitrousVoice } from './nitrousVoice.ts'

/** A reading with nothing in her way. */
const free = (v: NitrousVoice, burning: boolean, at: number): string | null => v.next(burning, at, false, false)

test('once a visit: on the reading that first shows a burn lit, not while it burns, and never again', () => {
  const v = new NitrousVoice()
  assert.equal(free(v, false, 0), null, 'no burn, no word')
  assert.equal(free(v, true, 1000), NITROUS_VOICE.line, 'the reading that first shows the burn')
  for (let t = 1100; t < 5000; t += 100) assert.equal(free(v, true, t), null, 'said once per lighting')
  assert.equal(free(v, false, 5000), null)
  // Every later lighting of the visit, however long after: the same fact is not said twice.
  for (const at of [6000, 30_000, 5 * 60_000, 60 * 60_000, 6 * 60 * 60_000]) {
    assert.equal(free(v, true, at), null, `lit again at ${at} ms`)
    assert.equal(free(v, false, at + 4000), null)
  }
  // Another visit is another object: the page makes one for its whole life.
  assert.equal(free(new NitrousVoice(), true, 0), NITROUS_VOICE.line)
})

test('never over a line of hers, nor within a minute of one she said aloud; real seconds, counted burning or not', () => {
  const v = new NitrousVoice()
  assert.equal(v.next(true, 0, true, false), null, 'she is speaking as the burn lights')
  assert.equal(v.next(true, 100, false, false), null, 'the burn goes on: its moment has passed, the line is not saved up')
  assert.equal(free(v, false, 4000), null)
  // She was last heard at 0: a lighting inside the minute passes in silence and does not use up the visit's line.
  assert.equal(free(v, true, 30_000), null, 'half a minute after her last word')
  assert.equal(free(v, false, 34_000), null)
  assert.equal(free(v, true, NITROUS_VOICE.quietMs - 1), null, 'a moment short of the minute')
  assert.equal(free(v, false, NITROUS_VOICE.quietMs), null)
  assert.equal(free(v, true, NITROUS_VOICE.quietMs + 100), NITROUS_VOICE.line, 'a minute of quiet: said, for the first and only time')
  // The minute counts from the last reading that heard her, with no burn at all.
  const w = new NitrousVoice()
  assert.equal(free(w, false, 0), null)
  for (let t = 10_000; t <= 14_000; t += 100) assert.equal(w.next(false, t, true, false), null, 'she answers a question, the car standing')
  assert.equal(free(w, true, 14_000 + NITROUS_VOICE.quietMs - 100), null)
  assert.equal(free(w, false, 14_000 + NITROUS_VOICE.quietMs), null)
  assert.equal(free(w, true, 14_000 + NITROUS_VOICE.quietMs + 100), NITROUS_VOICE.line)
  assert.ok(NITROUS_VOICE.quietMs >= 60_000, 'her unasked lines come at most one a minute')
})

test('never in the first walk, a conversation or over a card that asks something; a missed line is not saved up', () => {
  const v = new NitrousVoice()
  assert.equal(v.next(true, 0, false, true), null, 'hushed as the burn lights')
  assert.equal(v.next(true, 100, false, false), null, 'the hush ends while it still burns: not said late')
  assert.equal(free(v, false, 4000), null)
  assert.equal(v.next(true, 5000, false, true), null, 'hushed again')
  assert.equal(free(v, false, 9000), null)
  assert.equal(free(v, true, 10_000), NITROUS_VOICE.line, 'the first lighting at which she is free: the missed ones did not use up the visit\'s line')
  assert.equal(free(v, false, 14_000), null)
  assert.equal(free(v, true, 400_000), null, 'and that was the once')
})

test('a broken clock says nothing; only true is a burn, and only false is a free mouth', () => {
  const w = new NitrousVoice()
  assert.equal(free(w, true, Number.NaN), null)
  assert.equal(free(w, false, 10), null)
  assert.equal(w.next(false, Number.POSITIVE_INFINITY, true, false), null, 'heard at no time: starts no minute')
  assert.equal(free(w, true, 20), NITROUS_VOICE.line)
  const x = new NitrousVoice()
  assert.equal(free(x, undefined as unknown as boolean, 0), null)
  assert.equal(free(x, 1 as unknown as boolean, 10), null)
  assert.equal(x.next(true, 20, undefined as unknown as boolean, false), null, 'not known to be silent')
  assert.equal(free(x, false, 30), null)
  assert.equal(x.next(true, 40, false, undefined as unknown as boolean), null, 'not known to be unhushed')
  assert.equal(free(x, false, 50), null)
  assert.equal(free(x, true, 60), NITROUS_VOICE.line)
})

test('the line is the page\'s own plain words: no maker\'s name, nothing borrowed', () => {
  assert.equal(NITROUS_VOICE.line, 'Nitrous system online.')
  assert.doesNotMatch(NITROUS_VOICE.line, /\bN\.?O\.?S\b/i, 'the three letters are a maker\'s registered name')
  assert.ok(Object.isFrozen(NITROUS_VOICE))
})

test('wiring: one voice for the page\'s life, asked at each HUD reading by the frame\'s real clock, hushed by the walk and the asking cards, said through Sloane\'s speaker and shown as a toast', () => {
  const app = readFileSync(new URL('../App.tsx', import.meta.url), 'utf8')
  assert.match(app, /import \{ NitrousVoice \} from '\.\/07_Execute_Actions\/nitrousVoice\.ts'/)
  // Outside every component and effect, so a city built again in the same visit does not say it again.
  assert.match(app, /^const nitrousVoice = new NitrousVoice\(\)$/m, 'at the module\'s own level')
  assert.equal((app.match(/new NitrousVoice\(\)/g) ?? []).length, 1, 'one voice a visit')
  assert.match(app, /const lit = nitrousVoice\.next\(s\.customer\.nitrous\?\.burning === true, now, speaker\.speaking, talkingRef\.current \|\| nitrousHushRef\.current\)\n\s+if \(lit\) \{ void speaker\.speak\(lit\); engine\.toast\('Sloane', lit\) \}/)
  // `now` is the frame's own timestamp, real milliseconds: the city's clock runs slow on a slow device.
  const loop = app.indexOf('const loop = (now: number) => {')
  const ask = app.indexOf('nitrousVoice.next(')
  assert.ok(loop > 0 && ask > loop && app.indexOf('const loop = (now: number) => {', loop + 1) === -1, 'asked inside the one frame loop')
  assert.doesNotMatch(app.slice(loop, ask), /\b(?:const|let) now\b/, 'the loop\'s own `now`, not a clock made inside it')
  assert.match(app, /raf = requestAnimationFrame\(loop\)/)
  // The first walk, a city action waiting for its Allow, her own card, and the sound check.
  assert.match(app, /const nitrousHushRef = useRef\(false\)\n\s+useEffect\(\(\) => \{ nitrousHushRef\.current = walking \|\| act !== null \|\| sloaneOpen \|\| soundCheck \}, \[walking, act, sloaneOpen, soundCheck\]\)/)
  assert.match(app, /const walking = walk && !fw\.passed\n/)
  // The engine knows nothing of the line: the valve, the tank and the burn are the realm's, the words the page's.
  for (const f of ['./engine.ts', './simCore.ts', './vehicles.ts', './carRig.ts']) assert.doesNotMatch(readFileSync(new URL(f, import.meta.url), 'utf8'), /nitrousVoice|NITROUS_VOICE/, f)
})
