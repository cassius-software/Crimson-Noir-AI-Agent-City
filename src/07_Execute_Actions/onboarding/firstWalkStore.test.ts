// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the evidence for the first walk's switch and memory: on for a first run of the city
 * shell and off once passed; `?tutorial=0` off and `?tutorial=1` on whatever was saved; never in the console shell;
 * off on the expert path; the default in one constant; a pass kept under the package id and read back whole, a
 * damaged or foreign record read as none, and a store that throws read as none.
 * What breaks if it is removed? A visitor could be locked into the walk on every visit, or never see it.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { FIRST_WALK_DEFAULT, FIRST_WALK_KEY, FIRST_WALK_STEPS_KEY, clearFirstWalk, clearWalkSteps, loadFirstWalk, loadWalkLeft, loadWalkSteps, needsFirstWalk, saveFirstWalkPassed, saveWalkSteps } from './firstWalkStore.ts'
import type { KeyStore } from './script.ts'

function memory(): KeyStore & { map: Map<string, string> } {
  const map = new Map<string, string>()
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => { map.set(k, v) }, removeItem: (k) => { map.delete(k) } }
}
const q = (s: string) => new URLSearchParams(s)
const passed = { v: 1 as const, passed: true as const, at: 1 }

test('on for a first run, off once passed, and the URL knobs: tutorial, onboarding, boot', () => {
  assert.equal(FIRST_WALK_DEFAULT, true, 'mandatory on a first run, as the brief asks (this one constant makes it opt-in)')
  assert.equal(needsFirstWalk(q(''), null, true), true)
  assert.equal(needsFirstWalk(q(''), passed, true), false)
  assert.equal(needsFirstWalk(q(''), null), FIRST_WALK_DEFAULT)
  assert.equal(needsFirstWalk(q('tutorial=0'), null, true), false)
  assert.equal(needsFirstWalk(q('tutorial=off'), null, true), false)
  assert.equal(needsFirstWalk(q('tutorial=1'), passed), true, 'again, after a pass')
  assert.equal(needsFirstWalk(q('tutorial=on'), passed), true)
  assert.equal(needsFirstWalk(q('boot=tty'), null, true), false, 'no city in the console shell')
  assert.equal(needsFirstWalk(q('boot=tty&tutorial=1'), null, true), false)
  assert.equal(needsFirstWalk(q('onboarding=0'), null, true), false, 'the expert path: the smoke, the harnesses, a developer')
  assert.equal(needsFirstWalk(q('onboarding=off'), null, true), false)
  assert.equal(needsFirstWalk(q('onboarding=0&tutorial=1'), null, true), true, 'asked for outright, it shows on the expert path too')
  assert.equal(needsFirstWalk(q('onboarding=1'), passed, true), false, 'seeing the onboarding again is not the walk again')
  assert.equal(needsFirstWalk(q('tutorial=maybe'), null, true), true, 'an unknown value is no knob')
  // The default in one place: off, the walk is opt-in.
  assert.equal(needsFirstWalk(q(''), null, false), false)
  assert.equal(needsFirstWalk(q('tutorial=1'), null, false), true)
})

test('a pass is kept under the package id and read back; damaged, foreign or absent records read as none', () => {
  const s = memory()
  assert.equal(loadFirstWalk(s), null)
  saveFirstWalkPassed(1700000000000, s)
  assert.equal(FIRST_WALK_KEY, 'civic-simulation:first-walk:v1')
  assert.deepEqual(JSON.parse(s.map.get(FIRST_WALK_KEY)!), { v: 1, passed: true, at: 1700000000000 })
  assert.deepEqual(loadFirstWalk(s), { v: 1, passed: true, at: 1700000000000 })
  saveFirstWalkPassed(Number.NaN, s)
  assert.deepEqual(loadFirstWalk(s), { v: 1, passed: true, at: 0 })
  clearFirstWalk(s)
  assert.equal(loadFirstWalk(s), null)
  for (const raw of ['', 'true', '{}', '{"v":2,"passed":true}', '{"v":1,"passed":false}', '{"v":1}', 'not json', '['.padEnd(200, 'x')]) {
    s.map.set(FIRST_WALK_KEY, raw)
    assert.equal(loadFirstWalk(s), null, raw)
  }
  assert.equal(loadFirstWalk(null), null)
  const broken: KeyStore = { getItem: () => { throw new Error('denied') }, setItem: () => { throw new Error('denied') }, removeItem: () => { throw new Error('denied') } }
  assert.equal(loadFirstWalk(broken), null)
  assert.doesNotThrow(() => saveFirstWalkPassed(1, broken))
  assert.doesNotThrow(() => clearFirstWalk(broken))
})

