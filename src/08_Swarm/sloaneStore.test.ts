// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It proves how Sloane is kept as the player set them (sloaneStore.ts): every field goes to
 * local storage and comes back; one that is damaged, unknown or from another version is the city's own again and the
 * rest stay; nothing is kept of Sloane as written, however they got back there; a value that cannot be held is refused
 * and changes nothing; everyone who listens is told once of each change and never of none; the last change made in words
 * can be taken back, once, and nothing else can; storage that refuses, or is not there, costs only the next visit. Then the console's side: each dial and field shown, listed, set and refused.
 * What breaks if it is removed? A player's settings could be lost over one bad field, a record could be left behind
 * after a reset, or the card and the voice could disagree on who Sloane is.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { SLOANE_FIELDS } from '../07_Execute_Actions/terminal/commands.ts'
import { describeNature, natureOf, SLOANE_NATURE } from './nature.ts'
import { CONCIERGE_PROFILE, PRONOUNS, VOICE_PROFILES, type KeyStore } from './roster.ts'
import { DIAL_NAMES, SELF_DEFAULT, STOPS, type SloaneSelf } from './sloaneSelf.ts'
import { asWritten, loadSelf, saveSelf, selfBridge, SLOANE_KEY, SloaneStore, validateSelf, type SelfField } from './sloaneStore.ts'

function memoryStore(raw?: string): KeyStore & { map: Map<string, string> } {
  const map = new Map<string, string>(raw === undefined ? [] : [[SLOANE_KEY, raw]])
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => { map.set(k, v) }, removeItem: (k) => { map.delete(k) } }
}
const other = natureOf(77)!
const MINE: SloaneSelf = { tone: 'brisk', manners: 'formal', humour: 'dry', length: 'short', first: 'no', voice: 'deep', pronouns: 'she/her', nature: other }

test('Sloane as written has the city\'s own voice and pronouns, and the console names the fields the store has', () => {
  assert.equal(SELF_DEFAULT.voice, CONCIERGE_PROFILE)
  assert.ok((PRONOUNS as readonly string[]).includes(SELF_DEFAULT.pronouns))
  assert.deepEqual([...SLOANE_FIELDS], [...DIAL_NAMES, 'profile', 'pronouns', 'nature'])
  assert.equal(VOICE_PROFILES.some((p) => p.name === MINE.voice), true, 'a profile of the city\'s')
})

test('every field is kept and comes back; as written, nothing is kept', () => {
  const store = memoryStore()
  const s = new SloaneStore(store)
  assert.equal(s.now(), SELF_DEFAULT)
  assert.equal(store.map.size, 0)
  for (const [field, value] of Object.entries(MINE) as [SelfField, unknown][]) {
    const got = s.set(field, value)
    assert.deepEqual(got[field], value, field)
    assert.equal(s.now(), got)
    assert.ok(Object.isFrozen(got))
    assert.deepEqual(new SloaneStore(store).now(), got, `${field}: the next visit has it`)
  }
  assert.deepEqual(s.now(), MINE)
  assert.ok((store.map.get(SLOANE_KEY) ?? '').length < 400)
  assert.deepEqual([...store.map.keys()], [SLOANE_KEY], 'one record, under the package\'s own name')
  assert.equal(asWritten(s.now()), false)
  // Back to the city's own by one field after another, or all at once: nothing is left behind.
  for (const field of Object.keys(MINE) as SelfField[]) s.set(field, SELF_DEFAULT[field])
  assert.ok(asWritten(s.now()))
  assert.equal(store.map.size, 0)
  s.change([{ dial: 'length', stop: 'short' }, { dial: 'humour', stop: 'none' }])
  assert.equal(store.map.size, 1)
  assert.ok(asWritten(s.reset()))
  assert.equal(store.map.size, 0)
})

