// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the first-run walk as pure data and timing: the six things a brand-new visitor does
 * before the city is theirs (turn the head and walk; tell Sloane a goal; get into a parked car; step inside a
 * workplace; choose a look in the wardrobe or a shop, or read a home's deed; open the console), what counts as having
 * done each one (a reading of the page, or an event the page reports), and what Sloane says at each: the thing to do in
 * the visitor's own device's words, what it is in words a five-year-old follows, and the five W's (who, what, when,
 * where and why), each answered as plainly, every one of them true of the city as it runs today. The walk is held only until the visitor
 * reaches the console: the moment it opens on the last stage the city is theirs and the pass is kept. A visitor who
 * stalls is never left alone: after a few seconds with nothing done the walk lends a hand (`assisting`: the card shows
 * the keys and offers its one-tap button, the page lights the control to use), and later Sloane says the how again.
 * The console's Crimson Noir Script exit program (terminal/noirscript: verify_ring0, spawn_subagents, unlock_city) ends the
 * walk from any stage, for the visitor who already knows the way. Sloane calls it "your first walk"; the words
 * "tutorial", "lesson" and "step" never appear in a spoken line. Like the quiet watch beside it (tutorial.ts Mentor)
 * this reads the simulation and never writes to it, and every moment comes from the clock values it is given, never
 * from Date.now, so a test can walk the six stages in a microsecond. The React side
 * (07_Execute_Actions/onboarding/useFirstWalk.ts, FirstWalk.tsx) feeds it and shows it.
 * Its words are lines of the walk's catalog (src/lang/en/walk.ts and each language's): the card shows them in the
 * page's language, and Sloane says them in English (`trEnglish`: the voice and a model's rewording are English), so
 * each line Sloane says can be said again in the page's language from what made it (`lineOf`).
 * The look stage teaches what the city has for it: the wardrobe card (Customizer.tsx), on a map with shops
 * (01_Initialize_World/storefronts.ts) the shops' cards (StoreCard.tsx), and on a map with homes
 * (01_Initialize_World/properties.ts) a home's doorstep card (HomeCard.tsx); any one of them put away after it was open
 * finishes it, so its place in the order and the exit stay as they are.
 * What breaks if it is removed? The first run has no stages, no words and no notion of having been passed.
 */
import type { MsgKey } from '../lang/catalog.ts'
import { tr, trEnglish, type Say } from '../lang/store.ts'
import type { InputFamily } from './tutorial.ts'

export type { InputFamily } from './tutorial.ts'

/** The six stages, in order; the last one, the console, is where the walk ends. */
export type Stage = 'move' | 'voice' | 'fleet' | 'work' | 'style' | 'console'
export const STAGES: readonly Stage[] = Object.freeze(['move', 'voice', 'fleet', 'work', 'style', 'console'])

/** How patient the walk is, ms, and what counts. */
export const WALK = Object.freeze({
  /** A stage with nothing done for this long, and the walk lends a hand: the keys on the card, its button offered, the control lit. */
  assistMs: 8_000,
  /** A stage with no progress for this long, and Sloane says the how again, more plainly (once a stage). */
  hintMs: 20_000,
  /** The least time between two of Sloane's unasked lines. */
  cooldownMs: 20_000,
  /** Looking around: this much turn of the head counts, radians (about 20 degrees). */
  lookRadians: 0.35,
  /** Walking: this much ground counts, metres. */
  walkMetres: 3,
} as const)

/** The role the exit program names and the swarm it asks for (docs/crimson-noir-script.md, the exam intrinsics). */
export const SWARM_ROLE = 'sim2real_workplaces'
export const SWARM_SIZE = 24

/** The exit program, one console line each (typed after `noir `; the session keeps `seal` and `swarm` between lines): it ends the walk from any stage. */
export const PROGRAM: readonly string[] = Object.freeze([
  'let seal = verify_ring0();',
  `let swarm = spawn_subagents(${SWARM_SIZE}, "${SWARM_ROLE}");`,
  'unlock_city(seal, swarm);',
])

/** The device's own words for the controls the walk names (07_Execute_Actions/glyphs.ts gives them per family). */
export interface ControlWords {
  /** The walking control: 'W A S D', 'L', 'Stick'. */
  move: string
  /** The looking control: 'Mouse', 'R', 'Drag'. */
  look: string
  /** The enter-vehicle control: 'E', 'A', 'Enter car'. */
  interact: string
  /** The console key: '~' (touch opens it from the Menu). */
  console: string
}

