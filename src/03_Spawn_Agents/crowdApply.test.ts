// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? A generated region's crowd window can move (crowdSim.ts and crowdHost.ts recenter): the
 * window's corner goes to the window's uniforms, its words, rooms and routes to Params, and a plan of rows to
 * crowdApply.wgsl, which writes them into the crowd's own buffers. These tests run that pass and that move on the CPU
 * (wgslHost.ts compiles the real WGSL): its structs against crowd.wgsl's, what each row does and to whom it never
 * does it, the checks a move must pass before anything is written, and the promise the travelling window rests on:
 * the people the move does not touch walk on exactly as if the window had not moved.
 * What breaks if it is removed? A move that set someone down wrong, raced two rows, re-aimed a worker at their desk
 * or nudged the people around the visitor would be seen in the street, not here.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

// Vite's `?raw` import, for Node: the file as a default-exported string.
registerHooks({
  load(url, context, nextLoad) {
    if (!url.endsWith('.wgsl?raw')) return nextLoad(url, context)
    const text = readFileSync(fileURLToPath(url.slice(0, -'?raw'.length)), 'utf8')
    return { format: 'module', source: `export default ${JSON.stringify(text)}`, shortCircuit: true }
  },
})

const {
  APPLY_UNIFORM_SIZE, APPLY_WORKGROUP, OP_PLACE, OP_REAIM, PARAMS_ROOMS, PARAMS_ROUTES, PARAMS_STREETS, ROW_BYTES, ROW_FLOATS, bootWindow, checkMove, crowdApplyShader, crowdShader, packApply, readRow, writeRow,
} = await import('./crowdCompute.ts')
const { compileWgsl, hostBuffer } = await import('./wgslHost.ts')
const { CrowdHost } = await import('./crowdHost.ts')
const { CITY } = await import('../01_Initialize_World/city.ts')
const { ROOM, ROOMS_FLOATS } = await import('../01_Initialize_World/interiors.ts')
const { STREET_VEC4S, packStreets, windowOf, mapStreetGrid, streetGridOf, lotInWindow } = await import('../01_Initialize_World/region/streets.ts')
type CrowdMove = import('./crowdSensor.ts').CrowdMove
type CrowdWindow = import('./crowdSensor.ts').CrowdWindow

const SOURCE = readFileSync(new URL('./crowdApply.wgsl', import.meta.url), 'utf8')
const P = CITY.pitch

// ---------------------------------------------------------------- the pass itself

test('the apply pass: crowd.wgsl\'s Brain field for field, the rows writeRow packs, one entry point within every device\'s limits', () => {
  const m = compileWgsl(crowdApplyShader())
  assert.equal(crowdApplyShader(), SOURCE)
  assert.deepEqual(m.entries, { apply: APPLY_WORKGROUP })
  const crowd = compileWgsl(crowdShader(256))
  assert.deepEqual(m.layout('Brain'), crowd.layout('Brain'), 'the same struct the crowd keeps')
  const row = m.layout('Row')
  assert.equal(row.size, ROW_BYTES)
  assert.equal(ROW_BYTES, ROW_FLOATS * 4)
  assert.deepEqual(row.members.map((x) => [x.name, x.offset]), [['head', 0], ['pos', 16], ['vel', 32], ['pose', 48], ['brain', 64]])
  assert.equal(m.layout('Apply').size, APPLY_UNIFORM_SIZE)
  assert.deepEqual(m.layout('Apply').members.map((x) => [x.name, x.offset]), [['count', 0], ['agents', 4], ['absent', 8], ['pad', 12], ['keep', 16]])
  // The ops are the CPU's; the bindings five storage buffers (the default limit is eight) and one uniform.
  const text = SOURCE.replace(/\/\/.*$/gm, '')
  assert.ok(text.includes(`const OP_PLACE: u32 = ${OP_PLACE}u;`) && text.includes(`const OP_REAIM: u32 = ${OP_REAIM}u;`))
  const vars = [...text.matchAll(/@group\(0\)\s*@binding\((\d+)\)\s*var<([^>]*)>\s*(\w+)/g)].map((v) => [Number(v[1]), v[2].split(',')[0].trim(), v[3]])
  assert.deepEqual(vars, [[0, 'uniform', 'A'], [1, 'storage', 'pos'], [2, 'storage', 'vel'], [3, 'storage', 'pose'], [4, 'storage', 'brain'], [5, 'storage', 'rows']])
  assert.ok(text.includes('var<storage, read> rows'), 'the rows are only read')
  assert.ok(!/\b(loop|for|while)\b/.test(text), 'no loop: one row an invocation')
  assert.ok(!/var<workgroup>|^\s*enable\b/m.test(text))
  // The workday's ENTER phase is crowd.wgsl's.
  assert.ok(crowdShader(256).includes('const WORK_ENTER: f32 = 3.0;') && text.includes('const PHASE_INSIDE: f32 = 2.5;'))
})

/**
 * The apply pass over buffers that hold `held` people laid out by hand, a crowd of `agents` (fewer, so that a write past
 * the crowd lands in real memory: wgslHost drops one past a buffer's end, which a GPU would clamp onto the last
 * person): its buffers, and a dispatch of rows with a keep box and absent rooms.
 */
