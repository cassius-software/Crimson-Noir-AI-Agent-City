// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the German of the `shop` lines (the English, with notes on each, is ../en/shop.ts).
 * Each line is [text, fingerprint of the English it was translated from] (../catalog.ts): a line whose English has
 * since changed is not shown until it is translated again.
 * What breaks if it is removed? German would show these lines in English.
 */
import type { shop as en } from '../en/shop.ts'
import type { Translation } from '../catalog.ts'

export const shop = {
  credits: ['{n, number, integer} cr', '0dpzwjd'],
  purse: ['Stufe {level} · {credits}', '0tzua8c'],
  purseNote: ['Deine Stadtcredits', '0mp975i'],
  terms: ['Stufe {level} · {price}', '02zer21'],
  termsShort: ['S{level} · {price}', '02luwnh'],
  wearing: ['Getragen', '1wo4f82'],
  owned: ['Gehört dir', '121t0ri'],
  why: ['{why, select, owned {gehört dir} level {braucht Stufe {level}} credits {{short, plural, one {# Credit fehlt} other {# Credits fehlen}}} bought {zu verkaufen} unsold {nicht zu verkaufen} wardrobe {bestellt: kommt mit dem Garderoben-Update} other {bestellt}}', '1q2i5in'],
  tryOn: ['Anprobieren', '1eztk8z'],
  tryingOn: ['Wird anprobiert', '0d87ten'],
  buy: ['Kaufen', '1ka8utn'],
  wear: ['Tragen', '0rzxvi6'],
  goHome: ['Nach Hause', '100e9ua'],
  visit: ['Besuchen', '1ib18ho'],
  placeAtHome: ['Zu Hause aufstellen ({key})', '1bt0ejr'],
  leaves: ['Übrig blieben {left}, weniger als jedes Möbelstück', '1yzo3ao'],
  onOrder: ['Bestellt ({n, number, integer})', '0urch8s'],
  wardrobeLater: ['Kleidung kommt mit dem Garderoben-Update.', '1aggsrn'],
  yours: ['{item} gehört jetzt dir', '1flc9mk'],
  yoursAt: ['{item} gehört jetzt dir: {place}', '0pher7l'],
  bought: ['{item} für {price} gekauft; {left} übrig', '01nhd6u'],
  boughtFurniture: ['{item} für {price} gekauft; {left} übrig; zu Hause aufstellen ({key})', '1aa1vby'],
  refused: ['{item}: {why}', '17f4mk2'],
  worn: ['{item}: angezogen', '1b7kjyk'],
  footTrying: ['Anprobe: bleibt nur, wenn gekauft', '1ct8ulf'],
  footMirror: ['Der Spiegel dreht sich um dich', '0lm4bir'],
  footShadow: ['Dein Schatten und alle anderen sehen, was du trägst', '15e95ta'],
  done: ['Fertig', '13cn9g1'],
  close: ['Schließen', '1l0xxoj'],
} as const satisfies Translation<typeof en>
