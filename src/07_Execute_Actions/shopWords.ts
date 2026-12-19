// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It builds a shop card's (StoreCard.tsx) sentences from the catalogs (../lang/en/shop.ts):
 * an amount of credits, why a line cannot be bought now, and what a purchase did. The shopkeeper (shopkeeper.ts) and
 * storeCatalog.ts whyOf say the same in English for the console; a plain .ts file, so a Node test can hold the two to
 * the letter (shopWords.test.ts).
 * What breaks if it is removed? A shop's card could not say why a line waits, nor what a purchase did, in any language.
 */
import { GATE, onSale, type GateVerdict, type StoreItem } from './storeCatalog.ts'
import { tr } from '../lang/store.ts'

/** The key at which a home one owns opens its card (and furniture bought is placed): the shop chip's B. */
export const HOME_KEY = 'B'

/** An amount of civic credits as the card writes it ("1,250 cr"): whole, never below nothing. */
export function cr(n: number): string {
  return tr('shop.credits', { n: Math.max(0, Math.floor(Number.isFinite(n) ? n : 0)) })
}

/** The branch of the why line for a verdict, as storeCatalog.ts whyOf chooses. */
export function whyKey(i: StoreItem, verdict: GateVerdict): string {
  switch (verdict) {
    case GATE.owned: return 'owned'
    case GATE.level: return 'level'
    case GATE.credits: return 'credits'
    case GATE.bought: return 'bought'
    default: return onSale(i) ? 'unsold' : i.kind === 'wear' ? 'wardrobe' : 'order'
  }
}

/** What a shop says about a line with this verdict (`balance` is the purse's credits), in the language in use. */
export function whyWords(i: StoreItem, verdict: GateVerdict, balance: number): string {
  return tr('shop.why', { why: whyKey(i, verdict), level: i.level, short: Math.max(0, i.price - balance) })
}

/**
 * What a press of Buy did, said once: a line refused and why, a line bought with its price and what is left (`left`,
 * the purse after it), a piece of furniture with where it goes. A home bought says where it stands instead (yoursWords).
 */
export function buyWords(i: StoreItem, verdict: GateVerdict, left: number): string {
  if (verdict !== GATE.bought) return tr('shop.refused', { item: i.name, why: whyWords(i, verdict, left) })
  const words = { item: i.name, price: cr(i.price), left: cr(left), key: HOME_KEY }
  return tr(i.kind === 'furniture' ? 'shop.boughtFurniture' : 'shop.bought', words)
}

/** A home just bought: its name, and where it stands where the host knows (an address and a direction). */
export function yoursWords(i: StoreItem, place: string | undefined): string {
  return place ? tr('shop.yoursAt', { item: i.name, place }) : tr('shop.yours', { item: i.name })
}
