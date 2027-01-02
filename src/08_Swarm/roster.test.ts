// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the evidence for the roster (roster.ts): a record holds only what the page can show
 * (a kept name, known pronouns, a one-line admissible role, a one-word voice, a wardrobe look), the roster keeps at most
 * twelve, names are unique, every change is saved and read back, a hire binds one body to one record, and the console
 * bridge over it hires through the recruiter and dresses the pedestrian. The twelve voice profiles are pinned, and so
 * is the console's own copy of the pronoun words.
 * What breaks if it is removed? A stored record could carry anything into a prompt or the wardrobe, and the hire could
 * dress nobody, and nothing would say so.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { LEGACY_LOOK_SLOTS, LOOK_PRESETS, formatLookCode, upgradeLegacyLook, type LookSlot } from '../03_Spawn_Agents/look.ts'
import { PRONOUN_WORDS } from '../07_Execute_Actions/terminal/commands.ts'
import { describeNature, natureOfName, type Nature } from './nature.ts'
import {
  CONCIERGE_PROFILE, PRONOUNS, ROSTER_KEY, ROSTER_MAX, Roster, VOICE_PROFILES, agentBridge, describeIdentity, identityLine, loadRoster,
  natureOfIdentity, newIdentity, sanitizeRole, sanitizeVoice, validateIdentity, voiceProfile, type KeyStore,
} from './roster.ts'

function memoryStore(): KeyStore & { map: Map<string, string> } {
  const map = new Map<string, string>()
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => { map.set(k, v) }, removeItem: (k) => { map.delete(k) } }
}

test('twelve voice profiles, six that lean neither way, three lighter, three deeper; Sloane\'s is velvet; the console\'s pronoun words are the roster\'s', () => {
  assert.equal(VOICE_PROFILES.length, 12)
  assert.equal(new Set(VOICE_PROFILES.map((p) => p.name)).size, 12)
  assert.equal(VOICE_PROFILES.filter((p) => p.pitch >= 0.9 && p.pitch <= 1.1).length, 6)
  assert.equal(VOICE_PROFILES.filter((p) => p.pitch > 1.1).length, 3)
  assert.equal(VOICE_PROFILES.filter((p) => p.pitch < 0.9).length, 3)
  for (const p of VOICE_PROFILES) assert.ok(p.rate > 0.8 && p.rate < 1.2 && Object.isFrozen(p), p.name)
  assert.equal(voiceProfile(CONCIERGE_PROFILE)?.name, 'velvet')
  assert.equal(voiceProfile(' Velvet '), VOICE_PROFILES[0])
  assert.equal(voiceProfile('af_sky'), null)
  assert.equal(PRONOUN_WORDS, PRONOUNS.join('|'))
})

