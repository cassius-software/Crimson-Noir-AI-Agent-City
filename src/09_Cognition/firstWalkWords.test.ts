// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? The first walk's words moved into the catalogs (src/lang/en/walk.ts), and this holds the
 * English to what the walk said before, word for word: every line of every stage, on a keyboard, on each pad and on a
 * touch screen, with and without a name, on a map with and without shops and homes, and the hint's distance and
 * direction to a workplace (the old templates are copied below; two small fixes are named where they are). It also
 * pins how the languages meet the walk: the walk says its lines in English (spoken, and reworded by a model in English
 * only) and the card shows each one said again in the page's language (`lineOf`, Beat.shown), the console's closing
 * banner stays English, and a sample of French and German reads as written.
 * What breaks if it is removed? A word changed in the catalog's English would change what every English-speaking
 * newcomer is told, and nothing would notice; a line spoken in French by an English voice would go unseen.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { EN } from '../lang/en/index.ts'
import { setLang, stateFor, tr } from '../lang/store.ts'
import { FIVE_WS, FirstWalk, askFor, askW, assistLine, cardFor, chapterOf, chapterTitleOf, eli5Of, fiveWsOf, hintFor, lineOf, passedBanner, passedLine, showOf, stepsOf, stuckFor, titleOf, type FirstWalkOptions, type FiveW, type WalkPlace } from './firstWalk.ts'

const english = (): void => setLang(stateFor('en', 'default'))
/** The six steps the walk had before it grew to seventeen (2026-12-27): their English is held word for word below. */
type OldStage = 'move' | 'voice' | 'fleet' | 'work' | 'style' | 'console'
const OLD_STAGES: readonly OldStage[] = ['move', 'voice', 'fleet', 'work', 'style', 'console']
const read = (path: string): string => readFileSync(new URL(path, import.meta.url), 'utf8')

// The walk's English as firstWalk.ts wrote it before its words moved into the catalog, copied word for word.

/** What the visitor does to turn the head and walk, in their own device's words. */
function oldLookHow(o: FirstWalkOptions): { text: string; keep: string } {
  switch (o.family) {
    case 'keyboard': return { text: 'hold the mouse button down and drag', keep: 'drag' }
    case 'pad': return { text: `push the ${o.words.look} stick`, keep: o.words.look }
    case 'touch': return { text: 'drag one finger across the screen', keep: 'drag' }
  }
}
function oldWalkHow(o: FirstWalkOptions): { text: string; keep: string } {
  switch (o.family) {
    case 'keyboard': return { text: `walk a few steps with ${o.words.move} or the arrow keys`, keep: o.words.move }
    case 'pad': return { text: `walk a few steps with the ${o.words.move} stick`, keep: o.words.move }
    case 'touch': return { text: 'walk a few steps with the stick in the corner', keep: 'stick' }
  }
}
function oldPressHow(o: FirstWalkOptions, action: string): string {
  return o.family === 'touch' ? `tap ${action}` : `press ${action}`
}
const oldTap = (o: FirstWalkOptions): string => (o.family === 'touch' ? 'Tap' : 'Click')
/** How a shop's card opens from inside the shop: B on a keyboard (E too, with no car near), the face button that enters a car on a pad, the Browse chip on touch. */
function oldBrowseHow(o: FirstWalkOptions): string {
  switch (o.family) {
    case 'keyboard': return 'press B'
    case 'pad': return `press ${o.words.interact}`
    case 'touch': return 'tap Browse'
  }
}
/** How a home's doorstep card opens from inside the home: the shop's keys (B, E with no car near; the pad's enter button), and on touch the chip, which reads For sale. */
function oldDoorstepHow(o: FirstWalkOptions): string {
  return o.family === 'touch' ? 'tap For sale' : oldBrowseHow(o)
}

/** The card's offer while it lends a hand (shown beside the keys, not spoken: Sloane's spoken hint comes later). */
function oldAssistLine(s: OldStage, o: Pick<FirstWalkOptions, 'family'>): string {
  const button = o.family === 'touch' ? 'tap the button below' : 'use the button below'
  switch (s) {
    case 'fleet': return `Want a hand? Follow the marker to a parked car, or ${button} and I’ll take you there.`
    case 'work': return `Want a hand? Follow the marker to a doorway, or ${button} and I’ll take you in.`
    default: return `Want a hand? ${button.charAt(0).toUpperCase()}${button.slice(1)} and I’ll do it for you.`
  }
}

