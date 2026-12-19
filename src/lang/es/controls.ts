// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the Spanish (written for Latin America) of the `controls` lines (the English, with notes on each, is ../en/controls.ts).
 * Each line is [text, fingerprint of the English it was translated from] (../catalog.ts): a line whose English has
 * since changed is not shown until it is translated again.
 * What breaks if it is removed? Spanish (written for Latin America) would show these lines in English.
 */
import type { controls as en } from '../en/controls.ts'
import type { Translation } from '../catalog.ts'

export const controls = {
  walk: ['Caminar', '09nlxdc'],
  look: ['Mirar alrededor', '0jddjg7'],
  run: ['Correr', '137u7vu'],
  enterCar: ['Subir a un auto', '0sew588'],
  ping: ['Marcar un lugar o una persona', '0ifr2r1'],
  talk: ['Hablar con alguien cerca', '1vnbf16'],
  mic: ['Micrófono activo · silenciar', '1nuppvw'],
  clock: ['Reloj −1 h / +1 h', '1df5e71'],
  console: ['Consola Ring-0', '1q2huwb'],
  hud: ['Ocultar el HUD', '1jyop6j'],
  ghost: ['Vista fantasma', '1k6oupt'],
  steer: ['Girar', '1fy22vq'],
  accelerate: ['Acelerar', '1qb1qfk'],
  brake: ['Frenar · reversa', '1o85c23'],
  handbrake: ['Freno de mano', '0bo2smr'],
  rightCar: ['Enderezar el auto', '0wvi5io'],
  leaveCar: ['Bajar del auto', '0trdcj9'],
  nearCar: ['Aparece cerca de un auto', '0cq8blo'],
  steerAccelerate: ['Girar y acelerar', '0038lyk'],
  touchMenu: ['Micrófono, reloj, consola, HUD, vista fantasma', '16ddohv'],
  padMenu: ['Menú: consola, HUD, vista fantasma, teclas en pantalla', '1aut692'],
} as const satisfies Translation<typeof en>
