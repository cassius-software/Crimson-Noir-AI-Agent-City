// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It holds the wardrobe's card (Customizer.tsx, its sentences in wardrobeWords.ts) to the
 * English it said before its words moved into the catalogs (../lang/en/wardrobe.ts): the slot names as the card's old
 * switch named them (copied here as it was), the lock lines as lookLock.ts still says them to the console, what hides a
 * tattoo as look.ts says it, the heights, and the card's own lines, to the letter; and every choice's name in look.ts,
 * tattoo.ts and roster.ts to its line in ../lang/en/looks.ts, both ways. Then a few come out in French and German with
 * the names left as they are.
 * What breaks if it is removed? A word of the wardrobe could change in English, a translation lose a value, or a new
 * choice go untranslated, unseen.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { SHOP_INFO } from '../01_Initialize_World/storefronts.ts'
import { LAYER, LOOK_BODIES, LOOK_BUILDS, LOOK_FACE_SHAPES, LOOK_GARMENTS, LOOK_LOWER_GARMENTS, LOOK_PRESETS, LOOK_SLOTS, WARDROBE, lookOptions, statureOf, type LookBody, type LookSlot } from '../03_Spawn_Agents/look.ts'
import { TATTOO_FAMILIES, TATTOO_MOTIFS } from '../03_Spawn_Agents/tattoo.ts'
import { PRONOUNS, VOICE_PROFILES } from '../08_Swarm/roster.ts'
import { looks } from '../lang/en/looks.ts'
import { setLang, stateFor, tr } from '../lang/store.ts'
import { heldWords, lockWords } from './lookLock.ts'
import { CATALOGUE, credits, type StoreItem } from './storeCatalog.ts'
import { andList, coverWord, heightWord, heldLine, keptOnLine, lockSentence, optionWord, pillCase, pillWord, slotList, slotOptionWord, slotWord, soldAtLine, voiceBlurb, type OptionList } from './wardrobeWords.ts'

const english = (): void => setLang(stateFor('en', 'default'))
const NBSP = String.fromCodePoint(0xa0)
const read = (rel: string): string => readFileSync(new URL(rel, import.meta.url), 'utf8')

// ------------------------------------------------ the old English, as the card wrote it

