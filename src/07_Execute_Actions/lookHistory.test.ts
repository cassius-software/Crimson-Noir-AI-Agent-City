// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It holds the wardrobe card's undo (lookHistory.ts) to what the card promises: fifty steps,
 * one per choice and one per drag of a slider, a new change ends what could be done again, the buttons say what they
 * would take back, and a step taken back touches neither what changed since nor a look saved over its place; an agent's
 * steps are theirs alone, under whatever name.
 * What breaks if it is removed? An edit could make one drag thirty steps, or have Undo write over a look saved after it.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { LAYER, LOOK_PRESETS, LOOK_SLOTS, lookFromSeed, lookOptions, lookSize, validateLook, withLookSlot, type Look, type LookBody, type LookSlot } from '../03_Spawn_Agents/look.ts'
import { SavedLooks, type SavedLook } from '../05_Observe_Environment/savedLooks.ts'
import { Roster } from '../08_Swarm/roster.ts'
import {
  BODY_ROWS, HISTORY_STEPS, Histories, LAYER_ROWS, LookHistory, SLIDER_PAUSE, carried, historyKey, putPlace, reworn, sameLook, type HistoryStep,
} from './lookHistory.ts'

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

test('carried: only the rows a step changed go back, and only where they are as it left them: a row changed since stays, in a shop or at the console', () => {
  const after = having(having(BASE, 'hairColour', 11), 'iris', 6)
  assert.deepEqual(carried(after, after, BASE), BASE)
  const back = carried(having(after, 'watch', 2), after, BASE)
  assert.deepEqual([back.hairColour, back.iris, back.watch], [BASE.hairColour, BASE.iris, 2], 'the watch bought since stays on')
  const dyed = carried(having(after, 'hairColour', 13), after, BASE)
  assert.deepEqual([dyed.hairColour, dyed.iris], [13, BASE.iris], 'and so does the dye asked for since, while the eyes go back')
  assert.ok(sameLook(carried(having(BASE, 'hairColour', 13), having(BASE, 'hairColour', 11), BASE), having(BASE, 'hairColour', 13)), 'nothing left to take back')
})

test('carried: a body\'s rows go with the body and an outer layer\'s with the layer, so a coat bought since a preset stays a whole coat', () => {
  // The rows are the ones look.ts gives other options on another body, or under another layer.
  const said = (body: number, layer: number, slot: LookSlot) => JSON.stringify(lookOptions(body as LookBody, slot, layer))
  const bodies = [0, 1, 2, 3], layers = Object.values(LAYER)
  assert.deepEqual([...BODY_ROWS].sort(), ['body', ...LOOK_SLOTS.filter((s) => layers.some((l) => bodies.some((b) => said(b, l, s) !== said(0, l, s))))].sort())
  for (const s of LOOK_SLOTS) if (bodies.some((b) => layers.some((l) => said(b, l, s) !== said(b, LAYER.jacket, s)))) assert.ok(LAYER_ROWS.has(s), s)

  // A preset put on, then a coat bought: taking the preset back leaves the coat as it was bought (camel is no jacket's colour).
  const preset = validateLook({ ...lookFromSeed(8), body: BASE.body, layer: LAYER.jacket, cut: 1, top: 2, topWeave: 3, trim: 2, bottomCut: 0 })!
  const coat = { layer: LAYER.coat, cut: 9, top: 3, topWeave: 5, trim: 1 }
  const back = carried(validateLook({ ...preset, ...coat })!, preset, BASE)
  assert.ok(sameLook(back, { ...BASE, ...coat }))
  // Another body since: its own colours stay, whatever a jacket's step changed. (The jacket's seventh colour is not one of the skirt suit's six.)
  const seventh = having(BASE, 'top', 6), skirt = having(BASE, 'body', 3)
  assert.ok(sameLook(carried(skirt, BASE, seventh), skirt))
  // A step that changed the body goes back with all of its rows, and what is no part of a body and changed since stays.
  const gone = carried(having(skirt, 'watch', 2), skirt, seventh)
  assert.ok(sameLook(gone, having(seventh, 'watch', 2)))

  // Whatever changed since, the look is one of the wardrobe, and every row is either as it is now or as the step had it.
  let moved = 0
  for (let i = 0; i < 3000; i++) {
    const from = lookFromSeed(i), to = lookFromSeed(i * 7 + 1), since = lookFromSeed(i * 13 + 5)
    // Between nothing and everything changed since.
    let worn = from
    for (const [k, s] of LOOK_SLOTS.entries()) if ((i * 31 + k * 17) % 11 < i % 11) worn = withLookSlot(worn, s, since[s]) ?? worn
    const out = carried(worn, from, to)
    assert.ok(validateLook(out))
    for (const s of LOOK_SLOTS) assert.ok(out[s] === worn[s] || out[s] === to[s] || (s === 'top' && out.body !== worn.body && out[s] === lookSize(out.body as LookBody, s) - 1), `${s}, seed ${i}`)
    // Never null inside: a step whose rows all still stand is taken back whole.
    if (sameLook(worn, from)) assert.ok(sameLook(out, to))
    else if (LOOK_SLOTS.some((s) => worn[s] === from[s] && from[s] !== to[s] && !BODY_ROWS.has(s) && !LAYER_ROWS.has(s))) { moved++; assert.ok(!sameLook(out, worn), `seed ${i}`) }
  }
  assert.ok(moved > 2000, `${moved} taken back in part`)
})

