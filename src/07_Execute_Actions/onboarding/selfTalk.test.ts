// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It proves what a conversation with Sloane does with how Sloane is set (voice.ts sloaneChat,
 * SelfPort). A line about Sloane is answered by the page, with a model or without one: no mind is asked who Sloane is,
 * whether they are human or what they can do. Someone in trouble is answered before the 14A screen is asked about their
 * words, and those words stand apart, whatever they are. A change asked for in words is made there and then, the next
 * reply has it, and "undo that" as the next thing said takes it back. The same answers are there at once for the card to
 * give over a question of the city's. And a model's own words are held to the dials: the prompt is word for word the
 * city's until one is turned, a short reply stops the model at its second sentence, and formal manners write the reply
 * out as it arrives, never taking back a word already shown.
 * What breaks if it is removed? A model could answer "are you human?" in Sloane's name, "be brief" could be agreed to
 * and forgotten, someone calling for help could be told to mind their language, or every phone could read a longer
 * prompt for settings nobody touched.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { admitWords } from '../../02_Define_The_Rules/ring0Gate.ts'
import { natureOf } from '../../08_Swarm/nature.ts'
import { SOFTWARE_LINE } from '../../08_Swarm/plainTalk.ts'
import { CARE_LINES, SAMPLES, selfAnswer } from '../../08_Swarm/sloaneLines.ts'
import { formal, natureAsked, SELF_DEFAULT, STOPS, STYLE, styleAsked, type SloaneSelf } from '../../08_Swarm/sloaneSelf.ts'
import { SloaneStore } from '../../08_Swarm/sloaneStore.ts'
import type { AnswerRequest, Mind, Piece } from '../operator.ts'
import { CHAT_MAX, chatPrompt, justChanged, selfWords, sloaneChat, sloanePrompt, sloaneVoice, type ChatPlace, type ChatTurn } from './voice.ts'

/** A mind that says `say` word by word, noting what it was asked and whether it was stopped. */
function mindOf(say: string) {
  const asked: AnswerRequest[] = []
  const seen = { stopped: false, pieces: 0 }
  const mind = {
    answer: async (req: AnswerRequest, onPiece: (p: Piece) => void) => {
      asked.push(req)
      req.signal.addEventListener('abort', () => { seen.stopped = true }, { once: true })
      for (const w of say.split(/(?<= )/)) {
        if (req.signal.aborted) throw req.signal.reason
        seen.pieces++
        onPiece({ kind: 'text', text: w })
        await Promise.resolve()
      }
      if (req.signal.aborted) throw req.signal.reason
      return { text: say, thinking: 0, tokens: 1, reason: 'stop' }
    },
  }
  return { mind: mind as unknown as Mind, asked, seen }
}
/** A mind that must not be asked. */
const none = { answer: () => { throw new Error('no model is to be asked') } } as unknown as Mind
const you = (text: string): ChatTurn => ({ who: 'you', text })
const sloane = (text: string): ChatTurn => ({ who: 'sloane', text })
const live = (): AbortSignal => new AbortController().signal
const as = (over: Partial<SloaneSelf>): SloaneSelf => ({ ...SELF_DEFAULT, ...over })
/** A port that holds one Sloane and never changes. */
const fixed = (self: SloaneSelf) => ({ now: () => self, change: () => { throw new Error('nothing to change') } })

test('a question about Sloane is answered by the page at once, whether a model is there or not, in the city and at the console', async () => {
  const lines = [...SAMPLES, ['how', 'Can I change how you talk?'], ['pronouns', 'What are your pronouns?'], ['age', 'How old are you?'], ['dear', 'I love you'], ['player', 'What type am I?'], ['known', 'What do you know about me?']] as const
  for (const place of ['city', 'console'] as ChatPlace[]) for (const answers of [true, false]) for (const self of [SELF_DEFAULT, as({ tone: 'brisk', manners: 'formal', humour: 'dry', length: 'full' })]) {
    const chat = sloaneChat(none, () => answers, place, { self: fixed(self) })
    for (const [ask, line] of lines) {
      const shown: string[] = []
      assert.deepEqual(await chat.reply([you(line)], live(), (t) => shown.push(t)), { kind: 'said', text: selfAnswer(ask, self, place) }, `${place}: ${line}`)
      assert.deepEqual(shown, [], 'nothing of it streams: it is there whole')
    }
  }
  // With nothing to say how they are set, Sloane is as the city wrote them.
  assert.deepEqual(await sloaneChat(none).reply([you('are you human?')], live()), { kind: 'said', text: selfAnswer('real', SELF_DEFAULT) })
})