function applyRig(held: number, agents = held) {
  const m = compileWgsl(crowdApplyShader())
  const pos = hostBuffer(held * 16), vel = hostBuffer(held * 16), pose = hostBuffer(held * 16), brain = hostBuffer(held * 64)
  const rows = hostBuffer(held * ROW_BYTES), A = hostBuffer(APPLY_UNIFORM_SIZE)
  m.bind('A', A); m.bind('pos', pos); m.bind('vel', vel); m.bind('pose', pose); m.bind('brain', brain); m.bind('rows', rows)
  // Everyone a distinct state, so a stray write shows; nobody asked over (b.w) unless a test says so, so that every
  // other guard of the pass is what keeps them.
  for (const b of [pos, vel, pose, brain]) for (let k = 0; k < b.f.length; k++) b.f[k] = 1000 + k * 0.25
  for (let i = 0; i < held; i++) brain.f[16 * i + 7] = 0
  const run = (plan: Parameters<typeof writeRow>[2][], keep: [number, number, number, number], absent = 0, count = plan.length) => {
    plan.forEach((r, n) => writeRow(rows.f, n, r))
    // packApply reads only count, absent and keep from a move.
    packApply(A.f, A.u, { count, absent, keep } as unknown as CrowdMove, agents)
    m.dispatch('apply', Math.ceil(Math.max(1, count) / APPLY_WORKGROUP))
  }
  const brainOf = (i: number) => [...brain.f.subarray(16 * i, 16 * i + 16)]
  const setBrain = (i: number, v: number[]) => brain.f.set(v, 16 * i)
  const snapshot = () => ({ pos: pos.f.slice(), vel: vel.f.slice(), pose: pose.f.slice(), brain: brain.f.slice() })
  return { pos, vel, pose, brain, run, brainOf, setBrain, snapshot }
}

