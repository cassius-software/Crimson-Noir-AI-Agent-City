// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the head the camera is locked to — first person only: at eye level on
 * foot, in the driver's seat in a car — posed like a physical head (yaw and pitch, never roll, no bob) so a
 * WebXR headset can take over, and under one (setHeadset) it does: the rig stands where the body is, turned the
 * body's way, and the headset's own pose is composed onto it (xrSession.ts hands the composition in), so the pose
 * read back is the headset's, pitch unclamped, roll kept on the camera. It runs on the page and reads only plain
 * numbers (the avatar's feet, a car's pose) from the physics worker's state.
 * Under a headset it also keeps the wearer in their body. The headset's space is tied to the body at one point, the
 * centre (xrComfort.ts XrCentre), captured when the session begins, when a seat is taken or left, on the menu's
 * Recentre and when the wearer has wandered off; from there every step, lean and duck of the wearer is the view's own,
 * at the wheel as on foot. A wearer who walks in their room walks in the city: the body comes after the head (follow),
 * and nothing the wearer sees moves while it does, whatever stands in the body's way. That a view answers the body's own
 * movements is what the sense of being in a place rests on (Slater 2009); a view that jumps is what breaks it, so every
 * capture is reported (takeJump) for the engine to hide behind black, and none is made that may not be yet (mayJump).
 * Everything a headset measures here (the centre, the head's place in its room) stays in this object: never stored,
 * never sent.
 * What breaks if it is removed? The camera has nowhere to be.
 */
import { Object3D, type PerspectiveCamera } from 'three/webgpu'
import { clampPitch } from '../04_Connect_Hardware/input.ts'
import { kindOf } from './car.ts'
import { centreFrom, flatYaw, rigFor, strayed, XR_NO_CENTRE, type XrCentre, type XrLocalHead, type XrPosture } from './xrComfort.ts'

/** Input clamps look to it; defined beside the look tuning so the hardware stage imports nothing from here. */
export { PITCH_LIMIT } from '../04_Connect_Hardware/input.ts'

/** Eye above the feet, standing, m: the eye of the crowd's base body (03_Spawn_Agents/humanoid.ts HEIGHT_BASE; look.ts heightScale 1). */
export const EYE_HEIGHT = 1.7
/** The eye may be set this far above the feet, m (the wardrobe's shortest and tallest bodies lie well inside). */
export const EYE_RANGE: readonly [number, number] = Object.freeze([1.2, 2.2] as [number, number])
/**
 * The eye height of a body drawn at `scale` times the reference height (look.ts heightScale), standing `lift` m higher
 * on a heel (look.ts heelRiseOf): EYE_HEIGHT scaled and lifted, held within EYE_RANGE; a non-finite answer is the
 * reference eye.
 */
export function eyeHeightFor(scale: number, lift = 0): number {
  const h = EYE_HEIGHT * scale + lift
  if (!Number.isFinite(h)) return EYE_HEIGHT
  return h < EYE_RANGE[0] ? EYE_RANGE[0] : h > EYE_RANGE[1] ? EYE_RANGE[1] : h
}
/** Max |head yaw| relative to the car's nose while seated, rad (110°: a shoulder check, not a look back). */
export const HEAD_TURN_LIMIT = (110 * Math.PI) / 180
/**
 * Chassis-local eye point of the driver: +x forward, +y up, −z = left (the driver's side; right-hand
 * traffic). Against the sedan profile in fleetView.ts (chassis origin 0.56 m above the road): 1.18 m above the
 * road, about 0.22 m under the roof skin and 0.9 m behind the windscreen at eye level, over the left seat.
 */
export const DRIVER_EYE: { readonly x: number; readonly y: number; readonly z: number } = Object.freeze({ x: -0.1, y: 0.62, z: -0.36 })
// Each kind's body is the profile scaled about the chassis origin (car.ts VEHICLE_KINDS, fleetView.ts sync): the eye
// rises and moves out with it, as the SUV's always did (1.16 up, 1.03 across).
/** Eye-height easing on a step up or down, s (time constant). */
const STEP_EASE = 0.08
/** The eye never trails the body's height by more than this, m. */
const MAX_EYE_LAG = 0.3
/** A height change larger than this in one frame is a teleport or a car exit: the eye snaps, m. */
const SNAP = 1
const TAU = Math.PI * 2

/** An angle wrapped into [−π, π). */
const wrap = (a: number) => a - TAU * Math.floor((a + Math.PI) / TAU)

export interface HeadPose { x: number; y: number; z: number; yaw: number; pitch: number }

/**
 * A headset's composition: given the camera parented to the rig (the floor under the body, turned the body's way),
 * writes the headset's view into the camera (three's renderer.xr.updateCamera: position and rotation relative to
 * the rig, matrixWorld through it, the eyes' union as the projection). It may run twice in a frame (a capture places
 * the rig again), so it writes the same view for the same rig. It answers false when this frame held no pose of the
 * head (tracking lost, or not begun): the view then keeps the last one, and nothing is measured from it.
 */
export type HeadCompose = (camera: PerspectiveCamera) => boolean | void

/**
 * How the rig keeps a wearer in their body (metres, seconds). Proposals, sized on the numbers beside them; none has been
 * tried on a headset.
 */
export const HEADSET_BODY = Object.freeze({
  /**
   * On foot the body walks after the head once the head is `from` away from over it (measured on the floor), and stops
   * under it within `to`. A lean, a look round or a shift of weight stays inside `from`, so the body stands still for
   * those; the wearer's own figure is folded away within 0.8 m of the head (03_Spawn_Agents/crowd.ts OWN_BODY), so it
   * is never seen catching up.
   */
  from: 0.25,
  to: 0.06,
  /** The follow's speed per metre of the gap, 1/s, up to the realm's walk. */
  gain: 5,
  /**
   * The realm answers a walk some frames late: for `late` seconds after the last one was asked, what the body covers is
   * still the follow's, up to what its fastest walk covers in the frame and `slack` seconds more (a frame can bring two
   * of the realm's steps, and the next one none).
   */
  late: 0.15,
  slack: 2 / 60,
  /** A body that moved further than this in one frame was carried (a teleport, a room's correction), not walked; a seat
   *  that went this much further than its car can have driven, or turned by `swung` rad in one, was set elsewhere. */
  carried: 0.5,
  swung: 0.6,
  /** Away from the centre (xrComfort.ts strayed), or this much higher or lower than it was captured where the view's
   *  height is the body's (a wearer who sat down, or stood up), for `hold` seconds: captured again. */
  rise: 0.35,
  hold: 1,
  /** Posture 'auto': a head this low above the headset's floor when the centre is captured is a seated wearer's, m. */
  seatedBelow: 1.35,
})

/** A ray from the eye along the head forward: origin (ox, oy, oz) and unit direction (dx, dy, dz), world space. */
export interface AimRay { ox: number; oy: number; oz: number; dx: number; dy: number; dz: number }

/**
 * The look ray of a head pose, written into `out`: origin = the eye, direction = the head forward the camera is
 * posed with, (−sin yaw·cos pitch, sin pitch, −cos yaw·cos pitch), so a ray and the view can never disagree.
 * A non-finite angle gives the direction (0, 0, −1); a non-finite eye coordinate leaves the origin as it was.
 * Allocation-free.
 */
export function aimRay(pose: HeadPose, out: AimRay): AimRay {
  if (Number.isFinite(pose.x) && Number.isFinite(pose.y) && Number.isFinite(pose.z)) { out.ox = pose.x; out.oy = pose.y; out.oz = pose.z }
  if (Number.isFinite(pose.yaw) && Number.isFinite(pose.pitch)) {
    const cp = Math.cos(pose.pitch)
    out.dx = -Math.sin(pose.yaw) * cp
    out.dy = Math.sin(pose.pitch)
    out.dz = -Math.cos(pose.yaw) * cp
  } else {
    out.dx = 0; out.dy = 0; out.dz = -1
  }
  return out
}

/**
 * The camera is the avatar's head: world eye position plus yaw and pitch, applied to the camera as
 * (pitch, yaw, 0, 'YXZ') — head forward = (−sin yaw·cos pitch, sin pitch, −cos yaw·cos pitch). No roll and
 * no head bob (comfort, and the headset owns both under WebXR). Allocation-free per frame.
 */
export class HeadRig {
  /** World eye position and head angles last applied — what a future WebXR layer reads or overrides. */
  readonly pose: HeadPose = { x: 0, y: EYE_HEIGHT, z: 0, yaw: 0, pitch: 0 }
  /** Eased eye height on foot. */
  private eyeY = EYE_HEIGHT
  /** The next onFoot() snaps (first frame, or the last pose was the driver's seat). */
  private snap = true
  /** How far above the feet this head's eye sits, m (setEyeHeight: the body's own height from the wardrobe). */
  private eye = EYE_HEIGHT
  /** The headset's composition while one shows the city; null otherwise. */
  private compose: HeadCompose | null = null
  /** The rig the camera is composed under: where the headset's own origin stands in the city, so that its centre is the body. */
  private readonly rig = new Object3D()
  /** The rig's place and yaw, filled by rigFor (which keeps the last good one when a number is broken). */
  private readonly at = { x: 0, y: 0, z: 0, yaw: 0 }

  /** The headset's space has no floor (its origin where the head began): on foot the view's height is the body's. */
  private floorless = false
  /** How the wearer plays (setPosture). */
  private posture: XrPosture = 'auto'
  /** Posture 'auto' found a seated wearer at the last capture. */
  private low = false
  /** The view's height on foot is the body's own, not the wearer's: they sit, or their headset knows no floor. As of the last capture, whose centre goes with it. */
  private lifted = false
  /** Kerbs and steps are eased for a wearer as they are on the flat page. */
  ride = true

  /** The point of the headset's space that is the body, and the facing that is the body's. A measurement: kept here only. */
  private centre: XrCentre = XR_NO_CENTRE
  /** The head in the headset's own space, as last composed. A measurement: kept here only. */
  private readonly local: XrLocalHead = { x: 0, y: 0, z: 0, yaw: 0 }
  /** A capture waits for this frame's pose: of the place alone, or of the facing too. */
  private due: 'place' | 'face' | null = null
  /** The last capture was taken from a pose that was not this frame's: taken again once the headset sees. */
  private blind: 'place' | 'face' | null = null
  /** The headset has given a pose since it took the head. */
  private seen = false
  /** The last headset frame was the driver's seat. */
  private atWheel = false
  /**
   * The view may jump this frame (the engine's word, before each pose: xrWearer.ts mayJump). While it may not, a wearer
   * whose body is carried off, seated or set free, or whose centre is to be captured anew, stays where they were, and only
   * their own head moves the view: they go as soon as they may, to wherever the body is by then.
   */
  mayJump = true
  /** The view jumped (a capture) and nobody has taken it yet (takeJump). */
  private jumped = false
  /** How long the head has been away from the centre, s. */
  private astray = 0
  /** The body is walking after the head (follow). */
  private following = false
  /** The fastest walk this follow has asked for, m/s, and how long ago the last was, s. */
  private asked = 0
  private askedAgo = Number.POSITIVE_INFINITY
  /** The feet on the last headset frame on foot, for what the body walked since. */
  private feetX = Number.NaN
  private feetY = Number.NaN
  private feetZ = Number.NaN
  /** The body's yaw on that frame, for what it has turned since. */
  private bodyYaw = Number.NaN
  /** The driver's eye on the last headset frame at the wheel, and the car's way. */
  private readonly seat = { x: Number.NaN, y: Number.NaN, z: Number.NaN, yaw: Number.NaN }

  /**
   * A headset takes the head (or gives it back with null): from then on the pose is the headset's, composed onto the
   * rig by `compose`; `floorless` when its space has no floor (xrSession.ts floorless). The first frame with a pose is
   * captured, facing and all: the wearer begins over the body's feet (or in its seat), looking the way the page looked.
   * The next pose snaps.
   */
  setHeadset(compose: HeadCompose | null, floorless = false): void {
    this.compose = compose
    this.floorless = compose !== null && floorless
    this.snap = true
    this.centre = XR_NO_CENTRE
    this.local.x = 0; this.local.y = 0; this.local.z = 0; this.local.yaw = 0
    this.low = false
    this.lifted = this.lift()
    this.due = compose ? 'face' : null
    this.blind = null
    this.seen = false
    this.atWheel = false
    this.jumped = false
    this.astray = 0
    this.following = false
    this.asked = 0; this.askedAgo = Number.POSITIVE_INFINITY
    this.feetX = Number.NaN; this.feetY = Number.NaN; this.feetZ = Number.NaN; this.bodyYaw = Number.NaN
  }

  /** A headset composes this head. */
  get headset(): boolean {
    return this.compose !== null
  }

  /** The headset has given at least one pose: before that the view stands at the rig's bare origin and means nothing. */
  get posed(): boolean {
    return this.seen
  }

  /**
   * How the wearer plays: 'standing' keeps their own height above their floor; 'seated' gives the view the body's eye
   * height; 'auto' looks at every capture (the session's first, a seat left, a recentre, a wearer who strayed) and
   * takes a low head for a seated one: so one who was found sitting and stands up is on their own feet a second later,
   * while one who crouches is only crouching, since nothing is captured for it. A change while a headset shows the city
   * is captured at its next frame.
   */
  setPosture(posture: XrPosture): void {
    if (posture === this.posture) return
    this.posture = posture
    if (this.compose && this.due === null) this.due = 'place'
  }

  /** Captures the centre at the next headset frame, facing and all (the menu's Recentre). On foot, turn the body to
   *  `facing` first and the view does not rotate; at the wheel the wearer faces the windscreen. */
  recentre(): void {
    if (this.compose) this.due = 'face'
  }

  /** The way the wearer looks, yaw in the city, rad: laid flat, and held while they look almost straight up or down,
   *  where the pose's own yaw swings (xrComfort.ts flatYaw). What "forward" on a stick means. */
  get facing(): number {
    return this.at.yaw + this.local.yaw
  }

  /**
   * The way in the headset's own space that is the body's forward, yaw, rad: what turns a hand's draw, which a headset
   * measures along the axes of its own space, into the body's (xrInput.ts XrMapper.room). A measurement, like headAt.
   */
  get roomYaw(): number {
    return this.centre.yaw
  }

  /**
   * The head in the headset's own space, as last composed (metres; yaw laid flat): what the words and the menu are
   * placed against (xrWearer.ts), so that they stand still in the wearer's room and ride along when the city moves
   * under them. A measurement: read it for a place to draw, keep it nowhere, send it nowhere.
   */
  get headAt(): Readonly<XrLocalHead> {
    return this.local
  }

  /** The point of the city the centre stands on, turned the body's way: the floor under the body (its eye where the view is lifted), or the driver's eye. */
  readonly body = { x: 0, y: 0, z: 0, yaw: 0 }

  /** A place in the headset's own space (metres, yaw about +y) as the city has it, written into `out`. */
  toCity<T extends { x: number; y: number; z: number; yaw: number }>(p: Readonly<{ x: number; y: number; z: number; yaw: number }>, out: T): T {
    const at = this.at, c = Math.cos(at.yaw), s = Math.sin(at.yaw)
    const { x, y, z, yaw } = p
    out.x = at.x + x * c + z * s
    out.y = at.y + y
    out.z = at.z + z * c - x * s
    out.yaw = at.yaw + yaw
    return out
  }

  /** A ray of the headset's own space (the way a pinch points) as the city has it, written into `out`. */
  rayToCity(r: Readonly<AimRay>, out: AimRay): AimRay {
    const at = this.at, c = Math.cos(at.yaw), s = Math.sin(at.yaw)
    const { ox, oy, oz, dx, dy, dz } = r
    out.ox = at.x + ox * c + oz * s
    out.oy = at.y + oy
    out.oz = at.z + oz * c - ox * s
    out.dx = dx * c + dz * s
    out.dy = dy
    out.dz = dz * c - dx * s
    return out
  }

  /** The view jumped since this was last asked (a capture moved it, or the body was carried off): the moment to dip to black. */
  takeJump(): boolean {
    const j = this.jumped
    this.jumped = false
    return j
  }

  /** What `lifted` is for a capture made now. */
  private lift(): boolean {
    return this.floorless || this.posture === 'seated' || (this.posture === 'auto' && this.low)
  }

  /**
   * The walk that brings the body under a wearer who has stepped away from it, m/s in the city (x, z) written into
   * `out`; false, and nothing written, when there is none to make: no headset, at the wheel, or the head still over the
   * body. For a frame whose sticks are at rest; the ground it covers is taken off the gap (onFoot's `walking` false),
   * so the view stays exactly where the wearer's own step put it, wherever a wall lets the body go. `cap` is the realm's
   * walk.
   */
  follow(out: { x: number; z: number }, cap: number): boolean {
    if (!this.compose || !this.seen || this.atWheel || this.due !== null) { this.following = false; return false }
    const g = this.gap(), d = Math.hypot(g.x, g.z)
    if (!(d > (this.following ? HEADSET_BODY.to : HEADSET_BODY.from))) { this.following = false; return false }
    const v = Math.min(cap, d * HEADSET_BODY.gain)
    this.asked = this.following ? Math.max(this.asked, v) : v
    this.askedAgo = 0
    this.following = true
    out.x = (g.x * v) / d
    out.z = (g.z * v) / d
    return true
  }

  private readonly gapOut = { x: 0, z: 0 }
  /** From the body to under the head, m in the city: the head's place less the centre, turned as the rig is. */
  private gap(): { x: number; z: number } {
    const dx = this.local.x - this.centre.x, dz = this.local.z - this.centre.z
    const c = Math.cos(this.at.yaw), s = Math.sin(this.at.yaw)
    this.gapOut.x = dx * c + dz * s
    this.gapOut.z = dz * c - dx * s
    return this.gapOut
  }

  /**
   * Sets the eye's height above the feet, m, held within EYE_RANGE (a non-finite value leaves it). The change is
   * eased in like a step (STEP_EASE), never snapped, so a slider dragged in the wardrobe moves the view smoothly.
   */
  setEyeHeight(metres: number): number {
    if (Number.isFinite(metres)) this.eye = metres < EYE_RANGE[0] ? EYE_RANGE[0] : metres > EYE_RANGE[1] ? EYE_RANGE[1] : metres
    return this.eye
  }

  /** The eye's height above the feet, m. */
  get eyeHeight(): number {
    return this.eye
  }

  /**
   * Eye `eyeHeight` above the avatar's feet. Vertical steps (curbs) are smoothed; horizontal motion never is. Under a
   * headset the wearer stands on those feet instead: their own height above them, or this body's where they sit or
   * the headset's space has no floor (lifted). `walking` says whether the sticks or the keys asked for this body's
   * walk; at rest, what the body still covers is its follow, and is taken off the gap. A turn of the body turns the
   * city about the wearer's head, wherever it is over the body, so that a snap turn moves nobody's eyes.
   */
  onFoot(camera: PerspectiveCamera, feetX: number, feetY: number, feetZ: number, yaw: number, pitch: number, dt: number, walking = true): void {
    if (this.compose) {
      const carried = this.atWheel || Math.hypot(feetX - this.feetX, feetZ - this.feetZ) > HEADSET_BODY.carried || Math.abs(feetY - this.feetY) > SNAP
      if (carried && !this.mayJump) { this.stay(camera); return }
      // Out of the car: the place is captured again on the pavement, the facing kept, so nothing swings.
      if (this.atWheel) { this.atWheel = false; this.due ??= 'place' }
      if (carried) this.jumped = true
      else if (!walking) this.absorb(feetX, feetZ, dt)
      if (dt > 0) this.askedAgo += dt
      this.feetX = feetX; this.feetY = feetY; this.feetZ = feetZ
      this.turnAbout(yaw)
      // Not eased when the wearer would rather not; kept in step all the same, so that nothing sinks when they would.
      if (!this.ride) this.snap = true
      this.applyHeadset(camera, feetX, this.easeTo(feetY, dt), feetZ, yaw, dt)
      return
    }
    this.apply(camera, feetX, this.easeTo(feetY + this.eye, dt), feetZ, yaw, pitch)
  }

  /** The eye (or, under a headset, the floor) eased to `level`: a kerb in STEP_EASE, a teleport at once. */
  private easeTo(level: number, dt: number): number {
    if (Number.isFinite(level)) {
      if (this.snap || !(Math.abs(level - this.eyeY) < SNAP)) {
        this.eyeY = level
      } else if (dt > 0) {
        const y = this.eyeY + (level - this.eyeY) * (1 - Math.exp(-dt / STEP_EASE))
        this.eyeY = y < level - MAX_EYE_LAG ? level - MAX_EYE_LAG : y > level + MAX_EYE_LAG ? level + MAX_EYE_LAG : y
      }
      this.snap = false
    }
    return this.eyeY
  }

  /**
   * The body walked after the head since the last frame: the centre moves with the whole of that step, whichever way it
   * went, so that the rig stands still, and with it the view. The whole of it, not only what closed the gap: at a wall
   * met at a slant the body slides along it, and a view that slid with the body would drift for as long as the wearer
   * leant there. No more than the follow can have walked, though: a body carried off (a teleport) or pushed aside takes
   * the wearer with it, as ever.
   */
  private absorb(feetX: number, feetZ: number, dt: number): void {
    const wx = feetX - this.feetX, wz = feetZ - this.feetZ, step = Math.hypot(wx, wz)
    if (!this.seen || !(step > 0) || !(this.askedAgo <= HEADSET_BODY.late)) return
    const k = Math.min(1, (this.asked * ((dt > 0 ? dt : 0) + HEADSET_BODY.slack)) / step)
    // The city's step in the headset's own space: turned back by the rig's yaw.
    const cos = Math.cos(this.at.yaw), sin = Math.sin(this.at.yaw), c = this.centre
    this.centre = { x: c.x + (wx * cos - wz * sin) * k, y: c.y, z: c.z + (wz * cos + wx * sin) * k, yaw: c.yaw }
  }

  /**
   * The body turned since the last frame on foot (a snap turn): the centre goes round the head by as much, so the head
   * keeps its place in the city and only the view's direction changes. A lean of 25 cm is left standing by the follow,
   * and in a shared room up to XR_STRAY_M: turned about the body, the eyes would be thrown aside by half of it and more.
   * A capture that is due places the head itself.
   */
  private turnAbout(yaw: number): void {
    const by = yaw - this.bodyYaw
    if (Number.isFinite(yaw)) this.bodyYaw = yaw
    if (!this.seen || (this.due !== null && this.mayJump) || !Number.isFinite(by) || by === 0) return
    const cos = Math.cos(by), sin = Math.sin(by), h = this.local, c = this.centre, dx = h.x - c.x, dz = h.z - c.z
    this.centre = { x: h.x - (dx * cos - dz * sin), y: c.y, z: h.z - (dz * cos + dx * sin), yaw: c.yaw }
  }

  /**
   * Eye at DRIVER_EYE carried by the chassis pose, raised and moved out by the kind's body scale (car.ts
   * VEHICLE_KINDS; `kind` is the index, the SUV's eye 1.16 up and 1.03 across as before). The head stays level: the
   * chassis carries the eye point, never the view's roll. Under a headset the wearer's head is captured at that point
   * as they take the seat, facing the windscreen whichever way they stood or sat in their room, and from then on a
   * lean to the window or a duck under the visor is theirs. `reach`: how far the car can have driven since the last
   * frame, m; a seat that went further was set elsewhere (a room's correction, a car put back on its wheels), and that
   * is a jump of the view like any other.
   */
  inVehicle(camera: PerspectiveCamera, pos: { x: number; y: number; z: number }, rot: { x: number; y: number; z: number; w: number }, kind: number, yaw: number, pitch: number, dt = 0, reach = Number.POSITIVE_INFINITY): void {
    const [, sy, sz] = kindOf(kind).scale
    const ex = DRIVER_EYE.x
    const ey = DRIVER_EYE.y * sy
    const ez = DRIVER_EYE.z * sz
    // v' = v + w·t + q×t with t = 2·(q×v): the eye offset rotated by the chassis quaternion.
    const qx = rot.x, qy = rot.y, qz = rot.z, qw = rot.w
    const tx = 2 * (qy * ez - qz * ey), ty = 2 * (qz * ex - qx * ez), tz = 2 * (qx * ey - qy * ex)
    this.snap = true
    const x = pos.x + ex + qw * tx + (qy * tz - qz * ty)
    const y = pos.y + ey + qw * ty + (qz * tx - qx * tz)
    const z = pos.z + ez + qw * tz + (qx * ty - qy * tx)
    if (this.compose) {
      const last = this.seat
      const carried = !this.atWheel || Math.hypot(x - last.x, y - last.y, z - last.z) > HEADSET_BODY.carried + reach || Math.abs(wrap(yaw - last.yaw)) > HEADSET_BODY.swung
      if (carried && !this.mayJump) { this.stay(camera); return }
      if (!this.atWheel) { this.atWheel = true; this.due = 'face'; this.following = false }
      else if (carried) this.jumped = true
      if (Number.isFinite(x + y + z)) { last.x = x; last.y = y; last.z = z }
      if (Number.isFinite(yaw)) last.yaw = yaw
      this.applyHeadset(camera, x, y, z, yaw, dt)
      return
    }
    this.apply(camera, x, y, z, yaw, pitch)
  }

  /**
   * The headset's frame: the rig placed so that the centre is the body's point (x, y, z) turned `yaw` (a broken number
   * holds the last), the camera composed under it, then detached with its world transform as its own, so every reader
   * of camera.position and the pose sees world space as ever. The point is the feet where the wearer's own height
   * counts, and the body's eye where it does not (the driver's, or a lifted view's: `y` is raised to it here). The pose
   * read back is the headset's yaw and pitch (unclamped); roll stays on the camera. A capture that is due is taken from
   * this very pose, and the rig is placed and composed again, so no frame shows the view between the two.
   */
  private applyHeadset(camera: PerspectiveCamera, x: number, y: number, z: number, yaw: number, dt: number): void {
    const posed = this.composeAt(camera, x, this.wheelOrLift(y), z, yaw)
    if (posed) {
      this.seen = true
      if (this.blind !== null) { this.due ??= this.blind; this.blind = null }
      this.watch(dt)
    }
    if (this.seen && this.due !== null && this.mayJump) {
      if (posed && this.posture === 'auto') this.low = this.local.y < HEADSET_BODY.seatedBelow
      this.lifted = this.lift()
      this.centre = centreFrom(this.local, this.atWheel || this.lifted ? 0 : null, this.due === 'face', this.centre)
      if (!posed) this.blind = this.due
      this.due = null
      this.jumped = true
      this.astray = 0
      this.following = false
      this.composeAt(camera, x, this.wheelOrLift(y), z, yaw)
    }
    this.readBack(camera)
  }

  /**
   * A jump that may not be made yet (mayJump): the wearer is left where they stood in the last frame, and wherever the
   * body turns up next, that is a jump too.
   */
  private stay(camera: PerspectiveCamera): void {
    const { x, y, z, yaw } = this.body
    this.composeAt(camera, x, y, z, yaw)
    this.feetX = Number.POSITIVE_INFINITY
    this.readBack(camera)
  }

  /** The composed view as the camera's own place and turn, and as the pose everybody reads. */
  private readBack(camera: PerspectiveCamera): void {
    const pose = this.pose
    camera.rotation.order = 'YXZ'
    camera.matrix.copy(camera.matrixWorld)
    camera.matrix.decompose(camera.position, camera.quaternion, camera.scale)
    camera.updateMatrixWorld()
    pose.x = camera.position.x; pose.y = camera.position.y; pose.z = camera.position.z
    pose.yaw = camera.rotation.y
    pose.pitch = camera.rotation.x
  }

  /** The height of the point the centre stands on: the driver's eye, the body's eye over its feet, or the feet. */
  private wheelOrLift(y: number): number {
    return !this.atWheel && this.lifted ? y + this.eye : y
  }

  /** Places the rig, composes the headset's view under it and measures the head in the headset's own space; false without a pose. */
  private composeAt(camera: PerspectiveCamera, x: number, y: number, z: number, yaw: number): boolean {
    const rig = this.rig, at = rigFor(x, y, z, yaw, this.centre, this.at), local = this.local, body = this.body
    if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) { body.x = x; body.y = y; body.z = z }
    if (Number.isFinite(yaw)) body.yaw = yaw
    rig.position.set(at.x, at.y, at.z)
    rig.rotation.set(0, at.yaw, 0, 'YXZ')
    rig.updateMatrixWorld(true)
    camera.parent = rig
    const posed = this.compose!(camera) !== false
    // Under the rig the camera's own position and turn are the head's in the headset's space.
    if (posed) {
      const p = camera.position, q = camera.quaternion
      if (Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z)) { local.x = p.x; local.y = p.y; local.z = p.z }
      local.yaw = flatYaw(q.x, q.y, q.z, q.w, local.yaw)
    }
    camera.parent = null
    return posed
  }

  /** Away from the centre for HEADSET_BODY.hold seconds (blocked where the body cannot follow, or up out of the seat): captured again. */
  private watch(dt: number): void {
    const measured = this.atWheel || this.lifted
    const away = strayed(this.local, this.centre) || (measured && Math.abs(this.local.y - this.centre.y) > HEADSET_BODY.rise)
    this.astray = away ? this.astray + (dt > 0 ? dt : 0) : 0
    if (this.astray >= HEADSET_BODY.hold) { this.astray = 0; this.due ??= 'place' }
  }

  private apply(camera: PerspectiveCamera, x: number, y: number, z: number, yaw: number, pitch: number): void {
    const pose = this.pose
    // A broken input (NaN) holds the last good head pose instead of blanking the view.
    if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) { pose.x = x; pose.y = y; pose.z = z }
    if (Number.isFinite(yaw)) pose.yaw = yaw
    if (Number.isFinite(pitch)) pose.pitch = clampPitch(pitch)
    camera.position.set(pose.x, pose.y, pose.z)
    camera.rotation.set(pose.pitch, pose.yaw, 0, 'YXZ')
    camera.updateMatrixWorld()
  }
}

/** World head yaw carried by a turning car: adds the car's heading change, then clamps the head within ±limit of the nose. */
export function carriedYaw(yaw: number, prevHeading: number, heading: number, limit: number = HEAD_TURN_LIMIT): number {
  const turn = wrap(heading - prevHeading)
  const carried = yaw + (Number.isFinite(turn) ? turn : 0)
  const lim = limit > 0 ? limit : 0
  const rel = wrap(carried - yawFacing(heading))
  // Only the excess is taken off, so the yaw stays continuous (never jumps by 2π).
  if (rel > lim) return carried - (rel - lim)
  if (rel < -lim) return carried - (rel + lim)
  return carried
}

/** Head yaw looking straight along a heading, forward (sin h, cos h): sitting down facing the windscreen. */
export function yawFacing(heading: number): number {
  return heading + Math.PI
}
