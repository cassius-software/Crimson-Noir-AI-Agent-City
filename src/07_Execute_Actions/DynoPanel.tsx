// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the Garage card's dyno panel, shown with the Performance section: the power at the
 * wheels of the build looked at against road speed (carDyno.ts, laid out by carDynoChart.ts), with the car as it came
 * drawn behind it in grey, a readout that follows the pointer (speed, power, thrust, gear and revs of the sample
 * nearest it), and the sheet as rows of words with what the build changed. The rows are the chart's table: every
 * number the curve shows is there in words, so nothing depends on reading a line or telling two colours apart (the
 * legend names both lines, and the build's is the thicker). Over it a one-line strip of the sheet stays in view while
 * the parts scroll. The sheet is of the build looked at, bought or tried on; the card says which, since only a kept
 * build drives.
 * What breaks if it is removed? The Performance section lists parts with nothing to show what they are worth.
 */
import { useMemo, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { VEHICLE_KINDS, type VehicleKind } from './car.ts'
import type { Build } from './carBuild.ts'
import { dynoOf } from './carDyno.ts'
import { CHART, dynoChart, dynoRows, dynoStrip, gearName, nearest, pointAt, speedAt } from './carDynoChart.ts'
import { isStockPerf, perfOf } from './carPerf.ts'
import { KIND_POWERTRAIN, POWERTRAINS } from './carSound.ts'

export interface DynoPanelProps {
  kind: VehicleKind['id']
  /** The build looked at (kept or tried on). */
  build: Build
  /** Whether that build holds a part not bought yet: the car then still drives as the kept build. */
  trying: boolean
}

const MUTED = 'text-noir-titanium-300'

export function DynoPanel({ kind, build, trying }: DynoPanelProps) {
  const perf = useMemo(() => perfOf(build, kind), [build, kind])
  const sheet = useMemo(() => dynoOf({ kind, perf }), [kind, perf])
  const base = useMemo(() => (isStockPerf(perf) ? null : dynoOf({ kind, perf: perfOf(null, kind) })), [kind, perf])
  const chart = useMemo(() => dynoChart(sheet, base), [sheet, base])
  const rows = useMemo(() => dynoRows(sheet, base), [sheet, base])
  const gears = POWERTRAINS[KIND_POWERTRAIN[(VEHICLE_KINDS.find((k) => k.id === kind) ?? VEHICLE_KINDS[0]).id]].gears.length
  // The road speed under the pointer, km/h; null: nothing is pointed at and the readout says how to.
  const [at, setAt] = useState<number | null>(null)
  const point = (e: ReactPointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    if (box.width <= 0) return
    setAt(speedAt(((e.clientX - box.left) / box.width) * CHART.width, chart.xMax))
  }
  const here = at === null ? null : nearest(sheet.curve, at)
  const there = here && base ? nearest(base.curve, here.speed * 3.6) : null
  const mark = here ? pointAt(here.speed * 3.6, here.power, chart) : null
  const floor = CHART.height - CHART.bottom

  return (
    <>
    {/* The sheet in one line, in view while the parts scroll under it: a part picked far down the list still shows what it did. */}
    <p className="sticky top-0 z-10 -mx-1 mb-2 rounded-noir-control border border-noir-control-edge bg-noir-ink-3 px-3 py-1 text-[11px] font-semibold leading-snug" aria-live="polite" data-dyno-strip>{dynoStrip(sheet)}</p>
    <section className="mb-3 rounded-noir-control border border-noir-control-edge bg-noir-control px-3 py-2" aria-label="Dyno" data-dyno={kind} data-dyno-built={base ? 'yes' : 'no'}>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[11px] font-semibold tracking-wider uppercase">Dyno</span>
        <span className={`text-[11px] ${MUTED}`}>Power at the wheels, kW, against road speed, km/h</span>
      </div>
      <svg
        viewBox={`0 0 ${CHART.width} ${CHART.height}`}
        className="mt-1 block w-full touch-pan-y select-none"
        role="img"
        aria-label={`Power at the wheels against road speed: ${rows[0].value}${base ? `, ${rows[0].change} over the car as it came` : ''}`}
        onPointerMove={point}
        onPointerDown={point}
        onPointerLeave={() => setAt(null)}
        data-dyno-chart
      >
        {chart.yTicks.map((t) => (
          <g key={`y${t.label}`}>
            <line x1={CHART.left} x2={CHART.width - CHART.right} y1={t.at} y2={t.at} stroke="var(--noir-titanium-800)" strokeWidth={1} />
            <text x={CHART.left - 4} y={t.at + 3} textAnchor="end" fontSize={9} fill="var(--noir-titanium-300)">{t.label}</text>
          </g>
        ))}
        {chart.xTicks.map((t) => (
          <text key={`x${t.label}`} x={t.at} y={CHART.height - 6} textAnchor="middle" fontSize={9} fill="var(--noir-titanium-300)">{t.label}</text>
        ))}
        {chart.base && <path d={chart.base} fill="none" stroke="var(--noir-titanium-400)" strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" data-curve="base" />}
        <path d={chart.build} fill="none" stroke="var(--noir-crimson)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" data-curve="build" />
        {mark && (
          <g data-dyno-cross>
            <line x1={mark.x} x2={mark.x} y1={CHART.top} y2={floor} stroke="var(--noir-titanium-400)" strokeWidth={1} />
            <circle cx={mark.x} cy={mark.y} r={4} fill="var(--noir-crimson)" stroke="var(--noir-ink)" strokeWidth={2} />
          </g>
        )}
      </svg>
      {base && (
        <div className={`flex flex-wrap items-center gap-x-4 gap-y-0.5 text-[11px] ${MUTED}`} data-dyno-legend>
          <span className="inline-flex items-center gap-1.5"><span aria-hidden className="inline-block h-0.5 w-4 rounded-full bg-noir-crimson" />This build</span>
          <span className="inline-flex items-center gap-1.5"><span aria-hidden className="inline-block h-px w-4 rounded-full bg-noir-titanium-400" />As it came</span>
        </div>
      )}
      <p className={`mt-1 min-h-[2.5em] text-[11px] leading-snug ${MUTED}`} aria-live="off" data-dyno-readout>
        {here
          ? <><span className="font-semibold text-noir-titanium-100">{Math.round(here.power)} kW</span> at {Math.round(here.speed * 3.6)} km/h{there ? ` (as it came ${Math.round(there.power)} kW)` : ''} · {(here.thrust / 1000).toFixed(1)} kN at the road · {gearName(here.gear, gears)}, {Math.round(here.rpm / 10) * 10} rpm</>
          : 'Point at the curve for the power, thrust, gear and revs at a speed.'}
      </p>
      <dl className="mt-1 grid grid-cols-[auto_1fr_auto] items-baseline gap-x-3 gap-y-0.5 text-[12px]" data-dyno-rows>
        {rows.map((r) => (
          <div key={r.id} className="contents" data-dyno-row={r.id}>
            <dt className={MUTED}>{r.label}</dt>
            <dd className="min-w-0 font-semibold">{r.value}</dd>
            <dd className={`text-right tabular-nums ${MUTED}`} data-dyno-change>{r.change}</dd>
          </div>
        ))}
      </dl>
      <p className={`mt-1.5 text-[11px] leading-snug ${MUTED}`} data-dyno-note>
        {trying
          ? 'This is the build you are trying on. Your car drives as the parts you own until the rest is bought.'
          : base ? 'Your car drives like this from the moment you pull away.' : 'The car as it came. Every part in this section moves these numbers.'}
        {' '}Worked out from the same physics the car drives on.
      </p>
    </section>
    </>
  )
}
