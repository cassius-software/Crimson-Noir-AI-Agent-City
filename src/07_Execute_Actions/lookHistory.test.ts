// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It holds the wardrobe card's undo (lookHistory.ts) to what the card promises: fifty steps,
 * one per choice and one per drag of a slider, a new change ends what could be done again, the buttons say what they
 * would take back, and a step taken back touches neither what changed since nor a look saved over its place.
 * What breaks if it is removed? An edit could make one drag thirty steps, or have Undo write over a look saved after it.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { LOOK_PRESETS, lookFromSeed, validateLook, withLookSlot, type Look, type LookSlot } from '../03_Spawn_Agents/look.ts'
import { SavedLooks, type SavedLook } from '../05_Observe_Environment/savedLooks.ts'
import { HISTORY_STEPS, LookHistory, SLIDER_PAUSE, carried, historyKey, putPlace, sameLook, type HistoryStep } from './lookHistory.ts'

const BASE = LOOK_PRESETS[0].look
const having = (look: Look, slot: LookSlot, value: number): Look => {
  const next = withLookSlot(look, slot, value)
  assert.ok(next, `${slot} ${value}`)
  return next
}
const yes = () => true

test('a step is taken back and done again, its label on the button; a new change ends what could be done again', () => {
  const h = new LookHistory()
  assert.equal(h.undoLabel, null)
  assert.equal(h.undo(yes), null)
  assert.equal(h.redo(yes), null)
  const a = having(BASE, 'hairColour', 4), b = having(a, 'iris', 6)
  h.wore('hair colour', BASE, a)
  h.wore('eye colour', a, b)
  assert.equal(h.undoLabel, 'eye colour')
  assert.equal(h.redoLabel, null)
  const seen: HistoryStep[] = []
  const step = h.undo((s) => { seen.push(s); return true })
  assert.ok(step?.kind === 'look' && step === seen[0])
  assert.deepEqual([step.before, step.after], [a, b])
  assert.deepEqual([h.undoLabel, h.redoLabel], ['hair colour', 'eye colour'])
  assert.equal(h.redo(yes), step)
  assert.deepEqual([h.undoLabel, h.redoLabel], ['eye colour', null])
  h.undo(yes)
  h.wore('blush', a, having(a, 'blush', 2))
  assert.deepEqual([h.undoLabel, h.redoLabel], ['blush', null], 'the eye colour can no longer be done again')
  h.wore('blush', a, { ...a })
  assert.equal(h.length, 2, 'the option already worn, pressed again, is no step')
})

test('fifty steps: the oldest goes first', () => {
  const h = new LookHistory()
  for (let i = 0; i < HISTORY_STEPS + 7; i++) h.wore(`step ${i}`, lookFromSeed(i), lookFromSeed(i + 1))
  assert.equal(HISTORY_STEPS, 50)
  assert.equal(h.length, HISTORY_STEPS)
  let last = ''
  for (let step = h.undo(yes); step; step = h.undo(yes)) last = step.label
  assert.equal(last, 'step 7')
})

test('one slider moved again within 0.6 s is one step; after a pause, by another slider, or after an undo it is a new one; slid back to where it was, none', () => {
  const at = (v: number) => having(BASE, 'jaw', v)
  const h = new LookHistory()
  const start = BASE.jaw
  h.wore('jaw', BASE, at(start + 1), { slider: 'jaw', at: 1000 })
  h.wore('jaw', at(start + 1), at(start + 2), { slider: 'jaw', at: 1000 + SLIDER_PAUSE })
  h.wore('jaw', at(start + 2), at(start + 3), { slider: 'jaw', at: 1000 + 2 * SLIDER_PAUSE })
  assert.equal(h.length, 1, 'a long drag is one step: each move is measured from the last')
  const drag = h.undo(yes)
  assert.ok(drag?.kind === 'look')
  assert.deepEqual([drag.before, drag.after], [BASE, at(start + 3)])
  h.wore('jaw', BASE, at(start + 1), { slider: 'jaw', at: 1000 + 2 * SLIDER_PAUSE + 1 })
  assert.deepEqual([h.length, h.redoLabel], [1, null])
  h.wore('jaw', at(start + 1), at(start + 2), { slider: 'jaw', at: 9000 })
  assert.equal(h.length, 2, 'after a pause')
  h.wore('chin', at(start + 2), having(at(start + 2), 'chin', 1), { slider: 'chin', at: 9100 })
  assert.equal(h.length, 3, 'another slider')
  h.wore('chin', having(at(start + 2), 'chin', 1), at(start + 2), { slider: 'chin', at: 9200 })
  assert.equal(h.length, 2, 'slid back')
  // Two presses of one row of options are two steps however quick: only a slider is dragged.
  h.wore('blush', BASE, having(BASE, 'blush', 1), { at: 9300 })
  h.wore('blush', having(BASE, 'blush', 1), having(BASE, 'blush', 2), { at: 9301 })
  assert.equal(h.length, 4)
})

