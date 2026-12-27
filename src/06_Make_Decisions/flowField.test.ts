// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the evidence for the flow field: the grid from the city's boxes and streets (and a
 * region's, with the boxes of the rooms it holds: a room as the city's, a route into it only by its doorway; a region
 * too big for one grid, the surveyed pilot's 12 by 8 km, walked in a window round the start), the two
 * CPU solvers (relaxation, which the GPU repeats pass by pass, and the bucket queue) reaching the same costs on
 * random mazes, directions that route round a wall and prefer the sidewalk to the road, and the GPU wiring driven on a
 * mock device whose dispatches run the reference's own passes: the batches, the ping-pong, the early stop at a batch
 * that changed nothing, the direction pass into the texture, and the fallback. It also reads flowField.wgsl and holds
 * its constants, bindings and neighbour tables to the reference's.
 * What breaks if it is removed? The GPU field could drift from the CPU's, a route into a wall would ship, and a big
 * region could stop the city from starting again.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { CITY, CITY_SIZE, type Box } from '../01_Initialize_World/city.ts'
import { ROOM, WORKPLACE_KINDS, toLocal, toWorld, workplacesAt, type Workplace } from '../01_Initialize_World/interiors.ts'
import { createRng } from '../02_Define_The_Rules/degrees.ts'
import {
  blockBoxes, cellAt, cellCentre, cityGrid, cpuFlowSolver, DIAGONAL_UNIT, directions, emptyGrid, FLOW, flowAt, NEIGHBOUR_COST, NEIGHBOUR_DI, NEIGHBOUR_DJ,
  NEIGHBOUR_DX, NEIGHBOUR_DZ, NEIGHBOURS, nearestOpen,
  regionGrid, relaxStep, seedCost, solveByRelaxation, solveDial, solveFlow, trace, UNREACHED, walkWindow, FLOW_MAX_CELLS, type FlowGrid,
} from './flowField.ts'

// Vite's `?raw` import, for Node: the file as a default-exported string.
registerHooks({
  load(url, context, nextLoad) {
    if (!url.endsWith('.wgsl?raw')) return nextLoad(url, context)
    const text = readFileSync(fileURLToPath(url.slice(0, -'?raw'.length)), 'utf8')
    return { format: 'module', source: `export default ${JSON.stringify(text)}`, shortCircuit: true }
  },
})
const USAGE = { MAP_READ: 1, MAP_WRITE: 2, COPY_SRC: 4, COPY_DST: 8, UNIFORM: 64, STORAGE: 128 } as const
const TEXTURE_USAGE = { COPY_SRC: 1, COPY_DST: 2, TEXTURE_BINDING: 4, STORAGE_BINDING: 8 } as const
Object.assign(globalThis, { GPUBufferUsage: USAGE, GPUMapMode: { READ: 1, WRITE: 2 }, GPUTextureUsage: TEXTURE_USAGE })
const { FLOW_BINDINGS, FLOW_FORMAT, FLOW_WORKGROUP, FlowFieldGpu, RELAX_BATCH, createFlowTexture, flowLayoutEntries, flowShader, relaxLimit, writeFlowTexture } = await import('./flowFieldGpu.ts')

const SOURCE = readFileSync(new URL('./flowField.wgsl', import.meta.url), 'utf8')

/** A maze: a w × h grid with `density` of its cells blocked, from a seed. */
function maze(w: number, h: number, density: number, seed: number): FlowGrid {
  const rng = createRng(seed)
  const g = emptyGrid(w, h)
  for (let c = 0; c < w * h; c++) {
    const r = rng()
    if (r < density) g.weight[c] = 0
    else if (r < density + 0.2) g.weight[c] = FLOW.roadWeight
  }
  return g
}

test('the grid: cells of FLOW.cell metres from an origin, boxes grown by the pad blocked, the city streets weighted as road', () => {
  const g = emptyGrid(4, 3, 10, 20, 2)
  assert.equal(g.weight.length, 12)
  assert.equal(cellAt(g, 10, 20), 0)
  assert.equal(cellAt(g, 17.9, 25.9), 11)
  assert.equal(cellAt(g, 18, 20), -1, 'off the right edge')
  assert.equal(cellAt(g, 9.9, 20), -1)
  assert.deepEqual(cellCentre(g, 5), { x: 13, z: 23 })
  blockBoxes(g, [[12.4, 0, 20, 12.6, 5, 21]], 0.5)
  // x 11.9..13.1 holds the centre of cell i = 1 (13) and not i = 0 (11); z 19.5..21.5 holds row 0's centre (21) only.
  assert.deepEqual(Array.from(g.weight), [1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1])
  assert.throws(() => emptyGrid(0, 1), RangeError)
  assert.throws(() => emptyGrid(3000, 3000), RangeError)

  const boxes: Box[] = [[100, 0, 100, 120, 30, 120]]
  const city = cityGrid(boxes)
  assert.equal(city.width, CITY_SIZE / FLOW.cell)
  assert.equal(city.height, city.width)
  assert.equal(city.cell, FLOW.cell)
  // A cell on a street centreline (x = pitch) is road; one in the middle of a block's sidewalk is not.
  assert.equal(city.weight[cellAt(city, CITY.pitch, CITY.pitch / 2)], FLOW.roadWeight)
  assert.equal(city.weight[cellAt(city, CITY.pitch + CITY.roadHalf + 1, CITY.pitch + CITY.roadHalf + 1)], 1)
  assert.equal(city.weight[cellAt(city, 110, 110)], 0, 'inside the box')
  assert.equal(city.weight[cellAt(city, 100.2, 110)], 0, 'the cell whose centre is within the pad of the box')
  assert.equal(city.weight[cellAt(city, 99, 110)], 1, 'the cell beside it, its centre outside the pad')

  const region = regionGrid({ x0: -8, z0: 4, x1: 8, z1: 12 }, [0, 4, 1, 12, 3])
  assert.equal(region.width, 8)
  assert.equal(region.height, 4)
  assert.equal(region.originX, -8)
  assert.equal(region.weight[cellAt(region, 0.5, 5)], 0, 'the wall')
  assert.equal(region.weight[cellAt(region, -7, 5)], 1)
})

