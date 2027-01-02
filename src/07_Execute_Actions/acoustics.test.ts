// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It proves the room acoustics on the real city and on hand-built rooms: the probe finds a
 * canyon of the street's width between mid-block facades, a crossing at an intersection and the open on the pier,
 * and never throws on a non-finite probe; Sabine's time grows with height, clamps and survives degenerate rooms; the
 * masonry wall table is the occlusion table audio.ts has always used, number for number; eavesdropping reduces to it
 * when no rooms are known, is fainter across rooms but never silent, and gets wetter with distance; the rendered
 * impulse is deterministic, silent through its predelay, −60 dB at rt60, fades its highs first, and has unit energy;
 * and the room key only changes when a room's bucket does. And it proves a building's shadow on a sound out of doors:
 * the index by block stops exactly the lines a plain search of every box stops, a kerb or a deck underfoot stops
 * none, and a car driven behind a corner goes from plain view to deep shadow by degrees, never as deep behind one
 * storey as behind a tower. And a street's first echoes: a source's mirror image in each facade of a canyon, and a
 * bounce counted only where a wall stands to throw it back and nothing stands in its way.
 * What breaks if it is removed? A wrong room, a tail that never ends or a click of a swapped impulse would only be
 * found by ear in a browser.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import {
  ACOUSTICS, BOUNCE, FAN, SHADOW, TAIL_STEP, blocked, bounces, boxGrid, eavesdrop, imageOf, impulseLength, renderEarsImpulse, renderImpulse, roomAt, roomIn, sabineRt60, sameRoom, shadowOf, tailSeconds, tailStep, transmissionLoss,
  type Room,
} from './acoustics.ts'
import { muffle, SYNTH_RATE, VOICE, wallsBetween } from './audio.ts'
import { renderEars } from './dome.ts'
import { CITY, LAKE, generateCity, type Box } from '../01_Initialize_World/city.ts'

const near = (a: number, b: number, tol: number, msg?: string) => assert.ok(Math.abs(a - b) <= tol, msg ?? `${a} ≉ ${b} (±${tol})`)

/** Goertzel power of `x[from, to)` at `f` Hz, normalised by length². */
function power(x: Float32Array, rate: number, f: number, from = 0, to = x.length): number {
  const c = 2 * Math.cos((2 * Math.PI * f) / rate)
  let s1 = 0, s2 = 0
  for (let i = from; i < to; i++) { const s = x[i] + c * s1 - s2; s2 = s1; s1 = s }
  return (s1 * s1 + s2 * s2 - c * s1 * s2) / ((to - from) * (to - from))
}

/** Mean Goertzel power over a band (one bin's estimate on noise is far too variable on its own). */
function bandPower(x: Float32Array, rate: number, centre: number, from: number, to: number): number {
  let sum = 0, n = 0
  for (let f = centre * 0.8; f <= centre * 1.2; f += 20) { sum += power(x, rate, f, from, to); n++ }
  return sum / n
}

function rms(x: Float32Array, from: number, to: number): number {
  let e = 0
  for (let i = from; i < to; i++) e += x[i] * x[i]
  return Math.sqrt(e / (to - from))
}

const dB = (ratio: number) => 20 * Math.log10(ratio)

const room = (w: number, l: number, h: number, kind: Room['kind'] = 'canyon', x = 0, z = 0): Room =>
  ({ x0: x - w / 2, z0: z - l / 2, x1: x + w / 2, z1: z + l / 2, height: h, kind })

const width = (r: Room) => Math.min(r.x1 - r.x0, r.z1 - r.z0)

// ---------------------------------------------------------------------------------------------- rooms

test('roomAt on the real city: a canyon between mid-block facades, a crossing at an intersection, the open on the pier', () => {
  const boxes = generateCity(1337)
  const streetWidth = 2 * (CITY.pitch / 2 - CITY.lotHalf)
  const sidewalk = roomAt(boxes, CITY.pitch * 8.5, CITY.pitch * 8 + CITY.lane)
  assert.equal(sidewalk.kind, 'canyon')
  near(width(sidewalk), streetWidth, CITY.pitch / 2 - CITY.lotHalf - CITY.roadHalf, 'canyon width is the street between the lots')
  assert.ok(sidewalk.z1 - sidewalk.z0 < sidewalk.x1 - sidewalk.x0, 'the canyon runs along the street')
  assert.ok(sidewalk.z0 <= CITY.pitch * 8 + CITY.lane && CITY.pitch * 8 + CITY.lane <= sidewalk.z1)
  assert.ok(sidewalk.height > 0 && Number.isFinite(sidewalk.height))
  const crossing = roomAt(boxes, CITY.pitch * 8, CITY.pitch * 8)
  assert.equal(crossing.kind, 'crossing')
  assert.ok(crossing.x1 - crossing.x0 > streetWidth && crossing.z1 - crossing.z0 > streetWidth)
  assert.ok(crossing.height > 0 && Number.isFinite(crossing.height), 'the corner buildings give the crossing its height')
  const pier = roomAt(boxes, LAKE.pier.x, LAKE.shore + 40)
  assert.equal(pier.kind, 'open')
  assert.equal(pier.height, ACOUSTICS.openHeight)
  assert.ok(pier.x1 - pier.x0 >= ACOUSTICS.maxSpan && pier.z1 - pier.z0 >= ACOUSTICS.maxSpan)
  const sky = roomAt(boxes, CITY.pitch * 8.5, CITY.pitch * 8 + CITY.lane, 1000)
  assert.equal(sky.kind, 'open', 'a probe above every roof is in the open')
})

test('roomAt never throws: a non-finite probe or no boxes is the open', () => {
  const boxes = generateCity(1337)
  for (const [x, z] of [[Number.NaN, 100], [100, Number.NaN], [Number.NaN, Number.NaN], [Infinity, 0], [0, -Infinity]]) {
    const r = roomAt(boxes, x, z)
    assert.equal(r.kind, 'open')
    assert.equal(r.height, ACOUSTICS.openHeight)
    assert.ok(Number.isFinite(sabineRt60(r)))
  }
  assert.equal(roomAt(boxes, 100, 100, Number.NaN).kind, 'open')
  assert.equal(roomAt([], 100, 100).kind, 'open')
})

