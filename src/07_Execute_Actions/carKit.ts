// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the workshop's kit as plain shapes: what a build (carBuild.ts) bolts to a body, as
 * a list of prisms measured against that body's own side profile (carProfile.ts), and the numbers its wheels and its
 * stance are drawn with. A front lip hangs under the nose the profile has; a wing stands on the boot lid where the
 * profile says the lid is and as high as it says; a roof spoiler leaves the roof's own rear edge; arches follow the
 * wheels. Every prism is a convex outline pushed along one axis (across the car, or along it for a pipe), in the
 * profile's own space (x along, front +x; y above the road; z across, right +z), so the page's view turns the list
 * into one mesh (builtCar.ts), the garage's card draws the same list as a side view, and a test in Node holds every
 * part of every body to the two rules a silhouette already keeps: inside the chassis class's box plus the dissolve's
 * reach (so the code dissolve has the mesh before a walker's eye does, vehicleKinds.test.ts), and clear of the road
 * at the lowest stance. Nothing here is physics: the collider, the raycast wheels and the stopping envelope are
 * car.ts's and are not touched.
 * What breaks if it is removed? A build's bodywork has no shape: the view and the card would have nothing to draw.
 */
import { CAR, RIDE_HEIGHT, VEHICLE_KINDS, chassisBox, type VehicleKind } from './car.ts'
import { fitBuild, type Build } from './carBuild.ts'
import { PROFILES, type Profile } from './carProfile.ts'
import { DISSOLVE } from './dissolve.ts'

/** What a prism is finished in: the kit's finish, the trim's, always black, always bright metal, or a lamp's lens. */
export type KitTone = 'kit' | 'trim' | 'dark' | 'metal' | 'lens'

/**
 * One prism: a convex outline `poly`, pushed from `a0` to `a1` along `axis`. Axis 'z': the outline is (x, y) and the
 * prism runs across the car. Axis 'x': the outline is (z, y) and the prism runs along it (a pipe out of the tail).
 */
export interface KitShape {
  readonly axis: 'z' | 'x'
  readonly poly: readonly (readonly [number, number])[]
  readonly a0: number
  readonly a1: number
  readonly tone: KitTone
  /** The slot that fitted it, for a test's message and the card's side view. */
  readonly part: string
}

/** The body's own half width across, before its bevel (fleetView.ts carBodyGeometry), and with it. */
const SKIN = (CAR.halfWidth * 2 - 0.12) / 2
const BEVEL = 0.06
/** What a silhouette keeps short of the box plus the reach (vehicleKinds.test.ts: the near plane's room). */
const SLACK = 0.1

/** How far a part of `kind` may reach, in the profile's own space: along the car and across it. */
export function kitLimit(kind: VehicleKind): { along: number; across: number } {
  const box = chassisBox(kind.heavy)
  return { along: (box.hx + DISSOLVE.reach - SLACK) / kind.scale[0], across: (box.hz + DISSOLVE.reach - SLACK) / kind.scale[2] }
}

/** The height of the profile's upper skin at `x` (the highest crossing), or its lowest point where `x` is past an end. */
export function topAt(profile: Profile, x: number): number {
  let top = -Infinity
  for (let i = 0, j = profile.length - 1; i < profile.length; j = i++) {
    const [x0, y0] = profile[j], [x1, y1] = profile[i]
    if (x0 === x1) { if (x === x0) top = Math.max(top, y0, y1); continue }
    const t = (x - x0) / (x1 - x0)
    if (t >= 0 && t <= 1) top = Math.max(top, y0 + t * (y1 - y0))
  }
  return Number.isFinite(top) ? top : Math.min(...profile.map(([, y]) => y))
}

/**
 * Where each body carries what, along its length: the flat of its roof, its bonnet and its boot lid (null: it has
 * none), and for a hauler where a stack stands (behind the cab, or on its flank). Read off the profiles.
 */
interface Anchors { readonly roof: readonly [number, number]; readonly bonnet: readonly [number, number] | null; readonly deck: readonly [number, number] | null; readonly stack?: readonly [x: number, z: number] }
export const KIT_ANCHORS: Readonly<Record<VehicleKind['id'], Anchors>> = Object.freeze({
  sedan: { roof: [-0.82, 0.42], bonnet: [1.12, 2.18], deck: [-2.2, -1.3] },
  coupe: { roof: [-0.9, 0.1], bonnet: [0.9, 2.2], deck: [-2.18, -1.5] },
  suv: { roof: [-2.1, 0.4], bonnet: [1.1, 2.18], deck: null },
  van: { roof: [-2.2, 0.9], bonnet: [1.6, 2.2], deck: null },
  utility: { roof: [-0.3, 1.5], bonnet: null, deck: null, stack: [-0.76, 0.74] },
  truck: { roof: [1.05, 1.95], bonnet: null, deck: null, stack: [0.92, 0.89] },
  coach: { roof: [-2.15, 2.15], bonnet: null, deck: null },
  pod: { roof: [-1.4, 1.4], bonnet: null, deck: null },
  courier: { roof: [-1.6, 1.6], bonnet: null, deck: null },
  agv: { roof: [-1.88, 1.88], bonnet: null, deck: null },
  forklift: { roof: [-0.5, 1.3], bonnet: null, deck: null },
})

// ---------------------------------------------------------------- the wheels and the stance

/** The drawn wheel's numbers for a build: fractions of the wheel's own radius unless a metre is said. */
export interface WheelSpec {
  /** The drawn radius as a factor of the kind's own wheel: the three largest rims stand a little taller. */
  readonly radius: number
  /** Where the rim ends and the tyre's wall begins, as a fraction of the drawn radius. */
  readonly rim: number
  /** How far the rim's face sits in from the tyre's outer wall, as a fraction of the wheel's width (a dish is deep). */
  readonly dish: number
}
const RIM_FRACTION = Object.freeze([0.647, 0.7, 0.74, 0.78, 0.82, 0.86, 0.9])
const RADIUS_FACTOR = Object.freeze([1, 1, 1, 1.02, 1.05, 1.08, 1.12])
/** The rims whose face sits deep in the barrel (carBuild.ts rim: deep dish, wire, steel). */
const DEEP_RIMS: ReadonlySet<number> = new Set([9, 10, 14])

export function wheelSpec(b: Build): WheelSpec {
  const size = Math.min(RIM_FRACTION.length - 1, Math.max(0, b.rimSize))
  return { radius: RADIUS_FACTOR[size], rim: RIM_FRACTION[size], dish: DEEP_RIMS.has(b.rim) ? 0.42 : b.rim === 0 ? 0 : 0.12 }
}

/** A build's stance: how far the body sits down (m; negative is up), the wheels' lean in at the top (rad), and each wheel's step outward (m). */
export interface Stance { readonly drop: number; readonly camber: number; readonly track: number }
const DROP = Object.freeze([0, 0.03, 0.06, 0.09, -0.04, -0.08])
const CAMBER = Object.freeze([0, 2, 5, 9].map((deg) => (deg * Math.PI) / 180))
const TRACK = Object.freeze([0, 0.01, 0.025, 0.04])

export function stanceOf(b: Build): Stance {
  return { drop: DROP[b.ride] ?? 0, camber: CAMBER[b.camber] ?? 0, track: TRACK[b.track] ?? 0 }
}

/** A body's wheel arch (archOf). */
export interface Arch {
  /** The wheels' place along the car, ± this, in the profile's own x. */
  readonly x: number
  /** The arch's centre above the road and its half axes along and up, in the profile's own space. */
  readonly cy: number; readonly rx: number; readonly ry: number
  /** The circle those axes draw once the kind's scale is on them, m. */
  readonly radius: number
  /** How far from the car's middle the well behind the wheel closes, in the profile's own z (the skin is at CAR.halfWidth). */
  readonly inner: number
  /** The body's underside there, in the profile's own y: the well is open below it. */
  readonly floor: number
}

/** How far a built wheel stands in from the fleet's own place, m: its wall sits just inside the body's skin, not in it. */
export const WHEEL_TUCK = 0.015
/** The room a well leaves inboard of a wheel's centre, m: half the tyre, the tuck, the deepest camber's lean and a gap. */
const WELL_ROOM = 0.24

/**
 * A body's wheel arch, in its profile's own space: the kind's scale turns its half axes into a circle of `radius`
 * metres about the wheel's own centre as the car came (the largest rim's tyre and a finger's gap). It is the body's:
 * a lowered body brings it down over the wheel, and a taller rim fills it.
 */
export function archOf(kind: VehicleKind): Arch {
  const [sx, sy, sz] = kind.scale
  const wheel = CAR.wheelRadius * kind.wheel
  const radius = wheel * RADIUS_FACTOR[RADIUS_FACTOR.length - 1] + 0.03
  // The profile is drawn with a bevel of 0.06 m outside its own outline (fleetView.ts carBodyGeometry).
  const floor = Math.min(...PROFILES[kind.id].map(([, y]) => y)) - 0.06
  return {
    x: CAR.wheelbase / 2, cy: RIDE_HEIGHT + (wheel - RIDE_HEIGHT) / sy, rx: radius / sx, ry: radius / sy, radius,
    inner: ((CAR.track / 2) * sz - WELL_ROOM) / sz, floor,
  }
}

/** The deepest any stance sets a body down, m: what the road clearance of a part is judged at. */
export const MAX_DROP = Math.max(...DROP)

// ---------------------------------------------------------------- the shapes

type Pt = readonly [number, number]

/** A blade's section about (cx, cy): `chord` long, `thick` deep, its nose down by `tilt` radians (a wing's rake). */
function blade(cx: number, cy: number, chord: number, thick: number, tilt: number): Pt[] {
  const c = Math.cos(tilt), s = Math.sin(tilt)
  const h = chord / 2, t = thick / 2
  // Nose at +x: a blunt leading edge, the thickest a third back, a thin trailing edge.
  const local: Pt[] = [[h, 0], [h * 0.5, t], [-h * 0.2, t * 0.9], [-h, t * 0.2], [-h, -t * 0.2], [h * 0.4, -t * 0.7]]
  return local.map(([x, y]) => [cx + x * c + y * s, cy - x * s + y * c] as const)
}

/** A regular outline of `sides` about (cu, cv), radius `r`: a pipe's mouth. */
function ring(cu: number, cv: number, r: number, sides = 8): Pt[] {
  return Array.from({ length: sides }, (_, i) => { const a = (i / sides) * Math.PI * 2 + Math.PI / sides; return [cu + Math.cos(a) * r, cv + Math.sin(a) * r] as const })
}

/**
 * The kit of `build` on a body of `kind`: every prism it bolts on, none for a stock body. The build is fitted to the
 * kind first (carBuild.ts fitBuild), so an option that body cannot take draws nothing.
 */
export function kitShapes(kindId: VehicleKind['id'], build: Build): KitShape[] {
  const kind = VEHICLE_KINDS.find((k) => k.id === kindId) ?? VEHICLE_KINDS[0]
  const b = fitBuild(build, kind.id)
  const profile = PROFILES[kind.id]
  const anchors = KIT_ANCHORS[kind.id]
  const limit = kitLimit(kind)
  const xs = profile.map(([x]) => x)
  const nose = Math.max(...xs), tail = Math.min(...xs)
  const floor = Math.min(...profile.map(([, y]) => y))
  // The furthest a part may stand ahead and behind, and out to a side, a hair inside the limit.
  const fore = Math.min(limit.along - 0.005, nose + BEVEL), aft = -Math.min(limit.along - 0.005, -tail + BEVEL)
  const side = Math.min(limit.across - 0.005, SKIN + BEVEL + 0.11)
  const flank = SKIN + BEVEL - 0.02
  // No part stands in a wheel's arch: a bumper's ends beyond it, a sill between the two.
  const arch = archOf(kind)
  const ahead = arch.x + arch.rx + 0.01, behind = -ahead
  const out: KitShape[] = []
  const top = (x: number): number => topAt(profile, x)
  /** A point `dy` above the body's upper skin at `x`. */
  const on = (x: number, dy: number): Pt => [x, top(x) + dy]
  const across = (part: string, tone: KitTone, poly: readonly Pt[], z0: number, z1: number): void => { out.push({ axis: 'z', poly, a0: Math.min(z0, z1), a1: Math.max(z0, z1), tone, part }) }
  const pair = (part: string, tone: KitTone, poly: readonly Pt[], z0: number, z1: number): void => { across(part, tone, poly, z0, z1); across(part, tone, poly, -z1, -z0) }
  const along = (part: string, tone: KitTone, poly: readonly Pt[], x0: number, x1: number): void => { out.push({ axis: 'x', poly, a0: Math.min(x0, x1), a1: Math.max(x0, x1), tone, part }) }
  const rect = (x0: number, x1: number, y0: number, y1: number): Pt[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]

  // ---- the front bumper: everything hangs under the nose or stands on its face, never past it.
  switch (b.frontBumper) {
    case 1: { const x0 = Math.max(nose - 0.5, ahead); across('frontBumper', 'kit', [[x0, floor - 0.05], [fore, floor - 0.07], [fore, floor - 0.02], [x0, floor + 0.0]], -0.84, 0.84); break }
    case 2:
    case 4: {
      const x0 = Math.max(nose - 0.4, ahead)
      across('frontBumper', 'kit', rect(Math.max(nose - 0.62, ahead), fore, floor - 0.06, floor - 0.02), -flank, flank)
      pair('frontBumper', 'kit', [[x0, floor - 0.06], [fore, floor - 0.06], [fore, floor + 0.08], [x0, floor + 0.02]], flank - 0.03, flank)
      if (b.frontBumper === 4) {
        // Two fins on each corner of the bumper, their noses down.
        const x1 = Math.max(nose - 0.34, ahead)
        pair('frontBumper', 'kit', [[x0, 0.44], [nose - 0.06, 0.5], [nose - 0.06, 0.53], [x0, 0.5]], flank, side)
        pair('frontBumper', 'kit', [[x1, 0.6], [nose - 0.1, 0.64], [nose - 0.1, 0.665], [x1, 0.65]], flank, side - 0.02)
      }
      break
    }
    case 3: across('frontBumper', 'kit', [[Math.max(nose - 0.44, ahead + 0.04), floor - 0.14], [fore - 0.01, floor - 0.14], [fore, floor - 0.0], [Math.max(nose - 0.5, ahead), floor - 0.0]], -(SKIN - 0.02), SKIN - 0.02); break
    case 5: {
      // A hoop on the bumper's face: two uprights, a top rail and a wider middle rail.
      const x0 = fore - 0.05
      pair('frontBumper', 'trim', rect(x0, fore, floor + 0.02, 0.98), 0.3, 0.36)
      across('frontBumper', 'trim', rect(x0, fore, 0.92, 0.98), -0.36, 0.36)
      across('frontBumper', 'trim', rect(x0, fore, 0.6, 0.66), -0.64, 0.64)
      break
    }
    case 6: {
      // A plate under the nose, turned up over the bumper's lower edge.
      across('frontBumper', 'metal', rect(Math.max(nose - 0.6, ahead), nose - 0.06, floor - 0.05, floor - 0.02), -0.5, 0.5)
      across('frontBumper', 'metal', [[nose - 0.1, floor - 0.05], [fore, floor + 0.1], [fore - 0.035, floor + 0.1], [nose - 0.1, floor - 0.02]], -0.5, 0.5)
      break
    }
  }

  // ---- the rear bumper.
  switch (b.rearBumper) {
    case 1: { const x1 = Math.min(tail + 0.45, behind); across('rearBumper', 'kit', [[aft, floor - 0.07], [x1, floor - 0.05], [x1, floor + 0.0], [aft, floor - 0.02]], -0.84, 0.84); break }
    case 2:
    case 3: {
      const x1 = Math.min(tail + 0.6, behind), x2 = Math.min(tail + 0.5, behind)
      across('rearBumper', 'dark', [[aft, floor + 0.04], [x1, floor - 0.07], [x1, floor - 0.02], [aft, floor + 0.08]], -0.7, 0.7)
      if (b.rearBumper === 3) for (const z of [-0.5, -0.25, 0, 0.25, 0.5]) across('rearBumper', 'kit', [[aft, floor - 0.1], [x2, floor - 0.1], [x2, floor - 0.03], [aft, floor + 0.08]], z - 0.0125, z + 0.0125)
      break
    }
    case 4: {
      across('rearBumper', 'trim', rect(aft, aft + 0.1, floor - 0.06, floor + 0.01), -0.7, 0.7)
      pair('rearBumper', 'dark', rect(aft + 0.02, aft + 0.08, floor + 0.01, floor + 0.06), 0.4, 0.46)
      break
    }
  }

  // ---- the skirts, between the wheels.
  const sill1 = arch.x - arch.rx - 0.02, sill0 = -sill1
  switch (b.skirts) {
    case 1: pair('skirts', 'kit', rect(sill0, sill1, floor - 0.05, floor + 0.03), SKIN, flank + 0.03); break
    case 2: pair('skirts', 'kit', [[sill0, floor - 0.06], [sill1, floor - 0.1], [sill1, floor + 0.06], [sill0, floor + 0.06]], SKIN, flank + 0.05); break
    case 3: {
      pair('skirts', 'trim', rect(sill0 + 0.02, sill1 - 0.02, floor - 0.03, floor + 0.02), flank - 0.02, side)
      for (const x of [sill0 + 0.25, sill1 - 0.3]) pair('skirts', 'dark', rect(x, x + 0.05, floor - 0.02, floor + 0.05), SKIN, flank)
      break
    }
  }

  // ---- the bonnet.
  if (anchors.bonnet && b.bonnet > 0) {
    const [b0, b1] = anchors.bonnet
    const mid = (b0 + b1) / 2, len = b1 - b0
    switch (b.bonnet) {
      case 1: across('bonnet', 'kit', [on(b0 + 0.08, -0.02), on(b0 + 0.2, 0.05), on(b1 - 0.28, 0.04), on(b1 - 0.1, -0.02)], -0.28, 0.28); break
      case 2: {
        const h = Math.min(0.3, len * 0.3)
        across('bonnet', 'kit', [on(mid - h, -0.02), on(mid - h + 0.03, 0.1), on(mid + h - 0.08, 0.09), on(mid + h, -0.02)], -0.22, 0.22)
        across('bonnet', 'dark', [on(mid + h - 0.09, 0.0), on(mid + h - 0.085, 0.082), on(mid + h + 0.006, -0.012)], -0.19, 0.19)
        break
      }
      case 3: pair('bonnet', 'dark', [on(mid - 0.2, -0.01), on(mid - 0.2, 0.012), on(mid + 0.2, 0.012), on(mid + 0.2, -0.01)], 0.2, 0.45); break
      case 4: across('bonnet', 'kit', [on(b0 + 0.04, -0.02), on(b0 + 0.04, 0.12), on(b0 + 0.12, 0.13), on(b1 - 0.3, -0.02)], -0.3, 0.3); break
      case 5: {
        const step = Math.min(0.18, (len - 0.3) / 4)
        for (let i = 0; i < 4; i++) { const x = mid - step * 2 + i * step; pair('bonnet', 'dark', [on(x, -0.01), on(x + 0.02, 0.03), on(x + step * 0.6, -0.01)], 0.25, 0.6) }
        break
      }
    }
  }

  // ---- the spoiler: on the boot lid of a saloon, off the roof's rear edge of a wagon or a coach.
  if (b.spoiler > 0) {
    if (anchors.deck && b.spoiler !== 8 && b.spoiler !== 9) {
      const d0 = anchors.deck[0]
      const back = Math.max(aft, d0 - 0.12)
      /** A blade `up` above the lid, `chord` long, on two stands (from the lid, or hung from above for the swan neck). */
      const wing = (up: number, chord: number, span: number, plates: number, swan = false): void => {
        const cx = d0 + 0.14, cy = top(cx) + up
        across('spoiler', 'kit', blade(cx, cy, chord, 0.036, -0.14), -span, span)
        if (swan) {
          pair('spoiler', 'kit', [on(cx + 0.02, -0.01), on(cx + 0.14, -0.01), [cx + 0.16, cy + 0.07], [cx + 0.1, cy + 0.08]], 0.44, 0.47)
          pair('spoiler', 'kit', [[cx - 0.06, cy + 0.01], [cx + 0.16, cy + 0.07], [cx + 0.1, cy + 0.08], [cx - 0.06, cy + 0.035]], 0.44, 0.47)
        } else {
          pair('spoiler', 'kit', [on(cx - 0.06, -0.01), on(cx + 0.1, -0.01), [cx + 0.04, cy], [cx - 0.05, cy]], 0.5, 0.53)
        }
        if (plates > 0) pair('spoiler', 'kit', rect(cx - chord / 2 - 0.02, cx + chord / 2 + 0.02, cy - plates * 0.6, cy + plates * 0.5), span, span + 0.02)
      }
      switch (b.spoiler) {
        case 1: across('spoiler', 'kit', [on(d0 + 0.02, -0.01), on(d0, 0.045), on(d0 + 0.05, 0.05), on(d0 + 0.22, -0.01)], -0.8, 0.8); break
        case 2: across('spoiler', 'kit', [on(d0, -0.02), [back, top(d0) + 0.14], [back + 0.04, top(d0) + 0.15], on(d0 + 0.4, -0.01)], -0.82, 0.82); break
        case 3: wing(0.13, 0.32, 0.76, 0); break
        case 4: wing(0.24, 0.36, 0.78, 0.12); break
        case 5: wing(0.4, 0.4, 0.8, 0.2); break
        case 6: {
          wing(0.26, 0.36, 0.8, 0)
          const cx = d0 + 0.1
          across('spoiler', 'kit', blade(cx, top(d0 + 0.14) + 0.42, 0.3, 0.03, -0.2), -0.8, 0.8)
          pair('spoiler', 'kit', rect(cx - 0.22, cx + 0.26, top(d0 + 0.14) + 0.18, top(d0 + 0.14) + 0.5), 0.8, 0.82)
          break
        }
        case 7: wing(0.4, 0.4, 0.8, 0.16, true); break
        case 10: {
          across('spoiler', 'kit', [on(d0, -0.02), [back, top(d0) + 0.2], [back + 0.1, top(d0) + 0.22], [d0 + 0.5, top(d0 + 0.5) + 0.1], on(d0 + 0.62, -0.01)], -0.84, 0.84)
          across('spoiler', 'dark', [[back, top(d0) + 0.2], [back - 0.0, top(d0) + 0.225], [back + 0.1, top(d0) + 0.245], [back + 0.1, top(d0) + 0.22]], -0.84, 0.84)
          break
        }
      }
    } else if (b.spoiler === 8 || b.spoiler === 9) {
      const r0 = anchors.roof[0]
      const back = Math.max(aft, r0 - 0.16)
      if (b.spoiler === 8) across('spoiler', 'kit', [[back, top(r0) - 0.035], [back, top(r0) + 0.005], on(r0 + 0.3, 0.03), on(r0 + 0.32, -0.01)], -0.8, 0.8)
      else {
        const cx = r0 + 0.06, cy = top(r0 + 0.1) + 0.14
        across('spoiler', 'kit', blade(cx, cy, 0.34, 0.034, -0.12), -0.78, 0.78)
        pair('spoiler', 'kit', [on(cx - 0.02, -0.01), on(cx + 0.12, -0.01), [cx + 0.06, cy], [cx - 0.03, cy]], 0.5, 0.53)
        pair('spoiler', 'kit', rect(cx - 0.19, cx + 0.19, cy - 0.06, cy + 0.06), 0.78, 0.8)
      }
    }
  }

  // ---- the roof.
  if (b.roof > 0) {
    const [r0, r1] = anchors.roof
    const mid = (r0 + r1) / 2, len = r1 - r0
    switch (b.roof) {
      case 1: {
        const h = Math.min(0.3, len * 0.3)
        across('roof', 'kit', [on(mid - h, -0.01), on(mid - h + 0.05, 0.08), on(mid + h - 0.1, 0.1), on(mid + h, -0.01)], -0.2, 0.2)
        across('roof', 'dark', [on(mid + h - 0.11, 0.0), on(mid + h - 0.105, 0.092), on(mid + h + 0.006, -0.008)], -0.17, 0.17)
        break
      }
      case 2: pair('roof', 'trim', [on(r0 + 0.12, -0.005), on(r0 + 0.18, 0.06), on(r1 - 0.18, 0.06), on(r1 - 0.12, -0.005)], 0.6, 0.64); break
      case 3: {
        const h = Math.min(0.75, len / 2 - 0.04)
        across('roof', 'kit', [on(mid - h, 0.06), on(mid - h + 0.05, 0.3), on(mid + h * 0.6, 0.28), on(mid + h, 0.13), on(mid + h, 0.06)], -0.42, 0.42)
        for (const x of [mid - h * 0.6, mid + h * 0.5]) across('roof', 'dark', [on(x, -0.005), on(x, 0.06), on(x + 0.05, 0.06), on(x + 0.05, -0.005)], -0.66, 0.66)
        break
      }
      case 4: {
        const x1 = r1 - 0.12, x0 = x1 - 0.1
        across('roof', 'dark', [on(x0, -0.005), on(x0, 0.1), on(x1, 0.1), on(x1, -0.005)], -0.62, 0.62)
        // Six lamps along its face, lit with the head lamps.
        for (let i = 0; i < 6; i++) { const z = -0.57 + i * 0.196; across('roof', 'lens', [on(x1, 0.02), on(x1, 0.085), on(x1 + 0.012, 0.085), on(x1 + 0.012, 0.02)], z, z + 0.16) }
        break
      }
      case 5: across('roof', 'kit', [on(r0 + 0.14, -0.005), on(r0 + 0.2, 0.12), on(r0 + 0.27, 0.1), on(r0 + 0.5, -0.005)], -0.03, 0.03); break
    }
  }

  // ---- the arches, over each wheel: a band of four quads from the front of the wheel to its back.
  if (b.flares > 0) {
    const tone: KitTone = b.flares === 1 ? 'dark' : 'kit'
    const thick = [0, 0.035, 0.07, 0.1][b.flares]
    const zOut = Math.min(side, SKIN + BEVEL + [0, 0.015, 0.07, 0.11][b.flares])
    // Round the body's own arch (archOf): its edge and `thick` metres beyond it, as the kind's scale will draw them.
    for (const cx of [arch.x, -arch.x]) {
      // Eight flat pieces from 20 to 160 degrees; their inner edges touch the arch's and never cross into it.
      const steps = 8, sweep = (140 / steps) * (Math.PI / 180)
      const clear = 1 / Math.cos(sweep / 2)
      for (let i = 0; i < steps; i++) {
        const a0 = (20 * Math.PI) / 180 + sweep * i, a1 = a0 + sweep
        const p = (a: number, more: number): Pt => [cx + Math.cos(a) * arch.rx * (clear + more / arch.radius), arch.cy + Math.sin(a) * arch.ry * (clear + more / arch.radius)]
        pair('flares', tone, [p(a0, 0), p(a0, thick), p(a1, thick), p(a1, 0)], SKIN, zOut)
      }
    }
  }

  // ---- the exhaust's tips.
  if (b.exhaust > 0) {
    const y = floor - 0.035
    const pipe = (z: number, r = 0.05): void => along('exhaust', 'metal', ring(z, y, r), aft, Math.min(tail + 0.24, behind))
    switch (b.exhaust) {
      case 1: pipe(0.52); break
      case 2: pipe(0.44); pipe(0.57); break
      case 3: for (const z of [-0.57, -0.44, 0.44, 0.57]) pipe(z); break
      case 4: pipe(-0.065, 0.055); pipe(0.065, 0.055); break
      case 5: across('exhaust', 'metal', ring(sill0 + 0.06, floor - 0.03, 0.05), SKIN - 0.1, flank + 0.03); break
      case 6: if (anchors.stack) { const [x, z] = anchors.stack; pair('exhaust', 'metal', rect(x, x + 0.08, 0.95, top((anchors.roof[0] + anchors.roof[1]) / 2) + 0.24), z, Math.min(side, z + 0.08)) } break
    }
  }
  // Nothing hangs lower than a taller body's lowest stance leaves clear of the road: each outline is cut off there.
  const lowest = RIDE_HEIGHT - (RIDE_HEIGHT - MAX_DROP - ROAD_CLEAR) / kind.scale[1]
  const kept: KitShape[] = []
  for (const s of out) {
    if (s.poly.every(([, y]) => y >= lowest)) { kept.push(s); continue }
    const poly = cutBelow(s.poly, lowest)
    if (poly.length >= 3 && Math.abs(signedArea(poly)) > 2e-4) kept.push({ ...s, poly })
  }
  return kept
}

/** What a part keeps clear of the road with the body at its lowest, m. */
const ROAD_CLEAR = 0.045

/** A convex outline with everything below `y` cut away (still convex; empty when it was all below). */
function cutBelow(poly: readonly Pt[], y: number): Pt[] {
  const out: Pt[] = []
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[j], b = poly[i]
    const ain = a[1] >= y, bin = b[1] >= y
    if (ain !== bin) { const t = (y - a[1]) / (b[1] - a[1]); out.push([a[0] + (b[0] - a[0]) * t, y]) }
    if (bin) out.push(b)
  }
  return out
}