test('a region too big for one grid is walked in a window round the start, inside its bounds and within the bound on cells; one that fits is walked whole', () => {
  // The surveyed pilot's bounds (world/pilot.region.json.gz): 12.1 by 7.8 km, 23.5 M cells at 2 m.
  const pilot = { x0: -6450.88128836329, z0: -3335.552416151639, x1: 5644.521106727023, z1: 4441.090882711331 }
  assert.throws(() => regionGrid(pilot, []), /at most 4 M cells/, 'the whole of it does not fit')
  const inside = (w: { x0: number; z0: number; x1: number; z1: number }, b: typeof w) => w.x0 >= b.x0 && w.z0 >= b.z0 && w.x1 <= b.x1 + 1e-9 && w.z1 <= b.z1 + 1e-9
  for (const at of [{ x: 0, z: 0 }, { x: 1234.5, z: -987.6 }, { x: pilot.x0 - 500, z: pilot.z1 + 500 }, { x: pilot.x1 - 1, z: pilot.z0 + 1 }, { x: 5000, z: 4000 }]) {
    const w = walkWindow(pilot, at)
    const g = regionGrid(w, [0, 0, 1, 1, 3])
    assert.ok(g.width * g.height <= FLOW_MAX_CELLS && g.width > 2000 && g.height > 2000, `${g.width} x ${g.height}`)
    assert.ok(inside(w, pilot), JSON.stringify(w))
    // Centred on the start where the bounds allow; else against the edge it is nearest.
    const cx = (w.x0 + w.x1) / 2, cz = (w.z0 + w.z1) / 2
    if (at.x - (w.x1 - w.x0) / 2 >= pilot.x0 && at.x + (w.x1 - w.x0) / 2 <= pilot.x1) assert.ok(Math.abs(cx - at.x) < 1e-6)
    else assert.ok(w.x0 === pilot.x0 || Math.abs(w.x1 - pilot.x1) < 1e-6)
    if (at.z - (w.z1 - w.z0) / 2 >= pilot.z0 && at.z + (w.z1 - w.z0) / 2 <= pilot.z1) assert.ok(Math.abs(cz - at.z) < 1e-6)
    else assert.ok(w.z0 === pilot.z0 || Math.abs(w.z1 - pilot.z1) < 1e-6)
  }
  // A long, thin region keeps its whole short side and as much of the long one as the cells allow, either way round.
  const thin = { x0: 0, z0: 0, x1: 900, z1: 40000 }
  const t = walkWindow(thin, { x: 450, z: 20000 })
  const tg = regionGrid(t, [])
  assert.ok(t.x0 === 0 && t.x1 === 900 && tg.width === 450 && tg.width * tg.height <= FLOW_MAX_CELLS && tg.height > 9000)
  const wide = walkWindow({ x0: 0, z0: 0, x1: 40000, z1: 900 }, { x: 20000, z: 450 })
  const wg = regionGrid(wide, [])
  assert.ok(wide.z0 === 0 && wide.z1 === 900 && wg.height === 450 && wg.width * wg.height <= FLOW_MAX_CELLS && wg.width > 9000)
  // The generated metropolis (64 blocks of 40 m) fits: its bounds come back as they are.
  const metro = { x0: 2000, z0: 2000, x1: 2000 + 64 * 40, z1: 2000 + 64 * 40 }
  assert.equal(walkWindow(metro, { x: 2100, z: 2100 }), metro)
  // The physics core lays a region's grid over the window round the first start, never over the bounds alone.
  const core = readFileSync(new URL('../07_Execute_Actions/simCore.ts', import.meta.url), 'utf8')
  assert.match(core, /const grid = o\.region \? regionGrid\(walkWindow\(o\.region\.bounds, spawn\), o\.region\.walls, o\.boxes\) : cityGrid\(o\.boxes\)\n/)
})

test('a region\'s grid takes the boxes of its rooms: a room rasterises as the city\'s, whole cells on, and a route from the street behind it comes in by the doorway', () => {
  // A window of 3 × 3 lots at the region's corner (regionWorld.ts REGION_CORNER, 2000 m: a thousand whole cells), a
  // room on its middle lot, its doorway each way in turn; the city's room on its own middle lot of the first 3 × 3.
  const boxes = (r: Workplace): Box[] => [...r.shell, ...r.furniture].map((b) => b.box)
  const h = CITY.lotHalf
  for (const side of [0, 1, 2, 3] as const) {
    const [room] = workplacesAt([{ kind: WORKPLACE_KINDS[side], k: 51, m: 51, side }])
    const [inCity] = workplacesAt([{ kind: WORKPLACE_KINDS[side], k: 1, m: 1, side }])
    const grid = regionGrid({ x0: 2000, z0: 2000, x1: 2000 + 3 * CITY.pitch, z1: 2000 + 3 * CITY.pitch }, [], boxes(room))
    const city = cityGrid(boxes(inCity))
    let blocked = 0
    for (let j = 0; j < grid.height; j++) {
      for (let i = 0; i < grid.width; i++) {
        const wall = grid.weight[j * grid.width + i] === 0
        assert.equal(wall, city.weight[j * city.width + i] === 0, `side ${side}: cell ${i}, ${j}`)
        if (wall) blocked++
      }
    }
    assert.ok(blocked > 4 * 10, `side ${side}: ${blocked} cells of glass and furniture`)
    // From the middle of the street behind the back wall to every station: round the lot and in by the doorway.
    const back = toWorld(room, -CITY.pitch / 2, 0)
    for (const st of room.stations) {
      const { cost, dir } = solveFlow(grid, [nearestOpen(grid, st.x, st.z, 1)])
      assert.ok(cost[cellAt(grid, back.x, back.z)] < UNREACHED, `side ${side} ${room.kind}: the street reaches the station`)
      const path = trace(grid, dir, back.x, back.z)
      const end = path.at(-1)!
      assert.ok(Math.hypot(end.x - st.x, end.z - st.z) < 2 * grid.cell, `side ${side} ${room.kind}: the trace ends at the station`)
      for (const p of path) {
        const { u, v } = toLocal(room, p.x, p.z)
        const m = Math.max(Math.abs(u), Math.abs(v))
        if (m > h - ROOM.wall && m < h) assert.ok(u > 0 && Math.abs(v) < ROOM.door, `side ${side} ${room.kind}: the trace is in the doorway at (${p.x}, ${p.z})`)
      }
    }
  }
})

