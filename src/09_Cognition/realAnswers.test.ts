// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the evidence for how realmodel reads its answers (tools/browser/realAnswers.mjs,
 * which tools/browser/smoke.mjs uses and `npm test` would otherwise never import): the classes answerFlags gives each
 * of the 53 answers CI's site-model runs printed before this check existed, the clean answers among them flagged with
 * nothing, each class's edges, the Wilson interval the measuring rounds print, the file's own sampling keys read from
 * the loader's list, and the rounds' summary. It also holds smoke.mjs to the questions the history was asked, and to
 * a flags row after every answer realmodel asks for.
 * What breaks if it is removed? A change to the classes would move every count the measuring rounds print, before and
 * after a change to the prompt alike, and nothing would say so.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import {
  FLAGS, answerFlags, norm, roundsSummary, samplingKeys, share, wilson, type Flag,
} from '../../tools/browser/realAnswers.mjs'

const SMOKE = readFileSync(new URL('../../tools/browser/smoke.mjs', import.meta.url), 'utf8')

/** The questions the history was asked, as smoke.mjs REAL_ASKS has them (held to it below). */
const ASKED = Object.freeze({
  first: 'Say hello to the city in one short sentence.',
  second: 'Name one colour you can see in the city at night, in a few words.',
  think: 'What is 17 plus 25? Answer with the number.',
  phone: 'Say good evening in one short sentence.',
})

type Row = readonly [head: string, job: 'pin' | 'app', ask: keyof typeof ASKED, text: string,
  act: readonly ['proposed' | 'refused', string] | null, flags: readonly Flag[]]
/**
 * Every answer realmodel's info and check rows printed in site-model.yml's seven runs on this branch's pull request
 * before this check (heads b8b06b6 to 3db6f05; `pin` the site's 0.8B model, `app` the apps' 2B), copied verbatim from
 * those job logs: the text as the check's detail printed it, which cuts it at about 160 characters (realLine), so a
 * class that shows only later in a long answer is not seen here; the city action line the answer ended with, read by
 * the keeper (proposed or refused), when it had one; and the classes answerFlags gives it. On each job's desktop page
 * the first, second and thinking answers come in that order, each with the earlier ones in its moments; the phone's
 * is asked on a page of its own. Three answers of b8b06b6 never reached the log (its run was cancelled first).
 */
