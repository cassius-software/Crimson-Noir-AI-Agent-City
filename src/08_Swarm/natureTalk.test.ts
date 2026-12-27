// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the evidence for how a nature is heard (natureTalk.ts): which lines ask a person
 * their sign, their mind or what drives them, and which do not; that the three answers to each are the person's own
 * (their year and how they keep it, the two faculties their mind leads with, their drives in order), word for word,
 * and never name a number, a letter code or a system, nor give a year as the reason for anything; that a manner is the
 * strongest of company, warmth and nerve, shows on as many lines in four as the person leans, fits the moment, is said
 * once a conversation and is the same on every visit; and that the one line a model is told fits its bound for every
 * nature there is. That every answer and every mannered line is safe to say and to hear back is held in
 * talkLines.test.ts, beside the rules every other line is held to.
 * What breaks if it is removed? 'Which sign do I follow to the station?' could be answered with a birth year, an
 * answer could recite a code instead of a person, a manner could flicker between visits, and nothing would say so.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { normalise } from '../02_Define_The_Rules/conduct.ts'
import { DRIVES, LEVELS, MINDS, SLOANE_NATURE, drivesOf, mindLine, natureOf, natureOfName, withMind, yearName, type Keeps, type Levels, type Nature } from './nature.ts'
import {
  MANNER_CHARS, MANNER_SAID, MANNER_SENTENCES, MANNER_TAILS, MANNER_TRAITS, MANNERS, MOMENTS, NATURE_ASK_RES, NATURE_ASKS, NATURE_TOLD_MAX, RESERVED_WORDS,
  inManner, isNatureAsk, mannerOf, mannerShows, mannered, natureAsk, natureFact, natureFrame, natureLines, natureTold,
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
      "what's your birth year", 'are you a year of the dragon baby', 'Year of the Rat?', 'what is your star sign', 'tell me your animal year', 'whats ur sign',
      "what's your Chinese sign?", 'what Chinese year are you', 'which sign were you born under', 'when is your birthday', "what's your birthday",
      'are you a Fire Horse?', 'are you a tiger or a rabbit', 'do you believe in astrology', 'are you into astrology', 'what sign are you, if I may ask',
      "so, what's your sign then", 'what element are you', 'star sign?', 'were you born in the year of the horse', "what's your name and what's your sign",
    ],
    mind: [
      'What are you like?', "what's your type", 'How do you think?', 'are you an introvert', 'an extrovert, are you?', 'tell me about your personality',
      'describe yourself', 'what kind of person are you', 'what is your temperament', 'how does your mind work', 'what are you really like',
      "what's your mind like", 'are you shy?', 'are you outgoing or shy', 'introvert or extrovert?', 'what personality type are you', 'are you an INTJ?',
      'what are your four letters', 'how would you describe yourself', 'describe yourself in three words', 'how would your friends describe you',
      'tell me what you are like', 'are you more of a thinker or a feeler', "what's it like to be you",
    ],
    drive: [
      'What drives you?', 'what gets you up in the morning', 'What makes you tick?', 'what do you care about', 'what matters to you', 'what motivates you',
      'what do you live for', "what's your dream", 'what are your goals in life', 'why do you get up in the morning', 'what makes you get out of bed',
      'what keeps you going', "what's really driving you", 'what do you want out of life', 'what are your dreams?', 'what matters most to you',
      'what are you passionate about', 'do you have any goals', "tell me, what's your biggest dream",
    ],
  }
  /** As the intent reader asks: the line whole, then each of its clauses. */
  const asked = (line: string) => natureAsk(padded(line), ...line.split(/[.,;:!?]+/).map(padded))
  for (const [ask, lines] of Object.entries(HEARD)) for (const line of lines) assert.equal(asked(line), ask, line)
  // The same words open many another question, tell of the player, or stand on a wall: none of these asks who the person is.
  for (const line of [
    'sign here', 'type it in', 'there is a sign on the door', 'what type of work is that', 'I was born ready', 'nice year for it', 'drive me home',
    'the drive was long', 'I think so', 'never mind', 'mind the step', 'a dragon of a day', 'you look tired', '',
    'what sign do I follow to get to the harbour?', 'I lost my way, which sign do I follow?', 'which sign points to the station?', 'what sign language do you use?',
    'I like your sign, who painted it?', "what's on your sign", 'what does your sign say', 'how do I get to zodiac street?', 'is that your animal?', 'Happy year of the horse!',
    'are you a rat?', 'how do you think I get to the station from here?', 'how do you think we can fix this code?', 'how do you think this ends?', 'what are you like at Rust?',
    'what are you like with cars', "what's your type script experience?", "I'm a bit of an introvert myself", "I'm an introvert, any tips?", 'am I your type?', 'my friend is an extrovert',
    'I love your personality', "what's on your mind?", 'how was your drive?', 'how is your drive to work?', "what's your dream car?", 'is this your dream job?', 'your drives are full',
    'what drives you crazy about this job?', 'what gets you up to the roof?', 'what gets you up here', 'what moves you around the city, a car?', 'what matters to you in a code review',
    'what do you care about more, speed or safety', 'what drives you to work',
  ]) assert.equal(asked(line), null, line)
  // No pattern looks behind or backtracks without bound: a long line of near misses is read at once.
  for (const long of [`${'what year were you '.repeat(400)}born then so`, `${'what is your chinese lunar star '.repeat(300)}x`, `${'are you a bit of a kind of '.repeat(300)}x`, `what drives you${' in the morning every day'.repeat(300)} x`]) {
    const t0 = performance.now()
    for (let i = 0; i < 20; i++) natureAsk(padded(long))
    assert.ok(performance.now() - t0 < 500, `${Math.round(performance.now() - t0)} ms for ${long.slice(0, 40)}...`)
  }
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
    "Fire Horse, for what it's worth. The rest is up to me.",
  ])
  assert.deepEqual(natureLines({ ...base, year: 42, keeps: 1 }, 'sign'), [
    'Fire Horse, if you go by the old calendar.',
    'A Fire Horse year, they tell me. It comes up every New Year.',
    'Fire Horse. I think of it when the lanterns go up.',
  ])
  assert.deepEqual(natureLines({ ...base, year: 5, keeps: 2 }, 'sign'), [
    'An Earth Snake year. My family made a feast of it.',
    'Earth Snake, and glad of it. We keep the old calendar at home.',
    'Born in an Earth Snake year. My grandmother was very pleased.',
  ])
  // Nobody says a year makes them who they are: no answer about the year claims a trait for it.
  for (let year = 0; year < 60; year++) {
    for (const keeps of [0, 1, 2] as Keeps[]) for (const line of natureLines({ ...base, year, keeps }, 'sign')) assert.doesNotMatch(line, /\b(?:so I am|so I'm|that is why|that's why|because|which makes me|makes me|means I|explains)\b/i, line)
  }
  // The mind: the first faculty as they turn it, then the second; sixteen minds, sixteen different answers, word for word.
  const FIRST: Record<string, [string, string]> = {
    thinking: ["I talk a thing through until it's in order.", 'I work a thing through in my head before I say a word.'],
    feeling: ['I read the room before anything else, people before plans.', 'I go by what sits right with me, and I keep it quiet.'],
    sensation: ["I trust what's in front of me, hands on and eyes open.", 'I notice the small things and I keep them.'],
    intuition: ['I see where a thing could go and I chase it.', 'I get a hunch and follow it down on my own.'],
  }
  const SECOND: Record<string, string> = {
    thinking: 'Then I check that the sums add up.', feeling: 'Then I ask who a plan is good for.',
    sensation: 'Then I check the facts on the ground.', intuition: 'Then I look at what a thing could turn into.',
  }
  const said = new Set<string>()
  for (const mind of MINDS) {
    const levels = withMind(base.levels, mind) as Levels
    const [plain, asked, mostly] = natureLines({ ...base, levels }, 'mind')
    said.add(plain)
    assert.equal(asked, `Since you ask. ${plain}`)
    assert.equal(mostly, `${plain} That's me, mostly.`)
    assert.equal(plain, `${FIRST[mind.first][mind.outward ? 0 : 1]} ${SECOND[mind.second]}`, mindLine(mind))
    // A person speaks of how they are, never of a code or a system.
    for (const line of [plain, asked, mostly]) assert.doesNotMatch(line, /\b[EI][NS][FT][JP]\b|\btype\b|\bintrovert|\bextr[ao]vert/, line)
  }
  assert.equal(said.size, 16)
  assert.equal(natureLines({ ...base, levels: [-2, -1, 3, 1, 2] }, 'mind')[0], 'I get a hunch and follow it down on my own. Then I check that the sums add up.')
  assert.equal(natureLines({ ...base, levels: [2, 1, -3, -1, 2] }, 'mind')[0], "I trust what's in front of me, hands on and eyes open. Then I ask who a plan is good for.")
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
  assert.deepEqual(Object.keys(MANNER_TAILS).sort(), [...MANNERS].sort())
  const of = (levels: Levels, tie = 0) => mannerOf({ ...base, levels }, tie)
  assert.deepEqual(of([3, 1, 2, 2, 1]), { name: 'outgoing', far: 3 })
  assert.deepEqual(of([-2, 1, 3, 3, 1]), { name: 'reserved', far: 2 }, 'order and curiosity, however strong, are not a manner')
  assert.deepEqual(of([1, -3, 1, 1, 2]), { name: 'frank', far: 3 })
  assert.deepEqual(of([1, 2, 1, 1, 1]), { name: 'warm', far: 2 })
  assert.deepEqual(of([1, 1, 1, 1, -2]), { name: 'sensitive', far: 2 })
  assert.deepEqual(of([-1, 2, 1, 1, 3]), { name: 'steady', far: 3 })
  assert.ok(Object.isFrozen(of([1, 1, 1, 1, 1])))
  // Equal leanings fall by a number of the person's own: the same way every time, and not the same way for everyone.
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

