// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is what both halves of the crowd agree on. The simulation and the First-Law
 * hazard sensing run in the physics worker on its own GPU device (crowdSim.ts); the culling that picks who is
 * drawn runs on the page's render device (crowdCull.ts). Both compile the same crowd.wgsl module, assembled
 * here with the constants the CPU mirrors, and fill the same Params uniform, packed here. The byte layouts of
 * the worker's readback (counters, flags, hazard slots, then every pedestrian's render state) and of the
 * render frame the page receives are defined here too. Pure: no GPU calls.
 * What breaks if it is removed? The two devices would disagree about the shader, the uniform and the frame.
 */
import { KERNEL, SIGNAL, WALK_START, YIELD_SAVE } from '../02_Define_The_Rules/civic.ts'
import { CITY, cityWgsl, CITY_GEOMETRY, CITY_SIZE, type StreetGeometry } from '../01_Initialize_World/city.ts'
import { cityStreetGrid, packStreets, spawnSegment, STREET_VEC4S, type StreetGrid } from '../01_Initialize_World/region/streets.ts'
import crowdSource from './crowd.wgsl?raw'
import crowdWay from './crowdWay.wgsl?raw'
import crowdWayLite from './crowdWayLite.wgsl?raw'
import crowdApplySource from './crowdApply.wgsl?raw'
import { MAX_CARS, type CrowdKernel, type CrowdMove, type CrowdStepInput, type CrowdWindow } from './crowdSensor.ts'
import { ACTIVITY, INTERVIEW_DISTANCE, RECRUIT_SLOTS, SUMMON_ACCEPT, TETHER_PACE, TRAIL, type OperatorTrail } from './skills.ts'
import { PHYSICS_LAYER, packGlobalState, type GlobalState } from '../01_Initialize_World/globalState.ts'
import { FLOW } from '../06_Make_Decisions/flowField.ts'
import { ROOM, ROOMS_FLOATS, WORK, workOneIn } from '../01_Initialize_World/interiors.ts'
import { ROUTE_ROOM_VEC4S, ROUTE_VEC4S } from '../01_Initialize_World/region/workplaces.ts'

export { MAX_CARS }
export const VARIANTS = 4
export const PLAYER_INDEX = 0
/** `flags` bit: simulate computed a non-finite pedestrian position, velocity, heading or walk phase (the Ring-0 audit's NON_FINITE). */
export const FLAG_NON_FINITE = 1

const GRID_CELL = 2
const GRID_ORIGIN = -8
const GRID_DIM = Math.ceil((CITY_SIZE - GRID_ORIGIN * 2) / GRID_CELL)
export const GRID_CELLS = GRID_DIM * GRID_DIM
export const GRID_CAP = 8

// Byte layout of struct Params (crowd.wgsl): the global word (globalState.ts GlobalState) sits at 80, the planes after it.
const PARAMS_GLOBAL = 80
const PARAMS_PLANES = PARAMS_GLOBAL + 16
export const PARAMS_CARS = PARAMS_PLANES + 6 * 16
/** struct Summon { at: vec2f, agent: u32, flags: u32 } × RECRUIT_SLOTS, after the cars; agent 0 is an empty slot. */
/** Bytes of one car in Params: crowd.wgsl's Car, three vec4f. */
export const CAR_BYTES = 48
const PARAMS_SUMMONS = PARAMS_CARS + MAX_CARS * CAR_BYTES
/** The street window's bit field (streets.ts packStreets), STREET_VEC4S × vec4u, after the summons. */
export const PARAMS_STREETS = PARAMS_SUMMONS + RECRUIT_SLOTS * 16
/** The indoor workplaces (interiors.ts packRooms: struct Room × ROOM.slots), after the streets. */
export const PARAMS_ROOMS = PARAMS_STREETS + STREET_VEC4S * 16
/** The commute's route table (region/workplaces.ts packRoutes: ROUTE_VEC4S × vec4u), after the rooms. */
export const PARAMS_ROUTES = PARAMS_ROOMS + ROOMS_FLOATS * 4
/** Rows of the operator's trail (skills.ts OperatorTrail): two points (x, z, x, z) to a vec4f. */
export const TRAIL_VEC4S = TRAIL.points / 2
/** The operator's trail on foot (TRAIL_VEC4S × vec4f, newest first), after the route table; then how many points are set (u32). */
export const PARAMS_TRAIL = PARAMS_ROUTES + ROUTE_VEC4S * 16
export const PARAMS_TRAIL_COUNT = PARAMS_TRAIL + TRAIL_VEC4S * 16
export const PARAMS_SIZE = PARAMS_TRAIL_COUNT + 16
/** No rooms at all (a region without workplaces): every slot empty. */
const NO_ROOMS = new Float32Array(ROOMS_FLOATS)
/** No operator's trail: every point zero, and none of them set. */
const NO_TRAIL = new Float32Array(TRAIL.points * 2)
/** No route table (the procedural city, whose commute is the greedy walk): every intersection unrouted. */
const NO_ROUTES = new Uint32Array(ROUTE_VEC4S * 4)
/** The procedural city's street words: every segment a street cars use (the default every step is packed with). */
const CITY_STREETS = packStreets(cityStreetGrid())

/** Axle spacing, m (vehicles.ts CAR.wheelbase): the axles sit this far apart about the chassis centre. */
const WHEELBASE = 2.8