test('a record holds only what the page can show: name, pronouns, role (one admissible line), voice (one word), look (the wardrobe\'s), agent (a row)', () => {
  assert.equal(sanitizeRole('  a quant   analyst \n on the desk '), 'a quant analyst on the desk')
  assert.equal(sanitizeRole('x'.repeat(80)).length, 48)
  assert.equal(sanitizeRole('kill them all'), '', 'the 14A screen holds here too')
  assert.equal(sanitizeRole(42), '')
  assert.equal(sanitizeVoice(' bright '), 'bright')
  assert.equal(sanitizeVoice('two words'), '')
  assert.equal(sanitizeVoice('x'.repeat(30)), '')
  const look = LOOK_PRESETS[0].look
  const id = validateIdentity({ name: ' Nova ', pronouns: 'she/her', role: 'a quant analyst', voice: 'bright', look, agent: 42 })
  assert.deepEqual(id, { name: 'Nova', pronouns: 'she/her', role: 'a quant analyst', voice: 'bright', look, agent: 42, nature: null })
  assert.ok(Object.isFrozen(id))
  assert.equal(validateIdentity({ name: '', pronouns: 'she/her' }), null, 'no name, no record')
  assert.equal(validateIdentity({ name: 'Nova', look: { body: 9 } }), null, 'a look outside the wardrobe refuses the record')
  assert.deepEqual(validateIdentity({ name: 'Nova', pronouns: 'xe/xem', role: 7, voice: '', look: null, agent: -1 }), { name: 'Nova', pronouns: 'they/them', role: '', voice: 'even', look: null, agent: null, nature: null }, 'the defaults for anything odd')
  assert.equal(validateIdentity('Nova'), null)
  assert.deepEqual(newIdentity('Kai'), { name: 'Kai', pronouns: 'they/them', role: '', voice: 'even', look: null, agent: null, nature: null })
  assert.equal(identityLine({ name: 'Nova', pronouns: 'she/her', role: 'a quant analyst', voice: 'bright', look: null, agent: 42, nature: null }), 'You go by Nova (she/her), a quant analyst.')
  assert.equal(identityLine({ name: 'Kai', pronouns: 'any', role: '', voice: 'even', look: null, agent: null, nature: null }), 'You go by Kai.')
  // A record's own nature is shown in four lines; without one, the nature the name gives and how to change it.
  const kai = natureOfName('Kai')
  assert.deepEqual(describeIdentity({ name: 'Kai', pronouns: 'any', role: '', voice: 'af_sky', look, agent: null, nature: null }), [
    'Kai  any',
    '  voice  af_sky (a voice the speech provider knows)',
    `  look   ${formatLookCode(look)}`,
    '  hired  not yet: agent hire <name> [<skill>]',
    ...describeNature(kai).map((line) => `  ${line}`),
    '         (the nature their name gives: agent Kai nature <words> changes it)',
  ])
  const set: Nature = { levels: [3, -1, 2, -2, 1], drives: [7, 3, 8], year: 42, keeps: 2 }
  assert.deepEqual(describeIdentity({ name: 'Kai', pronouns: 'any', role: '', voice: 'even', look: null, agent: null, nature: set }).slice(4), [
    '  nature very outgoing, careful, practical, a bit frank, a bit steady',
    '  mind   outward · thinking first, sensation second',
    '  drives 7 · 3 · 8: to try everything once, to get ahead, to hold one\'s own',
    '  year   Fire Horse (keeps the count keenly)',
  ])
})