test('the sentences a manner adds are written for the moment, short, and none is written twice', () => {
  assert.deepEqual(MOMENTS, ['greet', 'self', 'thanks', 'other'])
  const all: string[] = []
  for (const name of MANNERS) {
    assert.deepEqual(Object.keys(MANNER_TAILS[name]), [...MOMENTS], name)
    for (const moment of MOMENTS) {
      const tails = MANNER_TAILS[name][moment]
      assert.ok(Object.isFrozen(tails) && tails.length >= 2 && tails.length <= 8, `${name} ${moment}`)
      for (const tail of tails) {
        assert.match(tail, /^[A-Z][^.!?{}]*\.$/, `one plain sentence, no question, no slot: ${tail}`)
        assert.ok(tail.length <= 40, tail)
        all.push(tail)
      }
    }
  }
  assert.equal(new Set(all).size, all.length, 'a sentence belongs to one manner and one moment')
  // Nothing said on meeting someone sends them away, and nobody takes leave of a person who is only saying thanks.
  for (const name of MANNERS) for (const moment of ['greet', 'thanks'] as const) for (const tail of MANNER_TAILS[name][moment]) assert.doesNotMatch(tail, /\b(?:come (?:back|find)|look after yourself|take care|see you (?:later|around|soon)|goodbye|so long)\b/i, tail)
})

