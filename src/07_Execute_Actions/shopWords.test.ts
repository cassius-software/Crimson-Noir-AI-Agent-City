// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It holds a shop card's words (shopWords.ts, from ../lang/en/shop.ts) to the shopkeeper's
 * English (storeCatalog.ts whyOf and credits, shopkeeper.ts buy), which the console shows: for every line of the
 * catalogue, every verdict and a spread of balances, the card's English is the shopkeeper's to the letter; and the
 * same words come out in another language with its own digits, the lines' names left as they are.
 * What breaks if it is removed? The card could say a line needs one thing while the console says another, unseen.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setLang, stateFor, tr } from '../lang/store.ts'
import { CATALOGUE, GATE, credits, itemById, whyOf, type GateVerdict } from './storeCatalog.ts'
import { createShopkeeper, type Purse } from './shopkeeper.ts'
import { buyWords, cr, whyWords, yoursWords } from './shopWords.ts'

const english = (): void => setLang(stateFor('en', 'default'))
const VERDICTS: readonly GateVerdict[] = [GATE.bought, GATE.owned, GATE.level, GATE.credits, GATE.unavailable]
const NBSP = String.fromCodePoint(0xa0)

test('why a line waits: the shopkeeper\'s words to the letter, for every line, verdict and balance', () => {
  english()
  let n = 0
  for (const item of CATALOGUE) {
    for (const verdict of VERDICTS) {
      for (const balance of [0, 150, item.price - 1, item.price, 1_000_000]) {
        assert.equal(whyWords(item, verdict, balance), whyOf(item, verdict, balance), `${item.id} ${verdict} ${balance}`)
        n++
      }
    }
  }
  assert.ok(n > 1000, `${n} cases`)
  const coat = CATALOGUE.find((i) => i.price > 1)!
  assert.equal(whyWords(coat, GATE.credits, coat.price - 1), 'needs 1 more credit', 'one credit is one')
})

test('credits as the card writes them: storeCatalog.ts credits() to the letter', () => {
  english()
  for (const v of [0, 1, 150, 1250, 12_500, 1_000_000, -5, 99.9]) assert.equal(cr(v), credits(v), String(v))
})

test('what Buy said: the shopkeeper\'s message to the letter, refused or bought, furniture with where it goes', () => {
  english()
  for (const item of CATALOGUE.slice(0, 400)) {
    for (const verdict of VERDICTS) {
      let balance = 5_000
      const purse: Purse = {
        level: () => 3, credits: () => balance, owns: () => false, subscribe: () => () => {},
        canBuy: () => verdict,
        buy: () => { if (verdict === GATE.bought) balance -= item.price; return verdict },
      }
      const r = createShopkeeper({ purse }).buy(item.id)
      const said = buyWords(item, r.verdict, balance)
      const want = r.verdict === GATE.bought && item.kind === 'furniture' ? `${r.message}: place it at home (B)` : r.message
      assert.equal(said, want, `${item.id} ${verdict}`)
    }
  }
  const deed = CATALOGUE.find((i) => i.kind === 'deed')!
  assert.equal(yoursWords(deed, undefined), `${deed.name} is yours`)
  assert.equal(yoursWords(deed, '12 King Row, 40 m north'), `${deed.name} is yours: 12 King Row, 40 m north`)
})

test('in another language: its words and digits, the lines\' names as they are', () => {
  try {
    setLang(stateFor('fr', 'url'))
    const coat = CATALOGUE.find((i) => i.price > 1000)!
    assert.equal(cr(12_500), `12${String.fromCodePoint(0x202f)}500${NBSP}cr`)
    assert.equal(whyWords(coat, GATE.level, 0), `niveau ${coat.level} requis`)
    assert.equal(whyWords(coat, GATE.credits, coat.price - 1), 'il manque 1 crédit')
    assert.match(buyWords(coat, GATE.bought, 10), new RegExp(`^Achat${NBSP}: ${coat.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} pour `))
    setLang(stateFor('de', 'url'))
    assert.equal(tr('shop.onOrder', { n: 3 }), 'Bestellt (3)')
    assert.equal(itemById(coat.id)?.name, coat.name, 'a name is never translated')
  } finally {
    english()
  }
})
