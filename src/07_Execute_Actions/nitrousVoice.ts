// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It decides when Sloane says that the nitrous is on (car.ts NITROUS): as a burn lights, in
 * the page's own words, and not every time. A driver who feathers the valve lights it many times a minute, so she
 * says it once and then holds her tongue for a while; she never talks over a line she is already saying or over a
 * conversation with someone in the street, and a line she could not say then is not saved up for later (said late, it
 * would describe a burn that has ended). No DOM, no engine: the page hands it what the HUD's snapshot reads.
 * What breaks if it is removed? A burn is seen, heard and felt, but the city's voice says nothing of it.
 */

export const NITROUS_VOICE = Object.freeze({
  /** What she says. Plain words of the page's own; no maker's name and no line from any film. */
  line: 'Nitrous system online.',
  /** How long she says nothing more of it after saying it, ms: a little under a whole tank's burn and refill. */
  restMs: 20_000,
})

export class NitrousVoice {
  #burning = false
  #saidAt = Number.NEGATIVE_INFINITY

  /**
   * The line to say now, or null. `burning`: the driver's tank burns (the HUD snapshot's customer.nitrous.burning);
   * `nowMs`: the caller's clock; `busy`: she is saying something, or the player is in a conversation. The line is
   * given once per lighting, on the reading that first shows it, and only when she has rested since the last.
   */
  next(burning: boolean, nowMs: number, busy: boolean): string | null {
    const lit = burning === true && !this.#burning
    this.#burning = burning === true
    if (!lit || busy || !Number.isFinite(nowMs)) return null
    if (nowMs - this.#saidAt < NITROUS_VOICE.restMs) return null
    this.#saidAt = nowMs
    return NITROUS_VOICE.line
  }
}
