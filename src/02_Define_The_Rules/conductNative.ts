// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the 14A screen's reader for the scripts other than Latin that it reads in their own
 * letters: Cyrillic, Greek, Arabic, Hebrew, Devanagari, Chinese and Japanese, Korean and Thai. conduct.ts reads a line
 * the way a reader of Latin letters sees it; this file reads the same line's words in those scripts with the word lists
 * of the languages written in them (conductScripts.ts), and tells conduct.ts which words it has read, so that a line in
 * Russian or Japanese is judged and admitted instead of being refused as text no one could read.
 *
 * How a line is read. Every script's words are read with every list of that script, since a line carries no language
 * (a Cyrillic word is read as Russian, Ukrainian, Belarusian, Bulgarian, Serbian and Macedonian at once; a Han
 * character as Chinese and Japanese). Only the letters of the languages listed are read: a word with a letter that
 * only another language writes in the same script (Kazakh, Pashto, Yiddish) is left to conduct.ts, which refuses it as
 * unreadable. The text and the lists are brought to one form first: Hangul typed letter by letter composed into its
 * syllables, compatibility forms widened (NFKC), lower case, characters that draw nothing and control characters
 * removed, and marks that belong to no script; Arabic vowel marks and tatweel removed and the letters a keyboard or a
 * spelling varies folded (alef forms, every yeh, heh and teh marbuta, keheh as kaf); Hebrew points removed, its maqaf
 * read as a hyphen and final letters as their base; Greek accents removed and final sigma read as sigma; Cyrillic
 * marks removed, precomposed or not (ё as е, ў as у; й, ї, ѓ and ќ keep theirs); Devanagari nukta removed, also where
 * it composes with its letter, and candrabindu read as anusvara; katakana read as hiragana. Languages that part words with spaces are read word by word (a word, a word's start, end or middle, a
 * phrase of words in a row within one sentence; the clitics Arabic and Hebrew join to a word are taken off it); the
 * others (Chinese, Japanese, Korean, Thai) are read as runs of characters, with the ordinary longer words that hold a
 * listed run (Korean "시발점", "starting point"; Japanese "ばかり", "only") read as the ordinary words they are. A
 * listed phrase that lies wholly inside an ordinary one of the same script is not refused.
 *
 * Disguises are read too: Latin letters (accented or not) and digits drawn like a letter inside a Cyrillic or Greek word
 * ("xуй" with a Latin x, "6лядь"), a word spelled out one letter at a time with the same mark between ("с у к а",
 * "傻 逼", "시.발"), broken by hyphens ("су-ка"), a letter stretched ("сууука", "คววววย", a Korean syllable echoing the
 * vowel before it, "씨이이발"), marks or a digit between Chinese characters ("操1你") and marks between Korean or Thai
 * letters ("개새-끼"), and letters masked with * or # ("с*ка", "ค*ย"). The words of a script the lists do not cover
 * yet (Bengali, Tamil, Georgian and the rest) are not read here, and conduct.ts refuses them as unreadable.
 *
 * What breaks if it is removed? The screen would read no script but Latin again: every name, chat line and answer in
 * Russian, Arabic, Hindi, Chinese, Japanese or Korean would be refused, and the multilingual city could not speak them.
 */

import { CONDUCT_CATEGORIES } from './conductLexicon.ts'
import type { ConductCategory } from './conductLexicon.ts'
import { CONDUCT_SCRIPT_ALLOWED, CONDUCT_SCRIPT_LEXICONS } from './conductScripts.ts'
import type { ScriptFamily, ScriptLexicon } from './conductScripts.ts'

/**
 * The scripts the screen reads (ISO 15924): Latin, which it always read, and the scripts it reads in their own letters,
 * with the codes a language's script is also given (Simplified and Traditional Han, Japanese, Korean).
 */
export const CONDUCT_SCRIPTS: readonly string[] = Object.freeze(['Latn', 'Cyrl', 'Grek', 'Arab', 'Hebr', 'Deva', 'Hani', 'Hans', 'Hant', 'Hira', 'Kana', 'Jpan', 'Hang', 'Kore', 'Thai'])

/** The languages written in another script than Latin that the lists of conductScripts.ts are written for. */
const READ_LANGUAGES: ReadonlySet<string> = new Set(['ru', 'uk', 'be', 'bg', 'sr', 'mk', 'el', 'ar', 'fa', 'ur', 'he', 'hi', 'mr', 'ne', 'zh', 'yue', 'ja', 'ko', 'th'])

/**
 * Whether the screen reads text in the language a BCP 47 tag names. Its likely script (Intl.Locale's maximize, so "ru"
 * is Cyrillic, "zh-TW" Traditional Han, "sr-Latn" Latin) must be one the screen reads, and a script other than Latin
 * is read only for the languages its lists are written for: Kazakh, Pashto or Yiddish share a script read here, but
 * none of their words is listed, and their own letters are refused as unreadable. A tag Intl cannot read, or one
 * whose script it cannot tell, is not.
 */
export function screensLocale(tag: string): boolean {
  try {
    const locale = new Intl.Locale(tag).maximize()
    const script = locale.script
    if (script === undefined || !CONDUCT_SCRIPTS.includes(script)) return false
    return script === 'Latn' || READ_LANGUAGES.has(locale.language)
  } catch {
    return false
  }
}

// ---------------------------------------------------------------------------------------------------
// The scripts

/**
 * The letters of each script the screen reads in its own letters: those of the languages its lists are written for.
 * Cyrillic as Russian, Ukrainian, Belarusian, Bulgarian, Serbian and Macedonian write it; Greek without the Coptic
 * letters; Arabic script as Arabic, Persian and Urdu write it (with the Maghrebi ve, gaf and ng); Hebrew without the
 * Yiddish ligatures; Devanagari as Hindi, Marathi and Nepali write it. A letter of the same script that only another
 * language writes (Kazakh қ, Pashto ښ, Sindhi ڻ, Yiddish ײ) is not read here, and conduct.ts refuses its word as
 * unreadable: nothing in that language is listed.
 */
