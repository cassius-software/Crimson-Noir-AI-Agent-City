// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? crowdTravel.ts moves a generated region's crowd window with the players, through the
 * realm (simCore.ts), and promises that the player always stands among people and never sees anyone appear or vanish.
 * These tests run the realm on seed 1337's metropolis with the real crowd kernel on the CPU (crowdHost.ts), and a
 * wrapper that hands readbacks over between steps as a GPU does, and hold: standing still, a crowd map changes nothing,
 * frame for frame; walking, the window follows a block at a time and every person set down or rested is out of every
 * player's sight in the frames on both sides; a far teleport holds the player where they were until the very step
 * whose frame first shows people round the destination (or after LANDING_S, if the crowd is slow to say); teleports
 * sent every step still land; a second far teleport during a cut lands after the first; any teleport waits for a move
 * on its way; a shared screen is held only by Visit, which takes everyone, and two players some 230 m apart never see
 * where the crowd ends, even driving against a late readback; doors, recoveries, recruits and rallies wait or are
 * refused while a teleport is on its way; the HUD's count is the people in the world; and with the fleet on the
 * streets nobody is set down in a car's footprint, every car under way near them is held, and no car nudges anyone.
 * What breaks if it is removed? The window could cut in front of a player, land them in empty streets, never land
 * them, or show people popping in at the edge of their view, and only a player would see it.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

// Vite's `?raw` import, for Node: the crowd (crowdHost.ts) and the region's world load WGSL that way.
registerHooks({
  load(url, context, nextLoad) {
    if (!url.endsWith('.wgsl?raw')) return nextLoad(url, context)
    const text = readFileSync(fileURLToPath(url.slice(0, -'?raw'.length)), 'utf8')
    return { format: 'module', source: `export default ${JSON.stringify(text)}`, shortCircuit: true }
  },
})
const { CITY } = await import('../01_Initialize_World/city.ts')
const { generateLakefront, ZONE } = await import('../01_Initialize_World/lakefront.ts')
const { packOf } = await import('../01_Initialize_World/lakefrontPack.ts')
const { layoutOf, RegionPlaces, regionPhysics, regionStart } = await import('../01_Initialize_World/region/regionWorld.ts')
const { regionPlacement } = await import('../01_Initialize_World/region/placement.ts')
const { mapStreetGrid, SEG, streetGridOf } = await import('../01_Initialize_World/region/streets.ts')
const { workplacesAt } = await import('../01_Initialize_World/interiors.ts')
const { CrowdHost } = await import('../03_Spawn_Agents/crowdHost.ts')
const { CAR_CLEAR, CAR_PAD, HIDE, HIDE_SPLIT, inFootprint, REGION_REACH, REGION_REACH_SPLIT, STANDING } = await import('../03_Spawn_Agents/crowdReseat.ts')
const { isResting, OP_PLACE, readRow, REST_FLOOR, ROW_FLOATS } = await import('../03_Spawn_Agents/crowdRows.ts')
const { FOLLOW } = await import('../03_Spawn_Agents/crowdWindow.ts')
const { skillsOf } = await import('../03_Spawn_Agents/skills.ts')
const { CAR } = await import('./car.ts')
const { CrowdTravel, LANDING_S } = await import('./crowdTravel.ts')
const { SimCore } = await import('./simCore.ts')
const { ENTER_RANGE, MODES, POSE } = await import('./simProtocol.ts')
type Host = InstanceType<typeof CrowdHost>
type Init = Parameters<typeof SimCore.create>[0]
type Sensor = NonNullable<Awaited<ReturnType<NonNullable<Parameters<typeof SimCore.create>[1]>>>>
type Readout = NonNullable<Host['readout']>

const P = CITY.pitch
const SIDE = 16 * P
const DT = 1 / 30
const N = 512

/** Seed 1337's metropolis: its pack, layout, placement, start, boot window and whole map. */
const METRO = (() => {
  const pack = packOf(generateLakefront(1337, 64), ZONE.metropolis)
  const layout = layoutOf(pack)
  const placement = regionPlacement(pack, layout, 1337)!
  const start = regionStart(pack, layout, new RegionPlaces(pack, layout), placement)
  return { pack, layout, placement, start, streets: streetGridOf(pack, layout.offset, start)!, map: mapStreetGrid(pack, layout.offset)! }
})()

/**
 * A crowd that hands its readbacks over between steps, as the GPU's mapAsync does (crowdSim.ts): what a step reads
 * back is seen only once `deliver` is called, before the next realm step. The CPU twin hands them over inside step().
 */
