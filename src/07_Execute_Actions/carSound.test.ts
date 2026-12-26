// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It holds the numbers every vehicle's sound is made from to what an engine does: an even
 * four hums at twice its crank's rate and nowhere between, a six growls at one and a half times, a cross-plane eight
 * lopes at the odd half orders under its note, a motor has no pulses at all; revs never fall under the idle or pass
 * the redline; the sedan still shifts where the city's one engine always did; the Garage's exhausts are one pipe per
 * option of the build's slot; a tyre squeals only when it slides.
 * What breaks if it is removed? A change to a firing order or a gearbox could turn the coupe into a sedan, or let a
 * parked car scream at its redline, with every other test green.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ENGINE, selectGear, engineRpm } from './audio.ts'
import { CAR, KIND, VEHICLE_KINDS } from './car.ts'
import { optionCount, optionName } from './carBuild.ts'
import {
  KIND_POWERTRAIN, PIPES, PIPE_SYSTEMS, POWERTRAINS, pipeIndexOf, alertHz, boostToward, cylindersOf, emittersOf, engineCutoff, engineLevel, engineSpectrum, engineWave, exhaustCutoff,
  exhaustLevel, exhaustSpectrum, exhaustWave, gearOf, harmonicsOf, KICKDOWN, loadOf, pipeOf, popsOnLift, powertrainOf, pulseStrength, raspLevel, revsToward, riseOf,
  rpmOf, shiftPoints, sideSlip, squealHz, squealLevel, wheelRadiusOf, wheelRpmOf, whineOf, whineWave, DOOR, STARTER, VENT, airBrakesOn, blowOffOf, crackleOf, doorLength, renderDoor,
  starterAt, starterWave, type Powertrain, type Start,
} from './carSound.ts'

const ALL = Object.values(POWERTRAINS)
const PISTON = ALL.filter((p) => p.fuel !== 'electric')
const near = (a: number, b: number, eps = 1e-6): boolean => Math.abs(a - b) <= eps

test('every kind of vehicle has a powertrain, and every powertrain a vehicle', () => {
  for (const k of VEHICLE_KINDS) assert.ok(POWERTRAINS[KIND_POWERTRAIN[k.id]], k.id)
  assert.deepEqual(Object.keys(KIND_POWERTRAIN).sort(), VEHICLE_KINDS.map((k) => k.id).sort())
  const used = new Set(Object.values(KIND_POWERTRAIN))
  for (const p of ALL) assert.ok(used.has(p.id), `${p.id} is nobody's`)
  assert.equal(powertrainOf(KIND.coupe).id, 'eight')
  assert.equal(powertrainOf(KIND.pod).fuel, 'electric')
  assert.equal(powertrainOf(-1).id, 'four')
  assert.equal(powertrainOf(Number.NaN).id, 'four')
  assert.equal(powertrainOf(99).id, 'four')
  assert.ok(near(wheelRadiusOf(KIND.suv), CAR.wheelRadius * 1.08))
})

test('a powertrain is a real layout: firing angles inside one cycle, none twice, evenly spread over the whole engine', () => {
  for (const p of PISTON) {
    const all = p.banks.flat()
    assert.ok(all.length >= 4, p.id)
    assert.equal(new Set(all).size, all.length, `${p.id}: two cylinders fire together`)
    for (const a of all) assert.ok(a >= 0 && a < 720 && Number.isInteger(a), `${p.id}: ${a}`)
    const sorted = [...all].sort((a, b) => a - b)
    const step = 720 / all.length
    sorted.forEach((a, i) => assert.equal(a, i * step, `${p.id}: the engine as a whole fires every ${step} degrees`))
    assert.ok(p.idleRpm < p.downshiftRpm && p.downshiftRpm < p.upshiftRpm && p.upshiftRpm < p.redlineRpm, p.id)
    assert.ok(p.stallRpm > p.idleRpm && p.stallRpm < p.redlineRpm, p.id)
    for (let g = 1; g < p.gears.length; g++) assert.ok(p.gears[g] < p.gears[g - 1], `${p.id}: gear ${g + 1} is taller`)
    // An upshift lands above the downshift point and a downshift under the upshift point, at every throttle, or the
    // box would hunt between two gears.
    const at = { up: 0, down: 0 }
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      shiftPoints(p, t, at)
      assert.ok(at.down >= p.downshiftRpm && at.down < at.up && at.up <= p.redlineRpm * KICKDOWN.hold + 1e-9, `${p.id} at throttle ${t}`)
      for (let g = 0; g + 1 < p.gears.length; g++) {
        assert.ok((at.up * p.gears[g + 1]) / p.gears[g] > at.down, `${p.id}: an upshift from gear ${g + 1} at throttle ${t} lands above the downshift point`)
        assert.ok((at.down * p.gears[g]) / p.gears[g + 1] < at.up, `${p.id}: a downshift to gear ${g + 1} at throttle ${t} lands under the upshift point`)
      }
    }
    shiftPoints(p, 0, at)
    assert.deepEqual(at, { up: p.upshiftRpm, down: p.downshiftRpm })
  }
  for (const p of ALL.filter((q) => q.fuel === 'electric')) {
    assert.equal(cylindersOf(p), 0)
    assert.equal(p.exhaust, 0)
    assert.equal(p.pops, 0)
    assert.ok(p.reduction > 1 && p.whineOrder > 0 && p.whine > 0, p.id)
  }
  assert.ok(Object.isFrozen(POWERTRAINS) && Object.isFrozen(POWERTRAINS.eight) && Object.isFrozen(POWERTRAINS.eight.banks) && Object.isFrozen(POWERTRAINS.eight.banks[0]))
})

