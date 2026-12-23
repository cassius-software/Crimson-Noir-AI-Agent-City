// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It soaks the whole realm with the shipped pedestrians: SimCore over the real city
 * (its buildings and furniture), the Rapier fleet on its tracks, the Sanctuary, the Ring-0 audit, and crowd.wgsl
 * itself run on the CPU (crowdHost.ts), for thousands of ticks, looking for the two ways a pedestrian and a car
 * can lock each other: a pedestrian pinned on a car (walking, getting nowhere, set back onto the body every tick)
 * and a car held for good by a pedestrian its First-Law corridor never loses. Before the detour in crowd.wgsl, a
 * car parked across a sidewalk pinned the first pedestrian whose way ran through it for the whole run (agent 17 of
 * seed 11: 59 s of 60, a push every tick, the car's reverse held at 0.3 m throughout); AI traffic on its rings
 * never deadlocked in 10,000 ticks with 48 cars and 500 people. Both are kept here: the parked cars at full length,
 * the traffic for SOAK_TICKS ticks (1,800 by default, 10,000 in the nightly fuzz workflow). The soak is a test, so
 * it runs on every change, with no GPU.
 *
 * It is also the stress test of a car touching a pedestrian at all, measured by this file's own geometry and not
 * by the shader's counters alone: every tick, every pedestrian against every car's body where the tick left them.
 * Nobody's centre may be inside a body; no body may be closing on a person inside their reach (a push by the car);
 * the shader may count no safety nudge; and nobody may stagger. Before the crowd waited for cars and cars sensed
 * ahead of a walk and round their next corner, the traffic of seed 11 pushed pedestrians on 29 ticks of its first
 * 6,000 (a car turning right into people crossing with the walk signal, closing at up to 2.7 m/s), with a stagger added on
 * every tick of each touch. A car a person drives is the one car that may be in people: it passes through them, and
 * the last test drives one along a sidewalk, leaves it rolling, and watches it become an ordinary car again.
 *
 * A stagger is read from the springs a push kicks (`stagger` below), and a lean to a desk is not one: the first
 * nightly runs of this measure failed at 10,000 ticks with no car in it, on the one person who had reached their
 * desk (tick 8,904 of seed 11), 41 m from the nearest car, their bend spring pulling against the lean the shader
 * gives someone at work. The per-change run is too short for anyone to reach a desk, so the measure has a test of
 * its own.
 * What breaks if it is removed? A pedestrian pinned on a car, a car held by one, or a car pushing a pedestrian, is
 * found by a player again.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { CAR } from './car.ts'
import { POSE } from './simProtocol.ts'
import { CITY, generateCity, streetFurniture } from '../01_Initialize_World/city.ts'
import { ACTIVITY } from '../03_Spawn_Agents/skills.ts'
import type { StepInput } from './simCore.ts'

// Vite's `?raw` import, for Node: the file as a default-exported string.
registerHooks({
  load(url, context, nextLoad) {
    if (!url.endsWith('.wgsl?raw')) return nextLoad(url, context)
    const text = readFileSync(fileURLToPath(url.slice(0, -'?raw'.length)), 'utf8')
    return { format: 'module', source: `export default ${JSON.stringify(text)}`, shortCircuit: true }
  },
})

const { SimCore } = await import('./simCore.ts')
const { CrowdHost } = await import('../03_Spawn_Agents/crowdHost.ts')
const { CAR_BYTES, PARAMS_CARS } = await import('../03_Spawn_Agents/crowdCompute.ts')

/** Ticks of the traffic soak: 30 s of city time by default; the nightly runs the full 10,000 (167 s). */
const SOAK_TICKS = Math.max(600, Math.floor(Number(process.env.SOAK_TICKS ?? 1800)))
const DT = 1 / 60
const SEED = 11
const AGENTS = 500
const IDLE: StepInput = { dt: DT, foot: { x: 0, z: 0, heading: NaN }, drive: { steer: 0, fwd: 0, back: 0, handbrake: false }, cmds: [] }
/** A pedestrian is pinned when, over a second, they wanted to walk (mean speed above this) and got nowhere (less than PIN_MOVE). */
const PIN_SPEED = 0.3
const PIN_MOVE = 0.3
/** Pinned this long on a car (s) is stuck: the detour takes a pedestrian round a parked car in about two. */
const PIN_LIMIT = 5
/** A car reading a person at 0 m (inside its widened footprint) for longer than this (s) is held by someone pinned on it. */
const HOLD_LIMIT = 10
/** A person's reach beyond their centre, m: this file's own copy of the margin the manual gives (crowd.wgsl BODY_PAD). */
const REACH = 0.35
/** A body closing on someone inside their reach faster than this (m/s) is pushing them: a twentieth of a slow walk. */
const PUSH = 0.05
/** The rear axle's distance behind a car's centre, m: a turning body moves about the axle's turn centre. */
const AXLE = CAR.wheelbase / 2
/** A pedestrian this near (m) the body of a car under way is a close pass: the run has tried the two against each other, if for NEAR_TICKS ticks at least. */
const NEAR = 1.5
const NEAR_TICKS = 60
/** Where the avatar is set down: a sidewalk lane beside an east-west street. */
const SPAWN = { x: CITY.pitch * 8 + 20, z: CITY.pitch * 8 - CITY.lane }

type Core = Awaited<ReturnType<typeof SimCore.create>>
interface Realm {
  core: Core; host: InstanceType<typeof CrowdHost>; poses: Float32Array; cars: number
  /** Per pedestrian, 1 once they have been at a desk since the realm began (`stagger` keeps it). */
  desk: Uint8Array
}

async function realm(cars: number, latency = 1, furniture = true): Promise<Realm> {
  let host: InstanceType<typeof CrowdHost> | null = null
  const core = await SimCore.create(
    {
      seed: SEED, cars, agents: AGENTS, boxes: generateCity(SEED), furniture: furniture ? streetFurniture(SEED) : { lamps: [], trees: [], signals: [] },
      spawn: SPAWN, debug: false, tracks: true, craft: false, ragdoll: false,
    },
    async (agents, grid, streets, rooms) => (host = new CrowdHost(agents, grid, streets, rooms, { latency })),
  )
  return { core, host: host!, poses: new Float32Array(cars * POSE.stride), cars, desk: new Uint8Array(AGENTS) }
}

/**
 * The stagger pedestrian `i` carries where a tick left them: how fast the springs a push kicks are moving the body
 * (crowd.wgsl Brain b.x the tilt's, b.y the bend's; the one impulse a car gives is tilt 1.2 and bend 4, and a body
 * nobody pushed has neither). Nothing but a push tilts a body, so the tilt counts for everyone, always. The bend has
 * one other cause: someone at work leans to their desk, the shader sets that lean on every tick, and the bend spring
 * pulls against it for as long as they sit there (up to 70 x 0.14 / 9 = 1.09) and while they straighten up after the
 * shift. So the bend counts for everyone who has not been at a desk since the realm began; `desk` remembers who has.
 * A person's first tick at work is marked here before their spring has moved (it pulls from the tick after).
 */
function stagger(brain: ArrayLike<number>, pose: ArrayLike<number>, i: number, desk: Uint8Array): number {
  if (pose[4 * i + 3] === ACTIVITY.working) desk[i] = 1
  return Math.hypot(brain[16 * i + 4], desk[i] ? 0 : brain[16 * i + 5])
}

/** Whether (x, z) is within `pad` of car `j`'s chassis box, in the car's own frame. */
function nearCar(poses: Float32Array, j: number, x: number, z: number, pad: number): boolean {
  const o = j * POSE.stride, h = poses[o + POSE.heading]
  const fx = Math.sin(h), fz = Math.cos(h)
  const dx = x - poses[o + POSE.x], dz = z - poses[o + POSE.z]
  const lz = dx * fx + dz * fz, lx = dx * -fz + dz * fx
  return Math.abs(lx) < CAR.halfWidth + pad && Math.abs(lz) < CAR.halfLength + pad
}

interface Watch {
  /** Longest run of pinned seconds while near a car, per agent; and the agents that ever came within contact reach of one. */
  pinned: Float64Array
  met: Set<number>
  /** Longest run of seconds a car read a person at 0 m while standing, per car. */
  held: Float64Array
  nudges: number
  ticks: number
  /** Ticks a pedestrian's centre was inside the body of an ordinary car, and of a car that passes through people. */
  inside: number
  through: number
  /** Ticks an ordinary car's body was closing on a pedestrian inside their reach, and the first of them in words. */
  struck: number
  first: string
  /** The largest stagger any pedestrian carried (`stagger`: a lean to a desk is not one). */
  kick: number
  /** Pedestrians who have been at a desk since the realm began. */
  desks: number
  /** Ticks in which car 0 was packed for the crowd as one that passes through people. */
  passing: number
  /** Ticks a pedestrian was within NEAR m of the body of an ordinary car under way (faster than 1 m/s): how much the run tried. */
  near: number
}

/**
 * Steps the realm `ticks` times, watching every pedestrian and every car for a pin, a hold and a touch. `input` is
 * the step's input by tick (nobody at the controls when absent).
 */
function soak(r: Realm, ticks: number, watch: (j: number) => boolean = () => true, input: (tick: number) => StepInput = () => IDLE): Watch {
  const { core, host, poses, cars, desk } = r
  const pinned = new Float64Array(AGENTS), streak = new Float64Array(AGENTS), speedSum = new Float64Array(AGENTS)
  const last = new Float64Array(AGENTS * 2)
  const held = new Float64Array(cars), heldSince = new Float64Array(cars).fill(-1)
  const met = new Set<number>()
  let nudges = 0, inside = 0, through = 0, struck = 0, first = '', kick = 0, passing = 0, near = 0
  const s = host.state
  for (let i = 0; i < AGENTS; i++) { last[2 * i] = s.pos[4 * i]; last[2 * i + 1] = s.pos[4 * i + 2] }
  for (let tick = 1; tick <= ticks; tick++) {
    const st = core.step(input(tick), poses)
    assert.equal(core.halted, false, `the realm halted at tick ${tick}: ${core.panic}`)
    const time = st.simTime
    const read = host.readout!
    nudges = read.stats.nudges
    for (let i = 1; i < AGENTS; i++) kick = Math.max(kick, stagger(s.brain, s.pose, i, desk))
    for (let j = 0; j < cars; j++) {
      if (!watch(j)) continue
      const o = j * POSE.stride
      const standing = Math.abs(poses[o + POSE.speed]) < 0.05
      if (standing && (read.hazardsAhead[j] === 0 || read.hazardsBehind[j] === 0)) {
        if (heldSince[j] < 0) heldSince[j] = time
        held[j] = Math.max(held[j], time - heldSince[j])
      } else heldSince[j] = -1
      // The touch, by this file's own geometry: where the tick left every pedestrian against this car's body. The
      // crowd was told which cars pass through people (the sign of the reach packed for it, crowdCompute.ts).
      const passes = host.params.f[(PARAMS_CARS + j * CAR_BYTES) / 4 + 7] < 0
      if (j === 0 && passes) passing++
      const cx = poses[o + POSE.x], cz = poses[o + POSE.z], h = poses[o + POSE.heading], speed = poses[o + POSE.speed], k = poses[o + POSE.curvature]
      const fx = Math.sin(h), fz = Math.cos(h)
      for (let i = 1; i < AGENTS; i++) {
        const dx = s.pos[4 * i] - cx, dz = s.pos[4 * i + 2] - cz
        if (dx * dx + dz * dz > 16) continue
        // In the car's frame: lx to its right, lz ahead; ox, oz how far beyond its side and its end.
        const lx = dx * -fz + dz * fx, lz = dx * fx + dz * fz
        const ox = Math.abs(lx) - CAR.halfWidth, oz = Math.abs(lz) - CAR.halfLength
        if (ox < 0 && oz < 0) { if (passes) through++; else inside++ }
        const off = Math.hypot(Math.max(ox, 0), Math.max(oz, 0))
        if (!passes && off < NEAR && Math.abs(speed) > 1) near++
        if (passes || off + Math.min(Math.max(ox, oz), 0) > REACH - 1e-3) continue
        // The way out of the body from where they are, and the body's own motion there along it: the chassis turns
        // about its rear axle's turn centre, so across the car it moves at −speed·k·(lz + AXLE), along it at
        // speed·(1 + k·lx).
        let nx = 0, nz = 0
        if (off > 0) { nx = Math.max(ox, 0) / off * Math.sign(lx); nz = Math.max(oz, 0) / off * Math.sign(lz) } else if (ox > oz) nx = lx < 0 ? -1 : 1
        else nz = lz < 0 ? -1 : 1
        const closing = speed * (-k * (lz + AXLE) * nx + (1 + k * lx) * nz)
        if (closing > PUSH) {
          if (struck++ === 0) first = `tick ${tick}: car ${j} at ${speed.toFixed(2)} m/s (lock ${k.toFixed(3)}) closing at ${closing.toFixed(2)} m/s on pedestrian ${i}, ${lx.toFixed(2)} m to its right and ${lz.toFixed(2)} m ahead of its centre`
        }
      }
    }
    for (let i = 1; i < AGENTS; i++) speedSum[i] += s.vel[4 * i + 3]
    if (tick % 60 === 0) {
      for (let i = 1; i < AGENTS; i++) {
        const x = s.pos[4 * i], z = s.pos[4 * i + 2]
        assert.ok(Number.isFinite(x) && Number.isFinite(z), `pedestrian ${i} is not finite at tick ${tick}`)
        let near = false
        for (let j = 0; j < cars && !near; j++) if (watch(j) && nearCar(poses, j, x, z, 1)) near = true
        if (near) met.add(i)
        const moved = Math.hypot(x - last[2 * i], z - last[2 * i + 1])
        if (near && moved < PIN_MOVE && speedSum[i] / 60 > PIN_SPEED) streak[i] += 1
        else streak[i] = 0
        pinned[i] = Math.max(pinned[i], streak[i])
        last[2 * i] = x; last[2 * i + 1] = z
      }
      speedSum.fill(0)
    }
  }
  return { pinned, met, held, nudges, ticks, inside, through, struck, first, kick, desks: desk.reduce((n, d) => n + d, 0), passing, near }
}

/** Nobody touched by an ordinary car: no centre inside a body, no body closing on a person in their reach, no nudge counted, no stagger. */
function untouched(w: Watch, what: string): void {
  assert.equal(w.inside, 0, `${what}: a pedestrian's centre was inside a car's body on ${w.inside} ticks`)
  assert.equal(w.struck, 0, `${what}: a car pushed a pedestrian on ${w.struck} ticks; ${w.first}`)
  assert.equal(w.nudges, 0, `${what}: the shader counted ${w.nudges} safety nudges`)
  assert.equal(w.kick, 0, `${what}: a pedestrian staggered (impulse ${w.kick.toFixed(2)})`)
}

const worst = (a: Float64Array): { at: number; value: number } => a.reduce((w, value, at) => (value > w.value ? { at, value } : w), { at: -1, value: 0 })

test('the stagger this file reads: a push tilts and bends a body, and a lean to a desk is no stagger while they sit there or straighten up after', () => {
  const brain = new Float32Array(16 * 4), pose = new Float32Array(4 * 4), desk = new Uint8Array(4)
  const near = (got: number, want: number, what: string) => assert.ok(Math.abs(got - want) < 1e-6, `${what}: ${got}, not ${want}`)
  // Person 1, pushed in the street: the one impulse the shader gives.
  brain.set([1.2, 4], 16 + 4)
  near(stagger(brain, pose, 1, desk), Math.hypot(1.2, 4), 'a push')
  // Person 2 at a desk, their bend spring pulling against the lean as the nightly run met it: no stagger, and none
  // while they straighten up once the shift is over. A tilt is a push all the same, at a desk or after it.
  pose[4 * 2 + 3] = ACTIVITY.working
  near(stagger(brain, pose, 2, desk), 0, 'the first tick at a desk')
  brain[16 * 2 + 5] = -1.0791633129119873
  near(stagger(brain, pose, 2, desk), 0, 'leaning to a desk')
  pose[4 * 2 + 3] = ACTIVITY.routine
  near(stagger(brain, pose, 2, desk), 0, 'straightening up after the shift')
  brain[16 * 2 + 4] = 0.9
  near(stagger(brain, pose, 2, desk), 0.9, 'tilted, after a desk')
  // Person 3 has been at no desk: a bend alone is a stagger.
  brain[16 * 3 + 5] = -0.3
  near(stagger(brain, pose, 3, desk), 0.3, 'bent, with no desk')
  assert.deepEqual([...desk], [0, 0, 1, 0], 'who has been at a desk')
})

test('cars parked across the sidewalks: nobody is pinned on one, and none is held by someone pinned on it', async (t) => {
  const r = await realm(8)
  // Eight cars parked where the people walk, around the centre: along the sidewalk lane (CITY.lane from the
  // centreline; the car's contact margin then covers the whole sidewalk) and across it, nose to the lot's edge and
  // tail in the road, on both sides of east-west and north-south streets. None overlaps a building.
  const along = Math.PI / 2
  const across = CAR.halfLength + 0.1
  const edge = CITY.lotHalf + (CITY.pitch / 2 - CITY.lotHalf)
  const parks = [
    { i: 0, x: 340, z: 320 + CITY.lane, heading: along }, { i: 1, x: 260, z: 320 - edge + across, heading: 0 },
    { i: 2, x: 280 + CITY.lane, z: 300, heading: 0 }, { i: 3, x: 280 - edge + across, z: 220, heading: along },
    { i: 4, x: 300, z: 280 - CITY.lane, heading: along }, { i: 5, x: 380, z: 360 + edge - across, heading: 0 },
    { i: 6, x: 320 - CITY.lane, z: 340, heading: 0 }, { i: 7, x: 360 + edge - across, z: 260, heading: along },
  ]
  const cmds = parks.flatMap((p) => [{ c: 'setMode', i: p.i, mode: 'parked' }, { c: 'recover', i: p.i, x: p.x, z: p.z, heading: p.heading }])
  const st = r.core.step({ ...IDLE, cmds }, r.poses)
  assert.equal(st.rejected, 0)
  for (const p of parks) {
    const o = p.i * POSE.stride
    assert.ok(Math.abs(r.poses[o + POSE.x] - p.x) < 0.01 && Math.abs(r.poses[o + POSE.z] - p.z) < 0.01, `car ${p.i} parked`)
  }
  const w = soak(r, 3600)
  const pin = worst(w.pinned), hold = worst(w.held)
  t.diagnostic(`parked: ${w.met.size} pedestrians met a parked car in 60 s; longest pin ${pin.value} s (agent ${pin.at}); longest hold at 0 m ${hold.value.toFixed(1)} s (car ${hold.at}); ${w.nudges} pushes`)
  assert.ok(w.met.size >= 1, 'nobody came near a parked car: the scene proves nothing')
  assert.ok(pin.value < PIN_LIMIT, `pedestrian ${pin.at} was pinned on a parked car for ${pin.value} s`)
  assert.ok(hold.value < HOLD_LIMIT, `car ${hold.at} read a person at 0 m for ${hold.value.toFixed(1)} s`)
  // A parked car is a wall to whoever walks into it: set back at its side, never staggered, nothing counted.
  untouched(w, 'parked cars')
})

test(`traffic: 48 cars on their rings and 500 people for ${SOAK_TICKS} ticks never lock each other`, async (t) => {
  const r = await realm(48)
  const w = soak(r, SOAK_TICKS)
  const pin = worst(w.pinned), hold = worst(w.held)
  const st = r.core.step(IDLE, r.poses)
  t.diagnostic(`traffic: ${SOAK_TICKS} ticks (${(SOAK_TICKS * DT).toFixed(0)} s); ${w.met.size} pedestrians came within a metre of a car; longest pin ${pin.value} s (agent ${pin.at}); longest hold at 0 m ${hold.value.toFixed(1)} s (car ${hold.at}); ${w.near} ticks of a pedestrian within ${NEAR} m of a car under way, ${w.struck} of a car pushing one, ${w.nudges} nudges counted, largest stagger ${w.kick.toFixed(2)} (${w.desks} at a desk, whose lean is not one); First-Law holds ${st.kernel.law1}; perimeter breaches ${st.kernel.audit.perimeterBreaches}`)
  assert.ok(w.near >= NEAR_TICKS, `a pedestrian was within ${NEAR} m of a car under way on only ${w.near} ticks: the scene proves nothing`)
  assert.ok(pin.value < PIN_LIMIT, `pedestrian ${pin.at} was pinned on a car for ${pin.value} s`)
  assert.ok(hold.value < HOLD_LIMIT, `car ${hold.at} read a person at 0 m for ${hold.value.toFixed(1)} s`)
  assert.equal(st.kernel.audit.panic, null)
  untouched(w, 'traffic')
})

test('a car a person drives along a busy sidewalk passes through everyone, rolling on after they get out too, and has pushed nobody once it is an ordinary car again', async (t) => {
  // One car, parked on the sidewalk lane ahead of where the avatar stands, facing along it; no street furniture, so
  // the lane is clear for it (the people are all there).
  const r = await realm(1, 1, false)
  const AHEAD = 3.6 // within the door's range of the avatar (simProtocol.ts ENTER_RANGE)
  const drive = (fwd: number): StepInput => ({ ...IDLE, drive: { steer: 0, fwd, back: 0, handbrake: false } })
  const park = [{ c: 'setMode', i: 0, mode: 'parked' }, { c: 'recover', i: 0, x: SPAWN.x + AHEAD, z: SPAWN.z, heading: Math.PI / 2 }]
  assert.equal(r.core.step({ ...IDLE, cmds: park }, r.poses).rejected, 0)
  for (let k = 0; k < 60; k++) r.core.step(IDLE, r.poses)
  assert.equal(r.core.step({ ...IDLE, cmds: [{ c: 'interact' }] }, r.poses).driving, 0, 'the avatar takes its wheel')
  // Six seconds at the wheel along the sidewalk, then out of the rolling car, then twelve seconds of nobody in it.
  const DRIVEN = 360, LEFT = 720
  const seated = soak(r, DRIVEN, undefined, () => drive(0.5))
  const x0 = SPAWN.x + AHEAD, x1 = r.poses[POSE.x]
  assert.ok(x1 - x0 > 20 && Math.abs(r.poses[POSE.z] - SPAWN.z) < 1, `it drove ${(x1 - x0).toFixed(1)} m along the lane`)
  assert.equal(seated.passing, DRIVEN, 'with a person at its wheel it passes through people, every tick')
  assert.ok(seated.through > 0, 'nobody was in its way: the scene proves nothing')
  untouched(seated, 'the driven car')
  const speed = r.poses[POSE.speed]
  assert.equal(r.core.step({ ...IDLE, cmds: [{ c: 'interact' }] }, r.poses).driving, -1, 'the driver gets out')
  const left = soak(r, LEFT)
  t.diagnostic(`driven ${(x1 - x0).toFixed(1)} m in ${DRIVEN / 60} s, a pedestrian's centre inside its body on ${seated.through} ticks; left rolling at ${speed.toFixed(1)} m/s, in people for ${left.through} more ticks; a car that passes through people for ${left.passing} of the ${LEFT} ticks after; ${seated.nudges + left.nudges} nudges, largest stagger ${Math.max(seated.kick, left.kick).toFixed(2)}`)
  assert.ok(speed > 2, `left rolling (${speed.toFixed(1)} m/s)`)
  assert.ok(Math.abs(r.poses[POSE.speed]) < 0.05, 'it has stopped')
  assert.ok(left.passing > 60 && left.passing < LEFT, `it passed through people for ${left.passing} ticks after the driver left, and is an ordinary car again by the end`)
  untouched(left, 'the car left rolling')
  const pin = worst(left.pinned)
  assert.ok(pin.value < PIN_LIMIT, `pedestrian ${pin.at} was pinned on the car left on the sidewalk for ${pin.value} s`)
})
