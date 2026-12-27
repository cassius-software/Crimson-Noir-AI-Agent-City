// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It pins the work that repeats (grind.ts): every number of the job board, the run and the
 * marks; that the board always holds three jobs of three kinds, the same first board for everyone and the same next
 * job for the same record; that a job counts only what it names, pays once at its goal and is replaced; that the run
 * adds a twentieth a check up to a half and a miss halves it; that a hero point's reroll puts right what the miss
 * took; that a mark pays once, at its count; that a record from before any of this, or one whose words are not a
 * job, is given a board without losing anything else; and that every step leaves a record the store would read back.
 * What breaks if it is removed? A change could pay a job twice, count a parked car, let the run pass its cap, wipe a
 * level over a bad job word, or draw a job a phone cannot do, with no test going red.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CRIT_FAILURE, CRIT_SUCCESS, FAILURE, SUCCESS, type Degree } from './degrees.ts'
import { DEED } from './cityDeeds.ts'
import {
  JOB, JOB_GOAL, JOB_KINDS, JOB_PAY_Q8, JOB_SIZES, JOB_SIZE_WORD, JOB_SLOTS, JOB_XP, MARK_AT, MARK_NUMERAL, MARK_PAY, RUN_MAX, RUN_STEP_PCT, SIZE_SIXTHS,
  afterCheck, boardOf, jobOf, jobReward, marksOf, reachable, runAdds, settleBoard, swapJob, toNextMark, travel, type Job,
} from './grind.ts'
import {
  AT, BONUS, CREDITS_MAX, MAX_LEVEL, OPERATOR_SKILLS, SKILL_COUNT, TASK_PAYOUT, XP_PER_LEVEL, attempt, newRecord, reroll, seal, whyInvalid,
  type Check, type ProgressRecord,
} from './progression.ts'

const PILOTING = OPERATOR_SKILLS.indexOf('piloting'), COMMERCE = OPERATOR_SKILLS.indexOf('commerce'), VOICE = OPERATOR_SKILLS.indexOf('voice'), OPTICS = OPERATOR_SKILLS.indexOf('optics')

/** A settled record. */
const fresh = (seed = 7): ProgressRecord => { const r = newRecord(seed); settleBoard(r); return r }
const board = (r: ProgressRecord): Job[] => boardOf(r).map((j) => { assert.ok(j, 'a settled board has no empty slot'); return j })
const sound = (r: ProgressRecord, what: string): void => assert.equal(whyInvalid(r), null, what)
/** Puts a job of `kind` and `size` (in `skill`) into `slot`, at `at`. */
function put(r: ProgressRecord, slot: number, kind: number, size: number, skill = 0, at = 0, mask = 0): void {
  r[AT.jobs + slot] = (kind + 1) | (size << 4) | (skill << 6) | (mask << 9)
  r[AT.jobAt + slot] = at
  seal(r)
}
/** A check as the rules would hand it over, without the dice: only what the work reads. */
function check(skill: number, degree: Degree, credits = 0, isReroll = false): Check {
  return Object.freeze({
    skill, natural: 10, rolls: Object.freeze([10]), modifier: 0, item: 0, dc: 13, total: 10, degree, level: 1, breadth: 1, breadthQ8: 256,
    xp: 0, credits, hero: 0, guarded: false, overdrive: false, levels: Object.freeze([]), reroll: isReroll, bonus: BONUS.none, sure: false, found: null,
  })
}

