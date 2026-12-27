// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the Spanish (written for Latin America) of the `onboarding` lines (the English, with notes on each, is ../en/onboarding.ts).
 * Each line is [text, fingerprint of the English it was translated from] (../catalog.ts): a line whose English has
 * since changed is not shown until it is translated again.
 * What breaks if it is removed? Spanish (written for Latin America) would show these lines in English.
 */
import type { onboarding as en } from '../en/onboarding.ts'
import type { Translation } from '../catalog.ts'

export const onboarding = {
  guide: ['tu guía', '1ipqd0m'],
  saidSoFar: ['Lo que se ha dicho hasta ahora', '1muhkly'],
  yourName: ['Tu nombre', '0g3lfb1'],
  thatsMe: ['Soy yo', '0tpbv6a'],
  skipName: ['Omitir', '1hpqu3m'],
  yourAnswer: ['Tu respuesta', '0978jqg'],
  ratherNotSay: ['Prefiero no decirlo', '1c4c92r'],
  askName: ['Hola, soy {concierge}. Voy a construirte una ciudad entera para recorrer. Mientras hablamos, ya se está construyendo. Primero, ¿cómo te llamo?', '0k6gtrr'],
  askPlace: ['Un placer conocerte, {name}. Tu ciudad tiene cinco partes. ¿Por dónde quieres empezar?', '0asgpf8'],
  askPlaceNoName: ['Un placer conocerte. Tu ciudad tiene cinco partes. ¿Por dónde quieres empezar?', '1mivoh9'],
  askTime: ['{about} ¿Prefieres llegar por la mañana, al atardecer o de noche?', '1s893c7'],
  goodChoice: ['Buena elección.', '1gx03nr'],
  askSound: ['Última pregunta. ¿Quieres sonido?', '04vcnn8'],
  ready: ['Eso es todo, {name}. Tu ciudad está lista. Pulsa el botón para entrar. Puedes mirar alrededor arrastrando y caminar con las flechas o el stick.', '0rcohvj'],
  readyNoName: ['Eso es todo. Tu ciudad está lista. Pulsa el botón para entrar. Puedes mirar alrededor arrastrando y caminar con las flechas o el stick.', '1mxh74y'],
  downtown: ['Centro', '0w9ijxx'],
  downtownAbout: ['Torres altas junto al lago, y The Spire, la más alta de todas.', '1dm9kig'],
  west: ['Oeste', '0tpmvgu'],
  westAbout: ['Calles tranquilas de casas, y un lugar con mucho movimiento llamado Transit City.', '0gfgf82'],
  east: ['Este', '0smtv8c'],
  eastAbout: ['Casas en los acantilados, con vistas al lago.', '0yxtlgg'],
  north: ['Norte', '0soinj8'],
  northAbout: ['Calles anchas en lo alto de la loma, con torres alrededor de las estaciones.', '0vdlrit'],
  ravine: ['Barranco', '0mji5gs'],
  ravineAbout: ['Un valle verde y profundo que atraviesa toda la ciudad.', '13oyq5s'],
  morning: ['Mañana', '00sqaxb'],
  morningAbout: ['Luz fresca, sombras largas.', '1ake1da'],
  sunset: ['Atardecer', '0r387c7'],
  sunsetAbout: ['Luz cálida y dorada.', '1xcojjx'],
  night: ['Noche', '130fke9'],
  nightAbout: ['Farolas y ventanas iluminadas.', '163j30c'],
  soundOn: ['Sí', '0qvtz3k'],
  soundOnAbout: ['Oirás la ciudad a tu alrededor.', '04ja8ce'],
  soundOff: ['No', '03tlu3u'],
  soundOffAbout: ['Silencio. Puedes activarlo más tarde.', '1ghz89h'],
  opening: ['Abriendo la puerta…', '1v6q466'],
  walkInWhenReady: ['Entrar cuando esté lista', '1fgg0dh'],
  walkIn: ['Entrar', '1w0ulv3'],
  building: ['Construyendo tu ciudad', '1qvb3cr'],
  stage: ['{stage, select, lake {Llenando el lago…} ravines {Excavando los barrancos…} regions {Trazando las cinco partes…} streets {Tendiendo las calles y los puentes…} buildings {Levantando las torres…} names {Poniendo nombre a las calles…} ready {Tu ciudad está lista.} other {Preparando…}}', '0trqkqs'],
  buildFailed: ['No se pudo construir la ciudad; se abrirá la primera en su lugar.', '1m148m8'],
  skipAll: ['Ya conozco esto, saltar', '1p2k1xa'],
} as const satisfies Translation<typeof en>
