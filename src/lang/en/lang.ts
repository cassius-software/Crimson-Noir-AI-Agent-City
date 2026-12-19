// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the English of the language switch itself: how the page names a language that
 * follows the device and one that is only partly translated. The languages' own names are not here: each is written
 * in its own language (../locales.ts endonym) and never translated.
 * What breaks if it is removed? The Language item could not say that it follows the device, or that a language is a preview.
 */
export const lang = {
  /** The language in use follows the device's. {name} is that language's own name ("English"). */
  auto: 'Auto ({name})',
  /** A language that is only partly translated so far. {name} is its own name ("Français"). */
  preview: '{name} (preview)',
} as const