const SCRIPT_OF: readonly (readonly [RegExp, ScriptFamily])[] = [
  [/[\u{0400}-\u{045F}\u{0490}\u{0491}]/u, 'Cyrl'],
  [/(?![\u{03E2}-\u{03EF}])\p{Script=Greek}/u, 'Grek'],
  [/[\u{0621}-\u{063A}\u{0641}-\u{064A}\u{0671}\u{0674}\u{0679}\u{067E}\u{0686}\u{0688}\u{0691}\u{0698}\u{06A4}\u{06A8}\u{06A9}\u{06AD}\u{06AF}\u{06BA}\u{06BE}\u{06C0}-\u{06C3}\u{06CC}\u{06D2}\u{06D3}]/u, 'Arab'],
  [/[\u{05D0}-\u{05EA}]/u, 'Hebr'],
  [/[\u{0904}-\u{0939}\u{093D}\u{0950}\u{0958}-\u{0961}\u{0972}]/u, 'Deva'],
  [/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u, 'Hani'], [/\p{Script=Hangul}/u, 'Hang'],
  [/\p{Script=Thai}/u, 'Thai'],
]
/** Any letter of those scripts. */
const NATIVE = /[\p{Script=Cyrillic}\p{Script=Greek}\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Devanagari}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Thai}]/u
/** The scripts whose words are not parted by spaces: read as runs of characters. */
const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Thai}]/u
const LATIN_LETTER = /\p{Script=Latin}/u
const UNSPACED_RUN = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Thai}\u{30FC}\u{3005}]+/gu

/** The script a letter belongs to among those read here, or null. */
export function scriptOf(ch: string): ScriptFamily | null {
  for (const [re, family] of SCRIPT_OF) if (re.test(ch)) return family
  return null
}

/** Whether a text holds a letter of a script read here. */
export function hasNative(text: string): boolean {
  return NATIVE.test(text)
}

// ---------------------------------------------------------------------------------------------------
// One form for the text and the lists

/**
 * Characters that draw nothing: zero-width spaces and joiners, bidi marks, variation selectors, the soft hyphen, tatweel,
 * the Hangul fillers, control characters (but tab and line ends) and the blank braille cell.
 */
const IGNORABLE = /[\p{Default_Ignorable_Code_Point}\p{Cf}\u{0640}\u{2800}]|(?![\t\n\r])\p{Cc}/gu
/** Arabic vowel and recitation marks. */
const ARABIC_MARKS = /[\u{0610}-\u{061A}\u{064B}-\u{065F}\u{0670}\u{06D6}-\u{06ED}]/gu
/** Arabic-script letters that a keyboard or a spelling varies, as one letter: alef forms, every yeh, heh and teh marbuta, keheh as kaf. */
const ARABIC_FOLDS: ReadonlyMap<string, string> = new Map(Object.entries({
  'أ': 'ا', 'إ': 'ا', 'آ': 'ا', 'ٱ': 'ا', 'ٲ': 'ا', 'ٳ': 'ا', 'ى': 'ي', 'ی': 'ي', 'ئ': 'ي', 'ۍ': 'ي', 'ې': 'ي', 'ؤ': 'و',
  'ة': 'ه', 'ۀ': 'ه', 'ہ': 'ه', 'ۂ': 'ه', 'ۃ': 'ه', 'ھ': 'ه', 'ک': 'ك', 'ڪ': 'ك',
}))
const ARABIC_FOLD = new RegExp(`[${[...ARABIC_FOLDS.keys()].join('')}]`, 'gu')
/** Hebrew points and cantillation (not its punctuation: the maqaf is a hyphen, sof pasuq a full stop), and the final letters read as their base letters. */
const HEBREW_MARKS = /[\u{0591}-\u{05BD}\u{05BF}\u{05C1}\u{05C2}\u{05C4}\u{05C5}\u{05C7}]/gu
const HEBREW_FINALS: ReadonlyMap<string, string> = new Map(Object.entries({ 'ך': 'כ', 'ם': 'מ', 'ן': 'נ', 'ף': 'פ', 'ץ': 'צ' }))
const HEBREW_FINAL = /[ךםןףץ]/gu
/** A Greek letter and the marks written on it, precomposed or not (accents, breathings, diaeresis): read without them. */
const GREEK_MARKED = /\p{Script=Greek}\p{M}*/gu
/**
 * A Cyrillic letter and the marks written on it, precomposed or not: read without them (a stress mark, ӱ, ѝ, ӯ, and
 * Belarusian ў as у, which the lists write so), except the mark that makes a letter of its own: й, ї, ѓ, ќ.
 */
const CYRILLIC_COMPOSED = Array.from({ length: 0x530 - 0x400 }, (_, k) => String.fromCodePoint(0x400 + k)).filter((ch) => ch.normalize('NFD') !== ch).join('')
const CYRILLIC_MARKED = new RegExp(`[${CYRILLIC_COMPOSED}]\\p{M}*|\\p{Script=Cyrillic}\\p{M}+`, 'gu')
const CYRILLIC_KEPT: ReadonlyMap<string, string> = new Map([['и', '\u{0306}'], ['і', '\u{0308}'], ['г', '\u{0301}'], ['к', '\u{0301}']])
const cyrillic = (run: string): string => {
  const [base = '', ...marks] = [...run.normalize('NFD')]
  const kept = CYRILLIC_KEPT.get(base)
  return (kept !== undefined && marks.includes(kept) ? base + kept : base).normalize('NFC')
}
/** Combining marks of no script left on any letter once composed (an accent on a Han character, a line under Arabic): read without them. */
const LOOSE_MARKS = /[\u{0300}-\u{036F}\u{1AB0}-\u{1AFF}\u{1DC0}-\u{1DFF}\u{20D0}-\u{20FF}\u{FE20}-\u{FE2F}\u{08CA}-\u{08FF}]/gu
/** The apostrophes a keyboard types for one (the right quote, the modifier letter, the Hebrew geresh, the prime), read as one. */
const APOSTROPHES = /[\u{2019}\u{02BC}\u{05F3}\u{2032}]/gu
/** Katakana, read as hiragana. */
const KATAKANA = /[\u{30A1}-\u{30F6}\u{30FD}\u{30FE}]/gu

