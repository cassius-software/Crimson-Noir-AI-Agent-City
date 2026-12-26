// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It holds the wardrobe card's rows (lookRows.ts) to their rules: every slot of the catalogue
 * is on the card in one section and one only, a row that would change nothing on a look is not shown, every option has a
 * name of its own in words, and what a shuffle says it did is what it did.
 * What breaks if it is removed? A slot added to the catalogue could have no row, or a colour no name but its code.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { screen } from '../02_Define_The_Rules/conduct.ts'
import {
  HAIR_STYLES, HEADWEAR, HIGHLIGHT, LAYER, LOOK_PRESETS, LOOK_SECTIONS, LOOK_SHUFFLE_KEEPS, LOOK_SLOTS, LOOK_SLOT_PARENTS, TROUSER_CUT, lookFromSeed, lookOptions, shuffleSection, withLookSlot,
  type Look, type LookBody, type LookSlot,
} from '../03_Spawn_Agents/look.ts'
import { colourWords, endsNeedLength, optionNames, rowShown, sectionHint, shuffleWords, slotLabel, stepWords, viewOf, wholeLookWords } from './lookRows.ts'

const BASE = LOOK_PRESETS[0].look
const BODIES: readonly LookBody[] = [0, 1, 2, 3]
const having = (...rows: readonly (readonly [LookSlot, number])[]): Look => rows.reduce<Look>((look, [slot, value]) => {
  const next = withLookSlot(look, slot, value)
  assert.ok(next, `${slot} ${value}`)
  return next
}, BASE)

test('every slot is in one section and one only, has a name, and shows on some look', () => {
  const placed = LOOK_SECTIONS.flatMap((s) => s.slots)
  assert.deepEqual([...placed].sort(), [...LOOK_SLOTS].sort())
  const looks = [...Array.from({ length: 200 }, (_, i) => lookFromSeed(i)), having(['highlight', 1], ['eyeMakeup', 1], ['blush', 1], ['scar', 1], ['birthmark', 1], ['earStuds', 1], ['tie', 1], ['bag', 1], ['eyewear', 1])]
  for (const slot of LOOK_SLOTS) {
    assert.ok(slotLabel(slot, 0).length > 0, slot)
    assert.ok(looks.some((l) => rowShown(l, slot)), `${slot} is reachable`)
  }
  for (const s of LOOK_SECTIONS) assert.equal(viewOf(s.name), ['build', 'clothes', 'tattoos'].includes(s.name) ? 'body' : 'head', s.name)
})

test('the rows a look hides: what is under the layer, what styles a thing not worn, what follows a row that is off', () => {
  const hides = (look: Look, slot: LookSlot, why: string) => assert.equal(rowShown(look, slot), false, why)
  const shows = (look: Look, slot: LookSlot, why: string) => assert.equal(rowShown(look, slot), true, why)
  for (const slot of ['cut', 'top', 'topWeave', 'trim', 'lapelPin'] as const) {
    hides(having(['layer', LAYER.shirt]), slot, `no ${slot} under shirt sleeves`)
    shows(having(['layer', LAYER.jacket]), slot, `${slot} on a jacket`)
  }
  hides(having(['eyewear', 0]), 'frames', 'no frames without glasses')
  shows(having(['eyewear', 1]), 'frames', 'frames with them')
  hides(having(['tie', 0]), 'tieStyle', 'no style without a tie')
  shows(having(['tie', 1]), 'tieStyle', 'a tie has one')
  hides(having(['tie', 1], ['body', 1]), 'tieStyle', 'only the suit wears a tie')
  hides(having(['bag', 0]), 'bagStyle', 'no style without a bag')
  hides(having(['umbrella', 1]), 'cup', 'the umbrella takes the cup\'s hand')
  shows(having(['umbrella', 0]), 'cup', 'and gives it back')
  hides(having(['layer', LAYER.coat]), 'sleeves', 'a coat keeps its sleeves down')
  hides(having(['bottomCut', TROUSER_CUT.straight]), 'legwear', 'full-length trousers hide the legs')
  for (const cut of [TROUSER_CUT.cropped, TROUSER_CUT.culottes]) shows(having(['bottomCut', cut]), 'legwear', 'shorter ones show them')
  shows(having(['body', 3]), 'legwear', 'so does a skirt')
  // Every follower waits for one of its parents (look.ts LOOK_SLOT_PARENTS).
  for (const [slot, parents] of Object.entries(LOOK_SLOT_PARENTS) as [LookSlot, readonly LookSlot[]][]) {
    const off = parents.map((p) => [p, 0] as const)
    hides(having(...off), slot, `${slot} with ${parents.join(' and ')} off`)
    for (const p of parents) shows(having(...off, [p, 1]), slot, `${slot} with ${p} on`)
  }
})

test('dipped ends say they need length on a crop, and on nothing else', () => {
  const style = (name: string) => HAIR_STYLES.findIndex((s) => s.name === name)
  assert.equal(endsNeedLength(having(['hairStyle', style('short')], ['highlight', HIGHLIGHT.ends])), true)
  assert.equal(endsNeedLength(having(['hairStyle', style('long')], ['highlight', HIGHLIGHT.ends])), false)
  assert.equal(endsNeedLength(having(['hairStyle', style('short')], ['highlight', HIGHLIGHT.streaks])), false)
  assert.equal(endsNeedLength(having(['hairStyle', style('long')], ['highlight', HIGHLIGHT.ends], ['headwear', HEADWEAR.hijab])), false, 'nothing extra under a scarf')
})