/** The title of a stage, as the card's header shows it. */
function oldTitleOf(s: OldStage): string {
  switch (s) {
    case 'move': return 'Look and walk'
    case 'voice': return 'Talk to Sloane'
    case 'fleet': return 'The parked fleet'
    case 'work': return 'Inside a workplace'
    case 'style': return 'Your look'
    case 'console': return 'The console'
  }
}

/** The accessible path's button, per stage. */
function oldShowOf(s: OldStage): string {
  switch (s) {
    case 'move': return 'Walk for me'
    case 'voice': return 'Plan one for me'
    case 'fleet': return 'Take me to a car'
    case 'work': return 'Take me inside'
    case 'style': return 'Open the wardrobe'
    case 'console': return 'Open the console'
  }
}

/** Sloane's line at a stage's start: the one thing to do, in the device's words, and the words a rewording must keep. */
function oldAskFor(s: OldStage, o: FirstWalkOptions): { text: string; keep: readonly string[] } {
  const name = o.name?.trim() ? `, ${o.name.trim()}` : ''
  switch (s) {
    case 'move': {
      const l = oldLookHow(o), w = oldWalkHow(o)
      return { text: `Welcome in${name}. Let’s start with your eyes and your feet: ${l.text} and the whole view turns with you; then ${w.text}.`, keep: [l.keep] }
    }
    case 'voice':
      return { text: `Now talk to me${name}. ${oldTap(o)} my name on the chip and tell me a goal in your own words, like “make it night”. I may ask a few questions to be sure what you mean, then I do what can be done now.`, keep: ['chip'] }
    case 'fleet':
      return { text: `See the cars? Find one that is parked, stand right by its door until a prompt appears, and ${oldPressHow(o, o.words.interact)} to get in. Drive a little; the car will not let you hurt anyone.`, keep: [o.words.interact] }
    case 'work':
      return { text: 'Now go indoors. Sixteen workplaces have open doors on the street, from a robotics lab, a warehouse and a kitchen to a greenhouse, a control tower and a server vault. Step through any one of them.', keep: ['door'] }
    // Changed on purpose (2026-12-27): the shops and the homes are steps of their own now, so the wardrobe's line no
    // longer adds them.
    case 'style':
      return { text: `Now choose how you look${name}. ${oldTap(o)} Look at the end of my chip: pick your clothes and their colours, your hair, your skin, your face and your build, then press Done.`, keep: ['Look', 'Done'] }
    case 'console':
      if (o.family === 'touch') return { text: `Last one${name}, and then the city is yours. Open the Menu in the corner and tap Console: the city’s command line, where the city answers to typed words. The moment it opens, everything here is open to you.`, keep: ['Menu', 'Console'] }
      // A pad has no ~ key: its own menu opens the console too, and the on-screen keys rise with it to type on.
      if (o.family === 'pad') return { text: `Last one${name}, and then the city is yours. Open the console with the button on this card, or press ${o.words.console} and choose Console: the city’s command line, where the city answers to typed words, on keys that rise with it. The moment it opens, everything here is open to you.`, keep: ['console'] }
      return { text: `Last one${name}, and then the city is yours. Press the ${o.words.console} key to open the console: the city’s command line, where the city answers to typed words. The moment it opens, everything here is open to you.`, keep: [o.words.console] }
  }
}

