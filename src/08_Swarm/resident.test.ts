// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the evidence for what the town preview calls a person (resident.ts). The two lists
 * hold 64 one-word parts each, all different, none shared, each a name the roster would keep as typed and the 14A
 * screen admits, none a skill word, Sloane's name, a real place, a listed mark or a word the house lists refuse. Rows
 * 1 to 4,095 each get a name of their own, the same on every call, from a formula pinned here by value; the names
 * come round again from row 4,096; a body says nothing about a name. No name, alone or in a line the screen reader
 * says, is heard as a request to hire. Every activity code has one phrase of 16 letters at most, every workplace kind
 * a short name made of its room's own words, and the second line keeps its budget. With the switch off what is shown
 * is today's words exactly.
 * What breaks if it is removed? A name could be a real place, a brand or a rude word, two people in a small crowd
 * could share one, a name could change between visits, or the label could say a different thing with the preview
 * off, unnoticed.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { forbiddenWordIn } from '../01_Initialize_World/assets/cc0.ts'
import { WORKPLACE_KINDS, workplaces } from '../01_Initialize_World/interiors.ts'
import { NameBook } from '../01_Initialize_World/region/names.ts'
import { screen } from '../02_Define_The_Rules/conduct.ts'
import { ACTIVITY, parseRequest, SKILL_WORDS, skillNamed, SKILLS } from '../03_Spawn_Agents/skills.ts'
import { CONCIERGE_NAME } from '../07_Execute_Actions/onboarding/script.ts'
import { REAL_PLACES as PLACE_NAMES } from '../../tools/world/real-places.mjs'
import { newIdentity, sanitizeAgentName } from './roster.ts'
import {
  NOW_LINE_MAX, NOW_MAX, NOW_PHRASE, RESIDENT_FAMILY, RESIDENT_GIVEN, RESIDENT_NAME_MAX, RESIDENT_NAMES, RESIDENT_PARTS, ROOM_SHORT, ROOM_SHORT_MAX,
  nowLine, nowPhrase, residentGiven, residentName, residentSlot, roomShort, shownAs,
} from './resident.ts'
import { talkWho } from './talkLines.ts'

const ROOT = fileURLToPath(new URL('../..', import.meta.url))
const source = (rel: string): string => readFileSync(`${ROOT}${rel}`, 'utf8')

/** A regular expression literal in source text: its body (classes may hold a slash) and its flags. */
const LITERAL = /\/((?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\[\n])+)\/([dgimsuy]*)/g
/** The regular expression literals assigned to `name` on its one line in `rel` (talkLines.test.ts reads them the same way). */
function literals(rel: string, name: string): RegExp[] {
  const line = source(rel).split('\n').find((l) => new RegExp(`^const ${name}\\b`).test(l))
  assert.ok(line, `${rel} still defines ${name} on one line`)
  return [...line.slice(line.indexOf('=') + 1).matchAll(LITERAL)].map((m) => new RegExp(m[1], m[2]))
}

