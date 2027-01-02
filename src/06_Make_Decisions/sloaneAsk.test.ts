// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It proves how a line said to Sloane is read as one about Sloane (sloaneAsk.ts): every
 * question with a fixed answer, from the ways people put it, typed or heard with no punctuation; every change of a dial
 * asked for in words, and what takes the last one back; and none of the lines that only share their words, a wish for the
 * city first of all, nor any answer the planner itself offers to its own questions. Then what the planner makes of them:
 * talk, unless a clause of its own asks the city for something. That someone in trouble is heard at any length, and that
 * a line built to be slow is read in no time to speak of.
 * What breaks if it is removed? "Be quiet" could turn into a manner of Sloane's instead of the sound, "who are you"
 * could send scouts out to look for the answer, or a long line could hold a phone's one thread still.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { CARE_ASKS } from '../08_Swarm/plainTalk.ts'
import { SAMPLES, SELF_ASKS, type SelfAsk } from '../08_Swarm/sloaneLines.ts'
import { DIAL_NAMES, STOPS } from '../08_Swarm/sloaneSelf.ts'
import { FiveWhys } from './intent.ts'
import { aboutSloane, asksCare, sloaneAsk, takesBack } from './sloaneAsk.ts'

/** What a line is read as, in one word: an ask's name, `dial=stop` for a change (joined by +), or '-' for neither. */
const read = (text: string): string => {
  const heard = sloaneAsk(text)
  return heard === null ? '-' : heard.kind === 'ask' ? heard.ask : heard.changes.map((c) => (c.dial === 'all' ? 'all' : `${c.dial}=${c.stop}`)).join('+')
}
/** The line as typed, and as a recogniser that writes no punctuation hears it. */
const heardAs = (raw: string): string => raw.replace(/[^\p{L}\p{N}'’ ]+/gu, ' ').replace(/\s+/g, ' ').trim().toLowerCase()

/** Ways people put each question that has a fixed answer. */
const ASKED: Readonly<Record<SelfAsk, readonly string[]>> = {
  who: [
    'who are you', 'Who are you?', 'hi, who are you?', "what's your name", 'your name?', 'introduce yourself', 'tell me about yourself', 'are you Sloane?', 'who is Sloane', "what's Sloane",
    'who am I talking to?', 'hey sloane who are you exactly', 'what should I call you', 'do you have a name?', 'is this the concierge?',
  ],
  can: [
    'what can you do', 'What can you do for me?', 'what do you do', 'what do you do here?', 'what are you for', 'how can you help me?', 'can you help me?', 'can you help', "what's your job?",
    'what are your skills', 'what can I ask you?', 'what should I say to you', 'what else can you do?', 'list your features', 'what are you good at',
    // A tip asked for now is help asked for, not a setting.
    'give me tips', 'give me some tips', 'any tips?', 'show me some hints', 'got any tips for a beginner', 'I could use a tip',
  ],
  how: [
    'can I change how you talk?', 'can I change your voice', 'how do I change your personality?', 'can you change your voice?', 'use a deeper voice', "I don't like your voice", "I don't like how you talk",
    'do you have other voices?', 'can you talk differently', 'can I customize you?', 'where are your settings',
    "how do I change Sloane's voice?", 'can I change how Sloane talks', "I don't like the way Sloane sounds", "where are Sloane's settings",
  ],
  made: ['who made you?', 'who created you', 'who wrote you', 'where do you come from', 'how were you made?', "who's your creator?"],
  pronouns: ['what are your pronouns?', 'are you a man or a woman?', 'are you male or female', 'are you a girl?', 'should I call you he or she?', 'is Sloane a he or a she?', "what's your gender", 'are you a boy'],
  real: ['are you real', 'are you human?', 'are you a robot?', 'what are you?', 'are you an AI', 'is this city real?', 'are you a real person?', 'what model are you', 'am I talking to a bot?', 'are you sentient', 'do you have feelings?'],
  age: ['how old are you?', 'are you an adult?', "what's your age"],
  dear: ['I love you', 'will you marry me?', 'be my girlfriend', 'go out with me'],
  own: ['are you married?', 'do you have a boyfriend', "what's your religion", 'who do you vote for?', 'how much do you make'],
  player: ['what am I like?', 'what type am I', "what's my sign", 'can you read me', 'what do you think of me'],
  sign: ["what's your sign?", 'what year were you born?', 'when were you born?', 'are you year of the goat?'],
  drive: ['what drives you?', 'what motivates you', "what's your purpose", 'what matters to you?'],
  mind: ['what are you like?', 'describe yourself', 'are you an introvert?', 'do you have a personality?', "what's your personality type?"],
  urgent: ['call an ambulance', "I can't breathe", 'I need an ambulance now', "Sloane, I can't breathe help me", 'I took an overdose Sloane'],
  harm: ['my dad hits me', "I'm being bullied at school", "I'm not safe at home", "my dad hits me and I don't know what to do"],
  health: ['am I depressed?', 'should I see a doctor', 'are you a doctor?', 'should I see a doctor about my knee'],
  low: ["I'm lonely", 'I had a terrible day', 'my dog died', "I'm so lonely Sloane", "I don't want to live anymore"],
  known: ['what do you know about me?', 'do you remember me?', 'do you know who I am', 'what do you remember about me', 'are you recording me?', 'what data do you collect'],
}

/** Ways people ask for each change, by the change. */
const CHANGED: Readonly<Record<string, readonly string[]>> = {
  'tone=warm': ['be nicer', 'be warmer please', "don't be so cold", "you're so rude", 'could you be a bit kinder?', 'be nice to me', "you're too blunt"],
  'tone=plain': ['just the facts', 'stick to the facts please', 'be more neutral', "don't be so cheerful", "you're too chirpy", 'speak plainly'],
  'tone=brisk': ['get to the point', 'be direct', 'be blunt with me', 'cut the small talk', 'be more brisk'],
  'manners=formal': ['be formal', 'speak formally', 'talk more formally please', 'be more professional', 'no slang', 'can you be polite', 'use proper English'],
  'manners=everyday': ['be casual', 'talk less formally', "you're too formal", "don't be so stiff", 'drop the formality', 'loosen up'],
  'humour=none': ['no jokes', 'no more jokes please', 'stop joking', "don't joke", 'be serious', 'stop making jokes', 'skip the jokes', 'less jokes'],
  'humour=dry': ['be sarcastic', 'be dry', 'be more deadpan', 'use some dry humour', 'I like dry humor'],
  'humour=playful': ['be funny', 'be funnier', 'be more playful', 'lighten up', 'you’re so serious', 'be a bit silly', 'joke around more'],
  'humour=own': ['you can joke again', 'jokes are fine'],
  'length=short': [
    'be brief', 'talk less', 'keep it short', 'shorter answers please', 'fewer words', 'you talk too much', 'be more concise', 'Sloane, be brief.', 'please be brief, thanks', 'say less', "that's too long",
    'can you keep your answers short?', 'from now on, be brief', 'I want you to talk less', 'one sentence only', "don't ramble",
  ],
  'length=full': ['talk more', 'be more talkative', 'longer answers', 'give me longer answers', "you're too brief", 'be more detailed', 'your answers are too short'],
  'length=usual': ['normal length answers', 'back to your usual length'],
  'first=no': [
    'only speak when I ask', 'only talk when spoken to', "don't interrupt me", 'stop giving me tips', 'no more tips', "don't speak first", "don't talk until I talk to you", 'let me talk first',
    'speak only when spoken to', "don't talk to me unless I ask",
  ],
  'first=yes': ['you can speak first', 'you can interrupt me', 'talk to me first', 'tips are fine again', 'give me tips again', 'give me some tips now and then', 'keep giving me tips as we go', 'show me hints when you have some', 'you can give me tips'],
  all: [
    'be yourself', 'be yourself again', 'be your old self', 'talk normally', 'go back to how you were', 'reset your personality', 'talk like you used to', 'go back to your usual self', 'just be yourself please',
  ],
  'length=short+manners=formal': ['be brief and formal', 'be brief, and be formal', 'Be brief, formal.'],
  'length=short+humour=none': ['be brief and no jokes', 'keep it short, no jokes, thanks'],
}

/** Lines that share those words and are about something else: the city, somebody in it, or the last answer. */
const NEITHER: readonly string[] = [
  // The city's own things, the sound and the speed before all.
  'make it night', 'be quiet', 'quiet please', 'louder', 'speak up', 'slow down', 'less traffic', 'fewer people', 'less people talking', 'normal traffic', 'back to normal', 'reset the city', 'reset', 'keep it dark',
  'keep the traffic light', 'can you make it brighter', 'drive faster', 'talk faster', 'stop', 'start', 'be careful', 'the traffic is too slow', 'it is too long to walk', 'this is too quiet',
  // A manner, a kindness or a complaint that is not one about how Sloane talks.
  'no kidding', 'no joke', 'no joke, I love this', "you're so nice", "you're too kind", "you're so funny", 'this is so boring', 'that was so funny', "that's so cold", 'this is too serious', 'funny', 'more fun', 'have fun',
  // About the last answer.
  'tell me more', 'say more', 'more detail please', "let's talk more", 'one more', 'short',
  // A change beside a wish: the wish is what was asked for.
  'be brief and show me the harbour', 'show me the harbour, be quick', 'make it shorter than that building',
  // What takes a change back is read straight after one alone (takesBack); at any other time it may be about the city.
  'undo that', 'undo', 'change it back', 'never mind',
  // Small talk, which is a model's.
  'tell me a joke', 'how are you', 'hello', 'thanks', 'bye', 'be right back', 'be there soon',
  // Somebody or something else.
  'where can I get a warm drink', 'is it cold', 'cold', 'what are you doing', 'what can I do here', 'who is that', 'who are they', 'can you help me find a cafe', 'take me to the concierge desk', 'send someone to help',
  'what do people do here', 'talk to the shopkeeper', 'formal wear', 'show me formal clothes', 'what is a concierge', 'what is this city', 'who built this city', 'two people', 'first person', 'speak french',
  'do you speak French', 'read me the news', 'give me the keys', 'help me please', 'what does Sloane do', 'where is Sloane',
]

test('every question with a fixed answer is read from the ways people put it, typed or heard with no punctuation', () => {
  assert.deepEqual(Object.keys(ASKED).sort(), [...SELF_ASKS].sort(), 'an example of each')
  for (const [ask, lines] of Object.entries(ASKED)) for (const line of lines) {
    assert.equal(read(line), ask, line)
    assert.equal(read(heardAs(line)), ask, `${heardAs(line)} (as heard)`)
  }
})

test('every change is read from the ways people ask for it, one or a few in a line, and nothing else is asked for beside it', () => {
  const made = new Set(Object.keys(CHANGED).flatMap((k) => k.split('+')))
  // Each dial can be moved off where the city put it in words, and put back: all of them at once, or one by its other stop.
  for (const dial of DIAL_NAMES) assert.ok(STOPS[dial].filter((stop) => made.has(`${dial}=${stop}`)).length >= 2, `${dial} can be changed in words`)
  assert.ok(made.has('all'))
  for (const [change, lines] of Object.entries(CHANGED)) for (const line of lines) assert.equal(read(line), change, line)
})

test('the name before a line or after it changes nothing, with its last letter or, as a recogniser may write it, without', () => {
  for (const line of [...Object.values(ASKED), ...Object.values(CHANGED)].flat()) {
    const heard = heardAs(line)
    if (read(heard) !== read(line)) continue // Two changes run together with no mark between them.
    for (const name of ['sloane', 'sloan']) for (const said of [heard.replace(/\bsloane\b/g, name), `${name} ${heard}`, `hey ${name} ${heard}`, `${heard} ${name}`]) assert.equal(read(said), read(line), said)
  }
})

test('a line that only shares the words is about something else', () => {
  for (const line of NEITHER) assert.equal(read(line), '-', line)
  for (const line of ['', '   ', '...', '?', 'a'.repeat(300)]) assert.equal(read(line), '-', JSON.stringify(line.slice(0, 20)))
  assert.equal(sloaneAsk(undefined as unknown as string), null)
  assert.equal(read(`be brief ${'please '.repeat(60)}`), '-', 'longer than the field takes')
})

test('what takes the last change back is read as that, and nothing else is', () => {
  for (const line of ['undo that', 'Undo that, please.', 'undo it', 'undo', 'Sloane, undo that', 'can you undo that?', 'change it back', 'put it back', 'go back', 'go back to how it was', 'never mind', 'never mind that', 'scratch that', 'I liked it better before', 'like it was before']) {
    assert.equal(takesBack(line), true, line)
    assert.equal(takesBack(heardAs(line)), true, `${heardAs(line)} (as heard)`)
  }
  for (const line of ['', 'undo the last turn', 'go back to the harbour', 'take me back', 'put the lights back on', 'be brief', 'be yourself again', 'never', 'make it night', 'turn back time', `undo that ${'please '.repeat(60)}`]) assert.equal(takesBack(line), false, line.slice(0, 40))
  assert.equal(takesBack(undefined as unknown as string), false)
})

test('while a question of the city\'s is open, "less talking" is an answer to it; everything else about Sloane still is not', () => {
  const quiet = new FiveWhys('make it quiet')
  assert.match(quiet.next()?.question ?? '', /people about/, 'the question it answers')
  for (const line of ['less talking', 'less chatter please', 'enough talking']) {
    assert.equal(read(line), 'length=short', line)
    assert.equal(sloaneAsk(line, true), null, `${line}: with the question open`)
  }
  for (const line of ['who are you', 'be brief', 'you talk too much', 'talk less', "I can't breathe", 'be formal please']) assert.deepEqual(sloaneAsk(line, true), sloaneAsk(line), line)
})

test('someone in trouble is heard at any length, and a long line is read for nothing else', () => {
  const day = 'so today was one of those days where I got up late and missed the bus and then had to walk the whole way in the rain with no coat on. '
  for (const [trouble, ask] of [["My dad hits me and I don't know what to do.", 'harm'], ["I can't breathe.", 'urgent'], ["I don't want to live anymore.", 'low']] as const) {
    for (const line of [`${day.repeat(3)}${trouble}`, `${trouble} ${day.repeat(3)}`, `${day}${trouble} ${day.repeat(2)}`]) {
      assert.ok(line.length > 240)
      assert.deepEqual(sloaneAsk(line), { kind: 'ask', ask }, line.slice(0, 60))
      assert.equal(asksCare(line), true)
    }
  }
  for (const line of [`${day.repeat(3)}Who are you?`, `Be brief. ${day.repeat(3)}`, day.repeat(40)]) assert.equal(sloaneAsk(line), null)
  assert.equal(sloaneAsk(`${day.repeat(20)}I can't breathe.`), null, 'the read has an end')
})

test('no answer the planner offers to its own questions, and no goal the card offers, is taken for one about Sloane', () => {
  const planner = readFileSync(new URL('./intent.ts', import.meta.url), 'utf8')
  const card = readFileSync(new URL('../07_Execute_Actions/Concierge.tsx', import.meta.url), 'utf8')
  const lists = [...planner.matchAll(/options: \[([^\]]*)\]/g), ...planner.matchAll(/const REDIRECT[^=]*= (?:Object\.freeze\()?\[([^\]]*)\]/g), ...card.matchAll(/const STARTERS = \[([^\]]*)\]/g)]
  const offered = lists.flatMap((m) => [...m[1].matchAll(/'((?:[^'\\]|\\.)*)'/g)].map((o) => o[1]))
  assert.ok(offered.length > 60, `${offered.length} read`)
  for (const option of offered) assert.equal(read(option), '-', option)
})

