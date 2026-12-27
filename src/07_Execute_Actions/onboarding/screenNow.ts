// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? Sloane in conversation (voice.ts sloaneChat) is a small model with her framing and the
 * last turns. Asked the time, how many people are about or which model she is, such a model makes an answer up, and
 * shown the facts it still gets them wrong too often to be taken at its word (MANUAL.md, "Onboarding and the spatial
 * HUD", has the figures and how they were taken). This file holds the facts and keeps her to them. All of it works from
 * one reading of the person's screen at the moment of the ask (screenNow), taken from the HUD's own snapshot
 * (05_Observe_Environment/telemetry.ts SipocSnapshot) and the brain readout (09_Cognition/brainReadout.ts): the city's
 * clock, where they stand, on foot or at the wheel, the people in the city and the vehicles in the streets, how many
 * of those people wait at lights, are on crosswalks or are at work indoors, the picture quality and frame rate, and
 * which model answers. Three things are made of it:
 * - the answers (factLine): a plain question about one of those facts (06_Make_Decisions/screenAsk.ts) is answered in
 *   the page's own words, and no model is asked;
 * - the block (nowLine): for anything else the model is shown the facts, in one short paragraph built the same way
 *   every time and set just before the person's last turn (voice.ts chatPrompt), so the framing and the older turns
 *   before it stay the prefix a runtime has already read;
 * - the check (ungrounded): the model's reply is read for figures, a sentence at a time, and one that states a figure
 *   the screen does not show is not said: the model is stopped and the person gets groundedLine, the facts in the
 *   page's own words. Its rules, and what they cannot see, stand with it below. The console alone (?boot=tty) runs no
 *   city, has no screen to read and is not checked.
 * It is also the page's one list of the city's figures (ScreenNow, and cityCounts for the counts in their order with
 * their words): anything else that shows the person a figure of the city outside the HUD reads it from here, through
 * the same screenNow over the same snapshot, so what Sloane may say and what a card shows cannot differ. A figure that
 * is not in the list is one she would be stopped for saying: it is added here first.
 * What breaks if it is removed? Sloane's chat goes back to framing and turns alone: every number she gives about the
 * city is the model's guess, and nothing stops one from being shown as the city's own.
 */
import type { SipocSnapshot } from '../../05_Observe_Environment/telemetry.ts'
import { asksCount, screenAsk, type ScreenFact } from '../../06_Make_Decisions/screenAsk.ts'

/** What the person's screen shows at one ask: every fact about the city that Sloane may state as a figure. */
export interface ScreenNow {
  /** The city's clock as the HUD shows it, 24-hour HH:MM. */
  readonly clock: string
  /** Where the person is: the HUD's district line (a district and its crossing, or a region's place). */
  readonly place: string
  /** On foot (false: at a wheel, and `speedKmh` is the car's). */
  readonly onFoot: boolean
  /** The car's speed in whole km/h; 0 on foot. */
  readonly speedKmh: number
  /**
   * People in the city: the whole crowd, whatever each is doing (the HUD's Population row). Those at work indoors are
   * among them, so this is never "people in the streets".
   */
  readonly people: number
  /** Vehicles in the streets. */
  readonly vehicles: number
  /** Of those people: the ones waiting at a light, and the ones on a crosswalk (the HUD's own two rows). */
  readonly waiting: number
  readonly crossing: number
  /** Of those people: the ones at a desk in the indoor workplaces; null where the region has none to count. */
  readonly working: number | null
  /** The picture quality tier's name (Lite, Medium, Ultra...) and whether the governor chose it. */
  readonly quality: string
  readonly auto: boolean
  /** Frames a second, whole. */
  readonly fps: number
  /** The model that answers, by its name, and whether it runs on this device; null when unknown or not a plain name. */
  readonly model: string | null
  readonly local: boolean
}

/** The part of the brain readout the block says (09_Cognition/brainReadout.ts BrainReadout: the model and where it runs). */
export interface BrainNow { readonly model: string | null; readonly local: boolean }

/** A model's name as the block prints it: a plain file or tag name. A person may have named the file, so nothing else goes into the prompt. */
const MODEL_NAME = /^[A-Za-z0-9][A-Za-z0-9._:+-]{0,79}$/
/** The HUD's own place line, held to one short line whatever a region's data holds. */
const PLACE_MAX = 80

const whole = (n: unknown): number => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.round(n) : 0)

/** The screen's facts from the HUD's snapshot and the brain readout, at the moment of an ask. */
export function screenNow(s: SipocSnapshot, brain: BrainNow | null = null): ScreenNow {
  const onFoot = s.input.mode !== 'vehicle'
  const model = brain !== null && typeof brain.model === 'string' && MODEL_NAME.test(brain.model) ? brain.model : null
  return {
    clock: s.customer.clock,
    place: s.customer.district.replace(/\s+/g, ' ').trim().slice(0, PLACE_MAX),
    onFoot,
    speedKmh: onFoot ? 0 : whole(s.customer.speedKmh),
    people: whole(s.process.pedestrians),
    vehicles: whole(s.process.vehicles),
    waiting: whole(s.process.waiting),
    crossing: whole(s.process.crossing),
    working: typeof s.process.working === 'number' ? whole(s.process.working) : null,
    quality: s.quality.label,
    auto: s.quality.auto,
    fps: whole(s.output.fps),
    model,
    local: brain?.local === true,
  }
}

/** One of the city's counts: which it is, how many, and the words that say what is counted. */
export interface CityCount {
  readonly key: 'people' | 'vehicles' | 'waiting' | 'crossing' | 'working'
  readonly count: number
  /** What is counted, to follow the number: "people in the city", "people waiting at lights". */
  readonly label: string
}

/**
 * The city's counts in the list's one order, each with its words: the people in the city and the vehicles in the
 * streets, then three counts that are parts of those people: who waits at lights, who is on a crosswalk, and who is
 * at work indoors (left out where the region has none to count). The page's answers, the check's allowed figures and
 * any card that shows the city's numbers read this list and no other.
 */
export function cityCounts(n: ScreenNow): readonly CityCount[] {
  return [
    { key: 'people', count: n.people, label: 'people in the city' },
    { key: 'vehicles', count: n.vehicles, label: 'vehicles in the streets' },
    { key: 'waiting', count: n.waiting, label: 'people waiting at lights' },
    { key: 'crossing', count: n.crossing, label: 'people on crosswalks' },
    ...(n.working === null ? [] : [{ key: 'working' as const, count: n.working, label: 'people at work indoors' }]),
  ]
}

