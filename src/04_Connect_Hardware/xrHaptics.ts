// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the one place a headset's controller is made to vibrate: a table of short pulses by
 * kind (a refused press, a door, a snap turn, a ping, the menu, a notice, a contact), the wearer's own level ('off',
 * 'alerts', 'full'), and the two actuator shapes a headset's browser may carry. Before it the mode had one fixed buzz,
 * on one of those shapes, that no setting could still.
 * Why touch at all: Gibbs, Gillies and Pan 2022 (n = 23) pulsed a held controller at each contact of a bouncing ball;
 * seeing and feeling the contact together raised presence over either alone (partial eta squared .38). Cooper et al.
 * 2018 (n = 17) found the same of a plainly unrealistic vibration: the pulse is information first. Jain et al. 2021
 * (11 deaf or hard-of-hearing people, 4 developers) want a pulse to draw attention to an urgent sound and the picture
 * to say what it is, which is why the 'alerts' level keeps the kinds marked `alert` and drops the rest.
 * What is NOT claimed: that vibration eases sickness. No study read for this work shows it for a controller, so no
 * word on screen may say so.
 * Pure: no DOM, no three, no browser global, the clock handed in, and nothing imported from 07_Execute_Actions (this
 * is the hardware layer; the comfort settings there declare the same three-word union by themselves). Everything is
 * called from inside the session's frame, so nothing here throws or leaves a rejected promise unheard, whatever an
 * actuator does.
 * UNCONFIRMED on real hardware: no pulse from this file has been felt on a physical headset. Which actuator a given
 * browser has, how strong a number feels, whether a new pulse replaces the one still playing: all unknown here.
 * What breaks if it is removed? A wearer feels nothing: no refusal, no door, no alert for someone who cannot hear the
 * chime; and where a browser has only the newer actuator, not even the one buzz the mode began with.
 */

import type { XrGamepadLike, XrInputSourceLike } from './web-hardware.d.ts'

/**
 * How much the wearer wants to feel: nothing, only the kinds marked `alert`, or everything. xrComfort.ts (the settings,
 * in 07_Execute_Actions) declares the same union by itself; the two are one type structurally, and this file must not
 * import from that stage.
 */
export type XrVibration = 'off' | 'alerts' | 'full'

/**
 * What a pulse is about: a press the city refused; a car's door taken or left; one snap turn; a ping placed; a menu
 * row picked; the menu's highlight moved to another row; a notice come up on the plate; the body or the driven car
 * met something.
 */
export type XrPulseKind = 'refused' | 'door' | 'snap' | 'ping' | 'pick' | 'move' | 'notice' | 'contact'

/** One kind's pulse: strength 0..1, length in ms, and whether the 'alerts' level still sends it. */
export interface XrPulse { readonly strength: number; readonly ms: number; readonly alert: boolean }

/**
 * Nothing in XR_PULSES may be stronger or longer than this (xrHaptics.test.ts holds the table to it). The numbers are
 * a cautious start and no more: a pulse cannot be taken back once sent, what force a motor gives for a number is not
 * known here, and the one study with a figure (Gibbs et al.) used 80 ms at full amplitude, so the ceiling sits under
 * that strength and not far over that length.
 */
export const XR_PULSE_CEILING = Object.freeze({ strength: 0.8, ms: 120 })

const row = (strength: number, ms: number, alert: boolean): XrPulse => Object.freeze({ strength, ms, alert })

/**
 * Every pulse the city sends, strongest for what happens to the wearer, faintest for what merely ticks. The order is
 * that of the research's contact table (contact, door, refusal, ping, menu, snap) with two changes: the refusal is an
 * alert and stands above the door, since no alert may be fainter than a kind that is not one (the 'alerts' level would
 * keep the weaker half), and the menu's moving highlight, which repeats, is under the snap. UNTRIED on real hardware:
 * each number is a first guess to be changed by whoever first feels them, and the two faintest may be under what some
 * motors can show at all.
 */
export const XR_PULSES: Readonly<Record<XrPulseKind, XrPulse>> = Object.freeze({
  /** The strength and length of the mode's one buzz before this table (a step out refused at speed): unchanged. */
  refused: row(0.6, 60, true),
  /** On the hand that asked, as the slam is heard. */
  door: row(0.5, 70, false),
  /** A tick, so a turn the eyes did not make is at least felt; faint, and only at 'full'. */
  snap: row(0.25, 25, false),
  ping: row(0.4, 40, false),
  pick: row(0.35, 30, false),
  /** The faintest: it repeats while the stick is held. */
  move: row(0.2, 20, false),
  /** Longer and softer than a contact: it asks the wearer to read, and stands in for the chime where that is not heard. */
  notice: row(0.5, 100, true),
  /** The strongest. The length is the study's (80 ms at each contact); the strength stops at the ceiling. */
  contact: row(0.8, 80, true),
})

/**
 * The longest any one call may run an actuator, ms. The older actuator has no way to stop a pulse once it is sent, so
 * a wrong unit (seconds for ms) or a runaway number must end by itself, soon.
 */
