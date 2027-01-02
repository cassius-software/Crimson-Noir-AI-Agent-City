// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is how a person's nature (08_Swarm/nature.ts) is heard. It has four parts.
 * - What the player may ask about it (natureAsk): their sign ('what's your sign', 'what year were you born'), their
 *   mind ('what are you like', 'how do you think') and what drives them ('what gets you up in the morning').
 * - What a person answers without a model (natureLines): three lines for each of the three, built from their own
 *   year and how much they keep the count, the two faculties their mind leads with, and their drives. A person tells
 *   their nature when asked; nothing puts it on the screen unasked.
 * - Their manner (mannerOf, mannered): the one of company, warmth and nerve they lean on most colours the lines they
 *   already say. A reserved person drops a closing sentence where the line can spare it; otherwise a person adds a
 *   short one of their manner's own, written for what the line is for (MOMENTS) and said once a conversation. Only
 *   those three leanings are worded: where generated lines written for each of the five traits were put before judges,
 *   those three were told apart, order was not, and curiosity only doubtfully. The manner shows on one line in four
 *   for a slight leaning, two for a plain one and three for a strong one, of the lines that have room for it, chosen
 *   by a fixed number: a person is a centre they stray from, not a rule, and the same person on the same turn of the
 *   same talk says the same thing on every visit.
 * - What a model is told (natureTold): the leanings as plain adjectives with 'a bit' and 'very', the wording found
 *   to move what a large language model writes (small ones moved less on questionnaires, and what they write was not
 *   measured, so nothing above waits on a model), then their year, mind and drives: one line in all.
 * Every line here is original, short, and held by the tests to the rules of 08_Swarm/talkLines.ts: it passes the 14A
 * screen and is never heard as a request for a recruit. Pure: no DOM, no engine, no clock, no randomness.
 * What breaks if it is removed? A nature is five numbers nobody hears: people answer the same whoever they are, cannot
 * be asked their sign, their mind or their drives, and a model is told nothing of who it speaks as.
 */
import { mix } from '../03_Spawn_Agents/mix.ts'
import { DRIVES, mindOf, natureWords, yearName, type Faculty, type Level, type Nature } from './nature.ts'

/** The three things a person can be asked about their nature. */
export const NATURE_ASKS = ['sign', 'mind', 'drive'] as const
export type NatureAsk = (typeof NATURE_ASKS)[number]
export const isNatureAsk = (v: unknown): v is NatureAsk => typeof v === 'string' && (NATURE_ASKS as readonly string[]).includes(v)

/** 'you' and 'your' as people type them. */
const YOU = '(?:you|u|ya)'
const ARE_YOU = `(?:(?:are|r|re) ${YOU}|you are|you re)`
/** What opens a question about something of theirs, up to 'your': "what's your", 'tell me about your', 'and your'. */
const YOUR = '(?:what s|whats|what is|what are|what re|when s|whens|when is|which is|tell me|tell me about|tell me what|and|what about|how about|(?:something|anything|more|a bit|a little|all) about|describe|may i ask|can i ask|do you know)(?: then| exactly)? (?:your|ur|yer)'
/** Words that may trail an ask before its clause ends: 'what drives you, then', "what's your sign, if I may ask". */
const TRAIL = '(?: (?:is|are|then|anyway|anyways|by the way|btw|exactly|really|actually|though|again|too|man|mate|pal|buddy|friend|boss|sloane?|please|if i may ask|if i can ask|if you don t mind(?: me asking| my asking)?|may i ask|can i ask))*'
const ANIMAL = '(?:rat|ox|tiger|rabbit|dragon|snake|horse|goat|sheep|monkey|rooster|dog|pig)'
const SIGN_KIND = '(?:(?:star|birth|sun|moon|chinese|lunar|zodiac|astrological) )*'
const MORNING = '(?: (?:in the mornings?|every morning|each morning|of a morning|every day|each day|most days))*'
const MOST = '(?: (?:the )?most)?(?: in life)?'
const TURNED = '(?:introvert(?:ed)?|extrovert(?:ed)?|extravert(?:ed)?|ambivert|outgoing|reserved|shy|loner|people person|quiet one|quiet type|quiet person|thinker|feeler)'
const A_BIT = '(?:(?:a|an|the|bit|of|more|kind|sort|very|really|quite|naturally|by nature) )*'

/**
 * How each is recognised, in the order they are tried. A pattern reads one clause of a line in its padded normal form
 * (lower case, one blank between words and at both ends) and must reach the clause's end, a few trailing words apart
 * (TRAIL): the words that ask about a person open many another question ('what sign do I follow to the station', 'how
 * do you think we can fix this', 'what drives you crazy about it', "what's your dream car"), and those are left to the
 * rest of the reader. Nor is a word alone enough ('sign here', "I'm an introvert myself"): the clause must ask.
 */
const ASKS: Readonly<Record<NatureAsk, readonly string[]>> = {
  sign: [
    `${YOUR} ${SIGN_KIND}(?:signs?|zodiac|horoscope|year|animal|year animal|animal year|birth animal|birth year|birthyear|year of birth|date of birth|birthday|birth date|birthdate|element)`,
    `(?:what|which|whats|what s) ${SIGN_KIND}(?:sign|animal|zodiac|year|element)(?: (?:animal|sign))? (?:${ARE_YOU}|is yours|do you have|(?:were|was) ${YOU} born(?: in| under)?|you were born(?: in| under)?)`,
    `(?:when|whens) (?:(?:were|was|are|r) ${YOU} born|you were born)`,
    `(?:do|are) ${YOU}(?: ever)?(?: (?:read|follow|check|keep|know|like|into|believe in|go by|go in for|interested in))? (?:your |the )?(?:horoscopes?|astrology|zodiac|star signs?|birth signs?|chinese calendar|lunar calendar)`,
    `(?:${ARE_YOU}|born in|were ${YOU}|you were)(?: (?:a|an|the|born|in|under))* year of the ${ANIMAL}(?: (?:baby|child|kid|person))?`,
    `${ARE_YOU} (?:a|an) (?:(?:wood|fire|earth|metal|water) ${ANIMAL}|${ANIMAL} or (?:(?:a|an) )?${ANIMAL})`,
  ],
  drive: [
    `what(?: s| is)?(?: (?:it|that|really|truly|actually|else))* (?:drives|driving|motivates|motivating|moves|inspires|pushes) ${YOU}(?: (?:on|forward))?${MOST}${MORNING}`,
    `what (?:gets|makes|has) ${YOU} (?:up|going|out of bed|get up|get out of bed|getting up)${MORNING}`,
    `why do ${YOU}(?: even)? (?:get up|get out of bed|do what you do)${MORNING}`,
    `what makes ${YOU} tick`,
    `what keeps ${YOU} going${MORNING}`,
    `what (?:really |truly )?matters(?: more)?${MOST} to ${YOU}${MOST}`,
    `what(?: s| is) (?:really |most |more )?important to ${YOU}${MOST}`,
    `what do ${YOU} (?:really |truly |actually )?(?:care about|live for|believe in|value|hope for|strive for|stand for|want (?:from|out of|in) life|want out of it all)${MOST}`,
    `${YOUR} (?:(?:biggest|real|main|big|true|one|own) )*(?:motivations?|motives?|drives?|dreams?|goals?|ambitions?|passions?|purpose|calling)(?: in life)?`,
    `(?:do ${YOU} have|have ${YOU} got|you got)(?: (?:any|a|big))* (?:dreams?|goals?|ambitions?)(?: in life)?`,
    `what (?:do ${YOU} dream (?:of|about)|${ARE_YOU} (?:most )?passionate about)`,
  ],
  mind: [
    `what ${ARE_YOU}(?: (?:really|actually|truly|honestly|generally|usually))* like(?: (?:as a person|as a friend|inside|on the inside|deep down|underneath))?`,
    `how (?:do ${YOU}|you)(?: (?:usually|generally|really|actually))? think(?: about things| things through)?`,
    'how does (?:your|ur) (?:mind|head|brain) work',
    'how (?:your|ur) (?:mind|head|brain) works',
    `${YOUR} (?:(?:own|personality|character) )*(?:personality|temperament|disposition|nature|character|type|mind)(?: (?:like|is like))?`,
    `(?:what|which|whats|what s)(?: (?:kind|sort|type) of)? (?:(?:personality|character|mind) )*(?:type|person|personality|character|temperament|mind) (?:${ARE_YOU}|do you have|(?:would )?you say you are)`,
    `(?:${ARE_YOU}|would you (?:say you are|say you re|call yourself)) ${A_BIT}${TURNED}(?: or(?: (?:not|${A_BIT}${TURNED})))?`,
    `${TURNED} (?:or ${A_BIT}${TURNED}|are you|aren t you)`,
    `${ARE_YOU} (?:an? )?[ei][ns][ft][jp]`,
    `${YOUR} (?:(?:personality|four|4) )*(?:letters?|letter (?:type|code))`,
    `(?:what|which)(?: four)? letters ${ARE_YOU}`,
    'describe yourself(?: to me)?(?: in (?:a|one|two|three|a few|five) (?:words?|sentences?|lines?))?',
    'do you have(?: (?:a|any|much|much of a))* personality',
    `how would (?:your|ur) (?:friends?|mates?|family|people) describe ${YOU}`,
    `what(?: s| is) it like (?:to be|being) ${YOU}`,
    `what makes ${YOU} you`,
  ],
}
/** The asks a clause makes only when it is nothing else, but for a small word before it: 'so, year of the rat?', 'star sign?'. */
const ASKS_ALONE: Readonly<Partial<Record<NatureAsk, string>>> = {
  sign: `(?:(?:so|and|the|a|let me guess|i bet|i guess) )*(?:year of the ${ANIMAL}(?: (?:baby|child|kid|person))?|(?:star|birth|zodiac|chinese) sign)`,
}
export const NATURE_ASK_RES: readonly (readonly [NatureAsk, RegExp])[] = Object.freeze(
  (['sign', 'drive', 'mind'] as const).map((ask) => [ask, new RegExp(`(?:${ASKS_ALONE[ask] ? `^ ${ASKS_ALONE[ask]}|` : ''} (?:${ASKS[ask].join('|')}))${TRAIL} $`)] as const),
)

/**
 * The nature ask in a line, or null. `parts` are its clauses, and the line whole where a comma falls inside an ask
 * ('so, what drives you'; 'an introvert, are you'), each in padded normal form.
 */
export function natureAsk(...parts: readonly string[]): NatureAsk | null {
  for (const [ask, re] of NATURE_ASK_RES) if (parts.some((t) => re.test(t))) return ask
  return null
}

const article = (word: string): string => (/^[aeiou]/i.test(word) ? 'an' : 'a')
const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1)