const [FORBIDDEN] = literals('src/07_Execute_Actions/bootloader.test.ts', 'FORBIDDEN')
const SCRUBBED = literals('src/compliance.test.ts', 'SCRUBBED')
const [SHIPPED_PLACES] = literals('src/compliance.test.ts', 'REAL_PLACES')
const [ARMED] = literals('src/02_Define_The_Rules/conduct.test.ts', 'ARMED')
/** The marks the licence gate refuses anywhere in the tree (tools/license/policy.json), read as the gate reads them. */
const MARKS = (JSON.parse(source('tools/license/policy.json')) as { marks: { listed: { pattern: string }[] } }).marks.listed.map((m) => new RegExp(m.pattern, 'i'))
/** The real place names the world tools refuse (tools/world/real-places.mjs), each as a whole word in any case. */
const PLACES = (PLACE_NAMES as readonly string[]).map((p) => new RegExp(`\\b${p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i'))

// The licence gate itself (tools/license/gate.mjs), loaded as licenceGate.test.ts loads it: tooling outside the page's build.
const GATE: string = '../../tools/license/gate.mjs'
const gate = (await import(GATE)) as { markFindings(files: [string, string][], policy: unknown): string[]; loadPolicy(): unknown }
/** The region maps' own rule for a made-up name (region/names.ts): not a real place, and no word of one of four letters or more. */
const BOOK = new NameBook(PLACE_NAMES as readonly string[])

const PARTS = [...RESIDENT_GIVEN, ...RESIDENT_FAMILY]
const ROWS = Array.from({ length: RESIDENT_NAMES - 1 }, (_, i) => i + 1)
const WORDS = Object.values(SKILL_WORDS).flat()

/** Fails if `text` breaks a house word rule every shipped string keeps. */
function clean(text: string, where: string): void {
  assert.doesNotMatch(text, FORBIDDEN, where)
  for (const re of SCRUBBED) assert.doesNotMatch(text, re, where)
  assert.doesNotMatch(text, SHIPPED_PLACES, where)
  assert.doesNotMatch(text, ARMED, where)
  for (const re of MARKS) assert.doesNotMatch(text, re, where)
}

/** Fails if `text` holds a name off the world tools' longer list of real places: asked of names, which are new words here. */
function noPlace(text: string, where: string): void {
  for (const re of PLACES) assert.doesNotMatch(text, re, where)
}

test('the word rules this file reads are the real ones', () => {
  assert.ok(FORBIDDEN instanceof RegExp && FORBIDDEN.source.split('|').length >= 5)
  assert.ok(SCRUBBED.length >= 6 && SHIPPED_PLACES instanceof RegExp && ARMED.source.length > 200)
  assert.ok(MARKS.length >= 10 && PLACES.length > 100, `${MARKS.length} marks, ${PLACES.length} places`)
  // Probes read out of the rules themselves, so this file holds no real place and no mark of its own.
  const place = (PLACE_NAMES as readonly string[])[0], city = /\(\?:([A-Za-z ]+)\|/.exec(SHIPPED_PLACES.source)?.[1] ?? '', brand = SCRUBBED[0].source.replace(/\\b/g, '')
  assert.ok(place.length > 2 && city.length > 3 && /^[a-z]+$/.test(brand), `${place}, ${city}, ${brand}`)
  assert.throws(() => noPlace(`a walk down ${place}`, 'a real place'))
  assert.throws(() => clean(`a day out in ${city}`, 'a real city'))
  assert.throws(() => clean(`an ${brand} pad`, 'a brand'))
  assert.equal(gate.markFindings([['src/08_Swarm/resident.ts', `an ${brand} pad`]], gate.loadPolicy()).length > 0, true, 'the licence gate reads a text handed to it')
})

test('two lists of 64 one-word parts: all different, none in both, a capital and small plain letters', () => {
  assert.equal(RESIDENT_PARTS, 64)
  assert.equal(RESIDENT_NAMES, 4096)
  assert.equal(RESIDENT_GIVEN.length, 64)
  assert.equal(RESIDENT_FAMILY.length, 64)
  assert.ok(Object.isFrozen(RESIDENT_GIVEN) && Object.isFrozen(RESIDENT_FAMILY))
  assert.equal(new Set(PARTS.map((p) => p.toLowerCase())).size, 128, 'no part twice, in one list or across the two')
  for (const p of PARTS) assert.match(p, /^[A-Z][a-z]{2,8}$/, p)
})

test('the two lists are chosen together: no two parts a slip apart, and no full name whose parts open or close alike', () => {
  const apart = (a: string, b: string): number => {
    let prev = Array.from({ length: b.length + 1 }, (_, j) => j)
    for (let i = 1; i <= a.length; i++) {
      const cur = [i]
      for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      prev = cur
    }
    return prev[b.length]
  }
  assert.equal(apart('kitten', 'sitting'), 3, 'the measure itself: letters changed, added or dropped')
  const low = (list: readonly string[]) => list.map((p) => p.toLowerCase())
  const given = low(RESIDENT_GIVEN), family = low(RESIDENT_FAMILY)
  for (let i = 0; i < 64; i++) {
    for (let j = i + 1; j < 64; j++) {
      assert.ok(apart(given[i], given[j]) >= 2, `${RESIDENT_GIVEN[i]} and ${RESIDENT_GIVEN[j]}: real names, two letters apart at least`)
      assert.ok(apart(family[i], family[j]) >= 3, `${RESIDENT_FAMILY[i]} and ${RESIDENT_FAMILY[j]}: made-up names, three apart at least`)
      assert.notEqual(family[i].slice(0, 4), family[j].slice(0, 4), `${RESIDENT_FAMILY[i]} and ${RESIDENT_FAMILY[j]} open alike`)
    }
  }
  // "Given Family" never echoes itself: not the same first three letters, not the same last three.
  for (let g = 0; g < 64; g++) {
    for (let f = 0; f < 64; f++) {
      assert.ok(apart(given[g], family[f]) >= 2, `${RESIDENT_GIVEN[g]} ${RESIDENT_FAMILY[f]}`)
      assert.ok(given[g].slice(0, 3) !== family[f].slice(0, 3) && given[g].slice(-3) !== family[f].slice(-3), `${RESIDENT_GIVEN[g]} ${RESIDENT_FAMILY[f]} echoes itself`)
    }
  }
  for (const p of RESIDENT_GIVEN) assert.ok(p.length >= 3 && p.length <= 7, p)
  for (const p of RESIDENT_FAMILY) assert.ok(p.length >= 4 && p.length <= 8, p)
})

test('every part is a name the city would keep: the roster keeps it as typed, the 14A screen admits it, and it is no skill, no Sloane', () => {
  for (const p of PARTS) {
    assert.equal(sanitizeAgentName(p), p, `${p}: the roster's own rule`)
    assert.ok(newIdentity(p), `${p}: a roster name`)
    assert.ok(screen(p).admissible, `${p}: the 14A screen`)
    assert.equal(skillNamed(p), null, `${p}: not a skill`)
    assert.ok(!(SKILLS as readonly string[]).some((s) => s.toLowerCase() === p.toLowerCase()), p)
    assert.ok(!WORDS.includes(p.toLowerCase()), `${p}: not a skill word`)
    assert.doesNotMatch(p, new RegExp(`^${CONCIERGE_NAME.slice(0, -1)}e?$`, 'i'), `${p}: not Sloane's name`)
  }
})

