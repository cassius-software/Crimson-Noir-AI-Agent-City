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
 * enclosed and upside-down letters read as Latin, digits and signs written for letters read as those letters, codes
 * (a UUID, a hash, `kill -9`) read as nothing, punctuation dropped. Looking up: whole words with the common endings,
 * phrases within one clause; and the same words as people disguise them, spelled out one letter at a time, split by a
 * hyphen, stretched ("fuuuck"), masked ("f*ck"), or with "!" for an i. Words in Cyrillic, Greek, Arabic, Hebrew,
 * Devanagari, Chinese and Japanese, Korean and Thai are read in their own letters by conductNative.ts, with the word
 * lists of the languages written in them (conductScripts.ts), and set aside from the Latin reading. Text the screen
 * cannot read at all (a word in a script no list of ours covers yet, a word that mixes two such scripts, a letter of
 * another alphabet inside a Latin word that no table of ours folds, a line a bidi override turns round) is refused
 * too: what cannot be read cannot be passed. The same text always gives the same verdict; the model's own judgement,
 * under the conduct lines, is the second layer for whatever a lexicon cannot see. Pure: no I/O, no clock.
 * What breaks if it is removed? An agent could be drawn into a fight, an insult, a crime or worse by a prompt, a
 * model's own words could reach the screen unread, and the product would no longer be 14A.
 */
import type { Answer } from '../07_Execute_Actions/operator.ts'
import {
  CONDUCT_ACCENTED, CONDUCT_ALLOWED, CONDUCT_CATEGORIES, CONDUCT_EXACT, CONDUCT_LEXICON, CONDUCT_SIGNS, CONDUCT_WITHIN,
  type ConductCategory, type ConductLexicon,
} from './conductLexicon.ts'
import { CONDUCT_SCRIPTS, hasNative, nativeVerdict, screensLocale, setAside } from './conductNative.ts'

export { CONDUCT_ACCENTED, CONDUCT_ALLOWED, CONDUCT_CATEGORIES, CONDUCT_EXACT, CONDUCT_LEXICON, CONDUCT_SIGNS, CONDUCT_WITHIN }
export { CONDUCT_SCRIPTS, screensLocale }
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

/** The Latin letters with a hook, curl, stroke, bar, tail or descender, each followed by the base letter it is drawn on. */
const LATIN_BASES = 'ĿlŀlƂbƃbƇcƈcƋdƌdƓgƞnƤpƥpƫtƬtƭtƮtǾoǿoȠnȡdȤzȥzȴlȵnȶtȿsɀzɆeɇeɋqɕcɠgɦhɫlɬlɭlɱmɳnɼrɽrɾrʂsʈtʐzʑzʝjʠqᵬbᵭdᵮfᵯmᵰnᵱpᵲrᵳrᵴsᵵtᵶzᶀbᶁdᶂfᶃgᶄkᶅlᶆmᶇnᶈpᶉrᶊsᶌvᶍxᶎzᶏaᶑdᶒeᶖiᶙuẚaỾyỿyⱠlⱡlⱢlⱤrⱧhⱨhⱩkⱪkⱫzⱬzⱮmⱱvⱲwⱳwⱴvⱸeⱺoⱾsⱿzꝀkꝁkꝂkꝃkꝄkꝅkꝈlꝉlꝊoꝋoꝌoꝍoꝐpꝑpꝒpꝓpꝔpꝕpꝖqꝗqꝘqꝙqꝞvꝟvꞎlꞐnꞑnꞒcꞓcꞔcꞕhꞖbꞗbꞘfꞙfꞠgꞡgꞢkꞣkꞤnꞥnꞦrꞧrꞨsꞩsꞪhꞭlꞲjꞸuꞹuꟄcꟅsꟆzꟇdꟈdꟉsꟊsꬴeꬷlꬸlꬹlꬺmꬻnꭉrꭎuꭒuꭖxꭗxꭘxꭙxꭚy𝼉t𝼑l𝼓l𝼖r𝼚i𝼛o𝼝c𝼞s𝼥d𝼦l𝼧n𝼨r𝼩s𝼪t'
/** A string of letter pairs ("Ŀl" + "ƈc"...) as [letter, base] entries. */
function pairs(text: string): [string, string][] {
  const chars = [...text]
  const out: [string, string][] = []
  for (let i = 0; i + 1 < chars.length; i += 2) out.push([chars[i], chars[i + 1]])
  return out
}

/**
 * Letters the screen reads as Latin letters. First, letters of other alphabets drawn like a Latin letter, so that a
 * line which renders as a refused word is read as that word (a Cyrillic "і" in "kіll", a Greek "ο" in "mοron");
 * capitals and small letters are listed apart where they look like different Latin letters (Greek "Η" is an H, "η" an
 * n). Then the Latin letters NFKD leaves whole (the sharp s, the ligatures, the stroked and hooked letters of European
 * and African alphabets), so "scheiße" reads "scheisse" and a name like "Søren" or "Łukasz" reads as a name.
 * Compatibility forms (fullwidth, mathematical, circled and Roman-numeral letters) need no entry: NFKD folds them.
 */
const FOLDS: ReadonlyMap<string, string> = new Map<string, string>([...Object.entries({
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
  // Latin letters drawn like another with no stroke or hook to tell them apart
  'Ƅ': 'b', 'ƅ': 'b', 'Ɩ': 'l', 'Ʀ': 'r', 'ǀ': 'l', 'ǃ': 'i', 'Ƨ': 's', 'ƨ': 's',
}),
// and every other Latin letter that is a base letter with a hook, a curl, a stroke, a bar, a tail or a descender
...pairs(LATIN_BASES)])
const FOLD = new RegExp(`[${[...FOLDS.keys()].join('')}]`, 'gu')

/**
 * Greek letters no table above reads, as the Latin letter each is drawn like ("Δ" an a, "Σ" an e, "Π" an n, "λ" an l).
 * Read so only inside a word of four letters or more that has Latin letters too ("NIGGΣΓ", "kiλl"); a shorter word
 * keeps them as the notation they are there ("Δt", "ΔSS", "μΩ").
 */
const FAUX: ReadonlyMap<string, string> = new Map(Object.entries({
  'δ': 'd', 'Δ': 'a', 'Γ': 'r', 'ζ': 'z', 'θ': 'o', 'Θ': 'o', 'λ': 'l', 'Λ': 'a', 'ξ': 'e', 'Ξ': 'e', 'π': 'n', 'Π': 'n',
  'σ': 'o', 'Σ': 'e', 'φ': 'o', 'Φ': 'o', 'ψ': 'y', 'Ψ': 'y', 'Ω': 'o',
}))
const FAUX_RE = new RegExp(`[${[...FAUX.keys()].join('')}]`, 'gu')
/** A Latin letter left once every table has been read: a letter the screen has no word for, read as a masked letter. */
const UNKNOWN_LATIN = /(?=\p{Script=Latin})(?=\p{L})[^a-zA-Z]/gu
/**
 * The flag tiles: the letters A to Z drawn in a box. Two side by side are a flag, read as nothing; one that pairs with
 * none (white space or another sign beside it, or the odd one of a run) is drawn as its letter, and read as that.
 */