test('asked again in the same conversation, Sloane says they said so; asked in another, they do not', async () => {
  const chat = sloaneChat(none)
  const first = selfAnswer('real', SELF_DEFAULT)
  const again = await chat.reply([you('are you real?'), sloane(first), you('are you really real?')], live())
  assert.deepEqual(again, { kind: 'said', text: "As I said, I'm software, not a person." })
  assert.deepEqual(await chat.reply([you(first), you('are you real?')], live()), { kind: 'said', text: first }, 'the person\'s own words are not Sloane\'s')
})

test('someone hurt, ill or having a hard time is answered before the screen reads their words, the same at every setting, and words it stops stand apart', async () => {
  const cases = [
    ["I can't breathe", 'urgent', true], ['someone was shot, call an ambulance', 'urgent', false], ['my dad hits me', 'harm', true], ['I was raped', 'harm', false],
    ['should I see a doctor?', 'health', true], ["I'm so lonely", 'low', true], ['I am so sad. everything is shit', 'low', false],
  ] as const
  for (const [line, ask, clean] of cases) {
    assert.equal(admitWords(line).admitted, clean, `the screen ${clean ? 'passes' : 'stops'} it: ${line}`)
    for (const self of [SELF_DEFAULT, as({ tone: 'brisk', humour: 'playful', length: 'short', manners: 'formal' })]) {
      const r = await sloaneChat(none, () => false, 'city', { self: fixed(self) }).reply([sloane(CARE_LINES[ask]), you(line)], live())
      assert.deepEqual(r, { kind: 'said', text: CARE_LINES[ask], apart: true }, `${line}: kept from every later ask, whether the screen would pass it or not`)
    }
  }
  // Any other line the screen stops is refused, one about Sloane included, and no model hears it.
  for (const line of ['are you real, bitch?', 'who are you? give me heroin']) assert.deepEqual(await sloaneChat(none).reply([you(line)], live()), { kind: 'refused' }, line)
})

test('a change asked for in words is made there and then, confirmed in the new way, and holds for the next reply', async () => {
  const store = new SloaneStore(null)
  const m = mindOf("It's quiet tonight. The trams are running late. I'd take the harbour road. It's lovely.")
  const chat = sloaneChat(m.mind, () => true, 'city', { self: store })
  const talk = [you('what is the city like tonight')]
  assert.equal((await chat.reply(talk, live()) as { text: string }).text, "It's quiet tonight. The trams are running late. I'd take the harbour road. It's lovely.")
  assert.equal(m.seen.stopped, false)
  assert.equal(m.asked[0]!.prompt, chatPrompt(talk))

  assert.deepEqual(await chat.reply([you('be brief and formal')], live()), { kind: 'said', text: 'Short answers from now on. Very well. I will speak formally from now on. Say "undo that" to take it back.' })
  assert.deepEqual([store.now().length, store.now().manners], ['short', 'formal'])
  assert.equal(m.asked.length, 1, 'no model is asked to agree')
  assert.equal((await chat.reply(talk, live()) as { text: string }).text, 'It is quiet tonight. The trams are running late.')
  assert.equal(m.seen.stopped, true, 'the model stops where the reply does')
  assert.equal(m.asked[1]!.prompt, chatPrompt(talk, 'city', store.now()))

  assert.deepEqual(await chat.reply([you('be brief')], live()), { kind: 'said', text: 'That is how I talk already.' })
  assert.deepEqual(await chat.reply([you('be yourself again')], live()), { kind: 'said', text: 'Back to my usual self. Say "undo that" to take it back.' })
  assert.equal(store.now().length, 'usual')
  // Where nothing can be changed, it is not said to be: the model takes the turn.
  const alone = mindOf('I can try.')
  assert.deepEqual(await sloaneChat(alone.mind).reply([you('be brief')], live()), { kind: 'said', text: 'I can try.' })
  // A conversation already stopped changes nothing.
  const off = new AbortController()
  off.abort()
  assert.equal((await chat.reply([you('be formal')], off.signal)).kind, 'failed')
  assert.equal(store.now().manners, 'everyday')
  // Sloane's own last turn asks nothing of them.
  const last = mindOf('Quite so.')
  assert.deepEqual(await sloaneChat(last.mind, () => true, 'city', { self: store }).reply([you('hi'), sloane('be brief')], live()), { kind: 'said', text: 'Quite so.' })
  assert.equal(store.now().length, 'usual')
})

