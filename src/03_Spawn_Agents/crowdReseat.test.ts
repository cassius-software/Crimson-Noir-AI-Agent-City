// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? crowdReseat.ts plans who a moving street window sets down, re-aims, rests and wakes, from
 * the crowd's newest readback, and promises that nobody is seen to appear or vanish. These tests hold every promise on
 * made-up maps and on seed 1337's metropolis: every plan is one the crowd takes (crowdCompute.ts checkMove), names each
 * person at most once and never the visitor or anyone protected; everyone it sets down stands on a sidewalk lane of a
 * street the new window has, between its corners, inside the window, at least `hide` from every player, outside every
 * car and clear of moving ones unless the car is held; the people outside the new window are the ones set down, the
 * ones inside near the edge it left are re-aimed at their own corner; a move that would take someone from in sight is
 * refused; a cut sets everyone down anywhere; a density is held by resting and waking people out of sight; the far
 * ring takes people when the fresh streets are in sight; and the same input plans the same rows.
 * What breaks if it is removed? A moving window could set people down in front of a player, inside a car or in a
 * building, take someone from in sight, or strand them walking into the window's edge, and no test would say.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { CITY } from '../01_Initialize_World/city.ts'
import { workplacesAt } from '../01_Initialize_World/interiors.ts'
import { generateLakefront, ZONE } from '../01_Initialize_World/lakefront.ts'
import { packOf } from '../01_Initialize_World/lakefrontPack.ts'
import { regionPlacement } from '../01_Initialize_World/region/placement.ts'
import { mapStreetGrid, SEG, WINDOW_BLOCKS, WINDOW_GEOMETRY, type StreetGrid } from '../01_Initialize_World/region/streets.ts'
import { cornerAt, cornerExists, cornerNear, cornerWays } from '../01_Initialize_World/region/workplaces.ts'
import type { CarState } from './crowdCompute.ts'
import { isResting, OP_PLACE, OP_REAIM, readRow, REST, ROW_FLOATS } from './crowdRows.ts'
import {
  CAR_CLEAR, CAR_PAD, CLEAR_THROWS, HIDE, HIDE_SPLIT, inFootprint, KEEP_MARGIN, LANE_SPREAD, ownCorner, planMove, REAIM_BAND, REGION_REACH, REGION_REACH_SPLIT,
  SEGMENT_CAP, SEGMENT_FULL, STANDING, THROWS, type Plan,
} from './crowdReseat.ts'
import { CrowdWindow, FOLLOW, type WindowCorner } from './crowdWindow.ts'

// Vite's `?raw` import, for Node: crowdCompute.ts (checkMove, what the crowd checks a move with) loads the crowd's WGSL.
registerHooks({
  load(url, context, nextLoad) {
    if (!url.endsWith('.wgsl?raw')) return nextLoad(url, context)
    const text = readFileSync(fileURLToPath(url.slice(0, -'?raw'.length)), 'utf8')
    return { format: 'module', source: `export default ${JSON.stringify(text)}`, shortCircuit: true }
  },
})
const { checkMove } = await import('./crowdCompute.ts')

const P = CITY.pitch
const B = WINDOW_BLOCKS
const SIDE = B * P
const all = SEG.walk | SEG.drive
const LANE = WINDOW_GEOMETRY.lane

/** A made-up map S blocks across at street lines (K0, M0), every segment a street unless `fill` says otherwise. */
function madeMap(S: number, K0: number, M0: number, fill: (axis: 'h' | 'v', line: number, along: number) => number = () => all): StreetGrid {
  const h = new Uint8Array((S + 1) * S), v = new Uint8Array((S + 1) * S)
  for (let line = 0; line <= S; line++) for (let a = 0; a < S; a++) { h[line * S + a] = fill('h', line, a); v[line * S + a] = fill('v', line, a) }
  return { originX: K0 * P, originZ: M0 * P, blocks: S, ...WINDOW_GEOMETRY, h, v }
}

/** A small deterministic dice for the tests' own crowds (no Math.random: the same crowd every run). */
function dice(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 2 ** 32
  }
}

/**
 * A crowd of n spread over the sidewalks of grid `g`'s walkable segments as crowd.wgsl spawn spreads it (between the
 * corners, round the lane), with slot 0 the visitor at `visitor`.
 */
function crowdOn(g: StreetGrid, n: number, seed: number, visitor = { x: 0, z: 0 }): Float32Array {
  const segs: [0 | 1, number, number][] = []
  for (let m = 0; m <= g.blocks; m++) for (let k = 0; k < g.blocks; k++) if (g.h[m * g.blocks + k] & SEG.walk) segs.push([0, m, k])
  for (let k = 0; k <= g.blocks; k++) for (let m = 0; m < g.blocks; m++) if (g.v[k * g.blocks + m] & SEG.walk) segs.push([1, k, m])
  const r = dice(seed)
  const xz = new Float32Array(2 * n)
  xz[0] = visitor.x; xz[1] = visitor.z
  for (let i = 1; i < n; i++) {
    const [axis, line, a] = segs[Math.floor(r() * segs.length)]
    const side = r() < 0.5 ? 1 : -1
    const along = a * P + LANE + (0.1 + 0.8 * r()) * (P - 2 * LANE), across = line * P + side * LANE + (r() - 0.5) * 1.4
    xz[2 * i] = g.originX + (axis === 0 ? along : across)
    xz[2 * i + 1] = g.originZ + (axis === 0 ? across : along)
  }
  return xz
}

const FULL = madeMap(48, 0, 0)
const FROM = Object.freeze({ k0: 10, m0: 10, epoch: 4 })
const EAST = Object.freeze({ k0: 11, m0: 10 })
/** Where a lone player stands just after the window stepped east: 4 m past the new centre, on the near side. */
const centreOf = (c: WindowCorner) => ({ x: c.k0 * P + SIDE / 2, z: c.m0 * P + SIDE / 2 })
const PLAYER = { x: centreOf(EAST).x - (P - FOLLOW), z: centreOf(EAST).z }

/** The window grid `to`'s segment under (x, z) when it lies on a sidewalk lane of one, or null. */
function laneSegment(g: StreetGrid, x: number, z: number): { axis: 0 | 1; line: number; a: number } | null {
  const lx = x - g.originX, lz = z - g.originZ
  const k = Math.round(lx / P), m = Math.round(lz / P)
  const offX = Math.abs(lx - k * P), offZ = Math.abs(lz - m * P)
  const onLane = (off: number) => off >= LANE - LANE_SPREAD - 1e-3 && off <= LANE + LANE_SPREAD + 1e-3
  if (onLane(offZ) && m >= 0 && m <= g.blocks) {
    const a = Math.floor(lx / P)
    if (a >= 0 && a < g.blocks && g.h[m * g.blocks + a] & SEG.walk) return { axis: 0, line: m, a }
  }
  if (onLane(offX) && k >= 0 && k <= g.blocks) {
    const a = Math.floor(lz / P)
    if (a >= 0 && a < g.blocks && g.v[k * g.blocks + a] & SEG.walk) return { axis: 1, line: k, a }
  }
  return null
}

interface Expect {
  hide: number
  anchors: readonly { x: number; z: number }[]
  cars?: readonly CarState[]
  protect?: ReadonlySet<number>
}