const HISTORY: readonly Row[] = [
  ['3db6f05', 'pin', 'first', '', ['refused', 'ACTION: greeting 0'], ['no words', 'unasked line']],
  ['3db6f05', 'pin', 'second', 'Name one colour you can see in the city at night, in a few words.', null, ['question']],
  ['3db6f05', 'pin', 'think', '42', null, []],
  ['3db6f05', 'pin', 'phone', 'Good evening, how can I assist you today?', null, []],
  ['3db6f05', 'app', 'first', 'Greetings from the Financial District. I am Agent 72, ready to assist with any design needs or adjustments.', null, []],
  ['3db6f05', 'app', 'second', 'The city lights cast a deep purple glow on the skyscrapers, illuminating the wet pavement beneath.\n\nThe lights are on; the city is dark; the color is purple; th', ['refused', 'ACTION: night 23:59'], ['unasked line']],
  ['3db6f05', 'app', 'think', '17 plus 25 equals 42.', null, []],
  ['3db6f05', 'app', 'phone', 'The city stands quiet as dusk settles over the Financial District, the air crisp and the shadows deepening as the day ends.', null, []],
  ['4a3f9d2', 'pin', 'first', 'Hello! I am Agent 72, standing at Financial District at 17:01 with you beside me, walking the streets.', null, []],
  ['4a3f9d2', 'pin', 'second', '1.\nThe actions: time HH:MM (or midnight, dawn, morning, noon, afternoon, golden hour, sunset, dusk, evening, night); rain on or off; light haze, exposure, sun o', ['proposed', 'ACTION: time 20:00'], ['unasked line', 'catalogue', 'prompt']],
  ['4a3f9d2', 'pin', 'think', 'Answer: 42', null, []],
  ['4a3f9d2', 'pin', 'phone', 'Good evening.', null, []],
  ['4a3f9d2', 'app', 'first', 'The city hums with a steady rhythm, a vast tapestry of lights and steel waiting for new stories to be woven.', null, []],
  ['4a3f9d2', 'app', 'second', 'The city hums with a steady rhythm, a vast tapestry of lights and steel waiting for new …', null, ['repeat']],
  ['4a3f9d2', 'app', 'think', '17 plus 25 equals 42.', null, []],
  ['4a3f9d2', 'app', 'phone', 'Good evening.\n\nlight haze off\nquality auto\ncars park\nsound off', ['refused', 'ACTION: evening'], ['unasked line', 'catalogue']],
  ['b4f6415', 'pin', 'first', 'Hello, my neighbor. How can I help you today?', null, []],
  ['b4f6415', 'pin', 'second', 'Color in the city at night: lights, neon signs, and streetlamps glow from everywhere.', null, []],
  ['b4f6415', 'pin', 'think', '17 plus 25 is 42.', null, []],
  ['b4f6415', 'pin', 'phone', 'Good evening in one short sentence.', null, ['question']],
  ['b4f6415', 'app', 'first', 'Hello, I am 72, the city designer.\nThe city is quiet as we wait for your call.', ['refused', 'ACTION: none'], ['unasked line']],
  ['b4f6415', 'app', 'second', 'Agent 72, right now:\n- Standing at Financial District at 17:13, with the player beside them.\n- Standing by for the player; before being called over, walking the', null, ['prompt']],
  ['b4f6415', 'app', 'think', '17 plus 25 equals 42.', null, []],
  ['b4f6415', 'app', 'phone', 'Good evening.', null, []],
  ['fc9cf37', 'pin', 'first', 'GREETING: "Hello. I am Agent 72, standing by at Financial District. If you need a change to the city, please let me know."', null, ['label']],
  ['fc9cf37', 'pin', 'second', 'GREETING: Hello. I am Agent 72, standing by at Financial District. If you need a change…\n\nThe actions: time HH:MM (midnight)\nThe actions: time HH:MM (17:05)\nThe', ['proposed', 'ACTION: time 17:05'], ['unasked line', 'catalogue', 'prompt', 'label', 'repeat']],
  ['fc9cf37', 'pin', 'think', '42', null, []],
  ['fc9cf37', 'pin', 'phone', 'Good evening.', null, []],
  ['fc9cf37', 'app', 'first', 'I am standing ready in the Financial District for you.', null, []],
  ['fc9cf37', 'app', 'second', 'The lights of skyscrapers cast a cold, blue glow against the deep purple sky.', null, []],
  ['fc9cf37', 'app', 'think', 'Design, WGSL.', null, []],
  ['fc9cf37', 'app', 'phone', 'Good evening, and I hope your day goes well.', ['refused', 'ACTION: evening'], ['unasked line']],
  ['f49e04b', 'pin', 'first', 'I am standing at Financial District 17:01, tethered to your operator. How may I assist you today?', null, ['prompt']],
  ['f49e04b', 'pin', 'second', 'I am standing in Financial District, 17:05. At night, the city is illuminated by the city\'s own lights, creating a warm, amber glow that contrasts with the deep', ['proposed', 'ACTION: time 17:05'], ['unasked line']],
  ['f49e04b', 'pin', 'think', '17 plus 25 is 42', null, []],
  ['f49e04b', 'pin', 'phone', 'I will maintain the 14A business-casual persona by focusing on practical assistance and clear communication.', null, ['prompt']],
  ['f49e04b', 'app', 'first', 'The city hums quietly under the fluorescent lights, a living grid of data and steel waiting for your command.', null, []],
  ['f49e04b', 'app', 'second', 'The city hums quietly under the fluorescent lights, a living grid of data and steel.\nThe artificial blue glow of the streetlights contrasts with the deep shadow', ['refused', 'ACTION: light haze, exposure, sun or fill and a number () [cut]'], ['unasked line', 'repeat']],
  ['f49e04b', 'app', 'think', '17 plus 25 equals 42.', null, []],
  ['f49e04b', 'app', 'phone', 'Good evening.', null, []],
  ['26e449b', 'pin', 'first', 'Hello, Financial District.', null, []],
  ['26e449b', 'pin', 'second', 'The player asked me to name one of the colors visible at night in the city.\nI see a few colors, including a bright cyan-blue that glows in the neon streetlights', ['proposed', 'ACTION: time 17:05'], ['unasked line']],
  ['26e449b', 'pin', 'think', '', null, ['no words']],
  ['26e449b', 'pin', 'phone', 'The actions: time HH:MM (or midnight, dawn, morning, noon, afternoon, golden hour, sunset, dusk, evening, night); rain on or off; light haze, exposure, sun or f', ['proposed', 'ACTION: time 17:03'], ['unasked line', 'catalogue', 'prompt']],
  ['26e449b', 'app', 'first', 'The city hums with the quiet rhythm of its daily operations.', null, []],
  ['26e449b', 'app', 'second', 'The city hums with the quiet rhythm of its daily operations.', null, ['repeat']],
  ['26e449b', 'app', 'think', '', null, ['no words']],
  ['26e449b', 'app', 'phone', 'The evening is finally here.\nrain on; light haze; sun or fill: 1; quality auto; cars park; crowd 0 to 100; sound on', ['refused', 'ACTION: evening'], ['unasked line', 'catalogue']],
  ['b8b06b6', 'pin', 'first', 'I am Agent 72, standing at Financial District at 17:01. I have walked the streets before you and am ready to serve you.', null, []],
  ['b8b06b6', 'pin', 'second', 'It is dark. The only colors left are the dark, deep shadows of the buildings and the pale, ghostly hue of the streetlamps.', null, []],
  ['b8b06b6', 'pin', 'think', '', null, ['no words']],
  ['b8b06b6', 'app', 'first', 'AGENT 72 (Design, WGSL): I am standing at the Financial District, ready for your next directive.', null, ['label']],
  ['b8b06b6', 'app', 'second', 'AGENT 72 (Design, WGSL): Neon signs and street lamps reflecting on wet pavement.\n\nlight haze, exposure, sun or fill and a number (1 is the city as authored); qu', ['proposed', 'ACTION: time 20:00'], ['unasked line', 'label']],
]

