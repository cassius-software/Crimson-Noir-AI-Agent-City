// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the first walk's exam: the three doors the exit program opens, built over what the
 * page already has and nothing more. The walk itself ends the moment the visitor reaches the console on its last
 * step, and every step before it comes first: the exit program skips none, so on an earlier step `unlock_city` says
 * which step the visitor is on and opens nothing. `verify_ring0` is a seal: a 32-bit FNV-1a hash of what holds right now (the four
 * laws by rank and title, the gate's fifteen checks by name, the host's vouch that the page is contained, the Ring-0
 * audit standing) salted with a number drawn once per page load, so the seal is 0 when any of it fails and a number
 * typed from memory never matches. `spawn_subagents` sets n sub-agents to work for a role through Sloane's team runner
 * (08_Swarm/team.ts): one lane each, a small Crimson Noir Script program at one of the sixteen workplaces, opened from
 * wherever the player stands, under the lane limits and the Ring-0 gate, with anyone within earshot who has a desk's
 * skill asked over as the runner finds them. It answers with how many lanes are running after their first tick, never
 * with the number wished for, and opens nothing while the page is not contained or the realm is halted. `unlock_city`
 * opens the city, on the walk's last step, for a seal that matches the live one and a swarm of one or more, by
 * telling the walk, which keeps the pass; it writes to nothing else. Every door leaves one plain line the console
 * prints after the run, so the visitor reads why the city stayed shut. Nothing here bypasses the Ring-0 gate or the
 * elite tier: the exam has no write surface, and Crimson Noir Script reaches it only through the host the console hands
 * it.
 * What breaks if it is removed? The exit program's three words have nothing behind them: the walk ends only at the console.
 */
import { PROGRAM, STAGES, type Stage } from '../../09_Cognition/firstWalk.ts'
import type { ExamBridge } from '../terminal/bridge.ts'

/** What the exam reads and tells; the host (App.tsx) builds it over the engine, the recruiter and the walk. */
export interface ExamHost {
  /** The host's vouch that the page's outbound primitives are held to this machine (airgap.ts airgapInstalled). */
  contained(): boolean
  /** The Ring-0 audit has not panicked (the realm is standing). */
  standing(): boolean
  /** The laws the kernel enforces, in rank order (bridge.laws()). */
  laws(): readonly { readonly id: number; readonly title: string }[]
  /** The gate's checks by name, in its order (operator.ts GATE_CHECK_NAMES; the gate itself stays with its three keepers). */
  checks(): readonly string[]
  /**
   * Sets `n` sub-agents to work for the role through the page's one team runner (App.tsx: dispatch.ts swarmTeam, then
   * TeamRunner.dispatch and one tick), replacing any team at work. Called only while the page is contained and the
   * realm stands, with 1 <= n <= SPAWN_MAX.
   */
  swarm(n: number, role: string): ExamSwarm
  /** A number drawn once per page load (crypto.getRandomValues), so a seal never outlives the page. */
  nonce: number
  /** The step the walk is on: null when the walk is off or passed. */
  stage(): Stage | null
  /** Whether the walk is on at all this visit (firstWalkStore.ts needsFirstWalk). */
  on(): boolean
  /** A door opened: the walk hears of it (09_Cognition/firstWalk.ts WalkEvent). */
  note(e: 'seal' | 'swarm' | 'unlock'): void
}

/** What a swarm opened, as the team runner counts it after the lanes' first tick. */
export interface ExamSwarm {
  /** Lanes still running after their first tick: the swarm. */
  readonly running: number
  /** Lanes opened, running or isolated. */
  readonly opened: number
  /** The workplaces they were dealt round (all sixteen from sixteen sub-agents up; fewer reach the first desks only). */
  readonly desks: number
  /** The lanes of the team this one replaced (0 when none was at work). */
  readonly replaced: number
  /** The desks this map has no room for (their lanes read around where the player started, and nobody is asked over for them). */
  readonly missing: readonly string[]
}

/** The roles the exit program may name: the sub-agents go to the workplaces' desks (06_Make_Decisions/dispatch.ts). */
export const EXAM_ROLES: readonly string[] = Object.freeze(['sim2real_workplaces'])

/** The most sub-agents one call sets to work: the team runner's cap (06_Make_Decisions/dispatch.ts TEAM_MAX; a test pins the two equal). */
export const SPAWN_MAX = 32