// First-Law hazard slots (u32 centimetres): [0, MAX_CARS) ahead, [MAX_CARS, 2·MAX_CARS) behind.
export const HAZARD_SLOTS = 2 * MAX_CARS
export const HAZARD_NONE = 0xffffffff
/** Largest draw distance sent to the GPU (WGSL leaves Infinity undefined). */
const FAR = 1e6
/** A camera distance the shader can compare against: clamped to [0, FAR], `nan` for NaN. */
const metres = (x: number, nan: number): number => (x >= 0 ? Math.min(FAR, x) : Number.isNaN(x) ? nan : 0)

// The stats words (crowd.wgsl `stats`): nudges (cumulative), waiting, crossing, retreating (reset every
// frame), flags (sticky until read back), three spare; 32 bytes keeps the buffer 16-byte aligned.
const STATS_WORDS = 8
export const STATS_SIZE = STATS_WORDS * 4
export const STATS_FLAGS = 4

/** One pedestrian's render state: pos (x, y, z, heading), vel (vx, vz, walk phase, speed), pose (tilt, bend, push angle, -). */
export const RENDER_FLOATS = 12
/** Floats in one render frame: every pos, then every vel, then every pose (the page's three storage buffers, in order). */
export const renderFrameLength = (agentCount: number): number => agentCount * RENDER_FLOATS

// The worker's readback: the stats words, the hazard slots, then the render frame (pos, vel, pose).
export const SIM_READ_HAZARDS = STATS_SIZE
export const SIM_READ_RENDER = SIM_READ_HAZARDS + HAZARD_SLOTS * 4
export const simReadbackSize = (agentCount: number): number => SIM_READ_RENDER + agentCount * RENDER_FLOATS * 4
// The page's readback: every indirect draw's args (their instance counts are what was drawn).
export const CULL_READBACK_SIZE = VARIANTS * 2 * 20

export interface CrowdStats {
  /** Instances drawn per LOD this frame (after culling, on the page). */
  drawnNear: number
  drawnFar: number
  /** The crowd's own counters (from the physics worker). */
  nudges: number
  waiting: number
  crossing: number
  retreating: number
  /** People at a workstation indoors (01_Initialize_World/interiors.ts); absent from a crowd that does not count them. */
  working?: number
}

export interface CarState {
  x: number
  z: number
  /** Forward = (sin heading, cos heading) in (x, z). */
  heading: number
  /** Chassis-forward speed, m/s (negative when reversing). */
  speed: number
  halfWidth: number
  halfLength: number
  /** Path curvature tan(steer) / wheelbase, 1/m, signed like steer: positive = turning left. */
  curvature: number
  /**
   * True for a car that passes through people (07_Execute_Actions/vehicles.ts: a person seated at its wheel, until it
   * stands clear of everyone after they leave): sensed like any other, and nothing else to anyone, with no push, no
   * stagger and no step back. Packed as the sign of the corridor reach (packCrowdParams). Absent: an ordinary car.
   */
  passage?: boolean
  /**
   * The turn the car's route takes next, for a car whose route is known (a ring follower, vehicles.ts): `lead` m of
   * straight before it starts (0 inside it), then `length` m of it, the heading turning `curvature` rad/m on average
   * (signed like `curvature` above). The crowd then senses people on the turn itself, from before the car's wheels
   * show it. Absent, or of no length: only the path the wheels hold is sensed.
   */
  route?: { lead: number; curvature: number; length: number }
}

/** What the page's cull pass needs each frame. */
export interface CullInput {
  camera: { x: number; y: number; z: number }
  /** Six frustum planes as [nx, ny, nz, constant]; inside when n·p + c ≥ 0. */
  planes: Float32Array
  /** Rain mode's global state (globalState.ts), packed into Params.global like the simulation's; absent: all zero. */
  global?: GlobalState
}

/** A plane as a camera frustum gives it (three's Plane, or anything shaped like it). */
export interface PlaneLike {
  normal: { x: number; y: number; z: number }
  constant: number
}

/** Packs six frustum planes into CullInput.planes' layout ([nx, ny, nz, constant] × 6) in `out` (24 floats). */
export function packFrustumPlanes(planes: readonly PlaneLike[], out: Float32Array): Float32Array {
  if (planes.length !== 6 || out.length < 24) throw new Error('six planes into 24 floats')
  for (let i = 0; i < 6; i++) {
    const p = planes[i], o = i * 4
    out[o] = p.normal.x; out[o + 1] = p.normal.y; out[o + 2] = p.normal.z; out[o + 3] = p.constant
  }
  return out
}

/** The page's render buffers (three's storage attributes): the pedestrians' state, and the indirect draws. */
export interface SharedBuffers {
  pos: GPUBuffer
  vel: GPUBuffer
  pose: GPUBuffer
  drawArgs: GPUBuffer
  drawLists: GPUBuffer
  /** The look word per agent (look.ts; crowd.ts CrowdView.look): the cull reads the body to draw from it. */
  look: GPUBuffer
}

export interface CullSettings {
  /** Detailed bodies inside this camera distance, distant bodies beyond it. */
  lodDistance: number
  /** Everyone inside this camera distance is drawn, even outside the frustum (their shadows land in view). */
  nearRadius: number
  /** 0..1 fraction of agents beyond nearRadius that are drawn — a stable per-agent hash so the same people stay visible. */
  density: number
  /** No agent is drawn beyond this camera distance. */
  maxDistance: number
}

/**
 * Slots per (LOD, body) draw list: every agent. A worn look picks the body (crowd.wgsl cull), so nothing bounds how
 * many people share one; a quarter each (the index's own spread) let the lists overrun into the next body's.
 */
