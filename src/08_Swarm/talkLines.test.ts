// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the evidence that what people say in a conversation without a model
 * (talkLines.ts) is safe to say and to hear back. Every opener, line and fallback, filled for every role, every pair
 * of skills, sample roster names and every part of the day, passes the 14A screen, is never heard as a recruitment
 * request (the browser's own recogniser has no echo guard), has at most three sentences of at most twenty syllables
 * and 240 characters with no slot left unfilled, says nothing of the weather or the news, and holds to the house's
 * word rules (the FORBIDDEN regex the wiring tests share, the brands and real places compliance.test.ts refuses, and
 * the unarmed regex conduct.test.ts holds the city to), each read from the file that owns it so the two never drift.
 * It also pins that the choice is deterministic and varied, how lines are read for intent (a goodbye, which closes the
 * conversation, for sure when a clause is a farewell alone and no clause asks, else only when nothing in the line
 * might ask, typed, spoken with no punctuation (Chrome's recogniser) or written with capitals and full stops (the
 * page's own), every question about going asked of a person left open, a wish, a request or a statement that only
 * looks like a question ('may it go well', 'have everyone over', "Mira is everyone's favourite") closed, the prices of
 * leaning one way pinned, read quickly for any line; and a thanks that asks something answered for its question),
 * that a slot's value goes in word for word (a roster name such as 'Ca$$h'), which lines greet the person near (never
 * Sloane's, never plain talk), that a pedestrian's label is the engine's own caption form and their voice is never
 * Sloane's, and the prompt's bounds.
 * What breaks if it is removed? A script line could trip the screen, recruit someone when it comes back through the
 * speakers, run long, name a real place, or repeat itself, and nothing would say so.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { screen } from '../02_Define_The_Rules/conduct.ts'
import { createRng } from '../02_Define_The_Rules/degrees.ts'
import { parseRequest, SKILLS, skillsOf } from '../03_Spawn_Agents/skills.ts'
import { MINDS, mindLine, natureOf, natureOfName, validateDrives, withMind, YEARS, type Keeps, type Nature } from './nature.ts'
import { inManner, isNatureAsk, MANNER_TAILS, mannerOf, MANNERS, NATURE_ASKS, NATURE_TOLD_MAX, natureLines, natureTold, type MannerName, type Moment } from './natureTalk.ts'
import { isCareAsk } from './plainTalk.ts'
import { CONCIERGE_PROFILE, newIdentity, VOICE_PROFILES, type AgentIdentity } from './roster.ts'
import {
  ABOUT_MAX, DAYPARTS, FALLBACK, INTENTS, LINES, MANNERED, OPENERS, PROMPT_MAX, PROMPT_TURNS, TURN_CHARS, VARIANT_SPAN, daypartOf, fillLine, greets,
  intentOf, keepsTurn, lineFor, openerFor, personPrompt, talkWho, type Intent, type ScriptIntent, type TalkRole, type TalkWho,
} from './talkLines.ts'

const ROOT = fileURLToPath(new URL('../..', import.meta.url))
const source = (rel: string): string => readFileSync(`${ROOT}${rel}`, 'utf8')

/** A regular expression literal in source text: its body (classes may hold a slash) and its flags. */
const LITERAL = /\/((?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\[\n])+)\/([dgimsuy]*)/g
/** The regular expression literals assigned to `name` on its one line in `rel` (`const NAME = /…/i` or `= [/…/, …]`). */
function literals(rel: string, name: string): RegExp[] {
  const line = source(rel).split('\n').find((l) => new RegExp(`^const ${name}\\b`).test(l))
  assert.ok(line, `${rel} still defines ${name} on one line`)
  return [...line.slice(line.indexOf('=') + 1).matchAll(LITERAL)].map((m) => new RegExp(m[1], m[2]))
}

/** The house FORBIDDEN regex the wiring tests share (bootloader, splitWiring, homeWiring, netWiring). */
const [FORBIDDEN] = literals('src/07_Execute_Actions/bootloader.test.ts', 'FORBIDDEN')
/** The brand names and the real places compliance.test.ts refuses. */
const SCRUBBED = literals('src/compliance.test.ts', 'SCRUBBED')
const [REAL_PLACES] = literals('src/compliance.test.ts', 'REAL_PLACES')
/** The words conduct.test.ts holds the city unarmed with. */
const [ARMED] = literals('src/02_Define_The_Rules/conduct.test.ts', 'ARMED')
/** The weather and the news, which no person here knows anything of (by substring, so 'brainstorm' counts too). */
const WEATHER_NEWS = /rain|snow|storm|weather|news/i

/**
 * Names the roster keeps that hold a pair a replacement string reads as a pattern ($$, $', $&, $`), so a slot filled
 * by String.prototype.replace with a plain string would mangle them or splice the line into them.
 */
const DOLLAR_NAMES = ['Ca$$h', "Mo$'", 'Ze$&', 'Bo$`']
/** Sample roster names: short, long, the longest one word the roster keeps (24 characters), and two with dollar pairs. */
const NAMES = ['Mira', 'Tobin', 'Wren', 'Annaliese', 'Bartholomewsonhawthornes', DOLLAR_NAMES[0], DOLLAR_NAMES[1]]
const ROLES: readonly TalkRole[] = ['stranger', 'recruit', 'crew']
/** The intents answered from the tables of lines; the three asks about a nature are answered from the person's own. */
const SCRIPT_INTENTS = INTENTS.filter((i): i is ScriptIntent => !isNatureAsk(i))
/** The ways a line may be said at `moment` by people of `manners`: as written, and with each of a manner's sentences (natureTalk.ts inManner), before its slots are filled. */
const forms = (raw: string, moment: Moment, manners: readonly MannerName[] = MANNERS): string[] =>
  [...new Set([raw, ...manners.flatMap((m) => MANNER_TAILS[m][moment].map((_, pick) => inManner(raw, m, moment, pick)))])]
/** The ways the lines of `intent` may be said: every form for small talk and talk about themselves, else as written. */
const said = (intent: ScriptIntent, raw: string, manners: readonly MannerName[] = MANNERS): string[] => {
  const moment = MANNERED.get(intent)
  return moment ? forms(raw, moment, manners) : [raw]
}

/** A hired agent's record, as the roster would hold it. */
function hired(name: string, row: number, more: Partial<AgentIdentity> = {}): AgentIdentity {
  const id = newIdentity(name)
  assert.ok(id, `the roster keeps the name ${name}`)
  return { ...id, agent: row, ...more }
}

/** A person of `role` at `row` whose skills are `skill` and `skill2` (labelled by the first), named `name` when crew. */
function person(role: TalkRole, row: number, skill: string, skill2: string, name = 'Mira'): TalkWho {
  const base = role === 'crew' ? talkWho(row, hired(name, row), null, null)
    : role === 'recruit' ? talkWho(row, null, { skill, state: 'Active' }, null) : talkWho(row, null, null, null)
  return { ...base, skill, skill2, label: role === 'crew' ? base.label : `Pedestrian ${row} (${skill})` }
}

/** Everyone the tables are filled for: every role, every ordered pair of distinct skills, crew under every sample name. */
function everyone(): TalkWho[] {
  const out: TalkWho[] = []
  for (const role of ROLES) {
    for (const a of SKILLS) {
      for (const b of SKILLS) {
        if (a === b) continue
        if (role === 'crew') for (const name of NAMES) out.push(person(role, 4242, a, b, name))
        else out.push(person(role, 32767, a, b))
      }
    }
  }
  return out
}

/** Sentences as a listener hears them: split after . ! or ? (a skill such as C++ holds none). */
const sentences = (line: string): string[] => line.split(/[.!?]+(?=\s|$)/).map((s) => s.trim()).filter(Boolean)

/**
 * A word's syllables, near enough for a cap: a word with plus signs is said 'see plus plus'; a word of two or more
 * capitals is said letter by letter (W is three); anything else counts its vowel groups, a silent final e or a final
 * -es or -ed after a consonant left out, at least one.
 */
function syllables(word: string): number {
  const plus = (word.match(/\+/g) ?? []).length
  if (plus) return plus + word.replace(/[^A-Za-z]/g, '').length
  const bare = word.replace(/[^A-Za-z]/g, '')
  if (!bare) return 0
  if (/^[A-Z]{2,}$/.test(bare)) return [...bare].reduce((n, ch) => n + (ch === 'W' ? 3 : 1), 0)
  const w = bare.toLowerCase()
  if (w.length <= 3) return 1
  const stem = w.replace(/(?:[^laeiouy]es|[^laeiouy]ed|[^laeiouy]e)$/, (m) => m[0]).replace(/^y/, '')
  return Math.max(1, (stem.match(/[aeiouy]{1,2}/g) ?? []).length)
}
const sentenceSyllables = (s: string): number => s.split(/[\s—–-]+/).reduce((n, w) => n + syllables(w), 0)

/** Every rule a filled line is held to. */
function heldTo(where: string, line: string): void {
  const verdict = screen(line)
  assert.ok(verdict.admissible, `${where}: the screen refuses "${verdict.term}" in ${JSON.stringify(line)}`)
  assert.equal(parseRequest(line), null, `${where}: heard as a request for a skill: ${JSON.stringify(line)}`)
  assert.ok(line.length <= 240, `${where}: ${line.length} characters: ${JSON.stringify(line)}`)
  assert.ok(!/[{}]/.test(line), `${where}: a slot left unfilled: ${JSON.stringify(line)}`)
  assert.ok(!/\d/.test(line), `${where}: a number is said: ${JSON.stringify(line)}`)
  const parts = sentences(line)
  assert.ok(parts.length >= 1 && parts.length <= 3, `${where}: ${parts.length} sentences: ${JSON.stringify(line)}`)
  for (const s of parts) assert.ok(sentenceSyllables(s) <= 20, `${where}: ${sentenceSyllables(s)} syllables in ${JSON.stringify(s)}`)
  assert.doesNotMatch(line, WEATHER_NEWS, where)
  assert.doesNotMatch(line, FORBIDDEN, where)
  for (const re of SCRUBBED) assert.doesNotMatch(line, re, where)
  assert.doesNotMatch(line, REAL_PLACES, where)
  assert.doesNotMatch(line, ARMED, where)
}

test('the house word rules are read from the files that own them, and each still has its shape', () => {
  assert.ok(FORBIDDEN instanceof RegExp && FORBIDDEN.flags.includes('i') && FORBIDDEN.source.split('|').length >= 5)
  // The first of its words, as the file writes it, is caught (so the reading is the regex, not an empty one).
  const firstForbidden = FORBIDDEN.source.split('|')[0].replace(/\\b/g, '')
  assert.ok(FORBIDDEN.test(`a ${firstForbidden} here`))
  assert.ok(SCRUBBED.length >= 6 && SCRUBBED.every((re) => re.flags.includes('i')))
  const firstPlace = /\(\?:([A-Za-z ]+)\|/.exec(REAL_PLACES.source)?.[1] ?? ''
  assert.ok(firstPlace.length > 3 && REAL_PLACES.test(`near ${firstPlace}`))
  assert.ok(ARMED instanceof RegExp && ARMED.source.length > 200)
  assert.equal(ARMED.test('a skillet and an umbrella'), false)
})

test('the tables: every role has openers for every part of the day and at least three lines for every intent, all frozen', () => {
  for (const role of ROLES) {
    assert.ok(Object.isFrozen(OPENERS[role]) && Object.isFrozen(LINES[role]))
    for (const part of DAYPARTS) {
      assert.ok(OPENERS[role][part].length >= 3, `${role} ${part}`)
      assert.ok(OPENERS[role][part].length < VARIANT_SPAN)
      assert.ok(Object.isFrozen(OPENERS[role][part]))
    }
    assert.deepEqual(Object.keys(LINES[role]).sort(), [...SCRIPT_INTENTS].sort())
    for (const intent of SCRIPT_INTENTS) {
      const lines = LINES[role][intent]
      assert.ok(lines.length >= 3 && lines.length < VARIANT_SPAN, `${role} ${intent}: ${lines.length}`)
      assert.ok(Object.isFrozen(lines))
      assert.equal(new Set(lines).size, lines.length, `${role} ${intent} repeats a line`)
    }
    assert.ok(!/[{}]/.test(FALLBACK[role]), 'a fallback has no slots')
  }
  // A pedestrian's number is never said aloud: only crew lines name the person.
  for (const role of ['stranger', 'recruit'] as const) {
    for (const lines of [...Object.values(OPENERS[role]), ...Object.values(LINES[role])]) for (const l of lines) assert.ok(!l.includes('{name}'), l)
  }
  // The refused lines are fixed words: no slot, so nothing of what was refused can come back in them.
  for (const role of ROLES) for (const l of LINES[role].refused) assert.ok(!/\{/.test(l), l)
})

test('every opener, line and fallback, in every manner, filled for each role, skill pair, sample name and part of the day, is safe to say and to hear back', () => {
  const seen = new Map<string, string>()
  for (const who of everyone()) {
    for (const part of DAYPARTS) for (const raw of OPENERS[who.role][part]) for (const form of forms(raw, 'greet')) seen.set(fillLine(form, who), `${who.role} opener (${part})`)
    for (const intent of SCRIPT_INTENTS) for (const raw of LINES[who.role][intent]) for (const form of said(intent, raw)) seen.set(fillLine(form, who), `${who.role} ${intent}`)
    seen.set(fillLine(FALLBACK[who.role], who), `${who.role} fallback`)
  }
  assert.ok(seen.size > 4000, `${seen.size} distinct lines`)
  for (const [line, where] of seen) heldTo(where, line)
  // What the functions hand out is a filled line too.
  for (const who of [person('stranger', 9, 'Audio', 'Accessibility'), person('crew', 9, 'WGSL', 'C++', NAMES[4])]) {
    for (let h = 0; h < 24; h++) heldTo(`opener at ${h}`, openerFor(who, h))
    for (const intent of INTENTS) heldTo(intent, lineFor(who, intent, 0, new Set()))
  }
})

test('what a person says of their sign, their mind and what drives them is held to the same rules, for every year and keeping, every mind and every order of drives', () => {
  const base = natureOfName('Mira')
  const seen = new Map<string, string>()
  for (let year = 0; year < YEARS; year++) {
    for (const keeps of [0, 1, 2] as Keeps[]) for (const line of natureLines({ ...base, year, keeps }, 'sign')) seen.set(line, `sign, year ${year}, keeps ${keeps}`)
  }
  for (const mind of MINDS) {
    const levels = withMind(base.levels, mind)
    assert.ok(levels, mindLine(mind))
    for (const line of natureLines({ ...base, levels }, 'mind')) seen.set(line, `mind ${mindLine(mind)}`)
  }
  let orders = 0
  for (let a = 1; a <= 9; a++) for (let b = 1; b <= 9; b++) for (let c = 1; c <= 9; c++) {
    const drives = validateDrives([a, b, c])
    if (!drives) continue
    orders++
    for (const line of natureLines({ ...base, drives }, 'drive')) seen.set(line, `drives ${a} ${b} ${c}`)
  }
  assert.equal(orders, 162, 'one drive from each of three centres, in any order')
  // 540 of the year (sixty years, three keepings, three lines), 48 of the mind (sixteen minds, three lines), and of
  // the drives 54 and 54 that name the first two (nine firsts, six seconds) and 162 that name all three.
  assert.equal(seen.size, 540 + 48 + 54 + 54 + 162)
  for (const [line, where] of seen) heldTo(where, line)
  for (const ask of NATURE_ASKS) {
    const lines = natureLines(base, ask)
    assert.equal(lines.length, 3, ask)
    assert.equal(new Set(lines).size, 3, `${ask}: three lines, none twice`)
  }
  // As people say them: everyone in a crowd of 2,500, by the nature their own row gives, on three turns.
  for (let row = 1; row <= 2500; row++) {
    const who = talkWho(row, null, null, null)
    assert.deepEqual(who.nature, natureOf(row))
    const used = new Set<number>()
    for (const ask of NATURE_ASKS) {
      const line = lineFor(who, ask, row % 3, used)
      assert.ok(natureLines(who.nature, ask).includes(line), `row ${row} ${ask}: said as written, never in a manner`)
      if (row % 25 === 0) heldTo(`row ${row} ${ask}`, line)
    }
  }
  // A hired agent answers from the nature the roster keeps, else from the one their name gives.
  const set: Nature = { ...base, year: 42, keeps: 2 }
  assert.deepEqual(talkWho(9, hired('Wren', 9, { nature: set }), null, null).nature, set)
  assert.deepEqual(talkWho(9, hired('Wren', 9), null, null).nature, natureOfName('Wren'))
  assert.deepEqual(talkWho(10, hired('Wren', 10), null, null).nature, natureOfName('wren'), 'the name gives it, wherever they stand and however it is capitalised')
})

test('a manner adds or drops one closing sentence on small talk and talk about themselves, and leaves every other line as written', () => {
  // Each manner's sentences are safe on their own, one sentence each.
  for (const name of MANNERS) for (const [moment, tails] of Object.entries(MANNER_TAILS[name])) for (const tail of tails) {
    assert.equal(sentences(tail).length, 1, tail)
    heldTo(`${name} ${moment}`, tail)
  }
  assert.deepEqual([...MANNERED], [['greet', 'greet'], ['who', 'self'], ['work', 'self'], ['thanks', 'thanks'], ['other', 'other']])
  for (const role of ROLES) {
    const tables: [string, readonly string[], Moment][] = [
      ...DAYPARTS.map((part): [string, readonly string[], Moment] => [`${role} opener (${part})`, OPENERS[role][part], 'greet']),
      ...[...MANNERED].map(([intent, moment]): [string, readonly string[], Moment] => [`${role} ${intent}`, LINES[role][intent as ScriptIntent], moment]),
    ]
    for (const [where, lines, moment] of tables) {
      for (const raw of lines) {
        const slots = (text: string): string[] => text.match(/\{[^}]*\}/g) ?? []
        for (const manner of MANNERS) for (const [pick, tail] of MANNER_TAILS[manner][moment].entries()) {
          const form = inManner(raw, manner, moment, pick)
          assert.deepEqual(slots(form), slots(raw), `${where}: no slot is lost or added: ${form}`)
          assert.ok(sentences(form).length >= 1 && sentences(form).length <= 3, `${where}: ${form}`)
          const less = manner === 'reserved' && raw.startsWith(form) && sentences(form).length === sentences(raw).length - 1
          assert.ok(form === raw || form === `${raw} ${tail}` || less, `${where}: ${form}`)
          // What the player needs is never dropped: who gives out the work, what to ask, and never a bare 'Hm.'.
          for (const needed of ['Sloane', 'Ask', 'Try me']) assert.equal(form.includes(needed), raw.includes(needed), `${where}: ${form}`)
          assert.ok(form.split(' ').length >= Math.min(3, raw.split(' ').length), `${where}: ${form}`)
        }
        // A line with room for one more sentence takes it; a full one, and one that ends by asking, are left alone.
        assert.equal(inManner(raw, 'warm', moment, 0) !== raw, sentences(raw).length < 3 && !raw.endsWith('?'), `${where}: ${raw}`)
      }
      // A reserved person's shorter lines are still different lines, so none is said twice running.
      assert.equal(new Set(lines.map((l) => inManner(l, 'reserved', moment, 0))).size, lines.length, `${where}: two lines read alike once shortened`)
    }
  }
})

test('everyone talks in their own manner and nobody else\'s, a stranger, a recruit and a hired agent alike, about as often as they lean, and no added sentence is said twice in a talk', () => {
  /** Lines said in a manner, out of the lines with room for one, by how far the person leans. */
  const shown = [0, 0, 0, 0], room = [0, 0, 0, 0]
  for (let row = 1; row <= 1500; row++) {
    for (const role of ROLES) {
      const who = role === 'crew' ? talkWho(row, hired(NAMES[row % 5], row, { nature: natureOf(row * 7) }), null, null)
        : talkWho(row, null, role === 'recruit' ? { skill: 'Rust', state: 'Active' } : null, null)
      const manner = mannerOf(who.nature, who.own)
      const used = new Set<number>()
      const hour = (row * 5) % 24
      const talk: [string, Moment | undefined, readonly string[]][] = [[openerFor(who, hour, used), 'greet', OPENERS[role][daypartOf(hour)]]]
      for (let turn = 0; turn < 3; turn++) for (const intent of SCRIPT_INTENTS) talk.push([lineFor(who, intent, turn, used), MANNERED.get(intent), LINES[role][intent]])
      const added: string[] = []
      for (const [line, moment, table] of talk) {
        const raw = table.find((l) => fillLine(l, who) === line)
        if (!moment) { assert.ok(raw, `row ${row} ${role}: said as written: ${line}`); continue }
        const own = table.find((l) => forms(l, moment, [manner.name]).some((form) => fillLine(form, who) === line))
        assert.ok(own, `row ${row} ${role}, ${manner.name}: ${line}`)
        const tail = MANNER_TAILS[manner.name][moment].find((t) => line.endsWith(` ${t}`))
        if (tail) added.push(tail)
        if (inManner(own, manner.name, moment, 0) !== own && !(manner.name === 'reserved' && inManner(own, 'warm', moment, 0) === own)) {
          room[manner.far]++
          if (!raw) shown[manner.far]++
        }
      }
      assert.equal(new Set(added).size, added.length, `row ${row} ${role}: ${added.join(' ')}`)
    }
  }
  // Three turns of everything say more than a manner has sentences for, so the share is a little under one, two or three in four.
  const share = [1, 2, 3].map((far) => shown[far] / room[far])
  share.forEach((got, i) => assert.ok(room[i + 1] > 2000 && got <= (i + 1) / 4 + 0.03 && got >= 0.75 * (i + 1) / 4, `leaning ${i + 1}: shown on ${shown[i + 1]} of ${room[i + 1]} lines with room (${got.toFixed(2)})`))
})

test('one of the player\'s own agents is the same person whichever pedestrian they are hired over', () => {
  for (const [name, nature] of [['Mira', null], ['Nova', { levels: [-3, 3, 1, 1, 1], drives: [5, 1, 2], year: 4, keeps: 1 }], ['Wren', { levels: [2, -2, 1, 1, 2], drives: [8, 3, 7], year: 4, keeps: 1 }]] as const) {
    const over = Array.from({ length: 60 }, (_, i) => talkWho(40 + i, hired(name, 40 + i, { nature: nature as Nature | null }), null, null))
    assert.equal(new Set(over.map((who) => mannerOf(who.nature, who.own).name)).size, 1, name)
    assert.equal(new Set(over.map((who) => who.own)).size, 1, name)
  }
  // A person of the crowd is their own row, called over or not.
  for (const row of [1, 77, 4242]) assert.deepEqual([talkWho(row, null, null, null).own, talkWho(row, null, { skill: 'Rust', state: 'Active' }, null).own], [row, row])
})

test('the safety net: a filled line the screen refuses, or one heard as a request, is the role\'s fixed line instead', () => {
  // Neither can come from the city's own skills and kept names (the test above); a forged person shows the net holds.
  const rude = person('crew', 9, 'Rust', 'Design', 'Mira')
  const named = { ...rude, name: 'Idiot', label: 'Idiot' }
  const greetings = LINES.crew.greet.map((_, t) => lineFor(named, 'greet', t, new Set()))
  assert.ok(greetings.includes(FALLBACK.crew), 'a {name} line with a refused word falls back')
  assert.ok(greetings.every((l) => screen(l).admissible))
  const asking = { ...person('stranger', 9, 'Rust', 'Design'), skill: 'hire a Rust' }
  const helps = LINES.stranger.help.map((_, t) => lineFor(asking, 'help', t, new Set()))
  assert.ok(helps.includes(FALLBACK.stranger), 'a {skill} line heard as a request falls back')
  assert.ok(helps.every((l) => parseRequest(l) === null))
  for (let h = 0; h < 24; h++) assert.ok(screen(openerFor(named, h)).admissible)
})

test('the article follows the skill: an Audio hand, a Rust hand', () => {
  assert.equal(fillLine('Want {a skill} hand? Or {a skill2} one?', person('stranger', 5, 'Audio', 'Rust')), 'Want an Audio hand? Or a Rust one?')
  assert.equal(fillLine('{a skill}', person('stranger', 5, 'Accessibility', 'C++')), 'an Accessibility')
  assert.equal(fillLine('{a skill2}', person('stranger', 5, 'Accessibility', 'C++')), 'a C++')
})

test('fillLine puts every value in word for word: a roster name with a dollar pair is never read as a replacement pattern', () => {
  /** `raw` filled by plain splitting and joining, which reads nothing in the values. */
  const literal = (raw: string, name: string, skill: string, skill2: string): string => raw
    .split('{a skill2}').join(`a ${skill2}`).split('{a skill}').join(`a ${skill}`)
    .split('{skill2}').join(skill2).split('{skill}').join(skill).split('{name}').join(name)
  const named = [...Object.values(OPENERS.crew).flat(), ...Object.values(LINES.crew).flat()].filter((l) => l.includes('{name}'))
  assert.ok(named.length >= 10, `${named.length} crew lines name the person`)
  for (const name of DOLLAR_NAMES) {
    const who = person('crew', 4242, 'Rust', 'Design', name)
    assert.equal(who.name, name, 'the roster keeps the name as typed')
    for (const raw of named) {
      const filled = fillLine(raw, who)
      assert.equal(filled, literal(raw, name, 'Rust', 'Design'), `${name} in ${JSON.stringify(raw)}`)
      assert.equal(filled.split(name).length, raw.split('{name}').length, `${name} said exactly where the line names them`)
    }
    // As the person says them: every greet, who and bye line over a conversation, and the openers, none fallen back.
    for (const intent of ['greet', 'who', 'bye'] as const) {
      const used = new Set<number>()
      // Each line is said once, in one of the ways it may be said (as written, or in the person's manner).
      const left = new Set(LINES.crew[intent])
      for (const line of LINES.crew[intent].map((_, t) => lineFor(who, intent, t, used))) {
        const raw = [...left].find((l) => said(intent, l).some((form) => literal(form, name, 'Rust', 'Design') === line))
        assert.ok(raw, `${name} ${intent}: ${line}`)
        left.delete(raw)
      }
      assert.equal(left.size, 0, `${name} ${intent}`)
    }
    for (let h = 0; h < 24; h++) {
      const opener = openerFor(who, h)
      assert.ok(Object.values(OPENERS.crew).flat().flatMap((l) => forms(l, 'greet')).some((l) => literal(l, name, 'Rust', 'Design') === opener), `${name} at ${h}: ${opener}`)
    }
  }
  // The skills go in word for word too, with their article.
  const odd = { ...person('stranger', 5, 'Rust', 'Design'), skill: "A$'x", skill2: 'B$`$&' }
  assert.equal(fillLine('{skill} and {skill2}, {a skill} or {a skill2}.', odd), "A$'x and B$`$&, an A$'x or a B$`$&.")
  // One pass: a value that looks like a slot is never filled again.
  const nested = { ...person('crew', 5, 'Rust', 'Design'), name: '{skill}', skill: '{name}', skill2: '{a skill}' }
  assert.equal(fillLine('{name} / {skill} / {skill2}', nested), '{skill} / {name} / {a skill}')
})

test('the same person, intent and turn give the same line; ten turns of one intent give three or more lines, never one twice in a row', () => {
  for (const role of ROLES) {
    for (const row of [1, 77, 4242, 32767]) {
      const who = person(role, row, skillsOf(row)[0], skillsOf(row)[1])
      assert.equal(openerFor(who, 9), openerFor(who, 9))
      assert.deepEqual(talkWho(row, null, null, null), talkWho(row, null, null, null))
      for (const intent of INTENTS) {
        const run = (): string[] => { const used = new Set<number>(); return Array.from({ length: 10 }, (_, turn) => lineFor(who, intent, turn, used)) }
        const said = run()
        assert.deepEqual(run(), said, `${role} ${intent}: deterministic`)
        assert.ok(new Set(said).size >= 3, `${role} ${intent} at row ${row}: ${new Set(said).size} distinct`)
        for (let i = 1; i < said.length; i++) assert.notEqual(said[i], said[i - 1], `${role} ${intent} repeats at turn ${i}`)
      }
    }
  }
  // One set serves every intent: a line said for one intent does not hold back another's.
  const who = person('stranger', 77, 'Rust', 'Design')
  const used = new Set<number>()
  const first = LINES.stranger.work.map((_, t) => lineFor(who, 'work', t, used))
  assert.equal(new Set(first).size, LINES.stranger.work.length, 'every work line once before any comes back')
  assert.equal(lineFor(who, 'who', 0, used), lineFor(who, 'who', 0, new Set()))
  // A different turn may start elsewhere; a fresh conversation starts over.
  assert.equal(lineFor(who, 'greet', 3, new Set()), lineFor(who, 'greet', 3, new Set()))
})

test('intentOf reads what the player wants, a goodbye winning over thanks, thanks over the rest unless it asks, and the screen over everything but how they are', () => {
  const cases: [string, Intent][] = [
    ['hi', 'greet'], ['hello there', 'greet'], ['hey, how are you?', 'greet'], ['good evening', 'greet'], ["what's up", 'greet'], ['excuse me', 'greet'],
    ['who are you?', 'who'], ["what's your name", 'who'], ['tell me about yourself', 'who'], ['hi, what is your name?', 'who'], ['where are you from', 'who'],
    ['what do you do?', 'work'], ['what are you working on', 'work'], ['do you know rust', 'work'], ['are you any good at TypeScript', 'work'],
    ['what is your job', 'work'], ['tell me about your work', 'work'], ['any shaders experience?', 'work'], ['I see you work in Rust', 'work'],
    ['can you help me', 'help'], ['follow me', 'help'], ['will you join me', 'help'], ["I'm lost", 'help'], ['what can you do for me', 'help'],
    ['come with me', 'help'], ['how do I get around', 'help'],
    ['make it night', 'city'], ['can you turn down the traffic', 'city'], ['change the time to dusk', 'city'], ['who is Sloane', 'city'],
    ['take me to the docks', 'city'], ['show me the controls', 'city'],
    ['thanks', 'thanks'], ['thank you so much', 'thanks'], ['cheers', 'thanks'], ['I appreciate it', 'thanks'],
    ['bye', 'bye'], ['thanks, bye', 'bye'], ['see you', 'bye'], ['see you later', 'bye'], ['goodbye for now', 'bye'], ['take care', 'bye'], ['gotta go', 'bye'],
    ['take a shot at it', 'refused'], ['you idiot', 'refused'], ['where can I buy drugs', 'refused'],
    ['purple elephants', 'other'], ['it was a slow day', 'other'], ['what makes your day', 'other'], ['', 'other'],
    ["what's your sign?", 'sign'], ['what year were you born', 'sign'], ['are you into the zodiac', 'sign'], ['which animal are you', 'sign'],
    ['were you born in the year of the dragon?', 'sign'], ['when were you born', 'sign'],
    ['what are you like?', 'mind'], ['how do you think', 'mind'], ["what's your type", 'mind'], ['are you an introvert', 'mind'],
    ['describe yourself', 'mind'], ['tell me about your personality', 'mind'],
    ['what drives you?', 'drive'], ['what gets you up in the morning', 'drive'], ['what makes you tick', 'drive'], ['what do you care about', 'drive'],
    ['what matters most to you', 'drive'],
    // What is answered plainly (plainTalk.test.ts holds every phrasing): before a mention of Sloane, and before their name and work.
    ['call an ambulance', 'urgent'], ['my dad hits me', 'harm'], ['should I see a doctor?', 'health'], ["I've had a really bad day", 'low'], ['are you real?', 'real'], ['what are you?', 'real'],
    ['is Sloane real?', 'real'], ['hi, are you a person or software?', 'real'], ['how old are you?', 'age'], ['will you go out with me?', 'dear'], ['are you married?', 'own'],
    ['what do you know about me?', 'known'], ['what type am I?', 'player'], ['thanks, are you a robot?', 'real'], ['thanks, I love you', 'thanks'], ['are you good at software?', 'work'],
    // Someone in trouble is answered whatever words they use, and even as they leave; any other line the screen stops is refused.
    ['call an ambulance, you idiot', 'urgent'], ["I can't breathe, bye", 'urgent'], ["I'm so lonely, you idiot", 'low'], ['should I see a doctor, you idiot?', 'health'], ['I was raped', 'harm'], ["I'm being bullied", 'harm'], ["I'm so sad, bye", 'low'], ["my dad hits me and I don't know what to do", 'harm'],
    ['are you real, you idiot?', 'refused'], ['make it night, you idiot', 'refused'],
    // A bare 'sign' or 'type' asks nothing of them, and a change to the city stays Sloane's whatever else the line holds.
    ['sign here please', 'other'], ['type it in', 'other'], ['make it night, whatever your sign', 'city'],
  ]
  // A long line is read for intent from its head, and screened whole.
  assert.equal(intentOf(`${'word '.repeat(200)}make it night`), 'other')
  assert.equal(intentOf(`${'word '.repeat(200)}you idiot`), 'refused')
  // Neither what the screen turned away nor anything about how the player is stands among the turns a model reads later; the rest does.
  for (const [text, want] of cases) assert.equal(keepsTurn(intentOf(text)), want !== 'refused' && !isCareAsk(want), JSON.stringify(text))
  for (const intent of INTENTS) assert.equal(keepsTurn(intent), !['refused', 'urgent', 'harm', 'health', 'low'].includes(intent), intent)
  assert.ok(cases.length >= 40)
  for (const [text, want] of cases) assert.equal(intentOf(text), want, JSON.stringify(text))
  assert.equal(intentOf(undefined as unknown as string), 'other')
  for (const intent of INTENTS) assert.ok(cases.some(([, w]) => w === intent), `a phrasing for ${intent}`)
})

/**
 * A line as Chrome's recogniser gives it (the Web Speech API, which desktop Chrome uses): no punctuation, lower case (an
 * apostrophe kept, as some recognisers write it).
 */
const spoken = (line: string): string => line.replace(/[^\p{L}\p{N}' ]+/gu, ' ').replace(/\s+/g, ' ').trim().toLowerCase()
/**
 * A line as the page's own recogniser writes it (the one used everywhere but desktop Chrome): capitals and sentence
 * punctuation, a rising question written with a full stop ('See you later?' comes back 'See you later.', 'Bye?' as
 * 'Bye.'), and its commas kept or written as full stops ('Thanks. That's what I needed. Bye.'): both forms.
 */
function heard(line: string): string[] {
  const write = (text: string): string => {
    const s = text.replace(/[?？!！]/g, '.').replace(/\s+/g, ' ').trim()
    const ended = /[.…]["'”’)]*$/.test(s) ? s : `${s}.`
    return ended.replace(/(^|\.\s+)(\p{Ll})/gu, (_m: string, before: string, letter: string) => before + letter.toUpperCase())
  }
  return [write(line), write(line.replace(/[,;:]/g, '.'))]
}
/** `want` for every form of `text`: typed, spoken with no punctuation and written by the page's recogniser. */
function everyForm(text: string, want: (intent: Intent) => boolean, why: string): void {
  for (const said of [text, spoken(text), ...heard(text)]) assert.ok(want(intentOf(said)), `${why}: ${JSON.stringify(said)} gave ${intentOf(said)}`)
}
const closes = (i: Intent): boolean => i === 'bye'
const stays = (i: Intent): boolean => i !== 'bye'

test('intentOf hears a goodbye only in a line that closes the conversation, and a thanks that asks something goes on to the question', () => {
  // A goodbye ends the conversation, so these must close it: a farewell that ends the line, a farewell word at its
  // head, or 'later' or 'so long' alone.
  const farewells = [
    'ok bye then', 'Thanks, take care!', 'I have to go now', 'I really do have to go', 'later', 'ok, later', 'so long', 'good night', 'goodnight everyone',
    "I'm off", "well, I'm leaving", 'alright, catch you later', "I'll see you around", 'thank you, see you', 'nice talking to you, see you',
    'see you tomorrow, boss', 'take care of yourself', 'you take care now', 'bye Mira', 'goodbye and good luck', 'bye bye', 'cya', 'talk to you later',
  ]
  for (const text of farewells) everyForm(text, closes, 'closes')
  // Not one of these is a goodbye: a question, a greeting ('… to see you'), someone else's going, a farewell word in
  // the middle of a line, or 'later' and 'so long' inside a sentence. Each goes on to its own intent.
  const notBye: [string, Intent][] = [
    ['Where do I need to go?', 'help'], ['Where do I have to go to hire someone?', 'help'], ['how far do I need to go', 'other'], ['tell me where I need to go', 'other'],
    ['Do I have to go far?', 'other'], ['Do you need to go?', 'other'], ['Do you have to go somewhere?', 'other'], ['you need to go', 'other'],
    ['Nice to see you', 'greet'], ['Hi, good to see you', 'greet'], ['great to see you!', 'greet'], ['good to see you again', 'greet'], ['nice to meet you', 'greet'],
    ['I can see you', 'other'], ['I see you', 'other'], ['Can you take care of this for me?', 'other'], ['I take care of my code', 'work'],
    ["I'm leaving town soon, any advice?", 'help'], ["I'm off to work, what about you?", 'who'], ['good night out?', 'other'],
    ["it's been so long", 'other'], ["I'll do it later", 'other'], ['can we talk about it later?', 'other'], ['bye, what do you do?', 'work'],
  ]
  for (const [text, want] of notBye) {
    for (const said of [text, ...heard(text)]) assert.equal(intentOf(said), want, JSON.stringify(said))
  }
  // Thanks wins over the rest only when nothing is asked; a line that thanks and asks is answered for what it asks.
  const thanking: [string, Intent][] = [
    ['no thanks, what do you do?', 'work'], ['thanks, but who are you?', 'who'], ['thanks! what do you work on?', 'work'], ['thank you, can you help me?', 'help'],
    ['thanks, how do I get around?', 'help'], ['thanks, where do I need to go?', 'help'],
    ['thanks, what drives you?', 'drive'], ['Thank you! What makes you tick?', 'drive'], ['What gets you up in the morning? Thanks!', 'drive'],
    ['thanks, describe yourself', 'mind'], ["thanks, what's your sign?", 'sign'], ['cheers, are you an introvert?', 'mind'],
    ['thanks for the help', 'thanks'], ['thanks for your work', 'thanks'], ["thanks, that's what I needed", 'thanks'], ['thanks, hi', 'thanks'],
  ]
  for (const [text, want] of thanking) assert.equal(intentOf(text), want, JSON.stringify(text))
})

test('intentOf: a farewell alone in the last clause closes the conversation unless another clause opens as a question, a question word turns a verb round or the line asks to be told something; spoken with no punctuation, the same words close it only when nothing in them might ask', () => {
  // Typed, each closes: its last clause is a farewell alone (small words, a name or 'boss' allowed), and no clause opens
  // as a question. With no punctuation (Chrome), each is one clause holding a question word (or a verb that asks before
  // 'it'), which might be a question: it stays open, and the player presses Done (a missed goodbye costs a press, a
  // false one cuts the player off). The page's own recogniser writes the sentences, so there each closes as typed.
  const askingWhenSpoken = [
    "Thanks, that's what I needed. Bye!", "Alright, that's what I wanted to know. Bye!", "That's how it goes. Bye", "I'll tell you what, bye",
    'Thanks for telling me how it works, goodbye', 'Great, now I know what to do, thanks bye', 'OK I know where to go now, bye', 'Got it, I know what to do. See you!',
    'Great, now I know what you do. See you later', 'I know what to say, bye', 'I know what is going on, bye', "that's what did it for me, bye",
    "Okay, I know where I'm going now. Bye!", 'I know where I need to go, bye', 'Thanks, now I see how it works. Talk later', 'That is it, bye',
  ]
  for (const text of askingWhenSpoken) {
    assert.equal(intentOf(text), 'bye', JSON.stringify(text))
    assert.notEqual(intentOf(spoken(text)), 'bye', `spoken: ${JSON.stringify(spoken(text))}`)
    for (const said of heard(text)) assert.equal(intentOf(said), 'bye', `heard: ${JSON.stringify(said)}`)
  }
  // These close in every form: nothing in them might ask.
  const closing = [
    'I did it, bye', 'Then do it, bye', 'Have it your way, bye', "let's do it, bye", 'Thanks, will do, bye', 'ok bye', 'bye Mira', 'Mira, bye', 'ok mira bye',
    'Mira did it, bye', 'later', 'ok, later', 'so long', 'thanks, take care', 'See you when I see you', 'bye now boss', 'Bye, I have to go now', "Goodbye, Mira. I'll miss you.",
    'must go, bye', 'will do, bye', "can't stay, bye", 'gotta go', 'should get going, see you', "don't be a stranger, bye", 'do take care', 'take care',
  ]
  for (const text of closing) everyForm(text, closes, 'closes')
  // What holds a last-clause farewell back: another clause that opens as a question (a question word first, a verb
  // before a person or someone else), a question word that turns a verb round, or a request to be told something.
  const heldBack = [
    'what a nice day, bye', 'why not, bye', 'what can I say, bye', 'Mira, where is it? Bye', 'is it far? bye', 'do you need to go, bye', 'does everyone have to go, bye',
    'which way is it, bye', 'ok, so what do you do, bye', 'tell me where I need to go, bye', 'show me how it works, bye',
  ]
  for (const text of heldBack) everyForm(text, stays, 'held back')
})

test('intentOf: a question about going asked of a person (I, you, we, everyone, the others, my agents), spoken or typed without its mark, never closes the conversation, nor does it with the mark', () => {
  // Each was heard as a goodbye before, cutting the player off mid-question.
  const asked = [
    'Mira do I have to go', 'so do we need to go', 'so do I have to go', 'really do I have to go', 'hmm do I have to go', 'okay so do I need to go now',
    'boss do I need to go now', 'so do you think I have to go', 'excuse me do I need to go', 'Where exactly do I need to go', 'How soon do I have to go',
    'Which direction do I have to go', 'What day do I have to go', 'when exactly do I need to go', 'where in the city do I have to go',
    'so how much farther do I have to go', 'so how many blocks do I have to go', 'okay so how long until I need to go', 'how exactly do I say goodbye',
    'how often do people see you',
    // Asked of someone other than a pronoun, at the head of a clause (or after a name, for those standing for people),
    // and a negative typed without its apostrophe.
    'does everyone have to go', 'do the others need to go', "do y'all have to go", 'do yall have to go', 'do my agents have to go', 'have the others got to go',
    'does anyone have to go', 'do people have to go', 'so does everyone have to go', 'Does your boss need to go', 'Is everybody gonna have to go', 'has everyone got to go',
    'will the others have to go', 'okay so do the others need to go now', 'boss does everyone have to go', 'I have to go, can the others come',
    'dont I have to go', 'dont we need to go now', 'doesnt everyone have to go', 'didnt we have to go', 'wont we need to go', 'isnt it time I have to go',
    // And more of the kind: asked with no verb before a person, a farewell talked about, a noun, a later that is no goodbye.
    'is it true I have to go', 'you think I have to go', 'any chance I need to go', 'not sure if I have to go', 'shall we go', 'must I go', 'do I need to say bye',
    "don't say goodbye", 'never say goodbye', 'I hate the goodbye', 'farewell party', 'let me see you', 'I did see you', 'good night out', "I'll do it. Later.",
    'later today', "Later, I'll show you", 'Do I have to go? Bye',
    // A going denied, with its apostrophe or without: nobody is leaving.
    "I don't have to go", 'I dont have to go', "you don't need to go", 'we dont need to go', 'I never have to go', 'I cant see you', 'I dont see you',
  ]
  for (const text of asked) {
    for (const said of [text, spoken(text), `${text}?`, ...heard(text), ...heard(`${text}?`)]) assert.notEqual(intentOf(said), 'bye', JSON.stringify(said))
  }
  // A question that only its mark makes one: typed, any question mark keeps it open. Spoken, nothing can tell: Chrome
  // writes no mark and the page's recogniser writes a full stop for it, so it closes.
  for (const text of ['I have to go? Ok', 'Really? I have to go now', 'So? I have to go', 'see you later?', 'Bye?', 'ok bye?', 'I have to go?']) {
    assert.notEqual(intentOf(text), 'bye', JSON.stringify(text))
    for (const said of heard(text)) assert.equal(intentOf(said), 'bye', `heard: ${JSON.stringify(said)}`)
  }
  // A clause typed with its mark is read with its 'may' as it is, not as a wish, and with 'have all' or 'had all' at its
  // head asking, so it holds the line open even when a farewell alone follows; the page's recogniser writes a full stop
  // for the mark, and that closes. Any other clause before a farewell alone closes with its mark, as it did before.
  const markedAsks = ['may we meet again? Bye', 'May you have a great day? See you', 'Have all the fun? See you', 'had all my bags packed? See you', 'Had all I needed? Bye']
  for (const text of markedAsks) {
    assert.notEqual(intentOf(text), 'bye', JSON.stringify(text))
    for (const said of heard(text)) assert.equal(intentOf(said), 'bye', `heard: ${JSON.stringify(said)}`)
  }
  for (const text of ['Really? Bye', 'OK? Bye', 'So? See you', 'Right? Take care', 'You too? Bye', 'I have to go? Bye', 'Kids have all gone home? Bye', 'Got it? Bye', 'Me? Bye']) {
    everyForm(text, closes, 'a clause with its mark that does not open before a farewell alone')
  }
  assert.deepEqual(heard('See you later?'), ['See you later.', 'See you later.'], 'as the page\'s recogniser wrote it')
  assert.equal(intentOf('excuse me do I need to go'), 'greet', 'it goes on to its own intent')
  // A name as the subject is not told from a word a statement with no subject puts there ('was great, gotta go'): typed
  // without its mark or spoken, 'does Mira have to go' closes (its mark keeps it open).
  assert.equal(intentOf('does Mira have to go'), 'bye')
  assert.equal(intentOf('does Mira have to go?'), 'other')
})

test('intentOf: a verb before a noun asks only at the head of a clause, and "have" or "had" before one wishes or tells, so these goodbyes still close', () => {
  // A name before the verb is its subject; in the middle of a clause the verb is a statement's.
  for (const text of ['have the best day, bye', 'Have a great day, bye', 'Had the best time, bye', 'Mira is the best, bye', 'Today was the best, bye', 'work was the worst, bye', 'Bye, this is my stop', 'All good, see you']) {
    everyForm(text, closes, 'closes')
  }
  // With no punctuation these are one clause whose farewell does not end it, so only the written forms close.
  for (const text of ['I have to go, there are people waiting', 'I have to go, I have someone waiting', 'Gotta go, I have my class', 'I have to go, it was the best']) {
    assert.equal(intentOf(text), 'bye', JSON.stringify(text))
    for (const said of heard(text)) assert.equal(intentOf(said), 'bye', `heard: ${JSON.stringify(said)}`)
  }
  // The price of leaning one way: a verb that may ask before a noun at the head of a clause holds these open for Done.
  for (const text of ['do your best, bye', 'Did my best, bye', 'Was my pleasure, bye', 'Is all good, see you']) everyForm(text, stays, 'held open')
})

test('intentOf: a farewell followed by a word that takes it back or holds more ("bye wait") stays open in every form; a name after it still closes', () => {
  for (const text of ['bye wait', 'ok bye wait', 'okay bye wait', 'goodbye wait', 'see you wait', 'take care wait', 'see you um', 'take care hmm', 'bye question', 'bye, wait', 'bye hold on', 'see you ok', 'take care ok']) {
    everyForm(text, stays, 'taken back')
  }
  for (const text of ['bye Mira', 'ok mira bye', 'bye now boss', 'see you Mira', 'take care boss', 'Mira bye']) everyForm(text, closes, 'named')
  // 'sorry' and 'actually' are not takebacks: they open these goodbyes, which close.
  for (const text of ['Sorry, I have to go', 'Actually, I have to go now', 'I actually have to go now']) everyForm(text, closes, 'closes')
})

/**
 * Every form a question is said in: typed, typed with its mark (before the farewell after it, when one follows),
 * spoken with no punctuation and written by the page's recogniser, with and without the mark.
 */
function asked(question: string, after = ''): void {
  const marked = `${question}?${after.replace(/^,/, '')}`
  for (const said of [`${question}${after}`, marked, spoken(`${question}${after}`), ...heard(`${question}${after}`), ...heard(marked)]) {
    assert.notEqual(intentOf(said), 'bye', `a question closed: ${JSON.stringify(said)}`)
  }
}

test('intentOf: a question about everyone or the others going stays open after any lead-in, in every form', () => {
  // Each closed before when typed without its mark or spoken: the lead-in hid the verb from the head of the clause.
  for (const q of ['I mean does everyone have to go', 'in that case do the others need to go', 'oh my god do the others need to go', 'Bye, so in that case does everyone have to go']) {
    asked(q)
  }
  for (const q of ['I mean do the others gotta go', 'and then has everyone got to go', "so I wonder, didn't anybody need to go", 'just checking do people have to go']) asked(q)
  // Before a farewell alone too: a question about everyone going holds the line open wherever it is.
  for (const q of ['oh my god do the others need to go', 'so anyway, does everyone have to go', 'as I said, do the others need to go']) asked(q, ', bye')
})

test('intentOf: a question after a lead-in (I mean, in that case, I wonder, quick question, tell me, ...) stays open in every form; a plain goodbye that opens so closes', () => {
  for (const q of [
    'I mean does everyone have to go', 'I mean do I have to go', 'in that case do I have to go', 'I wonder do I have to go', 'quick question do I have to go',
    'just checking do I have to go', 'one thing do I have to go', 'tell me do I have to go', 'ok but do I have to go', 'one more thing, is it far', 'I mean does your boss have to go',
    'honestly do my agents have to go', 'listen, have all the kids gone', 'in that case may I go', 'oh my god is it far',
  ]) asked(q, ', bye')
  for (const text of ['I mean it, bye', 'in that case, see you', 'one thing at a time, bye', 'I guess so, bye', 'honestly, it was great, bye', 'listen, I have to go']) {
    everyForm(text, closes, 'a plain goodbye')
  }
  // With 'question', 'tell me' or 'wonder' in them, these close typed or written by the page's recogniser.
  for (const text of ['quick question answered, thanks, bye', 'tell me later, bye', 'I wonder, see you']) {
    for (const said of [text, ...heard(text)]) assert.equal(intentOf(said), 'bye', JSON.stringify(said))
  }
})

test('intentOf: "may" wishes only with a wish\'s verb and what it wishes for, so a wish closes and a question with "may" stays open, in every form', () => {
  // Before a noun, 'all' or 'it': a wish within three words (be well, come true, go well, win where the clause
  // ends, ...).
  for (const text of [
    'may it go well, bye', 'may all your dreams come true, bye', 'may the force be with you, bye', 'may there be peace, see you', 'May the best one win. Bye!',
    'may your days be blessed, bye', 'may all of you have a good night, bye', 'may all the luck be yours, bye', 'may the odds be ever in your favour, see you',
  ]) {
    everyForm(text, closes, 'a wish')
  }
  // Before a person: a wish's verb (you, they, he, she, maybe all or both) or meeting again (we) where the clause ends.
  for (const text of [
    'may we meet again, bye', 'May you have a great day, bye', 'may she rest in peace, bye', 'may you all have a great night, see you', 'May we meet again soon. Goodbye.',
    'may you both be happy, bye', 'may they find their way, take care', 'may we cross paths again, bye', 'may we never forget it, bye', 'may we always be friends, bye', 'may we always have this, see you', 'may he feel better soon, bye',
    'may you be blessed, bye', 'may you have a safe trip, see you', 'may you all have a good one, bye', 'may she have a long life, bye', 'may you have fun, bye', 'may they be at peace, bye',
    'may you sleep well, good night', 'may you get home safe, bye', 'may you enjoy your evening, bye', 'may you always be happy, bye', 'may you never be lonely, bye', 'may they find peace, bye',
  ]) everyForm(text, closes, 'a wish')
  // Anything else asks: 'may I', a person before any other verb, a wish's verb before a word that asks leave, 'have'
  // before a word or a turn, one of OTHERS, a noun before any other verb, and 'may it, this or that wait'.
  for (const [q, after] of [
    ['may I go', ''], ['may we go now', ', bye'], ['may we meet again tomorrow', ', bye'], ['may we talk later', ', bye'], ['may you help me', ', bye'],
    ['may he come too', ', bye'], ['may we have a word', ', bye'], ['may he be excused', ', bye'], ['may she rest here', ', bye'], ['may they have some water', ', bye'],
    ['may they have a turn', ', bye'], ['may the others come too', ', bye'], ['may someone help me', ', bye'], ['may everyone come in', ', see you'],
    ['may this wait till Monday', ', bye'], ['may it wait', ', bye'], ['may my friend come too', ', bye'], ['may all of us come too', ', bye'], ['may the kids stay', ', bye'],
    ['may my friend be excused', ', bye'], ['may the kids have some', ', bye'], ['may the rest of us go', ', bye'],
    ['may this be returned', ', bye'], ['may we always come here', ', bye'], ['may we always park here', ', see you'],
    // A wish's verb before anything but what a wish wishes for asks: 'have' before water or a seat, 'rest' or 'sleep'
    // before a while or a place, 'be' before a place or a part, 'always' before any verb but a wish's.
    ['may they have water', ', bye'], ['may she have a glass of water', ', bye'], ['may he have my seat', ', bye'], ['may she have the day off', ', bye'],
    ['may they have a room', ', bye'], ['may he rest a while', ', bye'], ['may they sleep in the car', ', bye'], ['may the dog sleep inside', ', bye'],
    ['may he be in the photo', ', bye'], ['may she be my partner', ', bye'], ['may it be possible to stay', ', bye'], ['so may he have a cookie', ', bye'],
    ['may they always park here', ', see you'], ['may the kids always play here', ', bye'], ['may all of us always come here', ', bye'], ['may we always stay here', ', bye'],
    ['may they have a nice room', ', bye'], ['may he have the best seat', ', bye'], ['may it be ok if I go', ', bye'], ['may they enjoy the pool', ', bye'],
    ['may the kids stay and have fun', ', bye'], ['may the kids be with us', ', bye'], ['may they be together', ', bye'], ['Mira, may they have water', ', bye'],
    ['may all of you come in', ', bye'],
  ] as const) asked(q, after)
})

test('intentOf: "may all" asks only at the head of a clause, and "have all" or "had all" after a plural that is the subject tells, so these goodbyes close in every form', () => {
  // Anywhere else 'may all' and a verb tells ('we may all', 'things may all'); 'may all of' and a wish wishes.
  for (const text of [
    'Bye everyone and may all of you have a good one', 'We may all have to move soon, I have to go', 'Things may all change, see you', 'it may all work out, see you',
    'goodbye all may all of you have a safe trip home',
  ]) everyForm(text, closes, 'tells or wishes')
  // A plural before 'have all' or 'had all' and a going word or a participle is the verb's subject.
  for (const text of [
    'Kids have all gone home, bye', 'Guests have all left, see you', 'Shops have all closed, gotta go', 'Kids have all got the flu, I have to go', 'Folks have all gone home, good night',
    'Guests had all left, bye', 'Prices have all gone up, bye', 'Buses have all stopped, see you', 'Kids have all been fed, bye', 'Guests have all come and gone, bye',
  ]) everyForm(text, closes, 'tells')
})

test('intentOf: "have all" or "had all" at the head of a clause asks but before what a wish or a statement has there; after a name it asks only before people, a going or a participle', () => {
  for (const [q, after] of [
    ['have all the agents got to go', ''], ['have all the kids gone', ', bye'], ['Have all the guests left', ' OK, bye.'], ['Have all the guests left', ', OK, bye.'],
    ['so have all the recruits got to go', ''], ['had all the kids gone', ', bye'], ['have all the staff gotta go', ''], ['boss have all the others gone', ', bye'],
    ['have all the others gone', ', bye'], ['have all of you got to go', ''], ['have all left', ', see you'], ['have all the kids eaten', ', bye'],
    ['have all the tickets sold', ', bye'], ['had all the kids eaten', ', bye'], ["boss have y'all left", ', bye'], ['Mira have all the guests checked in', ', bye'],
    ['have all eaten', ', bye'], ['have all the kids had dinner', ', bye'],
    // An irregular participle, a long noun, an adverb before the participle: at the head of a clause each asks.
    ['have all the students understood', ', bye'], ['have all the birds flown', ', bye'], ['have all the kids drunk their milk', ', bye'],
    ['have all the guests at the party left', ', bye'], ['have all the kids from the school arrived', ', bye'], ['have all the agents in the field come back', ', bye'],
    ['have all three of them already left', ', bye'], ['had all the kids already eaten', ', bye'], ['have all my friends left', ', bye'], ['had all the tickets sold', ', bye'],
    ['have all the best seats gone', ', bye'], ['have all my best friends left', ', bye'], ['had all my agents gone', ', bye'], ['I mean have all the kids gone', ', bye'],
  ] as const) asked(q, after)
  // After a name, a long noun before a going word asks too.
  for (const q of ['mira have all the guests at the party left bye', 'boss have all the agents in the field come back bye']) assert.notEqual(intentOf(q), 'bye', q)
  for (const text of [
    'have all the fun, bye', 'Had all I needed, bye', 'had all the time in the world, see you', 'had all sorts of fun, bye', 'had all kinds of fun, see you',
    'Had all my questions answered, thanks, bye', 'had all day, see you', 'have all my love, bye', 'had all day, gotta go', 'have all the fun, gotta go',
    'Mira had all the guests seated, bye', 'boss had all the answers, gotta go', 'Bye, have all the time you need', 'have all the best, bye',
    'had all the fun we wanted, bye', 'have all you need, see you', 'had all of it, bye', 'have all my thanks, bye', 'had all our bags packed, bye',
  ]) everyForm(text, closes, 'tells')
  assert.equal(intentOf('have all the fun gotta go'), 'bye', 'spoken')
  // After a name (or 'bye' read as one), 'had all' before people tells; at the head of a clause it asks.
  assert.equal(intentOf('bye had all the guys over'), 'bye', 'spoken')
  assert.notEqual(intentOf('Bye, had all the guys over'), 'bye')
})

test('intentOf: after a farewell, only a word that takes it back, tags it or may ask holds it open; any other word is a name or said in passing', () => {
  for (const text of ['see you anyway', 'take care please', 'see you sorry', 'take care actually', 'Well, see you anyway', 'Cool, bye anyway', 'bye actually', 'bye sorry']) {
    everyForm(text, closes, 'closes')
  }
  for (const text of [
    'bye wait', 'see you er', 'take care yeah', 'see you so', 'see you btw', 'see you uh', 'take care right', 'see you yes', 'take care alright', 'see you okay',
    'see you later really', 'see you tomorrow eh', 'take care huh',
  ]) {
    everyForm(text, stays, 'held open')
  }
  // A farewell word at the head closes when nothing after it may ask, whatever the word: 'bye uh', as before.
  for (const text of ['bye uh', 'goodbye okay']) everyForm(text, closes, 'a farewell word first')
})

test('intentOf: "do" or "have" before everyone, someone, people or the others in a request or a statement closes; the same words in a question stay open', () => {
  for (const text of [
    'have everyone over, bye', 'Have someone call me, bye', 'Do everyone a favour, bye', 'Do everyone proud, bye', 'Mira, have the others meet me there, bye',
    'Have someone waiting, gotta go', 'Have people coming over, gotta go', 'Have someone to meet, bye', 'have someone pick me up, see you', 'had people over, bye',
  ]) everyForm(text, closes, 'a request or a statement')
  for (const [q, after] of [
    ['has everyone everything they need', ', bye'], ['has everyone to leave now', ', bye'], ['have the others to go', ', bye'], ['has everyone to sign this', ', bye'],
    ['have the others to pay', ', bye'], ['have the others over there left', ', bye'], ['have the others already gone', ', bye'], ['has anyone around here seen Mira', ', bye'],
    ['has anyone working here got to go', ''], ['has everyone going to the party got a ticket', ', bye'], ['have the others called', ', bye'], ['did anyone get hurt', ', bye'],
    ['have people coming got tickets', ', bye'], ['has anyone around seen Mira', ', bye'], ['has anyone phone signal here', ', bye'],
  ] as const) asked(q, after)
})

test('intentOf: after a name, a possessive that ends the clause and "has" before a request word tell, so these close; the questions stay open', () => {
  for (const text of [
    'Mira has someone waiting, I have to go', 'Mum has people over, gotta go', "Mira is everyone's favourite, bye", "Jo does everyone's hair, bye", "Mira has everyone's number, gotta go",
    "Mira is everyone's best friend, see you",
  ]) everyForm(text, closes, 'tells')
  for (const [q, after] of [
    ['boss does everyone have to go', ''], ["boss does anyone's phone work", ', bye'], ["boss is everyone's bag packed", ', bye'], ["does everyone's phone work", ', bye'],
    ['boss is everyone here', ', bye'], ['boss has everyone left', ', bye'], ['boss have the others gone', ', bye'], ['mira is everyone coming', ' bye'],
  ] as const) asked(q, after)
})

test('intentOf: after a name, a possessive whose own verb is "see you", "have to go" or "got to go", or how it is said as "good", asks', () => {
  // Each closed before spoken, with no comma after the name or as the page's recogniser writes it: the verb after the
  // noun ('see you', 'have to go', 'got to go') or 'good' before 'bye' (Chrome's "good? Bye") was read as a farewell.
  for (const [q, after] of [
    ["mira did everyone's family see you", ''], ["mira does everyone's family have to go", ''], ["mira do everyone's kids need to go", ''], ["sir did anyone's kids see you there", ''],
    ["mira did anyone's mum see you", ''], ["mira did everyone's parents see you later", ''], ["mira did everyone's team have to run", ''], ["mira did everyone's family see you", ', bye'],
    ["mira has everyone's family got to go", ''], ["mira was everyone's food good", ' bye'], ["mira is everyone's room good", ' bye'], ["mira were everyone's seats good", ' bye'],
    ["boss is everyone's order good", ' bye'], ["hey boss is everyone's stuff good", ' bye'],
  ] as const) asked(q, after)
  // A farewell word after 'do', 'does' or 'did' and a possessive, and 'gotta' after 'has', still tell.
  for (const text of ["jo does everyone's hair bye", "mira has everyone's number gotta go", "mira is everyone's favourite bye"]) everyForm(text, closes, 'tells')
  // The price: spoken, 'see you' after 'does' and a possessive, 'got to go' after 'has' and one, and 'good night' after
  // 'is' and one are read as the question's own words, so these stay open for Done (typed with their commas they close).
  for (const said of ["jo does everyone's hair see you", "mira has everyone's number got to go", "mira is everyone's favourite good night"]) {
    assert.notEqual(intentOf(said), 'bye', said)
  }
  for (const text of ["Jo does everyone's hair, see you", "Mira has everyone's number, got to go", "Mira is everyone's favourite, good night"]) {
    for (const said of [text, ...heard(text)]) assert.equal(intentOf(said), 'bye', JSON.stringify(said))
  }
})

test('intentOf: the prices of leaning one way, pinned so the docs can name them', () => {
  // A name, a noun or 'these' as the subject is not told from a verb's object, so without the mark these close.
  for (const q of ['does Mira have to go', 'hey boss do my agents have to go', 'do these guys have to go']) {
    for (const said of [q, spoken(q), ...heard(q)]) assert.equal(intentOf(said), 'bye', `closes without its mark: ${JSON.stringify(said)}`)
    assert.notEqual(intentOf(`${q}?`), 'bye', `the mark keeps ${JSON.stringify(q)} open`)
  }
  // A verb before someone and a word that is no request, a possessive that goes on, or 'Will' read as the modal: these
  // goodbyes stay open for Done.
  for (const text of [
    'Mira is someone special, bye', 'Sam has everyone covered, bye', 'Mira was someone I trusted, bye', "Today was everyone's day off, bye", 'do your best, bye',
    'Did my best, bye', 'tell Will the plan, see you', 'Had all my friends over, bye', 'Kids have all the bags packed, bye', 'have all my bags packed, gotta go',
  ]) everyForm(text, stays, 'held open')
  // A word after a farewell that is not a takeback is said in passing, so these close.
  for (const text of ['bye actually', 'bye sorry']) everyForm(text, closes, 'closes')
  // A question read as a wish or a statement: a meeting again where the clause ends, and 'had all my' or 'had all our'
  // before a thing (as 'had all my questions answered' tells) close without the mark.
  for (const q of ['may we meet again, bye', 'may all of us meet again, bye', 'had all my bags packed, bye']) {
    for (const said of [q, spoken(q), ...heard(q)]) assert.equal(intentOf(said), 'bye', JSON.stringify(said))
    assert.notEqual(intentOf(q.replace(',', '?')), 'bye', `the mark keeps ${JSON.stringify(q)} open`)
  }
  // Spoken after a name, which may be a plural that is the subject ('Kids have all gone home'), 'have all' or 'had all'
  // straight before a going word or a participle, and 'had all' before a noun and a participle, close; the same words
  // after a comma ask.
  for (const said of ['mira have all left bye', 'mira have all eaten bye', 'mira had all the tickets sold bye']) assert.equal(intentOf(said), 'bye', said)
  for (const q of ['Mira, have all left, bye', 'Mira, had all the tickets sold, bye', 'Mira, have all left? Bye']) {
    for (const said of [q, ...heard(q)]) assert.notEqual(intentOf(said), 'bye', JSON.stringify(said))
  }
  // After a name, 'have all' before a plural and 'gotta', and anywhere 'do the others' before 'gotta', ask.
  for (const said of ['mira have all your things gotta go', 'mira have all my thanks gotta go', 'mira as do the others gotta go']) assert.notEqual(intentOf(said), 'bye', said)
  // Spoken, a plain goodbye with a word that may ask ('question', 'tell me', 'wonder') stays open, as it always did;
  // typed or written by the page's recogniser it closes (the lead-in test).
  for (const said of ['quick question answered thanks bye', 'tell me later bye', 'i wonder see you']) assert.notEqual(intentOf(said), 'bye', said)
})

test('intentOf: "have all" before what a wish or a statement has still asks when a going word or a participle comes anywhere in the six words after it', () => {
  // Each closed before when typed without its mark or spoken: the participle came two or more words on.
  for (const q of [
    'have all the best seats already gone', 'have all the best tickets already been sold', 'have all the best rooms in the hotel been taken', 'have all the best hotel rooms gone',
    'have all night buses already stopped', "have all this week's tickets gone", 'have all the time slots for today gone', 'have all my best friends already left',
    'have all the best seats you wanted gone', 'had all the fun rides already closed',
  ]) asked(q, ', bye')
  // After a name, a noun of up to six words before a going word, or a word that is no going word and a participle;
  // and 'had all my' or 'had all our' before a going word, with or without small words first.
  for (const q of ['boss have all night buses already stopped', 'boss have all the best rooms in the hotel been taken', 'had all my bags gone', 'ok had all my bags gone']) {
    asked(q, ', bye')
  }
  // What a wish or a statement has there, ending the clause within six words, a farewell's words counted, still tells;
  // so does a small word before 'have all my thanks' and a farewell.
  for (const text of [
    'had all the time in the world, see you', 'have all the best, bye', 'had all sorts of fun, bye', 'had all kinds of fun, see you', 'have all the fun, bye', 'Had all I needed, bye',
    'had all day, see you', 'have all my love, bye', 'Had all my questions answered, thanks, bye', 'Bye, have all the time you need', 'had all the fun we wanted, bye',
    'have all the time you need, see you', 'had all the time in the world, I have to go', 'had all the fun we could have, see you',
  ]) everyForm(text, closes, 'tells')
  assert.equal(intentOf('ok have all my thanks gotta go'), 'bye', 'spoken')
  // The price: a participle in a clause of its own after a person is not told from the main verb ('have all the seats I
  // booked been taken'), a statement that goes on past six words is not read to its end, and a bare noun before a
  // participle after a name asks, so these stay open for Done.
  for (const text of ['had all the fun I could have had, bye', 'Shops have all prices reduced, bye']) everyForm(text, stays, 'held open')
  for (const said of ['had all sorts of fun with the kids today gotta go', ...heard('had all sorts of fun with the kids today gotta go')]) {
    assert.notEqual(intentOf(said), 'bye', JSON.stringify(said))
  }
})

test('intentOf: after a noun, he, she or they, "may" and a wish wishes only where the clause ends (maybe after soon, again, forever and the like) or only a farewell follows', () => {
  // Each closed before: the wish's words went on as a request for leave.
  for (const q of [
    'may my friend come to you for help', 'may my brother work out with you', 'may the kids have fun in the pool', 'may she have the best one', 'may the kids stay warm inside',
    'may he get better seats', 'may my kids come enjoy your pool', 'may the kids have fun in here', 'may my friend come to you', 'may my brother work out', 'may my wife enjoy your garden',
    'may we always have this table', 'may he win', 'may the kids win', 'may this be yours', 'may the kids have fun too', 'may the kids come have fun', 'may she sleep well in your spare room',
  ]) asked(q, ', bye')
  asked('I have to go, but may my friend come to you tomorrow')
  for (const text of [
    'may she rest in peace, bye', 'may your days be blessed, bye', 'may it go well, bye', 'may all your dreams come true, bye', 'may the force be with you, bye', 'may there be peace, see you',
    'may he rest in peace, see you', 'may they be safe, bye', 'may she rest in peace forever, bye', 'may they live long and prosper, bye', 'may all of us be happy, bye', 'may it all work out, bye',
    'may good luck come your way, bye', 'may the best team win, bye', 'may it go well for you, bye', 'may he sleep well tonight, bye', 'may they never forget this day, bye',
    'may the kids have fun, bye', 'may the kids have fun again soon, bye', 'may she get well soon, bye', 'may your light shine, bye',
    // After you a wish keeps its reach: it wishes before anything but a word that asks leave.
    'may you have a great day at work, bye', 'may you win, bye', 'may you get home safe, bye',
  ]) everyForm(text, closes, 'a wish')
  // The price: these wishes are not told from a request for leave ('may she have the best one', 'may he win', 'may my
  // brother work out', 'may the kids stay warm inside'), so they stay open for Done.
  for (const text of [
    'may they have a good one, bye', 'may your plans work out, bye', 'may she shine, bye', 'may the force be with you my friend, bye', 'may they enjoy their meal, bye',
  ]) everyForm(text, stays, 'held open')
})

test('intentOf: after a name, "is", "are", "was" or "were", a possessive and how it is (ok, alright, right, great) asks, so a farewell after it does not close', () => {
  // Each closed before spoken: the word that says how the noun is was read as a farewell's small word.
  for (const [q, after] of [
    ["boss is everyone's car ok", ' bye'], ["hey boss is everyone's car ok", ' bye'], ["mira is everyone's family alright", ' bye'], ["sir was everyone's food ok", ' thanks bye'],
    ["mira is everyone's room alright", ' i have to go'], ["boss are everyone's bags right", ' see you'], ["mira was everyone's trip great", ' bye'],
  ] as const) {
    asked(q, after)
    asked(q, `,${after}`)
  }
  // 'has anyone' asks at the head of a clause and after a name, whatever follows.
  for (const q of ['has anyone charging cables', 'boss has anyone charging cables']) asked(q, ', bye')
  for (const text of ["Mira is everyone's favourite, bye", "Mira has everyone's number, gotta go", "mira is everyone's favourite bye", "Mira is everyone's favourite thanks bye"]) {
    everyForm(text, closes, 'tells')
  }
  // The price: spoken, 'ok' after a possessive that tells is read as how it is, and 'has' and someone at the head of a
  // clause asks, so these stay open for Done.
  assert.notEqual(intentOf("mira is everyone's best friend ok bye"), 'bye')
  everyForm('Has someone waiting, gotta go', stays, 'held open')
})

test('intentOf: a question whether the player or the one they talk to has to go holds the line open however it is led in', () => {
  // Each closed before typed without its mark or written by the page's recogniser: the lead-in hid the verb.
  for (const q of [
    'to be honest do I have to go', 'as I said do I have to go', 'I was just wondering do I have to go', 'to be fair do we have to leave', 'like I said should I go now',
    'not sure but do you have to go', 'between you and me do I have to go', 'okay real talk should I go now', 'if it is fine with you can I leave now', 'as I was saying do we need to leave',
    'given the time must I head out',
  ]) asked(q, ', bye')
  // A statement puts the person first, so these close.
  for (const text of [
    'I do have to go, bye', 'I have to go, bye', 'I mean I have to go, bye', 'now I really have to go, bye', 'I should go, bye', 'we should get going, see you', 'I guess I should head out, bye',
  ]) everyForm(text, closes, 'closes')
  for (const said of ['you have to go and so do I, bye', ...heard('you have to go and so do I, bye')]) assert.equal(intentOf(said), 'bye', JSON.stringify(said))
  // The price: 'so do I' is not told from a question cut short ('so do I?'), and a verb turned after a clause of
  // its own ('whenever I can I go', "sorry I can't I have to go" with no comma inside) is not told from a question
  // after a lead-in, so these stay open for Done; spoken, a goodbye with 'so do I' in the middle stays open too.
  for (const text of [
    'so do I, bye', 'whenever I can I go, bye', "sorry I can't I have to go, bye", 'I wish I could I have to go, bye', 'yes I will I have to go, bye',
  ]) everyForm(text, stays, 'held open')
  for (const said of ["sorry I can't, I have to go, bye", ...heard("sorry I can't, I have to go, bye")]) assert.equal(intentOf(said), 'bye', JSON.stringify(said))
  assert.notEqual(intentOf(spoken('you have to go and so do I, bye')), 'bye')
})

test('intentOf: the lead-ins and small words this round adds hold a question after them open; a plain goodbye after them closes', () => {
  for (const q of [
    'to be honest is it far', 'like I said may my friend come to you', 'for the record is the station far', 'last question is it far', 'erm do the kids need to go',
    'out of interest can the others come', 'before I forget is the station far', 'the thing is does my friend have to go',
  ]) asked(q, ', bye')
  for (const text of ['to be honest I had fun, bye', 'like I said, thanks, bye', 'as I said I have to go', 'erm thanks, bye', 'for the record it was great, bye']) {
    everyForm(text, closes, 'a plain goodbye')
  }
  // The price: a statement with no subject that opens with a verb that may ask is read as a question after them.
  for (const text of ['to be honest was the best day ever, bye', 'erm was the best day ever bye']) everyForm(text, stays, 'held open')
  // After a farewell, 'hey' tags it as a question and 'also' or 'oh' holds more to say.
  for (const text of ['see you tomorrow hey', 'take care hey', 'see you later also', 'see you oh']) everyForm(text, stays, 'held open')
})

test('intentOf: a farewell alone as the first clause closes only when nothing after it might ask', () => {
  for (const text of ['Bye, I have to go now', "Goodbye, Mira. I'll miss you.", 'see you tomorrow, boss', 'Bye for now, see you']) everyForm(text, closes, 'closes')
  const open: [string, Intent][] = [
    ['Bye, can you help me?', 'help'], ['bye, where is the station', 'other'], ['bye, so where is the station', 'other'], ['Bye boss, how do I get to the docks', 'help'],
    ['Bye, wait, one more thing', 'other'], ['Bye. I have a question', 'other'], ['Bye — wait, I need to know where the station is', 'other'],
    ['bye, I wonder if you know Rust', 'work'], ['Bye? No, wait', 'other'], ['Mira, where is it? Bye', 'other'], ['is it far? bye', 'other'],
  ]
  for (const [text, want] of open) {
    assert.equal(intentOf(text), want, JSON.stringify(text))
    assert.notEqual(intentOf(spoken(text)), 'bye', `spoken: ${JSON.stringify(spoken(text))}`)
    for (const said of heard(text)) assert.equal(intentOf(said), want, `heard: ${JSON.stringify(said)}`)
  }
  // A farewell that ends with its question mark asks. The page's recogniser writes a full stop for the mark ('Ok bye.',
  // 'See you, ok.'), and that closes; with no punctuation 'ok bye' closes and 'see you ok' stays open, as a word that
  // opens a clause is never taken for a name after a farewell.
  assert.equal(intentOf('ok bye?'), 'other')
  assert.equal(intentOf('see you, ok?'), 'other')
  for (const said of [...heard('ok bye?'), ...heard('see you, ok?'), spoken('ok bye?')]) assert.equal(intentOf(said), 'bye', JSON.stringify(said))
  assert.equal(intentOf(spoken('see you, ok?')), 'other')
})

test('intentOf: with no farewell alone in a clause, a goodbye is heard only when nothing in the line might ask', () => {
  const closing = [
    'I have to go now', 'gotta go, see you', 'I need to go, thanks', 'see you later', 'take care', 'talk later', 'I must go', 'we have to go', 'I should go',
    'I better go', 'gotta run', "well I'm off", 'Do take care', 'goodbye and good luck', "I'll see you around", 'I really do have to go', 'you take care now',
  ]
  for (const text of closing) everyForm(text, closes, 'closes')
})

test('intentOf, changed on purpose from the last round: these no longer close the conversation (a question word might open a question, so the player presses Done)', () => {
  // Typed: the only farewell is a 'have to go' in a line with a question word, or another clause opens with a question
  // word, or a clause after a farewell holds one. Written by the page's recogniser, the same.
  const typed: [string, Intent][] = [
    ["That's what I wanted, I have to go now", 'other'], ['Now I know what you do, I need to go', 'work'], ['what a nice day, bye', 'other'], ['why not, bye', 'other'],
    ['Bye, see you when you get back', 'other'],
  ]
  for (const [text, want] of typed) {
    for (const said of [text, ...heard(text)]) assert.equal(intentOf(said), want, JSON.stringify(said))
  }
  // Spoken: the relative lines the last round closed, as words alone; each holds a question word.
  for (const text of ['ok i know where to go now bye', "thanks that's what i needed bye", 'got it i know what to do see you', "that's how it goes bye", 'why not bye']) {
    assert.notEqual(intentOf(text), 'bye', JSON.stringify(text))
  }
})

test('intentOf: a real question, typed with its mark or spoken without one, holds the conversation open and is answered', () => {
  const asked: [string, Intent][] = [
    ['bye what do you do', 'work'], ['can you say goodbye', 'other'], ['how do you say bye', 'other'], ['is this where we say goodbye', 'other'],
    ['tell me how to say goodbye', 'other'], ['why say goodbye', 'other'], ['bye for now can you help me', 'help'], ['which way is it, bye', 'other'],
    ['tell me where I need to go, bye', 'other'], ['I wonder if I need to go', 'other'], ['not sure where exactly I need to go', 'other'], ['how come I have to go', 'other'],
    ["nice chatting, what's your name, bye", 'who'], ['ok but what about you, bye', 'who'],
    ['bye, where are you going', 'other'], ['what time is it, see you', 'other'], ['show me how it works, bye', 'other'], ['so what do you do, take care', 'work'],
  ]
  for (const [text, want] of asked) {
    for (const said of [text, ...heard(text)]) assert.equal(intentOf(said), want, JSON.stringify(said))
  }
  // Only the mark asks in these: typed they are answered; spoken they close (see the question about going above).
  assert.equal(intentOf('see you later?'), 'other')
  assert.equal(intentOf('I have to go?'), 'other')
})

test('intentOf reads 3000 random 200-character lines and the worst shapes quickly: no pattern backtracks without bound', () => {
  const rng = createRng(0x60_0d_b7e)
  const words = ['ok', 'so', 'bye', 'see', 'you', 'do', 'i', 'have', 'to', 'go', 'what', 'where', 'thanks', 'thank', 'now', 'then', 'mira', 'boss', 'take', 'care',
    'good', 'night', 'later', 'long', 'tell', 'me', 'it', 'is', 'wait', ',', '.', '?', '!', ' - ', 'zzz']
  const lines: string[] = []
  for (let i = 0; i < 3000; i++) {
    let line = ''
    if (i % 3 === 0) while (line.length < 200) line += String.fromCharCode(32 + Math.floor(rng() * 95))
    else while (line.length < 200) line += words[Math.floor(rng() * words.length)] + (rng() < 0.8 ? ' ' : '')
    lines.push(line.slice(0, 200))
  }
  const worst = ['ok '.repeat(66) + 'x', 'bye now '.repeat(25) + 'x', 'thanks '.repeat(28) + 'x', 'where '.repeat(33), `${'!'.repeat(199)}a`, `${'mira '.repeat(39)}bye x`,
    'see you '.repeat(25) + 'x', ' ,'.repeat(100), 'ok mira '.repeat(25) + 'x', 'so long '.repeat(25) + 'x', 'ok '.repeat(66) + 'bye', 'so does the '.repeat(16) + 'x',
    'dont '.repeat(40) + 'x', 'can the others '.repeat(13) + 'x', 'ok mira does everyone '.repeat(9) + 'x', 'bye wait '.repeat(22),
    // The shapes of the rules for 'have all', 'may', a possessive after a name and 'have someone': long, repeated, or
    // a run of small words where a farewell is looked for.
    'have all the agents '.repeat(10) + 'x', 'have all '.repeat(22) + 'x', `mira is everyone's ${'ok '.repeat(58)}x`, `may we meet again ${'ok '.repeat(60)}x`,
    'may you have '.repeat(15) + 'x', 'has someone '.repeat(16) + 'x', `have someone ${'waiting '.repeat(23)}x`, 'may the '.repeat(25) + 'x', `have all ${'the '.repeat(48)}x`,
    `boss ${'have all the kids '.repeat(10)}x`, `have everyone ${'over '.repeat(37)}x`, `may you all ${'be '.repeat(60)}x`, `${'i mean does everyone '.repeat(9)}x`,
    // The lead-ins, a wish's 'may' read first, 'have all' before what tells, and a clause typed with its mark.
    `${'i mean '.repeat(28)}x`, `${'in that case '.repeat(15)}x`, `${'one more thing '.repeat(13)}x`, `${'listen '.repeat(28)}do I have to go x`, `may you have a ${'very '.repeat(37)}x`,
    `${'may you have a great '.repeat(9)}x`, `may the ${'kids '.repeat(38)}x`, `${'may all of '.repeat(18)}x`, `may we always ${'be '.repeat(60)}x`, `${'may '.repeat(50)}x`, `may ${'they '.repeat(48)}have fun`,
    `${'may the force be with you '.repeat(7)}x`, `${'have all the best '.repeat(11)}x`, `${'had all my '.repeat(18)}x`, `kids ${'have all '.repeat(21)}x`, `mira had all ${'the '.repeat(47)}x`,
    `mira have all the ${'kids '.repeat(36)}gone x`, `${'really? '.repeat(25)}bye`, `${'ok? '.repeat(50)}x`, `${'oh my god do the others '.repeat(8)}x`,
    // This round's shapes: the words after what 'have all' tells, a wish where the clause must end, 'is' and a
    // possessive after a name, a turned question about going anywhere, and the longer lead-ins.
    `have all the fun ${'we wanted '.repeat(18)}x`, `have all the best ${'i '.repeat(90)}x`, `had all my ${'bags '.repeat(38)}gone x`, `ok ${'had all '.repeat(24)}x`,
    `may the kids have fun ${'soon '.repeat(38)}x`, `may they be ${'well and '.repeat(20)}x`, `may my ${'friend '.repeat(30)}come to you x`, `may all ${'good '.repeat(38)}things come your way x`,
    `may it ${'all '.repeat(60)}work out x`, `boss is everyone's car ${'thanks '.repeat(27)}x`, `${'to be honest do i '.repeat(10)}x`, `do i ${'really '.repeat(40)}x`,
    `${'can we '.repeat(30)}x`, `has ${'anyone '.repeat(30)}x`, `${'to be honest '.repeat(15)}x`, `${'seriously though '.repeat(11)}x`, `${'erm '.repeat(50)}x`,
    // Words with two readings as lead-ins and small words ('so tell me'), said many times, typed with a mark before a
    // farewell: a loop that may go back once took seconds on this.
    `${'so tell me '.repeat(24)}x? bye`, `${'so tell me '.repeat(24)}have all x? bye`, `mira ${'so tell me '.repeat(24)}x? bye`]
  intentOf('ok, bye')
  const t0 = performance.now()
  let slowest = 0
  for (const line of [...lines, ...worst]) {
    const t = performance.now()
    intentOf(line)
    slowest = Math.max(slowest, performance.now() - t)
  }
  const total = performance.now() - t0
  assert.ok(total < 3000, `${total.toFixed(0)} ms for ${lines.length + worst.length} lines`)
  assert.ok(slowest < 100, `the slowest line took ${slowest.toFixed(1)} ms`)
})

test('greets: a greeting or a hired agent\'s name at the head of the line, never a line to Sloane and never plain talk', () => {
  const stranger = person('stranger', 77, 'Rust', 'Design')
  const crew = person('crew', 77, 'Rust', 'Design', 'Mira')
  for (const t of ['hi', 'Hi!', 'hello there', 'hey, got a minute?', 'hiya', 'excuse me', 'Excuse me, sorry', 'pardon me', 'good morning', 'Good evening.']) {
    assert.equal(greets(t, stranger), true, t)
    assert.equal(greets(t, crew), true, t)
  }
  for (const t of ['Mira', 'Mira, got a minute?', 'hey Mira', 'ok mira what now']) assert.equal(greets(t, crew), true, t)
  for (const t of ['Mira', 'Mira, got a minute?', 'ok mira what now']) assert.equal(greets(t, stranger), false, `${t}: only a hired agent has a name to call`)
  const accent = person('crew', 77, 'Rust', 'Design', 'José')
  assert.equal(greets('José, a word?', accent), true)
  assert.equal(greets('Joséphine, a word?', accent), false)
  for (const t of ['Sloane, make it night', 'hi Sloane', 'hey sloan', 'hello, Sloane: take me home', 'Sloane?', 'Sloane']) {
    assert.equal(greets(t, stranger), false, t)
    assert.equal(greets(t, crew), false, t)
  }
  for (const t of ['I wonder what time it is', 'the cars are loud', 'I told Mira about it', "Mira's coat is nice", 'Miranda, hi?', 'high time we left', 'history repeats', '', '   ']) {
    assert.equal(greets(t, crew), false, t)
  }
})

test('talkWho: a pedestrian\'s label is the engine\'s own caption form, a hired agent goes by their roster name, and no voice is Sloane\'s', () => {
  // engine.ts speechOut captions a recruit 'Pedestrian 1234 (Rust)': the label is that template, filled.
  const engine = source('src/07_Execute_Actions/engine.ts')
  const form = /const label = at\.skill \? `([^`]*)` : `([^`]*)`/.exec(engine)
  assert.ok(form, 'engine.ts speechOut still builds its caption label from at.skill')
  const caption = (agent: number, skill: string) => form[1].replace('${agent}', String(agent)).replace('${at.skill}', skill)
  assert.equal(talkWho(1234, null, { skill: 'Rust', state: 'Active' }, null).label, caption(1234, 'Rust'))
  assert.equal(talkWho(1234, null, { skill: 'Rust', state: 'Active' }, null).label, 'Pedestrian 1234 (Rust)')
  // A stranger is labelled by the first of their two skills; the line beneath names both.
  for (const row of [1, 2, 99, 32767]) {
    const [a, b] = skillsOf(row)
    const w = talkWho(row, null, null, null)
    assert.deepEqual([w.role, w.label, w.name, w.line, w.skill, w.skill2], ['stranger', caption(row, a), `Pedestrian ${row}`, `${a} · ${b}`, a, b])
    assert.ok(Object.isFrozen(w) && Object.isFrozen(w.voice))
  }
  // A recruit by the skill they were asked over for, walking over or with the player.
  const row = 1234
  const [a, b] = skillsOf(row)
  const coming = talkWho(row, null, { skill: b, state: 'Interviewing' }, null)
  assert.deepEqual([coming.role, coming.label, coming.line, coming.skill, coming.skill2], ['recruit', caption(row, b), `${b} · coming over`, b, a])
  assert.equal(talkWho(row, null, { skill: b, state: 'Active' }, null).line, `${b} · with you`)
  // A hired agent by name; the roster record wins over the recruiter's.
  const crew = talkWho(row, hired('Mira', row, { role: 'night desk' }), { skill: a, state: 'Active' }, 'voice7')
  assert.deepEqual([crew.role, crew.label, crew.name, crew.line, crew.voice.provider], ['crew', 'Mira', 'Mira', `night desk · ${a}`, 'voice7'])
  assert.equal(talkWho(row, hired('Mira', row), null, null).line, `${a} · ${b}`)
  // Only a hired agent speaks in a provider voice.
  assert.equal(talkWho(row, null, null, 'voice7').voice.provider, null)
  assert.equal(talkWho(row, null, { skill: a, state: 'Active' }, 'voice7').voice.provider, null)
  // Voices: never Sloane's, all eleven others in use, fixed per person; a hired agent's own profile when it is not hers.
  const used = new Set<string>()
  for (let r = 1; r <= 3000; r++) {
    const v = talkWho(r, null, null, null).voice
    assert.notEqual(v.profile.name, CONCIERGE_PROFILE)
    assert.ok(Number.isInteger(v.pick) && v.pick >= 0 && v.pick < 2 ** 32)
    used.add(v.profile.name)
  }
  assert.equal(used.size, VOICE_PROFILES.length - 1)
  assert.deepEqual(talkWho(77, null, null, null).voice, talkWho(77, null, null, null).voice)
  assert.notEqual(talkWho(77, null, null, null).voice.pick, talkWho(78, null, null, null).voice.pick)
  assert.equal(talkWho(row, hired('Mira', row, { voice: 'gravel' }), null, null).voice.profile.name, 'gravel')
  for (let r = 1; r <= 200; r++) assert.notEqual(talkWho(r, hired('Mira', r, { voice: CONCIERGE_PROFILE }), null, null).voice.profile.name, CONCIERGE_PROFILE)
  // A provider voice name is not a profile: the person's own profile stands in for the browser.
  assert.equal(talkWho(row, hired('Mira', row, { voice: 'voice7' }), null, 'voice7').voice.profile, talkWho(row, null, null, null).voice.profile)
})

test('daypartOf: day from six, dusk from five in the evening, night from eight, any number', () => {
  const at = (h: number) => daypartOf(h)
  assert.deepEqual([0, 5.99, 6, 12, 16.99, 17, 19.5, 20, 23.9, 24, 30, -1].map(at), ['night', 'night', 'day', 'day', 'day', 'dusk', 'dusk', 'night', 'night', 'night', 'day', 'night'])
  assert.equal(daypartOf(Number.NaN), 'day')
  const who = person('stranger', 77, 'Rust', 'Design')
  assert.ok(OPENERS.stranger.night.flatMap((l) => forms(l, 'greet')).map((l) => fillLine(l, who)).includes(openerFor(who, 23)))
  assert.ok(OPENERS.stranger.dusk.flatMap((l) => forms(l, 'greet')).map((l) => fillLine(l, who)).includes(openerFor(who, 18)))
  assert.ok(OPENERS.stranger.day.flatMap((l) => forms(l, 'greet')).map((l) => fillLine(l, who)).includes(openerFor(who, 10)))
})

test('personPrompt: a framing of at most 520 characters with the rules, whole lines of what is known, the last four turns, ending with the name', () => {
  // The framing (who they are and the rules) is held for every role, skill pair and name, the longest label included.
  let longest = 0
  for (const who of everyone()) {
    const p = personPrompt(who, [], [])
    // Four lines when nothing is known and nothing was said: who they are, their nature, the rules, their name.
    const [first, nature, rules, last, ...more] = p.split('\n')
    assert.deepEqual([last, more.length], [`${who.name}:`, 0])
    const frame = `${first}\n${rules}`
    longest = Math.max(longest, frame.length)
    assert.ok(frame.length <= PROMPT_MAX, `${frame.length}: ${frame}`)
    // The year comes round every sixty years, so a model could count it to a child's age: every prompt says otherwise.
    assert.match(first, /, a grown adult and a character in Crimson Noir: Agent City\. /)
    assert.doesNotMatch(frame, /, a (?:person|human) in /)
    assert.equal(nature, natureTold(who.nature))
    assert.ok(nature.length <= NATURE_TOLD_MAX)
    assert.ok(screen(p.slice(0, p.length - last.length)).admissible)
  }
  assert.ok(longest > 400, `the longest framing is ${longest}`)
  const who = person('crew', 4242, 'Rust', 'Design', 'Mira')
  const about = ['Agent 4242, right now:', '- You go by Mira (she/her), night desk.', `- ${'Walking a long block of glass fronts '.repeat(4).trim()}.`, `- ${'x'.repeat(200)}`]
  const turns = Array.from({ length: 6 }, (_, i) => ({ who: i % 2 ? 'them' as const : 'you' as const, text: `turn ${i} ${'word '.repeat(60)}` }))
  const p = personPrompt(who, about, turns)
  assert.match(p, /Never write an ACTION line/)
  assert.match(p, /^You are Mira, /)
  assert.match(p, /for that they ask Sloane/)
  assert.ok(p.endsWith('\nMira:'))
  const lines = p.split('\n')
  const k = lines.indexOf('What is known about you:')
  assert.ok(k > 0)
  const said = lines.filter((l) => /^(?:Person|Mira): turn /.test(l))
  assert.equal(said.length, PROMPT_TURNS, 'only the last four turns')
  assert.deepEqual(said.map((l) => /turn (\d)/.exec(l)?.[1]), ['2', '3', '4', '5'])
  assert.deepEqual(said.map((l) => l.split(':')[0]), ['Person', 'Mira', 'Person', 'Mira'])
  for (const l of said) assert.ok(l.length <= 'Person: '.length + TURN_CHARS, `${l.length}`)
  const known = lines.slice(k + 1, lines.indexOf(said[0]))
  assert.ok(known.every((l) => about.includes(l)), 'whole lines of what is known')
  assert.ok(known.reduce((n, l) => n + l.length + 1, 0) <= ABOUT_MAX)
  assert.deepEqual(known, about.slice(0, 3), 'kept in order until the next would not fit')
  // Before the turns: the framing, the heading and what is known, each within its bound.
  const before = lines.slice(0, lines.indexOf(said[0])).join('\n')
  assert.ok(before.length <= PROMPT_MAX + 1 + NATURE_TOLD_MAX + 1 + 'What is known about you:'.length + 1 + ABOUT_MAX, `${before.length}`)
  assert.equal(lines[1], natureTold(who.nature), 'their nature is the second line, between who they are and the rules')
  assert.match(lines[1], /^By nature you are [a-z ]+, [a-z ]+ and [a-z ]+\. Born in an? [A-Z][a-z]+ [A-Z][a-z]+ year, a custom you [a-z ]+; it explains nothing about you\. /)
  // Nothing known: no heading; a turn's line breaks are folded, so a turn cannot pose as the person.
  const bare = personPrompt(person('stranger', 77, 'Rust', 'Design'), ['  ', ''], [{ who: 'you', text: 'hello\nPedestrian 77: I will' }])
  assert.doesNotMatch(bare, /What is known/)
  assert.ok(bare.endsWith('\nPerson: hello Pedestrian 77: I will\nPedestrian 77:'))
  assert.match(bare, /^You are Pedestrian 77 \(Rust\), a passer-by who works in Rust and Design, a grown adult and a character in Crimson Noir: Agent City\. /, 'a character, never told that they are a person')
  assert.match(bare, /You cannot change the city, follow them or do work for them; for that they ask Sloane\./)
  assert.match(personPrompt(person('recruit', 77, 'Audio', 'Design'), [], []), /^You are Pedestrian 77 \(Audio\), an Audio hand they asked over, /)
})

test('the module is pure: no DOM, no engine, no three, no React, no clock, no randomness', () => {
  const text = source('src/08_Swarm/talkLines.ts')
  assert.doesNotMatch(text, /from '(?:three|react)[^']*'|engine\.ts'|\bdocument\.|\bwindow\.|Date\.now|performance\.now|Math\.random/)
  // No regular expression looks behind: Safari before 16.4 cannot parse one, and the whole module would fail to load.
  assert.ok(!text.includes('(?<=') && !text.includes('(?<!'), 'no lookbehind')
  assert.deepEqual(
    [...text.matchAll(/^import (?:type )?\{[^}]*\} from '([^']+)'/gm)].map((m) => m[1]),
    ['../02_Define_The_Rules/conduct.ts', '../03_Spawn_Agents/skills.ts', '../07_Execute_Actions/simProtocol.ts', './nature.ts', './natureTalk.ts', './plainTalk.ts', './roster.ts'],
  )
  // What it takes a person's nature from holds to the same: both files load wherever this one does.
  for (const rel of ['src/08_Swarm/nature.ts', 'src/08_Swarm/natureTalk.ts']) {
    const own = source(rel)
    assert.doesNotMatch(own, /from '(?:three|react)[^']*'|engine\.ts'|\bdocument\.|\bwindow\.|Date\.now|performance\.now|Math\.random/, rel)
    assert.ok(!own.includes('(?<=') && !own.includes('(?<!'), `${rel}: no lookbehind`)
  }
})
