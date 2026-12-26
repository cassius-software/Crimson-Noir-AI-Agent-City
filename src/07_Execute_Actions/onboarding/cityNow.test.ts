// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the evidence for the rules of "The city now" (cityNow.ts), without a browser: the
 * exact words of every tile, bar and line; the five figures read from the HUD's snapshot under the agreed names and
 * rounding; Sloane's line holding only figures that stand on the clock and people tiles; a map that counts nobody at
 * work; counts of zero and of one; a snapshot that cannot be read; the order and the times the tiles come forward,
 * from real elapsed milliseconds alone; and that the file is pure (no model, no page, no clock, no storage).
 * What breaks if it is removed? A changed word, a wrong figure or a schedule tied to the city's slow clock would
 * reach the visitor with every check green.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { BAR_ORDER, CITY_SHOW, CITY_WORDS, TILE_ORDER, afterLift, boxStays, cityFigures, cityShow, figure, keptPress, lateBy, liftMoment, stepAt, untilNextStep, type CityFigures, type CitySource } from './cityNow.ts'

const SRC = readFileSync(new URL('./cityNow.ts', import.meta.url), 'utf8')
/** The file's code: no comments, so a word in a comment is not taken for a call. */
const CODE = SRC.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

const snapshot = (process: Partial<CitySource['process']> = {}, clock = '21:40'): CitySource =>
  ({ customer: { clock }, process: { pedestrians: 2499, waiting: 31, crossing: 12, working: 840, ...process } })
const NOW: CityFigures = { clock: '21:40', people: 2499, waiting: 31, crossing: 12, working: 840 }
/** Every run of digits (with its commas or its colon) in a text. */
const numbers = (text: string) => text.match(/\d[\d,:]*\d|\d/g) ?? []

test('the words: one table, exactly these, each bar label sixteen letters at most', () => {
  assert.deepEqual({ ...CITY_WORDS }, {
    button: 'The city now',
    clock: 'City clock',
    people: 'People in the city',
    bars: 'Right now',
    waiting: 'Waiting to cross',
    crossing: 'Crossing',
    working: 'At work',
    uncounted: 'Not counted here',
    empty: 'No figure',
    none: 'There are no city figures to show right now.',
    clearTouch: 'Touch to clear.',
    clearKeys: 'Click or press Esc to clear.',
  })
  assert.ok(Object.isFrozen(CITY_WORDS))
  for (const k of BAR_ORDER) assert.ok(CITY_WORDS[k].length <= 16, `${CITY_WORDS[k]}: ${CITY_WORDS[k].length} letters`)
  // The house words: a tile is a tile, and nothing names her with a pronoun.
  for (const w of Object.values(CITY_WORDS)) assert.doesNotMatch(w, /\b(?:panel|board|she|her|hers)\b/i, w)
  assert.deepEqual([...TILE_ORDER], ['clock', 'people', 'bars'])
  assert.deepEqual([...BAR_ORDER], ['waiting', 'crossing', 'working'])
})

test('the figures: five, under the agreed names, whole and never below zero; at work is null where the snapshot has none', () => {
  assert.deepEqual(cityFigures(snapshot()), NOW)
  assert.deepEqual(cityFigures(snapshot({ working: undefined })), { ...NOW, working: null })
  assert.deepEqual(cityFigures(snapshot({ pedestrians: 2498.6, waiting: -3, crossing: Number.NaN, working: 0 })), { clock: '21:40', people: 2499, waiting: 0, crossing: 0, working: 0 })
  assert.deepEqual(cityFigures(snapshot({ pedestrians: Number.POSITIVE_INFINITY })), { ...NOW, people: 0 })
})

test('the figures: no snapshot, half a snapshot or one that throws when read gives none, and never throws', () => {
  assert.equal(cityFigures(null), null)
  assert.equal(cityFigures(undefined), null)
  assert.equal(cityFigures({} as CitySource), null)
  assert.equal(cityFigures({ customer: { clock: '21:40' } } as CitySource), null)
  const thrower = { get customer(): never { throw new Error('gone') }, process: {} } as unknown as CitySource
  assert.equal(cityFigures(thrower), null)
  assert.deepEqual(cityFigures({ customer: { clock: 2140 }, process: { pedestrians: '9' } } as unknown as CitySource), { clock: '', people: 0, waiting: 0, crossing: 0, working: null })
})

test('a count is drawn with commas between thousands, whatever the browser', () => {
  assert.deepEqual([0, 7, 999, 1000, 2499, 12345, 1234567].map(figure), ['0', '7', '999', '1,000', '2,499', '12,345', '1,234,567'])
  assert.doesNotMatch(CODE, /toLocaleString|Intl\./, 'no number is drawn through the browser\'s own language')
})

