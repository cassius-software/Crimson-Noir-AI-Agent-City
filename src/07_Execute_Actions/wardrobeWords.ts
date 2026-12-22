// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It builds the wardrobe card's sentences (Customizer.tsx) in the player's language, from the
 * catalogs (../lang/en/wardrobe.ts): what each slot is called for a body and a layer, what hides a tattoo, a locked
 * option in full, the shops that sell a row's options, what a look was worn without and what it kept on. The console
 * says the same things in English through lookLock.ts and look.ts, which stay as they are; wardrobeWords.test.ts holds
 * every English line here to theirs, to the letter. Each word is made when it is asked for, never at load.
 * What breaks if it is removed? The wardrobe's card would lose its words in every language.
 */
import { SHOP_INFO } from '../01_Initialize_World/storefronts.ts'
import { LAYER, type LookBody, type LookSlot } from '../03_Spawn_Agents/look.ts'
import { tr, type MsgKey } from '../lang/store.ts'
import { cr } from './shopWords.ts'
import type { StoreItem } from './storeCatalog.ts'

/** The slots whose name follows the body or the layer (each has a select line of its own). */
type Shaped = 'cut' | 'top' | 'topWeave' | 'bottomCut' | 'bottom' | 'bottomWeave' | 'shirt'
const yn = (b: boolean): string => (b ? 'yes' : 'no')

/** What a slot is called on the card, for a body (0 suit, 1 smart casual, 2 pantsuit, 3 skirt suit) and its outer layer. */
export function slotWord(slot: LookSlot, body: LookBody, layer: number = LAYER.jacket): string {
  const lower = body === 3 ? 'skirt' : body === 1 ? 'chinos' : 'trousers'
  switch (slot) {
    case 'cut': return tr('wardrobe.slotCut', { coat: yn(layer === LAYER.coat) })
    case 'top': return tr('wardrobe.slotTop', { piece: layer === LAYER.coat ? 'coat' : body === 1 ? 'blazer' : body === 3 ? 'top' : 'jacket' })
    case 'topWeave': return tr('wardrobe.slotTopWeave', { coat: yn(layer === LAYER.coat) })
    case 'bottomCut': return tr('wardrobe.slotBottomCut', { piece: lower })
    case 'bottom': return tr('wardrobe.slotBottom', { piece: lower })
    case 'bottomWeave': return tr('wardrobe.slotBottomWeave', { piece: body === 3 ? 'skirt' : 'trousers' })
    case 'shirt': return tr('wardrobe.slotShirt', { piece: body >= 2 ? 'blouse' : 'shirt' })
    default: return tr(`wardrobe.slot${capital(slot)}`)
  }
}
function capital<S extends Exclude<LookSlot, Shaped>>(slot: S): Capitalize<S> {
  return `${slot.charAt(0).toUpperCase()}${slot.slice(1)}` as Capitalize<S>
}

/** What hides a tattoo, by the words look.ts tattooCover gives (the console's): each has a line of its own. */
const COVERS: Readonly<Record<string, MsgKey>> = {
  'covered by the limb': 'wardrobe.coverLimb',
  'the cup covers it': 'wardrobe.coverCup',
  'the turtleneck covers it': 'wardrobe.coverTurtleneck',
  'a coat keeps its sleeves down': 'wardrobe.coverCoat',
  'roll the sleeves to show it': 'wardrobe.coverSleeves',
  'the culottes cover most of it': 'wardrobe.coverCulottes',
  'the trousers cover it': 'wardrobe.coverTrousers',
  'the boots cover it': 'wardrobe.coverBoots',
  'opaque legs cover it': 'wardrobe.coverOpaque',
  'pick bare or sheer legs to show it': 'wardrobe.coverHashed',
}
/** A cover in the player's language (one look.ts says that has no line yet stays as it says it). */
export function coverWord(cover: string): string {
  const key = COVERS[cover]
  return key ? tr(key) : cover
}

/** Names in a list ("A and B", "A and B and C"), as the card always joined its shops. */
export function andList(names: readonly string[]): string {
  return names.length ? names.reduce((a, b) => tr('wardrobe.and', { a, b })) : ''
}

/** A locked option in full (lookLock.ts lockWords, in the player's language): the line, its shop and where it stands, its price and its level. */
export function lockSentence(i: StoreItem): string {
  const shop = SHOP_INFO[i.shop]
  return tr('wardrobe.lock', { item: i.name, shop: shop.name, arcade: shop.arcade, price: cr(i.price), level: i.level })
}

/** Under a row with locked options: the shops that sell them and the lowest price ("from" it when there are several lines). */
export function soldAtLine(lines: readonly StoreItem[]): string {
  const shops = andList([...new Set(lines.map((i) => SHOP_INFO[i.shop].name))])
  return tr('wardrobe.soldAt', { many: yn(lines.length > 1), shops, price: cr(Math.min(...lines.map((i) => i.price))) })
}

/** What a whole look was worn without (lookLock.ts heldWords, in the player's language), as the card's note. */
export function heldLine(held: readonly StoreItem[]): string {
  return tr('wardrobe.held', { held: held.map((i) => tr('wardrobe.heldOne', { item: i.name, shop: SHOP_INFO[i.shop].name, price: cr(i.price) })).join(', ') })
}

/** What the look kept on from before, though a shop sells it (lookLock.ts wornFromShops gives the names). */
export function keptOnLine(names: readonly string[]): string {
  return tr('wardrobe.keptOn', { n: names.length, lines: names.join(', ') })
}

/** A height step's words (look.ts statureOf gives the metres): "1.75 m" in English, in the language's own digits. */
export function heightWord(metres: number): string {
  return tr('wardrobe.height', { m: metres })
}
