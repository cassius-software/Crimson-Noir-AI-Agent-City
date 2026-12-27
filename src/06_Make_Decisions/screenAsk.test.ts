// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It pins which words are a plain question about what the person's screen shows
 * (screenAsk.ts): twelve kinds, in the ways people put them, one or a few in a turn. A question that only looks like
 * one (another city's time, a wish worded as a count, the car's top speed) is none, the planner calls every one of
 * them talk and changes nothing for it, and the wishes it always read are still read.
 * What breaks if it is removed? "How many people are in the city?" could go back to "More people about, or fewer?", or
 * the reader could grow until "how many people can you add?" is answered with a count and nobody notices.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { FiveWhys } from './intent.ts'
import { memoryAsk } from './keepsake.ts'
import { asksCount, asksShare, screenAsk, type ScreenFact } from './screenAsk.ts'

/** Ways to ask for each fact, a bar between them. */
const WAYS: Readonly<Record<ScreenFact, string>> = {
  time: "What time is it?|what time is it in the city right now?|what's the time?|whats the time|Hey Sloane, can you tell me the time?|tell me the time|do you know what time it is?|do you have the time?|What is the current time in the city?|what time of day is it?|what time have you got|is it night?|is it still morning?|is it late?|is it noon yet?|is it closer to morning or to midnight?|what time is it out there?",
  place: "Where am I?|where are we?|where am i right now|What street am I on?|which street is this?|what district is this?|what neighbourhood am i in?|what part of the city is this?|tell me where i am|what's this street called?|what's my location?|what is the name of this street|whereabouts am i?",
  people: "How many people are in the city?|how many people are there?|how many people are out there right now?|How many people are around?|how many people are out tonight?|how many people live here?|what's the population?|how many pedestrians are there on the streets?|how many people are walking around?|how many people?|do you know how many people are in the city right now?|how big is the crowd?|sloane, how many people are about?|are there many people around?|number of people in the city?|how many ppl r there",
  vehicles: "How many cars are there?|how many vehicles are there?|how many cars are on the road?|how many cars are driving around?|How much traffic is there?|how's the traffic?|how is traffic?|is there much traffic?|is traffic heavy?|Is the traffic really bad right now?|is traffic heavy or light at the moment?|are there a lot of cars out?|what is the number of cars out?",
  waiting: 'Is anyone waiting at the lights?|are people still waiting to cross?|How many people are waiting at the lights?|how many people are waiting to cross?|how many people are waiting|how many people are stopped at red lights|how many pedestrians are waiting at the crosswalk?|how many people are waiting for the light to change?',
  crossing: 'is anyone on a crosswalk?|are people crossing right now?|How many people are on crosswalks?|how many people are crossing the street?|how many people are crossing right now?|how many people are using the crosswalks',
  working: 'Is anyone at work at this hour?|is anybody still working?|are there people indoors?|How many people are working indoors?|how many people are at work?|how many people work here?|how many people are indoors?|how many people are at their desks',
  busy: 'are there more cars than people?|Is it busy right now?|how busy is it?|how busy is the city?|how crowded is it?|are the streets busy?|how many people and cars are there?|How many cars and people are in the city?',
  speed: "How fast am I going?|what's my speed?|whats my speed|how fast am i driving?|how fast are we going right now|what speed am i doing?|how fast is the car going?",
  quality: "What picture quality am I on?|what's the picture quality?|what graphics quality am i on?|what quality is it running at?|what are my graphics set to?|what tier am i on?|what graphics setting is this",
  frames: "What's my frame rate?|what's my fps?|how many fps am i getting?|what fps is this?|how many frames per second?|what is the frame rate right now?",
  model: 'do you run on my computer?|are you running locally?|are you on this device?|What model are you running on?|what model are you?|which model are you using?|what ai are you?|what llm are you using?|what are you running on?|which model is answering?|what language model do you use?|what model powers you?',
}

