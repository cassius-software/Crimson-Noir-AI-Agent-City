// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the English of a shop's card (07_Execute_Actions/StoreCard.tsx, its sentences built
 * in shopWords.ts): the purse, each line's terms and why it cannot be bought yet, the buttons, and what a press did.
 * The shop's name and tagline, its sections and its lines' names are names, and stay as they are; where a home stands
 * comes from the city in English for now. Why a line cannot be bought must say what storeCatalog.ts whyOf says (the
 * console shows that English): shopWords.test.ts holds the two to the letter.
 * What breaks if it is removed? A shop's card would have no words in any language.
 */
export const shop = {
  /** An amount of civic credits, the city's money ("cr" is its symbol, written after the number). */
  credits: '{n, number, integer} cr',
  /** The purse at the card's top: the operator's level and {credits} (the amount line above). */
  purse: 'Level {level} · {credits}',
  /** Beside the purse. */
  purseNote: 'Your civic credits',
  /** Under a line's name: the level it needs and its {price} (the amount line above). */
  terms: 'Level {level} · {price}',
  /** The same, very short, in the list of lines still on order ("L" for level). */
  termsShort: 'L{level} · {price}',
  /** A line the player owns and has on now. */
  wearing: 'Wearing',
  /** A line the player owns. */
  owned: 'Owned',
  /**
   * Why a line cannot be bought now, or what it is. {why}: owned; level (it needs operator level {level}); credits
   * ({short} credits are missing); bought (it may be bought now); unsold (not for sale); wardrobe (a line to wear that
   * comes with a later update); other (on order).
   */
  why: '{why, select, owned {owned} level {needs level {level}} credits {needs {short, plural, one {# more credit} other {# more credits}}} bought {for sale} unsold {not for sale} wardrobe {on order: arrives with the wardrobe update} other {on order}}',
  /** Put a line on the player's body to see it, before buying. */
  tryOn: 'Try on',
  /** The same button while the line is on (a press takes it off). */
  tryingOn: 'Trying on',
  /** Buy the line. */
  buy: 'Buy',
  /** Put on a line the player owns. */
  wear: 'Wear',
  /** On a home's deed the player owns: go to its door. */
  goHome: 'Go home',
  /** On a home's deed for sale: go and see it. */
  visit: 'Visit',
  /** A piece of furniture owned: where it goes. {key} is the key that opens a home's card (B). */
  placeAtHome: 'Place it at home ({key})',
  /** Under a home's deed: what buying it would leave ({left}, an amount), too little for any furniture. */
  leaves: 'Leaves {left}, less than any furniture',
  /** The folded list of lines not on sale yet, with how many there are. */
  onOrder: 'On order ({n, number, integer})',
  /** Under that list when it holds lines to wear. */
  wardrobeLater: 'Worn lines arrive with the wardrobe update.',
  /** Said once a home is bought: {item} is the home's name. */
  yours: '{item} is yours',
  /** The same with where it stands ({place}: an address and a direction, from the city in English for now). */
  yoursAt: '{item} is yours: {place}',
  /** Said once a line is bought: its name, its {price} and the credits {left} (amounts). */
  bought: '{item} bought for {price}; {left} left',
  /** The same for a piece of furniture, with where it goes ({key} as above). */
  boughtFurniture: '{item} bought for {price}; {left} left: place it at home ({key})',
  /** Said when a line could not be bought: its name, and {why} (the why line above). */
  refused: '{item}: {why}',
  /** Said when a line the player owns is put on. */
  worn: '{item}: worn',
  /** The card's foot while a line is tried on. */
  footTrying: 'Trying on: not kept unless bought',
  /** The card's foot where a mirror camera circles the player. */
  footMirror: 'The mirror turns around you',
  /** The card's foot otherwise: what is worn is seen by every other player too. */
  footShadow: 'Your shadow and everyone else see what you wear',
  /** The button that puts the card away. */
  done: 'Done',
  /** The close button's name for a screen reader (it shows ×). */
  close: 'Close',
} as const
