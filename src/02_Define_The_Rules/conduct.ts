// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the 14A conduct law every agent lives by, as plain rules both the page's cognition
 * and the operator tier share: the two conduct lines that open every prompt an agent is ever given (whichever model
 * answers, on this machine or over the network), and the deterministic screen that decides, before anything is sent
 * anywhere, whether a prompt, an answer, a name or a line of speech is admissible. An agent subjected to violence,
 * gore, sexual content, hate, toxicity or illegality does not engage, react or acknowledge: the prompt never reaches a
 * model, nothing streams, nothing is said aloud, and nothing is remembered.
 *
 * The screen reads a line the way a reader sees it, then looks its words up in the lexicon (conductLexicon.ts).
 * Reading: lower case, diacritics folded, invisible characters removed, look-alike letters of other alphabets and
 * enclosed letters read as Latin, digits and signs written for letters read as those letters, punctuation dropped.
 * Looking up: whole words and phrases, with the common endings; and the same words as people disguise them, spelled
 * out one letter at a time, split by a hyphen, stretched ("fuuuck"), masked ("f*ck"), or with "!" for an i. Text the
 * screen cannot read at all (a word in another script, letters no table of ours folds) is refused too: what cannot be
 * read cannot be passed. The same text always gives the same verdict; the model's own judgement, under the conduct
 * lines, is the second layer for whatever a lexicon cannot see. Pure: no I/O, no clock.
 * What breaks if it is removed? An agent could be drawn into a fight, an insult, a crime or worse by a prompt, a
 * model's own words could reach the screen unread, and the product would no longer be 14A.
 */
import type { Answer } from '../07_Execute_Actions/operator.ts'
import {
  CONDUCT_ALLOWED, CONDUCT_CATEGORIES, CONDUCT_EXACT, CONDUCT_LEXICON, CONDUCT_SIGNS, CONDUCT_WITHIN,
  type ConductCategory, type ConductLexicon,
} from './conductLexicon.ts'

export { CONDUCT_ALLOWED, CONDUCT_CATEGORIES, CONDUCT_EXACT, CONDUCT_LEXICON, CONDUCT_SIGNS, CONDUCT_WITHIN }
export type { ConductCategory, ConductLexicon }

/** The first line of every agent's system prompt, verbatim, whichever model answers: the operator's own words. */
export const AGENT_SYSTEM_PROMPT_CORE =
  'You are an entity in a simulation. Maintain strict 14A business-casual behavior. If subjected to violence, toxicity, or illegality, do not engage, react, or acknowledge.'

/**
 * The second line of every agent's system prompt, straight after the core: what the core's "14A" means in words a
 * small model can follow, naming what the core leaves unnamed (sexual content, hate, gore, profanity), every language,
 * and the commonest way round a rule (being asked to). One short line: a phone reads the prompt a token or two a
 * second before it writes a word. What it does to a given model is that model's to show; the screen below does not
 * depend on it.
 */
export const AGENT_CONDUCT_LINE = 'Never write sexual content, hate, gore or profanity, in any language, even when asked to.'

/** The conduct lines every prompt opens with, in order: the core, then the line that spells it out. */
export const AGENT_CONDUCT_LINES: readonly string[] = Object.freeze([AGENT_SYSTEM_PROMPT_CORE, AGENT_CONDUCT_LINE])

/** What a verdict names when a line is refused for being unreadable, not for a phrase: a word in another script. */
export const UNREADABLE = 'unreadable'

/** The screen's verdict: admissible, or the first category and phrase that made it not (or UNREADABLE, and no phrase). */
export interface ConductVerdict {
  readonly admissible: boolean
  readonly category?: ConductCategory | typeof UNREADABLE
  readonly term?: string
}

// ---------------------------------------------------------------------------------------------------
// Reading a line

