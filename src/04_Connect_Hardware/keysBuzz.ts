// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the on-screen keys' answer on the hand: a short buzz of the phone when a finger
 * lands on a key (ScreenKeys.tsx), so a thumb knows the key took without the eye leaving the line being typed. What a
 * page has for this is the browser's vibration call, which takes only a length of time, so the feel is in the
 * lengths: a letter is the plain tick, a key that types nothing (Shift, a board, Enter) a little longer, a key that
 * opens its other characters longer again, and a step along those characters or of the caret the shortest. The player
 * picks how hard (`access buzz off|light|medium|strong`, 07_Execute_Actions/access.ts): a phone's motor may not start
 * at all inside a few milliseconds, so the lengths go up to where a slow one answers. Pure: the lengths are a
 * function, and the call goes to a navigator handed in, so a Node test reads what was asked.
 * Where it does nothing: a browser with no vibration call (every browser on an iPhone or an iPad has none), one that
 * has the call and ignores it (Firefox for Android has since 2020), a phone whose own touch vibration is switched
 * off, and a pad, a mouse, a switch or a resting pointer, which are no finger on the glass.
 * What breaks if it is removed? The keys are silent glass again: a key pressed and a key missed feel the same.
 */

/** How hard the keys buzz: not at all, or one of three lengths. */
export type BuzzLevel = 'off' | 'light' | 'medium' | 'strong'
export const BUZZ_LEVELS: readonly BuzzLevel[] = ['off', 'light', 'medium', 'strong']

/** What is being answered. */
export type BuzzKind =
  /** A key that types a character. */
  | 'key'
  /** A key that types none: Shift, Ctrl, a board, Enter, Backspace, an arrow. */
  | 'mod'
  /** A held key opened its other characters. */
  | 'more'
  /** One step along those characters, or of the caret under the space bar. */
  | 'step'

/** The plain tick of each level, ms. */
export const BUZZ_MS: Readonly<Record<Exclude<BuzzLevel, 'off'>, number>> = Object.freeze({ light: 10, medium: 18, strong: 30 })

/** Each kind's length as a share of the plain tick. */
const SHARE: Readonly<Record<BuzzKind, number>> = Object.freeze({ key: 1, mod: 1.3, more: 1.7, step: 0.6 })

/** The shortest buzz asked for: under this most motors do not turn. */
export const BUZZ_FLOOR_MS = 6

/** How long the phone buzzes for a kind at a level, ms; 0 for none. */
export function buzzMs(level: BuzzLevel, kind: BuzzKind): number {
  if (level === 'off') return 0
  return Math.max(BUZZ_FLOOR_MS, Math.round(BUZZ_MS[level] * SHARE[kind]))
}

/** Reads a level from a word (the page's `data-buzz`, the URL): anything else is the default. */
export function buzzLevelOf(word: string | null | undefined, fallback: BuzzLevel = 'medium'): BuzzLevel {
  return (BUZZ_LEVELS as readonly string[]).includes(word ?? '') ? (word as BuzzLevel) : fallback
}

/** The part of a navigator the buzz uses. */
export interface BuzzNavigator { vibrate?: (pattern: number | number[]) => boolean }

/**
 * Buzzes the phone for a kind at a level. False when nothing was asked (off, no vibration call) or the browser
 * refused or threw; true is only the browser's own word, which a browser that ignores the call gives too. Called on
 * the navigator itself, so `this` stays the navigator.
 */
export function buzz(nav: BuzzNavigator | null | undefined, level: BuzzLevel, kind: BuzzKind): boolean {
  const ms = buzzMs(level, kind)
  if (ms === 0 || !nav || typeof nav.vibrate !== 'function') return false
  try { return nav.vibrate(ms) === true } catch { return false }
}