test('the numbers: three slots, five kinds, three sizes, and each goal, reward, run step and mark as written', () => {
  assert.equal(JOB_SLOTS, 3)
  assert.deepEqual(JOB, { drive: 0, walk: 1, pay: 2, practice: 3, range: 4 })
  assert.equal(JOB_KINDS, Object.keys(JOB).length)
  assert.equal(JOB_SIZES, 3)
  assert.deepEqual([...JOB_SIZE_WORD], ['short', 'standard', 'long'])
  assert.deepEqual(JOB_GOAL.map((g) => [...g]), [[1000, 2500, 5000], [300, 700, 1500], [3, 6, 12], [2, 4, 8], [2, 3, 4]])
  assert.deepEqual([...JOB_PAY_Q8], [256, 640, 1536])
  assert.deepEqual([...JOB_XP], [40, 100, 240])
  assert.deepEqual([RUN_MAX, RUN_STEP_PCT], [10, 5])
  assert.deepEqual([...MARK_AT], [10, 25, 50, 100, 200, 400, 800])
  assert.deepEqual([...MARK_PAY], [1, 2, 3, 5, 8, 12, 20])
  assert.deepEqual([...MARK_NUMERAL], ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'])
  assert.ok(MARK_AT.length === MARK_PAY.length && MARK_AT.length === MARK_NUMERAL.length)
  for (const g of JOB_GOAL) assert.ok(g.length === JOB_SIZES && g.every((n, i) => i === 0 || n > g[i - 1]), 'a larger size asks for more')
  assert.ok(JOB_GOAL[JOB.range][JOB_SIZES - 1] <= SKILL_COUNT)
  // A larger job is worth more a step than a smaller one, never less: finishing what was started is what pays best.
  for (let k = 0; k < JOB_KINDS; k++) for (let s = 1; s < JOB_SIZES; s++) assert.ok(JOB_PAY_Q8[s] / JOB_GOAL[k][s] >= JOB_PAY_Q8[s - 1] / JOB_GOAL[k][s - 1] - 1e-9, `kind ${k} size ${s}`)
  for (const frozen of [JOB, JOB_GOAL, JOB_PAY_Q8, JOB_XP, JOB_SIZE_WORD, MARK_AT, MARK_PAY, MARK_NUMERAL, ...JOB_GOAL]) assert.ok(Object.isFrozen(frozen))
  assert.deepEqual([AT.jobs, AT.jobAt, AT.jobsDone, AT.jobsDrawn, AT.run], [43, 46, 49, 50, 51], 'the words the record keeps for it')
  assert.ok(AT.run < AT.seal && AT.jobs > AT.finds)
})

test('jobReward: a share of one success\'s payout at the operator\'s level, and fixed XP', () => {
  assert.deepEqual(jobReward(0, 1), { credits: 150, xp: 40 })
  assert.deepEqual(jobReward(1, 1), { credits: 375, xp: 100 })
  assert.deepEqual(jobReward(2, 1), { credits: 900, xp: 240 })
  assert.deepEqual(jobReward(1, 5), { credits: 2500, xp: 100 })
  assert.deepEqual(jobReward(2, MAX_LEVEL), { credits: TASK_PAYOUT[MAX_LEVEL] * 6, xp: 240 })
  assert.deepEqual(jobReward(9, 99), jobReward(2, MAX_LEVEL), 'out of range is the nearest in range')
  assert.deepEqual(jobReward(-1, -5), { credits: 0, xp: 40 })
})

test('a new operator\'s board: a short walk, a short drive and three paying checks, the same for every seed', () => {
  for (const seed of [0, 1, 7, 365, 6448, -1, 0x7fffffff]) {
    const r = newRecord(seed)
    assert.deepEqual(boardOf(r), [null, null, null], 'nothing drawn until the board is settled')
    assert.equal(settleBoard(r), true)
    assert.deepEqual(board(r).map((j) => [j.kind, j.size, j.goal, j.at]), [[JOB.walk, 0, 300, 0], [JOB.drive, 0, 1000, 0], [JOB.pay, 0, 3, 0]])
    assert.equal(r[AT.jobsDrawn], 3)
    assert.equal(settleBoard(r), false, 'a whole board is left alone')
    sound(r, `seed ${seed}`)
  }
})

test('a record written before there were jobs: given a board, and nothing else about it changes', () => {
  const old = newRecord(11)
  for (let i = 0; i < 9; i++) attempt(old, i % SKILL_COUNT)
  old[AT.credits] = 123_456
  seal(old)
  const before = Array.from(old)
  assert.equal(settleBoard(old), true)
  const grindWords: number[] = [AT.jobs, AT.jobs + 1, AT.jobs + 2, AT.jobAt, AT.jobAt + 1, AT.jobAt + 2, AT.jobsDone, AT.jobsDrawn, AT.run, AT.seal]
  Array.from(old).forEach((v, i) => { if (!grindWords.includes(i)) assert.equal(v, before[i], `word ${i}`) })
  assert.equal(board(old).length, 3)
  sound(old, 'settled')
})

test('settleBoard mends only what is not a job: a word no build wrote, a count past its goal, two of one kind, a run out of range', () => {
  const cases: [string, (r: ProgressRecord) => void, number[]][] = [
    ['a kind no build has', (r) => { r[AT.jobs + 1] = 9 }, [1]],
    ['a size no build has', (r) => { r[AT.jobs + 2] = (JOB.pay + 1) | (3 << 4) }, [2]],
    ['a count past the goal', (r) => { r[AT.jobAt] = 301 }, [0]],
    ['a negative count', (r) => { r[AT.jobAt + 1] = -1 }, [1]],
    ['a negative word', (r) => { r[AT.jobs] = -5 }, [0]],
    ['bits above a job\'s', (r) => { r[AT.jobs] |= 1 << 17 }, [0]],
    ['a skill on a job that names none', (r) => { r[AT.jobs] |= 3 << 6 }, [0]],
    ['a range job whose skills and count disagree', (r) => { r[AT.jobs + 2] = (JOB.range + 1) | (1 << 9); r[AT.jobAt + 2] = 2 }, [2]],
    ['two of one kind', (r) => { r[AT.jobs + 2] = r[AT.jobs + 1]; r[AT.jobAt + 2] = 0 }, [2]],
  ]
  for (const [what, damage, redrawn] of cases) {
    const r = fresh(3)
    travel(r, DEED.walk, 120)
    travel(r, DEED.drive, 400)
    const was = board(r)
    damage(r)
    seal(r)
    assert.equal(settleBoard(r), true, what)
    const now = board(r)
    assert.equal(new Set(now.map((j) => j.kind)).size, JOB_SLOTS, `${what}: three kinds`)
    for (let i = 0; i < JOB_SLOTS; i++) {
      if (redrawn.includes(i)) assert.equal(now[i].at, 0, `${what}: the mended job starts from zero`)
      else assert.deepEqual(now[i], was[i], `${what}: slot ${i} is left as it was`)
    }
    assert.equal(r[AT.level], 1)
    assert.equal(r[AT.credits], 150, `${what}: nothing else is touched`)
    sound(r, what)
  }
  for (const [bad, want] of [[-3, 0], [RUN_MAX + 1, RUN_MAX], [1 << 30, RUN_MAX]] as const) {
    const r = fresh()
    r[AT.run] = bad
    r[AT.jobsDone] = -2
    r[AT.jobsDrawn] = -9
    seal(r)
    assert.equal(settleBoard(r), true)
    assert.deepEqual([r[AT.run], r[AT.jobsDone], r[AT.jobsDrawn]], [want, 0, 0])
    sound(r, `run ${bad}`)
  }
})

test('travel: only the job that counts the deed moves, by whole metres, and never past its goal', () => {
  const r = fresh()
  assert.equal(travel(r, DEED.walk, 0), null)
  assert.equal(travel(r, DEED.walk, -5), null)
  assert.equal(travel(r, DEED.walk, 2.5), null, 'the caller keeps the fraction')
  assert.equal(travel(r, DEED.walk, Number.NaN), null)
  assert.equal(travel(r, DEED.walk, Infinity), null)
  assert.equal(travel(r, 7, 10), null, 'no such deed')
  assert.deepEqual(board(r).map((j) => j.at), [0, 0, 0])
  const walked = travel(r, DEED.walk, 25)
  assert.ok(walked)
  assert.deepEqual([walked.done.length, walked.marks.length, walked.runCredits, walked.levels.length], [0, 0, 0, 0])
  assert.deepEqual(board(r).map((j) => j.at), [25, 0, 0])
  travel(r, DEED.drive, 999)
  assert.deepEqual(board(r).map((j) => j.at), [25, 999, 0])
  assert.equal(r[AT.credits], 150, 'nothing paid before a goal')
  sound(r, 'moved')
  // No job of that kind on the board: nothing changes, and nothing is banked for a later one.
  put(r, 0, JOB.practice, 0, PILOTING)
  const words = Array.from(r)
  assert.equal(travel(r, DEED.walk, 300), null)
  assert.deepEqual(Array.from(r), words)
})

test('each step says which jobs it moved, one it finished included, and a step that moved none says none', () => {
  const rec = fresh(3)
  // The first board: walk 300 in slot 0, drive 1,000 in slot 1, three paying checks in slot 2.
  assert.equal(travel(rec, DEED.walk, 25)?.moved, 0b001)
  assert.equal(travel(rec, DEED.drive, 25)?.moved, 0b010)
  assert.equal(afterCheck(rec, check(0, SUCCESS, 150)).moved, 0b100)
  assert.equal(afterCheck(rec, check(0, FAILURE)).moved, 0, 'a miss in a skill no job asks for moves nothing')
  const last = travel(rec, DEED.walk, 275)
  assert.deepEqual([last?.moved, last?.done.length], [0b001, 1], 'the stretch that finishes a job moved it')
})

test('a job at its goal pays once, at once, at the operator\'s level, and another kind takes its slot', () => {
  const r = fresh(21)
  travel(r, DEED.drive, 990)
  const n = travel(r, DEED.drive, 500)
  assert.ok(n)
  assert.deepEqual(n.done, [{ kind: JOB.drive, size: 0, skill: 0, goal: 1000, credits: 150, xp: 40 }])
  assert.equal(r[AT.credits], 300)
  assert.equal(r[AT.earned], 150, 'a job\'s credits are earned credits')
  assert.equal(r[AT.xp], 40)
  assert.equal(r[AT.jobsDone], 1)
  assert.equal(r[AT.jobsDrawn], 4)
  const now = board(r)
  assert.equal(now[1].at, 0, 'the new job starts from zero: the metres past the goal are not carried')
  assert.notEqual(now[1].kind, JOB.drive, 'never the kind just finished')
  assert.equal(new Set(now.map((j) => j.kind)).size, JOB_SLOTS)
  assert.deepEqual([now[0].kind, now[2].kind], [JOB.walk, JOB.pay], 'the other two are left alone')
  sound(r, 'paid')
  // At a higher level the same job pays that level's share.
  const high = fresh(21)
  high[AT.level] = 5
  seal(high)
  const paid = travel(high, DEED.drive, 1000)
  assert.equal(paid?.done[0].credits, 1000)
})

test('a job\'s XP levels the operator up, and the level it brought is told', () => {
  const r = fresh()
  r[AT.xp] = XP_PER_LEVEL - 30
  seal(r)
  const n = travel(r, DEED.walk, 300)
  assert.ok(n)
  assert.deepEqual(n.levels.map((l) => l.level), [2])
  assert.deepEqual([r[AT.level], r[AT.xp], r[AT.increases]], [2, 10, 1])
  sound(r, 'levelled')
})

test('afterCheck: a paying check counts for a pay job, any check for a job in its skill, a new skill for a range job', () => {
  const r = fresh()
  put(r, 0, JOB.practice, 1, VOICE)
  put(r, 1, JOB.range, 1)
  put(r, 2, JOB.pay, 1)
  afterCheck(r, check(VOICE, FAILURE))
  assert.deepEqual(board(r).map((j) => j.at), [1, 0, 0], 'a miss is practice, and nothing else')
  afterCheck(r, check(VOICE, SUCCESS, 150))
  assert.deepEqual(board(r).map((j) => j.at), [2, 1, 1])
  afterCheck(r, check(VOICE, CRIT_SUCCESS, 375))
  assert.deepEqual(board(r).map((j) => j.at), [3, 1, 2], 'the same skill again adds nothing to the range')
  afterCheck(r, check(OPTICS, SUCCESS, 150))
  assert.deepEqual(board(r).map((j) => [j.at, j.mask]), [[3, 0], [2, (1 << VOICE) | (1 << OPTICS)], [3, 0]])
  afterCheck(r, check(PILOTING, CRIT_FAILURE))
  assert.deepEqual(board(r).map((j) => j.at), [3, 2, 3])
  sound(r, 'counted')
})

test('one check can finish two jobs: each pays, in the board\'s order, and each slot gets another kind', () => {
  const r = fresh(5)
  put(r, 0, JOB.pay, 0, 0, 2)
  put(r, 1, JOB.range, 0, 0, 1, 1 << COMMERCE)
  put(r, 2, JOB.walk, 0)
  const n = afterCheck(r, check(PILOTING, SUCCESS, 150))
  assert.deepEqual(n.done.map((d) => [d.kind, d.goal, d.credits, d.xp]), [[JOB.pay, 3, 150, 40], [JOB.range, 2, 150, 40]])
  assert.equal(r[AT.jobsDone], 2)
  assert.equal(r[AT.credits], 150 + 300)
  assert.equal(new Set(board(r).map((j) => j.kind)).size, JOB_SLOTS)
  assert.equal(board(r)[2].kind, JOB.walk)
  sound(r, 'two done')
})

test('the run: each paying check in a row adds a twentieth to the next one\'s credits, up to a half; a miss halves it', () => {
  assert.deepEqual([0, 1, 4, 10, 11, -1].map(runAdds), [0, 5, 20, 50, 50, 0])
  const r = fresh()
  put(r, 0, JOB.drive, 2)
  put(r, 1, JOB.walk, 2)
  put(r, 2, JOB.practice, 2, COMMERCE)
  const adds: number[] = [], runs: number[] = []
  for (let i = 0; i < 13; i++) {
    const n = afterCheck(r, check(PILOTING, SUCCESS, 1000))
    adds.push(n.runCredits)
    runs.push(n.run)
    assert.equal(n.runBefore, Math.min(RUN_MAX, i))
  }
  assert.deepEqual(adds, [0, 50, 100, 150, 200, 250, 300, 350, 400, 450, 500, 500, 500])
  assert.deepEqual(runs, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 10, 10, 10])
  assert.equal(r[AT.credits], 150 + adds.reduce((a, b) => a + b, 0), 'the run\'s share is paid on top; the check\'s own credits were the check\'s to pay')
  const miss = afterCheck(r, check(PILOTING, FAILURE))
  assert.deepEqual([miss.runBefore, miss.run, miss.runCredits], [10, 5, 0])
  assert.equal(afterCheck(r, check(PILOTING, CRIT_FAILURE)).run, 2, 'a critical failure halves it too, and no more')
  assert.equal(afterCheck(r, check(PILOTING, FAILURE)).run, 1)
  assert.equal(afterCheck(r, check(PILOTING, FAILURE)).run, 0)
  assert.equal(afterCheck(r, check(PILOTING, FAILURE)).run, 0)
  // The share is of the check's credits as paid (its breadth and its bonus in them), rounded down.
  r[AT.run] = 3
  seal(r)
  assert.equal(afterCheck(r, check(PILOTING, CRIT_SUCCESS, 937)).runCredits, Math.floor(937 * 0.15))
  sound(r, 'run')
})

