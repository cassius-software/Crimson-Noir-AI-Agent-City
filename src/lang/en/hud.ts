// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the English of the heads-up display's own words (07_Execute_Actions/Hud.tsx): the
 * chips at the foot of the screen, the panels at its top, the microphone's pill and what a screen reader is told of
 * it, written in the grammar of ../message.ts. Each line's note says where it shows and what its values hold. Words
 * the city hands the HUD ready made (a district's name, a toast, a caption, Sloane's team line) are not here: they
 * come from the city in English for now. The microphone's words must say what 04_Connect_Hardware/microphone.ts says
 * (the console shows its words in English): a test holds the two to the letter.
 * What breaks if it is removed? The HUD would have no words in any language.
 */
export const hud = {
  /** A chip by a parked car's door, after the key's symbol: get in. */
  enterVehicle: 'Enter vehicle',
  /**
   * A button at the wheel of a car that stands still, after the key's symbol where there is one: opens the Garage, the
   * card where the car is restyled (paint, wheels, body parts). The same word as the Menu's item (menu.ts garage).
   */
  garage: 'Garage',
  /** A button inside a shop: opens its catalogue. {shop} is the shop's name, drawn bold. */
  browse: 'Browse {shop}',
  /** A button inside the player's own home: opens its furnishing view. {home} is the home's name, drawn bold. */
  furnish: 'Furnish {home}',
  /** A button inside a home that is on sale: opens its deed. {home} is the home's name, drawn bold. */
  forSale: 'For sale: {home}',
  /**
   * The same, with the deed's terms: {level} is the operator's level it needs; {free} is 'yes' when it costs
   * nothing, else {price} is its price in civic credits ("cr" is the credits' symbol, as the store card writes it).
   */
  forSaleDeed: 'For sale: {home} · Level {level} · {free, select, yes {Free} other {{price, number, integer} cr}}',
  /** A desktop chip before the player first moves: a click captures the mouse for looking around. */
  captureMouse: 'Click to capture the mouse, or drag to look',
  /** A button by someone the player can talk to: opens the conversation. {name} is their name, drawn bold. */
  talkTo: 'Talk to {name}',
  /**
   * The same button's name for a screen reader, with where they stand: {metres} away (whole metres; "m" is the
   * symbol), and {direction} one of eight words from the player's view: ahead, ahead-right, right, behind-right,
   * behind, behind-left, left, ahead-left (any other: nearby).
   */
  talkToWhere: 'Talk to {name}, {metres} m {direction, select, ahead {ahead} ahead-right {ahead right} right {right} behind-right {behind right} behind {behind} behind-left {behind left} left {left} ahead-left {ahead left} other {nearby}}',
  /** A distance in whole metres, small, after an arrow or a name ("m" is the symbol). */
  metres: '{metres, number, integer} m',
  /**
   * The recorder's chip while it records: REC (the recording mark, as a camera shows it), the time so far (mm:ss),
   * the frames captured, and {source}, what it records (a word the city gives).
   */
  rec: 'REC {clock} · {frames, plural, one {# frame} other {# frames}} · {source}',
  /** Beside a dot while the microphone listens and words are read on this device, not sent anywhere. */
  micOnDevice: 'MIC · on-device',
  /**
   * A marker a player put on the world: what it asks ({kind}: go, look, gather, wait), what it landed on ({pick}:
   * point for a spot on the ground, else a person, car or pole with its number {index}), and how far it is.
   */
  ping: '{kind, select, go {go there} look {look there} gather {gather there} other {wait there}} · {pick, select, point {a spot} person {person {index}} car {car {index}} other {pole {index}}} · {distance, number, integer} m',
  /** The first walk's marker: {label} is where it sends the visitor (a word the city gives), and how far it is. */
  beacon: '{label} · {distance, number, integer} m',
  /** The ghost view's chip: the physics shapes are drawn over the city. {key} is the key that hides them (G). Capitals as a status mark. */
  ghostView: 'GHOST VIEW · physics shapes · {key} to hide',
  /** The chip when the city is not drawn: only the console runs. {command} is what to type there to draw again (keep it as it is). */
  renderOff: 'RENDER OFF · console only · {command}',
  /** Told to a screen reader once per sentence the microphone understood. {text} is the sentence. */
  heard: 'Heard: {text}',
  /** A sentence the microphone understood, shown in quotation marks beside the microphone. */
  said: '“{text}”',
  /** The sky under the clock. {sky}: clear (day), twilight, night. */
  sky: '{sky, select, clear {Clear} twilight {Twilight} other {Night}}',
  /** The top panel's counts, each a label over a number: people walking the city. */
  population: 'Population',
  /** Cars on the streets. */
  vehicles: 'Vehicles',
  /** People waiting at a red light to cross. */
  waiting: 'Waiting at lights',
  /** People crossing on a crosswalk now. */
  crossing: 'On crosswalks',
  /** People at a workstation inside a building. */
  working: 'At work indoors',
  /** The traffic signals' two directions, as short as a compass: east–west, north–south (the dash is U+2013). */
  eastWest: 'E–W',
  northSouth: 'N–S',
  /** A signal's colour, for a screen reader beside its dot. {light}: green, amber, red. */
  light: '{light, select, green {green} amber {amber} other {red}}',
  /** Seconds until the signals change, very short: "12s". */
  seconds: '{n, number, integer}s',
  /** Labels over three small readings: the drawing quality tier (its name comes from the city: Lite, Medium ...). */
  quality: 'Quality',
  /** A small badge by the quality's name: the page chooses the tier itself. Drawn in capitals. */
  auto: 'Auto',
  /**
   * The crowd's First Law (no one may harm a person) and how often it held a step back. The three labels of this row
   * share 15 rem with the readings under them: keep each short (a word of about 10 letters at most).
   */
  firstLaw: 'First Law',
  /** After that count, smaller: the steps it stopped. {n} is the count, shown before it, for the plural form only. */
  holds: '{n, plural, one {hold} other {holds}}',
  /** How often the sensors' readings flipped and were caught. */
  sensorFlips: 'Sensor flips',
  /**
   * The engine's line: frames a second ({camera} 'yes' when the cinema camera runs, and then {fps} is how often the
   * input is read, in Hz), milliseconds a frame, things drawn, and how often the crowd's safety stepped in.
   */
  engine: '{camera, select, yes {Input {fps, number, integer} Hz} other {{fps, number, integer} fps}} · {ms, number, ::.0} ms · {drawn, number, integer} drawn · {nudges, plural, one {# safety nudge} other {# safety nudges}}',
  /** The cinema camera's line: frames a second and the ND filter's optical density (two decimals). */
  camera: 'Camera {fps, number, integer} fps · ND {nd, number, ::.00}',
  /** The same while its shutter runs: {shutter} is the shutter's denominator ("1/48 s"). */
  cameraShutter: 'Camera {fps, number, integer} fps · 1/{shutter} s shutter · ND {nd, number, ::.00}',
  /** A device line: the hardware layer's state (HAL is a name; {detail} comes from the device in English). */
  hal: 'HAL · {detail}',
  /** A device line: the VR or AR headset's state. */
  headset: 'Headset · {detail}',
  /** A device line: the robots paired with the city. */
  robots: 'Robots · {detail}',
  /** Under the speed while driving: kilometres an hour, and the gear ({gear}: a letter and number such as D2). */
  kmh: 'km/h · {gear}',
  /** The speed panel's title while walking. */
  onFoot: 'On foot',
  /** Under it: kilometres walked and driven, two decimals. */
  travelled: '{walked, number, ::.00} km walked · {driven, number, ::.00} km driven',
  /** Frames a second, very short, under the clock on a phone. */
  fps: '{fps, number, integer} fps',
  /**
   * A phone's short readout: frames a second (with the camera: the picture's and the input's rate), the quality
   * tier's name ({quality}), and "auto" when the page chooses it ({auto} 'yes').
   */
  rate: '{camera, select, yes {{cameraFps, number, integer} fps · {fps, number, integer} Hz} other {{fps, number, integer} fps}} · {quality}{auto, select, yes { · auto} other {}}',
  /** A phone's short readout: the First Law's count and the sensor flips. */
  lawFlips: 'First Law {law, number, integer} · {flips, plural, one {# flip} other {# flips}}',
  /** How many topics the city's message bus keeps ("namespace" is the bus's name in the console). */
  topics: 'namespace {n, plural, one {# topic} other {# topics}}',
  /** The word over the number on the speed-limit sign, in capitals, very small. */
  limit: 'MAXIMUM',
  /**
   * The microphone pill's word. {word}: off, opening, listening, speech (it hears the player), muted, blocked (the
   * browser refused), unavailable (no microphone), error, speaking (Sloane speaks over it), silent (nothing arrives),
   * hushed (only silence so far).
   */
  micWord: '{word, select, opening {Mic opening} listening {Listening} speech {Hearing you} muted {Muted} blocked {Mic blocked} unavailable {No mic} error {Mic error} speaking {Speaking} silent {Mic silent} hushed {No sound yet} other {Mic off}}',
  /** The same state inside a sentence a screen reader says ("Microphone: listening."). {word} as above. */
  micState: '{word, select, opening {opening} listening {listening} speech {hearing you} muted {muted} blocked {blocked} unavailable {no mic} error {error} speaking {speaking} silent {silent} hushed {no sound yet} other {off}}',
  /**
   * The pill's name for a screen reader: the state ({state}, the line above), what a press does ({does}: mute or
   * listen) and its key ({key}, a key's name such as V).
   */
  micLabel: 'Microphone: {state}. Press to {does, select, mute {mute} other {listen}}. Key {key}.',
  /** The same with why it failed or is quiet ({detail}, from the microphone, in English for now). */
  micLabelDetail: 'Microphone: {state} ({detail}). Press to {does, select, mute {mute} other {listen}}. Key {key}.',
  /** Told to a screen reader when the microphone's state changes. {state} is the micState line. */
  micTold: 'Microphone {state}',
  /** The same while the words it hears are read on this device. */
  micToldWords: 'Microphone {state}, words on-device',
  /** The same with where the page's own word reader stands ({note}, from the microphone: "words 40%", "no words"). */
  micToldNote: 'Microphone {state}, {note}',
  /** Beside the pill's meter while the words it hears are read on this device, not sent anywhere. */
  wordsOnDevice: 'words on-device',
} as const