export function agentQuota(agentCount: number): number {
  return Math.max(0, Math.floor(agentCount))
}

/**
 * How the cull eases its boundaries so nobody pops (crowd.wgsl densityCut/lodCut, CrowdCull's glide):
 * - fade: metres beyond nearRadius over which the density lottery's cut falls from everyone to `density`, so the
 *   near ring is not a wall people appear at;
 * - lodSpread: each person's detailed-body distance is lodDistance × (1 ± lodSpread/2) by a fixed per-agent draw, so
 *   a tier change (or walking across the ring) swaps bodies a few at a time instead of a whole ring in one frame;
 * - glide: frames over which a new setting is reached (linearly) from the one being drawn, so a quality tier change
 *   reads as a drift, not a cut. A first setting, and a draw distance of 0 (nobody drawn), are taken at once.
 */
export const CULL_EASE = { fade: 8, lodSpread: 0.2, glide: 30 } as const

/**
 * Metres from a car's centre beyond which nobody is in its First-Law corridor, driving on or reversing
 * (the shader skips both corridor tests past it). Every footprint point lies within |(halfLength, half)|
 * of the centre and, over KERNEL.range of travel, moves at most min(2ρ, ρ·k·range) (a chord is never
 * longer than its arc or the diameter), ρ ≤ ρmax its distance from the turn centre; straight, the
 * footprint just slides KERNEL.range along its axis. Plus a centimetre for f32.
 */
export function corridorReach(c: CarState): number {
  const half = c.halfWidth + KERNEL.corridor
  const k = Number.isFinite(c.curvature) ? Math.abs(c.curvature) : 0
  if (k < 1e-6) return Math.hypot(c.halfLength + KERNEL.range, half) + 0.01
  const rhoK = Math.hypot((c.halfLength + WHEELBASE / 2) * k, 1 + half * k) // k·ρmax
  return Math.hypot(c.halfLength, half) + Math.min((2 * rhoK) / k, KERNEL.range * rhoK) + 0.01
}

/**
 * How a module holds its street window's corner (CITY_ORIGIN_X/Z) and its hash grid's (GRID_ORIGIN_X/Z), the four
 * names crowd.wgsl reads for where the window lies, each only inside a function body:
 * - 'const': baked into the header as constants, as the procedural city's crowd and the page's cull compile it;
 * - 'uniform': declared by the header as four `var<uniform>` scalars at WINDOW_BINDINGS, read from one small buffer
 *   (windowValues) the physics worker rewrites when the window moves with the visitor, with no compile: a generated
 *   region's crowd (crowdSim.ts, crowdHost.ts).
 * crowd.wgsl and the way files are the same text in both (kernelSourcesKey hashes them alone): the header differs, and
 * the bindings of the passes that read the corner (passBindings).
 */
export type WindowMode = 'const' | 'uniform'
/** The bindings of the four window scalars in a 'uniform' module, after every binding crowd.wgsl declares (0 to 14). */
export const WINDOW_BINDINGS = Object.freeze({ CITY_ORIGIN_X: 15, CITY_ORIGIN_Z: 16, GRID_ORIGIN_X: 17, GRID_ORIGIN_Z: 18 } as const)
/**
 * Bytes between the four scalars in the window buffer: 256, WebGPU's largest allowed minUniformBufferOffsetAlignment
 * (and its default), so each binds at an offset every device accepts.
 */
export const WINDOW_STRIDE = 256
/** Bytes each scalar binds: one f32 in a vec4's 16, the most any back end rounds a uniform binding up to. */
export const WINDOW_BINDING_SIZE = 16
/** The window buffer: the four scalars, WINDOW_STRIDE apart, in WINDOW_BINDINGS order. */
export const WINDOW_BUFFER_SIZE = 4 * WINDOW_STRIDE
const WINDOW_NAMES = Object.keys(WINDOW_BINDINGS) as (keyof typeof WINDOW_BINDINGS)[]

/**
 * The window buffer's contents for a window whose corner is (originX, originZ): the corner, then the hash grid's corner
 * (the window's less the grid's margin), each at the start of its WINDOW_STRIDE slot, in WINDOW_BINDINGS order; the rest
 * zero. The corner must be finite, on the street pitch (a window's corner is a street line's), and exact in f32 (every
 * pitch multiple a map holds is), so the 'uniform' module reads the very numbers a 'const' one bakes.
 */
export function windowValues(o: { readonly originX: number; readonly originZ: number }, out: Float32Array = new Float32Array(WINDOW_BUFFER_SIZE / 4)): Float32Array {
  for (const v of [o.originX, o.originZ]) {
    if (!(Number.isFinite(v) && Math.fround(v) === v && Math.fround(v + GRID_ORIGIN) === v + GRID_ORIGIN && Number.isInteger(v / CITY.pitch))) {
      throw new RangeError(`a window's corner is a finite street line exact in f32, got ${v}`)
    }
  }
  if (out.length !== WINDOW_BUFFER_SIZE / 4) throw new RangeError(`the window buffer is ${WINDOW_BUFFER_SIZE / 4} floats, got ${out.length}`)
  out.fill(0)
  const values = [o.originX, o.originZ, o.originX + GRID_ORIGIN, o.originZ + GRID_ORIGIN]
  for (let n = 0; n < 4; n++) out[(n * WINDOW_STRIDE) / 4] = values[n]
  return out
}

