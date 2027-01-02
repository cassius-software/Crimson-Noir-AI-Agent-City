// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is Sloane as the player has set them: how the concierge talks (five dials: tone, manners,
 * humour, length, and whether they speak first), the voice profile they are heard in, the pronouns their card shows, and
 * their nature (nature.ts), which is the one the city wrote them with until the player sets another. Every dial does
 * something the page does by itself, so it shows whatever model answers, and when none does:
 * - the tone and the humour pick among the fixed answers (sloaneLines.ts), and the tone left to itself follows the nature;
 * - formal manners write every contraction out (formal), in a fixed answer and in a model's reply alike;
 * - the length holds a reply to so many sentences and characters (REPLY), and the model is stopped there;
 * - speaking first, turned off, silences the lines nobody asked for (App's watch over a first visitor).
 * A model is told of them too, in one phrase put where its framing has the city's own (styleAsked, STYLE), and of a
 * nature that is not the city's own in one more line (natureAsked). A phone reads a prompt at a word or so a second, so
 * both are short, and at the defaults the prompt is word for word what it was before there were dials.
 * No dial reaches further. Sloane says they are software when asked, answers someone in trouble the same way at every
 * setting, says when they do not know, passes the 14A screen and never acts: those are not manners.
 * It is kept on this device (sloaneStore.ts) and says nothing about the player. Pure: no DOM, no engine, no clock, no
 * randomness, and nothing here throws.
 * What breaks if it is removed? Sloane talks one way to everyone, and the wardrobe card's Sloane tab, the console's
 * `sloane set` and "talk less" have nothing to set.
 */
import { DRIVES, mindOf, natureWords, SLOANE_NATURE, type Nature } from './nature.ts'
import { natureFrame, sentences } from './natureTalk.ts'

/** The stops of each dial, by the word the console takes and the record keeps; the default is in SELF_DEFAULT. */
export const STOPS = Object.freeze({
  /** `own` follows the nature (toneOf). */
  tone: Object.freeze(['own', 'warm', 'plain', 'brisk'] as const),
  manners: Object.freeze(['everyday', 'formal'] as const),
  /** `own` leaves it to whoever writes the words: a model jokes where it does, a fixed answer does not. */
  humour: Object.freeze(['own', 'none', 'dry', 'playful'] as const),
  length: Object.freeze(['short', 'usual', 'full'] as const),
  /** Whether Sloane says something nobody asked for. */
  first: Object.freeze(['yes', 'no'] as const),
})
export type DialName = keyof typeof STOPS
export type Stop<K extends DialName = DialName> = (typeof STOPS)[K][number]
export const DIAL_NAMES: readonly DialName[] = Object.freeze(['tone', 'manners', 'humour', 'length', 'first'])

/** How Sloane is set. */
export interface SloaneSelf {
  readonly tone: Stop<'tone'>
  readonly manners: Stop<'manners'>
  readonly humour: Stop<'humour'>
  readonly length: Stop<'length'>
  readonly first: Stop<'first'>
  /** A voice profile's name (roster.ts VOICE_PROFILES), which shapes the browser's own voice. */
  readonly voice: string
  /** The pronouns the card shows. */
  readonly pronouns: string
  /** Who Sloane is by nature, or null for the one the city wrote them with (SLOANE_NATURE). */
  readonly nature: Nature | null
}

/** The five dials as they stand until the player turns one. */
export const DIALS_DEFAULT = Object.freeze({ tone: 'own', manners: 'everyday', humour: 'own', length: 'usual', first: 'yes' } as const)
/** Sloane as the city wrote them. `velvet` is their voice profile (roster.ts CONCIERGE_PROFILE). */
export const SELF_DEFAULT: SloaneSelf = Object.freeze({ ...DIALS_DEFAULT, voice: 'velvet', pronouns: 'they/them', nature: null })

export const isDial = (v: unknown): v is DialName => typeof v === 'string' && (DIAL_NAMES as readonly string[]).includes(v)
export const isStop = <K extends DialName>(dial: K, v: unknown): v is Stop<K> => typeof v === 'string' && (STOPS[dial] as readonly string[]).includes(v)

/** Sloane's nature in force: the player's, else the city's own. */
export const natureOfSelf = (self: Pick<SloaneSelf, 'nature'>): Nature => self.nature ?? SLOANE_NATURE

/** The tones the fixed answers are written in. */
export type Tone = Exclude<Stop<'tone'>, 'own'>
/**
 * The tone in force: the dial's, or, left to itself, the nature's: warm with a warm leaning, and without one brisk for
 * someone outgoing and plain for someone reserved. The city's own nature is warm.
 */
export function toneOf(self: Pick<SloaneSelf, 'tone' | 'nature'>): Tone {
  if (self.tone !== 'own') return self.tone
  const [company, warmth] = natureOfSelf(self).levels
  return warmth > 0 ? 'warm' : company > 0 ? 'brisk' : 'plain'
}

/** What the card and the console call each dial and each of its stops, and what the stop does, in a few words. */
export interface DialWords {
  readonly dial: DialName
  readonly label: string
  readonly stops: readonly { readonly stop: Stop; readonly label: string; readonly does: string }[]
}
const words = <K extends DialName>(dial: K, label: string, stops: Readonly<Record<Stop<K>, readonly [label: string, does: string]>>): DialWords =>
  Object.freeze({ dial, label, stops: Object.freeze((STOPS[dial] as readonly Stop<K>[]).map((stop) => Object.freeze({ stop: stop as Stop, label: stops[stop][0], does: stops[stop][1] }))) })
export const DIAL_WORDS: readonly DialWords[] = Object.freeze([
  words('tone', 'Tone', { own: ['By nature', 'as the nature below leans'], warm: ['Warm', 'kind and easy'], plain: ['Plain', 'level, only what is so'], brisk: ['Brisk', 'quick, to the point'] }),
  words('manners', 'Manners', { everyday: ['Everyday', 'as people talk'], formal: ['Formal', 'every word written out, no slang'] }),
  words('humour', 'Humour', { own: ['As it comes', 'a joke where one turns up'], none: ['None', 'no jokes'], dry: ['Dry', 'a straight face and a small aside'], playful: ['Playful', 'a light word here and there'] }),
  words('length', 'Length', { short: ['Short', 'a sentence or two'], usual: ['Usual', 'one to three sentences'], full: ['Full', 'the longer answer where there is one'] }),
  words('first', 'Speaks first', { yes: ['When it helps', 'a tip on a first visit'], no: ['Only when asked', 'nothing nobody asked for'] }),
])
export const dialWords = (dial: DialName): DialWords => DIAL_WORDS[DIAL_NAMES.indexOf(dial)]
export const stopWords = (dial: DialName, stop: string): DialWords['stops'][number] | undefined => dialWords(dial).stops.find((s) => s.stop === stop)

/** Other words a player may type at the console for a dial or a stop. */
const DIAL_ALIASES: Readonly<Record<string, DialName>> = Object.freeze({ manner: 'manners', formality: 'manners', humor: 'humour', jokes: 'humour', answers: 'length', 'speaks-first': 'first', speaks: 'first' })
const STOP_ALIASES: Readonly<Record<DialName, Readonly<Record<string, string>>>> = Object.freeze({
  tone: Object.freeze({ nature: 'own', natural: 'own' }),
  manners: Object.freeze({ casual: 'everyday', informal: 'everyday' }),
  humour: Object.freeze({ off: 'none', no: 'none' }),
  length: Object.freeze({ brief: 'short', long: 'full', normal: 'usual' }),
  first: Object.freeze({ on: 'yes', off: 'no', asked: 'no' }),
})
/** The dial a word names, or null. */
export const dialNamed = (word: string): DialName | null => {
  const w = String(word ?? '').trim().toLowerCase()
  return isDial(w) ? w : Object.hasOwn(DIAL_ALIASES, w) ? DIAL_ALIASES[w] : null
}
/** The stop of `dial` a word names, or null. */
export const stopNamed = (dial: DialName, word: string): Stop | null => {
  const w = String(word ?? '').trim().toLowerCase()
  if (isStop(dial, w)) return w
  const other = STOP_ALIASES[dial]
  return Object.hasOwn(other, w) ? (other[w] as Stop) : null
}

/** Whether the five dials stand where the city put them. */
export const plainDials = (self: SloaneSelf): boolean => DIAL_NAMES.every((d) => self[d] === DIALS_DEFAULT[d])

// ---------------------------------------------------------------------------------------------------
// What the dials do to words

/** The most sentences (replySentences) and characters of a model's reply, by length; null leaves the conversation's own cap alone (onboarding/voice.ts CHAT_MAX). */
export const REPLY: Readonly<Record<Stop<'length'>, { readonly sentences: number; readonly chars: number } | null>> = Object.freeze({
  short: Object.freeze({ sentences: 2, chars: 220 }),
  usual: null,
  full: null,
})

const capped = (said: string, as: string): string => (/^[A-Z]/.test(said) ? as.charAt(0).toUpperCase() + as.slice(1) : as)
/** Who a question's 'n't' is about, right after it ("don't you", "isn't it"): written out, the 'not' follows them. */
const ASKED = 'I|you|he|she|it|we|they'
/** Where a clause begins, with a small word that may open it ('why', 'so'): "Why don't you ...", "Sure, can't we ...". */
const OPENS = '(^|[.!?,;:]\\s+|\\s[-–—]\\s*)((?:(?:so|and|but|or|then|well|why|how|what|where|when|who)\\s+)*)'
const NOT = "(do|does|did|is|are|was|were|has|have|had|would|could|should|must|might|need|ca|wo|sha)n['’]t"
/** Small words that may stand between "it's" and what says whether it was 'is' or 'has': "it's always been". */
const THEN = '(?:(?:always|never|just|already|only|also|really|still|recently|finally|since|ever|not|all|probably|certainly|definitely) )*'
/** What follows 'has': 'gone', 'made', 'left' and 'taken' follow 'is' as well, and are not told apart here. */
const HAD = '(?:been|got|had|become|happened|come|grown|rained|snowed|changed)'
const WHOLE: Readonly<Record<string, string>> = Object.freeze({ ca: 'can', wo: 'will', sha: 'shall' })
const whole = (stem: string): string => (Object.hasOwn(WHOLE, stem.toLowerCase()) ? capped(stem, WHOLE[stem.toLowerCase()]) : stem)
/** Words of the street, and what stands for each in a formal line. */
const SLANG: Readonly<Record<string, string>> = Object.freeze({
  gonna: 'going to', wanna: 'want to', gotta: 'have to', gimme: 'give me', lemme: 'let me', dunno: 'do not know', kinda: 'rather', sorta: 'rather',
  yeah: 'yes', yep: 'yes', yup: 'yes', nope: 'no', hey: 'hello', hiya: 'hello', "y'all": 'you all', 'y’all': 'you all',
})
/**
 * `text` as formal manners put it: every contraction written out and the commonest slang with it, nothing else changed
 * ("I'm sure it's fine, don't worry" is "I am sure it is fine, do not worry"). What cannot be told from a possessive or
 * from another tense is left as written ("the city's lights", "everyone's here"). Written twice it changes nothing more.
 */
export function formal(text: string): string {
  return String(text ?? '')
    .replace(/['’](ve|s)\s+gotta\b/gi, (_, had: string) => (had.toLowerCase() === 's' ? ' has to' : ' have to'))
    .replace(/\b(have|has)\s+gotta\b/gi, '$1 to')
    .replace(/\b(what|which|some|any|this|that|these|those|the|a|same)\s+(kind|sort)a\b/gi, '$1 $2 of')
    .replace(/\b(gonna|wanna|gotta|gimme|lemme|dunno|kinda|sorta|yeah|yep|yup|nope|hey|hiya|y['’]all)\b/gi, (w: string) => capped(w, SLANG[w.toLowerCase()] ?? w))
    // "Don't you worry about that." tells someone; "Don't you mind the rain?" and "Why don't you move over?" ask, and are the next rule's.
    .replace(/(\b(?:why|how|where|when|who|what)\s+)?\bdon['’]t\s+you(?=\s+(?:worry|dare|fret|mind|forget|move)\b[^.!?]*(?:[.!]|$))/gi, (w: string, asks: string | undefined) => (asks ? w : capped(w, 'do not')))
    .replace(/\baren['’]t\s+i\b/gi, (w: string) => capped(w, 'am I not'))
    .replace(new RegExp(`${OPENS}${NOT}\\s+(${ASKED})\\b`, 'gi'), (_, at: string, open: string, stem: string, who: string) => `${at}${open}${whole(stem)} ${who} not`)
    .replace(/\bcan['’]t\b/gi, (w: string) => capped(w, 'cannot'))
    .replace(new RegExp(`\\b${NOT}\\b`, 'gi'), (_, stem: string) => `${whole(stem)} not`)
    .replace(/\blet['’]s\b/gi, (w: string) => capped(w, 'let us'))
    .replace(/\bi['’]m\b/gi, 'I am')
    .replace(/\b(\w+)['’]re\b/g, '$1 are')
    .replace(/\b(\w+)['’]ve\b/g, '$1 have')
    .replace(/\b(\w+)['’]ll\b/g, '$1 will')
    .replace(/\b(I|you|he|she|it|we|they|who|there)['’]d(?=\s+(?:better|been|had)\b)/gi, '$1 had')
    .replace(/\b(I|you|he|she|it|we|they|who|that|there)['’]d(?=\s+(?:(?:also|really|probably|still|just|never|always|only|sooner|rather)\s+)*(?:like|love|prefer|say|suggest|recommend|be|have|go|try|start|need|want|ask|take|call|keep|bet|guess|hear|see|do|make|give|get|pick|choose|help|look|know|think|find|tell|send|put|set|stay|leave|use|work)\b)/gi, '$1 would')
    .replace(new RegExp(`\\b(it|that|what|who|there|here|where|how|when|why|he|she)['’]s(?=\\s+${THEN}${HAD}\\b)`, 'gi'), '$1 has')
    .replace(/\bwhat['’]s\s+(it|he|she)(?=\s+(?:cost|take|mean|say|do|look|feel|sound|matter|need|want|know|think)\b)/gi, (w: string, who: string) => `${capped(w, 'what does')} ${who}`)
    .replace(/\b(it|that|what|who|there|here|where|how|when|why|he|she)['’]s\b/gi, '$1 is')
}

/** `line` as Sloane's manners put it. */
export const inManners = (line: string, self: Pick<SloaneSelf, 'manners'>): string => (self.manners === 'formal' ? formal(line) : line)

/**
 * A contraction, with the few words after it, that the next word may still settle otherwise: "I'd" is 'I had' before
 * 'been' and 'I would' before 'like', "it's always" waits for 'been', "why don't" for 'you'.
 */
const UNSETTLED = /(?:^|\s)\S*\w['’](?:d|s|t|ve)\b\S*(?:\s+\S+){0,3}\s*$/i
/** The part of a line still being written that `inManners` will not put another way once more of it has come. */
export const settled = (line: string, self: Pick<SloaneSelf, 'manners'>): string => (self.manners === 'formal' ? line.replace(UNSETTLED, '') : line)

/** A full stop that ends no sentence: after a title or another short form, an initial, or the number of a line in a list. */
const NO_END = /(?:(?:^|[\s("“'‘])(?:mr|mrs|ms|mx|dr|prof|st|mt|no|nos|vs|approx|dept|ave|blvd|rd|jr|sr|e\.g|i\.e|a\.m|p\.m|[a-z])|(?:^|[:;,–—-]\s)\(?\d{1,3})\.$/i
/** The most words, and the most sentences, a reply may open with that say nothing yet: 'Hi there! Great question.' */
const OPENER = { words: 2, sentences: 2 } as const
/**
 * A model's reply in sentences as a reader counts them: 'Ask for Mr. Bell' and '1. The harbour' stay whole, and an
 * opener that says nothing yet goes with the sentence it opens, so the first two always hold an answer.
 */
export function replySentences(text: string): string[] {
  const out: string[] = []
  let held = ''
  for (const piece of sentences(text)) {
    held = held ? `${held} ${piece}` : piece
    if (NO_END.test(held)) continue
    out.push(held)
    held = ''
  }
  if (held) out.push(held)
  let open = 0
  while (open < OPENER.sentences && open < out.length - 1 && out[open].split(' ').length <= OPENER.words) open++
  return open ? [out.slice(0, open + 1).join(' '), ...out.slice(open + 1)] : out
}

/** The first `n` sentences of a reply (replySentences). */
export const firstSentences = (line: string, n: number): string => replySentences(line).slice(0, n).join(' ')

// ---------------------------------------------------------------------------------------------------
// What a model is told

/** The city's own words for how Sloane talks, as onboarding/voice.ts FRAMING holds them: what styleAsked stands in for. */
export const STYLE = 'warm, plain and brief, one to three short sentences, no lists and no headings.'
const STYLE_TONE: Readonly<Record<Tone, readonly [brief: string, full: string]>> = Object.freeze({
  warm: Object.freeze(['warm, plain and brief', 'warm and plain'] as const),
  plain: Object.freeze(['plain, level and brief', 'plain and level'] as const),
  brisk: Object.freeze(['brisk, direct and brief', 'brisk and direct'] as const),
})
const STYLE_LENGTH: Readonly<Record<Stop<'length'>, string>> = Object.freeze({
  short: 'one or two short sentences',
  usual: 'one to three short sentences',
  full: 'up to six sentences where the question needs them',
})
const STYLE_HUMOUR: Readonly<Record<Stop<'humour'>, string>> = Object.freeze({
  own: '', none: ' No jokes.', dry: ' Dry humour, now and then.', playful: ' Playful, with a light joke now and then.',
})
/** How Sloane talks, as a model is asked: STYLE itself at the defaults. */
export function styleAsked(self: SloaneSelf): string {
  return `${STYLE_TONE[toneOf(self)][self.length === 'full' ? 1 : 0]}, ${STYLE_LENGTH[self.length]}, no lists and no headings.${self.manners === 'formal' ? ' Formal English: no contractions, no slang.' : ''}${STYLE_HUMOUR[self.humour]}`
}
/** A framing line with STYLE in it, as `self` has it; any other line as it is. */
export const styled = (line: string, self: SloaneSelf): string => line.replace(STYLE, () => styleAsked(self))

/** How a brief's sentence is to be reworded, as onboarding/voice.ts sloanePrompt asks: the city's own words at the defaults. */
export const REWORD_STYLE = 'in your own warm, plain words, in one or two short sentences'
export function rewordAsked(self: SloaneSelf): string {
  const tone = { warm: 'warm, plain', plain: 'plain, level', brisk: 'brisk, direct' }[toneOf(self)]
  return `in your own ${tone} words, ${self.manners === 'formal' ? 'formally and with no contractions, ' : ''}in ${self.length === 'short' ? 'one short sentence' : 'one or two short sentences'}`
}

/**
 * The line a model is told of a nature the player gave Sloane, or '' for the city's own: the three strongest leanings,
 * the mind and what moves them. Never the birth year: Sloane was never born, and says so.
 */
export function natureAsked(self: Pick<SloaneSelf, 'nature'>): string {
  if (self.nature === null) return ''
  const mind = mindOf(self.nature.levels)
  const [a, b] = self.nature.drives.map((n) => DRIVES[n - 1].aim)
  return `${natureFrame(self.nature)} Your mind turns ${mind.outward ? 'outward' : 'inward'}, ${mind.first} first. What moves you: ${a}, then ${b}.`
}

/** Sloane as the console shows them: a line for each dial with its other stops, then the voice, the pronouns and the nature. */
export function describeSelf(self: SloaneSelf): string[] {
  const row = (name: string, value: string, rest: string): string => `${name.padEnd(9)} ${value}${rest ? `  (${rest})` : ''}`
  return [
    ...DIAL_NAMES.map((d) => row(d, self[d], STOPS[d].filter((s) => s !== self[d]).join(', '))),
    row('profile', self.voice, ''),
    row('pronouns', self.pronouns, ''),
    row('nature', natureWords(natureOfSelf(self).levels).join(', '), self.nature === null ? "the city's own" : ''),
  ]
}
