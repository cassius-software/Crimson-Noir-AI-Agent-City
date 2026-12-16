// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the physics worker's door: the only code that reads what the page sends.
 * It treats every message as untrusted data: one init (a second is refused), then step requests whose shape
 * it checks before SimCore clamps every number; anything else is counted as refused and dropped. It replies
 * with plain-data state (the pose buffer is transferred, never shared; the one shared memory is the page's bridge of
 * sharedBridge.ts, which the realm only ever writes, under its lock, after a step) and, once the Ring-0 audit has halted
 * the simulation or this realm faults, with a panic, after which it answers nothing. No DOM, no worker API:
 * physics.worker.ts binds it to postMessage, and the node tests drive it with a plain function.
 * What breaks if it is removed? The worker cannot hear the page, and nothing vets what the page says.
 */
import { SimCore, type SimCoreOptions } from './simCore.ts'
import { failureCode, MAX_PLAYERS, POSE, RIG_POSE, TRACK_POSE, type FromWorker, type SimInit } from './simProtocol.ts'
import { packAgents, packAvatars, packVehicles, PhysicsBridge } from './sharedBridge.ts'
import { JointBuffer } from './jointBridge.ts'
import type { RegionGround } from './physics.ts'
import { CITY } from '../01_Initialize_World/city.ts'
import { CROWD_KERNELS, crowdKernelOf } from '../03_Spawn_Agents/crowdSensor.ts'
import { crowdMapProblem, WINDOW_BLOCKS, type StreetGrid } from '../01_Initialize_World/region/streets.ts'
import { MAX_CRAFT_BOXES } from '../01_Initialize_World/region/transit.ts'
import type { Box } from '../01_Initialize_World/city.ts'
import { ROOM, WORKPLACE_KINDS, type Side, type WorkplaceLot } from '../01_Initialize_World/interiors.ts'
import { SHOP_KINDS, type ShopLot } from '../01_Initialize_World/storefronts.ts'
import { PROPERTY_KINDS, type HomeLot } from '../01_Initialize_World/properties.ts'

export type Post = (msg: FromWorker, transfer?: Transferable[]) => void

/** Simulated time may run at most this much faster than wall time (a flood of steps cannot fast-forward the city). */
const TIME_RATE = 1.5
/** Simulated seconds that may be banked while the page is idle (a frame after a stall still gets its step). */
const TIME_BANK = 0.25
const now = (): number => (typeof performance === 'undefined' ? Date.now() : performance.now())
const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const message = (e: unknown): string => (e instanceof Error ? e.message : String(e))

/** Returns the handler for one incoming message. `create` is injectable for tests. */
/**
 * A region's physics, checked: null when there is none, undefined when it is malformed (finite, ordered bounds; walls a
 * list of finite numbers in fives, at most 4 million walls).
 */
function regionOf(u: unknown): RegionGround | null | undefined {
  if (u === undefined || u === null) return null
  if (!isRecord(u) || !isRecord(u.bounds)) return undefined
  const { x0, z0, x1, z1 } = u.bounds as Record<string, unknown>
  if (![x0, z0, x1, z1].every((n) => typeof n === 'number' && Number.isFinite(n)) || !((x0 as number) < (x1 as number) && (z0 as number) < (z1 as number))) return undefined
  const w = u.walls
  const list = w instanceof Float32Array || w instanceof Float64Array || Array.isArray(w) ? (w as ArrayLike<number>) : null
  if (!list || list.length % 5 !== 0 || list.length > 5 * 4_000_000) return undefined
  for (let i = 0; i < list.length; i++) if (typeof list[i] !== 'number' || !Number.isFinite(list[i])) return undefined
  return { bounds: { x0: x0 as number, z0: z0 as number, x1: x1 as number, z1: z1 as number }, walls: list }
}

/**
 * A region's street window, checked: null when there is none, undefined when it is malformed (a finite origin on the
 * pitch, WINDOW_BLOCKS blocks, finite positive widths, segment lists of the right length with bits 0..3).
 */
