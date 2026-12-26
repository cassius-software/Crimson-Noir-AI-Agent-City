// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the onboarding conversation as plain data: what Sloane, the concierge, says at each step,
 * the few one-word choices a brand-new visitor is offered (where to start, what time of day, sound on or off), how an
 * answer moves the conversation on, what the answers become as the page's options and as the saved choice a returning
 * visitor is taken back to, and when the onboarding is shown at all (a first visit, unless the URL says otherwise; never
 * in the console shell). Every line is plain words for someone who has never used anything like this; nothing here
 * names a shader, a seed or a frame rate. The React card (Onboarding.tsx) only renders this.
 * What breaks if it is removed? The onboarding has no words, no choices and no memory of the visitor's answers.
 */
import { REGIONS, ZONE, type Zone } from '../../01_Initialize_World/lakefront.ts'
import { zoneOf } from '../../01_Initialize_World/lakefrontPack.ts'
import type { Profile } from '../../05_Observe_Environment/profile.ts'
import type { MsgKey } from '../../lang/catalog.ts'
import type { Args } from '../../lang/message.ts'
import { tr } from '../../lang/store.ts'

/** The concierge's name: Sloane (they/them), the one voice the page greets, guides and nudges with. */
export const CONCIERGE_NAME = 'Sloane'

/** The steps, in order. */
export type Step = 'name' | 'place' | 'time' | 'sound' | 'ready'
export const STEPS: readonly Step[] = Object.freeze(['name', 'place', 'time', 'sound', 'ready'])

/**
 * One of the one-word choices a step offers. `label` and `blurb` are its English (the answer's name in the page:
 * React's key and the button's data-choice, whatever the language); `words` are its lines in the catalogs
 * (../../lang/en/onboarding.ts), the word on the button and the sentence about it, which the card shows.
 */
export interface Choice<T> { label: string; value: T; blurb: string; words: readonly [MsgKey, MsgKey] }

/** Where to start: one plain word per region, and what the visitor is told about it. */
export const PLACES: readonly Choice<Zone>[] = Object.freeze([
  { label: 'Downtown', value: ZONE.metropolis, blurb: 'Tall towers by the lake, and The Spire, the tallest of all.', words: ['onboarding.downtown', 'onboarding.downtownAbout'] },
  { label: 'West', value: ZONE.westSprawl, blurb: 'Quiet streets of houses, and a busy place called Transit City.', words: ['onboarding.west', 'onboarding.westAbout'] },
  { label: 'East', value: ZONE.eastBluffs, blurb: 'Houses on the cliffs, looking out over the lake.', words: ['onboarding.east', 'onboarding.eastAbout'] },
  { label: 'North', value: ZONE.northRidge, blurb: 'Wide streets up on the ridge, with towers around the stations.', words: ['onboarding.north', 'onboarding.northAbout'] },
  { label: 'Ravine', value: ZONE.grandRavine, blurb: 'A deep green valley running right through the city.', words: ['onboarding.ravine', 'onboarding.ravineAbout'] },
])
export const TIMES: readonly Choice<number>[] = Object.freeze([
  { label: 'Morning', value: 9, blurb: 'Fresh light, long shadows.', words: ['onboarding.morning', 'onboarding.morningAbout'] },
  { label: 'Sunset', value: 17, blurb: 'Warm golden light.', words: ['onboarding.sunset', 'onboarding.sunsetAbout'] },
  { label: 'Night', value: 22, blurb: 'Street lights and lit windows.', words: ['onboarding.night', 'onboarding.nightAbout'] },
])
export const SOUNDS: readonly Choice<boolean>[] = Object.freeze([
  { label: 'On', value: true, blurb: 'You will hear the city around you.', words: ['onboarding.soundOn', 'onboarding.soundOnAbout'] },
  { label: 'Off', value: false, blurb: 'Quiet. You can turn it on later.', words: ['onboarding.soundOff', 'onboarding.soundOffAbout'] },
])

/** What the visitor has answered so far. */
export interface Answers { name: string; place: Zone | null; hour: number | null; audio: boolean | null }
export const NO_ANSWERS: Answers = Object.freeze({ name: '', place: null, hour: null, audio: null })

/** What English calls the visitor who would rather not give a name (another language may use no word for them). */
export const NO_NAME = 'friend'

/** How a line's words are made: `tr` (the language in use, the default) or `trEnglish` (English, for the voice). */
export type Say = (key: MsgKey, args?: Args) => string

