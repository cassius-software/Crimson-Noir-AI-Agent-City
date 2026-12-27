// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is what the player sees of a conversation with the person near them (talk.ts). Two parts.
 * - TalkLabel: the small label over the head of the person offered or talked with, their name and line, the key that
 *   opens the conversation while they are only offered, and a mark for their turn once it is open (a ring while they
 *   listen, three dots while they think, three bars while they speak). React draws its words only when the
 *   conversation's snapshot changes; where it stands is written by the controller straight to its transform every
 *   frame, from the layer's size (a ResizeObserver) and the label's width (measured once per change of its words).
 *   The layer takes no pointer and clips at its edges. It carries the text size's zoom like every other overlay, so
 *   its size, the label's width and the transform are all in the zoom's own lengths and the label lands on the head.
 * - TalkPanel: the conversation itself, in places of its own beside Sloane's chip (PANEL_AT: her card's care for the
 *   touch buttons, the stick, the minimap and the first walk's card, never over her chip, and over the HUD's captions
 *   only where 11 rem is not left above them; where it must lie over the minimap or the microphone's pill, the
 *   microphone's badge stands in its head): the person's name, line, bearing and distance, a Done button, the
 *   transcript, the status line, and a plain text field. Enter sends (never while an input method is still composing); Esc clears the field and, empty, ends the
 *   conversation, from the field or from anywhere but another text field (talkField.ts). The field is focused when
 *   the controller asks and no other text field holds the keyboard, types nothing for the repeats of a key held as it
 *   took it, is blurred when the conversation closes, and the conversation closes as 'away' when the page is hidden.
 *   Each opening and each finished reply is told once to a screen reader through a polite status line. On a wide
 *   screen the panel stands above the HUD's captions where 11 rem is left over them.
 * There is no key grid here: any keyboard (a system's, a phone's, a virtual one) types into the plain field.
 * What breaks if it is removed? Nobody near shows a label, an open conversation has no panel, and there is nowhere
 * to type to the person or read what they said.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type FormEvent, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { isOpen } from '../04_Connect_Hardware/microphone.ts'
import type { SipocSnapshot } from '../05_Observe_Environment/telemetry.ts'
import { intentOf } from '../08_Swarm/talkLines.ts'
import { besideRoom, roomAcross, SHORT, SMALL, WIDE_COLUMN } from './Concierge.tsx'
import { glyph, glyphKind, type GlyphFamily } from './glyphs.ts'
import { GlyphKey } from './Hud.tsx'
import { talkMicSlotRef } from './talkMicSlot.ts'
import { HEARD_MAX } from './onboarding/heard.ts'
import { pageHand } from './padNav.ts'
import type { TalkController, TalkTurn, TalkUi } from './talk.ts'
import { escapeAction, FieldDraft, mayFocus, RepeatGate } from './talkField.ts'

/** The microphone as the HUD has it (snapshot.supplier.voice): open or not, and whether its words are read. */
export type TalkMic = Pick<NonNullable<SipocSnapshot['supplier']['voice']>, 'phase' | 'words'>

/** The conversation's snapshot, new only on its edges (talk.ts ui()). The controller's methods need their object. */
function useTalk(talk: TalkController): TalkUi {
  const subscribe = useCallback((fn: () => void) => talk.subscribe(fn), [talk])
  const snapshot = useCallback(() => talk.ui(), [talk])
  return useSyncExternalStore(subscribe, snapshot, snapshot)
}

/** The mark for the person's turn in the label (index.css draws it, still under reduced motion). */
function Mark({ turn }: { turn: TalkTurn }) {
  return <span data-talk-mark={turn} className="shrink-0">{turn === 'listening' ? <i /> : <><i /><i /><i /></>}</span>
}

/** The label over the head of the person offered or talked with. `family` names the key that opens it (none on touch or when left out). */
export function TalkLabel({ talk, family }: { talk: TalkController; family?: GlyphFamily }) {
  const ui = useTalk(talk)
  const label = useRef<HTMLDivElement | null>(null)
  const who = ui.state === 'off' ? null : ui.who
  // What the screen calls them (talk.ts TalkUi.shown): today's words, or with the town preview on their name and what they are doing now.
  const shown = who ? ui.shown : null
  // The pad hand the accessibility settings chose (padNav.ts): a left hand talks with the d-pad's up.
  const hand = pageHand()
  const key = ui.state === 'near' && family ? glyph('talk', family, hand) : ''
  const kind = key && family ? glyphKind('talk', family, hand) : 'key'
  // The layer's size in its own (zoomed) lengths: on a resize, on a change of the text size (written onto <html>'s
  // style by access.ts, which a full-screen layer's own box may not report), and only when it changed.
  const layer = useCallback((el: HTMLDivElement | null) => {
    if (!el) return
    let w = -1, h = -1
    const size = () => {
      if (el.offsetWidth === w && el.offsetHeight === h) return
      w = el.offsetWidth
      h = el.offsetHeight
      talk.setLayerSize(w, h)
    }
    size()
    const sized = typeof ResizeObserver === 'function' ? new ResizeObserver(size) : null
    sized?.observe(el)
    const zoomed = typeof MutationObserver === 'function' ? new MutationObserver(size) : null
    zoomed?.observe(document.documentElement, { attributes: true, attributeFilter: ['style'] })
    window.addEventListener('resize', size)
    return () => { sized?.disconnect(); zoomed?.disconnect(); window.removeEventListener('resize', size) }
  }, [talk])
  const attach = useCallback((el: HTMLDivElement | null) => {
    label.current = el
    talk.attachLabel(el)
    return () => {
      label.current = null
      talk.attachLabel(null)
    }
  }, [talk])
  // Measured once per change of what it says, never per frame.
  useLayoutEffect(() => {
    talk.setLabelWidth(label.current?.offsetWidth ?? 0)
  }, [talk, who, shown, ui.turn, key])
  return (
    <div ref={layer} className="ui-zoom pointer-events-none absolute inset-0 overflow-hidden" data-talk="layer">
      {/* The brand's ink, solid, in the glass's hairline (brand/tokens.css): it moves every frame, and a blur under it
          would be drawn again every frame. */}
      <div ref={attach} aria-hidden="true" data-talk="label" className="max-w-[16rem] rounded-noir-control border border-noir-divider bg-noir-ink/92 px-2.5 py-1 font-noir-text text-[13px] leading-tight whitespace-nowrap text-noir-titanium-100 shadow-[0_6px_20px_rgba(0,0,0,0.35)] antialiased select-none">
        {who && shown && (
          <div key={`${who.row}:${ui.serial}`} className="flex items-center gap-2 transition-opacity duration-150 ease-out starting:opacity-0 motion-reduce:transition-none">
            <div className="min-w-0">
              <bdi className="block truncate font-semibold">{shown.title}</bdi>
              <span className="block truncate text-[11px] text-noir-titanium-300">{shown.line}</span>
            </div>
            {key && <GlyphKey glyph={key} kind={kind} />}
            {ui.turn && <Mark turn={ui.turn} />}
          </div>
        )}
      </div>
    </div>
  )
}