function oldSlotLabel(slot: LookSlot, body: LookBody, layer: number = LAYER.jacket): string {
  switch (slot) {
    case 'body': return 'Body'
    case 'height': return 'Height'
    case 'mass': return 'Mass'
    case 'muscle': return 'Muscle'
    case 'shoulders': return 'Shoulders'
    case 'hips': return 'Hips'
    case 'legs': return 'Legs'
    case 'posture': return 'Posture'
    case 'head': return 'Head'
    case 'brow': return 'Brow'
    case 'jaw': return 'Jaw'
    case 'chin': return 'Chin'
    case 'cheek': return 'Cheekbones'
    case 'nose': return 'Nose'
    case 'eyes': return 'Eyes'
    case 'lips': return 'Lips'
    case 'skin': return 'Skin'
    case 'age': return 'Age'
    case 'undertone': return 'Undertone'
    case 'vitiligo': return 'Vitiligo'
    case 'freckles': return 'Freckles'
    case 'hairStyle': return 'Hair'
    case 'curl': return 'Curl pattern'
    case 'hairColour': return 'Hair colour'
    case 'headwear': return 'Headwear'
    case 'headwearColour': return 'Headwear colour'
    case 'facialHair': return 'Facial hair'
    case 'hearing': return 'Hearing devices'
    case 'prosthetic': return 'Prosthetic'
    case 'prostheticFinish': return 'Prosthetic finish'
    case 'layer': return 'Layer'
    case 'cut': return layer === LAYER.coat ? 'Coat\'s cut' : 'Cut'
    case 'top': return layer === LAYER.coat ? 'Coat' : body === 1 ? 'Blazer' : body === 3 ? 'Top' : 'Jacket'
    case 'topWeave': return layer === LAYER.coat ? 'Coat\'s weave' : 'Weave'
    case 'trim': return 'Trim'
    case 'bottomCut': return body === 3 ? 'Skirt\'s cut' : body === 1 ? 'Chinos\' cut' : 'Trousers\' cut'
    case 'bottom': return body === 3 ? 'Skirt' : body === 1 ? 'Chinos' : 'Trousers'
    case 'bottomWeave': return body === 3 ? 'Skirt\'s weave' : 'Trousers\' weave'
    case 'shirt': return body >= 2 ? 'Blouse' : 'Shirt'
    case 'footwear': return 'Shoe style'
    case 'shoes': return 'Shoe colour'
    case 'shoeFinish': return 'Shoe finish'
    case 'heel': return 'Heel'
    case 'tie': return 'Tie'
    case 'tieStyle': return 'Tie style'
    case 'scarf': return 'Scarf'
    case 'lapelPin': return 'Lapel pin'
    case 'eyewear': return 'Glasses'
    case 'frames': return 'Frames'
    case 'watch': return 'Watch'
    case 'bag': return 'Bag'
    case 'bagStyle': return 'Bag style'
    case 'cup': return 'Cup'
    case 'umbrella': return 'Umbrella'
    case 'headphones': return 'Headphones'
    case 'tattooHand': return 'Left hand'
    case 'tattooHandR': return 'Right hand'
    case 'tattooNeck': return 'Neck'
    case 'tattooNape': return 'Nape'
    case 'tattooInk': return 'Ink'
    case 'tattooForearm': return 'Left forearm'
    case 'tattooForearmR': return 'Right forearm'
    case 'sleeves': return 'Sleeves'
    case 'legwear': return 'Legs'
    case 'tattooCalf': return 'Left calf'
    case 'tattooAnkleR': return 'Right ankle'
  }
  return ''
}
function oldSoldAt(lines: readonly StoreItem[]): string {
  const shops = [...new Set(lines.map((i) => SHOP_INFO[i.shop].name))].join(' and ')
  const low = Math.min(...lines.map((i) => i.price))
  return `Sold at ${shops}${lines.length > 1 ? `, from ${credits(low)}` : `, ${credits(low)}`}: buy it there to wear it here.`
}
const oldKeptOn = (keptOn: readonly string[]): string =>
  `Kept on from before: ${keptOn.join(', ')}. A shop sells ${keptOn.length > 1 ? 'them: take one off' : 'it: take it off'} and close the card, and it waits there until bought.`

test('every slot\'s name, for every body and layer, to the letter', () => {
  english()
  for (const slot of LOOK_SLOTS) {
    for (const body of [0, 1, 2, 3] as const) {
      for (const layer of [LAYER.jacket, LAYER.shirt, LAYER.coat]) assert.equal(slotWord(slot, body, layer), oldSlotLabel(slot, body, layer), `${slot} ${body} ${layer}`)
    }
  }
  assert.ok(LOOK_SLOTS.length >= 65, 'the switch above covers every slot')
})

test('the lock lines: a locked option, the shops of a row, what a look was worn without and what it kept on, as lookLock.ts says them', () => {
  english()
  const lines = CATALOGUE.filter((i) => i.price > 0)
  assert.ok(lines.length > 20)
  for (const i of lines) assert.equal(lockSentence(i), lockWords(i), String(i.id))
  for (let k = 0; k + 3 <= lines.length; k += 3) {
    for (const some of [lines.slice(k, k + 1), lines.slice(k, k + 2), lines.slice(k, k + 3)]) {
      assert.equal(soldAtLine(some), oldSoldAt(some), some.map((i) => String(i.id)).join(' '))
      assert.equal(heldLine(some), `Worn without what the shops still hold: ${heldWords(some)}.`)
    }
  }
  for (const names of [['Silk tie'], ['Silk tie', 'Oxford brogues'], ['A', 'B', 'C']]) assert.equal(keptOnLine(names), oldKeptOn(names))
  assert.equal(andList(['Verrin & Vale Tailors', 'Corner Books', 'Ink & Iron']), 'Verrin & Vale Tailors and Corner Books and Ink & Iron')
  assert.equal(andList([]), '')
})

