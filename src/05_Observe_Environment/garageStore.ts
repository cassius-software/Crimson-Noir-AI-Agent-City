// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It remembers the operator's garage: one build (07_Execute_Actions/carBuild.ts) for each
 * kind of vehicle they have had the workshop change, kept in this browser's localStorage under a key of its own beside
 * the look's (lookStore.ts) and the profile's, as the packed words of each build. Every storage access is guarded the
 * same way, so a private window, blocked site data or a file:// quirk reads as an empty garage (every car as it came)
 * and a write is a no-op; and every stored build goes through unpackBuild and is fitted to its kind on the way in, so
 * nothing a page once wrote, or a hand once edited, can put on a car what the workshop does not make for that body.
 * What breaks if it is removed? A build is lost when the page closes, and the garage card has nowhere to keep one.
 */
import { VEHICLE_KINDS, type VehicleKind } from '../07_Execute_Actions/car.ts'
import { fitBuild, isStock, packBuild, unpackBuild, type Build } from '../07_Execute_Actions/carBuild.ts'
import type { ProfileStore } from './profile.ts'

/** Keyed by the package id like the profile and the look. `v` is the layout: 1, the builds as carBuild.ts packs them. */
export const GARAGE_KEY = 'civic-simulation:garage:v1'
export const GARAGE_RECORD_VERSION = 1
/** A stored value longer than this is corrupt, not a garage (eleven builds of eight words are a few hundred bytes). */
const RAW_MAX = 4096

/** The garage: the build of each kind that has one; a kind not named is as the car came. */
export type Garage = { readonly [K in VehicleKind['id']]?: Build }

/** No builds: every kind as it came. */
export const EMPTY_GARAGE: Garage = Object.freeze({})

const KIND_IDS: readonly VehicleKind['id'][] = VEHICLE_KINDS.map((k) => k.id)

/** localStorage, or null where the page may not use it (reading the property itself can throw). */
function browserStore(): ProfileStore | null {
  try { return (globalThis as { localStorage?: ProfileStore }).localStorage ?? null } catch { return null }
}

/** `garage` with `kind`'s build set (a stock build takes the kind out). The build is fitted to the kind first. */
export function withGarageBuild(garage: Garage, kind: VehicleKind['id'], build: Build): Garage {
  if (!KIND_IDS.includes(kind)) return garage
  const fitted = fitBuild(build, kind)
  const next: { [K in VehicleKind['id']]?: Build } = { ...garage }
  if (isStock(fitted)) delete next[kind]
  else next[kind] = fitted
  return Object.freeze(next)
}

/**
 * The saved garage: empty when there is none, storage is unavailable or the entry is not a garage. A kind whose words
 * are not a build is left as it came and the rest are kept; a build is fitted to its kind.
 */
export function loadGarage(store: ProfileStore | null = browserStore()): Garage {
  if (!store) return EMPTY_GARAGE
  let raw: string | null
  try { raw = store.getItem(GARAGE_KEY) } catch { return EMPTY_GARAGE }
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > RAW_MAX) return EMPTY_GARAGE
  let data: unknown
  try { data = JSON.parse(raw) } catch { return EMPTY_GARAGE }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return EMPTY_GARAGE
  const { v, builds } = data as { v?: unknown; builds?: unknown }
  if (v !== GARAGE_RECORD_VERSION || !builds || typeof builds !== 'object' || Array.isArray(builds)) return EMPTY_GARAGE
  let garage: Garage = EMPTY_GARAGE
  for (const kind of KIND_IDS) {
    const words = (builds as Record<string, unknown>)[kind]
    if (!Array.isArray(words)) continue
    const build = unpackBuild(words as number[])
    if (build) garage = withGarageBuild(garage, kind, build)
  }
  return garage
}

/** Saves the garage. Never throws: quota, private mode and blocked storage are silent no-ops. Returns whether it was written. */
export function saveGarage(garage: Garage, store: ProfileStore | null = browserStore()): boolean {
  if (!store) return false
  const builds: Record<string, number[]> = {}
  for (const kind of KIND_IDS) {
    const b = garage[kind]
    if (b && !isStock(b)) builds[kind] = packBuild(fitBuild(b, kind))
  }
  try { store.setItem(GARAGE_KEY, JSON.stringify({ v: GARAGE_RECORD_VERSION, builds })) } catch { return false }
  return true
}

/** Forgets the saved garage (no-op without storage): every car is as it came on the next visit. */
export function clearGarage(store: ProfileStore | null = browserStore()): void {
  if (!store) return
  try { store.removeItem(GARAGE_KEY) } catch { /* storage unavailable */ }
}