/** What a person says of their birth year, by how much they keep the count; `year` is its name and `a` its article. */
const YEAR_SAID: readonly (readonly ((year: string, a: string) => string)[])[] = Object.freeze([
  Object.freeze([
    (year: string) => `${year}, on paper. I don't read much into it.`,
    (year: string) => `They say ${year}. My work tells me more than a calendar does.`,
    (year: string) => `${year}, for what it's worth. The rest is up to me.`,
  ]),
  Object.freeze([
    (year: string) => `${year}, if you go by the old calendar.`,
    (year: string, a: string) => `${cap(a)} ${year} year, they tell me. It comes up every New Year.`,
    (year: string) => `${year}. I think of it when the lanterns go up.`,
  ]),
  Object.freeze([
    (year: string, a: string) => `${cap(a)} ${year} year. My family made a feast of it.`,
    (year: string) => `${year}, and glad of it. We keep the old calendar at home.`,
    (year: string, a: string) => `Born in ${a} ${year} year. My grandmother was very pleased.`,
  ]),
])

/** How a mind's first faculty is said, turned outward and turned inward: one sentence each. */
const FIRST_SAID: Readonly<Record<Faculty, readonly [string, string]>> = Object.freeze({
  thinking: Object.freeze(["I talk a thing through until it's in order.", 'I work a thing through in my head before I say a word.'] as const),
  feeling: Object.freeze(['I read the room before anything else, people before plans.', 'I go by what sits right with me, and I keep it quiet.'] as const),
  sensation: Object.freeze(["I trust what's in front of me, hands on and eyes open.", 'I notice the small things and I keep them.'] as const),
  intuition: Object.freeze(['I see where a thing could go and I chase it.', 'I get a hunch and follow it down on my own.'] as const),
})
/** How a mind's second faculty is said: one sentence each. */
const SECOND_SAID: Readonly<Record<Faculty, string>> = Object.freeze({
  thinking: 'Then I check that the sums add up.',
  feeling: 'Then I ask who a plan is good for.',
  sensation: 'Then I check the facts on the ground.',
  intuition: 'Then I look at what a thing could turn into.',
})