export const XR_PULSE_MAX_MS = 200

/**
 * The same kind on the same source is sent at most once in this long, ms, whichever way the clock has moved since. A
 * caller may report one event twice in neighbouring frames (the press, and then the realm's answer to it); two pulses
 * that close would be felt as one stronger or longer one, which is not what the table says. Another kind, or another
 * hand, is not held back: of two kinds sent to one hand in one frame the wearer may feel only the later.
 */
export const XR_PULSE_GAP_MS = 40

/**
 * The steady feel (the speed limiter holding the throttle back): one pulse of `ms` at most every `gapMs` per source,
 * never stronger than `max`, so it stays under every alert. The pulses abut and do not overlap, unlike a pad's rumble
 * (hal.ts PAD_RUMBLE re-sends a longer effect before the last one ends): the Gamepad specification's effect is
 * replaced by a newer one, but whether the older `pulse` replaces or queues is not known here, and a queue fed faster
 * than it drains would hum on after its cause had gone. A hole of up to a frame is the price. Only at 'full':
 * no study read supports a continuous rumble, and it drains a controller's battery.
 */
export const XR_HUM = Object.freeze({ gapMs: 100, ms: 100, max: 0.4 })

const noop = (): void => {}

/**
 * What an actuator hands back is never waited for, only kept from rejecting unheard. A promise is heard through the
 * language's own `then`, since one hung on the promise itself may throw or do nothing; anything else with a `then`,
 * however that behaves, through a promise made for it. Nothing is made where it hands back nothing.
 */
function hush(result: unknown): void {
  if (result === null || (typeof result !== 'object' && typeof result !== 'function')) return
  try { Promise.prototype.then.call(result as Promise<unknown>, undefined, noop); return } catch { /* not a promise */ }
  try { Promise.resolve(result).then(undefined, noop) } catch { /* nor a thing that can be waited for */ }
}

/**
 * What the session's list, or a source in it, says on being read, and nothing where reading it throws (a browser's own
 * object may, once its session has gone): a broken one is passed over, and the others still get their pulse.
 */
const countOf = (list: ArrayLike<XrInputSourceLike>): number => { try { return list.length } catch { return 0 } }
const sourceAt = (list: ArrayLike<XrInputSourceLike>, i: number): XrInputSourceLike | null => { try { return list[i] ?? null } catch { return null } }
const handOf = (s: XrInputSourceLike): string => { try { return s.handedness } catch { return '' } }

/**
 * One pulse on a source's actuator: the Gamepad Extensions' `hapticActuators[0].pulse(strength, ms)` where it is a
 * function, else the Gamepad specification's `vibrationActuator.playEffect('dual-rumble', ...)`. Two shapes because
 * the two browser engines whose source was read declare only the second on a gamepad (and in neither was code found
 * that drives a headset controller's motor), while an emulator of headset input models both: all read, none seen on a
 * device. `strength` is clamped to 0..1 and `ms` to XR_PULSE_MAX_MS. True when a call was made on an actuator (not
 * proof a motor turned); false where there is neither shape, for a hand or a gaze, and for a strength or a length that
 * is not above zero. Never throws, never rejects: an actuator that throws on the first shape is tried on the second,
 * and a rejection that comes later is caught and dropped. It knows nothing of the wearer's level: the city's pulses go
 * through XrHaptics below.
 */
export function pulse(source: XrInputSourceLike | null | undefined, strength: number, ms: number): boolean {
  const level = Math.min(1, strength), length = Math.min(XR_PULSE_MAX_MS, ms)
  if (!(level > 0 && length > 0)) return false
  let pad: XrGamepadLike | null | undefined
  try { pad = source?.gamepad } catch { return false }
  if (typeof pad !== 'object' || pad === null) return false
  try {
    const first = pad.hapticActuators?.[0]
    if (first !== null && first !== undefined && typeof first.pulse === 'function') {
      hush(first.pulse(level, length))
      return true
    }
  } catch { /* this shape threw: the other is still tried */ }
  try {
    const act = pad.vibrationActuator
    if (act !== null && act !== undefined && typeof act.playEffect === 'function') {
      // Which of the two magnitudes a browser would give a controller's motor is not known here: both carry the strength.
      hush(act.playEffect('dual-rumble', { duration: length, strongMagnitude: level, weakMagnitude: level }))
      return true
    }
  } catch { /* neither shape took it */ }
  return false
}

const KINDS = Object.keys(XR_PULSES) as XrPulseKind[]
/** A kind's place in a source's row of times; an unknown word (from a caller that is not type-checked) has none. */
const SLOT: ReadonlyMap<string, number> = new Map(KINDS.map((k, i) => [k, i]))
/** After the kinds: when the hum was last sent, and when the last pulse of a kind will have ended. */
const HUM_SLOT = KINDS.length, BUSY_SLOT = KINDS.length + 1, SLOTS = KINDS.length + 2

const SENT = 1, NOTHING = 0, HELD = -1