/** The extent of a kit: how far its prisms reach along and across (absolute values) and how low and high they go. */
export function kitExtent(shapes: readonly KitShape[]): { along: number; across: number; low: number; high: number } {
  let alongMax = 0, acrossMax = 0, low = Infinity, high = -Infinity
  for (const s of shapes) {
    for (const [u, v] of s.poly) {
      if (s.axis === 'z') alongMax = Math.max(alongMax, Math.abs(u))
      else acrossMax = Math.max(acrossMax, Math.abs(u))
      low = Math.min(low, v)
      high = Math.max(high, v)
    }
    const reach = Math.max(Math.abs(s.a0), Math.abs(s.a1))
    if (s.axis === 'z') acrossMax = Math.max(acrossMax, reach)
    else alongMax = Math.max(alongMax, reach)
  }
  return { along: alongMax, across: acrossMax, low, high }
}

/** Twice the signed area of an outline: positive when it runs counter-clockwise (x right, y up). */
export function signedArea(poly: readonly (readonly [number, number])[]): number {
  let a = 0
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) a += poly[j][0] * poly[i][1] - poly[i][0] * poly[j][1]
  return a
}

/**
 * A kit as triangles: positions and flat normals, three vertices a triangle, each with its tone's index in `tones`
 * (KIT_TONES order), in the body's own mesh space (the profile's, lowered by `rideHeight` so the chassis origin is
 * the mesh's, as fleetView.ts carBodyGeometry does). Each prism is its two caps (a fan: the outlines are convex) and
 * its walls, wound outward whichever way its outline was written.
 */
