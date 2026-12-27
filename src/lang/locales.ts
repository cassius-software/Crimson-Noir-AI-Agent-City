// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the list of the languages the page is written in, and what the page may do with
 * each: its tag (BCP 47), its own name for itself (the endonym, which a player lost in a language they cannot read
 * can still find), its direction, and its stage.
 *
 *   source   English, the language every line is written in first and every other falls back to.
 *   auto     complete and reviewed: a device that asks for it gets it with no choice made.
 *   preview  partly translated: offered in the Menu, the console's `lang` and `?lang=`, marked as a preview, and never
 *            picked for a device on its own (a half-translated page the player did not ask for would read as broken).
 *   hidden   a check for the people building the page (the pseudo-language that shows every line not yet translated,
 *            and the mirrored one that lays the page out right to left in English); reached only by `?lang=` or the
 *            console, never offered.
 *
 * Every endonym and stage here is ours. The languages that read right to left are named by hand (RTL) rather than
 * asked of Intl.Locale's text info, which not every engine has.
 * What breaks if it is removed? Nothing would know which languages exist: the Menu could not offer one, the device's
 * language could not be matched, and the page could not say which way its text runs.
 */

export type Stage = 'source' | 'auto' | 'preview' | 'hidden'
export type Dir = 'ltr' | 'rtl'

export interface LocaleRow {
  /** The catalog's tag: a language, and a region or script only where the catalog is written for one (pt-BR). */
  readonly tag: string
  /** The language's own name for itself, in its own script. */
  readonly endonym: string
  /** Its English name, for the console's list and for people reviewing the page. */
  readonly english: string
  readonly dir: Dir
  readonly stage: Stage
}

/** The page's own language: every line is written in it first, and every other language falls back to it. */
export const SOURCE = 'en'

/** The pseudo-language: English with every letter accented and a third more length, in ⟦ ⟧, to show what is untranslated. */
export const PSEUDO = 'en-XA'

/**
 * The mirrored pseudo-language: English words on a page laid out right to left (<html dir="rtl">), numbers formatted
 * as the engine formats an Arabic locale's, to show what does not yet turn round before a right-to-left language is
 * written. Its tag is Arabic's in a private-use region (XB), as browsers name the same check; it has no catalog.
 */
export const PSEUDO_RTL = 'ar-XB'

/**
 * The languages, in the order the Menu offers them. French first after English as Canada's other official language;
 * Spanish (written for Latin America), Brazilian Portuguese and German after it. Every one of these is written in
 * Latin letters, which the 14A screen reads (02_Define_The_Rules/conduct.ts); a language in another script joins once
 * that screen reads its script.
 */
export const LOCALES: readonly LocaleRow[] = Object.freeze([
  { tag: 'en', endonym: 'English', english: 'English', dir: 'ltr', stage: 'source' },
  { tag: 'fr', endonym: 'Français', english: 'French', dir: 'ltr', stage: 'preview' },
  { tag: 'es', endonym: 'Español', english: 'Spanish', dir: 'ltr', stage: 'preview' },
  { tag: 'pt-BR', endonym: 'Português (Brasil)', english: 'Portuguese (Brazil)', dir: 'ltr', stage: 'preview' },
  { tag: 'de', endonym: 'Deutsch', english: 'German', dir: 'ltr', stage: 'preview' },
  { tag: PSEUDO, endonym: 'Ëñĝļîšĥ (pseudo)', english: 'Pseudo-English', dir: 'ltr', stage: 'hidden' },
  { tag: PSEUDO_RTL, endonym: 'English, mirrored (pseudo)', english: 'Pseudo right-to-left', dir: 'rtl', stage: 'hidden' },
] satisfies LocaleRow[])

/** The languages written right to left, by their language subtag (for the rows to come, and for a device's tag). */
export const RTL: ReadonlySet<string> = new Set(['ar', 'arc', 'ckb', 'dv', 'fa', 'he', 'iw', 'ks', 'ps', 'sd', 'ug', 'ur', 'yi'])

/** The row of a tag, matched without regard to case; undefined for a tag the page has no catalog for. */
export function rowOf(tag: string): LocaleRow | undefined {
  const t = tag.toLowerCase()
  return LOCALES.find((r) => r.tag.toLowerCase() === t)
}

/** The languages a player is offered (the Menu's cycle, the console's list): every one but the hidden. */
export function offered(): LocaleRow[] {
  return LOCALES.filter((r) => r.stage !== 'hidden')
}

/** The languages a device may be given without a choice: the source and every complete one. */
export function automatic(): LocaleRow[] {
  return LOCALES.filter((r) => r.stage === 'source' || r.stage === 'auto')
}
