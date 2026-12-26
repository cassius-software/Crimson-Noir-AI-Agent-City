// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It pins the saved looks (savedLooks.ts): what a name may be, the eight places and the
 * ninth's refusal, replacing, removing and putting back, the round trip through storage and every way storage can be
 * wrong (corrupt, oversized, blocked, written by hand or by an older page), two open tabs that keep each other's looks,
 * one word to each listener per change, and the console's four verbs over the places.
 * What breaks if it is removed? A bad entry could lose the good ones with it, or a name the city does not show could
 * reach the card.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { LOOK_V4_SLOTS, formatLookCode, lookFromSeed, parseLookCode, withLookSlot, type Look } from '../03_Spawn_Agents/look.ts'
import type { ProfileStore } from './profile.ts'
import { SAVED_LOOKS_KEY, SAVED_LOOK_SLOTS, SAVED_NAME_MAX, SavedLooks, savedLooksBridge, savedNameProblem } from './savedLooks.ts'

/** A Map-backed Web Storage, like profile.test.ts's. */
const mapStore = (): ProfileStore & { map: Map<string, string> } => {
  const map = new Map<string, string>()
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => { map.set(k, v) }, removeItem: (k) => { map.delete(k) } }
}
const [A, B, C] = [1, 2, 3].map(lookFromSeed) as [Look, Look, Look]
const names = (s: SavedLooks) => s.slots().map((p) => p?.name ?? null)
const put = (looks: unknown, v: unknown = 1) => {
  const store = mapStore()
  store.map.set(SAVED_LOOKS_KEY, JSON.stringify({ v, looks }))
  return store
}
const SHAPE = "a look's name is letters, digits, spaces, hyphens and apostrophes"
const ONLY_NUMBER = "a look's name cannot be only a number: a number is a place"

test('names: trimmed and folded, 1 to 24 characters, plain characters only, screened, never a bare number', () => {
  const s = new SavedLooks(null)
  s.save(A, '  Sunday \t  best ')
  s.save(B, 'Zo\u00eb\u2019s 2nd-best')
  assert.deepEqual(names(s).slice(0, 2), ['Sunday best', "Zo\u00eb's 2nd-best"], 'a phone\'s curly apostrophe is the plain one')
  assert.equal(savedNameProblem('x'.repeat(SAVED_NAME_MAX)), null)
  assert.equal(savedNameProblem(`  ${'x'.repeat(SAVED_NAME_MAX)}  `), null, 'the length is counted after trimming')
  assert.equal(savedNameProblem('x'.repeat(SAVED_NAME_MAX + 1)), "a look's name is at most 24 characters")
  for (const n of ['', '   ']) assert.equal(savedNameProblem(n), 'a look needs a name')
  for (const n of ['a/b', 'a<b>', 'hi!', "-'-", 'a\u200bb', 'ab\u202ec', 'smile \u{1F600}', '\u3164', `a${'\u0301'.repeat(9)}`]) assert.equal(savedNameProblem(n), SHAPE, JSON.stringify(n))
  for (const n of ['3', '42', '1 2']) assert.equal(savedNameProblem(n), ONLY_NUMBER, n)
  assert.equal(savedNameProblem('look 3'), null)
  assert.match(savedNameProblem('shit')!, /^not a name the city can keep/)
  for (const n of ['', 'a/b', '3', 'shit', 'x'.repeat(25)]) {
    assert.throws(() => s.save(C, n), Error, n)
    assert.throws(() => s.rename(0, n), Error, n)
  }
  assert.deepEqual(names(s), ['Sunday best', "Zo\u00eb's 2nd-best", null, null, null, null, null, null], 'a refused name changes nothing')
})

test('names are unique without regard to case, and a place may keep or recase its own', () => {
  const s = new SavedLooks(null)
  s.save(A, 'Office')
  s.save(B, 'Evening')
  assert.throws(() => s.save(C, 'OFFICE'), { message: "there is already a look named 'Office'" })
  assert.throws(() => s.rename(1, 'office'), { message: "there is already a look named 'Office'" })
  s.rename(0, 'office')
  s.rename(1, 'Late')
  assert.deepEqual(names(s).slice(0, 2), ['office', 'Late'])
  assert.throws(() => s.rename(5, 'Early'), { message: 'there is no look in place 6' })
})

test('find: a name without regard to case, or a number 1 to 8 with a look there', () => {
  const s = new SavedLooks(null)
  s.save(A, 'Office', 2)
  assert.equal(s.find(' oFFice '), 2)
  assert.equal(s.find('3'), 2)
  for (const w of ['1', '0', '9', '-1', '2.5', 'offic', '']) assert.equal(s.find(w), -1, w)
})

