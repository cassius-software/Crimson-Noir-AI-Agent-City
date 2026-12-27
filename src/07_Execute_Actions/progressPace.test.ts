// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It plays hours of the city through the page's own keeper (progress.ts) and the rule for
 * deeds by distance (cityDeeds.ts), on a clock of its own, and pins how the work comes to a player: how soon the first
 * job is done, how often something pays and how long the waits between are, how many jobs an hour brings, where the
 * credits come from, and that someone who only walks, whose board may ask for drives, is told of the swap and goes on.
 * What the three players do is assumed and written out below (docs/progression.md, "How fast it goes", says so too);
 * the rules, the dice, the odds, the walking and running speeds and the posted limit are the product's.
 * What breaks if it is removed? A change to a goal, a payout or an odd could make a short job last an hour, leave long
 * stretches of play that pay nothing, or let one source of credits drown the others, with every other test still green.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { SUCCESS } from '../02_Define_The_Rules/degrees.ts'
import { AT, BONUS_TIMES } from '../02_Define_The_Rules/progression.ts'
import { DEED, DEED_SKILL, cover, newDeedMeters, settle } from '../02_Define_The_Rules/cityDeeds.ts'
import { boardOf, type Job } from '../02_Define_The_Rules/grind.ts'
import { TRAFFIC } from '../02_Define_The_Rules/civic.ts'
import { SHOP_FINDS } from './finds.ts'
import { createProgress, stillAfter, stillToast, type Progress } from './progress.ts'
import { RUN, WALK } from './simProtocol.ts'

/** A driver's pace over the ground, m/s: the posted limit less a quarter for lights and corners. */
const DRIVE = TRAFFIC.speedLimit * 0.75

/** A stretch of play: how the player moves and for how many seconds, and a deed done as it begins. */
interface Stretch { readonly by: 'car' | 'walk' | 'run' | 'none'; readonly s: number; readonly deed?: (p: Progress) => void }
const PACE = { car: DRIVE, walk: WALK, run: RUN, none: 0 } as const

/** Someone on a phone who drives and walks and opens no menu; the car's door earns as they get in. */
const DRIVES_AND_WALKS: readonly Stretch[] = [
  { by: 'car', s: 360, deed: (p) => { p.earn('piloting') } }, { by: 'walk', s: 180 }, { by: 'none', s: 30 },
]
/** Someone who also talks to a person near them, moves the clock, and has someone they asked over arrive, once a round. */
const WHOLE_CITY: readonly Stretch[] = [
  { by: 'car', s: 300, deed: (p) => { p.earn('piloting') } }, { by: 'walk', s: 60, deed: (p) => { p.earn('voice') } }, { by: 'run', s: 40 },
  { by: 'none', s: 40, deed: (p) => { p.earn('optics') } }, { by: 'walk', s: 60, deed: (p) => { p.earn('swarm', true) } },
]
/** Someone who never gets into a car. */
const WALKS_ONLY: readonly Stretch[] = [{ by: 'walk', s: 240 }, { by: 'run', s: 40 }, { by: 'none', s: 40 }]

/** What a play came to; every time in seconds from its start. */
interface Played {
  readonly jobs: readonly number[]
  readonly pays: readonly number[]
  /** When the player was told that a job can be swapped. */
  readonly told: readonly number[]
  readonly credits: { checks: number; surprises: number; run: number; jobs: number; marks: number }
  readonly level: number
}

/** One player's `hours` in the city, half a second a step. `swaps`: told that a job can be swapped, they swap the one that got least far. */
function play(day: readonly Stretch[], hours: number, seed: number, swaps = false): Played {
  let t = 0, still = 0
  const p = createProgress({ store: null, seed: () => Math.imul(seed + 1, 0x9e3779b1), now: () => t * 1000, finds: SHOP_FINDS })
  const meters = newDeedMeters()
  const jobs: number[] = [], pays: number[] = [], told: number[] = []
  const credits = { checks: 0, surprises: 0, run: 0, jobs: 0, marks: 0 }
  p.subscribe((c, n) => {
    if (c) {
      const plain = c.credits / BONUS_TIMES[c.bonus]
      credits.checks += plain
      credits.surprises += c.credits - plain + (c.found && !c.found.line ? c.found.credits : 0)
    }
    if (n) {
      credits.run += n.runCredits
      for (const d of n.done) { credits.jobs += d.credits; jobs.push(t) }
      for (const m of n.marks) credits.marks += m.credits
    }
    if ((c && c.degree >= SUCCESS) || (n && n.done.length + n.marks.length > 0)) pays.push(t)
    const was = still
    still = stillAfter(was, c, n)
    if (stillToast(was, still)) told.push(t)
  })
  for (let i = 0; t < hours * 3600; i++) {
    const { by, s, deed } = day[i % day.length]
    deed?.(p)
    for (let k = 0; k < s * 2 && t < hours * 3600; k++) {
      t += 0.5
      const heard = told.length
      if (by !== 'none') {
        const d = by === 'car' ? DEED.drive : DEED.walk, metres = PACE[by] / 2
        if (cover(meters, d, metres)) settle(meters, d, p.earn(DEED_SKILL[d]) !== null)
        p.travel(d, metres)
      }
      if (swaps && told.length > heard) {
        const board = boardOf(p.record).filter((j): j is Job => j !== null)
        p.swap(board.reduce((a, b) => (b.at * a.goal < a.at * b.goal ? b : a)).slot)
      }
    }
  }
  return { jobs, pays, told, credits, level: p.record[AT.level] }
}