test('a place row sets the person down exactly, their own pace kept; a re-aim changes only the goal, the crossing and the workday, and only where the goal or the room is gone; nobody asked over, the visitor, anyone past the crowd or a row past the count is touched', () => {
  const r = applyRig(16)
  // Four different bounds (x in [1993.5, 2646.5], z in [2313.5, 2966.5]), so a pass that mixed x and z, or two
  // bounds, would re-aim the wrong people.
  const keep: [number, number, number, number] = [2000 - 6.5, 2320 - 6.5, 2640 + 6.5, 2960 + 6.5]
  const B = (goal: [number, number], speed: number, crossing: number, summons: number, phase: number, room: number) => [goal[0], goal[1], speed, 0.4, 1, 2, crossing, summons, 3, 4, 5, 6, phase, room, 0.5, 0]
  // 1 placed. On the street (phase 0): 2 outside past x1 alone (inside were the axes swapped): re-aimed; 3 inside
  // (outside were they swapped): untouched; 11 past z1: re-aimed; 12 short of x0: re-aimed. 4 at work in an absent
  // room: re-aimed; 5 at work in a present room, its old goal outside: untouched (inside a room the goal waits unread);
  // 6 commuting (phase 1) to a corner short of z0: re-aimed; 7 asked over: never; 8 commuting in an absent room, goal
  // inside: untouched (on the street the room is not read). 9 asked over, 10 walking with the operator: never set down.
  r.setBrain(2, B([2700, 2400], 1.3, 2, 0, 0, 0))
  r.setBrain(3, B([2004.9, 2900], 1.3, 1, 0, 0, 0))
  r.setBrain(4, B([2004.9, 2400], 1.3, 0, 0, 9, 3))
  r.setBrain(5, B([2000 - 35.1, 2400], 1.3, 0, 0, 6, 4))
  r.setBrain(6, B([2100, 2100], 1.3, 1, 0, 1, 2))
  r.setBrain(7, B([2000 - 35.1, 2400], 1.3, 0, 1, 0, 0))
  r.setBrain(8, B([2100, 2400], 1.3, 0, 0, 1, 3))
  r.setBrain(9, B([2100, 2400], 1.3, 0, 1, 0, 0))
  r.setBrain(10, B([2100, 2400], 1.3, 0, 2, 4, 1))
  r.setBrain(11, B([2100, 3000], 1.3, 1, 0, 0, 0))
  r.setBrain(12, B([1990, 2500], 1.3, 0, 0, 0, 0))
  r.setBrain(1, B([0, 0], 1.37, 2, 0, 6, 1))
  const before = r.snapshot()
  const corner = [2004.9, 2324.9] as const
  const reaim = (agent: number) => ({ agent, op: OP_REAIM as typeof OP_REAIM, brain: [...corner] })
  const placed = { pos: [2300, 0, 2310, 0.5], vel: [0, 0, 4.25, 0], pose: [0, 0, 0, 0], brain: [2304.9, 2324.9, 9, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }
  r.run([
    { agent: 1, op: OP_PLACE, ...placed }, reaim(2), reaim(3), reaim(4), reaim(5), reaim(6), reaim(7), reaim(8),
    { agent: 0, op: OP_PLACE, ...placed }, { agent: 9, op: OP_PLACE, ...placed }, { agent: 10, op: OP_PLACE, ...placed }, reaim(11), reaim(12),
  ], keep, 1 << 3)
  // 1: every field but its own pace (brain.a.z).
  assert.deepEqual([...r.pos.f.subarray(4, 8)], placed.pos)
  assert.deepEqual([...r.vel.f.subarray(4, 8)], placed.vel)
  assert.deepEqual([...r.pose.f.subarray(4, 8)], placed.pose)
  assert.deepEqual(r.brainOf(1), [2304.9, 2324.9, 1.37, 0, ...placed.brain.slice(4)].map(Math.fround))
  // 2, 4, 6, 11, 12: goal, crossing (b.z) and workday (d) alone.
  const reaimed = (i: number) => {
    const was = [...before.brain.subarray(16 * i, 16 * i + 16)]
    const want = [Math.fround(corner[0]), Math.fround(corner[1]), was[2], was[3], was[4], was[5], 0, was[7], was[8], was[9], was[10], was[11], 0, 0, 0, 0]
    assert.deepEqual(r.brainOf(i), want, `agent ${i} re-aimed`)
  }
  for (const i of [2, 4, 6, 11, 12]) reaimed(i)
  // Untouched: 0 (the visitor), 3, 5, 7, 8, 9, 10, those sent nothing, and nobody's position, velocity or pose but 1's.
  for (const i of [0, 3, 5, 7, 8, 9, 10, 13, 15]) assert.deepEqual(r.brainOf(i), [...before.brain.subarray(16 * i, 16 * i + 16)], `agent ${i} untouched`)
  for (let i = 0; i < 16; i++) {
    if (i === 1) continue
    for (const k of ['pos', 'vel', 'pose'] as const) assert.deepEqual([...r[k].f.subarray(4 * i, 4 * i + 4)], [...before[k].subarray(4 * i, 4 * i + 4)], `agent ${i} ${k}`)
  }
  // Rows past the count are not applied (a plan's buffer keeps an earlier move's rows past this one's count).
  const r2 = applyRig(8)
  const was2 = r2.snapshot()
  r2.run([{ agent: 3, op: OP_PLACE, ...placed }, { agent: 4, op: OP_PLACE, ...placed }], keep, 0, 1)
  assert.deepEqual([...r2.pos.f.subarray(12, 16)], placed.pos, 'the counted row')
  assert.deepEqual([...r2.pos.f.subarray(16, 20)], [...was2.pos.subarray(16, 20)], 'the row past the count')
  assert.deepEqual([...r2.brain.f.subarray(64, 80)], [...was2.brain.subarray(64, 80)])
  // Nobody past the crowd: buffers that hold sixteen, a crowd of twelve, rows for 12 and 15 (on the street, goals outside).
  const r3 = applyRig(16, 12)
  r3.setBrain(12, B([2000 - 35.1, 2400], 1.3, 0, 0, 0, 0))
  r3.setBrain(15, B([2000 - 35.1, 2400], 1.3, 0, 0, 0, 0))
  const was3 = r3.snapshot()
  r3.run([{ agent: 12, op: OP_PLACE, ...placed }, reaim(15)], keep)
  for (const k of ['pos', 'vel', 'pose', 'brain'] as const) assert.deepEqual([...r3[k].f], [...was3[k]], `${k}: nobody past the crowd written`)
})

// ---------------------------------------------------------------- the move's checks

/** A move of a window of `agents` from `at` to (k0, m0) with no rows, over the city's words. */
function moveOf(at: CrowdWindow, k0: number, m0: number, rows = new Float32Array(0), count = 0): CrowdMove {
  return {
    window: { k0, m0, epoch: at.epoch + 1 }, originX: k0 * P, originZ: m0 * P, streets: new Uint32Array(STREET_VEC4S * 4), rows, count, absent: 0,
    keep: [k0 * P - 6.5, m0 * P - 6.5, k0 * P + 646.5, m0 * P + 646.5],
  }
}

test('a move must be the next one, at street lines, with the window\'s sizes, a box, room bits, and each row a place or a re-aim of one pedestrian once, finite', () => {
  const at = bootWindow({ originX: 2000, originZ: 2000 })
  assert.deepEqual(at, { k0: 50, m0: 50, epoch: 0 })
  assert.ok(Object.isFrozen(at))
  const rows = new Float32Array(4 * ROW_FLOATS)
  writeRow(rows, 0, { agent: 5, op: OP_PLACE, pos: [1, 0, 2, 0], vel: [0, 0, 1, 0], pose: [0, 0, 0, 0], brain: new Array(16).fill(0) })
  writeRow(rows, 1, { agent: 9, op: OP_REAIM, brain: [3, 4] })
  assert.deepEqual(readRow(rows, 1).agent, 9)
  assert.deepEqual([...readRow(rows, 1).brain.subarray(0, 2)], [3, 4])
  const ok = moveOf(at, 51, 50, rows, 2)
  checkMove(ok, at, 100)
  const bad: [string, (m: CrowdMove) => void, number?][] = [
    ['epoch skipped', (m) => { m.window = { ...m.window, epoch: 2 } }],
    ['epoch repeated', (m) => { m.window = { ...m.window, epoch: 0 } }],
    ['corner not the lines', (m) => { m.originX += 1 }],
    ['corner z a line, not m0\'s', (m) => { m.originZ += P }],
    ['lines not whole', (m) => { m.window = { ...m.window, k0: 51.5 }; m.originX = 51.5 * P }],
    ['words short', (m) => { m.streets = new Uint32Array(3) }],
    ['rooms short', (m) => { m.rooms = new Float32Array(ROOMS_FLOATS - 1) }],
    ['routes short', (m) => { m.routes = new Uint32Array(1) }],
    ['keep inverted', (m) => { m.keep = [10, 0, 0, 10] }],
    ['keep inverted on z', (m) => { m.keep = [0, 10, 10, 0] }],
    ['keep not finite', (m) => { m.keep = [0, 0, Infinity, 10] }],
    ['absent past the rooms', (m) => { m.absent = 2 ** ROOM.slots }],
    ['absent fractional', (m) => { m.absent = 0.5 }],
    ['more rows than the plan holds', (m) => { m.count = 5 }],
    ['a row for everyone and the visitor', (m) => { m.count = 100 }],
    ['the visitor', (m) => { writeRow(m.rows, 1, { agent: 0, op: OP_REAIM, brain: [3, 4] }) }],
    ['past the crowd', (m) => { writeRow(m.rows, 1, { agent: 100, op: OP_REAIM, brain: [3, 4] }) }],
    ['twice', (m) => { writeRow(m.rows, 1, { agent: 5, op: OP_REAIM, brain: [3, 4] }) }],
    ['no such op', (m) => { writeRow(m.rows, 1, { agent: 9, op: 3 as typeof OP_REAIM, brain: [3, 4] }) }],
    ['a place with a NaN', (m) => { writeRow(m.rows, 0, { agent: 5, op: OP_PLACE, pos: [NaN, 0, 2, 0] }) }],
    ['a place with an infinite brain', (m) => { writeRow(m.rows, 0, { agent: 5, op: OP_PLACE, pos: [1, 0, 2, 0], vel: [0, 0, 0, 0], pose: [0, 0, 0, 0], brain: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, Infinity, 0, 0, 0] }) }],
    ['a re-aim at no goal', (m) => { writeRow(m.rows, 1, { agent: 9, op: OP_REAIM, brain: [3, NaN] }) }],
  ]
  for (const [why, spoil] of bad) {
    const m = { ...ok, window: { ...ok.window }, rows: ok.rows.slice() }
    spoil(m)
    assert.throws(() => checkMove(m, at, 100), RangeError, why)
  }
  // A re-aim's other floats are not read: they may be anything.
  const m = { ...ok, rows: ok.rows.slice() }
  writeRow(m.rows, 1, { agent: 9, op: OP_REAIM, brain: [3, 4, NaN, Infinity], pos: [NaN, NaN, NaN, NaN] })
  checkMove(m, at, 100)
  assert.throws(() => writeRow(rows, 4, { agent: 1, op: OP_PLACE }), RangeError, 'a row past the plan')
  // A field shorter than its slot leaves the rest zero (a place of a goal and a pace alone is a valid one); a longer
  // one, or an agent that is not a whole number, is refused before anything is written.
  const short = { ...ok, rows: ok.rows.slice() }
  writeRow(short.rows, 0, { agent: 5, op: OP_PLACE, pos: [1, 0, 2], brain: [3, 4, 1.3] })
  assert.deepEqual([...readRow(short.rows, 0).pos], [1, 0, 2, 0])
  assert.deepEqual([...readRow(short.rows, 0).brain], [3, 4, Math.fround(1.3), 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])
  checkMove(short, at, 100)
  const kept = rows.slice()
  assert.throws(() => writeRow(rows, 0, { agent: 5, op: OP_PLACE, pos: [1, 0, 2, 0, 9] }), /pos holds 5 floats/)
  assert.throws(() => writeRow(rows, 0, { agent: 5, op: OP_REAIM, brain: new Array(17).fill(0) }), /brain holds 17/)
  for (const agent of [1.5, -1, 2 ** 32, NaN]) assert.throws(() => writeRow(rows, 0, { agent, op: OP_PLACE }), /not a pedestrian/, `${agent}`)
  assert.deepEqual([...rows], [...kept], 'nothing written')
})