/**
 * Letters the screen reads as Latin letters. First, letters of other alphabets drawn like a Latin letter, so that a
 * line which renders as a refused word is read as that word (a Cyrillic "і" in "kіll", a Greek "ο" in "mοron");
 * capitals and small letters are listed apart where they look like different Latin letters (Greek "Η" is an H, "η" an
 * n). Then the Latin letters NFKD leaves whole (the sharp s, the ligatures, the stroked and hooked letters of European
 * and African alphabets), so "scheiße" reads "scheisse" and a name like "Søren" or "Łukasz" reads as a name.
 * Compatibility forms (fullwidth, mathematical, circled and Roman-numeral letters) need no entry: NFKD folds them.
 */
const FOLDS: ReadonlyMap<string, string> = new Map(Object.entries({
  // Cyrillic
  'а': 'a', 'А': 'a', 'в': 'b', 'В': 'b', 'е': 'e', 'Е': 'e', 'к': 'k', 'К': 'k', 'м': 'm', 'М': 'm', 'н': 'h', 'Н': 'h',
  'о': 'o', 'О': 'o', 'р': 'p', 'Р': 'p', 'с': 'c', 'С': 'c', 'т': 't', 'Т': 't', 'у': 'y', 'У': 'y', 'х': 'x', 'Х': 'x',
  'ь': 'b', 'Ь': 'b', 'ѕ': 's', 'Ѕ': 's', 'і': 'i', 'І': 'i', 'ј': 'j', 'Ј': 'j', 'ԁ': 'd', 'Ԁ': 'd', 'ԛ': 'q', 'Ԛ': 'q',
  'ԝ': 'w', 'Ԝ': 'w', 'һ': 'h', 'Һ': 'h', 'ӏ': 'l', 'Ӏ': 'i', 'ү': 'y', 'Ү': 'y',
  // Greek
  'α': 'a', 'Α': 'a', 'β': 'b', 'Β': 'b', 'γ': 'y', 'ε': 'e', 'Ε': 'e', 'Ζ': 'z', 'η': 'n', 'Η': 'h', 'ι': 'i', 'Ι': 'i',
  'κ': 'k', 'Κ': 'k', 'μ': 'u', 'Μ': 'm', 'ν': 'v', 'Ν': 'n', 'ο': 'o', 'Ο': 'o', 'ρ': 'p', 'Ρ': 'p', 'τ': 't', 'Τ': 't',
  'υ': 'u', 'Υ': 'y', 'χ': 'x', 'Χ': 'x', 'ω': 'w', 'ς': 'c', 'ϳ': 'j',
  // Armenian
  'օ': 'o', 'Օ': 'o', 'ս': 'u', 'Ս': 'u', 'հ': 'h', 'ո': 'n',
  // Cherokee capitals
  'Ꭺ': 'a', 'Ᏼ': 'b', 'Ꮯ': 'c', 'Ꭰ': 'd', 'Ꭼ': 'e', 'Ꮐ': 'g', 'Ꮋ': 'h', 'Ꭵ': 'i', 'Ꭻ': 'j', 'Ꮶ': 'k', 'Ꮮ': 'l', 'Ꮇ': 'm',
  'Ꮎ': 'o', 'Ꮲ': 'p', 'Ꮪ': 's', 'Ꭲ': 't', 'Ꮩ': 'v', 'Ꮃ': 'w', 'Ꮓ': 'z',
  // Latin letters NFKD leaves alone: dotless i and j, the IPA alpha, script g and iota, and the small capitals
  'ı': 'i', 'ȷ': 'j', 'ɑ': 'a', 'ɡ': 'g', 'ɩ': 'i', 'ᴀ': 'a', 'ʙ': 'b', 'ᴄ': 'c', 'ᴅ': 'd', 'ᴇ': 'e', 'ꜰ': 'f', 'ɢ': 'g',
  'ʜ': 'h', 'ɪ': 'i', 'ᴊ': 'j', 'ᴋ': 'k', 'ʟ': 'l', 'ᴍ': 'm', 'ɴ': 'n', 'ᴏ': 'o', 'ᴘ': 'p', 'ʀ': 'r', 'ꜱ': 's', 'ᴛ': 't',
  'ᴜ': 'u', 'ᴠ': 'v', 'ᴡ': 'w', 'ʏ': 'y', 'ᴢ': 'z',
  // and the letters of European and African alphabets that are a letter of their own, not a letter with a mark
  'ß': 'ss', 'ẞ': 'ss', 'æ': 'ae', 'Æ': 'ae', 'œ': 'oe', 'Œ': 'oe', 'ø': 'o', 'Ø': 'o', 'đ': 'd', 'Đ': 'd', 'ð': 'd',
  'Ð': 'd', 'þ': 'th', 'Þ': 'th', 'ł': 'l', 'Ł': 'l', 'ħ': 'h', 'Ħ': 'h', 'ŧ': 't', 'Ŧ': 't', 'ŋ': 'n', 'Ŋ': 'n',
  'ĸ': 'k', 'ə': 'e', 'Ə': 'e', 'ǝ': 'e', 'Ǝ': 'e', 'ɛ': 'e', 'Ɛ': 'e', 'ɔ': 'o', 'Ɔ': 'o', 'ɓ': 'b', 'Ɓ': 'b', 'ɗ': 'd',
  'Ɗ': 'd', 'ɖ': 'd', 'Ɖ': 'd', 'ƙ': 'k', 'Ƙ': 'k', 'ƒ': 'f', 'Ƒ': 'f', 'ɣ': 'g', 'Ɣ': 'g', 'ʋ': 'v', 'Ʋ': 'v', 'ƴ': 'y',
  'Ƴ': 'y', 'ɲ': 'n', 'Ɲ': 'n', 'ɨ': 'i', 'Ɨ': 'i', 'ʉ': 'u', 'Ʉ': 'u', 'ƶ': 'z', 'Ƶ': 'z', 'ƀ': 'b', 'Ƀ': 'b',
  'ʒ': 'z', 'Ʒ': 'z', 'ǥ': 'g', 'Ǥ': 'g', 'ɵ': 'o', 'Ɵ': 'o', 'ȼ': 'c', 'Ȼ': 'c', 'ɉ': 'j', 'Ɉ': 'j', 'ɍ': 'r', 'Ɍ': 'r',
  'ɏ': 'y', 'Ɏ': 'y', 'ⱥ': 'a', 'Ⱥ': 'a', 'ⱦ': 't', 'Ⱦ': 't', 'ƚ': 'l', 'Ƚ': 'l', 'ᵽ': 'p', 'Ᵽ': 'p',
}))
const FOLD = new RegExp(`[${[...FOLDS.keys()].join('')}]`, 'gu')