const SEEDS = 40
const all = (day: readonly Stretch[], hours: number, swaps = false): Played[] => Array.from({ length: SEEDS }, (_, i) => play(day, hours, i, swaps))
/** The value a share `f` of `v` is at or under. */
const at = (v: readonly number[], f: number): number => [...v].sort((a, b) => a - b)[Math.min(v.length - 1, Math.floor(f * v.length))]
const mean = (v: readonly number[]): number => v.reduce((a, b) => a + b, 0) / v.length
const waits = (r: Played): number[] => r.pays.map((t, i) => t - (r.pays[i - 1] ?? 0))

for (const [who, day] of [['drives and walks', DRIVES_AND_WALKS], ['plays the whole city', WHOLE_CITY]] as const) {
  test(`an hour of someone who ${who}: the first job within minutes, something paid about once a minute, a job every few minutes, and no source of credits alone`, () => {
    const runs = all(day, 1)
    assert.ok(runs.every((r) => r.jobs[0] <= 180), `the first job was done by ${Math.max(...runs.map((r) => r.jobs[0]))} s`)
    const gaps = runs.flatMap(waits)
    assert.ok(at(gaps, 0.5) <= 75 && at(gaps, 0.9) <= 180, `half the waits are at most ${at(gaps, 0.5)} s and nine in ten at most ${at(gaps, 0.9)} s`)
    assert.ok(at(runs.map((r) => Math.max(...waits(r))), 0.5) <= 360, 'the longest wait of a usual hour is under six minutes')
    const anHour = mean(runs.map((r) => r.jobs.length))
    assert.ok(anHour >= 12 && anHour <= 30, `${anHour.toFixed(1)} jobs in the hour`)
    // The jobs go on: the last quarter of the hour brings about as many as any other.
    assert.ok(mean(runs.map((r) => r.jobs.filter((t) => t > 2700).length)) >= anHour / 8)
    const sum = { checks: 0, surprises: 0, run: 0, jobs: 0, marks: 0 }
    for (const r of runs) for (const k of Object.keys(sum) as (keyof typeof sum)[]) sum[k] += r.credits[k]
    const total = Object.values(sum).reduce((a, b) => a + b, 0)
    const share = (k: keyof typeof sum): number => sum[k] / total
    assert.ok(share('checks') >= 0.35, `the checks themselves pay ${(100 * share('checks')).toFixed(0)}% of the credits`)
    assert.ok(share('jobs') >= 0.15 && share('jobs') <= 0.45, `the jobs ${(100 * share('jobs')).toFixed(0)}%`)
    assert.ok(share('run') <= 0.15 && share('marks') <= 0.15 && share('surprises') <= 0.25, `the run ${(100 * share('run')).toFixed(0)}%, the marks ${(100 * share('marks')).toFixed(0)}%, the surprises ${(100 * share('surprises')).toFixed(0)}%`)
  })
}

test('two hours on foot: a board that asks for drives is said with its way out, and a swap keeps the jobs coming where without one they stop', () => {
  const left = all(WALKS_ONLY, 2), swapped = all(WALKS_ONLY, 2, true)
  const later = (r: Played): number => r.jobs.filter((t) => t > 3600).length
  assert.equal(at(left.map(later), 0.5), 0, 'whoever never swaps has nothing left to finish in the second hour: the case the word is for')
  assert.ok(left.filter((r) => r.told.length > 0).length >= 0.9 * SEEDS, 'nearly all of them are told')
  assert.ok(left.every((r) => r.told.length <= 3), 'and not over and over: once, until a job moves again')
  assert.ok(at(swapped.map(later), 0.5) >= 4, `with the swap the second hour brings ${at(swapped.map(later), 0.5)} jobs`)
  assert.ok(mean(swapped.map((r) => r.jobs.length)) > 1.5 * mean(left.map((r) => r.jobs.length)))
})
