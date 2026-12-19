// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the Spanish (written for Latin America) of the `shop` lines (the English, with notes on each, is ../en/shop.ts).
 * Each line is [text, fingerprint of the English it was translated from] (../catalog.ts): a line whose English has
 * since changed is not shown until it is translated again.
 * What breaks if it is removed? Spanish (written for Latin America) would show these lines in English.
 */
import type { shop as en } from '../en/shop.ts'
import type { Translation } from '../catalog.ts'

export const shop = {
  credits: ['{n, number, integer} cr', '0dpzwjd'],
  purse: ['Nivel {level} · {credits}', '0tzua8c'],
  purseNote: ['Tus créditos cívicos', '0mp975i'],
  terms: ['Nivel {level} · {price}', '02zer21'],
  termsShort: ['N{level} · {price}', '02luwnh'],
  wearing: ['Puesto', '1wo4f82'],
  owned: ['Tuyo', '121t0ri'],
  why: ['{why, select, owned {tuyo} level {requiere nivel {level}} credits {{short, plural, one {falta # crédito} many {faltan # de créditos} other {faltan # créditos}}} bought {a la venta} unsold {no está a la venta} wardrobe {por llegar: llega con la actualización del vestuario} other {por llegar}}', '1q2i5in'],
  tryOn: ['Probar', '1eztk8z'],
  tryingOn: ['Probándolo', '0d87ten'],
  buy: ['Comprar', '1ka8utn'],
  wear: ['Ponerse', '0rzxvi6'],
  goHome: ['Ir a casa', '100e9ua'],
  visit: ['Visitar', '1ib18ho'],
  placeAtHome: ['Colócalo en casa ({key})', '1bt0ejr'],
  leaves: ['Te quedarían {left}, menos que cualquier mueble', '1yzo3ao'],
  onOrder: ['Por llegar ({n, number, integer})', '0urch8s'],
  wardrobeLater: ['La ropa llega con la actualización del vestuario.', '1aggsrn'],
  yours: ['Ahora tienes {item}', '1flc9mk'],
  yoursAt: ['Ahora tienes {item}: {place}', '0pher7l'],
  bought: ['Compraste {item} por {price}; te quedan {left}', '01nhd6u'],
  boughtFurniture: ['Compraste {item} por {price}; te quedan {left}; colócalo en casa ({key})', '1aa1vby'],
  refused: ['{item}: {why}', '17f4mk2'],
  worn: ['Te pusiste {item}', '1b7kjyk'],
  footTrying: ['Probando: no se guarda si no lo compras', '1ct8ulf'],
  footMirror: ['El espejo gira a tu alrededor', '0lm4bir'],
  footShadow: ['Tu sombra y todos los demás ven lo que llevas', '15e95ta'],
  done: ['Listo', '13cn9g1'],
  close: ['Cerrar', '1l0xxoj'],
} as const satisfies Translation<typeof en>
