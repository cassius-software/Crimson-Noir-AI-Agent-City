// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It holds the saved garage (garageStore.ts) to what a returning player relies on: a build
 * kept for a body style is there after a reload, word for word, for every preset on every body; a stock build takes
 * its body style out; a build is fitted to its body on the way in and on the way out; and nothing a stranger, an old
 * version or a full disk leaves in storage is ever worn or thrown: no storage, a throwing store, text that is not
 * JSON, another version, an array, a kind that does not exist, words that are not a build, each is an empty garage or
 * a garage without that one kind.
 * What breaks if it is removed? A build could come back as a different car, or one bad entry could empty the garage
 * or stop the page starting.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { VEHICLE_KINDS } from '../07_Execute_Actions/car.ts'
import { BUILD_PRESETS, STOCK, buildFromSeed, fitBuild, isStock, packBuild, sameBuild, type Build } from '../07_Execute_Actions/carBuild.ts'
import { EMPTY_GARAGE, GARAGE_KEY, GARAGE_RECORD_VERSION, clearGarage, loadGarage, saveGarage, withGarageBuild, type Garage } from './garageStore.ts'
import type { ProfileStore } from './profile.ts'

function memory(): ProfileStore & { data: Map<string, string> } {
  const data = new Map<string, string>()
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => { data.set(k, v) }, removeItem: (k) => { data.delete(k) } }
}
const throwing: ProfileStore = {
  getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('quota') }, removeItem: () => { throw new Error('blocked') },
}
const raw = (s: ProfileStore & { data: Map<string, string> }, value: unknown): void => { s.data.set(GARAGE_KEY, typeof value === 'string' ? value : JSON.stringify(value)) }

test('a kept build is there after a reload, for every preset and drawn builds on every body', () => {
  const s = memory()
  let garage: Garage = EMPTY_GARAGE
  const want = new Map<string, Build>()
  VEHICLE_KINDS.forEach((kind, i) => {
    const preset = BUILD_PRESETS[1 + (i % (BUILD_PRESETS.length - 1))].build
    const build = i % 2 === 0 ? fitBuild(preset, kind.id) : buildFromSeed(1000 + i * 31, kind.id)
    garage = withGarageBuild(garage, kind.id, build)
    if (!isStock(build)) want.set(kind.id, build)
  })
  assert.equal(saveGarage(garage, s), true)
  const back = loadGarage(s)
  assert.deepEqual(Object.keys(back).sort(), [...want.keys()].sort())
  for (const [kind, build] of want) assert.ok(sameBuild(back[kind as keyof Garage]!, build), `${kind} comes back as it was kept`)
  // What is written is the version and the builds' words, nothing else.
  const stored = JSON.parse(s.data.get(GARAGE_KEY)!) as { v: number; builds: Record<string, number[]> }
  assert.deepEqual(Object.keys(stored).sort(), ['builds', 'v'])
  assert.equal(stored.v, GARAGE_RECORD_VERSION)
  for (const [kind, build] of want) assert.deepEqual(stored.builds[kind], packBuild(build))
  assert.ok(s.data.get(GARAGE_KEY)!.length < 4096, 'a full garage is a few hundred bytes')
  assert.equal(GARAGE_KEY, 'civic-simulation:garage:v1', 'the key a saved garage is found under')
})

test('a stock build takes its body style out; a build is fitted to its body; the garage is never changed in place', () => {
  const wing = { ...STOCK, spoiler: 3, paint: 5 }
  const a = withGarageBuild(EMPTY_GARAGE, 'sedan', wing)
  assert.ok(Object.isFrozen(a))
  assert.deepEqual(EMPTY_GARAGE, {}, 'the empty garage is still empty')
  assert.ok(sameBuild(a.sedan!, wing))
  // A van has no boot lid: the wing is fitted off, the paint stays.
  const v = withGarageBuild(a, 'van', wing)
  assert.equal(v.van!.spoiler, 0)
  assert.equal(v.van!.paint, 5)
  assert.ok(sameBuild(v.sedan!, wing), 'the other body style is untouched')
  const none = withGarageBuild(v, 'sedan', STOCK)
  assert.equal('sedan' in none, false, 'as it came: not kept')
  assert.ok(none.van)
  // A boot-lid wing alone on a van is the van as it came.
  assert.equal('van' in withGarageBuild(EMPTY_GARAGE, 'van', { ...STOCK, spoiler: 3 }), false)
  assert.equal(withGarageBuild(a, 'hovercraft' as never, wing), a, 'no such body style: the same garage')
})

test('nothing in storage is ever thrown or worn unless it is a garage', () => {
  assert.equal(loadGarage(null), EMPTY_GARAGE)
  assert.equal(saveGarage({ sedan: { ...STOCK, paint: 3 } }, null), false)
  assert.equal(loadGarage(throwing), EMPTY_GARAGE)
  assert.equal(saveGarage({ sedan: { ...STOCK, paint: 3 } }, throwing), false)
  assert.doesNotThrow(() => clearGarage(throwing))
  assert.doesNotThrow(() => clearGarage(null))
  const s = memory()
  assert.equal(loadGarage(s), EMPTY_GARAGE, 'nothing stored')
  const good = packBuild({ ...STOCK, paint: 3, rim: 2 })
  for (const bad of ['', 'not json', '[]', 'null', '7', '"text"', { v: 2, builds: { sedan: good } }, { builds: { sedan: good } }, { v: 1 }, { v: 1, builds: [] }, { v: 1, builds: 'x' }, 'x'.repeat(5000)]) {
    raw(s, bad)
    assert.deepEqual(loadGarage(s), {}, `${JSON.stringify(bad).slice(0, 40)} is no garage`)
  }
  // One bad kind does not take the others with it.
  raw(s, { v: 1, builds: { sedan: good, coupe: 'words', suv: [1, 2], van: [0xffffffff, 0xffffffff, 0, 0, 0, 0, 0, 0], hovercraft: good, pod: good.map(() => 0) } })
  const g = loadGarage(s)
  assert.deepEqual(Object.keys(g), ['sedan'])
  assert.equal(g.sedan!.paint, 3)
  assert.equal(g.sedan!.rim, 2)
})

test('a saved garage holds only real builds, fitted, and clearing it forgets every one', () => {
  const s = memory()
  // A hand-made garage with a stock entry and a part its body cannot carry.
  const odd = { sedan: STOCK, van: { ...STOCK, spoiler: 3, paint: 9 } } as Garage
  assert.equal(saveGarage(odd, s), true)
  const stored = JSON.parse(s.data.get(GARAGE_KEY)!) as { builds: Record<string, number[]> }
  assert.deepEqual(Object.keys(stored.builds), ['van'], 'a stock build is not written')
  assert.equal(loadGarage(s).van!.spoiler, 0, 'fitted on the way out')
  assert.equal(loadGarage(s).van!.paint, 9)
  clearGarage(s)
  assert.equal(s.data.has(GARAGE_KEY), false)
  assert.equal(loadGarage(s), EMPTY_GARAGE)
  assert.equal(saveGarage(EMPTY_GARAGE, s), true)
  assert.deepEqual(JSON.parse(s.data.get(GARAGE_KEY)!), { v: 1, builds: {} })
})
