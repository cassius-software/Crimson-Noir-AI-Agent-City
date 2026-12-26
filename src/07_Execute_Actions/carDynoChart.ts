// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It lays out what the Garage card shows of a dyno sheet (carDyno.ts), as plain numbers and
 * words the card only has to draw (DynoPanel.tsx): the power curve of the build looked at and, behind it, of the car
 * as it came, on one pair of axes with round ticks; the point of either curve nearest a pointer; and the sheet as
 * rows of words (power, weight, 0 to 100 km/h, the quarter mile, the top speed and what sets it, the stop, the
 * cornering limit, the launch), each with what the build changed against the car as it came. One measure a chart:
 * power against road speed, never a second scale beside it; the thrust is in the readout under the pointer.
 * Pure: no DOM. What breaks if it is removed? The card would have to do the dyno's arithmetic while it draws.
 */
import { DYNO, type DynoPoint, type DynoSheet } from './carDyno.ts'

/** The drawing's box (an SVG viewBox) and the plot inside it, in its own units. */
export const CHART = Object.freeze({ width: 320, height: 132, left: 30, right: 10, top: 8, bottom: 20 })

export interface ChartTick { at: number; label: string }
export interface DynoChart {
  /** The axes' ends: km/h across, kW up. */
  xMax: number
  yMax: number
  xTicks: readonly ChartTick[]
  yTicks: readonly ChartTick[]
  /** SVG path data: the build's curve, and the car's as it came (null where the build is the car as it came). */
  build: string
  base: string | null
}

/** The smallest of 1, 2, 2.5, 5 × 10ⁿ that splits `span` into at most `most` steps. */
export function niceStep(span: number, most: number): number {
  if (!(span > 0) || !(most >= 1)) return 1
  const raw = span / most
  const pow = 10 ** Math.floor(Math.log10(raw))
  for (const m of [1, 2, 2.5, 5, 10]) if (m * pow >= raw - 1e-12) return m * pow
  return 10 * pow
}

const X = (kmh: number, xMax: number): number => CHART.left + (kmh / xMax) * (CHART.width - CHART.left - CHART.right)
const Y = (kw: number, yMax: number): number => CHART.height - CHART.bottom - (kw / yMax) * (CHART.height - CHART.top - CHART.bottom)
const n1 = (v: number): string => (Math.round(v * 10) / 10).toString()

function pathOf(curve: readonly DynoPoint[], xMax: number, yMax: number): string {
  return curve.map((p, i) => `${i === 0 ? 'M' : 'L'}${n1(X(p.speed * 3.6, xMax))} ${n1(Y(p.power, yMax))}`).join('')
}

/** The chart of `sheet` over the car as it came (`base`; the same sheet, or null, for a car nobody built). */
export function dynoChart(sheet: DynoSheet, base: DynoSheet | null): DynoChart {
  const other = base && base !== sheet ? base : null
  const top = Math.max(sheet.topSpeed, other ? other.topSpeed : 0) * 3.6
  const peak = Math.max(sheet.peakPower, other ? other.peakPower : 0)
  const xStep = niceStep(top, 5), yStep = niceStep(peak, 4)
  const xMax = Math.max(xStep, Math.ceil(top / xStep - 1e-9) * xStep)
  const yMax = Math.max(yStep, Math.ceil(peak / yStep - 1e-9) * yStep)
  const ticks = (max: number, step: number): ChartTick[] => {
    const out: ChartTick[] = []
    for (let v = 0; v <= max + 1e-9; v += step) out.push({ at: v, label: String(Math.round(v * 10) / 10) })
    return out
  }
  return {
    xMax, yMax,
    xTicks: ticks(xMax, xStep).map((t) => ({ at: X(t.at, xMax), label: t.label })),
    yTicks: ticks(yMax, yStep).map((t) => ({ at: Y(t.at, yMax), label: t.label })),
    build: pathOf(sheet.curve, xMax, yMax),
    base: other ? pathOf(other.curve, xMax, yMax) : null,
  }
}

/** What the readout under the pointer says of one curve at a road speed: the sample nearest it. */
export function nearest(curve: readonly DynoPoint[], kmh: number): DynoPoint {
  let best = curve[0]
  for (const p of curve) if (Math.abs(p.speed * 3.6 - kmh) < Math.abs(best.speed * 3.6 - kmh)) best = p
  return best
}

