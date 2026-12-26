// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It draws a car the workshop has changed (carBuild.ts): the one car of each kind that
 * wears the operator's build, in the place of the fleet's own instance of it (fleetView.ts), from the same pose
 * buffer. The body is the kind's own geometry under a material that reads the build from uniforms, so a change of
 * paint or light is a number written, never a shader built: eight finishes (the flake of a metallic, a pearl's and a
 * colour shift's turn of hue with the angle of view, a candy's depth, satin, matte, chrome) under a clear coat, a
 * second colour in six splits, two layers of vinyl out of nineteen designs drawn in the shader, the trim, the glass,
 * the cabin's lining and its light, the lamps and the running lights, all on the fleet's own regions (fleetView.ts
 * bodyRegions), so a lamp is where it was. The kit is one mesh of carKit.ts's prisms. The wheels are a lathe of their
 * own: a tyre, a lip and a face the build's rim is cut out of in the shader (fifteen rims from one formula's numbers),
 * with a brake disc and a caliper standing still behind the spokes, a spinner or a floating cap that does not turn
 * with the wheel, and the stance's camber and track. The underglow is one quad of light on the road. Rain mode and
 * the code dissolve wrap every material as they wrap the fleet's, and the brake lights follow the same pose.
 * A stock build draws nothing here: the fleet's instance is left as it is, so a city nobody has built a car in costs
 * nothing more than before. View-only: numbers in, matrices and uniforms out.
 * What breaks if it is removed? A build is kept and priced and never seen.
 */
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, MeshBasicNodeMaterial,
  MeshPhysicalNodeMaterial, MeshStandardNodeMaterial, PlaneGeometry, Quaternion, Vector2, Vector3, Vector4, type UniformNode,
} from 'three/webgpu'
import {
  Fn, If, abs, atan, attribute, cameraPosition, clamp, cos, dot, exp, float, floor, fract, frontFacing, hash, length, max, mix, mod, modelNormalMatrix,
  normalGeometry, normalize, positionGeometry, positionLocal, positionWorld, pow, select, sin, smoothstep, time, uniform, uv, vec2, vec3,
} from 'three/tsl'
import type { Node } from 'three/webgpu'
import { applyCodeDissolve } from '../01_Initialize_World/codeDissolve.ts'
import { applyMatrixMode } from '../01_Initialize_World/matrixMode.ts'
import { CAR, RIDE_HEIGHT, VEHICLE_KINDS, WHEELS, type VehicleKind } from './car.ts'
import { CABIN_GLOWS, GLOWS, PAINTS, STOCK, accentHex, fitBuild, isStock, paintHex, vinylHex, type Build } from './carBuild.ts'
import { WHEEL_TUCK, archOf, kitShapes, kitTriangles, stanceOf, wheelSpec, type Stance, type WheelSpec } from './carKit.ts'
import { PROFILES } from './carProfile.ts'
import { DISSOLVE_COLOR } from './dissolve.ts'
import { beaconOf, beaconPulse, bodyRegions, cabinLampLight, carBodyGeometry, type FleetView } from './fleetView.ts'
import { POSE } from './simProtocol.ts'

type F = Node<'float'>
type V3 = Node<'vec3'>
type B = Node<'bool'>

/** An sRGB hex as the linear colour the fleet's paint is (fleetView.ts: each channel to the power 2.2). */
export function linear(hex: number, out: Vector3 = new Vector3()): Vector3 {
  return out.set((((hex >> 16) & 255) / 255) ** 2.2, (((hex >> 8) & 255) / 255) ** 2.2, ((hex & 255) / 255) ** 2.2)
}

// ---------------------------------------------------------------- what each option is, in numbers

/** A finish as the material reads it: metalness, roughness, clear coat, flake, and how far the hue turns at a glancing angle (gain, power). */
export interface FinishSpec { readonly metal: number; readonly rough: number; readonly coat: number; readonly flake: number; readonly shift: number; readonly power: number }
/** The eight finishes, in carBuild.ts's order. Gloss is the fleet's own paint, number for number. */
export const FINISHES: readonly FinishSpec[] = Object.freeze([
  { metal: 0.55, rough: 0.28, coat: 0, flake: 0, shift: 0, power: 1 },
  { metal: 0.85, rough: 0.3, coat: 1, flake: 0.8, shift: 0, power: 1 },
  { metal: 0.4, rough: 0.24, coat: 1, flake: 0.25, shift: 0.55, power: 2 },
  { metal: 0.9, rough: 0.2, coat: 1, flake: 0.5, shift: 0, power: 1 },
  { metal: 0.5, rough: 0.5, coat: 0.25, flake: 0, shift: 0, power: 1 },
  { metal: 0.05, rough: 0.9, coat: 0, flake: 0, shift: 0, power: 1 },
  { metal: 1, rough: 0.04, coat: 0, flake: 0, shift: 0, power: 1 },
  { metal: 0.9, rough: 0.24, coat: 1, flake: 0.35, shift: 1.5, power: 1.2 },
].map((f) => Object.freeze(f)))

/** The glass tints (sRGB hex, metalness, roughness), carBuild.ts's order: the fleet's own first, then graphite, bronze and five mirrors. */
const GLASS: readonly (readonly [number, number, number])[] = Object.freeze([
  [0x262a2e, 0.2, 0.04], [0x3a3d42, 0.2, 0.05], [0x4a3524, 0.35, 0.05], [0x1f4e9e, 1, 0.05], [0xa4161a, 1, 0.05], [0xc9a227, 1, 0.05], [0x1b7f5a, 1, 0.05], [0xd8dadf, 1, 0.03],
])
/** The cabin linings (sRGB hex), carBuild.ts's order; the last is the carbon weave (drawn, not a colour). */
const CABINS: readonly number[] = Object.freeze([0x4d4b4a, 0x5a0f14, 0x8a5a2b, 0xd9d0bb, 0x1f3d7a, 0x1e4d2b, 0x4b1d4f, 0x2a2a2d])
/** The head lamps' light (sRGB hex), carBuild.ts's order: the fleet's warm white first. */
const HEADLAMPS: readonly number[] = Object.freeze([0xfff6ea, 0xf4f8ff, 0xbfe0ff, 0xffe066, 0xffb347, 0xd9c2ff, 0xc2ffe4])
/** The rims' finishes: sRGB hex (−1: the body's colour), metalness, roughness. */
const RIM_FINISHES: readonly (readonly [number, number, number])[] = Object.freeze([
  [0xcbcdd0, 0.9, 0.3], [0x0c0c0e, 0.6, 0.18], [0x4a4e54, 0.85, 0.35], [0xe6e8ec, 1, 0.05], [0xc9a227, 1, 0.2], [0x8c6a3f, 0.9, 0.32], [0xf2f1ec, 0.2, 0.3], [-1, 0.7, 0.3],
])
const RIM_LIPS: readonly number[] = Object.freeze([0, 0xe6e8ec, 0xa4161a, 0xc9a227])
const CALIPERS: readonly number[] = Object.freeze([0, 0xd62828, 0xf4b400, 0x1f4e9e, 0x1b7f5a, 0xe85d04, 0xb8bcc2, 0x0b0b0d])

/**
 * A rim as the wheel's shader cuts it: `count` spokes swept `twist` radians from hub to lip, each `w0` wide at the hub
 * and `w1` at the lip (half widths, in face radii), split into a pair `split` apart, laced with a second set swept the
 * other way, a solid hub out to `hub` and a solid band from `band` out; or a solid disc with `holes` round holes of
 * radius `hole` centred `at` from the hub.
 */
export interface RimSpec { readonly count: number; readonly twist: number; readonly w0: number; readonly w1: number; readonly split: number; readonly lace: boolean; readonly hub: number; readonly band: number; readonly holes: number; readonly hole: number; readonly at: number; readonly solid: boolean }
const spokes = (count: number, twist: number, w0: number, w1: number, hub: number, band: number, split = 0, lace = false): RimSpec =>
  Object.freeze({ count, twist, w0, w1, split, lace, hub, band, holes: 0, hole: 0, at: 0, solid: false })