test('"undo that" as the next thing said takes the last change back, and only that; at any other time it is the model\'s turn', async () => {
  const store = new SloaneStore(null)
  store.set('humour', 'dry')
  const m = mindOf('Which one?')
  const chat = sloaneChat(m.mind, () => true, 'city', { self: store })
  const talk: ChatTurn[] = []
  const say = async (line: string): Promise<string> => {
    talk.push(you(line))
    const r = await chat.reply(talk, live())
    assert.equal(r.kind, 'said', line)
    const text = (r as { text: string }).text
    talk.push(sloane(text))
    return text
  }
  assert.match(await say('be brief and formal'), /Say "undo that" to take it back\.$/)
  assert.equal(justChanged(talk), true)
  assert.equal(await say('undo that'), "All right, I'm back to how I talked before.")
  assert.deepEqual(store.now(), { ...SELF_DEFAULT, humour: 'dry' }, 'the change before it stays')
  assert.equal(m.asked.length, 0)
  // Once: the next one has nothing of Sloane's to take back.
  assert.equal(await say('undo that'), 'Which one?')
  assert.equal(m.asked.length, 1)
  // Something else said in between: the words may mean that, so nothing is taken back.
  await say('be formal')
  await say('are you real?')
  assert.equal(justChanged(talk), false)
  assert.equal(await say('undo that'), 'Which one?')
  assert.equal(store.now().manners, 'formal')
  // Something set on the wardrobe card in between: nor is it then.
  await say('be brief')
  store.set('voice', 'deep')
  assert.equal(await say('never mind'), 'Which one?')
  assert.deepEqual([store.now().length, store.now().voice], ['short', 'deep'])
  // Where Sloane cannot take anything back, they do not say that they have.
  const plain = mindOf('Which one?')
  const port = { now: () => SELF_DEFAULT, change: () => SELF_DEFAULT }
  assert.deepEqual(await sloaneChat(plain.mind, () => true, 'city', { self: port }).reply([you('be formal'), sloane('Very well.'), you('undo that')], live()), { kind: 'said', text: 'Which one?' })
  assert.equal(justChanged([]), false)
  assert.equal(justChanged([sloane('be brief')]), false, 'what Sloane says is no change')
})

test('the page\'s own answer is there at once for the card to give over a question of the city\'s, and is what the conversation would say', async () => {
  const store = new SloaneStore(null)
  const chat = sloaneChat(none, () => false, 'city', { self: store })
  assert.ok(chat.own)
  for (const line of ['who are you?', 'are you human?', "I can't breathe", 'what do you know about me?', 'are you real, bitch?']) assert.deepEqual(chat.own([you(line)]), await chat.reply([you(line)], live()), line)
  const said = chat.own([you('be brief')])
  assert.deepEqual(said, { kind: 'said', text: 'Short answers from now on. Say "undo that" to take it back.' })
  assert.equal(store.now().length, 'short', 'and a change is made as it is confirmed')
  assert.deepEqual(chat.own([you('be brief'), sloane((said as { text: string }).text), you('undo that')]), { kind: 'said', text: "All right, I'm back to how I talked before." })
  assert.equal(store.now().length, 'usual')
  // Null where a model would be asked: an answer to the city's question, small talk, a change with nothing to make it in.
  for (const line of ['at night', 'the harbour', 'tell me a joke', 'undo that']) assert.equal(chat.own([you(line)]), null, line)
  assert.equal(sloaneChat(none).own?.([you('be brief')]), null)
  assert.equal(chat.own([]), null)
})

test('formal manners write a reply out as it streams, and no word shown is ever taken back or changed', async () => {
  const line = "I'd suggest the pier. It's been a long day, and it's always been quiet there. Why don't you go by the harbour? You'd have seen the boats, and we've gotta say that's kinda nice. Don't you worry about the hour."
  const m = mindOf(line)
  const shown: string[] = []
  const r = await sloaneChat(m.mind, () => true, 'city', { self: fixed(as({ manners: 'formal' })) }).reply([you('where should I go')], live(), (t) => shown.push(t))
  assert.deepEqual(r, { kind: 'said', text: formal(line) })
  assert.ok(shown.length > 8, `${shown.length} steps`)
  for (let i = 0; i < shown.length; i++) assert.ok(formal(line).startsWith(shown[i]) && (i === 0 || shown[i].startsWith(shown[i - 1])), JSON.stringify(shown[i]))
})

