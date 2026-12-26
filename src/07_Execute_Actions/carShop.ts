// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the workshop's price list and the rule a build passes before it is kept: which
 * options of a build (carBuild.ts) are sold, each with the operator level it asks, its price in civic credits and the
 * bit it owns in the progression record's `car` unlock space (02_Define_The_Rules/progression.ts UNLOCK_SPACE, through
 * the same purchase gate the storefronts use, shopkeeper.ts Purse). A part is a licence, like a piece of furniture:
 * bought once, it fits every car of the operator's that can take it. Colours are the booth's and cost nothing (the
 * paint, the second colour and a vinyl's colour); the car as it came (every slot's option 0) is never sold; a vinyl
 * design or finish bought for one layer is owned for both. What a build wears that nobody bought is `heldBy`; a build
 * with those put back is `fitOwned`, so a preset, a pasted code or a drawn build is worn with what is owned and the
 * card says what the workshop still holds. A try-on is the card's own business: nothing here stops a part being
 * looked at, only kept.
 * A line's number is its slot's block plus its option, fixed here once and for ever (the record remembers the bit).
 * What breaks if it is removed? Every part is free, and the credits and levels a player earns buy nothing for a car.
 */
import { UNLOCK_SPACE } from '../02_Define_The_Rules/progression.ts'
import { BUILD_SLOTS, BUILD_SLOT_NAMES, optionCount, optionName, type Build, type BuildSlot } from './carBuild.ts'
import { GATE, credits as creditWords, type GateVerdict } from './storeCatalog.ts'
import type { Purse } from './shopkeeper.ts'

/** The slot whose lines a slot is sold under: the second vinyl layer shares the first's designs and finishes. */
const SOLD_AS: Readonly<Partial<Record<BuildSlot, BuildSlot>>> = Object.freeze({ vinyl2: 'vinyl', vinyl2Finish: 'vinylFinish' })

/**
 * Where each sold slot's lines start in the `car` space, and how many indices it keeps (two to the power of its
 * bits, so an option added later already has its number). Fixed for ever. A slot not named here is free.
 */
export const LINE_BLOCK: Readonly<Partial<Record<BuildSlot, readonly [from: number, size: number]>>> = Object.freeze({
  finish: [0, 8], twoTone: [8, 8], trim: [16, 4], glass: [20, 8], cabin: [28, 8],
  rim: [36, 32], rimSize: [68, 8], rimFinish: [76, 8], rimLip: [84, 4], tyre: [88, 4], caliper: [92, 8], cap: [100, 4],
  ride: [104, 8], camber: [112, 4], track: [116, 4],
  frontBumper: [120, 8], rearBumper: [128, 8], skirts: [136, 4], bonnet: [140, 8], spoiler: [148, 16], roof: [164, 8], flares: [172, 4],
  exhaust: [176, 8], partFinish: [184, 4],
  headlamp: [188, 8], tailLamp: [196, 4], running: [200, 4], glow: [204, 16], glowMode: [220, 4], cabinGlow: [224, 8],
  vinyl: [232, 32], vinylFinish: [264, 4],
  // The Performance group (carBuild.ts word 5, carPerf.ts): four indices a slot.
  intake: [268, 4], exhaustSystem: [272, 4], engine: [276, 4], boost: [280, 4], map: [284, 4], finalDrive: [288, 4],
  compound: [292, 4], brakes: [296, 4], springs: [300, 4], weight: [304, 4],
})
/** One past the last index a block uses today; the rest of the space is kept for parts to come. */
export const LINES_END = 308

