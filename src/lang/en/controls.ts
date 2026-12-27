// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the English of the control hints (07_Execute_Actions/glyphs.ts controlHints): what
 * each control does, beside the key, button or touch control that does it, on the HUD's capture chip and on Sloane's
 * card (its three tips and its list of every control). The glyphs themselves (W A S D, South, L1, Stick) are what the
 * keyboard, the pad or the screen prints, and are not here. Each line is short: it sits beside its glyph in a chip.
 * What breaks if it is removed? The control hints would have no words in any language.
 */
export const controls = {
  /** Move on foot. */
  walk: 'Walk',
  /** Turn the view. */
  look: 'Look around',
  /** Move faster on foot. */
  run: 'Run',
  /** Get into a car standing near. */
  enterCar: 'Enter a car',
  /** Mark a place or a person for others to see. */
  ping: 'Ping a spot or a person',
  /** Start a conversation with the person nearest. */
  talk: 'Talk to someone near',
  /** Open the microphone, or mute it. */
  mic: 'Microphone on · mute',
  /** Move the city's clock an hour back or forward. */
  clock: 'Clock −1 h / +1 h',
  /** Open the console (Ring-0 is the console's name; keep it as it is). */
  console: 'Ring-0 console',
  /** Hide the heads-up display. */
  hud: 'Hide the HUD',
  /** See the city as a ghost (the rendering's debug view). */
  ghost: 'Ghost view',
  /** Turn a car's wheels. */
  steer: 'Steer',
  /** Drive forward. */
  accelerate: 'Accelerate',
  /** Slow down, and back up when stopped. */
  brake: 'Brake · reverse',
  /** The handbrake. */
  handbrake: 'Handbrake',
  /** Put a car that rolled back on its wheels. */
  rightCar: 'Right the car',
  /** Get out of the car. */
  leaveCar: 'Leave the car',
  /** On a touch screen: the button that enters a car shows only near one. */
  nearCar: 'Appears near a car',
  /** On a touch screen: the one stick both steers and drives. */
  steerAccelerate: 'Steer and accelerate',
  /** On a touch screen: the one Menu button holds all of these. */
  touchMenu: 'Microphone, clock, console, HUD, ghost view',
  /** On a pad: the Menu button opens a menu with these. */
  padMenu: 'Menu: console, HUD, ghost view, on-screen keys',
} as const