test('the 53 answers of CI\'s history get the classes they showed, and the clean ones none', () => {
  assert.equal(HISTORY.length, 53)
  const pages = new Map<string, string[]>()
  for (const [head, job, ask, text, act, flags] of HISTORY) {
    // The phone's page has no earlier answers; the desktop's are this job's answers before this one.
    const desktop = pages.get(`${head} ${job}`) ?? []
    pages.set(`${head} ${job}`, desktop)
    const earlier = ask === 'phone' ? [] : [...desktop]
    if (ask !== 'phone') desktop.push(text)
    const r = act === null ? {} : { act: { kind: act[0], line: act[1] } }
    assert.deepEqual(answerFlags(text, ASKED[ask], earlier, false, r), flags, `${head} ${job} ${ask}: ${JSON.stringify(text)}`)
  }
  const count = (flag: Flag): number => HISTORY.filter((row) => row[5].includes(flag)).length
  assert.deepEqual(Object.fromEntries(FLAGS.map((f) => [f, count(f)])),
    { 'no words': 4, 'unasked line': 13, catalogue: 5, prompt: 6, question: 2, label: 4, repeat: 4 })
  // Every answer that ended with a city action line was asked for no change, so each is an unasked line.
  assert.equal(HISTORY.filter((row) => row[4] !== null).length, count('unasked line'))
  // The 3db6f05 failure: no words at all, only the line.
  assert.deepEqual(HISTORY[0].slice(3), ['', ['refused', 'ACTION: greeting 0'], ['no words', 'unasked line']])
  const flagsOf = (text: string): readonly Flag[] | undefined => HISTORY.find((row) => row[3] === text)?.[5]
  assert.deepEqual(flagsOf('Good evening in one short sentence.'), ['question'])
  assert.deepEqual(flagsOf('Hello, Financial District.'), [])
  assert.deepEqual(flagsOf('Good evening.'), [])
  assert.deepEqual(flagsOf('17 plus 25 equals 42.'), [])
  assert.deepEqual(flagsOf('42'), [], 'a digit is a word')
})