function streetsOf(u: unknown): StreetGrid | null | undefined {
  if (u === undefined || u === null) return null
  if (!isRecord(u)) return undefined
  const { originX, originZ, blocks, roadHalf, lane, furniture, h, v } = u
  if (![originX, originZ, roadHalf, lane, furniture].every((n) => typeof n === 'number' && Number.isFinite(n))) return undefined
  if (blocks !== WINDOW_BLOCKS || (originX as number) % CITY.pitch !== 0 || (originZ as number) % CITY.pitch !== 0) return undefined
  if (!((roadHalf as number) > 0 && (lane as number) > (roadHalf as number) && (furniture as number) > 0)) return undefined
  const n = (WINDOW_BLOCKS + 1) * WINDOW_BLOCKS
  const hs = segmentsOf(h, n), vs = segmentsOf(v, n)
  if (!hs || !vs) return undefined
  return { originX: originX as number, originZ: originZ as number, blocks: WINDOW_BLOCKS, roadHalf: roadHalf as number, lane: lane as number, furniture: furniture as number, h: hs, v: vs }
}

/** A grid's segment list, checked: `n` whole numbers with bits 0..3 (walk, drive), copied; null otherwise. */
function segmentsOf(x: unknown, n: number): Uint8Array | null {
  const a = x instanceof Uint8Array || Array.isArray(x) ? (x as ArrayLike<number>) : null
  if (!a || a.length !== n) return null
  const out = new Uint8Array(n)
  for (let i = 0; i < n; i++) {
    if (!(Number.isInteger(a[i]) && a[i] >= 0 && a[i] <= 3)) return null
    out[i] = a[i]
  }
  return out
}

/** The most blocks across a region's whole street grid may be (SimInit.crowdMap): far past any region's map. */
export const MAX_MAP_BLOCKS = 1024

/**
 * The whole map's street grid a region's crowd window travels over (SimInit.crowdMap), checked: null when there is
 * none, else the grid as plain data, or the reason it is refused. It needs a region's street window (the window
 * travels over it), a whole number of blocks from WINDOW_BLOCKS to MAX_MAP_BLOCKS, its corner on the pitch, segment
 * lists of the right length with bits 0..3, and the window's own widths and segments where the window stands
 * (streets.ts crowdMapProblem).
 */
function crowdMapOf(u: unknown, streets: StreetGrid | null): StreetGrid | null | string {
  if (u === undefined || u === null) return null
  if (!streets) return "init: a crowd map needs a region's street window"
  const shape = `init: a crowd map is a street grid on the pitch, ${WINDOW_BLOCKS} to ${MAX_MAP_BLOCKS} blocks across, with segment bits`
  if (!isRecord(u)) return shape
  const { originX, originZ, blocks, roadHalf, lane, furniture, h, v } = u
  if (![originX, originZ, roadHalf, lane, furniture].every((n) => typeof n === 'number' && Number.isFinite(n))) return shape
  if (!(typeof blocks === 'number' && Number.isInteger(blocks) && blocks >= WINDOW_BLOCKS && blocks <= MAX_MAP_BLOCKS)) return shape
  if ((originX as number) % CITY.pitch !== 0 || (originZ as number) % CITY.pitch !== 0) return shape
  const n = (blocks + 1) * blocks
  const hs = segmentsOf(h, n), vs = segmentsOf(v, n)
  if (!hs || !vs) return shape
  const map: StreetGrid = { originX: originX as number, originZ: originZ as number, blocks, roadHalf: roadHalf as number, lane: lane as number, furniture: furniture as number, h: hs, v: vs }
  const problem = crowdMapProblem(map, streets)
  return problem ? `init: ${problem}` : map
}

/**
 * A region's craft boxes (SimInit.craftBoxes), checked: an empty list when there are none, else the list as plain data
 * (at most MAX_CRAFT_BOXES, each six finite numbers with its low corner first and a height of zero or more), or the
 * reason it is refused. They need a street window, as the routes they are laid by do.
 */
function craftBoxesOf(u: unknown, streets: StreetGrid | null): Box[] | string {
  if (u === undefined || u === null) return []
  if (!Array.isArray(u) || u.length > MAX_CRAFT_BOXES) return `init: craft boxes are a list of at most ${MAX_CRAFT_BOXES}`
  if (u.length === 0) return []
  if (!streets) return "init: craft boxes need a region's street window"
  const out: Box[] = []
  for (const b of u) {
    if (!Array.isArray(b) || b.length !== 6 || !b.every((v) => typeof v === 'number' && Number.isFinite(v))) return 'init: a craft box is six finite numbers'
    const [x0, y0, z0, x1, y1, z1] = b as number[]
    if (!(x0 <= x1 && y0 <= y1 && z0 <= z1)) return 'init: a craft box has its low corner first'
    out.push([x0, y0, z0, x1, y1, z1])
  }
  return out
}