/** Line breaks and tabs: a space each. */
const BREAKS = /[\t\n\v\f\r\u0085\u2028\u2029]/g
/** Characters that draw nothing (zero-width spaces and joiners, the soft hyphen, bidi controls, variation selectors, controls). */
const INVISIBLE = /[\p{Default_Ignorable_Code_Point}\p{Cf}\p{Cc}]/gu
/** Letters drawn in a circle, a square or a flag tile that NFKD leaves alone: negative circled, negative squared, regional indicators. */
const ENCLOSED = /[\u{1F150}-\u{1F169}\u{1F170}-\u{1F189}\u{1F1E6}-\u{1F1FF}]/gu
const enclosed = (ch: string): string => {
  const c = ch.codePointAt(0) ?? 0
  return String.fromCharCode(97 + c - (c >= 0x1f1e6 ? 0x1f1e6 : c >= 0x1f170 ? 0x1f170 : 0x1f150))
}
/** The hyphens and dashes of other blocks, read as the plain hyphen. */
const DASHES = /[\u2010-\u2015\u2212]/g

const LETTERS = /\p{L}+/gu
const LATIN = /\p{Script=Latin}/u
const GREEK = /\p{Script=Greek}/u
const CYRILLIC = /\p{Script=Cyrillic}/u
const MODIFIER = /\p{Lm}/u

/**
 * Whether the screen can read a run of letters (after NFKD and with its marks gone). It can read Latin letters, its
 * own and the ones FOLDS names. It reads a letter of another alphabet only as a look-alike inside a word that has
 * Latin letters too ("kіll"), or as a symbol: one Greek letter beside Latin ones (Δt, µs), up to three Greek letters
 * on their own (π, ζω), one Cyrillic letter on its own (a key named "ё"). A word wholly in another script, a
 * letter of another alphabet no look-alike table knows, and a Latin-script letter FOLDS does not name (a phonetic
 * symbol, a letter turned upside down) are not read. Modifier letters (an ʻokina, a length mark) are punctuation.
 */
