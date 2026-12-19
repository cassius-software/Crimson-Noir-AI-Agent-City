// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? A device names the languages its person reads, best first (navigator.languages:
 * 'fr-CA', 'en-US'), and the page has catalogs for a few ('en', 'fr', 'pt-BR'). This matches the two: for each tag the
 * device asks for, in its order, the catalog written for exactly it, else one in the same language and script (a
 * Canadian French device reads the French catalog, a Portuguese one the Brazilian, a Traditional Chinese one never the
 * Simplified), and the first ask that matches wins. A tag is read through the engine's own Intl (canonical case,
 * likely script) where the engine has it, and by its subtags where it does not, so a malformed or unknown tag is
 * passed over, never thrown on. Pure: the caller hands in the device's list and the catalogs it may choose from.
 * What breaks if it is removed? A device's language could only match a catalog spelt exactly the same, so a 'fr-CA'
 * phone would get English, and a garbled tag from a webview could stop the page's start.
 */

/** The most tags of a device's list read (a list is a handful; this bounds a hostile one). */
export const MAX_ASKED = 16

/** A tag in its canonical form ('EN-us' → 'en-US'), or null for one that is not a language tag. */
export function canonical(raw: string): string | null {
  if (typeof raw !== 'string') return null
  const t = raw.trim().replace(/_/g, '-')
  if (t === '' || t.length > 64 || !/^[A-Za-z]{2,8}(-[A-Za-z0-9]{1,8})*$/.test(t)) return null
  try {
    return Intl.getCanonicalLocales(t)[0] ?? null
  } catch {
    return null
  }
}

interface Parts { language: string; script: string; region: string }

/** A tag's language, script and region, the script filled in by the engine's likely-subtags data where it has it. */
export function partsOf(tag: string): Parts {
  let language = tag.split('-')[0].toLowerCase()
  let script = ''
  let region = ''
  try {
    const Locale = (Intl as unknown as { Locale?: new (t: string) => { maximize(): { language: string; script?: string; region?: string } } }).Locale
    if (Locale) {
      const max = new Locale(tag).maximize()
      language = max.language
      script = max.script ?? ''
      region = max.region ?? ''
      return { language, script, region }
    }
  } catch {
    // An engine without the likely-subtags data, or a tag it refuses: read the subtags as written.
  }
  for (const sub of tag.split('-').slice(1)) {
    if (/^[A-Za-z]{4}$/.test(sub)) script = sub[0].toUpperCase() + sub.slice(1).toLowerCase()
    else if (/^([A-Za-z]{2}|\d{3})$/.test(sub)) region = sub.toUpperCase()
  }
  return { language, script, region }
}

export interface Match {
  /** The catalog chosen. */
  readonly tag: string
  /** The device's tag that chose it, canonical (the page formats numbers and sets <html lang> by it). */
  readonly asked: string
}

/**
 * The catalog for a device's languages: for each asked tag in order (at most MAX_ASKED), the offered tag equal to it,
 * else the first offered tag in the same language whose likely script is the same; null when none matches.
 */
export function negotiate(asked: readonly string[], offered: readonly string[]): Match | null {
  const offers = offered.map((tag) => ({ tag, canon: canonical(tag), parts: partsOf(tag) })).filter((o) => o.canon !== null)
  for (const raw of asked.slice(0, MAX_ASKED)) {
    const a = canonical(raw)
    if (a === null) continue
    const exact = offers.find((o) => o.canon!.toLowerCase() === a.toLowerCase())
    if (exact) return { tag: exact.tag, asked: a }
    const p = partsOf(a)
    const near = offers.find((o) => o.parts.language === p.language && (o.parts.script === '' || p.script === '' || o.parts.script === p.script))
    if (near) return { tag: near.tag, asked: a }
  }
  return null
}

/**
 * The tag the page formats numbers in and names in <html lang> for a catalog: the device's own tag where it is the
 * same language and script (a French catalog on a 'fr-CA' device writes Canadian numbers and tells a screen reader
 * Canadian French), else the catalog's tag.
 */
export function formatTagFor(catalog: string, asked: readonly string[]): string {
  const c = partsOf(catalog)
  for (const raw of asked.slice(0, MAX_ASKED)) {
    const a = canonical(raw)
    if (a === null) continue
    const p = partsOf(a)
    if (p.language === c.language && (p.script === '' || c.script === '' || p.script === c.script)) {
      // A catalog written for a region keeps it: Brazilian Portuguese is not formatted as Portugal's.
      return catalog.includes('-') && p.region !== c.region ? catalog : a
    }
  }
  return catalog
}