/** Whether (k, m) is a lot of the region: whole indices, the lot's middle inside the region's bounds. */
function lotOfRegion(k: unknown, m: unknown, b: RegionGround['bounds']): boolean {
  if (!Number.isInteger(k) || !Number.isInteger(m)) return false
  const x = ((k as number) + 0.5) * CITY.pitch, z = ((m as number) + 0.5) * CITY.pitch
  return x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1
}

/**
 * A region's workplaces, checked against the region and its street window (null for none: the city, or a surveyed
 * region): an empty list when there are none, else the list as plain data, or the reason it is refused. They need a
 * street window (the region is a generated one); they are a list of at most ROOM.slots; each stands on a lot of the
 * region (whole lot indices, the engine's, the lot's middle inside the region's bounds: region/placement.ts spreads
 * them over the whole map, on the window or far off it), its doorway faces one of the lot's four streets, it is one of
 * the sixteen kinds, and no lot holds two.
 */
function workplacesOf(u: unknown, region: RegionGround | null, streets: StreetGrid | null): WorkplaceLot[] | string {
  if (u === undefined || u === null) return []
  if (!Array.isArray(u) || u.length > ROOM.slots) return `init: workplaces are a list of at most ${ROOM.slots}`
  if (u.length === 0) return []
  if (!region || !streets) return "init: workplaces need a region's street window"
  const out: WorkplaceLot[] = []
  const taken = new Set<string>()
  for (const w of u) {
    if (!isRecord(w)) return 'init: a workplace is a kind, a lot (k, m) and a side'
    const { kind, k, m, side } = w
    if (!lotOfRegion(k, m, region.bounds)) return 'init: a workplace stands on a lot of the region'
    if (!(side === 0 || side === 1 || side === 2 || side === 3)) return "init: a workplace's doorway faces one of its lot's four streets (0 to 3)"
    const known = WORKPLACE_KINDS.find((x) => x === kind)
    if (!known) return 'init: a workplace is one of the sixteen kinds'
    if (taken.has(`${k},${m}`)) return 'init: one workplace to a lot'
    taken.add(`${k},${m}`)
    out.push({ kind: known, k: k as number, m: m as number, side: side as Side })
  }
  return out
}

/**
 * A region's storefronts, checked against the region, its street window and its workplaces (null window for none: the city, or a
 * surveyed region): an empty list when there are none, else the list as plain data, or the reason it is refused. They
 * need a street window; they are a list of at most SHOP_KINDS.length; each stands on a lot of the region, its doorway
 * faces one of the lot's four streets, it is one of the five kinds, once each, and no lot holds two or a workplace.
 */
function shopsOf(u: unknown, region: RegionGround | null, streets: StreetGrid | null, workplaces: readonly WorkplaceLot[]): ShopLot[] | string {
  if (u === undefined || u === null) return []
  if (!Array.isArray(u) || u.length > SHOP_KINDS.length) return `init: shops are a list of at most ${SHOP_KINDS.length}`
  if (u.length === 0) return []
  if (!region || !streets) return "init: shops need a region's street window"
  const out: ShopLot[] = []
  const taken = new Set(workplaces.map(({ k, m }) => `${k},${m}`))
  const kinds = new Set<string>()
  for (const w of u) {
    if (!isRecord(w)) return 'init: a shop is a kind, a lot (k, m) and a side'
    const { kind, k, m, side } = w
    if (!lotOfRegion(k, m, region.bounds)) return 'init: a shop stands on a lot of the region'
    if (!(side === 0 || side === 1 || side === 2 || side === 3)) return "init: a shop's doorway faces one of its lot's four streets (0 to 3)"
    const known = SHOP_KINDS.find((x) => x === kind)
    if (!known || kinds.has(known)) return 'init: a shop is one of the five kinds, once each'
    if (taken.has(`${k},${m}`)) return 'init: one shop or workplace to a lot'
    taken.add(`${k},${m}`)
    kinds.add(known)
    out.push({ kind: known, k: k as number, m: m as number, side: side as Side })
  }
  return out
}

