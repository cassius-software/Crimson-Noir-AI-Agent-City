// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It holds a car's build (carBuild.ts) to what a saved garage and a written code rely on:
 * every slot has its own bits in its word, wide enough for every option it has, and none overlap; the car as it came
 * is every slot at zero and packs to zero words; a build survives the words and the code and back, for every preset
 * and for drawn builds of every body style; a code with one character wrong, a lost character or a stranger's prefix
 * is refused, never worn as another build; a body style takes only the options its family can carry, a build fitted
 * to it is unchanged by a second fitting, and every option fits some body; the presets and the drawn builds are
 * builds; a slot and an option are found by number or by name; and every name a player reads passes the 14A screen.
 * What breaks if it is removed? A new option could take another slot's bits (a saved build would change), a code
 * could be worn as a different car, or a van could be given a boot-lid wing that hangs in the air.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { screen } from '../02_Define_The_Rules/conduct.ts'
import { VEHICLE_KINDS } from './car.ts'
import {
  BODY_FAMILY, BUILD_CODE_PREFIX, BUILD_GROUPS, BUILD_PRESETS, BUILD_SLOTS, BUILD_SLOT_NAMES, BUILD_WORDS, CABIN_GLOWS, GLOWS, PAINTS, STOCK, accentHex, buildFromSeed,
  describeBuild, fitBuild, fits, formatBuildCode, isStock, luminance, optionByName, optionCount, optionName, optionsFor, packBuild, paintHex, parseBuildCode, presetById,
  sameBuild, slotByName, unpackBuild, validateBuild, vinylHex, withBuildSlot, type Build, type BuildSlot,
} from './carBuild.ts'

const KINDS = VEHICLE_KINDS.map((k) => k.id)

test('every slot has its own bits in its word, wide enough for its options; no two overlap; the groups are the card\'s seven', () => {
  const taken = Array.from({ length: BUILD_WORDS }, () => 0)
  for (const s of BUILD_SLOT_NAMES) {
    const { at: [word, shift, bits], options, group, label } = BUILD_SLOTS[s]
    assert.ok(word >= 0 && word < BUILD_WORDS && shift >= 0 && bits >= 1 && shift + bits <= 32, `${s}: inside a word`)
    assert.ok(options.length >= 2 && options.length <= 2 ** bits, `${s}: ${options.length} options in ${bits} bits`)
    const mask = bits === 32 ? 0xffffffff : ((2 ** bits - 1) * 2 ** shift)
    assert.equal(Math.floor(taken[word] / 2 ** shift) % 2 ** bits, 0, `${s}: its bits are free`)
    taken[word] += mask
    assert.ok((BUILD_GROUPS as readonly string[]).includes(group), `${s}: a known section`)
    assert.ok(label.length > 0 && label === label.trim())
    assert.equal(new Set(options).size, options.length, `${s}: no option named twice`)
    assert.equal(optionCount(s), options.length)
  }
  assert.equal(BUILD_SLOT_NAMES.length, 48)
  assert.deepEqual([...BUILD_GROUPS], ['Paint', 'Wheels', 'Stance', 'Body', 'Lights', 'Vinyl', 'Performance'])
  // The ten slots that change what a car does are one group, in one word of their own, two bits each.
  const perf = BUILD_SLOT_NAMES.filter((s) => BUILD_SLOTS[s].group === 'Performance')
  assert.deepEqual(perf, ['intake', 'exhaustSystem', 'engine', 'boost', 'map', 'finalDrive', 'compound', 'brakes', 'springs', 'weight'])
  for (const s of perf) assert.deepEqual([BUILD_SLOTS[s].at[0], BUILD_SLOTS[s].at[2]], [5, 2], s)
  for (const s of BUILD_SLOT_NAMES) if (BUILD_SLOTS[s].group !== 'Performance') assert.ok(BUILD_SLOTS[s].at[0] < 5, `${s}: bodywork stays out of the performance word`)
  // The palettes a slot draws its colours from: one name a colour, no colour twice, option 0 the slot's own word.
  for (const palette of [PAINTS, GLOWS, CABIN_GLOWS]) {
    assert.equal(new Set(palette.map((p) => p.name)).size, palette.length)
    for (const p of palette) assert.ok(Number.isInteger(p.hex) && p.hex >= 0 && p.hex <= 0xffffff, p.name)
  }
  assert.equal(optionCount('paint'), PAINTS.length + 1)
  assert.equal(optionCount('glow'), GLOWS.length + 1)
  assert.equal(optionCount('cabinGlow'), CABIN_GLOWS.length + 1)
})