const disc = (holes: number, hole: number, at: number): RimSpec => Object.freeze({ count: 1, twist: 0, w0: 0, w1: 0, split: 0, lace: false, hub: 1, band: 1, holes, hole, at, solid: true })
/** The sixteen rims, carBuild.ts's order: the fleet's plain disc first. */
export const RIMS: readonly RimSpec[] = Object.freeze([
  disc(0, 0, 0),
  spokes(5, 0, 0.11, 0.07, 0.24, 0.9), spokes(5, 0, 0.035, 0.03, 0.22, 0.9, 0.085), spokes(6, 0, 0.09, 0.06, 0.24, 0.9), spokes(7, 0.6, 0.075, 0.05, 0.22, 0.9),
  spokes(10, 0, 0.045, 0.035, 0.2, 0.91), spokes(12, 0.5, 0.022, 0.02, 0.18, 0.9, 0, true), spokes(14, 0.9, 0.06, 0.07, 0.2, 0.92), spokes(3, 0.5, 0.2, 0.16, 0.26, 0.9),
  spokes(5, 0, 0.1, 0.07, 0.3, 0.74), spokes(24, 0.35, 0.008, 0.008, 0.16, 0.93, 0, true), disc(5, 0.17, 0.6), spokes(5, 0, 0.16, 0.012, 0.2, 0.93),
  spokes(8, 1.2, 0.07, 0.09, 0.2, 0.91), disc(8, 0.075, 0.7), disc(12, 0.04, 0.82),
])

// ---------------------------------------------------------------- geometry

const WHEEL_HALF_WIDTH = 0.12
const WHEEL_SEGMENTS = 28

/** A lathe about the z axis from rings of (z, r), mirrored in z: positions, smooth normals and each band's zone. */
function lathe(bands: readonly (readonly [z0: number, r0: number, z1: number, r1: number, zone: number])[]): BufferGeometry {
  const pos: number[] = [], nor: number[] = [], zone: number[] = []
  for (const side of [1, -1]) {
    for (const [z0, r0, z1, r1, zn] of bands) {
      // The band's outward normal in the (z, r) plane: its direction turned a quarter, away from the wheel's middle.
      const dz = z1 - z0, dr = r1 - r0
      const len = Math.hypot(dz, dr) || 1
      const nz = (dr / len) * -1, nr = dz / len
      for (let i = 0; i < WHEEL_SEGMENTS; i++) {
        const a0 = (i / WHEEL_SEGMENTS) * Math.PI * 2, a1 = ((i + 1) / WHEEL_SEGMENTS) * Math.PI * 2
        const quad: [number, number, number][] = [[z0, r0, a0], [z1, r1, a0], [z1, r1, a1], [z0, r0, a0], [z1, r1, a1], [z0, r0, a1]]
        // Mirrored in z the winding turns over, so the triangle is written the other way round.
        const order = side > 0 ? [0, 1, 2, 3, 4, 5] : [0, 2, 1, 3, 5, 4]
        for (const k of order) {
          const [z, r, a] = quad[k]
          pos.push(Math.cos(a) * r, Math.sin(a) * r, z * side)
          nor.push(Math.cos(a) * nr, Math.sin(a) * nr, nz * side)
          zone.push(zn)
        }
      }
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3))
  g.setAttribute('zone', new BufferAttribute(new Float32Array(zone), 1))
  return g
}

/** How far in from the tyre's wall a rim's face sits, m. */
const faceInset = (spec: WheelSpec): number => 0.012 + WHEEL_HALF_WIDTH * 1.5 * spec.dish
/** The radius the rim's face is cut within, m (inside the lip and the barrel's step). */
export const faceRadius = (spec: WheelSpec): number => CAR.wheelRadius * spec.rim * 0.94

/**
 * The wheel for a build, at the fleet wheel's own radius and width (the instance's scale sets the kind's and the
 * size's): the tread and its shoulder and the tyre's wall (zone 0), then the lip, the barrel down to the face and the
 * face itself (zone 1), both sides alike so a left wheel is a right one turned about.
 */
export function wheelGeometry(spec: WheelSpec): BufferGeometry {
  const R = CAR.wheelRadius, hw = WHEEL_HALF_WIDTH
  const rim = R * spec.rim, face = faceRadius(spec), fz = hw - faceInset(spec)
  return lathe([
    [0, R, hw * 0.8, R, 0], [hw * 0.8, R, hw, R * 0.95, 0], [hw, R * 0.95, hw, rim, 0],
    [hw, rim, hw - 0.01, rim * 0.985, 1], [hw - 0.01, rim * 0.985, fz, face, 1], [fz, face, fz, 0.0001, 1],
  ])
}

/**
 * What stands still behind the spokes: a dark backing across the barrel (zone 0), the brake disc (zone 1) and a
 * caliper over its upper rear quarter (zone 2), both sides alike.
 */
export function hubGeometry(spec: WheelSpec): BufferGeometry {
  const face = faceRadius(spec), fz = WHEEL_HALF_WIDTH - faceInset(spec)
  const dz = Math.max(0.01, fz - 0.03)
  const g = lathe([[0.004, face * 0.99, 0.004, 0.0001, 0], [dz, face * 0.74, dz, face * 0.2, 1], [dz - 0.012, face * 0.74, dz, face * 0.74, 1]])
  // The caliper: a block over the disc's rim between two angles, standing proud of the disc.
  const pos = Array.from(g.getAttribute('position').array as Float32Array), nor = Array.from(g.getAttribute('normal').array as Float32Array)
  const zone = Array.from(g.getAttribute('zone').array as Float32Array)
  const r0 = face * 0.44, r1 = face * 0.8, a0 = (110 * Math.PI) / 180, a1 = (160 * Math.PI) / 180, steps = 4
  for (const side of [1, -1]) {
    const zf = (dz + 0.016) * side
    for (let i = 0; i < steps; i++) {
      const b0 = a0 + ((a1 - a0) * i) / steps, b1 = a0 + ((a1 - a0) * (i + 1)) / steps
      const quad = [[r0, b0], [r1, b0], [r1, b1], [r0, b0], [r1, b1], [r0, b1]]
      for (const k of side > 0 ? [0, 1, 2, 3, 4, 5] : [0, 2, 1, 3, 5, 4]) {
        const [r, a] = quad[k]
        pos.push(Math.cos(a) * r, Math.sin(a) * r, zf)
        nor.push(0, 0, side)
        zone.push(2)
      }
    }
  }
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3))
  g.setAttribute('zone', new BufferAttribute(new Float32Array(zone), 1))
  return g
}

/** How many steps a well's arc is drawn in. */
const WELL_STEPS = 14

/**
 * The four wheel wells of `kind`, in the body's own space (carBodyGeometry's): behind each arch (carKit.ts archOf) a
 * wall across it, inboard of the wheel, and a band from that wall out to the skin along the arch's edge, both only
 * above the body's underside. They are what shows round a wheel through the arch in place of the cabin's lining.
 */
export function wellGeometry(kind: VehicleKind): BufferGeometry {
  const arch = archOf(kind)
  // A hair outside the arch's own edge, so the skin's cut edge hides the band's.
  const rx = arch.rx * 1.01, ry = arch.ry * 1.01
  // The arc runs between the two places the arch's edge meets the underside.
  const from = Math.asin(Math.min(1, Math.max(-1, (arch.floor - arch.cy) / ry)))
  const pos: number[] = []
  const tri = (a: readonly number[], b: readonly number[], c: readonly number[]): void => { pos.push(...a, ...b, ...c) }
  for (const cx of [arch.x, -arch.x]) {
    for (const side of [1, -1]) {
      const zin = arch.inner * side, zout = CAR.halfWidth * side
      const at = (i: number): [number, number] => {
        const a = from + ((Math.PI - 2 * from) * i) / WELL_STEPS
        return [cx + Math.cos(a) * rx, arch.cy + Math.sin(a) * ry - RIDE_HEIGHT]
      }
      const [x0, y0] = at(0)
      for (let i = 0; i < WELL_STEPS; i++) {
        const [xa, ya] = at(i), [xb, yb] = at(i + 1)
        tri([xa, ya, zin], [xa, ya, zout], [xb, yb, zout])
        tri([xa, ya, zin], [xb, yb, zout], [xb, yb, zin])
        if (i > 0) tri([x0, y0, zin], [xa, ya, zin], [xb, yb, zin])
      }
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.computeVertexNormals()
  return g
}

/** The kit of `build` on `kind` as a mesh's geometry (carKit.ts kitTriangles), or null for a body with no kit. */
export function kitGeometry(kind: VehicleKind['id'], build: Build): BufferGeometry | null {
  const shapes = kitShapes(kind, build)
  if (shapes.length === 0) return null
  const t = kitTriangles(shapes, RIDE_HEIGHT)
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(t.position, 3))
  g.setAttribute('normal', new BufferAttribute(t.normal, 3))
  g.setAttribute('tone', new BufferAttribute(t.tone, 1))
  return g
}

/** A kit with nothing in it: the kit's attributes at no length, so its mesh (hidden meanwhile) is still one the kit's material can be built for. */
function emptyKit(): BufferGeometry {
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(0), 3))
  g.setAttribute('normal', new BufferAttribute(new Float32Array(0), 3))
  g.setAttribute('tone', new BufferAttribute(new Float32Array(0), 1))
  return g
}

