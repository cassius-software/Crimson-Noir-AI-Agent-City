// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the evidence for the city cover (cityCover.ts): the floor falls to a lower reading at
 * once and rises at COVER.rise dB a second, never over the reading; a reading whose mean or peak stands COVER.rmsOver
 * or COVER.peakOver over the floor is a sharp moment, and the cover holds COVER.holdMs after the last one; a null or
 * broken reading covers nothing and leaves the floor alone; a long gap starts the floor afresh; a steady bed of the
 * city, a slow swell and a held engine note never cover; and the city's real sharp sounds, as the meter read them at
 * the exit of main's soundscape in a desktop browser (an engine started and revved at the wheel, a parked car started on a quiet
 * street, a chime), cover from the first reading after their onset through the onset and 450 ms, and so do a ping, a
 * parked car's start and a cue as the page now reads them, in a phone loudspeaker's band (Soundscape.bandLevel); the
 * output's reported latency lengthens the hold, up to COVER.latencyMaxMs. It also shows that
 * `CoverStarts` gives a sentence the cover at its first start, across runs inside the utterance tap's hang that start
 * covered too; that a run starting clear inside it, or the tap's cap, clears it (the cut piece and every piece after);
 * and that a run too short to keep does not carry its cover to the next sentence.
 * What breaks if it is removed? A change to the floor or the thresholds could cover the whole street (a visitor's
 * every line taken only as a line to Sloane by name) or nothing (a chime cutting Sloane off again on Android), and no
 * test would say so.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CityCover, COVER, CoverStarts } from './cityCover.ts'
import { UTTERANCE } from './utterance.ts'

