// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the Spanish (written for Latin America) of the `act` lines (the English, with notes on each, is ../en/act.ts).
 * Each line is [text, fingerprint of the English it was translated from] (../catalog.ts): a line whose English has
 * since changed is not shown until it is translated again.
 * What breaks if it is removed? Spanish (written for Latin America) would show these lines in English.
 */
import type { act as en } from '../en/act.ts'
import type { Translation } from '../catalog.ts'

export const act = {
  heading: ['Acción en la ciudad', '0mmynn0'],
  proposes: ['{who} propone:', '0rkk7pm'],
  promise: ['Nada cambia hasta que lo permitas. Solo se ejecuta mientras siga contigo.', '0edyfus'],
  refuse: ['Rechazar', '1786051'],
  allow: ['Permitir', '0nfb55e'],
  hintKeys: ['{yes} permite · {no} rechaza · el botón inferior del mando pulsa', '11refje'],
  hintConsole: ['Escribe {yes} o {no} en la consola', '14zmua9'],
  clamped: ['{way, select, most {(el modelo pidió {asked}; el máximo es {got})} other {(el modelo pidió {asked}; el mínimo es {got})}}', '06cnrmp'],
} as const satisfies Translation<typeof en>
