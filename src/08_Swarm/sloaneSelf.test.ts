// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It proves what Sloane's dials are and what each one does to words (sloaneSelf.ts): every
 * stop has a name and a note for the card and the console, and each word a player may type for one finds it; the tone
 * left to itself follows the nature; formal manners write out every contraction there is, leave a possessive alone and
 * change nothing twice; the model is asked for the city's own style word for word until a dial is turned, and in few
 * words after; a nature the player gave Sloane is told in one short line that never says when they were "born".
 * What breaks if it is removed? A dial could stand on the card and change nothing, a formal line could still say
 * "don't", or every phone could read a longer prompt for a setting nobody touched.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { natureOf, PHASES, ANIMALS, SLOANE_NATURE, validateNature, type Nature } from './nature.ts'
import {
  describeSelf, DIAL_NAMES, dialNamed, DIALS_DEFAULT, dialWords, DIAL_WORDS, firstSentences, formal, inManners, isDial, isStop, natureAsked, natureOfSelf, plainDials, REPLY, REWORD_STYLE, rewordAsked, SELF_DEFAULT,
  STOPS, stopNamed, stopWords, STYLE, styleAsked, styled, toneOf, type SloaneSelf,
} from './sloaneSelf.ts'

const as = (over: Partial<SloaneSelf>): SloaneSelf => ({ ...SELF_DEFAULT, ...over })
/** Sloane's nature with two leanings of its own: company and warmth, each a level. */
const leaning = (company: number, warmth: number): Nature => {
  const nature = validateNature({ ...SLOANE_NATURE, levels: [company, warmth, ...SLOANE_NATURE.levels.slice(2)] })
  assert.ok(nature)
  return nature
}

