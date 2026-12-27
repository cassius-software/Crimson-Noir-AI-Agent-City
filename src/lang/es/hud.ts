// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the Spanish (written for Latin America) of the `hud` lines (the English, with notes on each, is ../en/hud.ts).
 * Each line is [text, fingerprint of the English it was translated from] (../catalog.ts): a line whose English has
 * since changed is not shown until it is translated again.
 * What breaks if it is removed? Spanish (written for Latin America) would show these lines in English.
 */
import type { hud as en } from '../en/hud.ts'
import type { Translation } from '../catalog.ts'

export const hud = {
  enterVehicle: ['Subir al vehículo', '05aqrq5'],
  garage: ['Garaje', '1ia81ho'],
  browse: ['Explorar {shop}', '0c9yuup'],
  furnish: ['Amueblar {home}', '1g9rb7l'],
  forSale: ['En venta: {home}', '1kgqsho'],
  forSaleDeed: ['En venta: {home} · Nivel {level} · {free, select, yes {Gratis} other {{price, number, integer} cr}}', '09vppfy'],
  captureMouse: ['Haz clic para capturar el ratón, o arrastra para mirar', '0srvukr'],
  talkTo: ['Hablar con {name}', '10glls9'],
  talkToWhere: ['Hablar con {name}, a {metres} m {direction, select, ahead {delante} ahead-right {delante a la derecha} right {a la derecha} behind-right {detrás a la derecha} behind {detrás} behind-left {detrás a la izquierda} left {a la izquierda} ahead-left {delante a la izquierda} other {cerca}}', '0ll5sjg'],
  metres: ['{metres, number, integer} m', '0qqjq2d'],
  rec: ['REC {clock} · {frames, plural, one {# fotograma} many {# de fotogramas} other {# fotogramas}} · {source}', '0bruua7'],
  micOnDevice: ['MICRO · en el dispositivo', '199o18z'],
  ping: ['{kind, select, go {ir allí} look {mirar allí} gather {reunirse allí} other {esperar allí}} · {pick, select, point {un punto} person {persona {index}} car {coche {index}} other {poste {index}}} · {distance, number, integer} m', '0tzp6rf'],
  beacon: ['{label} · {distance, number, integer} m', '11fsfjr'],
  ghostView: ['VISTA FANTASMA · formas físicas · {key} para ocultar', '0scck4o'],
  renderOff: ['RENDERIZADO APAGADO · solo consola · {command}', '0q0j4ye'],
  heard: ['Se oyó: {text}', '0wuz7og'],
  said: ['«{text}»', '0rue249'],
  sky: ['{sky, select, clear {Despejado} twilight {Crepúsculo} other {Noche}}', '19iuig6'],
  population: ['Población', '1s4ispe'],
  vehicles: ['Vehículos', '0yib3lg'],
  waiting: ['Esperando en semáforos', '1nchfsm'],
  crossing: ['En pasos de peatones', '0rn8c0u'],
  working: ['Trabajando en interiores', '16sfolp'],
  eastWest: ['E–O', '1cdyahm'],
  northSouth: ['N–S', '1u7390v'],
  light: ['{light, select, green {verde} amber {ámbar} other {rojo}}', '05mhaha'],
  seconds: ['{n, number, integer} s', '0yj9r81'],
  quality: ['Calidad', '1kgp0hy'],
  auto: ['Auto', '0540b06'],
  firstLaw: ['Primera Ley', '0alojt5'],
  holds: ['{n, plural, one {parada} many {paradas} other {paradas}}', '1cxjzl2'],
  sensorFlips: ['Inversiones', '16a7ehv'],
  engine: ['{camera, select, yes {Entrada {fps, number, integer} Hz} other {{fps, number, integer} fps}} · {ms, number, ::.0} ms · {drawn, number, integer} dibujados · {nudges, plural, one {# ajuste de seguridad} many {# de ajustes de seguridad} other {# ajustes de seguridad}}', '13adjyo'],
  camera: ['Cámara {fps, number, integer} fps · ND {nd, number, ::.00}', '0q2qu75'],
  cameraShutter: ['Cámara {fps, number, integer} fps · obturador 1/{shutter} s · ND {nd, number, ::.00}', '1nn7tph'],
  hal: ['HAL · {detail}', '0mlhi2u'],
  headset: ['Visor · {detail}', '0hqnksz'],
  robots: ['Robots · {detail}', '0shcsx8'],
  kmh: ['km/h · {gear}', '0348o10'],
  onFoot: ['A pie', '1osyzp0'],
  travelled: ['{walked, number, ::.00} km a pie · {driven, number, ::.00} km en coche', '1nnd2gi'],
  fps: ['{fps, number, integer} fps', '0kud8vi'],
  rate: ['{camera, select, yes {{cameraFps, number, integer} fps · {fps, number, integer} Hz} other {{fps, number, integer} fps}} · {quality}{auto, select, yes { · auto} other {}}', '0laualn'],
  lawFlips: ['Primera Ley {law, number, integer} · {flips, plural, one {# inversión} many {# de inversiones} other {# inversiones}}', '149eoyg'],
  topics: ['namespace {n, plural, one {# tema} many {# de temas} other {# temas}}', '0gi1lvr'],
  limit: ['MÁXIMA', '0qdgfj5'],
  micWord: ['{word, select, opening {Abriendo micro} listening {Escuchando} speech {Te oigo} muted {Silenciado} blocked {Micro bloqueado} unavailable {Sin micro} error {Error del micro} speaking {Hablando} silent {Micro en silencio} hushed {Aún sin sonido} other {Micro apagado}}', '04jvdft'],
  micState: ['{word, select, opening {abriendo} listening {escuchando} speech {te oigo} muted {silenciado} blocked {bloqueado} unavailable {sin micro} error {error} speaking {hablando} silent {en silencio} hushed {aún sin sonido} other {apagado}}', '09w32z2'],
  micLabel: ['Micrófono: {state}. Pulsa para {does, select, mute {silenciar} other {escuchar}}. Tecla {key}.', '0hh1u4s'],
  micLabelDetail: ['Micrófono: {state} ({detail}). Pulsa para {does, select, mute {silenciar} other {escuchar}}. Tecla {key}.', '0ajld72'],
  micTold: ['Micrófono {state}', '083l97s'],
  micToldWords: ['Micrófono {state}, palabras en el dispositivo', '1lpgz4b'],
  micToldNote: ['Micrófono {state}, {note}', '11lav3c'],
  wordsOnDevice: ['palabras en el dispositivo', '0hm6a5s'],
} as const satisfies Translation<typeof en>