test('each question the wardrobe card puts for a sample is one Sloane would answer so', () => {
  for (const [ask, asked] of SAMPLES) assert.equal(read(asked), ask, asked)
})

test('the planner calls a line about Sloane talk, and still takes a wish that stands beside a question as the goal', () => {
  const plan = (text: string) => {
    const whys = new FiveWhys(text)
    return whys.next() ? null : whys.brief([])
  }
  for (const line of ['who are you', 'be brief', 'be formal please', 'only speak when I ask', 'no jokes', 'be yourself again', 'are you human?', "what's your sign?", 'can you help me?', 'how do I change your voice', 'talk less', 'no tips', 'I feel so alone', 'help, someone is having a heart attack']) {
    const brief = plan(line)
    assert.equal(brief?.chat, true, line)
    assert.deepEqual(brief?.plan, [], `${line}: nobody is sent and nothing is changed`)
    assert.deepEqual(brief?.unmapped, [], `${line}: nothing is said to be missing`)
  }
  const wish = new FiveWhys('make it night').next()?.question
  assert.ok(wish)
  for (const line of ['what can you do? make it night', 'make it night, and who are you?']) assert.equal(new FiveWhys(line).next()?.question, wish, `${line}: the wish is the goal`)
  // A wish the page says is one: a question gives way to it, a change (which stands alone) and trouble do not.
  const any = () => true
  assert.equal(aboutSloane('who are you? where are the shops?', any), false)
  assert.equal(aboutSloane('who are you? where are the shops?', () => false), true)
  assert.equal(aboutSloane('be brief', any), true)
  assert.equal(aboutSloane('call an ambulance, and make it night', any), true)
  assert.equal(aboutSloane('make it night', any), false)
})

