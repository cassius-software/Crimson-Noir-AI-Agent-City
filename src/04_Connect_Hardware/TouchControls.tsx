// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the touch Supplier for phones and tablets: a smoked-glass, thumb-sized
 * overlay with a floating virtual stick on the left (walk, or steer + throttle), drag on the right half to
 * turn the first-person head (yaw and pitch), and context buttons — Enter/Exit car when relevant, Run on
 * foot, Brake, Handbrake, Nitrous and Reset while driving, and Ping (a mark where the head looks) in both modes. A Menu
 * button beside them opens what a keyboard reaches with one key and a phone has no key for: the Ring-0 console (and
 * through it `ask`, the agents and every setting), the model file kept in this page (the browser's file picker), the
 * clock an hour back or on, ghost view, rain mode, the microphone, and hiding the HUD. Only its own controls take pointer events, so
 * the rest of the HUD stays click-through. The stick and the buttons rest with the quiet screen (its `controls` group;
 * 07_Execute_Actions/idleFade.ts, index.css): faded while no finger is on them, each lit while it is pressed and a
 * moment after, all of them when the buttons change (into or out of a car, a car in reach) or the city is tapped, and
 * pressed at rest exactly as when lit. After every layout it measures what it drew and judges it by the rule book
 * (touchLayout.ts: finger-sized, on the size ladder, clear of each other and of the system's swipe bands), and says
 * so in its `data-touch-layout` attribute, which the browser smoke test reads at every phone size.
 * What breaks if it is removed? Touch devices can neither move, look nor drive.
 *
 * Every control acts on pointer events, never on `click`: browsers synthesize a click only for a lone tap, so a
 * button pressed while the other thumb holds the stick would never fire. Every held control is owned by the pointer
 * that pressed it (touchLayout.ts PointerOwner): a second finger neither presses it again nor, lifting, lets it go.
 */
import { useCallback, useEffect, useReducer, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent } from 'react'
import type { Input, TouchButton } from './input.ts'
import { menuItems, menuText } from './menuItems.ts'
import { LanguageGlyph } from '../lang/LanguageGlyph.tsx'
import { tr } from '../lang/store.ts'
import { useLang } from '../lang/useLang.ts'
import { layoutAttribute, PointerOwner, stickCentreBounds, TOUCH, validateTouchLayout, type ControlKind, type ControlRect, type Viewport } from './touchLayout.ts'

const STICK = { zone: 184, base: 116, knob: 52, travel: 42, deadPx: 5 } as const

// What every thumb control and the stick's base are made of: the panel glass of brand/tokens.css, one glass each.
const GLASS = 'noir-glass'
// A control held or latched on (aria-pressed) and the Menu's button while its sheet is open (aria-expanded): the face
// fills crimson under white words, a state the corner of the eye reads. It sets no shadow, so the scan's halo holds.
const HELD = 'aria-pressed:border-white/20 aria-pressed:bg-noir-crimson-strong aria-pressed:text-white aria-expanded:border-white/20 aria-expanded:bg-noir-crimson-strong aria-expanded:text-white'
const CONTROL = 'pointer-events-auto touch-none select-none'

/** The safe-area insets as custom properties, so the layout judge can read them back (env() cannot be read from a script). */
const ROOT_STYLE: CSSProperties = {
  WebkitTouchCallout: 'none', WebkitUserSelect: 'none',
  ['--safe-top' as string]: 'env(safe-area-inset-top, 0px)', ['--safe-right' as string]: 'env(safe-area-inset-right, 0px)',
  ['--safe-bottom' as string]: 'env(safe-area-inset-bottom, 0px)', ['--safe-left' as string]: 'env(safe-area-inset-left, 0px)',
}

const KINDS: readonly ControlKind[] = ['tap', 'hold', 'menu', 'stick', 'look']
const px = (v: string) => { const n = parseFloat(v); return Number.isFinite(n) ? n : 0 }

/** The controls the layer drew, as the judge sees them: every element marked data-touch that has a size. */
function measureControls(layer: HTMLElement): ControlRect[] {
  const out: ControlRect[] = []
  for (const el of layer.querySelectorAll<HTMLElement>('[data-touch]')) {
    const kind = el.dataset.touch as ControlKind
    if (!KINDS.includes(kind)) continue
    const r = el.getBoundingClientRect()
    if (!(r.width > 0 && r.height > 0)) continue
    // The layout size, not the drawn one: a pressed pill is drawn at active:scale-95 and would measure 46 px.
    const w = el.offsetWidth || r.width, h = el.offsetHeight || r.height
    out.push({ name: el.getAttribute('aria-label') || el.textContent?.trim() || kind, kind, x: r.left + (r.width - w) / 2, y: r.top + (r.height - h) / 2, w, h })
  }
  return out
}

/** The viewport and the safe-area insets the layer's custom properties resolved to. */
function viewportOf(layer: HTMLElement): Viewport {
  const cs = getComputedStyle(layer)
  const side = (name: string) => px(cs.getPropertyValue(name))
  const fontScale = (px(getComputedStyle(document.documentElement).fontSize) || 16) / 16
  return { width: window.innerWidth, height: window.innerHeight, safe: { top: side('--safe-top'), right: side('--safe-right'), bottom: side('--safe-bottom'), left: side('--safe-left') }, fontScale }
}

/** Keeps a drag or a held button tracking the finger after it leaves the element (throws if already lifted). */
function capture(e: PointerEvent<HTMLElement>): void {
  try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* pointer already gone */ }
}

/**
 * A drag this element still owns. One whose capture was never taken or silently lost (its pointerup went
 * elsewhere) would otherwise block the control forever; such a stale drag may be taken over by a new finger.
 */
function owns(e: PointerEvent<HTMLElement>, id: number): boolean {
  try { return e.currentTarget.hasPointerCapture(id) } catch { return false }
}

const noMenu = (e: MouseEvent) => e.preventDefault()

/** What the menu reaches outside the input layer: the host owns the console and the HUD. */
export interface TouchMenuHost {
  /** Opens the Ring-0 console; called from the tap's click handler, so iOS raises the keyboard (TerminalHandle.open). */
  onConsole(): void
  /**
   * Opens the browser's file picker for the model file kept in this page; called from the tap's click handler, since a
   * browser opens its picker only inside a tap. Absent: the item is not shown (the host keeps no model file).
   */
  onModelFile?: () => void
  /** Opens the Garage's card (07_Execute_Actions/GarageCard.tsx); absent on foot (it opens at the wheel). */
  onGarage?: () => void
  /** Shows or hides the HUD (the H key). */
  onHud(): void
  hudVisible: boolean
  /** Ghost view and rain mode as the last snapshot reported them, so their items read On or Off. */
  ghost: boolean
  rain: boolean
  /** Enters or leaves the headset (WebXR), inside the tap; absent where no immersive session can be asked for. */
  onHeadset?: () => void
  headset?: boolean
  /** The microphone (microphone.ts) as the last snapshot reported it: open (true) or not, so its item reads On or Off. */
  mic?: boolean
  /** High contrast (07_Execute_Actions/access.ts) in force now, and its switch; without the switch there is no item. */
  contrast?: boolean
  onContrast?: () => void
  /** The glass solid now (07_Execute_Actions/access.ts solidGlass), and its switch; without the switch there is no item. */
  solidGlass?: boolean
  onSolidGlass?: () => void
  /** The text size of every card, percent, and the step to the next size; without the step there is no item. */
  textScale?: number
  onTextScale?: () => void
  /** The quiet screen's switch as it is set (07_Execute_Actions/access.ts `fade`), and the switch; without it there is no item. */
  fade?: boolean
  onFade?: () => void
  /** The overlays' zoom (the text size times the screen's fit, 07_Execute_Actions/screenFit.ts), which the Menu's sheet is drawn at. */
  zoom?: number
  /** The step to the next language (src/lang/browser.ts cycleLanguage); without it there is no item. */
  onLanguage?: () => void
}

interface Props { input: Input; driving: boolean; nearVehicle: boolean; menu?: TouchMenuHost }

export function TouchControls({ input, driving, nearVehicle, menu }: Props) {
  if (!input.touch) return null
  return <TouchLayer input={input} driving={driving} nearVehicle={nearVehicle} menu={menu} />
}

function TouchLayer({ input, driving, nearVehicle, menu }: Props) {
  const [, rerender] = useReducer((n: number) => n + 1, 0)
  // Bumped when the window loses focus or the page is hidden: the controls remount, dropping every drag and hold.
  const [epoch, reset] = useReducer((n: number) => n + 1, 0)
  // The open Menu's sheet stands beside the button that opened it (null: closed).
  const [menuAt, setMenuAt] = useState<DOMRect | null>(null)
  const closeMenu = useCallback(() => setMenuAt(null), [])
  // Getting in or out of a car, or a remount, moves the button: the sheet closes (a turn of the phone closes it too,
  // MenuSheet). Adjusted while rendering, from the values seen last, so it never shows a frame beside nothing.
  const [menuFor, setMenuFor] = useState({ driving, epoch })
  if (menuFor.driving !== driving || menuFor.epoch !== epoch) {
    setMenuFor({ driving, epoch })
    setMenuAt(null)
  }

  // Buttons that unmount mid-press never see their pointerup: release what this mode was holding.
  useEffect(() => () => {
    input.setTouchButton('brake', false)
    input.setTouchButton('handbrake', false)
    input.setTouchButton('nitrous', false)
  }, [input, driving])
  useEffect(() => () => input.setTouchStick(0, 0), [input])

  // Pointer-ups and cancels are not guaranteed when focus or the page goes away mid-press.
  useEffect(() => {
    const release = () => {
      input.setTouchStick(0, 0)
      input.setTouchButton('brake', false)
      input.setTouchButton('handbrake', false)
      input.setTouchButton('nitrous', false)
      reset()
    }
    const onVisibility = () => { if (document.visibilityState === 'hidden') release() }
    window.addEventListener('blur', release)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('blur', release)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [input])

  // Where the buttons stand, for Sloane's card (Concierge.tsx), which keeps clear of them: --touch-top is the height
  // from the screen's foot to the buttons' top edge, --touch-left the width from its right edge to their left edge.
  // And where the stick's zone begins, for the HUD's chips above it on a phone held upright (Hud.tsx FOOT_LIFTED):
  // --touch-stick-top, the height from the screen's foot to the zone's top edge.
  // The same pass measures every control and judges the layout (touchLayout.ts), into data-touch-layout on the layer:
  // on mount, on every resize, whenever the cluster changes size, and when the buttons change with the mode.
  const cluster = useRef<HTMLDivElement>(null)
  const layer = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = cluster.current, root = layer.current
    if (!el || !root) return
    const page = document.documentElement.style
    const publish = () => {
      const r = el.getBoundingClientRect()
      page.setProperty('--touch-top', `${Math.round(window.innerHeight - r.top)}px`)
      page.setProperty('--touch-left', `${Math.round(window.innerWidth - r.left)}px`)
      const stick = root.querySelector<HTMLElement>('[data-touch="stick"]')
      if (stick) page.setProperty('--touch-stick-top', `${Math.round(window.innerHeight - stick.getBoundingClientRect().top)}px`)
      root.setAttribute('data-touch-layout', layoutAttribute(validateTouchLayout(measureControls(root), viewportOf(root))))
    }
    publish()
    const watch = typeof ResizeObserver === 'function' ? new ResizeObserver(publish) : null
    watch?.observe(el)
    window.addEventListener('resize', publish)
    return () => {
      watch?.disconnect()
      window.removeEventListener('resize', publish)
      page.removeProperty('--touch-top')
      page.removeProperty('--touch-left')
      page.removeProperty('--touch-stick-top')
    }
  }, [epoch, driving, nearVehicle])

  const run = input.touchHeld('run')
  const press = (fn: () => void) => () => { input.engageTouch(); fn() }
  // The Menu rides with the action buttons, never over them, the stick, Sloane's chip or the speedometer, at any phone
  // size: on foot above Ping and Run (beside Enter car near one), at the wheel just before Ping (in landscape the row
  // above the brakes reads Menu, Ping, Reset, Exit car; beside the brakes it would meet the speedometer, which stands
  // between the thumbs on a short phone, and above the column it would meet the chip). Held upright on a phone under
  // 376 px across, the rows that would reach over the stick's zone stand as columns instead.
  const menuButton = menu && <MenuButton open={menuAt !== null} onToggle={(at) => { input.engageTouch(); setMenuAt((o) => (o ? null : at)) }} />

  return (
    <>
      <div ref={layer} className="pointer-events-none absolute inset-0 z-10 select-none" style={ROOT_STYLE}>
        <LookZone key={`look-${epoch}`} input={input} />
        <Stick key={`stick-${epoch}`} input={input} />
        <div
          key={`buttons-${epoch}`}
          ref={cluster}
          className="pointer-events-none absolute flex flex-col items-end gap-3"
          style={{ right: `calc(env(safe-area-inset-right, 0px) + ${TOUCH.insetX}px)`, bottom: `calc(env(safe-area-inset-bottom, 0px) + ${TOUCH.insetY}px)` }}
        >
          {driving ? (
            <div className="flex flex-col items-end gap-3">
              {/* A column in portrait: as a row, Ping would sit over the stick's zone on a phone held upright. Under
                  376 px across, Reset and Exit car share a row above the brakes, which stand one over the other. In
                  landscape under 600 px across (a 568 px phone) the row closes up to 8 px gaps, the least two targets may
                  keep (touchLayout.ts), so it ends clear of the stick's zone with the cluster 24 px in from the edge.
                  The Nitrous button is written three times and drawn once (NITROUS_AT): left of the handbrake, and
                  on a phone held upright beside Exit car or, under 376 px across, beside Ping. */}
              <div className="flex gap-3 portrait:flex-col portrait:items-end landscape:max-[600px]:gap-2">
                <div className="flex items-center gap-3 portrait:max-[376px]:gap-2 landscape:max-[600px]:gap-2">
                  {menuButton}
                  <TapButton label="Ping" onTap={press(() => input.press('ping'))} />
                  <HoldButton label="Nitrous" size={NITROUS_AT.ping} button="nitrous" input={input} />
                </div>
                <div className="flex gap-3 portrait:flex-col portrait:items-end portrait:max-[376px]:flex-row landscape:max-[600px]:gap-2">
                  <TapButton label="Reset" onTap={press(() => input.press('reset'))} />
                  <div className="flex items-center gap-3">
                    <TapButton label="Exit car" onTap={press(() => input.press('interact'))} />
                    <HoldButton label="Nitrous" size={NITROUS_AT.exit} button="nitrous" input={input} />
                  </div>
                </div>
              </div>
              <div className={`flex items-end gap-3 portrait:max-[376px]:flex-col ${BRAKE_ROW_TIGHT}`}>
                <HoldButton label="Nitrous" size={NITROUS_AT.row} button="nitrous" input={input} />
                <HoldButton label="Handbrake" soft={4} size={BRAKE_SIZE.handbrake} button="handbrake" input={input} />
                <HoldButton label="Brake" size={BRAKE_SIZE.brake} button="brake" input={input} />
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-end gap-3">
              <div className="flex items-end gap-3 portrait:max-[376px]:flex-col-reverse">
                {menuButton}
                {nearVehicle && <TapButton label="Enter car" tap="enter" onTap={press(() => input.press('interact'))} />}
              </div>
              <div className="flex items-end gap-3 portrait:max-[376px]:flex-col">
                <TapButton label="Ping" round onTap={press(() => input.press('ping'))} />
                <TapButton
                  label="Run"
                  pressed={run}
                  round
                  onTap={() => { input.setTouchButton('run', !input.touchHeld('run')); rerender() }}
                />
              </div>
            </div>
          )}
        </div>
      </div>
      {menu && menuAt && <MenuSheet input={input} host={menu} at={menuAt} onClose={closeMenu} />}
    </>
  )
}