export interface TalkPanelProps {
  talk: TalkController
  /** Control glyphs matching the input in use (snapshot.supplier.glyphs). */
  family: GlyphFamily
  /** The touch overlay is on screen (snapshot.supplier.touch); defaults to touch glyphs, as Sloane's card does. */
  overlay?: boolean
  /** Optional: night in the city. Not read: the glass is the same at noon and at midnight. */
  dark?: boolean
  /** The first walk's card is on screen: the wide column keeps left of it, as Sloane's does. */
  beside?: boolean
  /** The text size's zoom (access.ts scale / 100). */
  zoom?: number
  /** The microphone (snapshot.supplier.voice), for the line under the field. */
  voice?: TalkMic | null
}

/**
 * Where the panel stands (full class strings, so Tailwind sees them). Sloane's card replaces her chip, but this panel
 * stands beside it, and nothing may lie over her chip (its buttons are what the first walk asks the visitor to tap), so
 * the panel has places of its own, in the lengths of the text size's zoom like hers (every window pixel divided by
 * --ui-zoom first).
 * - Wide: a column like hers (Concierge.tsx WIDE_COLUMN) whose left edge clears her chip, which stands above the
 *   minimap up to 18 rem wide; it keeps 22 rem across where it can, centred in what is left up to 38 rem. A window
 *   under WIDE_CLEAR_REM across (at the zoom) has no such room: there the panel takes her column and her chip is
 *   tucked away. On a wide screen the card never runs past the screen's top: past that its transcript gives way.
 * - Upright (tall, and tallTouch over the touch buttons): under her chip (--chip-bottom, published while it stands
 *   under the minimap, as the first walk's compact card stands), down to the HUD's chips at the foot (--hud-foot) and
 *   the touch buttons and the stick's zone (--touch-top, --touch-stick-top).
 * - Sideways with the touch buttons (short): between the thumbs, clear of the stick's zone (12.5 rem of the touch layer,
 *   which is not zoomed) and of the buttons, narrowing down to 10 rem (the head, and a field with room for a few words
 *   beside Send) before it gives up the stick's inner edge; and left of the minimap's column too (its 7 rem and the
 *   frame's) where that still leaves 10 rem, so the minimap and the microphone's badge stay in view. No band there is
 *   clear of her chip and still tall enough to read a reply in, so her chip is tucked away while the conversation is
 *   open (TalkPanel's data-chip-tucked; it stays mounted, so a line said to her still reaches her) and comes back as it
 *   closes.
 * - A short window without them (shortRaised): centred and raised over the bottom-centre prompts, under her chip, and
 *   narrowing (down to 10 rem) to keep clear of the minimap's column on its right.
 * - Where the band under her chip is short of 11 rem (a large text size on a small phone, measured by PROBE_AT), her
 *   chip is tucked too and the panel stands under the minimap instead (the *Map places); where even that band is short
 *   of 11 rem, it takes the whole height (the *Tucked places), left of the minimap's column (its 7 rem and the frame's)
 *   where that still leaves 18 rem across, else over the HUD's header and minimap.
 *   The probes read the screen alone (never the HUD's chips at the foot, which come and go with the captions), so her
 *   chip never blinks during a conversation.
 * - The captions (--hud-foot): every compact place ends above the HUD's chips at the foot while 11 rem is left above
 *   them, and stands over them where it is not, so a caption never hides the panel's field. Where they stand at the
 *   frame's foot it drops to the foot at once (no caption cut through by its edge); above a phone's stick, beside the
 *   buttons, it goes down only as far as 11 rem needs.
 * Where a place lies over the minimap all the same (the whole height, or a phone held sideways at a large text size), the
 * microphone's badge stands in the panel's head (Conversation's mic slot), so its switch and light are never under it; so
 * does it for the HUD's pill where the wide column lies over that (a window under WIDE_CLEAR_REM across at the zoom, or
 * a sentence heard widening the pill under it), and there it stays until the panel goes or moves to another place, the
 * window changes size or the text size changes. Where the pill or the minimap changes size, or the panel's own lines or a
 * length it reads from <html> (the HUD's foot, her chip's) change its size or place, it moves in the paint that shows that
 * change (a window that changes size, or a text size that changes its zoom, asks afresh a frame later, once the new place
 * is drawn).
 * On a wide screen the captions stay at the foot and the card stands above them while 11 rem is left (WIDE_SPACER_TALK).
 * The panel is a column whose head (name and Done) and field (and Send) never give way: the transcript, the status and
 * microphone lines do, and only where even the head and field outrun the band does the panel scroll.
 */