/** A seeded generator in [0, 1) (mulberry32): the same bed every run. */
function seeded(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Feeds readings every COVER.pollMs from `start` (ms); returns the time after the last. */
function feedAll(c: CityCover, start: number, levels: { rms: number; peak: number }[]): number {
  let t = start
  for (const l of levels) {
    c.feed(t, l)
    t += COVER.pollMs
  }
  return t
}

test('COVER: the tuning is frozen, finite and in the ranges the design note measured', () => {
  assert.ok(Object.isFrozen(COVER))
  for (const [k, v] of Object.entries(COVER)) assert.ok(Number.isFinite(v) && v > 0, k)
  assert.equal(COVER.pollMs, 50)
  assert.ok(COVER.holdMs >= 450 + COVER.pollMs, 'the hold reaches past onset + 450 ms from the first reading after it')
  assert.ok(COVER.holdMs <= 600, 'about half a second')
  assert.ok(COVER.gapMs > COVER.pollMs * 4)
})

test('the floor: the first reading sets it; it falls to a lower reading at once and rises at COVER.rise dB a second, never over the reading', () => {
  const c = new CityCover()
  assert.ok(Number.isNaN(c.floor) && Number.isNaN(c.peakFloor))
  c.feed(1000, { rms: -20, peak: -10 })
  assert.equal(c.floor, -20)
  assert.equal(c.peakFloor, -10)
  assert.equal(c.covered(1000), false, 'the first reading only sets the floor')
  c.feed(1050, { rms: -26, peak: -15 })
  assert.equal(c.floor, -26, 'down at once')
  assert.equal(c.peakFloor, -15)
  c.feed(1100, { rms: -26 + COVER.rmsOver - 1, peak: -15 + COVER.peakOver - 1 })
  assert.equal(c.covered(1100), false, 'under both thresholds')
  assert.ok(Math.abs(c.floor - (-26 + COVER.rise * 0.05)) < 1e-9, 'up by rise × dt')
  assert.ok(Math.abs(c.peakFloor - (-15 + COVER.rise * 0.05)) < 1e-9)
  c.feed(1150, { rms: c.floor + 0.01, peak: c.peakFloor + 0.01 })
  const f = c.floor
  c.feed(1200, { rms: f + 0.001, peak: c.peakFloor + 0.001 })
  assert.ok(c.floor <= f + 0.001 + 1e-9, 'never over the reading')
  assert.equal(c.covered(1200), false)
})

test('a sharp moment: the mean or the peak far enough over its floor; the cover holds COVER.holdMs after the last one', () => {
  for (const which of ['rms', 'peak'] as const) {
    const c = new CityCover()
    let t = feedAll(c, 0, Array.from({ length: 20 }, () => ({ rms: -20, peak: -10 })))
    const over = which === 'rms' ? COVER.rmsOver : COVER.peakOver
    c.feed(t, which === 'rms' ? { rms: -20 + over - 0.01, peak: -10 } : { rms: -20, peak: -10 + over - 0.01 })
    assert.equal(c.covered(t), false, `${which}: just under the threshold is not sharp`)
    t += COVER.pollMs
    feedAll(c, t, Array.from({ length: 10 }, () => ({ rms: -20, peak: -10 })))
    const c2 = new CityCover()
    t = feedAll(c2, 0, Array.from({ length: 20 }, () => ({ rms: -20, peak: -10 })))
    c2.feed(t, which === 'rms' ? { rms: -20 + over, peak: -10 } : { rms: -20, peak: -10 + over })
    assert.equal(c2.sharpAt, t, `${which}: at the threshold is sharp`)
    assert.equal(c2.covered(t), true)
    assert.equal(c2.covered(t + COVER.holdMs - 1), true)
    assert.equal(c2.covered(t + COVER.holdMs), false, 'the hold ends')
    // A second sharp moment inside the hold carries it on from there.
    const end = feedAll(c2, t + COVER.pollMs, [{ rms: -20, peak: -10 }, { rms: -20, peak: -10 }])
    c2.feed(end, { rms: -20, peak: -10 + COVER.peakOver + 1 })
    assert.equal(c2.covered(end + COVER.holdMs - 1), true)
  }
  assert.equal(new CityCover().covered(0), false, 'nothing covers before any reading')
  assert.equal(new CityCover().covered(Number.MAX_SAFE_INTEGER), false)
})

test('the output\'s latency lengthens the hold, up to COVER.latencyMaxMs (800 ms in all); anything else counts as none', () => {
  assert.ok(COVER.holdMs + COVER.latencyMaxMs <= 800, 'never held back for long')
  const sharpAt = (c: CityCover): number => {
    const t = feedAll(c, 0, Array.from({ length: 10 }, () => ({ rms: -20, peak: -10 })))
    c.feed(t, { rms: -20, peak: -10 + COVER.peakOver + 1 })
    return t
  }
  // A phone that reports 150 ms of output latency (the context's base and output latency): the hold runs 650 ms.
  const c = new CityCover()
  assert.equal(c.latencyMs, 0)
  assert.equal(c.holdMs, COVER.holdMs)
  c.latencyMs = 150
  const t = sharpAt(c)
  assert.equal(c.holdMs, COVER.holdMs + 150)
  assert.equal(c.covered(t + COVER.holdMs + 149), true, 'covered while the loudspeaker plays the sound that much later')
  assert.equal(c.covered(t + COVER.holdMs + 150), false)
  // A wireless speaker reporting a second: no more than the cap.
  c.latencyMs = 1_000
  assert.equal(c.latencyMs, COVER.latencyMaxMs)
  assert.equal(c.covered(t + COVER.holdMs + COVER.latencyMaxMs - 1), true)
  assert.equal(c.covered(t + COVER.holdMs + COVER.latencyMaxMs), false)
  // No answer, a broken one, or a negative one: none.
  for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, -40, '120', null, undefined]) {
    c.latencyMs = bad as never
    assert.equal(c.latencyMs, 0, String(bad))
    assert.equal(c.covered(t + COVER.holdMs), false)
  }
  // A reset forgets the floor and the cover, not the output's latency (the poll sets it at every reading).
  c.latencyMs = 80
  c.reset()
  assert.equal(c.latencyMs, 80)
})