test('roomAt on a hand-built street: exact faces, the lowest top, a wall under the probe does not count', () => {
  const boxes: Box[] = [
    [-50, 0, 10, 50, 30, 40],   // north row, 30 m tall
    [-50, 0, -40, 50, 9, -10],  // south row, 9 m tall
    [-50, 0, -1, 50, 1, 1],     // a seawall-height kerb under the probe
  ]
  const r = roomAt(boxes, 0, 0)
  assert.equal(r.kind, 'canyon')
  assert.equal(r.z0, -10)
  assert.equal(r.z1, 10)
  assert.equal(r.height, 9)
  assert.equal(r.x1 - r.x0, 2 * ACOUSTICS.maxSpan, 'open along the street')
  const far = roomAt(boxes, 0, -200)
  assert.equal(far.kind, 'open', 'nothing within reach')
  const edge = roomAt(boxes, 0, -40 - ACOUSTICS.openReach + 0.5)
  assert.notEqual(edge.kind, 'open', 'a face within reach encloses')
})

test('sabineRt60: monotonic in height, clamped, open at the floor, finite for degenerate rooms', () => {
  let last = 0
  for (let h = 1; h <= 60; h += 1) {
    const t = sabineRt60(room(14, 240, h))
    assert.ok(t >= last, `rt60 grows with height (${h} m)`)
    assert.ok(t >= ACOUSTICS.rt60.min && t <= ACOUSTICS.rt60.max)
    last = t
  }
  assert.equal(sabineRt60(room(14, 240, 500)), ACOUSTICS.rt60.max)
  assert.equal(sabineRt60(room(0.5, 0.5, 0.2)), ACOUSTICS.rt60.min)
  const canyon = sabineRt60(room(14, 240, 10))
  assert.ok(canyon > ACOUSTICS.rt60.min && canyon < ACOUSTICS.rt60.max, 'a three-storey street is between the clamps')
  near(canyon, 0.161 * (14 * 240 * 10) / (0.25 * 2 * 10 * 254 + 1.03 * 14 * 240), 1e-9)
  // A street that was measured, 7.9 m wide, 18 m high and 210 m long: 1.2 to 1.4 s at 1 kHz (Picaut et al. 2005).
  const measured = sabineRt60(room(7.9, 210, 18))
  assert.ok(measured >= 1.2 && measured <= 1.4, `${measured.toFixed(2)} s`)
  assert.ok(sabineRt60(room(14, 240, 10, 'open')) <= canyon)
  assert.equal(sabineRt60(room(240, 240, ACOUSTICS.openHeight, 'open')), ACOUSTICS.rt60.min)
  for (const r of [room(0, 240, 10), room(0, 0, 0), room(Number.NaN, 10, 10), room(10, 10, Number.NaN), room(10, 10, -5)]) {
    const t = sabineRt60(r)
    assert.ok(Number.isFinite(t) && t >= ACOUSTICS.rt60.min && t <= ACOUSTICS.rt60.max, `degenerate ${JSON.stringify(r)} → ${t}`)
  }
})

// ---------------------------------------------------------------------------------------------- walls

test('transmissionLoss through masonry is exactly muffle(); glass is lighter', () => {
  for (const n of [0, 1, 2, 7, Number.NaN, -1, 0.5, Infinity]) {
    assert.deepEqual(transmissionLoss(n, 'masonry'), muffle(n), `walls = ${n}`)
    assert.deepEqual(transmissionLoss(n), muffle(n), `default kind, walls = ${n}`)
  }
  assert.deepEqual(transmissionLoss(0, 'glass'), muffle(0))
  for (const n of [1, 2, 3, 7]) {
    const m = transmissionLoss(n, 'masonry'), g = transmissionLoss(n, 'glass')
    assert.ok(g.cutoff > m.cutoff && g.gain > m.gain, `glass is lighter at ${n}`)
    assert.ok(g.gain < 1 && g.cutoff < ACOUSTICS.wall.open)
  }
  const one = transmissionLoss(1)
  one.gain = 0
  assert.equal(transmissionLoss(1).gain, ACOUSTICS.wall.masonry.one.gain, 'the table is copied, never handed out')
})

test('eavesdrop reduces to muffle without rooms, is fainter across rooms but never silent, wetter with distance', () => {
  for (const n of [0, 1, 2, 7, Number.NaN]) {
    const e = eavesdrop(5, n)
    assert.deepEqual({ cutoff: e.cutoff, gain: e.gain }, muffle(n))
  }
  const here = room(14, 240, 10, 'canyon', 0, 0)
  const there = room(14, 240, 10, 'canyon', CITY.pitch, 0)
  const same = room(14, 100, 10, 'canyon', 0, 60)
  assert.ok(sameRoom(here, same) && sameRoom(same, here) && !sameRoom(here, there))
  for (const n of [0, 1, 2]) {
    const across = eavesdrop(20, n, here, there)
    const within = eavesdrop(20, n, here, same)
    near(across.gain, muffle(n).gain * ACOUSTICS.coupling, 1e-12)
    near(within.gain, muffle(n).gain, 1e-12)
    assert.equal(across.cutoff, muffle(n).cutoff)
    assert.ok(across.gain > 0, 'never silent')
  }
  assert.equal(eavesdrop(20, 1, here).gain, muffle(1).gain, 'one room known: no coupling')
  assert.equal(eavesdrop(20, 1, undefined, there).gain, muffle(1).gain)
  const glass = eavesdrop(20, 1, here, there, 'glass')
  near(glass.gain, ACOUSTICS.wall.glass.one.gain * ACOUSTICS.coupling, 1e-12)
  assert.equal(eavesdrop(0, 0).reverbSend, 0)
  let last = 0
  for (let d = 1; d <= 200; d *= 1.5) {
    const s = eavesdrop(d, 0).reverbSend
    assert.ok(s > last && s <= ACOUSTICS.wetMax, `send rises with distance (${d} m)`)
    last = s
  }
  near(eavesdrop(ACOUSTICS.wetDistance, 0).reverbSend, ACOUSTICS.wetMax / 2, 1e-12)
  assert.equal(eavesdrop(Number.NaN, 0).reverbSend, 0)
  assert.equal(eavesdrop(-5, 0).reverbSend, 0)
  assert.ok(Number.isFinite(eavesdrop(Infinity, 0).reverbSend))
})

// ---------------------------------------------------------------------------------------------- impulse

test('impulseLength: predelay plus the clamped tail, 0 for a bad rate', () => {
  assert.equal(impulseLength(1, SYNTH_RATE), Math.round((ACOUSTICS.impulse.predelay + 1) * SYNTH_RATE))
  assert.equal(impulseLength(100, SYNTH_RATE), Math.round((ACOUSTICS.impulse.predelay + ACOUSTICS.impulse.maxSeconds) * SYNTH_RATE))
  assert.equal(impulseLength(0, SYNTH_RATE), Math.round((ACOUSTICS.impulse.predelay + ACOUSTICS.rt60.min) * SYNTH_RATE))
  assert.equal(impulseLength(Number.NaN, SYNTH_RATE), impulseLength(0, SYNTH_RATE))
  assert.ok(impulseLength(0.5, 48000) > impulseLength(0.5, SYNTH_RATE))
  assert.equal(impulseLength(1, 0), 0)
  assert.equal(impulseLength(1, Number.NaN), 0)
  assert.ok(impulseLength(ACOUSTICS.impulse.maxSeconds, 48000) <= 48000 * 2.3, 'cheap enough to render in a control pass')
  renderImpulse(1, SYNTH_RATE, 1, new Float32Array(0))
})

