// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the evidence for a person's nature (nature.ts): the five leanings are six levels
 * and never the dead middle, spread as the file says (five in eight slight, five in sixteen plain, one in sixteen
 * strong) and independent of one another, of a person's skills and of their birth year; the mind is read off them as
 * the sixteen-fold convention has it, one judging and one perceiving faculty each time; the nine drives carry the
 * published votes and a person has one from each centre, the strongest first; the year is reckoned as the calendar
 * reckons it (1984 the Wood Rat year, 2026 the Fire Horse year, every animal once with every phase in sixty years);
 * a row's nature is the same on every visit; and the console's words change exactly what they name.
 * What breaks if it is removed? A person's nature could drift between visits, a year could name a pair the calendar
 * never has, a birth year could start to shape a character, and nothing would say so.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { screen } from '../02_Define_The_Rules/conduct.ts'
import { SKILLS, skillsOf } from '../03_Spawn_Agents/skills.ts'
import {
  ANIMALS, CENTRES, DRIVES, DRIVES_HELP, FACULTIES, KEEPS_WORDS, LEVELS, MINDS, PHASES, POLES, SLOANE_NATURE, TRAITS, YEARS, centreDrives, describeNature,
  driveScore, drivesLine, drivesOf, isLevel, mindLine, mindOf, mindSaid, natureLine, natureOf, natureOfName, natureWords, parseNature, secondsTo, seedOfName, traitWord,
  turnedMind, validateDrives, validateLevels, validateNature, withDrive, withKeeps, withLead, withLevel, withMind, withMindPart, withYear, yearAnimal,
  yearName, yearNamed, yearPhase, yearPlace, type Faculty, type Level, type Levels, type Mind, type Nature,
} from './nature.ts'

/** A crowd large enough to count shares in: the rows a full city has, and more. */
const CROWD = 8192
const crowd = (): Nature[] => Array.from({ length: CROWD }, (_, i) => natureOf(i + 1)!)

/** Pearson's r of two equally long lists. */
function r(a: readonly number[], b: readonly number[]): number {
  const n = a.length
  const ma = a.reduce((s, v) => s + v, 0) / n, mb = b.reduce((s, v) => s + v, 0) / n
  let sab = 0, saa = 0, sbb = 0
  for (let i = 0; i < n; i++) { sab += (a[i] - ma) * (b[i] - mb); saa += (a[i] - ma) ** 2; sbb += (b[i] - mb) ** 2 }
  return sab / Math.sqrt(saa * sbb)
}

/** Every set of five levels there is: 7,776. */
function everyLevels(): Levels[] {
  const out: Levels[] = []
  for (const a of LEVELS) for (const b of LEVELS) for (const c of LEVELS) for (const d of LEVELS) for (const e of LEVELS) out.push([a, b, c, d, e])
  return out
}

test('the five leanings: their names, the plain word for each side, six levels and never the dead middle', () => {
  assert.deepEqual(TRAITS, ['company', 'warmth', 'order', 'curiosity', 'nerve'])
  assert.deepEqual(LEVELS, [-3, -2, -1, 1, 2, 3])
  assert.deepEqual(TRAITS.map((t) => [POLES[t].dial, POLES[t].low, POLES[t].high]), [
    ['Company', 'reserved', 'outgoing'], ['Warmth', 'frank', 'warm'], ['Order', 'easygoing', 'careful'], ['Curiosity', 'practical', 'curious'], ['Nerve', 'sensitive', 'steady'],
  ])
  // Ten words, none twice, none unkind: the low side of a leaning is a way of being, not a fault.
  const words = TRAITS.flatMap((t) => [POLES[t].low, POLES[t].high])
  assert.equal(new Set(words).size, 10)
  for (const w of words) assert.ok(screen(`They are very ${w}.`).admissible, w)
  for (const v of [0, 4, -4, 1.5, Number.NaN, '1', null, undefined]) assert.equal(isLevel(v), false, String(v))
  for (const v of LEVELS) assert.equal(isLevel(v), true)
  assert.deepEqual(validateLevels([1, -2, 3, -1, 2]), [1, -2, 3, -1, 2])
  assert.ok(Object.isFrozen(validateLevels([1, -2, 3, -1, 2])))
  for (const bad of [[0, 1, 1, 1, 1], [1, 1, 1, 1], [1, 1, 1, 1, 1, 1], [1, 1, 1, 1, 4], 'abcde', null, { length: 5 }]) assert.equal(validateLevels(bad), null, JSON.stringify(bad))
  assert.deepEqual([traitWord('company', -1), traitWord('company', 2), traitWord('warmth', 3), traitWord('nerve', -3)], ['a bit reserved', 'outgoing', 'very warm', 'very sensitive'])
  // Strongest first, ties in the order of the leanings.
  assert.deepEqual(natureWords([1, -3, 2, -2, 3]), ['very frank', 'very steady', 'careful', 'practical', 'a bit outgoing'])
  assert.equal(natureLine([1, -3, 2, -2, 3]), 'Very frank, very steady')
  assert.equal(natureLine([-1, 1, 1, 1, 1]), 'A bit reserved, a bit warm')
})

