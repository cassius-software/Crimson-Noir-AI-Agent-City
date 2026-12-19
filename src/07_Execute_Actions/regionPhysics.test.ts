// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It proves a surveyed region in real Rapier, built the way the worker builds it
 * (physics.ts regionColliders from regionWorld.ts regionPhysics):
 * - the avatar stands on the region's 100 m ground tiles at its skin, far from the origin, and never sinks;
 * - a building's walls stop it, at any angle, from outside, and a courtyard's walls from inside;
 * - the lake's shoreline stops it, the region's edge stops it, and a street between buildings does not;
 * - a workplace's room (interiors.ts, as a generated region holds them: regionWorld.ts hollowLots) is solid as in
 *   the city: its back wall stops the avatar and its doorway lets it in; and the hollowed pack has no wall left on a
 *   room's lot;
 * - the core audits a region against a slab that holds it, not the city's;
 * - the worker's door refuses a malformed region, malformed workplaces, malformed shops and malformed homes each with
 *   its own reason, and a region's homes are the ones its core takes furniture for.
 * What breaks if it is removed? The avatar could walk through surveyed buildings, into the lake or off the map.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { REGION_FORMAT, polygons, pushPolygon, type RegionPack } from '../01_Initialize_World/region/pack.ts'
import type { Pt } from '../01_Initialize_World/region/clip.ts'
import { regionPlacement } from '../01_Initialize_World/region/placement.ts'
import { doorDir, toLocal, toWorld, workplacesAt } from '../01_Initialize_World/interiors.ts'
import { ZONE, generateLakefront } from '../01_Initialize_World/lakefront.ts'
import { packOf } from '../01_Initialize_World/lakefrontPack.ts'
import { Physics } from './physics.ts'
import { Avatar } from './player.ts'
import { SimCore } from './simCore.ts'
import type { SimInit } from './simProtocol.ts'
import { cityStreetGrid } from '../01_Initialize_World/region/streets.ts'
import { createSimHost } from './simHost.ts'
import { homeFrames, homesAt } from '../01_Initialize_World/properties.ts'

// Vite's `?raw` import, for Node (crowdCompute.test.ts's hook): the world's rain mode (01_Initialize_World/
// matrixMode.ts) imports its WGSL that way, so the modules that take it are imported once the hook is in place.
registerHooks({
  load(url, context, nextLoad) {
    if (!url.endsWith('.wgsl?raw')) return nextLoad(url, context)
    const text = readFileSync(fileURLToPath(url.slice(0, -'?raw'.length)), 'utf8')
    return { format: 'module', source: `export default ${JSON.stringify(text)}`, shortCircuit: true }
  },
})
const { hollowLots, layoutOf, regionPhysics } = await import('../01_Initialize_World/region/regionWorld.ts')

const H = 1 / 60

/** A small region: a 20 m square tower, a rotated block with a courtyard, a lake along the south, 400 × 300 m. */
function pack(): RegionPack {
  const buildings = { ...polygons(), height: [] as number[], kind: [] as number[] }
  const square = (cx: number, cz: number): Pt[] => [[cx - 10, cz - 10], [cx + 10, cz - 10], [cx + 10, cz + 10], [cx - 10, cz + 10]]
  pushPolygon(buildings, [square(0, 0)]); buildings.height.push(600); buildings.kind.push(0)
  const rot = (x: number, z: number): Pt => [100 + x * Math.cos(0.6) - z * Math.sin(0.6), 20 + x * Math.sin(0.6) + z * Math.cos(0.6)]
  const outer = [rot(-15, -15), rot(15, -15), rot(15, 15), rot(-15, 15)]
  const court = [rot(-6, -6), rot(-6, 6), rot(6, 6), rot(6, -6)]
  pushPolygon(buildings, [outer, court]); buildings.height.push(150); buildings.kind.push(0)
  const water = { ...polygons(), kind: [] as number[], name: [] as number[] }
  pushPolygon(water, [[[-150, 80], [150, 80], [150, 150], [-150, 150]]]); water.kind.push(0); water.name.push(0)
  return {
    format: REGION_FORMAT, name: 'Testmere', grid: { lon0: 0, lat0: 0, k0: 1 }, bounds: { x0: -200, z0: -150, x1: 200, z1: 150 },
    attribution: ['test'], names: [''], roads: { cls: [], lanes: [], flow: [], name: [], start: [0], xz: [] }, water, buildings,
  }
}