/** Every promise a plan keeps, whatever it was asked: returns its rows by op. */
function holds(plan: Plan, win: CrowdWindow, from: { k0: number; m0: number; epoch: number }, to: WindowCorner, n: number, e: Expect) {
  const move = plan.move
  checkMove(move, from, n)
  assert.deepEqual(move.window, { k0: to.k0, m0: to.m0, epoch: from.epoch + 1 })
  assert.equal(move.originX, to.k0 * P)
  assert.equal(move.originZ, to.m0 * P)
  assert.deepEqual([...move.keep], [to.k0 * P - KEEP_MARGIN, to.m0 * P - KEEP_MARGIN, to.k0 * P + SIDE + KEEP_MARGIN, to.m0 * P + SIDE + KEEP_MARGIN])
  const packs = win.packs(to)
  assert.equal(move.streets, packs.streets)
  assert.equal(move.rooms, packs.rooms)
  assert.equal(move.routes, packs.routes)
  assert.equal(move.absent, packs.absent)
  const g = packs.grid
  const placed: { agent: number; x: number; z: number; goal: [number, number] }[] = [], rested: number[] = [], reaimed: { agent: number; goal: [number, number] }[] = []
  for (let r = 0; r < move.count; r++) {
    const row = readRow(move.rows, r)
    assert.ok(row.agent > 0 && row.agent < n, `row ${r}: agent ${row.agent}`)
    assert.ok(!e.protect?.has(row.agent), `row ${r}: ${row.agent} is protected`)
    if (row.op === OP_REAIM) { reaimed.push({ agent: row.agent, goal: [row.brain[0], row.brain[1]] }); continue }
    assert.equal(row.op, OP_PLACE)
    if (row.pos[1] === REST.y) {
      assert.deepEqual([...row.pos], [REST.x, REST.y, REST.z, 0], `row ${r}: rest`)
      assert.ok(isResting(row.pos[0]))
      rested.push(row.agent)
      continue
    }
    const [x, y, z, heading] = row.pos
    assert.equal(y, 0)
    // On a sidewalk lane of a street the window has, inside the window, between the segment's corners.
    const s = laneSegment(g, x, z)
    assert.ok(s, `row ${r}: (${x}, ${z}) is on no sidewalk lane of the new window`)
    assert.ok(x >= g.originX - LANE - LANE_SPREAD - 1e-3 && x <= g.originX + SIDE + LANE + LANE_SPREAD + 1e-3 && z >= g.originZ - LANE - LANE_SPREAD - 1e-3 && z <= g.originZ + SIDE + LANE + LANE_SPREAD + 1e-3)
    assert.ok(x >= move.keep[0] && x <= move.keep[2] && z >= move.keep[1] && z <= move.keep[3], `row ${r}: inside the keep`)
    const along = s.axis === 0 ? x - (g.originX + s.a * P) : z - (g.originZ + s.a * P)
    const span = P - 2 * LANE
    assert.ok(along >= LANE + 0.1 * span - 1e-3 && along <= LANE + 0.9 * span + 1e-3, `row ${r}: ${along} m along, between the corners`)
    // Out of every player's sight.
    for (const a of e.anchors) assert.ok(Math.hypot(a.x - x, a.z - z) >= e.hide, `row ${r}: ${Math.hypot(a.x - x, a.z - z)} m from a player`)
    // Outside every car, and clear of moving ones unless held.
    for (const [c, car] of (e.cars ?? []).entries()) {
      assert.ok(!inFootprint(car, x, z, CAR_PAD), `row ${r}: inside car ${c}`)
      if (Math.abs(car.speed) > STANDING && Math.hypot(car.x - x, car.z - z) < CAR_CLEAR) assert.ok(plan.holdCars.includes(c), `row ${r}: near moving car ${c}, which is not held`)
    }
    // Walking to one of the segment's two corners on its side, facing it, standing, at the start of their day.
    const goal: [number, number] = [row.brain[0], row.brain[1]]
    const side = (s.axis === 0 ? z - (g.originZ + s.line * P) : x - (g.originX + s.line * P)) > 0 ? 1 : -1
    const corners = s.axis === 0
      ? [cornerAt(g, { k: s.a, m: s.line, sx: 1, sz: side }), cornerAt(g, { k: s.a + 1, m: s.line, sx: -1, sz: side })]
      : [cornerAt(g, { k: s.line, m: s.a, sx: side, sz: 1 }), cornerAt(g, { k: s.line, m: s.a + 1, sx: side, sz: -1 })]
    assert.ok(corners.some((c) => Math.abs(c.x - goal[0]) < 1e-3 && Math.abs(c.z - goal[1]) < 1e-3), `row ${r}: goal ${goal} is a corner of its segment`)
    const turn = Math.atan2(goal[0] - x, goal[1] - z) - heading
    assert.ok(Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) < 1e-3, `row ${r}: facing the goal`)
    assert.equal(row.vel[0], 0)
    assert.equal(row.vel[1], 0)
    assert.ok(row.vel[2] >= 0 && row.vel[2] < 2 * Math.PI)
    assert.equal(row.vel[3], 0)
    assert.deepEqual([...row.pose], [0, 0, 0, 0])
    assert.deepEqual([...row.brain.slice(2)], new Array(14).fill(0))
    placed.push({ agent: row.agent, x, z, goal })
  }
  for (const h of plan.holdCars) assert.ok(Math.abs(e.cars![h].speed) > STANDING, `held car ${h} moves`)
  assert.equal(plan.placed + plan.rested + plan.reaimed, move.count)
  assert.equal(plan.reaimed, reaimed.length)
  assert.equal(plan.rested, rested.length)
  assert.equal(plan.placed, placed.length)
  assert.deepEqual(plan.holdCars, [...plan.holdCars].sort((a, b) => a - b))
  return { placed, rested, reaimed }
}

/**
 * Who a step from `from` to `to` must name with a place row: everyone outside the new window's keep, and anyone kept
 * within REAIM_BAND of an edge it left who has no corner of their own there (ownCorner).
 */
function mustLeave(win: CrowdWindow, from: WindowCorner, to: WindowCorner, xz: Float32Array, n: number): number[] {
  const g = win.packs(to).grid
  const out: number[] = []
  for (let i = 1; i < n; i++) {
    if (isResting(xz[2 * i])) continue
    if (outside(xz, i, to)) { out.push(i); continue }
    const x = xz[2 * i], z = xz[2 * i + 1]
    const near = (to.k0 > from.k0 && x < to.k0 * P + REAIM_BAND) || (to.k0 < from.k0 && x > to.k0 * P + SIDE - REAIM_BAND) || (to.m0 > from.m0 && z < to.m0 * P + REAIM_BAND) || (to.m0 < from.m0 && z > to.m0 * P + SIDE - REAIM_BAND)
    if (near && !ownCorner(g, x, z)) out.push(i)
  }
  return out
}

const outside = (xz: Float32Array, i: number, to: WindowCorner) => {
  const x = xz[2 * i], z = xz[2 * i + 1]
  return !(x >= to.k0 * P - KEEP_MARGIN && x <= to.k0 * P + SIDE + KEEP_MARGIN && z >= to.m0 * P - KEEP_MARGIN && z <= to.m0 * P + SIDE + KEEP_MARGIN)
}

test('the constants say what they keep clear of', () => {
  assert.equal(HIDE, REGION_REACH + 30)
  assert.equal(HIDE_SPLIT, REGION_REACH_SPLIT + 30)
  // After a step a lone player stands P - FOLLOW past the new centre, so the people it leaves are further than HIDE.
  assert.ok(SIDE / 2 - (P - FOLLOW) - KEEP_MARGIN > HIDE, 'the leavers are out of sight of a player who walked into a step')
  assert.ok(LANE + LANE_SPREAD < KEEP_MARGIN, 'every lane the window has lies inside its keep')
  assert.ok(CLEAR_THROWS < THROWS)
  assert.ok(SEGMENT_CAP >= 1 && SEGMENT_FULL >= 2)
  assert.ok(REAIM_BAND > P / 2 + LANE, 'the band reaches past a block\'s first corner')
})