test('what hides a tattoo: every reason look.ts gives has its line, the same in English', () => {
  english()
  const look = read('../03_Spawn_Agents/look.ts')
  const body = look.slice(look.indexOf('export function tattooCover('), look.indexOf('\n}\n', look.indexOf('export function tattooCover(')))
  const said = [...new Set([...body.matchAll(/'([a-z][^']+)'/g)].map((m) => m[1] ?? '').filter((w) => w.includes(' ')))]
  assert.equal(said.length, 10, said.join(' | '))
  for (const words of said) {
    assert.equal(coverWord(words), words)
    assert.match(read('./wardrobeWords.ts'), new RegExp(`'${words}': 'wardrobe\\.cover\\w+',`), words)
  }
  assert.equal(coverWord('something new'), 'something new', 'a reason with no line yet stays as said')
})

test('the heights, and the card\'s own lines, to the letter', () => {
  english()
  for (let i = 0; i < WARDROBE.stature.steps; i++) assert.equal(heightWord(statureOf(i)), `${statureOf(i).toFixed(2)} m`)
  const lines: ReadonlyArray<readonly [Parameters<typeof tr>[0], string]> = [
    ['wardrobe.front', 'Front'], ['wardrobe.side', 'Side'], ['wardrobe.face', 'Face'], ['wardrobe.profile', 'Profile'],
    ['wardrobe.randomise', 'Randomise'], ['wardrobe.reset', 'Reset'], ['wardrobe.build', 'Build'], ['wardrobe.faceShape', 'Face shape'],
    ['wardrobe.garment', 'Garment'], ['wardrobe.tattoos', 'Tattoos'], ['wardrobe.zone', 'Zone'], ['wardrobe.none', 'none'],
    ['wardrobe.code', 'Code'], ['wardrobe.copy', 'Copy'], ['wardrobe.copied', 'Copied'], ['wardrobe.pasteCode', 'Paste a code'],
    ['wardrobe.codeLabel', 'A look code to wear'], ['wardrobe.wear', 'Wear'], ['wardrobe.notCode', 'That is not a look code from this wardrobe.'],
    ['wardrobe.pronouns', 'Pronouns'], ['wardrobe.role', 'Role'], ['wardrobe.rolePlaceholder', 'What they are for, in your words'],
    ['wardrobe.voice', 'Voice'], ['wardrobe.voiceGroup', 'Voice profile'], ['wardrobe.providerVoice', 'Or a voice your speech provider lists'],
    ['wardrobe.providerLabel', 'A provider voice'], ['wardrobe.use', 'Use'], ['wardrobe.hear', 'Hear'], ['wardrobe.hearTitle', 'Hear this voice (the city\'s sound must be on)'],
    ['wardrobe.look', 'Look'], ['wardrobe.asCity', 'As the city dresses them'], ['wardrobe.yourLook', 'Your look'],
    ['wardrobe.introYou', 'Everything here is what the city already wears. Each change is worn at once: your eye never sees itself, but your shadow and everyone else do.'],
    ['wardrobe.introAgent', 'One of your own agents. Everything here is what the city already wears; their look is worn the moment they are hired.'],
    ['wardrobe.close', 'Close'], ['wardrobe.tabs', 'Who to dress'], ['wardrobe.you', 'You'], ['wardrobe.newAgent', 'New agent’s name'],
    ['wardrobe.newAgentLabel', 'A new agent’s name'], ['wardrobe.add', 'Add'], ['wardrobe.done', 'Done'],
  ]
  for (const [key, line] of lines) assert.equal(tr(key), line, key)
  assert.equal(tr('wardrobe.figureNote', { height: heightWord(1.68) }), '1.68 m, standing. The same rings the city draws; the tie, the bag and hose as hashed keep the street\'s own colours; shoe styles and finishes, the tie\'s and the bag\'s styles, the watch, the pin, rolled sleeves and tattoos show in the city, not in this outline; the umbrella, the headphones and the heel show in both.')
  assert.equal(tr('wardrobe.faceNote'), 'The head\'s own rings, up close. The eyes keep the colour the street gives them; the age, the undertone, facial hair short of a long beard and a prosthetic show on the street alone.')
  assert.equal(tr('wardrobe.lowerGarments', { skirt: 'yes' }), 'Skirts')
  assert.equal(tr('wardrobe.lowerGarments', { skirt: 'no' }), 'Trousers')
  assert.equal(tr('wardrobe.forget', { name: 'Mara' }), 'Forget Mara')
  assert.equal(tr('wardrobe.agentLook', { name: 'Mara' }), 'Mara\'s look')
  assert.equal(tr('wardrobe.notHired', { command: 'agent hire Mara <skill>', name: 'Mara' }), 'Not hired yet. In the console (~): agent hire Mara <skill> asks someone nearby over as Mara.')
  assert.equal(tr('wardrobe.hired', { agent: '17', ask: 'ask', say: 'say', name: 'Mara' }), 'Hired as pedestrian 17: they answer ask and say as Mara.')
  const swatch = { option: '#1f2a44', lock: 'Silk tie: sold at A, B, for 120 cr (level 2); buy it there to wear it' }
  assert.equal(tr('wardrobe.lockedLabel', swatch), `${swatch.option}, locked: ${swatch.lock}`)
  assert.equal(tr('wardrobe.lockedTitle', swatch), `${swatch.option}: ${swatch.lock}`)
})

/** Every name the card shows by list, from where the city keeps it (a new name in any of these needs its line in looks.ts). */
function shownNames(): Map<OptionList, Set<string>> {
  const out = new Map<OptionList, Set<string>>()
  const add = (list: OptionList, names: Iterable<string>): void => {
    const set = out.get(list) ?? new Set<string>()
    for (const n of names) set.add(n)
    out.set(list, set)
  }
  // The slots' own options, for every body and layer: the names, never a colour's hex, a step's number or a curl's code.
  for (const slot of LOOK_SLOTS) {
    for (const body of [0, 1, 2, 3] as const) {
      const list = slotList(slot, body)
      for (const layer of [LAYER.jacket, LAYER.shirt, LAYER.coat]) {
        const names = lookOptions(body, slot, layer).map((o) => o.name).filter((n) => !/^#[0-9a-f]{6}$|^mst-\d\d$|^\d+$|^\d\.\d\d m$|^[1-4][A-C]$/.test(n))
        if (list === null) assert.deepEqual(names, [], `${slot}: no list, so no names`)
        else add(list, names)
      }
    }
  }
  add('preset', LOOK_PRESETS.map((p) => p.name))
  add('build', LOOK_BUILDS.map((b) => b.name))
  add('face', LOOK_FACE_SHAPES.map((f) => f.name))
  add('garment', LOOK_GARMENTS.map((g) => g.name))
  add('lower', LOOK_LOWER_GARMENTS.map((g) => g.name))
  add('family', TATTOO_FAMILIES)
  add('pronoun', PRONOUNS)
  add('voice', VOICE_PROFILES.map((v) => v.name))
  return out
}

test('every choice the card names has its line in looks.ts, word for word, and every line there names one', () => {
  english()
  const lines = new Map(Object.entries(looks))
  const used = new Set<string>()
  const tail = (name: string): string => name.split(/[^A-Za-z0-9]+/).filter(Boolean).map((p) => `${p.charAt(0).toUpperCase()}${p.slice(1)}`).join('')
  for (const [list, names] of shownNames()) {
    for (const name of names) {
      const leaf = `${list}${tail(name)}`
      assert.equal(lines.get(leaf), name, `${list} '${name}': add ${leaf}: '${name}' to src/lang/en/looks.ts (the card shows the name in English until then)`)
      used.add(leaf)
      assert.equal(optionWord(list, name), name)
    }
  }
  for (const v of VOICE_PROFILES) {
    assert.equal(lines.get(`voice${tail(v.name)}Blurb`), v.blurb, v.name)
    assert.equal(voiceBlurb(v.name, v.blurb), v.blurb)
    used.add(`voice${tail(v.name)}Blurb`)
  }
  assert.deepEqual([...lines.keys()].filter((k) => !used.has(k)), [], 'a line in looks.ts that no list names any more')
  assert.equal(WARDROBE.tattoo.length, TATTOO_MOTIFS.length + 1)
  assert.equal(LOOK_BODIES.length, 4)
})

test('in English every slot\'s options read as their names, titled by the pill\'s class as before', () => {
  english()
  for (const slot of LOOK_SLOTS) {
    for (const body of [0, 1, 2, 3] as const) {
      for (const o of lookOptions(body, slot, LAYER.coat)) assert.equal(slotOptionWord(slot, body, o.name), o.name, `${slot} ${o.name}`)
    }
  }
  assert.equal(pillCase(), 'capitalize')
  assert.equal(pillWord('notch lapel'), 'notch lapel')
  assert.equal(optionWord('garment', 'a garment added since'), 'a garment added since', 'a name with no line yet is shown as it is')
})

test('French and German: the same lines in their words, shop names, prices and names kept', () => {
  try {
    const line = CATALOGUE.find((i) => i.price >= 1000) ?? CATALOGUE[0]
    setLang(stateFor('fr', 'kept'))
    assert.equal(slotWord('bottomCut', 1), 'Coupe du chino')
    assert.equal(heightWord(1.75), `1,75${NBSP}m`)
    assert.ok(lockSentence(line).startsWith(`${line.name}${NBSP}: `), lockSentence(line))
    assert.ok(lockSentence(line).includes(SHOP_INFO[line.shop].name))
    assert.equal(slotOptionWord('cut', 0, 'notch lapel'), 'revers cranté')
    assert.equal(slotOptionWord('bottomCut', 3, 'pleated'), 'plissée', 'a skirt\'s cut agrees with the skirt')
    assert.equal(slotOptionWord('bottomCut', 0, 'pleated'), 'à pinces', 'a trouser cut is its own word')
    assert.equal(slotOptionWord('top', 0, '#1f2a44'), '#1f2a44', 'a colour is its swatch')
    assert.equal(slotOptionWord('curl', 0, '3A'), '3A', 'a hair-typing code is as printed')
    assert.equal(optionWord('voice', 'velvet'), 'velours')
    assert.equal(voiceBlurb('velvet', 'smooth and unhurried; Sloane\'s own'), `douce et posée${NBSP}; celle de Sloane`)
    assert.equal(pillCase(), 'normal-case')
    assert.equal(pillWord('revers cranté'), 'Revers cranté')
    assert.equal(pillWord('écaille'), 'Écaille')
    setLang(stateFor('de', 'kept'))
    assert.equal(optionWord('garment', 'belted trench coat'), 'gegürteter Trenchcoat')
    assert.equal(pillWord(optionWord('build', 'slight')), 'Zierlich')
    assert.equal(slotWord('top', 1), 'Blazer')
    assert.equal(slotWord('top', 0, LAYER.coat), 'Mantel')
    assert.equal(andList(['A', 'B']), 'A und B')
    assert.match(keptOnLine(['Seidenkrawatte']), /Seidenkrawatte/)
  } finally {
    english()
  }
})