test('pulses evenly spread sound only at multiples of their count', () => {
  const four = [0, 180, 360, 540]
  for (let k = 1; k <= 16; k++) assert.ok(near(pulseStrength(four, k), k % 4 === 0 ? 4 : 0, 1e-9), `k=${k}`)
  assert.ok(near(pulseStrength([0], 7), 1))
  assert.ok(near(pulseStrength([0, 360], 1), 0, 1e-9))
  assert.ok(near(pulseStrength([0, 360], 2), 2, 1e-9))
  assert.ok(near(pulseStrength(four, 4, [1, 1, 1, 0]), 3, 1e-9))
})

test('a four hums at twice the crank: its firing rate and its multiples, and next to nothing between', () => {
  for (const id of ['four', 'dieselFour'] as const) {
    const s = exhaustSpectrum(POWERTRAINS[id], 64)
    assert.equal(s.length, 65)
    assert.equal(s[0], 0)
    assert.equal(s[4], 1)
    for (let k = 1; k <= 64; k++) {
      if (k % 4 === 0) { if (k > 4) assert.ok(s[k] < s[k - 4], `${id}: harmonic ${k} is under ${k - 4}`) } else {
        assert.ok(s[k] < 0.09, `${id}: harmonic ${k} is ${s[k]}`)
      }
    }
    // No engine fires every cylinder alike: the half orders are small, not absent.
    assert.ok(s[1] > 0.005 && s[2] > 0.001, id)
  }
  // A diesel's combustion is the more uneven of the two.
  assert.ok(exhaustSpectrum(POWERTRAINS.dieselFour, 16)[1] > exhaustSpectrum(POWERTRAINS.four, 16)[1])
})

test('a six growls at one and a half times the crank, each bank into its own pipe', () => {
  const s = exhaustSpectrum(POWERTRAINS.six, 96)
  assert.equal(s[6], 1)
  assert.ok(s[3] > 0.4 && s[3] < 0.6, `the bank's own rate is ${s[3]}`)
  assert.ok(s[9] > 0.2)
  for (const k of [1, 2, 4, 5, 7, 8]) assert.ok(s[k] < 0.05, `harmonic ${k} is ${s[k]}`)
  // The coach's six breathes into one collector: far less of the bank's rate reaches the pipe.
  const d = exhaustSpectrum(POWERTRAINS.dieselSix, 96)
  assert.equal(d[6], 1)
  assert.ok(d[3] < 0.2 && d[3] > 0.05, `the diesel's is ${d[3]}`)
})

test('a cross-plane eight lopes: the odd half orders under its note, and nothing at the whole orders between', () => {
  const s = exhaustSpectrum(POWERTRAINS.eight, 96)
  assert.equal(s[8], 1)
  for (const k of [1, 3, 5, 7]) assert.ok(s[k] > 0.12, `half order ${k / 2} is ${s[k]}`)
  assert.ok(s[3] > 0.4 && s[5] > 0.35, 'one and a half and two and a half times the crank carry the burble')
  for (const k of [2, 4, 6]) assert.ok(s[k] < 0.05, `whole order ${k / 2} is ${s[k]}`)
  // Joined into one collector the same engine is an even eight: the lope is the banks' doing.
  const joined = exhaustSpectrum({ ...POWERTRAINS.eight, cross: 1, uneven: 0 }, 96)
  for (let k = 1; k < 8; k++) assert.ok(joined[k] < 1e-6, `joined harmonic ${k} is ${joined[k]}`)
})

test('the engine itself is the firing rate over a floor of every half order; a motor has neither', () => {
  for (const p of PISTON) {
    const n = cylindersOf(p)
    const s = engineSpectrum(p, harmonicsOf(p))
    assert.equal(s[n], 1, p.id)
    for (let k = 1; k < s.length; k++) {
      assert.ok(Number.isFinite(s[k]) && s[k] > 0 && s[k] <= 1, `${p.id} ${k}`)
      if (k % n !== 0) assert.ok(s[k] < 0.15, `${p.id}: harmonic ${k} is ${s[k]}`)
    }
    // Brighter than the exhaust at the same harmonic: the intake is not behind a silencer.
    const e = exhaustSpectrum(p, harmonicsOf(p))
    assert.ok(s[n * 4] > e[n * 4], p.id)
  }
  for (const id of ['motor', 'smallMotor'] as const) {
    assert.ok(exhaustSpectrum(POWERTRAINS[id], 32).every((v) => v === 0))
    assert.ok(engineSpectrum(POWERTRAINS[id], 32).every((v) => v === 0))
  }
})

/** One period of a wave, `n` samples. */
function period(w: { real: Float32Array; imag: Float32Array }, n = 2048): Float64Array {
  const out = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2
    let s = 0
    for (let k = 1; k < w.real.length; k++) s += w.real[k] * Math.cos(k * t) + w.imag[k] * Math.sin(k * t)
    out[i] = s
  }
  return out
}

test('every wave is one an oscillator can play: no offset, finite, the same on every visit, and no spike', () => {
  for (const p of ALL) {
    for (const [name, make] of [['exhaust', exhaustWave], ['engine', engineWave], ['whine', whineWave]] as const) {
      const w = make(p)
      assert.equal(w.real.length, w.imag.length)
      assert.equal(w.real[0], 0, `${p.id} ${name}`)
      assert.equal(w.imag[0], 0, `${p.id} ${name}`)
      assert.ok(w.real.every(Number.isFinite) && w.imag.every(Number.isFinite), `${p.id} ${name}`)
      assert.deepEqual(make(p), w, `${p.id} ${name}: drawn again it is the same wave`)
      if (name === 'exhaust' && p.fuel === 'electric') { assert.ok(w.real.every((v) => v === 0)); continue }
      const s = period(w)
      let peak = 0, sq = 0
      for (const v of s) { peak = Math.max(peak, Math.abs(v)); sq += v * v }
      const crest = peak / Math.sqrt(sq / s.length)
      assert.ok(crest < 3.2, `${p.id} ${name}: crest ${crest.toFixed(2)}`)
    }
    assert.equal(exhaustWave(p).real.length, harmonicsOf(p) + 1)
  }
  // Two engines are two waves.
  assert.notDeepEqual(exhaustWave(POWERTRAINS.four).real, exhaustWave(POWERTRAINS.eight).real.slice(0, 65))
  // A quiet vehicle's alert is a soft chord, not a buzz: nothing above its eighth partial.
  assert.equal(engineWave(POWERTRAINS.motor).real.length, 9)
})