/**
 * Right half: drag to turn the head — the view follows the finger like a mouse (right turns right, up looks
 * up) at Input's first-person touch sensitivity. One finger at a time; the others belong to the stick and
 * buttons. A mouse press on a touch laptop is not a finger: it is left alone (moving the mouse puts the whole overlay
 * away, Input.mouseHidesTouch), so the mouse keeps its own look. On a tablet whose primary pointer is the finger the
 * overlay stays, and there a mouse or trackpad drag looks like a finger's.
 */
function LookZone({ input }: { input: Input }) {
  const look = useRef<{ id: number; x: number; y: number } | null>(null)
  const end = (e: PointerEvent<HTMLDivElement>) => { if (look.current?.id === e.pointerId) look.current = null }
  return (
    <div
      aria-hidden
      data-touch="look"
      className={`${CONTROL} absolute top-0 right-0 bottom-0 w-1/2`}
      onPointerDown={(e) => {
        if ((e.pointerType === 'mouse' && input.mouseHidesTouch) || (look.current && owns(e, look.current.id))) return
        capture(e)
        look.current = { id: e.pointerId, x: e.clientX, y: e.clientY }
        input.engageTouch()
      }}
      onPointerMove={(e) => {
        const l = look.current
        if (!l || l.id !== e.pointerId) return
        input.touchLook(e.clientX - l.x, e.clientY - l.y)
        l.x = e.clientX
        l.y = e.clientY
      }}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
      onContextMenu={noMenu}
    />
  )
}