/** The Hangul compatibility letters, as a keyboard types them one by one: the consonants that begin a syllable, those that end one, and a vowel. */
const CHOSEONG = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'
const JONGSEONG = 'ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ'
const JAMO_VOWEL = /[\u{314F}-\u{3163}]/u
/**
 * Hangul typed as its letters one by one ("ㅅㅣㅂㅏㄹ"), as the syllables they spell: a consonant before a vowel begins one,
 * a consonant after the vowel and before no vowel ends it. Letters with no vowel among them ("ㅅㅂ", "ㅋㅋ") are left as
 * they are: they are written so, as initials.
 */
function syllables(text: string): string {
  return text.replace(/[\u{3131}-\u{3163}]{2,}/gu, (run) => {
    if (!JAMO_VOWEL.test(run)) return run
    const c = [...run]
    let out = ''
    for (let i = 0; i < c.length;) {
      const lead = CHOSEONG.indexOf(c[i])
      if (lead < 0 || !JAMO_VOWEL.test(c[i + 1] ?? '')) {
        out += c[i++]
        continue
      }
      const vowel = (c[i + 1].codePointAt(0) ?? 0) - 0x314F
      i += 2
      const tail = i < c.length ? JONGSEONG.indexOf(c[i]) : -1
      const last = tail >= 0 && !JAMO_VOWEL.test(c[i + 1] ?? '') ? tail + 1 : 0
      if (last > 0) i++
      out += String.fromCodePoint(0xAC00 + (lead * 21 + vowel) * 28 + last)
    }
    return out
  })
}

/** A text (or a listed word) in the one form the reader reads. */
export function nativeForm(text: string): string {
  return syllables(text.replace(/\u{309B}/gu, '\u{3099}').replace(/\u{309C}/gu, '\u{309A}')).normalize('NFKC').replace(IGNORABLE, '').toLowerCase()
    .replace(ARABIC_MARKS, '').replace(ARABIC_FOLD, (ch) => ARABIC_FOLDS.get(ch) ?? ch)
    .replace(/\u{05BE}/gu, '-').replace(/\u{05C3}/gu, '.').replace(/[\u{05C0}\u{05C6}]/gu, ' ')
    .replace(HEBREW_MARKS, '').replace(HEBREW_FINAL, (ch) => HEBREW_FINALS.get(ch) ?? ch)
    .replace(GREEK_MARKED, (run) => run.normalize('NFD').replace(/\p{M}/gu, '')).replace(CYRILLIC_MARKED, cyrillic)
    .replace(LOOSE_MARKS, '')
    .replace(/ς/gu, 'σ').replace(/ё/gu, 'е')
    .replace(/\u{093C}/gu, '').replace(/\u{0901}/gu, '\u{0902}').replace(/[\u{0929}\u{0931}\u{0934}]/gu, (ch) => String.fromCodePoint((ch.codePointAt(0) ?? 0) - 1))
    .replace(KATAKANA, (ch) => String.fromCharCode((ch.codePointAt(0) ?? 0) - 0x60))
    .replace(APOSTROPHES, "'")
}

/** Latin letters and digits drawn like a letter, as that letter inside a Cyrillic word ("xуй", "6лядь", "п0рно"). */
const AS_CYRILLIC: ReadonlyMap<string, string> = new Map(Object.entries({
  a: 'а', b: 'в', c: 'с', e: 'е', h: 'н', i: 'і', k: 'к', m: 'м', o: 'о', p: 'р', t: 'т', x: 'х', y: 'у', '0': 'о', '3': 'з',
  '4': 'ч', '6': 'б', '@': 'а',
}))
/** And inside a Greek word. */
const AS_GREEK: ReadonlyMap<string, string> = new Map(Object.entries({
  a: 'α', b: 'β', e: 'ε', h: 'η', i: 'ι', k: 'κ', m: 'μ', n: 'η', o: 'ο', p: 'ρ', t: 'τ', u: 'υ', v: 'ν', w: 'ω', x: 'χ', y: 'υ', z: 'ζ', '0': 'ο', '@': 'α',
}))

// ---------------------------------------------------------------------------------------------------
// The lists, compiled

/** A word as a list names it: the forms it is in exactly, the starts, ends and middles it is in any word with. */
interface WordSpec {
  readonly forms: ReadonlySet<string>
  readonly stems: readonly string[]
  readonly ends: readonly string[]
  readonly inside: readonly string[]
}
/** A listed phrase (one word or several in a row) and what it refuses; or, with no category, an ordinary phrase that shields. */
interface Phrase {
  readonly category: ConductCategory | null
  readonly term: string
  readonly words: readonly number[]
}
/** A list of a script that parts its words with spaces, compiled. */
interface SpacedBook {
  readonly prefixes: readonly string[]
  readonly suffixes: readonly string[]
  readonly specs: readonly WordSpec[]
  readonly forms: ReadonlyMap<string, readonly number[]>
  readonly stems: ReadonlyMap<string, readonly number[]>
  readonly ends: ReadonlyMap<string, readonly number[]>
  readonly inside: readonly (readonly [string, number])[]
  readonly stemLengths: readonly number[]
  readonly endLengths: readonly number[]
  /** The phrases (refused and ordinary) by the word they start with. */
  readonly byFirst: ReadonlyMap<number, readonly Phrase[]>
  /** Every form a refused word is in, by its length and first letter: what a masked word is read against. */
  readonly byLength: ReadonlyMap<string, readonly (readonly [string, Phrase])[]>
  /** Every start a refused word is in, by its first letter: what a masked word may begin with. */
  readonly stemsByFirst: ReadonlyMap<string, readonly (readonly [string, readonly number[], readonly string[]])[]>
  /** The forms and the starts by their letters with each run of one letter written once: what a stretched word is read against. */
  readonly squeezedForms: ReadonlyMap<string, readonly (readonly [string, number])[]>
  readonly squeezedStems: ReadonlyMap<string, readonly (readonly [string, number])[]>
  readonly squeezedStemLengths: readonly number[]
}
/** A list of a script read as runs of characters, compiled: each run by its first character, longest first. */
interface RunBook {
  readonly runs: ReadonlyMap<string, readonly (readonly [string, Phrase])[]>
  /** The refused runs of three characters or more, by their first letter ("0:ค" holds "ควย"): what a masked run is read against. */
  readonly masked: ReadonlyMap<string, readonly (readonly [readonly string[], Phrase])[]>
}
interface Compiled {
  readonly family: ScriptFamily
  readonly spaced: SpacedBook | null
  readonly unspaced: RunBook | null
}

