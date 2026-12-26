// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It holds the Performance parts to what they claim (carPerf.ts) and the record the physics
 * is given to its bounds (car.ts CarPerf, PERF_RANGE, clampPerf, revLimit): a car nobody touched is the car as it
 * came with its own gearing; every part only ever adds power, force, grip and braking and only ever takes mass away,
 * so no build makes a car stop or hold the road worse than the fleet's; a final drive trades force for top speed and
 * nothing else; an electric car's map counts and its intake, exhaust, engine build and forced induction never do; and
 * nothing the page can send, however malformed, leaves the range.
 * What breaks if it is removed? A table edit could ship a part that weakens the brakes or the tyres, or a build that
 * hands the physics a number outside the range it was proven in.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CAR, PERF_KEYS, PERF_RANGE, STOCK_PERF, VEHICLE_KINDS, clampPerf, revLimit, type CarPerf } from './car.ts'
import { BUILD_SLOTS, STOCK, fitBuild, type Build, type BuildSlot } from './carBuild.ts'
import { KIND_POWERTRAIN, POWERTRAINS } from './carSound.ts'
import { MAP_ON_BOOST, PERF_PARTS, isStockPerf, perfOf, redlineSpeed } from './carPerf.ts'

const PERFORMANCE: readonly BuildSlot[] = ['intake', 'exhaustSystem', 'engine', 'boost', 'map', 'finalDrive', 'compound', 'brakes', 'springs', 'weight']
const KINDS = VEHICLE_KINDS.map((k) => k.id)
const electric = (kind: (typeof KINDS)[number]): boolean => POWERTRAINS[KIND_POWERTRAIN[kind]].fuel === 'electric'
const near = (a: number, b: number, eps = 1e-9): boolean => Math.abs(a - b) <= eps * Math.max(1, Math.abs(a), Math.abs(b))
/** A deterministic stream of builds over the Performance slots. */
function* builds(n: number): Generator<Build> {
  let s = 0x2545f491
  const next = (): number => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s }
  for (let i = 0; i < n; i++) {
    const b: Record<string, number> = { ...STOCK }
    for (const slot of PERFORMANCE) b[slot] = next() % BUILD_SLOTS[slot].options.length
    yield b as unknown as Build
  }
}

test('the tables have one row for every option of every Performance slot, and row 0 is the car as it came', () => {
  const rows: Record<string, number> = {
    intake: PERF_PARTS.intake.length, exhaustSystem: PERF_PARTS.exhaustSystem.length, engine: PERF_PARTS.engine.length, boost: PERF_PARTS.boost.length,
    map: PERF_PARTS.map.length, finalDrive: PERF_PARTS.finalDrive.length, compound: PERF_PARTS.compound.length, brakes: PERF_PARTS.brakes.length,
    springs: PERF_PARTS.springs.length, weight: PERF_PARTS.weight.length,
  }
  for (const slot of PERFORMANCE) {
    assert.equal(BUILD_SLOTS[slot].group, 'Performance')
    assert.equal(rows[slot], BUILD_SLOTS[slot].options.length, `${slot} rows`)
  }
  assert.equal(PERF_PARTS.mapElectric.length, PERF_PARTS.map.length)
  assert.equal(PERF_PARTS.dampers.length, PERF_PARTS.springs.length)
  for (const t of [PERF_PARTS.intake, PERF_PARTS.exhaustSystem, PERF_PARTS.engine, PERF_PARTS.boost]) assert.deepEqual(t[0], [1, 1])
  for (const t of [PERF_PARTS.finalDrive, PERF_PARTS.compound, PERF_PARTS.brakes, PERF_PARTS.dampers, PERF_PARTS.weight]) assert.equal(t[0], 1)
  assert.equal(PERF_PARTS.map[0], 0)
  assert.equal(PERF_PARTS.mapElectric[0], 0)
  // The rig's own ride frequency: four springs of 30 s⁻² under one chassis.
  assert.ok(Math.abs(PERF_PARTS.springs[0] - Math.sqrt(4 * 30) / (2 * Math.PI)) < 0.005)
  assert.ok(MAP_ON_BOOST > 1)
})