test('no part and no full name is a real place, a listed mark, a brand or a word the house lists refuse', () => {
  for (const p of PARTS) {
    clean(p, p)
    noPlace(p, p)
    assert.ok(BOOK.allowed(p), `${p}: the region maps' rule for a made-up name`)
    assert.equal(forbiddenWordIn(p), null, `${p}: no word the asset list refuses`)
  }
  assert.deepEqual(gate.markFindings([['src/08_Swarm/resident.ts', PARTS.join('\n')]], gate.loadPolicy()), [], 'the licence gate finds no listed mark among the parts')
  for (const row of ROWS) {
    clean(residentName(row), `row ${row}`)
    noPlace(residentName(row), `row ${row}`)
  }
  for (const row of ROWS) assert.ok(screen(residentName(row)).admissible, residentName(row))
})

test('a name is never heard as a request to hire: alone, beside any skill word, or in the lines the screen reader says', () => {
  for (const p of PARTS) {
    assert.equal(parseRequest(p), null, p)
    for (const w of WORDS) for (const said of [`${p} ${w}`, `${p} a ${w}`, `${p}, ${w}`, `${w} ${p}`]) {
      const alone = parseRequest(w)
      // The skill word alone may be a request; the name must add nothing to it.
      assert.equal(parseRequest(said), parseRequest(said.replace(p, 'Someone')), `"${said}" reads as "${w}" beside any other word (${alone})`)
    }
  }
  for (const row of ROWS) {
    const who = talkWho(row, null, null, null), name = residentName(row)
    for (const said of [name, `Talking to ${name}.`, `${name} walked on.`, `${name} had to go.`, `${name} went back to their day.`, `${name} is close enough to talk to: ahead.`, `Conversation with ${name}`, `Say to ${residentGiven(row)}`])
      assert.equal(parseRequest(said), null, said)
    assert.equal(parseRequest(`Talking to ${name}, ${who.skill} and ${who.skill2}.`), parseRequest(`Talking to ${who.label}, ${who.skill} and ${who.skill2}.`), `row ${row}: the lead reads as today's does`)
  }
})

