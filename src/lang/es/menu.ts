// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the Spanish (written for Latin America) of the `menu` lines (the English, with notes on each, is ../en/menu.ts).
 * Each line is [text, fingerprint of the English it was translated from] (../catalog.ts): a line whose English has
 * since changed is not shown until it is translated again.
 * What breaks if it is removed? Spanish (written for Latin America) would show these lines in English.
 */
import type { menu as en } from '../en/menu.ts'
import type { Translation } from '../catalog.ts'

export const menu = {
  console: ['Consola', '0qbi3t6'],
  progress: ['Progreso', '079u6hy'],
  garage: ['Garaje', '1ia81ho'],
  modelFile: ['Archivo del modelo', '019loa0'],
  clockBack: ['Reloj −1 h', '1utlt2q'],
  clockForward: ['Reloj +1 h', '1sl59jj'],
  ghost: ['Vista fantasma', '1k6oupt'],
  rain: ['Modo lluvia', '05np9za'],
  mic: ['Micrófono', '1jha2qx'],
  headset: ['Visor', '1327pb5'],
  contrast: ['Alto contraste', '1p36jm9'],
  solidGlass: ['Vidrio opaco', '17bov68'],
  textSize: ['Tamaño del texto {size, number, integer}\u00a0%', '1izel88'],
  autoFade: ['Atenuación automática', '01gcfs7'],
  hud: ['{shown, select, yes {Ocultar HUD} other {Mostrar HUD}}', '1pxsxds'],
  state: ['{item} · {on, select, yes {Activado} other {Desactivado}}', '0reihjf'],
  language: ['Idioma · {name}', '0b7jjx7'],
  keyboard: ['Teclado', '0b1qnmc'],
  label: ['Menú', '007q5wa'],
  gestureNote: ['{item}: selecciona de nuevo con una tecla, un clic o un toque. El navegador solo lo permite cuando lo haces directamente.', '0wgcr15'],
  padHint: ['{choose} elegir · {close} cerrar', '19v0ibs'],
} as const satisfies Translation<typeof en>
