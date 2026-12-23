// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the plan a moving street window hands the crowd (crowdSensor.ts CrowdMove.rows):
 * one row per person to set down or re-aim, in the layout crowdApply.wgsl reads, and where a person at rest is kept.
 * The realm plans rows (crowdReseat.ts) and the crowd applies them (crowdSim.ts, crowdHost.ts); the realm must not load
 * crowdCompute.ts, which brings the crowd's shaders with it, so the rows live here alone. Pure: no GPU, no shader.
 * What breaks if it is removed? The planner could not write a plan the apply pass reads, nor tell who is at rest.
 */

/** struct Row (crowdApply.wgsl): head (agent, op, -, -) as vec4u, then pos, vel, pose and the four rows of Brain as vec4f. */
export const ROW_FLOATS = 32
export const ROW_BYTES = ROW_FLOATS * 4
/** A row's op: set the person down (every field but their own pace), or re-aim them (crowdApply.wgsl says when). */
export const OP_PLACE = 1
export const OP_REAIM = 2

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
  for (const [name, , size] of FIELDS) {
    const v = r[name]
    if (v && v.length > size) throw new RangeError(`row ${n}: ${name} holds ${v.length} floats, its slot ${size}`)
  }
  rows.fill(0, o, o + ROW_FLOATS)
  const u = wordsOf(rows)
  u[o] = r.agent
  u[o + 1] = r.op
  for (const [name, at] of FIELDS) {
    const v = r[name]
    if (v) for (let k = 0; k < v.length; k++) rows[o + at + k] = v[k]
  }
}

/** A row's float fields: name, first float, floats. */
const FIELDS = [['pos', 4, 4], ['vel', 8, 4], ['pose', 12, 4], ['brain', 16, 16]] as const
/** Each plan's rows as words (the head's agent and op), made once a plan: a planner writes thousands of rows. */
const WORDS = new WeakMap<Float32Array, Uint32Array>()
function wordsOf(rows: Float32Array): Uint32Array {
  let u = WORDS.get(rows)
  if (!u) {
    u = new Uint32Array(rows.buffer, rows.byteOffset, rows.length)
    WORDS.set(rows, u)
  }
  return u
}

/** Row `n` of a plan as written (writeRow): who, what, and the floats. */
export function readRow(rows: Float32Array, n: number): { agent: number; op: number; pos: Float32Array; vel: Float32Array; pose: Float32Array; brain: Float32Array } {
  const o = n * ROW_FLOATS
  const u = new Uint32Array(rows.buffer, rows.byteOffset, rows.length)
  return { agent: u[o], op: u[o + 1], pos: rows.slice(o + 4, o + 8), vel: rows.slice(o + 8, o + 12), pose: rows.slice(o + 12, o + 16), brain: rows.slice(o + 16, o + 32) }
}

/**
 * Where a person at rest stands: far off every map (the city and every region lie at positive coordinates, a few
 * kilometres across) and under the ground, where the crowd's kernels leave them as they are (crowd.wgsl: simulate,
 * binAgents and cull skip anyone below REST_FLOOR), so they are neither drawn, sensed, binned nor moved. A travelling
 * window rests people where its streets are fewer than the start's and sets them down again where there are more
 * (crowdReseat.ts plans both with place rows).
 */
export const REST = Object.freeze({ x: -65536, y: -100, z: -65536 })
/** Below this height a pedestrian is at rest (crowd.wgsl's `p.y < -50.0`), m: REST.y lies under it. */
export const REST_FLOOR = -50
/** Whether a readback's x is a resting pedestrian's (every map and the city lie far above it). */
export const isResting = (x: number): boolean => x <= REST.x / 2

/**
 * A copy of a crowd's (x, z) rows with everyone at rest read as nobody: not a number, as a pedestrian the crowd has not
 * placed reads (spatial.ts checkCrowd). `xz` itself is never written: a reader's scratch keeps the last good reading for
 * a read the bridge refused.
 */
export function unplacedAtRest(xz: Float32Array): Float32Array {
  const out = xz.slice()
  for (let i = 0; i < out.length; i += 2) {
    if (!isResting(out[i])) continue
    out[i] = Number.NaN
    out[i + 1] = Number.NaN
  }
  return out
}

/** The people with a place among a crowd's first `n` (x, z) rows, in order, split into x and z: nobody at rest, and no row whose place is not a number. */
export function placedTables(xz: Float32Array, n: number): { x: Float32Array<ArrayBuffer>; z: Float32Array<ArrayBuffer> } {
  const placed = (i: number) => Number.isFinite(xz[2 * i]) && Number.isFinite(xz[2 * i + 1]) && !isResting(xz[2 * i])
  let count = 0
  for (let i = 0; i < n; i++) if (placed(i)) count++
  const x = new Float32Array(count), z = new Float32Array(count)
  for (let i = 0, r = 0; i < n; i++) if (placed(i)) { x[r] = xz[2 * i]; z[r] = xz[2 * i + 1]; r++ }
  return { x, z }
}

/**
 * Person `row`'s place in a crowd frame or pose copy (4 floats a person, x, feet y, z first) into `out`: not a number
 * where the frame has no such row, or the person is not in the world (at rest, at or under REST_FLOOR), so a caption, a
 * voice or a label never points at the far place a person at rest is kept.
 */
export function rowPlace(frame: Float32Array, row: number, out: { x: number; y: number; z: number }): void {
  const o = 4 * row, y = Number.isInteger(row) && row >= 0 && o + 2 < frame.length ? frame[o + 1] : Number.NaN
  const here = y > REST_FLOOR
  out.x = here ? frame[o] : Number.NaN
  out.y = here ? y : Number.NaN
  out.z = here ? frame[o + 2] : Number.NaN
}
