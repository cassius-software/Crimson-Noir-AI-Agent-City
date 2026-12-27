// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the English of the Menu (a phone's touch Menu, TouchControls.tsx, and a pad's menu,
 * PadMenu.tsx, both drawn from 04_Connect_Hardware/menuItems.ts): the words each item shows, written in the grammar of
 * ../message.ts. Each line's note says where it shows and what its values hold, for whoever translates it.
 * What breaks if it is removed? The Menu would have no words in any language.
 */
export const menu = {
  /** The item that opens the Ring-0 console (the city's command line). One line on a button about 150 px wide. */
  console: 'Console',
  /** The item that opens the wardrobe card, where the player changes how their own character looks (body, face, hair, clothes). "Your" is the player's. */
  look: 'Your look',
  /** The item that opens the Garage: the card where the car being driven is restyled (paint, wheels, body parts). Shown at the wheel only. */
  garage: 'Garage',
  /** The item that opens the device's file picker to choose a local language model file (.gguf) for this page. */
  modelFile: 'Model file',
  /** Turns the city's clock back one hour. "h" is the symbol for hours; the minus sign is U+2212. */
  clockBack: 'Clock −1 h',
  /** Turns the city's clock forward one hour. */
  clockForward: 'Clock +1 h',
  /** Shows the physics shapes over the city (a view for builders). */
  ghost: 'Ghost view',
  /** The falling-glyph rain look over the city (never call it by any film's name). */
  rain: 'Rain mode',
  /** Opens or closes the microphone. */
  mic: 'Microphone',
  /** Enters or leaves a VR or AR headset session. */
  headset: 'Headset',
  /** High contrast for every card (flat black and white, thick focus rings). */
  contrast: 'High contrast',
  /** A switch: the panels drawn as solid dark ink instead of blurred glass over the city (saves a phone's battery). */
  solidGlass: 'Solid glass',
  /** The text size of every card, cycling 100 → 125 → 150 → 175 → 200. {size} is the percent. */
  textSize: 'Text size {size, number, integer} %',
  /** A switch: the HUD and the touch controls fade to a faint ghost of themselves while nothing needs them. */
  autoFade: 'Auto-fade',
  /** Hides or shows the heads-up display. {shown}: 'yes' while the HUD is shown (the item then hides it). */
  hud: '{shown, select, yes {Hide HUD} other {Show HUD}}',
  /** An item that is a switch, with its state. {item} is the item's own line; {on}: 'yes' when it is on. */
  state: '{item} · {on, select, yes {On} other {Off}}',
  /** The language item. {name} is the language in use, in its own words ("Français", "Auto (English)"). */
  language: 'Language · {name}',
  /** The pad menu's item that brings up the on-screen keys. */
  keyboard: 'Keyboard',
  /** What a screen reader calls the Menu, and the Menu button's name. */
  label: 'Menu',
  /**
   * Shown in the pad menu when an item needs a press the browser counts as a person's own (a file picker, a headset),
   * which a pad's button is not. {item} is the item's line.
   */
  gestureNote: "{item}: press it again with a key, a click or a tap. The browser allows it only inside a person's own press.",
  /** The pad menu's footer. {choose} and {close} are the pad's printed button names ("A", "B or Start"), drawn in bold. */
  padHint: '{choose} choose · {close} close',
} as const