test('natureOf: a pedestrian row\'s own nature, the same on every visit, frozen and valid; nothing for what is not a row', () => {
  for (const bad of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, '7' as unknown as number]) assert.equal(natureOf(bad), null, String(bad))
  for (const row of [1, 2, 77, 4242, 32767, 1_000_000]) {
    const n = natureOf(row)
    assert.ok(n)
    assert.deepEqual(natureOf(row), n)
    assert.ok(Object.isFrozen(n) && Object.isFrozen(n.levels) && Object.isFrozen(n.drives))
    assert.deepEqual(validateNature(n), n)
    assert.deepEqual(validateNature(JSON.parse(JSON.stringify(n))), n, 'a nature survives being stored and read back')
  }
  // Pinned, so a change to the rule that would give everyone in the city a new nature is seen.
  assert.deepEqual(natureOf(1), { levels: [1, -1, 1, 2, -1], drives: [3, 7, 1], year: 48, keeps: 0 })
  assert.deepEqual(natureOf(77), { levels: [2, -1, 1, -2, -1], drives: [3, 8, 6], year: 1, keeps: 2 })
  assert.deepEqual(natureOf(4242), { levels: [-1, 1, 1, 1, 2], drives: [5, 9, 2], year: 2, keeps: 2 })
  assert.deepEqual(describeNature(natureOf(4242)!), [
    'nature steady, a bit reserved, a bit warm, a bit careful, a bit curious',
    'mind   inward · intuition first, feeling second',
    'drives 5 · 9 · 2: to understand, to keep the peace, to be needed',
    'year   Fire Tiger (keeps the count keenly)',
  ])
  // Neighbours are not alike: of the first hundred rows, hardly two share all five leanings.
  assert.ok(new Set(Array.from({ length: 100 }, (_, i) => natureOf(i + 1)!.levels.join())).size > 90)
})

test('in a crowd most lean a little, some plainly, a few strongly, as often one way as the other, and every nature there is turns up', () => {
  const all = crowd()
  for (let t = 0; t < TRAITS.length; t++) {
    const far = [0, 0, 0, 0]
    let up = 0
    for (const n of all) { far[Math.abs(n.levels[t])]++; if (n.levels[t] > 0) up++ }
    // Five in eight, five in sixteen, one in sixteen: how many of five coin flips fall one way.
    assert.ok(Math.abs(far[1] / CROWD - 0.625) < 0.02, `${TRAITS[t]}: ${far[1]} slight`)
    assert.ok(Math.abs(far[2] / CROWD - 0.3125) < 0.02, `${TRAITS[t]}: ${far[2]} plain`)
    assert.ok(Math.abs(far[3] / CROWD - 0.0625) < 0.012, `${TRAITS[t]}: ${far[3]} strong`)
    assert.ok(Math.abs(up / CROWD - 0.5) < 0.02, `${TRAITS[t]}: ${up} lean the high way`)
  }
  for (const level of LEVELS) for (let t = 0; t < TRAITS.length; t++) assert.ok(all.some((n) => n.levels[t] === level), `${TRAITS[t]} ${level}`)
  // The keeping of the count: a quarter make little of it, half keep it lightly, a quarter keenly.
  const keeps = [0, 0, 0]
  for (const n of all) keeps[n.keeps]++
  assert.ok(Math.abs(keeps[0] / CROWD - 0.25) < 0.02 && Math.abs(keeps[1] / CROWD - 0.5) < 0.02 && Math.abs(keeps[2] / CROWD - 0.25) < 0.02, keeps.join())
})

test('the leanings are independent of one another, of a person\'s skills and of their birth year: a year never makes a character', () => {
  const all = crowd()
  const cols = TRAITS.map((_, t) => all.map((n) => n.levels[t] as number))
  for (let a = 0; a < 5; a++) for (let b = a + 1; b < 5; b++) assert.ok(Math.abs(r(cols[a], cols[b])) < 0.04, `${TRAITS[a]} and ${TRAITS[b]}: r = ${r(cols[a], cols[b]).toFixed(3)}`)
  // Skills: what a person can do says nothing of who they are (and the other way round), so no trade has a temperament.
  const first = all.map((_, i) => SKILLS.indexOf(skillsOf(i + 1)[0]))
  const second = all.map((_, i) => SKILLS.indexOf(skillsOf(i + 1)[1]))
  for (let t = 0; t < 5; t++) {
    assert.ok(Math.abs(r(cols[t], first)) < 0.04 && Math.abs(r(cols[t], second)) < 0.04, `${TRAITS[t]} and the skills`)
    for (let s = 0; s < SKILLS.length; s++) {
      const mine = cols[t].filter((_, i) => first[i] === s)
      const mean = mine.reduce((x, v) => x + v, 0) / mine.length
      assert.ok(mine.length > 300 && Math.abs(mean) < 0.4, `${SKILLS[s]} people lean ${mean.toFixed(2)} on ${TRAITS[t]}`)
    }
  }
  // The year: every one of the sixty is somebody's, about as often as any other, and no animal or phase leans.
  const years = Array.from({ length: YEARS }, () => 0)
  for (const n of all) years[n.year]++
  for (let y = 0; y < YEARS; y++) assert.ok(years[y] > 90 && years[y] < 185, `${yearName(y)}: ${years[y]} of ${CROWD}`)
  for (let t = 0; t < 5; t++) {
    assert.ok(Math.abs(r(cols[t], all.map((n) => n.year))) < 0.04, `${TRAITS[t]} and the year`)
    for (let a = 0; a < 12; a++) {
      const mine = cols[t].filter((_, i) => all[i].year % 12 === a)
      const mean = mine.reduce((x, v) => x + v, 0) / mine.length
      assert.ok(mine.length > 500 && Math.abs(mean) < 0.3, `${ANIMALS[a]} people lean ${mean.toFixed(2)} on ${TRAITS[t]}`)
    }
    for (let p = 0; p < 5; p++) {
      const mine = cols[t].filter((_, i) => (all[i].year % 10) >> 1 === p)
      const mean = mine.reduce((x, v) => x + v, 0) / mine.length
      assert.ok(mine.length > 1300 && Math.abs(mean) < 0.2, `${PHASES[p]} people lean ${mean.toFixed(2)} on ${TRAITS[t]}`)
    }
    // Nor does keeping the count go with a leaning.
    assert.ok(Math.abs(r(cols[t], all.map((n) => n.keeps))) < 0.04, `${TRAITS[t]} and the keeping`)
  }
  // The rules themselves never read the year: the mind, the drives and the words take the leanings and nothing else.
  const text = readFileSync(fileURLToPath(new URL('./nature.ts', import.meta.url)), 'utf8')
  const body = (name: string): string => { const at = text.indexOf(`export function ${name}(`); return text.slice(at, text.indexOf('\n}\n', at)) }
  for (const name of ['mindOf', 'drivesOf', 'driveScore', 'traitWord', 'natureWords']) assert.doesNotMatch(body(name), /year|keeps|ANIMALS|PHASES/, `${name} reads nothing of the year`)
})

