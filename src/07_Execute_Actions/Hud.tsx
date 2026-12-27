// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the Customer-facing output: an enterprise-grade HUD layered over the
 * canvas with pointer-events: none (so every click and mouse movement still reaches the head rig) —
 * panels of black glass with a crimson-lit edge, the brand mark and the visitor's name, a rotating radar
 * minimap, a speedometer with the posted limit, live signal state, quality tier and Ring-0 kernel
 * counters, the unified namespace's topic count (namespace.ts; the console reads the topics), the cinema camera's frame rate, shutter and ND beside the input rate, notifications, a REC chip
 * while the .agv recorder runs, the operator's pings (a ring on the minimap per ping and, for the newest, a
 * chip over the world with its distance), and glyph-aware control hints (the enter-vehicle prompt and, until
 * the player is under way, a small capture-and-controls chip) that switch silently to a controller's glyphs.
 * While someone is close enough to talk to (talk.ts, through the snapshot's supplier.talk), a Talk chip with their
 * name and the key stands with the shop's and a home's chips; a tap or a click opens the conversation with them.
 * The operator's progression chip shows the level, XP, credits, hero points and the round's pips, what a fresh success
 * was and paid, and one soft ring for it (none under reduced motion); its words come finished in the snapshot.
 * Onboarding is zero-click: there is no title card; the Concierge (Concierge.tsx) greets the player.
 * On phones and touch devices (or any small window) it switches to a compact layout that keeps the
 * bottom corners free for the touch controls: stick bottom-left, buttons bottom-right. A phone held in
 * landscape is short, so there the panels spread across the top and the speedometer goes bottom-centre.
 * Held upright it is one panel beside the minimap (the brand, the place and the clock, with the frame rate, the
 * signals and the quality tier on its last line: the First Law's count and the input rate are the console's there),
 * the first walk's strip under it, and the captions and the shop's or a home's chip above the stick, left of the
 * buttons, where no thumb covers them. The layer stands over the touch layer, so its few buttons (those chips, the
 * microphone's badge) take their taps; its panels take none and let every touch through to the stick and the look.
 * What is read at a glance and not needed all the time rests with the quiet screen (idleFade.ts): each such panel
 * carries data-fade with its group on its own glass (status, map or speed), never on a wrapper, and index.css fades
 * it. What applies now carries none and never rests: a prompt, a chip that is pressed, a toast, the captions, REC, an
 * open microphone's light, a fresh progress cue.
 * What breaks if it is removed? The player loses location, time, speed, signals and control hints.
 */
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { isOpen, phaseWord, pillLabel, pillWord, type MicMeter } from '../04_Connect_Hardware/microphone.ts'
import { CITY, CITY_SIZE, LAKE, districtOfLot } from '../01_Initialize_World/city.ts'
import { drawRooms, workplaces, type Workplace } from '../01_Initialize_World/interiors.ts'
import { drawShops, shops, type Shop } from '../01_Initialize_World/storefronts.ts'
import { DEED_BASE, drawHomes, type Home } from '../01_Initialize_World/properties.ts'
import { TRAFFIC } from '../02_Define_The_Rules/civic.ts'
import type { HudPing, HudProgress, Light, SipocSnapshot } from '../05_Observe_Environment/telemetry.ts'
import { BRAND } from '../brand.ts'
import { MonolithLogo } from '../MonolithLogo.tsx'
import { controlHints, glyph, glyphKind, spokenGlyph, type ControlAction, type GlyphKind } from './glyphs.ts'
import { nextFootPeak, type FootPeak } from './footPeak.ts'
import { noHeaderPress, ownHeaderClick } from './headerPress.ts'
import { noTalkMicSlot, talkMicSlot, talkMicSubscribe } from './talkMicSlot.ts'
import { pageHand } from './padNav.ts'
import { credits, itemById } from './storeCatalog.ts'
import { holdWalkSlot } from './walkSlot.ts'

/** A traffic signal's light, literally: the palette's go, amber and crimson. */
const LIGHT_COLOR: Record<Light, string> = { green: 'bg-noir-go', amber: 'bg-noir-amber', red: 'bg-noir-crimson' }
/** A ping's colour by what it asks, on the minimap and the chip (the palette's go, white, amber and titanium-300; its
 *  word is on the chip too). Never crimson: that is the first walk's marker and the player's own arrow. */
const PING_COLOR: Record<HudPing['kind'], string> = { go: '#3fcf8e', look: '#ffffff', gather: '#d89a2a', wait: '#a8aab0' }
/** The first walk's marker (snapshot.output.beacon), in the brand's crimson. */
const BEACON_COLOR = '#e8203a'
/** The minimap shows about 95 m each way; a marker farther off is drawn at this radius, on the side it lies. */
const BEACON_EDGE_M = 86
const PING_WORD: Record<HudPing['kind'], string> = { go: 'go there', look: 'look there', gather: 'gather there', wait: 'wait there' }
const LIMIT_KMH = Math.round(TRAFFIC.speedLimit * 3.6)

/** Panels sit inside this frame: a fixed gap from the edges, or the safe-area inset where that is larger. */
const FRAME_WIDE =
  'absolute top-[max(1.25rem,env(safe-area-inset-top))] right-[max(1.25rem,env(safe-area-inset-right))] ' +
  'bottom-[max(1.25rem,env(safe-area-inset-bottom))] left-[max(1.25rem,env(safe-area-inset-left))]'
const FRAME_COMPACT =
  'absolute top-[max(0.75rem,env(safe-area-inset-top))] right-[max(0.75rem,env(safe-area-inset-right))] ' +
  'bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-[max(0.75rem,env(safe-area-inset-left))]'

/** Where the compact layout's panels end, for Sloane's chip (Concierge.tsx), which keeps clear of them:
 *  --hud-bottom is the height from the screen's top to the foot of the panels and the status chips under them
 *  (and of the toast, upright at the wheel), --hud-row-bottom to the foot of the header and readout
 *  alone, and --hud-right the width from the screen's left edge to the right edge of the header and readout's
 *  last line (a landscape phone sets them side by side, wrapping when narrow). Upright on foot the toasts make
 *  room for the chip instead: while it stands under the minimap it publishes its own foot as --chip-bottom, and
 *  they start below it. A ref callback, so it runs when the panels mount and cleans up when they go. */
function publishPanels(el: HTMLDivElement | null) {
  if (!el) return
  const root = document.documentElement.style
  const publish = () => {
    root.setProperty('--hud-bottom', `${Math.round(el.getBoundingClientRect().bottom)}px`)
    // Read afresh each time: on a short screen a toast swaps in for the readout (and is watched from then on).
    const row = Array.from(el.querySelector('[data-hud-row]')?.children ?? [])
    for (const p of row) watch?.observe(p)
    const rects = row.map((p) => p.getBoundingClientRect())
    const foot = Math.max(0, ...rects.map((r) => r.bottom))
    const right = Math.max(0, ...rects.filter((r) => r.bottom > foot - 1).map((r) => r.right))
    root.setProperty('--hud-row-bottom', `${Math.round(foot)}px`)
    root.setProperty('--hud-right', `${Math.round(right)}px`)
  }
  const watch = typeof ResizeObserver === 'function' ? new ResizeObserver(publish) : null
  publish()
  watch?.observe(el)
  window.addEventListener('resize', publish)
  return () => {
    watch?.disconnect()
    window.removeEventListener('resize', publish)
    root.removeProperty('--hud-bottom')
    root.removeProperty('--hud-row-bottom')
    root.removeProperty('--hud-right')
  }
}

/** Where the compact layout's chips at the foot stand (the captions, the shop's chip, a home's, the speedometer of a
 *  phone held sideways at the wheel; with the HUD hidden, the captions alone). FOOT_CENTRE is the foot of the screen,
 *  between the thumbs: a small window, a tablet, a phone held sideways. FOOT_LIFTED is a phone held upright, where the
 *  stick and the buttons leave no room between them (a 360 px screen keeps 68 px there, and the captions lay under the
 *  stick and Run): the stack stands above the stick's zone and left of the buttons instead, from the frame's left edge
 *  to 0.5 rem short of the buttons' left edge (--touch-left) and 0.5 rem above the zone's top (--touch-stick-top; both
 *  window pixels from TouchControls.tsx, divided by the text size's zoom, the frame's own insets taken off). */
const FOOT_CENTRE = 'absolute bottom-0 left-1/2 flex max-w-full -translate-x-1/2 flex-col items-center gap-2'
/** A phone held sideways, on foot: the stack between the thumbs, from the stick's zone (12.5 rem of the unzoomed touch
 *  layer with its gaps) to 0.5 rem short of the buttons' left edge, so a shop's or a home's chip (a button, over the
 *  touch layer) wraps inside that gap rather than reach over the stick or Ping and take their touches. */
const FOOT_BETWEEN = 'absolute bottom-0 left-[calc(calc(12.5rem_/_var(--ui-zoom,1))_+_env(safe-area-inset-left,0px)_-_max(0.75rem,env(safe-area-inset-left)))] right-[calc(calc(var(--touch-left,12rem)_/_var(--ui-zoom,1))_+_0.5rem_-_max(0.75rem,env(safe-area-inset-right)))] flex flex-col items-center gap-2'
const FOOT_LIFTED = 'absolute left-0 right-[calc(calc(var(--touch-left,7rem)_/_var(--ui-zoom,1))_+_0.5rem_-_max(0.75rem,env(safe-area-inset-right)))] bottom-[calc(calc(var(--touch-stick-top,12rem)_/_var(--ui-zoom,1))_+_0.5rem_-_max(0.75rem,env(safe-area-inset-bottom)))] flex flex-col items-start gap-2'

/** Where the compact layout's chips at the foot begin, for the first walk's card (onboarding/FirstWalk.tsx),
 *  which stands above them between a sideways phone's thumbs: --hud-foot is the height from the screen's foot to the
 *  top of the stack, in window pixels. A ref callback on the stack, so it is published while the stack is on screen and
 *  taken away when it goes (React runs the old stack's cleanup before the new one's ref when H swaps them). */
let footPeak: FootPeak | null = null
/** Lets the latch go when the window changes size, before any stack republishes (installed once, ahead of theirs). */
let footSized = false
function sizeOf(): string { return `${window.innerWidth}x${window.innerHeight}` }
/** The latch's key: the window's size, and whether the stack is the lifted one (a phone held upright). A rotation's
 *  resize is measured while the old layout still stands, so a lifted stack's height must never be latched for the
 *  centred one (or the other way): the two are latched apart, and the stack's element is a new one when it switches. */
function footKey(el: HTMLElement): string { return `${sizeOf()}${el.hasAttribute('data-lifted') ? ' lifted' : ''}` }
/** Also --hud-foot-peak (footPeak.ts): the highest foot since the window took its size, which the first walk's band
 *  reads to choose its place, so captions coming and going cannot flip it. */
function publishFoot(el: HTMLDivElement | null) {
  if (!el) return
  const root = document.documentElement.style
  if (!footSized) {
    footSized = true
    window.addEventListener('resize', () => {
      if (footPeak?.size.split(' ')[0] === sizeOf()) return
      footPeak = null
      root.removeProperty('--hud-foot-peak')
    })
  }
  const publish = () => {
    const foot = Math.round(window.innerHeight - el.getBoundingClientRect().top)
    root.setProperty('--hud-foot', `${foot}px`)
    const next = nextFootPeak(footPeak, footKey(el), foot)
    if (next !== footPeak) root.setProperty('--hud-foot-peak', `${next.peak}px`)
    footPeak = next
  }
  const watch = typeof ResizeObserver === 'function' ? new ResizeObserver(publish) : null
  publish()
  watch?.observe(el)
  window.addEventListener('resize', publish)
  return () => {
    watch?.disconnect()
    window.removeEventListener('resize', publish)
    root.removeProperty('--hud-foot')
  }
}

/** The wide layout's caption strip while a conversation is open: its top over the frame's foot in window pixels, as it
 *  stands (--hud-captions) and the highest since the window took its size, the text size its zoom and the captions
 *  their size (--hud-captions-peak, latched like the compact foot), which the conversation's panel stands above while
 *  11 rem is left over it (TalkLayer.tsx): read live, the panel would jump with every sound that comes and goes. Asked
 *  again as the strip grows or shrinks, moves (a chip in the row under it comes or goes) or the window changes size. */
let captionsPeak: FootPeak | null = null
/** Lets the captions' latch go when the window changes size, the text size its zoom or the captions their size, with a
 *  conversation open or not (installed once, ahead of any strip's own): a peak measured at another size would place the
 *  next conversation's panel too high over empty space, and it would drop to its real place as the first caption came
 *  (huge captions latched 392 px at 1920 x 1080 and 150 %, and with that peak kept for normal ones the next
 *  conversation opened at 403..646 px, where a fresh latch opens it at 603..846). */
let captionsSized = false
/** The captions' size in px (Hud's captionPx, set by captionsSize): the latch's key holds it too. */
let captionsPx = 13
function captionsKey(root: CSSStyleDeclaration): string { return `${sizeOf()} ${root.getPropertyValue('--ui-zoom') || '1'} ${captionsPx}` }
function captionsLetGo(): void {
  const root = document.documentElement.style
  if (captionsPeak === null || captionsPeak.size === captionsKey(root)) return
  captionsPeak = null
  root.removeProperty('--hud-captions-peak')
}
/** A new caption size (the Hud's layout effect on captionPx, before the strip is measured at it): the latch lets go. */
function captionsSize(px: number): void {
  captionsPx = px
  captionsLetGo()
}
function publishCaptions(el: HTMLDivElement | null) {
  if (!el) return
  const root = document.documentElement.style
  if (!captionsSized) {
    captionsSized = true
    window.addEventListener('resize', captionsLetGo)
    // The text size is written onto <html>'s style (access.ts applyAccess), which no resize reports.
    if (typeof MutationObserver === 'function') new MutationObserver(captionsLetGo).observe(document.documentElement, { attributes: true, attributeFilter: ['style'] })
  }
  const publish = () => {
    const frame = el.offsetParent?.getBoundingClientRect()
    if (!frame) return
    const top = Math.round(frame.bottom - el.getBoundingClientRect().top)
    root.setProperty('--hud-captions', `${top}px`)
    const next = nextFootPeak(captionsPeak, captionsKey(root), top)
    if (next !== captionsPeak) root.setProperty('--hud-captions-peak', `${next.peak}px`)
    captionsPeak = next
  }
  publish()
  const sized = typeof ResizeObserver === 'function' ? new ResizeObserver(publish) : null
  sized?.observe(el)
  const moved = typeof MutationObserver === 'function' ? new MutationObserver(publish) : null
  moved?.observe(el, { attributes: true, attributeFilter: ['class'] })
  window.addEventListener('resize', publish)
  return () => {
    sized?.disconnect()
    moved?.disconnect()
    window.removeEventListener('resize', publish)
    root.removeProperty('--hud-captions')
  }
}

/** The capture chip steps aside once the player has covered this much ground: by then they know the controls
 *  (and Sloane's chip lists them all). */
const HINT_UNTIL_METRES = 30
/** The chip's second line: what the Concierge's three tips and the in-context prompt do not cover. */
const CHIP_FOOT: ReadonlySet<ControlAction> = new Set(['run', 'clock', 'console', 'hud'])
const CHIP_DRIVE: ReadonlySet<ControlAction> = new Set(['handbrake', 'reset', 'console', 'hud'])

/** A media query as a stable external store for useSyncExternalStore (one MediaQueryList, created lazily). */
function mediaStore(query: string) {
  let list: MediaQueryList | null = null
  const media = () => (list ??= window.matchMedia(query))
  return {
    subscribe(onChange: () => void) {
      const m = media()
      m.addEventListener('change', onChange)
      return () => m.removeEventListener('change', onChange)
    },
    matches: () => media().matches,
    server: () => false,
  }
}
/** Phone-sized viewport in either orientation; SHORT is a phone held in landscape. Concierge.tsx uses the
 *  same two queries. */
const SMALL = mediaStore('(max-width: 639px), (max-height: 499px)')
const SHORT = mediaStore('(max-height: 499px)')
/** A phone's width (SMALL's own): held upright, the stick and the buttons leave no room between them at the foot. */
const NARROW = mediaStore('(max-width: 639px)')
/** The system asks for reduced motion: the progress chip's ring after a success stays still (its words still show). */
const CALM = mediaStore('(prefers-reduced-motion: reduce)')
/** Room for the capture chip's key row: one line between the minimap and the speed panel, and height left
 *  for the Concierge card above it. Smaller windows get the one-line chip (Sloane's list has every key). */
const ROOMY = { ...mediaStore('(min-width: 1100px) and (min-height: 600px)'), server: () => true }

/** How long a recruitment's last outcome ("Python: step onto the sidewalk first: …") stays on a compact screen: it is
 *  news, not state, and a phone has no room to keep it (the console's `recruit` still has it). */
const NOTE_MS = 8000
/** True for `ms` after a piece of news first shows: `news` is its ordinal (0 is no news). Its time runs from when it
 *  first showed, whatever comes between (the line being state for a while), and the same ordinal coming back is not
 *  fresh again. */
function useFresh(news: number, ms: number): boolean {
  const [over, setOver] = useState(0)
  const timer = useRef<{ news: number; id: number } | null>(null)
  useEffect(() => {
    if (news === 0 || timer.current?.news === news) return
    if (timer.current) window.clearTimeout(timer.current.id)
    const id = window.setTimeout(() => setOver(news), ms)
    timer.current = { news, id }
  }, [news, ms])
  useEffect(() => () => {
    if (timer.current) window.clearTimeout(timer.current.id)
    timer.current = null
  }, [])
  return news !== 0 && news !== over
}

export function Hud({ s, adapter, visible, terminalOpen = false, mapLayer = null, mic = null, onMic, highContrast = false, captionPx = 13, onBrowse, homes = null, onHome, onTalkChip, onProgress, onGarage }: {
  s: SipocSnapshot | null
  adapter: string
  visible: boolean
  /** The Ring-0 terminal owns the keyboard (and has released pointer lock): hold back the capture hint. */
  terminalOpen?: boolean
  /** A region's minimap layer (engine.mapLayer): drawn instead of the procedural city's grid. */
  mapLayer?: MapLayer | null
  /** The microphone's meter (04_Connect_Hardware/microphone.ts), read at frame rate while the pill shows the device open; null without one. */
  mic?: MicMeter | null
  /** The pill's press: open the microphone, or mute it (the same switch as V, the right stick's click and the touch Menu). */
  onMic?: () => void
  /** High contrast in force (07_Execute_Actions/access.ts highContrast; index.css flattens the panels): the meter draws white. */
  highContrast?: boolean
  /** The caption strip's font size, CSS px (access.ts CAPTION_PX). */
  captionPx?: number
  /** Open the catalogue of the shop the avatar stands in (the chip's tap; E and B go through the engine). */
  onBrowse?: (index: number) => void
  /** The world's homes (engine.homes), for the procedural city's minimap; a region's map layer draws its own. */
  homes?: readonly Home[] | null
  /** Open the doorstep card of the room the avatar stands in, by its room (a hall's property index, or a sky floor's 7 or 8; the chip's tap; E and B go through the engine). */
  onHome?: (home: number) => void
  /** Talk to the person the Talk chip names, by the serial of the proposal it showed (talk.ts press('tap', serial), so a
   *  chip drawn for one person never opens another; T and the pad's button go through the engine). */
  onTalkChip?: (serial: number) => void
  /** Open the progress card (ProgressCard.tsx): the chip's click on a wide screen, a tap on a phone's header. */
  onProgress?: () => void
  /** Open the Garage card for the car at the wheel (the chip's tap; B goes through the engine). */
  onGarage?: () => void
}) {
  const small = useSyncExternalStore(SMALL.subscribe, SMALL.matches, SMALL.server)
  const short = useSyncExternalStore(SHORT.subscribe, SHORT.matches, SHORT.server)
  const roomy = useSyncExternalStore(ROOMY.subscribe, ROOMY.matches, ROOMY.server)
  const narrow = useSyncExternalStore(NARROW.subscribe, NARROW.matches, NARROW.server)
  const noteFresh = useFresh(s?.supplier.recruiting?.news ?? 0, NOTE_MS)
  // The pointer on the compact header's button, for the rule that tells its own click from a waking tap's (headerPress.ts).
  const headerPress = useRef(noHeaderPress())
  const endHeaderPress = (e: { timeStamp: number }) => { headerPress.current.endAt = e.timeStamp }
  // The captions' size is part of their latch's key (publishCaptions): a new one lets it go, before the strip is
  // measured at that size.
  useLayoutEffect(() => captionsSize(captionPx), [captionPx])
  if (!s) return null
  const c = s.customer
  const touch = s.supplier.touch
  const family = s.supplier.glyphs
  const compact = touch || small
  /** Compact and not short: a phone held upright, a tablet, a small tall window. One panel beside the minimap. */
  const upright = compact && !short
  /** A phone held upright with the touch controls on screen: the chips at the foot stand above the stick (FOOT_LIFTED). */
  const lifted = touch && narrow && !short
  // The glass is the same at noon and at midnight (brand/tokens.css .noir-glass): black, with the city blurred behind.
  // `dark` is kept for the minimap's painters and the meter, which take it; it no longer follows the daylight.
  const dark = true
  const panel = 'rounded-noir-panel noir-glass'
  const muted = 'text-noir-titanium-300'
  const rule = 'border-noir-divider'
  const divider = 'w-px self-stretch bg-noir-divider'
  const driving = s.input.mode === 'vehicle'
  const q = s.quality
  const k = s.kernel
  const drawn = s.process.drawnNear + s.process.drawnFar
  // The minimap's round frame is glass too: its ring takes the glass's edge, its lit top and its shadow.
  const mapRing = 'noir-glass'
  const name = c.name

  // Touch devices get an Enter/Exit button from the touch controls instead of a prompt.
  const enterPrompt = s.input.nearVehicle && !touch && family !== 'touch' && (
    <div className={`flex items-center gap-2 px-4 py-2 ${panel}`}>
      <GlyphKey glyph={glyph('interact', family)} kind={glyphKind('interact', family)} /> <span>Enter vehicle</span>
    </div>
  )
  // Inside a storefront (storefronts.ts), on foot, its catalogue closed, the console shut: the shop's name and the way
  // in, a button a tap or a click opens. Its key is E (the pad's interact button), or B when a car in reach keeps E for
  // its door (a pad has no B: the chip itself is the way in then).
  const shop = c.shop
  const shopGlyph = touch || family === 'touch' ? null : !s.input.nearVehicle ? glyph('interact', family) : family === 'keyboard' ? 'B' : null
  const shopChip = shop && !shop.showroom && !driving && !terminalOpen && (
    <button type="button" onClick={() => onBrowse?.(shop.index)} className={`pointer-events-auto flex cursor-pointer items-center gap-2 px-4 py-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-noir-crimson-tint ${panel}`} data-hint="shop">
      {shopGlyph && <><GlyphKey glyph={shopGlyph} kind={glyphKind('interact', family)} />{' '}</>}
      <span>Browse <bdi className="font-semibold">{shop.name}</bdi></span>
    </button>
  )
  // Inside a home (properties.ts), on foot, its card closed, the console shut: the home's deed for sale with its level
  // and price, or, in the player's own home, Furnish and its name; a button that opens its card (the furnishing view
  // for an owner, HomeCard.tsx, or the reason it waits); the key is the shop chip's.
  const home = c.home
  const deed = home ? itemById(DEED_BASE + home.index) : null
  const homeChip = home && !home.card && !driving && !terminalOpen && (
    <button type="button" onClick={() => onHome?.(home.room)} className={`pointer-events-auto flex cursor-pointer items-center gap-2 px-4 py-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-noir-crimson-tint ${panel}`} data-hint="home" data-owned={home.owned || undefined}>
      {shopGlyph && <><GlyphKey glyph={shopGlyph} kind={glyphKind('interact', family)} />{' '}</>}
      {home.owned
        ? <span>Furnish <bdi className="font-semibold">{home.name}</bdi></span>
        : <span>For sale: <bdi className="font-semibold">{home.name}</bdi>{deed && ` · Level ${deed.level} · ${deed.price === 0 ? 'Free' : credits(deed.price)}`}</span>}
    </button>
  )
  // At the wheel of a car that stands still, the Garage's card closed, the console shut: the way into the Garage, a
  // button a tap or a click opens. Its key is B (a pad has none: the chip and the pad menu's item are its ways in).
  const car = c.car
  const garageChip = car && car.stopped && !car.showroom && !terminalOpen && (
    <button type="button" onClick={() => onGarage?.()} className={`pointer-events-auto flex cursor-pointer items-center gap-2 px-4 py-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-noir-crimson-tint ${panel}`} data-hint="garage" data-built={car.built || undefined}>
      {family === 'keyboard' && !touch && <><GlyphKey glyph="B" kind={glyphKind('interact', family)} />{' '}</>}
      <span>Garage</span>
    </button>
  )
  // Desktop, mouse not captured, player not yet under way: how to look around, plus the controls the
  // Concierge's tips leave out. Never shown to controllers or touch, never over the centre of view.
  const moved = s.experience.distanceWalked + s.experience.distanceDriven
  const captureHint = family === 'keyboard' && !touch && !s.supplier.pointerLocked && !terminalOpen && moved < HINT_UNTIL_METRES
  const chipKeys = controlHints(family, driving, 'all').filter((h) => (driving ? CHIP_DRIVE : CHIP_FOOT).has(h.action))
  const captureChip = (withKeys: boolean) => (
    <div className={`max-w-full px-4 py-2.5 ${panel}`} data-hint="capture" data-fade="status">
      <div className="flex items-center justify-center gap-2 text-[13px] font-medium">
        <MouseIcon />
        <span>Click to capture the mouse, or drag to look</span>
      </div>
      {withKeys && (
        <div className={`mt-2 flex flex-wrap items-center justify-center gap-x-3.5 gap-y-1.5 text-[11px] ${muted}`}>
          {chipKeys.map((h) => (
            <span key={h.action} className="flex items-center gap-1.5 whitespace-nowrap">
              <GlyphKey glyph={h.glyph} kind={h.kind} />{' '}
              {h.label}
            </span>
          ))}
        </div>
      )}
    </div>
  )
  // Someone close enough to talk to (talk.ts hud(), on the snapshot as supplier.talk), on foot, the console shut: their
  // name and the key, a button a tap or a click opens the conversation with (the serial it shows goes back, so a chip
  // drawn for one person never opens another). Where they stand, as an arrow and metres, follows the name (on screen as
  // well as in its spoken name, which a reader hears in words: 'Talk to Pedestrian 1234 (Rust), 2 m ahead right').
  // No key on touch: the chip itself is the way (as the shop's chip, the glyph goes with the touch overlay).
  const talk = s.supplier.talk
  /** A conversation is open (its panel stands where the wide layout's captions would be). */
  const talking = talk !== undefined && talk.state !== 'near'
  // The pad hand the accessibility settings chose (padNav.ts): a left hand talks with the d-pad's up.
  const hand = pageHand()
  const talkGlyph = touch || family === 'touch' ? '' : glyph('talk', family, hand)
  const talkWhere = talk && talk.word !== '' && Number.isFinite(talk.metres)
  const talkChip = talk && talk.state === 'near' && !driving && !terminalOpen && (
    <button type="button" onClick={() => onTalkChip?.(talk.serial)} className={`pointer-events-auto flex max-w-full items-center gap-2 px-4 py-2 text-left ${panel}`} data-hint="talk"
      aria-label={`Talk to ${talk.label}${talkWhere ? `, ${talk.metres} m ${talk.word}` : ''}`} aria-keyshortcuts={family === 'keyboard' && !touch ? talkGlyph : undefined}>
      {talkGlyph && <><GlyphKey glyph={talkGlyph} kind={glyphKind('talk', family, hand)} />{' '}</>}
      <span className="min-w-0">Talk to <bdi className="font-semibold">{talk.label}</bdi></span>
      {talkWhere && <span className={`shrink-0 text-[11px] whitespace-nowrap tabular-nums ${muted}`} aria-hidden="true">{talk.arrow} {talk.metres} m</span>}
    </button>
  )
  /** The chips in the wide layout's row above the speed panel's line (each about 2.5 rem tall, 0.5 rem apart). */
  const wideRow = [shopChip, homeChip, garageChip, talkChip, enterPrompt].filter(Boolean).length
  const nameTag = name && (
    <span className="ml-2 inline-block max-w-[9rem] truncate rounded-full border border-noir-control-edge px-2 py-px align-[1px] text-[11px] font-medium tracking-normal text-noir-titanium-100">
      <bdi>{name}</bdi>
    </span>
  )
  // Under the header while the local .agv recorder runs (recorder.ts): elapsed time, frames, source. It
  // outlives the H key: a capture (the camera above all) is never running without its indicator.
  const rec = s.supplier.recording
  const recChip = rec?.active && (
    <div className={`flex max-w-full items-center gap-2 px-3 py-1.5 text-[11px] font-semibold tabular-nums ${panel}`} data-hint="rec">
      <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-noir-crimson motion-reduce:animate-none" />
      <span className="truncate">REC {recClock(rec.seconds)} · {rec.frames.toLocaleString()} frames · {rec.source}</span>
    </div>
  )

  // The microphone's pill (microphone.ts): its state, a live meter while it is open, and the switch. While the HUD is
  // hidden it shows only with the device open: the browser's own indicator is never on without it (like REC).
  const voice = s.supplier.voice
  const micOpen = voice ? isOpen(voice.phase) : false
  // On a phone it shows only while the device is open, opening or could not open (the Menu's Microphone item is the
  // switch there), and not as a row of the panels' column but as a badge on the minimap's corner (MicBadge): with the
  // microphone open from the start it is up all the time, and a row under the readout pushed the panels into Sloane's
  // chip on the smallest screens at the wheel (the browser smoke's phone layouts, 320 x 568).
  const micNeeded = voice ? micOpen || voice.phase === 'opening' || voice.phase === 'blocked' || voice.phase === 'error' || voice.phase === 'unavailable' : false
  const micShown = voice && (micOpen || (visible && (!compact || micNeeded)))
  const micPill = micShown && <MicPill voice={voice} mic={mic} onMic={onMic} contrast={highContrast} panel={panel} muted={muted} dark={dark} />
  const micBadge = micShown && visible && compact && <MicBadge voice={voice} onMic={onMic} panel={panel} />
  // Wherever the pill is what shows (a wide screen, or the HUD hidden), the badge stands in for it in a conversation's
  // head while the panel lies over the pill (TalkLayer.tsx data-talk-mic; index.css hides the pill meanwhile, keeping its
  // place): out of the layout otherwise, and nothing at all with no conversation open.
  const micStandIn = micShown && !(visible && compact) && <MicBadge voice={voice} onMic={onMic} panel={panel} slotOnly />
  // The badge has no room for words: on a compact layout the sentence last understood, or where the page's own
  // recogniser stands while nothing reads words yet ("words 40%", "no words"), stands in a small chip beside the badge,
  // inside the minimap's box (so it moves nothing: not Sloane's chip, not the speedometer), and only while there is one
  // of the two to show. The same order as the pill's: a sentence, else nothing while words are read, else the note.
  const micWords = micBadge && micOpen && voice ? voice.said ? `\u201c${voice.said}\u201d` : voice.words ? '' : voice.note ?? '' : ''
  const micWordsChip = micWords !== '' && (
    <div className={`pointer-events-none absolute bottom-0 left-8 max-w-20 truncate px-2 py-0.5 text-[10px] font-medium ${voice?.said ? 'italic' : ''} ${muted} ${panel}`} title={voice?.speech || undefined} data-mic-chip aria-hidden="true">{micWords}</div>
  )
  // Recruitment: who is coming over, the Active swarm's skills and the activity line; then the team at work (Sloane's
  // for a goal, or the first walk's swarm), in one line (08_Swarm/team.ts). Without a host microphone (an older host,
  // no pill) the chip also carries the MIC dot, so an open microphone is never without its indicator (it outlives the H
  // key, like REC).
  const rc = s.supplier.recruiting
  const dotted = Boolean(rc?.listening) && !voice
  const team = s.supplier.team ?? ''
  // On a compact screen the last outcome of a recruitment (a refusal's reason, cut short by the chip's width) is news:
  // shown for a few seconds, then gone. Who is over, who is coming, an answer streaming in and the microphone's failure
  // are state, and stay (recruitment.ts hudLine).
  const rcLine = rc && !(compact && (rc.news ?? 0) > 0 && !noteFresh) ? rc.line : ''
  const micChip = (dotted || rcLine || team) && (
    <div className={`flex max-w-full items-center gap-2 px-3 py-1.5 text-[11px] font-semibold tabular-nums ${panel}`} data-hint="mic">
      {dotted && <span className="h-2 w-2 shrink-0 rounded-full bg-noir-titanium-100" />}
      <span className="truncate">{[dotted ? 'MIC · on-device' : '', rcLine, team].filter(Boolean).join(' · ')}</span>
    </div>
  )

  // Closed captions of the soundscape (captions.ts, fed by the engine): every sound with its bearing and distance,
  // speech with its words. An accessibility surface, so it outlives the H key like the MIC and REC chips.
  // Above the stick of a phone held upright (FOOT_LIFTED) the strip is as narrow as the buttons leave it (118 px at the
  // wheel of a 360 px phone), so a line there wraps onto a second before it is cut, and reads from the left.
  const captions = c.captions
  const captionStrip = captions && captions.length > 0 && (
    <div role="status" aria-live="polite" className={`flex max-w-full flex-col font-medium ${lifted ? 'items-start gap-0.5 px-3 py-1.5' : 'items-center gap-1 px-4 py-2'} ${panel}`} style={{ fontSize: `${captionPx}px` }} data-hint="captions">
      {captions.map((line, i) => (
        <div key={`${i}:${line}`} className={lifted ? 'line-clamp-2 max-w-full text-left leading-tight' : 'max-w-full truncate text-center'}>{line}</div>
      ))}
    </div>
  )

  // The newest ping, over the world where it landed (the engine projects it; off screen it is on the minimap alone):
  // what it asks, what it landed on, and how far it is.
  const newestPing = s.output.pings?.at(-1)
  const pingChip = newestPing && Number.isFinite(newestPing.sx) && Number.isFinite(newestPing.sy) && (
    <div
      className="absolute flex -translate-x-1/2 -translate-y-full flex-col items-center"
      style={{ left: `${(newestPing.sx * 100).toFixed(2)}%`, top: `${(newestPing.sy * 100).toFixed(2)}%`, opacity: Math.min(1, 0.35 + newestPing.left / 4) }}
      data-hint="ping"
    >
      <div className={`flex items-center gap-2 px-3 py-1.5 text-[11px] font-semibold tabular-nums whitespace-nowrap ${panel}`}>
        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: PING_COLOR[newestPing.kind] }} />
        <span>{PING_WORD[newestPing.kind]} · {pingWhat(newestPing)} · {newestPing.distance.toFixed(0)} m</span>
      </div>
      <span className="h-3 w-px" style={{ background: PING_COLOR[newestPing.kind] }} />
    </div>
  )

  // The first walk's marker, over the world where the stage sends the visitor (the nearest parked car, the nearest
  // workplace's doorway): what it is and how far. Off screen it is on the minimap alone, at its edge when far.
  const beacon = s.output.beacon
  const beaconChip = beacon && Number.isFinite(beacon.sx) && Number.isFinite(beacon.sy) && (
    <div
      className="absolute flex -translate-x-1/2 -translate-y-full flex-col items-center"
      style={{ left: `${(beacon.sx * 100).toFixed(2)}%`, top: `${(beacon.sy * 100).toFixed(2)}%` }}
      data-hint="beacon"
    >
      <div className={`flex items-center gap-2 px-3 py-1.5 text-[11px] font-semibold tabular-nums whitespace-nowrap ${panel}`}>
        <span className="h-2 w-2 shrink-0 animate-pulse rounded-full motion-reduce:animate-none" style={{ background: BEACON_COLOR }} />
        <span>{beacon.label} · {beacon.distance.toFixed(0)} m</span>
      </div>
      <span className="h-4 w-0.5" style={{ background: BEACON_COLOR }} />
    </div>
  )

  // Ghost view: the altered picture always says what it is (and how to leave it).
  const ghostChip = s.output.ghost && (
    <div className={`flex max-w-full items-center gap-2 px-3 py-1.5 text-[11px] font-semibold ${panel}`} data-hint="ghost">
      <span className="h-2 w-2 shrink-0 rounded-full bg-noir-go" />
      <span className="truncate">GHOST VIEW · physics shapes · G to hide</span>
    </div>
  )

  // The operator's progression (progress.ts hudProgress; App puts the finished words on the snapshot): the standing,
  // and for a few seconds after a success what it was and what it paid. Game feedback, so it goes with the H key. A
  // wide screen has the chip under the header. A phone (any compact window) has no room for a chip that comes and
  // goes: one more in its column would push Sloane's chip down under it, and a short screen has no column at all. So
  // there the standing is a line of the header panel itself (`wallet`), always on screen, upright and on its side:
  // the level and the credits, the XP as a bar under them, and for those few seconds what the check paid in the
  // line's own place, so nothing on the screen moves when a check lands.
  const pr = s.supplier.progress
  const over = [recChip, micChip, ghostChip, s.output.rendering === false].filter(Boolean).length
  const progressChip = pr && !compact && <ProgressChip p={pr} panel={panel} muted={muted} above={over} onOpen={onProgress} />
  const wallet = pr && compact && <WalletLine p={pr} muted={muted} />

  // Render off (the console's render knob): the black canvas says why, and how to draw again. It outlives the
  // H key like the recorder's chip: a blank screen is never left unexplained.
  const renderChip = s.output.rendering === false && (
    <div className={`flex max-w-full items-center gap-2 px-3 py-1.5 text-[11px] font-semibold ${panel}`} data-hint="render">
      <span className="h-2 w-2 shrink-0 rounded-full bg-noir-amber" />
      <span className="truncate">RENDER OFF · console only · render on</span>
    </div>
  )

  // Compact: the toasts stack under the header, so only as many as clear the touch stick below them
  // (one, on a single body line, on a short screen, where it stands in the readout's place). Upright on foot
  // they start below Sloane's chip; at the wheel the buttons reach across the screen, so they cannot run on
  // below it: one toast on a single body line stands under the panels, measured with them, and the chip below it.
  // On a phone held upright on foot one toast on a single body line too: the captions and a shop's chip stand above
  // the stick (FOOT_LIFTED), and two toasts under her chip would run down into them on a 552 px page.
  const tight = compact && short
  const stacked = compact && !short && driving
  const toasts = (compact ? s.toasts.slice(0, short || stacked || lifted ? 1 : 2) : s.toasts).map((t) => (
    <div key={t.id} className={`px-4 py-2.5 ${panel}`} data-hud="panel">
      <div className={`text-[13px] font-semibold ${tight || stacked || lifted ? 'truncate' : ''}`}>{t.title}</div>
      <div className={`text-xs ${muted} ${tight || stacked || lifted ? 'truncate' : ''}`}>{t.body}</div>
    </div>
  ))
  const speedChip = (
    <div className={`flex items-center gap-2.5 py-2 pr-2.5 pl-3.5 ${panel}`} data-hud="speed" data-fade="speed">
      <div className="text-right">
        <div className="text-2xl leading-none font-semibold tabular-nums tracking-tight">{c.speedKmh.toFixed(0)}</div>
        <div className={`mt-0.5 text-[10px] ${muted}`}>km/h · {c.gear}</div>
      </div>
      <LimitSign small />
    </div>
  )

  return (
    // Over the touch layer (TouchControls.tsx, z-10), under Sloane and every card (z-30 and up): the layer itself takes
    // no pointer, so the stick, the look area and the buttons get every touch that lands on a panel, and the few
    // buttons here (the shop's chip, a home's, the microphone's badge) get theirs, which under that layer they never
    // did on a phone: the look area and the stick's zone lay over them.
    <div className="ui-zoom pointer-events-none absolute inset-0 z-20 font-noir-text text-[13px] antialiased select-none">
      {/* The screen reader's line (announcer.ts): always in the page, so a reader follows it from the first word. */}
      <span className="sr-only" role="status" aria-live="polite" data-announce>{c.announce ?? ''}</span>
      {/* The microphone's state for a reader: here, not in the pill, which a phone or a hidden HUD leaves unmounted while
          the device is shut, so "muted" is heard wherever the switch was pressed (the Menu, V, R3). */}
      <span className="sr-only" role="status" aria-live="polite" data-mic-told>{voice ? micTold(voice) : ''}</span>
      {/* Each sentence understood, told once: a region of its own, so the state above is not told again when the pill's
          quote goes, and a sentence said twice is told twice (a zero-width space alternates with the count). */}
      <span className="sr-only" aria-live="polite" data-mic-heard>{voice?.heardText ? `Heard: ${voice.heardText}${(voice.heard ?? 0) % 2 === 1 ? '\u200b' : ''}` : ''}</span>
      {micStandIn}
      {visible && !compact && (
        <div className={FRAME_WIDE}>
          <div className="absolute top-0 left-0 flex flex-col items-start gap-2">
            <div className={`flex items-center gap-4 py-3 pr-5 pl-3.5 ${panel}`} data-fade="status">
              <MonolithLogo size={36} title="" />
              <div className="min-w-0">
                <div className="flex items-center text-[15px] font-semibold tracking-tight">{BRAND.name}{nameTag}</div>
                <div className={`text-xs ${muted}`}>{c.district}</div>
              </div>
              <div className={divider} />
              <div className="text-right">
                <div className="text-xl font-semibold tabular-nums tracking-tight">{c.clock}</div>
                <div className={`text-[11px] ${muted}`}>{skyLabel(c.daylight)}</div>
              </div>
            </div>
            {recChip}
            {micPill}
            {micChip}
            {ghostChip}
            {renderChip}
            {progressChip}
          </div>

          <div className={`absolute top-0 right-0 w-72 px-5 py-4 ${panel}`} data-fade="status">
            <div className="grid grid-cols-2 gap-x-4 gap-y-3">
              <Kpi label="Population" value={s.process.pedestrians.toLocaleString()} muted={muted} />
              <Kpi label="Vehicles" value={s.process.vehicles} muted={muted} />
              <Kpi label="Waiting at lights" value={s.process.waiting.toLocaleString()} muted={muted} />
              <Kpi label="On crosswalks" value={s.process.crossing.toLocaleString()} muted={muted} />
              {/* The indoor workplaces (interiors.ts), the city's or a generated region's: who is at a workstation now. A surveyed region has none. */}
              {s.process.working !== undefined && <Kpi label="At work indoors" value={s.process.working.toLocaleString()} muted={muted} />}
            </div>
            {/* A surveyed region has no traffic signals: the shared cycle would mean nothing there. A street window's follow it. */}
            {(!c.region || c.streets) && (
              <div className={`mt-3 flex items-center justify-between border-t pt-3 text-[11px] ${rule} ${muted}`}>
                <div className="flex items-center gap-2">
                  <Signal label="E–W" light={c.signalEW} />
                  <Signal label="N–S" light={c.signalNS} />
                </div>
                <span className="tabular-nums">{c.signalRemaining.toFixed(0)}s</span>
              </div>
            )}
            {/* The quality column carries a label plus the Auto badge ("Medium Auto"), so it gets the room. The first
                and the last column are their share or the width of what stands in them, whichever is more, and the
                middle one gives way. In DejaVu Sans, the default of many Linux systems, both stood at the edge of
                their share: "Minimal" with the badge is 0.4 px wider than the first's and read "Mini…", and "Sensor
                flips" is a 64th of a pixel wider than the last's (63.906 px of text in 63.891), which the browser
                lets stand on one line, and two 64ths wider under a zoom of 2, where it broke in two: on a 3840x2160
                screen the panel had a line it does not have at 1920x1080. */}
            <div className={`mt-3 grid grid-cols-[minmax(max-content,1.6fr)_1fr_minmax(max-content,1fr)] gap-x-2 border-t pt-3 ${rule}`}>
              <div className="min-w-0">
                <div className={`text-[11px] ${muted}`}>Quality</div>
                <div className="flex items-center gap-1.5 text-[13px] leading-tight font-semibold">
                  <span className="truncate">{q.label}</span>
                  {q.auto && <Badge>Auto</Badge>}
                </div>
              </div>
              <div className="min-w-0">
                <div className={`text-[11px] ${muted}`}>First Law</div>
                <div className="text-[13px] leading-tight font-semibold tabular-nums">
                  {k.law1.toLocaleString()} <span className={`text-[11px] font-normal ${muted}`}>holds</span>
                </div>
              </div>
              <div className="min-w-0">
                <div className={`text-[11px] ${muted}`}>Sensor flips</div>
                <div className="flex items-center gap-1.5 text-[13px] leading-tight font-semibold tabular-nums">
                  {k.sensorFlips.toLocaleString()}
                  {k.shielded && <span className="h-2 w-2 rounded-full bg-noir-go" />}
                </div>
              </div>
            </div>
            {/* With the cinema camera the picture runs at 24 while input and physics keep the display's rate. */}
            {s.output.camera && <div className={`mt-3 text-[11px] tabular-nums ${muted}`}>{cameraLine(s.output.camera)}</div>}
            <div className={`${s.output.camera ? 'mt-0.5' : 'mt-3'} text-[11px] tabular-nums ${muted}`}>
              {s.output.camera ? `Input ${s.output.fps.toFixed(0)} Hz` : `${s.output.fps.toFixed(0)} fps`} · {s.output.frameMs.toFixed(1)} ms · {drawn.toLocaleString()} drawn · {s.process.safetyNudges} safety nudges
            </div>
            <div className={`mt-0.5 truncate text-[11px] ${muted}`}>{adapter}</div>
            {s.supplier.hal && <div className={`mt-0.5 truncate text-[11px] ${muted}`}>HAL · {s.supplier.hal}</div>}
            {s.supplier.xr.state !== 'unsupported' && s.supplier.xr.state !== 'off' && <div className={`mt-0.5 truncate text-[11px] ${muted}`}>Headset · {s.supplier.xr.detail}</div>}
            {s.supplier.robots !== undefined && s.supplier.robots.count > 0 && <div className={`mt-0.5 truncate text-[11px] ${muted}`}>Robots · {s.supplier.robots.detail}</div>}
          </div>

          <div className="absolute top-0 left-1/2 flex w-96 -translate-x-1/2 flex-col gap-2">{toasts}</div>

          <Minimap s={s} dark={dark} ui={1} layer={mapLayer} homes={homes} className={`absolute bottom-0 left-0 h-52 w-52 overflow-hidden rounded-full border-4 ${mapRing}`} />

          <div className={`absolute right-0 bottom-0 flex items-end gap-4 px-5 py-4 ${panel}`} data-fade={driving ? 'speed' : 'status'}>
            {driving ? (
              <>
                <div className="text-right">
                  <div className="text-5xl leading-none font-semibold tabular-nums tracking-tight">{c.speedKmh.toFixed(0)}</div>
                  <div className={`mt-1 text-xs ${muted}`}>km/h · {c.gear}</div>
                </div>
                <LimitSign small={false} />
              </>
            ) : (
              <div>
                <div className="text-sm font-semibold">On foot</div>
                <div className={`text-xs ${muted}`}>{(s.experience.distanceWalked / 1000).toFixed(2)} km walked · {(s.experience.distanceDriven / 1000).toFixed(2)} km driven</div>
              </div>
            )}
          </div>

          {(enterPrompt || shopChip || homeChip || garageChip || talkChip) && <div className="absolute bottom-20 left-1/2 flex -translate-x-1/2 flex-col items-center gap-2">{shopChip}{homeChip}{garageChip}{talkChip}{enterPrompt}</div>}
          {/* The captions above the enter prompt, clear of the minimap and the speed panel like the capture chip, and at
              least 16 rem across (or the frame's width), so a narrow window at a large text size still reads a line. A
              row of two or three chips (someone to talk to beside a car, in a shop or a home) lifts them 3 rem a chip, so
              the strip never lies over a chip it would hide. They stay here while a conversation is open: its panel
              stands above them where 11 rem is left over them (publishCaptions, TalkLayer.tsx), and where it is not it
              stands over them and they step aside (index.css data-talk-captions). Lifted over the panel's head instead,
              they ran off the frame's top, under the panel and over the HUD's own panels at 150 % and 200 % text. */}
          {captionStrip && <div ref={talking ? publishCaptions : undefined} className={`absolute ${wideRow > 2 ? 'bottom-56' : wideRow > 1 ? 'bottom-44' : 'bottom-32'} left-1/2 w-max max-w-[max(calc(100%_-_34rem),min(100%,16rem))] -translate-x-1/2`} data-hud="captions">{captionStrip}</div>}
          {/* Clear of the minimap (13 rem) and the speed panel on either side. */}
          {captureHint && (
            <div className="absolute bottom-0 left-1/2 w-max max-w-[calc(100%_-_34rem)] -translate-x-1/2">{captureChip(roomy)}</div>
          )}
        </div>
      )}

      {visible && compact && (
        <div className={FRAME_COMPACT}>
          <div className="absolute top-0 left-0 flex max-w-[calc(100%_-_7.75rem)] flex-col items-start gap-2">
            <div ref={publishPanels} className="flex max-w-full flex-col items-start gap-2">
              {/* Landscape phone: header and readout side by side (wrapping if narrow), and a toast takes the
                  readout's place while it shows, so nothing reaches down to the touch stick or the buttons.
                  Otherwise `contents` keeps them in the column. */}
              <div className={short ? 'flex max-w-full flex-wrap items-start gap-2' : 'contents'} data-hud-row>
                {/* Upright the header is the one panel: the frame rate under the clock, and on its last line the
                    signals and the quality tier (a paired pad's line under that). The readout's other numbers (the
                    First Law's count, the sensor flips, the input rate beside the camera's, the Auto mark) are the
                    console's there: with the minimap 7 rem tall beside it, the header and the first walk's strip are
                    all that column holds before Sloane's chip must start lower. */}
                <div className={`relative max-w-full py-2 pr-3.5 pl-2.5 ${panel}`} data-hud="panel" data-fade={pr?.cue ? undefined : 'status'}>
                  <div className="flex max-w-full items-center gap-2.5">
                    <MonolithLogo size={28} title="" />
                    <div className="min-w-0">
                      <div className="flex min-w-0 items-center text-[14px] leading-tight font-semibold tracking-tight"><span className="shrink-0 whitespace-nowrap">{BRAND.short}</span>{nameTag}</div>
                      <div className={`truncate text-[11px] ${muted}`}>{c.district}</div>
                    </div>
                    <div className={divider} />
                    <div className="text-right">
                      <div className="text-[15px] font-semibold tabular-nums tracking-tight">{c.clock}</div>
                      {upright && <div className={`text-[10px] leading-tight whitespace-nowrap tabular-nums ${muted}`} data-hud="rate">{(s.output.camera ? s.output.camera.fps : s.output.fps).toFixed(0)} fps</div>}
                    </div>
                  </div>
                  {wallet}
                  {/* While the first walk's strip stands in the slot below, this line steps aside for the standing above
                      it (index.css): the column has no room for both beside the minimap. */}
                  {upright && (
                    <div className="mt-1 flex max-w-full items-center gap-2 text-[11px]" data-hud="status">
                      {(!c.region || c.streets) && (
                        <>
                          <Signal label="E–W" light={c.signalEW} />
                          <Signal label="N–S" light={c.signalNS} />
                          <span className={`tabular-nums ${muted}`}>{c.signalRemaining.toFixed(0)}s</span>
                        </>
                      )}
                      <span className={`ml-auto min-w-0 truncate ${muted}`}>{q.label}</span>
                    </div>
                  )}
                  {upright && s.supplier.hal && <div className={`truncate text-[11px] ${muted}`}>{s.supplier.hal}</div>}
                  {/* The whole header is the way in to the progress card on a phone: a clear button over the panel
                      (the header is its positioned box), so the target is the panel's size and not one thin line.
                      Only while the header is lit: at rest (the quiet screen) the button takes no pointer
                      (index.css), so the first tap wakes the header as before, and the click that tap may still
                      bring here is not the button's own (headerPress.ts). */}
                  {pr && onProgress && (
                    <button
                      type="button"
                      aria-label="Open your progress"
                      onPointerDown={(e) => { headerPress.current.downAt = e.timeStamp }}
                      onPointerUp={endHeaderPress}
                      onPointerLeave={endHeaderPress}
                      onPointerCancel={endHeaderPress}
                      onClick={(e) => {
                        if (!ownHeaderClick(headerPress.current, e.timeStamp, e.detail)) return
                        headerPress.current = noHeaderPress()
                        onProgress()
                      }}
                      className="pointer-events-auto absolute inset-0 rounded-noir-panel focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-noir-crimson-tint"
                      data-action="progress"
                    />
                  )}
                </div>
                {/* On a short screen the readout keeps to three lines and 12 rem, so it stays beside the header and
                    above Sloane's chip: a device line (a paired pad) takes the First Law line's place. */}
                {tight && (toasts.length > 0 ? <div className="flex w-48 max-w-full flex-col gap-2">{toasts}</div> : (
                  <div className={`max-w-[min(100%,12rem)] px-3 py-2 text-[11px] ${panel}`} data-hud="panel" data-fade="status">
                    {(!c.region || c.streets) && (
                      <div className="flex items-center gap-2">
                        <Signal label="E–W" light={c.signalEW} />
                        <Signal label="N–S" light={c.signalNS} />
                        <span className={`tabular-nums ${muted}`}>{c.signalRemaining.toFixed(0)}s</span>
                      </div>
                    )}
                    <div className={`mt-1 truncate tabular-nums ${muted}`}>
                      {s.output.camera ? `${s.output.camera.fps.toFixed(0)} fps · ${s.output.fps.toFixed(0)} Hz` : `${s.output.fps.toFixed(0)} fps`} · {q.label}{q.auto ? ' · auto' : ''}
                    </div>
                    {!s.supplier.hal && (
                      <div className={`truncate tabular-nums ${muted}`}>
                        First Law {k.law1.toLocaleString()} · {k.sensorFlips.toLocaleString()} flips
                      </div>
                    )}
                    {s.supplier.hal && <div className={`truncate ${muted}`}>{s.supplier.hal}</div>}
                    {/* The unified namespace (namespace.ts): how many topics the bus retains. Not on a phone: upright the
                        header is the one panel, and a short screen has three lines; the console's `topic` has the count. */}
                    {!compact && s.output.topics && (
                      <div className={`truncate tabular-nums ${muted}`} data-hud="topics">
                        namespace {s.output.topics.count.toLocaleString()} topics
                      </div>
                    )}
                  </div>
                ))}
              </div>
              {/* The first walk's strip (onboarding/FirstWalk.tsx, walkSlot.ts), on a phone held upright: empty, the slot takes no room. */}
              {lifted && <div ref={holdWalkSlot} className="max-w-full empty:hidden" data-hud="walk-slot" />}
              {recChip}
              {micChip}
              {ghostChip}
              {renderChip}
              {stacked && <div className="flex w-68 max-w-full flex-col gap-2">{toasts}</div>}
            </div>
            {!stacked && !short && <div className="mt-[max(0px,calc(var(--chip-bottom,0px)_-_var(--hud-bottom,0px)_/_var(--ui-zoom,1)))] flex w-68 max-w-full flex-col gap-2">{toasts}</div>}
          </div>

          <div className="absolute top-0 right-0 flex flex-col items-end gap-2" data-hud="minimap">
            {/* The microphone's badge stands in the minimap's lower-left corner, inside its box, so it moves nothing. */}
            <div className="relative">
              <Minimap s={s} dark={dark} ui={208 / 112} layer={mapLayer} homes={homes} className={`h-28 w-28 overflow-hidden rounded-full border-2 ${mapRing}`} />
              {micBadge && <div className="absolute bottom-0 left-0">{micBadge}</div>}
              {micWordsChip}
            </div>
            {driving && !short && speedChip}
          </div>

          {/* Bottom-centre, between the thumbs: the capture hint (a small desktop window), the enter
              prompt, and — on a phone held in landscape, where browser bars take 30-60 px of its height
              and the speedometer under the minimap would reach the driving buttons — the speedometer. On a phone held
              upright the thumbs leave no room between them: the stack stands above the stick instead (FOOT_LIFTED). */}
          {(captureHint || enterPrompt || shopChip || homeChip || garageChip || talkChip || (driving && short) || captionStrip) && (
            <div key={lifted ? 'lifted' : 'centre'} ref={publishFoot} className={lifted ? FOOT_LIFTED : touch && short && !driving ? FOOT_BETWEEN : FOOT_CENTRE} data-hud="foot" data-lifted={lifted || undefined}>
              {captionStrip}
              {captureHint && captureChip(false)}
              {shopChip}
              {homeChip}
              {garageChip}
              {talkChip}
              {enterPrompt}
              {driving && short && speedChip}
            </div>
          )}
        </div>
      )}

      {visible && pingChip}
      {visible && beaconChip}

      {!visible && (recChip || micPill || rc?.listening || captionStrip) && (
        <div className={compact ? FRAME_COMPACT : FRAME_WIDE}>
          <div className="absolute top-0 left-0 flex max-w-full flex-col items-start gap-2">
            {recChip}
            {micPill}
            {rc?.listening && micChip}
          </div>
          {captionStrip && <div key={lifted ? 'lifted' : 'centre'} ref={publishFoot} className={lifted ? FOOT_LIFTED : 'absolute bottom-0 left-1/2 w-max max-w-full -translate-x-1/2'} data-hud="foot" data-lifted={lifted || undefined}>{captionStrip}</div>}
        </div>
      )}

      {!visible && renderChip && (
        <div className={compact ? FRAME_COMPACT : FRAME_WIDE}>
          <div className="absolute top-0 left-1/2 max-w-full -translate-x-1/2">{renderChip}</div>
        </div>
      )}
    </div>
  )
}