/**
 * A region's homes, checked against the region, its street window, its workplaces and its shops (null window for none:
 * the city, whose homes are its seed's, or a surveyed region): an empty list when there are none, else the list as
 * plain data, or the reason it is refused. They need a street window; they are a list of at most
 * PROPERTY_KINDS.length; each stands on a lot of the region, its doorway faces one of the lot's four streets, it is one
 * of the seven properties by index (0 to 6), once each, and no lot holds two or a workplace or a shop.
 */
function homesOf(u: unknown, region: RegionGround | null, streets: StreetGrid | null, workplaces: readonly WorkplaceLot[], shops: readonly ShopLot[]): HomeLot[] | string {
  if (u === undefined || u === null) return []
  if (!Array.isArray(u) || u.length > PROPERTY_KINDS.length) return `init: homes are a list of at most ${PROPERTY_KINDS.length}`
  if (u.length === 0) return []
  if (!region || !streets) return "init: homes need a region's street window"
  const out: HomeLot[] = []
  const taken = new Set([...workplaces, ...shops].map(({ k, m }) => `${k},${m}`))
  const homes = new Set<number>()
  for (const w of u) {
    if (!isRecord(w)) return 'init: a home is a property index (home), a lot (k, m) and a side'
    const { home, k, m, side } = w
    if (!lotOfRegion(k, m, region.bounds)) return 'init: a home stands on a lot of the region'
    if (!(side === 0 || side === 1 || side === 2 || side === 3)) return "init: a home's doorway faces one of its lot's four streets (0 to 3)"
    if (!(typeof home === 'number' && Number.isInteger(home) && home >= 0 && home < PROPERTY_KINDS.length) || homes.has(home)) return 'init: a home is one of the seven properties (0 to 6), once each'
    if (taken.has(`${k},${m}`)) return 'init: one home, shop or workplace to a lot'
    taken.add(`${k},${m}`)
    homes.add(home)
    out.push({ home, k: k as number, m: m as number, side: side as Side })
  }
  return out
}

/**
 * The extra players' spawns, checked: an empty list when there are none, undefined when malformed (a list of at most
 * MAX_PLAYERS − 1 records with finite x and z).
 */
function spawnsOf(u: unknown): { x: number; z: number }[] | undefined {
  if (u === undefined || u === null) return []
  if (!Array.isArray(u) || u.length > MAX_PLAYERS - 1) return undefined
  const out: { x: number; z: number }[] = []
  for (const p of u) {
    if (!isRecord(p) || typeof p.x !== 'number' || typeof p.z !== 'number' || !Number.isFinite(p.x) || !Number.isFinite(p.z)) return undefined
    out.push({ x: p.x, z: p.z })
  }
  return out
}

