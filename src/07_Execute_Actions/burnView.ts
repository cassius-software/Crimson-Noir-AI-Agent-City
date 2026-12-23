// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It draws a nitrous burn (car.ts NITROUS) from outside the car: a blue-white flame at each
 * of the two tailpipes and the light it lays on the road behind; on a car the workshop has built (builtCar.ts) the
 * flames come out of the exhaust tips its build wears, wherever the kit draws them (flamesOf: under the tail, out of
 * the sill, up out of the stacks), and sit down with its stance. Only a car a person drives can burn, so the view
 * holds one slot per local player (four at the most), and the engine tells it each step which cars those are and
 * whose tank is lit (simProtocol.ts StepState.nitrous). The flame is a tapered shell of light, solid at the pipe and
 * thinned to nothing at its tip by a screen-door mask, bright enough at its core for the bloom to catch it; it draws
 * like every solid surface (depth, the shutter's velocity), so the cinema camera smears it as it smears the car.
 * The light on the road is a soft pool laid just above it, level, turned the car's way, and blended over the frame:
 * the road under it does not move with the car, so the engine lists its mesh with those whose motion is the camera's
 * alone. Each slot's `heat` rises fast when its tank lights and falls away when it shuts, and a slot at no heat is
 * drawn at no size, in place behind its car, so its history is never a stale one when it lights. It holds no
 * physics: numbers in, matrices out.
 * What breaks if it is removed? A burn is heard and felt and seen from the driver's seat, but the car itself shows
 * nothing to anyone watching it.
 */
import {
  CylinderGeometry, DoubleSide, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshBasicNodeMaterial, PlaneGeometry,
  Quaternion, Vector3, type UniformNode,
} from 'three/webgpu'
import { abs, attribute, cos, dot, float, fract, length, mix, normalView, positionGeometry, screenCoordinate, sin, smoothstep, time, uv, vec2, vec3 } from 'three/tsl'
import type { Node } from 'three/webgpu'
import { CAR, RIDE_HEIGHT, VEHICLE_KINDS, WHEELS, kindOf, type VehicleKind } from './car.ts'
import { STOCK, fitBuild, type Build } from './carBuild.ts'
import { kitShapes, type KitShape } from './carKit.ts'
import { pipeOf } from './carSound.ts'
import { PROFILES } from './fleetView.ts'
import { POSE, type NitrousState } from './simProtocol.ts'

export const FLAME = Object.freeze({
  /** How many burning cars are drawn at once: one per local player (split screen seats four). */
  slots: 4,
  /**
   * The tailpipes, on the drawn body: across the car from its centre line, above the road, and out from the tail's
   * profile, m. Out by more than the body's bevel (fleetView.ts carBodyGeometry: 0.06), so no part of a flame stands
   * inside the shell, where the driver would see it from the seat.
   */
  pipe: Object.freeze({ across: 0.42, height: 0.37, out: 0.1 }),
  /** How far out of the mouth of a build's exhaust tip a flame starts, m (the tips end where the body's bevel does). */
  tip: 0.04,
  /** The flame at full heat: its length with a full tank and with the tank's last, and its widest radius, m. */
  length: Object.freeze([1.3, 0.85] as const),
  radius: 0.08,
  /**
   * Its light, scene-linear: the core, down the middle of the flame as it is seen and nearest the pipe (well over the
   * bloom's threshold, so it reads white-hot), and the blue mantle round it and towards the tip.
   */
  core: Object.freeze([9, 15, 24] as const),
  mantle: Object.freeze([0.08, 0.55, 3.2] as const),
  /** How far the flame's length and width waver, as a share of each. */
  waver: 0.14,
  /** The pool on the road: its centre behind the tail, its length along the car and its width, how far above the road it lies, m. */
  pool: Object.freeze({ behind: 1.5, length: 5, width: 3.2, lift: 0.03, colour: Object.freeze([0.25, 0.8, 2.4] as const), alpha: 0.24, day: 0.25 }),
  /** Time constants of a slot's heat, s: up when the tank lights, down when it shuts. */
  rise: 0.05,
  fall: 0.16,
})

/** Where a kind's tailpipes open, in its chassis frame as drawn (the kind's scale applied): x back along the car, y up, z the half-gap between the two. */
export function pipesOf(kind: VehicleKind): { x: number; y: number; z: number } {
  const [sx, sy, sz] = kind.scale
  const tail = Math.min(...PROFILES[kind.id].map(([x]) => x))
  return { x: tail * sx - FLAME.pipe.out, y: (FLAME.pipe.height - RIDE_HEIGHT) * sy, z: FLAME.pipe.across * sz }
}

/** Which way a flame blows in its car's own frame: back out of a pipe under the tail, out to the side of a side exit, up out of a stack. */
export type FlameWay = 'back' | 'side' | 'up'

/**
 * Where a car's flames come out, one mouth or two, in its chassis frame as drawn (x ahead, y up, z to the right; the
 * kind's scale applied), and which way they blow. A flame at a side exit blows out to the side its mouth is on.
 */
export interface Flames {
  readonly way: FlameWay
  readonly mouths: readonly { readonly x: number; readonly y: number; readonly z: number }[]
}

const FLAMES = new Map<string, Flames>()

/**
 * Where `kind`'s flames come out with the exhaust tips a build wears (carBuild.ts `exhaust`; 0, and every car the
 * fleet draws: the two pipes it came with, pipesOf). The tips are read from the kit as it is drawn (carKit.ts
 * kitShapes), so a flame stands at a tip's mouth wherever the kit puts it: a single tip has one flame, two tips one
 * each, four tips one to each side's pair, a side exit one that blows out from under the sill, and stacks one each
 * that blows up. A kind that cannot wear the option keeps the pipes it came with. Worked out once per kind and option.
 */
export function flamesOf(kind: VehicleKind, exhaust = 0): Flames {
  const key = `${kind.id}:${exhaust}`
  let flames = FLAMES.get(key)
  if (!flames) {
    flames = tipFlames(kind, exhaust)
    FLAMES.set(key, flames)
  }
  return flames
}

function tipFlames(kind: VehicleKind, exhaust: number): Flames {
  const [sx, sy, sz] = kind.scale
  const pipes = pipesOf(kind)
  const came: Flames = Object.freeze({ way: 'back', mouths: Object.freeze([Object.freeze({ x: pipes.x, y: pipes.y, z: pipes.z }), Object.freeze({ x: pipes.x, y: pipes.y, z: -pipes.z })]) })
  if (!Number.isInteger(exhaust) || exhaust <= 0) return came
  const fitted = fitBuild({ ...STOCK, exhaust }, kind.id)
  if (fitted.exhaust !== exhaust) return came
  const tips = kitShapes(kind.id, fitted).filter((shape) => shape.part === 'exhaust')
  // A shape's outline is drawn in the two axes it is not pushed along: its middle in each, and its top.
  const middle = (shape: KitShape, c: 0 | 1): number => shape.poly.reduce((sum, point) => sum + point[c], 0) / shape.poly.length
  const mean = (of: readonly number[]): number => of.reduce((sum, v) => sum + v, 0) / of.length
  const height = (y: number): number => (y - RIDE_HEIGHT) * sy
  const at = pipeOf(exhaust).at
  const across = tips.filter((shape) => shape.axis === 'z'), along = tips.filter((shape) => shape.axis === 'x')
  let mouths: { x: number; y: number; z: number }[] = []
  if (at === 'side') {
    // A tube across the car under the sill: its mouth is the end further from the middle of the car.
    mouths = across.slice(0, 1).map((shape) => {
      const out = Math.abs(shape.a1) >= Math.abs(shape.a0) ? shape.a1 : shape.a0
      return { x: middle(shape, 0) * sx, y: height(middle(shape, 1)), z: out * sz + Math.sign(out) * FLAME.tip }
    })
  } else if (at === 'stack') {
    // A column to each side behind the cab: its mouth is its top.
    mouths = across.slice(0, 2).map((shape) => ({ x: middle(shape, 0) * sx, y: height(Math.max(...shape.poly.map(([, y]) => y))) + FLAME.tip, z: ((shape.a0 + shape.a1) / 2) * sz }))
  } else {
    // Tubes along the car under its tail: a mouth is a tube's aft end. Over two of them, one flame to each side's.
    const mouth = (group: readonly KitShape[]): { x: number; y: number; z: number } => ({
      x: Math.min(...group.map((shape) => shape.a0)) * sx - FLAME.tip, y: height(mean(group.map((shape) => middle(shape, 1)))), z: mean(group.map((shape) => middle(shape, 0))) * sz,
    })
    const groups = along.length <= 2 ? along.map((shape) => [shape]) : [along.filter((shape) => middle(shape, 0) < 0), along.filter((shape) => middle(shape, 0) >= 0)]
    mouths = groups.filter((group) => group.length > 0).map(mouth)
  }
  if (mouths.length === 0 || mouths.some((m) => !Number.isFinite(m.x + m.y + m.z))) return came
  return Object.freeze({ way: at === 'side' ? 'side' : at === 'stack' ? 'up' : 'back', mouths: Object.freeze(mouths.map((m) => Object.freeze(m))) })
}

/** What the driven cars wear, as the flames need it (builtCar.ts BuiltCars): a vehicle's build, or null when the fleet draws it, and how far its body sits down, m. */
export interface WornBuilds {
  buildOf(index: number): Pick<Build, 'exhaust'> | null
  dropOf(index: number): number
}

/** A flame is modelled blowing back (along −x): the turn that makes it blow to the right, to the left, and up. */
const TO_RIGHT = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 2)
const TO_LEFT = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -Math.PI / 2)
const TO_UP = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -Math.PI / 2)