const p = pack()
const L = layoutOf(p)
const at = (x: number, z: number) => ({ x: x + L.offset.x, z: z + L.offset.z })

async function world(focus = at(0, 0)) {
  const physics = await Physics.create([], { lamps: [], trees: [], signals: [] }, regionPhysics(p, L))
  physics.streamAt(focus.x, focus.z)
  return physics
}

/** Walks an avatar from (x, z) in the pack's frame with velocity (vx, vz) for `seconds`; returns where it ends (pack frame). */
async function walk(x: number, z: number, vx: number, vz: number, seconds: number) {
  const physics = await world()
  const s = at(x, z)
  const a = new Avatar(physics, s.x, s.z)
  let feetMax = -Infinity, feetMin = Infinity
  for (let i = 0; i < seconds * 60; i++) {
    physics.step(H, (h) => a.move(vx, vz, h))
    const feet = a.body.translation().y - a.person.halfHeight - a.person.radius
    if (i > 20) { feetMax = Math.max(feetMax, feet); feetMin = Math.min(feetMin, feet) }
  }
  return { x: a.x - L.offset.x, z: a.z - L.offset.z, feetMin, feetMax, physics }
}

test('layout: the region sits clear of the procedural grid, its bounds shifted with it', () => {
  assert.deepEqual(L.bounds, { x0: 2000, z0: 2000, x1: 2400, z1: 2300 })
  const phys = regionPhysics(p, L)
  // Walls: 4 of the tower, 4 + 4 of the block and its courtyard, the lake's north, west and east shores (its south
  // side lies along the region's edge, which is no shore), and the region's four edges.
  assert.equal(phys.walls.length / 5, 4 + 8 + 3 + 4)
})

test('real Rapier: standing and walking on the region ground far from the origin, the feet stay at the skin', async () => {
  const r = await walk(-150, -100, 2, 0, 4)
  assert.ok(r.x > -143, `walked east: x ${r.x.toFixed(2)}`)
  assert.ok(r.feetMin > 0.012 && r.feetMax < 0.04, `feet ${r.feetMin.toFixed(3)}..${r.feetMax.toFixed(3)} m`)
  const c = r.physics.region!
  assert.ok(c.ground >= 6 && c.wallTiles >= 1 && c.walls === 19 && c.builtTiles === c.wallTiles && c.builtWalls >= 19, JSON.stringify(c))
})

test('real Rapier: the tower\'s wall stops the avatar at its face; the rotated block\'s walls and courtyard too', async () => {
  const west = await walk(-30, 0, 2, 0, 12)
  assert.ok(west.x > -10.5 && west.x < -10.2, `stopped at the west face (x = −10): ${west.x.toFixed(3)}`)
  // Into the rotated block along +x at z = 20: its surface there is at some x < 100; the avatar must stop outside.
  const block = await walk(60, 20, 2, 0, 20)
  const insideBlock = (x: number, z: number) => {
    const dx = x - 100, dz = z - 20
    const u = dx * Math.cos(0.6) + dz * Math.sin(0.6), v = -dx * Math.sin(0.6) + dz * Math.cos(0.6)
    return Math.max(Math.abs(u), Math.abs(v)) < 15
  }
  assert.ok(!insideBlock(block.x, block.z), `never entered the block: (${block.x.toFixed(2)}, ${block.z.toFixed(2)})`)
  assert.ok(block.x > 75, `reached the block: x ${block.x.toFixed(2)}`)
  // From inside the courtyard it cannot walk out through the walls.
  const court = await walk(100, 20, 1.5, 0.4, 12)
  const dx = court.x - 100, dz = court.z - 20
  const u = dx * Math.cos(0.6) + dz * Math.sin(0.6), v = -dx * Math.sin(0.6) + dz * Math.cos(0.6)
  assert.ok(Math.max(Math.abs(u), Math.abs(v)) < 6, `still in the courtyard: (${u.toFixed(2)}, ${v.toFixed(2)})`)
})