export const KIT_TONES: readonly KitTone[] = Object.freeze(['kit', 'trim', 'dark', 'metal', 'lens'])
export function kitTriangles(shapes: readonly KitShape[], rideHeight: number): { position: Float32Array; normal: Float32Array; tone: Float32Array } {
  const pos: number[] = [], nor: number[] = [], tone: number[] = []
  const tri = (a: readonly number[], b: readonly number[], c: readonly number[], t: number): void => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
    const len = Math.hypot(nx, ny, nz) || 1
    nx /= len; ny /= len; nz /= len
    for (const p of [a, b, c]) { pos.push(p[0], p[1] - rideHeight, p[2]); nor.push(nx, ny, nz); tone.push(t) }
  }
  for (const s of shapes) {
    const t = KIT_TONES.indexOf(s.tone)
    // Counter-clockwise seen from the far end of the axis (+z for 'z'; for 'x' the outline is (z, y), whose
    // counter-clockwise faces −x), so the caps and walls below wind outward.
    const ccw = signedArea(s.poly) > 0 ? s.poly : [...s.poly].reverse()
    const at = (p: readonly [number, number], a: number): number[] => (s.axis === 'z' ? [p[0], p[1], a] : [a, p[1], p[0]])
    const far = s.axis === 'z' ? s.a1 : s.a0, near = s.axis === 'z' ? s.a0 : s.a1
    for (let i = 1; i + 1 < ccw.length; i++) {
      tri(at(ccw[0], far), at(ccw[i], far), at(ccw[i + 1], far), t)
      tri(at(ccw[0], near), at(ccw[i + 1], near), at(ccw[i], near), t)
    }
    for (let i = 0, j = ccw.length - 1; i < ccw.length; j = i++) {
      const p0 = ccw[j], p1 = ccw[i]
      tri(at(p0, near), at(p1, near), at(p1, far), t)
      tri(at(p0, near), at(p1, far), at(p0, far), t)
    }
  }
  return { position: new Float32Array(pos), normal: new Float32Array(nor), tone: new Float32Array(tone) }
}