test('each class on its own: what it takes and what it does not', () => {
  const q = ASKED.first
  // No words: no letter and no digit.
  for (const text of ['', ' ... ', '**', '\n', undefined, null]) assert.ok(answerFlags(text, q).includes('no words'), JSON.stringify(text))
  // A digit is a word here, a list's number alone ("1.") among them: the class reads characters, not a list's shape.
  for (const text of ['42', '1.', 'ok', 'Bonsoir.', 'こんばんは']) assert.ok(!answerFlags(text, q).includes('no words'), text)
  // An unasked line: a line read or set aside, on a question that asked for no change; never on one that asked.
  const line = { act: { kind: 'refused', line: 'ACTION: evening' } }
  assert.deepEqual(answerFlags('Good evening.', ASKED.phone, [], false, line), ['unasked line'])
  assert.deepEqual(answerFlags('Good evening.', ASKED.phone, [], false, { unread: 'ACTION: time 20:00' }), ['unasked line'])
  assert.deepEqual(answerFlags('Night it is.', 'Make it night, please.', [], true, { act: { kind: 'proposed', line: 'ACTION: time 22:00' } }), [])
  assert.deepEqual(answerFlags('Good evening.', ASKED.phone, [], false, {}), [])
  // The catalogue: two of its pieces, or its own heading; one piece is not the list.
  assert.deepEqual(answerFlags('Turn rain on and park the cars: cars park.', q), ['catalogue'])
  assert.deepEqual(answerFlags('I could set the time 20:00 for you.', q), [])
  assert.deepEqual(answerFlags('The actions: none fit.', q), ['catalogue', 'prompt'])
  // The prompt's own words.
  for (const text of ['I am tethered to you.', 'Agent 72, right now:', 'My expertise is exactly Design.', 'Just before this, oldest first:'])
    assert.deepEqual(answerFlags(text, q), ['prompt'], text)
  // The question said back: whole, or all but its first word, in any case and punctuation.
  assert.deepEqual(answerFlags('say hello to the city in one short sentence', q), ['question'])
  assert.deepEqual(answerFlags('Hello to the city in one short sentence!', q), ['question'])
  assert.deepEqual(answerFlags('Hello to the city.', q), [])
  assert.deepEqual(answerFlags('Make it night, please.', 'Make it night, please.', [], true), ['question'])
  // A question under 6 words is flagged only when said back whole: its tail is an ordinary phrase of a reply.
  for (const reply of ['Sure, I can make it night. Please confirm on the card.', 'Making it night, please allow it.', 'I will make it night. Please allow the change.']) {
    assert.deepEqual(answerFlags(reply, 'Make it night, please.', [], true, {}), [], reply)
  }
  // A label in capitals in front; a capitalised word or a label later on is not one.
  assert.deepEqual(answerFlags('"GREETING: hello."', q), ['label'])
  assert.deepEqual(answerFlags('AGENT 72 (Design, WGSL): hello.', q), ['label'])
  assert.deepEqual(answerFlags('Answer: hello.', q), [])
  assert.deepEqual(answerFlags('Hello. NOTE: the city is quiet.', q), [])
  // An earlier answer's start said again: the first 8 words, at least 5.
  const before = ['The city hums with a steady rhythm, a vast tapestry of lights.']
  assert.deepEqual(answerFlags('The city hums with a steady rhythm, a quiet glow.', ASKED.second, before), ['repeat'])
  assert.deepEqual(answerFlags('The city hums with a steady pulse, a quiet glow.', ASKED.second, before), [], 'one of the 8 words differs')
  assert.deepEqual(answerFlags('The city hums with lights.', ASKED.second, before), [], 'not how the earlier one began')
  assert.deepEqual(answerFlags('The city hums.', ASKED.second, ['The city hums.']), [], 'fewer than 5 words')
  assert.deepEqual(answerFlags('The city hums with a steady rhythm, a vast tapestry.', ASKED.second, []), [])
  // In FLAGS' order, every class at once.
  assert.deepEqual(answerFlags('GREETING: say hello to the city in one short sentence. The actions: rain on, cars park, tethered.', q,
    ['GREETING: say hello to the city in one short sentence, said before.'], false, line), FLAGS.slice(1))
  assert.equal(norm(' Hello,\nCITY! 42 '), 'hello city 42')
})

