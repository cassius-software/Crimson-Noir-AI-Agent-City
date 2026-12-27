// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the work that repeats, as plain rules over the operator's own record
 * (progression.ts, words 43 to 51): the job board, the run and the marks. The board always holds three jobs of three
 * different kinds, each a count of something the operator does (metres driven or walked, checks that pay, checks in
 * one skill, different skills that pay) with a goal and a reward fixed and readable before the first step; a job
 * finished pays at once and another takes its place. The run counts the checks that paid in a row and adds a share
 * to each next one's credits; a miss halves it. A mark is reached at fixed lifetime counts of checks in one skill
 * and pays a bounty once. Everything here is a count of what was done. Nothing reads a clock, so nothing runs out,
 * nothing is taken away for being away, and there is no day to keep; nothing is staked and nothing is drawn against
 * a payment (docs/progression.md, "The work that repeats", gives the studies and the law this was shaped by).
 * The jobs are drawn from the record's own seed and its count of draws, so the same record always shows the same
 * next job. Pure: no clock, no storage, no DOM. All of it is this product's own, none of it from the licensed rules.
 * What breaks if it is removed? The operator still levels and earns by the check, but nothing counts between checks:
 * no job, no run, no marks, and the card and the HUD have no bar that fills as the city is driven and walked.
 */
import { SUCCESS, createRng } from './degrees.ts'
import { DEED } from './cityDeeds.ts'
import {
  AT, MAX_LEVEL, OPERATOR_SKILLS, SKILL_COUNT, TASK_PAYOUT, diceSeed, grant, popcount, seal,
  type Check, type LevelUp, type ProgressRecord,
} from './progression.ts'

// ---------------------------------------------------------------------------------------------------
// The numbers

/** Jobs on the board at once. */
export const JOB_SLOTS = 3
/** What a job counts. */
export const JOB = Object.freeze({ drive: 0, walk: 1, pay: 2, practice: 3, range: 4 } as const)
export type JobKind = (typeof JOB)[keyof typeof JOB]
export const JOB_KINDS = 5
/** A job's size: short, standard or long. */
export const JOB_SIZES = 3
export const JOB_SIZE_WORD: readonly string[] = Object.freeze(['short', 'standard', 'long'])
/**
 * The goal of each kind at each size: metres driven, metres walked or run, checks that pay, checks in one skill
 * (whatever they come to), and different skills that pay.
 */
export const JOB_GOAL: readonly (readonly number[])[] = Object.freeze([
  Object.freeze([1000, 2500, 5000]),
  Object.freeze([300, 700, 1500]),
  Object.freeze([3, 6, 12]),
  Object.freeze([2, 4, 8]),
  Object.freeze([2, 3, 4]),
])
/** What a job pays by size: the credits as a share, in 256ths, of one success's payout at the operator's level (1x, 2.5x, 6x), and XP. */
export const JOB_PAY_Q8: readonly number[] = Object.freeze([256, 640, 1536])
export const JOB_XP: readonly number[] = Object.freeze([40, 100, 240])
/** How often each size is drawn, in sixths: three short, two standard, one long (progress.ts prints it from this table). */
export const SIZE_SIXTHS: readonly number[] = Object.freeze([0, 0, 0, 1, 1, 2])
/** The skills any operator can earn in without a console (driving and walking): a job in one skill is always possible in these. */
const ALWAYS: readonly number[] = Object.freeze([OPERATOR_SKILLS.indexOf('piloting'), OPERATOR_SKILLS.indexOf('commerce')])
/** A new operator's first board, the same for everyone: a short walk, a short drive and three checks that pay. */
const FIRST_BOARD: readonly JobKind[] = Object.freeze([JOB.walk, JOB.drive, JOB.pay])

/** The longest run that still adds, and what each check of it adds to the next one's credits, in hundredths. */
export const RUN_MAX = 10
export const RUN_STEP_PCT = 5

/** Lifetime checks in one skill at which each mark is reached, and its bounty in successes' payouts at the operator's level. */
export const MARK_AT: readonly number[] = Object.freeze([10, 25, 50, 100, 200, 400, 800])
export const MARK_PAY: readonly number[] = Object.freeze([1, 2, 3, 5, 8, 12, 20])
export const MARK_NUMERAL: readonly string[] = Object.freeze(['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'])

/** The salt that gives the board's draws their own stream, apart from the dice and the surprises. */
const JOB_SALT = 0x2b7e1516

const clampInt = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v)
const payoutAt = (rec: ProgressRecord): number => TASK_PAYOUT[clampInt(rec[AT.level], 0, MAX_LEVEL)]
const counted = (n: number): number => (n >= 0x7fffffff ? 0x7fffffff : n + 1)