/**
 * The nearest workplace from where the visitor stands, for the hint: its own name (as the city has it, without a
 * leading "The": the line puts its own article before it), how far it is, metres, and which way on the compass
 * ('north', 'south', 'east' or 'west').
 */
export interface WalkPlace { readonly name: string; readonly metres: number; readonly bearing: string }

export interface FirstWalkOptions {
  family: InputFamily
  words: ControlWords
  /** The visitor's name, or '' (Sloane then says nothing in its place). */
  name?: string
  /**
   * Whether this map has cars to get into and rooms to walk into (a surveyed region has no rooms), whether the page has
   * the wardrobe card (absent counts as present), whether the map has shops to walk into and whether it has homes for
   * sale (each absent counts as none: the city's five shops and seven homes, Lakefront Metro's up to five and up to
   * seven, a surveyed region's none): a stage with nothing to do is passed over, and Sloane names the shops and the homes
   * only where there are some.
   */
  city: { fleet: boolean; rooms: boolean; wardrobe?: boolean; stores?: boolean; homes?: boolean }
  /** The nearest workplace, asked when the hint for the indoor stage is said; null or absent when there is none. */
  place?: () => WalkPlace | null
  /** Stages already done (a reload mid-walk; nothing is kept unless the walk was passed, so usually none). */
  done?: readonly Stage[]
  assistMs?: number
  hintMs?: number
  cooldownMs?: number
}

/** A reading of the page, as the hook takes it from the HUD's snapshot a few times a second. */
export interface WalkReading {
  x: number
  z: number
  /** The head's yaw, radians. */
  yaw: number
  /** Metres walked and driven so far. */
  travelled: number
  /** At the wheel of a car. */
  driving: boolean
  /** Standing inside one of the workplaces. */
  inside: boolean
  /** The Ring-0 console is open. */
  consoleOpen: boolean
}

/**
 * An event the page reports outright: a goal told to Sloane, the microphone opened, the captions turned, a car
 * entered, a room entered, the wardrobe card, a shop's card or a home's doorstep card put away after it was opened, the
 * console opened or a line run there, and the exit program's three doors as the console's exam reports them (a seal
 * checked, a swarm called, the city unlocked).
 */
export type WalkEvent = 'goal' | 'mic' | 'captions' | 'vehicle' | 'inside' | 'wardrobe' | 'store' | 'home' | 'console' | 'seal' | 'swarm' | 'unlock'

/** One of Sloane's lines: at a stage's start (the thing to do), as a hint, or when the walk is passed. */
export interface Beat {
  readonly id: number
  readonly stage: Stage
  readonly kind: 'ask' | 'hint' | 'passed'
  /** The line in English: Sloane speaks it, and a model's rewording (English too) may take its place. */
  readonly text: string
  /** The words a model's rewording must keep (a key, a button, a command). */
  readonly keep: readonly string[]
  /** The workplace a hint on the indoor stage named (null for every other line), so the line can be said again in another language. */
  readonly place: WalkPlace | null
  /**
   * The line as the card shows it in the page's language where that is not English (`lineOf`, set by the page:
   * onboarding/useFirstWalk.ts); null in English, where the card shows `text`, which stays the English that is
   * spoken and reworded.
   */
  readonly shown: string | null
}

/** What the card shows for a stage. */
export interface StageCard {
  readonly stage: Stage
  /** 1-based, of `count`. */
  readonly index: number
  readonly count: number
  readonly title: string
  /** The one thing to do, in the device's words. */
  readonly ask: string
  /** What this is, explained as to a five-year-old. */
  readonly eli5: string
  /** The five W's (who, what, when, where, why), each answered in a five-year-old's words. */
  readonly ws: readonly FiveW[]
  /** The accessible path's button: what Sloane does for a visitor who cannot do the action themselves. */
  readonly show: string
}

