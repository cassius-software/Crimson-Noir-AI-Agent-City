// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It gives every person of the city a nature: who they are apart from what they can do. A
 * nature is five leanings, and three readings of the person that fans of older systems of character will know.
 * - The five leanings (TRAITS) are the engine: company (reserved or outgoing), warmth (frank or warm), order
 *   (easygoing or careful), curiosity (practical or curious) and nerve (sensitive or steady). They are the five broad
 *   traits that a century of personality research keeps finding, under plain words of this city's own. Each is a
 *   level of 1 to 3 one way or the other and never the dead middle: most people lean only a little (five in eight),
 *   some plainly (five in sixteen), a few strongly (one in sixteen), as scores do in life.
 * - Mind is the reading in Carl Jung's terms of 1921: turned outward or inward, and which two of his four faculties
 *   (thinking, feeling, sensation, intuition) come first and second; one of them judges and the other perceives, as
 *   he held. It is read off the leanings, as the studies say it can be: company gives the turn, warmth the judging
 *   faculty, curiosity the perceiving one. Which of the two leads follows the convention later writers hung on order;
 *   no study has borne that order out, so nothing in the city depends on it. The four letters after it are the
 *   shorthand many readers know, one letter a leaning.
 * - Drives is the reading in nine motives, three to each of three centres (gut, heart, head). A person has one from
 *   each centre, the strongest first. Each drive pulls on the leanings as the published comparisons of the nine-point
 *   tradition with the five traits found (DRIVES.votes), so a person's drives agree with how they act.
 * - Year is their birth year's place in the sixty-year count of the Chinese calendar: one of twelve animals from the
 *   year's branch and one of five phases from its stem, reckoned as the tradition reckons them. It is drawn apart
 *   from the leanings and never touches them: no study has found that a year makes a character, and the tests hold
 *   the two independent. What differs between people is how much they keep the count (keeps), which is a custom.
 * A person of the crowd has the nature their row gives (natureOf), the same on every visit and every device, and
 * nothing is stored. An agent of the player's own has the nature their name gives (natureOfName) until the player
 * sets one (parseNature, validateNature; 08_Swarm/roster.ts keeps it). Sloane's is SLOANE_NATURE. A nature shades how
 * a person talks (08_Swarm/natureTalk.ts); it never decides what anyone may do, and nothing here reads, scores or
 * types the player. Pure: no DOM, no engine, no clock, no randomness, and nothing here throws.
 * What breaks if it is removed? Everyone in the city is a number with two skills again: nobody has a manner, a mind,
 * a motive or a birth year to be asked about, and the roster's agents cannot be given one.
 */
import { mix } from '../03_Spawn_Agents/skills.ts'

/** The five leanings, in the order every list of levels keeps. */
export const TRAITS = ['company', 'warmth', 'order', 'curiosity', 'nerve'] as const
export type Trait = (typeof TRAITS)[number]

/** How far a person leans: 1 a little, 2 plainly, 3 strongly; the sign says which way. Never 0. */
export const LEVELS = Object.freeze([-3, -2, -1, 1, 2, 3] as const)
export type Level = (typeof LEVELS)[number]
export type Levels = readonly [Level, Level, Level, Level, Level]

/** A leaning's name on a dial, and the plain word for each side of it. */
export interface Pole {
  readonly dial: string
  readonly low: string
  readonly high: string
}
export const POLES: Readonly<Record<Trait, Pole>> = Object.freeze({
  company: Object.freeze({ dial: 'Company', low: 'reserved', high: 'outgoing' }),
  warmth: Object.freeze({ dial: 'Warmth', low: 'frank', high: 'warm' }),
  order: Object.freeze({ dial: 'Order', low: 'easygoing', high: 'careful' }),
  curiosity: Object.freeze({ dial: 'Curiosity', low: 'practical', high: 'curious' }),
  nerve: Object.freeze({ dial: 'Nerve', low: 'sensitive', high: 'steady' }),
})

export const isLevel = (v: unknown): v is Level => typeof v === 'number' && (LEVELS as readonly number[]).includes(v)