// ---------------------------------------------------------------- shading

const one = (c: B): F => select(c, float(1), float(0))
/** 1 at and below `lo`, 0 at and above `hi`, smooth between: a smoothstep written with its edges in order (one whose first edge is the greater is no defined value in WGSL). */
const fall = (lo: number, hi: number, x: F): F => float(1).sub(smoothstep(lo, hi, x))
/** A twill weave on a surface: two dark greys in diagonal steps, a hand's breadth to the centimetre. */
const weave = (p: V3): V3 => {
  const cell = floor(p.x.add(p.z).mul(90)).add(floor(p.y.mul(90)))
  return mix(vec3(0.012, 0.012, 0.014), vec3(0.06, 0.06, 0.066), one(mod(cell, 4).lessThan(2)))
}

/**
 * How much of a point a vinyl design covers, 0 or 1 (the nose fade in between): design `d` of carBuild.ts's vinyl
 * slot, at the body's own position `p` and normal `n`, `y` above the road. A flank is a face that looks across the
 * car; a lid looks up, ahead or behind (the bonnet, the roof, the boot, the nose and the tail).
 */
export const vinylMask = Fn(([d, p, n, y]: [F, V3, V3, F]): F => {
  const m = float(0).toVar()
  const flank = abs(n.z).greaterThan(0.5)
  const lid = flank.not()
  const az = abs(p.z)
  /** Across a face: up a flank, across a lid. */
  const t = select(flank, y, p.z)
  const x = p.x
  const within = (v: F, lo: number, hi: number): B => v.greaterThan(lo).and(v.lessThan(hi))
  If(d.lessThan(0.5), () => { m.assign(0) })
    .ElseIf(d.lessThan(1.5), () => { m.assign(one(lid.and(within(az, 0.08, 0.3)))) })
    .ElseIf(d.lessThan(2.5), () => { m.assign(one(lid.and(az.lessThan(0.2)))) })
    .ElseIf(d.lessThan(3.5), () => { m.assign(one(lid.and(within(p.z, 0.28, 0.56).or(within(p.z, 0.6, 0.64))))) })
    .ElseIf(d.lessThan(4.5), () => { m.assign(one(flank.and(within(y, 0.66, 0.74)))) })
    .ElseIf(d.lessThan(5.5), () => { m.assign(one(flank.and(within(y, 0.44, 0.52).or(within(y, 0.54, 0.56))))) })
    .ElseIf(d.lessThan(6.5), () => {
      const back = fall(-2.0, 1.9, x)
      m.assign(one(flank.and(abs(y.sub(back.mul(0.22).add(0.5))).lessThan(back.mul(0.05).add(0.02)))))
    })
    .ElseIf(d.lessThan(7.5), () => {
      const s = x.mul(0.7).add(y.sub(0.7).mul(1.5))
      m.assign(one(flank.and(abs(s.add(0.1)).lessThan(0.16).or(abs(s.sub(0.32)).lessThan(0.05)))))
    })
    .ElseIf(d.lessThan(8.5), () => { m.assign(one(flank.and(within(y, 0.5, 0.74)).and(mod(floor(x.div(0.12)).add(floor(y.div(0.12))), 2).lessThan(0.5)))) })
    .ElseIf(d.lessThan(9.5), () => {
      const edge = abs(sin(t.mul(11))).mul(0.55).add(0.9).sub(abs(sin(t.mul(23).add(1))).mul(0.22))
      m.assign(one(x.greaterThan(edge).and(y.greaterThan(0.42))))
    })
    .ElseIf(d.lessThan(10.5), () => { m.assign(smoothstep(0.4, 2.2, x)) })
    .ElseIf(d.lessThan(11.5), () => {
      const u = x.div(0.16), v = t.div(0.14)
      const fu = fract(u).sub(0.5), fv = fract(v.add(mod(floor(u), 2).mul(0.5))).sub(0.5)
      m.assign(one(max(abs(fu), abs(fv)).lessThan(fall(-1.8, 1.6, x).mul(0.45))))
    })
    .ElseIf(d.lessThan(12.5), () => {
      m.assign(one(flank.and(abs(y.sub(0.88)).lessThan(0.008).or(abs(y.sub(0.85)).lessThan(0.004))).or(lid.and(abs(az.sub(0.62)).lessThan(0.008).or(abs(az.sub(0.58)).lessThan(0.004))))))
    })
    .ElseIf(d.lessThan(13.5), () => {
      const g = 0.22
      const cu = floor(x.div(g)), cv = floor(t.div(g)), fu = fract(x.div(g)), fv = fract(t.div(g))
      const seed = cu.add(64).mul(131).add(cv.add(64).mul(17))
      const h1 = hash(seed), h2 = hash(seed.add(7)), h3 = hash(seed.add(19))
      const row = h1.greaterThan(0.45).and(abs(fv.sub(0.5)).lessThan(0.07))
      const column = h2.greaterThan(0.6).and(abs(fu.sub(0.5)).lessThan(0.07))
      const pad = h3.greaterThan(0.8).and(length(vec2(fu.sub(0.5), fv.sub(0.5))).lessThan(0.18))
      m.assign(one(row.or(column).or(pad).and(y.greaterThan(0.44))))
    })
    .ElseIf(d.lessThan(14.5), () => {
      const a = floor(x.add(y.mul(1.6)).div(0.34)), b = floor(x.sub(y.mul(1.6)).div(0.34))
      m.assign(one(flank.and(within(y, 0.44, 0.92)).and(mod(a.add(b), 2).lessThan(0.5))))
    })
    .ElseIf(d.lessThan(15.5), () => { m.assign(one(flank.and(within(x, -1.5, 0.5)).and(y.greaterThan(0.44)).and(fract(x.add(abs(y.sub(0.64)).mul(0.9)).div(0.42)).lessThan(0.3)))) })
    .ElseIf(d.lessThan(16.5), () => {
      const door = length(vec2(x.add(0.25), y.sub(0.68)))
      const nose = length(vec2(x.sub(1.62), p.z))
      const ring = (r: F): B => r.lessThan(0.22).or(within(r, 0.25, 0.28))
      m.assign(one(flank.and(ring(door)).or(lid.and(x.greaterThan(0.9)).and(ring(nose)))))
    })
    .ElseIf(d.lessThan(17.5), () => {
      const xs = x.sub(select(flank, y.sub(0.6).mul(0.35), float(0)))
      const bars = within(xs, 1.22, 1.32).or(within(xs, 1.42, 1.52))
      m.assign(one(bars.and(flank.and(within(y, 0.46, 0.84)).or(lid.and(az.greaterThan(0.4))))))
    })
    .ElseIf(d.lessThan(18.5), () => {
      const s = abs(fract(t.div(0.42).add(0.5)).sub(0.5)).mul(2)
      m.assign(one(x.greaterThan(s.mul(1.5).add(0.5)).and(y.greaterThan(0.44))))
    })
    .Else(() => {
      const column = floor(x.div(0.075))
      const h = hash(column.add(200))
      const run = fract(t.mul(2.2).add(h.mul(9)))
      m.assign(one(h.greaterThan(0.3).and(run.lessThan(0.6)).and(fract(x.div(0.075)).lessThan(0.62)).and(fract(t.div(0.05)).lessThan(0.68)).and(y.greaterThan(0.44))))
    })
  return m
})

