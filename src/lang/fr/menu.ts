// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the French of the `menu` lines (the English, with notes on each, is ../en/menu.ts).
 * Each line is [text, fingerprint of the English it was translated from] (../catalog.ts): a line whose English has
 * since changed is not shown until it is translated again.
 * What breaks if it is removed? French would show these lines in English.
 */
import type { menu as en } from '../en/menu.ts'
import type { Translation } from '../catalog.ts'

export const menu = {
  console: ['Console', '0qbi3t6'],
  progress: ['Progression', '079u6hy'],
  garage: ['Garage', '1ia81ho'],
  modelFile: ['Fichier du modèle', '019loa0'],
  clockBack: ['Horloge −1 h', '1utlt2q'],
  clockForward: ['Horloge +1 h', '1sl59jj'],
  ghost: ['Vue fantôme', '1k6oupt'],
  rain: ['Mode pluie', '05np9za'],
  mic: ['Microphone', '1jha2qx'],
  headset: ['Casque', '1327pb5'],
  contrast: ['Contraste élevé', '1p36jm9'],
  solidGlass: ['Verre opaque', '17bov68'],
  textSize: ['Taille du texte {size, number, integer}\u00a0%', '1izel88'],
  autoFade: ['Fondu automatique', '01gcfs7'],
  hud: ['{shown, select, yes {Masquer l’ATH} other {Afficher l’ATH}}', '1pxsxds'],
  state: ['{item} · {on, select, yes {Activé} other {Désactivé}}', '0reihjf'],
  language: ['Langue · {name}', '0b7jjx7'],
  keyboard: ['Clavier', '0b1qnmc'],
  label: ['Menu', '007q5wa'],
  gestureNote: ['{item}\u00a0: appuyez de nouveau avec une touche, un clic ou un toucher. Le navigateur ne l’autorise que lorsque vous appuyez vous-même.', '0wgcr15'],
  padHint: ['{choose} choisir · {close} fermer', '19v0ibs'],
} as const satisfies Translation<typeof en>