/** Sloane's hint for a stage with no progress: the how again, more plainly. */
function oldHintFor(s: OldStage, o: FirstWalkOptions): { text: string; keep: readonly string[] } {
  switch (s) {
    case 'move': {
      const l = oldLookHow(o), w = oldWalkHow(o)
      return { text: `Nothing has moved yet. First ${l.text}, then ${w.text}; three steps is plenty.`, keep: [l.keep] }
    }
    case 'voice':
      return { text: `My chip is the small card with my name on it. ${oldTap(o)} it, choose a goal, type a few words and send them; “make it night” works.`, keep: ['chip'] }
    case 'fleet':
      return { text: `Cars park along the kerbs. Walk up to one until the prompt appears at the bottom of the screen, then ${oldPressHow(o, o.words.interact)}; the button on this card takes you to the nearest one.`, keep: [o.words.interact] }
    case 'work': {
      const p = o.place?.() ?? null
      const n = p ? Math.max(1, Math.round(p.metres)) : 0
      // As before, but for one metre ("about 1 metre", it said "1 metres") and the room's own name after "the" (nearestPlace).
      const where = p ? `The nearest is the ${p.name}, about ${n} ${n === 1 ? 'metre' : 'metres'} to the ${p.bearing}; its door faces the street.` : 'A workplace is a low building with a wide open doorway on the street.'
      return { text: `${where} Walk through the doorway and stop inside; the button on this card takes you there.`, keep: ['doorway'] }
    }
    case 'style':
      return { text: `Look is the small word at the end of my chip. ${oldTap(o)} it, change anything you like or nothing at all, and press Done. The button on this card opens the wardrobe for you.`, keep: ['Look', 'Done'] }
    case 'console':
      if (o.family === 'touch') return { text: 'The Menu is the button marked Menu in the corner. Tap it, then tap Console at the top of the list; the button on this card opens it too.', keep: ['Menu', 'Console'] }
      if (o.family === 'pad') return { text: `The button on this card opens the console; so does ${o.words.console}, then Console, with keys that rise with it. On a keyboard it is the key left of 1, under Esc.`, keep: ['console'] }
      return { text: `The ${o.words.console} key is the one left of 1, under Esc. Press it once and the console drops down from the top of the screen; the button on this card opens it too.`, keep: [o.words.console] }
  }
}

/**
 * What a stage is, explained as to a five-year-old: two or three short sentences in small words, all true of the city
 * as it runs; the look stage names the shops and the homes only on a map that has them (`city.stores`, `city.homes`).
 */
function oldEli5Of(s: OldStage, _city?: FirstWalkOptions['city']): string {
  switch (s) {
    case 'move': return 'This is you, in the city. Turn your head to look around, and walk to go somewhere. The picture goes where you go.'
    case 'voice': return 'I’m Sloane, the city’s helper. Tell me what you want in your own words, and I’ll do what I can.'
    case 'fleet': return 'The city has cars. Find a parked one, get in and drive. Your car will never hurt anyone.'
    case 'work': return 'The people of the city have jobs. Walk through an open door and watch them at work.'
    case 'style': return 'You choose how you look: your clothes, your hair, your skin, your face and your shape.'
    case 'console': return 'The console is where you type to the city. Type a word, press Enter, and the city answers.'
  }
}

/**
 * The five W's of a stage (who, what, when, where, why), each answered in a five-year-old's words, and nothing in them
 * that the city does not do (the shops only where `city.stores`, the homes only where `city.homes`).
 */
function oldFiveWsOf(s: OldStage, city?: FirstWalkOptions['city']): readonly FiveW[] {
  const shops = city?.stores === true
  return Object.freeze(oldAnswersOf(s, shops).map((answer, i) => Object.freeze({ w: FIVE_WS[i]!, answer })))
}

