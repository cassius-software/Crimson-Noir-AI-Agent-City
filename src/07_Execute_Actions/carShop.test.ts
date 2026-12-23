// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It holds the workshop's price list (carShop.ts) to what the progression record relies
 * on: every sold option has one number for ever, inside its slot's block, inside the `car` unlock space, and no two
 * share one; the blocks do not overlap and each is wide enough for its slot's bits; colours and the car as it came
 * are never sold; a level and a price are real numbers inside the progression's own range; the second vinyl layer is
 * sold under the first's lines; what a build wears unbought is held, a build is fitted back to what is owned, and a
 * line is taken off every slot that wears it; and a purchase goes through the progression keeper's own gate: refused
 * below its level or its price, bought once, the credits taken once, remembered across a reload.
 * What breaks if it is removed? A new option could take a number another part was bought under (a player would own a
 * part they never paid for, or lose one they did), or a preset could be kept without buying what it wears.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { AT, MAX_LEVEL, STARTING_CREDITS, UNLOCK_SPACE } from '../02_Define_The_Rules/progression.ts'
import { screen } from '../02_Define_The_Rules/conduct.ts'
import type { ProfileStore } from '../05_Observe_Environment/profile.ts'
import { BUILD_PRESETS, BUILD_SLOTS, BUILD_SLOT_NAMES, STOCK, optionCount, type Build, type BuildSlot } from './carBuild.ts'
import { CAR_LINES, LINES_END, LINE_BLOCK, buyLines, fitOwned, heldBy, lineFor, ownsWith, quote, totalOf, whyNot, withoutLine, type CarLine } from './carShop.ts'
import { createProgress } from './progress.ts'
import { progressionPurse, type Purse } from './shopkeeper.ts'
import { GATE } from './storeCatalog.ts'

/** The slots nobody pays for: the booth's colours. */
const FREE: readonly BuildSlot[] = ['paint', 'accent', 'vinylColour', 'vinyl2Colour']
/** The slots sold under another's lines. */
const SHARED: Readonly<Partial<Record<BuildSlot, BuildSlot>>> = { vinyl2: 'vinyl', vinyl2Finish: 'vinylFinish' }

function memory(): ProfileStore & { data: Map<string, string> } {
  const data = new Map<string, string>()
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => { data.set(k, v) }, removeItem: (k) => { data.delete(k) } }
}

/** A purse that owns `owned`, with `level` and `credits`, and buys by the gate's own rules. */
function purseOf(level: number, credits: number, owned: number[] = []): Purse & { spent: number } {
  const has = new Set(owned)
  const p = {
    spent: 0,
    level: () => level,
    credits: () => credits - p.spent,
    owns: (_space: string, index: number) => has.has(index),
    canBuy: (_space: string, index: number, levelReq: number, price: number) => (has.has(index) ? GATE.owned : level < levelReq ? GATE.level : credits - p.spent < price ? GATE.credits : GATE.bought),
    buy: (space: string, index: number, levelReq: number, price: number) => {
      const v = p.canBuy(space, index, levelReq, price)
      if (v === GATE.bought) { has.add(index); p.spent += price }
      return v
    },
    subscribe: () => () => {},
  }
  return p as unknown as Purse & { spent: number }
}

test('every sold option has one number for ever: in its block, in the car space, and no two share one', () => {
  const seen = new Map<number, string>()
  for (const line of CAR_LINES) {
    const block = LINE_BLOCK[line.slot]
    assert.ok(block, `${line.slot} has a block`)
    assert.equal(line.index, block[0] + line.value, `${line.name}: its block's start plus its option`)
    assert.ok(line.value >= 1 && line.value < block[1] && line.value < optionCount(line.slot), `${line.name}: an option of its slot`)
    assert.ok(line.index >= 0 && line.index < LINES_END && line.index < UNLOCK_SPACE.car.size, `${line.name}: inside the car space`)
    assert.equal(seen.get(line.index), undefined, `${line.name} shares ${line.index} with ${seen.get(line.index)}`)
    seen.set(line.index, line.name)
    assert.ok(Object.isFrozen(line))
  }
  assert.ok(Object.isFrozen(CAR_LINES))
  assert.ok(LINES_END <= UNLOCK_SPACE.car.size, 'room is left in the space for parts to come')
})