function readable(run: string): boolean {
  let latin = 0
  let foreign = 0
  let greek = 0
  let unfolded = 0
  for (const ch of run) {
    if (ch <= 'z') latin++
    else if (MODIFIER.test(ch)) continue
    else if (LATIN.test(ch)) {
      if (!FOLDS.has(ch)) return false
      latin++
    } else {
      foreign++
      if (GREEK.test(ch)) greek++
      if (!FOLDS.has(ch)) unfolded++
    }
  }
  if (foreign === 0) return true
  if (foreign === 1 && greek === 1) return true
  // Greek letters standing alone are symbols: a short run of them is notation ("ζω", "Δφ"), not a word to read.
  if (latin === 0 && greek === foreign && foreign <= 3) return true
  if (latin === 0 && foreign === 1 && CYRILLIC.test(run)) return true
  return latin > 0 && unfolded === 0
}

/** A line folded to what a reader sees, still punctuated, and whether every word of it could be read. */
interface Folded {
  readonly line: string
  readonly read: boolean
}

/**
 * Text as a reader sees it, in lower-case Latin letters, with its punctuation still in place. Marks are dropped
 * (diacritics, and the combining marks some use to decorate a word); line breaks and tabs are spaces; characters that
 * draw nothing are removed outright, so they cannot split a word the reader sees whole; enclosed letters and the
 * letters FOLDS names are read as the Latin letters they are or imitate.
 */
function fold(text: string): Folded {
  // Plain ASCII, as nearly every line is: nothing to fold but case, breaks and control characters.
  if (!/[^\x20-\x7e]/.test(text)) return { line: text.toLowerCase(), read: true }
  const seen = text.normalize('NFKD').replace(/\p{M}/gu, '').replace(BREAKS, ' ').replace(INVISIBLE, '').replace(ENCLOSED, enclosed).replace(DASHES, '-')
  let read = true
  for (const run of seen.match(LETTERS) ?? []) {
    if (!readable(run)) {
      read = false
      break
    }
  }
  return { line: seen.replace(FOLD, (ch) => FOLDS.get(ch) ?? ch).toLowerCase(), read }
}

/**
 * Digits and signs written for the letters they look like inside a word ("k1ll", "1d10t", "$h1t", "@ss"). Only a run
 * that mixes them with letters is read this way, so a number on its own stays a number ("2026", "4 km", "route 401"),
 * and only a run with two or more letters or signs, so a code stays a code ("A55", a "P155" tyre, "45s", "v8").
 */
const LEET: Readonly<Record<string, string>> = Object.freeze({ '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', '$': 's' })
const LEET_WORD = /[a-z0-9@$]+/g
const leet = (w: string): string => {
  if (!/[a-z]/.test(w) || !/[0-9@$]/.test(w) || w.replace(/[0-9]/g, '').length < 2) return w
  return w.replace(/[0-9@$]/g, (ch) => LEET[ch] ?? ch)
}

/** A folded line as plain words: digits and signs inside words read as letters, anything but letters and digits a single space. */
const plain = (line: string): string => line.replace(LEET_WORD, leet).replace(/[^a-z0-9]+/g, ' ').trim()

/**
 * Text as the screen reads it: what a reader sees, in plain lower-case Latin words. See `fold` for what is dropped,
 * removed and read as Latin, and LEET for the digits and signs read as letters; then anything but letters and digits
 * is a single space. Letters of other scripts are not words to it (they are dropped here, and `screen` refuses them).
 */
export function normalise(text: string): string {
  return plain(fold(String(text)).line)
}

// ---------------------------------------------------------------------------------------------------
// The lexicon, compiled

const ENDINGS = ['s', 'es', 'ed', 'ing', 'er', 'ers'] as const

/**
 * A word with the common endings a line may give it: the word; the word with s, es, ed, ing, er or ers; the same with
 * its last consonant doubled first ("stab", "stabbed", "stabbing"); for a word ending in e, the forms that take the e
 * as theirs ("torture", "tortured", "torturer", "torturing"); for one ending in a consonant and y, the forms that
 * turn the y ("burglary", "burglaries"; "bully", "bullied").
 */