test('the sedan shifts and revs where the one engine the city used to play did', () => {
  const p = POWERTRAINS.four, r = CAR.wheelRadius
  assert.equal(p.idleRpm, ENGINE.idleRpm)
  assert.equal(p.redlineRpm, ENGINE.redlineRpm)
  assert.equal(p.upshiftRpm, ENGINE.upshiftRpm)
  assert.equal(p.downshiftRpm, ENGINE.downshiftRpm)
  assert.equal(CAR.wheelRadius, ENGINE.wheelRadius)
  assert.deepEqual([...p.gears], [...ENGINE.gears])
  assert.equal(p.finalDrive, ENGINE.finalDrive)
  let g = 0, was = 0
  for (let v = 0; v <= 45; v += 0.25) {
    g = gearOf(p, v, g, r)
    was = selectGear(v, was)
    assert.equal(g, was, `up through ${v} m/s`)
    // Off the converter (by 6 m/s it has locked) and off the throttle the two agree to the turn.
    if (v >= 6) assert.ok(near(rpmOf(p, v, g, 0, r), engineRpm(v, was), 1e-6), `revs at ${v} m/s`)
  }
  for (let v = 45; v >= 0; v -= 0.25) {
    g = gearOf(p, v, g, r)
    was = selectGear(v, was)
    assert.equal(g, was, `down through ${v} m/s`)
  }
})

test('a gearbox holds its gear at a steady speed and never hunts; a motor has one gear', () => {
  for (const p of PISTON) {
    const r = CAR.wheelRadius
    let g = 0, shifts = 0, top = 0
    for (let v = 0; v <= 40; v += 0.05) {
      const next = gearOf(p, v, g, r)
      assert.ok(next >= g, `${p.id}: no downshift while speeding up (${v.toFixed(2)} m/s)`)
      if (next !== g) shifts++
      g = next
      assert.equal(gearOf(p, v, g, r), g, `${p.id}: settled at ${v.toFixed(2)} m/s`)
      top = Math.max(top, g)
    }
    assert.equal(shifts, top)
    assert.ok(top >= 3, `${p.id} reaches gear ${top + 1} by 40 m/s`)
    for (let v = 40; v >= 0; v -= 0.05) {
      const next = gearOf(p, v, g, r)
      assert.ok(next <= g, `${p.id}: no upshift while slowing (${v.toFixed(2)} m/s)`)
      g = next
    }
    assert.equal(g, 0)
    assert.equal(gearOf(p, 10, 99, r), gearOf(p, 10, p.gears.length - 1, r))
    assert.equal(gearOf(p, 10, Number.NaN, r), gearOf(p, 10, 0, r))
  }
  assert.equal(gearOf(POWERTRAINS.motor, 30, 0, 0.3), 0)
  assert.equal(gearOf(POWERTRAINS.motor, 30, 5, 0.3), 0)
})

test('a floored throttle holds each gear towards the redline and kicks down; lifting off shifts up', () => {
  for (const p of PISTON) {
    const r = CAR.wheelRadius
    // Flat out from rest: every gear is held past the light-driving shift point, and the revs stay under the redline.
    let g = 0, peak = 0
    for (let v = 0; v <= 30; v += 0.05) {
      const next = gearOf(p, v, g, r, 1, 1)
      if (next !== g) assert.ok(peak > p.upshiftRpm * 1.3, `${p.id}: gear ${g + 1} was held to ${Math.round(peak)} rpm`)
      g = next
      peak = rpmOf(p, v, g, 1, r)
      assert.ok(peak < p.redlineRpm, `${p.id}: ${Math.round(peak)} rpm at ${v.toFixed(2)} m/s`)
    }
    // At a steady speed: flooring it never shifts up and, somewhere in town's speeds, kicks down; lifting off again
    // never shifts down.
    let kicks = 0
    for (let v = 4; v <= 30; v += 1) {
      let cruise = 0
      for (let i = 0; i < p.gears.length; i++) cruise = gearOf(p, v, cruise, r, 1, 0)
      const floored = gearOf(p, v, cruise, r, 1, 1)
      assert.ok(floored <= cruise, `${p.id}: flooring it at ${v} m/s does not shift up`)
      if (floored < cruise) kicks++
      assert.ok(gearOf(p, v, floored, r, 1, 0) >= floored, `${p.id}: lifting off at ${v} m/s does not shift down`)
      assert.equal(gearOf(p, v, floored, r, 1, 1), floored, `${p.id}: settled at ${v} m/s`)
    }
    // The coach's six has so narrow a rev range that it mostly holds its gear; the others drop one at most speeds.
    assert.ok(kicks >= (p.id === 'dieselSix' ? 1 : 12), `${p.id}: kicked down at ${kicks} of 27 speeds`)
  }
})