test('real Rapier: the lake\'s shore and the region\'s edge stop the avatar; open ground between does not', async () => {
  const shore = await walk(-100, 40, 0, 2, 30)
  assert.ok(shore.z < 80 && shore.z > 79.3, `stopped at the shoreline (z = 80): ${shore.z.toFixed(3)}`)
  const north = await walk(-100, -120, 0, -2, 30)
  assert.ok(north.z > -150 && north.z < -149.3, `stopped at the region's edge (z = −150): ${north.z.toFixed(3)}`)
  const street = await walk(-100, 0, 2, 0, 20)
  assert.ok(Math.abs(street.x - -60) < 1, `open ground, 40 m in 20 s: ${street.x.toFixed(2)}`)
})

test('real Rapier: a workplace in a region is solid as in the city: its back wall stops the avatar, its doorway lets it in', async () => {
  // A room on the lot south-west of the tower, its doorway facing +z: its boxes are the colliders the worker builds
  // beside the region's walls.
  const [room] = workplacesAt([{ kind: 'roboticsLab', k: 52, m: 52, side: 0 }])
  const boxes = [...room.shell, ...room.furniture].map((b) => b.box)
  const d = doorDir(room.side)
  const walkU = async (u: number, speed: number, seconds: number) => {
    const physics = await Physics.create(boxes, { lamps: [], trees: [], signals: [] }, regionPhysics(p, L))
    const s = toWorld(room, u, 0)
    physics.streamAt(s.x, s.z)
    const a = new Avatar(physics, s.x, s.z)
    for (let i = 0; i < seconds * 60; i++) physics.step(H, (h) => a.move(speed * d.x, speed * d.z, h))
    return toLocal(room, a.x, a.z)
  }
  // From the street behind towards the doorway: the back wall's outer face is at u = −13.
  const back = await walkU(-20, 2, 8)
  assert.ok(back.u > -13.5 && back.u < -13.2, `stopped at the back wall: u ${back.u.toFixed(3)}`)
  // From the street in front, in through the doorway past the glass (its inner face at u = 12.5), to the hub.
  const door = await walkU(20, -2, 4.5)
  assert.ok(door.u < 12 && door.u > 9 && Math.abs(door.v) < 0.5, `in through the doorway: (${door.u.toFixed(2)}, ${door.v.toFixed(2)})`)
})

test('the hollowed pack walls nothing on a room\'s lot, and with no lots it walls as the pack does', () => {
  const pack = packOf(generateLakefront(1337, 64), ZONE.metropolis)
  const layout = layoutOf(pack)
  const lots = regionPlacement(pack, layout, 1337)!.workplaces
  assert.equal(lots.length, 16)
  const before = regionPhysics(pack, layout).walls
  const walls = regionPhysics(hollowLots(pack, layout, lots).pack, layout).walls
  assert.ok(walls.length < before.length, `${before.length / 5} walls, ${walls.length / 5} hollowed`)
  for (let k = 0; k < walls.length; k += 5) {
    for (const [x, z] of [[walls[k], walls[k + 1]], [walls[k + 2], walls[k + 3]]]) {
      for (const l of lots) assert.ok(!(Math.abs(x - (l.k + 0.5) * 40) < 13 && Math.abs(z - (l.m + 0.5) * 40) < 13), `a wall at (${x}, ${z}) on lot ${l.k},${l.m}`)
    }
  }
  assert.deepEqual(regionPhysics(hollowLots(pack, layout, []).pack, layout).walls, before)
})

test('streaming: only the wall tiles around the player exist; walking to a far wall builds its tile before it is reached', async () => {
  // Two walls 3 km apart across a long region, each a north–south wall 20 m long at z 1000..1020.
  const walls = new Float32Array([1100, 1000, 1100, 1020, 10, 4100, 1000, 4100, 1020, 10])
  const physics = await Physics.create([], { lamps: [], trees: [], signals: [] }, { bounds: { x0: 1000, z0: 900, x1: 4200, z1: 1100 }, walls })
  physics.streamAt(1050, 1010)
  assert.deepEqual([physics.region!.wallTiles, physics.region!.builtTiles, physics.region!.builtWalls], [2, 1, 1], 'the far wall is not built')
  // Teleported near the far wall, the next step's stream builds it; walking into it then stops the avatar.
  const a = new Avatar(physics, 4080, 1010)
  let x = 0
  for (let i = 0; i < 20 * 60; i++) {
    physics.streamAt(a.x, a.z)
    physics.step(H, (h) => a.move(2, 0, h))
    x = a.x
  }
  assert.equal(physics.region!.builtTiles, 2)
  assert.ok(x < 4100 && x > 4099.5, `stopped at the far wall: x ${x.toFixed(3)}`)
})