test('a damaged field is the city\'s own again and the others stay; a record that is no record is Sloane as written', () => {
  const whole = { v: 1, ...MINE }
  const odd: Readonly<Record<SelfField, unknown>> = { tone: 'loud', manners: 3, humour: null, length: ['short'], first: true, voice: 'af_sky', pronouns: 'it/its or whatever', nature: { levels: [9, 9, 9, 9, 9], drives: [1, 1, 1], year: 99, keeps: 5 } }
  for (const field of Object.keys(odd) as SelfField[]) {
    const self = loadSelf(memoryStore(JSON.stringify({ ...whole, [field]: odd[field] })))
    assert.deepEqual(self, { ...MINE, [field]: SELF_DEFAULT[field] }, field)
    const without: Record<string, unknown> = { ...whole }
    delete without[field]
    assert.deepEqual(loadSelf(memoryStore(JSON.stringify(without))), { ...MINE, [field]: SELF_DEFAULT[field] }, `${field} missing`)
  }
  assert.deepEqual(loadSelf(memoryStore(JSON.stringify({ ...whole, extra: 'x', __proto__: { tone: 'warm' } }))), MINE)
  for (const raw of ['', 'null', '[]', '7', '"x"', '{', '{}', JSON.stringify({ ...whole, v: 2 }), JSON.stringify({ ...whole, note: 'x'.repeat(5000) })]) assert.equal(loadSelf(memoryStore(raw)), SELF_DEFAULT, raw.slice(0, 20))
  for (const raw of [null, undefined, 3, 'x', []]) assert.equal(validateSelf(raw), SELF_DEFAULT)
  // The city's own nature given as if it were the player's is none of the player's.
  assert.equal(validateSelf({ nature: { ...SLOANE_NATURE, levels: [...SLOANE_NATURE.levels], drives: [...SLOANE_NATURE.drives] } }).nature, null)
})

test('a value that cannot be held is refused in words, and changes nothing', () => {
  const store = memoryStore()
  const s = new SloaneStore(store)
  let told = 0
  s.onChange(() => { told++ })
  const refused: readonly (readonly [string, unknown, RegExp])[] = [
    ['tone', 'loud', /^tone is one of own, warm, plain, brisk$/], ['first', true, /^first is one of yes, no$/], ['length', undefined, /^length is one of short, usual, full$/],
    ['voice', 'af_sky', /^a voice profile is one of velvet, /], ['voice', 7, /voice profile/], ['pronouns', 'thon', /^pronouns are one of they\/them, /], ['nature', { levels: [] }, /^not a nature this city keeps$/],
    ['nature', 'kind', /not a nature/], ['mood', 'low', /^nothing to set called 'mood'$/], ['constructor', 'x', /nothing to set/], ['__proto__', 'x', /nothing to set/],
  ]
  for (const [field, value, why] of refused) assert.throws(() => s.set(field as SelfField, value), { message: why }, `${field} ${String(value)}`)
  assert.equal(s.now(), SELF_DEFAULT)
  assert.deepEqual([told, store.map.size], [0, 0])
})

test('everyone who listens is told once of a change and not at all of none; one that fails does not keep it from the rest', () => {
  const s = new SloaneStore(memoryStore())
  const told: string[] = []
  s.onChange(() => { throw new Error('mine') })
  const stop = s.onChange(() => { told.push(`a ${s.now().length}`) })
  s.onChange(() => { told.push(`b ${s.now().tone}`) })
  s.set('length', 'short')
  assert.deepEqual(told, ['a short', 'b own'])
  const now = s.now()
  assert.equal(s.set('length', 'short'), now)
  assert.equal(s.change([{ dial: 'length', stop: 'short' }]), now)
  assert.equal(s.set('nature', null), now)
  assert.equal(s.set('nature', { ...SLOANE_NATURE }), now, 'the city\'s own nature is nothing new')
  assert.equal(told.length, 2)
  stop()
  s.reset()
  assert.deepEqual(told, ['a short', 'b own', 'b own'])
  // `now` and `onChange` are handed to the page by themselves, so they keep their store.
  const { now: read, onChange } = s
  let seen = 0
  onChange(() => { seen++ })
  s.set('tone', 'warm')
  assert.deepEqual([read().tone, seen], ['warm', 1])
})

test('the last change made in words can be taken back, once: the five dials as they stood, and nothing set since', () => {
  const store = memoryStore()
  const s = new SloaneStore(store)
  assert.equal(s.undo(), null, 'nothing has been changed')
  s.set('manners', 'formal')
  assert.equal(s.undo(), null, 'a press on the card is not taken back by a word')
  s.change([{ dial: 'length', stop: 'short' }, { dial: 'humour', stop: 'none' }])
  const back = s.undo()
  assert.deepEqual(back, { ...SELF_DEFAULT, manners: 'formal' }, 'both changes of the one line, and not the one before it')
  assert.equal(back, s.now())
  assert.deepEqual(new SloaneStore(store).now(), back, 'and it is kept so')
  assert.equal(s.undo(), null, 'once')
  // "Be yourself again" said by mistake: every dial comes back as the player had it.
  s.set('tone', 'brisk')
  s.change([{ dial: 'all' }])
  assert.ok(asWritten(s.now()))
  assert.deepEqual(s.undo(), { ...SELF_DEFAULT, manners: 'formal', tone: 'brisk' })
  // Anything set since, on the card or at the console, stands: the word would take back something else.
  for (const since of [() => s.set('voice', 'deep'), () => s.reset(), () => selfBridge(s).set('tone', 'plain')]) {
    s.change([{ dial: 'length', stop: 'full' }])
    since()
    assert.equal(s.undo(), null)
  }
  // A change that was so already is one all the same, and taking it back changes nothing and tells nobody.
  s.reset()
  s.change([{ dial: 'length', stop: 'usual' }])
  let told = 0
  s.onChange(() => { told++ })
  assert.equal(s.undo(), s.now())
  assert.equal(told, 0)
})