test('revs: never under the idle, never over the redline, up with the throttle at a standstill, with the wheels on the move', () => {
  for (const p of PISTON) {
    const r = CAR.wheelRadius
    assert.equal(rpmOf(p, 0, 0, 0, r), p.idleRpm)
    assert.ok(near(rpmOf(p, 0, 0, 1, r), p.stallRpm), `${p.id}: full throttle against the converter`)
    assert.ok(rpmOf(p, 0, 0, 0.5, r) > p.idleRpm && rpmOf(p, 0, 0, 0.5, r) < p.stallRpm)
    assert.equal(rpmOf(p, 0, 0, 7, r), rpmOf(p, 0, 0, 1, r))
    assert.equal(rpmOf(p, 0, 0, -3, r), p.idleRpm)
    let g = 0
    for (let v = 0; v <= 80; v += 0.5) {
      g = gearOf(p, v, g, r)
      for (const t of [0, 0.4, 1]) {
        const rpm = rpmOf(p, v, g, t, r)
        assert.ok(rpm >= p.idleRpm - 1e-9 && rpm <= p.redlineRpm, `${p.id}: ${rpm} rpm at ${v} m/s`)
      }
      // Once the converter has locked the throttle no longer moves the revs.
      if (v >= 6) assert.equal(rpmOf(p, v, g, 1, r), rpmOf(p, v, g, 0, r))
    }
    assert.equal(rpmOf(p, 200, 0, 1, r), p.redlineRpm)
    assert.equal(rpmOf(p, -12, 1, 0, r), rpmOf(p, 12, 1, 0, r))
  }
  const m = POWERTRAINS.motor
  assert.equal(rpmOf(m, 0, 0, 1, 0.29), 0)
  assert.ok(near(rpmOf(m, 10, 0, 0, 0.29), wheelRpmOf(10, 0.29) * m.finalDrive, 1e-6))
  assert.equal(rpmOf(m, 500, 0, 0, 0.29), m.redlineRpm)
  assert.ok(near(wheelRpmOf(2 * Math.PI * 0.5, 0.5), 60))
})

test('the revs the ear follows gather faster than they shed, and arrive', () => {
  const up = revsToward(1000, 3000, 0.1), down = revsToward(3000, 1000, 0.1)
  assert.ok(up > 1000 && up < 3000 && down < 3000 && down > 1000)
  assert.ok(up - 1000 > 3000 - down, 'a tenth of a second up covers more than a tenth down')
  let rpm = 800
  for (let i = 0; i < 120; i++) rpm = revsToward(rpm, 4200, 1 / 60)
  assert.ok(near(rpm, 4200, 1))
  assert.equal(revsToward(1000, 3000, 0), 3000)
  assert.equal(revsToward(Number.NaN, 3000, 0.1), 3000)
  assert.equal(revsToward(2000, 2000, 0.5), 2000)
})

test('load, rise and the levels: louder with revs, much louder with load, and a motor has no exhaust', () => {
  assert.equal(loadOf(1, 0), 1)
  assert.ok(near(loadOf(0, 0), 0.3))
  assert.ok(loadOf(0, 2) > 0.9)
  assert.equal(loadOf(0, -9), 0.1)
  assert.equal(loadOf(5, 0), 1)
  for (const p of PISTON) {
    assert.equal(riseOf(p, p.idleRpm), 0)
    assert.equal(riseOf(p, p.redlineRpm), 1)
    assert.ok(riseOf(p, p.upshiftRpm) < 0.8, `${p.id}: light driving is not full voice`)
    const quiet = exhaustLevel(p, p.idleRpm, 0.1), pulling = exhaustLevel(p, p.upshiftRpm, 1), flat = exhaustLevel(p, p.redlineRpm, 1)
    assert.ok(quiet > 0 && quiet < pulling && pulling < flat, p.id)
    assert.ok(flat / quiet > 6, `${p.id}: full voice is ${Math.round(flat / quiet)} times the idle`)
    assert.ok(flat <= 0.8, `${p.id}: ${flat} is in the range the pool trims (audio.ts TRAIN.pipe)`)
    assert.ok(exhaustLevel(p, 3000, 1) > exhaustLevel(p, 3000, 0.2) * 1.8, `${p.id}: a lifted throttle falls away`)
    assert.ok(engineLevel(p, p.idleRpm, 0.1, 0) > 0)
    assert.ok(engineLevel(p, p.redlineRpm, 1, 30) > engineLevel(p, p.idleRpm, 0.1, 0))
    assert.ok(exhaustCutoff(p, p.redlineRpm, 1) > exhaustCutoff(p, p.idleRpm, 0.1) * 2)
    assert.ok(exhaustCutoff(p, 3000, 1, 2) > exhaustCutoff(p, 3000, 1))
    assert.ok(exhaustCutoff(p, p.redlineRpm, 1, 99) <= 16000)
    assert.ok(engineCutoff(p, p.redlineRpm, 1) > engineCutoff(p, p.idleRpm, 0))
    assert.ok(raspLevel(p, 3000, 1) > 0)
  }
  // The eight is the loudest pipe in the city; a diesel knocks loudest at idle, a petrol engine rasps when driven.
  assert.ok(exhaustLevel(POWERTRAINS.eight, 4000, 1) > exhaustLevel(POWERTRAINS.four, 4000, 1))
  assert.ok(raspLevel(POWERTRAINS.dieselSix, POWERTRAINS.dieselSix.idleRpm, 0.3) > raspLevel(POWERTRAINS.dieselSix, POWERTRAINS.dieselSix.redlineRpm, 0.3))
  assert.ok(raspLevel(POWERTRAINS.eight, 5000, 1) > raspLevel(POWERTRAINS.eight, 5000, 0.1) * 1.7)
  assert.ok(raspLevel(POWERTRAINS.eight, POWERTRAINS.eight.idleRpm, 0.3) > 0.02, 'an idling engine is never only its note')
  assert.ok(raspLevel(POWERTRAINS.dieselFour, 900, 0.3) > raspLevel(POWERTRAINS.four, 900, 0.3) * 2)
  for (const id of ['motor', 'smallMotor'] as const) {
    const p = POWERTRAINS[id]
    assert.equal(exhaustLevel(p, 5000, 1), 0)
    assert.equal(raspLevel(p, 5000, 1), 0)
    // The alert tone: silent at rest, there at walking pace and in town, gone at speed.
    assert.equal(engineLevel(p, 0, 0, 0), 0)
    assert.ok(engineLevel(p, 0, 0, 1.5) > 0)
    assert.equal(engineLevel(p, 0, 0, 3), engineLevel(p, 0, 0, 5))
    assert.ok(engineLevel(p, 0, 0, 7) < engineLevel(p, 0, 0, 5))
    assert.equal(engineLevel(p, 0, 0, 9), 0)
    assert.equal(engineLevel(p, 0, 0, 30), 0)
    assert.equal(engineLevel(p, 0, 0, -3), engineLevel(p, 0, 0, 3))
  }
  assert.ok(alertHz(8) > alertHz(2) && alertHz(2) > alertHz(0))
  assert.equal(alertHz(50), alertHz(12))
  assert.equal(alertHz(-4), alertHz(4))
})

