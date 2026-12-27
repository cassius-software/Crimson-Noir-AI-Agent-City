// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the German of the `controls` lines (the English, with notes on each, is ../en/controls.ts).
 * Each line is [text, fingerprint of the English it was translated from] (../catalog.ts): a line whose English has
 * since changed is not shown until it is translated again.
 * What breaks if it is removed? German would show these lines in English.
 */
import type { controls as en } from '../en/controls.ts'
import type { Translation } from '../catalog.ts'

export const controls = {
  walk: ['Gehen', '09nlxdc'],
  look: ['Umsehen', '0jddjg7'],
  run: ['Rennen', '137u7vu'],
  enterCar: ['In ein Auto steigen', '0sew588'],
  ping: ['Einen Ort oder eine Person markieren', '0ifr2r1'],
  talk: ['Mit jemandem in der Nähe sprechen', '1vnbf16'],
  mic: ['Mikrofon an · stumm', '1nuppvw'],
  clock: ['Uhr −1 h / +1 h', '1df5e71'],
  console: ['Ring-0-Konsole', '1q2huwb'],
  hud: ['HUD ausblenden', '1jyop6j'],
  ghost: ['Geisteransicht', '1k6oupt'],
  steer: ['Lenken', '1fy22vq'],
  accelerate: ['Gas geben', '1qb1qfk'],
  brake: ['Bremsen · rückwärts', '1o85c23'],
  handbrake: ['Handbremse', '0bo2smr'],
  rightCar: ['Auto aufrichten', '0wvi5io'],
  leaveCar: ['Aus dem Auto steigen', '0trdcj9'],
  nearCar: ['Erscheint in der Nähe eines Autos', '0cq8blo'],
  steerAccelerate: ['Lenken und Gas geben', '0038lyk'],
  touchMenu: ['Mikrofon, Uhr, Konsole, HUD, Geisteransicht', '16ddohv'],
  padMenu: ['Menü: Konsole, HUD, Geisteransicht, Bildschirmtasten', '1aut692'],
} as const satisfies Translation<typeof en>
