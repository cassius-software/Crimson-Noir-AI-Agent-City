// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the evidence for how a nature is heard (natureTalk.ts): which lines ask a person
 * their sign, their mind or what drives them, and which do not; that the three answers to each are the person's own
 * (their year and how they keep it, the two faculties their mind leads with, their drives in order) and never name a
 * number, a letter code or a system; that a manner is the strongest of company, warmth and nerve, shows on as many
 * lines in four as the person leans, and is the same on every visit; and that the one line a model is told fits its
 * bound for every nature there is. That every answer and every mannered line is safe to say and to hear back is held
 * in talkLines.test.ts, beside the rules every other line is held to.
 * What breaks if it is removed? 'Sign here' could be read as a question about a birth year, an answer could recite a
 * code instead of a person, a manner could flicker between visits, and nothing would say so.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { normalise } from '../02_Define_The_Rules/conduct.ts'
import { DRIVES, LEVELS, MIND_LETTERS, SLOANE_NATURE, drivesOf, mindOf, natureOf, natureOfName, withMind, yearName, type Keeps, type Levels, type Nature } from './nature.ts'
import {
  MANNER_CHARS, MANNER_SENTENCES, MANNER_TAILS, MANNER_TRAITS, MANNERS, NATURE_ASK_RES, NATURE_ASKS, NATURE_TOLD_MAX, inManner, isNatureAsk, mannerOf,
  mannerShows, mannered, natureAsk, natureFact, natureFrame, natureLines, natureTold,
} from './natureTalk.ts'

/** A line as the intent reader hands it over: the screen's normal form, padded with a blank at both ends. */
const padded = (text: string): string => ` ${normalise(text)} `
const base = natureOfName('Mira')

test('the three asks: a person\'s sign, their mind and what drives them, each heard in the ways people put it', () => {
  assert.deepEqual(NATURE_ASKS, ['sign', 'mind', 'drive'])
  assert.deepEqual(NATURE_ASK_RES.map(([ask]) => ask), ['sign', 'drive', 'mind'], 'the order they are tried in')
  for (const ask of NATURE_ASKS) assert.equal(isNatureAsk(ask), true)
  for (const not of ['greet', 'who', '', null, 3]) assert.equal(isNatureAsk(not), false)
  const HEARD: Record<string, string[]> = {
    sign: [
      "What's your sign?", 'what is your zodiac', 'do you read your horoscope', 'What year were you born?', 'when were you born', 'which animal are you',
      "what's your birth year", 'are you a year of the dragon baby', 'Year of the Rat?', 'what is your star sign', 'tell me your animal year',
    ],
    mind: [
      'What are you like?', "what's your type", 'How do you think?', 'are you an introvert', 'an extrovert, are you?', 'tell me about your personality',
      'describe yourself', 'what kind of person are you', 'what is your temperament', 'how does your mind work',
    ],
    drive: [
      'What drives you?', 'what gets you up in the morning', 'What makes you tick?', 'what do you care about', 'what matters to you', 'what motivates you',
      'what do you live for', "what's your dream", 'what are your goals in life',
    ],
  }
  for (const [ask, lines] of Object.entries(HEARD)) for (const line of lines) assert.equal(natureAsk(padded(line)), ask, line)
  // Plain talk that only holds one of the words asks nothing: a bare 'sign' or 'type', a year, a drive somewhere.
  for (const line of [
    'sign here', 'type it in', 'there is a sign on the door', 'what type of work is that', 'I was born ready', 'nice year for it', 'drive me home',
    'the drive was long', 'I think so', 'never mind', 'mind the step', 'a dragon of a day', 'you look tired', '',
  ]) assert.equal(natureAsk(padded(line)), null, line)
  // No pattern looks behind or backtracks without bound: a long line of near misses is read at once.
  const long = padded(`${'what year were you '.repeat(400)}born`)
  const t0 = performance.now()
  for (let i = 0; i < 50; i++) natureAsk(long)
  assert.ok(performance.now() - t0 < 500, `${performance.now() - t0} ms`)
})