test('renderImpulse: deterministic, silent through the predelay, unit energy, every sample finite', () => {
  const n = impulseLength(0.8, SYNTH_RATE)
  const a = new Float32Array(n), b = new Float32Array(n), c = new Float32Array(n)
  renderImpulse(0.8, SYNTH_RATE, 7, a)
  renderImpulse(0.8, SYNTH_RATE, 7, b)
  renderImpulse(0.8, SYNTH_RATE, 8, c)
  assert.deepEqual(a, b)
  assert.notDeepEqual(a, c)
  const pre = Math.round(ACOUSTICS.impulse.predelay * SYNTH_RATE)
  for (let i = 0; i < pre; i++) assert.equal(a[i], 0)
  assert.ok(a.subarray(pre, pre + 50).some((v) => v !== 0), 'the tail starts right after the predelay')
  let energy = 0
  for (const v of a) { assert.ok(Number.isFinite(v)); energy += v * v }
  near(energy, 1, 1e-3)
  const short = new Float32Array(impulseLength(Number.NaN, SYNTH_RATE))
  renderImpulse(Number.NaN, Number.NaN, Number.NaN, short)
  assert.ok(short.every((v) => Number.isFinite(v)), 'nonsense arguments still render finite samples')
})

test('renderImpulse: the envelope is exp(−6.908·t/rt60), −60 dB at rt60, monotone, highs fade first', () => {
  const rate = SYNTH_RATE
  const pre = Math.round(ACOUSTICS.impulse.predelay * rate)
  const sec = (s: number) => Math.round(s * rate)
  for (const rt60 of [0.5, 0.8, 1.2, 2.2]) {
    const k = 6.907755278982137 / rt60
    /** Mean of the squared envelope over [t1, t2], relative to t = 0. */
    const envelope = (t1: number, t2: number) => (Math.exp(-2 * k * t1) - Math.exp(-2 * k * t2)) / (2 * k * (t2 - t1))
    const out = new Float32Array(impulseLength(rt60, rate) + sec(0.05))
    renderImpulse(rt60, rate, 1337, out)
    const head = rms(out, pre, pre + sec(0.02))
    const tail = rms(out, pre + sec(rt60 - 0.05), pre + sec(rt60 + 0.05))
    const measured = dB(tail / head)
    const expected = 10 * Math.log10(envelope(rt60 - 0.05, rt60 + 0.05) / envelope(0, 0.02))
    near(measured, expected, 2, `rt60 ${rt60}: ${measured.toFixed(1)} dB at rt60, envelope says ${expected.toFixed(1)}`)
    near(measured, -60, 3, `rt60 ${rt60}: ${measured.toFixed(1)} dB at rt60`)
    const win = sec(rt60 / 5)
    let last = Infinity
    for (let i = pre; i + win <= pre + sec(rt60); i += win) {
      const level = rms(out, i, i + win)
      assert.ok(level < last, `window at ${((i - pre) / rate).toFixed(2)} s is lower than the one before`)
      const t = (i - pre) / rate
      const want = 10 * Math.log10(envelope(t, t + rt60 / 5) / envelope(0, 0.02))
      near(dB(level / head), want, 2.5, `window at ${t.toFixed(2)} s follows the envelope`)
      last = level
    }
    const early = [pre, pre + sec(0.1)] as const
    const later = [pre + sec(0.3 * rt60), pre + sec(0.3 * rt60) + sec(0.1)] as const
    const lowDrop = bandPower(out, rate, 300, later[0], later[1]) / bandPower(out, rate, 300, early[0], early[1])
    const highDrop = bandPower(out, rate, 4000, later[0], later[1]) / bandPower(out, rate, 4000, early[0], early[1])
    assert.ok(highDrop < lowDrop, `rt60 ${rt60}: 4 kHz fell ${(10 * Math.log10(highDrop)).toFixed(1)} dB, 300 Hz ${(10 * Math.log10(lowDrop)).toFixed(1)} dB`)
    assert.ok(10 * Math.log10(highDrop / lowDrop) < -6, 'the highs fade clearly faster')
  }
})

test('renderEarsImpulse: a tail for each ear, both of one room and as alike as the noise they are made of, neither louder than the one tail was', () => {
  const rate = SYNTH_RATE, rt60 = 0.9, n = impulseLength(rt60, rate), pre = Math.round(ACOUSTICS.impulse.predelay * rate)
  const noise = [new Float32Array(rate), new Float32Array(rate)] as const
  renderEars(noise[0], noise[1], rate, 5)
  const l = new Float32Array(n), r = new Float32Array(n), again = new Float32Array(n), other = new Float32Array(n)
  renderEarsImpulse(rt60, rate, noise, [l, r])
  renderEarsImpulse(rt60, rate, noise, [again, other])
  assert.deepEqual(l, again); assert.deepEqual(r, other)
  const energy = (x: Float32Array) => x.reduce((sum, v) => sum + v * v, 0)
  for (const ear of [l, r]) {
    assert.ok(ear.subarray(0, pre).every((v) => v === 0) && ear.every(Number.isFinite))
    near(energy(ear), 1, 1e-3)
    near(dB(rms(ear, pre + Math.round((rt60 - 0.05) * rate), n) / rms(ear, pre, pre + Math.round(0.02 * rate))), -60, 4, '-60 dB at rt60, as the one tail')
  }
  // How alike the ears are: all but the same in the lowest notes, strangers in the high ones.
  const like = (a: Float32Array, b: Float32Array) => a.reduce((sum, v, i) => sum + v * b[i], 0) / Math.sqrt(energy(a) * energy(b))
  const low = (x: Float32Array): Float32Array => {
    let y = 0
    const a = Math.exp((-2 * Math.PI * 60) / rate)
    return x.map((v) => (y = a * y + (1 - a) * v)).map((v) => (y = a * y + (1 - a) * v))
  }
  const high = (x: Float32Array): Float32Array => x.map((v, i) => v - 0.5 * ((x[i - 1] ?? 0) + (x[i + 1] ?? 0)))
  assert.ok(like(low(l), low(r)) > 0.8, `the lows: ${like(low(l), low(r)).toFixed(2)}`)
  assert.ok(Math.abs(like(high(l), high(r))) < 0.1, `the highs: ${like(high(l), high(r)).toFixed(2)}`)
  // Less noise than there is tail goes round; none at all is silence, not a tail of no numbers.
  renderEarsImpulse(rt60, rate, [noise[0].subarray(0, 4000), noise[1].subarray(0, 4000)], [l, r])
  near(energy(l), 1, 1e-3)
  renderEarsImpulse(rt60, rate, [new Float32Array(0), new Float32Array(0)], [l, r])
  assert.ok(l.every((v) => v === 0) && r.every((v) => v === 0))
})

