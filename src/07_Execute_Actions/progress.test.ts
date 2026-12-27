// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It pins the page's keeper of the operator's progression and the console's side of it: a
 * round's three actions and reaction, a skill's minute of rest, the save after every change and the listeners told,
 * the one record that two tabs of the city keep between them, the reroll and the training through the keeper, the
 * purchase gate saved in one write, a reset; which console
 * commands earn a check (doing something does, reading does not) and that a command with an error earns nothing; the
 * round clock run without a check; what the recruiter's events earn (an arrival, an understood spoken request); the
 * HUD chip's finished strings; the `progress` command's every form; a rest at home through the keeper (saved, told,
 * kept across a reload, said on every check, in `progress` and on the chip) and the home card's words for it; the
 * progress card's every line (cardOf: the standing, the skills and their rests, the Train and Reroll buttons' words and
 * when there are none, the last check, the surprises, what pays); and the
 * text's rules (no upstream names, no scrubbed words, nothing about conditioning, no slash in the HUD's words, no
 * urgency in a rest's).
 * What breaks if it is removed? Reading `help` could earn credits, a failed command could pay, one recruit could pay
 * twice, a purchase could go unsaved or be written over by another tab, the HUD's pips could stay spent, or the
 * progress text could drift into words the product does not use.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { CRIT_SUCCESS, FAILURE, SUCCESS } from '../02_Define_The_Rules/degrees.ts'
import {
  AT, BONUS, BONUS_SURE_AFTER, HERO_MAX, MAX_LEVEL, OPERATOR_SKILLS, PURCHASE, REST_CHECKS, ROUND_MS, SKILL_REST_MS, STARTING_CREDITS, TASK_PAYOUT,
  attempt, newRecord, reroll, seal, type Check, type FindLine,
} from '../02_Define_The_Rules/progression.ts'
import { DEED } from '../02_Define_The_Rules/cityDeeds.ts'
import { JOB, JOB_SLOTS, RUN_MAX, boardOf, settleBoard, type GrindNews, type Job } from '../02_Define_The_Rules/grind.ts'
import { PROGRESS_KEY, PROGRESS_SET_ASIDE_KEY, saveProgress } from '../05_Observe_Environment/progressStore.ts'
import type { ProfileStore } from '../05_Observe_Environment/profile.ts'
import {
  CREDITS_TERMS, HUD_CUE_MS, RECORD_TERMS, RUN_SHOWN, TRAVEL_STEP_M, cardOf, cardSwap, checkLines, commandSkill, createProgress, cueLabel, cueOf, earnFromRecruiter, followTabs, foundWords, grouped, hudProgress,
  STILL_CHECKS, jobBrief, jobCount, jobLines, jobTitle, markLine, nearestJob, pips, progressBridge, restOffer, restTake, runLine, statusLines, stillLines, stillToast, surpriseToast, tableLines,
  workBrief, workCueOf, workLines, workToast, workWords, worthCue, worthWork, type Progress, type ProgressCue,
} from './progress.ts'
import { run, type CommandResult } from './terminal/commands.ts'
import { offlineBridge, type TerminalBridge } from './terminal/bridge.ts'

const BRAND = { name: 'TESTBRAND', version: '9.8.7', host: 'testhost' }

function memory(): ProfileStore & { map: Map<string, string>; writes: number } {
  const map = new Map<string, string>()
  const s = { map, writes: 0, getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => { s.writes++; map.set(k, v) }, removeItem: (k: string) => { map.delete(k) } }
  return s
}

function keeper(store: ProfileStore | null = null): { p: Progress; t: { now: number } } {
  const t = { now: 0 }
  return { p: createProgress({ store, seed: () => 77, now: () => t.now }), t }
}

test('a round: three actions, then nothing until the next round; the reaction is apart', () => {
  const { p, t } = keeper()
  assert.ok(p.earn('computers'))
  assert.ok(p.earn('piloting'))
  assert.ok(p.earn('robotics'))
  assert.equal(p.earn('security'), null, 'no action left')
  assert.ok(p.earn('security', true), 'the reaction')
  assert.equal(p.earn('swarm', true), null)
  t.now += ROUND_MS
  assert.ok(p.earn('swarm'), 'a new round')
})

test('a skill rests a minute after its check; a refused check spends nothing', () => {
  const { p, t } = keeper()
  assert.ok(p.earn(0))
  assert.equal(p.earn(0), null)
  assert.equal(p.record[AT.actions] & 3, 2, 'the refusal spent no action')
  assert.equal(p.restFor(0), SKILL_REST_MS)
  t.now += SKILL_REST_MS - 1
  assert.equal(p.earn(0), null)
  t.now += 1
  assert.ok(p.earn(0))
  assert.equal(p.restFor(1), 0)
  assert.throws(() => p.earn('nothing' as never), /no skill 'nothing'/)
  assert.throws(() => p.earn(8), /no skill/)
})

test('every change is saved and told; a stored record is picked up again', () => {
  const s = memory()
  const { p } = keeper(s)
  const told: (number | null)[] = []
  const off = p.subscribe((c) => told.push(c ? c.skill : null))
  const c = p.earn('optics')!
  assert.deepEqual(told, [6])
  assert.ok(s.map.has(PROGRESS_KEY))
  assert.equal(p.buy('look', 3, 1, 10), PURCHASE.bought)
  assert.deepEqual(told, [6, null])
  assert.equal(p.buy('look', 3, 1, 10), PURCHASE.owned)
  assert.deepEqual(told, [6, null], 'a refused purchase changes nothing')
  off()
  p.earn('voice')
  assert.equal(told.length, 2)
  const again = createProgress({ store: s, now: () => 0 })
  assert.equal(again.owns('look', 3), true)
  assert.equal(again.record[AT.credits], STARTING_CREDITS + c.credits + (again.record[AT.earned] - c.credits) - 10)
  assert.equal(again.setAside(), null)
})

test('a damaged stored record is set aside and said; a new operator starts', () => {
  const s = memory()
  s.map.set(PROGRESS_KEY, '{"v":1,"words":[1,2,3]}')
  const p = createProgress({ store: s, now: () => 0, seed: () => 1 })
  assert.match(p.setAside()!, /does not have its words/)
  assert.equal(p.record[AT.level], 1)
  assert.ok(statusLines(p).some((l) => /set aside/.test(l)))
  assert.ok(s.map.has(PROGRESS_SET_ASIDE_KEY))
  // A reset erases the record for good, as the card says: the copy set aside goes with it, and is spoken of no more.
  p.reset()
  assert.equal(s.map.has(PROGRESS_SET_ASIDE_KEY), false)
  assert.equal(p.setAside(), null)
  assert.ok(!statusLines(p).some((l) => /set aside/.test(l)))
  assert.deepEqual([...s.map.keys()], [PROGRESS_KEY], 'the new operator\'s record, and nothing of the old one')
})

test('credits come in only by play: what the keeper can do is this list, and nothing on it sells, gifts, sends or cashes them out', () => {
  assert.deepEqual(Object.keys(createProgress({ store: null })).sort(), [
    'buy', 'canBuy', 'catchUp', 'earn', 'last', 'news', 'owns', 'record', 'reroll', 'reset', 'restAtHome', 'restFor', 'round', 'setAside', 'spend', 'spendResolve',
    'still', 'subscribe', 'swap', 'train', 'travel',
  ], 'a new way in or out of the record is a decision about the economy: read "The lines that need a lawyer" in docs/progression.md first')
})

test('two tabs of the city keep one record: each takes up what the other saved before it changes anything', () => {
  const s = memory()
  const tab = (seed: number): Progress => createProgress({ store: s, seed: () => seed, now: () => 0 })
  // Both open before anything is saved: two new operators in memory, and the one that saves first is the one they share.
  const a = tab(1), b = tab(2)
  const told: string[] = []
  b.subscribe((c, n) => { told.push(c || n ? 'its own' : 'a change') })
  assert.equal(b.catchUp(), false, 'nothing is stored yet')
  a.earn('optics')
  assert.equal(b.catchUp(), true)
  assert.deepEqual(told, ['a change'], 'said as a change, never cued as a check of this tab\'s own')
  assert.deepEqual([...b.record], [...a.record])
  assert.equal(b.catchUp(), false, 'and once')
  assert.equal(told.length, 1)

  // A purchase in one, then a check in the other, which had not looked: the coat and its price are both in the record after it.
  assert.equal(b.buy('look', 3, 1, 10), PURCHASE.bought)
  const before = b.record[AT.credits]
  const c = a.earn('voice')!
  const n = a.news()!
  assert.equal(a.owns('look', 3), true)
  assert.equal(a.record[AT.checks], 2)
  assert.equal(a.record[AT.credits], before + c.credits + (c.found && !c.found.line ? c.found.credits : 0) + n.runCredits + n.done.reduce((t, d) => t + d.credits, 0))
  // Metres walked in one move the job the other sees, and the other's next check keeps them.
  for (let i = 0; i < 5; i++) a.travel(DEED.walk, 5)
  assert.equal(b.earn('computers') !== null && b.record[AT.checks] === 3, true)
  assert.equal(boardOf(b.record)[0]?.at, 25)

  // The last check of a tab was made on a record that has moved on: it cannot be rerolled there, and no hero point goes.
  a.record[AT.hero] = 1
  const hero = b.record[AT.hero]
  assert.throws(() => a.reroll(), /no check to reroll yet/)
  assert.equal(a.last(), null)
  assert.equal(a.news(), null)
  assert.equal(a.record[AT.hero], hero, 'the hero points are the shared record\'s')

  // A reset in one is a reset in both: the old record is not written back by a tab that still held it.
  b.reset()
  const fresh = b.record[AT.seed]
  a.earn('robotics')
  assert.deepEqual([a.record[AT.seed], a.record[AT.checks], a.owns('look', 3)], [fresh, 1, false])
  assert.equal(tab(3).record[AT.seed], fresh)
})

test('every way a tab can change the record looks at what the other tab saved first', () => {
  const ways: readonly (readonly [string, (p: Progress) => unknown])[] = [
    ['earn', (p) => p.earn('swarm')],
    ['train', (p) => p.train('computers')],
    ['buy', (p) => p.buy('look', 4, 1, 10)],
    ['spend', (p) => p.spend(1)],
    ['spendResolve', (p) => p.spendResolve(1)],
    ['restAtHome', (p) => p.restAtHome(0)],
    ['travel', (p) => { for (let i = 0; i < 5; i++) p.travel(DEED.walk, 5) }],
    ['swap', (p) => p.swap(0)],
  ]
  for (const [name, change] of ways) {
    const s = memory()
    const [one, two] = [1, 2].map((seed) => createProgress({ store: s, seed: () => seed, now: () => 0 }))
    one.record[AT.increases] = 1
    seal(one.record)
    assert.equal(one.buy('look', 3, 1, 10), PURCHASE.bought)
    const was = s.writes
    change(two)
    assert.ok(s.writes > was, `${name}: it changed the record and saved it`)
    const words = (JSON.parse(s.map.get(PROGRESS_KEY)!) as { words: number[] }).words
    assert.deepEqual([words[AT.seed], two.owns('look', 3)], [1, true], `${name}: on the record the other tab had saved, purchase and all`)
  }
})

test('what another page wrote is taken up only when it is a record that stands and is no older than this one', () => {
  const s = memory()
  const { p } = keeper(s)
  p.earn('optics')
  const old = s.map.get(PROGRESS_KEY)!
  p.earn('voice')
  const words = [...p.record]
  // A tab still open on an older build writes its own, older copy: this one stands, and its next save puts it back.
  s.map.set(PROGRESS_KEY, old)
  assert.equal(p.catchUp(), false)
  assert.deepEqual([...p.record], words)
  assert.ok(p.spendResolve(1))
  assert.equal((JSON.parse(s.map.get(PROGRESS_KEY)!) as { words: number[] }).words[AT.checks], 2)
  // Text that is no record is set aside, as it is at the start, and this operator goes on: no new one began.
  s.map.set(PROGRESS_KEY, '{"v":1,"words":[1,2,3]}')
  assert.equal(p.catchUp(), false)
  assert.equal(s.map.get(PROGRESS_SET_ASIDE_KEY), '{"v":1,"words":[1,2,3]}')
  assert.equal(p.setAside(), null)
  assert.equal(p.record[AT.checks], 2)
  assert.ok(p.spendResolve(1))
  assert.equal(createProgress({ store: s, now: () => 0 }).record[AT.checks], 2)
  // Cleared site data is no record of anyone's: what this page holds is saved again at its next change.
  s.map.clear()
  assert.equal(p.catchUp(), false)
  assert.equal(p.record[AT.checks], 2)
  // A keeper with nowhere to keep a record has nobody to share one with.
  assert.equal(keeper(null).p.catchUp(), false)
})

