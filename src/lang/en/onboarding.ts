// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the English of the first-visit card (07_Execute_Actions/onboarding/Onboarding.tsx
 * and the script it draws, onboarding/script.ts): Sloane's four questions and the last line, the answers a newcomer
 * taps, the button that walks in, the build's progress at the card's foot and the link that skips it all. Sloane
 * (they/them) is the city's concierge, talking to someone who has never used anything like this: plain words, one or
 * two short sentences, no jargon. Sloane's voice still speaks these lines in English (the card shows them in the
 * player's language, as a film keeps its voices and subtitles the rest), and only the English line is reworded by a
 * configured model. The regions' own names in a line ("The Spire", "Transit City") are names: keep them as they are.
 * What breaks if it is removed? The first-visit card would have no words in any language.
 */
export const onboarding = {
  /** Under Sloane's name at the top of the card: what Sloane is to the newcomer. */
  guide: 'your guide',
  /** The conversation so far, as a screen reader names the list of what was said. */
  saidSoFar: 'What was said so far',
  /** The field where the newcomer types the name Sloane should use; also the field's name for a screen reader. */
  yourName: 'Your name',
  /** The button beside the name field once something is typed in it: this is my name. */
  thatsMe: 'That’s me',
  /** The same button while the field is empty: go on without giving a name. */
  skipName: 'Skip',
  /** The row of answer buttons under a question, as a screen reader names it. */
  yourAnswer: 'Your answer',
  /** The newcomer's side of the conversation when they gave no name. */
  ratherNotSay: 'I’d rather not say',
  /** Sloane's first line. {concierge} is Sloane's name, kept as it is. */
  askName: 'Hi, I’m {concierge}. I’m going to build you a whole city to walk around in. While we talk, it’s already being built. First, what should I call you?',
  /** Sloane's second line, to someone who gave a name: {name} is the name they typed, kept as it is. */
  askPlace: 'Nice to meet you, {name}. Your city has five parts. Where would you like to start?',
  /** The same line to someone who gave no name (English calls them "friend"; a language may say it with no word for them). */
  askPlaceNoName: 'Nice to meet you, friend. Your city has five parts. Where would you like to start?',
  /** Sloane's third line: {about} is one sentence about the part of the city they chose (one of the *About lines below). */
  askTime: '{about} Should it be morning, sunset or night when you arrive?',
  /** Said instead of that sentence when no part was chosen. */
  goodChoice: 'Good choice.',
  /** Sloane's fourth line. */
  askSound: 'Last one. Do you want sound on?',
  /** Sloane's last line, to someone who gave a name ({name}, kept as it is). The stick is a touch screen's or a pad's. */
  ready: 'That’s everything, {name}. Your city is ready. Press the button to walk in. You can look around by dragging, and walk with the arrow keys or the stick.',
  /** The same line to someone who gave no name. */
  readyNoName: 'That’s everything, friend. Your city is ready. Press the button to walk in. You can look around by dragging, and walk with the arrow keys or the stick.',
  /** One of the five parts of the city to start in: one short word on a button. */
  downtown: 'Downtown',
  /** What Sloane says of it (also the button's tooltip). "The Spire" is a tower's name. */
  downtownAbout: 'Tall towers by the lake, and The Spire, the tallest of all.',
  /** One of the five parts: the west of the city. */
  west: 'West',
  /** What Sloane says of it. "Transit City" is a place's name. */
  westAbout: 'Quiet streets of houses, and a busy place called Transit City.',
  /** One of the five parts: the east of the city. */
  east: 'East',
  /** What Sloane says of it. */
  eastAbout: 'Houses on the cliffs, looking out over the lake.',
  /** One of the five parts: the north of the city. */
  north: 'North',
  /** What Sloane says of it. */
  northAbout: 'Wide streets up on the ridge, with towers around the stations.',
  /** One of the five parts: a deep valley crossing the city. */
  ravine: 'Ravine',
  /** What Sloane says of it. */
  ravineAbout: 'A deep green valley running right through the city.',
  /** A time of day to arrive at: one short word on a button. */
  morning: 'Morning',
  /** The button's tooltip. */
  morningAbout: 'Fresh light, long shadows.',
  /** A time of day to arrive at: the sun going down. */
  sunset: 'Sunset',
  /** The button's tooltip. */
  sunsetAbout: 'Warm golden light.',
  /** A time of day to arrive at. */
  night: 'Night',
  /** The button's tooltip. */
  nightAbout: 'Street lights and lit windows.',
  /** The answer to "Do you want sound on?": yes. One short word on a button. */
  soundOn: 'On',
  /** The button's tooltip. */
  soundOnAbout: 'You will hear the city around you.',
  /** The answer to "Do you want sound on?": no. */
  soundOff: 'Off',
  /** The button's tooltip. */
  soundOffAbout: 'Quiet. You can turn it on later.',
  /** The button at the end while the page opens the city. */
  opening: 'Opening the door…',
  /** The button at the end while the city is still being built. */
  walkInWhenReady: 'Walk in when it’s ready',
  /** The button at the end once the city is built. */
  walkIn: 'Walk in',
  /** The small heading over the build's progress, at the card's foot. */
  building: 'Building your city',
  /**
   * The build's progress under that heading: {stage} is the step it is on, in order lake, ravines, regions, streets
   * (and the bridges over the ravines), buildings, names (of the streets), ready; other: it has not started yet.
   */
  stage: '{stage, select, lake {Filling the lake…} ravines {Cutting the ravines…} regions {Drawing the five regions…} streets {Laying the streets and bridges…} buildings {Raising the towers…} names {Naming the streets…} ready {Your city is ready.} other {Getting ready…}}',
  /** The progress line when the build failed: the page opens its first, smaller city instead. */
  buildFailed: 'The city could not be built; the first one will open instead.',
  /** The link at the card's foot: skip the whole conversation and go straight in. */
  skipAll: 'I know my way around, skip this',
} as const