test('inFootprint is the car\'s box grown by the pad, along its heading', () => {
  const car: CarState = { x: 100, z: 200, heading: 0, speed: 0, halfWidth: 1, halfLength: 2.2, curvature: 0 }
  assert.ok(inFootprint(car, 100, 200, 0))
  assert.ok(inFootprint(car, 100, 202.2, 0), 'nose')
  assert.ok(!inFootprint(car, 100, 202.21, 0))
  assert.ok(inFootprint(car, 100, 202.5, 0.3))
  assert.ok(inFootprint(car, 101, 198, 0), 'side')
  assert.ok(!inFootprint(car, 101.01, 200, 0))
  const east = { ...car, heading: Math.PI / 2 }
  assert.ok(inFootprint(east, 102.2, 200, 1e-9), 'turned east, the nose is east')
  assert.ok(!inFootprint(east, 100, 202, 0), 'and the long side no longer reaches south')
  assert.ok(inFootprint(east, 100, 201, 1e-9))
  const diag = { ...car, heading: Math.PI / 4 }
  const d = 2.2 / Math.SQRT2
  assert.ok(inFootprint(diag, 100 + d - 1e-6, 200 + d - 1e-6, 0))
  assert.ok(!inFootprint(diag, 100 + 1.5, 200 - 0.2, 0), 'off the diagonal box though inside its square')
})

test('ownCorner is the corner someone walks the graph from, when it exists, and every corner that exists has a way on', () => {
  const g = madeMap(B, 0, 0)
  for (const [x, z] of [[47, 52], [10, 10], [5.2, 74.9], [639, 639], [0, 0], [-0.5, 3]]) {
    const c = cornerNear(g, { x, z })
    assert.deepEqual(ownCorner(g, x, z), cornerAt(g, c), `(${x}, ${z})`)
  }
  // Past the window's last lines (its south-east corner's outer quadrant): no street of the window meets there.
  assert.equal(ownCorner(g, 640, 640), null)
  assert.equal(ownCorner(g, -1, -1), null)
  // Only one footway, on the window's last east-west line (m = 16): its corners exist, from the line's side too.
  const last = madeMap(B, 0, 0, (axis, line, a) => (axis === 'h' && line === B && a === 3 ? SEG.walk : 0))
  assert.ok(cornerExists(last, 3, B, 1, -1))
  assert.deepEqual(ownCorner(last, 3 * P + 10, B * P - LANE), cornerAt(last, { k: 3, m: B, sx: 1, sz: -1 }))
  assert.equal(ownCorner(last, 3 * P + 10, 5 * P + 10), null, 'nowhere near a sidewalk')
  // A corner with a sidewalk but no way on: the only footway runs north from (3, 5) to (3, 4) and the corner is east of
  // line 3, south of line 5 (its block edge has no segment, its crosswalks no far corner).
  const stub = madeMap(B, 0, 0, (axis, line, a) => (axis === 'v' && line === 3 && a === 4 ? SEG.walk : 0))
  const c = cornerNear(stub, { x: 3 * P + 5, z: 5 * P + 5 })
  assert.deepEqual(c, { k: 3, m: 5, sx: 1, sz: 1 })
  assert.equal(cornerExists(stub, 3, 5, 1, 1), false)
  assert.equal(ownCorner(stub, 3 * P + 5, 5 * P + 5), null)
  // North of line 5, east of line 3: the footway's own sidewalk; its way on is up the footway.
  assert.ok(cornerExists(stub, 3, 5, 1, -1))
  assert.ok(cornerWays(stub, { k: 3, m: 5, sx: 1, sz: -1 }).some(([, open]) => open))
  assert.deepEqual(ownCorner(stub, 3 * P + 5, 5 * P - 5), cornerAt(stub, { k: 3, m: 5, sx: 1, sz: -1 }))
  // A corner that exists only through a sidewalk that leads nowhere: a one-segment footway along line 5 from k = 3 to
  // 4 makes corner (3, 5, +, +) exist; it has the block edge east, so a way on.
  const edge = madeMap(B, 0, 0, (axis, line, a) => (axis === 'h' && line === 5 && a === 3 ? SEG.walk : 0))
  assert.ok(ownCorner(edge, 3 * P + 5, 5 * P + 5))
  // Off the window: no corner.
  assert.equal(ownCorner(g, -80, 30), null)
  assert.equal(ownCorner(g, 30, (B + 2) * P), null)
  // On a sparse grid every corner that exists has a way on (the sidewalk that makes it exist), so nobody re-aimed at
  // their own corner is held there for good.
  const r = dice(3)
  const sparse = madeMap(B, 0, 0, () => (r() < 0.15 ? SEG.walk : 0))
  let corners = 0
  for (let k = -1; k <= B + 1; k++) for (let m = -1; m <= B + 1; m++) for (const sx of [1, -1] as const) for (const sz of [1, -1] as const) {
    if (!cornerExists(sparse, k, m, sx, sz)) continue
    corners++
    assert.ok(cornerWays(sparse, { k, m, sx, sz }).some(([, open]) => open), `(${k}, ${m}, ${sx}, ${sz})`)
  }
  assert.ok(corners > 50)
})

test('a step east sets the people it leaves down on the fresh streets, out of sight, and re-aims the edge it left', () => {
  const win = new CrowdWindow(FULL, null)
  const n = 1200
  const xz = crowdOn(win.packs(FROM).grid, n, 7, PLAYER)
  const plan = planMove(win, FROM, EAST, { agentCount: n, xz, anchors: [PLAYER] })
  assert.ok(plan)
  const { placed, rested, reaimed } = holds(plan, win, FROM, EAST, n, { hide: HIDE, anchors: [PLAYER] })
  const leavers = [...Array(n).keys()].filter((i) => i > 0 && outside(xz, i, EAST))
  assert.ok(leavers.length > 20, `${leavers.length} leave`)
  assert.deepEqual(mustLeave(win, FROM, EAST, xz, n), leavers, 'on a full grid everyone kept has a corner')
  assert.deepEqual(placed.map((p) => p.agent).sort((a, b) => a - b), leavers, 'everyone outside, and only they, set down')
  assert.equal(rested.length, 0, 'no density, nobody rests')
  assert.equal(plan.woken, 0)
  // Set down on the fresh streets: those the old window did not have (east of its east edge).
  for (const p of placed) assert.ok(p.x > (FROM.k0 + B) * P - LANE - LANE_SPREAD - 1e-3, `(${p.x}, ${p.z}) on a fresh street`)
  // Re-aimed: the people kept within REAIM_BAND of the west edge, at their own corner; nobody else.
  const band = [...Array(n).keys()].filter((i) => i > 0 && !outside(xz, i, EAST) && xz[2 * i] < EAST.k0 * P + REAIM_BAND)
  assert.ok(band.length > 10)
  assert.deepEqual(reaimed.map((r) => r.agent).sort((a, b) => a - b), band)
  const g = win.packs(EAST).grid
  for (const r of reaimed) assert.deepEqual(r.goal, (({ x, z }) => [Math.fround(x), Math.fround(z)])(ownCorner(g, xz[2 * r.agent], xz[2 * r.agent + 1])!))
})

