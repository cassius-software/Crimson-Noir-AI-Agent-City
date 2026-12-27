// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the first-run walk as pure data and timing: the things a brand-new visitor does,
 * one at a time, before the city is theirs, in seven chapters: on foot (look and walk, run, ping a spot), Sloane (tell
 * her a goal, turn the clock), cars (get into a parked car, drive, the Garage, get out), places (a workplace, a shop, a
 * home), you (the wardrobe), views (rain mode, the HUD hidden and back, ghost view) and the console, where the walk
 * ends. It holds what counts as having done each one (a reading of the page, or an event the page reports, so nothing
 * is ticked by a button press alone), and what Sloane says at each: the thing to do in the visitor's own device's
 * words, what it is in words a five-year-old follows, and the five W's (who, what, when, where and why), each answered
 * as plainly, every one of them true of the city as it runs today. Every step is required until the console: nothing
 * here skips one, and the console's exit program opens the city only on the last step (before it, the exam says which
 * step the visitor is on). A step the map or the device cannot show (no cars, no shops, no ghost view in a headset) is
 * passed over, never asked for. A visitor is never left alone: after a few seconds with nothing done the walk lends a
 * hand (`assisting`: the card shows the keys and its one-tap button, the page lights the control to use), later Sloane
 * says the how again (`hint`), later still she offers to do it for them (`stuck`, and `offering` makes the card's
 * button stand out), and the button always works: it does the step for them, and the walk sees it done. A step done
 * ahead of its turn is kept and Sloane says so (`aside`); the console opened before the last step is answered too,
 * so nobody wonders why the city did not open. What the visitor did is kept step by step (`did`, saved by the page),
 * so a reload carries on where it was. Sloane calls it "your first walk"; the words "tutorial", "lesson" and "step"
 * never appear in a spoken line. Like the quiet watch beside it (tutorial.ts Mentor) this reads the simulation and
 * never writes to it, and every moment comes from the clock values it is given, never from Date.now, so a test can
 * walk every step in a microsecond. The React side (07_Execute_Actions/onboarding/useFirstWalk.ts, FirstWalk.tsx)
 * feeds it and shows it.
 * Its words are lines of the walk's catalog (src/lang/en/walk.ts and each language's): the card shows them in the
 * page's language, and Sloane says them in English (`trEnglish`: the voice and a model's rewording are English), so
 * each line Sloane says can be said again in the page's language from what made it (`lineOf`).
 * What breaks if it is removed? The first run has no steps, no words and no notion of having been passed.
 */
import type { MsgKey } from '../lang/catalog.ts'
import { tr, trEnglish, type Say } from '../lang/store.ts'
import type { InputFamily } from './tutorial.ts'

export type { InputFamily } from './tutorial.ts'

/** The steps, in order; the last one, the console, is where the walk ends. */
export type Stage =
  | 'move' | 'run' | 'ping'
  | 'voice' | 'clock'
  | 'fleet' | 'drive' | 'garage' | 'out'
  | 'work' | 'shop' | 'home'
  | 'style'
  | 'rain' | 'hud' | 'ghost'
  | 'console'

/** The chapters the steps fall into, in order, as the card's path shows them. */
export type Chapter = 'foot' | 'sloane' | 'cars' | 'places' | 'you' | 'views' | 'console'
const chapter = (c: Chapter, steps: readonly Stage[]): readonly [Chapter, readonly Stage[]] => Object.freeze([c, Object.freeze([...steps])] as const)
export const CHAPTERS: readonly (readonly [Chapter, readonly Stage[]])[] = Object.freeze([
  chapter('foot', ['move', 'run', 'ping']),
  chapter('sloane', ['voice', 'clock']),
  chapter('cars', ['fleet', 'drive', 'garage', 'out']),
  chapter('places', ['work', 'shop', 'home']),
  chapter('you', ['style']),
  chapter('views', ['rain', 'hud', 'ghost']),
  chapter('console', ['console']),
])
export const STAGES: readonly Stage[] = Object.freeze(CHAPTERS.flatMap(([, s]) => s))

/** The chapter a step belongs to. */
export function chapterOf(s: Stage): Chapter {
  return CHAPTERS.find(([, steps]) => steps.includes(s))![0]
}

/** How patient the walk is, ms, and what counts. */
export const WALK = Object.freeze({
  /** A step with nothing done for this long, and the walk lends a hand: the keys on the card, its button offered, the control lit. */
  assistMs: 8_000,
  /** A step with nothing done for this long, and Sloane says the how again, more plainly (once a step). */
  hintMs: 20_000,
  /** A step with nothing done for this long, and Sloane offers to do it (once a step), and the card's button stands out. */
  stuckMs: 45_000,
  /** The least time between two of Sloane's unasked lines. */
  cooldownMs: 20_000,
  /** The least time between two asides (a step done early, the console opened early). */
  asideMs: 8_000,
  /** Looking around: this much turn of the head counts, radians (about 20 degrees). */
  lookRadians: 0.35,
  /** Walking: this much ground counts, metres. */
  walkMetres: 3,
  /** Driving: this much road counts, metres. */
  driveMetres: 25,
} as const)

/** The role the exit program names and the swarm it asks for (docs/crimson-noir-script.md, the exam intrinsics). */
export const SWARM_ROLE = 'sim2real_workplaces'
export const SWARM_SIZE = 24

