// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It reads the three things a person can say to Sloane about her memory of them, so the
 * planner and the conversation agree on what they are: "remember that I like the city at night" (keep a note), "forget
 * everything" (erase what she keeps), and "what do you remember about me?" (say it back). Each is a fixed pattern over
 * the person's words, read the same way in both places: the planner (intent.ts) calls such words talk, so "remember
 * that I like the rain" is never taken for a wish to change the weather and nobody is sent to scout for it, and the
 * conversation (07_Execute_Actions/onboarding/voice.ts) answers them from her notes without asking any model, so what
 * is kept and what is erased never depends on what a model made of the sentence.
 * The patterns are narrow on purpose. "Remember to make it night" is an errand, not a note, and stays the planner's;
 * "forget it" is a figure of speech and erases nothing; only a whole sentence that is one of the forms below counts.
 * What breaks if it is removed? Asking Sloane to remember something sends scouts or changes the city, and nothing
 * she says about remembering or forgetting is backed by anything.
 */

/** What a person asks of Sloane's memory: keep these words, erase everything, or say what is kept. */
export type MemoryAsk =
  | { readonly kind: 'keep'; readonly note: string }
  | { readonly kind: 'forget' }
  | { readonly kind: 'recall' }

/**
 * The words as the patterns read them: one line, plain apostrophes, no mark at either end (their case is kept: a note
 * is the person's own words). screenAsk.ts reads its questions the same way.
 */
export const plain = (text: string): string =>
  text.slice(0, 1024).normalize('NFKC').replace(/[’‘`´ʼ′]/g, "'").replace(/\s+/g, ' ').trim().replace(/^[\s"'“”.,;:!?…-]+|[\s"'“”.,;:!?…-]+$/g, '')

/** How a sentence to Sloane may open before it says what it wants: her name, a please, a "can you" (the source of a pattern, for screenAsk.ts too). */
export const LEAD = String.raw`(?:(?:hey |hi |ok |okay )?sloane[,:]? )?(?:please |pls )?(?:(?:can|could|would|will) (?:you|u) (?:please |pls )?)?`
/**
 * Keep a note. With "that" (or a colon) anything may follow: "remember that the harbour is my favourite", "keep in mind
 * that ...", "don't forget that ...", "note that ...", "remember this: ...". Without it the note must open in the first
 * person ("remember I work nights", "remember my name is Sam", "don't forget my birthday is in May"), so a wish that
 * only opens with the word stays the planner's ("don't forget peak graphics", "remember the music"). Never "remember
 * to ...": that is an errand.
 */
const KEEP = new RegExp(String.raw`^${LEAD}(?:(?:remember|keep in mind|don't forget|do not forget)(?: that[,:]?| this:|:) (?!to\b)(.+)|(?:remember|keep in mind|don't forget|do not forget),? ((?:i|i'm|i've|i'd|i'll|im|my|mine|we|we're|we've|our)\b.+)|(?:make a note|note)(?: that[,:]?|:) (?!to\b)(.+))$`, 'i')
/** Erase everything she keeps. "Forget" takes all of it or the person themself ("forget everything", "forget me"), never a bare "forget it" or "forget that"; any other verb must name what she keeps ("erase what you know about me", "delete my notes"), so "clear everything" stays the planner's. */
const FORGET = new RegExp(String.raw`^${LEAD}(?:forget (?:everything|every thing|it all|all of (?:it|that)|all that|me|about me|all about me)|(?:forget|erase|delete|wipe|clear) (?:all (?:my notes?|you know(?: (?:about|of|on) me)?)|what(?:ever)? you (?:know|remember|kept|keep|have)(?: (?:about|of|on) me)?|everything (?:you (?:know|remember|kept|keep|have) )?(?:about|of|on) me|everything you (?:know|remember|kept|keep|have)|my notes?|your (?:notes?|memory)(?: (?:about|of|on) me)?))(?: please| now)?$`, 'i')
/** Say what is kept: "what do you remember (about me)?", "what do you know about me?", "do you remember me?". "What do you know?" alone is a question about anything, and stays the conversation's. */
const RECALL = new RegExp(String.raw`^${LEAD}(?:what (?:do|did) (?:you|u) remember(?: (?:about|of|on) me)?|what (?:do|did) (?:you|u) (?:know|keep) (?:about|of|on) me|what (?:have you|you have|you've) (?:kept|remembered|noted)(?: (?:about|of|on) me)?|do (?:you|u) (?:remember|know) (?:me|who i am|my name|anything about me)|(?:show|tell|read) me (?:what you (?:remember|know|kept|keep) (?:about|of|on) me|what you remember|my notes?|your notes?))$`, 'i')

/** A note worth keeping says something: at least three characters with a letter or a digit among them. */
const SAYS = /[\p{L}\p{N}]/u

/**
 * What `text` asks of Sloane's memory, or null when it is anything else. A note comes back in the person's own words
 * (their case kept, the request around it dropped).
 */
export function memoryAsk(text: string): MemoryAsk | null {
  if (typeof text !== 'string') return null
  const said = plain(text)
  if (said === '') return null
  if (FORGET.test(said)) return { kind: 'forget' }
  if (RECALL.test(said)) return { kind: 'recall' }
  const keep = KEEP.exec(said)
  if (keep) {
    const note = (keep[1] ?? keep[2] ?? keep[3] ?? '').trim()
    // "remember me" and "remember this" ask for nothing that can be kept; "remember when ..." is a memory shared, not a note.
    if (note.length < 3 || !SAYS.test(note) || /^(?:me|this|that|it|us|them|him|her|everything|anything|nothing)$/i.test(note) || /^(?:when|how|the time)\b/i.test(note)) return null
    return { kind: 'keep', note }
  }
  return null
}