const PANEL_AT = {
  wide: 'absolute top-[calc(50%+1rem)] bottom-[max(1.25rem,env(safe-area-inset-bottom))] left-[calc(max(1.25rem,env(safe-area-inset-left))_+_18.5rem)] right-[max(max(1.25rem,env(safe-area-inset-right)),min(calc(max(1.25rem,env(safe-area-inset-right))_+_15.25rem),calc(100%_-_max(1.25rem,env(safe-area-inset-left))_-_40.5rem)))] mx-auto flex w-auto max-w-[38rem] flex-col justify-end',
  wideBeside: 'absolute top-[calc(50%+1rem)] bottom-[max(1.25rem,env(safe-area-inset-bottom))] left-[calc(max(1.25rem,env(safe-area-inset-left))_+_18.5rem)] right-[calc(max(1.25rem,env(safe-area-inset-right))_+_20.75rem)] mx-auto flex w-auto max-w-[38rem] flex-col justify-end',
  tall: 'top-[max(calc(max(0.75rem,env(safe-area-inset-top))_+_7.5rem),calc(var(--chip-bottom,0px)_+_0.5rem))] right-[max(0.75rem,env(safe-area-inset-right))] left-[max(0.75rem,env(safe-area-inset-left))] mx-auto max-h-[calc(calc(calc(100dvh_-_var(--keys-height,0px))_/_var(--ui-zoom,1))_-_max(calc(max(0.75rem,env(safe-area-inset-top))_+_7.5rem),calc(var(--chip-bottom,0px)_+_0.5rem))_-_max(max(0.75rem,env(safe-area-inset-bottom)),calc(calc(calc(var(--hud-foot,0px)_/_var(--ui-zoom,1))_+_0.5rem)_-_clamp(0px,calc(calc(calc(calc(var(--hud-foot,0px)_/_var(--ui-zoom,1))_+_0.5rem)_+_11rem_+_max(calc(max(0.75rem,env(safe-area-inset-top))_+_7.5rem),calc(var(--chip-bottom,0px)_+_0.5rem))_-_calc(calc(100dvh_-_var(--keys-height,0px))_/_var(--ui-zoom,1)))_*_10000),100vh))))] max-w-[28rem] overflow-y-auto overscroll-contain',
  tallTouch: 'top-[max(calc(max(0.75rem,env(safe-area-inset-top))_+_7.5rem),calc(var(--chip-bottom,0px)_+_0.5rem))] right-[max(0.75rem,env(safe-area-inset-right))] left-[max(0.75rem,env(safe-area-inset-left))] mx-auto max-h-[calc(calc(calc(100dvh_-_var(--keys-height,0px))_/_var(--ui-zoom,1))_-_max(calc(max(0.75rem,env(safe-area-inset-top))_+_7.5rem),calc(var(--chip-bottom,0px)_+_0.5rem))_-_max(calc(max(calc(var(--touch-top,0.75rem)_/_var(--ui-zoom,1)),calc(var(--touch-stick-top,0px)_/_var(--ui-zoom,1)))_+_0.5rem),min(calc(calc(var(--hud-foot,0px)_/_var(--ui-zoom,1))_+_0.5rem),calc(calc(calc(100dvh_-_var(--keys-height,0px))_/_var(--ui-zoom,1))_-_max(calc(max(0.75rem,env(safe-area-inset-top))_+_7.5rem),calc(var(--chip-bottom,0px)_+_0.5rem))_-_11rem))))] max-w-[28rem] overflow-y-auto overscroll-contain',
  tallMap: 'top-[calc(max(0.75rem,env(safe-area-inset-top))_+_7.5rem)] right-[max(0.75rem,env(safe-area-inset-right))] left-[max(0.75rem,env(safe-area-inset-left))] mx-auto max-h-[calc(calc(calc(100dvh_-_var(--keys-height,0px))_/_var(--ui-zoom,1))_-_calc(max(0.75rem,env(safe-area-inset-top))_+_7.5rem)_-_max(max(0.75rem,env(safe-area-inset-bottom)),calc(calc(calc(var(--hud-foot,0px)_/_var(--ui-zoom,1))_+_0.5rem)_-_clamp(0px,calc(calc(calc(calc(var(--hud-foot,0px)_/_var(--ui-zoom,1))_+_0.5rem)_+_11rem_+_calc(max(0.75rem,env(safe-area-inset-top))_+_7.5rem)_-_calc(calc(100dvh_-_var(--keys-height,0px))_/_var(--ui-zoom,1)))_*_10000),100vh))))] max-w-[28rem] overflow-y-auto overscroll-contain',
  tallTouchMap: 'top-[calc(max(0.75rem,env(safe-area-inset-top))_+_7.5rem)] right-[max(0.75rem,env(safe-area-inset-right))] left-[max(0.75rem,env(safe-area-inset-left))] mx-auto max-h-[calc(calc(calc(100dvh_-_var(--keys-height,0px))_/_var(--ui-zoom,1))_-_calc(max(0.75rem,env(safe-area-inset-top))_+_7.5rem)_-_max(calc(max(calc(var(--touch-top,0.75rem)_/_var(--ui-zoom,1)),calc(var(--touch-stick-top,0px)_/_var(--ui-zoom,1)))_+_0.5rem),min(calc(calc(var(--hud-foot,0px)_/_var(--ui-zoom,1))_+_0.5rem),calc(calc(calc(100dvh_-_var(--keys-height,0px))_/_var(--ui-zoom,1))_-_calc(max(0.75rem,env(safe-area-inset-top))_+_7.5rem)_-_11rem))))] max-w-[28rem] overflow-y-auto overscroll-contain',
  tallTucked: 'top-[max(0.75rem,env(safe-area-inset-top))] right-[calc(max(0.75rem,env(safe-area-inset-right))_+_clamp(0px,calc(calc(100%_-_max(0.75rem,env(safe-area-inset-left))_-_calc(max(0.75rem,env(safe-area-inset-right))_+_7.5rem)_-_18rem)_*_10000),7.5rem))] left-[max(0.75rem,env(safe-area-inset-left))] mx-auto max-h-[calc(calc(calc(100dvh_-_var(--keys-height,0px))_/_var(--ui-zoom,1))_-_max(0.75rem,env(safe-area-inset-top))_-_max(max(0.75rem,env(safe-area-inset-bottom)),calc(calc(calc(var(--hud-foot,0px)_/_var(--ui-zoom,1))_+_0.5rem)_-_clamp(0px,calc(calc(calc(calc(var(--hud-foot,0px)_/_var(--ui-zoom,1))_+_0.5rem)_+_11rem_+_max(0.75rem,env(safe-area-inset-top))_-_calc(calc(100dvh_-_var(--keys-height,0px))_/_var(--ui-zoom,1)))_*_10000),100vh))))] max-w-[28rem] overflow-y-auto overscroll-contain',
  tallTouchTucked: 'top-[max(0.75rem,env(safe-area-inset-top))] right-[calc(max(0.75rem,env(safe-area-inset-right))_+_clamp(0px,calc(calc(100%_-_max(0.75rem,env(safe-area-inset-left))_-_calc(max(0.75rem,env(safe-area-inset-right))_+_7.5rem)_-_18rem)_*_10000),7.5rem))] left-[max(0.75rem,env(safe-area-inset-left))] mx-auto max-h-[calc(calc(calc(100dvh_-_var(--keys-height,0px))_/_var(--ui-zoom,1))_-_max(0.75rem,env(safe-area-inset-top))_-_max(calc(max(calc(var(--touch-top,0.75rem)_/_var(--ui-zoom,1)),calc(var(--touch-stick-top,0px)_/_var(--ui-zoom,1)))_+_0.5rem),min(calc(calc(var(--hud-foot,0px)_/_var(--ui-zoom,1))_+_0.5rem),calc(calc(calc(100dvh_-_var(--keys-height,0px))_/_var(--ui-zoom,1))_-_max(0.75rem,env(safe-area-inset-top))_-_11rem))))] max-w-[28rem] overflow-y-auto overscroll-contain',
  short: '[--talk-r:calc(calc(var(--touch-left,12rem)_/_var(--ui-zoom,1))_+_0.5rem_+_clamp(0px,calc(calc(100%_-_calc(env(safe-area-inset-left,0px)_+_calc(12.5rem_/_var(--ui-zoom,1)))_-_calc(max(0.75rem,env(safe-area-inset-right))_+_7.5rem)_-_10rem)_*_10000),calc(calc(max(0.75rem,env(safe-area-inset-right))_+_7.5rem)_-_calc(var(--touch-left,12rem)_/_var(--ui-zoom,1))_-_0.5rem)))] bottom-[max(max(0.75rem,env(safe-area-inset-bottom)),calc(calc(calc(var(--hud-foot,0px)_/_var(--ui-zoom,1))_+_0.5rem)_-_clamp(0px,calc(calc(calc(calc(var(--hud-foot,0px)_/_var(--ui-zoom,1))_+_0.5rem)_+_11rem_+_max(0.75rem,env(safe-area-inset-top))_-_calc(calc(100dvh_-_var(--keys-height,0px))_/_var(--ui-zoom,1)))_*_10000),100vh)))] left-[max(calc(env(safe-area-inset-left,0px)_+_0.75rem),min(calc(env(safe-area-inset-left,0px)_+_calc(12.5rem_/_var(--ui-zoom,1))),calc(100%_-_var(--talk-r)_-_10rem)))] right-(--talk-r) mx-auto max-h-[calc(calc(calc(100dvh_-_var(--keys-height,0px))_/_var(--ui-zoom,1))_-_max(max(0.75rem,env(safe-area-inset-bottom)),calc(calc(calc(var(--hud-foot,0px)_/_var(--ui-zoom,1))_+_0.5rem)_-_clamp(0px,calc(calc(calc(calc(var(--hud-foot,0px)_/_var(--ui-zoom,1))_+_0.5rem)_+_11rem_+_max(0.75rem,env(safe-area-inset-top))_-_calc(calc(100dvh_-_var(--keys-height,0px))_/_var(--ui-zoom,1)))_*_10000),100vh)))_-_max(0.75rem,env(safe-area-inset-top)))] max-w-[28rem] overflow-y-auto overscroll-contain',
  shortRaised: 'bottom-[max(max(0.75rem,env(safe-area-inset-bottom)),calc(max(calc(max(0.75rem,env(safe-area-inset-bottom))_+_4.5rem),calc(calc(var(--hud-foot,0px)_/_var(--ui-zoom,1))_+_0.5rem))_-_clamp(0px,calc(calc(max(calc(max(0.75rem,env(safe-area-inset-bottom))_+_4.5rem),calc(calc(var(--hud-foot,0px)_/_var(--ui-zoom,1))_+_0.5rem))_+_11rem_+_max(max(0.75rem,env(safe-area-inset-top)),calc(var(--chip-bottom,0px)_+_0.5rem))_-_calc(calc(100dvh_-_var(--keys-height,0px))_/_var(--ui-zoom,1)))_*_10000),100vh)))] left-1/2 max-h-[calc(calc(calc(100dvh_-_var(--keys-height,0px))_/_var(--ui-zoom,1))_-_max(max(0.75rem,env(safe-area-inset-bottom)),calc(max(calc(max(0.75rem,env(safe-area-inset-bottom))_+_4.5rem),calc(calc(var(--hud-foot,0px)_/_var(--ui-zoom,1))_+_0.5rem))_-_clamp(0px,calc(calc(max(calc(max(0.75rem,env(safe-area-inset-bottom))_+_4.5rem),calc(calc(var(--hud-foot,0px)_/_var(--ui-zoom,1))_+_0.5rem))_+_11rem_+_max(max(0.75rem,env(safe-area-inset-top)),calc(var(--chip-bottom,0px)_+_0.5rem))_-_calc(calc(100dvh_-_var(--keys-height,0px))_/_var(--ui-zoom,1)))_*_10000),100vh)))_-_max(max(0.75rem,env(safe-area-inset-top)),calc(var(--chip-bottom,0px)_+_0.5rem)))] w-[min(28rem,calc(100%_-_26rem_-_env(safe-area-inset-left,0px)_-_env(safe-area-inset-right,0px)))] min-w-[max(10rem,min(18rem,calc(100%_-_2_*_calc(max(0.75rem,env(safe-area-inset-right))_+_7.5rem))))] -translate-x-1/2 overflow-y-auto overscroll-contain',
  shortRaisedTucked: 'bottom-[max(max(0.75rem,env(safe-area-inset-bottom)),calc(max(calc(max(0.75rem,env(safe-area-inset-bottom))_+_4.5rem),calc(calc(var(--hud-foot,0px)_/_var(--ui-zoom,1))_+_0.5rem))_-_clamp(0px,calc(calc(max(calc(max(0.75rem,env(safe-area-inset-bottom))_+_4.5rem),calc(calc(var(--hud-foot,0px)_/_var(--ui-zoom,1))_+_0.5rem))_+_11rem_+_max(0.75rem,env(safe-area-inset-top))_-_calc(calc(100dvh_-_var(--keys-height,0px))_/_var(--ui-zoom,1)))_*_10000),100vh)))] left-1/2 max-h-[calc(calc(calc(100dvh_-_var(--keys-height,0px))_/_var(--ui-zoom,1))_-_max(max(0.75rem,env(safe-area-inset-bottom)),calc(max(calc(max(0.75rem,env(safe-area-inset-bottom))_+_4.5rem),calc(calc(var(--hud-foot,0px)_/_var(--ui-zoom,1))_+_0.5rem))_-_clamp(0px,calc(calc(max(calc(max(0.75rem,env(safe-area-inset-bottom))_+_4.5rem),calc(calc(var(--hud-foot,0px)_/_var(--ui-zoom,1))_+_0.5rem))_+_11rem_+_max(0.75rem,env(safe-area-inset-top))_-_calc(calc(100dvh_-_var(--keys-height,0px))_/_var(--ui-zoom,1)))_*_10000),100vh)))_-_max(0.75rem,env(safe-area-inset-top)))] w-[min(28rem,calc(100%_-_26rem_-_env(safe-area-inset-left,0px)_-_env(safe-area-inset-right,0px)))] min-w-[max(10rem,min(18rem,calc(100%_-_2_*_calc(max(0.75rem,env(safe-area-inset-right))_+_7.5rem))))] -translate-x-1/2 overflow-y-auto overscroll-contain',
} as const
/** The least window across, in rem of the zoom, for the wide column right of her chip: her chip's 19.75 rem, the
 *  column's 22 rem and the frame's 1.25 rem. */