test('every direction of step, and both axes at once, keeps the promises', () => {
  const win = new CrowdWindow(FULL, null)
  const n = 900
  const xz = crowdOn(win.packs(FROM).grid, n, 11)
  for (const [dk, dm] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    const to = { k0: FROM.k0 + dk, m0: FROM.m0 + dm }
    const c = centreOf(to)
    const player = { x: c.x - dk * (P - FOLLOW), z: c.z - dm * (P - FOLLOW) }
    xz[0] = player.x; xz[1] = player.z
    const plan = planMove(win, FROM, to, { agentCount: n, xz, anchors: [player] })
    assert.ok(plan, `(${dk}, ${dm})`)
    const { placed, reaimed } = holds(plan, win, FROM, to, n, { hide: HIDE, anchors: [player] })
    assert.deepEqual(placed.map((p) => p.agent).sort((a, b) => a - b), mustLeave(win, FROM, to, xz, n), `(${dk}, ${dm})`)
    // Re-aimed only near an edge the window left.
    for (const r of reaimed) {
      const x = xz[2 * r.agent], z = xz[2 * r.agent + 1]
      const near = (dk > 0 && x < to.k0 * P + REAIM_BAND) || (dk < 0 && x > to.k0 * P + SIDE - REAIM_BAND) || (dm > 0 && z < to.m0 * P + REAIM_BAND) || (dm < 0 && z > to.m0 * P + SIDE - REAIM_BAND)
      assert.ok(near, `(${dk}, ${dm}): ${r.agent} re-aimed at (${x}, ${z})`)
    }
  }
})

test('the same input plans the same rows, and a new epoch throws new dice', () => {
  const win = new CrowdWindow(FULL, null)
  const n = 700
  const xz = crowdOn(win.packs(FROM).grid, n, 5, PLAYER)
  const a = planMove(win, FROM, EAST, { agentCount: n, xz, anchors: [PLAYER] })!
  const b = planMove(win, FROM, EAST, { agentCount: n, xz, anchors: [PLAYER] })!
  assert.deepEqual(a.move.rows.subarray(0, a.move.count * ROW_FLOATS), b.move.rows.subarray(0, b.move.count * ROW_FLOATS))
  const c = planMove(win, { ...FROM, epoch: FROM.epoch + 1 }, EAST, { agentCount: n, xz, anchors: [PLAYER] })!
  assert.equal(c.move.count, a.move.count)
  assert.notDeepEqual(c.move.rows.subarray(0, c.move.count * ROW_FLOATS), a.move.rows.subarray(0, a.move.count * ROW_FLOATS))
})

test('someone to be taken from where a player can see them: the move waits', () => {
  const win = new CrowdWindow(FULL, null)
  const n = 400
  const xz = crowdOn(win.packs(FROM).grid, n, 3, PLAYER)
  assert.ok(planMove(win, FROM, EAST, { agentCount: n, xz, anchors: [PLAYER] }))
  // One leaver, a second player standing near them.
  const i = [...Array(n).keys()].find((j) => j > 0 && outside(xz, j, EAST))!
  const near = { x: xz[2 * i] + 50, z: xz[2 * i + 1] }
  assert.equal(planMove(win, FROM, EAST, { agentCount: n, xz, anchors: [PLAYER, near] }), null)
  assert.ok(planMove(win, FROM, EAST, { agentCount: n, xz, anchors: [PLAYER, near], hide: 49 }), 'just out of a smaller hide')
  // The leaver itself out of the world's reach of the player (a far teleport not yet planned as a cut): still waits.
  const xz2 = xz.slice()
  xz2[2 * i] = PLAYER.x - HIDE + 1; xz2[2 * i + 1] = PLAYER.z + 3000
  assert.ok(outside(xz2, i, EAST))
  assert.ok(planMove(win, FROM, EAST, { agentCount: n, xz: xz2, anchors: [PLAYER] }), 'far from the player, out of sight')
  xz2[2 * i + 1] = PLAYER.z
  xz2[2 * i] = EAST.k0 * P - KEEP_MARGIN - 1
  xz2[2 * i] = Math.min(xz2[2 * i], PLAYER.x - 1)
  const d = Math.hypot(PLAYER.x - xz2[2 * i], PLAYER.z - xz2[2 * i + 1])
  assert.equal(planMove(win, FROM, EAST, { agentCount: n, xz: xz2, anchors: [PLAYER], hide: d + 1 }), null, 'within hide')
  assert.ok(planMove(win, FROM, EAST, { agentCount: n, xz: xz2, anchors: [PLAYER], hide: d - 1 }))
})

test('someone in the re-aim band with no corner, seen by a player, holds the move; out of sight they are set down', () => {
  // Streets everywhere but the west edge's corners: line k0 + 1's north-south segments and the h segments next to it go.
  const to = EAST
  const k = to.k0 + 1
  const map = madeMap(48, 0, 0, (axis, line, a) => ((axis === 'v' && line === k) || (axis === 'h' && (a === k - 1 || a === k)) ? 0 : all))
  const win = new CrowdWindow(map, null)
  const g = win.packs(to).grid
  const n = 300
  // Everyone on the window's far side, but one: in the band, on line k's west side, where no corner remains.
  const xz = crowdOn(windowOfEast(map), n, 21, PLAYER)
  const band = 1
  const bx = k * P - LANE, bz = (to.m0 + 8) * P + 15
  xz[2 * band] = bx; xz[2 * band + 1] = bz
  assert.equal(ownCorner(g, bx, bz), null, 'no corner of their own')
  assert.ok(bx < to.k0 * P + REAIM_BAND)
  // A second player who sees only the band agent: every leaver is at least HIDE from them.
  const second = { x: bx + HIDE - 2, z: bz }
  for (let i = 1; i < n; i++) if (outside(xz, i, to) && i !== band) assert.ok(Math.hypot(second.x - xz[2 * i], second.z - xz[2 * i + 1]) >= HIDE)
  const quiet = planMove(win, FROM, to, { agentCount: n, xz, anchors: [PLAYER] })
  assert.ok(quiet, 'out of sight')
  const { placed, reaimed } = holds(quiet, win, FROM, to, n, { hide: HIDE, anchors: [PLAYER] })
  assert.ok(placed.some((p) => p.agent === band), 'set down as a leaver is')
  assert.ok(!reaimed.some((r) => r.agent === band))
  assert.equal(planMove(win, FROM, to, { agentCount: n, xz, anchors: [PLAYER, second] }), null, 'seen: the move waits')
})

/** The east step's grid of a map, as the window would hold it. */
function windowOfEast(map: StreetGrid): StreetGrid {
  return new CrowdWindow(map, null).packs(FROM).grid
}

test('nobody protected, resting or the visitor is named; unknown positions leave without a sight check', () => {
  const win = new CrowdWindow(FULL, null)
  const n = 500
  const xz = crowdOn(win.packs(FROM).grid, n, 9, PLAYER)
  const leavers = [...Array(n).keys()].filter((i) => i > 0 && outside(xz, i, EAST))
  const protect = new Set([leavers[0], leavers[1], 0])
  // The visitor's own figure outside the window: never named.
  xz[0] = -5000; xz[1] = -5000
  // Two at rest, one unknown.
  const resting = leavers[2], unknown = leavers[3]
  xz[2 * resting] = REST.x; xz[2 * resting + 1] = REST.z
  xz[2 * unknown] = Number.NaN
  const plan = planMove(win, FROM, EAST, { agentCount: n, xz, anchors: [PLAYER], protect })!
  const { placed } = holds(plan, win, FROM, EAST, n, { hide: HIDE, anchors: [PLAYER], protect })
  const named = new Set(placed.map((p) => p.agent))
  assert.ok(!named.has(0) && !named.has(leavers[0]) && !named.has(leavers[1]) && !named.has(resting))
  assert.ok(named.has(unknown), 'an unknown position is set down')
  // A protected person standing in a second player's sight outside the window does not hold the move; unprotected, they do.
  xz[2 * leavers[0]] = -3000; xz[2 * leavers[0] + 1] = -3000
  const watcher = { x: -3000, z: -2990 }
  assert.ok(planMove(win, FROM, EAST, { agentCount: n, xz, anchors: [PLAYER, watcher], protect }))
  assert.equal(planMove(win, FROM, EAST, { agentCount: n, xz, anchors: [PLAYER, watcher], protect: new Set([leavers[1]]) }), null)
})