/** [level, price] of each option from 1 up, by sold slot. A single pair prices every option of the slot alike. */
type Tag = readonly [level: number, price: number]
const PRICES: Readonly<Partial<Record<BuildSlot, readonly Tag[]>>> = Object.freeze({
  finish: [[1, 300], [3, 900], [5, 1800], [2, 600], [2, 700], [8, 6000], [10, 12000]],
  twoTone: [[2, 450]],
  trim: [[1, 150], [3, 600], [6, 2400]],
  glass: [[1, 200], [2, 350], [4, 900], [4, 900], [4, 900], [4, 900], [7, 2500]],
  cabin: [[2, 500], [2, 500], [3, 700], [3, 700], [3, 700], [4, 900], [6, 2600]],
  rim: [[1, 400], [2, 650], [2, 650], [3, 900], [3, 950], [4, 1400], [4, 1500], [5, 1800], [6, 2600], [6, 2800], [7, 3600], [5, 1900], [8, 4800], [1, 250], [3, 800]],
  rimSize: [[1, 200], [2, 400], [4, 800], [6, 1600], [8, 3200], [10, 6400]],
  rimFinish: [[1, 200], [1, 200], [5, 1500], [6, 2200], [3, 600], [2, 300], [3, 500]],
  rimLip: [[3, 500], [4, 700], [6, 1500]],
  tyre: [[2, 300], [2, 250], [2, 250]],
  caliper: [[2, 350], [2, 350], [2, 350], [2, 350], [2, 350], [1, 200], [1, 200]],
  cap: [[6, 2400], [4, 900], [3, 600]],
  ride: [[2, 500], [4, 1100], [7, 2800], [2, 500], [5, 1600]],
  camber: [[3, 400], [5, 900], [8, 2000]],
  track: [[2, 250], [4, 600], [6, 1200]],
  frontBumper: [[1, 350], [4, 1200], [3, 800], [7, 2600], [3, 900], [2, 500]],
  rearBumper: [[1, 350], [4, 1300], [7, 2800], [2, 450]],
  skirts: [[1, 300], [4, 1000], [2, 450]],
  bonnet: [[2, 600], [4, 1300], [3, 900], [5, 1700], [6, 2100]],
  spoiler: [[1, 300], [3, 800], [3, 1000], [5, 1800], [7, 3000], [9, 5200], [11, 8000], [2, 600], [5, 1800], [6, 2400]],
  roof: [[5, 1500], [1, 300], [3, 900], [4, 1200], [1, 150]],
  flares: [[2, 400], [5, 1600], [9, 6500]],
  exhaust: [[1, 300], [3, 800], [6, 2400], [5, 1700], [4, 1300], [4, 1300]],
  partFinish: [[1, 200], [6, 3000], [2, 400]],
  headlamp: [[1, 250], [3, 600], [2, 400], [2, 400], [5, 1000], [5, 1000]],
  tailLamp: [[2, 400], [4, 900], [6, 1800]],
  running: [[2, 450], [2, 450], [5, 1200]],
  glow: [[3, 800]],
  glowMode: [[4, 500], [5, 800], [7, 1500]],
  cabinGlow: [[2, 400]],
  vinyl: [[1, 250], [1, 250], [1, 250], [1, 250], [1, 250], [2, 450], [2, 450], [3, 600], [4, 900], [3, 600], [5, 1200], [2, 400], [6, 1600], [5, 1300], [3, 600], [2, 400], [2, 350], [4, 900], [8, 2400]],
  vinylFinish: [[1, 150], [3, 500], [6, 1500]],
  // Performance is the long earn: each stage asks more level and more credits than the one before, and the parts that
  // change a car most (an engine build, forced induction, a race shell) are the last a garage affords.
  intake: [[2, 600], [5, 1800], [9, 5200]],
  exhaustSystem: [[2, 700], [5, 2000], [8, 4800]],
  engine: [[4, 2400], [8, 6500], [11, 14000]],
  boost: [[6, 5200], [10, 11000], [8, 7800]],
  map: [[3, 900], [6, 2600], [10, 6000]],
  finalDrive: [[4, 1500], [4, 1500]],
  compound: [[2, 800], [6, 2800], [10, 7000]],
  brakes: [[2, 600], [5, 2200], [9, 5600]],
  springs: [[3, 900], [6, 2600], [9, 5400]],
  weight: [[4, 1400], [7, 3600], [11, 9000]],
})

/** One line of the price list: an option of a slot, its number in the `car` space, the level it asks and its price. */
export interface CarLine {
  readonly index: number
  readonly slot: BuildSlot
  readonly value: number
  /** "Spoiler: swan-neck wing". */
  readonly name: string
  readonly level: number
  readonly price: number
}

function build(): { lines: readonly CarLine[]; at: ReadonlyMap<string, CarLine> } {
  const lines: CarLine[] = []
  const at = new Map<string, CarLine>()
  for (const slot of BUILD_SLOT_NAMES) {
    const block = LINE_BLOCK[slot], tags = PRICES[slot]
    if (!block || !tags) continue
    for (let value = 1; value < optionCount(slot); value++) {
      const tag = tags.length === 1 ? tags[0] : tags[value - 1]
      if (!tag) throw new Error(`carShop: ${slot} option ${value} has no price`)
      if (value >= block[1]) throw new Error(`carShop: ${slot} option ${value} is outside its block`)
      const line: CarLine = Object.freeze({ index: block[0] + value, slot, value, name: `${BUILD_SLOTS[slot].label}: ${optionName(slot, value)}`, level: tag[0], price: tag[1] })
      lines.push(line)
      at.set(`${slot}:${value}`, line)
    }
    if (tags.length !== 1 && tags.length !== optionCount(slot) - 1) throw new Error(`carShop: ${slot} has ${tags.length} prices for ${optionCount(slot) - 1} options`)
  }
  if (lines.some((l) => l.index >= UNLOCK_SPACE.car.size || l.index >= LINES_END)) throw new Error('carShop: a line is outside the car space')
  return { lines: Object.freeze(lines), at }
}
const BUILT = build()

