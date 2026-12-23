// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the Garage card's side drawing of a build, as plain numbers: the body's own profile
 * (carProfile.ts), the kit the build bolts to it (carKit.ts kitShapes, the same list the city's view draws), the two
 * wheels at the size and with the rim the build asks for, the body set down or up by its stance, and the glow under
 * it. The card (GarageCard.tsx) turns the list into an SVG; a test in Node reads the same list, so what the card
 * shows on foot, in a headset's flat mirror or on a phone that hides the city behind it is the build and not a
 * picture of one. It is a drawing, not the car: a finish, a vinyl and the glass are the city's view's to show
 * (builtCar.ts).
 * What breaks if it is removed? The Garage card has nothing to show for a build unless the operator sits in a car of
 * that body style.
 */
import { CAR, RIDE_HEIGHT, VEHICLE_KINDS, WHEELS, type VehicleKind } from './car.ts'
import { GLOWS, accentHex, fitBuild, paintHex, type Build } from './carBuild.ts'
import { kitShapes, stanceOf, wheelSpec, type KitTone } from './carKit.ts'
import { PROFILES } from './carProfile.ts'

/** The paint a drawing wears where the build keeps the car's own (the fleet paints each car its own colour). */
export const BLUEPRINT_FACTORY = 0x8a8f98

/** One filled outline of the drawing: its corners (x along the car, front to the right; y above the road, m) and its colour. */
export interface BlueprintShape { readonly points: readonly (readonly [number, number])[]; readonly fill: string; readonly part: string }
/** One wheel: its centre, the tyre's radius, the rim's, and the rim's colour. */
export interface BlueprintWheel { readonly x: number; readonly y: number; readonly tyre: number; readonly rim: number; readonly fill: string }
/** A build's side drawing: the box it is drawn in (m), its shapes back to front, its wheels and the glow's colour, if any. */
export interface Blueprint {
  readonly box: { readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number }
  readonly shapes: readonly BlueprintShape[]
  readonly wheels: readonly BlueprintWheel[]
  readonly glow: string | null
}

const css = (hex: number): string => `#${(hex & 0xffffff).toString(16).padStart(6, '0')}`

/** A rim finish's colour (carBuild.ts rimFinish order; −1 is the body's paint): builtCar.ts RIM_FINISHES draws the same, and its test holds the two together. */
export const RIM_FILL: readonly number[] = Object.freeze([0xcbcdd0, 0x0c0c0e, 0x4a4e54, 0xe6e8ec, 0xc9a227, 0x8c6a3f, 0xf2f1ec, -1])

/** The side drawing of `build` on body style `kind` (fitted to it first), over `factory` paint. */
export function blueprint(kindId: VehicleKind['id'], build: Build, factory: number = BLUEPRINT_FACTORY): Blueprint {
  const kind = VEHICLE_KINDS.find((k) => k.id === kindId) ?? VEHICLE_KINDS[0]
  const b = fitBuild(build, kind.id)
  const [sx, sy] = kind.scale
  const stance = stanceOf(b), spec = wheelSpec(b)
  const paint = paintHex(b.paint, factory)
  const second = accentHex(b, factory)
  // The body and its kit sit down with the stance; the wheels stay on the road. A kind's scale is about its chassis
  // centre, RIDE_HEIGHT above the road (fleetView.ts carBodyGeometry), so a taller body grows up and down from there.
  const down = stance.drop
  const at = (x: number, y: number): readonly [number, number] => [x * sx, RIDE_HEIGHT + (y - RIDE_HEIGHT) * sy - down]
  const tone: Record<KitTone, string> = {
    kit: css(b.partFinish === 1 ? 0x0c0c0e : b.partFinish === 2 ? 0x1c1c1e : b.partFinish === 3 ? second : paint),
    trim: css(b.trim === 1 ? paint : b.trim === 2 ? 0xe6e8ec : b.trim === 3 ? 0x1c1c1e : 0x2b2b2d),
    dark: css(0x0c0c0e),
    metal: css(0xb8babd),
    lens: css(0xf2f1e8),
  }
  const shapes: BlueprintShape[] = [{ points: PROFILES[kind.id].map(([x, y]) => at(x, y)), fill: css(paint), part: 'body' }]
  for (const s of kitShapes(kind.id, b)) {
    if (s.axis === 'z') shapes.push({ points: s.poly.map(([x, y]) => at(x, y)), fill: tone[s.tone], part: s.part })
    else {
      // A prism that runs along the car shows its length and its height from the side.
      let lo = Infinity, hi = -Infinity
      for (const [, y] of s.poly) { if (y < lo) lo = y; if (y > hi) hi = y }
      shapes.push({ points: [at(s.a0, lo), at(s.a1, lo), at(s.a1, hi), at(s.a0, hi)], fill: tone[s.tone], part: s.part })
    }
  }
  const r = CAR.wheelRadius * kind.wheel * spec.radius
  const rimHex = RIM_FILL[b.rimFinish] ?? RIM_FILL[0]
  const wheels: BlueprintWheel[] = [WHEELS[0][0], WHEELS[2][0]].map((wx) => ({ x: wx * sx, y: r, tyre: r, rim: r * spec.rim, fill: css(rimHex < 0 ? paint : rimHex) }))
  let x0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const s of shapes) for (const [x, y] of s.points) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y > y1) y1 = y }
  return {
    box: { x0: x0 - 0.15, x1: x1 + 0.15, y0: -0.12, y1: y1 + 0.15 },
    shapes, wheels,
    glow: b.glow > 0 ? css(GLOWS[b.glow - 1].hex) : null,
  }
}