/** A stage's title, its button, what it is and the answers to its five W's: lines of the walk's catalog (src/lang/en/walk.ts). */
const TITLE = { move: 'walk.titleMove', voice: 'walk.titleVoice', fleet: 'walk.titleFleet', work: 'walk.titleWork', style: 'walk.titleStyle', console: 'walk.titleConsole' } as const satisfies Record<Stage, MsgKey>
const SHOW = { move: 'walk.showMove', voice: 'walk.showVoice', fleet: 'walk.showFleet', work: 'walk.showWork', style: 'walk.showStyle', console: 'walk.showConsole' } as const satisfies Record<Stage, MsgKey>
const ELI5 = { move: 'walk.eli5Move', voice: 'walk.eli5Voice', fleet: 'walk.eli5Fleet', work: 'walk.eli5Work', style: 'walk.eli5Style', console: 'walk.eli5Console' } as const satisfies Record<Stage, MsgKey>
const ANSWERS = {
  move: ['walk.moveWho', 'walk.moveWhat', 'walk.moveWhen', 'walk.moveWhere', 'walk.moveWhy'],
  voice: ['walk.voiceWho', 'walk.voiceWhat', 'walk.voiceWhen', 'walk.voiceWhere', 'walk.voiceWhy'],
  fleet: ['walk.fleetWho', 'walk.fleetWhat', 'walk.fleetWhen', 'walk.fleetWhere', 'walk.fleetWhy'],
  work: ['walk.workWho', 'walk.workWhat', 'walk.workWhen', 'walk.workWhere', 'walk.workWhy'],
  style: ['walk.styleWho', 'walk.styleWhat', 'walk.styleWhen', 'walk.styleWhere', 'walk.styleWhy'],
  console: ['walk.consoleWho', 'walk.consoleWhat', 'walk.consoleWhen', 'walk.consoleWhere', 'walk.consoleWhy'],
} as const satisfies Record<Stage, readonly [MsgKey, MsgKey, MsgKey, MsgKey, MsgKey]>

/** The visitor's name as a line takes it: whether there is one ({named}), and the name itself. */
function named(name: string | undefined): { named: string; name: string } {
  const n = name?.trim() ?? ''
  return { named: n ? 'yes' : 'no', name: n }
}

/**
 * What the visitor does to turn the head and walk, in their own device's words (a piece of a sentence, put into the
 * stage's line), and the word a model's rewording of the English line must keep.
 */
function lookHow(o: FirstWalkOptions, say: Say): { text: string; keep: string } {
  return { text: say('walk.lookHow', { family: o.family, control: o.words.look }), keep: o.family === 'pad' ? o.words.look : 'drag' }
}
function walkHow(o: FirstWalkOptions, say: Say): { text: string; keep: string } {
  return { text: say('walk.walkHow', { family: o.family, control: o.words.move }), keep: o.family === 'touch' ? 'stick' : o.words.move }
}
/** How a shop's card opens from inside the shop: B on a keyboard (E too, with no car near), the face button that enters a car on a pad, the Browse chip on touch. */
function browseHow(o: FirstWalkOptions, say: Say): string {
  return say('walk.browseHow', { family: o.family, control: o.words.interact })
}
/** How a home's doorstep card opens from inside the home: the shop's keys (B, E with no car near; the pad's enter button), and on touch the chip, which reads For sale. */
function doorstepHow(o: FirstWalkOptions, say: Say): string {
  return say('walk.doorstepHow', { family: o.family, control: o.words.interact })
}

/**
 * Where the visitor's eye should go while the walk lends a hand: the control the stage asks for, lit on the page
 * (App.tsx sets it on the root as `data-walk-assist`; index.css draws the ring). The touch stick, Sloane's chip, the
 * touch Enter car button, the Look word on her chip, the touch Menu (whose first item is Console); null where the
 * thing to use is a key or a place, which the card's keys and the walk's marker show instead.
 */
export type AssistTarget = 'stick' | 'chip' | 'enter' | 'look' | 'menu'
export function assistTargetOf(s: Stage, family: InputFamily): AssistTarget | null {
  switch (s) {
    case 'move': return family === 'touch' ? 'stick' : null
    case 'voice': return 'chip'
    case 'fleet': return family === 'touch' ? 'enter' : null
    case 'work': return null
    case 'style': return 'look'
    case 'console': return family === 'touch' ? 'menu' : null
  }
}

/** The controls a stage asks for, in glyph names (07_Execute_Actions/glyphs.ts): the card draws them as keys while it lends a hand. */
export type AssistControl = 'look' | 'move' | 'interact' | 'console'
export function assistControlsOf(s: Stage): readonly AssistControl[] {
  switch (s) {
    case 'move': return LOOK_MOVE
    case 'fleet': return INTERACT
    case 'console': return CONSOLE
    default: return NONE
  }
}
const LOOK_MOVE: readonly AssistControl[] = Object.freeze(['look', 'move'])
const INTERACT: readonly AssistControl[] = Object.freeze(['interact'])
const CONSOLE: readonly AssistControl[] = Object.freeze(['console'])
const NONE: readonly AssistControl[] = Object.freeze([])