function header(agentCount: number, flow: FlowPlacement, geometry: Readonly<StreetGeometry>, kernel: CrowdKernel, mode: WindowMode): string {
  const f = (n: number) => (Number.isInteger(n) ? `${n}.0` : `${n}`)
  const quota = agentQuota(agentCount)
  return [
    cityWgsl(geometry, { origin: mode === 'const' }),
    ...(mode === 'uniform' ? WINDOW_NAMES.map((name) => `@group(0) @binding(${WINDOW_BINDINGS[name]}) var<uniform> ${name}: f32;`) : []),
    `const AGENT_WG: u32 = ${CROWD_WORKGROUP[kernel]}u;`,
    `const GRID_CELL: f32 = ${f(GRID_CELL)};`,
    ...(mode === 'const' ? [`const GRID_ORIGIN_X: f32 = ${f(geometry.originX + GRID_ORIGIN)};`, `const GRID_ORIGIN_Z: f32 = ${f(geometry.originZ + GRID_ORIGIN)};`] : []),
    `const STREET_VEC4S: u32 = ${STREET_VEC4S}u;`,
    `const GRID_DIM: i32 = ${GRID_DIM};`,
    `const GRID_CELLS: u32 = ${GRID_CELLS}u;`,
    `const GRID_CAP: u32 = ${GRID_CAP}u;`,
    `const MAX_CARS: u32 = ${MAX_CARS}u;`,
    `const HAZARD_SLOTS: u32 = ${HAZARD_SLOTS}u;`,
    `const VARIANTS: u32 = ${VARIANTS}u;`,
    `const AGENT_QUOTA: u32 = ${quota}u;`,
    `const LIST_LOD_STRIDE: u32 = ${quota * VARIANTS}u;`,
    `const PLAYER_INDEX: u32 = ${PLAYER_INDEX}u;`,
    `const DENSITY_FADE: f32 = ${f(CULL_EASE.fade)};`,
    `const LOD_SPREAD: f32 = ${f(CULL_EASE.lodSpread)};`,
    `const SIGNAL_CYCLE: f32 = ${f(SIGNAL.cycle)};`,
    `const SIGNAL_EW_AMBER: f32 = ${f(SIGNAL.ewAmber)};`,
    `const SIGNAL_WALK: f32 = ${f(SIGNAL.walkSeconds)};`,
    `const YIELD_MOD: i32 = ${YIELD_SAVE.modifier};`,
    `const YIELD_DC: i32 = ${YIELD_SAVE.baseDc};`,
    `const YIELD_DC_BONUS: f32 = ${f(YIELD_SAVE.maxDcBonus)};`,
    `const YIELD_LOOKAHEAD: f32 = ${f(YIELD_SAVE.lookahead)};`,
    `const WALK_MOD: i32 = ${WALK_START.modifier};`,
    `const WALK_DC: i32 = ${WALK_START.dc};`,
    ...WALK_START.delay.map((d, k) => `const WALK_DELAY_${k}: f32 = ${f(d)};`),
    `const KERNEL_CORRIDOR: f32 = ${f(KERNEL.corridor)};`,
    `const KERNEL_RANGE: f32 = ${f(KERNEL.range)};`,
    `const KERNEL_EMERGENCY_DECEL: f32 = ${f(KERNEL.emergencyDecel)};`,
    `const CAR_AXLE: f32 = ${f(WHEELBASE / 2)};`,
    `const FLAG_NON_FINITE: u32 = ${FLAG_NON_FINITE}u;`,
    `const PHYSICS_BODY: u32 = ${PHYSICS_LAYER.body}u;`,
    `const PHYSICS_VEHICLE: u32 = ${PHYSICS_LAYER.vehicle}u;`,
    `const SUMMON_SLOTS: u32 = ${RECRUIT_SLOTS}u;`,
    `const SUMMON_STOP: f32 = ${f(INTERVIEW_DISTANCE)};`,
    `const SUMMON_ACCEPT: f32 = ${f(SUMMON_ACCEPT)};`,
    `const TETHER_PACE: f32 = ${f(TETHER_PACE)};`,
    `const FLOW_ORIGIN_X: f32 = ${f(flow.originX)};`,
    `const FLOW_ORIGIN_Z: f32 = ${f(flow.originZ)};`,
    `const FLOW_INV_CELL: f32 = ${f(1 / flow.cell)};`,
    `const ROOM_SLOTS: u32 = ${ROOM.slots}u;`,
    `const ROOM_FURNITURE: u32 = ${ROOM.furniture}u;`,
    `const ROOM_STATIONS: u32 = ${ROOM.stations}u;`,
    `const ROOM_WALL: f32 = ${f(ROOM.wall)};`,
    `const ROOM_DOOR: f32 = ${f(ROOM.door)};`,
    `const ROOM_AISLE: f32 = ${f(ROOM.aisle)};`,
    `const ROOM_PAD: f32 = ${f(ROOM.pad)};`,
    `const ROOM_ROUND: f32 = ${f(ROOM.round)};`,
    `const ROUTE_ROOM_VEC4S: u32 = ${ROUTE_ROOM_VEC4S}u;`,
    `const ROUTE_VEC4S: u32 = ${ROUTE_VEC4S}u;`,
    `const TRAIL_POINTS: u32 = ${TRAIL.points}u;`,
    `const TRAIL_VEC4S: u32 = ${TRAIL_VEC4S}u;`,
    `const TRAIL_NEAR: f32 = ${f(TRAIL.near)};`,
    `const WORK_ONE_IN: u32 = ${workOneIn(agentCount)}u;`,
    `const WORK_CYCLE: f32 = ${f(WORK.cycle)};`,
    `const WORK_SHIFT: f32 = ${f(WORK.shift)};`,
    `const WORK_SALT: u32 = ${WORK.salt}u;`,
    `const WORK_DEAL: u32 = ${WORK.deal}u;`,
    `const WORK_SEAT: f32 = ${f(WORK.seat)};`,
    ...Object.entries(ACTIVITY).map(([k, v]) => `const ACT_${k.replace(/[A-Z]/g, (c) => `_${c}`).toUpperCase()}: f32 = ${f(v)};`),
    '',
  ].join('\n')
}