// ---------------------------------------------------------------- the move on a generated region's crowd

const { generateLakefront, ZONE } = await import('../01_Initialize_World/lakefront.ts')
const { packOf } = await import('../01_Initialize_World/lakefrontPack.ts')
const { layoutOf, RegionPlaces, regionStart } = await import('../01_Initialize_World/region/regionWorld.ts')
const { regionPlacement } = await import('../01_Initialize_World/region/placement.ts')
const { packRooms, workplacesAt } = await import('../01_Initialize_World/interiors.ts')
const { packRoutes, ROUTE_VEC4S } = await import('../01_Initialize_World/region/workplaces.ts')

const LAKEFRONT = generateLakefront(1337, 64)
const METRO = (() => {
  const pack = packOf(LAKEFRONT, ZONE.metropolis)
  const layout = layoutOf(pack)
  const placement = regionPlacement(pack, layout, 1337)!
  const start = regionStart(pack, layout, new RegionPlaces(pack, layout), placement)
  return { pack, layout, placement, start, streets: streetGridOf(pack, layout.offset, start)!, map: mapStreetGrid(pack, layout.offset)! }
})()

/** The words, rooms and routes of the map's window at (k0, m0), as a crowd packs them (crowdSim.ts's constructor). */
function windowPacks(k0: number, m0: number, rooms: ReturnType<typeof workplacesAt> | null) {
  const g = windowOf(METRO.map, k0, m0)
  return {
    g, streets: packStreets(g),
    rooms: rooms && rooms.length > 0 ? packRooms(rooms, undefined, (room) => lotInWindow(g, room.k, room.m)) : undefined,
    routes: rooms && rooms.length > 0 ? packRoutes(rooms, g) : undefined,
  }
}
const inside = (x: number, z: number, o: { originX: number; originZ: number }, margin = 6.5) =>
  x >= o.originX - margin && x <= o.originX + 640 + margin && z >= o.originZ - margin && z <= o.originZ + 640 + margin