test('the car as it came is every slot at zero, packs to zero words and reads as the shortest code', () => {
  assert.ok(isStock(STOCK))
  assert.ok(Object.isFrozen(STOCK))
  assert.deepEqual(packBuild(STOCK), new Array(BUILD_WORDS).fill(0))
  assert.equal(formatBuildCode(STOCK), `${BUILD_CODE_PREFIX}-0`)
  assert.ok(sameBuild(parseBuildCode(`${BUILD_CODE_PREFIX}-0`)!, STOCK))
  assert.deepEqual(describeBuild(STOCK), ['factory: nothing changed'])
})

test('a build survives its words and its code: every preset, and drawn builds of every body style', () => {
  const builds: Build[] = BUILD_PRESETS.map((p) => p.build)
  for (const kind of KINDS) for (let seed = 1; seed <= 40; seed++) builds.push(buildFromSeed(seed * 7919, kind))
  for (const b of builds) {
    const words = packBuild(b)
    assert.equal(words.length, BUILD_WORDS)
    for (const w of words) assert.ok(Number.isInteger(w) && w >= 0 && w <= 0xffffffff)
    assert.ok(sameBuild(unpackBuild(words)!, b), 'words and back')
    const code = formatBuildCode(b)
    assert.match(code, /^CN-[0-9A-Z]+(?:-[0-9A-Z]+)*$/)
    assert.ok(sameBuild(parseBuildCode(code)!, b), `code and back: ${code}`)
    // Typed as a person types it: lower case, spaces round it.
    assert.ok(sameBuild(parseBuildCode(`  ${code.toLowerCase()} `)!, b))
  }
})

test('a code that is not a build is refused: one character wrong, one lost, another prefix, nothing', () => {
  const code = formatBuildCode(presetById('track')!.build)
  const body = code.slice(BUILD_CODE_PREFIX.length + 1)
  let caught = 0, tried = 0
  for (let i = 0; i < body.length; i++) {
    if (body[i] === '-') continue
    const other = body[i] === '7' ? '8' : '7'
    tried++
    if (parseBuildCode(`${BUILD_CODE_PREFIX}-${body.slice(0, i)}${other}${body.slice(i + 1)}`) === null) caught++
  }
  assert.equal(caught, tried, 'every single wrong character is caught')
  assert.equal(parseBuildCode(code.slice(0, -1)), null, 'a lost character')
  assert.equal(parseBuildCode(`ZZ-${body}`), null, 'another prefix')
  for (const junk of ['', 'CN', 'CN-', 'hello', 'CN-!!!!!', `${code}0`, `${code}${code}`]) assert.equal(parseBuildCode(junk), null, JSON.stringify(junk))
  // Dashes and spaces are the reader's own: a code typed without them, or with more, is the same code.
  assert.ok(sameBuild(parseBuildCode(code.replace(/-/g, ''))!, parseBuildCode(code)!))
  assert.equal(unpackBuild(null), null)
  assert.equal(unpackBuild([1, 2]), null, 'too few words')
  // A word that names an option its slot does not have is not a build.
  const words = packBuild(STOCK)
  const [word, shift] = BUILD_SLOTS.rimSize.at
  words[word] = 7 * 2 ** shift
  assert.equal(unpackBuild(words), null, 'rim size 7 of 7 options')
})

