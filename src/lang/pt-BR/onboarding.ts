// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the Portuguese (Brazil) of the `onboarding` lines (the English, with notes on each, is ../en/onboarding.ts).
 * Each line is [text, fingerprint of the English it was translated from] (../catalog.ts): a line whose English has
 * since changed is not shown until it is translated again.
 * What breaks if it is removed? Portuguese (Brazil) would show these lines in English.
 */
import type { onboarding as en } from '../en/onboarding.ts'
import type { Translation } from '../catalog.ts'

export const onboarding = {
  guide: ['guia da cidade', '1ipqd0m'],
  saidSoFar: ['O que foi dito até agora', '1muhkly'],
  yourName: ['Seu nome', '0g3lfb1'],
  thatsMe: ['Sou eu', '0tpbv6a'],
  skipName: ['Pular', '1hpqu3m'],
  yourAnswer: ['Sua resposta', '0978jqg'],
  ratherNotSay: ['Prefiro não dizer', '1c4c92r'],
  askName: ['Oi, eu sou {concierge}. Vou construir uma cidade inteira para você explorar. Enquanto conversamos, ela já está sendo construída. Primeiro, como devo chamar você?', '0k6gtrr'],
  askPlace: ['Prazer em conhecer você, {name}. Sua cidade tem cinco partes. Por onde você quer começar?', '0asgpf8'],
  askPlaceNoName: ['Prazer em conhecer você. Sua cidade tem cinco partes. Por onde você quer começar?', '1mivoh9'],
  askTime: ['{about} Você prefere chegar de manhã, ao pôr do sol ou à noite?', '1s893c7'],
  goodChoice: ['Boa escolha.', '1gx03nr'],
  askSound: ['Última pergunta. Você quer som?', '04vcnn8'],
  ready: ['É isso, {name}. Sua cidade está pronta. Aperte o botão para entrar. Você pode olhar ao redor arrastando e andar com as setas do teclado ou o analógico.', '0rcohvj'],
  readyNoName: ['É isso. Sua cidade está pronta. Aperte o botão para entrar. Você pode olhar ao redor arrastando e andar com as setas do teclado ou o analógico.', '1mxh74y'],
  downtown: ['Centro', '0w9ijxx'],
  downtownAbout: ['Torres altas à beira do lago, e The Spire, a mais alta de todas.', '1dm9kig'],
  west: ['Oeste', '0tpmvgu'],
  westAbout: ['Ruas tranquilas de casas, e um lugar movimentado chamado Transit City.', '0gfgf82'],
  east: ['Leste', '0smtv8c'],
  eastAbout: ['Casas nos penhascos, com vista para o lago.', '0yxtlgg'],
  north: ['Norte', '0soinj8'],
  northAbout: ['Ruas largas no alto da serra, com torres ao redor das estações.', '0vdlrit'],
  ravine: ['Ravina', '0mji5gs'],
  ravineAbout: ['Um vale verde e profundo que atravessa a cidade inteira.', '13oyq5s'],
  morning: ['Manhã', '00sqaxb'],
  morningAbout: ['Luz fresca, sombras longas.', '1ake1da'],
  sunset: ['Pôr do sol', '0r387c7'],
  sunsetAbout: ['Luz quente e dourada.', '1xcojjx'],
  night: ['Noite', '130fke9'],
  nightAbout: ['Postes acesos e janelas iluminadas.', '163j30c'],
  soundOn: ['Sim', '0qvtz3k'],
  soundOnAbout: ['Você vai ouvir a cidade ao seu redor.', '04ja8ce'],
  soundOff: ['Não', '03tlu3u'],
  soundOffAbout: ['Silêncio. Você pode ligar depois.', '1ghz89h'],
  opening: ['Abrindo a porta…', '1v6q466'],
  walkInWhenReady: ['Entrar quando estiver pronta', '1fgg0dh'],
  walkIn: ['Entrar', '1w0ulv3'],
  building: ['Construindo sua cidade', '1qvb3cr'],
  stage: ['{stage, select, lake {Enchendo o lago…} ravines {Cavando as ravinas…} regions {Desenhando as cinco partes…} streets {Abrindo as ruas e as pontes…} buildings {Erguendo as torres…} names {Dando nome às ruas…} ready {Sua cidade está pronta.} other {Preparando…}}', '0trqkqs'],
  buildFailed: ['Não foi possível construir a cidade; a primeira vai abrir no lugar.', '1m148m8'],
  skipAll: ['Já conheço, pular isto', '1p2k1xa'],
} as const satisfies Translation<typeof en>