test('eight places: the first free one and its number by default, a ninth refused, naming a place replaces it', () => {
  const s = new SavedLooks(null)
  assert.equal(s.slots().length, SAVED_LOOK_SLOTS)
  assert.ok(s.slots().every((p) => p === null))
  s.save(A, 'look 2', 4)
  assert.equal(s.save(A), 0)
  assert.equal(s.save(B), 1)
  assert.deepEqual(names(s).slice(0, 5), ['look 1', 'look 3', null, null, 'look 2'], 'a name another place has is passed over')
  while (s.slots().includes(null)) s.save(C)
  assert.equal(new Set(names(s)).size, SAVED_LOOK_SLOTS)
  for (const n of [undefined, 'Ninth']) assert.throws(() => s.save(A, n), { message: 'all eight places are taken: name one to replace it, or forget one' })
  assert.equal(s.save(B, 'Ninth', 6), 6)
  assert.deepEqual(s.slots()[6], { name: 'Ninth', look: B })
  assert.equal(s.save(A, undefined, 6), 6)
  assert.deepEqual(s.slots()[6], { name: 'Ninth', look: A }, 'replaced without a name, a place keeps its own')
  for (const slot of [-1, 8, 1.5, Number.NaN]) assert.throws(() => s.save(A, 'x', slot), { message: 'the places are numbered 1 to 8' })
  assert.throws(() => s.save({ ...A, body: 99 } as unknown as Look, 'x', 0), { message: 'not a look from this wardrobe' })
})

test('remove returns what was there, and save puts it back in its place', () => {
  const s = new SavedLooks(null)
  for (const l of [A, B, C]) s.save(l)
  const was = s.remove(1)
  assert.deepEqual(was, { name: 'look 2', look: B })
  assert.equal(s.slots()[1], null)
  assert.equal(s.remove(1), null)
  assert.equal(s.remove(99), null)
  assert.equal(s.save(was!.look, was!.name, 1), 1)
  assert.deepEqual(s.slots()[1], was)
})

test('storage: a round trip, places and all, under a key of its own', () => {
  const store = mapStore()
  const s = new SavedLooks(store)
  s.save(A, 'Office')
  s.save(B, 'Evening', 7)
  assert.deepEqual([...store.map.keys()], ['civic-simulation:looks:v1'])
  assert.deepEqual(new SavedLooks(store).slots(), s.slots())
  s.remove(0)
  assert.deepEqual(names(new SavedLooks(store)), [null, null, null, null, null, null, null, 'Evening'])
})

test('storage: corrupt, oversized or foreign records read as eight empty places', () => {
  for (const raw of ['', '{', 'null', '[]', '7', '{"v":1}', '{"v":1,"looks":{}}', JSON.stringify({ v: 2, looks: [{ name: 'Office', look: A }] }), `"${'x'.repeat(2 * 1024 * 1024)}"`]) {
    const store = mapStore()
    store.map.set(SAVED_LOOKS_KEY, raw)
    assert.deepEqual(names(new SavedLooks(store)), Array(8).fill(null), raw.slice(0, 40))
  }
})

test('storage: a bad entry is an empty place and the good ones stay where they were', () => {
  const s = new SavedLooks(put([
    { name: 'Office', look: A }, { name: 'Outside', look: { ...B, body: 99 } }, { name: 'x'.repeat(100_000), look: B }, { name: 'Extra', look: { ...B, hat: 1 } },
    'junk', { name: 'a<b>', look: B }, { look: B }, { name: 'Evening', look: C }, { name: 'Ninth', look: A },
  ]))
  assert.deepEqual(names(s), ['Office', null, null, null, null, null, null, 'Evening'])
  assert.deepEqual(s.slots()[7]!.look, C)
})

test('storage: a stored name the screen refuses, or taken twice, loses the name shown and never the look', () => {
  const store = put([{ name: 'look 2', look: A }, { name: 'shit', look: B }, { name: 'LOOK 2', look: C }])
  const s = new SavedLooks(store)
  assert.deepEqual(names(s).slice(0, 3), ['look 2', 'look 3', 'look 4'])
  assert.deepEqual(s.slots()[1]!.look, B)
  s.save(A, 'Office')
  const kept = () => (JSON.parse(store.map.get(SAVED_LOOKS_KEY)!) as { looks: ({ name: string } | null)[] }).looks.map((p) => p?.name ?? null).slice(0, 4)
  assert.deepEqual(kept(), ['look 2', 'shit', 'LOOK 2', 'Office'], 'kept as stored, so a name admitted again comes back')
  s.rename(1, 'look 3')
  assert.deepEqual(kept(), ['look 2', 'look 3', 'LOOK 2', 'Office'], 'a name the visitor gives replaces it')
})

test('storage that throws or is not there: the places last the visit', () => {
  const blocked: ProfileStore = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('quota') }, removeItem: () => { throw new Error('blocked') } }
  for (const store of [blocked, null]) {
    const s = new SavedLooks(store)
    s.save(A, 'Office')
    s.rename(0, 'Evening')
    assert.deepEqual(s.slots()[0], { name: 'Evening', look: A })
    assert.deepEqual(s.remove(0)?.look, A)
  }
})