const WIDE_CLEAR_REM = 43
/**
 * Under the card in a wide column, its spacer (Concierge.tsx WIDE_SPACER's, which clears the bottom-centre prompts: 8.5
 * rem, giving way down to 3.25 rem, or 5 rem in a window of at least 1,100 x 600), but standing 0.5 rem above the HUD's
 * captions (their top over the frame's foot, latched at its highest: Hud.tsx publishCaptions, --hud-captions-peak) while
 * 11 rem is left above them, so a conversation never hides them where it has room; where it has not, it gives way as
 * ever and the captions it then lies over step aside (data-talk-captions). The same step as the compact places'.
 */
const WIDE_SPACER_TALK = 'h-[max(8.5rem,calc(calc(var(--hud-captions-peak,0px)_/_var(--ui-zoom,1))_+_0.5rem))] min-h-[max(3.25rem,calc(calc(calc(var(--hud-captions-peak,0px)_/_var(--ui-zoom,1))_+_0.5rem)_-_clamp(0px,calc(calc(calc(calc(var(--hud-captions-peak,0px)_/_var(--ui-zoom,1))_+_0.5rem)_+_11rem_+_max(1.25rem,env(safe-area-inset-top))_+_max(1.25rem,env(safe-area-inset-bottom))_-_calc(calc(100dvh_-_var(--keys-height,0px))_/_var(--ui-zoom,1)))_*_10000),100vh)))] shrink [@media(min-width:1100px)_and_(min-height:600px)]:min-h-[max(5rem,calc(calc(calc(var(--hud-captions-peak,0px)_/_var(--ui-zoom,1))_+_0.5rem)_-_clamp(0px,calc(calc(calc(calc(var(--hud-captions-peak,0px)_/_var(--ui-zoom,1))_+_0.5rem)_+_11rem_+_max(1.25rem,env(safe-area-inset-top))_+_max(1.25rem,env(safe-area-inset-bottom))_-_calc(calc(100dvh_-_var(--keys-height,0px))_/_var(--ui-zoom,1)))_*_10000),100vh)))]'
/** The card in a wide column: its own height, but never past the screen's top (the frame's insets and the spacer's least
 *  height, WIDE_SPACER_TALK, off the viewport less the on-screen keys): past that its transcript gives way. */
