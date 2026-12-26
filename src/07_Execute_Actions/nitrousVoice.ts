// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It decides when Sloane says that the nitrous is on (car.ts NITROUS): in the page's own
 * words, once in a visit, as a burn lights. The line was asked for by name, so it stays, although it is about
 * something the player did themselves; in everything else it keeps the rules for a line she says without being asked.
 * It states one fact, so it is said once and never again that visit. It is never said over a line of hers, nor within
 * a minute of one she said aloud; never during the first walk, a conversation with someone in the street, or while a
 * card asks the player something. A line she could not say then is not saved up: said late, it would describe a burn
 * that has ended, so the next lighting at which she is free says it instead. Its clock is the caller's real one,
 * never the city's, which runs slow on a slow device. No DOM, no engine: the page hands it what it reads.
 * What breaks if it is removed? A burn is seen, heard and felt, but the city's voice says nothing of it.
 */

export const NITROUS_VOICE = Object.freeze({
  /** What she says. Plain words of the page's own; no maker's name and no line from any film. */
  line: 'Nitrous system online.',
  /** How long she must have said nothing aloud before she says it, real ms: her unasked lines come at most one a minute. */
  quietMs: 60_000,
})

export class NitrousVoice {
  #burning = false
  #said = false
  #heardAt = Number.NEGATIVE_INFINITY

  /**
   * The line to say now, or null. `burning`: the driver's tank burns (the HUD snapshot's customer.nitrous.burning);
   * `nowMs`: the caller's real clock (a frame's own timestamp), never the city's; `speaking`: she is saying a line
   * aloud at this reading; `hush`: the first walk is on, the player is in a conversation, or a card is asking them
   * something. Ask at every reading, burning or not, so that it knows when she last spoke. The line is given at most
   * once in this object's life (one object a visit), on the reading that first shows a burn lit while she is free.
   */
  next(burning: boolean, nowMs: number, speaking: boolean, hush: boolean): string | null {
    const clock = Number.isFinite(nowMs)
    if (speaking === true && clock) this.#heardAt = nowMs
    const lit = burning === true && !this.#burning
    this.#burning = burning === true
    if (!lit || this.#said || !clock || speaking !== false || hush !== false) return null
    if (nowMs - this.#heardAt < NITROUS_VOICE.quietMs) return null
    this.#said = true
    return NITROUS_VOICE.line
  }
}