test('followTabs: another tab\'s save is heard as it happens and a tab seen again looks once more; other keys, a hidden tab and node do nothing', () => {
  let looks = 0
  const p = { catchUp: (): boolean => { looks++; return true } }
  const document = Object.assign(new EventTarget(), { visibilityState: 'visible' })
  const host = Object.assign(new EventTarget(), { document })
  const saved = (key: string | null): void => { host.dispatchEvent(Object.assign(new Event('storage'), { key })) }
  const off = followTabs(p, host)
  saved(PROGRESS_KEY)
  assert.equal(looks, 1)
  saved('civic-simulation:look:v1')
  saved(null)
  assert.equal(looks, 1)
  document.visibilityState = 'hidden'
  document.dispatchEvent(new Event('visibilitychange'))
  assert.equal(looks, 1)
  document.visibilityState = 'visible'
  document.dispatchEvent(new Event('visibilitychange'))
  assert.equal(looks, 2)
  off()
  saved(PROGRESS_KEY)
  document.dispatchEvent(new Event('visibilitychange'))
  assert.equal(looks, 2)
  followTabs(p, {})()
  assert.equal(looks, 2)
  assert.match(readFileSync(new URL('./progress.ts', import.meta.url), 'utf8'), /page = createProgress\(\{ finds: SHOP_FINDS \}\)\n    followTabs\(page, globalThis as TabHost\)/, 'the page\'s own keeper follows them')
})

test('a new session tops the hero points up to one', () => {
  const s = memory()
  const r = newRecord(5)
  r[AT.hero] = 0
  seal(r)
  saveProgress(r, s)
  assert.equal(createProgress({ store: s }).record[AT.hero], 1)
})

test('train, reroll, spend and reset through the keeper', () => {
  const { p } = keeper()
  assert.throws(() => p.train('computers'), /no skill increase/)
  p.record[AT.increases] = 1
  seal(p.record)
  assert.equal(p.train('computers'), 'expert')
  assert.throws(() => p.reroll(), /no check to reroll/)
  const c = p.earn('computers')!
  if (c.degree < 3) assert.equal(p.reroll().reroll, true)
  assert.equal(p.spend(STARTING_CREDITS * 1000), false)
  assert.equal(p.spendResolve(100), false)
  assert.ok(p.spendResolve(1))
  p.reset()
  assert.equal(p.record[AT.level], 1)
  assert.equal(p.record[AT.ranks], 1)
  assert.equal(p.last(), null)
})

test('which commands earn: doing something does, reading the city does not', () => {
  const earns: [string, string[], number][] = [
    ['noir', ['print(1);'], 0], ['r0', ['1 2 + .'], 0], ['run', ['rust: 1'], 0],
    ['sh', ['ls /bin | wc -l'], 0], ['sh', ['stats --once > now.txt'], 0], ['sh', ['for f in *; do cat $f; done'], 0], ['sh', ['mkdir a && cd a'], 0],
    ['robot', ['set', 'arm', 'j1', '0.2'], 2], ['robot', ['demo'], 2],
    ['harness', ['run', 'sanctuary'], 3], ['act', ['gate'], 3], ['act', ['log', 'verify'], 3], ['swarm', ['audit verify'], 3],
    ['act', ['ok'], 4], ['swarm', ['run fix the build'], 4], ['recruit', ['rally', '12'], 4], ['ask', ['rust: why'], 4],
    ['ask', ['rust,go: why'], 4], ['ping', ['go'], 4],
    ['say', ['design: hello'], 5], ['sloane', ['say hello'], 5],
    ['rain', ['on'], 6], ['ghost', ['off'], 6], ['time', ['21:00'], 6], ['xr', ['vr'], 6], ['record', ['start'], 6],
    ['look', ['preset', 'navy', 'suit'], 7], ['look', ['random'], 7],
    ['car', ['paint', 'crimson'], 7], ['car', ['buy', 'spoiler', 'lip'], 7], ['car', ['preset', 'track'], 7], ['car', ['reset'], 7],
  ]
  for (const [name, args, skill] of earns) assert.equal(commandSkill(name, args), skill, `${name} ${args.join(' ')}`)
  const reads: [string, string[]][] = [
    ['noir', []], ['noir', ['reset']], ['noir', ['words']], ['noir', ['asm 1']], ['r0', ['reset']], ['run', []],
    ['sh', []], ['sh', ['ls']], ['sh', ['cat /proc/city/stats']], ['sh', ['format disk']],
    ['robot', []], ['harness', ['list']], ['act', []], ['act', ['log']], ['act', ['list']], ['act', ['no']], ['swarm', ['status']], ['swarm', ['plan x']],
    ['swarm', ['audit']], ['recruit', []], ['recruit', ['stop']], ['recruit', ['dismiss']], ['recruit', ['install']],
    // The arrival earns Swarm command and an understood spoken request earns Acoustics and voice (earnFromRecruiter).
    ['recruit', ['rust']], ['recruit', ['listen']], ['ask', []], ['ask', ['provider claude']],
    ['ask', ['connect claude http://127.0.0.1:1']], ['ask', ['server http://127.0.0.1:11434']], ['ping', []], ['ping', ['clear']],
    ['say', ['voice anna']], ['sloane', ['voices']], ['rain', []], ['ghost', []], ['time', []], ['xr', []], ['xr', ['off']],
    ['record', ['stop']], ['look', []], ['look', ['show']], ['car', []], ['car', ['show']], ['car', ['parts', 'rim']], ['car', ['style', 'coupe']], ['help', []], ['stats', []], ['progress', []], ['progress', ['reroll']],
    ['goal', ['fix the build']], ['operator', ['unlock']], ['map', ['city']], ['haptics', ['off']],
  ]
  for (const [name, args] of reads) assert.equal(commandSkill(name, args), -1, `${name} ${args.join(' ')}`)
})

test('the round clock runs without a check: round() refills after ROUND_MS, says how long until then, and neither saves nor tells', () => {
  const s = memory()
  const { p, t } = keeper(s)
  assert.ok(p.earn('computers'))
  assert.ok(p.earn('piloting'))
  assert.ok(p.earn('robotics', true))
  assert.equal(pips(p.record), '◆◇◇')
  const writes = s.writes
  let told = 0
  p.subscribe(() => { told++ })
  t.now = 1000
  assert.equal(p.round(), ROUND_MS - 1000)
  assert.equal(pips(p.record), '◆◇◇', 'not yet')
  t.now = ROUND_MS - 1
  assert.equal(p.round(), 1)
  t.now = ROUND_MS
  assert.equal(p.round(), ROUND_MS, 'a new round began just now')
  assert.equal(pips(p.record), '◆◆◆ ↺')
  assert.equal(p.round(), ROUND_MS, 'and only one')
  assert.deepEqual([s.writes, told], [writes, 0], 'a new round is neither saved nor told')
  // The console's `progress` runs it too, so its pips agree with the HUD's after a quiet spell.
  assert.ok(p.earn('security'))
  assert.match(statusLines(p)[0], /actions ◆◆◇ ↺$/)
  t.now += ROUND_MS
  assert.match(statusLines(p)[0], /actions ◆◆◆ ↺$/)
  // Its summary of what earns says what the city really pays: the boarding and the drive, a request understood and a
  // word with someone near, the look, a purchase and a walk.
  const lines = statusLines(p)
  assert.ok(lines.some((l) => /^ {2}piloting .*boarding a parked car with the door key, and driving it(?: \(rests \d+ s\))?$/.test(l)), 'Piloting: the door key\'s boarding, and the drive')
  assert.ok(lines.some((l) => /^ {2}voice .*a spoken request understood, a word with someone near(?: \(rests \d+ s\))?$/.test(l)), 'voice: a spoken request understood, a conversation opened')
  assert.ok(lines.some((l) => /^ {2}commerce .*your look, what you buy, and the city walked(?: \(rests \d+ s\))?$/.test(l)), 'commerce: the look, a purchase, a walk')
  assert.ok(lines.every((l) => !/\blistening\b/.test(l)), 'opening the microphone earns nothing')
})

test('the recruiter: an arrival earns Swarm command from the reaction, an understood request Acoustics and voice; once each, nothing while resting, nothing once unsubscribed', () => {
  const { p, t } = keeper()
  const feed = new EventTarget()
  const told: number[] = []
  p.subscribe((c) => { if (c) told.push(c.skill) })
  const arrived = () => new CustomEvent('active', { detail: { agent: 7, skill: 'Rust', skills: ['Rust', 'Go'] } })
  const understood = () => new CustomEvent('understood', { detail: { transcript: 'recruit a rust developer', skill: 'Rust' } })
  const off = earnFromRecruiter(p, feed)
  feed.dispatchEvent(arrived())
  assert.deepEqual(told, [4])
  assert.equal(p.record[AT.actions], 3, 'the reaction spent, the three actions kept')
  feed.dispatchEvent(understood())
  assert.deepEqual(told, [4, 5])
  assert.equal(p.record[AT.actions], 2, 'an action spent')
  // Whatever else the recruiter says earns nothing.
  for (const type of ['heard', 'recruit', 'refused', 'released', 'rally', 'mic']) feed.dispatchEvent(new CustomEvent(type, { detail: {} }))
  assert.deepEqual(told, [4, 5])
  // A new round, but both skills rest: nothing earned, nothing spent.
  t.now += ROUND_MS
  feed.dispatchEvent(arrived())
  feed.dispatchEvent(understood())
  assert.deepEqual(told, [4, 5])
  assert.equal(p.record[AT.actions], 3 | 4)
  // Rested: once each again.
  t.now += SKILL_REST_MS
  feed.dispatchEvent(arrived())
  feed.dispatchEvent(understood())
  assert.deepEqual(told, [4, 5, 4, 5])
  off()
  t.now += SKILL_REST_MS
  feed.dispatchEvent(arrived())
  feed.dispatchEvent(understood())
  assert.deepEqual(told, [4, 5, 4, 5], 'unsubscribed')
})

/** A level-3 operator with 420 XP, 1,250 credits and two hero points. */
function standing(): { p: Progress; t: { now: number } } {
  const k = keeper()
  const r = k.p.record
  r[AT.level] = 3
  r[AT.xp] = 420
  r[AT.credits] = 1250
  r[AT.hero] = 2
  seal(r)
  return k
}

test('the HUD chip: the standing as finished strings and in full words; the same object while nothing changed; the pips refill on their own', () => {
  const { p, t } = standing()
  const h = hudProgress(p, null, 0)
  assert.equal(h.text, 'Level 3 · 420 of 1,000 XP · 1,250 credits · hero 2 · ◆◆◆ ↺')
  assert.equal(h.label, 'Level 3, 420 of 1,000 experience points, 1,250 credits, 2 hero points, 3 of 3 actions left this round, reaction ready')
  assert.equal(h.pips, '◆◆◆ ↺')
  // A phone's header has room for the level and the credits; the XP is its bar's share.
  assert.equal(h.brief, 'Level 3 · 1,250 credits')
  assert.equal(h.xp, 0.42)
  assert.deepEqual([h.cue, h.cueText, h.delta, h.cueAt, h.cueAge], [null, '', '', -1, Infinity])
  assert.ok(Object.isFrozen(h))
  assert.equal(hudProgress(p, null, 100), h, 'nothing new: the same object, no strings built')
  assert.ok(p.earn('computers'))
  assert.ok(p.earn('piloting', true))
  const spent = hudProgress(p, null, 200)
  assert.notEqual(spent, h)
  assert.match(spent.text, / · ◆◆◇$/)
  assert.match(spent.label, /, 2 of 3 actions left this round, reaction spent$/)
  t.now += ROUND_MS
  assert.match(hudProgress(p, null, 300).text, / · ◆◆◆ ↺$/, 'the round refilled without a check')
  // One of everything reads in the singular; the top level shows no XP to go.
  p.record[AT.credits] = 1
  p.record[AT.hero] = 1
  p.record[AT.level] = MAX_LEVEL
  seal(p.record)
  const top = hudProgress(p, null, 400)
  assert.equal(top.text, `Level ${MAX_LEVEL} · top level · 1 credit · hero 1 · ◆◆◆ ↺`)
  assert.equal(top.brief, `Level ${MAX_LEVEL} · 1 credit`)
  assert.equal(top.xp, 1, 'the top level\'s bar is full')
  assert.equal(top.label, `Level ${MAX_LEVEL}, the top level, 1 credit, 1 hero point, 3 of 3 actions left this round, reaction ready`)
})

