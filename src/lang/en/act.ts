// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the English of the city action card (07_Execute_Actions/ActCard.tsx): the card that
 * asks the player to allow or refuse what an agent proposed to do to the city. Every line passes the 14A screen, with
 * no exclamation mark (actWiring.test.ts). What is proposed ({sentence} on the card) comes from the city in English
 * for now.
 * What breaks if it is removed? The card would have no words in any language.
 */
export const act = {
  /** The card's title. */
  heading: 'City action',
  /** Over the proposal: {who} is the agent's name with its number and team ("Mara (agent 17, Design)"). */
  proposes: '{who} proposes:',
  /** Under the proposal: nothing happens without the player, and it stops if the agent walks off. */
  promise: 'Nothing changes until you allow it. It runs only while they stay with you.',
  /** The button that says no. It comes first and has the focus, so the quick answer is the safe one. */
  refuse: 'Refuse',
  /** The button that says yes. */
  allow: 'Allow',
  /** The keys, with the console closed: {yes} and {no} are the keys' names (Y, N), kept as they are; a pad's south face button presses the focused button. */
  hintKeys: '{yes} allows · {no} refuses · the south face button presses',
  /** With the console open: {yes} and {no} are what to type there (y, n), kept as they are. */
  hintConsole: 'Type {yes} or {no} in the console',
  /**
   * After the proposal when the city changed the number the model asked for to fit a dial: {asked} is what it asked
   * for, {got} what the dial allows; {way} is 'most' when it asked for too much, else 'least'.
   */
  clamped: '{way, select, most {(the model asked for {asked}; the most it goes is {got})} other {(the model asked for {asked}; the least it goes is {got})}}',
} as const
