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
import {
  LAYER, LOOK_GARMENTS, LOOK_PRESETS, LOOK_SECTIONS, LOOK_SLOTS, lookFromSeed, lookOptions, lookSize, validateLook, withGarment, withLookSlot,
  type Look, type LookBody, type LookSlot,
} from '../03_Spawn_Agents/look.ts'
import { SavedLooks, type SavedLook } from '../05_Observe_Environment/savedLooks.ts'
import { Roster } from '../08_Swarm/roster.ts'
import {
  BODY_ROWS, GARMENT_ROWS, HISTORY_STEPS, Histories, LookHistory, SLIDER_PAUSE, asItWent, carried, historyKey, putPlace, reworn, sameLook, sameWorn,
  type HistoryStep, type Worn, type WornStep,
} from './lookHistory.ts'
import { fitLook, heldBy, holding, shuffleLocked, type Owns } from './lookLock.ts'
import { CATALOGUE, onSale, wearItem } from './storeCatalog.ts'

const BASE = LOOK_PRESETS[0].look
const having = (look: Look, slot: LookSlot, value: number): Look => {
  const next = withLookSlot(look, slot, value)
  assert.ok(next, `${slot} ${value}`)
  return next
}
/** Taken back, or done again, just as it was. */
const yes = (s: HistoryStep) => s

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
  const step = h.undo((s) => { seen.push(s); return s })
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
  assert.equal(h.undo(() => null)?.label, 'delete look 1')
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

test('carried: a body\'s rows go with the body and an outer garment\'s together, so a coat bought since a preset stays a whole coat', () => {
  // The rows are the ones look.ts gives other options on another body, or under another layer.
  const said = (body: number, layer: number, slot: LookSlot) => JSON.stringify(lookOptions(body as LookBody, slot, layer))
  const bodies = [0, 1, 2, 3], layers = Object.values(LAYER)
  assert.deepEqual([...BODY_ROWS].sort(), ['body', ...LOOK_SLOTS.filter((s) => layers.some((l) => bodies.some((b) => said(b, l, s) !== said(0, l, s))))].sort())
  for (const s of LOOK_SLOTS) if (bodies.some((b) => layers.some((l) => said(b, l, s) !== said(b, LAYER.jacket, s)))) assert.ok(GARMENT_ROWS.has(s), s)

  // A preset put on, then a coat bought: taking the preset back leaves the coat as it was bought (camel is no jacket's colour).
  const preset = validateLook({ ...lookFromSeed(8), body: BASE.body, layer: LAYER.jacket, cut: 1, top: 2, topWeave: 3, trim: 2, bottomCut: 0 })!
  const coat = { layer: LAYER.coat, cut: 9, top: 3, topWeave: 5, trim: 1 }
  const back = carried(validateLook({ ...preset, ...coat })!, preset, BASE)
  assert.ok(sameLook(back, { ...BASE, ...coat }))
  // The other way about: a coat put on by a step and changed since is that coat no more, and stays whole; one still as the
  // step left it goes, and a trim bought for it since stays, since a trim is a piece of its own.
  const plain = validateLook({ ...lookFromSeed(8), layer: LAYER.jacket, cut: 0, top: 1, topWeave: 0, trim: 0 })!
  const trench = withGarment(plain, 'belted trench coat')!
  assert.equal(trench.layer, LAYER.coat)
  assert.ok(sameLook(carried(having(trench, 'trim', 3), trench, plain), having(plain, 'trim', 3)))
  const camel = having(trench, 'top', 3)
  assert.ok(sameLook(carried(camel, trench, plain), camel), 'a camel coat bought since')
  assert.ok(sameLook(carried(having(camel, 'watch', 2), having(trench, 'watch', 2), plain), having(camel, 'watch', plain.watch)), 'stays on while the rest of the step goes back')
  // Taken off since by its layer alone, the rest of what the step changed goes back too.
  assert.ok(sameLook(carried(having(trench, 'layer', LAYER.jacket), trench, plain), plain))
  // The coat a step took off comes back whole, or not at all where another garment was asked for since.
  assert.ok(sameLook(carried(plain, plain, trench), trench))
  const blazer = having(having(plain, 'cut', 4), 'topWeave', 2)
  assert.ok(sameLook(carried(blazer, plain, trench), blazer))
  // Between two coats, or two jackets, a row is a row.
  assert.ok(sameLook(carried(having(camel, 'cut', 12), camel, trench), having(trench, 'cut', 12)))
  // The top's number is a colour of its cloth: a coat's dye taken back is no jacket's, once the coat is off; a jacket dyed
  // since goes with the body whose jackets it is dyed from; and a coat dyed since keeps its dye, one list on every body.
  const off = having(camel, 'layer', LAYER.jacket)
  assert.ok(sameLook(carried(off, camel, trench), off))
  const onSkirt = having(plain, 'body', 3)
  assert.ok(sameLook(carried(having(onSkirt, 'top', 4), onSkirt, plain), plain))
  const coatOnSkirt = having(trench, 'body', 3)
  assert.ok(sameLook(carried(having(coatOnSkirt, 'top', 4), coatOnSkirt, trench), having(trench, 'top', 4)))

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
    // A coat never keeps a jacket's cut, or a jacket a coat's: from one to the other, the garment goes whole.
    if ((out.layer === LAYER.coat) !== (worn.layer === LAYER.coat)) for (const s of GARMENT_ROWS) assert.equal(out[s], to[s], `${s}, seed ${i}`)
    // Never null inside: a step whose rows all still stand is taken back whole.
    if (sameLook(worn, from)) assert.ok(sameLook(out, to))
    else if (LOOK_SLOTS.some((s) => worn[s] === from[s] && from[s] !== to[s] && !BODY_ROWS.has(s) && !GARMENT_ROWS.has(s))) { moved++; assert.ok(!sameLook(out, worn), `seed ${i}`) }
  }
  assert.ok(moved > 2000, `${moved} taken back in part`)
})

