// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the Garage's card: the operator's builds (carBuild.ts), one a body style, edited by
 * section (paint, wheels, stance, body, lights, vinyl, performance), with the workshop's price list (carShop.ts) on every option
 * it sells. At the wheel of a stopped car the city's own camera circles that car while the card is open, and every
 * choice is worn at once: an option that is free or owned is kept there and then; one the workshop still holds is
 * tried on (the car shows it, nothing is saved) and stands in the Waiting list with its level and price, where Buy
 * takes it through the one purse every shop uses and keeps it. On foot, or for another body style than the car at
 * the wheel, the card draws the build from the side (carBlueprint.ts) instead. Presets, a drawn build, the car as it
 * came and a build code (paste one to wear it, copy yours to share it) work on the whole build; what such a build
 * asks for that is not owned waits the same way. The room the card leaves is a stage: a drag, the arrow keys or a
 * pad's right stick turn the camera, and the card tells the host where the middle of that room is, so the car stands
 * beside the card and not behind it. Esc, the close button, Done or a pad's east button puts it away; the try-on
 * goes with it. The Performance section opens with the dyno (DynoPanel.tsx): what the build looked at is worth, in
 * a power curve and in times, against the car as it came.
 * What breaks if it is removed? Builds can only be made at the console (`car`), and nothing shows the parts for sale.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { VEHICLE_KINDS, type VehicleKind } from './car.ts'
import {
  BUILD_GROUPS, BUILD_PRESETS, BUILD_SLOTS, BUILD_SLOT_NAMES, STOCK, buildFromSeed, fitBuild, formatBuildCode, isStock, optionName, optionsFor, parseBuildCode,
  sameBuild, withBuildSlot, type Build, type BuildGroup, type BuildSlot,
} from './carBuild.ts'
import { blueprint } from './carBlueprint.ts'
import { DynoPanel } from './DynoPanel.tsx'
import { buyLines, fitOwned, heldBy, lineFor, ownsWith, quote, totalOf, whyNot, withoutLine, type CarLine } from './carShop.ts'
import { GATE, credits } from './storeCatalog.ts'
import type { Purse } from './shopkeeper.ts'
import type { Garage } from '../05_Observe_Environment/garageStore.ts'
import { padEdges, padsFor, readPads, usePadNav } from './padNav.ts'

type KindId = VehicleKind['id']

export interface GarageCardProps {
  /** Show the card (the host passes false while the veil covers the page, the console is open or the city is halted). */
  visible: boolean
  /** The one purse the page buys through (shopkeeper.ts): its level, its credits, its purchase gate. */
  purse: Purse
  /** The kept builds, one a body style. */
  garage: Garage
  /** The car at the wheel: its body style, and whether the city's camera circles it now; null on foot. */
  car: { kind: KindId; showroom: boolean } | null
  /** Show `build` on body style `kind`'s car without keeping it; null puts the kept build back. */
  onTry: (kind: KindId, build: Build | null) => void
  /** Keep `build` for body style `kind` (the host saves it and the car wears it). */
  onKeep: (kind: KindId, build: Build) => void
  /** Turn the camera that circles the car: radians round it, metres up. */
  onTurn?: (turn: number, lift: number) => void
  /** Where the middle of the room the card leaves is, from the middle of the screen: −1 … 1 across and up. */
  onFrame?: (x: number, y: number) => void
  /** Which pads may press the card (in split screen only player 1's); absent: every pad. */
  padFrom?: (padIndex: number) => boolean
  onClose: () => void
}