test('validateBuild: a record of known slots at options they have; a missing slot is the car as it came', () => {
  assert.ok(sameBuild(validateBuild({})!, STOCK))
  assert.equal(validateBuild({ paint: 3 })!.paint, 3)
  for (const bad of [null, 3, 'x', [], { paint: -1 }, { paint: 1.5 }, { paint: PAINTS.length + 1 }, { nonsense: 1 }, { paint: '3' }]) assert.equal(validateBuild(bad), null, JSON.stringify(bad))
})

test('a body style takes what its family can carry; fitting is stable; every option fits some body; every body has a family', () => {
  assert.deepEqual(Object.keys(BODY_FAMILY).sort(), [...KINDS].sort())
  for (const s of BUILD_SLOT_NAMES) {
    for (let v = 0; v < optionCount(s); v++) {
      assert.ok(KINDS.some((k) => fits(k, s, v)), `${s} ${optionName(s, v)} fits no body`)
      assert.equal(fits('sedan', s, 0), true, 'the car as it came always fits')
    }
    for (const k of KINDS) {
      const options = optionsFor(k, s)
      assert.equal(options[0], 0, `${k} ${s}: the car as it came is first`)
      assert.deepEqual(options, [...options].sort((a, b) => a - b))
      assert.equal(fits(k, s, optionCount(s)), false, 'past the last option')
      assert.equal(fits(k, s, -1), false)
    }
  }
  // What the families are for: a boot-lid wing on a saloon, never on a van; stacks on a hauler alone; no kit on a robot.
  const wing = optionByName('spoiler', 'pedestal wing'), stacks = optionByName('exhaust', 'stacks'), roofWing = optionByName('spoiler', 'roof wing')
  assert.ok(fits('sedan', 'spoiler', wing) && fits('coupe', 'spoiler', wing))
  assert.ok(!fits('van', 'spoiler', wing) && fits('van', 'spoiler', roofWing) && !fits('sedan', 'spoiler', roofWing))
  assert.ok(fits('truck', 'exhaust', stacks) && fits('utility', 'exhaust', stacks) && !fits('sedan', 'exhaust', stacks))
  for (const robot of ['courier', 'agv', 'forklift'] as const) {
    for (const s of ['frontBumper', 'rearBumper', 'skirts', 'bonnet', 'spoiler', 'roof', 'flares', 'exhaust', 'ride', 'camber', 'track'] as const) assert.deepEqual(optionsFor(robot, s), [0], `${robot} ${s}`)
    assert.ok(optionsFor(robot, 'paint').length > 40 && optionsFor(robot, 'rim').length > 10, 'a robot is still painted and shod')
  }
  for (const k of KINDS) {
    for (let seed = 0; seed < 25; seed++) {
      const any = buildFromSeed(seed, 'sedan')
      const fitted = fitBuild(any, k)
      for (const s of BUILD_SLOT_NAMES) assert.ok(fits(k, s, fitted[s]), `${k} ${s}`)
      assert.equal(fitBuild(fitted, k), fitted, 'a fitted build is the same object fitted again')
    }
    assert.equal(fitBuild(STOCK, k), STOCK)
  }
})

test('withBuildSlot: one slot changed, the rest kept; the same object when nothing changes; null outside the slot or the body', () => {
  const b = withBuildSlot(STOCK, 'paint', 5)!
  assert.equal(b.paint, 5)
  assert.ok(Object.isFrozen(b))
  assert.equal(withBuildSlot(b, 'paint', 5), b)
  assert.equal(withBuildSlot(STOCK, 'paint', 999), null)
  assert.equal(withBuildSlot(STOCK, 'paint', 1.5), null)
  assert.equal(withBuildSlot(STOCK, 'nope' as BuildSlot, 1), null)
  assert.equal(withBuildSlot(STOCK, 'spoiler', optionByName('spoiler', 'pedestal wing'), 'van'), null, 'a van takes no boot-lid wing')
  assert.ok(BUILD_SLOT_NAMES.every((s) => s === 'paint' || b[s] === 0))
})