test('rows 1 to 4,095 each have a name of their own, the same on every call; from row 4,096 the names come round', () => {
  const seen = new Map<string, number>()
  for (const row of ROWS) {
    const name = residentName(row)
    assert.equal(name, residentName(row))
    assert.equal(name, `${residentGiven(row)} ${RESIDENT_FAMILY[residentSlot(row) >>> 6]}`)
    assert.ok(!seen.has(name), `rows ${seen.get(name)} and ${row} share ${name}`)
    seen.set(name, row)
  }
  assert.equal(seen.size, 4095)
  assert.equal(new Set(ROWS.map(residentSlot)).size, 4095, 'one slot each')
  assert.ok(ROWS.every((r) => residentSlot(r) >= 0 && residentSlot(r) < 4096))
  for (const row of [1, 2, 1234, 4095, 4096, 5000, 59_999]) assert.equal(residentName(row + 4096), residentName(row), `row ${row} + 4096`)
  for (const bad of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.equal(residentSlot(bad), -1, String(bad))
    assert.equal(residentName(bad), '', String(bad))
    assert.equal(residentGiven(bad), '', String(bad))
  }
})

test('the formula is pinned by value: a change of it renames the city', () => {
  // Whole-number steps, written out again here: v = row mod 4096; v ^= v >>> 6; v = v * 2749 mod 4096; v ^= v >>> 5; v = v * 3237 mod 4096; v ^= v >>> 7.
  const slot = (row: number): number => {
    let v = row % 4096
    v ^= v >>> 6
    v = (v * 2749) % 4096
    v ^= v >>> 5
    v = (v * 3237) % 4096
    v ^= v >>> 7
    return v
  }
  for (const row of ROWS) assert.equal(residentSlot(row), slot(row), `row ${row}`)
  assert.equal(residentSlot(1234), 1880)
  assert.equal(residentName(1234), `${RESIDENT_GIVEN[1880 & 63]} ${RESIDENT_FAMILY[1880 >>> 6]}`)
})

test('a body says nothing about a name: each of the four bodies sees every given part and every family part', () => {
  for (const crowd of [2500, 4096]) for (let body = 0; body < 4; body++) {
    const given = new Set<number>(), family = new Set<number>()
    for (let row = 1; row < crowd; row++) if (row % 4 === body) {
      given.add(residentSlot(row) & 63)
      family.add(residentSlot(row) >>> 6)
    }
    assert.equal(given.size, 64, `body ${body} of ${crowd}: given parts`)
    assert.equal(family.size, 64, `body ${body} of ${crowd}: family parts`)
  }
})

test('every full name fits the label', () => {
  assert.equal(RESIDENT_NAME_MAX, 18)
  for (const g of RESIDENT_GIVEN) for (const f of RESIDENT_FAMILY) assert.ok(`${g} ${f}`.length <= RESIDENT_NAME_MAX, `${g} ${f}`)
})