test('a null or broken reading covers nothing and leaves the floor where it was; a long gap starts the floor afresh', () => {
  const c = new CityCover()
  const t = feedAll(c, 0, Array.from({ length: 10 }, () => ({ rms: -18, peak: -8 })))
  const floor = c.floor, peakFloor = c.peakFloor
  for (const bad of [null, undefined, 3, 'loud', {}, { rms: Number.NaN, peak: -1 }, { rms: -1, peak: Number.POSITIVE_INFINITY }, { rms: '-1', peak: 'x' }]) {
    c.feed(t, bad as never)
    assert.equal(c.floor, floor)
    assert.equal(c.peakFloor, peakFloor)
    assert.equal(c.covered(t), false)
  }
  c.feed(Number.NaN, { rms: 0, peak: 0 })
  assert.equal(c.covered(t), false, 'no clock, no reading')
  // The sound went off (null readings) for longer than gapMs: the next reading only sets the floor, however loud.
  for (let u = t; u < t + COVER.gapMs + 200; u += COVER.pollMs) c.feed(u, null)
  const back = t + COVER.gapMs + 200
  c.feed(back, { rms: -2, peak: 0 })
  assert.equal(c.covered(back), false, 'after a gap the first reading is the new floor, not a sharp moment')
  assert.equal(c.floor, -2)
  // A clock that went back starts afresh too.
  c.feed(back - 500, { rms: -30, peak: -20 })
  assert.equal(c.floor, -30)
  assert.equal(c.covered(back - 500), false)
  // A reset forgets the floor and the cover.
  c.feed(back - 450, { rms: -30, peak: -20 + COVER.peakOver + 2 })
  assert.equal(c.covered(back - 450), true)
  c.reset()
  assert.equal(c.covered(back - 450), false)
  assert.ok(Number.isNaN(c.floor) && Number.isNaN(c.peakFloor))
  assert.equal(c.sharpAt, Number.NEGATIVE_INFINITY)
})

test('a steady bed never covers: the busy street, the quiet street and the cabin with their own swing, a slow swell, a held engine note', () => {
  // The meter's spread on a steady stretch, measured (design note): within about ±2 dB of its middle on foot and at the wheel.
  const beds: [string, number, number][] = [['busy street', -15, -6], ['quiet street', -19, -10], ['cabin', -12, -4]]
  for (const [name, rms, peak] of beds) {
    const rnd = seeded(name.length * 7919)
    const c = new CityCover()
    const ten = Array.from({ length: (10 * 60_000) / COVER.pollMs }, () => ({ rms: rms + (rnd() * 4 - 2), peak: peak + (rnd() * 4 - 2) }))
    feedAll(c, 0, ten)
    assert.equal(c.sharpAt, Number.NEGATIVE_INFINITY, `${name}: ten minutes, no sharp moment`)
  }
  // A car passing: the street swells 10 dB over three seconds and falls back.
  const c = new CityCover()
  const swell = Array.from({ length: 200 }, (_, k) => {
    const s = 10 * Math.sin((Math.PI * Math.min(Math.max(k - 40, 0), 60)) / 60) ** 2
    return { rms: -18 + s, peak: -9 + s }
  })
  feedAll(c, 0, swell)
  assert.equal(c.sharpAt, Number.NEGATIVE_INFINITY, 'a swell is not sharp')
  // An engine note climbing at 12 dB a second and held there.
  const c2 = new CityCover()
  feedAll(c2, 0, Array.from({ length: 200 }, (_, k) => ({ rms: -20 + Math.min(12, (12 * k * COVER.pollMs) / 1000), peak: -11 + Math.min(12, (12 * k * COVER.pollMs) / 1000) })))
  assert.equal(c2.sharpAt, Number.NEGATIVE_INFINITY, 'a climb slower than the floor may follow, at the limit, is not sharp')
})

/**
 * Real readings of Soundscape.level() (main's soundscape on a scripted street in a desktop browser, design note: mic-city-cover),
 * every 50 ms as the page's timer took them: [ms from the sound's onset at the exit, rms dBFS, peak dBFS].
 */