test('relaxation and the bucket queue reach the same costs on random mazes, and the relaxation converges within the limit', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const g = maze(24 + seed, 17 + (seed % 5), 0.25, seed)
    const goals = [cellAt(g, 2 * FLOW.cell + 1, 2 * FLOW.cell + 1), g.weight.length - 1]
    const dial = solveDial(g, goals)
    const relaxed = solveByRelaxation(g, goals)
    assert.deepEqual(Array.from(relaxed.cost), Array.from(dial), `maze ${seed}`)
    assert.ok(relaxed.passes <= relaxLimit(g), `maze ${seed}: ${relaxed.passes} passes`)
    // Every blocked cell is UNREACHED; every goal that is open is 0; costs are in the step units.
    for (let c = 0; c < g.weight.length; c++) {
      if (g.weight[c] === 0) assert.equal(dial[c], UNREACHED)
      else if (dial[c] < UNREACHED) assert.equal(dial[c] % 2, 0)
    }
    for (const goal of goals) if (g.weight[goal] !== 0) assert.equal(dial[goal], 0)
  }
})

test('one relax pass is the reference step: a cell takes the least of itself and each neighbour plus the step times its weight', () => {
  const g = emptyGrid(3, 3)
  g.weight[4] = FLOW.roadWeight
  const from = seedCost(g, [0])
  const to = new Int32Array(9)
  assert.equal(relaxStep(g, from, to), 3, 'the three neighbours of the goal moved')
  assert.deepEqual(Array.from(to), [0, 10, UNREACHED, 10, 14 * FLOW.roadWeight, UNREACHED, UNREACHED, UNREACHED, UNREACHED])
  const again = new Int32Array(9)
  // The road cell in the middle is cheaper by the straight step from its neighbour (10 + 10 × 3) than by the diagonal
  // from the goal (14 × 3); the far corner is reached through it.
  assert.equal(relaxStep(g, to, again), 6)
  assert.deepEqual(Array.from(again), [0, 10, 20, 10, 40, 10 + 14, 20, 10 + 14, 42 + 14])
  const third = new Int32Array(9)
  assert.equal(relaxStep(g, again, third), 1, 'the far corner, now by a straight step from the side (24 + 10), not through the road')
  assert.deepEqual(Array.from(third), [0, 10, 20, 10, 40, 24, 20, 24, 34])
  assert.equal(relaxStep(g, third, again), 0, 'converged')
  // A blocked cell stays UNREACHED, and a diagonal never cuts a blocked corner.
  const w = emptyGrid(2, 2)
  w.weight[1] = 0
  w.weight[2] = 0
  const c0 = seedCost(w, [0]), c1 = new Int32Array(4)
  relaxStep(w, c0, c1)
  assert.deepEqual(Array.from(c1), [0, UNREACHED, UNREACHED, UNREACHED], 'cell 3 is diagonal through two blocked corners')
})

test('directions: the unit vector to the cheapest neighbour, diagonals at 1/√2, zero at the goal, in a wall and where no route exists', () => {
  const g = emptyGrid(5, 5)
  for (let i = 0; i < 5; i++) if (i !== 4) g.weight[2 * 5 + i] = 0 // a wall across row 2 with a gap at the right
  g.weight[0] = 0 // a corner nobody can stand in
  const goal = cellAt(g, 2 * FLOW.cell + 1, 1)
  const { cost, dir } = solveFlow(g, [goal])
  assert.deepEqual([dir[2 * goal], dir[2 * goal + 1]], [0, 0], 'the goal points nowhere')
  assert.deepEqual([dir[0], dir[1]], [0, 0], 'a wall points nowhere')
  assert.equal(cost[0], UNREACHED)
  // From the bottom-left, the route goes right along the bottom row to the gap, then up and left: never into the wall.
  const path = trace(g, dir, 0.5 * FLOW.cell, 4.5 * FLOW.cell)
  assert.ok(path.length > 3)
  for (const p of path) {
    const c = cellAt(g, p.x, p.z)
    assert.ok(c >= 0 && g.weight[c] !== 0, `the route stays on open cells: ${JSON.stringify(p)}`)
  }
  const end = path.at(-1)!
  assert.equal(cellAt(g, end.x, end.z), goal, 'the route ends at the goal')
  assert.ok(path.some((p) => cellAt(g, p.x, p.z) === cellAt(g, 4.5 * FLOW.cell, 2.5 * FLOW.cell)), 'through the gap')
  // A diagonal step has unit length in f32.
  for (let c = 0; c < dir.length; c += 2) {
    const len = Math.hypot(dir[c], dir[c + 1])
    assert.ok(len === 0 || Math.abs(len - 1) < 1e-6, `unit at ${c / 2}: ${len}`)
    if (dir[c] !== 0 && dir[c + 1] !== 0) assert.equal(Math.abs(dir[c]), DIAGONAL_UNIT)
  }
  assert.equal(NEIGHBOURS.length, 8)
  // flowAt is the shader's lookup: the cell under the point, zero outside.
  const p = path[0]
  const c = cellAt(g, p.x, p.z)
  assert.deepEqual(flowAt(g, dir, p.x, p.z), { x: dir[2 * c], z: dir[2 * c + 1] })
  assert.deepEqual(flowAt(g, dir, -1, -1), { x: 0, z: 0 })
})

