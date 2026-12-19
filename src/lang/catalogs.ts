// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the register of the translations the page carries, by their tag in locales.ts.
 * Each is a small typed module (src/lang/<tag>/), so every scan the repository runs over source (the 14A screen's
 * test over every line, the trademark gate, the real-place and brand scrubs, the licence headers) reads translations
 * as it reads code. A language whose lines outgrow the page's size budget will be packed (deflated, or served beside
 * the web copy) behind this same register; the lookups in store.ts do not change when it is.
 * What breaks if it is removed? No language but English could be shown.
 */
import type { Catalog } from './catalog.ts'
import { DE } from './de/index.ts'
import { ES } from './es/index.ts'
import { FR } from './fr/index.ts'
import { PT_BR } from './pt-BR/index.ts'

/** The translations by catalog tag (English is the source, ./en/, and is not one). */
export const TRANSLATIONS: Readonly<Record<string, Catalog>> = Object.freeze({ fr: FR, es: ES, 'pt-BR': PT_BR, de: DE })
