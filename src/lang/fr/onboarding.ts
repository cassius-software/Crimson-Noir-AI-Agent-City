// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the French of the `onboarding` lines (the English, with notes on each, is ../en/onboarding.ts).
 * Each line is [text, fingerprint of the English it was translated from] (../catalog.ts): a line whose English has
 * since changed is not shown until it is translated again.
 * What breaks if it is removed? French would show these lines in English.
 */
import type { onboarding as en } from '../en/onboarding.ts'
import type { Translation } from '../catalog.ts'

export const onboarding = {
  guide: ['votre guide', '1ipqd0m'],
  saidSoFar: ['Ce qui a été dit jusqu’ici', '1muhkly'],
  yourName: ['Votre nom', '0g3lfb1'],
  thatsMe: ['C’est moi', '0tpbv6a'],
  skipName: ['Passer', '1hpqu3m'],
  yourAnswer: ['Votre réponse', '0978jqg'],
  ratherNotSay: ['Je préfère ne pas le dire', '1c4c92r'],
  askName: ['Bonjour, je suis {concierge}. Je vais vous construire toute une ville à parcourir. Pendant que nous parlons, elle se construit déjà. Pour commencer, comment dois-je vous appeler\u00a0?', '0k6gtrr'],
  askPlace: ['Un plaisir de vous rencontrer, {name}. Votre ville compte cinq quartiers. Par où voulez-vous commencer\u00a0?', '0asgpf8'],
  askPlaceNoName: ['Un plaisir de vous rencontrer. Votre ville compte cinq quartiers. Par où voulez-vous commencer\u00a0?', '1mivoh9'],
  askTime: ['{about} Vous préférez arriver le matin, au coucher du soleil ou la nuit\u00a0?', '1s893c7'],
  goodChoice: ['Bon choix.', '1gx03nr'],
  askSound: ['Dernière question. Voulez-vous le son\u00a0?', '04vcnn8'],
  ready: ['C’est tout, {name}. Votre ville est prête. Appuyez sur le bouton pour entrer. Vous pouvez regarder autour de vous en faisant glisser, et marcher avec les flèches du clavier ou le stick.', '0rcohvj'],
  readyNoName: ['C’est tout. Votre ville est prête. Appuyez sur le bouton pour entrer. Vous pouvez regarder autour de vous en faisant glisser, et marcher avec les flèches du clavier ou le stick.', '1mxh74y'],
  downtown: ['Centre-ville', '0w9ijxx'],
  downtownAbout: ['De hautes tours au bord du lac, et The Spire, la plus haute de toutes.', '1dm9kig'],
  west: ['Ouest', '0tpmvgu'],
  westAbout: ['Des rues calmes bordées de maisons, et un lieu animé appelé Transit City.', '0gfgf82'],
  east: ['Est', '0smtv8c'],
  eastAbout: ['Des maisons sur les falaises, avec vue sur le lac.', '0yxtlgg'],
  north: ['Nord', '0soinj8'],
  northAbout: ['De larges rues sur la crête, avec des tours autour des gares.', '0vdlrit'],
  ravine: ['Ravin', '0mji5gs'],
  ravineAbout: ['Une vallée verte et profonde qui traverse toute la ville.', '13oyq5s'],
  morning: ['Matin', '00sqaxb'],
  morningAbout: ['Lumière fraîche, ombres longues.', '1ake1da'],
  sunset: ['Coucher du soleil', '0r387c7'],
  sunsetAbout: ['Une lumière chaude et dorée.', '1xcojjx'],
  night: ['Nuit', '130fke9'],
  nightAbout: ['Réverbères et fenêtres éclairées.', '163j30c'],
  soundOn: ['Oui', '0qvtz3k'],
  soundOnAbout: ['Vous entendrez la ville autour de vous.', '04ja8ce'],
  soundOff: ['Non', '03tlu3u'],
  soundOffAbout: ['Le calme. Vous pourrez l’activer plus tard.', '1ghz89h'],
  opening: ['Ouverture de la porte…', '1v6q466'],
  walkInWhenReady: ['Entrer dès qu’elle est prête', '1fgg0dh'],
  walkIn: ['Entrer', '1w0ulv3'],
  building: ['Construction de votre ville', '1qvb3cr'],
  stage: ['{stage, select, lake {Le lac se remplit…} ravines {Les ravins se creusent…} regions {Les cinq quartiers se dessinent…} streets {Les rues et les ponts se posent…} buildings {Les tours s’élèvent…} names {Les rues reçoivent leur nom…} ready {Votre ville est prête.} other {Préparation…}}', '0trqkqs'],
  buildFailed: ['La ville n’a pas pu être construite\u00a0; la première s’ouvrira à la place.', '1m148m8'],
  skipAll: ['Je connais les lieux, passer cette étape', '1p2k1xa'],
} as const satisfies Translation<typeof en>
