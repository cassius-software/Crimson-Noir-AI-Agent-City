// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? The wardrobe card (Customizer.tsx) holds some hundreds of options in rows, and this is how
 * a keyboard and a gamepad get about in it. A row of options is one stop for Tab, at the option worn, and the arrow
 * keys go between its options, as in any set of radio buttons: the thirty-two hairstyles are one press to pass, not
 * thirty-two. A pad goes by what the eye sees: the d-pad or the stick moves to the control beside, above or below the
 * one it stands on, in whatever lines the card's width has wrapped them to; on a slider, left and right slide it. The
 * pad's buttons are the on-screen keys' own (keysPad.ts), so one-handed layouts and held buttons work here as there,
 * and the city lends its pads for as long as the card is open (Input.lend), as it does to the keys: the press that
 * wears a jacket opens no car door behind the card, and the stick that crosses it walks nobody away.
 * Neither ever wears what it only passes: that takes a press. The moves are pure (boxes in, an index out), so a Node
 * test walks them; the rest reads the card's own controls, whatever they are.
 * What breaks if it is removed? A player holding only a pad opens the wardrobe and can choose nothing in it.
 */
import { useEffect, useEffectEvent, useState, type RefObject } from 'react'
import { padFamilyOf } from '../04_Connect_Hardware/gamepad.ts'
import { keysBlocked, keysHost, summonKeys } from '../04_Connect_Hardware/keysHost.ts'
import { KeysPad, padButtonsFor, type PadControl } from '../04_Connect_Hardware/keysPad.ts'
import { padButtonName, type PadFamily } from './glyphs.ts'
import { padsBorrower, pageHand, playerPads } from './padNav.ts'

// ---------------------------------------------------------------- the keyboard: one stop a row

/**
 * Where a key takes the keyboard from option `at` of a row of `count`: right or down to the next, left or up to the one
 * before, round the ends; Home and End to the first and the last. Null for any other key. `rtl`: the row runs from the
 * right, so left is on.
 */
export function rowStep(key: string, at: number, count: number, rtl = false): number | null {
  if (count <= 0) return null
  const on = (at + 1) % count, back = (at + count - 1) % count
  switch (key) {
    case 'ArrowDown': return on
    case 'ArrowUp': return back
    case 'ArrowRight': return rtl ? back : on
    case 'ArrowLeft': return rtl ? on : back
    case 'Home': return 0
    case 'End': return count - 1
    default: return null
  }
}

const optionsOf = (row: HTMLElement): HTMLElement[] => [...row.querySelectorAll<HTMLElement>('[role="radio"]')]
const runsLeft = (el: Element): boolean => getComputedStyle(el).direction === 'rtl'

/**
 * Leaves `row` one stop for Tab: the option that has the keyboard, else the one worn, else the first. The others stay
 * buttons a pointer, a switch scan or a script can press and focus.
 */
export function settleRow(row: HTMLElement | null, held: Element | null = document.activeElement): void {
  if (!row) return
  const options = optionsOf(row)
  const stop = options.find((o) => o === held) ?? options.find((o) => o.getAttribute('aria-checked') === 'true') ?? options[0]
  for (const o of options) o.tabIndex = o === stop ? 0 : -1
}

/** A key pressed in `row`: an arrow, Home or End moves the keyboard to another of its options. Returns whether it did. */
export function rowKey(row: HTMLElement | null, e: { readonly key: string; readonly ctrlKey: boolean; readonly metaKey: boolean; readonly altKey: boolean }): boolean {
  if (!row || e.ctrlKey || e.metaKey || e.altKey) return false
  const options = optionsOf(row)
  const at = options.findIndex((o) => o === document.activeElement)
  const to = at < 0 ? null : rowStep(e.key, at, options.length, runsLeft(row))
  if (to === null) return false
  options[to].focus()
  return true
}

// ---------------------------------------------------------------- the pad: by what the eye sees

export type Way = 'up' | 'down' | 'left' | 'right'

/**
 * One control as a pad sees it: its box, px; the part of the card it stands in, counted from the top (the parts scroll
 * apart, so only boxes of one part are compared); and the row of options it is one of, or null.
 */
export interface Stop { readonly left: number; readonly right: number; readonly top: number; readonly bottom: number; readonly part: number; readonly row: unknown }