test('the core audits a region against its own slab, and the worker refuses a malformed region', async () => {
  const phys = regionPhysics(p, L)
  const s = at(-150, -100)
  const core = await SimCore.create({ seed: 1, cars: 0, agents: 256, boxes: [], furniture: { lamps: [], trees: [], signals: [] }, spawn: s, debug: false, region: phys }, null)
  const idle = { steer: 0, fwd: 0, back: 0, handbrake: false }
  let st = core.step({ dt: H, foot: { x: 0, z: 0, heading: 0 }, drive: idle, cmds: [] }, new Float32Array(0))
  for (let i = 0; i < 30; i++) st = core.step({ dt: H, foot: { x: 0, z: 0, heading: 0 }, drive: idle, cmds: [] }, new Float32Array(0))
  assert.ok(Math.abs(st.avatar.x - s.x) < 0.1 && Math.abs(st.avatar.z - s.z) < 0.1, 'the avatar stands where the region put it')
  assert.equal(core.halted, false)
  const posts: unknown[] = []
  const handle = createSimHost((m: unknown) => posts.push(m), async (o) => SimCore.create(o, null))
  await handle({ t: 'init', seed: 1, cars: 0, agents: 256, boxes: [], furniture: { lamps: [], trees: [], signals: [] }, spawn: s, debug: false, region: { bounds: { x0: 5, z0: 0, x1: 1, z1: 9 }, walls: [] } })
  assert.match(JSON.stringify(posts.at(-1)), /a region needs finite bounds and walls in fives/)
})

test('the worker refuses a malformed street window and takes a sound one', async () => {
  const s = at(-150, -100)
  const init = (streets: unknown) => ({ t: 'init' as const, seed: 1, cars: 0, agents: 256, boxes: [], furniture: { lamps: [], trees: [], signals: [] }, spawn: s, debug: false, region: regionPhysics(p, L), streets })
  const refused = async (streets: unknown, why: string) => {
    const posts: unknown[] = []
    const handle = createSimHost((m: unknown) => posts.push(m), async (o) => SimCore.create(o, null))
    await handle(init(streets) as unknown as SimInit)
    assert.match(JSON.stringify(posts.at(-1)), /a street window is 16 blocks on the pitch with segment bits/, why)
  }
  const sound = cityStreetGrid()
  sound.originX = 2000
  sound.originZ = 2000
  await refused({ ...sound, blocks: 8 }, 'the shader is compiled for CITY.blocks')
  await refused({ ...sound, originX: 2010 }, 'off the pitch')
  await refused({ ...sound, h: Uint8Array.from(sound.h).fill(5, 0, 1) }, 'a bit beyond walk and drive')
  await refused({ ...sound, v: sound.v.subarray(1) }, 'a segment short')
  await refused({ ...sound, lane: 2 }, 'the lane inside the carriageway')
  await refused(7, 'not a record')
  const posts: unknown[] = []
  const handle = createSimHost((m: unknown) => posts.push(m), async (o) => SimCore.create(o, null))
  await handle(init(sound) as unknown as SimInit)
  assert.equal((posts.at(-1) as { t: string }).t, 'ready')
  // Without a region the window means nothing: the city is the city.
  const city: unknown[] = []
  const cityHandle = createSimHost((m: unknown) => city.push(m), async (o) => { assert.equal(o.streets, null); return SimCore.create(o, null) })
  await cityHandle({ ...init(sound), region: null } as unknown as SimInit)
  assert.equal((city.at(-1) as { t: string }).t, 'ready')
})