test('in the city the route to someone behind a building goes round it, along the sidewalk rather than down the road', () => {
  const half = CITY.lotHalf
  const boxes: Box[] = []
  for (let k = 0; k < CITY.blocks; k++) {
    for (let m = 0; m < CITY.blocks; m++) {
      const cx = (k + 0.5) * CITY.pitch, cz = (m + 0.5) * CITY.pitch
      boxes.push([cx - half, 0, cz - half, cx + half, 20, cz + half])
    }
  }
  const g = cityGrid(boxes)
  // The operator on the sidewalk north of block (3, 3); the recruit on the sidewalk south of it: the lot is between.
  const lot = { x: 3.5 * CITY.pitch, z: 3.5 * CITY.pitch }
  const operator = { x: lot.x, z: 3 * CITY.pitch + CITY.roadHalf + 1 }
  const recruit = { x: lot.x, z: 4 * CITY.pitch - CITY.roadHalf - 1 }
  // The budget is the solve's own speed, so the best of three: one timing is the machine's load as much as the
  // algorithm (a laptop running the whole suite in parallel measured 278 ms for a solve that takes 40 ms alone).
  let dir!: Float32Array
  let ms = Infinity
  for (let k = 0; k < 3; k++) {
    const t0 = performance.now()
    dir = solveFlow(g, [nearestOpen(g, operator.x, operator.z)]).dir
    ms = Math.min(ms, performance.now() - t0)
  }
  const path = trace(g, dir, recruit.x, recruit.z)
  assert.ok(path.length > 5, 'a route exists')
  for (const p of path) {
    assert.ok(!(Math.abs(p.x - lot.x) < half && Math.abs(p.z - lot.z) < half), `never through the lot: ${JSON.stringify(p)}`)
  }
  const end = path.at(-1)!
  assert.equal(cellAt(g, end.x, end.z), nearestOpen(g, operator.x, operator.z))
  // The route runs along the lot's side on the sidewalk, not down the middle of the street.
  const onRoad = path.filter((p) => g.weight[cellAt(g, p.x, p.z)] === FLOW.roadWeight).length
  assert.ok(onRoad <= 4, `${onRoad} of ${path.length} steps on the road`)
  assert.ok(ms < 250, `the city solves in ${ms.toFixed(1)} ms`)
  // nearestOpen: a point inside the lot resolves to the sidewalk cell beside it; one far outside the grid to -1.
  const inside = nearestOpen(g, lot.x, lot.z, 1)
  assert.equal(inside, -1, 'the lot is wider than one cell')
  assert.ok(nearestOpen(g, lot.x, lot.z, 8) >= 0)
  assert.equal(nearestOpen(g, -100, -100, 2), 0, 'a point off the grid snaps to its nearest edge cell')
})

// ---------------------------------------------------------------- the shader, read

const uncomment = (s: string) => s.replace(/\/\/.*$/gm, '')

test('flowField.wgsl declares the reference\'s constants, neighbour order, bindings and workgroup size', () => {
  const src = uncomment(SOURCE)
  assert.equal(flowShader(), SOURCE)
  const constant = (name: string): string => {
    const m = src.match(new RegExp(`const ${name}: \\w+ = ([^;]+);`))
    assert.ok(m, name)
    return m![1]
  }
  assert.equal(Number(constant('UNREACHED')), UNREACHED)
  assert.equal(Number(constant('STRAIGHT')), FLOW.straight)
  assert.equal(Number(constant('DIAGONAL')), FLOW.diagonal)
  assert.equal(Math.fround(Number(constant('DIAGONAL_UNIT'))), DIAGONAL_UNIT)
  const di = src.match(/const DI = array<i32, 8>\(([^)]+)\)/)!, dj = src.match(/const DJ = array<i32, 8>\(([^)]+)\)/)!
  assert.deepEqual(di[1].split(',').map(Number), NEIGHBOURS.map((n) => n[0]))
  assert.deepEqual(dj[1].split(',').map(Number), NEIGHBOURS.map((n) => n[1]))
  assert.match(src, /let diagonal = k >= 4u;/, 'the four straight neighbours come first, then the diagonals')
  for (const [name, binding] of Object.entries(FLOW_BINDINGS)) {
    const m = src.match(new RegExp(`@group\\(0\\) @binding\\((\\d+)\\) var(?:<[^>]*>)? ${name}:`))
    assert.ok(m, `binding ${name}`)
    assert.equal(Number(m![1]), binding, name)
  }
  assert.match(src, /var flow: texture_storage_2d<rg32float, write>;/)
  for (const entry of ['relax', 'direction']) assert.match(src, new RegExp(`@compute @workgroup_size\\(${FLOW_WORKGROUP}\\)\\s*fn ${entry}\\(`))
  // The corner rule and the tie rule, as the reference has them.
  assert.match(src, /if \(diagonal && \(weight\[u32\(j \* w \+ ni\)\] == 0u \|\| weight\[u32\(nj \* w \+ i\)\] == 0u\)\) \{ return false; \}/)
  assert.match(src, /if \(n < best\) \{\s*best = n;/)
  assert.match(src, /if \(v < best\) \{ best = v; \}/)
})