/**
 * A slot's heat after `dt` seconds: towards 1 while its tank burns, towards 0 otherwise, each on its own time
 * constant; settled at its ends. A step that is not a positive finite number leaves it, and a heat that is not a
 * number is 0.
 */
export function heatStep(heat: number, burning: boolean, dt: number): number {
  const from = heat >= 0 ? (heat <= 1 ? heat : 1) : 0
  if (!(dt > 0) || !Number.isFinite(dt)) return from
  const target = burning ? 1 : 0
  const next = from + (target - from) * (1 - Math.exp(-dt / (burning ? FLAME.rise : FLAME.fall)))
  return Math.abs(target - next) < 1e-3 ? target : next
}

/** The flame's length for a tank (1 full .. 0 empty), m: it shortens as the bottle empties. */
export function flameLength(tank: number): number {
  const t = tank >= 0 ? (tank <= 1 ? tank : 1) : 0
  return FLAME.length[1] + (FLAME.length[0] - FLAME.length[1]) * t
}

/** The flame's shell: its pipe end at the origin, its tip at x = −1, a unit radius at its widest; open at both ends. */
function flameGeometry(): CylinderGeometry {
  const g = new CylinderGeometry(1, 1, 1, 14, 10, true)
  // The cylinder stands on y (−0.5..0.5): laid along −x from the origin, then given a flame's outline.
  g.rotateZ(Math.PI / 2).translate(-0.5, 0, 0)
  const p = g.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const t = -p.getX(i)
    // Out of the pipe at two thirds of its width, widest a fifth of the way along, then a long taper to a point.
    const r = t < 0.2 ? 0.66 + 0.34 * Math.sin((t / 0.2) * Math.PI / 2) : Math.cos(((t - 0.2) / 0.8) * Math.PI / 2) ** 0.8
    p.setY(i, p.getY(i) * r)
    p.setZ(i, p.getZ(i) * r)
  }
  p.needsUpdate = true
  // The outline's own normals: the material reads which way the shell faces the eye.
  g.computeVertexNormals()
  return g
}

