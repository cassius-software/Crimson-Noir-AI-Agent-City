// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the prompt for the piece of furniture the player looks at in a home of their own: what
 * using it does and the piece's name (homeUseHost.ts promptOf), on one small panel of glass a little below the middle of
 * the screen, where the look is. The piece itself is not marked in the city; the look is what picks it (engine.ts
 * homeUse), and the snapshot carries it (customer.use). It is a real button, so a tap, a click, a switch scan and a
 * screen reader use the piece as E and the pad's button do; its key is shown for the controls in use, and on a touch
 * screen, where there is no key, the button is the way. With a car in reach the key is the car's door's, so it is left
 * out here too. App.tsx mounts it while the HUD is shown and nothing else of the page stands over the city, the very
 * condition under which a piece can be used, so E never does what no prompt says. It carries no data-fade: it is a
 * prompt, so the quiet screen (idleFade.ts) never rests it. Where it meets Sloane's chip, on a small screen at a large
 * text size, her chip is tucked away while it stands. The words follow the reading direction: only start and end classes,
 * and the same room on both sides.
 * What breaks if it is removed? Nothing says that a piece can be used or what it opens, and on a phone no piece can be.
 */
import { useLayoutEffect, useRef, useSyncExternalStore } from 'react'
import { SHORT, SMALL } from './Concierge.tsx'
import { glyph, glyphKind, type GlyphFamily } from './glyphs.ts'
import { promptOf, type UseHost } from './homeUseHost.ts'
import type { HomeUse } from './homeView.ts'
import { GlyphKey } from './Hud.tsx'

/**
 * Where the prompt stands: its middle a few rem under the screen's, over whatever stands at the screen's foot (full
 * class strings, so Tailwind sees them). The lengths are the text size's zoom's own, so what the page publishes in
 * window pixels is divided by --ui-zoom first.
 * - wide: 14.5 rem up at the least, over the HUD's row of chips and the captions there, but no higher than the middle,
 *   or, where that would lie under the chips (a short window at a large text size), 10.25 rem: just over them.
 * - small (a phone held upright, a tablet, a small window): over the HUD's chips at the foot (--hud-foot, Hud.tsx) and
 *   the touch buttons (--touch-top, TouchControls.tsx).
 * - between (a phone held sideways with the touch controls on screen): between the thumbs, over the chips at the foot.
 *   The stick's zone with its gaps is 12.5 rem of the unzoomed touch layer and the buttons end at --touch-left; the
 *   wider of the two is kept clear on both sides, so the prompt stays under the look.
 */
const PLACE = {
  wide: 'inset-x-5 bottom-[clamp(calc(50%_-_4.5rem),14.5rem,max(calc(50%_-_1.5rem),10.25rem))]',
  small: 'inset-x-3 bottom-[max(calc(50%_-_4.5rem),calc(calc(var(--hud-foot,0px)_/_var(--ui-zoom,1))_+_0.5rem),calc(calc(var(--touch-top,0px)_/_var(--ui-zoom,1))_+_0.5rem))]',
  between: 'inset-x-[max(calc(calc(12.5rem_/_var(--ui-zoom,1))_+_max(env(safe-area-inset-left,0px),env(safe-area-inset-right,0px))),calc(calc(var(--touch-left,12rem)_/_var(--ui-zoom,1))_+_0.5rem))] bottom-[max(calc(50%_-_4.5rem),calc(calc(var(--hud-foot,0px)_/_var(--ui-zoom,1))_+_0.5rem))]',
} as const

export function HomeUsePrompt({ use, host, family, overlay, nearCar, onUse }: {
  /** The piece at hand (snapshot.customer.use). */
  use: HomeUse
  /** What names the home the holographic table goes to (App's host). */
  host: Pick<UseHost, 'homeName' | 'owned' | 'onMap'>
  /** Control glyphs matching the input in use (snapshot.supplier.glyphs). */
  family: GlyphFamily
  /** The touch overlay is on screen (snapshot.supplier.touch): no key is shown. */
  overlay: boolean
  /** A car is in reach (snapshot.input.nearVehicle): the key is its door's. */
  nearCar: boolean
  /** Uses the piece this prompt shows: it is handed back, so a prompt a moment old never uses another. */
  onUse(use: HomeUse): void
}) {
  const small = useSyncExternalStore(SMALL.subscribe, SMALL.matches, SMALL.server)
  const short = useSyncExternalStore(SHORT.subscribe, SHORT.matches, SHORT.server)
  const { verb, piece } = promptOf(use, host)
  const key = overlay || family === 'touch' || nearCar ? '' : glyph('interact', family)
  // Sloane's chip is drawn over this layer, and at a large text size a small screen can have one place for the two. Where
  // they meet, her chip is tucked away while the prompt stands, as a conversation tucks it (index.css): hidden, not
  // covered, so the words can be read and a tap on them is theirs. Asked each time the prompt is drawn (every snapshot),
  // since either can move; a hidden chip keeps its box, so the answer never turns by itself.
  const button = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => {
    const mine = button.current?.getBoundingClientRect(), hers = document.querySelector('[data-concierge-pill]')?.getBoundingClientRect()
    if (!mine || !hers || mine.right <= hers.left || hers.right <= mine.left || mine.bottom <= hers.top || hers.bottom <= mine.top) return
    const root = document.documentElement
    root.setAttribute('data-use-over-chip', '')
    return () => root.removeAttribute('data-use-over-chip')
  })
  // Three lines at most: between the thumbs of a small phone at the largest text a long home's name would stand taller
  // than the screen. What is cut ends in dots, and the button's label still says all of it.
  return (
    <div className="ui-zoom pointer-events-none absolute inset-0 z-20 font-noir-text text-[13px] antialiased select-none">
      <div className={`absolute flex justify-center ${overlay && short ? PLACE.between : overlay || small ? PLACE.small : PLACE.wide}`}>
        <button type="button" onClick={() => onUse(use)} className="pointer-events-auto flex min-h-12 max-w-full cursor-pointer items-center gap-2 px-4 py-2 text-start focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-noir-crimson-tint rounded-noir-panel noir-glass" data-hint="use" data-use={use.kind}
          ref={button} aria-label={`${verb}: ${piece}`} aria-keyshortcuts={family === 'keyboard' && key ? key : undefined}>
          {key && <><GlyphKey glyph={key} kind={glyphKind('interact', family)} />{' '}</>}
          <span className="line-clamp-3 min-w-0"><span className="font-semibold">{verb}</span>{' '}<bdi className="text-noir-titanium-300">{piece}</bdi></span>
        </button>
      </div>
    </div>
  )
}
