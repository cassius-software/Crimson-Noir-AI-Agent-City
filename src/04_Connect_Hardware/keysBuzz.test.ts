// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It pins the buzz under a finger on an on-screen key (keysBuzz.ts): how long each kind of
 * press is at each strength, that "off" asks the phone for nothing at all, and that a phone whose browser has no
 * vibration call, refuses it or throws leaves the keys working exactly as before.
 * What breaks if it is removed? A change to the lengths could turn a tick into a rumble, or a browser without the
 * call could throw under every key, and no test would say so.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BUZZ_FLOOR_MS, BUZZ_LEVELS, BUZZ_MS, buzz, buzzLevelOf, buzzMs, type BuzzKind } from './keysBuzz.ts'

const KINDS: readonly BuzzKind[] = ['key', 'mod', 'more', 'step']

test('a buzz is short, grows with the strength, and says which kind of press it was', () => {
  assert.deepEqual([...BUZZ_LEVELS], ['off', 'light', 'medium', 'strong'])
  assert.deepEqual(BUZZ_MS, { light: 10, medium: 18, strong: 30 })
  assert.deepEqual(KINDS.map((k) => buzzMs('medium', k)), [18, 23, 31, 11])
  assert.deepEqual(KINDS.map((k) => buzzMs('light', k)), [10, 13, 17, 6])
  assert.deepEqual(KINDS.map((k) => buzzMs('strong', k)), [30, 39, 51, 18])
  for (const k of KINDS) {
    assert.equal(buzzMs('off', k), 0, `off is no buzz at all for ${k}`)
    assert.ok(buzzMs('light', k) < buzzMs('medium', k) && buzzMs('medium', k) < buzzMs('strong', k), k)
    for (const level of ['light', 'medium', 'strong'] as const) {
      const ms = buzzMs(level, k)
      assert.ok(Number.isInteger(ms) && ms >= BUZZ_FLOOR_MS && ms <= 60, `${level} ${k}: ${ms} ms is a tick, never a rumble`)
    }
  }
  for (const level of ['light', 'medium', 'strong'] as const) {
    assert.ok(buzzMs(level, 'step') < buzzMs(level, 'key'), 'a step of the caret is lighter than a key')
    assert.ok(buzzMs(level, 'key') < buzzMs(level, 'mod'), 'a key that changes the board is felt apart from a letter')
    assert.ok(buzzMs(level, 'mod') < buzzMs(level, 'more'), 'and the held key\'s offer is the longest')
  }
})

test('the strength is read from a word, and anything else is the fallback', () => {
  for (const level of BUZZ_LEVELS) assert.equal(buzzLevelOf(level), level)
  assert.equal(buzzLevelOf(' Strong '), 'medium', 'the page writes the word exactly (access.ts), so nothing is guessed from a near miss')
  assert.equal(buzzLevelOf('OFF', 'light'), 'light')
  assert.equal(buzzLevelOf(undefined), 'medium')
  assert.equal(buzzLevelOf(null), 'medium')
  assert.equal(buzzLevelOf(''), 'medium')
  assert.equal(buzzLevelOf('on'), 'medium')
  assert.equal(buzzLevelOf('hard', 'off'), 'off')
  assert.equal(buzzLevelOf('toString'), 'medium', 'a name every object has is not a strength')
})

test('the phone is asked once a press, never when the buzz is off, and a browser without one changes nothing', () => {
  const asked: unknown[] = []
  const nav = { vibrate: (ms: number | number[]) => { asked.push(ms); return true } }
  assert.equal(buzz(nav, 'medium', 'key'), true)
  assert.equal(buzz(nav, 'strong', 'more'), true)
  assert.deepEqual(asked, [18, 51])
  assert.equal(buzz(nav, 'off', 'key'), false)
  assert.deepEqual(asked, [18, 51], 'off never reaches the phone')
  assert.equal(buzz({}, 'medium', 'key'), false, 'an iPhone has no vibrate at all')
  assert.equal(buzz(null, 'medium', 'key'), false)
  assert.equal(buzz(undefined, 'medium', 'key'), false)
  assert.equal(buzz({ vibrate: () => false }, 'medium', 'key'), false, 'a browser that says no is believed')
  assert.equal(buzz({ vibrate: () => { throw new Error('not allowed') } }, 'medium', 'key'), false, 'and one that throws never breaks a key')
  // The method is called on the navigator itself: a bare call is an "Illegal invocation" in a real browser.
  const strict = { n: 0, vibrate(this: unknown, ms: number | number[]) { if (this !== strict) throw new TypeError('Illegal invocation'); strict.n += Number(ms); return true } }
  assert.equal(buzz(strict, 'light', 'step'), true)
  assert.equal(strict.n, 6)
})