/** The uniforms one built car's materials read: written by BuiltCar.apply, never rebuilt. */
export interface BuildUniforms {
  paint: UniformNode<'vec3', Vector3>; accent: UniformNode<'vec3', Vector3>
  /** metalness, roughness, clear coat, flake. */
  surface: UniformNode<'vec4', Vector4>
  /** The hue's turn with the angle of view: gain, power. */
  shift: UniformNode<'vec2', Vector2>
  twoTone: UniformNode<'float', number>
  /** The roof line the roof split starts at, m above the road. */
  roofLine: UniformNode<'float', number>
  /** rgb and whether it is the weave. */
  trim: UniformNode<'vec4', Vector4>; trimSurface: UniformNode<'vec2', Vector2>
  glass: UniformNode<'vec3', Vector3>; glassSurface: UniformNode<'vec2', Vector2>
  cabin: UniformNode<'vec4', Vector4>; cabinGlow: UniformNode<'vec3', Vector3>
  head: UniformNode<'vec3', Vector3>; tailMode: UniformNode<'float', number>
  /** rgb and whether they are fitted. */
  running: UniformNode<'vec4', Vector4>
  /** Each layer: its design, metalness, roughness. */
  vinyl: UniformNode<'vec3', Vector3>; vinylColour: UniformNode<'vec3', Vector3>
  vinyl2: UniformNode<'vec3', Vector3>; vinyl2Colour: UniformNode<'vec3', Vector3>
  /** The kit: rgb and whether it is the weave; metalness, roughness, clear coat. */
  kit: UniformNode<'vec4', Vector4>; kitSurface: UniformNode<'vec3', Vector3>
  /** The rim: count, twist, hub half width, lip half width; split, laced, hub radius, band radius; holes, hole radius, hole centre, solid. */
  rimA: UniformNode<'vec4', Vector4>; rimB: UniformNode<'vec4', Vector4>; rimC: UniformNode<'vec4', Vector4>
  rimColour: UniformNode<'vec3', Vector3>; rimSurface: UniformNode<'vec2', Vector2>
  /** rgb and whether a lip is fitted. */
  rimLip: UniformNode<'vec4', Vector4>
  /** The tyre wall: rgb, and 0 plain, 1 a wide band, 2 a stripe. */
  wall: UniformNode<'vec4', Vector4>
  /** The centre cap: 0 fixed, 1 spinner, 2 floating, 3 three ears. */
  cap: UniformNode<'float', number>
  /** The rim's fraction of the wheel's radius, and the face's radius in metres. */
  rimRadius: UniformNode<'vec2', Vector2>
  /** rgb and whether calipers are fitted. */
  caliper: UniformNode<'vec4', Vector4>
  /** rgb and the mode: 0 steady, 1 breathing, 2 pulse, 3 chase. */
  glow: UniformNode<'vec4', Vector4>
  brake: UniformNode<'float', number>
  /** The nitrous lamp in the cabin, 0..1 (fleetView.ts cabinLampLight; BuiltCars.cabinLamps sets it each frame). */
  burn: UniformNode<'float', number>
  /** The code dissolve's amounts: the body's, and the wheels'. */
  dissolve: UniformNode<'float', number>; wheelDissolve: UniformNode<'float', number>
}

export function createBuildUniforms(): BuildUniforms {
  const v2 = (): UniformNode<'vec2', Vector2> => uniform(new Vector2())
  const v3 = (): UniformNode<'vec3', Vector3> => uniform(new Vector3())
  const v4 = (): UniformNode<'vec4', Vector4> => uniform(new Vector4())
  const f = (): UniformNode<'float', number> => uniform(0)
  return {
    paint: v3(), accent: v3(), surface: v4(), shift: v2(), twoTone: f(), roofLine: f(), trim: v4(), trimSurface: v2(), glass: v3(), glassSurface: v2(), cabin: v4(), cabinGlow: v3(),
    head: v3(), tailMode: f(), running: v4(), vinyl: v3(), vinylColour: v3(), vinyl2: v3(), vinyl2Colour: v3(), kit: v4(), kitSurface: v3(),
    rimA: v4(), rimB: v4(), rimC: v4(), rimColour: v3(), rimSurface: v2(), rimLip: v4(), wall: v4(), cap: f(), rimRadius: v2(), caliper: v4(), glow: v4(),
    brake: f(), burn: f(), dissolve: f(), wheelDissolve: f(),
  }
}

/** A vinyl finish as metalness and roughness, carBuild.ts's order: gloss, matte, metallic, reflective. */
const VINYL_FINISH: readonly (readonly [number, number])[] = Object.freeze([[0.1, 0.3], [0, 0.85], [0.85, 0.32], [1, 0.08]])

/**
 * Writes `build` (already fitted to `kind`) into the uniforms; `factory` is the fleet's own paint for that car,
 * 0xRRGGBB. Returns nothing a frame needs: the stance and the wheel's numbers are carKit.ts's.
 */
export function writeBuildUniforms(u: BuildUniforms, kind: VehicleKind, build: Build, factory: number): void {
  const base = paintHex(build.paint, factory)
  const finish = FINISHES[build.finish] ?? FINISHES[0]
  const second = accentHex(build, factory)
  // A candy is its colour deepened; chrome is the colour as a tint of bright metal.
  linear(base, u.paint.value)
  if (build.finish === 3) u.paint.value.set(u.paint.value.x ** 1.5, u.paint.value.y ** 1.5, u.paint.value.z ** 1.5)
  if (build.finish === 6) u.paint.value.lerp(new Vector3(0.9, 0.9, 0.92), 0.8)
  linear(second, u.accent.value)
  u.surface.value.set(finish.metal, finish.rough, finish.coat, finish.flake)
  u.shift.value.set(finish.shift, finish.power)
  u.twoTone.value = build.twoTone
  u.roofLine.value = Math.max(...PROFILES[kind.id].map(([, y]) => y)) - 0.14
  const trims: readonly (readonly [number, number, number, number])[] = [[0x2b2b2d, 0.2, 0.6, 0], [base, finish.metal, finish.rough, 0], [0xe6e8ec, 1, 0.06, 0], [0x1c1c1e, 0.3, 0.35, 1]]
  const [th, tm, tr, tw] = trims[build.trim] ?? trims[0]
  const c = linear(th)
  u.trim.value.set(c.x, c.y, c.z, tw)
  u.trimSurface.value.set(tm, tr)
  const [gh, gm, gr] = GLASS[build.glass] ?? GLASS[0]
  linear(gh, u.glass.value)
  u.glassSurface.value.set(gm, gr)
  const lining = linear(CABINS[build.cabin] ?? CABINS[0])
  u.cabin.value.set(lining.x, lining.y, lining.z, build.cabin === 7 ? 1 : 0)
  if (build.cabinGlow > 0) linear(CABIN_GLOWS[build.cabinGlow - 1].hex, u.cabinGlow.value)
  else u.cabinGlow.value.set(0, 0, 0)
  linear(HEADLAMPS[build.headlamp] ?? HEADLAMPS[0], u.head.value)
  u.tailMode.value = build.tailLamp
  const glowHex = build.glow > 0 ? GLOWS[build.glow - 1].hex : 0xffffff
  const brow = linear(build.running === 2 ? 0xffb347 : build.running === 3 ? glowHex : 0xf4f8ff)
  u.running.value.set(brow.x, brow.y, brow.z, build.running > 0 ? 1 : 0)
  const layer = (design: number, colour: number, fin: number, at: UniformNode<'vec3', Vector3>, col: UniformNode<'vec3', Vector3>): void => {
    const [m, r] = VINYL_FINISH[fin] ?? VINYL_FINISH[0]
    at.value.set(design, m, r)
    linear(vinylHex(colour, base), col.value)
  }
  layer(build.vinyl, build.vinylColour, build.vinylFinish, u.vinyl, u.vinylColour)
  layer(build.vinyl2, build.vinyl2Colour, build.vinyl2Finish, u.vinyl2, u.vinyl2Colour)
  const kits: readonly (readonly [number, number, number, number, number])[] = [[base, finish.metal, finish.rough, finish.coat, 0], [0x0c0c0e, 0.4, 0.2, 1, 0], [0x1c1c1e, 0.3, 0.3, 1, 1], [second, finish.metal, finish.rough, finish.coat, 0]]
  const [kh, km, kr, kc, kw] = kits[build.partFinish] ?? kits[0]
  const kcol = linear(kh)
  u.kit.value.set(kcol.x, kcol.y, kcol.z, kw)
  u.kitSurface.value.set(km, kr, kc)
  const rim = RIMS[build.rim] ?? RIMS[0]
  u.rimA.value.set(rim.count, rim.twist, rim.w0, rim.w1)
  u.rimB.value.set(rim.split, rim.lace ? 1 : 0, rim.hub, rim.band)
  u.rimC.value.set(rim.holes, rim.hole, rim.at, rim.solid ? 1 : 0)
  const [rh, rm, rr] = RIM_FINISHES[build.rimFinish] ?? RIM_FINISHES[0]
  linear(rh < 0 ? base : rh, u.rimColour.value)
  u.rimSurface.value.set(rm, rr)
  const lip = linear(RIM_LIPS[build.rimLip] ?? 0)
  u.rimLip.value.set(lip.x, lip.y, lip.z, build.rimLip > 0 ? 1 : 0)
  const wall = linear(build.tyre === 3 ? 0xd62828 : 0xf2f1ec)
  u.wall.value.set(wall.x, wall.y, wall.z, build.tyre === 0 ? 0 : build.tyre === 1 ? 1 : 2)
  u.cap.value = build.cap
  const spec = wheelSpec(build)
  u.rimRadius.value.set(spec.rim, faceRadius(spec))
  const cal = linear(CALIPERS[build.caliper] ?? 0)
  u.caliper.value.set(cal.x, cal.y, cal.z, build.caliper > 0 ? 1 : 0)
  const glow = linear(glowHex)
  u.glow.value.set(build.glow > 0 ? glow.x : 0, build.glow > 0 ? glow.y : 0, build.glow > 0 ? glow.z : 0, build.glowMode)
}