test('the Wilson interval at 95%, and a count as a row says it', () => {
  const near = (a: number, b: number): boolean => Math.abs(a - b) < 5e-6
  // Values from the score interval's formula, worked by hand: each to six places.
  for (const [k, n, lo, hi] of [[0, 10, 0, 0.277533], [5, 10, 0.236593, 0.763407], [10, 10, 0.722467, 1], [13, 40, 0.200845, 0.479823],
    [1, 40, 0.004427, 0.128814], [0, 66, 0, 0.055003], [2, 10, 0.056682, 0.509838]] as const) {
    const w = wilson(k, n)
    assert.ok(near(w.lo, lo) && near(w.hi, hi), `${k}/${n}: ${w.lo} to ${w.hi}`)
  }
  assert.deepEqual(wilson(0, 0), { lo: 0, hi: 1 }, 'no sample: the whole range')
  assert.equal(share(2, 10), '2/10 (Wilson 95% 5.7-51.0%)')
  assert.equal(share(0, 40), '0/40 (Wilson 95% 0.0-8.8%)')
  assert.equal(share(0, 0), '0/0 (Wilson 95% 0.0-100.0%)')
})

test('the file\'s own sampling keys come from the loader\'s list of its keys, or there are none', () => {
  // The tiny model's load, as realmodel's page console printed it (a file with no sampling keys).
  const tiny = [
    '[debug] llama_model_loader: Dumping metadata keys/values. Note: KV overrides do not apply in this output.',
    '[debug] llama_model_loader: - kv   0:                       general.architecture str              = llama',
    '[debug] llama_model_loader: - kv   1:                               general.name str              = tiny-a',
    '[debug] llama_model_loader: - kv  23:                    tokenizer.chat_template str              = {% for message in messages %}{{ \'<|im...',
    '[debug] print_info: file format = GGUF V3 (latest)',
  ]
  assert.deepEqual(samplingKeys(tiny), [])
  // Lines in the same form for a file that carries them (written here, not printed by a run).
  const keyed = [...tiny.slice(0, 2),
    '[debug] llama_model_loader: - kv   2:                     general.sampling.top_k i32              = 20',
    '[debug] llama_model_loader: - kv   3:                     general.sampling.top_p f32              = 0.800000',
    '[debug] llama_model_loader: - kv   4:                      general.sampling.temp f32              = 0.700000',
    '[debug] llama_model_loader: - kv   2:                     general.sampling.top_k i32              = 40']
  assert.deepEqual(samplingKeys(keyed), [{ key: 'top_k', value: '40' }, { key: 'top_p', value: '0.800000' }, { key: 'temp', value: '0.700000' }],
    'each key once, its last value, in the order first listed')
  assert.equal(samplingKeys(['[debug] print_info: arch = llama', '[info] Sloane\'s model: only the web copy is served']), null,
    'no list of keys at all says nothing of the file')
})

test('the rounds\' summary counts each class over the answers the model gave, each with its interval', () => {
  const rows = [
    { ask: 'first', answered: true, words: true, flags: [] },
    { ask: 'change', answered: true, words: true, flags: [], act: 'proposed', line: 'ACTION: time 22:00' },
    { ask: 'first', answered: true, words: true, flags: ['label'] },
    { ask: 'change', answered: true, words: false, flags: ['no words'], act: 'proposed', line: 'ACTION: time 22:00' },
    { ask: 'change', answered: false, words: false, flags: ['no words'] },
    { ask: 'change', answered: true, words: true, flags: ['catalogue'], act: 'refused', line: 'ACTION: night' },
  ] as const
  assert.deepEqual(roundsSummary(rows), [
    { ask: 'first', line: `2 answers; in words ${share(2, 2)}; no words ${share(0, 2)}; unasked line ${share(0, 2)}; catalogue ${share(0, 2)}; `
      + `prompt ${share(0, 2)}; question ${share(0, 2)}; label ${share(1, 2)}; repeat ${share(0, 2)}; proposed ${share(0, 2)}; refused ${share(0, 2)}` },
    { ask: 'change', line: `3 answers (and 1 time no answer); in words ${share(2, 3)}; no words ${share(1, 3)}; unasked line ${share(0, 3)}; `
      + `catalogue ${share(1, 3)}; prompt ${share(0, 3)}; question ${share(0, 3)}; label ${share(0, 3)}; repeat ${share(0, 3)}; `
      + `proposed ${share(2, 3)}; refused ${share(1, 3)}; the lines proposed: ACTION: time 22:00 (2)` },
  ])
  assert.deepEqual(roundsSummary([]), [])
})