/** Floating stick: the base jumps to where the thumb lands inside its zone, the knob follows within `travel`. */
function Stick({ input }: { input: Input }) {
  const zone = useRef<HTMLDivElement>(null)
  const base = useRef<HTMLDivElement>(null)
  const knob = useRef<HTMLDivElement>(null)
  const drag = useRef<{ id: number; cx: number; cy: number; bx: number; by: number } | null>(null)

  const place = (bx: number, by: number, kx: number, ky: number) => {
    if (base.current) base.current.style.transform = `translate(${bx}px, ${by}px)`
    if (knob.current) knob.current.style.transform = `translate(${bx + kx}px, ${by + ky}px)`
  }
  const move = (x: number, y: number) => {
    const d = drag.current
    if (!d) return
    const dx = x - d.cx, dy = y - d.cy
    const len = Math.hypot(dx, dy)
    const k = len > STICK.travel ? STICK.travel / len : 1
    place(d.bx, d.by, dx * k, dy * k)
    const mag = len <= STICK.deadPx ? 0 : Math.min(1, (len - STICK.deadPx) / (STICK.travel - STICK.deadPx))
    input.setTouchStick(len > 0 ? (dx / len) * mag : 0, len > 0 ? (-dy / len) * mag : 0)
  }
  const end = (e: PointerEvent<HTMLDivElement>) => {
    if (drag.current?.id !== e.pointerId) return
    drag.current = null
    place(0, 0, 0, 0)
    input.setTouchStick(0, 0)
  }
  const half = STICK.zone / 2, r = STICK.base / 2

  return (
    <div
      ref={zone}
      aria-hidden
      data-touch="stick"
      className={`${CONTROL} absolute`}
      style={{
        left: `calc(env(safe-area-inset-left, 0px) + ${TOUCH.stickInset}px)`,
        bottom: `calc(env(safe-area-inset-bottom, 0px) + ${TOUCH.stickInset}px)`,
        width: STICK.zone,
        height: STICK.zone,
      }}
      onPointerDown={(e) => {
        if ((e.pointerType === 'mouse' && input.mouseHidesTouch) || !zone.current || (drag.current && owns(e, drag.current.id))) return
        capture(e)
        const rect = zone.current.getBoundingClientRect()
        // The base jumps to the thumb, but never into the swipe band at the screen's edge (touchLayout.ts).
        const b = stickCentreBounds(rect)
        const cx = Math.max(b.minX, Math.min(b.maxX, e.clientX))
        const cy = Math.max(b.minY, Math.min(b.maxY, e.clientY))
        drag.current = { id: e.pointerId, cx, cy, bx: cx - (rect.left + half), by: cy - (rect.top + half) }
        input.engageTouch()
        move(e.clientX, e.clientY)
      }}
      onPointerMove={(e) => { if (drag.current?.id === e.pointerId) move(e.clientX, e.clientY) }}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
      onContextMenu={noMenu}
    >
      {/* The base and the knob rest each on its own (data-fade, index.css): the zone round them is no glass, and an
          opacity on it would cut the base off from the city it blurs. */}
      <div
        ref={base}
        data-fade="controls"
        className={`absolute rounded-full ${GLASS}`}
        style={{ left: half - r, top: half - r, width: STICK.base, height: STICK.base }}
      />
      <div
        ref={knob}
        data-fade="controls"
        className="absolute rounded-full border border-noir-titanium-600 bg-noir-titanium-100"
        style={{ left: half - STICK.knob / 2, top: half - STICK.knob / 2, width: STICK.knob, height: STICK.knob }}
      />
    </div>
  )
}