// ---------------------------------------------------------------------------------------------- keys

test('tailStep: steps of a quarter from the longest tail to the shortest, the nearest one taken, the one that sounds kept until it is most of a step out', () => {
  const { min, max } = ACOUSTICS.rt60
  assert.equal(tailStep(max), 0)
  assert.equal(tailSeconds(0), max)
  const last = tailStep(min)
  assert.ok(last >= 12 && last <= 16, `${last + 1} tails, all of them held at once (audio.ts REVERB.cache holds them for one ear and for two)`)
  assert.equal(tailSeconds(last), min)
  for (let k = 0; k < last; k++) assert.ok(tailSeconds(k) / tailSeconds(k + 1) <= TAIL_STEP + 1e-9 && tailSeconds(k) > tailSeconds(k + 1))
  for (let t = min; t <= max; t += 0.01) {
    const k = tailStep(t)
    assert.ok(Math.abs(Math.log(tailSeconds(k) / t)) <= Math.log(TAIL_STEP) / 2 + 1e-9, `${t} s is given ${tailSeconds(k)}`)
    assert.equal(tailStep(t, k), k)
  }
  // Out of range, and not a number: the nearest there is.
  assert.deepEqual([tailStep(99), tailStep(0), tailStep(-1), tailStep(Number.NaN)], [0, last, last, last])
  // On the edge between two it does not swing: either is kept, and one that is most of a step out is not.
  const edge = Math.sqrt(tailSeconds(3) * tailSeconds(4))
  for (const wobble of [0.97, 1, 1.03]) assert.deepEqual([tailStep(edge * wobble, 3), tailStep(edge * wobble, 4)], [3, 4])
  assert.equal(tailStep(tailSeconds(5), 3), 5)
  assert.equal(tailStep(tailSeconds(4) * 1.01, 3), 4)
})

// ---------------------------------------------------------------------------------------------------
// Rooms among separate houses

/** A street along z between two rows of houses 8 m wide and `gap` apart, facades at x = ±8, with a side street from z = 0 to 16. */
function houses(height: number, gap: number, rows: readonly (-1 | 1)[] = [-1, 1]): Box[] {
  const out: Box[] = []
  for (const side of rows) {
    for (let z = 16 + gap / 2; z < 200; z += 8 + gap) out.push(side < 0 ? [-20, 0, z, -8, height, z + 8] : [8, 0, z, 20, height, z + 8])
    for (let z = -gap / 2; z > -200; z -= 8 + gap) out.push(side < 0 ? [-20, 0, z - 8, -8, height, z] : [8, 0, z - 8, 20, height, z])
  }
  return out
}

test('roomIn: past house after house a street is one canyon that keeps one tail, where a single line a side finds another room at every gap', () => {
  const boxes = houses(7, 4), grid = boxGrid(boxes)
  const kinds = new Set<string>(), tails = new Set<number>(), before = new Set<string>()
  let held: number | undefined
  for (let z = 50; z <= 130; z += 0.5) {
    const r = roomIn(grid, 4.9, z)
    kinds.add(r.kind)
    held = tailStep(sabineRt60(r), held)
    tails.add(held)
    near(r.x0, -8, 1e-9, 'its facades are the houses\'')
    near(r.x1, 8, 1e-9, 'beside a gap as beside a wall')
    assert.deepEqual([r.z0, r.z1], [z - FAN.reach, z + FAN.reach])
    const one = roomAt(boxes, 4.9, z)
    before.add(`${one.kind} ${(one.x1 - one.x0).toFixed(0)}`)
  }
  assert.deepEqual([...kinds], ['canyon'])
  assert.equal(tails.size, 1, `tails ${[...tails].map((k) => tailSeconds(k).toFixed(2)).join(', ')}`)
  assert.ok(before.size > 1, 'which is what the fan is for')
  // At the side street it is a crossing.
  assert.equal(roomIn(grid, 4.9, 8).kind, 'crossing')
})

test('roomIn: higher walls ring longer, gaps and a missing side ring shorter and give less back, open ground next to nothing', () => {
  const at = (boxes: readonly Box[], x = 0, z = 90) => roomIn(boxGrid(boxes), x, z)
  const row = houses(7, 0.01), low = at(row), high = at(houses(20, 0.01)), gappy = at(houses(7, 8)), oneSided = at(houses(7, 0.01, [1]))
  for (const r of [low, high, gappy, oneSided]) assert.ok(r.live! > 0 && r.live! <= 1 && r.height > 0)
  assert.ok(sabineRt60(high) > sabineRt60(low) && high.live! > low.live!)
  assert.ok(sabineRt60(gappy) < sabineRt60(low) && gappy.live! < low.live!)
  assert.ok(sabineRt60(oneSided) < sabineRt60(low) && oneSided.live! < gappy.live!)
  assert.equal(oneSided.kind, 'crossing', 'one wall is no canyon: it has no second facade to answer the first')
  // An unbroken street rings as the city's rooms do: the box's tail and the fan's are one step apart at most.
  assert.ok(Math.abs(tailStep(sabineRt60(low)) - tailStep(sabineRt60(room(16, 240, 7)))) <= 1)
  const field = at([], 5, 5)
  assert.deepEqual([field.kind, field.live, sabineRt60(field)], ['open', 0, ACOUSTICS.rt60.min])
  // One shed in a field hides next to nothing of the sky.
  const shed = at([[40, 0, 40, 44, 3, 44]], 5, 5)
  assert.ok(shed.kind === 'open' && shed.live! < 0.2)
  // A tower behind a shed is a wall as high as what is seen of it from here, not as high as the shed.
  const low3: Box = [10, 0, 80, 14, 3, 100], tower: Box = [30, 0, 80, 40, 60, 100], beside: Box = [-14, 0, 80, -10, 9, 100]
  const both = at([low3, tower, beside]), alone = at([low3, beside])
  assert.ok(both.live! > alone.live! && both.height > alone.height, `${both.live} ${alone.live}, ${both.height} ${alone.height}`)
  // A roof overhead is no wall, nor is a kerb.
  assert.equal(at([[-50, 4, 40, 50, 5, 140], [-50, 0, 89, 50, 0.2, 91]]).kind, 'open')
})

