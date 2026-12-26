// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the French of the `hud` lines (the English, with notes on each, is ../en/hud.ts).
 * Each line is [text, fingerprint of the English it was translated from] (../catalog.ts): a line whose English has
 * since changed is not shown until it is translated again.
 * What breaks if it is removed? French would show these lines in English.
 */
import type { hud as en } from '../en/hud.ts'
import type { Translation } from '../catalog.ts'

export const hud = {
  enterVehicle: ['Monter dans le véhicule', '05aqrq5'],
  garage: ['Garage', '1ia81ho'],
  browse: ['Parcourir {shop}', '0c9yuup'],
  furnish: ['Meubler {home}', '1g9rb7l'],
  forSale: ['À vendre\u00a0: {home}', '1kgqsho'],
  forSaleDeed: ['À vendre\u00a0: {home} · Niveau {level} · {free, select, yes {Gratuit} other {{price, number, integer}\u00a0cr}}', '09vppfy'],
  captureMouse: ['Cliquez pour capturer la souris, ou faites glisser pour regarder', '0srvukr'],
  talkTo: ['Parler à {name}', '10glls9'],
  talkToWhere: ['Parler à {name}, à {metres}\u00a0m {direction, select, ahead {devant} ahead-right {devant à droite} right {à droite} behind-right {derrière à droite} behind {derrière} behind-left {derrière à gauche} left {à gauche} ahead-left {devant à gauche} other {à proximité}}', '0ll5sjg'],
  metres: ['{metres, number, integer}\u00a0m', '0qqjq2d'],
  rec: ['REC {clock} · {frames, plural, one {# image} many {# d’images} other {# images}} · {source}', '0bruua7'],
  micOnDevice: ['MICRO · sur l’appareil', '199o18z'],
  ping: ['{kind, select, go {aller là} look {regarder là} gather {se rassembler là} other {attendre là}} · {pick, select, point {un endroit} person {personne {index}} car {voiture {index}} other {poteau {index}}} · {distance, number, integer}\u00a0m', '0tzp6rf'],
  beacon: ['{label} · {distance, number, integer}\u00a0m', '11fsfjr'],
  ghostView: ['VUE FANTÔME · formes physiques · {key} pour masquer', '0scck4o'],
  renderOff: ['RENDU COUPÉ · console seule · {command}', '0q0j4ye'],
  heard: ['Entendu\u00a0: {text}', '0wuz7og'],
  said: ['«\u00a0{text}\u00a0»', '0rue249'],
  sky: ['{sky, select, clear {Dégagé} twilight {Crépuscule} other {Nuit}}', '19iuig6'],
  population: ['Population', '1s4ispe'],
  vehicles: ['Véhicules', '0yib3lg'],
  waiting: ['En attente aux feux', '1nchfsm'],
  crossing: ['Sur les passages piétons', '0rn8c0u'],
  working: ['Au travail à l’intérieur', '16sfolp'],
  eastWest: ['E–O', '1cdyahm'],
  northSouth: ['N–S', '1u7390v'],
  light: ['{light, select, green {vert} amber {orange} other {rouge}}', '05mhaha'],
  seconds: ['{n, number, integer}\u00a0s', '0yj9r81'],
  quality: ['Qualité', '1kgp0hy'],
  auto: ['Auto', '0540b06'],
  firstLaw: ['Première Loi', '0alojt5'],
  holds: ['{n, plural, one {arrêt} many {arrêts} other {arrêts}}', '1cxjzl2'],
  sensorFlips: ['Inversions', '16a7ehv'],
  engine: ['{camera, select, yes {Entrée {fps, number, integer}\u00a0Hz} other {{fps, number, integer}\u00a0i/s}} · {ms, number, ::.0}\u00a0ms · {drawn, number, integer} affichés · {nudges, plural, one {# correction de sécurité} many {# de corrections de sécurité} other {# corrections de sécurité}}', '13adjyo'],
  camera: ['Caméra {fps, number, integer}\u00a0i/s · ND {nd, number, ::.00}', '0q2qu75'],
  cameraShutter: ['Caméra {fps, number, integer}\u00a0i/s · obturateur 1/{shutter}\u00a0s · ND {nd, number, ::.00}', '1nn7tph'],
  hal: ['HAL · {detail}', '0mlhi2u'],
  headset: ['Casque · {detail}', '0hqnksz'],
  robots: ['Robots · {detail}', '0shcsx8'],
  kmh: ['km/h · {gear}', '0348o10'],
  onFoot: ['À pied', '1osyzp0'],
  travelled: ['{walked, number, ::.00}\u00a0km à pied · {driven, number, ::.00}\u00a0km en voiture', '1nnd2gi'],
  fps: ['{fps, number, integer}\u00a0i/s', '0kud8vi'],
  rate: ['{camera, select, yes {{cameraFps, number, integer}\u00a0i/s · {fps, number, integer}\u00a0Hz} other {{fps, number, integer}\u00a0i/s}} · {quality}{auto, select, yes { · auto} other {}}', '0laualn'],
  lawFlips: ['Première Loi {law, number, integer} · {flips, plural, one {# inversion} many {# d’inversions} other {# inversions}}', '149eoyg'],
  topics: ['namespace {n, plural, one {# sujet} many {# de sujets} other {# sujets}}', '0gi1lvr'],
  limit: ['MAXIMUM', '0qdgfj5'],
  micWord: ['{word, select, opening {Ouverture du micro} listening {À l’écoute} speech {Je vous entends} muted {Muet} blocked {Micro bloqué} unavailable {Pas de micro} error {Erreur du micro} speaking {Parole en cours} silent {Micro silencieux} hushed {Pas encore de son} other {Micro éteint}}', '04jvdft'],
  micState: ['{word, select, opening {ouverture} listening {à l’écoute} speech {je vous entends} muted {muet} blocked {bloqué} unavailable {pas de micro} error {erreur} speaking {parole en cours} silent {silencieux} hushed {pas encore de son} other {éteint}}', '09w32z2'],
  micLabel: ['Microphone\u00a0: {state}. Appuyez pour {does, select, mute {couper} other {écouter}}. Touche {key}.', '0hh1u4s'],
  micLabelDetail: ['Microphone\u00a0: {state} ({detail}). Appuyez pour {does, select, mute {couper} other {écouter}}. Touche {key}.', '0ajld72'],
  micTold: ['Microphone\u00a0: {state}', '083l97s'],
  micToldWords: ['Microphone\u00a0: {state}, mots lus sur l’appareil', '1lpgz4b'],
  micToldNote: ['Microphone\u00a0: {state}, {note}', '11lav3c'],
  wordsOnDevice: ['mots lus sur l’appareil', '0hm6a5s'],
} as const satisfies Translation<typeof en>