test('the explicit bind group layout is flowField.wgsl\'s declarations, binding for binding and kind for kind', () => {
  const src = flowShader()
  const declared = [...src.matchAll(/@group\(0\) @binding\((\d+)\) var(<[^>]*>)? (\w+): ([^;]+);/g)]
    .map(([, b, space, name, type]) => ({ binding: Number(b), space: space ?? '', name, type: type.trim() }))
  const entries = flowLayoutEntries()
  assert.deepEqual(entries.map((e) => e.binding).sort(), declared.map((d) => d.binding).sort(), 'the same bindings')
  for (const d of declared) {
    const e = entries.find((x) => x.binding === d.binding)!
    assert.equal(e.visibility, 4, `${d.name}: compute only`)
    if (d.space === '<uniform>') assert.equal(e.buffer?.type, 'uniform', d.name)
    else if (d.space === '<storage, read>') assert.equal(e.buffer?.type, 'read-only-storage', d.name)
    else if (d.space === '<storage, read_write>') assert.equal(e.buffer?.type, 'storage', d.name)
    else {
      assert.equal(d.type, `texture_storage_2d<${FLOW_FORMAT}, write>`, d.name)
      assert.deepEqual(e.storageTexture, { access: 'write-only', format: FLOW_FORMAT, viewDimension: '2d' }, d.name)
    }
  }
})

// ---------------------------------------------------------------- the GPU wiring on a mock device

interface MockBuffer { label: string; size: number; usage: number; bytes: Uint8Array; mapped: boolean }
interface MockTexture { label: string; width: number; height: number; usage: number; bytes: Uint8Array }
type Entry = { binding: number; buffer?: MockBuffer; texture?: MockTexture }
interface Layout { entries: GPUBindGroupLayoutEntry[] }
interface Group { layout: Layout; entries: Entry[] }

/**
 * A device whose dispatches run the reference passes on the mock buffers: `relax` is relaxStep over the bound cost
 * buffers (and counts into `changed`), `direction` is directions() into the bound texture. Maps resolve on flush().
 */
