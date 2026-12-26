// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is what a nitrous burn (car.ts NITROUS) does to the picture, as plain numbers the
 * engine applies: one level per head, 0 at rest and 1 in a burn, that rises fast when the tank lights and falls away
 * slower when it shuts; and what that level asks of the camera. The lens opens (a wider field of view, which the
 * shutter's motion smear turns into streaks running out from the middle of the frame as it opens), the shutter stays
 * open longer, the vignette closes in, the frame trembles a little, and the first instant of a burn is a touch
 * overexposed, like a lamp lit beside the lens. All of it is a view of the burn and none of it is the burn: the car is
 * no faster for it, and the head the camera hangs from (head.ts: yaw and pitch, never roll, no bob) is not moved; the
 * tremor is laid on the camera for the one draw and taken off again. A headset gets none of it (its lens and its
 * pose are the wearer's own), and a system that asks for reduced motion gets the vignette and the overexposure alone.
 * No three.js, no DOM: it runs in Node and is unit-tested.
 * What breaks if it is removed? A burn would be a number on a gauge and a sound: nothing in the frame would say the
 * car had been lit.
 */

export const RUSH = Object.freeze({
  /** Time constants of the level's rise in a burn and of its fall after one, s. */
  rise: 0.16,
  fall: 0.7,
  /** Degrees the vertical field of view opens by at full level. */
  fov: 11,
  /** The shutter's smear at full level, times its own, less one (0.5: the 180° shutter reads as 270°). */
  shutter: 0.5,
  /** The vignette at full level: how much further in from the corners it starts (in its own radius), and how much darker its edge. */
  vignette: Object.freeze({ reach: 0.2, depth: 0.22 }),
  /** The tremor at full level: the eye's travel across and up, m, and its turn about both, rad. */
  shake: Object.freeze({ metres: 0.007, radians: 0.0021 }),
  /** The first instant: the exposure times 1 + gain, falling away with the time constant `fall`, s. */
  flash: Object.freeze({ gain: 0.3, fall: 0.2 }),
})

/** What the level asks for: a full set, a headset's (nothing of the camera's), or reduced motion's (no lens, no tremor, no longer shutter). */
export type RushMode = 'full' | 'calm' | 'headset'

const clamp01 = (v: number): number => (v >= 0 ? (v <= 1 ? v : 1) : 0)

/**
 * The level after `dt` seconds: towards 1 while `burning`, towards 0 otherwise, each on its own time constant (an
 * exponential approach, so any frame rate lands on the same curve). A step that is not a positive finite number
 * leaves the level as it was, and a level that is not a number is 0.
 */
export function rushStep(level: number, burning: boolean, dt: number): number {
  const from = clamp01(level)
  if (!(dt > 0) || !Number.isFinite(dt)) return from
  const target = burning ? 1 : 0
  const next = from + (target - from) * (1 - Math.exp(-dt / (burning ? RUSH.rise : RUSH.fall)))
  // Settled: an exponential never arrives, and a level of 1e-9 would keep the camera's work going for nothing.
  return Math.abs(target - next) < 1e-3 ? target : clamp01(next)
}

/**
 * The flash after `dt` seconds: 1 on the frame a burn lights (`lit`: the edge, not the state), falling to nothing on
 * RUSH.flash.fall. Same guards as rushStep.
 */
export function flashStep(flash: number, lit: boolean, dt: number): number {
  if (lit) return 1
  const from = clamp01(flash)
  if (!(dt > 0) || !Number.isFinite(dt)) return from
  const next = from * Math.exp(-dt / RUSH.flash.fall)
  return next < 1e-3 ? 0 : next
}

/** The vertical field of view at `level`, degrees, from the lens's own (`base`): wider by up to RUSH.fov, eased so it opens and closes without a jerk. */
export function rushFov(base: number, level: number, mode: RushMode = 'full'): number {
  if (mode !== 'full') return base
  const l = clamp01(level)
  return base + RUSH.fov * l * l * (3 - 2 * l)
}

/** The shutter's smear at `level`, as a factor on its own (1 at rest). */
export function rushShutter(level: number, mode: RushMode = 'full'): number {
  return mode === 'full' ? 1 + RUSH.shutter * clamp01(level) : 1
}

/** The exposure's factor for a flash (1 with none). A headset's frame is never flashed. */
export function rushExposure(flash: number, mode: RushMode = 'full'): number {
  return mode === 'headset' ? 1 : 1 + RUSH.flash.gain * clamp01(flash)
}

/** The level the post chain's vignette is told (postfx.ts): the head's own, but nothing under a headset (which has no post chain of its own to tell). */
export function rushVignette(level: number, mode: RushMode = 'full'): number {
  return mode === 'headset' ? 0 : clamp01(level)
}

/** The tremor's offsets: across and up in the camera's own frame, m, and a turn about its up and its side axis, rad. */
export interface Tremor { x: number; y: number; yaw: number; pitch: number }

/**
 * The tremor at `seconds` on the caller's clock, into `out`: four sums of sines at rates that share no period (so it
 * never reads as a wobble with a beat), scaled by the level squared (it is gone well before the lens has closed) and
 * bounded by RUSH.shake in every part. Nothing (all four 0) at level 0, in any mode but 'full', and for a clock that
 * is not a number. Returns whether there is anything to lay on the camera.
 */
export function rushTremor(seconds: number, level: number, out: Tremor, mode: RushMode = 'full'): boolean {
  const l = clamp01(level)
  if (mode !== 'full' || l <= 0 || !Number.isFinite(seconds)) {
    out.x = 0; out.y = 0; out.yaw = 0; out.pitch = 0
    return false
  }
  const k = l * l
  const wave = (a: number, b: number, c: number, phase: number): number =>
    (Math.sin(seconds * a + phase) + 0.6 * Math.sin(seconds * b + phase * 2.3) + 0.35 * Math.sin(seconds * c + phase * 4.1)) / 1.95
  out.x = RUSH.shake.metres * k * wave(109.3, 173.9, 251.7, 0.4)
  out.y = RUSH.shake.metres * k * wave(131.1, 197.3, 283.1, 1.9)
  out.yaw = RUSH.shake.radians * k * wave(97.7, 151.3, 229.9, 3.1)
  out.pitch = RUSH.shake.radians * k * wave(121.9, 181.7, 263.3, 5.2)
  return true
}
