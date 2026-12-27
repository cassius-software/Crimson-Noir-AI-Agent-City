// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the French of the `act` lines (the English, with notes on each, is ../en/act.ts).
 * Each line is [text, fingerprint of the English it was translated from] (../catalog.ts): a line whose English has
 * since changed is not shown until it is translated again.
 * What breaks if it is removed? French would show these lines in English.
 */
import type { act as en } from '../en/act.ts'
import type { Translation } from '../catalog.ts'

export const act = {
  heading: ['Action dans la ville', '0mmynn0'],
  proposes: ['{who} propose\u00a0:', '0rkk7pm'],
  promise: ['Rien ne change sans votre accord. L’action n’est lancée que si l’agent est encore avec vous.', '0edyfus'],
  refuse: ['Refuser', '1786051'],
  allow: ['Autoriser', '0nfb55e'],
  hintKeys: ['{yes} autorise · {no} refuse · le bouton sud de la manette valide', '11refje'],
  hintConsole: ['Tapez {yes} ou {no} dans la console', '14zmua9'],
  clamped: ['{way, select, most {(le modèle a demandé {asked}\u00a0; le maximum est {got})} other {(le modèle a demandé {asked}\u00a0; le minimum est {got})}}', '06cnrmp'],
} as const satisfies Translation<typeof en>