test('every option of every row has a name of its own, in words: never a colour\'s code', () => {
  for (const body of BODIES) for (const slot of LOOK_SLOTS) for (const layer of [LAYER.jacket, LAYER.coat]) {
    const names = optionNames(body, slot, layer)
    assert.equal(names.length, lookOptions(body, slot, layer).length)
    assert.equal(new Set(names).size, names.length, `${slot} on body ${body}: ${names.join(', ')}`)
    for (const n of names) assert.doesNotMatch(n, /#|undefined/, slot)
  }
  assert.deepEqual(optionNames(0, 'hairColour').slice(3, 5), ['brown', 'auburn'])
  assert.deepEqual([optionNames(0, 'skin')[2], optionNames(0, 'skin')[12]], ['tone 3', 'MST-05'], 'a skin is its number, never a word')
})

test('colourWords: the wardrobe\'s cloths by the words a person would use', () => {
  const words: readonly (readonly [number, string])[] = [
    [0x1f2a44, 'navy'], [0x33363b, 'dark grey'], [0x1a1a1c, 'black'], [0x4a3b2e, 'brown'], [0x2d4a73, 'blue'], [0x5a5e3f, 'olive'], [0x5e2530, 'burgundy'], [0xe8e2d6, 'cream'],
    [0xf2f2ef, 'white'], [0xc8d8ec, 'light blue'], [0xecd4d8, 'pink'], [0x3f5e5a, 'teal'], [0xb59a72, 'tan'], [0xe8a894, 'peach'], [0x6e7278, 'grey'], [0xc77d4a, 'orange'],
  ]
  for (const [hex, name] of words) assert.equal(colourWords(hex), name, hex.toString(16))
})

test('what a shuffle says is what it did: the rows it drew, by their options\' names, and none it left alone', () => {
  const style = HAIR_STYLES.findIndex((s) => s.name === 'long')
  const hair = having(['hairStyle', style], ['curl', 0], ['hairColour', 10], ['highlight', HIGHLIGHT.wideStreaks], ['highlightColour', 15], ['headwear', HEADWEAR.beanie], ['facialHair', 2])
  assert.equal(shuffleWords(hair, 'hair'), 'Hair shuffled: long, copper, wide streaks in teal.', 'not the beanie or the moustache: a shuffle never moves them')
  assert.equal(shuffleWords(having(['lipColour', 0], ['lipFinish', 0], ['eyeMakeup', 0], ['blush', 0]), 'makeup'), 'Makeup shuffled: none this time.')
  assert.equal(shuffleWords(having(['lipColour', 11], ['lipFinish', 1], ['eyeMakeup', 3], ['eyeShade', 3], ['blush', 4]), 'makeup'), 'Makeup shuffled: matte wine lips, winged line in plum, coral blush.')
  assert.equal(shuffleWords(having(['iris', 9], ['irisLeft', 0]), 'face'), 'Face shuffled: new features, hazel eyes.')
  assert.ok(LOOK_SHUFFLE_KEEPS.has('hearing'))
  assert.doesNotMatch(shuffleWords(having(['hearing', 1]), 'accessories'), /hearing/)
  const many = having(['eyewear', 1], ['frames', 0], ['earStuds', 3], ['noseStud', 1], ['headphones', 3], ['watch', 4], ['bag', 1], ['cup', 0], ['umbrella', 0], ['hearing', 0], ['studMetal', 2])
  assert.equal(shuffleWords(many, 'accessories'), 'Accessories shuffled: black glasses, silver ear studs, silver nose stud, earbuds and 2 more.')
  // A real shuffle of every section, many times over: one short line the city's own screen passes.
  for (const s of LOOK_SECTIONS.filter((x) => x.shuffle)) for (let seed = 0; seed < 60; seed++) {
    const next = shuffleSection(lookFromSeed(seed), s.name, seed * 31 + 7)
    assert.ok(next)
    const line = shuffleWords(next, s.name)
    assert.match(line, /^[A-Z][a-z]+ shuffled: \S.*[^.]\.$/)
    assert.doesNotMatch(line, /#|undefined|\bnone,|, none\b|\u2014/, line)
    assert.equal(screen(line).admissible, true, line)
  }
})

test('a closed section says what is chosen in it: one or two things, or none', () => {
  for (let seed = 0; seed < 60; seed++) for (const s of LOOK_SECTIONS) {
    const hint = sectionHint(lookFromSeed(seed), s.name)
    assert.ok(hint.length > 0 && hint.split(', ').length <= 2, `${s.name}: ${hint}`)
    assert.doesNotMatch(hint, /#|undefined/)
  }
  assert.equal(sectionHint(having(['lipColour', 0], ['lipFinish', 0], ['eyeMakeup', 0], ['blush', 0]), 'makeup'), 'none')
})

test('what a step is called after "Undo: "', () => {
  assert.equal(stepWords('hairColour', BASE), 'hair colour')
  assert.equal(stepWords('build', BASE), 'build')
  assert.equal(stepWords('face-shape', BASE), 'face shape')
  assert.equal(stepWords('lowerGarment', BASE), 'trousers')
  assert.equal(stepWords('lowerGarment', having(['body', 3])), 'skirt')
  assert.equal(stepWords('tattooHand', BASE), 'left hand tattoo')
  assert.equal(stepWords('tattooInk', BASE), 'tattoo ink')
  assert.equal(wholeLookWords(LOOK_PRESETS[2].look, 5), 'camel blazer preset')
  assert.equal(wholeLookWords(lookFromSeed(5), 5), 'reset')
  assert.equal(wholeLookWords(lookFromSeed(6), 5), 'whole look')
})
