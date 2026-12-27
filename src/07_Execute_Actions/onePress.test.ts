// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It holds the wardrobe card to its word that a double press on one of a saved look's
 * buttons, on Shuffle or on a section's head is one press (onePress.ts), by a finger, a mouse, a key or a pad, and that
 * every other press is heard: two quick presses of Undo are two steps back.
 * What breaks if it is removed? A second tap could again delete the look that moved up under the finger.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { DOUBLE_PRESS, OnePress, SAME_SPOT, type Spot } from './onePress.ts'

const read = (p: string): string => readFileSync(fileURLToPath(new URL(p, import.meta.url)), 'utf8')
const at = (clientX: number, clientY: number): Spot => ({ clientX, clientY })
/** A whole press of a pointer: down, and its click `held` ms later. Whether each was heard. */
const tap = (p: OnePress, ms: number, name: string | null, spot: Spot, held = 20): [boolean, boolean] => [p.down(ms, spot), p.click(ms + held, name, spot)]

test('a second press where the first was, within half a second, is heard by nothing, whatever stands there by then', () => {
  for (const [what, name] of [['the same button', 'place-2'], ['another look\'s Delete', 'place-3'], ['a name, a colour or bare glass', null]] as const) {
    const p = new OnePress()
    assert.deepEqual(tap(p, 1000, 'place-2', at(300, 400)), [true, true])
    assert.deepEqual(tap(p, 1200, name, at(300, 400)), [false, false], what)
    assert.deepEqual(tap(p, 1300, name, at(300 + SAME_SPOT - 5, 402)), [false, false], `${what}, and a third, a little beside it`)
    // Counted from the press that was heard, so tapping on and on is heard again after half a second.
    assert.deepEqual(tap(p, 1020 + DOUBLE_PRESS, name, at(300, 400)), [true, true], `${what}, half a second on`)
  }
})

test('a second press that is held down longer than the half second is still the second', () => {
  const p = new OnePress()
  tap(p, 0, 'shuffle-hair', at(10, 10))
  assert.deepEqual(tap(p, 400, 'shuffle-hair', at(10, 10), 900), [false, false])
  assert.deepEqual(tap(p, 1400, 'shuffle-hair', at(10, 10)), [true, true])
})

test('a press further off, or after any button that stays as it is, is a press of its own', () => {
  const p = new OnePress()
  tap(p, 0, 'place-0', at(300, 400))
  assert.deepEqual(tap(p, 200, 'place-1', at(300, 400 + SAME_SPOT + 1)), [true, true], 'the next place\'s button')
  // Undo, a slider and a colour have no name: as many presses as there are, each is heard.
  const q = new OnePress()
  for (let k = 0; k < 5; k++) assert.deepEqual(tap(q, 100 * k, null, at(50, 50)), [true, true])
  // Never does a nameless press begin a double one.
  assert.deepEqual(tap(q, 450, 'place-0', at(50, 50)), [true, true])
})

test('a key or a pad has no spot: a second press of the same name is the second, and any other is heard', () => {
  const p = new OnePress()
  assert.equal(p.click(0, 'place-4', null), true, 'Save here')
  assert.equal(p.click(200, 'place-4', null), false, 'Wear, which has the keyboard since')
  assert.equal(p.click(300, 'place-5', null), true, 'another place, gone to since')
  assert.equal(p.click(310, null, null), true)
  assert.equal(p.click(310 + DOUBLE_PRESS, 'place-5', null), true)
  // A finger after a key, and a key after a finger.
  assert.deepEqual(tap(p, 1000, null, at(5, 5)), [true, true])
  assert.deepEqual(tap(p, 2000, 'place-6', at(5, 5)), [true, true])
  assert.equal(p.click(2200, 'place-6', null), false)
})

test('wired: the card asks before anything on it hears a press, and every button that changes what stands under it is named', () => {
  const card = read('./Customizer.tsx')
  assert.ok(card.includes('        onMouseDownCapture={onPress}\n        onClickCapture={onClick}\n'), 'on the card itself, on the way down')
  assert.ok(card.includes('const unheard = (e: PressEvent) => { e.preventDefault(); e.stopPropagation() }'))
  assert.ok(card.includes('if (!press.click(pressedAt(), once, e.detail === 0 ? null : e)) unheard(e)'), 'a click with no pointer has no spot')
  const list = card.slice(card.indexOf('function SavedPlaces('), card.indexOf('function Chevron('))
  assert.ok(list.includes('const once = `place-${slot}`'))
  for (const act of ['save-here', 'wear-kept', 'replace-kept', 'delete-kept']) assert.match(list, new RegExp(`data-action="${act}"\\s+data-once=\\{once\\}`), act)
  assert.match(card, /data-action="shuffle" data-once=\{`shuffle-\$\{section\.name\}`\}/)
  assert.match(card, /data-section-head=\{section\.name\} data-once=\{`section-\$\{section\.name\}`\}/)
  for (const act of ['saved-looks', 'agent-forget', 'agent-new']) assert.ok(card.includes(`data-action="${act}" data-once="${act}"`), act)
  assert.match(card, /if \(visible\) return\n\s*const onAway = \(e: MouseEvent\) => \{ if \(e\.detail > 0\) press\.click\(pressedAt\(\), 'open', e\) \}/, 'and so is what was pressed to open the card')
  // Undo and Redo are pressed as often as there are steps.
  assert.doesNotMatch(card, /data-action=\{way\}[^>]*data-once/)
})
