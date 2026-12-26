// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It draws "The city now": the three tiles Sloane shows in place of Sloane's card when the
 * visitor taps that button (the town preview, `?town=1`; Concierge.tsx mounts this for its 'show' view, and
 * onboarding/cityNow.ts holds every word, figure and time). The tiles stand on a crimson line with Sloane's mark at
 * its start and the one line beside it. They come forward one at a time on the real clock (the others dim, the one
 * forward takes a crimson edge) and clear by themselves; a touch or a click clears them sooner.
 * This layer has a rule of its own, apart from the card's (which never covers the centre of view): it stands only on
 * the visitor's own tap, for a bounded time, and may cover the city and the thumb controls for that time. Its root
 * takes no pointer; only the box does. A touch in the box puts the tiles out of sight when the finger lifts, and
 * the box outlasts them by a moment, unseen and still taking touches, however they went (that lift, a click, or
 * their time being up): the click that ends the tap, a second tap, and a touch that began while they stood and
 * reaches the page late on a slow phone all find the box, not the control under it. It keeps hold of a finger that
 * came down in that moment until it lifts, to a limit; a press that begins after the moment is a new one, and the
 * box keeps nothing for it; after a lift the moment is longer by as much as the page was late with that lift, so
 * a slow phone's second tap is still met (onboarding/cityNow.ts: keptPress, lateBy, afterLift, boxStays). A touch in the tiles' first
 * moment clears nothing, on the box or off it: it is the second tap of a visitor who saw no answer to the first.
 * After that a press outside the box, by a finger or a mouse, clears at once (the card's own window listener leaves
 * this view to the one here).
 * A tile that does not fit is left out whole, never cut, the last first. The box is measured when it opens, when the
 * window changes size and when its place changes (a phone turned), with no observer. Nothing here throws.
 * What breaks if it is removed? The button on Sloane's card has nothing to open.
 */
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from 'react'
import { CITY_SHOW, CITY_WORDS, afterLift, boxStays, keptPress, lateBy, liftMoment, stepAt, untilNextStep, type CityShow, type CityTile } from './onboarding/cityNow.ts'

/** Where the box stands, by the layout of Sloane's card. tall, a phone held upright: from the card's own top (under
 *  the top bar, the minimap and the first walk's strip) to the foot of the screen, edge to edge, so nothing under it
 *  can be touched. short, a phone held sideways: its own height at the foot, in the middle. wide, a desktop: its own
 *  height in the middle of the screen. beside, a desktop while the first walk's card stands on its right: the same
 *  height, centred between the minimap's clearance and that card (Concierge.tsx WIDE_BESIDE's own two sides), so the
 *  walk's card never lies over a tile. A band under the top bar instead of the full screen is one more entry here. */
const BOX_AT = {
  tall: 'top-[calc(max(0.75rem,env(safe-area-inset-top))+7.5rem)] bottom-0 left-0 right-0 pb-[max(0.75rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))]',
  short: 'bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-1/2 max-h-[calc(100%_-_max(0.75rem,env(safe-area-inset-bottom))_-_max(0.75rem,env(safe-area-inset-top)))] w-[min(40rem,calc(100%_-_1.5rem_-_env(safe-area-inset-left,0px)_-_env(safe-area-inset-right,0px)))] -translate-x-1/2',
  wide: 'top-1/2 left-1/2 max-h-[calc(100%_-_2.5rem)] w-[min(40rem,calc(100%_-_2.5rem))] -translate-x-1/2 -translate-y-1/2',
  beside: 'top-1/2 right-[calc(max(1.25rem,env(safe-area-inset-right))_+_20.75rem)] left-[15.25rem] mx-auto max-h-[calc(100%_-_2.5rem)] w-auto max-w-[40rem] -translate-y-1/2',
} as const

export type TilesPlace = keyof typeof BOX_AT

export interface CityTilesProps {
  /** What to draw: read once at the tap (onboarding/cityNow.ts cityShow) and never changed while shown. */
  show: CityShow
  /** Where the box stands: the layout of Sloane's card, or `beside` while the first walk's card stands on a desktop. */
  place: TilesPlace
  /** Whether the visitor is on a touch screen: which words say how to clear. */
  touch: boolean
  /** Sloane's mark as the card draws it, for the start of the crimson line. */
  mark: ReactNode
  /** The box, for the card's own "a touch outside puts it away" rule (Concierge.tsx cardRef). */
  boxRef: RefObject<HTMLElement | null>
  /** Clear the tiles: back to Sloane's chip. */
  onClear(): void
}