/**
 * The round Menu button among the action buttons; it reports where it stands, for its sheet. Opens on pointerdown, like the buttons beside it: a browser makes a click only of a lone tap, so a click would never
 * come while the other thumb holds the stick. A click with no press before it (keyboard or assistive activation) also
 * toggles it.
 */
function MenuButton({ open, onToggle }: { open: boolean; onToggle: (at: DOMRect) => void }) {
  useLang()
  const pointerAt = useRef(-1e9)
  const stamp = (e: PointerEvent<HTMLButtonElement>) => { pointerAt.current = e.timeStamp }
  return (
    <button
      type="button"
      aria-label={tr('menu.label')}
      aria-expanded={open}
      aria-haspopup="menu"
      data-touch="menu"
      data-fade="controls"
      onPointerDown={(e) => {
        stamp(e)
        if (e.pointerType !== 'mouse' || e.button === 0) onToggle(e.currentTarget.getBoundingClientRect())
      }}
      onPointerUp={stamp}
      onPointerCancel={stamp}
      onClick={(e) => { if (e.timeStamp - pointerAt.current > 600) onToggle(e.currentTarget.getBoundingClientRect()) }}
      onContextMenu={noMenu}
      className={`${CONTROL} flex h-12 w-12 shrink-0 flex-col items-center justify-center gap-[5px] rounded-full ${GLASS} ${HELD}`}
    >
      <span className="block h-[2px] w-5 rounded-full bg-current" />
      <span className="block h-[2px] w-5 rounded-full bg-current" />
      <span className="block h-[2px] w-5 rounded-full bg-current" />
    </button>
  )
}