// ---------------------------------------------------------------------------------------------------
// A job as the record holds it

/** One job on the board. */
export interface Job {
  readonly slot: number
  readonly kind: JobKind
  readonly size: number
  /** The skill a practice job is in; 0 and unused for every other kind. */
  readonly skill: number
  readonly goal: number
  /** How far along it is, 0 to goal. */
  readonly at: number
  /** A range job's skills that paid so far, one bit each; 0 for every other kind. */
  readonly mask: number
}

/** A job's word: its kind plus one in bits 0-3 (0 is an empty slot), its size in 4-5, a skill in 6-8, a range job's skills in 9-16. */
const pack = (kind: number, size: number, skill: number, mask: number): number => (kind + 1) | (size << 4) | (skill << 6) | (mask << 9)

/** The job in `slot`, or null when the slot is empty or its words are not a job this build knows. */
export function jobOf(rec: ProgressRecord, slot: number): Job | null {
  if (!(Number.isInteger(slot) && slot >= 0 && slot < JOB_SLOTS)) return null
  const w = rec[AT.jobs + slot], at = rec[AT.jobAt + slot]
  if (w <= 0 || w >= 1 << 17) return null
  const kind = (w & 15) - 1, size = (w >> 4) & 3, skill = (w >> 6) & 7, mask = (w >> 9) & 0xff
  if (kind < 0 || kind >= JOB_KINDS || size >= JOB_SIZES) return null
  const goal = JOB_GOAL[kind][size]
  if (at < 0 || at > goal) return null
  if (kind === JOB.range ? popcount(mask) !== at : mask !== 0) return null
  if (kind !== JOB.practice && skill !== 0) return null
  return Object.freeze({ slot, kind: kind as JobKind, size, skill, goal, at, mask })
}

/** The board: the job in each slot (null for a slot not drawn yet; settleBoard leaves none). */
export function boardOf(rec: ProgressRecord): (Job | null)[] {
  const out: (Job | null)[] = []
  for (let i = 0; i < JOB_SLOTS; i++) out.push(jobOf(rec, i))
  return out
}

/** What finishing a job of `size` pays an operator at `level`. */
export function jobReward(size: number, level: number): { credits: number; xp: number } {
  const s = clampInt(size | 0, 0, JOB_SIZES - 1)
  return { credits: Math.floor((TASK_PAYOUT[clampInt(level | 0, 0, MAX_LEVEL)] * JOB_PAY_Q8[s]) / 256), xp: JOB_XP[s] }
}

/** The skills a job may ask of this operator: driving's and walking's always, and any other they have made a check in. */
export function reachable(rec: ProgressRecord): number[] {
  const out: number[] = []
  for (let s = 0; s < SKILL_COUNT; s++) if (ALWAYS.includes(s) || rec[AT.uses + s] > 0) out.push(s)
  return out
}

/**
 * Draws the next job into `slot`, of a kind not in `taken`: the first three draws of a record are the first board,
 * and every later one comes from the record's seed and its count of draws. A job in one skill names a skill the
 * operator can reach, and a job over several skills never asks for more than they can.
 */
function draw(rec: ProgressRecord, slot: number, taken: readonly number[]): void {
  const position = rec[AT.jobsDrawn]
  rec[AT.jobsDrawn] = counted(position)
  const rng = createRng(diceSeed(rec[AT.seed] ^ JOB_SALT, position))
  // The three numbers are drawn every time, so a job's kind never moves the size or the skill of a later one.
  const a = rng(), b = rng(), c = rng()
  const open: number[] = []
  for (let k = 0; k < JOB_KINDS; k++) if (!taken.includes(k)) open.push(k)
  const first = position < FIRST_BOARD.length && !taken.includes(FIRST_BOARD[position])
  const kind = first ? FIRST_BOARD[position] : open[Math.min(open.length - 1, Math.floor(a * open.length))]
  let size = first ? 0 : SIZE_SIXTHS[Math.min(SIZE_SIXTHS.length - 1, Math.floor(b * SIZE_SIXTHS.length))]
  const can = reachable(rec)
  if (kind === JOB.range) while (size > 0 && JOB_GOAL[JOB.range][size] > can.length) size--
  const skill = kind === JOB.practice ? can[Math.min(can.length - 1, Math.floor(c * can.length))] : 0
  rec[AT.jobs + slot] = pack(kind, size, skill, 0)
  rec[AT.jobAt + slot] = 0
}

/**
 * Makes the board whole: every slot a job this build knows, no two of one kind, and the run within its range. A new
 * record, one written before there were jobs, or one whose words a newer build wrote differently is given jobs here;
 * what is sound is left as it is. Seals when it changed anything, and says whether it did.
 */