/** The card's offer while it lends a hand (shown beside the keys, not spoken: Sloane's spoken hint comes later). */
export function assistLine(s: Stage, o: Pick<FirstWalkOptions, 'family'>, say: Say = tr): string {
  switch (s) {
    case 'fleet': return say('walk.assistFleet', { family: o.family })
    case 'work': return say('walk.assistWork', { family: o.family })
    default: return say('walk.assist', { family: o.family })
  }
}

/** A number in words, for the few the lines say. */
const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty', 'twenty-one', 'twenty-two', 'twenty-three', 'twenty-four']
export const inWords = (n: number): string => WORDS[n] ?? String(n)

/** Whether a stage exists on this map: no cars means nothing to get into, no rooms nothing to walk into, no wardrobe, no shop and no home nothing to choose. */
export function available(s: Stage, city: FirstWalkOptions['city']): boolean {
  switch (s) {
    case 'fleet': return city.fleet
    case 'work': return city.rooms
    case 'style': return city.wardrobe !== false || city.stores === true || city.homes === true
    case 'move': case 'voice': case 'console': return true
  }
}

/** The title of a stage, as the card's header shows it. */
export function titleOf(s: Stage, say: Say = tr): string {
  return say(TITLE[s])
}

/** The accessible path's button, per stage. */
export function showOf(s: Stage, say: Say = tr): string {
  return say(SHOW[s])
}

/**
 * Sloane's line at a stage's start: the one thing to do, in the device's words, and the words a rewording must keep
 * (the English line's: a model rewords English only). Sentences the map adds or the device chooses are lines of their
 * own, joined with a space.
 */
export function askFor(s: Stage, o: FirstWalkOptions, say: Say = tr): { text: string; keep: readonly string[] } {
  switch (s) {
    case 'move': {
      const l = lookHow(o, say), w = walkHow(o, say)
      return { text: say('walk.askMove', { ...named(o.name), look: l.text, walk: w.text }), keep: [l.keep] }
    }
    case 'voice':
      return { text: say('walk.askVoice', { ...named(o.name), family: o.family }), keep: ['chip'] }
    case 'fleet':
      return { text: say('walk.askFleet', { family: o.family, control: o.words.interact }), keep: [o.words.interact] }
    case 'work':
      return { text: say('walk.askWork'), keep: ['door'] }
    case 'style': {
      const lines = [say('walk.askStyle', { ...named(o.name), family: o.family })]
      if (o.city.stores === true) lines.push(say('walk.askStyleShops', { browse: browseHow(o, say) }))
      if (o.city.homes === true) lines.push(say('walk.askStyleHomes', { doorstep: doorstepHow(o, say) }))
      return { text: lines.join(' '), keep: ['Look', 'Done'] }
    }
    case 'console': {
      // A pad has no ~ key: its own menu opens the console too, and the on-screen keys rise with it to type on.
      const how = o.family === 'touch' ? say('walk.askConsoleTouch') : say(o.family === 'pad' ? 'walk.askConsolePad' : 'walk.askConsoleKeys', { control: o.words.console })
      const keep = o.family === 'touch' ? ['Menu', 'Console'] : o.family === 'pad' ? ['console'] : [o.words.console]
      return { text: [say('walk.askConsoleLast', named(o.name)), how, say('walk.askConsoleOpen')].join(' '), keep }
    }
  }
}

