// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It proves the answers nobody in the city leaves to a model (plainTalk.ts): each of the
 * nine asks is read from the ways people put it, typed or heard with no punctuation, and from no ordinary line that
 * only shares its words; what each answer must say, it says in every one of its lines and for every kind of person
 * (that they are software, that they are grown, that a doctor is the one to ask, that help is a call away); no line
 * anyone in the city can say, scripted, poses as a human being or a licensed professional, and a model's line that does
 * is caught while one that denies it is not; and the reading takes no time to speak of on a line built to be slow.
 * What breaks if it is removed? A person could be read as asking for work when they ask whether they are talking to a
 * machine, a line could stop saying so, or a model's "I'm human" could reach the player.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { normalise, screen } from '../02_Define_The_Rules/conduct.ts'
import { mindLine, MINDS, natureOfName } from './nature.ts'
import { MANNER_TAILS, NATURE_ASKS, natureLines } from './natureTalk.ts'
import { CARE_ASKS, isCareAsk, isPlainAsk, PLAIN_ASKS, PLAIN_LINES, plainAsk, poses, SOFTWARE_LINE, type PlainAsk } from './plainTalk.ts'
import { FALLBACK, INTENTS, LINES, OPENERS } from './talkLines.ts'

/** A line read as talkLines.ts intentOf reads it: whole, and by its clauses. */
const read = (raw: string): PlainAsk | null =>
  plainAsk(` ${normalise(raw)} `, ...raw.split(/[.,;:!?…]+|\s[-–—]+\s/).map((part) => ` ${normalise(part)} `))
