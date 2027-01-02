// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It proves in Node the list a wearer of the headset mode picks from (xrMenu.ts): that a push
 * of the stick moves one row and a held one repeats no faster than the flash rule allows; that the list stops at both
 * ends; that a stick or a pointer which was already there as a menu came up, or as the wearer could see it again,
 * decides nothing; that every row of a list of any length can be reached by the stick alone and by pointing alone; that
 * a press takes the row that was lit and no other, and one repeated on one spot never leaves the headset or allows what
 * an agent asked; and that a ray meets the row it is seen to meet, checked against three's own objects, and rests there
 * without flicker. The random cases are seeded, so a failure repeats. No wearer has used this menu: UNCONFIRMED on real
 * hardware.
 * What breaks if it is removed? A menu that opens while the wearer walks could pick for them, a wearer with bare hands
 * could be left without a way out, and a press too many could end the session or say yes for them, with nothing to
 * notice.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { Object3D, Vector3 } from 'three/webgpu'
import { XR_TURN } from '../04_Connect_Hardware/xrInput.ts'
import { comfortText, XR_COMFORT_DEFAULTS, XR_COMFORT_FIELDS } from './xrComfort.ts'
import { askMenu, menuRowAt, wearerMenu, XrMenu, XR_MENU, XR_PACE, XrPace, type XrMenuItem } from './xrMenu.ts'

const BROKEN = [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]
/** Rows of a page, and its bottom one. */
const PAGE = XR_MENU.rowsShown
const BOTTOM = PAGE - 1