test('roomIn never throws: a place that is not a number is in the open, and a wall the ear stands in is no wall', () => {
  const grid = boxGrid(houses(7, 4))
  for (const [x, z, y] of [[Number.NaN, 0, 1.6], [0, Infinity, 1.6], [0, 0, Number.NaN]]) {
    const r = roomIn(grid, x, z, y)
    assert.deepEqual([r.kind, r.live], ['open', 0])
    assert.ok(Number.isFinite(sabineRt60(r)))
  }
  const inside = roomIn(boxGrid([[-5, 0, -5, 5, 10, 5]]), 0, 0)
  assert.equal(inside.kind, 'open')
  assert.ok(Number.isFinite(inside.live!) && Number.isFinite(sabineRt60(inside)))
})

test('roomIn on the city\'s own streets: the same canyons and crossings as a line a side, and as much of its tail given back', () => {
  const boxes = generateCity(1337), grid = boxGrid(boxes)
  let same = 0, all = 0, full = 0, canyons = 0
  for (let m = 2; m < CITY.blocks - 1; m++) for (let s = CITY.pitch * 2 + 4; s < CITY.pitch * (CITY.blocks - 2); s += 4) {
    const x = m * CITY.pitch + CITY.lane, a = roomAt(boxes, x, s), b = roomIn(grid, x, s)
    all++
    if (a.kind === b.kind) same++
    if (b.kind === 'canyon') { canyons++; if (b.live! > 0.8) full++ }
  }
  assert.ok(same > 0.9 * all, `${same} of ${all}`)
  assert.ok(full > 0.9 * canyons, `${full} of ${canyons} canyons ring nearly in full`)
})

// ---------------------------------------------------------------------------------------------------
// A building's shadow on a sound out of doors

test('the index by block stops the lines a search of every box stops, on the real city, and looks at a fraction of it', () => {
  const boxes = generateCity(1337)
  const tall = boxes.filter((b) => b[4] >= SHADOW.low)
  assert.ok(tall.length > 2000 && tall.length < boxes.length, `${tall.length} of ${boxes.length}`)
  const grid = boxGrid(boxes)
  assert.equal(grid.cell, CITY.pitch)
  let listed = 0, most = 0
  for (const list of grid.cells.values()) { listed += list.length; most = Math.max(most, list.length) }
  assert.ok(listed >= tall.length - grid.wide.length, 'every tall box is somewhere')
  assert.ok(most * 9 < tall.length / 5, `a line in earshot crosses nine cells at most: ${most} boxes a cell`)
  let stopped = 0
  for (let k = 0; k < 6000; k++) {
    // From streets, sidewalks and lots alike, to every side, out to earshot and a little beyond; some lines level,
    // some from a camera high over a car.
    const ax = 40 + (k * 7.31) % 560, az = 40 + (k * 3.77) % 560, ay = k % 5 === 0 ? 9 : 1.6
    const angle = k * 0.618, d = 2 + (k * 1.37) % (VOICE.maxDistance * VOICE.release + 20)
    const bx = ax + Math.cos(angle) * d, bz = az + Math.sin(angle) * d
    const plain = wallsBetween(tall, { x: ax, y: ay, z: az }, { x: bx, y: VOICE.height, z: bz }, 1) > 0
    assert.equal(blocked(grid, ax, ay, az, bx, VOICE.height, bz), plain, `line ${k}: (${ax}, ${ay}, ${az}) to (${bx}, ${bz})`)
    if (plain) stopped++
  }
  assert.ok(stopped > 1500 && stopped < 5500, `${stopped} of 6000 stopped: both answers are well tried`)
})

test('what throws a shadow: a wall as tall as a person and more, in the line; not a kerb, a roof overhead, or a box that is not a number', () => {
  const wall: Box = [10, 0, -5, 11, 8, 5]
  const grid = boxGrid([wall])
  assert.equal(blocked(grid, 0, 1.6, 0, 20, 0.6, 0), true)
  assert.equal(blocked(grid, 20, 0.6, 0, 0, 1.6, 0), true, 'either way')
  assert.equal(blocked(grid, 0, 1.6, 0, 9.9, 0.6, 0), false, 'the line ends before the wall')
  assert.equal(blocked(grid, 0, 1.6, 6, 20, 0.6, 6), false, 'past its end')
  assert.equal(blocked(grid, 0, 9, 0, 20, 9, 0), false, 'over it')
  assert.equal(blocked(grid, 10.5, 1.6, 0, 20, 0.6, 0), true, 'an ear inside it hears through it')
  assert.equal(blocked(grid, 0, 1.6, 0, 0, 1.6, 0), false, 'a line of no length, in the open')
  assert.equal(blocked(grid, 0, Number.NaN, 0, 20, 0.6, 0), false, 'a line that is not a number is stopped by nothing')
  // A kerb, a planter, a deck: under SHADOW.low nothing is indexed at all. A roof slab overhead is, and is not in the way.
  const low = boxGrid([[10, 0, -5, 11, SHADOW.low - 0.1, 5], [10, 0, -5, 11, 0.3, 5]])
  assert.equal(low.cells.size + low.wide.length, 0)
  const slab = boxGrid([[5, 11.8, 1, 15, 12.3, 9]])
  assert.equal(slab.cells.size, 1)
  assert.equal(blocked(slab, 0, 1.6, 5, 20, 0.6, 5), false)
  assert.equal(boxGrid([[5, 11.8, -5, 15, 12.3, 5]]).cells.size, 2, 'a box on the line between two cells is in both')
  assert.equal(boxGrid([[Number.NaN, 0, 0, 1, 9, 1], [0, 0, 0, Infinity, 9, 1]]).cells.size, 0)
  // West and north of the origin (the city's first lot starts at −33), across cell lines, and a box wider than the
  // index lists cell by cell: all found.
  const far = boxGrid([[-33, 0, -33, -7, 12, -7], [-2000, 0, 300, 2000, 6, 301]])
  assert.equal(far.wide.length, 1)
  assert.equal(blocked(far, -40, 1.6, -20, -1, 0.6, -20), true)
  assert.equal(blocked(far, -40, 1.6, -5, -1, 0.6, -5), false)
  assert.equal(blocked(far, 900, 1.6, 290, 900, 0.6, 310), true, 'the wide one, far from any listed cell')
  assert.equal(blocked(far, 900, 1.6, 290, 900, 0.6, 299), false)
  // A cell size that is no size falls back to a block's pitch.
  assert.equal(boxGrid([wall], 0).cell, SHADOW.cell)
  assert.equal(boxGrid([wall], Number.NaN).cell, SHADOW.cell)
  assert.equal(blocked(boxGrid([wall], 7), 0, 1.6, 0, 20, 0.6, 0), true)
})