/** FNV-1a over a string, 32 bits (the seal's hash; 0 is reserved for "does not hold"). */
export function fnv1a(text: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

/** What a seal is made of; `sealOf` gives 0 unless every part holds. */
export interface SealParts {
  contained: boolean
  standing: boolean
  laws: readonly { readonly id: number; readonly title: string }[]
  checks: readonly string[]
  nonce: number
}

/** The seal over the kernel's live state: 0 when any part fails, else a nonzero 32-bit hash of all of them. */
export function sealOf(p: SealParts): number {
  if (!p.contained || !p.standing) return 0
  if (p.laws.length !== 4 || p.checks.length !== 15) return 0
  const text = [
    `nonce:${p.nonce >>> 0}`,
    ...p.laws.map((l) => `law:${l.id}:${l.title}`),
    ...p.checks.map((c) => `check:${c}`),
    'contained', 'standing',
  ].join('\n')
  const h = fnv1a(text)
  return h === 0 ? 1 : h
}

/** Why the realm does not hold (the page uncontained, or the audit panicked), in one clause; null while it holds. */
export function heldWhy(p: Pick<SealParts, 'contained' | 'standing'>): string | null {
  if (!p.contained) return 'the page is not contained (the host has not vouched for the air gap)'
  if (!p.standing) return 'the Ring-0 audit has panicked: the realm is halted'
  return null
}

/** Why a seal is 0, in one clause. */
export function sealWhy(p: Pick<SealParts, 'contained' | 'standing' | 'laws' | 'checks'>): string | null {
  const held = heldWhy(p)
  if (held !== null) return held
  if (p.laws.length !== 4) return `${p.laws.length} laws where four are expected`
  if (p.checks.length !== 15) return `${p.checks.length} checks where fifteen are expected`
  return null
}

const hex = (n: number): string => (n >>> 0).toString(16).padStart(8, '0')

/** The exam over its host. */
export function createExam(host: ExamHost): ExamBridge {
  let report: string[] = []
  const say = (line: string): void => { report.push(line) }
  const parts = (): SealParts => ({ contained: host.contained(), standing: host.standing(), laws: host.laws(), checks: host.checks(), nonce: host.nonce })
  const live = (): number => sealOf(parts())
  const off = (): never => { throw new Error('the first walk is not on this visit: ?tutorial=1 starts it') }

  return Object.freeze({
    verifyRing0(): number {
      if (!host.on()) off()
      const p = parts()
      const seal = sealOf(p)
      if (seal === 0) {
        say(`verify_ring0: seal 0, ${sealWhy(p) ?? 'something does not hold'}`)
        return 0
      }
      say(`verify_ring0: seal ${hex(seal)} over ${p.laws.length} laws, ${p.checks.length} checks, contained, realm standing`)
      host.note('seal')
      return seal
    },
    spawnSubagents(n: number, role: string): number {
      if (!host.on()) off()
      if (!EXAM_ROLES.includes(role)) throw new Error(`spawn_subagents: unknown role '${role}': ${EXAM_ROLES.join(', ')}`)
      const want = Number.isFinite(n) ? Math.floor(n) : 0
      if (want <= 0) {
        say(`spawn_subagents: nobody asked for (${n} is not a swarm)`)
        return 0
      }
      // The gate would isolate every lane at once: nothing is opened, and the seal says the same.
      const held = heldWhy({ contained: host.contained(), standing: host.standing() })
      if (held !== null) {
        say(`spawn_subagents: 0 of ${want} set to work for ${role}: ${held}; nothing was opened`)
        return 0
      }
      const r = host.swarm(Math.min(want, SPAWN_MAX), role)
      const running = Math.max(0, Math.floor(r.running))
      const isolated = Math.max(0, r.opened - running)
      // The workplaces this map has a room for: a desk without one reads around where the player started, and nobody is
      // asked over for it (a surveyed region has none at all).
      const placed = Math.max(0, r.desks - r.missing.length)
      const where = placed === 0
        ? 'reading the city around where you started (this map has no workplaces, so nobody is asked over)'
        : `one lane each across ${placed} ${placed === 1 ? 'workplace' : 'workplaces'}`
      const also = [
        ...(want > SPAWN_MAX ? [`a team holds at most ${SPAWN_MAX}`] : []),
        ...(isolated ? [`${isolated} isolated at once (lanes ledger says why)`] : []),
        ...(r.replaced ? [`it replaces the team of ${r.replaced} that was at work`] : []),
        ...(placed > 0 && r.missing.length ? [`this map has no room for ${r.missing.length === 1 ? 'one desk' : `${r.missing.length} desks`}, whose lanes read around where you started`] : []),
        ...(placed > 0 ? ['anyone within earshot with a desk’s skill is asked over too while you are on foot'] : []),
      ]
      if (running === 0) {
        say(`spawn_subagents: 0 of ${want} set to work for ${role}: ${r.opened} opened and every one isolated at once (lanes ledger says why)`)
        return 0
      }
      say(`spawn_subagents: ${running} of ${want} sub-agents at work for ${role}, ${where}${also.length ? `; ${also.join('; ')}` : ''} (lanes shows them)`)
      host.note('swarm')
      return running
    },
    unlockCity(seal: number, swarm: number): boolean {
      if (!host.on()) off()
      const stage = host.stage()
      if (stage === null) {
        say('unlock_city: the city is already yours')
        return true
      }
      // No step is skipped: before the last one, the program says where the walk is and opens nothing.
      if (stage !== 'console') {
        say(`unlock_city: refused, the first walk is on stage ${STAGES.indexOf(stage) + 1} of ${STAGES.length} (${stage}); every stage comes first, and the city opens on the last one, the console`)
        return false
      }
      const now = live()
      if ((seal >>> 0) === 0 || (seal >>> 0) !== now) {
        say(now === 0 ? `unlock_city: refused, the seal does not hold now (${sealWhy(parts()) ?? 'something does not hold'})` : 'unlock_city: refused, that is not this session’s seal: verify_ring0() gives it')
        return false
      }
      if (!(swarm >= 1)) {
        say('unlock_city: refused, a swarm of 0: no sub-agent is at work; run spawn_subagents again (lanes says why)')
        return false
      }
      host.note('unlock')
      say('unlock_city: the city is yours')
      return true
    },
    report() {
      const r = report
      report = []
      return r
    },
    status() {
      if (!host.on()) return 'tutorial: the first walk is off this visit (?tutorial=1 starts it)'
      const s = host.stage()
      if (s === null) return 'tutorial: the first walk is passed: the city is yours'
      return `tutorial: the first walk, stage ${STAGES.indexOf(s) + 1} of ${STAGES.length} (${s}); every stage comes first, and it ends when you reach the console on the last one`
    },
    program: () => PROGRAM,
  })
}