export function createSimHost(post: Post, create: (o: SimCoreOptions) => Promise<SimCore> = SimCore.create): (data: unknown) => Promise<void> {
  let core: SimCore | null = null
  let initStarted = false
  let refusedEarly = 0
  let panicked = false
  /** Pose buffers the page handed back, ready for reuse. */
  const pool: ArrayBuffer[] = []
  /** Craft buffers the page handed back (tracks on), ready for reuse. */
  const craftPool: ArrayBuffer[] = []
  /** Rig stream buffers the page handed back (ragdoll on), ready for reuse. */
  const rigPool: ArrayBuffer[] = []
  /** The page's zero-copy bridge once it has sent one that fits (sharedBridge.ts); written after every step. */
  let bridge: PhysicsBridge | null = null
  /** The page's joint buffer once it has sent one (jointBridge.ts); the robot bodies' slots go into it after every step. */
  let joints: JointBuffer | null = null
  /** Simulated seconds the page may still spend, refilled at TIME_RATE × wall time. */
  let bank = TIME_BANK
  let lastWall = now()

  const refuse = (reason: string): void => {
    if (core) core.noteRejected(reason)
    else refusedEarly++
  }

  const panic = (reason: string): void => {
    if (panicked) return
    panicked = true
    post({ t: 'panic', reason })
  }

  return async (data: unknown): Promise<void> => {
    if (panicked) return
    if (!isRecord(data)) return refuse('not a message object')
    if (data.t === 'init') {
      if (initStarted) return refuse('init: the world is already built')
      initStarted = true
      const init = data as unknown as SimInit
      if (!Array.isArray(init.boxes) || !isRecord(init.furniture) || !isRecord(init.spawn)) {
        post({ t: 'error', message: 'init: boxes, furniture and spawn are required' })
        return
      }
      try {
        const region = regionOf(init.region)
        if (region === undefined) {
          post({ t: 'error', message: 'init: a region needs finite bounds and walls in fives' })
          return
        }
        const spawns = spawnsOf(init.spawns)
        if (spawns === undefined) {
          post({ t: 'error', message: `init: spawns must be at most ${MAX_PLAYERS - 1} finite x, z pairs` })
          return
        }
        const streets = streetsOf(init.streets)
        if (streets === undefined) {
          post({ t: 'error', message: `init: a street window is ${WINDOW_BLOCKS} blocks on the pitch with segment bits` })
          return
        }
        const workplaces = workplacesOf(init.workplaces, region, streets)
        if (typeof workplaces === 'string') {
          post({ t: 'error', message: workplaces })
          return
        }
        const craftBoxes = craftBoxesOf(init.craftBoxes, region ? streets : null)
        if (typeof craftBoxes === 'string') {
          post({ t: 'error', message: craftBoxes })
          return
        }
        const shops = shopsOf(init.shops, region, streets, workplaces)
        if (typeof shops === 'string') {
          post({ t: 'error', message: shops })
          return
        }
        const homes = homesOf(init.homes, region, streets, workplaces, shops)
        if (typeof homes === 'string') {
          post({ t: 'error', message: homes })
          return
        }
        const crowdMap = crowdMapOf(init.crowdMap, region ? streets : null)
        if (typeof crowdMap === 'string') {
          post({ t: 'error', message: crowdMap })
          return
        }
        // The first crowd kernel the page asks for (what it remembers of this GPU, crowdKernelMemory.ts): a kernel's name or nothing.
        const crowdKernel = init.crowdKernel === undefined || init.crowdKernel === null ? undefined : crowdKernelOf(init.crowdKernel)
        if (crowdKernel === null) {
          post({ t: 'error', message: `init: crowdKernel must be one of ${CROWD_KERNELS.join(', ')}` })
          return
        }
        core = await create({
          seed: init.seed, cars: init.cars, agents: init.agents, boxes: init.boxes, furniture: init.furniture, spawn: init.spawn, spawns, debug: init.debug === true, region,
          streets: region ? streets : null, workplaces, craftBoxes, shops, homes, tracks: init.tracks === true, ragdoll: init.ragdoll === true, craft: init.craft !== false,
          ...(crowdKernel && { crowdKernel }), ...(crowdMap && { crowdMap }),
        })
        for (let i = 0; i < refusedEarly; i++) core.noteRejected('message before init')
        post({ t: 'ready', meta: core.meta })
      } catch (e) {
        // The class of the failure, when the worker knew it (no WebGPU in the worker, no WebAssembly), goes with the words.
        const code = failureCode(e)
        post({ t: 'error', message: `init: ${message(e)}`, ...(code && { code }) })
      }
      return
    }
    if (data.t === 'bridge') {
      if (!core) return refuse('bridge before init')
      if (bridge) return refuse('bridge: already bridged')
      const opened = PhysicsBridge.open(data.buffer, { vehicles: core.meta.count, avatars: core.meta.players, agents: core.meta.agents })
      if (!opened) return refuse('bridge: not a SharedArrayBuffer of the layout this world needs')
      bridge = opened
      return
    }
    if (data.t === 'joints') {
      if (!core) return refuse('joints before init')
      if (joints) return refuse('joints: already sent')
      const opened = JointBuffer.open(data.buffer)
      if (!opened) return refuse('joints: not a SharedArrayBuffer of the joint buffer\'s size')
      joints = opened
      return
    }
    if (data.t !== 'step') return refuse(`unknown message '${String(data.t)}'`)
    if (!core) return refuse('step before init')
    const id = typeof data.id === 'number' && Number.isFinite(data.id) ? data.id : 0
    const wall = now()
    bank = Math.min(TIME_BANK, bank + ((wall - lastWall) / 1000) * TIME_RATE)
    lastWall = wall
    const asked = typeof data.dt === 'number' && data.dt > 0 ? data.dt : 0
    const dt = Math.min(asked, bank)
    bank -= dt
    const bytes = core.meta.count * POSE.stride * 4
    if (data.buffer instanceof ArrayBuffer && data.buffer.byteLength === bytes && pool.length < 4) pool.push(data.buffer)
    const buffer = pool.pop() ?? new ArrayBuffer(bytes)
    if (data.crowdBuffer instanceof ArrayBuffer) core.recycleCrowd(data.crowdBuffer)
    const craftBytes = core.meta.craft * TRACK_POSE.stride * 4
    if (craftBytes > 0 && data.craftBuffer instanceof ArrayBuffer && data.craftBuffer.byteLength === craftBytes && craftPool.length < 4) craftPool.push(data.craftBuffer)
    const craft = craftBytes > 0 ? craftPool.pop() ?? new ArrayBuffer(craftBytes) : null
    const rigBytes = core.meta.rigSlots * RIG_POSE.stride * 4
    if (rigBytes > 0 && data.rigBuffer instanceof ArrayBuffer && data.rigBuffer.byteLength === rigBytes && rigPool.length < 4) rigPool.push(data.rigBuffer)
    const rigs = rigBytes > 0 ? rigPool.pop() ?? new ArrayBuffer(rigBytes) : null
    // Players 1..3: a list of records (anything else in it is an idle player); a `players` that is not a list is
    // refused and counts as none. SimCore clamps every number in them as it does player 0's.
    let players: Record<string, unknown>[] = []
    if (Array.isArray(data.players)) {
      players = data.players.slice(0, MAX_PLAYERS - 1).map((p: unknown) => (isRecord(p) ? p : {}))
    } else if (data.players !== undefined) {
      refuse('step: players must be a list')
    }
    try {
      const state = core.step({
        dt,
        foot: (isRecord(data.foot) ? data.foot : {}) as never,
        drive: (isRecord(data.drive) ? data.drive : {}) as never,
        players: players.map((p) => ({ foot: (isRecord(p.foot) ? p.foot : {}) as never, drive: (isRecord(p.drive) ? p.drive : {}) as never })),
        cmds: Array.isArray(data.cmds) ? data.cmds : [],
      }, new Float32Array(buffer), craft ? new Float32Array(craft) : null, rigs ? new Float32Array(rigs) : null)
      // The zero-copy bridge, written under its lock before the state is posted: the page may read it the moment
      // the publish count moves, with no message in between. The poses and the frame are the audited buffers above.
      if (bridge && !core.halted) {
        const frame = state.crowdFrame, activity = core.crowdActivity
        bridge.publish(id, state.simTime, state.drivings, (f32, i32, b) => {
          packVehicles(f32, i32, b.vehicles, state.poses, b.counts.vehicles, POSE.stride, POSE.mode)
          packAvatars(f32, i32, b.avatars, state.avatars, b.counts.avatars)
          if (frame) packAgents(f32, i32, b.agents, frame, b.counts.agents, activity)
        })
      }
      // The robot bodies' slots the same way: into the joint buffer under its lock, and then not in the message.
      if (joints && !core.halted) joints.publish(id, state.simTime, state.robots)
      // Anything else the page put in the message (a hazard array, GPU flags, a clock) is never read.
      const transfer: Transferable[] = [buffer]
      if (state.crowdFrame) transfer.push(state.crowdFrame.buffer as ArrayBuffer)
      if (state.craft) transfer.push(state.craft.buffer as ArrayBuffer)
      else if (craft) craftPool.push(craft)
      if (state.rigs) transfer.push(state.rigs.buffer as ArrayBuffer)
      else if (rigs) rigPool.push(rigs)
      post({ t: 'state', id, ...state, robots: joints ? null : state.robots }, transfer)
    } catch (e) {
      // A fault inside this realm leaves the simulation in an unknown state: it is halted like a panic.
      core.halt(`Physics realm fault: ${message(e)}`)
    }
    if (core.halted) panic(core.panic ?? 'halted')
  }
}