test('every step of a part is worth at least the step before it, and never less than the car as it came', () => {
  for (const t of [PERF_PARTS.intake, PERF_PARTS.exhaustSystem, PERF_PARTS.engine]) {
    for (let i = 1; i < t.length; i++) {
      assert.ok(t[i][0] > t[i - 1][0] && t[i][1] > t[i - 1][1], 'power and force both grow with the step')
      // A breathing part is worth more at the top of the rev range than at the bottom: more power than force.
      assert.ok(t[i][0] >= t[i][1])
    }
  }
  // One turbocharger, two, a supercharger: all above the car as it came; the supercharger's force is its power.
  for (let i = 1; i < PERF_PARTS.boost.length; i++) assert.ok(PERF_PARTS.boost[i][0] > 1.2 && PERF_PARTS.boost[i][1] > 1.1)
  assert.ok(PERF_PARTS.boost[2][0] > PERF_PARTS.boost[1][0])
  assert.equal(PERF_PARTS.boost[3][0], PERF_PARTS.boost[3][1])
  assert.ok(PERF_PARTS.boost[1][1] < PERF_PARTS.boost[1][0], 'a turbine wakes late: less force than power')
  for (const t of [PERF_PARTS.map, PERF_PARTS.mapElectric, PERF_PARTS.compound, PERF_PARTS.brakes, PERF_PARTS.springs, PERF_PARTS.dampers]) {
    for (let i = 1; i < t.length; i++) assert.ok(t[i] > t[i - 1])
  }
  for (let i = 1; i < PERF_PARTS.weight.length; i++) assert.ok(PERF_PARTS.weight[i] < PERF_PARTS.weight[i - 1] && PERF_PARTS.weight[i] > 0.8)
  // The tyre table stays inside what a tyre on dry asphalt does: a road tyre 0.8 to 1.0, a racing tyre up to 1.8.
  assert.ok(CAR.frictionSlip * PERF_PARTS.compound[PERF_PARTS.compound.length - 1] <= 1.8)
  // Ride frequencies: the road car's band is left by the first step and the last stays inside a race car's.
  assert.ok(PERF_PARTS.springs[1] >= 1.5 && PERF_PARTS.springs[PERF_PARTS.springs.length - 1] <= 3)
  assert.ok(PERF_PARTS.finalDrive[1] > 1 && PERF_PARTS.finalDrive[2] < 1)
})

test('a car nobody touched is the car as it came, with the top speed of its own gearing', () => {
  for (const kind of KINDS) {
    for (const build of [null, STOCK, fitBuild({ ...STOCK, rim: 3, spoiler: 2 }, kind)]) {
      const p = perfOf(build, kind)
      assert.ok(isStockPerf(p), `${kind}`)
      assert.ok(near(p.topSpeed, redlineSpeed(kind)), `${kind} top speed`)
    }
  }
  // v = N·2π·r / (60·g_top·g_final): the sedan's four at 6200 rpm in a 0.78 fifth on a 3.9 final drive, 0.34 m wheels.
  assert.ok(Math.abs(redlineSpeed('sedan') - (6200 / (0.78 * 3.9)) * 2 * Math.PI * 0.34 / 60) < 1e-9)
  assert.ok(Math.abs(redlineSpeed('sedan') * 3.6 - 261) < 1)
  // A coach's diesel runs out of revs at motorway speed, a courier robot's motor at town speed.
  assert.ok(redlineSpeed('coach') * 3.6 > 100 && redlineSpeed('coach') * 3.6 < 130)
  assert.ok(redlineSpeed('courier') * 3.6 > 40 && redlineSpeed('courier') * 3.6 < 60)
  assert.ok(isStockPerf(STOCK_PERF))
  assert.ok(!isStockPerf({ ...STOCK_PERF, grip: 1.08 }))
})

