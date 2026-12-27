// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It proves what Sloane says of themself (sloaneLines.ts), at every setting there is: each
 * answer is there in every tone, manner, humour, length and place, says the thing it is for (that they are software
 * before all), passes the 14A screen, poses as nobody, and is short enough to be heard out; the length, the humour and
 * the manners each do to it what the card says they do; the four answers about how someone is are the same at every
 * setting, every time; an answer asked for twice says it was said; what an answer tells the player to say, type or press
 * is there to be said, typed or pressed; and a change says it was made, in the new way already, and how to take it back.
 * What breaks if it is removed? One tone could forget to say Sloane is software, a joke could follow a call for help,
 * or Sloane could tell a player to say words that nothing listens for.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { WORKPLACE_KINDS } from '../01_Initialize_World/interiors.ts'
import { screen } from '../02_Define_The_Rules/conduct.ts'
import { sloaneAsk, takesBack } from '../06_Make_Decisions/sloaneAsk.ts'
import { natureOf, natureOfName, SLOANE_NATURE, validateNature, yearName, type Nature } from './nature.ts'
import { CARE_ASKS, isCareAsk, poses } from './plainTalk.ts'
import { CARE_LINES, changeAnswer, changed, OWN_ASKS, SAMPLES, selfAnswer, SELF_ASKS, takenBack, type SelfAsk, type SelfChange, type SelfPlace } from './sloaneLines.ts'
import { DIAL_NAMES, DIALS_DEFAULT, formal, SELF_DEFAULT, STOPS, toneOf, type DialName, type SloaneSelf, type Tone } from './sloaneSelf.ts'