type Night = UniformNode<'float', number>
type Mode = UniformNode<'vec4', Vector4> | null

/** A built body's material for `kind`: the fleet's regions, painted from the uniforms; then rain mode and the dissolve. */
export function builtBodyMaterial(kind: VehicleKind, u: BuildUniforms, night: Night, matrixMode: Mode): MeshPhysicalNodeMaterial {
  const mat = new MeshPhysicalNodeMaterial()
  const { p, n, y, glass, front, rear, head, tail, grille, bumper, bed } = bodyRegions(kind)
  // How glancing the view is: 0 square on, 1 edge on. Taken from the face's own normal and the eye's place, not from
  // three's normalView and positionViewDirection: those are variables three sets where a shader first reads them, and
  // read first here, inside the paint's branch, they stayed unset for every fragment outside it (the glass, the lamps,
  // the trim and the whole lining were lit with no normal: the cabin drew black from the driver's seat).
  const glance = float(1).sub(clamp(abs(dot(normalize(modelNormalMatrix.mul(n)), normalize(cameraPosition.sub(positionWorld)))), 0, 1))
  // The second colour's share of the paint: the two-tone split.
  const tt = u.twoTone
  const top = n.y.greaterThan(0.35)
  const split: F = select(tt.lessThan(0.5), float(0),
    select(tt.lessThan(1.5), one(y.greaterThan(u.roofLine)),
      select(tt.lessThan(2.5), one(y.lessThan(0.62)),
        select(tt.lessThan(3.5), one(top.and(abs(p.x).greaterThan(1.2)).and(y.lessThan(u.roofLine.sub(0.06)))),
          select(tt.lessThan(4.5), smoothstep(0.2, 2.2, p.x),
            select(tt.lessThan(5.5), fall(-2.2, -0.2, p.x), one(y.greaterThan(0.84))))))))
  const toned = mix(u.paint, u.accent, split)
  const turned = mix(toned, u.accent, clamp(pow(glance, u.shift.y).mul(u.shift.x), 0, 1))
  // The flake: one cell in twelve of a four-millimetre grid catches the light.
  const cell = floor(p.mul(260)).add(2000)
  const spark = one(hash(cell.x.add(cell.y.mul(57)).add(cell.z.mul(113))).greaterThan(0.92)).mul(u.surface.w)
  let paint: V3 = turned.mul(spark.mul(0.6).add(1))
  let metal: F = u.surface.x
  let rough: F = u.surface.y.sub(spark.mul(0.1))
  for (const [layer, colour] of [[u.vinyl, u.vinylColour], [u.vinyl2, u.vinyl2Colour]] as const) {
    const cover = vinylMask(layer.x, p, n, y)
    paint = mix(paint, colour, cover)
    metal = mix(metal, layer.y, cover)
    rough = mix(rough, layer.z, cover)
  }
  const trimmed: B = grille.or(bumper)
  const trimColour = mix(u.trim.xyz, weave(p), u.trim.w)
  // The tail lamps: the two lamps as they came, or one bar across the tail.
  const bar = u.tailMode.greaterThan(2.5)
  const tailOn = bar.and(rear).and(y.greaterThan(0.68)).and(y.lessThan(0.76)).or(bar.not().and(tail))
  const tailHousing = select(u.tailMode.lessThan(0.5), vec3(0.5, 0.03, 0.03), select(u.tailMode.lessThan(1.5), vec3(0.1, 0.015, 0.015), select(u.tailMode.lessThan(2.5), vec3(0.7, 0.7, 0.72), vec3(0.4, 0.02, 0.02))))
  const brow = front.and(y.greaterThan(0.8)).and(y.lessThan(0.835)).and(abs(p.z).greaterThan(0.3)).and(u.running.w.greaterThan(0.5))
  let exterior: V3 = select(glass, u.glass, select(head, vec3(0.9, 0.9, 0.88), select(tailOn, tailHousing, select(trimmed, trimColour, paint))))
  if (bed) exterior = select(bed, vec3(0.06, 0.06, 0.062), exterior)
  exterior = select(brow, vec3(0.85, 0.85, 0.85), exterior)
  const lining = mix(u.cabin.xyz, weave(p), u.cabin.w)
  mat.side = DoubleSide
  // The wheel arches: the skin and the underside are open round each wheel, out from the well's wall (wellGeometry).
  const arch = archOf(kind)
  const ax = abs(p.x).sub(arch.x).div(arch.rx), ay = y.sub(arch.cy).div(arch.ry)
  const inArch = abs(p.z).greaterThan(arch.inner).and(ax.mul(ax).add(ay.mul(ay)).lessThan(1))
  mat.maskNode = frontFacing.or(glass.not()).and(inArch.not())
  mat.colorNode = select(frontFacing, exterior, lining)
  const inside = frontFacing.not()
  const plain: B = glass.or(trimmed).or(head).or(tailOn)
  mat.metalnessNode = select(inside, float(0.2), select(glass, u.glassSurface.x, select(trimmed, u.trimSurface.x, select(head.or(tailOn), float(0.2), metal))))
  mat.roughnessNode = select(inside, float(0.85), select(glass, u.glassSurface.y, select(trimmed, u.trimSurface.y, select(head.or(tailOn), float(0.3), rough))))
  mat.clearcoatNode = select(inside.or(plain), float(0), u.surface.z)
  mat.clearcoatRoughnessNode = float(0.06)
  const nightGlow = night.mul(0.9).add(0.1)
  // The tail lamps glow at night (a smoked lens less) and brighten with the brake, whatever their lens.
  const dim = select(u.tailMode.greaterThan(0.5).and(u.tailMode.lessThan(1.5)), float(0.45), float(1))
  const tailGlow = vec3(1.0, 0.05, 0.03).mul(nightGlow.mul(3).mul(dim).add(u.brake.mul(6)))
  let lamps: V3 = select(head, u.head.mul(nightGlow.mul(6)), select(tailOn, tailGlow, select(brow, u.running.xyz.mul(2.5), vec3(0))))
  if (kind.lights === 'interior') lamps = select(glass, vec3(1.0, 0.75, 0.45).mul(night.mul(0.6)), lamps)
  else if (kind.lights === 'beacon') lamps = select(beaconOf(kind.id, p, y), vec3(1.0, 0.45, 0.05).mul(beaconPulse().mul(5).add(0.5)), lamps)
  // Inside: the lining's own light, and over it the nitrous lamp while the tank burns, as in a car the fleet draws.
  mat.emissiveNode = select(frontFacing, lamps, u.cabinGlow.mul(night.mul(0.3).add(0.04)).add(cabinLampLight(p, y, u.burn)))
  if (matrixMode) applyMatrixMode(mat, matrixMode)
  applyCodeDissolve(mat, u.dissolve as unknown as F, positionLocal.mul(0), DISSOLVE_COLOR.cars)
  return mat
}

