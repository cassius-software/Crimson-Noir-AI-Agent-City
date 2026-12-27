// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the page's keeper of the operator's progression: the one record
 * (02_Define_The_Rules/progression.ts), loaded at start and saved after every change
 * (05_Observe_Environment/progressStore.ts), the round clock (three actions and a reaction every six seconds), each
 * skill's rest (a skill earns again a minute after its last check), the last check (a hero point may reroll it), and
 * whoever listens for a check (the console, the chime and the pad's pulse). It also decides which console commands
 * earn a check, in which skill, which of the recruiter's events earn one (someone arriving, a spoken request
 * understood), and writes the words: the console's `progress` text and the HUD's progress chip, finished here so the
 * HUD imports nothing of the keeper. The wardrobe and the properties buy through `buy`, which debits the credits and
 * sets the unlock in the same record and the same save. It keeps a rest at home (the home card's Rest), and its words.
 * It hands each check the lines a find can turn up (what the shops sell, finds.ts) and writes a surprise's words: the
 * bonus on the chip, the toast for a windfall or a find, the odds in `progress table`. And it writes the progress
 * card's every line (cardOf), so the card needs no console and a test can read it whole. And it keeps the work that
 * repeats (02_Define_The_Rules/grind.ts): every check goes on to the jobs, the run and the marks, the metres the
 * engine audits as the operator's own move the jobs that count them, and what a job, a run or a mark came to is
 * handed to the listeners beside the check and written here in words for the console, the HUD and the card. The city
 * open in two tabs has one record between them: what the other tab saved is taken up before this one changes it.
 * What breaks if it is removed? Nothing earns XP or credits, `progress` and the HUD have nothing to show, and nothing
 * can be bought.
 */
import { CRIT_FAILURE, CRIT_SUCCESS, FAILURE, RANKS, SUCCESS } from '../02_Define_The_Rules/degrees.ts'
import {
  ACTIONS_PER_ROUND, AT, ATTRIBUTE_SHORT, ATTRIBUTES, BONUS, BONUS_CHANCE, BONUS_SURE_AFTER, BONUS_TIMES, BONUS_WORD, BREADTH_Q8, COMFORT_STEPS,
  CYCLE_CHECKS, DC_BY_LEVEL, EASY, FIND_CHANCE, FIND_REACH, GUARD_AFTER, HERO_MAX, ITEM_BONUS_LEVELS, LEVEL_TREASURE, LUCK_IN, MAX_LEVEL,
  OPERATOR_SKILLS, PURCHASE, REST_CHECKS, REWARD, ROUND_MS, SKILL_ATTRIBUTE, SKILL_COUNT, SKILL_DOES, SKILL_REST_MS, SKILL_TITLE, TASK_PAYOUT,
  WINDFALL_CHANCE, XP_PER_LEVEL, actionsLeft, attempt, buy as buyIn, canBuy as canBuyIn, dcOf, homeRest as homeRestIn, itemBonusOf, modifierOf,
  newRecord, newRound, owns as ownsIn, popcount, preparedLeft, reactionLeft, reroll as rerollIn, resolveCap, restBonus, skillIndex,
  spend as spendIn, spendAction, spendResolve as spendResolveIn, startSession, sureBonusIn, train as trainIn, whyNoIncrease, whyNoReroll as whyNoRerollIn,
  whyNoRest, wordsOf,
  type Check, type FindLine, type Found, type OperatorSkill, type ProgressRecord, type PurchaseResult, type UnlockSpace,
} from '../02_Define_The_Rules/progression.ts'
import { DEED, DEED_METRES, DEED_STEP_MAX_M } from '../02_Define_The_Rules/cityDeeds.ts'
import {
  JOB, JOB_GOAL, JOB_PAY_Q8, JOB_SIZE_WORD, JOB_SLOTS, JOB_XP, MARK_AT, MARK_NUMERAL, MARK_PAY, RUN_MAX, RUN_STEP_PCT, SIZE_SIXTHS, afterCheck, boardOf, jobOf,
  jobReward, marksOf, runAdds, settleBoard, swapJob, toNextMark, travel as travelIn,
  type FirstRoll, type GrindNews, type Job, type JobDone,
} from '../02_Define_The_Rules/grind.ts'
import { PROGRESS_KEY, clearSetAside, loadProgress, saveProgress, storedText } from '../05_Observe_Environment/progressStore.ts'
import type { ProfileStore } from '../05_Observe_Environment/profile.ts'
import type { HudProgress } from '../05_Observe_Environment/telemetry.ts'
import type { RecruitEvents } from '../08_Swarm/recruitment.ts'
import { SHOP_FINDS } from './finds.ts'

const COMPUTERS = 0, ROBOTICS = 2, SECURITY = 3, SWARM = 4, VOICE = 5, OPTICS = 6, COMMERCE = 7

export interface ProgressOptions {
  /** Where the record is kept: localStorage when absent, nowhere with null (a test, or a page that cannot keep one). */
  readonly store?: ProfileStore | null
  /** The dice's seed for a new operator. */
  readonly seed?: () => number
  /** The clock rounds and rests are measured on, ms. */
  readonly now?: () => number
  /** The lines a find can turn up (the page gives what the shops sell, finds.ts); with none, a find is a purse of credits. */
  readonly finds?: readonly FindLine[]
}

/** The keeper. Every method that changes the record saves it and tells the listeners. */
export interface Progress {
  /** The live record (read it; change it only through these methods). */
  readonly record: ProgressRecord
  /**
   * A check in `skill` for something the operator just did: spends an action (the reaction with `reaction`), rolls,
   * pays and saves. Null, with nothing spent, while the skill rests or no action (or reaction) is left this round.
   */
  earn(skill: number | OperatorSkill, reaction?: boolean): Check | null
  /** A hero point spent to reroll the last check. Throws why not. */
  reroll(): Check
  /** Spends a skill increase on `skill`; the rank it reached. Throws why not. */
  train(skill: number | OperatorSkill): string
  /** The purchase gate (progression.ts buy): credits and unlock in one record, one save. */
  buy(space: UnlockSpace, index: number, levelReq: number, price: number): PurchaseResult
  canBuy(space: UnlockSpace, index: number, levelReq: number, price: number): PurchaseResult
  owns(space: UnlockSpace, index: number): boolean
  /** Spends credits on something that is not an unlock; false when there are not enough. */
  spend(price: number): boolean
  /** Spends resolve; false when there is not that much. */
  spendResolve(n: number): boolean
  /**
   * A rest at home with item bonus `bonus` (progression.ts homeRest): saved and told, the round clock started again
   * with the full round. Throws why not; the hero points it gave.
   */
  restAtHome(bonus: number): number
  /**
   * Metres the operator's own hands drove (`deed` DEED.drive) or their own feet walked (DEED.walk), a step at a time
   * as the engine audits them: the jobs that count them move (grind.ts travel). The record takes them in whole
   * stretches of TRAVEL_STEP_M, so a long drive saves about once a second and not at every step; a stretch no job on
   * the board counts is not kept for a later one.
   */
  travel(deed: number, metres: number): void
  /** Swaps the job in `slot` (0 to JOB_SLOTS - 1) for another kind, counted from zero (grind.ts swapJob). Throws for no such slot. */
  swap(slot: number): Job
  /** What the work came to at the last check or its reroll (the run's share, jobs done, marks reached), or null before one. */
  news(): GrindNews | null
  /**
   * How many checks in a row have moved none of the three jobs, on this visit (stillAfter): counted from zero again
   * when a job moves or is swapped, and when another tab's record is taken up.
   */
  still(): number
  /** The last check made (or rerolled), or null. */
  last(): Check | null
  /** How long until `skill` earns again, ms (0 when it may now). */
  restFor(skill: number): number
  /**
   * Runs the round clock, as earn does: a new round (three actions and the reaction) once ROUND_MS has passed since
   * this one began. Returns ms to the next. Neither saved nor told, because a new session starts with a full round
   * anyway; the HUD and the console's `progress` call it so their pips refill without waiting for the next check.
   */
  round(): number
  /**
   * Calls `fn` after every change, with the check when a check made it, and with what the work came to when the
   * change was a check, a reroll or a stretch that moved a job (null for any other change); returns the unsubscribe.
   */
  subscribe(fn: (check: Check | null, news: GrindNews | null) => void): () => void
  /**
   * Takes up what another tab of the city has saved since this keeper last read or wrote, and tells the listeners;
   * whether there was anything. Every method that changes the record does this first, so nothing earned or bought in
   * one tab is written over by another; followTabs does it as soon as the other tab saves, so both show one standing.
   */
  catchUp(): boolean
  /** A new operator: everything earned and bought is gone, and so is any older record that was set aside. */
  reset(): void
  /** Why the stored record was set aside when the page started (it failed its checks), or null (also after a reset). */
  setAside(): string | null
}

const seedNow = (): number => {
  try {
    const a = new Uint32Array(1)
    globalThis.crypto.getRandomValues(a)
    return a[0] | 0
  } catch {
    return Date.now() | 0
  }
}
const clock = (): number => (typeof performance === 'undefined' ? Date.now() : performance.now())

/** Metres of the operator's own travel the record takes at a time (Progress.travel). */
export const TRAVEL_STEP_M = 25

/** The keeper over a stored record (or a new one), with a new session started (one hero point at least, a full round). */
export function createProgress(opts: ProgressOptions = {}): Progress {
  const store = opts.store
  const now = opts.now ?? clock
  const loaded = store === null ? { record: null } : loadProgress(store)
  const record = loaded.record ?? newRecord((opts.seed ?? seedNow)())
  startSession(record)
  // The board made whole: a new operator's first three jobs, or a record from before there were any (grind.ts).
  settleBoard(record)
  let why = loaded.record === null && 'why' in loaded ? (loaded.why ?? null) : null
  const listeners = new Set<(check: Check | null, news: GrindNews | null) => void>()
  const rested = new Float64Array(SKILL_COUNT).fill(-Infinity)
  /** The operator's own metres not yet a whole stretch, by deed (cityDeeds.ts DEED). */
  const pending = new Float64Array(2)
  let roundStart = now()
  let last: Check | null = null
  /** The last check's first roll (a reroll gives the run back by it), and what the work came to at the last check. */
  let first: FirstRoll | null = null
  let work: GrindNews | null = null
  /** Progress.still. */
  let still = 0
  /** The stored text this keeper last read or wrote: any other text there was saved by another tab, since. */
  let kept = store === null ? null : storedText(store)
  const tell = (check: Check | null, news: GrindNews | null): void => {
    for (const fn of [...listeners]) {
      try { fn(check, news) } catch { /* a listener's failure is its own */ }
    }
  }
  const changed = (check: Check | null, news: GrindNews | null = null): void => {
    still = stillAfter(still, check, news)
    if (store !== null) {
      saveProgress(record, store)
      kept = storedText(store)
    }
    tell(check, news)
  }
  /**
   * Progress.catchUp. A record of this same operator with fewer checks than this one has comes from a page that could
   * not do this (a tab still open on an older build) and wrote over ours: it is left alone, and this keeper's next
   * save stands. The last check, and what the work came to at it, were made on a record that has moved on since: they
   * are let go, so a hero point is never spent on them.
   */
  const catchUp = (): boolean => {
    if (store === null) return false
    const text = storedText(store)
    if (text === null || text === kept) return false
    const theirs = loadProgress(store).record
    kept = storedText(store)
    if (!theirs || (theirs[AT.seed] === record[AT.seed] && theirs[AT.checks] < record[AT.checks])) return false
    record.set(theirs)
    settleBoard(record)
    last = null
    first = null
    work = null
    still = 0
    tell(null, null)
    return true
  }
  const index = (skill: number | OperatorSkill): number => {
    const s = typeof skill === 'number' ? skill : skillIndex(skill)
    if (!(Number.isInteger(s) && s >= 0 && s < SKILL_COUNT)) throw new RangeError(`no skill '${String(skill)}': ${OPERATOR_SKILLS.join(', ')}`)
    return s
  }
  const tick = (): void => {
    const t = now()
    if (t - roundStart >= ROUND_MS) {
      roundStart = t
      newRound(record)
    }
  }
  return Object.freeze({
    record,
    earn(skill: number | OperatorSkill, reaction = false): Check | null {
      const s = index(skill)
      catchUp()
      tick()
      const t = now()
      if (t - rested[s] < SKILL_REST_MS) return null
      if (!spendAction(record, reaction)) return null
      rested[s] = t
      last = attempt(record, s, opts.finds)
      work = afterCheck(record, last)
      first = { paid: last.degree >= SUCCESS, runBefore: work.runBefore }
      changed(last, work)
      return last
    },
    reroll(): Check {
      catchUp()
      if (!last) throw new Error('no check to reroll yet')
      last = rerollIn(record, last)
      work = afterCheck(record, last, first)
      changed(last, work)
      return last
    },
    train(skill: number | OperatorSkill): string {
      catchUp()
      const rank = trainIn(record, index(skill))
      changed(null)
      return rank
    },
    buy(space: UnlockSpace, i: number, levelReq: number, price: number): PurchaseResult {
      catchUp()
      const r = buyIn(record, space, i, levelReq, price)
      if (r === PURCHASE.bought) changed(null)
      return r
    },
    canBuy: (space: UnlockSpace, i: number, levelReq: number, price: number): PurchaseResult => canBuyIn(record, space, i, levelReq, price),
    owns: (space: UnlockSpace, i: number): boolean => ownsIn(record, space, i),
    spend(price: number): boolean {
      catchUp()
      const ok = spendIn(record, price)
      if (ok) changed(null)
      return ok
    },
    spendResolve(n: number): boolean {
      catchUp()
      const ok = spendResolveIn(record, n)
      if (ok) changed(null)
      return ok
    },
    restAtHome(bonus: number): number {
      catchUp()
      const n = homeRestIn(record, bonus)
      roundStart = now()
      changed(null)
      return n
    },
    travel(deed: number, metres: number): void {
      if (!(deed === DEED.drive || deed === DEED.walk) || !(metres > 0 && metres <= DEED_STEP_MAX_M)) return
      pending[deed] += metres
      if (pending[deed] < TRAVEL_STEP_M) return
      const whole = Math.floor(pending[deed])
      pending[deed] -= whole
      catchUp()
      const moved = travelIn(record, deed, whole)
      if (moved) changed(null, moved)
    },
    swap(slot: number): Job {
      catchUp()
      const job = swapJob(record, slot)
      if (!job) throw new RangeError(`no job ${Number.isInteger(slot) ? slot + 1 : String(slot)}: the board has ${JOB_SLOTS}, numbered from 1`)
      still = 0
      changed(null)
      return job
    },
    news: (): GrindNews | null => work,
    still: (): number => still,
    last: (): Check | null => last,
    restFor: (s: number): number => Math.max(0, SKILL_REST_MS - (now() - rested[index(s)])),
    round(): number {
      tick()
      return Math.min(ROUND_MS, Math.max(0, ROUND_MS - (now() - roundStart)))
    },
    subscribe(fn: (check: Check | null, news: GrindNews | null) => void): () => void {
      listeners.add(fn)
      return () => { listeners.delete(fn) }
    },
    catchUp,
    reset(): void {
      newRecord(seedNow(), record)
      settleBoard(record)
      rested.fill(-Infinity)
      pending.fill(0)
      last = null
      first = null
      work = null
      still = 0
      why = null
      roundStart = now()
      if (store !== null) clearSetAside(store)
      changed(null)
    },
    setAside: (): string | null => why,
  })
}

/** All followTabs needs of a page: its window, and its document where there is one (node has neither). */
export interface TabHost {
  addEventListener?(type: string, fn: (e: Event) => void): void
  removeEventListener?(type: string, fn: (e: Event) => void): void
  readonly document?: Pick<EventTarget, 'addEventListener' | 'removeEventListener'> & { readonly visibilityState?: string }
}

/**
 * Keeps keeper `p` level with the city's other tabs in this browser: a browser tells every other page of a site when
 * one of them saves (the window's `storage` event), and a tab that comes back into view looks once more, because a
 * page the browser had put to sleep heard nothing meanwhile. Returns the unsubscribe.
 */
export function followTabs(p: Pick<Progress, 'catchUp'>, host: TabHost): () => void {
  const saved = (e: Event): void => { if ((e as StorageEvent).key === PROGRESS_KEY) p.catchUp() }
  const seen = (): void => { if (host.document?.visibilityState === 'visible') p.catchUp() }
  host.addEventListener?.('storage', saved)
  host.document?.addEventListener('visibilitychange', seen)
  return () => {
    host.removeEventListener?.('storage', saved)
    host.document?.removeEventListener('visibilitychange', seen)
  }
}

let page: Progress | null = null
/**
 * The page's one keeper, made on first use over this browser's storage (the console, the wardrobe and the properties
 * share it), and kept level with the city's other tabs for as long as the page is open.
 */
export function pageProgress(): Progress {
  if (page === null) {
    page = createProgress({ finds: SHOP_FINDS })
    followTabs(page, globalThis as TabHost)
  }
  return page
}

// ---------------------------------------------------------------------------------------------------
// What the recruiter's events earn

/**
 * All earnFromRecruiter needs of the recruiter (08_Swarm/recruitment.ts Recruiter): its events. Typed this narrowly so
 * this file never loads the recruiter, the skills or the city to earn from them.
 */
export type RecruitFeed = Pick<EventTarget, 'addEventListener' | 'removeEventListener'>

/** Someone recruited reached the operator (once per recruit, however they were asked), and a spoken request understood. */
const ARRIVED = 'active' satisfies keyof RecruitEvents
const UNDERSTOOD = 'understood' satisfies keyof RecruitEvents

/**
 * Earns from what the recruiter says happened: Swarm command when someone recruited arrives, spent from the reaction
 * because the city chose the moment and the round's actions stay the operator's, and Acoustics and voice when a spoken
 * request is understood. The keeper's rests and rounds still decide, so an event while the skill rests earns nothing.
 * Returns the unsubscribe.
 */
export function earnFromRecruiter(p: Progress, feed: RecruitFeed): () => void {
  const arrived = (): void => { p.earn('swarm', true) }
  const understood = (): void => { p.earn('voice') }
  feed.addEventListener(ARRIVED, arrived)
  feed.addEventListener(UNDERSTOOD, understood)
  return () => {
    feed.removeEventListener(ARRIVED, arrived)
    feed.removeEventListener(UNDERSTOOD, understood)
  }
}

// ---------------------------------------------------------------------------------------------------
// Which console commands earn a check

/** A prompt or a line said for a skill (`ask rust: …`, `say design,audio: …`): the skill list, then a colon. */
const SKILLED = /^[^\s:,]+(?:,[^\s:,]+)*:/

/**
 * The skill a console command earns a check in when it ran without an error, or -1 for none. Reading the city
 * (status, help, a list, a dry plan) earns nothing; doing something in it does. `args` as the console parsed them:
 * the rest of the line in one piece for the commands that take it raw (noir, r0, run, ask, say, swarm, sloane).
 * `sh` is a line the console's shell ran (terminal/os/), given whole: it earns when it puts programs together (a
 * pipe, a redirection, a list, a loop, a condition), not when it runs one program or reads one file.
 */
export function commandSkill(name: string, args: readonly string[]): number {
  const head = (args[0] ?? '').trim().split(/\s+/)[0].toLowerCase()
  const any = args.length > 0 && head !== ''
  switch (name) {
    case 'noir':
    case 'r0': return any && head !== 'reset' && head !== 'words' && head !== 'asm' ? COMPUTERS : -1
    case 'run': return any ? COMPUTERS : -1
    case 'sh': return /[|;&<>]|^\s*(?:for|while|until|if)\s/.test(args[0] ?? '') ? COMPUTERS : -1
    case 'robot': return ['spawn', 'urdf', 'demo', 'set', 'arm', 'calibrate', 'mode'].includes(head) ? ROBOTICS : -1
    case 'harness': return head === 'run' ? SECURITY : -1
    case 'act': return head === 'ok' ? SWARM : head === 'gate' || (head === 'log' && args[1] === 'verify') ? SECURITY : -1
    case 'swarm': return head === 'run' ? SWARM : head === 'audit' && /\sverify\b/.test(args[0] ?? '') ? SECURITY : -1
    // Asking for a skill earns nothing here: the arrival earns Swarm command, once for every way of recruiting, and a
    // spoken request understood earns Acoustics and voice (earnFromRecruiter), so opening the microphone does not.
    case 'recruit': return head === 'rally' ? SWARM : -1
    case 'ask': return SKILLED.test((args[0] ?? '').trim()) ? SWARM : -1
    case 'ping': return any && head !== 'clear' ? SWARM : -1
    case 'say': return SKILLED.test((args[0] ?? '').trim()) ? VOICE : -1
    case 'sloane': return head === 'say' ? VOICE : -1
    case 'rain':
    case 'ghost':
    case 'time': return any ? OPTICS : -1
    case 'xr': return head === 'vr' || head === 'ar' ? OPTICS : -1
    case 'record': return head === 'start' ? OPTICS : -1
    case 'look': return any && head !== 'show' ? COMMERCE : -1
    case 'car': return any && head !== 'show' && head !== 'parts' && head !== 'style' ? COMMERCE : -1
    default: return -1
  }
}

// ---------------------------------------------------------------------------------------------------
// The console's text

/** Thousands with commas (the same on every machine, unlike a locale's). */
export const grouped = (n: number): string => String(Math.trunc(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
const signed = (n: number): string => (n < 0 ? `-${-n}` : `+${n}`)
const counted = (n: number, one: string, many = `${one}s`): string => `${grouped(n)} ${n === 1 ? one : many}`
const times = (q8: number): string => `x${(q8 / 256).toFixed(2).replace(/0$/, '')}`
const DEGREE_WORD: readonly string[] = ['critical failure', 'failure', 'success', 'critical success']
/** A rest's steps as words: '+1 from <the first, named>, +2 from 9, +3 from 17'. */
const ladder = (steps: readonly number[], first: (n: number) => string): string =>
  steps.map((n, i) => `+${i + 1} from ${i === 0 ? first(n) : n}`).join(', ')
const kindsOf = (n: number): string => `${n} kind${n === 1 ? '' : 's'}`

/** A chance out of LUCK_IN as the odds a person reads: '1 in 8'. */
const oneIn = (chance: number): string => `1 in ${Math.round(LUCK_IN / chance)}`
/** A bonus as its name and its multiple: 'Bonus x2' at the console, 'Bonus ×2' on the HUD. */
const bonusWords = (bonus: number, x = 'x'): string => `${BONUS_WORD[bonus]} ${x}${BONUS_TIMES[bonus]}`
/** When a bonus is certain, in words: only a check's first roll draws one or moves the count (progression.ts attempt), never a reroll. */
const sureWords = (sure: number): string => (sure === 1 ? 'on the next check that pays at its first roll' : `within ${sure} checks that pay at their first roll`)
/** How the size of a job the board draws falls, in words made from the rule's own table: 'half are short, a third standard, a sixth long'. */
const SIXTHS_WORD: readonly string[] = Object.freeze(['none', 'a sixth', 'a third', 'half', 'two thirds', 'five sixths', 'all'])
export const SIZE_ODDS = JOB_SIZE_WORD.map((word, size) => `${SIXTHS_WORD[SIZE_SIXTHS.filter((n) => n === size).length]}${size === 0 ? ' are' : ''} ${word}`).join(', ')
/** What a find turned up, as a sentence's middle: 'Burgundy scarf (Verrin & Vale Tailors, 240 credits there)' or 'a purse of 150 credits'. */
export const foundWords = (f: Found): string =>
  f.line ? `${f.line.name} (${f.line.from}, ${grouped(f.line.worth)} credits there)` : `a purse of ${grouped(f.credits)} credits`

// ---------------------------------------------------------------------------------------------------
// The work that repeats, in words (grind.ts): a job, the run, a mark, and what a step of them came to

/** A job as what it asks: 'Drive 2,500 m', 'Make 4 checks in Piloting'. */
export function jobTitle(j: Pick<Job, 'kind' | 'goal' | 'skill'>): string {
  switch (j.kind) {
    case JOB.drive: return `Drive ${grouped(j.goal)} m`
    case JOB.walk: return `Walk ${grouped(j.goal)} m`
    case JOB.pay: return `Make ${j.goal} checks that pay`
    case JOB.practice: return `Make ${j.goal} checks in ${SKILL_TITLE[j.skill] ?? 'a skill'}`
    default: return `Earn in ${j.goal} different skills`
  }
}
const inMetres = (j: Pick<Job, 'kind'>): boolean => j.kind === JOB.drive || j.kind === JOB.walk
/** How far along a job is: '1,175 of 2,500 m', '2 of 6'. */
export const jobCount = (j: Job): string => (inMetres(j) ? `${grouped(j.at)} of ${grouped(j.goal)} m` : `${j.at} of ${j.goal}`)
const JOB_BRIEF: readonly string[] = Object.freeze(['Drive', 'Walk', 'Checks that pay', 'Checks in a skill', 'Different skills'])
/** A job in the HUD's width: 'Drive: 1,175 of 2,500 m', 'Checks in Piloting: 2 of 4'. */
export const jobBrief = (j: Job): string => `${j.kind === JOB.practice ? `Checks in ${SKILL_TITLE[j.skill] ?? 'a skill'}` : JOB_BRIEF[j.kind]}: ${jobCount(j)}`
/** What a job, done, pays: '+375 credits, +100 XP'. */
const jobPays = (credits: number, xp: number): string => `+${grouped(credits)} credits, +${xp} XP`
const markName = (mark: number): string => `mark ${MARK_NUMERAL[mark - 1] ?? String(mark)}`

/**
 * The job nearest its goal (the first of those level) among the slots in `among` (bits, bit 0 the first job; every
 * slot by default): the bar that fills soonest. Null for no job there, which over every slot the keeper never leaves.
 */
export function nearestJob(rec: ProgressRecord, among = -1): Job | null {
  let best: Job | null = null
  for (const j of boardOf(rec)) if (j && (among & (1 << j.slot)) !== 0 && (best === null || j.at * best.goal > best.at * j.goal)) best = j
  return best
}

/** What a step of the work came to, as the console prints it under a check: the run's share, a mark, a job done, a level. */
export function workLines(n: GrindNews): string[] {
  const lines: string[] = []
  if (n.runCredits > 0) lines.push(`  run of ${n.runBefore}: ${runAdds(n.runBefore)}% more credits on this payout, +${grouped(n.runCredits)}`)
  for (const m of n.marks) lines.push(`  ${markName(m.mark)} in ${SKILL_TITLE[m.skill]} (${grouped(MARK_AT[m.mark - 1])} checks made in it): +${grouped(m.credits)} credits`)
  for (const d of n.done) lines.push(`  job done: ${jobTitle(d)} · ${jobPays(d.credits, d.xp)}`)
  for (const up of n.levels) {
    lines.push(`  level ${up.level}: a skill increase to spend (progress train <skill>)${up.boosts.length ? `; attribute boosts ${up.boosts.join(', ')}` : ''}`)
  }
  return lines
}

/** Whether a step of the work is worth a cue of its own: a job done or a mark reached (the run is the check's to say). */
export const worthWork = (n: GrindNews | null): n is GrindNews => n !== null && (n.done.length > 0 || n.marks.length > 0)

const doneWords = (d: JobDone): string => `Job done: ${jobTitle(d)} · ${jobPays(d.credits, d.xp)}`
const markWords = (m: { skill: number; mark: number; credits: number }): string => `${markName(m.mark)[0].toUpperCase()}${markName(m.mark).slice(1)} in ${SKILL_TITLE[m.skill]} · +${grouped(m.credits)} credits`

/** A job done or a mark reached, as one line for the HUD: 'Job done: Drive 1,000 m · +150 credits, +40 XP'. '' for neither. */
export const workWords = (n: GrindNews): string => [...n.done.map(doneWords), ...n.marks.map(markWords)].join(' · ')

/** The same in a phone header's width, the first of them alone: 'Job done · +150 credits', 'Mark II · +300 credits'. '' for neither. */
export function workBrief(n: GrindNews): string {
  const d = n.done[0], m = n.marks[0]
  if (d) return `Job done · +${grouped(d.credits)} credits`
  return m ? `${markName(m.mark)[0].toUpperCase()}${markName(m.mark).slice(1)} · +${grouped(m.credits)} credits` : ''
}

/**
 * The toast for a job done or a mark reached, or null for neither: what it was and what it paid, and that the board
 * has another job, so a player who never opens the card still learns how the work goes on.
 */
export function workToast(n: GrindNews): { title: string; body: string } | null {
  if (!worthWork(n)) return null
  const d = n.done[0], m = n.marks[0]
  if (d) {
    const more = n.done.length + n.marks.length - 1
    return {
      title: `Job done: ${jobTitle(d)}`,
      body: `It paid ${grouped(d.credits)} credits and ${d.xp} XP. Another job has taken its place${more > 0 ? `, and ${counted(more, 'more reward')} came with it` : ''}.`,
    }
  }
  return {
    title: `${markName(m.mark)[0].toUpperCase()}${markName(m.mark).slice(1)} in ${SKILL_TITLE[m.skill]}`,
    body: `${grouped(MARK_AT[m.mark - 1])} checks made in it. The mark's bounty: ${grouped(m.credits)} credits.`,
  }
}

/** This many checks in a row that moved none of the three jobs, and the player is told once that a job can be swapped. */
export const STILL_CHECKS = 6

/**
 * How many checks in a row have left all three jobs where they were, after one more change to the record: the check `c`
 * and the news `n` a listener is given (Progress.subscribe), from the count before it. Any job that moves, by a check or
 * by a stretch driven or walked, starts it again; a reroll is the same check, and a change that is neither (a purchase)
 * counts nothing. The board may ask for what a player does not do (a drive, of someone who only walks), and once all
 * three jobs do, the work would stop for them without a word.
 */
export const stillAfter = (was: number, c: Check | null, n: GrindNews | null): number =>
  n !== null && n.moved !== 0 ? 0 : c !== null && !c.reroll ? was + 1 : was

/** Whether `c` is the check that brought the count (Progress.still) to STILL_CHECKS: once, until a job moves or is swapped. */
const stood = (c: Check | null, still: number): boolean => c !== null && !c.reroll && still === STILL_CHECKS

/** The toast at that check, with the way out of a board that stands still; null at any other step. */
export const stillToast = (c: Check | null, still: number): { title: string; body: string } | null =>
  stood(c, still)
    ? { title: 'Your jobs can be swapped', body: `Your last ${STILL_CHECKS} checks moved none of the three. Swap on your progress card gives another kind, at no cost.` }
    : null

/** The same at the console, a line under that check: the console stands over the toasts while it is open. */
export const stillLines = (c: Check | null, still: number): string[] =>
  stood(c, still) ? [`  your last ${STILL_CHECKS} checks moved none of your three jobs: progress swap <1-${JOB_SLOTS}> gives another kind, at no cost`] : []

/**
 * The run as a sentence, with its whole rule each time (the step, the most it adds, what a miss does): what it adds
 * to the next check that pays, or how one starts. A multiplier is never shown without the rule that makes it.
 */
export function runLine(rec: ProgressRecord): string {
  const run = rec[AT.run]
  const rule = `each check that pays in a row adds ${RUN_STEP_PCT}% to the next one's credits, up to ${RUN_MAX * RUN_STEP_PCT}%. A miss halves the run.`
  if (run <= 0) return `No run: ${rule}`
  return `Run of ${run}: the next check that pays gets ${runAdds(run)}% more credits${run >= RUN_MAX ? ', the most a run adds' : ''}. E${rule.slice(1)}`
}

/**
 * What credits are and where the record is kept, as the card and the console's table say them: the two standing
 * sentences every surface that describes the economy carries (docs/progression.md, "The law it was read against").
 * They are true of the code as it is: no file sells a credit or sends the record. Change the code and these together.
 */
export const CREDITS_TERMS = 'Credits are points in this simulation. They have no cash value and cannot be bought, sold, traded, sent to anyone or exchanged for anything outside it.'
export const RECORD_TERMS = 'Your record is kept on this device and is sent nowhere. A reset at the console erases it for good.'

/** A skill's marks as the card and the console write them: 'mark II · 13 more checks to mark III'. */
export function markLine(uses: number): string {
  const k = marksOf(uses), left = toNextMark(uses)
  if (k >= MARK_AT.length) return markName(k)
  const more = `${grouped(left)} more check${left === 1 ? '' : 's'} to ${markName(k + 1)}`
  return k === 0 ? `no mark yet · ${more}` : `${markName(k)} · ${more}`
}

/** The console's `progress jobs`: the board, the run and the marks. */
export function jobLines(p: Progress): string[] {
  const rec = p.record
  const level = rec[AT.level]
  const lines = [`jobs: ${counted(rec[AT.jobsDone], 'job')} done so far`]
  boardOf(rec).forEach((j, i) => {
    if (!j) return
    const r = jobReward(j.size, level)
    lines.push(`  ${i + 1}  ${jobTitle(j).padEnd(34)}${jobCount(j).padEnd(20)}pays ${grouped(r.credits)} credits and ${r.xp} XP (${JOB_SIZE_WORD[j.size]})`)
  })
  lines.push(`  progress swap <1-${JOB_SLOTS}> swaps a job for another kind, at no cost; the new job is counted from zero`)
  lines.push(`  ${runLine(rec)[0].toLowerCase()}${runLine(rec).slice(1)}`)
  const marked = OPERATOR_SKILLS.map((name, s) => ({ name, k: marksOf(rec[AT.uses + s]) })).filter((m) => m.k > 0)
  lines.push(marked.length ? `  marks: ${marked.map((m) => `${m.name} ${markName(m.k)}`).join(' · ')}`
    : `  marks: none yet; a skill's first comes at ${MARK_AT[0]} checks made in it`)
  return lines
}

/** The round's actions as pips: filled for each left, hollow for each spent, and the reaction's mark while it is left. */
export function pips(rec: ProgressRecord): string {
  const a = actionsLeft(rec)
  return `${'◆'.repeat(a)}${'◇'.repeat(ACTIONS_PER_ROUND - a)}${reactionLeft(rec) ? ' ↺' : ''}`
}

/**
 * What one check said and paid, as the console prints it (`heroLeft`: the hero points the operator has now; `work`:
 * what the jobs, the run and the marks came to at it, Progress.news).
 */
export function checkLines(c: Check, heroLeft = 0, work: GrindNews | null = null): string[] {
  const dice = c.rolls.length > 1 ? `${c.rolls.join(' and ')}, kept ${c.natural}` : String(c.natural)
  const pay = [c.xp ? `+${c.xp} XP` : '', c.credits ? `+${grouped(c.credits)} credits` : '', c.hero ? `+${c.hero} hero point` : ''].filter(Boolean).join(', ')
  const lines = [
    `${SKILL_TITLE[c.skill]}${c.reroll ? ' (hero point reroll)' : ''}: ${dice} ${signed(c.modifier - c.item)}${c.item ? ` +${c.item} prepared` : ''} = ${c.total} vs DC ${c.dc}, ${DEGREE_WORD[c.degree]}` +
      `${pay ? ` · ${pay}` : c.reroll ? ' · nothing more than the first roll paid' : ''}${c.breadth > 1 && (c.xp || c.credits) ? ` (${c.breadth} skills this cycle, ${times(c.breadthQ8)})` : ''}`,
  ]
  if (c.guarded) lines.push(`  ${GUARD_AFTER} misses in a row, so this check rolled twice and kept the higher die`)
  if (c.bonus !== BONUS.none && c.credits > 0) {
    lines.push(c.sure ? `  ${bonusWords(c.bonus)} on the payout: ${BONUS_SURE_AFTER} checks that paid at their first roll went without one, so this one was certain`
      : `  ${bonusWords(c.bonus)} on the payout (${oneIn(c.bonus === BONUS.windfall ? WINDFALL_CHANCE : BONUS_CHANCE)} for a paying check)`)
  }
  if (c.found) lines.push(`  found: ${foundWords(c.found)}${c.found.line ? '. It is yours, with nothing to pay' : ''} (${oneIn(FIND_CHANCE)} for a paying check)`)
  if (c.overdrive) lines.push(`  all ${SKILL_COUNT} skills this cycle: ${times(BREADTH_Q8[SKILL_COUNT])} for the rest of it, and +1 resolve`)
  for (const up of c.levels) {
    lines.push(`  level ${up.level}: a skill increase to spend (progress train <skill>)${up.boosts.length ? `; attribute boosts ${up.boosts.join(', ')}` : ''}`)
  }
  if (work) lines.push(...workLines(work))
  if (!c.reroll && c.degree <= FAILURE && heroLeft > 0) lines.push('  progress reroll spends a hero point on this check')
  return lines
}

/** The console's `progress`: the operator as they stand. */
export function statusLines(p: Progress): string[] {
  // The round first, so these pips agree with the HUD's after a quiet spell.
  p.round()
  const rec = p.record
  const level = rec[AT.level]
  const xp = level >= MAX_LEVEL ? 'top level' : `${rec[AT.xp]}/${XP_PER_LEVEL} XP`
  const attrs = ATTRIBUTES.map((_, a) => `${ATTRIBUTE_SHORT[a]} ${signed(rec[AT.attributes + a])}`).join('  ')
  const skills = OPERATOR_SKILLS.map((name, s) => {
    const rest = p.restFor(s)
    return `  ${name.padEnd(10)}${RANKS[rec[AT.ranks + s]].padEnd(10)}${signed(modifierOf(rec, s)).padStart(3)}  ${ATTRIBUTE_SHORT[SKILL_ATTRIBUTE[s]]}  ${SKILL_DOES[s]}${rest > 0 ? ` (rests ${Math.ceil(rest / 1000)} s)` : ''}`
  })
  const used = popcount(wordsOf(rec)[AT.breadth])
  const lines = [
    `level ${level} · ${xp} · ${grouped(rec[AT.credits])} credits · hero ${rec[AT.hero]}/${HERO_MAX} · resolve ${rec[AT.resolve]}/${resolveCap(rec)} · actions ${pips(rec)}`,
    `  ${attrs}`,
    ...skills,
    `  cycle: ${used} of ${SKILL_COUNT} skills (${times(BREADTH_Q8[used])}), ${rec[AT.cycle]} of ${CYCLE_CHECKS} checks · next check DC ${dcOf(rec)} (easy) · a success pays ${grouped(TASK_PAYOUT[level])} credits`,
  ]
  lines.push(`  surprises: a bonus is certain ${sureWords(sureBonusIn(rec))} · ${counted(rec[AT.bonuses], 'bonus', 'bonuses')} and ${counted(rec[AT.finds], 'find')} so far`)
  const board = boardOf(rec).filter((j): j is Job => j !== null).map(jobBrief).join(' · ')
  lines.push(`  jobs: ${board}${rec[AT.run] > 0 ? ` · run of ${rec[AT.run]} (+${runAdds(rec[AT.run])}% credits on the next check that pays)` : ''} (progress jobs)`)
  const left = preparedLeft(rec), prep = itemBonusOf(rec)
  if (left > 0) {
    const more = `${left} more check${left === 1 ? '' : 's'}`
    lines.push(prep > 0 ? `  prepared: +${prep} to every check for ${more} (a rest at home)`
      : `  rested at home: another rest after ${more}, or in a home that adds to checks`)
  }
  const increases = rec[AT.increases]
  if (increases > 0) {
    const can = OPERATOR_SKILLS.filter((_, s) => whyNoIncrease(rec, s) === null)
    lines.push(`  ${increases} skill increase${increases === 1 ? '' : 's'} to spend: progress train <skill>${can.length ? ` (${can.join(', ')})` : ' (none can rise until a higher level)'}`)
  }
  const why = p.setAside()
  if (why) lines.push(`  the record kept before was set aside (${why}); this is a new operator`)
  return lines
}

/** The console's `progress table`: the DC, a success's pay and the level's treasure at every level, and the degrees and breadth. */
export function tableLines(): string[] {
  const rows = []
  for (let level = 1; level <= MAX_LEVEL; level++) {
    rows.push(`  ${String(level).padStart(5)}  ${String(DC_BY_LEVEL[level] + EASY).padStart(3)}  ${grouped(TASK_PAYOUT[level]).padStart(8)}  ${grouped(LEVEL_TREASURE[level]).padStart(10)}`)
  }
  const deg = (d: number): string =>
    `${DEGREE_WORD[d]} ${REWARD.xp[d]} XP${REWARD.payQ8[d] ? `, ${times(REWARD.payQ8[d])} the payout` : ''}${REWARD.hero[d] ? ', a hero point' : ''}`
  return [
    '  level   DC    payout    treasure',
    ...rows,
    `  each check: a d20 plus the skill's modifier against the DC (the level's, eased by ${-EASY}); ${XP_PER_LEVEL} XP to a level`,
    `  degrees: ${[CRIT_FAILURE, FAILURE, SUCCESS, CRIT_SUCCESS].map(deg).join(' · ')}`,
    `  breadth: ${BREADTH_Q8.slice(1).map((q, i) => `${i + 1} ${times(q)}`).join(' · ')} (skills used in a cycle of ${CYCLE_CHECKS} checks; XP and credits alike)`,
    `  ${ACTIONS_PER_ROUND} actions and a reaction every ${ROUND_MS / 1000} s; each skill earns again after ${SKILL_REST_MS / 1000} s; after ${GUARD_AFTER} misses in a row the next check rolls twice`,
    `  surprises, on a check that pays at its first roll: ${bonusWords(BONUS.bonus)} on the payout ${oneIn(BONUS_CHANCE)}, ${bonusWords(BONUS.windfall)} ${oneIn(WINDFALL_CHANCE)}, and a bonus for certain after ${BONUS_SURE_AFTER} such checks without one` +
      ` (credits only: the XP is never multiplied); a find ${oneIn(FIND_CHANCE)}: a line the shops sell, up to ${FIND_REACH} levels above yours, becomes yours with nothing to pay (never a deed), or a purse of one payout when none is left;` +
      ' a reroll keeps its first roll\'s bonus, draws nothing new and leaves the count alone',
    `  rest at a home you own (its card's Rest tab): a hero point, a new round, and on the next ${REST_CHECKS} checks the lower of the home's bonus` +
      ` (${ladder(ITEM_BONUS_LEVELS, (n) => `a level ${n} deed`)}) and its comfort's (${ladder(COMFORT_STEPS, (n) => `${kindsOf(n)} of furniture standing there`)})`,
    `  jobs: ${JOB_SLOTS} at a time, of ${JOB_SLOTS} different kinds; a short, a standard or a long one pays ${JOB_PAY_Q8.map((q) => times(q)).join(', ')} a success's payout at your level and ${JOB_XP.join(', ')} XP` +
      ` (drive ${JOB_GOAL[JOB.drive].map(grouped).join(', ')} m · walk ${JOB_GOAL[JOB.walk].map(grouped).join(', ')} m · ${JOB_GOAL[JOB.pay].join(', ')} checks that pay · ${JOB_GOAL[JOB.practice].join(', ')} checks in one skill · ${JOB_GOAL[JOB.range].join(', ')} different skills);` +
      ` a job done pays at once and another takes its place, drawn at random after your first three: a kind that was not on the board, each as likely, and ${SIZE_ODDS}` +
      ' (one over different skills is made smaller until you can reach that many); a swap draws the same way; nothing about a job runs out',
    `  run: each check that pays in a row adds ${RUN_STEP_PCT}% to the next one's credits, up to ${RUN_MAX * RUN_STEP_PCT}%; a miss halves the run, and time away leaves it as it was`,
    `  marks: at ${MARK_AT.map(grouped).join(', ')} checks made in one skill, each pays once: ${MARK_PAY.join(', ')} payouts at your level`,
    '  credits: points in this simulation, with no cash value; they cannot be bought, sold, traded, sent to anyone or exchanged for anything outside it',
    '  record: kept on this device and sent nowhere; progress reset --yes erases it',
  ]
}

// ---------------------------------------------------------------------------------------------------
// A rest at home: the home card's words

/** What a rest at a home would give now, in finished words for the card: the bonus, why not (null when it may), and the lines. */
export interface RestOffer {
  readonly bonus: number
  readonly why: string | null
  readonly lines: readonly string[]
}

/** The first sentence of a rest's offer: what it gives here, or why not now. */
function offerLine(p: Progress, bonus: number, cap: number, why: string | null): string {
  const rec = p.record
  const left = preparedLeft(rec), running = itemBonusOf(rec)
  if (why !== null) {
    const more = `${left} more check${left === 1 ? '' : 's'}`
    return running > 0 ? `You are prepared: +${running} to every check for ${more}. Rest again after ${left === 1 ? 'it' : 'them'}, or in a home that adds more.`
      : `You have rested: rest again after ${more}, or in a home that adds to checks.`
  }
  const full = rec[AT.hero] >= HERO_MAX
  const heroFull = full ? ` Your hero points are full (${rec[AT.hero]} of ${HERO_MAX}).` : ''
  if (bonus > 0) {
    const instead = left > 0 && running > 0 ? `, in place of your +${running}` : ''
    return `Rest here: ${full ? '' : 'a hero point, '}a new round, and +${bonus} to every check for the next ${REST_CHECKS} checks${instead}.${heroFull}`
  }
  const none = cap === 0 ? `A home adds to checks from a level ${ITEM_BONUS_LEVELS[0]} deed.` : 'No bonus on checks yet: furniture standing here adds one.'
  return `Rest here: ${full ? 'a new round' : 'a hero point and a new round'}. ${none}${heroFull}`
}

/**
 * A rest at a home whose deed is level `deedLevel` with `kinds` kinds of furniture standing in it (homeLayout.ts
 * comfortOf), as the home card shows it: the bonus it gives (progression.ts restBonus), why it cannot be taken now
 * (whyNoRest, null when it can), and the lines: what it gives here or why not, then, where the home can add to checks
 * at all, its comfort and the most it allows.
 */
export function restOffer(p: Progress, deedLevel: number, kinds: number): RestOffer {
  const bonus = restBonus(deedLevel, kinds)
  const cap = restBonus(deedLevel, COMFORT_STEPS[COMFORT_STEPS.length - 1])
  const why = whyNoRest(p.record, bonus)
  const lines = [offerLine(p, bonus, cap, why)]
  if (cap > 0) {
    const k = Number.isFinite(kinds) ? Math.max(0, Math.floor(kinds)) : 0
    const stand = k === 0 ? 'no furniture stands here yet' : `${kindsOf(k)} of furniture stand${k === 1 ? 's' : ''} here`
    lines.push(`Comfort: ${stand}. Furniture adds ${ladder(COMFORT_STEPS, kindsOf).replace(/, (?=[^,]*$)/, ' and ')}; this home allows up to +${cap}.`)
  }
  return Object.freeze({ bonus, why, lines: Object.freeze(lines) })
}

/**
 * The rest itself, through the keeper (restAtHome), at a home of `deedLevel` with `kinds` kinds of furniture: the
 * sentence that says what it gave, or, refused, the offer's own sentence for why not.
 */
export function restTake(p: Progress, deedLevel: number, kinds: number): string {
  const offer = restOffer(p, deedLevel, kinds)
  if (offer.why !== null) return offer.lines[0]
  const n = p.restAtHome(offer.bonus)
  const hero = p.record[AT.hero]
  const bonus = offer.bonus > 0 ? `+${offer.bonus} to every check for the next ${REST_CHECKS} checks` : ''
  if (n > 0) return bonus ? `Rested: hero ${hero} of ${HERO_MAX}, a new round, and ${bonus}.` : `Rested: hero ${hero} of ${HERO_MAX} and a new round.`
  return bonus ? `Rested: a new round, and ${bonus} (hero points already ${hero} of ${HERO_MAX}).` : `Rested: a new round (hero points already ${hero} of ${HERO_MAX}).`
}

// ---------------------------------------------------------------------------------------------------
// The HUD's progress chip

/**
 * The last check worth a cue, as the host keeps it: plain numbers it sets from the keeper's listener (cueOf), so the
 * HUD loop reads a variable and no React state changes inside a check. `at` is on the clock hudProgress gets as `now`.
 */
export interface ProgressCue {
  readonly degree: number
  readonly skill: number
  readonly xp: number
  readonly credits: number
  readonly hero: number
  /** The surprise on the payout (progression.ts BONUS), and what was found ('' for nothing). */
  readonly bonus: number
  readonly found: string
  /** The run the check was made on (how many paid in a row before it), and what the run added to its credits; 0 and 0 with none. */
  readonly run: number
  readonly extra: number
  readonly at: number
}

/**
 * What the host keeps of the work beside the check's cue, on the clock hudProgress gets as `now`: the jobs whose count
 * last moved (bits, as GrindNews.moved; 0 before any has) and when, which is the work in hand, and the last job done
 * or mark reached as one line (workWords), the same in a phone header's width (workBrief), and when.
 */
export interface WorkCue {
  readonly moved: number
  readonly movedAt: number
  readonly text: string
  readonly brief: string
  readonly at: number
}

/**
 * The work's cue after news `n` at `at`, from the one before it (`was`). The same object when the step moved no job,
 * finished none and reached no mark, so a check that was no part of any job changes nothing on the HUD's job line.
 */
export function workCueOf(n: GrindNews | null, at: number, was: WorkCue | null = null): WorkCue | null {
  if (!n) return was
  const did = worthWork(n)
  if (n.moved === 0 && !did) return was
  return Object.freeze({
    moved: n.moved !== 0 ? n.moved : was?.moved ?? 0,
    movedAt: n.moved !== 0 ? at : was?.movedAt ?? Number.NEGATIVE_INFINITY,
    text: did ? workWords(n) : was?.text ?? '',
    brief: did ? workBrief(n) : was?.brief ?? '',
    at: did ? at : was?.at ?? Number.NEGATIVE_INFINITY,
  })
}

/**
 * What a check's chime is called in its caption: the skill, and the run it was made on once that is a run
 * ('Piloting on a run of 3'), so the caption says what the raised chime says.
 */
export const cueLabel = (c: Check, n: GrindNews | null): string =>
  n && n.runBefore >= RUN_SHOWN ? `${SKILL_TITLE[c.skill]} on a run of ${n.runBefore}` : SKILL_TITLE[c.skill]

/** How long a check stays fresh on the HUD, ms: its words shown, and the phone's chip up. */
export const HUD_CUE_MS = 4000
/** The run is on the HUD from this many paying checks in a row: one alone is not yet a run. */
export const RUN_SHOWN = 2

/**
 * Whether check `c` is cued (the chime, the tap, the HUD's words and its ring): a success or a critical success, but
 * not a hero point's reroll that stayed where the first roll was. A reroll pays only what it adds (progression.ts
 * reroll), and every step up to a success adds XP or a hero point, so a reroll that paid nothing climbed nothing and
 * would only repeat a success already cued.
 */
export const worthCue = (c: Check | null): c is Check =>
  c !== null && c.degree >= SUCCESS && !(c.reroll && c.xp === 0 && c.credits === 0 && c.hero === 0)

/** The cue for check `c` made at `at`, with what the work came to at it (`work`: the run it was made on and the run's share). */
export const cueOf = (c: Check, at: number, work: GrindNews | null = null): ProgressCue =>
  Object.freeze({
    degree: c.degree, skill: c.skill, xp: c.xp, credits: c.credits, hero: c.hero,
    bonus: c.credits > 0 ? c.bonus : BONUS.none, found: c.found ? (c.found.line ? c.found.line.name : `a purse of ${grouped(c.found.credits)} credits`) : '',
    run: work && work.runCredits > 0 ? work.runBefore : 0, extra: work ? work.runCredits : 0, at,
  })

/**
 * The toast for a check's surprise, or null for none: a find (what, who sells it and for how much, and that it is the
 * operator's now) and a windfall. A bonus is on the chip and makes no toast: one paying check in eight has one.
 */
export function surpriseToast(c: Check): { title: string; body: string } | null {
  const windfall = c.bonus === BONUS.windfall && c.credits > 0 ? `${bonusWords(c.bonus, '×')}: this check paid ${grouped(c.credits)} credits` : ''
  if (c.found) {
    const f = c.found
    const body = f.line ? `${f.line.from} asks ${grouped(f.line.worth)} credits for it. It is yours, with nothing to pay.` : 'Nothing was left to find at your level, so the find is credits.'
    return { title: `Found: ${f.line ? f.line.name : `a purse of ${grouped(f.credits)} credits`}`, body: windfall ? `${body} ${windfall}.` : body }
  }
  return windfall ? { title: bonusWords(c.bonus, '×'), body: `${windfall}, five times its payout.` } : null
}

const sameCue = (a: ProgressCue | null, b: ProgressCue | null): boolean =>
  a === b || (a !== null && b !== null && a.at === b.at && a.degree === b.degree && a.skill === b.skill && a.xp === b.xp && a.credits === b.credits && a.hero === b.hero &&
    a.bonus === b.bonus && a.found === b.found && a.run === b.run && a.extra === b.extra)
const sameWork = (a: WorkCue | null, b: WorkCue | null): boolean =>
  a === b || (a !== null && b !== null && a.at === b.at && a.text === b.text && a.brief === b.brief && a.moved === b.moved && a.movedAt === b.movedAt)

/** What the chip was last built from, per keeper, so a HUD tick with nothing new builds no strings. */
interface HudMemo {
  readonly words: Int32Array
  readonly cue: ProgressCue | null
  readonly fresh: boolean
  readonly work: WorkCue | null
  readonly worked: boolean
  readonly inHand: boolean
  readonly out: HudProgress
}
const memos = new WeakMap<Progress, HudMemo>()
/** The record words the chip shows: level, XP, credits, hero points, the round, a rest at home, the jobs and the run. */
const SHOWN = [
  AT.level, AT.xp, AT.credits, AT.hero, AT.actions, AT.prepared,
  AT.jobs, AT.jobs + 1, AT.jobs + 2, AT.jobAt, AT.jobAt + 1, AT.jobAt + 2, AT.run,
] as const

/**
 * The HUD's progress chip as finished strings: the standing ('Level 3 · 420 of 1,000 XP · 1,250 credits · hero 2 ·
 * ◆◆◇ ↺', then ' · prepared +2' while a rest at home adds to checks), the same in a phone header's width (`brief`,
 * the level and the credits, with the XP as a share for its bar), the same in full words for a screen reader,
 * and the fresh check (`cue`, made within HUD_CUE_MS of `now`): which degree, in which skill, and what it paid. Runs
 * the round clock first, so the pips refill on their own. With them goes the work that repeats: the job in hand with
 * its share done (the one whose count last moved, by `work`; the one nearest its goal before any has), whether it
 * moved just now (`jobFresh`, fresh as a check is: a phone's header shows the job's count in place of the standing
 * for that long, so the count is seen ticking while the player drives or walks), the run while it adds, and a job
 * just done or a mark just reached. Returns the same object while nothing it shows has changed, so calling it at the
 * HUD's cadence costs a few comparisons.
 */
export function hudProgress(p: Progress, cue: ProgressCue | null, now: number, work: WorkCue | null = null): HudProgress {
  p.round()
  const rec = p.record
  const age = cue === null ? Infinity : Math.max(0, now - cue.at)
  const fresh = cue !== null && cue.degree >= SUCCESS && age < HUD_CUE_MS
  const worked = work !== null && work.text !== '' && Math.max(0, now - work.at) < HUD_CUE_MS
  const inHand = work !== null && work.moved !== 0 && Math.max(0, now - work.movedAt) < HUD_CUE_MS
  const memo = memos.get(p)
  if (memo && memo.fresh === fresh && memo.worked === worked && memo.inHand === inHand && sameCue(memo.cue, cue) && sameWork(memo.work, work) &&
    SHOWN.every((at, i) => memo.words[i] === rec[at])) {
    return fresh ? Object.freeze({ ...memo.out, cueAge: age }) : memo.out
  }
  const level = rec[AT.level]
  const top = level >= MAX_LEVEL
  const hero = rec[AT.hero]
  const left = actionsLeft(rec)
  const round = pips(rec)
  const prep = itemBonusOf(rec)
  const xp = top ? 'top level' : `${grouped(rec[AT.xp])} of ${grouped(XP_PER_LEVEL)} XP`
  const said = [
    `Level ${level}`,
    top ? 'the top level' : `${grouped(rec[AT.xp])} of ${grouped(XP_PER_LEVEL)} experience points`,
    counted(rec[AT.credits], 'credit'),
    counted(hero, 'hero point'),
    `${left} of ${ACTIONS_PER_ROUND} actions left this round`,
    `reaction ${reactionLeft(rec) ? 'ready' : 'spent'}`,
    ...(prep > 0 ? [`prepared: ${prep} added to every check`] : []),
  ].join(', ')
  const job = (work !== null && work.moved !== 0 ? nearestJob(rec, work.moved) : null) ?? nearestJob(rec)
  const run = rec[AT.run]
  const did = worked ? work.text : ''
  // The work in full words, for a screen reader, apart from the standing's own label: what was just done, the job
  // in hand, and the run.
  const jobSaid = [
    did ? did.replace(/ · /g, ', ').replace(/\+/g, '') : '',
    job ? `Job: ${jobTitle(job)}, ${jobCount(job).replace(/ m$/, ' metres')} done` : '',
    run >= RUN_SHOWN ? `Run of ${run}: ${runAdds(run)} percent more credits on the next check that pays` : '',
  ].filter(Boolean).join('. ')
  let cueText = ''
  let delta = ''
  let bonus = ''
  let found = ''
  let label = said
  if (fresh) {
    const critical = cue.degree >= CRIT_SUCCESS
    const won = cue.bonus === BONUS.bonus || cue.bonus === BONUS.windfall
    bonus = won ? `×${BONUS_TIMES[cue.bonus]}` : ''
    found = cue.found
    cueText = `${critical ? 'Critical success' : 'Success'} in ${SKILL_TITLE[cue.skill] ?? 'a skill'}${won ? ` · ${bonusWords(cue.bonus, '×')}` : ''}`
    delta = [cue.xp ? `+${grouped(cue.xp)} XP` : '', cue.credits ? `+${grouped(cue.credits)} credits` : '', cue.extra ? `+${grouped(cue.extra)} for a run of ${cue.run}` : '',
      cue.hero ? `+${counted(cue.hero, 'hero point')}` : '']
      .filter(Boolean).join(', ')
    const paid = [cue.xp ? counted(cue.xp, 'experience point') : '', cue.credits ? counted(cue.credits, 'credit') : '', cue.extra ? `${counted(cue.extra, 'credit')} more for a run of ${cue.run}` : '',
      cue.hero ? counted(cue.hero, 'hero point') : '']
      .filter(Boolean).join(', ')
    const spoken = `${critical ? 'Critical success' : 'Success'} in ${SKILL_TITLE[cue.skill] ?? 'a skill'}${won ? `, ${BONUS_WORD[cue.bonus].toLowerCase()}, ${BONUS_TIMES[cue.bonus]} times the payout` : ''}`
    label = `${said}. ${spoken}${paid ? `: ${paid}` : ''}${found ? `. Found: ${found}` : ''}`
  }
  const out: HudProgress = Object.freeze({
    text: `Level ${level} · ${xp} · ${counted(rec[AT.credits], 'credit')} · hero ${hero} · ${round}${prep ? ` · prepared +${prep}` : ''}`,
    brief: `Level ${level} · ${counted(rec[AT.credits], 'credit')}${prep ? ` · prepared +${prep}` : ''}`,
    xp: top ? 1 : Math.min(1, Math.max(0, rec[AT.xp] / XP_PER_LEVEL)),
    label,
    pips: round,
    cue: fresh ? (cue.degree >= CRIT_SUCCESS ? 'critical' : 'success') : null,
    cueText,
    delta,
    bonus,
    found,
    cueAt: fresh ? cue.at : -1,
    cueAge: fresh ? age : Infinity,
    job: job ? jobBrief(job) : '',
    jobShare: job ? Math.min(1, Math.max(0, job.at / job.goal)) : 0,
    run: run >= RUN_SHOWN ? `Run ${run}` : '',
    jobFresh: inHand,
    work: did,
    workBrief: worked ? work.brief : '',
    jobSaid,
  })
  memos.set(p, { words: Int32Array.from(SHOWN, (at) => rec[at]), cue, fresh, work, worked, inHand, out })
  return out
}

// ---------------------------------------------------------------------------------------------------
// The progress card (ProgressCard.tsx): the standing, the skills, the last check and the surprises, with no console

/** One skill's row on the card. */
export interface CardSkill {
  readonly name: OperatorSkill
  readonly title: string
  /** 'expert · +7 · INT'. */
  readonly rank: string
  /** What earns a check in it (progression.ts SKILL_DOES). */
  readonly does: string
  /** 'Ready', or 'Rests 42 s' while it earns nothing. */
  readonly state: string
  /** The Train button's words ('Train to expert') when an increase can be spent on it now, else null. */
  readonly train: string | null
  /** Its marks (grind.ts): 'mark II · 13 more checks to mark III'. */
  readonly mark: string
}

/** One job's row on the card. */
export interface CardJob {
  /** 'Drive 2,500 m', '1,175 of 2,500 m', and the share done for its bar, 0 to 1. */
  readonly title: string
  readonly count: string
  readonly share: number
  /** 'Pays 375 credits and 100 XP'. */
  readonly pays: string
  /** The Swap button's name for a screen reader: 'Swap Drive 2,500 m for another kind of job'. */
  readonly swap: string
}

/**
 * The card's Swap: the job in `slot` (0 to JOB_SLOTS - 1) swapped for another kind, and what the card says of it
 * ('Walk 300 m swapped. New job: Earn in 2 different skills. It pays 150 credits and 40 XP.'). Throws for no such
 * slot, as the keeper does.
 */
export function cardSwap(p: Progress, slot: number): string {
  const was = jobOf(p.record, slot)
  const job = p.swap(slot)
  const reward = jobReward(job.size, p.record[AT.level])
  return `${was ? `${jobTitle(was)} swapped. ` : ''}New job: ${jobTitle(job)}. It pays ${grouped(reward.credits)} credits and ${reward.xp} XP.`
}

/** The progress card as finished words: every line it shows, so the card is a view and a test can read it all. */
export interface CardView {
  /** 'Level 3', and '420 of 1,000 XP to level 4' (or 'The top level'), with the XP as a share for the bar. */
  readonly level: string
  readonly toNext: string
  readonly xp: number
  /** '1,250 credits'. */
  readonly credits: string
  /** 'Hero points 2 of 3 · resolve 6 of 6 · actions ◆◆◇ ↺', and the same in words for a screen reader. */
  readonly round: string
  readonly roundSaid: string
  /** '' with none; '+2 to every check for 12 more checks (a rest at home)' while prepared. */
  readonly prepared: string
  /** '' with none; '1 skill increase to spend' (and why none can rise, when none can). */
  readonly increases: string
  readonly skills: readonly CardSkill[]
  /** The last check's lines as the console prints them (less its hints, a multiple as '×2'), or one line saying there is none yet. */
  readonly last: readonly string[]
  /** The Reroll button's words when a hero point may reroll the last check now, else null, and then why not ('' with no check). */
  readonly reroll: string | null
  readonly rerollWhy: string
  /** The surprises: the odds, the count to the sure bonus, the bonuses and finds so far. */
  readonly surprises: readonly string[]
  /** What pays, a line each. */
  readonly ways: readonly string[]
  /** The job board (grind.ts), in its order; how the jobs go ('3 jobs done so far. …'); and the run as a sentence. */
  readonly jobs: readonly CardJob[]
  readonly jobsNote: string
  readonly run: string
  /** What credits are, and where the record is kept: CREDITS_TERMS and RECORD_TERMS, a line each. */
  readonly terms: readonly string[]
}

const TERMS: readonly string[] = Object.freeze([CREDITS_TERMS, RECORD_TERMS])

/** What pays in the city, as the card lists it (the distances are cityDeeds.ts's own). */
const WAYS: readonly string[] = Object.freeze([
  `Every ${grouped(DEED_METRES[DEED.drive])} m you drive, and boarding a parked car (Piloting)`,
  `Every ${grouped(DEED_METRES[DEED.walk])} m you walk or run, and the first change to your look on a visit to the wardrobe (Architecture and commerce)`,
  'A conversation opened with someone near you, and a spoken request understood (Acoustics and voice)',
  'Moving the clock, switching rain mode or ghost view, entering a headset (Optics and cinema)',
  'Someone you asked over arriving (Swarm command)',
  'At the console, a command that does something (Computers, Robotics, Cyber security, and the skills above)',
  'On top of all of these: a job done, the run, and a skill\'s marks',
])

/**
 * The progress card's words for keeper `p` now: the round's clock run first (as the HUD's chip does), each skill's
 * rest read off the keeper, and the last check as the keeper holds it (null on a new visit: it is not saved).
 */
export function cardOf(p: Progress): CardView {
  p.round()
  const rec = p.record
  const level = rec[AT.level]
  const top = level >= MAX_LEVEL
  const increases = rec[AT.increases]
  const skills = OPERATOR_SKILLS.map((name, s): CardSkill => {
    const rest = p.restFor(s)
    const next = rec[AT.ranks + s] + 1
    return Object.freeze({
      name,
      title: SKILL_TITLE[s],
      rank: `${RANKS[rec[AT.ranks + s]]} · ${signed(modifierOf(rec, s))} · ${ATTRIBUTE_SHORT[SKILL_ATTRIBUTE[s]]}`,
      does: SKILL_DOES[s],
      state: rest > 0 ? `Rests ${Math.ceil(rest / 1000)} s` : 'Ready',
      train: whyNoIncrease(rec, s) === null ? `Train to ${RANKS[next]}` : null,
      mark: markLine(rec[AT.uses + s]),
    })
  })
  const jobs = boardOf(rec).filter((j): j is Job => j !== null).map((j): CardJob => {
    const r = jobReward(j.size, level)
    return Object.freeze({
      title: jobTitle(j),
      count: jobCount(j),
      share: Math.min(1, Math.max(0, j.at / j.goal)),
      pays: `Pays ${grouped(r.credits)} credits and ${r.xp} XP`,
      swap: `Swap ${jobTitle(j)} for another kind of job`,
    })
  })
  const last = p.last()
  const why = whyNoRerollIn(rec, last)
  const left = preparedLeft(rec), prep = itemBonusOf(rec)
  const hero = rec[AT.hero], resolve = rec[AT.resolve], cap = resolveCap(rec), acts = actionsLeft(rec)
  return Object.freeze({
    level: `Level ${level}`,
    toNext: top ? 'The top level' : `${grouped(rec[AT.xp])} of ${grouped(XP_PER_LEVEL)} XP to level ${level + 1}`,
    xp: top ? 1 : Math.min(1, Math.max(0, rec[AT.xp] / XP_PER_LEVEL)),
    credits: counted(rec[AT.credits], 'credit'),
    round: `Hero points ${hero} of ${HERO_MAX} · resolve ${resolve} of ${cap} · actions ${pips(rec)}`,
    roundSaid: `Hero points ${hero} of ${HERO_MAX}, resolve ${resolve} of ${cap}, ${acts} of ${ACTIONS_PER_ROUND} actions left this round, reaction ${reactionLeft(rec) ? 'ready' : 'spent'}`,
    prepared: left > 0 && prep > 0 ? `+${prep} to every check for ${left} more check${left === 1 ? '' : 's'} (a rest at home)` : '',
    increases: increases > 0 ? `${counted(increases, 'skill increase')} to spend${skills.some((k) => k.train !== null) ? '' : ': none can rise until a higher level'}` : '',
    skills: Object.freeze(skills),
    // The console's lines without its own hints (the card has the buttons), a multiple written as the HUD writes it.
    last: Object.freeze(last ? checkLines(last, 0, p.news()).map((l) => l.trim().replace(' (progress train <skill>)', '').replace(/\bx(?=\d)/g, '×')) : ['No check yet this visit. Do something in the city and it shows here.']),
    reroll: why === null ? 'Reroll it · 1 hero point' : null,
    rerollWhy: last && why !== null ? `No reroll: ${why}` : '',
    surprises: Object.freeze([
      `On a check that pays at its first roll: a bonus (×${BONUS_TIMES[BONUS.bonus]} credits) ${oneIn(BONUS_CHANCE)}, a windfall (×${BONUS_TIMES[BONUS.windfall]}) ${oneIn(WINDFALL_CHANCE)}, a find from the shops ${oneIn(FIND_CHANCE)} (a purse of one payout when nothing is left to find).`,
      `A bonus is certain ${sureWords(sureBonusIn(rec))}. A hero point's reroll keeps its first roll's bonus, draws nothing new and leaves that count alone.`,
      `${counted(rec[AT.bonuses], 'bonus', 'bonuses')} and ${counted(rec[AT.finds], 'find')} so far.`,
    ]),
    ways: WAYS,
    jobs: Object.freeze(jobs),
    jobsNote: `${counted(rec[AT.jobsDone], 'job')} done so far. A job done pays at once and another takes its place. After your first three, the next is drawn at random: ${SIZE_ODDS}. Nothing about a job runs out, and Swap gives another kind, counted from zero.`,
    run: runLine(rec),
    terms: TERMS,
  })
}

/** The console's `progress` surface (terminal/bridge.ts ProgressBridge) over a keeper. */
export function progressBridge(p: Progress): {
  status(): string[]; table(): string[]; train(skill: string): string; reroll(): string[]; reset(): string; command(name: string, args: readonly string[]): string[]
  jobs(): string[]; swap(which: string): string
} {
  return Object.freeze({
    status: () => statusLines(p),
    table: () => tableLines(),
    jobs: () => jobLines(p),
    swap: (which: string): string => {
      const n = /^[0-9]+$/.test(String(which ?? '').trim()) ? Number(String(which).trim()) : Number.NaN
      if (!(n >= 1 && n <= JOB_SLOTS)) throw new RangeError(`progress swap <1-${JOB_SLOTS}>: which job to swap (progress jobs lists them)`)
      const was = boardOf(p.record)[n - 1]
      const job = p.swap(n - 1)
      return `job ${n}${was ? ` (${jobTitle(was)})` : ''} swapped: ${jobTitle(job)}, pays ${grouped(jobReward(job.size, p.record[AT.level]).credits)} credits and ${jobReward(job.size, p.record[AT.level]).xp} XP`
    },
    train: (skill: string): string => {
      const s = skillIndex(skill)
      if (s < 0) throw new RangeError(`no skill '${skill}': ${OPERATOR_SKILLS.join(', ')}`)
      return `${SKILL_TITLE[s]} is ${p.train(s)} now (${signed(modifierOf(p.record, s))})`
    },
    reroll: (): string[] => { const c = p.reroll(); return checkLines(c, p.record[AT.hero], p.news()) },
    reset: (): string => {
      p.reset()
      return `a new operator: level 1, ${grouped(p.record[AT.credits])} credits, every skill trained`
    },
    command: (name: string, args: readonly string[]): string[] => {
      const s = commandSkill(name, args)
      if (s < 0) return []
      const c = p.earn(s)
      return c ? [...checkLines(c, p.record[AT.hero], p.news()), ...stillLines(c, p.still())] : []
    },
  })
}
