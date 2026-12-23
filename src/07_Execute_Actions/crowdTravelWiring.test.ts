// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It pins the page-side wiring of a generated region's travelling crowd window, which the
 * engine carries and Node cannot run: the page sends the worker the whole map's grid; the crowd is never drawn further
 * off than the planner keeps people it sets down or rests (REGION_REACH, or REGION_REACH_SPLIT on a shared screen),
 * whatever the tier asks; the HUD counts the people in the world (CrowdState.about); crowd.positions reads someone at
 * rest as nobody (NaN, as an unplaced person reads) on a copy, never in the engine's own scratch, so a read the bridge
 * refused leaves the last good one; the script tables leave them out, and any row that is not a number; a conversation
 * partner at rest has no place for a caption or a voice; and the docs say so. The helpers run here (crowdRows.ts); the
 * engine's use of them is source-level, as the other wiring tests are; the realm's side runs for real in
 * crowdTravel.test.ts.
 * What breaks if it is removed? The page could stop sending the map (the crowd would stay round the start), draw people
 * being set down on a High tier's 450 m, count people who are not in the world, hand a script rows at -65536 m or
 * rows that are not a number, or caption a partner 97 km away.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { HIDE, HIDE_SPLIT, REGION_REACH, REGION_REACH_SPLIT } from '../03_Spawn_Agents/crowdReseat.ts'
import { isResting, placedTables, REST, rowPlace, unplacedAtRest } from '../03_Spawn_Agents/crowdRows.ts'

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), 'utf8')
const flat = (s: string) => s.replace(/\s+/g, ' ')
const before = (src: string, first: string, second: string, why: string) => {
  const a = src.indexOf(first), b = src.indexOf(second)
  assert.ok(a >= 0, `missing ${first}`)
  assert.ok(b >= 0, `missing ${second}`)
  assert.ok(a < b, why)
}

test('the page sends the worker the whole map\'s grid for a generated region, in the realm\'s own boot', () => {
  const src = flat(read('./engine.ts'))
  assert.ok(src.includes('const propMap = pack && layout && streets ? mapStreetGrid(pack, layout.offset) : null'))
  assert.ok(src.includes('...(propMap && { crowdMap: propMap }),'))
  before(src, 'simBoot = SimClient.create({', '...(propMap && { crowdMap: propMap }),', 'in the worker\'s init')
  before(src, '...(propMap && { crowdMap: propMap }),', '}, undefined, { signal: abandon.signal,', 'in the init, not the client\'s options')
})

test('nobody is drawn further off than the planner keeps clear of, on any tier, one player or several', () => {
  const src = flat(read('./engine.ts'))
  assert.ok(src.includes('const reach = players > 1 ? REGION_REACH_SPLIT : REGION_REACH'))
  assert.ok(src.includes('const hidden = (c: CullSettings): CullSettings => (empty ? { ...c, maxDistance: 0 } : propMap ? { ...c, maxDistance: Math.min(c.maxDistance, reach) } : c)'))
  // Every way the cull is set goes through it: the first tier and every later one (the governor, the console).
  assert.ok(src.includes('cull: hidden({ lodDistance: first.lodDistance, nearRadius: first.nearRadius, density: first.crowdDensity, maxDistance: first.maxDistance }),'))
  assert.ok(src.includes('setCrowd: (c) => { live.cull = hidden(c); live.crowd?.setCull(live.cull) },'))
  assert.equal((src.match(/live\.cull = /g) ?? []).length, 1, 'no other way round the cap')
  // The planner keeps everyone it moves at least HIDE from every player: the draw cap, plus 27 m for the camera behind
  // the player and a step's lag, plus 3 m to spare.
  assert.equal(HIDE - REGION_REACH, 30)
  assert.equal(HIDE_SPLIT - REGION_REACH_SPLIT, 30)
})