const REAL: Record<string, [number, number, number][]> = {
  'an engine started and revved at the wheel, the street outside cut off': [[-1485, -13.9, -6.9], [-1435, -15.3, -7.1], [-1386, -13.6, -5.7], [-1325, -14.5, -6.3], [-1276, -15.3, -7.7], [-1229, -14.6, -6.3], [-1186, -15.9, -7.3], [-1133, -13.9, -5.4], [-1084, -13.9, -6.1], [-1035, -15.9, -6.2], [-985, -15.2, -5.6], [-924, -15.4, -5.1], [-875, -14.1, -6.9], [-829, -14.4, -6.1], [-785, -14.4, -5.9], [-736, -13.4, -4.4], [-683, -13.5, -4.3], [-634, -14.7, -6.4], [-585, -15.6, -5.5], [-524, -12.9, -4.8], [-474, -15.5, -5.8], [-431, -16.4, -7.9], [-376, -15.6, -7.4], [-335, -15.9, -8.1], [-286, -15, -5.7], [-234, -15.5, -6.8], [-164, -17.3, -3.7], [-123, -18.5, -10.1], [-77, -15.3, -7.5], [-25, -19.8, -9.2], [16, -12.3, -2.3], [65, -14.2, -5.2], [115, -16.5, -6.6], [164, -13.7, -3.7], [216, -12.2, -3.5], [274, -12.8, -4], [324, -11.6, -3.6], [367, -12.4, -4.1], [417, -12.6, -3.7], [466, -12.7, -3.9], [515, -13, -3.4], [565, -12.9, -3.1], [614, -13.1, -4.1], [675, -13, -3.3], [724, -13.3, -4.6], [768, -13.8, -4.3]],
  'a chime on the quiet street': [[-1493, -21.2, -11], [-1443, -19.9, -11.6], [-1397, -19.5, -12], [-1353, -21.6, -10.9], [-1304, -20.3, -12], [-1255, -20.9, -11.8], [-1203, -21.2, -10.7], [-1153, -21.2, -13.3], [-1092, -21.5, -12.3], [-1043, -21.6, -12.2], [-996, -22.3, -14.6], [-953, -20.5, -10.8], [-904, -22.1, -12.3], [-854, -20.8, -10.4], [-805, -21, -11.4], [-753, -20.5, -10.4], [-695, -20.3, -11.4], [-642, -20.8, -11.9], [-599, -20.3, -12.6], [-552, -21.4, -12.4], [-503, -22.4, -13.8], [-454, -20.7, -11.6], [-404, -21.7, -12.9], [-355, -22.3, -13.1], [-294, -22.7, -12.9], [-245, -21.7, -11.9], [-198, -21.1, -10.3], [-155, -22, -11.9], [-102, -22.4, -13.2], [-53, -22.8, -14.8], [-4, -22.7, -13.2], [46, -10.6, -4], [106, -24.9, -15.1], [156, -10.7, -5.8], [202, -11.6, -6.8], [246, -17.2, -8.8], [295, -29.1, -20.1], [347, -26.8, -17.3], [397, -25.8, -16.9], [446, -25.1, -16.4], [507, -23.1, -13.3], [556, -23.3, -14.4], [603, -21.5, -11.8], [646, -22.9, -13.5], [696, -22.8, -13.8], [745, -21.7, -13.6], [797, -23.9, -14.4]],
  'a parked car started and revved on the quiet street': [[-1479, -19.1, -10.7], [-1430, -18.3, -9.5], [-1380, -18.5, -10.7], [-1331, -20.4, -11], [-1270, -19.4, -10.3], [-1227, -20.4, -10.5], [-1180, -16.7, -8.9], [-1131, -18.4, -9.5], [-1079, -18.9, -9.4], [-1029, -18.7, -10.2], [-980, -18.6, -11.2], [-919, -20.8, -12.3], [-870, -23.1, -11.8], [-826, -20.6, -10.5], [-780, -18.7, -10.3], [-730, -18.5, -9.1], [-681, -18, -10.7], [-629, -17.8, -9.5], [-579, -13.1, -4], [-518, -14, -5.5], [-475, -14.5, -6.3], [-423, -14.7, -6], [-379, -15.5, -6.4], [-330, -16.8, -6.2], [-280, -18.5, -8.4], [-228, -20, -10.5], [-179, -19.9, -13], [-121, -21.9, -13.5], [-69, -21.6, -13], [-28, -21.6, -11.7], [21, -13.3, -2.6], [71, -15.9, -6.1], [120, -24.9, -15.8], [169, -18, -9], [222, -15.9, -7.9], [280, -17.3, -7.8], [329, -17.2, -9], [373, -18, -8.9], [419, -16.8, -8], [471, -16.7, -8.3], [521, -17.7, -7.8], [570, -17.4, -7.7], [619, -16.8, -8], [680, -17.8, -8.3], [730, -17.1, -8.9], [773, -15.5, -8.4]],
}