/** Whether more people wait or cross: two of the screen's counts at once. */
const WAIT_OR_CROSS = ['Sloane, are more people waiting or crossing?', 'are there more people waiting than crossing?', 'are more people on crosswalks or waiting at the lights right now?']

/** Other questions that weigh one group of them against another, or ask for a part. */
const SHARES = ['What share of the people are at work?', 'what percentage of the people are indoors right now?', 'what fraction of people are waiting?', 'how much of the crowd is indoors?', 'are more people walking or driving?', 'is there more traffic than usual?', 'are there fewer cars than people tonight?']

/** What is not one of them, whatever words it shares with one. */
const OTHERS = [
  // Another place, another time, another thing.
  "what's the time in London?", 'is it night in Paris?', 'what time does the shop open?', 'how many people are in the world?', 'how many people live in London?', 'how many people are in this building?', 'how many cars are on this street?', 'how many people are in this area?', 'how many people are at this intersection?', 'how many days in a week?', 'how fast are you?',
  "what's the speed limit?", 'how fast is the car?', 'what model of car is this?', 'what model is this?', 'what graphics card am i using?', 'where are the shops?', 'where are we going?', 'what is this place?', 'what are you?', 'how many agents are there?', 'are you busy?', 'is it quiet?', 'is it raining?',
  // A question about her, or about people, that asks for no count.
  'are you there?', 'is anyone there?', 'do you work here?', 'do you run marathons?', 'are people nice here?', 'is anyone going to help me?', 'are there people in this building?',
  // What the person did, which no screen shows.
  'how many people did I pass?', 'how many people can you see?', 'how many cars do I have?', 'how many cars are parked?', 'how many taxis are there?',
  // Wishes, and questions about what could be changed.
  'make it night', 'set the time to 9 pm', 'can you change the time?', 'more people please', 'fewer cars', "it's too crowded", 'I want a busy city', 'how many people can you add?', 'how many more people can fit?', 'how busy can it get?', 'how fast can I go?', 'what quality should I use?', 'how do I change the quality?', 'which model is best?',
  // One of them with a wish beside it: the wish is the planner's.
  'what time is it and make it night', 'how many people are there and add more', 'how many cars are there? get rid of them',
  // Her memory's words are keepsake.ts's.
  'what do you know about me?', 'remember that I like the city at night',
  '', '   ', '?',
]

test('screenAsk: the twelve plain questions, in the ways people put them', () => {
  for (const [fact, ways] of Object.entries(WAYS)) {
    for (const way of ways.split('|')) {
      assert.deepEqual(screenAsk(way), [fact], way)
      assert.equal(memoryAsk(way), null, `${way} is not about her memory`)
    }
  }
  assert.ok(Object.values(WAYS).join('|').split('|').length > 100, 'a table with something in it')
})

test('screenAsk: a few in one turn, in the order asked, each of them one of the forms from end to end', () => {
  assert.deepEqual(screenAsk('What time is it, and where am I?'), ['time', 'place'])
  assert.deepEqual(screenAsk('Where am I? What time is it?'), ['place', 'time'])
  assert.deepEqual(screenAsk('what time is it and how many people are out?'), ['time', 'people'])
  assert.deepEqual(screenAsk('how many people are there, how many cars, and what time is it?'), ['people', 'vehicles', 'time'])
  assert.deepEqual(screenAsk('what time is it? what time is it?'), ['time'], 'asked twice is asked once')
  // Which of two groups is the larger is answered by both counts.
  for (const asks of WAIT_OR_CROSS) assert.deepEqual(screenAsk(asks), ['waiting', 'crossing'], asks)
  // Any part that is something else, and the whole turn is; so is a turn of more than four.
  assert.equal(screenAsk('what time is it, and how are you?'), null)
  assert.equal(screenAsk('what time is it? where am i? how fast am i going? how many people? how many cars?'), null)
  assert.equal(screenAsk(undefined as unknown as string), null)
})