/** The answers to who, what, when, where and why, in that order. */
function oldAnswersOf(s: OldStage, shops: boolean): readonly string[] {
  switch (s) {
    case 'move': return [
      'You. You are a person in this city, standing on the street like everyone else, not a camera floating in the sky.',
      'Looking and walking. Turn your head and the whole picture turns with you; walk, and you move through the city.',
      'Right now, and any time after. There is no rush: if nothing happens for a few seconds, I show you which control to use.',
      'Anywhere on the streets and pavements, and in through any open door.',
      'Because everything else in the city is somewhere, and you have to get there first.',
    ]
    case 'voice': return [
      'Me, Sloane, the city’s concierge. That is a grown-up word for a helper who looks after visitors like you.',
      'A goal, in your own words, like “make it night”. I may ask you a few questions to be sure what you mean, then I change what I can, like the time of day, the picture or the sound, and write the rest down for you.',
      'Whenever you want me. I am on my chip during this walk, and after it too.',
      'On my chip: the small card with my name on it. Open it and tell me there.',
      'Because the city is yours to direct, and that starts with me understanding what you want.',
    ]
    case 'fleet': return [
      'The people of the city, and you. Cars of eight kinds drive, park and wait for a driver, and flying craft hop between pads on the rooftops.',
      'A car you can drive. Before any car moves, it checks the city’s First Law: if a person is in the way, it stops. Yours keeps people safe too: while you drive, it passes right through them, and nobody is pushed.',
      'When a car is parked. A parked car stays where it is until someone stands at its door and gets in; nobody drives off in one on their own.',
      'Along the kerbs, where cars park. Stand right by a door until a prompt appears at the bottom of the screen, then do what it says.',
      'Because it shows the city keeps its promise: the law sits under every wheel, so nobody gets hurt, and a readout counts every time a law steps in.',
    ]
    case 'work': return [
      'The people of the city, at work. Some of them are agents: computer helpers that do real work, reading and answering, not pretending.',
      'Jobs. They type, check things and talk at their stations, by a bench, a table or a bed, and the HUD counts who is at work.',
      'Whenever you ask the city for something: the job ends up at a station like these, and you can walk in and watch it being done.',
      'In sixteen kinds of workplace with open doors on the street, from a robotics lab, a warehouse and a kitchen to a greenhouse, a control tower and a server vault.',
      'Because every job needs a place to be done. A robot, real or make-believe, can drive a body here too, over the joint bridge: this is where the make-believe and the real meet.',
    ]
    case 'style': return [
      'You, and everyone else. Everyone on the street is dressed from the same wardrobe as you, and each person gets their own look, across all ten skin tones, with freckles on some and vitiligo on a few. Your own agents get a tab each, with a voice and a look.',
      'Your look: your clothes and their colours, your hair, skin, face and build. It all comes from the city’s own business-casual wardrobe: suits, smart casual, pantsuits and skirt suits, with a jacket, shirt sleeves or a coat.',
      'Any time. Look, at the end of my chip, opens the wardrobe during this walk and after it. Your look has a short code, so you can take it to another device or give it to a friend.',
      'On the wardrobe card, which draws you just as you look on the street.',
      `Because the city is yours, so you should look like you. Only the city’s own wardrobe can be worn: no typed word${shops ? ', no shared code and no shop' : ' and no shared code'} can dress anyone in anything else.`,
    ]
    case 'console': return [
      'You and the city. You type the words, and the city answers: the clock, the people, the cars, and the kernel underneath it all.',
      'A command line: a place to tell the computer exactly what you mean, in words. help lists every command, and the console has its own language too, Crimson Noir Script: type noir and a line to try it.',
      'Now, to finish this walk: the moment the console opens, the whole city is yours. After that, open it whenever you like.',
      'At the top of the screen. It drops down over the city when you open it, and goes away again when you close it.',
      'Because this city is a coding tool you live in, and telling a computer exactly what you mean is what you will do most here. Nothing you type can switch the laws off: underneath, a kernel called Ring-0 holds four laws in rank order, and every car, agent and command goes through them.',
    ]
  }
}

/** Sloane's line when the city opens. */
function oldPassedLine(name?: string): string {
  const n = name?.trim() ? `, ${name.trim()}` : ''
  return `The city is yours${n}. Everything you just did, you can do again any time; and I am on the chip whenever you want me.`
}


/** The device's words the walk is given (useFirstWalk.ts wordsOf): a keyboard, the pads' layouts, a touch screen. */
const KEYBOARD = { move: 'W A S D', look: 'Mouse', interact: 'E', console: '~' }
const PADS = [
  { move: 'L', look: 'R', interact: 'A', console: 'Menu' },
  { move: 'L', look: 'R', interact: 'B', console: '+' },
  { move: 'L', look: 'R', interact: 'South', console: 'Start' },
  { move: 'L', look: 'R', interact: 'Cross', console: 'Options' },
]
const TOUCH = { move: 'Stick', look: 'Drag', interact: 'Enter car', console: 'Menu' }
const NAMES = [undefined, '', '   ', 'Dana', ' Mara ', 'Ana-Lúcia']
const PLACES: readonly (WalkPlace | null)[] = [
  null,
  { name: 'Executive Boardroom', metres: 0.2, bearing: 'north' },
  { name: 'Sanctuary: Ring-0 Executive Console Deck', metres: 1.4, bearing: 'south' },
  { name: 'Medical Triage Clinic', metres: 12.5, bearing: 'east' },
  { name: 'Tier-4 Server Vault and Cooling Plant', metres: 120.4, bearing: 'west' },
  { name: 'Executive Boardroom', metres: 999.4, bearing: 'north' },
]