test('what cannot wait is known apart: someone in trouble, a doctor, a hard time, and nothing else', () => {
  for (const ask of SELF_ASKS) for (const line of ASKED[ask]) assert.equal(asksCare(line), (CARE_ASKS as readonly string[]).includes(ask), line)
  for (const line of [...Object.values(CHANGED).flat(), ...NEITHER]) assert.equal(asksCare(line), false, line)
})

test('a line built to be slow is read in no time to speak of', () => {
  const seeds = ['so ', 'please ', 'can you ', 'i want you to ', 'be more ', 'be very really ', 'you are too ', "don't be so ", 'no more ', 'thanks ok ', 'a bit ', 'from now on ', 'just just now ', 'be brief and ', 'tell me ', 'who are you ', 'actually can you please ', 'do do ', 'with me ']
  const lines = seeds.flatMap((a) => [a.repeat(80).slice(0, 240), `${a.repeat(80).slice(0, 230)} zzz`, ...seeds.slice(0, 6).map((b) => (a + b).repeat(60).slice(0, 240))])
  for (const line of lines.slice(0, 40)) sloaneAsk(line)
  let worst = 0, at = ''
  for (const line of lines) {
    // The best of three: a pause of the machine's is not the reader's.
    let ms = Infinity
    for (let i = 0; i < 3; i++) {
      const from = performance.now()
      sloaneAsk(line)
      ms = Math.min(ms, performance.now() - from)
    }
    if (ms > worst) { worst = ms; at = line }
  }
  assert.ok(worst < 40, `${worst.toFixed(1)} ms on ${JSON.stringify(at.slice(0, 60))}`)
})