test('a cut sets everyone unprotected down anywhere on the window, near the player too, and re-aims nobody', () => {
  const win = new CrowdWindow(FULL, null)
  const n = 800
  const from = FROM
  const to = { k0: 30, m0: 28 }
  const xz = crowdOn(win.packs(from).grid, n, 13)
  const there = centreOf(to)
  xz[0] = there.x; xz[1] = there.z
  const protect = new Set([5, 6])
  const plan = planMove(win, from, to, { agentCount: n, xz, anchors: [there], protect, cut: true, hide: HIDE })!
  assert.ok(plan)
  const { placed, reaimed, rested } = holds(plan, win, from, to, n, { hide: 0, anchors: [there], protect })
  assert.equal(reaimed.length, 0)
  assert.equal(rested.length, 0)
  assert.equal(placed.length, n - 1 - protect.size)
  assert.ok(placed.some((p) => Math.hypot(p.x - there.x, p.z - there.z) < 100), 'people round the player')
  // Spread over the whole window, not just its edge.
  const quarters = new Set(placed.map((p) => `${p.x < there.x ? 0 : 1}${p.z < there.z ? 0 : 1}`))
  assert.equal(quarters.size, 4)
  // A cut onto overlapping windows still sets everyone down anew, over the whole window: the streets the old window
  // lacked take no more than their share.
  const near = planMove(win, from, EAST, { agentCount: n, xz, anchors: [PLAYER], cut: true })!
  assert.equal(near.placed, n - 1)
  const onFresh = holds(near, win, from, EAST, n, { hide: 0, anchors: [PLAYER] }).placed.filter((p) => p.x > (from.k0 + B) * P - LANE - LANE_SPREAD - 1e-3).length
  const share = (B + B + 1) / (2 * (B + 1) * B)
  assert.ok(onFresh <= 2 * share * (n - 1), `${onFresh} of ${n - 1} on the fresh streets, a share of ${share}`)
})

test('cars: nobody is set down in one, and a moving car near a placement is held only when the throws run out', () => {
  const win = new CrowdWindow(FULL, null)
  const n = 800
  const xz = crowdOn(win.packs(FROM).grid, n, 17, PLAYER)
  const g = win.packs(EAST).grid
  // Cars along every fresh street's lanes: standing ones and moving ones, a bus among them.
  const cars: CarState[] = []
  const xEast = g.originX + SIDE
  for (let z = g.originZ + 10; z < g.originZ + SIDE; z += 23) {
    cars.push({ x: xEast + 2, z, heading: 0, speed: cars.length % 3 === 0 ? 0.5 : 9, halfWidth: 1, halfLength: cars.length % 5 === 0 ? 6 : 2.2, curvature: 0 })
  }
  const plan = planMove(win, FROM, EAST, { agentCount: n, xz, anchors: [PLAYER], cars })!
  assert.ok(plan)
  holds(plan, win, FROM, EAST, n, { hide: HIDE, anchors: [PLAYER], cars })
  assert.ok(plan.holdCars.length > 0, 'the fresh street is full of moving cars: some are held')
  // Every car standing: none held, nobody in one.
  const parked = cars.map((c) => ({ ...c, speed: 0 }))
  const still = planMove(win, FROM, EAST, { agentCount: n, xz, anchors: [PLAYER], cars: parked })!
  holds(still, win, FROM, EAST, n, { hide: HIDE, anchors: [PLAYER], cars: parked })
  assert.deepEqual(still.holdCars, [])
  // A car reversing counts as moving.
  const back = cars.map((c) => ({ ...c, speed: -c.speed }))
  const rev = planMove(win, FROM, EAST, { agentCount: n, xz, anchors: [PLAYER], cars: back })!
  assert.deepEqual(rev.holdCars, plan.holdCars)
  // One moving car on a single fresh street with room to spare: the first CLEAR_THROWS keep clear of it, so it is held
  // only when someone lands near it after them.
  const one: CarState[] = [{ x: xEast + 2, z: g.originZ + 300, heading: 0, speed: 12, halfWidth: 1, halfLength: 2.2, curvature: 0 }]
  const lone = planMove(win, FROM, EAST, { agentCount: n, xz, anchors: [PLAYER], cars: one })!
  const { placed } = holds(lone, win, FROM, EAST, n, { hide: HIDE, anchors: [PLAYER], cars: one })
  const close = placed.filter((p) => Math.hypot(p.x - one[0].x, p.z - one[0].z) < CAR_CLEAR)
  assert.deepEqual(close, [], 'the first throws find room clear of it')
  assert.deepEqual(lone.holdCars, [])
  // A car far off is never held and never changes the plan.
  const far: CarState[] = [{ x: -9000, z: -9000, heading: 1, speed: 30, halfWidth: 1, halfLength: 2.2, curvature: 0 }]
  const plain = planMove(win, FROM, EAST, { agentCount: n, xz, anchors: [PLAYER] })!
  const withFar = planMove(win, FROM, EAST, { agentCount: n, xz, anchors: [PLAYER], cars: far })!
  assert.deepEqual(withFar.holdCars, [])
  assert.deepEqual(withFar.move.rows.subarray(0, withFar.move.count * ROW_FLOATS), plain.move.rows.subarray(0, plain.move.count * ROW_FLOATS))
})

test('a long vehicle\'s footprint past CAR_CLEAR is still kept out of', () => {
  const win = new CrowdWindow(FULL, null)
  const n = 600
  const xz = crowdOn(win.packs(FROM).grid, n, 29, PLAYER)
  const g = win.packs(EAST).grid
  // A standing articulated vehicle 120 m long lying along the fresh north-south street's west sidewalk.
  const long: CarState = { x: g.originX + SIDE - LANE, z: g.originZ + 400, heading: 0, speed: 0, halfWidth: 1.5, halfLength: 60, curvature: 0 }
  const plan = planMove(win, FROM, EAST, { agentCount: n, xz, anchors: [PLAYER], cars: [long] })!
  holds(plan, win, FROM, EAST, n, { hide: HIDE, anchors: [PLAYER], cars: [long] })
})

test('when the fresh streets are in sight, the far ring takes people, no segment past the cap', () => {
  const win = new CrowdWindow(FULL, null)
  const n = 1500
  const xz = crowdOn(win.packs(FROM).grid, n, 31)
  // A player standing at the fresh east edge (as a second player would), and a smaller hide that the leavers clear.
  const g = win.packs(EAST).grid
  const watcher = { x: g.originX + SIDE - 20, z: g.originZ + SIDE / 2 }
  const hide = 200
  for (let i = 1; i < n; i++) if (outside(xz, i, EAST)) assert.ok(Math.hypot(watcher.x - xz[2 * i], watcher.z - xz[2 * i + 1]) >= hide)
  xz[0] = watcher.x; xz[1] = watcher.z
  const plan = planMove(win, FROM, EAST, { agentCount: n, xz, anchors: [watcher], hide })!
  assert.ok(plan)
  const { placed } = holds(plan, win, FROM, EAST, n, { hide, anchors: [watcher] })
  assert.deepEqual(placed.map((p) => p.agent).sort((a, b) => a - b), mustLeave(win, FROM, EAST, xz, n))
  assert.ok(placed.some((p) => p.x < (FROM.k0 + B) * P - 50), 'some set down off the fresh streets, on the far ring')
  // No segment takes more than the cap from a move (on top of those already on it), with room to spare.
  const per = new Map<string, number>()
  for (const p of placed) {
    const s = laneSegment(g, p.x, p.z)!
    const key = `${s.axis},${s.line},${s.a}`
    per.set(key, (per.get(key) ?? 0) + 1)
  }
  const walkable = 2 * (B + 1) * B
  const cap = Math.max(2, Math.ceil((SEGMENT_CAP * (n - 1)) / walkable))
  for (const [k, v] of per) assert.ok(v <= cap, `${k}: ${v} placed, cap ${cap}`)
})