/**
 * The sixteen minds by the shorthand a reader may type for each: its turn and its first and second faculty. The
 * product takes it as an answer and never shows it.
 */
const TYPED: Readonly<Record<string, readonly [boolean, Faculty, Faculty]>> = {
  ESTJ: [true, 'thinking', 'sensation'], ENTJ: [true, 'thinking', 'intuition'], ESFJ: [true, 'feeling', 'sensation'], ENFJ: [true, 'feeling', 'intuition'],
  ESTP: [true, 'sensation', 'thinking'], ESFP: [true, 'sensation', 'feeling'], ENTP: [true, 'intuition', 'thinking'], ENFP: [true, 'intuition', 'feeling'],
  ISTJ: [false, 'sensation', 'thinking'], ISFJ: [false, 'sensation', 'feeling'], INTJ: [false, 'intuition', 'thinking'], INFJ: [false, 'intuition', 'feeling'],
  ISTP: [false, 'thinking', 'sensation'], INTP: [false, 'thinking', 'intuition'], ISFP: [false, 'feeling', 'sensation'], INFP: [false, 'feeling', 'intuition'],
}
const mind = (outward: boolean, first: Faculty, second: Faculty): Mind => ({ outward, first, second })

test('the mind: turned outward or inward, one faculty that judges and one that perceives, in the order the sixteen-fold convention gives', () => {
  assert.deepEqual(FACULTIES, ['thinking', 'feeling', 'sensation', 'intuition'])
  const judges = new Set(['thinking', 'feeling'])
  assert.deepEqual(FACULTIES.map(secondsTo), [['sensation', 'intuition'], ['sensation', 'intuition'], ['thinking', 'feeling'], ['thinking', 'feeling']])
  assert.equal(MINDS.length, 16)
  assert.equal(new Set(MINDS.map(mindLine)).size, 16)
  for (const m of MINDS) assert.ok(Object.isFrozen(m) && judges.has(m.first) !== judges.has(m.second), mindLine(m))
  const seen = new Set<string>()
  for (const levels of everyLevels()) {
    const m = mindOf(levels)
    seen.add(mindLine(m))
    // One leaning a part: company turns it, warmth and curiosity name the faculties, order says which leads; nerve says nothing.
    const typed = `${levels[0] > 0 ? 'E' : 'I'}${levels[3] > 0 ? 'N' : 'S'}${levels[1] > 0 ? 'F' : 'T'}${levels[2] > 0 ? 'J' : 'P'}`
    assert.deepEqual([m.outward, m.first, m.second], TYPED[typed], levels.join())
    assert.deepEqual(mindOf([levels[0], levels[1], levels[2], levels[3], -levels[4] as Level]), m, 'nerve changes nothing of the mind')
  }
  assert.deepEqual([...seen].sort(), MINDS.map(mindLine).sort())
  assert.equal(mindLine(mindOf([-2, -1, 3, 1, 2])), 'inward · intuition first, thinking second')
  assert.equal(mindLine(mindOf([2, 1, -3, -1, 2])), 'outward · sensation first, feeling second')
  // withMind turns the four leanings to the side each part asks and keeps how far they lean; nerve is left alone.
  const base: Levels = [3, -1, 2, -2, -3]
  for (const m of MINDS) {
    const turned = withMind(base, m)
    assert.ok(turned && Object.isFrozen(turned), mindLine(m))
    assert.deepEqual(mindOf(turned), m)
    assert.deepEqual(turned.map(Math.abs), base.map(Math.abs), `${mindLine(m)}: how far they lean is kept`)
    assert.equal(turned[4], base[4])
  }
  assert.deepEqual(withMind(base, mind(true, 'thinking', 'sensation')), base, 'already that mind: nothing changes')
  for (const bad of [null, {}, mind(true, 'thinking', 'feeling'), mind(true, 'sensation', 'sensation'), { outward: true, first: 'x', second: 'thinking' }]) assert.equal(withMind(base, bad as Mind), null, JSON.stringify(bad))
  // In a crowd no mind is rare: each of the sixteen is between one in twenty-two and one in twelve.
  const count = new Map<string, number>()
  for (const n of crowd()) count.set(mindLine(mindOf(n.levels)), (count.get(mindLine(mindOf(n.levels))) ?? 0) + 1)
  for (const line of MINDS.map(mindLine)) assert.ok((count.get(line) ?? 0) / CROWD > 0.045 && (count.get(line) ?? 0) / CROWD < 0.085, `${line}: ${count.get(line)}`)
})

test('a mind changed one part at a time is always a mind, and keeps what it can of the rest', () => {
  for (const m of MINDS) {
    assert.deepEqual(turnedMind(m, {}), m)
    // Turned the other way: the same two faculties, in the same order.
    assert.deepEqual(turnedMind(m, { outward: !m.outward }), mind(!m.outward, m.first, m.second))
    for (const f of FACULTIES) {
      // Put first: of the leader's own kind, the helper stays; of the other kind, the leader helps.
      const led = turnedMind(m, { first: f })
      assert.equal(led.first, f)
      assert.equal(led.second, secondsTo(f).includes(m.second) ? m.second : m.first, `${mindLine(m)}, ${f} first`)
      assert.ok(MINDS.some((x) => mindLine(x) === mindLine(led)))
      // Put second: only a faculty of the other kind can help; another changes nothing.
      const helped = turnedMind(m, { second: f })
      assert.deepEqual(helped, secondsTo(m.first).includes(f) ? mind(m.outward, m.first, f) : m, `${mindLine(m)}, ${f} second`)
    }
  }
  assert.deepEqual(turnedMind(mind(true, 'feeling', 'intuition'), { outward: false, first: 'sensation', second: 'thinking' }), mind(false, 'sensation', 'thinking'), 'all at once')
})