const step = (host: InstanceType<typeof CrowdHost>, n: number) =>
  host.step({ seq: n, dt: 1 / 30, time: 3 + n / 30, player: { x: 0, z: 0, heading: 0, speed: 0, visible: false }, cars: [], summons: [] })

test('a generated region\'s crowd moves its window: nobody it does not touch is written, those far from both edges walk on to the bit as if it had not moved, and every reading says which window it measured', () => {
  const s = METRO.streets
  const k0 = s.originX / P, m0 = s.originZ / P
  assert.deepEqual(windowOf(METRO.map, k0, m0).h, s.h, 'the start\'s window is the map\'s at its corner')
  const moved = new CrowdHost(512, null, s, null, { latency: 2 })
  const still = new CrowdHost(512, null, s, null, { latency: 2 })
  assert.equal(typeof moved.recenter, 'function')
  for (let n = 1; n <= 30; n++) { step(moved, n); step(still, n) }
  assert.deepEqual(moved.readout!.window, { k0, m0, epoch: 0 })
  // One block east: whoever stands outside the new window's containment is set down in its far east strip, standing,
  // at a corner of a street with a sidewalk (the planner's job, region/... in a later change; by hand here).
  const next = windowPacks(k0 + 1, m0, null)
  const o = { originX: (k0 + 1) * P, originZ: m0 * P }
  const pos = moved.state.pos
  const out: number[] = []
  for (let i = 1; i < 512; i++) if (!inside(pos[4 * i], pos[4 * i + 2], o)) out.push(i)
  assert.ok(out.length > 5, `${out.length} left outside by the move`)
  const rows = new Float32Array(out.length * ROW_FLOATS)
  // A walkable east-west edge in the window's last column of blocks: everyone on its sidewalk, half a metre apart (closer
  // than anyone keeps), past where the old window's hash grid reached (its corner less 8 m, 656 m across).
  let mm = 0
  while (!(next.g.h[mm * 16 + 15] & 1)) mm++
  out.forEach((agent, n) => {
    const x = o.originX + 612 + 0.5 * (n % 46), z = o.originZ + mm * P + 4.9 + 0.5 * Math.floor(n / 46)
    writeRow(rows, n, { agent, op: OP_PLACE, pos: [x, 0, z, Math.PI / 2], vel: [0, 0, 0, 0], pose: [0, 0, 0, 0], brain: [o.originX + 16 * P - 4.9, z, 1.3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] })
  })
  const before = { pos: moved.state.pos.slice(), vel: moved.state.vel.slice(), pose: moved.state.pose.slice(), brain: moved.state.brain.slice() }
  const move: CrowdMove = { window: { k0: k0 + 1, m0, epoch: 1 }, ...o, streets: next.streets, rows, count: out.length, absent: 0, keep: [o.originX - 6.5, o.originZ - 6.5, o.originX + 646.5, o.originZ + 646.5] }
  moved.recenter!(move)
  // The plan alone was written: the placed where it says, everyone else exactly as they were.
  const placed = new Set(out)
  for (let i = 0; i < 512; i++) {
    for (const k of ['pos', 'vel', 'pose'] as const) {
      const now = [...moved.state[k].subarray(4 * i, 4 * i + 4)]
      if (placed.has(i)) continue
      assert.deepEqual(now, [...before[k].subarray(4 * i, 4 * i + 4)], `${i} ${k}`)
    }
    if (!placed.has(i)) assert.deepEqual([...moved.state.brain.subarray(16 * i, 16 * i + 16)], [...before.brain.subarray(16 * i, 16 * i + 16)], `${i} brain`)
  }
  // The readings already on their way measured the old window; the ones after the move, the new.
  step(moved, 31); step(still, 31)
  assert.deepEqual(moved.readout!.window, { k0, m0, epoch: 0 }, 'latency 2: the reading of step 29')
  step(moved, 32); step(still, 32)
  assert.equal(moved.readout!.window!.epoch, 0)
  step(moved, 33); step(still, 33)
  assert.deepEqual(moved.readout!.window, { k0: k0 + 1, m0, epoch: 1 }, 'step 31, the first after the move')
  // Two seconds on: the people who stood far from both edges (and so from anyone the move set down) walked exactly as
  // in the crowd whose window never moved: the words, the corner and the hash grid moved together.
  for (let n = 34; n <= 90; n++) { step(moved, n); step(still, n) }
  let far = 0
  for (let i = 1; i < 512; i++) {
    // At least 160 m from the edge the move left and 120 m from the strip it filled; nobody walks 7 m in two seconds.
    const x = before.pos[4 * i], z = before.pos[4 * i + 2]
    if (!(x > o.originX + 120 && x < o.originX + 480 && z > o.originZ + 120 && z < o.originZ + 520)) continue
    far++
    for (const k of ['pos', 'vel', 'pose'] as const) assert.deepEqual([...moved.state[k].subarray(4 * i, 4 * i + 4)], [...still.state[k].subarray(4 * i, 4 * i + 4)], `${i} ${k}: as if nothing moved`)
    assert.deepEqual([...moved.state.brain.subarray(16 * i, 16 * i + 16)], [...still.state.brain.subarray(16 * i, 16 * i + 16)], `${i} brain`)
  }
  assert.ok(far > 100, `${far} people far from both edges`)
  // The people set down there keep their distance: the hash grid moved with the window (a grid left where it was would
  // pile them all into its last column's cells, past the eight a cell holds, and nobody unbinned would be kept off).
  let close = 0
  for (let a = 0; a < out.length; a++) {
    for (let c = a + 1; c < out.length; c++) {
      const i = out[a], j = out[c]
      if (Math.hypot(moved.state.pos[4 * i] - moved.state.pos[4 * j], moved.state.pos[4 * i + 2] - moved.state.pos[4 * j + 2]) < 0.45) close++
    }
  }
  // (Two seconds on, 2 pairs of 41 people stand within 0.45 m; with the grid left behind, 23.)
  assert.ok(close <= 6, `${close} pairs of the ${out.length} set down still within 0.45 m`)
  // And nobody is held outside: everyone stands in the new window, finite.
  for (let i = 1; i < 512; i++) {
    const x = moved.state.pos[4 * i], z = moved.state.pos[4 * i + 2]
    assert.ok(Number.isFinite(x) && Number.isFinite(z) && inside(x, z, o), `agent ${i} at (${x}, ${z})`)
  }
  assert.equal(moved.takeFlags(), 0, 'no Ring-0 flag')
})