test('shadowOf: nothing in plain view, by degrees behind a corner, never as deep behind one storey as behind a tower', () => {
  const n = SHADOW.sides.length
  assert.ok(n >= 3 && SHADOW.sides.every((v, i) => v > 0 && (i === 0 || v > SHADOW.sides[i - 1])), 'nearest first')
  // A tower block: 26 m square, 60 m tall, its near corner at (20, 10). The ear is on the street south-west of it.
  const tower: Box = [20, 0, 10, 46, 60, 36]
  const grid = boxGrid([tower])
  const ear = [0, 1.6, 0] as const
  assert.equal(shadowOf(grid, ...ear, 10, VOICE.height, 30), 0, 'down the cross street, in plain view')
  // A car driven east along the far side of the block, from plain view to behind its middle.
  const shades: number[] = []
  for (let x = 6; x <= 60; x += 0.25) shades.push(shadowOf(grid, ...ear, x, VOICE.height, 40))
  assert.equal(shades[0], 0)
  assert.equal(Math.max(...shades), 1, 'deep behind the block no way round is in reach')
  const deepest = shades.indexOf(1)
  for (let i = 1; i <= deepest; i++) assert.ok(shades[i] >= shades[i - 1], `it only deepens on the way in: ${shades[i - 1]} then ${shades[i]} at ${6 + i * 0.25} m`)
  assert.deepEqual([...new Set(shades.slice(0, deepest + 1))], [0, ...SHADOW.sides.map((_, k) => (k + 1) / (n + 1)), 1], 'every step, in order: by degrees, not at a stroke')
  // Each step is as wide as its reach: the first lasts about the first reach, measured across the line of sight.
  const first = shades.indexOf(1 / (n + 1)), second = shades.indexOf(2 / (n + 1))
  assert.ok((second - first) * 0.25 > SHADOW.sides[0] * 0.5 && (second - first) * 0.25 < SHADOW.sides[1] * 2, `${(second - first) * 0.25} m of the first step`)
  // The same from either end (a sound's shadow is): the two places swapped give the same depth, at every step.
  for (let x = 6; x <= 60; x += 1.5) assert.equal(shadowOf(grid, x, VOICE.height, 40, ...ear), shadowOf(grid, ...ear, x, VOICE.height, 40), `swapped at ${x} m`)
  // So an ear that has only a step to take to see round the corner hears a car far down the street as barely hidden.
  assert.equal(shadowOf(grid, 24, 1.6, 40, 0, VOICE.height, 0), 1 / (n + 1))
  // One storey: the raised line clears the roof, so it is never deeper than SHADOW.roofed. A tower's is.
  const shop = boxGrid([[20, 0, 10, 46, 4.6, 36]])
  assert.equal(shadowOf(shop, ...ear, 40, VOICE.height, 40), SHADOW.roofed)
  assert.equal(shadowOf(grid, ...ear, 40, VOICE.height, 40), 1)
  assert.equal(shadowOf(shop, ...ear, 23, VOICE.height, 40), shadowOf(grid, ...ear, 23, VOICE.height, 40), 'a shallow shadow is as shallow behind either')
  assert.ok(SHADOW.roofed > n / (n + 1) - 0.1 && SHADOW.roofed < 1)
  assert.ok(SHADOW.over > 4.6 - 1.6 && SHADOW.over < 12, 'over a storey, not over a block')
  // An ear indoors hears every car through the building; a place that is not a number is in the open; a source at
  // the ear's own spot inside a wall has no line of sight to turn across and is as hidden as can be.
  assert.equal(shadowOf(grid, 33, 1.6, 23, 100, VOICE.height, 23), 1)
  assert.equal(shadowOf(grid, ...ear, Number.NaN, VOICE.height, 40), 0)
  assert.equal(shadowOf(grid, Number.NaN, 1.6, 0, 40, VOICE.height, 40), 0)
  assert.equal(shadowOf(boxGrid([]), ...ear, 40, VOICE.height, 40), 0)
  assert.equal(shadowOf(grid, 33, 1.6, 23, 33, VOICE.height, 23), 1)
})

test('shadowOf on the real city: a car down the same street is in plain view, one a block over behind the lots is not', () => {
  const grid = boxGrid(generateCity(1337))
  const street = CITY.pitch * 8, ear = [street + CITY.lane, 1.6, CITY.pitch * 8.5] as const
  for (let z = CITY.pitch * 7; z <= CITY.pitch * 10; z += 4) assert.equal(shadowOf(grid, ...ear, street, VOICE.height, z), 0, `on the street at z ${z}`)
  // The next street east, across the middle of the block. Through its towers there is no way round in reach; level
  // with a gap between two towers the sound still has the podium's roof to come over, and is never in plain view.
  // (Nearer the block's corners the way round by the cross street is short, and the shadow shallower.)
  let deep = 0, lines = 0
  for (let z = CITY.pitch * 8 + 14; z <= CITY.pitch * 9 - 14; z += 1) {
    const over = shadowOf(grid, street + CITY.lane, 1.6, z, street + CITY.pitch, VOICE.height, z)
    assert.ok(over >= SHADOW.roofed, `behind the block at z ${z}: ${over}`)
    lines++
    if (over === 1) deep++
  }
  assert.ok(deep >= lines * 0.6, `${deep} of ${lines} lines through a tower`)
  assert.ok(shadowOf(grid, street + CITY.lane, 1.6, CITY.pitch * 8 + 8, street + CITY.pitch, VOICE.height, CITY.pitch * 8 + 8) < SHADOW.roofed, 'by the corner')
  // At the crossing ahead a car on the cross street comes out from behind the corner lot: hidden, then in view.
  const hidden = shadowOf(grid, ...ear, street + 30, VOICE.height, CITY.pitch * 9)
  const seen = shadowOf(grid, ...ear, street + 2, VOICE.height, CITY.pitch * 9)
  assert.ok(hidden > 0 && seen === 0, `${hidden} then ${seen}`)
})

// ---------------------------------------------------------------------------------------------------
// A street's first echoes