/** The wheel wells' material: bare dark lining, seen from either side. */
export function builtWellMaterial(u: BuildUniforms, matrixMode: Mode): MeshStandardNodeMaterial {
  const mat = new MeshStandardNodeMaterial()
  mat.side = DoubleSide
  mat.colorNode = vec3(0.012, 0.012, 0.014)
  mat.metalnessNode = float(0)
  mat.roughnessNode = float(0.92)
  if (matrixMode) applyMatrixMode(mat, matrixMode)
  applyCodeDissolve(mat, u.dissolve as unknown as F, positionLocal.mul(0), DISSOLVE_COLOR.cars)
  return mat
}

/** The kit's material: each prism's tone (carKit.ts KIT_TONES) from the uniforms. */
export function builtKitMaterial(u: BuildUniforms, night: Night, matrixMode: Mode): MeshPhysicalNodeMaterial {
  const mat = new MeshPhysicalNodeMaterial()
  const tone = attribute('tone', 'float') as F
  const p = positionGeometry
  const is = (k: number): B => abs(tone.sub(k)).lessThan(0.5)
  const kit = mix(u.kit.xyz, weave(p), u.kit.w)
  const trim = mix(u.trim.xyz, weave(p), u.trim.w)
  mat.colorNode = select(is(0), kit, select(is(1), trim, select(is(2), vec3(0.02, 0.02, 0.022), select(is(3), vec3(0.72, 0.73, 0.75), vec3(0.85, 0.85, 0.82)))))
  mat.metalnessNode = select(is(0), u.kitSurface.x, select(is(1), u.trimSurface.x, select(is(2), float(0.1), select(is(3), float(1), float(0.2)))))
  mat.roughnessNode = select(is(0), u.kitSurface.y, select(is(1), u.trimSurface.y, select(is(2), float(0.65), select(is(3), float(0.18), float(0.3)))))
  mat.clearcoatNode = select(is(0), u.kitSurface.z, float(0))
  mat.clearcoatRoughnessNode = float(0.06)
  mat.emissiveNode = select(is(4), u.head.mul(night.mul(0.9).add(0.1).mul(6)), vec3(0))
  if (matrixMode) applyMatrixMode(mat, matrixMode)
  applyCodeDissolve(mat, u.dissolve as unknown as F, positionLocal.mul(0), DISSOLVE_COLOR.cars)
  return mat
}

const TWO_PI = Math.PI * 2

/** Whether a point of the rim's face is metal: `a` its angle, `rr` its radius in face radii (0 hub, 1 lip). */
function rimMetal(u: BuildUniforms, a: F, rr: F): B {
  const count = u.rimA.x, twist = u.rimA.y
  const set = (sweep: F): B => {
    const cellAt = a.add(sweep.mul(rr)).mul(count).div(TWO_PI)
    // The arc from the nearest spoke's centre line, in face radii.
    const arc = abs(fract(cellAt.add(0.5)).sub(0.5)).mul(TWO_PI).div(count).mul(rr)
    return abs(arc.sub(u.rimB.x)).lessThan(mix(u.rimA.z, u.rimA.w, rr))
  }
  const laced = u.rimB.y.greaterThan(0.5).and(set(twist.negate()))
  const open = set(twist).or(laced).or(rr.lessThan(u.rimB.z)).or(rr.greaterThan(u.rimB.w))
  // A solid disc and its holes: the distance from the nearest hole's centre.
  const holes = max(u.rimC.x, 1)
  const off = abs(fract(a.mul(holes).div(TWO_PI).add(0.5)).sub(0.5)).mul(TWO_PI).div(holes)
  const from = length(vec2(rr.mul(cos(off)).sub(u.rimC.z), rr.mul(sin(off))))
  const holed = u.rimC.x.greaterThan(0.5).and(from.lessThan(u.rimC.y))
  return select(u.rimC.w.greaterThan(0.5), holed.not(), open)
}

/**
 * The wheels' material: the tyre and its wall, the lip, and the face the rim is cut from (what is not metal is
 * discarded, so the brake behind shows). `spin` is each wheel's rolling angle, for the cap that does not turn with it.
 */
export function builtWheelMaterial(u: BuildUniforms, matrixMode: Mode): MeshStandardNodeMaterial {
  const mat = new MeshStandardNodeMaterial()
  const p = positionGeometry, n = normalGeometry
  const zone = attribute('zone', 'float') as F
  const spin = attribute('spin', 'float') as F
  const radial = length(vec2(p.x, p.y))
  const a = atan(p.y, p.x)
  const flat = abs(n.z).greaterThan(0.9)
  const rimZone = zone.greaterThan(0.5)
  const face = rimZone.and(flat).and(radial.lessThan(u.rimRadius.y.mul(1.001)))
  const rr = radial.div(u.rimRadius.y)
  // The cap: a spinner's three blades turn on their own, a floating cap's bar stays level, three ears turn with the wheel.
  const level = a.add(spin)
  const blades = abs(fract(level.sub(time.mul(1.5)).add(rr.mul(0.9)).mul(3).div(TWO_PI).add(0.5)).sub(0.5)).mul(TWO_PI).div(3).mul(rr).lessThan(mix(float(0.1), float(0.03), rr)).and(rr.lessThan(0.66))
  const bar = abs(sin(level).mul(rr)).lessThan(0.035).and(rr.lessThan(0.2)).or(rr.greaterThan(0.2).and(rr.lessThan(0.24)))
  const ears = abs(fract(a.mul(3).div(TWO_PI).add(0.5)).sub(0.5)).mul(TWO_PI).div(3).mul(rr).lessThan(mix(float(0.09), float(0.0), rr.div(0.46))).and(rr.lessThan(0.46))
  const cap = u.cap.greaterThan(0.5).and(u.cap.lessThan(1.5)).and(blades).or(u.cap.greaterThan(1.5).and(u.cap.lessThan(2.5)).and(rr.lessThan(0.24))).or(u.cap.greaterThan(2.5).and(ears))
  const capMark = u.cap.greaterThan(1.5).and(u.cap.lessThan(2.5)).and(bar)
  const metal = rimMetal(u, a, rr).or(cap)
  mat.maskNode = face.not().or(metal)
  // The lip: the rim's outer edge, in its own colour where one is fitted.
  const lipAt = rimZone.and(face.not().or(rr.greaterThan(0.93)))
  const rimColour = select(lipAt.and(u.rimLip.w.greaterThan(0.5)), u.rimLip.xyz, select(face.and(capMark), vec3(0.02, 0.02, 0.022), u.rimColour))
  // The tyre's wall, between the rim and the shoulder: a wide band or a stripe.
  const R = CAR.wheelRadius
  const up = radial.sub(u.rimRadius.x.mul(R)).div(float(R).sub(u.rimRadius.x.mul(R)))
  const band = flat.and(u.wall.w.greaterThan(0.5)).and(select(u.wall.w.lessThan(1.5), up.greaterThan(0.15).and(up.lessThan(0.72)), up.greaterThan(0.42).and(up.lessThan(0.52))))
  mat.colorNode = select(rimZone, rimColour, select(band, u.wall.xyz, vec3(0.03, 0.03, 0.03)))
  mat.metalnessNode = select(rimZone, select(lipAt.and(u.rimLip.w.greaterThan(0.5)), float(1), u.rimSurface.x), float(0))
  mat.roughnessNode = select(rimZone, select(lipAt.and(u.rimLip.w.greaterThan(0.5)), float(0.12), u.rimSurface.y), select(band, float(0.6), float(0.85)))
  if (matrixMode) applyMatrixMode(mat, matrixMode)
  applyCodeDissolve(mat, u.wheelDissolve as unknown as F, positionLocal.mul(0), DISSOLVE_COLOR.cars)
  return mat
}

