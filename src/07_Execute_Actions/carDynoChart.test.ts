// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It holds the Garage's dyno drawing (carDynoChart.ts) to the sheet it draws: round ticks
 * that cover both curves, every point of a curve inside the plot, the build's curve over the car's as it came and
 * only one curve for a car nobody built, the readout's nearest sample, and rows whose words and changes are the
 * sheet's numbers with the right sign.
 * What breaks if it is removed? A curve could run off the card, or a row could print a gain as a loss.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { STOCK, type Build } from './carBuild.ts'
import { dynoOf } from './carDyno.ts'
import { CHART, dynoChart, dynoRows, dynoStrip, gearName, nearest, niceStep, pointAt, speedAt } from './carDynoChart.ts'
import { perfOf } from './carPerf.ts'

const FULL: Build = { ...STOCK, intake: 3, exhaustSystem: 3, engine: 3, boost: 2, map: 3, finalDrive: 1, compound: 3, brakes: 3, springs: 3, weight: 3 }
const sheet = (kind: 'sedan' | 'coupe' | 'courier' | 'coach', build: Build | null) => dynoOf({ kind, perf: perfOf(build, kind) })
const points = (d: string): [number, number][] => d.slice(1).split('L').map((p) => p.split(' ').map(Number) as [number, number])

test('niceStep: 1, 2, 2.5 or 5 times a power of ten, and never more steps than asked', () => {
  assert.equal(niceStep(180, 5), 50)
  assert.equal(niceStep(90, 4), 25)
  assert.equal(niceStep(194, 4), 50)
  assert.equal(niceStep(49, 5), 10)
  assert.equal(niceStep(7, 4), 2)
  assert.equal(niceStep(0, 4), 1)
  assert.equal(niceStep(Number.NaN, 4), 1)
  for (const span of [3, 17, 49, 90, 121, 180, 259, 1234]) {
    for (const most of [3, 4, 5]) {
      const step = niceStep(span, most)
      assert.ok(Math.ceil(span / step - 1e-9) <= most, `${span} in ${most}: ${step}`)
      const mantissa = step / 10 ** Math.floor(Math.log10(step))
      assert.ok([1, 2, 2.5, 5].some((m) => Math.abs(m - mantissa) < 1e-9), `${step}`)
    }
  }
})

test('the chart covers both curves with round ticks, and every point stands inside the plot', () => {
  for (const kind of ['sedan', 'coupe', 'courier', 'coach'] as const) {
    const base = sheet(kind, null), built = sheet(kind, FULL)
    const c = dynoChart(built, base)
    assert.ok(c.xMax >= Math.max(base.topSpeed, built.topSpeed) * 3.6 - 1e-9 && c.yMax >= Math.max(base.peakPower, built.peakPower) - 1e-9, kind)
    assert.ok(c.xTicks.length >= 2 && c.xTicks.length <= 6 && c.yTicks.length >= 2 && c.yTicks.length <= 5, `${kind}: ${c.xTicks.length} × ${c.yTicks.length} ticks`)
    assert.equal(c.xTicks[0].label, '0')
    assert.equal(c.yTicks[0].label, '0')
    assert.equal(c.xTicks[c.xTicks.length - 1].label, String(c.xMax))
    assert.equal(c.yTicks[c.yTicks.length - 1].label, String(c.yMax))
    assert.equal(c.xTicks[0].at, CHART.left)
    assert.equal(c.yTicks[0].at, CHART.height - CHART.bottom)
    assert.ok(c.base !== null)
    for (const d of [c.build, c.base]) {
      assert.match(d, /^M[\d.]+ [\d.]+(L[\d.]+ [\d.]+)+$/)
      const pts = points(d)
      assert.equal(pts.length, built.curve.length)
      for (const [x, y] of pts) {
        assert.ok(x >= CHART.left - 0.11 && x <= CHART.width - CHART.right + 0.11, `${kind} x ${x}`)
        assert.ok(y >= CHART.top - 0.11 && y <= CHART.height - CHART.bottom + 0.11, `${kind} y ${y}`)
      }
      // Each curve starts at rest with no power: the plot's own corner.
      assert.deepEqual(pts[0], [CHART.left, CHART.height - CHART.bottom])
    }
    // The built car's curve stands over the car's as it came at its peak (y grows downward).
    assert.ok(Math.min(...points(c.build).map((p) => p[1])) < Math.min(...points(c.base).map((p) => p[1])), kind)
  }
  // A car nobody built: one curve, whichever way that is said.
  const only = sheet('sedan', null)
  assert.equal(dynoChart(only, null).base, null)
  assert.equal(dynoChart(only, only).base, null)
  assert.equal(dynoChart(only, null).xMax, 200)
  assert.equal(dynoChart(only, null).yMax, 100)
})