test('one phrase for each activity code: 16 letters at most, plain words, the tiles\' own words for waiting, crossing and work', () => {
  assert.equal(NOW_MAX, 16)
  assert.deepEqual(Object.keys(NOW_PHRASE).map(Number).sort((a, b) => a - b), Object.values(ACTIVITY).sort((a, b) => a - b))
  for (const [name, code] of Object.entries(ACTIVITY)) {
    const p = nowPhrase(code)
    assert.match(p, /^[A-Z][a-z]+( [a-z]+){0,3}$/, `${name}: plain words, a capital first`)
    assert.ok(p.length <= NOW_MAX, `${name}: ${p}`)
    assert.ok(screen(p).admissible, p)
    clean(p, p)
    noPlace(p, p)
    assert.equal(parseRequest(p), null, p)
  }
  assert.equal(new Set(Object.values(NOW_PHRASE)).size, Object.keys(ACTIVITY).length, 'no two codes read the same')
  assert.equal(nowPhrase(ACTIVITY.routine), 'Out walking')
  assert.equal(nowPhrase(ACTIVITY.waiting), 'Waiting to cross')
  assert.equal(nowPhrase(ACTIVITY.crossing), 'Crossing')
  assert.equal(nowPhrase(ACTIVITY.steppingBack), 'Stepping back')
  assert.equal(nowPhrase(ACTIVITY.coming), 'Coming over')
  assert.equal(nowPhrase(ACTIVITY.interviewing), 'Standing by')
  assert.equal(nowPhrase(ACTIVITY.working), 'At work')
  assert.equal(nowPhrase(ACTIVITY.commuting), 'To or from work')
  for (const unknown of [-1, 8, 255, 1.5, Number.NaN]) assert.equal(nowPhrase(unknown), '', String(unknown))
})

test('a short name for every kind of workplace: 16 letters at most, made only of words from the room\'s own name', () => {
  assert.equal(ROOM_SHORT_MAX, 16)
  assert.deepEqual(Object.keys(ROOM_SHORT).sort(), [...WORKPLACE_KINDS].sort())
  const rooms = workplaces(1)
  assert.equal(new Set(Object.values(ROOM_SHORT)).size, WORKPLACE_KINDS.length, 'no two kinds read the same')
  for (const kind of WORKPLACE_KINDS) {
    const short = roomShort(kind), full = rooms.find((r) => r.kind === kind)?.name ?? ''
    assert.ok(full, `${kind}: the seed's rooms hold one`)
    assert.ok(short.length > 0 && short.length <= ROOM_SHORT_MAX, `${kind}: ${short}`)
    const words = new Set(full.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean))
    for (const w of short.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)) assert.ok(words.has(w), `${kind}: "${w}" is a word of "${full}"`)
    clean(short, short)
    assert.ok(screen(short).admissible, short)
  }
  for (const none of [null, undefined, '', 'toString', 'constructor', 'shop']) assert.equal(roomShort(none), '', String(none))
})

test('the second line: the skill, the phrase and a room at work, in 32 letters, the room kept before the skill', () => {
  assert.equal(NOW_LINE_MAX, 32)
  assert.equal(nowLine('Rust', { activity: ACTIVITY.routine, room: null }), 'Rust · Out walking')
  assert.equal(nowLine('Accessibility', { activity: ACTIVITY.waiting, room: null }), 'Accessibility · Waiting to cross', 'the longest skill with the longest phrase fits exactly')
  assert.equal('Accessibility · Waiting to cross'.length, NOW_LINE_MAX)
  assert.equal(nowLine('Rust', { activity: ACTIVITY.working, room: 'fleetBay' }), 'Rust · At work, Fleet Bay')
  assert.equal(nowLine('Accessibility', { activity: ACTIVITY.working, room: 'responseCenter' }), 'At work, Response Centre', 'too long with the skill: the room is kept')
  assert.equal(nowLine('Rust', { activity: ACTIVITY.working, room: null }), 'Rust · At work', 'at work with no room known')
  assert.equal(nowLine('Rust', { activity: ACTIVITY.crossing, room: 'fleetBay' }), 'Rust · Crossing', 'a room is named only for someone at work')
  assert.equal(nowLine('', { activity: ACTIVITY.routine, room: null }), 'Out walking')
  assert.equal(nowLine('A skill far too long to fit beside anything', { activity: ACTIVITY.routine, room: null }), 'Out walking')
  for (const nothing of [null, undefined, { activity: -1, room: null }, { activity: 99, room: 'fleetBay' }, { activity: Number.NaN, room: null }]) assert.equal(nowLine('Rust', nothing), '')
  for (const skill of SKILLS) for (const code of Object.values(ACTIVITY)) for (const room of [null, ...WORKPLACE_KINDS]) {
    const line = nowLine(skill, { activity: code, room })
    assert.ok(line.length > 0 && line.length <= NOW_LINE_MAX, line)
    assert.ok(line.includes(nowPhrase(code)), line)
    if (code === ACTIVITY.working && room) assert.ok(line.endsWith(`, ${roomShort(room)}`), line)
    else assert.equal(line, `${skill} · ${nowPhrase(code)}`)
    assert.equal(parseRequest(line), parseRequest(`${skill} · x`), `${line}: reads as the skill alone does`)
  }
})