/** A value in 0..1 that differs from pixel to pixel and from frame to frame (interleaved gradient noise): the screen door's threshold. */
function screenDoor(): Node<'float'> {
  const at = screenCoordinate.xy.add(fract(time.mul(59.94)).mul(vec2(47, 17)))
  return fract(float(52.9829189).mul(fract(dot(at, vec2(0.06711056, 0.00583715))))) as unknown as Node<'float'>
}

export class BurnView {
  /** The flames: two to a slot (slot k's are instances 2k and 2k + 1). */
  readonly flames: InstancedMesh
  /** The pools of light on the road: one to a slot. Its motion is the camera's alone (the engine lists it so). */
  readonly pool: InstancedMesh
  private readonly flameHeat: InstancedBufferAttribute
  private readonly poolHeat: InstancedBufferAttribute
  /** Each slot's heat, 0..1, and the car it was last set behind (−1: none). */
  private readonly heats = new Float32Array(FLAME.slots)
  private readonly cars = new Int32Array(FLAME.slots).fill(-1)
  private seconds = Number.NaN
  private readonly m = new Matrix4()
  private readonly q = new Quaternion()
  private readonly turned = new Quaternion()
  private readonly level = new Quaternion()
  private readonly v = new Vector3()
  private readonly w = new Vector3()
  private readonly s = new Vector3()
  private readonly up = new Vector3(0, 1, 0)

