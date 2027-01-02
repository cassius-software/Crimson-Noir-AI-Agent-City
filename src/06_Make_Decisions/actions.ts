// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the bounded catalogue of city actions an agent may propose at the end of an answer
 * (one `ACTION: <verb> <value>` line: the clock, rain mode, the light dials, the quality tier, the cars, the crowd,
 * the sound), the rules that teach a model the line and the gate that says which asks are taught it (asksForChange:
 * only one that asks for a change), the parser that reads it (pure, total, never the model's words), whether an
 * answer has words besides the line (hasWords: one without is asked again), the sentence
 * the operator is shown and the one call per verb that runs it over the script facade once the operator has allowed
 * it. Nothing here runs anything by itself: 07_Execute_Actions/acts.ts proposes, waits for the OK and runs `perform`
 * under the proposer's lease. The scripted provider's deterministic line lives here too, so the
 * browser smoke drives the whole path with no model.
 * What breaks if it is removed? An answer's ACTION line is text again: nothing an agent says can change the city.
 */
import { formatClock } from '../01_Initialize_World/solar.ts'
import { screen } from '../02_Define_The_Rules/conduct.ts'
import { LITE_TIER, TIERS } from '../05_Observe_Environment/governor.ts'
import type { ScriptApi } from '../07_Execute_Actions/operator.ts'
import { classify, TIMES } from './intent.ts'

export type Verb = 'time' | 'rain' | 'light' | 'quality' | 'cars' | 'crowd' | 'sound'

/** One catalogue action as parsed: the verb, its value as the catalogue spells it, and the canonical line body. */
export interface Action {
  readonly verb: Verb
  readonly value: string
  /** `time 22:00`, `rain on`, `light haze 1.5`, `quality lite`, `cars park`, `crowd 50`, `sound off`. */
  readonly canonical: string
}

/** What `parseAction` makes of an answer: nothing proposed, one action proposed, or a line refused with its reason. */
export type Parsed =
  | { readonly kind: 'none'; readonly text: string }
  | { readonly kind: 'proposed'; readonly text: string; readonly action: Action; readonly line: string; readonly note?: string }
  | { readonly kind: 'refused'; readonly text: string; readonly reason: string; readonly line?: string }

/** The two engine knobs that are not script facade leaves: rain mode and the sound (handed in by the host as senses). */
export interface CityKnobs {
  rain(on: boolean): void
  audio(level: 'on' | 'off' | number): void
}

/**
 * The four lines that teach the line: the list of actions, words first, the one example and the limits. They are told
 * only on an ask that reads as a request for a change (asksForChange; 09_Cognition/localCompute.ts systemPrompt puts
 * them after the memories), and the operator tier reads the line only on such an ask. The example stays fixed; the
 * parser still takes `ACTION: none` as nothing, but no line offers it as an answer.
 */
export const ACTION_RULES: readonly string[] = Object.freeze([
  'City actions: you may ask the operator for one change to the city, from this list: time HH:MM (or midnight, dawn, morning, noon, afternoon, golden hour, sunset, dusk, evening, night); rain on or off; light haze, exposure, sun or fill and a number (1 is the city as authored); quality auto, lite, minimal, low, medium, high or ultra; cars park or drive; crowd 0 to 100; sound on, off or 0 to 100.',
  'Answer in words first, then put the one action alone on the last line, exactly like this example:',
  'ACTION: time 20:00',
  'One ACTION line at most, never without words before it, and none when no action fits. The operator allows or refuses it before anything happens, so never say that it happened.',
])

/** The light dials' ranges, mirrored from 01_Initialize_World/world.ts (pinned there by actions.test.ts). */
export const LIGHT_RANGE = Object.freeze({
  haze: Object.freeze([0, 4] as const),
  exposure: Object.freeze([0.25, 3] as const),
  sun: Object.freeze([0, 3] as const),
  fill: Object.freeze([0, 3] as const),
})

/** The seven verbs, in the order the catalogue, the hints and the prompt name them. */
export const VERBS: readonly Verb[] = Object.freeze(['time', 'rain', 'light', 'quality', 'cars', 'crowd', 'sound'])

/** The most `setMode` commands one `cars` action sends: the realm's command queue has 256 slots (simClient.ts). */
export const MAX_CAR_SENDS = 64

type LightKey = keyof typeof LIGHT_RANGE
const LIGHT_KEYS: readonly LightKey[] = Object.freeze(['haze', 'exposure', 'sun', 'fill'])

/** Every word a line may open with and the verb it names; a bare light key names `light` with itself as the value's head. */
const SYNONYMS: ReadonlyMap<string, Verb | 'none'> = new Map<string, Verb | 'none'>([
  ['time', 'time'], ['clock', 'time'], ['hour', 'time'],
  ['rain', 'rain'],
  ['light', 'light'], ['lights', 'light'], ['lighting', 'light'], ['haze', 'light'], ['exposure', 'light'], ['sun', 'light'], ['fill', 'light'],
  ['quality', 'quality'], ['tier', 'quality'], ['graphics', 'quality'],
  ['cars', 'cars'], ['car', 'cars'], ['traffic', 'cars'], ['vehicles', 'cars'],
  ['crowd', 'crowd'], ['people', 'crowd'], ['pedestrians', 'crowd'],
  ['sound', 'sound'], ['audio', 'sound'], ['volume', 'sound'],
  ['none', 'none'], ['nothing', 'none'], ['no', 'none'], ['n/a', 'none'], ['na', 'none'],
])
/** Every opening word, for the two regexes that look for a line: the glued check and the separator-less form need one. */
const WORDS = [...SYNONYMS.keys()].map((w) => w.replace(/[/.]/g, '\\$&')).join('|')

/** The hint the operator sees (and the proposer is told) when a verb's value has the wrong shape. */
export const HINTS: Readonly<Record<Verb, string>> = Object.freeze({
  time: 'time takes HH:MM from 00:00 to 23:59, or a name from midnight to night',
  rain: 'rain takes on or off',
  light: 'light takes haze, exposure, sun or fill and a number',
  quality: 'quality takes auto, lite, minimal, low, medium, high or ultra',
  cars: 'cars takes park or drive',
  crowd: 'crowd takes 0 to 100',
  sound: 'sound takes on, off or 0 to 100',
})

/** The refusal when the line stands in prose, and when two lines ask for different things. */
export const NOT_ALONE = 'the ACTION line must stand on a line of its own'
export const MORE_THAN_ONE = 'more than one action in the answer'

/**
 * One physical line that is an ACTION line: markdown decoration (a heading mark, a list dash or number, a quote mark)
 * before it, `city action` or `action` (never the plural: the prompt's own `The actions: time HH:MM …` is prose), decoration round the word, a separator (or none, when a catalogue word
 * follows at once: `ACTION time 22:00`), the body, then trailing decoration or a full stop. The body is group 1. Small
 * models dress the line in every one of these ways, and a line meant as the line must never pass as prose.
 */
const CANDIDATE = new RegExp(String.raw`^\s*(?:\d+[.)]\s+)?[\x60*_>"#\-\s]*(?:city\s+)?action[\x60*_"]*\s*(?:[:\-–—=]\s*|\s+(?=(?:${WORDS})\b))[\x60*_"]*\s*(.*?)\s*[\x60*_".]*\s*$`, 'i')
/**
 * The head of an ACTION line in the middle of prose: the word, a separator and one of the catalogue's words (`ACTION:
 * time 21:00` glued to a sentence). Present with no whole line matching, the line is glued and the answer is refused.
 * The catalogue word keeps ordinary prose (`the best course of action: wait`) from being read as a line.
 */
const HEAD = new RegExp(String.raw`\b(?:city\s+)?action[\x60*_"]*\s*[:\-–—=]\s*[\x60*_"]*\s*(?:${WORDS})\b`, 'i')

/**
 * Where the first action line starts in `text`, by this parser's own reading (a whole line CANDIDATE reads, or a HEAD
 * glued to prose), or -1 for none: where a conversation's reply is cut (07_Execute_Actions/onboarding/voice.ts
 * chatWords), so what the chat shows as words and what this parser would read as a line never disagree.
 */
export function actionCut(text: string): number {
  let at = 0
  let cut = -1
  for (const line of text.split('\n')) {
    if (CANDIDATE.test(line)) { cut = at; break }
    at += line.length + 1
  }
  const head = HEAD.exec(text)
  return head !== null && (cut < 0 || head.index < cut) ? head.index : cut
}

/** The typed reading of an action's value, from which the canonical line, the sentence and the facade call all follow. */
type Decoded =
  | { readonly verb: 'time'; readonly hours: number }
  | { readonly verb: 'rain'; readonly on: boolean }
  | { readonly verb: 'light'; readonly key: LightKey; readonly value: number }
  | { readonly verb: 'quality'; readonly tier: number | 'auto' }
  | { readonly verb: 'cars'; readonly park: boolean }
  | { readonly verb: 'crowd'; readonly percent: number }
  | { readonly verb: 'sound'; readonly level: 'on' | 'off' | number }

type ReadValue = { readonly d: Decoded; readonly note?: string } | { readonly reason: string }

/** A number at most two decimals long, as the sentence and the done line print it (`1.5`, `0.25`, `4`). */
const fmt = (n: number): string => String(Math.round(n * 100) / 100)
const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n))
const DECIMAL = /^[+-]?(?:\d+\.?\d*|\.\d+)$/
const PERCENT = /^[+-]?(?:\d+\.?\d*|\.\d+)\s*%?$/
/** The clamp note, when the number asked for and the one set differ as printed (4.004 reads as 4, and 4 is not a clamp). */
const noteOf = (from: number, to: number): { note?: string } => (fmt(from) === fmt(to) ? {} : { note: `clamped from ${fmt(from)}` })