/** What stands on the card's glass (brand/tokens.css): the wardrobe card's and the storefronts' (Customizer.tsx, StoreCard.tsx). */
const T = Object.freeze({
  muted: 'text-noir-titanium-300',
  rule: 'border-noir-divider',
  pill: 'noir-control min-h-[var(--noir-hit)] min-w-[var(--noir-hit)]',
  locked: 'border-dashed text-noir-titanium-300 opacity-100 hover:text-noir-titanium-100 active:text-noir-titanium-100',
  buy: 'noir-control min-h-[var(--noir-hit)] min-w-[var(--noir-hit)] border-noir-crimson text-white',
  ring: 'ring-white ring-offset-noir-ink',
  field: 'noir-field aria-invalid:border-noir-crimson',
  refused: 'text-noir-crimson-bright',
  warn: 'text-noir-amber',
  primary: 'noir-button-primary',
})
const LABEL = 'flex min-h-[var(--noir-hit)] w-24 shrink-0 items-center'
const LABEL_SWATCH = 'flex min-h-7 w-24 shrink-0 items-center pointer-coarse:min-h-10'
/** A swatch: its own colour in a hairline, 28px under a mouse and 40px under a finger (Customizer.tsx SWATCH). */
const SWATCH = 'h-7 w-7 overflow-hidden rounded-full border border-noir-control-edge pointer-coarse:h-10 pointer-coarse:w-10 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-noir-crimson-tint'

/** The camera's turn for a drag across the stage (rad a CSS px), its lift (m a px), a key's step and a pad stick's rate (a second at full tilt). */
const TURN = Object.freeze({ drag: 0.008, lift: 0.01, key: 0.22, keyLift: 0.2, stick: 2.2, stickLift: 1.6, dead: 0.18 })
/** The pad buttons the card reads itself (usePadNav has the south button and the d-pad): east and Menu close, the shoulders change section. */
const BTN = Object.freeze({ b: 1, lb: 4, rb: 5, menu: 9 })
const BUTTONS: readonly number[] = Object.freeze(Object.values(BTN))

const hex6 = (n: number): string => `#${(n & 0xffffff).toString(16).padStart(6, '0')}`
const kindName = (kind: KindId): string => VEHICLE_KINDS.find((k) => k.id === kind)?.name ?? kind
/** The slots a section shows for a body style: the ones with more than one option that fits it. */
function slotsOf(group: BuildGroup, kind: KindId): BuildSlot[] {
  return BUILD_SLOT_NAMES.filter((s) => BUILD_SLOTS[s].group === group && optionsFor(kind, s).length > 1)
}
/** A line's lock in words: its level and price, and why it cannot be bought now, if it cannot. */
function lockWords(line: CarLine, purse: Purse): string {
  const verdict = quote(line, purse)
  return `level ${line.level}, ${credits(line.price)}${verdict === GATE.bought ? '' : `: ${whyNot(line, verdict, purse.credits())}`}`
}

function LockGlyph() {
  return (
    <svg aria-hidden viewBox="0 0 10 12" className="inline-block h-2.5 w-2.5 shrink-0 align-[-1px]" fill="currentColor" data-lock-glyph>
      <path d="M2.5 5V3.5a2.5 2.5 0 0 1 5 0V5h.5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H2a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zm1.2 0h2.6V3.5a1.3 1.3 0 0 0-2.6 0z" />
    </svg>
  )
}

/** The build from the side (carBlueprint.ts), on the same mid-titanium plate the wardrobe's previews stand on. */
function SideDrawing({ kind, build }: { kind: KindId; build: Build }) {
  const p = blueprint(kind, build)
  const { x0, x1, y0, y1 } = p.box
  // The drawing's y grows upward and an SVG's downward: every y is mirrored about the box's top.
  const Y = (y: number): number => y1 - y
  return (
    <svg viewBox={`${x0} 0 ${x1 - x0} ${y1 - y0}`} className="block h-28 w-full rounded-noir-control border border-noir-control-edge bg-noir-titanium-400" role="img" aria-label={`${kindName(kind)} from the side`} data-drawing={kind}>
      {p.glow && <ellipse cx={(x0 + x1) / 2} cy={Y(0.02)} rx={(x1 - x0) * 0.4} ry={0.09} fill={p.glow} opacity={0.75} data-glow />}
      <line x1={x0} x2={x1} y1={Y(0)} y2={Y(0)} stroke="#050507" strokeWidth={0.02} />
      {p.shapes.map((s, i) => (
        <polygon key={i} points={s.points.map(([x, y]) => `${x},${Y(y)}`).join(' ')} fill={s.fill} stroke="#050507" strokeWidth={0.015} strokeLinejoin="round" data-part={s.part} />
      ))}
      {p.wheels.map((w, i) => (
        <g key={i} data-wheel>
          <circle cx={w.x} cy={Y(w.y)} r={w.tyre} fill="#0b0b0d" />
          <circle cx={w.x} cy={Y(w.y)} r={w.rim} fill={w.fill} stroke="#050507" strokeWidth={0.015} />
          <circle cx={w.x} cy={Y(w.y)} r={w.rim * 0.22} fill="#0b0b0d" />
        </g>
      ))}
    </svg>
  )
}