test('the order: three tiles with these exact titles and figures, and bars against the largest of the three', () => {
  assert.deepEqual(cityShow(NOW), {
    tiles: [
      { kind: 'clock', state: 'ready', title: 'City clock', value: '21:40', bars: [] },
      { kind: 'people', state: 'ready', title: 'People in the city', value: '2,499', bars: [] },
      { kind: 'bars', state: 'ready', title: 'Right now', value: '', bars: [
        { kind: 'waiting', label: 'Waiting to cross', counted: true, value: '31', width: 4 },
        { kind: 'crossing', label: 'Crossing', counted: true, value: '12', width: 2 },
        { kind: 'working', label: 'At work', counted: true, value: '840', width: 100 },
      ] },
    ],
    line: 'It is 21:40 and 2,499 people are in the city.',
  })
  // The largest is the full track whichever it is; one person is still a mark; nothing is a sum or a share of the people.
  assert.deepEqual(cityShow({ ...NOW, waiting: 50, crossing: 25, working: 1 }).tiles[2].bars.map((b) => b.width), [100, 50, 2])
  assert.deepEqual(cityShow({ ...NOW, people: 10, waiting: 50, crossing: 25, working: 5 }).tiles[2].bars.map((b) => b.width), [100, 50, 10])
})

test('all zero draws three empty bars and says 0; one person is a person', () => {
  const zero = cityShow({ clock: '00:00', people: 0, waiting: 0, crossing: 0, working: 0 })
  assert.deepEqual(zero.tiles[2].bars.map((b) => [b.value, b.width, b.counted]), [['0', 0, true], ['0', 0, true], ['0', 0, true]])
  assert.equal(zero.tiles[1].value, '0')
  assert.equal(zero.line, 'It is 00:00 and 0 people are in the city.')
  assert.equal(cityShow({ ...NOW, people: 1 }).line, 'It is 21:40 and 1 person is in the city.')
})

test('a map that counts nobody at work: the At work row stays, with no count and no bar, and the other two keep theirs', () => {
  const show = cityShow({ ...NOW, working: null })
  assert.deepEqual(show.tiles[2].bars, [
    { kind: 'waiting', label: 'Waiting to cross', counted: true, value: '31', width: 100 },
    { kind: 'crossing', label: 'Crossing', counted: true, value: '12', width: 39 },
    { kind: 'working', label: 'At work', counted: false, value: '', width: 0 },
  ])
  assert.equal(show.tiles[2].state, 'ready')
  assert.equal(show.line, 'It is 21:40 and 2,499 people are in the city.')
})

test('her line holds only the clock and the people, in the very strings their tiles draw', () => {
  for (const now of [NOW, { ...NOW, working: null }, { clock: '06:05', people: 1234567, waiting: 9, crossing: 8, working: 7 }, { ...NOW, people: 1 }, { ...NOW, people: 0 }]) {
    const show = cityShow(now)
    assert.deepEqual(numbers(show.line), [show.tiles[0].value, show.tiles[1].value], show.line)
    for (const b of show.tiles[2].bars) assert.doesNotMatch(show.line, new RegExp(b.label, 'i'), 'no bar is in the line')
    assert.doesNotMatch(show.line, /\b(?:she|her|hers)\b/i)
    assert.ok(show.line.length <= 60, `${show.line.length} letters: one line beside her mark on a wide phone, two on a 360 px one`)
  }
})

test('figures that cannot be read: three empty tiles and a line with no number; a clock that is not there empties its tile alone', () => {
  const none = cityShow(null)
  assert.deepEqual(none.tiles.map((t) => [t.kind, t.state, t.title, t.value, t.bars.length]), [['clock', 'empty', 'City clock', '', 0], ['people', 'empty', 'People in the city', '', 0], ['bars', 'empty', 'Right now', '', 0]])
  assert.equal(none.line, 'There are no city figures to show right now.')
  assert.deepEqual(numbers(none.line), [])
  assert.deepEqual(cityShow(cityFigures(null)), none)
  const noClock = cityShow({ ...NOW, clock: '' })
  assert.deepEqual(noClock.tiles.map((t) => t.state), ['empty', 'ready', 'ready'])
  assert.equal(noClock.line, '2,499 people are in the city.')
  // A caller that breaks the type still gets an order, never a throw.
  assert.doesNotThrow(() => cityShow({} as CityFigures))
  assert.doesNotThrow(() => cityShow({ clock: 5, people: 'many', working: 'some' } as unknown as CityFigures))
})