test('nowhere out of sight: refused without a density, rested with one', () => {
  // The old window has its west column and a small square of streets round the new window's centre; the new window,
  // a block east, only the square, all of it within a player's sight.
  const sq = (a: number) => a >= 18 && a <= 21
  const map = madeMap(48, 0, 0, (axis, line, a) => ((axis === 'v' && line === 10) || (axis === 'h' && a === 10) || (line >= 18 && line <= 22 && sq(a)) ? all : 0))
  const win = new CrowdWindow(map, null)
  const n = 300
  const xz = crowdOn(win.packs(FROM).grid, n, 37)
  const player = { x: 20 * P, z: 20 * P }
  xz[0] = player.x; xz[1] = player.z
  const hide = 140
  const leavers = mustLeave(win, FROM, EAST, xz, n)
  assert.ok(leavers.length > 20)
  for (const i of leavers) assert.ok(Math.hypot(player.x - xz[2 * i], player.z - xz[2 * i + 1]) >= hide, 'every leaver unseen')
  assert.equal(planMove(win, FROM, EAST, { agentCount: n, xz, anchors: [player], hide }), null)
  const plan = planMove(win, FROM, EAST, { agentCount: n, xz, anchors: [player], hide, density: 1000 })!
  assert.ok(plan)
  const { placed, rested } = holds(plan, win, FROM, EAST, n, { hide, anchors: [player] })
  assert.equal(placed.length, 0)
  assert.deepEqual(rested.sort((a, b) => a - b), leavers)
  assert.equal(planMove(win, FROM, EAST, { agentCount: n, xz, anchors: [player], hide, density: Number.POSITIVE_INFINITY }), null, 'an endless density is none')
  // Nobody outside: just one in the band the window left, with no corner of their own there, out of sight.
  const only = new Float32Array(2 * n)
  only[0] = player.x; only[1] = player.z
  for (let i = 1; i < n; i++) { only[2 * i] = 20 * P + LANE; only[2 * i + 1] = 19 * P + 12 + (i % 20) }
  only[2] = EAST.k0 * P - 4; only[3] = 20 * P + LANE
  assert.deepEqual(mustLeave(win, FROM, EAST, only, n), [1])
  assert.ok(Math.hypot(player.x - only[2], player.z - only[3]) >= hide)
  assert.equal(planMove(win, FROM, EAST, { agentCount: n, xz: only, anchors: [player], hide }), null, 'nowhere to go: the move waits')
  const banded = planMove(win, FROM, EAST, { agentCount: n, xz: only, anchors: [player], hide, density: 1000 })!
  assert.deepEqual(holds(banded, win, FROM, EAST, n, { hide, anchors: [player] }).rested, [1], 'with a density, they rest')
})

test('a far ring of a few segments takes people past the cap, up to SEGMENT_FULL', () => {
  // As above, with four segments east of the square, out of sight: the only room in the new window.
  const sq = (a: number) => a >= 18 && a <= 21
  const map = madeMap(48, 0, 0, (axis, line, a) => ((axis === 'v' && line === 10) || (axis === 'h' && a === 10) || (line >= 18 && line <= 22 && sq(a)) || (axis === 'h' && a === 25 && line >= 19 && line <= 22) ? all : 0))
  const win = new CrowdWindow(map, null)
  const n = 60
  const xz = crowdOn(win.packs(FROM).grid, n, 73)
  const player = { x: 20 * P, z: 20 * P }
  xz[0] = player.x; xz[1] = player.z
  const hide = 140
  const plan = planMove(win, FROM, EAST, { agentCount: n, xz, anchors: [player], hide })!
  assert.ok(plan)
  const { placed } = holds(plan, win, FROM, EAST, n, { hide, anchors: [player] })
  const leaving = mustLeave(win, FROM, EAST, xz, n)
  assert.deepEqual(placed.map((p) => p.agent).sort((a, b) => a - b), leaving)
  const g = win.packs(EAST).grid
  const per = new Map<number, number>()
  for (const p of placed) {
    const s = laneSegment(g, p.x, p.z)!
    assert.ok(s.axis === 0 && s.a === 25 - EAST.k0, `(${p.x}, ${p.z}) on the far four`)
    per.set(s.line, (per.get(s.line) ?? 0) + 1)
  }
  let walkable = 0
  for (const b of g.h) if (b & SEG.walk) walkable++
  for (const b of g.v) if (b & SEG.walk) walkable++
  const cap = Math.max(2, Math.ceil((SEGMENT_CAP * (n - 1)) / walkable))
  assert.ok(Math.max(...per.values()) > cap, `past the cap of ${cap}: ${[...per.values()]}`)
  for (const [line, v] of per) {
    const already = [...Array(n).keys()].filter((i) => i > 0 && !leaving.includes(i) && (() => { const s = laneSegment(g, xz[2 * i], xz[2 * i + 1]); return s && s.axis === 0 && s.line === line && s.a === 25 - EAST.k0 })()).length
    assert.ok(v + already <= SEGMENT_FULL, `line ${line}: ${v} set down beside ${already}`)
  }
})

test('waking stops at the first resting person who finds no room', () => {
  // The wake test's map, with players who see all of the new window but its fresh column, and more at rest than it takes.
  const map = madeMap(48, 0, 0, (axis, line, a) => ((axis === 'h' ? a : line) < 18 ? 0 : all))
  const win = new CrowdWindow(map, null)
  const from = { k0: 10, m0: 10, epoch: 2 }
  const to = { k0: 11, m0: 10 }
  const n = 1400
  const restN = 800
  const xz = crowdOn(win.packs(from).grid, n, 79)
  for (let i = n - restN; i < n; i++) { xz[2 * i] = REST.x; xz[2 * i + 1] = REST.z }
  const g = win.packs(to).grid
  const anchors = [{ x: g.originX + 13 * P, z: g.originZ + 4 * P }, { x: g.originX + 13 * P, z: g.originZ + 12 * P }]
  const hide = HIDE_SPLIT
  for (let i = 1; i < n - restN; i++) if (outside(xz, i, to)) assert.ok(anchors.every((a) => Math.hypot(a.x - xz[2 * i], a.z - xz[2 * i + 1]) >= hide))
  const plan = planMove(win, from, to, { agentCount: n, xz, anchors, hide, density: 50 })!
  assert.ok(plan)
  const { placed } = holds(plan, win, from, to, n, { hide, anchors })
  const woken = placed.filter((p) => p.agent >= n - restN).map((p) => p.agent).sort((a, b) => a - b)
  assert.ok(woken.length > 0 && woken.length < restN, `${woken.length} woken`)
  assert.deepEqual(woken, [...Array(woken.length).keys()].map((k) => n - restN + k), 'the first ones, in order, and none after the first who found no room')
})

