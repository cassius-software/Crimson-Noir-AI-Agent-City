// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the one line the web copy shows before its first download by itself of Sloane's
 * model (09_Cognition/modelConsent.ts askLine: the model, its size, that it comes from this site and is kept in this
 * browser, and that its later updates come too until a Stop), with two buttons, Not now and Get it. It runs nothing
 * itself: it tells the host (App.tsx), which answers the page's own start (siteAuto.ts createSiteAuto) through the
 * question (modelConsent.ts createAsk). It does not hold up the city: the root lets the pointer through, it takes no
 * focus, no key and no pad of the game's (a pad answers from its menu, where App.tsx puts the two answers while the
 * line shows), and Tab, a tap, a click and switch scanning reach its buttons. A click on a button leaves the keyboard
 * where it was (Sloane's name question keeps it), a press on the line is not a step away from her card
 * (Concierge.tsx), and an answer from the keyboard hands it back to where it was before it came to the line. It
 * stands at the top, clear of an iPhone's notch, under the touch Menu's sheet and every card that must be answered
 * first, and publishes its foot (--ask-bottom; index.css works out --ask-floor, --frame-top and --under-map from it)
 * so that what would stand under its glass stands below it where the screen has room: the HUD's frame on a phone held
 * upright (Hud.tsx), Sloane's chip and cards, the conversation's panel, the first walk's card, and the toasts on a
 * wide screen; where it has not (a large text size on a small phone, a short window) it lies over the HUD's top or
 * her chip until it is answered. Held sideways it keeps left of the minimap. App.tsx shows it only while Sloane's
 * chip could show (the city standing, the console, a shop, a home and the garage closed).
 * What breaks if it is removed? The web copy's start would wait for an answer nobody can give, so Sloane's model
 * would come only from the button on her card.
 */
import { useEffect, useId, useLayoutEffect, useRef, useState, type FocusEvent, type JSX, type MouseEvent } from 'react'
import { GET_IT, NOT_NOW } from '../09_Cognition/modelConsent.ts'

/** The line's name for assistive technology (the region's label). */
export const ASK_LABEL = 'Sloane’s model'
/** The line's root, for the cards that read a press outside them as a step away (Concierge.tsx): this one is not. */
export const ASK_ROOT = '[data-model-ask]'
/** The line's foot in the window's pixels, published while it shows, for what stands under it at the top. */
export const ASK_BOTTOM = '--ask-bottom'

const BUTTON = 'min-h-11 pointer-coarse:min-h-[var(--noir-hit)] text-sm focus:outline-2 focus:outline-offset-2 focus:outline-noir-crimson-tint'
/**
 * Clear of an iPhone's notch and island, and of the screen's rounded corners (the page is viewport-fit=cover). On a
 * short screen (a phone held sideways, a low window: the HUD's compact layout keeps its frame there) it also keeps
 * left of the minimap's column at the top right (7 rem under a 0.75 rem frame), where the microphone's badge takes
 * taps; it stands over the header and readout, which take none. Upright, the HUD's frame starts under it instead
 * where the screen has room (Hud.tsx FRAME_UPRIGHT, index.css --frame-top); where it has not, the line lies over the
 * minimap and its badge until it is answered.
 */
const SAFE_SIDES = 'pt-[max(12px,env(safe-area-inset-top))] pl-[max(12px,env(safe-area-inset-left))] pr-[max(12px,env(safe-area-inset-right))] [@media(max-height:499px)]:pr-[calc(max(0.75rem,env(safe-area-inset-right))_+_7.5rem)]'

/**
 * The line while it asks: `line` is the question's words (askLine), `shown` whether it may stand on screen now
 * (App.tsx: where Sloane's chip could), `onAnswer` gets true for Get it and false for Not now. Not now comes first,
 * as Refuse does on the action card; both buttons are dead after the first press. Kept in the page, hidden, while it
 * may not show, so its words go to a screen reader's live region once, the first time it shows, and not at each
 * return.
 */
export function ModelAskBar({ line, shown, onAnswer }: { line: string; shown: boolean; onAnswer(yes: boolean): void }): JSX.Element {
  const label = useId()
  const [answered, setAnswered] = useState(false)
  const [told, setTold] = useState(false)
  const section = useRef<HTMLElement>(null)
  /** Where the keyboard was before it came to the line (Tab, switch scanning), to go back there once answered. */
  const before = useRef<HTMLElement | null>(null)
  // The live region is in the page before its words: filled once it first shows (the frame after, so the empty region
  // is drawn first), it is a change a reader announces.
  useEffect(() => {
    if (!shown || told) return
    const frame = requestAnimationFrame(() => setTold(true))
    return () => cancelAnimationFrame(frame)
  }, [shown, told])
  // Its foot, while it shows: the HUD's frame held upright, Sloane's chip and cards, the conversation's panel, the
  // first walk's card and the wide toasts stand below it where they have room (index.css --ask-floor and the two read
  // from it; Hud.tsx, Concierge.tsx, TalkLayer.tsx, onboarding/FirstWalk.tsx).
  // Measured again when its box changes, when the window does, and when the text size does (access.ts writes it onto
  // <html>'s style, which neither of the others reports while the line keeps its own size).
  useLayoutEffect(() => {
    const el = section.current
    if (!shown || !el) return
    const root = document.documentElement.style
    const publish = (): void => {
      const foot = `${Math.round(el.getBoundingClientRect().bottom)}px`
      if (root.getPropertyValue(ASK_BOTTOM) !== foot) root.setProperty(ASK_BOTTOM, foot)
    }
    publish()
    const watch = typeof ResizeObserver === 'function' ? new ResizeObserver(publish) : null
    watch?.observe(el)
    let zoom = root.getPropertyValue('--ui-zoom')
    const zoomed = typeof MutationObserver === 'function' ? new MutationObserver(() => {
      const now = root.getPropertyValue('--ui-zoom')
      if (now === zoom) return
      zoom = now
      publish()
    }) : null
    zoomed?.observe(document.documentElement, { attributes: true, attributeFilter: ['style'] })
    window.addEventListener('resize', publish)
    return () => {
      watch?.disconnect()
      zoomed?.disconnect()
      window.removeEventListener('resize', publish)
      root.removeProperty(ASK_BOTTOM)
    }
  }, [shown])
  const answer = (yes: boolean): void => {
    if (answered) return
    setAnswered(true)
    // The line goes once answered: the keyboard goes back to where it was, not to the page's body.
    if (section.current?.contains(document.activeElement)) {
      const to = before.current
      if (to?.isConnected) to.focus({ preventScroll: true })
      else (document.activeElement as HTMLElement | null)?.blur()
    }
    onAnswer(yes)
  }
  const cameFrom = (e: FocusEvent<HTMLElement>): void => {
    const from = e.relatedTarget
    if (from instanceof HTMLElement && !e.currentTarget.contains(from)) before.current = from
  }
  /** A press of the mouse (or a tap's) on a button takes no focus: the keyboard stays where it was. */
  const keepFocus = (e: MouseEvent): void => { e.preventDefault() }
  return (
    <div
      className={`ui-zoom pointer-events-none absolute inset-x-0 top-0 z-[1055] ${shown ? 'flex' : 'hidden'} items-start justify-center ${SAFE_SIDES} font-noir-text text-sm`}
      data-model-ask
      data-shown={shown || undefined}
    >
      <section
        ref={section}
        role="region"
        aria-labelledby={label}
        onFocus={cameFrom}
        className="pointer-events-auto flex w-full max-w-xl flex-wrap items-center gap-x-4 gap-y-2 noir-glass-card rounded-noir-panel px-4 py-3"
      >
        <h2 id={label} className="sr-only">{ASK_LABEL}</h2>
        <p className="min-w-0 flex-[1_1_16rem] leading-snug text-white" aria-hidden="true">{line}</p>
        <p className="sr-only" aria-live="polite" data-ask-told>{told ? line : ''}</p>
        {/* At a large text size on a narrow phone the two wrap inside the glass rather than run past its edge. */}
        <div className="ml-auto flex min-w-0 flex-wrap justify-end gap-2">
          <button type="button" disabled={answered} onMouseDown={keepFocus} onClick={() => answer(false)} className={`${BUTTON} noir-button`} data-action="model-not-now">{NOT_NOW}</button>
          <button type="button" disabled={answered} onMouseDown={keepFocus} onClick={() => answer(true)} className={`${BUTTON} noir-button-primary`} data-action="model-get">{GET_IT}</button>
        </div>
      </section>
    </div>
  )
}
