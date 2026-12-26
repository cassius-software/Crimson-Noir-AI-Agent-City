// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It keeps the looks the visitor put by to wear again: eight places, each empty or a name
 * and a Look (03_Spawn_Agents/look.ts), in this browser's localStorage under a key of their own, beside the look worn
 * now (lookStore.ts) and separate from it, so trying something on never touches what was put by. Every storage access
 * is guarded like the worn look's: where the page may not use storage the places work for this visit and are gone with
 * it; where two tabs of the page are open, each reads the other's change before it writes its own (refresh). Every stored look goes through validateLook on the way in, place by place, so one bad entry is one empty place
 * and the others stay. A name is the visitor's words for the look, held to what the page can show (the conduct screen,
 * as 08_Swarm/roster.ts holds an agent's), and a look saved without one is called by its place ('look 3'): the page
 * never makes a name out of how someone looks. `savedLooksBridge` is the console's `look save`, `saved`, `wear` and
 * `forget` over the same places the card shows. Pure: no DOM, no engine, no clock.
 * What breaks if it is removed? One look is all anyone can keep: the next change overwrites it, and the card and the
 * console have nowhere to put one by.
 */
import { screen } from '../02_Define_The_Rules/conduct.ts'
import { formatLookCode, validateLook, type Look } from '../03_Spawn_Agents/look.ts'
import type { LookBridge } from '../07_Execute_Actions/terminal/bridge.ts'
import { sanitizeName, type ProfileStore } from './profile.ts'

/** Eight places: a rail, not an archive. */
export const SAVED_LOOK_SLOTS = 8
/** Longest name, once trimmed and with its inner spaces folded (as long as a visitor's own name may be). */
export const SAVED_NAME_MAX = 24
/** Where the places are kept (keyed by the package id, like the worn look). */
export const SAVED_LOOKS_KEY = 'civic-simulation:looks:v1'
/** The record's layout: 1 is `looks`, a list of eight, each null or a name and a look. */
export const SAVED_LOOKS_VERSION = 1
/** A stored value longer than this is not read at all; eight looks are a few kilobytes, and a longer entry fails on its own. */
const RAW_MAX = 1024 * 1024

export interface SavedLook { readonly name: string; readonly look: Look }

/** A place as it is held: `withheld` is a stored name not shown now (refused by the screen, or taken), kept as it was. */
interface Place extends SavedLook { readonly withheld?: string }

/** localStorage, or null where the page may not use it (reading the property itself can throw). */
function browserStore(): ProfileStore | null {
  try { return (globalThis as { localStorage?: ProfileStore }).localStorage ?? null } catch { return null }
}

const FULL = 'all eight places are taken: name one to replace it, or forget one'
const key = (name: string): string => name.toLowerCase()
/** A name as typed, folded: trimmed, inner spaces one space, a phone's curly apostrophe the plain one. */
const folded = (raw: string): string => raw.normalize('NFC').replace(/[\u2018\u2019\u02BC]/g, "'").replace(/\s+/gu, ' ').trim()

