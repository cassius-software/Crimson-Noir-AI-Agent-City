// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It holds Sloane's card (Concierge.tsx) to the English it said before its words moved into
 * the catalogs (../lang/en/sloane.ts): each line here is the old template, copied as it was, and the catalog's English
 * must match it to the letter over a spread of names, sizes and states (the browser smoke finds Sloane's buttons by these
 * words, and the console's help quotes them). Then the same lines come out in French and German, with names and the
 * English goal examples left as they are.
 * What breaks if it is removed? A word of Sloane's card could change in English, or a translation lose a value, unseen.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { setLang, stateFor, tr } from '../lang/store.ts'
import { CONCIERGE_NAME } from './onboarding/script.ts'

const english = (): void => setLang(stateFor('en', 'default'))
const NBSP = String.fromCodePoint(0xa0)
const PLAYERS = ['Mara', 'Theo', 'Abcdefghijklmnopqrstuvwx']
const card = readFileSync(new URL('./Concierge.tsx', import.meta.url), 'utf8')

// ------------------------------------------------ the old English, as the card wrote it

type From = 'site' | 'app' | 'launcher'
const FROMS: readonly From[] = ['site', 'app', 'launcher']
interface Progress { step: 'download' | 'keep'; done: number; total: number }
const oldPercent = (p: Progress): number => (p.total > 0 ? Math.min(100, Math.max(0, Math.floor((p.done / p.total) * 100))) : 0)
const oldCopiedFrom = (from: From): string => (from === 'launcher' ? 'the launcher' : 'the app')
function oldGettingLine(p: Progress, from: From): string {
  if (p.step === 'keep') return `Keeping it in this page · ${oldPercent(p)}%`
  const verb = from === 'site' ? 'Downloading' : `Copying from ${oldCopiedFrom(from)}`
  if (p.total <= 0) return `${verb}…`
  const [unit, name] = p.total >= 1024 ** 2 ? [1024 ** 2, 'MB'] : [1024, 'KB']
  return `${verb} · ${Math.floor(p.done / unit)} of ${Math.round(p.total / unit)} ${name}`
}
function newGettingLine(p: Progress, from: From): string {
  if (p.step === 'keep') return tr('sloane.keeping', { pct: oldPercent(p) })
  if (p.total <= 0) return tr('sloane.getting', { from })
  const [unit, name] = p.total >= 1024 ** 2 ? [1024 ** 2, 'MB'] : [1024, 'KB']
  return tr('sloane.gettingAmount', { from, done: Math.floor(p.done / unit), total: Math.round(p.total / unit), unit: name })
}
const oldStripLine = (p: Progress): string =>
  (p.step === 'download' ? `${CONCIERGE_NAME}’s model · ${oldPercent(p)}%` : `Keeping ${CONCIERGE_NAME}’s model · ${oldPercent(p)}%`)
function oldSiteHint(site: { title: string; size: string; kept: boolean }, from: From): string {
  if (site.kept) return `${site.title} is kept in this ${from === 'app' ? 'page' : 'browser'} already. `
  if (from === 'app') return `${site.title}, ${site.size}: it came with this app, and is checked against the copy the app was built for and kept in this page (Apache-2.0). `
  if (from === 'launcher') return `${site.title}, ${site.size}: it came with this package and is served by its launcher on this machine, checked against the copy this page was built for, and kept in this browser (Apache-2.0). `
  return `${site.title}, ${site.size}: downloaded once from this site, checked against the copy this page was built for, and kept in this browser (Apache-2.0). `
}
const OLD_SERVER = 'Or start Ollama, LM Studio or a llama.cpp server on this computer and ask again'
const oldServerNote = (origin: string): string => ` (Ollama answers this page only with ${origin} in OLLAMA_ORIGINS)`

const OLD_TALK: Readonly<Record<string, string>> = {
  noModel: 'No language model is answering this page yet, so I can’t chat. I can still change the city for you: try “make it night”.',
  slow: 'The model took too long to answer. Ask again, or try something shorter.',
  held: 'I won’t repeat what the model answered: it didn’t pass the city’s screen. Ask me something else.',
  refused: 'Let’s keep it to the city. What would you like it to do?',
  failed: 'The model couldn’t answer this time. Ask again in a moment.',
  stopped: 'Stopped. Say something else, or ask again.',
}

test('the chip, the head and the greetings, to the letter', () => {
  english()
  const name = CONCIERGE_NAME
  assert.equal(tr('sloane.yourName'), 'Your name?')
  assert.equal(tr('sloane.callYou'), 'What should I call you?')
  assert.equal(tr('sloane.tellGoal', { name }), `Tell ${name} a goal`)
  assert.equal(tr('sloane.controls'), 'Controls')
  assert.equal(tr('sloane.look'), 'Look')
  assert.equal(tr('sloane.concierge', { name }), `${name}, your concierge`)
  assert.equal(tr('sloane.role'), 'Concierge · they/them')
  assert.equal(tr('sloane.close'), 'Close')
  assert.equal(tr('sloane.ask', { name }), `Hi, I’m ${name}, your concierge. I’ll get you set up — what should I call you?`)
  assert.equal(tr('sloane.goalPrompt'), 'What would you like the city to do? The time of day, the crowds, the traffic, how it runs, where to go — say it plainly.')
  assert.equal(tr('sloane.help'), 'Here’s everything you can do.')
  for (const player of PLAYERS) {
    assert.equal(tr('sloane.helpNamed', { player }), `Here’s everything you can do, ${player}.`)
    assert.equal(tr('sloane.greetNew', { player }), `Great to meet you, ${player}. Your avatar is ready — let’s get you moving.`)
    assert.equal(tr('sloane.greetRenamed', { player }), `Got it — I’ll call you ${player} from now on. Your avatar is ready.`)
    assert.equal(tr('sloane.greetBack', { player }), `Welcome back, ${player}. Your avatar is ready whenever you are.`)
  }
  assert.equal(tr('sloane.greetSkipped'), 'No problem — you can tell me later. Here’s how to get around.')
  assert.equal(tr('sloane.orTell'), 'or tell me what you’d like the city to do')
  assert.equal(tr('sloane.tellName', { name }), `Tell ${name} your name`)
  assert.equal(tr('sloane.wordsTo', { name }), 'Your words to Sloane')
  const buttons = ['gotIt', 'changeName', 'changeLook', 'namePlaceholder', 'continue', 'cancel', 'skip', 'back', 'send', 'done', 'stop', 'askAgain', 'copyBrief', 'copied', 'showControls', 'another'] as const
  assert.deepEqual(buttons.map((k) => tr(`sloane.${k}`)), ['Got it', 'Change my name', 'Change my look', 'Your name', 'Continue', 'Cancel', 'Skip', 'Back', 'Send', 'Done', 'Stop', 'Ask again', 'Copy brief', 'Copied', 'Show the controls', 'Another goal'])
})

test('the goal dialogue: the goal chips send the English goal the engine maps, and the fields and lists keep their words', () => {
  english()
  const starters = card.match(/const STARTERS = \[([^\]]*)\] as const/)?.[1]
  assert.ok(starters, 'the goal chips')
  const goals = [...starters.matchAll(/'([^']+)'/g)].map((m) => m[1] ?? '')
  assert.deepEqual(goals, ['Make it night', 'Golden hour', 'Smoother', 'Fewer people', 'Show me around'])
  for (const goal of goals) {
    const key = card.match(new RegExp(`'${goal}': '(sloane\\.\\w+)',`))?.[1]
    assert.ok(key, goal)
    assert.equal(tr(key as 'sloane.starterNight'), goal, 'in English the chip reads as the goal it sends')
  }
  assert.match(card, /\{step \? o : tr\(STARTER_KEYS\[o as \(typeof STARTERS\)\[number\]\]\)\}/, 'an engine\'s answer chip is shown as handed')
  assert.match(card, /<button key=\{o\} type="button" onClick=\{\(\) => reply\(o\)\}/, 'and every chip sends what the engine reads')
  const fields = ['goalsToTry', 'quickReplies', 'goalShort', 'goalLong', 'ownWay', 'yourGoal', 'yourAnswer', 'sayShort', 'sayLong', 'starting', 'thinking', 'planDone', 'planLater', 'team', 'isolated', 'reading', 'briefByHand'] as const
  assert.deepEqual(fields.map((k) => tr(`sloane.${k}`)), ['Goals to try', 'Quick replies', 'Make it night…', 'Make it night, or take me to the harbour', 'Or say it your own way', 'Your goal', 'Your answer', 'Say something…', 'Say something, or ask for a change', 'Starting the model… the first answer takes longer', 'Thinking…', 'Done', 'Plan', 'The team at work', 'isolated by the gate', 'reading the city', 'The brief, to copy by hand'])
  // Screen-reader words that run on into what follows keep their space in the card.
  assert.equal(`${tr('sloane.youSaid')} `, 'You said: ')
  assert.equal(`${tr('sloane.stepDone')} `, 'Done: ')
  assert.equal(`${tr('sloane.stepLater')} `, 'To do: ')
  assert.match(card, /<span className="sr-only">\{tr\('sloane\.youSaid'\)\} <\/span>/)
  assert.match(card, /<span className="sr-only">\{tr\(ticked \? 'sloane\.stepDone' : 'sloane\.stepLater'\)\} <\/span>/)
  for (const n of [1, 2, 9, 40]) assert.equal(tr('sloane.more', { n }), `and ${n} more`)
})