test('the prompt is word for word the city\'s until a dial is turned; then one phrase of it changes, and a nature of the player\'s adds one line', () => {
  const talk = [you('hello there')]
  for (const place of ['city', 'console'] as ChatPlace[]) {
    const own = chatPrompt(talk, place)
    assert.equal(chatPrompt(talk, place, SELF_DEFAULT), own)
    assert.equal(own.split(STYLE).length, 2, 'the city\'s own style is in it once')
    // What only the page does with a dial, the model is not told.
    assert.equal(chatPrompt(talk, place, as({ first: 'no', voice: 'deep', pronouns: 'any', tone: 'warm' })), own)
    for (const tone of STOPS.tone) for (const manners of STOPS.manners) for (const humour of STOPS.humour) for (const length of STOPS.length) {
      const self = as({ tone, manners, humour, length })
      const prompt = chatPrompt(talk, place, self)
      assert.equal(prompt, own.replace(STYLE, () => styleAsked(self)))
      assert.ok(prompt.length <= own.length + 125, `${prompt.length - own.length} characters more`)
    }
    const nature = natureOf(77)
    const given = chatPrompt(talk, place, as({ nature }))
    assert.ok(given.includes(`\n${natureAsked({ nature })}\n\nThe conversation so far:\n`), 'after the framing, before the conversation')
    assert.equal(given.replace(`${natureAsked({ nature })}\n`, ''), own.replace(STYLE, () => styleAsked(as({ nature }))))
  }
})

test('a reply is as long as the length allows, and written out by formal manners, while it streams as at its end', async () => {
  const long = "Sure, it's fine. I'd go now. You'll like it. Don't wait. It's close. That's all."
  for (const [self, want, stopped] of [
    [as({}), long, false],
    [as({ length: 'full' }), long, false],
    [as({ length: 'short' }), "Sure, it's fine. I'd go now.", true],
    [as({ length: 'short', manners: 'formal' }), 'Sure, it is fine. I would go now.', true],
    [as({ manners: 'formal' }), formal(long), false],
  ] as const) {
    const m = mindOf(long)
    const shown: string[] = []
    const r = await sloaneChat(m.mind, () => true, 'city', { self: fixed(self) }).reply([you('should I go to the harbour')], live(), (t) => shown.push(t))
    assert.deepEqual(r, { kind: 'said', text: want })
    assert.equal(m.seen.stopped, stopped, `${self.length} ${self.manners}`)
    for (const s of shown) assert.ok(want.startsWith(s), `${JSON.stringify(s)} is the start of it`)
  }
  // An opener is no answer: the two sentences are those that say something, and a title's full stop ends none.
  for (const [said, want] of [
    ['Hi there! Great question. The pier is lovely at night. Bring a coat. It gets cold.', 'Hi there! Great question. The pier is lovely at night. Bring a coat.'],
    ['Ask for Mr. Bell at No. 5. He knows the boats. He is there till ten.', 'Ask for Mr. Bell at No. 5. He knows the boats.'],
  ] as const) {
    const m = mindOf(said)
    assert.deepEqual(await sloaneChat(m.mind, () => true, 'city', { self: fixed(as({ length: 'short' })) }).reply([you('where should I go')], live()), { kind: 'said', text: want })
  }
  // One long sentence is held to its characters, and the usual length to the conversation's own.
  const words = `Well ${'and on '.repeat(200)}`
  assert.ok(selfWords(words, as({ length: 'short' })).length <= 221)
  assert.ok(selfWords(words, as({})).length > 400 && selfWords(words, as({})).length <= CHAT_MAX + 1)
})

test('a reply that poses as a person gives way to the plain line, in the manners set', async () => {
  for (const [self, want] of [[as({}), SOFTWARE_LINE], [as({ manners: 'formal' }), formal(SOFTWARE_LINE)]] as const) {
    const m = mindOf("Of course, I'm a real person, and I love it here.")
    assert.deepEqual(await sloaneChat(m.mind, () => true, 'city', { self: fixed(self) }).reply([you('do you like the harbour')], live()), { kind: 'said', text: want })
    assert.equal(m.seen.stopped, true)
  }
  assert.doesNotMatch(formal(SOFTWARE_LINE), /['’]/)
})

test('the sentence that says what will be done is put in the words Sloane is set to, and read again at every sentence', async () => {
  const line = 'Two sub-agents will tidy the harbour by 21:00.'
  assert.equal(sloanePrompt(line, SELF_DEFAULT), sloanePrompt(line))
  assert.match(sloanePrompt(line), /in your own warm, plain words, in one or two short sentences\. Keep every number/)
  assert.match(sloanePrompt(line, as({ tone: 'brisk', manners: 'formal', length: 'short' })), /in your own brisk, direct words, formally and with no contractions, in one short sentence\. Keep every number/)
  let self = SELF_DEFAULT
  const m = mindOf('Two sub-agents will have the harbour tidy by 21:00.')
  const voice = sloaneVoice(m.mind, 1000, () => true, () => self)
  await voice.say(line, live())
  self = as({ tone: 'plain' })
  await voice.say(line, live())
  assert.deepEqual(m.asked.map((r) => r.prompt), [sloanePrompt(line), sloanePrompt(line, self)])
})