test('the presets and the drawn builds are builds: named once, valid, drawn the same from the same seed', () => {
  assert.equal(new Set(BUILD_PRESETS.map((p) => p.id)).size, BUILD_PRESETS.length)
  assert.equal(new Set(BUILD_PRESETS.map((p) => p.name)).size, BUILD_PRESETS.length)
  assert.equal(BUILD_PRESETS[0].id, 'stock')
  assert.ok(isStock(BUILD_PRESETS[0].build))
  for (const p of BUILD_PRESETS) {
    assert.ok(sameBuild(validateBuild(p.build)!, p.build), p.id)
    assert.equal(presetById(p.id), p)
    if (p.id !== 'stock') assert.ok(!isStock(fitBuild(p.build, 'sedan')), `${p.id} changes a saloon`)
  }
  assert.equal(presetById('nope'), null)
  for (const k of KINDS) {
    assert.ok(sameBuild(buildFromSeed(1234, k), buildFromSeed(1234, k)))
    assert.ok(sameBuild(fitBuild(buildFromSeed(1234, k), k), buildFromSeed(1234, k)), 'a drawn build fits its own body')
    assert.ok(sameBuild(buildFromSeed(Number.NaN, k), buildFromSeed(0, k)), 'no seed is seed 0')
  }
  assert.ok(!sameBuild(buildFromSeed(1, 'sedan'), buildFromSeed(2, 'sedan')))
})

test('a slot and an option are found by number or by name, in any case, with or without their spaces', () => {
  assert.equal(slotByName('rimSize'), 'rimSize')
  assert.equal(slotByName('Rim size'), 'rimSize')
  assert.equal(slotByName('rim-size'), 'rimSize')
  assert.equal(slotByName('FRONTBUMPER'), 'frontBumper')
  assert.equal(slotByName('second vinyl colour'), 'vinyl2Colour')
  assert.equal(slotByName('nope'), null)
  assert.equal(optionByName('spoiler', 'Swan-Neck Wing'), 7)
  assert.equal(optionByName('spoiler', 'swanneckwing'), 7)
  assert.equal(optionByName('spoiler', '7'), 7)
  assert.equal(optionByName('spoiler', '99'), -1)
  assert.equal(optionByName('spoiler', 'banana'), -1)
  for (const s of BUILD_SLOT_NAMES) for (let v = 0; v < optionCount(s); v++) assert.equal(optionByName(s, optionName(s, v)), v, `${s} ${optionName(s, v)}`)
  const lines = describeBuild(presetById('track')!.build)
  assert.ok(lines.length >= 3 && lines.every((l) => /^(Paint|Wheels|Stance|Body|Lights|Vinyl): /.test(l)))
})

test('the colours: a paint or the car\'s own, a second colour that always shows, a vinyl that always contrasts', () => {
  assert.equal(paintHex(0, 0x123456), 0x123456)
  assert.equal(paintHex(1, 0x123456), PAINTS[0].hex)
  assert.ok(luminance(0xffffff) > 0.99 && luminance(0x000000) < 0.001)
  for (const base of [0x000000, 0x101010, 0xffffff, 0xa4161a, 0x1f4e9e, 0xf2f1ec]) {
    const b = { ...STOCK }
    const second = accentHex(b, base)
    assert.notEqual(second, base, 'a matched second colour is never the paint itself')
    assert.ok(Math.abs(luminance(vinylHex(0, base)) - luminance(base)) > 0.3, `a contrast vinyl shows on ${base.toString(16)}`)
  }
  assert.equal(accentHex({ ...STOCK, accent: 3 }, 0), PAINTS[2].hex)
  assert.equal(vinylHex(4, 0), PAINTS[3].hex)
})

test('every name a player reads passes the 14A screen', () => {
  const words: string[] = [...BUILD_GROUPS, ...BUILD_PRESETS.map((p) => p.name)]
  for (const s of BUILD_SLOT_NAMES) words.push(BUILD_SLOTS[s].label, ...BUILD_SLOTS[s].options)
  for (const w of words) assert.equal(screen(w).admissible, true, w)
})