/** Five levels as kept, or null. */
export function validateLevels(raw: unknown): Levels | null {
  if (!Array.isArray(raw) || raw.length !== TRAITS.length || !raw.every(isLevel)) return null
  return Object.freeze([raw[0], raw[1], raw[2], raw[3], raw[4]]) as Levels
}

/** The word a level is said with: 'a bit reserved', 'outgoing', 'very warm'. */
export function traitWord(trait: Trait, level: Level): string {
  const side = level > 0 ? POLES[trait].high : POLES[trait].low
  const far = Math.abs(level)
  return far === 1 ? `a bit ${side}` : far === 3 ? `very ${side}` : side
}

/** A person's five words, the strongest leaning first (ties in the order of TRAITS). */
export function natureWords(levels: Levels): string[] {
  return TRAITS.map((t, i) => ({ t, i, far: Math.abs(levels[i]) }))
    .sort((a, b) => b.far - a.far || a.i - b.i)
    .map(({ t, i }) => traitWord(t, levels[i]))
}

/** The short line for a card: the two strongest leanings, 'Very outgoing, careful'. */
export function natureLine(levels: Levels): string {
  const line = natureWords(levels).slice(0, 2).join(', ')
  return line.charAt(0).toUpperCase() + line.slice(1)
}

/** Jung's four faculties: thinking and feeling judge, sensation and intuition perceive. */
export const FACULTIES = ['thinking', 'feeling', 'sensation', 'intuition'] as const
export type Faculty = (typeof FACULTIES)[number]

/** A person's mind in Jung's terms: the turn, the two faculties in order, and the four-letter shorthand. */
export interface Mind {
  readonly outward: boolean
  readonly first: Faculty
  readonly second: Faculty
  readonly letters: string
}

/**
 * The mind a set of leanings reads as. Outward with company; feeling with warmth and thinking without; intuition
 * with curiosity and sensation without. The judging faculty leads for an outward, careful person and for an inward,
 * easygoing one, and the perceiving faculty for the other two: the convention of the sixteen-fold scheme, kept so the
 * letters and the faculties agree as its readers expect.
 */
export function mindOf(levels: Levels): Mind {
  const outward = levels[0] > 0
  const judging: Faculty = levels[1] > 0 ? 'feeling' : 'thinking'
  const perceiving: Faculty = levels[3] > 0 ? 'intuition' : 'sensation'
  const settled = levels[2] > 0
  const judgingFirst = outward === settled
  const letters = `${outward ? 'E' : 'I'}${levels[3] > 0 ? 'N' : 'S'}${levels[1] > 0 ? 'F' : 'T'}${settled ? 'J' : 'P'}`
  return Object.freeze({ outward, first: judgingFirst ? judging : perceiving, second: judgingFirst ? perceiving : judging, letters })
}

/** The sixteen shorthands, in a fixed order. */
export const MIND_LETTERS: readonly string[] = Object.freeze(
  ['E', 'I'].flatMap((a) => ['N', 'S'].flatMap((b) => ['F', 'T'].flatMap((c) => ['J', 'P'].map((d) => `${a}${b}${c}${d}`)))),
)

/** A mind in one line: 'inward · intuition first, thinking second (INTJ)'. */
export function mindLine(mind: Mind): string {
  return `${mind.outward ? 'outward' : 'inward'} · ${mind.first} first, ${mind.second} second (${mind.letters})`
}

/** `levels` turned to read as the mind `letters` names: the four leanings change side where they must and keep how far they lean. */
export function withMind(levels: Levels, letters: string): Levels | null {
  const s = String(letters ?? '').trim().toUpperCase()
  if (!MIND_LETTERS.includes(s)) return null
  const side = (level: Level, up: boolean): Level => (Math.abs(level) * (up ? 1 : -1)) as Level
  return Object.freeze([side(levels[0], s[0] === 'E'), side(levels[1], s[2] === 'F'), side(levels[2], s[3] === 'J'), side(levels[3], s[1] === 'N'), levels[4]]) as Levels
}

/** The three centres a drive belongs to. */
export const CENTRES = ['gut', 'heart', 'head'] as const
export type Centre = (typeof CENTRES)[number]

