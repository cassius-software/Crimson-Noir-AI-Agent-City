// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the German of the `hud` lines (the English, with notes on each, is ../en/hud.ts).
 * Each line is [text, fingerprint of the English it was translated from] (../catalog.ts): a line whose English has
 * since changed is not shown until it is translated again.
 * What breaks if it is removed? German would show these lines in English.
 */
import type { hud as en } from '../en/hud.ts'
import type { Translation } from '../catalog.ts'

export const hud = {
  enterVehicle: ['Einsteigen', '05aqrq5'],
  garage: ['Garage', '1ia81ho'],
  browse: ['{shop} ansehen', '0c9yuup'],
  furnish: ['{home} einrichten', '1g9rb7l'],
  forSale: ['Zu verkaufen: {home}', '1kgqsho'],
  forSaleDeed: ['Zu verkaufen: {home} · Stufe {level} · {free, select, yes {Kostenlos} other {{price, number, integer} cr}}', '09vppfy'],
  captureMouse: ['Klicken, um die Maus zu fangen, oder ziehen, um sich umzusehen', '0srvukr'],
  talkTo: ['Mit {name} sprechen', '10glls9'],
  talkToWhere: ['Mit {name} sprechen, {metres} m {direction, select, ahead {voraus} ahead-right {rechts voraus} right {rechts} behind-right {rechts hinten} behind {hinten} behind-left {links hinten} left {links} ahead-left {links voraus} other {in der Nähe}}', '0ll5sjg'],
  metres: ['{metres, number, integer} m', '0qqjq2d'],
  rec: ['REC {clock} · {frames, plural, one {# Bild} other {# Bilder}} · {source}', '0bruua7'],
  micOnDevice: ['MIKRO · auf dem Gerät', '199o18z'],
  ping: ['{kind, select, go {dorthin gehen} look {dorthin schauen} gather {dort sammeln} other {dort warten}} · {pick, select, point {eine Stelle} person {Person {index}} car {Auto {index}} other {Mast {index}}} · {distance, number, integer} m', '0tzp6rf'],
  beacon: ['{label} · {distance, number, integer} m', '11fsfjr'],
  ghostView: ['GEISTERANSICHT · Physikformen · {key} zum Ausblenden', '0scck4o'],
  renderOff: ['RENDERN AUS · nur Konsole · {command}', '0q0j4ye'],
  heard: ['Gehört: {text}', '0wuz7og'],
  said: ['„{text}“', '0rue249'],
  sky: ['{sky, select, clear {Klar} twilight {Dämmerung} other {Nacht}}', '19iuig6'],
  population: ['Bevölkerung', '1s4ispe'],
  vehicles: ['Fahrzeuge', '0yib3lg'],
  waiting: ['Warten an Ampeln', '1nchfsm'],
  crossing: ['Auf Zebrastreifen', '0rn8c0u'],
  working: ['Bei der Arbeit drinnen', '16sfolp'],
  eastWest: ['O–W', '1cdyahm'],
  northSouth: ['N–S', '1u7390v'],
  light: ['{light, select, green {grün} amber {gelb} other {rot}}', '05mhaha'],
  seconds: ['{n, number, integer} s', '0yj9r81'],
  quality: ['Qualität', '1kgp0hy'],
  auto: ['Auto', '0540b06'],
  firstLaw: ['Erstes Gesetz', '0alojt5'],
  holds: ['{n, plural, one {Stopp} other {Stopps}}', '1cxjzl2'],
  sensorFlips: ['Kippfehler', '16a7ehv'],
  engine: ['{camera, select, yes {Eingabe {fps, number, integer} Hz} other {{fps, number, integer} fps}} · {ms, number, ::.0} ms · {drawn, number, integer} gezeichnet · {nudges, plural, one {# Sicherheitseingriff} other {# Sicherheitseingriffe}}', '13adjyo'],
  camera: ['Kamera {fps, number, integer} fps · ND {nd, number, ::.00}', '0q2qu75'],
  cameraShutter: ['Kamera {fps, number, integer} fps · Verschluss 1/{shutter} s · ND {nd, number, ::.00}', '1nn7tph'],
  hal: ['HAL · {detail}', '0mlhi2u'],
  headset: ['Headset · {detail}', '0hqnksz'],
  robots: ['Roboter · {detail}', '0shcsx8'],
  kmh: ['km/h · {gear}', '0348o10'],
  onFoot: ['Zu Fuß', '1osyzp0'],
  travelled: ['{walked, number, ::.00} km gelaufen · {driven, number, ::.00} km gefahren', '1nnd2gi'],
  fps: ['{fps, number, integer} fps', '0kud8vi'],
  rate: ['{camera, select, yes {{cameraFps, number, integer} fps · {fps, number, integer} Hz} other {{fps, number, integer} fps}} · {quality}{auto, select, yes { · auto} other {}}', '0laualn'],
  lawFlips: ['Erstes Gesetz {law, number, integer} · {flips, plural, one {# Wechsel} other {# Wechsel}}', '149eoyg'],
  topics: ['namespace {n, plural, one {# Thema} other {# Themen}}', '0gi1lvr'],
  limit: ['MAXIMAL', '0qdgfj5'],
  micWord: ['{word, select, opening {Mikro öffnet} listening {Hört zu} speech {Sprache erkannt} muted {Stumm} blocked {Mikro blockiert} unavailable {Kein Mikro} error {Mikrofehler} speaking {Spricht} silent {Mikro still} hushed {Noch kein Ton} other {Mikro aus}}', '04jvdft'],
  micState: ['{word, select, opening {öffnet} listening {hört zu} speech {Sprache erkannt} muted {stumm} blocked {blockiert} unavailable {kein Mikro} error {Fehler} speaking {spricht} silent {still} hushed {noch kein Ton} other {aus}}', '09w32z2'],
  micLabel: ['Mikrofon: {state}. Drücken zum {does, select, mute {Stummschalten} other {Zuhören}}. Taste {key}.', '0hh1u4s'],
  micLabelDetail: ['Mikrofon: {state} ({detail}). Drücken zum {does, select, mute {Stummschalten} other {Zuhören}}. Taste {key}.', '0ajld72'],
  micTold: ['Mikrofon {state}', '083l97s'],
  micToldWords: ['Mikrofon {state}, Wörter auf dem Gerät', '1lpgz4b'],
  micToldNote: ['Mikrofon {state}, {note}', '11lav3c'],
  wordsOnDevice: ['Wörter auf dem Gerät', '0hm6a5s'],
} as const satisfies Translation<typeof en>