type Rnd = () => number
/** A small seeded generator (mulberry32): the same seed gives the same numbers, so a failing case can be run again. */
function seeded(seed: number): Rnd {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const between = (rnd: Rnd, lo: number, hi: number) => lo + (hi - lo) * rnd()

/** `n` plain rows, the first named as the menu's way back is and the last as its way out. */
const list = (n: number, keep = true): XrMenuItem[] =>
  Array.from({ length: n }, (_, i) => ({ id: i === n - 1 && n > 1 ? 'leave' : `row${i}`, label: `Row ${i}`, keep }))

/**
 * The tests' clock, far from the plain times some of them give themselves. The helpers below let more than a second go by
 * before each thing they do, so that nothing waits for the flash rule where a test is not about it.
 */
let clock = 1e9
const later = (): number => (clock += 1100)
const show = (menu: XrMenu, title: string, items: readonly XrMenuItem[], index = 0): void => {
  assert.equal(menu.show(title, items, later(), index), true)
}
const opened = (items: readonly XrMenuItem[], index = 0): XrMenu => {
  const menu = new XrMenu()
  show(menu, 'Menu', items, index)
  menu.stick(0, clock)
  return menu
}
/** One push of the stick and back, `way` 1 down and -1 up. */
const push = (menu: XrMenu, way: number, at = later()): boolean => {
  const moved = menu.stick(way, at)
  menu.stick(0, at)
  return moved
}
/** The pointer comes to a row and rests there until it is lit, or is beside the rows: one look. */
const aim = (menu: XrMenu, row: number | null): boolean => {
  const moved = menu.aim(row, later())
  return row === null ? moved : menu.aim(row, (clock += XR_MENU.dwellMs)) || moved
}
const pick = (menu: XrMenu, row?: number): XrMenuItem | null => menu.pick(later(), row)
/** The item under the highlight as it is drawn, or null. */
const lit = (menu: XrMenu): XrMenuItem | null => { const { rows, at } = menu.window(); return rows[at] ?? null }

// ---------------------------------------------------------------------------------------------------------------------
// The stick

test('the numbers: the stick\'s two thresholds are the snap turn\'s, and three steps never fit into a second', () => {
  assert.deepEqual([XR_MENU.push, XR_MENU.rest], [XR_TURN.on, XR_TURN.off])
  assert.ok(3 * XR_MENU.repeatMs > 1000 && XR_MENU.firstRepeatMs > XR_MENU.repeatMs)
  assert.ok(XR_MENU.rowsShown >= 4, 'a page needs room for two "More" rows and something between them')
  assert.ok(Object.isFrozen(XR_MENU))
})

test('a menu nobody has opened holds nothing, shows nothing and gives nothing', () => {
  const menu = new XrMenu()
  assert.deepEqual([menu.open, menu.index, menu.title, menu.items.length, menu.key()], [false, 0, '', 0, ''])
  assert.deepEqual(menu.window(), { first: 0, rows: [], at: -1 })
  aim(menu, 0)
  assert.deepEqual([menu.stick(1, 0), pick(menu), menu.open], [false, null, false])
})

test('one push is one row; the stick must come back under the lower threshold before another counts', () => {
  const menu = opened(list(5))
  assert.equal(menu.stick(0.59, 10), false, 'not far enough')
  assert.equal(menu.stick(0.6, 400), true)
  assert.equal(menu.index, 1)
  // Wobbling between the thresholds is neither a new push nor a release.
  for (const y of [0.5, 0.31, 0.95, 0.3, 1]) assert.equal(menu.stick(y, 600), false, `${y}`)
  assert.equal(menu.stick(0.29, 800), false)
  assert.equal(menu.stick(0.4, 1000), false, 'let go, and not yet pushed again')
  assert.equal(menu.stick(1, 1200), true)
  assert.equal(menu.index, 2)
  // Thrown across to the other side with no reading in between: a push of its own.
  assert.equal(menu.stick(-0.7, 1400), true)
  assert.equal(menu.index, 1)
  assert.equal(menu.stick(0.5, 1600), false, 'across, but not far enough')
  assert.equal(menu.stick(0.6, 1800), true)
  assert.equal(menu.index, 2)
})

test('a held stick repeats after a pause and then steadily, at any frame rate, and never more than three rows in a second', () => {
  for (const fps of [30, 72, 90, 120, 1000]) {
    const menu = opened(list(60)), at: number[] = []
    for (let i = 0; i <= fps * 6; i++) { const t = (i * 1000) / fps; if (menu.stick(1, t)) at.push(t) }
    assert.equal(at[0], 0)
    const frame = 1000 / fps + 1e-6
    assert.ok(at[1] >= XR_MENU.firstRepeatMs && at[1] < XR_MENU.firstRepeatMs + frame, `first again at ${at[1]}`)
    for (let i = 2; i < at.length; i++) {
      const gap = at[i] - at[i - 1]
      assert.ok(gap >= XR_MENU.repeatMs - 1e-6 && gap < XR_MENU.repeatMs + frame, `${gap} ms at ${fps} frames a second`)
      if (i >= 3) assert.ok(at[i] - at[i - 3] > 1000, 'a fourth row inside a second')
    }
    assert.ok(at.length > 12)
  }
})

test('the list stops at both ends and never wraps, however long the stick is held', () => {
  for (const n of [1, 2, 5, 8, 9, 17]) {
    const menu = opened(list(n))
    assert.equal(push(menu, -1), false, 'up from the first row')
    let moves = 0
    for (let t = 0; t < 30000; t += 10) if (menu.stick(1, t)) moves++
    assert.deepEqual([moves, menu.index], [n - 1, n - 1], `${n} rows, held down`)
    menu.stick(0, 30000)
    assert.equal(push(menu, 1, 30001), false, 'down from the last row')
    moves = 0
    for (let t = 40000; t < 70000; t += 10) if (menu.stick(-1, t)) moves++
    assert.deepEqual([moves, menu.index], [n - 1, 0], `${n} rows, held up`)
  }
})

test('a stick that is held as a menu opens moves nothing until it has been at rest once, however it moves meanwhile', () => {
  for (const reopen of [false, true]) {
    const menu = new XrMenu()
    if (reopen) { show(menu, 'Menu', list(5)); menu.stick(0, 0); menu.stick(1, 1) }
    show(menu, 'Menu', list(5), 1)
    // Walking on: forward, a little less, sideways, back, for three seconds.
    for (let t = 0; t < 3000; t += 14) assert.equal(menu.stick([-1, -0.5, 0.8, 0.35][Math.floor(t / 400) % 4], t), false)
    assert.equal(menu.index, 1)
    assert.equal(menu.stick(0.1, 3000), false)
    assert.equal(menu.stick(1, 3010), true)
    assert.equal(menu.index, 2)
  }
})

test('a reading or a time that is no number changes nothing, and the push that was held goes on', () => {
  const menu = opened(list(9)), key = menu.key()
  for (const bad of BROKEN) assert.deepEqual([menu.stick(bad, 0), menu.stick(1, bad), menu.key()], [false, false, key])
  assert.equal(menu.stick(1, 100), true)
  for (const bad of BROKEN) assert.equal(menu.stick(bad, 200), false)
  assert.equal(menu.stick(1, 100 + XR_MENU.firstRepeatMs - 1), false, 'the held push was not taken for a new one')
  assert.equal(menu.stick(1, 100 + XR_MENU.firstRepeatMs), true)
})

test('a page that slept moves one row on waking, and a clock set back does not hold the stick for as long as it went', () => {
  const menu = opened(list(40))
  menu.stick(1, 1000)
  assert.deepEqual([menu.stick(1, 60000), menu.stick(1, 60001), menu.index], [true, false, 2])
  // An hour back: the next step comes within a repeat, not in an hour.
  const back = 60001 - 3600000
  assert.equal(menu.stick(1, back), false)
  assert.equal(menu.stick(1, back + XR_MENU.repeatMs), true)
})

// ---------------------------------------------------------------------------------------------------------------------
// The pointer

test('a pointer takes the highlight as it comes onto a row, and a resting one leaves it to the stick', () => {
  const menu = opened(list(6))
  aim(menu, 3)
  assert.equal(menu.index, 3)
  assert.equal(push(menu, 1), true)
  for (let i = 0; i < 100; i++) aim(menu, 3)
  assert.equal(menu.index, 4, 'it rests on row 3 and does not pull the highlight back')
  aim(menu, 2)
  assert.equal(menu.index, 2)
  aim(menu, null)
  assert.equal(menu.index, 2, 'off the panel, the highlight stays')
  aim(menu, 3); aim(menu, null); aim(menu, 3)
  assert.equal(menu.index, 3)
  for (const none of [-1, 6, 99, 1.5, Number.NaN]) { aim(menu, none); assert.equal(menu.index, 3, `row ${none}`) }
})

test('a question opens on Refuse, and neither a press nor a pointer that was there already can allow it', () => {
  assert.deepEqual(askMenu().map((i) => i.id), ['refuse', 'allow'])
  // A press, whatever it was meant for.
  assert.equal(pick(opened(askMenu()))?.id, 'refuse')
  // A pointer resting where "Allow" comes up; its first reading may still be from before the panel had a place.
  for (const before of [[], [null]]) {
    const menu = opened(askMenu())
    for (const row of [...before, 1, 1, 1, 1]) aim(menu, row)
    assert.equal(lit(menu)?.id, 'refuse')
    // It goes elsewhere and comes back: that is meant.
    aim(menu, 0); aim(menu, 1)
    assert.equal(lit(menu)?.id, 'allow')
    assert.equal(pick(menu)?.id, 'allow')
    assert.equal(menu.open, false, 'answered, the question goes')
  }
  // From beside the panel onto it, a moment after it opened, and by the stick: meant too.
  const menu = opened(askMenu())
  for (const row of [null, null, null, 1]) aim(menu, row)
  assert.equal(lit(menu)?.id, 'allow')
  const steered = opened(askMenu())
  push(steered, 1)
  assert.equal(pick(steered)?.id, 'allow')
  // A second question over the first, with the pointer still on "Allow": Refuse again.
  show(menu, 'Another', askMenu())
  aim(menu, 1)
  assert.equal(lit(menu)?.id, 'refuse')
})

test('a question that waits while the wearer cannot see it is as it opened when they can: on Refuse, whatever their hands and eyes were at', () => {
  // The headset takes its time to say where the head is, or its own menu is over the city; then the gaze is on "Allow".
  const menu = opened(askMenu())
  for (let i = 0; i < 300; i++) menu.unseen(later())
  for (let i = 0; i < 300; i++) aim(menu, 1)
  assert.equal(lit(menu)?.id, 'refuse')
  aim(menu, null); aim(menu, 1)
  assert.equal(lit(menu)?.id, 'allow', 'looked away and back: that is meant')
  // They had chosen it, and the headset's own menu came over the city before they pressed.
  menu.unseen(later())
  assert.equal(lit(menu)?.id, 'refuse')
  for (let t = 0; t < 2000; t += 14) assert.equal(menu.stick(1, t), false, 'a stick that is held as they come back')
  aim(menu, 1)
  assert.equal(pick(menu)?.id, 'refuse')
  // Seen, and then looked at from beside it: the first time the pointer comes is meant.
  const beside = opened(askMenu())
  beside.unseen(later())
  for (const row of [null, null, null, 1]) aim(beside, row)
  assert.equal(lit(beside)?.id, 'allow')
  // Their own menu, which has no such row, stays as they left it: on an item, on a "More" row, on nothing.
  for (const [index, row] of [[9, null], [9, BOTTOM], [16, BOTTOM]] as const) {
    const own = opened(list(17), index)
    aim(own, row)
    const was = own.key()
    own.unseen(later())
    assert.equal(own.key(), was)
  }
  const closed = new XrMenu()
  assert.doesNotThrow(() => closed.unseen(later()))
  assert.equal(closed.key(), '')
})

// ---------------------------------------------------------------------------------------------------------------------
// Pages

test('pages: every row of a list of any length stands on one page and one only, in order, with what is hidden counted', () => {
  for (let n = 0; n <= 45; n++) {
    const items = list(n), menu = opened(items), seen: string[] = []
    for (let index = 0; index < Math.max(1, n); index++) {
      show(menu, 'Menu', items, index)
      const { first, rows, at } = menu.window()
      if (n === 0) { assert.deepEqual([first, rows.length, at], [0, 0, -1]); continue }
      assert.equal(rows[at], items[index], 'the highlight is on the item asked for, the very object handed in')
      assert.equal(at, index - first)
      if (n <= PAGE) { assert.deepEqual([first, [...rows]], [0, items]); continue }
      assert.equal(rows.length, PAGE, 'every page has as many rows')
      const real = rows.filter((r) => items.includes(r)), above = rows[0].id === 'moreAbove', below = rows[BOTTOM].id === 'moreBelow'
      const from = items.indexOf(real[0]), to = items.indexOf(real[real.length - 1])
      assert.deepEqual(real, items.slice(from, to + 1), 'no item is missing between its first and its last')
      assert.deepEqual([above, below], [from > 0, to < n - 1])
      if (above) assert.equal(rows[0].value, String(from))
      if (below) assert.equal(rows[BOTTOM].value, String(n - 1 - to))
      // Under the last item there is nothing, and a page's bottom row is never an item.
      assert.ok(rows.slice(at + 1).every((r, i) => items.includes(r) || r.id === '' || (r.id === 'moreBelow' && at + 1 + i === BOTTOM)))
      assert.ok(!items.includes(rows[BOTTOM]))
      if (index === from) seen.push(...real.map((r) => r.id))
    }
    if (n > PAGE) assert.deepEqual(seen, items.map((i) => i.id))
  }
})

test('by the stick alone every row can be reached, one step at a time, and the page turns as the highlight leaves it', () => {
  for (const n of [2, 8, 9, 14, 15, 17, 20, 33]) {
    const items = list(n), menu = opened(items)
    for (let i = 1; i < n; i++) { assert.equal(push(menu, 1), true); assert.equal(lit(menu), items[i], `${n} rows, down to ${i}`) }
    for (let i = n - 2; i >= 0; i--) { assert.equal(push(menu, -1), true); assert.equal(lit(menu), items[i], `${n} rows, up to ${i}`) }
  }
})

test('by pointing and pressing alone every row can be reached too, the way out among them, and the way back up', () => {
  for (const n of [2, 8, 9, 14, 15, 17, 20, 33]) {
    const items = list(n)
    const reach = (menu: XrMenu, item: XrMenuItem, by: string): void => {
      for (let presses = 0; ; presses++) {
        assert.ok(presses < 20, `${item.id} of ${n} was never on show`)
        const row = menu.window().rows.indexOf(item)
        if (row >= 0) { aim(menu, null); aim(menu, row); assert.equal(pick(menu), item); return }
        const more = menu.window().rows.findIndex((r) => r.id === by)
        aim(menu, null); aim(menu, more)
        assert.equal(pick(menu)?.id, by)
        assert.equal(menu.open, true, 'turning the page does not close the menu')
      }
    }
    for (const item of items) reach(opened(items), item, 'moreBelow')
    const menu = opened(items, n - 1)
    reach(menu, items[0], 'moreAbove')
  }
})

test('a press repeated on one spot does what the row there says and nothing else, and never leaves the headset by itself', () => {
  for (let n = 1; n <= 45; n++) {
    for (const start of [0, n - 1]) {
      for (let row = 0; row < PAGE; row++) {
        // A resting gaze (told once), and a pinch that says anew each time where the eyes were.
        for (const anew of [false, true]) {
          const items = list(n), menu = opened(items, start), there = menu.window().rows[row]
          if (there === undefined || (items.includes(there) && row !== menu.window().at)) continue
          if (there === items[n - 1]) continue
          aim(menu, null); aim(menu, row)
          let turned = 0
          for (let k = 0; k < 40; k++) {
            if (anew) { aim(menu, null); aim(menu, row) }
            const got = pick(menu)
            if (got === null) { assert.equal(lit(menu), null); continue }
            assert.notEqual(got.id, 'leave', `${n} rows, row ${row}, press ${k + 1}`)
            if (got.id === 'moreBelow' || got.id === 'moreAbove') { turned++; continue }
            // Only a list's own first row ever comes up where "More above" was, and it is the harmless one.
            assert.equal(got, there.id === 'moreAbove' ? items[0] : there)
          }
          if (there.id === 'moreBelow' || there.id === 'moreAbove') assert.ok(turned >= 1)
        }
      }
    }
  }
})

test('an empty row under the last item takes the highlight away, so a press there picks nothing; the stick brings it back', () => {
  const items = list(17), menu = opened(items, 16), { rows, at } = menu.window(), blank = rows.findIndex((r) => r.id === '')
  assert.ok(blank > at)
  aim(menu, blank)
  assert.deepEqual([menu.window().at, pick(menu), menu.open], [-1, null, true])
  assert.equal(push(menu, 1), true, 'the highlight is back where it was')
  assert.equal(lit(menu), items[16])
})

test('from a "More" row a push goes on to the next item that way, or back onto the row beside it', () => {
  const items = list(17)
  const on = (id: string, index: number): XrMenu => {
    const menu = opened(items, index)
    aim(menu, menu.window().rows.findIndex((r) => r.id === id))
    assert.equal(lit(menu)?.id, id)
    return menu
  }
  const beside = (index: number, way: number, id: string) => { const menu = on(id, index); push(menu, way); return items.indexOf(lit(menu)!) }
  assert.deepEqual([beside(0, 1, 'moreBelow'), beside(0, -1, 'moreBelow')], [7, 6])
  assert.deepEqual([beside(9, 1, 'moreAbove'), beside(9, -1, 'moreAbove')], [7, 6])
  assert.deepEqual([beside(9, 1, 'moreBelow'), beside(9, -1, 'moreBelow')], [13, 12])
})

// ---------------------------------------------------------------------------------------------------------------------
// Picking, and what is drawn

test('pick gives the highlighted item itself and closes the menu, unless the item keeps it open; an empty menu gives null', () => {
  const items = [{ id: 'resume', label: 'Resume' }, { id: 'captions', label: 'Captions', value: 'On', keep: true }]
  const menu = opened(items, 1)
  assert.equal(pick(menu), items[1])
  assert.equal(pick(menu), items[1])
  assert.equal(menu.open, true)
  assert.equal(push(menu, -1), false, 'a stick still pushed as the press came is waited for')
  assert.equal(pick(menu), items[1], 'so a second press finds the row of the first')
  menu.stick(0, 0)
  push(menu, -1)
  assert.equal(pick(menu), items[0])
  assert.deepEqual([menu.open, pick(menu), menu.key(), menu.stick(1, 0)], [false, null, '', false])
  show(menu, 'Nothing', [])
  assert.deepEqual([menu.open, pick(menu), menu.window().at, push(menu, 1)], [true, null, -1, false])
  show(menu, 'Menu', items); menu.hide()
  assert.deepEqual([menu.open, pick(menu)], [false, null])
})

test('show brings any index onto the list, and keeps its own copy of the rows', () => {
  const items = list(5), menu = new XrMenu()
  for (const [index, want] of [[2, 2], [4, 4], [5, 4], [99, 4], [-1, 0], [1.5, 0], [Number.NaN, 0], [Number.POSITIVE_INFINITY, 0]]) {
    show(menu, 'Menu', items, index)
    assert.equal(menu.index, want, `asked for ${index}`)
  }
  items.length = 1
  assert.equal(menu.items.length, 5)
})

test('shown again with the same rows, a value changes and nothing else: not the page, the highlight or the resting pointer', () => {
  const rows = (value: string) => list(17).map((i) => ({ ...i, value }))
  const menu = opened(rows('a'))
  for (const row of [null, null, BOTTOM]) aim(menu, row)
  pick(menu)
  aim(menu, 3)
  const was = menu.window()
  show(menu, 'Menu', rows('b'), menu.index)
  assert.deepEqual([menu.window().first, menu.window().at, lit(menu)?.value], [was.first, was.at, 'b'])
  assert.equal(push(menu, 1), false, 'a stick held as the row was picked is waited for, here too')
  assert.equal(push(menu, 1), true)
  show(menu, 'Menu', rows('c'), menu.index)
  aim(menu, 3)
  assert.equal(menu.window().at, 4, 'the pointer that rests on row 3 is not asked again')
  // On a "More" row as well.
  aim(menu, BOTTOM)
  show(menu, 'Menu', rows('d'), menu.index)
  assert.equal(lit(menu)?.id, 'moreBelow')
  // Other rows are another menu: from the top, and the pointer counts as having been there.
  show(menu, 'Question', askMenu())
  assert.deepEqual([menu.window().first, menu.index], [0, 0])
})

test('renew changes values and nothing else: not even a stick that is held; other rows, or a closed menu, it leaves alone', () => {
  const rows = (clock: string) => wearerMenu({ ...STATE, clock })
  const menu = opened(rows('18:00'), 2)
  menu.stick(1, 0)
  assert.equal(menu.index, 3)
  // The city's minutes go by, one a second, under a stick that is held down until the clock's own rows and beyond them.
  let moves = 0, late = 0, value = ''
  for (let t = 20; t <= 6000; t += 20) {
    if (menu.stick(1, t)) moves++
    late = menu.renew(rows(`18:0${Math.floor(t / 1000)}`), t) ? 0 : late + 20
    assert.ok(late < 1000, `a time that is ${late} ms old`)
    if (lit(menu)?.id === 'clockForward') value = lit(menu)!.value!
  }
  assert.deepEqual([moves, menu.index], [13, 16], 'every row to the last, as without')
  assert.equal(value, `18:0${Math.floor((XR_MENU.firstRepeatMs + 12 * XR_MENU.repeatMs) / 1000)}`)
  const was = JSON.stringify(menu.window())
  assert.equal(menu.renew(askMenu(), later()), false)
  assert.equal(menu.renew(rows('19:00').reverse(), later()), false)
  assert.equal(JSON.stringify(menu.window()), was)
  menu.hide()
  assert.deepEqual([menu.renew(rows('19:00'), later()), menu.open], [false, false])
})

test('through any run of use a press takes the row that was lit and no other; key is empty while nothing is drawn, and changes exactly when the picture does', () => {
  const rnd = seeded(19), menu = new XrMenu()
  const picture = () => {
    const { rows, at } = menu.window()
    return JSON.stringify({ drawn: menu.drawn, ...(menu.drawn ? { title: menu.title, at, rows: rows.map((r) => ({ label: r.label, value: r.value ?? '' })) } : {}) })
  }
  const keys = new Map<string, string>(), pictures = new Map<string, string>()
  let t = 0, taken = 0
  for (let i = 0; i < 9000; i++) {
    t += between(rnd, 1, 200)
    const what = rnd()
    if (what < 0.1) menu.show(['Menu', 'Question'][Math.floor(rnd() * 2)], list([2, 5, 9, 17][Math.floor(rnd() * 4)]).map((r) => ({ ...r, value: rnd() < 0.5 ? 'On' : undefined })), t, Math.floor(rnd() * 17))
    else if (what < 0.13) menu.hide()
    else if (what < 0.6) menu.stick([-1, 0, 0, 1][Math.floor(rnd() * 4)], t)
    else if (what < 0.85) menu.aim(rnd() < 0.2 ? null : Math.floor(rnd() * 9), t)
    else {
      const seen = menu.open ? lit(menu) : null, got = menu.pick(t)
      assert.equal(got?.id ?? null, seen?.id ? seen.id : null)
      if (got) taken++
    }
    menu.tick(t)
    const key = menu.key(), seen = picture()
    assert.equal(key === '', !menu.drawn)
    assert.ok(menu.drawn || !menu.open, 'nothing takes a press that is not there to be seen')
    assert.equal(keys.get(key) ?? seen, seen, 'one key for two pictures')
    assert.equal(pictures.get(seen) ?? key, key, 'two keys for one picture')
    keys.set(key, seen); pictures.set(seen, key)
  }
  assert.ok(keys.size > 200 && taken > 200, `${keys.size} pictures, ${taken} presses`)
  // Labels and values that would run together if they were only joined.
  const said = (label: string, value?: string) => { const m = new XrMenu(); show(m, 'T', [{ id: 'a', label, value }]); return m.key() }
  assert.equal(new Set([said('a b'), said('a', 'b'), said('a","b'), said('a'), said('', 'a')]).size, 5)
  assert.equal(said('a'), said('a', ''), 'no value and an empty one look the same')
})

// ---------------------------------------------------------------------------------------------------------------------
// The flash rule

/** What every place of the panel shows, from the top row down: one string each, another whenever it looks different. */
const places = (menu: XrMenu): string[] => {
  const { rows, at } = menu.window()
  return Array.from({ length: PAGE }, (_, k) => {
    // Where a shorter list has no row, and where nothing is drawn at all, the city is seen, or another panel: it changes as the menu comes and goes.
    const r = menu.drawn ? rows[k] : undefined
    return JSON.stringify([menu.drawn ? [menu.title, rows.length] : null, r ? [r.label, r.value ?? '', k === at] : null])
  })
}
/** The most changes any one place made within one second of `log`, whose entries are taken in the order of their times. */
const busiest = (log: readonly { t: number; places: readonly string[] }[]): number => {
  let most = 0
  for (let k = 0; k < PAGE; k++) {
    const at: number[] = []
    for (let i = 1; i < log.length; i++) if (log[i].places[k] !== log[i - 1].places[k]) at.push(log[i].t)
    for (let i = 0, from = 0; i < at.length; i++) { while (at[i] - at[from] > 1000) from++; most = Math.max(most, i - from + 1) }
  }
  return most
}

test('the flash rule: whatever stick, pointer, presses and city do at once, no row changes more than three times in any second', () => {
  assert.deepEqual([XR_PACE.changes, XR_PACE.spanMs > 1000], [3, true])
  let changes = 0
  for (let seed = 1; seed <= 60; seed++) {
    const rnd = seeded(seed), menu = new XrMenu(), log: { t: number; places: string[] }[] = [{ t: 0, places: places(menu) }]
    /** How wild this one is: things done in a frame, on average. */
    const wild = between(rnd, 0.05, 2)
    let t = 0
    for (let i = 0; i < 1500; i++) {
      t += 1000 / [30, 72, 120][seed % 3]
      for (let todo = wild * 2 * rnd(); todo > rnd(); todo--) {
        const what = rnd()
        if (what < 0.12) menu.show(['Menu', 'Question'][Math.floor(rnd() * 2)], rnd() < 0.5 ? askMenu() : wearerMenu({ ...STATE, captions: rnd() < 0.5 }), t, rnd() < 0.8 ? 0 : 1)
        else if (what < 0.2) menu.hide()
        else if (what < 0.45) menu.stick([-1, 0, 0, 1][Math.floor(rnd() * 4)], t)
        else if (what < 0.65) menu.aim(rnd() < 0.2 ? null : Math.floor(rnd() * 9), t)
        else if (what < 0.75) menu.pick(t, rnd() < 0.5 ? Math.floor(rnd() * 9) : undefined)
        else if (what < 0.9) menu.renew(wearerMenu({ ...STATE, captions: rnd() < 0.5, clock: `18:${10 + Math.floor(rnd() * 50)}` }), t)
        else if (what < 0.95) menu.shift(t)
        // The headset's own menu over the city, or the head lost: even that light goes back within the rule.
        else menu.unseen(t)
      }
      menu.tick(t)
      log.push({ t, places: places(menu) })
    }
    assert.ok(busiest(log) <= 3, `seed ${seed}: ${busiest(log)} changes in one second`)
    changes += log.filter((l, i) => i > 0 && l.places.join() !== log[i - 1].places.join()).length
    // Nothing is held for ever: left alone for a second, a menu that was closed has gone and an open one answers a hand at once.
    menu.tick(t + 1100)
    assert.equal(menu.drawn, menu.open)
  }
  assert.ok(changes > 3000, `${changes} changes of the picture in all`)
})

test('a hand that is quick goes down the list as fast as it likes; one that goes to and fro is slowed, and its last push still counts', () => {
  // Seven pushes in a second, one way: a row lights and darkens once, so nothing is held up, the turn of the page neither.
  const down = opened(wearerMenu(STATE))
  for (let k = 0; k < 7; k++) assert.equal(push(down, 1, 160 * k), true, `push ${k + 1}`)
  assert.deepEqual([down.index, down.window().first], [7, 6])
  // The eighth comes to a row that has lit and darkened and turned within the second: it is made a tenth of a second late.
  assert.equal(push(down, 1, 1120), false)
  let at = 1120
  while (!down.stick(0, at)) at += 10
  assert.deepEqual([down.index, at], [8, 1190])
  // To and fro between two rows, seven pushes a second: the first three show at once. The light still ends where the
  // pushes would have taken it: after an odd number of them it is there already, after an even one it is owed a step.
  for (const pushes of [6, 7]) {
    const menu = opened(list(5)), moved: number[] = []
    for (let k = 0; k < pushes; k++) if (push(menu, k % 2 === 0 ? 1 : -1, 140 * k)) moved.push(140 * k)
    assert.deepEqual([moved, menu.index], [[0, 140, 280], 1])
    assert.equal(menu.stick(0, 1020), false)
    assert.equal(menu.stick(0, 1021), pushes === 6, 'as soon as the first of the three is a second old')
    assert.equal(menu.index, pushes % 2)
    assert.equal(menu.stick(0, 1500), false, 'and once')
  }
  // A press takes the row that is lit, and what was owed is forgotten with it.
  const pressed = opened(list(5))
  for (let k = 0; k < 4; k++) push(pressed, k % 2 === 0 ? 1 : -1, 140 * k)
  assert.equal(pressed.pick(500)?.id, 'row1')
  for (let t = 500; t < 3000; t += 14) assert.equal(pressed.stick(0, t), false)
  assert.equal(pressed.index, 1)
})

test('a head that trembles lights nothing, one that nods keeps within the rule, and one that comes to rest is followed in an eighth of a second', () => {
  /** A pointer that swings between rows 2 and 3 `hz` times a second for ten seconds, seen at `fps`. */
  const swing = (hz: number, fps: number) => {
    const menu = opened(list(6), 2), log = [{ t: 0, places: places(menu) }]
    for (let i = 1; i <= fps * 10; i++) {
      const t = (i * 1000) / fps
      menu.aim(Math.sin(2 * Math.PI * hz * t / 1000) >= 0 ? 3 : 2, t)
      menu.tick(t)
      log.push({ t, places: places(menu) })
    }
    return { most: busiest(log), moves: log.filter((l, i) => i > 0 && l.places.join() !== log[i - 1].places.join()).length }
  }
  for (const fps of [72, 90, 120]) {
    for (const hz of [4, 5, 6, 8, 12]) assert.equal(swing(hz, fps).moves, 0, `${hz} times a second at ${fps}`)
    for (const hz of [0.5, 1, 1.5, 2, 2.5, 3]) { const s = swing(hz, fps); assert.ok(s.moves > 5 && s.most <= 3, `${hz} a second: ${s.most} changes in one`) }
  }
  // Across four rows without stopping, and to rest on the fifth: that one lights, once.
  const menu = opened(list(6)), moves: number[] = []
  for (let t = 0; t < 1000; t += 10) if (menu.aim(Math.min(4, Math.floor(t / 90)), t)) moves.push(t)
  assert.deepEqual([moves, menu.index, menu.coming], [[360 + XR_MENU.dwellMs], 4, null])
  // While the light is still on its way it is said where to.
  menu.aim(1, 2000)
  assert.deepEqual([menu.coming, lit(menu)?.id], [1, 'row4'])
  menu.aim(4, 2050)
  assert.deepEqual([menu.coming, lit(menu)?.id], [null, 'row4'], 'back on the lit row: there is nothing to wait for')
  // The stick moved last: the light is the stick's, though the pointer rests where it came.
  menu.aim(1, 3000); push(menu, 1, 3050)
  for (let t = 3060; t < 4000; t += 14) assert.equal(menu.aim(1, t), false)
  assert.equal(lit(menu)?.id, 'leave')
})

test('a pointer that lit what cannot be taken back takes the light with it as it goes; the stick\'s choice stays', () => {
  const menu = opened(askMenu())
  aim(menu, null); aim(menu, null)
  assert.equal(aim(menu, 1), true)
  assert.equal(lit(menu)?.id, 'allow')
  // The head goes on past the rows, to read what is asked or to look at the street: a press then refuses.
  assert.equal(aim(menu, null), true)
  assert.equal(pick(menu)?.id, 'refuse')
  // Chosen with the stick, it is not the pointer's to take.
  const steered = opened(askMenu())
  aim(steered, null); aim(steered, null); push(steered, 1); aim(steered, 1); aim(steered, null)
  assert.equal(pick(steered)?.id, 'allow')
  // Every other row keeps the light it was given.
  const own = opened(wearerMenu(STATE))
  aim(own, null); aim(own, 3); aim(own, null)
  assert.equal(lit(own)?.id, 'captions')
  // Even in the busiest second the way back is free: Allow does not light unless Refuse may be lit again after it.
  const busy = opened(askMenu())
  busy.aim(null, 0); busy.aim(null, 10)
  let up = 0
  for (let t = 20; t < 6000; t += 10) {
    const was = lit(busy)?.id
    busy.aim(t % 400 < 200 ? 1 : null, t)
    if (lit(busy)?.id === 'allow' && was !== 'allow') up++
    if (t % 400 >= 200) assert.equal(lit(busy)?.id, 'refuse', `${t} ms`)
  }
  assert.ok(up >= 5, `${up} times`)
})

test('closed, a menu takes nothing from that moment, and leaves the picture as soon as the rule lets it; asked for again it is simply there', () => {
  const menu = new XrMenu(), rows = list(5)
  // Opened, closed, opened, closed within a tenth of a second.
  assert.equal(menu.show('Menu', rows, 1000), true)
  menu.hide(); menu.tick(1030)
  assert.deepEqual([menu.open, menu.drawn, menu.key()], [false, false, ''])
  assert.equal(menu.show('Menu', rows, 1060), true)
  menu.hide(); menu.tick(1090)
  assert.deepEqual([menu.open, menu.drawn], [false, true], 'the fourth change waits')
  assert.deepEqual([menu.pick(1100), menu.pick(1100, 2), menu.stick(1, 1100), menu.aim(2, 1100)], [null, null, false, false], 'and nothing on it can be pressed')
  menu.tick(2020)
  assert.equal(menu.drawn, true)
  menu.tick(2021)
  assert.equal(menu.drawn, false)
  // Another list cannot come up in the same second either, and says so; the same one, still in the picture, needs no change.
  const again = new XrMenu()
  again.show('Menu', rows, 0); again.hide(); again.tick(10); again.show('Menu', rows, 20)
  assert.equal(again.show('Question', askMenu(), 30), false)
  assert.deepEqual([again.title, again.items.length, again.open], ['Menu', 5, true], 'nothing is half done')
  again.hide()
  assert.equal(again.show('Menu', rows, 40), true)
  assert.equal(again.show('Question', askMenu(), 1021), true)
  // A session's end waits for nobody, and the next one starts afresh.
  again.reset()
  assert.deepEqual([again.open, again.drawn], [false, false])
  assert.equal(again.show('Menu', rows, 1022), true)
})

test('a page asked for by a press in a busy second turns as soon as it may, once, and a pointer or a push meanwhile does not go astray', () => {
  const menu = opened(list(40))
  aim(menu, BOTTOM)
  const at = clock
  // "More below" pressed faster than a finger can: the row has lit, and may change twice more in this second.
  for (const k of [1, 2, 3, 4]) assert.equal(menu.pick(at + 20 * k)?.id, 'moreBelow')
  assert.equal(menu.window().first, 12)
  menu.stick(0, at + 90); menu.stick(1, at + 95); menu.aim(3, at + 100)
  for (let t = at + 110; t <= at + XR_PACE.spanMs; t += 10) { menu.stick(1, t); menu.aim(3, t); menu.tick(t) }
  assert.deepEqual([menu.window().first, lit(menu)?.id], [12, 'moreBelow'], 'the page first')
  menu.tick(at + XR_PACE.spanMs + 1)
  assert.deepEqual([menu.window().first, lit(menu)?.id], [18, 'moreBelow'], 'one page, and the light where the finger is')
  menu.hide()
  menu.tick(at + 9000)
  assert.equal(menu.drawn, false)
})

test('one place\'s clock: three changes in any second, those of one moment counted once, and a clock set back holds nothing for long', () => {
  const p = new XrPace()
  assert.deepEqual([p.may(0), p.left(0), p.since(0)], [true, 3, Infinity])
  p.mark(0); p.mark(0); p.mark(0)
  assert.deepEqual([p.left(1), p.since(5)], [2, 5])
  p.mark(100); p.mark(200)
  assert.deepEqual([p.may(200), p.left(200)], [true, 0], 'in the moment of a change another costs nothing')
  assert.deepEqual([p.may(201), p.may(XR_PACE.spanMs), p.may(XR_PACE.spanMs + 1)], [false, false, true])
  // An hour back, and a little: free at once, and held no longer than twice the span.
  assert.equal(p.may(200 - 3600000), true)
  assert.equal(p.may(-500), false)
  assert.equal(p.may(-900), true)
  const q = new XrPace()
  q.mark(150); q.join(p)
  assert.deepEqual([q.since(200), q.may(300), q.may(1121)], [0, false, true], 'it has been through both')
  assert.deepEqual([q.may(1050), q.left(1150)], [false, 1], 'through all three of the newest, whichever clock they were on')
  q.clear()
  assert.equal(q.left(150), 3)
})

// ---------------------------------------------------------------------------------------------------------------------
// The ray

test('menuRowAt against three: the row a ray is seen to meet on a panel that stands anywhere, turned any way', () => {
  const rnd = seeded(29), counted = { met: 0, missed: 0, behind: 0 }
  for (let i = 0; i < 4000; i++) {
    const panel = {
      x: between(rnd, -300, 300), y: between(rnd, 0, 20), z: between(rnd, -300, 300), yaw: between(rnd, -10, 10),
      width: between(rnd, 0.3, 1.5), rowHeight: between(rnd, 0.03, 0.2), rows: 1 + Math.floor(rnd() * 8), top: between(rnd, 0, 0.6),
    }
    const o = new Object3D()
    o.position.set(panel.x, panel.y, panel.z)
    o.rotation.y = panel.yaw
    o.updateMatrixWorld(true)
    // A point of the panel's plane, on the rows or beside them, and an eye before it or behind it.
    const x = between(rnd, -panel.width, panel.width), row = between(rnd, -1, panel.rows + 1)
    const at = o.localToWorld(new Vector3(x, panel.top - row * panel.rowHeight, 0))
    const front = rnd() < 0.8
    const eye = o.localToWorld(new Vector3(between(rnd, -2, 2), between(rnd, -1, 1), (front ? 1 : -1) * between(rnd, 0.2, 5)))
    const long = between(rnd, 0.01, 50), d = at.clone().sub(eye).normalize().multiplyScalar(long)
    const ray = { ox: eye.x, oy: eye.y, oz: eye.z, dx: d.x, dy: d.y, dz: d.z }
    const inside = Math.abs(x) <= panel.width / 2 && row >= 0 && row < panel.rows
    // Within a rounding of an edge either answer is right.
    if (Math.abs(Math.abs(x) - panel.width / 2) < 1e-9 || Math.abs(row - Math.round(row)) < 1e-6) continue
    const got = menuRowAt(ray, panel)
    assert.equal(got, front && inside ? Math.floor(row) : null, `case ${i}`)
    // Turned round, it points away from the panel.
    assert.equal(menuRowAt({ ...ray, dx: -d.x, dy: -d.y, dz: -d.z }, panel), null)
    if (!front) counted.behind++; else if (inside) counted.met++; else counted.missed++
  }
  assert.ok(Math.min(counted.met, counted.missed, counted.behind) > 300, JSON.stringify(counted))
})

test('menuRowAt: rows are counted from the top, from the first row\'s own edge, and a ray along the panel meets nothing', () => {
  // A panel two metres ahead of the origin, facing it: rows of 10 cm from 20 cm above its middle.
  const panel = { x: 0, y: 1.5, z: -2, yaw: 0, width: 1, rowHeight: 0.1, rows: 4, top: 0.2 }
  const level = (y: number, x = 0) => menuRowAt({ ox: x, oy: y, oz: 0, dx: 0, dy: 0, dz: -1 }, panel)
  assert.deepEqual([1.75, 1.65, 1.55, 1.45, 1.35, 1.25].map((y) => level(y)), [null, 0, 1, 2, 3, null])
  assert.deepEqual([-0.51, -0.49, 0.49, 0.51].map((x) => level(1.65, x)), [null, 0, 0, null])
  // The same looked at from the side it faces after a turn: it stands at +x of the eye and faces -x.
  const turned = { ...panel, x: 2, z: 0, yaw: -Math.PI / 2 }
  assert.equal(menuRowAt({ ox: 0, oy: 1.55, oz: 0, dx: 1, dy: 0, dz: 0 }, turned), 1)
  assert.equal(menuRowAt({ ox: 4, oy: 1.55, oz: 0, dx: -1, dy: 0, dz: 0 }, turned), null, 'from behind')
  // Along the panel, whether before it, in its plane or behind it; straight up; and no way at all.
  for (const oz of [-1.9, -2, -2.1]) for (const [dx, dy] of [[1, 0], [0, 1], [0.6, -0.8]]) {
    assert.equal(menuRowAt({ ox: 0, oy: 1.55, oz, dx, dy, dz: 0 }, panel), null)
  }
  assert.equal(menuRowAt({ ox: 0, oy: 1.55, oz: 0, dx: 1, dy: 0, dz: -1e-9 }, panel), null, 'all but along it')
  assert.equal(menuRowAt({ ox: 0, oy: 1.55, oz: 0, dx: 0, dy: 0, dz: 0 }, panel), null)
})

test('menuRowAt: a gaze that rests on the line between two rows does not throw the highlight to and fro', () => {
  const panel = { x: 0, y: 1.5, z: -2, yaw: 0, width: 1, rowHeight: 0.1, rows: 4, top: 0.2 }
  const at = (down: number, held: number | null) => menuRowAt({ ox: 0, oy: 1.7 - down * 0.1, oz: 0, dx: 0, dy: 0, dz: -1 }, panel, held)
  // Asked every frame for ten seconds by a head that sways a tenth of a row about the line between rows 1 and 2.
  const jumps = (grip: boolean): number => {
    const menu = opened(list(4), 1), rnd = seeded(13)
    let moved = 0
    for (let i = 0; i < 720; i++) {
      const was = menu.index
      aim(menu, at(2 + between(rnd, -0.1, 0.1), grip ? menu.aimed : null))
      if (menu.index !== was) moved++
    }
    return moved
  }
  assert.ok(jumps(false) > 30, 'without it the highlight does jump')
  assert.ok(jumps(true) <= 1, `${jumps(true)} jumps`)
  // Well past the line the next row has it, both ways; past the list's own ends it is let go.
  assert.deepEqual([at(2.1, 1), at(2.2, 1), at(1.9, 2), at(1.8, 2)], [1, 2, 2, 1])
  assert.deepEqual([at(-0.1, 0), at(-0.2, 0), at(4.1, 3), at(4.2, 3)], [0, null, 3, null])
  // A row that is not there any more holds nothing, and what was held elsewhere does not matter.
  assert.deepEqual([at(2.5, 9), at(4.5, 4), at(2.5, 0), at(2.5, Number.NaN)], [2, null, 2, 2])
})

test('menuRowAt: a ray or a panel with a number that is none, or a panel with no rows, meets nothing', () => {
  const ray = { ox: 0, oy: 1.55, oz: 0, dx: 0, dy: 0, dz: -1 }
  const panel = { x: 0, y: 1.5, z: -2, yaw: 0, width: 1, rowHeight: 0.1, rows: 4, top: 0.2 }
  assert.equal(menuRowAt(ray, panel), 1)
  for (const bad of BROKEN) {
    for (const field of Object.keys(ray)) for (const held of [null, 1]) assert.equal(menuRowAt({ ...ray, [field]: bad }, panel, held), null, `ray ${field} ${bad}`)
    for (const field of ['x', 'y', 'z', 'yaw', 'top']) assert.equal(menuRowAt(ray, { ...panel, [field]: bad }), null, `panel ${field} ${bad}`)
  }
  for (const none of [{ rows: 0 }, { rowHeight: 0 }, { rowHeight: -0.1 }, { width: -1 }, { rows: Number.NaN }, { rowHeight: Number.NaN }, { width: Number.NaN }]) {
    assert.equal(menuRowAt(ray, { ...panel, ...none }), null, Object.entries(none).join())
  }
})

// ---------------------------------------------------------------------------------------------------------------------
// The lists

/** Plain letters any font has, and none of the glyphs a pad's maker prints on its buttons. */
const PLAIN = /^[A-Za-z0-9 .,:/%()'-]+$/
const comfort = XR_COMFORT_FIELDS.map((field) => ({ id: field, ...comfortText(field, XR_COMFORT_DEFAULTS) }))
const STATE = Object.freeze({ comfort, captions: true, mic: 'live', driving: false, clock: '18:00' } as const)

test('the wearer\'s menu: its rows in the design\'s order, the comfort settings among them as they were handed in', () => {
  const menu = wearerMenu(STATE)
  assert.deepEqual(menu.map((i) => i.id), ['resume', 'leave', 'recentre', 'captions', 'mic', ...XR_COMFORT_FIELDS, 'clockBack', 'clockForward', 'safety'])
  assert.equal(new Set(menu.map((i) => i.id)).size, menu.length)
  assert.deepEqual(menu.slice(5, 5 + comfort.length), comfort.map((row) => ({ ...row, keep: true })))
  // A row that only changes a setting leaves the menu up; one that does something in the city, or ends it, closes it.
  assert.deepEqual(menu.filter((i) => !i.keep).map((i) => i.id), ['resume', 'leave', 'recentre', 'safety'])
  assert.deepEqual([menu[0].label, menu[1].label], ['Resume', 'Leave the headset'])
  for (const { label, value } of menu) assert.ok(PLAIN.test(label) && /^[A-Z]/.test(label) && (value === undefined || PLAIN.test(value)), `${label} ${value}`)
  // What was handed in is neither changed nor passed on whole: only a row's own three fields.
  const extra = { id: 'x', label: 'X', value: '1', secret: 'y' }
  assert.deepEqual(wearerMenu({ ...STATE, comfort: [Object.freeze(extra)] })[5], { id: 'x', label: 'X', value: '1', keep: true })
})

test('the wearer\'s menu says how things stand: captions, the microphone, the clock, and what recentring does', () => {
  const row = (id: string, state: Partial<Parameters<typeof wearerMenu>[0]>) => wearerMenu({ ...STATE, comfort: [], ...state }).find((i) => i.id === id)
  assert.deepEqual([row('captions', { captions: true })?.value, row('captions', { captions: false })?.value], ['On', 'Off'])
  assert.deepEqual((['live', 'muted', 'off'] as const).map((mic) => row('mic', { mic })?.value), ['Live', 'Muted', 'Off'])
  // One that was never turned on is no setting to press until it is right: the menu makes way for the plate, which says why.
  assert.deepEqual((['live', 'muted', 'off'] as const).map((mic) => row('mic', { mic })?.keep), [true, true, false])
  for (const id of ['clockBack', 'clockForward']) assert.deepEqual([row(id, {})?.value, row(id, { clock: null })?.value], ['18:00', undefined])
  assert.deepEqual([row('recentre', { driving: true })?.label, row('recentre', {})?.label], ['Recentre in the seat', 'Recentre the view'])
  assert.ok(PLAIN.test(row('recentre', { driving: true })!.label))
})

test('the way out of the headset is on the menu\'s first page: one push and a press, or one look and a press', () => {
  const items = wearerMenu(STATE), way = items.findIndex((i) => i.id === 'leave')
  const stick = opened(items)
  assert.equal(push(stick, 1), true)
  assert.equal(pick(stick)?.id, 'leave')
  assert.equal(stick.open, false)
  // A look that comes onto it. One that was there as the menu opened, or as it could be seen again, has to come anew.
  const eyes = opened(items)
  for (let k = 0; k < 9; k++) aim(eyes, way)
  assert.equal(lit(eyes)?.id, 'resume')
  aim(eyes, null); aim(eyes, way)
  assert.equal(lit(eyes)?.id, 'leave')
  eyes.unseen(later())
  for (let k = 0; k < 9; k++) aim(eyes, way)
  assert.equal(lit(eyes)?.id, 'resume')
  aim(eyes, null); aim(eyes, way)
  assert.equal(pick(eyes)?.id, 'leave')
})

test('nobody is put out of the headset by a press repeated on one spot of the wearer\'s menu, unless it was on the way out', () => {
  const items = wearerMenu(STATE)
  for (let start = 0; start < items.length; start++) {
    for (let row = 0; row < PAGE; row++) {
      for (const anew of [false, true]) {
        const menu = opened(items, start)
        aim(menu, null); aim(menu, null); aim(menu, row)
        if (lit(menu)?.id === 'leave') continue
        for (let k = 0; k < 40 && menu.open; k++) {
          if (anew) { aim(menu, null); aim(menu, row) }
          assert.notEqual(pick(menu)?.id, 'leave', `from item ${start}, row ${row}, press ${k + 1}`)
        }
      }
    }
  }
})

test('the answers to a question are two plain words', () => {
  assert.deepEqual(askMenu(), [{ id: 'refuse', label: 'Refuse' }, { id: 'allow', label: 'Allow', guard: true }])
  assert.notEqual(askMenu(), askMenu(), 'a fresh list each time')
})

// ---------------------------------------------------------------------------------------------------------------------
// Purity

test('xrMenu.ts imports nothing, names no browser global and no clock, and keeps and sends nothing of the wearer', () => {
  const text = readFileSync(new URL('./xrMenu.ts', import.meta.url), 'utf8')
  // The legal memo's rule for files that see where the wearer looks, comments included.
  assert.doesNotMatch(text, /localStorage|sessionStorage|indexedDB|fetch\(|XMLHttpRequest|WebSocket|sendBeacon|postMessage/)
  const code = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
  assert.ok(code.includes('export class XrMenu'), 'the code was read')
  assert.doesNotMatch(code, /^\s*import\b|\b(?:require|import)\s*\(|\bfrom\s+['"]/m)
  assert.doesNotMatch(code, /\b(?:document|navigator|globalThis|self|performance|Date|setTimeout|setInterval|requestAnimationFrame|console|process|crypto|random)\b/)
  // XrMenu has a method of that name; the browser's object is not to be read.
  assert.doesNotMatch(code.replace(/\bwindow\(\)/g, ''), /\bwindow\b/)
})