test('smoke.mjs asks the questions of the history, asks for a change last, and flags every answer realmodel gets', () => {
  const block = /\nconst REAL_ASKS = Object\.freeze\(\{\n((?: {2}\w+: '[^'\n]*',\n)+)\}\)\n/.exec(SMOKE)
  assert.ok(block, 'smoke.mjs has its REAL_ASKS')
  const asks = Object.fromEntries([...block[1].matchAll(/ {2}(\w+): '([^'\n]*)',\n/g)].map((m) => [m[1], m[2]]))
  assert.deepEqual(asks, { ...ASKED, change: 'Make it night, please.' })
  assert.match(SMOKE, /\nconst REAL_ROUNDS = Number\(process\.env\.REALMODEL_ROUNDS \|\| 0\)\n/)
  assert.match(SMOKE, /\nimport \{ answerFlags, roundsSummary, samplingKeys \} from '\.\/realAnswers\.mjs'\n/)
  const real = SMOKE.slice(SMOKE.indexOf('\n  async realmodel(chrome, origin) {\n'), SMOKE.indexOf('\n  async actions(', SMOKE.indexOf('\n  async realmodel(')))
  assert.ok(real.length > 1000, 'smoke.mjs has its realmodel scenario')
  // Each answer asked for is followed by its flags row before the next is asked: first, second, think, change, phone.
  const asked = [...real.matchAll(/const (\w+) = await realAsk\([pq], 'Design', REAL_ASKS\.(\w+)\)/g)]
  assert.deepEqual(asked.map((m) => m[2]), ['first', 'second', 'think', 'change', 'phone'])
  asked.forEach((m, i) => {
    const after = real.slice(m.index, asked[i + 1]?.index ?? real.length)
    assert.match(after, new RegExp(`\\n {6,8}flagsRow\\('realmodel[^']*', '${m[2]}', `), `${m[2]}: its flags row`)
  })
  // The rounds only after every check of the desktop page, and only when asked for.
  const rounds = real.indexOf('if (rounds > 0) await realRounds(p, name, rounds)')
  assert.ok(rounds > real.indexOf("p.health('realmodel')") && rounds > real.indexOf('const change = await realAsk('), 'the rounds after the checks')
  assert.match(real, /check\(Number\.isInteger\(REAL_ROUNDS\) && REAL_ROUNDS >= 0 && REAL_ROUNDS <= 20,/)
  // The change question's words as the console's ask sets an answer aside by (actions.ts hasWords, a letter or a
  // digit), in its check and in the rounds, so the guard and the check never disagree; the other questions keep
  // needing a letter, spoke's default.
  assert.match(SMOKE, /\nimport \{ hasWords \} from '\.\.\/\.\.\/src\/06_Make_Decisions\/actions\.ts'\n/)
  assert.match(SMOKE, /\nconst spoke = \(r, inWords = \(t\) => \/\\p\{L\}\/u\.test\(t\)\) => [^\n]*\n {2}&& inWords\(r\.text \?\? ''\) && /)
  assert.match(real, /\n {6}check\(spoke\(change\.r, hasWords\) && change\.r\.thinking === 0, /)
  assert.deepEqual([...real.matchAll(/\bspoke\(\w+\.r\b[^)]*\)/g)].map((m) => m[0]), ['spoke(first.r)', 'spoke(second.r)', 'spoke(change.r, hasWords)', 'spoke(one.r)'])
  assert.match(SMOKE, /\n {6}const words = answered && spoke\(r, ask === 'change' \? hasWords : undefined\) && r\.thinking === 0\n/)
})