  /** `night`: 0 by day, 1 at night (the pool shows on a dark road, and hardly on a sunlit one). */
  constructor(night: UniformNode<'float', number>) {
    const flameGeo = flameGeometry()
    this.flameHeat = new InstancedBufferAttribute(new Float32Array(FLAME.slots * 2), 1)
    flameGeo.setAttribute('heat', this.flameHeat)
    const flame = new MeshBasicNodeMaterial()
    flame.side = DoubleSide
    const heat = attribute('heat', 'float')
    // 0 at the pipe, 1 at the tip.
    const t = positionGeometry.x.negate()
    // Standing rings of brighter light that drift down the flame, as a pressurised jet shows them, and a quick waver.
    const rings = cos(t.mul(26).sub(time.mul(19))).mul(0.16).add(0.84)
    const waver = sin(time.mul(53.1).add(t.mul(7))).mul(sin(time.mul(31.7))).mul(0.12).add(0.88)
    // 1 where the shell faces the eye (the middle of the flame as it is seen), 0 along its outline: the core shows
    // near the pipe, whitest down the middle, and the mantle everywhere else.
    const facing = abs(normalView.z)
    const hot = float(1).sub(smoothstep(0, 0.6, t)).mul(facing.mul(facing).mul(0.65).add(0.35))
    const light = mix(vec3(...FLAME.mantle), vec3(...FLAME.core), hot)
    flame.colorNode = light.mul(rings).mul(waver).mul(heat).mul(float(1).sub(t.mul(0.5)))
    // Solid for its first half, thinned from there to nothing at the tip; nothing at no heat.
    flame.maskNode = screenDoor().greaterThan(smoothstep(0.5, 1, t).mul(0.98).add(float(1).sub(heat).mul(0.6)))
    this.flames = new InstancedMesh(flameGeo, flame, FLAME.slots * 2)
    this.flames.name = 'NitrousFlames'

    const poolGeo = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
    this.poolHeat = new InstancedBufferAttribute(new Float32Array(FLAME.slots), 1)
    poolGeo.setAttribute('heat', this.poolHeat)
    const pool = new MeshBasicNodeMaterial()
    pool.transparent = true
    pool.depthWrite = false
    const spread = float(1).sub(smoothstep(0, 1, length(uv().sub(0.5).mul(2))))
    const flicker = sin(time.mul(41.3)).mul(sin(time.mul(27.1))).mul(0.1).add(0.9)
    pool.colorNode = vec3(...FLAME.pool.colour)
    pool.opacityNode = spread.mul(spread).mul(attribute('heat', 'float')).mul(flicker).mul(FLAME.pool.alpha).mul(night.mul(1 - FLAME.pool.day).add(FLAME.pool.day))
    this.pool = new InstancedMesh(poolGeo, pool, FLAME.slots)
    this.pool.name = 'NitrousGlow'
    // Hidden until a player first takes a wheel (sync, below), and shown from then on at no size while one is seated:
    // their two pipelines are built at that moment, well before a tank can light, and not at boot. The boot draws
    // every material for the first time in one frame, and on a software adapter each material in that frame costs it
    // seconds: with these two and rain mode's particles (rainParticles.ts) in it, a headless Chrome on SwiftShader
    // lost its device there (its GPU process passed 6 GB while that frame was drawn; without them 4.6 GB), though
    // each alone had started. Brought in later they cost nothing that was measured.
    for (const mesh of [this.flames, this.pool]) {
      mesh.frustumCulled = false
      mesh.castShadow = false
      mesh.receiveShadow = false
      mesh.visible = false
    }
    this.m.makeScale(0, 0, 0)
    for (let i = 0; i < FLAME.slots * 2; i++) this.flames.setMatrixAt(i, this.m)
    for (let i = 0; i < FLAME.slots; i++) this.pool.setMatrixAt(i, this.m)
  }