test('the blocks do not overlap, each holds its slot\'s bits, and together they end at LINES_END', () => {
  const blocks = (Object.entries(LINE_BLOCK) as [BuildSlot, readonly [number, number]][]).sort((a, b) => a[1][0] - b[1][0])
  let end = 0
  for (const [slot, [from, size]] of blocks) {
    assert.ok(from >= end, `${slot} starts at ${from}, after the block before it ends at ${end}`)
    const bits = BUILD_SLOTS[slot].at[2]
    assert.equal(size, 2 ** bits, `${slot}: ${size} numbers for ${bits} bits, so an option added later has its number already`)
    end = from + size
  }
  assert.equal(end, LINES_END)
  // The numbers are the record's: pinned, so a reordering here cannot move a bought part.
  assert.deepEqual(LINE_BLOCK.finish, [0, 8])
  assert.deepEqual(LINE_BLOCK.rim, [36, 32])
  assert.deepEqual(LINE_BLOCK.spoiler, [148, 16])
  assert.deepEqual(LINE_BLOCK.glow, [204, 16])
  assert.deepEqual(LINE_BLOCK.vinyl, [232, 32])
  assert.deepEqual(LINE_BLOCK.vinylFinish, [264, 4])
  assert.equal(lineFor('spoiler', 7)?.index, 155)
  assert.equal(lineFor('rim', 1)?.index, 37)
  assert.equal(lineFor('vinylFinish', 3)?.index, 267)
})

test('colours and the car as it came are never sold; every other option of every other slot is', () => {
  for (const slot of BUILD_SLOT_NAMES) {
    assert.equal(lineFor(slot, 0), null, `${slot}: as it came is free`)
    assert.equal(lineFor(slot, optionCount(slot)), null, `${slot}: no such option`)
    for (let value = 1; value < optionCount(slot); value++) {
      const line = lineFor(slot, value)
      if (FREE.includes(slot)) { assert.equal(line, null, `${slot} ${value}: a colour is free`); continue }
      assert.ok(line, `${slot} ${value} is sold`)
      assert.equal(line.slot, SHARED[slot] ?? slot)
      assert.equal(line.value, value)
    }
    if (FREE.includes(slot)) assert.equal(LINE_BLOCK[slot], undefined, `${slot} keeps no numbers`)
  }
  // The second layer is sold under the first's lines: one purchase, both layers.
  for (let v = 1; v < optionCount('vinyl'); v++) assert.equal(lineFor('vinyl2', v), lineFor('vinyl', v))
  for (let v = 1; v < optionCount('vinylFinish'); v++) assert.equal(lineFor('vinyl2Finish', v), lineFor('vinylFinish', v))
  assert.equal(optionCount('vinyl2'), optionCount('vinyl'))
  assert.equal(optionCount('vinyl2Finish'), optionCount('vinylFinish'))
})

test('a line\'s level and price are the progression\'s kind of numbers, and its name is one a player may read', () => {
  for (const line of CAR_LINES) {
    assert.ok(Number.isInteger(line.level) && line.level >= 1 && line.level <= MAX_LEVEL, `${line.name}: level ${line.level}`)
    assert.ok(Number.isInteger(line.price) && line.price >= 50 && line.price <= 20000 && line.price % 50 === 0, `${line.name}: ${line.price} credits`)
    assert.ok(line.name.startsWith(`${BUILD_SLOTS[line.slot].label}: `), line.name)
    assert.equal(screen(line.name).admissible, true, `${line.name} passes the conduct screen`)
  }
  assert.ok(CAR_LINES.some((l) => l.level === 1 && l.price <= STARTING_CREDITS), 'a new operator can buy something on the first day')
  assert.ok(CAR_LINES.filter((l) => l.level === 1).length >= 12, 'a first level has a real choice')
  assert.ok(CAR_LINES.length >= 180, `${CAR_LINES.length} lines`)
})