test('the worker refuses a malformed crowd map, each with its own reason, and hands a sound one to the core, which keeps it', async () => {
  const s = at(-150, -100)
  const window = cityStreetGrid()
  window.originX = 2000
  window.originZ = 2000
  // A map 32 blocks across from (1600, 1600), every street a street: the window at (2000, 2000) is its own there.
  const S = 32
  const map = { ...window, originX: 1600, originZ: 1600, blocks: S, h: new Uint8Array((S + 1) * S).fill(3), v: new Uint8Array((S + 1) * S).fill(3) }
  const init = (crowdMap: unknown, streets: unknown = window) => ({ t: 'init' as const, seed: 1, cars: 0, agents: 256, boxes: [], furniture: { lamps: [], trees: [], signals: [] }, spawn: s, debug: false, region: regionPhysics(p, L), streets, crowdMap })
  let taken: unknown = 'not asked'
  const answer = async (msg: unknown) => {
    const posts: unknown[] = []
    await createSimHost((m: unknown) => posts.push(m), async (o) => { taken = o.crowdMap; return SimCore.create(o, null) })(msg as SimInit)
    return posts.at(-1) as { t: string; message?: string }
  }
  const refused = async (msg: unknown, reason: RegExp, why: string) => {
    taken = 'not asked'
    const last = await answer(msg)
    assert.equal(last.t, 'error', why)
    assert.match(last.message ?? '', reason, why)
    assert.equal(taken, 'not asked', `${why}: the core is never built`)
  }
  const shape = /^init: a crowd map is a street grid on the pitch, 16 to 1024 blocks across, with segment bits$/
  await refused(init(map, null), /^init: a crowd map needs a region's street window$/, 'no street window')
  await refused({ ...init(map), region: null }, /^init: a crowd map needs a region's street window$/, 'the city does not travel')
  await refused(init(7), shape, 'not a record')
  await refused(init({ ...map, blocks: 15, h: map.h.subarray(0, 16 * 15), v: map.v.subarray(0, 16 * 15) }), shape, 'smaller than a window')
  await refused(init({ ...map, blocks: 32.5 }), shape, 'part of a block')
  await refused(init({ ...map, blocks: 1025 }), shape, 'past any map')
  await refused(init({ ...map, originX: 1610 }), shape, 'off the pitch')
  await refused(init({ ...map, lane: Number.NaN }), shape, 'a width that is not a number')
  await refused(init({ ...map, h: map.h.subarray(1) }), shape, 'a segment short')
  await refused(init({ ...map, v: Uint8Array.from(map.v).fill(4, 7, 8) }), shape, 'a bit beyond walk and drive')
  await refused(init({ ...map, lane: window.lane + 0.1 }), /^init: a crowd map has the street window's widths$/, 'another lane')
  // A street of the window the map does not have (h line 10 of the window, block 3: map line 20, block 13).
  await refused(init({ ...map, h: Uint8Array.from(map.h).fill(1, 20 * S + 13, 20 * S + 14) }), /^init: the street window is not the crowd map's where it stands$/, 'a sidewalk the window drives')
  // Off the window, the map may hold whatever streets it has.
  const off = Uint8Array.from(map.h).fill(0, 2 * S, 3 * S)
  for (const sound of [map, { ...map, h: off }, { ...map, h: Array.from(map.h) }]) {
    const last = await answer(init(sound))
    assert.equal(last.t, 'ready')
    assert.deepEqual(taken, { ...map, h: sound === map ? map.h : Uint8Array.from(sound.h) }, 'the core is handed the map, as plain data')
  }
  // None: the core is handed none, and keeps none.
  assert.equal((await answer(init(null))).t, 'ready')
  assert.equal(taken, undefined)
  // The core keeps the map it is handed with its window, and refuses one that is not the window's where it stands.
  const region = regionPhysics(p, L)
  const base = { seed: 1, cars: 0, agents: 256, boxes: [], furniture: { lamps: [], trees: [], signals: [] }, spawn: s, debug: false, region, streets: window }
  assert.equal((await SimCore.create({ ...base, crowdMap: map }, null)).crowdMap, map)
  assert.equal((await SimCore.create(base, null)).crowdMap, null)
  assert.equal((await SimCore.create({ ...base, region: null, crowdMap: map }, null)).crowdMap, null, 'the city keeps none')
  await assert.rejects(SimCore.create({ ...base, crowdMap: { ...map, originX: 2080 } }, null), /^Error: the street window is not the crowd map's where it stands$/)
})

test('the worker refuses malformed workplaces, each with its own reason, and hands sound ones to the core', async () => {
  const s = at(-150, -100)
  const sound = cityStreetGrid()
  sound.originX = 2000
  sound.originZ = 2000
  const lots = [{ kind: 'roboticsLab', k: 52, m: 52, side: 0 }, { kind: 'twinStudio', k: 54, m: 52, side: 3 }]
  const init = (workplaces: unknown, streets: unknown = sound) => ({ t: 'init' as const, seed: 1, cars: 0, agents: 256, boxes: [], furniture: { lamps: [], trees: [], signals: [] }, spawn: s, debug: false, region: regionPhysics(p, L), streets, workplaces })
  const answer = async (msg: unknown, create = async (o: Parameters<typeof SimCore.create>[0]) => SimCore.create(o, null)) => {
    const posts: unknown[] = []
    await createSimHost((m: unknown) => posts.push(m), create)(msg as SimInit)
    return posts.at(-1) as { t: string; message?: string }
  }
  const refused = async (msg: unknown, reason: RegExp, why: string) => {
    const last = await answer(msg)
    assert.equal(last.t, 'error', why)
    assert.match(last.message ?? '', reason, why)
  }
  await refused(init(lots, null), /^init: workplaces need a region's street window$/, 'no street window')
  await refused({ ...init(lots), region: null }, /^init: workplaces need a region's street window$/, 'the city has its own')
  await refused(init({ 0: lots[0] }), /^init: workplaces are a list of at most 16$/, 'not a list')
  await refused(init(Array.from({ length: 17 }, (_, n) => ({ ...lots[0], k: 50 + n }))), /^init: workplaces are a list of at most 16$/, 'seventeen')
  await refused(init([{ ...lots[0], k: 49 }]), /^init: a workplace stands on a lot of the region$/, 'west of the region')
  await refused(init([{ ...lots[0], m: 66 }]), /^init: a workplace stands on a lot of the region$/, 'south of the region')
  await refused(init([{ ...lots[0], k: 52.5 }]), /^init: a workplace stands on a lot of the region$/, 'between lots')
  await refused(init([{ ...lots[0], side: 4 }]), /^init: a workplace's doorway faces one of its lot's four streets \(0 to 3\)$/, 'no fifth street')
  await refused(init([{ ...lots[0], kind: 'casino' }]), /^init: a workplace is one of the sixteen kinds$/, 'an unknown kind')
  await refused(init([lots[0], { ...lots[1], k: 52 }]), /^init: one workplace to a lot$/, 'two on a lot')
  // Sound ones reach the core as they were sent; none is no workplaces.
  const handed: unknown[] = []
  const take = async (o: Parameters<typeof SimCore.create>[0]) => { handed.push(o.workplaces); return SimCore.create(o, null) }
  assert.equal((await answer(init(lots), take)).t, 'ready')
  assert.equal((await answer(init(undefined), take)).t, 'ready')
  // A lot of the region that is off the street window is taken as it is (region/placement.ts spreads the places over
  // the whole map; the window is only where the visitor started): here the window lies wholly east of the region.
  const elsewhere = { ...sound, originX: 2000 + 16 * 40 }
  assert.equal((await answer(init(lots, elsewhere), take)).t, 'ready')
  assert.deepEqual(handed, [lots, [], lots])
})

test('the worker refuses malformed shops, each with its own reason, and hands sound ones to the core', async () => {
  const s = at(-150, -100)
  const sound = cityStreetGrid()
  sound.originX = 2000
  sound.originZ = 2000
  const rooms = [{ kind: 'roboticsLab', k: 52, m: 52, side: 0 }]
  const shops = [{ kind: 'tailor', k: 53, m: 53, side: 1 }, { kind: 'designHouse', k: 55, m: 53, side: 2 }]
  const init = (list: unknown, streets: unknown = sound) => ({ t: 'init' as const, seed: 1, cars: 0, agents: 256, boxes: [], furniture: { lamps: [], trees: [], signals: [] }, spawn: s, debug: false, region: regionPhysics(p, L), streets, workplaces: rooms, shops: list })
  const answer = async (msg: unknown, create = async (o: Parameters<typeof SimCore.create>[0]) => SimCore.create(o, null)) => {
    const posts: unknown[] = []
    await createSimHost((m: unknown) => posts.push(m), create)(msg as SimInit)
    return posts.at(-1) as { t: string; message?: string }
  }
  const refused = async (msg: unknown, reason: RegExp, why: string) => {
    const last = await answer(msg)
    assert.equal(last.t, 'error', why)
    assert.match(last.message ?? '', reason, why)
  }
  await refused({ ...init(shops, null), workplaces: undefined }, /^init: shops need a region's street window$/, 'no street window')
  await refused({ ...init(shops), region: null, workplaces: undefined }, /^init: shops need a region's street window$/, 'the city has its own')
  await refused(init({ 0: shops[0] }), /^init: shops are a list of at most 5$/, 'not a list')
  await refused(init([...shops, ...shops, ...shops]), /^init: shops are a list of at most 5$/, 'six')
  await refused(init([{ ...shops[0], k: 49 }]), /^init: a shop stands on a lot of the region$/, 'west of the region')
  await refused(init([{ ...shops[0], m: 66 }]), /^init: a shop stands on a lot of the region$/, 'south of the region')
  await refused(init([{ ...shops[0], k: 66 }]), /^init: a shop stands on a lot of the region$/, 'east of the region')
  await refused(init([{ ...shops[0], m: 53.5 }]), /^init: a shop stands on a lot of the region$/, 'between lots')
  await refused(init([null]), /^init: a shop is a kind, a lot \(k, m\) and a side$/, 'not a record')
  await refused(init([{ ...shops[0], side: -1 }]), /^init: a shop's doorway faces one of its lot's four streets \(0 to 3\)$/, 'no such street')
  await refused(init([{ ...shops[0], kind: 'casino' }]), /^init: a shop is one of the five kinds, once each$/, 'an unknown kind')
  await refused(init([shops[0], { ...shops[1], kind: 'tailor' }]), /^init: a shop is one of the five kinds, once each$/, 'two tailors')
  await refused(init([{ ...shops[0], k: 52, m: 52 }]), /^init: one shop or workplace to a lot$/, 'on the workplace\'s lot')
  await refused(init([shops[0], { ...shops[1], k: 53 }]), /^init: one shop or workplace to a lot$/, 'two on a lot')
  // Sound ones reach the core as they were sent; none is no shops.
  const handed: unknown[] = []
  const take = async (o: Parameters<typeof SimCore.create>[0]) => { handed.push(o.shops); return SimCore.create(o, null) }
  assert.equal((await answer(init(shops), take)).t, 'ready')
  assert.equal((await answer(init(undefined), take)).t, 'ready')
  // A shop on a lot of the region off the street window is taken as it is (the window lies wholly east of the region).
  assert.equal((await answer(init(shops, { ...sound, originX: 2000 + 16 * 40 }), take)).t, 'ready')
  assert.deepEqual(handed.at(-1), shops)
  handed.pop()
  assert.deepEqual(handed, [shops, []])
})

test('the worker refuses malformed homes, each with its own reason, and hands sound ones to the core, which takes furniture for those homes alone', async () => {
  const s = at(-150, -100)
  const sound = cityStreetGrid()
  sound.originX = 2000
  sound.originZ = 2000
  const rooms = [{ kind: 'roboticsLab', k: 52, m: 52, side: 0 }]
  const shops = [{ kind: 'tailor', k: 53, m: 53, side: 1 }]
  const homes = [{ home: 2, k: 57, m: 53, side: 0 as const }, { home: 6, k: 55, m: 52, side: 3 as const }]
  const init = (list: unknown, streets: unknown = sound) => ({ t: 'init' as const, seed: 1, cars: 0, agents: 256, boxes: [], furniture: { lamps: [], trees: [], signals: [] }, spawn: s, debug: false, region: regionPhysics(p, L), streets, workplaces: rooms, shops, homes: list })
  const answer = async (msg: unknown, create = async (o: Parameters<typeof SimCore.create>[0]) => SimCore.create(o, null)) => {
    const posts: unknown[] = []
    await createSimHost((m: unknown) => posts.push(m), create)(msg as SimInit)
    return posts.at(-1) as { t: string; message?: string }
  }
  const refused = async (msg: unknown, reason: RegExp, why: string) => {
    const last = await answer(msg)
    assert.equal(last.t, 'error', why)
    assert.match(last.message ?? '', reason, why)
  }
  await refused({ ...init(homes, null), workplaces: undefined, shops: undefined }, /^init: homes need a region's street window$/, 'no street window')
  await refused({ ...init(homes), region: null, workplaces: undefined, shops: undefined }, /^init: homes need a region's street window$/, 'the city has its own')
  await refused(init({ 0: homes[0] }), /^init: homes are a list of at most 7$/, 'not a list')
  await refused(init(Array.from({ length: 8 }, (_, i) => ({ home: i % 7, k: 50 + i, m: 60, side: 0 }))), /^init: homes are a list of at most 7$/, 'eight')
  await refused(init([{ ...homes[0], k: 49 }]), /^init: a home stands on a lot of the region$/, 'west of the region')
  await refused(init([{ ...homes[0], m: 66 }]), /^init: a home stands on a lot of the region$/, 'south of the region')
  await refused(init([{ ...homes[0], k: 66 }]), /^init: a home stands on a lot of the region$/, 'east of the region')
  await refused(init([{ ...homes[0], m: 53.5 }]), /^init: a home stands on a lot of the region$/, 'between lots')
  await refused(init([7]), /^init: a home is a property index \(home\), a lot \(k, m\) and a side$/, 'not a record')
  await refused(init([{ ...homes[0], side: 4 }]), /^init: a home's doorway faces one of its lot's four streets \(0 to 3\)$/, 'no fifth street')
  await refused(init([{ ...homes[0], home: 7 }]), /^init: a home is one of the seven properties \(0 to 6\), once each$/, 'an eighth property')
  await refused(init([{ ...homes[0], home: -1 }]), /^init: a home is one of the seven properties \(0 to 6\), once each$/, 'before the first')
  await refused(init([{ ...homes[0], home: 1.5 }]), /^init: a home is one of the seven properties \(0 to 6\), once each$/, 'between two')
  await refused(init([{ ...homes[0], home: '2' }]), /^init: a home is one of the seven properties \(0 to 6\), once each$/, 'a string')
  await refused(init([{ ...homes[0], kind: 'timberLoft', home: undefined }]), /^init: a home is one of the seven properties \(0 to 6\), once each$/, 'a kind, not an index')
  await refused(init([homes[0], { ...homes[1], home: 2 }]), /^init: a home is one of the seven properties \(0 to 6\), once each$/, 'two timber lofts')
  await refused(init([{ ...homes[0], k: 52, m: 52 }]), /^init: one home, shop or workplace to a lot$/, 'on the workplace\'s lot')
  await refused(init([{ ...homes[0], k: 53, m: 53 }]), /^init: one home, shop or workplace to a lot$/, 'on the shop\'s lot')
  await refused(init([homes[0], { ...homes[1], k: 57, m: 53 }]), /^init: one home, shop or workplace to a lot$/, 'two on a lot')
  // Sound ones reach the core as they were sent; none is no homes.
  const handed: unknown[] = []
  const cores: SimCore[] = []
  const take = async (o: Parameters<typeof SimCore.create>[0]) => { handed.push(o.homes); const c = await SimCore.create(o, null); cores.push(c); return c }
  assert.equal((await answer(init(homes), take)).t, 'ready')
  assert.equal((await answer(init(undefined), take)).t, 'ready')
  assert.deepEqual(handed, [homes, []])
  // A home on a lot of the region off the street window is taken as it is (the window lies wholly east of the region).
  const far: unknown[] = []
  assert.equal((await answer(init(homes, { ...sound, originX: 2000 + 16 * 40 }), async (o) => { far.push(o.homes); return SimCore.create(o, null) })).t, 'ready')
  assert.deepEqual(far, [homes])
  // The core takes a set for the timber loft and the sky-mansion where the region put them, and refuses every other home.
  const [f2] = homeFrames(homesAt([homes[0]])).filter((f) => f !== null)
  const a = toWorld(f2, 2, -1), b = toWorld(f2, 4, 1)
  const box = [Math.min(a.x, b.x), 0, Math.min(a.z, b.z), Math.max(a.x, b.x), 0.85, Math.max(a.z, b.z)]
  const idle = { steer: 0, fwd: 0, back: 0, handbrake: false }
  const step = (c: SimCore, cmds: unknown[]) => c.step({ dt: H, foot: { x: 0, z: 0, heading: 0 }, drive: idle, cmds }, new Float32Array(0))
  const before = step(cores[0], []).physics.colliders
  let st = step(cores[0], [{ c: 'home', index: 2, boxes: box }, { c: 'home', index: 6, boxes: [] }])
  assert.equal(st.rejected, 0)
  assert.equal(st.physics.colliders, before + 1)
  st = step(cores[0], [{ c: 'home', index: 0, boxes: [] }, { c: 'home', index: 6, boxes: box }])
  assert.equal(st.rejected, 2, 'no micro-loft here, and the timber loft\'s box is not inside the sky-mansion')
  st = step(cores[1], [{ c: 'home', index: 2, boxes: box }])
  assert.equal(st.rejected, 1, 'a region handed no homes takes furniture for none')
})