/**
 * The block as the prompt carries it: one parenthesis, the same order every time, every count with its unit and
 * written in plain digits (a small model reads 1204 as one number and may read 1,204 as two).
 */
export function nowLine(n: ScreenNow): string {
  const parts = [
    `city clock ${n.clock}`,
    n.onFoot ? `on foot at ${n.place}` : `driving at ${n.speedKmh} km/h at ${n.place}`,
    `${n.people} people in the city and ${n.vehicles} vehicles in the streets`,
    `of those people ${n.waiting} waiting at lights${n.working === null ? ' and' : ','} ${n.crossing} on crosswalks${n.working === null ? '' : ` and ${n.working} at work indoors`}`,
    `picture quality ${n.quality} at ${n.fps} frames a second`,
    ...(n.model === null ? [] : [`your words come from the model ${n.model}${n.local ? ' on this device' : ''}`]),
  ]
  return `(On the person's screen now: ${parts.join('; ')}. These are the only figures you have about the city: give them exactly, and say you do not know any other.)`
}

/** A count with its thousands set off, as the page says it to a person. */
const said = (n: number): string => n.toLocaleString('en-US')

/**
 * What the person is told in place of a reply that stated a figure the screen does not show: that she will not guess,
 * and the facts themselves, in the page's own words.
 */
export function groundedLine(n: ScreenNow): string {
  const where = n.onFoot ? `you are on foot at ${n.place}` : `you are driving at ${said(n.speedKmh)} km/h at ${n.place}`
  const indoors = n.working === null ? '' : `, ${said(n.working)} at work indoors`
  return `I would rather not guess at numbers. What your screen shows right now: it is ${n.clock} in the city, ${where}, with ${said(n.people)} people in all (${said(n.waiting)} waiting at lights, ${said(n.crossing)} on crosswalks${indoors}) and ${said(n.vehicles)} vehicles in the streets.`
}

/** A count with its words, as a person says it: "no people on crosswalks", "1 person on a crosswalk", "1,204 people in the city". */
function counted(c: CityCount): string {
  if (c.count !== 1) return `${c.count === 0 ? 'no' : said(c.count)} ${c.label}`
  return `1 ${c.label.replace(/^people/, 'person').replace(/^vehicles/, 'vehicle').replace('on crosswalks', 'on a crosswalk').replace('at lights', 'at a light')}`
}

/** The sentence for one or two of the list's counts. Those that are parts of the people say that they are the whole city's, not those of the street in view. */
function countLine(n: ScreenNow, ...keys: CityCount['key'][]): string {
  const rows = cityCounts(n).filter((c) => keys.includes(c.key))
  if (rows.length < keys.length) return 'Your screen holds no count of people at work indoors in this region.'
  const all = rows.map((c) => `${counted(c)}${c.key === 'people' || c.key === 'vehicles' ? '' : ' in the city'}`).join(' and ')
  return `There ${rows[0].count === 1 ? 'is' : 'are'} ${all} right now.`
}

/** What the page says of one fact on the list; null where the screen does not hold it yet. */
function factSaid(fact: ScreenFact, n: ScreenNow): string | null {
  switch (fact) {
    case 'time': return n.clock === '' ? null : `It is ${n.clock} in the city.`
    case 'place': return n.place === '' ? null : `You are ${n.onFoot ? 'on foot' : 'driving'} at ${n.place}.`
    case 'busy': return countLine(n, 'people', 'vehicles')
    case 'speed': return n.onFoot ? 'You are on foot, and your screen shows a speed only at the wheel.' : `You are driving at ${said(n.speedKmh)} km/h.`
    case 'quality': return n.quality === '' ? null : `The picture quality is ${n.quality}${n.auto ? ', chosen automatically' : ''}.`
    case 'frames': return n.fps === 0 ? null : `The picture runs at ${said(n.fps)} ${n.fps === 1 ? 'frame' : 'frames'} a second.`
    case 'model': return n.model === null ? null : `When we talk, my words come from the model ${n.model}${n.local ? ', which runs on this device' : ', which does not run on this device'}.`
    default: return countLine(n, fact)
  }
}

/**
 * The answer to a plain question about the list (06_Make_Decisions/screenAsk.ts), a sentence for each fact asked for,
 * in the page's own words: no model is asked, so it is what the screen shows and nothing else. Null when the screen
 * does not hold one of them (no model is named yet, no frame rate): the question then goes on to the conversation.
 */
export function factLine(facts: readonly ScreenFact[], n: ScreenNow): string | null {
  const lines = facts.map((f) => factSaid(f, n))
  return lines.length === 0 || lines.includes(null) ? null : lines.join(' ')
}

/** A clock time read from text: the hour as written, the minute where one was, and am or pm where said. */
interface Time { readonly hour: number; readonly minute: number | null; readonly half: 'am' | 'pm' | null }
/** What a text states: its numbers by value, its ordinals (3rd: never an hour), its clock times, and its loose plurals by size (dozens 12, hundreds 100...). */
interface Figures { readonly numbers: number[]; readonly ordinals: number[]; readonly times: Time[]; readonly loose: number[] }
/** One of them where it stands: the words it was written with (`from` to `to` of the text's words) and the unit written against it (60fps). */
interface Figure { readonly kind: 'number' | 'ordinal' | 'time' | 'loose'; readonly value: number; readonly time: Time | null; readonly unit: string; readonly from: number; readonly to: number }
/** A text word by word, in lower case: as written, less the marks around each, and its figures in order. */
interface Reading { readonly raw: readonly string[]; readonly words: readonly string[]; readonly figures: readonly Figure[] }

const UNITS: Readonly<Record<string, number>> = Object.freeze({
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
})
const TENS: Readonly<Record<string, number>> = Object.freeze({ twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 })
const SCALES: Readonly<Record<string, number>> = Object.freeze({ hundred: 100, thousand: 1000, million: 1e6, billion: 1e9 })
const LOOSE: Readonly<Record<string, number>> = Object.freeze({ dozens: 12, hundreds: 100, thousands: 1000, millions: 1e6, billions: 1e9 })

