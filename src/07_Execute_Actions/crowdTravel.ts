// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? A generated region's crowd walks one street window of 640 m; this is the realm's side of
 * moving it with the players (simCore.ts drives it once a crowd step). Once the last move shows in a readback, it asks
 * where the window goes for the players (crowdWindow.ts follow: a block at a time), plans the move from that readback
 * (crowdReseat.ts planMove: who is set down, re-aimed, rested or woken, all out of sight) and hands it to the crowd
 * (CrowdSensor.recenter). A teleport of a lone player past where the window can follow waits (the landing hold) while
 * a cut sets the crowd down round the destination; it lands in the step whose readback first shows the cut, so the
 * first state with the player there is the first whose people are there (after LANDING_S whatever the crowd says: a
 * crowd that stalled; the cut, once planned, has LANDING_S of its own). A cut moves people wherever it likes, so it is
 * only ever taken while every player is held, whom nobody sees: a lone player, or a shared screen's players taken
 * together (a teleport that names every player's spot, as Visit does). Everywhere else the window moves out of every
 * player's sight: a block at a time as they walk, or straight to where they stand when they got there some other way
 * (a second player who left the screen, a hold that gave up on a stalled crowd). A shared screen's window keeps the
 * crowd's end past the 160 m its players see people (REGION_REACH_SPLIT) while they stand within some 230 m of each
 * other along an axis (240 m in steps of 1/30 s; crowdTravel.test.ts measures both, driving near a car's top speed):
 * further apart it follows later, and the one in front sees where the crowd ends (at 320 m apart, 75 m or more
 * ahead); one of them taken further alone (a console's or a script's teleport) walks empty streets until the others
 * come, and none of them is taken anywhere alone while a teleport holds them all (simCore.ts). Any teleport waits while a move is on
 * its way (inFlight), so nobody it sets down out of the old spot's sight comes into view after the player arrives.
 * What breaks if it is removed? The crowd stays round the start: walk off and the streets empty.
 */
import { CITY } from '../01_Initialize_World/city.ts'
import type { Workplace } from '../01_Initialize_World/interiors.ts'
import { SEG, type StreetGrid } from '../01_Initialize_World/region/streets.ts'
import type { CarState } from '../03_Spawn_Agents/crowdCompute.ts'
import { ROW_FLOATS } from '../03_Spawn_Agents/crowdRows.ts'
import { HIDE, HIDE_SPLIT, planMove } from '../03_Spawn_Agents/crowdReseat.ts'
import type { CrowdSensor, CrowdWindow as WindowStamp } from '../03_Spawn_Agents/crowdSensor.ts'
import { CrowdWindow, type WindowCorner } from '../03_Spawn_Agents/crowdWindow.ts'

const P = CITY.pitch
/** After a move the planner refused, how long before another is planned, s (a plan is a pass over the whole crowd). */
export const RETRY_S = 0.25
/**
 * The longest a teleport past the window's reach waits for its cut to be planned, and then for the cut to show, s of
 * simulated time each: a crowd that stalled. A cut normally shows in three to six states (planned two steps on, read
 * back one to three later); a phone at 5 fps steps 0.1 s at a time, so half a second could pass before it shows, and a
 * hold that gave up then would land the player first and set the crowd down round them after, in their sight. A cut
 * waits to be planned while the window's last move is still on its way, which takes as long again: so the cut's own
 * wait starts when it is planned.
 */
export const LANDING_S = 2

/**
 * Where a held teleport goes: player 1's spot, and on a shared screen, where a teleport takes everyone (engine.ts
 * goHome), every other player's spot in order (players 2, 3, 4).
 */
export interface Landing {
  readonly x: number
  readonly z: number
  readonly y?: number
  readonly party?: readonly { readonly x: number; readonly z: number }[]
}

const NONE: readonly number[] = Object.freeze([])

/** The travelling window of one region's crowd: where it stands, and the moves and cuts that take it on. */
export class CrowdTravel {
  readonly window: CrowdWindow
  /** The start window's people per walkable segment, which every window it moves to is held to (planMove density). */
  readonly density: number
  readonly agentCount: number
  #at: WindowStamp
  readonly #rows: Float32Array
  #retryAt = -Infinity
  /**
   * The held teleport: where it goes, when it lands whatever the crowd says, the epoch of its cut once planned, the
   * crowd step its cut waits past, and where the player goes on to once it has landed (a second far teleport that came
   * after its cut was planned).
   */
  #landing: { to: Landing; until: number; epoch: number | null; after: number; next: Landing | null } | null = null

  /**
   * `map`: the whole map's street grid (SimInit.crowdMap); `rooms`: the region's workplaces, as the crowd was built
   * with them; `boot`: the window the crowd started in (SimInit.streets).
   */
  constructor(map: StreetGrid, rooms: readonly Workplace[], boot: StreetGrid, agentCount: number) {
    this.window = new CrowdWindow(map, rooms)
    this.agentCount = agentCount
    this.#at = Object.freeze({ k0: boot.originX / P, m0: boot.originZ / P, epoch: 0 })
    let walkable = 0
    for (const b of boot.h) if (b & SEG.walk) walkable++
    for (const b of boot.v) if (b & SEG.walk) walkable++
    this.density = walkable > 0 ? (agentCount - 1) / walkable : 0
    this.#rows = new Float32Array(Math.max(1, agentCount - 1) * ROW_FLOATS)
  }

  /** The window the crowd was last moved to (it shows in a readback a step or two later). */
  get at(): WindowStamp {
    return this.#at
  }

  /** The teleport held for its cut, or null. */
  get landing(): Landing | null {
    return this.#landing?.to ?? null
  }

  /** Whether a lone player at (x, z) stands where the window cannot follow in one step: a cut. */
  isJump(x: number, z: number): boolean {
    const to = this.window.recentre({ x, z })
    return Math.abs(to.k0 - this.#at.k0) > 1 || Math.abs(to.m0 - this.#at.m0) > 1
  }

  /**
   * Whether the last move is still on its way: made, and not yet in the crowd's newest readback (the frame a state
   * carries). The people it sets down stand out of sight of where the players were when it was planned; a player
   * taken somewhere else before it shows would see them appear, so a teleport waits for it (simCore.ts).
   */
  inFlight(crowd: CrowdSensor | null): boolean {
    const e = crowd?.readout?.window?.epoch
    return e !== undefined && e < this.#at.epoch
  }

  /**
   * A lone player taken to `to`, or a shared screen's players taken together (`to.party`; one player of several alone
   * is never held: the caller teleports them at once): 'now' when the teleport goes at once, 'held' when it waits for a
   * cut (the caller lets the recruits go). `seq`: the last
   * crowd step dispatched; a new cut waits for the step after the next, whose apply pass comes after the step that read
   * the summons gone.
   * - Within the window's reach, with no cut on its way: at once (and a held teleport whose cut is not planned yet is
   *   dropped: the window is still where it was).
   * - Past its reach, with no cut on its way: held. A held teleport whose cut is not planned yet takes the new spot and
   *   keeps its own deadline and wait, so teleports sent every step still land (on the newest spot).
   * - While a cut is on its way (planned, not yet shown), the window already belongs to that landing: a spot within its
   *   reach becomes the landing's own; one past it waits until the landing has landed, then is held in turn. Either way
   *   the player stands among people in every state: at the start until the cut shows, then where it set people down.
   */
  teleport(to: Landing, time: number, seq: number): 'now' | 'held' {
    const at = Object.freeze({ ...to })
    const L = this.#landing
    if (L && L.epoch !== null) {
      if (this.isJump(to.x, to.z)) L.next = at
      else { L.to = at; L.next = null }
      return 'held'
    }
    if (!this.isJump(to.x, to.z)) {
      this.#landing = null
      return 'now'
    }
    this.#landing = L ? { ...L, to: at } : { to: at, until: time + LANDING_S, epoch: null, after: seq, next: null }
    return 'held'
  }

  /**
   * Before crowd step `seq` is dispatched: a held teleport's cut, or the move the players' anchors ask for, planned from
   * the newest readback once it shows the last move. `anchors`: every player's (the car they drive, or their body);
   * `protect`: who no row may name; `cars`: the fleet as the crowd senses it. Returns the cars to hold a step (fleet
   * indices: someone was set down near them).
   */
  step(crowd: CrowdSensor, seq: number, anchors: () => readonly { x: number; z: number }[], protect: () => ReadonlySet<number>, cars: () => readonly CarState[], time: number): readonly number[] {
    const r = crowd.readout
    if (!crowd.recenter || !r?.window || r.window.epoch !== this.#at.epoch) return NONE
    const L = this.#landing
    if (L) {
      if (L.epoch !== null || seq <= L.after + 1) return NONE
      const plan = planMove(this.window, this.#at, this.window.recentre(L.to), {
        agentCount: this.agentCount, xz: r.xz, anchors: [L.to, ...(L.to.party ?? [])], protect: protect(), cars: cars(), cut: true, density: this.density, rows: this.#rows,
      })
      if (!plan) return NONE
      // The cut's own wait: the teleport's may have gone on a move still on its way when it came.
      L.until = Math.max(L.until, time + LANDING_S)
      return this.#apply(crowd, plan, L)
    }
    if (time < this.#retryAt) return NONE
    const at = anchors()
    if (at.length === 0) return NONE
    const solo = at.length === 1
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity
    for (const a of at) { x0 = Math.min(x0, a.x); x1 = Math.max(x1, a.x); z0 = Math.min(z0, a.z); z1 = Math.max(z1, a.z) }
    const centre = { x: (x0 + x1) / 2, z: (z0 + z1) / 2 }
    if (!Number.isFinite(centre.x) || !Number.isFinite(centre.z)) return NONE
    const input = { agentCount: this.agentCount, xz: r.xz, anchors: at, protect: protect(), cars: cars(), density: this.density, rows: this.#rows, hide: solo ? HIDE : HIDE_SPLIT }
    const tries: WindowCorner[] = []
    // Players who got further than a step away some other way than a held teleport (a second player who left the
    // screen, a hold that gave up on a stalled crowd): the window goes straight to them, out of everyone's sight as a
    // step is (whoever it leaves stands past the new window, over 300 m from its centre), and never by a cut, which
    // someone not held would see. A driver's car is never put back that far (simCore.ts recover).
    if (this.isJump(centre.x, centre.z)) tries.push(this.window.recentre(centre))
    const next = this.window.follow(this.#at, centre)
    if (next !== this.#at) {
      tries.push(next)
      // A step on both axes the planner refuses may still go on one of them.
      if (next.k0 !== this.#at.k0 && next.m0 !== this.#at.m0) tries.push({ k0: next.k0, m0: this.#at.m0 }, { k0: this.#at.k0, m0: next.m0 })
    }
    if (tries.length === 0) return NONE
    for (const to of tries) {
      const plan = planMove(this.window, this.#at, to, input)
      if (plan) return this.#apply(crowd, plan, null)
    }
    this.#retryAt = time + RETRY_S
    return NONE
  }

  #apply(crowd: CrowdSensor, plan: ReturnType<typeof planMove>, landing: { epoch: number | null } | null): readonly number[] {
    if (!plan) return NONE
    crowd.recenter!(plan.move)
    this.#at = plan.move.window
    if (landing) landing.epoch = plan.move.window.epoch
    return plan.holdCars
  }

  /**
   * As a step ends: the held teleport, when it lands now (its cut shows in the crowd's newest readback, which the
   * state about to leave carries as its frame, or LANDING_S has passed); null otherwise. A teleport that waited for it
   * is held from here (`seq`: the last crowd step dispatched).
   */
  land(crowd: CrowdSensor | null, time: number, seq: number): Landing | null {
    const L = this.#landing
    if (!L) return null
    const shown = L.epoch !== null && (crowd?.readout?.window?.epoch ?? -1) >= L.epoch
    // The realm's clock is a sum of steps: a microsecond's grace, so LANDING_S of steps is LANDING_S.
    if (!shown && time + 1e-6 < L.until) return null
    this.#landing = L.next ? { to: L.next, until: time + LANDING_S, epoch: null, after: seq, next: null } : null
    return L.to
  }
}