test('no build stops or holds the road worse than the fleet\'s car, and every record is inside the range', () => {
  for (const kind of KINDS) {
    for (const b of builds(400)) {
      const p = perfOf(b, kind)
      for (const key of PERF_KEYS) assert.ok(p[key] >= PERF_RANGE[key][0] && p[key] <= PERF_RANGE[key][1], `${kind} ${key} ${p[key]}`)
      assert.ok(p.grip >= 1 && p.brake >= 1 && p.mass <= 1 && p.power >= 1 && p.stiffness >= 1 && p.damping >= 1)
      // Force falls under 1 only by a long final drive, and then by no more than the ratio.
      assert.ok(p.force >= PERF_PARTS.finalDrive[2] - 1e-12)
    }
  }
  assert.equal(PERF_RANGE.grip[0], 1)
  assert.equal(PERF_RANGE.brake[0], 1)
  assert.equal(PERF_RANGE.mass[1], 1)
})

test('each slot does its own job and no other', () => {
  const base = perfOf(STOCK, 'sedan')
  const only = (slot: BuildSlot, value: number): CarPerf => perfOf({ ...STOCK, [slot]: value }, 'sedan')
  const same = (p: CarPerf, keys: (keyof CarPerf)[]): void => { for (const k of keys) assert.equal(p[k], base[k], k) }
  for (const slot of ['intake', 'exhaustSystem', 'engine', 'boost'] as const) {
    for (let v = 1; v < BUILD_SLOTS[slot].options.length; v++) {
      const p = only(slot, v)
      assert.ok(near(p.power, PERF_PARTS[slot][v][0]) && near(p.force, PERF_PARTS[slot][v][1]), `${slot} ${v}`)
      same(p, ['grip', 'brake', 'mass', 'stiffness', 'damping', 'topSpeed'])
    }
  }
  for (let v = 1; v < 4; v++) {
    assert.equal(only('compound', v).grip, PERF_PARTS.compound[v]); same(only('compound', v), ['power', 'force', 'brake', 'mass', 'stiffness', 'damping', 'topSpeed'])
    assert.equal(only('brakes', v).brake, PERF_PARTS.brakes[v]); same(only('brakes', v), ['power', 'force', 'grip', 'mass', 'stiffness', 'damping', 'topSpeed'])
    assert.equal(only('weight', v).mass, PERF_PARTS.weight[v]); same(only('weight', v), ['power', 'force', 'grip', 'brake', 'stiffness', 'damping', 'topSpeed'])
    const s = only('springs', v)
    assert.ok(near(s.stiffness, (PERF_PARTS.springs[v] / PERF_PARTS.springs[0]) ** 2))
    assert.equal(s.damping, PERF_PARTS.dampers[v])
    same(s, ['power', 'force', 'grip', 'brake', 'mass', 'topSpeed'])
    assert.ok(near(only('map', v).power, 1 + PERF_PARTS.map[v]))
  }
  // Engine parts multiply: the whole is the product of the parts, and a map is worth more on a boosted engine.
  const all = perfOf({ ...STOCK, intake: 3, exhaustSystem: 3, engine: 3, boost: 2, map: 3 }, 'sedan')
  const product = PERF_PARTS.intake[3][0] * PERF_PARTS.exhaustSystem[3][0] * PERF_PARTS.engine[3][0] * PERF_PARTS.boost[2][0] * (1 + PERF_PARTS.map[3] * MAP_ON_BOOST)
  assert.ok(near(all.power, product))
  assert.ok(all.power > 2 && all.power < PERF_RANGE.power[1], 'a whole engine build about doubles the power, inside the range')
  assert.ok(only('map', 3).power < perfOf({ ...STOCK, boost: 1, map: 3 }, 'sedan').power / PERF_PARTS.boost[1][0])
})

test('a final drive trades force for top speed and nothing else', () => {
  for (const kind of KINDS) {
    const base = perfOf(STOCK, kind)
    for (const v of [1, 2]) {
      const p = perfOf({ ...STOCK, finalDrive: v }, kind)
      const ratio = PERF_PARTS.finalDrive[v]
      assert.ok(near(p.force, ratio) && near(p.topSpeed, base.topSpeed / ratio), `${kind} ${v}`)
      assert.ok(near(p.force * p.topSpeed, base.force * base.topSpeed), 'force × top speed is the engine\'s, whatever the ratio')
      assert.equal(p.power, 1)
    }
  }
})

