// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It pins what a find can turn up to the catalogue: every line on sale that is worn or
 * placed, never a deed, never the prosthetics atelier's, each with the catalogue's own bit, level, price and name
 * and its shop's name; that a new operator has something to find and a find through the page's rule is a line a
 * shop then shows as owned; and that the page's keeper is the one made with the list.
 * What breaks if it is removed? A deed could be found, a find could set a bit no shop sells, or the page's finds could
 * all be purses without a test noticing.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { SHOP_INFO } from '../01_Initialize_World/storefronts.ts'
import { FIND_REACH, UNLOCK_SPACE, attempt, findable, newRecord, owns } from '../02_Define_The_Rules/progression.ts'
import { SHOP_FINDS, canBeFound } from './finds.ts'
import { CATALOGUE, itemById, onSale } from './storeCatalog.ts'

test('what can be found: every line on sale that is worn or placed, in catalogue order; never a deed, never a limb', () => {
  const lines = CATALOGUE.filter(canBeFound)
  assert.equal(SHOP_FINDS.length, lines.length)
  assert.ok(SHOP_FINDS.length >= 40, `${SHOP_FINDS.length} lines`)
  SHOP_FINDS.forEach((f, k) => {
    const i = lines[k]
    assert.deepEqual(f, { space: i.space, index: i.index, level: i.level, worth: i.price, name: i.name, from: SHOP_INFO[i.shop].name })
    assert.ok(Object.isFrozen(f))
    assert.ok(onSale(i))
    assert.ok(f.index >= 0 && f.index < UNLOCK_SPACE[f.space].size, 'a bit the record has')
    assert.notEqual(f.space, 'property', 'a home is what the credits are saved for')
  })
  assert.ok(Object.isFrozen(SHOP_FINDS))
  for (const i of CATALOGUE) {
    if (i.kind === 'deed' || i.shop === 'prosthetics') assert.equal(canBeFound(i), false, i.name)
  }
  assert.ok(CATALOGUE.some((i) => i.kind === 'deed') && CATALOGUE.some((i) => i.shop === 'prosthetics'), 'the catalogue has both, so the rule is tested')
  assert.equal(new Set(SHOP_FINDS.map((f) => `${f.space}:${f.index}`)).size, SHOP_FINDS.length, 'no bit twice')
  for (const shop of ['tailor', 'inkStudio', 'horology', 'designHouse'] as const) assert.ok(SHOP_FINDS.some((f) => f.from === SHOP_INFO[shop].name), shop)
})

test('a new operator has lines to find, all within two levels; a find through the rule is a line its shop shows as owned', () => {
  const r = newRecord(1)
  const open = findable(r, SHOP_FINDS)
  assert.ok(open.length >= 10, `${open.length} lines in reach of a new operator`)
  assert.ok(open.every((f) => f.level <= 1 + FIND_REACH))
  let seed = 0
  while (attempt(newRecord(seed), 0, SHOP_FINDS).found === null) seed++
  const rec = newRecord(seed)
  const line = attempt(rec, 0, SHOP_FINDS).found!.line!
  const item = CATALOGUE.find((i) => i.space === line.space && i.index === line.index)!
  assert.equal(itemById(item.id), item)
  assert.equal(item.name, line.name)
  assert.ok(owns(rec, item.space, item.index))
})

test('the page\'s keeper is made with the list, and nothing else makes a keeper for the page', () => {
  const src = readFileSync(new URL('./progress.ts', import.meta.url), 'utf8')
  assert.match(src, /^import \{ SHOP_FINDS \} from '\.\/finds\.ts'$/m)
  assert.match(src, /  if \(page === null\) \{\n    page = createProgress\(\{ finds: SHOP_FINDS \}\)\n/)
  assert.equal(src.split(/(?<!function )createProgress\(/).length - 1, 1, 'one call makes one keeper')
  assert.match(src, /last = attempt\(record, s, opts\.finds\)/)
})
