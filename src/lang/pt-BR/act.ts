// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the Portuguese (Brazil) of the `act` lines (the English, with notes on each, is ../en/act.ts).
 * Each line is [text, fingerprint of the English it was translated from] (../catalog.ts): a line whose English has
 * since changed is not shown until it is translated again.
 * What breaks if it is removed? Portuguese (Brazil) would show these lines in English.
 */
import type { act as en } from '../en/act.ts'
import type { Translation } from '../catalog.ts'

export const act = {
  heading: ['Ação na cidade', '0mmynn0'],
  proposes: ['{who} propõe:', '0rkk7pm'],
  promise: ['Nada muda até você permitir. A ação só é executada se o agente ainda estiver com você.', '0edyfus'],
  refuse: ['Recusar', '1786051'],
  allow: ['Permitir', '0nfb55e'],
  hintKeys: ['{yes} permite · {no} recusa · o botão inferior do controle pressiona', '11refje'],
  hintConsole: ['Digite {yes} ou {no} no console', '14zmua9'],
  clamped: ['{way, select, most {(o modelo pediu {asked}; o máximo é {got})} other {(o modelo pediu {asked}; o mínimo é {got})}}', '06cnrmp'],
} as const satisfies Translation<typeof en>