/** The sheet's width with its padding and border (its items are at least 148 px), for where it fits. */
const SHEET_W = 172

/**
 * The keyboard's one-key actions for a phone, in a sheet that opens upward from the Menu button's foot, to its left, or,
 * where there is no room to its left (a narrow phone held upright), upward from the button's top with their right edges
 * aligned, or 8 px in from the screen's left edge where the button stands too far left for that: it never runs off the
 * screen (its height is capped to the room above, and it scrolls past that; its items keep their height), and it leaves
 * the button showing. Its items act on `click`, a whole tap: the console's has to,
 * since iOS raises the keyboard only for a focus made while the tap is handled, and the model file's too, since a
 * browser opens its file picker only while a tap is handled. The clock items leave the sheet open
 * for another hour; the rest close it, as does a tap anywhere else (that tap lands on a backdrop and does nothing more;
 * the click that ends the tap which opened the sheet lands there too, and is not a tap on it) and a turn of the phone,
 * which moves the button.
 */
function MenuSheet({ input, host, at, onClose }: { input: Input; host: TouchMenuHost; at: DOMRect; onClose: () => void }) {
  useEffect(() => {
    window.addEventListener('resize', onClose)
    return () => window.removeEventListener('resize', onClose)
  }, [onClose])
  const pressed = useRef(false)
  const act = (fn: () => void, close = true) => () => {
    input.engageTouch()
    fn()
    if (close) onClose()
  }
  // Its words come from the catalogs: drawn again when the player switches language.
  useLang()
  const items = menuItems(host, input)
  // The sheet takes the text size like every card (its layer is in .ui-zoom: a list of words, unlike the thumb-sized
  // buttons), so the window's pixels it is placed by are divided by the zoom, and it is that much wider. The zoom is
  // the page's own (on a screen larger than 1920 by 1080 more than the text size alone).
  const zoom = Math.max(1, host.zoom ?? (host.textScale ?? 100) / 100)
  const beside = at.left - 12 - SHEET_W * zoom >= 8
  const unzoom = (px: number): string => `calc(${px}px / var(--ui-zoom, 1))`
  const sheet: CSSProperties = beside
    ? {
        right: unzoom(Math.max(8, window.innerWidth - at.left + 12)),
        bottom: unzoom(Math.max(8, window.innerHeight - at.bottom)),
        maxHeight: `calc((${Math.round(at.bottom)}px - max(12px, env(safe-area-inset-top, 0px))) / var(--ui-zoom, 1))`,
      }
    : {
        // Above the button, its right edge on the button's, unless the button stands so far left that the sheet would
        // run past the screen's left edge (the Menu of a narrow phone at the wheel, with Ping and Nitrous to its
        // right): then it stands 8 px in from that edge.
        right: unzoom(Math.max(8, Math.min(window.innerWidth - at.right, window.innerWidth - 8 - SHEET_W * zoom))),
        bottom: unzoom(Math.max(8, window.innerHeight - at.top + 12)),
        maxHeight: `calc((${Math.round(at.top - 12)}px - max(12px, env(safe-area-inset-top, 0px))) / var(--ui-zoom, 1))`,
      }
  // Its own layer above the HUD cards, the Concierge (z-30) and the first walk's card (z-[1050], onboarding/FirstWalk.tsx,
  // whose console stage sends the visitor here), below the onboarding (z-[1100]) and the console: an open sheet must not
  // hide under a card on a short landscape screen, and its backdrop closes it on a tap anywhere else, a card included.
  return (
    <div className="ui-zoom pointer-events-none absolute inset-0 z-[1060] select-none" style={ROOT_STYLE}>
      <div
        aria-hidden
        className={`${CONTROL} absolute inset-0`}
        onPointerDown={() => { pressed.current = true }}
        onClick={() => { if (pressed.current) onClose() }}
        onContextMenu={noMenu}
      />
      <div role="menu" aria-label={tr('menu.label')} style={sheet} className="noir-glass-card pointer-events-auto absolute flex touch-pan-y flex-col gap-1.5 overflow-y-auto overscroll-contain rounded-noir-panel p-2 select-none">
        {items.map((it) => (
          <button
            key={it.id}
            type="button"
            role={it.on === undefined ? 'menuitem' : 'menuitemcheckbox'}
            aria-checked={it.on}
            data-menu-item={it.id}
            onClick={act(it.run, !it.keep)}
            onContextMenu={noMenu}
            className="noir-control pointer-events-auto h-11 min-w-[148px] shrink-0 touch-pan-y rounded-noir-control px-[15px] text-left text-[13px] font-semibold tracking-tight select-none"
          >
            {it.icon === 'language' && <LanguageGlyph />}
            {menuText(it)}
          </button>
        ))}
      </div>
    </div>
  )
}