/**
 * Hours from a value: `HH[:MM]`, `H[:MM] am|pm` or one of the ten named times; null for anything else. Never wraps.
 * A clock reading lands a hair past its minute (a few microseconds), so `formatClock`, which floors, reads the very
 * minute written back off the clock: the sentence, the done line and the HUD agree.
 */
function readTime(value: string): number | null {
  const s = value.toLowerCase().replace(/\s+/g, ' ').trim()
  const named = TIMES.find(([, name]) => name === s)
  if (named) return named[0]
  const m = /^(\d{1,2})(?::(\d{2}))?(?: ?(am|pm))?$/.exec(s)
  if (!m) return null
  const h = Number(m[1])
  const min = m[2] === undefined ? 0 : Number(m[2])
  if (min > 59) return null
  const minutes = (min + 1e-6) / 60
  if (m[3]) return h < 1 || h > 12 ? null : (h % 12) + (m[3] === 'pm' ? 12 : 0) + minutes
  return h > 23 ? null : h + minutes
}

/**
 * The quality tier a value names: `auto`, `lite`, a tier's label, or an integer clamped into Lite…Ultra. Peak
 * (governor.ts PEAK, above the table) is not an agent's to propose: its name is refused and 5 or more clamps to Ultra,
 * so a chat line never commits the memory and GPU time it takes; only the operator pins it.
 */