test('a nature on the roster: kept and read back, set by words or as a whole, cleared to the name\'s own; an unreadable one never loses the agent', () => {
  const store = memoryStore()
  const r = new Roster(store)
  r.add('Nova')
  assert.equal(r.get('Nova')?.nature, null)
  assert.deepEqual(natureOfIdentity(r.get('Nova')!), natureOfName('Nova'), 'until one is set, the nature the name gives')
  // Words change the nature they have: here the name's own, so everything not named stays as the name gave it.
  const own = natureOfName('Nova')
  const leaned = r.set('Nova', 'nature', 'very outgoing, a bit frank')
  assert.deepEqual(leaned.nature?.levels, [3, -1, own.levels[2], own.levels[3], own.levels[4]])
  assert.deepEqual([leaned.nature?.year, leaned.nature?.keeps], [own.year, own.keeps])
  assert.deepEqual(new Roster(store).get('Nova')?.nature, leaned.nature, 'read back from the store')
  // A second change builds on the first.
  const again = r.set('Nova', 'nature', 'year fire horse keeps keenly')
  assert.deepEqual(again.nature, { ...leaned.nature, year: 42, keeps: 2 })
  assert.equal(describeIdentity(again).at(-1), '  year   Fire Horse (keeps the count keenly)')
  // As a whole (the Customizer's dials), validated.
  const whole: Nature = { levels: [-2, 2, -1, 3, 1], drives: [4, 5, 9], year: 0, keeps: 0 }
  assert.deepEqual(r.set('Nova', 'nature', whole).nature, whole)
  assert.ok(Object.isFrozen(r.get('Nova')?.nature))
  assert.throws(() => r.set('Nova', 'nature', { ...whole, drives: [1, 8, 9] }), /not a nature this city keeps/, 'three drives of one centre')
  assert.throws(() => r.set('Nova', 'nature', { ...whole, levels: [0, 2, -1, 3, 1] }), /not a nature this city keeps/, 'no dead middle')
  assert.throws(() => r.set('Nova', 'nature', 'very loud'), /after 'very' comes a leaning/)
  assert.throws(() => r.set('Nova', 'nature', 'drives 1 8 9'), /one from each centre/)
  assert.deepEqual(r.get('Nova')?.nature, whole, 'a refused change changes nothing')
  // 'none' gives the name's own back, in any case, as a phone's keyboard capitals it; a rename then carries no set
  // nature along, and takes the new name's.
  for (const none of ['none', 'None', ' NONE ', 'name', 'Name', null]) {
    r.set('Nova', 'nature', whole)
    assert.equal(r.set('Nova', 'nature', none).nature, null)
  }
  assert.deepEqual(natureOfIdentity(r.set('Nova', 'name', 'Vega')), natureOfName('Vega'))
  // A set nature stays through a rename.
  r.set('Vega', 'nature', whole)
  assert.deepEqual(r.set('Vega', 'name', 'Nova').nature, whole)
  // A record from before natures, or with a damaged one, is read with the name's own nature: the agent is never lost.
  store.map.set(ROSTER_KEY, JSON.stringify({ v: 1, agents: [{ name: 'Old', pronouns: 'she/her', role: '', voice: 'even', look: null, agent: null }, { name: 'Bent', pronouns: 'any', role: '', voice: 'even', look: null, agent: null, nature: { levels: [9, 9, 9, 9, 9] } }] }))
  assert.deepEqual(new Roster(store).list().map((a) => [a.name, a.nature]), [['Old', null], ['Bent', null]])
  // The console's bridge: the changed record comes back with its nature's four lines.
  const b = agentBridge(new Roster(memoryStore()), { recruit: () => Promise.resolve({ ok: false, message: 'nobody near' }), wear: () => true, skills: () => ['Rust'] })
  b.add('Kai')
  const lines = b.set('Kai', 'nature', 'inward, intuition first, thinking second, drives 5 1 4, year water rat')
  assert.ok(lines.some((l) => l.endsWith('inward · intuition first, thinking second')) && lines.some((l) => l.includes('drives 5 · 1 · 4')) && lines.some((l) => l.includes('Water Rat')), lines.join('\n'))
  assert.ok(!lines.some((l) => l.includes('the nature their name gives')))
})

