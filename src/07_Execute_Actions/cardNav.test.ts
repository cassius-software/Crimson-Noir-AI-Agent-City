// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It holds how a keyboard and a gamepad get about in the wardrobe card (cardNav.ts): a row's
 * arrow keys, the one stop Tab makes in it, and where the d-pad goes from every control of a card laid out as a page
 * lays one out, on five hundred made-up cards: nothing out of reach, no way that never ends, nothing off the card.
 * What breaks if it is removed? A row that wraps on a phone could strand a pad's holder in the middle of the card.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { padGoal, padLegend, rowKey, rowStep, settleRow, type Stop, type Way } from './cardNav.ts'

const read = (p: string): string => readFileSync(fileURLToPath(new URL(p, import.meta.url)), 'utf8')

test('the keys of a row: right and down go on, left and up go back, round the ends; Home and End; left is on where the row runs from the right; any other key is not the row\'s', () => {
  assert.deepEqual(['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Home', 'End'].map((k) => rowStep(k, 1, 4)), [2, 2, 0, 0, 0, 3])
  assert.deepEqual([rowStep('ArrowRight', 3, 4), rowStep('ArrowLeft', 0, 4)], [0, 3], 'round the ends')
  assert.deepEqual([rowStep('ArrowRight', 1, 4, true), rowStep('ArrowLeft', 1, 4, true), rowStep('ArrowDown', 1, 4, true)], [0, 2, 2], 'mirrored, but down is still on')
  for (const k of ['Tab', 'Enter', ' ', 'a', 'PageDown']) assert.equal(rowStep(k, 1, 4), null, k)
  assert.equal(rowStep('ArrowRight', 0, 0), null, 'an empty row')
  assert.equal(rowStep('ArrowRight', 0, 1), 0, 'a row of one')
})

/** A stand-in for a row's buttons: what settleRow and rowKey touch of them. */
class Radio {
  tabIndex = 0
  on: boolean
  constructor(on: boolean) { this.on = on }
  getAttribute(name: string): string | null { return name === 'aria-checked' ? String(this.on) : null }
  focus(): void { page.activeElement = this }
}
const page: { activeElement: unknown } = { activeElement: null }
const rowOf = (radios: Radio[]): HTMLElement => ({ querySelectorAll: () => radios }) as unknown as HTMLElement

test('Tab stops once in a row: at the option worn, or the one the keyboard stands on, or the first; an arrow moves the keyboard and wears nothing, and never with Ctrl, Cmd or Alt down', () => {
  const g = globalThis as { document?: unknown; getComputedStyle?: unknown }
  const [doc, style] = [g.document, g.getComputedStyle]
  g.document = page
  g.getComputedStyle = () => ({ direction: 'ltr' })
  try {
    const radios = [new Radio(false), new Radio(false), new Radio(true), new Radio(false)]
    const row = rowOf(radios)
    const stops = () => radios.map((r) => r.tabIndex)
    page.activeElement = null
    settleRow(row)
    assert.deepEqual(stops(), [-1, -1, 0, -1], 'the one worn')
    page.activeElement = radios[2]
    const key = (k: string, mod: object = {}) => rowKey(row, { key: k, ctrlKey: false, metaKey: false, altKey: false, ...mod })
    assert.equal(key('ArrowRight'), true)
    assert.equal(page.activeElement, radios[3])
    settleRow(row)
    assert.deepEqual(stops(), [-1, -1, -1, 0], 'where the keyboard stands, so the next Tab leaves the row')
    assert.deepEqual(radios.map((r) => r.on), [false, false, true, false], 'nothing worn on the way')
    settleRow(row, null)
    assert.deepEqual(stops(), [-1, -1, 0, -1], 'left: the one worn again')
    for (const mod of [{ ctrlKey: true }, { metaKey: true }, { altKey: true }]) assert.equal(key('ArrowRight', mod), false)
    assert.equal(key('Enter'), false)
    page.activeElement = null
    assert.equal(key('ArrowRight'), false, 'the keyboard is elsewhere')
    radios[2].on = false
    settleRow(row)
    assert.deepEqual(stops(), [0, -1, -1, -1], 'none worn: the first')
    settleRow(rowOf([]))
    settleRow(null)
  } finally {
    g.document = doc
    g.getComputedStyle = style
  }
})

const box = (left: number, top: number, w: number, h: number, part = 3, row: unknown = null): Stop => ({ left, right: left + w, top, bottom: top + h, part, row })