/** The hub's material: the dark backing, the brake disc with its swept slots, and the caliper in its colour. */
export function builtHubMaterial(u: BuildUniforms, matrixMode: Mode): MeshStandardNodeMaterial {
  const mat = new MeshStandardNodeMaterial()
  const p = positionGeometry
  const zone = attribute('zone', 'float') as F
  const isDisc = abs(zone.sub(1)).lessThan(0.5), isCaliper = zone.greaterThan(1.5)
  const rr = length(vec2(p.x, p.y)).div(u.rimRadius.y)
  const slot = abs(fract(atan(p.y, p.x).add(rr.mul(1.4)).mul(8).div(TWO_PI).add(0.5)).sub(0.5)).lessThan(0.06)
  const fitted = u.caliper.w.greaterThan(0.5)
  mat.side = DoubleSide
  mat.colorNode = select(isCaliper, select(fitted, u.caliper.xyz, vec3(0.05, 0.05, 0.055)), select(isDisc, select(slot, vec3(0.12, 0.12, 0.13), vec3(0.5, 0.5, 0.52)), vec3(0.012, 0.012, 0.014)))
  mat.metalnessNode = select(isDisc, float(0.9), select(isCaliper, float(0.4), float(0)))
  mat.roughnessNode = select(isDisc, float(0.4), select(isCaliper, float(0.35), float(0.9)))
  if (matrixMode) applyMatrixMode(mat, matrixMode)
  applyCodeDissolve(mat, u.wheelDissolve as unknown as F, positionLocal.mul(0), DISSOLVE_COLOR.cars)
  return mat
}

/** The underglow's reach: the quad's size (along, across), and the footprint the light spills from, m. */
export const GLOW = Object.freeze({ along: 6.2, across: 3.6, halfLength: 2.1, halfWidth: 0.8, height: 0.035 })

/**
 * The underglow: light added to the road under and round the car, fading with distance from its footprint, in the
 * build's mode. It is light, not a surface: rain mode (matrixMode.ts, its uniform's y at 1) puts it out with the lamps.
 */
export function builtGlowMaterial(u: BuildUniforms, night: Night, matrixMode: Mode = null): MeshBasicNodeMaterial {
  const mat = new MeshBasicNodeMaterial()
  const q = uv().sub(0.5).mul(vec2(GLOW.along, GLOW.across))
  const dx = max(abs(q.x).sub(GLOW.halfLength), 0), dz = max(abs(q.y).sub(GLOW.halfWidth), 0)
  const away = length(vec2(dx, dz))
  const spill = exp(away.mul(away).mul(-7))
  const mode = u.glow.w
  const breathing = sin(time.mul(1.6)).mul(0.35).add(0.65)
  const pulse = pow(abs(sin(time.mul(3.2))), 6).mul(0.8).add(0.2)
  const chase = fall(0, 0.5, abs(fract(q.x.div(GLOW.along).add(time.mul(0.6))).sub(0.5)).mul(2)).mul(0.75).add(0.25)
  const beat = select(mode.lessThan(0.5), float(1), select(mode.lessThan(1.5), breathing, select(mode.lessThan(2.5), pulse, chase)))
  const lit = spill.mul(beat).mul(night.mul(0.7).add(0.3)).mul(float(1).sub(u.dissolve as unknown as F))
  const level = matrixMode ? lit.mul(float(1).sub(matrixMode.y)) : lit
  mat.colorNode = u.glow.xyz.mul(level).mul(1.6)
  mat.transparent = true
  mat.blending = AdditiveBlending
  mat.depthWrite = false
  mat.fog = false
  return mat
}

// ---------------------------------------------------------------- one built car, and the set of them

const ZERO = new Matrix4().makeScale(0, 0, 0)

/** One car in its build: its meshes under one group, its uniforms, and the numbers its wheels stand by. */
export class BuiltCar {
  readonly group = new Group()
  readonly uniforms = createBuildUniforms()
  readonly body: Mesh
  readonly kit: Mesh
  readonly wells: Mesh
  readonly glow: Mesh
  readonly wheels: InstancedMesh
  readonly hubs: InstancedMesh
  /** The vehicle this car is (an index into the pose buffer), or −1 while it is nobody's. */
  index = -1
  build: Build
  stance: Stance
  spec: WheelSpec
  private readonly spin: InstancedBufferAttribute
  private kitKey = ''
  private wheelKey = ''
  private readonly shell = new Group()
  readonly kind: VehicleKind

  constructor(kind: VehicleKind, night: Night, matrixMode: Mode) {
    this.kind = kind
    const u = this.uniforms
    this.build = STOCK
    this.stance = { drop: 0, camber: 0, track: 0 }
    this.spec = { radius: 1, rim: 0.647, dish: 0 }
    this.body = new Mesh(carBodyGeometry(kind.id), builtBodyMaterial(kind, u, night, matrixMode))
    this.kit = new Mesh(emptyKit(), builtKitMaterial(u, night, matrixMode))
    this.kit.visible = false
    this.wells = new Mesh(wellGeometry(kind), builtWellMaterial(u, matrixMode))
    this.glow = new Mesh(new PlaneGeometry(GLOW.along, GLOW.across).rotateX(-Math.PI / 2), builtGlowMaterial(u, night, matrixMode))
    this.glow.position.y = (-RIDE_HEIGHT + GLOW.height) / kind.scale[1]
    this.glow.renderOrder = 2
    this.spin = new InstancedBufferAttribute(new Float32Array(4), 1)
    const wheelGeo = wheelGeometry(this.spec)
    wheelGeo.setAttribute('spin', this.spin)
    this.wheels = new InstancedMesh(wheelGeo, builtWheelMaterial(u, matrixMode), 4)
    this.hubs = new InstancedMesh(hubGeometry(this.spec), builtHubMaterial(u, matrixMode), 4)
    this.shell.add(this.body, this.kit, this.wells)
    this.group.add(this.shell, this.glow)
    this.group.scale.set(kind.scale[0], kind.scale[1], kind.scale[2])
    this.body.name = `Built:${kind.id}`
    this.kit.name = `Built:${kind.id}:kit`
    this.wells.name = `Built:${kind.id}:wells`
    this.wheels.name = `Built:${kind.id}:wheels`
    this.hubs.name = `Built:${kind.id}:hubs`
    this.glow.name = `Built:${kind.id}:glow`
    for (const mesh of [this.body, this.kit, this.wells, this.wheels, this.hubs]) { mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = true }
    this.glow.frustumCulled = false
    this.setVisible(false)
  }

  /** Every mesh this car draws: the group (body, kit, glow) and the wheels and hubs, which stand in the world. */
  get objects(): (Group | InstancedMesh)[] { return [this.group, this.wheels, this.hubs] }

  setVisible(on: boolean): void {
    this.group.visible = on
    this.wheels.visible = on
    this.hubs.visible = on
  }

  /** Wears `build` (fitted to the kind here) over the fleet's `factory` paint: uniforms written, the kit and the wheels rebuilt only when theirs changed. */
  apply(build: Build, factory: number): void {
    const b = fitBuild(build, this.kind.id)
    this.build = b
    this.stance = stanceOf(b)
    this.spec = wheelSpec(b)
    writeBuildUniforms(this.uniforms, this.kind, b, factory)
    const kitKey = [b.frontBumper, b.rearBumper, b.skirts, b.bonnet, b.spoiler, b.roof, b.flares, b.exhaust].join(',')
    if (kitKey !== this.kitKey) {
      this.kitKey = kitKey
      const g = kitGeometry(this.kind.id, b)
      this.kit.geometry.dispose()
      this.kit.geometry = g ?? emptyKit()
      this.kit.visible = g !== null
    }
    const wheelKey = `${b.rimSize},${this.spec.dish}`
    if (wheelKey !== this.wheelKey) {
      this.wheelKey = wheelKey
      const w = wheelGeometry(this.spec)
      w.setAttribute('spin', this.spin)
      this.wheels.geometry.dispose()
      this.wheels.geometry = w
      this.hubs.geometry.dispose()
      this.hubs.geometry = hubGeometry(this.spec)
    }
    this.glow.visible = b.glow > 0
    this.shell.position.y = -this.stance.drop / this.kind.scale[1]
  }

  /** Releases the meshes' geometries and materials. */
  dispose(): void {
    for (const mesh of [this.body, this.kit, this.wells, this.glow, this.wheels, this.hubs]) {
      mesh.geometry.dispose()
      ;(mesh.material as { dispose(): void }).dispose()
    }
  }
}