/** What someone of `nature` says of how their mind goes: what comes first, then what helps it, a sentence each. */
export function mindLines(nature: Pick<Nature, 'levels'>): readonly [first: string, second: string] {
  const mind = mindOf(nature.levels)
  return [FIRST_SAID[mind.first][mind.outward ? 0 : 1], SECOND_SAID[mind.second]]
}

/** What a person with `nature` says when asked `ask`: three lines, each at most three sentences. */
export function natureLines(nature: Nature, ask: NatureAsk): string[] {
  if (ask === 'sign') {
    const year = yearName(nature.year)
    return YEAR_SAID[nature.keeps].map((say) => say(year, article(year)))
  }
  if (ask === 'mind') {
    const said = mindLines(nature).join(' ')
    return [said, `Since you ask. ${said}`, `${said} That's me, mostly.`]
  }
  const [a, b, c] = nature.drives.map((n) => DRIVES[n - 1].doing)
  return [
    `What gets me up? ${cap(a)}. ${cap(b)} comes a close second.`,
    `Mostly ${a}. After that, ${b}.`,
    `${cap(a)}, if I'm honest. Then ${b}, then ${c}.`,
  ]
}

/** The three leanings a manner can come from: the ones judges could tell apart in short generated passages. */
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

/** A person's manner: the one of company, warmth and nerve they lean on most; `tie` (a number of their own) settles equals. */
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

