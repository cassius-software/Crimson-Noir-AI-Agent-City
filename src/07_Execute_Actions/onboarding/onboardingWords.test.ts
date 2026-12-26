// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It holds the first-visit card (Onboarding.tsx and its script, script.ts) to the English it
 * said before its words moved into the catalogs (../../lang/en/onboarding.ts): each line here is the old template,
 * copied as it was, and the catalog's English must match it to the letter for every step, with and without a name and
 * for every part of the city. Then the same conversation comes out in French and German, the newcomer's name left as
 * typed, while the English that Sloane's voice speaks and a configured model rewords stays English.
 * What breaks if it is removed? A line of the first visit could change in English, or a translation lose a value,
 * unseen: no browser check walks through the first-visit card.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { BUILD_STAGES, STAGE_WORDS } from '../../01_Initialize_World/lakefrontPack.ts'
import { setLang, stateFor, tr, trEnglish } from '../../lang/store.ts'
import { NO_ANSWERS, NO_NAME, PLACES, SOUNDS, STEPS, TIMES, choicesFor, lineFor, placeOf, said, type Answers, type Step } from './script.ts'

const english = (): void => setLang(stateFor('en', 'default'))
const NBSP = String.fromCodePoint(0xa0)
const card = readFileSync(new URL('./Onboarding.tsx', import.meta.url), 'utf8')

// ------------------------------------------------ the old English, as script.ts and the card wrote it

function oldLineFor(step: Step, a: Answers, concierge: string): string {
  const name = a.name || NO_NAME
  switch (step) {
    case 'name': return `Hi, I’m ${concierge}. I’m going to build you a whole city to walk around in. While we talk, it’s already being built. First, what should I call you?`
    case 'place': return `Nice to meet you, ${name}. Your city has five parts. Where would you like to start?`
    case 'time': return `${placeOf(a.place)?.blurb ?? 'Good choice.'} Should it be morning, sunset or night when you arrive?`
    case 'sound': return 'Last one. Do you want sound on?'
    case 'ready': return `That’s everything, ${name}. Your city is ready. Press the button to walk in. You can look around by dragging, and walk with the arrow keys or the stick.`
  }
}
function oldSaid(step: Step, a: Answers): string {
  switch (step) {
    case 'name': return a.name || 'I’d rather not say'
    case 'place': return placeOf(a.place)?.label ?? ''
    case 'time': return TIMES.find((t) => t.value === a.hour)?.label ?? ''
    case 'sound': return SOUNDS.find((s) => s.value === a.audio)?.label ?? ''
    default: return ''
  }
}
/** The card's progress line before: the stage's words with an ellipsis, a full stop once ready, else 'Getting ready…'. */
const oldProgress = (stage: (typeof BUILD_STAGES)[number] | null): string => (stage ? `${STAGE_WORDS[stage]}${stage === 'ready' ? '.' : '…'}` : 'Getting ready…')

/** Answers spread over every place, time and sound, named and not (the longest name the field takes among them). */
function answersSpread(): Answers[] {
  const out: Answers[] = [NO_ANSWERS]
  for (const name of ['', 'Mara', 'Abcdefghijklmnopqrstuvwx']) {
    for (const p of [null, ...PLACES.map((c) => c.value)]) {
      for (const t of TIMES) for (const s of SOUNDS) out.push({ name, place: p, hour: t.value, audio: s.value })
    }
  }
  return out
}

test('every line of the first-visit conversation, word for word as it was said before', () => {
  english()
  let n = 0
  for (const a of answersSpread()) {
    for (const step of STEPS) {
      assert.equal(lineFor(step, a, 'Sloane'), oldLineFor(step, a, 'Sloane'), `${step} ${JSON.stringify(a)}`)
      assert.equal(said(step, a), oldSaid(step, a), `said ${step} ${JSON.stringify(a)}`)
      n++
    }
  }
  assert.ok(n > 400, `${n} lines`)
  assert.equal(lineFor('name', NO_ANSWERS, 'Wren'), oldLineFor('name', NO_ANSWERS, 'Wren'), 'the concierge\'s name is a value')
})

test('each answer\'s word and sentence are its English label and blurb, and the build\'s progress reads as before', () => {
  english()
  for (const step of STEPS) {
    for (const c of choicesFor(step) ?? []) {
      assert.equal(tr(c.words[0]), c.label, `${step}: the button's word`)
      assert.equal(tr(c.words[1]), c.blurb, `${step}: its tooltip`)
    }
  }
  for (const stage of [...BUILD_STAGES, null]) assert.equal(tr('onboarding.stage', { stage: stage ?? 'none' }), oldProgress(stage), String(stage))
  assert.equal(tr('onboarding.buildFailed'), 'The city could not be built; the first one will open instead.')
})