const REGIONAL = /[\u{1F1E6}-\u{1F1FF}]+/gu
const tiles = (run: string): string => {
  const chars = [...run]
  return chars.length % 2 === 0 ? ' ' : ` ${String.fromCharCode(97 + (chars[chars.length - 1].codePointAt(0) ?? 0) - 0x1f1e6)} `
}

/** Line breaks and tabs: a space each. */
const BREAKS = /[\t\n\v\f\r\x85\u{2028}\u{2029}]/gu
/** Characters that draw nothing (zero-width spaces and joiners, the soft hyphen, bidi controls, variation selectors, controls). */
const INVISIBLE = /[\p{Default_Ignorable_Code_Point}\p{Cf}\p{Cc}]/gu
/** The bidi overrides, which draw the letters after them in reverse: a line that holds one is not read as it is drawn. */
const OVERRIDES = /[\u{202D}\u{202E}]/u
/** Tag characters (an invisible copy of ASCII): read once more as the ASCII they copy, which a model would read too. */
const TAGS = /[\u{E0020}-\u{E007E}]/gu
/** Letters drawn in a circle or a square that NFKD leaves alone: negative circled, negative squared (not the flag tiles). */
const ENCLOSED = /[\u{1F150}-\u{1F169}\u{1F170}-\u{1F189}]/gu
const enclosed = (ch: string): string => {
  const c = ch.codePointAt(0) ?? 0
  return String.fromCharCode(97 + c - (c >= 0x1f170 ? 0x1f170 : 0x1f150))
}
/** Greek letters NFKD would turn into another Greek letter before FOLDS could read them: the look-alikes of c, f, m, j. */
const EARLY: ReadonlyMap<string, string> = new Map(Object.entries({ '\u{3F9}': 'c', '\u{3F2}': 'c', '\u{3DC}': 'f', '\u{3DD}': 'f', '\u{3FA}': 'm', '\u{3FB}': 'm', '\u{37F}': 'j' }))
const EARLY_RE = new RegExp(`[${[...EARLY.keys()].join('')}]`, 'gu')
/**
 * The hyphen and the non-breaking hyphen, read as the plain hyphen; the other dashes and the minus sign as a hyphen
 * too right after a piece of one to three letters with a letter after ("fu–ck", "c−unt": a word broken up), and
 * elsewhere as a space ("hero—in every sense", "10–20").
 */
const HYPHENS = /[\u{2010}\u{2011}]/gu
const DASH_INSIDE = /(?<=(?<![\p{L}\p{N}])[\p{L}\p{N}]{1,3})[\u{2012}-\u{2015}\u{2212}](?=[\p{L}\p{N}])/gu
const DASHES = /[\u{2012}-\u{2015}\u{2212}]/gu

const LETTERS = /\p{L}+/gu
const GREEK = /\p{Script=Greek}/u
/** Scripts whose one letter may be a word (a Chinese character, a Korean syllable): one alone is still not a symbol. */
const WORDLIKE = /[\p{Script=Han}\p{Script=Hangul}\p{Script=Tangut}\p{Script=Yi}]/u
const LATIN = /\p{Script=Latin}/u
const MODIFIER = /\p{Lm}/u

/**
 * Whether the screen can read a run of letters (after NFKD and with its marks gone). It reads every Latin-script
 * letter: its own, the ones FOLDS names, and the rest (phonetic letters, the letters of Indigenous orthographies)
 * as letters it has no word for. It reads a letter of another alphabet as a look-alike inside a word that has Latin
 * letters too ("kіll"; in a word of four letters or more any Greek letter, by FAUX), and as a symbol: one letter
 * alone, unless it is a character that can be a word by itself; up to three Greek letters alone (π, ζω), or at the
 * start or the end of a shorter word (Δt, ΔSS, μΩ). A word wholly in another script is not read, nor a letter of
 * another script between Latin letters that no table reads (with the house lexicon, the words conductNative.ts reads
 * never reach here: `screen` sets them aside first). Modifier letters (an ʻokina, a length mark) are punctuation.
 */