test('the four-letter shorthand is understood where a player types it and is written nowhere the product shows', () => {
  assert.equal(Object.keys(TYPED).length, 16)
  for (const [word, want] of Object.entries(TYPED)) for (const said of [word, word.toLowerCase(), ` ${word} `]) assert.deepEqual(mindSaid(said), mind(...want), said)
  for (const bad of ['', 'XXXX', 'INT', 'INTJJ', 'EIEI', 'TSEJ', null as unknown as string]) assert.equal(mindSaid(bad), null, String(bad))
  const code = new RegExp(`\\b(?:${Object.keys(TYPED).join('|')})\\b`, 'i')
  assert.match('a mind (INTJ)', code)
  for (const n of [SLOANE_NATURE, ...crowd().slice(0, 512)]) assert.doesNotMatch([...describeNature(n), natureLine(n.levels)].join('\n'), code)
  const file = readFileSync(fileURLToPath(new URL('./nature.ts', import.meta.url)), 'utf8')
  assert.doesNotMatch(file, code, 'not even in the rules\' own words')
})

test('the nine drives: three to a centre, each in the city\'s own words, each pulling on the leanings as the studies\' votes fell', () => {
  assert.deepEqual(CENTRES, ['gut', 'heart', 'head'])
  assert.deepEqual(DRIVES.map((d) => d.n), [1, 2, 3, 4, 5, 6, 7, 8, 9])
  assert.deepEqual(CENTRES.map(centreDrives), [[1, 8, 9], [2, 3, 4], [5, 6, 7]])
  // The votes: of the nine studies one published review counts, how many found people of that point higher (+) or
  // lower (−) on each leaning, in the order company, warmth, order, curiosity, nerve; none where fewer than five agreed.
  assert.deepEqual(DRIVES.map((d) => d.votes), [
    [0, 0, 9, 0, 0], [9, 7, 0, 0, 0], [6, -5, 5, 0, 0], [0, 0, -6, 6, -8], [-9, 0, 0, 0, 0], [-6, 0, 0, -5, -8], [9, 0, -6, 9, 0], [8, -9, 0, 0, 6], [0, 9, 0, 0, 0],
  ])
  assert.deepEqual(DRIVES.map((d) => d.pull), [
    [0, 0, 100, 0, 0], [79, 61, 0, 0, 0], [65, -54, 54, 0, 0], [0, 0, -51, 51, -69], [-100, 0, 0, 0, 0], [-54, 0, 0, -45, -72], [64, 0, -43, 64, 0], [59, -67, 0, 0, 45], [0, 100, 0, 0, 0],
  ])
  for (const d of DRIVES) {
    assert.ok(Object.isFrozen(d) && Object.isFrozen(d.votes) && Object.isFrozen(d.pull))
    assert.ok(d.votes.every((v) => Number.isInteger(v) && (v === 0 || (Math.abs(v) >= 5 && Math.abs(v) <= 9))), `${d.n}: a vote is none, or five to nine of nine`)
    // Every pull is a direction of the same length (100, to the rounding), so no drive outweighs another.
    assert.ok(Math.abs(Math.hypot(...d.pull) - 100) < 1, `${d.n}: ${Math.hypot(...d.pull)}`)
    assert.ok(d.pull.every((w, i) => Number.isInteger(w) && Math.sign(w) === Math.sign(d.votes[i]) && !Object.is(w, -0)))
    assert.match(d.aim, /^to [a-z' ]+$/)
    assert.match(d.doing, /^[a-z]+ing [A-Za-z ]+$/)
    assert.ok(screen(`What moves you: ${d.aim}.`).admissible && screen(`Mostly ${d.doing}.`).admissible, d.aim)
  }
  assert.equal(new Set(DRIVES.map((d) => d.aim)).size, 9)
  assert.equal(new Set(DRIVES.map((d) => d.doing)).size, 9)
  assert.equal(driveScore([1, 2, 3, 2, 3], 1), 300)
  assert.equal(driveScore([1, 2, 3, 2, 3], 2), 79 + 2 * 61)
  assert.equal(driveScore([1, 2, 3, 2, 3], 0), Number.NEGATIVE_INFINITY)
  assert.equal(driveScore([1, 2, 3, 2, 3], 10), Number.NEGATIVE_INFINITY)
})

test('drivesOf: one drive from each centre, the strongest first, agreeing with how the person leans; a tie falls the same way every time', () => {
  for (const levels of everyLevels()) {
    for (const tie of [0, 4]) {
      const drives = drivesOf(levels, tie)
      assert.deepEqual(validateDrives(drives), drives, levels.join())
      assert.deepEqual(drives.map((n) => DRIVES[n - 1].centre).sort(), ['gut', 'head', 'heart'])
      const scores = drives.map((n) => driveScore(levels, n))
      assert.ok(scores[0] >= scores[1] && scores[1] >= scores[2], `${levels.join()}: strongest first`)
      // Each is its centre's best: no other drive of that centre pulls on this person more.
      for (const n of drives) for (const other of centreDrives(DRIVES[n - 1].centre)) assert.ok(driveScore(levels, n) >= driveScore(levels, other), `${levels.join()}: ${n} over ${other}`)
    }
  }
  // As the leanings point: the very outgoing, curious and easygoing chase everything; the very reserved want to
  // understand; the very warm keep the peace; the very careful set things right.
  assert.equal(drivesOf([3, 1, -3, 3, 1])[0], 7)
  assert.equal(drivesOf([-3, 1, 1, 1, 1])[0], 5)
  assert.equal(drivesOf([1, 3, 1, 1, 1])[0], 9)
  assert.equal(drivesOf([1, 1, 3, 1, 1])[0], 1)
  assert.deepEqual(drivesOf(SLOANE_NATURE.levels), [1, 2, 7])
  // A tie (as warm as careful: setting things right and keeping the peace pull alike) falls by the person's own
  // number, the same way every time, and not the same way for everyone.
  const even: Levels = [-3, 2, 2, -1, -3]
  assert.equal(driveScore(even, 1), driveScore(even, 9))
  assert.deepEqual(drivesOf(even, 0), drivesOf(even, 0))
  const gut = (tie: number): number => drivesOf(even, tie).find((n) => DRIVES[n - 1].centre === 'gut') ?? 0
  assert.deepEqual(new Set(Array.from({ length: 9 }, (_, t) => gut(t))), new Set([1, 9]))
  for (const odd of [Number.NaN, -3, 2.7, Number.POSITIVE_INFINITY]) assert.deepEqual(validateDrives(drivesOf(even, odd)), drivesOf(even, odd), String(odd))
  // In a crowd every drive leads somebody, no centre leads fewer than one in five or more than one in two.
  const lead = Array.from({ length: 10 }, () => 0)
  const centre: Record<string, number> = { gut: 0, heart: 0, head: 0 }
  const signatures = new Set<string>()
  for (const n of crowd()) { lead[n.drives[0]]++; centre[DRIVES[n.drives[0] - 1].centre]++; signatures.add(n.drives.join('')) }
  for (let n = 1; n <= 9; n++) assert.ok(lead[n] / CROWD > 0.03 && lead[n] / CROWD < 0.2, `drive ${n} leads ${lead[n]}`)
  for (const c of CENTRES) assert.ok(centre[c] / CROWD > 0.2 && centre[c] / CROWD < 0.5, `${c} leads ${centre[c]}`)
  assert.ok(signatures.size > 100, `${signatures.size} of the 162 orders of three are somebody's`)
  // As kept: three whole numbers of 1 to 9, one from each centre.
  assert.deepEqual(validateDrives([5, 1, 4]), [5, 1, 4])
  assert.ok(Object.isFrozen(validateDrives([5, 1, 4])))
  for (const bad of [[1, 8, 9], [5, 5, 1], [5, 1], [5, 1, 4, 2], [0, 1, 4], [5, 1, 10], [5, 1, 4.5], ['5', '1', '4'], null, '514']) assert.equal(validateDrives(bad), null, JSON.stringify(bad))
  assert.equal(drivesLine([5, 1, 4]), '5 · 1 · 4: to understand, to set things right, to stay true to oneself')
})

test('the year: its place in the sixty-year count, the animal from the branch and the phase from the stem, as the calendar reckons them', () => {
  assert.equal(YEARS, 60)
  assert.deepEqual(ANIMALS, ['Rat', 'Ox', 'Tiger', 'Rabbit', 'Dragon', 'Snake', 'Horse', 'Goat', 'Monkey', 'Rooster', 'Dog', 'Pig'])
  assert.deepEqual(PHASES, ['Wood', 'Fire', 'Earth', 'Metal', 'Water'])
  // Years anyone can look up: the count began again in 1984, and 2026 is a Fire Horse year.
  const KNOWN: [number, string][] = [
    [1984, 'Wood Rat'], [1985, 'Wood Ox'], [1986, 'Fire Tiger'], [1988, 'Earth Dragon'], [1990, 'Metal Horse'], [1996, 'Fire Rat'], [2000, 'Metal Dragon'],
    [2008, 'Earth Rat'], [2012, 'Water Dragon'], [2020, 'Metal Rat'], [2024, 'Wood Dragon'], [2025, 'Wood Snake'], [2026, 'Fire Horse'], [2027, 'Fire Goat'],
    [2043, 'Water Pig'], [2044, 'Wood Rat'], [1966, 'Fire Horse'], [1924, 'Wood Rat'], [1900, 'Metal Rat'], [1912, 'Water Rat'], [1949, 'Earth Ox'],
  ]
  for (const [year, name] of KNOWN) assert.equal(yearName(yearPlace(year)), name, String(year))
  assert.deepEqual([yearPlace(1984), yearPlace(2026), yearPlace(2043), yearPlace(4), yearPlace(-56), yearPlace(3)], [0, 42, 59, 0, 0, 59])
  for (const bad of [1984.5, Number.NaN, Number.POSITIVE_INFINITY, '1984' as unknown as number]) assert.equal(yearPlace(bad), -1, String(bad))
  // Sixty years apart is the same year; twelve apart the same animal; ten apart the same phase.
  for (let y = 1900; y < 2100; y++) {
    assert.equal(yearPlace(y + 60), yearPlace(y))
    assert.equal(yearAnimal(yearPlace(y + 12)), yearAnimal(yearPlace(y)))
    assert.equal(yearPhase(yearPlace(y + 10)), yearPhase(yearPlace(y)))
    assert.equal(yearPlace(y + 1), (yearPlace(y) + 1) % YEARS)
  }
  // Sixty names, none twice: every animal has one year of each phase, two years running share a phase, and an animal
  // comes back twelve years on under the next phase but one... of the stems; so the count is whole.
  const names = Array.from({ length: YEARS }, (_, p) => yearName(p))
  assert.equal(new Set(names).size, 60)
  for (const animal of ANIMALS) assert.deepEqual(new Set(names.filter((n) => n.endsWith(` ${animal}`)).map((n) => n.split(' ')[0])), new Set(PHASES), animal)
  for (const phase of PHASES) assert.equal(names.filter((n) => n.startsWith(`${phase} `)).length, 12, phase)
  for (let p = 0; p < YEARS; p += 2) assert.equal(yearPhase(p), yearPhase(p + 1), 'two stems to a phase')
  // By name, back to the place; the eighth animal answers to sheep as well.
  for (let p = 0; p < YEARS; p++) {
    assert.equal(yearNamed(yearPhase(p), yearAnimal(p)), p)
    assert.equal(yearNamed(yearPhase(p).toUpperCase(), ` ${yearAnimal(p).toLowerCase()} `), p)
  }
  assert.equal(yearNamed('fire', 'sheep'), yearNamed('Fire', 'Goat'))
  for (const [phase, animal] of [['fire', 'cat'], ['gold', 'rat'], ['', ''], [null, null]] as [string, string][]) assert.equal(yearNamed(phase, animal), -1)
  for (const bad of [-1, 60, 1.5, Number.NaN]) assert.deepEqual([yearAnimal(bad), yearPhase(bad), yearName(bad)], ['', '', ''], String(bad))
  assert.deepEqual(KEEPS_WORDS, ['makes little of the count', 'keeps the count lightly', 'keeps the count keenly'])
})

test('a nature as kept: five levels, three drives of three centres, a place in the count and a keeping, or nothing', () => {
  const good = { levels: [3, -1, 2, -2, 1], drives: [7, 3, 8], year: 42, keeps: 2 }
  assert.deepEqual(validateNature(good), good)
  const kept = validateNature(good)!
  assert.ok(Object.isFrozen(kept) && Object.isFrozen(kept.levels) && Object.isFrozen(kept.drives))
  assert.deepEqual(Object.keys(validateNature({ ...good, extra: 'x', name: 'y' })!).sort(), ['drives', 'keeps', 'levels', 'year'], 'nothing else is carried')
  for (const bad of [
    null, undefined, 'x', 7, [], { ...good, levels: [0, 1, 1, 1, 1] }, { ...good, drives: [1, 8, 9] }, { ...good, year: 60 }, { ...good, year: -1 }, { ...good, year: 1.5 },
    { ...good, keeps: 3 }, { ...good, keeps: '1' }, { levels: good.levels }, { ...good, levels: undefined },
  ]) assert.equal(validateNature(bad), null, JSON.stringify(bad))
  // Sloane's is fixed: warm, very careful, very steady, curious, a little more outgoing than not.
  assert.deepEqual(SLOANE_NATURE, { levels: [1, 2, 3, 2, 3], drives: [1, 2, 7], year: 43, keeps: 1 })
  assert.ok(Object.isFrozen(SLOANE_NATURE))
  assert.deepEqual(describeNature(SLOANE_NATURE), [
    'nature very careful, very steady, warm, curious, a bit outgoing',
    'mind   outward · feeling first, intuition second',
    'drives 1 · 2 · 7: to set things right, to be needed, to try everything once',
    'year   Fire Goat (keeps the count lightly)',
  ])
})

test('natureOfName: the nature a name gives, whatever its capitals, apart from the crowd\'s rows', () => {
  assert.deepEqual(natureOfName('Mira'), { levels: [1, -1, 1, -2, -1], drives: [3, 6, 1], year: 34, keeps: 1 })
  assert.deepEqual(natureOfName(' mira '), natureOfName('MIRA'))
  assert.deepEqual(natureOfName('Mira'), natureOfName('Mira'))
  const names = ['Mira', 'Kai', 'Nova', 'Wren', 'Tobin', 'Vega', 'Annaliese', 'Ca$$h', 'José', 'Zoë', 'Li', 'Okonkwo']
  assert.ok(new Set(names.map((n) => JSON.stringify(natureOfName(n)))).size >= names.length - 1, 'different names, different natures')
  for (const n of names) assert.deepEqual(validateNature(natureOfName(n)), natureOfName(n), n)
  for (const odd of ['', null, undefined, 42, {}]) assert.ok(validateNature(natureOfName(odd as string)), String(odd))
  // The number under it, which settles what a nature leaves even (talkLines.ts): whole, and the name's in any case.
  for (const n of names) assert.ok(Number.isInteger(seedOfName(n)) && seedOfName(n) === seedOfName(` ${n.toUpperCase()} `), n)
  assert.equal(new Set(names.map(seedOfName)).size, names.length)
})

test('parseNature: the words the console takes change what they name and nothing else, and anything else is said back plainly', () => {
  const base = natureOfName('Mira')
  const ok = (text: string): Nature => {
    const n = parseNature(text, base)
    assert.equal(typeof n, 'object', `${text}: ${String(n)}`)
    assert.deepEqual(validateNature(n), n, text)
    assert.ok(Object.isFrozen(n))
    return n as Nature
  }
  // A leaning by its word: plain is 2, 'a bit' 1, 'very' 3; the drives follow the leanings again.
  const leaned = ok('very outgoing, a bit frank')
  assert.deepEqual(leaned.levels, [3, -1, base.levels[2], base.levels[3], base.levels[4]])
  assert.deepEqual(leaned.drives, drivesOf(leaned.levels, 0))
  assert.deepEqual([leaned.year, leaned.keeps], [base.year, base.keeps])
  assert.deepEqual(ok('careful').levels[2], 2)
  assert.deepEqual(ok('bit curious').levels[3], 1)
  assert.deepEqual(ok('Very Sensitive; STEADY').levels[4], 2, 'the last word for a leaning wins')
  assert.deepEqual(ok('very outgoing and a bit frank').levels, leaned.levels)
  assert.deepEqual(ok('reserved frank easygoing practical sensitive').levels, [-2, -2, -2, -2, -2])
  assert.deepEqual(ok('very outgoing · very warm · very careful · very curious · very steady').levels, [3, 3, 3, 3, 3])
  // Any mark that closes or pauses is a gap, so a line reads as typed with a colon or a full stop.
  assert.deepEqual(ok('Very outgoing. A bit frank!').levels, leaned.levels)
  assert.deepEqual(ok('mind: inward; year: fire horse; drives: 5 1 4; keeps: keenly.'), { levels: withMind(base.levels, mind(false, 'thinking', 'sensation')), drives: [5, 1, 4], year: 42, keeps: 2 })
  // A mind by its turn and its faculties, as its line is written, or by the shorthand: sides change, how far they lean
  // stays, nerve stays.
  for (const [word, want] of Object.entries(TYPED)) {
    const m = mind(...want)
    const turnWord = m.outward ? 'outward' : 'inward'
    for (const text of [mindLine(m), `mind ${turnWord} ${m.first} ${m.second}`, `${turnWord}, ${m.first}, ${m.second}`, word, word.toLowerCase(), `mind ${word}`]) {
      const turned = ok(text)
      assert.deepEqual(mindOf(turned.levels), m, text)
      assert.deepEqual(turned.levels.map(Math.abs), base.levels.map(Math.abs))
      assert.equal(turned.levels[4], base.levels[4])
      assert.deepEqual(turned.drives, drivesOf(turned.levels, 0))
    }
  }
  // Mira's mind is outward, thinking first, sensation second. One part of it alone, and the other words for the parts.
  assert.equal(mindLine(mindOf(base.levels)), 'outward · thinking first, sensation second')
  for (const [text, want] of [
    ['inward', mind(false, 'thinking', 'sensation')], ['introverted', mind(false, 'thinking', 'sensation')], ['extraverted', mind(true, 'thinking', 'sensation')],
    ['feeling first', mind(true, 'feeling', 'sensation')], ['feeling', mind(true, 'feeling', 'sensation')], ['intuition second', mind(true, 'thinking', 'intuition')],
    ['intuition first', mind(true, 'intuition', 'thinking')], ['sensing first, feeling second', mind(true, 'sensation', 'feeling')], ['mind intuitive', mind(true, 'intuition', 'thinking')],
  ] as const) assert.deepEqual(mindOf(ok(text).levels), want, text)
  assert.deepEqual(ok('inward, intuition first, thinking second, very reserved').levels, [-3, -1, 1, 2, -1], 'a mind, then a leaning said after it')
  // Drives by number, one from each centre, in the order given; then they stay as named whatever else changes.
  for (const text of ['drives 5 1 4', 'drives 5-1-4', 'drives 514', 'drive 5, 1, 4', 'drives 5 · 1 · 4']) assert.deepEqual(ok(text).drives, [5, 1, 4], text)
  assert.deepEqual(ok('drives 5 1 4').levels, base.levels)
  assert.deepEqual(ok('very outgoing drives 5 1 4').drives, [5, 1, 4])
  assert.deepEqual(ok('drives 5 1 4 very outgoing').drives, [5, 1, 4])
  // The year by phase and animal, and the keeping: the leanings and the drives are untouched.
  const year = ok('year fire horse')
  assert.deepEqual([year.year, year.levels, year.drives, year.keeps], [42, base.levels, base.drives, base.keeps])
  assert.equal(ok('year Metal Sheep').year, yearNamed('metal', 'goat'))
  assert.deepEqual(['keeps little', 'keeps lightly', 'keeps keenly'].map((t) => ok(t).keeps), [0, 1, 2])
  assert.deepEqual(ok('keeps keenly').drives, base.drives)
  // All at once, as the usage line shows it.
  const all = ok('very outgoing, a bit frank, inward, intuition first, thinking second, drives 5 1 4, year water rat, keeps keenly')
  assert.deepEqual(all, { levels: [-3, -1, 1, 2, -1], drives: [5, 1, 4], year: 48, keeps: 2 })
  // What is not understood is said back, and nothing is changed.
  const no = (text: unknown, want: RegExp): void => { const n = parseNature(text as string, base); assert.equal(typeof n, 'string', JSON.stringify(text)); assert.match(n as string, want) }
  no('', /say what to change/)
  no('   ', /say what to change/)
  no(null, /say what to change/)
  no('very', /after 'very' comes a leaning: reserved, outgoing, frank, warm, easygoing, careful, practical, curious, sensitive, steady/)
  no('a bit loud', /after 'a bit' comes a leaning/)
  no('loud', /not a word for a nature: 'loud'/)
  no('x'.repeat(5000), /^not a word for a nature: 'x{23}…'$/)
  no('a careful', /not a word for a nature: 'a'/)
  no('mind', /a mind is a turn and two faculties \(inward, intuition first, thinking second\): outward or inward; thinking, feeling, sensation, intuition/)
  no('mind loud', /a mind is a turn and two faculties/)
  no('feeling second', /thinking is helped by a faculty of the other kind: sensation or intuition/)
  no('intuition first, sensation second', /intuition is helped by a faculty of the other kind: thinking or feeling/)
  // The drives' numbers are said with what each stands for, so nobody has to know them beforehand.
  no('drives 1 8 9', /one from each centre, the first the strongest: gut 1 to set things right, 8 to hold one's own, 9 to keep the peace; heart 2 to be needed, .*; head 5 to understand, /)
  for (const d of DRIVES) assert.ok(DRIVES_HELP.includes(`${d.n} ${d.aim}`), d.aim)
  no('drives 5 1', /one from each centre/)
  no('drives', /one from each centre/)
  no('year fire', /a year is a phase and an animal/)
  no('year fire cat', /a year is a phase and an animal: Wood, Fire, Earth, Metal, Water; Rat, Ox/)
  no('keeps', /keeps is keenly, lightly or little/)
  no('keeps often', /keeps is keenly, lightly or little/)
  for (const odd of [42, {}, [], undefined]) assert.doesNotThrow(() => parseNature(odd as unknown as string, base))
})

test('the dials: one thing changed at a time, always a nature the roster keeps; a leaning or a mind lets the drives follow, a drive set by hand stays', () => {
  const base: Nature = { levels: [2, -1, 1, -2, -1], drives: [3, 8, 6], year: 1, keeps: 2 }
  // A leaning: that one level, and the drives as the leanings now give them.
  const outgoing = withLevel(base, 0, 3)
  assert.deepEqual(outgoing, { levels: [3, -1, 1, -2, -1], drives: drivesOf([3, -1, 1, -2, -1], 0), year: 1, keeps: 2 })
  for (let t = 0; t < TRAITS.length; t++) for (const level of LEVELS) {
    const next = withLevel(base, t, level)
    if (level === base.levels[t]) { assert.equal(next, base, 'the stop that is lit: nothing changes'); continue }
    assert.deepEqual(validateNature(next), next)
    assert.ok(Object.isFrozen(next) && Object.isFrozen(next.levels))
    assert.deepEqual(next.levels.filter((_, i) => i !== t), base.levels.filter((_, i) => i !== t))
    assert.equal(next.levels[t], level)
    assert.deepEqual([next.year, next.keeps], [base.year, base.keeps])
  }
  for (const [t, level] of [[5, 1], [-1, 1], [0, 0], [0, 4], [1.5, 1], [0, Number.NaN]]) assert.equal(withLevel(base, t, level), base, `${t} ${level}`)
  // A part of the mind: the sides it needs, how far they lean kept, the drives following.
  const was = mindOf(base.levels)
  for (const part of [{ outward: true }, { outward: false }, ...FACULTIES.map((first) => ({ first })), ...FACULTIES.map((second) => ({ second }))]) {
    const next = withMindPart(base, part)
    if (mindLine(turnedMind(was, part)) === mindLine(was)) { assert.equal(next, base, JSON.stringify(part)); continue }
    assert.deepEqual(mindOf(next.levels), turnedMind(was, part), JSON.stringify(part))
    assert.deepEqual(next.levels.map(Math.abs), base.levels.map(Math.abs))
    assert.deepEqual(next.drives, drivesOf(next.levels, 0))
    assert.deepEqual(validateNature(next), next)
  }
  assert.equal(withMindPart(base, { first: 'x' as Faculty }), base)
  // A drive takes the place of its centre's: the order of the centres stays, and the other two are untouched.
  assert.deepEqual(withDrive(base, 2).drives, [2, 8, 6])
  assert.deepEqual(withDrive(base, 9).drives, [3, 9, 6])
  assert.deepEqual(withDrive(base, 5).drives, [3, 8, 5])
  assert.deepEqual(withDrive(base, 3).drives, [3, 8, 6])
  for (let n = 1; n <= 9; n++) assert.deepEqual(validateNature(withDrive(base, n)), withDrive(base, n))
  for (const bad of [0, 10, 2.5, Number.NaN]) assert.equal(withDrive(base, bad), base, String(bad))
  // A centre leads: its drive first, the other two as they stood. Every order of the three can be reached.
  assert.deepEqual(withLead(base, 'gut').drives, [8, 3, 6])
  assert.deepEqual(withLead(base, 'head').drives, [6, 3, 8])
  assert.deepEqual(withLead(base, 'heart').drives, [3, 8, 6])
  const reached = new Set<string>()
  const walk = (n: Nature, depth: number): void => { reached.add(n.drives.join('')); if (depth) for (const c of CENTRES) walk(withLead(n, c), depth - 1) }
  walk(base, 3)
  assert.equal(reached.size, 6)
  assert.equal(withLead(base, 'spleen' as unknown as 'gut'), base)
  // A drive set by hand stays through a change of year or keeping, and goes when a leaning changes.
  const byHand = withDrive(base, 2)
  assert.deepEqual(withKeeps(withYear(byHand, 42), 0), { ...byHand, year: 42, keeps: 0 })
  assert.deepEqual(withLevel(byHand, 4, 3).drives, drivesOf([2, -1, 1, -2, 3], 0))
  for (const bad of [-1, 60, 1.5, Number.NaN]) assert.equal(withYear(base, bad), base, String(bad))
  for (const bad of [-1, 3, 1.5, Number.NaN]) assert.equal(withKeeps(base, bad), base, String(bad))
  for (const next of [withYear(base, 59), withKeeps(base, 1)]) assert.deepEqual(validateNature(next), next)
  // What is asked for and already so gives the nature itself back, so a press on a lit stop throws nothing away: not a
  // drive set by hand, and not the drives a name's own nature drew by lot between equals.
  for (const n of [byHand, base, ...crowd().slice(0, 256)]) {
    const mind = mindOf(n.levels)
    for (let t = 0; t < TRAITS.length; t++) assert.equal(withLevel(n, t, n.levels[t]), n)
    for (const part of [{}, { outward: mind.outward }, { first: mind.first }, { second: mind.second }, { ...mind }]) assert.equal(withMindPart(n, part), n)
    for (const d of n.drives) assert.equal(withDrive(n, d), n)
    assert.equal(withLead(n, DRIVES[n.drives[0] - 1].centre), n)
    assert.equal(withYear(n, n.year), n)
    assert.equal(withKeeps(n, n.keeps), n)
  }
})

test('the module is pure and reads, scores or types nobody: no DOM, no engine, no clock, no randomness, no store, and only the hash from elsewhere', () => {
  const text = readFileSync(fileURLToPath(new URL('./nature.ts', import.meta.url)), 'utf8')
  assert.doesNotMatch(text, /from '(?:three|react)[^']*'|engine\.ts'|\bdocument\.|\bwindow\.|Date\.now|performance\.now|Math\.random|localStorage|fetch\(/)
  assert.ok(!text.includes('(?<=') && !text.includes('(?<!'), 'no lookbehind')
  assert.deepEqual([...text.matchAll(/^import (?:type )?\{[^}]*\} from '([^']+)'/gm)].map((m) => m[1]), ['../03_Spawn_Agents/skills.ts'])
  // Nothing here takes the player: a nature is a row's, a name's or one the player set for an agent of their own.
  assert.doesNotMatch(text, /profile\.ts|playerName|answers?\b.*\bscore/i)
})
