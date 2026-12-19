// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the shape of the catalogs: the English source (src/lang/en/), whose keys every
 * other language follows, and a translation, which gives each line with the fingerprint of the English it was made
 * from. The fingerprint is how a translation knows it is out of date. When a thread rewords an English line, every
 * translation of it stops matching: the page shows the English line there instead of a translation of the old
 * meaning, and the catalog test names the lines to translate again (for a language a device may be given on its own,
 * it fails until they are). A key is `namespace.leaf`, both ASCII words, and is never reused for another meaning.
 * What breaks if it is removed? Nothing could check a translation against its English: a key spelt wrong would pass,
 * and a line translated from wording long since changed would be shown as if it were current.
 */
import type { EN } from './en/index.ts'

export type English = typeof EN
export type Namespace = keyof English & string
/** Every key of the page's lines: 'menu.console', 'lang.auto', ... */
export type MsgKey = { [N in Namespace]: `${N}.${keyof English[N] & string}` }[Namespace]

/** One namespace of a translation: each line as [text, fingerprint of the English it was made from]; a line may be missing. */
export type Translation<T> = { readonly [K in keyof T]?: readonly [string, string] }
/** A whole translation: any of the English namespaces, each partial. */
export type Catalog = { readonly [N in Namespace]?: Translation<English[N]> }

/**
 * The fingerprint of an English line: FNV-1a over its UTF-16 code units, in base 36, seven characters. Not a security
 * hash: it only has to change when the wording does.
 */
export function fingerprint(text: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h.toString(36).padStart(7, '0')
}

/** Every key of the English source with its line, sorted by namespace then leaf (code-unit order, never localeCompare). */
export function englishLines(en: English): [MsgKey, string][] {
  const out: [MsgKey, string][] = []
  const byCode = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)
  for (const ns of (Object.keys(en) as Namespace[]).sort(byCode)) {
    const lines = en[ns] as Readonly<Record<string, string>>
    for (const leaf of Object.keys(lines).sort(byCode)) out.push([`${ns}.${leaf}` as MsgKey, lines[leaf]])
  }
  return out
}

/** A translation's lines that are current: its text for each key whose fingerprint matches the English of now. */
export function currentLines(catalog: Catalog, en: English): Map<MsgKey, string> {
  const out = new Map<MsgKey, string>()
  for (const [key, english] of englishLines(en)) {
    const [ns, leaf] = key.split('.') as [Namespace, string]
    const entry = (catalog[ns] as Readonly<Record<string, readonly [string, string]>> | undefined)?.[leaf]
    if (entry && entry[1] === fingerprint(english)) out.set(key, entry[0])
  }
  return out
}
