// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is how a person's nature (08_Swarm/nature.ts) is heard. It has four parts.
 * - What the player may ask about it (NATURE_ASK_RES): their sign ('what's your sign', 'what year were you born'),
 *   their mind ('what are you like', 'how do you think') and what drives them ('what gets you up in the morning').
 * - What a person answers without a model (natureLines): three lines for each of the three, built from their own
 *   year and how much they keep the count, the two faculties their mind leads with, and their drives. A person tells
 *   their nature when asked; nothing puts it on the screen unasked.
 * - Their manner (mannerOf, mannered): the one of company, warmth and nerve they lean on most colours the lines they
 *   already say. A reserved person drops a closing sentence; an outgoing, warm, frank, steady or sensitive one adds a
 *   short one of their own. Only those three are worded: where generated lines written for each of the five traits
 *   were put before judges, those three were told apart, order was not, and curiosity only doubtfully. The manner
 *   shows on one line in four for a slight leaning, two for a plain one and three for a strong one, chosen by a fixed
 *   number: a person is a centre they stray from, not a rule, and the same person on the same turn says the same
 *   thing on every visit.
 * - What a model is told (natureTold): the leanings as plain adjectives with 'a bit' and 'very', the wording found
 *   to move what large language models write (small ones far less, which is why nothing above waits on a model),
 *   then their year, mind and drives: one line in all.
 * Every line here is original, short, and held by the tests to the rules of 08_Swarm/talkLines.ts: it passes the 14A
 * screen and is never heard as a request for a recruit. Pure: no DOM, no engine, no clock, no randomness.
 * What breaks if it is removed? A nature is five numbers nobody hears: people answer the same whoever they are, cannot
 * be asked their sign, their mind or their drives, and a model is told nothing of who it speaks as.
 */
import { mix } from '../03_Spawn_Agents/skills.ts'
import { DRIVES, mindOf, natureWords, yearName, type Faculty, type Level, type Nature } from './nature.ts'

/** The three things a person can be asked about their nature. */
export const NATURE_ASKS = ['sign', 'mind', 'drive'] as const
export type NatureAsk = (typeof NATURE_ASKS)[number]
export const isNatureAsk = (v: unknown): v is NatureAsk => typeof v === 'string' && (NATURE_ASKS as readonly string[]).includes(v)

/**
 * How each is recognised in a line's padded normal form (lower case, one blank between words and at both ends), in
 * the order they are tried. A bare 'sign' or 'type' asks nothing here ('sign here', 'type it in').
 */
export const NATURE_ASK_RES: readonly (readonly [NatureAsk, RegExp])[] = Object.freeze([
  ['sign', / (?:zodiac|horoscope|star sign|birth sign|birth year|your sign|what sign|which sign|year animal|animal year|what animal are you|which animal are you|your animal|what year were you born|which year were you born|when were you born|year you were born|year of the (?:rat|ox|tiger|rabbit|dragon|snake|horse|goat|sheep|monkey|rooster|dog|pig))(?= )/] as const,
  ['drive', / (?:what drives you|what motivates you|what moves you|your motivation|what gets you up|what gets you out of bed|what makes you tick|makes you tick|what matters to you|what matters most to you|what do you care about|what do you live for|your drives?|your goals? in life|your dream)(?= )/] as const,
  ['mind', / (?:personality|what type are you|what s your type|whats your type|your type|your nature|what are you like|what re you like|what you re like|how do you think|how you think|how your mind works|how does your mind work|introvert|introverted|extrovert|extroverted|extravert|extraverted|temperament|what kind of person are you|what sort of person are you|describe yourself)(?= )/] as const,
])

/** The nature ask in a line's padded normal form, or null. */
export function natureAsk(t: string): NatureAsk | null {
  for (const [ask, re] of NATURE_ASK_RES) if (re.test(t)) return ask
  return null
}

const article = (word: string): string => (/^[aeiou]/i.test(word) ? 'an' : 'a')
const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1)

