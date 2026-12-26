// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the rule book of the quiet screen: which parts of the interface rest (fade to a
 * ghost of themselves, still in their places and still pressed like any other time) once nothing needs them, and what
 * brings each back. A phone 360 px across held the header, the minimap, Sloane's chip, the stick and up to six buttons
 * at full strength all the time, and at the wheel a speedometer and a toast besides; a person looked at the interface
 * and through gaps at the city. Now the city is the picture and the interface comes up when it has something to say or
 * is asked.
 *
 * The parts rest in five groups, each with its own level (brand/tokens.json `glass.rest`): `status` (the header, the
 * readout, the on-foot line, the standing), `map` (the minimap), `speed` (the speedometer), `controls` (the stick and
 * the thumb buttons) and `guide` (Sloane's chip). A group is up for FADE.arriveMs when the city first shows and each
 * time the HUD is shown again, and for FADE.lingerMs after anything wakes it:
 *
 * - its own news (`facts`): another district (status, map), getting into or out of a car (everything: the buttons are
 *   other buttons), a car coming into reach (controls: Enter car has appeared), a ping placed or the first walk's
 *   marker (map), the clock set an hour on or back (status), another kind of controller in the hands (everything: the
 *   glyphs changed), Sloane's card settling into her chip (guide);
 * - a press on it (`press`): a finger or a click that lands on a resting panel's box wakes that panel's group, though
 *   the panel itself takes no pointer and the stick or the look area under it takes the touch as ever;
 * - a tap on the city (`press` then `lift` in FADE.tapMs within FADE.tapPx, on no control): everything, the way a
 *   video's controls come back; a click with the mouse captured is the same tap (under the lock a press does nothing
 *   in the city), so the captured mouse has its way to glance at everything too;
 * - a mouse that moves while it is not captured (`hover`): everything, and whatever lies under the cursor stays up
 *   while the cursor rests on it.
 *
 * Some things hold a group up for as long as they last: driving over the posted limit and a nitrous tank that burns
 * (speed: the tank's gauge rides the speedometer's foot), the pad's menu (everything: a pad has no way to press a
 * panel, so its menu button is its way to see them all), the cursor resting on a panel. A control that is pressed is
 * lit by the host for as long as it is held and a moment more (FADE.touchLingerMs), alone: holding the stick does not
 * light the buttons. Walking, looking and steering are not news, so the interface rests while the city is played.
 *
 * What never rests is not in a group at all: a card that is read, a prompt that is there because it applies now (Enter
 * vehicle, Browse, Talk), a toast, the captions, the recording's chip, an open microphone's light, ghost view's and
 * render off's chips. High contrast, single-switch scanning, the dwell click and the player's own switch (access.ts
 * `fade`) turn the whole thing off: nothing rests. Pure: no DOM here (idleFadeHost.ts reads the page for it), so every
 * rule runs in a Node test.
 * What breaks if it is removed? Nothing rests: every panel and button stands at full strength over the city for good.
 */
import { TRAFFIC } from '../02_Define_The_Rules/civic.ts'
import type { SipocSnapshot } from '../05_Observe_Environment/telemetry.ts'

/** The groups, in the order `data-rest` lists them. */
export const FADE_GROUPS = ['status', 'map', 'speed', 'controls', 'guide'] as const
export type FadeGroup = (typeof FADE_GROUPS)[number]

export const FADE = Object.freeze({
  /** How long a group stays up after it was last woken. */
  lingerMs: 4000,
  /** How long everything stays up once the city first shows, and when the HUD is shown again: time to read it once. */
  arriveMs: 8000,
  /** How long one control stays lit after the finger leaves it (the host's, per control). */
  touchLingerMs: 1200,
  /** A tap: down and up within this long, having moved no farther than this. Longer or farther is a look or a hold. */
  tapMs: 300,
  tapPx: 12,
  /** How far over the posted limit holds the speedometer up, km/h (the needle wavers a little at the limit). */
  speedingKmh: 2,
  /** A clock that moved this many minutes between two snapshots was set (the clock keys step an hour), not run. */
  clockJumpMin: 30,
})

/** The posted limit, km/h, as the HUD's sign shows it. */
export const FADE_LIMIT_KMH = Math.round(TRAFFIC.speedLimit * 3.6)