/** Where the flow field's grid lies (06_Make_Decisions/flowField.ts FlowGrid): its origin and cell, baked into the shader. */
export interface FlowPlacement { originX: number; originZ: number; cell: number }
/** The placement with no field: the city's origin and cell (the page's cull never samples the field). */
export const NO_FLOW: FlowPlacement = Object.freeze({ originX: 0, originZ: 0, cell: FLOW.cell })

/**
 * The street geometry a window compiles the shader with (city.ts StreetGeometry): its corner, its streets' widths, and
 * the first block edge with a sidewalk as the spawn of last resort.
 */
export function geometryOf(streets: StreetGrid): StreetGeometry {
  const spawn = spawnSegment(streets)
  return { originX: streets.originX, originZ: streets.originZ, roadHalf: streets.roadHalf, lane: streets.lane, spawnK: spawn.k, spawnM: spawn.m }
}

/**
 * The crowd kernels, in the order a worker tries them (crowdSim.ts create) when the full simulate pass is refused for
 * anything but an error in the WGSL itself (a GPU's own shader compiler, as some phones' give the crowd; a pipeline rule):
 * - 'full': crowd.wgsl with crowdWay.wgsl, the room and lot routing whole, the agent passes 128 invocations a workgroup;
 * - 'narrow': the same module, the agent passes 64 a workgroup, for a GPU whose register file seats fewer threads of a
 *   kernel this size than a workgroup of 128 asks for (a phone GPU's, where a workgroup must fit one core);
 * - 'lite': crowdWayLite.wgsl in the way file's place, the routing the straight line (round the first piece in its
 *   way by a corner), 64 a workgroup.
 * Everything else, the First-Law sensing above all, is the same crowd.wgsl in all three. The names themselves live in
 * crowdSensor.ts (CrowdKernel, CROWD_KERNELS), which the realm's host reads without loading a shader.
 */
export { CROWD_KERNELS, crowdKernelOf, KERNEL_WORDS, kernelBelow, type CrowdKernel } from './crowdSensor.ts'
/** Invocations a workgroup of the agent passes (binAgents, spawn, simulate, cull), by kernel: the `AGENT_WG` the header declares. */
export const CROWD_WORKGROUP: Readonly<Record<CrowdKernel, number>> = Object.freeze({ full: 128, narrow: 64, lite: 64 })

/**
 * The kernels' own fingerprint: FNV-1a over the three source files and the workgroup widths, as eight hex digits.
 * What a GPU was seen to do with these kernels (crowdKernelMemory.ts) is kept under it, so a build whose kernels
 * changed asks every GPU afresh.
 */
export function kernelSourcesKey(): string {
  let h = 0x811c9dc5
  for (const text of [JSON.stringify(CROWD_WORKGROUP), crowdSource, crowdWay, crowdWayLite]) {
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193)
    h = Math.imul(h ^ 0xff, 0x01000193)
  }
  return (h >>> 0).toString(16).padStart(8, '0')
}

/**
 * The complete WGSL module: shared constants from the CPU (the flow grid's placement, the street geometry and the
 * kernel's workgroup width among them), then crowd.wgsl, then the kernel's way file. The page's cull compiles it with
 * the city's geometry and the full kernel: the cull reads no street, and no way. `mode` is how the window's corner is
 * held (WindowMode): 'uniform' leaves geometry's corner out of the text (the window buffer carries it).
 */
export function crowdShader(agentCount: number, flow: FlowPlacement = NO_FLOW, geometry: Readonly<StreetGeometry> = CITY_GEOMETRY, kernel: CrowdKernel = 'full', mode: WindowMode = 'const'): string {
  return header(agentCount, flow, geometry, kernel, mode) + crowdSource + '\n' + (kernel === 'lite' ? crowdWayLite : crowdWay)
}

export type PassName = 'clearGrid' | 'binAgents' | 'spawn' | 'simulate' | 'cull'

/** The flow field texture's binding (crowd.wgsl flowField, a texture_2d: the one binding that is not a buffer). */
export const FLOW_BINDING = 14

/**
 * Bindings each entry point statically uses; `layout: 'auto'` gives each pipeline exactly these, so
 * listing one a pass does not use (or missing one it does) fails bind group validation.
 */