const WIDE_CARD = 'shrink-0 max-h-[calc(calc(calc(100dvh_-_var(--keys-height,0px))_/_var(--ui-zoom,1))_-_max(1.25rem,env(safe-area-inset-top))_-_max(1.25rem,env(safe-area-inset-bottom))_-_max(3.25rem,calc(calc(calc(var(--hud-captions-peak,0px)_/_var(--ui-zoom,1))_+_0.5rem)_-_clamp(0px,calc(calc(calc(calc(var(--hud-captions-peak,0px)_/_var(--ui-zoom,1))_+_0.5rem)_+_11rem_+_max(1.25rem,env(safe-area-inset-top))_+_max(1.25rem,env(safe-area-inset-bottom))_-_calc(calc(100dvh_-_var(--keys-height,0px))_/_var(--ui-zoom,1)))_*_10000),100vh))))] overflow-y-auto overscroll-contain [@media(min-width:1100px)_and_(min-height:600px)]:max-h-[calc(calc(calc(100dvh_-_var(--keys-height,0px))_/_var(--ui-zoom,1))_-_max(1.25rem,env(safe-area-inset-top))_-_max(1.25rem,env(safe-area-inset-bottom))_-_max(5rem,calc(calc(calc(var(--hud-captions-peak,0px)_/_var(--ui-zoom,1))_+_0.5rem)_-_clamp(0px,calc(calc(calc(calc(var(--hud-captions-peak,0px)_/_var(--ui-zoom,1))_+_0.5rem)_+_11rem_+_max(1.25rem,env(safe-area-inset-top))_+_max(1.25rem,env(safe-area-inset-bottom))_-_calc(calc(100dvh_-_var(--keys-height,0px))_/_var(--ui-zoom,1)))_*_10000),100vh))))]'
/**
 * The band under her chip (the same top as the place, the touch buttons and the stick's zone or the screen's foot as its
 * foot) less 11 rem, the least that holds the panel's head, a few lines and its field, never below nothing: an element
 * whose height is 0 says the band is too short, at any zoom. Upright, the band under the minimap the same way (*Map).
 */
const PROBE_AT = {
  tall: 'h-[max(0px,calc(calc(calc(100dvh_-_var(--keys-height,0px))_/_var(--ui-zoom,1))_-_max(calc(max(0.75rem,env(safe-area-inset-top))_+_7.5rem),calc(var(--chip-bottom,0px)_+_0.5rem))_-_max(0.75rem,env(safe-area-inset-bottom))_-_11rem))]',
  tallTouch: 'h-[max(0px,calc(calc(calc(100dvh_-_var(--keys-height,0px))_/_var(--ui-zoom,1))_-_max(calc(max(0.75rem,env(safe-area-inset-top))_+_7.5rem),calc(var(--chip-bottom,0px)_+_0.5rem))_-_max(calc(var(--touch-top,0.75rem)_/_var(--ui-zoom,1)),calc(var(--touch-stick-top,0px)_/_var(--ui-zoom,1)))_-_0.5rem_-_11rem))]',
  tallMap: 'h-[max(0px,calc(calc(calc(100dvh_-_var(--keys-height,0px))_/_var(--ui-zoom,1))_-_calc(max(0.75rem,env(safe-area-inset-top))_+_7.5rem)_-_max(0.75rem,env(safe-area-inset-bottom))_-_11rem))]',
  tallTouchMap: 'h-[max(0px,calc(calc(calc(100dvh_-_var(--keys-height,0px))_/_var(--ui-zoom,1))_-_calc(max(0.75rem,env(safe-area-inset-top))_+_7.5rem)_-_max(calc(var(--touch-top,0.75rem)_/_var(--ui-zoom,1)),calc(var(--touch-stick-top,0px)_/_var(--ui-zoom,1)))_-_0.5rem_-_11rem))]',
  shortRaised: 'h-[max(0px,calc(calc(calc(100dvh_-_var(--keys-height,0px))_/_var(--ui-zoom,1))_-_calc(max(0.75rem,env(safe-area-inset-bottom))_+_4.5rem)_-_max(max(0.75rem,env(safe-area-inset-top)),calc(var(--chip-bottom,0px)_+_0.5rem))_-_11rem))]',
} as const

/**
 * The conversation panel, in a place of its own beside Sloane's chip (her card cannot be open meanwhile). Its root is
 * always there, so the polite status line exists before the first thing it tells.
 */