/**
 * Fires on pointerdown (any finger, even while another holds the stick). The click a pointer press produces
 * afterwards is ignored; a click with no press before it (keyboard or assistive activation) fires.
 */
function TapButton({ label, onTap, pressed, round, tap }: { label: string; onTap: () => void; pressed?: boolean; round?: boolean; /** Names the button for the first walk's lent hand (index.css data-touch-tap). */ tap?: string }) {
  /** Event time of this button's latest pointer down/up/cancel: a click right after one is that press's echo. */
  const pointerAt = useRef(-1e9)
  const stamp = (e: PointerEvent<HTMLButtonElement>) => { pointerAt.current = e.timeStamp }
  const shape = round
    ? 'flex h-[76px] w-[76px] items-center justify-center [--fade-tint:250ms]'
    : 'h-12 min-w-[88px] px-5 motion-safe:active:scale-95'
  return (
    <button
      type="button"
      aria-pressed={pressed}
      data-touch="tap"
      data-touch-tap={tap}
      data-fade="controls"
      onPointerDown={(e) => {
        stamp(e)
        if (e.pointerType !== 'mouse' || e.button === 0) onTap()
      }}
      onPointerUp={stamp}
      onPointerCancel={stamp}
      onClick={(e) => { if (e.timeStamp - pointerAt.current > 600) onTap() }}
      onContextMenu={noMenu}
      className={`${CONTROL} ${shape} rounded-full text-[13px] font-semibold tracking-tight ${GLASS} ${HELD}`}
    >
      {label}
    </button>
  )
}