function readQuality(value: string): { tier: number | 'auto'; note?: string } | null {
  const s = value.toLowerCase().trim()
  if (s === 'auto') return { tier: 'auto' }
  if (s === 'lite') return { tier: LITE_TIER }
  const byLabel = TIERS.findIndex((t) => t.label.toLowerCase() === s)
  if (byLabel >= 0) return { tier: byLabel }
  if (!/^[+-]?\d+$/.test(s)) return null
  const n = Number(s)
  const tier = clamp(n, LITE_TIER, TIERS.length - 1)
  return { tier, ...noteOf(n, tier) }
}

/** A percentage 0…100 from a number (`%` tolerated), rounded and clamped, with the clamp noted; null when not a number. */
function readPercent(value: string): { percent: number; note?: string } | null {
  const s = value.trim()
  if (!PERCENT.test(s)) return null
  const n = Math.round(Number(s.replace(/\s*%$/, '')))
  const percent = clamp(n, 0, 100)
  return { percent, ...noteOf(n, percent) }
}

const CROWD_WORDS: ReadonlyMap<string, number> = new Map([['none', 0], ['fewer', 50], ['half', 50], ['more', 100], ['full', 100]])

/** Reads a verb's value into its typed form, or the verb's hint. The canonical value reads back to the same form. */
function readValue(verb: Verb, value: string): ReadValue {
  const s = value.toLowerCase().replace(/\s+/g, ' ').trim()
  switch (verb) {
    case 'time': {
      const hours = readTime(s)
      return hours === null ? { reason: HINTS.time } : { d: { verb, hours } }
    }
    case 'rain': {
      // The city's own words say `rain mode`, and a model echoing them writes `rain mode on`.
      const v = s.replace(/^mode /, '')
      return v === 'on' || v === 'off' ? { d: { verb, on: v === 'on' } } : { reason: HINTS.rain }
    }
    case 'light': {
      const m = /^(haze|exposure|sun|fill) (\S+)$/.exec(s)
      if (!m || !DECIMAL.test(m[2])) return { reason: HINTS.light }
      const key = m[1] as LightKey
      const n = Number(m[2])
      if (!Number.isFinite(n)) return { reason: HINTS.light }
      const [lo, hi] = LIGHT_RANGE[key]
      const clamped = clamp(n, lo, hi)
      return { d: { verb, key, value: Math.round(clamped * 100) / 100 }, ...noteOf(n, clamped) }
    }
    case 'quality': {
      const q = readQuality(s)
      return q === null ? { reason: HINTS.quality } : { d: { verb, tier: q.tier }, ...(q.note && { note: q.note }) }
    }
    case 'cars':
      if (s === 'park' || s === 'parked' || s === 'stop') return { d: { verb, park: true } }
      if (s === 'drive' || s === 'ai' || s === 'go' || s === 'release') return { d: { verb, park: false } }
      return { reason: HINTS.cars }
    case 'crowd': {
      const word = CROWD_WORDS.get(s)
      if (word !== undefined) return { d: { verb, percent: word } }
      const p = readPercent(s)
      return p === null ? { reason: HINTS.crowd } : { d: { verb, percent: p.percent }, ...(p.note && { note: p.note }) }
    }
    case 'sound': {
      if (s === 'on') return { d: { verb, level: 'on' } }
      if (s === 'off' || s === 'mute') return { d: { verb, level: 'off' } }
      const p = readPercent(s)
      return p === null ? { reason: HINTS.sound } : { d: { verb, level: p.percent }, ...(p.note && { note: p.note }) }
    }
  }
}