test('the HUD chip: a fresh success and a fresh critical success say which and what they paid; a stale cue or a failure shows none', () => {
  const { p } = standing()
  const ok: ProgressCue = { degree: SUCCESS, skill: 1, xp: 40, credits: 150, hero: 0, bonus: 0, found: '', run: 0, extra: 0, at: 1000 }
  const s = hudProgress(p, ok, 1250)
  assert.deepEqual([s.cue, s.cueText, s.delta, s.cueAt, s.cueAge], ['success', 'Success in Piloting', '+40 XP, +150 credits', 1000, 250])
  assert.equal(s.text, 'Level 3 · 420 of 1,000 XP · 1,250 credits · hero 2 · ◆◆◆ ↺', 'the standing is unchanged by the cue')
  assert.match(s.label, /, reaction ready\. Success in Piloting: 40 experience points, 150 credits$/)
  const later = hudProgress(p, ok, 1300)
  assert.equal(later.cueAge, 300, 'the age moves on')
  assert.equal(later.delta, s.delta)
  assert.equal(hudProgress(p, ok, 1000 + HUD_CUE_MS - 1).cue, 'success')
  const stale = hudProgress(p, ok, 1000 + HUD_CUE_MS)
  assert.deepEqual([stale.cue, stale.cueText, stale.delta, stale.cueAt, stale.cueAge], [null, '', '', -1, Infinity], 'no longer fresh')
  assert.equal(stale.label, hudProgress(p, null, 0).label)
  const crit: ProgressCue = { degree: CRIT_SUCCESS, skill: 6, xp: 60, credits: 1500, hero: 1, bonus: 0, found: '', run: 0, extra: 0, at: 2000 }
  const c = hudProgress(p, crit, 2000)
  assert.deepEqual([c.cue, c.cueText, c.delta, c.cueAt, c.cueAge], ['critical', 'Critical success in Optics and cinema', '+60 XP, +1,500 credits, +1 hero point', 2000, 0])
  assert.match(c.label, /\. Critical success in Optics and cinema: 60 experience points, 1,500 credits, 1 hero point$/)
  assert.equal(hudProgress(p, { ...crit, degree: FAILURE }, 2000).cue, null, 'a failure is no cue')
  // The cue the host keeps comes straight from the check.
  const check = p.earn('optics')!
  const kept = cueOf(check, 5)
  assert.deepEqual(kept, { degree: check.degree, skill: 6, xp: check.xp, credits: check.credits, hero: check.hero, bonus: check.credits > 0 ? check.bonus : 0, found: '', run: 0, extra: 0, at: 5 })
  assert.ok(Object.isFrozen(kept))
  assert.equal(hudProgress(p, kept, 5).cue, check.degree === CRIT_SUCCESS ? 'critical' : check.degree === SUCCESS ? 'success' : null)
})

test('worthCue: a success or a critical success is cued, and a hero point\'s reroll only when it climbed to one', () => {
  const rec = newRecord(5)
  const seen = new Set<string>()
  // Every reroll the rules can make, of every degree but a critical success: cued exactly when it reached a success
  // above the first roll. A reroll that stayed a success pays nothing, so it is not cued again.
  for (let i = 0; i < 400; i++) {
    const first = attempt(rec, i % OPERATOR_SKILLS.length)
    assert.equal(worthCue(first), first.degree >= SUCCESS, 'a first roll: any success')
    if (first.degree === CRIT_SUCCESS) continue
    rec[AT.hero] = 1
    const second = reroll(rec, first)
    const climbed = second.degree >= SUCCESS && second.degree > first.degree
    assert.equal(worthCue(second), climbed, `${first.degree} then ${second.degree}`)
    seen.add(`${first.degree}>${second.degree}`)
  }
  assert.ok(seen.has('2>2'), 'a success that stayed one was tried')
  assert.ok([...seen].some((k) => k.endsWith('>2') && !k.startsWith('2')), 'and a miss that climbed to a success')
  assert.equal(worthCue(null), false)
})

/** The offline bridge with a progression and a few knobs that succeed. */
function bridge(p: Progress): TerminalBridge {
  return { ...offlineBridge(BRAND), rain: (a?: 'on' | 'off') => a ?? 'off', ghost: (a?: 'on' | 'off') => a ?? 'off', progress: progressBridge(p) }
}
const texts = (r: CommandResult) => r.lines.map((l) => l.text)

test('the console: a command that earns prints its check after its own lines; an error or a read earns nothing', () => {
  const { p } = keeper()
  const b = bridge(p)
  const r = run('rain on', b, [])
  assert.equal(texts(r)[0], 'rain on')
  assert.match(texts(r)[1], /^Optics and cinema: \d+ \+4 = \d+ vs DC 13, (critical failure|failure|success|critical success)/)
  assert.equal(p.last()?.skill, 6)
  const checks = p.record[AT.checks]
  assert.deepEqual(texts(run('rain', b, [])), ['rain off'], 'a status line earns nothing')
  assert.deepEqual(texts(run('rain on', b, [])), ['rain on'], 'optics rests')
  run('help', b, [])
  run('stats --once', b, [])
  assert.equal(p.record[AT.checks], checks)
  // An error earns nothing.
  const failing = { ...b, ghost: () => { throw new Error('no') } }
  assert.ok(run('ghost on', failing, []).lines.every((l) => l.kind === 'err'))
  assert.equal(p.record[AT.checks], checks)
  // Crimson Noir Script runs offline: computers.
  const noir = run('noir print(1 + 1);', b, [])
  assert.equal(texts(noir)[0], '2')
  assert.match(texts(noir)[1], /^Computers: /)
})

test('the console: a host without a progression is untouched by it, and `progress` says why', () => {
  const off = offlineBridge(BRAND)
  assert.deepEqual(texts(run('noir print(3);', off, [])), ['3'])
  assert.deepEqual(texts(run('progress', off, [])), ['progress: not available on this page'])
  assert.deepEqual(texts(run('progress', offlineBridge({ ...BRAND, track: 'tty' }), [])), ['progress: kept by the city: boot gui to see it'])
})

test('the console: `progress` and its forms', () => {
  const { p } = keeper()
  const b = bridge(p)
  const status = texts(run('progress', b, []))
  assert.match(status[0], /^level 1 · 0\/1000 XP · 150 credits · hero 1\/3 · resolve 6\/6 · actions ◆◆◆ ↺$/)
  assert.match(status[1], /STR \+1 {2}DEX \+1 {2}CON \+1 {2}INT \+1 {2}WIS \+1 {2}CHA \+1/)
  for (const name of OPERATOR_SKILLS) assert.ok(status.some((l) => l.trimStart().startsWith(name)), name)
  assert.ok(status.some((l) => /next check DC 13 \(easy\)/.test(l)))
  const table = texts(run('progress table', b, []))
  assert.equal(table.length, 1 + 20 + 11, 'the heading, the levels, and a line each for the check, the degrees, the breadth, the pace, the surprises, a rest, the jobs, the run, the marks, what credits are and where the record is kept')
  assert.match(table[1], /^\s+1\s+13\s+150\s+1,750$/)
  assert.match(table[20], /^\s+20\s+38\s+400,000\s+4,900,000$/)
  assert.deepEqual(texts(run('progress train computers', b, [])), ['progress: no skill increase to spend: one comes with every level from 2'])
  p.record[AT.increases] = 1
  seal(p.record)
  assert.deepEqual(texts(run('progress train computers', b, [])), ['Computers is expert now (+6)'])
  assert.deepEqual(texts(run('progress train flying', b, [])), ["progress: no skill 'flying': computers, piloting, robotics, security, swarm, voice, optics, commerce"])
  assert.deepEqual(texts(run('progress reroll', b, [])), ['progress: no check to reroll yet'])
  assert.match(texts(run('progress reset', b, []))[0], /progress reset --yes starts a new operator/)
  assert.equal(p.record[AT.ranks], 2, 'not reset without --yes')
  assert.match(texts(run('progress reset --yes', b, []))[0], /^a new operator: level 1, 150 credits/)
  assert.equal(p.record[AT.ranks], 1)
  for (const bad of ['progress table x', 'progress train', 'progress train a b', 'progress reroll x', 'progress reset now', 'progress fly']) {
    assert.ok(run(bad, b, []).lines.every((l) => l.kind === 'err'), bad)
  }
})