/**
 * One of the nine drives. `aim` is what the drive is for ('to understand'), `doing` the same as the person would say
 * it of themselves ('understanding how things work'). `votes` is how the published comparisons found people of that
 * point to stand on each of the five traits: of nine studies in the one systematic review of the field, how many
 * found them higher (a positive count) or lower (a negative one), in the order of TRAITS, with nerve counted as the
 * reverse of the review's fifth trait; 0 where fewer than five agreed. `pull` is those votes as a direction of length
 * 100, so no drive outweighs another by how many traits it touches.
 */
export interface Drive {
  readonly n: number
  readonly centre: Centre
  readonly aim: string
  readonly doing: string
  readonly votes: readonly [number, number, number, number, number]
  readonly pull: readonly [number, number, number, number, number]
}

const drive = (n: number, centre: Centre, aim: string, doing: string, votes: readonly [number, number, number, number, number]): Drive => {
  const length = Math.hypot(...votes)
  const pull = votes.map((v) => Math.round((100 * v) / length) + 0) as [number, number, number, number, number]
  return Object.freeze({ n, centre, aim, doing, votes: Object.freeze([...votes]) as Drive['votes'], pull: Object.freeze(pull) as Drive['pull'] })
}

/** The nine drives by number (DRIVES[0] is drive 1). */
export const DRIVES: readonly Drive[] = Object.freeze([
  drive(1, 'gut', 'to set things right', 'setting things right', [0, 0, 9, 0, 0]),
  drive(2, 'heart', 'to be needed', 'being needed', [9, 7, 0, 0, 0]),
  drive(3, 'heart', 'to get ahead', 'getting ahead', [6, -5, 5, 0, 0]),
  drive(4, 'heart', 'to stay true to oneself', 'staying true to myself', [0, 0, -6, 6, -8]),
  drive(5, 'head', 'to understand', 'understanding how things work', [-9, 0, 0, 0, 0]),
  drive(6, 'head', 'to know where one stands', 'knowing where I stand', [-6, 0, 0, -5, -8]),
  drive(7, 'head', 'to try everything once', 'trying everything once', [9, 0, -6, 9, 0]),
  drive(8, 'gut', 'to hold one\'s own', 'holding my own', [8, -9, 0, 0, 6]),
  drive(9, 'gut', 'to keep the peace', 'keeping the peace', [0, 9, 0, 0, 0]),
])

/** The drives of a centre, by number. */
export const centreDrives = (centre: Centre): number[] => DRIVES.filter((d) => d.centre === centre).map((d) => d.n)

/** How strongly drive `n` pulls on a person of these leanings (whole numbers, so two devices never disagree). */
export function driveScore(levels: Levels, n: number): number {
  const d = DRIVES[n - 1]
  if (!d) return Number.NEGATIVE_INFINITY
  return d.pull.reduce((s, w, i) => s + w * levels[i], 0)
}

export type Drives = readonly [number, number, number]

/**
 * A person's three drives: the strongest of each centre, then those three with the strongest first. `tie` settles
 * equal scores the same way every time (any whole number; a person's own, so ties do not all fall one way).
 */
export function drivesOf(levels: Levels, tie: number = 0): Drives {
  const t = Number.isFinite(tie) ? Math.abs(Math.floor(tie)) : 0
  const before = (a: number, b: number): number => driveScore(levels, b) - driveScore(levels, a) || ((a + t) % 9) - ((b + t) % 9)
  const leads = CENTRES.map((c) => centreDrives(c).sort(before)[0])
  return Object.freeze(leads.sort(before)) as unknown as Drives
}

/** Three drives as kept (one from each centre, by number), or null. */
export function validateDrives(raw: unknown): Drives | null {
  if (!Array.isArray(raw) || raw.length !== 3 || !raw.every((n) => Number.isInteger(n) && n >= 1 && n <= 9)) return null
  const centres = new Set((raw as number[]).map((n) => DRIVES[n - 1].centre))
  return centres.size === 3 ? (Object.freeze([raw[0], raw[1], raw[2]]) as unknown as Drives) : null
}

/** Drives in one line: '5 · 1 · 4: to understand, to set things right, to stay true to oneself'. */
export function drivesLine(drives: Drives): string {
  return `${drives.join(' · ')}: ${drives.map((n) => DRIVES[n - 1].aim).join(', ')}`
}