test('the answers are the person\'s own: their year as they keep it, the two faculties of their mind, their drives in order', () => {
  // The year: named in every line, and said three ways by how much they keep the count.
  for (const keeps of [0, 1, 2] as Keeps[]) {
    const lines = natureLines({ ...base, year: 42, keeps }, 'sign')
    assert.equal(lines.length, 3)
    for (const line of lines) assert.match(line, /Fire Horse/, line)
  }
  assert.deepEqual(natureLines({ ...base, year: 42, keeps: 0 }, 'sign'), [
    "Fire Horse, on paper. I don't read much into it.",
    'They say Fire Horse. My work tells me more than a calendar does.',
    "Fire Horse, for what it's worth. I make my own luck.",
  ])
  assert.deepEqual(natureLines({ ...base, year: 5, keeps: 2 }, 'sign'), [
    'An Earth Snake year. My family never let me forget it.',
    'Earth Snake, and glad of it. We keep the count at home.',
    'Born in an Earth Snake year. My grandmother had plans for that.',
  ])
  // Nobody says a year makes them who they are: no answer about the year claims a trait for it.
  for (let year = 0; year < 60; year++) {
    for (const keeps of [0, 1, 2] as Keeps[]) for (const line of natureLines({ ...base, year, keeps }, 'sign')) assert.doesNotMatch(line, /\b(?:so I am|that is why|which makes me|makes me)\b/i, line)
  }
  // The mind: the first faculty as they turn it, then the second; sixteen minds, sixteen different answers.
  const said = new Set<string>()
  for (const letters of MIND_LETTERS) {
    const levels = withMind(base.levels, letters) as Levels
    const [plain, asked, mostly] = natureLines({ ...base, levels }, 'mind')
    said.add(plain)
    assert.equal(asked, `Since you ask. ${plain}`)
    assert.equal(mostly, `${plain} That's me, mostly.`)
    assert.match(plain, / Then I /, letters)
    // A person speaks of how they are, never of a code or a system.
    for (const line of [plain, asked, mostly]) assert.doesNotMatch(line, new RegExp(`\\b(?:${MIND_LETTERS.join('|')})\\b|\\btype\\b|\\bintrovert|\\bextr[ao]vert`), line)
  }
  assert.equal(said.size, 16)
  assert.equal(natureLines({ ...base, levels: [-2, -1, 3, 1, 2] }, 'mind')[0], 'I get a hunch and follow it down on my own. Then I check that it adds up.')
  assert.equal(natureLines({ ...base, levels: [2, 1, -3, -1, 2] }, 'mind')[0], "I trust what's in front of me, hands on and eyes open. Then I ask who it's good for.")
  // The drives: in their order, in the words a person uses of themselves; never a number.
  assert.deepEqual(natureLines({ ...base, drives: [5, 1, 4] }, 'drive'), [
    'What gets me up? Understanding how things work. Setting things right comes a close second.',
    'Mostly understanding how things work. After that, setting things right.',
    "Understanding how things work, if I'm honest. Then setting things right, then staying true to myself.",
  ])
  for (const d of DRIVES) assert.ok(natureLines({ ...base, drives: [d.n, d.n === 1 ? 2 : 1, 5] as unknown as Nature['drives'] }, 'drive')[1].includes(d.doing), d.doing)
  for (const ask of NATURE_ASKS) for (const line of natureLines(base, ask)) assert.doesNotMatch(line, /\d/, line)
  // The same nature, the same answers.
  for (const ask of NATURE_ASKS) assert.deepEqual(natureLines(natureOf(77)!, ask), natureLines(natureOf(77)!, ask))
})

