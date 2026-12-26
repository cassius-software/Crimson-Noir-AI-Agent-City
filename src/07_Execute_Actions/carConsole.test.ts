// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It holds the console's `car` command (carConsole.ts) to the workshop's rules, over a host
 * that only remembers what it was asked to keep: it works on the car at the wheel's body style, on the one `car
 * style` named, and on the saloon on foot; a free slot is set and kept; a part nobody bought is refused with its
 * level and price and nothing is kept; `car buy` takes the price once, fits the part and keeps the build; a preset, a
 * code or a drawn build is kept without what the workshop still holds, says what that is, and `car buy` alone then
 * buys what can be afforded and fits it; a part a body cannot carry is refused by name; and every refusal is a reason
 * a player can act on, with nothing kept and nothing spent.
 * What breaks if it is removed? The console could keep a part that was never bought, charge twice, or fit a boot-lid
 * wing to a van.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { VEHICLE_KINDS, type VehicleKind } from './car.ts'
import { BUILD_PRESETS, BUILD_SLOT_NAMES, STOCK, fitBuild, formatBuildCode, isStock, presetById, sameBuild, type Build } from './carBuild.ts'
import { CAR_STYLES, createCarConsole, styleByName, type CarHost } from './carConsole.ts'
import { heldBy, lineFor, ownsWith, totalOf } from './carShop.ts'
import type { Purse } from './shopkeeper.ts'
import { GATE } from './storeCatalog.ts'
import type { CarBridge } from './terminal/bridge.ts'

type KindId = VehicleKind['id']

/** A host that remembers what it keeps, with a purse of `level` and `credits`. */
function host(level: number, credits: number, wheel: KindId | null = 'sedan'): CarHost & { kept: Map<KindId, Build>; keeps: [KindId, Build][]; wheel: KindId | null; spent: () => number; owned: Set<number> } {
  const owned = new Set<number>()
  let spent = 0
  const purse: Purse = {
    level: () => level,
    credits: () => credits - spent,
    owns: (_s, index) => owned.has(index),
    canBuy: (_s, index, levelReq, price) => (owned.has(index) ? GATE.owned : level < levelReq ? GATE.level : credits - spent < price ? GATE.credits : GATE.bought),
    buy: (s, index, levelReq, price) => {
      const v = purse.canBuy(s, index, levelReq, price)
      if (v === GATE.bought) { owned.add(index); spent += price }
      return v
    },
    subscribe: () => () => {},
  }
  const h = {
    kept: new Map<KindId, Build>(), keeps: [] as [KindId, Build][], wheel, owned, spent: () => spent, purse,
    atWheel: () => h.wheel,
    build: (kind: KindId) => h.kept.get(kind) ?? STOCK,
    keep: (kind: KindId, build: Build) => { h.kept.set(kind, build); h.keeps.push([kind, build]) },
  }
  return h
}

test('the command is the bridge the terminal asks for, and a body style is found by its id or its name', () => {
  const bridge: CarBridge = createCarConsole(host(1, 0))
  assert.deepEqual(Object.keys(bridge).sort(), ['buy', 'parts', 'set', 'show', 'style'])
  assert.ok(Object.isFrozen(bridge))
  assert.deepEqual([...CAR_STYLES], VEHICLE_KINDS.map((k) => k.id))
  for (const k of VEHICLE_KINDS) {
    assert.equal(styleByName(k.id), k.id)
    assert.equal(styleByName(` ${k.name.toUpperCase()} `), k.id, k.name)
  }
  assert.equal(styleByName('hovercraft'), null)
  assert.equal(styleByName(''), null)
})

test('it works on the car at the wheel, on the one car style named, and on the saloon on foot', () => {
  const h = host(1, 0, 'suv')
  const c = createCarConsole(h)
  assert.match(c.show()[0], /^Security SUV \(at the wheel\)$/)
  assert.match(c.show().at(-1)!, /^code CN-0$/, 'as it came')
  h.wheel = null
  assert.equal(c.show()[0], VEHICLE_KINDS[0].name, 'on foot: the first body style')
  assert.match(c.style('coupe')[0], /working on the gullwing coupe/)
  h.wheel = 'suv'
  assert.equal(c.show()[0], 'Gullwing coupe', 'the named one, though an SUV is at the wheel')
  c.set({ kind: 'slot', slot: 'paint', value: '4' })
  assert.deepEqual(h.keeps.map(([k]) => k), ['coupe'])
  assert.match(c.style('AUTO')[0], /following the car at the wheel \(now the security suv\)/)
  assert.equal(c.show()[0], 'Security SUV (at the wheel)')
  assert.equal(c.show('Gullwing Coupe')[0], 'Gullwing coupe', 'show reads another body style without changing the one worked on')
  assert.equal(c.show()[0], 'Security SUV (at the wheel)')
  assert.throws(() => c.style('hovercraft'), /no body style named 'hovercraft': sedan, .*forklift, or auto/)
  assert.throws(() => c.show('hovercraft'), /no body style named 'hovercraft'/)
})

test('a free slot is set and kept; a part nobody bought is refused with what it asks, and nothing is kept', () => {
  const h = host(1, 150)
  const c = createCarConsole(h)
  const lines = c.set({ kind: 'slot', slot: 'paint', value: '7' })
  assert.equal(h.kept.get('sedan')!.paint, 7)
  assert.equal(lines.at(-1), `code ${formatBuildCode(h.kept.get('sedan')!)}`)
  c.set({ kind: 'slot', slot: 'Paint', value: 'factory' })
  assert.ok(isStock(h.kept.get('sedan')!), 'by name, in any case, back to the factory colour')
  h.keeps.length = 0
  const wing = lineFor('spoiler', 3)!
  assert.throws(() => c.set({ kind: 'slot', slot: 'spoiler', value: '3' }), new RegExp(`${wing.name.toLowerCase()} is not yours yet: level ${wing.level}, .*\\(car buy spoiler 3\\)`))
  assert.throws(() => c.set({ kind: 'slot', slot: 'wings', value: '3' }), /no slot named 'wings' \(car parts lists them\)/)
  assert.throws(() => c.set({ kind: 'slot', slot: 'spoiler', value: '99' }), /spoiler has no option '99' \(car parts spoiler lists them\)/)
  assert.throws(() => c.set({ kind: 'slot', slot: 'spoiler', value: 'banana' }), /spoiler has no option 'banana'/)
  assert.deepEqual(h.keeps, [], 'a refusal keeps nothing')
  assert.equal(h.spent(), 0)
  // A part its body cannot carry is refused by name, whatever is owned.
  h.wheel = 'van'
  h.owned.add(wing.index)
  assert.throws(() => c.set({ kind: 'slot', slot: 'spoiler', value: '3' }), /a logistics van takes no low wing spoiler \(car parts spoiler lists what fits\)/)
  assert.deepEqual(h.keeps, [])
  // Owned, on a body that carries it: set.
  h.wheel = 'sedan'
  c.set({ kind: 'slot', slot: 'spoiler', value: '3' })
  assert.equal(h.kept.get('sedan')!.spoiler, 3)
})

test('car buy takes the price once, fits the part and keeps the build; a short purse or a low level is a reason', () => {
  const h = host(1, 500)
  const c = createCarConsole(h)
  const rim = lineFor('rim', 1)!
  const lines = c.buy('rim', '1')
  assert.match(lines[0], new RegExp(`^${rim.name} bought for 400 cr; 100 cr left$`))
  assert.equal(h.kept.get('sedan')!.rim, 1)
  assert.equal(h.spent(), rim.price)
  assert.match(c.buy('rim', '1')[0], /owned/, 'again: owned, not charged')
  assert.equal(h.spent(), rim.price)
  assert.throws(() => c.buy('finish', '1'), /Finish: metallic: needs 200 more credits/)
  assert.throws(() => c.buy('spoiler', '5'), /Spoiler: high wing: needs level 7/)
  assert.throws(() => c.buy('paint', '3'), /signal red colour is free \(car paint 3 fits it\)/)
  assert.throws(() => c.buy('rim'), /buy takes a slot and an option/)
  assert.throws(() => c.buy(), /nothing is waiting to be bought/)
  assert.equal(h.keeps.length, 2, 'only the two purchases kept a build')
})

test('a whole build is kept without what the workshop still holds, says so, and car buy then buys what can be afforded', () => {
  const h = host(3, 2000)
  const c = createCarConsole(h)
  const track = fitBuild(presetById('track')!.build, 'sedan')
  const held = heldBy(track, () => false)
  assert.ok(held.length > 5 && totalOf(held) > 2000, 'the preset wears more than this purse can buy')
  const lines = c.set({ kind: 'preset', name: 'Track' })
  assert.match(lines[0], /^kept without what the workshop still holds \(.* cr; car buy buys it\): /)
  const kept = h.kept.get('sedan')!
  assert.deepEqual(heldBy(kept, ownsWith(h.purse)), [], 'nothing unbought is kept')
  assert.equal(kept.paint, track.paint, 'its colours are free and kept')
  assert.equal(h.spent(), 0)
  // car buy: every line the level and the credits allow, in order; the rest said and left off.
  const bought = c.buy()
  const owned = held.filter((l) => h.owned.has(l.index))
  assert.ok(owned.length > 0 && owned.length < held.length, `${owned.length} of ${held.length} bought`)
  assert.equal(h.spent(), totalOf(owned))
  assert.ok(h.spent() <= 2000)
  assert.equal(bought.filter((l) => / bought for /.test(l)).length, owned.length)
  assert.ok(bought.some((l) => /needs level|more credits/.test(l)), 'what was refused is said')
  const after = h.kept.get('sedan')!
  for (const line of owned) assert.equal(after[line.slot], line.value, `${line.name} is fitted`)
  assert.deepEqual(heldBy(after, ownsWith(h.purse)), [])
  // Still waiting for the rest: car buy again buys nothing more and charges nothing.
  const spent = h.spent()
  c.buy()
  assert.equal(h.spent(), spent)
  // A whole build that is all owned says nothing about the workshop.
  h.owned.clear()
  for (const l of held) h.owned.add(l.index)
  const all = c.set({ kind: 'preset', name: 'track' })
  assert.doesNotMatch(all[0], /kept without/)
  assert.ok(sameBuild(h.kept.get('sedan')!, track))
  assert.throws(() => c.buy(), /nothing is waiting/, 'nothing waits once a build was kept whole')
})

test('a code, a drawn build and the reset; a bad code or preset is refused and keeps nothing', () => {
  const h = host(20, 1_000_000)
  const c = createCarConsole(h)
  for (const l of BUILD_PRESETS.flatMap((p) => heldBy(p.build, () => false))) h.owned.add(l.index)
  const show = fitBuild(presetById('show')!.build, 'sedan')
  c.set({ kind: 'code', code: formatBuildCode(show).toLowerCase() })
  assert.ok(sameBuild(h.kept.get('sedan')!, show), 'a code, in any case')
  c.set({ kind: 'random', seed: 42 })
  const drawn = h.kept.get('sedan')!
  c.set({ kind: 'random', seed: 42 })
  assert.ok(sameBuild(h.kept.get('sedan')!, drawn), 'the same seed draws the same build')
  for (const s of BUILD_SLOT_NAMES) assert.ok(Number.isInteger(drawn[s]))
  c.set({ kind: 'random', seed: Number.NaN })
  assert.ok(h.kept.get('sedan'), 'no seed: one is drawn')
  c.set({ kind: 'reset' })
  assert.ok(isStock(h.kept.get('sedan')!))
  const n = h.keeps.length
  assert.throws(() => c.set({ kind: 'code', code: 'CN-ZZZZZ-ZZZZZ' }), /not a build code/)
  assert.throws(() => c.set({ kind: 'preset', name: 'rocket' }), /no preset named 'rocket': stock, executive, /)
  assert.equal(h.keeps.length, n)
  // A wagon wears a saloon's code with what it cannot carry left off.
  h.wheel = 'van'
  c.set({ kind: 'code', code: formatBuildCode({ ...STOCK, spoiler: 3, paint: 9 }) })
  assert.equal(h.kept.get('van')!.spoiler, 0)
  assert.equal(h.kept.get('van')!.paint, 9)
})

test('car parts lists the slots a body has, and a slot\'s options with what each asks', () => {
  const h = host(2, 1000)
  const c = createCarConsole(h)
  const all = c.parts()
  assert.match(all[0], /^Executive sedan · level 2 · 1,000 cr$/)
  assert.ok(all.some((l) => /^Paint: paint \(\d+\), finish \(\d+\)/.test(l)))
  assert.ok(all.some((l) => /^Body: .*spoiler \(\d+\)/.test(l)))
  assert.match(all.at(-1)!, /car parts <slot>/)
  h.owned.add(lineFor('spoiler', 1)!.index)
  h.kept.set('sedan', { ...STOCK, spoiler: 1 })
  const sp = c.parts('spoiler')
  assert.match(sp[0], /^Spoiler · Executive sedan · level 2 · 1,000 cr$/)
  assert.match(sp[1], /^ 0 .* free$/)
  assert.match(sp[2], /^ 1 .* owned {2}\(fitted\)$/)
  assert.match(sp[4], /level 3 · .* cr · needs level 3$/)
  assert.ok(sp.some((l) => /does not fit this body/.test(l)), 'a roof-edge spoiler does not fit a saloon')
  assert.ok(sp.some((l) => /level \d+ · [\d,]+ cr$/.test(l)), 'a part that can be bought now says only what it asks')
  assert.match(c.parts('paint')[1], /free/)
  assert.throws(() => c.parts('wings'), /no slot named 'wings'/)
  // A body with no bonnet lists no bonnet slot.
  h.wheel = 'coach'
  assert.ok(!c.parts().some((l) => /bonnet/.test(l)))
})

test('every description of a build carries its dyno sheet in one line, and a Performance part moves it', () => {
  const h = host(12, 100000)
  const c = createCarConsole(h)
  const stock = c.show()
  assert.equal(stock.at(-2), 'dyno 90 kW · 0 to 100 in 8.3 s · quarter mile 16.3 s · stops in 45.8 m · 1.00 g · top 180 km/h')
  assert.match(stock.at(-1)!, /^code CN-0$/, 'the code still closes it')
  // Forced induction, a soft tyre and the brakes to use it: more power, a shorter sprint, a shorter stop, more grip.
  c.buy('boost', '1')
  const tyres = c.buy('compound', '2')
  assert.match(tyres.at(-2)!, / stops in 45\.8 m · 1\.20 g /, 'a tyre alone corners harder; the factory brakes still set the stop')
  const built = c.buy('brakes', '1')
  const line = built.at(-2)!
  const read = (l: string): number[] => [...l.matchAll(/(\d+(?:\.\d+)?)/g)].map((m) => Number(m[1]))
  const [kw, , , sprint, quarter, stop, grip] = read(line), [kw0, , , sprint0, quarter0, stop0, grip0] = read(stock.at(-2)!)
  assert.ok(kw > kw0 * 1.25 && sprint < sprint0 && quarter < quarter0 && stop < stop0 && grip > grip0, line)
  // An electric body has its own sheet, and no part of a burning engine moves it.
  h.wheel = 'pod'
  assert.match(c.show().at(-2)!, /^dyno \d+ kW · 0 to 100 in \d+\.\d s · /)
  assert.throws(() => c.buy('boost', '1'), /takes no/)
})