test('the whine: a motor sings with its turns and its torque; a turbocharger whistles with its boost, which lags', () => {
  const out = { hz: 0, level: 0 }
  const m = POWERTRAINS.motor, r = wheelRadiusOf(KIND.pod)
  whineOf(m, 0, 1, 0, r, out)
  assert.equal(out.level, 0)
  whineOf(m, 5, 1, 0, r, out)
  const hz5 = out.hz, hard = out.level
  assert.ok(near(hz5, ((wheelRpmOf(5, r) * m.reduction) / 60) * m.whineOrder, 1e-6))
  whineOf(m, 10, 1, 0, r, out)
  assert.ok(near(out.hz, hz5 * 2, 1e-6), 'twice the speed, an octave up')
  whineOf(m, 5, 0, 0, r, out)
  assert.ok(out.level > 0 && out.level < hard, 'coasting is quieter than pulling')
  whineOf(m, 400, 1, 0, r, out)
  assert.equal(out.hz, 9000)
  for (const p of ALL) for (const v of [0, 3, 15, 40]) for (const l of [0, 1]) {
    whineOf(p, v, l, 1, wheelRadiusOf(0), out)
    assert.ok(Number.isFinite(out.hz) && out.hz >= 40 && out.hz <= 9000, `${p.id} ${out.hz}`)
    assert.ok(out.level >= 0 && out.level <= 0.1, `${p.id} ${out.level}`)
  }
  const d = POWERTRAINS.dieselSix
  whineOf(d, 10, 1, 0, 0.34, out)
  assert.equal(out.level, 0)
  whineOf(d, 10, 1, 1, 0.34, out)
  assert.ok(out.level > 0 && out.hz > 7000)
  whineOf(POWERTRAINS.eight, 10, 1, 1, 0.34, out)
  assert.equal(out.level, 0, 'no turbocharger, no whistle')
  // Boost: nothing under 1,400 rpm; it builds over about a second and drops in a blink.
  assert.equal(boostToward(0, 1, 1000, 0.1), 0)
  let b = 0
  for (let i = 0; i < 6; i++) b = boostToward(b, 1, 3200, 1 / 60)
  assert.ok(b > 0.1 && b < 0.3, `a tenth of a second in: ${b}`)
  for (let i = 0; i < 114; i++) b = boostToward(b, 1, 3200, 1 / 60)
  assert.ok(b > 0.95)
  const dropped = boostToward(b, 0, 3200, 0.1)
  assert.ok(dropped < b * 0.55)
  assert.equal(boostToward(Number.NaN, 0.5, 3200, 0.1), 0.5)
})

test('the Garage has one pipe for every exhaust a build can wear, each louder or brighter than the factory one', () => {
  assert.equal(PIPES.length, optionCount('exhaust'))
  assert.equal(optionName('exhaust', 0), 'hidden')
  assert.equal(optionName('exhaust', 5), 'side exit')
  assert.equal(optionName('exhaust', 6), 'stacks')
  assert.equal(PIPES[5].at, 'side')
  assert.equal(PIPES[6].at, 'stack')
  assert.deepEqual(PIPES[0], { gain: 1, bright: 1, ring: 0, pops: 1, at: 'tail' })
  for (let i = 1; i < PIPES.length; i++) {
    const p = PIPES[i]
    assert.ok(p.gain > 1 && p.gain <= 1.4 && p.bright > 1 && p.bright <= 2 && p.ring >= 0 && p.pops >= 1, `pipe ${i}`)
    assert.ok(Object.isFrozen(p))
  }
  assert.equal(pipeOf(3), PIPES[3])
  assert.equal(pipeOf(-1), PIPES[0])
  assert.equal(pipeOf(PIPES.length * PIPE_SYSTEMS.length), PIPES[0])
  assert.equal(pipeOf(1.5), PIPES[0])
  // The loudest pipe on the loudest engine at full voice, before the pool's own trim.
  assert.ok(exhaustLevel(POWERTRAINS.eight, POWERTRAINS.eight.redlineRpm, 1) * Math.max(...PIPES.map((p) => p.gain)) < 1.1)
})

test('a lifted throttle crackles only on a petrol engine that was pulling, and more through an open pipe', () => {
  const eight = POWERTRAINS.eight, quad = pipeOf(3), stock = pipeOf(0)
  assert.equal(popsOnLift(eight, quad, 2000, 1, 0, 0), 0, 'not from low revs')
  assert.equal(popsOnLift(eight, quad, 5000, 0.4, 0, 0), 0, 'not unless it was pulling')
  assert.equal(popsOnLift(eight, quad, 5000, 1, 0.5, 0), 0, 'not unless the pedal came right up')
  assert.equal(popsOnLift(POWERTRAINS.dieselFour, quad, 4000, 1, 0, 0), 0)
  assert.equal(popsOnLift(POWERTRAINS.motor, quad, 9000, 1, 0, 0), 0)
  const count = (p: Powertrain, pipe: typeof quad): number => {
    let lifts = 0
    for (let i = 0; i < 1000; i++) if (popsOnLift(p, pipe, 5000, 1, 0, i / 1000) > 0) lifts++
    return lifts
  }
  assert.ok(count(eight, quad) > count(eight, stock) * 1.8)
  assert.ok(count(eight, stock) > count(POWERTRAINS.four, stock) * 2)
  assert.ok(count(POWERTRAINS.four, stock) > 0 && count(POWERTRAINS.four, stock) < 100, 'a stock four crackles once in a long while')
  for (let i = 0; i < 100; i++) {
    const n = popsOnLift(eight, quad, 6000, 1, 0, i / 100)
    assert.ok(Number.isInteger(n) && n >= 0 && n <= 4)
  }
})