test('inManner: a reserved person drops the closing sentence a line can spare; else a person adds one of their manner\'s for the moment, within three sentences and 240 characters', () => {
  assert.deepEqual([MANNER_SENTENCES, MANNER_CHARS, RESERVED_WORDS], [3, 240, 3])
  const line = 'Evening. I do {skill} mostly.'
  for (const [name, moment, pick, tail] of [
    ['warm', 'greet', 0, "It's good to see you."], ['warm', 'greet', 1, 'I hope the day has been kind to you.'], ['warm', 'greet', 5, 'Take all the time you need.'],
    ['steady', 'self', 1, 'It gets done.'], ['frank', 'thanks', 0, 'No need to make a thing of it.'], ['sensitive', 'other', 3, "I hope that wasn't important."],
    ['outgoing', 'self', 0, 'Best part of it is the people.'], ['reserved', 'greet', 0, "I'm not much of a talker."],
  ] as const) assert.equal(inManner(line, name, moment, pick), `${line} ${tail}`, `${name} ${moment} ${pick}`)
  // A reserved person says less where they can, but never less than an answer, and never drops what the player needs.
  assert.equal(inManner('Evening. I do {skill} mostly. The light is going.', 'reserved', 'greet', 0), 'Evening. I do {skill} mostly.')
  assert.equal(inManner('Boss, checking in. What now?', 'reserved', 'greet', 0), 'Boss, checking in.', 'a question at the end is theirs to leave out')
  assert.equal(inManner('Hm. Say it another way?', 'reserved', 'other', 0), 'Hm. Say it another way?', "'Hm.' alone answers nobody")
  for (const kept of ['I do {skill}. Sloane hands out the jobs.', "Can't say I follow. Ask me about my work.", 'You lost me there. Try me on {skill}.', 'Lost me there. Give it to me plain.', 'That went by me. Say it again.', 'I bring what I can. Some {skill2} too.']) {
    assert.ok(inManner(kept, 'reserved', 'self', 0).startsWith(kept), kept)
  }
  assert.equal(inManner('One moment please.', 'reserved', 'self', 1), 'One moment please. Not much more to tell.', 'one sentence is never dropped')
  // A line that ends by asking hands the player their turn: nobody talks on after it. Three sentences are full.
  assert.equal(inManner('Night shift, then. What do you have for me?', 'steady', 'greet', 0), 'Night shift, then. What do you have for me?')
  assert.equal(inManner('One. Two! Three.', 'outgoing', 'greet', 0), 'One. Two! Three.')
  assert.equal(inManner('Is that so? Well.', 'frank', 'self', 2), 'Is that so? Well. Take it or leave it.')
  // 240 characters with the added sentence is room enough; 241 is not.
  const fits = `${'w'.repeat(240 - ' No rush.'.length - 1)}.`
  assert.equal(inManner(fits, 'steady', 'greet', 0), `${fits} No rush.`)
  assert.equal(inManner(fits, 'steady', 'greet', 0).length, 240)
  assert.equal(inManner(`w${fits}`, 'steady', 'greet', 0), `w${fits}`, 'no room in 240 characters')
  for (const odd of [Number.NaN, -1, 2.9, Number.POSITIVE_INFINITY]) assert.ok(inManner(line, 'frank', 'greet', odd).startsWith(line), String(odd))
  // What a conversation has heard is not said in it again: the next of the moment's sentences, then none.
  const said = new Set<number>([3, 17])
  const heard = [0, 0, 0, 0].map((pick) => inManner(line, 'warm', 'greet', pick, said))
  assert.deepEqual(heard, [...MANNER_TAILS.warm.greet.map((tail) => `${line} ${tail}`), line])
  assert.equal(inManner(line, 'warm', 'thanks', 0, said), `${line} ${MANNER_TAILS.warm.thanks[0]}`, 'another moment has its own')
  assert.deepEqual([...said].filter((id) => id < MANNER_SAID), [3, 17], "the lines' own ids in the same set are left alone")
})

