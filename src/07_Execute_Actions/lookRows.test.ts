// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It holds the wardrobe card's rows (lookRows.ts) to their rules: every slot of the catalogue
 * is on the card in one section and one only, a row with nothing to act on is not shown and one that is covered says so
 * (as the face picture draws it), every option has a name of its own in words, and what a shuffle says it did is what
 * it did.
 * What breaks if it is removed? A slot added to the catalogue could have no row, or a colour no name but its code.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { screen } from '../02_Define_The_Rules/conduct.ts'
import {
  CUT, HAIR_STYLES, HEADWEAR, HIGHLIGHT, LAYER, LOOK_PRESETS, LOOK_SECTIONS, LOOK_SHUFFLE_KEEPS, LOOK_SLOTS, LOOK_SLOT_PARENTS, TROUSER_CUT, lookFromSeed, lookOptions, shuffleSection, withLookSlot,
  type Look, type LookBody, type LookSlot,
} from '../03_Spawn_Agents/look.ts'
import { SLOT } from '../03_Spawn_Agents/humanoid.ts'
import { describeFace, frontOf, profileOf } from './facePreview.ts'
import { colourWords, coverWords, optionNames, rowShown, sectionHint, shuffleWords, slotLabel, stepWords, viewOf, wholeLookWords } from './lookRows.ts'
import { CATALOGUE, SHOP_COLOURS } from './storeCatalog.ts'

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
  const looks = [...Array.from({ length: 200 }, (_, i) => lookFromSeed(i)), having(['highlight', 1], ['eyeMakeup', 1], ['blush', 1], ['scar', 1], ['birthmark', 1], ['earStuds', 1], ['tie', 1], ['bag', 1], ['eyewear', 1], ['prosthetic', 1])]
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
  for (const body of [1, 2, 3]) for (const slot of ['tie', 'tieStyle'] as const) hides(having(['tie', 1], ['body', body]), slot, 'only the suit wears a tie: nobody is asked to buy one that cannot show')
  hides(having(['bag', 0]), 'bagStyle', 'no style without a bag')
  hides(having(['umbrella', 1]), 'cup', 'the umbrella takes the cup\'s hand')
  shows(having(['umbrella', 0]), 'cup', 'and gives it back')
  hides(having(['layer', LAYER.coat]), 'sleeves', 'a coat keeps its sleeves down')
  hides(having(['bottomCut', TROUSER_CUT.straight]), 'legwear', 'full-length trousers hide the legs')
  for (const cut of [TROUSER_CUT.cropped, TROUSER_CUT.culottes]) shows(having(['bottomCut', cut]), 'legwear', 'shorter ones show them')
  shows(having(['body', 3]), 'legwear', 'so does a skirt')
  const bald = HAIR_STYLES.findIndex((s) => s.name === 'bald')
  for (const slot of ['highlight', 'curl'] as const) {
    hides(having(['hairStyle', bald]), slot, `no ${slot} on a bald head`)
    hides(having(['hairStyle', 1], ['headwear', HEADWEAR.hijab]), slot, `none under a hijab`)
    shows(having(['hairStyle', 1], ['headwear', HEADWEAR.beanie]), slot, 'the length below a beanie has both')
  }
  shows(having(['headwear', HEADWEAR.hijab]), 'hairStyle', 'the hair under a hijab is still the wearer\'s to choose')
  // Every follower waits for one of its parents (look.ts LOOK_SLOT_PARENTS), on hair and legs that show.
  for (const [slot, parents] of Object.entries(LOOK_SLOT_PARENTS) as [LookSlot, readonly LookSlot[]][]) {
    const off = [['hairStyle', 1] as const, ['bottomCut', TROUSER_CUT.cropped] as const, ...parents.map((p) => [p, 0] as const)]
    hides(having(...off), slot, `${slot} with ${parents.join(' and ')} off`)
    for (const p of parents) shows(having(...off, [p, 1]), slot, `${slot} with ${p} on`)
  }
})

test('a row whose choice something covers says so in a sentence: hair under a hijab, dipped ends on a crop, a stud behind headphones, a tie under a turtleneck', () => {
  const style = (name: string) => HAIR_STYLES.findIndex((s) => s.name === name)
  const says = (slot: LookSlot, ...rows: readonly (readonly [LookSlot, number])[]) => coverWords(having(...rows), slot)
  assert.equal(says('highlight', ['hairStyle', style('short')], ['highlight', HIGHLIGHT.ends]), 'Dipped ends show on longer hair.')
  assert.equal(says('highlight', ['hairStyle', style('long')], ['highlight', HIGHLIGHT.ends]), null)
  assert.equal(says('highlight', ['hairStyle', style('short')], ['highlight', HIGHLIGHT.streaks]), null)
  assert.equal(says('hairStyle', ['headwear', HEADWEAR.hijab]), 'The hijab covers it.')
  assert.equal(says('hairStyle', ['headwear', HEADWEAR.headWrap]), 'The head wrap covers it.')
  assert.equal(says('hairStyle', ['headwear', HEADWEAR.beanie]), null, 'the length below it shows')
  assert.equal(says('hearing', ['hearing', 1], ['headwear', HEADWEAR.hijab]), 'The hijab covers the ears.')
  assert.equal(says('earStuds', ['earStuds', 3], ['headwear', 0], ['hairStyle', style('afro')]), 'This hair covers the ears.')
  assert.equal(says('earStuds', ['earStuds', 3], ['headwear', 0], ['hairStyle', style('short')], ['headphones', 1]), 'The headphones cover the ears.')
  assert.equal(says('tie', ['tie', 1], ['layer', LAYER.jacket], ['cut', CUT.turtleneck]), 'This cut closes to the neck, so no tie shows.')
  for (let seed = 0; seed < 300; seed++) for (const slot of LOOK_SLOTS) {
    const line = coverWords(lookFromSeed(seed), slot)
    if (line !== null) assert.ok(/^[A-Z][^.]*\.$/.test(line) && screen(line).admissible, line)
  }
})