/**
 * Sloane's line for a step, given the answers so far (plain words, one or two short sentences), in the language in
 * use; `say` = trEnglish makes the English one (what Sloane's voice speaks and a configured model rewords).
 */
export function lineFor(step: Step, a: Answers, concierge: string, say: Say = tr): string {
  switch (step) {
    case 'name': return say('onboarding.askName', { concierge })
    case 'place': return a.name ? say('onboarding.askPlace', { name: a.name }) : say('onboarding.askPlaceNoName')
    case 'time': {
      const place = placeOf(a.place)
      return say('onboarding.askTime', { about: place ? say(place.words[1]) : say('onboarding.goodChoice') })
    }
    case 'sound': return say('onboarding.askSound')
    case 'ready': return a.name ? say('onboarding.ready', { name: a.name }) : say('onboarding.readyNoName')
  }
}

/** The choices a step offers (the name step takes typed text instead). */
export function choicesFor(step: Step): readonly Choice<unknown>[] | null {
  switch (step) {
    case 'place': return PLACES
    case 'time': return TIMES
    case 'sound': return SOUNDS
    default: return null
  }
}

export const placeOf = (zone: Zone | null): Choice<Zone> | null => PLACES.find((p) => p.value === zone) ?? null

/** The step after `step`. */
export function nextStep(step: Step): Step {
  const i = STEPS.indexOf(step)
  return STEPS[Math.min(i + 1, STEPS.length - 1)]
}

/** The answers with a step's choice taken (the name step takes the typed name; an empty one means "no name"). */
export function answer(a: Answers, step: Step, value: unknown): Answers {
  switch (step) {
    case 'name': return { ...a, name: typeof value === 'string' ? value : '' }
    case 'place': return { ...a, place: PLACES.some((p) => p.value === value) ? (value as Zone) : ZONE.metropolis }
    case 'time': return { ...a, hour: TIMES.some((t) => t.value === value) ? (value as number) : 17 }
    case 'sound': return { ...a, audio: value === true }
    default: return a
  }
}

/** What the visitor's choice reads as in the transcript (their side of the conversation), in the language in use. */
export function said(step: Step, a: Answers, say: Say = tr): string {
  const word = (c: Choice<unknown> | null | undefined): string => (c ? say(c.words[0]) : '')
  switch (step) {
    case 'name': return a.name || say('onboarding.ratherNotSay')
    case 'place': return word(placeOf(a.place))
    case 'time': return word(TIMES.find((t) => t.value === a.hour))
    case 'sound': return word(SOUNDS.find((s) => s.value === a.audio))
    default: return ''
  }
}

/** The page options the answers become. */
export function optionsFrom(a: Answers): { startHour: number; audio: boolean } {
  return { startHour: a.hour ?? 17, audio: a.audio ?? true }
}

// ─── What is kept between visits ────────────────────────────────────────────────────────────────────────────────────

/** Keyed by the package id, like the profile, so a product rename keeps the visitor's city. */
export const ONBOARDING_KEY = 'civic-simulation:onboarding:v1'

/** The saved outcome: where the visitor started (a region slug), the hour, the sound; or that they skipped to the expert path. */
export interface SavedOnboarding { v: 1; place: string | null; hour: number; audio: boolean; skipped: boolean }

export interface KeyStore { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem(key: string): void }

function browserStore(): KeyStore | null {
  try { return (globalThis as { localStorage?: KeyStore }).localStorage ?? null } catch { return null }
}

export function loadOnboarding(store: KeyStore | null = browserStore()): SavedOnboarding | null {
  if (!store) return null
  let raw: string | null
  try { raw = store.getItem(ONBOARDING_KEY) } catch { return null }
  if (typeof raw !== 'string' || !raw || raw.length > 512) return null
  try {
    const d = JSON.parse(raw) as Partial<SavedOnboarding>
    if (!d || typeof d !== 'object' || d.v !== 1) return null
    const hour = typeof d.hour === 'number' && Number.isFinite(d.hour) ? Math.min(24, Math.max(0, d.hour)) : 17
    return { v: 1, place: typeof d.place === 'string' && zoneOf(d.place) !== null ? d.place : null, hour, audio: d.audio !== false, skipped: d.skipped === true }
  } catch { return null }
}

export function saveOnboarding(s: SavedOnboarding, store: KeyStore | null = browserStore()): void {
  if (!store) return
  try { store.setItem(ONBOARDING_KEY, JSON.stringify(s)) } catch { /* storage unavailable */ }
}