test('imageOf: a source mirrored in each facade of a canyon, across its narrow span; nothing outside a canyon or for a source in another street', () => {
  const out = { x: -1, z: -1 }
  const street: Room = { x0: -7, z0: -100, x1: 7, z1: 100, height: 30, kind: 'canyon' }
  assert.equal(imageOf(street, 0, 2, 30, out), true)
  assert.deepEqual(out, { x: -16, z: 30 }, 'as far behind the west wall as it stands in front of it')
  assert.equal(imageOf(street, 1, 2, 30, out), true)
  assert.deepEqual(out, { x: 12, z: 30 })
  // A street that runs along x: its facades are the faces at z0 and z1.
  const avenue: Room = { x0: -100, z0: 313, x1: 100, z1: 327, height: 12, kind: 'canyon' }
  assert.equal(imageOf(avenue, 0, 40, 318, out), true)
  assert.deepEqual(out, { x: 40, z: 308 })
  assert.equal(imageOf(avenue, 1, 40, 318, out), true)
  assert.deepEqual(out, { x: 40, z: 336 })
  // Not between the facades, on one, not a number, no canyon, no room: false, and `out` is left as it was.
  for (const [room, sx, sz] of [[street, 9, 30], [street, -7, 30], [street, 7, 30], [street, Number.NaN, 30], [street, 2, Number.NaN], [avenue, 40, 330],
    [{ ...street, kind: 'crossing' }, 2, 30], [{ ...street, kind: 'open' }, 2, 30], [undefined, 2, 30]] as const) {
    for (const side of [0, 1] as const) assert.equal(imageOf(room as Room | undefined, side, sx, sz, out), false, `${JSON.stringify(room)} ${sx} ${sz}`)
  }
  assert.deepEqual(out, { x: 40, z: 336 })
  // The real city: mid-block on a sidewalk the room is a canyon of the street's width, and a car on that street has
  // its two images one street's width, less twice its own distance, behind each lot line.
  const boxes = generateCity(1337)
  const x = CITY.pitch * 8 + CITY.lane, z = CITY.pitch * 8.5
  const room = roomAt(boxes, x, z)
  assert.equal(room.kind, 'canyon')
  assert.equal(imageOf(room, 0, CITY.pitch * 8 - 2, z + 10, out), true)
  near(out.x, 2 * room.x0 - (CITY.pitch * 8 - 2), 1e-9)
  assert.ok(out.x < room.x0 && out.z === z + 10)
})

test('bounces: a facade throws a sound back where a wall stands and nothing is in the way; a cross street\'s mouth throws nothing', () => {
  // A 14 m street along z. Its east side is one long building; its west side has a cross street's mouth from z −10 to 10.
  const street: Room = { x0: -7, z0: -100, x1: 7, z1: 100, height: 12, kind: 'canyon' }
  const east: Box = [7, 0, -100, 33, 12, 100], southWest: Box = [-33, 0, -100, -7, 12, -10], northWest: Box = [-33, 0, 10, -7, 12, 100]
  const grid = boxGrid([east, southWest, northWest])
  const ear = [3, 1.6, -30] as const
  assert.equal(bounces(grid, street, ...ear, 0, 0.6, -50), 3, 'a car down the street: both facades')
  // A car up the street, past the mouth: the west bounce would strike at z ≈ 5, where there is no wall.
  const strike = -30 + (30 - -30) * ((-7 - 3) / (-14 - 3))
  assert.ok(strike > -10 + 1 && strike < 10 - 1, `the west bounce point is in the mouth: z ${strike}`)
  assert.equal(bounces(grid, street, ...ear, 0, 0.6, 30), 2, 'the east facade alone')
  // The same from the other end: the ear and the car swapped strike the same points.
  assert.equal(bounces(grid, street, 0, 0.6, 30, ...ear), 2)
  // Something standing in the street between the ear and the east bounce point: that bounce is lost, the west one is not.
  const eastStrike = -30 + (-50 - -30) * ((7 - 3) / (14 - 3))
  const kiosk: Box = [5, 0, eastStrike - 0.2, 6.6, 4, eastStrike + 2.2]
  assert.equal(bounces(boxGrid([east, southWest, northWest, kiosk]), street, ...ear, 0, 0.6, -50), 1)
  // A wall too low to be indexed throws nothing back (it is in no sound's way either).
  assert.equal(bounces(boxGrid([[7, 0, -100, 33, SHADOW.low - 0.5, 100], southWest, northWest]), street, ...ear, 0, 0.6, -50), 1)
  // No canyon, no room, a car in another street, a place that is not a number: nothing.
  assert.equal(bounces(grid, { ...street, kind: 'crossing' }, ...ear, 0, 0.6, -50), 0)
  assert.equal(bounces(grid, undefined, ...ear, 0, 0.6, -50), 0)
  assert.equal(bounces(grid, street, ...ear, 40, 0.6, -50), 0)
  assert.equal(bounces(grid, street, ...ear, Number.NaN, 0.6, -50), 0)
  assert.equal(bounces(grid, street, 3, Number.NaN, -30, 0, 0.6, -50), 0)
  assert.ok(BOUNCE.clear > 0 && BOUNCE.clear < 1 && BOUNCE.behind > 0 && BOUNCE.behind < 2)
})

test('bounces on the real city: both lot lines answer a car beside you on your street, the cross street\'s mouths do not, and no other street\'s car is answered', () => {
  const boxes = generateCity(1337)
  const grid = boxGrid(boxes)
  const street = CITY.pitch * 8, ex = street + CITY.lane, ez = CITY.pitch * 8.5
  const room = roomAt(boxes, ex, ez)
  assert.equal(room.kind, 'canyon')
  assert.ok(room.x1 - room.x0 < room.z1 - room.z0, 'the street runs along z')
  // Along the block the ear stands in, every car on the roadway has both echoes.
  for (let z = CITY.pitch * 8 + 9; z <= CITY.pitch * 9 - 9; z += 1) assert.equal(bounces(grid, room, ex, 1.6, ez, street - 2, VOICE.height, z), 3, `beside the block at z ${z}`)
  // Further up the street the bounce points move along the facades and out into the crossing's mouths: somewhere
  // there, one echo and then the other is lost, and beyond the next block's lots they are back.
  const seen = new Set<number>()
  for (let z = CITY.pitch * 9; z <= CITY.pitch * 10.5; z += 0.5) seen.add(bounces(grid, room, ex, 1.6, ez, street - 2, VOICE.height, z))
  assert.ok(seen.has(3) && (seen.has(0) || seen.has(1) || seen.has(2)), `past the crossing: ${[...seen].join(', ')}`)
  // A car one street over is in another canyon.
  assert.equal(bounces(grid, room, ex, 1.6, ez, street + CITY.pitch, VOICE.height, ez), 0)
})