test('the schedule: all three stand at once, each comes forward in turn, none at the end, and they clear at 12 s', () => {
  assert.deepEqual({ ...CITY_SHOW }, { firstMs: 1_500, eachMs: 3_000, clearMs: 12_000, openMs: 700, catchMs: 700, releaseMs: 350, heldMs: 3_000 })
  const at = (ms: number) => stepAt(ms)
  assert.deepEqual(at(0), { forward: null, done: false })
  assert.deepEqual(at(1_499), { forward: null, done: false })
  assert.deepEqual(at(1_500), { forward: 'clock', done: false })
  assert.deepEqual(at(4_499), { forward: 'clock', done: false })
  assert.deepEqual(at(4_500), { forward: 'people', done: false })
  assert.deepEqual(at(7_500), { forward: 'bars', done: false })
  assert.deepEqual(at(10_499), { forward: 'bars', done: false })
  assert.deepEqual(at(10_500), { forward: null, done: false })
  assert.deepEqual(at(11_999), { forward: null, done: false })
  assert.deepEqual(at(12_000), { forward: null, done: true })
  assert.deepEqual(at(3_600_000), { forward: null, done: true })
  assert.deepEqual(at(-50), { forward: null, done: false }, 'a clock that stepped back shows the start')
  for (const bad of [Number.NaN, Number.POSITIVE_INFINITY]) assert.deepEqual(at(bad), { forward: null, done: true }, 'a broken clock clears')
  // Walked from change to change it meets every step once, in order, and ends.
  const seen: (string | null)[] = []
  let ms = 0
  for (let i = 0; i < 20 && !stepAt(ms).done; i++) { seen.push(stepAt(ms).forward); ms += untilNextStep(ms) }
  assert.deepEqual(seen, [null, 'clock', 'people', 'bars', null])
  assert.equal(ms, CITY_SHOW.clearMs)
  assert.equal(untilNextStep(0), 1_500)
  assert.equal(untilNextStep(1_500), 3_000)
  assert.equal(untilNextStep(11_999.5), 1)
  assert.equal(untilNextStep(12_000), 1)
  assert.equal(untilNextStep(Number.NaN), 1)
})

/**
 * The unseen box as CityTiles.tsx keeps it, on a clock the test moves: when the tiles went, the end of its moment,
 * and the fingers it kept. `press` and `lift` are the layer's own two lines (a lift handled at `now` that happened
 * at `at`); `stands` is its wait.
 */
function unseenBox(went: number, until: number) {
  const held = new Set<number>()
  return {
    press(at: number, id: number): boolean { const kept = keptPress(at, until); if (kept) held.add(id); return kept },
    lift(now: number, id: number, at = now): void { if (held.delete(id)) until = afterLift(now, lateBy(now, at), until) },
    stands: (now: number): boolean => boxStays(now, went, until, held.size),
  }
}