/** What the rule book reads of the city, a few times a second (fadeFacts builds it from the HUD's snapshot). */
export interface FadeFacts {
  /**
   * The HUD is on screen: H has not hidden it. (Hidden, its panels are not drawn at all; the thumb controls still are,
   * and rest by the same rules.) The quiet screen itself starts only once the boot veil is gone (App.tsx), so nothing
   * is at rest under the veil as it lifts.
   */
  readonly shown: boolean
  readonly mode: 'foot' | 'vehicle'
  /** A car in reach on foot: the touch layer's Enter car button is up. */
  readonly near: boolean
  /** The district's name, without the street corner that follows it. */
  readonly district: string
  /** Over the posted limit. */
  readonly speeding: boolean
  /** The driven car's nitrous burns: its gauge on the speedometer is being read. */
  readonly burning: boolean
  /** The newest ping's id (0 without one), and whether the first walk's marker is up. */
  readonly ping: number
  readonly beacon: boolean
  /** The clock in minutes of the day, or −1 where it cannot be read. */
  readonly minute: number
  /** The kind of controller whose glyphs the HUD shows (keyboard, a pad's family, touch). */
  readonly family: string
  /** The pad's menu is open (the touch Menu's button is lit by its own aria-expanded). */
  readonly menu: boolean
  /** Sloane's card is open (not her chip). */
  readonly guideOpen: boolean
}

/** Minutes of the day from the HUD's clock ("17:05"), or −1. */
export function clockMinute(clock: string): number {
  const m = /^(\d{1,2}):(\d{2})/.exec(clock)
  if (!m) return -1
  const h = Number(m[1]), min = Number(m[2])
  return h < 24 && min < 60 ? h * 60 + min : -1
}

/** The facts of one snapshot; `shown`, `menu` and `guideOpen` are the host's own. */
export function fadeFacts(s: SipocSnapshot, host: { shown: boolean; menu: boolean; guideOpen: boolean }): FadeFacts {
  const driving = s.input.mode === 'vehicle'
  return {
    shown: host.shown,
    mode: driving ? 'vehicle' : 'foot',
    near: !driving && Boolean(s.input.nearVehicle),
    district: s.customer.district.split(' · ')[0],
    speeding: driving && s.customer.speedKmh > FADE_LIMIT_KMH + FADE.speedingKmh,
    burning: driving && s.customer.nitrous?.burning === true,
    ping: s.output.pings?.at(-1)?.id ?? 0,
    beacon: s.output.beacon !== undefined,
    minute: clockMinute(s.customer.clock),
    family: s.supplier.glyphs,
    menu: host.menu,
    guideOpen: host.guideOpen,
  }
}

/** What a press landed on, as the host reads it off the page. */
export interface FadeHit {
  /** It landed on something that is itself pressed (a thumb control, the stick, a chip, a card's button): not a tap on the city. */
  readonly control: boolean
  /**
   * The groups with a piece under the point that did not take the press itself (a panel takes no pointer; its box is
   * what counts). The control that took it is lit by the host, alone, and is not listed here.
   */
  readonly under: readonly FadeGroup[]
}

const ALL: readonly FadeGroup[] = FADE_GROUPS

/** The rule book, running: fed the facts, the presses and the clock, it says which groups rest now and when to ask again. */
export class IdleFade {
  /** Each group is up until this time (ms, the caller's clock). */
  private readonly until: Record<FadeGroup, number> = { status: 0, map: 0, speed: 0, controls: 0, guide: 0 }
  /** What holds groups up while it lasts, by its name. */
  private readonly holds = new Map<string, readonly FadeGroup[]>()
  private was: FadeFacts | null = null
  /** Presses that may yet be taps on the city, by pointer. */
  private readonly taps = new Map<number, { x: number; y: number; at: number }>()

  /** Wakes `groups` for `ms` from `now` (never shortening what a group already has). */
  wake(groups: readonly FadeGroup[], now: number, ms: number = FADE.lingerMs): void {
    for (const g of groups) this.until[g] = Math.max(this.until[g], now + ms)
  }

  /** Holds `groups` up under `name` until it is let go; holding again under the same name replaces the groups. */
  hold(name: string, groups: readonly FadeGroup[]): void {
    if (groups.length > 0) this.holds.set(name, groups)
    else this.holds.delete(name)
  }

  /** Lets `name` go: what it held lingers from `now` like anything woken. */
  release(name: string, now: number): void {
    const held = this.holds.get(name)
    if (!held) return
    this.holds.delete(name)
    this.wake(held, now)
  }

