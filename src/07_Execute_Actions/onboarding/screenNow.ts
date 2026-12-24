// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? Sloane in conversation (voice.ts sloaneChat) is a small model with her framing and the
 * last turns, and until now nothing of the city: asked the time, how many people are about or which model she is, she
 * could only make an answer up. This file gives her the facts and holds her to them, in two halves:
 * - the block (screenNow, nowLine): what the person's screen shows at the moment of the ask, taken from the HUD's own
 *   snapshot (05_Observe_Environment/telemetry.ts SipocSnapshot) and the brain readout (09_Cognition/brainReadout.ts):
 *   the city's clock, where they stand, on foot or at the wheel, the people in the city and the vehicles in the
 *   streets with their units, how many of those people wait at lights, are on crosswalks or are at work indoors, the
 *   picture quality and frame rate, and which model answers. One short
 *   paragraph, built the same way every time, set just before the person's last turn (voice.ts chatPrompt), so the
 *   framing and the older turns before it stay the prefix a runtime has already read;
 * - the check (ungrounded): a reply is read for figures, a sentence at a time, and one that states a figure neither
 *   the block nor the conversation holds is not said: the model is stopped and the person gets groundedLine, the same
 *   facts in the page's own words. Three rules: a clock time anywhere must be the clock's; in a sentence about the
 *   city (it names one of the city's nouns: people, vehicles, frames, workplaces..., or the person's question did) a
 *   number of ten or more must be one of the block's, and a loose plural (dozens, hundreds, thousands) must be borne
 *   out by a count; and when the person asked how many or how fast of something in the city, or the time, every
 *   number in the answer is held to it, however small.
 * The check is arithmetic over text, not understanding. It reads digits (1204, 1,204, 21:40, 9 pm, 60 fps), plain number
 * words (sixteen, two hundred and four) and the loose plurals; a count may be rounded to one or two figures ("about
 * 1,200"), and an hour may be said alone, the next one too once the half is past. Outside a direct question, figures
 * under ten are left alone, since "two sub-agents" is an offer far more often than a claim; so are numbers in a
 * sentence that names nothing of the city ("seven days in a week"), and digits inside a name (14A, a model file's
 * name). What it cannot do: tell a true sentence from a false one that uses the block's own numbers for the wrong
 * thing, or see a count spelled some other way. Its effect on what a small model says is not measured here: the block
 * is what it is shown, and the check is what the page will not pass on. The console alone (?boot=tty) runs no city,
 * has no screen to read and is not checked.
 * It is also the page's one list of the city's figures (ScreenNow, and cityCounts for the counts in their order with
 * their words): anything else that shows the person a figure of the city outside the HUD reads it from here, through
 * the same screenNow over the same snapshot, so what Sloane may say and what a card shows cannot differ. A figure that
 * is not in the list is one she would be stopped for saying: it is added here first.
 * What breaks if it is removed? Sloane's chat goes back to framing and turns alone: every number she gives about the
 * city is the model's guess, and nothing stops one from being shown as the city's own.
 */
import type { SipocSnapshot } from '../../05_Observe_Environment/telemetry.ts'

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
 * at work indoors (left out where the region has none to count). The block, the line said in place of a guess, the check's allowed figures and any card
 * that shows the city's numbers read this list and no other.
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

/** A clock time read from text: the hour as written, the minute where one was, and am or pm where said. */
interface Time { readonly hour: number; readonly minute: number | null; readonly half: 'am' | 'pm' | null }
/** What a text states: its numbers by value, its ordinals (3rd: never an hour), its clock times, and its loose plurals by size (dozens 12, hundreds 100...). */
interface Figures { readonly numbers: number[]; readonly ordinals: number[]; readonly times: Time[]; readonly loose: number[] }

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
const HALF = /^(?:am|pm|a\.m|p\.m)$/

const halfOf = (w: string | undefined): 'am' | 'pm' | null => (w === undefined || !HALF.test(w) ? null : w.startsWith('a') ? 'am' : 'pm')
/** A word that multiplies the number before it: a hundred, a thousand..., a dozen. */
const scales = (w: string | undefined): boolean => w !== undefined && (Object.hasOwn(SCALES, w) || w === 'dozen')
/** A word made of number words alone: sixteen, twenty-four, hundred, dozen. */
const numberWord = (w: string | undefined): boolean => w !== undefined && w !== '' && w.split('-').every((p) => Object.hasOwn(UNITS, p) || Object.hasOwn(TENS, p) || scales(p))

/**
 * The figures a text states. Words are read one at a time, less the marks around them: a clock time, a number (a range
 * such as 5-10 is its two numbers; 3rd is an ordinal), a run of number words (twenty-four, two hundred and four), a
 * loose plural. A word with digits and anything else in it is a name (14A, Qwen2.5-0.5B, tiny-a.gguf) and states nothing.
 */
export function figuresIn(text: string): Figures {
  const out: Figures = { numbers: [], ordinals: [], times: [], loose: [] }
  // "9 pm" is one word, like "9pm"; a.m. and p.m. lose their points once the marks around the word are off.
  const raw = text.toLowerCase().replace(/(\d)\s+(?=(?:a\.?m|p\.?m)\b)/g, '$1').split(/\s+/)
  const words = raw.map((w) => w.replace(EDGES, '').replace(/a\.m$/, 'am').replace(/p\.m$/, 'pm'))
  /** A run of number words under way: the total so far, the part under a thousand, and whether any word was read. */
  let total = 0, part = 0, open = false
  const close = (): void => {
    if (open) out.numbers.push(total + part)
    total = 0; part = 0; open = false
  }
  for (let i = 0; i < words.length; i++) {
    const w = words[i]
    if (w === '') continue
    const clock = CLOCK.exec(w)
    if (clock) {
      close()
      out.times.push({ hour: Number(clock[1]), minute: Number(clock[2]), half: (clock[3] as 'am' | 'pm' | undefined) ?? halfOf(words[i + 1]) })
      continue
    }
    // A range or a pair written with a dash or a slash is each of its numbers; a name is not split.
    const pieces = /^\d[\d,.]*(?:[-–/]\d[\d,.]*)+$/.test(w) ? w.split(/[-–/]/) : [w]
    let read = false
    for (const p of pieces) {
      const m = NUMBER.exec(p)
      if (!m) continue
      read = true
      close()
      const value = Number(m[1].replace(/,/g, '') + (m[2] ?? ''))
      const unit = m[3]
      const next = words[i + 1]
      if (unit === 'am' || unit === 'pm') out.times.push({ hour: value, minute: null, half: unit })
      else if (unit === undefined && m[2] === undefined && (next === "o'clock" || next === 'o’clock' || halfOf(next) !== null)) out.times.push({ hour: value, minute: null, half: halfOf(next) })
      // "5 thousand", "2 dozen": the digits open a number its words go on with.
      else if (unit === undefined && scales(next) && pieces.length === 1 && !/[.,;:!?…)]$/.test(raw[i])) { part = value; open = true }
      else if (unit === 'st' || unit === 'nd' || unit === 'rd' || unit === 'th') out.ordinals.push(value)
      else out.numbers.push(unit === 'k' ? value * 1000 : value)
    }
    if (read) continue
    if (/\d/.test(w)) { close(); continue }
    if (Object.hasOwn(LOOSE, w)) { close(); out.loose.push(LOOSE[w]); continue }
    // Number words: "twenty-four" is two of them; "and" joins a run already open when a number word follows it.
    if (!numberWord(w)) {
      if (!(open && w === 'and' && numberWord(words[i + 1]) && !scales(words[i + 1]))) close()
      continue
    }
    const run: number[][] = w.split('-').map((p) => (Object.hasOwn(UNITS, p) ? [UNITS[p], 0] : Object.hasOwn(TENS, p) ? [TENS[p], 0] : p === 'dozen' ? [12, 2] : [SCALES[p], 1]))
    // Units and tens add up; a hundred or a dozen multiplies what stands before it (one, if nothing does); a thousand
    // or more does the same and closes the group. A comma or a stop after the word ends the number.
    for (const [v, kind] of run) {
      if (kind === 0) part += v
      else if (kind === 2 || v === 100) part = (part || 1) * v
      else { total += (part || 1) * v; part = 0 }
      open = true
    }
    if (/[.,;:!?…)]$/.test(raw[i])) close()
  }
  close()
  return out
}

