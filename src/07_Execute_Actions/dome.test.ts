// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It holds the maths of the way from a sound to a head to what is known of the real one: the
 * air takes from a sound what the standard's own table says it takes, within three decibels; the pavement gives a sound
 * from above back as late as the longer way is long, and one from the pavement itself not at all; a thing passing
 * overhead changes its pitch only by how fast it comes nearer; the room's two ears are as alike as a real head's are in
 * a sound field from everywhere, band by band, and each as loud as one ear was before; and a headset tilted any way at
 * all gives the two directions three.js gives. And nothing here ever hands the mixer a number that is none.
 * What breaks if it is removed? A plane that sounds an arm's length away, a room inside the head, or a view that rolls
 * while its sound does not would only be found by somebody listening for it.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Euler, Quaternion, Vector3 } from 'three'
import { dopplerFactor, listenerBasis } from './audio.ts'
import { Company, DOME, LAP_SECONDS, aboveGain, airCut, dopplerRatio, earsParts, groundLate, groundShare, headTurn, heightOf, lapAt, renderEars, sideOf, twoEars } from './dome.ts'

const near = (a: number, b: number, tol: number, msg?: string) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ''} ${a} ≉ ${b} (±${tol})`)
const BAD = [Number.NaN, Infinity, -Infinity]

/** What air at 20 °C and 70 % humidity takes from a tone, dB a metre: ISO 9613-1's formula. */
function absorption(f: number): number {
  const T = 293.15, h = 70 * 10 ** (-6.8346 * (273.16 / T) ** 1.261 + 4.6151)
  const o = 24 + 4.04e4 * h * (0.02 + h) / (0.391 + h), n = 9 + 280 * h
  return 8.686 * f * f * (1.84e-11 + 0.01275 * Math.exp(-2239.1 / T) / (o + (f * f) / o) + 0.1068 * Math.exp(-3352 / T) / (n + (f * f) / n))
}

test('air: a far sound loses its highs as the standard says it does, a near one keeps them', () => {
  // The formula above is the standard's: its own table for this weather, dB a kilometre, octave by octave.
  const table = [[125, 0.3], [250, 1.1], [500, 2.8], [1000, 5], [2000, 9], [4000, 22.9], [8000, 76.6]]
  for (const [f, db] of table) near(absorption(f) * 1000, db, Math.max(0.1, db * 0.03), `${f} Hz`)
  for (let d = 20; d <= 800; d *= 1.17) {
    const cut = airCut(d)
    for (let f = 125; f <= 4000; f *= 2 ** (1 / 3)) {
      const lost = 10 * Math.log10(1 + (f / cut) ** 4), real = absorption(f) * d
      assert.ok(Math.abs(lost - real) < 3, `at ${d.toFixed(0)} m ${f.toFixed(0)} Hz loses ${lost.toFixed(1)} dB, ${real.toFixed(1)} in real air`)
    }
  }
  let last = Infinity
  for (let d = 0; d < 3000; d += 7) { assert.ok(airCut(d) <= last, 'farther never sounds nearer'); last = airCut(d) }
  assert.equal(airCut(3), DOME.air.open)
  for (const v of [...BAD, 0, -5]) assert.ok(airCut(v) >= 0 && airCut(v) <= DOME.air.open, `${v}`)
})

test('the ground: a sound from above is heard again off the pavement as late as the way is longer, one on the pavement is not', () => {
  // Straight overhead the sound goes down past the ear and up to it again.
  near(groundLate(0, 40, 1.7), (2 * 1.7) / DOME.sound, 1e-9, 'overhead')
  // Beside it: worked out here from the source's image under the street.
  near(groundLate(30, 40, 1.7), (Math.hypot(30, 41.7) - Math.hypot(30, 38.3)) / DOME.sound, 1e-12, 'aslant')
  assert.equal(groundLate(30, 0, 1.7), 0)
  assert.equal(groundLate(30, 40, 0), 0)
  // The lower it stands the closer the two come: the comb a plane draws opens out as it goes.
  let last = 1
  for (let plan = 0; plan < 4000; plan += 50) { const late = groundLate(plan, 400, 1.7); assert.ok(late <= last && late >= 0); last = late }
  assert.ok(groundLate(0, 400, 200) <= DOME.groundMost, 'no longer than the delay line there is')
  assert.equal(groundShare(1.7), DOME.ground)
  assert.ok(groundShare(8) > 0 && groundShare(8) < DOME.ground)
  assert.equal(groundShare(40), 0, 'from a roof the street is no mirror')
  for (const v of BAD) {
    for (const late of [groundLate(v, 40, 1.7), groundLate(30, v, 1.7), groundLate(30, 40, v)]) assert.ok(late >= 0 && late <= DOME.groundMost)
    assert.ok(groundShare(v) >= 0 && groundShare(v) <= DOME.ground, `${v}`)
  }
})

test('height: nothing extra at the horizon and under it, all of the band overhead', () => {
  assert.equal(heightOf(0, 9, 0), 1)
  assert.equal(heightOf(12, 0, -5), 0)
  near(heightOf(3, 4, 0), 0.8, 1e-12)
  assert.equal(heightOf(0, 0, 0), 0)
  assert.equal(aboveGain(1), DOME.above.most)
  assert.equal(aboveGain(0), 0)
  assert.equal(aboveGain(-1), 0)
  let last = 0
  for (let h = 0; h <= 1; h += 0.05) { assert.ok(aboveGain(h) >= last && aboveGain(h) <= DOME.above.most); last = aboveGain(h) }
  for (const v of BAD) { assert.ok(Number.isFinite(heightOf(v, 1, 0))); assert.ok(Number.isFinite(aboveGain(v))) }
})

test('pitch: what comes nearer sounds higher and what passes overhead does neither at the top of its way', () => {
  // On the street it is the ear the cars have.
  for (const [dx, dz, vx, vz, lx, lz] of [[40, 3, -20, 0, 0, 0], [-15, 60, 4, 9, 2, -7], [0, 25, 0, 30, 0, 12]]) {
    near(dopplerRatio(dx, 0, dz, vx, 0, vz, lx, lz), dopplerFactor(dx, dz, vx, vz, 0, 0, lx, lz), 1e-9, 'as a car')
  }
  near(dopplerRatio(0, 9, 100, 0, 0, -12), DOME.sound / (DOME.sound - 12 * 100 / Math.hypot(9, 100)), 1e-9, 'a train coming')
  near(dopplerRatio(0, 400, 0, 60, 0, 0), 1, 1e-12, 'a plane straight overhead')
  // The same plane, as fast and as far off along the ground, on the street would swoop; up there the pitch slides.
  const up = dopplerRatio(200, 400, 0, -60, 0, 0), flat = dopplerRatio(200, 0, 0, -60, 0, 0)
  assert.ok(up > 1 && up - 1 < 0.5 * (flat - 1), `${up} beside ${flat}`)
  assert.ok(dopplerRatio(10, 0, 0, -340, 0, 0) <= 1.25 && dopplerRatio(10, 0, 0, 1e6, 0, 0) >= 0.8)
  assert.equal(dopplerRatio(0, 0, 0, 5, 5, 5), 1)
  for (const v of BAD) for (let k = 0; k < 8; k++) {
    const a = [10, 20, 30, 1, 2, 3, 4, 5]
    a[k] = v
    const r = dopplerRatio(a[0], a[1], a[2], a[3], a[4], a[5], a[6], a[7])
    assert.ok(r >= 0.8 && r <= 1.25, `${v} at ${k}: ${r}`)
  }
})

/** How alike two signals are between two frequencies: the real part of their cross-spectrum over their powers, a transform of 1,024 at a time. */
function likeness(a: Float32Array, b: Float32Array, rate: number, from: number, to: number): number {
  const N = 1024, lo = Math.max(1, Math.round((from * N) / rate)), hi = Math.max(lo, Math.round((to * N) / rate))
  let aa = 0, bb = 0, ab = 0
  for (let at = 0; at + N <= a.length; at += N) for (let k = lo; k <= hi; k++) {
    let ar = 0, ai = 0, br = 0, bi = 0
    const c = Math.cos((2 * Math.PI * k) / N), s = Math.sin((2 * Math.PI * k) / N)
    let wr = 1, wi = 0
    for (let i = 0; i < N; i++) {
      const h = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N), x = a[at + i] * h, y = b[at + i] * h
      ar += x * wr; ai += x * wi; br += y * wr; bi += y * wi
      const next = wr * c - wi * s
      wi = wr * s + wi * c
      wr = next
    }
    aa += ar * ar + ai * ai; bb += br * br + bi * bi; ab += ar * br + ai * bi
  }
  return ab / Math.sqrt(aa * bb)
}

test("two ears: as alike as a head's are in a sound field from everywhere, band by band, and each as loud as one was", () => {
  assert.equal(twoEars(0), 1)
  near(twoEars(-300), twoEars(300), 1e-12, 'both sides of nothing')
  // Where the ears have nothing in common first, the browser's own head has it, and past it they never do again.
  let zero = 0
  for (let f = 100; f < 2000 && zero === 0; f++) if (twoEars(f) <= 0) zero = f
  near(zero, 500, 15, 'the first crossing')
  for (let f = 1200; f < 20000; f += 50) assert.ok(Math.abs(twoEars(f)) < 0.05, `${f} Hz: ${twoEars(f)}`)
  const rate = 48000, n = 3 * rate, l = new Float32Array(n), r = new Float32Array(n)
  renderEars(l, r, rate, 7)
  let pl = 0, pr = 0
  for (let i = 0; i < n; i++) { pl += l[i] ** 2; pr += r[i] ** 2 }
  near(pl / n, 1, 0.03, "the left ear's power")
  near(pr / n, 1, 0.03, "the right ear's power")
  for (const [from, to] of [[70, 130], [220, 280], [470, 530], [900, 1100], [3000, 3300]]) {
    let want = 0, k = 0
    for (let f = from; f <= to; f += 10) { want += twoEars(f); k++ }
    near(likeness(l, r, rate, from, to), want / k, 0.12, `${from} to ${to} Hz:`)
  }
})

test("two ears: the noise is the same every time, and the same a stretch at a time as all at once", () => {
  for (const n of [0, 1, 700, DOME.stretch, 9001]) {
    const l = new Float32Array(n).fill(9), r = new Float32Array(n).fill(9), a = new Float32Array(n), b = new Float32Array(n)
    renderEars(l, r, 44100, 3)
    let steps = 0
    for (const parts = earsParts(a, b, 44100, 3); !parts.next().done;) steps++
    assert.deepEqual(l, a); assert.deepEqual(r, b)
    assert.ok(l.every((v) => Number.isFinite(v) && Math.abs(v) < 8))
    if (n > 1) assert.notDeepEqual(l, r)
    if (n > DOME.stretch) assert.ok(steps > 6, 'whoever has little time can stop between the stretches')
  }
  const other = new Float32Array(700), l = new Float32Array(700), r = new Float32Array(700)
  renderEars(l, r, 44100, 3); renderEars(other, r, 44100, 4)
  assert.notDeepEqual(l, other)
  for (const rate of [0, -1, ...BAD]) {
    renderEars(l.fill(5), r.fill(5), rate, 1)
    assert.ok(l.every((v) => v === 0) && r.every((v) => v === 0), `silence at a rate of ${rate}`)
  }
  renderEars(l, r, 48000, Number.NaN)
  assert.ok(l.every(Number.isFinite))
})

test("a head's turn: a camera's is what it always was, and a headset's tilt is three.js's", () => {
  const turn = new Float32Array(6), flat = new Float32Array(6)
  const q = new Quaternion(), e = new Euler(), ahead = new Vector3(), crown = new Vector3()
  for (let i = 0; i < 300; i++) {
    const yaw = ((i * 0.37) % (2 * Math.PI)) - Math.PI, pitch = ((i * 0.13) % 3) - 1.5
    assert.ok(headTurn(q.setFromEuler(e.set(pitch, yaw, 0, 'YXZ')).toArray(), turn))
    listenerBasis(yaw, pitch, flat)
    for (let k = 0; k < 6; k++) near(turn[k], flat[k], 1e-6, 'a camera')
    const roll = ((i * 0.71) % 6) - 3
    // Any length will do: a pose that has been through a wire is rarely quite one long.
    q.setFromEuler(e.set(pitch, yaw, roll, 'YXZ'))
    assert.ok(headTurn(q.toArray().map((v) => v * 1.7), turn))
    ahead.set(0, 0, -1).applyQuaternion(q); crown.set(0, 1, 0).applyQuaternion(q)
    ;[ahead.x, ahead.y, ahead.z, crown.x, crown.y, crown.z].forEach((v, k) => near(turn[k], v, 1e-6, 'a headset'))
    near(turn[0] * turn[3] + turn[1] * turn[4] + turn[2] * turn[5], 0, 1e-6, 'the two stand square')
  }
  // Looking straight down there is still a way the crown points.
  headTurn(q.setFromEuler(e.set(-Math.PI / 2, 0, 0, 'YXZ')).toArray(), turn)
  ;[0, -1, 0, 0, 0, -1].forEach((v, k) => near(turn[k], v, 1e-6, 'straight down'))
  const before = [...turn]
  for (const none of [[0, 0, 0, 0], [Number.NaN, 0, 0, 1], [0, Infinity, 0, 1], []]) assert.equal(headTurn(none, turn), false)
  assert.deepEqual([...turn], before, 'a pose that is none leaves the last one')
})

test('company under a headset: a step ahead at the height of the ears, put where it is while the head looks about, and round again after a head that has turned away', () => {
  const friend = new Company(), out: { x: number; y?: number; z: number } = { x: 0, z: 0 }, ear = { x: 100, y: 1.62, z: 50 }
  const { ahead, slack, lost } = DOME.company, step = 1 / 90, deg = Math.PI / 180
  const q = (yaw: number, pitch = 0, roll = 0) => new Quaternion().setFromEuler(new Euler(pitch * deg, yaw * deg, roll * deg, 'YXZ')).toArray()
  let t = 5
  /** How far the voice is to the left of dead ahead of a head turned `yaw`, degrees, after `s` seconds of holding it there. */
  const hold = (yaw: number, s: number, frame = Number.NaN, pitch = 0): number => {
    for (let i = 0; i < Math.max(1, Math.round(s / step)); i++) { t += step; assert.ok(friend.place(ear, q(yaw, pitch, 20), frame * deg, t, out)) }
    near(Math.hypot(out.x - ear.x, out.z - ear.z), ahead, 1e-9); assert.equal(out.y, ear.y)
    const off = Math.atan2(-(out.x - ear.x), -(out.z - ear.z)) / deg - yaw
    return off - 360 * Math.round(off / 360)
  }
  near(hold(30, 0), 0, 1e-6, 'it begins in front, wherever that is')
  // Looking about: it stands still in the world, so it is heard to one side and then the other.
  for (const yaw of [35, 41, 30, 22, 19, 30]) near(hold(yaw, 0.4), 30 - yaw, 1e-6, `${yaw} degrees`)
  // It moves as the wearer steps.
  ear.x += 3; ear.z -= 2
  near(hold(30, 0), 0, 1e-6)
  // Turned away by a right angle: it sets off at once, is most of the way round within a second, never past the front, and settles beside it.
  let before = hold(120, 0)
  assert.ok(before > -90 && before < -80, `${before}`)
  for (let i = 0; i < 25; i++) { const off = hold(120, 0.1); assert.ok(off >= before && off <= 0, `${off} after ${before}`); before = off; if (i === 9) assert.ok(off > -30, `a second on: ${off}`) }
  assert.ok(before < -slack[0] + 0.5 && before > -slack[0] - 6, `at rest: ${before}`)
  // The short way round, across the back.
  hold(-170, 6); before = hold(150, 0)
  assert.ok(before > 0 && before < 41 + slack[0], `${before}`)
  // In a car it goes with the car: a corner is no turning of the head, and it takes no time.
  const seat = hold(150, 3, 150)
  for (let k = 1; k <= 45; k++) near(hold(150 + 2 * k, 0, 150 + 2 * k), seat, 0.4, 'in the bend')
  near(hold(240, 0), seat, 0.4, 'and stays as the door opens')
  // Feet and sky are no direction: nothing swings round the wearer who looks there.
  const down = hold(240, 0.1)
  near(hold(60, 1, Number.NaN, -88) + 180 * Math.sign(down - hold(60, 0, Number.NaN, -88)), down, 1e-6)
  // Unheard for a while, it begins in front again.
  t += lost
  near(hold(-75, 0), 0, 1e-6)
  t -= 100
  near(hold(20, 0), 0, 1e-6, 'and after a clock that ran back')
  // Ears that are nowhere are no reason to go anywhere; a turn that is none leaves it standing.
  const was = { ...out }
  for (const v of BAD) assert.equal(friend.place({ x: v, y: 1, z: 1 }, q(0), Number.NaN, t, out), false)
  assert.deepEqual(out, was)
  assert.ok(friend.place(ear, [0, 0, 0, 0], Number.NaN, t + step, out)); assert.deepEqual(out, was)
  assert.ok(new Company().place(ear, [Number.NaN, 0, 0, 1], Number.NaN, 0, out) && Number.isFinite(out.x + out.z), 'nor does the first of all')
})

test('the flight that shows what the sound can do: ahead, once round by the right, and over the head to behind it, at one distance and without a jump', () => {
  const { far, up, still, round, over, edge } = DOME.lap, at = { x: 0, y: 0, z: 0 }, was = { x: 0, y: 0, z: 0 }
  assert.equal(LAP_SECONDS, 2 * still + round + over)
  const sides: string[] = []
  let heard = 0
  for (let i = 0; i <= LAP_SECONDS * 100; i++) {
    const h = lapAt(i / 100, at)
    near(Math.hypot(at.x, at.y, at.z), far, 1e-9, 'as far all the way')
    if (i > 0) {
      assert.ok(Math.hypot(at.x - was.x, at.y - was.y, at.z - was.z) < 0.025, `no jump at ${i / 100} s`)
      assert.ok(Math.abs(h - heard) < 0.03, `nor in how loud it is, at ${i / 100} s`)
    }
    heard = h
    Object.assign(was, at)
    const side = sideOf(at.x, at.y, at.z)
    if (side !== sides.at(-1)) sides.push(side)
    if (i / 100 >= edge && i / 100 <= LAP_SECONDS - edge) assert.equal(h, 1)
  }
  assert.deepEqual(sides, ['ahead', 'right', 'behind', 'left', 'ahead', 'over', 'behind'])
  // On its way round it keeps a little over the ears; at the top it is straight overhead.
  lapAt(still + round / 2, at)
  near(at.y, up, 1e-9); near(at.x, 0, 1e-9); assert.ok(at.z > 0)
  lapAt(still + round + over / 2, at)
  near(at.y, far, 1e-9); near(at.z, 0, 1e-9)
  // Before it, after it, and at a time that is none, nothing is heard.
  for (const t of [-1, 0, LAP_SECONDS, LAP_SECONDS + 5, ...BAD]) { assert.equal(lapAt(t, at), 0, `${t}`); assert.ok(Number.isFinite(at.x + at.y + at.z)) }
})

test('where a sound stands, in a word', () => {
  assert.deepEqual([[0, 0, -1], [1, 0, 0], [0, 0, 1], [-1, 0, 0], [0, 1, 0], [0.5, 0.8, 0.5], [0.8, 0.5, 0.1], [0, -1, 0.1]].map(([x, y, z]) => sideOf(x, y, z)),
    ['ahead', 'right', 'behind', 'left', 'over', 'over', 'right', 'behind'])
})