test('the pad goes by what the eye sees: along a line to the nearest, over a wrap to the row\'s next option, up and down to the nearest line and the control straightest above or below on it', () => {
  // A head across the card with its Shuffle at the end; a row of seven pills in three lines; a row of swatches; a slider.
  const s: Stop[] = [
    box(0, 0, 300, 44), box(310, 4, 90, 36),
    box(90, 60, 80, 36, 3, 'hair'), box(180, 60, 60, 36, 3, 'hair'), box(250, 60, 120, 36, 3, 'hair'),
    box(90, 102, 110, 36, 3, 'hair'), box(210, 102, 90, 36, 3, 'hair'), box(310, 102, 60, 36, 3, 'hair'),
    box(90, 144, 70, 36, 3, 'hair'),
    box(90, 190, 28, 28, 3, 'dye'), box(126, 190, 28, 28, 3, 'dye'), box(162, 190, 28, 28, 3, 'dye'),
    box(90, 230, 250, 36),
  ]
  const go = (at: number, ...ways: Way[]): number => ways.reduce((i, w) => padGoal(s, i, w), at)
  assert.equal(go(0, 'right'), 1, 'the head, then its Shuffle')
  assert.equal(go(1, 'right'), 1, 'and no farther')
  assert.equal(go(0, 'down'), 2, 'from the head to the row\'s first')
  assert.equal(go(1, 'down'), 4, 'from the Shuffle to the pill under it')
  assert.deepEqual([go(2, 'right'), go(2, 'right', 'right'), go(2, 'right', 'right', 'right')], [3, 4, 5], 'past the end of a line, the next one of the row')
  assert.equal(go(5, 'left'), 4, 'and back over it')
  assert.equal(go(8, 'right'), 8, 'the row\'s last: no farther')
  assert.equal(go(2, 'left'), 2)
  assert.deepEqual([go(3, 'down'), go(3, 'down', 'down'), go(3, 'down', 'down', 'down')], [6, 8, 9], 'line by line, to the one whose start is nearest')
  assert.equal(go(7, 'down'), 8, 'a short line: its nearest')
  assert.equal(go(11, 'down'), 12)
  assert.equal(go(12, 'down'), 12, 'the end')
  assert.equal(go(12, 'up'), 9)
  assert.equal(go(9, 'up'), 8)
  assert.equal(go(-1, 'down'), -1, 'nowhere stays nowhere')
  assert.equal(padGoal([], 0, 'up'), 0)
})

test('two columns of unequal boxes: down stays in its column where there is one', () => {
  // The saved looks: a name over three buttons at the left, one button at the right standing between the two lines.
  const s: Stop[] = [box(60, 0, 180, 30), box(60, 36, 50, 36), box(114, 36, 60, 36), box(178, 36, 56, 36), box(440, 18, 80, 36), box(60, 100, 180, 30), box(440, 110, 80, 36)]
  assert.equal(padGoal(s, 0, 'down'), 1, 'the name, then its own first button')
  assert.equal(padGoal(s, 4, 'down'), 6, 'the other column\'s next')
  assert.equal(padGoal(s, 3, 'right'), 4)
  assert.equal(padGoal(s, 4, 'left'), 0, 'and back, to the nearest of the two lines beside it')
  assert.equal(padGoal(s, 2, 'down'), 5)
})

test('the parts of a card follow one another, whatever their boxes say of it: rows scrolled up under a preview that stays are still below it', () => {
  const s: Stop[] = [
    box(300, 10, 40, 36, 0), box(0, -500, 80, 36, 1), box(90, -500, 80, 36, 1),
    box(200, 60, 60, 36, 2), box(270, 60, 60, 36, 2),
    box(0, -200, 300, 44, 3), box(0, 20, 300, 44, 3), box(0, 300, 300, 44, 3),
    box(300, 600, 80, 40, 4),
  ]
  const down: number[] = []
  for (let at = 0, k = 0; k < 9; k++) { const to = padGoal(s, at, 'down'); if (to === at) break; down.push(at = to) }
  assert.deepEqual(down, [2, 3, 5, 6, 7, 8])
  const up: number[] = []
  for (let at = 8, k = 0; k < 9; k++) { const to = padGoal(s, at, 'up'); if (to === at) break; up.push(at = to) }
  assert.deepEqual(up, [7, 6, 5, 3, 2, 0], 'and back up through every part')
  assert.equal(padGoal(s, 4, 'right'), 4, 'never sideways into another part')
})