test('five dials, each with its stops named and noted in order, the city\'s own among them', () => {
  assert.deepEqual(DIAL_NAMES, Object.keys(STOPS))
  assert.deepEqual(DIAL_WORDS.map((d) => d.dial), DIAL_NAMES)
  assert.equal(new Set(DIAL_WORDS.map((d) => d.label)).size, DIAL_NAMES.length)
  for (const { dial, stops } of DIAL_WORDS) {
    assert.equal(dialWords(dial).dial, dial)
    assert.deepEqual(stops.map((s) => s.stop), STOPS[dial], dial)
    assert.equal(new Set(stops.map((s) => s.label)).size, stops.length, `${dial}: no two stops share a name`)
    for (const s of stops) {
      assert.ok(s.label && s.does && s.does.length <= 44 && !/[.’']/.test(s.does), `${dial} ${s.stop}: a few words`)
      assert.equal(stopWords(dial, s.stop), s)
    }
    assert.ok(isStop(dial, DIALS_DEFAULT[dial]) && SELF_DEFAULT[dial] === DIALS_DEFAULT[dial], dial)
    assert.equal(stopWords(dial, 'nothing'), undefined)
  }
  assert.ok(plainDials(SELF_DEFAULT))
  for (const dial of DIAL_NAMES) for (const stop of STOPS[dial]) assert.equal(plainDials({ ...SELF_DEFAULT, [dial]: stop } as SloaneSelf), stop === DIALS_DEFAULT[dial], `${dial} ${stop}`)
  assert.ok(plainDials(as({ voice: 'deep', pronouns: 'any', nature: leaning(1, 1) })), 'the dials alone')
  assert.ok(!isDial('voice') && !isDial(undefined) && !isStop('tone', 'formal') && !isStop('tone', null))
})

test('a dial and a stop are found by their own word and by the other words a player may type', () => {
  for (const dial of DIAL_NAMES) {
    assert.equal(dialNamed(` ${dial.toUpperCase()} `), dial)
    for (const stop of STOPS[dial]) assert.equal(stopNamed(dial, ` ${stop.toUpperCase()} `), stop)
  }
  assert.deepEqual(['manner', 'formality', 'humor', 'jokes', 'answers', 'speaks', 'speaks-first'].map(dialNamed), ['manners', 'manners', 'humour', 'humour', 'length', 'first', 'first'])
  assert.deepEqual([stopNamed('tone', 'nature'), stopNamed('manners', 'casual'), stopNamed('humour', 'off'), stopNamed('length', 'brief'), stopNamed('length', 'long'), stopNamed('first', 'off'), stopNamed('first', 'on')],
    ['own', 'everyday', 'none', 'short', 'full', 'no', 'yes'])
  for (const word of ['', 'constructor', '__proto__', 'toString', 'voice']) {
    assert.equal(dialNamed(word), null, word)
    for (const dial of DIAL_NAMES) assert.equal(stopNamed(dial, word), null, `${dial} ${word}`)
  }
})

test('the tone left to itself is the nature\'s: warm with a warm leaning, else brisk for the outgoing and plain for the reserved', () => {
  assert.equal(natureOfSelf(SELF_DEFAULT), SLOANE_NATURE)
  assert.equal(toneOf(SELF_DEFAULT), 'warm', 'the city wrote Sloane warm')
  assert.equal(toneOf(as({ nature: leaning(-3, 1) })), 'warm')
  assert.equal(toneOf(as({ nature: leaning(2, -1) })), 'brisk')
  assert.equal(toneOf(as({ nature: leaning(-2, -1) })), 'plain')
  for (const tone of ['warm', 'plain', 'brisk'] as const) assert.equal(toneOf(as({ tone, nature: leaning(-3, -3) })), tone, 'a tone that is set is the tone')
})

test('formal manners write every contraction out, leave what only looks like one, and change nothing twice', () => {
  const pairs: readonly (readonly [string, string])[] = [
    ["I'm sure it's fine, don't worry.", 'I am sure it is fine, do not worry.'],
    ["Don't you worry.", 'Do not worry.'],
    ["Why don't you try the harbour?", 'Why do you not try the harbour?'],
    ["It's quiet, isn't it?", 'It is quiet, is it not?'],
    ["Can't you see it? I can't.", 'Can you not see it? I cannot.'],
    ["Won't you sit? You won't.", 'Will you not sit? You will not.'],
    ["It's been a while. It's got lights.", 'It has been a while. It has got lights.'],
    ["That's all. What's next? There's more. Here's one.", 'That is all. What is next? There is more. Here is one.'],
    ["The city's lights, everyone's here.", "The city's lights, everyone's here."],
    ["Let's go. let's.", 'Let us go. let us.'],
    ["I'd like that. I'd better go. You'd been away. I'd", "I would like that. I had better go. You had been away. I'd"],
    ["We're off, they've gone, I'll wait, you'll see.", 'We are off, they have gone, I will wait, you will see.'],
    ["I've gotta go. He's gotta go. I gotta go. She has gotta go.", 'I have to go. He has to go. I have to go. She has to go.'],
    ["Hey, yeah, I'm gonna do it, kinda.", 'Hello, yes, I am going to do it, rather.'],
    ['It isn’t there. You’re right, that’s it.', 'It is not there. You are right, that is it.'],
    ["If you don't, I can't.", 'If you do not, I cannot.'],
    ["I'd sooner hear it.", 'I would sooner hear it.'],
    ["It's five o'clock.", "It is five o'clock."],
  ]
  for (const [said, want] of pairs) {
    assert.equal(formal(said), want)
    assert.equal(formal(want), want, 'written twice it changes nothing more')
    assert.equal(inManners(said, as({ manners: 'formal' })), want)
    assert.equal(inManners(said, SELF_DEFAULT), said, 'everyday manners leave a line alone')
  }
  assert.equal(formal(undefined as unknown as string), '')
})

test('a short reply is two sentences, and the others are the conversation\'s own length', () => {
  assert.deepEqual(REPLY, { short: { sentences: 2, chars: 220 }, usual: null, full: null })
  assert.equal(firstSentences('One. Two! Three?', 2), 'One. Two!')
  assert.equal(firstSentences('One.', 2), 'One.')
  assert.equal(firstSentences('', 2), '')
})

test('a model is asked for the city\'s own style, word for word, until a dial is turned; then for that, in few words', () => {
  assert.equal(styleAsked(SELF_DEFAULT), STYLE)
  assert.equal(rewordAsked(SELF_DEFAULT), REWORD_STYLE)
  const line = `Talk as yourself: ${STYLE}`
  assert.equal(styled(line, SELF_DEFAULT), line)
  assert.equal(styled('Another line.', as({ tone: 'brisk' })), 'Another line.', 'a line without the style is left alone')
  assert.equal(styled(line, as({ tone: 'brisk', manners: 'formal', humour: 'dry', length: 'short' })), 'Talk as yourself: brisk, direct and brief, one or two short sentences, no lists and no headings. Formal English: no contractions, no slang. Dry humour, now and then.')
  // Every setting asks for something of its own, but for what the page does by itself (who speaks first), and none runs on.
  const asked = new Set<string>()
  for (const tone of STOPS.tone) for (const manners of STOPS.manners) for (const humour of STOPS.humour) for (const length of STOPS.length) {
    const self = as({ tone, manners, humour, length })
    const style = styleAsked(self)
    assert.equal(style, styleAsked({ ...self, first: 'no' }), 'the model is not told to keep quiet: it is not asked')
    assert.ok(style.length <= STYLE.length + 125, `${style.length}: ${style}`)
    assert.ok(style.endsWith('.') && !/ {2}/.test(style), style)
    if (tone !== 'warm') asked.add(style) // the city's own nature is warm already
    assert.equal(/no contractions/.test(style), manners === 'formal')
    assert.equal(/up to six/.test(style), length === 'full')
    assert.equal(/\bbrief\b/.test(style), length !== 'full', 'a long answer is not asked to be brief')
    assert.equal(/no contractions/.test(rewordAsked(self)), manners === 'formal')
    assert.equal(/in one short sentence$/.test(rewordAsked(self)), length === 'short')
  }
  assert.equal(asked.size, (STOPS.tone.length - 1) * STOPS.manners.length * STOPS.humour.length * STOPS.length.length)
})

test('a nature the player gave Sloane is told in one short line that never says a birth year; the city\'s own is not told at all', () => {
  assert.equal(natureAsked(SELF_DEFAULT), '')
  for (let seed = 1; seed < 400; seed += 7) {
    const nature = natureOf(seed)
    assert.ok(nature)
    const line = natureAsked({ nature })
    assert.ok(line.length > 60 && line.length <= 330 && !/\n/.test(line), `${line.length}: ${line}`)
    assert.ok(![...PHASES, ...ANIMALS].some((w) => new RegExp(`\\b${w}\\b`, 'i').test(line)) && !/\byear\b|\bborn\b/i.test(line), line)
    assert.ok(line.includes('Your mind turns ') && line.includes('What moves you: '), line)
  }
})

test('the console\'s page of Sloane: one line for each dial with its other stops, then the voice, the pronouns and the nature', () => {
  const page = describeSelf(SELF_DEFAULT)
  assert.deepEqual(page.map((l) => l.slice(0, 9).trim()), [...DIAL_NAMES, 'profile', 'pronouns', 'nature'])
  assert.equal(page[0], 'tone      own  (warm, plain, brisk)')
  assert.equal(page[5], 'profile   velvet')
  assert.match(page[7], /^nature {4}\S.*\(the city's own\)$/)
  assert.doesNotMatch(describeSelf(as({ nature: leaning(-1, -1) }))[7], /the city's own/)
})

test('the dials are pure, and ask nothing about the player', () => {
  const source = readFileSync(new URL('./sloaneSelf.ts', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
  assert.doesNotMatch(source, /Date\b|Math\.random|localStorage|document\.|window\.|fetch\(/)
})