test('tyres squeal when they slide sideways or lock, never standing still', () => {
  assert.ok(near(sideSlip(0, 10, 0), 0), 'straight ahead along +z')
  assert.ok(near(sideSlip(10, 0, Math.PI / 2), 0, 1e-9), 'straight ahead along +x')
  assert.ok(near(sideSlip(10, 0, 0), 10), 'all of it sideways')
  assert.ok(near(sideSlip(-3, 4, 0), 3))
  assert.ok(near(sideSlip(5, 5, Math.PI / 4), 0, 1e-9))
  assert.equal(squealLevel(0, 0, false), 0)
  assert.equal(squealLevel(0, 0, true), 0, 'a parked car with its handbrake on is silent')
  assert.equal(squealLevel(1, 20, false), 0, 'an ordinary corner does not squeal')
  assert.ok(squealLevel(3, 12, false) > 0.3)
  assert.equal(squealLevel(6, 12, false), 1)
  assert.equal(squealLevel(-6, 0, false), 1, 'a car going sideways squeals whatever its forward speed')
  assert.ok(squealLevel(0, 12, true) > 0.7, 'locked wheels at speed')
  assert.ok(squealLevel(0, 1, true) === 0, 'not at a crawl')
  for (let s = 0; s <= 10; s += 0.5) for (let v = 0; v <= 40; v += 4) {
    const l = squealLevel(s, v, false)
    assert.ok(l >= 0 && l <= 1)
    assert.ok(squealLevel(s + 0.5, v, false) >= l)
  }
  assert.ok(squealHz(6) > squealHz(2) && squealHz(0) >= 1000 && squealHz(99) <= 1600)
})

test('a vehicle speaks from where its engine and its pipe are', () => {
  const out = { engine: [0, 0, 0] as [number, number, number], exhaust: [0, 0, 0] as [number, number, number] }
  for (const k of VEHICLE_KINDS) {
    const kind = KIND[k.id], p = powertrainOf(kind)
    for (const pipe of PIPES) {
      emittersOf(kind, pipe, out)
      for (const v of [...out.engine, ...out.exhaust]) assert.ok(Number.isFinite(v), k.id)
      assert.ok(Math.abs(out.engine[0]) <= CAR.halfLength * k.scale[0] && Math.abs(out.exhaust[0]) <= CAR.halfLength * k.scale[0] + 1e-9, `${k.id}: inside its own length`)
      assert.ok(Math.abs(out.exhaust[2]) <= CAR.halfWidth * k.scale[2] + 1e-9, `${k.id}: inside its own width`)
      if (p.fuel !== 'electric') assert.ok(out.engine[0] > 0.5, `${k.id}: the engine is ahead`)
      if (pipe.at === 'tail') assert.ok(out.exhaust[0] < -1 && out.exhaust[1] < 0.5, `${k.id}: the tailpipe is behind and low`)
      if (pipe.at === 'side') assert.ok(out.exhaust[2] > 0.5 && out.exhaust[1] < 0.5, `${k.id}: a side exit is at the sill`)
      if (pipe.at === 'stack') assert.ok(out.exhaust[1] > 1.2 && out.exhaust[1] > out.engine[1] * 2, `${k.id}: stacks end up high`)
    }
  }
  emittersOf(Number.NaN, PIPES[0], out)
  assert.ok(near(out.exhaust[0], -CAR.halfLength))
})

test('a crackle is a few bangs a tenth of a second apart, then smaller ones closer together where the pipe is open', () => {
  const eight = POWERTRAINS.eight, side = pipeOf(5), stock = pipeOf(0)
  /** A fixed sequence of draws: the same burst every time (the seed is scattered first, or neighbours would open alike). */
  const draws = (seed: number) => { let s = Math.imul(seed, 0x9e3779b1) >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296 } }
  const out = new Float32Array(24)
  assert.equal(crackleOf(eight, side, 2000, 1, 0, draws(1), out), 0, 'nothing from low revs')
  assert.equal(crackleOf(POWERTRAINS.dieselSix, side, 2400, 1, 0, draws(1), out), 0, 'nothing from a diesel')
  let bursts = 0, most = 0, trailed = 0
  for (let seed = 1; seed <= 200; seed++) {
    const n = crackleOf(eight, side, 5200, 1, 0, draws(seed), out)
    if (n === 0) continue
    bursts++
    most = Math.max(most, n)
    assert.ok(n <= 12)
    let big = 0
    for (let i = 0; i < n; i++) {
      const t = out[i * 2], v = out[i * 2 + 1]
      assert.ok(t >= 0.05 && t < 2.2, `a bang ${t} s after the lift`)
      assert.ok(v > 0 && v <= 1)
      if (i > 0) assert.ok(t - out[(i - 1) * 2] >= 0.035 - 1e-6, 'never two at once')
      if (v >= 0.6) big++
    }
    assert.ok(big >= 1 && big <= 4, 'one to four bangs')
    if (n > big) trailed++
    // The same draws, the same burst.
    const again = new Float32Array(24)
    assert.equal(crackleOf(eight, side, 5200, 1, 0, draws(seed), again), n)
    assert.deepEqual(again, out.slice())
    out.fill(0)
  }
  assert.ok(bursts > 120, `an eight through a side exit crackles on most lifts: ${bursts} of 200`)
  assert.ok(trailed === bursts && most >= 6, 'and trails off in smaller ones')
  // A factory pipe on the same engine: fewer lifts crackle, and none trails.
  let stockBursts = 0
  for (let seed = 1; seed <= 200; seed++) {
    const n = crackleOf(eight, stock, 5200, 1, 0, draws(seed), out)
    if (n > 0) { stockBursts++; assert.ok(n <= 4) }
  }
  assert.ok(stockBursts > 20 && stockBursts < bursts * 0.5, `${stockBursts} of 200 through the factory pipe`)
  // A buffer too small for the burst is filled and no further.
  const small = new Float32Array(4)
  for (let seed = 1; seed <= 50; seed++) assert.ok(crackleOf(eight, side, 5200, 1, 0, draws(seed), small) <= 2)
})