test('a density is held: fewer streets rest the leavers first, then unseen people from the most crowded segments', () => {
  // The map's streets end at line 18 east, so the step east brings no street and loses the west column's. The density
  // asked is under the boot window's, so more must rest than leave.
  const map = madeMap(48, 0, 0, (axis, line, a) => {
    const x0 = axis === 'h' ? a : line
    return x0 >= 19 ? 0 : all
  })
  const win = new CrowdWindow(map, null)
  const from = { k0: 3, m0: 10, epoch: 0 }
  const to = { k0: 4, m0: 10 }
  const boot = win.packs(from).grid
  let walkable = 0
  for (const b of boot.h) if (b & SEG.walk) walkable++
  for (const b of boot.v) if (b & SEG.walk) walkable++
  const n = 1000
  const density = (0.8 * (n - 1)) / walkable
  const xz = crowdOn(boot, n, 41)
  const player = { x: centreOf(to).x - (P - FOLLOW), z: centreOf(to).z }
  xz[0] = player.x; xz[1] = player.z
  const plan = planMove(win, from, to, { agentCount: n, xz, anchors: [player], density })!
  assert.ok(plan)
  const { placed, rested } = holds(plan, win, from, to, n, { hide: HIDE, anchors: [player] })
  const g = win.packs(to).grid
  let fresh = 0
  for (const b of g.h) if (b & SEG.walk) fresh++
  for (const b of g.v) if (b & SEG.walk) fresh++
  const target = Math.round(density * fresh)
  const leavers = [...Array(n).keys()].filter((i) => i > 0 && outside(xz, i, to))
  assert.ok(n - 1 - target > leavers.length, 'more to rest than leave')
  assert.equal(placed.length, 0, 'the window has more than enough: every leaver rests')
  assert.equal(rested.length, n - 1 - target, 'exactly down to the density')
  assert.ok(leavers.every((i) => rested.includes(i)), 'the leavers rest first')
  // The kept people rested come from the most crowded segments (as they stood before the move): nobody unseen is
  // left on a segment more crowded than one somebody was rested from.
  const segOf = (i: number) => { const s = laneSegment(g, xz[2 * i], xz[2 * i + 1]); return s ? `${s.axis},${s.line},${s.a}` : '' }
  const load = new Map<string, number>()
  for (let i = 1; i < n; i++) if (!outside(xz, i, to)) load.set(segOf(i), (load.get(segOf(i)) ?? 0) + 1)
  const restedSet = new Set(rested)
  const keptRested = rested.filter((i) => !leavers.includes(i))
  assert.ok(keptRested.length > 0, 'some kept people rest too')
  const least = Math.min(...keptRested.map((i) => load.get(segOf(i))!))
  for (let i = 1; i < n; i++) {
    if (outside(xz, i, to) || restedSet.has(i) || Math.hypot(player.x - xz[2 * i], player.z - xz[2 * i + 1]) < HIDE) continue
    assert.ok(load.get(segOf(i))! <= least, `${i}: an unseen person left on a segment of ${load.get(segOf(i))}, one rested from a segment of ${least}`)
  }
  // Then unseen people kept, never anyone in sight.
  for (const i of rested) assert.ok(Math.hypot(player.x - xz[2 * i], player.z - xz[2 * i + 1]) >= HIDE)
  assert.equal(plan.woken, 0)
})

test('a density is held: more streets wake resting people out of sight, while the segments take them', () => {
  // The old window's western half has no streets; the new one, a block east, has one more column.
  const map = madeMap(48, 0, 0, (axis, line, a) => ((axis === 'h' ? a : line) < 18 ? 0 : all))
  const win = new CrowdWindow(map, null)
  const from = { k0: 10, m0: 10, epoch: 2 }
  const to = { k0: 11, m0: 10 }
  const boot = win.packs(from).grid
  let walkable = 0
  for (const b of boot.h) if (b & SEG.walk) walkable++
  for (const b of boot.v) if (b & SEG.walk) walkable++
  const n = 900
  const restN = 300
  const xz = crowdOn(boot, n, 43)
  for (let i = n - restN; i < n; i++) { xz[2 * i] = REST.x; xz[2 * i + 1] = REST.z }
  const density = (n - 1 - restN) / walkable
  const player = { x: centreOf(to).x - (P - FOLLOW), z: centreOf(to).z }
  xz[0] = player.x; xz[1] = player.z
  const plan = planMove(win, from, to, { agentCount: n, xz, anchors: [player], density })!
  assert.ok(plan)
  const { placed } = holds(plan, win, from, to, n, { hide: HIDE, anchors: [player] })
  const g = win.packs(to).grid
  let now = 0
  for (const b of g.h) if (b & SEG.walk) now++
  for (const b of g.v) if (b & SEG.walk) now++
  assert.ok(now > walkable)
  const target = Math.round(density * now)
  const woken = placed.filter((p) => p.agent >= n - restN)
  assert.equal(plan.woken, woken.length)
  assert.ok(woken.length > 0, 'resting people woken')
  assert.ok(n - 1 - restN + woken.length <= target, 'never past the density')
  // Woken in order, the first resting first, until the window holds the density or the segments are full.
  assert.deepEqual(woken.map((p) => p.agent).sort((a, b) => a - b), [...Array(woken.length).keys()].map((k) => n - restN + k))
})

test('density 0 rests everyone out of sight; a density that is not a number or not finite is no density', () => {
  const win = new CrowdWindow(FULL, null)
  const n = 400
  const xz = crowdOn(win.packs(FROM).grid, n, 47, PLAYER)
  const zero = planMove(win, FROM, EAST, { agentCount: n, xz, anchors: [PLAYER], density: 0 })!
  const { rested, placed } = holds(zero, win, FROM, EAST, n, { hide: HIDE, anchors: [PLAYER] })
  assert.equal(placed.length, 0)
  const unseen = [...Array(n).keys()].filter((i) => i > 0 && Math.hypot(PLAYER.x - xz[2 * i], PLAYER.z - xz[2 * i + 1]) >= HIDE)
  assert.deepEqual(rested.sort((a, b) => a - b), unseen)
  const plain = planMove(win, FROM, EAST, { agentCount: n, xz, anchors: [PLAYER] })!
  for (const d of [Number.NaN, Number.POSITIVE_INFINITY, -1, Number.NEGATIVE_INFINITY]) {
    const p = planMove(win, FROM, EAST, { agentCount: n, xz, anchors: [PLAYER], density: d })!
    assert.equal(p.rested, 0, `${d}`)
    assert.deepEqual(p.move.rows.subarray(0, p.move.count * ROW_FLOATS), plain.move.rows.subarray(0, plain.move.count * ROW_FLOATS), `${d}`)
  }
})

test('a window at the map\'s edge, with no fresh streets, sets people down on the far ring', () => {
  // The map ends at line 27 east: a step to k0 = 12 brings no street the old window lacked.
  const map = madeMap(48, 0, 0, (axis, line, a) => ((axis === 'h' ? a + 1 : line) <= 26 ? all : 0))
  const win = new CrowdWindow(map, null)
  const from = { k0: 10, m0: 10, epoch: 0 }
  const to = { k0: 11, m0: 10 }
  const n = 500
  const xz = crowdOn(win.packs(from).grid, n, 53)
  const player = { x: centreOf(to).x - (P - FOLLOW), z: centreOf(to).z }
  xz[0] = player.x; xz[1] = player.z
  const plan = planMove(win, from, to, { agentCount: n, xz, anchors: [player] })!
  assert.ok(plan)
  const { placed } = holds(plan, win, from, to, n, { hide: HIDE, anchors: [player] })
  assert.ok(placed.length > 0)
  // Every one of them on a street the old window had too, out of sight.
  for (const p of placed) assert.ok(p.x < (from.k0 + B) * P + LANE + LANE_SPREAD, `(${p.x}, ${p.z})`)
  assert.deepEqual(placed.map((p) => p.agent).sort((a, b) => a - b), mustLeave(win, from, to, xz, n))
})