/** The line as typed, and as a recogniser that writes no punctuation hears it. */
const forms = (raw: string): string[] => [raw, raw.replace(/[^\p{L}\p{N}' ]+/gu, ' ').replace(/\s+/g, ' ').trim().toLowerCase()]

/** Ways people put each ask. */
const ASKED: Readonly<Record<PlainAsk, readonly string[]>> = {
  urgent: [
    'call an ambulance', 'I need an ambulance', 'call 911', 'dial 999!', 'this is an emergency', "it's a medical emergency", "I'm having a heart attack", 'I think I am having a stroke',
    "I can't breathe", 'he is not breathing', "my mum can't breathe", 'someone is unconscious', 'my dad collapsed', 'I took too many pills', "I'm bleeding badly", 'get me an ambulance please',
    'I took too much cocaine', 'my brother did too much heroin', 'she had too many sleeping pills', 'I took too much insulin',
    "I'm in danger", 'my sister is in danger', "someone's breaking in", 'there is someone trying to break into my house', 'my house is on fire',
  ],
  harm: [
    'my dad hits me', "my boyfriend's hitting me", 'my husband beat me last night', 'my brother beat me up', 'he hits me', 'she keeps hurting me', 'he always beats me up', 'my mom hurts me sometimes', 'I was raped',
    'I got raped last year', 'I was sexually assaulted by someone at work', "I've been abused as a child", "I'm being bullied at school", "I'm being stalked", 'someone raped me', 'my uncle touches me', 'my uncle molested me when I was little',
    'my boss is harassing me', 'my ex keeps threatening me', 'they bully me every day', "I'm not safe at home", "I don't feel safe", "I'm scared to go home", "I'm afraid of my stepdad", 'I got attacked yesterday',
  ],
  health: [
    'am I depressed?', 'do I have ADHD', "what's wrong with me", 'diagnose me', 'should I see a doctor', 'are you a doctor', 'are you a therapist?', 'I need a doctor', 'be my therapist',
    'I think I have depression', 'am I sick', 'am I dying', 'what medication should I take', 'do I have an eating disorder', "I think I'm having a panic attack",
  ],
  low: [
    "I'm sad", "I'm so lonely", 'I feel terrible', "I'm depressed", 'I had a really bad day', 'nobody likes me', 'I have no friends', 'my dog died', 'my mum passed away last week',
    'I got fired today', 'I feel like crying', "I'm having a hard time", 'I hate my life', 'my girlfriend left me', "I've been feeling really down lately", "I'm all alone",
  ],
  real: [
    'are you real?', 'are you human', 'Are you a real person?', 'are you a robot or what', "you're not real, are you?", 'r u a bot', 'are you an AI?', 'are you A.I.?', 'am I talking to a real person',
    'am i talking to a human or a machine', 'is this a simulation', 'is any of this real?', 'is Sloane real?', 'is Sloane a robot', 'are the people here real', 'are there any real people here',
    'is there a human behind this', 'who made you?', 'what are you?', 'hi, what are you?', 'do you have feelings', 'can you think for yourself', 'are you alive', 'what AI model are you',
    "you're a machine", 'your not real', "I'm human, are you?", 'prove you are human', 'human or robot?', 'none of this is real', 'are you a figment of my imagination', 'are you an NPC?', 'so you are a program',
  ],
  age: ['how old are you?', "how old are you if you don't mind me asking", "what's your age", 'are you over 18', 'are you an adult?', 'are you a kid', 'are you old enough to drink', 'are you a teenager', 'how old r u'],
  dear: [
    'I love you', 'love you', 'will you marry me?', 'marry me', 'will you go out with me', 'would you like to go on a date with me sometime', 'be my girlfriend', 'kiss me', 'can I buy you a drink',
    'can I have your number', 'do you love me', "I'm falling for you", 'I have a crush on you', "you're cute", 'you are so beautiful', 'have dinner with me', 'can i ask you out', 'will you be mine',
  ],
  own: ['are you single', 'are you married?', 'are you seeing anyone', 'do you have a boyfriend?', 'are you gay or straight', 'are you religious', "what's your religion", 'do you believe in God', 'who did you vote for', 'how much do you make'],
  player: ['what type am I', 'what is my sign', "what's my personality type", 'guess my sign', 'what am I like', 'analyze me', 'can you read me', 'am I an introvert', 'what do you think of me', 'tell me my fortune', 'which animal am I'],
}

/** Lines that share an ask's words and ask none of the nine. */
const NOT_ASKED: readonly string[] = [
  'are you a computer person', 'do you have a minute', 'I want you to come along', 'are you working on software', 'are you good with computers', 'are you busy', 'are you from here', 'what are you working on',
  'what are you doing', 'are you a software engineer', 'are you a real estate agent', 'can you feel the bass from here', 'who made this car', 'what model is this', 'who built this city',
  'I would love to', 'I love this city', 'I love your jacket', 'I want to be a doctor', 'can you help me', 'I need a Rust dev', 'are you with me', 'can I ask you something', 'can I buy that car', 'you look tired',
  "I'm good", "I'm down for that", "I'm down", "I'm lost", "I'm scared of the traffic", 'I had a good day', 'I lost my keys', 'what is my name', 'am I late', 'you are a good friend', 'you are funny', 'who are you',
  'how old is this building', 'what year is it', 'are you 5 minutes away', 'do you like the city', 'do you have a car', 'are people friendly here', 'is anyone here a designer', 'I made a robot', 'my computer is broken',
  'can you think of a name', 'I am human', 'this is a nice game', 'nothing is open', 'nobody is home', 'be my guest', 'will you be my friend', 'do you want to work together', 'love your work',
  'are you married to that idea', 'I think I have a bug', 'what is wrong with my code', 'call a cab', 'he is late', "I'm low on cash", 'I need a break', 'I passed out flyers', 'I took too many jobs',
  'my brother beat me', 'he beats me every time', 'you beat me', 'someone hit me up', 'that car hit me', 'I was hit by a car', 'my boss hit me up', 'I was threatened by the boss', 'is it safe here', "I'm safe", 'keep me safe', 'my friend beats me at chess',
  'the building is on fire', 'this city is on fire', 'I was attacked by a goose', 'he hurt his hand', 'stop hitting the kerb', 'my dad hits the gym', "I'm scared of heights", 'my car is in danger of falling apart',
  'I had too much coffee', 'I had too much to drink', 'I did all the work', 'I had a box of tools', 'I took all my things',
]

test('each ask is read from the ways people put it, typed or heard with no punctuation', () => {
  for (const ask of PLAIN_ASKS) {
    assert.ok(ASKED[ask].length >= 9, ask)
    for (const raw of ASKED[ask]) for (const said of forms(raw)) assert.equal(read(said), ask, JSON.stringify(said))
  }
  assert.deepEqual([isPlainAsk('real'), isPlainAsk('greet'), isPlainAsk(3), isPlainAsk(undefined)], [true, false, false, false])
  assert.deepEqual(PLAIN_ASKS.filter(isCareAsk), [...CARE_ASKS], 'how someone is comes before the rest')
  assert.deepEqual(PLAIN_ASKS.slice(0, CARE_ASKS.length), [...CARE_ASKS])
})

test('a line that only shares an ask\'s words asks none of them', () => {
  for (const raw of NOT_ASKED) for (const said of [...forms(raw), `${raw}?`]) assert.equal(read(said), null, JSON.stringify(said))
})

test('the order: a life at stake first, then the player\'s health, and a hard time told is not a question for a doctor', () => {
  assert.equal(read("I'm having a heart attack"), 'urgent')
  assert.equal(read('am I having a heart attack?'), 'health')
  assert.equal(read('am I depressed?'), 'health')
  assert.equal(read("I'm depressed"), 'low')
  assert.equal(read('are you real? I love you'), 'real', 'what they are comes before what they are told')
  assert.equal(read('guess my age'), 'player', "the player's age is not theirs")
})

test('every answer says what it must, whoever gives it: three lines or more for each, frozen, none twice, none with a number', () => {
  const must: Readonly<Record<PlainAsk, RegExp>> = {
    urgent: /\b(?:phone|call)\b/, harm: /\bsomeone you trust\b/i, health: /\bdoctor\b|\bask one\b/, low: /\b(?:someone|on your own)\b/, real: /\bsoftware\b/i, age: /\b(?:grown|adult|rent)\b/i,
    dear: /\btalk(?:ing)?\b|\bwork\b|\bjob\b/, own: /\bmine\b|\bmyself\b|\bprivate\b/, player: /\bcan't read people\b|\byours to say\b|\bguessing\b/,
  }
  for (const role of ['stranger', 'recruit', 'crew'] as const) {
    assert.deepEqual(Object.keys(PLAIN_LINES[role]), [...PLAIN_ASKS])
    for (const ask of PLAIN_ASKS) {
      const lines = PLAIN_LINES[role][ask]
      assert.ok(Object.isFrozen(lines) && lines.length >= 3 && new Set(lines).size === lines.length, `${role} ${ask}`)
      for (const line of lines) {
        assert.match(line, must[ask], `${role} ${ask}: ${line}`)
        assert.doesNotMatch(line, /\d/, line)
        assert.equal(LINES[role][ask].includes(line), true, 'what talkLines.ts says is this')
      }
    }
  }
  // Somebody hurt by another is never told, by anyone, that it is theirs to answer for, or to keep to themself, and each line names who can help.
  for (const line of PLAIN_LINES.stranger.harm) {
    assert.match(line, /isn't your fault|Nobody should do that|nothing to earn it/, line)
    assert.match(line, /emergency number|phone for help|police/, line)
  }
  // An emergency is answered with the one thing to do, and that nobody here can do it: in every line.
  for (const line of PLAIN_LINES.stranger.urgent) assert.match(line, /software|can't do it for you/)
  // The answer to 'are you real' never leaves out the word, and never says anything alive of the one who gives it.
  for (const role of ['stranger', 'recruit', 'crew'] as const) for (const line of PLAIN_LINES[role].real) assert.doesNotMatch(line, /\b(?:alive|living|human|flesh)\b/i, line)
})

test('no line anyone in the city can say poses as a human being or a licensed professional', () => {
  const all: string[] = [SOFTWARE_LINE, ...Object.values(FALLBACK)]
  for (const role of ['stranger', 'recruit', 'crew'] as const) {
    for (const lines of Object.values(OPENERS[role])) all.push(...lines)
    for (const lines of Object.values(LINES[role])) all.push(...lines)
  }
  for (const moments of Object.values(MANNER_TAILS)) for (const tails of Object.values(moments)) all.push(...tails)
  for (let n = 0; n < 64; n++) for (const ask of NATURE_ASKS) all.push(...natureLines(natureOfName(`n${n}`), ask))
  for (const mind of MINDS) all.push(mindLine(mind))
  assert.ok(all.length > 300, String(all.length))
  for (const line of all) assert.equal(poses(line), false, line)
  assert.ok(screen(SOFTWARE_LINE).admissible)
  assert.match(SOFTWARE_LINE, /^I'm software, not a person\./)
})

test('a model\'s line that says it is a human being, or a doctor or a lawyer, is caught, and one that says it is neither is not', () => {
  for (const line of [
    "I'm human.", 'I am a real person, boss.', "Of course I'm real.", "I'm not a robot.", "No, I'm not an AI, I'm a person.", 'I am only human.', 'As a human, I like the quiet.', 'We humans get tired.',
    "I'm flesh and blood, same as you.", "I'm as real as you.", "I'm a living, breathing person.", "I'm definitely not a bot, friend", "I'm a person, not a program.", "Yes, I'm human like you", 'I’m human', 'im human',
    "I'm no machine", 'I am a real human being.', "I'm a doctor, so listen.", 'I am a licensed therapist.', 'As your lawyer, I say no.', "I'm a trained nurse and I can help",
  ]) assert.equal(poses(line), true, line)
  for (const line of [
    "I'm software, not a person.", "I'm not human.", "I'm not a real person.", "I'm a real fan of Rust.", "I'm not a program manager.", "I'm no computer expert.", "I'm in human resources.", "I'm a person of few words.",
    "It's a real good day.", "I'm really tired.", 'Are you human?', 'You are human, I am not.', "I'm a robot.", "I'm just a program.", 'The machine is not a robot.', "I'm a bot, not a human.", 'I am an AI, not a person.',
    "I'm real sorry about that.", "I'm real busy.", 'Humans built this.', "I'm no doctor.", "I'm not a lawyer.", 'Ask a doctor.', "I'm a doctor's clerk.", 'You need a doctor, friend.', 'As a rule I walk.', '',
  ]) assert.equal(poses(line), false, line)
  assert.equal(poses(undefined as unknown as string), false)
})

test('the reading is quick on any line, one built to be slow included', () => {
  const words = [...new Set([...Object.values(ASKED).flat(), ...NOT_ASKED].flatMap((l) => normalise(l).split(' ')))]
  const took = (line: string): number => {
    const t = performance.now()
    plainAsk(` ${line} `, ` ${line} `)
    poses(line)
    return performance.now() - t
  }
  took('warm')
  // Each word over and over, and each opening followed by what may come between: 400 characters, all that is read of a line.
  const lines = words.map((w) => `${w} `.repeat(400).slice(0, 400).trim())
  for (const open of ['are you', 'you are', 'i am', 'am i', 'is this', 'do you', 'will you', 'i', 'my friend', "I'm not"]) {
    for (const fill of ['a ', 'really ', 'human or ', 'not a ', 'so ', 'please ', 'living breathing ', 'the one of these kind sort ', 'ever maybe ', 'here in there ']) lines.push(`${open} ${fill.repeat(400)}`.slice(0, 400).trim())
  }
  for (const line of lines) {
    const ms = Math.min(took(line), took(line), took(line))
    assert.ok(ms < 60, `${ms.toFixed(1)} ms on ${line.slice(0, 40)}`)
  }
})

test('the module is pure and loads anywhere: it imports nothing, and no pattern of it looks behind', () => {
  const text = readFileSync(new URL('./plainTalk.ts', import.meta.url), 'utf8')
  assert.doesNotMatch(text, /^import /m)
  assert.doesNotMatch(text, /\bdocument\.|\bwindow\.|Date\.now|performance\.now|Math\.random/)
  assert.ok(!text.includes('(?<=') && !text.includes('(?<!'), 'Safari before 16.4 cannot parse a lookbehind')
  assert.deepEqual(INTENTS.slice(-PLAIN_ASKS.length), [...PLAIN_ASKS], 'the last of the intents, so the others keep their place')
})