/** Sloane's hint for a stage with no progress: the how again, more plainly. */
export function hintFor(s: Stage, o: FirstWalkOptions, say: Say = tr): { text: string; keep: readonly string[] } {
  switch (s) {
    case 'move': {
      const l = lookHow(o, say), w = walkHow(o, say)
      return { text: say('walk.hintMove', { look: l.text, walk: w.text }), keep: [l.keep] }
    }
    case 'voice':
      return { text: say('walk.hintVoice', { family: o.family }), keep: ['chip'] }
    case 'fleet':
      return { text: say('walk.hintFleet', { family: o.family, control: o.words.interact }), keep: [o.words.interact] }
    case 'work': {
      const p = o.place?.() ?? null
      const where = p ? say('walk.hintWorkNear', { room: p.name, metres: Math.max(1, Math.round(p.metres)), bearing: p.bearing }) : say('walk.hintWorkAny')
      return { text: `${where} ${say('walk.hintWork')}`, keep: ['doorway'] }
    }
    case 'style': {
      const lines = [say('walk.hintStyle', { family: o.family })]
      if (o.city.stores === true) lines.push(say('walk.hintStyleShops', { browse: browseHow(o, say) }))
      if (o.city.homes === true) lines.push(say('walk.hintStyleHomes', { doorstep: doorstepHow(o, say) }))
      lines.push(say('walk.hintStyleButton'))
      return { text: lines.join(' '), keep: ['Look', 'Done'] }
    }
    case 'console':
      if (o.family === 'touch') return { text: say('walk.hintConsoleTouch'), keep: ['Menu', 'Console'] }
      if (o.family === 'pad') return { text: say('walk.hintConsolePad', { control: o.words.console }), keep: ['console'] }
      return { text: say('walk.hintConsoleKeys', { control: o.words.console }), keep: [o.words.console] }
  }
}

/**
 * What a stage is, explained as to a five-year-old: two or three short sentences in small words, all true of the city
 * as it runs; the look stage names the shops and the homes only on a map that has them (`city.stores`, `city.homes`).
 */
export function eli5Of(s: Stage, city?: FirstWalkOptions['city'], say: Say = tr): string {
  if (s !== 'style') return say(ELI5[s])
  return [say(ELI5.style), ...(city?.stores === true ? [say('walk.eli5StyleShops')] : []), ...(city?.homes === true ? [say('walk.eli5StyleHomes')] : [])].join(' ')
}

/** The five W's, in the order the card asks them (names, not words: `askW` gives the question as the card shows it). */
export const FIVE_WS = Object.freeze(['Who', 'What', 'When', 'Where', 'Why'] as const)
export type W = (typeof FIVE_WS)[number]
/** One of the five W's of a stage: the question word and its answer. */
export interface FiveW { readonly w: W; readonly answer: string }

/** One of the five W's as a question, in the page's language: "Who?". */
export function askW(w: W, say: Say = tr): string {
  return say('walk.w', { w: w.toLowerCase() })
}

/**
 * The five W's of a stage (who, what, when, where, why), each answered in a five-year-old's words, and nothing in them
 * that the city does not do (the shops only where `city.stores`, the homes only where `city.homes`).
 */
export function fiveWsOf(s: Stage, city?: FirstWalkOptions['city'], say: Say = tr): readonly FiveW[] {
  const shops = city?.stores === true
  const homes = city?.homes === true
  return Object.freeze(answersOf(s, shops, homes, say).map((answer, i) => Object.freeze({ w: FIVE_WS[i]!, answer })))
}

/** The answers to who, what, when, where and why, in that order. */
function answersOf(s: Stage, shops: boolean, homes: boolean, say: Say): readonly string[] {
  const [who, what, when, where, why] = ANSWERS[s]
  if (s !== 'style') return [say(who), say(what), say(when), say(where), say(why)]
  return [
    say(who),
    say(what),
    say(when),
    [say(where), ...(shops ? [say('walk.styleWhereShops')] : []), ...(homes ? [say('walk.styleWhereHomes')] : [])].join(' '),
    [say(why, { shops: shops ? 'yes' : 'no' }), ...(homes ? [say('walk.styleWhyHomes')] : [])].join(' '),
  ]
}

/** The card for a stage, in the page's language (`say`). */
export function cardFor(s: Stage, o: FirstWalkOptions, say: Say = tr): StageCard {
  return Object.freeze({ stage: s, index: STAGES.indexOf(s) + 1, count: STAGES.length, title: titleOf(s, say), ask: askFor(s, o, say).text, eli5: eli5Of(s, o.city, say), ws: fiveWsOf(s, o.city, say), show: showOf(s, say) })
}

/** Sloane's line when the city opens. */
export function passedLine(name?: string, say: Say = tr): string {
  return say('walk.passed', named(name))
}

/**
 * What the console prints when the walk ends: Sloane's line, where to go from here (its Close button on touch, where
 * there is no Esc), and the way to Stage 2, the console lessons. The console speaks English in every language, so
 * Sloane's line here is the English one.
 */