test('acoustics.ts imports only city.ts and degrees.ts (the causal order)', () => {
  const src = readFileSync(new URL('./acoustics.ts', import.meta.url), 'utf8')
  const imports = [...src.matchAll(/^import .* from '([^']+)'/gm)].map((m) => m[1])
  assert.deepEqual(imports.sort(), ['../01_Initialize_World/city.ts', '../02_Define_The_Rules/degrees.ts'])
})

// ---------------------------------------------------------------------------------------------------
// Wiring (engine.ts is not Node-testable: its text is pinned)

test('wiring: the engine finds the listener\'s and the speaker\'s rooms per 2 m cell, in the city and in a generated region; the soundscape\'s wall table is this one and its convolver is feature-detected', () => {
  const engine = readFileSync(new URL('./engine.ts', import.meta.url), 'utf8')
  const listen = engine.slice(engine.indexOf('  private listen('), engine.indexOf('  private wallsTo('))
  assert.match(listen, /f\.room = Number\.isNaN\(cell\) \? undefined : this\.roomOf\(cam\.position\.x, cam\.position\.z\)/)
  assert.match(listen, /if \(cell !== this\.listenerCell\) \{/, 'only when the cell changes')
  assert.match(listen, /sp\.room = Number\.isNaN\(speakerCell\) \? undefined : this\.roomOf\(speaking!\.x, speaking!\.z\)/)
  assert.match(engine, /const cellOf = \(x: number, z: number\): number => \(Number\.isFinite\(x \+ z\) \? Math\.floor\(x \/ 2\) \* 1e6 \+ Math\.floor\(z \/ 2\) : Number\.NaN\)/, '2 m cells')
  assert.match(listen, /const cell = cellOf\(cam\.position\.x, cam\.position\.z\)/)
  const roomOf = engine.slice(engine.indexOf('  private roomOf('), engine.indexOf('  /** One more player\'s frame'))
  assert.match(roomOf, /if \(!this\.places\) return roomAt\(this\.world\.boxes, x, z\)\n    return this\.streets \? roomIn\(this\.shadows, x, z\) : undefined/, 'a surveyed region has no buildings on the page: no room there')
  assert.ok(listen.indexOf('f.room =') < listen.indexOf('this.audio.update(f)'), 'before the frame goes to the soundscape')
  const audio = readFileSync(new URL('./audio.ts', import.meta.url), 'utf8')
  assert.match(audio, /export function muffle\(walls: number\): \{ cutoff: number; gain: number \} \{\n  return transmissionLoss\(walls, 'masonry'\)\n\}/)
  assert.match(audio, /if \(grade\.tail > 0 && typeof ctx\.createConvolver === 'function'\) \{/, 'the dry graph where there is no convolver, or no work to spare for one')
  assert.match(audio, /typeof ctx\.createMediaStreamSource !== 'function'/, 'no peer source where there is none')
  assert.match(audio, /const away = Math\.hypot\(sp\.x - L\.x, sp\.z - L\.z\)\n      const m = throughGlass\(eavesdrop\(away, walls, f\.room, sp\.room\), interior, away\)/, 'speech follows through eavesdrop, and through the glass of a car')
  // The impulse is rendered at the context's own rate: a convolver refuses a buffer at any other (audio.test.ts's
  // stand-in refuses it too), and this line once read SYNTH_RATE, which silenced the city in every real browser.
  assert.match(audio, /const rate = ctx\.sampleRate\n        buffer = ctx\.createBuffer\(ears \? 2 : 1, impulseLength\(rt60, rate\), rate\)\n        if \(ears\) renderEarsImpulse\(rt60, rate, ears, \[buffer\.getChannelData\(0\), buffer\.getChannelData\(1\)\]\)\n        else renderImpulse\(rt60, rate, REVERB\.seed, buffer\.getChannelData\(0\)\)/)
  assert.doesNotMatch(audio, /impulseLength\(rt60, SYNTH_RATE\)/)
  // A car's shadow: every building there is, indexed once, asked of every car in earshot but the driven one.
  assert.match(engine, /this\.talkBoxes = p\.talkBoxes\n    this\.shadows = boxGrid\(p\.soundBoxes\)\n/)
  assert.match(engine, /soundBoxes: streets && layout && hollow \? \[\.\.\.regionBoxes\(hollow\.pack, layout\), \.\.\.world\.boxes\] : world\.boxes,/, 'all of a generated region\'s buildings, not only those of the window the crowd walks')
  assert.match(engine, /const EARSHOT = VOICE\.maxDistance \* VOICE\.release\n/)
  const sound = engine.slice(engine.indexOf('  private soundFrame('), engine.indexOf('  private listen('))
  assert.match(sound, /c\.shade = i === driving \|\| !\(dx \* dx \+ dz \* dz <= EARSHOT \* EARSHOT\) \? 0 : shadowOf\(this\.shadows, ex, ey, ez, c\.x, VOICE\.height, c\.z\)/)
  assert.match(sound, /const ex = cam\.position\.x, ey = cam\.position\.y, ez = cam\.position\.z\n/, 'from this head: each player of a split screen has their own')
  // A street's echoes: asked once the head's room is known, of the cars in earshot, for each player's own head.
  const bounced = engine.slice(engine.indexOf('  private bounced('), engine.indexOf('  /** Walls of the physics realm'))
  assert.match(bounced, /c\.bounce = !canyon \|\| !\(dx \* dx \+ dz \* dz <= EARSHOT \* EARSHOT\) \? 0 : bounces\(this\.shadows, room, ex, ey, ez, c\.x, VOICE\.height, c\.z\)/)
  assert.match(bounced, /const room = f\.room, canyon = room !== undefined && room\.kind === 'canyon'/)
  assert.ok(listen.indexOf('f.room =') < listen.indexOf('this.bounced(f, cam)') && listen.indexOf('this.bounced(f, cam)') < listen.indexOf('this.audio.update(f)'), 'after the room, before the soundscape')
  const forOther = engine.slice(engine.indexOf('  private listenFor('), engine.indexOf('  private bounced('))
  assert.ok(forOther.indexOf('f.room =') < forOther.indexOf('this.bounced(f, cam)') && forOther.indexOf('this.bounced(f, cam)') < forOther.indexOf('v.audio.update(f)'))
  // Nothing of this crosses to the worker: the protocol and the realm name no room, no caption, no peer.
  for (const file of ['./simProtocol.ts', './simCore.ts', './physics.worker.ts']) {
    const text = readFileSync(new URL(file, import.meta.url), 'utf8')
    assert.doesNotMatch(text, /acoustics|captions\.ts|roomAt|attachPeer|MediaStream/, file)
  }
})