export function GarageCard({ visible, purse, garage, car, onTry, onKeep, onTurn, onFrame, padFrom, onClose }: GarageCardProps) {
  const cardRef = useRef<HTMLElement>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  // The purse's every change (a purchase here, at a shop or from the console) redraws the card.
  const [, setVersion] = useState(0)
  useEffect(() => purse.subscribe(() => setVersion((v) => v + 1)), [purse])
  const [kind, setKind] = useState<KindId>(car?.kind ?? 'sedan')
  const [tab, setTab] = useState<BuildGroup>('Paint')
  // The build looked at where it asks for something not owned (a try-on); null: the kept build is what shows.
  const [draft, setDraft] = useState<Build | null>(null)
  const [said, setSaid] = useState('')
  const [code, setCode] = useState('')
  const [codeBad, setCodeBad] = useState(false)

  // Every visit opens on the car at the wheel (on foot: the body style it last showed), with nothing tried on.
  const wasVisible = useRef(false)
  useEffect(() => {
    if (visible && !wasVisible.current) {
      if (car) setKind(car.kind)
      setDraft(null)
      setSaid('')
      setCode('')
      setCodeBad(false)
    }
    wasVisible.current = visible
  }, [visible, car])

  const kept = garage[kind] ?? STOCK
  const shown = draft ?? kept
  const owns = ownsWith(purse)
  const held = heldBy(shown, owns)
  const atWheel = car !== null && car.kind === kind

  /** `next` looked at: what of it is free or owned is kept at once, and the rest is a try-on. */
  const put = useCallback((next: Build, note = '') => {
    const fitted = fitBuild(next, kind)
    const keep = fitOwned(fitted, garage[kind] ?? STOCK, ownsWith(purse))
    const waiting = heldBy(fitted, ownsWith(purse)).length > 0
    if (!sameBuild(keep, garage[kind] ?? STOCK)) onKeep(kind, keep)
    setDraft(waiting ? fitted : null)
    onTry(kind, waiting ? fitted : null)
    setSaid(note)
  }, [kind, garage, purse, onKeep, onTry])

  const pickKind = (step: number) => {
    const i = VEHICLE_KINDS.findIndex((k) => k.id === kind)
    const next = VEHICLE_KINDS[(i + step + VEHICLE_KINDS.length) % VEHICLE_KINDS.length].id
    // A try-on belongs to the body style it was made on: it comes off with the change.
    if (draft) onTry(kind, null)
    setDraft(null)
    setSaid('')
    setKind(next)
    if (slotsOf(tab, next).length === 0) setTab('Paint')
  }
  const set = (slot: BuildSlot, value: number) => {
    const next = withBuildSlot(shown, slot, value, kind)
    if (!next) return
    const line = lineFor(slot, value)
    put(next, line && !owns(line) ? `${line.name}: trying it on (${lockWords(line, purse)})` : '')
  }
  const buy = (lines: readonly CarLine[]) => {
    const results = buyLines(lines, purse)
    const bought = results.filter((r) => r.verdict === GATE.bought)
    const refused = results.find((r) => r.verdict !== GATE.bought && r.verdict !== GATE.owned)
    put(shown, refused ? refused.message
      : bought.length === 1 ? bought[0].message
        : `${bought.length} parts bought for ${credits(totalOf(bought.map((r) => r.line)))}; ${credits(purse.credits())} left`)
  }
  const wearCode = () => {
    const parsed = parseBuildCode(code)
    if (!parsed) { setCodeBad(true); setSaid('Not a build code: CN- and groups of five letters and digits.'); return }
    setCodeBad(false)
    setCode('')
    put(parsed, 'Build code worn.')
  }
  const copyCode = () => {
    const text = formatBuildCode(kept)
    // The clipboard is the browser's to give: where it refuses, the code stands in the field to be copied by hand.
    const done = (ok: boolean) => { setCode(text); setCodeBad(false); setSaid(ok ? `Copied ${text}` : `Your code: ${text}`) }
    try { void navigator.clipboard.writeText(text).then(() => done(true), () => done(false)) } catch { done(false) }
  }

  // Esc puts the card away, and the arrows turn the camera (captured, so the game's own key handling never sees them
  // while the card has the keyboard); never from a field, whose caret the arrows move.
  useEffect(() => {
    if (!visible) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); return }
      const el = e.target as HTMLElement | null
      if (!onTurn || (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA'))) return
      const turn = e.key === 'ArrowLeft' ? -TURN.key : e.key === 'ArrowRight' ? TURN.key : 0
      const lift = e.key === 'ArrowUp' ? TURN.keyLift : e.key === 'ArrowDown' ? -TURN.keyLift : 0
      if (turn === 0 && lift === 0) return
      e.preventDefault(); e.stopPropagation()
      onTurn(turn, lift)
    }
    window.addEventListener('keydown', onKey, true)
    cardRef.current?.focus()
    return () => window.removeEventListener('keydown', onKey, true)
  }, [visible, onClose, onTurn])

  // A pad: the south button and the d-pad are usePadNav's; here east and Menu close, the shoulders change section and
  // the right stick turns the camera.
  usePadNav(cardRef, visible, padFrom)
  const tabRef = useRef(tab)
  const kindRef = useRef(kind)
  useEffect(() => { tabRef.current = tab; kindRef.current = kind }, [tab, kind])
  useEffect(() => {
    if (!visible) return
    let raf = 0
    let prev: Set<string> | null = null
    let last = performance.now()
    const poll = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      const pads = padsFor(readPads(), padFrom)
      const { held: down, down: edges } = padEdges(prev ?? new Set(), pads, BUTTONS)
      const first = prev === null
      prev = down
      if (!first) {
        if (edges.has(BTN.b) || edges.has(BTN.menu)) { onClose(); return }
        const step = edges.has(BTN.rb) ? 1 : edges.has(BTN.lb) ? -1 : 0
        if (step !== 0) {
          const tabs = BUILD_GROUPS.filter((g) => slotsOf(g, kindRef.current).length > 0)
          setTab(tabs[(tabs.indexOf(tabRef.current) + step + tabs.length) % tabs.length] ?? 'Paint')
        }
      }
      if (onTurn) {
        let x = 0, y = 0
        for (const p of pads) {
          if (!p) continue
          const ax = p.axes[2] ?? 0, ay = p.axes[3] ?? 0
          if (Math.abs(ax) > Math.abs(x)) x = ax
          if (Math.abs(ay) > Math.abs(y)) y = ay
        }
        const tx = Math.abs(x) > TURN.dead ? x : 0, ty = Math.abs(y) > TURN.dead ? y : 0
        if (tx !== 0 || ty !== 0) onTurn(tx * TURN.stick * dt, -ty * TURN.stickLift * dt)
      }
      raf = requestAnimationFrame(poll)
    }
    raf = requestAnimationFrame(poll)
    return () => cancelAnimationFrame(raf)
  }, [visible, padFrom, onClose, onTurn])

  // Where the middle of the room the card leaves is: left of a card that stands on the right, above one that stands
  // along the bottom (a phone). Told again whenever the window or the card changes size.
  useLayoutEffect(() => {
    if (!visible || !onFrame) return
    const tell = () => {
      const root = rootRef.current, card = cardRef.current
      if (!root || !card) return
      const all = root.getBoundingClientRect(), box = card.getBoundingClientRect()
      if (all.width <= 0 || all.height <= 0) return
      const beside = box.left - all.left, above = box.top - all.top
      // The larger room wins: beside the card in a wide window, above it in a tall one.
      if (beside * all.height >= above * all.width) onFrame(beside / all.width - 1, 0)
      else onFrame(0, 1 - above / all.height)
    }
    tell()
    const watch = typeof ResizeObserver === 'function' ? new ResizeObserver(tell) : null
    if (watch) { if (rootRef.current) watch.observe(rootRef.current); if (cardRef.current) watch.observe(cardRef.current) }
    window.addEventListener('resize', tell)
    return () => { watch?.disconnect(); window.removeEventListener('resize', tell); onFrame(0, 0) }
  }, [visible, onFrame])

  // The stage: a drag turns the camera (one pointer at a time; a second finger is left alone).
  const drag = useRef<{ id: number; x: number; y: number } | null>(null)
  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!onTurn || drag.current) return
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY }
    try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* a pointer already gone */ }
  }
  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId || !onTurn) return
    onTurn(-(e.clientX - d.x) * TURN.drag, (e.clientY - d.y) * TURN.lift)
    d.x = e.clientX; d.y = e.clientY
  }
  const onUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (drag.current?.id === e.pointerId) drag.current = null
  }

  if (!visible) return null
  const tabs = BUILD_GROUPS.filter((g) => slotsOf(g, kind).length > 0)
  const showing = tabs.includes(tab) ? tab : 'Paint'
  const total = totalOf(held)
  const affordable = held.filter((l) => quote(l, purse) === GATE.bought)

  const optionRow = (slot: BuildSlot) => {
    const spec = BUILD_SLOTS[slot]
    const options = optionsFor(kind, slot)
    const palette = 'palette' in spec ? spec.palette : null
    const current = shown[slot]
    return (
      <div key={slot} className="mb-2 flex items-start gap-3" data-slot={slot}>
        <div className={`${palette ? LABEL_SWATCH : LABEL} text-[11px] font-semibold tracking-wider uppercase ${T.muted}`}>{spec.label}</div>
        <div className={`flex min-w-0 flex-1 flex-wrap items-center ${palette ? 'gap-2' : 'gap-1.5'}`} role="radiogroup" aria-label={spec.label}>
          {options.map((v) => {
            const on = v === current
            const line = lineFor(slot, v)
            const lock = line && !owns(line) ? line : null
            const name = optionName(slot, v)
            const hex = palette && v > 0 ? palette[v - 1]?.hex ?? null : null
            if (hex !== null) {
              return (
                <button key={v} type="button" role="radio" aria-checked={on} aria-label={name} title={name} onClick={() => set(slot, v)} style={{ backgroundColor: hex6(hex) }} className={`${SWATCH}${on ? ` ring-2 ring-offset-2 ${T.ring}` : ''}`} data-option={v} />
              )
            }
            return (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={on}
                title={lock ? `${name}: ${lockWords(lock, purse)}` : undefined}
                onClick={() => set(slot, v)}
                className={`rounded-full px-2.5 py-0.5 text-[12px] capitalize ${T.pill}${lock ? ` ${T.locked}` : ''}`}
                data-option={v}
                data-locked={lock ? lock.index : undefined}
              >
                {lock && <><LockGlyph />{' '}</>}
                {name}
                {lock && <span className="ml-1 normal-case">· L{lock.level} · {credits(lock.price)}</span>}
              </button>
            )
          })}
        </div>
      </div>
    )
  }

  return (
    <div ref={rootRef} className="ui-zoom pointer-events-none absolute inset-0 z-30 flex items-end justify-end p-4 font-noir-text text-[13px] antialiased sm:items-center" data-garage-root>
      {/* The stage: the room the card leaves, where a drag turns the camera round the car. */}
      {onTurn && atWheel && car?.showroom && (
        <div className="pointer-events-auto absolute inset-0 cursor-grab touch-none active:cursor-grabbing" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} aria-hidden data-garage-stage />
      )}
      <aside
        ref={cardRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="false"
        aria-label="Garage"
        data-garage={kind}
        data-garage-tab={showing}
        // On a phone the card leaves the car its room above; the Performance section changes nothing the eye can see
        // on the car, so there the card takes that room for its dyno and its parts.
        className={`pointer-events-auto relative flex max-h-[min(44rem,100%)] w-[min(27rem,100%)] flex-col rounded-noir-panel noir-glass-card outline-none ${showing === 'Performance' ? 'max-sm:max-h-[90%]' : 'max-sm:max-h-[58%]'}`}
      >
        <div className="flex items-start gap-3 px-5 pt-4">
          <div className="min-w-0 flex-1">
            <div className="text-base font-semibold leading-tight">Garage</div>
            <p className={`mt-1 text-[12px] leading-snug ${T.muted}`}>
              {atWheel
                ? 'Every choice is on your car at once. A part is bought once and fits every car of yours that can take it.'
                : car
                  ? `You sit in a ${kindName(car.kind).toLowerCase()}: this build is worn by the next ${kindName(kind).toLowerCase()} you take.`
                  : 'One build a body style: the next car of that style you take wears it.'}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className={`shrink-0 rounded-full px-2.5 py-1 text-[12px] ${T.pill}`}>×</button>
        </div>

        <div className="mx-5 mt-3 flex items-baseline justify-between gap-2 rounded-noir-control border border-noir-control-edge bg-noir-control px-3 py-2" data-purse>
          <span className="font-semibold">Level {purse.level()} · {credits(purse.credits())}</span>
          <span className={`text-[11px] ${T.muted}`}>Your civic credits</span>
        </div>

        <div className="mt-3 flex items-center gap-2 px-5" data-row="style">
          <button type="button" onClick={() => pickKind(-1)} aria-label="Previous body style" className={`rounded-full px-2.5 py-0.5 text-[12px] ${T.pill}`} data-action="style-previous">‹</button>
          <div className="min-w-0 flex-1 text-center" aria-live="polite">
            <div className="truncate font-semibold leading-tight" data-style-name>{kindName(kind)}</div>
            <div className={`text-[11px] ${T.muted}`}>{atWheel ? 'At the wheel' : isStock(kept) ? 'As it came' : 'Your build'}</div>
          </div>
          <button type="button" onClick={() => pickKind(1)} aria-label="Next body style" className={`rounded-full px-2.5 py-0.5 text-[12px] ${T.pill}`} data-action="style-next">›</button>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-1.5 px-5" role="tablist" aria-label="Sections" data-row="tabs">
          {tabs.map((g) => (
            <button key={g} type="button" role="tab" aria-selected={showing === g} onClick={() => setTab(g)} className={`rounded-full px-2.5 py-0.5 text-[12px] ${T.pill}`} data-tab={g}>{g}</button>
          ))}
        </div>

        <div className="mt-2 min-h-0 flex-1 overflow-y-auto px-5 pb-2">
          {!(atWheel && car?.showroom) && <div className="mb-3"><SideDrawing kind={kind} build={shown} /></div>}
          {showing === 'Performance' && <DynoPanel kind={kind} build={shown} trying={held.length > 0} />}
          {slotsOf(showing, kind).map(optionRow)}

          <details className="mt-1" data-group="whole">
            <summary className={`cursor-pointer rounded-noir-hairline text-[11px] leading-[var(--noir-hit)] font-semibold uppercase tracking-wide focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-noir-crimson-tint ${T.muted}`}>Whole build</summary>
            <div className="flex flex-wrap items-center gap-1.5" data-row="presets">
              {BUILD_PRESETS.map((p) => (
                <button key={p.id} type="button" onClick={() => put(p.build, `${p.name}: worn`)} className={`rounded-full px-2.5 py-0.5 text-[12px] ${T.pill}`} data-preset={p.id}>{p.name}</button>
              ))}
              <button type="button" onClick={() => put(buildFromSeed(Math.floor(Math.random() * 0x7fffffff), kind), 'A drawn build: worn')} className={`rounded-full px-2.5 py-0.5 text-[12px] ${T.pill}`} data-action="random">Surprise me</button>
            </div>
            <form onSubmit={(e) => { e.preventDefault(); wearCode() }} className="mt-2 flex items-center gap-1.5" data-row="code">
              <input
                value={code}
                onChange={(e) => { setCode(e.target.value); setCodeBad(false) }}
                maxLength={64}
                placeholder="CN-…"
                aria-label="A build code"
                aria-invalid={codeBad || undefined}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                className={`min-w-0 flex-1 px-2 py-0.5 text-[12px] ${T.field}`}
              />
              <button type="submit" className={`rounded-full px-2.5 py-0.5 text-[12px] ${T.pill}`} data-action="code-wear">Wear</button>
              <button type="button" onClick={copyCode} className={`rounded-full px-2.5 py-0.5 text-[12px] ${T.pill}`} data-action="code-copy">Copy mine</button>
            </form>
          </details>
        </div>

        {held.length > 0 && (
          <div className={`max-h-40 shrink-0 overflow-y-auto border-t px-5 py-2 max-sm:max-h-24 ${T.rule}`} data-waiting={held.length}>
            <div className="flex items-center justify-between gap-2">
              <span className={`text-[11px] font-semibold uppercase tracking-wide ${T.warn}`}>Waiting · {credits(total)}</span>
              {held.length > 1 && (
                <button type="button" onClick={() => buy(held)} disabled={affordable.length === 0} className={`rounded-full px-3 py-0.5 text-[12px] font-semibold ${affordable.length > 0 ? T.buy : `${T.pill} cursor-not-allowed`}`} data-action="buy-all">Buy all</button>
              )}
            </div>
            <ul>
              {held.map((line) => {
                const verdict = quote(line, purse)
                return (
                  <li key={line.index} className={`flex items-center gap-2 border-b py-1 last:border-b-0 ${T.rule}`} data-line={line.index} data-verdict={verdict}>
                    <div className="min-w-0 flex-1">
                      <div className="leading-tight">{line.name}</div>
                      <div className={`text-[11px] leading-snug ${T.muted}`}>Level {line.level} · {credits(line.price)}{verdict !== GATE.bought && <> · <span data-why>{whyNot(line, verdict, purse.credits())}</span></>}</div>
                    </div>
                    <button type="button" onClick={() => put(withoutLine(shown, kept, line, owns))} className={`rounded-full px-2.5 py-0.5 text-[12px] ${T.pill}`} data-action="take-off">Take off</button>
                    <button type="button" onClick={() => buy([line])} disabled={verdict !== GATE.bought} className={`rounded-full px-3 py-0.5 text-[12px] font-semibold ${verdict === GATE.bought ? T.buy : `${T.pill} cursor-not-allowed`}`} data-action="buy">Buy</button>
                  </li>
                )
              })}
            </ul>
          </div>
        )}

        <p className={`min-h-[1.25rem] shrink-0 px-5 text-[12px] ${codeBad ? T.refused : T.muted}`} role="status" aria-live="polite" data-said>{said}</p>
        <div className={`flex items-center justify-between gap-2 border-t px-5 py-3 ${T.rule}`}>
          <button type="button" onClick={() => put(STOCK, 'Back to the car as it came.')} disabled={isStock(shown)} className={`rounded-full px-2.5 py-0.5 text-[12px] ${T.pill}${isStock(shown) ? ' cursor-not-allowed' : ''}`} data-action="reset">As it came</button>
          <span className={`min-w-0 flex-1 text-center text-[11px] ${T.muted}`}>{held.length > 0 ? 'Trying on: not kept unless bought' : atWheel && car?.showroom ? 'Drag, the arrows or the right stick turn the camera' : ''}</span>
          <button type="button" onClick={onClose} className={`shrink-0 ${T.primary}`} data-action="done">Done</button>
        </div>
      </aside>
    </div>
  )
}