function Tile({ tile, forward, dim }: { tile: CityTile; forward: boolean; dim: boolean }) {
  return (
    <div
      data-tile={tile.kind}
      data-state={tile.state}
      data-forward={forward ? '' : undefined}
      className={`noir-glass min-w-0 rounded-noir-panel px-3 py-2.5 ${tile.kind === 'bars' ? 'col-span-full @lg:col-span-1' : ''} ${forward ? 'outline-2 -outline-offset-2 outline-noir-crimson' : ''}`}
    >
      <div className={dim ? 'opacity-60' : undefined}>
        <div className="noir-label">{tile.title}</div>
        {tile.state === 'empty' ? (
          <div className="mt-1 text-[13px] leading-snug text-noir-titanium-300">{CITY_WORDS.empty}</div>
        ) : tile.kind === 'bars' ? (
          <div className="mt-1.5 grid grid-cols-[auto_minmax(1.5rem,1fr)_auto] items-center gap-x-2 gap-y-1.5">
            {tile.bars.map((b) => (
              <div key={b.kind} className="contents" data-bar={b.kind}>
                <span className="text-[12px] leading-tight whitespace-nowrap">{b.label}</span>
                {b.counted ? (
                  <>
                    <span className="h-1.5 overflow-hidden rounded-full bg-noir-control" aria-hidden="true">
                      <span className="block h-full rounded-full bg-noir-titanium-100" style={{ width: `${b.width}%` }} />
                    </span>
                    <span className="text-end text-[13px] leading-tight font-semibold tabular-nums">{b.value}</span>
                  </>
                ) : (
                  <span className="col-span-2 text-end text-[12px] leading-tight text-noir-titanium-300">{CITY_WORDS.uncounted}</span>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="mt-0.5 text-2xl leading-tight font-semibold tracking-tight tabular-nums">{tile.value}</div>
        )}
      </div>
    </div>
  )
}

export function CityTiles({ show, place, touch, mark, boxRef, onClear }: CityTilesProps) {
  // The newest onClear, for the timers and the window's listener (the card hands a new function each render).
  const clearRef = useRef(onClear)
  useEffect(() => { clearRef.current = onClear }, [onClear])

  // Leaving: the tiles go out of sight at once and the box stays, unseen, to take what is still on its way. It goes
  // once its moment is over (`until`: `end` on the real clock, moved on by each lift of a finger it kept) and no finger it kept
  // is still down, or CITY_SHOW.heldMs after the tiles went whatever is down (cityNow.ts boxStays). All of it on the
  // real clock, looked at again a few times a second while a finger is down.
  const [gone, setGone] = useState(false)
  const goneRef = useRef(false)
  const held = useRef(new Set<number>())
  const until = useRef(0)
  const tail = useRef(0)
  useEffect(() => () => window.clearTimeout(tail.current), [])
  const leave = useCallback((end: number) => {
    if (goneRef.current) return
    goneRef.current = true
    setGone(true)
    // The reader's place goes back to the page before the box is hidden from it.
    if (document.activeElement === boxRef.current) boxRef.current?.blur()
    const went = performance.now()
    until.current = end
    const wait = () => {
      const now = performance.now()
      if (boxStays(now, went, until.current, held.current.size)) {
        tail.current = window.setTimeout(wait, held.current.size > 0 ? 100 : Math.max(1, Math.ceil(until.current - now)))
        return
      }
      clearRef.current()
    }
    tail.current = window.setTimeout(wait, Math.max(1, Math.ceil(end - went)))
  }, [boxRef])

  // The schedule, on the real clock: one timer to the next change, re-read from the clock each time, so a page held
  // up (a slow frame, a tab in the background) is late by that much and never by more.
  const [elapsed, setElapsed] = useState(0)
  useEffect(() => {
    const from = performance.now()
    let id = 0
    const tick = () => {
      const ms = performance.now() - from
      if (stepAt(ms).done) { leave(performance.now() + CITY_SHOW.catchMs); return }
      setElapsed(ms)
      id = window.setTimeout(tick, untilNextStep(ms))
    }
    id = window.setTimeout(tick, untilNextStep(0))
    return () => window.clearTimeout(id)
  }, [leave])

  // When the tiles stood, by the clock an event's own time is read on: a touch older than openMs after it is the
  // tap that opened them, or an impatient second one, and clears nothing. The reader lands on the box, which is named
  // and described by her line; nothing scrolls and no keyboard rises for it.
  const openedAt = useRef(0)
  useLayoutEffect(() => {
    openedAt.current = performance.now()
    boxRef.current?.focus({ preventScroll: true })
  }, [boxRef])
  const early = (e: Event): boolean => e.timeStamp < openedAt.current + CITY_SHOW.openMs
  // The box's moment after a lift (or a click with none) handled now: longer by as much as the page was late with it.
  const moment = (e: Event): number => { const now = performance.now(); return liftMoment(now, lateBy(now, e.timeStamp)) }

  // How many of the tiles fit, in order: null until measured (all drawn and clipped, measured before the first paint).
  // Measured again when the window changes size, and when the place changes: a turned phone's new place arrives
  // after its resize has been handled.
  const areaRef = useRef<HTMLDivElement>(null)
  const [fit, setFit] = useState<number | null>(null)
  const [placed, setPlaced] = useState(place)
  if (place !== placed) {
    setPlaced(place)
    setFit(null)
  }
  useLayoutEffect(() => {
    if (fit !== null) return
    const area = areaRef.current
    if (!area) return
    let n = 0
    for (const el of Array.from(area.children)) {
      if (!(el instanceof HTMLElement) || el.offsetTop + el.offsetHeight > area.clientHeight + 1) break
      n++
    }
    setFit(n)
  }, [fit])
  useEffect(() => {
    const again = () => setFit(null)
    window.addEventListener('resize', again)
    return () => window.removeEventListener('resize', again)
  }, [])

  // A press outside the box, by a finger or a mouse, clears at once and goes on to what it was aimed at: all but one
  // in the first moment, which is the second tap of the two that opened them (Concierge.tsx leaves this view's
  // presses to this listener).
  useEffect(() => {
    const onPointer = (e: PointerEvent) => {
      if (!(e.target instanceof Node) || boxRef.current?.contains(e.target) || early(e)) return
      clearRef.current()
    }
    window.addEventListener('pointerdown', onPointer, true)
    return () => window.removeEventListener('pointerdown', onPointer, true)
  }, [boxRef])

  // The press is only noted (and kept, so a mouse dragged off the box still lifts here): nothing goes on a press.
  // One that begins after the unseen box's moment is taken and not kept: the box does not wait for its lift.
  const down = (e: ReactPointerEvent<HTMLElement>) => {
    if (goneRef.current && !keptPress(e.nativeEvent.timeStamp, until.current)) return
    held.current.add(e.pointerId)
    try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* a pointer already gone keeps nothing */ }
  }
  // The lift puts the tiles out of sight, and the box waits a moment for the click that may follow and for a second
  // tap. The lift of a finger the unseen box kept moves that moment on; one it did not keep moves nothing.
  const up = (e: ReactPointerEvent<HTMLElement>) => {
    const kept = held.current.delete(e.pointerId)
    if (goneRef.current) { if (kept) until.current = afterLift(performance.now(), lateBy(performance.now(), e.nativeEvent.timeStamp), until.current) }
    else if (!early(e.nativeEvent)) leave(moment(e.nativeEvent))
  }
  // A finger the browser took away with no lift (its capture lost) is no longer down.
  const lost = (e: ReactPointerEvent<HTMLElement>) => { held.current.delete(e.pointerId) }
  // A click with no lift before it (a screen reader's double tap) puts the tiles out of sight as a lift does; one in
  // the first moment clears nothing. The click of a tap comes after its lift and changes nothing more.
  const click = (e: { nativeEvent: Event }) => {
    if (!goneRef.current && !early(e.nativeEvent)) leave(moment(e.nativeEvent))
  }

  const lineId = useId()
  const shown = show.tiles.filter((_, i) => fit === null || i < fit)
  const step = stepAt(elapsed)
  const forward = shown.find((t) => t.kind === step.forward && t.state === 'ready')?.kind ?? null
  return (
    <div className="ui-zoom pointer-events-none absolute inset-0 z-30 font-noir-text text-[13px] antialiased">
      <section
        ref={boxRef}
        aria-label={CITY_WORDS.button}
        aria-describedby={lineId}
        aria-hidden={gone || undefined}
        tabIndex={-1}
        data-city-tiles={place}
        data-forward={forward ?? undefined}
        data-gone={gone ? '' : undefined}
        className={`@container pointer-events-auto absolute flex touch-none flex-col outline-none select-none ${BOX_AT[place]} ${gone ? 'opacity-0' : ''}`}
        onClick={click}
        onPointerDown={down}
        onPointerUp={up}
        onPointerCancel={up}
        onLostPointerCapture={lost}
      >
        <div ref={areaRef} className={`relative mx-auto grid min-h-0 w-full shrink grid-cols-1 content-start gap-2 overflow-hidden @[17rem]:grid-cols-2 @lg:grid-cols-[1fr_1fr_1.5fr] ${place === 'tall' ? 'max-w-[28rem]' : ''}`} data-tiles={shown.length}>
          {shown.map((t) => <Tile key={t.kind} tile={t} forward={t.kind === forward} dim={forward !== null && t.kind !== forward} />)}
        </div>
        <div className={`noir-glass mx-auto w-full shrink-0 overflow-hidden rounded-noir-panel ${shown.length > 0 ? 'mt-2' : ''} ${place === 'tall' ? 'max-w-[28rem]' : ''}`} data-city-line>
          <div className="noir-rule" />
          <div className="flex gap-2 px-3 py-2.5">
            {mark}
            <p id={lineId} className="min-w-0 flex-1 text-start text-[13px] leading-snug">
              {show.line}{' '}
              <span className="text-[11px] text-noir-titanium-300">{touch ? CITY_WORDS.clearTouch : CITY_WORDS.clearKeys}</span>
            </p>
          </div>
        </div>
      </section>
    </div>
  )
}