export function clearOnboarding(store: KeyStore | null = browserStore()): void {
  if (!store) return
  try { store.removeItem(ONBOARDING_KEY) } catch { /* storage unavailable */ }
}

/** The saved outcome of finished answers. */
export function outcomeOf(a: Answers): SavedOnboarding {
  const o = optionsFrom(a)
  return { v: 1, place: REGIONS[a.place ?? ZONE.metropolis].slug, hour: o.startHour, audio: o.audio, skipped: false }
}

/** The saved outcome of the expert path ("I know my way around"): the procedural city, the page's own defaults. */
export const SKIPPED: SavedOnboarding = Object.freeze({ v: 1, place: null, hour: 17, audio: true, skipped: true })

// ─── When, and which map ────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Whether the onboarding is shown: on a first visit (nothing saved from it and no profile), unless `?onboarding=0`
 * (the expert path) says not to; always with `?onboarding=1` (to see it again); never in the console shell (?boot=tty).
 */
export function needsOnboarding(q: URLSearchParams, saved: SavedOnboarding | null, profile: Profile | null): boolean {
  if (q.get('boot') === 'tty') return false
  const asked = q.get('onboarding')
  if (asked === '0' || asked === 'off') return false
  if (asked === '1' || asked === 'on') return true
  return saved === null && profile === null
}

export type MapChoice = 'lakefront' | 'region' | 'city'

/** A map the visitor chose at the console (`map city|lakefront`), kept between visits; null means no preference. */
export type StoredMap = 'city' | 'lakefront'
export const MAP_KEY = 'civic-simulation:map:v1'

export function loadMapChoice(store: KeyStore | null = browserStore()): StoredMap | null {
  if (!store) return null
  try {
    const v = store.getItem(MAP_KEY)
    return v === 'city' || v === 'lakefront' ? v : null
  } catch { return null }
}

/** Keeps the choice, or forgets it with null (the default order of mapWanted applies again). */
export function saveMapChoice(choice: StoredMap | null, store: KeyStore | null = browserStore()): void {
  if (!store) return
  try {
    if (choice === null) store.removeItem(MAP_KEY)
    else store.setItem(MAP_KEY, choice)
  } catch { /* storage unavailable */ }
}

/**
 * Which map the page walks: `?region=on` the embedded surveyed region (and by default in the pilot build, as before);
 * `?map=lakefront` the generated metropolis, `?map=city` or `?region=off` the procedural city; with nothing in the URL,
 * the map chosen at the console (`stored`, kept between visits: the desktop app has no address bar), else the
 * metropolis the visitor chose in the onboarding, else the procedural city.
 */
export function mapWanted(q: URLSearchParams, saved: SavedOnboarding | null, regionFirst: boolean, stored: StoredMap | null = null): MapChoice {
  const region = q.get('region'), map = q.get('map')
  if (region === 'on') return 'region'
  if (map === 'lakefront' || map === 'metro') return 'lakefront'
  if (map === 'city' || region === 'off') return 'city'
  if (stored !== null) return stored
  if (regionFirst) return 'region'
  return saved && !saved.skipped && saved.place !== null ? 'lakefront' : 'city'
}

/**
 * Which of the metropolis's five regions the visitor starts in: `?place=<slug>` (lakefront-metropolis, west-sprawl,
 * the-east-bluffs, north-ridge, the-grand-ravine) ahead of everything, else the one chosen in the onboarding, else
 * null (the caller's default: the metropolis). A word that names no region is no word. It says where to stand, not
 * which map to walk: that is mapWanted's.
 */
export function placeWanted(q: URLSearchParams, saved: SavedOnboarding | null): Zone | null {
  return zoneOf(q.get('place')) ?? zoneOf(saved?.place)
}

/**
 * The pack the onboarding built, when it starts where the visitor is to stand (its quarters' home is `zone`, the
 * region placeWanted chose), else null so the page builds one that does. The onboarding builds the pack for its own
 * answer; a `?place=` naming another region wins on that visit too, as it does on every later one, so the same address
 * always starts in the same region (a reload, the page's own restart on a lighter kernel).
 */
export function onboardingPackFor<P extends { quarters?: { home: number } }>(pack: P | null | undefined, zone: Zone): P | null {
  return pack && pack.quarters?.home === zone ? pack : null
}