test('an electric car takes a map and gearing, and nothing that burns', () => {
  for (const kind of KINDS.filter(electric)) {
    const burning = perfOf({ ...STOCK, intake: 3, exhaustSystem: 3, engine: 3, boost: 2 }, kind)
    assert.ok(isStockPerf(burning), `${kind}: an intake, an exhaust, an engine build and a turbocharger count for nothing`)
    // And the build never keeps them (carBuild.ts fits).
    const fitted = fitBuild({ ...STOCK, intake: 3, exhaustSystem: 3, engine: 3, boost: 2, map: 2, compound: 2 }, kind)
    assert.deepEqual([fitted.intake, fitted.exhaustSystem, fitted.engine, fitted.boost], [0, 0, 0, 0])
    assert.deepEqual([fitted.map, fitted.compound], [2, 2])
    const mapped = perfOf({ ...STOCK, map: 3, boost: 2 }, kind)
    assert.ok(near(mapped.power, 1 + PERF_PARTS.mapElectric[3]) && near(mapped.force, 1 + PERF_PARTS.mapElectric[3]))
  }
  assert.ok(KINDS.filter(electric).length >= 4 && KINDS.filter((k) => !electric(k)).length >= 6)
})

test('an option index that is no option is the car as it came', () => {
  const odd = { ...STOCK, intake: 9, boost: -1, compound: 2.5, brakes: Number.NaN, weight: 99, springs: 7, map: 12, finalDrive: 3 } as Build
  assert.ok(isStockPerf(perfOf(odd, 'sedan')))
  assert.ok(isStockPerf(perfOf(STOCK, 'no such kind' as 'sedan')))
})

test('clampPerf: nothing the page can send leaves the range', () => {
  assert.deepEqual(clampPerf(null), STOCK_PERF)
  assert.deepEqual(clampPerf(undefined), STOCK_PERF)
  assert.deepEqual(clampPerf('fast'), STOCK_PERF)
  assert.deepEqual(clampPerf([]), STOCK_PERF)
  assert.deepEqual(clampPerf({}), STOCK_PERF)
  const wild = clampPerf({ power: 1e9, force: -3, grip: 0.1, brake: 0, mass: 5, stiffness: Number.POSITIVE_INFINITY, damping: Number.NaN, topSpeed: -1, extra: 7 })
  assert.deepEqual(wild, { power: PERF_RANGE.power[1], force: PERF_RANGE.force[0], grip: 1, brake: 1, mass: 1, stiffness: 1, damping: 1, topSpeed: PERF_RANGE.topSpeed[0] })
  assert.deepEqual(Object.keys(wild), [...PERF_KEYS])
  const fine = { power: 1.5, force: 1.2, grip: 1.2, brake: 1.1, mass: 0.9, stiffness: 2, damping: 1.2, topSpeed: 60 }
  assert.deepEqual(clampPerf(fine), fine)
  assert.notEqual(clampPerf(fine), fine, 'a copy: the caller\'s record is not the car\'s')
  assert.ok(Object.isFrozen(STOCK_PERF) && Object.isFrozen(PERF_RANGE) && Object.isFrozen(PERF_KEYS))
  // A string that looks like a number is not one.
  assert.equal(clampPerf({ grip: '1.4' }).grip, 1)
})

test('revLimit: whole drive below 96 % of the gearing\'s speed, none at it, a straight fade between', () => {
  assert.equal(revLimit(0, 50), 1)
  assert.equal(revLimit(47.9, 50), 1)
  assert.equal(revLimit(48, 50), 1)
  assert.ok(Math.abs(revLimit(49, 50) - 0.5) < 1e-12)
  assert.equal(revLimit(50, 50), 0)
  assert.equal(revLimit(80, 50), 0)
  let last = 1
  for (let v = 47; v <= 51; v += 0.05) { const k = revLimit(v, 50); assert.ok(k <= last + 1e-12 && k >= 0 && k <= 1); last = k }
  // The stock record's gearing never runs out below the range's fastest speed.
  assert.equal(revLimit(PERF_RANGE.topSpeed[1] * 0.96, STOCK_PERF.topSpeed), 1)
})