test('the unseen box: it stands for its moment, keeps a finger that was on its way until the lift, and is never kept by a new press', () => {
  // Their time was up and nobody touched: the box stands catchMs, and no longer.
  const alone = unseenBox(12_000, 12_000 + CITY_SHOW.catchMs)
  assert.ok(alone.stands(12_000) && alone.stands(12_699))
  assert.ok(!alone.stands(12_700))
  // A touch already on its way lands in that moment: kept until it lifts, then releaseMs more for its click.
  const late = unseenBox(12_000, 12_000 + CITY_SHOW.catchMs)
  assert.equal(late.press(12_400, 1), true)
  assert.ok(late.stands(12_700) && late.stands(12_999), 'past its moment while the finger is down')
  late.lift(13_000, 1)
  assert.ok(late.stands(13_349))
  assert.ok(!late.stands(13_350))
  // The tiles went on a lift (a drag over the stick) on a page that is on time: releaseMs. The visitor pushes the
  // stick again 400 ms later and holds: a new press, not kept, and the box has gone by then.
  const push = unseenBox(0, liftMoment(0, lateBy(0, 0)))
  assert.ok(push.stands(349) && !push.stands(350))
  assert.equal(push.press(400, 2), false)
  assert.ok(!push.stands(400))
  // A second tap inside the moment is taken (a double tap presses nothing), and its lift gives its click the same.
  const twice = unseenBox(0, liftMoment(0, 0))
  assert.equal(twice.press(200, 2), true)
  twice.lift(260, 2)
  assert.ok(twice.stands(600) && !twice.stands(610))
  // A slow page: the first tap's lift happened at 0 and is handled 250 ms late. The second tap happened at 150 and is
  // handled as late, at 400: past releaseMs from the lift's handling, and still met, because the moment is longer
  // by that lateness.
  const slow = unseenBox(250, liftMoment(250, lateBy(250, 0)))
  assert.ok(slow.stands(400) && slow.stands(849) && !slow.stands(850))
  assert.equal(slow.press(150, 2), true)
  slow.lift(460, 2, 210)
  assert.ok(slow.stands(1_059) && !slow.stands(1_060), 'and its click gets releaseMs and the same lateness')
  // A new press while another finger keeps the box: taken, never kept, and its lift moves nothing.
  const two = unseenBox(0, CITY_SHOW.catchMs)
  assert.equal(two.press(300, 1), true)
  assert.equal(two.press(900, 2), false)
  two.lift(1_000, 1)
  two.lift(1_300, 2)
  assert.ok(two.stands(1_349) && !two.stands(1_350), 'the second finger, still down or lifted, keeps nothing')
  // A finger that never lifts: heldMs after the tiles went at the most, whatever is down.
  const stuck = unseenBox(0, CITY_SHOW.catchMs)
  assert.equal(stuck.press(100, 1), true)
  assert.ok(stuck.stands(CITY_SHOW.heldMs - 1) && !stuck.stands(CITY_SHOW.heldMs))
  // Tap after tap, each inside the moment the one before left: the same limit.
  const drum = unseenBox(0, liftMoment(0, 0))
  let t = 0
  for (let id = 1; drum.stands(t + 200); id++) { t += 200; drum.press(t, id); t += 60; drum.lift(t, id) }
  assert.ok(t < CITY_SHOW.heldMs && !drum.stands(CITY_SHOW.heldMs))
  // The rules themselves, at their edges and with a clock that is not a number.
  assert.equal(keptPress(699.9, 700), true)
  assert.equal(keptPress(700, 700), false)
  assert.equal(keptPress(Number.NaN, 700), false)
  assert.equal(lateBy(1_000, 760), 240)
  assert.equal(lateBy(1_000, 1_000), 0)
  assert.equal(lateBy(1_000, 5_000), 0, 'an event from the future is on time')
  assert.equal(lateBy(1_000, 1.7e12), 0, 'and so is one stamped by another clock')
  assert.equal(lateBy(60_000, 0), CITY_SHOW.catchMs, 'never more than catchMs')
  assert.equal(lateBy(Number.NaN, 0), 0)
  assert.equal(lateBy(1_000, Number.NaN), 0)
  assert.equal(liftMoment(1_000, 0), 1_000 + CITY_SHOW.releaseMs)
  assert.equal(liftMoment(1_000, 240), 1_000 + CITY_SHOW.releaseMs + 240)
  assert.equal(afterLift(1_000, 0, 900), 1_000 + CITY_SHOW.releaseMs)
  assert.equal(afterLift(100, 0, 900), 900, 'never earlier than it was')
  assert.equal(boxStays(Number.NaN, 0, 700, 1), false)
  assert.equal(boxStays(10, Number.NaN, 700, 1), false)
  assert.equal(boxStays(10, 0, Number.NaN, 0), false)
  assert.ok(CITY_SHOW.releaseMs < CITY_SHOW.catchMs && CITY_SHOW.releaseMs + CITY_SHOW.catchMs < CITY_SHOW.heldMs)
})

test('the schedule depends on elapsed real time only: the same answer whatever the figures, and no clock of its own', () => {
  assert.equal(stepAt.length, 1)
  assert.equal(untilNextStep.length, 1)
  assert.doesNotMatch(CODE, /Date\.now|performance\.|setTimeout|setInterval|requestAnimationFrame/, 'the caller brings the time')
})

test('the rules are pure: no model, no page, no storage, no network, and nothing kept', () => {
  assert.doesNotMatch(CODE, /\.answer\(|\bfetch\(|XMLHttpRequest|WebSocket|import\(/, 'no model and no network')
  assert.doesNotMatch(CODE, /\bwindow\b|\bdocument\b|\bnavigator\b|localStorage|sessionStorage|indexedDB/, 'no page')
  assert.doesNotMatch(CODE, /\bsnapshot\(/, 'never a new snapshot asked of the engine')
  assert.doesNotMatch(CODE, /^(?:export )?let /m, 'nothing kept between calls')
  const imports = [...SRC.matchAll(/^import .*$/gm)].map((m) => m[0])
  assert.deepEqual(imports, ["import type { SipocSnapshot } from '../../05_Observe_Environment/telemetry.ts'"], 'one import, and it is a type')
})