test('the HUD counts the people in the world, and a script or a check never reads someone at rest as a place', () => {
  // The helpers: a copy with everyone at rest as NaN (the rows given are never written), and the tables of the people
  // with a place (none at rest, none that is not a number, in order).
  const xz = new Float32Array([10, 10, REST.x, REST.z, 100, 200, Number.NaN, Number.NaN, 5, 6])
  const before0 = xz.slice()
  const out = unplacedAtRest(xz)
  assert.deepEqual([...xz], [...before0], 'the rows given are left as they are')
  assert.deepEqual([...out], [10, 10, Number.NaN, Number.NaN, 100, 200, Number.NaN, Number.NaN, 5, 6])
  assert.deepEqual(placedTables(xz, 5), { x: new Float32Array([10, 100, 5]), z: new Float32Array([10, 200, 6]) })
  assert.deepEqual(placedTables(xz, 3), { x: new Float32Array([10, 100]), z: new Float32Array([10, 200]) })
  // Fresh copies, never a view of the scratch: a script's tables stay as they were read.
  const tables = placedTables(xz, 5)
  assert.ok(tables.x.buffer !== xz.buffer && tables.z.buffer !== xz.buffer && tables.x.buffer !== tables.z.buffer)
  // A read the bridge refused leaves the scratch as it was: positions read in between never left a NaN in it, so the
  // tables read from it are the last good ones.
  const scratch = new Float32Array([10, 10, REST.x, REST.z, 100, 200])
  unplacedAtRest(scratch)
  assert.deepEqual(placedTables(scratch, 3), { x: new Float32Array([10, 100]), z: new Float32Array([10, 200]) })
  const src = flat(read('./engine.ts'))
  assert.ok(src.includes('pedestrians: this.places && !this.streets ? 0 : st.crowd.about ?? this.options.agents - 1, vehicles'))
  // crowd.positions: someone at rest is NaN, as an unplaced person reads (spatial.ts checkCrowd counts them as nobody),
  // on a copy.
  assert.ok(src.includes('b.agentXZ(this.crowdXZ) return unplacedAtRest(this.crowdXZ)'))
  // The script tables: the people in the world alone, row 0 the player's own body.
  assert.ok(src.includes('b.agentXZ(this.crowdXZ) // The people with a place alone: nobody at rest, no row that is not a number (crowdRows.ts placedTables). const people = placedTables(this.crowdXZ, n) crowdX = people.x crowdZ = people.z'))
  // Nothing else writes the scratch.
  assert.equal((src.match(/this\.crowdXZ\[[^\]]+\] =|this\.crowdXZ\.(fill|set)\(/g) ?? []).length, 0)
  assert.ok(flat(read('../../docs/crimson-noir-script.md')).includes('so `crowd.n` counts the people the city has and no row is a place that is not a number.'))
  // Every place the crowd's own (x, z) is read on the page is one of these two.
  assert.equal((src.match(/b\.agentXZ\(this\.crowdXZ\)/g) ?? []).length, 2)
  // What they rest on: REST is far below every map, and isResting tells it from every place on one.
  assert.ok(isResting(REST.x))
  assert.ok(!isResting(0) && !isResting(-1000) && !isResting(Number.NaN))
})

test('a conversation partner a cut rested has no place: their caption is words alone and their voice holds where it was', () => {
  // rowPlace: a frame's row where it stands; NaN for someone at rest (under the floor), and for a row past the frame.
  const frame = new Float32Array([0, 0, 0, 0, 12, 0.1, 34, 0, REST.x, REST.y, REST.z, 0])
  const at = { x: 1, y: 1, z: 1 }
  rowPlace(frame, 1, at)
  assert.deepEqual([at.x, at.y, at.z], [12, Math.fround(0.1), 34])
  for (const row of [2, 3, -1, 1.5]) {
    rowPlace(frame, row, at)
    assert.ok(Number.isNaN(at.x) && Number.isNaN(at.y) && Number.isNaN(at.z), `row ${row}`)
  }
  const src = flat(read('./engine.ts'))
  // Followed from every state, seeded from the pose copy, and captioned from either: all through rowPlace.
  assert.ok(src.includes('private talkFollow(frame: Float32Array): void { rowPlace(frame, this.talkRow, this.talkAt) }'))
  assert.ok(src.includes('rowPlace(this.crowdPose, r, this.talkAt)'))
  assert.ok(src.includes('if (row === this.talkRow) { at.x = this.talkAt.x; at.z = this.talkAt.z } else if (row > 0) rowPlace(this.crowdPose, row, at) else { at.x = Number.NaN; at.z = Number.NaN }'))
  assert.ok(src.includes("this.captions.push({ kind: 'speech', phase, source: row, x: at.x, z: at.z, t: this.audio.clock, label, agent: row }, this.rig.pose)"))
  // The talk scan reads a place that is not a number as gone, as it reads one under the floor.
  assert.ok(src.includes('!Number.isFinite(x + y + z) || !(y > HIDDEN_Y)'))
  // Every read of the followed row goes through talkAt (no other read of the frame's rows for the talk).
  assert.equal((src.match(/at\.y = /g) ?? []).length, 0)
})