test('a starter turns the engine over slowly, with each compression in it; the engine catches, flares and settles', () => {
  const st: Start = { alive: 0, rpm: 0, load: 0, whirHz: 0, whir: 0 }
  for (const p of PISTON) {
    const crank = STARTER.crank[p.fuel === 'diesel' ? 'diesel' : 'petrol']
    assert.equal(starterAt(p, -1, st), false, 'not before the key')
    assert.equal(starterAt(p, Number.NaN, st), false)
    // The door has shut and the key is not yet turned: nothing sounds.
    assert.equal(starterAt(p, STARTER.key * 0.5, st), true)
    assert.equal(st.alive, 0)
    assert.equal(st.whir, 0)
    // Turned over: well under the idle, dragged down at every compression, the starter whirring with it.
    let low = Infinity, high = 0, turns = 0, wasLow = false
    for (let t = STARTER.key; t < STARTER.key + crank - 1e-9; t += 0.002) {
      assert.equal(starterAt(p, t, st), true)
      assert.equal(st.alive, 1)
      low = Math.min(low, st.rpm); high = Math.max(high, st.rpm)
      const isLow = st.rpm < STARTER.crankRpm * (1 - STARTER.drag * 0.5)
      if (isLow && !wasLow) turns++
      wasLow = isLow
      assert.ok(st.whir > 0 && st.whirHz > STARTER.whirHz * 0.5 && st.whirHz <= STARTER.whirHz)
    }
    assert.ok(high <= STARTER.crankRpm + 1e-9 && low >= STARTER.crankRpm * (1 - STARTER.drag) - 1e-9, `${p.id}: ${low}..${high}`)
    assert.ok(high < p.idleRpm * 0.5, 'far under the idle')
    const expected = (STARTER.crankRpm / 60) * (cylindersOf(p) / 2) * crank
    assert.ok(Math.abs(turns - expected) <= 1.5, `${p.id}: ${turns} compressions heard, ${expected.toFixed(1)} turned`)
    // It catches: past the idle at once, falling back to it, the starter let go.
    assert.equal(starterAt(p, STARTER.key + crank + 0.01, st), true)
    assert.ok(st.rpm > p.idleRpm * (STARTER.flare - 0.1) && st.rpm <= p.idleRpm * STARTER.flare)
    assert.equal(starterAt(p, STARTER.key + crank + 0.1, st), true)
    assert.equal(st.whir, 0, 'the starter has let go')
    let last = Infinity
    for (let t = STARTER.key + crank + 0.001; t < STARTER.key + crank + STARTER.settle * 5; t += 0.01) {
      assert.equal(starterAt(p, t, st), true)
      assert.ok(st.rpm <= last && st.rpm >= p.idleRpm)
      last = st.rpm
    }
    assert.ok(last < p.idleRpm * 1.02, 'settled on the idle')
    assert.equal(starterAt(p, STARTER.key + crank + STARTER.settle * 5 + 0.01, st), false, 'and then it runs by itself')
  }
  assert.ok(STARTER.crank.diesel > STARTER.crank.petrol, 'a diesel takes longer')
  for (const p of ALL.filter((x) => x.fuel === 'electric')) assert.equal(starterAt(p, STARTER.key + 0.1, st), false, 'a motor has nothing to turn over')
  assert.ok(STARTER.stopRpm < STARTER.crankRpm)
  const w = starterWave()
  assert.equal(w.real.length, w.imag.length)
  assert.equal(w.real[0], 0)
  const strength = (k: number) => Math.hypot(w.real[k], w.imag[k])
  assert.ok(strength(1) > 0 && strength(10) > 0 && strength(10) < strength(1), 'a whir of many partials, the low ones strongest')
})

test('air let go: a petrol turbocharger sighs when the throttle shuts on its boost, and air brakes exhaust at rest', () => {
  const four = POWERTRAINS.four
  assert.ok(four.turbo > 0 && four.fuel === 'petrol')
  assert.equal(blowOffOf(four, 0.3, 0), 0, 'no boost worth letting go')
  assert.equal(blowOffOf(four, 0.9, 0.5), 0, 'not while the pedal is still down')
  assert.equal(blowOffOf(four, Number.NaN, 0), 0)
  assert.ok(blowOffOf(four, 0.9, 0) > blowOffOf(four, 0.5, 0) && blowOffOf(four, 1, 0) <= 1)
  for (const p of ALL) {
    if (p.fuel !== 'petrol' || p.turbo <= 0) assert.equal(blowOffOf(p, 1, 0), 0, `${p.id} has nothing to let go`)
    assert.equal(airBrakesOn(p, 10, 0), p.air, `${p.id}`)
  }
  const coach = POWERTRAINS.dieselSix
  assert.equal(airBrakesOn(coach, 1.5, 0), false, 'creeping in a queue is not a stop')
  assert.equal(airBrakesOn(coach, 10, 1), false, 'still rolling')
  assert.equal(airBrakesOn(coach, 10, -0.1), true, 'reversing to rest counts')
  for (const v of [VENT.blowOff, VENT.brakes]) assert.ok(v.hz > 1000 && v.hz < 12000 && v.q > 0 && v.level > 0 && v.tau > 0 && v.tau < 0.3)
  assert.ok(VENT.brakes.tau > VENT.blowOff.tau, 'air brakes take longer to empty than a turbocharger')
})