export function settleBoard(rec: ProgressRecord): boolean {
  let changed = false
  const run = rec[AT.run]
  if (!(run >= 0 && run <= RUN_MAX)) { rec[AT.run] = clampInt(run | 0, 0, RUN_MAX); changed = true }
  if (rec[AT.jobsDone] < 0) { rec[AT.jobsDone] = 0; changed = true }
  if (rec[AT.jobsDrawn] < 0) { rec[AT.jobsDrawn] = 0; changed = true }
  const kinds: number[] = []
  const redo: number[] = []
  for (let i = 0; i < JOB_SLOTS; i++) {
    const j = jobOf(rec, i)
    if (j && !kinds.includes(j.kind)) kinds.push(j.kind)
    else redo.push(i)
  }
  for (const i of redo) {
    draw(rec, i, kinds)
    kinds.push((rec[AT.jobs + i] & 15) - 1)
    changed = true
  }
  if (changed) seal(rec)
  return changed
}

// ---------------------------------------------------------------------------------------------------
// What happened

/** A job finished: what it was and what it paid. */
export interface JobDone {
  readonly kind: JobKind
  readonly size: number
  readonly skill: number
  readonly goal: number
  readonly credits: number
  readonly xp: number
}

/** A mark reached: in which skill, which mark (1 for I), and its bounty. */
export interface MarkUp {
  readonly skill: number
  readonly mark: number
  readonly credits: number
}

/** What one step of the work came to, for whoever shows or sounds it. */
export interface GrindNews {
  /** The jobs this step finished, in the board's order. */
  readonly done: readonly JobDone[]
  /** The marks it reached. */
  readonly marks: readonly MarkUp[]
  /** The run before this step and after it, and what the run added to this check's credits (0 for a step that was no paying check). */
  readonly runBefore: number
  readonly run: number
  readonly runCredits: number
  /** Levels the jobs' XP brought. */
  readonly levels: readonly LevelUp[]
  /** The slots whose count this step moved, as bits (bit 0 the first job), one it finished included. */
  readonly moved: number
}

/** How many marks `uses` lifetime checks in a skill have reached (0 to MARK_AT.length). */
export function marksOf(uses: number): number {
  let k = 0
  for (const at of MARK_AT) if (uses >= at) k++
  return k
}

/** Checks in a skill until its next mark, or 0 when every mark is reached. */
export function toNextMark(uses: number): number {
  const k = marksOf(uses)
  return k >= MARK_AT.length ? 0 : MARK_AT[k] - Math.max(0, uses)
}

/** What a run of `run` paying checks adds to the next one's credits, in hundredths. */
export const runAdds = (run: number): number => clampInt(run | 0, 0, RUN_MAX) * RUN_STEP_PCT

/**
 * Pays every job on the board that has reached its goal, in the board's order, and draws another into its slot (of a
 * kind neither on the board nor the one just finished). The caller seals (grant does, whenever a job paid).
 */
function finish(rec: ProgressRecord, done: JobDone[], levels: LevelUp[]): void {
  for (let i = 0; i < JOB_SLOTS; i++) {
    const j = jobOf(rec, i)
    if (!j || j.at < j.goal) continue
    const reward = jobReward(j.size, rec[AT.level])
    rec[AT.jobsDone] = counted(rec[AT.jobsDone])
    const taken: number[] = [j.kind]
    for (let o = 0; o < JOB_SLOTS; o++) if (o !== i) { const other = jobOf(rec, o); if (other) taken.push(other.kind) }
    draw(rec, i, taken)
    levels.push(...grant(rec, reward.xp, reward.credits))
    done.push(Object.freeze({ kind: j.kind, size: j.size, skill: j.skill, goal: j.goal, credits: reward.credits, xp: reward.xp }))
  }
}

const news = (done: JobDone[], marks: MarkUp[], runBefore: number, run: number, runCredits: number, levels: LevelUp[], moved: number): GrindNews =>
  Object.freeze({ done: Object.freeze(done), marks: Object.freeze(marks), runBefore, run, runCredits, levels: Object.freeze(levels), moved })

/**
 * `metres` more driven (`deed` DEED.drive) or walked (DEED.walk) by the operator's own hands or feet: every job that
 * counts them moves, and one that reaches its goal pays. Whole metres only (the caller keeps the fraction); null,
 * with nothing changed, when no job on the board counts that deed or `metres` is not a positive whole number.
 */