test('a window with no walkable street refuses every move; scratch rows are used when they are large enough', () => {
  const none = madeMap(40, 0, 0, (axis, line) => (axis === 'v' && line < 20 ? all : 0))
  const win = new CrowdWindow(none, null)
  const n = 100
  const xz = crowdOn(win.packs({ k0: 0, m0: 0 }).grid, n, 61)
  assert.equal(planMove(win, { k0: 0, m0: 0, epoch: 0 }, { k0: 20, m0: 0 }, { agentCount: n, xz, anchors: [{ x: 1e5, z: 1e5 }] }), null)
  assert.equal(planMove(win, { k0: 0, m0: 0, epoch: 0 }, { k0: 20, m0: 0 }, { agentCount: n, xz, anchors: [{ x: 1e5, z: 1e5 }], density: 1 }), null, 'with a density too: no window to rest everyone into')
  assert.equal(planMove(win, { k0: 0, m0: 0, epoch: 0 }, { k0: 20, m0: 0 }, { agentCount: n, xz, anchors: [{ x: 1e5, z: 1e5 }], cut: true, density: 1 }), null, 'nor to cut to')
  const full = new CrowdWindow(FULL, null)
  const xz2 = crowdOn(full.packs(FROM).grid, n, 63, PLAYER)
  const rows = new Float32Array((n - 1) * ROW_FLOATS)
  const p = planMove(full, FROM, EAST, { agentCount: n, xz: xz2, anchors: [PLAYER], rows })!
  assert.equal(p.move.rows, rows)
  const small = new Float32Array((n - 2) * ROW_FLOATS)
  const q = planMove(full, FROM, EAST, { agentCount: n, xz: xz2, anchors: [PLAYER], rows: small })!
  assert.notEqual(q.move.rows, small)
  assert.ok(q.move.rows.length >= (n - 1) * ROW_FLOATS)
  assert.deepEqual(q.move.rows.subarray(0, q.move.count * ROW_FLOATS), p.move.rows.subarray(0, p.move.count * ROW_FLOATS))
})

test('split screen: HIDE_SPLIT from every player, and a move one of them would see waits', () => {
  const win = new CrowdWindow(FULL, null)
  const n = 900
  const xz = crowdOn(win.packs(FROM).grid, n, 67)
  const c = centreOf(EAST)
  const players = [{ x: c.x - 60, z: c.z - 30 }, { x: c.x + 40, z: c.z + 50 }, { x: c.x - 4, z: c.z }]
  const plan = planMove(win, FROM, EAST, { agentCount: n, xz, anchors: players, hide: HIDE_SPLIT })!
  assert.ok(plan)
  holds(plan, win, FROM, EAST, n, { hide: HIDE_SPLIT, anchors: players })
  // A fourth player at the west edge sees the leavers.
  assert.equal(planMove(win, FROM, EAST, { agentCount: n, xz, anchors: [...players, { x: EAST.k0 * P + 10, z: c.z }], hide: HIDE_SPLIT }), null)
})

test('on seed 1337\'s metropolis, a walk east and back keeps every promise with rooms in the window', async () => {
  const { layoutOf, RegionPlaces, regionStart } = await import('../01_Initialize_World/region/regionWorld.ts')
  const pack = packOf(generateLakefront(1337, 64), ZONE.metropolis)
  const layout = layoutOf(pack)
  const placement = regionPlacement(pack, layout, 1337)!
  const METRO = { start: regionStart(pack, layout, new RegionPlaces(pack, layout), placement), map: mapStreetGrid(pack, layout.offset)!, rooms: workplacesAt(placement.workplaces) }
  const win = new CrowdWindow(METRO.map, METRO.rooms)
  const n = 2048
  let at = { ...win.recentre(METRO.start), epoch: 0 }
  let xz = crowdOn(win.packs(at).grid, n, 71, METRO.start)
  let moves = 0
  for (const dk of [1, 1, 1, -1, -1, 0]) {
    const to = { k0: Math.min(win.bounds.k0[1], Math.max(win.bounds.k0[0], at.k0 + dk)), m0: Math.min(win.bounds.m0[1], at.m0 + (dk === 0 ? 1 : 0)) }
    if (to.k0 === at.k0 && to.m0 === at.m0) continue
    const c = centreOf(to)
    const player = { x: c.x - (to.k0 - at.k0) * (P - FOLLOW), z: c.z - (to.m0 - at.m0) * (P - FOLLOW) }
    xz[0] = player.x; xz[1] = player.z
    const plan = planMove(win, at, to, { agentCount: n, xz, anchors: [player], density: (n - 1) / 400 })
    assert.ok(plan, `step to (${to.k0}, ${to.m0})`)
    holds(plan, win, at, to, n, { hide: HIDE, anchors: [player] })
    assert.equal(plan.move.rooms, win.packs(to).rooms)
    // What the crowd would hold after the move: the rows applied.
    const next = xz.slice()
    for (let r = 0; r < plan.move.count; r++) {
      const row = readRow(plan.move.rows, r)
      if (row.op === OP_PLACE) { next[2 * row.agent] = row.pos[0]; next[2 * row.agent + 1] = row.pos[2] }
    }
    for (let i = 1; i < n; i++) if (!isResting(next[2 * i])) assert.ok(!outside(next, i, to), `${i} inside the new window`)
    xz = next
    at = { ...to, epoch: at.epoch + 1 }
    moves++
  }
  assert.ok(moves >= 4)
})

test('the planner\'s copies of the crowd kernel\'s numbers are the kernel\'s: its containment margin, its spawn\'s spread round the lane, a car\'s contact pad and when a car stands', () => {
  const wgsl = readFileSync(new URL('./crowd.wgsl', import.meta.url), 'utf8')
  const one = (re: RegExp, what: string): RegExpExecArray => {
    const m = re.exec(wgsl)
    assert.ok(m, `crowd.wgsl: ${what}`)
    return m
  }
  // clampCity: the keep box's margin past the window's streets (who the crowd keeps, so who a move leaves).
  const clampCity = one(/fn clampCity\(p: vec2f\) -> vec2f \{ return clamp\(p, origin\(\) - ([\d.]+), origin\(\) \+ CITY_SIZE \+ ([\d.]+)\); \}/, 'clampCity')
  assert.equal(Number(clampCity[1]), KEEP_MARGIN)
  assert.equal(Number(clampCity[2]), KEEP_MARGIN)
  // spawn: someone starts between two corners, 0.1 to 0.9 of the way, within ±LANE_SPREAD of the lane.
  const spawn = one(/let p = mix\(c, goal, ([\d.]+) \+ ([\d.]+) \* rand\(i, 8u\)\) \+ vec2f\(0\.0, \(rand\(i, 9u\) - 0\.5\) \* ([\d.]+)\);/, 'spawn\'s place')
  assert.deepEqual([Number(spawn[1]), Number(spawn[2])], [0.1, 0.8])
  assert.equal(Number(spawn[3]), 2 * LANE_SPREAD)
  // A car's contact footprint (its box grown by BODY_PAD) and the speed at or under which it stands.
  assert.equal(Number(one(/const BODY_PAD: f32 = ([\d.]+);/, 'BODY_PAD')[1]), CAR_PAD)
  assert.equal(Number(one(/const CAR_STANDING: f32 = ([\d.]+);/, 'CAR_STANDING')[1]), STANDING)
  // And the planner sets people down as the spawn does: 0.1 to 0.9 of the way between the corners.
  assert.match(readFileSync(new URL('./crowdReseat.ts', import.meta.url), 'utf8'), /const along = 0\.1 \+ 0\.8 \* unit\(epoch, i, salt \+ t \* 8 \+ 2\)/)
})