/**
 * The microphone's pill (04_Connect_Hardware/microphone.ts): a button with the state's word and colour, a live meter
 * of the room while the device is open, and an accessible name that says the state, what a press does and the key.
 * The meter is drawn at frame rate from the microphone's own ring of levels, outside React; the word comes with the
 * snapshot. A live region beside it tells a screen reader of a change of state (listening, muted, blocked), of the
 * page's own recogniser's state and of each sentence it understood, not of every onset of speech nor of Sloane
 * speaking: those are the meter's news. An open device that sends nothing reads Mic silent in the failure's colour
 * (the system holds it muted, or its audio stopped arriving); one that has sent only exact silence since it opened
 * reads No sound yet, a hint in the usual colour (an input behind a noise gate does that until the first word). After the
 * meter: the sentence last understood, for a few seconds, so the visitor sees their words arrive; else "words
 * on-device" while a recogniser is reading; else where the page's own recogniser stands while it is not reading yet
 * ("words 40%", "no words"), with the whole reason in the tooltip.
 */
function MicPill({ voice, mic, onMic, contrast, panel, muted, dark }: {
  voice: NonNullable<SipocSnapshot['supplier']['voice']>; mic: MicMeter | null; onMic?: () => void; contrast: boolean; panel: string; muted: string; dark: boolean
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const open = isOpen(voice.phase)
  useEffect(() => {
    const el = canvas.current
    if (!el || !mic || !open) return
    const ctx = el.getContext('2d')
    if (!ctx) return
    let raf = 0
    const draw = () => {
      const w = el.width, h = el.height, n = mic.levels.length, bar = w / n
      ctx.clearRect(0, 0, w, h)
      // The glass is black at noon and at midnight, so the bars are titanium-100 at both.
      ctx.fillStyle = contrast ? '#fff' : '#e7e9ec'
      for (let i = 0; i < n; i++) {
        // The square root lifts a quiet room into view; a full level fills the height.
        const v = mic.levels[(mic.head + i) % n]
        const bh = Math.max(1, Math.min(h, Math.sqrt(v > 0 ? v : 0) * h))
        ctx.fillRect(i * bar, (h - bh) / 2, Math.max(1, bar - 1), bh)
      }
      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [mic, open, dark, contrast])
  const failed = voice.phase === 'blocked' || voice.phase === 'error' || voice.phase === 'unavailable'
  // Open, and nothing at all arrives (microphone.ts silent): the pill says so in the failure's colour, with the reason.
  // Only zeros since it opened (hushed): a hint, in the usual colour.
  const quiet = voice.silent === true && voice.phase === 'listening' && !voice.speaking
  const hushed = !quiet && voice.hushed === true && voice.phase === 'listening' && !voice.speaking
  // The dot: go while it hears speech, crimson when it sends nothing or could not open, amber while Sloane speaks,
  // titanium-100 while it listens, titanium-400 at rest.
  const dot = voice.phase === 'speech' ? 'bg-noir-go' : quiet ? 'bg-noir-crimson' : open && voice.speaking ? 'bg-noir-amber' : open ? 'bg-noir-titanium-100' : failed ? 'bg-noir-crimson' : 'bg-noir-titanium-400'
  return (
    <button
      type="button"
      onClick={onMic}
      aria-label={pillLabel(voice.phase, voice.speaking, failed || quiet || hushed ? voice.detail : '', 'V', quiet, hushed)}
      aria-pressed={open}
      title={[voice.detail, voice.speech].filter(Boolean).join(' · ') || undefined}
      className={`pointer-events-auto flex max-w-full cursor-pointer items-center gap-2 px-3 py-1.5 text-left text-[11px] font-semibold tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-noir-crimson-tint ${panel}`}
      data-fade={open ? undefined : 'status'}
      data-hint="voice"
      data-mic={voice.phase}
      data-mic-pill
    >
      <span className={`h-2 w-2 shrink-0 rounded-full ${dot} ${voice.phase === 'speech' ? 'animate-pulse motion-reduce:animate-none' : ''}`} />
      <span className="truncate">{pillWord(voice.phase, voice.speaking, quiet, hushed)}</span>
      {open && <canvas ref={canvas} width={96} height={20} className="h-3.5 w-12 shrink-0" aria-hidden="true" />}
      {open && voice.said
        ? <span className={`min-w-0 max-w-48 truncate font-medium italic ${muted}`} data-mic-said>{`\u201c${voice.said}\u201d`}</span>
        : open && voice.words
          ? <span className={`truncate font-medium ${muted}`}>words on-device</span>
          : open && voice.note && <span className={`truncate font-medium ${muted}`} data-mic-note>{voice.note}</span>}
    </button>
  )
}

/**
 * The microphone's pill on a phone (and in any compact window): a round badge, 28 px, on the minimap's lower-left
 * corner, so it takes no row of the panels' column. A microphone glyph, struck through when the device could not open,
 * and the pill's coloured dot at its shoulder (go while it hears speech, amber while Sloane speaks, titanium-100 while
 * it listens, crimson when it could not open or sends nothing); no meter. A device that is open and sends nothing has a
 * dashed stroke the other way. A tap does what the pill's does, and its accessible name is the pill's. The words the
 * pill shows after its meter stand in a chip beside it instead (Hud's micWordsChip). While a conversation is open a
 * second one stands in its panel's head (the slot TalkLayer.tsx hands over by talkMicSlotRef, talkMicSlot.ts), out of
 * the layout until the panel lies over the minimap (a small phone at a large text size: TalkLayer.tsx sets
 * data-talk-mic on <html>);
 * then the one in the head shows and the corner's is hidden, keeping its place, so its switch and light are never under
 * the panel, and back as the panel goes. Where the pill shows instead (`slotOnly`: a wide screen, or the HUD hidden),
 * only the one in the head, shown the same way while the panel lies over the pill (a window too narrow for the panel
 * beside Sloane's chip, at a large text size, or a sentence heard widening the pill under it) and the pill is hidden,
 * until the panel goes (TalkLayer.tsx holds the answer, so a sentence's words fading never send it back). The swap is
 * that attribute and these classes alone, never a render: TalkLayer.tsx sets it wherever it asks, a ResizeObserver's
 * callback among them, and it shows in the next paint.
 */
function MicBadge({ voice, onMic, panel, slotOnly = false }: {
  voice: NonNullable<SipocSnapshot['supplier']['voice']>; onMic?: () => void; panel: string; slotOnly?: boolean
}) {
  const open = isOpen(voice.phase)
  const failed = voice.phase === 'blocked' || voice.phase === 'error' || voice.phase === 'unavailable'
  const quiet = voice.silent === true && voice.phase === 'listening' && !voice.speaking
  const hushed = !quiet && voice.hushed === true && voice.phase === 'listening' && !voice.speaking
  const dot = voice.phase === 'speech' ? 'bg-noir-go' : quiet ? 'bg-noir-crimson' : open && voice.speaking ? 'bg-noir-amber' : open ? 'bg-noir-titanium-100' : failed ? 'bg-noir-crimson' : 'bg-noir-titanium-400'
  const slot = useSyncExternalStore(talkMicSubscribe, talkMicSlot, noTalkMicSlot)
  // `head`: the one in the panel's head, out of the layout unless <html> has data-talk-mic; the corner's is hidden then.
  // The one in the head is the panel's and never rests; the corner's rests with the minimap while the microphone is shut.
  const badge = (head: boolean) => (
    <button
      type="button"
      onClick={onMic}
      aria-label={pillLabel(voice.phase, voice.speaking, failed || quiet || hushed ? voice.detail : '', 'V', quiet, hushed)}
      aria-pressed={open}
      title={[voice.detail, voice.speech].filter(Boolean).join(' · ') || undefined}
      className={`pointer-events-auto relative flex h-7 w-7 ${head ? 'shrink-0 [html:not([data-talk-mic])_&]:hidden' : '[html[data-talk-mic]_&]:invisible'} cursor-pointer items-center justify-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-noir-crimson-tint ${panel}`}
      data-hint="voice"
      data-mic={voice.phase}
      data-fade={open || head ? undefined : 'map'}
    >
      <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" aria-hidden="true">
        <rect x="5.5" y="1.5" width="5" height="8.5" rx="2.5" />
        <path d="M3 8a5 5 0 0 0 10 0M8 13v1.75" />
        {failed && <path d="M2.5 2.5l11 11" />}
        {quiet && <path d="M2.5 13.5l11-11" strokeDasharray="2 2" />}
      </svg>
      <span className={`absolute top-0 right-0 h-2 w-2 rounded-full ${dot} ${voice.phase === 'speech' ? 'animate-pulse motion-reduce:animate-none' : ''}`} />
    </button>
  )
  return <>{!slotOnly && badge(false)}{slot && createPortal(badge(true), slot)}</>
}

/**
 * The reader's line for the microphone: the state without speech onsets (speech reads as listening) or Sloane's turns,
 * then, while it is open, what the pill shows after its meter when it shows no sentence: "words on-device" while words
 * are read, else where the page's own recogniser stands ("words 40%", "no words"). The sentences themselves are told
 * in a region of their own (data-mic-heard). The percentage moves in tens, so a download is told some ten times, not a
 * hundred.
 */
function micTold(voice: NonNullable<SipocSnapshot['supplier']['voice']>): string {
  const phase = voice.phase
  const state = `Microphone ${phaseWord(phase === 'speech' ? 'listening' : phase).replace(/^Mic /, '').toLowerCase()}`
  if (!isOpen(phase)) return state
  if (voice.words) return `${state}, words on-device`
  const note = (voice.note ?? '').replace(/(\d+)%/, (_, n: string) => `${Math.floor(Number(n) / 10) * 10}%`)
  return note ? `${state}, ${note}` : state
}

/** What a ping landed on: 'a spot', 'person 12', 'car 3', 'pole 7'. */
function pingWhat(p: HudPing): string {
  return p.pick === 'point' ? 'a spot' : `${p.pick} ${p.index}`
}

function skyLabel(daylight: number): string {
  return daylight > 0.5 ? 'Clear' : daylight > 0.05 ? 'Twilight' : 'Night'
}

/** The cinema camera's line: presented frames, the shutter (while the post chain runs), the ND as optical density. */
function cameraLine(cam: NonNullable<SipocSnapshot['output']['camera']>): string {
  const shutter = cam.shutterS > 0 ? ` · 1/${Math.round(1 / cam.shutterS)} s shutter` : ''
  return `Camera ${cam.fps.toFixed(0)} fps${shutter} · ND ${(cam.ndStops * Math.log10(2)).toFixed(2)}`
}

/** Elapsed recording time as mm:ss. */
function recClock(seconds: number): string {
  const s = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

function Kpi({ label, value, muted }: { label: string; value: string | number; muted: string }) {
  return (
    <div>
      <div className={`text-[11px] ${muted}`}>{label}</div>
      <div className="text-lg leading-tight font-semibold tabular-nums tracking-tight">{value}</div>
    </div>
  )
}

function Signal({ label, light }: { label: string; light: Light }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={`h-2.5 w-2.5 rounded-full ${LIGHT_COLOR[light]}`} />
      {label}
      <span className="sr-only">{` ${light}`}</span>
    </span>
  )
}

function Badge({ children }: { children: string }) {
  return <span className="rounded-noir-hairline border border-noir-control-edge px-1 py-px text-[9px] leading-none font-semibold tracking-wide text-noir-titanium-200 uppercase">{children}</span>
}

/** The progress chip's ring: how long it shows, the least time between two, and how young a check must be to show it
 *  at all, so a chip mounted again (the H key, a layout swap) never replays an older check. */
const GLOW_MS = 600
const GLOW_GAP_MS = 1000
const GLOW_FRESH_MS = 300
/** When the ring last showed (performance.now() ms), shared by both layouts' chips. */
let glowedAt = -Infinity

/**
 * The most the wide chip's work part may take of the screen, as a max-height: all of it, or nothing in a window too low
 * for it. The chip shares the screen's left edge with Sloane's chip and the minimap under hers, so in the HUD's own
 * pixels (the window's over --ui-zoom, less the on-screen keys) the window has to hold this chip's foot with that part
 * in it (188 px down, under the header and the microphone's pill), the HUD's gap (8 px), and her chip's top (274 px up:
 * 34 px of it, 15 rem from the foot, Concierge.tsx CHIP_AT.wide): 29.375 rem. On top of that go the chips standing
 * `above` this one (one line, its padding, border and gap: 2.40625 rem each), a fresh check's own `lines` (1.03125 rem
 * each), and 2 rem in a window so narrow that the header's words take a second line (under 26.625 rem across). The 999
 * makes it all or nothing within a pixel of the window's height.
 */
const workFold = (above: number, lines: number): string => {
  const room = `${29.375 + above * 2.40625 + lines * 1.03125}rem + clamp(0px, (26.625rem - 100vw / var(--ui-zoom, 1)) * 999, 2rem)`
  return `clamp(0px, ((100dvh - var(--keys-height, 0px)) / var(--ui-zoom, 1) - (${room})) * 999, 3rem)`
}

/**
 * The operator's progression: the standing on one line and, while a success is fresh, what it was and paid on a second.
 * A screen reader reads it in full words (the label) as plain text beside the symbols it hides, as GlyphKey does,
 * because a name on a container whose content is all hidden is skipped by some readers' browse modes. Never a live
 * region, so the round refilling is not read aloud; the chime's caption already says a check happened. A success
 * brings one soft ring in titanium (a warmer one, the palette's amber, for a critical success, which the words also
 * say): opacity alone, once, at most once a second, and none under reduced motion. Its dot is the operator's: crimson.
 * A bonus or a windfall on the payout turns the second line amber and is named in it ('Bonus ×2'); a find adds a
 * third line naming what was found, for as long as the check is fresh. Under them, always, the work that repeats
 * (02_Define_The_Rules/grind.ts): the job in hand with its count and a thin bar of its share done, the run beside it
 * while there is one, and for as long as it is fresh the job just done or the mark just reached in white, in the
 * job's own line, so the chip's size does not change for it. The bar is titanium: the crimson is the XP's.
 * In a window too low for it (workFold: at 200 % text, one under 940 px tall) that part folds away, so the chip never
 * reaches down under Sloane's chip or the minimap for it; a check's own lines and the chips standing `above` this one
 * take their room first, so there the job makes way for as long as they show. It is still on the progress card and in
 * the chip's spoken words.
 */
function ProgressChip({ p, panel, muted, above = 0, onOpen }: { p: HudProgress; panel: string; muted: string; above?: number; onOpen?: () => void }) {
  const ring = useRef<HTMLSpanElement>(null)
  const cueAt = p.cueAt
  const young = p.cueAge <= GLOW_FRESH_MS
  useEffect(() => {
    const el = ring.current
    if (!el || cueAt < 0 || !young || CALM.matches()) return
    const now = performance.now()
    if (now - glowedAt < GLOW_GAP_MS) return
    glowedAt = now
    // Never cancelled: a ring still fading when the next check comes finishes its fade (it is short and holds no fill),
    // and the gap above decides whether a new one starts, so a soft ring never ends in a cut.
    el.animate([{ opacity: 0 }, { opacity: 1, offset: 0.3 }, { opacity: 0 }], { duration: GLOW_MS, easing: 'ease-out' })
    // Keyed on the check alone: the age only gates the first render that sees it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cueAt])
  // With a host to open it the chip is a button, and a click (the pointer free) opens the progress card.
  const Chip = onOpen ? 'button' : 'div'
  return (
    <Chip {...(onOpen ? { type: 'button' as const, onClick: onOpen } : {})} className={`relative flex max-w-full flex-col items-start px-3 py-1.5 text-left text-[11px] font-semibold tabular-nums ${onOpen ? 'pointer-events-auto focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-noir-crimson-tint' : ''} ${panel}`} data-hint="progress" data-fade={p.cue ? undefined : 'status'}>
      <span ref={ring} aria-hidden className={`pointer-events-none absolute -inset-px rounded-noir-panel opacity-0 ring-2 ${p.cue === 'critical' ? 'ring-noir-amber/80' : 'ring-noir-titanium-100/70'}`} />
      <span aria-hidden className="flex max-w-full items-center gap-2">
        <span className="h-2 w-2 shrink-0 rounded-full bg-noir-crimson" />
        <span className="truncate">{p.text}</span>
      </span>
      {p.cue && <span aria-hidden className={`max-w-full truncate pl-4 font-medium ${p.bonus ? 'text-noir-amber' : muted}`} data-bonus={p.bonus || undefined}>{p.delta ? `${p.cueText} · ${p.delta}` : p.cueText}</span>}
      {p.cue && p.found && <span aria-hidden className="max-w-full truncate pl-4 font-medium text-white" data-found>Found: {p.found}</span>}
      {p.job && (
        <span aria-hidden className="flex w-full max-w-full flex-col overflow-hidden pl-4" style={{ maxHeight: workFold(above, p.cue ? (p.found ? 2 : 1) : 0) }}
          data-hud="job" data-work={p.work ? '' : undefined}>
          <span className={`flex max-w-full items-baseline gap-2 font-medium ${p.work ? 'text-white' : muted}`}>
            <span className="min-w-0 truncate" data-job="line">{p.work || p.job}</span>
            {p.run && !p.work && <span className="shrink-0 text-noir-titanium-100" data-job="run">{p.run}</span>}
          </span>
          <span className="mt-0.5 block h-0.5 w-full overflow-hidden rounded-full bg-noir-divider" data-wallet="job">
            <span className="block h-full bg-noir-titanium-200" style={{ width: `${(p.jobShare * 100).toFixed(1)}%` }} />
          </span>
        </span>
      )}
      <span className="sr-only">{p.label}{p.jobSaid ? `. ${p.jobSaid}` : ''}{onOpen ? '. Open your progress' : ''}</span>
    </Chip>
  )
}

/**
 * The operator's standing as a line of a phone's header panel: the level and the credits, and under them the XP toward
 * the next level as a thin bar, the operator's crimson on the panel's divider. While a success is fresh the line says
 * what it paid instead, in white (amber for a critical success, and for a bonus or a windfall, whose multiple leads
 * the line: '×2 +40 XP, +300 credits'), and goes back to the standing: its box is the same either way while the
 * header's first row is the wider, so the header does not change size for a check. A screen reader reads the chip's own full words, as plain
 * text beside the symbols it hides; never a live region (ProgressChip says why). The bar's fill is square-ended inside
 * its rounded track: under high contrast every empty rounded mark is ringed as a status dot (index.css), and a ring
 * round a bar this thin would be all there was to see. Its box is a little under the status line's (19.75 px to
 * 20.5 px): on a phone held upright the header and the first walk's strip are all the column may hold beside the
 * minimap (the comment on the header says why), so while the strip stands there the status line steps aside for this
 * one (index.css, the rule on data-hud-row) and the header is no taller than it was without the standing. (A tap on
 * the header it stands in opens the progress card: the header's own button, in Hud.)
 * The work that repeats (grind.ts) shares this box, since there is no room for a line of its own: the bar's row is two
 * bars, the XP's in crimson and the job in hand's in titanium, and the line gives its place in turn, each for as long
 * as it is fresh: to what a check paid first, then to a job just done or a mark just reached ('Job done · +150
 * credits', in white), then to the job's count while it is moving ('Drive: 1,175 of 2,500 m', so it is seen ticking
 * up while the player drives or walks), and back to the standing once the player stops.
 */
function WalletLine({ p, muted }: { p: HudProgress; muted: string }) {
  const paid = p.cue !== null && p.delta !== ''
  const done = !paid && p.workBrief !== ''
  const moving = !paid && !done && p.jobFresh && p.job !== ''
  const tone = paid ? (p.cue === 'critical' || p.bonus ? 'text-noir-amber' : 'text-white') : done ? 'text-white' : muted
  return (
    <div className="mt-0.5 max-w-full text-[11px] leading-tight font-semibold tabular-nums" data-hint="wallet" data-cue={p.cue ?? undefined} data-bonus={(paid && p.bonus) || undefined}
      data-line={paid ? 'paid' : done ? 'done' : moving ? 'job' : 'standing'}>
      <div aria-hidden className={`truncate ${tone}`}>{paid ? (p.bonus ? `${p.bonus} ${p.delta}` : p.delta) : done ? p.workBrief : moving ? p.job : p.brief}</div>
      <div aria-hidden className="mt-0.5 flex w-full gap-1">
        <div className="h-0.5 min-w-0 flex-1 overflow-hidden rounded-full bg-noir-divider" data-wallet="xp">
          <div className="h-full bg-noir-crimson" style={{ width: `${(p.xp * 100).toFixed(1)}%` }} />
        </div>
        {p.job && (
          <div className="h-0.5 min-w-0 flex-1 overflow-hidden rounded-full bg-noir-divider" data-wallet="job">
            <div className="h-full bg-noir-titanium-200" style={{ width: `${(p.jobShare * 100).toFixed(1)}%` }} />
          </div>
        )}
      </div>
      <span className="sr-only">{p.label}{p.jobSaid ? `. ${p.jobSaid}` : ''}</span>
    </div>
  )
}

/** Posted-limit sign: the regulatory plate drawn on the glass, white numerals inside a titanium edge. */
function LimitSign({ small }: { small: boolean }) {
  return (
    <div className={`flex flex-col items-center justify-center rounded-noir-hairline border-2 border-noir-titanium-200 bg-noir-control text-white ${small ? 'h-10 w-8' : 'h-14 w-11'}`}>
      <div className={`${small ? 'text-[5px]' : 'text-[7px]'} leading-none font-bold`}>MAXIMUM</div>
      <div className={`${small ? 'text-sm' : 'text-lg'} leading-none font-bold`}>{LIMIT_KMH}</div>
    </div>
  )
}

/** The four shapes of a glyph, over the key cap's material (brand/tokens.css .noir-key: its fill, its hairline, its
 *  4 px corners): a key keeps the cap's corners, a face button is round, a stick is round in a thicker ring, a word is
 *  a pill. */
const GLYPH_SHAPE: Record<GlyphKind, string> = {
  key: 'min-w-[22px] px-1.5',
  button: 'w-[22px] rounded-full',
  stick: 'w-[22px] rounded-full border-2 border-noir-titanium-300',
  pill: 'rounded-full px-2',
}

/** Shapes that some platforms (Windows) draw as colour emoji unless asked for text presentation (U+FE0E). */
const EMOJI_CAPABLE = /[◀▶▲△○✕□]/gu

/** A control glyph drawn like the thing it names: keycap, round face button, stick, or text pill. Shared
 *  with the Concierge. Shapes are spelled out for screen readers ("✕" reads as "Cross"). */
export function GlyphKey({ glyph: g, kind }: { glyph: string; kind: GlyphKind }) {
  const spoken = spokenGlyph(g)
  return (
    <kbd className={`noir-key inline-flex h-[22px] shrink-0 items-center justify-center font-noir-text text-[11px] leading-none font-semibold whitespace-nowrap ${GLYPH_SHAPE[kind]}`}>
      {spoken === g ? g : (
        <>
          <span aria-hidden>{g.replace(EMOJI_CAPABLE, '$&\uFE0E')}</span>
          <span className="sr-only">{spoken}</span>
        </>
      )}
    </kbd>
  )
}

function MouseIcon() {
  return (
    <svg width="14" height="18" viewBox="0 0 14 18" fill="none" aria-hidden className="shrink-0 opacity-70">
      <rect x="1" y="1" width="12" height="16" rx="6" stroke="currentColor" strokeWidth="1.5" />
      <path d="M7 4v3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}

/** The procedural city's map around (x, z): the lake, the lots and parks, the street grid. */
/** The seed's workplaces, for the minimap (interiors.ts is pure and seeded: the same sixteen the city hollowed). */
let roomsFor: { seed: number; rooms: readonly Workplace[] } | null = null
function roomsOf(seed: number): readonly Workplace[] {
  if (roomsFor?.seed !== seed) roomsFor = { seed, rooms: workplaces(seed) }
  return roomsFor.rooms
}

/** The city's storefronts for a seed, kept like its rooms (storefronts.ts is pure, but there is no need to redo it each frame). */
let shopsFor: { seed: number; shops: readonly Shop[] } | null = null
function shopsOf(seed: number): readonly Shop[] {
  if (shopsFor?.seed !== seed) shopsFor = { seed, shops: shops(seed) }
  return shopsFor.shops
}

/** The map is one dark look, in the palette's own hexes (brand/tokens.css; a canvas takes no class): the field ink, the
 *  water ink-2 behind a titanium-600 shoreline, the built lots titanium-800 with the streets dark between them, a park
 *  ink-3 inside a thin line of the palette's go. `dark` is handed on to the lots' painters; it changes nothing. */
function cityMap(ctx: CanvasRenderingContext2D, x: number, z: number, dark: boolean, seed?: number, homes: readonly Home[] | null = null, owned = 0): void {
  const { pitch, lotHalf, roadHalf } = CITY
  // The lake beyond the seawall.
  ctx.fillStyle = '#0a0a0e'
  ctx.fillRect(x - 200, LAKE.shore, 400, 400)
  // Its shoreline: ink-2 on ink is a shade nobody sees, so the line says where the land ends.
  ctx.fillStyle = '#5a5a60'
  ctx.fillRect(x - 200, LAKE.shore, 400, 2)
  // Built lots, and the parks.
  for (let k = -1; k <= CITY.blocks; k++) {
    for (let m = -1; m <= CITY.blocks; m++) {
      const cx = (k + 0.5) * pitch, cz = (m + 0.5) * pitch
      if (Math.abs(cx - x) > 150 || Math.abs(cz - z) > 150) continue
      const d = districtOfLot(k, m)
      if (d === 'shore') continue
      ctx.fillStyle = d === 'park' ? '#121216' : '#2c2e36'
      ctx.beginPath()
      ctx.roundRect(cx - lotHalf, cz - lotHalf, lotHalf * 2, lotHalf * 2, 2)
      ctx.fill()
      if (d === 'park') {
        // The park's outline, inside its lot: the fill alone is a shade off the streets.
        ctx.save()
        ctx.globalAlpha = 0.6
        ctx.strokeStyle = '#3fcf8e'
        ctx.lineWidth = 1.5
        ctx.beginPath()
        ctx.roundRect(cx - lotHalf + 0.75, cz - lotHalf + 0.75, lotHalf * 2 - 1.5, lotHalf * 2 - 1.5, 1.25)
        ctx.stroke()
        ctx.restore()
      }
    }
  }
  // The indoor workplaces: the lot drawn as a room with the doorway open on its street front, its floor titanium-200
  // (interiors.ts drawRooms, which a region's map layer draws its rooms with too).
  if (seed !== undefined) drawRooms(ctx, roomsOf(seed), x, z, dark)
  // The storefronts, the same way, their floor the palette's amber (storefronts.ts drawShops).
  if (seed !== undefined) drawShops(ctx, shopsOf(seed), x, z, dark)
  // The homes, the same way: the player's own filled in the palette's go, one on sale an outline in titanium-100
  // (properties.ts drawHomes).
  if (homes) drawHomes(ctx, homes, x, z, dark, owned)
  // Roads: ink-3, a shade over the field, so the cars on them read (a parked car titanium-100, traffic titanium-400).
  ctx.fillStyle = '#121216'
  for (let i = 0; i <= CITY.blocks; i++) {
    ctx.fillRect(i * pitch - roadHalf, -10, roadHalf * 2, CITY_SIZE + 20)
    ctx.fillRect(-10, i * pitch - roadHalf, CITY_SIZE + 20, roadHalf * 2)
  }
}

/** Draws a region's map around (x, z) within a radius, on a context already in the engine's metres. */
export type MapLayer = (ctx: CanvasRenderingContext2D, x: number, z: number, radius: number, dark: boolean) => void

/**
 * Radar minimap, heading-up: rotated so the view direction points to the top. The canvas is always
 * 208 px; `ui` scales the arrow and the north marker so they stay legible when CSS shows it smaller.
 */
function Minimap({ s, dark, ui, className, layer = null, homes = null }: { s: SipocSnapshot; dark: boolean; ui: number; className: string; layer?: MapLayer | null; homes?: readonly Home[] | null }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const size = canvas.width
    const scale = size / 190 // pixels per metre: ~95 m radius
    const { x, z, viewYaw } = s.customer
    ctx.save()
    // The field: ink, by day and by night.
    ctx.fillStyle = '#050507'
    ctx.fillRect(0, 0, size, size)
    ctx.translate(size / 2, size / 2)
    // Rotate so the camera's forward (-sin yaw, -cos yaw) points to the top of the map.
    ctx.rotate(viewYaw)
    ctx.scale(scale, scale)
    ctx.translate(-x, -z)
    if (layer) layer(ctx, x, z, 150, dark)
    else cityMap(ctx, x, z, dark, s.process.seed, homes, s.customer.ownedHomes ?? 0)
    // Vehicles.
    for (const car of s.map) {
      if (Math.abs(car.x - x) > 150 || Math.abs(car.z - z) > 150) continue
      ctx.save()
      ctx.translate(car.x, car.z)
      ctx.rotate(-car.heading)
      // Yours in crimson; a parked car (nobody at its wheel: one you may take) in titanium-100, the brightest mark
      // after yours; traffic, which you only watch, in titanium-400.
      ctx.fillStyle = car.player ? '#e8203a' : car.parked ? '#e7e9ec' : '#8c8c90'
      ctx.beginPath()
      ctx.roundRect(-0.95, -2.3, 1.9, 4.6, 0.6)
      ctx.fill()
      ctx.restore()
    }
    // The first walk's marker: a double ring, drawn at the map's edge on the side it lies when it is farther than the map shows.
    const beacon = s.output.beacon
    if (beacon) {
      const dx = beacon.x - x, dz = beacon.z - z, far = Math.hypot(dx, dz)
      const k = far > BEACON_EDGE_M ? BEACON_EDGE_M / far : 1
      ctx.save()
      ctx.strokeStyle = BEACON_COLOR
      ctx.fillStyle = BEACON_COLOR
      ctx.lineWidth = 1.4
      ctx.beginPath()
      ctx.arc(x + dx * k, z + dz * k, 5, 0, Math.PI * 2)
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(x + dx * k, z + dz * k, 1.8, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }
    // The operator's pings: a ring per mark, its colour by what it asks, fading over its last seconds.
    for (const p of s.output.pings ?? []) {
      if (Math.abs(p.x - x) > 150 || Math.abs(p.z - z) > 150) continue
      ctx.save()
      ctx.globalAlpha = Math.max(0.25, Math.min(1, p.left / 3))
      ctx.strokeStyle = PING_COLOR[p.kind]
      ctx.fillStyle = PING_COLOR[p.kind]
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.arc(p.x, p.z, 3.2, 0, Math.PI * 2)
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(p.x, p.z, 1.1, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }
    ctx.restore()
    // Player arrow (points along the avatar's or car's heading relative to the view): crimson in a white outline, so
    // it reads on any block, a lit lot's floor included.
    ctx.save()
    ctx.translate(size / 2, size / 2)
    ctx.rotate(viewYaw - s.customer.heading + Math.PI)
    ctx.scale(ui, ui)
    ctx.fillStyle = '#e8203a'
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(0, -9)
    ctx.lineTo(7, 7)
    ctx.lineTo(0, 3)
    ctx.lineTo(-7, 7)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
    ctx.restore()
    // North marker on the rim.
    ctx.save()
    ctx.translate(size / 2, size / 2)
    ctx.rotate(viewYaw)
    ctx.fillStyle = '#e7e9ec'
    ctx.font = `600 ${Math.round(13 * ui)}px system-ui, sans-serif`
    ctx.textAlign = 'center'
    ctx.fillText('N', 0, -size / 2 + 18 * ui)
    ctx.restore()
  }, [s, dark, ui, layer, homes])
  return <canvas ref={ref} width={208} height={208} className={className} data-fade="map" />
}