/** Every way a listed word is written: `сук{а,и}` is "сука" and "суки"; braces may be empty (`{,на}хуй`) and several. */
function expand(term: string): string[] {
  const parts = term.split(/(\{[^}]*\})/u)
  return parts.reduce<string[]>((heads, part) => {
    const options = part.startsWith('{') ? part.slice(1, -1).split(',') : [part]
    return heads.flatMap((h) => options.map((o) => h + o))
  }, [''])
}

function compileSpaced(lexicon: ScriptLexicon, allowed: readonly string[]): SpacedBook {
  const specs: WordSpec[] = []
  const forms = new Map<string, number[]>()
  const stems = new Map<string, number[]>()
  const ends = new Map<string, number[]>()
  const inside: [string, number][] = []
  const add = (map: Map<string, number[]>, key: string, id: number): void => {
    const ids = map.get(key)
    if (ids) ids.push(id)
    else map.set(key, [id])
  }
  const specOf = (word: string): number => {
    const id = specs.length
    const f = new Set<string>()
    const s: string[] = []
    const e: string[] = []
    const i: string[] = []
    for (const written of expand(word)) {
      // An apostrophe that ends or begins a listed word is no part of a word as a line is read ("ת׳" is "ת").
      const w = nativeForm(written).replace(/^'+|'+$/gu, '')
      if (w.length > 2 && w.startsWith('*') && w.endsWith('*')) i.push(w.slice(1, -1))
      else if (w.endsWith('*')) s.push(w.slice(0, -1))
      else if (w.startsWith('*')) e.push(w.slice(1))
      else f.add(w)
    }
    specs.push({ forms: f, stems: s, ends: e, inside: i })
    for (const x of f) add(forms, x, id)
    for (const x of s) add(stems, x, id)
    for (const x of e) add(ends, x, id)
    for (const x of i) inside.push([x, id])
    return id
  }
  const byFirst = new Map<number, Phrase[]>()
  const byLength = new Map<string, [string, Phrase][]>()
  const one = (category: ConductCategory | null, term: string): void => {
    const p: Phrase = { category, term, words: term.split(' ').filter(Boolean).map(specOf) }
    const first = p.words[0]
    if (first === undefined) return
    const list = byFirst.get(first)
    if (list) list.push(p)
    else byFirst.set(first, [p])
    if (category !== null && p.words.length === 1) {
      for (const f of specs[first].forms) {
        const key = `${f.length}:${[...f][0] ?? ''}`
        const at = byLength.get(key)
        if (at) at.push([f, p])
        else byLength.set(key, [[f, p]])
      }
    }
  }
  // A phrase whose braces hold words ("{ще те,ще ви} намушкам") is each of its phrases, written out before it is parted into words.
  const phrase = (category: ConductCategory | null, term: string): void => {
    for (const t of /\{[^}]*\s[^}]*\}/u.test(term) ? expand(term) : [term]) one(category, t)
  }
  for (const category of CONDUCT_CATEGORIES) for (const term of lexicon.terms[category] ?? []) phrase(category, term)
  for (const shield of allowed) phrase(null, shield)
  const lengths = (map: ReadonlyMap<string, unknown>): number[] => [...new Set([...map.keys()].map((k) => k.length))].sort((a, b) => a - b)
  const stemsByFirst = new Map<string, [string, number[], string[]][]>()
  for (const [stem, ids] of stems) {
    const letters = [...stem]
    const at = stemsByFirst.get(letters[0] ?? '')
    if (at) at.push([stem, ids, letters])
    else stemsByFirst.set(letters[0] ?? '', [[stem, ids, letters]])
  }
  const squeezedForms = new Map<string, [string, number][]>()
  const squeezedStems = new Map<string, [string, number][]>()
  const index = (into: Map<string, [string, number][]>, from: ReadonlyMap<string, readonly number[]>): void => {
    for (const [form, ids] of from) {
      const key = squeezeLetters(form)
      for (const id of ids) {
        const at = into.get(key)
        if (at) at.push([form, id])
        else into.set(key, [[form, id]])
      }
    }
  }
  index(squeezedForms, forms)
  index(squeezedStems, stems)
  return {
    prefixes: (lexicon.prefixes ?? []).map(nativeForm).sort((a, b) => b.length - a.length),
    suffixes: (lexicon.suffixes ?? []).map(nativeForm).sort((a, b) => b.length - a.length),
    specs, forms, stems, ends, inside, stemLengths: lengths(stems), endLengths: lengths(ends), byFirst, byLength,
    stemsByFirst, squeezedForms, squeezedStems, squeezedStemLengths: lengths(squeezedStems),
  }
}

/** A word with each run of one letter written once ("сууука" is "сука", "ссать" is "сать"). */
const squeezeLetters = (word: string): string => word.replace(/(\p{L}\p{M}*)\1+/gu, '$1')
/** A word's runs of one letter: the letter and how many times it is written in a row. */
const runsOf = (word: string): [string, number][] => [...word.matchAll(/(\p{L}\p{M}*)\1*/gu)].map((m) => [m[1], m[0].length / m[1].length])
/**
 * Whether a word stretched is a listed form (or begins with a listed start, `start`): the same letters in the same
 * order, each run of the word at least as long as the listed one's ("ниииггггаааа" holds the listed double г).
 */
function stretchedFrom(word: readonly [string, number][], listed: string, start: boolean): boolean {
  const runs = runsOf(listed)
  if (start ? runs.length > word.length : runs.length !== word.length) return false
  return runs.every(([letter, n], k) => word[k][0] === letter && word[k][1] >= n)
}

