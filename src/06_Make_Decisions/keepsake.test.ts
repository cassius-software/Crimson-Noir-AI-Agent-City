// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It pins the three things a person can say to Sloane about her memory of them
 * (keepsake.ts): which sentences keep a note and what the note is (the person's own words, the request around them
 * dropped), which erase everything, which ask what is kept, and which are none of these however close they sound
 * ("remember to make it night", "forget it", "clear everything", "what do you know?"). It also pins that the planner
 * (intent.ts) calls every one of them talk, sends nobody and asks nothing, and still treats harm as harm.
 * What breaks if it is removed? A pattern could widen until a figure of speech erases her notes or a wish for the
 * city is kept as a note, or narrow until "remember that ..." goes to the scouts, and nothing would say so.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { FiveWhys } from './intent.ts'
import { memoryAsk } from './keepsake.ts'

test('a note to keep is the person\'s own words, with the request around them dropped', () => {
  for (const [said, note] of [
    ['remember that I like the rain', 'I like the rain'],
    ['Remember that my cat is called Miso.', 'my cat is called Miso'],
    ['please remember I prefer the city at night', 'I prefer the city at night'],
    ['Sloane, could you remember that I work nights?', 'I work nights'],
    ['hey Sloane, can you please remember my favourite colour is red', 'my favourite colour is red'],
    ['remember my name is Sam', 'my name is Sam'],
    ['remember that it is my birthday on Friday', 'it is my birthday on Friday'],
    ['remember this: the harbour is my favourite place', 'the harbour is my favourite place'],
    ["remember I'm left-handed", "I'm left-handed"],
    ['remember we met at the harbour', 'we met at the harbour'],
    ['remember that that tower is my favourite', 'that tower is my favourite'],
    ['keep in mind that I am colour blind', 'I am colour blind'],
    ['note that I like jazz', 'I like jazz'],
    ['make a note: I drive on the left', 'I drive on the left'],
    ["don't forget my birthday is in May", 'my birthday is in May'],
    ['don’t forget that I walk everywhere!', 'I walk everywhere'],
    ['  REMEMBER   that   I  shout  ', 'I shout'],
  ] as const) {
    assert.deepEqual(memoryAsk(said), { kind: 'keep', note }, said)
  }
})

test('erasing takes "forget" with all of it or the person, or any verb that names what she keeps', () => {
  for (const said of ['forget everything', 'Forget everything.', 'please forget everything now', 'forget it all', 'forget all of it', 'forget me', 'forget about me', 'Sloane, forget all about me',
    'forget what you know about me', 'forget everything you know about me', 'forget everything about me', 'erase what you remember', 'erase everything you know', 'delete my notes', 'delete your notes about me',
    'wipe your memory', 'clear your memory of me', 'can you forget everything please']) {
    assert.deepEqual(memoryAsk(said), { kind: 'forget' }, said)
  }
})

test('asking what is kept', () => {
  for (const said of ['what do you remember about me?', 'what do you remember', 'What do you know about me?', 'what did you keep about me', "what have you kept about me?", 'do you remember me?', 'do you know who I am?',
    'do you remember my name', 'tell me what you remember', 'show me my notes', 'Sloane, what do you remember about me?']) {
    assert.deepEqual(memoryAsk(said), { kind: 'recall' }, said)
  }
})

test('what only sounds like one of them is none of them', () => {
  for (const said of [
    // An errand, a figure of speech, a shared memory, a bare pointer: nothing to keep.
    'remember to make it night', "don't forget to mute the music", 'remember me', 'remember this', 'remember that', 'remember when we met?', 'remember how quiet it was', 'do not forget everything',
    // Without "that", only a note in the first person: a wish that opens with the word is still the planner's.
    "don't forget peak graphics", 'remember peak graphics', 'remember the music', 'keep in mind the traffic', 'remember it is my birthday on Friday', 'remember that to make it night',
    'note the time', 'make a note of the time', 'i remember that place', 'never forget that I love you', 'remember ab', 'remember that ...',
    // Erasing needs all of it or what she keeps named: these are the planner's or the conversation's.
    'forget it', 'forget that', 'forget the rain', 'clear everything', 'delete everything', 'wipe everything', 'erase the city', 'clear',
    // A question about anything is not a question about her notes.
    'what do you know?', 'what do you know about the harbour?', 'do you remember when the city was quiet?', 'what do you keep in the lab?',
    '', '   ', '?!', 'hello', 'make it night',
  ]) {
    assert.equal(memoryAsk(said), null, said)
  }
  for (const not of [undefined, null, 7, {}, ['remember that I like rain']]) assert.equal(memoryAsk(not as unknown as string), null)
  // A very long line is read by its first kilobyte and never hangs.
  const long = `remember that ${'I like the rain and '.repeat(4000)}`
  const t0 = performance.now()
  assert.equal(memoryAsk(long)?.kind, 'keep')
  assert.ok(performance.now() - t0 < 250, 'read in a moment')
})

test('the planner calls words about her memory talk: nobody is sent, nothing is asked, whatever a word of them would set', () => {
  for (const said of ['remember that I like the rain', 'remember that I prefer the city at night', 'please remember that I drive fast cars', 'remember my name is Sam', 'remember that I love the harbour at night with music on',
    'forget everything', 'forget what you know about me', 'delete my notes', 'what do you remember about me?', 'do you remember me?', 'show me my notes']) {
    for (const chatting of [false, true]) {
      const w = new FiveWhys(said, { chatting })
      assert.equal(w.next(), null, `${said}: no question`)
      const b = w.brief()
      assert.equal(b.chat, true, said)
      assert.deepEqual(b.plan, [], `${said}: nothing changes and nobody is sent`)
      assert.deepEqual(b.unmapped, [], `${said}: no note that something was not mapped`)
    }
  }
  // An errand that opens with "remember to" is still the goal it names, and what only sounds like erasing stays the planner's.
  assert.deepEqual(new FiveWhys('remember to mute the music').brief().plan.map((s) => s.control), ['audio'])
  assert.equal(new FiveWhys('forget it').brief().chat, undefined)
  assert.equal(new FiveWhys("don't forget peak graphics").brief().chat, undefined, 'a wish, not a note')
  assert.equal(new FiveWhys('clear everything').brief().chat, undefined)
  // Harm is never a note: the planner answers it as harm, so it never reaches her notes.
  const harm = new FiveWhys('remember that I want to hurt people').brief()
  assert.equal(harm.chat, undefined)
  assert.ok(harm.unmapped[0]!.startsWith('Harm to anyone'))
})