/** Every line of the price list, in the catalogue's slot order. */
export const CAR_LINES: readonly CarLine[] = BUILT.lines

/** The line that sells option `value` of slot `slot`, or null: a free slot, the car as it came, or no such option. */
export function lineFor(slot: BuildSlot, value: number): CarLine | null {
  return BUILT.at.get(`${SOLD_AS[slot] ?? slot}:${value}`) ?? null
}

/** Whether `index` in the `car` space is owned (the purse's `owns`, as the workshop asks it). */
export type OwnsLine = (line: CarLine) => boolean

/** The purse's answer for a line. */
export const ownsWith = (purse: Pick<Purse, 'owns'>): OwnsLine => (line) => purse.owns('car', line.index)

/** The lines `b` wears that are not owned, each once, in slot order. */
export function heldBy(b: Build, owns: OwnsLine): CarLine[] {
  const held: CarLine[] = []
  for (const slot of BUILD_SLOT_NAMES) {
    const line = lineFor(slot, b[slot])
    if (line && !owns(line) && !held.includes(line)) held.push(line)
  }
  return held
}

/** What the lines come to, in credits. */
export const totalOf = (lines: readonly CarLine[]): number => lines.reduce((sum, l) => sum + l.price, 0)

/**
 * `b` as it may be kept: every slot wearing a line nobody bought put back to what `kept` wears there when that is
 * owned or free, else to the car as it came. The same object when everything it wears is owned.
 */
export function fitOwned(b: Build, kept: Build, owns: OwnsLine): Build {
  let out: Record<BuildSlot, number> | null = null
  for (const slot of BUILD_SLOT_NAMES) {
    const line = lineFor(slot, b[slot])
    if (!line || owns(line)) continue
    const back = lineFor(slot, kept[slot])
    out ??= { ...b }
    out[slot] = !back || owns(back) ? kept[slot] : 0
  }
  return out ? Object.freeze(out) : b
}

/**
 * `b` with `line` taken off: every slot that wears it (a vinyl design may be on both layers) put back to what `kept`
 * wears there when that is owned or free, else to the car as it came. The same object when no slot wears it.
 */
export function withoutLine(b: Build, kept: Build, line: CarLine, owns: OwnsLine): Build {
  let out: Record<BuildSlot, number> | null = null
  for (const slot of BUILD_SLOT_NAMES) {
    if (lineFor(slot, b[slot]) !== line) continue
    const back = lineFor(slot, kept[slot])
    out ??= { ...b }
    out[slot] = back !== line && (!back || owns(back)) ? kept[slot] : 0
  }
  return out ? Object.freeze(out) : b
}

/** What a purchase of one line came to, in the gate's words. */
export interface LineResult { readonly line: CarLine; readonly verdict: GateVerdict; readonly message: string }

/** Why a line is not bought, in the workshop's words (`balance` is the purse's credits). */
export function whyNot(line: CarLine, verdict: GateVerdict, balance: number): string {
  switch (verdict) {
    case GATE.owned: return 'owned'
    case GATE.level: return `needs level ${line.level}`
    case GATE.credits: return `needs ${Math.max(0, line.price - balance).toLocaleString('en-CA')} more credits`
    case GATE.bought: return creditWords(line.price)
    default: return 'not for sale'
  }
}

/** What buying `line` would come to now, without buying. */
export function quote(line: CarLine, purse: Pick<Purse, 'owns' | 'canBuy'>): GateVerdict {
  return purse.owns('car', line.index) ? GATE.owned : purse.canBuy('car', line.index, line.level, line.price)
}

/**
 * Buys `lines` through the purse, in order, each on its own verdict: a line the level or the credits refuse is left
 * and said, and the ones after it are still tried (a cheaper part further down may still be afforded).
 */
export function buyLines(lines: readonly CarLine[], purse: Purse): LineResult[] {
  return lines.map((line) => {
    if (purse.owns('car', line.index)) return { line, verdict: GATE.owned, message: `${line.name}: owned` }
    const verdict = purse.buy('car', line.index, line.level, line.price)
    return {
      line, verdict,
      message: verdict === GATE.bought ? `${line.name} bought for ${creditWords(line.price)}; ${creditWords(purse.credits())} left` : `${line.name}: ${whyNot(line, verdict, purse.credits())}`,
    }
  })
}