/**
 * The twelve animals in the order of the twelve branches, and the five phases in the order of the ten stems (two
 * stems to a phase). The eighth animal's Chinese name covers sheep and goat alike; it is written Goat here.
 */
export const ANIMALS: readonly string[] = Object.freeze(['Rat', 'Ox', 'Tiger', 'Rabbit', 'Dragon', 'Snake', 'Horse', 'Goat', 'Monkey', 'Rooster', 'Dog', 'Pig'])
export const PHASES: readonly string[] = Object.freeze(['Wood', 'Fire', 'Earth', 'Metal', 'Water'])
/** The years in the count: stem and branch step together, so sixty of their pairs occur and the other sixty never do. */
export const YEARS = 60

/**
 * The place in the sixty-year count of the year that begins in common-era year `year`, 0 (the Wood Rat year, the
 * first of the count: 1984) to 59 (the Water Pig year: 2043). The count's year turns on the first day of the first
 * month of the Chinese calendar (late January to mid February), so a day before that belongs to the year before;
 * this takes a year as a whole and leaves the day to the caller. −1 for anything that is not a whole year.
 */
export function yearPlace(year: number): number {
  if (!Number.isInteger(year)) return -1
  return (((year - 4) % YEARS) + YEARS) % YEARS
}

const inCount = (place: unknown): place is number => typeof place === 'number' && Number.isInteger(place) && place >= 0 && place < YEARS

/** The animal of a place in the count ('' for none). */
export const yearAnimal = (place: number): string => (inCount(place) ? ANIMALS[place % 12] : '')
/** The phase of a place in the count ('' for none): from the stem, two years to a phase. */
export const yearPhase = (place: number): string => (inCount(place) ? PHASES[(place % 10) >> 1] : '')
/** A place in the count by name: 'Fire Horse' ('' for none). */
export const yearName = (place: number): string => (inCount(place) ? `${yearPhase(place)} ${yearAnimal(place)}` : '')

/** The place in the count of the year of that phase and animal (any case), or −1: every animal has one year of each phase. */
export function yearNamed(phase: string, animal: string): number {
  const p = PHASES.findIndex((x) => x.toLowerCase() === String(phase ?? '').trim().toLowerCase())
  const said = String(animal ?? '').trim().toLowerCase()
  const a = ANIMALS.findIndex((x) => x.toLowerCase() === said || (x === 'Goat' && said === 'sheep'))
  if (p < 0 || a < 0) return -1
  for (let place = a; place < YEARS; place += 12) if ((place % 10) >> 1 === p) return place
  return -1
}

/** How much a person makes of the count: 0 not much, 1 lightly, 2 keenly. */
export type Keeps = 0 | 1 | 2
export const KEEPS_WORDS: readonly string[] = Object.freeze(['makes little of the count', 'keeps the count lightly', 'keeps the count keenly'])

/** Who a person is, apart from what they can do. */
export interface Nature {
  readonly levels: Levels
  readonly drives: Drives
  /** Their birth year's place in the sixty-year count, 0 to 59. */
  readonly year: number
  readonly keeps: Keeps
}

const pop5 = (v: number): number => (v & 1) + ((v >>> 1) & 1) + ((v >>> 2) & 1) + ((v >>> 3) & 1) + ((v >>> 4) & 1)

/** The nature a 32-bit seed gives: five levels from five bits each (how many are set), then the year, the keeping and the tie from a second word. */
function natureOfSeed(seed: number): Nature {
  const h = mix(seed)
  const levels = Object.freeze(TRAITS.map((_, t) => LEVELS[pop5((h >>> (5 * t)) & 31)])) as unknown as Levels
  const g = mix(h ^ 0x85ebca6b)
  const keeps = ([0, 1, 1, 2] as const)[(g >>> 8) & 3]
  return Object.freeze({ levels, drives: drivesOf(levels, g >>> 16), year: g % YEARS, keeps })
}

const ROW_SALT = 0x3c6ef372

/** The nature of crowd row `row`, the same on every visit and device; null for anything that is not a pedestrian's row. */
export function natureOf(row: number): Nature | null {
  if (!(Number.isInteger(row) && row > 0)) return null
  return natureOfSeed(Math.imul(row, 0x9e3779b1) ^ ROW_SALT)
}