test('the text: pips, grouping, every check line, the table; no upstream names, scrubbed words or conditioning talk', () => {
  const { p } = keeper()
  assert.equal(pips(p.record), '◆◆◆ ↺')
  p.earn(0)
  assert.equal(pips(p.record), '◆◆◇ ↺')
  assert.equal(grouped(4_900_000), '4,900,000')
  assert.equal(grouped(150), '150')
  const lines = [...statusLines(p), ...tableLines(), ...checkLines(p.last()!, 1)]
  for (let s = 0; s < 8; s++) lines.push(...checkLines({ ...p.last()!, skill: s, guarded: true, overdrive: true, reroll: s % 2 === 0, levels: [{ level: 5, increase: true, boosts: ['INT +2'] }] }, 1))
  // The HUD's words, for every skill and both degrees: no slash either, since the HUD's text never uses one.
  const hud: string[] = []
  for (let s = 0; s < 8; s++) {
    for (const degree of [SUCCESS, CRIT_SUCCESS]) {
      const h = hudProgress(p, { degree, skill: s, xp: 40, credits: 1500, hero: degree === CRIT_SUCCESS ? 1 : 0, bonus: s % 3, found: s % 2 ? 'Burgundy scarf' : '', run: 0, extra: 0, at: 0 }, 0)
      hud.push(h.text, h.label, h.pips, h.cueText, h.delta, h.bonus, h.found)
    }
  }
  hud.push(...Object.values(hudProgress(p, null, 0)).filter((v): v is string => typeof v === 'string'))
  // The surprises: every line a check can add for one, and every toast.
  for (const c of surprising(p.last()!)) {
    lines.push(...checkLines(c, 1))
    const toast = surpriseToast(c)
    if (toast) hud.push(toast.title, toast.body)
  }
  // Prepared: the chip's words, a check's line and `progress`'s; and every sentence the home card's Rest tab can say.
  const { p: q, t } = standing()
  q.restAtHome(2)
  const prepared = hudProgress(q, null, 0)
  hud.push(prepared.text, prepared.label)
  t.now += SKILL_REST_MS
  const rest = [...checkLines(q.earn('optics')!, 1), ...statusLines(q).filter((l) => /prepared|rest/.test(l)), ...tableLines().filter((l) => /rest/.test(l)), ...restSentences()]
  const { p: z } = keeper()
  z.restAtHome(0)
  rest.push(...statusLines(z).filter((l) => /rest/.test(l)))
  assert.ok(rest.some((l) => /\+2 prepared = /.test(l)) && rest.some((l) => /^ {2}prepared: /.test(l)) && rest.some((l) => /^ {2}rested at home: /.test(l)) && rest.some((l) => /^ {2}rest at a home you own/.test(l)))
  assert.doesNotMatch(hud.join('\n'), /\//, 'no slash in the HUD')
  assert.doesNotMatch([...rest, prepared.text, prepared.label].join('\n'), /!/, 'nothing exclaimed')
  assert.doesNotMatch([...rest, prepared.text, prepared.label].join('\n'), /\b(hurry|expir\w*|lose|losing|lost|streak|daily|come back|countdown|last chance|don'?t miss|status effect)\b/i, 'no urgency, nothing to come back for')
  lines.push(...hud, ...rest)
  const text = lines.join('\n')
  assert.doesNotMatch(text, /matrix|pathfinder|pf2e|paizo|golarion|pavlov|dopamine|addict|condition|jackpot|loot|gacha|slot machine|drop token/i)
  for (const file of ['./progress.ts', '../02_Define_The_Rules/progression.ts', '../05_Observe_Environment/progressStore.ts']) {
    const src = readFileSync(new URL(file, import.meta.url), 'utf8')
    assert.doesNotMatch(src, /\b(matrix|pathfinder|pf2e|paizo|pavlov\w*|dopamine|addict\w*)\b/i, file)
  }
})

// ---------------------------------------------------------------------------------------------------
// Surprises: the bonus, the windfall and the find

const SCARF: FindLine = { space: 'look', index: 530, level: 2, worth: 240, name: 'Burgundy scarf', from: 'Verrin & Vale Tailors' }

/** `c` as a paying check with each surprise in turn: none, a bonus, the sure bonus, a windfall, a find, a purse, a windfall with a find. */
function surprising(c: Check): Check[] {
  const paid = { ...c, degree: SUCCESS, xp: 40, credits: 150, reroll: false, guarded: false, overdrive: false, levels: [] } satisfies Check
  return [
    { ...paid, bonus: BONUS.none, sure: false, found: null },
    { ...paid, credits: 300, bonus: BONUS.bonus, sure: false, found: null },
    { ...paid, credits: 300, bonus: BONUS.bonus, sure: true, found: null },
    { ...paid, credits: 750, bonus: BONUS.windfall, sure: false, found: null },
    { ...paid, bonus: BONUS.none, sure: false, found: { line: SCARF, credits: 0 } },
    { ...paid, bonus: BONUS.none, sure: false, found: { line: null, credits: 150 } },
    { ...paid, credits: 750, bonus: BONUS.windfall, sure: false, found: { line: SCARF, credits: 0 } },
  ]
}

test('a surprise at the console: the check\'s own line says the bonus and its odds, the sure bonus and why, the find and that it is owned', () => {
  const { p } = keeper()
  p.earn(0)
  const [plain, bonus, sure, windfall, find, purse, both] = surprising(p.last()!).map((c) => checkLines(c, 1))
  assert.equal(plain.length, 1, 'a plain check adds no line')
  assert.match(plain[0], / · \+40 XP, \+150 credits$/)
  assert.deepEqual(bonus.slice(1), ['  Bonus x2 on the payout (1 in 8 for a paying check)'])
  assert.match(bonus[0], / · \+40 XP, \+300 credits$/, 'the credits shown are what was paid; the XP is not multiplied')
  assert.deepEqual(sure.slice(1), [`  Bonus x2 on the payout: ${BONUS_SURE_AFTER} checks that paid at their first roll went without one, so this one was certain`])
  assert.deepEqual(windfall.slice(1), ['  Windfall x5 on the payout (1 in 64 for a paying check)'])
  assert.deepEqual(find.slice(1), ['  found: Burgundy scarf (Verrin & Vale Tailors, 240 credits there). It is yours, with nothing to pay (1 in 16 for a paying check)'])
  assert.deepEqual(purse.slice(1), ['  found: a purse of 150 credits (1 in 16 for a paying check)'])
  assert.equal(both.length, 3)
  assert.equal(foundWords({ line: SCARF, credits: 0 }), 'Burgundy scarf (Verrin & Vale Tailors, 240 credits there)')
  assert.equal(foundWords({ line: null, credits: 4200 }), 'a purse of 4,200 credits')
})

test('`progress` counts down to the sure bonus and counts the surprises so far; `progress table` prints every odd', () => {
  const { p } = keeper()
  const line = (): string => statusLines(p).find((l) => l.startsWith('  surprises: '))!
  assert.equal(line(), '  surprises: a bonus is certain within 12 checks that pay at their first roll · 0 bonuses and 0 finds so far')
  p.record[AT.dry] = 10
  p.record[AT.bonuses] = 1
  p.record[AT.finds] = 1
  seal(p.record)
  assert.equal(line(), '  surprises: a bonus is certain within 2 checks that pay at their first roll · 1 bonus and 1 find so far')
  p.record[AT.dry] = BONUS_SURE_AFTER
  p.record[AT.bonuses] = 14
  p.record[AT.finds] = 3
  seal(p.record)
  assert.equal(line(), '  surprises: a bonus is certain on the next check that pays at its first roll · 14 bonuses and 3 finds so far')
  const odds = tableLines().find((l) => l.startsWith('  surprises, '))!
  assert.equal(odds, '  surprises, on a check that pays at its first roll: Bonus x2 on the payout 1 in 8, Windfall x5 1 in 64, and a bonus for certain after 11 such checks without one' +
    ' (credits only: the XP is never multiplied); a find 1 in 16: a line the shops sell, up to 2 levels above yours, becomes yours with nothing to pay (never a deed), or a purse of one payout when none is left;' +
    ' a reroll keeps its first roll\'s bonus, draws nothing new and leaves the count alone')
})

test('a surprise on the HUD: the chip names the bonus and its multiple, the phone\'s line gets the multiple, a screen reader the whole of it; a find is named', () => {
  const { p } = standing()
  const [plain, bonus, , windfall, find, purse, both] = surprising(attempt(newRecord(3), 1)).map((c) => cueOf(c, 100))
  assert.deepEqual([plain.bonus, plain.found], [0, ''])
  assert.deepEqual([bonus.bonus, windfall.bonus, find.found, purse.found, both.bonus, both.found], [1, 2, 'Burgundy scarf', 'a purse of 150 credits', 2, 'Burgundy scarf'])
  const b = hudProgress(p, bonus, 100)
  assert.deepEqual([b.cueText, b.delta, b.bonus, b.found], ['Success in Piloting · Bonus ×2', '+40 XP, +300 credits', '×2', ''])
  assert.match(b.label, /\. Success in Piloting, bonus, 2 times the payout: 40 experience points, 300 credits$/)
  const w = hudProgress(p, both, 100)
  assert.deepEqual([w.cueText, w.delta, w.bonus, w.found], ['Success in Piloting · Windfall ×5', '+40 XP, +750 credits', '×5', 'Burgundy scarf'])
  assert.match(w.label, /\. Success in Piloting, windfall, 5 times the payout: 40 experience points, 750 credits\. Found: Burgundy scarf$/)
  const f = hudProgress(p, find, 100)
  assert.deepEqual([f.cueText, f.bonus, f.found], ['Success in Piloting', '', 'Burgundy scarf'])
  const none = hudProgress(p, plain, 100)
  assert.deepEqual([none.bonus, none.found], ['', ''])
  assert.notEqual(hudProgress(p, bonus, 100), hudProgress(p, { ...bonus, bonus: 2 }, 100), 'a different surprise is a different chip')
  const stale = hudProgress(p, both, 100 + HUD_CUE_MS)
  assert.deepEqual([stale.bonus, stale.found], ['', ''], 'gone with the cue')
  // A bonus on a check that paid no credits (a hero point's reroll that added only XP) is not shown as one.
  assert.equal(cueOf({ ...surprising(attempt(newRecord(3), 1))[1], credits: 0 }, 0).bonus, 0)
})

test('the toast: a find and a windfall each make one, saying what, from whom and that nothing was paid; a bonus and a plain check make none', () => {
  const [plain, bonus, sure, windfall, find, purse, both] = surprising(attempt(newRecord(3), 1)).map(surpriseToast)
  assert.equal(plain, null)
  assert.equal(bonus, null, 'one paying check in eight has a bonus: the chip says it')
  assert.equal(sure, null)
  assert.deepEqual(windfall, { title: 'Windfall ×5', body: 'Windfall ×5: this check paid 750 credits, five times its payout.' })
  assert.deepEqual(find, { title: 'Found: Burgundy scarf', body: 'Verrin & Vale Tailors asks 240 credits for it. It is yours, with nothing to pay.' })
  assert.deepEqual(purse, { title: 'Found: a purse of 150 credits', body: 'Nothing was left to find at your level, so the find is credits.' })
  assert.deepEqual(both, { title: 'Found: Burgundy scarf', body: 'Verrin & Vale Tailors asks 240 credits for it. It is yours, with nothing to pay. Windfall ×5: this check paid 750 credits.' })
})

test('the keeper hands its lines to every check: a find is owned, saved and told in the same change; a keeper with no lines finds purses', () => {
  const lines: readonly FindLine[] = [SCARF]
  let seed = 0
  while (attempt(newRecord(seed), 0, lines).found === null) seed++
  const store = memory()
  const p = createProgress({ store, seed: () => seed, now: () => 0, finds: lines })
  const told: (Check | null)[] = []
  p.subscribe((c) => told.push(c))
  const c = p.earn('computers')!
  assert.equal(c.found!.line, SCARF)
  assert.ok(p.owns('look', 530))
  assert.equal(p.canBuy('look', 530, 2, 240), PURCHASE.owned)
  assert.deepEqual(told, [c], 'one change, with the check')
  const again = createProgress({ store, now: () => 0, finds: lines })
  assert.ok(again.owns('look', 530), 'the find was saved with the check')
  assert.equal(again.record[AT.finds], 1)
  const bare = createProgress({ store: null, seed: () => seed, now: () => 0 })
  const purse = bare.earn('computers')!
  assert.deepEqual(purse.found, { line: null, credits: TASK_PAYOUT[1] })
  assert.equal(bare.record[AT.credits], STARTING_CREDITS + purse.credits + TASK_PAYOUT[1])
})

// ---------------------------------------------------------------------------------------------------
// A rest at home

/** Every sentence the home card's Rest tab and its reason line can say, from each home and each state. */
function restSentences(): string[] {
  const out: string[] = []
  for (const hero of [1, 2, 3]) {
    for (const level of [1, 3, 6, 10, 14, 17, 20]) {
      for (const kinds of [0, 1, 2, 4, 9]) {
        const { p } = keeper()
        p.record[AT.hero] = hero
        seal(p.record)
        out.push(...restOffer(p, level, kinds).lines, restTake(p, level, kinds))
        // Running now: what each home says, and refuses with or takes in place of it.
        for (const [l2, k2] of [[1, 0], [3, 1], [10, 4], [20, 9]] as const) out.push(...restOffer(p, l2, k2).lines)
        out.push(restTake(p, 20, 9), ...restOffer(p, 20, 9).lines)
      }
    }
  }
  return [...new Set(out)]
}

test('a rest at home through the keeper: saved and told once, the round clock started again with the full round, refused while one lasts unless a home gives more; reset ends it', () => {
  const s = memory()
  const { p, t } = keeper(s)
  assert.ok(p.earn('computers'))
  assert.ok(p.earn('piloting', true))
  t.now = 2500
  assert.equal(p.round(), ROUND_MS - 2500)
  const told: (number | null)[] = []
  p.subscribe((c) => told.push(c ? c.skill : null))
  const writes = s.writes
  const hero = p.record[AT.hero]
  assert.equal(p.restAtHome(1), 1, 'one hero point')
  assert.deepEqual(told, [null], 'told once, with no check (so no cue)')
  assert.equal(s.writes, writes + 1, 'saved once')
  const saved = JSON.parse(s.map.get(PROGRESS_KEY)!) as { words: number[] }
  assert.equal(saved.words[40], 121)
  assert.equal(p.record[AT.hero], hero + 1)
  assert.equal(pips(p.record), '◆◆◆ ↺', 'the full round')
  assert.equal(p.round(), ROUND_MS, 'the round clock started again')
  // While it lasts: an equal or lower rest is refused, neither saved nor told.
  assert.throws(() => p.restAtHome(1), /a rest at home lasts 30 more checks, unless a home adds more/)
  assert.throws(() => p.restAtHome(0), /lasts 30 more checks/)
  assert.deepEqual([told.length, s.writes], [1, writes + 1])
  // A home that gives more takes its place.
  assert.equal(p.restAtHome(2), 1)
  assert.equal(p.record[AT.prepared], 122)
  assert.deepEqual(told, [null, null])
  // A new operator has no rest.
  p.reset()
  assert.equal(p.record[AT.prepared], 0)
  assert.equal(p.restAtHome(0), 1)
})

test('while prepared every check says so, progress says how much and for how many checks, the table states the rule, and the chip shows prepared +N until the last of the 30 checks', () => {
  const { p, t } = standing()
  const before = hudProgress(p, null, 0)
  assert.doesNotMatch(before.text + before.label, /prepared/)
  assert.equal(p.restAtHome(2), 1)
  const chip = hudProgress(p, null, 0)
  assert.notEqual(chip, before, 'rebuilt when the rest starts')
  assert.equal(chip.text, 'Level 3 · 420 of 1,000 XP · 1,250 credits · hero 3 · ◆◆◆ ↺ · prepared +2')
  assert.equal(chip.brief, 'Level 3 · 1,250 credits · prepared +2')
  assert.equal(chip.label, 'Level 3, 420 of 1,000 experience points, 1,250 credits, 3 hero points, 3 of 3 actions left this round, reaction ready, prepared: 2 added to every check')
  assert.equal(hudProgress(p, null, 50), chip, 'the same object while nothing changed')
  assert.ok(statusLines(p).includes('  prepared: +2 to every check for 30 more checks (a rest at home)'))
  for (let i = 0; i < REST_CHECKS; i++) {
    t.now += SKILL_REST_MS
    const c = p.earn(i % OPERATOR_SKILLS.length)
    assert.ok(c, `check ${i + 1}`)
    assert.equal(c.item, 2)
    assert.equal(c.total, c.natural + c.modifier)
    const mod = c.modifier - 2
    assert.ok(checkLines(c, p.record[AT.hero])[0].includes(` ${mod < 0 ? mod : `+${mod}`} +2 prepared = ${c.total} vs DC `), checkLines(c)[0])
    const left = REST_CHECKS - 1 - i
    if (left > 0) {
      assert.match(hudProgress(p, null, t.now).text, / · prepared \+2$/)
      assert.ok(statusLines(p).includes(`  prepared: +2 to every check for ${left} more check${left === 1 ? '' : 's'} (a rest at home)`), `${left} left`)
    }
    if (left === 1) {
      assert.equal(restOffer(p, 3, 1).lines[0], 'You are prepared: +2 to every check for 1 more check. Rest again after it, or in a home that adds more.')
      assert.equal(restOffer(p, 3, 1).why, 'a rest at home lasts 1 more check, unless a home adds more')
    }
  }
  const last = hudProgress(p, null, t.now)
  assert.doesNotMatch(last.text + last.label, /prepared/, 'the word drops off the chip, nothing announced')
  assert.ok(!statusLines(p).some((l) => /prepared|rested at home/.test(l)))
  t.now += SKILL_REST_MS
  const after = p.earn('optics')!
  assert.equal(after.item, 0)
  assert.doesNotMatch(checkLines(after)[0], /prepared/)
  // The table states the rule.
  assert.ok(tableLines().includes("  rest at a home you own (its card's Rest tab): a hero point, a new round, and on the next 30 checks the lower of the home's bonus (+1 from a level 3 deed, +2 from 9, +3 from 17) and its comfort's (+1 from 1 kind of furniture standing there, +2 from 3, +3 from 5)"))
  // A +0 rest says so in `progress`, and nothing on the chip.
  const { p: z } = keeper()
  const plain = hudProgress(z, null, 0)
  assert.equal(z.restAtHome(0), 1)
  assert.ok(statusLines(z).includes('  rested at home: another rest after 30 more checks, or in a home that adds to checks'))
  const zchip = hudProgress(z, null, 0)
  assert.notEqual(zchip, plain)
  assert.doesNotMatch(zchip.text + zchip.label, /prepared/)
})

test('a rest at home survives a reload: the word is saved, a new session leaves it, the next check still carries it', () => {
  const s = memory()
  const t = { now: 0 }
  const a = createProgress({ store: s, seed: () => 5, now: () => t.now })
  a.restAtHome(1)
  t.now += SKILL_REST_MS
  assert.equal(a.earn('optics')!.item, 1)
  assert.equal(a.record[AT.prepared], (29 << 2) | 1)
  const b = createProgress({ store: s, now: () => 0 })
  assert.equal(b.setAside(), null)
  assert.equal(b.record[AT.prepared], (29 << 2) | 1, 'a new session leaves it')
  assert.throws(() => b.restAtHome(1), /lasts 29 more checks/, 'and the gate holds')
  assert.match(statusLines(b).join('\n'), /prepared: \+1 to every check for 29 more checks/)
  const c = b.earn('optics')!
  assert.equal(c.item, 1)
  assert.equal(b.record[AT.prepared], (28 << 2) | 1)
  assert.match(hudProgress(b, null, 0).text, / · prepared \+1$/)
})

test('restOffer and restTake: the words for each home and each state, from the numbers alone', () => {
  const COMFORT = 'Furniture adds +1 from 1 kind, +2 from 3 and +3 from 5'
  const fresh = (hero = 1) => {
    const { p } = keeper()
    p.record[AT.hero] = hero
    seal(p.record)
    return p
  }
  // The Micro-Loft (a level 1 deed): a hero point and a round, no bonus, and no comfort line.
  const p = fresh()
  for (const kinds of [0, 1, 4, 9]) {
    assert.deepEqual(restOffer(p, 1, kinds), { bonus: 0, why: null, lines: ['Rest here: a hero point and a new round. A home adds to checks from a level 3 deed.'] })
  }
  assert.deepEqual(restOffer(p, 3, 1).lines, ['Rest here: a hero point, a new round, and +1 to every check for the next 30 checks.', `Comfort: 1 kind of furniture stands here. ${COMFORT}; this home allows up to +1.`])
  assert.deepEqual(restOffer(p, 3, 0).lines, ['Rest here: a hero point and a new round. No bonus on checks yet: furniture standing here adds one.', `Comfort: no furniture stands here yet. ${COMFORT}; this home allows up to +1.`])
  assert.deepEqual(restOffer(p, 10, 4).lines, ['Rest here: a hero point, a new round, and +2 to every check for the next 30 checks.', `Comfort: 4 kinds of furniture stand here. ${COMFORT}; this home allows up to +2.`])
  assert.deepEqual(restOffer(p, 10, 1).lines[0], 'Rest here: a hero point, a new round, and +1 to every check for the next 30 checks.')
  assert.deepEqual(restOffer(p, 20, 9).lines, ['Rest here: a hero point, a new round, and +3 to every check for the next 30 checks.', `Comfort: 9 kinds of furniture stand here. ${COMFORT}; this home allows up to +3.`])
  assert.deepEqual([restOffer(p, 20, 4).bonus, restOffer(p, 20, 9).bonus, restOffer(p, 10, 9).bonus], [2, 3, 2])
  // Hero points full: no hero point offered, and the card says why.
  const full = fresh(HERO_MAX)
  assert.equal(restOffer(full, 10, 4).lines[0], 'Rest here: a new round, and +2 to every check for the next 30 checks. Your hero points are full (3 of 3).')
  assert.equal(restOffer(full, 1, 0).lines[0], 'Rest here: a new round. A home adds to checks from a level 3 deed. Your hero points are full (3 of 3).')
  assert.equal(restOffer(full, 10, 0).lines[0], 'Rest here: a new round. No bonus on checks yet: furniture standing here adds one. Your hero points are full (3 of 3).')
  assert.equal(restTake(full, 10, 4), 'Rested: a new round, and +2 to every check for the next 30 checks (hero points already 3 of 3).')
  assert.equal(restTake(fresh(HERO_MAX), 1, 0), 'Rested: a new round (hero points already 3 of 3).')
  // Rest, then the running states: refused where a home gives no more (nothing changes), taken in place where it gives more.
  assert.equal(restTake(p, 10, 4), 'Rested: hero 2 of 3, a new round, and +2 to every check for the next 30 checks.')
  const running = 'You are prepared: +2 to every check for 30 more checks. Rest again after them, or in a home that adds more.'
  for (const [level, kinds] of [[1, 0], [3, 1], [10, 4], [20, 4]] as const) {
    const o = restOffer(p, level, kinds)
    assert.equal(o.lines[0], running, `level ${level}, ${kinds} kinds`)
    assert.equal(o.why, 'a rest at home lasts 30 more checks, unless a home adds more')
    assert.equal(restTake(p, level, kinds), running)
  }
  assert.deepEqual([p.record[AT.hero], p.record[AT.prepared]], [2, 122], 'a refused rest changes nothing')
  assert.equal(restOffer(p, 20, 9).lines[0], 'Rest here: a hero point, a new round, and +3 to every check for the next 30 checks, in place of your +2.')
  assert.equal(restTake(p, 20, 9), 'Rested: hero 3 of 3, a new round, and +3 to every check for the next 30 checks.')
  assert.equal(restOffer(p, 20, 9).lines[0], 'You are prepared: +3 to every check for 30 more checks. Rest again after them, or in a home that adds more.')
  // A +0 rest: then a second waits, but a home that adds to checks may.
  const z = fresh()
  assert.equal(restTake(z, 1, 4), 'Rested: hero 2 of 3 and a new round.')
  assert.equal(restOffer(z, 1, 4).lines[0], 'You have rested: rest again after 30 more checks, or in a home that adds to checks.')
  assert.equal(restOffer(z, 10, 0).lines[0], 'You have rested: rest again after 30 more checks, or in a home that adds to checks.')
  assert.equal(restTake(z, 1, 4), 'You have rested: rest again after 30 more checks, or in a home that adds to checks.')
  assert.equal(z.record[AT.hero], 2, 'no hero point on demand')
  assert.equal(restOffer(z, 3, 1).lines[0], 'Rest here: a hero point, a new round, and +1 to every check for the next 30 checks.')
  assert.equal(restTake(z, 3, 1), 'Rested: hero 3 of 3, a new round, and +1 to every check for the next 30 checks.')
  // Every offer is frozen, and not computed in the card (the card shows these lines as they come).
  assert.ok(Object.isFrozen(restOffer(z, 3, 1)) && Object.isFrozen(restOffer(z, 3, 1).lines))
})

test('MANUAL says what the Rest tab shows and what a rest gives, the Micro-Loft and a home with no furniture included', () => {
  const { p } = keeper()
  // The comfort line comes only in a home whose deed can add to checks: the Micro-Loft's tab has the one line.
  assert.deepEqual([restOffer(p, 1, 4).lines.length, restOffer(p, 3, 0).lines.length], [1, 2])
  // A rest in the Micro-Loft, or in a home with no furniture standing, gives no bonus; none gives more than +3.
  assert.deepEqual([restOffer(p, 1, 9).bonus, restOffer(p, 3, 0).bonus, restOffer(p, 20, 0).bonus, restOffer(p, 20, 9).bonus], [0, 0, 0, 3])
  const manual = readFileSync(new URL('../../MANUAL.md', import.meta.url), 'utf8').replace(/\s+/g, ' ')
  assert.match(manual, /or why not now, and, in a home whose deed can add to checks, how many kinds of furniture stand there\./)
  assert.match(manual, /an item bonus of up to \+3 on every check \(none from the Micro-Loft or a home with no furniture standing\)/)
})

// ---------------------------------------------------------------------------------------------------
// The progress card's words (cardOf): ProgressCard.tsx is a view of these

test('the card for a new operator: the standing, eight skills ready, no check yet, every odd, and what pays', () => {
  const { p } = standing()
  const v = cardOf(p)
  assert.deepEqual([v.level, v.toNext, v.xp, v.credits], ['Level 3', '420 of 1,000 XP to level 4', 0.42, '1,250 credits'])
  assert.equal(v.round, `Hero points 2 of ${HERO_MAX} · resolve ${p.record[AT.resolve]} of ${p.record[AT.resolve]} · actions ◆◆◆ ↺`)
  assert.equal(v.roundSaid, `Hero points 2 of ${HERO_MAX}, resolve ${p.record[AT.resolve]} of ${p.record[AT.resolve]}, 3 of 3 actions left this round, reaction ready`)
  assert.deepEqual([v.prepared, v.increases], ['', ''])
  assert.deepEqual(v.skills.map((k) => k.name), [...OPERATOR_SKILLS])
  assert.deepEqual(v.skills.map((k) => k.title), ['Computers', 'Piloting', 'Robotics', 'Cyber security', 'Swarm command', 'Acoustics and voice', 'Optics and cinema', 'Architecture and commerce'])
  for (const k of v.skills) {
    assert.match(k.rank, /^trained · \+\d+ · (INT|DEX|STR|WIS|CHA)$/, k.name)
    assert.ok(k.does.length > 10, k.name)
    assert.equal(k.state, 'Ready', k.name)
    assert.equal(k.train, null, `${k.name}: no increase to spend, so no button`)
  }
  assert.deepEqual(v.last, ['No check yet this visit. Do something in the city and it shows here.'])
  assert.deepEqual([v.reroll, v.rerollWhy], [null, ''], 'nothing to reroll, and no reason given for a check that is not there')
  assert.deepEqual(v.surprises, [
    'On a check that pays at its first roll: a bonus (×2 credits) 1 in 8, a windfall (×5) 1 in 64, a find from the shops 1 in 16 (a purse of one payout when nothing is left to find).',
    `A bonus is certain within ${BONUS_SURE_AFTER + 1} checks that pay at their first roll. A hero point's reroll keeps its first roll's bonus, draws nothing new and leaves that count alone.`,
    '0 bonuses and 0 finds so far.',
  ])
  assert.equal(v.ways.length, 7)
  assert.equal(v.ways[6], 'On top of all of these: a job done, the run, and a skill\'s marks')
  // The card closes on what credits are and where the record is kept, word for word.
  assert.deepEqual(v.terms, [
    'Credits are points in this simulation. They have no cash value and cannot be bought, sold, traded, sent to anyone or exchanged for anything outside it.',
    'Your record is kept on this device and is sent nowhere. A reset at the console erases it for good.',
  ])
  assert.deepEqual(v.terms, [CREDITS_TERMS, RECORD_TERMS])
  assert.ok(Object.isFrozen(v.terms))
  assert.match(v.ways[0], /^Every 250 m you drive, and boarding a parked car \(Piloting\)$/)
  assert.match(v.ways[1], /^Every 120 m you walk or run, /)
  // Each skill the city pays in without the console is named among the ways, and the console's three in its line.
  for (const title of ['Piloting', 'Architecture and commerce', 'Acoustics and voice', 'Optics and cinema', 'Swarm command', 'Computers', 'Robotics', 'Cyber security']) assert.ok(v.ways.some((w) => w.includes(title)), title)
  assert.ok(Object.isFrozen(v) && Object.isFrozen(v.skills) && Object.isFrozen(v.skills[0]) && Object.isFrozen(v.last) && Object.isFrozen(v.surprises) && Object.isFrozen(v.ways))
  // The top level has no XP to go, and its bar is full; one of each reads in the singular.
  p.record[AT.level] = MAX_LEVEL
  p.record[AT.credits] = 1
  p.record[AT.bonuses] = 1
  p.record[AT.finds] = 1
  p.record[AT.dry] = BONUS_SURE_AFTER
  seal(p.record)
  const top = cardOf(p)
  assert.deepEqual([top.level, top.toNext, top.xp, top.credits], [`Level ${MAX_LEVEL}`, 'The top level', 1, '1 credit'])
  assert.equal(top.surprises[1], 'A bonus is certain on the next check that pays at its first roll. A hero point\'s reroll keeps its first roll\'s bonus, draws nothing new and leaves that count alone.')
  assert.equal(top.surprises[2], '1 bonus and 1 find so far.')
})

test('the card after a check: the check as the console printed it without the console\'s hints, the skill\'s rest counting down, the round\'s pips, and the reroll\'s words or why not', () => {
  const { p, t } = keeper()
  const c = p.earn('optics')!
  const v = cardOf(p)
  assert.deepEqual(v.last, checkLines(c, 0).map((l) => l.trim().replace(/\bx(?=\d)/g, '×')))
  assert.doesNotMatch(v.last.join('\n'), /progress (reroll|train)/, 'the card has buttons for those: no console word on it')
  assert.equal(v.skills[6].state, `Rests ${SKILL_REST_MS / 1000} s`)
  assert.ok(v.skills.every((k, s) => s === 6 || k.state === 'Ready'))
  assert.match(v.round, / · actions ◆◆◇ ↺$/)
  t.now += SKILL_REST_MS - 17_500
  assert.equal(cardOf(p).skills[6].state, 'Rests 18 s', 'a part of a second reads as the whole one still to wait')
  t.now += 17_500
  assert.equal(cardOf(p).skills[6].state, 'Ready')
  assert.match(cardOf(p).round, / · actions ◆◆◆ ↺$/, 'the round refilled by the clock alone, as on the chip')
  // The reroll: offered for a check below a critical success while a hero point is left, in the button's own words.
  if (c.degree < CRIT_SUCCESS) {
    assert.deepEqual([v.reroll, v.rerollWhy], ['Reroll it · 1 hero point', ''])
    const lines = progressBridge(p).reroll()
    const after = cardOf(p)
    assert.equal(after.last[0], lines[0].trim().replace(/\bx(?=\d)/g, '×'), 'the reroll is the last check now')
    assert.match(after.last[0], /\(hero point reroll\)/)
    assert.deepEqual([after.reroll, after.rerollWhy], [null, 'No reroll: that check was already rerolled'])
  } else assert.deepEqual([v.reroll, v.rerollWhy], [null, 'No reroll: that check was a critical success already'])
  // With no hero point the button is gone and the card says why.
  const q = keeper().p
  q.record[AT.hero] = 0
  seal(q.record)
  const d = q.earn('piloting')!
  if (d.degree < CRIT_SUCCESS && d.hero === 0) assert.deepEqual([cardOf(q).reroll, cardOf(q).rerollWhy], [null, 'No reroll: no hero point left'])
})

test('the card with a skill increase: it says how many, each skill that can rise has its Train button, and training through the bridge takes them away', () => {
  const { p } = keeper()
  p.record[AT.level] = 2
  p.record[AT.increases] = 2
  seal(p.record)
  let v = cardOf(p)
  assert.equal(v.increases, '2 skill increases to spend')
  assert.deepEqual(v.skills.map((k) => k.train), OPERATOR_SKILLS.map(() => 'Train to expert'))
  assert.equal(progressBridge(p).train(v.skills[1].name), 'Piloting is expert now (+7)', 'the button\'s press: the console\'s own word, said on the card')
  v = cardOf(p)
  assert.equal(v.increases, '1 skill increase to spend')
  assert.equal(v.skills[1].rank, 'expert · +7 · DEX')
  assert.equal(v.skills[1].train, null, 'master needs a higher level: no button on a skill that cannot rise')
  assert.equal(v.skills[0].train, 'Train to expert')
  for (const k of v.skills) {
    if (!k.train) continue
    progressBridge(p).train(k.name)
    p.record[AT.increases] = 1
    seal(p.record)
  }
  v = cardOf(p)
  assert.ok(v.skills.every((k) => k.train === null))
  assert.equal(v.increases, '1 skill increase to spend: none can rise until a higher level', 'an increase held with nowhere to spend it says so')
  p.record[AT.increases] = 0
  seal(p.record)
  assert.equal(cardOf(p).increases, '')
})

test('the card while prepared, with a surprise on the last check, and its text\'s rules', () => {
  const { p } = keeper()
  assert.equal(cardOf(p).prepared, '')
  p.restAtHome(2)
  assert.equal(cardOf(p).prepared, `+2 to every check for ${REST_CHECKS} more checks (a rest at home)`)
  p.earn('computers')
  assert.equal(cardOf(p).prepared, `+2 to every check for ${REST_CHECKS - 1} more checks (a rest at home)`)
  assert.match(cardOf(p).last[0], / \+2 prepared = /, 'and the last check shows it was added')
  // Every line the card can show, a surprise's among them, by the product's own rules for this text.
  const lines: string[] = []
  const take = (v: ReturnType<typeof cardOf>) => lines.push(v.level, v.toNext, v.credits, v.round, v.roundSaid, v.prepared, v.increases, ...v.last, v.reroll ?? '', v.rerollWhy, ...v.surprises, ...v.ways, ...v.terms, v.run, v.jobsNote, ...v.skills.flatMap((k) => [k.title, k.rank, k.does, k.state, k.train ?? '']))
  take(cardOf(p))
  const k = createProgress({ store: null, seed: () => 6448, now: () => 0, finds: [SCARF] })
  for (const skill of ['optics', 'piloting', 'swarm'] as const) { k.earn(skill); take(cardOf(k)) }
  k.record[AT.increases] = 1
  seal(k.record)
  take(cardOf(k))
  const text = lines.join('\n')
  assert.match(text, /Bonus ×2 on the payout \(1 in 8 for a paying check\)/, 'a bonus on the last check is on the card, with its odds')
  assert.match(text, /found: Burgundy scarf \(Verrin & Vale Tailors, 240 credits there\)\. It is yours, with nothing to pay \(1 in 16 for a paying check\)/, 'and a find')
  assert.match(text, /\(3 skills this cycle, ×1\.5\)/, 'a multiple is written as the HUD writes it')
  assert.doesNotMatch(text, /\bx\d/, 'never the console\'s x')
  assert.doesNotMatch(text, /matrix|pathfinder|pf2e|paizo|golarion|pavlov|dopamine|addict|condition|jackpot|loot|gacha|slot machine|drop token/i)
  assert.doesNotMatch(text, /!/, 'nothing exclaimed')
  assert.doesNotMatch(text, /\b(hurry|expir\w*|lose|losing|lost|streak|daily|come back|countdown|last chance|don'?t miss)\b/i, 'no urgency, nothing to come back for')
  assert.doesNotMatch(text, /\bprogress (train|reroll|table|reset)\b|<skill>/, 'no console word: the card needs no console')
  assert.doesNotMatch(text, /undefined|NaN|\[object/)
})

// ---------------------------------------------------------------------------------------------------
// The work that repeats, through the keeper: the jobs, the run and the marks

/** Puts a job into `slot` of the keeper's record, at `at`. */
function setJob(p: Progress, slot: number, kind: number, size: number, skill = 0, at = 0, mask = 0): void {
  p.record[AT.jobs + slot] = (kind + 1) | (size << 4) | (skill << 6) | (mask << 9)
  p.record[AT.jobAt + slot] = at
  seal(p.record)
}
const jobs = (p: Progress): Job[] => boardOf(p.record).filter((j): j is Job => j !== null)
const PILOTING = OPERATOR_SKILLS.indexOf('piloting'), OPTICS = OPERATOR_SKILLS.indexOf('optics')

test('a new keeper has its first board, and a stored record from before there were jobs gets one and keeps the rest', () => {
  const { p } = keeper()
  assert.deepEqual(jobs(p).map(jobTitle), ['Walk 300 m', 'Drive 1,000 m', 'Make 3 checks that pay'])
  assert.equal(p.news(), null)
  // A record as the earlier build saved it: no job words at all.
  const store = memory()
  const old = newRecord(5)
  for (let i = 0; i < 4; i++) attempt(old, i)
  const credits = old[AT.credits], xp = old[AT.xp]
  assert.deepEqual([old[AT.jobs], old[AT.jobsDrawn]], [0, 0])
  saveProgress(old, store)
  const back = createProgress({ store, seed: () => 1, now: () => 0 })
  assert.equal(back.setAside(), null, 'it is read, not set aside')
  assert.deepEqual([back.record[AT.credits], back.record[AT.xp], back.record[AT.checks]], [credits, xp, 4])
  assert.equal(jobs(back).length, JOB_SLOTS)
})

test('every check goes on to the work: the listeners get the check and what the work came to, and the news is kept for the lines', () => {
  const { p, t } = keeper()
  const heard: [Check | null, GrindNews | null][] = []
  p.subscribe((c, n) => heard.push([c, n]))
  setJob(p, 0, JOB.drive, 2)
  setJob(p, 1, JOB.walk, 2)
  setJob(p, 2, JOB.pay, 2)
  let paid = 0
  for (let i = 0; i < 6; i++) {
    const before = p.record[AT.run]
    const c = p.earn(i)
    t.now += ROUND_MS
    assert.ok(c)
    const [heardCheck, n] = heard[heard.length - 1]
    assert.equal(heardCheck, c)
    assert.ok(n)
    assert.equal(p.news(), n)
    assert.equal(n.runBefore, before)
    if (c.degree >= SUCCESS) {
      paid++
      assert.equal(n.run, Math.min(RUN_MAX, before + 1))
      assert.equal(n.runCredits, Math.floor((c.credits * before * 5) / 100))
    } else {
      assert.equal(n.run, before >> 1)
    }
  }
  assert.equal(jobs(p)[2].at, paid, 'the job that counts paying checks moved once for each')
  assert.equal(heard.length, 6)
  // A change that is no check and moves no job tells the listeners with no news.
  p.record[AT.increases] = 1
  seal(p.record)
  p.train('computers')
  assert.deepEqual(heard[heard.length - 1], [null, null])
})

test('travel: the operator\'s own metres reach the record in whole stretches, a job done tells the listeners, and a stretch no job counts is not kept', () => {
  const store = memory()
  const { p } = keeper(store)
  const heard: (GrindNews | null)[] = []
  p.subscribe((_c, n) => heard.push(n))
  assert.equal(TRAVEL_STEP_M, 25)
  const writes = store.writes
  for (let i = 0; i < 4; i++) p.travel(DEED.walk, 6)
  assert.equal(jobs(p)[0].at, 0, 'under a stretch: nothing in the record yet')
  assert.equal(store.writes, writes, 'and nothing saved')
  p.travel(DEED.walk, 1.5)
  assert.equal(jobs(p)[0].at, 25, 'whole metres; the half is kept for the next stretch')
  assert.equal(store.writes, writes + 1)
  assert.equal(heard.length, 1)
  assert.deepEqual([heard[0]?.done.length, heard[0]?.runCredits], [0, 0])
  for (let i = 0; i < 5; i++) p.travel(DEED.walk, 4.9)
  assert.equal(jobs(p)[0].at, 50, 'the half metre kept made this stretch whole')
  // What is not the operator's own step adds nothing: a jump, a negative, not a number, another deed.
  for (const bad of [8.01, 500, -3, 0, Number.NaN, Infinity]) p.travel(DEED.walk, bad)
  p.travel(2, 5)
  p.travel(-1, 5)
  assert.equal(jobs(p)[0].at, 50)
  // The walk to its goal: paid at once, told once, saved, and another job in its place.
  const credits = p.record[AT.credits]
  for (let m = 50; m < 300; m += 5) p.travel(DEED.walk, 5)
  const done = heard.filter((n) => n && n.done.length > 0)
  assert.equal(done.length, 1)
  assert.deepEqual(done[0]?.done.map((d) => [jobTitle(d), d.credits, d.xp]), [['Walk 300 m', 150, 40]])
  assert.equal(p.record[AT.credits], credits + 150)
  assert.equal(p.record[AT.jobsDone], 1)
  assert.notEqual(jobs(p)[0].kind, JOB.walk)
  const back = createProgress({ store, seed: () => 1, now: () => 0 })
  assert.deepEqual(Array.from(back.record), Array.from(p.record), 'the board, the count and the pay are what was saved')
  // No walking job on the board now: a long walk moves nothing, and is not banked for the next walking job.
  const heardBefore = heard.length, savedBefore = store.writes
  for (let m = 0; m < 400; m += 5) p.travel(DEED.walk, 5)
  assert.equal(heard.length, heardBefore)
  assert.equal(store.writes, savedBefore)
  setJob(p, 0, JOB.walk, 0)
  p.travel(DEED.walk, 5)
  assert.equal(jobs(p)[0].at, 0, 'the next walking job starts from its own first metre')
})

test('a hero point\'s reroll through the keeper gives the run back, and reset starts the board and the run again', () => {
  // Seed 77's first check in Computers misses (the round test above relies on the same record rolling the same).
  let found = -1
  for (let seed = 1; seed < 400 && found < 0; seed++) {
    const probe = createProgress({ store: null, seed: () => seed, now: () => 0 })
    probe.record[AT.run] = 6
    seal(probe.record)
    const c = probe.earn('piloting')
    if (c && c.degree <= FAILURE) { const again = probe.reroll(); if (again.degree >= SUCCESS) found = seed }
  }
  assert.ok(found > 0, 'a seed whose first check misses and whose reroll pays')
  const p = createProgress({ store: null, seed: () => found, now: () => 0 })
  p.record[AT.run] = 6
  seal(p.record)
  p.earn('piloting')
  assert.equal(p.record[AT.run], 3, 'the miss halved it')
  const credits = p.record[AT.credits]
  const again = p.reroll()
  const n = p.news()
  assert.ok(n)
  assert.deepEqual([n.runBefore, n.run], [6, 7], 'as if the miss had not been')
  assert.equal(n.runCredits, Math.floor((again.credits * 30) / 100))
  assert.equal(p.record[AT.credits], credits + again.credits + n.runCredits)
  assert.equal(jobs(p)[2].at, 1, 'and it is the paying check the board counts')
  p.reset()
  assert.deepEqual(jobs(p).map(jobTitle), ['Walk 300 m', 'Drive 1,000 m', 'Make 3 checks that pay'])
  assert.deepEqual([p.record[AT.run], p.record[AT.jobsDone], p.news()], [0, 0, null])
})

test('swap through the keeper: saved and told, another kind from zero, and no such job is refused', () => {
  const store = memory()
  const { p } = keeper(store)
  let told = 0
  p.subscribe(() => { told++ })
  p.travel(DEED.walk, 8)
  const writes = store.writes
  const job = p.swap(0)
  assert.ok(![JOB.walk, JOB.drive, JOB.pay].includes(job.kind as never))
  assert.equal(job.at, 0)
  assert.deepEqual([told, store.writes], [1, writes + 1])
  assert.throws(() => p.swap(3), /no job 4: the board has 3, numbered from 1/)
  assert.throws(() => p.swap(-1), /no job 0/)
  assert.throws(() => p.swap(Number.NaN), /no job NaN/)
  const b = progressBridge(p)
  assert.match(b.swap('2'), /^job 2 \(Drive 1,000 m\) swapped: .+, pays [\d,]+ credits and \d+ XP$/)
  for (const bad of ['0', '4', 'two', '', '1.5', '-1']) assert.throws(() => b.swap(bad), /progress swap <1-3>: which job to swap \(progress jobs lists them\)/, bad)
})

test('the work\'s words: each kind of job as a title, a count and a HUD line; the run; a skill\'s marks', () => {
  const { p } = keeper()
  setJob(p, 0, JOB.drive, 1, 0, 1175)
  setJob(p, 1, JOB.practice, 1, PILOTING, 2)
  setJob(p, 2, JOB.range, 2, 0, 1, 1 << OPTICS)
  assert.deepEqual(jobs(p).map(jobTitle), ['Drive 2,500 m', 'Make 4 checks in Piloting', 'Earn in 4 different skills'])
  assert.deepEqual(jobs(p).map(jobCount), ['1,175 of 2,500 m', '2 of 4', '1 of 4'])
  assert.deepEqual(jobs(p).map(jobBrief), ['Drive: 1,175 of 2,500 m', 'Checks in Piloting: 2 of 4', 'Different skills: 1 of 4'])
  assert.equal(nearestJob(p.record)?.slot, 1, 'half done beats 47% and a quarter')
  setJob(p, 0, JOB.walk, 0, 0, 120)
  setJob(p, 1, JOB.pay, 0, 0, 1)
  assert.deepEqual(jobs(p).slice(0, 2).map(jobTitle), ['Walk 300 m', 'Make 3 checks that pay'])
  assert.deepEqual(jobs(p).slice(0, 2).map(jobBrief), ['Walk: 120 of 300 m', 'Checks that pay: 1 of 3'])
  assert.equal(nearestJob(p.record)?.slot, 0)
  setJob(p, 0, JOB.walk, 0)
  setJob(p, 1, JOB.pay, 0)
  setJob(p, 2, JOB.drive, 0)
  assert.equal(nearestJob(p.record)?.slot, 0, 'with nothing begun, the first')
  assert.equal(runLine(p.record), 'No run: each check that pays in a row adds 5% to the next one\'s credits, up to 50%. A miss halves the run.')
  p.record[AT.run] = 3
  assert.equal(runLine(p.record), 'Run of 3: the next check that pays gets 15% more credits. Each check that pays in a row adds 5% to the next one\'s credits, up to 50%. A miss halves the run.')
  p.record[AT.run] = RUN_MAX
  assert.equal(runLine(p.record), 'Run of 10: the next check that pays gets 50% more credits, the most a run adds. Each check that pays in a row adds 5% to the next one\'s credits, up to 50%. A miss halves the run.')
  assert.deepEqual([0, 9, 10, 24, 25, 399, 800, 9999].map(markLine), [
    'no mark yet · 10 more checks to mark I', 'no mark yet · 1 more check to mark I', 'mark I · 15 more checks to mark II', 'mark I · 1 more check to mark II',
    'mark II · 25 more checks to mark III', 'mark V · 1 more check to mark VI', 'mark VII', 'mark VII',
  ])
})

test('what a step of the work came to, in words: under a check at the console, on the HUD, and as a toast', () => {
  const n: GrindNews = {
    done: [{ kind: JOB.drive, size: 1, skill: 0, goal: 2500, credits: 375, xp: 100 }, { kind: JOB.pay, size: 0, skill: 0, goal: 3, credits: 150, xp: 40 }],
    marks: [{ skill: PILOTING, mark: 2, credits: 300 }],
    runBefore: 4, run: 5, runCredits: 37,
    levels: [{ level: 2, increase: true, boosts: [] }],
    moved: 0b011,
  }
  assert.deepEqual(workLines(n), [
    '  run of 4: 20% more credits on this payout, +37',
    '  mark II in Piloting (25 checks made in it): +300 credits',
    '  job done: Drive 2,500 m · +375 credits, +100 XP',
    '  job done: Make 3 checks that pay · +150 credits, +40 XP',
    '  level 2: a skill increase to spend (progress train <skill>)',
  ])
  assert.equal(worthWork(n), true)
  assert.equal(workWords(n), 'Job done: Drive 2,500 m · +375 credits, +100 XP · Job done: Make 3 checks that pay · +150 credits, +40 XP · Mark II in Piloting · +300 credits')
  assert.deepEqual(workToast(n), { title: 'Job done: Drive 2,500 m', body: 'It paid 375 credits and 100 XP. Another job has taken its place, and 2 more rewards came with it.' })
  const one: GrindNews = { ...n, done: [n.done[0]], marks: [] }
  assert.deepEqual(workToast(one), { title: 'Job done: Drive 2,500 m', body: 'It paid 375 credits and 100 XP. Another job has taken its place.' })
  const mark: GrindNews = { ...n, done: [], runCredits: 0, levels: [] }
  assert.deepEqual(workToast(mark), { title: 'Mark II in Piloting', body: '25 checks made in it. The mark\'s bounty: 300 credits.' })
  assert.deepEqual(workLines(mark), ['  mark II in Piloting (25 checks made in it): +300 credits'])
  const plain: GrindNews = { done: [], marks: [], runBefore: 2, run: 3, runCredits: 15, levels: [], moved: 0 }
  assert.deepEqual([worthWork(plain), worthWork(null), workToast(plain), workWords(plain), workBrief(plain), workCueOf(plain, 5), workCueOf(null, 5)], [false, false, null, '', '', null, null])
  assert.deepEqual([workBrief(n), workBrief(mark)], ['Job done · +375 credits', 'Mark II · +300 credits'])
  // The host's cue of the work: what moved last and when, what was done last and when; each step keeps what it did not change.
  const first = workCueOf(one, 900)
  assert.deepEqual(first, { moved: 0b011, movedAt: 900, text: 'Job done: Drive 2,500 m · +375 credits, +100 XP', brief: 'Job done · +375 credits', at: 900 })
  assert.equal(workCueOf(plain, 950, first), first, 'a check that was no part of any job changes nothing')
  assert.equal(workCueOf(null, 950, first), first)
  const stretch: GrindNews = { ...plain, runCredits: 0, moved: 0b100 }
  assert.deepEqual(workCueOf(stretch, 1000, first), { ...first, moved: 0b100, movedAt: 1000 }, 'a stretch moves the job in hand and leaves what was done')
  assert.deepEqual(workCueOf(stretch, 1000), { moved: 0b100, movedAt: 1000, text: '', brief: '', at: -Infinity })
  assert.deepEqual(workCueOf(mark, 1100, workCueOf(stretch, 1000)), { moved: 0b011, movedAt: 1100, text: 'Mark II in Piloting · +300 credits', brief: 'Mark II · +300 credits', at: 1100 })
  // Under a check, the work's lines come after the check's own and before the reroll's hint.
  const { p } = keeper()
  const c = p.earn('piloting')
  assert.ok(c)
  const lines = checkLines({ ...c, degree: FAILURE, xp: 0, credits: 0 }, 1, mark)
  assert.deepEqual(lines.slice(-2), ['  mark II in Piloting (25 checks made in it): +300 credits', '  progress reroll spends a hero point on this check'])
  assert.deepEqual(checkLines(c, 1), checkLines(c, 1, null), 'with no news, the check alone')
})

test('a board that stands still: after six checks that moved none of the three jobs it is said once that a job can be swapped, and again only after one has moved or been swapped', () => {
  const s = memory()
  const { p, t } = keeper(s)
  // Three jobs this player's checks in Optics and cinema do nothing for: a drive, a walk and checks in Piloting.
  const board = (rec = p.record): void => {
    rec.set([(JOB.drive + 1) | (2 << 4), (JOB.walk + 1) | (2 << 4), (JOB.practice + 1) | (2 << 4) | (1 << 6)], AT.jobs)
    rec.fill(0, AT.jobAt, AT.jobAt + JOB_SLOTS)
    seal(rec)
  }
  board()
  const said: string[] = [], lines: string[] = []
  p.subscribe((c) => {
    const toast = stillToast(c, p.still())
    if (toast) said.push(`${toast.title}. ${toast.body}`)
  })
  const { command } = progressBridge(p)
  const check = (): Check => {
    t.now += SKILL_REST_MS
    lines.push(...command('time', ['12']).filter((l) => /swap/.test(l)))
    return p.last()!
  }
  for (let i = 1; i < STILL_CHECKS; i++) check()
  assert.deepEqual([p.still(), said, lines], [STILL_CHECKS - 1, [], []])
  // A purchase and a reroll are no more checks of theirs.
  assert.equal(p.buy('look', 3, 1, 10), PURCHASE.bought)
  p.record[AT.hero] = 1
  if (p.last()!.degree < CRIT_SUCCESS) p.reroll()
  assert.equal(p.still(), STILL_CHECKS - 1)
  check()
  const words = 'Your jobs can be swapped. Your last 6 checks moved none of the three. Swap on your progress card gives another kind, at no cost.'
  const line = '  your last 6 checks moved none of your three jobs: progress swap <1-3> gives another kind, at no cost'
  assert.deepEqual([said, lines], [[words], [line]], 'a toast, and a line at the console under that check')
  assert.doesNotMatch(words, /[!/]/)
  // A purchase or a reroll at the full count brings no second word, and neither does any later check.
  assert.equal(p.spend(1), true)
  p.record[AT.hero] = 1
  if (p.last()!.degree < CRIT_SUCCESS) p.reroll()
  for (let i = 0; i < 2 * STILL_CHECKS; i++) check()
  assert.deepEqual([said, lines], [[words], [line]], 'said once, however long the board stands')
  // A stretch walked moves one: the count starts again, and so may the word.
  for (let i = 0; i < 5; i++) p.travel(DEED.walk, 5)
  assert.equal(p.still(), 0)
  for (let i = 0; i < STILL_CHECKS; i++) check()
  assert.equal(said.length, 2)
  // A swap is a new try, and a kind this player does not do may be what it brings: the count starts again with it.
  p.swap(0)
  assert.equal(p.still(), 0)
  board()
  for (let i = 0; i < STILL_CHECKS; i++) check()
  assert.equal(said.length, 3)
  // So does a record taken up from another tab, whose jobs these checks were not made on, and a new operator.
  board()
  check()
  const theirs = keeper(s).p
  theirs.swap(1)
  assert.equal(p.catchUp(), true)
  assert.equal(p.still(), 0)
  board()
  check()
  assert.equal(p.still(), 1)
  p.reset()
  assert.equal(p.still(), 0)
  // A check that moves a job is no still one, whatever it came to.
  board()
  t.now += SKILL_REST_MS
  p.earn('piloting')
  assert.equal(p.still(), 0)
  assert.deepEqual(stillLines(null, STILL_CHECKS), [], 'a purchase at the count says nothing')
})

test('the console: progress says the jobs and the run in one line, progress jobs lists the board, the table states the rules', () => {
  const { p, t } = keeper()
  const b = bridge(p)
  assert.deepEqual(texts(run('progress jobs', b, [])), [
    'jobs: 0 jobs done so far',
    '  1  Walk 300 m                        0 of 300 m          pays 150 credits and 40 XP (short)',
    '  2  Drive 1,000 m                     0 of 1,000 m        pays 150 credits and 40 XP (short)',
    '  3  Make 3 checks that pay            0 of 3              pays 150 credits and 40 XP (short)',
    '  progress swap <1-3> swaps a job for another kind, at no cost; the new job is counted from zero',
    '  no run: each check that pays in a row adds 5% to the next one\'s credits, up to 50%. A miss halves the run.',
    '  marks: none yet; a skill\'s first comes at 10 checks made in it',
  ])
  assert.deepEqual(texts(run('progress jobs', b, [])), jobLines(p))
  assert.ok(statusLines(p).includes('  jobs: Walk: 0 of 300 m · Drive: 0 of 1,000 m · Checks that pay: 0 of 3 (progress jobs)'))
  p.record[AT.run] = 4
  p.record[AT.uses + PILOTING] = 30
  p.record[AT.uses + OPTICS] = 10
  p.record[AT.jobsDone] = 1
  seal(p.record)
  assert.ok(statusLines(p).some((l) => l.endsWith('· run of 4 (+20% credits on the next check that pays) (progress jobs)')))
  const listed = jobLines(p)
  assert.equal(listed[0], 'jobs: 1 job done so far')
  assert.deepEqual(listed.slice(-2), ['  run of 4: the next check that pays gets 20% more credits. Each check that pays in a row adds 5% to the next one\'s credits, up to 50%. A miss halves the run.', '  marks: piloting mark II · optics mark I'])
  assert.match(texts(run('progress swap 1', b, []))[0], /^job 1 \(Walk 300 m\) swapped: /)
  assert.deepEqual(texts(run('progress swap', b, [])), ['usage: progress [table|jobs|swap <1-3>|train <skill>|reroll|reset [--yes]]'])
  assert.deepEqual(texts(run('progress jobs now', b, [])), ['usage: progress [table|jobs|swap <1-3>|train <skill>|reroll|reset [--yes]]'])
  assert.match(texts(run('progress swap 9', b, []))[0], /^progress: progress swap <1-3>: which job to swap/)
  const table = tableLines()
  assert.equal(table[table.length - 5], '  jobs: 3 at a time, of 3 different kinds; a short, a standard or a long one pays x1.0, x2.5, x6.0 a success\'s payout at your level and 40, 100, 240 XP' +
    ' (drive 1,000, 2,500, 5,000 m · walk 300, 700, 1,500 m · 3, 6, 12 checks that pay · 2, 4, 8 checks in one skill · 2, 3, 4 different skills);' +
    ' a job done pays at once and another takes its place, drawn at random after your first three: a kind that was not on the board, each as likely, and half are short, a third standard, a sixth long' +
    ' (one over different skills is made smaller until you can reach that many); a swap draws the same way; nothing about a job runs out')
  assert.equal(table[table.length - 4], '  run: each check that pays in a row adds 5% to the next one\'s credits, up to 50%; a miss halves the run, and time away leaves it as it was')
  assert.equal(table[table.length - 3], '  marks: at 10, 25, 50, 100, 200, 400, 800 checks made in one skill, each pays once: 1, 2, 3, 5, 8, 12, 20 payouts at your level')
  // What credits are and where the record is kept close the table: the two sentences every description of the economy carries.
  assert.equal(table[table.length - 2], '  credits: points in this simulation, with no cash value; they cannot be bought, sold, traded, sent to anyone or exchanged for anything outside it')
  assert.equal(table[table.length - 1], '  record: kept on this device and sent nowhere; progress reset --yes erases it')
  // A command that earns prints the work's lines under its check: a run's share on the second paying check in a row.
  const q = createProgress({ store: null, seed: () => 365, now: () => t.now })
  const qb = progressBridge(q)
  const first = qb.command('time', ['12'])
  assert.equal(first.length, 1, 'the first paying check has no run behind it yet')
  t.now += ROUND_MS
  assert.deepEqual(qb.command('rain', ['on']), [], 'the same skill rests')
  const second = qb.command('noir', ['1 2 +'])
  assert.match(second[1], /^ {2}run of 1: 5% more credits on this payout, \+\d+$/, second.join('\n'))
  // A host from before there were jobs has neither form.
  const now = progressBridge(p)
  const older: TerminalBridge = { ...bridge(p), progress: { status: now.status, table: now.table, train: now.train, reroll: now.reroll, reset: now.reset, command: now.command } }
  assert.deepEqual(texts(run('progress jobs', older, [])), ['progress: this host keeps no jobs'])
  assert.deepEqual(texts(run('progress swap 1', older, [])), ['progress: this host keeps no jobs'])
})

test('the HUD: the job nearest its goal with its share, the run from two in a row, a job just done while it is fresh, and all of it in words for a screen reader', () => {
  const { p } = keeper()
  const idle = hudProgress(p, null, 0)
  assert.deepEqual([idle.job, idle.jobShare, idle.jobFresh, idle.run, idle.work, idle.workBrief], ['Walk: 0 of 300 m', 0, false, '', '', ''])
  assert.equal(idle.jobSaid, 'Job: Walk 300 m, 0 of 300 metres done')
  assert.equal(idle.label, 'Level 1, 0 of 1,000 experience points, 150 credits, 1 hero point, 3 of 3 actions left this round, reaction ready', 'the standing\'s own label is the standing alone')
  assert.equal(hudProgress(p, null, 5), idle, 'nothing changed: the same object')
  for (let m = 0; m < 150; m += 5) p.travel(DEED.walk, 5)
  const half = hudProgress(p, null, 10)
  assert.notEqual(half, idle, 'a job that moved redraws the chip')
  assert.deepEqual([half.job, half.jobShare], ['Walk: 150 of 300 m', 0.5])
  assert.equal(RUN_SHOWN, 2)
  p.record[AT.run] = 1
  seal(p.record)
  assert.equal(hudProgress(p, null, 10).run, '', 'one alone is not yet a run')
  p.record[AT.run] = 2
  seal(p.record)
  const run = hudProgress(p, null, 10)
  assert.equal(run.run, 'Run 2')
  assert.equal(run.jobSaid, 'Job: Walk 300 m, 150 of 300 metres done. Run of 2: 10 percent more credits on the next check that pays')
  const work = { moved: 0, movedAt: -Infinity, text: 'Job done: Drive 1,000 m · +150 credits, +40 XP', brief: 'Job done · +150 credits', at: 1000 }
  const done = hudProgress(p, null, 1200, work)
  assert.deepEqual([done.work, done.workBrief, done.jobFresh], [work.text, work.brief, false])
  assert.match(done.jobSaid, /^Job done: Drive 1,000 m, 150 credits, 40 XP\. Job: /)
  assert.equal(hudProgress(p, null, 1000 + HUD_CUE_MS - 1, work).work, work.text)
  const stale = hudProgress(p, null, 1000 + HUD_CUE_MS, work)
  assert.deepEqual([stale.work, stale.workBrief], ['', ''], 'no longer fresh')
  assert.equal(stale.jobSaid, run.jobSaid)
  // The job in hand is the one whose count last moved, not the one nearest its goal, and it is fresh for as long as a check is.
  for (let m = 0; m < 100; m += 5) p.travel(DEED.drive, 5)
  const driving = workCueOf(p.news(), 9000)
  assert.equal(p.news(), null, 'a stretch is no check: the last check\'s news is not replaced')
  assert.equal(driving, null)
  const hand = { moved: 0b010, movedAt: 9000, text: '', brief: '', at: -Infinity }
  const moving = hudProgress(p, null, 9100, hand)
  assert.deepEqual([moving.job, moving.jobShare, moving.jobFresh, moving.work], ['Drive: 100 of 1,000 m', 0.1, true, ''])
  assert.equal(moving.jobSaid, 'Job: Drive 1,000 m, 100 of 1,000 metres done. Run of 2: 10 percent more credits on the next check that pays')
  const stopped = hudProgress(p, null, 9000 + HUD_CUE_MS, hand)
  assert.deepEqual([stopped.job, stopped.jobFresh], ['Drive: 100 of 1,000 m', false], 'still the job in hand once the player stops, no longer fresh')
  assert.equal(hudProgress(p, null, 9000 + HUD_CUE_MS + 50, hand), stopped, 'and the same object from then on')
  assert.equal(hudProgress(p, null, 9200, { ...hand, moved: 0b1000 }).job, 'Walk: 150 of 300 m', 'a slot the board does not have falls back to the nearest')
  // A check made on a run says what the run added, beside what the check paid.
  const cue: ProgressCue = { degree: SUCCESS, skill: 1, xp: 40, credits: 150, hero: 0, bonus: 0, found: '', run: 3, extra: 22, at: 5000 }
  const paid = hudProgress(p, cue, 5000)
  assert.equal(paid.delta, '+40 XP, +150 credits, +22 for a run of 3')
  assert.match(paid.label, /\. Success in Piloting: 40 experience points, 150 credits, 22 credits more for a run of 3$/)
  const c = p.earn('piloting')
  assert.ok(c)
  const n = p.news()
  assert.ok(n)
  assert.deepEqual([cueOf(c, 7, n).run, cueOf(c, 7, n).extra], [n.runCredits > 0 ? n.runBefore : 0, n.runCredits])
  assert.deepEqual([cueOf(c, 7).run, cueOf(c, 7).extra], [0, 0])
  // The chime's caption names the run once it is one, as the raised chime does.
  assert.equal(cueLabel(c, null), 'Piloting')
  assert.equal(cueLabel(c, { ...n, runBefore: 1 }), 'Piloting')
  assert.equal(cueLabel(c, { ...n, runBefore: 2 }), 'Piloting on a run of 2')
  assert.equal(cueLabel(c, { ...n, runBefore: 10 }), 'Piloting on a run of 10')
})

test('the card: the three jobs with their counts and what each pays, how jobs go, the run, and each skill\'s marks', () => {
  const { p } = keeper()
  const v = cardOf(p)
  assert.deepEqual(v.jobs, [
    { title: 'Walk 300 m', count: '0 of 300 m', share: 0, pays: 'Pays 150 credits and 40 XP', swap: 'Swap Walk 300 m for another kind of job' },
    { title: 'Drive 1,000 m', count: '0 of 1,000 m', share: 0, pays: 'Pays 150 credits and 40 XP', swap: 'Swap Drive 1,000 m for another kind of job' },
    { title: 'Make 3 checks that pay', count: '0 of 3', share: 0, pays: 'Pays 150 credits and 40 XP', swap: 'Swap Make 3 checks that pay for another kind of job' },
  ])
  assert.equal(v.jobsNote, '0 jobs done so far. A job done pays at once and another takes its place. After your first three, the next is drawn at random: half are short, a third standard, a sixth long. Nothing about a job runs out, and Swap gives another kind, counted from zero.')
  assert.equal(v.run, runLine(p.record))
  for (const k of v.skills) assert.equal(k.mark, 'no mark yet · 10 more checks to mark I')
  setJob(p, 1, JOB.drive, 2, 0, 1250)
  p.record[AT.level] = 5
  p.record[AT.uses + PILOTING] = 60
  p.record[AT.jobsDone] = 1
  seal(p.record)
  const w = cardOf(p)
  assert.deepEqual(w.jobs[1], { title: 'Drive 5,000 m', count: '1,250 of 5,000 m', share: 0.25, pays: 'Pays 6,000 credits and 240 XP', swap: 'Swap Drive 5,000 m for another kind of job' })
  assert.match(w.jobsNote, /^1 job done so far\. /)
  assert.equal(w.skills[PILOTING].mark, 'mark III · 40 more checks to mark IV')
  // The card's Swap: said in the card's own words, and no such job refused as the keeper refuses it.
  const said = cardSwap(p, 0)
  assert.match(said, /^Walk 300 m swapped\. New job: .+\. It pays [\d,]+ credits and \d+ XP\.$/)
  assert.equal(cardOf(p).jobs[0].title, said.slice('Walk 300 m swapped. New job: '.length, said.indexOf('. It pays')))
  assert.doesNotMatch(said, /progress |<\d|slot/)
  assert.throws(() => cardSwap(p, 3), /no job 4/)
  // The last check on the card carries the work's lines, with no console word in them.
  const c = p.earn('piloting')
  assert.ok(c)
  const last = cardOf(p).last
  assert.ok(last.length >= 1)
  assert.doesNotMatch(last.join('\n'), /progress |<skill>/)
})

test('the work\'s text keeps the product\'s rules: nothing exclaimed, no urgency, nothing to come back for, none of the words the product does not use', () => {
  const { p, t } = keeper()
  const lines: string[] = [...jobLines(p), ...tableLines(), runLine(p.record), ...statusLines(p)]
  const take = (): void => {
    const v = cardOf(p), h = hudProgress(p, null, t.now, workCueOf(p.news(), t.now))
    lines.push(...v.jobs.flatMap((j) => [j.title, j.count, j.pays, j.swap]), v.jobsNote, v.run, ...v.skills.map((k) => k.mark), ...v.ways, ...v.terms, h.job, h.run, h.work, h.workBrief, h.jobSaid)
    const n = p.news(), c = p.last()
    if (n) { lines.push(...workLines(n), workWords(n), workBrief(n)); const toast = workToast(n); if (toast) lines.push(toast.title, toast.body) }
    if (n && c) lines.push(cueLabel(c, n))
  }
  take()
  for (let i = 0; i < 60; i++) {
    p.earn(i % 8)
    take()
    p.travel(i % 2, 8)
    for (let m = 0; m < 400; m += 8) p.travel(i % 2, 8)
    if (i % 7 === 0) { lines.push(cardSwap(p, i % 3)); take() }
    t.now += ROUND_MS + (i % 8 === 7 ? SKILL_REST_MS : 0)
  }
  for (const uses of [0, 10, 25, 800]) lines.push(markLine(uses))
  assert.ok(p.record[AT.jobsDone] > 5, 'the walk above finished jobs')
  const text = lines.join('\n')
  assert.doesNotMatch(text, /!/, 'nothing exclaimed')
  assert.doesNotMatch(text, /\b(hurry|expir\w*|lose|losing|lost|streak|daily|come back|countdown|last chance|don'?t miss|limited time|only today|before it)\b/i, 'no urgency, nothing to come back for')
  assert.doesNotMatch(text, /matrix|pathfinder|pf2e|paizo|golarion|pavlov|dopamine|addict|condition|jackpot|loot|gacha|slot machine|drop token|grind/i)
  // Nor a word of real pay or of a habit made on purpose (the risk review's list, docs/progression.md).
  assert.doesNotMatch(text, /skinner|compuls|hooked|casino|get paid|earn money|income|invest|real estate/i, 'credits are points, and the words never say otherwise')
  assert.doesNotMatch(text, /undefined|NaN|\[object|Infinity/)
  for (const file of ['../02_Define_The_Rules/grind.ts']) {
    const src = readFileSync(new URL(file, import.meta.url), 'utf8')
    assert.doesNotMatch(src, /\b(matrix|pathfinder|pf2e|paizo|pavlov\w*|dopamine|addict\w*)\b/i, file)
  }
  settleBoard(p.record)
})