export const PASS_BINDINGS: Readonly<Record<PassName, readonly number[]>> = {
  clearGrid: [5],
  binAgents: [0, 1, 2, 5, 6],
  spawn: [0, 1, 2, 3, 4],
  simulate: [0, 1, 2, 3, 4, 7, 8, 9, 12, FLOW_BINDING],
  cull: [0, 1, 10, 11, 13],
}
/** The window scalars (WINDOW_BINDINGS) each entry point of a 'uniform' module reads, through cellOf, origin() and the corner functions. */
const WINDOW_USE: Readonly<Record<PassName, readonly number[]>> = {
  clearGrid: [],
  binAgents: [WINDOW_BINDINGS.GRID_ORIGIN_X, WINDOW_BINDINGS.GRID_ORIGIN_Z],
  spawn: [WINDOW_BINDINGS.CITY_ORIGIN_X, WINDOW_BINDINGS.CITY_ORIGIN_Z],
  simulate: [WINDOW_BINDINGS.CITY_ORIGIN_X, WINDOW_BINDINGS.CITY_ORIGIN_Z, WINDOW_BINDINGS.GRID_ORIGIN_X, WINDOW_BINDINGS.GRID_ORIGIN_Z],
  cull: [],
}
const UNIFORM_PASS_BINDINGS: Readonly<Record<PassName, readonly number[]>> = Object.freeze(Object.fromEntries(
  (Object.keys(PASS_BINDINGS) as PassName[]).map((name) => [name, Object.freeze([...PASS_BINDINGS[name], ...WINDOW_USE[name]])]),
) as Record<PassName, readonly number[]>)
/** The bindings each entry point statically uses in a module of `mode`: PASS_BINDINGS, and in 'uniform' the window scalars it reads too. */
export const passBindings = (mode: WindowMode): Readonly<Record<PassName, readonly number[]>> => (mode === 'uniform' ? UNIFORM_PASS_BINDINGS : PASS_BINDINGS)

/** The passes the physics worker runs (simulation and First-Law sensing), and the one the page runs (drawing). */
export const SIM_PASSES: readonly PassName[] = ['clearGrid', 'binAgents', 'spawn', 'simulate']
export const CULL_PASSES: readonly PassName[] = ['cull']

/** A copy of cull settings the shader can use: distances clamped to [0, FAR], density to [0, 1], NaN made harmless. */
export function sanitizeCull(s: CullSettings): CullSettings {
  return {
    lodDistance: metres(s.lodDistance, 0),
    nearRadius: metres(s.nearRadius, 0),
    // NaN counts as "draw everyone" rather than silently emptying the street.
    density: s.density >= 0 ? Math.min(1, s.density) : Number.isNaN(s.density) ? 1 : 0,
    maxDistance: metres(s.maxDistance, FAR),
  }
}

/**
 * The Params words the simulation reads (the cull fields stay zero: the worker draws nothing). `streets` is the window's
 * bit field (streets.ts packStreets); absent, the procedural city's (every segment). `rooms` is the indoor workplaces'
 * block (interiors.ts packRooms); absent, no rooms. `routes` is the commute's route table over a street window
 * (region/workplaces.ts packRoutes); absent, none: every room is walked to greedily, as in the procedural city. `trail`
 * is the operator's way on foot (skills.ts OperatorTrail); absent, none.
 */
export function packSimParams(
  f: Float32Array, u: Uint32Array, frame: number, agentCount: number, input: CrowdStepInput, streets: Uint32Array = CITY_STREETS, rooms: Float32Array = NO_ROOMS,
  routes: Uint32Array = NO_ROUTES, trail?: Readonly<OperatorTrail>,
): void {
  packCrowdParams(f, u, frame, agentCount, input)
  if (streets.length !== STREET_VEC4S * 4) throw new RangeError(`the street field is ${STREET_VEC4S * 4} words, got ${streets.length}`)
  u.set(streets, PARAMS_STREETS / 4)
  if (rooms.length !== ROOMS_FLOATS) throw new RangeError(`the rooms block is ${ROOMS_FLOATS} floats, got ${rooms.length}`)
  f.set(rooms, PARAMS_ROOMS / 4)
  if (routes.length !== ROUTE_VEC4S * 4) throw new RangeError(`the route table is ${ROUTE_VEC4S * 4} words, got ${routes.length}`)
  u.set(routes, PARAMS_ROUTES / 4)
  f.set(trail ? trail.xz.subarray(0, TRAIL.points * 2) : NO_TRAIL, PARAMS_TRAIL / 4)
  u[PARAMS_TRAIL_COUNT / 4] = trail ? Math.min(TRAIL.points, Math.max(0, Math.floor(trail.count))) : 0
  // Whoever the operator asked over. Only a real pedestrian (never the player's own body, never out of range) at a
  // finite spot takes a slot, each once; anything else leaves the slot empty (agent 0), and so the person's day alone.
  const summons = input.summons ?? []
  let slot = 0
  for (let k = 0; k < summons.length && slot < RECRUIT_SLOTS; k++) {
    const m = summons[k]
    if (!(Number.isInteger(m.agent) && m.agent > PLAYER_INDEX && m.agent < agentCount)) continue
    if (!(Number.isFinite(m.x) && Number.isFinite(m.z) && Number.isFinite(Math.fround(m.x)) && Number.isFinite(Math.fround(m.z)))) continue
    let dup = false
    for (let j = 0; j < slot; j++) if (u[PARAMS_SUMMONS / 4 + j * 4 + 2] === m.agent) dup = true
    if (dup) continue
    const o = PARAMS_SUMMONS / 4 + slot * 4
    // flags: bit 0 a summons, bit 1 tethered (Active).
    f[o] = m.x; f[o + 1] = m.z; u[o + 2] = m.agent; u[o + 3] = m.tethered === true ? 3 : 1
    slot++
  }
}