/** The nature a name gives (any case, so a rename that only changes capitals keeps it): what a roster agent has until the player sets one. */
export function natureOfName(name: string): Nature {
  let h = 0x811c9dc5
  for (const ch of String(name ?? '').trim().toLowerCase()) h = Math.imul(h ^ (ch.codePointAt(0) ?? 0), 0x01000193)
  return natureOfSeed(h ^ 0x27d4eb2f)
}

/**
 * Sloane's own nature: warm, very careful, very steady, curious, and a little more outgoing than not. It is fixed, so
 * she is the same concierge on every visit; her year and her drives follow from her name and her leanings as anyone's.
 */
export const SLOANE_NATURE: Nature = (() => {
  const named = natureOfName('Sloane')
  const levels = Object.freeze([1, 2, 3, 2, 3]) as unknown as Levels
  return Object.freeze({ levels, drives: drivesOf(levels, 0), year: named.year, keeps: 1 as Keeps })
})()

/** A nature as kept, or null: five levels, three drives of three centres, a place in the count, a keeping. */
export function validateNature(raw: unknown): Nature | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null
  const r = raw as Record<string, unknown>
  const levels = validateLevels(r.levels)
  const drives = validateDrives(r.drives)
  if (!levels || !drives || !inCount(r.year) || !(r.keeps === 0 || r.keeps === 1 || r.keeps === 2)) return null
  return Object.freeze({ levels, drives, year: r.year, keeps: r.keeps })
}

/**
 * `nature` with one thing changed, as a card's dials change it. Each returns a valid nature, or `nature` itself when
 * what was asked is not one (a level that is not a level, letters that name no mind, a drive that is not a drive).
 * A changed leaning or mind lets the drives follow the leanings again, as the console's words do; a drive set by
 * hand stays until the next such change.
 */
export function withLevel(nature: Nature, trait: number, level: number): Nature {
  if (!(Number.isInteger(trait) && trait >= 0 && trait < TRAITS.length) || !isLevel(level)) return nature
  const levels = Object.freeze(nature.levels.map((v, i) => (i === trait ? level : v))) as unknown as Levels
  return Object.freeze({ ...nature, levels, drives: drivesOf(levels, 0) })
}

/** `nature` read as the mind `letters` name (withMind), the drives following. */
export function withMindOf(nature: Nature, letters: string): Nature {
  const levels = withMind(nature.levels, letters)
  return levels ? Object.freeze({ ...nature, levels, drives: drivesOf(levels, 0) }) : nature
}

/** `nature` with drive `n` in the place of the drive of its centre: the order of the three centres is kept. */
export function withDrive(nature: Nature, n: number): Nature {
  const d = DRIVES[n - 1]
  if (!Number.isInteger(n) || !d) return nature
  return Object.freeze({ ...nature, drives: Object.freeze(nature.drives.map((m) => (DRIVES[m - 1].centre === d.centre ? n : m))) as unknown as Drives })
}

/** `nature` with the drive of `centre` first, the other two in the order they had. */
export function withLead(nature: Nature, centre: Centre): Nature {
  const lead = nature.drives.find((n) => DRIVES[n - 1].centre === centre)
  if (lead === undefined) return nature
  return Object.freeze({ ...nature, drives: Object.freeze([lead, ...nature.drives.filter((n) => n !== lead)]) as unknown as Drives })
}

/** `nature` born in the year at `place` of the count, or keeping the count as `keeps`. */
export function withYear(nature: Nature, place: number): Nature {
  return inCount(place) ? Object.freeze({ ...nature, year: place }) : nature
}
export function withKeeps(nature: Nature, keeps: number): Nature {
  return keeps === 0 || keeps === 1 || keeps === 2 ? Object.freeze({ ...nature, keeps }) : nature
}

/** A nature as the console and a card show it: four lines. */
export function describeNature(nature: Nature): string[] {
  return [
    `nature ${natureWords(nature.levels).join(', ')}`,
    `mind   ${mindLine(mindOf(nature.levels))}`,
    `drives ${drivesLine(nature.drives)}`,
    `year   ${yearName(nature.year)} (${KEEPS_WORDS[nature.keeps]})`,
  ]
}