test('with the switch off, what is shown is today\'s words exactly, whatever the person is doing', () => {
  const hired = newIdentity('Ada')
  assert.ok(hired)
  const people = [talkWho(1234, null, null, null), talkWho(1234, null, { skill: 'Rust', state: 'Active' }, null), talkWho(1234, null, { skill: 'Rust', state: 'Interviewing' }, null), talkWho(7, { ...hired, agent: 7 }, null, null)]
  for (const who of people) for (const doing of [null, undefined, { activity: ACTIVITY.working, room: 'fleetBay' }, { activity: ACTIVITY.routine, room: null }]) {
    const s = shownAs(who, false, doing)
    assert.deepEqual(s, { title: who.label, line: who.line, speaker: who.name, number: '' }, `${who.role}`)
    assert.ok(Object.isFrozen(s))
  }
  assert.equal(shownAs(people[0], false, null).title, `Pedestrian 1234 (${people[0].skill})`)
})

test('with the switch on: a passer-by and someone called over show their name; a hired agent keeps the roster\'s', () => {
  const stranger = talkWho(1234, null, null, null)
  const s = shownAs(stranger, true, { activity: ACTIVITY.routine, room: null })
  assert.deepEqual(s, { title: residentName(1234), line: `${stranger.skill} · Out walking`, speaker: residentGiven(1234), number: 'No. 1234' })
  assert.ok(Object.isFrozen(s))
  assert.doesNotMatch(`${s.title} ${s.line} ${s.speaker}`, /Pedestrian/)
  assert.equal(shownAs(stranger, true, null).line, stranger.line, 'nothing known of them: today\'s line under the name')
  assert.equal(shownAs(stranger, true, { activity: 99, room: null }).line, stranger.line)
  const active = talkWho(1234, null, { skill: 'Rust', state: 'Active' }, null), coming = talkWho(1234, null, { skill: 'Rust', state: 'Interviewing' }, null)
  assert.deepEqual(shownAs(active, true, { activity: ACTIVITY.interviewing, room: null }), { title: residentName(1234), line: 'Rust · with you', speaker: residentGiven(1234), number: 'No. 1234' })
  assert.equal(shownAs(coming, true, { activity: ACTIVITY.coming, room: null }).line, 'Rust · coming over')
  const hired = newIdentity('Ada')
  assert.ok(hired)
  const crew = talkWho(7, { ...hired, agent: 7 }, null, null)
  assert.deepEqual(shownAs(crew, true, { activity: ACTIVITY.working, room: 'fleetBay' }), { title: 'Ada', line: crew.line, speaker: 'Ada', number: '' })
  // The player's own row and a row that is not one keep today's words.
  for (const row of [0, -3]) {
    const odd = { ...stranger, row }
    assert.deepEqual(shownAs(odd, true, { activity: ACTIVITY.routine, room: null }), { title: odd.label, line: odd.line, speaker: odd.name, number: '' })
  }
})

test('the module is pure: types and the activity codes are all it imports, and it holds no clock, no chance and no page', () => {
  const src = source('src/08_Swarm/resident.ts')
  const imports = [...src.matchAll(/^import (type )?.* from '([^']+)'$/gm)].map((m) => `${m[1] ? 'type ' : ''}${m[2]}`).sort()
  assert.deepEqual(imports, ['../03_Spawn_Agents/skills.ts', 'type ../01_Initialize_World/interiors.ts', 'type ./talkLines.ts'])
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
  assert.doesNotMatch(code, /Math\.random|Date\.|performance\.|window|document|navigator|localStorage|throw /)
  assert.doesNotMatch(src, FORBIDDEN)
})