/**
 * The built cars of a fleet: at most one per kind, each in the place of the fleet's own instance of that vehicle.
 * `dress` gives a vehicle a build (a stock one gives it back to the fleet); `sync` runs after the fleet's own, from
 * the same poses, and takes each dressed vehicle's instance and wheels out of the fleet's meshes by a zero scale.
 */
export class BuiltCars {
  /** Everything the built cars draw, for the scene. */
  readonly group = new Group()
  private readonly cars: (BuiltCar | null)[] = VEHICLE_KINDS.map(() => null)
  private readonly m = new Matrix4()
  private readonly q = new Quaternion()
  private readonly q2 = new Quaternion()
  private readonly q3 = new Quaternion()
  private readonly q4 = new Quaternion()
  private readonly v3 = new Vector3()
  private readonly v4 = new Vector3()
  private readonly s3 = new Vector3()
  private readonly up = new Vector3(0, 1, 0)
  private readonly axle = new Vector3(0, 0, 1)
  private readonly fore = new Vector3(1, 0, 0)

  private readonly fleet: Pick<FleetView, 'bodies' | 'wheels' | 'kindOf' | 'slotOf' | 'count'>
  private readonly paint: readonly number[]
  private readonly night: Night
  private readonly matrixMode: Mode

  /** `paint`: the fleet's own colour per vehicle (SimMeta.paint); `night` and `matrixMode` as the fleet's view takes them. */
  constructor(fleet: Pick<FleetView, 'bodies' | 'wheels' | 'kindOf' | 'slotOf' | 'count'>, paint: readonly number[], night: Night, matrixMode: Mode = null) {
    this.fleet = fleet
    this.paint = paint
    this.night = night
    this.matrixMode = matrixMode
    this.group.name = 'BuiltCars'
  }

  /** The vehicle that wears `kind`'s build, or −1. */
  carOf(kind: number): number { return this.cars[kind]?.index ?? -1 }

  /** The build vehicle `index` wears here, or null when the fleet draws it. */
  buildOf(index: number): Build | null {
    const car = this.cars[this.fleet.kindOf[index]]
    return car && car.index === index ? car.build : null
  }

  /** How far vehicle `index`'s body sits down in its build, m (0 for a car the fleet draws): the driver's eye sits down with it. */
  dropOf(index: number): number {
    const car = index >= 0 && index < this.fleet.count ? this.cars[this.fleet.kindOf[index]] : null
    return car && car.index === index ? car.stance.drop : 0
  }

  /**
   * Vehicle `index` wears `build` from now on, in the place of any other car of its kind that wore one; a stock build
   * (or null) gives the vehicle back to the fleet. Returns whether a built car now draws it.
   */
  dress(index: number, build: Build | null): boolean {
    if (!Number.isInteger(index) || index < 0 || index >= this.fleet.count) return false
    const k = this.fleet.kindOf[index]
    const kind = VEHICLE_KINDS[k]
    const fitted = build ? fitBuild(build, kind.id) : null
    let car = this.cars[k]
    if (!fitted || isStock(fitted)) {
      if (car && car.index === index) { car.index = -1; car.setVisible(false) }
      return false
    }
    if (!car) {
      car = new BuiltCar(kind, this.night, this.matrixMode)
      this.cars[k] = car
      this.group.add(...car.objects)
    }
    car.index = index
    car.apply(fitted, this.paint[index] ?? 0x808080)
    car.setVisible(true)
    return true
  }

  /** The code dissolve's amounts for the built cars, from the fleet's staged ones (by vehicle, and four a vehicle for the wheels). */
  flushDissolve(bodies: Float32Array, wheels: Float32Array): void {
    for (const car of this.cars) {
      if (!car || car.index < 0) continue
      car.uniforms.dissolve.value = bodies[car.index] ?? 0
      const w = car.index * 4
      car.uniforms.wheelDissolve.value = Math.max(wheels[w] ?? 0, wheels[w + 1] ?? 0, wheels[w + 2] ?? 0, wheels[w + 3] ?? 0)
    }
  }

  /**
   * The nitrous lamps of the built cars (fleetView.ts cabinLamps lights the fleet's own instances, which a built car
   * is not drawn by): a built car that local player k drives (`drivings[k]`) takes slot k's level from `of`
   * (burnView.ts heat), and one nobody drives is dark.
   */
  cabinLamps(drivings: readonly number[], of: { heat(k: number): number }): void {
    for (const car of this.cars) {
      if (!car) continue
      const k = car.index >= 0 ? drivings.indexOf(car.index) : -1
      car.uniforms.burn.value = k >= 0 ? of.heat(k) : 0
    }
  }

  /** After the fleet's sync, from the same poses: each built car to its vehicle's pose, and that vehicle out of the fleet's meshes. */
  sync(poses: Float32Array): void {
    let hid = false
    for (const car of this.cars) {
      if (!car || car.index < 0) continue
      const i = car.index, o = i * POSE.stride
      const x = poses[o + POSE.x], y = poses[o + POSE.y], z = poses[o + POSE.z]
      const q = this.q.set(poses[o + POSE.qx], poses[o + POSE.qy], poses[o + POSE.qz], poses[o + POSE.qw])
      car.group.position.set(x, y, z)
      car.group.quaternion.copy(q)
      car.uniforms.brake.value = poses[o + POSE.brake] > 0.5 ? 1 : 0
      const [sx, , sz] = car.kind.scale
      const r = car.kind.wheel * car.spec.radius
      const drop = (1 - r) * CAR.wheelRadius
      const spin = (car.wheels.geometry.getAttribute('spin') as InstancedBufferAttribute).array as Float32Array
      for (let w = 0; w < 4; w++) {
        const [wx, wz] = WHEELS[w]
        const kk = o + POSE.wheels + 3 * w
        const susp = poses[kk], roll = poses[kk + 1] % TWO_PI, steer = poses[kk + 2]
        const out = wz > 0 ? 1 : -1
        // Steered about the car's up, leant in at the top about its length (the camber), then rolled about the axle.
        this.q2.setFromAxisAngle(this.up, w < 2 ? steer : 0).multiply(this.q4.setFromAxisAngle(this.fore, -out * car.stance.camber))
        this.q3.copy(q).multiply(this.q2)
        this.v3.set(wx * sx, -susp - drop, wz * sz + out * (car.stance.track - WHEEL_TUCK)).applyQuaternion(q).add(this.v4.set(x, y, z))
        this.m.compose(this.v3, this.q3, this.s3.set(r, r, 1))
        car.hubs.setMatrixAt(w, this.m)
        this.q3.multiply(this.q4.setFromAxisAngle(this.axle, roll))
        this.m.compose(this.v3, this.q3, this.s3)
        car.wheels.setMatrixAt(w, this.m)
        spin[w] = roll
        this.fleet.wheels.setMatrixAt(i * 4 + w, ZERO)
      }
      ;(car.wheels.geometry.getAttribute('spin') as InstancedBufferAttribute).needsUpdate = true
      car.wheels.instanceMatrix.needsUpdate = true
      car.hubs.instanceMatrix.needsUpdate = true
      this.fleet.bodies[this.fleet.kindOf[i]].setMatrixAt(this.fleet.slotOf[i], ZERO)
      hid = true
    }
    if (hid) {
      for (const mesh of this.fleet.bodies) mesh.instanceMatrix.needsUpdate = true
      this.fleet.wheels.instanceMatrix.needsUpdate = true
    }
  }

  /** Releases every built car. */
  dispose(): void {
    for (const car of this.cars) car?.dispose()
    this.cars.fill(null)
    this.group.clear()
  }
}

/** The paints' count, for a test that the uniforms' tables cover every option. */
export const TABLES = Object.freeze({ rimColours: Object.freeze(RIM_FINISHES.map(([hex]) => hex)), finishes: FINISHES.length, glass: GLASS.length, cabins: CABINS.length, headlamps: HEADLAMPS.length, rimFinishes: RIM_FINISHES.length, rimLips: RIM_LIPS.length, calipers: CALIPERS.length, rims: RIMS.length, vinylFinishes: VINYL_FINISH.length, paints: PAINTS.length })