export function travel(rec: ProgressRecord, deed: number, metres: number): GrindNews | null {
  if (!(Number.isInteger(metres) && metres > 0)) return null
  const kind = deed === DEED.drive ? JOB.drive : deed === DEED.walk ? JOB.walk : -1
  let moved = 0
  for (let i = 0; i < JOB_SLOTS; i++) {
    const j = jobOf(rec, i)
    if (!j || j.kind !== kind || j.at >= j.goal) continue
    rec[AT.jobAt + i] = Math.min(j.goal, j.at + metres)
    moved |= 1 << i
  }
  if (moved === 0) return null
  const done: JobDone[] = [], levels: LevelUp[] = []
  finish(rec, done, levels)
  seal(rec)
  return news(done, [], rec[AT.run], rec[AT.run], 0, levels, moved)
}

/** A check's first roll, kept by whoever may reroll it: whether it paid, and the run it was made on. */
export interface FirstRoll {
  readonly paid: boolean
  readonly runBefore: number
}

/** A range job counts skill `s` once; a pay job counts the check. */
function countPaid(rec: ProgressRecord, s: number): void {
  for (let i = 0; i < JOB_SLOTS; i++) {
    const j = jobOf(rec, i)
    if (!j || j.at >= j.goal) continue
    if (j.kind === JOB.pay) rec[AT.jobAt + i] = j.at + 1
    else if (j.kind === JOB.range && (j.mask & (1 << s)) === 0) {
      rec[AT.jobs + i] = pack(j.kind, j.size, 0, j.mask | (1 << s))
      rec[AT.jobAt + i] = j.at + 1
    }
  }
}

/**
 * The work's share of a check just made (progression.ts attempt, or reroll with the `first` roll it replaces), once
 * for each. A check that paid adds the run's share to its credits and lengthens the run; a miss halves it. The jobs
 * that count it move (one in its skill for any result; the paying ones for a check that paid), a mark reached by its
 * skill's lifetime count pays its bounty, and a job at its goal pays and is replaced. A reroll that climbs from a miss
 * to a paying check gives the run back as if the miss had not been, pays the run's share on what the reroll added,
 * and counts as the paying check it now is; it is not a second check for a job in its skill or for a mark.
 */
export function afterCheck(rec: ProgressRecord, c: Check, first: FirstRoll | null = null): GrindNews {
  const paid = c.degree >= SUCCESS
  const done: JobDone[] = [], marks: MarkUp[] = [], levels: LevelUp[] = []
  const held = clampInt(rec[AT.run] | 0, 0, RUN_MAX)
  const was = [rec[AT.jobAt], rec[AT.jobAt + 1], rec[AT.jobAt + 2]]
  let runBefore = held, runCredits = 0
  if (c.reroll) {
    runBefore = first ? clampInt(first.runBefore | 0, 0, RUN_MAX) : held
    if (paid) {
      runCredits = Math.floor((c.credits * runAdds(runBefore)) / 100)
      if (first && !first.paid) {
        rec[AT.run] = Math.min(RUN_MAX, runBefore + 1)
        countPaid(rec, c.skill)
      }
    }
  } else {
    if (paid) {
      runCredits = Math.floor((c.credits * runAdds(held)) / 100)
      rec[AT.run] = Math.min(RUN_MAX, held + 1)
      countPaid(rec, c.skill)
    } else {
      rec[AT.run] = held >> 1
    }
    for (let i = 0; i < JOB_SLOTS; i++) {
      const j = jobOf(rec, i)
      if (j && j.kind === JOB.practice && j.skill === c.skill && j.at < j.goal) rec[AT.jobAt + i] = j.at + 1
    }
    const k = MARK_AT.indexOf(rec[AT.uses + c.skill])
    if (k >= 0) marks.push(Object.freeze({ skill: c.skill, mark: k + 1, credits: payoutAt(rec) * MARK_PAY[k] }))
  }
  let extra = runCredits
  for (const m of marks) extra += m.credits
  if (extra > 0) grant(rec, 0, extra)
  let moved = 0
  for (let i = 0; i < JOB_SLOTS; i++) if (rec[AT.jobAt + i] !== was[i]) moved |= 1 << i
  finish(rec, done, levels)
  seal(rec)
  return news(done, marks, runBefore, rec[AT.run], runCredits, levels, moved)
}

/**
 * Swaps the job in `slot` for another, of a kind not on the board now (so never the same kind again): the choice of
 * what to work at is the operator's, and it costs nothing but that job's own count, which starts again from zero.
 * Returns the new job, or null for no such slot.
 */
export function swapJob(rec: ProgressRecord, slot: number): Job | null {
  if (!(Number.isInteger(slot) && slot >= 0 && slot < JOB_SLOTS)) return null
  settleBoard(rec)
  const taken: number[] = []
  for (let i = 0; i < JOB_SLOTS; i++) { const j = jobOf(rec, i); if (j) taken.push(j.kind) }
  draw(rec, slot, taken)
  seal(rec)
  return jobOf(rec, slot)
}