function mockDevice(grid: FlowGrid, opts: { validationError?: string } = {}) {
  const scopes: string[] = []
  const log: string[] = []
  const buffers: MockBuffer[] = []
  const textures: MockTexture[] = []
  const maps: (() => void)[] = []
  let shader = ''
  let dispatches = 0
  const device = {
    queue: {
      writeBuffer: (b: MockBuffer, offset: number, data: ArrayBufferView) => {
        assert.ok(b.usage & USAGE.COPY_DST, `${b.label}: not COPY_DST`)
        assert.ok(offset + data.byteLength <= b.size, `${b.label}: write out of bounds`)
        b.bytes.set(new Uint8Array(data.buffer, data.byteOffset, data.byteLength), offset)
        log.push(`write ${b.label}`)
      },
      writeTexture: (dst: { texture: MockTexture }, data: ArrayBufferView, layout: { bytesPerRow: number }, size: { width: number; height: number }) => {
        assert.equal(layout.bytesPerRow, dst.texture.width * 8)
        assert.deepEqual(size, { width: dst.texture.width, height: dst.texture.height })
        dst.texture.bytes.set(new Uint8Array(data.buffer, data.byteOffset, dst.texture.bytes.length))
        log.push(`writeTexture ${dst.texture.label}`)
      },
      submit: (cmds: { ops: (() => void)[] }[]) => {
        log.push('submit')
        for (const c of cmds) for (const op of c.ops) op()
      },
    },
    createBuffer: (d: { label: string; size: number; usage: number }): MockBuffer => {
      const b = { label: d.label, size: d.size, usage: d.usage, bytes: new Uint8Array(d.size), mapped: false }
      buffers.push(b)
      return b
    },
    createTexture: (d: { label: string; size: { width: number; height: number }; format: string; usage: number }) => {
      assert.equal(d.format, 'rg32float')
      const t: MockTexture & { createView(): { texture: MockTexture } } = {
        label: d.label, width: d.size.width, height: d.size.height, usage: d.usage, bytes: new Uint8Array(d.size.width * d.size.height * 8),
        createView: () => ({ texture: t }),
      }
      textures.push(t)
      return t
    },
    createShaderModule: (d: { code: string }) => { shader = d.code; return {} },
    createBindGroupLayout: (d: Layout): Layout => ({ entries: d.entries }),
    createPipelineLayout: (d: { bindGroupLayouts: Layout[] }) => ({ bindGroupLayouts: d.bindGroupLayouts }),
    createComputePipeline: (d: { layout: 'auto' | { bindGroupLayouts: Layout[] }; compute: { entryPoint: string } }) => {
      // With 'auto' a pipeline's group holds only the bindings its own entry point uses (relax never reads `flow`,
      // direction never writes `costOut`), so one bind group naming all six cannot serve both: a real device refuses it
      // and the field was solved on the CPU. The solver must hand both pipelines its one explicit layout.
      assert.notEqual(d.layout, 'auto', `${d.compute.entryPoint}: layout 'auto'`)
      const layout = (d.layout as { bindGroupLayouts: Layout[] }).bindGroupLayouts[0]
      return { entryPoint: d.compute.entryPoint, layout, getBindGroupLayout: () => layout }
    },
    createBindGroup: (d: { layout: Layout; entries: { binding: number; resource: { buffer?: MockBuffer; texture?: MockTexture } }[] }): Group => {
      // WebGPU's rule: a bind group names exactly the bindings of its layout, no more and no fewer.
      assert.deepEqual(d.entries.map((e) => e.binding).sort(), d.layout.entries.map((e) => e.binding).sort(), 'bind group entries match the layout')
      return { layout: d.layout, entries: d.entries.map((e) => ({ binding: e.binding, buffer: e.resource.buffer, texture: e.resource.texture })) }
    },
    createCommandEncoder: () => {
      const ops: (() => void)[] = []
      return {
        beginComputePass: () => {
          let pipeline: { entryPoint: string; layout: Layout } | null = null
          let group: Group | null = null
          return {
            setPipeline: (p: { entryPoint: string; layout: Layout }) => { pipeline = p },
            setBindGroup: (i: number, g: Group) => { assert.equal(i, 0); assert.equal(g.layout, pipeline!.layout); group = g },
            dispatchWorkgroups: (n: number) => {
              const g = group!, ep = pipeline!.entryPoint
              assert.equal(n, Math.ceil(grid.width * grid.height / FLOW_WORKGROUP))
              ops.push(() => {
                dispatches++
                const at = (binding: number): Entry => g.entries.find((e) => e.binding === binding)!
                const costIn = new Int32Array(at(FLOW_BINDINGS.costIn).buffer!.bytes.buffer)
                if (ep === 'relax') {
                  const costOut = new Int32Array(at(FLOW_BINDINGS.costOut).buffer!.bytes.buffer)
                  const changed = new Uint32Array(at(FLOW_BINDINGS.changed).buffer!.bytes.buffer)
                  changed[0] += relaxStep(grid, costIn, costOut)
                  log.push('relax')
                } else {
                  assert.equal(ep, 'direction')
                  const tex = at(FLOW_BINDINGS.flow).texture!
                  assert.ok(tex.usage & TEXTURE_USAGE.STORAGE_BINDING)
                  directions(grid, costIn, new Float32Array(tex.bytes.buffer as ArrayBuffer))
                  log.push('direction')
                }
              })
            },
            end: () => {},
          }
        },
        copyBufferToBuffer: (src: MockBuffer, so: number, dst: MockBuffer, dof: number, size: number) => {
          assert.ok(src.usage & USAGE.COPY_SRC && dst.usage & USAGE.COPY_DST, 'copy usage')
          ops.push(() => { dst.bytes.set(src.bytes.subarray(so, so + size), dof); log.push('copy changed') })
        },
        finish: () => ({ ops }),
      }
    },
    // One scope per filter, as the API keeps them: the validation error lands in the validation scope alone.
    pushErrorScope: (filter: string) => { scopes.push(filter) },
    popErrorScope: async () => {
      const filter = scopes.pop()
      assert.ok(filter, 'popErrorScope with no scope pushed')
      return filter === 'validation' && opts.validationError ? { message: opts.validationError } : null
    },
    flush: async () => {
      while (maps.length) maps.shift()!()
      await new Promise((r) => setImmediate(r))
    },
    log, buffers, textures, get shader() { return shader }, get dispatches() { return dispatches },
  }
  // mapAsync on the readback buffer resolves on flush, as the GPU's does later.
  const origCreate = device.createBuffer
  device.createBuffer = (d) => {
    const b = origCreate(d) as MockBuffer & { mapAsync(): Promise<void>; getMappedRange(): ArrayBuffer; unmap(): void }
    b.mapAsync = () => {
      assert.ok(b.usage & USAGE.MAP_READ, `${b.label} is not mappable`)
      assert.ok(!b.mapped, `${b.label} mapped twice`)
      return new Promise<void>((resolve) => maps.push(() => { b.mapped = true; resolve() }))
    }
    b.getMappedRange = () => { assert.ok(b.mapped); return b.bytes.slice().buffer }
    b.unmap = () => { b.mapped = false }
    return b
  }
  return device
}

test('the GPU solver: seeds, relaxes in batches of RELAX_BATCH ping-ponging two buffers, stops at the first batch that changed nothing, then writes the directions into the texture', async () => {
  const grid = maze(40, 30, 0.2, 7)
  const device = mockDevice(grid)
  const texture = createFlowTexture(device as unknown as GPUDevice, grid) as unknown as MockTexture & GPUTexture
  assert.equal(texture.width, 40)
  assert.equal(texture.usage & TEXTURE_USAGE.TEXTURE_BINDING, TEXTURE_USAGE.TEXTURE_BINDING)
  const solver = await FlowFieldGpu.create(device as unknown as GPUDevice, grid, texture)
  assert.equal(device.shader, flowShader())
  assert.equal(solver.passes, -1)
  const goals = [cellAt(grid, 1, 1)]
  const done = solver.solve(goals)
  assert.ok(solver.busy)
  // Each batch submits, then waits for its readback: flush until the solve resolves.
  let flushes = 0
  let settled = false
  void done.then(() => { settled = true })
  while (!settled) {
    await device.flush()
    flushes++
    assert.ok(flushes < 200, 'the solve resolves')
  }
  assert.ok(!solver.busy)
  const reference = solveByRelaxation(grid, goals)
  // The GPU made whole batches until one changed nothing: the reference's pass count rounded up to a batch.
  assert.equal(solver.passes, Math.ceil(reference.passes / RELAX_BATCH) * RELAX_BATCH)
  assert.ok(solver.passes <= relaxLimit(grid))
  const relaxes = device.log.filter((l) => l === 'relax').length
  assert.equal(relaxes, solver.passes)
  assert.equal(device.log.filter((l) => l === 'direction').length, 1)
  assert.ok(device.log.indexOf('direction') > device.log.lastIndexOf('relax'), 'the direction pass comes last')
  // The texture holds exactly the reference directions.
  const expected = directions(grid, reference.cost)
  assert.deepEqual(Array.from(new Float32Array(texture.bytes.buffer)), Array.from(expected))
  // The seed went into cost A, and the two cost buffers alternated: after an even number of passes the newest is in A.
  const a = device.buffers.find((b) => b.label === 'flow.costA')!
  const newest = solver.passes % 2 === 0 ? a : device.buffers.find((b) => b.label === 'flow.costB')!
  assert.deepEqual(Array.from(new Int32Array(newest.bytes.buffer)), Array.from(reference.cost))
})