test('what a build wears unbought is held, each line once; owning it all holds nothing', () => {
  const none = ownsWith(purseOf(1, 0))
  assert.deepEqual(heldBy(STOCK, none), [])
  for (const preset of BUILD_PRESETS) {
    const held = heldBy(preset.build, none)
    assert.equal(new Set(held).size, held.length, `${preset.id}: no line twice`)
    for (const slot of BUILD_SLOT_NAMES) {
      const line = lineFor(slot, preset.build[slot])
      if (line) assert.ok(held.includes(line), `${preset.id}: ${line.name} is held`)
    }
    assert.equal(totalOf(held), held.reduce((s, l) => s + l.price, 0))
    const all = ownsWith(purseOf(1, 0, held.map((l) => l.index)))
    assert.deepEqual(heldBy(preset.build, all), [], `${preset.id}: all owned`)
    assert.equal(fitOwned(preset.build, STOCK, all), preset.build, 'the same build when everything it wears is owned')
  }
  // One design on both layers is one line.
  const twice: Build = { ...STOCK, vinyl: 4, vinyl2: 4, vinylFinish: 2, vinyl2Finish: 2 }
  assert.deepEqual(heldBy(twice, none).map((l) => l.index), [lineFor('vinyl', 4)!.index, lineFor('vinylFinish', 2)!.index])
  assert.equal(totalOf([]), 0)
})

test('a build is fitted back to what is owned: an unbought slot goes back to what was kept, or to the car as it came', () => {
  const wing = lineFor('spoiler', 3)!, lip = lineFor('frontBumper', 1)!, rim = lineFor('rim', 5)!
  const owns = ownsWith(purseOf(1, 0, [lip.index]))
  const kept: Build = { ...STOCK, paint: 7, frontBumper: 1, rim: 2 }
  const tried: Build = { ...STOCK, paint: 12, accent: 3, frontBumper: 1, spoiler: 3, rim: 5 }
  const fitted = fitOwned(tried, kept, owns)
  assert.equal(fitted.paint, 12, 'a colour is free: kept as tried')
  assert.equal(fitted.accent, 3)
  assert.equal(fitted.frontBumper, 1, 'owned: kept')
  assert.equal(fitted.spoiler, 0, 'not owned, and the kept build had none: as it came')
  assert.equal(fitted.rim, 0, 'not owned, and the kept build\'s rim is not owned either: as it came')
  assert.ok(Object.isFrozen(fitted))
  assert.deepEqual(heldBy(fitted, owns), [])
  // With the kept rim owned, the slot goes back to it.
  const owns2 = ownsWith(purseOf(1, 0, [lip.index, lineFor('rim', 2)!.index]))
  assert.equal(fitOwned(tried, kept, owns2).rim, 2)
  assert.equal(fitOwned(tried, kept, ownsWith(purseOf(1, 0, [lip.index, wing.index, rim.index]))), tried)
})

test('a line is taken off every slot that wears it and nothing else', () => {
  const none = ownsWith(purseOf(1, 0))
  const design = lineFor('vinyl', 6)!
  const b: Build = { ...STOCK, vinyl: 6, vinyl2: 6, vinylColour: 4, spoiler: 2 }
  const off = withoutLine(b, STOCK, design, none)
  assert.equal(off.vinyl, 0)
  assert.equal(off.vinyl2, 0)
  assert.equal(off.spoiler, 2, 'another line stays')
  assert.equal(off.vinylColour, 4)
  assert.equal(withoutLine(b, STOCK, lineFor('roof', 1)!, none), b, 'the same build when no slot wears it')
  // Back to what was kept there, when that is owned and is not the line itself.
  const kept: Build = { ...STOCK, spoiler: 1 }
  const owns = ownsWith(purseOf(1, 0, [lineFor('spoiler', 1)!.index]))
  assert.equal(withoutLine(b, kept, lineFor('spoiler', 2)!, owns).spoiler, 1)
  assert.equal(withoutLine({ ...b, spoiler: 1 }, kept, lineFor('spoiler', 1)!, owns).spoiler, 0, 'taking off the kept line itself leaves the slot as it came')
})