test('a real rev, a real start and a real chime cover from the first reading after the onset through the onset and 450 ms', () => {
  const ONSET = 60_000
  for (const [name, rows] of Object.entries(REAL)) {
    const c = new CityCover()
    const first = rows.find(([ms]) => ms > 0)![0]
    for (const [ms, rms, peak] of rows) {
      c.feed(ONSET + ms, { rms, peak })
      if (ms < 0) continue
      for (let u = ONSET + ms; u < ONSET + ms + COVER.pollMs && u <= ONSET + 450; u++) assert.equal(c.covered(u), true, `${name}: covered at onset + ${u - ONSET} ms`)
    }
    assert.ok(first <= COVER.pollMs, `${name}: the first reading after the onset comes within one poll (${first} ms)`)
    assert.equal(c.sharpAt >= ONSET + first, true)
    for (let u = ONSET + first; u <= ONSET + 450; u += 5) assert.equal(c.covered(u), true, `${name}: held at onset + ${u - ONSET} ms`)
    // Before the onset the same street did not cover (only the parked car's door and first turn came earlier).
    const before = new CityCover()
    for (const [ms, rms, peak] of rows) if (ms < -700) before.feed(ONSET + ms, { rms, peak })
    assert.equal(before.sharpAt, Number.NEGATIVE_INFINITY, `${name}: the second before is a bed`)
  }
})

/**
 * Real readings of Soundscape.bandLevel() (bandLevelOf over each 2,048-sample window at the page's own reading times, on
 * the review's recordings of main's soundscape in a desktop Chromium, recS1 and recS2; design note: mic-city-cover):
 * [ms from the sound's onset in the band a phone's loudspeaker plays, rms dBFS, peak dBFS]. The page's whole-band
 * readings (level()) of the same moments made no sharp moment after any of the three onsets: the quiet street's lifted
 * lows filled them.
 */