  /** The city's facts at `now`: whatever changed since the last ones is news for its groups. */
  facts(f: FadeFacts, now: number): void {
    const was = this.was
    this.was = f
    if (f.shown && !was?.shown) this.wake(ALL, now, FADE.arriveMs)
    if (was) {
      if (f.mode !== was.mode || f.family !== was.family) this.wake(ALL, now)
      if (f.district !== was.district) this.wake(['status', 'map'], now)
      if (f.near && !was.near) this.wake(['controls'], now)
      if ((f.ping !== was.ping && f.ping !== 0) || (f.beacon && !was.beacon)) this.wake(['map'], now)
      if (f.minute >= 0 && was.minute >= 0) {
        const step = Math.abs(f.minute - was.minute)
        if (Math.min(step, 1440 - step) >= FADE.clockJumpMin) this.wake(['status'], now)
      }
      if (!f.guideOpen && was.guideOpen) this.wake(['guide'], now)
    }
    if (f.speeding) this.hold('speeding', ['speed'])
    else this.release('speeding', now)
    if (f.burning) this.hold('burning', ['speed'])
    else this.release('burning', now)
    if (f.menu) this.hold('menu', ALL)
    else this.release('menu', now)
  }

  /**
   * A pointer went down: a resting panel under it wakes, and off every control it may be a tap on the city. `stamp` is
   * when the finger touched (the event's own time), which is not `now` on a phone that draws five frames a second: the
   * page hears of the touch a frame later, and of the lift a frame after that, so a tap is measured between the two
   * stamps and never between the two hearings.
   */
  press(id: number, x: number, y: number, now: number, hit: FadeHit, stamp: number = now): void {
    if (hit.under.length > 0) this.wake(hit.under, now)
    if (hit.control) this.taps.delete(id)
    else this.taps.set(id, { x, y, at: stamp })
  }

  /** The pointer came up (at `stamp`, the event's own time): a tap on the city wakes everything. True when it was one. */
  lift(id: number, x: number, y: number, now: number, stamp: number = now): boolean {
    const t = this.taps.get(id)
    this.taps.delete(id)
    if (!t || stamp - t.at > FADE.tapMs || Math.hypot(x - t.x, y - t.y) > FADE.tapPx) return false
    this.wake(ALL, now)
    return true
  }

  /** The pointer was taken away (a cancel, a lost capture): no tap. */
  drop(id: number): void {
    this.taps.delete(id)
  }

  /**
   * A mouse moved while it is not captured and no button is down: everything wakes, and the groups under the cursor
   * stay up while it rests there. `under` null: the cursor is gone (captured, or out of the window), and what it held
   * lingers.
   */
  hover(under: readonly FadeGroup[] | null, now: number): void {
    if (under === null) { this.release('hover', now); return }
    this.wake(ALL, now)
    if (under.length > 0) this.hold('hover', under)
    else this.release('hover', now)
  }

  /** The groups at rest at `now`, in FADE_GROUPS' order. None before the first facts: nothing is known of the city yet. */
  resting(now: number): FadeGroup[] {
    if (this.was === null) return []
    const held = new Set<FadeGroup>()
    for (const groups of this.holds.values()) for (const g of groups) held.add(g)
    return FADE_GROUPS.filter((g) => !held.has(g) && this.until[g] <= now)
  }

  /** When the next group comes to rest after `now` (ms), or null when nothing is waiting on the clock. */
  next(now: number): number | null {
    if (this.was === null) return null
    const held = new Set<FadeGroup>()
    for (const groups of this.holds.values()) for (const g of groups) held.add(g)
    let soonest: number | null = null
    for (const g of FADE_GROUPS) {
      const t = this.until[g]
      if (held.has(g) || t <= now) continue
      if (soonest === null || t < soonest) soonest = t
    }
    return soonest
  }
}

/** `data-rest` on <html> for the groups at rest: their names with spaces between, or null for no attribute. */
export function restAttribute(resting: readonly FadeGroup[]): string | null {
  return resting.length > 0 ? resting.join(' ') : null
}

/**
 * Whether the quiet screen is in force: the player's switch, and none of the things that need every control at full
 * strength all the time (high contrast, single-switch scanning, the dwell click).
 */
export function fadeInForce(s: { readonly fade: boolean; readonly scan: boolean; readonly dwell: boolean }, high: boolean): boolean {
  return s.fade && !high && !s.scan && !s.dwell
}

/** Why the quiet screen is held off though its switch is on, in the console's words; '' when it is not. */
export function fadeHeldBy(s: { readonly fade: boolean; readonly scan: boolean; readonly dwell: boolean }, high: boolean): string {
  if (!s.fade) return ''
  return [high ? 'high contrast' : '', s.scan ? 'scan' : '', s.dwell ? 'dwell' : ''].filter(Boolean).join(', ')
}