class GpuLike implements Sensor {
  readonly host: Host
  #seen: Readout | null = null
  #frame: Float32Array | null = null
  #pending: { readout: Readout; frame: Float32Array | null } | null = null
  constructor(host: Host) {
    this.host = host
  }
  get agentCount() { return this.host.agentCount }
  get lost() { return this.host.lost }
  get readout() { return this.#seen }
  step(input: Parameters<Host['step']>[0]) {
    this.host.step(input)
    const r = this.host.readout
    if (!r) return
    const copy: Readout = {
      ...r, stats: { ...r.stats }, xz: r.xz.slice(), hazardsAhead: r.hazardsAhead.slice(), hazardsBehind: r.hazardsBehind.slice(), activity: r.activity.slice(),
      ...(r.heading && { heading: r.heading.slice() }), ...(r.window && { window: { ...r.window } }),
    }
    const frame = this.host.takeFrame()
    this.#pending = { readout: copy, frame: frame ? frame.slice() : this.#pending?.frame ?? null }
    if (frame) this.host.recycle(frame.buffer as ArrayBuffer)
    // The very first readback is waited for by the realm's priming, as on the GPU.
    if (!this.#seen) this.deliver()
  }
  /** The readback of the last step lands (between two realm steps). */
  deliver() {
    if (!this.#pending) return
    this.#seen = this.#pending.readout
    this.#frame = this.#pending.frame
    this.#pending = null
  }
  takeFlags() { return this.host.takeFlags() }
  takeFrame() { const f = this.#frame; this.#frame = null; return f }
  recycle() {}
  place(agent: number, x: number, z: number, heading: number) { this.host.place(agent, x, z, heading) }
  routeTo(x: number, z: number) { this.host.routeTo(x, z) }
  get recenter() { return this.host.recenter }
}

const idle = { steer: 0, fwd: 0, back: 0, handbrake: false }
const stand = { x: 0, z: 0, heading: Number.NaN }

interface BootOpts { map?: boolean; latency?: number; spawns?: { x: number; z: number }[]; gpu?: boolean; cars?: number }
async function boot(o: BootOpts = {}) {
  let host: Host | null = null
  let gpu: GpuLike | null = null
  const init = {
    seed: 1337, cars: o.cars ?? 0, agents: N, boxes: [], furniture: { lamps: [], trees: [], signals: [] }, spawn: METRO.start, debug: false,
    ...(o.cars && { tracks: true }),
    region: regionPhysics(METRO.pack, METRO.layout), streets: METRO.streets, workplaces: METRO.placement.workplaces,
    ...(o.spawns && { spawns: o.spawns }),
    ...(o.map !== false && { crowdMap: METRO.map }),
  } as unknown as Init
  const core = await SimCore.create(init, async (agents, grid, streets, rooms) => {
    host = new CrowdHost(agents, grid, streets, rooms, { latency: o.latency ?? 2 })
    if (!o.gpu) return host
    gpu = new GpuLike(host)
    return gpu
  })
  const poses = new Float32Array(4096)
  const step = (cmds: unknown[] = [], players?: unknown) => {
    gpu?.deliver()
    return core.step({ dt: DT, foot: stand, drive: idle, cmds: cmds as never, ...(players ? { players } : {}) } as never, poses)
  }
  return { core, host: host! as Host, gpu, step }
}
type Booted = Awaited<ReturnType<typeof boot>>
type State = ReturnType<Booted['step']>

/** Pedestrian i's (x, z) in a render frame (pos first, 4 floats per agent). */
const at = (f: Float32Array, i: number) => ({ x: f[4 * i], z: f[4 * i + 2], y: f[4 * i + 1] })
const away = (f: Float32Array, i: number) => f[4 * i + 1] < REST_FLOOR

/**
 * Watches the frames a run's states carry: anyone who moved further than walking between two frames was set down or
 * rested, and must stand out of every player's sight where they were and where they are, in both frames.
 */
class Watch {
  last: Float32Array | null = null
  lastPlayers: { x: number; z: number }[] = []
  jumps = 0
  check(st: State, hide: number, label: string) {
    const f = st.crowdFrame
    const players = st.avatars.map((a) => ({ x: a.x, z: a.z }))
    if (f) {
      if (this.last) {
        for (let i = 1; i < N; i++) {
          const a = at(this.last, i), b = at(f, i)
          if (Math.hypot(a.x - b.x, a.z - b.z) <= 3) continue
          this.jumps++
          for (const p of [...players, ...this.lastPlayers]) {
            if (!away(this.last, i)) assert.ok(Math.hypot(a.x - p.x, a.z - p.z) >= hide, `${label}: ${i} left (${a.x.toFixed(1)}, ${a.z.toFixed(1)}) ${Math.hypot(a.x - p.x, a.z - p.z).toFixed(1)} m from a player`)
            if (!away(f, i)) assert.ok(Math.hypot(b.x - p.x, b.z - p.z) >= hide, `${label}: ${i} appeared at (${b.x.toFixed(1)}, ${b.z.toFixed(1)}) ${Math.hypot(b.x - p.x, b.z - p.z).toFixed(1)} m from a player`)
          }
        }
      }
      this.last = f.slice()
    }
    this.lastPlayers = players
  }
}

/** How many people a frame holds within r of (x, z). */
function near(f: Float32Array, x: number, z: number, r: number): number {
  let n = 0
  for (let i = 1; i < N; i++) if (!away(f, i) && Math.hypot(f[4 * i] - x, f[4 * i + 2] - z) < r) n++
  return n
}

/** A far spot on the map's streets, the centre of the window at the far corner of the bounds from the start. */
function farSpot(core: Booted['core']) {
  const w = core.travel!.window
  const s = w.recentre(METRO.start)
  const k0 = Math.abs(w.bounds.k0[1] - s.k0) > Math.abs(w.bounds.k0[0] - s.k0) ? w.bounds.k0[1] : w.bounds.k0[0]
  const m0 = Math.abs(w.bounds.m0[1] - s.m0) > Math.abs(w.bounds.m0[0] - s.m0) ? w.bounds.m0[1] : w.bounds.m0[0]
  return { x: (k0 + 8) * P, z: (m0 + 8) * P }
}

test('standing still, a crowd map changes nothing: the same frames, byte for byte, and every pedestrian in the world', async () => {
  const a = await boot(), b = await boot({ map: false })
  assert.ok(a.core.travel)
  assert.equal(b.core.travel, null)
  for (let s = 0; s < 90; s++) {
    const sa = a.step(), sb = b.step()
    assert.equal(sa.crowd.about, N - 1)
    assert.equal('about' in sb.crowd, false)
    assert.deepEqual(sa.crowdFrame, sb.crowdFrame, `step ${s}`)
  }
  assert.equal(a.core.travel!.at.epoch, 0)
})

for (const gpu of [false, true]) {
  test(`walking east, the window follows a block at a time and nobody appears or vanishes in sight${gpu ? ' (readbacks between steps)' : ''}`, async () => {
    const { core, step } = await boot({ gpu })
    const t = core.travel!
    const w = new Watch()
    let x = METRO.start.x
    const z = METRO.start.z
    let epoch = 0, last = t.at
    for (let s = 0; s < 360; s++) {
      x += 2.5
      const st = step([{ c: 'teleport', x, z }])
      w.check(st, HIDE, `step ${s}`)
      if (t.at.epoch !== epoch) {
        assert.equal(t.at.epoch, epoch + 1, 'one move at a time')
        assert.ok(Math.abs(t.at.k0 - last.k0) <= 1 && Math.abs(t.at.m0 - last.m0) <= 1, 'a block at a time')
        epoch = t.at.epoch
        last = t.at
      }
      // The window keeps up: the player stays within FOLLOW and a few steps' walk of its centre, east-west.
      if (t.at.k0 < t.window.bounds.k0[1]) assert.ok(st.avatar.x - (t.at.k0 * P + SIDE / 2) <= FOLLOW + 20, `step ${s}: ${st.avatar.x - (t.at.k0 * P + SIDE / 2)} m past the centre`)
      // The HUD's count is the people the frame has in the world.
      if (st.crowdFrame) {
        let n = 0
        for (let i = 1; i < N; i++) if (!away(st.crowdFrame, i)) n++
        assert.equal(st.crowd.about, n, `step ${s}`)
      }
    }
    assert.ok(epoch >= 15, `${epoch} moves`)
    assert.ok(w.jumps > 100, `${w.jumps} people set down or rested`)
    assert.ok(near(w.last!, x, z, HIDE) > 100, 'people round the player at the end')
  })
}

for (const gpu of [false, true]) {
  test(`a far teleport holds the player until the very step whose frame first shows people round the destination${gpu ? ' (readbacks between steps)' : ''}`, async () => {
    const { core, step } = await boot({ gpu })
    const t = core.travel!
    step()
    const to = farSpot(core)
    assert.ok(Math.hypot(to.x - METRO.start.x, to.z - METRO.start.z) > 1000)
    const w = new Watch()
    let st = step([{ c: 'teleport', x: to.x, z: to.z }])
    assert.deepEqual(t.landing, { x: to.x, z: to.z })
    let held = 0
    while (Math.hypot(st.avatar.x - to.x, st.avatar.z - to.z) > 1) {
      assert.ok(Math.hypot(st.avatar.x - METRO.start.x, st.avatar.z - METRO.start.z) < 5, 'held where they were')
      if (st.crowdFrame) assert.ok(near(st.crowdFrame, st.avatar.x, st.avatar.z, 120) > 10, 'among people while held')
      w.check(st, 0, 'held')
      st = step()
      held++
      assert.ok(held * DT < LANDING_S, 'lands before the hold gives up')
    }
    assert.equal(t.landing, null)
    assert.ok(held >= 2, `held ${held} steps`)
    // The landing state's frame is the first with the cut: people round the destination, none left round the start.
    assert.ok(st.crowdFrame, 'the landing state carries a frame')
    assert.ok(near(st.crowdFrame!, to.x, to.z, 150) > 40, `${near(st.crowdFrame!, to.x, to.z, 150)} people round the destination`)
    assert.equal(near(st.crowdFrame!, METRO.start.x, METRO.start.z, 300), 0)
    assert.equal(near(w.last!, to.x, to.z, 150), 0, 'the frame before had nobody there')
    // From then on the walk goes on as ever: nobody set down in sight.
    const after = new Watch()
    for (let s = 0; s < 60; s++) after.check(step(), HIDE, `after ${s}`)
  })
}

test('a crowd slow to say holds the teleport until its cut shows (a phone at 5 fps reads back that late); one that stalled lands it LANDING_S after its cut was planned', async () => {
  for (const [latency, shows] of [[30, true], [75, false]] as const) {
    const { core, host, step } = await boot({ latency })
    for (let s = 0; s < latency + 2; s++) step()
    const to = farSpot(core)
    let st = step([{ c: 'teleport', x: to.x, z: to.z }])
    const sent = st.simTime
    let planned = -1
    while (Math.hypot(st.avatar.x - to.x, st.avatar.z - to.z) > 1) {
      st = step()
      if (planned < 0 && core.travel!.at.epoch >= 1) planned = st.simTime
      assert.ok(st.simTime - sent < 2 * LANDING_S + 0.5, 'lands')
    }
    const cut = core.travel!.at.epoch
    const read = st.crowdFrame ? near(st.crowdFrame, to.x, to.z, 150) : -1
    if (shows) {
      assert.ok(st.simTime - sent < LANDING_S, `latency ${latency}: landed after ${(st.simTime - sent).toFixed(2)} s`)
      assert.ok(read > 40, `latency ${latency}: people round the destination`)
      assert.ok(cut >= 1)
    } else {
      assert.ok(planned > 0 && Math.abs(st.simTime - planned - LANDING_S) < DT / 2, `latency ${latency}: landed ${(st.simTime - planned).toFixed(3)} s after its cut was planned`)
      assert.ok(cut >= 1, 'the cut was planned, not yet shown')
      assert.ok(host.readout!.window!.epoch < cut)
    }
  }
})

test('a far teleport sent while a move is on its way still lands among people: its cut, planned once that move shows, has a wait of its own', async () => {
  for (const gpu of [false, true]) {
    const latency = 32
    const { core, host, step } = await boot({ latency, gpu })
    const t = core.travel!
    let x = METRO.start.x
    const z = METRO.start.z
    let st = step()
    for (let s = 0; t.at.epoch === 0 && s < 600; s++) { x += 2.5; st = step([{ c: 'teleport', x, z }]) }
    assert.equal(t.at.epoch, 1)
    assert.ok(t.inFlight(host), 'a move is on its way')
    const to = farSpot(core)
    const w = new Watch()
    st = step([{ c: 'teleport', x: to.x, z: to.z }])
    const sent = st.simTime
    w.check(st, 0, 'sent')
    while (Math.hypot(st.avatar.x - to.x, st.avatar.z - to.z) > 1) {
      assert.ok(Math.hypot(st.avatar.x - x, st.avatar.z - z) < 5, 'held where they were')
      st = step()
      if (Math.hypot(st.avatar.x - to.x, st.avatar.z - to.z) > 1) w.check(st, 0, 'held')
      assert.ok(st.simTime - sent < 2 * LANDING_S, 'lands')
    }
    assert.ok(st.simTime - sent > LANDING_S / 2, `the hold covered the move on its way and the cut: ${(st.simTime - sent).toFixed(2)} s`)
    assert.ok(st.crowdFrame, 'the landing state carries a frame')
    assert.ok(near(st.crowdFrame!, to.x, to.z, 150) > 40, `gpu ${gpu}: ${near(st.crowdFrame!, to.x, to.z, 150)} people round the destination as they land`)
    assert.equal(near(w.last!, to.x, to.z, 150), 0, 'the frame before had nobody there')
    // From then on nobody is set down in their sight.
    const after = new Watch()
    after.check(st, 0, 'landed')
    for (let s = 0; s < 90; s++) after.check(step(), HIDE, `after ${s}`)
  }
})

test('teleports sent every step to a far spot still land, at the newest spot', async () => {
  const { core, step } = await boot()
  step()
  const to = farSpot(core)
  let st = step()
  let s = 0
  for (; s < 200 && Math.hypot(st.avatar.x - (to.x + 10), st.avatar.z - to.z) > 1; s++) st = step([{ c: 'teleport', x: to.x + (s > 3 ? 10 : 0), z: to.z }])
  assert.ok(s * DT < LANDING_S, `landed after ${s} steps`)
  assert.equal(core.travel!.landing, null)
})

test('two blocks away is a cut; one block is not', async () => {
  const { core, step } = await boot()
  step()
  const t = core.travel!
  const c = { x: (t.at.k0 + 8) * P, z: (t.at.m0 + 8) * P }
  let st = step([{ c: 'teleport', x: c.x + P, z: c.z }])
  assert.equal(t.landing, null)
  assert.ok(Math.abs(st.avatar.x - (c.x + P)) < 1, 'one block: at once')
  st = step([{ c: 'teleport', x: c.x + 2 * P + 21, z: c.z }])
  assert.ok(t.landing, 'two blocks and a half from the window: held')
  assert.ok(Math.abs(st.avatar.x - (c.x + P)) < 1)
})

test('a second far teleport during a planned cut lands after the first; a near one retargets it', async () => {
  const { core, step } = await boot()
  step()
  const t = core.travel!
  const a = farSpot(core)
  const b = { x: METRO.start.x + 30, z: METRO.start.z }
  step([{ c: 'teleport', x: a.x, z: a.z }])
  let st = step()
  for (let s = 0; t.at.epoch === 0 && s < 20; s++) st = step()
  assert.equal(t.at.epoch, 1, 'the cut is planned')
  st = step([{ c: 'teleport', x: b.x, z: b.z }])
  const seen: string[] = []
  for (let s = 0; s < 4 / DT; s++) {
    const where = Math.hypot(st.avatar.x - a.x, st.avatar.z - a.z) < 1 ? 'a' : Math.hypot(st.avatar.x - b.x, st.avatar.z - b.z) < 1 ? 'b' : 'start'
    if (seen[seen.length - 1] !== where) seen.push(where)
    if (where === 'b') break
    st = step()
  }
  assert.deepEqual(seen, ['start', 'a', 'b'])
  // A near one: retargets the landing, which lands straight there.
  const n2 = await boot()
  n2.step()
  const t2 = n2.core.travel!
  const c = farSpot(n2.core)
  n2.step([{ c: 'teleport', x: c.x, z: c.z }])
  let s2 = n2.step()
  for (let s = 0; t2.at.epoch === 0 && s < 20; s++) s2 = n2.step()
  s2 = n2.step([{ c: 'teleport', x: c.x + 15, z: c.z - 15 }])
  const route: string[] = []
  for (let s = 0; s < 4 / DT; s++) {
    const where = Math.hypot(s2.avatar.x - c.x - 15, s2.avatar.z - c.z + 15) < 1 ? 'near' : Math.hypot(s2.avatar.x - c.x, s2.avatar.z - c.z) < 1 ? 'first' : 'start'
    if (route[route.length - 1] !== where) route.push(where)
    if (where === 'near') break
    s2 = n2.step()
  }
  assert.deepEqual(route, ['start', 'near'])
})

test('a teleport within reach waits while a move is on its way, and goes in the step whose frame first shows it', async () => {
  const { core, host, step } = await boot({ latency: 6 })
  const t = core.travel!
  let x = METRO.start.x
  const z = METRO.start.z
  // Walk east until a move is made.
  let st = step()
  for (let s = 0; t.at.epoch === 0 && s < 400; s++) { x += 2; st = step([{ c: 'teleport', x, z }]) }
  assert.equal(t.at.epoch, 1)
  assert.ok(t.inFlight(host), 'the move is on its way')
  const was = st.avatar.x
  const to = x + 12
  st = step([{ c: 'teleport', x: to, z }])
  let waited = 0
  while (Math.abs(st.avatar.x - to) > 1) {
    assert.ok(Math.abs(st.avatar.x - was) < 1, 'waits where they were')
    assert.ok(t.inFlight(host))
    st = step()
    waited++
    assert.ok(waited < 30)
  }
  assert.ok(waited >= 1, `waited ${waited} steps`)
  assert.equal(t.inFlight(host), false, 'it goes once the move shows')
  assert.equal(host.readout!.window!.epoch, 1)
})

test('recruits and rallies wait while a teleport is held, and recruits are let go when it is', async () => {
  const { core, host, step } = await boot()
  step()
  // Someone asked over near the start: the player steps up beside a pedestrian, along the way they face, and asks.
  let asked: { ok: boolean; agent?: number } | undefined
  for (let i = 1; i < 60 && !asked?.ok; i++) {
    const r = host.readout!
    const x = r.xz[2 * i], z = r.xz[2 * i + 1], h = r.heading![i]
    if (Math.hypot(x - METRO.start.x, z - METRO.start.z) > 150) continue
    step([{ c: 'teleport', x: x + Math.sin(h) * 2, z: z + Math.cos(h) * 2 }])
    const st = step([{ c: 'recruit', id: 7, skill: skillsOf(i)[0], agent: i }])
    asked = st.events.find((e) => e.e === 'recruit') as typeof asked
  }
  assert.ok(asked?.ok, `someone near the start was asked over: ${JSON.stringify(asked)}`)
  for (let s = 0; s < 5; s++) assert.equal(step().recruits.length, 1)
  const to = farSpot(core)
  const held = step([{ c: 'teleport', x: to.x, z: to.z }])
  assert.ok(core.travel!.landing)
  const let_go = held.events.find((e) => e.e === 'released') as { agent: number; reason: string } | undefined
  assert.ok(let_go && let_go.agent === asked.agent && /went elsewhere/.test(let_go.reason), JSON.stringify(held.events))
  assert.equal(held.recruits.length, 0)
  const st = step([{ c: 'recruit', id: 8, skill: 'TypeScript' }, { c: 'rally', agent: asked.agent!, x: to.x, z: to.z }])
  const rec = st.events.find((e) => e.e === 'recruit') as { ok: boolean; reason: string } | undefined
  assert.ok(rec && !rec.ok && /on your way/.test(rec.reason), JSON.stringify(rec))
  const ral = st.events.find((e) => e.e === 'rally') as { ok: boolean; reason: string } | undefined
  assert.ok(ral && !ral.ok && /on your way/.test(ral.reason), JSON.stringify(ral))
  // The released recruit is set down with everyone else by the cut: nobody stays outside the window.
  let last = st
  for (let s = 0; s < LANDING_S / DT && core.travel!.landing; s++) last = step()
  assert.equal(core.travel!.landing, null)
  const f = last.crowdFrame!
  const w = core.travel!.at
  for (let i = 1; i < N; i++) {
    if (away(f, i)) continue
    const p = at(f, i)
    assert.ok(p.x >= w.k0 * P - 7 && p.x <= w.k0 * P + SIDE + 7 && p.z >= w.m0 * P - 7 && p.z <= w.m0 * P + SIDE + 7, `${i} in the new window`)
  }
})

test('split screen is never held: the window follows the players as one, and nobody appears in either\'s sight', async () => {
  const second = { x: METRO.start.x + 40, z: METRO.start.z }
  const { core, step } = await boot({ spawns: [second] })
  const t = core.travel!
  const w = new Watch()
  // Player 0 walks east, player 1 follows 40 m behind.
  let x = METRO.start.x
  const z = METRO.start.z
  for (let s = 0; s < 300; s++) {
    x += 2.5
    const st = step([{ c: 'teleport', x, z }, { c: 'teleport', x: x - 40, z, player: 1 }])
    assert.equal(t.landing, null)
    w.check(st, HIDE_SPLIT, `step ${s}`)
  }
  assert.ok(t.at.epoch >= 10, `${t.at.epoch} moves`)
  // A far teleport of one player goes at once, never held.
  const to = farSpot(core)
  const st = step([{ c: 'teleport', x: to.x, z: to.z }])
  assert.equal(t.landing, null)
  assert.ok(Math.hypot(st.avatar.x - to.x, st.avatar.z - to.z) < 1 || t.inFlight(core as never) !== undefined)
  for (let s = 0; s < 120; s++) w.check(step(), HIDE_SPLIT, `apart ${s}`)
})

for (const [apart, edge] of [[240, REGION_REACH_SPLIT], [320, 80]] as const) {
  test(`two players driving ${apart} m apart: the window follows them, nobody appears in sight, and the crowd ends ${edge} m or more past each`, async () => {
    const { core, step } = await boot({ spawns: [{ x: METRO.start.x, z: METRO.start.z }] })
    const t = core.travel!
    const w = new Watch()
    // Player 0 drives east from the start near a car's top speed (ring0.ts RING0.maxVelocity, 50 m/s); player 1 stays
    // until they are `apart` m apart, then follows as far behind. Between a move's plan and the frame that shows it (six
    // states at most) a player covers some 10 m of HIDE_SPLIT's 30 past the crowd's drawn reach.
    const pace = 1.6
    let front = 0, back = 0, nearest = Infinity, lag = 0
    const z = METRO.start.z
    for (let s = 0; s < 600; s++) {
      front += pace
      if (front - back > apart) back += pace
      const st = step([{ c: 'teleport', x: METRO.start.x + front, z }, { c: 'teleport', x: METRO.start.x + back, z, player: 1 }])
      w.check(st, HIDE_SPLIT - 6 * pace, `step ${s}`)
      if (t.at.k0 >= t.window.bounds.k0[1]) break
      const w0 = t.at.k0 * P
      nearest = Math.min(nearest, w0 + SIDE - st.avatars[0].x, st.avatars[1].x - w0)
      lag = Math.max(lag, (st.avatars[0].x + st.avatars[1].x) / 2 - (w0 + SIDE / 2))
    }
    assert.ok(back > 400, `they went ${back} m together`)
    assert.ok(t.at.epoch >= 10, `${t.at.epoch} moves`)
    assert.ok(nearest >= edge, `the crowd ended ${nearest.toFixed(1)} m from a player`)
    // Close enough, it keeps within a step's reach; further apart it falls behind (a step that would take people from
    // the sight of the one behind waits), but it still comes.
    assert.ok(lag <= (apart <= 240 ? FOLLOW : 80), `${lag.toFixed(1)} m behind their centre`)
    assert.ok(w.jumps > 100, `${w.jumps} people set down or rested`)
  })
}

/**
 * The travelling window alone (no realm, no kernel) against a crowd that stands still and reads back `late` states
 * after each step, with its players moving every step, also while a move is on its way (the realm's teleports wait
 * for it, so the tests above cannot see that). Players drive east from the start at `speed`, the second `apart` m
 * behind the first. Returns the nearest anyone set down or rested came to a player, in the frames on both sides, and
 * the nearest a player came to where the shown window's crowd ends (its lines and their sidewalks).
 */
function drive(o: { dt: number; late: number; speed: number; apart: number }) {
  const n = 2048
  const B = METRO.streets.blocks
  const segs: [number, number, number][] = []
  for (let m = 0; m <= B; m++) for (let k = 0; k < B; k++) if (METRO.streets.h[m * B + k] & SEG.walk) segs.push([0, m, k])
  for (let k = 0; k <= B; k++) for (let m = 0; m < B; m++) if (METRO.streets.v[k * B + m] & SEG.walk) segs.push([1, k, m])
  // Everyone on a walk of the start window, on its sidewalks, from a fixed draw.
  let seed = 5
  const draw = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2 ** 32 }
  const truth = new Float32Array(2 * n)
  for (let i = 1; i < n; i++) {
    const [axis, line, a] = segs[Math.floor(draw() * segs.length)]
    const along = a * P + 4.9 + (0.1 + 0.8 * draw()) * (P - 9.8), across = line * P + (draw() < 0.5 ? 1 : -1) * 4.9 + (draw() - 0.5) * 1.4
    truth[2 * i] = METRO.streets.originX + (axis === 0 ? along : across)
    truth[2 * i + 1] = METRO.streets.originZ + (axis === 0 ? across : along)
  }
  const travel = new CrowdTravel(METRO.map, workplacesAt(METRO.placement.workplaces), METRO.streets, n)
  type Win = { k0: number; m0: number; epoch: number }
  let win: Win = { k0: METRO.streets.originX / P, m0: METRO.streets.originZ / P, epoch: 0 }
  const shown: { xz: Float32Array; window: Win }[] = []
  let moves: { window: Win; rows: Float32Array; count: number }[] = []
  const crowd: { agentCount: number; readout: { seq: number; xz: Float32Array; window: Win }; recenter(move: { window: Win; rows: Float32Array; count: number }): void } = {
    agentCount: n,
    readout: { seq: 0, xz: truth.slice(), window: { ...win } },
    recenter(move: { window: Win; rows: Float32Array; count: number }) {
      moves.push({ window: { ...move.window }, rows: move.rows.slice(0, move.count * ROW_FLOATS), count: move.count })
    },
  }
  const bounds = travel.window.bounds
  let went = 0, made = 0, nearestSet = Infinity, nearestEdge = Infinity, time = 0
  let lastFrame: Float32Array | null = null, lastPlayers: { x: number; z: number }[] = []
  for (let s = 0; s < 3000 && travel.at.k0 < bounds.k0[1]; s++) {
    went += o.speed * o.dt
    time += o.dt
    const players = [{ x: METRO.start.x + went, z: METRO.start.z }]
    if (o.apart > 0) players.push({ x: METRO.start.x + Math.max(0, went - o.apart), z: METRO.start.z })
    // The realm plans before the crowd step; the crowd step applies what it was handed.
    travel.step(crowd as never, s + 1, () => players, () => new Set(), () => [], time)
    for (const m of moves) {
      for (let r = 0; r < m.count; r++) {
        const row = readRow(m.rows, r)
        if (row.op === OP_PLACE) { truth[2 * row.agent] = row.pos[0]; truth[2 * row.agent + 1] = row.pos[2] }
      }
      win = m.window
      made++
    }
    moves = []
    shown.push({ xz: truth.slice(), window: { ...win } })
    const frame = shown[Math.max(0, shown.length - 1 - o.late)]
    crowd.readout = { seq: s + 1, xz: frame.xz, window: frame.window }
    const f = frame.xz
    if (lastFrame) {
      for (let i = 1; i < n; i++) {
        const ax = lastFrame[2 * i], az = lastFrame[2 * i + 1], bx = f[2 * i], bz = f[2 * i + 1]
        if (ax === bx && az === bz) continue
        for (const p of [...players, ...lastPlayers]) {
          if (!isResting(ax)) nearestSet = Math.min(nearestSet, Math.hypot(ax - p.x, az - p.z))
          if (!isResting(bx)) nearestSet = Math.min(nearestSet, Math.hypot(bx - p.x, bz - p.z))
        }
      }
    }
    lastFrame = f
    lastPlayers = players
    // Where the shown window's crowd ends, along each side the map goes on past.
    const w = frame.window
    for (const p of players) {
      if (w.k0 > bounds.k0[0]) nearestEdge = Math.min(nearestEdge, p.x - (w.k0 * P - 5.6))
      if (w.k0 < bounds.k0[1]) nearestEdge = Math.min(nearestEdge, w.k0 * P + SIDE + 5.6 - p.x)
      if (w.m0 > bounds.m0[0]) nearestEdge = Math.min(nearestEdge, p.z - (w.m0 * P - 5.6))
      if (w.m0 < bounds.m0[1]) nearestEdge = Math.min(nearestEdge, w.m0 * P + SIDE + 5.6 - p.z)
    }
  }
  return { made, went, nearestSet, nearestEdge }
}

// Near a car's top speed (ring0.ts RING0.maxVelocity, 50 m/s), in steps of 1/30 s with readbacks two states late,
// and in a phone's steps of 0.1 s (LANDING_S) with readbacks three late. A lone player sees nobody set down within
// REGION_REACH, nor the crowd's end; two players sharing a screen see neither within REGION_REACH_SPLIT while some
// 230 m apart (240 m in the shorter steps), and at 320 m apart the one in front sees the crowd end 75 m or more ahead
// (crowdTravel.ts says so).
for (const [dt, late, apart, reach, edge] of [
  [1 / 30, 2, 0, REGION_REACH, REGION_REACH], [0.1, 3, 0, REGION_REACH, REGION_REACH],
  [1 / 30, 2, 240, REGION_REACH_SPLIT, REGION_REACH_SPLIT], [0.1, 3, 230, REGION_REACH_SPLIT, REGION_REACH_SPLIT], [0.1, 3, 320, REGION_REACH_SPLIT, 75],
] as const) {
  test(`${apart > 0 ? `two players ${apart} m apart` : 'a lone player'} driving at 48 m/s in ${dt === 0.1 ? '0.1 s' : '1/30 s'} steps, readbacks ${late} states late: nobody set down within ${reach} m, the crowd ending ${edge} m or more ahead`, () => {
    const r = drive({ dt, late, speed: 48, apart })
    assert.ok(r.made >= 20 && r.went > 1000, `${r.made} moves over ${r.went.toFixed(0)} m`)
    assert.ok(r.nearestSet >= reach, `someone set down or rested ${r.nearestSet.toFixed(1)} m from a player`)
    assert.ok(r.nearestEdge >= edge, `the crowd ended ${r.nearestEdge.toFixed(1)} m from a player`)
  })
}

test('someone at rest is nobody: not in the HUD count and below the floor', async () => {
  const { core, step } = await boot()
  let x = METRO.start.x
  const z = METRO.start.z
  let st = step()
  let rested = 0, woken = 0
  let last: Float32Array | null = null
  for (let s = 0; s < 400; s++) {
    x += 2.5
    st = step([{ c: 'teleport', x, z }])
    if (!st.crowdFrame) continue
    let n = 0
    for (let i = 1; i < N; i++) {
      if (away(st.crowdFrame, i)) { n++; assert.ok(isResting(st.crowdFrame[4 * i])) }
      else if (last && away(last, i)) woken++
    }
    rested = Math.max(rested, n)
    assert.equal(st.crowd.about, N - 1 - n)
    last = st.crowdFrame.slice()
  }
  assert.ok(core.travel!.at.epoch > 5)
  // The walk rests people (a window with fewer walks than the start's holds its density) and wakes some again.
  assert.ok(rested > 0, `${rested} at rest at most`)
  assert.ok(woken > 0, `${woken} woken`)
})

/** The fleet's cars as a state's poses have them. */
function carsOf(st: State, count: number) {
  return Array.from({ length: count }, (_, i) => {
    const o = i * POSE.stride
    return { i, x: st.poses[o + POSE.x], z: st.poses[o + POSE.z], heading: st.poses[o + POSE.heading], mode: MODES[st.poses[o + POSE.mode]] }
  })
}

/** The reasons a state's refused commands give. */
const refusals = (st: State) => st.events.filter((e) => e.e === 'rejected').map((e) => (e as { reason: string }).reason)

/** Beside car `c`'s driver's door, as App's showWalk 'fleet' puts the visitor (2 m out from its side). */
const besideCar = (c: { x: number; z: number; heading: number }) => ({ x: c.x + Math.cos(c.heading) * 2, z: c.z - Math.sin(c.heading) * 2 })

/** The parked car furthest from the start that a teleport beside it is a cut for, and the parked car nearest it. */
function farAndNearCars(st: State, t: NonNullable<Booted['core']['travel']>, count: number) {
  const parked = carsOf(st, count).filter((c) => c.mode === 'parked')
  const from = (c: { x: number; z: number }) => Math.hypot(c.x - METRO.start.x, c.z - METRO.start.z)
  const far = parked.filter((c) => t.isJump(c.x, c.z)).sort((a, b) => from(b) - from(a))[0]
  const near = parked.sort((a, b) => from(a) - from(b))[0]
  assert.ok(far && near && far.i !== near.i, 'a far parked car and a near one')
  return { far, near }
}

test('a door asked for while a teleport is held opens where it lands (the first walk\'s car step), never where the player was', async () => {
  const CARS = 48
  for (const latency of [0, 2]) {
    const { core, step } = await boot({ cars: CARS, gpu: true, latency })
    const t = core.travel!
    let st = step()
    // The parked car furthest from the start that a teleport beside it is a cut for.
    const parked = carsOf(st, CARS).filter((c) => c.mode === 'parked' && t.isJump(c.x, c.z))
    assert.ok(parked.length > 0, 'a parked car a teleport is held for')
    const car = parked.sort((a, b) => Math.hypot(b.x - METRO.start.x, b.z - METRO.start.z) - Math.hypot(a.x - METRO.start.x, a.z - METRO.start.z))[0]
    // Beside its driver's door, as App's showWalk 'fleet' puts the visitor (2 m out from its side).
    const side = { x: Math.cos(car.heading), z: -Math.sin(car.heading) }
    const to = { x: car.x + side.x * 2, z: car.z + side.z * 2 }
    assert.ok(Math.hypot(to.x - car.x, to.z - car.z) < ENTER_RANGE)
    st = step([{ c: 'teleport', x: to.x, z: to.z }])
    assert.ok(t.landing, 'held for the cut')
    // The door, a step later: the player has not arrived.
    st = step([{ c: 'interact' }])
    const doors: { e: string; index?: number }[] = []
    let landed = -1
    for (let s = 0; s < 3 / DT && st.driving < 0; s++) {
      doors.push(...(st.events.filter((e) => e.e === 'entered') as { e: string; index: number }[]))
      if (landed < 0 && Math.hypot(st.avatar.x - to.x, st.avatar.z - to.z) < 1) landed = s
      if (landed < 0) assert.equal(st.driving, -1, 'no door opens before they land')
      st = step()
    }
    doors.push(...(st.events.filter((e) => e.e === 'entered') as { e: string; index: number }[]))
    assert.ok(landed >= 0, `latency ${latency}: landed`)
    assert.equal(st.driving, car.i, `latency ${latency}: in the car they were taken to (${JSON.stringify(doors)})`)
    assert.deepEqual(doors.map((d) => d.index), [car.i])
  }
})

test('on a shared screen, Visit takes everyone together: all held, the crowd cut round them, all landing in the step whose frame first shows it', async () => {
  const second = { x: METRO.start.x + 20, z: METRO.start.z }
  const { core, step } = await boot({ spawns: [second], gpu: true })
  const t = core.travel!
  let st = step()
  const to = farSpot(core)
  const beside = { x: to.x + 1.5, z: to.z }
  // A party that does not name every other player, or names a spot far off, is refused and takes nobody.
  st = step([{ c: 'teleport', x: to.x, z: to.z, party: [] }])
  st = step([{ c: 'teleport', x: to.x, z: to.z, party: [{ x: to.x + 40, z: to.z }] }])
  assert.equal(t.landing, null)
  assert.ok(Math.hypot(st.avatar.x - METRO.start.x, st.avatar.z - METRO.start.z) < 5)
  const w = new Watch()
  st = step([{ c: 'teleport', x: to.x, z: to.z, party: [beside] }])
  assert.deepEqual(t.landing, { x: to.x, z: to.z, party: [beside] })
  let held = 0
  while (Math.hypot(st.avatars[0].x - to.x, st.avatars[0].z - to.z) > 1) {
    assert.ok(Math.hypot(st.avatars[0].x - METRO.start.x, st.avatars[0].z - METRO.start.z) < 5, 'player 1 held where they were')
    assert.ok(Math.hypot(st.avatars[1].x - second.x, st.avatars[1].z - second.z) < 5, 'player 2 too')
    w.check(st, HIDE_SPLIT, 'held')
    st = step()
    held++
    assert.ok(held * DT < LANDING_S, 'lands')
  }
  assert.ok(Math.hypot(st.avatars[1].x - beside.x, st.avatars[1].z - beside.z) < 1, 'player 2 lands beside player 1, in the same step')
  assert.ok(near(st.crowdFrame!, to.x, to.z, 150) > 40, 'among people')
  assert.equal(near(w.last!, to.x, to.z, 150), 0, 'the frame before had nobody there')
  const after = new Watch()
  after.check(st, 0, 'landed')
  for (let s = 0; s < 60; s++) after.check(step(), HIDE_SPLIT, `after ${s}`)
  // Without a travelling window (the city, or a region whose crowd stays put) the party goes at once.
  const city = await boot({ spawns: [second], map: false })
  const went = city.step([{ c: 'teleport', x: to.x, z: to.z, party: [beside] }])
  assert.ok(Math.hypot(went.avatars[0].x - to.x, went.avatars[0].z - to.z) < 1 && Math.hypot(went.avatars[1].x - beside.x, went.avatars[1].z - beside.z) < 1)
})

test('a driven car is never put back past the crowd\'s window (its driver would stand where nobody walks); nearer, or a car nobody drives, it is', async () => {
  const CARS = 48
  const { core, step } = await boot({ cars: CARS })
  const t = core.travel!
  let st = step()
  const near0 = carsOf(st, CARS).filter((c) => c.mode === 'parked').sort((a, b) => Math.hypot(a.x - METRO.start.x, a.z - METRO.start.z) - Math.hypot(b.x - METRO.start.x, b.z - METRO.start.z))[0]
  const side = { x: Math.cos(near0.heading), z: -Math.sin(near0.heading) }
  step([{ c: 'teleport', x: near0.x + side.x * 2, z: near0.z + side.z * 2 }])
  for (let s = 0; s < 10 && st.driving < 0; s++) st = step(s === 1 ? [{ c: 'interact' }] : [])
  assert.equal(st.driving, near0.i, 'at the wheel')
  const to = farSpot(core)
  assert.ok(t.isJump(to.x, to.z))
  st = step([{ c: 'recover', i: near0.i, x: to.x, z: to.z, heading: 0 }])
  const refused = st.events.find((e) => e.e === 'rejected') as { reason: string } | undefined
  assert.ok(refused && /has a driver, who would be taken past the crowd's window/.test(refused.reason), JSON.stringify(st.events))
  assert.ok(Math.hypot(st.poses[near0.i * POSE.stride + POSE.x] - to.x, st.poses[near0.i * POSE.stride + POSE.z] - to.z) > 500, 'the car stays')
  // Put back where it is (righted): taken.
  const here = { x: st.poses[near0.i * POSE.stride + POSE.x], z: st.poses[near0.i * POSE.stride + POSE.z] }
  st = step([{ c: 'recover', i: near0.i, x: here.x, z: here.z, heading: 0 }])
  assert.equal(st.events.filter((e) => e.e === 'rejected').length, 0, JSON.stringify(st.events))
  // A car nobody drives, far off: taken (it is no player's anchor).
  const other = carsOf(st, CARS).find((c) => c.i !== near0.i && c.mode === 'parked')!
  st = step([{ c: 'recover', i: other.i, x: to.x, z: to.z, heading: 0 }])
  assert.equal(st.events.filter((e) => e.e === 'rejected').length, 0, JSON.stringify(st.events))
})

test('a door asked for on the way somewhere is dropped by a later teleport of theirs, which would take them out of that car again: they end on foot where it takes them, as without a travelling window', async () => {
  const CARS = 48
  const ends: { driving: number; off: number; entered: number[] }[] = []
  for (const map of [true, false]) {
    const { core, step } = await boot({ cars: CARS, gpu: true, latency: 1, map })
    const t = core.travel ?? (await boot({ cars: CARS, gpu: true, latency: 1 })).core.travel!
    let st = step()
    const { far, near } = farAndNearCars(st, t, CARS)
    const a = besideCar(far), b = besideCar(near)
    // One batch: beside the far car, its door, then beside the near one.
    st = step([{ c: 'teleport', x: a.x, z: a.z }, { c: 'interact' }, { c: 'teleport', x: b.x, z: b.z }])
    const entered: number[] = []
    for (let s = 0; s < 90; s++) {
      for (const e of st.events) if (e.e === 'entered') entered.push((e as { index: number }).index)
      st = step()
    }
    ends.push({ driving: st.driving, off: Math.hypot(st.avatar.x - b.x, st.avatar.z - b.z), entered })
  }
  const [travelled, city] = ends
  assert.equal(travelled.driving, -1, `on foot (${JSON.stringify(ends)})`)
  assert.equal(city.driving, -1, 'on foot without a travelling window too')
  assert.ok(travelled.off < 1 && city.off < 1, `beside the near car: ${JSON.stringify(ends)}`)
  assert.deepEqual(travelled.entered, [], 'no door opened at the near car')
})

test('a door asked for right after a near teleport that waits for a move on its way opens where it lands', async () => {
  const CARS = 48
  for (const latency of [2, 6]) {
    const { core, host, step } = await boot({ cars: CARS, gpu: true, latency })
    const t = core.travel!
    let st = step()
    const car = carsOf(st, CARS).filter((c) => c.mode === 'parked').sort((a, b) => Math.hypot(a.x - METRO.start.x, a.z - METRO.start.z) - Math.hypot(b.x - METRO.start.x, b.z - METRO.start.z))[0]
    const to = besideCar(car)
    // Walk somewhere the window follows to, but whose next window still holds the car within a step's reach.
    let found = false
    for (let a = 0; a < 16 && !found; a++) {
      for (let r = 40; r <= 200 && !found; r += 10) {
        const q = { x: METRO.start.x + r * Math.cos((a * Math.PI) / 8), z: METRO.start.z + r * Math.sin((a * Math.PI) / 8) }
        if (t.isJump(q.x, q.z)) continue
        const next = t.window.follow(t.at, q)
        if (next === t.at) continue
        const there = t.window.recentre(to)
        if (Math.abs(there.k0 - next.k0) > 1 || Math.abs(there.m0 - next.m0) > 1) continue
        st = step([{ c: 'teleport', x: q.x, z: q.z }])
        for (let s = 0; s < 10 && !t.inFlight(host); s++) st = step()
        found = t.inFlight(host)
      }
    }
    assert.ok(found, `latency ${latency}: a move on its way`)
    assert.equal(t.isJump(to.x, to.z), false, 'beside the car is within reach')
    st = step([{ c: 'teleport', x: to.x, z: to.z }])
    assert.ok(Math.hypot(st.avatar.x - to.x, st.avatar.z - to.z) > 1, 'the teleport waits')
    st = step([{ c: 'interact' }])
    const entered: number[] = []
    for (let s = 0; s < 60; s++) {
      for (const e of st.events) if (e.e === 'entered') entered.push((e as { index: number }).index)
      st = step()
    }
    assert.deepEqual(entered, [car.i], `latency ${latency}: the car beside where they landed`)
    assert.equal(st.driving, car.i)
  }
})

test('on a shared screen, nobody a Visit holds is taken anywhere alone: their own teleports are refused, before its cut is planned and while it is on its way, and everyone lands at the party\'s spots among people', async () => {
  const second = { x: METRO.start.x + 20, z: METRO.start.z }
  const { core, gpu, step } = await boot({ spawns: [second], gpu: true, latency: 2 })
  const t = core.travel!
  let st = step()
  const to = farSpot(core)
  const beside = { x: to.x + 1.5, z: to.z }
  st = step([{ c: 'teleport', x: to.x, z: to.z, party: [beside] }])
  assert.ok(t.landing, 'held')
  const alone = [{ c: 'teleport', x: METRO.start.x + 3, z: METRO.start.z }, { c: 'teleport', player: 1, x: second.x + 3, z: second.z }]
  st = step(alone)
  assert.equal(refusals(st).filter((r) => /player [12] is on the way somewhere with the others/.test(r)).length, 2, JSON.stringify(st.events))
  // Once its cut is on its way, too.
  let s = 0
  while (!t.inFlight(gpu!) && t.landing && s++ < 60) st = step()
  assert.ok(t.landing && t.inFlight(gpu!), 'the cut is on its way')
  st = step(alone)
  assert.equal(refusals(st).filter((r) => /is on the way somewhere with the others/.test(r)).length, 2, JSON.stringify(st.events))
  while (t.landing && s++ < 120) st = step()
  assert.ok(Math.hypot(st.avatars[0].x - to.x, st.avatars[0].z - to.z) < 1 && Math.hypot(st.avatars[1].x - beside.x, st.avatars[1].z - beside.z) < 1, 'both where the Visit took them')
  const w = new Watch()
  w.check(st, 0, 'landed')
  for (let k = 0; k < 60; k++) w.check(st = step(), HIDE_SPLIT, `after ${k}`)
  for (const p of st.avatars) assert.ok(near(st.crowdFrame ?? w.last!, p.x, p.z, 150) > 40, 'among people')
})

test('a Visit held while a move is on its way drops the teleports that were waiting for it: everyone lands at the party\'s spots', async () => {
  const second = { x: METRO.start.x + 20, z: METRO.start.z }
  const { core, host, step } = await boot({ spawns: [second], gpu: true, latency: 4 })
  const t = core.travel!
  let x = METRO.start.x
  const z = METRO.start.z
  let st = step()
  for (let s = 0; t.at.epoch === 0 && s < 600; s++) { x += 2.5; st = step([{ c: 'teleport', x, z }, { c: 'teleport', player: 1, x: x + 20, z }]) }
  assert.ok(t.inFlight(host), 'a move on its way')
  // Player 2 steps back 30 m: their teleport waits for the move.
  const back = { x: st.avatars[1].x - 30, z: st.avatars[1].z }
  st = step([{ c: 'teleport', player: 1, x: back.x, z: back.z }])
  assert.ok(Math.hypot(st.avatars[1].x - back.x, st.avatars[1].z - back.z) > 1, 'it waits')
  const to = farSpot(core)
  const beside = { x: to.x + 1.5, z: to.z }
  st = step([{ c: 'teleport', x: to.x, z: to.z, party: [beside] }])
  assert.ok(t.landing, 'held')
  for (let s = 0; t.landing && s < 200; s++) st = step()
  assert.ok(Math.hypot(st.avatars[1].x - beside.x, st.avatars[1].z - beside.z) < 1, `player 2 beside player 1, not at the spot they asked for before (${st.avatars[1].x.toFixed(1)}, ${st.avatars[1].z.toFixed(1)})`)
  for (let s = 0; s < 30; s++) st = step()
  assert.ok(Math.hypot(st.avatars[1].x - beside.x, st.avatars[1].z - beside.z) < 1, 'and still there a second on')
  assert.ok(near(st.crowdFrame!, st.avatars[1].x, st.avatars[1].z, 150) > 40, 'among people')
})

test('a party is taken only from player 1, with one spot for each other player, each within a few metres of player 1\'s along either axis', async () => {
  const second = { x: METRO.start.x + 20, z: METRO.start.z }, third = { x: METRO.start.x + 10, z: METRO.start.z + 5 }
  const to2 = (await boot({ spawns: [second] }))
  const to = farSpot(to2.core)
  const cases: [string, BootOpts, unknown[], RegExp][] = [
    ['three players, one spot', { spawns: [second, third] }, [{ c: 'teleport', x: to.x, z: to.z, party: [{ x: to.x + 1.5, z: to.z }] }], /each of the 2 other players/],
    ['two players, two spots', { spawns: [second] }, [{ c: 'teleport', x: to.x, z: to.z, party: [{ x: to.x + 1.5, z: to.z }, { x: to.x - 1.5, z: to.z }] }], /each of the 1 other players/],
    ['a spot 40 m off along z', { spawns: [second] }, [{ c: 'teleport', x: to.x, z: to.z, party: [{ x: to.x, z: to.z + 40 }] }], /party\[0\] stands more than/],
    ['a spot 40 m off along x', { spawns: [second] }, [{ c: 'teleport', x: to.x, z: to.z, party: [{ x: to.x + 40, z: to.z }] }], /party\[0\] stands more than/],
    ['a party from player 2', { spawns: [second] }, [{ c: 'teleport', player: 1, x: second.x + 30, z: second.z, party: [{ x: second.x + 31.5, z: second.z }] }], /only player 1 takes the others along/],
  ]
  for (const [label, opts, cmds, why] of cases) {
    const { core, step } = await boot({ ...opts, gpu: true })
    const was = step().avatars.map((a) => ({ x: a.x, z: a.z }))
    let st = step(cmds)
    assert.ok(refusals(st).some((r) => why.test(r)), `${label}: ${JSON.stringify(st.events)}`)
    assert.equal(core.travel!.landing, null, `${label}: nobody held`)
    for (let s = 0; s < 10; s++) st = step()
    st.avatars.forEach((a, k) => assert.ok(Math.hypot(a.x - was[k].x, a.z - was[k].z) < 5, `${label}: player ${k + 1} stays`))
    assert.equal(core.halted, false, `${label}: the realm runs on`)
  }
})

test('on a shared screen, a door player 2 asks for while a Visit holds them opens where they land', async () => {
  const CARS = 48
  for (const latency of [0, 2]) {
    const second = { x: METRO.start.x + 4, z: METRO.start.z }
    const { core, step } = await boot({ cars: CARS, gpu: true, latency, spawns: [second] })
    const t = core.travel!
    let st = step()
    const { far } = farAndNearCars(st, t, CARS)
    const p2 = besideCar(far)
    const p1 = { x: p2.x + Math.cos(far.heading) * 1.5, z: p2.z - Math.sin(far.heading) * 1.5 }
    st = step([{ c: 'teleport', x: p1.x, z: p1.z, party: [p2] }])
    assert.ok(t.landing, 'held')
    st = step([{ c: 'interact', player: 1 }])
    const entered: number[] = []
    let landed = false
    for (let s = 0; s < 90; s++) {
      for (const e of st.events) if (e.e === 'entered') entered.push((e as { index: number }).index)
      landed ||= Math.hypot(st.avatars[1].x - p2.x, st.avatars[1].z - p2.z) < 1
      if (!landed) assert.equal(st.drivings[1], -1, 'no door opens before they land')
      st = step()
    }
    assert.deepEqual(entered, [far.i], `latency ${latency}`)
    assert.equal(st.drivings[1], far.i, `latency ${latency}: player 2 at the wheel of the car they were taken to`)
  }
})

test('a driven car is not put back while its driver is on the way somewhere, nor moved while the window\'s move is on its way; player 2\'s no further than player 1\'s', async () => {
  const CARS = 48
  // Player 1 at the wheel of the nearest parked car, then teleported far: held, still at the wheel.
  {
    const { core, gpu, step } = await boot({ cars: CARS, gpu: true, latency: 2 })
    const t = core.travel!
    let st = step()
    const { near: car } = farAndNearCars(st, t, CARS)
    const side = besideCar(car)
    step([{ c: 'teleport', x: side.x, z: side.z }])
    for (let s = 0; s < 10 && st.driving < 0; s++) st = step(s === 1 ? [{ c: 'interact' }] : [])
    assert.equal(st.driving, car.i, 'at the wheel')
    for (let s = 0; s < 30; s++) st = step()
    const to = farSpot(core)
    st = step([{ c: 'teleport', x: to.x, z: to.z }])
    assert.ok(t.landing, 'held')
    for (let s = 0; s < 60 && !t.inFlight(gpu!); s++) st = step()
    assert.ok(t.landing && t.inFlight(gpu!), 'the cut is on its way')
    // At the destination (within the cut's window), or righted where it stands: both refused.
    const here = { x: st.poses[car.i * POSE.stride + POSE.x], z: st.poses[car.i * POSE.stride + POSE.z] }
    st = step([{ c: 'recover', i: car.i, x: to.x + 30, z: to.z, heading: 0 }, { c: 'recover', i: car.i, x: here.x, z: here.z, heading: 0 }])
    assert.equal(refusals(st).filter((r) => /driver is on the way somewhere/.test(r)).length, 2, JSON.stringify(st.events))
    for (let s = 0; s < 120 && t.landing; s++) st = step()
    assert.ok(Math.hypot(st.avatar.x - to.x, st.avatar.z - to.z) < 1 && st.driving === -1, 'landed on foot')
    assert.ok(Math.hypot(st.poses[car.i * POSE.stride + POSE.x] - to.x, st.poses[car.i * POSE.stride + POSE.z] - to.z) > 500, 'the car stayed where it was')
  }
  // At the wheel, put back a few metres on each step: taken while no move is on its way, refused while one is.
  {
    const { core, host, step } = await boot({ cars: CARS, latency: 3 })
    const t = core.travel!
    let st = step()
    const { near: car } = farAndNearCars(st, t, CARS)
    const side = besideCar(car)
    step([{ c: 'teleport', x: side.x, z: side.z }])
    for (let s = 0; s < 10 && st.driving < 0; s++) st = step(s === 1 ? [{ c: 'interact' }] : [])
    assert.equal(st.driving, car.i, 'at the wheel')
    let cx = st.poses[car.i * POSE.stride + POSE.x]
    const cz = st.poses[car.i * POSE.stride + POSE.z]
    let taken = 0, waited = 0
    for (let s = 0; s < 240; s++) {
      const moving = t.inFlight(host)
      st = step([{ c: 'recover', i: car.i, x: cx + 1.5, z: cz, heading: Math.PI / 2 }])
      const no = refusals(st)
      if (moving) {
        assert.ok(no.some((r) => /window is on its way round car/.test(r)), `step ${s}: ${JSON.stringify(no)}`)
        waited++
      } else {
        assert.deepEqual(no, [], `step ${s}`)
        cx += 1.5
        taken++
      }
    }
    assert.ok(t.at.epoch >= 3, `${t.at.epoch} moves`)
    assert.ok(taken > 100 && waited > 0, `${taken} taken, ${waited} refused while a move was on its way`)
  }
  // Player 2 at the wheel: put back past the window, refused as player 1's would be.
  {
    const second = { x: METRO.start.x + 4, z: METRO.start.z }
    const { core, step } = await boot({ cars: CARS, spawns: [second] })
    const t = core.travel!
    let st = step()
    const { near: car } = farAndNearCars(st, t, CARS)
    const side = besideCar(car)
    step([{ c: 'teleport', player: 1, x: side.x, z: side.z }])
    for (let s = 0; s < 10 && st.drivings[1] < 0; s++) st = step(s === 1 ? [{ c: 'interact', player: 1 }] : [])
    assert.equal(st.drivings[1], car.i, 'player 2 at the wheel')
    const to = farSpot(core)
    st = step([{ c: 'recover', i: car.i, x: to.x, z: to.z, heading: 0 }])
    assert.ok(refusals(st).some((r) => /has a driver, who would be taken past the crowd's window/.test(r)), JSON.stringify(st.events))
    assert.ok(Math.hypot(st.poses[car.i * POSE.stride + POSE.x] - to.x, st.poses[car.i * POSE.stride + POSE.z] - to.z) > 500, 'the car stays')
  }
})

test('with the fleet on the streets, nobody the window sets down stands in a car\'s footprint, every car under way near them is held and slows, and no car pushes or nudges anyone', async () => {
  const CARS = 48
  const latency = 2
  const { core, host, gpu, step } = await boot({ cars: CARS, latency, gpu: true })
  const t = core.travel!
  // Every plan the window hands the crowd, with the cars it asked the realm to hold.
  type Move = Parameters<NonNullable<Host['recenter']>>[0]
  const plans: { rows: Float32Array; count: number; hold: readonly number[] }[] = []
  let made: { rows: Float32Array; count: number } | null = null
  const recenter = host.recenter!
  Object.defineProperty(gpu, 'recenter', { value: (move: Move) => { made = { rows: move.rows.slice(0, move.count * ROW_FLOATS), count: move.count }; recenter(move) } })
  const plan = t.step.bind(t)
  Object.assign(t, {
    step: (...a: Parameters<typeof t.step>) => {
      const hold = plan(...a)
      if (made) plans.push({ ...made, hold })
      made = null
      return hold
    },
  })
  const nudges = () => host.readout!.stats.nudges
  let st = step()
  const before = nudges()
  const z = METRO.start.z
  let x = METRO.start.x
  // East 400 m, west 800 m, back to the start, then a cut far off and one back.
  const route = [...Array.from({ length: 160 }, () => 2.5), ...Array.from({ length: 320 }, () => -2.5), ...Array.from({ length: 160 }, () => 2.5)]
  const far = farSpot(core)
  const cmds: unknown[][] = [...route.map((dx) => [{ c: 'teleport', x: (x += dx), z }]), [{ c: 'teleport', x: far.x, z: far.z }], ...Array.from({ length: 90 }, () => []), [{ c: 'teleport', x: METRO.start.x, z }], ...Array.from({ length: 90 }, () => [])]
  let seen = 0, set = 0, held = 0
  const slowing: { j: number; v0: number; due: number }[] = []
  for (let s = 0; s < cmds.length; s++) {
    st = step(cmds[s])
    const cars = carsOf(st, CARS).map((c) => ({ ...c, speed: st.poses[c.i * POSE.stride + POSE.speed], halfWidth: CAR.halfWidth, halfLength: CAR.halfLength, curvature: 0 }))
    // A plan made this step: the cars stand where its state has them (planned after the step's physics).
    for (; seen < plans.length; seen++) {
      const p = plans[seen]
      for (let r = 0; r < p.count; r++) {
        const row = readRow(p.rows, r)
        if (row.op !== OP_PLACE || isResting(row.pos[0])) continue
        const px = row.pos[0], pz = row.pos[2]
        set++
        for (const c of cars) {
          assert.ok(!inFootprint(c, px, pz, CAR_PAD), `step ${s}: ${row.agent} set down in car ${c.i}'s footprint`)
          if (Math.abs(c.speed) > STANDING && Math.hypot(c.x - px, c.z - pz) < CAR_CLEAR) {
            assert.ok(p.hold.includes(c.i), `step ${s}: car ${c.i} under way ${Math.hypot(c.x - px, c.z - pz).toFixed(1)} m from ${row.agent}, not held`)
          }
        }
      }
      for (const j of p.hold) {
        held++
        const v0 = Math.abs(st.poses[j * POSE.stride + POSE.speed])
        if (v0 > 2 * STANDING) slowing.push({ j, v0, due: s + latency + 2 })
      }
    }
    // A held car brakes until a reading taken after the plan lands.
    for (const w of slowing.filter((w) => w.due === s)) assert.ok(Math.abs(st.poses[w.j * POSE.stride + POSE.speed]) < w.v0, `step ${s}: held car ${w.j} did not slow from ${w.v0.toFixed(2)} m/s`)
    // Nobody stands inside a car's body.
    const pos = host.state.pos
    for (let i = 1; i < N; i++) {
      if (pos[4 * i + 1] < REST_FLOOR) continue
      for (const c of cars) assert.ok(!inFootprint(c, pos[4 * i], pos[4 * i + 2], 0), `step ${s}: ${i} inside car ${c.i}`)
    }
  }
  assert.ok(t.at.epoch >= 30, `${t.at.epoch} moves`)
  assert.ok(set > 1000 && held > 0 && slowing.length > 0, `${set} set down, ${held} cars held, ${slowing.length} of them under way`)
  assert.equal(nudges() - before, 0, 'no car nudged anyone')
})