/** The quality label of a tier: `Lite` below the table, else the table's own. */
const tierLabel = (tier: number): string => (tier < 0 ? 'Lite' : TIERS[tier].label)

/** The value as the catalogue spells it, from the typed reading. */
function valueOf(d: Decoded): string {
  switch (d.verb) {
    case 'time': return formatClock(d.hours)
    case 'rain': return d.on ? 'on' : 'off'
    case 'light': return `${d.key} ${fmt(d.value)}`
    case 'quality': return d.tier === 'auto' ? 'auto' : tierLabel(d.tier).toLowerCase()
    case 'cars': return d.park ? 'park' : 'drive'
    case 'crowd': return String(d.percent)
    case 'sound': return typeof d.level === 'number' ? String(d.level) : d.level
  }
}

const encode = (d: Decoded): Action => {
  const value = valueOf(d)
  return Object.freeze({ verb: d.verb, value, canonical: `${d.verb} ${value}` })
}

/** The typed reading of a parsed action; a hand-made action that is not in the catalogue is an error, never a call. */
function decode(action: Action): Decoded {
  const r = VERBS.includes(action.verb) ? readValue(action.verb, action.value) : { reason: `no city action called '${String(action.verb)}'` }
  if ('reason' in r) throw new Error(`not a catalogue action: ${action.canonical} (${r.reason})`)
  return r.d
}

/**
 * The model's own verb word, as the refusal names it: letters, digits and a few joiners only, cut short, and only when
 * the word so assembled passes the 14A screen; the stream screen reads `k!i!l!l` or `k.i.l.l` as four letters, so the
 * stripped word is screened again here, with its joiners and without, and a word the screen refuses is not quoted.
 * The reason reaches the console, the chain and the proposer's next prompt; every line the city speaks passes the screen.
 */
const quoteVerb = (head: string): string | null => {
  const q = head.replace(/[^\p{L}\p{N}_.-]/gu, '').slice(0, 24)
  return screen(q).admissible && screen(q.replace(/[_.-]/gu, '')).admissible ? q : null
}
const unknownVerb = (head: string): string => {
  const q = quoteVerb(head)
  const named = q !== null && /[\p{L}\p{N}]/u.test(q)
  return `no city action ${named ? `called '${q}'` : 'by that name'} (${VERBS.join(', ')}, or none)`
}

type ReadBody = { readonly kind: 'none' } | { readonly kind: 'action'; readonly action: Action; readonly note?: string } | { readonly kind: 'refused'; readonly reason: string }

/**
 * Reads one line's body: the verb (a synonym allowed), then its value. The head may come dressed as a small model writes
 * it: in a code span or bold (`**time**`), with its own colon or equals sign glued on (`Time: 22:00`, `time=22:00`),
 * or with a comma or full stop after it; an empty body (`ACTION:` and nothing) proposes nothing.
 */