/** What a person says of their birth year, by how much they keep the count; `year` is its name and `a` its article. */
const YEAR_SAID: readonly (readonly ((year: string, a: string) => string)[])[] = Object.freeze([
  Object.freeze([
    (year: string) => `${year}, on paper. I don't read much into it.`,
    (year: string) => `They say ${year}. My work tells me more than a calendar does.`,
    (year: string) => `${year}, for what it's worth. I make my own luck.`,
  ]),
  Object.freeze([
    (year: string) => `${year}, if you keep the count.`,
    (year: string, a: string) => `${cap(a)} ${year} year, they tell me. I look it up each New Year.`,
    (year: string) => `${year}. I think of it when the lanterns go up.`,
  ]),
  Object.freeze([
    (year: string, a: string) => `${cap(a)} ${year} year. My family never let me forget it.`,
    (year: string) => `${year}, and glad of it. We keep the count at home.`,
    (year: string, a: string) => `Born in ${a} ${year} year. My grandmother had plans for that.`,
  ]),
])

/** How a mind's first faculty is said, turned outward and turned inward: one sentence each. */
const FIRST_SAID: Readonly<Record<Faculty, readonly [string, string]>> = Object.freeze({
  thinking: Object.freeze(['I think out loud and sort a thing as I go.', 'I work a thing through in my head before I say a word.'] as const),
  feeling: Object.freeze(['I read the room before anything else, people before plans.', 'I go by what sits right with me, and I keep it quiet.'] as const),
  sensation: Object.freeze(["I trust what's in front of me, hands on and eyes open.", 'I notice the small things and I keep them.'] as const),
  intuition: Object.freeze(['I see where a thing could go and I chase it.', 'I get a hunch and follow it down on my own.'] as const),
})
/** How a mind's second faculty is said: one sentence each. */
const SECOND_SAID: Readonly<Record<Faculty, string>> = Object.freeze({
  thinking: 'Then I check that it adds up.',
  feeling: "Then I ask who it's good for.",
  sensation: "Then I check it against what's on the ground.",
  intuition: 'Then I look for what it could turn into.',
})

/** What a person with `nature` says when asked `ask`: three lines, each at most three sentences. */
export function natureLines(nature: Nature, ask: NatureAsk): string[] {
  if (ask === 'sign') {
    const year = yearName(nature.year)
    return YEAR_SAID[nature.keeps].map((say) => say(year, article(year)))
  }
  if (ask === 'mind') {
    const mind = mindOf(nature.levels)
    const said = `${FIRST_SAID[mind.first][mind.outward ? 0 : 1]} ${SECOND_SAID[mind.second]}`
    return [said, `Since you ask. ${said}`, `${said} That's me, mostly.`]
  }
  const [a, b, c] = nature.drives.map((n) => DRIVES[n - 1].doing)
  return [
    `What gets me up? ${cap(a)}. ${cap(b)} comes a close second.`,
    `Mostly ${a}. After that, ${b}.`,
    `${cap(a)}, if I'm honest. Then ${b}, then ${c}.`,
  ]
}

/** The three leanings a manner can come from: the ones a listener tells from a sentence or two. */
export const MANNER_TRAITS = Object.freeze([0, 1, 4] as const)
/** A manner by name: which side of which of those leanings. */
export type MannerName = 'outgoing' | 'reserved' | 'warm' | 'frank' | 'steady' | 'sensitive'
export interface Manner {
  readonly name: MannerName
  /** How far they lean that way, 1 to 3: on how many lines in four the manner shows. */
  readonly far: 1 | 2 | 3
}

const MANNER_NAMES: readonly (readonly [MannerName, MannerName])[] = Object.freeze([['reserved', 'outgoing'], ['frank', 'warm'], ['sensitive', 'steady']] as const)
/** The six manners, the low side of each leaning before its high side. */
export const MANNERS: readonly MannerName[] = Object.freeze(MANNER_NAMES.flat())

/** A person's manner: the one of company, warmth and nerve they lean on most; `tie` (their own number) settles equals. */
export function mannerOf(nature: Nature, tie: number = 0): Manner {
  const t = Number.isFinite(tie) ? Math.abs(Math.floor(tie)) : 0
  let best = 0
  for (let k = 1; k < MANNER_TRAITS.length; k++) {
    const far = Math.abs(nature.levels[MANNER_TRAITS[k]]), top = Math.abs(nature.levels[MANNER_TRAITS[best]])
    if (far > top || (far === top && (k + t) % 3 < (best + t) % 3)) best = k
  }
  const level: Level = nature.levels[MANNER_TRAITS[best]]
  return Object.freeze({ name: MANNER_NAMES[best][level > 0 ? 1 : 0], far: Math.abs(level) as 1 | 2 | 3 })
}