/**
 * What a line is for, as far as a manner goes: a greeting or an opener, talk about themselves and their work, a reply
 * to thanks, or a line they did not follow.
 */
export const MOMENTS = ['greet', 'self', 'thanks', 'other'] as const
export type Moment = (typeof MOMENTS)[number]

/** The short sentences each manner adds, written for each moment, none with a slot. */
export const MANNER_TAILS: Readonly<Record<MannerName, Readonly<Record<Moment, readonly string[]>>>> = Object.freeze({
  outgoing: Object.freeze({
    greet: Object.freeze(["There's nothing like a good chat.", 'I could talk all day, mind.', 'I do like company.']),
    self: Object.freeze(['Best part of it is the people.', 'I meet all sorts doing it.', 'Stop me if I go on.']),
    thanks: Object.freeze(["That's made my day.", 'I enjoyed that.']),
    other: Object.freeze(['Keep talking, though.', "Don't stop on my account."]),
  }),
  reserved: Object.freeze({
    greet: Object.freeze(["I'm not much of a talker.", 'I keep to myself, mostly.', "I'll leave the talking to you."]),
    self: Object.freeze(["That's about all of it.", 'Not much more to tell.', "That's it, really."]),
    thanks: Object.freeze(['Enough said.', 'No need for a speech.']),
    other: Object.freeze(["I'd rather listen.", 'Words were never my strong suit.']),
  }),
  warm: Object.freeze({
    greet: Object.freeze(["It's good to see you.", 'I hope the day has been kind to you.', 'Take all the time you need.']),
    self: Object.freeze(["It's nice of you to ask.", 'I like that it helps someone.', 'I try to do right by people.']),
    thanks: Object.freeze(['You only have to ask.', "You'd do the same."]),
    other: Object.freeze(["I'm still listening, mind.", "That's on me, not on you."]),
  }),
  frank: Object.freeze({
    greet: Object.freeze(["Speak plainly and we'll get on.", 'Say what you came to say.', "I don't do small talk well."]),
    self: Object.freeze(["That's the plain truth of it.", 'No point dressing it up.', 'Take it or leave it.']),
    thanks: Object.freeze(['No need to make a thing of it.', "I'd have said if it was trouble."]),
    other: Object.freeze(['Better to say so than nod along.', "I won't pretend I got that."]),
  }),
  steady: Object.freeze({
    greet: Object.freeze(['No rush.', 'Take your time.', "I'm in no hurry."]),
    self: Object.freeze(['One thing at a time.', 'It gets done.', 'Slow and sure does it.']),
    thanks: Object.freeze(["It's all in a day.", 'Steady as she goes.']),
    other: Object.freeze(["We'll get there.", "It'll come to me."]),
  }),
  sensitive: Object.freeze({
    greet: Object.freeze(["Don't mind my nerves.", 'I still jump at every horn.', 'It helps to talk.']),
    self: Object.freeze(['I only hope it holds.', 'I check it all twice.', 'I do worry about getting it right.']),
    thanks: Object.freeze(["That's a relief.", "I was worried I'd got it wrong."]),
    other: Object.freeze(['Sorry, my mind was elsewhere.', "I hope that wasn't important."]),
  }),
})

/** The most sentences and characters a line may have once a manner has added to it (talkLines.ts holds every line to these). */
export const MANNER_SENTENCES = 3
export const MANNER_CHARS = 240
/** The fewest words a line may have left once a reserved person has shortened it: 'Hm.' alone answers nobody. */
export const RESERVED_WORDS = 3
/**
 * Where the added sentences are numbered from in a conversation's `said` set: MANNER_SAID, then eight to a moment.
 * It is far above the ids talkLines.ts lineFor keeps for its lines in the same set.
 */
