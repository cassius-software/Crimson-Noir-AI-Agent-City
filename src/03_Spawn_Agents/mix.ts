// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the one function everything fixed about a person is drawn with: an agent's skills
 * (skills.ts), a name's or a number's nature (08_Swarm/nature.ts) and which of a few lines someone says
 * (08_Swarm/talkLines.ts). It is a file of its own, importing nothing, because the conversation with Sloane reads
 * natures in the console alone too, where no city is loaded and the skills' own rules (which know the streets) are not
 * wanted. Pure: no DOM, no clock, no randomness.
 * What breaks if it is removed? Nobody has a skill or a nature; a change to it gives everyone in the city another.
 */

/** A 32-bit integer mix (lowbias32): the same index always gives the same skills. */
export function mix(x: number): number {
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d)
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b)
  return (x ^ (x >>> 16)) >>> 0
}