export function passedBanner(name?: string, family: InputFamily = 'keyboard'): readonly string[] {
  const away = family === 'touch' ? 'Close puts the console away' : 'Esc closes the console'
  return Object.freeze([
    `Sloane: ${passedLine(name, trEnglish)}`,
    `The city is open: nothing is held back any more. ${away}; help lists every command.`,
    'When you like, tutorial lists sixteen short lessons: Crimson Noir Script, then files and the shell.',
  ])
}

/**
 * One of Sloane's lines said again in another language (`say`), from what made it: the stage's ask, its hint (naming
 * the workplace the hint named when it was said, not the one nearest now) or the line when the walk is passed. The
 * walk says its lines in English (they are spoken, and a model rewords English only); the card shows them this way in
 * the page's language.
 */
export function lineOf(b: Pick<Beat, 'stage' | 'kind' | 'place'>, o: FirstWalkOptions, say: Say = tr): string {
  if (b.kind === 'passed') return passedLine(o.name, say)
  if (b.kind === 'hint') return hintFor(b.stage, { ...o, place: () => b.place }, say).text
  return askFor(b.stage, o, say).text
}

/**
 * The walk: told when the visitor is in (`start`), fed readings (`read`) and events (`note`), and asked a few times a
 * second (`tick`) whether there is something to say and whether to lend a hand. A stage is done when its readings or
 * events say so; the walk is passed when the console opens on its last stage, or when the console's exam reports
 * `unlock` (the exit program, from any stage). Everything is timed from the clock values it is given.
 */
export class FirstWalk {
  readonly options: Readonly<FirstWalkOptions>
  readonly #done = new Set<Stage>()
  #started = Number.NaN
  /** The last progress of any kind (the hint's clock). */
  #progress = Number.NaN
  /** When the stage on the card began, or last moved forward (the hand's clock). */
  #since = Number.NaN
  #lastSaid = Number.NaN
  #last: WalkReading | null = null
  #yaw0 = Number.NaN
  #travelled0 = Number.NaN
  #looked = false
  #walked = false
  #seal = false
  #swarm = false
  #passed = false
  #assisting = false
  #said = 0
  #hinted = new Set<Stage>()
  #pending: Beat | null = null