test('the gate\'s words: owned, a level short, credits short, for sale', () => {
  const line: CarLine = lineFor('finish', 2)!
  assert.equal(whyNot(line, GATE.owned, 0), 'owned')
  assert.equal(whyNot(line, GATE.level, 0), `needs level ${line.level}`)
  assert.match(whyNot(line, GATE.credits, 100), /needs 800 more credits/)
  assert.match(whyNot(line, GATE.bought, 5000), /900/)
  assert.equal(whyNot(line, GATE.unavailable, 0), 'not for sale')
  assert.equal(quote(line, purseOf(1, 5000)), GATE.level)
  assert.equal(quote(line, purseOf(line.level, 10)), GATE.credits)
  assert.equal(quote(line, purseOf(line.level, line.price)), GATE.bought)
  assert.equal(quote(line, purseOf(1, 0, [line.index])), GATE.owned, 'owned comes before the level')
})

test('lines are bought in order, each on its own verdict; a refused one does not stop the ones after it', () => {
  const dear = lineFor('finish', 7)!, cheap = lineFor('trim', 1)!, mid = lineFor('finish', 1)!
  const purse = purseOf(1, 500)
  const results = buyLines([dear, mid, cheap, mid], purse)
  assert.deepEqual(results.map((r) => r.verdict), [GATE.level, GATE.bought, GATE.bought, GATE.owned])
  assert.equal(purse.spent, mid.price + cheap.price)
  assert.match(results[0].message, /needs level 10/)
  assert.match(results[1].message, /bought for 300 cr; 200 cr left/)
  assert.match(results[3].message, /owned/)
  const short = buyLines([lineFor('rim', 1)!], purseOf(1, 100))
  assert.equal(short[0].verdict, GATE.credits)
  assert.match(short[0].message, /needs 300 more credits/)
})

test('through the progression keeper: a new operator buys a first-level part once, and it is still owned after a reload', () => {
  const s = memory()
  const progress = createProgress({ store: s, seed: () => 1337, now: () => 0 })
  const purse = progressionPurse(progress)
  assert.equal(purse.level(), 1)
  assert.equal(purse.credits(), STARTING_CREDITS)
  const line = CAR_LINES.find((l) => l.level === 1 && l.price <= STARTING_CREDITS)!
  const dear = CAR_LINES.find((l) => l.level === 1 && l.price > STARTING_CREDITS)!
  const high = CAR_LINES.find((l) => l.level > 1)!
  assert.equal(quote(line, purse), GATE.bought)
  assert.equal(quote(dear, purse), GATE.credits)
  assert.equal(quote(high, purse), GATE.level)
  let told = 0
  const off = purse.subscribe(() => { told++ })
  const [bought, again] = buyLines([line, line], purse)
  off()
  assert.equal(bought.verdict, GATE.bought, bought.message)
  assert.equal(again.verdict, GATE.owned)
  assert.equal(told, 1, 'one change told')
  assert.equal(purse.credits(), STARTING_CREDITS - line.price, 'the price taken once')
  assert.equal(progress.record[AT.credits], STARTING_CREDITS - line.price)
  assert.equal(progress.owns('car', line.index), true, 'its own bit in the car space')
  assert.equal(ownsWith(purse)(line), true)
  assert.equal(progress.owns('look', line.index), false, 'and in no other space')
  assert.deepEqual(heldBy({ ...STOCK, [line.slot]: line.value }, ownsWith(purse)), [])
  const later = progressionPurse(createProgress({ store: s, seed: () => 1, now: () => 0 }))
  assert.equal(later.owns('car', line.index), true, 'kept across a reload')
  assert.equal(later.credits(), STARTING_CREDITS - line.price)
  assert.equal(quote(line, later), GATE.owned)
})