test('the GPU solver: a goal asked while a solve runs is solved next (the newest once), and a validation error makes create reject', async () => {
  const grid = emptyGrid(16, 16)
  const device = mockDevice(grid)
  const texture = createFlowTexture(device as unknown as GPUDevice, grid) as unknown as MockTexture & GPUTexture
  const solver = await FlowFieldGpu.create(device as unknown as GPUDevice, grid, texture)
  const first = solver.solve([0])
  const second = solver.solve([5])
  const third = solver.solve([255])
  assert.equal(second, first, 'queued behind the running solve, resolved with it')
  assert.equal(third, first)
  let settled = 0
  void first.then(() => settled++)
  for (let i = 0; i < 100 && settled === 0; i++) await device.flush()
  assert.equal(settled, 1)
  // The queued goal (the newest) runs after: flush it through too.
  for (let i = 0; i < 100 && solver.busy; i++) await device.flush()
  assert.equal(device.log.filter((l) => l === 'direction').length, 2, 'two solves in all: the first and the newest queued goal')
  const expected = directions(grid, solveDial(grid, [255]))
  assert.deepEqual(Array.from(new Float32Array(texture.bytes.buffer)), Array.from(expected))

  const broken = mockDevice(grid, { validationError: 'no rg32float storage here' })
  await assert.rejects(FlowFieldGpu.create(broken as unknown as GPUDevice, grid, createFlowTexture(broken as unknown as GPUDevice, grid)), /validation failed: no rg32float/)
})

test('the CPU solver lands the same field in the texture with one writeTexture', async () => {
  const grid = maze(20, 12, 0.3, 3)
  const device = mockDevice(grid)
  const texture = createFlowTexture(device as unknown as GPUDevice, grid) as unknown as MockTexture & GPUTexture
  const solver = cpuFlowSolver(grid, (solution) => writeFlowTexture(device as unknown as GPUDevice, texture, grid, solution))
  await solver.solve([cellAt(grid, 1, 1)])
  assert.deepEqual(device.log, ['writeTexture crowd.flow'])
  assert.deepEqual(Array.from(new Float32Array(texture.bytes.buffer)), Array.from(solveFlow(grid, [cellAt(grid, 1, 1)]).dir))
  // No grid: a one-texel texture of zeros, so the shader's lookup finds no direction anywhere.
  const none = createFlowTexture(device as unknown as GPUDevice, null) as unknown as MockTexture
  assert.equal(none.width, 1)
  assert.equal(none.height, 1)
})

// ---------------------------------------------------------------- the flat solvers against the tuple form

/**
 * The bucket queue and the direction pass as they were first written, over NEIGHBOURS' tuples with a bounds test
 * per neighbour and a growable array per bucket: the reference the flat, padded-grid forms in flowField.ts are held
 * to, bit for bit (the data-oriented pass's convention: the old form stays in the test as the oracle).
 */
function referenceOpen(grid: FlowGrid, i: number, j: number, di: number, dj: number, diagonal: boolean): boolean {
  const ni = i + di, nj = j + dj
  if (ni < 0 || nj < 0 || ni >= grid.width || nj >= grid.height) return false
  if (grid.weight[nj * grid.width + ni] === 0) return false
  if (diagonal && (grid.weight[j * grid.width + ni] === 0 || grid.weight[nj * grid.width + i] === 0)) return false
  return true
}

function referenceDial(grid: FlowGrid, goals: readonly number[]): Int32Array {
  const { width, weight } = grid
  const cost = seedCost(grid, goals)
  const buckets: (number[] | undefined)[] = []
  for (const g of goals) if (g >= 0 && g < cost.length && cost[g] === 0) (buckets[0] ??= []).push(g)
  for (let d = 0; d < buckets.length; d++) {
    const bucket = buckets[d]
    if (!bucket) continue
    for (let k = 0; k < bucket.length; k++) {
      const c = bucket[k]
      if (cost[c] !== d) continue
      const i = c % width, j = (c - i) / width
      for (const [di, dj, diagonal] of NEIGHBOURS) {
        if (!referenceOpen(grid, i, j, di, dj, diagonal)) continue
        const n = (j + dj) * width + (i + di)
        const v = d + (diagonal ? FLOW.diagonal : FLOW.straight) * weight[n]
        if (v < cost[n]) {
          cost[n] = v
          ;(buckets[v] ??= []).push(n)
        }
      }
    }
    buckets[d] = undefined
  }
  return cost
}

function referenceDirections(grid: FlowGrid, cost: Int32Array): Float32Array {
  const { width, height, weight } = grid
  const out = new Float32Array(2 * width * height)
  for (let j = 0; j < height; j++) {
    for (let i = 0; i < width; i++) {
      const c = j * width + i
      let dx = 0, dz = 0
      const own = cost[c]
      if (weight[c] !== 0 && own < UNREACHED && own > 0) {
        let best = own
        for (const [di, dj, diagonal] of NEIGHBOURS) {
          if (!referenceOpen(grid, i, j, di, dj, diagonal)) continue
          const n = cost[(j + dj) * width + (i + di)]
          if (n < best) {
            best = n
            dx = diagonal ? di * DIAGONAL_UNIT : di
            dz = diagonal ? dj * DIAGONAL_UNIT : dj
          }
        }
      }
      out[2 * c] = dx
      out[2 * c + 1] = dz
    }
  }
  return out
}