/**
 * The city's pulses, under the wearer's level. One for the engine; it keeps no source alive: what it remembers of a
 * source (when each kind was last sent to it) hangs off the source object itself in a WeakMap, so controllers that
 * come and go over a long session, each a new object, leave nothing behind.
 */
export class XrHaptics {
  /** 'off' sends nothing, 'alerts' only the kinds marked `alert`, 'full' all; any other value sends nothing. */
  level: XrVibration = 'full'
  private readonly clock: () => number
  private readonly sent = new WeakMap<object, number[]>()

  /** `clock` in ms, monotonic (performance.now); one that steps back holds a pulse back for twice its gap at most. */
  constructor(clock: () => number) {
    this.clock = clock
  }

  /**
   * One pulse of `kind` on each of `sources` (the session's live list; null between sessions) of the hand asked for.
   * A hand with nothing to drive, the other hand being a tracked hand or there being one controller for both duties,
   * passes the pulse to whatever else can take it: the pulse is information, and a wearer with one controller must
   * not lose half of it. Returns how many pulses this call sent. 0 may be the level, or no actuator, or the same pulse
   * a moment ago; more than 0 is no proof that a motor turned. So nothing may rest on touch alone: a sound or a word
   * carries it too.
   */
  fire(kind: XrPulseKind, sources: ArrayLike<XrInputSourceLike> | null | undefined, hand: 'left' | 'right' | 'any' = 'any'): number {
    const p = this.allowed(kind)
    if (p === null || sources === null || sources === undefined) return 0
    const slot = SLOT.get(kind)!, now = this.clock()
    let sent = 0, held = false
    for (let i = 0; i < countOf(sources); i++) {
      const s = sourceAt(sources, i)
      if (!s || (hand !== 'any' && handOf(s) !== hand)) continue
      const r = this.send(s, slot, p.strength, p.ms, XR_PULSE_GAP_MS, now)
      if (r === SENT) sent++
      else if (r === HELD) held = true
    }
    if (sent > 0 || held || hand === 'any') return sent
    for (let i = 0; i < countOf(sources); i++) {
      const s = sourceAt(sources, i)
      if (!s || handOf(s) === hand) continue
      if (this.send(s, slot, p.strength, p.ms, XR_PULSE_GAP_MS, now) === SENT) sent++
    }
    return sent
  }

  /** The same on one source, the one that pressed: true when a pulse was sent. */
  fireOn(kind: XrPulseKind, source: XrInputSourceLike | null | undefined): boolean {
    const p = this.allowed(kind)
    if (p === null || !source) return false
    return this.send(source, SLOT.get(kind)!, p.strength, p.ms, XR_PULSE_GAP_MS, this.clock()) === SENT
  }

  /**
   * A steady feel, called every frame it should last: at most one pulse per XR_HUM.gapMs per source, `strength`
   * clamped to XR_HUM.max, 'full' only. It stops by not being called (the last pulse ends within XR_HUM.ms). A source
   * still playing a pulse of a kind is left alone until that has ended, so the hum never cuts an alert short. Returns
   * how many pulses were sent in this call.
   */
  hum(sources: ArrayLike<XrInputSourceLike> | null | undefined, strength: number): number {
    if (this.level !== 'full' || sources === null || sources === undefined) return 0
    const level = Math.min(XR_HUM.max, strength)
    if (!(level > 0)) return 0
    const now = this.clock()
    let sent = 0
    for (let i = 0; i < countOf(sources); i++) {
      const s = sourceAt(sources, i)
      if (!s) continue
      const left = (this.sent.get(s)?.[BUSY_SLOT] ?? -Infinity) - now
      // Only a wait no longer than the longest pulse is believed: a clock that stepped back must not still the hum.
      if (left > 0 && left <= XR_PULSE_MAX_MS) continue
      if (this.send(s, HUM_SLOT, level, XR_HUM.ms, XR_HUM.gapMs, now) === SENT) sent++
    }
    return sent
  }

  /** The kind's pulse where the level lets it through, else null. */
  private allowed(kind: XrPulseKind): XrPulse | null {
    if (!SLOT.has(kind)) return null
    const p = XR_PULSES[kind]
    return this.level === 'full' || (this.level === 'alerts' && p.alert) ? p : null
  }

  /** SENT, NOTHING (no actuator took it: nothing is remembered) or HELD (the same went to this source a moment ago). */
  private send(source: XrInputSourceLike, slot: number, strength: number, ms: number, gapMs: number, now: number): number {
    if (typeof source !== 'object') return NOTHING
    let times = this.sent.get(source)
    // Measured both ways: a clock that slips back a little holds as it did, one that jumps back sends at once.
    if (times !== undefined && Math.abs(now - times[slot]) < gapMs) return HELD
    if (!pulse(source, strength, ms)) return NOTHING
    if (times === undefined) {
      times = new Array<number>(SLOTS).fill(-Infinity)
      this.sent.set(source, times)
    }
    times[slot] = now
    if (slot !== HUM_SLOT) times[BUSY_SLOT] = now + Math.min(XR_PULSE_MAX_MS, ms)
    return SENT
  }
}