function packCrowdParams(f: Float32Array, u: Uint32Array, frame: number, agentCount: number, input: CrowdStepInput): void {
  f.fill(0)
  const cars = Math.min(input.cars.length, MAX_CARS)
  f[0] = input.dt
  f[1] = input.time
  u[2] = frame
  u[3] = agentCount
  u[4] = cars
  f[5] = input.time
  f[8] = input.player.x; f[9] = input.player.z; f[10] = input.player.heading; f[11] = input.player.speed
  f[12] = input.player.visible ? 1 : 0
  // The global word: the step's own clock and the mode; the floating origin is the page's and the simulation never
  // reads it (its positions stay absolute: the fingerprinted run is the same whoever looks at it).
  packGlobalState(f, PARAMS_GLOBAL / 4, { time: input.time, on: input.matrixMode === true, originX: 0, originZ: 0 })
  for (let j = 0; j < cars; j++) {
    const c = input.cars[j]
    const o = PARAMS_CARS / 4 + j * (CAR_BYTES / 4)
    f[o] = c.x; f[o + 1] = c.z; f[o + 2] = c.heading; f[o + 3] = c.speed
    // A missing, NaN or infinite curvature would bend the First-Law corridor unpredictably (WGSL leaves
    // non-finite values undefined); sense a straight path instead.
    f[o + 4] = c.halfWidth; f[o + 5] = c.halfLength; f[o + 6] = Number.isFinite(c.curvature) ? c.curvature : 0
    // The reach is a distance the shader only ever reads squared, so its sign is free: negative marks a car that
    // passes through people (crowd.wgsl skips its contact and its save). Strictly true only: anything else is ordinary.
    const reach = corridorReach(c)
    f[o + 7] = c.passage === true ? -reach : reach
    // The route's next turn, all of it or none: a length of 0 is "no turn known", and a value that is not a finite
    // distance ahead (or a curvature that is not finite) is no route rather than a bent one.
    const t = c.route
    if (t !== undefined && Number.isFinite(t.lead) && t.lead >= 0 && Number.isFinite(t.curvature) && Number.isFinite(t.length) && t.length > 0) {
      f[o + 8] = t.lead; f[o + 9] = t.curvature; f[o + 10] = t.length
    }
  }
}

/** The Params words the cull pass reads: draw distances, density, the camera and its frustum. */
export function packCullParams(f: Float32Array, u: Uint32Array, frame: number, agentCount: number, cull: CullSettings, input: CullInput): void {
  f.fill(0)
  u[2] = frame
  u[3] = agentCount
  f[6] = cull.lodDistance
  f[7] = cull.nearRadius
  f[13] = cull.density; f[14] = cull.maxDistance
  f[16] = input.camera.x; f[17] = input.camera.y; f[18] = input.camera.z
  packGlobalState(f, PARAMS_GLOBAL / 4, input.global)
  f.set(input.planes.subarray(0, 24), PARAMS_PLANES / 4)
}

// ---------------------------------------------------------------- the window's move (crowdApply.wgsl)

/** The pass that writes a move's plan into the crowd (crowdApply.wgsl `apply`), its own module: never a crowd kernel's text. */
export const crowdApplyShader = (): string => crowdApplySource
export const APPLY_PASSES = ['apply'] as const
/** Invocations a workgroup of the apply pass: one row each. */
export const APPLY_WORKGROUP = 64
/** struct Row (crowdApply.wgsl): head (agent, op, -, -) as vec4u, then pos, vel, pose and the four rows of Brain as vec4f. */
export const ROW_FLOATS = 32
export const ROW_BYTES = ROW_FLOATS * 4
/** A row's op: set the person down (every field but their own pace), or re-aim them (crowdApply.wgsl says when). */
export const OP_PLACE = 1
export const OP_REAIM = 2
/** struct Apply (crowdApply.wgsl): count, agents, absent, -, then keep (x0, z0, x1, z1). */
export const APPLY_UNIFORM_SIZE = 32

/**
 * One person in a move's plan: `agent`, what to do with them, and for a place what they are set down with, as the
 * crowd's own buffers hold it (pos: x, y, z, heading; vel: vx, vz, walk phase, speed; pose; brain: a, b, c, d, sixteen
 * floats, crowd.wgsl Brain). A re-aim reads brain.a's goal (x, z) alone. A field left out, or the floats past the end
 * of a shorter one, are zero.
 */
export interface PlanRow {
  agent: number
  op: typeof OP_PLACE | typeof OP_REAIM
  pos?: ArrayLike<number>
  vel?: ArrayLike<number>
  pose?: ArrayLike<number>
  brain?: ArrayLike<number>
}

/**
 * Writes row `n` of a plan (ROW_FLOATS a row) as crowdApply.wgsl reads it. Throws, writing nothing, for a row past the
 * plan, an agent that is not a whole number a u32 holds, or a field longer than its slot (crowdApply.wgsl would never
 * read the rest). Which agent and op are allowed is checkMove's to say.
 */
export function writeRow(rows: Float32Array, n: number, r: PlanRow): void {
  const o = n * ROW_FLOATS
  if (!(Number.isInteger(n) && n >= 0 && o + ROW_FLOATS <= rows.length)) throw new RangeError(`row ${n} is outside the plan`)
  if (!(Number.isInteger(r.agent) && r.agent >= 0 && r.agent < 2 ** 32)) throw new RangeError(`row ${n}: agent ${r.agent} is not a pedestrian's index`)
  const fields = [['pos', 4, 4], ['vel', 8, 4], ['pose', 12, 4], ['brain', 16, 16]] as const
  for (const [name, , size] of fields) {
    const v = r[name]
    if (v && v.length > size) throw new RangeError(`row ${n}: ${name} holds ${v.length} floats, its slot ${size}`)
  }
  rows.fill(0, o, o + ROW_FLOATS)
  const u = new Uint32Array(rows.buffer, rows.byteOffset, rows.length)
  u[o] = r.agent
  u[o + 1] = r.op
  for (const [name, at] of fields) {
    const v = r[name]
    if (v) for (let k = 0; k < v.length; k++) rows[o + at + k] = v[k]
  }
}

