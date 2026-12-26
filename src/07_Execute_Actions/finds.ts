// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the list of what a find can turn up (02_Define_The_Rules/progression.ts attempt):
 * the catalogue's lines (storeCatalog.ts) that are on sale, worn or placed, and that owning changes something for.
 * A deed is never found: a home is the thing the credits are saved for. Nor is anything of the prosthetics atelier's,
 * which the wardrobe never locks (lookLock.ts FREE_SHOPS: nobody buys their own body), so finding one would give
 * nothing. Each line carries its unlock bit, the level and the price its shop asks, its name and its shop's, so the
 * rule can choose one and the keeper can say what was found (progress.ts) without either reading the catalogue.
 * The page's keeper is made with this list (progress.ts pageProgress); a keeper made without one finds purses.
 * What breaks if it is removed? A find has nothing to turn up, and every find is a purse of credits.
 */
import { SHOP_INFO } from '../01_Initialize_World/storefronts.ts'
import type { FindLine } from '../02_Define_The_Rules/progression.ts'
import { FREE_SHOPS } from './lookLock.ts'
import { CATALOGUE, onSale, type StoreItem } from './storeCatalog.ts'

/** Whether catalogue line `i` can be found: on sale, not a deed, and not from a shop whose goods are free to wear. */
export const canBeFound = (i: StoreItem): boolean => onSale(i) && i.kind !== 'deed' && !FREE_SHOPS.has(i.shop)

/** What a find can turn up, in catalogue order (the order is part of the rule: the same record finds the same line). */
export const SHOP_FINDS: readonly FindLine[] = Object.freeze(
  CATALOGUE.filter(canBeFound).map((i) => Object.freeze({ space: i.space, index: i.index, level: i.level, worth: i.price, name: i.name, from: SHOP_INFO[i.shop].name })),
)
