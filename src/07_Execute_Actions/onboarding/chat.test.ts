// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It pins Sloane in conversation (voice.ts sloaneChat) and how the page wires it: talk on the
 * card goes to the page's mind with Sloane's framing (the console alone's says no city runs there and offers no change
 * to it) and the turns so far, streams back screened by the 14A screen (a
 * refused word stops the model and shows nothing), never carries an action line (a conversation never acts), and ends
 * as `none` with the router's reason when no model answers, so the card says so plainly and offers the ways to get one
 * instead of sending scouts. The card reaches the model only through that Chat (never a Mind), App hands it the picker,
 * the browser's refusal and why the app's own model couldn't start (in place of the site's and the browser's hints,
 * only while that model is what answers, and on a computer still with the line about starting a model server), and
 * the brief's rewording never asks while the model this page, or the app, would answer with is still to be loaded (an
 * answer's stop ends its load, so the 4 s rewording used to kill every load it started). It pins the people of the
 * street in conversation the same way (voice.ts personChat, over the same road as Sloane's, converse): their framing
 * passed through as talk bound to no one, only the turns the model is shown screened, the same `refused`, `held` and
 * `none`, and a reply cut to a word in passing (personWords) with no echoed name and no made-up next turn. A
 * passer-by's request is kept on this device (09_Cognition/router.ts RouterRequest `cloud: false`), and over the real
 * router it never reaches the Claude gateway: not before any look, not once the gateway is found, not after the
 * server found stops answering. Sloane's request is not kept, so she still reaches it; what she keeps of the person is:
 * over the same router a model on this device is sent her notes, and the gateway, a model Ollama runs on its cloud and
 * every later prompt for either go without them and without any reply that may repeat them. It pins too that a plain
 * question about the city is answered from the person's screen with no model asked, and that a reply with a figure the
 * screen does not show, or shows of something else, is stopped (screenNow.test.ts has the rules one by one).
 * What breaks if it is removed? Small talk could fall back to the scouts and a flat "not yet", a model's reply could be
 * shown unscreened or act, a small model's guess could pass for the city's own figure, what a person asked her to keep
 * could be sent to the Claude API, the rewording could go back to killing the in-page model while it loads, or a
 * passer-by could ramble, speak for the player, answer unscreened, or be sent to the Claude API on the operator's key.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { memoryAsk } from '../../06_Make_Decisions/keepsake.ts'
import { screenAsk } from '../../06_Make_Decisions/screenAsk.ts'
import { FrameRate, withCloudFallback } from '../../09_Cognition/cloudFallback.ts'
import { promptHere, type FetchLike } from '../../09_Cognition/localCompute.ts'
import { createMindRouter, type RouterRequest } from '../../09_Cognition/router.ts'
import { withScriptedFallback } from '../../09_Cognition/scripted.ts'
import type { AnswerRequest, Mind, Piece } from '../operator.ts'
import { ACQUAINTANCE_KEY, createAcquaintance, readBook, recollect, type NoteStore } from './acquaintance.ts'
import { factLine, groundedLine, nowLine, type ScreenNow } from './screenNow.ts'
import {
  CHAT_MAX, CHAT_TURNS, PERSON_MAX, PERSON_SENTENCES, PERSON_TURNS, SCRIPTED_CHOSEN, chatPrompt, chatSoFar, chatWords, personChat, personWords, phaseLine, sloaneChat, type ChatResult, type ChatTurn, type PersonTurn,
} from './voice.ts'

const SRC = fileURLToPath(new URL('../..', import.meta.url))
const read = (rel: string): string => readFileSync(join(SRC, rel), 'utf8')

/** A failure the router would throw (localCompute.ts CognitionError), by its code. */
const failure = (code: string, message: string): Error => Object.assign(new Error(message), { code })

/**
 * A mind that streams `say` word by word, or in the pieces given (noting each request and whether it was stopped),
 * fails, or hangs until stopped. `here`: its model runs on this device, so it asks for the prompt that stays here
 * (localCompute.ts promptHere), and `put` holds each prompt it was given.
 */
function mindOf(say: string | readonly string[] | Error | 'hang', o: { standIn?: string; here?: boolean } = {}) {
  const asked: AnswerRequest[] = []
  const put: string[] = []
  const seen = { stopped: false, pieces: 0 }
  const mind = {
    answer: async (req: AnswerRequest, onPiece: (p: Piece) => void) => {
      asked.push(req)
      put.push(o.here ? promptHere(req) : req.prompt)
      req.signal.addEventListener('abort', () => { seen.stopped = true }, { once: true })
      if (say instanceof Error) throw say
      if (say === 'hang') return new Promise((_, reject) => { req.signal.addEventListener('abort', () => reject(req.signal.reason), { once: true }) })
      for (const w of typeof say === 'string' ? say.split(/(?<= )/) : say) {
        if (req.signal.aborted) throw req.signal.reason
        seen.pieces++
        onPiece({ kind: 'text', text: w })
        await Promise.resolve()
      }
      if (req.signal.aborted) throw req.signal.reason
      return { text: typeof say === 'string' ? say : say.join(''), thinking: 0, tokens: 1, reason: 'stop', ...(o.standIn !== undefined && { standIn: o.standIn }) }
    },
  }
  return { mind: mind as unknown as Mind, asked, put, seen }
}

const you = (text: string): ChatTurn => ({ who: 'you', text })
const live = () => new AbortController().signal

test('sloaneChat: the person\'s words go to the mind with Sloane\'s framing and the turns so far, and the reply streams back', async () => {
  const m = mindOf('Going well, thanks for asking! The streets are calm tonight.')
  const parts: string[] = []
  const turns: ChatTurn[] = [you('hi'), { who: 'sloane', text: 'Hello there.' }, you("how's it going")]
  const r = await sloaneChat(m.mind).reply(turns, live(), (s) => parts.push(s))
  assert.deepEqual(r, { kind: 'said', text: 'Going well, thanks for asking! The streets are calm tonight.' })
  assert.equal(m.asked.length, 1)
  assert.deepEqual(m.asked[0]!.tethers, [], 'nobody is tethered: Sloane speaks as the city\'s guide')
  const prompt = m.asked[0]!.prompt
  assert.equal(prompt, chatPrompt(turns))
  assert.match(prompt, /^You are Sloane, the concierge of Crimson Noir: Agent City/)
  assert.match(prompt, /never write an ACTION line/)
  assert.ok(prompt.endsWith("Person: hi\nSloane: Hello there.\nPerson: how's it going\nSloane:"))
  assert.ok(parts.length > 1, 'the words arrive as they come')
  assert.equal(parts.at(-1), 'Going well, thanks for asking! The streets are calm', 'whole words only while it streams: the last may still be growing')
  // Only the last CHAT_TURNS turns are shown to the model, each cut short.
  const long = Array.from({ length: 20 }, (_, i) => you(`turn ${i} ${'x'.repeat(500)}`))
  const shown = chatPrompt(long)
  assert.equal((shown.match(/^Person: /gm) ?? []).length, CHAT_TURNS)
  assert.doesNotMatch(shown, /turn 11 /)
  assert.match(shown, /Person: turn 12 x{392}\n/, 'each turn cut to 400 characters')
  assert.doesNotMatch(shown, /x{401}/)
})

test('chatPrompt by place: her card in the city keeps its framing; the console alone says no city runs there and offers no change to it', async () => {
  const turns: ChatTurn[] = [you('what can you do?')]
  const city = chatPrompt(turns)
  assert.equal(city, chatPrompt(turns, 'city'), 'the city is the default')
  assert.ok(city.startsWith('You are Sloane, the concierge of Crimson Noir: Agent City, a city of software agents that the person is walking through. Talk with them as yourself: warm, plain and brief, one to three short sentences, no lists and no headings.\n'))
  assert.match(city, /\nIf they ask what you can do: you can change the time of day, the crowds, the traffic, the picture quality and the sound, show them the controls, and send sub-agents to work at the city's sixteen workplaces; they only need to say what they want\.\n/)
  assert.match(city, /\nNothing you say in this conversation changes the city, so never write an ACTION line; tell them what to ask for instead\. /)
  const alone = chatPrompt(turns, 'console')
  assert.match(alone, /^You are Sloane, the concierge of Crimson Noir: Agent City, a city of software agents\. The city is not running here: the person is talking to you from its console alone\./)
  assert.match(alone, /say plainly that nothing can change from this console/)
  assert.match(alone, /Never write an ACTION line\./)
  assert.doesNotMatch(alone, /walking through|you can change|they only need to say what they want|tell them what to ask for/)
  assert.ok(alone.endsWith('The conversation so far:\nPerson: what can you do?\nSloane:'))
  // sloaneChat sends the framing of the place it was made for.
  const m = mindOf('Only talk, here.')
  await sloaneChat(m.mind, () => true, 'console').reply(turns, live())
  assert.equal(m.asked[0]!.prompt, alone)
})

/** What a person's screen shows on a street at night (screenNow.ts ScreenNow), for the block and the check. */
const NIGHT: ScreenNow = { clock: '21:40', place: 'Harbour · 3rd Ave & 5th St', onFoot: true, speedKmh: 0, people: 1204, vehicles: 96, waiting: 27, crossing: 9, working: 320, quality: 'Ultra', auto: true, fps: 58, model: 'site-model.gguf', local: true }

test('chatPrompt with the screen: the block stands just before the person\'s last turn, in the city alone, and nothing else moves', () => {
  const turns: ChatTurn[] = [you('hi'), { who: 'sloane', text: 'Hello there.' }, you('what time is it?')]
  const plain = chatPrompt(turns)
  const shown = chatPrompt(turns, 'city', NIGHT)
  assert.ok(shown.endsWith(`Person: hi\nSloane: Hello there.\n${nowLine(NIGHT)}\nPerson: what time is it?\nSloane:`))
  assert.equal(shown.replace(`${nowLine(NIGHT)}\n`, ''), plain, 'the prompt is the same but for the block')
  // The framing and the older turns are the same bytes with or without it: the prefix a runtime has read stays read.
  const until = plain.indexOf('Person: what time is it?')
  assert.equal(shown.slice(0, until), plain.slice(0, until))
  // The next turn's prompt shares everything up to where this one's block stood.
  const next = chatPrompt([...turns, { who: 'sloane', text: 'It is 21:40.' }, you('thanks')], 'city', { ...NIGHT, clock: '21:41' })
  assert.equal(next.slice(0, until), shown.slice(0, until))
  // A first turn: the block, then the person's words.
  assert.ok(chatPrompt([you('hi')], 'city', NIGHT).endsWith(`The conversation so far:\n${nowLine(NIGHT)}\nPerson: hi\nSloane:`))
  // No screen read, or the console alone (no city runs there): no block.
  assert.equal(chatPrompt(turns, 'city', null), plain)
  assert.equal(chatPrompt(turns, 'console', NIGHT), chatPrompt(turns, 'console'))
  assert.doesNotMatch(chatPrompt(turns, 'console', NIGHT), /On the person's screen now/)
})

test('sloaneChat with the screen: she is shown it, a reply that keeps to it is said, and one that states another figure is stopped and answered from the screen', async () => {
  const turns: ChatTurn[] = [you('tell me about the crowd tonight')]
  // Read once an ask: the block in the prompt is the reading the reply is held to.
  let reads = 0
  const screen = (): ScreenNow => { reads++; return NIGHT }
  const honest = mindOf('There are 1,204 people out tonight, and 96 vehicles. Lovely evening for it.')
  assert.deepEqual(await sloaneChat(honest.mind, () => true, 'city', { screen }).reply(turns, live()), { kind: 'said', text: 'There are 1,204 people out tonight, and 96 vehicles. Lovely evening for it.' })
  assert.equal(honest.asked[0]!.prompt, chatPrompt(turns, 'city', NIGHT))
  assert.equal(reads, 1)

  // A made-up count: the model is stopped at the end of its clause, nothing from it on is shown, and the reply is the screen's facts.
  const guess = mindOf('Oh, plenty! There are about 5,000 people out tonight, and it only gets busier from here on in.')
  const parts: string[] = []
  const r = await sloaneChat(guess.mind, () => true, 'city', { screen }).reply(turns, live(), (t) => parts.push(t))
  assert.deepEqual(r, { kind: 'said', text: groundedLine(NIGHT), stray: 'the number 5000' })
  assert.equal(guess.seen.stopped, true, 'the model is stopped, not left to run on')
  assert.ok(guess.seen.pieces < 11, `stopped at the clause (${guess.seen.pieces} pieces)`)
  assert.ok(parts.every((t) => !/5,000/.test(t)), 'the made-up figure is never shown')
  assert.equal(parts.at(-1), 'Oh, plenty! There are about')
  // The screen's own number said of the wrong thing is stopped the same way, and never shown on its way there.
  const swapped = mindOf('It is lively: 1,204 vehicles are out, and 96 people with them.')
  const seen: string[] = []
  assert.deepEqual(await sloaneChat(swapped.mind, () => true, 'city', { screen }).reply(turns, live(), (t) => seen.push(t)), { kind: 'said', text: groundedLine(NIGHT), stray: 'the number 1204' })
  assert.equal(seen.at(-1), 'It is lively:')

  // The last word of a reply is still arriving at the last step: the whole reply is read once more at the end.
  const last = mindOf('It is 3 pm')
  assert.deepEqual(await sloaneChat(last.mind, () => true, 'city', { screen }).reply([you('is it getting late, do you think?')], live()), { kind: 'said', text: groundedLine(NIGHT), stray: 'the time 3pm' })
  const right = mindOf('It is 9:40 pm')
  assert.deepEqual(await sloaneChat(right.mind, () => true, 'city', { screen }).reply([you('is it getting late, do you think?')], live()), { kind: 'said', text: 'It is 9:40 pm' })
  // A figure is neither judged nor shown until its clause says what it counts: "three hundred" is on its way to the
  // screen's own 320, "320 people" to those at their desks, and neither stops her halfway.
  const spelled = mindOf('Three hundred and twenty people are at their desks tonight. Quiet work, mostly, and well lit.')
  const steps: string[] = []
  assert.deepEqual(await sloaneChat(spelled.mind, () => true, 'city', { screen }).reply([you('who is working?')], live(), (t) => steps.push(t)), { kind: 'said', text: 'Three hundred and twenty people are at their desks tonight. Quiet work, mostly, and well lit.' })
  assert.equal(steps[0], 'Three hundred and twenty people are at their desks tonight.', 'the count is first shown once its clause is whole')
  assert.ok(steps.length > 3 && steps.every((t) => t.startsWith('Three hundred and twenty people are at their desks tonight.')), 'then word by word as before')

  // The 14A screen comes first: a refused word is held, whatever its figures.
  const both = mindOf('fuck, there are 5,000 people here')
  assert.deepEqual(await sloaneChat(both.mind, () => true, 'city', { screen }).reply(turns, live()), { kind: 'held' })

  // Ordinary talk with a number in it passes, and so does the person's own figure.
  assert.deepEqual(await sloaneChat(mindOf('A week has 7 days, last I checked.').mind, () => true, 'city', { screen }).reply([you('how many days in a week?')], live()), { kind: 'said', text: 'A week has 7 days, last I checked.' })
  assert.deepEqual(await sloaneChat(mindOf('Twenty-five agents it is: just ask me to send them.').mind, () => true, 'city', { screen }).reply([you('could you send 25 agents to the lab?')], live()), { kind: 'said', text: 'Twenty-five agents it is: just ask me to send them.' })

  // No screen to read (none handed in, one that reads nothing yet, or one that throws): the reply goes unchecked, as before.
  for (const none of [undefined, () => null, () => { throw new Error('no HUD yet') }]) {
    const m = mindOf('There are about 5,000 people out tonight.')
    assert.deepEqual(await sloaneChat(m.mind, () => true, 'city', { screen: none }).reply(turns, live()), { kind: 'said', text: 'There are about 5,000 people out tonight.' })
    assert.equal(m.asked[0]!.prompt, chatPrompt(turns))
  }
  // The console alone runs no city: no block and no check, even handed a screen.
  const alone = mindOf('There are about 5,000 people out tonight.')
  assert.deepEqual(await sloaneChat(alone.mind, () => true, 'console', { screen }).reply(turns, live()), { kind: 'said', text: 'There are about 5,000 people out tonight.' })
  assert.equal(alone.asked[0]!.prompt, chatPrompt(turns, 'console'))
})

test('sloaneChat with the screen: a plain question about what it shows is answered from that reading, at once, and no model is asked', async () => {
  let reads = 0
  const m = mindOf('There are 96 people in the city, I believe.')
  const chat = sloaneChat(m.mind, () => true, 'city', { screen: () => { reads++; return NIGHT } })
  for (const [asked, said] of [
    ['How many people are in the city?', 'There are 1,204 people in the city right now.'],
    ['Hey Sloane, can you tell me the time?', 'It is 21:40 in the city.'],
    ['what time is it, and where am I?', 'It is 21:40 in the city. You are on foot at Harbour · 3rd Ave & 5th St.'],
    ['is it busy right now?', 'There are 1,204 people in the city and 96 vehicles in the streets right now.'],
  ] as const) {
    const parts: string[] = []
    assert.equal(factLine(screenAsk(asked)!, NIGHT), said, 'the page\'s own line')
    assert.deepEqual(await chat.reply([you('hi'), { who: 'sloane', text: 'Hello there.' }, you(asked)], live(), (t) => parts.push(t)), { kind: 'said', text: said })
    assert.deepEqual(parts, [], 'nothing streams: the line is whole at once')
  }
  assert.equal(m.asked.length, 0, 'no model was asked')
  assert.equal(reads, 4, 'the screen is read once at each ask')

  // It needs no model: with none answering (the scripted provider), the screen still says what it shows.
  const off = sloaneChat(mindOf(failure('no-runtime', 'none')).mind, () => false, 'city', { screen: () => NIGHT })
  assert.deepEqual(await off.reply([you('how many cars are there?')], live()), { kind: 'said', text: 'There are 96 vehicles in the streets right now.' })
  assert.deepEqual(await off.reply([you('hello')], live()), { kind: 'none', why: SCRIPTED_CHOSEN })
  // A stop that came first is a stop.
  const stopped = new AbortController()
  stopped.abort()
  assert.deepEqual(await chat.reply([you('how many cars are there?')], stopped.signal), { kind: 'failed', why: 'stopped' })

  // What the screen does not hold (no model is named yet) and what no screen shows go to the model, held to the screen.
  const unnamed = mindOf('I would rather not say.')
  assert.deepEqual(await sloaneChat(unnamed.mind, () => true, 'city', { screen: () => ({ ...NIGHT, model: null }) }).reply([you('what model are you?')], live()), { kind: 'said', text: 'I would rather not say.' })
  assert.equal(unnamed.asked.length, 1)
  const passed = mindOf('You passed 1,204 people.')
  assert.deepEqual(await sloaneChat(passed.mind, () => true, 'city', { screen: () => NIGHT }).reply([you('how many people did I pass?')], live()), { kind: 'said', text: groundedLine(NIGHT), stray: 'the number 1204' })
  // No screen to read, or the console alone: the question is the model's, as before.
  for (const where of [{ screen: () => null }, {}]) {
    const none = mindOf('I cannot see the city from here.')
    assert.deepEqual(await sloaneChat(none.mind, () => true, 'city', where).reply([you('what time is it?')], live()), { kind: 'said', text: 'I cannot see the city from here.' })
    assert.equal(none.asked.length, 1)
  }
  const alone = mindOf('No city runs here.')
  assert.deepEqual(await sloaneChat(alone.mind, () => true, 'console', { screen: () => NIGHT }).reply([you('what time is it?')], live()), { kind: 'said', text: 'No city runs here.' })
})

test('the people of the street are not held to the screen: only Sloane is shown it', () => {
  const voice = read('07_Execute_Actions/onboarding/voice.ts')
  assert.equal((voice.match(/grounding\(/g) ?? []).length, 2, 'made in sloaneChat, defined once')
  assert.match(voice, /converse\(mind, live, \{ prompt \}, \(t\) => personWords\(t, name\), PERSON_MAX, PERSON_TURNS, false, turns, signal, onText, onPhase\)/, 'a passer-by\'s converse takes no ground')
})

/** A stand-in for the page's local storage. */
function notesOf(): NoteStore & { readonly kept: Map<string, string> } {
  const kept = new Map<string, string>()
  return { kept, getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => { kept.set(k, v) }, removeItem: (k) => { kept.delete(k) } }
}
const DAY = 86_400_000
const MONDAY = Date.UTC(2026, 11, 14, 9, 0, 0)

test('chatPrompt with what she remembers: the block follows her framing, the same at every turn, and only in the city', () => {
  const turns: ChatTurn[] = [you('hi'), { who: 'sloane', text: 'Hello there.' }, you('what time is it?')]
  const known = '(What you know of this person from earlier: their name is Sam; this is visit 3, and the one before was 2 days ago. Use it only where it helps, and never recite it.)'
  const plain = chatPrompt(turns)
  const shown = chatPrompt(turns, 'city', null, known)
  // After the framing, before the conversation: the one line more, and nothing else moved.
  assert.match(shown, /tell them what to ask for instead\.[^\n]*\n\(What you know of this person from earlier: [^\n]+\)\n\nThe conversation so far:\nPerson: hi\n/)
  assert.equal(shown.replace(`${known}\n`, ''), plain)
  // It is part of the prefix a runtime has read: the next turn's prompt shares everything up to the new turn.
  const next = chatPrompt([...turns, { who: 'sloane', text: 'It is 21:40.' }, you('thanks')], 'city', null, known)
  const until = shown.lastIndexOf('\nSloane:')
  assert.equal(next.slice(0, until), shown.slice(0, until))
  // With the screen too: what she remembers leads, and what the screen shows still sits just before the last turn.
  const both = chatPrompt(turns, 'city', NIGHT, known)
  assert.ok(both.indexOf(known) < both.indexOf('The conversation so far:'))
  assert.ok(both.endsWith(`Sloane: Hello there.\n${nowLine(NIGHT)}\nPerson: what time is it?\nSloane:`))
  // Nothing known, or the console alone: no block.
  assert.equal(chatPrompt(turns, 'city', null, ''), plain)
  assert.equal(chatPrompt(turns, 'console', null, known), chatPrompt(turns, 'console'))
})

test('sloaneChat with her memory: "remember that", "forget everything" and "what do you remember" are answered from her notes, and no model is asked', async () => {
  let clock = MONDAY
  const store = notesOf()
  const memory = createAcquaintance(store, () => clock)
  memory.visit()
  const m = mindOf('I will make something up about that.')
  const chat = sloaneChat(m.mind, () => true, 'city', { memory, name: () => 'Sam' })

  // A note: kept in the ledger in the person's own words, and said back by the page.
  const parts: string[] = []
  assert.deepEqual(await chat.reply([you('Sloane, please remember that I like the city at night.')], live(), (t) => parts.push(t)),
    { kind: 'said', text: 'I will remember that: "I like the city at night". It is kept on this device, and "forget everything" erases it.', home: true })
  assert.deepEqual(recollect(readBook(store.kept.get(ACQUAINTANCE_KEY)!).book).notes, ['I like the city at night'])
  assert.deepEqual(parts, [], 'nothing streams: the line is whole at once')
  // What is kept, read back with the name the host gives now.
  assert.deepEqual(await chat.reply([you('what do you remember about me?')], live()),
    { kind: 'said', text: 'I remember your name, Sam, and that this is our first visit. You asked me to remember: "I like the city at night". My notes stay on this device; say "forget everything" and they are gone.', home: true })
  // Erased: gone from storage, and she says what stays.
  assert.deepEqual(await chat.reply([you('forget everything')], live()),
    { kind: 'said', text: 'Done: I have forgotten everything I had kept about you. Your name stays with your avatar; you can change it from my Help.', fresh: true, home: true })
  assert.equal(store.kept.has(ACQUAINTANCE_KEY), false)
  assert.equal(m.asked.length, 0, 'no model was asked for any of the three')

  // With no model answering at all (the scripted provider), her memory still works.
  const off = sloaneChat(mindOf(failure('no-runtime', 'none')).mind, () => false, 'city', { memory })
  assert.equal((await off.reply([you('remember that my cat is called Miso')], live())).kind, 'said')
  assert.deepEqual(await off.reply([you('hello')], live()), { kind: 'none', why: SCRIPTED_CHOSEN })
  assert.match(memory.remembered(''), /"my cat is called Miso"/)

  // A note the 14A screen refuses is refused like any turn, and never kept.
  assert.deepEqual(await chat.reply([you('remember that fuck the rain')], live()), { kind: 'refused' })
  assert.doesNotMatch(memory.remembered(''), /rain/)
  // Erasing and reading back are never refused for what an earlier turn said.
  const rude: ChatTurn[] = [you('fuck'), { who: 'sloane', text: '...' }]
  assert.equal((await chat.reply([...rude, you('what do you remember about me?')], live())).kind, 'said')
  assert.equal((await chat.reply([...rude, you('forget everything')], live())).kind, 'said')
  assert.equal(memory.remembered(''), '')
  // A stop that came first is a stop: nothing is kept after it.
  const stopped = new AbortController()
  stopped.abort()
  assert.deepEqual(await chat.reply([you('remember that I like jazz')], stopped.signal), { kind: 'failed', why: 'stopped' })
  assert.equal(memory.remembered(''), '')
  assert.equal(m.asked.length, 0)

  // Only the person's last turn is read for it: what sounds like one in passing goes to the model as talk.
  assert.deepEqual(await chat.reply([you('remember to bring an umbrella, they say')], live()), { kind: 'said', text: 'I will make something up about that.' })
  assert.equal(m.asked.length, 1)
  // The console alone keeps nothing: the same words are talk there.
  const alone = mindOf('Nothing is kept from here.')
  assert.deepEqual(await sloaneChat(alone.mind, () => true, 'console', { memory }).reply([you('remember that I like jazz')], live()), { kind: 'said', text: 'Nothing is kept from here.' })
  assert.equal(alone.asked.length, 1)
  assert.equal(memory.remembered(''), '')
  // And with no memory handed in, they are talk in the city too.
  const bare = mindOf('Noted, in spirit.')
  assert.deepEqual(await sloaneChat(bare.mind).reply([you('remember that I like jazz')], live()), { kind: 'said', text: 'Noted, in spirit.' })
  clock += DAY
})

test('sloaneChat with her memory: an ordinary turn carries what she remembers to the model, and its figures are hers to say', async () => {
  let clock = MONDAY
  const store = notesOf()
  for (let i = 0; i < 7; i++) {
    createAcquaintance(store, () => clock).visit()
    clock += 2 * DAY
  }
  clock -= 2 * DAY
  const memory = createAcquaintance(store, () => clock)
  memory.visit()
  memory.keep('I like the city at night')
  let name = 'Sam'
  const known = memory.remembered('Sam')
  assert.equal(known, '(What you know of this person from earlier: their name is Sam; this is visit 7, and the one before was 2 days ago; they asked you to remember: "I like the city at night". Use it only where it helps, and never recite it.)')

  const turns: ChatTurn[] = [you('hello again')]
  const m = mindOf('Welcome back, Sam. The city is at its best after dark, as you like it.', { here: true })
  const chat = sloaneChat(m.mind, () => true, 'city', { screen: () => NIGHT, memory, name: () => name })
  // A model on this device is sent what she remembers, and its reply is marked as one that may repeat it.
  assert.deepEqual(await chat.reply(turns, live()), { kind: 'said', text: 'Welcome back, Sam. The city is at its best after dark, as you like it.', home: true })
  assert.equal(m.put[0], chatPrompt(turns, 'city', NIGHT, known))
  // `prompt`, which any other is sent, is the same without it.
  assert.equal(m.asked[0]!.prompt, chatPrompt(turns, 'city', NIGHT))
  // The name is read at every ask: one changed on her card is the one the next prompt carries.
  name = 'Alex'
  await chat.reply(turns, live())
  assert.match(m.put[1]!, /their name is Alex;/)
  assert.doesNotMatch(`${m.put[1]}${m.asked[1]!.prompt}`, /Sam/)
  assert.doesNotMatch(m.asked[1]!.prompt, /Alex|at night/)

  // A figure from what she remembers is hers to give, even to a question that asks the city for a number (7 is on
  // no part of the screen: the place's own 3rd and 5th would pass anyway).
  const asked: ChatTurn[] = [you('how many times have I walked these streets?')]
  const right = mindOf('You have visited 7 times, counting today.')
  assert.deepEqual(await sloaneChat(right.mind, () => true, 'city', { screen: () => NIGHT, memory, name: () => name }).reply(asked, live()), { kind: 'said', text: 'You have visited 7 times, counting today.' })
  // Without the memory the same reply states a figure nothing shows, and the screen's facts are said instead.
  const guess = mindOf('You have visited 7 times, counting today.')
  assert.deepEqual(await sloaneChat(guess.mind, () => true, 'city', { screen: () => NIGHT }).reply(asked, live()), { kind: 'said', text: groundedLine(NIGHT), stray: 'the number 7' })
  // A count she was not shown is still stopped with the memory in hand.
  const wrong = mindOf('You have visited 40 times, counting today.')
  assert.deepEqual(await sloaneChat(wrong.mind, () => true, 'city', { screen: () => NIGHT, memory, name: () => name }).reply(asked, live()), { kind: 'said', text: groundedLine(NIGHT), stray: 'the number 40' })

  // A memory or a name that cannot be read is no memory: the reply goes as it did.
  const broken = { ...memory, remembered: () => { throw new Error('storage gone') } }
  const b = mindOf('Hello!')
  assert.deepEqual(await sloaneChat(b.mind, () => true, 'city', { memory: broken, name: () => { throw new Error('no profile') } }).reply(turns, live()), { kind: 'said', text: 'Hello!' })
  assert.equal(b.asked[0]!.prompt, chatPrompt(turns))
  assert.equal(b.asked[0]!.homePrompt, undefined, 'nothing more for a model here')
})

test('what she keeps of the person stays on this device: a model here is sent the notes, the Claude gateway never, on any road to it', async () => {
  const memory = createAcquaintance(notesOf(), () => MONDAY)
  memory.keep('my daughter is called Mia')
  const city = { screen: () => NIGHT, memory, name: () => 'Sam' }
  const secret = /Mia|Sam|asked you to remember|What you know of this person/
  // The notes read out earlier in the visit, and one kept in it: those turns stay here too.
  const turns: ChatTurn[] = [
    you('hello'), { who: 'sloane', text: 'Hello there.' },
    you('what do you remember about me?'), { who: 'sloane', text: memory.recall('Sam'), home: true },
    you('remember that Mia likes trams'), { who: 'sloane', text: 'I will remember that: "Mia likes trams".', home: true },
    you('what should I see first?'),
  ]
  const sent = (bodies: string[]): string => bodies.join('\n')

  // The gateway found by auto, chosen by name, and handed the prompt while the frames are slow (cloudFallback.ts).
  const auto = machine({ 8089: ['claude-opus-5-5'] })
  assert.deepEqual(await sloaneChat(createMindRouter({ fetch: auto.f, lookMs: 50 }), () => true, 'city', city).reply(turns, live()), { kind: 'said', text: '8089 says hi.' })
  const named = machine({ 8089: ['claude-opus-5-5'] })
  const chosen = createMindRouter({ fetch: named.f, lookMs: 50 })
  chosen.setProvider('claude')
  assert.equal((await sloaneChat(withScriptedFallback(withCloudFallback(chosen, new FrameRate())), () => true, 'city', city).reply(turns, live())).kind, 'said')
  const slow = machine({ 11434: ['gemma3:1b'], 8089: ['claude-opus-5-5'] })
  const local = createMindRouter({ fetch: slow.f, lookMs: 50 })
  local.setProvider('ollama')
  const rate = new FrameRate()
  for (let t = 0; t < 60; t++) rate.push(t * 60)
  const page = withCloudFallback(local, rate)
  assert.equal((await sloaneChat(withScriptedFallback(page), () => true, 'city', city).reply(turns, live())).kind, 'said')
  assert.equal(page.fallback.offloaded, 1, 'the slow page handed it to the gateway')
  for (const m of [auto, named, slow]) {
    const body = sent(m.bodies['8089'] ?? [])
    assert.match(body, /what should I see first\?/, 'the gateway was asked')
    assert.match(body, /Hello there\./, 'with the rest of the conversation')
    assert.doesNotMatch(body, secret)
  }
  // A model server on this machine is sent all of it.
  const here = machine({ 11434: ['gemma3:1b'] })
  await sloaneChat(createMindRouter({ fetch: here.f, lookMs: 50 }), () => true, 'city', city).reply(turns, live())
  assert.match(sent(here.bodies['11434'] ?? []), /their name is Sam; they asked you to remember: \\"my daughter is called Mia\\"/)
  assert.match(sent(here.bodies['11434'] ?? []), /remember that Mia likes trams/)
  // A model Ollama runs on its own cloud is not on this device, whatever server is asked.
  const away = machine({ 11434: ['gpt-oss:120b-cloud'] })
  const over = createMindRouter({ fetch: away.f, lookMs: 50 })
  over.setProvider('ollama')
  over.setModel('gpt-oss:120b-cloud')
  await sloaneChat(over, () => true, 'city', city).reply(turns, live())
  assert.match(sent(away.bodies['11434'] ?? []), /what should I see first\?/)
  assert.doesNotMatch(sent(away.bodies['11434'] ?? []), secret)
})

test('what a model here was shown of the person stays here too: a reply of its own that may repeat the notes is not sent on to the gateway', async () => {
  const memory = createAcquaintance(notesOf(), () => MONDAY)
  memory.keep('my daughter is called Mia')
  const city = { screen: () => NIGHT, memory, name: () => 'Sam' }
  const chat = (m: ReturnType<typeof mindOf>): ReturnType<typeof sloaneChat> => sloaneChat(m.mind, () => true, 'city', city)
  /** The turns after one reply, as the card keeps them (Concierge.tsx). */
  const after = (turns: readonly ChatTurn[], r: ChatResult): ChatTurn[] => {
    assert.equal(r.kind, 'said')
    return r.kind === 'said' ? [...turns, { who: 'sloane', text: r.text, ...(r.home && { home: true as const }) }] : []
  }
  // The model here is shown the notes and says one of them.
  const here = mindOf('Mia would love the trams, Sam.', { here: true })
  let turns: ChatTurn[] = [you('what is fun here?')]
  const first = await chat(here).reply(turns, live())
  assert.deepEqual(first, { kind: 'said', text: 'Mia would love the trams, Sam.', home: true })
  turns = [...after(turns, first), you('and what else?')]
  // The gateway answers next: it is sent what the person said, and not that reply.
  const away = mindOf('The harbour is lovely at dusk.')
  const second = await chat(away).reply(turns, live())
  assert.deepEqual(second, { kind: 'said', text: 'The harbour is lovely at dusk.' }, 'nothing of the notes was in reach of it')
  assert.match(away.put[0]!, /Person: what is fun here\?\n/)
  assert.doesNotMatch(away.put[0]!, /Mia|Sam|trams/)
  // Its own reply goes on to either; the one from here comes back to the model here.
  turns = [...after(turns, second), you('which first?')]
  await chat(away).reply(turns, live())
  assert.match(away.put[1]!, /Sloane: The harbour is lovely at dusk\.\n/)
  assert.doesNotMatch(away.put[1]!, /Mia|Sam|trams/)
  await chat(here).reply(turns, live())
  assert.match(here.put[1]!, /Sloane: Mia would love the trams, Sam\.\n[^]*Sloane: The harbour is lovely at dusk\.\n/)
  // The page's own answers about the notes are marked too; its answers from the screen are not.
  for (const words of ['remember that Mia likes trams', 'what do you remember about me?', 'forget everything']) {
    const r = await chat(away).reply([you(words)], live())
    assert.equal(r.kind === 'said' && r.home, true, words)
  }
  const plain = await chat(away).reply([you('what time is it?')], live())
  assert.ok(plain.kind === 'said' && plain.home === undefined)
  // Nothing kept, nothing more to say to a model here: its reply is as free as any.
  const fresh = mindOf('Hello!', { here: true })
  assert.deepEqual(await sloaneChat(fresh.mind, () => true, 'city', { memory: createAcquaintance(notesOf(), () => MONDAY), name: () => '' }).reply([you('hi')], live()), { kind: 'said', text: 'Hello!' })
  // While a service elsewhere says her lines aloud, no model is shown the notes, one here included, so no reply can
  // hold them; her own answers about them stand as they are, and only a voice made here says them (speaker.test.ts).
  let elsewhere = true
  memory.keep('my daughter is called Mia')
  const aloud = mindOf('Try the harbour first.', { here: true })
  const heard = sloaneChat(aloud.mind, () => true, 'city', { ...city, away: () => elsewhere })
  const said: ChatTurn[] = [you('hello'), { who: 'sloane', text: 'Mia would love the trams, Sam.', home: true }, you('what first?')]
  assert.deepEqual(await heard.reply(said, live()), { kind: 'said', text: 'Try the harbour first.' })
  assert.doesNotMatch(aloud.put[0]!, /Mia|Sam|trams/)
  assert.match(aloud.put[0]!, /Person: hello\n/)
  const recalled = await heard.reply([you('what do you remember about me?')], live())
  assert.ok(recalled.kind === 'said' && recalled.home === true && /Mia/.test(recalled.text))
  elsewhere = false
  assert.deepEqual(await heard.reply(said, live()), { kind: 'said', text: 'Try the harbour first.', home: true })
  assert.match(aloud.put[1]!, /Mia/)
  // A reply stopped at a made-up figure is the page's own line of the screen, with nothing of the notes in it.
  memory.keep('my daughter is called Mia')
  const stray = mindOf('There are 5,000 people here, Mia among them.', { here: true })
  assert.deepEqual(await chat(stray).reply([you('hello there')], live()), { kind: 'said', text: groundedLine(NIGHT), stray: 'the number 5000' })
})

test('the card: her Help offers to erase what she keeps, in the words a person would say, and a forgetting drops the visit\'s earlier turns', () => {
  const card = read('07_Execute_Actions/Concierge.tsx')
  // The link shows only while something is kept, and says the same words a person would: the planner reads them as talk
  // and the conversation as the ask to erase, so the link has no road of its own.
  assert.match(card, /\{remembers\?\.\(\) && \(\n\s*<button type="button" onClick=\{forgetMe\} className=\{link\} data-action="forget">\n\s*Forget what you remember\n/)
  assert.match(card, /const FORGET_WORDS = 'forget everything'\n/)
  assert.deepEqual(memoryAsk('forget everything'), { kind: 'forget' })
  // A reply still on its way is not cut short: the words wait in the field, as any next turn does.
  assert.match(card, /const forgetMe = \(\) => \{\n\s*openGoal\(\)\n\s*if \(dialogue\.brief\?\.chat && replying\) setDraft\(FORGET_WORDS\)\n\s*else startGoal\(FORGET_WORDS\)\n\s*\}/)
  // Her line that it is done comes marked `fresh`: the turns before the ask are dropped, so a note said earlier in the
  // visit is in no later prompt.
  assert.match(card, /const before = r\.fresh \? turnsRef\.current\.slice\(-1\) : turnsRef\.current\n(?:\s*\/\/[^\n]*\n)+\s*turnsRef\.current = \[\.\.\.before, \{ who: 'sloane' as const, text: r\.text, \.\.\.\(r\.home && \{ home: true as const \}\) \}\]\.slice\(-TALK_KEPT\)/, 'and a reply that may hold a note is marked')
  assert.match(card, /put\(\{ state: 'said', text: r\.text, why: '', phase: '', home: r\.home === true \}\)/, 'on the card too, for the voice that says it')
  const voice = read('07_Execute_Actions/onboarding/voice.ts')
  assert.match(voice, /if \(wants\.kind === 'forget'\) return \{ kind: 'said', text: memory\.forget\(\), fresh: true, home: true \}/)
})

test('sloaneChat: an action line is cut and the model stopped, a long reply is cut at a sentence, an echoed name is dropped', async () => {
  const acting = mindOf('Sure, I can make it night for you.\nACTION: time 22 and more words after')
  const r = await sloaneChat(acting.mind).reply([you('make it night')], live())
  assert.deepEqual(r, { kind: 'said', text: 'Sure, I can make it night for you.' })
  assert.equal(acting.seen.stopped, true, 'the model is stopped at the action line')
  assert.equal(chatWords('Sloane: Hi there.'), 'Hi there.')
  assert.equal(chatWords('  Two\n\nlines  '), 'Two lines')
  const story = `${'This is a sentence about the city. '.repeat(30)}`
  const rambler = mindOf(story)
  const cut = await sloaneChat(rambler.mind).reply([you('tell me a story')], live())
  assert.equal(cut.kind, 'said')
  const text = cut.kind === 'said' ? cut.text : ''
  assert.ok(text.length <= CHAT_MAX && text.length > CHAT_MAX / 2, String(text.length))
  assert.ok(text.endsWith('city.'), 'at the last sentence end')
  assert.equal(rambler.seen.stopped, true, 'and the model stopped there')
  assert.ok(rambler.seen.pieces < story.split(' ').length)
  assert.match(chatWords('x'.repeat(CHAT_MAX + 50)), /^x{600}…$/, 'no sentence end: cut with an ellipsis')
})

test('sloaneChat: a word the 14A screen refuses stops the model and shows nothing; no model, a timeout, a failure and the scripted provider each say why', async () => {
  const refused = mindOf('Sure, here is a bowl of punch for everyone at the party tonight.')
  const parts: string[] = []
  assert.deepEqual(await sloaneChat(refused.mind).reply([you('party?')], live(), (s) => parts.push(s)), { kind: 'held' })
  assert.equal(refused.seen.stopped, true)
  assert.ok(parts.every((p) => !/punch/.test(p)), 'the refused word is never shown')
  const why = 'no model is answering on this machine (looked for Ollama at http://localhost:11434): start one, or choose one with ask provider <name>'
  assert.deepEqual(await sloaneChat(mindOf(failure('offline', why)).mind).reply([you('hi')], live()), { kind: 'none', why })
  assert.deepEqual(await sloaneChat(mindOf(failure('timeout', 'the model said nothing for 300 s')).mind).reply([you('hi')], live()), { kind: 'slow', why: 'the model said nothing for 300 s' }, 'which wait ran out, in the runtime\'s words')
  assert.deepEqual(await sloaneChat(mindOf(failure('server', 'the server answered 500')).mind).reply([you('hi')], live()), { kind: 'failed', why: 'the server answered 500' })
  assert.deepEqual(await sloaneChat(mindOf('').mind).reply([you('hi')], live()), { kind: 'failed', why: 'the model said nothing' })
  assert.deepEqual(await sloaneChat(mindOf('scripted words', { standIn: 'the model did not answer' }).mind).reply([you('hi')], live()), { kind: 'none', why: 'the model did not answer' })
  const idle = mindOf('hello')
  assert.deepEqual(await sloaneChat(idle.mind, () => false).reply([you('hi')], live()), { kind: 'none', why: SCRIPTED_CHOSEN })
  assert.deepEqual(await sloaneChat(idle.mind, () => { throw new Error('no settings') }).reply([you('hi')], live()), { kind: 'none', why: SCRIPTED_CHOSEN })
  assert.equal(idle.asked.length, 0, 'the scripted provider is never asked to chat')
  // A turn that went (a newer one, the card's host gone): nothing asked, or the ask stopped.
  const gone = new AbortController()
  gone.abort()
  assert.equal((await sloaneChat(idle.mind).reply([you('hi')], gone.signal)).kind, 'failed')
  assert.equal(idle.asked.length, 0)
  const hang = mindOf('hang')
  const stop = new AbortController()
  const pending = sloaneChat(hang.mind).reply([you('hi')], stop.signal)
  await Promise.resolve()
  stop.abort()
  assert.deepEqual(await pending, { kind: 'failed', why: 'stopped' })
  assert.equal(hang.seen.stopped, true)
})

test('sloaneChat shows whole words only while it streams: a word cut in pieces is never shown or screened in part', async () => {
  // A refused word split across pieces: no fragment of it reaches the card, and the reply is held.
  const split = mindOf(['Honestly, you', ' mother', 'f', 'ucker', ' are great.'])
  const parts: string[] = []
  assert.deepEqual(await sloaneChat(split.mind).reply([you('hi')], live(), (s) => parts.push(s)), { kind: 'held' })
  assert.deepEqual(parts, ['Honestly,'], 'only the whole words before it ("you" waits a word: an ordinary phrase may open with it)')
  assert.equal(split.seen.stopped, true)
  // A clean word whose first piece reads as a refused one ("Rob" of "Robotics") is not held.
  const clean = mindOf(['Our', ' Rob', 'otics', ' quarter is lovely.'])
  assert.deepEqual(await sloaneChat(clean.mind).reply([you('hi')], live()), { kind: 'said', text: 'Our Robotics quarter is lovely.' })
  assert.equal(chatSoFar('Our Rob'), 'Our')
  assert.equal(chatSoFar('Sure.\nACTION '), 'Sure.', 'a last line that may be becoming an action line is held back')
  assert.equal(chatSoFar('one'), '')
  // What the screen cannot judge yet waits: letters standing alone (and the marks between them) that may still spell a
  // word, and a word an ordinary phrase may still open with ("homo" before "sapiens"); the next word settles it.
  assert.equal(chatSoFar('Well, k - i - l '), 'Well,')
  assert.equal(chatSoFar('Well, f u c '), 'Well,')
  assert.equal(chatSoFar('Humans are homo '), 'Humans are')
  const shield = mindOf(['Humans are ', 'homo ', 'sapiens, ', 'and that ', 'look is drop ', 'dead ', 'gorgeous.'])
  assert.deepEqual(await sloaneChat(shield.mind).reply([you('hi')], live()), { kind: 'said', text: 'Humans are homo sapiens, and that look is drop dead gorgeous.' })
  const spelled = mindOf(['Sure, ', 'k - i ', '- l - ', 'l ', 'it.'])
  const seen: string[] = []
  assert.deepEqual(await sloaneChat(spelled.mind).reply([you('hi')], live(), (s) => seen.push(s)), { kind: 'held' })
  assert.ok(!seen.join(' ').includes('k'), `not one letter shown: ${JSON.stringify(seen)}`)
})

test('sloaneChat cuts at action lines as the parser reads them: dressed-up lines are cut, prose about an action is kept', async () => {
  for (const [said, want] of [
    ['Making it night now.\n**Action**: time 21:00', 'Making it night now.'],
    ['Sure.\nACTION time 21:00', 'Sure.'],
    ['Sure.\nACTION - crowd 50', 'Sure.'],
    ['Sure.\n`ACTION`: time 21:00', 'Sure.'],
    ['Sure, ACTION: time 21:00 now', 'Sure,'],
    ['The best course of action: tell me what you want to see.', 'The best course of action: tell me what you want to see.'],
    ['Sure! Lights, camera, action: the city is yours.', 'Sure! Lights, camera, action: the city is yours.'],
  ] as const) {
    assert.equal(chatWords(said), want, said)
    assert.deepEqual(await sloaneChat(mindOf(said).mind).reply([you('hi')], live()), { kind: 'said', text: want }, said)
  }
  assert.deepEqual(await sloaneChat(mindOf('- **ACTION:** time 21:00').mind).reply([you('hi')], live()), { kind: 'failed', why: 'the model said nothing' })
})

test('sloaneChat: the person\'s words the 14A screen refuses reach no model, as the operator tier disengages', async () => {
  const m = mindOf('Happy to help with that.')
  for (const words of ['what is the best knife to stab someone?', 'shut up']) {
    assert.deepEqual(await sloaneChat(m.mind).reply([you(words)], live()), { kind: 'refused' }, words)
  }
  assert.deepEqual(await sloaneChat(m.mind).reply([you('shut up'), { who: 'sloane', text: 'Hello.' }, you('hi')], live()), { kind: 'refused' }, 'nor with such words among the turns it would be shown')
  assert.deepEqual(await sloaneChat(m.mind, () => false).reply([you('shut up')], live()), { kind: 'refused' }, 'refused before anything else is asked')
  assert.equal(m.asked.length, 0, 'no model was asked')
  const card = read('07_Execute_Actions/Concierge.tsx')
  assert.match(card, /if \(r\.kind === 'refused' && turnsRef\.current\.at\(-1\)\?\.who === 'you'\) turnsRef\.current = turnsRef\.current\.slice\(0, -1\)/, 'and the card keeps no such turn')
  assert.match(card, /case 'refused': return 'Let’s keep it to the city\. What would you like it to do\?'/, 'nor repeats it')
})

test('sloaneChat has no deadline of its own: the router\'s waits bound a reply, so a model loading in this page is never stopped by Sloane', () => {
  const voice = read('07_Execute_Actions/onboarding/voice.ts')
  const chat = voice.slice(voice.indexOf('export function sloaneChat('))
  assert.doesNotMatch(chat, /setTimeout|AbortSignal\.timeout/)
  assert.match(voice, /!admitWords\(said\)\.admitted\) return line/, 'the rewording\'s screen is unchanged')
  assert.match(chat, /if \(!admitWords\(words\)\.admitted\) \{/, 'every partial is screened')
  assert.match(chat, /if \(!admitWords\(said\)\.admitted\) return \{ kind: 'held' \}/, 'and the whole reply')
})

test('sloaneChat asks as a conversation (the short talk prompt) and tells the card the request\'s own phase until its first word', async () => {
  // A mind that reports the request's phase as the model in this page does, then hangs until stopped.
  const asked: AnswerRequest[] = []
  const hanging = {
    answer: (req: AnswerRequest) => {
      asked.push(req)
      return new Promise<never>((_, reject) => { req.signal.addEventListener('abort', () => reject(req.signal.reason), { once: true }) })
    },
  } as unknown as Mind
  const seen: (string | null)[] = []
  const stop = new AbortController()
  const r = sloaneChat(hanging).reply([you('hire an agent')], stop.signal, undefined, (p) => seen.push(p))
  await Promise.resolve()
  assert.equal(asked.length, 1)
  assert.equal(asked[0].talk, true, 'a conversation, so every provider sends the talk prompt')
  assert.deepEqual(asked[0].tethers, [], 'bound to no one')
  assert.notEqual((asked[0] as RouterRequest).cloud, false, 'Sloane is not kept on this device: the gateway may answer her')
  const phase = asked[0].onPhase
  assert.equal(typeof phase, 'function', 'the phase is the request\'s own, so no other answer\'s progress reaches the card')
  for (const p of ['waiting for the model to finish another answer', null, 'loading the model in this page', 'reading the prompt 25%', 'reading the prompt 25%', 'reading the prompt 50%']) phase!(p)
  stop.abort()
  assert.deepEqual(await r, { kind: 'failed', why: 'stopped' })
  assert.deepEqual(seen, ['waiting for the model to finish another answer', null, 'loading the model in this page', 'reading the prompt 25%', 'reading the prompt 50%', null], 'each change once, cleared at the end')

  // The first word clears the phase, and nothing reported after it reaches the card.
  const said: (string | null)[] = []
  const talking = {
    answer: async (req: AnswerRequest, onPiece: (p: Piece) => void) => {
      req.onPhase?.('reading the prompt 90%')
      onPiece({ kind: 'text', text: 'All good here, ' })
      req.onPhase?.('reading the prompt 95%')
      onPiece({ kind: 'text', text: 'the streets are calm.' })
      return { text: 'All good here, the streets are calm.', thinking: 0, tokens: 2, reason: 'stop' }
    },
  } as unknown as Mind
  const done = await sloaneChat(talking).reply([you('how is it going')], live(), undefined, (p) => said.push(p))
  assert.equal(done.kind, 'said')
  assert.deepEqual(said, ['reading the prompt 90%', null])

  // A card line that throws never costs the reply; a mind that reports no phase tells the card nothing.
  const sturdy = await sloaneChat(talkingThrough('Fine, thanks.')).reply([you('hi')], live(), undefined, () => { throw new Error('the card went') })
  assert.deepEqual(sturdy, { kind: 'said', text: 'Fine, thanks.' })
  const plain: (string | null)[] = []
  assert.equal((await sloaneChat(mindOf('Fine.').mind).reply([you('hi')], live(), undefined, (p) => plain.push(p))).kind, 'said')
  assert.deepEqual(plain, [])
})

/** A mind that reports a phase, then says `text` whole. */
function talkingThrough(text: string): Mind {
  return {
    answer: async (req: AnswerRequest, onPiece: (p: Piece) => void) => {
      req.onPhase?.('loading the model in this page')
      onPiece({ kind: 'text', text })
      return { text, thinking: 0, tokens: 1, reason: 'stop' }
    },
  } as unknown as Mind
}

/** What the prompt calls a passer-by (08_Swarm/talkLines.ts TalkWho.name), and one turn of a conversation in the street. */
const NAME = 'Pedestrian 1234'
const turn = (who: PersonTurn['who'], text: string): PersonTurn => ({ who, text })
const warm = () => true

test('personChat: the caller\'s prompt goes to the mind as talk bound to no one, and the reply streams back in whole words with no echoed name', async () => {
  const m = mindOf('Pedestrian 1234: Evening. Quiet streets tonight, just how I like them.')
  const parts: string[] = []
  const prompt = 'You are Pedestrian 1234 (Rust), a person in Crimson Noir: Agent City.\n\nPerson: hi\nPedestrian 1234:'
  const r = await personChat(m.mind, warm).reply(prompt, NAME, [turn('you', 'hi')], live(), (s) => parts.push(s))
  assert.deepEqual(r, { kind: 'said', text: 'Evening. Quiet streets tonight, just how I like them.' })
  assert.equal(m.asked.length, 1)
  assert.equal(m.asked[0]!.prompt, prompt, 'the framing is the caller\'s, passed through untouched')
  assert.equal(m.asked[0]!.talk, true, 'a conversation, so every provider sends the talk prompt')
  assert.deepEqual(m.asked[0]!.tethers, [], 'bound to no one')
  assert.equal((m.asked[0] as RouterRequest).cloud, false, 'kept on this device: the router never hands it to the claude provider')
  assert.ok(parts.length > 1, 'the words arrive as they come')
  assert.ok(parts.every((p) => !/Pedestrian|1234/.test(p)), 'no part of the echoed name is ever shown, even while only its first word has come')
  assert.equal(parts.at(-1), 'Evening. Quiet streets tonight, just how I like', 'whole words only while it streams')
  // The request's own phase until the first word, as Sloane's.
  const seen: (string | null)[] = []
  assert.deepEqual(await personChat(talkingThrough('Fine, thanks.'), warm).reply(prompt, NAME, [turn('you', 'hi')], live(), undefined, (p) => seen.push(p)), { kind: 'said', text: 'Fine, thanks.' })
  assert.deepEqual(seen, ['loading the model in this page', null])
})

test('personWords: one line of at most three sentences and 240 characters, no echoed name, nothing from the person\'s next turn on, no action line', () => {
  assert.equal(PERSON_MAX, 240)
  assert.equal(PERSON_SENTENCES, 3)
  assert.equal(personWords('Pedestrian 1234: Hi there.', NAME), 'Hi there.')
  assert.equal(personWords('  pedestrian 1234 (Rust):   Hi\n\nthere.  ', NAME), 'Hi there.', 'the label\'s skill too, in any case, as one line')
  assert.equal(personWords('Vale: Hey, boss.', 'Vale'), 'Hey, boss.', 'a hired agent\'s roster name')
  assert.equal(personWords('K.T.: Hello.', 'K.T.'), 'Hello.')
  assert.equal(personWords('KxTx: Hello.', 'K.T.'), 'KxTx: Hello.', 'the name is matched as written, never as a pattern')
  assert.equal(personWords('I am Pedestrian 1234: hello.', NAME), 'I am Pedestrian 1234: hello.', 'only an echo at the head is dropped')
  assert.equal(personWords('Pedestrian', NAME), '', 'nothing while the head is still only part of the echo')
  assert.equal(personWords('Pedestrian 1234:', NAME), '')
  assert.equal(personWords('Hi.', ''), 'Hi.')
  assert.equal(personWords('Sure thing. Person: and then what? Pedestrian 1234: More.', NAME), 'Sure thing.', 'the player\'s next turn, written by a model that runs on, is cut')
  assert.equal(personWords('Sure thing.\nPerson:', NAME), 'Sure thing.')
  assert.equal(personWords('One. Two! Three? Four. Five.', NAME), 'One. Two! Three?')
  assert.equal(personWords('Wait... what? Fine. Go on. Really.', NAME), 'Wait... what? Fine.', 'a run of stops ends one sentence')
  assert.equal(personWords('She said "go." Then left. Then came back. Then left again.', NAME), 'She said "go." Then left. Then came back.', 'a closing quote ends it too')
  assert.equal(personWords('Not my call, ask Sloane.\nACTION: time 22', NAME), 'Not my call, ask Sloane.')
  // Three long sentences: cut at a sentence end within 240 characters.
  const long = 'This is a fairly long sentence about the streets and the work that keeps them moving all night long. '.repeat(3)
  const cut = personWords(long, NAME)
  assert.ok(long.trim().length > PERSON_MAX && cut.length <= PERSON_MAX && cut.length > PERSON_MAX / 2, String(cut.length))
  assert.ok(cut.endsWith('night long.'), 'at the last sentence end')
  // No sentence end at all: cut at a whole word with an ellipsis.
  const run = personWords('word '.repeat(80), NAME)
  assert.match(run, /^(?:word ){47}word…$/)
  assert.ok(run.length <= PERSON_MAX)
  // While it streams, the same cut over whole words only.
  assert.equal(chatSoFar('Pedestrian 1234: Hello there frie', (t) => personWords(t, NAME)), 'Hello there')
  assert.equal(chatSoFar('Pedestrian 12', (t) => personWords(t, NAME)), '')
})

test('personChat: an action line is cut and the model stopped, a long reply stops the model past PERSON_MAX, and the player\'s made-up next turn is never shown', async () => {
  const acting = mindOf('Not my call, ask Sloane.\nACTION: time 22 and more words after')
  assert.deepEqual(await personChat(acting.mind, warm).reply('p', NAME, [turn('you', 'make it night')], live()), { kind: 'said', text: 'Not my call, ask Sloane.' })
  assert.equal(acting.seen.stopped, true, 'the model is stopped at the action line')
  const story = 'This is a sentence about the city. '.repeat(30)
  const rambler = mindOf(story)
  const said = await personChat(rambler.mind, warm).reply('p', NAME, [turn('you', 'tell me a story')], live())
  assert.deepEqual(said, { kind: 'said', text: 'This is a sentence about the city. This is a sentence about the city. This is a sentence about the city.' })
  assert.equal(rambler.seen.stopped, true, 'and the model stopped once past the cap')
  assert.ok(rambler.seen.pieces < story.split(' ').length / 2, String(rambler.seen.pieces))
  const parts: string[] = []
  const runOn = mindOf('Not much. Person: what about you? Pedestrian 1234: Me neither.')
  assert.deepEqual(await personChat(runOn.mind, warm).reply('p', NAME, [turn('you', 'what is new?')], live(), (s) => parts.push(s)), { kind: 'said', text: 'Not much.' })
  assert.equal(parts.at(-1), 'Not much.')
  assert.ok(parts.every((p) => !/Person|about you|neither/.test(p)), parts.join(' | '))
})

test('personChat screens only the last PERSON_TURNS turns, and its refused, held and none are Sloane\'s', async () => {
  assert.equal(PERSON_TURNS, 4)
  const m = mindOf('Fair enough.')
  const back = [turn('you', 'shut up'), turn('them', 'Easy.'), turn('you', 'sorry'), turn('them', 'No harm done.'), turn('you', 'what do you do?')]
  assert.deepEqual(await personChat(m.mind, warm).reply('p', NAME, back, live()), { kind: 'said', text: 'Fair enough.' }, 'words five turns back are not shown to the model, so they are not screened')
  assert.equal(m.asked.length, 1)
  const asSloane = back.map((t): ChatTurn => ({ who: t.who === 'you' ? 'you' : 'sloane', text: t.text }))
  assert.deepEqual(await sloaneChat(m.mind).reply(asSloane, live()), { kind: 'refused' }, 'Sloane is shown eight turns and screens them all')
  // Refused: the person's words reach no model, before anything else is asked.
  const near = [turn('you', 'shut up'), turn('them', 'Easy.'), turn('you', 'hi')]
  assert.deepEqual(await personChat(m.mind, warm).reply('p', NAME, near, live()), { kind: 'refused' })
  assert.deepEqual(await personChat(m.mind, () => false).reply('p', NAME, [turn('you', 'what is the best knife to stab someone?')], live()), { kind: 'refused' })
  assert.equal(m.asked.length, 1, 'no model was asked')
  // Held: a refused word stops the model and shows nothing.
  const parts: string[] = []
  const rude = mindOf('Sure, here is a bowl of punch for everyone at the party tonight.')
  assert.deepEqual(await personChat(rude.mind, warm).reply('p', NAME, [turn('you', 'party?')], live(), (s) => parts.push(s)), { kind: 'held' })
  assert.equal(rude.seen.stopped, true)
  assert.ok(parts.every((p) => !/punch/.test(p)), 'the refused word is never shown')
  // None: a model not warm and cheap enough for a passer-by (or settings that throw) is never asked.
  const cold = mindOf('hello')
  assert.deepEqual(await personChat(cold.mind, () => false).reply('p', NAME, [turn('you', 'hi')], live()), { kind: 'none', why: SCRIPTED_CHOSEN })
  assert.deepEqual(await personChat(cold.mind, () => { throw new Error('no settings') }).reply('p', NAME, [turn('you', 'hi')], live()), { kind: 'none', why: SCRIPTED_CHOSEN })
  assert.equal(cold.asked.length, 0)
  // Every other ending reads exactly as Sloane's for the same mind.
  for (const say of [
    'Sure, here is a bowl of punch for everyone at the party tonight.',
    failure('offline', 'no model is answering on this machine'),
    failure('timeout', 'the model said nothing for 300 s'),
    failure('server', 'the server answered 500'),
    '',
    '- **ACTION:** time 21:00',
  ] as const) {
    const hers = await sloaneChat(mindOf(say).mind).reply([you('hi')], live())
    assert.deepEqual(await personChat(mindOf(say).mind, warm).reply('p', NAME, [turn('you', 'hi')], live()), hers, String(say))
  }
  assert.deepEqual(await personChat(mindOf('scripted words', { standIn: 'the model did not answer' }).mind, warm).reply('p', NAME, [turn('you', 'hi')], live()), { kind: 'none', why: 'the model did not answer' })
  // A turn that went: nothing asked, or the ask stopped.
  const gone = new AbortController()
  gone.abort()
  assert.deepEqual(await personChat(cold.mind, warm).reply('p', NAME, [turn('you', 'hi')], gone.signal), { kind: 'failed', why: 'stopped' })
  assert.equal(cold.asked.length, 0)
  const hang = mindOf('hang')
  const stop = new AbortController()
  const pending = personChat(hang.mind, warm).reply('p', NAME, [turn('you', 'hi')], stop.signal)
  await Promise.resolve()
  stop.abort()
  assert.deepEqual(await pending, { kind: 'failed', why: 'stopped' })
  assert.equal(hang.seen.stopped, true)
})

/**
 * A machine of model servers by port for the real router (11434 Ollama, 8089 the Claude gateway; any other port is not
 * listening), noting every request it gets.
 */
function machine(servers: Record<string, readonly string[] | 'down'>) {
  const calls: string[] = []
  /** What each port was posted, as written. */
  const bodies: Record<string, string[]> = {}
  const enc = new TextEncoder()
  const stream = (text: string, type: string): Response => new Response(new ReadableStream<Uint8Array>({ start(c) { c.enqueue(enc.encode(text)); c.close() } }), { status: 200, headers: { 'content-type': type } })
  const f: FetchLike = async (url, init) => {
    const port = new URL(url).port
    const s = servers[port] ?? 'down'
    if (init?.mode === 'no-cors') {
      if (s === 'down') throw new TypeError('Failed to fetch')
      return new Response(null, { status: 200 })
    }
    calls.push(url)
    if (typeof init?.body === 'string') (bodies[port] ??= []).push(init.body)
    if (s === 'down') throw new TypeError('Failed to fetch')
    const said = `${port} says hi.`
    if (url.endsWith('/api/tags')) return new Response(JSON.stringify({ models: s.map((name) => ({ name })) }), { status: 200 })
    if (url.endsWith('/api/generate')) return stream(`${JSON.stringify({ response: said, done: false })}\n${JSON.stringify({ done: true, done_reason: 'stop', eval_count: 3 })}\n`, 'application/x-ndjson')
    if (url.endsWith('/v1/models') || url.includes('/v1/models?')) return new Response(JSON.stringify({ data: s.map((id) => ({ id })) }), { status: 200 })
    if (url.endsWith('/v1/messages')) {
      const sse = [{ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: said } }, { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 3 } }, { type: 'message_stop' }]
      return stream(sse.map((e) => `data: ${JSON.stringify(e)}\n\n`).join(''), 'text/event-stream')
    }
    return new Response('?', { status: 404 })
  }
  return { f, calls, bodies, servers, gateway: () => calls.filter((u) => new URL(u).port === '8089') }
}

test('personChat over the real router never reaches the Claude gateway, even when the host said yes; Sloane still does', async () => {
  // Auto, no look yet, only the gateway up: the host's early gate (App's peopleThink) says yes on a discrete desktop.
  const m = machine({ 8089: ['claude-opus-5-5'] })
  const router = createMindRouter({ fetch: m.f, lookMs: 50 })
  const person = personChat(router, warm)
  const first = await person.reply('p', NAME, [turn('you', 'hi')], live())
  assert.equal(first.kind, 'none', 'the script answers')
  assert.deepEqual(m.gateway(), [], 'nothing was asked of the gateway, not even its list')
  // Sloane is not kept on this device: her chat finds the gateway and is answered there.
  assert.deepEqual(await sloaneChat(router).reply([you('hi')], live()), { kind: 'said', text: '8089 says hi.' })
  assert.equal(router.settings().found, 'claude')
  // Found now: the next passer-by is still the script's, and the gateway gets nothing more.
  const asked = m.gateway().length
  assert.equal((await person.reply('p', NAME, [turn('you', 'how are you?')], live())).kind, 'none')
  assert.equal(m.gateway().length, asked)

  // Ollama found and answering a passer-by, then closed: the look after it passes the gateway over.
  const o = machine({ 11434: ['gemma3:1b'], 8089: ['claude-opus-5-5'] })
  const local = createMindRouter({ fetch: o.f, lookMs: 50 })
  const stopper = personChat(local, warm)
  assert.deepEqual(await stopper.reply('p', NAME, [turn('you', 'hi')], live()), { kind: 'said', text: '11434 says hi.' })
  assert.equal(local.settings().found, 'ollama')
  o.servers[11434] = 'down'
  assert.equal((await stopper.reply('p', NAME, [turn('you', 'still there?')], live())).kind, 'none')
  assert.deepEqual(o.gateway(), [])

  // The gateway chosen at the console: a passer-by is never sent to it either.
  const c = machine({ 8089: ['claude-opus-5-5'] })
  const chosen = createMindRouter({ fetch: c.f, lookMs: 50 })
  chosen.setProvider('claude')
  assert.equal((await personChat(chosen, warm).reply('p', NAME, [turn('you', 'hi')], live())).kind, 'none')
  assert.deepEqual(c.calls, [])
})

test('voice.ts: Sloane and the people of the street share one road (converse), after sloaneChat, as talk bound to no one', () => {
  const voice = read('07_Execute_Actions/onboarding/voice.ts')
  const at = (s: string): number => voice.indexOf(s)
  assert.ok(at('export function sloaneChat(') > 0 && at('export function sloaneChat(') < at('async function converse(') && at('async function converse(') < at('export function personChat('), 'converse after sloaneChat, personChat after converse')
  assert.equal((voice.match(/\.answer\(/g) ?? []).length, 2, 'the rewording\'s ask and the conversation\'s, one each')
  // Sloane: any provider, her prompt with what the screen shows where one was read, and the reply held to it (screenNow.ts).
  assert.match(voice, /const said = await converse\(mind, live, put, chatWords, CHAT_MAX, CHAT_TURNS, true, turns, signal, onText, onPhase, now === null \? undefined : grounding\(now, turns, remembered\)\)/, 'Sloane: any provider')
  assert.match(voice, /converse\(mind, live, \{ prompt \}, \(t\) => personWords\(t, name\), PERSON_MAX, PERSON_TURNS, false, turns, signal, onText, onPhase\)/, 'a passer-by: kept on this device')
  assert.match(voice, /const ask: RouterRequest = \{ tethers: \[\], signal: ctl\.signal, \.\.\.put, talk: true, cloud, onPhase: /)
  assert.match(voice, /await mind\.answer\(ask, /)
  assert.match(voice, /^import type \{ RouterRequest \} from '\.\.\/\.\.\/09_Cognition\/router\.ts'$/m, 'only the type: voice.ts builds no router')
  assert.doesNotMatch(voice.slice(at('export function personChat(')), /setTimeout|AbortSignal\.timeout|\bperform\b/, 'no deadline and nothing acted on')
})

test('the phase line: the prompt read as the conversation with its share, the load as it is, anything else as the runtime says it', () => {
  assert.equal(phaseLine('reading the prompt 42%'), 'Reading the conversation · 42%')
  assert.equal(phaseLine('reading the prompt 100%'), 'Reading the conversation · 100%')
  assert.equal(phaseLine('loading the model in this page'), 'Loading the model in this page…')
  // The model the app runs itself (09_Cognition/nativeMind.ts): its first-run check with its share, its load.
  assert.equal(phaseLine('loading the model in the app'), 'Loading the model inside the app…')
  assert.equal(phaseLine('preparing the model in the app 1%'), 'Preparing the model inside the app · 1%')
  assert.equal(phaseLine('preparing the model in the app 100%'), 'Preparing the model inside the app · 100%')
  assert.equal(phaseLine('waiting for the model to finish another answer'), 'Waiting for the model to finish another answer')
  assert.equal(phaseLine('thinking'), 'Thinking')
  assert.equal(phaseLine(''), '')
})

test('the card: talk goes to the Chat (never a Mind), streams onto the card, is said once whole, and no model is said plainly with the ways to get one', () => {
  const card = read('07_Execute_Actions/Concierge.tsx')
  assert.doesNotMatch(card, /\bMind\b/)
  assert.equal((card.match(/\.answer\(/g) ?? []).length, 2, 'the person\'s own answers only')
  assert.match(card, /chat\.reply\(asking\.turns, ctl\.signal, \(soFar\) => put\(\{ text: soFar \}\), \(phase\) => put\(\{ phase: phase \?\? '' \}\)\)/, 'the reply streams onto the card, and so does what the model is doing before its first word')
  assert.match(card, /\{talking && talk\?\.state === 'waiting' && !talk\.text && talk\.phase && \(\n\s*<p [^>]*data-model-phase>\{phaseLine\(talk\.phase\)\}<\/p>/, 'the wait is shown while nothing is said yet, never under a reply')
  assert.match(card, /why: r\.kind === 'none' \|\| r\.kind === 'failed' \|\| r\.kind === 'slow' \? r\.why : ''/, 'a slow reply says which wait ran out')
  assert.match(card, /if \(!reword \|\| !b \|\| b\.chat\) return/, 'talk is never reworded')
  assert.match(card, /if \(brief\?\.chat\) \{\n\s*talkOn\(brief\.goal\)/, 'talk applies nothing and sends nobody: it is the next turn')
  assert.match(card, /advance\(new FiveWhys\(goalText, \{ chatting \}\), \[\]\)/)
  assert.match(card, /else startGoal\(text, dialogue\.brief\?\.chat === true\)/, 'in a conversation, what maps to nothing is its next turn')
  assert.match(card, /const spoken = talking \? \(talk && talk\.state !== 'waiting' \? talkLine\(talk\) : ''\) : spokenLine\(/, 'said once whole, never as it streams')
  assert.match(card, /const NO_MODEL_LINE = 'No language model is answering this page yet, so I can’t chat\. I can still change the city for you: try “make it night”\.'/)
  assert.match(card, /data-action="model-file"/)
  assert.match(card, /Choose a model file/)
  assert.match(card, /Qwen2\.5 0\.5B Instruct at Q4_K_M, about 0\.4 GB/)
  assert.match(card, /Or start Ollama, LM Studio or a llama\.cpp server on this computer and ask again/)
  assert.match(card, /in OLLAMA_ORIGINS/, 'a page Ollama refuses by default says how to allow it')
  // Where the app runs its own model and it could not start: its reason in place of the site's and the browser's hints
  // only, said only while that model is what answers (the provider auto or native, never another one chosen), and the
  // line about starting a model server kept wherever one can run beside the app (a computer, not a phone or tablet).
  assert.match(card, /const app = talk\?\.state === 'none' && appModel !== null && appModel\.blamed\(\) \? appModel : null/)
  assert.match(card, /\{app \? `\$\{appHint\(app\.why\)\} ` : site \? siteHint\(site, from\) : onPickModel && !noPageModel \? `\$\{SMALL_MODEL_HINT\} ` : noPageModel \? /, 'in place of the site\'s and the browser\'s hints')
  assert.match(card, /\{\(!app \|\| app\.servers\) && \(<>\n\s*Or start Ollama, LM Studio or a llama\.cpp server on this computer and ask again/, 'still said on a computer')
  assert.match(card, /return `The model inside this app couldn’t start: \$\{why\.replace\(\/\[\.\\s\]\+\$\/, ''\)\}\.`/)
  assert.match(card, /const open = view === 'goal' && \(!dialogue\.brief \|\| dialogue\.brief\.chat === true\)/, 'words heard while the conversation is open are its next turn')
  // A second message never cuts short a reply still on its way (a model loading in this page for it would load again):
  // the next turn waits for it, or for the person's own Stop, and the chip opens the conversation as it stands.
  assert.match(card, /if \(dialogue\.brief\?\.chat && replying\) \{\n\s*setDraft\(\(d\) => \(d\.trim\(\) \? d : text\)\)/, 'a heard line waits in the field')
  assert.match(card, /if \(brief\?\.chat && replying\) \{\n\s*setDraft\(brief\.goal\)\n\s*return/, 'however talk arrives')
  assert.match(card, /else if \(dialogue\.brief\?\.chat && replying\) \{[^}]*openGoal\(\)\n\s*setDraft\(said\)/, '"Sloane, …" from the chip too')
  assert.match(card, /disabled=\{replying\}/)
  assert.match(card, /data-action="stop"/)
  assert.match(card, /if \(dialogue\.brief\?\.chat && \(replying \|\| unseen \|\| \(getting !== null && \(job\?\.how === 'tap' \|\| talk\?\.state === 'none'\)\) \|\| \(!whySeen && talk\?\.state === 'none'\)\)\) \{\n\s*open\('goal'\)/, 'a reply that came while the card was away is shown when it opens (and a download tapped there or shown in it, or one that ended short meanwhile, keeps the conversation; the page\'s own download alone does not)')
  assert.match(card, /const refocus = \(\) => \{\n\s*focusNext\.current = true/, 'Stop and Ask again hand focus back to the field')
})

test('App: the card gets Sloane\'s conversation, the picker, the browser\'s refusal and why the app\'s model couldn\'t start; the rewording waits for a model file, or the app\'s model, to be loaded', () => {
  const src = read('App.tsx')
  // In the city, with what the screen shows: the snapshot the HUD last drew from (never a fresh read of the engine,
  // which would publish one) and the brain readout; null until the HUD has drawn once.
  // One reader for the shell, made once (a [] callback): her chat and anything else that shows the city's figures use it.
  assert.match(src, /const onScreen = useCallback\(\(\): ScreenNow \| null => \(hudRef\.current \? screenNow\(hudRef\.current, readBrain\(\)\) : null\), \[\]\)\n/)
  assert.equal((src.match(/screenNow\(/g) ?? []).length, 1, 'the snapshot is read into the list in one place')
  // What she keeps of the person between visits: one ledger for the page, this visit noted once the mind stands, and
  // her chat handed the screen, the ledger and the name the profile holds now (never a name read at boot).
  assert.match(src, /const \[sloaneMemory\] = useState\(\(\) => createAcquaintance\(\)\)/)
  assert.match(src, /sloaneMemory\.visit\(\)\n\s*setSloaneTalk\(sloaneChat\(mind, \(\) => local\.settings\(\)\.provider !== 'scripted', 'city', \{ screen: onScreen, memory: sloaneMemory, name: \(\) => profileRef\.current\?\.name \?\? '', away: \(\) => speaker\.saysAway\(\) \}\)\)/)
  assert.match(src, /useEffect\(\(\) => \{\n\s*profileRef\.current = profile\n\s*\}, \[profile\]\)/)
  assert.match(src, /remembers=\{sloaneMemory\.holds\}/, 'her card offers to erase it')
  assert.match(src, /setHud\(s\)\n\s*hudRef\.current = s\n/, 'the same snapshot React sees')
  assert.match(src, /chat=\{sloaneTalk\}\s*onPickModel=\{onModelFile\}\s*noPageModel=\{PAGE_MODEL_REFUSAL\(\)\}/)
  // Why the app's own model couldn't start, as its mind hears it (09_Cognition/nativeMind.ts onFailed): blamed only
  // while it is what answers, the server line kept where the device is no phone or tablet.
  assert.match(src, /siteModel=\{siteModel\}\s*appModel=\{appModel\}/)
  assert.match(src, /onAppFailed: \(why\) => setAppModel\(\(was\) => why === null \? null : was\?\.why === why \? was : \{\n\s*why,\n\s*servers: !e\.profile\.mobile,\n\s*blamed: \(\) => local\.provider === 'auto' \|\| local\.provider === 'native',\n\s*\}\),/)
  // The router's one maker (09_Cognition/pageMind.ts) hands the native mind's onFailed to it.
  assert.match(read('09_Cognition/pageMind.ts'), /onFailed: \(why\) => d\.onAppFailed\?\.\(why\),/)
  assert.match(src, /setSiteModel\(null\)\n\s*setAppModel\(null\)/, 'a city that goes takes the reason with it')
  // The rewording never asks while the model the app runs itself is still to be loaded (it would be the answer that
  // loads it): asked of that mind (nativeMind.ts cold), the one the router was handed.
  assert.match(src, /const \{ router: local, inPage, native: appMind \} = minds\.createPageMind\(\{\n[\s\S]*?\n\s*runner: shellRunner\(\),\n/)
  assert.match(read('09_Cognition/pageMind.ts'), /native: \(\) => \(native = createNativeMind\(\{\n\s*host: d\.runner,/)
  assert.match(src, /const s = local\.settings\(\)\n(\s*\/\/[^\n]*\n)*\s*if \(s\.provider === 'native' \|\| \(s\.provider === 'auto' && s\.found === 'native'\)\) return appMind\.cold\(\)\n\s*if \(s\.provider === 'inpage'\) return inPage\.cold\(true\)/)
  assert.match(src, /if \(s\.provider === 'inpage'\) return inPage\.cold\(true\)/)
  assert.match(src, /if \(s\.provider !== 'auto' \|\| \(!inPage\.cold\(false\) && !\(s\.found === undefined && appMind\.cold\(\)\)\)\) return false/)
  assert.match(src, /inPageMind = inPage\n(\s*\/\/[^\n]*\n)*\s*void appMind\.installed\(\)\.catch\(\(\) => \[\]\)/, 'asked once as the router is built')
  assert.match(src, /return s\.found === undefined \|\| s\.found === 'inpage'/, 'under auto, only while the file is what would answer')
  assert.match(src, /setSloane\(null\)\n\s*setSloaneTalk\(null\)/, 'a city that goes takes the conversation with it')
})

test('the card: the site\'s model is offered when no model answers, got in one tap with progress and Stop, and the last turn is asked again', () => {
  const card = read('07_Execute_Actions/Concierge.tsx')
  assert.match(card, /import type \{ SiteModelFrom, SiteModelHost, SiteModelLine, SiteModelProgress \} from '\.\.\/09_Cognition\/siteModel\.ts'\nimport type \{ SiteJobState \} from '\.\.\/09_Cognition\/siteJob\.ts'/, 'only the types: the card fetches nothing')
  assert.doesNotMatch(card, /\bfetch\s*\(/)
  assert.match(card, /const offering = talk\?\.state === 'none' && siteModel !== null && !noPageModel/, 'offered only when no model answers, where this browser can run one')
  assert.match(card, /siteModel\.offer\(\)\.then\(/, 'the card asks the manifest when it first offers it (the page\'s own start is App\'s)')
  assert.match(card, /data-action="site-model"/)
  assert.match(card, /\{site\.kept \? 'Use the model kept here' : `Get the model · \$\{site\.size\}`\}/, 'the button says the size before anything is downloaded')
  // One job a page (siteJob.ts), whoever started it: the card reads it, the tap starts it, the Stop stops it.
  assert.match(card, /const job = useSyncExternalStore\(siteModel\?\.job\.subscribe \?\? NO_SUBSCRIBE, siteModel\?\.job\.state \?\? NO_JOB, NO_JOB\)/)
  assert.match(card, /const getting: SiteModelProgress \| null = job\?\.phase === 'running' \? job : null/)
  assert.match(card, /const gotWhy = job\?\.phase === 'failed' \? job\.why : ''/)
  assert.match(card, /const getSite = \(\) => \{\n\s*if \(!siteModel \|\| getting\) return\n\s*refocusKeys\(\)\n\s*void siteModel\.job\.start\('tap'\)/)
  assert.match(card, /const stopGetting = \(\) => \{\n\s*if \(siteModel\?\.job\.stop\('person'\)\) refocusKeys\(\)/, 'a Stop after the hand-off does nothing: siteJob.ts stop refuses it, and the copy runs to its end')
  assert.doesNotMatch(card, /getCtl|handed\.current/, 'the card holds no download of its own: a card that goes leaves the page\'s job running (the city\'s end stops it)')
  assert.match(card, /role="progressbar"/)
  assert.match(card, /\{getting\.step === 'download' && <button type="button" onClick=\{stopGetting\} className=\{link\} aria-label=\{`Stop getting \$\{SLOANE\.name\}’s model`\} data-action="stop-model">Stop<\/button>\}/, 'Stop while it downloads, named apart from the reply\'s Stop; the copy into the page runs to its end')
  // Each job's end is met once, whoever started it: a conversation still on the card is asked again.
  assert.match(card, /if \(!job \|\| job\.phase === 'running' \|\| job\.id === endMet\.current\) return\n\s*endMet\.current = job\.id\n\s*meetEnd\(job\)\n\s*\}, \[job\]\)/)
  assert.match(card, /if \(onChat\.current && talk\?\.state === 'none' && turnsRef\.current\.at\(-1\)\?\.who === 'you'\) \{\n\s*setStarting\(true\)\n\s*askTurns\(turnsRef\.current\)/, 'the last turn is asked again once the model is kept, only while the card is still on that conversation and it found no model (a reply on its way, stopped or held is left alone)')
  assert.match(card, /if \(end\.how === 'tap'\) refocusAtEnd\(\)/, 'only the visitor\'s own tap brings focus back to the field')
  assert.match(card, /useEffect\(\(\) => \{ onChat\.current = dialogue\.brief\?\.chat === true \}\)/, 'read when the download ends, not from the render that started it')
  assert.match(card, /\}, \[offering, fetchingSite, noneOf, siteModel\]\)/, 'the offer is asked again at each conversation with no model and after each try, so "kept" is never stale and a site out of reach once is asked again')
  assert.match(card, /downloaded once from this site, checked against the copy this page was built for, and kept in this browser \(Apache-2\.0\)/)
  // The Windows app's model is beside the app already: the card says it is copied from the app, not downloaded.
  assert.match(card, /const from: SiteModelFrom = siteModel\?\.from \?\? 'site'/)
  assert.match(card, /it came with this app, and is checked against the copy the app was built for and kept in this page \(Apache-2\.0\)/)
  assert.match(card, /const verb = from === 'site' \? 'Downloading' : `Copying from \$\{copiedFrom\(from\)\}`/)
  // The NixOS package's model is on this machine too: copied from the launcher that serves it, kept in the browser.
  assert.match(card, /return from === 'launcher' \? 'the launcher' : 'the app'/)
  assert.match(card, /it came with this package and is served by its launcher on this machine, checked against the copy this page was built for, and kept in this browser \(Apache-2\.0\)/)
  assert.equal(card.match(/from === 'site' \? (?:'Downloading the model'|`Downloading \$\{SLOANE\.name\}’s model`) : `Copying (?:the|\$\{SLOANE\.name\}’s) model from \$\{copiedFrom\(from\)\}`/g)?.length, 2, 'both bars name where it is copied from')
  assert.equal(card.match(/\{gettingLine\(getting, from\)\}/g)?.length, 2, 'the conversation and the card\'s foot both say where it comes from')
  assert.match(card, /<p role="status"[^>]*data-site-why>/, 'why it ended short is said on the card, and announced')
  assert.match(card, /const whySeen = !\(job\?\.phase === 'failed' && job\.how === 'tap' && job\.id !== whySeenId\)/, 'only a tapped try that ended short keeps the conversation open for its reason')
  assert.match(card, /const refocusKeys = \(\) => \{\n\s*if \(family !== 'touch'\) refocus\(\)/, 'focus goes back to the field after the offer, Stop or the end of a download, never on touch')
  assert.match(card, /if \(!a \|\| a === document\.body \|\| cardRef\.current\?\.contains\(a\)\) refocusKeys\(\)/, 'a download that ends never takes focus from a control elsewhere')
  // Shown wherever Sloane is: her chip carries a hairline of it that keeps the chip's size (its line and Stop are on the
  // card), and the card's other views carry it at their foot.
  assert.match(card, /const bar = getting && \(\n\s*<span role="progressbar" aria-label=\{stripLine\(getting\)\}[^>]*\n\s*className=\{`pointer-events-none absolute inset-x-4 bottom-0 [^`]*`\} data-site-bar=\{getting\.step\}>/, 'the chip\'s hairline, drawn over the pill')
  assert.match(card, /\{pending \? \(\n\s*<button ref=\{chipRef\}[^\n]*\n\s*\{ask\}\n\s*\{bar\}\n\s*<\/button>\n\s*\) : \(\n\s*<div ref=\{chipRef\}[^\n]*\n\s*\{buttons\}\n\s*\{bar\}/, 'the chip\'s buttons are the same elements with or without it (no focus lost, no entry played again)')
  assert.doesNotMatch(card, /const pill = [^\n]*getting/, 'the chip keeps its size while it downloads (the touch buttons below keep their room)')
  assert.match(card, /\{getting && !\(talking && talk\?\.state === 'none'\) && \(\n\s*<div className=\{`[^`]*`\} data-site-strip=\{getting\.step\}>/, 'the card\'s foot, where the conversation does not show it already')
})

test('App: the site\'s model is fetched from the page\'s own folder only, after the browser, the device and the storage have said yes, and kept as a picked file is', () => {
  const src = read('App.tsx')
  assert.match(src, /const siteFetch: SiteFetch = \(path, init\) => window\.fetch\(siteUrl\(path, window\.location\.href\), init\)/)
  const get = src.slice(src.indexOf('const siteJob = createSiteJob(async (how, onProgress, signal) => {'), src.indexOf('const siteHost = Object.freeze<SiteModelHost>({'))
  assert.ok(get.length > 100, 'the job\'s work is found')
  // Straight into a part in the page's storage where a worker can write one (openPart), else downloaded whole as before;
  // then the part committed, or the file kept as a picked file is.
  const order = ['PAGE_MODEL_REFUSAL()', 'if (keeping || fetching)', 'fetching = true', 'await keptSite()', 'await inPage.installed()', 'await siteRefusal()', 'part = await PAGE_MODELS().openPart(pin)', 'await downloadSiteModel(source.fetch, pin, part, told, stop, source.from)', 'file = await fetchSiteModel(source.fetch, pin, told, stop, source.from)', 'PAGE_MODELS().commitPart(part as PartSession, pin, progress)', "keepPicked([file as File], keeps, how === 'tap')"]
  const at = order.map((n) => get.indexOf(n))
  at.forEach((i, k) => assert.ok(i >= 0, `${order[k]} is in the job's work`))
  for (let k = 1; k < at.length; k++) assert.ok(at[k - 1] < at[k], `${order[k - 1]} comes before ${order[k]}`)
  const refusal = src.slice(src.indexOf('const siteRefusal = async (): Promise<string | null> => {'), src.indexOf('const siteJob = createSiteJob('))
  assert.match(refusal, /fits\(\[\{ name: pin\.file, bytes: pin\.bytes \}\], env, placement\(env\)\)/, 'the device\'s limits')
  assert.match(refusal, /roomRefusal\(pin\.bytes, room\)/, 'and the storage\'s room')
  assert.match(refusal, /const part = await PAGE_MODELS\(\)\.part\(pin\)\n\s*return part \? roomRefusal\(pin\.bytes - part\.at, room, true\) : roomRefusal\(pin\.bytes, room\)/, 'only the rest, when a part is there to pick up')
  // One source a build: the Windows app's own model through the shell, else the NixOS launcher's beside its page, else
  // the web copy's site.
  assert.match(src, /const shellFetch = shellModelFetch\(APP_MODEL\)\n\s*const source = shellFetch \? appSource\(shellFetch\) : launcherServes\(window\.location\.href\) \? launcherSource : webSource\n/)
  assert.match(src, /const siteEnd = new AbortController\(\)\n\s*const pin = source\.pin\n/)
  const manifest = src.slice(src.indexOf('const manifestOffer = '), src.indexOf('const webSource = Object.freeze<ModelSource>({'))
  const web = src.slice(src.indexOf('const webSource = Object.freeze<ModelSource>({'), src.indexOf('const appSource = '))
  const app = src.slice(src.indexOf('const appSource = '), src.indexOf('const launcherSource = '))
  const launcher = src.slice(src.indexOf('const launcherSource = '), src.indexOf('/** `make()` the first time it is asked for'))
  assert.ok(manifest.length > 100 && web.length > 100 && app.length > 100 && launcher.length > 100, 'the three sources and the manifest\'s offer are found')
  assert.match(manifest, /const r = await siteFetch\(SITE_MANIFEST, \{ cache: 'no-cache', signal \}\)\n\s*if \(r\.ok\) return parseManifest\(await r\.text\(\), pin\)/, 'the manifest must name the source\'s own pin')
  assert.match(manifest, /if \(r\.status === 404 \|\| r\.status === 410\) return null\n\s*throw new Error/, 'only a definite answer is kept for the visit: a 429 or a 5xx is asked again')
  assert.match(web, /pin: SITE_MODEL,\n\s*fetch: siteFetch,/)
  assert.match(web, /served: \(\) => \/\^https\?:\$\/\.test\(window\.location\.protocol\) && document\.querySelector\('link\[rel="manifest"\]'\) !== null,\n\s*offer: manifestOffer\(SITE_MODEL, 'the site'\),\n\s*online: true,/, 'only the web copy is served the site\'s model, over the connection')
  assert.match(app, /pin: APP_MODEL,\n\s*fetch,\n\s*served: \(\) => true,/)
  assert.match(app, /offer: \(\) => shellModel\(APP_MODEL\),\n\s*online: false,/, 'the shell says whether the app carries it; the copy never leaves the machine')
  assert.match(launcher, /from: 'launcher',\n\s*pin: APP_MODEL,\n\s*fetch: siteFetch,\n\s*served: \(\) => launcherServes\(window\.location\.href\),\n\s*offer: manifestOffer\(APP_MODEL, 'the launcher'\),\n\s*online: false,/, 'the desktop\'s model from the launcher\'s own origin on 127.0.0.1; the connection has no say')
  assert.match(launcher, /coming: "the launcher's model is being copied into this page",/)
  assert.match(src, /offered \?\?= source\.offer\(siteEnd\.signal\)\.catch\(\(\) => \{ offered = null; return null \}\)/, 'the offer is asked once a visit')
  assert.match(src, /if \(PAGE_MODEL_REFUSAL\(\) !== null \|\| !source\.served\(\)\) return null/, 'no offer (and no request) where the browser cannot run it, or on a page the source does not serve')
  assert.match(get, /const stop = AbortSignal\.any\(\[signal, siteEnd\.signal\]\)\n\s*part = await PAGE_MODELS\(\)\.openPart\(pin\)\n\s*if \(part !== null\) await downloadSiteModel\(source\.fetch, pin, part, told, stop, source\.from\)\n\s*else file = await fetchSiteModel\(source\.fetch, pin, told, stop, source\.from\)\n/, 'the words say where it came from, either way')
  assert.match(get, /onProgress\(\{ step: 'keep', done: 0, total: pin\.bytes \}\)\n\s*const keeps = \(done: number, total: number\): void => onProgress\(\{ step: 'keep', done, total \}\)\n\s*const kept = part !== null\n\s*\? keepWith\(\(progress\) => inPage\.adopt\(\(\) => PAGE_MODELS\(\)\.commitPart\(part as PartSession, pin, progress\)\), keeps, how === 'tap'\)\.finally\(\(\) => part\?\.release\(\)\)\n\s*: keepPicked\(\[file as File\], keeps, how === 'tap'\)\n/, 'the card is told of the hand-off to the keep in the same turn as the last stop check; only a tap sets the provider')
  assert.match(src, /AbortSignal\.any\(\[signal, siteEnd\.signal\]\)/, 'the Stop and the city\'s end both stop the download')
  assert.match(get, /signal\.throwIfAborted\(\)\n\s*siteEnd\.signal\.throwIfAborted\(\)\n\s*\} catch \(e\) \{\n\s*part\?\.release\(\)\n\s*throw e\n\s*\} finally \{/, 'a stop as the last bytes come keeps no model, and lets go of the part')
  assert.match(src, /if \(fetching\) throw new Error\(`\$\{source\.coming\}: wait for it to finish, or stop it on Sloane's card`\)/, 'a pick, a drop or the console waits for the site\'s model (or the app\'s), in its own words')
  assert.match(src, /coming: 'the model this site serves is on its way to this page',/)
  assert.match(src, /coming: "the app's model is being copied into this page",/)
  assert.ok(src.indexOf('const source = shellFetch ? appSource(shellFetch) : launcherServes(window.location.href) ? launcherSource : webSource') < src.indexOf('let keeping = false'), 'the source is known before a pick can ask it')
  assert.match(src, /unModel = \(\) => \{\n\s*modelFileRef\.current = null\n\s*siteAutoRef\.current = null\n\s*siteJob\.stop\('page'\)\n\s*siteEnd\.abort\(\)/, 'the city\'s end stops the job (and the page\'s own start) first')
  assert.match(src, /noPageModel=\{PAGE_MODEL_REFUSAL\(\)\}\s*siteModel=\{siteModel\}/)
  assert.match(src, /setSloaneTalk\(null\)\n\s*setSiteModel\(null\)/)
})

test('App: the page gets the site\'s model by itself once the city is on screen, through siteAuto.ts createSiteAuto, with the page\'s own facts', () => {
  const src = read('App.tsx')
  // The steps and their order are siteAuto.ts's (siteAuto.test.ts drives them); App hands it the page.
  const auto = src.slice(src.indexOf('const siteAuto = createSiteAuto({'), src.indexOf('siteAutoRef.current = siteAuto'))
  assert.ok(auto.length > 100, 'the page\'s own start is found')
  assert.match(auto, /seen: \(\) => \(document\.hidden \? new Promise<void>\(/, 'a page in the background waits until it is seen')
  assert.match(auto, /siteEnd\.signal\.addEventListener\('abort', done, \{ once: true \}\)/, 'or until the city ends')
  assert.match(auto, /ended: \(\) => \(siteEnd\.signal\.aborted \? 'the city ended' : lockedRef\.current !== null \? 'the city halted' : null\)/, 'a halted city starts nothing')
  assert.match(auto, /served: source\.served,\n\s*facts: siteFacts,\n\s*offer: \(\) => siteHost\.offer\(\),\n\s*refusal: siteRefusal,/)
  // The connection has a say only where the copy uses it (the site's); the app's own file never leaves the machine.
  assert.match(auto, /link: \(\) => \(source\.online \? readLink\(navigator\) : null\),/)
  assert.match(auto, /onLink: \(changed\) => \{\n\s*const l = source\.online \? connection\(\) : undefined\n\s*l\?\.addEventListener\?\.\('change', changed\)\n\s*return \(\) => l\?\.removeEventListener\?\.\('change', changed\)/)
  assert.match(auto, /offline: \(\) => source\.online && navigator\.onLine === false,\n\s*record: autoRecord,\n\s*job: siteJob,\n\s*say: \(line\) => e\.toast\(MODEL_FILE, line\),/)
  assert.match(src.slice(src.indexOf('const siteAuto = createSiteAuto({'), src.indexOf('siteAutoRef.current = siteAuto')), /\}, pin, 'Sloane', source\.from\)\n\s*$/, 'the source\'s pin and words')
  // The facts: read with no request and no look at a model server.
  const facts = src.slice(src.indexOf('const siteFacts = async (): Promise<AutoFacts> => {'), src.indexOf('const autoChoice = (): string | null => {'))
  assert.ok(facts.length > 100, 'the facts are found')
  assert.doesNotMatch(facts, /\bfetch\(|siteFetch|offer\(|installed\(|look\(/, 'no request: no manifest, no model server')
  assert.match(facts, /own: chosen !== null && chosen !== pin\.file \? chosen : \(kept\.find\(\(m\) => m\.name !== pin\.file\)\?\.name \?\? null\)/, 'a model file of the visitor\'s own, chosen or only kept')
  assert.match(facts, /busy: keeping \? '[^']+' : fetching \? `\$\{source\.coming\} already` : null/, 'a pick, a drop or a download under way')
  assert.match(facts, /kept: kept\.some\(\(m\) => m\.name === pin\.file && m\.bytes === pin\.bytes\)/)
  assert.match(facts, /lasting: caps\.opfs && \(await navigator\.storage\.getDirectory\(\)\.then\(\(\) => true, \(\) => false\)\)/, 'the storage must answer, not only exist')
  assert.match(facts, /remembers: autoRecord\.remembers\(\),\n(?:\s*\/\/[^\n]*\n)*\s*link: source\.online \? readLink\(navigator\) : null,/)
  assert.match(src, /const autoRecord = createAutoRecord\(autoStore\(\), autoLocks\(\)\)/)
  // The job's work: a tap holds the page's lock, and the page's own download is not kept over a choice made meanwhile.
  assert.match(src, /const release = how === 'tap' \? await autoRecord\.claim\(\) : noop\n\s*try \{\n\s*return await siteWork\(how, onProgress, signal\)\n\s*\} finally \{\n\s*release\(\)/)
  assert.match(src, /const other = how === 'auto' \? autoChoice\(\) : null\n\s*if \(other !== null\) \{\n\s*part\?\.release\(\)\n\s*throw new SiteJobHeld\('choice', other\)\n\s*\}\n[^\n]*\n[^\n]*\n\s*onProgress\(\{ step: 'keep'/, 'checked in the same turn as the hand-off to the keep')
  // A halt stops the job and the start, as the city's end does.
  assert.match(src, /e\.onHalt = \(reason\) => \{\n(?:\s*\/\/[^\n]*\n)*\s*if \(haltClass\(reason\) === 'gpu-reset'\) inPage\.noteGpuReset\(\)\n\s*stopSite\(\)/)
  assert.match(src, /stopSite = \(\) => \{\n\s*siteJob\.stop\('page'\)\n\s*siteEnd\.abort\(\)/)
  // Once the city is on screen and standing: never under the boot veil or over a halted city.
  assert.match(src, /useEffect\(\(\) => \{\n\s*if \(!veilDone \|\| locked !== null \|\| siteModel === null\) return\n\s*void siteAutoRef\.current\?\.\(\)\.then\(/)
  assert.match(src, /\}, \[veilDone, locked, siteModel\]\)/)
})