  constructor(options: FirstWalkOptions) {
    this.options = Object.freeze({ ...options, words: Object.freeze({ ...options.words }), city: Object.freeze({ ...options.city }) })
    for (const s of options.done ?? []) this.#done.add(s)
    for (const s of STAGES) if (!available(s, options.city)) this.#done.add(s)
    if (this.#done.has('console')) this.#done.delete('console') // the console is never passed over: it is where the walk ends
  }

  /** The visitor is in: the first stage starts now, and Sloane says it. */
  start(now: number): void {
    if (this.started) return
    this.#started = now
    this.#progress = now
    this.#since = now
    this.#pending = this.#beat('ask', this.stage, askFor(this.stage, this.options, trEnglish))
  }

  get started(): boolean {
    return Number.isFinite(this.#started)
  }

  /** The city is the visitor's: the walk is over. */
  get passed(): boolean {
    return this.#passed
  }

  /** The stage the visitor is on (the console, once every other is done). */
  get stage(): Stage {
    return STAGES.find((s) => !this.#done.has(s)) ?? 'console'
  }

  get done(): ReadonlySet<Stage> {
    return this.#done
  }

  /** What the card shows now, in the page's language. */
  get card(): StageCard {
    return cardFor(this.stage, this.options)
  }

  /** The exit program's doors so far: the seal checked, the swarm called. */
  get exam(): { seal: boolean; swarm: boolean } {
    return { seal: this.#seal, swarm: this.#swarm }
  }

  /** Whether the walk is lending a hand on this stage (assistMs with nothing done on it, as of the last tick). */
  get assisting(): boolean {
    return this.#assisting
  }

  /** How many lines Sloane has said. */
  get said(): number {
    return this.#said
  }

  /** The visitor did something the readings cannot show. */
  note(e: WalkEvent, now: number): void {
    if (!this.started || this.#passed) return
    this.#progress = now
    switch (e) {
      case 'goal': case 'mic': case 'captions': this.#finish('voice', now); break
      case 'vehicle': this.#finish('fleet', now); break
      case 'inside': this.#finish('work', now); break
      case 'wardrobe': case 'store': case 'home': this.#finish('style', now); break
      case 'console': if (this.stage === 'console') this.#pass(); break
      case 'seal': this.#seal = true; break
      case 'swarm': this.#swarm = true; break
      case 'unlock': this.#pass(); break
    }
  }

  /** A reading of the page: a change from the last one is progress, and some readings finish a stage. */
  read(r: WalkReading, now: number): void {
    if (!this.started || this.#passed) return
    const last = this.#last
    this.#last = { ...r }
    if (!last) {
      this.#yaw0 = r.yaw
      this.#travelled0 = r.travelled
      if (r.consoleOpen && this.stage === 'console') this.#pass()
      return
    }
    let active = false
    if (Number.isFinite(r.yaw) && Number.isFinite(this.#yaw0) && Math.abs(turn(r.yaw - this.#yaw0)) >= WALK.lookRadians) {
      if (!this.#looked) { active = true; if (this.stage === 'move') this.#since = now }
      this.#looked = true
    }
    if (Number.isFinite(r.travelled) && Number.isFinite(this.#travelled0) && r.travelled - this.#travelled0 >= WALK.walkMetres) {
      this.#walked = true
      this.#travelled0 = r.travelled
      active = true
      if (this.stage === 'move') this.#since = now
    }
    if (this.#looked && this.#walked) this.#finish('move', now)
    if (r.driving && !last.driving) { active = true; this.#finish('fleet', now) }
    if (r.inside && !last.inside) { active = true; this.#finish('work', now) }
    if (r.consoleOpen && !last.consoleOpen) active = true
    if (active) this.#progress = now
    // The console open on the last stage, however it got there (opened just now, or open already when the stage came).
    if (r.consoleOpen && this.stage === 'console') this.#pass()
  }

  /**
   * Whether this is a moment for Sloane to speak: a stage just started or the walk was just passed (said at once),
   * or the stage has had no progress for hintMs and the last line was cooldownMs ago (one hint per stage). Returns
   * the line (marked as said) or null. It also decides whether the walk lends a hand (`assisting`): assistMs since
   * the stage began or last moved forward.
   */
  tick(now: number): Beat | null {
    if (!this.started) return null
    const o = this.options
    this.#assisting = !this.#passed && now - this.#since >= (o.assistMs ?? WALK.assistMs)
    const p = this.#pending
    if (p) {
      this.#pending = null
      this.#lastSaid = now
      return p
    }
    if (this.#passed) return null
    const s = this.stage
    if (this.#hinted.has(s)) return null
    if (now - this.#progress < (o.hintMs ?? WALK.hintMs)) return null
    if (Number.isFinite(this.#lastSaid) && now - this.#lastSaid < (o.cooldownMs ?? WALK.cooldownMs)) return null
    this.#hinted.add(s)
    this.#lastSaid = now
    // The workplace is asked once, and kept with the line: said again in another language, it names the same one.
    const place = s === 'work' ? (o.place?.() ?? null) : null
    return this.#beat('hint', s, hintFor(s, { ...o, place: () => place }, trEnglish), place)
  }

  #beat(kind: Beat['kind'], stage: Stage, line: { text: string; keep: readonly string[] }, place: WalkPlace | null = null): Beat {
    this.#said++
    return Object.freeze({ id: this.#said, stage, kind, text: line.text, keep: Object.freeze([...line.keep]), place, shown: null })
  }

  /** A stage is done: the next one starts, and Sloane says it (the console is finished only by `#pass`). */
  #finish(s: Stage, now: number): void {
    if (s === 'console' || this.#done.has(s)) return
    const before = this.stage
    this.#done.add(s)
    this.#progress = now
    // A later stage done early (a car entered while still learning to walk) is kept, and said nothing of until its turn
    // would have come: Sloane speaks only when the stage on the card changes.
    const next = this.stage
    if (next === before) return
    this.#since = now
    this.#assisting = false
    // Arriving at the last stage with the console already open is reaching it: the walk is passed at once.
    if (next === 'console' && this.#last?.consoleOpen === true) { this.#pass(); return }
    this.#pending = this.#beat('ask', next, askFor(next, this.options, trEnglish))
  }

  /** The city is the visitor's: every stage counts as done, the hand is withdrawn, and Sloane says so. */
  #pass(): void {
    if (this.#passed) return
    this.#passed = true
    this.#assisting = false
    for (const s of STAGES) this.#done.add(s)
    this.#pending = this.#beat('passed', 'console', { text: passedLine(this.options.name, trEnglish), keep: [] })
  }
}

/** A turn wrapped to (−π, π]. */
function turn(rad: number): number {
  const t = ((rad + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI
  return t <= -Math.PI ? t + 2 * Math.PI : t
}
