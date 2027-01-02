// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It decides what the HUD's activity line may show of an answer while it streams in
 * ("Answering: …" and the answer's newest words). The line is fed by the model's own pieces (App.tsx, the mind's
 * `answer`), before the operator tier (operator.ts), Sloane's card (onboarding/voice.ts) or her rewording of a brief has
 * screened them, so it screens them itself, as the operator tier does: every word, once it is whole (the last may still
 * be growing, and a part of a word reads as another word to the screen) and the screen can judge it (conduct.ts
 * heldBack), is read once with the HOLD_REACH characters before it (a refused phrase can span pieces), and once more
 * with the PHRASE_WORDS words before those when that reads refused (an ordinary phrase the window cut from the word it
 * shields: "heart | attack"). Once any of an answer reads refused, the line shows none of it again, only that an answer
 * is coming. The words shown are the newest of those read, from a word's start, and must pass the screen on their own
 * too: a tail that would begin inside an ordinary phrase ("Maine | coon") begins after the word it cut.
 * What breaks if it is removed? The HUD shows a model's raw words as they arrive, words the 14A screen refuses among
 * them, for as long as they are among the newest.
 */
import { HOLD_REACH, heldBack, screen } from '../02_Define_The_Rules/conduct.ts'

/** Characters of a streaming answer the HUD shows. */
export const ANSWER_TAIL = 72
/** Words of an ordinary phrase a window may have cut from the word it shields (operator.ts PHRASE_WORDS). */
const PHRASE_WORDS = 8
/** Characters kept for each of those words, at most, behind the words still to be read. */
const WORD_ROOM = 32

const WHITE = /\s/

/** Where the first whole word at or after `at` starts: past the rest of a word `at` falls inside of, and the white space after. */
function wordFrom(text: string, at: number): number {
  if (at > 0 && !WHITE.test(text[at - 1])) while (at < text.length && !WHITE.test(text[at])) at++
  while (at < text.length && WHITE.test(text[at])) at++
  return at
}

/** Where the word that `at` falls inside of starts (`at` itself at white space or a word's start), never before `floor`. */
function wordStart(text: string, at: number, floor: number): number {
  while (at > floor && !WHITE.test(text[at - 1])) at--
  return at
}

/** Where the `n` words before `at` start, never before `floor`. */
function wordsBefore(text: string, at: number, n: number, floor: number): number {
  for (let words = 0; words < n && at > floor; words++) {
    while (at > floor && WHITE.test(text[at - 1])) at--
    while (at > floor && !WHITE.test(text[at - 1])) at--
  }
  return at
}

/**
 * A reader of one answer's text, a piece at a time, in order. Each call takes the next piece and returns what the HUD may
 * show of the answer now: its newest words the screen has read and let through, at most `size` characters, from a
 * word's start; '' while there are none yet, and from the first refusal on, for good.
 */
export function answerTail(size = ANSWER_TAIL): (piece: string) => string {
  // The words behind those still to be read that a window may reach back for: the screen's reach and a phrase's words.
  const behind = HOLD_REACH + PHRASE_WORDS * WORD_ROOM + size
  let text = ''
  // Where the first word that may be read starts (after the oldest characters are let go, the first left may be part of one).
  let begin = 0
  // Just past the last white space: the end of the last whole word.
  let white = 0
  // How far the screen has read and let the words through.
  let read = 0
  let held = false
  let shown = ''
  const hold = (): string => {
    held = true
    shown = ''
    return ''
  }
  return (piece) => {
    if (held) return ''
    const before = text.length
    text += piece
    // Found in the new piece alone, so that a long answer costs no more for each piece than the piece.
    for (let at = piece.length; at > 0; at--) {
      if (WHITE.test(piece[at - 1])) {
        white = before + at
        break
      }
    }
    if (white <= begin) return shown
    const end = heldBack(text, Math.max(begin, read), white)
    if (end <= read) return shown
    const from = wordStart(text, Math.max(begin, read - HOLD_REACH), begin)
    if (!screen(text.slice(from, end)).admissible) {
      const wider = wordsBefore(text, from, PHRASE_WORDS, begin)
      if (wider >= from || !screen(text.slice(wider, end)).admissible) return hold()
    }
    read = end
    // The newest words, that pass the screen on their own as they are shown.
    let start = wordFrom(text, Math.max(begin, end - size))
    for (let n = 0; start < end && !screen(text.slice(start, end)).admissible; n++) {
      if (n === PHRASE_WORDS) return shown
      start = wordFrom(text, start + 1)
    }
    if (start < end) shown = text.slice(start, end)
    // What no window reaches back for again is let go, a stretch at a time.
    const drop = read - behind
    if (drop > behind) {
      text = text.slice(drop)
      begin = wordFrom(text, 1)
      white -= drop
      read -= drop
    }
    return shown
  }
}