test('the steps done so far are kept for a reload, read back in order, cleared by the pass; damaged or foreign records read as none', () => {
  const s = memory()
  assert.deepEqual([...loadWalkSteps(s)], [])
  assert.equal(FIRST_WALK_STEPS_KEY, 'civic-simulation:first-walk:steps:v1')
  saveWalkSteps(['move', 'run', 'ping'], s)
  assert.deepEqual(JSON.parse(s.map.get(FIRST_WALK_STEPS_KEY)!), { v: 1, done: ['move', 'run', 'ping'] })
  assert.deepEqual([...loadWalkSteps(s)], ['move', 'run', 'ping'])
  saveWalkSteps(new Set(['move', 'run', 'ping', 'voice']), s)
  assert.deepEqual([...loadWalkSteps(s)], ['move', 'run', 'ping', 'voice'])
  saveWalkSteps([], s)
  assert.equal(s.map.has(FIRST_WALK_STEPS_KEY), false, 'nothing done: no record')
  // The steps passed by choice (rain mode, ghost view) ride in the same record, only when there are some.
  saveWalkSteps(['move', 'run'], s, ['rain'])
  assert.deepEqual(JSON.parse(s.map.get(FIRST_WALK_STEPS_KEY)!), { v: 1, done: ['move', 'run'], left: ['rain'] })
  assert.deepEqual([...loadWalkLeft(s)], ['rain'])
  assert.deepEqual([...loadWalkSteps(s)], ['move', 'run'])
  saveWalkSteps([], s, ['rain'])
  assert.deepEqual([...loadWalkLeft(s)], ['rain'], 'a pass alone is still kept')
  saveWalkSteps(['move'], s)
  assert.deepEqual([...loadWalkLeft(s)], [], 'none passed: none read back')
  s.map.set(FIRST_WALK_STEPS_KEY, JSON.stringify({ v: 1, done: [], left: ['rain', 'Ghost', 9, 'rain'] }))
  assert.deepEqual([...loadWalkLeft(s)], ['rain'])
  s.map.set(FIRST_WALK_STEPS_KEY, JSON.stringify({ v: 1, left: ['rain'] }))
  assert.deepEqual([...loadWalkLeft(s)], [], 'not a record of ours without its done list')
  assert.deepEqual([...loadWalkLeft(null)], [])
  saveWalkSteps([], s)
  // The pass keeps the pass and drops the steps; clearing the pass clears both.
  saveWalkSteps(['move'], s)
  saveFirstWalkPassed(5, s)
  assert.equal(s.map.has(FIRST_WALK_STEPS_KEY), false)
  saveWalkSteps(['move'], s)
  clearFirstWalk(s)
  assert.equal(s.map.has(FIRST_WALK_STEPS_KEY), false)
  // Only short lower-case words, no repeats, at most 32, from a record of ours.
  s.map.set(FIRST_WALK_STEPS_KEY, JSON.stringify({ v: 1, done: ['move', 'move', 'Run', '<b>', 7, null, 'ghost', 'x'.repeat(17)] }))
  assert.deepEqual([...loadWalkSteps(s)], ['move', 'ghost'])
  s.map.set(FIRST_WALK_STEPS_KEY, JSON.stringify({ v: 1, done: Array.from({ length: 40 }, (_, i) => `id${String.fromCharCode(97 + (i % 26))}${String.fromCharCode(97 + Math.floor(i / 26))}`) }))
  assert.equal(loadWalkSteps(s).length, 32)
  for (const raw of ['', 'true', '{}', '{"v":2,"done":["move"]}', '{"v":1,"done":"move"}', 'not json', '['.padEnd(2000, 'x')]) {
    s.map.set(FIRST_WALK_STEPS_KEY, raw)
    assert.deepEqual([...loadWalkSteps(s)], [], raw)
  }
  assert.deepEqual([...loadWalkSteps(null)], [])
  const broken: KeyStore = { getItem: () => { throw new Error('denied') }, setItem: () => { throw new Error('denied') }, removeItem: () => { throw new Error('denied') } }
  assert.deepEqual([...loadWalkSteps(broken)], [])
  assert.doesNotThrow(() => saveWalkSteps(['move'], broken))
  assert.doesNotThrow(() => clearWalkSteps(broken))
})
