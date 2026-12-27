// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the German of the `act` lines (the English, with notes on each, is ../en/act.ts).
 * Each line is [text, fingerprint of the English it was translated from] (../catalog.ts): a line whose English has
 * since changed is not shown until it is translated again.
 * What breaks if it is removed? German would show these lines in English.
 */
import type { act as en } from '../en/act.ts'
import type { Translation } from '../catalog.ts'

export const act = {
  heading: ['Stadtaktion', '0mmynn0'],
  proposes: ['{who} schlägt vor:', '0rkk7pm'],
  promise: ['Nichts ändert sich ohne deine Erlaubnis. Die Aktion wird nur ausgeführt, wenn der Agent noch bei dir ist.', '0edyfus'],
  refuse: ['Ablehnen', '1786051'],
  allow: ['Erlauben', '0nfb55e'],
  hintKeys: ['{yes} erlaubt · {no} lehnt ab · die untere Aktionstaste drückt', '11refje'],
  hintConsole: ['{yes} oder {no} in die Konsole tippen', '14zmua9'],
  clamped: ['{way, select, most {(das Modell wollte {asked}; höchstens geht {got})} other {(das Modell wollte {asked}; mindestens geht {got})}}', '06cnrmp'],
} as const satisfies Translation<typeof en>