const REAL_BAND: Record<string, [number, number, number][]> = {
  'a ping on the quiet street': [[-1470, -29.6, -20.1], [-1417, -29.3, -20.2], [-1371, -30.3, -20.8], [-1327, -30.6, -19.4], [-1278, -30.3, -19.6], [-1229, -30.2, -20.7], [-1179, -30.1, -19.4], [-1127, -30.1, -20.2], [-1069, -29.6, -18.9], [-1023, -29.4, -19.4], [-968, -30.2, -21.2], [-930, -29.4, -20], [-878, -29.7, -18.3], [-828, -30.5, -20.2], [-779, -29.5, -19.6], [-730, -30.2, -19.7], [-669, -30.2, -21.6], [-619, -30.1, -21.5], [-570, -29, -20.1], [-529, -28.9, -20.2], [-480, -30.1, -19.6], [-428, -29.5, -18.6], [-378, -28.3, -18.6], [-329, -28.3, -18.2], [-268, -27.8, -17.7], [-219, -29.9, -19.4], [-178, -29.3, -19.8], [-129, -29.7, -20.2], [-79, -28.3, -18.9], [-30, -28.8, -20], [22, -17.9, -9.5], [72, -21.3, -13.4], [132, -32, -22.5], [182, -24.4, -16.5], [231, -25, -16.5], [272, -25.1, -17.2], [321, -29.3, -19.1], [370, -30.6, -20.2], [423, -32.3, -21.4], [472, -29.8, -21.1], [530, -29.1, -18.8], [579, -31, -18.4], [626, -31.7, -22.6], [672, -30, -20.8], [722, -30.5, -21.2], [771, -29.7, -20.2]],
  'a parked car started on the quiet street': [[-1459, -27.5, -17.1], [-1407, -28.4, -17.7], [-1349, -27.8, -19.4], [-1299, -28.8, -18.4], [-1259, -29.1, -19], [-1209, -29, -19.1], [-1157, -28.8, -20], [-1108, -27.6, -17.8], [-1059, -27.4, -16.8], [-1009, -27.9, -17], [-948, -28.1, -19.2], [-899, -28.5, -17.6], [-858, -27.3, -16.6], [-809, -27.9, -17], [-760, -28.1, -17.6], [-707, -27.8, -16.4], [-658, -27.9, -18.4], [-609, -28.7, -17.8], [-548, -28.2, -18.5], [-501, -27.9, -18.8], [-458, -27.9, -18.2], [-408, -26.2, -16.3], [-359, -27.7, -17.7], [-310, -28.3, -19], [-257, -27, -18], [-208, -28.1, -18.8], [-147, -26.9, -12.4], [-104, -35.3, -23.3], [-48, -33.4, -23.8], [-8, -30, -19.4], [42, -24.5, -15.5], [91, -23.6, -13.7], [143, -23.5, -14.4], [192, -23.4, -13.7], [251, -22.8, -13.4], [297, -23.5, -13.3], [343, -23.7, -14.3], [393, -23.6, -13.8], [442, -23.6, -13.7], [491, -23.3, -14], [541, -22.9, -14.2], [593, -27.3, -17.8], [651, -29.2, -19.7], [698, -28.7, -18.9], [782, -29.2, -19.1]],
  'a cue on the quiet street': [[-1494, -29.3, -19.1], [-1444, -28.1, -17.6], [-1392, -28.3, -18.5], [-1343, -28, -18.3], [-1288, -28.8, -19.4], [-1244, -28.1, -19.3], [-1192, -29.1, -19.2], [-1142, -28.7, -19.7], [-1093, -28.5, -17.5], [-1044, -28.6, -17.9], [-994, -28.6, -19.7], [-942, -28.1, -19.1], [-890, -27.5, -18.8], [-843, -27.5, -18.1], [-794, -26.8, -18.1], [-742, -27.2, -18.1], [-692, -28.1, -18.5], [-643, -28, -17.8], [-594, -27.4, -18.9], [-542, -27.9, -18.4], [-484, -27.9, -17.8], [-443, -28.2, -18.3], [-394, -28, -19.4], [-344, -28.6, -19.2], [-292, -28.9, -19.1], [-243, -28.8, -19.8], [-193, -28.8, -18.4], [-144, -27.8, -18.9], [-86, -28.9, -16.9], [-42, -27.2, -17.3], [7, -23.6, -12.3], [56, -17.4, -11.1], [106, -23.7, -16.5], [158, -28.8, -17.2], [207, -27.8, -16.5], [257, -22.5, -15.1], [318, -22.5, -14.9], [358, -23, -15.5], [408, -23.2, -14.9], [457, -26.5, -17.3], [506, -30, -21.8], [558, -30, -20.7], [608, -27.6, -19.1], [657, -27.8, -19.3], [712, -26.8, -16.5], [756, -26.4, -18.4]],
}

test('real phone-band readings: a ping, a parked car\'s start and a cue cover from the first reading after the onset through the onset and 450 ms', () => {
  const ONSET = 60_000
  for (const [name, rows] of Object.entries(REAL_BAND)) {
    const c = new CityCover()
    const first = rows.find(([ms]) => ms > 0)![0]
    assert.ok(first <= COVER.pollMs, `${name}: the first reading after the onset comes within one poll (${first} ms)`)
    rows.forEach(([ms, rms, peak], k) => {
      c.feed(ONSET + ms, { rms, peak })
      if (ms === first) assert.equal(c.sharpAt, ONSET + first, `${name}: the first reading after the onset is a sharp moment`)
      if (ms < first) return
      // Covered as the page would ask between this reading and the next, up to onset + 450 ms.
      const next = k + 1 < rows.length ? rows[k + 1][0] : ms + COVER.pollMs
      for (let u = ONSET + ms; u < ONSET + next && u <= ONSET + 450; u++) assert.equal(c.covered(u), true, `${name}: covered at onset + ${u - ONSET} ms`)
    })
    const before = new CityCover()
    for (const [ms, rms, peak] of rows) if (ms < -700) before.feed(ONSET + ms, { rms, peak })
    assert.equal(before.sharpAt, Number.NEGATIVE_INFINITY, `${name}: the second before is a bed`)
  }
})