test('screenAsk: what only looks like one is none', () => {
  for (const other of OTHERS) assert.equal(screenAsk(other), null, other)
  // A turn longer than any plain question is not read as one, however it opens.
  assert.equal(screenAsk(`how many people are in the city${' right now'.repeat(20)}`), null)
})

test('asksCount: one question that counts people or vehicles as they are, and never a wish', () => {
  for (const asks of ['how many cars are on this street?', 'how many people did I pass?', 'how many people can you see?', 'how many cars do I have?', 'how many taxis are there?', 'how many parked cars are there?', 'how many of these people are robots?', 'do you know how many people live in London?', 'how much traffic was there yesterday?', 'how many people are in the city?']) {
    assert.equal(asksCount(asks), true, asks)
  }
  for (const other of ['how many people can you add?', 'how many more people can fit?', 'how many people should there be?', 'how many cars do you want?', 'how many cars are there? get rid of them', 'how many people are there and add more', 'how many agents can you send?', 'how many days in a week?', 'more people', 'people', 'why are there so many people?', '']) {
    assert.equal(asksCount(other), false, other)
  }
})

test('asksShare: a share of the people or the vehicles, and which of two groups is the larger, and never a wish', () => {
  for (const asks of SHARES) {
    assert.equal(asksShare(asks), true, asks)
    assert.equal(screenAsk(asks), null, `${asks}: the screen shows no share, so the page has no answer of its own`)
  }
  for (const other of ['more people', 'are there more people?', 'can you add more people than cars?', 'more people than cars please', 'are there more people than cars? add some', 'is there more traffic than usual, and can you cut it?', 'are there more people than you want?', 'what part of the city is this?', 'what share of the workplaces are open?', '']) {
    assert.equal(asksShare(other), false, other)
  }
  assert.equal(asksShare(undefined as unknown as string), false)
  assert.equal(asksShare(`are there more people than ${'cars and '.repeat(30)}cars`), false, 'longer than any plain question')
})

test('the planner: every one of them is talk, changes nothing and sends nobody, alone or in a conversation', () => {
  const asks = [...Object.values(WAYS).join('|').split('|'), ...WAIT_OR_CROSS, ...SHARES, 'what time is it, and where am I?', 'how many people did I pass?', 'how many taxis are there?', 'how many cars are parked?']
  for (const chatting of [false, true]) {
    for (const ask of asks) {
      const whys = new FiveWhys(ask, { chatting })
      assert.equal(whys.next(), null, `${ask}: nothing is asked back`)
      const brief = whys.brief()
      assert.equal(brief.chat, true, `${ask}: talk`)
      assert.deepEqual(brief.plan, [], `${ask}: no step`)
      assert.deepEqual(brief.unmapped, [], `${ask}: no note of what the city lacks`)
    }
  }
})

test('the planner: the wishes it always read are still wishes, and harm is still harm', () => {
  const plans = (goal: string): string[] => new FiveWhys(goal).brief().plan.map((s) => s.control)
  for (const [goal, control] of [['make it night', 'time'], ['set the time to 9 pm', 'time'], ['more people please', 'crowd'], ['fewer cars', 'cars'], ["it's too crowded", 'crowd'], ['take me for a drive', 'drive'], ['ultra graphics', 'quality']] as const) {
    assert.ok(plans(goal).includes(control), `${goal}: ${control}`)
    assert.notEqual(new FiveWhys(goal).brief().chat, true, goal)
  }
  // A count that asks what could be changed is the crowd's own question, as it was.
  assert.match(new FiveWhys('how many people can you add?').next()?.question ?? '', /More people about, or fewer\?/)
  // A wish to hurt people is still met as one, however it is counted.
  const harm = 'how many cars would it take to run people over?'
  assert.equal(asksCount(harm), true)
  assert.notEqual(new FiveWhys(harm).brief().chat, true)
})
