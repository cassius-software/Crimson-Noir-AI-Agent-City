// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the French of the `controls` lines (the English, with notes on each, is ../en/controls.ts).
 * Each line is [text, fingerprint of the English it was translated from] (../catalog.ts): a line whose English has
 * since changed is not shown until it is translated again.
 * What breaks if it is removed? French would show these lines in English.
 */
import type { controls as en } from '../en/controls.ts'
import type { Translation } from '../catalog.ts'

export const controls = {
  walk: ['Marcher', '09nlxdc'],
  look: ['Regarder autour', '0jddjg7'],
  run: ['Courir', '137u7vu'],
  enterCar: ['Monter en voiture', '0sew588'],
  ping: ['Signaler un lieu ou une personne', '0ifr2r1'],
  talk: ['Parler à quelqu\'un de proche', '1vnbf16'],
  mic: ['Micro activé · couper', '1nuppvw'],
  clock: ['Horloge −1 h / +1 h', '1df5e71'],
  console: ['Console Ring-0', '1q2huwb'],
  hud: ['Masquer le HUD', '1jyop6j'],
  ghost: ['Vue fantôme', '1k6oupt'],
  steer: ['Diriger', '1fy22vq'],
  accelerate: ['Accélérer', '1qb1qfk'],
  brake: ['Freiner · reculer', '1o85c23'],
  handbrake: ['Frein à main', '0bo2smr'],
  rightCar: ['Remettre la voiture sur ses roues', '0wvi5io'],
  leaveCar: ['Sortir de la voiture', '0trdcj9'],
  nearCar: ['Apparaît près d\'une voiture', '0cq8blo'],
  steerAccelerate: ['Diriger et accélérer', '0038lyk'],
  touchMenu: ['Micro, horloge, console, HUD, vue fantôme', '16ddohv'],
  padMenu: ['Menu\u00a0: console, HUD, vue fantôme, touches à l\'écran', '1aut692'],
} as const satisfies Translation<typeof en>