const tall = (s: Stop): number => s.bottom - s.top
const middle = (s: Stop): number => (s.top + s.bottom) / 2
/** Whether two controls stand on one line: they share more than a third of the lower one's height. */
const beside = (a: Stop, b: Stop): boolean => Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > Math.min(tall(a), tall(b)) / 3

/**
 * The control a pad comes to from `at`, going `way`; `at` itself where there is none. Left and right: the nearest on
 * the same line, and past the end of a line that a row has wrapped, that row's next option. Up and down: on the nearest
 * line that way, the control straight above or below, or the nearest to it; past the last line of a part of the card,
 * the part that follows. `rtl`: the card runs from the right.
 */
export function padGoal(stops: readonly Stop[], at: number, way: Way, rtl = false): number {
  const from = stops[at]
  if (!from) return at
  if (way === 'left' || way === 'right') {
    let best = at, near = Infinity
    stops.forEach((s, i) => {
      if (i === at || s.part !== from.part || !beside(s, from)) return
      const gap = way === 'right' ? s.left - from.right : from.left - s.right
      if (gap > -1 && gap < near) { near = gap; best = i }
    })
    if (best !== at) return best
    const next = at + ((way === 'right') !== rtl ? 1 : -1)
    return from.row !== null && stops[next]?.row === from.row ? next : at
  }
  const down = way === 'down'
  /** Of `pool`, the control on its nearest line that stands straightest above or below this one. */
  const pick = (pool: readonly number[]): number => {
    const lead = pool.reduce((a, b) => ((down ? stops[b].top < stops[a].top : stops[b].bottom > stops[a].bottom) ? b : a))
    const line = pool.filter((i) => i === lead || beside(stops[i], stops[lead]))
    const off = (i: number): number => Math.max(0, stops[i].left - from.right, from.left - stops[i].right)
    const start = (i: number): number => Math.abs(rtl ? stops[i].right - from.right : stops[i].left - from.left)
    return line.reduce((a, b) => (off(b) - off(a) || start(b) - start(a)) < 0 ? b : a)
  }
  const ahead = stops.flatMap((s, i) => (s.part === from.part && i !== at && !beside(s, from) && (middle(s) > middle(from)) === down ? [i] : []))
  if (ahead.length > 0) return pick(ahead)
  const parts = [...new Set(stops.map((s) => s.part))].filter((p) => (down ? p > from.part : p < from.part))
  if (parts.length === 0) return at
  const part = down ? Math.min(...parts) : Math.max(...parts)
  return pick(stops.flatMap((s, i) => (s.part === part ? [i] : [])))
}

/** What a card's own controls are asked with: a button or a field that shows and is not switched off. */
const STOPS = 'button:not([disabled]), input:not([disabled])'