test('the conversation and the ways to a model, to the letter (a count over 999 is now grouped)', () => {
  english()
  for (const [k, line] of Object.entries(OLD_TALK)) assert.equal(tr(`sloane.${k}` as 'sloane.noModel'), line, k)
  assert.equal(tr('sloane.smallModel'), 'A small model file runs right in this page: a .gguf such as Qwen2.5 0.5B Instruct at Q4_K_M, about 0.4 GB.')
  assert.equal(tr('sloane.noPageModel', { why: 'no WebAssembly SIMD' }), 'This browser can’t run a model inside the page (no WebAssembly SIMD).')
  assert.equal(tr('sloane.appModel', { why: 'the GPU is busy' }), 'The model inside this app couldn’t start: the GPU is busy.')
  assert.equal(tr('sloane.server'), `${OLD_SERVER}.`)
  for (const origin of ['https://cassius-software.github.io', 'http://192.168.1.20:8080']) {
    assert.equal(tr('sloane.serverOrigin', { origin }), `${OLD_SERVER}${oldServerNote(origin)}.`)
  }
  assert.equal(tr('sloane.useKept'), 'Use the model kept here')
  assert.equal(tr('sloane.getModel', { size: '0.4 GB' }), 'Get the model · 0.4 GB')
  assert.equal(tr('sloane.chooseFile'), 'Choose a model file')
  assert.equal(tr('sloane.whereLooked'), 'Where I looked')
  const site = { title: 'Qwen2.5 0.5B Instruct', size: '0.4 GB' }
  for (const from of FROMS) {
    for (const kept of [false, true]) {
      const got = kept ? tr('sloane.siteKept', { title: site.title, where: from === 'app' ? 'page' : 'browser' })
        : tr(from === 'app' ? 'sloane.appHint' : from === 'launcher' ? 'sloane.launcherHint' : 'sloane.siteHint', site)
      assert.equal(`${got} `, oldSiteHint({ ...site, kept }, from), `${from} ${kept}`)
    }
    const progress: Progress[] = [
      { step: 'download', done: 0, total: 0 },
      { step: 'download', done: 0, total: 1000 },
      { step: 'download', done: 512 * 1024, total: 900 * 1024 },
      { step: 'download', done: 120 * 1024 ** 2, total: 397 * 1024 ** 2 },
      { step: 'download', done: 999 * 1024 ** 2, total: 999.4 * 1024 ** 2 },
      { step: 'keep', done: 0, total: 0 },
      { step: 'keep', done: 45, total: 100 },
      { step: 'keep', done: 100, total: 100 },
    ]
    for (const p of progress) assert.equal(newGettingLine(p, from), oldGettingLine(p, from), `${from} ${JSON.stringify(p)}`)
    // Past 999 units the count is grouped, as every count on the HUD now is.
    const big = { step: 'download', done: 1100 * 1024 ** 2, total: 4096 * 1024 ** 2 } as const
    assert.equal(newGettingLine(big, from), oldGettingLine(big, from).replace('1100 of 4096', '1,100 of 4,096'))
  }
  for (const p of [{ step: 'download', done: 1, total: 3 }, { step: 'keep', done: 99, total: 100 }] as const) {
    assert.equal(tr(p.step === 'download' ? 'sloane.chipGetting' : 'sloane.chipKeeping', { name: CONCIERGE_NAME, pct: oldPercent(p) }), oldStripLine(p))
  }
  assert.equal(tr('sloane.barGetting', { from: 'site' }), 'Downloading the model')
  assert.equal(tr('sloane.barGetting', { from: 'launcher' }), `Copying the model from ${oldCopiedFrom('launcher')}`)
  assert.equal(tr('sloane.barGetting', { from: 'app' }), `Copying the model from ${oldCopiedFrom('app')}`)
  assert.equal(tr('sloane.barKeeping'), 'Keeping the model in this page')
  assert.equal(tr('sloane.stripGetting', { name: CONCIERGE_NAME, from: 'site' }), `Downloading ${CONCIERGE_NAME}’s model`)
  assert.equal(tr('sloane.stripGetting', { name: CONCIERGE_NAME, from: 'app' }), `Copying ${CONCIERGE_NAME}’s model from the app`)
  assert.equal(tr('sloane.stripKeeping', { name: CONCIERGE_NAME }), `Keeping ${CONCIERGE_NAME}’s model in this page`)
  assert.equal(tr('sloane.stopModel', { name: CONCIERGE_NAME }), `Stop getting ${CONCIERGE_NAME}’s model`)
})

