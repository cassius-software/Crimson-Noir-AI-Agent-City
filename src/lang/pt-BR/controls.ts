// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the Portuguese (Brazil) of the `controls` lines (the English, with notes on each, is ../en/controls.ts).
 * Each line is [text, fingerprint of the English it was translated from] (../catalog.ts): a line whose English has
 * since changed is not shown until it is translated again.
 * What breaks if it is removed? Portuguese (Brazil) would show these lines in English.
 */
import type { controls as en } from '../en/controls.ts'
import type { Translation } from '../catalog.ts'

export const controls = {
  walk: ['Andar', '09nlxdc'],
  look: ['Olhar ao redor', '0jddjg7'],
  run: ['Correr', '137u7vu'],
  enterCar: ['Entrar num carro', '0sew588'],
  ping: ['Marcar um lugar ou uma pessoa', '0ifr2r1'],
  talk: ['Falar com alguém perto', '1vnbf16'],
  mic: ['Microfone ligado · silenciar', '1nuppvw'],
  clock: ['Relógio −1 h / +1 h', '1df5e71'],
  console: ['Console Ring-0', '1q2huwb'],
  hud: ['Ocultar o HUD', '1jyop6j'],
  ghost: ['Visão fantasma', '1k6oupt'],
  steer: ['Virar', '1fy22vq'],
  accelerate: ['Acelerar', '1qb1qfk'],
  brake: ['Frear · ré', '1o85c23'],
  handbrake: ['Freio de mão', '0bo2smr'],
  rightCar: ['Desvirar o carro', '0wvi5io'],
  leaveCar: ['Sair do carro', '0trdcj9'],
  nearCar: ['Aparece perto de um carro', '0cq8blo'],
  steerAccelerate: ['Virar e acelerar', '0038lyk'],
  touchMenu: ['Microfone, relógio, console, HUD, visão fantasma', '16ddohv'],
  padMenu: ['Menu: console, HUD, visão fantasma, teclas na tela', '1aut692'],
} as const satisfies Translation<typeof en>