/** The controls of `card` in the page's order, and how a pad sees them: what stands over the rows' scroller, what scrolls above the preview, the preview, what scrolls below it, the foot. */
function stopsOf(card: HTMLElement): { els: HTMLElement[]; stops: Stop[] } {
  const scroller = card.querySelector('[data-scroller]'), preview = card.querySelector('[data-preview]')
  const follows = (el: Element, mark: Element): boolean => (mark.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0
  const els = [...card.querySelectorAll<HTMLElement>(STOPS)].filter((el) => el.getClientRects().length > 0)
  const stops = els.map((el) => {
    const { left, right, top, bottom } = el.getBoundingClientRect()
    const part = scroller && !scroller.contains(el) ? (follows(el, scroller) ? 4 : 0)
      : preview === null ? 1 : preview.contains(el) ? 2 : follows(el, preview) ? 3 : 1
    return { left, right, top, bottom, part, row: el.closest('[role="radiogroup"]') }
  })
  return { els, stops }
}

/** Slides a range input one step, as a finger would: the card hears its input event. */
function slide(el: HTMLInputElement, by: 1 | -1): void {
  const was = el.value
  if (by > 0) el.stepUp()
  else el.stepDown()
  if (el.value !== was) el.dispatchEvent(new Event('input', { bubbles: true }))
}

/** The control a pad stands on wears the scan's yellow ring (index.css), whatever last moved the focus. */
export const PAD_HERE = 'data-pad-here'
export function standOn(el: HTMLElement): void {
  if (!el.hasAttribute(PAD_HERE)) {
    el.setAttribute(PAD_HERE, '')
    el.addEventListener('blur', () => el.removeAttribute(PAD_HERE), { once: true })
  }
  el.focus({ preventScroll: true })
  el.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}

/** The name the city's pads are lent under (keysHost.ts lend). */
const LENT_TO = 'card'

/** What the pad's other buttons do in a card. */
export interface PadDoes {
  /** East, or start, which every hand reaches. */
  close(): void
  /** West. */
  undo(): void
  /** The shoulders: opens the section before (−1) or after (1) the open one. */
  section(by: 1 | -1): void
}

/**
 * While `active`, player 1's pad works `card`: the d-pad or the stick moves from control to control and slides a slider,
 * the south button presses, and east, west and the shoulders do what `does` says, with the buttons of the hand in use
 * (keysPad.ts); select asks for the on-screen keys, for the card's fields. The city has lent its pads all the while, and
 * has them again once the card is closed and every button let go. While the on-screen keys or the pad's menu have them,
 * or a card that must be answered first is up, this reads nothing, and what is held when they are given back counts from
 * its next press. Returns the layout of the pad last used here, for the legend (padLegend), or null before one is.
 */
export function usePadCard(card: RefObject<HTMLElement | null>, active: boolean, does: PadDoes): PadFamily | null {
  const [family, setFamily] = useState<PadFamily | null>(null)
  const ask = useEffectEvent((control: PadControl, repeat: boolean) => {
    const root = card.current
    if (!root) return
    switch (control) {
      case 'up': case 'down': case 'left': case 'right': {
        const { els, stops } = stopsOf(root)
        const at = els.findIndex((el) => el === document.activeElement)
        const here = els[at]
        if ((control === 'left' || control === 'right') && here instanceof HTMLInputElement && here.type === 'range') {
          slide(here, (control === 'right') !== runsLeft(here) ? 1 : -1)
          standOn(here)
          return
        }
        // From nowhere in the card: the open section's own head, or the first control there is.
        const to = at < 0 ? Math.max(0, els.findIndex((el) => el.matches('[data-section-head][aria-expanded="true"]'))) : padGoal(stops, at, control, runsLeft(root))
        if (els[to]) standOn(els[to])
        return
      }
      case 'press':
        if (!repeat && document.activeElement instanceof HTMLButtonElement && root.contains(document.activeElement)) document.activeElement.click()
        return
      case 'close': case 'enter': does.close(); return
      case 'back': if (!repeat) does.undo(); return
      case 'caretLeft': if (!repeat) does.section(-1); return
      case 'caretRight': if (!repeat) does.section(1); return
      case 'layer': summonKeys(); return
    }
  })
  useEffect(() => {
    if (!active) return
    const pad = new KeysPad()
    let lentBy = keysHost.get()
    lentBy?.lend(LENT_TO, true)
    let raf = 0
    const frame = (t: number): void => {
      raf = requestAnimationFrame(frame)
      const host = keysHost.get()
      if (host !== lentBy) { lentBy?.lend(LENT_TO, false); lentBy = host; lentBy?.lend(LENT_TO, true) }
      if (padsBorrower() !== null || keysBlocked.get()) { pad.reset(); return }
      const { pads } = playerPads()
      const asks = pad.read(pads, t, pageHand())
      if (asks.length === 0) return
      const used = pads.find((p) => p !== null)
      if (used) setFamily(padFamilyOf(used.id))
      for (const a of [...asks]) ask(a.control, a.repeat)
    }
    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      lentBy?.lend(LENT_TO, false)
    }
  }, [active])
  return family
}

/** What the card's foot tells a pad's holder: each button by its printed name, and what it does, for the hand in use. */
export function padLegend(family: PadFamily, hand: ReturnType<typeof pageHand> = pageHand()): readonly { readonly buttons: string; readonly word: string }[] {
  const lines: readonly (readonly [readonly PadControl[], string])[] = [
    [['press'], 'choose'], [['back'], 'undo'], [['caretLeft', 'caretRight'], 'section'],
    [padButtonsFor(hand, 'close').length > 0 ? ['close'] : ['enter'], 'done'],
  ]
  return lines.flatMap(([controls, word]) => {
    const names = [...new Set(controls.flatMap((c) => padButtonsFor(hand, c)).map((b) => padButtonName(family, b)).filter(Boolean))]
    return names.length > 0 ? [{ buttons: names.join(' '), word }] : []
  })
}