test('reworn: an agent goes back to being dressed by the city, and one the city dresses again since stays so', () => {
  const bare = lookFromSeed(41), red = having(bare, 'hairColour', 11)
  assert.equal(reworn(red, red, null, bare), null, 'the first change taken back')
  assert.equal(reworn(null, null, red, bare), red, 'and done again')
  assert.equal(reworn(null, red, bare, bare), null, 'left to the city at the console since')
  assert.ok(sameLook(reworn(having(red, 'watch', 1), red, null, bare)!, having(bare, 'watch', 1)), 'with a watch put on since, the look is still their own')
  const h = new LookHistory()
  h.wore('hair colour', null, red)
  h.wore('as the city dresses them', red, null)
  assert.equal(h.length, 2)
  h.wore('as the city dresses them', null, null)
  assert.equal(h.length, 2, 'left to the city already')
  h.wore('jaw', null, bare, { slider: 'jaw', at: 1000 })
  h.wore('jaw', bare, having(bare, 'jaw', 1), { slider: 'jaw', at: 1100 })
  assert.equal(h.length, 3, 'one drag from the city\'s look is one step')
})

test('Histories: an agent\'s steps follow them through a new name and go when they do, at the console as on the card', () => {
  const roster = new Roster(null)
  const all = new Histories()
  all.follow(roster)
  all.follow(roster)
  roster.add('Ada')
  roster.add('Bo')
  const ada = all.of(Histories.agent('Ada')), bo = all.of(Histories.agent('Bo')), you = all.of('you')
  ada.wore('hair colour', BASE, having(BASE, 'hairColour', 4))
  assert.equal(all.of(Histories.agent('Ada')), ada)
  roster.set('Ada', 'role', 'courier')
  roster.set('Ada', 'name', 'Cleo')
  assert.equal(all.of(Histories.agent('Cleo')), ada, 'renamed')
  assert.equal(all.of(Histories.agent('Cleo')).undoLabel, 'hair colour')
  assert.notEqual(all.of(Histories.agent('Ada')), ada, 'and gone from the old name')
  roster.remove('Cleo')
  roster.add('Cleo')
  assert.equal(all.of(Histories.agent('Cleo')).undoLabel, null, 'another of the same name has nothing of theirs')
  assert.equal(all.of(Histories.agent('Bo')), bo)
  // An agent named you is not the player.
  roster.add('you')
  assert.notEqual(all.of(Histories.agent('you')), you)
  roster.remove('you')
  assert.equal(all.of('you'), you)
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
  const key = (k: string, mods = '', code = '') => historyKey({ key: k, code, ctrlKey: mods.includes('c'), metaKey: mods.includes('m'), shiftKey: mods.includes('s'), altKey: mods.includes('a') })
  assert.deepEqual([key('z', 'c'), key('z', 'm')], ['undo', 'undo'])
  assert.deepEqual([key('Z', 'cs'), key('Z', 'ms'), key('y', 'c')], ['redo', 'redo', 'redo'])
  assert.deepEqual([key('z'), key('Z', 's'), key('z', 'ca'), key('y', 'm'), key('Y', 'cs'), key('x', 'c')], [null, null, null, null, null, null])
  // The letter typed, wherever it stands (a German Z is where an English Y is); a layout with no Latin letters goes by the place.
  assert.deepEqual([key('z', 'c', 'KeyY'), key('y', 'c', 'KeyZ'), key('w', 'c', 'KeyZ')], ['undo', 'redo', null])
  assert.deepEqual([key('я', 'c', 'KeyZ'), key('Я', 'cs', 'KeyZ'), key('н', 'c', 'KeyY'), key('ч', 'c', 'KeyX')], ['undo', 'redo', 'redo', null])
})