/** A made-up card: five parts, each some rows of pills, swatches, sliders or a head with a button, wrapped to `width`. */
function madeUp(seed: number): { stops: Stop[]; rtl: boolean } {
  let state = Math.imul(seed, 0x9e3779b1)
  const rand = (): number => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const pick = (a: number, b: number): number => a + Math.floor(rand() * (b - a + 1))
  const width = pick(280, 620), rtl = rand() < 0.5
  const stops: Stop[] = []
  for (let part = 0; part <= 4; part++) {
    let y = pick(-900, 400)
    for (let r = pick(part === 3 ? 4 : 1, part === 3 ? 12 : 3); r > 0; r--) {
      const kind = pick(0, 3), name = `${part}/${r}`
      if (kind === 0) {
        stops.push(box(0, y, width - 120, 44, part), box(width - 110, y + 4, 100, 36, part))
        y += 48
        continue
      }
      if (kind === 1) { stops.push(box(92, y, width - 160, 36, part)); y += 44; continue }
      const h = kind === 2 ? 36 : 28
      let x = 92
      for (let n = pick(2, 34); n > 0; n--) {
        const w = kind === 2 ? pick(44, 150) : 28
        if (x > 92 && x + w > width) { x = 92; y += h + 6 }
        stops.push(box(x, y, w, h, part, name))
        x += w + (kind === 2 ? 6 : 8)
      }
      y += h + 8
    }
  }
  // Written from the right: every box mirrored, the page's order kept.
  return { stops: rtl ? stops.map((s) => ({ ...s, left: width - s.right, right: width - s.left })) : stops, rtl }
}

test('on five hundred made-up cards, from either side: every control can be reached and left, down ends at the foot and up at the top, and a step sideways never leaves its part', () => {
  for (let seed = 1; seed <= 500; seed++) {
    const { stops, rtl } = madeUp(seed)
    const go = (at: number, way: Way): number => padGoal(stops, at, way, rtl)
    const seen = new Set([0]), todo = [0]
    while (todo.length > 0) {
      const at = todo.pop()!
      for (const way of ['up', 'down', 'left', 'right'] as const) {
        const to = go(at, way)
        assert.ok(to >= 0 && to < stops.length, `${seed}: a control of the card`)
        if (way === 'left' || way === 'right') assert.equal(stops[to].part, stops[at].part, `${seed}: sideways stays in its part`)
        if (!seen.has(to)) { seen.add(to); todo.push(to) }
      }
    }
    assert.equal(seen.size, stops.length, `${seed}: out of reach`)
    for (const [way, end] of [['down', stops.length - 1], ['up', 0]] as const) {
      const start = seed % stops.length
      let at = start, steps = 0
      for (let to = go(at, way); to !== at; to = go(at = to, way)) assert.ok(++steps <= stops.length, `${seed}: ${way} never ends`)
      assert.equal(stops[at].part, stops[end].part, `${seed}: ${way} ends in the ${way === 'down' ? 'last' : 'first'} part`)
    }
  }
})

test('the legend names each button as the pad in hand prints it, for the hand that holds it; what a hand has no button for is not said', () => {
  const said = (hand: 'both' | 'left' | 'right') => padLegend('abxy', hand).map((l) => `${l.buttons} ${l.word}`)
  assert.deepEqual(said('both'), ['A choose', 'X undo', 'LB RB section', 'B done'])
  assert.deepEqual(said('left'), ['LT choose', 'LB undo', 'Menu done'], 'no east button there: start, which either hand reaches')
  assert.deepEqual(said('right'), ['A RT choose', 'X RB undo', 'B done'])
  for (const l of padLegend('numbered', 'both')) assert.doesNotMatch(l.buttons, /cross|circle|square|triangle/i, 'numbered, never another\'s marks')
})

test('the pad reader: player 1\'s pads as the menu and the on-screen keys read them, lent by the city while the card is open; nothing while either of those has them or a card must be answered first, and what was held then counts from its next press', () => {
  const src = read('./cardNav.ts')
  assert.ok(src.includes('if (padsBorrower() !== null || keysBlocked.get()) { pad.reset(); return }'))
  // The city gives stillness and no press from the pads it has lent (Input.lend): lent on opening, to a city that
  // starts under the open card too, and given back when it closes.
  assert.ok(src.includes('let lentBy = keysHost.get()\n    lentBy?.lend(LENT_TO, true)'))
  assert.ok(src.includes('if (host !== lentBy) { lentBy?.lend(LENT_TO, false); lentBy = host; lentBy?.lend(LENT_TO, true) }'))
  assert.ok(src.includes('cancelAnimationFrame(raf)\n      lentBy?.lend(LENT_TO, false)'))
  assert.ok(read('../App.tsx').includes('engine.input.lend(lenders.size > 0)'), 'each reader its own lender: the keys closing over the card do not hand its pads back')
  assert.ok(src.includes('const { pads } = playerPads()'))
  assert.ok(src.includes('const asks = pad.read(pads, t, pageHand())'), 'the keys\' own reader: one hand, held buttons, the stick')
  // A press is a button's own click, and a slider hears its own input event: nothing here knows a look.
  assert.ok(src.includes('document.activeElement.click()'))
  assert.ok(src.includes("el.dispatchEvent(new Event('input', { bubbles: true }))"))
  assert.doesNotMatch(src, /look\.ts/)
  // The control it stands on wears the scan's ring, whatever moved the focus last.
  assert.match(read('../index.css'), /\n\[data-pad-here\], \[data-scan\] \{\n\s+outline: 4px solid #ffd400 !important;/)
})