/** Every device, name and map the walk can be given. */
function* everyWalk(): Generator<FirstWalkOptions> {
  const devices: [FirstWalkOptions['family'], FirstWalkOptions['words']][] = [['keyboard', KEYBOARD], ...PADS.map((w): [FirstWalkOptions['family'], FirstWalkOptions['words']] => ['pad', w]), ['touch', TOUCH]]
  for (const [family, words] of devices) for (const name of NAMES) for (const stores of [false, true]) for (const homes of [false, true]) {
    yield { family, words, ...(name !== undefined && { name }), city: { fleet: true, rooms: true, stores, homes } }
  }
}

test('every line of the walk reads in English word for word as before: each stage, device, name, map and workplace', () => {
  english()
  let lines = 0
  for (const o of everyWalk()) {
    for (const s of OLD_STAGES) {
      const ask = askFor(s, o), was = oldAskFor(s, o)
      assert.equal(ask.text, was.text, `${o.family} ${s} ask`)
      assert.deepEqual(ask.keep, was.keep, `${o.family} ${s} ask keeps`)
      for (const p of s === 'work' ? PLACES : [null]) {
        const at = { ...o, place: () => p }
        const hint = hintFor(s, at), had = oldHintFor(s, at)
        assert.equal(hint.text, had.text, `${o.family} ${s} hint`)
        assert.deepEqual(hint.keep, had.keep, `${o.family} ${s} hint keeps`)
        lines++
      }
      assert.equal(eli5Of(s, o.city), oldEli5Of(s, o.city), `${s} eli5`)
      assert.deepEqual(fiveWsOf(s, o.city), oldFiveWsOf(s, o.city), `${s} five W's`)
      assert.equal(assistLine(s, o), oldAssistLine(s, o), `${o.family} ${s} offer`)
      const steps = stepsOf(o.city)
      assert.deepEqual({ ...cardFor(s, o) }, { stage: s, index: steps.indexOf(s) + 1, count: steps.length, chapter: chapterOf(s), chapterTitle: chapterTitleOf(chapterOf(s)), title: oldTitleOf(s), ask: was.text, eli5: oldEli5Of(s, o.city), ws: oldFiveWsOf(s, o.city), show: oldShowOf(s) })
      lines += 4
    }
    assert.equal(passedLine(o.name), oldPassedLine(o.name))
    // The shop's and the home's pieces (browseHow, doorstepHow) read as before, now in their own steps' lines.
    assert.ok(askFor('shop', o).text.includes(` and ${oldBrowseHow(o)}: its card shows what it sells`), `${o.family} shop`)
    assert.ok(hintFor('shop', o).text.includes(`Step inside and ${oldBrowseHow(o)}; `), `${o.family} shop hint`)
    assert.ok(askFor('home', o).text.includes(` and ${oldDoorstepHow(o)}: its card shows the deed`), `${o.family} home`)
    assert.ok(hintFor('home', o).text.includes(`Step inside one and ${oldDoorstepHow(o)}; `), `${o.family} home hint`)
  }
  assert.ok(lines > 2000, `${lines} lines compared`)
  for (const w of FIVE_WS) assert.equal(askW(w), `${w}?`)
  for (const s of OLD_STAGES) assert.equal(titleOf(s), oldTitleOf(s))
  for (const s of OLD_STAGES) assert.equal(showOf(s), oldShowOf(s))
})

test('the two English fixes: one metre, and a workplace whose name starts with "The"; a long way is written with its comma', () => {
  english()
  const at = (p: WalkPlace) => hintFor('work', { family: 'keyboard', words: KEYBOARD, city: { fleet: true, rooms: true }, place: () => p }).text
  assert.match(at({ name: 'Executive Boardroom', metres: 1.2, bearing: 'east' }), /^The nearest is the Executive Boardroom, about 1 metre to the east;/)
  assert.match(at({ name: 'Executive Boardroom', metres: 2, bearing: 'east' }), /about 2 metres to the east;/)
  assert.match(at({ name: 'Sanctuary: Ring-0 Executive Console Deck', metres: 40, bearing: 'west' }), /^The nearest is the Sanctuary: Ring-0 Executive Console Deck, about 40 metres to the west;/)
  assert.match(at({ name: 'Executive Boardroom', metres: 1234, bearing: 'north' }), /about 1,234 metres to the north;/)
})