test('a hero point\'s reroll: a miss turned into a paying check gives the run back and counts as the paying check it is', () => {
  const r = fresh()
  put(r, 0, JOB.pay, 1)
  put(r, 1, JOB.practice, 1, PILOTING)
  put(r, 2, JOB.range, 1)
  r[AT.run] = 6
  seal(r)
  const miss = afterCheck(r, check(PILOTING, FAILURE))
  assert.deepEqual([miss.runBefore, miss.run], [6, 3])
  assert.deepEqual(board(r).map((j) => j.at), [0, 1, 0])
  const credits = r[AT.credits]
  const again = afterCheck(r, check(PILOTING, SUCCESS, 200, true), { paid: false, runBefore: miss.runBefore })
  assert.deepEqual([again.runBefore, again.run, again.runCredits], [6, 7, 60], 'the run as if the miss had not been, and its share on what the reroll paid')
  assert.equal(r[AT.credits], credits + 60)
  assert.deepEqual(board(r).map((j) => j.at), [1, 1, 1], 'a paying check now; not a second practice')
  // A success rerolled to a critical success: the run was counted already; its share is paid on the difference.
  const up = afterCheck(r, check(PILOTING, CRIT_SUCCESS, 300, true), { paid: true, runBefore: 6 })
  assert.deepEqual([up.run, up.runCredits], [7, 90])
  assert.deepEqual(board(r).map((j) => j.at), [1, 1, 1])
  // A reroll that stayed a miss changes nothing.
  const words = Array.from(r)
  const still = afterCheck(r, check(PILOTING, FAILURE, 0, true), { paid: false, runBefore: 6 })
  assert.deepEqual([still.run, still.runCredits, still.done.length, still.marks.length], [7, 0, 0, 0])
  assert.deepEqual(Array.from(r), words)
  sound(r, 'rerolled')
})