/** Row `n` of a plan as written (writeRow): who, what, and the floats. */
export function readRow(rows: Float32Array, n: number): { agent: number; op: number; pos: Float32Array; vel: Float32Array; pose: Float32Array; brain: Float32Array } {
  const o = n * ROW_FLOATS
  const u = new Uint32Array(rows.buffer, rows.byteOffset, rows.length)
  return { agent: u[o], op: u[o + 1], pos: rows.slice(o + 4, o + 8), vel: rows.slice(o + 8, o + 12), pose: rows.slice(o + 12, o + 16), brain: rows.slice(o + 16, o + 32) }
}

const finite = (v: Float32Array, from: number, to: number): boolean => {
  for (let k = from; k < to; k++) if (!Number.isFinite(v[k])) return false
  return true
}

/**
 * Throws a RangeError, before anything is written, unless `move` is the next move of a crowd of `agentCount` standing
 * in `at`: its epoch the next, its corner on the pitch and exact (windowValues), its words, rooms and routes the
 * window's sizes, `keep` a box, `absent` room slots, and `count` rows each a place or a re-aim of a distinct pedestrian
 * (never index 0) with finite values. The GPU applies rows in parallel: two rows for one person would race.
 */
export function checkMove(move: CrowdMove, at: CrowdWindow, agentCount: number): void {
  const w = move.window
  if (!(w.epoch === at.epoch + 1)) throw new RangeError(`a move is epoch ${at.epoch + 1}, got ${w.epoch}`)
  if (!(Number.isInteger(w.k0) && Number.isInteger(w.m0) && move.originX === w.k0 * CITY.pitch && move.originZ === w.m0 * CITY.pitch)) {
    throw new RangeError(`the window's corner (${move.originX}, ${move.originZ}) is not street lines (${w.k0}, ${w.m0})`)
  }
  windowValues(move)
  if (move.streets.length !== STREET_VEC4S * 4) throw new RangeError(`the street field is ${STREET_VEC4S * 4} words, got ${move.streets.length}`)
  if (move.rooms && move.rooms.length !== ROOMS_FLOATS) throw new RangeError(`the rooms block is ${ROOMS_FLOATS} floats, got ${move.rooms.length}`)
  if (move.routes && move.routes.length !== ROUTE_VEC4S * 4) throw new RangeError(`the route table is ${ROUTE_VEC4S * 4} words, got ${move.routes.length}`)
  const [x0, z0, x1, z1] = move.keep
  if (!([x0, z0, x1, z1].every(Number.isFinite) && x0 < x1 && z0 < z1)) throw new RangeError(`keep is no box: ${move.keep.join(', ')}`)
  if (!(Number.isInteger(move.absent) && move.absent >= 0 && move.absent < 2 ** ROOM.slots)) throw new RangeError(`absent is ${ROOM.slots} room bits, got ${move.absent}`)
  if (!(Number.isInteger(move.count) && move.count >= 0 && move.count < agentCount && move.count * ROW_FLOATS <= move.rows.length)) {
    throw new RangeError(`${move.count} rows for a crowd of ${agentCount} in a plan of ${move.rows.length} floats`)
  }
  const u = new Uint32Array(move.rows.buffer, move.rows.byteOffset, move.rows.length)
  const seen = new Uint8Array(agentCount)
  for (let n = 0; n < move.count; n++) {
    const o = n * ROW_FLOATS
    const agent = u[o], op = u[o + 1]
    if (!(agent > 0 && agent < agentCount)) throw new RangeError(`row ${n}: pedestrian ${agent} is not 1…${agentCount - 1}`)
    if (seen[agent]) throw new RangeError(`row ${n}: pedestrian ${agent} twice`)
    seen[agent] = 1
    if (op === OP_PLACE) {
      if (!finite(move.rows, o + 4, o + ROW_FLOATS)) throw new RangeError(`row ${n}: pedestrian ${agent} set down with a value that is not finite`)
    } else if (op === OP_REAIM) {
      if (!finite(move.rows, o + 16, o + 18)) throw new RangeError(`row ${n}: pedestrian ${agent} re-aimed at a goal that is not finite`)
    } else {
      throw new RangeError(`row ${n}: op ${op} is neither a place nor a re-aim`)
    }
  }
}

/** The apply pass's uniform for a move of a crowd of `agentCount` (struct Apply). */
export function packApply(f: Float32Array, u: Uint32Array, move: CrowdMove, agentCount: number): void {
  f.fill(0)
  u[0] = move.count
  u[1] = agentCount
  u[2] = move.absent
  f[4] = move.keep[0]; f[5] = move.keep[1]; f[6] = move.keep[2]; f[7] = move.keep[3]
}

/** The window a street grid's corner stands at, at boot (epoch 0). */
export const bootWindow = (streets: { readonly originX: number; readonly originZ: number }): CrowdWindow =>
  Object.freeze({ k0: Math.round(streets.originX / CITY.pitch), m0: Math.round(streets.originZ / CITY.pitch), epoch: 0 })

/** One hazard slot to metres: HAZARD_NONE is nobody (Infinity), otherwise whole centimetres. */
export const decodeHazard = (cm: number): number => (cm === HAZARD_NONE ? Infinity : cm / 100)
