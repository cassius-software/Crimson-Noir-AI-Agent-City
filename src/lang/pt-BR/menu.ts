// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the Portuguese (Brazil) of the `menu` lines (the English, with notes on each, is ../en/menu.ts).
 * Each line is [text, fingerprint of the English it was translated from] (../catalog.ts): a line whose English has
 * since changed is not shown until it is translated again.
 * What breaks if it is removed? Portuguese (Brazil) would show these lines in English.
 */
import type { menu as en } from '../en/menu.ts'
import type { Translation } from '../catalog.ts'

export const menu = {
  console: ['Console', '0qbi3t6'],
  progress: ['Progresso', '079u6hy'],
  garage: ['Garagem', '1ia81ho'],
  modelFile: ['Arquivo do modelo', '019loa0'],
  clockBack: ['Relógio −1 h', '1utlt2q'],
  clockForward: ['Relógio +1 h', '1sl59jj'],
  ghost: ['Visão fantasma', '1k6oupt'],
  rain: ['Modo chuva', '05np9za'],
  mic: ['Microfone', '1jha2qx'],
  headset: ['Headset', '1327pb5'],
  contrast: ['Alto contraste', '1p36jm9'],
  solidGlass: ['Vidro opaco', '17bov68'],
  textSize: ['Tamanho do texto {size, number, integer}%', '1izel88'],
  autoFade: ['Esmaecimento automático', '01gcfs7'],
  hud: ['{shown, select, yes {Ocultar HUD} other {Mostrar HUD}}', '1pxsxds'],
  state: ['{item} · {on, select, yes {Ativado} other {Desativado}}', '0reihjf'],
  language: ['Idioma · {name}', '0b7jjx7'],
  keyboard: ['Teclado', '0b1qnmc'],
  label: ['Menu', '007q5wa'],
  gestureNote: ['{item}: selecione de novo com uma tecla, um clique ou um toque. O navegador só permite isso a partir de uma ação direta sua.', '0wgcr15'],
  padHint: ['{choose} escolher · {close} fechar', '19v0ibs'],
} as const satisfies Translation<typeof en>