test('with the real dice: attempt, then afterCheck, then a reroll, and the record is one the store reads back', () => {
  const r = fresh(365)
  let last: Check | null = null, runBefore = 0
  for (let i = 0; i < 40; i++) {
    last = attempt(r, i % SKILL_COUNT)
    const n = afterCheck(r, last)
    runBefore = n.runBefore
    assert.ok(n.run >= 0 && n.run <= RUN_MAX)
    assert.equal(new Set(board(r).map((j) => j.kind)).size, JOB_SLOTS)
    sound(r, `check ${i}`)
    if (last.degree <= FAILURE && r[AT.hero] > 0) {
      const first = last
      last = reroll(r, first)
      afterCheck(r, last, { paid: first.degree >= SUCCESS, runBefore })
      sound(r, `reroll ${i}`)
    }
  }
  assert.ok(r[AT.jobsDone] > 0, 'forty checks across the skills finish jobs')
})

test('marks: reached at the lifetime counts, a bounty of so many payouts at the operator\'s level, once each', () => {
  assert.deepEqual([0, 9, 10, 24, 25, 799, 800, 5000].map(marksOf), [0, 0, 1, 1, 2, 6, 7, 7])
  assert.deepEqual([0, 9, 10, 24, 800, 5000, -4].map(toNextMark), [10, 1, 15, 1, 0, 0, 10])
  const r = fresh()
  put(r, 0, JOB.drive, 2)
  put(r, 1, JOB.walk, 2)
  put(r, 2, JOB.range, 2, 0, 1, 1 << OPTICS)
  r[AT.level] = 3
  r[AT.uses + OPTICS] = 9
  seal(r)
  r[AT.uses + OPTICS] = 10
  seal(r)
  const n = afterCheck(r, check(OPTICS, FAILURE))
  assert.deepEqual(n.marks, [{ skill: OPTICS, mark: 1, credits: 400 }], 'the tenth check, whatever it came to')
  assert.equal(r[AT.credits], 550)
  r[AT.uses + OPTICS] = 11
  seal(r)
  assert.deepEqual(afterCheck(r, check(OPTICS, SUCCESS, 400)).marks, [])
  // A reroll is not another check: no mark from it.
  r[AT.uses + OPTICS] = 25
  seal(r)
  assert.deepEqual(afterCheck(r, check(OPTICS, SUCCESS, 400, true), { paid: false, runBefore: 0 }).marks, [])
  assert.deepEqual(afterCheck(r, check(OPTICS, SUCCESS, 400)).marks, [{ skill: OPTICS, mark: 2, credits: 800 }])
  r[AT.uses + OPTICS] = 800
  seal(r)
  assert.deepEqual(afterCheck(r, check(OPTICS, SUCCESS, 400)).marks, [{ skill: OPTICS, mark: 7, credits: 8000 }])
  sound(r, 'marked')
})

