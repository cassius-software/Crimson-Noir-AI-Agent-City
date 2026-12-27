// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the German of the `onboarding` lines (the English, with notes on each, is ../en/onboarding.ts).
 * Each line is [text, fingerprint of the English it was translated from] (../catalog.ts): a line whose English has
 * since changed is not shown until it is translated again.
 * What breaks if it is removed? German would show these lines in English.
 */
import type { onboarding as en } from '../en/onboarding.ts'
import type { Translation } from '../catalog.ts'

export const onboarding = {
  guide: ['deine Begleitung', '1ipqd0m'],
  saidSoFar: ['Bisher Gesagtes', '1muhkly'],
  yourName: ['Dein Name', '0g3lfb1'],
  thatsMe: ['Das bin ich', '0tpbv6a'],
  skipName: ['Überspringen', '1hpqu3m'],
  yourAnswer: ['Deine Antwort', '0978jqg'],
  ratherNotSay: ['Das sage ich lieber nicht', '1c4c92r'],
  askName: ['Hallo, ich bin {concierge}. Ich baue dir eine ganze Stadt, durch die du laufen kannst. Während wir reden, entsteht sie schon. Zuerst: Wie soll ich dich nennen?', '0k6gtrr'],
  askPlace: ['Schön, dich kennenzulernen, {name}. Deine Stadt hat fünf Teile. Wo möchtest du anfangen?', '0asgpf8'],
  askPlaceNoName: ['Schön, dich kennenzulernen. Deine Stadt hat fünf Teile. Wo möchtest du anfangen?', '1mivoh9'],
  askTime: ['{about} Möchtest du morgens, bei Sonnenuntergang oder nachts ankommen?', '1s893c7'],
  goodChoice: ['Gute Wahl.', '1gx03nr'],
  askSound: ['Letzte Frage. Möchtest du Ton?', '04vcnn8'],
  ready: ['Das war’s, {name}. Deine Stadt ist fertig. Drück den Knopf, um hineinzugehen. Du kannst dich durch Ziehen umsehen und mit den Pfeiltasten oder dem Stick laufen.', '0rcohvj'],
  readyNoName: ['Das war’s. Deine Stadt ist fertig. Drück den Knopf, um hineinzugehen. Du kannst dich durch Ziehen umsehen und mit den Pfeiltasten oder dem Stick laufen.', '1mxh74y'],
  downtown: ['Innenstadt', '0w9ijxx'],
  downtownAbout: ['Hohe Türme am See und The Spire, der höchste von allen.', '1dm9kig'],
  west: ['Westen', '0tpmvgu'],
  westAbout: ['Ruhige Straßen mit Häusern und ein belebter Ort namens Transit City.', '0gfgf82'],
  east: ['Osten', '0smtv8c'],
  eastAbout: ['Häuser auf den Klippen, mit Blick über den See.', '0yxtlgg'],
  north: ['Norden', '0soinj8'],
  northAbout: ['Breite Straßen oben auf dem Höhenzug, mit Türmen rund um die Bahnhöfe.', '0vdlrit'],
  ravine: ['Schlucht', '0mji5gs'],
  ravineAbout: ['Ein tiefes grünes Tal, das mitten durch die Stadt verläuft.', '13oyq5s'],
  morning: ['Morgen', '00sqaxb'],
  morningAbout: ['Frisches Licht, lange Schatten.', '1ake1da'],
  sunset: ['Sonnenuntergang', '0r387c7'],
  sunsetAbout: ['Warmes, goldenes Licht.', '1xcojjx'],
  night: ['Nacht', '130fke9'],
  nightAbout: ['Straßenlaternen und erleuchtete Fenster.', '163j30c'],
  soundOn: ['Ja', '0qvtz3k'],
  soundOnAbout: ['Du hörst die Stadt um dich herum.', '04ja8ce'],
  soundOff: ['Nein', '03tlu3u'],
  soundOffAbout: ['Ruhe. Du kannst den Ton später einschalten.', '1ghz89h'],
  opening: ['Die Tür geht auf…', '1v6q466'],
  walkInWhenReady: ['Hineingehen, sobald sie fertig ist', '1fgg0dh'],
  walkIn: ['Hineingehen', '1w0ulv3'],
  building: ['Deine Stadt entsteht', '1qvb3cr'],
  stage: ['{stage, select, lake {Der See wird gefüllt…} ravines {Die Schluchten werden gegraben…} regions {Die fünf Teile werden gezeichnet…} streets {Straßen und Brücken werden gelegt…} buildings {Die Türme wachsen…} names {Die Straßen bekommen Namen…} ready {Deine Stadt ist fertig.} other {Wird vorbereitet…}}', '0trqkqs'],
  buildFailed: ['Die Stadt konnte nicht gebaut werden; stattdessen öffnet sich die erste.', '1m148m8'],
  skipAll: ['Ich kenne mich aus, überspringen', '1p2k1xa'],
} as const satisfies Translation<typeof en>
