// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the Portuguese (Brazil) of the `shop` lines (the English, with notes on each, is ../en/shop.ts).
 * Each line is [text, fingerprint of the English it was translated from] (../catalog.ts): a line whose English has
 * since changed is not shown until it is translated again.
 * What breaks if it is removed? Portuguese (Brazil) would show these lines in English.
 */
import type { shop as en } from '../en/shop.ts'
import type { Translation } from '../catalog.ts'

export const shop = {
  credits: ['{n, number, integer} cr', '0dpzwjd'],
  purse: ['Nível {level} · {credits}', '0tzua8c'],
  purseNote: ['Seus créditos cívicos', '0mp975i'],
  terms: ['Nível {level} · {price}', '02zer21'],
  termsShort: ['N{level} · {price}', '02luwnh'],
  wearing: ['Usando', '1wo4f82'],
  owned: ['Seu', '121t0ri'],
  why: ['{why, select, owned {seu} level {requer nível {level}} credits {{short, plural, one {falta # crédito} many {faltam # de créditos} other {faltam # créditos}}} bought {à venda} unsold {não está à venda} wardrobe {encomendado: chega com a atualização do guarda-roupa} other {encomendado}}', '1q2i5in'],
  tryOn: ['Provar', '1eztk8z'],
  tryingOn: ['Provando', '0d87ten'],
  buy: ['Comprar', '1ka8utn'],
  wear: ['Usar', '0rzxvi6'],
  goHome: ['Ir para casa', '100e9ua'],
  visit: ['Visitar', '1ib18ho'],
  placeAtHome: ['Coloque em casa ({key})', '1bt0ejr'],
  leaves: ['Sobrariam {left}, menos que qualquer móvel', '1yzo3ao'],
  onOrder: ['Encomendado ({n, number, integer})', '0urch8s'],
  wardrobeLater: ['As roupas chegam com a atualização do guarda-roupa.', '1aggsrn'],
  yours: ['Agora você tem {item}', '1flc9mk'],
  yoursAt: ['Agora você tem {item}: {place}', '0pher7l'],
  bought: ['Você comprou {item} por {price}; restam {left}', '01nhd6u'],
  boughtFurniture: ['Você comprou {item} por {price}; restam {left}; coloque em casa ({key})', '1aa1vby'],
  refused: ['{item}: {why}', '17f4mk2'],
  worn: ['Você está usando {item}', '1b7kjyk'],
  footTrying: ['Provando: só fica se você comprar', '1ct8ulf'],
  footMirror: ['O espelho gira ao seu redor', '0lm4bir'],
  footShadow: ['Sua sombra e todos os outros veem o que você veste', '15e95ta'],
  done: ['Concluir', '13cn9g1'],
  close: ['Fechar', '1l0xxoj'],
} as const satisfies Translation<typeof en>