export function TalkPanel({ talk, family, overlay = family === 'touch', beside = false, zoom = 1, voice = null }: TalkPanelProps) {
  const ui = useTalk(talk)
  const small = useSyncExternalStore(SMALL.subscribe, SMALL.matches, SMALL.server)
  const room = besideRoom(zoom)
  const roomy = useSyncExternalStore(room.subscribe, room.matches, room.server)
  const across = roomAcross(WIDE_CLEAR_REM, zoom)
  const clear = useSyncExternalStore(across.subscribe, across.matches, across.server)
  const short = useSyncExternalStore(SHORT.subscribe, SHORT.matches, SHORT.server)
  const open = ui.state === 'open' && ui.who !== null
  // A hidden page closes the conversation: nobody stands talking to a tab in the background.
  useEffect(() => {
    const hidden = () => { if (document.visibilityState === 'hidden' && talk.ui().state === 'open') talk.end('away') }
    document.addEventListener('visibilitychange', hidden)
    return () => document.removeEventListener('visibilitychange', hidden)
  }, [talk])
  // The line reader warmed while the page is idle (warmLines), once a page.
  useEffect(() => warmLines(), [])
  // Concierge.tsx's rule for her card (no driving place: a conversation never stays open at the wheel).
  const compact = small || overlay
  const layout = !compact ? 'wide' : short ? 'short' : 'tall'
  const wide = layout === 'wide'
  // Whether the band under her chip is too short (PROBE_AT): from a probe whose height is 0 then, measured with no
  // conversation open too, so a conversation's first render already has its place. Mounted only while open, the probes
  // kept the last conversation's answer, and the next one was drawn once in that place (the whole height, after a
  // 200 % one), which put the microphone's badge in its head for good though it stood clear of the minimap.
  const [cramped, setCramped] = useState(false)
  const probeAt = layout === 'tall' ? (overlay ? PROBE_AT.tallTouch : PROBE_AT.tall) : layout === 'short' && !overlay ? PROBE_AT.shortRaised : null
  const probe = useCallback((el: HTMLDivElement | null) => {
    if (!el) return
    const read = () => setCramped(el.offsetHeight < 1)
    read()
    const sized = typeof ResizeObserver === 'function' ? new ResizeObserver(read) : null
    sized?.observe(el)
    return () => sized?.disconnect()
  }, [])
  // Upright, whether the band under the minimap is too short as well (PROBE_AT *Map): then the whole height.
  const [crampedMap, setCrampedMap] = useState(false)
  const mapAt = layout === 'tall' ? (overlay ? PROBE_AT.tallTouchMap : PROBE_AT.tallMap) : null
  const mapProbe = useCallback((el: HTMLDivElement | null) => {
    if (!el) return
    const read = () => setCrampedMap(el.offsetHeight < 1)
    read()
    const sized = typeof ResizeObserver === 'function' ? new ResizeObserver(read) : null
    sized?.observe(el)
    return () => sized?.disconnect()
  }, [])
  // Her chip is tucked away while the conversation stands where it would lie over it (index.css data-chip-tucked),
  // before the panel is painted, and comes back as it closes or the panel goes.
  const tucked = open && (wide ? !clear : (layout === 'short' && overlay) || cramped)
  useLayoutEffect(() => {
    if (!tucked) return
    const root = document.documentElement
    root.setAttribute('data-chip-tucked', '')
    return () => root.removeAttribute('data-chip-tucked')
  }, [tucked])
  // Upright: under her chip; her chip tucked, under the minimap; and where even that is short, the whole height.
  const place = layout === 'tall'
    ? (overlay
      ? (!tucked ? PANEL_AT.tallTouch : crampedMap ? PANEL_AT.tallTouchTucked : PANEL_AT.tallTouchMap)
      : (!tucked ? PANEL_AT.tall : crampedMap ? PANEL_AT.tallTucked : PANEL_AT.tallMap))
    : overlay ? PANEL_AT.short : tucked ? PANEL_AT.shortRaisedTucked : PANEL_AT.shortRaised
  const at = wide ? `relative ${WIDE_CARD}` : `absolute ${place}`
  const column = !clear ? WIDE_COLUMN : beside && roomy ? PANEL_AT.wideBeside : PANEL_AT.wide
  // `spot` names the place it stands in (the wide column, or the compact place): a new one asks afresh where the
  // microphone's switch belongs.
  const card = open && <Conversation talk={talk} ui={ui} family={family} at={at} spot={wide ? column : place} tight={!wide} compact={compact} voice={voice} />
  return (
    <div className="ui-zoom pointer-events-none absolute inset-0 z-[31] font-noir-text text-[13px] antialiased">
      <p className="sr-only" role="status" aria-live="polite" data-talk="said">{open && <span key={ui.saidId}>{ui.said}</span>}</p>
      {probeAt && <div ref={probe} aria-hidden className={`invisible absolute top-0 left-0 w-px ${probeAt}`} data-talk="probe" />}
      {mapAt && <div ref={mapProbe} aria-hidden className={`invisible absolute top-0 left-0 w-px ${mapAt}`} data-talk="probe-map" />}
      {card && (wide ? <div className={column}>{card}<div aria-hidden className={WIDE_SPACER_TALK} /></div> : card)}
    </div>
  )
}

/** Lines read through the line reader while the page is idle (warmLines): short, admitted, and no question. */
const WARM_LINES = ['hello there', 'ok, see you later'] as const
/** The longest an idle moment is waited for before a line is read all the same (a phone kept busy by the city). */
const WARM_WAIT_MS = 4000
/** Where the browser has no idle callback (Safari), how long after the layer mounts, and between the lines. */
const WARM_AFTER_MS = 2000
/** How many of WARM_LINES this page has read. */
let warmed = 0
/**
 * The line reader (talkLines.ts intentOf) compiles the goodbye rule's large patterns on its first read and tiers them up
 * on its second, tens of milliseconds on a desktop and more on a phone, which would otherwise land on the first line the
 * player sends. So WARM_LINES are read first, each in an idle moment of its own (or after a timer, where the browser has
 * no idle callback), once a page. The returned function cancels the line still to come (the layer unmounted), and the
 * next mount reads what is left.
 */
function warmLines(): () => void {
  let cancel = () => {}
  const next = () => {
    if (warmed >= WARM_LINES.length) return
    const read = () => {
      const line = WARM_LINES[warmed++]
      intentOf(line)
      next()
    }
    if (typeof requestIdleCallback === 'function') {
      const id = requestIdleCallback(read, { timeout: WARM_WAIT_MS })
      cancel = () => cancelIdleCallback(id)
    } else {
      const id = setTimeout(read, WARM_AFTER_MS)
      cancel = () => clearTimeout(id)
    }
  }
  next()
  return () => cancel()
}

/** The focus requests (TalkUi.focus) already handled, per controller, so a panel mounted on an opening sees its own. */
const HANDLED = new WeakMap<TalkController, number>()

/** The line under the field: speak, turn the microphone on, or type. */
function micLine(voice: TalkMic | null, family: GlyphFamily): string {
  if (!voice) return ''
  if (isOpen(voice.phase)) return voice.words ? 'Or just say it.' : 'No words are heard here yet: type.'
  if (voice.phase === 'opening') return 'The microphone is opening. Or type.'
  if (voice.phase === 'blocked') return 'Microphone blocked: type here.'
  if (voice.phase === 'error' || voice.phase === 'unavailable') return 'No microphone here: type.'
  return family === 'touch' ? 'Microphone off: the Menu turns it on, or type.' : `Microphone off: ${glyph('mic', family)} turns it on, or type.`
}