test('French and German: the same lines in their words, names, sizes and English goals kept as they are', () => {
  try {
    setLang(stateFor('fr', 'kept'))
    assert.equal(tr('sloane.tellGoal', { name: CONCIERGE_NAME }), 'Confier un objectif à Sloane')
    assert.equal(tr('sloane.greetBack', { player: 'Mara' }), 'Bon retour, Mara. Votre avatar est prêt quand vous l’êtes.')
    assert.equal(tr('sloane.gettingAmount', { from: 'site', done: 120, total: 397, unit: 'MB' }), `Téléchargement · 120 sur 397${NBSP}Mo`)
    assert.equal(tr('sloane.chipGetting', { name: CONCIERGE_NAME, pct: 45 }), `Modèle de Sloane · 45${NBSP}%`)
    assert.match(tr('sloane.noModel'), /make it night/, 'the example is the English goal the engine reads')
    assert.match(tr('sloane.goalPrompt'), /en anglais/, 'and the prompt says the engine reads English for now')
    setLang(stateFor('de', 'kept'))
    assert.equal(tr('sloane.tellGoal', { name: CONCIERGE_NAME }), 'Sloane ein Ziel nennen')
    assert.equal(tr('sloane.gettingAmount', { from: 'launcher', done: 1100, total: 4096, unit: 'MB' }), `Wird vom Starter kopiert · 1.100 von 4.096${NBSP}MB`)
    assert.equal(tr('sloane.more', { n: 3 }), 'und 3 weitere')
    assert.match(tr('sloane.goalLong'), /„make it night“/)
  } finally {
    english()
  }
})