/**
 * The brakes' sizes, their words' size and whether they are drawn (full class strings, so Tailwind sees them): 72 and
 * 84 px, and 64 and 72 px on a short screen (the HUD's and Sloane's short query), where the row above them would
 * otherwise reach up to Sloane's chip under the minimap on a phone in landscape. On a short screen under 600 px across
 * the handbrake is the 48 px a finger needs, its word on two lines: with the Nitrous button beside it, the row still
 * ends clear of the speedometer, which stands between the thumbs there (Hud.tsx FOOT_CENTRE).
 */
const BRAKE_SIZE = {
  handbrake: 'flex size-[72px] text-[11px] [@media(max-height:499px)_and_(min-width:600px)]:size-16 [@media(max-height:499px)_and_(max-width:599.98px)]:size-12 [@media(max-height:499px)_and_(max-width:599.98px)]:text-[10px]',
  brake: 'flex size-[84px] text-[13px] [@media(max-height:499px)]:size-[72px]',
} as const
/** On a short screen under 640 px across the brakes' row closes up to 8 px gaps, the least two targets may keep. */
const BRAKE_ROW_TIGHT = '[@media(max-height:499px)_and_(max-width:639.98px)]:gap-2'

/**
 * The Nitrous button's three places, of which one is drawn at any size (the other two take no room, so the judge and
 * a finger meet one button). `row`: left of the handbrake, 72 px, 64 on a short screen, and 48 on a short screen
 * under 640 px across, where the speedometer stands between the thumbs. Held upright under 480 px across, three
 * brakes in a row would reach over the stick's zone, and a third in their column would lift the cluster into
 * Sloane's chip on a short phone: there the button is 48 px and rides with the pills, widening and lifting nothing
 * that was tuned without it. `exit`: beside Exit car, over the brake. `ping`: under 376 px across, where Reset shares
 * Exit car's row, beside Ping. At 48 px its word is 10 px, so it stays inside the ring in a wide typeface.
 */