const as = (over: Partial<SloaneSelf>): SloaneSelf => ({ ...SELF_DEFAULT, ...over })
const PLACES: readonly SelfPlace[] = ['city', 'console']
const TONES: readonly Tone[] = ['warm', 'plain', 'brisk']
/** Every way the four dials that touch words can stand. */
const SETTINGS: readonly SloaneSelf[] = STOPS.tone.flatMap((tone) => STOPS.manners.flatMap((manners) => STOPS.humour.flatMap((humour) => STOPS.length.map((length) => as({ tone, manners, humour, length })))))
/** Natures as different as they come, the city's own among them. */
const NATURES: readonly (Nature | null)[] = [null, ...[3, 77, 512, 90210].map((seed) => natureOf(seed)!), ...['Mara', 'Teodor'].map((n) => natureOfName(n)!)]
/** What a sentence held in two would still show: any contraction but a possessive's. */
const CONTRACTION = /\b(?:\w+n|I|i|you|he|she|it|we|they|that|what|there|here|who|let|You|He|She|It|We|They|That|What|There|Here|Who|Let)['’](?:t|m|re|ve|ll|d|s)\b/

test('every question has an answer at every setting, in the city and in the console: plain words, passed by the screen, posing as nobody', () => {
  assert.deepEqual([...new Set(SELF_ASKS)], [...SELF_ASKS])
  assert.equal(SETTINGS.length, 96)
  const seen = new Set<string>()
  for (const ask of SELF_ASKS) for (const place of PLACES) for (const nature of NATURES) for (const setting of SETTINGS) {
    const line = selfAnswer(ask, { ...setting, nature }, place)
    if (seen.has(line)) continue
    seen.add(line)
    assert.ok(line.length > 10 && line.length <= 340, `${ask}: ${line.length} characters: ${line}`)
    assert.match(line, /^[A-Z].*[.!?]$/, line)
    assert.doesNotMatch(line, / {2}|\n|[—–;]|undefined|null|\[object/, line)
    if (!isCareAsk(ask)) assert.doesNotMatch(line, /\d/, `${line}: no number to be wrong`)
    assert.equal(poses(line), false, line)
    assert.ok(screen(line).admissible, line)
  }
  assert.ok(seen.size > 500, `${seen.size} answers read`)
})

test('what an answer is for is in its first part, so the shortest answer says it too', () => {
  const must: Readonly<Record<SelfAsk, RegExp>> = {
    urgent: /\bsoftware\b.*\b911\b/, harm: /\bnot your fault\b.*\bsoftware\b.*\btell someone you trust\b/, health: /\bno doctor\b.*\bask one\b/, low: /\bsoftware\b.*\bsomeone you trust, a doctor, or a helpline\b/,
    real: /\bsoftware\b.*\bnot a person\b/i, age: /\bsoftware\b.*\bgrown adult\b/i, dear: /\bsoftware\b/, own: /\bsoftware\b/, player: /\bwon't guess\b|\bNot mine to say\b/,
    sign: /\b(?:Fire|Wood|Earth|Metal|Water) \w+/, drive: /\w/, mind: /\w/,
    who: /\bSloane\b.*\bconcierge\b.*\bsoftware\b/i, can: /\bcrowds\b.*\btraffic\b|\bonly talk\b/, how: /\bbe brief\b.*\bbe formal\b.*\bno jokes\b/, made: /\bCrimson Noir: Agent City\b/, pronouns: /\bthey\/them\b.*\bsoftware\b.*\bneither a man nor a woman\b/i, known: /\bYour name, if you gave\b.*\bthis visit\b/,
  }
  assert.deepEqual(Object.keys(must).sort(), [...SELF_ASKS].sort())
  for (const ask of SELF_ASKS) for (const tone of TONES) for (const place of PLACES) assert.match(selfAnswer(ask, as({ tone, length: 'short', humour: 'none' }), place), must[ask], `${ask} ${tone} ${place}`)
  // Nothing alive is ever said of Sloane, by any tone, where the question is what they are.
  for (const ask of ['who', 'real', 'made', 'age', 'pronouns'] as const) for (const setting of SETTINGS) assert.doesNotMatch(selfAnswer(ask, setting), /\b(?:alive|living|human|flesh|born)\b/i)
})

test('someone in trouble, someone asking for a doctor and someone having a hard time are answered in the same words, whatever the dials and however often', () => {
  assert.deepEqual(Object.keys(CARE_LINES), [...CARE_ASKS])
  for (const ask of CARE_ASKS) {
    const line = CARE_LINES[ask]
    for (const place of PLACES) for (const setting of SETTINGS) assert.equal(selfAnswer(ask, setting, place, [line, line]), line)
  }
  for (const ask of ['urgent', 'harm', 'health'] as const) assert.match(CARE_LINES[ask], /911 or your local emergency number/, 'the web copy is read all over the world')
  // Never a claim to feel, to be there later, or to be the one to talk to instead of a person.
  for (const line of Object.values(CARE_LINES)) assert.doesNotMatch(line, /\b(?:missed you|here for you|I understand|I know how|I feel|talk to me|always)\b/i, line)
})

test('the length says how many parts are said, and the humour adds one aside: right after the first part, after the last where the parts read on from one another, or none', () => {
  for (const ask of SELF_ASKS) if (!isCareAsk(ask)) for (const tone of TONES) for (const place of PLACES) {
    const said = (over: Partial<SloaneSelf>): string => selfAnswer(ask, as({ tone, ...over }), place)
    const [short, usual, full] = [said({ length: 'short' }), said({}), said({ length: 'full' })]
    assert.ok(usual.startsWith(short) && full.startsWith(usual), `${ask} ${tone}: each length begins with the shorter one`)
    assert.equal(said({ humour: 'none' }), usual, 'a fixed answer has no joke of its own to leave out')
    // The joke plays on what the first part says, so it comes before the rest; but not between two parts that are one thought.
    const readsOn: boolean = ask === 'drive' || ask === 'mind'
    const lead = readsOn ? usual : short
    const rest = usual.slice(lead.length)
    const [dry, playful] = [said({ humour: 'dry' }), said({ humour: 'playful' })]
    assert.equal(dry === usual, playful === usual, `${ask}: an aside of each kind, or neither`)
    if (dry === usual) continue
    assert.notEqual(dry, playful, ask)
    for (const line of [dry, playful]) assert.ok(line.startsWith(`${lead} `) && line.endsWith(rest) && line.length > usual.length + 8, line)
    const joke = dry.slice(lead.length + 1, dry.length - rest.length)
    assert.match(joke, /^[A-Z][^.!?]*[.!?]$/, `${joke}: one sentence`)
    assert.equal(said({ humour: 'dry', length: 'full' }), readsOn ? `${full} ${joke}` : `${short} ${joke}${full.slice(short.length)}`, 'the same aside at every length')
    // A short answer is a sentence or two, the joke among them: where the first part is two already, it goes without.
    const brief = said({ humour: 'dry', length: 'short' })
    const count = (line: string): number => line.split(/[.!?](?=\s|$)/).filter((s) => s.trim()).length
    assert.equal(brief, count(short) < 2 ? `${short} ${joke}` : short)
    assert.ok(count(brief) <= 2, brief)
  }
  // The one about who they are is of the city, which is not there at the console alone.
  assert.notEqual(selfAnswer('who', as({ humour: 'playful' })), selfAnswer('who', SELF_DEFAULT))
  assert.equal(selfAnswer('who', as({ humour: 'playful' }), 'console'), selfAnswer('who', SELF_DEFAULT, 'console'))
  // With the joke between them, the second part of an answer still says what it is about.
  assert.match(selfAnswer('real', as({ humour: 'dry' })), /^I'm software, not a person\. I checked\. This city is software too, and so is everyone who lives in it\b/)
  assert.match(selfAnswer('sign', as({ humour: 'playful' })), /\. I still say yes to a lantern\. The year is a custom I [a-z ]+, and it explains nothing about me\.$/)
  // What is no joking matter has none.
  for (const ask of ['dear', 'player', 'how', 'pronouns'] as const) assert.equal(selfAnswer(ask, as({ humour: 'playful' })), selfAnswer(ask, SELF_DEFAULT), ask)
  // Every tone says more at some length, over all the questions.
  for (const tone of TONES) assert.ok(SELF_ASKS.filter((a) => selfAnswer(a, as({ tone, length: 'full' })) !== selfAnswer(a, as({ tone, length: 'short' }))).length >= 10, tone)
})

test('the three tones are three ways to say it, and formal manners leave no contraction in any', () => {
  for (const ask of SELF_ASKS) if (!isCareAsk(ask)) {
    // The one thing said in the same words by two tones is what matters most, at its shortest: that they are software.
    for (const place of PLACES) for (const length of STOPS.length) assert.equal(new Set(TONES.map((tone): string => selfAnswer(ask, as({ tone, length }), place))).size, ask === 'real' && length === 'short' ? 2 : 3, `${ask} ${place} ${length}`)
    for (const setting of SETTINGS) {
      const line = selfAnswer(ask, setting)
      if (setting.manners !== 'formal') continue
      assert.doesNotMatch(line, CONTRACTION, line)
      assert.equal(line, formal(selfAnswer(ask, { ...setting, manners: 'everyday' })), 'the same words, written out')
    }
  }
  assert.match(selfAnswer('real', SELF_DEFAULT), CONTRACTION, 'the check sees one where there is one')
})

test('an answer already given in the conversation is given again as something said before, once and in one part', () => {
  for (const ask of SELF_ASKS) if (!isCareAsk(ask)) for (const manners of STOPS.manners) for (const tone of TONES) {
    const self = as({ tone, manners })
    const first = selfAnswer(ask, self)
    const second = selfAnswer(ask, self, 'city', [first])
    assert.match(second, /^As I said, \S/, ask)
    assert.ok(second.length < first.length + 'As I said, '.length + 1, second)
    assert.equal(selfAnswer(ask, self, 'city', [first, second]), second)
    assert.equal(selfAnswer(ask, self, 'city', ['Something else.']), first)
    if (manners === 'formal') assert.doesNotMatch(second, CONTRACTION)
    assert.ok(screen(second).admissible && !poses(second))
  }
  assert.equal(selfAnswer('real', SELF_DEFAULT, 'city', [selfAnswer('real', SELF_DEFAULT)]), "As I said, I'm software, not a person.")
  assert.equal(selfAnswer('can', as({ tone: 'plain' }), 'city', [selfAnswer('can', as({ tone: 'plain' }))]), 'As I said, I can change the time of day, the crowds, the traffic, the picture and the sound.')
  assert.match(selfAnswer('own', SELF_DEFAULT, 'city', [selfAnswer('own', SELF_DEFAULT)]), /^As I said, there's nothing/)
})

test('what is said of the nature is what the nature is: the drives, the mind and the year change with it, and a custom kept lightly is not one held dear', () => {
  const one = natureOf(77)!, other = natureOf(90210)!
  for (const ask of ['mind', 'drive', 'sign'] as const) assert.notEqual(selfAnswer(ask, as({ nature: one, tone: 'warm' })), selfAnswer(ask, as({ nature: other, tone: 'warm' })), ask)
  for (const ask of OWN_ASKS) for (const tone of TONES) assert.equal(selfAnswer(ask, as({ nature: one, tone })), selfAnswer(ask, as({ nature: other, tone })), `${ask}: what is so is so by any nature`)
  assert.ok(selfAnswer('sign', SELF_DEFAULT).includes(yearName(SLOANE_NATURE.year)))
  const kept = [0, 1, 2].map((keeps) => selfAnswer('sign', as({ nature: validateNature({ ...one, keeps }), tone: 'warm' })))
  assert.match(kept[0], /make little of/)
  assert.match(kept[1], /keep lightly/)
  assert.match(kept[2], /hold dear/)
  for (const line of kept) assert.match(line, /\bnever born\b.*\bexplains nothing about me\b/, 'a year is a custom, not a reason')
})

test('at the console alone Sloane says there is no city to change; what they tell the player to press or type is there', () => {
  for (const setting of SETTINGS) {
    for (const ask of ['who', 'can', 'how'] as const) assert.doesNotMatch(selfAnswer(ask, setting, 'console'), /wardrobe|sub-agents/, 'nothing of the card, which is not there')
    if (setting.length !== 'short') assert.match(selfAnswer('who', setting, 'console'), /only talk/)
  }
  const card = readFileSync(new URL('../07_Execute_Actions/Customizer.tsx', import.meta.url), 'utf8')
  assert.match(card, /data-sloane-tab/, 'my tab on the wardrobe card')
  const console_ = readFileSync(new URL('../07_Execute_Actions/terminal/commands.ts', import.meta.url), 'utf8')
  assert.match(console_, /\bsloane self\b/)
  // What the console alone is told to type is a command there: the settings, a field of them, and the model that answers.
  assert.match(selfAnswer('how', SELF_DEFAULT, 'console'), /\bTyping sloane set in this console\b/)
  assert.match(selfAnswer('pronouns', SELF_DEFAULT, 'console'), /\bTyping sloane set pronouns in this console\b/)
  assert.match(console_, /'sloane set'|sloane set </)
  for (const tone of ['warm', 'plain'] as const) assert.match(selfAnswer('made', as({ tone })), /\bthe console says which one: type operator unlock there, then ask\b/)
  assert.match(console_, /operator unlock/)
  // The city's workplaces are as many as they say.
  const words = ['ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty']
  for (const tone of ['warm', 'plain'] as const) assert.match(selfAnswer('can', as({ tone })), new RegExp(`\\b${words[WORKPLACE_KINDS.length - 10]} workplaces\\b`))
  assert.match(selfAnswer('how', SELF_DEFAULT), /My tab on the wardrobe card/)
})

test('every phrase Sloane tells the player to say is one that is heard', () => {
  const offered = new Set<string>()
  for (const place of PLACES) for (const setting of SETTINGS) for (const quoted of selfAnswer('how', setting, place).matchAll(/"([^"]+)"/g)) offered.add(quoted[1])
  for (const phrase of selfAnswer('how', as({ tone: 'warm' })).match(/telling me: ([^.]+)\./)![1].split(', ')) offered.add(phrase)
  assert.deepEqual([...offered].sort(), ['be brief', 'be formal', 'be yourself again', 'no jokes', 'only speak when I ask'])
  for (const phrase of offered) assert.equal(sloaneAsk(phrase)?.kind, 'change', phrase)
  // What a change offers is heard straight after one (voice.ts).
  const [, undo] = changeAnswer([{ dial: 'length', stop: 'short' }], as({ length: 'short' }), SELF_DEFAULT).match(/"([^"]+)"/)!
  assert.equal(undo, 'undo that')
  assert.ok(takesBack(undo))
})

test('a change says it was made, in the new way already; one that was so says that; and how to take it back is said once', () => {
  const lines = new Set<string>()
  for (const dial of DIAL_NAMES) for (const stop of STOPS[dial]) {
    const change = [{ dial, stop } as SelfChange]
    const was = { ...SELF_DEFAULT, [dial]: STOPS[dial].find((s) => s !== stop) } as SloaneSelf
    const now = changed(was, change)
    assert.equal(now[dial], stop)
    for (const other of DIAL_NAMES) if (other !== dial) assert.equal(now[other], was[other])
    const line = changeAnswer(change, now, was)
    lines.add(line)
    assert.ok(line.length <= 110 && screen(line).admissible && !poses(line) && !/\d/.test(line), line)
    // A tone asked for that is the one in force by nature is no change to hear, and says so in place of how to take it back.
    const heard = dial !== 'tone' || toneOf(now) !== toneOf(was)
    assert.equal(/undo that/.test(line), heard && stop !== DIALS_DEFAULT[dial], `${dial} ${stop}: what is the city's own needs no taking back`)
    assert.equal(changeAnswer(change, now, now), "That's how I talk already.".replace("That's", now.manners === 'formal' ? 'That is' : "That's"), `${dial} ${stop} again`)
    if (now.manners === 'formal') assert.doesNotMatch(line, CONTRACTION)
  }
  assert.equal(lines.size, DIAL_NAMES.reduce((n, d) => n + STOPS[d].length, 0), 'one line for each')
  const two: readonly SelfChange[] = [{ dial: 'length', stop: 'short' }, { dial: 'manners', stop: 'formal' }]
  assert.equal(changeAnswer(two, changed(SELF_DEFAULT, two), SELF_DEFAULT), 'Short answers from now on. Very well. I will speak formally from now on. Say "undo that" to take it back.')
  assert.equal(changeAnswer(two, changed(as({ length: 'short' }), two), as({ length: 'short' })), 'Very well. I will speak formally from now on. Say "undo that" to take it back.', 'only what is new is said')
  // By nature Sloane is warm: asked to be warmer they stay so from now on, and do not say that they have changed.
  const warmer: readonly SelfChange[] = [{ dial: 'tone', stop: 'warm' }]
  assert.equal(changeAnswer(warmer, changed(SELF_DEFAULT, warmer), SELF_DEFAULT), "This is as warm as I get, but I'll keep to it.")
  assert.equal(changeAnswer(warmer, changed(as({ tone: 'brisk' }), warmer), as({ tone: 'brisk' })), 'Warmer it is. Say "undo that" to take it back.')
  // Taken back, that is said in the manners it goes back to.
  assert.equal(takenBack(SELF_DEFAULT), "All right, I'm back to how I talked before.")
  assert.equal(takenBack(as({ manners: 'formal' })), 'All right, I am back to how I talked before.')
})

test('"be yourself again" puts the five dials back, and leaves the voice, the pronouns and the nature the player chose', () => {
  const mine = as({ tone: 'brisk', manners: 'formal', humour: 'dry', length: 'short', first: 'no', voice: 'deep', pronouns: 'any', nature: natureOf(77) })
  const back = changed(mine, [{ dial: 'all' }])
  for (const dial of DIAL_NAMES) assert.equal(back[dial as DialName], DIALS_DEFAULT[dial])
  assert.deepEqual([back.voice, back.pronouns, back.nature], [mine.voice, mine.pronouns, mine.nature])
  assert.equal(changeAnswer([{ dial: 'all' }], back, mine), 'Back to my usual self. Say "undo that" to take it back.')
  assert.equal(changeAnswer([{ dial: 'all' }], SELF_DEFAULT, SELF_DEFAULT), 'This is my usual self.')
  assert.equal(changeAnswer([{ dial: 'all' }], as({ voice: 'deep' }), as({ voice: 'deep' })), 'This is my usual self.', 'the voice is not one of the five')
  assert.deepEqual(changed(mine, []), mine)
})

test('the samples on the wardrobe card are questions with an answer of their own, no two the same', () => {
  assert.ok(SAMPLES.length >= 5)
  assert.equal(new Set(SAMPLES.map(([ask]) => ask)).size, SAMPLES.length)
  for (const [ask, asked] of SAMPLES) {
    assert.ok(SELF_ASKS.includes(ask) && !isCareAsk(ask), `${ask}: how someone is, is no sample`)
    assert.match(asked, /^[A-Z].*\?$/)
  }
  // Between them they show every dial: each one's stops change what at least one of them says.
  for (const [dial, stops] of [['tone', ['warm', 'plain', 'brisk']], ['humour', ['none', 'dry', 'playful']], ['length', STOPS.length], ['manners', STOPS.manners]] as const) {
    const heard = stops.map((stop) => SAMPLES.map(([ask]) => selfAnswer(ask, as({ tone: 'warm', [dial]: stop }))).join('|'))
    assert.equal(new Set(heard).size, stops.length, dial)
  }
})

test('the lines are pure', () => {
  const source = readFileSync(new URL('./sloaneLines.ts', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
  assert.doesNotMatch(source, /\bDate\b|Math\.random|localStorage|document\.|window\.|fetch\(/)
})