test('two open tabs: what one saves, renames or deletes the other has before it writes, so neither drops the other\'s looks', () => {
  const store = mapStore()
  const here = new SavedLooks(store), there = new SavedLooks(store)
  let told = 0
  here.onChange(() => { told++ })
  there.save(A, 'Theirs')
  there.save(B, 'Theirs too')
  assert.deepEqual(names(here).slice(0, 2), [null, null], 'not read until this tab is told, or changes something')
  assert.equal(here.save(C, 'Mine'), 2, 'the first place the other tab left free')
  assert.deepEqual(names(new SavedLooks(store)).slice(0, 4), ['Theirs', 'Theirs too', 'Mine', null])
  assert.throws(() => there.save(C, 'mine'), { message: "there is already a look named 'Mine'" })
  there.remove(0)
  told = 0
  here.refresh()
  assert.deepEqual([names(here).slice(0, 3), told], [[null, 'Theirs too', 'Mine'], 1])
  const shown = here.slots()
  here.refresh()
  assert.deepEqual([here.slots() === shown, told], [true, 1], 'nothing new is no change')
  assert.throws(() => here.rename(0, 'Gone'), { message: 'there is no look in place 1' })
  store.map.clear()
  assert.equal(here.remove(1), null, 'the site\'s data was cleared in the other tab')
  assert.deepEqual(names(here), Array(SAVED_LOOK_SLOTS).fill(null))
  // A store that takes no more keeps what it had; what is added here lasts the visit and is not read away again.
  const full = put([{ name: 'Kept', look: A }])
  const s = new SavedLooks({ ...full, setItem: () => { throw new Error('quota') } })
  s.save(B, 'Extra')
  s.refresh()
  s.save(C)
  assert.deepEqual(names(s).slice(0, 4), ['Kept', 'Extra', 'look 3', null])
})

test('a look saved before the newest slots existed is read with them at 0', () => {
  const old = Object.fromEntries(LOOK_V4_SLOTS.map((k) => [k, A[k]]))
  const look = new SavedLooks(put([{ name: 'Old', look: old }])).slots()[0]!.look
  for (const slot of ['iris', 'mole', 'scar', 'lipColour', 'highlight', 'earStuds'] as const) assert.equal(look[slot], 0, slot)
  for (const slot of LOOK_V4_SLOTS) assert.equal(look[slot], A[slot], slot)
})

test('onChange: once per change, not for a refusal or no change, nor after unsubscribing; slots() is one list until then', () => {
  const s = new SavedLooks(null)
  let told = 0
  const off = s.onChange(() => { told++ })
  const before = s.slots()
  assert.equal(s.slots(), before)
  s.save(A, 'Office')
  assert.equal(told, 1)
  assert.notEqual(s.slots(), before)
  assert.equal(before[0], null, 'a list handed out is never changed')
  s.rename(0, 'Evening')
  assert.equal(told, 2)
  s.rename(0, 'Evening')
  assert.throws(() => s.save(B, '3'))
  s.remove(5)
  assert.equal(told, 2)
  s.remove(0)
  assert.equal(told, 3)
  off()
  s.save(A)
  assert.equal(told, 3)
})

test('the console: save keeps what is worn and replaces by name, saved lists, wear goes through the look code, forget frees the place', () => {
  const s = new SavedLooks(null)
  let worn: Look = withLookSlot(A, 'mole', 1)!
  const codes: string[] = []
  const c = savedLooksBridge(s, { worn: () => worn, wearCode: (code) => { codes.push(code); return ['worn'] } })
  assert.deepEqual(c.saved(), ['no looks saved yet: look save [<name>] keeps the one you are wearing'])
  assert.equal(c.save(), "'look 1' kept in place 1")
  const first = worn
  worn = B
  assert.equal(c.save('Office'), "'Office' kept in place 2")
  worn = C
  assert.equal(c.save('office'), "'office' replaced in place 2")
  assert.deepEqual(s.slots()[1], { name: 'office', look: C })
  assert.throws(() => c.save('2'), { message: ONLY_NUMBER }, 'a number never overwrites a place')
  assert.deepEqual(s.slots()[1]!.look, C)
  assert.deepEqual(c.saved(), [`1  look 1  ${formatLookCode(first)}`, `2  office  ${formatLookCode(C)}`])
  assert.deepEqual(c.wear('1'), ['worn'])
  assert.deepEqual(c.wear('OFFICE'), ['worn'])
  assert.deepEqual(codes.map(parseLookCode), [first, C], 'the code carries the whole look, a mole too')
  assert.throws(() => c.wear('5'), { message: 'there is no look in place 5: look saved lists them' })
  assert.throws(() => c.forget('Gone'), { message: "no look named 'Gone': look saved lists them" })
  assert.equal(c.forget('2'), "'office' forgotten: place 2 is free")
  assert.equal(s.slots()[1], null)
  while (s.slots().includes(null)) c.save()
  assert.throws(() => c.save('Ninth'), { message: 'all eight places are taken: name one to replace it, or forget one' })
  assert.match(c.save('look 1'), /replaced in place 1$/)
})