test('a door shut is a click and then a thud: short, low, silent at both ends, the same every time', () => {
  for (const rate of [24000, 48000]) {
    const n = doorLength(rate)
    assert.equal(n, Math.round(DOOR.seconds * rate))
    const out = new Float32Array(n)
    renderDoor(rate, out)
    let peak = 0, peakAt = 0, step = 0
    for (let i = 0; i < n; i++) {
      assert.ok(Number.isFinite(out[i]))
      if (Math.abs(out[i]) > peak) { peak = Math.abs(out[i]); peakAt = i }
      if (i > 0) step = Math.max(step, Math.abs(out[i] - out[i - 1]))
    }
    assert.ok(Math.abs(peak - 1) < 1e-6, 'its peak is one: DOOR.level alone sets how loud it is')
    assert.equal(out[0], 0)
    assert.ok(Math.abs(out[n - 1]) < 1e-6, 'silent at its end')
    assert.ok(step < 0.25 * (24000 / rate) + 0.05, `nothing steps: ${step}`)
    assert.ok(peakAt / rate > DOOR.gap && peakAt / rate < DOOR.gap + 0.03, `the thud is its loudest moment, ${(peakAt / rate * 1000).toFixed(1)} ms in`)
    // The latch comes first and is over before the thud; the thud is low and gone within a tenth of a second or so.
    const energy = (a: number, b: number) => { let e = 0; for (let i = Math.round(a * rate); i < Math.min(n, Math.round(b * rate)); i++) e += out[i] * out[i]; return e }
    assert.ok(energy(0, DOOR.gap) > 0 && energy(0, DOOR.gap) < energy(DOOR.gap, DOOR.seconds) * 0.2)
    assert.ok(energy(0.15, DOOR.seconds) < energy(0, DOOR.seconds) * 0.01)
    const goertzel = (hz: number, from: number, to: number) => { const c = 2 * Math.cos((2 * Math.PI * hz) / rate); let s1 = 0, s2 = 0; for (let i = from; i < to; i++) { const s0 = out[i] + c * s1 - s2; s2 = s1; s1 = s0 } return s1 * s1 + s2 * s2 - c * s1 * s2 }
    const a = Math.round(DOOR.gap * rate), b = Math.round((DOOR.gap + 0.08) * rate)
    assert.ok(goertzel(DOOR.thud[0][0], a, b) > 20 * goertzel(2000, a, b), 'the thud is low')
    assert.ok(goertzel(DOOR.latch[0][0], 0, a) > 5 * goertzel(DOOR.thud[0][0], 0, a), 'the latch is not')
    const again = new Float32Array(n)
    renderDoor(rate, again)
    assert.deepEqual(again, out)
  }
  assert.equal(doorLength(0), 0)
  assert.equal(doorLength(Number.NaN), 0)
  renderDoor(48000, new Float32Array(0))
  assert.ok(DOOR.level > 0 && DOOR.level < 1)
})

test('an exhaust system behind the tips: each step louder, brighter and readier to crackle, and never past the loudest tips alone', () => {
  assert.equal(PIPE_SYSTEMS.length, optionCount('exhaustSystem'))
  assert.equal(optionName('exhaustSystem', 3), 'race exhaust')
  assert.deepEqual(PIPE_SYSTEMS[0], { gain: 1, bright: 1, ring: 0, pops: 1 })
  const loudest = Math.max(...PIPES.map((p) => p.gain))
  for (let tip = 0; tip < PIPES.length; tip++) {
    // The factory system is the tips' own pipe, the very object: a build without a system sounds as it did.
    assert.equal(pipeIndexOf(tip, 0), tip)
    assert.equal(pipeOf(pipeIndexOf(tip, 0)), PIPES[tip])
    for (let system = 1; system < PIPE_SYSTEMS.length; system++) {
      const p = pipeOf(pipeIndexOf(tip, system)), before = pipeOf(pipeIndexOf(tip, system - 1))
      assert.ok(p.gain >= before.gain && p.gain <= loudest, `tip ${tip} system ${system}: gain ${p.gain}`)
      assert.ok(p.bright > before.bright && p.ring > before.ring && p.pops > before.pops, `tip ${tip} system ${system}`)
      assert.equal(p.at, PIPES[tip].at, 'the tips stay where they are')
      assert.ok(Object.isFrozen(p))
    }
  }
  // Behind hidden tips a race system is plainly louder; behind the loudest tips it is brighter, not louder.
  assert.ok(pipeOf(pipeIndexOf(0, 3)).gain >= 1.3)
  assert.equal(pipeOf(pipeIndexOf(5, 3)).gain, loudest)
  // Every number is a pipe, and one that is no option is the factory's.
  assert.equal(pipeIndexOf(9, 1), PIPES.length)
  assert.equal(pipeIndexOf(2, 9), 2)
  assert.equal(pipeIndexOf(Number.NaN, -1), 0)
  // The exhaust's cutoff never leaves the audible band whatever the pipe.
  for (let i = 0; i < PIPES.length * PIPE_SYSTEMS.length; i++) assert.ok(exhaustCutoff(POWERTRAINS.eight, POWERTRAINS.eight.redlineRpm, 1, pipeOf(i).bright) <= 16000)
})