test('the picture agrees: a row that is not on the card, or says it is covered, changes nothing drawn of the head; one that is, does', () => {
  // The rows of the head that the face picture draws, on looks of every kind (the seeds', and each headwear over each style).
  const drawn: readonly LookSlot[] = ['hairStyle', 'highlight', 'highlightColour', 'eyeShade', 'blushPlace', 'scarTone', 'birthmarkTone', 'earStuds', 'studMetal']
  const picture = (look: Look): string => JSON.stringify([frontOf(look), profileOf(look), profileOf(look, 'right')])
  const looks: Look[] = Array.from({ length: 40 }, (_, i) => lookFromSeed(i))
  HAIR_STYLES.forEach((_, i) => looks.push(having(['hairStyle', i], ['headwear', i % 8], ['highlight', 1 + (i % 6)], ['highlightColour', 9 + (i % 7)], ['eyeMakeup', i % 5], ['blush', i % 6], ['scar', i % 9], ['birthmark', i % 6], ['earStuds', i % 4], ['noseStud', i % 3], ['eyewear', i % 2], ['headphones', i % 4])))
  const did = new Set<LookSlot>()
  for (const look of looks) {
    const now = picture(look)
    // The glasses' and the headwear's own colours are the card's to fill in: their rows are there where their rings are (a kippah is paint, the caption says).
    const rings = new Set(frontOf(look).rings.map((r) => r.slot))
    assert.equal(rowShown(look, 'frames'), rings.has(SLOT.FRAME), describeFace(look))
    if (look.headwear !== HEADWEAR.kippah) assert.equal(rowShown(look, 'headwearColour'), rings.has(SLOT.HEADWEAR), describeFace(look))
    for (const slot of drawn) {
      const changes = lookOptions(look.body as LookBody, slot, look.layer).some((_, v) => v !== look[slot] && picture(withLookSlot(look, slot, v)!) !== now)
      // A cover that belongs to the option worn (dipped ends on a crop, a highlight in the hair's own colour) is off with another option.
      const inert = !rowShown(look, slot) || (coverWords(look, slot) !== null && slot !== 'highlight' && slot !== 'highlightColour')
      assert.equal(changes, !inert, `${slot}: ${rowShown(look, slot) ? coverWords(look, slot) ?? 'on the card' : 'not on the card'}, but the picture ${changes ? 'changes' : 'does not'} (${describeFace(look)})`)
      if (changes) did.add(slot)
    }
  }
  assert.deepEqual([...did].sort(), [...drawn].sort(), 'each was seen to change something')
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

test('a cloth the tailor sells by its colour has the tailor\'s word on the card, so a tan scarf bought is a tan scarf there', () => {
  let sold = 0
  for (const line of CATALOGUE.filter((l) => l.shop === 'tailor' && l.kind === 'wear')) {
    const wear = line.wear as Partial<Record<LookSlot, number>>
    const [slot, layer] = wear.scarf !== undefined ? ['scarf', LAYER.jacket] as const : wear.trim !== undefined ? ['trim', LAYER.jacket] as const : wear.layer === LAYER.coat ? ['top', LAYER.coat] as const : [null, 0] as const
    if (slot === null) continue
    for (const body of BODIES) {
      const word = optionNames(body, slot, layer)[wear[slot]!]
      assert.ok(new RegExp(`\\b${word}\\b`, 'i').test(line.name), `${line.name} is "${word}" on body ${body}`)
    }
    sold++
  }
  assert.equal(sold, SHOP_COLOURS.coats.length + SHOP_COLOURS.trims.length + SHOP_COLOURS.scarves.length)
  assert.equal(optionNames(0, 'scarf')[5], 'tan')
  assert.equal(optionNames(0, 'top', LAYER.coat)[3], 'camel')
  assert.equal(optionNames(1, 'top', LAYER.jacket)[0], 'light brown', 'a jacket\'s cloth is nobody\'s to sell')
  // The closed section says them too, and calls the smart casual body's jacket what its row does.
  assert.equal(sectionHint(having(['layer', LAYER.coat], ['top', 3]), 'clothes'), 'camel coat, straight trousers')
  assert.equal(sectionHint(LOOK_PRESETS.find((p) => p.name === 'navy blazer')!.look, 'clothes'), 'navy blazer, straight trousers')
})

test('what a shuffle says is what it did: the rows it drew, by their options\' names, and none it left alone', () => {
  const style = HAIR_STYLES.findIndex((s) => s.name === 'long')
  const hair = having(['hairStyle', style], ['curl', 0], ['hairColour', 10], ['highlight', HIGHLIGHT.wideStreaks], ['highlightColour', 15], ['headwear', HEADWEAR.beanie], ['facialHair', 2])
  assert.equal(shuffleWords(hair, 'hair'), 'Hair shuffled: long, copper, wide streaks in teal.', 'not the beanie or the moustache: a shuffle never moves them')
  assert.equal(shuffleWords(withLookSlot(hair, 'headwear', HEADWEAR.hijab)!, 'hair'), 'Hair shuffled: long, copper, wide streaks in teal. The hijab covers it.')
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
  // What is worn over the hair is said before it, and hair that is covered is not said.
  assert.equal(sectionHint(having(['hairStyle', 1], ['headwear', HEADWEAR.hijab], ['headwearColour', 2]), 'hair'), 'navy hijab')
  assert.equal(sectionHint(having(['hairStyle', 1], ['headwear', HEADWEAR.beanie], ['headwearColour', 6]), 'hair'), 'dark grey beanie, long')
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