test('reworn: an agent goes back to being dressed by the city, one the city dresses again since stays so, and one hired since keeps the look they had', () => {
  const bare = lookFromSeed(41), red = having(bare, 'hairColour', 11)
  const step = (before: Worn, after: Worn, then: Look | null = bare): WornStep => ({ kind: 'look', label: 'x', before, after, bare: then, slider: null, at: 0, markBefore: null, markAfter: null })
  const first = step(null, red)
  assert.equal(reworn('undo', first, red, bare), null, 'the first change taken back')
  assert.equal(reworn('redo', first, null, bare), red, 'and done again')
  assert.equal(reworn('undo', step(bare, red), null, bare), null, 'left to the city at the console since')
  assert.ok(sameLook(reworn('undo', first, having(red, 'watch', 1), bare)!, having(bare, 'watch', 1)), 'with a watch put on since, the look is still their own')
  // Hired since: the city's own look for them is now that of the pedestrian who came over.
  const hired = lookFromSeed(17)
  assert.ok(sameLook(reworn('undo', first, red, hired)!, bare), 'only the hair goes back')
  assert.ok(sameLook(reworn('undo', first, having(red, 'watch', 1), hired)!, having(bare, 'watch', 1)))
  const left = step(red, null)
  assert.equal(reworn('undo', left, null, hired), red, 'the look they were given comes back')
  assert.equal(reworn('redo', left, red, hired), null, 'and to be dressed by the city again is still that')
  assert.ok(sameLook(reworn('undo', left, bare, hired)!, red), 'after a first change since was taken back to the look the city gave then')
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

test('done again after it was taken back, a step comes to the very look it was taken back from, with what the shops hold and what was bought in between', () => {
  // A coat never bought, a preset over it, and the card opened again: the coat stays in the shop, and the suit comes back whole.
  const nothing: Owns = () => false
  const coated = validateLook({ ...lookFromSeed(3), body: 2, layer: LAYER.coat, top: 3, cut: 9, topWeave: 1, trim: 0 })!
  const suit = LOOK_PRESETS.find((p) => p.name === 'navy suit')!.look
  const h = new LookHistory()
  const worn = fitLook(suit, coated, coated, nothing).look
  h.wore('navy suit preset', coated, worn)
  let look = worn
  const go = (way: 'undo' | 'redo') => h[way]((s) => {
    assert.ok(s.kind === 'look')
    const was = look
    look = fitLook(reworn(way, s, look, coated)!, look, worn, nothing).look
    return sameLook(was, look) ? null : asItWent(way, s, was, look)
  })
  go('undo')
  assert.notEqual(look.layer, LAYER.coat, 'nobody bought it')
  go('redo')
  assert.ok(sameLook(look, worn))
  assert.equal(h.undoLabel, 'navy suit preset')

  // The same in a thousand games with the card, its shops and its door, played at random.
  let seed = 7, back = 0, bought = 0
  const rnd = (n: number): number => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return Math.floor((seed / 4294967296) * n) }
  const lines = CATALOGUE.filter((i) => i.kind === 'wear' && onSale(i))
  const drawn = LOOK_SECTIONS.filter((s) => s.shuffle)
  for (let game = 0; game < 1000; game++) {
    const owned = new Set<number>(), owns: Owns = (i) => owned.has(i.id)
    const g = new LookHistory(), start = lookFromSeed(rnd(100000)), at = new Map<string, number>()
    let now = 0, on = start, kept = start
    /** The coats and trims bought: when, and the rows the purchase changed. */
    const goods: { at: number; rows: [LookSlot, number][] }[] = []
    const wear = (next: Look | null) => {
      if (!next || heldBy(next, kept, owns)) return
      g.wore(String(++now), on, next)
      at.set(String(now), now)
      on = next
    }
    const step = (way: 'undo' | 'redo') => {
      const was = on
      const s = g[way]((x) => {
        assert.ok(x.kind === 'look')
        on = fitLook(reworn(way, x, was, start)!, was, kept, owns).look
        return sameWorn(was, on) ? null : asItWent(way, x, was, on)
      })
      if (!s) return false
      back++
      assert.equal(holding(on, kept, owns).length, 0, `game ${game}: ${way} wears nothing a shop holds`)
      for (const b of goods) if (b.at > at.get(s.label)! && b.rows.every(([r, v]) => was[r] === v)) assert.ok(b.rows.every(([r, v]) => on[r] === v), `game ${game}: ${way} takes off what was bought since`)
      at.set(s.label, ++now)
      return !sameLook(was, on)
    }
    for (let k = 0; k < 14; k++) {
      const r = rnd(12)
      if (r < 4) { const slot = LOOK_SLOTS[rnd(LOOK_SLOTS.length)]; wear(withLookSlot(on, slot, rnd(lookOptions(on.body as LookBody, slot, on.layer).length))) }
      else if (r < 6) wear(withGarment(on, LOOK_GARMENTS[rnd(LOOK_GARMENTS.length)].name))
      else if (r < 7) wear(fitLook(LOOK_PRESETS[rnd(LOOK_PRESETS.length)].look, on, kept, owns).look)
      else if (r < 8) wear(fitLook(shuffleLocked(on, drawn[rnd(drawn.length)].name, rnd(1e6), kept, owns)!, on, kept, owns).look)
      else if (r < 9) {
        const line = lines[rnd(lines.length)], next = wearItem(on, line)
        if (!next) continue
        const rows = LOOK_SLOTS.filter((s) => on[s] !== next[s]).map((s): [LookSlot, number] => [s, next[s]])
        if (rows.length > 0 && rows.every(([s]) => GARMENT_ROWS.has(s) || s === 'trim')) { bought++; goods.push({ at: ++now, rows }) }
        owned.add(line.id)
        on = kept = next
      } else if (r < 10) kept = on
      else {
        const way = rnd(3) ? 'undo' : 'redo', was = on
        if (!step(way) || rnd(2) === 0) continue
        step(way === 'undo' ? 'redo' : 'undo')
        assert.ok(sameLook(on, was), `game ${game}: ${way} and back again`)
      }
    }
    for (let k = 0; g.undoLabel !== null; k++) { assert.ok(k < HISTORY_STEPS); step('undo') }
    if (owned.size === 0 && holding(start, kept, owns).length === 0) assert.ok(sameLook(on, start), `game ${game}: all taken back`)
  }
  assert.ok(back > 5000 && bought > 200, `${back} steps gone back over, ${bought} coats and trims bought`)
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
  // Arabic and Thai type a sign there with Shift down.
  assert.deepEqual([key('ئ', 'c', 'KeyZ'), key('~', 'cs', 'KeyZ'), key('ผ', 'c', 'KeyZ'), key('(', 'cs', 'KeyZ')], ['undo', 'redo', 'undo', 'redo'])
  // A Latin layout has a Z of its own, so what stands where an English Z or Y does is nothing here (Dvorak, BÉPO, Neo).
  assert.deepEqual([key(';', 'c', 'KeyZ'), key('f', 'c', 'KeyY'), key('à', 'c', 'KeyZ'), key('ü', 'c', 'KeyZ')], [null, null, null, null])
  assert.deepEqual([key('z', 'c', 'Slash'), key('Z', 'cs', 'Slash')], ['undo', 'redo'])
})
