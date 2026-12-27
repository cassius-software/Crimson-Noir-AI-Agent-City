// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is what a piece of furniture does when the player uses it. The rules give a furniture
 * line its use (02_Define_The_Rules/homeUse.ts), the engine says which piece is at hand and when it is used (engine.ts
 * homeUse, onUse), and this file says the rest in plain words and one action each: what the prompt under the look reads
 * (USE_WORDS, promptOf), which console command a report opens with (USE_COMMAND), which home the holographic table goes
 * to (nextHome), and the one thing each use asks of the page (runUse over a UseHost). Kept apart from the page so Node
 * runs it as the page does. App.tsx builds the host over what the page already has: the console, the wardrobe's card,
 * the rest that the home card's Rest tab takes, the way home of a deed's row at the design house, and the toasts, which
 * the screen reader's line speaks (announcer.ts). Nothing here is reached only by furniture: the Menu, the console,
 * Sloane's card, the home card and a deed's row at the design house open these as well, so a piece reminds and never
 * gates.
 * It also keeps one press to one use: a key still held after it used a piece types nothing into what the piece opened
 * (dropHeldRepeats).
 * What breaks if it is removed? A piece of furniture has nothing to open and the prompt no words: E on a bed, a desk or
 * a bookcase would be the home card's again.
 */
import { deedOf } from '../02_Define_The_Rules/homeGrid.ts'
import type { UseKind } from '../02_Define_The_Rules/homeUse.ts'
import { nameOf } from './furnishVisit.ts'
import type { HomeUse } from './homeView.ts'

/** What each use is called on the prompt. `{home}` is the home the holographic table goes to (promptOf fills it in). */
export const USE_WORDS: Readonly<Record<UseKind, string>> = Object.freeze({
  rest: 'Rest',
  console: 'Open the console',
  progress: 'Read your progress',
  lessons: 'Open the lessons',
  team: 'See the team at work',
  hardware: 'Read the hardware',
  wardrobe: 'Open the wardrobe',
  travel: 'Go to {home}',
})

/** What the holographic table says when the player owns no other home that stands in this map. */
export const NO_OTHER_HOME = 'No other home of yours in this map'

/** The console command each report is: the use opens the console and runs it there, as if it were typed. */
export const USE_COMMAND = Object.freeze({ progress: 'progress', lessons: 'tutorial', team: 'lanes', hardware: 'hardware' } as const)

/** What a use asks of the page (App.tsx builds it over the engine, the console and the cards). */
export interface UseHost {
  /** The console: opened with its prompt focused, or opened with a command run in it. */
  readonly console: { open(): void; run(line: string): void }
  /** Opens the wardrobe's card. */
  look(): void
  /** Rests in room `room` (a hall's property index, or 7 and 8 for the sky floors) and answers with the Rest tab's own sentence: what it gave, or why not. */
  rest(room: number): string
  /** Takes the player to home `home`'s doorstep, answering null when they went or the reason why not. */
  travel(home: number): string | null
  /** Home `home`'s name. */
  homeName(home: number): string
  /** The deeds the player owns (bit i: home i). */
  owned(): number
  /** The property index of every home that stands in this map. */
  onMap(): readonly number[]
  /** A notice: on the HUD, and read out by the screen reader's line. */
  toast(title: string, body: string): void
}

/**
 * The home the holographic table in home `here` goes to: the next one the player owns (`owned`, bit i: home i) after
 * it in the deeds' order among those that stand in this map (`onMap`), round to the first again after the last; null
 * when there is no other. Used again in each home it leads to, it visits every home of the player's in turn.
 */
export function nextHome(owned: number, here: number, onMap: readonly number[]): number | null {
  const others = onMap.filter((home) => home !== here && ((owned >>> home) & 1) === 1).sort((a, b) => a - b)
  return others.find((home) => home > here) ?? others[0] ?? null
}

/** Goes to the player's next home and says so, or says why not. */
function travel(host: UseHost, room: number): void {
  const home = nextHome(host.owned(), deedOf(room), host.onMap())
  if (home === null) { host.toast('Home', NO_OTHER_HOME); return }
  const why = host.travel(home)
  host.toast('Home', why === null ? host.homeName(home) : `${host.homeName(home)} · ${why}`)
}

/** What each use does, one action a kind. A kind of homeUse.ts with nothing here does not compile. */
const ACTIONS: Readonly<Record<UseKind, (host: UseHost, room: number) => void>> = Object.freeze({
  rest: (host, room) => host.toast('Rest', host.rest(room)),
  console: (host) => host.console.open(),
  progress: (host) => host.console.run(USE_COMMAND.progress),
  lessons: (host) => host.console.run(USE_COMMAND.lessons),
  team: (host) => host.console.run(USE_COMMAND.team),
  hardware: (host) => host.console.run(USE_COMMAND.hardware),
  wardrobe: (host) => host.look(),
  travel,
})

/** Does what the piece `use` is for. The engine calls it, through the page, when the piece is used (engine.ts onUse). */
export function runUse(use: HomeUse, host: UseHost): void {
  ACTIONS[use.kind](host, use.room)
}

/** The prompt's words for the piece `use`: what using it does (`verb`) and the piece's short name (`piece`, as the furnishing view calls it). */
export function promptOf(use: HomeUse, host: Pick<UseHost, 'homeName' | 'owned' | 'onMap'>): { readonly verb: string; readonly piece: string } {
  const piece = nameOf(use.id)
  if (use.kind !== 'travel') return { verb: USE_WORDS[use.kind], piece }
  const home = nextHome(host.owned(), deedOf(use.room), host.onMap())
  return { verb: home === null ? NO_OTHER_HOME : USE_WORDS.travel.replace('{home}', () => host.homeName(home)), piece }
}

/** Heard on the way down from the page, before the field or the button the key is aimed at. */
const FIRST = Object.freeze({ capture: true })
/** Ends a held key's repeat where it starts; the first fresh press takes this listener away and goes on untouched. */
const dropRepeat = (e: Event): void => {
  if (!(e as KeyboardEvent).repeat) { e.currentTarget?.removeEventListener('keydown', dropRepeat, FIRST); return }
  e.preventDefault()
  e.stopImmediatePropagation()
}

/**
 * One press uses a piece once. The key that used it is often still down when what it opened takes the keyboard, and
 * the system repeats a held key: E would be typed into the console's prompt, and Enter on the prompt's own button would
 * press it again and again. From now on `page` (the window) drops the repeats of every key already held, up to the next
 * fresh press, whose own repeats are let through (a key held while typing still repeats). Asked for again before then
 * it changes nothing: the page keeps the one listener.
 */
export function dropHeldRepeats(page: EventTarget): void {
  page.addEventListener('keydown', dropRepeat, FIRST)
}