test('what a job may ask: driving and walking always, another skill only once the operator has used it', () => {
  const r = fresh()
  assert.deepEqual(reachable(r), [PILOTING, COMMERCE])
  r[AT.uses + VOICE] = 1
  seal(r)
  assert.deepEqual(reachable(r), [PILOTING, VOICE, COMMERCE])
  // Hundreds of draws for an operator who has only driven and walked: never a skill they have not used, never more
  // skills than they can reach, always three kinds.
  const phone = fresh(99)
  const seen = new Set<number>(), sizes = new Set<number>()
  for (let i = 0; i < 600; i++) {
    const j = swapJob(phone, i % JOB_SLOTS)
    assert.ok(j)
    seen.add(j.kind)
    sizes.add(j.size)
    if (j.kind === JOB.practice) assert.ok(j.skill === PILOTING || j.skill === COMMERCE, `draw ${i}: skill ${j.skill}`)
    else assert.equal(j.skill, 0)
    if (j.kind === JOB.range) assert.equal(j.goal, 2, 'two skills are all this operator can reach')
    assert.equal(j.at, 0)
    assert.equal(new Set(board(phone).map((b) => b.kind)).size, JOB_SLOTS)
  }
  assert.equal(seen.size, JOB_KINDS, 'every kind comes up')
  assert.equal(sizes.size, JOB_SIZES, 'and every size')
  sound(phone, 'drawn')
  // With every skill used, a job over several skills may ask for the most.
  const all = fresh(99)
  for (let s = 0; s < SKILL_COUNT; s++) all[AT.uses + s] = 1
  seal(all)
  const goals = new Set<number>(), skills = new Set<number>()
  for (let i = 0; i < 600; i++) {
    const j = swapJob(all, i % JOB_SLOTS)
    assert.ok(j)
    if (j.kind === JOB.range) goals.add(j.goal)
    if (j.kind === JOB.practice) skills.add(j.skill)
  }
  assert.deepEqual([...goals].sort(), [2, 3, 4])
  assert.equal(skills.size, SKILL_COUNT)
})