test('the roster: add, set, bind, remove; unique names; at most twelve; every change kept and read back; a refusing store is silent', () => {
  const store = memoryStore()
  const r = new Roster(store)
  let changes = 0
  const off = r.onChange(() => changes++)
  assert.deepEqual(r.list(), [])
  const nova = r.add('Nova')
  assert.equal(nova.name, 'Nova')
  assert.throws(() => r.add('nova'), /already an agent called Nova/)
  assert.throws(() => r.add('   '), /not a name/)
  assert.throws(() => r.add('Nova Star'), /one word/, 'the console reads the name as one word')
  assert.throws(() => r.add('Moron'), /business-casual/, 'a name reaches every prompt they answer: screened like the role')
  assert.equal(r.set('Nova', 'role', ' a quant analyst ').role, 'a quant analyst')
  assert.throws(() => r.set('Nova', 'role', 'kill them all'), /business-casual/)
  assert.equal(r.set('Nova', 'role', '').role, '', 'a role can be cleared')
  assert.equal(r.set('Nova', 'pronouns', 'she/her').pronouns, 'she/her')
  assert.throws(() => r.set('Nova', 'pronouns', 'xe'), /they\/them, she\/her, he\/him, any/)
  assert.equal(r.set('Nova', 'voice', 'af_sky').voice, 'af_sky')
  assert.throws(() => r.set('Nova', 'voice', 'two words'), /one word/)
  const code = formatLookCode(LOOK_PRESETS[2].look)
  assert.deepEqual(r.set('Nova', 'look', code).look, LOOK_PRESETS[2].look)
  assert.throws(() => r.set('Nova', 'look', 'nonsense'), /not a look code/)
  assert.equal(r.set('Nova', 'look', 'none').look, null)
  assert.throws(() => r.set('Nova', 'name', 'Nova Prime'), /one word/)
  assert.equal(r.set('Nova', 'name', 'Vega').name, 'Vega')
  assert.equal(r.get('vega')?.name, 'Vega')
  assert.equal(r.get('Nova'), null)
  assert.throws(() => r.set('Nobody', 'role', 'x'), /no agent called 'Nobody'/)
  // A hire binds one body to one record: another record on the same row lets it go.
  assert.equal(r.bind('Vega', 42).agent, 42)
  assert.equal(r.byAgent(42)?.name, 'Vega')
  assert.throws(() => r.bind('Vega', 0), /not a pedestrian's number/)
  r.add('Kai')
  r.bind('Kai', 42)
  assert.equal(r.get('Vega')?.agent, null)
  assert.equal(r.byAgent(42)?.name, 'Kai')
  // A hire is this visit's alone: read back, nobody is hired (the next page has no tether to them).
  assert.equal(new Roster(store).get('Kai')?.agent, null)
  // The recruiter's list no longer has someone: their record is let go, and only then is anything saved or told.
  const before = changes
  assert.deepEqual(r.keepOnly([42, 7]), [])
  assert.equal(changes, before, 'nobody let go: nothing told')
  assert.deepEqual(r.keepOnly([7]), [42])
  assert.equal(r.get('Kai')?.agent, null)
  assert.equal(changes, before + 1)
  r.bind('Kai', 42)
  assert.equal(r.bind('Kai', null).agent, null)
  assert.ok(changes >= 12)
  off()
  // Read back: the same records, in order; the store holds one key.
  assert.deepEqual(new Roster(store).list(), r.list())
  assert.deepEqual([...store.map.keys()], [ROSTER_KEY])
  assert.equal(r.remove('Kai').name, 'Kai')
  assert.throws(() => r.remove('Kai'), /no agent called/)
  for (let i = r.list().length; i < ROSTER_MAX; i++) r.add(`Agent${i}`)
  assert.throws(() => r.add('OneMore'), /roster is full/)
  // A stored list is read within the rules: bad records dropped, duplicate names first-wins, cut at twelve.
  store.map.set(ROSTER_KEY, JSON.stringify({ v: 1, agents: [{ name: 'A' }, { name: 'a', role: 'twin' }, { name: '' }, 'junk', ...Array.from({ length: 20 }, (_, i) => ({ name: `B${i}` }))] }))
  const read = loadRoster(store)
  assert.equal(read.length, ROSTER_MAX)
  assert.deepEqual(read.slice(0, 2).map((a) => a.name), ['A', 'B0'])
  // A roster kept before the figure: a record's fourteen-slot look is upgraded (look.ts upgradeLegacyLook), not dropped.
  const legacy: Record<string, number> = {}
  for (const s of LEGACY_LOOK_SLOTS) legacy[s] = s === 'height' ? 4 : s === 'build' ? 3 : LOOK_PRESETS[0].look[s as LookSlot]
  store.map.set(ROSTER_KEY, JSON.stringify({ v: 1, agents: [{ name: 'Old', look: legacy }, { name: 'Odd', look: { ...legacy, top: 99 } }] }))
  const old = loadRoster(store)
  assert.equal(old.length, 1, 'the old look outside the wardrobe still refuses its record')
  assert.deepEqual(old[0].look, upgradeLegacyLook(legacy))
  assert.deepEqual(old[0].look, { ...LOOK_PRESETS[0].look, height: 16, mass: 6, muscle: 8, shoulders: 8, hips: 8, legs: 8, posture: 8, head: 4, brow: 8, jaw: 8, chin: 8, cheek: 8, nose: 8, eyes: 8, lips: 8, age: 3, undertone: 0 })
  // What the 14A screen withholds is kept as stored, never used: an agent whose name it refuses is left out of the list
  // and out of every prompt, and a role it refuses reads back as none; the next save deletes neither, so a change to
  // the screen's words never loses the player's agents, and one it admits again comes back.
  store.map.set(ROSTER_KEY, JSON.stringify({ v: 1, agents: [{ name: 'Kai', role: 'shut up and fetch' }, { name: 'Moron', role: 'tester' }, { name: 'Lee', role: 'support' }] }))
  const withheld = new Roster(store)
  assert.deepEqual(withheld.list().map((a) => [a.name, a.role]), [['Kai', ''], ['Lee', 'support']])
  withheld.add('Ana')
  const stored = (JSON.parse(store.map.get(ROSTER_KEY) ?? '{}') as { agents: { name: string; role: string }[] }).agents
  assert.deepEqual(stored.map((a) => [a.name, a.role]), [['Kai', 'shut up and fetch'], ['Lee', 'support'], ['Ana', ''], ['Moron', 'tester']])
  assert.deepEqual(loadRoster(store).map((a) => a.name), ['Kai', 'Lee', 'Ana'], 'still never read back')
  const records = (): { name: string; role?: string }[] => (JSON.parse(store.map.get(ROSTER_KEY) ?? '{}') as { agents: { name: string; role?: string }[] }).agents
  // A rename carries the withheld role, and leaves no copy under the old name; a role the player sets replaces it.
  withheld.set('Kai', 'name', 'Kim')
  assert.deepEqual(records().map((a) => [a.name, a.role]), [['Kim', 'shut up and fetch'], ['Lee', 'support'], ['Ana', ''], ['Moron', 'tester']])
  withheld.set('Kim', 'role', 'courier')
  assert.equal(loadRoster(store)[0].role, 'courier')
  assert.ok(!JSON.stringify(records()).includes('shut up and fetch'), 'the role set replaced the withheld one')
  // So does a role cleared on purpose: none is the player's choice too.
  store.map.set(ROSTER_KEY, JSON.stringify({ v: 1, agents: [{ name: 'Lee', role: 'shut up and fetch' }] }))
  const cleared = new Roster(store)
  cleared.set('Lee', 'role', '')
  cleared.set('Lee', 'pronouns', 'she/her')
  assert.deepEqual(records().map((a) => [a.name, a.role]), [['Lee', '']])
  // A record loadRoster does not read (its look is outside the wardrobe) hands its role to no new agent of that name.
  store.map.set(ROSTER_KEY, JSON.stringify({ v: 1, agents: [{ name: 'Kai', role: 'shut up and fetch', look: { ...legacy, top: 99 } }] }))
  new Roster(store).add('Kai')
  assert.deepEqual(records().map((a) => [a.name, a.role]), [['Kai', '']])
  // A stored record past the twelve read (one the screen admitted again after the player filled its place) is kept
  // through every save, and comes back once a place is free.
  store.map.set(ROSTER_KEY, JSON.stringify({ v: 1, agents: [...Array.from({ length: ROSTER_MAX }, (_, i) => ({ name: `Agent${i}` })), { name: 'Quill', role: 'night shift' }] }))
  const full = new Roster(store)
  assert.equal(full.get('Quill'), null)
  full.set('Agent0', 'voice', VOICE_PROFILES[0].name)
  assert.ok(records().some((a) => a.name === 'Quill'), 'kept, though not read')
  full.remove('Agent0')
  full.set('Agent1', 'pronouns', 'she/her')
  assert.equal(new Roster(store).get('Quill')?.role, 'night shift')
  assert.ok(!records().some((a) => a.name === 'Agent0'), 'a removed agent is gone')
  store.map.set(ROSTER_KEY, '{not json')
  assert.deepEqual(loadRoster(store), [])
  assert.deepEqual(loadRoster(null), [])
  const broken: KeyStore = { getItem: () => { throw new Error('denied') }, setItem: () => { throw new Error('denied') }, removeItem: () => {} }
  const b = new Roster(broken)
  assert.equal(b.add('Sam').name, 'Sam', 'storage refused: the roster lasts for the visit')
})

test('the console bridge: list, add, set; hire goes through the recruiter and dresses the pedestrian; dismiss undresses; forget removes; voices lists the profiles', async () => {
  const store = memoryStore()
  const r = new Roster(store)
  const worn: [number, unknown][] = []
  let answer: { ok: boolean; message: string; agent?: number } = { ok: true, message: 'agent 77 (Rust) is coming over', agent: 77 }
  const asked: string[] = []
  const a = agentBridge(r, { recruit: (skill) => { asked.push(skill); return Promise.resolve(answer) }, wear: (agent, look) => { worn.push([agent, look]); return true }, skills: () => ['Rust', 'Go'] })
  assert.deepEqual(a.list(), ['no agents on the roster yet: agent new <name> adds one (at most 12)'])
  assert.equal(a.add('Nova')[0], 'Nova  they/them')
  assert.equal(a.set('Nova', 'role', 'a quant analyst')[0], 'Nova  they/them  a quant analyst')
  const code = formatLookCode(LOOK_PRESETS[1].look)
  a.set('Nova', 'look', code)
  assert.deepEqual(worn, [], 'not hired: nobody to dress yet')
  assert.equal(await a.hire('Nova', 'Rust'), 'Nova is on the way: agent 77 (Rust) is coming over')
  assert.deepEqual(asked, ['Rust'])
  assert.deepEqual(worn, [[77, LOOK_PRESETS[1].look]], 'dressed the moment they are bound')
  assert.equal(r.byAgent(77)?.name, 'Nova')
  assert.equal(await a.hire('Nova', 'Go'), 'Nova is already hired as pedestrian 77 (agent dismiss Nova lets them go)')
  a.set('Nova', 'look', formatLookCode(LOOK_PRESETS[3].look))
  assert.deepEqual(worn[1], [77, LOOK_PRESETS[3].look], 'a hired agent\'s new look is worn at once')
  assert.equal(a.dismiss('Nova'), 'Nova let go (pedestrian 77 keeps walking; recruit dismiss breaks the tether)')
  assert.deepEqual(worn[2], [77, null])
  assert.equal(a.dismiss('Nova'), 'Nova is not hired')
  answer = { ok: false, message: 'nobody with Rust within earshot' }
  assert.equal(await a.hire('Nova', 'Rust'), 'nobody with Rust within earshot')
  assert.equal(r.get('Nova')?.agent, null)
  await assert.rejects(a.hire('Nobody', 'Rust'), /no agent called 'Nobody'/)
  // Hired onto a body another record had dressed: dressed as this record says, the city's own look here.
  answer = { ok: true, message: 'agent 77 (Rust) is coming over', agent: 77 }
  a.add('Kai')
  await a.hire('Nova', 'Rust')
  await a.hire('Kai', 'Rust')
  assert.equal(r.get('Nova')?.agent, null, 'one body per record')
  assert.deepEqual(worn.at(-1), [77, null])
  assert.equal(a.forget('Nova'), 'Nova forgotten')
  assert.throws(() => a.forget('Nova'), /no agent called/)
  assert.equal(a.voices().length, 12)
  assert.match(a.voices()[0], /^velvet\s+smooth and unhurried/)
})
