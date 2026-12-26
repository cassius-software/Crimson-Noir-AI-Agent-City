// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the German of the `menu` lines (the English, with notes on each, is ../en/menu.ts).
 * Each line is [text, fingerprint of the English it was translated from] (../catalog.ts): a line whose English has
 * since changed is not shown until it is translated again.
 * What breaks if it is removed? German would show these lines in English.
 */
import type { menu as en } from '../en/menu.ts'
import type { Translation } from '../catalog.ts'

export const menu = {
  console: ['Konsole', '0qbi3t6'],
  progress: ['Fortschritt', '079u6hy'],
  garage: ['Garage', '1ia81ho'],
  modelFile: ['Modelldatei', '019loa0'],
  clockBack: ['Uhrzeit −1 h', '1utlt2q'],
  clockForward: ['Uhrzeit +1 h', '1sl59jj'],
  ghost: ['Geisteransicht', '1k6oupt'],
  rain: ['Regenmodus', '05np9za'],
  mic: ['Mikrofon', '1jha2qx'],
  headset: ['Headset', '1327pb5'],
  contrast: ['Hoher Kontrast', '1p36jm9'],
  solidGlass: ['Deckendes Glas', '17bov68'],
  textSize: ['Textgröße {size, number, integer}\u00a0%', '1izel88'],
  autoFade: ['Automatisch ausblenden', '01gcfs7'],
  hud: ['{shown, select, yes {HUD ausblenden} other {HUD einblenden}}', '1pxsxds'],
  state: ['{item} · {on, select, yes {An} other {Aus}}', '0reihjf'],
  language: ['Sprache · {name}', '0b7jjx7'],
  keyboard: ['Tastatur', '0b1qnmc'],
  label: ['Menü', '007q5wa'],
  gestureNote: ['{item}: Erneut mit einer Taste, einem Klick oder durch Tippen auswählen. Der Browser erlaubt das nur bei einer direkten Eingabe.', '0wgcr15'],
  padHint: ['{choose} auswählen · {close} schließen', '19v0ibs'],
} as const satisfies Translation<typeof en>