function readBody(body: string): ReadBody {
  const m = /^(\S+)(?:\s+([\s\S]*))?$/.exec(body.trim())
  if (!m) return { kind: 'none' }
  let head = m[1].toLowerCase().replace(/^[`*_"]+/, '')
  let rest = (m[2] ?? '').trim()
  const glued = /^([^=:]+)[=:](.*)$/.exec(head)
  if (glued) { head = glued[1]; rest = `${glued[2]} ${rest}`.trim() }
  head = head.replace(/[`*_",.;]+$/, '')
  const verb = SYNONYMS.get(head)
  if (verb === undefined) return { kind: 'refused', reason: unknownVerb(head) }
  if (verb === 'none') return { kind: 'none' }
  const value = (LIGHT_KEYS as readonly string[]).includes(head) ? `${head} ${rest}`.trim() : rest
  const r = readValue(verb, value)
  if ('reason' in r) return { kind: 'refused', reason: r.reason }
  return { kind: 'action', action: encode(r.d), ...(r.note && { note: r.note }) }
}

/**
 * Reads an answer: the stripped text and, at most, one proposal or one refusal with its reason. Pure, never throws.
 * The rules, in order: no ACTION line and no head anywhere is nothing proposed; a head with no whole line of its own
 * is refused; every line is read to its canonical form, identical ones merge and two different ones are refused;
 * `none` (or `nothing`) proposes nothing; an unknown verb or a value of the wrong shape is refused with the verb's
 * hint; a dial out of its range is clamped and noted; the text is the answer with every ACTION line removed and its
 * trailing white space trimmed.
 */
export function parseAction(text: string): Parsed {
  const raw = typeof text === 'string' ? text : String(text ?? '')
  const kept: string[] = []
  const candidates: { line: string; body: string }[] = []
  for (const line of raw.split('\n')) {
    const m = CANDIDATE.exec(line)
    if (m) candidates.push({ line: line.trim(), body: m[1] })
    else kept.push(line)
  }
  const stripped = kept.join('\n').trimEnd()
  if (!candidates.length) {
    return HEAD.test(raw) ? { kind: 'refused', text: stripped, reason: NOT_ALONE } : { kind: 'none', text: stripped }
  }
  const seen = new Set<string>()
  let first: { action: Action; note?: string; line: string } | null = null
  for (const c of candidates) {
    const r = readBody(c.body)
    if (r.kind === 'refused') return { kind: 'refused', text: stripped, reason: r.reason, line: c.line }
    seen.add(r.kind === 'none' ? 'none' : r.action.canonical)
    if (seen.size > 1) return { kind: 'refused', text: stripped, reason: MORE_THAN_ONE, line: c.line }
    if (r.kind === 'action' && first === null) first = { action: r.action, line: c.line, ...(r.note && { note: r.note }) }
  }
  if (first === null) return { kind: 'none', text: stripped }
  return { kind: 'proposed', text: stripped, action: first.action, line: first.line, ...(first.note && { note: first.note }) }
}

/**
 * Whether an answer has words outside its ACTION lines: some line, once the parser has taken the lines out and a
 * list number or list mark is cut from its start, holds a letter or a digit. So "42" has words; "", "1.", "**",
 * "ACTION: greeting 0" and "\nACTION: none" have none. Pure. The operator tier (07_Execute_Actions/operator.ts
 * gatedAsk) sets aside a console answer without words and asks the model again.
 */
export function hasWords(text: string): boolean {
  return parseAction(text).text.split('\n').some((l) => /[\p{L}\p{N}]/u.test(l.replace(/^\s*(?:\d+[.)]|[-*•>#]+)\s*/u, '')))
}

/** The sentence the operator is shown for an action, in the city's own words (`set the clock to 22:00`). */
export function sentence(action: Action): string {
  const d = decode(action)
  switch (d.verb) {
    case 'time': return `set the clock to ${formatClock(d.hours)}`
    case 'rain': return `turn rain mode ${d.on ? 'on' : 'off'}`
    case 'light': return `set the light ${d.key} to ${fmt(d.value)}`
    case 'quality': return d.tier === 'auto' ? 'let the quality govern itself' : `set the quality to ${tierLabel(d.tier)}`
    case 'cars': return d.park ? 'park every car' : 'let every car drive'
    case 'crowd': return `set the crowd to ${d.percent}%`
    case 'sound': return d.level === 'on' ? 'turn the sound on' : d.level === 'off' ? 'turn the sound off' : `set the volume to ${d.level}%`
  }
}

/** Runs one allowed action over the facade and the city knobs (one call per verb) and returns the done line. */
export function perform(action: Action, sim: ScriptApi, city: CityKnobs | undefined): string {
  const d = decode(action)
  switch (d.verb) {
    case 'time':
      sim.clock.set(d.hours)
      return `the clock is set to ${formatClock(sim.clock.hours())}`
    case 'rain':
      if (!city) throw new Error('rain mode is not reachable from here')
      city.rain(d.on)
      return `rain mode is ${d.on ? 'on' : 'off'}`
    case 'light': {
      const key = `light.${d.key}`
      sim.shaders.set(key, d.value)
      return `the light ${d.key} is ${fmt(sim.shaders.uniforms()[key])}`
    }
    case 'quality': {
      sim.quality.set(d.tier)
      const state = sim.quality.state()
      return state.auto ? 'the quality governs itself' : `the quality is ${state.label}`
    }
    case 'cars': {
      // One setMode per car that is not being driven (the facade throws for the driven one), MAX_CAR_SENDS at most.
      const mode = d.park ? 'parked' : 'ai'
      const count = sim.vehicles.count()
      let sent = 0
      let left = 0
      for (let i = 0; i < count; i++) {
        if (sim.vehicles.state(i).mode === 'player') continue
        if (sent < MAX_CAR_SENDS) { sim.vehicles.setMode(i, mode); sent++ } else left++
      }
      const n = left ? `${sent} of ${sent + left}` : String(sent)
      const noun = sent === 1 && !left ? 'car' : 'cars'
      return d.park ? `${n} ${noun} parked` : `${n} ${noun} handed to their drivers`
    }
    case 'crowd':
      sim.crowd.cull({ density: d.percent / 100 })
      return `the crowd is at ${d.percent}% until the quality tier next changes`
    case 'sound':
      if (!city) throw new Error('the sound is not reachable from here')
      city.audio(d.level)
      return d.level === 'on' ? 'the sound is on' : d.level === 'off' ? 'the sound is off' : `the volume is ${d.level}%`
  }
}

/** The catalogue as `act list` prints it: a verb, its values and what it does, one row each. */
const CATALOGUE: readonly { readonly verb: Verb; readonly values: string; readonly summary: string }[] = Object.freeze([
  { verb: 'time', values: 'HH:MM, or midnight to night', summary: 'set the clock' },
  { verb: 'rain', values: 'on, off', summary: 'turn rain mode on or off' },
  { verb: 'light', values: 'haze, exposure, sun or fill, a number', summary: 'set a light dial' },
  { verb: 'quality', values: 'auto, lite, minimal to ultra', summary: 'pin or free the quality tier' },
  { verb: 'cars', values: 'park, drive', summary: 'park every car, or let them drive' },
  { verb: 'crowd', values: '0 to 100', summary: 'set the crowd density' },
  { verb: 'sound', values: 'on, off, 0 to 100', summary: 'the sound and its volume' },
])

/** The catalogue as `act list` prints it: one row per verb (the verb padded to 10, the values to 36). */
export function catalogueLines(): readonly string[] {
  return Object.freeze(CATALOGUE.map((r) => `  ${r.verb.padEnd(10)}${r.values.padEnd(36)} ${r.summary}`))
}

/** The words of a prompt that ask for rain mode outright (the goal planner knows no weather). */
const RAIN_WORD = /\brain(?: mode)?\s+(on|off)\b/i

/**
 * The scripted provider's line for a prompt that plainly asks for one action, or null: the first control the goal
 * planner's classifier (06_Make_Decisions/intent.ts) reads with a value among time, quality, audio, crowd and cars,
 * rendered as the catalogue's line; failing those, a rain word. Deterministic, so the browser smoke drives the whole
 * path with no model.
 */
export function scriptedAction(prompt: string): string | null {
  for (const c of classify(prompt)) {
    const v = c.value
    if (v === undefined) continue
    switch (c.control) {
      case 'time':
        if (typeof v === 'number') return `ACTION: time ${formatClock(v)}`
        break
      case 'quality':
        if (v === 'auto') return 'ACTION: quality auto'
        if (typeof v === 'number' && Number.isInteger(v) && v >= LITE_TIER && v < TIERS.length) return `ACTION: quality ${tierLabel(v).toLowerCase()}`
        break
      case 'audio':
        if (v === 'on' || v === 'off') return `ACTION: sound ${v}`
        if (typeof v === 'number' && Number.isFinite(v)) return `ACTION: sound ${clamp(Math.round(v), 0, 100)}`
        break
      case 'crowd':
        if (v === 'fewer') return 'ACTION: crowd 50'
        if (v === 'none') return 'ACTION: crowd 0'
        if (v === 'more') return 'ACTION: crowd 100'
        break
      case 'cars':
        if (v === 'fewer' || v === 'none') return 'ACTION: cars park'
        if (v === 'more') return 'ACTION: cars drive'
        break
      default:
        break
    }
  }
  const m = RAIN_WORD.exec(prompt)
  return m ? `ACTION: rain ${m[1].toLowerCase()}` : null
}

/**
 * The quote marks and brackets an ask may open with, skipped only at the very start of the line, before anything else
 * is read (asksForWords): straight, curly, low and angle quotes, corner brackets, `(` and `[`. A curly single quote
 * reads as a straight one already (asksForChange).
 */
const OPENING_MARKS = /["'([“”„‟‚‛«»‹›「『]*/uy
/** A greeting or filler in front of an ask, with the spaces, commas, full stops and `!` after it (asksForWords). */
const FILLER = /(?:please|pls|plz|so|ok|okay|well|and|but|hey|hi|hello|good (?:morning|afternoon|evening|night|day)|morning|afternoon|evening|um+|uh+)[\s,!.]+/iuy
/** One word, or a word and a number (a name, `Agent 72`), with a comma and white space after it (asksForWords). */
const VOCATIVE = /\p{L}+(?: \d+)?,\s+/iuy
/**
 * The words that open a question or a request for words (asksForWords). `when` and `where` open one here only
 * followed by a verb that makes them a question (is, are, was, were, will, would, do, does, did, can, cannot, could,
 * should, has, have, had, might, may, shall or must, after any white space, with or without n't, or won't, can't,
 * shan't or ain't), or as when's, whens, when'll, when'd, when're, when've and the same of where; any other `when` or
 * `where` opens a clause (CLAUSE).
 */
const OPENER = /(?:say|tell|name|describe|explain|list|answer|repeat|spell|count|write|translate|summari[sz]e|what|what'?s|whats|which|who|who'?s|whose|why|how|how'?s|(?:when|where)(?:'?s|'(?:ll|d|re|ve)|\s+(?:(?:is|are|was|were|will|would|do|does|did|can|cannot|could|should|has|have|had|might|may|shall|must)(?:n'?t)?|(?:won|can|shan|ain)'?t))|is|isn'?t|are|aren'?t|was|were|do|does|did|have (?:you|we|i|they)|has (?:it|the|anyone)|should|will (?:it|there|the|they|we|i)|(?:can|could|would|will) (?:you|u) (?:tell|explain|talk|chat|hear|see|understand|speak|say|be|name|describe|list))\b/iuy
/**
 * `when` or `where` as a word of its own that OPENER did not read as a question: it opens a clause (`When it rains,`,
 * `Where in the city`, `When exactly`), and what follows the clause's first comma is read in its place
 * (asksForWords).
 */
const CLAUSE = /(?:when|where)(?![\p{L}\p{N}_])/iuy
/** White space, any or none (asksForWords). */
const SPACE = /\s*/y
/**
 * All that follows a when- or where-clause's comma when it is only one word, or a word and a number, and a question
 * mark: the name the question is put to (`When exactly is sunset, Sloane?`), never a request (asksForWords).
 */
const PUT_TO = /\p{L}+(?: \d+)?\s*\?+$/uy
/**
 * Another word that opens a clause (whenever, wherever, if, once, while, after, before or at): read past its first
 * comma when it has one, as a when- or where-clause is (`If it rains, where do the people go?`); with no comma it is
 * not skipped (`If possible make it night` stays a request) (asksForWords).
 */
const LEAD = /(?:whenever|wherever|if|once|while|after|before|at)(?![\p{L}\p{N}_])/iuy
/**
 * The words a request opens with after a clause's comma (please, pls, plz, can, could, would or will you, make, turn,
 * set, switch, put, park, drive, mute, unmute, lower, raise, thin, add, stop, start, let, give): what follows the
 * comma and ends the line with a question mark is a request when it opens with one of them (`When you can, could you
 * turn the rain on?`), and a question when it opens with none of them or of the patterns above (asksForWords).
 */
const ASKS_AFTER = /(?:please|pls|plz|(?:can|could|would|will) (?:you|u)|make|turn|set|switch|put|park|drive|mute|unmute|lower|raise|thin|add|stop|start|let|give)(?![\p{L}\p{N}_])/iuy

/** How many characters a sticky pattern matches at `at` (0 when it does not match there). */
function matchAt(pattern: RegExp, text: string, at: number): number {
  pattern.lastIndex = at
  return pattern.test(text) ? pattern.lastIndex - at : 0
}

/**
 * Whether an ask's first line opens as a question or a request for words, not a change: a question (`what`, `who`,
 * `is`, `will it`, `when is`, `where's` and the like; OPENER), or a request to say, tell, name or explain something,
 * after the quote marks and brackets it opens with (OPENING_MARKS, at the very start of the line only) and any number
 * of these in front: a greeting or filler (please, ok, so, well, and, but, hey, hi, hello, good morning, good
 * afternoon, good evening, good night, good day, morning, afternoon, evening, um, uh) with a space, a comma, a full
 * stop or `!` after it, one word (a name, `Agent 72`) and a comma with white space after it (`Good evening! What
 * time is it?`, `Sloane, is it raining?`, `please say good evening`), or a clause and its comma: a when- or
 * where-clause (CLAUSE: `When it rains, where do the people go?`; `When you can, turn the rain on` stays a request)
 * or one opened by whenever, wherever, if, once, while, after, before or at (LEAD: `If it rains, where do the people
 * go?`). A when- or where-clause with no comma after it is the question itself (`When exactly is sunset?`), and so
 * is one whose comma is followed by nothing or only by the name it is put to (PUT_TO); any other lead with no comma
 * is not skipped. After a clause's comma, words that end the line with a question mark and open nothing above ask a
 * question too (`Where exactly do the cars park, near the river?`, `When it rains, the crowd thins, right?`), unless
 * they open as a request does (ASKS_AFTER). Any other greeting is not skipped. Linear in the line's length, whatever
 * it holds: a single pass, each step trying anchored patterns (none of them repeats a group) where the last step
 * ended, then skipping one greeting or name of two characters or more, or a clause up to and past its comma. Where
 * a greeting and a name both match (`hi, `), the longer is skipped: the shorter leaves a comma, a stop, a `!` or a
 * number in front, which nothing reads, so any other way of skipping them reads the same.
 */
function asksForWords(said: string): boolean {
  let at = matchAt(OPENING_MARKS, said, 0)
  // Whether a clause has been read past its comma: then words that end the line with a question mark ask one.
  let clause = false
  for (;;) {
    if (matchAt(OPENER, said, at) > 0) return true
    if (matchAt(CLAUSE, said, at) > 0) {
      // With no comma, nothing after it, or only the name it is put to, the clause is the question itself. Each
      // clause moves the read past a comma, so the line is still read once.
      const comma = said.indexOf(',', at)
      if (comma < 0) return true
      at = comma + 1 + matchAt(SPACE, said, comma + 1)
      if (at === said.length || matchAt(PUT_TO, said, at) > 0) return true
      clause = true
      continue
    }
    if (matchAt(LEAD, said, at) > 0) {
      // Read past its comma like a when-clause. With no comma nothing below can skip it (no filler is a lead, and a
      // name needs a comma), so the read ends here and looks to the end of the line at most once.
      const comma = said.indexOf(',', at)
      if (comma >= 0) {
        at = comma + 1 + matchAt(SPACE, said, comma + 1)
        clause = true
        continue
      }
    }
    const skip = Math.max(matchAt(FILLER, said, at), matchAt(VOCATIVE, said, at))
    if (skip === 0) return clause && said.endsWith('?') && matchAt(ASKS_AFTER, said, at) === 0
    at += skip
  }
}
/** Words of the catalogue the goal planner's classifier does not read as a control: the rain and the light dials. */
const CATALOGUE_WORDS = /\b(?:rain(?:s|ing|y)?|haze|hazy|exposure|sun|sunlight|fill light)\b/i
/** The classifier's controls (intent.ts classify) that an action of the catalogue can change. */
const CHANGEABLE: ReadonlySet<string> = new Set(['time','quality','audio','crowd','cars'])
/**
 * Whether an ask reads as a request for a change to the city: its first line does not open as a question or a
 * request for words (asksForWords), and the scripted provider would propose a line for it, or it names the rain or
 * a light dial, or the classifier reads a control the catalogue can change. Pure and deterministic. The operator tier
 * (07_Execute_Actions/operator.ts askThrough) tells the model ACTION_RULES only when it holds, and reads the line
 * only then: on any other ask a line nobody asked for is never proposed. The classifier alone cannot decide this: it
 * reads "Say good evening in one short sentence." as the time 20:00.
 */
export function asksForChange(prompt: string): boolean {
  const said = String(prompt).split('\n')[0].normalize('NFKC').replace(/[’‘`´ʼ′]/g, "'").trim()
  if (!said || asksForWords(said)) return false
  return scriptedAction(said) !== null || CATALOGUE_WORDS.test(said) || classify(said).some((c) => CHANGEABLE.has(c.control))
}