/** Marks around a word that are not part of it. */
const EDGES = /^[\s"'“”‘’()[\]{}<>*_~≈+-]+|[\s"'“”‘’()[\]{}<>*_.,;:!?…-]+$/g
/** A clock time: 21:40, 9:40pm. */
const CLOCK = /^(\d{1,2}):(\d{2})(am|pm)?$/
/** A number, with the unit a person may write against it: 1204, 1,204, 3.5, 60fps, 40km/h, 12%, 2k, 9pm, 3rd. */
const NUMBER = /^(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?(%|k|km\/h|kmh|km|m|s|ms|fps|x|st|nd|rd|th|am|pm)?$/
/** A word a mark closes: the number, or the clause, ends with it. */
const CLOSED = /[.,;:!?…)]$/

/** A word that multiplies the number before it: a hundred, a thousand..., a dozen. */
const scales = (w: string | undefined): boolean => w !== undefined && (Object.hasOwn(SCALES, w) || w === 'dozen')
/** A word made of number words alone: sixteen, twenty-four, hundred, dozen. */
const numberWord = (w: string | undefined): boolean => w !== undefined && w !== '' && w.split('-').every((p) => Object.hasOwn(UNITS, p) || Object.hasOwn(TENS, p) || scales(p))
/** Set phrases with a number in them that say no figure: always, all day, all round. */
const PHRASE = /^(?:24\/7|24-hours?|twenty-four-hours?|360-degrees?)$/

/**
 * A number joined to the word it measures (10-story, forty-story, 300-meter): its value and that word. Null for a
 * name (14-a) and for a number under ten, which a set phrase holds far more often than a figure (one-way, 2-lane).
 */
function joined(w: string): { readonly value: number; readonly unit: string } | null {
  const parts = w.split('-')
  const at = parts.findIndex((p) => !NUMBER.test(p) && !numberWord(p))
  if (at < 1 || !/^[a-z]{3,}$/.test(parts[at])) return null
  const { figures } = read(parts.slice(0, at).join(' '))
  return figures.length === 1 && figures[0].kind === 'number' && figures[0].value >= 10 ? { value: figures[0].value, unit: parts[at] } : null
}

/** The value of one word of units or tens (nine, forty, forty-five); null for any other. */
function small(w: string | undefined): number | null {
  const [a, b, ...rest] = (w ?? '').split('-')
  if (rest.length > 0) return null
  if (b === undefined) return UNITS[a] ?? TENS[a] ?? null
  return Object.hasOwn(TENS, a) && UNITS[b] > 0 && UNITS[b] < 10 ? TENS[a] + UNITS[b] : null
}

/**
 * A clock time in words from the `i`th on, an hour and its minutes side by side, which is no way to say a number: "five
 * thirty", "twenty-one forty-five", "nine oh five". Null where none stands there.
 */
function spoken(raw: readonly string[], words: readonly string[], i: number): { readonly hour: number; readonly minute: number; readonly to: number } | null {
  const open = (at: number): boolean => !CLOSED.test(raw[at])
  /** A ten and a unit written apart ("forty five") are one value. */
  const value = (at: number): { v: number; to: number } | null => {
    const v = small(words[at])
    if (v === null) return null
    const unit = v >= 20 && v % 10 === 0 && open(at) ? UNITS[words[at + 1]] : undefined
    return unit !== undefined && unit > 0 && unit < 10 ? { v: v + unit, to: at + 1 } : { v, to: at }
  }
  const hour = value(i)
  if (hour === null || hour.v < 1 || hour.v > 23 || !open(hour.to)) return null
  if (words[hour.to + 1] === 'oh') {
    const minute = UNITS[words[hour.to + 2]]
    return minute > 0 && minute < 10 ? { hour: hour.v, minute, to: hour.to + 2 } : null
  }
  const minute = value(hour.to + 1)
  return minute !== null && minute.v >= 10 && minute.v < 60 && !scales(words[minute.to + 1]) ? { hour: hour.v, minute: minute.v, to: minute.to } : null
}

/** What follows an hour and makes it one ("nine o'clock"), or says which half of the day it is in ("9 pm", "5:30 in the afternoon", "eight tonight"). */
const OCLOCK = /^o['’]clock\b\s*/
const DAYPART = /^(?:(am|pm)|(?:in the|this) (morning|afternoon|evening)|(?:at )?(night|tonight))\b/

/** What a clock is said to read is an hour ("the clock reads 9", "the city clock strikes twelve"). */
const READS = /\bclock (?:now |just |has )?(?:reads|says|shows|strikes|struck|is at|stands at)$/

/** A figure as the words around it make it: a number that they turn into a clock time, or a time that they put in one half of the day. */
function onClock(f: Figure, raw: readonly string[], words: readonly string[]): Figure {
  const hour = f.time?.hour ?? (f.kind === 'number' && f.unit === '' && Number.isInteger(f.value) && f.value <= 24 ? f.value : null)
  if (hour === null) return f
  if (f.time === null && READS.test(words.slice(Math.max(0, f.from - 4), f.from).join(' '))) return { ...f, kind: 'time', value: 0, time: { hour, minute: null, half: null } }
  if (CLOSED.test(raw[f.to])) return f
  const after = words.slice(f.to + 1, f.to + 5).join(' ')
  const day = DAYPART.exec(after.replace(OCLOCK, ''))
  if (day === null && !OCLOCK.test(after)) return f
  const said = day === null ? null : day[1] !== undefined ? (day[1] as 'am' | 'pm') : day[2] !== undefined ? (day[2] === 'morning' ? 'am' : 'pm') : hour > 4 && hour < 24 && hour !== 12 ? 'pm' : 'am'
  return { ...f, kind: 'time', value: 0, time: { hour, minute: f.time?.minute ?? null, half: f.time?.half ?? said } }
}

/**
 * The figures a text states, each where it stands. Words are read one at a time, less the marks around them: a clock
 * time (21:40, "five thirty", "9 in the evening"), a number (a range such as 5-10 is its two numbers; 3rd is an
 * ordinal), a run of number words (twenty-four, two hundred and four), a loose plural, a number joined to the word it
 * measures (10-story). Any other word with digits in it is a name (14A, Qwen2.5-0.5B, tiny-a.gguf) and states nothing.
 */
function read(text: string): Reading {
  const figures: Figure[] = []
  // "9 pm" is one word, like "9pm"; a.m. and p.m. lose their points once the marks around the word are off.
  const raw = text.toLowerCase().replace(/(\d)\s+(?=(?:a\.?m|p\.?m)\b)/g, '$1').split(/\s+/)
  const words = raw.map((w) => w.replace(EDGES, '').replace(/a\.m$/, 'am').replace(/p\.m$/, 'pm'))
  const add = (kind: Figure['kind'], value: number, from: number, to = from, unit = '', time: Time | null = null): void => { figures.push({ kind, value, time, unit, from, to }) }
  /** A run of number words under way: the total so far, the part under a thousand, and its first and last word (-1: none is open). */
  let total = 0, part = 0, first = -1, last = -1
  const close = (): void => {
    if (first >= 0) add('number', total + part, first, last)
    total = 0; part = 0; first = -1
  }
  for (let i = 0; i < words.length; i++) {
    const w = words[i]
    if (w === '') continue
    if (PHRASE.test(w)) { close(); continue }
    const clock = CLOCK.exec(w)
    if (clock) {
      close()
      add('time', 0, i, i, '', { hour: Number(clock[1]), minute: Number(clock[2]), half: (clock[3] as 'am' | 'pm' | undefined) ?? null })
      continue
    }
    // A range or a pair written with a dash or a slash is each of its numbers; a name is not split.
    const pieces = /^\d[\d,.]*(?:[-–/]\d[\d,.]*)+$/.test(w) ? w.split(/[-–/]/) : [w]
    let found = false
    for (const p of pieces) {
      const m = NUMBER.exec(p)
      if (!m) continue
      found = true
      close()
      const value = Number(m[1].replace(/,/g, '') + (m[2] ?? ''))
      const unit = m[3]
      const next = words[i + 1]
      if (unit === 'am' || unit === 'pm') add('time', 0, i, i, '', { hour: value, minute: null, half: unit })
      // "5 thousand", "2 dozen": the digits open a number its words go on with.
      else if (unit === undefined && scales(next) && pieces.length === 1 && !CLOSED.test(raw[i])) { part = value; first = i; last = i }
      else if (unit === 'st' || unit === 'nd' || unit === 'rd' || unit === 'th') add('ordinal', value, i)
      else add('number', unit === 'k' ? value * 1000 : value, i, i, unit === 'k' ? '' : unit)
    }
    if (found) continue
    const measure = w.includes('-') ? joined(w) : null
    if (measure !== null) { close(); add('number', measure.value, i, i, measure.unit); continue }
    if (/\d/.test(w)) { close(); continue }
    if (Object.hasOwn(LOOSE, w)) { close(); add('loose', LOOSE[w], i); continue }
    // Number words: "twenty-four" is two of them; "and" joins a run already open when a number word follows it.
    if (!numberWord(w)) {
      if (!(first >= 0 && w === 'and' && numberWord(words[i + 1]) && !scales(words[i + 1]))) close()
      continue
    }
    const time = first < 0 ? spoken(raw, words, i) : null
    if (time !== null) {
      add('time', 0, i, time.to, '', { hour: time.hour, minute: time.minute, half: null })
      i = time.to
      continue
    }
    const run: number[][] = w.split('-').map((p) => (Object.hasOwn(UNITS, p) ? [UNITS[p], 0] : Object.hasOwn(TENS, p) ? [TENS[p], 0] : p === 'dozen' ? [12, 2] : [SCALES[p], 1]))
    // Units and tens add up; a hundred or a dozen multiplies what stands before it (one, if nothing does); a thousand
    // or more does the same and closes the group. A comma or a stop after the word ends the number.
    for (const [v, kind] of run) {
      if (kind === 0) part += v
      else if (kind === 2 || v === 100) part = (part || 1) * v
      else { total += (part || 1) * v; part = 0 }
    }
    if (first < 0) first = i
    last = i
    if (CLOSED.test(raw[i])) close()
  }
  close()
  return { raw, words, figures: figures.map((f) => onClock(f, raw, words)) }
}

/** The figures a text states, by kind and by value. */
export function figuresIn(text: string): Figures {
  const out: Figures = { numbers: [], ordinals: [], times: [], loose: [] }
  for (const f of read(text).figures) {
    if (f.time !== null) out.times.push(f.time)
    else if (f.kind === 'ordinal') out.ordinals.push(f.value)
    else if (f.kind === 'loose') out.loose.push(f.value)
    else out.numbers.push(f.value)
  }
  return out
}

/** Words that open another clause: what follows them is said of something else. */
const JOINS = /^(?:and|but|while|whereas|plus|including|though|although)$/
/** A word that is only a list's mark ("- People: 1204 - Vehicles: 96"). */
const BULLET = /^[-–—•*·]+$/

/**
 * A reply still arriving, up to what may be judged, and shown, now: the first figure of a clause still open is held
 * back with what follows it, since it may still be growing ("two hundred" may go on to "and four", "3" to "3 pm") and
 * what it counts may still be coming ("27 people" may go on to "waiting at lights"). A mark, or a word that opens
 * another clause, closes it; the end of the reply does too (the whole of it is read then).
 */
export function settled(text: string): string {
  let cut = -1
  let before: string | undefined
  for (const m of text.matchAll(/\S+/g)) {
    const w = m[0].toLowerCase().replace(EDGES, '')
    const number = read(w).figures.length > 0
    // An "and" after a number may be the number's own ("two hundred and four") and closes nothing yet.
    if (JOINS.test(w) && !(before !== undefined && (numberWord(before) || NUMBER.test(before)))) cut = -1
    else if (number && cut < 0) cut = m.index
    if (CLOSED.test(m[0])) cut = -1
    before = w
  }
  return cut < 0 ? text : text.slice(0, cut).trimEnd()
}

/** What a figure counts, as far as the words around it say: a fact of the list, the workplaces of her framing, or something else. */
type Counted = CityCount['key'] | 'workplaces' | 'speed' | 'frames' | 'other'
/** The nouns a figure may count. The people of the city are its agents (voice.ts FRAMING); a sub-agent is none of them. */
const NOUNS: readonly (readonly [Counted, RegExp])[] = [
  ['people', /^(?:people|persons?|pedestrians?|crowds?|citizens?|residents?|inhabitants?|population|folks?|individuals?|humans?|souls|ppl|agents?)$/],
  ['vehicles', /^(?:vehicles?|cars?|automobiles?|traffic)$/],
  ['working', /^(?:workers?|employees?|staff)$/],
  ['workplaces', /^(?:workplaces?|offices?)$/],
  ['frames', /^(?:frames?|fps|hz)$/],
  ['speed', /^(?:km\/h|kmh|kph|speed)$/],
  ['other', /^(?:sub-agents?|robots?|taxis?|cabs?|bus|buses|trucks?|vans?|bikes?|drivers?|districts?|regions?|blocks?|streets?|avenues?|roads?|intersections?|crossings?|crosswalks?|buildings?|towers?|floors?|shops?|stores?|homes?|houses?|lamps?|lights?|trees?|signals?|tiers?|percent|seconds?|minutes?|hours?|days?|weeks?|months?|years?|met(?:er|re)s?|kilomet(?:er|re)s?|km|miles?|mph|degrees?|dollars?|times)$/],
]
/** What singles out a part of the people, by what they do or where they are; the first that fits (one who waits to cross waits). */
const PARTS: readonly (readonly [CityCount['key'], RegExp])[] = [
  ['waiting', /^wait(?:s|ing)?$/],
  ['crossing', /^cross(?:es|ing|ings|walks?)?$/],
  ['waiting', /^(?:lights?|signals?)$/],
  ['working', /^(?:work(?:s|ing|places?)?|jobs?|desks?|offices?|indoors|inside)$/],
]
/** Words that end the noun a figure counts and begin what is said of it ("27 | at the lights", "143 people | are working", "58 frames | a second"). */
const LINKS = /^(?:at|on|in|of|by|for|from|to|with|through|along|across|a|an|per|are|is|was|were|be|have|has|who|that|which|there|here)$/
/** Words that say a count is the whole city's. */
const WHOLE = /^(?:city|town|total|all|altogether|overall|streets?|roads?)$/
/** A plural noun by its shape: it ends in s, but not as anxious, homeless or this do. */
const PLURAL = /^[a-z-]{2,}[^siu]s$/
/** Words of that shape after a number that name nothing it counts ("415 indoors", "96 seems right"). */
const NO_NOUN = /^(?:always|besides|does|downstairs|feels|indoors|looks|makes|means|others|outdoors|perhaps|remains|seems|sometimes|sounds|towards|upstairs)$/

const nounOf = (w: string): Counted | null => NOUNS.find(([, re]) => re.test(w))?.[0] ?? null
/** The noun right after a figure, any plural among them: "96 dogs" counts something, and nothing of the list's. */
const afterOf = (w: string): Counted | null => nounOf(w) ?? (PLURAL.test(w) && !NO_NOUN.test(w) ? 'other' : null)
const partIn = (words: readonly string[]): Counted | null => PARTS.find(([, re]) => words.some((w) => re.test(w)))?.[0] ?? null
/** The nouns among `words`, those of the list before any other. */
const nounsIn = (words: readonly string[]): readonly Counted[] => {
  const all = new Set(words.map(nounOf).filter((n) => n !== null))
  return all.size > 1 ? [...all].filter((n) => n !== 'other') : [...all]
}
/**
 * The noun that the words after a number (or after a "how many") name, before anything is said of it ("27 of them",
 * "hundreds of cars": an "of" leads to it). Nouns side by side are one, named by its last ("320 office workers"), but
 * for the workplaces' own ("sixteen workplace locations").
 */
function nounNear(after: readonly string[]): Counted | null {
  const from = after[0] === 'of' ? 1 : 0
  const link = after.findIndex((w, i) => i >= from && LINKS.test(w))
  const near = after.slice(from, link < 0 ? undefined : link).map(afterOf)
  let at = near.findIndex((n) => n !== null)
  if (at < 0) return null
  const first = near[at]
  while (near[at + 1]) at++
  return near[at] === 'other' && first === 'workplaces' ? first : near[at]
}

/**
 * The words of a figure's own clause after it (`step` 1) or before it (-1): to the next mark, joining word, list mark
 * or figure. An ordinal is a name's ("3rd Ave") and ends nothing.
 */
function clause(r: Reading, k: number, step: 1 | -1): string[] {
  const f = r.figures[k]
  let j = k + step
  while (r.figures[j]?.kind === 'ordinal') j += step
  const near = r.figures[j]
  const out: string[] = []
  if (step > 0) {
    if (CLOSED.test(r.raw[f.to])) return out
    for (let i = f.to + 1; i < (near?.from ?? r.words.length); i++) {
      if (JOINS.test(r.words[i]) || BULLET.test(r.raw[i]) || r.raw[i].startsWith('(')) break
      out.push(r.words[i])
      if (CLOSED.test(r.raw[i])) break
    }
    return out
  }
  if (r.raw[f.from].startsWith('(')) return out
  for (let i = f.from - 1; i > (near?.to ?? -1); i--) {
    // Looking back, a colon joins a name to its figure ("Vehicles: 96"); every other mark closed the clause before.
    if (JOINS.test(r.words[i]) || BULLET.test(r.raw[i]) || (CLOSED.test(r.raw[i]) && !r.raw[i].endsWith(':'))) break
    out.unshift(r.words[i])
    if (r.raw[i].startsWith('(')) break
  }
  return out
}

/** Places that "a" or "the" is enough to single out. */
const CORNERS = 'intersection|junction|corner|block|square|plaza|district|quarter|neighbou?rhood|spot|location'
/**
 * Words that put a count somewhere: at one place of the city's many, singled out ("this street", "your crosswalk", "the
 * left light", "a busy intersection", "this part of the city"), or (the group) over the whole city. "The light" and "the
 * street" single nothing out: people wait at the light all over the city.
 */
const PLACES = new RegExp(String.raw`\b(?:(?:this|that|your|our|my|one|each|every|another|same|next|nearest|nearby|left|right|single) (?:[\w'’-]+ )?(?:street|road|avenue|ave|lane|alley|boulevard|crossing|crosswalk|sidewalk|pavement|light|signal|park|area|part|side|section|sector|zone|building|tower|floor|shop|store|room|${CORNERS})|(?:an?|the) (?:[\w'’-]+ )?(?:${CORNERS})|downtown|uptown|midtown)\b(?: of (?:the|this|our) (?:city|town)\b)?|\b(city|town|map|total|all|altogether|overall)\b`, 'g')
/** Near the person or in their sight, which no count of the whole city is. */
const NEAR = /\b(?:ahead|nearby|visible|close by|next to|beside|in (?:front|view|sight)|(?:near|around|behind) (?:you|us|here|me))\b/
/** How a street's name may end, written out or not. */
const ENDINGS = '(?:st|street|ave|avenue|rd|road|ln|lane|dr|drive|blvd|boulevard|way|ct|court|pl|place|cres|crescent|pkwy|parkway)'

/** The names in the place line, as a sentence may write them: the district or region it opens with, and each street of its crossing. Null where it names none. */
function namesIn(place: string): RegExp | null {
  const names = place.toLowerCase().split(/\s*[·&—]\s*/).map((part) => part.replace(/[^\p{L}\p{N}\s'’-]/gu, '').trim()).filter((part) => /\p{L}/u.test(part))
  if (names.length === 0) return null
  const forms = names.map((name) => {
    const street = new RegExp(`^(.+?) ${ENDINGS}$`).exec(name)
    // "3rd Ave" is the 3rd whatever follows it; any other street is its name with one of the endings.
    return street === null ? name : /^\d/.test(street[1]) ? street[1] : `${street[1]} ${ENDINGS}`
  })
  return new RegExp(String.raw`(?:^|\s)(?:${forms.join('|')})(?:\s|['’]|$)`)
}

/** How a phrase of place opens. */
const AT = /^(?:here|at|in|on|near|around|along|by|down|outside)$/

/**
 * The phrase of place a sentence opens with, up to its first mark if that is a comma ("At Harbour, there are..."): it is
 * said of every count after it. Empty where the sentence opens with anything else, one with a verb of its own among them.
 */
function openedAt(r: Reading): string {
  const first = r.words.findIndex((w) => w !== '')
  const end = r.raw.findIndex((w, i) => i >= first && CLOSED.test(w))
  if (first < 0 || end < 0 || !r.raw[end].endsWith(',') || !AT.test(r.words[first])) return ''
  const phrase = r.words.slice(first, end + 1).join(' ')
  return /\b(?:is|are|was|were|has|have)\b|\b(?:i|you|we|they|it) \S/.test(phrase) ? '' : phrase
}

/**
 * Whether the words around a count put it in one place, where the screen has no count to give: near the person, on a
 * street of their crossing or in their district (`names`), or at one place of the city's many ("on your crosswalk",
 * "this street is busy with 24 vehicles", "an intersection where 799 people..."). The words after the count say so
 * before those in front of it, those of its own clause before the phrase the sentence opens with (`opened`), and the
 * nearest first: "this street, in a city of 1,204 people" is about the city.
 */
function inOnePlace(after: readonly string[], before: readonly string[], opened: string, names: RegExp | null): boolean {
  /** One place (true), the whole city (false), or neither named (null). */
  const says = (words: string, nearest: 0 | -1): boolean | null => {
    if (NEAR.test(words) || names?.test(words) === true) return true
    const place = [...words.matchAll(PLACES)].at(nearest)
    return place === undefined ? null : place[1] === undefined
  }
  return says(after.join(' '), 0) ?? (after.some((w) => /^(?:streets|roads)$/.test(w)) ? false : says(before.join(' '), -1) ?? says(opened, -1) ?? false)
}

/** A count of what passes in a time ("36 vehicles per hour"), which the screen does not hold: it counts what is there now. */
const RATE = /\b(?:per|an?) (?:second|minute|hour|day|night|week|month|year)\b/
/** Words that say of a count that it is the whole city's, to a question about one place of it. */
const EVERYWHERE = /^(?:city|town|total|all|altogether|overall|streets|roads)$/
/** Who else may be said to move at a speed: the one on the screen is the person's own car's. */
const OTHERS = /^(?:traffic|cars|vehicles|automobiles|everyone|people|pedestrians|crowds?|agents)$/

/**
 * What the `k`th figure of a reading counts: the noun after it, or before it where none follows ("a population of
 * 1,204"), and for people the part of them its clause singles out (waiting at lights, on crosswalks, at work). Null
 * when its words do not say. `sought` is what the question counted (soughtIn): it stands where the clause names
 * nothing, and where the question was narrower than the noun ("how many are at work?" "143 people"; "how many cars did
 * I pass?" "96 cars"), unless the clause says that the count is the whole city's and not what someone in it did.
 * A count that its words put in one place (inOnePlace; `names` are the person's own, namesIn), and a speed said of
 * anyone but the person, is something the list does not hold. So is a count that answers a question about one place
 * (`here`: "how many people are at this intersection?") and does not say that it is the whole city's.
 */
function countedBy(r: Reading, k: number, sought: readonly Counted[] | null, names: RegExp | null, here = false): readonly Counted[] | null {
  const f = r.figures[k]
  const before = clause(r, k, -1)
  const speed = (): readonly Counted[] => (before.some((w) => OTHERS.test(w)) ? ['other'] : ['speed'])
  if (f.unit !== '') return nounOf(f.unit) === 'speed' ? speed() : [nounOf(f.unit) ?? 'other']
  const ofWhole = (a: Figure | undefined, b: Figure | undefined): boolean =>
    a !== undefined && b !== undefined && /^(?:out )?of(?: (?:the|all|its|those|these|our))*$/.test(r.words.slice(a.to + 1, b.from).join(' '))
  // "320 of the 1,204 people are at work": the second is the whole, and what is said of its people is said of the first.
  if (ofWhole(r.figures[k - 1], f)) return ['people']
  const after = ofWhole(f, r.figures[k + 1]) ? clause(r, k + 1, 1).filter((w) => nounOf(w) !== 'people') : clause(r, k, 1)
  if (/^kilomet(?:er|re)s? (?:per|an) hour/.test(after.join(' ')) || (after[0] !== undefined && nounOf(after[0]) === 'speed')) return speed()
  if (/^times (?:per|a|every) second/.test(after.join(' '))) return ['frames']
  const noun = nounNear(after)
  // "You passed 96 cars": what someone did. "I can tell you there are 96 cars" is no such thing.
  const unlisted = sought?.[0] === 'other' && before.slice(before.lastIndexOf('there') + 1).some((w) => /^(?:you|i|we)$/.test(w))
  const narrower = unlisted || ![...after, ...before].some((w) => WHOLE.test(w)) ? sought : null
  const placed = (what: readonly Counted[]): readonly Counted[] =>
    inOnePlace(after, before, openedAt(r), names) || RATE.test(after.join(' ')) || (here && ![...after, ...before].some((w) => EVERYWHERE.test(w))) ? ['other'] : what
  // The list's vehicles are all of them: a clause that singles some out counts something else.
  if (noun === 'vehicles') return after.some((w) => /^(?:wait(?:ing)?|parked|stopped)$/.test(w)) || narrower?.[0] === 'other' ? ['other'] : placed(['vehicles'])
  if (noun !== null && noun !== 'people') return noun === 'working' ? placed([noun]) : [noun]
  const [named] = noun === null ? nounsIn(before) : []
  const part = partIn(after) ?? (named === undefined || named === 'people' || named === 'other' || named === 'workplaces' ? partIn(before) : null)
  if (part !== null) {
    // "The workplaces: 16", "the sixteen workplaces hold 320": either may be meant.
    if (named === 'workplaces') return ['workplaces', part]
    // "140 vehicles are out, and 310 are at the lights" says it of the vehicles: a part of the people needs people named.
    const earlier = noun === null && named !== 'people' ? r.figures.slice(0, k).map((_, j) => nounNear(clause(r, j, 1))) : []
    return earlier.includes('vehicles') && !earlier.includes('people') ? ['other'] : placed([part])
  }
  if (named !== undefined && named !== 'people') return [named]
  if (noun === null && named === undefined) return sought
  return narrower !== null && narrower.every((c) => c === 'other' || PARTS.some(([key]) => key === c)) ? narrower : placed(['people'])
}

/**
 * What a question counts ("how many people are at their desks?"); null when it names nothing that is counted. One that
 * counts people or vehicles in a way the list does not ("how many people did I pass?": screenAsk.ts asksCount, and none
 * of its forms) counts something else, so no count of the list's answers it.
 */
function soughtIn(question: string): readonly Counted[] | null {
  if (asksCount(question) && screenAsk(question) === null) return ['other']
  const { words } = read(question)
  // What "how many" counts is the noun after it ("how many robots work here?"), where one follows.
  const many = words.findIndex((w, i) => w === 'many' || (w === 'of' && /^(?:number|count|amount|total)$/.test(words[i - 1] ?? '')))
  const noun = many < 0 ? null : nounNear(words.slice(many + 1))
  if (noun !== null && noun !== 'people') return [noun]
  const nouns = nounsIn(words)
  const part = partIn(words)
  if (part !== null && nouns.every((n) => n === 'people' || n === 'other' || n === 'workplaces')) return [part]
  return nouns.length > 0 ? nouns : null
}

/** The words that make a sentence one about the city: what the block counts and what a reply might claim to count. */
const CITY_NOUN = /\b(?:people|persons?|pedestrians?|crowds?|citizens?|residents?|inhabitants|population|agents?|workers?|vehicles?|cars?|taxis?|cabs?|buses|trucks?|vans?|drivers?|traffic|workplaces?|desks?|districts?|regions?|blocks?|streets?|avenues?|buildings?|towers?|floors?|shops?|stores?|homes?|houses?|lamps?|lights?|trees?|signals?|robots?|frames?|fps|km\/h|kmh|kph|mph|speed|percent|tiers?)\b|%/i
/** Words that say a sentence is about the city, whatever it counts there. */
const THE_CITY = /\b(?:the|this|our|your) (?:whole |entire )?(?:city|town)\b/i
/** A question that asks for a figure outright: every number in its answer is a claim, however small. */
const HOW_MANY = /\bhow\s+(?:many|much|fast|busy|crowded|full)\b|\b(?:number|count|amount|total)\s+of\b|\bwhat(?:'s|’s|\s+is)?\s+(?:the\s+|my\s+)?(?:speed|frame\s*rate|fps|population)\b/i
/** One of them that is about the city though it names nothing of it ("how fast am I going?"). */
const HOW_IT_IS = /\bhow\s+(?:fast|busy|crowded|full)\b/i
/** A question about the clock: a bare number in its answer is an hour. */
const WHAT_TIME = /\b(?:what\s+time|the\s+time|what\s+hour|o['’]clock|how\s+late|how\s+early)\b|\bclock\b/i

/** The workplaces of Sloane's own framing (voice.ts FRAMING), whose number is hers to say wherever she likes. */
export const WORKPLACES = 16

/** A sentence that offers, asks or supposes ("you can...", "shall I...?", "if you wish"), and one that says it is done, which offers nothing. */
const OFFERS = /\b(?:can|could|may|might|shall|should|would|if|want|wish|like|ask|say|try|perhaps|maybe)\b|['’]d\b/i
const DONE = /\b(?:i|we|you|they)(?:\s+have|['’]ve)\b|\b(?:has|have)\s+been\b|\balready\b/i
/** What the city can be asked to do with its clock, its crowd, its traffic and its picture. */
const CHANGES = /^(?:change|adjust|set|turn|switch|move|shift|bring|raise|lower|increase|decrease|reduce|cut|drop|limit|upgrade|update|push|make|go|skip|jump|reset|advance)$/
/**
 * Whether a figure is what something could be changed to ("you can set the clock to 20:00", "shall I turn it to 8:00 or
 * 12:00?"): an offer, and no claim about the city. "Up to 5,000" is one, of how far it goes.
 */
function offered(r: Reading, k: number, sentence: string): boolean {
  if (DONE.test(sentence)) return false
  const f = r.figures[k]
  if (k > 0 && r.words.slice(r.figures[k - 1].to + 1, f.from).join(' ') === 'or') return offered(r, k - 1, sentence)
  const before = r.words.slice(0, f.from)
  const verbs = before.some((w) => CHANGES.test(w)) && (OFFERS.test(sentence) || CHANGES.test(r.words.find((w) => w !== '') ?? ''))
  return verbs && /(?<!\bup) to(?: (?:show|read|say|be))?(?: (?:about|around|exactly|roughly))?$/.test(before.join(' '))
}

/** A count as it may be said: itself, or rounded to two figures or to one ("about 1,200", "over a thousand"). */
function rounded(n: number): number[] {
  if (n < 10) return [n]
  const to = (figures: number): number => { const unit = 10 ** (Math.floor(Math.log10(n)) + 1 - figures); return Math.round(n / unit) * unit }
  return [n, to(2), to(1)]
}

/** Words that say a time is near and not yet, or no longer, there ("almost 18:00", "18:00 approaching"). */
const NEARLY = /(?:^|\s)(?:about|around|almost|nearly|approaching|nearing|roughly|close to|just (?:before|after|past)|coming up (?:to|on))$/
const APPROACHING = /^(?:is )?(?:almost here|approaching|nearing|coming up|or so)\b/
/** The most minutes between the clock and a time said that way. */
const NEAR_MINUTES = 10

/**
 * Whether a stated time is the clock's: the same minute where one is said (within a few of it where the words make it a
 * `near` one), the hour (or, past the half, the next) where it is not, and the right half of the day where one is said.
 */
function onTheClock(t: Time, hour: number, minute: number, near = false): boolean {
  const fits = (h: number): boolean => {
    const twelve = h % 12 === 0 ? 12 : h % 12
    return (t.hour === h || t.hour === twelve) && (t.half === null || (t.half === 'pm') === (h >= 12))
  }
  if (t.minute === null) return fits(hour) || (minute >= 30 && fits((hour + 1) % 24))
  for (let off = near ? -NEAR_MINUTES : 0; off <= (near ? NEAR_MINUTES : 0); off++) {
    const at = (hour * 60 + minute + off + 1440) % 1440
    if (at % 60 === t.minute && fits(Math.floor(at / 60))) return true
  }
  return false
}

/** The sentences of a text: each ends at its mark or its line. */
const sentences = (text: string): string[] => text.split(/(?<=[.!?…])\s+|\n+/)

/**
 * The first figure a reply states that the screen does not show, as a few words for the record, or null when it states
 * none. `shown` is the conversation she was given (the turns, not her framing): a figure the person said, or one she
 * was let say before, is hers to repeat of the same thing. `asked` is the person's last turn. The rules:
 * - a clock time anywhere must be the clock's. Asked the time, so must a number that counts nothing and could be an hour;
 * - in a sentence about the city (it names the city or one of its nouns: people, vehicles, frames, workplaces..., or
 *   `asked` did) a number of ten or more must say what it counts and be that thing's count (countedBy): 96 vehicles is
 *   not 96 people, 27 people waiting at lights is not 27 at work, 96 dogs is nothing the screen shows, and a bare 96
 *   answers nothing. Nor is a count of the whole city one of a single place in it (inOnePlace: "96 vehicles on this
 *   street"). A loose plural (dozens, hundreds, thousands) must be borne out by a count;
 * - when `asked` wants a figure outright (how many, how fast), every number is held to it, however small;
 * - what something could be changed to ("you can set the clock to 20:00") is an offer and claims nothing (offered).
 * All of it is arithmetic and word lists over English text, not understanding. It reads digits (1204, 1,204, 21:40, 9 pm,
 * 60 fps, a 10-story tower), plain number words (sixteen, two hundred and four), hours in words with the half of the day
 * said after them ("five thirty in the afternoon") and the loose plurals; a count may be rounded to one or two figures
 * ("about 1,200"), and an hour may be said alone, the next one too once the half is past. Outside a direct question,
 * figures under ten are left alone, since "two sub-agents" is an offer far more often than a claim; so are numbers in a
 * sentence that names nothing of the city ("seven days in a week"), digits inside a name (14A, a model file's name) and
 * set phrases (24/7). What it cannot see: a false sentence with no figure in it ("the streets are empty"), a count
 * spelled some other way ("half the crowd"), and how two true counts are said to go together ("27 people waiting, 9 of
 * them on crosswalks"). A true figure in a sentence it cannot follow may be stopped too: the person is then told the
 * facts instead.
 */
export function ungrounded(reply: string, n: ScreenNow, shown = '', asked = ''): string | null {
  const names = namesIn(n.place)
  const given = sentences(shown).flatMap((sentence) => {
    const r = read(sentence)
    return r.figures.map((f, k) => ({ f, what: f.kind === 'time' ? null : countedBy(r, k, null, names) }))
  })
  const [hour, minute] = n.clock.split(':').map(Number)
  const clocked = Number.isFinite(hour) && Number.isFinite(minute)
  const holds: Partial<Record<Counted, number>> = { ...Object.fromEntries(cityCounts(n).map((c) => [c.key, c.count])), frames: n.fps, ...(n.onFoot ? {} : { speed: n.speedKmh }) }
  const counts = (what: readonly Counted[]): number[] => what.flatMap((c) => holds[c] ?? [])
  // The place's own numbers (3rd Ave & 5th St) are hers to say as they stand, where they count nothing.
  const placed = figuresIn(n.place)
  const own = [...placed.numbers, ...placed.ordinals]
  const about = CITY_NOUN.test(asked) || THE_CITY.test(asked) || HOW_IT_IS.test(asked)
  const outright = about && HOW_MANY.test(asked)
  const timed = WHAT_TIME.test(asked)
  const sought = outright ? soughtIn(asked) : null
  const here = outright && inOnePlace(read(asked).words, [], '', names)
  for (const sentence of sentences(reply)) {
    const r = read(sentence)
    const city = about || CITY_NOUN.test(sentence) || THE_CITY.test(sentence)
    for (const [k, f] of r.figures.entries()) {
      if (offered(r, k, sentence)) continue
      const v = f.value
      if (f.time !== null) {
        const t = f.time
        const near = NEARLY.test(r.words.slice(Math.max(0, f.from - 3), f.from).join(' ')) || APPROACHING.test(r.words.slice(f.to + 1, f.to + 4).join(' '))
        if (clocked && onTheClock(t, hour, minute, near)) continue
        if (given.some((g) => g.f.time !== null && g.f.time.hour === t.hour && (t.minute === null || g.f.time.minute === t.minute))) continue
        return `the time ${t.hour}${t.minute === null ? '' : `:${String(t.minute).padStart(2, '0')}`}${t.half ?? ''}`
      }
      const what = f.kind === 'ordinal' ? null : countedBy(r, k, sought, names, here)
      // Asked the time, a number that counts nothing and could be an hour is one: the clock's, or not said.
      if (f.kind === 'number' && timed && what === null && v <= 24 && Number.isInteger(v)) {
        if (clocked && (onTheClock({ hour: v, minute: null, half: null }, hour, minute) || v === minute)) continue
        return `the hour ${v}`
      }
      if (!city || (f.kind !== 'loose' && !outright && v < 10)) continue
      if (given.some((g) => g.f.kind === f.kind && g.f.value === v && (what === null || g.what === null || what.some((c) => g.what?.includes(c))))) continue
      if (f.kind === 'loose') {
        if (what !== null && Math.max(0, ...counts(what)) >= 2 * v) continue
        return `a count in the ${v === 12 ? 'dozens' : `${v.toLocaleString('en-US')}s`}`
      }
      if (what === null ? own.includes(v) : counts(what).flatMap(rounded).includes(v) || (v === WORKPLACES && what.includes('workplaces'))) continue
      return `the number ${v}`
    }
  }
  return null
}
