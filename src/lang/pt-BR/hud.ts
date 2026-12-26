// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the Portuguese (Brazil) of the `hud` lines (the English, with notes on each, is ../en/hud.ts).
 * Each line is [text, fingerprint of the English it was translated from] (../catalog.ts): a line whose English has
 * since changed is not shown until it is translated again.
 * What breaks if it is removed? Portuguese (Brazil) would show these lines in English.
 */
import type { hud as en } from '../en/hud.ts'
import type { Translation } from '../catalog.ts'

export const hud = {
  enterVehicle: ['Entrar no veículo', '05aqrq5'],
  garage: ['Garagem', '1ia81ho'],
  browse: ['Explorar {shop}', '0c9yuup'],
  furnish: ['Mobiliar {home}', '1g9rb7l'],
  forSale: ['À venda: {home}', '1kgqsho'],
  forSaleDeed: ['À venda: {home} · Nível {level} · {free, select, yes {Grátis} other {{price, number, integer} cr}}', '09vppfy'],
  captureMouse: ['Clique para capturar o mouse, ou arraste para olhar', '0srvukr'],
  talkTo: ['Falar com {name}', '10glls9'],
  talkToWhere: ['Falar com {name}, a {metres} m {direction, select, ahead {à frente} ahead-right {à frente à direita} right {à direita} behind-right {atrás à direita} behind {atrás} behind-left {atrás à esquerda} left {à esquerda} ahead-left {à frente à esquerda} other {por perto}}', '0ll5sjg'],
  metres: ['{metres, number, integer} m', '0qqjq2d'],
  rec: ['REC {clock} · {frames, plural, one {# quadro} many {# de quadros} other {# quadros}} · {source}', '0bruua7'],
  micOnDevice: ['MIC · no dispositivo', '199o18z'],
  ping: ['{kind, select, go {ir até lá} look {olhar lá} gather {reunir lá} other {esperar lá}} · {pick, select, point {um ponto} person {pessoa {index}} car {carro {index}} other {poste {index}}} · {distance, number, integer} m', '0tzp6rf'],
  beacon: ['{label} · {distance, number, integer} m', '11fsfjr'],
  ghostView: ['VISÃO FANTASMA · formas físicas · {key} para ocultar', '0scck4o'],
  renderOff: ['RENDERIZAÇÃO DESLIGADA · só console · {command}', '0q0j4ye'],
  heard: ['Ouvido: {text}', '0wuz7og'],
  said: ['“{text}”', '0rue249'],
  sky: ['{sky, select, clear {Céu limpo} twilight {Crepúsculo} other {Noite}}', '19iuig6'],
  population: ['População', '1s4ispe'],
  vehicles: ['Veículos', '0yib3lg'],
  waiting: ['Esperando no semáforo', '1nchfsm'],
  crossing: ['Nas faixas de pedestres', '0rn8c0u'],
  working: ['Trabalhando em interiores', '16sfolp'],
  eastWest: ['L–O', '1cdyahm'],
  northSouth: ['N–S', '1u7390v'],
  light: ['{light, select, green {verde} amber {amarelo} other {vermelho}}', '05mhaha'],
  seconds: ['{n, number, integer} s', '0yj9r81'],
  quality: ['Qualidade', '1kgp0hy'],
  auto: ['Auto', '0540b06'],
  firstLaw: ['Primeira Lei', '0alojt5'],
  holds: ['{n, plural, one {parada} many {paradas} other {paradas}}', '1cxjzl2'],
  sensorFlips: ['Inversões', '16a7ehv'],
  engine: ['{camera, select, yes {Entrada {fps, number, integer} Hz} other {{fps, number, integer} fps}} · {ms, number, ::.0} ms · {drawn, number, integer} desenhados · {nudges, plural, one {# ajuste de segurança} many {# de ajustes de segurança} other {# ajustes de segurança}}', '13adjyo'],
  camera: ['Câmera {fps, number, integer} fps · ND {nd, number, ::.00}', '0q2qu75'],
  cameraShutter: ['Câmera {fps, number, integer} fps · obturador 1/{shutter} s · ND {nd, number, ::.00}', '1nn7tph'],
  hal: ['HAL · {detail}', '0mlhi2u'],
  headset: ['Headset · {detail}', '0hqnksz'],
  robots: ['Robôs · {detail}', '0shcsx8'],
  kmh: ['km/h · {gear}', '0348o10'],
  onFoot: ['A pé', '1osyzp0'],
  travelled: ['{walked, number, ::.00} km a pé · {driven, number, ::.00} km dirigidos', '1nnd2gi'],
  fps: ['{fps, number, integer} fps', '0kud8vi'],
  rate: ['{camera, select, yes {{cameraFps, number, integer} fps · {fps, number, integer} Hz} other {{fps, number, integer} fps}} · {quality}{auto, select, yes { · auto} other {}}', '0laualn'],
  lawFlips: ['Primeira Lei {law, number, integer} · {flips, plural, one {# inversão} many {# de inversões} other {# inversões}}', '149eoyg'],
  topics: ['namespace {n, plural, one {# tópico} many {# de tópicos} other {# tópicos}}', '0gi1lvr'],
  limit: ['MÁXIMA', '0qdgfj5'],
  micWord: ['{word, select, opening {Abrindo mic} listening {Ouvindo} speech {Ouvindo você} muted {Silenciado} blocked {Mic bloqueado} unavailable {Sem mic} error {Erro no mic} speaking {Falando} silent {Mic em silêncio} hushed {Sem som ainda} other {Mic desligado}}', '04jvdft'],
  micState: ['{word, select, opening {abrindo} listening {ouvindo} speech {ouvindo você} muted {silenciado} blocked {bloqueado} unavailable {sem mic} error {erro} speaking {falando} silent {em silêncio} hushed {sem som ainda} other {desligado}}', '09w32z2'],
  micLabel: ['Microfone: {state}. Pressione para {does, select, mute {silenciar} other {ouvir}}. Tecla {key}.', '0hh1u4s'],
  micLabelDetail: ['Microfone: {state} ({detail}). Pressione para {does, select, mute {silenciar} other {ouvir}}. Tecla {key}.', '0ajld72'],
  micTold: ['Microfone {state}', '083l97s'],
  micToldWords: ['Microfone {state}, palavras no dispositivo', '1lpgz4b'],
  micToldNote: ['Microfone {state}, {note}', '11lav3c'],
  wordsOnDevice: ['palavras no dispositivo', '0hm6a5s'],
} as const satisfies Translation<typeof en>
