// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the pseudo-language (locales.ts PSEUDO, `?lang=en-XA`): every line that has gone
 * through the catalogs comes out as its English with each letter accented, a third longer, between ⟦ and ⟧. Anything
 * on screen still in plain English has not been moved into the catalogs yet; anything cut off or overlapping will be
 * cut off in a long language too; and the accents show which fonts hold the letters. Values (a name, a number) are
 * left as they are, so a line built by joining pieces shows its seams. Hidden from players; for the people building
 * the page, who need not read another language to check one.
 * What breaks if it is removed? Untranslated and clipped lines could only be found by reading every screen in every language.
 */
import type { Part } from './message.ts'

const LOWER = 'áƀçðéƒĝĥîĵķļɱñöþǫŕšţüṽŵẋýž'
const UPPER = 'ÅƁÇÐÉƑĜĤÎĴĶĻṀÑÖÞǪŔŠŢÜṼŴẊÝŽ'

/** A letter of a to z accented; every other character as it is. */
function accent(text: string): string {
  let out = ''
  for (const ch of text) {
    const c = ch.charCodeAt(0)
    if (c >= 97 && c <= 122) out += [...LOWER][c - 97]
    else if (c >= 65 && c <= 90) out += [...UPPER][c - 65]
    else out += ch
  }
  return out
}

/** The pseudo-language's form of a formatted line: text accented, values kept, a third more length, between ⟦ ⟧. */
export function pseudo(parts: readonly Part[]): Part[] {
  let length = 0
  const out: Part[] = parts.map((p) => {
    length += (typeof p === 'string' ? p : p.text).length
    return typeof p === 'string' ? accent(p) : p
  })
  const pad = '·'.repeat(Math.max(1, Math.ceil(length * 0.35)))
  return ['⟦', ...out, ` ${pad}⟧`]
}