test('storage that refuses, or is not there, costs the next visit and nothing else', () => {
  const broken: KeyStore = { getItem: () => { throw new Error('denied') }, setItem: () => { throw new Error('full') }, removeItem: () => { throw new Error('denied') } }
  for (const store of [broken, null]) {
    const s = new SloaneStore(store)
    assert.equal(s.now(), SELF_DEFAULT)
    assert.equal(s.set('tone', 'plain').tone, 'plain')
    assert.ok(asWritten(s.reset()))
    assert.doesNotThrow(() => saveSelf(MINE, store))
  }
})

test('the console shows Sloane, lists what a field can be with the one in use marked, sets it, and says why it cannot', () => {
  const s = new SloaneStore(memoryStore())
  const b = selfBridge(s)
  assert.ok(Object.isFrozen(b))
  assert.deepEqual(b.show().map((l) => l.split(' ')[0]), [...SLOANE_FIELDS])
  for (const dial of DIAL_NAMES) {
    const listed = b.set(dial, '')
    assert.deepEqual(listed.map((l) => l.slice(2).split(' ')[0]), [...STOPS[dial]], dial)
    assert.deepEqual(listed.filter((l) => l.startsWith('* ')).map((l) => l.slice(2).split(' ')[0]), [SELF_DEFAULT[dial]], dial)
    for (const stop of STOPS[dial]) {
      const [line, ...more] = b.set(dial, ` ${stop.toUpperCase()} `)
      assert.equal(s.now()[dial], stop)
      assert.ok(line.startsWith(`${dial.padEnd(9)} ${stop}`) && more.length === 0, line)
    }
  }
  s.reset()
  assert.deepEqual(b.set('jokes', 'off'), ['humour    none      no jokes'])
  assert.deepEqual(b.set('Answers', 'brief'), ['length    short     a sentence or two'])
  assert.equal(b.set('profile', '').length, 12)
  assert.deepEqual(b.set('voice', 'Deep'), ['profile   deep'])
  assert.deepEqual(b.set('pronouns', '').filter((l) => l.startsWith('* ')), ['* they/them'])
  assert.deepEqual(b.set('pronouns', 'She/Her'), ['pronouns  she/her'])
  assert.deepEqual([s.now().voice, s.now().pronouns, s.now().humour, s.now().length], ['deep', 'she/her', 'none', 'short'])
  // A nature: shown, set in the words the agents' own takes, given back.
  assert.deepEqual(b.set('nature', '').slice(0, -1), describeNature(SLOANE_NATURE))
  assert.match(b.set('nature', '').at(-1) ?? '', /the city's own: sloane nature <words> changes it/)
  const set = b.set('nature', 'reserved, very frank')
  const [company, warmth] = s.now().nature?.levels ?? [0, 0]
  assert.ok(company < 0 && warmth < 0, set.join('\n'))
  assert.match(set.at(-1) ?? '', /sloane nature none gives back/)
  for (const word of ['none', 'OWN', 'reset']) {
    b.set('nature', 'reserved')
    b.set('nature', word)
    assert.equal(s.now().nature, null, word)
  }
  for (const [field, value, why] of [['tone', 'loud', /tone is one of/], ['voice', 'x', /voice profile is one of/], ['pronouns', 'x', /pronouns are one of/], ['nature', 'gloomy-ish', /./], ['mood', 'x', /^nothing to set called 'mood': tone, manners/]] as const) {
    const was = s.now()
    assert.throws(() => b.set(field, value), { message: why }, field)
    assert.equal(s.now(), was)
  }
  assert.ok(!asWritten(s.now()))
  assert.deepEqual(b.reset(), b.show())
  assert.ok(asWritten(s.now()))
})

test('what is kept of Sloane stays on this device, and none of it is about the player', () => {
  const source = readFileSync(new URL('./sloaneStore.ts', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
  assert.doesNotMatch(source, /fetch\(|WebSocket|XMLHttp|postMessage|BroadcastChannel|\bDate\b|Math\.random/)
  assert.equal(SLOANE_KEY, 'civic-simulation:sloane:v1')
})