test('a manner is the strongest of company, warmth and nerve, and how far the person leans that way', () => {
  assert.deepEqual(MANNER_TRAITS, [0, 1, 4])
  assert.deepEqual(MANNERS, ['reserved', 'outgoing', 'frank', 'warm', 'sensitive', 'steady'])
  assert.deepEqual(Object.keys(MANNER_TAILS).sort(), ['frank', 'outgoing', 'sensitive', 'steady', 'warm'], 'a reserved person adds nothing: they say less')
  const of = (levels: Levels, tie = 0) => mannerOf({ ...base, levels }, tie)
  assert.deepEqual(of([3, 1, 2, 2, 1]), { name: 'outgoing', far: 3 })
  assert.deepEqual(of([-2, 1, 3, 3, 1]), { name: 'reserved', far: 2 }, 'order and curiosity, however strong, are not a manner')
  assert.deepEqual(of([1, -3, 1, 1, 2]), { name: 'frank', far: 3 })
  assert.deepEqual(of([1, 2, 1, 1, 1]), { name: 'warm', far: 2 })
  assert.deepEqual(of([1, 1, 1, 1, -2]), { name: 'sensitive', far: 2 })
  assert.deepEqual(of([-1, 2, 1, 1, 3]), { name: 'steady', far: 3 })
  assert.ok(Object.isFrozen(of([1, 1, 1, 1, 1])))
  // Equal leanings fall by the person's own number: the same way every time, and not the same way for everyone.
  const even: Levels = [2, -2, 1, 1, 2]
  assert.deepEqual(of(even, 7), of(even, 7))
  assert.deepEqual(new Set([0, 1, 2].map((t) => of(even, t).name)), new Set(['outgoing', 'frank', 'steady']))
  for (const odd of [Number.NaN, -4, 2.5, Number.POSITIVE_INFINITY]) assert.ok(MANNERS.includes(of(even, odd).name), String(odd))
  // For every nature there is, the manner is one of the six and no weaker than any of the three leanings.
  for (const a of LEVELS) for (const b of LEVELS) for (const e of LEVELS) {
    const m = of([a, b, 1, 1, e], 3)
    assert.ok(MANNERS.includes(m.name))
    assert.equal(m.far, Math.max(Math.abs(a), Math.abs(b), Math.abs(e)))
  }
  // In a crowd every manner is somebody's, and none is most people's.
  const count = new Map<string, number>()
  for (let row = 1; row <= 4096; row++) { const m = mannerOf(natureOf(row)!, row).name; count.set(m, (count.get(m) ?? 0) + 1) }
  for (const name of MANNERS) assert.ok((count.get(name) ?? 0) / 4096 > 0.1 && (count.get(name) ?? 0) / 4096 < 0.25, `${name}: ${count.get(name)}`)
})

test('a manner shows on one line in four for a slight leaning, two for a plain one and three for a strong one, the same on every visit', () => {
  for (const far of [1, 2, 3]) {
    let shown = 0
    for (let salt = 0; salt < 8192; salt++) if (mannerShows(far, salt)) shown++
    assert.ok(Math.abs(shown / 8192 - far / 4) < 0.02, `leaning ${far}: ${shown} of 8192`)
    for (const salt of [0, 1, 77, -5, 2 ** 31, 1.5]) assert.equal(mannerShows(far, salt), mannerShows(far, salt))
  }
  assert.equal(mannerShows(0, 5), false)
  for (let salt = 0; salt < 64; salt++) assert.equal(mannerShows(4, salt), true)
  // A line that shows for a slight leaning shows for a stronger one too: leaning further never hides the manner.
  for (let salt = 0; salt < 512; salt++) {
    if (mannerShows(1, salt)) assert.ok(mannerShows(2, salt))
    if (mannerShows(2, salt)) assert.ok(mannerShows(3, salt))
  }
})

test('inManner and mannered: a reserved person drops a closing sentence that holds no slot, anyone else adds one of their three, within three sentences and 240 characters', () => {
  assert.deepEqual([MANNER_SENTENCES, MANNER_CHARS], [3, 240])
  const line = 'Evening. I do {skill} mostly.'
  assert.equal(inManner(line, 'warm', 0), 'Evening. I do {skill} mostly. Look after yourself out there.')
  assert.equal(inManner(line, 'warm', 1), 'Evening. I do {skill} mostly. I mean that kindly.')
  assert.equal(inManner(line, 'warm', 5), 'Evening. I do {skill} mostly. Glad you stopped.', 'the pick wraps')
  assert.equal(inManner(line, 'steady', 0), 'Evening. I do {skill} mostly. No rush.')
  assert.equal(inManner(line, 'reserved', 0), line, 'the closing sentence holds a slot: nothing of what they do is lost')
  assert.equal(inManner('Evening. I do {skill} mostly. Ask away.', 'reserved', 0), 'Evening. I do {skill} mostly.')
  assert.equal(inManner('Evening.', 'reserved', 0), 'Evening.', 'one sentence is never dropped')
  assert.equal(inManner('One. Two! Three?', 'outgoing', 0), 'One. Two! Three?', 'three sentences are full')
  assert.equal(inManner('Is that so? Well.', 'frank', 2), 'Is that so? Well. Take it or leave it.')
  // 240 characters with the added sentence is room enough; 241 is not.
  const fits = `${'w'.repeat(240 - ' No rush.'.length - 1)}.`
  assert.equal(inManner(fits, 'steady', 0), `${fits} No rush.`)
  assert.equal(inManner(fits, 'steady', 0).length, 240)
  assert.equal(inManner(`w${fits}`, 'steady', 0), `w${fits}`, 'no room in 240 characters')
  for (const odd of [Number.NaN, -1, 2.9, Number.POSITIVE_INFINITY]) assert.ok(inManner(line, 'frank', odd).startsWith(line), String(odd))
  // mannered: as written when the manner does not show, in the manner when it does, and always the same for a number.
  const warm = { name: 'warm', far: 2 } as const
  let plain = 0
  const tails = new Set<string>()
  for (let salt = 0; salt < 400; salt++) {
    const said = mannered(line, warm, salt)
    assert.equal(said, mannered(line, warm, salt))
    if (said === line) { plain++; assert.equal(mannerShows(2, salt), false) } else {
      assert.ok(said.startsWith(`${line} `) && MANNER_TAILS.warm.includes(said.slice(line.length + 1)), said)
      tails.add(said)
    }
  }
  assert.ok(plain > 150 && plain < 250, `${plain} of 400 as written`)
  assert.equal(tails.size, 3, 'each of the three sentences is used')
})