export const MANNER_SAID = 4096

/** A line's sentences, each with its closing mark (read without a lookbehind, which Safari before 16.4 cannot parse). */
export function sentences(line: string): string[] {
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

/** A closing sentence a reserved person still says: it holds a slot, names Sloane, or says what to ask or do next. */
const KEPT_LAST = /\{|\bSloane\b|\b[Aa]sk\b|\b[Tt]ry me\b|^(?:Give|Say) it\b/

/**
 * Whether a manner that leans `far` shows on the line numbered `salt`: on `far` lines in four, by a fixed mix of the
 * number, so the same person on the same turn always answers the same.
 */
export const mannerShows = (far: number, salt: number): boolean => (mix(salt | 0) & 3) < far

/**
 * `template` (a line before its slots are filled) as a person of the manner `name` says it at `moment` when the
 * manner shows. A reserved person says less where they can: they leave out the last sentence, unless it is the only
 * one, tells the player something they need (KEPT_LAST) or would leave fewer than RESERVED_WORDS words. Failing that
 * they do as anyone else does, and add one of their manner's sentences for the moment: the one numbered `pick`, or the
 * next the conversation has not heard yet (`said`, which this records it in; once all are said, none is added). A line
 * that ends in a question takes none, since that hands the player their turn, nor one that would run past
 * MANNER_SENTENCES sentences or MANNER_CHARS characters. Otherwise the line is as it was.
 */
export function inManner(template: string, name: MannerName, moment: Moment, pick: number, said?: Set<number>): string {
  const parts = sentences(template)
  if (name === 'reserved' && parts.length > 1 && !KEPT_LAST.test(parts[parts.length - 1])) {
    const less = parts.slice(0, -1).join(' ')
    if (less.split(' ').length >= RESERVED_WORDS) return less
  }
  if (parts.length >= MANNER_SENTENCES || /\?\s*$/.test(template)) return template
  const tails = MANNER_TAILS[name][moment]
  const from = Number.isFinite(pick) ? Math.abs(Math.floor(pick)) % tails.length : 0
  for (let k = 0; k < tails.length; k++) {
    const i = (from + k) % tails.length
    const id = MANNER_SAID + 8 * MOMENTS.indexOf(moment) + i
    if (said?.has(id)) continue
    const line = `${template} ${tails[i]}`
    if (line.length > MANNER_CHARS) return template
    said?.add(id)
    return line
  }
  return template
}

/**
 * A line as a person of `manner` says it at `moment` on the line numbered `salt` (a number of their own mixed with the
 * turn): in their manner (inManner) when it shows on that line (mannerShows), else as it was.
 */
export function mannered(template: string, manner: Manner, moment: Moment, salt: number, said?: Set<number>): string {
  return mannerShows(manner.far, salt) ? inManner(template, manner.name, moment, mix((salt | 0) ^ 0x2545f491) >>> 4, said) : template
}

/** What a model is told of who it speaks as: 'By nature you are very outgoing, frank and a bit careful.' (the three strongest leanings). */
export function natureFrame(nature: Nature): string {
  const [a, b, c] = natureWords(nature.levels)
  return `By nature you are ${a}, ${b} and ${c}.`
}

/** How a person's keeping of the count is put to a model, by `keeps`. */
const KEEPS_TOLD: readonly string[] = Object.freeze(['a custom you make little of', 'a custom you keep lightly', 'a custom you hold dear'])

/**
 * What else a model is told of them: their year, how they keep it and that it is no reason for anything (a model has
 * read what each animal is said to be like, and the city holds that a year explains nobody), their mind, what moves
 * them.
 */
export function natureFact(nature: Nature): string {
  const mind = mindOf(nature.levels)
  const year = yearName(nature.year)
  const [a, b] = nature.drives.map((n) => DRIVES[n - 1].aim)
  return `Born in ${article(year)} ${year} year, ${KEEPS_TOLD[nature.keeps]}; it explains nothing about you. Your mind turns ${mind.outward ? 'outward' : 'inward'}, ${mind.first} first. What moves you: ${a}, then ${b}.`
}

/** The most characters natureTold gives, for any nature. */
export const NATURE_TOLD_MAX = 280

/** The one line of a model's prompt that says who it speaks as: natureFrame, then natureFact. */
export const natureTold = (nature: Nature): string => `${natureFrame(nature)} ${natureFact(nature)}`
