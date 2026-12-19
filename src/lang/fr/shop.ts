// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the French of the `shop` lines (the English, with notes on each, is ../en/shop.ts).
 * Each line is [text, fingerprint of the English it was translated from] (../catalog.ts): a line whose English has
 * since changed is not shown until it is translated again.
 * What breaks if it is removed? French would show these lines in English.
 */
import type { shop as en } from '../en/shop.ts'
import type { Translation } from '../catalog.ts'

export const shop = {
  credits: ['{n, number, integer}\u00a0cr', '0dpzwjd'],
  purse: ['Niveau {level} · {credits}', '0tzua8c'],
  purseNote: ['Vos crédits civiques', '0mp975i'],
  terms: ['Niveau {level} · {price}', '02zer21'],
  termsShort: ['N{level} · {price}', '02luwnh'],
  wearing: ['Sur vous', '1wo4f82'],
  owned: ['À vous', '121t0ri'],
  why: ['{why, select, owned {à vous} level {niveau {level} requis} credits {{short, plural, one {il manque # crédit} many {il manque # de crédits} other {il manque # crédits}}} bought {en vente} unsold {pas en vente} wardrobe {en commande\u00a0: arrive avec la mise à jour de la garde-robe} other {en commande}}', '1q2i5in'],
  tryOn: ['Essayer', '1eztk8z'],
  tryingOn: ['Essai en cours', '0d87ten'],
  buy: ['Acheter', '1ka8utn'],
  wear: ['Porter', '0rzxvi6'],
  goHome: ['Rentrer', '100e9ua'],
  visit: ['Visiter', '1ib18ho'],
  placeAtHome: ['À placer chez vous ({key})', '1bt0ejr'],
  leaves: ['Il resterait {left}, moins que n’importe quel meuble', '1yzo3ao'],
  onOrder: ['En commande ({n, number, integer})', '0urch8s'],
  wardrobeLater: ['Les vêtements arrivent avec la mise à jour de la garde-robe.', '1aggsrn'],
  yours: ['{item} est à vous', '1flc9mk'],
  yoursAt: ['{item} est à vous\u00a0: {place}', '0pher7l'],
  bought: ['Achat\u00a0: {item} pour {price}\u00a0; il reste {left}', '01nhd6u'],
  boughtFurniture: ['Achat\u00a0: {item} pour {price}\u00a0; il reste {left}\u00a0; à placer chez vous ({key})', '1aa1vby'],
  refused: ['{item}\u00a0: {why}', '17f4mk2'],
  worn: ['Vous portez {item}', '1b7kjyk'],
  footTrying: ['Essai\u00a0: rien n’est gardé sans achat', '1ct8ulf'],
  footMirror: ['Le miroir tourne autour de vous', '0lm4bir'],
  footShadow: ['Votre ombre et tout le monde voient ce que vous portez', '15e95ta'],
  done: ['Terminé', '13cn9g1'],
  close: ['Fermer', '1l0xxoj'],
} as const satisfies Translation<typeof en>