/** The road speed, km/h, under drawing coordinate `x` (clamped to the axis). */
export function speedAt(x: number, xMax: number): number {
  const w = CHART.width - CHART.left - CHART.right
  return Math.max(0, Math.min(xMax, ((x - CHART.left) / w) * xMax))
}
/** Where road speed `kmh` and power `kw` stand in the drawing. */
export const pointAt = (kmh: number, kw: number, chart: DynoChart): { x: number; y: number } => ({ x: X(kmh, chart.xMax), y: Y(kw, chart.yMax) })

const ORDINAL = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th']
/** "3rd gear", or "direct drive" for a car with one. */
export const gearName = (gear: number, gears: number): string => (gears <= 1 ? 'direct drive' : `${ORDINAL[gear] ?? `${gear + 1}th`} gear`)

export interface DynoRow {
  id: 'power' | 'weight' | 'sprint' | 'quarter' | 'top' | 'stop' | 'corner' | 'launch'
  label: string
  value: string
  /** What the build changed against the car as it came, in words ("+104 kW"); empty where nothing did or nothing compares. */
  change: string
}

const signed = (v: number, digits: number, unit: string): string => {
  const r = Number(v.toFixed(digits))
  return r === 0 ? '' : `${r > 0 ? '+' : '−'}${Math.abs(r).toFixed(digits)} ${unit}`
}
const LIMIT = Object.freeze({ city: 'the city\'s limit for every vehicle', gearing: 'its gearing runs out', power: 'its power against the air' })

/** The sheet in one line, for the strip that stays in view while the parts scroll: power, 0 to 100 km/h, the quarter mile, the stop, the cornering limit. */
export function dynoStrip(sheet: DynoSheet): string {
  const parts = [`${Math.round(sheet.peakPower)} kW`]
  if (sheet.zeroTo100 !== null) parts.push(`0 to 100 in ${sheet.zeroTo100.toFixed(1)} s`)
  if (sheet.quarter !== null) parts.push(`quarter mile ${sheet.quarter.time.toFixed(1)} s`)
  parts.push(`stops in ${sheet.braking.toFixed(1)} m`, `${sheet.cornering.toFixed(2)} g`)
  return parts.join(' · ')
}

/** The sheet as rows of words, each with its change against `base` (the car as it came; null or the same sheet: none). */
export function dynoRows(sheet: DynoSheet, base: DynoSheet | null): DynoRow[] {
  const b = base && base !== sheet ? base : null
  const sprint = sheet.zeroTo100, quarter = sheet.quarter
  const from = Math.round(sheet.brakingFrom * 3.6)
  return [
    { id: 'power', label: 'Power at the wheels', value: `${Math.round(sheet.peakPower)} kW`, change: b ? signed(sheet.peakPower - b.peakPower, 0, 'kW') : '' },
    { id: 'weight', label: 'Weight', value: `${Math.round(sheet.mass)} kg · ${Math.round(sheet.powerToWeight)} kW a tonne`, change: b ? signed(sheet.mass - b.mass, 0, 'kg') : '' },
    {
      id: 'sprint', label: '0 to 100 km/h',
      value: sprint === null ? 'does not reach 100 km/h' : `${sprint.toFixed(1)} s`,
      change: b && sprint !== null && b.zeroTo100 !== null ? signed(sprint - b.zeroTo100, 1, 's') : '',
    },
    {
      id: 'quarter', label: 'Quarter mile',
      value: quarter === null ? `over ${DYNO.longest} s` : `${quarter.time.toFixed(1)} s at ${Math.round(quarter.speed * 3.6)} km/h`,
      change: b && quarter !== null && b.quarter !== null ? signed(quarter.time - b.quarter.time, 1, 's') : '',
    },
    { id: 'top', label: 'Top speed', value: `${Math.round(sheet.topSpeed * 3.6)} km/h · ${LIMIT[sheet.topSpeedLimit]}`, change: b ? signed((sheet.topSpeed - b.topSpeed) * 3.6, 0, 'km/h') : '' },
    { id: 'stop', label: `Stop from ${from} km/h`, value: `${sheet.braking.toFixed(1)} m`, change: b && b.brakingFrom === sheet.brakingFrom ? signed(sheet.braking - b.braking, 1, 'm') : '' },
    { id: 'corner', label: 'Cornering limit', value: `${sheet.cornering.toFixed(2)} g`, change: b ? signed(sheet.cornering - b.cornering, 2, 'g') : '' },
    { id: 'launch', label: 'Launch', value: `${(sheet.launch / 9.81).toFixed(2)} g · held by its ${sheet.launchLimit}`, change: b ? signed((sheet.launch - b.launch) / 9.81, 2, 'g') : '' },
  ]
}