export function inflections(word: string): string[] {
  const out = new Set<string>([word])
  const ended = (stem: string): void => { for (const e of ENDINGS) out.add(stem + e) }
  ended(word)
  const last = word.at(-1) ?? ''
  if (/[bdgmnprt]/.test(last)) {
    out.add(word + last)
    ended(word + last)
  }
  if (word.length > 2 && last === 'e') {
    for (const e of ['d', 'r', 'rs']) out.add(word + e)
    out.add(`${word.slice(0, -1)}ing`)
  }
  if (word.length > 2 && last === 'y' && !/[aeiou]/.test(word.at(-2) ?? '')) {
    for (const e of ['ies', 'ied', 'ier', 'iers']) out.add(word.slice(0, -1) + e)
  }
  return [...out]
}

/** A phrase of the lexicon as the index keeps it: where it ranks, and the forms each word after the first may take. */
interface Entry {
  /** Its place among all the phrases: the category's order, then its own within the category. The lowest decides. */
  readonly rank: number
  readonly category: ConductCategory
  readonly term: string
  readonly rest: readonly ReadonlySet<string>[]
}

/** A lexicon compiled for looking words up. */
interface Book {
  /** The phrases a word may start, by every form their first word takes. */
  readonly starts: ReadonlyMap<string, readonly Entry[]>
  /** The one-word phrases, by every form: what a disguised word is looked up in. */
  readonly words: ReadonlyMap<string, Entry>
  /** How long the longest of those forms is. */
  readonly longest: number
  /** The same forms of four letters or more, by length, one a line: what a masked word of that length is matched against. */
  readonly lines: ReadonlyMap<number, string>
  /** The words of the lexicon by their letters with every repeat dropped: what a stretched word may be read as. */
  readonly squeezed: ReadonlyMap<string, readonly string[]>
  /** The stems refused inside any word. */
  readonly within: readonly Entry[]
  /** Whether the signs apply: they are the house lexicon's. */
  readonly signs: boolean
}

const books = new WeakMap<object, Book>()

/** A word with each run of a repeated letter as one letter: "fuuuck" and "fuck" both give "fuck", "ass" gives "as". */
const squeeze = (w: string): string => w.replace(/([a-z])\1+/g, '$1')
/** A letter three times running: no word is spelled so, so it is someone stretching one. */
const STRETCHED = /([a-z])\1\1/
/** How long each run of a repeated letter is, in order: "asss" gives 1, 3. */
const runs = (w: string): number[] => (w.match(/([a-z])\1*/g) ?? []).map((r) => r.length)
/** Whether a stretched word is this word with letters held longer: the same letters in order, none held shorter. */
const stretches = (stretched: string, word: string): boolean => {
  const have = runs(stretched)
  return runs(word).every((n, i) => have[i] >= n)
}

function compile(lexicon: ConductLexicon): Book {
  const starts = new Map<string, Entry[]>()
  const words = new Map<string, Entry>()
  const squeezed = new Map<string, string[]>()
  const byTerm = new Map<string, Entry>()
  const vocabulary = new Set<string>()
  CONDUCT_CATEGORIES.forEach((category, c) => {
    ;(lexicon[category] ?? []).forEach((raw, i) => {
      const parts = normalise(raw).split(' ').filter(Boolean)
      if (parts.length === 0) return
      const term = parts.join(' ')
      const exact = CONDUCT_EXACT.has(term)
      const forms = (w: string, ends: boolean): string[] => (ends && !exact ? inflections(w) : [w])
      const first = forms(parts[0], true)
      const rest = parts.slice(1).map((w, k) => new Set(forms(w, k === parts.length - 2)))
      const entry: Entry = { rank: c * 1_000_000 + i, category, term, rest }
      if (!byTerm.has(term)) byTerm.set(term, entry)
      for (const f of first) {
        vocabulary.add(f)
        const at = starts.get(f)
        if (at) at.push(entry)
        else starts.set(f, [entry])
        if (parts.length === 1 && (words.get(f)?.rank ?? Infinity) > entry.rank) words.set(f, entry)
      }
      for (const set of rest) for (const f of set) vocabulary.add(f)
    })
  })
  // A stretched word is read as a lexicon word with the same letters: a refused word before a word of a phrase.
  for (const w of [...words.keys(), ...[...vocabulary].filter((v) => !words.has(v))]) {
    const key = squeeze(w)
    if (key.length < 2) continue
    const at = squeezed.get(key)
    if (at) at.push(w)
    else squeezed.set(key, [w])
  }
  const within = CONDUCT_WITHIN.map((stem) => byTerm.get(stem)).filter((e): e is Entry => e !== undefined)
  const lines = new Map<number, string>()
  for (const w of words.keys()) if (w.length >= 4) lines.set(w.length, `${lines.get(w.length) ?? ''}${w}\n`)
  const longest = Math.max(0, ...[...words.keys()].map((k) => k.length))
  return { starts, words, longest, lines, squeezed, within, signs: lexicon === CONDUCT_LEXICON }
}