test('a step that cannot be taken back is dropped, and the one before it is next', () => {
  const h = new LookHistory()
  const kept: SavedLook = { name: 'look 1', look: BASE }
  h.wore('reset', BASE, lookFromSeed(2))
  h.placed('delete look 1', 0, kept, null)
  assert.equal(h.undo(() => false)?.label, 'delete look 1')
  assert.deepEqual([h.undoLabel, h.redoLabel], ['reset', null])
})

test('the saved look last worn or saved is remembered, and goes back with the step that changed it', () => {
  const h = new LookHistory()
  const a = lookFromSeed(1), b = lookFromSeed(2)
  h.wore('wear look 1', BASE, a, { mark: a })
  assert.equal(h.mark, a)
  h.wore('hair colour', a, having(a, 'blush', 3))
  assert.equal(h.mark, a, 'another change leaves it: the card says "changed"')
  h.wore('wear look 2', having(a, 'blush', 3), b, { mark: b })
  h.undo(yes)
  assert.equal(h.mark, a)
  h.undo(yes)
  h.undo(yes)
  assert.equal(h.mark, null)
  h.redo(yes)
  assert.equal(h.mark, a)
  h.wore('wear look 2', b, b, { mark: b })
  assert.equal(h.mark, b, 'wearing the look one already has on marks it, with no step')
})

test('carried: only the rows a step changed go back, so what changed since stays; a pair that does not fit goes back whole', () => {
  const after = having(BASE, 'hairColour', 11)
  assert.deepEqual(carried(after, after, BASE), BASE)
  const since = having(after, 'watch', 2)
  const back = carried(since, after, BASE)
  assert.equal(back.hairColour, BASE.hairColour)
  assert.equal(back.watch, 2, 'the watch bought since stays on')
  // The jacket's seventh colour is not a colour of the skirt suit's six.
  const seventh = having(BASE, 'top', 6)
  const skirt = having(BASE, 'body', 3)
  const whole = carried(skirt, BASE, seventh)
  assert.ok(validateLook(whole))
  assert.ok(sameLook(whole, seventh))
})

test('putPlace: puts a kept look back, empties a place, gives a name back; never over a look put there since', () => {
  const saved = new SavedLooks(null)
  const slot = saved.save(BASE, 'monday')
  const was = saved.slots()[slot]!
  saved.remove(slot)
  assert.equal(putPlace(saved, slot, null, was), null)
  assert.deepEqual(saved.slots()[slot], was)
  saved.rename(slot, 'friday')
  const now = saved.slots()[slot]!
  assert.equal(putPlace(saved, slot, now, was), null)
  assert.equal(saved.slots()[slot]!.name, 'monday')
  assert.equal(putPlace(saved, slot, was, null), null)
  assert.equal(saved.slots()[slot], null)
  // Deleted here, and since then another look was saved in the same place.
  saved.save(lookFromSeed(9), 'sunday', slot)
  assert.equal(putPlace(saved, slot, null, was), 'Place 1 has changed since, so it stays as it is.')
  assert.equal(saved.slots()[slot]!.name, 'sunday')
  // Its name was given to another place since: the store's own reason, and nothing written.
  saved.save(BASE, 'monday', 3)
  saved.remove(slot)
  assert.match(putPlace(saved, slot, null, was) ?? '', /^There is already a look named 'monday'\.$/)
  assert.equal(saved.slots()[slot], null)
})

test('the keys: Ctrl+Z and Cmd+Z undo; Ctrl+Shift+Z, Cmd+Shift+Z and Ctrl+Y redo; nothing else', () => {
  const key = (k: string, mods = '') => historyKey({ key: k, ctrlKey: mods.includes('c'), metaKey: mods.includes('m'), shiftKey: mods.includes('s'), altKey: mods.includes('a') })
  assert.deepEqual([key('z', 'c'), key('z', 'm')], ['undo', 'undo'])
  assert.deepEqual([key('Z', 'cs'), key('Z', 'ms'), key('y', 'c')], ['redo', 'redo', 'redo'])
  assert.deepEqual([key('z'), key('Z', 's'), key('z', 'ca'), key('y', 'm'), key('Y', 'cs'), key('x', 'c')], [null, null, null, null, null, null])
})