test('the draw keeps the odds the game prints: half short, a third standard, a sixth long, and either open kind as often, by a finished job and by a swap alike', () => {
  assert.deepEqual([...SIZE_SIXTHS], [0, 0, 0, 1, 1, 2])
  assert.ok(Object.isFrozen(SIZE_SIXTHS))
  // 400 records, up to 30 draws each, every skill in reach (so no job over several skills is cut short for want of one).
  for (const how of ['swap', 'finish'] as const) {
    const sizes = [0, 0, 0]
    let draws = 0, lower = 0
    for (let seed = 1; seed <= 400; seed++) {
      const r = fresh(seed)
      for (let s = 0; s < SKILL_COUNT; s++) r[AT.uses + s] = 1
      seal(r)
      for (let i = 0; i < 30; i++) {
        const was = board(r)
        const open = [0, 1, 2, 3, 4].filter((k) => !was.some((j) => j.kind === k))
        // A job is finished here by its metres; a board with neither the drive nor the walk is swapped on, uncounted.
        const slot = how === 'swap' ? i % JOB_SLOTS : was.findIndex((j) => j.kind === JOB.drive || j.kind === JOB.walk)
        if (slot < 0) { swapJob(r, 0); continue }
        if (how === 'swap') swapJob(r, slot)
        else assert.equal(travel(r, was[slot].kind === JOB.drive ? DEED.drive : DEED.walk, 5000)?.done.length, 1)
        const j = board(r)[slot]
        assert.ok(open.includes(j.kind), 'never a kind that was on the board')
        assert.equal(open.length, 2)
        if (j.kind === open[0]) lower++
        sizes[j.size]++
        draws++
      }
    }
    const near = (n: number, share: number, what: string): void => assert.ok(Math.abs(n / draws - share) < 0.02, `${how}, ${what}: ${(n / draws).toFixed(3)} of ${draws}`)
    near(sizes[0], 1 / 2, 'short')
    near(sizes[1], 1 / 3, 'standard')
    near(sizes[2], 1 / 6, 'long')
    near(lower, 1 / 2, 'the first of the two open kinds')
  }
})

