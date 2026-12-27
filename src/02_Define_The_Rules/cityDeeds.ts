// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the rule for the deeds the city pays by distance: so many metres driven by the
 * operator's own hands earn a Piloting check, and so many walked on their own feet earn one in Architecture and
 * commerce (the city seen from its pavements). Before it, the only deeds a visitor could do without a keyboard were a
 * car's door and a menu item, so playing the city on a phone or with a pad earned next to nothing. The meters are one
 * flat Float64Array (a metre count per deed), and the rule is two steps: `cover` adds the metres one audited step
 * moved the operator and says when a deed is owed, and `settle` takes the keeper's answer. A check that was made
 * starts the count again; one the keeper refused (the skill rests, or the round has no action left) is asked again a
 * short way on, never banked, so a long drive pays as the keeper's pace allows and not in a burst afterwards.
 * Pure: no clock, no storage, no DOM. The engine decides which metres are the operator's own (engine.ts received()).
 * What breaks if it is removed? Driving and walking earn nothing, and the progression is the console's again.
 */
import type { OperatorSkill } from './progression.ts'

/** The deeds paid by distance, in the meters' order. */
export const DISTANCE_DEEDS = Object.freeze(['drive', 'walk'] as const)
export type DistanceDeed = (typeof DISTANCE_DEEDS)[number]

/** A meter's index. */
export const DEED = Object.freeze({ drive: 0, walk: 1 } as const satisfies Record<DistanceDeed, number>)

/** The skill each deed earns a check in: Piloting at the wheel, Architecture and commerce on foot. */
export const DEED_SKILL: readonly OperatorSkill[] = Object.freeze(['piloting', 'commerce'] as const)

/**
 * Metres to a deed. A car at the posted limit covers the drive in about twenty seconds, a walker the walk in a minute
 * and a runner in under half of one, so the keeper's pace (a skill earns again a minute after its last check) is what
 * spaces the checks, and the distance is what makes each one a deed.
 */
export const DEED_METRES: readonly number[] = Object.freeze([250, 120])

/** How much farther a refused deed waits before it is asked again, m. */
export const DEED_RETRY_M = 20

/** The longest stretch one step may add, m: a step is a twentieth of a second at most, so more is a jump, not a move. */
export const DEED_STEP_MAX_M = 8

export type DeedMeters = Float64Array

/** New meters, every count at zero. */
export const newDeedMeters = (): DeedMeters => new Float64Array(DISTANCE_DEEDS.length)

/**
 * Adds `metres` the operator's own input moved them in one step to deed `d`'s meter, and returns whether the deed is
 * owed now. The meter never runs past the deed's distance, so nothing is banked beyond the one deed owed. A stretch
 * that is not a positive finite number, or longer than a step can be, adds nothing.
 */
export function cover(m: DeedMeters, d: number, metres: number): boolean {
  const need = DEED_METRES[d]
  if (need === undefined) return false
  if (metres > 0 && metres <= DEED_STEP_MAX_M) m[d] = Math.min(need, m[d] + metres)
  return m[d] >= need
}

/**
 * The keeper's answer to a deed that was owed: `made` (a check was rolled, whatever it paid) starts the count again;
 * otherwise the deed is asked again DEED_RETRY_M farther on.
 */
export function settle(m: DeedMeters, d: number, made: boolean): void {
  const need = DEED_METRES[d]
  if (need === undefined) return
  m[d] = made ? 0 : Math.max(0, need - DEED_RETRY_M)
}
