// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the Portuguese (Brazil) of the `lang` lines (the English, with notes on each, is ../en/lang.ts).
 * Each line is [text, fingerprint of the English it was translated from] (../catalog.ts): a line whose English has
 * since changed is not shown until it is translated again.
 * What breaks if it is removed? Portuguese (Brazil) would show these lines in English.
 */
import type { lang as en } from '../en/lang.ts'
import type { Translation } from '../catalog.ts'

export const lang = {
  auto: ['Automático ({name})', '1vey73i'],
  preview: ['{name} (prévia)', '0ks4bfn'],
} as const satisfies Translation<typeof en>