test('what a model is told: three leanings in plain words, then the year and how they keep it, the mind and what moves them, in one line of at most 240 characters', () => {
  assert.equal(natureFrame(SLOANE_NATURE), 'By nature you are very careful, very steady and warm.')
  assert.equal(natureFact(SLOANE_NATURE), 'Born in a Fire Goat year; you keep that lightly. Your mind turns outward, feeling first. What moves you: to set things right, then to be needed.')
  assert.equal(natureTold(SLOANE_NATURE), `${natureFrame(SLOANE_NATURE)} ${natureFact(SLOANE_NATURE)}`)
  assert.equal(natureFact({ levels: [-2, -1, 3, 1, 2], drives: [5, 1, 4], year: 5, keeps: 2 }), 'Born in an Earth Snake year; you hold that dear. Your mind turns inward, intuition first. What moves you: to understand, then to set things right.')
  assert.equal(NATURE_TOLD_MAX, 240)
  // Every nature there is: 7,776 sets of leanings, their drives under every tie, the longest years, each keeping.
  const longYears = Array.from({ length: 60 }, (_, y) => y).sort((a, b) => yearName(b).length - yearName(a).length || a - b).slice(0, 3)
  let longest = 0
  for (const a of LEVELS) for (const b of LEVELS) for (const c of LEVELS) for (const d of LEVELS) for (const e of LEVELS) {
    const levels: Levels = [a, b, c, d, e]
    assert.match(natureFrame({ ...base, levels }), /^By nature you are (?:a bit |very )?[a-z]+, (?:a bit |very )?[a-z]+ and (?:a bit |very )?[a-z]+\.$/)
    for (let tie = 0; tie < 9; tie++) {
      const drives = drivesOf(levels, tie)
      for (const year of longYears) for (const keeps of [0, 1, 2] as Keeps[]) longest = Math.max(longest, natureTold({ levels, drives, year, keeps }).length)
    }
    // The line never carries a letter code or a number: a model is told a person, not a label.
    const told = natureTold({ ...base, levels, drives: drivesOf(levels, 0) })
    assert.doesNotMatch(told, /\d/)
    assert.ok(!told.includes(mindOf(levels).letters), told)
    assert.ok(!told.includes('\n'))
  }
  assert.ok(longest <= NATURE_TOLD_MAX && longest > 200, `the longest is ${longest}`)
})

test('the module is pure: no DOM, no engine, no clock, no randomness, no lookbehind, and it takes only the hash and the nature', () => {
  const text = readFileSync(fileURLToPath(new URL('./natureTalk.ts', import.meta.url)), 'utf8')
  assert.doesNotMatch(text, /from '(?:three|react)[^']*'|engine\.ts'|\bdocument\.|\bwindow\.|Date\.now|performance\.now|Math\.random|localStorage|fetch\(/)
  assert.ok(!text.includes('(?<=') && !text.includes('(?<!'), 'no lookbehind')
  assert.deepEqual([...text.matchAll(/^import (?:type )?\{[^}]*\} from '([^']+)'/gm)].map((m) => m[1]), ['../03_Spawn_Agents/skills.ts', './nature.ts'])
})