test('swapJob: another kind in that slot from zero, at no cost, and the same record always draws the same job', () => {
  const r = fresh(42)
  travel(r, DEED.walk, 200)
  const credits = r[AT.credits], done = r[AT.jobsDone]
  const was = board(r)
  const j = swapJob(r, 0)
  assert.ok(j)
  assert.ok(!was.map((b) => b.kind).includes(j.kind), 'a kind that was not on the board')
  assert.equal(j.at, 0)
  assert.deepEqual([board(r)[1], board(r)[2]], [was[1], was[2]])
  assert.deepEqual([r[AT.credits], r[AT.jobsDone], r[AT.jobsDrawn]], [credits, done, 4])
  assert.equal(swapJob(r, 3), null)
  assert.equal(swapJob(r, -1), null)
  assert.equal(swapJob(r, 0.5), null)
  sound(r, 'swapped')
  const a = fresh(42), b = fresh(42)
  for (let i = 0; i < 30; i++) assert.deepEqual(swapJob(a, i % 3), swapJob(b, i % 3))
  assert.deepEqual(Array.from(a), Array.from(b))
  const other = fresh(43)
  const mine: number[] = [], theirs: number[] = []
  for (let i = 0; i < 30; i++) { mine.push(a[AT.jobs + (i % 3)]); swapJob(a, i % 3); theirs.push(other[AT.jobs + (i % 3)]); swapJob(other, i % 3) }
  assert.notDeepEqual(mine, theirs, 'another seed, another board')
})