const SIDE_WORDS = new Map<string, readonly [number, 1 | -1]>(TRAITS.flatMap((t, i) => [[POLES[t].low, [i, -1]] as const, [POLES[t].high, [i, 1]] as const]))

/**
 * `base` changed as `text` asks, or a line saying what was not understood. The words, in any order, separated by
 * commas, spaces or 'and': a leaning by its word, plain, after 'a bit' or after 'very' ('very outgoing, a bit frank'); a mind
 * by its four letters ('INTJ': the four leanings change side as they must and keep how far they lean); 'drives' and
 * three numbers, one from each centre ('drives 5 1 4'); 'year' with a phase and an animal ('year fire horse'); and
 * 'keeps' with 'keenly', 'lightly' or 'little'. Drives the text does not name follow the leanings again whenever a
 * leaning or the mind changes.
 */
export function parseNature(text: string, base: Nature): Nature | string {
  const words = String(text ?? '').toLowerCase().replace(/[,;·]+/g, ' ').split(/\s+/).filter((w) => w && w !== 'and')
  if (!words.length) return 'say what to change: a leaning (very outgoing), a mind (INTJ), drives 5 1 4, year fire horse, keeps keenly'
  const levels = [...base.levels] as Level[]
  let drives: Drives | null = null
  let year = base.year
  let keeps = base.keeps
  let leaned = false
  for (let i = 0; i < words.length; i++) {
    const w = words[i]
    let far = 2
    let at = i
    if (w === 'very') { far = 3; at = i + 1 } else if (w === 'a' && words[i + 1] === 'bit') { far = 1; at = i + 2 } else if (w === 'bit') { far = 1; at = i + 1 }
    const side = SIDE_WORDS.get(words[at] ?? '')
    if (side) { levels[side[0]] = (far * side[1]) as Level; leaned = true; i = at; continue }
    if (at !== i) return `after '${words.slice(i, at).join(' ')}' comes a leaning: ${[...SIDE_WORDS.keys()].join(', ')}`
    if (w === 'mind' && words[i + 1] !== undefined) { i++ }
    const letters = words[i].toUpperCase()
    if (MIND_LETTERS.includes(letters)) {
      const turned = withMind(levels as unknown as Levels, letters)!
      for (let k = 0; k < levels.length; k++) levels[k] = turned[k]
      leaned = true
      continue
    }
    if (w === 'mind') return `a mind is four letters, one of ${MIND_LETTERS.join(' ')}`
    if (w === 'drives' || w === 'drive') {
      // Three numbers as three words ('5 1 4') or run together in one ('5-1-4', '514').
      const joined = /^[1-9][^0-9]*[1-9][^0-9]*[1-9]$/.test(words[i + 1] ?? '')
      const said = joined ? [...words[i + 1].replace(/[^0-9]/g, '')] : words.slice(i + 1, i + 4)
      const picked = validateDrives(said.map(Number))
      if (!picked) return `drives are three numbers, one from each centre: gut ${centreDrives('gut').join(' ')}, heart ${centreDrives('heart').join(' ')}, head ${centreDrives('head').join(' ')}`
      drives = picked
      i += joined ? 1 : 3
      continue
    }
    if (w === 'year') {
      const place = yearNamed(words[i + 1] ?? '', words[i + 2] ?? '')
      if (place < 0) return `a year is a phase and an animal: ${PHASES.join(', ')}; ${ANIMALS.join(', ')}`
      year = place
      i += 2
      continue
    }
    if (w === 'keeps') {
      const k = ['little', 'lightly', 'keenly'].indexOf(words[i + 1] ?? '')
      if (k < 0) return 'keeps is keenly, lightly or little'
      keeps = k as Keeps
      i++
      continue
    }
    return `not a word for a nature: '${w}'`
  }
  const kept = validateLevels(levels)
  if (!kept) return 'that leaves the leanings unusable'
  return Object.freeze({ levels: kept, drives: drives ?? (leaned ? drivesOf(kept, 0) : base.drives), year, keeps })
}