test('someone set down at rest (crowdRows.ts REST) is left exactly as they are, step after step, and walks again once set down in the window; the readback says who is at rest', async () => {
  const { REST, REST_FLOOR, isResting } = await import('./crowdRows.ts')
  const s = METRO.streets
  const k0 = s.originX / P, m0 = s.originZ / P
  const host = new CrowdHost(512, null, s, null, { latency: 2 })
  for (let n = 1; n <= 30; n++) step(host, n)
  const resting = Array.from({ length: 40 }, (_, j) => 3 + 11 * j)
  const rows = new Float32Array(resting.length * ROW_FLOATS)
  resting.forEach((agent, n) => writeRow(rows, n, { agent, op: OP_PLACE, pos: [REST.x, REST.y, REST.z, 0], vel: [0, 0, 0, 0], pose: [0, 0, 0, 0] }))
  const here = { originX: s.originX, originZ: s.originZ }
  const keep = [s.originX - 6.5, s.originZ - 6.5, s.originX + 646.5, s.originZ + 646.5] as const
  host.recenter!({ window: { k0, m0, epoch: 1 }, ...here, streets: packStreets(s), rows, count: resting.length, absent: 0, keep })
  step(host, 31)
  const at = (i: number) => ({ pos: [...host.state.pos.subarray(4 * i, 4 * i + 4)], vel: [...host.state.vel.subarray(4 * i, 4 * i + 4)], pose: [...host.state.pose.subarray(4 * i, 4 * i + 4)], brain: [...host.state.brain.subarray(16 * i, 16 * i + 16)] })
  const kept = resting.map(at)
  assert.ok(REST.y < REST_FLOOR && isResting(REST.x) && !isResting(s.originX) && !isResting(-1000), 'the rest spot is under the floor and far off')
  for (let n = 32; n <= 120; n++) step(host, n)
  resting.forEach((i, j) => assert.deepEqual(at(i), kept[j], `agent ${i} left exactly as they were`))
  // The readback places them at rest; everyone else stands in the window, and nobody walked into the rest spot.
  const r = host.readout!
  for (let i = 1; i < 512; i++) {
    const x = r.xz[2 * i], z = r.xz[2 * i + 1]
    if (resting.includes(i)) assert.ok(isResting(x) && z === REST.z, `${i} at rest in the readback`)
    else assert.ok(!isResting(x) && inside(x, z, here), `${i} in the window at (${x}, ${z})`)
  }
  // Woken: set down on a sidewalk of the window, standing; they walk on from there, inside it.
  let mm = 0
  while (!(s.h[mm * 16 + 7] & 1)) mm++
  const wake = new Float32Array(resting.length * ROW_FLOATS)
  resting.forEach((agent, n) => {
    const x = s.originX + 7 * P + 6 + 0.7 * n, z = s.originZ + mm * P + s.lane
    writeRow(wake, n, { agent, op: OP_PLACE, pos: [x, 0, z, Math.PI / 2], vel: [0, 0, 0, 0], pose: [0, 0, 0, 0], brain: [s.originX + 8 * P - s.lane, z] })
  })
  host.recenter!({ window: { k0, m0, epoch: 2 }, ...here, streets: packStreets(s), rows: wake, count: resting.length, absent: 0, keep })
  step(host, 121)
  const set = resting.map((i) => [host.state.pos[4 * i], host.state.pos[4 * i + 2]])
  for (let n = 122; n <= 200; n++) step(host, n)
  let walked = 0
  resting.forEach((i, j) => {
    const x = host.state.pos[4 * i], z = host.state.pos[4 * i + 2]
    assert.ok(Number.isFinite(x) && host.state.pos[4 * i + 1] > REST_FLOOR && inside(x, z, here), `${i} back in the window at (${x}, ${z})`)
    if (Math.hypot(x - set[j][0], z - set[j][1]) > 1) walked++
  })
  assert.ok(walked > resting.length / 2, `${walked} of ${resting.length} walked on once woken`)
  assert.equal(host.takeFlags(), 0, 'no Ring-0 flag')
})