/** The short sentence each manner but the reserved one adds: three each, none with a slot. */
export const MANNER_TAILS: Readonly<Record<Exclude<MannerName, 'reserved'>, readonly string[]>> = Object.freeze({
  outgoing: Object.freeze(['Good to have someone to talk to.', 'I could talk all day, mind.', 'Come find me again.']),
  warm: Object.freeze(['Look after yourself out there.', 'I mean that kindly.', 'Glad you stopped.']),
  frank: Object.freeze(["That's the plain truth of it.", 'No point dressing it up.', 'Take it or leave it.']),
  steady: Object.freeze(['No rush.', "It'll keep.", 'One thing at a time.']),
  sensitive: Object.freeze(['If nothing goes sideways.', 'Touch wood.', "That's how it looks today, anyway."]),
})

/** The most sentences and characters a line may have once a manner has added to it (talkLines.ts holds every line to these). */
export const MANNER_SENTENCES = 3
export const MANNER_CHARS = 240

/** A line's sentences, each with its closing mark (read without a lookbehind, which Safari before 16.4 cannot parse). */
function sentences(line: string): string[] {
  const out: string[] = []
  const end = /[.!?]+\s+/g
  let from = 0
  for (let m = end.exec(line); m; m = end.exec(line)) {
    out.push(line.slice(from, m.index + m[0].trimEnd().length))
    from = m.index + m[0].length
  }
  if (from < line.length) out.push(line.slice(from))
  return out
}

/**
 * Whether a manner that leans `far` shows on the line numbered `salt`: on `far` lines in four, by a fixed mix of the
 * number, so the same person on the same turn always answers the same.
 */
export const mannerShows = (far: number, salt: number): boolean => (mix(salt | 0) & 3) < far

/**
 * `template` (a line before its slots are filled) as a person of the manner `name` says it when the manner shows. A
 * reserved person leaves out the last sentence, if there is more than one and it carries no slot (so nothing of who
 * they are or what they do is lost); anyone else adds their manner's sentence numbered `pick`, if the line then still
 * has at most MANNER_SENTENCES sentences and MANNER_CHARS characters. Otherwise the line is as it was.
 */
export function inManner(template: string, name: MannerName, pick: number): string {
  const parts = sentences(template)
  if (name === 'reserved') return parts.length > 1 && !parts[parts.length - 1].includes('{') ? parts.slice(0, -1).join(' ') : template
  const tails = MANNER_TAILS[name]
  const said = `${template} ${tails[(Number.isFinite(pick) ? Math.abs(Math.floor(pick)) : 0) % tails.length]}`
  return parts.length < MANNER_SENTENCES && said.length <= MANNER_CHARS ? said : template
}

/**
 * A line as a person of `manner` says it on the line numbered `salt` (the person's row mixed with the turn): in their
 * manner (inManner) when it shows on that line (mannerShows), else as it was.
 */
export function mannered(template: string, manner: Manner, salt: number): string {
  return mannerShows(manner.far, salt) ? inManner(template, manner.name, mix((salt | 0) ^ 0x2545f491) >>> 4) : template
}

/** What a model is told of who it speaks as: 'By nature you are very outgoing, frank and a bit careful.' (the three strongest leanings). */
export function natureFrame(nature: Nature): string {
  const [a, b, c] = natureWords(nature.levels)
  return `By nature you are ${a}, ${b} and ${c}.`
}

/** How a person's keeping of the count is put to a model, by `keeps`. */
const KEEPS_TOLD: readonly string[] = Object.freeze(['you make little of that', 'you keep that lightly', 'you hold that dear'])

/** What else a model is told of them: their year and how they keep it, their mind, what moves them. */
export function natureFact(nature: Nature): string {
  const mind = mindOf(nature.levels)
  const year = yearName(nature.year)
  const [a, b] = nature.drives.map((n) => DRIVES[n - 1].aim)
  return `Born in ${article(year)} ${year} year; ${KEEPS_TOLD[nature.keeps]}. Your mind turns ${mind.outward ? 'outward' : 'inward'}, ${mind.first} first. What moves you: ${a}, then ${b}.`
}

/** The most characters natureTold gives, for any nature. */
export const NATURE_TOLD_MAX = 240

/** The one line of a model's prompt that says who it speaks as: natureFrame, then natureFact. */
export const natureTold = (nature: Nature): string => `${natureFrame(nature)} ${natureFact(nature)}`