test('the neighbour tables are NEIGHBOURS, in its order: steps, costs and unit directions', () => {
  assert.deepEqual(Array.from(NEIGHBOUR_DI), NEIGHBOURS.map((n) => n[0]))
  assert.deepEqual(Array.from(NEIGHBOUR_DJ), NEIGHBOURS.map((n) => n[1]))
  assert.deepEqual(Array.from(NEIGHBOUR_COST), NEIGHBOURS.map((n) => (n[2] ? FLOW.diagonal : FLOW.straight)))
  assert.deepEqual(Array.from(NEIGHBOUR_DX), NEIGHBOURS.map((n) => (n[2] ? n[0] * DIAGONAL_UNIT : n[0])))
  assert.deepEqual(Array.from(NEIGHBOUR_DZ), NEIGHBOURS.map((n) => (n[2] ? n[1] * DIAGONAL_UNIT : n[1])))
  for (let k = 0; k < 8; k++) assert.equal(k >= 4, NEIGHBOUR_COST[k] === FLOW.diagonal, 'the four straight steps first, then the diagonals')
})

test('the flat solvers leave the bits the tuple form leaves: costs and directions on random mazes, heavy cells, odd goals and the city', () => {
  const rng = createRng(0x600d)
  const draw = (n: number): number => Math.floor(rng() * n)
  for (let round = 0; round < 60; round++) {
    // Sizes down to a single row or column; densities up to a grid mostly wall; weights up to the byte's full range on
    // some rounds (the ring of buckets grows with the heaviest cell), the usual 1 and 3 on the rest.
    const w = 1 + draw(round < 20 ? 6 : 48), h = 1 + draw(round < 20 ? 6 : 48)
    const g = emptyGrid(w, h, draw(100) - 50, draw(100) - 50)
    const density = rng() * 0.6
    const heavy = round % 4 === 3
    for (let c = 0; c < w * h; c++) {
      const r = rng()
      if (r < density) g.weight[c] = 0
      else if (heavy) g.weight[c] = 1 + draw(255)
      else if (r < density + 0.2) g.weight[c] = FLOW.roadWeight
    }
    // Goals: one to four cells, some blocked, one repeated, one off the grid, one not a whole number, sometimes none.
    const goals: number[] = []
    const n = draw(5)
    for (let k = 0; k < n; k++) goals.push(draw(w * h))
    if (round % 5 === 1) goals.push(goals[0] ?? 0)
    if (round % 7 === 2) goals.push(w * h + draw(10), -1 - draw(10))
    if (round % 9 === 3) goals.push(0.5)
    const expected = referenceDial(g, goals)
    const got = solveDial(g, goals)
    assert.deepEqual(Array.from(got), Array.from(expected), `costs: round ${round}, ${w}×${h}, goals ${JSON.stringify(goals)}`)
    assert.deepEqual(Array.from(directions(g, got)), Array.from(referenceDirections(g, expected)), `directions: round ${round}`)
    // The relaxation's fixed point is the same field.
    if (w * h <= 400) assert.deepEqual(Array.from(solveByRelaxation(g, goals).cost), Array.from(expected), `relaxation: round ${round}`)
  }
  // A direction field over a cost array the solver did not make (a blocked cell given a finite cost): the blocked
  // target is still never stepped to, and a cell is still never read outside the grid.
  const odd = maze(9, 7, 0.3, 77)
  const handmade = referenceDial(odd, [4])
  for (let c = 0; c < handmade.length; c++) if (odd.weight[c] === 0) handmade[c] = 1
  assert.deepEqual(Array.from(directions(odd, handmade)), Array.from(referenceDirections(odd, handmade)))
  // The city, twice over one grid: the second solve reuses the first's working set and gives the same field.
  const half = CITY.lotHalf
  const boxes: Box[] = []
  for (let k = 0; k < CITY.blocks; k++) {
    for (let m = 0; m < CITY.blocks; m++) {
      const cx = (k + 0.5) * CITY.pitch, cz = (m + 0.5) * CITY.pitch
      boxes.push([cx - half, 0, cz - half, cx + half, 20, cz + half])
    }
  }
  const city = cityGrid(boxes)
  const goal = nearestOpen(city, 3.5 * CITY.pitch, 3 * CITY.pitch + CITY.roadHalf + 1)
  const ref = referenceDial(city, [goal])
  const first = solveFlow(city, [goal])
  assert.deepEqual(first.cost, ref)
  assert.deepEqual(first.dir, referenceDirections(city, ref))
  const again = solveFlow(city, [goal, 0])
  assert.deepEqual(again.cost, referenceDial(city, [goal, 0]))
  assert.deepEqual(again.dir, referenceDirections(city, again.cost))
  // A grid whose weights were written after its first solve is solved over the new weights: a cell blocked, then
  // opened again, then made road.
  city.weight[goal + 1] = 0
  assert.deepEqual(solveDial(city, [goal]), referenceDial(city, [goal]))
  city.weight[goal + 1] = 1
  const reopened = solveFlow(city, [goal])
  assert.deepEqual(reopened.cost, referenceDial(city, [goal]))
  assert.deepEqual(reopened.dir, referenceDirections(city, reopened.cost))
  city.weight[goal + 1] = FLOW.roadWeight
  assert.deepEqual(directions(city, solveDial(city, [goal])), referenceDirections(city, referenceDial(city, [goal])))
})