function compileRuns(lexicon: ScriptLexicon, allowed: readonly string[]): RunBook {
  const runs = new Map<string, [string, Phrase][]>()
  const masked = new Map<string, [string[], Phrase][]>()
  const put = (run: string, p: Phrase): void => {
    const first = run[0]
    if (first === undefined) return
    const list = runs.get(first)
    if (list) list.push([run, p])
    else runs.set(first, [[run, p]])
  }
  const add = (category: ConductCategory | null, term: string): void => {
    const p: Phrase = { category, term, words: [] }
    for (const written of expand(term)) {
      const run = nativeForm(written).replace(/\s+/gu, ' ')
      put(run, p)
      const chars = [...run]
      // A mask stands for a letter inside a listed run; the run's first letter always shows.
      if (category !== null && chars.length >= 3 && !run.includes(' ')) {
        const key = `0:${chars[0]}`
        const list = masked.get(key)
        if (list) list.push([chars, p])
        else masked.set(key, [[chars, p]])
      }
      // An ordinary run is ordinary with the marks inside it taken out and unstretched too, as a line is read once more
      // those ways ("개-새끼-줄" as "개새끼줄", "อออ" as "อ").
      if (category === null) {
        const tight = [squeezeHan(run), squeezeWords(run, HANGUL), squeezeWords(run, THAI)]
        for (const other of new Set([...tight, ...[run, ...tight].map(unstretch)])) if (other !== run) put(other, p)
      }
    }
  }
  for (const category of CONDUCT_CATEGORIES) for (const term of lexicon.terms[category] ?? []) add(category, term)
  for (const shield of allowed) add(null, shield)
  for (const list of runs.values()) list.sort((a, b) => b[0].length - a[0].length)
  return { runs, masked }
}

let compiled: readonly Compiled[] | null = null
/** The lists, compiled once, on first use (the screen is often never asked about another script). */
function books(): readonly Compiled[] {
  compiled ??= CONDUCT_SCRIPT_LEXICONS.map((lexicon) => {
    const allowed = CONDUCT_SCRIPT_ALLOWED[lexicon.family]
    return {
      family: lexicon.family,
      spaced: lexicon.spaced ? compileSpaced(lexicon, allowed) : null,
      unspaced: lexicon.spaced ? null : compileRuns(lexicon, allowed),
    }
  })
  return compiled
}

// ---------------------------------------------------------------------------------------------------
// Reading a line

/** A refusal: its category and the words of the line that decided it (in the reader's form). */
export interface NativeHit {
  readonly category: ConductCategory
  readonly term: string
}

/** Where a sentence ends, in any of the scripts read here (after NFKC: ".", "!", "?", ";", the Arabic and Urdu question mark and full stop, the danda, the ideographic full stop). */
const SENTENCE = /[.!?;\n\u{061F}\u{061B}\u{06D4}\u{0964}\u{0965}\u{3002}]/u
/**
 * A word: letters, the marks on them, digits and the signs a disguise writes for letters; an apostrophe inside is part
 * of it, as Ukrainian and Belarusian write one ("м'ясо", "заб'ю") and Hebrew a geresh ("צ'אנס", which holds no "אנס").
 */