test('nothing overflows: credits stop at their cap, the counts at theirs, and the top level takes a job\'s XP', () => {
  const r = fresh()
  r[AT.credits] = CREDITS_MAX - 10
  r[AT.level] = MAX_LEVEL
  r[AT.xp] = XP_PER_LEVEL - 1
  r[AT.jobsDone] = 0x7fffffff
  r[AT.jobsDrawn] = 0x7fffffff
  seal(r)
  const n = travel(r, DEED.walk, 300)
  assert.ok(n)
  assert.equal(n.done[0].credits, TASK_PAYOUT[MAX_LEVEL])
  assert.deepEqual([r[AT.credits], r[AT.level], r[AT.xp], r[AT.jobsDone], r[AT.jobsDrawn]], [CREDITS_MAX, MAX_LEVEL, XP_PER_LEVEL - 1, 0x7fffffff, 0x7fffffff])
  assert.equal(jobOf(r, 0)?.at, 0)
  sound(r, 'capped')
})

test('nothing here reads a clock, a random source or the page, so the work waits for the operator and replays the same', async () => {
  const { readFileSync } = await import('node:fs')
  const src = readFileSync(new URL('./grind.ts', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '')
  assert.doesNotMatch(src, /\bDate\b|performance|setTimeout|setInterval|Math\.random|crypto|localStorage|document|window|navigator/)
})