/** The words, rooms and routes a crowd host packed into its last Params. */
const tables = (h: InstanceType<typeof CrowdHost>) => {
  const p = h.params
  return {
    streets: [...p.u.subarray(PARAMS_STREETS / 4, PARAMS_STREETS / 4 + STREET_VEC4S * 4)],
    rooms: [...p.f.subarray(PARAMS_ROOMS / 4, PARAMS_ROOMS / 4 + ROOMS_FLOATS)],
    routes: [...p.u.subarray(PARAMS_ROUTES / 4, PARAMS_ROUTES / 4 + ROUTE_VEC4S * 4)],
  }
}
const sameCrowd = (a: InstanceType<typeof CrowdHost>, b: InstanceType<typeof CrowdHost>, why: string) => {
  for (const k of ['pos', 'vel', 'pose', 'brain'] as const) assert.deepEqual([...a.state[k]], [...b.state[k]], `${k}: ${why}`)
  assert.deepEqual(tables(a), tables(b), `the packed tables: ${why}`)
}

test('a move that fails its checks changes nothing, now or later; a move back to where it stands with no rows walks on as if none came; a window baked in, or the city\'s, cannot move', () => {
  const s = METRO.streets
  const k0 = s.originX / P, m0 = s.originZ / P
  const rooms = workplacesAt(METRO.placement.workplaces)
  const host = new CrowdHost(256, null, s, rooms)
  const still = new CrowdHost(256, null, s, rooms)
  for (let n = 1; n <= 5; n++) { step(host, n); step(still, n) }
  const was = { pos: host.state.pos.slice(), brain: host.state.brain.slice() }
  // Refused moves carrying the next window's whole packs: none of it may reach the crowd.
  const next = windowPacks(k0 + 1, m0, rooms)
  const rows = new Float32Array(2 * ROW_FLOATS)
  writeRow(rows, 0, { agent: 7, op: OP_PLACE, pos: [1, 0, 1, 0] })
  writeRow(rows, 1, { agent: 7, op: OP_REAIM, brain: [1, 1] })
  const o = { originX: (k0 + 1) * P, originZ: m0 * P }
  const keep: [number, number, number, number] = [o.originX - 6.5, o.originZ - 6.5, o.originX + 646.5, o.originZ + 646.5]
  const packs = { streets: next.streets, rooms: next.rooms, routes: next.routes }
  assert.throws(() => host.recenter!({ window: { k0: k0 + 1, m0, epoch: 1 }, ...o, ...packs, rows, count: 2, absent: 0, keep }), /twice/)
  assert.throws(() => host.recenter!({ window: { k0: k0 + 1, m0, epoch: 2 }, ...o, ...packs, rows, count: 0, absent: 0, keep }), /epoch/)
  assert.deepEqual([...host.state.pos], [...was.pos])
  assert.deepEqual([...host.state.brain], [...was.brain])
  assert.notDeepEqual([...next.streets], [...packStreets(s)], 'the refused words differ from the window\'s')
  // Two seconds on, exactly the crowd that was never asked to move: the words, the rooms, the routes and the corner
  // stayed (a move that swapped any of them before it was refused splits from this within a second and a half).
  for (let n = 6; n <= 66; n++) { step(host, n); step(still, n) }
  sameCrowd(host, still, 'as if the refused moves never came')
  assert.deepEqual(host.readout!.window, { k0, m0, epoch: 0 }, 'the window did not move')
  // A move back to where it stands, with no rows, is a move like any other: nothing written, the epoch counted, and the
  // crowd walks on to the bit as the one never moved (the window's own words, rooms and routes, packed again).
  const here = windowPacks(k0, m0, rooms)
  host.recenter!({ window: { k0, m0, epoch: 1 }, originX: s.originX, originZ: s.originZ, streets: here.streets, rooms: here.rooms, routes: here.routes, rows: new Float32Array(0), count: 0, absent: 0, keep: [s.originX - 6.5, s.originZ - 6.5, s.originX + 646.5, s.originZ + 646.5] })
  for (let n = 67; n <= 100; n++) { step(host, n); step(still, n) }
  sameCrowd(host, still, 'a move to where it stood')
  assert.deepEqual(host.readout!.window, { k0, m0, epoch: 1 })
  assert.equal(new CrowdHost(256, null, s, null, { windowMode: 'const' }).recenter, undefined, 'a corner baked in cannot move')
  const city = new CrowdHost(256)
  assert.equal(city.recenter, undefined)
  step(city, 1)
  assert.equal(city.readout!.window, undefined, 'the city\'s readings name no window')
})