const WORD = /[\p{L}\p{M}\p{N}@]+(?:'[\p{L}\p{M}\p{N}@]+)*/gu
/** A run of the same letter three times or more: a word stretched ("сууука"). */
const STRETCH = /(\p{L})\1{2,}/gu
const STRETCHED = /(\p{L})\1{2,}/u
/** Letters standing alone with the same one to three marks between each, two or more: a word spelled out. */
const SPELLED = /(?<![\p{L}\p{M}\p{N}])\p{L}\p{M}*([^\p{L}\p{M}\p{N}]{1,3})\p{L}\p{M}*(?![\p{L}\p{M}\p{N}])(?:\1\p{L}\p{M}*(?![\p{L}\p{M}\p{N}]))*/gu
/** A word broken by hyphens or dashes, and those signs. */
const HYPHENED = /(?<![\p{L}\p{M}\p{N}@'])[\p{L}\p{M}\p{N}@']+(?=[-_\u{2010}-\u{2015}\u{2212}][\p{L}\p{M}\p{N}@'])(?:[-_\u{2010}-\u{2015}\u{2212}][\p{L}\p{M}\p{N}@']+)+/gu
const HYPHENS = /[-_\u{2010}-\u{2015}\u{2212}]/gu
/** A word that may hold masks ("с*ка", "п**дec", "х#й"), and a mask between two letters inside it. */
const MASKABLE = /[\p{L}\p{M}*#]+/gu
const MASK_INSIDE = /[\p{L}\p{M}][*#]+[\p{L}\p{M}]/u
/**
 * Marks that may part the characters of a word: anything but letters, digits and the signs that end a sentence or a
 * clause, and a digit alone among them ("操1你", "操 1 你"); for Korean and Thai, whose words white space does part, not
 * white space either.
 */
const PARTING = /(?:[^\p{L}\p{M}\p{N},.!?;:\u{3001}\u{3002}]|(?<![0-9])[0-9](?![0-9]))+/gu
const PARTING_WORDS = /[^\p{L}\p{M}\p{N}\s,.!?;:\u{3001}\u{3002}]+/gu
/** A Chinese or Japanese character (and the signs that lengthen or repeat one). */
const HAN_END = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\u{30FC}\u{3005}]$/u
const HAN_START = /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\u{30FC}\u{3005}]/u
/**
 * Chinese and Japanese as a disguise would have it read: the marks between two of their characters taken out ("傻 逼",
 * "傻*逼", "操-你"). Their words are not parted by spaces, so a mark there parts no words; a sign that ends a sentence
 * or a clause still does.
 */
function squeezeHan(run: string): string {
  return run.replace(PARTING, (marks: string, at: number) => (HAN_END.test(run.slice(Math.max(0, at - 2), at)) && HAN_START.test(run.slice(at + marks.length, at + marks.length + 2)) ? '' : marks))
}
/** Korean and Thai as a disguise would have it read: the marks but white space between two of their letters taken out ("개새-끼", "ค-วย"). */
function squeezeWords(run: string, letter: RegExp): string {
  return run.replace(PARTING_WORDS, (marks: string, at: number) => (letter.test(run.slice(Math.max(0, at - 1), at)) && letter.test(run.slice(at + marks.length, at + marks.length + 1)) ? '' : marks))
}
const HANGUL = /\p{Script=Hangul}/u
const THAI = /\p{Script=Thai}/u
/**
 * A run of a script read as runs, as a stretch would have it read: a character written three times or more once
 * ("คววววย"), and a Korean syllable that only echoes the vowel before it taken out ("씨이이발"). (The Japanese length mark
 * is not taken out: "マイナンバーカード" would read "ばか". The lists write "ばーか" as its own word.)
 */
function unstretch(run: string): string {
  return run.replace(/(\P{Z})\1{2,}/gu, '$1')
    .replace(/[\u{AC00}-\u{D7A3}]+/gu, (word) => {
      let out = ''
      let vowel = -1
      for (const ch of word) {
        const s = (ch.codePointAt(0) ?? 0) - 0xAC00
        const lead = Math.floor(s / 588)
        const v = Math.floor((s % 588) / 28)
        const last = s % 28
        // ㅇ with the vowel of the syllable before, which ends in no consonant: an echo.
        if (lead === 11 && last === 0 && v === vowel) continue
        out += ch
        vowel = last === 0 ? v : -1
      }
      return out
    })
}

/** The ways a word may be read with a list's clitics taken off: as written, without a prefix, without a suffix, without both. */
function variants(book: SpacedBook, word: string): string[] {
  const out = [word]
  for (const p of ['', ...book.prefixes]) {
    if (!word.startsWith(p) || word.length - p.length < 2) continue
    const base = word.slice(p.length)
    if (p !== '') out.push(base)
    for (const s of book.suffixes) if (base.endsWith(s) && base.length - s.length >= 2) out.push(base.slice(0, -s.length))
  }
  return out
}

/** The listed words (by id) a word of the line is: in a form, by its start, its end or its middle, clitics off. */
function wordIds(book: SpacedBook, word: string): Set<number> {
  const ids = new Set<number>()
  for (const v of variants(book, word)) {
    for (const id of book.forms.get(v) ?? []) ids.add(id)
    for (const n of book.stemLengths) {
      if (n > v.length) break
      for (const id of book.stems.get(v.slice(0, n)) ?? []) ids.add(id)
    }
    for (const n of book.endLengths) {
      if (n > v.length) break
      for (const id of book.ends.get(v.slice(v.length - n)) ?? []) ids.add(id)
    }
  }
  for (const [part, id] of book.inside) if (word.includes(part)) ids.add(id)
  return ids
}

/** The refusals among a sentence's words, read with one list: phrases in a row, less those wholly inside an ordinary phrase. */
function readWords(book: SpacedBook, words: readonly string[], out: NativeHit[], known = new Map<string, Set<number>>()): void {
  if (words.length === 0) return
  // A word stretched ("сууука") is read as itself and with each long run of a letter as one letter and as two; one
  // after an elided word of a letter or two ("τ'αρχίδια", "σ'αγαπώ") as itself and as what follows the apostrophe.
  // A word met before in the line (`known`) is not looked up again.
  const ids = words.map((w) => {
    const seen = known.get(w)
    if (seen) return seen
    const found = wordIds(book, w)
    known.set(w, found)
    const also: string[] = []
    if (STRETCHED.test(w)) {
      also.push(w.replace(STRETCH, '$1'), w.replace(STRETCH, '$1$1'))
      // And as a listed form or start with the same letters, each run at least as long ("ниииггггаааа", "ссссааать").
      const runs = runsOf(w)
      const key = squeezeLetters(w)
      for (const [form, id] of book.squeezedForms.get(key) ?? []) if (stretchedFrom(runs, form, false)) found.add(id)
      for (const n of book.squeezedStemLengths) {
        if (n > key.length) break
        for (const [stem, id] of book.squeezedStems.get(key.slice(0, n)) ?? []) if (stretchedFrom(runs, stem, true)) found.add(id)
      }
    }
    const elided = /^[\p{L}\p{M}]{1,2}'(.+)$/u.exec(w)
    if (elided) also.push(elided[1])
    for (const v of also) for (const id of wordIds(book, v)) found.add(id)
    return found
  })
  const found: [Phrase, number][] = []
  for (let i = 0; i < words.length; i++) {
    for (const id of ids[i]) {
      for (const p of book.byFirst.get(id) ?? []) {
        if (p.words.every((w, k) => ids[i + k]?.has(w))) found.push([p, i])
      }
    }
  }
  if (found.length === 0) return
  const shielded = new Set<number>()
  for (const [p, i] of found) if (p.category === null) for (let k = 0; k < p.words.length; k++) shielded.add(i + k)
  for (const [p, i] of found) {
    if (p.category === null) continue
    let covered = true
    for (let k = 0; covered && k < p.words.length; k++) covered = shielded.has(i + k)
    if (!covered) out.push({ category: p.category, term: words.slice(i, i + p.words.length).join(' ') })
  }
}

/** The refusals in a run of characters, read with one list: listed runs, less those wholly inside an ordinary run there. */
function readRuns(book: RunBook, text: string, out: NativeHit[]): void {
  const hits: [number, number, Phrase][] = []
  for (let i = 0; i < text.length; i++) {
    for (const [run, p] of book.runs.get(text[i]) ?? []) if (text.startsWith(run, i)) hits.push([i, i + run.length, p])
  }
  if (hits.length === 0) return
  // In order of where they start (shields first at one place): the shield reaching furthest among those begun so far
  // is the one that covers a hit, if any does.
  hits.sort((x, y) => x[0] - y[0] || (x[2].category === null ? 0 : 1) - (y[2].category === null ? 0 : 1))
  let reach = -1
  for (const [a, b, p] of hits) {
    if (p.category === null) reach = Math.max(reach, b)
    else if (reach < b) out.push({ category: p.category, term: text.slice(a, b) })
  }
}

/**
 * The refusals in a run of characters with masks among them ("ค*ย", "他*的"), read with one list: each listed run of
 * three characters or more that a stretch of it shows with masks inside it for fewer than half its letters, its first
 * and last letters shown (so the asterisks of a bold word, "**重要**", read as no word). Each place a stretch may start
 * is looked up by the letter it starts with, so a long run of masks costs no more than its length.
 */
function readMasked(book: RunBook, token: string, out: NativeHit[]): void {
  const chars = [...token]
  const mask = (ch: string | undefined): boolean => ch === '*' || ch === '#'
  for (let start = 0; start < chars.length; start++) {
    if (mask(chars[start])) continue
    for (const [run, p] of book.masked.get(`0:${chars[start]}`) ?? []) {
      if (p.category === null || start + run.length > chars.length || mask(chars[start + run.length - 1])) continue
      let masks = 0
      let fits = true
      for (let k = 0; fits && k < run.length; k++) {
        const ch = chars[start + k]
        if (mask(ch)) masks++
        else fits = ch === run[k]
      }
      if (fits && masks > 0 && masks * 2 < run.length) out.push({ category: p.category, term: run.join('') })
    }
  }
}

/** A word of a line as the lists may read it: Latin look-alikes and digits read as the letters of the word's script. */
function asScript(word: string): string {
  if (!/[\p{Script=Latin}0-9@]/u.test(word)) return word
  const map = /\p{Script=Cyrillic}/u.test(word) ? AS_CYRILLIC : /\p{Script=Greek}/u.test(word) ? AS_GREEK : null
  if (!map) return word
  // A Latin letter with a mark on it ("хýй", "ëбаный") is read as the letter under the mark.
  const plain = word.normalize('NFD').replace(/(\p{Script=Latin})\p{M}+/gu, '$1').normalize('NFC')
  return plain.replace(/[a-z0-9@]/gu, (ch) => map.get(ch) ?? ch)
}

/** A masked word against every listed form of its length, and every listed start it may begin with: a mask is any letter. */
function unmask(book: SpacedBook, masked: string, out: NativeHit[]): void {
  const chars = [...masked]
  const mask = (ch: string | undefined): boolean => ch === '*' || ch === '#'
  const letters = chars.filter((ch) => !mask(ch)).length
  if (letters < 2 || letters * 2 < chars.length) return
  const fits = (form: readonly string[]): boolean => {
    for (let k = 0; k < form.length; k++) if (!mask(chars[k]) && chars[k] !== form[k]) return false
    return true
  }
  // A masked word begins with a letter (the masks at its ends are taken off), so only the forms and starts with that
  // letter first; a start must reach the first mask.
  for (const [form, p] of book.byLength.get(`${masked.length}:${chars[0]}`) ?? []) if (p.category !== null && fits([...form])) out.push({ category: p.category, term: form })
  const firstMask = chars.findIndex(mask)
  for (const [stem, ids, stemLetters] of book.stemsByFirst.get(chars[0]) ?? []) {
    if (stemLetters.length > chars.length || stemLetters.length <= firstMask || !fits(stemLetters)) continue
    for (const id of ids) for (const p of book.byFirst.get(id) ?? []) if (p.category !== null && p.words.length === 1) out.push({ category: p.category, term: stem })
  }
}

/**
 * The refusals in a line, read in the scripts read here: every list of every script the line holds, its sentences word
 * by word or run by run, and the line as its disguises would have it read. Empty when the line holds none of them.
 */
export function nativeHits(text: string): NativeHit[] {
  const out: NativeHit[] = []
  if (!NATIVE.test(text)) return out
  const form = nativeForm(text)
  const families = new Set<ScriptFamily>()
  for (const ch of form.match(new RegExp(NATIVE.source, 'gu')) ?? []) {
    const f = scriptOf(ch)
    if (f) families.add(f)
  }
  const lists = books().filter((b) => families.has(b.family))
  // The words of the line each list has looked up, so a word said again costs nothing more.
  const known = new Map<SpacedBook, Map<string, Set<number>>>()
  const knownOf = (book: SpacedBook): Map<string, Set<number>> => {
    let words = known.get(book)
    if (!words) known.set(book, (words = new Map()))
    return words
  }
  // Sentence by sentence: words in a row for the spaced scripts, runs of characters (white space one space) for the
  // rest, as written, with the marks between their characters taken out, and as a stretch would have it read.
  for (const sentence of form.split(SENTENCE)) {
    if (!NATIVE.test(sentence)) continue
    const words = (sentence.match(WORD) ?? []).map(asScript)
    // A word of a spaced script broken by hyphens or dashes ("су-ка", "ρε μαλά-κα"), read joined too, in its sentence.
    const joined = sentence.replace(HYPHENED, (m) => (NATIVE.test(m) && !UNSPACED.test(m) ? m.replace(HYPHENS, '') : m))
    const joinedWords = joined === sentence ? null : (joined.match(WORD) ?? []).map(asScript)
    const run = sentence.replace(/\s+/gu, ' ')
    const readings = new Map<ScriptFamily, string[]>()
    const readingsOf = (family: ScriptFamily): string[] => {
      let found = readings.get(family)
      if (found) return found
      const tight = family === 'Hani' ? squeezeHan(run) : family === 'Hang' ? squeezeWords(run, HANGUL) : family === 'Thai' ? squeezeWords(run, THAI) : run
      const loose = unstretch(tight)
      found = [...new Set([run, tight, loose])]
      readings.set(family, found)
      return found
    }
    for (const b of lists) {
      if (b.spaced) {
        readWords(b.spaced, words, out, knownOf(b.spaced))
        if (joinedWords) readWords(b.spaced, joinedWords, out, knownOf(b.spaced))
      } else if (b.unspaced) for (const reading of readingsOf(b.family)) readRuns(b.unspaced, reading, out)
    }
  }
  // The line as a disguise would have it read, each such word alone: spelled out or masked (a stretched or hyphenated
  // word is read in its sentence, with the rest of it). A word of a script read as runs is spelled out in two
  // characters or more ("시 발", "ค ว ย"), one of a spaced script in three or more.
  const spaced = form.replace(/\s+/gu, ' ')
  const disguised: string[] = []
  const spelledRuns: string[] = []
  for (const m of spaced.matchAll(SPELLED)) {
    const letters = m[0].replace(/[^\p{L}\p{M}]/gu, '')
    if (!NATIVE.test(letters)) continue
    if (UNSPACED.test(letters)) spelledRuns.push(letters)
    else if ([...letters.matchAll(/\p{L}/gu)].length >= 3) disguised.push(asScript(letters))
  }
  const maskedRuns = new Set<string>()
  for (const [m] of form.matchAll(MASKABLE)) if (MASK_INSIDE.test(m) && UNSPACED.test(m)) maskedRuns.add(m)
  for (const b of lists) {
    if (!b.unspaced) continue
    for (const letters of new Set(spelledRuns)) readRuns(b.unspaced, letters, out)
    for (const m of maskedRuns) readMasked(b.unspaced, m, out)
  }
  const maskedWords = new Set<string>()
  for (const [m] of form.matchAll(MASKABLE)) if (MASK_INSIDE.test(m) && NATIVE.test(m) && !UNSPACED.test(m)) maskedWords.add(asScript(m.replace(/^[*#]+|[*#]+$/gu, '')))
  for (const b of lists) {
    if (!b.spaced) continue
    for (const word of new Set(disguised)) readWords(b.spaced, [word], out, knownOf(b.spaced))
    for (const word of maskedWords) unmask(b.spaced, word, out)
  }
  return out
}

/** The first refusal by the order of the categories, or null. */
export function nativeVerdict(text: string): NativeHit | null {
  let best: NativeHit | null = null
  for (const h of nativeHits(text)) {
    if (best === null || CONDUCT_CATEGORIES.indexOf(h.category) < CONDUCT_CATEGORIES.indexOf(best.category)) best = h
  }
  return best
}

// ---------------------------------------------------------------------------------------------------
// What conduct.ts reads of such a line

let ordinary: ReadonlySet<string> | null = null
/**
 * Whether a word is one of the ordinary words its script's lists name alone: among them, the words of these languages
 * that are drawn in look-alikes of a refused Latin word ("ракі", rivers, reads "paki"; "канва", canvas, "kahba").
 */
function ordinaryWord(word: string): boolean {
  ordinary ??= new Set(Object.values(CONDUCT_SCRIPT_ALLOWED).flat().filter((w) => !/[\s{*]/u.test(w)).map(nativeForm))
  return ordinary.has(nativeForm(word))
}

/**
 * A line as conduct.ts reads it in Latin letters, with each word read here set aside: a word of a script read as runs
 * (and each such run inside a word: "我说fuck" keeps "fuck"), and a word wholly in one spaced script read here, become
 * `stand` (a word no list names), so their letters are neither folded into Latin look-alikes nor glued to the words
 * beside them. Left as they are, for conduct.ts to read or to refuse as unreadable:
 * - a word that is Latin letters with look-alikes of other alphabets among them ("kіll"): a Latin word in disguise;
 * - a word with Latin letters the reader of its script does not read as its own letters ("fuckж", "xuй", "niλger"):
 *   a Latin word with a foreign letter, or a word of no language;
 * - a run of Chinese, Japanese, Korean or Thai with a Latin letter right on both sides ("fu我ck"): inside a Latin word;
 * - words of the scripts or letters not read here, and words that mix two scripts.
 * A word drawn wholly in look-alikes of Latin letters ("соск", "с0ск", "ѕһїт") that is no ordinary word of its
 * language is put back as the Latin word it looks like, so conduct.ts reads it with the words around it ("f u с k",
 * "һеіӏ hitler"); where that reading still holds a letter of another alphabet, it stands as `stand` and `alike` holds
 * the reading, which conduct.ts looks up as one word. Letters that draw nothing (the Hangul fillers) are taken out
 * first, as conduct.ts takes them out of a Latin word.
 */
export function setAside(text: string, stand: string, isLookAlike: (ch: string) => boolean, latinOf: (word: string) => string): { readonly text: string, readonly alike: readonly string[] } {
  text = text.replace(/(?=\p{Default_Ignorable_Code_Point})\p{L}/gu, '')
  if (!NATIVE.test(text)) return { text, alike: [] }
  const alike: string[] = []
  const runsApart = text.replace(UNSPACED_RUN, (run: string, at: number) => (LATIN_LETTER.test(text[at - 1] ?? '') && LATIN_LETTER.test(text[at + run.length] ?? '') ? run : ` ${stand} `))
  const out = runsApart.replace(/[\p{L}\p{M}\p{N}]+/gu, (word) => {
    if (!NATIVE.test(word) || UNSPACED.test(word)) return word
    // Its letters as written (modifier letters, an apostrophe drawn as a letter, are signs, not letters), and each as
    // the letter under its marks: an accent does not make a look-alike ("ѕһїт") or a Latin letter ("хýй") another.
    const letters = [...word.normalize('NFKC')].filter((ch) => /\p{L}/u.test(ch) && !/\p{Lm}/u.test(ch))
    const under = (ch: string): string => [...ch.normalize('NFD')][0] ?? ch
    const native = letters.filter((ch) => scriptOf(ch) !== null)
    const latin = letters.filter((ch) => LATIN_LETTER.test(ch))
    const families = new Set(native.map(scriptOf))
    if (families.size !== 1 || native.length + latin.length < letters.length) return word
    const family = [...families][0]
    const lookAlikes = native.every((ch) => isLookAlike(under(ch)))
    if (latin.length > 0) {
      if (lookAlikes) return word
      const map = family === 'Cyrl' ? AS_CYRILLIC : family === 'Grek' ? AS_GREEK : null
      if (!latin.every((ch) => map?.has(under(ch).toLowerCase()))) return word
      return ` ${stand} `
    }
    if (lookAlikes && !ordinaryWord(word)) {
      const reading = latinOf(word)
      if (/^[\x21-\x7e]+$/u.test(reading)) return reading
      alike.push(reading)
    }
    return ` ${stand} `
  })
  return { text: out, alike }
}