/**
 * A reply still arriving, less a number that may still be growing at its very end: "two hundred" may go on to "and
 * four", "3" to "3 pm", "5" to "5 thousand". What is left is what may be judged, and shown, now; a number closed by a
 * stop or a comma is whole, and so is the reply once it has ended (the whole of it is read then).
 */
export function settled(text: string): string {
  const found = [...text.matchAll(/\S+/g)]
  let cut = text.length
  for (let i = found.length - 1; i >= 0; i--) {
    const rawWord = found[i][0]
    if (/[.,;:!?…)]$/.test(rawWord)) break
    const w = rawWord.toLowerCase().replace(EDGES, '')
    const before = i > 0 ? found[i - 1][0].toLowerCase().replace(EDGES, '') : undefined
    if (!(NUMBER.test(w) || CLOCK.test(w) || numberWord(w) || (w === 'and' && numberWord(before)))) break
    cut = found[i].index
  }
  return text.slice(0, cut).trimEnd()
}

/** The words that make a sentence one about the city: what the block counts and what a reply might claim to count. */
const CITY_NOUN = /\b(?:people|persons?|pedestrians?|crowds?|citizens?|residents?|inhabitants|population|agents?|workers?|vehicles?|cars?|taxis?|cabs?|buses|trucks?|vans?|drivers?|traffic|workplaces?|desks?|districts?|regions?|blocks?|streets?|avenues?|buildings?|towers?|floors?|shops?|stores?|homes?|houses?|lamps?|lights?|trees?|signals?|robots?|frames?|fps|km\/h|kmh|speed|percent|tiers?)\b|%/i
/** A question that asks for a figure outright: every number in its answer is a claim, however small. */
const HOW_MANY = /\bhow\s+(?:many|much|fast|busy|crowded|full)\b|\b(?:number|count|amount|total)\s+of\b|\bwhat(?:'s|’s|\s+is)?\s+(?:the\s+|my\s+)?(?:speed|frame\s*rate|fps|population)\b/i
/** A question about the clock: a bare number in its answer is an hour. */
const WHAT_TIME = /\b(?:what\s+time|the\s+time|what\s+hour|o['’]clock|how\s+late|how\s+early)\b|\bclock\b/i

/** The counts Sloane's own framing holds (voice.ts FRAMING: the sixteen workplaces), hers to say wherever she likes. */
export const FRAMED_COUNTS: readonly number[] = Object.freeze([16])

/** A count as it may be said: itself, or rounded to two figures or to one ("about 1,200", "over a thousand"). */
function rounded(n: number): number[] {
  if (n < 10) return [n]
  const to = (figures: number): number => { const unit = 10 ** (Math.floor(Math.log10(n)) + 1 - figures); return Math.round(n / unit) * unit }
  return [n, to(2), to(1)]
}

/** Whether a stated time is the clock's: the same minute where one is said, the hour (or, past the half, the next) where it is not, and the right half of the day where am or pm is said. */
function onTheClock(t: Time, hour: number, minute: number): boolean {
  const fits = (h: number): boolean => {
    const twelve = h % 12 === 0 ? 12 : h % 12
    if (t.half !== null) return t.hour === twelve && (t.half === 'pm') === (h >= 12)
    return t.hour === h || t.hour === twelve
  }
  if (t.minute !== null) return t.minute === minute && fits(hour)
  return fits(hour) || (minute >= 30 && fits((hour + 1) % 24))
}

/**
 * The first figure a reply states that the screen does not show, as a few words for the record, or null when it states
 * none. `shown` is the conversation she was given (the turns, not her framing): a figure the person said, or one she
 * was let say before, is hers to repeat. `asked` is the person's last turn: one that names something of the city
 * makes every sentence of the answer one about the city; one that also asks for a figure outright (how many, how
 * fast) holds every number to the block, however small; and a question about the time makes a bare number an hour.
 */
export function ungrounded(reply: string, n: ScreenNow, shown = '', asked = ''): string | null {
  const given = figuresIn(shown)
  const [hour, minute] = n.clock.split(':').map(Number)
  const clocked = Number.isFinite(hour) && Number.isFinite(minute)
  const counts = [...cityCounts(n).map((c) => c.count), n.fps, n.speedKmh]
  // The place's own numbers (3rd Ave & 5th St) are hers to say as they stand; they are not counts, so they bear out no plural.
  const placed = figuresIn(n.place)
  const allowed = new Set<number>([...counts.flatMap(rounded), ...placed.numbers, ...placed.ordinals, ...given.numbers, ...given.ordinals, ...FRAMED_COUNTS])
  const most = Math.max(0, ...counts)
  const about = CITY_NOUN.test(asked)
  const outright = about && HOW_MANY.test(asked)
  const timed = WHAT_TIME.test(asked)
  for (const sentence of reply.split(/(?<=[.!?…])\s+/)) {
    const f = figuresIn(sentence)
    for (const t of f.times) {
      if (clocked && onTheClock(t, hour, minute)) continue
      if (given.times.some((g) => g.hour === t.hour && (t.minute === null || g.minute === t.minute))) continue
      return `the time ${t.hour}${t.minute === null ? '' : `:${String(t.minute).padStart(2, '0')}`}${t.half ?? ''}`
    }
    const city = about || CITY_NOUN.test(sentence)
    for (const v of f.numbers) {
      // Asked the time, a number that could be an hour is one: the clock's, or not said. A number that is exactly one
      // of the screen's own counts ("12 on crosswalks") is that count.
      if (timed && v <= 24 && Number.isInteger(v) && !(v > 0 && counts.includes(v))) {
        if (clocked && onTheClock({ hour: v, minute: null, half: null }, hour, minute)) continue
        if (clocked && v === minute) continue
        return `the hour ${v}`
      }
      if (city && (outright || v >= 10) && !allowed.has(v)) return `the number ${v}`
    }
    for (const v of f.ordinals) if (city && (outright || v >= 10) && !allowed.has(v)) return `the number ${v}`
    if (city) for (const size of f.loose) if (most < 2 * size && !given.loose.includes(size)) return `a count in the ${size === 12 ? 'dozens' : `${size.toLocaleString('en-US')}s`}`
  }
  return null
}