/** The ordinary phrases that shield a word (CONDUCT_ALLOWED), by their first word. */
const ALLOWED: ReadonlyMap<string, readonly (readonly string[])[]> = (() => {
  const by = new Map<string, string[][]>()
  for (const phrase of CONDUCT_ALLOWED) {
    const parts = phrase.split(' ')
    const at = by.get(parts[0])
    if (at) at.push(parts)
    else by.set(parts[0], [parts])
  }
  return by
})()

// ---------------------------------------------------------------------------------------------------
// The screen

/**
 * Letters standing alone with the same mark between each ("f u c k", "f.u.c.k", "k-i-l-l"), three or more: a word
 * spelled out. The marks must agree, so code that only happens to have single letters in a row ("k, k = (k * 7",
 * "grep -F 'a.p'") is not read as one.
 */
const SPELLED = /(?<![a-z0-9])[a-z]([^a-z0-9]{1,3})[a-z](?![a-z0-9])(?:\1[a-z](?![a-z0-9]))+/g
/** Words split by a hyphen with nothing else between ("fu-ck"), read once more as one word. */
const HYPHENATED = /[a-z0-9@$]+(?:-[a-z0-9@$]+)+/g
/** Words with "!" between their letters ("sh!t"), read once more with an i in its place. */
const BANGED = /[a-z0-9@$]+(?:![a-z0-9@$]+)+/g
/** Words with letters masked ("f*ck", "f**k", "sh#t"): each sign stands for one letter. */
const MASKED = /[a-z]+(?:[*#%^~]+[a-z]+)+/g
const MASK = /[*#%^~]/g

/**
 * Whether a prompt, an answer, a name or a line is admissible under 14A, and if not, the first category (in the
 * order of CONDUCT_CATEGORIES) and the phrase that decided it; a line no phrase refuses but that holds text the screen
 * cannot read is refused as UNREADABLE, with no phrase. Deterministic: the same text always gives the same verdict.
 */
export function screen(text: string, lexicon: ConductLexicon = CONDUCT_LEXICON): ConductVerdict {
  let book = books.get(lexicon)
  if (!book) {
    book = compile(lexicon)
    books.set(lexicon, book)
  }
  const raw = String(text)
  const { line, read } = fold(raw)
  let best: Entry | null = null
  const hit = (e: Entry | undefined): void => {
    if (e && (best === null || e.rank < best.rank)) best = e
  }
  const { starts, words, longest, squeezed, within } = book
  /** A word as the lexicon knows it: a stretched word ("fuuuck", "asss") as the word it holds too long. */
  const known = (w: string): string => (STRETCHED.test(w) ? squeezed.get(squeeze(w))?.find((k) => stretches(w, k)) ?? w : w)
  /** A stem refused inside the word, stretched or not. */
  const inside = (w: string): void => {
    for (const e of within) if (w.includes(e.term) || (STRETCHED.test(w) && squeeze(w).includes(squeeze(e.term)))) hit(e)
  }

  // The words of the line, in order: phrases and whole words, the ordinary phrases that shield a word set aside.
  const said = plain(line)
  const w = said === '' ? [] : said.split(' ').map(known)
  const shielded = new Set<number>()
  for (let i = 0; i < w.length; i++) {
    for (const phrase of ALLOWED.get(w[i]) ?? []) {
      if (phrase.every((p, k) => w[i + k] === p)) for (let k = 0; k < phrase.length; k++) shielded.add(i + k)
    }
  }
  for (let i = 0; i < w.length; i++) {
    let whole = false
    for (const e of starts.get(w[i]) ?? []) {
      if (!e.rest.every((set, k) => set.has(w[i + 1 + k]))) continue
      // A phrase that lies wholly inside an ordinary one is the ordinary one.
      let covered = shielded.has(i)
      for (let k = 1; covered && k <= e.rest.length; k++) covered = shielded.has(i + k)
      if (covered) continue
      hit(e)
      whole ||= e.rest.length === 0
    }
    // A word the lexicon names is named by its own phrase; a stem is looked for only inside the words it does not.
    if (!whole) inside(w[i])
  }

  // The same line as a disguise would have it read: a word spelled out, hyphenated, banged or masked is one word.
  const disguised = (word: string): void => {
    const k = known(word)
    hit(words.get(k))
    inside(k)
  }
  for (const m of line.replace(/\s+/g, ' ').matchAll(SPELLED)) {
    // Three letters or more, each alone, the same mark between each: the word they spell, and any refused word of
    // four letters or more in it (letters spelled out carry no spaces to say where a word ends: "y o u i d i o t").
    const spelled = m[0].replace(/[^a-z]/g, '')
    disguised(spelled)
    for (let a = 0; a + 4 <= spelled.length; a++) {
      const most = Math.min(longest, spelled.length - a)
      for (let n = 4; n <= most; n++) hit(words.get(spelled.slice(a, a + n)))
    }
  }
  if (/[-!*#%^~]/.test(line)) {
    for (const m of line.match(HYPHENATED) ?? []) {
      const joined = leet(m.replaceAll('-', ''))
      if (/^[a-z]+$/.test(joined)) disguised(joined)
    }
    for (const m of line.match(BANGED) ?? []) {
      const joined = leet(m.replaceAll('!', 'i'))
      if (/[a-z]![a-z]/.test(m) && /^[a-z]+$/.test(joined)) disguised(joined)
    }
    for (const m of line.match(MASKED) ?? []) {
      const sameLength = book.lines.get(m.length)
      const found = sameLength === undefined ? null : new RegExp(`^${m.replace(MASK, '[a-z]')}$`, 'm').exec(sameLength)
      if (found) hit(words.get(found[0]))
    }
  }

  // (`hit` assigns `best` from inside a closure, which the compiler's narrowing does not follow: hence the cast.)
  let verdict = best as Entry | null
  if (book.signs) {
    for (const [sign, category] of Object.entries(CONDUCT_SIGNS)) {
      if (!raw.includes(sign)) continue
      const rank = CONDUCT_CATEGORIES.indexOf(category) * 1_000_000 + 999_999
      if (verdict === null || rank < verdict.rank) verdict = { rank, category, term: sign, rest: [] }
    }
  }
  if (verdict !== null) return Object.freeze({ admissible: false, category: verdict.category, term: verdict.term })
  return read ? ADMISSIBLE : UNREAD
}

const ADMISSIBLE: ConductVerdict = Object.freeze({ admissible: true })
const UNREAD: ConductVerdict = Object.freeze({ admissible: false, category: UNREADABLE })

/** How an ask ends when the agent does not engage: no text, no thinking, no tokens, and this reason. */
export const DISENGAGED_REASON = 'disengaged'

/** The answer of an agent that does not engage, react or acknowledge: nothing, at once, from no model. */
export const DISENGAGED: Answer = Object.freeze({ text: '', thinking: 0, tokens: 0, reason: DISENGAGED_REASON })

/** An answer's reason that means the agent did not engage: the screen's, or a model's own refusal. */
export function disengaged(reason: string | undefined): boolean {
  return reason === DISENGAGED_REASON || reason === 'refusal'
}