test('the walk says its lines in English, and the card shows each one said again in the page\'s language', () => {
  setLang(stateFor('fr', 'url'))
  try {
    let near: WalkPlace | null = { name: 'Medical Triage Clinic', metres: 12, bearing: 'east' }
    const w = new FirstWalk({ family: 'touch', words: TOUCH, name: 'Dana', city: { fleet: true, rooms: true, stores: true, homes: true }, place: () => near, hintMs: 1000, stuckMs: 15_000, cooldownMs: 0 })
    w.start(0)
    const ask = w.tick(0)!
    assert.equal(ask.text, oldAskFor('move', w.options).text, 'spoken in English')
    assert.equal(ask.shown, null, 'the page fills shown in')
    assert.equal(lineOf(ask, w.options), askFor('move', w.options).text, 'said again in French')
    assert.notEqual(lineOf(ask, w.options), ask.text)
    assert.equal(w.card.title, tr('walk.titleMove'))
    assert.notEqual(w.card.title, 'Look and walk', 'the card is in the page\'s language')
    // The indoor step's hint names the workplace nearest when it was said, in every language, whatever is nearest later.
    const v = new FirstWalk({ ...w.options, done: ['move', 'run', 'ping', 'voice', 'clock', 'fleet', 'drive', 'garage'] })
    v.start(0)
    v.read({ x: 0, z: 0, yaw: 0, travelled: 0, driving: true, inside: false, consoleOpen: false }, 1)
    v.read({ x: 0, z: 0, yaw: 1, travelled: 10, driving: false, inside: false, consoleOpen: false }, 2)
    assert.equal(v.stage, 'work')
    assert.equal(v.tick(2)?.kind, 'ask')
    const hint = v.tick(10_000)!
    assert.equal(hint.kind, 'hint')
    assert.deepEqual(hint.place, near)
    near = { name: 'Executive Boardroom', metres: 400, bearing: 'west' }
    assert.match(hint.text, /^The nearest is the Medical Triage Clinic, about 12 metres to the east;/)
    assert.match(lineOf(hint, w.options), /Medical Triage Clinic/)
    assert.doesNotMatch(lineOf(hint, w.options), /Executive Boardroom/)
    assert.equal(lineOf(hint, w.options, (k, a) => tr(k, a)), lineOf(hint, w.options))
    // The offer and the asides too: spoken in English, said again in French from what made them.
    const stuck = v.tick(20_000)!
    assert.equal(stuck.kind, 'stuck')
    assert.equal(stuck.text, 'No rush, Dana. If this one is fiddly, tap “Take me inside” on this card and I’ll do it for you, so you can watch how it goes.')
    assert.equal(lineOf(stuck, w.options), stuckFor('work', w.options).text)
    assert.match(lineOf(stuck, w.options), new RegExp(tr('walk.showWork')))
    v.note('console', 20_001)
    const aside = v.tick(20_001)!
    assert.deepEqual([aside.kind, aside.why, aside.stage], ['aside', 'console', 'work'])
    assert.equal(aside.text, 'That’s the console, the last stop of this walk. Close puts it away for now; let’s finish “Inside a workplace” first.')
    assert.notEqual(lineOf(aside, w.options), aside.text)
    assert.match(lineOf(aside, w.options), new RegExp(tr('walk.titleWork')))
    // The console's banner is English in every language, Sloane's line in it too.
    assert.equal(passedBanner('Dana')[0], `Sloane: ${oldPassedLine('Dana')}`)
  } finally { english() }
})