/** Why a folded name has not the shape of one, or null when it has (the screen is asked apart: savedNameProblem). */
function shapeProblem(name: string): string | null {
  if (!name) return 'a look needs a name'
  if (name.length > SAVED_NAME_MAX) return `a look's name is at most ${SAVED_NAME_MAX} characters`
  // sanitizeName drops what shows as nothing and trims stacked marks: a name it would change is not one to keep.
  if (!/^[\p{L}\p{M}\p{Nd}' -]+$/u.test(name) || !/[\p{L}\p{Nd}]/u.test(name) || sanitizeName(name) !== name) return "a look's name is letters, digits, spaces, hyphens and apostrophes"
  if (/^[\p{Nd} ]+$/u.test(name)) return "a look's name cannot be only a number: a number is a place"
  return null
}

/** Why a name cannot be kept, in plain words, or null when it can (whether it is taken is for SavedLooks to say). */
export function savedNameProblem(raw: string): string | null {
  const name = folded(raw)
  return shapeProblem(name) ?? (screen(name).admissible ? null : 'not a name the city can keep: business-casual, please')
}

/** The record as it is stored, or null: none, or a store the page may not read. */
function storedRecord(store: ProfileStore | null): string | null {
  try { return store?.getItem(SAVED_LOOKS_KEY) ?? null } catch { return null }
}

/** The places read back: always eight. A look outside the wardrobe or a name that is no name is an empty place. */
function loadPlaces(raw: string | null): (Place | null)[] {
  const places: (Place | null)[] = Array.from({ length: SAVED_LOOK_SLOTS }, () => null)
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > RAW_MAX) return places
  let data: unknown
  try { data = JSON.parse(raw) } catch { return places }
  if (!data || typeof data !== 'object') return places
  const { v, looks } = data as { v?: unknown; looks?: unknown }
  if (v !== SAVED_LOOKS_VERSION || !Array.isArray(looks)) return places
  // A name the screen now refuses, or one an earlier place has, is not the look's fault: the look stays, called by its
  // place, and the stored name stays in the record, so what the screen admits again comes back as it was.
  const unnamed: { slot: number; look: Look; withheld: string }[] = []
  for (let slot = 0; slot < SAVED_LOOK_SLOTS; slot++) {
    const entry = looks[slot] as { name?: unknown; look?: unknown } | null | undefined
    if (!entry || typeof entry !== 'object' || typeof entry.name !== 'string' || entry.name.length > SAVED_NAME_MAX * 4) continue
    const name = folded(entry.name)
    const look = shapeProblem(name) ? null : validateLook(entry.look)
    if (!look) continue
    if (!screen(name).admissible || taken(places, name) >= 0) unnamed.push({ slot, look, withheld: name })
    else places[slot] = Object.freeze({ name, look })
  }
  for (const { slot, look, withheld } of unnamed) places[slot] = Object.freeze({ name: placeName(places, slot), look, withheld })
  return places
}

/** The place whose look has that name (without regard to case), or -1. */
const taken = (places: readonly (Place | null)[], name: string): number => places.findIndex((p) => p !== null && key(p.name) === key(name))

/** The name a look has when none is given: its place's ('look 3'), or the next number no other place's look has. */
function placeName(places: readonly (Place | null)[], slot: number): string {
  for (let n = slot + 1; ; n++) {
    const at = taken(places, `look ${n}`)
    if (at < 0 || at === slot) return `look ${n}`
  }
}

/** The eight places as the page uses them; every change is kept in `store` where there is one, and for the visit where there is not. */
export class SavedLooks {
  readonly #store: ProfileStore | null
  readonly #listeners = new Set<() => void>()
  #places: (Place | null)[]
  /** What slots() hands out: one frozen list until the next change, so React can compare it by identity. */
  #shown: readonly (SavedLook | null)[]
  /** The record as this page last read or wrote it: a stored one that differs is another tab's. */
  #record: string | null

  constructor(store: ProfileStore | null = browserStore()) {
    this.#store = store
    this.#record = storedRecord(store)
    this.#places = loadPlaces(this.#record)
    this.#shown = this.#show()
  }

  /**
   * Reads the places again if another tab of the page changed them. The host calls it when the browser says so (its
   * `storage` event), and every change below calls it first, so a look saved here never drops one saved there.
   */
  refresh(): void {
    const record = storedRecord(this.#store)
    if (record === this.#record) return
    this.#record = record
    this.#places = loadPlaces(record)
    this.#shown = this.#show()
    this.#tell()
  }

  /** The eight places, first to last: each a name and a look, or null. The same list until something changes. */
  slots(): readonly (SavedLook | null)[] { return this.#shown }

  /**
   * The place (0 to 7, an index into slots()) whose look has that name, without regard to case, or the place a number
   * 1 to 8 names, when a look is there; -1 for none.
   */
  find(nameOrNumber: string): number {
    const word = folded(nameOrNumber)
    if (/^\d+$/.test(word)) return this.#places[Number(word) - 1] ? Number(word) - 1 : -1
    return word ? taken(this.#places, word) : -1
  }

  /**
   * Keeps `look` and returns the place (0 to 7) it went to: `slot`, whose look it replaces (keeping its name when none
   * is given), or the first free one. Without a name it is called by its place. Throws the reason it cannot.
   */
  save(look: Look, name?: string, slot?: number): number {
    const valid = validateLook(look)
    if (!valid) throw new Error('not a look from this wardrobe')
    if (slot !== undefined) this.#check(slot)
    this.refresh()
    // The name's own trouble is said before the places', so a name is never typed twice for nothing.
    const given = name === undefined ? null : this.#name(name, slot ?? -1)
    const at = slot ?? this.#places.indexOf(null)
    if (at < 0) throw new Error(FULL)
    const was = this.#places[at]
    this.#places[at] = Object.freeze(given === null && was ? { ...was, look: valid } : { name: given ?? placeName(this.#places, at), look: valid })
    this.#keep()
    return at
  }

  /** Gives the look in place `slot` (0 to 7) another name; throws the reason it cannot. */
  rename(slot: number, name: string): void {
    this.#check(slot)
    this.refresh()
    const was = this.#places[slot]
    if (!was) throw new Error(`there is no look in place ${slot + 1}`)
    const next = this.#name(name, slot)
    if (next === was.name && was.withheld === undefined) return
    this.#places[slot] = Object.freeze({ name: next, look: was.look })
    this.#keep()
  }

  /** Empties place `slot` (0 to 7) and returns what was there, or null: save(was.look, was.name, slot) puts it back. */
  remove(slot: number): SavedLook | null {
    this.refresh()
    const was = this.#places[slot] ?? null
    if (!was) return null
    const { name, look } = was
    this.#places[slot] = null
    this.#keep()
    return Object.freeze({ name, look })
  }

  /** Told once of every change. Returns the unsubscribe. */
  onChange(listener: () => void): () => void {
    this.#listeners.add(listener)
    return () => { this.#listeners.delete(listener) }
  }

  #check(slot: number): void {
    if (!Number.isInteger(slot) || slot < 0 || slot >= SAVED_LOOK_SLOTS) throw new Error(`the places are numbered 1 to ${SAVED_LOOK_SLOTS}`)
  }

  /** The name as it is kept, for the look in place `slot` (-1: a new one); throws the reason it cannot be. */
  #name(raw: string, slot: number): string {
    const problem = savedNameProblem(raw)
    if (problem) throw new Error(problem)
    const name = folded(raw)
    const at = taken(this.#places, name)
    if (at >= 0 && at !== slot) throw new Error(`there is already a look named '${this.#places[at]!.name}'`)
    return name
  }

  #show(): readonly (SavedLook | null)[] {
    return Object.freeze(this.#places.map((p) => p && Object.freeze({ name: p.name, look: p.look })))
  }

  #keep(): void {
    this.#shown = this.#show()
    const record = JSON.stringify({ v: SAVED_LOOKS_VERSION, looks: this.#places.map((p) => p && { name: p.withheld ?? p.name, look: p.look }) })
    try {
      this.#store?.setItem(SAVED_LOOKS_KEY, record)
      if (this.#store) this.#record = record
    } catch { /* storage unavailable: the places last the visit */ }
    this.#tell()
  }

  #tell(): void {
    for (const fn of [...this.#listeners]) fn()
  }
}

/** What the console's saved looks need of the page: the look worn now, and a look code worn as `look code` wears it. */
export interface SavedLooksHost {
  worn(): Look
  /** Wears a look code through the shops' lock and returns the lines `look code` prints. */
  wearCode(code: string): string[]
}

/** The console's `look save`, `look saved`, `look wear` and `look forget` over the places (terminal/bridge.ts LookBridge). */
export function savedLooksBridge(saved: SavedLooks, host: SavedLooksHost): Pick<LookBridge, 'save' | 'saved' | 'wear' | 'forget'> {
  const at = (which: string): { slot: number; kept: SavedLook } => {
    const slot = saved.find(which)
    const kept = saved.slots()[slot]
    if (!kept) throw new Error(/^\s*[1-8]\s*$/.test(which) ? `there is no look in place ${which.trim()}: look saved lists them` : `no look named '${which}': look saved lists them`)
    return { slot, kept }
  }
  return Object.freeze({
    save: (name?: string): string => {
      // A name already kept is replaced where it is; a number is never a name, so save() refuses it rather than a place being overwritten.
      const same = name === undefined || savedNameProblem(name) ? -1 : saved.find(name)
      const slot = saved.save(host.worn(), name, same < 0 ? undefined : same)
      return `'${saved.slots()[slot]!.name}' ${same < 0 ? 'kept' : 'replaced'} in place ${slot + 1}`
    },
    saved: (): string[] => {
      const all = saved.slots()
      const wide = Math.max(...all.map((p) => p?.name.length ?? 0))
      const lines = all.flatMap((p, i) => (p ? [`${i + 1}  ${p.name.padEnd(wide)}  ${formatLookCode(p.look)}`] : []))
      return lines.length ? lines : ['no looks saved yet: look save [<name>] keeps the one you are wearing']
    },
    wear: (which: string): string[] => host.wearCode(formatLookCode(at(which).kept.look)),
    forget: (which: string): string => {
      const { slot, kept } = at(which)
      saved.remove(slot)
      return `'${kept.name}' forgotten: place ${slot + 1} is free`
    },
  })
}
