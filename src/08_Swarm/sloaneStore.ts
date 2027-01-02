// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It keeps Sloane as the player has set them (sloaneSelf.ts) from one visit to the next, in
 * local storage on this device and nowhere else, and tells whoever shows or speaks them of every change: the wardrobe
 * card's Sloane tab, the concierge card, the voice, the conversation and the console all read this one record. Each
 * field is read back by itself, so one that is damaged, or that this version has no word for, is the city's own again
 * and the rest stay. A nature that is the city's own in every part is kept as none, so Sloane as written is one record
 * however it was reached, and while they stand as written nothing is kept at all.
 * It is a file of its own because the conversation's code (onboarding/voice.ts) reads only what the dials mean, and
 * this one brings the roster and the wardrobe's words with it.
 * `selfBridge` is the console's side of it: `sloane self`, `sloane set`, `sloane nature` and `sloane reset`. Pure but
 * for the store it is handed: no DOM, no engine, no clock.
 * What breaks if it is removed? Whatever the player set Sloane to is gone at the next visit, and the card, the voice
 * and the console no longer agree on who Sloane is.
 */
import type { SloaneBridge } from '../07_Execute_Actions/terminal/bridge.ts'
import { describeNature, parseNature, SLOANE_NATURE, validateNature, type Nature } from './nature.ts'
import { browserStore, isPronouns, PRONOUNS, VOICE_PROFILES, voiceProfile, type KeyStore } from './roster.ts'
import { changed, type SelfChange } from './sloaneLines.ts'
import { describeSelf, DIAL_NAMES, DIALS_DEFAULT, dialNamed, dialWords, isDial, isStop, natureOfSelf, SELF_DEFAULT, stopNamed, type DialName, type SloaneSelf, type Stop } from './sloaneSelf.ts'

/** Where Sloane is kept between visits (keyed by the package id, like the profile and the roster). */
export const SLOANE_KEY = 'civic-simulation:sloane:v1'
/** The longest record read back: a whole one is under 400 characters. */
const STORED_MAX = 4096

/** What of Sloane a player may set. */
export type SelfField = DialName | 'voice' | 'pronouns' | 'nature'

/** A nature as this record keeps it: null when it is the city's own in every part. */
function keptNature(nature: Nature | null): Nature | null {
  if (nature === null) return null
  const own = nature.year === SLOANE_NATURE.year && nature.keeps === SLOANE_NATURE.keeps
    && nature.levels.every((v, i) => v === SLOANE_NATURE.levels[i]) && nature.drives.every((v, i) => v === SLOANE_NATURE.drives[i])
  return own ? null : nature
}

/** Sloane read from a stored record: each field by itself, and the city's own for any it cannot use. */
export function validateSelf(raw: unknown): SloaneSelf {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return SELF_DEFAULT
  const r = raw as Record<string, unknown>
  const dials: Record<string, string> = {}
  for (const dial of DIAL_NAMES) dials[dial] = isStop(dial, r[dial]) ? (r[dial] as Stop) : DIALS_DEFAULT[dial]
  return Object.freeze({
    ...(dials as unknown as typeof DIALS_DEFAULT),
    voice: (typeof r.voice === 'string' ? voiceProfile(r.voice)?.name : undefined) ?? SELF_DEFAULT.voice,
    pronouns: isPronouns(r.pronouns) ? r.pronouns : SELF_DEFAULT.pronouns,
    nature: keptNature(validateNature(r.nature)),
  })
}

const FIELDS: readonly (keyof SloaneSelf)[] = [...DIAL_NAMES, 'voice', 'pronouns', 'nature']
/** Whether Sloane stands as the city wrote them, voice, pronouns and nature included. */
export const asWritten = (self: SloaneSelf): boolean => FIELDS.every((f) => self[f] === SELF_DEFAULT[f])

/** Sloane as kept in `store`, or as the city wrote them. */
export function loadSelf(store: KeyStore | null = browserStore()): SloaneSelf {
  if (!store) return SELF_DEFAULT
  try {
    const raw = store.getItem(SLOANE_KEY)
    if (typeof raw !== 'string' || !raw || raw.length > STORED_MAX) return SELF_DEFAULT
    const d = JSON.parse(raw) as { v?: unknown }
    return d && typeof d === 'object' && d.v === 1 ? validateSelf(d) : SELF_DEFAULT
  } catch { return SELF_DEFAULT }
}

/** Keeps `self` in `store`; nothing is kept of Sloane as the city wrote them. */
export function saveSelf(self: SloaneSelf, store: KeyStore | null = browserStore()): void {
  if (!store) return
  try {
    if (asWritten(self)) store.removeItem(SLOANE_KEY)
    else store.setItem(SLOANE_KEY, JSON.stringify({ v: 1, ...self }))
  } catch { /* storage unavailable: Sloane stays so for this visit */ }
}

/** Sloane as the page uses them: read as they stand, changed a field at a time or in the words of a line, put back whole. */
export class SloaneStore {
  #self: SloaneSelf
  /** The five dials as they stood before the last change made in words, while nothing else has been set since. */
  #before: Pick<SloaneSelf, DialName> | null = null
  readonly #store: KeyStore | null
  readonly #listeners = new Set<() => void>()

  constructor(store: KeyStore | null = browserStore()) {
    this.#store = store
    this.#self = loadSelf(store)
  }