test('the readout: the sample nearest the pointer, and a pointer\'s place back to a road speed', () => {
  const s = sheet('sedan', FULL)
  const c = dynoChart(s, sheet('sedan', null))
  assert.equal(nearest(s.curve, -50), s.curve[0])
  assert.equal(nearest(s.curve, 1e6), s.curve[s.curve.length - 1])
  for (const p of s.curve) assert.equal(nearest(s.curve, p.speed * 3.6), p)
  assert.equal(speedAt(CHART.left, c.xMax), 0)
  assert.equal(speedAt(CHART.width - CHART.right, c.xMax), c.xMax)
  assert.equal(speedAt(-99, c.xMax), 0)
  assert.equal(speedAt(9999, c.xMax), c.xMax)
  const mid = pointAt(c.xMax / 2, c.yMax / 2, c)
  assert.ok(Math.abs(speedAt(mid.x, c.xMax) - c.xMax / 2) < 1e-9)
  assert.ok(Math.abs(mid.y - (CHART.top + (CHART.height - CHART.top - CHART.bottom) / 2)) < 1e-9)
  assert.equal(gearName(0, 5), '1st gear')
  assert.equal(gearName(2, 6), '3rd gear')
  assert.equal(gearName(0, 1), 'direct drive')
})

test('the rows are the sheet in words, and a change has the sign of what the build did', () => {
  const base = sheet('sedan', null), built = sheet('sedan', FULL)
  const rows = dynoRows(built, base)
  assert.deepEqual(rows.map((r) => r.id), ['power', 'weight', 'sprint', 'quarter', 'top', 'stop', 'corner', 'launch'])
  const row = (id: string) => rows.find((r) => r.id === id)!
  assert.equal(row('power').value, `${Math.round(built.peakPower)} kW`)
  assert.equal(row('power').change, `+${Math.round(built.peakPower - base.peakPower)} kW`)
  assert.equal(row('weight').value, `1131 kg · ${Math.round(built.powerToWeight)} kW a tonne`)
  assert.equal(row('weight').change, '−169 kg')
  assert.match(row('sprint').value, /^\d\.\d s$/)
  assert.match(row('sprint').change, /^−\d\.\d s$/)
  assert.match(row('quarter').value, /^\d\d\.\d s at \d+ km\/h$/)
  assert.match(row('quarter').change, /^−\d\.\d s$/)
  assert.equal(row('top').value, '180 km/h · the city\'s limit for every vehicle')
  assert.equal(row('top').change, '', 'both stop at the city\'s ceiling: nothing changed')
  assert.equal(row('stop').label, 'Stop from 100 km/h')
  assert.match(row('stop').change, /^−\d+\.\d m$/)
  assert.equal(row('corner').value, '1.35 g')
  assert.equal(row('corner').change, '+0.35 g')
  assert.match(row('launch').value, /^\d\.\d\d g · held by its (tyres|engine)$/)
  assert.match(row('launch').change, /^\+\d\.\d\d g$/)
  // The car as it came compares with nothing; a long final drive on the sedan is slower off the line, and says so.
  for (const r of dynoRows(base, null)) assert.equal(r.change, '')
  for (const r of dynoRows(base, base)) assert.equal(r.change, '')
  const long = dynoRows(sheet('sedan', { ...STOCK, finalDrive: 2 }), base)
  assert.match(long.find((r) => r.id === 'sprint')!.change, /^\+\d\.\d s$/)
  // A robot that never reaches 100 km/h says so, and stops from what it does reach.
  const courier = dynoRows(sheet('courier', null), null)
  assert.equal(courier.find((r) => r.id === 'sprint')!.value, 'does not reach 100 km/h')
  assert.match(courier.find((r) => r.id === 'stop')!.label, /^Stop from 4\d km\/h$/)
  assert.match(courier.find((r) => r.id === 'top')!.value, /its gearing runs out$/)
})

test('the strip is the sheet in one line, and leaves out what a car does not do', () => {
  assert.equal(dynoStrip(sheet('sedan', null)), '90 kW · 0 to 100 in 8.3 s · quarter mile 16.3 s · stops in 45.8 m · 1.00 g')
  assert.match(dynoStrip(sheet('courier', null)), /^\d+ kW · quarter mile \d+\.\d s · stops in \d+\.\d m · 1\.00 g$/)
  assert.ok(dynoStrip(sheet('coupe', FULL)).length < 80, 'one line of the card')
})