  /** Both meshes, for the scene. */
  get meshes(): readonly InstancedMesh[] {
    return [this.flames, this.pool]
  }

  /** Slot k's heat, 0..1 (the cabin's lamp follows it: fleetView.ts). */
  heat(k: number): number {
    return this.heats[k] ?? 0
  }

  /**
   * One step's flames: slot k behind the car player k drives (`drivings[k]`, −1 on foot), its heat stepped by the
   * time since the last call on the caller's clock (`seconds`) towards whether that player's tank burns. `kinds` is
   * the kind index per vehicle (SimMeta.kind). With `show` false (rain mode: its light is the falling code's alone)
   * every slot is put out at once and nothing is drawn. Both meshes are drawn while anyone is seated, at no size
   * until a tank lights, so three builds their pipelines when the wheel is first taken and not when the valve opens.
   * `worn` says what a driven car wears (builtCar.ts): its flames then come out of its build's exhaust tips
   * (flamesOf) and sit down with its body; without it every car has the pipes it came with.
   */
  sync(poses: Float32Array, kinds: ArrayLike<number>, drivings: readonly number[], nitrous: readonly (NitrousState | null)[] | undefined, seconds: number, show = true, worn: WornBuilds | null = null): void {
    const dt = seconds - this.seconds
    this.seconds = seconds
    const fh = this.flameHeat.array as Float32Array, ph = this.poolHeat.array as Float32Array
    let any = false
    for (let k = 0; k < FLAME.slots; k++) {
      const car = show ? drivings[k] ?? -1 : -1
      const seated = car >= 0 && (car + 1) * POSE.stride <= poses.length
      const n = seated ? nitrous?.[k] : null
      // A slot moved behind another car, or put away, starts cold: its heat was the other car's.
      if (!seated || this.cars[k] !== car) this.heats[k] = 0
      this.cars[k] = seated ? car : -1
      const heat = seated ? heatStep(this.heats[k], n?.burning === true, dt) : 0
      this.heats[k] = heat
      fh[2 * k] = heat; fh[2 * k + 1] = heat; ph[k] = heat
      if (!seated) {
        this.m.makeScale(0, 0, 0)
        this.flames.setMatrixAt(2 * k, this.m); this.flames.setMatrixAt(2 * k + 1, this.m); this.pool.setMatrixAt(k, this.m)
        continue
      }
      any = true
      const o = car * POSE.stride
      const x = poses[o + POSE.x], y = poses[o + POSE.y], z = poses[o + POSE.z]
      const q = this.q.set(poses[o + POSE.qx], poses[o + POSE.qy], poses[o + POSE.qz], poses[o + POSE.qw])
      const kind = kindOf(kinds[car])
      const flames = flamesOf(kind, worn?.buildOf(car)?.exhaust ?? 0)
      const drop = worn?.dropOf(car) ?? 0
      // The flames: in the chassis's frame, so they pitch and roll with the body they come out of, each at its mouth
      // and blowing its way. At no heat, no size; a car with one mouth has one flame.
      const long = heat > 0 ? flameLength(n?.tank ?? 0) * (0.55 + 0.45 * heat) * (1 + FLAME.waver * Math.sin(seconds * 71.3 + k)) : 0
      let mx = 0, mz = 0
      for (let side = 0; side < 2; side++) {
        const mouth = flames.mouths[side]
        if (!mouth) {
          this.m.makeScale(0, 0, 0)
          this.flames.setMatrixAt(2 * k + side, this.m)
          continue
        }
        mx += mouth.x / flames.mouths.length; mz += mouth.z / flames.mouths.length
        const wide = heat > 0 ? FLAME.radius * Math.sqrt(heat) * (1 + FLAME.waver * Math.sin(seconds * 57.9 + k + side * 2.1)) : 0
        const turned = flames.way === 'back' ? q : this.turned.copy(q).multiply(flames.way === 'up' ? TO_UP : mouth.z < 0 ? TO_LEFT : TO_RIGHT)
        this.v.set(mouth.x, mouth.y - drop, mouth.z).applyQuaternion(q)
        this.m.compose(this.v.set(this.v.x + x, this.v.y + y, this.v.z + z), turned, this.s.set(long, wide, wide))
        this.flames.setMatrixAt(2 * k + side, this.m)
      }
      // The pool: level, on the road under the rear wheels (the mean of where the two meet it), turned the car's way.
      let road = 0
      for (let wheel = 2; wheel < 4; wheel++) {
        const [wx, wz] = WHEELS[wheel]
        road += this.w.set(wx, -(poses[o + POSE.wheels + 3 * wheel] + CAR.wheelRadius), wz).applyQuaternion(q).y / 2
      }
      const ahead = this.w.set(1, 0, 0).applyQuaternion(q)
      const yaw = Math.atan2(-ahead.z, ahead.x)
      // Where the flames blow: behind the mouths under a tail, out beside a side exit and lying that way, and round
      // the car under its stacks. (px ahead and pz to the right of the car's origin, over the road.)
      const out = flames.way === 'side' ? (mz < 0 ? -1 : 1) : 0
      const px = flames.way === 'back' ? mx - FLAME.pool.behind : mx
      const pz = flames.way === 'back' ? mz : out !== 0 ? mz + out * FLAME.pool.behind : 0
      this.level.setFromAxisAngle(this.up, yaw - out * (Math.PI / 2))
      this.v.set(x + px * Math.cos(yaw) + pz * Math.sin(yaw), y + road + FLAME.pool.lift, z - px * Math.sin(yaw) + pz * Math.cos(yaw))
      this.m.compose(this.v, this.level, heat > 0 ? this.s.set(FLAME.pool.length, 1, FLAME.pool.width) : this.s.set(0, 0, 0))
      this.pool.setMatrixAt(k, this.m)
    }
    this.flameHeat.needsUpdate = true
    this.poolHeat.needsUpdate = true
    this.flames.instanceMatrix.needsUpdate = true
    this.pool.instanceMatrix.needsUpdate = true
    this.flames.visible = any
    this.pool.visible = any
  }
}

/** Every kind has pipes behind its own tail (a check for the table above as much as for the kinds). */
export const PIPES: readonly { x: number; y: number; z: number }[] = Object.freeze(VEHICLE_KINDS.map((k) => Object.freeze(pipesOf(k))))