/**
 * The exit program, one console line each (typed after `noir `; the session keeps `seal` and `swarm` between lines).
 * It opens the city on the walk's last step only: before it, `unlock_city` names the step the visitor is on.
 */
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
  /** The console key: '~'; on a pad its menu button, which opens the pad's menu (Console, Garage, the views). */
  console: string
  /** The run control: 'Shift', 'LS', 'Run' (absent: the keyboard's Shift). */
  run?: string
  /** The ping control: 'Q', 'RB', 'Ping' (absent: the keyboard's Q). */
  ping?: string
  /** The throttle: 'W', 'RT', 'Stick ▲' (absent: the keyboard's W). */
  throttle?: string
  /** The brake: 'S', 'LT', 'Brake' (absent: the keyboard's S). */
  brake?: string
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
   * What this map and this device have: cars to get into and rooms to walk into (a surveyed region has no rooms);
   * the wardrobe card, the Garage (at the wheel; never in a headset), rain mode and ghost view (it needs the
   * picture's finishing pass: not in a headset, a split screen or with that pass off), each absent counting as
   * present; shops to walk into and homes for sale, each absent counting as none (the city's five shops and seven
   * homes, Lakefront Metro's up to five and up to seven, a surveyed region's none). A step with nothing to do is
   * passed over.
   */
  city: { fleet: boolean; rooms: boolean; wardrobe?: boolean; stores?: boolean; homes?: boolean; garage?: boolean; rain?: boolean; ghost?: boolean }
  /** The nearest workplace, asked when the hint for the indoor step is said; null or absent when there is none. */
  place?: () => WalkPlace | null
  /** Steps the visitor already did (a reload mid-walk: the page keeps them, firstWalkStore.ts); the console is never one. */
  done?: readonly string[]
  /** Steps the visitor chose to pass (a reload mid-walk): only those in `LEAVABLE` are taken. */
  left?: readonly string[]
  assistMs?: number
  hintMs?: number
  stuckMs?: number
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
  /** Running on foot (the run control held while walking); absent when the page cannot tell. */
  running?: boolean
  /** The newest ping's number (pings are numbered from 1 as they are placed; 0 with none standing). */
  ping?: number
  /** How many times the clock has been turned by its controls (keys, the d-pad, the Menu) since the page loaded. */
  turns?: number
  /** Metres driven so far. */
  driven?: number
  /** Rain mode is on. */
  rain?: boolean
  /** The HUD shows (false while it is hidden). */
  hud?: boolean
  /** Ghost view is on. */
  ghost?: boolean
}

/**
 * An event the page reports outright: a goal told to Sloane, the microphone opened, the captions turned, a car
 * entered, a room entered, the Garage's card, the wardrobe card, a shop's card or a home's doorstep card put away
 * after it was opened, the console opened, and the exit program's three doors as the console's exam reports them (a
 * seal checked, a swarm called, the city unlocked).
 */
export type WalkEvent = 'goal' | 'mic' | 'captions' | 'vehicle' | 'inside' | 'garage' | 'wardrobe' | 'store' | 'home' | 'console' | 'seal' | 'swarm' | 'unlock'

/** A step left out just before the one now on the card: the device could not show it, or the visitor asked to pass it. */
export interface LeftOut { readonly stage: Stage; readonly asked: boolean }

/** Why Sloane spoke up between steps: a later step done ahead of its turn, or the console opened before the last step. */
export type AsideWhy = 'early' | 'console'

/**
 * One of Sloane's lines: at a step's start (the thing to do), as a hint, as the offer to do it (`stuck`), aside (a step
 * done early, the console opened early), or when the walk is passed.
 */
export interface Beat {
  readonly id: number
  /** The step the line is about: for an early aside the step done early, for the console's aside the step the visitor is on. */
  readonly stage: Stage
  readonly kind: 'ask' | 'hint' | 'stuck' | 'aside' | 'passed'
  /** The line in English: Sloane speaks it, and a model's rewording (English too) may take its place. */
  readonly text: string
  /** The words a model's rewording must keep (a key, a button, a command). */
  readonly keep: readonly string[]
  /** The workplace a hint on the indoor step named (null for every other line), so the line can be said again in another language. */
  readonly place: WalkPlace | null
  /** Why an aside was said (null for every other line). */
  readonly why: AsideWhy | null
  /**
   * The step left out just before this step began, because this device turned out unable to show it or because the
   * visitor asked to pass it (a step's first line only; null otherwise): the line says so before what to do next, so
   * nobody wonders where that step went.
   */
  readonly over: LeftOut | null
  /**
   * The line as the card shows it in the page's language where that is not English (`lineOf`, set by the page:
   * onboarding/useFirstWalk.ts); null in English, where the card shows `text`, which stays the English that is
   * spoken and reworded.
   */
  readonly shown: string | null
}

/** What the card shows for a step. */
/**
 * The steps that fill the screen with moving lights (rain mode, ghost view). Their effect on someone who gets seizures
 * or migraines from moving light has not been measured, so they are the walk's one exception to "every step is
 * required": the card says what they do before they start and offers to pass them (`FirstWalk.leave`), and a device
 * that asks for less motion leaves them out (the page sets `city.rain` and `city.ghost` false there).
 */
export const LEAVABLE: readonly Stage[] = Object.freeze(['rain', 'ghost'] as const)
/** Whether a step fills the screen with moving lights, so the card warns and offers to pass it. */
export const leavable = (s: Stage): boolean => LEAVABLE.includes(s)