test('CoverStarts: a sentence keeps the cover at its first start, across runs inside the hang that start covered too', () => {
  const hang = UTTERANCE.hang * 1000
  const s = new CoverStarts()
  // A sentence started under the cover: a later run inside the hang that starts covered too (the same sharp sound,
  // a second burst of it) keeps the sentence covered.
  s.speech(0, true, true)
  assert.equal(s.last, true)
  s.speech(250, false, false)
  s.speech(250 + hang - 10, true, true)
  s.speech(1500, false, false)
  assert.equal(s.utterance(false), true)
  // The next sentence starts clear: not covered, even if a run inside it was.
  s.speech(3000, true, false)
  assert.equal(s.last, false)
  s.speech(3400, false, true)
  s.speech(3500, true, true)
  s.speech(3900, false, false)
  assert.equal(s.utterance(false), false)
  assert.equal(s.utterance(false), false, 'a closing piece with nothing open is not covered')
  // A covered run too short to keep (no utterance came) does not carry its cover to the next sentence.
  s.speech(20_000, true, true)
  s.speech(20_100, false, false)
  s.speech(20_100 + hang + 50, true, false)
  s.speech(21_000, false, false)
  assert.equal(s.utterance(false), false)
  // The same start twice, and an end with no run, change nothing.
  s.speech(22_000, true, false)
  s.speech(22_010, true, true)
  s.speech(22_400, false, false)
  s.speech(22_410, false, true)
  assert.equal(s.utterance(false), false)
  // A reset forgets the open sentence.
  s.speech(30_000, true, true)
  s.reset()
  assert.equal(s.last, false)
  assert.equal(s.utterance(false), false)
  // The hang can be given.
  const t = new CoverStarts(100)
  t.speech(0, true, true)
  t.speech(200, false, false)
  t.speech(350, true, false)
  assert.equal(t.last, false, 'past its own hang a run starts a new sentence')
})

test('CoverStarts: a run that starts clear inside a covered sentence clears it (the visitor spoke past the sharp sound)', () => {
  const hang = UTTERANCE.hang * 1000
  const s = new CoverStarts()
  // A ping set the detector off under the cover; the visitor began 0.3 s after it ended, inside the hang, so the tap
  // joined their words to it: the sentence is theirs and goes on as on main.
  s.speech(0, true, true)
  s.speech(300, false, false)
  s.speech(300 + hang - 50, true, false)
  assert.equal(s.last, false, 'the browser recogniser\'s stand-in clears too')
  s.speech(2500, false, false)
  assert.equal(s.utterance(false), false)
  // A covered run after the clear one does not bring the cover back.
  s.speech(5000, true, true)
  s.speech(5300, false, false)
  s.speech(5400, true, false)
  s.speech(5700, false, false)
  s.speech(5800, true, true)
  s.speech(6000, false, false)
  assert.equal(s.utterance(false), false)
})

test('CoverStarts: a sentence that reaches the tap\'s cap is never covered, in its cut piece or in any piece after it', () => {
  // The city's sound starting while the microphone listens: the first readings jump (a sharp moment), the detector hears
  // the start through the loudspeaker and stays on for half a minute (its floor rises slowly while it says speech), and
  // the visitor's answers fall inside that one run. The tap cuts it at its cap twice; none of it is a short city sound.
  const s = new CoverStarts()
  const c = new CityCover()
  c.feed(250, { rms: -41, peak: -31 })
  c.feed(300, { rms: -15, peak: -3.7 })
  assert.equal(c.covered(340), true, 'the sound\'s first full reading is a sharp moment')
  s.speech(340, true, c.covered(340))
  assert.equal(s.last, true)
  assert.equal(s.utterance(true), false, 'the first piece, cut at the cap')
  assert.equal(s.last, false)
  assert.equal(s.utterance(true), false, 'the second piece, cut again')
  s.speech(33_000, false, false)
  assert.equal(s.utterance(false), false, 'the closing piece')
  // The next sentence is judged afresh.
  s.speech(40_000, true, true)
  s.speech(40_400, false, false)
  assert.equal(s.utterance(false), true)
  // The same with no clock at all: a covered start with no end, then cut, cut, the rest.
  const t = new CoverStarts()
  t.speech(0, true, true)
  assert.equal(t.utterance(true), false)
  assert.equal(t.utterance(true), false)
  assert.equal(t.utterance(false), false)
})