const NITROUS_AT = {
  row: 'flex size-[72px] text-[11px] portrait:max-[480px]:hidden [@media(max-height:499px)_and_(min-width:640px)]:size-16 [@media(max-height:499px)_and_(max-width:639.98px)]:size-12 [@media(max-height:499px)_and_(max-width:639.98px)]:text-[10px]',
  exit: 'hidden size-12 text-[10px] portrait:min-[376px]:max-[480px]:flex',
  ping: 'hidden size-12 text-[10px] portrait:max-[376px]:flex',
} as const

/**
 * Down while the finger that pressed it is on it; pointer capture keeps it down when the thumb slides off the edge.
 * The pressing pointer owns it (PointerOwner): a second finger landing on it is ignored, and its lifting lets nothing
 * go, so two thumbs never cancel each other's holds; the owner's lift, cancel or lost capture releases it.
 */
function HoldButton({ label, size, button, input, soft }: { label: string; /** Its size, its words' size and its display (flex, or hidden where it is not drawn). */ size: string; button: TouchButton; input: Input; /** Where the word may break when the button is narrower than it (a count of letters). */ soft?: number }) {
  const [down, setDown] = useState(false)
  const owner = useRef<PointerOwner | null>(null)
  const own = () => (owner.current ??= new PointerOwner())
  const set = (on: boolean) => {
    setDown(on)
    input.setTouchButton(button, on)
  }
  const release = (e: PointerEvent<HTMLButtonElement>) => { if (own().release(e.pointerId)) set(false) }
  return (
    <button
      type="button"
      aria-pressed={down}
      data-touch="hold"
      data-fade="controls"
      onPointerDown={(e) => {
        const o = own()
        // A finger whose capture was never taken or silently lost would hold the button for good: it is taken over.
        if (o.held && !owns(e, o.id)) { o.clear(); set(false) }
        if (!o.claim(e.pointerId)) return
        capture(e)
        set(true)
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
      onContextMenu={noMenu}
      className={`${CONTROL} ${size} items-center justify-center rounded-full text-center leading-tight font-semibold tracking-tight ${GLASS} ${HELD}`}
    >
      <span>{soft ? <>{label.slice(0, soft)}<wbr />{label.slice(soft)}</> : label}</span>
    </button>
  )
}