test('the card\'s own words, word for word as it drew them before, and none left in English in its source', () => {
  english()
  const was: [Parameters<typeof tr>[0], string][] = [
    ['onboarding.guide', 'your guide'], ['onboarding.saidSoFar', 'What was said so far'], ['onboarding.yourName', 'Your name'],
    ['onboarding.thatsMe', 'That’s me'], ['onboarding.skipName', 'Skip'], ['onboarding.yourAnswer', 'Your answer'],
    ['onboarding.opening', 'Opening the door…'], ['onboarding.walkInWhenReady', 'Walk in when it’s ready'], ['onboarding.walkIn', 'Walk in'],
    ['onboarding.building', 'Building your city'], ['onboarding.skipAll', 'I know my way around, skip this'],
  ]
  for (const [key, text] of was) {
    assert.equal(tr(key), text, key)
    assert.ok(card.includes(`tr('${key}')`), `the card draws ${key}`)
    assert.ok(!card.includes(`>${text}<`) && !card.includes(`'${text}'`) && !card.includes(`"${text}"`), `no literal "${text}" left`)
  }
  // The answers keep their English names where the page finds them (React's key and data-choice), whatever the language.
  assert.match(card, /<button key=\{c\.label\} type="button" onClick=\{\(\) => take\(c\.value\)\} title=\{tr\(c\.words\[1\]\)\} className="noir-button" data-choice=\{c\.label\}>\{tr\(c\.words\[0\]\)\}<\/button>/)
  assert.match(card, /const progress = failed \? tr\('onboarding\.buildFailed'\) : tr\('onboarding\.stage', \{ stage: stage \?\? 'none' \}\)/)
})

test('in French and German the conversation is theirs, the name stays as typed, and the voice and the model keep English', () => {
  try {
    const a: Answers = { name: 'Mara', place: PLACES[2].value, hour: 22, audio: true }
    setLang(stateFor('fr', 'url'))
    assert.equal(lineFor('place', a, 'Sloane'), `Un plaisir de vous rencontrer, Mara. Votre ville compte cinq quartiers. Par où voulez-vous commencer${NBSP}?`)
    assert.equal(lineFor('place', NO_ANSWERS, 'Sloane'), `Un plaisir de vous rencontrer. Votre ville compte cinq quartiers. Par où voulez-vous commencer${NBSP}?`, 'no name: no word for one')
    assert.equal(lineFor('time', a, 'Sloane'), `Des maisons sur les falaises, avec vue sur le lac. Vous préférez arriver le matin, au coucher du soleil ou la nuit${NBSP}?`)
    assert.equal(said('place', a), 'Est')
    assert.equal(said('name', NO_ANSWERS), 'Je préfère ne pas le dire')
    assert.equal(said('sound', a), 'Oui')
    assert.equal(tr('onboarding.stage', { stage: 'streets' }), 'Les rues et les ponts se posent…')
    // What Sloane's voice speaks, and what a model is given to reword: the English line, under any language.
    assert.equal(lineFor('ready', a, 'Sloane', trEnglish), oldLineFor('ready', a, 'Sloane'))
    assert.equal(trEnglish('onboarding.walkIn'), 'Walk in')
    setLang(stateFor('de', 'url'))
    assert.equal(lineFor('ready', a, 'Sloane'), 'Das war’s, Mara. Deine Stadt ist fertig. Drück den Knopf, um hineinzugehen. Du kannst dich durch Ziehen umsehen und mit den Pfeiltasten oder dem Stick laufen.')
    assert.equal(said('time', a), 'Nacht')
    assert.equal(tr(PLACES[0].words[1]), 'Hohe Türme am See und The Spire, der höchste von allen.', 'a place\'s own name kept')
    assert.equal(lineFor('name', NO_ANSWERS, 'Sloane', trEnglish), oldLineFor('name', NO_ANSWERS, 'Sloane'))
  } finally {
    english()
  }
})

test('the card: the model rewords English only, the voice speaks the English line, and a turn is kept as what was said', () => {
  assert.match(card, /useEffect\(\(\) => \{\n\s+if \(!english\) return\n\s+const scripted = lineFor\(step, answers, CONCIERGE_NAME\)/, 'no English rewording under another language')
  assert.match(card, /const line = english && reworded\?\.step === step \? reworded\.text : lineFor\(step, answers, CONCIERGE_NAME\)/)
  assert.match(card, /void speakerRef\.current\?\.speak\(lineFor\(step, answers, CONCIERGE_NAME, trEnglish\)\)/)
  assert.match(card, /\{t\.who === 'you' \? said\(t\.step, t\.answers\) : english && t\.reworded !== null \? t\.reworded : lineFor\(t\.step, t\.answers, CONCIERGE_NAME\)\}/, 'a switch of language redraws the turns so far')
})
