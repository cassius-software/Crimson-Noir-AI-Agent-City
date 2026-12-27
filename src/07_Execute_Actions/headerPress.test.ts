// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It holds the rule for a phone header's click (headerPress.ts) to its cases: a tap or a
 * click that began on the header's button opens the progress card, however long it was held; the click of a tap that
 * only woke the resting header does not, nor does a stale press lend itself to a later click; a click with no pointer
 * behind it (a key, a switch, a screen reader) always counts; and the grace after a lift is shorter than the time a
 * pressed header stays lit, so the two can never meet.
 * What breaks if it is removed? The rule can drift either way unseen: the tap that wakes a resting header opens the
 * card over the city, or a plain tap on the lit header stops opening it.
 * Run: node --test src/07_Execute_Actions/headerPress.test.ts
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { HEADER_CLICK_GRACE_MS, noHeaderPress, ownHeaderClick } from './headerPress.ts'

test('a tap or a click that began on the button is its own', () => {
  // A finger: down, up a moment later, the click right behind it.
  assert.equal(ownHeaderClick({ downAt: 1000, endAt: 1080 }, 1085, 1), true)
  // A mouse: the release and the click carry the same stamp.
  assert.equal(ownHeaderClick({ downAt: 1000, endAt: 1090 }, 1090, 1), true)
  // A long hold is still a press of the button: the click follows the lift, however late the lift.
  assert.equal(ownHeaderClick({ downAt: 1000, endAt: 4000 }, 4010, 1), true)
  // The lift not heard yet (the stamps of an earlier press are older than this one's down): the pointer is still there.
  assert.equal(ownHeaderClick({ downAt: 5000, endAt: 1080 }, 5100, 1), true)
  // A double click counts itself twice.
  assert.equal(ownHeaderClick({ downAt: 1000, endAt: 1050 }, 1055, 2), true)
})

test('the click of a tap that only woke the resting header is not', () => {
  // No pointer ever went down on the button: the press began on the city under the resting header.
  assert.equal(ownHeaderClick(noHeaderPress(), 1085, 1), false)
  // An earlier press that slid off the button and ended long ago lends nothing to a later click.
  assert.equal(ownHeaderClick({ downAt: 1000, endAt: 1300 }, 1300 + HEADER_CLICK_GRACE_MS + 1, 1), false)
  assert.equal(ownHeaderClick({ downAt: 1000, endAt: 1300 }, 9000, 1), false)
  // Within the grace it is that press's own click (the browser sends it a frame or two behind the lift).
  assert.equal(ownHeaderClick({ downAt: 1000, endAt: 1300 }, 1300 + HEADER_CLICK_GRACE_MS, 1), true)
})

test('a click with no pointer behind it always counts: a key, a switch, a screen reader', () => {
  assert.equal(ownHeaderClick(noHeaderPress(), 50, 0), true)
  assert.equal(ownHeaderClick({ downAt: 1000, endAt: 1300 }, 9000, 0), true)
})

test('the grace is shorter than the time a pressed header stays lit, so a stale press can never meet a waking tap', async () => {
  // A press on the lit button keeps the header lit (and the button pressable) for FADE.touchLingerMs after the lift:
  // a tap that finds the header at rest again comes later than that, so later than the grace.
  const { FADE } = await import('./idleFade.ts')
  assert.ok(HEADER_CLICK_GRACE_MS < FADE.touchLingerMs)
})