test('a sample of French, German, Spanish and Brazilian Portuguese reads as written, pieces and all', () => {
  const touch: FirstWalkOptions = { family: 'touch', words: TOUCH, name: 'Dana', city: { fleet: true, rooms: true } }
  const keys: FirstWalkOptions = { family: 'keyboard', words: KEYBOARD, city: { fleet: true, rooms: true }, place: () => ({ name: 'Medical Triage Clinic', metres: 1.2, bearing: 'east' }) }
  const nb = String.fromCodePoint(0xa0)
  try {
    setLang(stateFor('fr', 'url'))
    assert.equal(askFor('move', touch).text, `Bienvenue, Dana. Commençons par vos yeux et vos pieds${nb}: faites glisser un doigt sur l’écran, et toute la vue tourne avec vous${nb}; puis faites quelques pas avec le stick dans le coin.`)
    assert.equal(askFor('fleet', touch).text, `Vous voyez les voitures${nb}? Trouvez-en une garée, placez-vous tout près de sa portière jusqu’à ce qu’un message apparaisse, et touchez «${nb}Enter car${nb}» pour monter. Roulez un peu${nb}; la voiture ne vous laissera blesser personne.`)
    assert.equal(askW('Why'), `Pourquoi${nb}?`)
    assert.equal(titleOf('style'), 'Votre apparence')
    setLang(stateFor('de', 'url'))
    assert.equal(hintFor('work', keys).text, 'Am nächsten: Medical Triage Clinic, etwa 1 Meter Richtung Osten; die Tür geht zur Straße. Geh durch die Tür und bleib drinnen stehen; der Knopf auf dieser Karte bringt dich hin.')
    assert.equal(passedLine(''), 'Die Stadt gehört dir. Alles, was du gerade getan hast, kannst du jederzeit wieder tun; und ich bin auf dem Namensschild, wann immer du mich brauchst.')
    setLang(stateFor('es', 'url'))
    assert.equal(hintFor('work', { ...keys, place: () => ({ name: 'Medical Triage Clinic', metres: 12, bearing: 'north' }) }).text, 'El más cercano: Medical Triage Clinic, a unos 12 metros hacia el norte; su puerta da a la calle. Cruza la puerta y detente dentro; el botón de esta tarjeta te lleva allí.')
    setLang(stateFor('pt-BR', 'url'))
    assert.equal(assistLine('fleet', touch), 'Quer uma ajuda? Siga o marcador até um carro estacionado, ou toque no botão abaixo e eu levo você até lá.')
  } finally { english() }
})

test('the page\'s side: the hook shows the line in the page\'s language and asks no rewording there; the card speaks the English line', () => {
  const hook = read('../07_Execute_Actions/onboarding/useFirstWalk.ts')
  const card = read('../07_Execute_Actions/onboarding/FirstWalk.tsx')
  assert.match(hook, /export function useFirstWalk\([^)]*\): FirstWalkState \{\n(?:\s*\/\/[^\n]*\n)*\s*const lang = useLang\(\)\n\s*const english = lang\.tag === SOURCE\n/)
  assert.match(hook, /setBeat\(inEnglish \? b : \{ \.\.\.b, shown: lineOf\(b, w\.options\) \}\)\n\s*ctl\?\.abort\(\)\n\s*ctl = null\n(?:\s*\/\/[^\n]*\n)*\s*if \(!inEnglish\) return\n\s*const own = new AbortController\(\)/)
  assert.match(hook, /setCard\(w\.passed \? null : w\.card\)\n\s*setBeat\(\(cur\) => \(cur === null \? null : english \? \(cur\.shown === null \? cur : \{ \.\.\.cur, shown: null \}\) : \{ \.\.\.cur, shown: lineOf\(cur, w\.options\) \}\)\)\n\s*\}, \[lang, english\]\)/)
  assert.match(card, /const line = beat && beat\.stage === card\.stage && beat\.kind !== 'aside' \? \(beat\.shown \?\? beat\.text\) : card\.ask/)
  assert.match(card, /const aside = beat && beat\.kind === 'aside' \? \(beat\.shown \?\? beat\.text\) : null/, 'an aside is shown beside the step\'s line, in the page\'s language')
  assert.match(card, /sayRef\.current\?\.\(beat\.text\)/)
  assert.match(card, /JSX\.Element \| null \{\n\s*useLang\(\)\n/)
})

test('no English sentence is left in the walk\'s script but the console\'s banner, and every walk line is used', () => {
  const src = read('./firstWalk.ts').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
  for (const old of ['Welcome in', 'Want a hand', 'Look and walk', 'Walk for me', 'Nothing has moved yet', 'The nearest is', 'This is you, in the city', 'Because the city is yours', 'The city is yours']) assert.ok(!src.includes(old), old)
  const used = new Set([...src.matchAll(/'walk\.(\w+)'/g)].map((m) => m[1]))
  const page = read('../07_Execute_Actions/onboarding/useFirstWalk.ts') + read('../07_Execute_Actions/onboarding/FirstWalk.tsx')
  for (const m of page.matchAll(/'walk\.(\w+)'/g)) used.add(m[1])
  assert.deepEqual(Object.keys(EN.walk).filter((k) => !used.has(k)), [], 'a line no code says')
})
