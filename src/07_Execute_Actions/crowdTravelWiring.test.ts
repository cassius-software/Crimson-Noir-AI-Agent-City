// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It pins the page-side wiring of a generated region's travelling crowd window, which the
 * engine carries and Node cannot run: the page sends the worker the whole map's grid; the crowd is never drawn further
 * off than the planner keeps people it sets down or rests (REGION_REACH, or REGION_REACH_SPLIT on a shared screen),
 * whatever the tier asks; the HUD counts the people in the world (CrowdState.about); crowd.positions reads someone at
 * rest as nobody (NaN, as an unplaced person reads); the script tables leave them out; and the docs say so.
 * Source-level, as the other wiring tests are; the realm's side runs for real in crowdTravel.test.ts.
 * What breaks if it is removed? The page could stop sending the map (the crowd would stay round the start), draw people
 * being set down on a High tier's 450 m, count people who are not in the world, or hand a script rows at -65536 m.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { HIDE, HIDE_SPLIT, REGION_REACH, REGION_REACH_SPLIT } from '../03_Spawn_Agents/crowdReseat.ts'
import { isResting, REST } from '../03_Spawn_Agents/crowdRows.ts'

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
  const src = flat(read('./engine.ts'))
  assert.ok(src.includes('pedestrians: this.places && !this.streets ? 0 : st.crowd.about ?? this.options.agents - 1, vehicles'))
  // crowd.positions: someone at rest is NaN, as an unplaced person reads (spatial.ts checkCrowd counts them as nobody).
  assert.ok(src.includes('b.agentXZ(this.crowdXZ) atRestUnplaced(this.crowdXZ) return this.crowdXZ.slice()'))
  assert.ok(src.includes('function atRestUnplaced(xz: Float32Array): void { for (let i = 0; i < xz.length; i += 2) { if (!isResting(xz[i])) continue xz[i] = Number.NaN xz[i + 1] = Number.NaN } }'))
  // The script tables: the people in the world alone, row 0 the player's own body.
  assert.ok(src.includes('b.agentXZ(this.crowdXZ) let about = 0 for (let i = 0; i < n; i++) if (!isResting(this.crowdXZ[2 * i])) about++ crowdX = new Float32Array(about) crowdZ = new Float32Array(about) for (let i = 0, r = 0; i < n; i++) if (!isResting(this.crowdXZ[2 * i])) { crowdX[r] = this.crowdXZ[2 * i]; crowdZ[r] = this.crowdXZ[2 * i + 1]; r++ }'))
  assert.ok(flat(read('../../docs/crimson-noir-script.md')).includes('so `crowd.n` counts the people the city has and no row is a place that is not a number.'))
  // Every place the crowd's own (x, z) is read on the page is one of these two.
  assert.equal((src.match(/b\.agentXZ\(this\.crowdXZ\)/g) ?? []).length, 2)
  // What they rest on: REST is far below every map, and isResting tells it from every place on one.
  assert.ok(isResting(REST.x))
  assert.ok(!isResting(0) && !isResting(-1000) && !isResting(Number.NaN))
})