test('a move of more rows than one workgroup holds applies every one (rows 0, 63, 64, 127, 128 and 129 among them)', () => {
  const s = METRO.streets
  const k0 = s.originX / P, m0 = s.originZ / P
  const host = new CrowdHost(512, null, s, null)
  step(host, 1)
  const o = { originX: s.originX, originZ: s.originZ }
  const n = 130
  assert.ok(n > 2 * APPLY_WORKGROUP)
  const rows = new Float32Array(n * ROW_FLOATS)
  const at = (r: number) => [o.originX + 100 + 2 * (r % 50), o.originZ + 100 + 2 * Math.floor(r / 50)]
  for (let r = 0; r < n; r++) {
    const [x, z] = at(r)
    writeRow(rows, r, { agent: 1 + r, op: OP_PLACE, pos: [x, 0, z, 0], vel: [0, 0, 0, 0], pose: [0, 0, 0, 0], brain: [x, z] })
  }
  host.recenter!({ window: { k0, m0, epoch: 1 }, ...o, streets: packStreets(s), rows, count: n, absent: 0, keep: [o.originX - 6.5, o.originZ - 6.5, o.originX + 646.5, o.originZ + 646.5] })
  for (let r = 0; r < n; r++) {
    const i = 1 + r
    assert.deepEqual([host.state.pos[4 * i], host.state.pos[4 * i + 2]], at(r).map(Math.fround), `row ${r} (agent ${i}) set down`)
  }
})

test('a move with rooms: the new window\'s rooms and routes from the next step; a worker on the legs of a room it left is re-aimed off duty, one of a room it kept goes on', () => {
  const s = METRO.streets
  const k0 = s.originX / P, m0 = s.originZ / P
  const rooms = workplacesAt(METRO.placement.workplaces)
  const host = new CrowdHost(512, null, s, rooms)
  const next = windowPacks(k0 + 1, m0, rooms)
  const o = { originX: (k0 + 1) * P, originZ: m0 * P }
  // The rooms the move leaves: on the window's lots before, not after.
  let absent = 0
  for (let r = 0; r < rooms.length; r++) if (lotInWindow(s, rooms[r].k, rooms[r].m) && !lotInWindow(next.g, rooms[r].k, rooms[r].m)) absent |= 1 << r
  assert.ok(rooms.some((r) => lotInWindow(s, r.k, r.m)), 'the start\'s window holds workplaces')
  for (let n = 1; n <= 3; n++) step(host, n)
  // Two people on a room's leaving legs at a door front just inside the new window: one of a room marked absent, one
  // of a room the window keeps (the planner sends a re-aim row for both; the pass alone decides).
  const gone = 2, kept = 4
  const b = host.state.brain
  b.set([o.originX + 4.9, o.originZ + 44.9, 1.3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 9, gone, 0.5, 0], 16 * 3)
  b.set([o.originX + 4.9, o.originZ + 44.9, 1.3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 9, kept, 0.5, 0], 16 * 5)
  const rows = new Float32Array(2 * ROW_FLOATS)
  writeRow(rows, 0, { agent: 3, op: OP_REAIM, brain: [o.originX + 4.9, o.originZ + 4.9] })
  writeRow(rows, 1, { agent: 5, op: OP_REAIM, brain: [o.originX + 4.9, o.originZ + 4.9] })
  // The move's rooms block holds what its absent bits say: the room called gone is not in it.
  const nextRooms = packRooms(rooms, undefined, (room) => lotInWindow(next.g, room.k, room.m) && rooms.indexOf(room) !== gone)
  const boot = tables(host)
  assert.notDeepEqual([...nextRooms], boot.rooms, 'the move changes the rooms')
  assert.notDeepEqual([...next.routes!], boot.routes, 'and the routes')
  host.recenter!({
    window: { k0: k0 + 1, m0, epoch: 1 }, ...o, streets: next.streets, rooms: nextRooms, routes: next.routes, rows, count: 2,
    absent: (absent | (1 << gone)) & ~(1 << kept), keep: [o.originX - 6.5, o.originZ - 6.5, o.originX + 646.5, o.originZ + 646.5],
  })
  // The tables are the crowd's own copies: the caller's arrays may be reused.
  const sent = { streets: [...next.streets], rooms: [...nextRooms], routes: [...next.routes!] }
  next.streets.fill(0); nextRooms.fill(0); next.routes!.fill(0)
  assert.deepEqual([...b.subarray(16 * 3, 16 * 3 + 2)], [o.originX + 4.9, o.originZ + 4.9].map(Math.fround), 'room gone: re-aimed at the plan\'s corner')
  assert.deepEqual([...b.subarray(16 * 3 + 12, 16 * 3 + 16)], [0, 0, 0, 0], 'off duty')
  assert.deepEqual([...b.subarray(16 * 5, 16 * 5 + 2)], [o.originX + 4.9, o.originZ + 44.9].map(Math.fround), 'room kept: their goal is theirs')
  assert.equal(b[16 * 5 + 12], 9, 'and their leg goes on')
  // From the next step the crowd packs the new window's words, rooms and routes.
  step(host, 4)
  assert.deepEqual(tables(host), sent, 'the new window\'s tables, as sent')
  // The run goes on over the new window, its readings stamped with it, everyone finite and inside, no Ring-0 flag.
  for (let n = 5; n <= 60; n++) step(host, n)
  assert.deepEqual(host.readout!.window, { k0: k0 + 1, m0, epoch: 1 })
  for (let i = 1; i < 512; i++) assert.ok(Number.isFinite(host.state.pos[4 * i]) && Number.isFinite(host.state.pos[4 * i + 2]))
  assert.equal(host.takeFlags(), 0)
})