  /** Sloane now: the same object until something changes. */
  readonly now = (): SloaneSelf => this.#self

  /** Told of every change. Returns the unsubscribe. */
  readonly onChange = (fn: () => void): (() => void) => {
    this.#listeners.add(fn)
    return () => { this.#listeners.delete(fn) }
  }

  /** Sets one field; throws, changing nothing, when the value is not one it can hold. */
  set(field: SelfField, value: unknown): SloaneSelf {
    switch (field) {
      case 'voice': {
        const profile = typeof value === 'string' ? voiceProfile(value) : null
        if (!profile) throw new Error(`a voice profile is one of ${VOICE_PROFILES.map((p) => p.name).join(', ')}`)
        return this.#take({ ...this.#self, voice: profile.name })
      }
      case 'pronouns':
        if (!isPronouns(value)) throw new Error(`pronouns are one of ${PRONOUNS.join(', ')}`)
        return this.#take({ ...this.#self, pronouns: value })
      case 'nature': {
        const nature = value === null ? null : validateNature(value)
        if (value !== null && nature === null) throw new Error('not a nature this city keeps')
        return this.#take({ ...this.#self, nature: keptNature(nature) })
      }
      default:
        if (!isDial(field)) throw new Error(`nothing to set called '${String(field)}'`)
        if (!isStop(field, value)) throw new Error(`${field} is one of ${dialWords(field).stops.map((s) => s.stop).join(', ')}`)
        return this.#take({ ...this.#self, [field]: value })
    }
  }

  /** Makes the changes a line asked for (06_Make_Decisions/sloaneAsk.ts). */
  change(changes: readonly SelfChange[]): SloaneSelf {
    const { tone, manners, humour, length, first } = this.#self
    const now = this.#take(changed(this.#self, changes))
    this.#before = Object.freeze({ tone, manners, humour, length, first })
    return now
  }

  /** The dials as they stood before the last change made in words, or null when something else was set after it. */
  undo(): SloaneSelf | null {
    return this.#before === null ? null : this.#take({ ...this.#self, ...this.#before })
  }

  /** Everything as the city wrote it: the dials, the voice, the pronouns and the nature. */
  reset(): SloaneSelf {
    return this.#take(SELF_DEFAULT)
  }

  /** Keeps `next` and tells everyone, unless nothing in it is new. */
  #take(next: SloaneSelf): SloaneSelf {
    this.#before = null
    if (FIELDS.every((f) => next[f] === this.#self[f])) return this.#self
    this.#self = Object.freeze({ ...next })
    saveSelf(this.#self, this.#store)
    for (const fn of [...this.#listeners]) {
      try { fn() } catch { /* one listener's failure is not another's */ }
    }
    return this.#self
  }
}

/** What `sloane set` takes, besides the dials. */
const OTHERS = ['profile', 'pronouns', 'nature'] as const
const FIELD_WORDS = [...DIAL_NAMES, ...OTHERS].join(', ')

/** The console's side of Sloane (terminal/bridge.ts SloaneBridge). Every line is for the console; what cannot be set throws. */
export function selfBridge(store: Pick<SloaneStore, 'now' | 'set' | 'reset'>): SloaneBridge {
  const nature = (): string[] => {
    const self = store.now()
    return [...describeNature(natureOfSelf(self)), self.nature === null ? "       (the city's own: sloane nature <words> changes it)" : '       (sloane nature none gives back the one the city wrote)']
  }
  return Object.freeze({
    show: (): string[] => describeSelf(store.now()),
    set: (field: string, value: string): string[] => {
      const f = field.trim().toLowerCase()
      const v = value.trim()
      const dial = dialNamed(f)
      if (dial !== null) {
        const words = dialWords(dial)
        const row = (s: (typeof words.stops)[number]): string => `${s.stop.padEnd(9)} ${s.does}`
        if (!v) return words.stops.map((s) => `${s.stop === store.now()[dial] ? '*' : ' '} ${row(s)}`)
        const stop = stopNamed(dial, v)
        if (stop === null) throw new Error(`${dial} is one of ${words.stops.map((s) => s.stop).join(', ')}`)
        store.set(dial, stop)
        return [`${dial.padEnd(9)} ${row(words.stops.find((s) => s.stop === stop)!)}`]
      }
      if (f === 'profile' || f === 'voice') {
        if (!v) return VOICE_PROFILES.map((p) => `${p.name === store.now().voice ? '*' : ' '} ${p.name.padEnd(9)} ${p.blurb}`)
        return [`profile   ${store.set('voice', v).voice}`]
      }
      if (f === 'pronouns' || f === 'pronoun') {
        if (!v) return PRONOUNS.map((p) => `${p === store.now().pronouns ? '*' : ' '} ${p}`)
        return [`pronouns  ${store.set('pronouns', v.toLowerCase()).pronouns}`]
      }
      if (f === 'nature') {
        if (!v) return nature()
        if (/^(?:none|own|reset)$/i.test(v)) { store.set('nature', null); return nature() }
        const next = parseNature(v, natureOfSelf(store.now()))
        if (typeof next === 'string') throw new Error(next)
        store.set('nature', next)
        return nature()
      }
      throw new Error(`nothing to set called '${field}': ${FIELD_WORDS}`)
    },
    reset: (): string[] => { store.reset(); return describeSelf(store.now()) },
  })
}