test('mannered: as written when the manner does not show, in the manner when it does, and always the same for a number', () => {
  const line = 'Evening. I do {skill} mostly.'
  const warm = { name: 'warm', far: 2 } as const
  let plain = 0
  const tails = new Set<string>()
  for (let salt = 0; salt < 400; salt++) {
    const said = mannered(line, warm, 'self', salt)
    assert.equal(said, mannered(line, warm, 'self', salt))
    if (said === line) { plain++; assert.equal(mannerShows(2, salt), false) } else {
      assert.ok(said.startsWith(`${line} `) && MANNER_TAILS.warm.self.includes(said.slice(line.length + 1)), said)
      tails.add(said)
    }
  }
  assert.ok(plain > 150 && plain < 250, `${plain} of 400 as written`)
  assert.equal(tails.size, 3, 'each of the three sentences is used')
})

test('what a model is told: three leanings in plain words, then the year, how they keep it and that it explains nothing, the mind and what moves them, in one line of at most 280 characters', () => {
  assert.equal(natureFrame(SLOANE_NATURE), 'By nature you are very careful, very steady and warm.')
  assert.equal(natureFact(SLOANE_NATURE), 'Born in a Fire Goat year, a custom you keep lightly; it explains nothing about you. Your mind turns outward, feeling first. What moves you: to set things right, then to be needed.')
  assert.equal(natureTold(SLOANE_NATURE), `${natureFrame(SLOANE_NATURE)} ${natureFact(SLOANE_NATURE)}`)
  assert.equal(natureFact({ levels: [-2, -1, 3, 1, 2], drives: [5, 1, 4], year: 5, keeps: 2 }), 'Born in an Earth Snake year, a custom you hold dear; it explains nothing about you. Your mind turns inward, intuition first. What moves you: to understand, then to set things right.')
  assert.equal(NATURE_TOLD_MAX, 280)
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
    // The line never carries a letter code or a number: a model is told a person, not a label. And it always says that
    // the year is no reason for anything: a model has read what every animal is said to be like.
    const told = natureTold({ ...base, levels, drives: drivesOf(levels, 0) })
    assert.doesNotMatch(told, /\d/)
    assert.match(told, / year, a custom you [a-z ]+; it explains nothing about you\. /)
    assert.doesNotMatch(told, /\b[EI][NS][FT][JP]\b/)
    assert.ok(!told.includes('\n'))
  }
  assert.ok(longest <= NATURE_TOLD_MAX && longest > 260, `the longest is ${longest}`)
})

test('the module is pure: no DOM, no engine, no clock, no randomness, no lookbehind, and it takes only the hash and the nature', () => {
  const text = readFileSync(fileURLToPath(new URL('./natureTalk.ts', import.meta.url)), 'utf8')
  assert.doesNotMatch(text, /from '(?:three|react)[^']*'|engine\.ts'|\bdocument\.|\bwindow\.|Date\.now|performance\.now|Math\.random|localStorage|fetch\(/)
  assert.ok(!text.includes('(?<=') && !text.includes('(?<!'), 'no lookbehind')
  assert.deepEqual([...text.matchAll(/^import (?:type )?\{[^}]*\} from '([^']+)'/gm)].map((m) => m[1]), ['../03_Spawn_Agents/skills.ts', './nature.ts'])
})