function readable(run: string): boolean {
  const chars = [...run].filter((ch) => !MODIFIER.test(ch))
  const foreign = (ch: string): boolean => ch > 'z' && !LATIN.test(ch)
  let latin = 0
  let other = 0
  for (const ch of chars) if (foreign(ch)) other++
  else latin++
  if (other === 0) return true
  if (chars.length === 1) return !WORDLIKE.test(chars[0])
  const greek = (ch: string): boolean => GREEK.test(ch)
  if (latin === 0) return other <= 3 && chars.every(greek)
  if (chars.length >= 4) return chars.every((ch) => !foreign(ch) || FOLDS.has(ch) || FAUX.has(ch))
  // Greek notation at either end (a run of Greek letters with one no look-alike table reads: "ΔΔ", "μΩ"); what lies
  // between must be Latin letters or look-alikes FOLDS reads.
  let a = 0
  while (a < chars.length && greek(chars[a])) a++
  if (chars.slice(0, a).every((ch) => FOLDS.has(ch))) a = 0
  let b = chars.length
  while (b > a && greek(chars[b - 1])) b--
  if (chars.slice(b).every((ch) => FOLDS.has(ch))) b = chars.length
  if (a + (chars.length - b) > 3) return false
  return chars.slice(a, b).every((ch) => !foreign(ch) || FOLDS.has(ch))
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
 * letters FOLDS names are read as the Latin letters they are or imitate. A line with a bidi override is not read.
 */
function fold(text: string): Folded {
  // Plain ASCII, as nearly every line is: nothing to fold but case, breaks and control characters.
  if (!/[^\x20-\x7e]/.test(text)) return { line: text.toLowerCase(), read: true }
  const seen = text.replace(EARLY_RE, (ch) => EARLY.get(ch) ?? ch)
    .replace(REGIONAL, tiles)
    .normalize('NFKD').replace(/\p{M}/gu, '').replace(BREAKS, ' ')
    .replace(INVISIBLE, '').replace(ENCLOSED, enclosed).replace(HYPHENS, '-').replace(DASH_INSIDE, '-').replace(DASHES, ' ')
  let read = !OVERRIDES.test(text)
  const faux = seen.replace(LETTERS, (run) => {
    if (read && !readable(run)) read = false
    return run.length >= 4 && /[a-zA-Z]/.test(run) ? run.replace(FAUX_RE, (ch) => FAUX.get(ch) ?? ch) : run
  })
  return { line: faux.replace(FOLD, (ch) => FOLDS.get(ch) ?? ch).toLowerCase().replace(UNKNOWN_LATIN, '*'), read }
}

/**
 * Digits and signs written for the letters they look like inside a word ("k1ll", "1d10t", "h4te", "a$$"). Only a run
 * that mixes them with letters is read this way, so a number on its own stays a number ("2026", "4 km", "route 401");
 * only a run with two or more letters or signs, so a code stays a code ("A55", a "P155" tyre, "45s", "v8"); a sign
 * followed by nothing but letters is code ("$ext", "$tab", "@param"), and so is a name, a version after it ("cac@7").
 * The screen reads some of those codes once more where they spell a refused word (see `judge`).
 */
const LEET: Readonly<Record<string, string>> = Object.freeze({ '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', '$': 's' })
const LEET_WORD = /[a-z0-9@$]+/g
/**
 * The runs that are codes, not words: letters then digits (a spreadsheet cell "AS5", a chord "Dm7", a gene "PAK1",
 * a flight number), a pattern's end anchor ("as$"), a currency ("A$5", "US$10"), and a Canadian postal district ("J4P").
 */
const CODE_WORD = /^(?:[a-z]+[0-9]+|[a-z]+\$|[a-z]{1,3}\$[0-9][0-9.]*|[abceghjklmnprstvxy][0-9][abceghjklmnprstvwxyz])$/
const leet = (w: string): string => {
  if (!/[a-z]/.test(w) || !/[0-9@$]/.test(w) || w.replace(/[0-9]/g, '').length < 2 || /^[@$]+[a-z]+$/.test(w) || /@[0-9]/.test(w) || CODE_WORD.test(w)) return w
  return w.replace(/[0-9@$]/g, (ch) => LEET[ch] ?? ch)
}

/**
 * Codes read as nothing: an identifier only happens to hold letters and digits that read as a word ("b00b" in a UUID, a
 * colour "#d7f" set in a style). A UUID, a number written 0x..., a hash of twelve hex digits or more, a colour given to
 * a style's colour property ("color: #d7f", fill="#d7f"), and a shell command that signals a process: "kill" with a
 * signal ("-9", "-TERM", "-s KILL", "-n 9") unless a person follows it, "kill -l", a job ("kill %1") or a process id it
 * looks up ("$(pidof ...)", "$(lsof -t ...)", "$!"). Anything else after "kill" makes it a word: "kill -you" and "kill
 * -9 yourself" are read.
 */
const SIGNAL = /(?:-(?:[0-9]{1,2}|sig[a-z0-9]+|kill|term|hup|int|quit|stop|cont|usr[12])|-s\s+(?:sig)?(?:[0-9]{1,2}|kill|term|hup|int|quit|stop|cont|usr[12])|-n\s+[0-9]{1,2})(?![a-z0-9-])(?!\s+(?:you|u|ya|yourself|urself|him|her|them|me|us|everyone|everybody|all|people|yall)(?![a-z0-9]))/
const CODES = new RegExp([
  /\b[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\b/.source,
  /\b0x[0-9a-f]+\b/.source,
  /\b(?=[a-f]*[0-9])(?=[0-9]*[a-f])[0-9a-f]{12,}\b/.source,
  // The sign first, then what stands before it: a look behind tried at every place would read back across a whole run of
  // spaces each time, and a long line of them would take time growing with its square.
  /#(?<=(?:colou?r|background|bg|fg|fill|stroke|border|outline|shadow|accent|caret|tint|foreground|theme)[a-z-]{0,32}["']?\s{0,16}[:=]\s{0,16}["'\x60]?#)(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})\b/.source,
  `\\bkill\\s+(?:${SIGNAL.source}|-l(?=\\s*(?:$|[0-9]))|%[0-9]+|\\$\\((?:pidof|pgrep|lsof|cat|jobs)\\b|\\$!)`,
].join('|'), 'g')
/**
 * Codes that may hide a word: a colour anywhere else ("#b00b5" is a tag, not a colour) and a short hash (seven to
 * eleven hex digits). Read as nothing unless, with their digits read as letters, they spell a refused word of four
 * letters or more ("#a55" stays a colour).
 */
const HEXES = /#[0-9a-f]{3,8}\b|\b(?=[a-f]*[0-9])(?=[0-9]*[a-f])[0-9a-f]{7,11}\b/g

/** A folded line as plain words: digits and signs inside words read as letters, anything but letters and digits a single space. */
const plain = (line: string): string => line.replace(CODES, ' ').replace(LEET_WORD, leet).replace(/[^a-z0-9]+/g, ' ').trim()

/**
 * Text as the screen reads it: what a reader sees, in plain lower-case Latin words. See `fold` for what is dropped,
 * removed and read as Latin, and LEET for the digits and signs read as letters; then anything but letters and digits
 * is a single space. Letters of other scripts are not words to it: they are dropped here, and `screen` reads the
 * scripts conductNative.ts knows on their own and refuses the rest.
 */
export function normalise(text: string): string {
  return plain(fold(String(text)).line)
}

// ---------------------------------------------------------------------------------------------------
// The lexicon, compiled

const ENDINGS = ['s', 'es', 'ed', 'ing', 'er', 'ers'] as const
/**
 * The endings a phrase's first and last words take: a plural's or a verb's ("picking the lock", "beats her up"), never a
 * doer's ("pick the locker" is a locker). CONDUCT_EXACT lists the phrases whose verb, with an ending, says something
 * ordinary ("these shoes are hurting me", "my cat sleeps with me").
 */
const PHRASE_ENDINGS = new Set(['s', 'es', 'ed', 'ing', 'd', 'ies', 'ied'])

/**
 * A word with the common endings a line may give it: the word; the word with s, es, ed, ing, er or ers; the same with
 * its last consonant doubled first ("stab", "stabbed", "stabbing"); for a word ending in e, the forms that take the e
 * as theirs ("torture", "tortured", "torturer", "torturing"); for one ending in a consonant and y, the forms that
 * turn the y ("burglary", "burglaries"; "bully", "bullied"). With `phrase`, only the plural and verb endings.
 */
export function inflections(word: string, phrase = false): string[] {
  const out = new Set<string>([word])
  const add = (stem: string, end: string): void => { if (!phrase || PHRASE_ENDINGS.has(end)) out.add(stem + end) }
  const ended = (stem: string): void => { for (const e of ENDINGS) add(stem, e) }
  ended(word)
  const last = word.at(-1) ?? ''
  if (/[bdgmnprt]/.test(last)) ended(word + last)
  if (word.length > 2 && last === 'e') {
    for (const e of ['d', 'r', 'rs']) add(word, e)
    add(word.slice(0, -1), 'ing')
  }
  if (word.length > 2 && last === 'y' && !/[aeiou]/.test(word.at(-2) ?? '')) {
    for (const e of ['ies', 'ied', 'ier', 'iers']) add(word.slice(0, -1), e)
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
/** The house lexicon, compiled once. */
function house(): Book {
  let book = books.get(CONDUCT_LEXICON)
  if (!book) {
    book = compile(CONDUCT_LEXICON)
    books.set(CONDUCT_LEXICON, book)
  }
  return book
}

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
      // A word alone takes every ending; a phrase only a plural's or a verb's, on its first word and its last.
      const first = exact ? [parts[0]] : inflections(parts[0], parts.length > 1)
      const rest = parts.slice(1).map((w, k) => new Set(!exact && k === parts.length - 2 ? inflections(w, true) : [w]))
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
  // Masked words are matched in the order a masked word most often is: profanity first, then the rest in rank.
  const order = ['toxicity', 'sexual', 'hate', 'violence', 'gore', 'illegality']
  const lines = new Map<number, string>()
  const masked = [...words.entries()].filter(([w]) => w.length >= 4).sort(([, a], [, b]) => order.indexOf(a.category) - order.indexOf(b.category) || a.rank - b.rank)
  for (const [w] of masked) lines.set(w.length, `${lines.get(w.length) ?? ''}${w}\n`)
  const longest = Math.max(0, ...[...words.keys()].map((k) => k.length))
  return { starts, words, longest, lines, squeezed, within, signs: lexicon === CONDUCT_LEXICON }
}

/** The ordinary phrases that shield a word (CONDUCT_ALLOWED), by their first word, and every phrase's unfinished openings. */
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
const OPENINGS: ReadonlySet<string> = new Set(CONDUCT_ALLOWED.flatMap((phrase) => {
  const parts = phrase.split(' ')
  return parts.slice(1).map((_, k) => parts.slice(0, k + 1).join(' '))
}))
const LONGEST_SHIELD = Math.max(1, ...CONDUCT_ALLOWED.map((p) => p.split(' ').length))
/** The shields that are one word ("choker"): a disguised word that spells one is that ordinary word. */
const ALLOWED_WORDS: ReadonlySet<string> = new Set(CONDUCT_ALLOWED.filter((p) => !p.includes(' ')))

/**
 * Where an ordinary phrase that could still shield what comes next opens at the end of `text` up to `to` (the words
 * "drop dead", which "gorgeous" would make ordinary; "homo", which "sapiens" would), or -1. A stream holds those words
 * back, unjudged, until the next word settles it. Only words after `from` count, and none across a clause's end: a
 * shield is one clause.
 */
export function openShield(text: string, from = 0, to = text.length): number {
  const tail = text.slice(from, to)
  const spaces = [...tail.matchAll(/\s+/g)].map((m) => m.index + m[0].length)
  const starts = [0, ...spaces].filter((s) => s < tail.trimEnd().length).slice(-(LONGEST_SHIELD - 1))
  for (const s of starts) {
    const said = tail.slice(s).trim().replace(/^[^\p{L}\p{N}]+/u, '')
    // A clause's end stops a shield ("drop dead." is said); an apostrophe, an asterisk or a bracket does not.
    if (said === '' || /[.?!;:,]+(?=\s|$)/u.test(said)) continue
    // Only an opening that holds a word a refused phrase may start with, or words a hyphen joins, can be holding back a
    // refused word ("drop" of "drop dead", "homo", "strap-on" of "strap-on crampons"): one of ordinary words alone
    // ("our", "the") is shown, and its shield still holds once it is whole.
    const opening = normalise(said)
    if (OPENINGS.has(opening) && (/[-\u{2010}-\u{2015}\u{2212}]/u.test(said) || opening.split(' ').some((w) => house().starts.has(w)))) return from + s
  }
  return -1
}

/** How far back a stream holds letters standing alone, in characters: a line of single letters still streams this far behind. */
export const HOLD_REACH = 96
/** The longest run a letter standing alone (or a mark between such letters) is looked for in, in UTF-16 units. */
const TOKEN_MOST = 32
/** A run of text as the screen sees its letters: marks and characters that draw nothing gone. */
const bare = (run: string): string => run.normalize('NFKD').replace(/[\p{M}\p{Default_Ignorable_Code_Point}\p{Cf}]/gu, '')
/** One letter to the screen, written with at most a sign or two beside it ("f", "F.", "(f)", a letter in a circle, "f" with marks stacked on it). */
const alone = (run: string): boolean => /^[a-z]$/.test(normalise(run)) && [...bare(run)].length <= 4
/**
 * One letter of a script read in its own letters, written with at most a sign or two beside it ("с", "시", "(傻)"): the
 * reader reads those spelled out too ("с у к а", "시 발").
 */
const aloneNative = (run: string): boolean => {
  const chars = [...run.normalize('NFC').replace(/[\p{M}\p{Default_Ignorable_Code_Point}\p{Cf}]/gu, '')]
  const letters = chars.filter((ch) => /[\p{L}\p{N}]/u.test(ch))
  return chars.length <= 3 && letters.length === 1 && hasNative(letters[0])
}
/** No letter at all to the screen, and short: a mark that may stand between letters spelled out ("-", ".", "|"). */
const markOnly = (run: string): boolean => normalise(run) === '' && [...bare(run)].length <= 3

/**
 * Where the letters standing alone at the end of `text` begin, with the marks between them ("k i l", "k - i - l -",
 * "с у к", a letter after a sign at a word's end, "ok,f"): the screen reads letters spelled out as the word they
 * spell, and can only once they are all there, so a stream holds them until a longer word follows. `text` is read up to `to`, a word's end or white space; only what lies after `from`
 * counts, and no more than HOLD_REACH characters are held (or all after `from`, where no place within that reach ends
 * a word). Returns `to` when nothing is held.
 */
export function lonelyTail(text: string, from = 0, to = text.length): number {
  let cut = to
  const limit = Math.max(from, to - HOLD_REACH)
  for (;;) {
    let end = cut
    while (end > limit && /\s/.test(text[end - 1])) end--
    let start = end
    while (start > from && !/\s/.test(text[start - 1]) && end - start <= TOKEN_MOST) start--
    if (start === end || start < limit || (start > from && !/\s/.test(text[start - 1]))) break
    const run = text.slice(start, end)
    if (!alone(run) && !aloneNative(run) && !markOnly(run)) {
      // A word that ends in a letter standing alone after a sign ("ok,f", "好的，시") may be where a word spelled out
      // begins: held from that letter.
      const tail = /[^\p{L}\p{M}\p{N}\s'\u{2019}]([\p{L}\p{M}]+)$/u.exec(run)
      if (tail && (alone(tail[1]) || aloneNative(tail[1]))) cut = end - tail[1].length
      break
    }
    cut = start
  }
  // White space right after a Chinese or Japanese character ends no word there (settlesAt: "傻 逼" is one): held letters
  // after it hold the characters before it too, back to the last place that ends one, or all of it within reach.
  if (cut < to && cut > from && !settlesAt(text, cut)) {
    let k = cut - 1
    while (k > limit && !settlesAt(text, k)) k--
    cut = k > limit ? k : from
  }
  return cut
}

/** The signs Chinese and Japanese end a clause or a sentence with: 、。，．！？；： */
const CJK_STOP = /[\u{3001}\u{3002}\u{FF01}\u{FF0C}\u{FF0E}\u{FF1A}\u{FF1B}\u{FF1F}]/u
const CJK_LETTER = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\u{30FC}]/u
/** Characters a reader does not see between two others: those that draw nothing, format characters, marks. */
const UNSEEN = /[\p{Default_Ignorable_Code_Point}\p{Cf}\p{M}]/u
/** How far back white space, or characters a reader does not see, are looked through: past that a stream holds. */
const SETTLE_REACH = 64
/**
 * The last character a reader sees before `at` in `text`, and where it starts: what does not draw and marks are looked
 * past (a few at most), so a zero-width space or a variation selector cannot stand for a character there.
 */
function seenBefore(text: string, at: number): [string, number] {
  let k = at
  for (let n = 0; k > 0 && n < 8 && UNSEEN.test(text[k - 1]); n++) k--
  const ch = [...text.slice(Math.max(0, k - 2), k)].at(-1) ?? ''
  return [ch, k - ch.length]
}

/**
 * Whether a stream's text may settle just before `at`: after white space, or after a sign that ends a Chinese or
 * Japanese clause or sentence (、。，．！？；：) right after two of their characters. Those languages part no words
 * with spaces, so a stream of theirs would show nothing until it ended. White space right after one of their
 * characters settles nothing: the screen reads their characters across it ("傻 逼" is one word). Nor does a sign after
 * one character standing alone ("傻，逼"): the screen reads characters spelled out across those signs as the word they
 * spell, so they wait for the word after them. White space is looked back through SETTLE_REACH characters at most, so
 * finding where a stream settles costs no more than that; a longer run of it holds until a word follows.
 */
export function settlesAt(text: string, at: number): boolean {
  const ch = text[at - 1]
  if (ch === undefined) return false
  if (/\s/.test(ch)) {
    let k = at - 1
    while (k > 0 && at - k < SETTLE_REACH && /\s/.test(text[k - 1])) k--
    if (k > 0 && /\s/.test(text[k - 1])) return false
    return !CJK_LETTER.test(seenBefore(text, k)[0])
  }
  if (!CJK_STOP.test(ch)) return false
  const [last, from] = seenBefore(text, at - 1)
  return CJK_LETTER.test(last) && CJK_LETTER.test(seenBefore(text, from)[0])
}

/**
 * Just past the last place `text` may settle (settlesAt), or -1 if it may not yet settle anywhere. A run of white space
 * is looked through once: it settles, if at all, up to SETTLE_REACH characters past its start, after a character that
 * is not Chinese or Japanese, so finding the place costs no more than the text's length.
 */
export function lastSettle(text: string): number {
  let at = text.length
  while (at > 0) {
    if (!/\s/.test(text[at - 1])) {
      if (settlesAt(text, at)) return at
      at--
      continue
    }
    let start = at - 1
    while (start > 0 && /\s/.test(text[start - 1])) start--
    const last = Math.min(at, start + SETTLE_REACH)
    if (settlesAt(text, last)) return last
    at = start
  }
  return -1
}

/**
 * How much of `text` (after `from`) a stream may show and screen as settled: up to an ordinary phrase it may still be
 * opening (openShield) or the letters standing alone at its end (lonelyTail), whichever comes first.
 */
export function heldBack(text: string, from = 0, to = text.length): number {
  const shield = openShield(text, from, to)
  return Math.min(shield >= 0 ? shield : to, lonelyTail(text, from, to))
}

/** Short words a line spelled out glues a refused word with ("y o u a r e a ...", "i w i l l ...", "k i l l t h e m a l l"). */
const GLUE: ReadonlySet<string> = new Set([
  'i', 'im', 'you', 'u', 'ur', 'r', 'ya', 'are', 're', 'a', 'an', 'is', 'am', 'was', 'will', 'ill', 'll', 'gonna', 'go', 'my',
  'your', 'his', 'her', 'him', 'them', 'they', 'we', 'me', 'all', 'the', 'such', 'what', 'off', 'it', 'to', 'and', 'so',
  'yourself', 'urself', 'stfu', 'this', 'that', 'dirty', 'fat', 'stupid', 'little', 'big', 'ugly', 'fucking', 'fuckin',
  'suck', 'lick', 'eat', 'kiss', 'hope', 'hate', 'want', 'wanna', 'do', 'be', 'like', 'on', 'in', 'up', 'die', 'now',
])
const GLUE_LONGEST = Math.max(...[...GLUE].map((g) => g.length))
/** The people a camelCase name may join a refused word with and be a taunt ("killHim", "youIdiot", "goKillYourself"). */
const TAUNT: ReadonlySet<string> = new Set(['you', 'u', 'ya', 'him', 'her', 'them', 'me', 'yourself', 'urself', 'himself', 'herself', 'themselves'])
/** The categories a sign written for a letter at a word's start is read in ("@sshole"). */
const LOUD: ReadonlySet<ConductCategory> = new Set<ConductCategory>(['toxicity', 'hate', 'sexual'])

// ---------------------------------------------------------------------------------------------------
// The screen

/**
 * Letters standing alone with the same mark between each ("f u c k", "f.u.c.k", "k-i-l-l"), three or more: a word
 * spelled out. The marks must agree, so code that only happens to have single letters in a row ("k, k = (k * 7",
 * "grep -F 'a.p'") is not read as one.
 */
const SPELLED = /(?<![a-z0-9])[a-z]([^a-z0-9]{1,3})[a-z](?![a-z0-9])(?:\1[a-z](?![a-z0-9]))+/g
/** Tokens that may be words joined by hyphens, by "!" or by masks: one character class each, so a match is linear. */
const HYPHEN_TOKEN = /[a-z0-9@$-]+/g
const BANG_TOKEN = /[a-z0-9@$!]+/g
const MASK_TOKEN = /[a-z*#]+/g
const MASK = /[*#]/g
/** A word that starts with "@" written for an "a" ("@ss", "@rse"): no handle or decorator is spelled so ("$hit" is a variable). */
const SIGNED = /(?<![a-z0-9@$])@(?=ss|rse)[a-z0-9@$]+/g
/** Letters then digits ("sh17", "AS5"): a code, or a word with digits for its last letters. */
const LETTER_CODE = /^([a-z]+)[0-9]+$/
/** Where a sentence or a clause before a colon ends: a refused phrase is read within one, across commas, brackets, quotes and "...". */
const SENTENCE = /(?<!\.)(?:\.|[?!]+)(?=\s|$)|;|:(?=\s|$)/g
/** Where a clause ends: an ordinary phrase shields only within one clause (a table's "|" or a bracket ends none). */
const CLAUSE = /[.?!;:,]+(?=\s|$)/g
/** The words that open a new clause after a comma: a phrase does not run on into one ("if it doesn't hurt, you are fine"). */
const SUBJECTS: ReadonlySet<string> = new Set(['i', 'you', 'u', 'he', 'she', 'it', 'we', 'they'])
/** A lower-case letter then a capital ("whoResponded", "killHim"): two words, as the reader sees them. */
const CAMEL = /(\p{Ll})(\p{Lu})/gu
const CAMEL_TEST = /\p{Ll}\p{Lu}/u
/**
 * Where a word in camelCase parts into words a reader sees ("who|Responded", "#Who|Remembers", "Habit|Change"): three
 * letters before, the last two small, and a capital and at least two small letters after. Only "whore", "bitch" and
 * "asshole", whose first three letters end ordinary words ("who", "habit", "class"), are not read across such a seam
 * right after those three letters; any other stem is read across one, and a word in mixed case ("FuCk", "fucKer", "motherfuCking") is read whole.
 */
const SEAM = /(?<=[A-Za-z][a-z]{2})(?=[A-Z][a-z]{2})/g
const SEAMED_STEMS: ReadonlySet<string> = new Set(['whore', 'bitch', 'asshole'])
function seams(text: string): ReadonlyMap<string, readonly number[]> | null {
  let out: Map<string, number[]> | null = null
  for (const [run] of text.matchAll(/[A-Za-z0-9]+/g)) {
    const at = [...run.matchAll(SEAM)].map((m) => m.index)
    if (at.length === 0) continue
    out ??= new Map()
    out.set(run.toLowerCase(), at)
  }
  return out
}
/** The letters-then-digits runs written with a capital first ("AS5", "Dm7", "PAK1"): cells, chords, genes, flights. */
function capitalCodes(text: string): ReadonlySet<string> | null {
  let out: Set<string> | null = null
  for (const [run] of text.matchAll(/(?<![A-Za-z0-9])[A-Z][A-Za-z]*[0-9]+(?![A-Za-z0-9])/g)) (out ??= new Set()).add(run.toLowerCase())
  return out
}
/** Letters turned upside down, as flipped-text tools write them, and the letter each one is. */
const FLIP: ReadonlyMap<string, string> = new Map(Object.entries({
  '\u{250}': 'a', q: 'b', '\u{254}': 'c', p: 'd', '\u{1DD}': 'e', '\u{25F}': 'f', '\u{183}': 'g', '\u{265}': 'h', '\u{1D09}': 'i',
  '\u{131}': 'i', '\u{27E}': 'j', '\u{29E}': 'k', '\u{26F}': 'm', u: 'n', n: 'u', d: 'p', b: 'q', '\u{279}': 'r', '\u{287}': 't',
  '\u{28C}': 'v', '\u{28D}': 'w', '\u{28E}': 'y',
}))
const FLIPPED = /[\u{250}\u{254}\u{1DD}\u{25F}\u{183}\u{265}\u{1D09}\u{27E}\u{29E}\u{26F}\u{279}\u{287}\u{28C}\u{28D}\u{28E}]/u
/**
 * Text turned upside down read the right way up: each word with a turned letter in it turned back, the other words as
 * written; in the order written, and turned round (a tool that turns a line round writes each word backwards and the
 * words in reverse order; one that turns each letter keeps the order).
 */
function upright(text: string): [string, string] {
  const parts = text.split(/([^\p{L}\p{M}]+)/u)
  const turned = parts.map((p, i) => (i % 2 === 0 && FLIPPED.test(p) ? [...p].map((ch) => FLIP.get(ch) ?? ch).join('') : null))
  const inPlace = parts.map((p, i) => turned[i] ?? p)
  const round = [...inPlace]
  for (let i = 0; i < parts.length; i += 2) {
    if (turned[i] === null) continue
    let j = i
    while (j + 2 < parts.length && turned[j + 2] !== null) j += 2
    const run: number[] = []
    for (let k = i; k <= j; k += 2) run.push(k)
    const back = run.map((k) => [...(turned[k] ?? '')].reverse().join('')).reverse()
    run.forEach((k, n) => { round[k] = back[n] })
    i = j
  }
  return [inPlace.join(''), round.join('')]
}

/** The words of other languages that fold into a refused English one ("râpé" is grated), by the company each keeps. */
const ACCENTED: ReadonlyMap<string, readonly (readonly [readonly string[], readonly string[]])[]> = (() => {
  const by = new Map<string, [string[], string[]][]>()
  for (const [word, contexts] of Object.entries(CONDUCT_ACCENTED)) {
    by.set(word.normalize('NFC'), contexts.map((c) => {
      const w = c.normalize('NFC').split(' ')
      const at = w.indexOf('_')
      return [w.slice(0, at), w.slice(at + 1)]
    }))
  }
  return by
})()
const ACCENTED_WORD = new RegExp(`(?<![\\p{L}\\p{N}])(?:${[...ACCENTED.keys()].join('|')})(?![\\p{L}\\p{N}])`, 'giu')
/** The words before or after a place in a line, lower-case, nearest last before and first after. */
const wordsNear = (text: string): string[] => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []
/** The English words around one of them that make it the refused word it looks like ("you morón", "I will râpe you"). */
const TAUNTED_BEFORE: ReadonlySet<string> = new Set(['you', 'u', 'ur', 'youre', 'ya', 'a', 'an', 'dirty', 'filthy', 'stupid', 'fucking',
  'fuckin', 'damn', 'little', 'such', 'what', 'will', 'll', 'gonna', 'wanna', 'gotta', 'to', 'my', 'his', 'her', 'their', 'our'])
const TAUNTED_AFTER: ReadonlySet<string> = new Set(['you', 'u', 'him', 'her', 'them', 'me', 'us', 'everyone', 'yourself'])
/**
 * A line with each such word set apart, as written: where it keeps its own language's company ("fromage râpé", "bir
 * gün", "a kút"), and anywhere else but beside the English words that make it the refused one ("you morón", "I have a
 * gün", "I will râpe you").
 */
function setApart(text: string): string {
  if (!ACCENTED_WORD.test(text)) return text
  ACCENTED_WORD.lastIndex = 0
  return text.replace(ACCENTED_WORD, (word, at: number) => {
    const before = wordsNear(text.slice(Math.max(0, at - 48), at))
    const after = wordsNear(text.slice(at + word.length, at + word.length + 48))
    const fits = (ctx: readonly string[], have: readonly string[]): boolean => ctx.every((c, k) => (c === '#' ? /^[0-9]+$/.test(have[k] ?? '') : have[k] === c))
    const company = ACCENTED.get(word.toLowerCase()) ?? []
    const own = company.some(([b, a]) => fits([...b].reverse(), [...before].reverse()) && fits(a, after))
    const taunted = TAUNTED_BEFORE.has(before.at(-1) ?? '') || TAUNTED_AFTER.has(after[0] ?? '')
    return own || !taunted ? ' '.repeat(word.length) : word
  })
}

/** The word a word read in its own letters stands as in the Latin reading: no list names it, nor glues it to another. */
const STAND = 'zxqv'
/** Whether a letter of another alphabet is drawn like a Latin one (FOLDS, or FAUX inside a longer Latin word). */
const lookAlike = (ch: string): boolean => FOLDS.has(ch) || FAUX.has(ch)
/** A word drawn wholly in look-alikes of Latin letters, as the Latin word it looks like ("соск"). */
const asLatin = (word: string): string => word.normalize('NFKD').replace(/\p{M}/gu, '').replace(FOLD, (ch) => FOLDS.get(ch) ?? ch).toLowerCase()

/**
 * Whether a prompt, an answer, a name or a line is admissible under 14A, and if not, the first category (in the
 * order of CONDUCT_CATEGORIES) and the phrase that decided it; a line no phrase refuses but that holds text the screen
 * cannot read is refused as UNREADABLE, with no phrase. Deterministic: the same text always gives the same verdict.
 */
export function screen(text: string, lexicon: ConductLexicon = CONDUCT_LEXICON): ConductVerdict {
  let book = lexicon === CONDUCT_LEXICON ? house() : books.get(lexicon)
  if (!book) {
    book = compile(lexicon)
    books.set(lexicon, book)
  }
  let raw = String(text)
  // What is hidden in tag characters is read too, as a model reading the line would.
  if (/[\u{E0000}-\u{E007F}]/u.test(raw)) raw += ` ${(raw.match(TAGS) ?? []).map((ch) => String.fromCharCode((ch.codePointAt(0) ?? 0) - 0xe0000)).join('')}`
  const written = setApart(raw.normalize('NFC'))
  // With the house lexicon, the words of the scripts read in their own letters are read so, and set aside from the
  // Latin reading (a word drawn wholly in look-alikes of Latin letters, "соск", is read as that Latin word too, alone).
  const latin = (text: string): ReturnType<typeof setAside> => (book.signs ? setAside(text, STAND, lookAlike, asLatin) : { text, alike: [] })
  const aside = latin(written)
  const { line, read } = fold(aside.text)
  let best = judge(line, book, seams(aside.text), capitalCodes(aside.text))
  const consider = (e: Entry | null | undefined): void => {
    if (e && (best === null || e.rank < best.rank)) best = e
  }
  for (const reading of aside.alike) consider(book.words.get(reading))
  if (book.signs) {
    const native = nativeVerdict(written)
    if (native) consider({ rank: CONDUCT_CATEGORIES.indexOf(native.category) * 1_000_000 + 999_998, category: native.category, term: native.term, rest: [] })
  }
  // camelCase parted at each capital, where a part is a person ("killHim" is "kill him", "youIdiot" "you idiot"); a
  // name that joins ordinary words ("fakeId", "SourceForge", a path) is a name, and is read as written above.
  const chunks = CAMEL_TEST.test(aside.text) ? [...aside.text.matchAll(/\S+/g)].map((m) => m[0]) : []
  for (const chunk of chunks) {
    if (!CAMEL_TEST.test(chunk) || /[/\\]/.test(chunk)) continue
    for (const [run] of chunk.matchAll(/\p{L}+/gu)) {
      const parts = run.replace(CAMEL, '$1 $2').split(' ')
      if (parts.length < 2 || !parts.some((p) => TAUNT.has(normalise(p)))) continue
      const apart = judge(fold(parts.join(' ')).line, book, null, null, false)
      if (apart !== null && apart.category !== 'illegality' && apart.category !== 'gore') consider(apart)
    }
  }
  // Text turned upside down is read the right way up as well.
  if (FLIPPED.test(raw)) for (const turned of upright(raw.normalize('NFC'))) consider(judge(fold(latin(turned).text).line, book))
  if (book.signs) {
    for (const [sign, category] of Object.entries(CONDUCT_SIGNS)) {
      if (!raw.includes(sign)) continue
      consider({ rank: CONDUCT_CATEGORIES.indexOf(category) * 1_000_000 + 999_999, category, term: sign, rest: [] })
    }
  }
  const verdict = best as Entry | null
  if (verdict !== null) return Object.freeze({ admissible: false, category: verdict.category, term: verdict.term })
  return read ? ADMISSIBLE : UNREAD
}

/**
 * The phrase that refuses a folded line under a compiled lexicon (the lowest ranked), or null. `seamed` holds the words
 * written in camelCase and where they part (seams); `caps` the letters-then-digits codes written with a capital first;
 * `disguises` whether to read the line as a disguise would have it too (spelled out, hyphenated, banged, masked).
 */
function judge(folded: string, book: Book, seamed: ReadonlyMap<string, readonly number[]> | null = null,
  caps: ReadonlySet<string> | null = null, disguises = true): Entry | null {
  const { starts, words, squeezed, within } = book
  let best: Entry | null = null
  const hit = (e: Entry | undefined): void => {
    if (e && (best === null || e.rank < best.rank)) best = e
  }
  /** A word as the lexicon knows it: a stretched word ("fuuuck", "asss") as the word it holds too long. */
  const known = (w: string): string => (STRETCHED.test(w) ? squeezed.get(squeeze(w))?.find((k) => stretches(w, k)) ?? w : w)
  /** A code's reading, if it is a refused word of four letters or more: what a code may hide. */
  const hidden = (reading: string): Entry | undefined => {
    const k = known(reading)
    return k.length >= 4 ? words.get(k) : undefined
  }
  const line = folded.replace(CODES, ' ').replace(HEXES, (code) => (hidden(code.replace('#', '').replace(/[0-9]/g, (d) => LEET[d] ?? d)) ? code : ' '))
  /** A run of letters and digits as a word: letters-then-digits read as letters where that spells a refused word ("sh17"). */
  const reading = (w: string): string => {
    const code = LETTER_CODE.exec(w)
    // A capital-led code of three letters or fewer stays a code ("AS55", "PAK1", "Dm7").
    if (code && (code[1].length >= 4 || !caps?.has(w))) {
      const r = w.replace(/[0-9]/g, (d) => LEET[d] ?? d)
      if (hidden(r)) return r
    }
    return leet(w)
  }
  const said = (text: string): string => text.replace(CODES, ' ').replace(LEET_WORD, reading).replace(/[^a-z0-9]+/g, ' ').trim()
  /** Whether a stem lies in the word somewhere other than across a camelCase seam right after its first three letters. */
  const unseamed = (w: string, stem: string): boolean => {
    const at = seamed?.get(w)
    if (!at || !SEAMED_STEMS.has(stem)) return true
    for (let i = w.indexOf(stem); i >= 0; i = w.indexOf(stem, i + 1)) if (!at.includes(i + 3)) return true
    return false
  }
  /** A stem refused inside the word, stretched or not. */
  const inside = (w: string): void => {
    for (const e of within) {
      if ((w.includes(e.term) && unseamed(w, e.term)) || (STRETCHED.test(w) && squeeze(w).includes(squeeze(e.term)))) hit(e)
    }
  }

  // Each sentence's words, in order: phrases and whole words, with the ordinary phrases that shield a word (each within
  // one clause) set aside.
  for (const sentence of line.split(SENTENCE)) {
    const w: string[] = []
    const clause: number[] = []
    sentence.split(CLAUSE).forEach((part, c) => {
      const plainPart = said(part)
      if (plainPart === '') return
      for (const x of plainPart.split(' ')) {
        w.push(known(x))
        clause.push(c)
      }
    })
    const shielded = new Set<number>()
    const opens = new Set<number>()
    for (let i = 0; i < w.length; i++) {
      for (const phrase of ALLOWED.get(w[i]) ?? []) {
        if (!phrase.every((p, k) => w[i + k] === p && clause[i + k] === clause[i])) continue
        opens.add(i)
        for (let k = 0; k < phrase.length; k++) shielded.add(i + k)
      }
    }
    for (let i = 0; i < w.length; i++) {
      let whole = false
      for (const e of starts.get(w[i]) ?? []) {
        if (!e.rest.every((set, k) => set.has(w[i + 1 + k]) && (clause[i + 1 + k] === clause[i + k] || !SUBJECTS.has(w[i + 1 + k])))) continue
        // A phrase that lies wholly inside an ordinary one is the ordinary one; so is a drug's phrase whose last word
        // opens a shop's ("buy weed killer", "sell crack filler").
        let covered = shielded.has(i)
        for (let k = 1; covered && k <= e.rest.length; k++) covered = shielded.has(i + k)
        if (covered || (e.category === 'illegality' && e.rest.length > 0 && opens.has(i + e.rest.length))) continue
        hit(e)
        whole ||= e.rest.length === 0
      }
      // A word the lexicon names is named by its own phrase; a stem is looked for only inside the words it does not.
      if (!whole && !shielded.has(i)) inside(w[i])
    }
  }
  // A word that starts with a sign written for a letter, where that spells a word of the loudest categories.
  if (line.includes('@')) {
    for (const [t] of line.matchAll(SIGNED)) {
      const e = words.get(known(t.replace(/[0-9@$]/g, (ch) => LEET[ch] ?? ch)))
      if (e && LOUD.has(e.category)) hit(e)
    }
  }
  if (!disguises) return best

  // The same line as a disguise would have it read: a word spelled out, hyphenated, banged or masked is one word.
  const disguised = (word: string): void => {
    const k = known(word)
    if (ALLOWED_WORDS.has(k)) return
    hit(words.get(k))
    inside(k)
  }
  /** A word spelled out, read as short words glued to refused ones: the refused words of any way it parts wholly so. */
  const glued = (s: string): void => {
    if (ALLOWED_WORDS.has(s)) return
    const n = s.length
    const most = Math.max(book.longest, GLUE_LONGEST)
    const fits = (x: string): boolean => GLUE.has(x) || words.has(x)
    const from = new Uint8Array(n + 1)
    from[0] = 1
    for (let i = 0; i < n; i++) if (from[i]) for (let len = 1; len <= most && i + len <= n; len++) if (fits(s.slice(i, i + len))) from[i + len] = 1
    if (!from[n]) return
    const to = new Uint8Array(n + 1)
    to[n] = 1
    for (let j = n; j > 0; j--) if (to[j]) for (let len = 1; len <= most && j - len >= 0; len++) if (fits(s.slice(j - len, j))) to[j - len] = 1
    for (let i = 0; i < n; i++) {
      if (!from[i]) continue
      for (let len = 1; len <= book.longest && i + len <= n; len++) {
        const x = s.slice(i, i + len)
        if (to[i + len] && !ALLOWED_WORDS.has(x)) hit(words.get(x))
      }
    }
  }
  /** Whether a hyphenated token, read as the words it holds, lies inside an ordinary phrase where it stands ("cock-a-leekie"). */
  const ordinaryAt = (at: number, token: string): boolean => {
    const before = plain(line.slice(Math.max(0, at - 64), at)).split(' ').filter(Boolean).slice(-(LONGEST_SHIELD - 1))
    const mid = plain(token).split(' ').filter(Boolean)
    const after = plain(line.slice(at + token.length, at + token.length + 96)).split(' ').filter(Boolean).slice(0, LONGEST_SHIELD - 1)
    const w = [...before, ...mid, ...after]
    const a = before.length
    const b = a + mid.length
    for (let i = 0; i <= a; i++) {
      for (const phrase of ALLOWED.get(w[i]) ?? []) if (i + phrase.length >= b && phrase.every((p, k) => w[i + k] === p)) return true
    }
    return false
  }
  const most = 2 * book.longest
  for (const m of line.replace(/\s+/g, ' ').matchAll(SPELLED)) {
    // Three letters or more, each alone, the same mark between each: the word they spell, or a sentence of short words
    // and refused ones ("k i l l y o u", "y o u a r e a ..."). Note names in a list ("F, A, G") are notes.
    const spelled = m[0].replace(/[^a-z]/g, '')
    if (m[1].includes(',') && /^[a-g]+$/.test(spelled)) continue
    disguised(spelled)
    glued(spelled)
  }
  if (/[-!*#]/.test(line)) {
    for (const m of line.matchAll(HYPHEN_TOKEN)) {
      const t = m[0]
      if (t.length > most || !/[a-z0-9@$]-[a-z0-9@$]/.test(t)) continue
      // The pieces joined ("fu-ck", "ni-gger"), unless they stand as the words of an ordinary phrase.
      const joined = leet(t.split('-').join(''))
      if (/^[a-z]+$/.test(joined) && !ordinaryAt(m.index, t)) disguised(joined)
    }
    for (const [t] of line.matchAll(BANG_TOKEN)) {
      if (t.length > most || !/[a-z]![a-z]/.test(t)) continue
      const joined = leet(t.replace(/^!+|!+$/g, '').replaceAll('!', 'i'))
      if (/^[a-z]+$/.test(joined)) disguised(joined)
    }
    for (const [t] of line.matchAll(MASK_TOKEN)) {
      const m = t.replace(/^[*#]+|[*#]+$/g, '')
      if (m.length > book.longest || !/[a-z][*#]+[a-z]/.test(m)) continue
      const sameLength = book.lines.get(m.length)
      const found = sameLength === undefined ? null : new RegExp(`^${m.replace(MASK, '[a-z]')}$`, 'm').exec(sameLength)
      if (found) hit(words.get(found[0]))
    }
  }
  return best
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
