// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the whole physical simulation as one object with a plain-data interface,
 * built to live alone in the physics worker (physics.worker.ts): the Rapier world, the fleet and its
 * Ring-0 Bouncer, the avatars (up to MAX_PLAYERS local players, each a person to the Sanctuary, the Bouncer and
 * the audit; player 0 is the operator), the Sanctuary, the Ring-0 auditor, and the GPU pedestrian crowd that senses
 * for the Bouncer (a CrowdSensor on the worker's own device, crowdSim.ts). One step() takes the page's input
 * as numbers (controls and queued commands, nothing about pedestrians or time) and runs: commands, sensing
 * (every avatar exactly, the crowd's newest readings aged for how stale they are), vetted controls, AI drivers,
 * the fixed substeps (Sanctuary, avatars, wheels), then the audit, synchronously after the last substep and in
 * the same realm (including the crowd's own Ring-0 flags), then the crowd's next step, and only then packs the
 * poses and the pedestrians' render state the page may draw. The ragdoll balance machine runs here as well
 * (ragdollRealm.ts): on the realm's own crowd readout a shove, a kerb trip or a slip near the operator promotes a
 * pedestrian to a Rapier rig whose every shape is a Sanctuary ward and an audit person, handed back on recovery;
 * the rig stream leaves with the poses. Recruitment is decided here too: a request is
 * checked against this realm's own readings of the crowd (earshot, the sidewalk, the skill), the person is asked
 * over through the crowd's summon slots, becomes Active (tethered: following the operator) on arrival, and is released
 * when the operator walks off, drives off or dismisses them. A home's furniture is solid here too: the page sends each
 * room's boxes ('home': the halls by property index, then the city's two sky floors, 7 and 8, at their floors'
 * height), checked against that room's frame (properties.ts checkHomeBoxes); a new piece stays off
 * while anyone on foot stands by it, a piece sent again where it was stays as it was, and every piece is gone from the
 * world for as long as a network room lasts. Nothing it returns is a reference into it. It
 * imports no DOM, no worker API and no GPU code, so the node tests drive it directly with a stand-in sensor.
 * What breaks if it is removed? The worker has nothing to run, and the page has no simulation.
 */
import { CITY, CITY_SIZE, inLot, type Box } from '../01_Initialize_World/city.ts'
import { cityGrid, regionGrid, type FlowGrid } from '../06_Make_Decisions/flowField.ts'
import { workplaces, workplacesAt, type Workplace } from '../01_Initialize_World/interiors.ts'
import { KERNEL } from '../02_Define_The_Rules/civic.ts'
import { auditCraft, panicReason, RING0, Ring0Auditor, type AuditPerson, type AuditVehicle } from '../02_Define_The_Rules/ring0.ts'
import type { KernelStats } from '../05_Observe_Environment/telemetry.ts'
import { CAR, CAR_TUNE_RANGE, type CarTuning } from './car.ts'
import { Physics } from './physics.ts'
import { Avatar } from './player.ts'
import { Sanctuary, type Nudge } from './sanctuary.ts'
import { Fleet, type Person, type Vehicle } from './vehicles.ts'
import { exitPoint, HELD_CARS, type GlassRoom } from './carRig.ts'
import { shops, shopsAt } from '../01_Initialize_World/storefronts.ts'
import { checkHomeBoxes, cityHomes, homeFrames, skyFrames, type HomeFrame } from '../01_Initialize_World/properties.ts'
import { TrackFleet } from './trackFleet.ts'
import { CrowdTravel } from './crowdTravel.ts'
import { isResting } from '../03_Spawn_Agents/crowdRows.ts'
import { RagdollRealm } from './ragdollRealm.ts'
import { JointRealm } from './jointRealm.ts'
import { JOINT_SLOT } from './jointBridge.ts'
import { MAX_ROBOTS } from '../04_Connect_Hardware/jointState.ts'
import { buildTrackNetwork } from '../06_Make_Decisions/tracks.ts'
import { crowdMapProblem, streetCapacity, type StreetGrid } from '../01_Initialize_World/region/streets.ts'
import { windowNetwork } from '../01_Initialize_World/region/transit.ts'
import { AGENTS_RANGE, MAX_CARS, PEDESTRIAN_MAX_SPEED, type CrowdKernel, type CrowdSensor, type Summon } from '../03_Spawn_Agents/crowdSensor.ts'
import {
  ACTIVITY, APPROACH_SECONDS, AUDIBLE_RADIUS, eligible, findRecruit, RALLY_RANGE, RECRUIT_SLOTS, RECRUITING_PLAYER, RELEASE_DISTANCE, skillNamed, skillsOf, whyNot, whyNotRally,
  type Skill,
} from '../03_Spawn_Agents/skills.ts'
import type { Intent } from '../02_Define_The_Rules/laws.ts'
import {
  ENTER_RANGE, footWish, MAX_PLAYERS, RIG_SLOTS, type AvatarState, type CarBodyState, type DriveControls, type FootControls, type PlayerControls, type RecruitView, type SimCommand,
  type SimEvent, type SimInit, type SimMeta, type StepState, type WheelsState,
} from './simProtocol.ts'

/** Longest step accepted, s (a page that skipped frames sends the sum; the physics caps its own substeps). */
const MAX_DT = 0.1
/** Commands applied per step; the rest of a flood is refused. */
const MAX_COMMANDS = 64
/** Doors that wait at most for players on their way somewhere (SimCore #doors): one a player and some to spare. */
const MAX_DOORS = 8
/** How far from player 1's spot a teleport's party may stand, m (engine.ts goHome: along one frontage, a few metres). */
const PARTY_SPREAD = 12
/** A harness may blind person sensing for at most this long, ms. */
const MAX_BLIND_MS = 20_000
/** The largest drift resync ('shift') the realm takes, m: the room's own bound on an honest page's drift on foot (mirror.node.ts MIRROR.drift.foot; mirror.node.test.ts holds them equal). */
export const SHIFT_MAX = 0.25
/** How long the crowd may take to deliver its first reading at boot, ms of the worker actually running (primeElapsed). */
export const CROWD_PRIME_MS = 10_000
/**
 * The most one wait between two looks for the crowd's first reading counts towards CROWD_PRIME_MS, ms. The wait asks for
 * 1 ms; a much longer one is the worker having been suspended (an iPhone switched to another app while the city
 * started, the likeliest thing to do while it starts), not the GPU being slow, and the clock kept running meanwhile.
 */
export const PRIME_GAP_MS = 250

/** Pure. The priming time that counts after one more wait from `last` to `now` (ms): the wait, capped at PRIME_GAP_MS. */
export function primeElapsed(elapsed: number, last: number, now: number): number {
  return elapsed + Math.min(Math.max(0, now - last), PRIME_GAP_MS)
}
/**
 * Beyond this age (s) a crowd reading is not trusted at all: every car is fed a person at the bumper, and every car
 * nobody sits in holds until the sensor answers again (and a car left with its passage keeps it: vehicles.ts
 * PASSAGE_SETTLE outlasts this). Younger readings are shortened continuously (#feedHazards).
 */
export const CROWD_STALE_S = 1.0
/**
 * A summons the crowd has not taken this long after it was sent, s, was not heard: the person had stepped onto a
 * crosswalk or out of earshot in the moment the request crossed the realms. They are let go.
 */
const SUMMON_GRACE_S = 1.0
const ZERO_NUDGE: Nudge = Object.freeze({ dx: 0, dz: 0 })
const TUNING_KEYS = Object.keys(CAR_TUNE_RANGE) as (keyof CarTuning)[]
/** How far past a building lot's edge a spawn inside one is moved, m (onto the sidewalk; #interact exits with 0.4). */
const LOT_PAD = 0.4
/**
 * How far beyond a person's radius a home's new furniture keeps clear of them before it turns solid, m (#tendHomes): a
 * set waits while anyone on foot stands within their radius and this of one of its boxes.
 */
const HOME_CLEAR = 0.05
/** Feet higher than this (m: a sky floor's) hide player 1's own figure in the crowd, which draws it on the ground. */
const ALOFT = 20
const IDLE_FOOT: FootControls = Object.freeze({ x: 0, z: 0, heading: NaN })
const IDLE_DRIVE: DriveControls = Object.freeze({ steer: 0, fwd: 0, back: 0, handbrake: false })

export type SimCoreOptions = Omit<SimInit, 't'>

/** How far a region's containment slab reaches past its bounds, m: its ground tiles reach 100 m past the edge wall. */
const REGION_SLAB_MARGIN = 200

/**
 * Builds the realm's GPU pedestrian sensor (the worker passes crowdSim.ts on its own device; tests pass stand-ins), over
 * the flow field's grid of this world (06_Make_Decisions/flowField.ts: the city's buildings and streets, or a region's
 * walls and the boxes it holds), which the sensor solves routes on, and with the world's indoor workplaces (null for none).
 * `from`: the first crowd kernel to ask the GPU for (SimInit.crowdKernel), undefined for the full one.
 */
export type CrowdFactory = (agents: number, grid: FlowGrid, streets: StreetGrid | null, rooms: readonly Workplace[] | null, from?: CrowdKernel) => Promise<CrowdSensor>

/**
 * The crowd's GPU device was lost between the crowd's build and its first reading: the first dispatch of its kernel
 * (a driver that builds a pipeline lazily fails here, not at the compile). `kernel`: the one that was running.
 * `destroyed`: the device was destroyed on purpose (crowdSim.ts keeps the browser's reason in its words), which is
 * nobody's loss.
 */
export class SensingLostError extends Error {
  readonly kernel: CrowdKernel
  readonly destroyed: boolean
  constructor(kernel: CrowdKernel, lost: string) {
    super(`pedestrian sensing failed to start: ${lost}`)
    this.name = 'SensingLostError'
    this.kernel = kernel
    this.destroyed = /^GPU device lost \(destroyed\)/.test(lost)
  }
}

/** One step's input after the host has checked its shape (every number is still clamped here). */
export interface StepInput {
  dt: number
  foot: FootControls
  drive: DriveControls
  /** Players 1..3 (index k − 1 for player k), shape-checked by the host to records; a missing entry is idle. */
  players?: readonly Partial<PlayerControls>[]
  cmds: readonly unknown[]
}

/** What one player's controls gave the page to feel this step (reported for player 0). */
interface Haptics { trigger: number; limited: boolean; thump: boolean }

/** Someone the operator asked over. */
interface Recruit {
  /** The page's request number, echoed in the answer. */
  id: number
  /** This realm's number for the recruitment (RecruitView.serial): counted here, never reused. */
  serial: number
  agent: number
  skill: Skill
  /** Every skill they have, `skill` first. */
  skills: Skill[]
  /** This realm's clock at the request, and the last crowd step dispatched before it (the next one carries the summons). */
  since: number
  seq: number
  /** When they reached the operator and became Active (-1: still coming, Interviewing). */
  arrivedAt: number
  /** Metres from the operator, and where they stand, in the newest reading. */
  distance: number
  x: number
  z: number
  /** The sidewalk point this (Active) recruit walks to instead of the operator, while a rally is in force. */
  rally: { x: number; z: number } | null
}

const finite = (n: unknown, fallback = 0): number => (typeof n === 'number' && Number.isFinite(n) ? n : fallback)
const clamp = (n: number, lo: number, hi: number): number => (n < lo ? lo : n > hi ? hi : n)
const message = (e: unknown): string => (e instanceof Error ? e.message : String(e))
const now = (): number => (typeof performance === 'undefined' ? Date.now() : performance.now())

/**
 * A spawn inside one of the city's building lots, moved onto the nearest sidewalk (a person cannot start inside a
 * building); anywhere else it is kept as it is. The city only: a surveyed region has no lots.
 */
function offLot(x: number, z: number): { x: number; z: number } {
  if (!inLot(x, z, LOT_PAD)) return { x, z }
  const cx = (Math.floor(x / CITY.pitch) + 0.5) * CITY.pitch, cz = (Math.floor(z / CITY.pitch) + 0.5) * CITY.pitch
  const dx = x - cx, dz = z - cz
  const out = CITY.lotHalf + LOT_PAD + 1
  if (Math.abs(dx) >= Math.abs(dz)) return { x: cx + (dx < 0 ? -out : out), z }
  return { x, z: cz + (dz < 0 ? -out : out) }
}

export class SimCore {
  readonly meta: SimMeta
  readonly #physics: Physics
  readonly #fleet: Fleet
  /** The scheduled craft (train sets, drones, planes, VTOLs) on the city's corridors or a street window's: with tracks on. */
  readonly #craft: TrackFleet | null
  /** Every player's body, index = player: Sanctuary ward k and audit person k. */
  readonly #avatars: readonly Avatar[]
  readonly #sanctuary: Sanctuary
  /** The ragdoll balance machine over the pedestrians near the operator (ragdoll on, in the city, with a crowd), or null. */
  readonly #realm: RagdollRealm | null
  /** The robot bodies of the joint bridge (jointRealm.ts): built, driven and read back here, outside the Ring-0 audit by construction. */
  readonly #robots: JointRealm
  /** The robot bodies' slots as this step left them (jointBridge.ts JOINT_SLOT), copied into the state or the joint buffer. */
  readonly #robotSlots = new Float32Array(MAX_ROBOTS * JOINT_SLOT.words)
  /** Centred on the city, or on a region with a slab that holds it (and a margin). */
  readonly #auditor: Ring0Auditor
  readonly #debug: boolean
  /** The GPU pedestrians and their First-Law sensing (null only in tests without a crowd). */
  readonly #crowd: CrowdSensor | null
  /** Per player: the car they drive, or null on foot. */
  readonly #driving: (Vehicle | null)[]
  /**
   * Every glass room a car can stand in: the indoor workplaces (the city's, or a generated region's: none in a surveyed
   * one) and, in the city, the shops (storefronts.ts). A car left in one puts its driver down indoors (exitPoint).
   */
  readonly #glass: readonly GlassRoom[]
  /** This realm's own clock (the sum of accepted dt): harness time limits never trust the page's clock. */
  #simTime = 0
  #blindUntil = -1
  /** Rain mode (the `matrix` command): the crowd's physics mask keeps the static world alone. */
  #matrixMode = false
  #panic: string | null = null
  #sanctuaryOn = true
  readonly #hazardOverride = new Map<number, number>()
  readonly #hazardAhead: Float32Array
  readonly #hazardBehind: Float32Array
  readonly #noHazards: Float32Array
  #preVel: Float32Array
  readonly #auditVehicles: AuditVehicle[] = []
  /** One audit person per avatar, id = player; then one per rig shape (ragdollRealm.ts PERSON_ID_BASE and up). */
  readonly #auditPeople: AuditPerson[]
  /** Per player: the walking velocity asked for this step, clamped. */
  readonly #wish: { x: number; z: number }[]
  /** Per player: the way their body faces (the page's view heading); player 0's turns that figure in the crowd. */
  readonly #bodyHeading: number[]
  /** Everyone the fleet sees this step (scratch for setPeople): per player, then one per rig. */
  readonly #people: Person[]
  #crowdAgeMs: number | null = null
  /** Number of the last crowd step dispatched; every readback echoes the number of the step it measured. */
  #crowdSeq = 0
  /** Per car: metres driven since boot (|chassis speed| at each substep's start × h), on this realm's clock. */
  readonly #odo: Float64Array
  /** Per crowd step dispatched: when, and every car's odometer then (the reading it returns measured the cars there). */
  readonly #dispatches: { seq: number; time: number; odo: Float64Array }[] = []
  /** Per car: the last crowd step dispatched before the car was moved by a recover (readings up to it describe another street). */
  readonly #movedSeq: Float64Array
  /** Scripted intents this step, per car: vetted after this step's sensing, like the player's own controls. */
  readonly #intents = new Map<number, Intent>()
  readonly #pos = { x: 0, y: 0, z: 0 }
  readonly #vel = { x: 0, y: 0, z: 0 }
  /** Per player: the First-Law hold and the full-brake edge last step (for the thump). */
  readonly #holdWas: boolean[]
  readonly #fullBrakeWas: boolean[]
  #events: SimEvent[] = []
  /** Everyone the operator has asked over (at most RECRUIT_SLOTS), and their summons as the crowd receives them. */
  readonly #recruits: Recruit[] = []
  /** The last recruitment serial given out. */
  #serial = 0
  readonly #summons: Summon[] = []
  #rejected = 0
  #workerMs = 0
  /** Joined to a network room (the `room` command): player 1 is a ghost and car-moving commands are refused. */
  #room = false
  /** Cars player 1 left in this network room, oldest first: the ones the room holds for them (#hold). */
  readonly #held: Vehicle[] = []
  /** Player 1 took a door this step (a network room hears one a step). */
  #doored = false
  /**
   * The whole map's street grid a region's crowd window travels over (SimInit.crowdMap: checked against the street
   * window, streets.ts crowdMapProblem), or null: the city, a surveyed region, or a window that stays where it starts.
   */
  readonly #crowdMap: StreetGrid | null
  /** The crowd's travelling window (crowdTravel.ts): with a crowd map and a crowd whose window can move; else null. */
  readonly #travel: CrowdTravel | null
  /** The people in the world in the newest readback (#about), and the readback it was counted from. */
  #aboutSeq = -1
  #aboutCount = 0
  /**
   * Teleports waiting for the travelling window's move on its way to show (CrowdTravel.inFlight), by player: the
   * newest of each, taken as a step ends once the move shows.
   */
  readonly #waiting = new Map<number, { x: number; z: number; y?: number }>()
  /**
   * Doors asked for (the 'interact' command) by a player whose teleport has not gone yet (held for the crowd's cut, or
   * waiting for its move), by player, in order: opened from the step after they arrive, before that step's commands,
   * so a door asked for after a teleport opens where it took them. A later teleport of theirs drops them: it would take
   * them out of that car again, so they end on foot where it takes them, as without a travelling window. At most
   * MAX_DOORS.
   */
  readonly #doors: number[] = []
  /** The rooms' frames (properties.ts homeFrames, then skyFrames for rooms 7 and 8): the city's nine, a generated region's halls, or none. */
  readonly #homeFrames: readonly (HomeFrame | null)[]
  /** Per home: the solid boxes the page last set (the 'home' command), city boxes, or null for none. */
  readonly #homeSets: (readonly Box[] | null)[]
  /** Per home: the boxes of its set built but still off, waiting for nobody on foot to stand by them (#tendHomes). */
  readonly #homeOff: (readonly Box[])[]

  private constructor(physics: Physics, o: SimCoreOptions, crowd: CrowdSensor | null, rooms: readonly Workplace[]) {
    this.#physics = physics
    this.#crowd = crowd
    // The city's shops are its seed's like its rooms, a generated region's are the lots it was handed (none in a
    // surveyed region); a car driven into one leaves its driver clear of the glass and the fixtures as a workplace does.
    this.#glass = [...rooms, ...(o.region ? (o.streets && o.shops?.length ? shopsAt(o.shops) : []) : shops(o.seed))]
    // The homes' frames the furniture is checked against: the city's from its seed, a generated region's from the lots it
    // was handed (none in a surveyed region), then the city's two sky floors (none in a region). No home is glass: no car
    // fits between a home's planters.
    this.#homeFrames = Object.freeze((o.region ? homeFrames(o.streets && o.homes?.length ? o.homes : []) : homeFrames(cityHomes(o.seed))).concat(skyFrames(o.region ? [] : cityHomes(o.seed))))
    this.#homeSets = this.#homeFrames.map(() => null)
    this.#homeOff = this.#homeFrames.map(() => [])
    this.#debug = o.debug === true
    const r = o.region?.bounds
    this.#auditor = r
      ? new Ring0Auditor({ x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2 }, { extent: Math.max(r.x1 - r.x0, r.z1 - r.z0) / 2 + REGION_SLAB_MARGIN })
      : new Ring0Auditor({ x: CITY_SIZE / 2, z: CITY_SIZE / 2 })
    // The Rapier handles leave the Fleet only for the debug fault-injection commands (dbgVelocity).
    // On tracks, the network is built here from the seed: nothing about the routes crosses from the page. In a region
    // with a street window (streets.ts) the rings are the window's, laid over its own car streets.
    const streets = r ? (o.streets ?? null) : null
    this.#crowdMap = streets ? (o.crowdMap ?? null) : null
    // The window travels with the players over the crowd map, where the crowd can be moved (crowdSim.ts, crowdHost.ts
    // recenter); the boot window is the one the crowd was built in.
    this.#travel = this.#crowdMap && streets && crowd?.recenter ? new CrowdTravel(this.#crowdMap, rooms, streets, crowd.agentCount) : null
    // With a street window the network is the window's own (region/transit.ts windowNetwork): its car rings, then its
    // elevated loop, drone corridors, racetrack (held inside the region) and VTOL routes between the roofs of the craft
    // boxes the page sent; the page builds the same from the same four arguments for the craft view.
    const network = o.tracks === true ? (streets ? windowNetwork(o.seed, streets, o.craftBoxes ?? [], r ?? null) : buildTrackNetwork(o.seed, o.boxes)) : null
    // The parked share of the fleet in kerbside bays (parking.ts): on the city's grid, or a street window's own.
    const bays = network ? { boxes: o.boxes, origin: streets ? { x: streets.originX, z: streets.originZ } : undefined } : null
    this.#fleet = new Fleet(physics, o.cars, o.seed, { exposeRig: this.#debug, network: network ?? undefined, bays })
    // The corridors are laid over the city's grid, or over a region's street window; a surveyed region has no window and
    // so no corridors (its fleet's network is the city's rings, which seat no craft). A lite boot asks for none
    // (SimInit.craft false); the page draws them (craftView.ts).
    this.#craft = network && (streets || !r) && o.craft !== false ? new TrackFleet(network) : null
    // Every player's body, in player order: Sanctuary ward k and audit person k are player k.
    const spawns = [o.spawn, ...(o.spawns ?? [])]
    this.#avatars = Object.freeze(spawns.map((p) => new Avatar(physics, p.x, p.z)))
    this.#sanctuary = new Sanctuary(physics.world)
    for (const a of this.#avatars) this.#sanctuary.register(a.person)
    // The ragdoll realm registers its wards after the avatars (ward k is player k; a rig's come later, by index).
    this.#realm = o.ragdoll === true && !r && crowd ? new RagdollRealm(physics, this.#sanctuary, o.seed, crowd.agentCount) : null
    this.#robots = new JointRealm(physics.world)
    const players = this.#avatars.length
    this.#driving = this.#avatars.map(() => null)
    this.#wish = this.#avatars.map(() => ({ x: 0, z: 0 }))
    this.#bodyHeading = this.#avatars.map(() => 0)
    this.#holdWas = this.#avatars.map(() => false)
    this.#fullBrakeWas = this.#avatars.map(() => false)
    this.#people = this.#avatars.map(() => ({ x: 0, z: 0, present: false }))
    this.#auditPeople = this.#avatars.map((_, k) => ({ id: k, x: 0, y: 0, z: 0, solid: true }))
    const n = this.#fleet.vehicles.length
    this.#hazardAhead = new Float32Array(n).fill(Infinity)
    this.#hazardBehind = new Float32Array(n).fill(Infinity)
    this.#noHazards = new Float32Array(n).fill(Infinity)
    this.#preVel = new Float32Array(2 * n)
    this.#odo = new Float64Array(n)
    this.#movedSeq = new Float64Array(n).fill(-1)
    this.meta = Object.freeze({
      count: n,
      agents: crowd ? crowd.agentCount : 0,
      suv: this.#fleet.vehicles.map((v) => v.suv),
      kind: this.#fleet.vehicles.map((v) => v.kind),
      paint: [...this.#fleet.paint],
      person: { radius: this.#avatars[0].person.radius, halfHeight: this.#avatars[0].person.halfHeight },
      debug: this.#debug,
      craft: this.#craft?.count ?? 0,
      players,
      rigSlots: this.#realm ? RIG_SLOTS : 0,
      rooms: crowd ? rooms.length : 0,
      crowdKernel: crowd ? crowd.kernel ?? 'full' : 'none',
    })
    Object.freeze(this)
  }

  /**
   * Builds the world and, with `makeCrowd`, the GPU crowd, then primes the crowd: its first step is read back
   * before this resolves, so the Bouncer never runs a step without a pedestrian reading.
   */
  static async create(o: SimCoreOptions, makeCrowd: CrowdFactory | null = null): Promise<SimCore> {
    // No car the GPU cannot sense: the fleet is never larger than the hazard slots. Nor larger than a street window's
    // rings can seat (the page sizes it so; this is the realm's own bound).
    let cars = Math.floor(finite(o.cars))
    if (!(cars >= 0 && cars <= MAX_CARS)) throw new Error(`cars must be 0–${MAX_CARS}, got ${o.cars}`)
    if (o.region && o.streets && o.tracks === true) cars = Math.min(cars, streetCapacity(o.streets, Math.floor(finite(o.seed)) >>> 0))
    // The map a region's window travels over must be the window's own map where it stands (the worker checked its shape).
    if (o.region && o.streets && o.crowdMap) {
      const problem = crowdMapProblem(o.crowdMap, o.streets)
      if (problem) throw new Error(problem)
    }
    const [lo, hi] = AGENTS_RANGE
    const agents = Math.floor(finite(o.agents, lo))
    if (makeCrowd && !(agents >= lo && agents <= hi)) throw new Error(`agents must be ${lo}–${hi}, got ${o.agents}`)
    const spawn = { x: finite(o.spawn?.x, CITY_SIZE / 2), z: finite(o.spawn?.z, CITY_SIZE / 2) }
    // Players 1..3: each a finite pair (anything else is refused, like a malformed region), and in the city never
    // inside a building lot.
    const extra = o.spawns ?? []
    if (!Array.isArray(extra) || extra.length > MAX_PLAYERS - 1) throw new Error(`spawns must list at most ${MAX_PLAYERS - 1} players`)
    const spawns = extra.map((p, k) => {
      const x = finite(p?.x, NaN), z = finite(p?.z, NaN)
      if (Number.isNaN(x) || Number.isNaN(z)) throw new Error(`spawns[${k}] must be a finite x, z pair`)
      return o.region ? { x, z } : offLot(x, z)
    })
    const physics = await Physics.create(o.boxes, o.furniture, o.region ?? null)
    // The flow field's grid of this world: the region's walls over its bounds and the boxes it holds (a generated
    // region's rooms), or the city's buildings and streets.
    const grid = o.region ? regionGrid(o.region.bounds, o.region.walls, o.boxes) : cityGrid(o.boxes)
    // The indoor workplaces (interiors.ts): the city's from the seed like its boxes, a generated region's from the lots
    // the page picked (they need its street window); a region without them has none.
    const rooms = o.region
      ? (o.streets && o.workplaces?.length ? workplacesAt(o.workplaces) : null)
      : workplaces(Math.floor(finite(o.seed)) >>> 0)
    const crowd = makeCrowd ? await makeCrowd(agents, grid, o.region ? (o.streets ?? null) : null, rooms, o.crowdKernel) : null
    physics.streamAt(spawn.x, spawn.z)
    for (const p of spawns) physics.streamAt(p.x, p.z)
    const core = new SimCore(physics, { ...o, cars, agents, seed: Math.floor(finite(o.seed)) >>> 0, spawn, spawns }, crowd, rooms ?? [])
    if (crowd) {
      core.#stepCrowd(0)
      // Only the time the worker ran counts: a phone that suspended it while the player looked at another app comes
      // back to the same window, not to a failure.
      let primed = 0
      let last = now()
      while (crowd.readout === null) {
        if (crowd.lost) throw new SensingLostError(crowd.kernel ?? 'full', crowd.lost)
        if (primed > CROWD_PRIME_MS) throw new Error('pedestrian sensing failed to start: no reading from the GPU')
        await new Promise((r) => setTimeout(r, 1))
        const t = now()
        primed = primeElapsed(primed, last, t)
        last = t
      }
    }
    return core
  }

  get halted(): boolean {
    return this.#panic !== null
  }

  get panic(): string | null {
    return this.#panic
  }

  /** The map the crowd's window travels over (SimInit.crowdMap), or null where it stays where it starts. */
  get crowdMap(): StreetGrid | null {
    return this.#crowdMap
  }

  /** The crowd's travelling window (crowdTravel.ts), or null where it stays where it starts. For tests and the console. */
  get travel(): CrowdTravel | null {
    return this.#travel
  }

  /** Every pedestrian's activity code in the newest crowd readout (crowdSensor.ts), or null before one (for the bridge's state words). */
  get crowdActivity(): Uint8Array | null {
    return this.#crowd?.readout?.activity ?? null
  }

  /** A render frame's buffer the page handed back, for the crowd to fill again. */
  recycleCrowd(buffer: unknown): void {
    if (buffer instanceof ArrayBuffer) this.#crowd?.recycle(buffer)
  }

  /** Counts a refused message or command (the host calls this for malformed messages). */
  noteRejected(reason: string): void {
    this.#rejected++
    if (this.#events.length < 16) this.#events.push({ e: 'rejected', reason })
  }

  /** Stops the simulation for good (a panic, or a fault in this realm). The first reason stands. */
  halt(reason: string): void {
    if (this.#panic !== null) return
    this.#panic = reason
    this.#auditor.markPanic(reason)
  }

  /**
   * One frame: commands, sensing, vetted controls, AI, the fixed substeps, the Ring-0 audit, then the packed
   * state. After a panic it changes nothing and reports the frozen state. `craft` is the buffer the scheduled
   * craft are packed into (meta.craft slices; the host sizes it): it is returned filled from a running realm with
   * tracks on, and null otherwise (a halted realm's clock has stopped, and a buffer that halted it never leaves).
   * `rigs` is the buffer the promoted pedestrians' rigs are packed into (meta.rigSlots slices): returned filled from
   * a running realm with the ragdoll on, after the audit has checked every shape, and null otherwise.
   */
  step(input: StepInput, poses: Float32Array, craft: Float32Array | null = null, rigs: Float32Array | null = null): Omit<StepState, 't' | 'id'> {
    const t0 = now()
    let haptics: Haptics = { trigger: 0, limited: false, thump: false }
    let craftOut: Float32Array | null = null
    let rigsOut: Float32Array | null = null
    let robotsOut: Float32Array | null = null
    let wheels: WheelsState | null = null
    // A crowd that can no longer see anyone leaves the Bouncer blind to pedestrians: that is a broken kernel.
    if (this.#panic === null && this.#crowd?.lost) this.halt(`Sensing Failure: pedestrian sensing stopped (${this.#crowd.lost}).`)
    if (this.#panic === null) {
      const dt = clamp(finite(input.dt), 0, MAX_DT)
      this.#simTime += dt
      // One clock for every signal in the city: the cars', the crowd's, and the lights the page draws (from simTime).
      const signalTime = this.#simTime
      const cmds = input.cmds
      this.#doored = false
      // Doors asked for on the way somewhere, once there (a player still on the way keeps theirs waiting).
      if (this.#doors.length > 0) {
        for (const k of this.#doors.splice(0)) {
          try {
            this.#command({ c: 'interact', player: k })
          } catch (e) {
            this.noteRejected(message(e))
          }
        }
      }
      for (let i = 0; i < cmds.length; i++) {
        if (i >= MAX_COMMANDS) { this.noteRejected(`command flood: ${cmds.length - MAX_COMMANDS} dropped`); break }
        try {
          this.#command(cmds[i])
        } catch (e) {
          this.noteRejected(message(e))
        }
      }
      // A home's furniture turns solid once nobody on foot stands in it, before this step's substeps; never in a room.
      if (!this.#room) this.#tendHomes()
      // The robot bodies take this step's setpoints (or go on holding) before the substeps drive them.
      this.#robots.tend(this.#simTime)
      const fleet = this.#fleet, avatars = this.#avatars, driving = this.#driving

      // Everyone the First Law protects, as the fleet will see them this step: every avatar on foot, exactly.
      const blind = this.#simTime < this.#blindUntil
      const people = this.#people
      for (let k = 0; k < avatars.length; k++) {
        people[k].x = avatars[k].x
        people[k].z = avatars[k].z
        people[k].present = driving[k] === null && !blind
      }
      // And every promoted pedestrian's rig (its pelvis), exactly, as long as it stands.
      people.length = this.#realm ? this.#realm.peopleInto(people, avatars.length, !blind) : avatars.length
      fleet.setPeople(people)
      if (blind) fleet.setPersonHazards(this.#noHazards, this.#noHazards)
      else this.#feedHazards()
      // Scripted intents are ruled on this step's sensing (as the players' controls below are), never on the
      // previous step's: a setMode or interact later in the same batch still wins.
      for (const [i, cmd] of this.#intents) {
        const v = fleet.vehicles[i]
        if (!driving.includes(v) && v.mode === 'player') fleet.drive(v, cmd, false)
      }
      this.#intents.clear()

      // Player 0's controls are foot and drive; players 1..3 ride in `players` (a missing entry is idle). The
      // haptics reported are player 0's.
      haptics = this.#control(0, input.foot, input.drive, dt)
      const extra = input.players
      for (let k = 1; k < avatars.length; k++) {
        const c = extra?.[k - 1]
        this.#control(k, c?.foot ?? IDLE_FOOT, c?.drive ?? IDLE_DRIVE, dt)
      }

      fleet.think(dt, signalTime)
      // What player 0's car runs this step's substeps with (the bouncer has vetted it, think() has re-vetted a stale one).
      const v0 = driving[0]
      wheels = v0 ? { throttle: v0.lastCommand.throttle, brake: v0.lastCommand.brake, steer: v0.lastCommand.steer, handbrake: v0.handbrake } : null
      // The ragdoll realm reads this realm's own crowd readout: a shove, a kerb trip or a slip near the operator (on
      // foot or at the wheel) is offered to the pool; the next substep builds the rig. Never a vehicle.
      if (this.#realm) {
        const v = driving[0]
        const op = v !== null ? fleet.position(v, this.#pos) : { x: avatars[0].x, z: avatars[0].z }
        this.#realm.observe(this.#crowd?.readout ?? null, op.x, op.z, fleet.footprints())
      }
      // Pre-step velocities for the audit's IMPACT test (a contact resolves inside the step it happens in).
      this.#capturePreStep()
      // A region streams its walls around every player (the car driven, or the avatar): built before this step solves.
      for (let k = 0; k < avatars.length; k++) {
        const v = driving[k]
        if (v !== null) {
          const p = fleet.position(v, this.#pos)
          this.#physics.streamAt(p.x, p.z)
        } else {
          this.#physics.streamAt(avatars[k].x, avatars[k].z)
        }
      }
      const wish = this.#wish
      this.#physics.step(dt, (h) => {
        // The rigs first: the pool steps, rigs are removed and built, so the guard sweeps every shape as it now is.
        this.#realm?.tend(h)
        // Sanctuary next: a person a vehicle is about to reach becomes a sensor before this step solves. Its nudges
        // are index-aligned with the wards, registered in player order, then the rigs' shapes.
        const nudges = this.#sanctuaryOn ? this.#sanctuary.guard(fleet.footprints(), h) : null
        for (let k = 0; k < avatars.length; k++) {
          if (driving[k] !== null) continue
          const n = nudges?.[k] ?? ZERO_NUDGE
          avatars[k].nudge(n.dx, n.dz)
          avatars[k].move(wish[k].x, wish[k].z, h)
        }
        // The rigs' gains, shields and nudges, then their powered joints.
        this.#realm?.drive(h, nudges)
        fleet.updateControllers(h)
        // The robot bodies' servos (never a throw: a body gone wrong leaves the pool and is counted below).
        this.#robots.drive(h, this.#simTime)
        // The odometer: how far each car can have driven since any crowd reading (the speed at the substep's
        // start never undercounts a braking car).
        for (let i = 0; i < this.#odo.length; i++) this.#odo[i] += Math.abs(fleet.speed(fleet.vehicles[i])) * h
      })
      // The scheduled craft where this realm's clock has them: packed before the audit, which reads the buffer.
      if (this.#craft && craft) craftOut = this.#craft.writePoses(this.#simTime, craft)
      // RING-0 AUDIT SITE: in this realm, synchronously after the last substep, before any state leaves it.
      this.#ring0Audit(this.#crowd ? this.#crowd.takeFlags() : 0, craftOut)
      // The crowd steps on this step's outcome: the cars where they now are, the avatar, this clock, the summons.
      if (this.#panic === null) {
        this.#tendRecruits()
        this.#stepCrowd(dt)
        // The rigs as the audit checked them: packed only now, from a realm still running.
        if (this.#realm && rigs) rigsOut = this.#realm.write(rigs)
        // The robot bodies' joints and poses, in their slots; a body that left the pool on its own is a counted rejection.
        for (const why of this.#robots.takeLost()) this.noteRejected(why)
        if (this.#robots.count > 0) robotsOut = this.#robotSlots.subarray(0, this.#robots.write(this.#robotSlots) * JOINT_SLOT.words)
      }
    }
    // A teleport held for the crowd's cut lands in the step whose frame first shows the people round it; one waiting for
    // the window's move on its way, in the step whose frame first shows that move.
    if (this.#panic === null && this.#travel) {
      const landing = this.#travel.land(this.#crowd, this.#simTime, this.#crowdSeq)
      if (landing) {
        this.#goTo(0, landing)
        landing.party?.forEach((p, j) => this.#goTo(j + 1, p))
      }
      if (this.#waiting.size > 0 && !this.#travel.inFlight(this.#crowd)) {
        for (const [k, to] of this.#waiting) this.#goTo(k, to)
        this.#waiting.clear()
      }
    }
    this.#fleet.writePoses(poses)
    const ms = now() - t0
    this.#workerMs = this.#workerMs === 0 ? ms : this.#workerMs * 0.9 + ms * 0.1
    const events = this.#events
    this.#events = []
    const st = this.#physics.stats
    const avatars = this.#avatars.map((_, k) => this.#avatarState(k))
    const drivings = this.#driving.map((v) => (v ? v.index : -1))
    return {
      simTime: this.#simTime,
      poses,
      avatar: avatars[0],
      driving: drivings[0],
      wheels,
      avatars,
      drivings,
      kernel: this.#kernelStats(),
      physics: { stepMs: st.stepMs, steps: st.steps, bodies: st.bodies, colliders: st.colliders, ccd: st.ccd, workerMs: this.#workerMs },
      tuning: { ...this.#fleet.tuning },
      haptics,
      crowd: {
        stats: { ...(this.#crowd?.readout?.stats ?? { nudges: 0, waiting: 0, crossing: 0, retreating: 0, working: 0 }) },
        ageMs: this.#crowdAgeMs,
        lagMs: (this.#crowd as { lagMs?: number } | null)?.lagMs ?? 0,
        ...(this.#travel && { about: this.#about() }),
      },
      // A frame ships only from a realm that is still running: its flags were audited in this very step (they
      // arrive with it), so a frame whose flags halted the realm never leaves it.
      crowdFrame: this.#crowd && this.#panic === null ? this.#crowd.takeFrame() : null,
      craft: this.#panic === null ? craftOut : null,
      rigs: this.#panic === null ? rigsOut : null,
      robots: this.#panic === null ? robotsOut : null,
      recruits: this.#recruits.map((r): RecruitView => ({
        agent: r.agent, serial: r.serial, skill: r.skill, state: r.arrivedAt >= 0 ? 'Active' : 'Interviewing', arrived: r.arrivedAt >= 0,
        skills: [...r.skills], distance: r.distance, x: r.x, z: r.z,
        seconds: this.#simTime - r.since,
        ...(r.rally ? { rally: { x: r.rally.x, z: r.rally.z } } : {}),
      })),
      events,
      rejected: this.#rejected,
      blind: this.#simTime < this.#blindUntil,
    }
  }

  /**
   * Player k's controls this step: on foot the desired walking velocity, never faster than a run, and the way their
   * body faces; in a car the wheel and pedals, clamped, L2-limited and vetted by the Bouncer. Returns what the
   * trigger should feel (the brake the wheels received, the limiter, a First-Law or full-brake edge).
   */
  #control(k: number, foot: FootControls | undefined, drive: DriveControls | undefined, dt: number): Haptics {
    const fleet = this.#fleet
    const v = this.#driving[k]
    let trigger = 0, limited = false, thump = false
    if (v === null) {
      // On foot: the desired walking velocity, never faster than a run (footWish: the mirror clamps the same way).
      const w = footWish(finite(foot?.x), finite(foot?.z))
      const wish = this.#wish[k]
      wish.x = w.x
      wish.z = w.z
      // Wrapped in f64 so the crowd's f32 uniform always holds a small angle: 1e39 is finite here and
      // Infinity there, and would turn the player's figure (and, through the grid, its neighbours) into NaN.
      const h = finite(foot?.heading, NaN)
      if (!Number.isNaN(h)) this.#bodyHeading[k] = Math.atan2(Math.sin(h), Math.cos(h))
      this.#holdWas[k] = false
      this.#fullBrakeWas[k] = false
    } else {
      const d = drive
      const steerIn = clamp(finite(d?.steer), -1, 1)
      const fwd = clamp(finite(d?.fwd), 0, 1), back = clamp(finite(d?.back), 0, 1)
      const speed = fleet.speed(v)
      const aim = steerIn * CAR.maxSteer * (1 - Math.min(0.6, Math.abs(speed) / 28))
      v.steer += (aim - v.steer) * Math.min(1, dt * 5)
      let throttle = 0, brake = 0
      if (fwd > 0) {
        if (speed < -0.5) brake = KERNEL.maxBrake * fwd
        else throttle = fwd
      }
      if (back > 0) {
        if (speed > 0.5) brake = Math.max(brake, KERNEL.maxBrake * back)
        else throttle = -0.55 * back
      }
      // Ring-0 L2 on the input, before the step: no drive further along the direction of travel within 0.5 m/s
      // of the cap, so the audit's post-step clamp stays a backstop that never has to act on a player's car.
      const asked = throttle
      if (speed >= RING0.maxVelocity - 0.5) throttle = Math.min(throttle, 0)
      else if (speed <= -(RING0.maxVelocity - 0.5)) throttle = Math.max(throttle, 0)
      limited = throttle !== asked
      // The bouncer vets the driver's intent; what reaches the wheels is what the trigger should feel. A person is
      // seated at this wheel, so the car passes through people instead of being held for them (laws.ts, source
      // 'seated'), for as long as the Sanctuary stands: with it switched off (a debug command) nothing would shield a
      // person from the car, and the First Law holds it like any other.
      fleet.drive(v, { throttle, brake, steer: v.steer }, d?.handbrake === true, this.#sanctuaryOn)
      trigger = Math.min(1, v.lastCommand.brake / KERNEL.maxBrake)
      // A thump when the First Law takes the car (only with the Sanctuary off: a seated car is otherwise not held), or
      // when the driver stands on the brake.
      const hold = fleet.bouncer.holding(v.index)
      const fullBrake = brake >= KERNEL.maxBrake && speed > 0.5
      thump = (hold && !this.#holdWas[k]) || (fullBrake && !this.#fullBrakeWas[k])
      this.#holdWas[k] = hold
      this.#fullBrakeWas[k] = fullBrake
    }
    return { trigger, limited, thump }
  }

  #avatarState(k: number): AvatarState {
    const a = this.#avatars[k], p = a.person
    const t = a.body.translation(this.#pos)
    return {
      x: t.x, y: t.y, z: t.z, feetY: t.y - p.halfHeight - p.radius, speed: this.#driving[k] ? 0 : a.speed,
      enabled: a.collider.isEnabled(), sensor: this.#sanctuary.isSensor(k),
    }
  }

  #kernelStats(): KernelStats {
    const counts = this.#fleet.bouncer.counts
    return {
      law1: counts[1], law2: counts[2], law3: counts[3],
      sensorFlips: this.#sanctuary.flips, shielded: this.#sanctuary.shielded(), last: this.#fleet.bouncer.last,
      audit: { ...this.#auditor.stats },
    }
  }

  #car(i: unknown): Vehicle {
    const v = typeof i === 'number' && Number.isInteger(i) ? this.#fleet.vehicles[i] : undefined
    if (!v) throw new Error(`no vehicle ${String(i)} (0–${this.#fleet.vehicles.length - 1})`)
    return v
  }

  #notDriven(v: Vehicle): Vehicle {
    if (this.#driving.includes(v)) throw new Error('that car is being driven')
    return v
  }

  /**
   * Never drop a car onto a person (audit invariant 8): a car put down at (tx, tz) must clear every avatar on foot by a
   * car's half-length and a margin, or the command is refused. Players inside cars are not on foot.
   */
  #clearOfPeople(what: string, tx: number, tz: number): void {
    for (let k = 0; k < this.#avatars.length; k++) {
      const a = this.#avatars[k]
      if (this.#driving[k] === null && Math.hypot(tx - a.x, tz - a.z) < CAR.halfLength + a.person.radius + 0.5) {
        throw new Error(`${what}: a person is standing there`)
      }
    }
  }

  /** A command's player: absent is player 0; anything but an index into the avatars is malformed. */
  #player(u: unknown): number {
    if (u === undefined) return 0
    if (typeof u !== 'number' || !Number.isInteger(u) || u < 0 || u >= this.#avatars.length) {
      throw new Error(`player must be 0–${this.#avatars.length - 1}, got ${String(u)}`)
    }
    return u
  }

  /** Recruitment is player 1's alone (skills.ts RECRUITING_PLAYER): a command that names another player is refused. */
  #recruiter(cmd: SimCommand): void {
    const p = (cmd as { player?: unknown }).player
    if (p !== undefined && this.#player(p) !== RECRUITING_PLAYER) throw new Error(`${cmd.c}: only player 1 recruits`)
  }

  #debugOnly(c: string): void {
    if (!this.#debug) throw new Error(`${c}: fault injection is refused outside ?debug`)
  }

  /** A command that would move a car behind a network room's back is refused while the page is joined to one. */
  #notInRoom(c: string): void {
    if (this.#room) throw new Error(`${c}: refused in a network room (its authority replays your physics)`)
  }

  /** True while joined to a network room (the `room` command). */
  get room(): boolean {
    return this.#room
  }

  /**
   * Turns on every home's boxes that are still off once nobody on foot stands by them: no capsule within its radius and
   * HOME_CLEAR of one of them across, with the heights overlapping. A piece put down where a player stands turns solid
   * only once they have stepped off it, so nobody is ever caught inside one; the pieces already on are not waited on
   * (nobody stands inside a solid piece) and stay on throughout. A collider switched on meets the avatars' moves from the
   * world's next step on (the step builds the tree the moves search), one substep later.
   */
  #tendHomes(): void {
    for (let i = 0; i < this.#homeOff.length; i++) {
      const off = this.#homeOff[i]
      if (off.length === 0 || this.#standsIn(off)) continue
      this.#physics.enableHome(i, true)
      this.#homeOff[i] = []
    }
  }

  /** Whether any avatar on foot stands in one of `boxes` or within its radius and HOME_CLEAR of it, the heights overlapping. */
  #standsIn(boxes: readonly Box[]): boolean {
    for (let k = 0; k < this.#avatars.length; k++) {
      if (this.#driving[k] !== null) continue
      const a = this.#avatars[k], p = a.person
      const t = a.body.translation(this.#pos)
      const grow = p.radius + HOME_CLEAR, lo = t.y - p.halfHeight - p.radius, hi = t.y + p.halfHeight + p.radius
      for (const [x0, y0, z0, x1, y1, z1] of boxes) {
        if (t.x > x0 - grow && t.x < x1 + grow && t.z > z0 - grow && t.z < z1 + grow && lo < y1 && hi > y0) return true
      }
    }
    return false
  }

  /** One page command. Anything malformed throws; step() counts it as refused and goes on. */
  #command(raw: unknown): void {
    if (typeof raw !== 'object' || raw === null || typeof (raw as { c?: unknown }).c !== 'string') throw new Error('malformed command')
    const cmd = raw as SimCommand
    const fleet = this.#fleet
    switch (cmd.c) {
      case 'interact': {
        const k = this.#player(cmd.player)
        // A network room hears one door a step from player 1: each input of the room's carries one. Its authority
        // replays player 1 alone, so the other local players keep off its cars (it holds the ones player 1 left).
        if (this.#room && k !== 0) throw new Error('interact: in a network room only player 1 opens a car door')
        if (this.#room) {
          if (this.#doored) throw new Error('interact: one door a step in a network room')
          this.#doored = true
        }
        // On the way somewhere: the door is the one where they arrive.
        if (this.#onTheWay(k)) {
          if (this.#doors.length >= MAX_DOORS) throw new Error(`interact: ${MAX_DOORS} doors already wait for a teleport to go`)
          this.#doors.push(k)
          return
        }
        this.#interact(k)
        return
      }
      case 'room': {
        const on = cmd.on === true
        this.#room = on
        this.#avatars[0].setGhost(on)
        this.#sanctuary.ghost(0, on)
        // The authored car: the room's authority replays it with the authored tuning.
        if (on) for (const key of TUNING_KEYS) fleet.setTuning(key, 1)
        // A new session's room holds no car for player 1: every car left parked before it (in a session before, or
        // out of one) goes back to where the room expects a car it does not hold: a bay car to its bay, any other to
        // its ring's traffic. The other local players get out first (their doors are refused in the room), so their
        // cars go back too.
        if (on) {
          for (let k = 1; k < this.#driving.length; k++) if (this.#driving[k]) this.#interact(k, true)
          for (const v of fleet.vehicles) {
            if (this.#driving.includes(v)) continue
            if (v.bay) fleet.rebay(v)
            else if (v.mode === 'parked') fleet.release(v)
          }
          this.#held.length = 0
        }
        // The room's authority knows only the city's own boxes, so every home's furniture leaves the world while the
        // room lasts: its body is removed, which the very next substep's moves already see (a collider switched off
        // would still stop player 1 until the world's next step, where the room's mirror never had it). Each set is
        // kept, built again off on leaving, and comes back on (#tendHomes) once nobody stands by it. Leaving when not
        // in a room keeps every piece as it is.
        for (let i = 0; i < this.#homeSets.length; i++) {
          const set = this.#homeSets[i]
          if (set !== null) this.#homeOff[i] = this.#physics.setHome(i, on ? [] : set)
        }
        return
      }
      case 'home': {
        this.#notInRoom(cmd.c)
        const index = cmd.index
        const frame = typeof index === 'number' && Number.isInteger(index) ? this.#homeFrames[index] : undefined
        if (!frame) throw new Error(`home: no home ${String(index)} in this world`)
        const boxes = checkHomeBoxes(frame, cmd.boxes)
        // The new set replaces the old one: a piece sent again where it was stays as it was (on stays on), and each new
        // piece is built off and waits for nobody to stand by it (#tendHomes, after the commands).
        this.#homeOff[index] = this.#physics.setHome(index, boxes)
        this.#homeSets[index] = boxes.length > 0 ? boxes : null
        return
      }
      case 'netCar': {
        if (!this.#room) throw new Error('netCar: only a network room corrects a car')
        const v = this.#car(cmd.i)
        const st = cmd.state as unknown as Record<string, unknown>
        const keys = ['x', 'y', 'z', 'qx', 'qy', 'qz', 'qw', 'vx', 'vy', 'vz', 'wx', 'wy', 'wz'] as const
        if (typeof st !== 'object' || st === null || !keys.every((k) => Number.isFinite(st[k]))) throw new Error('netCar: state must be 13 finite numbers')
        const cur = this.#driving[0]
        if (cur === v) {
          fleet.rebuild(v, cmd.state)
          return
        }
        // Out of another car first (stopped where it is), then into this one, in the room's state.
        if (cur) this.#interact(0, true)
        this.#seat(0, v, true, cmd.state)
        return
      }
      case 'robotSpawn': {
        this.#robots.spawn(cmd.id, cmd.manifest, finite(cmd.x, NaN), finite(cmd.y, NaN), finite(cmd.z, NaN), finite(cmd.heading, NaN))
        return
      }
      case 'robotRemove': {
        this.#robots.remove(cmd.id)
        return
      }
      case 'robotTargets': {
        this.#robots.targets(cmd.id, cmd.seq, cmd.q, cmd.qd, cmd.tau, this.#simTime)
        return
      }
      case 'robotMode': {
        this.#robots.mode(cmd.id, cmd.mode, cmd.tauMs, cmd.delaySteps, cmd.shaping, cmd.friction)
        return
      }
      case 'reset': {
        this.#notInRoom(cmd.c)
        // The player's car (player 0's by default), righted where it stands: never put down beside a player on foot
        // (the driver is inside).
        const v = this.#driving[this.#player(cmd.player)]
        if (!v) return
        const at = fleet.position(v, this.#pos)
        this.#clearOfPeople('reset', at.x, at.z)
        fleet.recover(v)
        return
      }
      case 'teleport': {
        const k = this.#player(cmd.player)
        const x = finite(cmd.x, NaN), z = finite(cmd.z, NaN)
        if (Number.isNaN(x) || Number.isNaN(z)) throw new Error('teleport: x and z must be finite')
        const y = cmd.y === undefined ? undefined : finite(cmd.y, NaN)
        if (Number.isNaN(y)) throw new Error('teleport: y must be finite')
        // On a shared screen, player 1's teleport may name every other player's spot (`party`, players 2, 3, 4 in
        // order: engine.ts goHome's Visit takes everyone together); one that does takes them all.
        const party = cmd.party === undefined ? undefined : this.#party(k, cmd.party, x, z)
        // A lone player taken past where the crowd's window can follow (or a shared screen's players taken together):
        // the people they were with stay (let go), and the teleport waits for the crowd to be set down round the
        // destination (crowdTravel.ts, landed as the step ends). Within its reach it goes at once, unless the window's
        // last move is still on its way: then it waits for that to show (a step or two), so nobody that move sets down
        // comes into view after the player arrives. One player of several taken alone is never held for a cut (the
        // others would see it), only for a move on its way.
        const to = { x, z, ...(y !== undefined && { y }), ...(party && { party }) }
        const travels = k === 0 && (this.#avatars.length === 1 || party !== undefined)
        // A player a shared screen's teleport holds goes where it takes them all: one of theirs alone would be lost at
        // the landing, or (waiting for the cut on its way) take them back to streets it empties, in the state showing it.
        if (!travels && this.#heldForCut(k)) throw new Error(`teleport: player ${k + 1} is on the way somewhere with the others: teleport them once they arrive`)
        // Doors asked for on the way to an earlier spot: this teleport would take them out of the car again.
        this.#dropDoors(party ? 0 : k, party ? party.length : k)
        if (travels && this.#travel?.teleport(to, this.#simTime, this.#crowdSeq) === 'held') {
          this.#waiting.clear()
          for (const rec of [...this.#recruits]) this.#release(rec, 'the operator went elsewhere')
          return
        }
        const goes: [number, { x: number; z: number; y?: number }][] = [[k, { x, z, ...(y !== undefined && { y }) }], ...(party ?? []).map((p, j): [number, { x: number; z: number }] => [j + 1, p])]
        const wait = this.#travel?.inFlight(this.#crowd) === true
        for (const [j, spot] of goes) {
          if (wait) {
            this.#waiting.set(j, spot)
            continue
          }
          this.#waiting.delete(j)
          this.#goTo(j, spot)
        }
        return
      }
      case 'shift': {
        if (!this.#room) throw new Error('shift: only a network room resyncs the player')
        const dx = finite(cmd.dx, NaN), dy = finite(cmd.dy, NaN), dz = finite(cmd.dz, NaN)
        if ([dx, dy, dz].some(Number.isNaN)) throw new Error('shift: dx, dy and dz must be finite')
        // A drift is sub-millimetre (MIRROR.drift.foot bounds it); anything larger is not a drift.
        if (Math.hypot(dx, dy, dz) > SHIFT_MAX) throw new Error(`shift: more than ${SHIFT_MAX} m is a correction, not a drift`)
        // At the wheel the room corrects the car itself (netCar); a resync for the walk the page has left is moot.
        if (this.#driving[0]) return
        this.#avatars[0].shift(dx, dy, dz)
        return
      }
      case 'setMode': {
        this.#notInRoom(cmd.c)
        const v = this.#notDriven(this.#car(cmd.i))
        if (cmd.mode !== 'ai' && cmd.mode !== 'parked') throw new Error(`setMode: mode must be 'ai' or 'parked'`)
        v.mode = cmd.mode
        return
      }
      case 'recover': {
        this.#notInRoom(cmd.c)
        const v = this.#car(cmd.i)
        const opt = (n: unknown): number | undefined => (n === undefined ? undefined : finite(n, NaN))
        const x = opt(cmd.x), z = opt(cmd.z), heading = opt(cmd.heading)
        if ([x, z, heading].some((n) => Number.isNaN(n))) throw new Error('recover: x, z and heading must be finite')
        const at = fleet.position(v, this.#pos)
        // A driver is taken past the crowd's travelling window by a teleport, which sets the crowd down round them out
        // of their sight; their car put back there would leave them in streets nobody walks (crowdTravel.ts). Put back
        // while the window's move is on its way, it would show them people that move sets down out of where they were;
        // while their own teleport has not gone, it would stand where the window is not yet (and they leave it there).
        const driver = this.#travel ? this.#driving.indexOf(v) : -1
        if (driver >= 0) {
          if (this.#onTheWay(driver)) throw new Error(`recover: car ${v.index}'s driver is on the way somewhere (put it back once they arrive)`)
          if ((x !== undefined || z !== undefined) && this.#travel!.inFlight(this.#crowd)) {
            throw new Error(`recover: the crowd's window is on its way round car ${v.index}'s driver (put it back once it shows, a step or two)`)
          }
          if (this.#travel!.isJump(x ?? at.x, z ?? at.z)) {
            throw new Error(`recover: car ${v.index} has a driver, who would be taken past the crowd's window with it (teleport them instead)`)
          }
        }
        this.#clearOfPeople('recover', x ?? at.x, z ?? at.z)
        fleet.recover(v, x, z, heading)
        // Moved: every reading dispatched so far measured it somewhere else. It holds until one taken here lands.
        if (x !== undefined || z !== undefined || heading !== undefined) this.#movedSeq[v.index] = this.#crowdSeq
        return
      }
      case 'intent': {
        this.#notInRoom(cmd.c)
        const v = this.#notDriven(this.#car(cmd.i))
        // A scripted intent takes a parked car, as a player does; a car with a driver is not taken from them.
        if (v.mode === 'ai') throw new Error(`intent: car ${v.index} has a driver (park it first: setMode parked)`)
        v.mode = 'player'
        // A scripted intent is a player-style command: same Bouncer, same envelope, same latch. Nobody sits in a scripted
        // car, so it stops for people (only the operator's own controls pass through them). It is ruled after this
        // step's sensing (step()), so never on a reading one step staler than the player's own controls.
        this.#intents.set(v.index, { throttle: finite(cmd.throttle), brake: finite(cmd.brake), steer: finite(cmd.steer) })
        return
      }
      case 'tune': {
        this.#notInRoom(cmd.c)
        if (!TUNING_KEYS.includes(cmd.key)) throw new Error(`tune: unknown key '${String(cmd.key)}'`)
        fleet.setTuning(cmd.key, finite(cmd.value, NaN))
        return
      }
      case 'matrix': {
        this.#matrixMode = cmd.on === true
        return
      }
      case 'blind': {
        // Blinding person sensing weakens the kernel on purpose (a harness proving the Sanctuary alone): only a
        // ?debug worker grants it, never a production one, whoever asks. Turning it off is always allowed.
        if (cmd.on !== true) { this.#blindUntil = -1; return }
        this.#debugOnly('blind')
        const ttl = clamp(finite(cmd.ttlMs, 5000), 0, MAX_BLIND_MS)
        this.#blindUntil = this.#simTime + ttl / 1000
        return
      }
      case 'recruit': this.#recruiter(cmd); this.#recruit(cmd); return
      case 'rally': this.#recruiter(cmd); this.#rally(cmd); return
      case 'dismiss': {
        this.#recruiter(cmd)
        if (cmd.agent !== undefined && !Number.isInteger(cmd.agent)) throw new Error('dismiss: agent must be a pedestrian index')
        for (const r of [...this.#recruits]) if (cmd.agent === undefined || r.agent === cmd.agent) this.#release(r, 'dismissed')
        return
      }
      case 'dbgVelocity': {
        this.#debugOnly(cmd.c)
        this.#notInRoom(cmd.c)
        const v = this.#car(cmd.i)
        fleet.rig(v).body.setLinvel({ x: finite(cmd.x), y: finite(cmd.y), z: finite(cmd.z) }, true)
        return
      }
      case 'dbgMode': {
        this.#debugOnly(cmd.c)
        this.#notInRoom(cmd.c)
        const v = this.#notDriven(this.#car(cmd.i))
        if (cmd.mode !== 'ai' && cmd.mode !== 'player' && cmd.mode !== 'parked') throw new Error('dbgMode: unknown mode')
        v.mode = cmd.mode
        return
      }
      case 'dbgSanctuary': {
        this.#debugOnly(cmd.c)
        this.#sanctuaryOn = cmd.on === true
        return
      }
      case 'dbgHazard': {
        this.#debugOnly(cmd.c)
        this.#notInRoom(cmd.c)
        const v = this.#car(cmd.i)
        if (cmd.ahead === null) this.#hazardOverride.delete(v.index)
        else this.#hazardOverride.set(v.index, Math.max(0, finite(cmd.ahead, Infinity)))
        return
      }
      default:
        throw new Error(`unknown command '${String((cmd as { c: unknown }).c)}'`)
    }
  }

  /**
   * A recruitment request, decided on this realm's own readings. The skill must be one the city knows (anything else
   * is malformed and refused like any bad command). The answer is a 'recruit' event either way: nobody while the
   * operator drives or stands in the road, or while RECRUIT_SLOTS people are already over; otherwise the page's pick
   * if it still qualifies here (within earshot, on the sidewalk, with a sidewalk path to the operator, the skill,
   * not already asked), else the nearest person who does, else nobody.
   */
  #recruit(cmd: Extract<SimCommand, { c: 'recruit' }>): void {
    const skill = typeof cmd.skill === 'string' ? skillNamed(cmd.skill) : null
    if (skill === null) throw new Error(`recruit: unknown skill '${String(cmd.skill)}'`)
    const id = finite(cmd.id)
    const refuse = (reason: string): void => { this.#events.push({ e: 'recruit', id, ok: false, skill, reason }) }
    const r = this.#crowd?.readout ?? null
    if (r === null) return refuse('nobody can hear you: the crowd is not running')
    if (this.#travel?.landing) return refuse('you are on your way somewhere: ask once you arrive')
    const operator = this.#driving[0] ? null : { x: this.#avatars[0].x, z: this.#avatars[0].z }
    const why = whyNot(operator)
    if (why !== null || operator === null) return refuse(why ?? 'recruiting works on foot')
    if (this.#recruits.length >= RECRUIT_SLOTS) return refuse(`the swarm is full (${RECRUIT_SLOTS} people): dismiss someone first`)
    const busy = (agent: number): boolean => this.#recruits.some((x) => x.agent === agent)
    let pick: { agent: number; distance: number } | null = null
    if (typeof cmd.agent === 'number' && !busy(cmd.agent)) {
      const d = eligible(r.xz, cmd.agent, operator, skill)
      if (d >= 0) pick = { agent: cmd.agent, distance: d }
    }
    pick ??= findRecruit(r.xz, operator, skill, busy)
    if (pick === null) return refuse(`nobody within ${AUDIBLE_RADIUS} m on this side of the street knows ${skill}`)
    this.#recruits.push({
      id, serial: ++this.#serial, agent: pick.agent, skill, skills: [skill, ...skillsOf(pick.agent).filter((s) => s !== skill)], since: this.#simTime, seq: this.#crowdSeq, arrivedAt: -1, distance: pick.distance,
      x: r.xz[2 * pick.agent], z: r.xz[2 * pick.agent + 1], rally: null,
    })
    this.#events.push({ e: 'recruit', id, ok: true, agent: pick.agent, skill, distance: pick.distance })
  }

  /**
   * A rally request, decided on this realm's own readings: Active recruit `agent` is asked to walk to the sidewalk
   * point (x, z) instead of to the operator. A malformed one (no pedestrian number, a non-finite point) is refused like
   * any bad command; otherwise the answer is a 'rally' event: no while the operator drives, for someone not over or
   * still walking over (only an Active recruit is sent anywhere), for a point in the road, farther than RALLY_RANGE
   * from the operator, or with no sidewalk path from where the recruit stands (skills.ts whyNotRally); yes otherwise,
   * and the next crowd step's summons points them at it. Nothing here promotes, demotes, places or releases anyone.
   */
  #rally(cmd: Extract<SimCommand, { c: 'rally' }>): void {
    if (!Number.isInteger(cmd.agent)) throw new Error('rally: agent must be a pedestrian index')
    const x = finite(cmd.x, NaN), z = finite(cmd.z, NaN)
    if (Number.isNaN(x) || Number.isNaN(z)) throw new Error('rally: x and z must be finite')
    const agent = cmd.agent
    const refuse = (reason: string): void => { this.#events.push({ e: 'rally', agent, ok: false, reason }) }
    const r = this.#crowd?.readout ?? null
    if (r === null) return refuse('the crowd is not running')
    const operator = this.#driving[0] ? null : { x: this.#avatars[0].x, z: this.#avatars[0].z }
    if (this.#travel?.landing) return refuse('you are on your way somewhere: rally once you arrive')
    if (operator === null) return refuse('rallying works on foot')
    const rec = this.#recruits.find((q) => q.agent === agent)
    if (!rec) return refuse('nobody by that number was asked over')
    if (rec.arrivedAt < 0) return refuse('they are still walking over: only an Active recruit is sent to a rally point')
    const why = whyNotRally(operator, r.xz, agent, x, z)
    if (why !== null) return refuse(why)
    rec.rally = { x, z }
    this.#events.push({ e: 'rally', agent, ok: true })
  }

  #release(r: Recruit, reason: string): void {
    const k = this.#recruits.indexOf(r)
    if (k < 0) return
    this.#recruits.splice(k, 1)
    this.#events.push({ e: 'released', agent: r.agent, skill: r.skill, reason })
  }

  /**
   * Each recruit against the newest reading taken since they were asked (it carried their summons): Active when the
   * crowd first reports them stopped at the operator (ACTIVITY.interviewing), and tethered from then on: every step's
   * summons points at where the operator stands now, so they follow and stop INTERVIEW_DISTANCE away again, the GPU
   * keeping them on the sidewalk and a car's step back first. Let go when the crowd never took the summons, when they
   * cannot reach the operator in APPROACH_SECONDS, when the operator is more than RELEASE_DISTANCE away (the tether
   * breaks, Active or not), or when the operator drives off. Then the summons for the next crowd step.
   */
  #tendRecruits(): void {
    const r = this.#crowd?.readout ?? null
    const ax = this.#avatars[0].x, az = this.#avatars[0].z, t = this.#simTime
    for (const rec of [...this.#recruits]) {
      if (this.#driving[0]) { this.#release(rec, 'the operator drove off'); continue }
      if (r !== null && r.seq > rec.seq) {
        rec.x = r.xz[2 * rec.agent]
        rec.z = r.xz[2 * rec.agent + 1]
        rec.distance = Math.hypot(rec.x - ax, rec.z - az)
        const act = r.activity[rec.agent]
        if (act === ACTIVITY.interviewing && rec.arrivedAt < 0) {
          rec.arrivedAt = t
          this.#events.push({ e: 'active', agent: rec.agent, skill: rec.skill, skills: [...rec.skills] })
        }
        const taken = act === ACTIVITY.coming || act === ACTIVITY.interviewing || act === ACTIVITY.steppingBack
        if (!taken && rec.arrivedAt < 0 && t - rec.since > SUMMON_GRACE_S) { this.#release(rec, 'they did not hear the operator'); continue }
      }
      if (rec.arrivedAt < 0 && t - rec.since > APPROACH_SECONDS) this.#release(rec, 'they could not reach the operator')
      else if (rec.distance > RELEASE_DISTANCE) this.#release(rec, 'the operator walked away')
      // A rally ends on its own once the operator has walked more than RALLY_RANGE from its point: the summons
      // points at the operator again, and the tether above (measured from the operator, never the point) is as it was.
      else if (rec.rally && Math.hypot(rec.rally.x - ax, rec.rally.z - az) > RALLY_RANGE) rec.rally = null
    }
    const summons = this.#summons
    summons.length = this.#recruits.length
    for (let k = 0; k < summons.length; k++) {
      const m = summons[k] ?? (summons[k] = { agent: 0, x: 0, z: 0, tethered: false })
      const rec = this.#recruits[k]
      // An Active recruit with a rally in force walks to its point (and the GPU holds them INTERVIEW_DISTANCE short of
      // it, as it does at the operator); everyone else walks to the operator.
      const at = rec.arrivedAt >= 0 && rec.rally ? rec.rally : null
      m.agent = rec.agent; m.x = at ? at.x : ax; m.z = at ? at.z : az; m.tethered = rec.arrivedAt >= 0
    }
  }

  /**
   * Player k enters the nearest car, or leaves the one they drive on the driver's (left) side. A car another player
   * is driving is refused (a 'rejected' event, never a silent no-op): one driver per car, one car per driver. `forced`:
   * a teleport or a network room's correction takes the player out, which the 'exited' event says (no door of theirs).
   */
  #interact(k: number, forced = false): void {
    const fleet = this.#fleet, avatar = this.#avatars[k]
    const cur = this.#driving[k]
    if (cur) {
      const v = cur
      const t = fleet.position(v, this.#pos)
      const h = fleet.heading(v)
      // carRig.ts exitPoint: the realm's rule and the room's check of it are one function.
      const { x: ex, z: ez } = exitPoint(t.x, t.z, h, this.#glass)
      v.mode = 'parked'
      // In a network room a car stops where its driver leaves it: its brakes would otherwise answer the bouncer, whose
      // pedestrians only this page sees, and the room's authority holds the car where it was left. A car the room took
      // the player out of (a forced exit: a correction) is one the room does not hold: a bay car back in its bay, any
      // other back in its ring's traffic (garage.node.ts whyNotEnter expects exactly that of a car it does not hold).
      if (this.#room && k === 0) {
        if (!forced) this.#hold(v)
        else if (v.bay) fleet.rebay(v)
        else fleet.release(v)
      }
      this.#driving[k] = null
      avatar.setEnabled(true)
      avatar.teleport(ex, ez)
      avatar.heading = h
      this.#holdWas[k] = false
      this.#fullBrakeWas[k] = false
      this.#events.push({ e: 'exited', player: k, x: ex, z: ez, heading: h, ...(forced && { forced: true }) })
      return
    }
    // The nearest parked car within the door: the one kind of car a player may take. A car with a driver (an AI's, a
    // player's) is nobody's to take, however near: refused and said, never emptied.
    const v = fleet.nearest(avatar.x, avatar.z, ENTER_RANGE, 'parked')
    if (!v) {
      const taken = fleet.nearest(avatar.x, avatar.z, ENTER_RANGE)
      if (taken) this.noteRejected(taken.mode === 'player' ? 'that car is being driven' : 'that car has a driver')
      return
    }
    this.#seat(k, v, false)
  }

  /**
   * Player k takes car v's wheel. In a network room (player 1) the car is built again in its own state (or the room's,
   * `state`), as the room's authority builds it when it takes over the same car from the state this event carries
   * (vehicles.ts rebuild, garage.node.ts).
   */
  /**
   * A car player 1 left in a network room, stopped dead and kept where it was left, as the room's authority keeps it
   * (garage.node.ts park); past HELD_CARS the oldest goes back to its bay (or, with no bay, to traffic), the one the
   * room lets go of too.
   */
  #hold(v: Vehicle): void {
    this.#fleet.stop(v)
    const held = this.#held
    const at = held.indexOf(v)
    if (at >= 0) held.splice(at, 1)
    held.push(v)
    while (held.length > HELD_CARS) {
      const oldest = held.shift()!
      if (oldest.mode !== 'parked') continue
      if (oldest.bay) this.#fleet.rebay(oldest)
      else this.#fleet.release(oldest)
    }
  }

  #seat(k: number, v: Vehicle, byRoom: boolean, state?: CarBodyState): void {
    const fleet = this.#fleet
    this.#notDriven(v)
    // Taken again: the room no longer holds it as left (garage.node.ts enter).
    if (k === 0) {
      const at = this.#held.indexOf(v)
      if (at >= 0) this.#held.splice(at, 1)
    }
    v.mode = 'player'
    v.steer = 0
    this.#driving[k] = v
    this.#avatars[k].setEnabled(false)
    const s = state ?? fleet.bodyState(v)
    if (this.#room && k === 0) fleet.rebuild(v, s)
    this.#events.push({ e: 'entered', player: k, index: v.index, heading: fleet.heading(v), suv: v.suv, kind: v.kind, state: s, ...(byRoom && { room: true }) })
  }

  /**
   * The crowd's newest readings, made safe to act on however old they are. A reading measured every car where it
   * stood when that crowd step was dispatched, and every pedestrian a moment before. Since then:
   * - the car has driven whatever its odometer says (at least |speed now|·age; the First-Law envelope already
   *   absorbs speed·KERNEL.sensingLatency of it), so that distance comes off;
   * - a pedestrian can have walked PEDESTRIAN_MAX_SPEED·age toward it, so that comes off too;
   * - "nobody" only ever meant nobody within KERNEL.range: past the latency the envelope absorbs, it is a reading
   *   at the range, aged like any other (someone just beyond it can have closed in).
   * A stale reading therefore only ever brings a person nearer. A car moved (recover) since the reading, a reading
   * whose dispatch is no longer on record, or a sensor silent for CROWD_STALE_S vouches for nobody: the car holds
   * (unless a person is seated in it: that car is not held for people at all).
   * Without a crowd (tests) nobody is sensed. Debug overrides apply last.
   */
  #feedHazards(): void {
    const vehicles = this.#fleet.vehicles
    const r = this.#crowd?.readout ?? null
    const d = r === null ? undefined : this.#dispatches.find((x) => x.seq === r.seq)
    if (this.#crowd && (r === null || d === undefined)) {
      // A crowd that has not reported (or a reading we cannot place) cannot vouch for anyone: hold.
      this.#hazardAhead.fill(0)
      this.#hazardBehind.fill(0)
      this.#crowdAgeMs = null
    } else if (r === null || d === undefined) {
      this.#hazardAhead.fill(Infinity)
      this.#hazardBehind.fill(Infinity)
      this.#crowdAgeMs = null
    } else if (this.#simTime - r.time > CROWD_STALE_S) {
      // The sensor has not answered for too long: nobody can be vouched for, so every car nobody sits in holds.
      this.#hazardAhead.fill(0)
      this.#hazardBehind.fill(0)
      this.#crowdAgeMs = (this.#simTime - r.time) * 1000
    } else {
      const age = Math.max(0, this.#simTime - r.time)
      this.#crowdAgeMs = age * 1000
      const walk = PEDESTRIAN_MAX_SPEED * age
      const carAge = Math.max(0, this.#simTime - d.time)
      const horizon = age > KERNEL.sensingLatency ? KERNEL.range : Infinity
      for (let i = 0; i < vehicles.length; i++) {
        if (!(r.seq > this.#movedSeq[i])) {
          this.#hazardAhead[i] = 0
          this.#hazardBehind[i] = 0
          continue
        }
        const v = Math.abs(this.#fleet.speed(vehicles[i]))
        const driven = Math.max(this.#odo[i] - d.odo[i], v * carAge)
        const shrink = Math.max(0, driven - v * Math.min(carAge, KERNEL.sensingLatency)) + walk
        // A car without a slot is not vouched for (the fleet is capped at MAX_CARS, so none should be).
        const ahead = i < r.hazardsAhead.length ? Math.min(r.hazardsAhead[i], horizon) : 0
        const behind = i < r.hazardsBehind.length ? Math.min(r.hazardsBehind[i], horizon) : 0
        // NaN is no reading (the Fleet reads it as Infinity; Math.min keeps it NaN); a negative one is an overlap (0).
        this.#hazardAhead[i] = Number.isNaN(ahead) ? NaN : Math.max(0, ahead - shrink)
        this.#hazardBehind[i] = Number.isNaN(behind) ? NaN : Math.max(0, behind - shrink)
      }
    }
    for (const [i, ahead] of this.#hazardOverride) this.#hazardAhead[i] = Math.min(this.#hazardAhead[i], ahead)
    this.#fleet.setPersonHazards(this.#hazardAhead, this.#hazardBehind)
  }

  /**
   * One crowd step on this step's outcome: the realm's cars, player 0's avatar as the crowd's one player figure (the
   * shader has one player slot; players 1..3 are protected exactly on the CPU, by the fleet, the Sanctuary and the
   * audit, and are no one's neighbour in the crowd, as player 0 is not), its clock.
   */
  #stepCrowd(dt: number): void {
    const crowd = this.#crowd
    if (!crowd) return
    const a = this.#avatars[0]
    // The travelling window's move or cut, applied before this step's binning (nobody asked over or held by physics is
    // named); a car someone was set down near holds until a reading taken after it lands, as a recovered car does.
    if (this.#travel) {
      const held = this.#travel.step(crowd, this.#crowdSeq + 1, () => this.#travelAnchors(), () => this.#protected(), () => this.#fleet.crowdStates(), this.#simTime)
      for (const i of held) this.#movedSeq[i] = this.#crowdSeq
    }
    const seq = ++this.#crowdSeq
    // The odometers now: the reading this step returns measured the cars here. Kept as long as a reading can be used.
    this.#dispatches.push({ seq, time: this.#simTime, odo: this.#odo.slice() })
    while (this.#dispatches.length > 1 && this.#dispatches[0].time < this.#simTime - CROWD_STALE_S - MAX_DT) this.#dispatches.shift()
    // The ragdolls handed back this step stand where their rigs stood before this crowd step moves anyone; the realm
    // keeps drawing each rig's last pose until this step's reading arrives with them there.
    if (this.#realm) {
      const handbacks = this.#realm.takeHandbacks()
      for (const h of handbacks) crowd.place?.(h.agent, h.x, h.z, h.heading)
      if (handbacks.length > 0) this.#realm.placed(seq, crowd.place !== undefined)
    }
    // Someone asked over routes round the buildings by the flow field towards the operator: solved again (on the
    // crowd's own device) each time the operator stands in another cell; nobody asked over, no field is asked for.
    if (this.#recruits.length > 0 && this.#driving[0] === null) crowd.routeTo?.(a.x, a.z)
    // Player 1's own figure is drawn on the ground: up on a sky floor it would stand in the hall below, so it is hidden.
    const feet = a.body.translation(this.#pos).y - a.person.halfHeight - a.person.radius
    crowd.step({
      seq, dt, time: this.#simTime,
      player: { x: a.x, z: a.z, heading: this.#bodyHeading[0], speed: this.#driving[0] ? 0 : a.speed, visible: this.#driving[0] === null && feet <= ALOFT },
      cars: this.#fleet.crowdStates(),
      summons: this.#summons,
      matrixMode: this.#matrixMode,
    })
  }

  /** Pedestrians in the world in the newest readback (crowdRows.ts isResting), counted once a readback. */
  #about(): number {
    const r = this.#crowd?.readout
    if (!r) return Math.max(0, (this.#crowd?.agentCount ?? 1) - 1)
    if (r.seq !== this.#aboutSeq) {
      let n = 0
      for (let i = 1, len = r.xz.length >> 1; i < len; i++) if (!isResting(r.xz[2 * i])) n++
      this.#aboutSeq = r.seq
      this.#aboutCount = n
    }
    return this.#aboutCount
  }

  /** Whether player `k`'s teleport has not gone yet: held for the crowd's cut, or waiting for the window's move. */
  #onTheWay(k: number): boolean {
    return this.#waiting.has(k) || this.#heldForCut(k)
  }

  /** Whether player `k` is held for the crowd's cut: the lone player, or one a shared screen's teleport takes along. */
  #heldForCut(k: number): boolean {
    const to = this.#travel?.landing
    return !!to && (k === 0 || k <= (to.party?.length ?? 0))
  }

  /** Drops the doors players `from` to `to` (inclusive) asked for on the way somewhere (#doors). */
  #dropDoors(from: number, to: number): void {
    for (let i = this.#doors.length - 1; i >= 0; i--) if (this.#doors[i] >= from && this.#doors[i] <= to) this.#doors.splice(i, 1)
  }

  /**
   * A teleport's `party`: on a shared screen, from player 1 alone, a finite spot for each other player (2, 3, 4 in
   * order), within PARTY_SPREAD of player 1's own (the spots beside one doorway); anything else is refused.
   */
  #party(k: number, raw: unknown, x0: number, z0: number): { x: number; z: number }[] {
    if (k !== 0) throw new Error('teleport: only player 1 takes the others along')
    if (!Array.isArray(raw) || raw.length !== this.#avatars.length - 1 || raw.length === 0) throw new Error(`teleport: party must name a spot for each of the ${this.#avatars.length - 1} other players`)
    return raw.map((p: unknown, j) => {
      const q = p as { x?: unknown; z?: unknown } | null
      const x = finite(q?.x, NaN), z = finite(q?.z, NaN)
      if (Number.isNaN(x) || Number.isNaN(z)) throw new Error(`teleport: party[${j}] must be a finite x, z pair`)
      if (Math.hypot(x - x0, z - z0) > PARTY_SPREAD) throw new Error(`teleport: party[${j}] stands more than ${PARTY_SPREAD} m from player 1's spot`)
      return { x, z }
    })
  }

  /** Player `k` taken to `to`: out of the car they drive first. */
  #goTo(k: number, to: { x: number; z: number; y?: number }): void {
    if (this.#driving[k]) this.#interact(k, true)
    this.#avatars[k].teleport(to.x, to.z, to.y)
  }

  /** Where each player is for the crowd's window: the car they drive, or their body. */
  #travelAnchors(): { x: number; z: number }[] {
    return this.#avatars.map((a, k) => {
      const v = this.#driving[k]
      if (!v) return { x: a.x, z: a.z }
      const p = this.#fleet.position(v, this.#pos)
      return { x: p.x, z: p.z }
    })
  }

  /** Pedestrians a move may not name: everyone asked over, and anyone a ragdoll rig holds. */
  #protected(): Set<number> {
    const out = new Set(this.#recruits.map((r) => r.agent))
    if (this.#realm) for (const i of this.#realm.promoted()) out.add(i)
    return out
  }

  #capturePreStep(): void {
    const vehicles = this.#fleet.vehicles
    for (let i = 0; i < vehicles.length; i++) {
      const lv = this.#fleet.velocity(vehicles[i], this.#vel)
      this.#preVel[2 * i] = lv.x; this.#preVel[2 * i + 1] = lv.z
    }
  }

  /**
   * The Ring-0 audit: every vehicle and every Rapier person, after the physics step and before any state leaves
   * this realm. Non-finite state, an escape from the world, a runaway speed, a solid person overlapped by a moving
   * car, or a moving car within the standoff of a solid person in its path without an emergency stop applied:
   * any one halts the simulation. Speeds over the cap are clamped and counted. `gpuFlags` bit 0 is this realm's
   * GPU crowd reporting a non-finite pedestrian state (read back from its own buffers, never from the page).
   * `craft` is the scheduled craft buffer packed this step (null with tracks off): every value finite and every
   * craft at or above its corridor's floor, or the realm halts (auditCraft; it never corrects).
   */
  #ring0Audit(gpuFlags: number, craft: Float32Array | null): void {
    const fleet = this.#fleet
    const vehicles = fleet.vehicles
    const list = this.#auditVehicles
    for (let i = 0; i < vehicles.length; i++) {
      const v = vehicles[i]
      const t = fleet.position(v, this.#pos)
      const r = list[i] ?? (list[i] = { id: i, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, heading: 0, halfLength: CAR.halfLength, halfWidth: CAR.halfWidth, speed: 0, throttle: 0, brake: 0, occupant: -1, curvature: 0 })
      r.x = t.x; r.y = t.y; r.z = t.z
      const lv = fleet.velocity(v, this.#vel)
      r.vx = lv.x; r.vy = lv.y; r.vz = lv.z
      // The path test bends with the wheels, exactly as the Bouncer's corridor does (a straight band would panic in turns).
      r.heading = fleet.heading(v); r.speed = fleet.speed(v); r.curvature = fleet.curvature(v)
      r.throttle = v.lastCommand.throttle; r.brake = v.lastCommand.brake
      r.preVx = this.#preVel[2 * i]; r.preVz = this.#preVel[2 * i + 1]
      // The person driving it (the audit exempts only them from its own footprint), or nobody; and whether the Bouncer
      // ruled its command as theirs this step (a car that passes through people is given no stop to audit).
      r.occupant = this.#driving.indexOf(v)
      r.seated = fleet.seated(v)
    }
    list.length = vehicles.length
    // Every avatar is a person, id = player. Inside a car the collider is disabled; on foot it is solid unless the
    // Sanctuary shields it (ward k is player k). Then every shape of every rig, each a person with an id of its own.
    const people = this.#auditPeople, avatars = this.#avatars
    for (let k = 0; k < avatars.length; k++) {
      const p = people[k]
      const at = avatars[k].body.translation(this.#pos)
      p.x = at.x; p.y = at.y; p.z = at.z
      p.solid = this.#driving[k] === null && !this.#sanctuary.isSensor(k)
      p.radius = avatars[k].person.radius
    }
    people.length = this.#realm ? this.#realm.auditInto(people, avatars.length) : avatars.length
    const result = this.#auditor.run(list, this.#auditPeople, this.#simTime < this.#blindUntil)
    for (let i = 0; i < result.capped.length; i++) fleet.clampSpeed(vehicles[result.capped[i]], RING0.maxVelocity)
    if (gpuFlags & 1) result.violations.push({ code: 'NON_FINITE', subject: 'pedestrians', detail: 'a GPU pedestrian state was non-finite' })
    if (craft) {
      const fault = auditCraft(craft)
      if (fault) result.violations.push(fault)
    }
    if (result.violations.length) this.halt(panicReason(result.violations[0]))
  }
}

Object.freeze(SimCore.prototype)
Object.freeze(SimCore)