export interface StageCard {
  readonly stage: Stage
  /** 1-based, of `count`: the steps this map and device have. */
  readonly index: number
  readonly count: number
  /** The step's chapter, and its title as the card's path shows it. */
  readonly chapter: Chapter
  readonly chapterTitle: string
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

type ByStage = Record<Stage, MsgKey>
/** A step's title, its button, what it is and the answers to its five W's: lines of the walk's catalog (src/lang/en/walk.ts). */
const TITLE = {
  move: 'walk.titleMove', run: 'walk.titleRun', ping: 'walk.titlePing', voice: 'walk.titleVoice', clock: 'walk.titleClock',
  fleet: 'walk.titleFleet', drive: 'walk.titleDrive', garage: 'walk.titleGarage', out: 'walk.titleOut',
  work: 'walk.titleWork', shop: 'walk.titleShop', home: 'walk.titleHome', style: 'walk.titleStyle',
  rain: 'walk.titleRain', hud: 'walk.titleHud', ghost: 'walk.titleGhost', console: 'walk.titleConsole',
} as const satisfies ByStage
const SHOW = {
  move: 'walk.showMove', run: 'walk.showRun', ping: 'walk.showPing', voice: 'walk.showVoice', clock: 'walk.showClock',
  fleet: 'walk.showFleet', drive: 'walk.showDrive', garage: 'walk.showGarage', out: 'walk.showOut',
  work: 'walk.showWork', shop: 'walk.showShop', home: 'walk.showHome', style: 'walk.showStyle',
  rain: 'walk.showRain', hud: 'walk.showHud', ghost: 'walk.showGhost', console: 'walk.showConsole',
} as const satisfies ByStage
const ELI5 = {
  move: 'walk.eli5Move', run: 'walk.eli5Run', ping: 'walk.eli5Ping', voice: 'walk.eli5Voice', clock: 'walk.eli5Clock',
  fleet: 'walk.eli5Fleet', drive: 'walk.eli5Drive', garage: 'walk.eli5Garage', out: 'walk.eli5Out',
  work: 'walk.eli5Work', shop: 'walk.eli5Shop', home: 'walk.eli5Home', style: 'walk.eli5Style',
  rain: 'walk.eli5Rain', hud: 'walk.eli5Hud', ghost: 'walk.eli5Ghost', console: 'walk.eli5Console',
} as const satisfies ByStage
const ANSWERS = {
  move: ['walk.moveWho', 'walk.moveWhat', 'walk.moveWhen', 'walk.moveWhere', 'walk.moveWhy'],
  run: ['walk.runWho', 'walk.runWhat', 'walk.runWhen', 'walk.runWhere', 'walk.runWhy'],
  ping: ['walk.pingWho', 'walk.pingWhat', 'walk.pingWhen', 'walk.pingWhere', 'walk.pingWhy'],
  voice: ['walk.voiceWho', 'walk.voiceWhat', 'walk.voiceWhen', 'walk.voiceWhere', 'walk.voiceWhy'],
  clock: ['walk.clockWho', 'walk.clockWhat', 'walk.clockWhen', 'walk.clockWhere', 'walk.clockWhy'],
  fleet: ['walk.fleetWho', 'walk.fleetWhat', 'walk.fleetWhen', 'walk.fleetWhere', 'walk.fleetWhy'],
  drive: ['walk.driveWho', 'walk.driveWhat', 'walk.driveWhen', 'walk.driveWhere', 'walk.driveWhy'],
  garage: ['walk.garageWho', 'walk.garageWhat', 'walk.garageWhen', 'walk.garageWhere', 'walk.garageWhy'],
  out: ['walk.outWho', 'walk.outWhat', 'walk.outWhen', 'walk.outWhere', 'walk.outWhy'],
  work: ['walk.workWho', 'walk.workWhat', 'walk.workWhen', 'walk.workWhere', 'walk.workWhy'],
  shop: ['walk.shopWho', 'walk.shopWhat', 'walk.shopWhen', 'walk.shopWhere', 'walk.shopWhy'],
  home: ['walk.homeWho', 'walk.homeWhat', 'walk.homeWhen', 'walk.homeWhere', 'walk.homeWhy'],
  style: ['walk.styleWho', 'walk.styleWhat', 'walk.styleWhen', 'walk.styleWhere', 'walk.styleWhy'],
  rain: ['walk.rainWho', 'walk.rainWhat', 'walk.rainWhen', 'walk.rainWhere', 'walk.rainWhy'],
  hud: ['walk.hudWho', 'walk.hudWhat', 'walk.hudWhen', 'walk.hudWhere', 'walk.hudWhy'],
  ghost: ['walk.ghostWho', 'walk.ghostWhat', 'walk.ghostWhen', 'walk.ghostWhere', 'walk.ghostWhy'],
  console: ['walk.consoleWho', 'walk.consoleWhat', 'walk.consoleWhen', 'walk.consoleWhere', 'walk.consoleWhy'],
} as const satisfies Record<Stage, readonly [MsgKey, MsgKey, MsgKey, MsgKey, MsgKey]>

/** The visitor's name as a line takes it: whether there is one ({named}), and the name itself. */
function named(name: string | undefined): { named: string; name: string } {
  const n = name?.trim() ?? ''
  return { named: n ? 'yes' : 'no', name: n }
}

/** The controls the walk names beyond the four every device has, with the keyboard's where the page gave none. */
function more(o: FirstWalkOptions): { run: string; ping: string; throttle: string; brake: string } {
  return { run: o.words.run ?? 'Shift', ping: o.words.ping ?? 'Q', throttle: o.words.throttle ?? 'W', brake: o.words.brake ?? 'S' }
}

/**
 * What the visitor does to turn the head and walk, in their own device's words (a piece of a sentence, put into the
 * step's line), and the word a model's rewording of the English line must keep.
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
/** The word a rewording keeps for a card opened in a room: the key, the pad's button, or the chip's word. */
function roomKeep(o: FirstWalkOptions, chip: string): string {
  return o.family === 'touch' ? chip : o.family === 'pad' ? o.words.interact : 'B'
}
/** The word a rewording keeps for a view turned on and off: the key on a keyboard, the menu's item elsewhere. */
function viewKeep(o: FirstWalkOptions, key: string, item: string): readonly string[] {
  return o.family === 'keyboard' ? [key] : o.family === 'touch' ? ['Menu', item] : [item]
}

/**
 * Where the visitor's eye should go while the walk lends a hand: the control the step asks for, lit on the page
 * (App.tsx sets it on the root as `data-walk-assist`; index.css draws the ring). The touch stick, Sloane's chip, the
 * touch Enter car, Run, Ping and Exit car buttons, the Look word on her chip, the touch Menu (whose items reach the
 * clock, the views and the console), and the HUD's Garage, Browse and For sale chips; null where the thing to use is
 * a key or a place, which the card's keys and the walk's marker show instead.
 */
export type AssistTarget = 'stick' | 'chip' | 'enter' | 'look' | 'menu' | 'run' | 'ping' | 'exit' | 'garage' | 'shop' | 'home'
export function assistTargetOf(s: Stage, family: InputFamily): AssistTarget | null {
  const touch = family === 'touch'
  switch (s) {
    case 'move': case 'drive': return touch ? 'stick' : null
    case 'run': return touch ? 'run' : null
    case 'ping': return touch ? 'ping' : null
    case 'voice': return 'chip'
    case 'clock': case 'rain': case 'hud': case 'ghost': case 'console': return touch ? 'menu' : null
    case 'fleet': return touch ? 'enter' : null
    case 'out': return touch ? 'exit' : null
    case 'garage': return 'garage'
    case 'shop': return 'shop'
    case 'home': return 'home'
    case 'work': return null
    case 'style': return 'look'
  }
}

/**
 * The controls a step asks for, in glyph names (07_Execute_Actions/glyphs.ts; `leave` is the interact control, said
 * as getting out): the card draws them as keys while it lends a hand.
 */
export type AssistControl = 'look' | 'move' | 'interact' | 'leave' | 'console' | 'run' | 'ping' | 'clock' | 'throttle' | 'hud' | 'ghost'
export function assistControlsOf(s: Stage): readonly AssistControl[] {
  return CONTROLS[s]
}
const CONTROLS: Readonly<Record<Stage, readonly AssistControl[]>> = Object.freeze({
  move: Object.freeze(['look', 'move']),
  run: Object.freeze(['run', 'move']),
  ping: Object.freeze(['look', 'ping']),
  voice: Object.freeze([]),
  clock: Object.freeze(['clock']),
  fleet: Object.freeze(['interact']),
  drive: Object.freeze(['throttle', 'move']),
  garage: Object.freeze([]),
  out: Object.freeze(['leave']),
  work: Object.freeze([]),
  shop: Object.freeze([]),
  home: Object.freeze([]),
  style: Object.freeze([]),
  rain: Object.freeze([]),
  hud: Object.freeze(['hud']),
  ghost: Object.freeze(['ghost']),
  console: Object.freeze(['console']),
} satisfies Record<Stage, readonly AssistControl[]>)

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

/** Whether a step exists on this map and device: each needs what it teaches (a car, a room, a shop, a home, the wardrobe, the Garage, the views). */
export function available(s: Stage, city: FirstWalkOptions['city']): boolean {
  switch (s) {
    case 'fleet': case 'drive': case 'out': return city.fleet
    case 'garage': return city.fleet && city.garage !== false
    case 'work': return city.rooms
    case 'shop': return city.stores === true
    case 'home': return city.homes === true
    case 'style': return city.wardrobe !== false
    case 'rain': return city.rain !== false
    case 'ghost': return city.ghost !== false
    case 'move': case 'run': case 'ping': case 'voice': case 'clock': case 'hud': case 'console': return true
  }
}

/** The steps this map and device have, in order. */
export function stepsOf(city: FirstWalkOptions['city']): readonly Stage[] {
  return STAGES.filter((s) => available(s, city))
}

/** The title of a step, as the card's header shows it. */
export function titleOf(s: Stage, say: Say = tr): string {
  return say(TITLE[s])
}

/** The accessible path's button, per step. */
export function showOf(s: Stage, say: Say = tr): string {
  return say(SHOW[s])
}

/** A chapter's title, as the card's path shows it. */
export function chapterTitleOf(c: Chapter, say: Say = tr): string {
  return say('walk.chapter', { chapter: c })
}

/**
 * Sloane's line at a step's start: the one thing to do, in the device's words, and the words a rewording must keep
 * (the English line's: a model rewords English only). Sentences the device chooses are lines of their own, joined
 * with a space.
 */
export function askFor(s: Stage, o: FirstWalkOptions, say: Say = tr): { text: string; keep: readonly string[] } {
  const f = o.family, m = more(o)
  switch (s) {
    case 'move': {
      const l = lookHow(o, say), w = walkHow(o, say)
      return { text: say('walk.askMove', { ...named(o.name), look: l.text, walk: w.text }), keep: [l.keep] }
    }
    case 'run':
      return { text: say('walk.askRun', { family: f, control: m.run }), keep: [m.run] }
    case 'ping':
      return { text: say('walk.askPing', { family: f, control: m.ping }), keep: [m.ping] }
    case 'voice':
      return { text: say('walk.askVoice', { ...named(o.name), family: f }), keep: ['chip'] }
    case 'clock':
      return { text: say('walk.askClock', { family: f }), keep: f === 'keyboard' ? [']'] : f === 'pad' ? ['d-pad'] : ['Menu', 'Clock +1 h'] }
    case 'fleet':
      return { text: say('walk.askFleet', { family: f, control: o.words.interact }), keep: [o.words.interact] }
    case 'drive':
      return { text: say('walk.askDrive', { family: f, throttle: m.throttle, brake: m.brake, move: o.words.move, metres: WALK.driveMetres }), keep: [f === 'touch' ? 'stick' : m.throttle] }
    case 'garage':
      return { text: say('walk.askGarage', { family: f, control: o.words.console }), keep: ['Garage'] }
    case 'out':
      return { text: say('walk.askOut', { family: f, control: o.words.interact }), keep: [f === 'touch' ? 'Exit car' : o.words.interact] }
    case 'work':
      return { text: say('walk.askWork'), keep: ['door'] }
    case 'shop':
      return { text: say('walk.askShop', { browse: browseHow(o, say) }), keep: [roomKeep(o, 'Browse')] }
    case 'home':
      return { text: say('walk.askHome', { doorstep: doorstepHow(o, say) }), keep: [roomKeep(o, 'For sale')] }
    case 'style':
      return { text: say('walk.askStyle', { ...named(o.name), family: f }), keep: ['Look', 'Done'] }
    case 'rain':
      return { text: say('walk.askRain', { family: f, control: o.words.console }), keep: viewKeep(o, 'M', 'Rain mode') }
    case 'hud':
      return { text: say('walk.askHud', { family: f, control: o.words.console }), keep: viewKeep(o, 'H', 'Hide HUD') }
    case 'ghost':
      return { text: say('walk.askGhost', { family: f, control: o.words.console }), keep: viewKeep(o, 'G', 'Ghost view') }
    case 'console': {
      // A pad has no ~ key: its own menu opens the console too, and the on-screen keys rise with it to type on.
      const how = f === 'touch' ? say('walk.askConsoleTouch') : say(f === 'pad' ? 'walk.askConsolePad' : 'walk.askConsoleKeys', { control: o.words.console })
      const keep = f === 'touch' ? ['Menu', 'Console'] : f === 'pad' ? ['console'] : [o.words.console]
      return { text: [say('walk.askConsoleLast', named(o.name)), how, say('walk.askConsoleOpen')].join(' '), keep }
    }
  }
}

/** Sloane's hint for a step with nothing done on it for a while: the how again, more plainly. */
export function hintFor(s: Stage, o: FirstWalkOptions, say: Say = tr): { text: string; keep: readonly string[] } {
  const f = o.family, m = more(o)
  switch (s) {
    case 'move': {
      const l = lookHow(o, say), w = walkHow(o, say)
      return { text: say('walk.hintMove', { look: l.text, walk: w.text }), keep: [l.keep] }
    }
    case 'run':
      return { text: say('walk.hintRun', { family: f, control: m.run, move: o.words.move }), keep: [m.run] }
    case 'ping':
      return { text: say('walk.hintPing', { family: f, control: m.ping }), keep: [m.ping] }
    case 'voice':
      return { text: say('walk.hintVoice', { family: f }), keep: ['chip'] }
    case 'clock':
      return { text: say('walk.hintClock', { family: f }), keep: f === 'keyboard' ? [']'] : f === 'pad' ? ['d-pad'] : ['Clock +1 h'] }
    case 'fleet':
      return { text: say('walk.hintFleet', { family: f, control: o.words.interact }), keep: [o.words.interact] }
    case 'drive':
      return { text: say('walk.hintDrive', { family: f, throttle: m.throttle }), keep: [f === 'touch' ? 'stick' : m.throttle] }
    case 'garage':
      return { text: say('walk.hintGarage', { family: f, control: o.words.console, throttle: m.throttle }), keep: ['Garage'] }
    case 'out':
      return { text: say('walk.hintOut', { family: f, control: o.words.interact }), keep: [f === 'touch' ? 'Exit car' : o.words.interact] }
    case 'work': {
      const p = o.place?.() ?? null
      const where = p ? say('walk.hintWorkNear', { room: p.name, metres: Math.max(1, Math.round(p.metres)), bearing: p.bearing }) : say('walk.hintWorkAny')
      return { text: `${where} ${say('walk.hintWork')}`, keep: ['doorway'] }
    }
    case 'shop':
      return { text: say('walk.hintShop', { browse: browseHow(o, say) }), keep: [roomKeep(o, 'Browse')] }
    case 'home':
      return { text: say('walk.hintHome', { doorstep: doorstepHow(o, say) }), keep: [roomKeep(o, 'For sale')] }
    case 'style':
      return { text: `${say('walk.hintStyle', { family: f })} ${say('walk.hintStyleButton')}`, keep: ['Look', 'Done'] }
    case 'rain':
      return { text: say('walk.hintRain', { family: f }), keep: viewKeep(o, 'M', 'Rain mode') }
    case 'hud':
      return { text: say('walk.hintHud', { family: f }), keep: viewKeep(o, 'H', 'Hide HUD') }
    case 'ghost':
      return { text: say('walk.hintGhost', { family: f }), keep: viewKeep(o, 'G', 'Ghost view') }
    case 'console':
      if (f === 'touch') return { text: say('walk.hintConsoleTouch'), keep: ['Menu', 'Console'] }
      if (f === 'pad') return { text: say('walk.hintConsolePad', { control: o.words.console }), keep: ['console'] }
      return { text: say('walk.hintConsoleKeys', { control: o.words.console }), keep: [o.words.console] }
  }
}

/** Sloane's offer on a step still not done well after the hint: the card's button, named, does it for them. */
export function stuckFor(s: Stage, o: FirstWalkOptions, say: Say = tr): { text: string; keep: readonly string[] } {
  const show = showOf(s, say)
  return { text: say('walk.stuck', { ...named(o.name), family: o.family, show }), keep: [show] }
}

/**
 * Sloane's aside: a step done ahead of its turn (`early`, `s` the step done), or the console opened before the last
 * step (`console`, `s` the step the visitor is on).
 */
export function asideFor(why: AsideWhy, s: Stage, o: FirstWalkOptions, say: Say = tr): { text: string; keep: readonly string[] } {
  if (why === 'early') return { text: say('walk.asideEarly', { title: titleOf(s, say) }), keep: [] }
  return { text: say('walk.asideConsole', { family: o.family, title: titleOf(s, say) }), keep: [] }
}

/** What a step is, explained as to a five-year-old: two or three short sentences in small words, all true of the city as it runs. */
export function eli5Of(s: Stage, _city?: FirstWalkOptions['city'], say: Say = tr): string {
  return say(ELI5[s])
}

/** The five W's, in the order the card asks them (names, not words: `askW` gives the question as the card shows it). */
export const FIVE_WS = Object.freeze(['Who', 'What', 'When', 'Where', 'Why'] as const)
export type W = (typeof FIVE_WS)[number]
/** One of the five W's of a step: the question word and its answer. */
export interface FiveW { readonly w: W; readonly answer: string }

/** One of the five W's as a question, in the page's language: "Who?". */
export function askW(w: W, say: Say = tr): string {
  return say('walk.w', { w: w.toLowerCase() })
}

/**
 * The five W's of a step (who, what, when, where, why), each answered in a five-year-old's words, and nothing in them
 * that the city does not do (the wardrobe's why names the shops only where `city.stores`).
 */
export function fiveWsOf(s: Stage, city?: FirstWalkOptions['city'], say: Say = tr): readonly FiveW[] {
  const [who, what, when, where, why] = ANSWERS[s]
  const answers = [say(who), say(what), say(when), say(where), s === 'style' ? say(why, { shops: city?.stores === true ? 'yes' : 'no' }) : say(why)]
  return Object.freeze(answers.map((answer, i) => Object.freeze({ w: FIVE_WS[i]!, answer })))
}

/** The card for a step, in the page's language (`say`), counted among the steps the walk has (`steps`, by default the map's). */
export function cardFor(s: Stage, o: FirstWalkOptions, say: Say = tr, steps: readonly Stage[] = stepsOf(o.city)): StageCard {
  const at = steps.indexOf(s)
  const chapter = chapterOf(s)
  return Object.freeze({
    stage: s, index: (at < 0 ? STAGES.indexOf(s) : at) + 1, count: at < 0 ? STAGES.length : steps.length,
    chapter, chapterTitle: chapterTitleOf(chapter, say),
    title: titleOf(s, say), ask: askFor(s, o, say).text, eli5: eli5Of(s, o.city, say), ws: fiveWsOf(s, o.city, say), show: showOf(s, say),
  })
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
 * One of Sloane's lines said again in another language (`say`), from what made it: the step's ask, its hint (naming
 * the workplace the hint named when it was said, not the one nearest now), the offer, an aside or the line when the
 * walk is passed. The walk says its lines in English (they are spoken, and a model rewords English only); the card
 * shows them this way in the page's language.
 */
export function lineOf(b: Pick<Beat, 'stage' | 'kind' | 'place'> & { readonly why?: AsideWhy | null; readonly over?: LeftOut | null }, o: FirstWalkOptions, say: Say = tr): string {
  switch (b.kind) {
    case 'passed': return passedLine(o.name, say)
    case 'hint': return hintFor(b.stage, { ...o, place: () => b.place }, say).text
    case 'stuck': return stuckFor(b.stage, o, say).text
    case 'aside': return asideFor(b.why ?? 'early', b.stage, o, say).text
    case 'ask': return firstLineOf(b.stage, b.over ?? null, o, say).text
  }
}

/**
 * A step's first line: what to do, after a word on the step just left out (`over`: the device turned out unable to
 * show it, or the visitor passed it), so the step does not vanish from the card unexplained.
 */
export function firstLineOf(s: Stage, over: LeftOut | null, o: FirstWalkOptions, say: Say = tr): { text: string; keep: readonly string[] } {
  const ask = askFor(s, o, say)
  if (over === null) return ask
  return { text: say('walk.leftOut', { title: titleOf(over.stage, say), asked: over.asked ? 'yes' : 'no', ask: ask.text }), keep: ask.keep }
}

/** The views the walk turns on and off (seen on, then off again, is the step done). */
const VIEWS = ['rain', 'hud', 'ghost'] as const
type View = (typeof VIEWS)[number]
/** Whether a reading shows a view on (the HUD: hidden), off, or cannot tell. */
function viewOf(r: WalkReading, v: View): boolean | undefined {
  if (v === 'hud') return r.hud === undefined ? undefined : !r.hud
  return r[v]
}

/** A line waiting for the next tick, made into a Beat (numbered) only when it is said. */
interface Pending { kind: Beat['kind']; stage: Stage; line: { text: string; keep: readonly string[] }; place: WalkPlace | null; why: AsideWhy | null; over: LeftOut | null }

/**
 * The walk: told when the visitor is in (`start`), fed readings (`read`) and events (`note`), and asked a few times a
 * second (`tick`) whether there is something to say and whether to lend a hand. A step is done when its readings or
 * events say so; the walk is passed when the console opens on its last step (or the exit program runs there).
 * Everything is timed from the clock values it is given.
 */
export class FirstWalk {
  readonly options: Readonly<FirstWalkOptions>
  readonly #done = new Set<Stage>()
  /** The steps the visitor did (what the page keeps), apart from those passed over. */
  readonly #did = new Set<Stage>()
  /** Steps the page found it cannot show after all (`passOver`): not counted on the card. */
  readonly #over = new Set<Stage>()
  /** Steps the visitor chose to pass (`leave`): kept for a reload, like `did`. */
  readonly #left = new Set<Stage>()
  /** The step on the card just left out, waiting to be said in the next step's first line. */
  #leftOut: LeftOut | null = null
  #started = Number.NaN
  /** When the step on the card began, or last moved forward (the clock of the hand, the hint and the offer). */
  #since = Number.NaN
  #lastSaid = Number.NaN
  #lastAside = Number.NaN
  #last: WalkReading | null = null
  #yaw0 = Number.NaN
  #travelled0 = Number.NaN
  #driven0 = Number.NaN
  #pingTop = 0
  #turns0 = 0
  #looked = false
  #walked = false
  readonly #seen: Record<View, boolean> = { rain: false, hud: false, ghost: false }
  /** The console's aside was said, and the console has not been closed since. */
  #consoleTold = false
  #seal = false
  #swarm = false
  #passed = false
  #assisting = false
  #offering = false
  #said = 0
  readonly #hinted = new Set<Stage>()
  readonly #stuck = new Set<Stage>()
  #pending: Pending | null = null

  constructor(options: FirstWalkOptions) {
    this.options = Object.freeze({ ...options, words: Object.freeze({ ...options.words }), city: Object.freeze({ ...options.city }) })
    for (const s of options.done ?? []) {
      const st = STAGES.find((x) => x === s)
      // The console is never kept as done: it is where the walk ends, and reaching it is the pass.
      if (st === undefined || st === 'console') continue
      this.#done.add(st)
      this.#did.add(st)
    }
    for (const s of options.left ?? []) {
      const st = LEAVABLE.find((x) => x === s)
      if (st === undefined || this.#did.has(st)) continue
      this.#done.add(st)
      this.#over.add(st)
      this.#left.add(st)
    }
    for (const s of STAGES) if (!available(s, options.city) && s !== 'console') this.#done.add(s)
  }

  /** The visitor is in: the first step not done starts now, and Sloane says it. */
  start(now: number): void {
    if (this.started) return
    this.#started = now
    this.#since = now
    this.#pending = { kind: 'ask', stage: this.stage, line: askFor(this.stage, this.options, trEnglish), place: null, why: null, over: null }
  }

  get started(): boolean {
    return Number.isFinite(this.#started)
  }

  /** The city is the visitor's: the walk is over. */
  get passed(): boolean {
    return this.#passed
  }

  /** The step the visitor is on (the console, once every other is done). */
  get stage(): Stage {
    return STAGES.find((s) => !this.#done.has(s)) ?? 'console'
  }

  /** Every step done or passed over. */
  get done(): ReadonlySet<Stage> {
    return this.#done
  }

  /** The steps the visitor did themselves (or with the card's button), as the page keeps them for a reload. */
  get did(): ReadonlySet<Stage> {
    return this.#did
  }

  /** The steps the visitor chose to pass (rain mode, ghost view), as the page keeps them for a reload. */
  get left(): ReadonlySet<Stage> {
    return this.#left
  }

  /** The steps this walk has, in order: the map's and the device's, less any passed over or passed by choice. */
  get steps(): readonly Stage[] {
    return STAGES.filter((s) => available(s, this.options.city) && !this.#over.has(s))
  }

  /** What the card shows now, in the page's language. */
  get card(): StageCard {
    return cardFor(this.stage, this.options, tr, this.steps)
  }

  /** The exit program's doors so far: the seal checked, the swarm called. */
  get exam(): { seal: boolean; swarm: boolean } {
    return { seal: this.#seal, swarm: this.#swarm }
  }

  /** Whether the walk is lending a hand on this step (assistMs with nothing done on it, as of the last tick). */
  get assisting(): boolean {
    return this.#assisting
  }

  /** Whether the card's button should stand out (stuckMs with nothing done on this step, as of the last tick). */
  get offering(): boolean {
    return this.#offering
  }

  /** How many lines Sloane has said. */
  get said(): number {
    return this.#said
  }

  /** The visitor did something the readings cannot show. */
  note(e: WalkEvent, now: number): void {
    if (!this.started || this.#passed) return
    switch (e) {
      case 'goal': case 'mic': case 'captions': this.#finish('voice', now); break
      case 'vehicle': this.#finish('fleet', now); break
      case 'inside': this.#finish('work', now); break
      case 'garage': this.#finish('garage', now); break
      case 'store': this.#finish('shop', now); break
      case 'home': this.#finish('home', now); break
      case 'wardrobe': this.#finish('style', now); break
      case 'console': if (this.stage === 'console') this.#pass(); else this.#consoleEarly(now); break
      case 'seal': this.#seal = true; break
      case 'swarm': this.#swarm = true; break
      // The exit program opens the city on the last step only; before it, the exam has already said which step is next.
      case 'unlock': if (this.stage === 'console') this.#pass(); break
    }
  }

  /**
   * The page found a step it cannot show after all (ghost view refused, the Garage refused): it is passed over and
   * no longer counted, so nobody is held on a step that cannot be done. Never the console.
   */
  passOver(s: Stage, now: number): void {
    if (!this.started || this.#passed) return
    this.#finish(s, now, false)
  }

  /**
   * The visitor chose to pass a step that fills the screen with moving lights (the card's own button, offered only on
   * those, `LEAVABLE`, and only while it is on the card): it is left out like a step the device cannot show, kept so
   * a reload does not ask again, and the next step's first line says it was passed as asked. Any other: nothing.
   */
  leave(s: Stage, now: number): void {
    if (!this.started || this.#passed || !leavable(s) || s !== this.stage) return
    this.#left.add(s)
    this.#finish(s, now, false, true)
  }

  /** A reading of the page: some readings finish a step, some move the one on the card forward. */
  read(r: WalkReading, now: number): void {
    if (!this.started || this.#passed) return
    const last = this.#last
    this.#last = { ...r }
    if (!last) {
      this.#yaw0 = r.yaw
      this.#travelled0 = r.travelled
      this.#driven0 = r.driven ?? Number.NaN
      this.#pingTop = r.ping ?? 0
      this.#turns0 = r.turns ?? 0
      for (const v of VIEWS) if (viewOf(r, v) === true) this.#seen[v] = true
      // A reload on the step that gets out of the car finds the visitor on foot: already out.
      if (this.stage === 'out' && !r.driving) this.#finish('out', now)
      if (r.consoleOpen) {
        if (this.stage === 'console') this.#pass()
        else this.#consoleEarly(now)
      }
      return
    }
    const s = this.stage
    if (Number.isFinite(r.yaw) && Number.isFinite(this.#yaw0) && Math.abs(turn(r.yaw - this.#yaw0)) >= WALK.lookRadians) {
      if (!this.#looked && s === 'move') this.#since = now
      this.#looked = true
    }
    if (Number.isFinite(r.travelled) && Number.isFinite(this.#travelled0) && r.travelled - this.#travelled0 >= WALK.walkMetres) {
      if (!this.#walked && s === 'move') this.#since = now
      this.#walked = true
      this.#travelled0 = r.travelled
    }
    if (this.#looked && this.#walked) this.#finish('move', now)
    if (r.running === true && !r.driving) this.#finish('run', now)
    if (r.ping !== undefined && r.ping > this.#pingTop) { this.#pingTop = r.ping; this.#finish('ping', now) }
    if (r.turns !== undefined && r.turns > this.#turns0) { this.#turns0 = r.turns; this.#finish('clock', now) }
    if (r.driving && !last.driving) this.#finish('fleet', now)
    if (r.driven !== undefined) {
      if (!Number.isFinite(this.#driven0)) this.#driven0 = r.driven
      else if (r.driven - this.#driven0 >= WALK.driveMetres) this.#finish('drive', now)
    }
    if (!r.driving && last.driving) this.#finish('out', now)
    if (r.inside && !last.inside) this.#finish('work', now)
    for (const v of VIEWS) {
      const on = viewOf(r, v)
      if (on === true && !this.#seen[v]) {
        this.#seen[v] = true
        // Halfway: the view is on; the hand and the hint wait for the way back.
        if (this.stage === v) this.#since = now
      } else if (on === false && this.#seen[v]) this.#finish(v, now)
    }
    if (!r.consoleOpen) this.#consoleTold = false
    else if (!last.consoleOpen && this.stage !== 'console') this.#consoleEarly(now)
    // The console open on the last step, however it got there (opened just now, or open already when the step came).
    if (r.consoleOpen && this.stage === 'console') this.#pass()
  }

  /**
   * Whether this is a moment for Sloane to speak: a step just started, an aside, or the walk just passed (said at
   * once); or the step has had nothing done for hintMs and the last line was cooldownMs ago (the hint, once a step),
   * and later for stuckMs (the offer, once a step). Returns the line (marked as said) or null. It also decides
   * whether the walk lends a hand (`assisting`, assistMs) and whether the card's button stands out (`offering`,
   * stuckMs), both counted from when the step began or last moved forward.
   */
  tick(now: number): Beat | null {
    if (!this.started) return null
    const o = this.options
    const idle = now - this.#since
    this.#assisting = !this.#passed && idle >= (o.assistMs ?? WALK.assistMs)
    this.#offering = !this.#passed && idle >= (o.stuckMs ?? WALK.stuckMs)
    const p = this.#pending
    if (p) {
      this.#pending = null
      this.#lastSaid = now
      return this.#beat(p)
    }
    if (this.#passed) return null
    if (Number.isFinite(this.#lastSaid) && now - this.#lastSaid < (o.cooldownMs ?? WALK.cooldownMs)) return null
    const s = this.stage
    if (!this.#hinted.has(s)) {
      if (idle < (o.hintMs ?? WALK.hintMs)) return null
      this.#hinted.add(s)
      this.#lastSaid = now
      // The workplace is asked once, and kept with the line: said again in another language, it names the same one.
      const place = s === 'work' ? (o.place?.() ?? null) : null
      return this.#beat({ kind: 'hint', stage: s, line: hintFor(s, { ...o, place: () => place }, trEnglish), place, why: null, over: null })
    }
    if (this.#stuck.has(s) || idle < (o.stuckMs ?? WALK.stuckMs)) return null
    this.#stuck.add(s)
    this.#lastSaid = now
    return this.#beat({ kind: 'stuck', stage: s, line: stuckFor(s, o, trEnglish), place: null, why: null, over: null })
  }

  #beat(p: Pending): Beat {
    this.#said++
    return Object.freeze({ id: this.#said, stage: p.stage, kind: p.kind, text: p.line.text, keep: Object.freeze([...p.line.keep]), place: p.place, why: p.why, over: p.over, shown: null })
  }

  /** An aside waits for the next tick, unless a step's line or the pass already does (they say more); early ones are spaced. */
  #aside(why: AsideWhy, s: Stage, now: number): void {
    if (this.#pending && this.#pending.kind !== 'aside') return
    if (why === 'early' && Number.isFinite(this.#lastAside) && now - this.#lastAside < (WALK.asideMs)) return
    this.#lastAside = now
    this.#pending = { kind: 'aside', stage: s, line: asideFor(why, s, this.options, trEnglish), place: null, why, over: null }
  }

  /** The console opened before the last step: said once until it is closed again, so the visitor knows why the city stays shut. */
  #consoleEarly(now: number): void {
    if (this.#consoleTold) return
    this.#consoleTold = true
    this.#aside('console', this.stage, now)
  }

  /**
   * A step is done (`did`) or passed over: the next one starts, and Sloane says it (the console is finished only by
   * `#pass`). A later step done early is kept, and Sloane says so aside.
   */
  #finish(s: Stage, now: number, did = true, asked = false): void {
    if (s === 'console' || this.#done.has(s)) return
    const before = this.stage
    this.#done.add(s)
    if (did) this.#did.add(s)
    else this.#over.add(s)
    const next = this.stage
    if (next === before) {
      if (did) this.#aside('early', s, now)
      return
    }
    // The step on the card left out (the device cannot show it): the next step's first line says so.
    if (!did && s === before) this.#leftOut = Object.freeze({ stage: s, asked })
    this.#since = now
    this.#assisting = false
    this.#offering = false
    // Arriving at the last step with the console already open is reaching it: the walk is passed at once. Arriving at
    // the step that gets out of the car already on foot (the Garage's card closed by leaving the wheel) is the same.
    if (next === 'console' && this.#last?.consoleOpen === true) { this.#pass(); return }
    if (next === 'out' && this.#last !== null && !this.#last.driving) { this.#finish('out', now); return }
    const over = this.#leftOut
    this.#leftOut = null
    this.#pending = { kind: 'ask', stage: next, line: firstLineOf(next, over, this.options, trEnglish), place: null, why: null, over }
  }

  /** The city is the visitor's: every step counts as done, the hand is withdrawn, and Sloane says so. */
  #pass(): void {
    if (this.#passed) return
    this.#passed = true
    this.#assisting = false
    this.#offering = false
    for (const s of STAGES) this.#done.add(s)
    this.#leftOut = null
    this.#pending = { kind: 'passed', stage: 'console', line: { text: passedLine(this.options.name, trEnglish), keep: [] }, place: null, why: null, over: null }
  }
}

/** A turn wrapped to (−π, π]. */
function turn(rad: number): number {
  const t = ((rad + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI
  return t <= -Math.PI ? t + 2 * Math.PI : t
}
