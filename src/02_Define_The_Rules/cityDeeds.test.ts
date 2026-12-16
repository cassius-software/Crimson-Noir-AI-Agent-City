// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It pins the rule for the deeds the city pays by distance (cityDeeds.ts): how far a drive
 * and a walk are, which skill each earns, that a deed is owed exactly when its distance is covered, that a check made
 * starts the count again while a refused one is asked again a short way on and never banked, that a jump adds
 * nothing, and, with the page's keeper behind it, that a long drive pays at the keeper's pace and not in a burst.
 * What breaks if it is removed? A change could make a parked car, a teleport or a refused check pay, or let a long
 * drive bank a run of checks for later, with no test going red.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DEED, DEED_METRES, DEED_RETRY_M, DEED_SKILL, DEED_STEP_MAX_M, DISTANCE_DEEDS, cover, newDeedMeters, settle } from './cityDeeds.ts'
import { OPERATOR_SKILLS, SKILL_REST_MS, SKILL_TITLE, skillIndex } from './progression.ts'
import { createProgress } from '../07_Execute_Actions/progress.ts'

test('the deeds: a drive is 250 m and earns Piloting, a walk is 120 m and earns Architecture and commerce', () => {
  assert.deepEqual([...DISTANCE_DEEDS], ['drive', 'walk'])
  assert.deepEqual(DEED, { drive: 0, walk: 1 })
  assert.deepEqual([...DEED_METRES], [250, 120])
  assert.deepEqual([...DEED_SKILL], ['piloting', 'commerce'])
  assert.deepEqual(DEED_SKILL.map((s) => SKILL_TITLE[skillIndex(s)]), ['Piloting', 'Architecture and commerce'])
  for (const s of DEED_SKILL) assert.ok(OPERATOR_SKILLS.includes(s))
  assert.equal(DEED_METRES.length, DISTANCE_DEEDS.length)
  assert.ok(DEED_RETRY_M > 0 && DEED_METRES.every((m) => DEED_RETRY_M < m), 'a refused deed waits less than a whole deed')
  for (const frozen of [DISTANCE_DEEDS, DEED, DEED_METRES, DEED_SKILL]) assert.ok(Object.isFrozen(frozen))
})

test('cover: owed exactly when the distance is covered, each deed on its own meter', () => {
  const m = newDeedMeters()
  assert.equal(m.length, 2)
  assert.deepEqual([...m], [0, 0])
  // A car at 11 m/s in twentieths of a second: 0.55 m a step.
  let steps = 0
  while (!cover(m, DEED.drive, 0.55)) steps++
  assert.equal(steps + 1, Math.ceil(250 / 0.55), 'the step that reaches 250 m, and none before it')
  assert.equal(m[DEED.drive], 250, 'never past the deed\'s distance')
  assert.equal(m[DEED.walk], 0, 'driving walks nowhere')
  assert.equal(cover(m, DEED.walk, 0.1), false)
  assert.ok(Math.abs(m[DEED.walk] - 0.1) < 1e-12)
  // Still owed until it is settled, however much farther the car goes: one deed, nothing banked.
  for (let i = 0; i < 1000; i++) assert.equal(cover(m, DEED.drive, 0.55), true)
  assert.equal(m[DEED.drive], 250)
})

test('cover: a stretch that is no move adds nothing', () => {
  const m = newDeedMeters()
  for (const bad of [0, -1, -0.001, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, DEED_STEP_MAX_M + 0.001, 1e9]) {
    assert.equal(cover(m, DEED.walk, bad), false, String(bad))
    assert.equal(cover(m, DEED.drive, bad), false, String(bad))
  }
  assert.deepEqual([...m], [0, 0])
  assert.equal(cover(m, DEED.drive, DEED_STEP_MAX_M), false, 'the longest step a move can be still counts')
  assert.equal(m[DEED.drive], DEED_STEP_MAX_M)
  // No such deed: nothing owed, nothing written.
  for (const d of [-1, 2, 99, Number.NaN]) {
    assert.equal(cover(m, d, 1), false)
    settle(m, d, true)
  }
  assert.deepEqual([...m], [DEED_STEP_MAX_M, 0])
})

test('settle: a check made starts again from nothing; a refused one is asked again 20 m on', () => {
  const m = newDeedMeters()
  while (!cover(m, DEED.walk, 1)) { /* walk the 120 m */ }
  settle(m, DEED.walk, true)
  assert.equal(m[DEED.walk], 0)
  let again = 0
  while (!cover(m, DEED.walk, 1)) again++
  assert.equal(again + 1, 120, 'a whole walk to the next')
  settle(m, DEED.walk, false)
  assert.equal(m[DEED.walk], 120 - DEED_RETRY_M)
  let retry = 0
  while (!cover(m, DEED.walk, 1)) retry++
  assert.equal(retry + 1, DEED_RETRY_M, 'asked again 20 m on')
  // Refused over and over, it never grows past the one deed.
  for (let i = 0; i < 50; i++) { settle(m, DEED.walk, false); while (!cover(m, DEED.walk, 1)) { /* 20 m more */ } }
  assert.equal(m[DEED.walk], 120)
  assert.equal(m[DEED.drive], 0)
})

test('with the keeper behind it, a long drive pays at the keeper\'s pace: one check a minute, none banked for later', () => {
  const t = { now: 0 }
  const p = createProgress({ store: null, seed: () => 7, now: () => t.now })
  const m = newDeedMeters()
  const piloting = skillIndex('piloting')
  let made = 0
  const at: number[] = []
  // Ten minutes at 11 m/s, a twentieth of a second a step: 6.6 km, twenty-six drives' worth.
  for (let step = 0; step < 10 * 60 * 20; step++) {
    t.now += 50
    if (!cover(m, DEED.drive, 0.55)) continue
    const check = p.earn(DEED_SKILL[DEED.drive])
    if (check) { made++; at.push(t.now); assert.equal(check.skill, piloting) }
    settle(m, DEED.drive, check !== null)
  }
  assert.equal(made, 10, 'the skill earns again a minute after its last check')
  for (let i = 1; i < at.length; i++) assert.ok(at[i] - at[i - 1] >= SKILL_REST_MS, 'never sooner')
  assert.ok(at[0] <= 23_000, 'the first after the first 250 m')
  // Parked for five minutes, then away again: the next check comes after a short way at most, and only one.
  t.now += 5 * 60_000
  let after = 0
  for (let step = 0; step < 20 * 30; step++) {
    t.now += 50
    if (!cover(m, DEED.drive, 0.55)) continue
    const check = p.earn(DEED_SKILL[DEED.drive])
    if (check) after++
    settle(m, DEED.drive, check !== null)
  }
  assert.equal(after, 1, 'thirty seconds of driving after a long stop pay once')
})
