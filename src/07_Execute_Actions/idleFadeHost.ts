// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the quiet screen's hands on the page (the rule book is idleFade.ts): it reads where a
 * press landed and where the cursor rests, tells the rule book, and writes the answer where the stylesheet reads it:
 * `data-rest` on <html>, the groups at rest now (`data-rest="status map"`; present and empty while nothing rests, so
 * the attribute's being there says the quiet screen is in force), and `data-woke` on the one control a finger is on,
 * for as long as it is held and FADE.touchLingerMs more. Every piece that can rest carries `data-fade` with its group
 * (index.css fades it; nothing here sets an opacity).
 *
 * It listens on the window in the capture phase and passively, so it sees every press before the control that takes
 * it and can never hold one up or swallow it: the stick, the look area and the buttons work exactly as before, at rest
 * or lit. A press is read twice: by what took it (a control, or the bare city: the canvas or the look area), and by
 * the boxes of the resting pieces under the point, since the HUD's panels take no pointer and a finger on one lands on
 * the stick or the look area beneath.
 * What breaks if it is removed? The rule book has no page: nothing is ever written, and nothing rests.
 */
import { FADE, FADE_GROUPS, IdleFade, restAttribute, type FadeFacts, type FadeGroup } from './idleFade.ts'

export interface IdleFadeHost {
  /** The city's facts, a few times a second (idleFade.ts fadeFacts). */
  facts(f: FadeFacts): void
  /** Stops listening and takes every mark off the page: nothing rests. */
  dispose(): void
}

/** The bare city: a press that lands here and is a tap wakes everything. */
const CITY = 'canvas, [data-touch="look"]'

const isGroup = (v: string | undefined): v is FadeGroup => (FADE_GROUPS as readonly string[]).includes(v ?? '')

/** Starts the quiet screen on `win`'s page. */
export function mountIdleFade(win: Window): IdleFadeHost {
  const doc = win.document, root = doc.documentElement
  const fade = new IdleFade()
  const now = (): number => win.performance.now()
  let timer = 0
  let disposed = false

  /** Writes the groups at rest and asks again when the next one is due. */
  const apply = (): void => {
    if (disposed) return
    const t = now()
    const rest = restAttribute(fade.resting(t)) ?? ''
    if (root.getAttribute('data-rest') !== rest) root.setAttribute('data-rest', rest)
    win.clearTimeout(timer)
    const next = fade.next(t)
    // A frame past the time, so the group whose time it is has come to rest when asked.
    if (next !== null) timer = win.setTimeout(apply, Math.max(0, next - t) + 16)
  }

  /** The groups with a piece whose box holds the point, `pressed` (the control that took the press) and its parts aside. */
  const under = (x: number, y: number, pressed: Element | null = null): FadeGroup[] => {
    const out: FadeGroup[] = []
    for (const el of doc.querySelectorAll<HTMLElement>('[data-fade]')) {
      const g = el.dataset.fade
      if (!isGroup(g) || out.includes(g) || pressed?.contains(el)) continue
      const r = el.getBoundingClientRect()
      if (r.width > 0 && r.height > 0 && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) out.push(g)
    }
    return out
  }

  /** The control a pointer holds lit, and the timers that put a control back to rest after its finger left. */
  const held = new Map<number, Element>()
  const fading = new Map<Element, number>()
  const light = (id: number, el: Element): void => {
    const waiting = fading.get(el)
    if (waiting !== undefined) { win.clearTimeout(waiting); fading.delete(el) }
    el.setAttribute('data-woke', '')
    held.set(id, el)
  }
  const letGo = (id: number): void => {
    const el = held.get(id)
    if (!el) return
    held.delete(id)
    // Another finger still on the same control keeps it lit.
    for (const other of held.values()) if (other === el) return
    fading.set(el, win.setTimeout(() => { fading.delete(el); el.removeAttribute('data-woke') }, FADE.touchLingerMs))
  }

  const onDown = (e: PointerEvent): void => {
    const target = e.target instanceof Element ? e.target : null
    // The piece that rests and was pressed: the stick's zone (its base and its knob light together), or the control
    // itself. It is lit alone: its group stays at rest, so a thumb on the stick does not bring the buttons up.
    const piece = target?.closest('[data-touch="stick"]') ?? target?.closest('[data-fade]') ?? null
    if (piece) light(e.pointerId, piece)
    const hit = { control: !target?.matches(CITY), under: under(e.clientX, e.clientY, piece) }
    fade.press(e.pointerId, e.clientX, e.clientY, now(), hit, e.timeStamp)
    apply()
  }
  const onUp = (e: PointerEvent): void => {
    letGo(e.pointerId)
    if (fade.lift(e.pointerId, e.clientX, e.clientY, now(), e.timeStamp)) apply()
  }
  const onCancel = (e: PointerEvent): void => {
    letGo(e.pointerId)
    fade.drop(e.pointerId)
  }

  // A mouse that moves while it is not captured, no button down: read once a frame, however often it reports.
  let moved: { x: number; y: number } | null = null
  let frame = 0
  const onMove = (e: PointerEvent): void => {
    if (e.pointerType === 'touch' || e.buttons !== 0 || doc.pointerLockElement) return
    moved = { x: e.clientX, y: e.clientY }
    if (frame !== 0) return
    frame = win.requestAnimationFrame(() => {
      frame = 0
      if (!moved || doc.pointerLockElement) return
      fade.hover(under(moved.x, moved.y), now())
      moved = null
      apply()
    })
  }
  const onGone = (): void => {
    moved = null
    fade.hover(null, now())
    apply()
  }
  const onLock = (): void => { if (doc.pointerLockElement) onGone() }

  const opts = { capture: true, passive: true } as const
  win.addEventListener('pointerdown', onDown, opts)
  win.addEventListener('pointerup', onUp, opts)
  win.addEventListener('pointercancel', onCancel, opts)
  win.addEventListener('pointermove', onMove, opts)
  win.addEventListener('blur', onGone)
  doc.addEventListener('pointerlockchange', onLock)
  root.addEventListener('pointerleave', onGone)
  root.setAttribute('data-rest', '')

  return {
    facts(f: FadeFacts): void {
      fade.facts(f, now())
      apply()
    },
    dispose(): void {
      disposed = true
      win.clearTimeout(timer)
      if (frame !== 0) win.cancelAnimationFrame(frame)
      win.removeEventListener('pointerdown', onDown, opts)
      win.removeEventListener('pointerup', onUp, opts)
      win.removeEventListener('pointercancel', onCancel, opts)
      win.removeEventListener('pointermove', onMove, opts)
      win.removeEventListener('blur', onGone)
      doc.removeEventListener('pointerlockchange', onLock)
      root.removeEventListener('pointerleave', onGone)
      for (const id of fading.values()) win.clearTimeout(id)
      for (const el of new Set([...held.values(), ...fading.keys()])) el.removeAttribute('data-woke')
      held.clear()
      fading.clear()
      root.removeAttribute('data-rest')
    },
  }
}