/** The open panel. Mounted for each conversation, so its field starts empty every time. */
function Conversation({ talk, ui, family, at, spot, tight, compact, voice }: {
  talk: TalkController; ui: TalkUi; family: GlyphFamily; at: string; spot: string; tight: boolean; compact: boolean; voice: TalkMic | null
}) {
  const [draft, setDraft] = useState('')
  // The field's text as the controller hears it, kept at once (talkField.ts): a blur inside the send handler reads it.
  const [keep] = useState(() => new FieldDraft(talk))
  // The repeats of a key held as the field took the keyboard type nothing (talkField.ts).
  const [gate] = useState(() => new RepeatGate())
  const panel = useRef<HTMLElement | null>(null)
  const field = useRef<HTMLInputElement | null>(null)
  const list = useRef<HTMLOListElement | null>(null)
  // A focus request is honoured unless another text field holds the keyboard (talkField.ts mayFocus): the page, the
  // canvas, a focused button and this panel all give it up.
  useLayoutEffect(() => {
    if (ui.focus === (HANDLED.get(talk) ?? 0)) return
    HANDLED.set(talk, ui.focus)
    if (!mayFocus(document.activeElement, (el) => panel.current?.contains(el) === true)) return
    gate.focused()
    field.current?.focus({ preventScroll: true })
  }, [talk, ui.focus, gate])
  // Esc that reaches the page from anywhere but a text field finishes, a draft cleared first (talkField.ts
  // escapeAction): after a sent line the field has let go, and the Done button's Esc still holds. The field's own Esc
  // is handled and stopped there, so it is never seen twice. A draft cleared here is heard with the field's real focus
  // (FieldDraft.clear): the field is not where this Esc came from, and an empty field nobody is in leaves the
  // conversation free to close for being idle.
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      const act = escapeAction(e, keep.text)
      if (act === null) return
      e.preventDefault()
      if (act === 'end') talk.end('done')
      else {
        setDraft('')
        keep.clear(document.activeElement === field.current)
      }
    }
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [talk, keep])
  // As the conversation closes, before the panel goes, a focus inside it is let go (the city's keys work again).
  useEffect(() => talk.subscribe(() => {
    if (talk.ui().state === 'open') return
    const a = document.activeElement
    if (a instanceof HTMLElement && panel.current?.contains(a)) a.blur()
  }), [talk])
  // Whether it lies over the microphone's switch: on a compact screen the HUD's minimap, whose corner holds its badge (the
  // whole height upright, or held sideways at a large text size); on a wide one, or with the HUD hidden, its pill (a
  // window too narrow for the panel beside her chip, at a large text size, centres it over the HUD's left column). And
  // whether it lies over a line of the HUD's captions: at the foot of a compact screen where 11 rem is not left above
  // them, or a wide screen's strip where the panel cannot stand above it. No box moves when the badge leaves the
  // minimap's corner or the pill and the captions are hidden, so no answer flips back on that. An overlap still there
  // once the panel has come to rest (two frames on, its entrance over) holds until the panel goes or moves to another
  // place (`spot`, a window that changes size, or a text size that changes its zoom): the pill widens with each sentence
  // heard and narrows as its words go, and the switch hopped between the HUD's pill and the panel's head with every
  // sentence. Anything sooner is followed as it is, never held: a box read before React drew the place it stands in (a
  // window turned, read at its resize) lies where the panel never rests, and held, it kept the switch in the head of a
  // panel clear of the minimap.
  // The answer is written straight onto <html> (data-talk-mic, data-talk-captions), never through React, so wherever it
  // is asked it shows in the next paint: index.css hides the pill and the words beside the badge, the badge's own classes
  // (Hud.tsx MicBadge) swap its corner for the panel's head, and the captions step aside, all by visibility or inside the
  // head, so no box anyone measures changes size. React drawing it at once from a ResizeObserver also drew every
  // update waiting then, the HUD's newest snapshot among them: on an iPhone page upright at 200 % text a conversation's
  // opening took the Talk chip off the HUD's foot inside that callback, the panel grew as its foot went, and the browser
  // reported a ResizeObserver loop (its notifications undelivered) on every opening.
  // Its asks: as it opens or stands anew; after each of its renders (a line, the status, and the HUD's snapshot, which
  // draws the pill's words in the same commit as this panel); as the minimap or the pill changes size by itself (their
  // ResizeObserver); as <html>'s style changes (the HUD's published foot and captions, her chip's foot, the touch
  // layer's edges, the on-screen keys, the text size: every length that places the panel); at the end of its entrance;
  // and a frame after the window changes size. Never the panel's own ResizeObserver: the HUD publishes its foot from an
  // observer of its own, and a panel that changed size with it (a caption coming at the foot of an upright phone at 200 %)
  // was a box observed shallower than the one that moved it, its notification left undelivered (a loop, reported).
  const ask = useRef<(() => void) | null>(null)
  useLayoutEffect(() => {
    const el = panel.current
    if (!el) return
    const meets = (a: DOMRect, b: DOMRect) => b.width > 0 && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
    const sized = typeof ResizeObserver === 'function' ? new ResizeObserver(() => check()) : null
    let held = false
    let settling = 0
    let turned = 0
    const root = document.documentElement
    let zoom = root.style.getPropertyValue('--ui-zoom')
    const check = (rested = false) => {
      const a = el.getBoundingClientRect()
      const mics = document.querySelectorAll('[data-hud="minimap"], [data-mic-pill]')
      // Asked again as one of them changes size, too: the pill widens with its words (a sentence heard, as one talks).
      for (const m of mics) sized?.observe(m)
      const over = Array.from(mics, (e) => e.getBoundingClientRect()).some((m) => meets(a, m))
      if (over && rested && !el.getAnimations?.().length) held = true
      else if (over && !held && !settling) settling = requestAnimationFrame(() => { settling = requestAnimationFrame(() => { settling = 0; check(true) }) })
      root.toggleAttribute('data-talk-mic', held || over)
      root.toggleAttribute('data-talk-captions', Array.from(document.querySelectorAll('[data-hud="foot"] [data-hint="captions"] > *, [data-hud="captions"] [data-hint="captions"] > *'), (line) => line.getBoundingClientRect()).some((line) => meets(a, line)))
    }
    ask.current = () => check()
    check()
    // A window that changes size asks afresh, its hold let go, once React has drawn the place it has there (the next
    // frame).
    const anew = () => {
      held = false
      cancelAnimationFrame(turned)
      turned = requestAnimationFrame(() => check())
    }
    // A change of the HUD's published edges (written onto <html>'s style, a wide strip's among them) asks again, and a
    // change of the text size (its zoom, written there by access.ts) asks afresh like a window that changes size: held
    // sideways on a phone the panel keeps its place's name at any text size, and at 200 % it lay over the minimap, so the
    // switch stayed in the head of a panel the Menu's Text size had moved clear of it at 100 %.
    const restyled = typeof MutationObserver === 'function' ? new MutationObserver(() => {
      const now = root.style.getPropertyValue('--ui-zoom')
      if (now === zoom) {
        check()
        return
      }
      zoom = now
      anew()
    }) : null
    restyled?.observe(root, { attributes: true, attributeFilter: ['style'] })
    // And where its entrance comes to rest.
    const ended = () => check()
    el.addEventListener('transitionend', ended)
    window.addEventListener('resize', anew)
    return () => {
      ask.current = null
      sized?.disconnect()
      restyled?.disconnect()
      el.removeEventListener('transitionend', ended)
      window.removeEventListener('resize', anew)
      cancelAnimationFrame(settling)
      cancelAnimationFrame(turned)
      root.removeAttribute('data-talk-mic')
      root.removeAttribute('data-talk-captions')
    }
  }, [spot])
  // After each render, before its paint.
  useLayoutEffect(() => {
    ask.current?.()
  })
  // The newest line in view.
  useLayoutEffect(() => {
    const el = list.current
    if (el) el.scrollTop = el.scrollHeight
  }, [ui.lines])
  const who = ui.who, shown = ui.shown
  if (!who || !shown) return null
  const type = (text: string) => {
    setDraft(text)
    keep.type(text)
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (talk.send(keep.text) === 'empty') return
    setDraft('')
    // On a keyboard the field lets go after a line, so W A S D walk again. The field is empty before it lets go, and
    // the controller hears it empty after (FieldDraft.sent), so the line just sent never stands as a draft.
    keep.sent(() => { if (family === 'keyboard') field.current?.blur() }, () => document.activeElement === field.current)
  }
  const onKey = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (!gate.pass(e.repeat)) {
      e.preventDefault()
      return
    }
    if (e.nativeEvent.isComposing || e.keyCode === 229) {
      if (e.key === 'Enter') e.preventDefault()
      return
    }
    if (e.key !== 'Escape') return
    e.preventDefault()
    e.stopPropagation()
    if (keep.text) type('')
    else talk.end('done')
  }
  const where = talk.hud()
  const far = where && Number.isFinite(where.metres) ? where : null
  // The pad's talk button ends it too: the d-pad's up for a left hand (padNav.ts pageHand).
  const hand = pageHand()
  const done = family === 'touch' ? '' : family === 'keyboard' ? 'Esc' : glyph('talk', family, hand)
  // The panel is a card of the brand's glass (brand/tokens.css noir-glass-card), as Sloane's is, the same at noon and at
  // midnight: the dimmest titanium the glass carries for what is said aside, the glass's own field, its one filled
  // crimson button to send, and the brand's one curve on the way in.
  const muted = 'text-noir-titanium-300'
  const enter = 'transition-[opacity,translate] duration-[250ms] ease-noir starting:translate-y-2 starting:opacity-0 motion-reduce:transition-none'
  const hint = micLine(voice, family)
  return (
    <section
      ref={panel}
      data-talk="panel"
      data-turn={ui.turn ?? undefined}
      aria-label={`Conversation with ${shown.title}`}
      className={`noir-glass-card pointer-events-auto ${at} flex flex-col rounded-noir-panel ${tight ? 'px-4 py-3' : 'px-5 py-4'} ${enter}`}
    >
      <div className="flex shrink-0 items-start gap-2 leading-tight">
        <div className="min-w-0 flex-1">
          <bdi className="block truncate text-[14px] font-semibold tracking-tight">
            {shown.title}
            {/* The town preview's bridge to the number captions and the console use; nothing is drawn without it. The
                space is for a screen reader and a copy; on screen it adds its width to the margin. */}
            {shown.number && ' '}
            {shown.number && <span className={`ms-1.5 text-[11px] font-normal tracking-normal ${muted}`} data-talk="number">{shown.number}</span>}
          </bdi>
          {/* Never cut short: what it ends with says plainly that whoever speaks here is software. */}
          <span className={`block text-[11px] leading-snug ${muted}`}>
            {shown.line}
            {far && <> · <span aria-hidden>{far.arrow} </span>{far.metres} m<span className="sr-only"> {far.word}</span></>}
            {' · '}<span data-talk="software">software character</span>
          </span>
        </div>
        {/* The microphone's badge, shown while the panel lies over the minimap or the pill (Hud.tsx MicBadge): no box of
            its own, and a badge that never makes the head taller (the name's two lines are), so the panel keeps its size. */}
        <span ref={talkMicSlotRef} className="contents" data-talk="mic-slot" />
        <button type="button" onClick={() => talk.end('done')} className={`noir-control relative flex shrink-0 items-center gap-1.5 rounded-full py-1 text-[12px] font-medium after:absolute after:-inset-2 after:content-[''] ${done ? 'pr-1 pl-3' : 'px-3'}`} data-talk="done">
          Done{done && <GlyphKey glyph={done} kind={family === 'keyboard' ? 'key' : glyphKind('talk', family, hand)} />}
        </button>
      </div>
      <ol ref={list} aria-live="off" className={`${tight ? 'mt-2' : 'mt-3'} flex max-h-[8.5rem] min-h-0 shrink flex-col gap-1 overflow-y-auto overscroll-contain text-[13px] leading-snug`} data-talk="transcript">
        {ui.lines.map((l) => (
          <li key={l.id} data-who={l.who} className={l.live ? 'opacity-80' : undefined}>
            <span className={`font-semibold ${muted}`}>{l.who === 'you' ? 'You' : <bdi>{shown.speaker}</bdi>}: </span>
            <bdi>{l.text}</bdi>
          </li>
        ))}
      </ol>
      {ui.status && <p className={`mt-1 min-h-0 shrink-[4] overflow-hidden text-[11px] leading-snug ${muted}`} data-talk="status">{ui.status}</p>}
      <form onSubmit={submit} className="mt-2 flex shrink-0 items-center gap-2">
        <input type="text"
          ref={field}
          value={draft}
          onChange={(e) => type(e.currentTarget.value)}
          onKeyDown={onKey}
          onFocus={() => keep.focus()}
          onBlur={() => keep.blur()}
          enterKeyHint="send"
          autoComplete="off"
          autoCapitalize="sentences"
          spellCheck
          maxLength={HEARD_MAX}
          dir="auto"
          aria-label={`Say to ${shown.speaker}`}
          placeholder={family === 'keyboard' ? 'Say something · Enter to send' : 'Say something'}
          className={`noir-field min-w-0 flex-1 px-3 py-2 ${compact ? 'text-[16px]' : 'text-[14px]'}`}
        />
        <button type="submit" disabled={!draft.trim()} className="noir-button-primary shrink-0 px-3.5 py-2">Send</button>
      </form>
      {hint && <p className={`mt-1.5 min-h-0 shrink-[8] overflow-hidden text-[11px] leading-snug ${muted}`} data-talk="mic">{hint}</p>}
    </section>
  )
}
