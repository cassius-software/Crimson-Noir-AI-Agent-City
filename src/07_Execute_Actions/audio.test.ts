// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? Node has no Web Audio, so it proves the soundscape's maths directly (gearbox
 * hysteresis, gain curves, Doppler, listener basis, voice assignment, the synthesized buffers) and drives
 * the Soundscape class against a strict fake audio graph that, like browsers, throws on non-finite
 * automation values: voices fade before they switch cars, sounds are placed against the head where the listener
 * cannot be moved smoothly,
 * walk tones start and stop per phase, speech is decoded from a copy, said at the speaker's head, follows them, is
 * muffled by the walls of the city's own geometry between them and the listener (and only by walls in the way), fades
 * out when cut (one utterance at a time), the head-locked check chime joins the master and nothing on the street (one
 * fresh source per play, overlapping chimes mixed rather than cut, captioned with no place), and nothing runs before
 * unlock or after dispose.
 * What breaks if it is removed? Clicks, voice hopping, silent walk signals, speech from the wrong place or an
 * AudioParam exception inside the frame loop would only be found by ear in a browser.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Euler, Quaternion, Vector3 } from 'three'
import {
  APS, BabbleRender, CABIN, CAPTION_REFRESH, CHIME, CUE, ENGINE, MURMUR, OCCLUSION, PING, REVERB, SPEECH, SYNTH_RATE, TRAIN, VOICE, Soundscape, assignVoices, carLoudness, carTimbre, distanceGain,
  dopplerFactor, engineCutoff, engineLevel, engineLoad, engineRpm, listenerBasis, muffle, murmurLayout, murmurLevel,
  murmurSwell, pingLength, renderBabble, renderNoise, renderPing, renderSignalTone, selectGear, signalToneLength, tyreCutoff, tyreLevel,
  volumeToGain, cueLength, renderCue, chimeLength, renderChime, sharedAudioContext, toHeadSpace, wallsBetween, type AudioFrame, type CarSample,
  BEHIND, ECHO, behindCutoff, behindLevel, echoDelay, shadeOf,
  AIR, ASIDE, GRADES, LEVEL, METER, OVERHEAD, SoundClock, WATCH, WORN, throughGlass, airLength, airLevel, levelOf, renderAir,
  BAND_LOW, bandLevelOf,
} from './audio.ts'
import { ACOUSTICS, eavesdrop, impulseLength, renderEarsImpulse, renderImpulse, roomAt, sabineRt60, tailSeconds, tailStep, type Room } from './acoustics.ts'
import { CAR, KIND } from './car.ts'
import { DOOR, PIPES, POWERTRAINS, STARTER, VENT, alertHz, doorLength, emittersOf, exhaustLevel, gearOf, loudnessOf, pipeOf, rpmOf, wheelRadiusOf, whineOf } from './carSound.ts'
import { CaptionTrack, captionText, type CaptionEvent } from './captions.ts'
import { airCut, DOME, dopplerRatio, groundLate, headTurn, LAP_SECONDS, lapAt, sideOf } from './dome.ts'
import { SPEAKERS, ringGains } from './speakers.ts'
import { renderSky, SKY, SKY_KINDS, skyLength, type SkyKind, type SkySample } from './skySound.ts'
import { BEEP } from './soundCheck.ts'
import { CITY, LAKE, generateBuildings, inLot, type Box } from '../01_Initialize_World/city.ts'
import { createRng } from '../02_Define_The_Rules/degrees.ts'
import { AUDIBLE_RADIUS } from '../03_Spawn_Agents/skills.ts'
import { VAD, VadCore } from '../04_Connect_Hardware/vad.ts'

const near = (a: number, b: number, tol: number, msg?: string) => assert.ok(Math.abs(a - b) <= tol, msg ?? `${a} ≉ ${b} (±${tol})`)

/** Goertzel power of `x[from, to)` at `f` Hz, normalised by length². */
function power(x: Float32Array, rate: number, f: number, from = 0, to = x.length): number {
  const c = 2 * Math.cos((2 * Math.PI * f) / rate)
  let s1 = 0, s2 = 0
  for (let i = from; i < to; i++) { const s = x[i] + c * s1 - s2; s2 = s1; s1 = s }
  return (s1 * s1 + s2 * s2 - c * s1 * s2) / ((to - from) * (to - from))
}

const car = (x: number, z: number, speed = 0, heading = 0, player = false): CarSample => ({ x, z, heading, speed, player })

// ---------------------------------------------------------------------------------------------- maths

test('distance gain is Web Audio\'s inverse model; volume taper is monotonic and clamped', () => {
  assert.equal(distanceGain(0, 4, 1.2), 1)
  assert.equal(distanceGain(4, 4, 1.2), 1)
  near(distanceGain(10, 4, 1.2), 4 / (4 + 1.2 * 6), 1e-12)
  for (let d = 4; d < 100; d += 3) assert.ok(distanceGain(d + 1, 4, 1.2) < distanceGain(d, 4, 1.2))
  assert.equal(volumeToGain(0), 0)
  assert.equal(volumeToGain(1), 1)
  assert.equal(volumeToGain(-3), 0)
  assert.equal(volumeToGain(7), 1)
  assert.equal(volumeToGain(Number.NaN), 0)
  for (let v = 0; v < 1; v += 0.05) assert.ok(volumeToGain(v + 0.05) > volumeToGain(v))
})

test('gearbox: idles at rest, shifts with hysteresis, never chatters at a shift point', () => {
  assert.equal(selectGear(0, 3), 0)
  near(engineRpm(0, 0), ENGINE.idleRpm, 1e-9)
  // Sweep up: rpm stays inside the band between idle and just past the upshift point.
  let g = 0
  const ups: number[] = []
  for (let v = 0; v <= 30; v += 0.05) {
    const next = selectGear(v, g)
    if (next > g) ups.push(v)
    g = next
    // Upshifts key on the wheel-driven rpm; the idle blend adds a little on top.
    assert.ok(engineRpm(v, g) <= Math.hypot(ENGINE.idleRpm, ENGINE.upshiftRpm) * 1.01 || g === ENGINE.gears.length - 1, `rpm ${engineRpm(v, g)} at ${v}`)
    assert.ok(engineRpm(v, g) >= ENGINE.idleRpm)
  }
  assert.equal(ups.length, ENGINE.gears.length - 1)
  // Sweep down: downshifts happen at lower speeds than the upshifts (hysteresis).
  const downs: number[] = []
  for (let v = 30; v >= 0; v -= 0.05) {
    const next = selectGear(v, g)
    if (next < g) downs.unshift(v)
    g = next
  }
  assert.equal(downs.length, ENGINE.gears.length - 1)
  for (let i = 0; i < ups.length; i++) assert.ok(downs[i] < ups[i] - 0.5, `gear ${i + 1}: down ${downs[i]} vs up ${ups[i]}`)
  // A car hovering ±0.2 m/s around the first upshift point shifts once, not every frame.
  let shifts = 0
  g = 0
  for (let t = 0; t < 600; t++) {
    const next = selectGear(ups[0] + 0.2 * Math.sin(t * 0.3), g)
    if (next !== g) shifts++
    g = next
  }
  assert.ok(shifts <= 1, `${shifts} shifts`)
  // The result is a fixed point, whatever gear it started from.
  for (let v = 0; v < 40; v += 0.7) for (let from = 0; from < ENGINE.gears.length; from++) {
    const s = selectGear(v, from)
    assert.equal(selectGear(v, s), s)
  }
  // Plausible city cruise: 50 km/h in a middle gear at 1300–2600 rpm; reversing uses |speed|.
  const v50 = 50 / 3.6
  let gc = 0
  for (let v = 0; v <= v50; v += 0.1) gc = selectGear(v, gc)
  const rpm = engineRpm(v50, gc)
  assert.ok(rpm > 1300 && rpm < 2600, `50 km/h → ${rpm} rpm in gear ${gc + 1}`)
  near(engineRpm(-3, 0), engineRpm(3, 0), 1e-9)
  assert.ok(engineRpm(200, 0) <= ENGINE.redlineRpm)
  // Garbage gear indices are clamped, not NaN.
  assert.ok(Number.isFinite(engineRpm(10, Number.NaN)) && Number.isFinite(engineRpm(10, 99)))
})

test('engine and tyre curves: bounded, monotonic where they should be, tyres take over at speed', () => {
  assert.equal(engineLoad(-5), 0)
  assert.equal(engineLoad(10), 1)
  assert.equal(engineLoad(Number.NaN), 0)
  assert.ok(engineLoad(1) > engineLoad(0))
  for (let rpm = ENGINE.idleRpm; rpm < 6000; rpm += 100) {
    assert.ok(engineLevel(rpm + 100, 0.5) >= engineLevel(rpm, 0.5))
    assert.ok(engineLevel(rpm, 1) > engineLevel(rpm, 0))
    assert.ok(engineLevel(rpm, 1) <= 0.5 + 1e-12)
    assert.ok(engineCutoff(rpm + 100, 0.5) > engineCutoff(rpm, 0.5))
  }
  assert.equal(tyreLevel(0), 0)
  for (let v = 0; v < 40; v += 0.5) {
    assert.ok(tyreLevel(v + 0.5) >= tyreLevel(v))
    assert.ok(tyreLevel(v) <= 1.5)
    assert.ok(tyreCutoff(v) >= 380 && tyreCutoff(v) <= 2600)
  }
  const cruise = (v: number) => engineLevel(engineRpm(v, selectGear(v, 0)), 0.35)
  assert.ok(tyreLevel(20 / 3.6) < cruise(20 / 3.6), 'engine dominates at 20 km/h')
  assert.ok(tyreLevel(80 / 3.6) > cruise(80 / 3.6), 'tyres dominate at 80 km/h')
  assert.ok(carLoudness(11) > carLoudness(0), 'a moving car is louder than an idling one')
})

test('car timbre is deterministic, bounded and varied', () => {
  const seen = new Set<string>()
  for (let i = 0; i < 64; i++) {
    const s = carTimbre(i)
    assert.equal(s, carTimbre(i))
    assert.ok(s >= 0.92 && s <= 1.08)
    seen.add(s.toFixed(3))
  }
  assert.ok(seen.size > 48)
})

test('Doppler: approaching sharpens, receding flattens, co-moving is neutral, clamped', () => {
  const v = 14
  near(dopplerFactor(0, 0, v, 0, 30, 0, 0, 0), 343 / (343 - v), 1e-12)
  near(dopplerFactor(0, 0, -v, 0, 30, 0, 0, 0), 343 / (343 + v), 1e-12)
  near(dopplerFactor(0, 0, 0, v, 30, 0, 0, 0), 1, 1e-12) // crossing at right angles
  near(dopplerFactor(0, 0, 9, 3, 30, 5, 9, 3), 1, 1e-12)
  near(dopplerFactor(0, 0, 0, 0, 30, 0, -v, 0), (343 + v) / 343, 1e-12) // listener driving toward the source
  assert.equal(dopplerFactor(5, 5, 10, 0, 5, 5, 0, 0), 1)
  assert.equal(dopplerFactor(0, 0, 300, 0, 30, 0, 0, 0), 1.25)
  assert.equal(dopplerFactor(0, 0, -300, 0, 30, 0, 0, 0), 0.8)
})

test('listener basis matches the camera (three.js YXZ Euler) and is orthonormal', () => {
  const b = new Float32Array(6)
  const rng = createRng(3)
  for (let i = 0; i < 200; i++) {
    const yaw = (rng() - 0.5) * 12, pitch = (rng() - 0.5) * 2.6
    listenerBasis(yaw, pitch, b)
    const e = new Euler(pitch, yaw, 0, 'YXZ')
    const f = new Vector3(0, 0, -1).applyEuler(e), u = new Vector3(0, 1, 0).applyEuler(e)
    near(b[0], f.x, 1e-6); near(b[1], f.y, 1e-6); near(b[2], f.z, 1e-6)
    near(b[3], u.x, 1e-6); near(b[4], u.y, 1e-6); near(b[5], u.z, 1e-6)
    near(b[0] * b[3] + b[1] * b[4] + b[2] * b[5], 0, 1e-6)
    near(Math.hypot(b[0], b[1], b[2]), 1, 1e-6)
    near(Math.hypot(b[3], b[4], b[5]), 1, 1e-6)
  }
  listenerBasis(0, 0, b)
  assert.deepEqual(Array.from(b, (x) => Math.round(x * 1e6) / 1e6 + 0), [0, 0, -1, 0, 1, 0])
})

test('murmur level: silent without people, saturating with density, quieter at night, busier while crossing', () => {
  assert.equal(murmurLevel(0, 0, 0, 1), 0)
  for (let n = 0; n < 500; n += 10) assert.ok(murmurLevel(n + 10, 10, 10, 1) > murmurLevel(n, 10, 10, 1))
  assert.ok(murmurLevel(1e6, 10, 10, 1) <= 1)
  assert.ok(murmurLevel(100, 10, 10, 0) < murmurLevel(100, 10, 10, 1) * 0.5)
  assert.ok(murmurLevel(100, 10, 10, 0) > 0, 'the night is quieter, not silent')
  assert.ok(murmurLevel(100, 0, 50, 1) > murmurLevel(100, 50, 0, 1))
  for (const bad of [Number.NaN, -5, Infinity]) assert.ok(Number.isFinite(murmurLevel(bad, bad, bad, bad === Infinity ? 1 : bad)))
})

test('murmur beds sit on sidewalks around the listener and barely move when the street choice flips', () => {
  const out = new Float32Array(8)
  const rng = createRng(11)
  const pitch = CITY.pitch
  const walkway = CITY.pitch / 2 - CITY.lotHalf
  for (let i = 0; i < 2000; i++) {
    // Anywhere a person can stand: roads and sidewalks, never inside a lot.
    let x = 0, z = 0
    do { x = 40 + rng() * 400; z = 40 + rng() * 400 } while (inLot(x, z))
    murmurLayout(x, z, out)
    for (let k = 0; k < 4; k++) {
      const px = out[k * 2], pz = out[k * 2 + 1]
      const ox = Math.abs(px - Math.round(px / pitch) * pitch), oz = Math.abs(pz - Math.round(pz / pitch) * pitch)
      const onWalk = (o: number) => o >= CITY.roadHalf - 1e-9 && o <= walkway + 1e-9
      assert.ok(onWalk(ox) || onWalk(oz), `bed ${k} at (${px.toFixed(1)}, ${pz.toFixed(1)}) is not on a sidewalk`)
      assert.ok(Math.hypot(px - x, pz - z) >= 3, 'never on top of the listener')
      assert.ok(Math.hypot(px - x, pz - z) <= 25, 'around the listener')
    }
  }
  // Mid-block on an east–west street: the beds line both sidewalks of that street.
  murmurLayout(220, 400.5, out)
  for (let k = 0; k < 4; k++) near(Math.abs(out[k * 2 + 1] - 400), CITY.lane, 1e-3)
  // Across the diagonal of an intersection the layout moves by little more than the corner geometry.
  const a = new Float32Array(8), b = new Float32Array(8)
  murmurLayout(400.3, 400.31, a)
  murmurLayout(400.31, 400.3, b)
  const corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]]
  for (const layout of [a, b]) for (let k = 0; k < 4; k++) {
    const d = Math.min(...corners.map(([cx, cz]) => Math.hypot(layout[k * 2] - (400 + cx * 6.4), layout[k * 2 + 1] - (400 + cz * 6.4))))
    assert.ok(d < 1.5, `bed ${k} is ${d.toFixed(2)} m from a corner`)
  }
  for (let t = 0; t < 600; t += 0.37) for (let i = 0; i < MURMUR.sources; i++) {
    const s = murmurSwell(t, i)
    assert.ok(s >= 0.55 - 1e-9 && s <= 1 + 1e-9)
  }
})

test('voice assignment: loudest cars win, the driven car always does, no duplicates', () => {
  const slots = new Int32Array(VOICE.count).fill(-1), age = new Float32Array(VOICE.count)
  const cars = [car(0, 5, 10), car(0, 8, 10), car(0, 12, 10), car(0, 16, 10), car(0, 20, 10), car(0, 24, 10), car(0, 30, 10), car(0, 200, 10)]
  assert.equal(assignVoices(cars, 0, 0, 1 / 60, slots, age), 5)
  assert.deepEqual([...slots].sort((p, q) => p - q), [0, 1, 2, 3, 4])
  // The driven car wins a voice even when far away (it is always the camera's subject).
  cars[7] = car(0, 200, 10, 0, true)
  for (let t = 0; t < 60; t++) assignVoices(cars, 0, 0, 1 / 60, slots, age)
  assert.ok(slots.includes(7))
  assert.ok(!slots.includes(4), 'the quietest of the five gave way')
  // Beyond range nothing is voiced; empty input releases everything.
  const far = [car(500, 500, 10), car(-300, 0, 10)]
  assignVoices(far, 0, 0, 1 / 60, slots, age)
  assert.deepEqual([...slots], [-1, -1, -1, -1, -1])
  assert.equal(assignVoices([], 0, 0, 1 / 60, slots, age), 0)
  // Non-finite cars are ignored rather than voiced.
  assignVoices([car(Number.NaN, 0, 10), car(3, 3, Number.NaN), car(2, 2, 5)], 0, 0, 1 / 60, slots, age)
  assert.deepEqual([...slots].filter((s) => s >= 0), [2])
  // Cars that vanish from the list lose their voice.
  assignVoices([car(2, 2, 5), car(3, 3, 5), car(4, 4, 5)], 0, 0, 1 / 60, slots, age)
  assignVoices([car(2, 2, 5)], 0, 0, 1 / 60, slots, age)
  assert.deepEqual([...slots].filter((s) => s >= 0), [0])
})

test('voice assignment hysteresis: a held car keeps its slot, challengers must be clearly louder, min hold', () => {
  const slots = new Int32Array(2).fill(-1), age = new Float32Array(2)
  const cars = [car(0, 10, 10), car(0, 11, 10), car(0, 12, 10)]
  assignVoices(cars, 0, 0, 1 / 60, slots, age)
  const held = [...slots]
  assert.deepEqual([...held].sort(), [0, 1])
  for (let t = 0; t < 120; t++) assignVoices(cars, 0, 0, 1 / 60, slots, age)
  // Car 2 edges slightly closer than car 1: not enough to take the voice over.
  cars[2] = car(0, 10.8, 10)
  for (let t = 0; t < 120; t++) assert.equal(assignVoices(cars, 0, 0, 1 / 60, slots, age), 0)
  assert.deepEqual([...slots], held)
  // Car 2 comes much closer: it takes over car 1's slot, and car 0 stays in its own slot.
  cars[2] = car(0, 4, 10)
  assert.equal(assignVoices(cars, 0, 0, 1 / 60, slots, age), 1)
  assert.equal(slots[held.indexOf(0)], 0)
  assert.equal(slots[held.indexOf(1)], 2)
  // Just assigned: even a far louder challenger cannot take the voice within minHold.
  const one = new Int32Array([-1]), oneAge = new Float32Array(1)
  const pair = [car(0, 20, 6), car(0, 1, 14)]
  assignVoices([pair[0]], 0, 0, 1 / 60, one, oneAge)
  assert.equal(one[0], 0)
  const frames = Math.round(VOICE.minHold * 60)
  let handedAt = -1
  for (let t = 1; t <= frames + 5 && handedAt < 0; t++) {
    assignVoices(pair, 0, 0, 1 / 60, one, oneAge)
    if (one.at(0) === 1) handedAt = t
  }
  assert.ok(handedAt >= frames - 1 && handedAt <= frames + 2, `handed over after ${handedAt} frames (minHold ${frames})`)
  // New cars take idle slots before a just-released one (which still has to fade out).
  const s3 = new Int32Array([4, -1, -1]), a3 = new Float32Array([5, 0, 0])
  assert.equal(assignVoices([car(0, 3, 10), car(0, 5, 10), car(999, 0, 0), car(999, 0, 0), car(999, 0, 0)], 0, 0, 1 / 60, s3, a3), 3)
  assert.equal(s3[0], -1, 'car 4 left range and was released')
  assert.deepEqual([s3[1], s3[2]].sort(), [0, 1], 'the new cars took the idle slots')
})

test('voice assignment over a busy minute: stable slots, min hold honoured, few changes', () => {
  const rng = createRng(42)
  const n = 30
  const cars: CarSample[] = []
  const vel: [number, number][] = []
  for (let i = 0; i < n; i++) {
    const h = rng() * Math.PI * 2, v = rng() * 13
    cars.push(car((rng() - 0.5) * 160, (rng() - 0.5) * 160, v, h, i === 5))
    vel.push([Math.sin(h) * v, Math.cos(h) * v])
  }
  const slots = new Int32Array(VOICE.count).fill(-1), age = new Float32Array(VOICE.count)
  const since = new Float64Array(VOICE.count)
  let changes = 0
  const dt = 1 / 60
  for (let f = 0; f < 3600; f++) {
    const t = f * dt
    for (let i = 0; i < n; i++) {
      const c = cars[i]
      let x = c.x + vel[i][0] * dt, z = c.z + vel[i][1] * dt
      if (Math.abs(x) > 90) { vel[i][0] *= -1; x = c.x }
      if (Math.abs(z) > 90) { vel[i][1] *= -1; z = c.z }
      cars[i] = car(x, z, c.speed, Math.atan2(vel[i][0], vel[i][1]), c.player)
    }
    const prev = [...slots]
    changes += assignVoices(cars, 10 * Math.sin(t * 0.2), 0, dt, slots, age)
    const live = [...slots].filter((s) => s >= 0)
    assert.equal(new Set(live).size, live.length, 'no car on two voices')
    assert.ok(slots.includes(5), 'the driven car always has a voice')
    for (let j = 0; j < VOICE.count; j++) {
      if (prev[j] === slots[j]) continue
      if (prev[j] >= 0 && slots.includes(prev[j])) assert.fail(`car ${prev[j]} changed slot`)
      if (prev[j] >= 0 && slots[j] >= 0) assert.ok(t - since[j] >= VOICE.minHold - 1e-6, `slot ${j} handed over after ${(t - since[j]).toFixed(2)} s`)
      since[j] = t
    }
  }
  assert.ok(changes / 60 < 2, `${(changes / 60).toFixed(2)} voice changes per second`)
})

test('noise buffer: bounded, zero-mean, deterministic', () => {
  const a = new Float32Array(48000), b = new Float32Array(48000)
  renderNoise(a, 9)
  renderNoise(b, 9)
  assert.deepEqual(a, b)
  let sum = 0
  for (const x of a) { assert.ok(x >= -1 && x < 1); sum += x }
  near(sum / a.length, 0, 0.01)
})

test('babble: speech-band, syllabic amplitude modulation, loops without a click, renders in small steps', () => {
  const out = new Float32Array(SYNTH_RATE * MURMUR.seconds)
  const job = new BabbleRender(out, SYNTH_RATE, 0xb4bb1e)
  const steps: number[] = []
  let finished = false
  while (!finished) {
    const t0 = performance.now()
    finished = job.step()
    steps.push(performance.now() - t0)
  }
  // Half a second of voiced talker audio per step (pauses cost nothing): many steps, each far below a frame.
  assert.ok(steps.length > MURMUR.talkers * MURMUR.seconds, `${steps.length} steps`)
  assert.ok(job.done && job.step(), 'stays done')
  const ms = steps.reduce((a, b) => a + b, 0)
  const sorted = [...steps].sort((a, b) => a - b)
  const p95 = sorted[Math.floor(sorted.length * 0.95)]
  // Relative, not wall-clock: under machine load every step slows alike, but no step may carry a big share.
  assert.ok(p95 < ms / 8, `p95 step ${p95.toFixed(2)} ms of ${ms.toFixed(1)} ms total`)
  const again = new Float32Array(out.length)
  renderBabble(again, SYNTH_RATE, 0xb4bb1e)
  assert.deepEqual(again, out, 'stepped and one-shot renders are identical')
  let sum = 0, peak = 0, diffSum = 0
  for (let i = 0; i < out.length; i++) {
    assert.ok(Number.isFinite(out[i]))
    sum += out[i] * out[i]
    peak = Math.max(peak, Math.abs(out[i]))
    if (i > 0) diffSum += Math.abs(out[i] - out[i - 1])
  }
  const rms = Math.sqrt(sum / out.length)
  assert.ok(peak <= 0.95 + 1e-6, `peak ${peak}`)
  assert.ok(rms > 0.1 && rms <= 0.2 + 1e-6, `rms ${rms}`)
  const seam = Math.abs(out[0] - out[out.length - 1])
  assert.ok(seam < 4 * (diffSum / (out.length - 1)), `seam step ${seam}`)
  const band = (fs: number[]) => fs.reduce((s, f) => s + power(out, SYNTH_RATE, f), 0) / fs.length
  const speech = band([450, 700, 1000, 1400, 1900])
  assert.ok(speech > 30 * band([30, 45, 60]), 'little below the voice range')
  assert.ok(speech > 30 * band([7000, 8500, 10000]), 'little above the speech band')
  // Syllables and pauses: 50 ms window levels vary (a steady hiss would not).
  const win = Math.round(SYNTH_RATE * 0.05)
  const levels: number[] = []
  for (let i = 0; i + win <= out.length; i += win) {
    let e = 0
    for (let k = i; k < i + win; k++) e += out[k] * out[k]
    levels.push(Math.sqrt(e / win))
  }
  const mean = levels.reduce((s, x) => s + x, 0) / levels.length
  const sd = Math.sqrt(levels.reduce((s, x) => s + (x - mean) ** 2, 0) / levels.length)
  assert.ok(sd / mean > 0.2, `envelope variation ${(sd / mean).toFixed(2)}`)
  console.log(`# babble: ${ms.toFixed(1)} ms total in ${steps.length} steps, p95 ${p95.toFixed(2)} ms, max ${sorted[sorted.length - 1].toFixed(2)} ms (${MURMUR.seconds} s at ${SYNTH_RATE} Hz), rms ${rms.toFixed(3)}, envelope CV ${(sd / mean).toFixed(2)}`)
})

test('walk tones: one loop per period, silent at the loop point, distinct and gentle', () => {
  for (const axis of ['ew', 'ns'] as const) {
    const out = new Float32Array(signalToneLength(axis, SYNTH_RATE))
    assert.equal(out.length, Math.round(APS[axis].period * SYNTH_RATE))
    renderSignalTone(axis, SYNTH_RATE, out)
    near(out[0], 0, 1e-6)
    near(out[out.length - 1], 0, 1e-6)
    let peak = 0, step = 0, silent = 0
    for (let i = 0; i < out.length; i++) {
      peak = Math.max(peak, Math.abs(out[i]))
      if (i > 0) step = Math.max(step, Math.abs(out[i] - out[i - 1]))
      if (out[i] === 0) silent++
    }
    assert.ok(peak <= APS[axis].amplitude + 1e-6 && peak > 0.2, `${axis} peak ${peak}`)
    // Smooth: no sample step larger than the steepest sine the notes contain.
    const fMax = Math.max(...APS[axis].notes.map((n) => Math.max(n[2], n[3])))
    assert.ok(step <= (2 * Math.PI * 2 * fMax * APS[axis].amplitude) / SYNTH_RATE, `${axis} step ${step}`)
    assert.ok(silent / out.length > 0.5, 'mostly silence between notes')
  }
  const ns = new Float32Array(signalToneLength('ns', SYNTH_RATE)), ew = new Float32Array(signalToneLength('ew', SYNTH_RATE))
  renderSignalTone('ns', SYNTH_RATE, ns)
  renderSignalTone('ew', SYNTH_RATE, ew)
  const span = (s: number, l: number) => [Math.round(s * SYNTH_RATE), Math.round((s + l) * SYNTH_RATE)] as const
  const [a0, a1] = span(0, 0.2), [b0, b1] = span(0.3, 0.26)
  assert.ok(power(ns, SYNTH_RATE, 1100, a0, a1) > 20 * power(ns, SYNTH_RATE, 880, a0, a1), 'cuckoo: high note first')
  assert.ok(power(ns, SYNTH_RATE, 880, b0, b1) > 20 * power(ns, SYNTH_RATE, 1100, b0, b1), 'cuckoo: then the low note')
  const [c0, c1] = span(0, 0.09)
  const sweep = [2100, 2400, 2700].reduce((s, f) => s + power(ew, SYNTH_RATE, f, c0, c1), 0)
  assert.ok(sweep > 20 * power(ew, SYNTH_RATE, 1000, c0, c1), 'chirp: a high sweep')
  assert.ok(power(ew, SYNTH_RATE, 1100, c0, c1) < power(ns, SYNTH_RATE, 1100, a0, a1) / 20, 'the two axes sound different')
})

// ---------------------------------------------------------------------------- Soundscape on a fake graph

interface Ev { kind: 'target' | 'set' | 'line' | 'cancel'; v: number; t: number; tau?: number }

/** WebIDL `float`: a double that rounds past the single-precision range throws, like NaN and ±Infinity. */
const FLOAT_MAX = 3.4028234663852886e38
const float = (v: number) => {
  if (!Number.isFinite(v) || Math.abs(v) > FLOAT_MAX) throw new TypeError('The provided float value is non-finite.')
}

class FakeParam {
  value: number
  automationRate: 'a-rate' | 'k-rate' = 'a-rate'
  readonly events: Ev[] = []
  /** What is scheduled, in order of time, as a browser keeps it: a cancellation takes out what was still to come. */
  #plan: Ev[] = []
  /** The value it was given before anything was scheduled. */
  #born = 0
  constructor(v: number) { this.value = v }
  #add(e: Ev): this {
    if (this.#plan.length === 0) this.#born = this.at(e.t)
    this.events.push(e)
    let i = this.#plan.length
    while (i > 0 && this.#plan[i - 1].t > e.t) i--
    this.#plan.splice(i, 0, e)
    return this
  }
  /** The value the browser plays at time `x`: every movement carried on until the next one takes over. */
  at(x: number): number {
    if (this.events.length === 0) return this.value
    let v = this.#born, from = -Infinity
    for (let i = 0; i < this.#plan.length; i++) {
      const e = this.#plan[i], next = this.#plan[i + 1]
      if (e.kind === 'line') {
        // A line runs from the event before it. Browsers do not agree on where one that follows a glide begins.
        assert.notEqual(this.#plan[i - 1]?.kind, 'target', 'a line drawn from a glide that nobody has pinned down')
        if (x < e.t) return x <= from ? v : v + ((e.v - v) * (x - from)) / (e.t - from)
        v = e.v
      } else {
        if (x < e.t) return v
        if (e.kind === 'set') v = e.v
        else v = e.v + (v - e.v) * Math.exp((e.t - Math.min(x, next && next.kind !== 'line' ? next.t : x)) / e.tau!)
      }
      from = e.t
    }
    return v
  }
  /** The value the automation is heading for. */
  get target(): number {
    for (let i = this.events.length - 1; i >= 0; i--) if (this.events[i].kind !== 'cancel') return this.events[i].v
    return this.value
  }
  setTargetAtTime(v: number, t: number, tau: number) {
    float(v); float(tau)
    if (!Number.isFinite(t)) throw new TypeError('The provided double value is non-finite.')
    if (t < 0 || tau < 0) throw new RangeError('negative time')
    return this.#add({ kind: 'target', v, t, tau })
  }
  linearRampToValueAtTime(v: number, t: number) {
    float(v)
    if (!Number.isFinite(t)) throw new TypeError('The provided double value is non-finite.')
    if (t < 0) throw new RangeError('negative time')
    return this.#add({ kind: 'line', v, t })
  }
  setValueAtTime(v: number, t: number) {
    float(v)
    if (!Number.isFinite(t)) throw new TypeError('The provided double value is non-finite.')
    if (t < 0) throw new RangeError('negative time')
    this.#add({ kind: 'set', v, t })
    this.value = v
    return this
  }
  cancelScheduledValues(t: number) {
    if (!Number.isFinite(t) || t < 0) throw new RangeError('bad time')
    this.events.push({ kind: 'cancel', v: Number.NaN, t })
    this.#plan = this.#plan.filter((e) => e.t < t)
    return this
  }
}

class FakeNode {
  readonly ctx: FakeContext
  readonly outputs: FakeNode[] = []
  /** Every connection to a node again, with the output it leaves by and the input it joins (0 where none was named). */
  readonly links: { to: FakeNode; output: number; input: number }[] = []
  constructor(ctx: FakeContext) { this.ctx = ctx; ctx.nodes.push(this) }
  /** What this node modulates (a connection to an AudioParam, not to a node). */
  readonly drives: FakeParam[] = []
  connect(n: FakeNode | FakeParam, output = 0, input = 0): undefined {
    if (n instanceof FakeParam) this.drives.push(n)
    else { this.outputs.push(n); this.links.push({ to: n, output, input }) }
    return undefined // older WebKit returns nothing: chains must not be relied on
  }
  disconnect() { this.outputs.length = 0; this.links.length = 0 }
}
/** What a node joins, by identity: a failed deepEqual over nodes would print the whole graph, which takes all the memory there is. */
const joins = (n: FakeNode, to: readonly FakeNode[], why = 'joins'): void =>
  assert.ok(n.outputs.length === to.length && to.every((x, i) => n.outputs[i] === x), `${why}: ${n.outputs.map((o) => o.constructor.name).join(', ') || 'nothing'}, not ${to.map((o) => o.constructor.name).join(', ') || 'nothing'}`)
/** Asserts that what `p` plays from `from` to `to` never moves by more than `most` in a millisecond: no step, no click. */
const unbroken = (p: FakeParam, from: number, to: number, most: number, why = ''): void => {
  let last = p.at(from)
  for (let t = from + 0.001; t <= to; t += 0.001) {
    const v = p.at(t)
    assert.ok(Math.abs(v - last) <= most, `${why} steps from ${last} to ${v} at ${t.toFixed(3)} s`)
    last = v
  }
}
/** A node's channel settings, where the graph set any (every real node has them; the fakes keep only what was set). */
const channelsOf = (n: FakeNode) => { const c = n as unknown as { channelCount?: number; channelCountMode?: string; channelInterpretation?: string }; return [c.channelCount, c.channelCountMode, c.channelInterpretation] }
/**
 * The context's output. It says how many channels it has only when FakeContext.six is set (an older engine says
 * nothing), takes no more than it has, and takes none at all when `stubborn`.
 */
class FakeOutput extends FakeNode {
  static stubborn = false
  maxChannelCount?: number
  channelInterpretation = 'speakers'
  #count = 2
  get channelCount(): number { return this.#count }
  set channelCount(n: number) {
    if (FakeOutput.stubborn || !(n >= 1 && n <= (this.maxChannelCount ?? 2))) throw new Error('IndexSizeError: the channel count is outside the output\'s own')
    this.#count = n
  }
}
/** Channels joined into one stream and split out of one (a surround output), present only when FakeContext.six is set. */
class FakeMerger extends FakeNode {
  readonly ways: number
  constructor(ctx: FakeContext, ways: number) { super(ctx); this.ways = ways }
}
class FakeSplitter extends FakeNode {
  readonly ways: number
  constructor(ctx: FakeContext, ways: number) { super(ctx); this.ways = ways }
}
class FakeGain extends FakeNode { gain = new FakeParam(1) }
class FakeBiquad extends FakeNode { type = 'lowpass'; frequency = new FakeParam(350); detune = new FakeParam(0); Q = new FakeParam(1); gain = new FakeParam(0) }
class FakeCompressor extends FakeNode { reduction = 0; threshold = new FakeParam(-24); knee = new FakeParam(30); ratio = new FakeParam(12); attack = new FakeParam(0.003); release = new FakeParam(0.25) }
/** The meter's node, present only when FakeContext.meter is set: a reading hands out `heard`. */
class FakeAnalyser extends FakeNode {
  fftSize = 2048; smoothingTimeConstant = 0.8
  heard = new Float32Array(0)
  getFloatTimeDomainData(out: Float32Array) {
    assert.equal(out.length, this.fftSize, 'a reading takes in as many samples as the node was told to keep')
    out.fill(0)
    out.set(this.heard.subarray(0, out.length))
  }
}
class FakePanner extends FakeNode {
  panningModel = 'equalpower'; distanceModel = 'inverse'; refDistance = 1; rolloffFactor = 1; maxDistance = 10000
  positionX = new FakeParam(0); positionY = new FakeParam(0); positionZ = new FakeParam(0)
  orientationX = new FakeParam(1); orientationY = new FakeParam(0); orientationZ = new FakeParam(0)
}
class FakeSource extends FakeNode {
  started = -1; offset = 0; stopped = -1
  onended: (() => void) | null = null
  start(when = 0, offset = 0) {
    if (this.started >= 0) throw new Error('InvalidStateError: start twice')
    this.started = when; this.offset = offset
  }
  stop(when = 0) {
    if (this.started < 0) throw new Error('InvalidStateError: stop before start')
    this.stopped = when
  }
}
class FakeOsc extends FakeSource { frequency = new FakeParam(440); wave: unknown = null; setPeriodicWave(w: unknown) { this.wave = w } }
class FakeBufferSource extends FakeSource { buffer: FakeBuffer | null = null; loop = false; playbackRate = new FakeParam(1) }
class FakeBuffer {
  readonly channels: Float32Array[]; readonly length: number; readonly sampleRate: number
  constructor(len: number, rate: number, channels = 1) {
    if (rate < 22050) throw new Error('NotSupportedError: older WebKit rejects low buffer rates')
    this.channels = Array.from({ length: channels }, () => new Float32Array(len)); this.length = len; this.sampleRate = rate
  }
  get data() { return this.channels[0] }
  get duration() { return this.length / this.sampleRate }
  getChannelData(channel = 0) {
    assert.ok(channel < this.channels.length, 'IndexSizeError: no such channel')
    return this.channels[channel]
  }
}
class ParamListener {
  positionX = new FakeParam(0); positionY = new FakeParam(0); positionZ = new FakeParam(0)
  forwardX = new FakeParam(0); forwardY = new FakeParam(0); forwardZ = new FakeParam(-1)
  upX = new FakeParam(0); upY = new FakeParam(1); upZ = new FakeParam(0)
}
class LegacyListener {
  readonly positions: number[][] = []
  readonly orientations: number[][] = []
  setPosition(x: number, y: number, z: number) { float(x); float(y); float(z); this.positions.push([x, y, z]) }
  setOrientation(...v: number[]) { v.forEach(float); this.orientations.push(v) }
}
/** A panner without position AudioParams (older engines): only setPosition(). */
class LegacyPanner extends FakeNode {
  panningModel = 'equalpower'; distanceModel = 'inverse'; refDistance = 1; rolloffFactor = 1; maxDistance = 10000
  readonly positions: number[][] = []
  setPosition(x: number, y: number, z: number) { float(x); float(y); float(z); this.positions.push([x, y, z]) }
}

/** A convolver (the room's tail), present only when FakeContext.reverb is set: the default graph stays dry. */
class FakeConvolver extends FakeNode {
  normalize = true
  /** Set to refuse every impulse, as an engine with a rule of its own might. */
  static refuse = false
  #buffer: FakeBuffer | null = null
  get buffer(): FakeBuffer | null { return this.#buffer }
  /** As every browser does: an impulse at any rate but the context's own is refused outright (a source would resample). */
  set buffer(b: FakeBuffer | null) {
    if (b && (FakeConvolver.refuse || b.sampleRate !== this.ctx.sampleRate)) throw new Error(`NotSupportedError: the buffer sample rate of ${b.sampleRate} does not match the context rate of ${this.ctx.sampleRate} Hz`)
    this.#buffer = b
  }
}
/** A delay line (a car's echo off a facade), present only when FakeContext.delays is set. */
class FakeDelay extends FakeNode {
  delayTime = new FakeParam(0)
  readonly max: number
  constructor(ctx: FakeContext, max: number) { super(ctx); this.max = max }
}
/** A MediaStream source (a peer's voice), present only when FakeContext.streams is set. */
class FakeStreamSource extends FakeNode {
  readonly stream: unknown
  constructor(ctx: FakeContext, stream: unknown) { super(ctx); this.stream = stream }
}

class FakeContext {
  static instances: FakeContext[] = []
  static legacy = false
  static legacyPanners = false
  /** Newer engines only: a ConvolverNode, a MediaStreamAudioSourceNode. Off by default, so every existing count is exact. */
  static reverb = false
  static streams = false
  static delays = false
  /** The output's channels, 0: it does not say (two, as ever). `bare`: it has them, but no node to join or split them. */
  static six = 0
  static bare = false
  /** An AnalyserNode (the level meter). Off by default, so every existing count is exact. */
  static meter = false
  state: 'suspended' | 'running' | 'closed' | 'interrupted' = 'suspended'
  currentTime = 0
  readonly sampleRate = 48000
  readonly nodes: FakeNode[] = []
  readonly destination: FakeNode
  readonly listener: ParamListener | LegacyListener
  readonly calls: string[] = []
  readonly options: unknown
  createConvolver?: () => FakeConvolver
  createMediaStreamSource?: (stream: unknown) => FakeStreamSource
  createDelay?: (max?: number) => FakeDelay
  createChannelMerger?: (ways?: number) => FakeMerger
  createChannelSplitter?: (ways?: number) => FakeSplitter
  createAnalyser?: () => FakeAnalyser
  constructor(options?: unknown) {
    FakeContext.instances.push(this)
    this.options = options
    const output = new FakeOutput(this)
    this.destination = output
    if (FakeContext.six) output.maxChannelCount = FakeContext.six
    if (FakeContext.six && !FakeContext.bare) {
      this.createChannelMerger = (ways = 6) => new FakeMerger(this, ways)
      this.createChannelSplitter = (ways = 6) => new FakeSplitter(this, ways)
    }
    this.listener = FakeContext.legacy ? new LegacyListener() : new ParamListener()
    if (FakeContext.reverb) this.createConvolver = () => new FakeConvolver(this)
    if (FakeContext.streams) this.createMediaStreamSource = (stream: unknown) => new FakeStreamSource(this, stream)
    if (FakeContext.delays) this.createDelay = (max = 1) => new FakeDelay(this, max)
    if (FakeContext.meter) this.createAnalyser = () => new FakeAnalyser(this)
  }
  resume() { this.calls.push('resume'); if (this.state !== 'closed') this.state = 'running'; return Promise.resolve() }
  suspend() { this.calls.push('suspend'); if (this.state !== 'closed') this.state = 'suspended'; return Promise.resolve() }
  close() { this.calls.push('close'); this.state = 'closed'; return Promise.resolve() }
  createGain() { return new FakeGain(this) }
  createBiquadFilter() { return new FakeBiquad(this) }
  createDynamicsCompressor() { return new FakeCompressor(this) }
  createPanner() { return FakeContext.legacyPanners ? new LegacyPanner(this) : new FakePanner(this) }
  createOscillator() { return new FakeOsc(this) }
  createBufferSource() { return new FakeBufferSource(this) }
  createBuffer(channels: number, len: number, rate: number) { return new FakeBuffer(len, rate, channels) }
  /** Every buffer decoded (the bytes given, which the real call detaches); fewer than 44 bytes is not audio. */
  readonly decoded: ArrayBuffer[] = []
  decodeAudioData(bytes: ArrayBuffer) {
    this.decoded.push(bytes)
    if (bytes.byteLength < 44) return Promise.reject(new DOMException('Unable to decode audio data', 'EncodingError'))
    return Promise.resolve(new FakeBuffer((bytes.byteLength - 44) / 2, 24000))
  }
  createPeriodicWave(real: Float32Array, imag: Float32Array) {
    assert.equal(real.length, imag.length)
    return { real, imag }
  }
  of<T extends FakeNode>(type: new (ctx: FakeContext, ...rest: never[]) => T): T[] {
    return this.nodes.filter((n): n is T => n instanceof type)
  }
}

interface FakeDocument extends EventTarget { hidden: boolean }

const g = globalThis as unknown as Record<string, unknown>

function withFakes(fn: (doc: FakeDocument) => void | Promise<void>, legacy = false): () => Promise<void> {
  return async () => {
    const saved = { AudioContext: g.AudioContext, PannerNode: g.PannerNode, document: g.document }
    FakeContext.instances = []
    FakeContext.legacy = legacy
    const doc = Object.assign(new EventTarget(), { hidden: false })
    g.AudioContext = FakeContext
    g.PannerNode = FakePanner
    g.document = doc
    try { await fn(doc) } finally {
      g.AudioContext = saved.AudioContext
      g.PannerNode = saved.PannerNode
      g.document = saved.document
      FakeContext.legacy = false
      FakeContext.legacyPanners = false
      FakeContext.reverb = false
      FakeContext.streams = false
      FakeContext.delays = false
      FakeContext.six = 0
      FakeContext.bare = false
      FakeContext.meter = false
      FakeOutput.stubborn = false
    }
  }
}

interface VoiceView {
  car: number; fading: boolean
  pan: { node: FakePanner }
  freq: { param: FakeParam }; engineGain: { param: FakeParam }; tyreGain: { param: FakeParam }; engineCut: { param: FakeParam }
}
interface GraphView {
  babbleJob: unknown
  voices: VoiceView[]; beds: { gain: { param: FakeParam }; pan: { node: FakePanner } }[]
  cabin: { param: FakeParam }; master: { param: FakeParam }; aside: { param: FakeParam }
  tones: Record<'ew' | 'ns', { gain: FakeGain; source: FakeBufferSource | null; envelope: FakeGain | null; on: boolean }>
  tonePan: { node: FakePanner }
}
const graphOf = (s: Soundscape) => (s as unknown as { graph: GraphView }).graph
/** One of the sky's voices (audio.ts SkyVoice). */
interface SkyView {
  pan: { node: FakePanner; out: FakeNode }; input: FakeBiquad; cut: { param: FakeParam }; gain: { param: FakeParam }
  late: { param: FakeParam } | null; ground: { param: FakeParam } | null; above: { param: FakeParam } | null; send: { param: FakeParam } | null
  source: FakeBufferSource | null; rate: { param: FakeParam } | null; id: number; kind: number; fading: boolean; out: FakeGain; plugged: boolean
}
const skyOf = (s: Soundscape) => (s as unknown as { graph: { sky: SkyView[] } }).graph.sky
/** What is worked out a little a pass (audio.ts Works): the noise of a room for two ears, and the sky's sounds. */
interface WorksView { ears: readonly [Float32Array, Float32Array] | null; loops: (FakeBuffer | null)[]; job: unknown }
const worksOf = (s: Soundscape) => (s as unknown as { graph: { works: WorksView } }).graph.works
const ctxOf = () => FakeContext.instances[FakeContext.instances.length - 1]

function frame(over: Partial<AudioFrame> = {}): AudioFrame {
  return {
    dt: 1 / 60,
    listener: { x: 200, y: 1.7, z: 205, yaw: 0, pitch: 0 },
    cars: [],
    crowd: { near: 80, waiting: 40, crossing: 20 },
    daylight: 1,
    walk: { ew: false, ns: false },
    intersection: { x: 200, z: 200 },
    interior: false,
    ...over,
  }
}

/** Advances the fake audio clock and runs one control pass. */
function tick(s: Soundscape, f: AudioFrame, seconds = f.dt): void {
  ctxOf().currentTime += seconds
  s.update(f)
}

test('without Web Audio the soundscape is inert and says so', () => {
  assert.equal(typeof g.AudioContext, 'undefined', 'Node has no Web Audio')
  const s = new Soundscape()
  assert.deepEqual(s.status(), { state: 'unsupported', voices: 0, hrtf: false, volume: 0.8 })
  s.unlock()
  s.update(frame({ cars: [car(200, 210, 10)] }))
  s.setEnabled(false)
  s.setVolume(0.3)
  s.dispose()
  assert.equal(s.status().state, 'unsupported')
})

test("the kind of output is asked of the browser when the context is made: the steady one is a video's", withFakes(() => {
  const steady = new Soundscape()
  steady.setOutputKind('steady')
  assert.equal(steady.probe().kind, 'steady', 'said before the first gesture too')
  steady.unlock()
  assert.deepEqual(ctxOf().options, { latencyHint: 'playback' })
  assert.equal(steady.probe().kind, 'steady')
  // Said after the context is made, it changes nothing that plays: one context, the hint it was made with.
  steady.setOutputKind('quick')
  steady.unlock()
  assert.equal(FakeContext.instances.length, 1)
  assert.deepEqual(ctxOf().options, { latencyHint: 'playback' })
  // Untold, and told anything else: quick, as before.
  const plain = new Soundscape()
  assert.equal(plain.probe().kind, 'quick')
  plain.setOutputKind('loud' as unknown as 'quick')
  plain.unlock()
  assert.deepEqual(FakeContext.instances[1].options, { latencyHint: 'balanced' })
}))

test('a shared output is of the kind the soundscape that opens it asks for', withFakes(() => {
  const share = sharedAudioContext()
  const p1 = new Soundscape({ context: share, space: 'head' })
  const p2 = new Soundscape({ context: share, space: 'head' })
  p1.setOutputKind('steady')
  p2.setOutputKind('steady')
  p1.unlock()
  p2.unlock()
  assert.equal(FakeContext.instances.length, 1, 'one output for both')
  assert.deepEqual(ctxOf().options, { latencyHint: 'playback' })
  p1.dispose()
  p2.dispose()
  // Asked nothing, a shared output is quick, as before.
  const plain = sharedAudioContext()
  plain.acquire()
  assert.deepEqual(FakeContext.instances[1].options, { latencyHint: 'balanced' })
  plain.release()
}))

test('nothing is created before the gesture; unlock builds one HRTF graph and is idempotent', withFakes(() => {
  const s = new Soundscape()
  assert.equal(s.status().state, 'locked')
  s.update(frame({ cars: [car(200, 210, 10)] }))
  assert.equal(FakeContext.instances.length, 0, 'no AudioContext before a user gesture')
  s.unlock()
  s.unlock()
  assert.equal(FakeContext.instances.length, 1)
  const ctx = ctxOf()
  assert.deepEqual(ctx.options, { latencyHint: 'balanced' })
  assert.deepEqual(s.status(), { state: 'running', voices: 0, hrtf: true, volume: 0.8 })
  const panners = ctx.of(FakePanner)
  assert.equal(panners.length, pannersOf(VOICE.count, MURMUR.sources), 'cars (the engine and the exhaust of each), beds, the air, the sky, walk tones, cues, speech')
  const airs = new Set<FakeNode>((graphOf(s) as unknown as { air: { pan: { node: FakeNode } }[] }).air.map((a) => a.pan.node))
  assert.equal(airs.size, AIRS)
  // The air has no place to be heard at: its panners only weigh left against right.
  for (const p of panners) { assert.equal(p.panningModel, airs.has(p) ? 'equalpower' : 'HRTF'); assert.equal(p.distanceModel, 'inverse') }
  assert.equal(ctx.of(FakeOsc).length, VOICE.count * 3, 'an engine, an exhaust and a whine a voice')
  for (const o of ctx.of(FakeOsc)) assert.ok(o.started >= 0 && o.wave !== null)
  assert.equal(ctx.of(FakeBufferSource).length, VOICE.count + AIRS, 'the babble renders after the gesture, not inside it')
  // One babble chunk per control pass, then the beds start looping the finished buffer.
  let passes = 0
  while (graphOf(s).babbleJob) {
    assert.equal(ctx.of(FakeBufferSource).length, VOICE.count + AIRS)
    tick(s, frame())
    passes++
    assert.ok(passes < 1000, 'babble never finished')
  }
  assert.ok(passes > 20, `spread over ${passes} frames`)
  const loops = ctx.of(FakeBufferSource)
  assert.equal(loops.length, VOICE.count + AIRS + MURMUR.sources, 'tone sources are made per walk phase, not up front')
  const beds = loops.slice(VOICE.count + AIRS)
  const expected = new Float32Array(SYNTH_RATE * MURMUR.seconds)
  renderBabble(expected, SYNTH_RATE, 0xb4bb1e)
  for (const b of beds) assert.deepEqual(b.buffer!.data, expected)
  assert.equal(new Set(beds.map((b) => b.playbackRate.value)).size, MURMUR.sources, 'beds drift against each other')
  assert.equal(s.status().voices, MURMUR.sources)
  for (const b of loops) {
    assert.ok(b.loop && b.started >= 0 && b.buffer !== null)
    assert.ok(b.offset >= 0 && b.offset < b.buffer!.length / b.buffer!.sampleRate, 'start offset inside the buffer')
  }
  // Everything reaches the destination, but for the voices no car has taken and nothing in the sky: a browser works a
  // source out for as long as anything is there to take it, so theirs join the city with what they are given.
  const reaches = (n: FakeNode, seen = new Set<FakeNode>()): boolean => n === ctx.destination || (!seen.has(n) && (seen.add(n), n.outputs.some((o) => reaches(o, seen))))
  const cars = new Set<FakeNode>((graphOf(s) as unknown as { voices: { pan: { node: FakeNode }; tail: { node: FakeNode }; sources: FakeNode[] }[] }).voices.flatMap((v) => [v.pan.node, v.tail.node, ...v.sources]))
  assert.equal(cars.size, VOICE.count * (2 + 3 + 1), 'two places, three oscillators and the hiss a voice')
  const above = new Set<FakeNode>(skyOf(s).map((v) => v.pan.node))
  assert.equal(above.size, GRADES[0].sky)
  for (const n of above) assert.equal(reaches(n), false, 'an empty sky sounds for nobody')
  const all = [...panners.filter((p) => !above.has(p)), ...ctx.of(FakeOsc), ...loops]
  for (const n of all) assert.equal(reaches(n), !cars.has(n), `${n.constructor.name} ${cars.has(n) ? 'sounds for nobody' : 'is not connected'}`)
  tick(s, frame({ cars: Array.from({ length: VOICE.count }, (_, i) => car(200, 210 + i, 8)) }))
  for (const n of all) assert.ok(reaches(n), `${n.constructor.name} is not connected`)
  s.dispose()
}))

test('murmur beds swell in from silence when their loops start (no click at mid-waveform offsets)', withFakes(() => {
  const s = new Soundscape()
  s.unlock()
  const ctx = ctxOf()
  // The crowd is busy from the first frame, so the bed gains follow it while the babble still renders.
  while (graphOf(s).babbleJob) tick(s, frame())
  const gv = graphOf(s)
  const loops = ctx.of(FakeBufferSource).slice(VOICE.count + AIRS)
  assert.equal(loops.length, MURMUR.sources)
  for (let i = 0; i < MURMUR.sources; i++) {
    const events = gv.beds[i].gain.param.events
    const start = loops[i].started
    const k = events.findIndex((e) => e.kind === 'set')
    assert.ok(k >= 0, `bed ${i} gain is not reset when its loop starts`)
    assert.equal(events[k].v, 0)
    near(events[k].t, start, 1e-9, 'reset at the loop start')
    assert.ok(events.slice(0, k).some((e) => e.kind === 'target' && e.v > 0.01), 'the gain was up before the loop existed')
    const after = events.slice(k + 1)
    assert.ok(after.length > 0 && after.every((e) => e.kind === 'target'), 'then it only glides')
    assert.ok(after[0].tau! >= 0.2 && after[0].v > 0, 'a slow swell')
  }
  s.dispose()
}))

test('cars are voiced where they are, at the gearbox pitch, and the listener follows the camera', withFakes(() => {
  const s = new Soundscape()
  s.unlock()
  while (graphOf(s).babbleJob) tick(s, frame())
  const cars = [car(210, 205, 11, Math.PI / 2), car(200, 600, 10), car(195, 195, 0, Math.PI)]
  const listener = { x: 200, y: 1.7, z: 205, yaw: 0.4, pitch: -0.1 }
  for (let i = 0; i < 30; i++) tick(s, frame({ cars, listener }))
  const gv = graphOf(s)
  const voiced = gv.voices.filter((v) => v.car >= 0).map((v) => v.car).sort()
  assert.deepEqual(voiced, [0, 2], 'the far car is not voiced')
  const v = gv.voices.find((x) => x.car === 0)!
  const scale = carTimbre(0)
  let gear = 0
  gear = selectGear(11, gear, scale)
  const doppler = dopplerFactor(210 + VOICE.nose, 205, 11, 0, 200, 205, 0, 0)
  near(v.freq.param.target, engineRpm(11, gear, scale) * ENGINE.fundamental * scale * doppler, 0.01 * v.freq.param.target)
  assert.ok(doppler < 1, 'driving away from the listener: flatter')
  near(v.pan.node.positionX.target, 210 + VOICE.nose, 0.02)
  near(v.pan.node.positionY.target, VOICE.height, 1e-9)
  near(v.pan.node.positionZ.target, 205, 0.02)
  assert.ok(v.engineGain.param.target > 0 && v.tyreGain.param.target > 0)
  const idle = gv.voices.find((x) => x.car === 2)!
  const idleHz = ENGINE.idleRpm * ENGINE.fundamental * carTimbre(2)
  near(idle.freq.param.target, idleHz, idleHz * 0.006) // ±0.5 % engine wobble
  near(idle.tyreGain.param.target, 0, 1e-9)
  const l = ctxOf().listener as ParamListener
  const b = new Float32Array(6)
  listenerBasis(listener.yaw, listener.pitch, b)
  near(l.positionX.target, 200, 1e-9); near(l.positionY.target, 1.7, 1e-6); near(l.positionZ.target, 205, 1e-9)
  near(l.forwardX.target, b[0], 1e-6); near(l.forwardY.target, b[1], 1e-6); near(l.forwardZ.target, b[2], 1e-6)
  near(l.upX.target, b[3], 1e-6); near(l.upY.target, b[4], 1e-6); near(l.upZ.target, b[5], 1e-6)
  // The murmur is up in daylight with people about, on the beds' sidewalk positions.
  for (const bed of gv.beds) assert.ok(bed.gain.param.target > 0.01)
  const layout = new Float32Array(8)
  murmurLayout(200, 205, layout)
  near(gv.beds[0].pan.node.positionX.target, layout[0], 1e-6)
  near(gv.beds[0].pan.node.positionZ.target, layout[1], 1e-6)
  assert.equal(s.status().voices, 2 + MURMUR.sources)
  s.dispose()
}))

test('a reassigned voice fades out before it switches car: gains only ever jump while silent', withFakes(() => {
  const s = new Soundscape()
  s.unlock()
  const cars = [car(200, 225, 8), car(200, 228, 8), car(200, 231, 8), car(200, 234, 8), car(200, 237, 8)]
  for (let i = 0; i < 60; i++) tick(s, frame({ cars }))
  const gv = graphOf(s)
  assert.equal(gv.voices.filter((v) => v.car >= 0).length, 5)
  const outgoing = gv.voices.find((v) => v.car === 4)!
  cars.push(car(200, 207, 12))
  tick(s, frame({ cars }))
  assert.ok(outgoing.fading, 'the quietest voice starts fading')
  assert.equal(outgoing.car, 4, 'and keeps its old car until silent')
  near(outgoing.engineGain.param.target, 0, 1e-12)
  const last = outgoing.engineGain.param.events[outgoing.engineGain.param.events.length - 1]
  assert.equal(last.kind, 'target', 'a ramp, not a jump')
  tick(s, frame({ cars }), 0.05)
  assert.equal(outgoing.car, 4, 'not switched mid-fade')
  tick(s, frame({ cars }), 0.2)
  assert.equal(outgoing.car, 5, 'switched once silent')
  assert.ok(outgoing.engineGain.param.target > 0, 'and fades in on the new car')
  for (let i = 0; i < 30; i++) tick(s, frame({ cars }))
  // Click-free invariant over the whole run: no level of a voice ever steps, and the one that changed car was silent as it did.
  for (const v of gv.voices) for (const p of [v.engineGain.param, v.tyreGain.param]) unbroken(p, 0, ctxOf().currentTime + 1, 0.02, 'a level')
  const taken = outgoing.freq.param.events.filter((e) => e.kind === 'cancel').at(-1)!.t
  assert.ok(outgoing.engineGain.param.at(taken - 1e-6) < 1e-3, 'the pitch jumps to the new car in silence')
  s.dispose()
}))

test('inside the car: the exterior is muffled and the own engine sits ahead of the listener', withFakes(() => {
  const s = new Soundscape()
  s.unlock()
  const listener = { x: 300, y: 1.2, z: 300, yaw: Math.PI, pitch: 0 }
  const cars = [car(300, 300.5, 9, 0, true), car(310, 320, 9, Math.PI)]
  for (let i = 0; i < 20; i++) tick(s, frame({ cars, listener, interior: false }))
  const gv = graphOf(s)
  near(gv.cabin.param.target, CABIN.open, 1e-9)
  const other = gv.voices.find((v) => v.car === 1)!
  const outsideGain = other.engineGain.param.target
  for (let i = 0; i < 20; i++) tick(s, frame({ cars, listener, interior: true }))
  near(gv.cabin.param.target, CABIN.cutoff, 1e-9)
  near(other.engineGain.param.target, outsideGain * CABIN.outside, outsideGain * 0.05)
  const own = gv.voices.find((v) => v.car === 0)!
  near(own.pan.node.positionX.target, 300, 0.02)
  near(own.pan.node.positionZ.target, 300 + CABIN.engineBay, 0.02)
  // Co-moving with the listener: no Doppler on the own engine.
  const scale = carTimbre(0)
  near(own.freq.param.target, engineRpm(9, selectGear(9, 0, scale), scale) * ENGINE.fundamental * scale, 0.01 * own.freq.param.target)
  // Doppler on the other car uses the driven car's velocity as the listener's.
  const ox = 310 + Math.sin(Math.PI) * VOICE.nose, oz = 320 + Math.cos(Math.PI) * VOICE.nose
  const expected = dopplerFactor(ox, oz, Math.sin(Math.PI) * 9, Math.cos(Math.PI) * 9, 300, 300, 0, 9)
  assert.ok(expected > 1.04, 'closing at 18 m/s')
  const s1 = carTimbre(1)
  near(other.freq.param.target, engineRpm(9, selectGear(9, 0, s1), s1) * ENGINE.fundamental * s1 * expected, 0.01 * other.freq.param.target)
  s.dispose()
}))

test('walk tones: a fresh loop per walk phase at the intersection, stopped with a fade', withFakes(() => {
  const s = new Soundscape()
  s.unlock()
  const gv = graphOf(s)
  const ctx = ctxOf()
  while (graphOf(s).babbleJob) tick(s, frame())
  tick(s, frame({ walk: { ew: false, ns: true }, intersection: { x: 240, z: 200 } }))
  const t = gv.tones.ns
  assert.ok(t.on && t.source)
  const src = t.source!
  assert.equal(src.loop, true)
  assert.equal(src.buffer!.length, signalToneLength('ns', SYNTH_RATE))
  assert.ok(src.started > ctx.currentTime - 1e-9)
  near(t.gain.gain.target, APS.level, 1e-9)
  const env = t.envelope!
  assert.ok(src.outputs.includes(env) && env.outputs.includes(t.gain), 'source → phase envelope → shared level')
  near(env.gain.value, 1, 1e-12)
  near(gv.tonePan.node.positionX.target, 240, 1e-9)
  near(gv.tonePan.node.positionY.target, APS.height, 1e-9)
  assert.equal(gv.tones.ew.on, false)
  assert.equal(s.status().voices, MURMUR.sources + 1)
  for (let i = 0; i < 10; i++) tick(s, frame({ walk: { ew: false, ns: true } }))
  assert.equal(t.source, src, 'one source per phase')
  tick(s, frame({ walk: { ew: false, ns: false } }))
  assert.equal(t.on, false)
  assert.ok(src.stopped > ctx.currentTime, 'stops after the fade')
  const lastEv = env.gain.events[env.gain.events.length - 1]
  assert.equal(lastEv.kind, 'target')
  assert.equal(lastEv.v, 0)
  assert.ok((src.stopped - lastEv.t) / lastEv.tau! >= 7, 'the tail is silent (≤ −60 dB) before it stops')
  tick(s, frame({ walk: { ew: true, ns: false } }))
  assert.ok(gv.tones.ew.on && gv.tones.ew.source !== src)
  assert.equal(gv.tones.ew.source!.buffer!.length, signalToneLength('ew', SYNTH_RATE))
  s.dispose()
}))

test('walk tones: a phase restarting inside the previous tail neither revives nor cuts it', withFakes(() => {
  const s = new Soundscape()
  s.unlock()
  const gv = graphOf(s)
  const t = gv.tones.ns
  tick(s, frame({ walk: { ew: false, ns: true } }))
  const first = t.source!, firstEnv = t.envelope!
  tick(s, frame({ walk: { ew: false, ns: false } }))
  // A clock jump turns the same walk phase back on 0.1 s later, while the first loop is still fading.
  tick(s, frame({ walk: { ew: false, ns: true } }), 0.1)
  assert.ok(t.on && t.source !== first && t.envelope !== firstEnv, 'a new loop on its own envelope')
  assert.ok(first.stopped > ctxOf().currentTime, 'the old tail keeps fading until its stop')
  const tail = firstEnv.gain.events
  assert.equal(tail.length, 1)
  assert.equal(tail[0].kind, 'target')
  assert.equal(tail[0].v, 0)
  for (let i = 0; i < 20; i++) tick(s, frame({ walk: { ew: false, ns: true } }))
  assert.equal(firstEnv.gain.events.length, 1, 'nothing brings the fading tail back up')
  // The shared level never jumps and never drops to silence: it only follows the cabin muffling.
  for (const e of t.gain.gain.events) { assert.equal(e.kind, 'target'); assert.ok(e.v > 0) }
  s.dispose()
}))

test('where the listener has no AudioParams it stays put, and every sound is placed against the head, so nothing steps with the picture', withFakes(() => {
  const s = new Soundscape()
  s.unlock()
  const ctx = ctxOf(), l = ctx.listener as LegacyListener
  assert.ok(l instanceof LegacyListener)
  const pose = { x: 200, y: 2, z: 205, yaw: 0.4, pitch: 0.1 }
  const cars = [car(212, 207, 8, Math.PI / 2)]
  const relative = (): number[] => {
    const out = { x: 0, y: 0, z: 0 }
    const basis = new Float32Array(6)
    listenerBasis(pose.yaw, pose.pitch, basis)
    toHeadSpace(basis, pose.x, pose.y, pose.z, cars[0].x + VOICE.nose, VOICE.height, cars[0].z, out)
    return [out.x, out.y, out.z]
  }
  tick(s, frame({ cars, listener: { ...pose } }))
  const v = graphOf(s).voices.find((x) => x.car === 0)!
  const place = [v.pan.node.positionX, v.pan.node.positionY, v.pan.node.positionZ]
  for (let i = 0; i < 3; i++) near(place[i].target, relative()[i], 0.02)
  // A walk and a turn move the sounds, along lines; the listener is told once, and never again.
  for (let i = 0; i < 20; i++) {
    pose.x += 0.02; pose.yaw += 0.01
    tick(s, frame({ cars, listener: { ...pose } }))
  }
  for (let i = 0; i < 3; i++) near(place[i].target, relative()[i], 0.02)
  assert.equal(place[0].events.at(-1)!.kind, 'line')
  assert.deepEqual([l.positions, l.orientations], [[[0, 0, 0]], [[0, 0, -1, 0, 1, 0]]])
  assert.equal(s.speakers, 2, 'two channels still, through the panners')
  s.dispose()
}, true))

test('legacy panners (no position AudioParams) are placed through setPosition()', withFakes(() => {
  FakeContext.legacyPanners = true
  const s = new Soundscape()
  s.unlock()
  const ctx = ctxOf()
  const panners = ctx.of(LegacyPanner)
  assert.equal(panners.length, pannersOf(VOICE.count, MURMUR.sources), 'cars, beds, walk tones, cues, speech')
  const cars = [car(210, 205, 8, Math.PI / 2)]
  for (let i = 0; i < 5; i++) tick(s, frame({ cars, walk: { ew: true, ns: false }, intersection: { x: 240, z: 200 } }))
  const gv = graphOf(s) as unknown as { voices: { car: number; pan: { node: LegacyPanner } }[]; beds: { pan: { node: LegacyPanner } }[]; tonePan: { node: LegacyPanner } }
  const voice = gv.voices.find((v) => v.car === 0)!
  // Every panner that sounds has been placed (idle car voices are silent and need no position).
  for (const p of [voice.pan.node, ...gv.beds.map((b) => b.pan.node), gv.tonePan.node]) assert.ok(p.positions.length >= 1, 'placed')
  const at = voice.pan.node.positions.at(-1)!
  near(at[0], 210 + VOICE.nose, 0.02); near(at[1], VOICE.height, 1e-9); near(at[2], 205, 0.02)
  assert.deepEqual(gv.tonePan.node.positions.at(-1), [240, APS.height, 200])
  const layout = new Float32Array(8)
  murmurLayout(200, 205, layout)
  near(gv.beds[1].pan.node.positions.at(-1)![0], layout[2], 1e-4)
  // Dead-banded: a car creeping 1 mm does not call setPosition again.
  const n = voice.pan.node.positions.length
  cars[0] = car(210.001, 205, 0, Math.PI / 2)
  tick(s, frame({ cars }))
  assert.equal(voice.pan.node.positions.length, n)
  s.dispose()
}))

test('automation that needs no sample accuracy runs at k-rate; gains stay a-rate for smooth fades', withFakes(() => {
  const s = new Soundscape()
  s.unlock()
  const ctx = ctxOf()
  // All six of a panner's: one left as it comes has Chromium work the panner out for every sample while anything moves.
  for (const p of ctx.of(FakePanner)) for (const q of [p.positionX, p.positionY, p.positionZ, p.orientationX, p.orientationY, p.orientationZ]) assert.equal(q.automationRate, 'k-rate')
  const l = ctx.listener as ParamListener
  for (const q of [l.positionX, l.positionY, l.positionZ, l.forwardX, l.forwardY, l.forwardZ, l.upX, l.upY, l.upZ]) assert.equal(q.automationRate, 'k-rate')
  for (const f of ctx.of(FakeBiquad)) for (const q of [f.frequency, f.detune, f.Q, f.gain]) assert.equal(q.automationRate, 'k-rate')
  for (const o of ctx.of(FakeOsc)) assert.equal(o.frequency.automationRate, 'k-rate')
  for (const gn of ctx.of(FakeGain)) assert.equal(gn.gain.automationRate, 'a-rate')
  s.dispose()
}))

test('the listener jumps on a camera cut instead of sweeping its forward vector through zero', withFakes(() => {
  const s = new Soundscape()
  s.unlock()
  const l = ctxOf().listener as ParamListener
  const fwd = [l.forwardX, l.forwardY, l.forwardZ, l.upX, l.upY, l.upZ]
  const lastKind = (p: FakeParam) => p.events[p.events.length - 1].kind
  tick(s, frame({ listener: { x: 200, y: 1.7, z: 205, yaw: 0, pitch: 0 } }))
  assert.equal(lastKind(l.positionX), 'set', 'the first pass places the listener, no sweep in from the origin')
  assert.equal(lastKind(l.forwardZ), 'set')
  tick(s, frame({ listener: { x: 200.5, y: 1.7, z: 205, yaw: 0.05, pitch: 0 } }))
  assert.equal(lastKind(l.positionX), 'line', 'ordinary motion goes in a line to where the next pass will find it')
  assert.equal(lastKind(l.forwardX), 'line')
  // Entering a car: the chase camera swings round by ~180° in one frame.
  tick(s, frame({ listener: { x: 200.5, y: 1.7, z: 205, yaw: 0.05 + Math.PI * 0.97, pitch: 0 } }))
  for (const p of fwd) assert.equal(lastKind(p), 'set')
  near(l.forwardZ.value, -Math.cos(0.05 + Math.PI * 0.97), 1e-6)
  tick(s, frame({ listener: { x: 200.5, y: 1.7, z: 205, yaw: 0.1 + Math.PI * 0.97, pitch: 0 } }))
  assert.equal(lastKind(l.forwardX), 'line', 'and in lines again afterwards')
  s.dispose()
}))

test('values beyond single-float range never reach Web Audio (WebIDL float would throw)', withFakes(() => {
  const s = new Soundscape()
  s.unlock()
  const huge = 1e39
  assert.doesNotThrow(() => {
    for (let i = 0; i < 5; i++) {
      tick(s, frame({ cars: [car(huge, 205, 10, 0, true), car(201, 206, 8)], interior: false }))
      tick(s, frame({ cars: [car(200, -huge, 10, 0, true)], interior: true }))
      tick(s, frame({ listener: { x: huge, y: 1.7, z: 205, yaw: 0, pitch: 0 } }))
      tick(s, frame({ intersection: { x: huge, z: 200 }, walk: { ew: true, ns: false } }))
    }
  })
  assert.equal(s.status().state, 'running', 'handled by the guards, not by the failure path')
  s.dispose()
}))

test('an audio stack that throws mid-frame is switched off instead of breaking the frame loop', withFakes(() => {
  const s = new Soundscape()
  s.unlock()
  const ctx = ctxOf()
  tick(s, frame({ cars: [car(200, 210, 10)] }))
  assert.ok(s.chime('critical'), 'a chime still sounding when the stack fails')
  const gv = graphOf(s)
  const v = gv.voices.find((x) => x.car === 0)!
  v.freq.param.setTargetAtTime = v.freq.param.linearRampToValueAtTime = () => { throw new Error('InvalidStateError: something unforeseen') }
  assert.doesNotThrow(() => tick(s, frame({ cars: [car(200, 211, 12)] }), 0.05))
  assert.equal(s.status().state, 'unsupported')
  assert.equal(ctx.state, 'closed')
  for (const src of [...ctx.of(FakeOsc), ...ctx.of(FakeBufferSource)]) assert.ok(src.stopped >= 0)
  assert.doesNotThrow(() => { s.update(frame()); s.unlock(); s.setEnabled(true); s.setVolume(0.5) })
  assert.equal(FakeContext.instances.length, 1, 'no new context after the failure')
  s.dispose()
}))

test('disabled before the first gesture: the context is created but kept asleep', withFakes(() => {
  const s = new Soundscape()
  s.setEnabled(false)
  s.unlock()
  assert.equal(ctxOf().state, 'suspended')
  assert.equal(s.status().state, 'off')
  near(graphOf(s).master.param.value, 0, 1e-12)
  s.setEnabled(true)
  assert.equal(ctxOf().state, 'running')
  near(graphOf(s).master.param.target, volumeToGain(0.8) * 2, 1e-9)
  s.dispose()
}))

test('volume, enable/disable and page visibility', withFakes(async (doc) => {
  const s = new Soundscape()
  s.setVolume(0.5)
  s.unlock()
  const gv = graphOf(s)
  const ctx = ctxOf()
  near(ctx.of(FakeGain).length > 0 ? gv.master.param.value : 0, volumeToGain(0.5) * 2, 1e-9)
  s.setVolume(2)
  assert.equal(s.status().volume, 1)
  near(gv.master.param.target, 2, 1e-9)
  s.setEnabled(false)
  assert.equal(s.status().state, 'off')
  near(gv.master.param.target, 0, 1e-12)
  const before = ctx.of(FakePanner).reduce((n, p) => n + p.positionX.events.length, 0)
  tick(s, frame({ cars: [car(200, 210, 10)] }))
  assert.equal(ctx.of(FakePanner).reduce((n, p) => n + p.positionX.events.length, 0), before, 'no work while off')
  await new Promise((r) => setTimeout(r, 350))
  assert.equal(ctx.state, 'suspended', 'the context sleeps once faded out')
  s.setEnabled(true)
  assert.equal(s.status().state, 'running')
  near(gv.master.param.target, 2, 1e-9)
  doc.hidden = true
  doc.dispatchEvent(new Event('visibilitychange'))
  assert.equal(ctx.state, 'suspended')
  assert.equal(s.status().state, 'suspended')
  s.unlock()
  assert.equal(ctx.state, 'suspended', 'a hidden page stays asleep')
  doc.hidden = false
  doc.dispatchEvent(new Event('visibilitychange'))
  assert.equal(ctx.state, 'running')
  // Re-enabling right after disabling cancels the pending suspend.
  s.setEnabled(false)
  s.setEnabled(true)
  await new Promise((r) => setTimeout(r, 350))
  assert.equal(ctx.state, 'running')
  // An interrupted context (iOS call) reads as suspended until the next gesture resumes it.
  ctx.state = 'interrupted'
  assert.equal(s.status().state, 'suspended')
  s.unlock()
  assert.equal(ctx.state, 'running')
  s.dispose()
}))

test('non-finite input never reaches an AudioParam; the control pass is rate-limited', withFakes(() => {
  const s = new Soundscape()
  s.unlock()
  const bad = Number.NaN
  assert.doesNotThrow(() => {
    for (let i = 0; i < 10; i++) {
      tick(s, frame({ cars: [car(bad, 200, 10), car(201, 206, bad), car(202, 207, 10, bad), car(203, 208, 5, 0, true)], daylight: bad, crowd: { near: bad, waiting: bad, crossing: bad }, intersection: { x: bad, z: 0 } }))
      tick(s, frame({ listener: { x: bad, y: 1, z: 0, yaw: 0, pitch: 0 } }))
      tick(s, frame({ cars: [car(Infinity, 0, 1)], interior: true }))
    }
  })
  // 240 Hz frames: the control pass runs on every ~4th.
  const l = ctxOf().listener as ParamListener
  const n0 = l.positionX.events.length
  for (let i = 0; i < 40; i++) tick(s, frame({ dt: 1 / 240, listener: { x: 200 + i, y: 1.7, z: 205, yaw: 0, pitch: 0 } }))
  const passes = l.positionX.events.length - n0
  assert.ok(passes >= 8 && passes <= 14, `${passes} control passes for 40 frames at 240 Hz`)
  s.dispose()
}))

test('dispose stops every source, closes the context and leaves an inert object', withFakes(() => {
  const s = new Soundscape()
  s.unlock()
  tick(s, frame({ walk: { ew: true, ns: false } }))
  assert.ok(s.chime('success'), 'a chime still sounding when the soundscape goes')
  const ctx = ctxOf()
  s.dispose()
  assert.equal(ctx.state, 'closed')
  for (const src of [...ctx.of(FakeOsc), ...ctx.of(FakeBufferSource)]) assert.ok(src.stopped >= 0, `${src.constructor.name} left running`)
  assert.equal(s.status().state, 'off')
  s.unlock()
  s.update(frame())
  s.setEnabled(true)
  s.setVolume(0.2)
  assert.equal(FakeContext.instances.length, 1, 'no context after dispose')
  s.dispose()
}))

test('a failing audio stack reports unsupported instead of throwing', withFakes(() => {
  const Broken = class { constructor() { throw new Error('NotAllowedError') } }
  g.AudioContext = Broken
  const s = new Soundscape()
  assert.doesNotThrow(() => s.unlock())
  assert.equal(s.status().state, 'unsupported')
  assert.doesNotThrow(() => s.update(frame()))
}))

test('recruitment cue: two soft notes, silent at both ends, bounded', () => {
  const n = cueLength(SYNTH_RATE)
  assert.ok(n > 0.4 * SYNTH_RATE && n < 0.7 * SYNTH_RATE, `${n} samples`)
  const out = new Float32Array(n).fill(9)
  renderCue(SYNTH_RATE, out)
  assert.ok(out.every((v) => Math.abs(v) <= CUE.amplitude + 1e-6))
  assert.ok(Math.abs(out[0]) < 1e-3 && Math.abs(out[n - 1]) < 1e-3, 'no click at either end')
  // Sound in each note, silence in the gap between them.
  const rms = (a: number, b: number) => Math.sqrt(out.slice(Math.round(a * SYNTH_RATE), Math.round(b * SYNTH_RATE)).reduce((t, v) => t + v * v, 0) / ((b - a) * SYNTH_RATE))
  assert.ok(rms(0.03, 0.13) > 0.1 && rms(0.25, 0.45) > 0.1)
  assert.ok(rms(0.165, 0.195) < 1e-3)
})

test('recruitment cue: sounds only while the soundscape runs, where the recruit stands, and is stopped with everything else', withFakes(() => {
  const s = new Soundscape()
  assert.equal(s.cue(200, 210), false, 'locked: no context before a gesture')
  assert.equal(FakeContext.instances.length, 0)
  s.unlock()
  const ctx = ctxOf()
  const cues = (graphOf(s) as unknown as { cues: { pan: { node: FakePanner }; source: FakeBufferSource | null }[] }).cues
  assert.equal(cues.length, CUE.slots)
  for (const bad of [NaN, Infinity, 1e39]) assert.equal(s.cue(bad, 0), false, String(bad))
  const before = ctx.of(FakeBufferSource).length
  assert.equal(s.cue(203, 208), true)
  const shot = ctx.of(FakeBufferSource).at(-1)!
  assert.equal(ctx.of(FakeBufferSource).length, before + 1)
  assert.ok(!shot.loop && shot.started >= 0 && shot.buffer!.length === cueLength(SYNTH_RATE))
  const p = cues.find((c) => c.source === shot)!.pan.node
  assert.deepEqual([p.positionX.target, p.positionY.target, p.positionZ.target], [203, CUE.height, 208])
  assert.equal(s.status().voices, 1)
  // More requests than voices: the one nearest its end is cut for the newest.
  assert.ok(s.cue(210, 210) && s.cue(220, 220))
  assert.ok(shot.stopped >= 0, 'the oldest shot was cut')
  assert.equal(s.status().voices, CUE.slots)
  // Over: no longer counted.
  ctx.currentTime += 1
  assert.equal(s.status().voices, 0)
  // Off: silent, and nothing new starts.
  s.setEnabled(false)
  assert.equal(s.cue(203, 208), false)
  s.setEnabled(true)
  assert.equal(s.cue(203, 208), true)
  const last = ctx.of(FakeBufferSource).at(-1)!
  s.dispose()
  assert.ok(last.stopped >= 0, 'dispose stops a cue that is still sounding')
  assert.equal(s.cue(203, 208), false)
}))

test('check chime: a success arpeggio and a critical chord, silent at both ends, bounded, short, and quieter than the cue as heard', () => {
  const at = (a: number, b: number) => [Math.round(a * SYNTH_RATE), Math.round(b * SYNTH_RATE)] as const
  // The recruitment cue as the ear gets it from the farthest anyone is asked over from: its peak through the panner's
  // inverse distance at AUDIBLE_RADIUS and an equal-power pan's 0.71 an ear. The chime reaches both ears whole.
  const cue = new Float32Array(cueLength(SYNTH_RATE))
  renderCue(SYNTH_RATE, cue)
  const heard = cue.reduce((m, v) => Math.max(m, Math.abs(v)), 0) * distanceGain(AUDIBLE_RADIUS, CUE.refDistance, CUE.rolloff) * Math.SQRT1_2
  assert.ok(heard > 0.07 && heard < 0.09, `the cue at ${AUDIBLE_RADIUS} m: ${heard}`)
  const render = (kind: 'success' | 'critical') => {
    const n = chimeLength(kind, SYNTH_RATE)
    assert.ok(n > 0.3 * SYNTH_RATE && n < 0.6 * SYNTH_RATE, `${kind}: ${n} samples, under 0.6 s`)
    const out = new Float32Array(n).fill(9)
    renderChime(kind, SYNTH_RATE, out)
    assert.ok(Math.abs(out[0]) < 1e-3 && Math.abs(out[n - 1]) < 1e-3, `${kind}: no click at either end`)
    const peak = out.reduce((m, v) => Math.max(m, Math.abs(v)), 0)
    assert.ok(peak * CHIME.level < heard, `${kind}: ${peak * CHIME.level} at the ear, under the recruitment cue's ${heard}`)
    assert.ok(peak * CHIME.level > 0.04, `${kind}: still heard (${peak * CHIME.level})`)
    return { out, peak }
  }
  // The success: three notes in a row, each on its own pitch, a breath of silence between them, bounded by one note.
  const success = render('success')
  assert.ok(success.peak <= CHIME.success.amplitude + 1e-6)
  const [c5, e5, g5] = CHIME.success.notes.map((note) => note[2])
  assert.deepEqual([c5, e5, g5], [523.25, 659.25, 783.99])
  const windows = [at(0.01, 0.08), at(0.11, 0.18), at(0.22, 0.4)]
  windows.forEach((w, i) => {
    const own = power(success.out, SYNTH_RATE, [c5, e5, g5][i], ...w)
    for (const other of [c5, e5, g5].filter((_, k) => k !== i)) assert.ok(own > 20 * power(success.out, SYNTH_RATE, other, ...w), `note ${i + 1} sits on its own pitch`)
  })
  const rms = (a: number, b: number) => Math.sqrt(success.out.slice(...at(a, b)).reduce((t, v) => t + v * v, 0) / ((b - a) * SYNTH_RATE))
  assert.ok(rms(0.0915, 0.0985) < 1e-3 && rms(0.1915, 0.1985) < 1e-3, 'the notes are separate')
  // The critical success: C4, C6 and G6 at once, all three in one window, bounded by the sum of the three notes.
  const critical = render('critical')
  assert.ok(critical.peak <= 3 * CHIME.critical.amplitude + 1e-6)
  const chord = CHIME.critical.notes.map((note) => note[2])
  assert.deepEqual(chord, [261.63, 1046.5, 1567.98])
  assert.ok(CHIME.critical.notes.every((note) => note[0] === 0), 'one chord: every note starts together')
  const w = at(0.02, 0.14)
  const absent = Math.max(power(critical.out, SYNTH_RATE, e5, ...w), power(critical.out, SYNTH_RATE, g5, ...w))
  for (const f of chord) assert.ok(power(critical.out, SYNTH_RATE, f, ...w) > 20 * absent, `${f} Hz is in the chord`)
  // The refusal (a headset's step out of a moving car): two short low notes falling a fourth, under the cue, heard.
  const n = chimeLength('refused', SYNTH_RATE)
  assert.ok(n > 0.2 * SYNTH_RATE && n < 0.4 * SYNTH_RATE, `refused: ${n} samples, short`)
  const refused = new Float32Array(n).fill(9)
  renderChime('refused', SYNTH_RATE, refused)
  assert.ok(Math.abs(refused[0]) < 1e-3 && Math.abs(refused[n - 1]) < 1e-3, 'refused: no click at either end')
  const rPeak = refused.reduce((m, v) => Math.max(m, Math.abs(v)), 0)
  assert.ok(rPeak * CHIME.level < heard && rPeak * CHIME.level > 0.04, `refused: ${rPeak * CHIME.level} at the ear`)
  const [hi, lo] = CHIME.refused.notes.map((note) => note[2])
  assert.ok(hi > lo && lo < c5, 'falling, and below the success')
  assert.ok(power(refused, SYNTH_RATE, hi, ...at(0.01, 0.07)) > 20 * power(refused, SYNTH_RATE, lo, ...at(0.01, 0.07)), 'the first note on its pitch')
  assert.ok(power(refused, SYNTH_RATE, lo, ...at(0.12, 0.23)) > 20 * power(refused, SYNTH_RATE, hi, ...at(0.12, 0.23)), 'the second on its own')
})

interface ChimeView { gain: FakeGain; success: FakeBuffer; critical: FakeBuffer; refused: FakeBuffer; playing: FakeBufferSource[] }
const chimeOf = (s: Soundscape) => (graphOf(s) as unknown as { chime: ChimeView }).chime

test('check chime: head-locked into the master, one fresh source per play, only while the soundscape runs, stopped with everything else', withFakes((doc) => {
  FakeContext.reverb = true
  const s = new Soundscape()
  assert.equal(s.chime('success'), false, 'locked: no context before a gesture')
  assert.equal(FakeContext.instances.length, 0)
  s.unlock()
  const ctx = ctxOf()
  const ch = chimeOf(s)
  // Every buffer is rendered with the graph at the synthesis rate; nothing plays until a check (or a refusal) does.
  for (const kind of ['success', 'critical', 'refused'] as const) {
    const expected = new Float32Array(chimeLength(kind, SYNTH_RATE))
    renderChime(kind, SYNTH_RATE, expected)
    assert.equal(ch[kind].sampleRate, SYNTH_RATE)
    assert.deepEqual(ch[kind].data, expected)
  }
  const panners = pannersOf(VOICE.count, MURMUR.sources)
  assert.equal(ctx.of(FakePanner).length, panners, 'the chime adds no panner')
  assert.equal(ctx.of(FakeBufferSource).length, VOICE.count + AIRS, 'and no source up front')
  // Its gain joins what is said to the operator, and with it the master (the volume and the switch, and then the
  // limiter): not the leveller, the cabin's low-pass, a panner or a reverb send.
  const [limiter] = ctx.of(FakeCompressor)
  const master = ctx.of(FakeGain).find((gn) => gn.gain === graphOf(s).master.param)!
  joins(master, [limiter], 'the master gain the volume and on/off drive')
  assert.equal(ch.gain.outputs.length, 1)
  const nearBus = ch.gain.outputs[0] as FakeGain
  assert.ok(nearBus instanceof FakeGain && nearBus.gain.value === 1)
  joins(nearBus, [master])
  assert.equal(ctx.nodes.filter((n) => n.outputs.includes(ch.gain)).length, 0, 'nothing on the street feeds it')
  assert.equal(ch.gain.gain.value, CHIME.level)
  assert.equal(ch.gain.gain.automationRate, 'a-rate')
  const hall = reverbOf(s)!.hall
  assert.equal(ctx.of(FakeGain).filter((gn) => gn.outputs.includes(hall)).length, VOICE.count + GRADES[0].sky + 1 + 1 + 1 + 1, 'no reverb send of its own')
  // A play: one fresh, unlooped source on the chime's gain, starting 10 ms ahead like the cues.
  ctx.currentTime = 1
  assert.equal(s.chime('success', 'Piloting'), true)
  const first = ctx.of(FakeBufferSource).at(-1)!
  assert.equal(ctx.of(FakeBufferSource).length, VOICE.count + AIRS + 1)
  assert.equal(first.buffer, ch.success)
  assert.ok(!first.loop)
  near(first.started, 1.01, 1e-9)
  assert.equal(first.outputs.length, 1)
  assert.equal(first.outputs[0], ch.gain)
  assert.equal(s.status().voices, 1)
  // A second check while the first still sounds: another source, mixed in, and the first is not cut mid-note.
  assert.equal(s.chime('critical'), true)
  const second = ctx.of(FakeBufferSource).at(-1)!
  assert.notEqual(second, first)
  assert.equal(ctx.of(FakeBufferSource).length, VOICE.count + AIRS + 2, 'one source per play')
  assert.equal(second.buffer, ch.critical)
  assert.equal(first.stopped, -1, 'overlapping chimes mix')
  assert.deepEqual(ch.playing.map((p) => p === first ? 'first' : p === second ? 'second' : '?'), ['first', 'second'])
  assert.equal(s.status().voices, 2)
  assert.equal(ctx.of(FakePanner).length, panners, 'still no panner')
  // Played out: no longer counted; each source leaves the list, disconnected, once it reports its end.
  ctx.currentTime += 1
  assert.equal(s.status().voices, 0)
  first.onended?.()
  second.onended?.()
  assert.equal(ch.playing.length, 0)
  assert.equal(first.outputs.length, 0, 'disconnected once it ended')
  // Off, or a hidden page: silent, and nothing new starts; on again, it sounds.
  s.setEnabled(false)
  assert.equal(s.chime('success'), false)
  s.setEnabled(true)
  doc.hidden = true
  doc.dispatchEvent(new Event('visibilitychange'))
  assert.equal(s.chime('success'), false, 'a sleeping context is refused')
  doc.hidden = false
  doc.dispatchEvent(new Event('visibilitychange'))
  const before = ctx.of(FakeBufferSource).length
  assert.equal(s.chime('success'), true)
  assert.equal(ctx.of(FakeBufferSource).length, before + 1)
  const last = ctx.of(FakeBufferSource).at(-1)!
  s.dispose()
  assert.ok(last.stopped >= 0, 'dispose stops a chime that is still sounding')
  assert.equal(ch.playing.length, 0)
  assert.equal(s.chime('critical'), false)
}))

test('check chime: it waits for a cue or a ping still sounding, and one that starts over it fades it out, captioned once', withFakes(() => {
  const s = new Soundscape()
  const events: CaptionEvent[] = []
  s.onSound = (e) => events.push(e)
  s.unlock()
  const ctx = ctxOf()
  const ch = chimeOf(s)
  const chimes = () => events.filter((e) => e.kind === 'chime').map((e) => e.phase)
  // The console's `ping go`: the mark's cue and the check's chime in one task. The ping goes first, the chime after it.
  ctx.currentTime = 1
  assert.ok(s.cuePing(230, 200))
  const ping = ctx.of(FakeBufferSource).at(-1)!
  assert.ok(s.chime('success', 'Swarm command'))
  const waiting = ctx.of(FakeBufferSource).at(-1)!
  near(ping.started, 1.01, 1e-9)
  near(waiting.started, 1.01 + pingLength(SYNTH_RATE) / SYNTH_RATE, 1e-9, 'the chime starts as the ping ends')
  assert.deepEqual(chimes(), ['start'], 'captioned at once')
  // A spoken request: the chime first, the recruitment cue a worker step later. The cue fades the chime out at once,
  // stops it once silent and sets the level back for the next one; its caption stops once.
  ping.onended?.()
  ctx.currentTime = 1.5
  const level = ch.gain.gain
  const mark = level.events.length
  assert.ok(s.cue(203, 208))
  const cue = ctx.of(FakeBufferSource).at(-1)!
  const end = 1.5 + 6 * CHIME.fade
  assert.deepEqual(level.events.slice(mark), [
    { kind: 'cancel', v: NaN, t: 1.5 },
    { kind: 'target', v: 0, t: 1.5, tau: CHIME.fade },
    { kind: 'set', v: CHIME.level, t: end },
  ])
  near(waiting.stopped, end, 1e-9)
  assert.equal(ch.playing.length, 0)
  assert.equal(level.value, CHIME.level, 'whole again for the next chime')
  assert.deepEqual(chimes(), ['start', 'stop'])
  assert.equal(events.filter((e) => e.kind === 'chime' && e.phase === 'stop')[0].t, 1.5)
  waiting.onended?.()
  assert.deepEqual(chimes(), ['start', 'stop'], 'its own end says nothing more')
  // A chime while that cue sounds waits for it; a cue with no chime about leaves the chime's level alone.
  assert.ok(s.chime('critical'))
  near(ctx.of(FakeBufferSource).at(-1)!.started, cue.started + cueLength(SYNTH_RATE) / SYNTH_RATE, 1e-9)
  ctx.of(FakeBufferSource).at(-1)!.onended?.()
  cue.onended?.()
  const quiet = level.events.length
  ctx.currentTime = 3
  assert.ok(s.cue(203, 208))
  assert.equal(level.events.length, quiet, 'nothing to fade')
  // With nothing placed sounding, a chime starts 10 ms ahead as before.
  ctx.of(FakeBufferSource).at(-1)!.onended?.()
  ctx.currentTime = 4
  assert.ok(s.chime('success'))
  near(ctx.of(FakeBufferSource).at(-1)!.started, 4.01, 1e-9)
  s.dispose()
}))

test('check chime: a stack that throws while starting one is switched off, and the chime still sounding is stopped', withFakes(() => {
  const s = new Soundscape()
  s.unlock()
  const ctx = ctxOf()
  assert.ok(s.chime('success'))
  const sounding = ctx.of(FakeBufferSource).at(-1)!
  ctx.createBufferSource = () => { throw new Error('InvalidStateError: something unforeseen') }
  assert.doesNotThrow(() => assert.equal(s.chime('critical'), false))
  assert.equal(s.status().state, 'unsupported')
  assert.equal(ctx.state, 'closed')
  assert.ok(sounding.stopped >= 0, 'the failure stops the chime that was still sounding')
  assert.equal(s.chime('success'), false)
  assert.equal(FakeContext.instances.length, 1, 'no new context after the failure')
}))

interface SpeechView { pan: { node: FakePanner }; gain: FakeGain; wall: FakeBiquad; source: FakeBufferSource | null; envelope: FakeGain | null }
const speechOf = (s: Soundscape) => (graphOf(s) as unknown as { speech: SpeechView }).speech

/** A WAV-sized buffer of `seconds` of 24 kHz 16-bit mono audio (the fake decoder only reads its length). */
const clipBytes = (seconds: number) => new ArrayBuffer(44 + Math.round(seconds * 24000) * 2)

test('speech: decoded only while the soundscape runs, from a copy of the bytes; anything else is refused in one sentence', withFakes(async () => {
  const s = new Soundscape()
  await assert.rejects(s.decodeSpeech(clipBytes(1)), { message: "the city's sound starts with the first click or key press on the page" })
  s.unlock()
  const ctx = ctxOf()
  const bytes = clipBytes(1.5)
  const buffer = await s.decodeSpeech(bytes)
  assert.equal(buffer.duration, 1.5)
  assert.equal(ctx.decoded.length, 1)
  assert.notEqual(ctx.decoded[0], bytes, 'a copy is decoded (the real call detaches what it is given)')
  assert.equal(ctx.decoded[0].byteLength, bytes.byteLength)
  await assert.rejects(s.decodeSpeech(new ArrayBuffer(8)), { message: "the speech server's audio could not be decoded" })
  s.setEnabled(false)
  await assert.rejects(s.decodeSpeech(bytes), { message: "the city's sound is off: type audio on" })
  s.setEnabled(true)
  ctx.state = 'suspended'
  await assert.rejects(s.decodeSpeech(bytes), { message: "the city's sound is paused while the page is hidden" })
}))

test('speech: said at the speaker\'s head through its own HRTF voice, followed as they walk, held when a reading is missing', withFakes(async () => {
  const s = new Soundscape()
  s.unlock()
  const ctx = ctxOf()
  const sp = speechOf(s)
  assert.equal(sp.gain.gain.value, SPEECH.level)
  assert.deepEqual([sp.pan.node.panningModel, sp.pan.node.refDistance, sp.pan.node.rolloffFactor], ['HRTF', SPEECH.refDistance, SPEECH.rolloff])
  const buffer = await s.decodeSpeech(clipBytes(2))
  assert.equal(s.speaking, false)
  const u = s.speak(buffer, 203, 208)
  const src = sp.source!
  assert.ok(src && src.buffer === (buffer as unknown as FakeBuffer) && src.started >= 0 && !src.loop)
  assert.deepEqual([sp.pan.node.positionX.target, sp.pan.node.positionY.target, sp.pan.node.positionZ.target], [203, SPEECH.height, 208])
  assert.ok(src.outputs[0] === sp.envelope && sp.envelope!.outputs[0] === sp.gain && sp.gain.outputs[0] === sp.wall && sp.wall.outputs[0] === sp.pan.node)
  assert.deepEqual([sp.wall.type, sp.wall.frequency.target, sp.gain.gain.target], ['lowpass', OCCLUSION.open, SPEECH.level], 'nothing in the way: unfiltered, full level')
  assert.equal(s.speaking, true)
  assert.equal(s.status().voices, 1)
  // The speaker walks: the voice glides after them each control pass.
  s.update(frame({ dt: 0.05, speaker: { x: 205, z: 211 } }))
  assert.deepEqual([sp.pan.node.positionX.target, sp.pan.node.positionZ.target], [205, 211])
  const glide = sp.pan.node.positionX.events.at(-1)!
  assert.deepEqual([glide.kind, glide.tau], ['target', SPEECH.follow])
  // No reading of them this frame: the voice stays where they were last heard.
  s.update(frame({ dt: 0.05, speaker: { x: NaN, z: NaN } }))
  s.update(frame({ dt: 0.05 }))
  assert.deepEqual([sp.pan.node.positionX.target, sp.pan.node.positionZ.target], [205, 211])
  // Played out: it ends on its own.
  let ended = false
  void u.ended.then(() => { ended = true })
  src.onended?.()
  await Promise.resolve()
  assert.ok(ended)
  assert.equal(s.speaking, false)
  assert.equal(s.status().voices, 0)
  // Nobody speaking: a speaker reading moves nothing.
  const events = sp.pan.node.positionX.events.length
  s.update(frame({ dt: 0.05, speaker: { x: 300, z: 300 } }))
  assert.equal(sp.pan.node.positionX.events.length, events)
  void ctx
}))

test('speech past buildings: the walls on the line from the head to the speaker, counted in the city\'s own boxes, and only those in the way', () => {
  const head = (x: number, z: number) => ({ x, y: 1.7, z })
  const mouth = (x: number, z: number) => ({ x, y: SPEECH.height, z })
  const wall = (x0: number, x1: number, y0 = 0, y1 = 10): Box => [x0, y0, -5, x1, y1, 5]
  assert.equal(wallsBetween([], head(0, 0), mouth(10, 0)), 0)
  assert.equal(wallsBetween([wall(4, 5)], head(0, 0), mouth(10, 0)), 1, 'a building between')
  assert.equal(wallsBetween([wall(4, 5), wall(6, 7)], head(0, 0), mouth(10, 0)), 2)
  assert.equal(wallsBetween([wall(4, 5), wall(6, 7), wall(8, 9)], head(0, 0), mouth(10, 0)), 2, 'counted to its limit')
  assert.equal(wallsBetween([wall(4, 5), wall(6, 7), wall(8, 9)], head(0, 0), mouth(10, 0), 5), 3)
  assert.equal(wallsBetween([wall(12, 13), wall(-3, -2)], head(0, 0), mouth(10, 0)), 0, 'past either end')
  assert.equal(wallsBetween([[4, 0, 6, 5, 10, 9]], head(0, 0), mouth(10, 0)), 0, 'beside the line: around a corner')
  assert.equal(wallsBetween([wall(4, 5, 0, LAKE.pier.deck), wall(6, 7, 0, 1.2)], head(0, 0), mouth(10, 0)), 0, 'a deck and a railing under head height')
  assert.equal(wallsBetween([wall(4, 5, 2.5, 6)], head(0, 0), mouth(10, 0)), 0, 'a canopy overhead')
  assert.equal(wallsBetween([wall(4, 5)], head(0, 0), mouth(0, 0)), 0, 'the same spot')
  assert.equal(wallsBetween([wall(-1, 1)], head(0, 0), mouth(0.5, 0)), 1, 'standing inside a box is behind it')
  assert.equal(wallsBetween([[-5, 0, 4, 5, 10, 5]], head(0, 0), mouth(0, 10)), 1, 'along z too')
  // The real city: across a lot, the buildings stand between; along a sidewalk, nothing does.
  const boxes = generateBuildings(1337).map((b) => b.box)
  const c = CITY.pitch * 8.5
  assert.ok(wallsBetween(boxes, head(c, CITY.pitch * 8 + CITY.lane), mouth(c, CITY.pitch * 9 - CITY.lane)) >= 1, 'through the lot between two streets')
  assert.equal(wallsBetween(boxes, head(c - 5, CITY.pitch * 8 + CITY.lane), mouth(c + 5, CITY.pitch * 8 + CITY.lane)), 0, 'along its sidewalk')
  // What the walls do to the voice.
  assert.deepEqual(muffle(0), { cutoff: OCCLUSION.open, gain: 1 })
  assert.deepEqual(muffle(1), { cutoff: OCCLUSION.one.cutoff, gain: OCCLUSION.one.gain })
  assert.deepEqual(muffle(2), { cutoff: OCCLUSION.more.cutoff, gain: OCCLUSION.more.gain })
  assert.deepEqual(muffle(7), muffle(2))
  assert.deepEqual(muffle(Number.NaN), muffle(0))
  assert.ok(OCCLUSION.more.cutoff < OCCLUSION.one.cutoff && OCCLUSION.one.cutoff < 4000 && OCCLUSION.more.gain < OCCLUSION.one.gain && OCCLUSION.one.gain < 1)
})

test('speech past buildings: the voice closes up as walls come between, and opens as the speaker steps clear', withFakes(async () => {
  const s = new Soundscape()
  s.unlock()
  const sp = speechOf(s)
  const buffer = await s.decodeSpeech(clipBytes(2))
  // Started behind a wall: muffled from the first sample.
  s.speak(buffer, 203, 208, 1)
  assert.deepEqual([sp.wall.frequency.target, sp.gain.gain.target], [OCCLUSION.one.cutoff, SPEECH.level * OCCLUSION.one.gain])
  assert.equal(sp.wall.frequency.events.at(-1)!.kind, 'set', 'jumped, not swept in from open')
  // They step clear: it opens, gliding.
  s.update(frame({ dt: 0.05, speaker: { x: 204, z: 208, walls: 0 } }))
  assert.deepEqual([sp.wall.frequency.target, sp.gain.gain.target], [OCCLUSION.open, SPEECH.level])
  const g = sp.wall.frequency.events.at(-1)!
  assert.deepEqual([g.kind, g.tau], ['target', OCCLUSION.glide])
  // Two buildings between: more muffled still. A reading that is missing changes nothing.
  s.update(frame({ dt: 0.05, speaker: { x: 230, z: 208, walls: 2 } }))
  assert.deepEqual([sp.wall.frequency.target, sp.gain.gain.target], [OCCLUSION.more.cutoff, SPEECH.level * OCCLUSION.more.gain])
  s.update(frame({ dt: 0.05, speaker: { x: NaN, z: NaN, walls: 0 } }))
  assert.deepEqual([sp.wall.frequency.target, sp.gain.gain.target], [OCCLUSION.more.cutoff, SPEECH.level * OCCLUSION.more.gain])
  // A new utterance in the open starts open.
  s.speak(buffer, 204, 208)
  assert.deepEqual([sp.wall.frequency.target, sp.gain.gain.target], [OCCLUSION.open, SPEECH.level])
}))

test('speech: a stop fades it out at once and ends it; a new utterance cuts the one playing; a stale stop cannot touch the new one', withFakes(async () => {
  const s = new Soundscape()
  s.unlock()
  const ctx = ctxOf()
  const sp = speechOf(s)
  const buffer = await s.decodeSpeech(clipBytes(3))
  ctx.currentTime = 10
  const first = s.speak(buffer, 200, 200)
  const firstSrc = sp.source!, firstEnv = sp.envelope!
  let firstEnded = false
  void first.ended.then(() => { firstEnded = true })
  ctx.currentTime = 11
  const second = s.speak(buffer, 201, 201)
  await Promise.resolve()
  assert.ok(firstEnded, 'the cut utterance ended')
  assert.deepEqual([firstEnv.gain.events.at(-1)?.v, firstEnv.gain.events.at(-1)?.tau], [0, SPEECH.fade], 'faded, not clicked off')
  assert.ok(Math.abs(firstSrc.stopped - (11 + SPEECH.fade * 6)) < 1e-9)
  assert.equal(s.status().voices, 1, 'one voice at a time')
  const secondSrc = sp.source!
  first.stop()
  assert.equal(secondSrc.stopped, -1, 'a stale stop leaves the new utterance alone')
  let secondEnded = false
  void second.ended.then(() => { secondEnded = true })
  ctx.currentTime = 12
  second.stop()
  second.stop()
  await Promise.resolve()
  assert.ok(secondEnded)
  assert.ok(Math.abs(secondSrc.stopped - (12 + SPEECH.fade * 6)) < 1e-9)
  assert.equal(s.speaking, false)
}))

test('speech: refused when it cannot sound or has nowhere to sound from; disposing ends what is playing', withFakes(async () => {
  const s = new Soundscape()
  s.unlock()
  const buffer = await s.decodeSpeech(clipBytes(1))
  for (const [x, z] of [[NaN, 0], [0, Infinity], [1e39, 0]]) assert.throws(() => s.speak(buffer, x, z), /no position to speak from/)
  s.setEnabled(false)
  assert.throws(() => s.speak(buffer, 1, 1), /the city's sound is off: type audio on/)
  s.setEnabled(true)
  const u = s.speak(buffer, 1, 1)
  const src = speechOf(s).source!
  let ended = false
  void u.ended.then(() => { ended = true })
  s.dispose()
  await Promise.resolve()
  assert.ok(ended, 'the context closed: the utterance ended with it')
  assert.ok(src.stopped >= 0)
  assert.throws(() => s.speak(buffer, 1, 1), /the city's sound is off/)
}))

// ------------------------------------------------------------- a slow page, a slow device, and voices in the street

/** Runs `fn` with the wall's clock in its hands: `pass(s)` moves it on by `s` seconds. */
function onWall(fn: (pass: (seconds: number) => void) => void): void {
  const real = performance.now
  let wall = 1000
  performance.now = () => wall * 1000
  try { fn((seconds) => { wall += seconds }) } finally { performance.now = real }
}

test('however seldom the page draws, places are on their way from one pass to the next, and the listener with them: no rush, no wait, no step', withFakes(() => {
  const paces: Record<string, readonly number[]> = { quick: [1 / 60], slow: [0.2], uneven: [0.1, 0.3, 0.15, 0.25, 0.1, 0.12] }
  for (const [name, waits] of Object.entries(paces)) {
    const s = new Soundscape()
    s.unlock()
    const ctx = ctxOf(), l = ctx.listener as ParamListener
    const speed = (t: number) => 8 + 2 * t
    let z = 205
    for (let i = 0; ctx.currentTime < 8; i++) {
      const wait = waits[i % waits.length]
      z += speed(ctx.currentTime) * wait
      tick(s, frame({ dt: Math.min(wait, 0.05), cars: [car(200, z, speed(ctx.currentTime), 0, true)], listener: { x: 200, y: 3, z: z - 6, yaw: Math.PI, pitch: 0 } }), wait)
    }
    const v = voiceOf(s, 0) as unknown as VoiceView
    const place = v.pan.node.positionZ, ear = l.positionZ
    const apart = place.at(4) - ear.at(4)
    for (let t = 4; t < 7.9; t += 0.01) {
      const rate = (place.at(t + 0.01) - place.at(t)) / 0.01, wanted = speed(t)
      assert.ok(rate > wanted * 0.3 && rate < wanted * 2.2, `${name}: ${rate.toFixed(1)} m/s at ${t.toFixed(2)} s, driving at ${wanted.toFixed(1)}`)
      near(place.at(t) - ear.at(t), apart, 0.02, 'the car stays where it is from the driver')
    }
    // Revs and levels go the same way where passes are slow, and close in as they always did where they are not.
    unbroken(v.freq.param, 4, 7.9, v.freq.param.at(4) * 0.01, `${name}: the revs`)
    unbroken(v.engineGain.param, 4, 7.9, 0.002, `${name}: the level`)
    assert.ok(v.freq.param.events.filter((e) => e.t > 4 && e.kind === (name === 'quick' ? 'line' : 'target')).length === 0, name)
    s.dispose()
  }
}))

test('the sound\'s clock: between two bites of a steady output it runs on with the wall\'s, never past the bite and never back', () => {
  const bite = 0.043
  const clock = new SoundClock()
  let last = -1, still = 0
  for (let i = 1; i < 400; i++) {
    const wall = 50 + i / 60, sound = Math.floor((i / 60) / bite) * bite
    const at = clock.read(sound, wall, bite)
    assert.ok(at >= last, 'never back')
    assert.ok(at >= sound && at <= sound + bite + 1e-9, 'never past what is already asked for')
    if (i > 60) { assert.ok(Math.abs(at - i / 60) < bite + 1e-9); if (at - last < 1e-6) still++ }
    last = at
  }
  assert.ok(still < 20, `it stood still ${still} times of 340: without the wall's clock it would two passes of three`)
  // A quick output's clock is close enough as it is.
  const quick = new SoundClock()
  for (let i = 1; i < 100; i++) assert.equal(quick.read(Math.floor(i * 6.25) / 375, 9 + i / 60, 0.0027), Math.floor(i * 6.25) / 375)
})

test('the sound\'s clock: what a device lost is read once a window, by the browser\'s own count where there is one; sleep is not loss', () => {
  /** Runs a clock over `seconds`, `share` of each lost; gives what each window said. */
  const run = (clock: SoundClock, from: { wall: number; sound: number; missed: number }, seconds: number, share: number, counted: boolean, bite = 0): number[] => {
    const said: number[] = []
    for (let i = 0; i < Math.round(seconds * 50); i++) {
      from.wall += 0.02; from.sound += 0.02 * (1 - share); from.missed += 0.02 * share
      clock.read(from.sound, from.wall, bite, counted ? from.missed : undefined)
      if (clock.lost >= 0) said.push(clock.lost)
    }
    return said
  }
  const start = () => ({ wall: 10, sound: 0, missed: 0 })
  for (const counted of [true, false]) {
    const clock = new SoundClock(), at = start()
    const calm = run(clock, at, 5, 0, counted)
    assert.ok(calm.length >= 4 && calm.every((x) => x < 1e-9), `${calm.length} windows, nothing lost`)
    const rough = run(clock, at, 5, 0.2, counted)
    // (Read against the window before, so what is lost in one is told at the end of the next.)
    for (const x of rough.slice(2)) near(x, 0.2 * WATCH.window, 0.02)
    assert.ok(run(clock, at, 5, 0, counted).slice(2).every((x) => x < 1e-9), 'and nothing again')
  }
  // Where the browser counts, two clocks that drift say nothing: a page that draws seldom reads the sound's in bites.
  const believed = new SoundClock(), at = start()
  for (let i = 0; i < 300; i++) {
    at.wall += 0.02; at.sound += 0.015
    believed.read(at.sound, at.wall, 0, 0)
    assert.ok(believed.lost <= 0)
  }
  // Without a count, less than a bite is no loss.
  const coarse = new SoundClock()
  assert.ok(run(coarse, start(), 5, 0.04, false, 0.05).every((x) => x < 1e-9))
  // A minute asleep, and a rest that was said: neither closes a window with something lost.
  const sleeper = new SoundClock(), night = start()
  run(sleeper, night, 3, 0, false)
  night.wall += 60
  assert.ok(run(sleeper, night, 3, 0, false).every((x) => x < 1e-9))
  sleeper.rest()
  night.wall += 1
  sleeper.read(night.sound, night.wall)
  assert.ok(sleeper.woke && sleeper.lost === -1)
})

interface GradedView { voices: (VoiceView & { out: FakeGain; joins: FakeNode[]; echoes: unknown; tail: { node: FakePanner }; engineGain: { param: FakeParam } })[]; beds: { gain: { param: FakeParam }; source: FakeBufferSource | null; pan: { node: FakePanner } }[]; reverb: ReverbView | null }
const gradedOf = (s: Soundscape) => (s as unknown as { graph: GradedView }).graph
/** A street with more cars about than any grade gives a voice to. */
const busy = Array.from({ length: 12 }, (_, i) => car(196 + (i % 3) * 3, 211 + i * 2, 8))

test('a device that keeps losing sound is given less of it, a step at a time, and is left with a street; one that stumbles or sleeps is not', withFakes(() => onWall((pass) => {
  FakeContext.delays = true
  FakeContext.reverb = true
  const s = new Soundscape()
  s.unlock()
  const ctx = ctxOf(), counted = { underrunEvents: 0, underrunDuration: 0, totalDuration: 0 }
  Object.assign(ctx, { playbackStats: counted })
  const run = (seconds: number, lost = 0) => {
    for (let i = 0; i < Math.round(seconds * 20); i++) {
      pass(0.05)
      counted.underrunDuration += 0.05 * lost
      ctx.currentTime += 0.05 * (1 - lost)
      s.update(frame({ dt: 0.05, cars: busy, room: CANYON }))
    }
  }
  const sounding = () => gradedOf(s).voices.filter((v) => v.car >= 0).length
  run(3, 0.2)
  assert.equal(s.graded, 'full', 'the start does not count: everything is built and begun at once then')
  run(4)
  assert.equal(sounding(), VOICE.count)
  run(0.05, 1)
  run(5)
  s.setEnabled(false)
  pass(60)
  ctx.state = 'suspended'
  s.update(frame({ dt: 0.05, cars: busy }))
  s.setEnabled(true)
  run(8)
  assert.equal(s.graded, 'full', 'one stumble, and a minute switched off')
  // It loses a twentieth of its sound from here on.
  const beds = gradedOf(s).beds.slice(), tail = () => gradedOf(s).reverb!.on!.convolver.buffer!.length
  assert.equal(tail(), impulseLength(ringsFor(CANYON), ctx.sampleRate))
  const long = gradedOf(s).reverb!.on!
  assert.ok(gradedOf(s).voices.every((v) => v.echoes !== null) && beds.length === MURMUR.sources)
  let from = ctx.currentTime
  run(3.5, 0.05)
  assert.equal(s.graded, 'light')
  run(2)
  assert.equal(s.graded, 'light', 'which was enough')
  const g = gradedOf(s)
  assert.ok(sounding() <= GRADES[1].voices && sounding() > 0, `${sounding()} cars with a voice`)
  assert.ok(g.voices.every((v) => v.echoes === null))
  assert.equal(g.beds.length, GRADES[1].beds)
  for (const b of beds.slice(GRADES[1].beds)) {
    near(b.gain.param.at(ctx.currentTime), 0, 1e-3)
    assert.ok(b.source!.stopped > from, 'faded out, then stopped')
  }
  assert.equal(tail(), impulseLength(GRADES[1].tail, ctx.sampleRate), 'the room\'s tail is a short one')
  assert.ok(gradedOf(s).reverb!.on !== long && long.convolver.buffer === null, 'and the long one is not left to ring to its end')
  assert.ok(GRADES[1].tail < ringsFor(CANYON))
  assert.ok(ctx.of(FakePanner).some((p) => p.panningModel === 'HRTF'), 'the cars there are, are still heard as a head hears')
  // Everything that left, left quietly.
  for (const v of g.voices) unbroken(v.engineGain.param, from, ctx.currentTime, 0.004, 'a car\'s level')
  for (const b of beds) unbroken(b.gain.param, from, ctx.currentTime, 0.004, 'a bed\'s level')
  // Still too much.
  from = ctx.currentTime
  run(4, 0.05)
  assert.equal(s.graded, 'least')
  run(2)
  assert.ok(sounding() <= 2 && sounding() > 0)
  assert.equal(gradedOf(s).beds.length, 1)
  assert.ok([...gradedOf(s).voices.flatMap((v) => [v.pan.node, v.tail.node])].every((p) => p.panningModel === 'equalpower'), 'weighed left against right')
  assert.equal(s.status().hrtf, false)
  near(sendOf(gradedOf(s).voices.find((v) => v.car >= 0)!)!.param.at(ctx.currentTime), 0, 1e-3, 'and no room at all')
  // There is nothing lighter; it plays on.
  run(10, 0.2)
  assert.deepEqual([s.graded, s.status().state], ['least', 'running'])
  s.dispose()
})))

test('a grade said before the start builds a graph of that size; after it, it changes nothing', withFakes(() => {
  FakeContext.delays = true
  FakeContext.reverb = true
  const built = (grade: 'full' | 'light' | 'least', small = false) => {
    const s = new Soundscape({ small })
    s.setGrade(grade)
    assert.equal(s.graded, grade, 'said before the first gesture too')
    s.unlock()
    const ctx = ctxOf()
    s.setGrade(grade === 'full' ? 'least' : 'full')
    assert.equal(s.graded, grade)
    for (let i = 0; i < 30; i++) tick(s, frame({ cars: busy, room: CANYON }))
    const g = gradedOf(s), convolver = ctx.of(FakeConvolver)[0]
    const out = {
      voices: g.voices.length, beds: g.beds.length, echoes: ctx.of(FakeDelay).length > 0, panners: ctx.of(FakePanner).length,
      head: ctx.of(FakePanner).some((p) => p.panningModel === 'HRTF'), tail: convolver?.buffer ? convolver.buffer.length / ctx.sampleRate : 0,
      channels: g.reverb ? channelsOf(g.reverb.hall)[0] : 0,
    }
    s.dispose()
    return out
  }
  const full = built('full'), light = built('light'), least = built('least'), phone = built('light', true)
  assert.deepEqual([full.voices, full.beds, full.echoes, full.head], [VOICE.count, MURMUR.sources, true, true])
  assert.deepEqual([light.voices, light.beds, light.echoes, light.head, light.channels], [3, 2, false, true, 1])
  assert.deepEqual([least.voices, least.beds, least.echoes, least.head, least.tail, least.channels], [2, 1, false, false, 0, 0], 'no room at all')
  assert.deepEqual([phone.voices, phone.head], [3, false], 'a small speaker plays no head\'s filtering, so a phone that must go light does without')
  assert.ok(light.tail > 0.1 && light.tail < 1 && full.tail > light.tail)
  assert.ok(full.panners > 2 * light.panners && light.panners > least.panners)
}))

test('a voice with no car is out of the graph, not only silent; it is let go of when it has faded, and joined while it is silent', withFakes(() => {
  const s = new Soundscape()
  s.unlock()
  const ctx = ctxOf()
  const voices = gradedOf(s).voices
  for (let i = 0; i < 3; i++) tick(s, frame())
  for (const v of voices) joins(v.out, [], 'nobody drives by')
  const cars = [car(203, 212, 8)]
  tick(s, frame({ cars }))
  const v = voices.find((x) => x.car === 0)!
  joins(v.out, v.joins)
  assert.ok(v.joins.length > 0 && reachesDestination(ctx, v.out))
  assert.equal(voices.filter((x) => x.out.outputs.length > 0).length, 1)
  assert.ok(v.engineGain.param.at(ctx.currentTime) < 1e-6, 'it joins in silence')
  for (let i = 0; i < 60; i++) tick(s, frame({ cars }))
  assert.ok(v.engineGain.param.at(ctx.currentTime) > 0.01)
  // The car drives out of earshot: the voice fades with it, and only then leaves.
  cars[0] = car(203, 212 + VOICE.maxDistance * 2, 8)
  tick(s, frame({ cars }))
  joins(v.out, v.joins, 'still fading')
  const levels = [v.engineGain.param, v.tyreGain.param]
  for (let i = 0; i < 90 && v.out.outputs.length > 0; i++) tick(s, frame({ cars }))
  joins(v.out, [])
  for (const p of levels) assert.ok(p.at(ctx.currentTime) < 2e-3, `it left at ${p.at(ctx.currentTime)}`)
  s.dispose()
}))

test('the city steps aside while somebody speaks, further in a car, and comes back when they have been quiet for a moment', withFakes(async () => {
  const s = new Soundscape()
  s.unlock()
  const aside = (graphOf(s) as unknown as { aside: { param: FakeParam } }).aside.param
  const run = (seconds: number, over: Partial<AudioFrame> = {}) => { for (let i = 0; i < Math.round(seconds * 60); i++) tick(s, frame(over)) }
  const now = () => aside.at(ctxOf().currentTime)
  run(3)
  near(now(), 1, 1e-3)
  // A person in the street says something: the city is down before their first word is out.
  const buffer = await s.decodeSpeech(clipBytes(2))
  const u = s.speak(buffer, 203, 208)
  run(0.25)
  near(now(), ASIDE.street, 0.03)
  assert.ok(20 * Math.log10(ASIDE.street) < -8 && 20 * Math.log10(ASIDE.street) > -12, 'some nine decibels')
  run(1)
  near(now(), ASIDE.street, 1e-3)
  // They stop: it waits for the next sentence, then comes back, and nothing in it ever steps.
  u.stop()
  run(ASIDE.hold * 0.9)
  near(now(), ASIDE.street, 1e-3)
  run(ASIDE.hold * 0.2 + ASIDE.back * 5)
  near(now(), 1, 0.02)
  // In a car the engine is the louder of the two, and the city goes further back.
  const drive = { cars: [car(200, 205, 12, 0, true)], interior: true }
  s.makeRoom('the browser\'s voice', true)
  run(1, drive)
  near(now(), ASIDE.cabin, 1e-3)
  assert.ok(ASIDE.cabin < ASIDE.street)
  // Two at once: the last of them brings it back. A name said twice counts once, and one that never spoke is nothing.
  s.makeRoom('the operator', true)
  s.makeRoom('the operator', true)
  s.makeRoom('the browser\'s voice', false)
  s.makeRoom('nobody', false)
  run(1, drive)
  near(now(), ASIDE.cabin, 1e-3)
  s.makeRoom('the operator', false)
  run(ASIDE.hold + ASIDE.back * 6, drive)
  near(now(), 1, 0.02)
  unbroken(aside, 3, ctxOf().currentTime, 0.02, 'the city\'s level')
  // What is said to the operator is not turned down with it: it joins after the step aside.
  const speech = speechOf(s)
  assert.ok(reachesDestination(ctxOf(), speech.pan.node))
  assert.ok(speech.pan.node.outputs.includes(nearOf(s)))
  assert.ok(!nearOf(s).outputs.some((n) => n instanceof FakeGain && n.gain === aside))
  s.dispose()
}))

test('a microphone that hears the city hears it come back slowly, and does not take it for somebody talking', withFakes(() => {
  const RATE = 48000, LEVEL_OF_STREET = 0.03
  /** Whether the page's own detector of speech, used to a street that hums steadily, hears a voice in it between two times. */
  const mistaken = (gain: FakeParam, from: number, to: number): boolean => {
    const ear = new VadCore({ ...VAD, rate: RATE }), rng = createRng(5), x = new Float32Array(ear.frame)
    ear.floor = LEVEL_OF_STREET
    let a = 0, b = 0
    for (let t = from; t < to; t += x.length / RATE) {
      const g = gain.at(t)
      // Noise with its highs taken off twice, and brought back to the street's level.
      for (let i = 0; i < x.length; i++) { a += 0.06 * (2 * rng() - 1 - a); b += 0.06 * (a - b); x[i] = b * 14.1 * g * LEVEL_OF_STREET / 0.5 }
      ear.push(x)
      if (ear.speech) return true
    }
    return false
  }
  for (const fps of [60, 5]) for (const inside of [false, true]) {
    const s = new Soundscape()
    s.unlock()
    const aside = (graphOf(s) as unknown as { aside: { param: FakeParam } }).aside.param
    const over: Partial<AudioFrame> = inside ? { cars: [car(200, 205, 12, 0, true)], interior: true } : {}
    const run = (seconds: number) => { for (let i = 0; i < Math.round(seconds * fps); i++) tick(s, { ...frame(over), dt: 1 / fps }, 1 / fps) }
    const now = () => ctxOf().currentTime, deep = inside ? ASIDE.cabin : ASIDE.street, why = `${fps} a second, ${inside ? 'in a car' : 'on foot'}`
    run(3)
    const said = () => { s.makeRoom('the browser\'s voice', true); run(2); near(aside.at(now()), deep, 0.01, why); s.makeRoom('the browser\'s voice', false); const t = now(); run(9); return t }
    const loose = said()
    assert.ok(mistaken(aside, loose - 1, now()), `${why}: back at once, it is taken for a voice: what this is about`)
    s.setOverheard(true)
    const held = said()
    assert.equal(mistaken(aside, held - 1, now()), false, `${why}: back slowly, it is not`)
    near(aside.at(now()), 1, 0.01, `${why}: and it is all the way back`)
    // It goes as fast as it can without being taken for one: the whole way within seven seconds.
    assert.ok(aside.at(held + 1.5) < 0.6, why)
    near(aside.at(held + 7.5), 1, 0.02, why)
    // Somebody speaks again while it is on its way: down at once, as ever.
    s.makeRoom('the browser\'s voice', true); run(1); s.makeRoom('the browser\'s voice', false); run(2)
    assert.ok(aside.at(now()) > deep * 1.1, why)
    s.makeRoom('the browser\'s voice', true)
    run(0.4)
    near(aside.at(now()), deep, 0.02, `${why}: down again`)
    // The microphone closes: it comes back as it does for anybody.
    s.makeRoom('the browser\'s voice', false)
    run(1)
    s.setOverheard(false)
    run(2)
    near(aside.at(now()), 1, 0.02, `${why}: nobody listens any more`)
    s.dispose()
  }
  // Slower than the detector gets used to a louder room, with something in hand.
  const ear = new VadCore({ ...VAD, rate: RATE })
  assert.ok(ASIDE.slow < 0.75 * 20 * Math.log10(ear.floorRise) * (RATE / ear.frame))
}))

test('from inside a car a voice in the street is behind the glass; one in the car, or in the operator\'s ear, is not', withFakes(async () => {
  const open = { cutoff: 9000, gain: 0.8, reverbSend: 0.2 }
  assert.deepEqual(throughGlass(open, true, CABIN.seat + 1), { cutoff: CABIN.cutoff, gain: 0.8 * CABIN.outside, reverbSend: 0.2 })
  assert.equal(throughGlass(open, false, 30), open, 'on foot there is no glass')
  assert.equal(throughGlass(open, true, 0), open)
  assert.equal(throughGlass(open, true, CABIN.seat), open)
  const dull = { cutoff: 300, gain: 0.3 }
  assert.equal(throughGlass(dull, true, 30).cutoff, 300, 'a wall duller than the glass stays so')
  const s = new Soundscape()
  s.unlock()
  const sp = speechOf(s)
  const buffer = await s.decodeSpeech(clipBytes(2))
  const inside = { cars: [car(200, 205, 0, 0, true)], interior: true }
  for (let i = 0; i < 5; i++) tick(s, frame(inside))
  // Said where the listener's head is: as clear as on foot, from the first word.
  s.speak(buffer, 200, 205)
  assert.deepEqual([sp.wall.frequency.target, sp.gain.gain.target], [OCCLUSION.open, SPEECH.level])
  tick(s, frame({ ...inside, speaker: { x: 200.2, z: 205.3 } }))
  assert.equal(sp.wall.frequency.target, OCCLUSION.open)
  // Said on the sidewalk.
  s.speak(buffer, 206, 205)
  assert.equal(sp.wall.frequency.target, CABIN.cutoff)
  near(sp.gain.gain.target, SPEECH.level * CABIN.outside, 1e-9)
  // The door opens: the same voice, in the open.
  tick(s, frame({ speaker: { x: 206, z: 205 } }))
  assert.equal(sp.wall.frequency.target, OCCLUSION.open)
  s.dispose()
}))

// ------------------------------------------------------------------------------------ rooms, peers, captions

interface SendView { param: FakeParam }
interface TailView { convolver: FakeConvolver; gate: SendView; key: string; step: number; shut: number; silent: number }
interface ReverbView { hall: FakeGain; tails: readonly [TailView, TailView]; on: TailView | null; refused: boolean; beds: SendView; tones: SendView; cues: SendView }
interface PeerView { gain: FakeGain; wall: FakeBiquad; pan: { node: FakePanner }; live: boolean }
const reverbOf = (s: Soundscape) => (graphOf(s) as unknown as { reverb: ReverbView | null }).reverb
const peersOf = (s: Soundscape) => (graphOf(s) as unknown as { peers: Map<number, PeerView>; fading: PeerView[] })
const sendOf = (v: VoiceView) => (v as unknown as { send: SendView | null }).send
/** Whether `n` reaches the destination through `.outputs`. */
const reachesDestination = (ctx: FakeContext, n: FakeNode, seen = new Set<FakeNode>()): boolean =>
  n === ctx.destination || (!seen.has(n) && (seen.add(n), n.outputs.some((o) => reachesDestination(ctx, o, seen))))

const CITY_BOXES = generateBuildings(1337).map((b) => b.box)
/** A mid-block sidewalk of the city (a canyon), and the open ground. */
const CANYON = roomAt(CITY_BOXES, CITY.pitch * 8.5, CITY.pitch * 8 + CITY.lane)
const OPEN = roomAt([], 0, 0)
/** How long a room is given to ring, s: the step its tail falls on. */
const ringsFor = (room: Room): number => tailSeconds(tailStep(sabineRt60(room)))

test('ping cue: two notes a fifth above the recruitment cue, silent at both ends, bounded', () => {
  const n = pingLength(SYNTH_RATE)
  assert.ok(n > 0.3 * SYNTH_RATE && n < 0.5 * SYNTH_RATE, `${n} samples`)
  const out = new Float32Array(n).fill(9)
  renderPing(SYNTH_RATE, out)
  assert.ok(out.every((v) => Math.abs(v) <= PING.amplitude + 1e-6))
  assert.ok(Math.abs(out[0]) < 1e-3 && Math.abs(out[n - 1]) < 1e-3, 'no click at either end')
  const first = [Math.round(0.01 * SYNTH_RATE), Math.round(0.09 * SYNTH_RATE)] as const
  assert.ok(power(out, SYNTH_RATE, PING.notes[0][2], ...first) > 20 * power(out, SYNTH_RATE, CUE.notes[0][2], ...first), 'the ping sits on its own note')
  const cue = new Float32Array(cueLength(SYNTH_RATE))
  renderCue(SYNTH_RATE, cue)
  const cueFirst = [Math.round(0.03 * SYNTH_RATE), Math.round(0.13 * SYNTH_RATE)] as const
  assert.ok(power(cue, SYNTH_RATE, CUE.notes[0][2], ...cueFirst) > 20 * power(cue, SYNTH_RATE, PING.notes[0][2], ...cueFirst), 'and the cue on its own')
  assert.ok(PING.notes[0][2] > CUE.notes[1][2], 'the ping starts above the cue\'s top note')
})

test('rooms: the first room rings at once; a room that rings longer or shorter takes over while the one before rings out, and nothing sent into them ever dips', withFakes(() => {
  FakeContext.reverb = true
  const s = new Soundscape()
  s.unlock()
  const ctx = ctxOf()
  const rv = reverbOf(s)!
  assert.ok(rv, 'a reverb where the engine has a convolver')
  const [one, two] = rv.tails
  /** The tail that sounds now (read through a call, so an assertion on one reading narrows nothing for the next). */
  const on = (): TailView | null => rv.on
  const made = ctx.of(FakeConvolver)
  assert.ok(made.length === 2 && made[0] === one.convolver && made[1] === two.convolver, 'two convolvers per soundscape: the sends fan in')
  assert.equal(ctx.of(FakePanner).length, pannersOf(VOICE.count, MURMUR.sources), 'the reverb adds no panner')
  assert.equal(ctx.of(FakeBufferSource).length, VOICE.count + AIRS, 'and no source')
  for (const t of rv.tails) {
    assert.equal(t.convolver.normalize, false, 'the rendered impulse has unit energy: the sends alone set the wetness')
    assert.ok(reachesDestination(ctx, t.convolver), 'the tail returns to the bus')
    assert.equal(t.gate.param.value, 0, 'shut until a room is known')
    assert.equal(t.gate.param.automationRate, 'a-rate')
    const gate = ctx.of(FakeGain).find((gn) => gn.gain === t.gate.param)!
    joins(gate, [t.convolver])
    assert.ok(rv.hall.outputs.includes(gate))
  }
  assert.equal(rv.hall.outputs.length, 2)
  const sends = ctx.of(FakeGain).filter((gn) => gn.outputs.includes(rv.hall))
  assert.equal(sends.length, VOICE.count + GRADES[0].sky + 1 + 1 + 1 + 1, 'a send per car voice and one of the sky\'s, one for the beds, the tones, the cues and the speech voice')
  for (const gn of sends) { assert.equal(gn.gain.value, 0, 'born silent'); assert.equal(gn.gain.automationRate, 'a-rate') }
  assert.equal(CANYON.kind, 'canyon')
  assert.equal(OPEN.kind, 'open')
  // Dry until a room is known, however long that takes: by then the noise for two ears is there (the next test has a
  // room from the start).
  tick(s, frame())
  while (!worksOf(s).ears) tick(s, frame())
  assert.ok(on() === null)
  near(rv.beds.param.target, 0, 1e-12)
  // The first room: at once (nothing is wet yet), the impulse exactly acoustics.ts's at the context's own rate (the
  // only rate a convolver takes: the fake refuses any other, as a browser does), one for each ear.
  tick(s, frame({ room: CANYON }))
  assert.ok(on() === one)
  const first = one.convolver.buffer!
  assert.ok(first)
  assert.notEqual(ctx.sampleRate, SYNTH_RATE, 'the test would prove nothing at the synthesis rate')
  assert.equal(first.sampleRate, ctx.sampleRate)
  assert.ok(Math.abs(Math.log(ringsFor(CANYON) / sabineRt60(CANYON))) <= Math.log(1.25) / 2 + 1e-9, 'the step nearest to what the street rings for')
  assert.equal(first.length, impulseLength(ringsFor(CANYON), ctx.sampleRate))
  const expected = [new Float32Array(first.length), new Float32Array(first.length)] as const
  renderEarsImpulse(ringsFor(CANYON), ctx.sampleRate, worksOf(s).ears!, expected)
  assert.deepEqual(first.channels, [...expected])
  assert.equal(one.key, `${tailStep(sabineRt60(CANYON))} ears`)
  assert.equal(one.gate.param.at(ctx.currentTime), 1)
  assert.ok(two.convolver.buffer === null && two.gate.param.at(ctx.currentTime) === 0, 'the other one waits, and costs nothing')
  // A room that rings about as long: nothing rendered, nothing moved.
  for (let i = 0; i < 5; i++) tick(s, frame({ room: { ...CANYON, height: CANYON.height * 1.05, x0: CANYON.x0 - 1 } }))
  assert.ok(on() === one && one.convolver.buffer === first && two.convolver.buffer === null)
  // Open ground: the other one takes over at once with the shortest tail; the street rings out behind, and all the way
  // over the two gates make one.
  const over = ctx.currentTime
  tick(s, frame({ room: OPEN }))
  assert.ok(on() === two)
  const open = two.convolver.buffer!
  assert.equal(open.length, impulseLength(ringsFor(OPEN), ctx.sampleRate))
  assert.equal(ringsFor(OPEN), ACOUSTICS.rt60.min)
  assert.ok(one.convolver.buffer === first, 'the street is not cut off')
  const wet = eavesdrop(MURMUR.spread, 0).reverbSend
  near(rv.beds.param.target, wet, 1e-9, 'and nothing sent into the room waits for it')
  for (let t = over; t < over + 2; t += 0.01) near(one.gate.param.at(t) + two.gate.param.at(t), 1, 1e-9, `at ${t}`)
  near(one.gate.param.at(over + 5 * REVERB.cross), 0, 0.01)
  near(two.gate.param.at(over + 5 * REVERB.cross), 1, 0.01)
  // Back in the canyon while it still rings: it has its impulse, so it is there at once.
  tick(s, frame({ room: CANYON }), 0.05)
  assert.ok(on() === one && one.convolver.buffer === first)
  // A third tail has no convolver to go into before the open ground has fallen silent; the street goes on meanwhile.
  const held = (): FakeBuffer => two.convolver.buffer!
  const hall: Room = { ...CANYON, height: 60 }
  assert.notEqual(tailStep(sabineRt60(hall)), tailStep(sabineRt60(CANYON)))
  tick(s, frame({ room: hall }), 0.05)
  assert.ok(on() === one && two.convolver.buffer === open, 'not yet')
  near(rv.beds.param.target, wet, 1e-9)
  let waited = 0
  while (on() === one) { tick(s, frame({ room: hall }), 0.05); waited += 0.05; assert.ok(waited < 5, 'it never came') }
  near(waited, 5 * REVERB.cross + ACOUSTICS.rt60.min, 0.11, 'as soon as it is quiet')
  assert.equal(held().length, impulseLength(ringsFor(hall), ctx.sampleRate))
  // An impulse is rendered once: the open ground's is found again.
  while (ctx.currentTime < one.silent) tick(s, frame({ room: hall }), 0.05)
  tick(s, frame({ room: OPEN }), 0.05)
  assert.ok(on() === one && one.convolver.buffer === open)
  while (ctx.currentTime < two.silent) tick(s, frame({ room: OPEN }), 0.05)
  tick(s, frame({ room: CANYON }), 0.05)
  assert.ok(two.convolver.buffer === first)
  // No send and no gate ever steps.
  for (const gn of sends) unbroken(gn.gain, 0, ctx.currentTime + 1, 0.02, 'a send')
  for (const t of rv.tails) unbroken(t.gate.param, over, ctx.currentTime + 1, 0.02, 'a gate')
  // Where only part of a street's tail comes back (houses with gaps between, a park's edge), everything is sent in less.
  tick(s, frame({ room: { ...CANYON, live: 0.5 } }))
  near(rv.beds.param.target, wet * 0.5, 1e-9)
  tick(s, frame({ room: CANYON }))
  // The beds sit MURMUR.spread away; a far car is wetter than a near one, never beyond wetMax.
  near(rv.beds.param.target, eavesdrop(MURMUR.spread, 0).reverbSend, 1e-9)
  const cars = [car(205, 205, 10, Math.PI / 2), car(240, 205, 10, Math.PI / 2)]
  for (let i = 0; i < 30; i++) tick(s, frame({ cars, room: CANYON }))
  const gv = graphOf(s)
  const nearVoice = gv.voices.find((v) => v.car === 0)!, farVoice = gv.voices.find((v) => v.car === 1)!
  const nearSend = sendOf(nearVoice)!.param.target, farSend = sendOf(farVoice)!.param.target
  assert.ok(nearSend > 0 && farSend > nearSend && farSend <= ACOUSTICS.wetMax, `${nearSend} < ${farSend}`)
  near(farSend, eavesdrop(Math.hypot(240 + VOICE.nose - 200, 0), 0).reverbSend, 1e-6)
  // The walk tones: the intersection's distance.
  tick(s, frame({ cars, room: CANYON, intersection: { x: 240, z: 200 } }))
  near(rv.tones.param.target, eavesdrop(Math.hypot(40, 5), 0).reverbSend, 1e-9)
  // Inside the car the own engine stays dry; a released voice's send goes to nothing.
  const own = [car(200, 205.5, 9, 0, true), car(240, 205, 10, Math.PI / 2)]
  for (let i = 0; i < 30; i++) tick(s, frame({ cars: own, room: CANYON, interior: true }))
  near(sendOf(gv.voices.find((v) => v.car === 0)!)!.param.target, 0, 1e-12)
  for (let i = 0; i < 30; i++) tick(s, frame({ room: CANYON }))
  for (const v of gv.voices) near(sendOf(v)!.param.target, 0, 1e-12)
  s.dispose()
}))

test('rooms: speech from another room is coupled and reverberant; in the same room only the walls count; with no rooms it is exactly the wall table', withFakes(async () => {
  FakeContext.reverb = true
  const s = new Soundscape()
  s.unlock()
  const sp = speechOf(s)
  const send = (sp as unknown as { send: SendView }).send
  const buffer = await s.decodeSpeech(clipBytes(2))
  const here: Room = { x0: 190, z0: 190, x1: 210, z1: 220, height: 20, kind: 'canyon' }
  const there: Room = { x0: 230, z0: 190, x1: 250, z1: 220, height: 20, kind: 'canyon' }
  s.speak(buffer, 203, 208, 1)
  assert.deepEqual([sp.wall.frequency.target, sp.gain.gain.target], [OCCLUSION.one.cutoff, SPEECH.level * OCCLUSION.one.gain], 'started on the wall table alone')
  assert.deepEqual([send.param.target, send.param.events.at(-1)!.kind], [0, 'set'], 'dry at the start')
  // The speaker is in the next street: fainter still, wetter with distance.
  s.update(frame({ dt: 0.05, room: here, speaker: { x: 240, z: 208, walls: 1, room: there } }))
  const d = Math.hypot(240 - 200, 208 - 205)
  assert.deepEqual([sp.wall.frequency.target, sp.gain.gain.target], [OCCLUSION.one.cutoff, SPEECH.level * OCCLUSION.one.gain * ACOUSTICS.coupling])
  // Half of what the city's own sounds send: the room comes back with the city, which is brought up, and the voice is not.
  near(send.param.target, eavesdrop(d, 1, here, there).reverbSend * SPEECH.wet, 1e-9)
  assert.ok(send.param.target > 0.1 && send.param.target <= ACOUSTICS.wetMax * SPEECH.wet)
  assert.deepEqual([send.param.events.at(-1)!.kind, send.param.events.at(-1)!.tau], ['target', REVERB.glide])
  // The same room: the wall alone; nearer: drier.
  s.update(frame({ dt: 0.05, room: here, speaker: { x: 204, z: 208, walls: 1, room: here } }))
  assert.deepEqual([sp.wall.frequency.target, sp.gain.gain.target], [OCCLUSION.one.cutoff, SPEECH.level * OCCLUSION.one.gain])
  near(send.param.target, eavesdrop(5, 1).reverbSend * SPEECH.wet, 1e-9)
  // No rooms given: muffle(), exactly as before rooms existed.
  s.update(frame({ dt: 0.05, speaker: { x: 204, z: 208, walls: 2 } }))
  assert.deepEqual([sp.wall.frequency.target, sp.gain.gain.target], [OCCLUSION.more.cutoff, SPEECH.level * OCCLUSION.more.gain])
  assert.deepEqual(muffle(1), { cutoff: eavesdrop(0, 1).cutoff, gain: eavesdrop(0, 1).gain })
  s.dispose()
}))

test('peers: a voice is placed at its player, muffled by the walls between, follows the frame, and detaches with a fade', withFakes(() => {
  FakeContext.streams = true
  const stream = { id: 'remote' } as unknown as MediaStream
  const s = new Soundscape()
  assert.equal(s.attachPeer(stream, 1), null, 'locked: nothing to attach to')
  s.unlock()
  const ctx = ctxOf()
  const panners = ctx.of(FakePanner).length
  const p = s.attachPeer(stream, 1, 'Mara')
  assert.ok(p, 'attached')
  assert.equal(ctx.of(FakePanner).length, panners + 1, 'its own HRTF panner, made on attach')
  assert.equal(ctx.of(FakeStreamSource).length, 1)
  const src = ctx.of(FakeStreamSource)[0]
  assert.equal(src.stream, stream, 'the host\'s stream, as given')
  const peers = peersOf(s)
  const pv = peers.peers.get(1)!
  assert.ok(src.outputs[0] === pv.gain && pv.gain.outputs[0] === pv.wall && pv.wall.outputs[0] === pv.pan.node, 'stream → level → wall → panner')
  assert.ok(reachesDestination(ctx, pv.pan.node))
  assert.deepEqual([pv.pan.node.panningModel, pv.pan.node.refDistance, pv.pan.node.rolloffFactor], ['HRTF', SPEECH.refDistance, SPEECH.rolloff])
  assert.equal(pv.wall.frequency.automationRate, 'k-rate')
  assert.equal(pv.gain.gain.value, 0, 'silent until placed')
  assert.equal(pv.live, false)
  assert.equal(s.status().voices, 0)
  tick(s, frame())
  p!.place(210, 205, 1)
  assert.deepEqual([pv.pan.node.positionX.target, pv.pan.node.positionY.target, pv.pan.node.positionZ.target], [210, SPEECH.height, 205])
  assert.equal(pv.pan.node.positionX.events.at(-1)!.kind, 'set', 'the first placement jumps')
  const up = pv.gain.gain.events.at(-1)!
  assert.deepEqual([up.kind, up.v], ['target', SPEECH.level * OCCLUSION.one.gain], 'swells in to the level the wall allows')
  assert.deepEqual([pv.wall.frequency.target, pv.wall.frequency.events.at(-1)!.kind], [OCCLUSION.one.cutoff, 'set'])
  assert.equal(s.status().voices, 1, 'counted while it sounds')
  // The frame moves them, with the speech follow; the wall opens with the occlusion glide; unknown ids are ignored.
  tick(s, frame({ peers: [{ id: 1, x: 212, z: 206, walls: 0 }, { id: 9, x: 0, z: 0 }] }))
  assert.deepEqual([pv.pan.node.positionX.target, pv.pan.node.positionZ.target], [212, 206])
  assert.equal(pv.pan.node.positionX.events.at(-1)!.kind, 'line', 'on their way, not there at once')
  assert.deepEqual([pv.gain.gain.target, pv.wall.frequency.target], [SPEECH.level, OCCLUSION.open])
  assert.equal(pv.wall.frequency.events.at(-1)!.tau, OCCLUSION.glide)
  assert.equal(ctx.of(FakePanner).length, panners + 1, 'no panner per frame')
  // Detach: a fade, then the nodes are let go once it is inaudible.
  p!.detach()
  const down = pv.gain.gain.events.at(-1)!
  assert.deepEqual([down.kind, down.v, down.tau], ['target', 0, SPEECH.fade])
  assert.equal(s.status().voices, 0)
  assert.equal(peers.peers.has(1), false)
  assert.equal(peers.fading.length, 1)
  tick(s, frame({ peers: [{ id: 1, x: 300, z: 300 }] }), SPEECH.fade * 6 + 0.01)
  assert.equal(src.outputs.length, 0, 'released once silent')
  assert.equal(peers.fading.length, 0)
  assert.doesNotThrow(() => { p!.detach(); p!.place(1, 1) })
  // A second attach of the same id lets the first go; a source that cannot be made is a null, not a throw.
  const q = s.attachPeer(stream, 2), r = s.attachPeer(stream, 2)
  assert.ok(q && r && q !== r)
  assert.equal(peers.peers.size, 1)
  ctx.createMediaStreamSource = () => { throw new Error('NotSupportedError') }
  assert.equal(s.attachPeer(stream, 3), null)
  assert.equal(s.status().state, 'running')
  assert.equal(s.attachPeer(stream, Number.NaN), null)
  s.setEnabled(false)
  assert.equal(s.attachPeer(stream, 4), null, 'off: refused like speech')
  s.setEnabled(true)
  s.dispose()
  assert.equal(peers.peers.size, 0, 'dispose lets every peer go')
}))

test('peers: without a MediaStream source in the browser attachPeer is null and nothing else changes', withFakes(() => {
  const s = new Soundscape()
  s.unlock()
  const ctx = ctxOf()
  const n = ctx.nodes.length
  assert.equal(s.attachPeer({} as unknown as MediaStream, 1), null)
  assert.equal(ctx.nodes.length, n)
  assert.equal(s.status().state, 'running')
  s.dispose()
}))

test('every sound start, change and stop is reported once with its position; a listener that throws cannot take the sound down', withFakes(async () => {
  const s = new Soundscape()
  const events: CaptionEvent[] = []
  s.onSound = (e) => events.push(e)
  const quiet = { near: 0, waiting: 0, crossing: 0 }
  const of = (kind: CaptionEvent['kind'], phase?: CaptionEvent['phase']) => events.filter((e) => e.kind === kind && (phase === undefined || e.phase === phase))
  s.update(frame({ cars: [car(210, 205, 11)] }))
  s.cue(1, 1)
  s.chime('success')
  assert.equal(events.length, 0, 'no event before unlock')
  s.unlock()
  const ctx = ctxOf()
  while (graphOf(s).babbleJob) tick(s, frame({ crowd: quiet }))
  assert.equal(events.length, 0, 'nothing sounds in an empty street')
  // A car driving at the listener: its voice starts at its nose, approaching.
  const cars = [car(210, 205, 5, -Math.PI / 2)]
  tick(s, frame({ cars, crowd: quiet }))
  assert.equal(of('engine').length, 1)
  const start = of('engine')[0]
  assert.deepEqual([start.phase, start.source, start.detail, start.t], ['start', 0, 'approaching', ctx.currentTime])
  near(start.x, 210 - VOICE.nose, 1e-6); near(start.z, 205, 1e-6)
  assert.equal(of('tyres').length, 0, 'the engine is louder than the tyres at 18 km/h')
  // Held at that speed, the line is only refreshed (a repeated start), not retexted.
  events.length = 0
  for (let i = 0; i < 300; i++) tick(s, frame({ cars, crowd: quiet }))
  assert.ok(of('engine', 'start').length >= 1 && of('engine', 'start').length <= 5 / CAPTION_REFRESH + 1, `${of('engine', 'start').length} refreshes in 5 s`)
  assert.equal(of('engine', 'change').length, 0)
  // Speeding up: a gear shift, then the tyres take over.
  events.length = 0
  for (let v = 5; v <= 24; v += 1) { cars[0] = car(210, 205, v, -Math.PI / 2); tick(s, frame({ cars, crowd: quiet })) }
  assert.ok(of('engine', 'change').some((e) => e.detail === 'up'), 'shifted up')
  assert.deepEqual(of('tyres').map((e) => [e.phase, e.source]), [['start', 0]])
  // Gone out of range: the engine and the tyres stop, once.
  events.length = 0
  cars[0] = car(600, 600, 24, 0)
  for (let i = 0; i < 10; i++) tick(s, frame({ cars, crowd: quiet }))
  assert.deepEqual(of('engine').map((e) => [e.phase, e.source]), [['stop', 0]])
  assert.deepEqual(of('tyres').map((e) => [e.phase, e.source]), [['stop', 0]])
  // The walk signal at the intersection, per axis.
  events.length = 0
  const at = { x: 240, z: 200 }
  tick(s, frame({ walk: { ew: false, ns: true }, intersection: at, crowd: quiet }))
  assert.deepEqual(of('walk-signal').map((e) => [e.phase, e.source, e.x, e.z, e.detail]), [['start', 0, 240, 200, 'ns']])
  for (let i = 0; i < 10; i++) tick(s, frame({ walk: { ew: false, ns: true }, intersection: at, crowd: quiet }))
  assert.equal(of('walk-signal', 'stop').length, 0)
  tick(s, frame({ walk: { ew: true, ns: false }, intersection: at, crowd: quiet }))
  assert.deepEqual(of('walk-signal').slice(-2).map((e) => [e.phase, e.source, e.detail]), [['start', 1, 'ew'], ['stop', 0, 'ns']])
  tick(s, frame({ intersection: at, crowd: quiet }))
  // The recruitment cue and the ping, where they sound.
  events.length = 0
  assert.ok(s.cue(203, 208))
  assert.deepEqual(of('cue').map((e) => [e.phase, e.x, e.z]), [['start', 203, 208]])
  assert.ok(s.cuePing(220, 230))
  assert.deepEqual(of('ping').map((e) => [e.phase, e.x, e.z]), [['start', 220, 230]])
  const shots = ctx.of(FakeBufferSource).slice(-2)
  assert.notEqual(shots[0].buffer, shots[1].buffer, 'the ping has its own buffer')
  assert.equal(shots[1].buffer!.length, pingLength(SYNTH_RATE))
  shots[0].onended?.()
  assert.deepEqual(of('cue', 'stop').length, 1, 'a shot that played out stops its caption')
  // The check chime has no place: every event carries NaN for both, and overlapping chimes stop once, with the last.
  events.length = 0
  assert.ok(s.chime('success', 'Piloting'))
  assert.ok(s.chime('critical'))
  assert.deepEqual(of('chime'), [
    { kind: 'chime', phase: 'start', source: 0, x: NaN, z: NaN, t: ctx.currentTime, detail: 'success', label: 'Piloting' },
    { kind: 'chime', phase: 'start', source: 0, x: NaN, z: NaN, t: ctx.currentTime, detail: 'critical' },
  ])
  const chimes = ctx.of(FakeBufferSource).slice(-2)
  chimes[0].onended?.()
  assert.equal(of('chime', 'stop').length, 0, 'one still sounds')
  chimes[1].onended?.()
  chimes[1].onended?.()
  assert.deepEqual(of('chime', 'stop').map((e) => [e.source, Number.isNaN(e.x), Number.isNaN(e.z)]), [[0, true, true]], 'stopped once, with the last')
  // Captioned, it is the text alone: no arrow, no distance.
  const track = new CaptionTrack()
  for (const e of of('chime')) track.push(e, { x: 200, z: 205, yaw: 0 })
  assert.deepEqual(track.lines(ctx.currentTime).map(captionText), ['[chime: critical success]'])
  // Speech carries the words and the speaker; it follows them and says when a wall comes between; a stop ends it.
  const buffer = await s.decodeSpeech(clipBytes(2))
  events.length = 0
  const u = s.speak(buffer, 203, 208, 0, 'over here', { agent: 12, label: 'Pedestrian 12 (Rust)' })
  assert.deepEqual(of('speech'), [{ kind: 'speech', phase: 'start', source: 12, x: 203, z: 208, t: ctx.currentTime, text: 'over here', label: 'Pedestrian 12 (Rust)', agent: 12, detail: 'clear' }])
  s.update(frame({ dt: 0.05, speaker: { x: 206, z: 210, walls: 1 }, crowd: quiet }))
  const change = of('speech', 'change')
  assert.equal(change.length, 1)
  assert.deepEqual([change[0].source, change[0].x, change[0].z, change[0].text, change[0].detail], [12, 206, 210, 'over here', 'muffled'])
  u.stop()
  assert.deepEqual(of('speech', 'stop').map((e) => [e.source, e.agent]), [[12, 12]])
  events.length = 0
  s.speak(buffer, 203, 208)
  const src = speechOf(s).source!
  src.onended?.()
  assert.deepEqual(of('speech').map((e) => [e.phase, e.source]), [['start', 0], ['stop', 0]], 'played out: ended on its own')
  // The cabin, with no place of its own.
  events.length = 0
  const driven = [car(200, 205, 5, 0, true)]
  tick(s, frame({ cars: driven, interior: true, crowd: quiet }))
  tick(s, frame({ cars: driven, interior: false, crowd: quiet }))
  assert.deepEqual(of('cabin').map((e) => [e.phase, Number.isNaN(e.x), Number.isNaN(e.z)]), [['start', true, true], ['stop', true, true]])
  assert.equal(of('engine', 'start').length, 1, 'the driven car is not captioned; it is once it is driven no more')
  // The murmur: a busy daytime crowd starts it at a bed; an empty street ends it.
  events.length = 0
  tick(s, frame())
  const murmur = of('murmur')
  assert.equal(murmur.length, 1)
  assert.deepEqual([murmur[0].phase, murmur[0].detail, Number.isFinite(murmur[0].x + murmur[0].z)], ['start', 'busy', true])
  tick(s, frame({ crowd: { near: 10, waiting: 10, crossing: 0 } }))
  assert.deepEqual(of('murmur').at(-1)!.detail, 'quiet', 'retexted as the crowd thins')
  tick(s, frame({ crowd: quiet }))
  assert.equal(of('murmur').at(-1)!.phase, 'stop')
  // Every event is a fresh object with a finite time on the audio clock.
  for (const e of events) assert.ok(Number.isFinite(e.t) && e.t <= ctx.currentTime)
  assert.equal(new Set(events).size, events.length)
  assert.equal(s.clock, ctx.currentTime)
  // A listener that throws: the pass finishes, the stack keeps running.
  s.onSound = () => { throw new Error('caption fault') }
  assert.doesNotThrow(() => { for (let i = 0; i < 5; i++) tick(s, frame({ cars: [car(205, 205, 10)] })) })
  assert.equal(s.status().state, 'running')
  assert.ok(graphOf(s).voices.some((v) => v.car === 0), 'the car is voiced all the same')
  s.onSound = null
  const t = s.clock
  s.dispose()
  assert.equal(s.clock, t, 'the clock holds where it stopped')
}))

// Local split screen (Design B): several soundscapes over one shared context, each in head space

/** The number of panners one soundscape builds: car voices (the engine's place and the exhaust's tips of each), murmur beds, the walk tones, the cues, speech. */
/** The air's beds (AIR): two more places and two more loops in every graph, playing from the moment it is built. */
const AIRS = AIR.rates.length
const pannersOf = (voices: number, beds: number, sky: number = GRADES[0].sky) => voices * 2 + beds + AIRS + sky + 1 + CUE.slots + 1

test('toHeadSpace: a rigid move into the head frame, the inverse of listenerBasis, right of the head to +x and ahead to −z', () => {
  const rng = createRng(0x5ea7)
  const b = new Float32Array(6)
  const out = { x: 0, y: 0, z: 0 }
  for (let i = 0; i < 100; i++) {
    const yaw = (rng() - 0.5) * 4 * Math.PI, pitch = (rng() - 0.5) * 2.9
    const L = { x: rng() * 400, y: 1.7, z: rng() * 400 }
    const P = { x: rng() * 400, y: rng() * 3, z: rng() * 400 }
    listenerBasis(yaw, pitch, b)
    toHeadSpace(b, L.x, L.y, L.z, P.x, P.y, P.z, out)
    const d = Math.hypot(P.x - L.x, P.y - L.y, P.z - L.z)
    near(Math.hypot(out.x, out.y, out.z), d, 1e-6 * d, 'the distance is unchanged (the basis is single precision)')
    // Back to the world through the camera's own rotation (YXZ, as listenerBasis): the inverse holds.
    const back = new Vector3(out.x, out.y, out.z).applyEuler(new Euler(pitch, yaw, 0, 'YXZ'))
    near(back.x, P.x - L.x, 1e-3); near(back.y, P.y - L.y, 1e-3); near(back.z, P.z - L.z, 1e-3)
  }
  listenerBasis(0, 0, b)
  toHeadSpace(b, 200, 1.7, 205, 210, 1.7, 205, out)
  assert.deepEqual([out.x, out.y, out.z].map((v) => Math.round(v * 1e6) / 1e6 + 0), [10, 0, 0], 'yaw 0: +x is to the right')
  toHeadSpace(b, 200, 1.7, 205, 200, 1.7, 195, out)
  assert.deepEqual([out.x, out.y, out.z].map((v) => Math.round(v * 1e6) / 1e6 + 0), [0, 0, -10], 'yaw 0: −z is ahead')
  listenerBasis(-Math.PI / 2, 0, b)
  toHeadSpace(b, 200, 1.7, 205, 210, 1.7, 205, out)
  assert.deepEqual([out.x, out.y, out.z].map((v) => Math.round(v * 1e6) / 1e6 + 0), [0, 0, -10], 'turned to +x: the same point is ahead')
})

test('rooms: a room known from the first moment rings at once, the same in both ears, and once there is a noise for each ear it rings round the head; a light sound keeps the one', withFakes(() => {
  FakeContext.reverb = true
  const s = new Soundscape()
  s.unlock()
  const ctx = ctxOf(), rv = reverbOf(s)!
  assert.deepEqual(channelsOf(rv.hall).slice(0, 2), [1, 'explicit'], 'what is sent into it is one sound: the tail tells the ears apart')
  tick(s, frame({ room: CANYON }))
  const plain = rv.on!, one = plain.convolver.buffer!
  assert.equal(one.channels.length, 1)
  const expected = new Float32Array(one.length)
  renderImpulse(ringsFor(CANYON), ctx.sampleRate, REVERB.seed, expected)
  assert.deepEqual(one.data, expected)
  assert.equal(plain.key, `${tailStep(sabineRt60(CANYON))}`)
  let passes = 0
  while (!worksOf(s).ears) { tick(s, frame({ room: CANYON })); assert.ok(++passes < 2000, 'the noise was never done') }
  assert.equal(worksOf(s).ears![0].length, impulseLength(ACOUSTICS.impulse.maxSeconds, ctx.sampleRate), 'enough for the longest tail there is')
  // It takes over as another room's would.
  tick(s, frame({ room: CANYON }))
  assert.ok(rv.on !== plain && plain.convolver.buffer === one)
  const two = rv.on!.convolver.buffer!
  assert.equal(two.channels.length, 2)
  assert.equal(two.length, one.length)
  assert.ok(two.channels[0].some((v, i) => v !== two.channels[1][i]), 'each ear has its own')
  near(rv.beds.param.target, eavesdrop(MURMUR.spread, 0).reverbSend, 1e-9, 'and nothing stops for it')
  s.dispose()

  const light = new Soundscape()
  light.setGrade('light')
  light.unlock()
  for (let i = 0; i < 200; i++) tick(light, frame({ room: CANYON }))
  assert.equal(worksOf(light).ears, null, 'no work done for a tail it does not play')
  assert.equal(reverbOf(light)!.on!.convolver.buffer!.channels.length, 1)
  light.dispose()
}))

test('two soundscapes on one page own separate contexts and listeners; disposing one closes only its context', withFakes(() => {
  const a = new Soundscape(), b = new Soundscape()
  a.unlock()
  b.unlock()
  assert.equal(FakeContext.instances.length, 2)
  const [ca, cb] = FakeContext.instances
  tick(a, frame({ listener: { x: 10, y: 1.7, z: 20, yaw: 0, pitch: 0 } }))
  ctxOf().currentTime += 1 / 60
  b.update(frame({ listener: { x: 10, y: 1.7, z: 20, yaw: Math.PI, pitch: 0 } }))
  near((ca.listener as ParamListener).forwardZ.target, -1, 1e-6, 'A looks down −z')
  near((cb.listener as ParamListener).forwardZ.target, 1, 1e-6, 'B looks down +z')
  assert.equal(ca.of(FakePanner).length, pannersOf(VOICE.count, MURMUR.sources))
  assert.equal(cb.of(FakePanner).length, pannersOf(VOICE.count, MURMUR.sources))
  a.dispose()
  assert.equal(ca.state, 'closed')
  assert.equal(cb.state, 'running', 'B plays on')
  assert.equal(b.status().state, 'running')
  b.dispose()
  assert.equal(cb.state, 'closed')
}))

test('a shared context in head space: one context, the listener left at the identity, every source placed relative to its head', withFakes(() => {
  const share = sharedAudioContext()
  const p1 = new Soundscape({ context: share, space: 'head' })
  const p2 = new Soundscape({ context: share, space: 'head' })
  p1.unlock()
  p2.unlock()
  assert.equal(FakeContext.instances.length, 1, 'one context for both')
  const ctx = ctxOf()
  const l = ctx.listener as ParamListener
  const params = [l.positionX, l.positionY, l.positionZ, l.forwardX, l.forwardY, l.forwardZ, l.upX, l.upY, l.upZ]
  while (graphOf(p1).babbleJob) { tick(p1, frame()); p2.update(frame()) }
  const identity = [0, 0, 0, 0, 0, -1, 0, 1, 0]
  params.forEach((p, i) => near(p.target, identity[i], 1e-9, `listener param ${i} at the identity`))
  const events = params.map((p) => p.events.length)
  // The car sits 10 m to the right of player 1 (yaw 0) and straight ahead of player 2 (turned to +x), nose on +x.
  const cars = [car(210, 205, 0, Math.PI / 2)]
  const f1 = frame({ cars, listener: { x: 200, y: 1.7, z: 205, yaw: 0, pitch: 0 } })
  const f2 = frame({ cars, listener: { x: 200, y: 1.7, z: 205, yaw: -Math.PI / 2, pitch: 0 } })
  for (let i = 0; i < 30; i++) { tick(p1, f1); p2.update(f2) }
  params.forEach((p, i) => assert.equal(p.events.length, events[i], 'the listener is never moved again'))
  const v1 = graphOf(p1).voices.find((v) => v.car === 0)!
  const v2 = graphOf(p2).voices.find((v) => v.car === 0)!
  near(v1.pan.node.positionX.target, 10 + VOICE.nose, 0.02, 'to the right of player 1')
  near(v1.pan.node.positionY.target, VOICE.height - 1.7, 1e-6)
  near(v1.pan.node.positionZ.target, 0, 0.02)
  near(v2.pan.node.positionX.target, 0, 0.02)
  near(v2.pan.node.positionZ.target, -(10 + VOICE.nose), 0.02, 'ahead of player 2')
  const d = Math.hypot(10 + VOICE.nose, VOICE.height - 1.7)
  near(Math.hypot(v1.pan.node.positionX.target, v1.pan.node.positionY.target, v1.pan.node.positionZ.target), d, 1e-3, 'the distance is the world distance')
  near(Math.hypot(v2.pan.node.positionX.target, v2.pan.node.positionY.target, v2.pan.node.positionZ.target), d, 1e-3)
  // The Doppler reads the world, not the head: both players hear the same pitch from the same still car.
  near(v1.freq.param.target, v2.freq.param.target, 1e-9)
  // The beds sit on the sidewalks in the world (murmurLayout) and in the head frame here: the same distances.
  const layout = new Float32Array(8)
  murmurLayout(200, 205, layout)
  const bed = graphOf(p1).beds[0].pan.node
  near(Math.hypot(bed.positionX.target, bed.positionY.target, bed.positionZ.target), Math.hypot(layout[0] - 200, MURMUR.height - 1.7, layout[1] - 205), 1e-3)
  // The world-space default is untouched: a third soundscape of its own moves its listener as before.
  const alone = new Soundscape()
  alone.unlock()
  const own = ctxOf()
  assert.notEqual(own, ctx)
  tick(alone, frame({ listener: { x: 10, y: 1.7, z: 20, yaw: 0, pitch: 0 } }))
  near((own.listener as ParamListener).positionX.target, 10, 1e-9)
  alone.dispose()
  p1.dispose()
  assert.equal(ctx.state, 'running', 'the context lives on for player 2')
  assert.equal(p2.status().state, 'running')
  p2.dispose()
  assert.equal(ctx.state, 'closed', 'the last player out closes it')
  assert.equal(FakeContext.instances.length, 2)
}))

test('four players: panners = 4 × (voices + beds + sky + 1 + CUE.slots + 1) with the per-player pools; each reports its own voices', withFakes(() => {
  const share = sharedAudioContext()
  const players = [0, 1, 2, 3].map(() => new Soundscape({ context: share, space: 'head', voices: 3, beds: 2, sky: 2 }))
  for (const p of players) p.unlock()
  assert.equal(FakeContext.instances.length, 1)
  const ctx = ctxOf()
  assert.equal(ctx.of(FakePanner).length, 4 * pannersOf(3, 2, 2))
  assert.equal(ctx.of(FakeCompressor).length, 8, 'a leveller and a limiter each')
  const limiters = ctx.of(FakeCompressor).filter((c) => c.outputs.includes(ctx.destination))
  assert.equal(limiters.length, 4, 'a limiter each, into the one destination')
  const levellers = ctx.of(FakeCompressor).filter((c) => !limiters.includes(c))
  const past = (c: FakeNode): FakeNode => { let n = c.outputs[0]; while (!(n instanceof FakeCompressor)) n = n.outputs[0]; return n }
  assert.equal(new Set(levellers.map(past)).size, 4, 'and each leveller on its way to a limiter of its own')
  for (const p of players) while (graphOf(p).babbleJob) tick(p, frame({ crowd: { near: 0, waiting: 0, crossing: 0 } }))
  const cars = [car(210, 205, 8, Math.PI / 2), car(200, 215, 8), car(190, 205, 8, -Math.PI / 2), car(200, 195, 8, Math.PI), car(220, 205, 8, Math.PI / 2)]
  const quiet = { near: 0, waiting: 0, crossing: 0 }
  const far = { x: 900, y: 1.7, z: 900, yaw: 0, pitch: 0 }
  for (let i = 0; i < 30; i++) {
    tick(players[0], frame({ cars, crowd: quiet }))
    players[1].update(frame({ cars, crowd: quiet, listener: far }))
    players[2].update(frame({ cars, crowd: { near: 80, waiting: 40, crossing: 20 } }))
    players[3].update(frame({ cars: [], crowd: quiet, walk: { ew: true, ns: true } }))
  }
  assert.equal(players[0].status().voices, 3, 'three of five cars, the pool is three')
  assert.equal(players[1].status().voices, 0, 'nothing within range of player 2')
  assert.equal(players[2].status().voices, 3 + 2, 'cars and the two beds')
  assert.equal(players[3].status().voices, 2, 'the two walk tones')
  for (const p of players) p.dispose()
  assert.equal(ctx.state, 'closed')
}))

test('head-space cut: a turn of 90° or more jumps every placed source instead of gliding it round the head', withFakes(() => {
  const share = sharedAudioContext()
  const s = new Soundscape({ context: share, space: 'head' })
  s.unlock()
  const cars = [car(210, 205, 8, Math.PI / 2)]
  const lastKind = (p: FakeParam) => p.events[p.events.length - 1].kind
  tick(s, frame({ cars, listener: { x: 200, y: 1.7, z: 205, yaw: 0, pitch: 0 } }))
  const v = graphOf(s).voices.find((x) => x.car === 0)!
  assert.equal(lastKind(v.pan.node.positionX), 'set', 'the first placement jumps')
  tick(s, frame({ cars, listener: { x: 200.5, y: 1.7, z: 205, yaw: 0.05, pitch: 0 } }))
  assert.equal(lastKind(v.pan.node.positionX), 'line', 'ordinary motion goes in lines')
  tick(s, frame({ cars, listener: { x: 200.5, y: 1.7, z: 205, yaw: 0.05 + Math.PI * 0.97, pitch: 0 } }))
  for (const p of [v.pan.node.positionX, v.pan.node.positionZ]) assert.equal(lastKind(p), 'set', 'the car is on the other side now')
  for (const b of graphOf(s).beds) assert.equal(lastKind(b.pan.node.positionX), 'set', 'the beds too')
  assert.ok(v.pan.node.positionX.value < 0, 'and to the left after the turn')
  tick(s, frame({ cars, listener: { x: 200.5, y: 1.7, z: 205, yaw: 0.1 + Math.PI * 0.97, pitch: 0 } }))
  assert.equal(lastKind(v.pan.node.positionX), 'line', 'and in lines again afterwards')
  s.dispose()
}))

test('a shared context survives a soundscape that fails or is left locked; pool options are clamped', withFakes(() => {
  const share = sharedAudioContext()
  const a = new Soundscape({ context: share, space: 'head', voices: 0, beds: 99 })
  const b = new Soundscape({ context: share, space: 'head', voices: Number.NaN, beds: 2.7 })
  const locked = new Soundscape({ context: share, space: 'head' })
  a.unlock()
  b.unlock()
  const ctx = ctxOf()
  assert.equal(graphOf(a).voices.length, 1, 'at least one voice')
  assert.equal(graphOf(a).beds.length, MURMUR.sources, 'no more beds than the layout has')
  assert.equal(graphOf(b).voices.length, VOICE.count, 'NaN is the default')
  assert.equal(graphOf(b).beds.length, 2, 'rounded down')
  // A broken frame takes one soundscape down (unsupported from then on) and leaves the context to the other.
  tick(a, frame({ listener: { x: 1e39, y: 1.7, z: 205, yaw: 0, pitch: 0 }, cars: [car(1e39, 205, 8)] }))
  assert.ok(a.status().state === 'running' || a.status().state === 'unsupported')
  a.dispose()
  assert.equal(ctx.state, 'running')
  assert.equal(b.status().state, 'running')
  locked.dispose()
  assert.equal(ctx.state, 'running', 'a soundscape that never unlocked held nothing')
  b.dispose()
  assert.equal(ctx.state, 'closed')
  assert.equal(FakeContext.instances.length, 1)
}))

test('the refusal chime plays its own buffer on the chime\'s gain, captioned as refused', withFakes(() => {
  const s = new Soundscape()
  s.unlock()
  const ctx = ctxOf()
  const ch = chimeOf(s)
  const heard: { detail?: string; label?: string }[] = []
  s.onSound = (e) => { if (e.kind === 'chime' && e.phase === 'start') heard.push({ detail: e.detail, label: e.label }) }
  ctx.currentTime = 1
  assert.equal(s.chime('refused', 'step out'), true)
  const src = ctx.of(FakeBufferSource).at(-1)!
  assert.equal(src.buffer, ch.refused)
  assert.equal(src.outputs[0], ch.gain)
  assert.deepEqual(heard, [{ detail: 'refused', label: 'step out' }])
}))

// ---------------------------------------------------------------------------- each vehicle's own powertrain

interface TrainVoice {
  car: number; fading: boolean; gear: number; rpm: number; waves: string; pipe: number
  pan: { node: FakePanner }; tail: { node: FakePanner }
  freq: { param: FakeParam }; pipeFreq: { param: FakeParam }; whineFreq: { param: FakeParam }; pipeCut: { param: FakeParam }; squealCut: { param: FakeParam }
  engineGain: { param: FakeParam }; tyreGain: { param: FakeParam }; pipeNear: { param: FakeParam }; pipeFar: { param: FakeParam }
  raspGain: { param: FakeParam }; raspDepth: { param: FakeParam }; whineGain: { param: FakeParam }; squealGain: { param: FakeParam }
  formants: [FakeBiquad, FakeBiquad]; raspBand: FakeBiquad; oscs: [FakeOsc, FakeOsc, FakeOsc]
  popGain: { param: FakeParam }; popBand: FakeBiquad; airGain: { param: FakeParam }; airBand: FakeBiquad
  wallCut: { param: FakeParam }; wallGain: { param: FakeParam }
  echoes: [EchoView, EchoView] | null; echoIn: FakeGain | null
}
interface EchoView { pan: { node: FakePanner }; delay: { param: FakeParam }; gain: { param: FakeParam } }
const trainsOf = (s: Soundscape) => (s as unknown as { graph: { voices: TrainVoice[]; waves: Record<string, [unknown, unknown, unknown]> } }).graph
const voiceOf = (s: Soundscape, index: number): TrainVoice => trainsOf(s).voices.find((v) => v.car === index)!
const LEVELS = ['engineGain', 'tyreGain', 'pipeNear', 'pipeFar', 'raspGain', 'raspDepth', 'whineGain', 'squealGain'] as const

test('the pool\'s own numbers agree with the powertrains\': the sedan\'s engine sits where the voice always sat', () => {
  const out = { engine: [0, 0, 0] as [number, number, number], exhaust: [0, 0, 0] as [number, number, number] }
  emittersOf(KIND.sedan, pipeOf(0), out)
  assert.deepEqual(out.engine, [VOICE.nose, VOICE.height, 0])
  assert.equal(ENGINE.fundamental, 1 / 120, 'the oscillators run at the cycle\'s rate: half the crank\'s')
  assert.ok(VOICE.tail[0] < VOICE.tail[1] && VOICE.tail[1] < VOICE.maxDistance)
  assert.equal(carLoudness(12), carLoudness(12, 1))
  assert.ok(carLoudness(12, loudnessOf(POWERTRAINS.dieselSix)) > carLoudness(12) && carLoudness(12, loudnessOf(POWERTRAINS.motor)) < carLoudness(12))
  near(carLoudness(30, 0), tyreLevel(30), 1e-12, 'a silent engine still has its tyres')
  // The loudest pipe on the loudest engine at full voice, as the pool plays it: under the tyres' own ceiling.
  const loudest = Math.max(...Object.values(POWERTRAINS).map((p) => exhaustLevel(p, p.redlineRpm, 1))) * Math.max(...PIPES.map((p) => p.gain)) * TRAIN.pipe
  assert.ok(loudest > 0.5 && loudest < 0.8, `${loudest}`)
  assert.ok(TRAIN.rasp > 0 && TRAIN.raspDepth > 0 && TRAIN.squeal > 1 && TRAIN.squealQ > 10 && TRAIN.shiftCut > 0.05 && TRAIN.shiftLoad < 0.5 && TRAIN.blip > 0.4 && TRAIN.blipTo < 0.7)
})

test('a voice takes its car\'s powertrain: the waves, the pipe\'s resonances, the engine and the exhaust in step', withFakes(() => {
  const s = new Soundscape()
  s.unlock()
  const g = trainsOf(s)
  assert.deepEqual(Object.keys(g.waves).sort(), Object.keys(POWERTRAINS).sort())
  for (const p of Object.values(POWERTRAINS)) assert.equal(g.waves[p.id][1] === null, p.fuel === 'electric', `${p.id}: only a motor has no exhaust wave`)
  const cars: CarSample[] = [{ ...car(206, 205, 9, 0), kind: KIND.coupe, throttle: 0.4 }, { ...car(196, 205, 0, 0), kind: KIND.coach }, car(200, 212, 9, 0)]
  for (let i = 0; i < 30; i++) tick(s, frame({ cars }))
  const coupe = voiceOf(s, 0), coach = voiceOf(s, 1), sedan = voiceOf(s, 2)
  assert.deepEqual([coupe.waves, coach.waves, sedan.waves], ['eight', 'dieselSix', 'four'])
  for (const [v, id] of [[coupe, 'eight'], [coach, 'dieselSix'], [sedan, 'four']] as const) {
    assert.deepEqual(v.oscs.map((o) => o.wave), [...g.waves[id]], `${id}: the three oscillators play its waves`)
    const p = POWERTRAINS[id]
    for (let i = 0; i < 2; i++) {
      assert.equal(v.formants[i].type, 'peaking')
      assert.equal(v.formants[i].frequency.target, p.formants[i][0])
      assert.equal(v.formants[i].gain.target, p.formants[i][1], 'the factory pipe adds no ring')
      assert.equal(v.formants[i].Q.target, p.formants[i][2])
    }
    assert.equal(v.raspBand.frequency.target, p.rasp[0])
    assert.equal(v.pipeFreq.param.target, v.freq.param.target, `${id}: one engine, two voices, one rate`)
    assert.ok(v.engineGain.param.target > 0 && v.pipeNear.param.target > 0 && v.raspGain.param.target > 0 && v.raspDepth.param.target > 0, id)
  }
  // The coupe's own gearbox and revs, not the sedan's; the coach idles at its own idle.
  const scale = carTimbre(0), eight = POWERTRAINS.eight
  const gear = gearOf(eight, 9, 0, wheelRadiusOf(KIND.coupe), scale, 0.4)
  assert.equal(coupe.gear, gear)
  const doppler = dopplerFactor(206, 205 + VOICE.nose, 0, 9, 200, 205, 0, 0)
  near(coupe.freq.param.target, rpmOf(eight, 9, gear, 0.4, wheelRadiusOf(KIND.coupe), scale) * ENGINE.fundamental * scale * doppler, coupe.freq.param.target * 0.01)
  near(coach.freq.param.target, POWERTRAINS.dieselSix.idleRpm * ENGINE.fundamental * carTimbre(1), coach.freq.param.target * 0.012)
  // The roughness rides the engine's own pulses: its oscillator drives the noise's gain.
  const drives = ctxOf().of(FakeGain).filter((gn) => gn.drives.length > 0)
  assert.equal(drives.length, VOICE.count, 'one modulator a voice')
  for (const v of g.voices) assert.ok(v.oscs[0].outputs.some((o) => o instanceof FakeGain && o.drives.includes(v.raspGain.param as FakeParam)), 'the engine oscillator, through its depth, into the roughness gain')
  s.dispose()
}))

test('the exhaust sounds from the tips of a car close by, and from the engine\'s place for one far off', withFakes(() => {
  const s = new Soundscape()
  s.unlock()
  const out = { engine: [0, 0, 0] as [number, number, number], exhaust: [0, 0, 0] as [number, number, number] }
  // Heading π/2: forward is +x, so the tail is towards −x and the car's right towards +z.
  const cars: CarSample[] = [{ ...car(204, 205, 0, Math.PI / 2), kind: KIND.sedan }, { ...car(200 + (VOICE.tail[0] + VOICE.tail[1]) / 2, 205, 0, Math.PI / 2), kind: KIND.sedan }, { ...car(200 + VOICE.tail[1] + 8, 205, 0, Math.PI / 2), kind: KIND.sedan }]
  for (let i = 0; i < 20; i++) tick(s, frame({ cars }))
  const close = voiceOf(s, 0), mid = voiceOf(s, 1), far = voiceOf(s, 2)
  emittersOf(KIND.sedan, pipeOf(0), out)
  near(close.tail.node.positionX.target, 204 + out.exhaust[0], 0.02)
  near(close.tail.node.positionY.target, out.exhaust[1], 1e-6)
  near(close.tail.node.positionZ.target, 205 + out.exhaust[2], 0.02)
  assert.ok(close.tail.node.positionX.target < 204 - 2 && close.pan.node.positionX.target > 204 + 1, 'the pipe behind, the engine ahead')
  assert.ok(close.pipeNear.param.target > 0)
  near(close.pipeFar.param.target, 0, 1e-9)
  assert.ok(mid.pipeNear.param.target > 0 && mid.pipeFar.param.target > 0, 'between the two, both')
  near(mid.pipeNear.param.target, mid.pipeFar.param.target, 1e-6)
  near(far.pipeNear.param.target, 0, 1e-9)
  assert.ok(far.pipeFar.param.target > 0)
  // Equal power across the hand-over: the same exhaust, whichever panner carries it.
  near(Math.hypot(mid.pipeNear.param.target, mid.pipeFar.param.target), close.pipeNear.param.target, close.pipeNear.param.target * 0.02)
  // A side exit is at the sill on the car's right; stacks stand up behind the cab. (A car's kind never changes under
  // a voice: only the pipe its build wears does.)
  cars[0] = { ...cars[0], pipe: 5 }
  for (let i = 0; i < 40; i++) tick(s, frame({ cars }))
  emittersOf(KIND.sedan, pipeOf(5), out)
  near(close.tail.node.positionZ.target, 205 + out.exhaust[2], 0.02)
  assert.ok(close.tail.node.positionZ.target > 205 + 0.5)
  cars[0] = { ...cars[0], pipe: 6 }
  for (let i = 0; i < 40; i++) tick(s, frame({ cars }))
  assert.ok(close.tail.node.positionY.target > 1.5, 'stacks end up high')
  s.dispose()
}))

test('throttle is heard: the revs flare against the converter, the exhaust opens up, an upshift cuts the torque for a moment', withFakes(() => {
  const s = new Soundscape()
  s.unlock()
  const cars: CarSample[] = [{ ...car(204, 205, 0, 0), kind: KIND.suv, throttle: 0 }]
  for (let i = 0; i < 30; i++) tick(s, frame({ cars }))
  const v = voiceOf(s, 0), six = POWERTRAINS.six
  const idleHz = v.freq.param.target, idleExhaust = v.pipeNear.param.target, idleCut = v.pipeCut.param.target
  near(v.rpm, six.idleRpm, 1)
  cars[0] = { ...cars[0], throttle: 1 }
  tick(s, frame({ cars }))
  assert.ok(v.rpm > six.idleRpm && v.rpm < six.stallRpm, `one pass on the revs are on their way up, not there: ${v.rpm}`)
  for (let i = 0; i < 60; i++) tick(s, frame({ cars }))
  near(v.rpm, six.stallRpm, 2)
  assert.ok(v.freq.param.target > idleHz * 2.5 && v.pipeNear.param.target > idleExhaust * 2.5 && v.pipeCut.param.target > idleCut * 2)
  // A reversing throttle is the same load: the sign is only the direction.
  cars[0] = { ...cars[0], throttle: -1 }
  for (let i = 0; i < 10; i++) tick(s, frame({ cars }))
  near(v.rpm, six.stallRpm, 2)
  // Flat out through first: the gear is held far past the light-driving shift point, and the upshift dips the exhaust.
  let dipped = false, peak = 0, before = 0
  for (let speed = 0; speed <= 24; speed += 0.05) {
    cars[0] = { ...cars[0], speed, throttle: 1 }
    const gear = v.gear
    before = v.pipeNear.param.target
    tick(s, frame({ cars }))
    if (v.gear > gear && !dipped) { dipped = v.pipeNear.param.target < before * 0.6; assert.ok(peak > six.upshiftRpm * 1.5, `first was held to ${Math.round(peak)} rpm`) }
    peak = Math.max(peak, v.rpm)
  }
  assert.ok(dipped, 'the torque cut of the first upshift')
  assert.ok(peak < six.redlineRpm)
  // An unreadable throttle is a closed one.
  cars[0] = { ...cars[0], speed: 0, throttle: Number.NaN }
  for (let i = 0; i < 120; i++) tick(s, frame({ cars }))
  near(v.rpm, six.idleRpm, 2)
  assert.equal(s.status().state, 'running')
  s.dispose()
}))

test('a pod has no engine note: an alert tone at low speed, a whine with its turns, nothing from a pipe', withFakes(() => {
  const s = new Soundscape()
  s.unlock()
  const cars: CarSample[] = [{ ...car(204, 205, 3, 0), kind: KIND.pod, throttle: 0.5 }]
  for (let i = 0; i < 30; i++) tick(s, frame({ cars }))
  const v = voiceOf(s, 0), motor = POWERTRAINS.motor
  assert.equal(v.waves, 'motor')
  const doppler = dopplerFactor(204, 205, 0, 3, 200, 205, 0, 0), scale = carTimbre(0)
  near(v.freq.param.target, alertHz(3) * scale * doppler, 0.5)
  near(v.pipeNear.param.target, 0, 1e-12); near(v.pipeFar.param.target, 0, 1e-12); near(v.raspGain.param.target, 0, 1e-12); near(v.raspDepth.param.target, 0, 1e-12)
  assert.ok(v.engineGain.param.target > 0 && v.whineGain.param.target > 0)
  const out = { hz: 0, level: 0 }
  whineOf(motor, 3, 0.55, 0, wheelRadiusOf(KIND.pod), out)
  near(v.whineFreq.param.target, out.hz * scale * doppler, out.hz * 0.01)
  const slow = v.whineFreq.param.target
  // At speed the alert is gone and the whine is an octave and more up.
  cars[0] = { ...cars[0], speed: 12 }
  for (let i = 0; i < 60; i++) tick(s, frame({ cars }))
  near(v.engineGain.param.target, 0, 1e-9)
  assert.ok(v.whineFreq.param.target > slow * 3)
  // Standing still it is silent but for nothing at all.
  cars[0] = { ...cars[0], speed: 0, throttle: 0 }
  for (let i = 0; i < 60; i++) tick(s, frame({ cars }))
  for (const k of LEVELS) near(v[k].param.target, 0, 1e-9, k)
  // A diesel's turbocharger: no whistle at idle, one under load once the boost has built.
  cars.push({ ...car(196, 205, 12, 0), kind: KIND.van, throttle: 0 })
  for (let i = 0; i < 30; i++) tick(s, frame({ cars }))
  const van = voiceOf(s, 1)
  near(van.whineGain.param.target, 0, 1e-9)
  cars[1] = { ...cars[1], throttle: 1 }
  tick(s, frame({ cars }))
  const early = van.whineGain.param.target
  for (let i = 0; i < 90; i++) tick(s, frame({ cars }))
  assert.ok(van.whineGain.param.target > 0.01 && van.whineGain.param.target > early * 5, 'the whistle trails the throttle')
  s.dispose()
}))

test('a tyre squeals when the car slides sideways or the handbrake locks it, and only then', withFakes(() => {
  const s = new Soundscape()
  s.unlock()
  // Heading 0: forward is +z. Straight ahead at 12 m/s: no squeal.
  const cars: CarSample[] = [{ ...car(204, 205, 12, 0), vx: 0, vz: 12 }]
  for (let i = 0; i < 20; i++) tick(s, frame({ cars }))
  const v = voiceOf(s, 0)
  near(v.squealGain.param.target, 0, 1e-12)
  const calm = v.squealCut.param.target
  // The tail steps out: 4 m/s across its own heading.
  cars[0] = { ...cars[0], vx: 4 }
  for (let i = 0; i < 10; i++) tick(s, frame({ cars }))
  assert.ok(v.squealGain.param.target > 1, `a sliding tyre is heard over the engine: ${v.squealGain.param.target}`)
  assert.ok(v.squealCut.param.target > calm, 'and sings higher the harder it slides')
  cars[0] = { ...cars[0], vx: 0 }
  for (let i = 0; i < 10; i++) tick(s, frame({ cars }))
  near(v.squealGain.param.target, 0, 1e-12)
  cars[0] = { ...cars[0], handbrake: true }
  for (let i = 0; i < 10; i++) tick(s, frame({ cars }))
  assert.ok(v.squealGain.param.target > 1, 'locked wheels at speed')
  cars[0] = { ...cars[0], speed: 0, vz: 0 }
  for (let i = 0; i < 10; i++) tick(s, frame({ cars }))
  near(v.squealGain.param.target, 0, 1e-12, 'a parked car with its handbrake on is silent')
  // A velocity that cannot be read is no slide.
  cars[0] = { ...cars[0], speed: 12, handbrake: false, vx: Number.NaN, vz: 12 }
  for (let i = 0; i < 10; i++) tick(s, frame({ cars }))
  near(v.squealGain.param.target, 0, 1e-12)
  assert.equal(s.status().state, 'running')
  s.dispose()
}))

test('the Garage: a changed exhaust is fitted at once and the engine is revved once to hear it', withFakes(() => {
  const s = new Soundscape()
  s.unlock()
  const listener = { x: 300, y: 1.9, z: 294, yaw: 0, pitch: 0 }
  const cars: CarSample[] = [{ ...car(300, 300, 0, 0, true), kind: KIND.coupe, throttle: 0, pipe: 0 }]
  // The Garage looks at the car from outside: not the cabin.
  for (let i = 0; i < 30; i++) tick(s, frame({ cars, listener, interior: false }))
  const v = voiceOf(s, 0), eight = POWERTRAINS.eight
  near(v.rpm, eight.idleRpm, 1)
  const stock = v.pipeNear.param.target, stockCut = v.pipeCut.param.target
  near(v.tail.node.positionZ.target, 300 - CAR.halfLength, 0.02)
  cars[0] = { ...cars[0], pipe: 3 }
  tick(s, frame({ cars, listener, interior: false }))
  assert.equal(v.pipe, 3)
  for (let i = 0; i < 2; i++) assert.equal(v.formants[i].gain.target, eight.formants[i][1] + pipeOf(3).ring)
  let peak = 0
  for (let i = 0; i < 20; i++) { tick(s, frame({ cars, listener, interior: false })); peak = Math.max(peak, v.rpm) }
  assert.ok(peak > eight.idleRpm * 3 && peak < eight.redlineRpm * 0.7, `the rev reached ${Math.round(peak)} rpm`)
  for (let i = 0; i < 120; i++) tick(s, frame({ cars, listener, interior: false }))
  near(v.rpm, eight.idleRpm, 2, 'and settles back to its idle')
  near(v.pipeNear.param.target, stock * pipeOf(3).gain, stock * 0.02, 'the same idle through a louder pipe')
  near(v.pipeCut.param.target, stockCut * pipeOf(3).bright, stockCut * 0.02, 'and a brighter one')
  // The same pipe again is no change: no second rev. Nor is one given to a car that is moving, or to another's car.
  for (let i = 0; i < 30; i++) { tick(s, frame({ cars, listener, interior: false })); assert.ok(v.rpm < eight.idleRpm + 3) }
  cars[0] = { ...cars[0], speed: 6, pipe: 4 }
  for (let i = 0; i < 120; i++) tick(s, frame({ cars, listener, interior: false }))
  assert.equal(v.pipe, 4)
  near(v.rpm, rpmOf(eight, 6, v.gear, 0, wheelRadiusOf(KIND.coupe), carTimbre(0)), 3)
  // An exhaust number that is none is the factory pipe.
  cars[0] = { ...cars[0], speed: 0, pipe: 99 }
  for (let i = 0; i < 200; i++) tick(s, frame({ cars, listener, interior: false }))
  near(v.pipeNear.param.target, stock, stock * 0.02)
  s.dispose()
}))

test('inside the car the driver\'s own exhaust is behind them, and every level of a voice fades before it changes car', withFakes(() => {
  const s = new Soundscape()
  s.unlock()
  const listener = { x: 300, y: 1.2, z: 300, yaw: Math.PI, pitch: 0 }
  const cars: CarSample[] = [{ ...car(300, 300.5, 9, 0, true), kind: KIND.sedan, throttle: 0.3, vx: 0, vz: 9 }]
  for (let i = 0; i < 20; i++) tick(s, frame({ cars, listener, interior: true }))
  const own = voiceOf(s, 0)
  near(own.pan.node.positionZ.target, 300 + CABIN.engineBay, 0.02)
  near(own.pan.node.positionY.target, 1.2 - CABIN.drop, 1e-6)
  assert.ok(own.tail.node.positionZ.target < 300 - 1.5, `the pipe is behind the seat: ${own.tail.node.positionZ.target}`)
  assert.ok(own.tail.node.positionY.target < 1.2 - 0.5, 'and low')
  assert.ok(own.pipeNear.param.target > 0)
  near(own.pipeFar.param.target, 0, 1e-12, 'always from its own place for the driver')
  near(own.pipeFreq.param.target, own.freq.param.target, 1e-9, 'no Doppler between a driver and their own car')
  // A pool of one, and a louder car arrives: the voice fades whole, switches silent, and comes back as the other car.
  const one = new Soundscape({ voices: 1 })
  one.unlock()
  const street: CarSample[] = [{ ...car(204, 205, 8, 0), kind: KIND.van, throttle: 0.6, vx: 3, vz: 8 }]
  for (let i = 0; i < 80; i++) tick(one, frame({ cars: street }))
  const v = trainsOf(one).voices[0]
  assert.equal(v.car, 0)
  for (const k of ['engineGain', 'tyreGain', 'pipeNear', 'raspGain', 'raspDepth', 'squealGain'] as const) assert.ok(v[k].param.target > 0, k)
  street[0] = { ...street[0], x: 260 }
  street.push({ ...car(201, 205, 12, 0), kind: KIND.coupe, throttle: 1 })
  tick(one, frame({ cars: street }))
  assert.ok(v.fading)
  for (const k of LEVELS) near(v[k].param.target, 0, 1e-12, `${k} fades`)
  tick(one, frame({ cars: street }), 0.3)
  assert.equal(v.car, 1)
  assert.equal(v.waves, 'eight')
  for (let i = 0; i < 30; i++) tick(one, frame({ cars: street }))
  for (const k of LEVELS) {
    let lastTarget: Ev | null = null
    for (const e of v[k].param.events) {
      if (e.kind === 'set') {
        assert.equal(e.v, 0, `${k} only jumps to silence`)
        if (lastTarget && lastTarget.v !== 0) assert.fail(`${k} jumped while audible`)
        if (lastTarget) assert.ok(e.t - lastTarget.t >= 5 * VOICE.fade - 1e-9, `${k} jumped before the fade finished`)
      }
      if (e.kind === 'target') lastTarget = e
    }
  }
  // The filters a new car resets are set while the voice is silent: after the fade, never during it.
  s.dispose()
  one.dispose()
}))

test('rooms: a convolver that refuses its impulse costs the room, never the sound', withFakes(() => {
  FakeContext.reverb = true
  FakeConvolver.refuse = true
  try {
    const s = new Soundscape()
    s.unlock()
    const rv = reverbOf(s)!
    const room: Room = { x0: 190, z0: 0, x1: 210, z1: 400, height: 30, kind: 'canyon' }
    const cars: CarSample[] = [{ ...car(204, 205, 8, 0), kind: KIND.sedan, throttle: 0.4 }]
    for (let i = 0; i < 20; i++) tick(s, frame({ cars, room }))
    assert.equal(s.status().state, 'running', 'the city still sounds')
    assert.ok(rv.refused && rv.on === null && rv.tails.every((t) => t.convolver.buffer === null))
    const v = voiceOf(s, 0)
    assert.ok(v.engineGain.param.target > 0 && v.pipeNear.param.target > 0, 'the car is heard, dry')
    near(sendOf(v as unknown as VoiceView)!.param.target, 0, 1e-12, 'and nothing is sent to a room that is not there')
    near(rv.beds.param.target, 0, 1e-12)
    s.dispose()
  } finally { FakeConvolver.refuse = false }
}))

// ---------------------------------------------------------------------------- starting, stopping, crackle, air

/** The bursts struck on a knob since `from`: each 'set' above nothing, with the decay that follows it. */
const strikesOf = (p: FakeParam, from = 0): { v: number; t: number; tau: number }[] => {
  const out: { v: number; t: number; tau: number }[] = []
  for (let i = from; i < p.events.length; i++) {
    const e = p.events[i]
    if (e.kind !== 'set' || !(e.v > 0)) continue
    const decay = p.events[i + 1]
    assert.ok(decay && decay.kind === 'target' && decay.v === 0, 'every strike dies away')
    out.push({ v: e.v, t: e.t, tau: (decay as { tau: number }).tau })
  }
  return out
}

/** The doors shut at a voice's car so far: each a fresh source of the rendered door, through a gain of its own, into the voice's panner. */
const doorsOf = (s: Soundscape, v: TrainVoice): { level: number; at: number }[] => {
  const door = (trainsOf(s) as unknown as { door: FakeBuffer }).door
  const out: { level: number; at: number }[] = []
  for (const src of ctxOf().of(FakeBufferSource)) {
    if (src.buffer !== door) continue
    assert.equal(src.loop, false)
    assert.equal(src.outputs.length, 1)
    const gain = src.outputs[0] as FakeGain
    if (gain.outputs[0] === v.pan.node) out.push({ level: gain.gain.value, at: src.started })
  }
  return out
}

test('a parked car is silent and holds no voice; taking it shuts the door, turns the starter and the engine catches; leaving it lets it run down', withFakes(() => {
  const s = new Soundscape()
  s.unlock()
  const events: CaptionEvent[] = []
  s.onSound = (e) => events.push(e)
  const words = (source: number) => events.filter((e) => e.kind === 'engine' && e.source === source).map((e) => (e.phase === 'stop' ? 'stop' : e.detail))
  const cars: CarSample[] = [
    { ...car(203, 205, 0, 0), kind: KIND.coupe, throttle: 0, running: false },
    { ...car(206, 205, 0, 0), kind: KIND.sedan, throttle: 0 },
  ]
  for (let i = 0; i < 30; i++) tick(s, frame({ cars }))
  assert.equal(voiceOf(s, 0), undefined, 'a parked car takes no voice')
  assert.ok(voiceOf(s, 1), 'a car that idles beside it does')
  assert.deepEqual(words(0), [], 'and is not captioned')
  assert.equal(doorsOf(s, voiceOf(s, 1)).length, 0, 'a car found running was not started in front of the listener')
  near(voiceOf(s, 1).rpm, POWERTRAINS.four.idleRpm, 1)
  const doorBuffer = (trainsOf(s) as unknown as { door: FakeBuffer }).door
  assert.equal(doorBuffer.length, doorLength(SYNTH_RATE))

  // Somebody takes its wheel: the door first.
  cars[0] = { ...cars[0], running: true }
  tick(s, frame({ cars }))
  const v = voiceOf(s, 0), eight = POWERTRAINS.eight, scale = carTimbre(0)
  assert.ok(v, 'the voice comes with the turn of the key')
  let thuds = doorsOf(s, v)
  assert.equal(thuds.length, 1, 'the door, at the car')
  near(thuds[0].level, DOOR.level, 1e-9)
  near(thuds[0].at, ctxOf().currentTime, 1e-9)
  assert.equal(strikesOf(v.airGain.param).length, 0, 'no air is let go for it')
  const starter = (trainsOf(s) as unknown as { starter: unknown }).starter
  assert.ok(starter && v.oscs[2].wave === starter, 'the starter motor\'s wave is on the whine\'s oscillator while nothing is heard from it')
  for (const k of ['engineGain', 'pipeNear', 'pipeFar', 'raspGain', 'whineGain'] as const) near(v[k].param.target, 0, 1e-12, `${k} before the key is turned`)
  assert.deepEqual(words(0), ['door'], 'the door is the first thing read')
  // The starter turns it: slow, dragged down by each compression, whirring.
  let low = Infinity, high = 0
  const until = ctxOf().currentTime + STARTER.key + STARTER.crank.petrol - 0.05
  while (ctxOf().currentTime < until - 0.2) tick(s, frame({ cars }))
  while (ctxOf().currentTime < until) { tick(s, frame({ cars })); low = Math.min(low, v.rpm); high = Math.max(high, v.rpm) }
  assert.ok(low > STARTER.crankRpm * (1 - STARTER.drag) - 10 && high < STARTER.crankRpm + 5, `cranking between ${Math.round(low)} and ${Math.round(high)} rpm`)
  assert.ok(high - low > 5, 'and the compressions are heard in it')
  near(v.whineGain.param.target, STARTER.whir, 1e-9, 'the starter motor')
  assert.ok(v.whineFreq.param.target > STARTER.whirHz * (1 - STARTER.drag) * scale - 1 && v.whineFreq.param.target < STARTER.whirHz * scale + 1)
  assert.ok(v.engineGain.param.target > 0 && v.pipeNear.param.target > 0, 'the engine is heard turning')
  assert.equal(words(0).at(-1), 'starting')
  // It catches, flares past its idle, and settles there; the starter lets go.
  let peak = 0
  for (let i = 0; i < 40; i++) { tick(s, frame({ cars })); peak = Math.max(peak, v.rpm) }
  assert.ok(peak > eight.idleRpm * 1.4 && peak < eight.idleRpm * STARTER.flare + 1, `flared to ${Math.round(peak)} rpm`)
  for (let i = 0; i < 150; i++) tick(s, frame({ cars }))
  near(v.rpm, eight.idleRpm, 2)
  near(v.whineGain.param.target, 0, 1e-12)
  assert.equal(v.oscs[2].wave, trainsOf(s).waves.eight[2], 'and the oscillator has its own wave back')
  assert.equal(words(0).at(-1), 'idle')
  assert.equal(doorsOf(s, v).length, 1, 'one door for one turn of the key')
  const idle = v.pipeNear.param.target
  assert.ok(idle > 0)

  // They leave it: the engine runs down to nothing, the door shuts behind them, and then it gives its voice up.
  cars[0] = { ...cars[0], running: false }
  tick(s, frame({ cars }))
  const off = ctxOf().currentTime
  for (const k of ['engineGain', 'pipeNear', 'pipeFar', 'raspGain', 'raspDepth', 'whineGain'] as const) near(v[k].param.target, 0, 1e-12, `${k} once switched off`)
  assert.equal(v.car, 0, 'the voice stays for the run-down')
  for (let i = 0; i < 12; i++) tick(s, frame({ cars }))
  assert.ok(v.rpm < eight.idleRpm * 0.7 && v.rpm >= STARTER.stopRpm, `running down: ${Math.round(v.rpm)} rpm`)
  assert.equal(doorsOf(s, v).length, 1, 'the door waits for the engine to stop')
  assert.equal(words(0).at(-1), 'idle', 'and its line is still up')
  while (ctxOf().currentTime < off + STARTER.runDown + 0.05) tick(s, frame({ cars }))
  thuds = doorsOf(s, v)
  assert.equal(thuds.length, 2, 'the door')
  assert.ok(thuds[1].at >= off + STARTER.runDown - 1e-9 && thuds[1].at < off + STARTER.runDown + 0.03)
  assert.equal(v.car, 0)
  assert.deepEqual(words(0).filter((w, i, a) => w !== a[i - 1]), ['door', 'starting', 'idle', 'door', 'stop'], 'the whole of it, as a deaf player reads it')
  while (ctxOf().currentTime < off + STARTER.runDown + STARTER.leave + 0.3) tick(s, frame({ cars }))
  assert.equal(voiceOf(s, 0), undefined, 'and then it is a parked car again')
  assert.equal(doorsOf(s, v).length, 2)
  assert.equal(doorsOf(s, voiceOf(s, 1)).length, 0, 'none of it touched the car beside it')
  // A finished door lets its nodes go.
  const played = ctxOf().of(FakeBufferSource).filter((x) => x.buffer === doorBuffer)
  assert.equal(played.length, 2)
  for (const src of played) { const gain = src.outputs[0]; src.onended?.(); assert.equal(src.outputs.length, 0); assert.equal(gain.outputs.length, 0) }
  assert.equal(s.status().state, 'running')
  s.dispose()
}))

test('a driver who pulls away before the engine has caught is not made to wait for it', withFakes(() => {
  const s = new Soundscape()
  s.unlock()
  const listener = { x: 300, y: 1.2, z: 300, yaw: Math.PI, pitch: 0 }
  const cars: CarSample[] = [{ ...car(300, 300.5, 0, 0), kind: KIND.sedan, throttle: 0, running: false }]
  for (let i = 0; i < 10; i++) tick(s, frame({ cars, listener }))
  // Taken, and the pedal goes down while the starter would still be turning.
  cars[0] = { ...cars[0], player: true, running: true }
  for (let i = 0; i < 30; i++) tick(s, frame({ cars, listener, interior: true }))
  const v = voiceOf(s, 0), four = POWERTRAINS.four
  assert.ok(v.rpm < four.idleRpm * 0.5, `still being turned over: ${Math.round(v.rpm)} rpm`)
  assert.equal(doorsOf(s, v).length, 1, 'the door, heard from the seat')
  near(doorsOf(s, v)[0].level, DOOR.level * CABIN.ownEngine, 1e-9)
  cars[0] = { ...cars[0], throttle: 1 }
  for (let i = 0; i < 30; i++) tick(s, frame({ cars, listener, interior: true }))
  assert.ok(v.rpm > four.idleRpm * 1.5, `the engine answers the pedal at once: ${Math.round(v.rpm)} rpm`)
  near(v.whineGain.param.target, 0, 0.01, 'the starter has let go')
  assert.ok(v.engineGain.param.target > 0 && v.pipeNear.param.target > 0)
  // Lifting again inside what would have been the starter's time does not bring the starter back.
  cars[0] = { ...cars[0], throttle: 0 }
  for (let i = 0; i < 6; i++) { tick(s, frame({ cars, listener, interior: true })); assert.ok(v.rpm > four.idleRpm * 0.9, 'no second cranking') }
  assert.equal(doorsOf(s, v).length, 1, 'and no second door')
  s.dispose()
}))

test('a pod has nothing to turn over, and a parked car shoved along is heard by its tyres alone', withFakes(() => {
  const s = new Soundscape()
  s.unlock()
  const cars: CarSample[] = [{ ...car(203, 205, 0, 0), kind: KIND.pod, throttle: 0, running: false }]
  for (let i = 0; i < 10; i++) tick(s, frame({ cars }))
  assert.equal(voiceOf(s, 0), undefined)
  cars[0] = { ...cars[0], running: true }
  for (let i = 0; i < 30; i++) tick(s, frame({ cars }))
  const pod = voiceOf(s, 0)
  assert.equal(doorsOf(s, pod).length, 1, 'its door all the same')
  near(pod.whineGain.param.target, 0, 1e-12, 'no starter')
  assert.equal(pod.rpm, 0)
  s.dispose()

  const t = new Soundscape()
  t.unlock()
  const street: CarSample[] = [{ ...car(203, 205, 6, 0), kind: KIND.sedan, throttle: 0, vx: 0, vz: 6, running: false }]
  for (let i = 0; i < 20; i++) tick(t, frame({ cars: street }))
  const v = voiceOf(t, 0)
  assert.ok(v, 'rolling, it is heard')
  assert.ok(v.tyreGain.param.target > 0)
  for (const k of ['engineGain', 'pipeNear', 'pipeFar', 'raspGain', 'whineGain'] as const) near(v[k].param.target, 0, 1e-12, k)
  t.dispose()
}))

test('voice assignment leaves out a car whose engine is off and run down, unless it rolls or is the driven one', () => {
  const slots = new Int32Array(3).fill(-1), age = new Float32Array(3)
  const cars: CarSample[] = [car(205, 205, 0), car(206, 205, 0), car(207, 205, 6), car(208, 205, 0, 0, true)]
  const spent = new Uint8Array([1, 0, 1, 1])
  assignVoices(cars, 200, 205, 1 / 60, slots, age, spent)
  assert.deepEqual([...slots].sort(), [1, 2, 3], 'the one that idles, the one that rolls, and the player\'s')
  // Without the marks every car is as before.
  slots.fill(-1)
  assignVoices(cars.slice(0, 2), 200, 205, 1 / 60, slots, age)
  assert.deepEqual([...slots].sort(), [-1, 0, 1])
})

test('a throttle shut after a pull: an open pipe crackles from its tips, a petrol turbocharger sighs, a diesel does neither', withFakes(() => {
  const s = new Soundscape()
  s.unlock()
  const ctx = ctxOf()
  const events: CaptionEvent[] = []
  s.onSound = (e) => events.push(e)
  // A coupe with the side-exit pipe, a sedan (a turbocharged four) and a van (a diesel), each pulled hard and lifted.
  const pull = (kind: number, pipe: number): CarSample[] => [{ ...car(203, 205, 18, 0), kind, pipe, throttle: 1, vx: 0, vz: 18 }]
  const lifts = (cars: CarSample[], times: number): { v: TrainVoice; crackles: number; bangs: { v: number; t: number; tau: number }[]; sighs: { v: number; t: number; tau: number }[] } => {
    let crackles = 0
    const bangs: { v: number; t: number; tau: number }[] = [], sighs: { v: number; t: number; tau: number }[] = []
    let v = voiceOf(s, 0)
    for (let n = 0; n < times; n++) {
      cars[0] = { ...cars[0], throttle: 1 }
      for (let i = 0; i < 150; i++) tick(s, frame({ cars }))
      v = voiceOf(s, 0)
      const pops = v.popGain.param.events.length, air = v.airGain.param.events.length
      assert.equal(strikesOf(v.popGain.param, pops).length, 0)
      cars[0] = { ...cars[0], throttle: 0 }
      tick(s, frame({ cars }))
      const now = ctx.currentTime
      const burst = strikesOf(v.popGain.param, pops)
      if (burst.length > 0) crackles++
      for (const b of burst) assert.ok(b.t > now && b.t < now + 2, 'a bang is still to come when it is set')
      bangs.push(...burst)
      sighs.push(...strikesOf(v.airGain.param, air))
      // Held shut, nothing more comes of the same lift.
      for (let i = 0; i < 60; i++) tick(s, frame({ cars }))
      assert.equal(strikesOf(v.popGain.param, pops).length, burst.length, 'one lift, one burst')
    }
    return { v, crackles, bangs, sighs }
  }
  const coupe = pull(KIND.coupe, 5)
  for (let i = 0; i < 5; i++) tick(s, frame({ cars: coupe }))
  const loud = lifts(coupe, 8)
  assert.ok(loud.v.rpm > 0)
  assert.ok(loud.crackles >= 4 && loud.crackles <= 8, `an eight through a side exit crackled on ${loud.crackles} lifts of 8`)
  // As loud as the pipe is: the engine's exhaust and the side exit's own gain, whatever the load has fallen to.
  const full = TRAIN.pop * POWERTRAINS.eight.exhaust * pipeOf(5).gain
  for (const b of loud.bangs) {
    assert.ok(b.v > 0 && b.v <= full + 1e-9)
    near(b.tau, TRAIN.popTau, 1e-12)
  }
  assert.ok(loud.bangs.some((b) => b.v >= full * 0.6), 'a bang')
  assert.ok(loud.bangs.some((b) => b.v < full * 0.5), 'and the smaller ones that trail it')
  assert.equal(loud.sighs.length, 0, 'no turbocharger on it')
  // A voice that leaves its car calls off the bangs still to come: they are not the next car's.
  const last = loud.v.popGain.param.events.at(-1)!
  assert.ok(last.kind !== 'cancel')
  // A band of the noise, brighter through an open pipe, out at the tips and nowhere else.
  const gate = ctx.of(FakeGain).find((g) => g.gain === loud.v.popGain.param)!
  joins(gate, [loud.v.tail.node])
  joins(loud.v.popBand, [gate])
  assert.equal(loud.v.popBand.type, 'bandpass')
  near(loud.v.popBand.frequency.target, TRAIN.popHz * Math.sqrt(pipeOf(5).bright), 1e-6)
  assert.ok(events.some((e) => e.kind === 'engine' && e.detail === 'crackle' && e.phase === 'change'))
  s.dispose()

  const t = new Soundscape()
  t.unlock()
  const sedan = pull(KIND.sedan, 0)
  for (let i = 0; i < 5; i++) tick(t, frame({ cars: sedan }))
  const voice = (trainsOf(t).voices.find((x) => x.car === 0))!
  const before = voice.airGain.param.events.length
  for (let i = 0; i < 150; i++) tick(t, frame({ cars: sedan }))
  sedan[0] = { ...sedan[0], throttle: 0 }
  tick(t, frame({ cars: sedan }))
  const sigh = strikesOf(voice.airGain.param, before)
  assert.equal(sigh.length, 1, 'the boost is let go once')
  assert.equal(voice.airBand.frequency.target, VENT.blowOff.hz)
  assert.ok(sigh[0].v > VENT.blowOff.level * 0.3 && sigh[0].v <= VENT.blowOff.level + 1e-9)
  near(sigh[0].tau, VENT.blowOff.tau, 1e-12)
  for (let i = 0; i < 60; i++) tick(t, frame({ cars: sedan }))
  assert.equal(strikesOf(voice.airGain.param, before).length, 1)
  // A light foot builds no boost worth letting go.
  sedan[0] = { ...sedan[0], throttle: 0.3, speed: 8, vz: 8 }
  for (let i = 0; i < 150; i++) tick(t, frame({ cars: sedan }))
  sedan[0] = { ...sedan[0], throttle: 0 }
  for (let i = 0; i < 30; i++) tick(t, frame({ cars: sedan }))
  assert.equal(strikesOf(voice.airGain.param, before).length, 1)
  t.dispose()

  const d = new Soundscape()
  d.unlock()
  const van = pull(KIND.van, 5)
  for (let n = 0; n < 4; n++) {
    van[0] = { ...van[0], throttle: 1 }
    for (let i = 0; i < 150; i++) tick(d, frame({ cars: van }))
    van[0] = { ...van[0], throttle: 0 }
    for (let i = 0; i < 60; i++) tick(d, frame({ cars: van }))
  }
  const diesel = trainsOf(d).voices.find((x) => x.car === 0)!
  assert.equal(strikesOf(diesel.popGain.param).length, 0, 'a diesel does not crackle')
  assert.equal(strikesOf(diesel.airGain.param).length, 0, 'and has no throttle to shut on its boost')
  d.dispose()
}))

test('air brakes exhaust once as a coach comes to rest, and a squeal is captioned as one', withFakes(() => {
  const s = new Soundscape()
  s.unlock()
  const events: CaptionEvent[] = []
  s.onSound = (e) => events.push(e)
  const cars: CarSample[] = [
    { ...car(203, 205, 8, 0), kind: KIND.coach, throttle: 0.2, vx: 0, vz: 8 },
    { ...car(197, 205, 8, 0), kind: KIND.sedan, throttle: 0.2, vx: 0, vz: 8 },
  ]
  for (let i = 0; i < 30; i++) tick(s, frame({ cars }))
  const coach = voiceOf(s, 0), sedan = voiceOf(s, 1)
  assert.equal(strikesOf(coach.airGain.param).length, 0)
  for (let k = 0; k < 2; k++) cars[k] = { ...cars[k], speed: 0, vz: 0, throttle: 0 }
  tick(s, frame({ cars }))
  const hiss = strikesOf(coach.airGain.param)
  assert.equal(hiss.length, 1)
  near(hiss[0].v, VENT.brakes.level, 1e-9)
  near(hiss[0].tau, VENT.brakes.tau, 1e-12)
  assert.equal(coach.airBand.frequency.target, VENT.brakes.hz)
  assert.equal(coach.airBand.Q.target, VENT.brakes.q)
  assert.equal(strikesOf(sedan.airGain.param).length, 0, 'a car has none')
  assert.ok(events.some((e) => e.kind === 'engine' && e.source === 0 && e.detail === 'air'))
  for (let i = 0; i < 60; i++) tick(s, frame({ cars }))
  assert.equal(strikesOf(coach.airGain.param).length, 1, 'once for one stop')
  // Creeping forward in a queue is not a stop from speed.
  cars[0] = { ...cars[0], speed: 1.2, vz: 1.2 }
  for (let i = 0; i < 30; i++) tick(s, frame({ cars }))
  cars[0] = { ...cars[0], speed: 0, vz: 0 }
  for (let i = 0; i < 30; i++) tick(s, frame({ cars }))
  assert.equal(strikesOf(coach.airGain.param).length, 1)

  // The sedan's tail steps out: its tyres' line reads as a squeal, then ends with it.
  const tyres = () => events.filter((e) => e.kind === 'tyres' && e.source === 1)
  const had = tyres().length
  cars[1] = { ...cars[1], speed: 10, vz: 10, vx: 5 }
  for (let i = 0; i < 10; i++) tick(s, frame({ cars }))
  const first = tyres()[had]
  assert.ok(first && first.phase === 'start' && first.detail === 'squeal', JSON.stringify(first))
  const track = new CaptionTrack()
  track.push(first, { x: 200, z: 205, yaw: 0 })
  assert.match(captionText(track.lines(first.t)[0]), /\[tyres squealing\]/)
  cars[1] = { ...cars[1], speed: 0, vz: 0, vx: 0 }
  for (let i = 0; i < 10; i++) tick(s, frame({ cars }))
  assert.equal(tyres().at(-1)!.phase, 'stop')
  s.dispose()
}))

test('a car behind the buildings is duller and quieter by ratio, and more of it is the street\'s echo; a voice takes a hidden car as it is, and nothing hides a driver\'s own', withFakes(() => {
  // The numbers: in the open nothing is touched; half the shade is half the way in octaves and in decibels.
  assert.equal(behindCutoff(0), BEHIND.open)
  assert.equal(behindLevel(0), 1)
  near(behindCutoff(1), BEHIND.deep, 1e-9)
  near(behindLevel(1), BEHIND.level, 1e-12)
  near(behindCutoff(0.5), Math.sqrt(BEHIND.open * BEHIND.deep), 1e-6)
  near(behindLevel(0.5), Math.sqrt(BEHIND.level), 1e-12)
  assert.deepEqual([undefined, Number.NaN, -1, 0, 0.25, 1, 2, Infinity].map(shadeOf), [0, 0, 0, 0, 0.25, 1, 1, 1])
  assert.ok(BEHIND.deep > 300 && BEHIND.deep < 1500, 'the engine\'s own note still gets round a corner')
  assert.ok(BEHIND.level > 0.2 && BEHIND.level < 0.7 && BEHIND.wetter > 0 && BEHIND.wetter <= 1)
  assert.ok(BEHIND.glide > OCCLUSION.glide * 2, 'a car goes behind a corner by degrees; a talker steps behind a wall')
  assert.ok(BEHIND.open >= CABIN.open, 'open is open')

  FakeContext.reverb = true
  const s = new Soundscape()
  s.unlock()
  const ctx = ctxOf()
  const cabin = ctx.of(FakeBiquad).find((b) => b.frequency === graphOf(s).cabin.param)!
  assert.ok(cabin)
  // The graph: both of a voice's places pass through one low-pass and one level on their way to the bus, born open;
  // the echo's send is taken after them, so what rings in this street is what got round the corner.
  const ends: (() => void)[] = []
  for (const v of trainsOf(s).voices) {
    const wall = ctx.of(FakeBiquad).find((b) => b.frequency === v.wallCut.param)!
    const level = ctx.of(FakeGain).find((gn) => gn.gain === v.wallGain.param)!
    assert.ok(wall && level)
    assert.equal(wall.type, 'lowpass')
    assert.equal(wall.frequency.value, BEHIND.open)
    assert.equal(wall.frequency.automationRate, 'k-rate')
    assert.equal(level.gain.value, 1)
    const send = ctx.of(FakeGain).find((gn) => gn.gain === sendOf(v as unknown as VoiceView)!.param)!
    assert.ok(send)
    joins(wall, [level])
    joins(level, [], 'a voice with no car sounds for nobody')
    for (const place of [v.pan.node, v.tail.node]) joins(place, [wall], 'through the wall, and by no other way')
    ends.push(() => joins(level, v.car >= 0 ? [cabin, send] : [], 'with a car: to the bus, and into the send'))
  }

  // Three cars 30 m off, alike but for the buildings between: in plain view, half hidden, deep behind a block.
  const cars: CarSample[] = [{ ...car(200, 235, 9, 0), kind: KIND.sedan }, { ...car(201, 235, 9, 0), kind: KIND.sedan, shade: 0.5 }, { ...car(199, 235, 9, 0), kind: KIND.sedan, shade: 1 }]
  for (let i = 0; i < 12; i++) tick(s, frame({ cars, room: CANYON }))
  for (const joined of ends) joined()
  const open = voiceOf(s, 0), half = voiceOf(s, 1), deep = voiceOf(s, 2)
  // Nothing but thirty metres of air before the first, which take the highs a little; a building takes far more.
  const eng = open.pan.node
  near(open.wallCut.param.target, airCut(Math.hypot(eng.positionX.target - 200, eng.positionZ.target - 205)), 1e-6)
  assert.ok(open.wallCut.param.target > 8000 && open.wallCut.param.target < BEHIND.open)
  assert.equal(open.wallGain.param.target, 1)
  near(half.wallCut.param.target, behindCutoff(0.5), 1e-6)
  near(half.wallGain.param.target, behindLevel(0.5), 1e-9)
  near(deep.wallCut.param.target, BEHIND.deep, 1e-6)
  near(deep.wallGain.param.target, BEHIND.level, 1e-9)
  // A voice takes its car while it is silent: the wall is set there and then, not swept down from the open.
  for (const v of [half, deep]) {
    const kinds = [v.wallCut.param, v.wallGain.param].map((p) => p.events.filter((e) => e.kind !== 'cancel').map((e) => e.kind))
    assert.deepEqual(kinds, [['set'], ['set']], 'one step, at the hand-over')
  }
  // The engine and the tyres are what they are for any car at that speed and distance: the wall alone tells them apart.
  near(deep.engineGain.param.target, open.engineGain.param.target, open.engineGain.param.target * 0.02)
  near(deep.tyreGain.param.target, open.tyreGain.param.target, open.tyreGain.param.target * 0.02)
  // More of a hidden car is the street's echo.
  for (let i = 0; i < 60; i++) tick(s, frame({ cars, room: CANYON }))
  const wet = (v: TrainVoice) => sendOf(v as unknown as VoiceView)!.param.target
  assert.ok(wet(open) > 0)
  near(wet(half) / wet(open), 1 + BEHIND.wetter * 0.5, 0.02)
  near(wet(deep) / wet(open), 1 + BEHIND.wetter, 0.02)

  // The first car drives behind the block: its wall closes at the slow glide, to where the shade says.
  cars[0] = { ...cars[0], shade: 0.75 }
  const before = open.wallCut.param.events.length
  tick(s, frame({ cars, room: CANYON }))
  const closing = open.wallCut.param.events[open.wallCut.param.events.length - 1]
  assert.ok(open.wallCut.param.events.length > before)
  assert.equal(closing.kind, 'target')
  assert.equal((closing as { tau: number }).tau, BEHIND.glide)
  near(closing.v, behindCutoff(0.75), 1e-6)
  near(open.wallGain.param.target, behindLevel(0.75), 1e-9)
  // And out again.
  cars[0] = { ...cars[0], shade: 0 }
  tick(s, frame({ cars, room: CANYON }))
  near(open.wallCut.param.target, airCut(Math.hypot(eng.positionX.target - 200, eng.positionZ.target - 205)), 1e-6)
  assert.equal(open.wallGain.param.target, 1)
  s.dispose()

  // The driven car is never hidden from its driver, in the seat or from the camera behind it, whatever the frame says.
  for (const interior of [true, false]) {
    const own = new Soundscape()
    own.unlock()
    const mine: CarSample[] = [{ ...car(200, 205, 9, 0, true), kind: KIND.coupe, shade: 1 }]
    for (let i = 0; i < 12; i++) tick(own, frame({ cars: mine, interior, room: CANYON }))
    const v = voiceOf(own, 0)
    assert.equal(v.wallCut.param.target, BEHIND.open, `interior ${interior}`)
    assert.equal(v.wallGain.param.target, 1)
    own.dispose()
  }
}))

test('a street answers a car: its voice again off each facade, from its mirror image, later by the longer way, and never its lowest notes', withFakes(() => {
  near(echoDelay(10, 10 + 3.43), 0.01, 1e-9)
  assert.equal(echoDelay(10, 10), 0)
  assert.equal(echoDelay(10, 4), 0, 'never before the sound itself')
  assert.ok(ECHO.gain > 0.3 && ECHO.gain < 1 && ECHO.from > 80 && ECHO.from < 400 && ECHO.maxDelay > 0.1 && ECHO.maxDelay <= 1)
  // Without a delay line in the browser nothing is added to a voice, which every other test's exact counts show.
  const plain = new Soundscape()
  plain.unlock()
  for (const v of trainsOf(plain).voices) { assert.equal(v.echoes, null); assert.equal(v.echoIn, null) }
  plain.dispose()

  FakeContext.delays = true
  FakeContext.reverb = true
  const s = new Soundscape()
  s.unlock()
  const ctx = ctxOf()
  assert.equal(ctx.of(FakeDelay).length, VOICE.count * 2 + GRADES[0].sky, 'two facades a voice, and the pavement for each of the sky\'s')
  assert.equal(ctx.of(FakePanner).length, pannersOf(VOICE.count, MURMUR.sources) + VOICE.count * 2)
  assert.equal(s.status().hrtf, true, 'the echoes\' plain panners do not make the soundscape any less HRTF')
  /** A node's outputs, read through a call (an assertion on one reading narrows nothing for the next). */
  const outs = (n: FakeNode): FakeNode[] => n.outputs
  for (const v of trainsOf(s).voices) {
    const wall = ctx.of(FakeBiquad).find((b) => b.frequency === v.wallCut.param)!
    const mix = v.echoIn!
    assert.ok(mix && v.echoes)
    // Everything the voice sounds goes into the mix once: its nine levels (the depth of the roughness is no sound).
    const feeds = ctx.of(FakeGain).filter((gn) => gn.outputs.includes(mix))
    const levels = [v.engineGain, v.pipeNear, v.pipeFar, v.tyreGain, v.raspGain, v.whineGain, v.squealGain, v.popGain, v.airGain].map((k) => k.param)
    assert.deepEqual(new Set(feeds.map((gn) => gn.gain)), new Set(levels))
    assert.equal(feeds.length, 9)
    // The mix loses its lows, then runs down one delay line a facade to a plain panner, and on through the voice's wall.
    assert.equal(outs(mix).length, 1)
    const thin = outs(mix)[0] as FakeBiquad
    assert.ok(thin instanceof FakeBiquad)
    assert.equal(thin.type, 'highpass')
    assert.equal(thin.frequency.value, ECHO.from)
    assert.equal(outs(thin).length, 2)
    for (const [k, e] of v.echoes!.entries()) {
      const line = outs(thin)[k] as FakeDelay
      assert.ok(line instanceof FakeDelay)
      assert.equal(line.max, ECHO.maxDelay)
      assert.equal(line.delayTime, e.delay.param)
      const level = outs(line)[0] as FakeGain
      assert.equal(level.gain, e.gain.param)
      assert.equal(level.gain.value, 0, 'born silent')
      assert.deepEqual(outs(level), [e.pan.node])
      assert.equal(e.pan.node.panningModel, 'equalpower', 'a wall is to one side or the other: no ear\'s detail is spent on it')
      assert.equal(v.pan.node.panningModel, 'HRTF')
      assert.equal(e.pan.node.refDistance, VOICE.refDistance)
      assert.equal(e.pan.node.rolloffFactor, VOICE.rolloff, 'the longer way costs what distance costs the car')
      assert.deepEqual(outs(e.pan.node), [wall], 'heard through the same buildings as the car')
    }
  }

  // A 14 m street along z with the listener (200, 1.7, 205) on its east side; a sedan 10 m up it.
  const street: Room = { x0: 193, z0: 85, x1: 207, z1: 325, height: 30, kind: 'canyon' }
  const out = { engine: [0, 0, 0] as [number, number, number], exhaust: [0, 0, 0] as [number, number, number] }
  emittersOf(KIND.sedan, pipeOf(0), out)
  const cars: CarSample[] = [{ ...car(199, 215, 0, 0), kind: KIND.sedan }]
  tick(s, frame({ cars, room: street }))
  const v = voiceOf(s, 0)
  // A voice that has just taken a car gives no echo until the delay lines have run out of the last one.
  for (const e of v.echoes!) assert.equal(e.gain.param.target, 0)
  for (let i = 0; i < 12; i++) tick(s, frame({ cars, room: street }))
  for (const e of v.echoes!) assert.equal(e.gain.param.target, 0, `${12 / 60} s is not yet ${ECHO.maxDelay} s`)
  for (let i = 0; i < 12; i++) tick(s, frame({ cars, room: street }))
  const direct = Math.hypot(199 - 200, out.engine[1] - 1.7, 215 - 205)
  for (const [k, e] of v.echoes!.entries()) {
    const ix = 2 * (k === 0 ? street.x0 : street.x1) - 199
    near(e.pan.node.positionX.target, ix, 0.02)
    near(e.pan.node.positionY.target, out.engine[1], 1e-6)
    near(e.pan.node.positionZ.target, 215, 0.02)
    near(e.delay.param.target, echoDelay(direct, Math.hypot(ix - 200, out.engine[1] - 1.7, 215 - 205)), 1e-4)
    assert.ok(e.delay.param.target > 0.003 && e.delay.param.target < 0.06, `a few metres more: ${e.delay.param.target} s`)
    assert.equal(e.gain.param.target, ECHO.gain)
  }
  assert.ok(v.echoes![0].pan.node.positionX.target < street.x0 && v.echoes![1].pan.node.positionX.target > street.x1, 'each from behind its own wall')
  // A facade with a cross street's mouth where the sound would strike it gives none (the engine's bits), and comes back.
  const said = (bounce: number | undefined, room: Room | null = street, interior = false, player = false): number[] => {
    const list: CarSample[] = [{ ...car(199, 215, 0, 0, player), kind: KIND.sedan, bounce }]
    for (let i = 0; i < 3; i++) tick(s, frame({ cars: list, room: room ?? undefined, interior }))
    return v.echoes!.map((e) => e.gain.param.target)
  }
  assert.deepEqual(said(1), [ECHO.gain, 0])
  assert.deepEqual(said(2), [0, ECHO.gain])
  assert.deepEqual(said(0), [0, 0])
  assert.deepEqual(said(3), [ECHO.gain, ECHO.gain])
  assert.deepEqual(said(undefined), [ECHO.gain, ECHO.gain], 'both, where nobody has looked')
  // No street, no echo: a crossing, the open, no room at all; a street the car is not in; a wall too far to be heard apart.
  assert.deepEqual(said(3, { ...street, kind: 'crossing' }), [0, 0])
  assert.deepEqual(said(3, OPEN), [0, 0])
  assert.deepEqual(said(3, null), [0, 0])
  assert.deepEqual(said(3, { ...street, x0: 199.5 }), [0, 0], 'the car is not between these facades')
  assert.deepEqual(said(3, { ...street, x0: 40 }), [0, ECHO.gain], `a wall 160 m off answers later than ${ECHO.maxDelay} s`)
  // A street that runs along x has its facades at z0 and z1.
  const across: Room = { x0: 80, z0: 201, x1: 320, z1: 219, height: 30, kind: 'canyon' }
  assert.deepEqual(said(3, across), [ECHO.gain, ECHO.gain])
  near(v.echoes![0].pan.node.positionZ.target, 2 * across.z0 - 215, 0.02)
  near(v.echoes![1].pan.node.positionZ.target, 2 * across.z1 - 215, 0.02)
  near(v.echoes![0].pan.node.positionX.target, 199, 0.02)
  // The driver in the cabin hears none of their own; from the camera behind the car they do.
  assert.deepEqual(said(3, street, true, true), [0, 0])
  assert.deepEqual(said(3, street, false, true), [ECHO.gain, ECHO.gain])
  // A voice that leaves its car takes its echoes down with every other level.
  for (let i = 0; i < 3; i++) tick(s, frame({ cars: [{ ...car(199, 215, 0, 0), kind: KIND.sedan }], room: street }))
  tick(s, frame({ cars: [], room: street }))
  for (const e of v.echoes!) assert.equal(e.gain.param.target, 0)
  s.dispose()
}))

// ---------------------------------------------------------------------------- the sky

/** A thing in the sky as the ears of frame() have it (skySound.ts SkySample): `id`, its kind and where it is. */
const aloft = (kind: SkyKind, id: number, x: number, y: number, z: number, over: Partial<SkySample> = {}): SkySample => {
  const { level, ref } = SKY[kind], power = over.power ?? 1
  return { id, kind: SKY_KINDS.indexOf(kind), x, y, z, vx: 0, vy: 0, vz: 0, power, rate: 1, since: 0, score: (level * power * ref) / Math.max(ref, Math.hypot(x - 200, y - 1.7, z - 205)), shade: 0, ...over }
}
/** The sky's sounds all there, without the work: silence, each as long as its own. */
const skied = (s: Soundscape): Soundscape => {
  worksOf(s).loops.forEach((_, k, loops) => { loops[k] = new FakeBuffer(skyLength(SKY_KINDS[k], SYNTH_RATE), SYNTH_RATE) })
  return s
}
const voiceUp = (s: Soundscape, id: number): SkyView | undefined => skyOf(s).find((v) => v.id === id && !v.fading)

test('the sky: what each thing in it sounds like is worked out a little a pass, first what is there, and once for everybody on one output', withFakes(() => {
  const share = sharedAudioContext()
  const s = new Soundscape({ context: share }), other = new Soundscape({ context: share })
  s.unlock(); other.unlock()
  const made = () => worksOf(s).loops.flatMap((l, k) => (l ? [SKY_KINDS[k]] : []))
  for (let i = 0; i < 20; i++) tick(s, frame({ sky: [] }))
  assert.deepEqual(made(), [], 'an empty sky costs nothing')
  // A bird and nothing else (a phone's city, which has no craft): only what is heard.
  for (let i = 0; i < 4000 && made().length === 0; i++) tick(s, frame({ sky: [aloft('chirp', 9, 205, 5, 205)] }))
  for (let i = 0; i < 60; i++) tick(s, frame({ sky: [aloft('chirp', 9, 205, 5, 205)] }))
  assert.deepEqual(made(), ['chirp'])
  assert.deepEqual(worksOf(s).loops[SKY_KINDS.indexOf('chirp')]!.data, renderSky('chirp', SYNTH_RATE))
  // Something flies: its own sound first, then those of all the rest, before they come.
  const sky = [aloft('plane', 1, 200, 400, 205)]
  let passes = 0
  while (made().length < 2) { tick(passes % 2 ? s : other, frame({ sky })); assert.ok(++passes < 4000) }
  assert.deepEqual(made().sort(), ['chirp', 'plane'])
  assert.ok(passes > 1, 'not in one go')
  assert.equal(voiceUp(s, 1) !== undefined || voiceUp(other, 1) !== undefined, true, 'and it is heard as soon as it is there')
  while (worksOf(s).loops.includes(null)) { tick(s, frame({ sky })); assert.ok(++passes < 20000) }
  assert.equal(worksOf(other), worksOf(s), 'two players, one output: worked out once')
  other.dispose()
  for (let i = 0; i < 5; i++) tick(s, frame({ sky }))
  assert.equal(s.probe().failure, '')
  s.dispose()
}))

test('the sky: what stands clearest of a street gets the voices, and a voice is in the graph only while something sounds through it', withFakes(() => {
  const s = new Soundscape()
  s.unlock()
  skied(s)
  const ctx = ctxOf(), most = GRADES[0].sky
  const sky = [
    aloft('train', 1, 210, 9, 205), aloft('drone', 3, 215, 40, 205), aloft('drone', 4, 190, 40, 205), aloft('plane', 5, 200, 400, 205),
    aloft('song', 6, 206, 5, 205), aloft('chirp', 7, 200, 5, 212), aloft('ferry', 8, 200, 2, 500),
  ]
  assert.ok(sky.length > most)
  tick(s, frame({ sky }))
  const clear = [...sky].sort((a, b) => b.score * SKY[SKY_KINDS[b.kind]].clear - a.score * SKY[SKY_KINDS[a.kind]].clear).slice(0, most).map((v) => v.id)
  assert.deepEqual(skyOf(s).map((v) => v.id).sort(), clear.sort())
  assert.ok(clear.includes(6) && clear.includes(7), 'the birds among them, faint as they are')
  assert.ok(!clear.includes(8), 'the far engine is what one does without')
  for (const v of skyOf(s)) {
    assert.ok(v.plugged && reachesDestination(ctx, v.pan.node))
    assert.equal(v.source!.buffer, worksOf(s).loops[v.kind])
    assert.equal(v.source!.loop, true)
    assert.ok(v.source!.offset >= 0 && v.source!.offset < SKY[SKY_KINDS[v.kind]].seconds)
  }
  const [a, b] = [3, 4].map((id) => voiceUp(s, id)!.source!.offset)
  assert.ok(Math.abs(a - b) > 0.1, 'two of a kind are never in step')

  // One goes: its voice fades, lets go of its sound and leaves; the others never notice.
  const gone = voiceUp(s, 3)!, source = gone.source!, kept = voiceUp(s, 1)!, level = kept.gain.param
  for (let i = 0; i < 60; i++) tick(s, frame({ sky }))
  const from = ctx.currentTime, without = sky.filter((v) => v.id !== 3 && v.id !== 8)
  tick(s, frame({ sky: without }))
  assert.ok(gone.fading && gone.plugged && source.stopped < 0, 'still dying away')
  for (let i = 0; i < 60 * 6 * OVERHEAD.fall + 5; i++) tick(s, frame({ sky: without }))
  assert.ok(source.stopped >= 0 && gone.source === null && gone.id === -1)
  joins(gone.out, [], 'and out of the graph')
  assert.ok(gone.gain.param.at(ctx.currentTime) < 1e-4)
  assert.equal(voiceUp(s, 1), kept)
  unbroken(level, from, ctx.currentTime, 2e-3, 'the train')
  // What it had is free for the next.
  tick(s, frame({ sky }))
  assert.ok(voiceUp(s, 3) ?? voiceUp(s, 8))

  // An empty sky, or a page that has none to give, lets every one of them go.
  for (let i = 0; i < 120; i++) tick(s, frame(i % 2 ? {} : { sky: [] }))
  assert.ok(skyOf(s).every((v) => v.id === -1 && !v.plugged))
  assert.equal(s.probe().failure, '')
  s.dispose()
}))

test('the sky: two that are alike do not take turns at the last voice', withFakes(() => {
  const s = new Soundscape({ sky: 1 })
  s.unlock()
  skied(s)
  tick(s, frame({ sky: [aloft('drone', 1, 200, 40, 205), aloft('drone', 2, 230, 40, 205)] }))
  for (let i = 0; i < 40; i++) {
    tick(s, frame({ sky: [aloft('drone', 1, 200 + (i % 2) * 40, 40, 205), aloft('drone', 2, 230, 40, 205)] }))
    assert.ok(voiceUp(s, 1), 'a little nearer is no reason')
  }
  for (let i = 0; i < 120; i++) tick(s, frame({ sky: [aloft('drone', 1, 330, 40, 205), aloft('drone', 2, 200, 40, 205)] }))
  assert.ok(voiceUp(s, 2), 'a good deal is')
  s.dispose()
}))

test('the sky: a thing is heard from where it is, through the air and the buildings between, at the pitch it comes with, and again off the pavement', withFakes(() => {
  FakeContext.delays = true
  const s = new Soundscape()
  s.unlock()
  skied(s)
  const settle = (over: Partial<AudioFrame>) => { for (let i = 0; i < 400; i++) tick(s, frame(over)) }
  const drone = aloft('drone', 3, 230, 41.7, 205, { vx: -8 }), far = Math.hypot(30, 40)
  settle({ sky: [drone] })
  const v = voiceUp(s, 3)!
  near(v.pan.node.positionX.target, 230, 0.02); near(v.pan.node.positionY.target, 41.7, 0.02); near(v.pan.node.positionZ.target, 205, 0.02)
  const level = SKY.drone.level * distanceGain(far, SKY.drone.ref, 1)
  near(v.gain.param.target, level, level * 0.02)
  near(v.cut.param.target, airCut(far), airCut(far) * 0.02)
  near(v.rate!.param.target, dopplerRatio(30, 40, 0, -8, 0, 0), 1e-3)
  assert.ok(v.rate!.param.target > 1.01, 'it comes nearer')
  near(v.late!.param.target, groundLate(30, 41.7, 1.7), 2e-5)
  near(v.ground!.param.target, DOME.ground, 1e-3)
  assert.equal(v.pan.node.rolloffFactor, 0, 'how loud it is there has been worked out: the panner only says from where')
  // Behind a tower it is duller and fainter, by as much as a car would be.
  settle({ sky: [{ ...drone, shade: 1 }] })
  near(v.cut.param.target, behindCutoff(1), 10)
  near(v.gain.param.target, level * behindLevel(1), level * 0.02)
  // From inside a car: no pavement under the ears, and the glass in between.
  settle({ sky: [drone], cars: [car(200, 205, 12, 0, true)], interior: true })
  near(v.ground!.param.target, 0, 1e-3)
  near(v.gain.param.target, level * CABIN.outside, level * 0.02)
  // A train runs on a deck, and no bird is far enough up: the street gives neither of them back.
  settle({ sky: [aloft('train', 1, 210, 9, 205), aloft('song', 6, 206, 5, 205)] })
  for (const id of [1, 6]) near(voiceUp(s, id)!.ground!.param.target, 0, 1e-3)
  // From a roof the street is no mirror either.
  settle({ sky: [drone], listener: { x: 200, y: 30, z: 205, yaw: 0, pitch: 0 } })
  near(voiceUp(s, 3)!.ground!.param.target, 0, 1e-3)
  s.dispose()
}))

test("the sky: a ferry's horn is taken up where it has got to, sounds once, and is not begun again", withFakes(() => {
  const s = new Soundscape()
  s.unlock()
  skied(s)
  const horn = (since: number) => aloft('horn', 50, 200, 9, 545, { since })
  tick(s, frame({ sky: [horn(1.2)] }))
  const v = voiceUp(s, 50)!, source = v.source!
  assert.equal(source.loop, false)
  near(source.offset, 1.2, 1e-9)
  for (let t = 1.2; t < SKY.horn.seconds; t += 1 / 60) { tick(s, frame({ sky: [horn(t)] })); assert.equal(v.source, source) }
  tick(s, frame({ sky: [] }))
  assert.ok(v.fading)
  s.dispose()
}))

test('the sky on less: fewer voices, no pavement, and what is let go is let go softly', withFakes(() => {
  FakeContext.delays = true
  const sky = [aloft('train', 1, 210, 9, 205), aloft('drone', 3, 215, 40, 205), aloft('song', 6, 206, 5, 205), aloft('chirp', 7, 200, 5, 212)]
  const light = new Soundscape()
  light.setGrade('light')
  light.unlock()
  skied(light)
  assert.equal(skyOf(light).length, GRADES[1].sky)
  assert.ok(skyOf(light).every((v) => v.late === null && v.ground === null), 'nothing built for an echo it does not play')
  tick(light, frame({ sky }))
  assert.equal(skyOf(light).filter((v) => v.id >= 0).length, GRADES[1].sky)
  light.dispose()

  // One that turns out to lose sound as it plays: from all of it to the least.
  const s = new Soundscape()
  s.unlock()
  skied(s)
  for (let i = 0; i < 60; i++) tick(s, frame({ sky }))
  assert.equal(skyOf(s).filter((v) => v.id >= 0).length, sky.length)
  const levels = skyOf(s).map((v) => v.gain.param), from = ctxOf().currentTime
  const lighten = (grade: number) => { const m = s as unknown as { graph: unknown; lighten(g: unknown, grade: number, now: number): void }; m.lighten(m.graph, grade, ctxOf().currentTime) }
  lighten(1)
  for (let i = 0; i < 120; i++) tick(s, frame({ sky }))
  assert.equal(skyOf(s).filter((v) => v.id >= 0).length, GRADES[1].sky)
  assert.ok(skyOf(s).every((v) => v.ground === null))
  lighten(2)
  for (let i = 0; i < 120; i++) tick(s, frame({ sky }))
  assert.equal(skyOf(s).filter((v) => v.id >= 0).length, GRADES[2].sky)
  assert.ok(skyOf(s).every((v) => v.pan.node.panningModel === 'equalpower'), 'weighed left against right, like the rest of it')
  for (const p of levels) unbroken(p, from, ctxOf().currentTime, 3e-3, 'a voice let go')
  assert.equal(s.probe().failure, '')
  s.dispose()
}))

test('six speakers have no height: what is overhead gets the band an ear hears height in, what is on the horizon does not', withFakes(() => {
  FakeContext.six = 6
  FakeContext.delays = true
  const s = new Soundscape()
  s.unlock()
  skied(s)
  assert.equal(s.speakers, 6)
  const settle = (sky: SkySample[]) => { for (let i = 0; i < 400; i++) tick(s, frame({ sky })) }
  settle([aloft('plane', 1, 200, 400, 205), aloft('ferry', 2, 200, 2, 380)])
  near(voiceUp(s, 1)!.above!.param.target, DOME.above.most, 0.06)
  near(voiceUp(s, 2)!.above!.param.target, 0, 0.06)
  s.dispose()
  FakeContext.six = 0
  const two = new Soundscape()
  two.unlock()
  assert.ok(skyOf(two).every((v) => v.above === null), 'a panner filters as a head does: nothing is added to it')
  two.dispose()
}))

test('a headset\'s whole turn is the listener\'s: tilted, the world stays level round it; without one, or with one that is no turn, the camera\'s is', withFakes(() => {
  const s = new Soundscape()
  s.unlock()
  const L = ctxOf().listener as ParamListener
  const now = () => [L.forwardX, L.forwardY, L.forwardZ, L.upX, L.upY, L.upZ].map((p) => p.at(ctxOf().currentTime + 1))
  const q = new Quaternion().setFromEuler(new Euler(-0.4, 2.1, 0.9, 'YXZ')), want = new Float32Array(6), camera = new Float32Array(6)
  headTurn(q.toArray(), want)
  listenerBasis(2.1, -0.4, camera)
  const looking = { listener: { x: 200, y: 1.7, z: 205, yaw: 2.1, pitch: -0.4 } }
  for (let i = 0; i < 60; i++) tick(s, frame({ ...looking, turn: q.toArray() }))
  now().forEach((v, k) => near(v, want[k], 1e-3))
  assert.ok(Math.abs(want[4] - camera[4]) > 0.2, 'which the camera\'s two angles could not say')
  for (const turn of [undefined, [0, 0, 0, 0], [Number.NaN, 0, 0, 1]]) {
    for (let i = 0; i < 60; i++) tick(s, frame({ ...looking, ...(turn && { turn }) }))
    now().forEach((v, k) => near(v, camera[k], 1e-3, `${turn}`))
  }
  s.dispose()
}))

test('the sky in words: one line, the nearest thing worth one, with whether it is overhead; it goes when that has gone by', withFakes(() => {
  const s = new Soundscape()
  s.unlock()
  skied(s)
  const events: CaptionEvent[] = []
  s.onSound = (e) => { if (e.kind === 'craft') events.push(e) }
  const said = () => events.splice(0).map((e) => `${e.phase} ${e.detail ?? ''}`.trim())
  const run = (...sky: SkySample[]) => { for (let i = 0; i < 5; i++) tick(s, frame({ sky })) }
  run(aloft('song', 6, 206, 5, 205), aloft('drone', 3, 215, 40, 205))
  assert.deepEqual(said(), [], 'birds and drones are the street\'s own: they would never stop')
  run(aloft('train', 1, 260, 9, 205))
  assert.deepEqual(said(), ['start train'])
  run(aloft('train', 1, 203, 9, 205))
  assert.deepEqual(said(), ['change train overhead'])
  // On its way out it is said to pass until it is well gone, and only then not at all.
  run(aloft('train', 1, 260, 9, 205))
  assert.deepEqual(said(), ['change train'])
  run(aloft('train', 1, 200 + SKY.train.named * 1.1, 9, 205))
  assert.deepEqual(said(), [])
  run(aloft('train', 1, 200 + SKY.train.named * 1.4, 9, 205))
  assert.deepEqual(said(), ['stop'])
  run(aloft('horn', 9, 200, 9, 500))
  assert.deepEqual(said(), ['start horn'])
  s.dispose()
}))

test('a sky that says nonsense costs the sky and nothing else', withFakes(() => {
  FakeContext.delays = true
  const s = new Soundscape()
  s.unlock()
  skied(s)
  const good = aloft('drone', 1, 215, 40, 205)
  for (const v of [Number.NaN, Infinity, -Infinity]) for (const k of ['x', 'y', 'z', 'vx', 'vy', 'vz', 'power', 'rate', 'since', 'score', 'shade'] as const) {
    for (let i = 0; i < 3; i++) tick(s, frame({ sky: [{ ...good, [k]: v }, aloft('train', 2, 210, 9, 205)] }))
    assert.ok(voiceUp(s, 2), `${k} ${v}`)
  }
  assert.equal(s.probe().failure, '')
  for (const voice of skyOf(s)) for (const p of [voice.gain.param, voice.cut.param, voice.pan.node.positionX, voice.pan.node.positionY, voice.pan.node.positionZ]) for (const e of p.events) assert.ok(e.kind === 'cancel' || Number.isFinite(e.v))
  s.dispose()
}))

// ---------------------------------------------------------------------------- worn on a head

/** How far the listener's nose is to the left of straight ahead as the sound has it at time `t`, degrees. */
const heading = (t: number): number => { const l = ctxOf().listener as ParamListener; return (Math.atan2(-l.forwardX.at(t), -l.forwardZ.at(t)) * 180) / Math.PI }
/** The same as an angle past `from`, the short way round. */
const past = (from: number, t: number): number => { const d = (heading(t) - from) % 360; return d > 180 ? d - 360 : d < -180 ? d + 360 : d }

test('worn on a head: every frame is heard, and the head is where it will be when the sound gets there, not where it was', withFakes(() => {
  const s = new Soundscape()
  s.unlock()
  const ctx = ctxOf(), l = ctx.listener as ParamListener, step = 1 / 120, pace = 200
  /** A head that turns `pace` degrees a second for a second: how far behind it the sound's listener is meanwhile, and how many frames were heard. */
  const turning = (): { behind: number[]; frames: number } => {
    let at = heading(ctx.currentTime)
    for (let i = 0; i < 40; i++) tick(s, frame({ dt: step, listener: { x: 200, y: 1.7, z: 205, yaw: (at * Math.PI) / 180, pitch: 0 } }))
    at = heading(ctx.currentTime)
    const from = ctx.currentTime, before = l.forwardX.events.filter((e) => e.kind === 'line').length, behind: number[] = []
    for (let i = 1; i <= 60; i++) {
      tick(s, frame({ dt: step, listener: { x: 200, y: 1.7, z: 205, yaw: ((at + pace * i * step) * Math.PI) / 180, pitch: 0 } }))
      if (i > 10) behind.push(-past(at + pace * (ctx.currentTime - from), ctx.currentTime))
    }
    return { behind, frames: l.forwardX.events.filter((e) => e.kind === 'line').length - before }
  }
  const flat = turning()
  assert.ok(flat.frames < 45, `the page as it is drawn: ${flat.frames} of 60 frames`)
  assert.ok(Math.min(...flat.behind) > 1, 'a line behind the head')
  s.setWorn(true)
  s.setWorn(true)
  const worn = turning()
  assert.equal(worn.frames, 60, 'worn: every frame')
  for (const b of worn.behind) assert.ok(Math.abs(b) < 0.6, `${b.toFixed(2)} degrees behind`)
  // The head stops dead: the listener is past it by no more than the way it was aimed ahead, and back at once.
  const stop = heading(ctx.currentTime), settled: number[] = []
  let still = stop
  for (let i = 0; i < 12; i++) {
    tick(s, frame({ dt: step, listener: { x: 200, y: 1.7, z: 205, yaw: (still * Math.PI) / 180, pitch: 0 } }))
    settled.push(Math.abs(past(still, ctx.currentTime)))
  }
  assert.ok(Math.max(...settled) < pace * 0.03 && settled.at(-1)! < 0.05, settled.map((v) => v.toFixed(2)).join(' '))
  // Looked round behind in one frame, or after a gap: that was no turning, and it is not carried on.
  for (const [turn, gap] of [[170, step], [60, WORN.lapse + 0.05]]) {
    still += turn
    tick(s, frame({ dt: Math.min(gap, 0.05), listener: { x: 200, y: 1.7, z: 205, yaw: (still * Math.PI) / 180, pitch: 0 } }), gap)
    tick(s, frame({ dt: step, listener: { x: 200, y: 1.7, z: 205, yaw: (still * Math.PI) / 180, pitch: 0 } }))
    for (let i = 0; i < 10; i++) tick(s, frame({ dt: step, listener: { x: 200, y: 1.7, z: 205, yaw: (still * Math.PI) / 180, pitch: 0 } }))
    near(past(still, ctx.currentTime), 0, 0.5, `after ${turn} degrees at once`)
  }
  // Two directions at right angles, each of length one, whatever the head does.
  const q = new Quaternion(), e = new Euler()
  for (let i = 0; i < 200; i++) {
    q.setFromEuler(e.set(-1.4 + 0.012 * i, 0.09 * i, Math.sin(0.1 * i), 'YXZ'))
    tick(s, frame({ dt: step, turn: q.toArray() }))
    const v = [l.forwardX, l.forwardY, l.forwardZ, l.upX, l.upY, l.upZ].map((p) => p.target)
    near(Math.hypot(v[0], v[1], v[2]), 1, 2e-3); near(Math.hypot(v[3], v[4], v[5]), 1, 2e-3)
    near(v[0] * v[3] + v[1] * v[4] + v[2] * v[5], 0, 4e-3)
  }
  assert.equal(s.probe().failure, '')
  s.dispose()
}))

test('worn on a head: the city falls silent and comes back up, and it plays on where the page behind the headset is hidden', withFakes((doc) => {
  const s = new Soundscape()
  s.unlock()
  const ctx = ctxOf(), graph = graphOf(s), aside = graph.aside.param
  for (let i = 0; i < 200; i++) tick(s, frame())
  near(aside.at(ctx.currentTime), 1, 0.01)
  const from = ctx.currentTime
  s.setWorn(true)
  doc.hidden = true
  doc.dispatchEvent(new Event('visibilitychange'))
  assert.equal(ctx.state, 'running', 'somebody is in there')
  s.unlock()
  s.setEnabled(true)
  assert.equal(ctx.state, 'running')
  for (let i = 0; i < 9; i++) tick(s, frame())
  assert.ok(aside.at(ctx.currentTime) < 0.02, `silent: ${aside.at(ctx.currentTime)}`)
  for (let i = 0; i < 60; i++) tick(s, frame())
  const soon = aside.at(ctx.currentTime)
  assert.ok(soon > 0.4 && soon < 0.8, `on its way back up a second on: ${soon}`)
  for (let i = 0; i < 300; i++) tick(s, frame())
  near(aside.at(ctx.currentTime), 1, 0.02)
  unbroken(aside, from, ctx.currentTime, 0.04, 'the city')
  assert.equal(graphOf(s), graph, 'two channels and big enough speakers: the graph was right already')
  // Taken off, the page behind it is as hidden as it says.
  s.setWorn(false)
  assert.equal(ctx.state, 'suspended')
  doc.hidden = false
  doc.dispatchEvent(new Event('visibilitychange'))
  assert.equal(ctx.state, 'running')
  // Switched off, a headset does not switch it on.
  s.setEnabled(false)
  ctx.state = 'suspended'
  s.setWorn(true)
  assert.equal(ctx.state, 'suspended')
  s.dispose()
  s.setWorn(false)
}))

test('worn on a head: a graph made for six speakers is made anew for two ears once nobody is being heard, peers and all, and back again', withFakes(async () => {
  FakeContext.six = 6
  FakeContext.delays = true
  FakeContext.streams = true
  FakeContext.reverb = true
  const s = new Soundscape()
  s.unlock()
  skied(s)
  const ctx = ctxOf(), events: CaptionEvent[] = []
  const sky = [aloft('train', 1, 210, 9, 205)], cars = [car(203, 215, 10)]
  const run = (n: number) => { for (let i = 0; i < n; i++) tick(s, frame({ cars, sky, peers: [{ id: 1, x: 212, z: 206 }] })) }
  const peer = s.attachPeer({ id: 'remote' } as unknown as MediaStream, 1, 'Mara')!
  const source = ctx.of(FakeStreamSource)[0]
  peer.place(210, 205)
  run(60)
  assert.equal(s.speakers, 6)
  assert.equal(ctx.of(FakePanner).length, 0)
  const six = sixOf(s), works = worksOf(s), played = [...ctx.of(FakeOsc), ...ctx.of(FakeBufferSource)]
  // Sloane is in the middle of a sentence as the headset goes on: it is heard out.
  const said = s.speak(ctx.createBuffer(1, 48000, 24000) as unknown as AudioBuffer, 200, 204)
  const sentence = ctx.of(FakeBufferSource).at(-1)!
  s.setWorn(true)
  run(120)
  assert.ok(s.speakers === 6 && s.speaking && sixOf(s) === six, 'not under a sentence')
  sentence.onended!()
  await said.ended
  s.onSound = (e) => events.push(e)
  run(5)
  assert.equal(s.speakers, 6, 'not before the city is silent')
  const calls = ctx.calls.length
  run(20)
  assert.equal(s.speakers, 2)
  assert.notEqual(sixOf(s), six)
  joins(six.exit, [], 'the old one is off the output')
  for (const src of played) assert.ok(src.stopped >= 0, 'and everything in it stopped')
  const out = ctx.destination as FakeOutput
  assert.equal(out.channelCount, 2)
  assert.ok(ctx.of(FakePanner).some((p) => p.panningModel === 'HRTF') && s.status().hrtf, 'filtered as a head filters')
  assert.equal(worksOf(s), works, 'what was worked out for the sky and the rooms is not worked out again')
  assert.deepEqual(ctx.calls.slice(calls), [], 'the output itself went on')
  run(60)
  const l = ctx.listener as ParamListener
  near(l.positionX.target, 200, 1e-6); near(l.positionZ.target, 205, 1e-6)
  assert.ok(voiceOf(s, 0) && voiceUp(s, 1), 'the car and the train are back')
  const p = peersOf(s).peers.get(1)!
  assert.ok(p.live && p.pan.node instanceof FakePanner)
  joins(source, [p.gain], 'the friend talks through the new one alone')
  peer.place(220, 205)
  near(p.pan.node.positionX.target, 220, 1e-6)
  assert.ok(events.every((e) => e.kind !== 'peer' || e.phase !== 'stop'), 'and never left')
  // Off again: six speakers, the same way.
  s.setWorn(false)
  run(40)
  assert.equal(s.speakers, 6)
  assert.equal(out.channelCount, 6)
  run(60)
  near(l.positionX.target, 0, 1e-6); near(l.forwardZ.target, -1, 1e-6)
  assert.equal(s.probe().failure, '')
  peer.detach()
  assert.equal(peersOf(s).peers.size, 0)
  s.dispose()
}))

test('worn on a head: a phone in a viewer plays for the ears, not for its own little speaker, and is a phone again afterwards', withFakes(() => {
  const s = new Soundscape({ small: true })
  s.setGrade('light')
  s.unlock()
  const ctx = ctxOf(), run = (n: number) => { for (let i = 0; i < n; i++) tick(s, frame()) }
  const now = () => { const g = s as unknown as { graph: { voices: { pan: { node: FakePanner } }[] } }; return [nearOf(s).gain.value, g.graph.voices[0].pan.node.panningModel, s.graded] }
  assert.deepEqual(now(), [LEVEL.small.near, 'equalpower', 'light'])
  run(30)
  s.setWorn(true)
  run(30)
  assert.deepEqual(now(), [1, 'HRTF', 'light'])
  s.setWorn(false)
  run(30)
  assert.deepEqual(now(), [LEVEL.small.near, 'equalpower', 'light'])
  assert.equal(s.small, true, 'what the device is does not change')
  // Put on before there was any sound, it is right from the start.
  const before = new Soundscape({ small: true })
  before.setWorn(true)
  before.unlock()
  const g = before as unknown as { graph: unknown }, first = g.graph
  for (let i = 0; i < 60; i++) tick(before, frame())
  assert.equal(nearOf(before).gain.value, 1)
  assert.equal(g.graph, first)
  assert.equal(ctx.state, 'running')
  s.dispose(); before.dispose()
}))

test('headphones on a phone, and off again: the city is made anew for two ears, once, and while it plays', withFakes(() => {
  const s = new Soundscape({ small: true })
  assert.equal(s.heardOn, 'small', 'so the choice means something here')
  s.setGrade('light')
  s.unlock()
  const g = s as unknown as { graph: { voices: { pan: { node: FakePanner } }[] } }, run = (n: number) => { for (let i = 0; i < n; i++) tick(s, frame()) }
  const now = () => [nearOf(s).gain.value, g.graph.voices[0].pan.node.panningModel]
  run(30)
  assert.deepEqual(now(), [LEVEL.small.near, 'equalpower'])
  s.setHeadphones(true)
  run(30)
  assert.deepEqual(now(), [1, 'HRTF'])
  const made = g.graph
  s.setHeadphones(true)
  run(30)
  assert.equal(g.graph, made, 'said twice, done once')
  // A headset put on over them, and taken off, changes nothing about whose ears these are.
  s.setWorn(true); run(30); s.setWorn(false); run(60)
  assert.equal(g.graph, made)
  s.setHeadphones(false)
  run(30)
  assert.deepEqual(now(), [LEVEL.small.near, 'equalpower'])
  assert.equal(s.probe().failure, '')
  s.dispose()
  // Said before the first press it is right from the start; on a computer with two channels it changes nothing at all.
  const first = new Soundscape({ small: true })
  first.setHeadphones(true)
  first.unlock()
  assert.equal(nearOf(first).gain.value, 1)
  first.dispose()
  const desk = new Soundscape()
  desk.unlock()
  assert.equal(desk.heardOn, 'ears')
  const as = (desk as unknown as { graph: unknown }).graph
  desk.setHeadphones(true)
  for (let i = 0; i < 60; i++) tick(desk, frame())
  assert.equal((desk as unknown as { graph: unknown }).graph, as)
  desk.dispose()
}))

test('headphones where the output has six speakers: two ears, filtered as a head filters', withFakes(() => {
  FakeContext.six = 6
  FakeContext.delays = true
  const s = new Soundscape()
  s.unlock()
  assert.equal(s.speakers, 6)
  assert.equal(s.heardOn, 'six')
  for (let i = 0; i < 30; i++) tick(s, frame())
  s.setHeadphones(true)
  for (let i = 0; i < 30; i++) tick(s, frame())
  assert.equal(s.speakers, 2)
  assert.equal(s.status().hrtf, true)
  assert.equal(s.heardOn, 'six', 'the choice is still there to be taken back')
  s.setHeadphones(false)
  for (let i = 0; i < 30; i++) tick(s, frame())
  assert.equal(s.speakers, 6)
  assert.equal(s.probe().failure, '')
  s.dispose()
}))

// ---------------------------------------------------------------------------- hear it move

interface LapView { voice: { pan: { node: FakePanner }; out: FakeNode; source: FakeSource | null; gain: { param: FakeParam }; plugged: boolean } | null; began: number }
const lapOf = (s: Soundscape) => (s as unknown as { lap: LapView | null }).lap

test('hear it move: a drone goes once round the head and over it, straight to the ear, while the city steps back; then all is as it was', withFakes(() => {
  const s = new Soundscape(), spot = { x: 0, y: 0, z: 0 }
  assert.equal(s.fly(), false, 'nothing before the first press')
  assert.equal(s.flight(spot), 'off')
  s.unlock()
  const g = s as unknown as { graph: { aside: { param: FakeParam } } }
  // Looking east (a quarter turn to the right of north is a yaw of minus a quarter), and walking.
  let x = 200
  const step = () => { x += 0.02; tick(s, frame({ listener: { x, y: 1.7, z: 205, yaw: -Math.PI / 2, pitch: 0 } })) }
  for (let i = 0; i < 20; i++) step()
  assert.equal(g.graph.aside.param.target, 1)
  assert.equal(s.fly(), true)
  assert.equal(s.flight(spot), 'soon', 'its sound is still being worked out')
  let waited = 0
  while (s.flight(spot) !== 'flying') { step(); assert.ok(++waited < 2000) }
  assert.deepEqual(worksOf(s).loops.flatMap((l, k) => (l ? [SKY_KINDS[k]] : [])), ['drone'], 'that sound and no other')
  const lap = lapOf(s)!, v = lap.voice!, began = lap.began
  assert.equal(v.plugged, true)
  assert.deepEqual(outs(v.out), [nearOf(s)], 'past the leveller and the stepping aside, as a voice is')
  assert.equal(g.graph.aside.param.target, ASIDE.street)
  // Where it is, from a head that looks east: ahead is east, its right is south, behind is west; and as high as it is.
  const seen: string[] = []
  for (let i = 0; i < 60 * (LAP_SECONDS + 1) && s.flight(spot) !== 'off'; i++) {
    assert.equal(s.fly(), true, 'asked again, it flies on')
    assert.equal(lapOf(s), lap)
    step()
    if (s.flight(spot) !== 'flying') break
    const at = ctxOf().currentTime - began, p = v.pan.node, want = { x: 0, y: 0, z: 0 }
    lapAt(at, want)
    near(p.positionX.target - x, -want.z, 0.12, `ahead at ${at.toFixed(2)} s`)
    near(p.positionZ.target - 205, want.x, 0.12, `to the right at ${at.toFixed(2)} s`)
    near(p.positionY.target - 1.7, want.y, 0.12, `up at ${at.toFixed(2)} s`)
    near(spot.x, want.x, 0.05); near(spot.y, want.y, 0.05); near(spot.z, want.z, 0.05)
    const side = sideOf(spot.x, spot.y, spot.z)
    if (side !== seen.at(-1)) seen.push(side)
  }
  assert.deepEqual(seen, ['ahead', 'right', 'behind', 'left', 'ahead', 'over', 'behind'])
  assert.equal(s.flight(spot), 'off')
  assert.equal(lapOf(s), null)
  assert.ok(v.source!.stopped >= 0)
  v.source!.onended?.()
  assert.equal(v.plugged, false, 'and out of the graph')
  for (let i = 0; i < 60; i++) step()
  assert.equal(g.graph.aside.param.target, 1, 'the city is back')
  assert.equal(s.probe().failure, '')
  // Switched off there is nothing to hear.
  s.setEnabled(false)
  assert.equal(s.fly(), false)
  s.dispose()
}))

test('hear it move: ended half way it fades, and it ends with the sound it was made for', withFakes(() => {
  const spot = { x: 0, y: 0, z: 0 }
  const up = (s: Soundscape): LapView => {
    skied(s)
    assert.equal(s.fly(), true)
    for (let i = 0; i < 90; i++) tick(s, frame())
    assert.equal(s.flight(spot), 'flying')
    return lapOf(s)!
  }
  const s = new Soundscape({ small: true })
  s.setGrade('light')
  s.unlock()
  tick(s, frame())
  let v = up(s).voice!
  s.land()
  assert.equal(s.flight(spot), 'off')
  assert.equal(v.gain.param.target, 0)
  assert.ok(v.source!.stopped > ctxOf().currentTime, 'once it has faded')
  s.land()
  // Headphones said while it flies: it goes out with the graph it was heard in and on in the next, where it has got to by
  // then, now placed as two ears are told where a thing is.
  const lap = up(s), began = lap.began, graph = (s as unknown as { graph: unknown }).graph
  v = lap.voice!
  assert.equal(v.pan.node.panningModel, 'equalpower')
  s.setHeadphones(true)
  for (let i = 0; i < 60; i++) { tick(s, frame()); assert.equal(s.flight(spot), 'flying') }
  assert.notEqual((s as unknown as { graph: unknown }).graph, graph)
  assert.ok(v.source!.stopped >= 0 && v.gain.param.target === 0, 'faded, not cut')
  assert.equal(lapOf(s), lap); assert.equal(lap.began, began)
  assert.notEqual(lap.voice, v)
  assert.equal(lap.voice!.pan.node.panningModel, 'HRTF')
  assert.deepEqual(outs(lap.voice!.out), [nearOf(s)])
  assert.equal(s.flight(spot), 'flying')
  s.land()
  // Said just before: it waits for the graph it will be heard in, and takes off there.
  s.setHeadphones(false)
  assert.equal(s.fly(), true)
  tick(s, frame())
  assert.equal(s.flight(spot), 'soon')
  for (let i = 0; i < 60; i++) { tick(s, frame()); assert.notEqual(s.flight(spot), 'off') }
  assert.equal(s.flight(spot), 'flying')
  assert.equal(lapOf(s)!.voice!.pan.node.panningModel, 'equalpower')
  // Its time runs out though its sound was between two graphs.
  s.setHeadphones(true)
  for (let i = 0; i < 60 * LAP_SECONDS; i++) tick(s, frame())
  assert.equal(s.flight(spot), 'off')
  assert.equal(s.probe().failure, '')
  up(s)
  s.dispose()
  assert.equal(s.flight(spot), 'off')
  assert.equal(s.fly(), false)
}))

// ---------------------------------------------------------------------------- six speakers

/** A sound's place on a surround output (audio.ts Spatial): what a source joins, the six channels out, a gain a speaker. */
interface RingView { node: FakeGain; out: FakeMerger; hrtf: boolean; shares: ({ param: FakeParam } | null)[] }
const ringOf = (pan: unknown) => pan as RingView
/** Where a place's six gains are heading, by channel (0 at the subwoofer's). */
const sharesOf = (pan: unknown): number[] => ringOf(pan).shares.map((k) => (k ? k.param.target : 0))
interface SixView {
  six: boolean; exit: FakeNode; limiter: FakeCompressor; bus: FakeNode
  voices: { pan: unknown; tail: unknown; echoes: { pan: unknown }[] | null }[]
  beds: { pan: unknown }[]; air: { pan: unknown }[]; sky: { pan: unknown }[]; tonePan: unknown; cues: { pan: unknown }[]; speech: { pan: unknown }
}
const sixOf = (s: Soundscape) => (s as unknown as { graph: SixView }).graph
/** Where what is said to the operator joins: past the cabin, the leveller and the city's stepping aside. */
const nearOf = (s: Soundscape) => (s as unknown as { graph: { near: FakeGain } }).graph.near
/** A node's connections, read through a call (an assertion on one reading narrows nothing for the next). */
const outs = (n: FakeNode): FakeNode[] => n.outputs
const [SIX_L, SIX_R, SIX_C, SIX_SL, SIX_SR] = [0, 1, 2, 4, 5]

test('an output with six channels is driven as six speakers: every sound a share in each, a limiter a pair, the bottom of it all to the subwoofer', withFakes(() => {
  FakeContext.six = 6
  FakeContext.delays = true
  FakeContext.reverb = true
  const s = new Soundscape()
  assert.equal(s.speakers, 2, 'two until there is a graph')
  s.unlock()
  const ctx = ctxOf()
  const g = sixOf(s)
  assert.equal(s.speakers, 6)
  assert.equal(g.six, true)
  assert.deepEqual(s.status(), { state: 'running', voices: 0, hrtf: false, volume: 0.8 })
  assert.equal(ctx.of(FakePanner).length, 0, 'a panner makes two channels of a sound: none is built')
  const output = ctx.destination as FakeOutput
  assert.equal(output.channelCount, 6)
  assert.equal(output.channelInterpretation, 'speakers')

  // Every sound's place: one channel in, a gain a ring speaker, each into its own channel of six, born silent.
  const places = [...g.voices.flatMap((v) => [v.pan, v.tail, ...v.echoes!.map((e) => e.pan)]), ...g.beds.map((b) => b.pan), ...g.air.map((a) => a.pan), ...g.sky.map((v) => v.pan), g.tonePan, ...g.cues.map((c) => c.pan), g.speech.pan]
  assert.equal(places.length, pannersOf(VOICE.count, MURMUR.sources) + VOICE.count * 2, 'as many places as the two-channel graph has panners')
  for (const p of places) {
    const r = ringOf(p)
    assert.ok(r.node instanceof FakeGain && r.out instanceof FakeMerger)
    assert.equal(r.hrtf, false)
    assert.deepEqual(channelsOf(r.node).slice(0, 2), [1, 'explicit'], 'whatever joins it is one sound')
    assert.equal(r.out.ways, 6)
    assert.equal(r.shares.length, 6)
    assert.equal(r.shares[SPEAKERS.low], null, 'nothing is panned to the subwoofer')
    assert.equal(r.node.links.length, 5)
    const channels: number[] = []
    for (const l of r.node.links) {
      const speaker = l.to as FakeGain
      assert.ok(speaker instanceof FakeGain)
      assert.equal(speaker.gain.value, 0)
      assert.equal(speaker.links.length, 1)
      assert.equal(speaker.links[0].to, r.out)
      assert.equal(speaker.links[0].output, 0)
      assert.equal(r.shares[speaker.links[0].input]!.param, speaker.gain, 'the gain kept for a channel is the one that feeds it')
      channels.push(speaker.links[0].input)
    }
    assert.deepEqual(channels.sort(), [SIX_L, SIX_R, SIX_C, SIX_SL, SIX_SR])
  }
  // A car's places join the city when a voice takes a car; the rest are there from the start.
  tick(s, frame({ cars: Array.from({ length: VOICE.count }, (_, i) => car(200, 210 + i, 8)) }))
  for (const p of places) assert.equal(reachesDestination(ctx, ringOf(p).out), !g.sky.some((v) => v.pan === p), 'but for a sky with nothing in it')

  // The way out. The master is six channels whatever joins it: the chime, which has no place, is the centre's.
  const master = ctx.of(FakeGain).find((n) => n.gain === graphOf(s).master.param)!
  assert.deepEqual(channelsOf(master), [6, 'explicit', 'speakers'])
  const chime = (s as unknown as { graph: { chime: { gain: FakeGain } } }).graph.chime.gain
  assert.equal(outs(chime).length, 1)
  joins(outs(chime)[0], [master])
  const levellers = ctx.of(FakeCompressor).filter((c) => c.threshold.value === LEVEL.threshold)
  assert.equal(levellers.length, 1, 'one leveller, whatever the speakers')
  const limiters = ctx.of(FakeCompressor).filter((c) => c !== levellers[0])
  assert.equal(limiters.length, 4)
  for (const l of limiters) assert.deepEqual([l.threshold.value, l.knee.value, l.ratio.value], [-10, 6, 8], 'set alike: the same make-up gain and the same delay on every speaker')
  const exit = g.exit as FakeMerger
  assert.ok(exit instanceof FakeMerger)
  assert.equal(exit.ways, 6)
  joins(exit, [ctx.destination])
  const last = ctx.nodes.filter((n) => n.outputs.includes(ctx.destination))
  assert.equal(last.length, 2)
  assert.ok(last.includes(exit), 'nothing reaches the output but through it')
  const unheard = last.find((n) => n !== exit) as FakeGain
  assert.ok(unheard instanceof FakeGain && unheard.gain.value === 0, 'save the leveller, which only listens')
  joins(levellers[0], [unheard])
  assert.equal(outs(master).length, 2)
  const split = outs(master).find((n) => n instanceof FakeSplitter) as FakeSplitter
  assert.equal(split.ways, 6)
  // Each ring channel's road from the master to the exit: through which limiter, and out on which channel.
  const road = new Map<number, { limiter: FakeCompressor; to: number }>()
  for (const l of split.links) {
    if (l.to instanceof FakeCompressor) {
      assert.equal(l.to.links.length, 1)
      assert.equal(l.to.links[0].to, exit)
      road.set(l.output, { limiter: l.to, to: l.to.links[0].input })
      continue
    }
    const two = l.to as FakeMerger
    assert.ok(two instanceof FakeMerger)
    assert.equal(two.ways, 2)
    const limiter = outs(two)[0] as FakeCompressor
    const back = outs(limiter)[0] as FakeSplitter
    assert.ok(limiter instanceof FakeCompressor && back instanceof FakeSplitter)
    assert.equal(back.ways, 2)
    const o = back.links.find((b) => b.output === l.input)!
    assert.equal(o.to, exit)
    road.set(l.output, { limiter, to: o.input })
  }
  assert.deepEqual([...road.keys()].sort(), [SIX_L, SIX_R, SIX_C, SIX_SL, SIX_SR])
  for (const [from, r] of road) assert.equal(r.to, from, 'a channel comes out where it went in')
  assert.equal(road.get(SIX_L)!.limiter, road.get(SIX_R)!.limiter, 'left and right are held down together')
  assert.equal(road.get(SIX_L)!.limiter, g.limiter, 'by the graph\'s own limiter')
  assert.equal(road.get(SIX_SL)!.limiter, road.get(SIX_SR)!.limiter, 'and the two surrounds')
  const three = new Set([road.get(SIX_L)!.limiter, road.get(SIX_C)!.limiter, road.get(SIX_SL)!.limiter])
  assert.equal(three.size, 3)
  // The subwoofer: everything the master carries as one channel, quiet, under a double low-pass, through a limiter of its own.
  const low = outs(master).find((n) => n instanceof FakeGain) as FakeGain
  assert.deepEqual(channelsOf(low), [1, 'explicit', 'speakers'])
  assert.equal(low.gain.value, SPEAKERS.sub.level)
  const under = [outs(low)[0] as FakeBiquad, outs(outs(low)[0])[0] as FakeBiquad]
  for (const f of under) {
    assert.ok(f instanceof FakeBiquad)
    assert.deepEqual([f.type, f.frequency.value, f.Q.value], ['lowpass', SPEAKERS.sub.cut, 0.707])
  }
  const sub = outs(under[1])[0] as FakeCompressor
  assert.ok(sub instanceof FakeCompressor && !three.has(sub))
  assert.deepEqual(sub.links, [{ to: exit, output: 0, input: SPEAKERS.low }])

  // The room's tail: the convolver's two channels to the front pair, and later and lower to the surround on each side.
  const cabin = ctx.of(FakeBiquad).find((b) => b.frequency === graphOf(s).cabin.param)!
  assert.equal(g.bus, cabin)
  const [convolver, other] = ctx.of(FakeConvolver)
  assert.equal(outs(convolver).length, 1)
  const two = outs(convolver)[0] as FakeGain
  assert.ok(two instanceof FakeGain)
  assert.ok(outs(other).length === 1 && outs(other)[0] === two, 'whichever of the two tails sounds')
  assert.deepEqual(channelsOf(two), [2, 'explicit', 'speakers'])
  assert.equal(two.gain.value, 1)
  const halves = outs(two)[0] as FakeSplitter
  assert.ok(halves instanceof FakeSplitter)
  assert.equal(halves.ways, 2)
  assert.equal(halves.links.length, 4)
  let round: FakeNode | null = null
  for (const side of [0, 1]) {
    const mine = halves.links.filter((l) => l.output === side).map((l) => l.to)
    const front = mine.find((n) => n instanceof FakeGain) as FakeGain, late = mine.find((n) => n instanceof FakeDelay) as FakeDelay
    assert.ok(front && late)
    assert.equal(front.gain.value, SPEAKERS.tail.front)
    assert.equal(front.links.length, 1)
    assert.equal(front.links[0].input, side, 'left to left, right to right')
    assert.equal(late.delayTime.value, SPEAKERS.tail.delays[side])
    assert.ok(late.max >= SPEAKERS.tail.delays[side])
    const rear = outs(late)[0] as FakeGain
    assert.equal(rear.gain.value, SPEAKERS.tail.rear)
    assert.equal(rear.links[0].input, 4 + side, 'and to the surround on the same side')
    round ??= front.links[0].to
    assert.equal(front.links[0].to, round)
    assert.equal(rear.links[0].to, round)
  }
  assert.ok(round instanceof FakeMerger)
  assert.deepEqual(outs(round), [cabin], 'muffled with everything else in the cabin')
  assert.notEqual(SPEAKERS.tail.delays[0], SPEAKERS.tail.delays[1], 'the two sides are not one tail')
  s.dispose()
}))

test('six speakers: a car is where it is round the listener, follows a turning head, and never steps', withFakes(() => {
  FakeContext.six = 6
  FakeContext.delays = true
  const s = new Soundscape()
  s.unlock()
  const ear = { x: 200, y: 1.7, z: 205, yaw: 0, pitch: 0 }
  // A sedan 20 m off, 60° to the right of where the listener looks (down −z), nose on to +z.
  const deg = Math.PI / 180
  const at = { x: ear.x + 20 * Math.sin(60 * deg), z: ear.z - 20 * Math.cos(60 * deg) }
  const sedan = { ...car(at.x, at.z, 0, 0), kind: KIND.sedan }
  for (let i = 0; i < 4; i++) tick(s, frame({ listener: ear, cars: [sedan] }))
  const v = voiceOf(s, 0)
  const want = new Float32Array(6)
  const expect = (hx: number, hy: number, hz: number) => ringGains(hx, hy, hz, distanceGain(Math.hypot(hx, hy, hz), VOICE.refDistance, VOICE.rolloff), want)
  expect(at.x - ear.x, VOICE.height - ear.y, at.z + VOICE.nose - ear.z)
  let got = sharesOf(v.pan)
  for (let c = 0; c < 6; c++) near(got[c], want[c], 1e-6, `channel ${c}: ${got[c]} for ${want[c]}`)
  assert.ok(got[SIX_R] > 0.05 && got[SIX_SR] > 0.05, 'between the right speaker and the right surround')
  assert.ok(got[SIX_L] + got[SIX_C] + got[SIX_SL] < 0.02 * got[SIX_R], 'and next to nothing anywhere else')
  // The distance is the panner's own law: the squares of the five add up to its square.
  near(Math.hypot(...got), distanceGain(Math.hypot(at.x - ear.x, VOICE.height - ear.y, at.z + VOICE.nose - ear.z), VOICE.refDistance, VOICE.rolloff), 1e-6)
  const right = ringOf(v.pan).shares[SIX_R]!.param
  assert.deepEqual(right.events.filter((e) => e.kind !== 'cancel').map((e) => e.kind), ['set'], 'a voice takes its car at once, from nothing, and then holds')
  // The car drives on: every gain glides, as a panner's position would.
  const n = right.events.length
  tick(s, frame({ listener: ear, cars: [{ ...sedan, x: at.x + 1.5 }] }))
  const glide = right.events.at(-1)!
  assert.ok(right.events.length > n)
  assert.deepEqual([glide.kind, glide.tau], ['target', 0.03])
  // Nothing moved: nothing is sent.
  const sent = ringOf(v.pan).shares.map((k) => (k ? k.param.events.length : 0))
  tick(s, frame({ listener: ear, cars: [{ ...sedan, x: at.x + 1.5 }] }))
  assert.deepEqual(ringOf(v.pan).shares.map((k) => (k ? k.param.events.length : 0)), sent)
  // The head turns a little to the right (yaw is to the left): the car comes round toward the front.
  tick(s, frame({ listener: { ...ear, yaw: -40 * deg }, cars: [sedan] }))
  tick(s, frame({ listener: { ...ear, yaw: -40 * deg }, cars: [sedan] }))
  got = sharesOf(v.pan)
  assert.ok(got[SIX_C] > 0.02 && got[SIX_R] > got[SIX_C] && got[SIX_SR] < 0.01, `20° to the right now: ${got}`)
  assert.equal(right.events.at(-1)!.kind, 'target')
  // About face in one pass (a camera cut): the car is behind on the left at once, in a few milliseconds and no step.
  tick(s, frame({ listener: { ...ear, yaw: 140 * deg }, cars: [sedan] }))
  got = sharesOf(v.pan)
  assert.ok(got[SIX_SL] > 0.05 && got[SIX_R] < 0.01 && got[SIX_C] < 0.01, `behind on the left now: ${got}`)
  const left = ringOf(v.pan).shares[SIX_SL]!.param
  const cut = left.events.at(-1)!
  assert.deepEqual([cut.kind, cut.tau], ['target', SPEAKERS.cut])
  assert.ok(SPEAKERS.cut < 0.03 / 2 && SPEAKERS.cut >= 0.002, 'faster than a car drives round, slower than a click')
  // A sound set down somewhere new (the same cue voice, used again): its gains go over in SPEAKERS.snap.
  for (let i = 0; i <= CUE.slots; i++) { ctxOf().currentTime += 0.6; assert.equal(s.cue(ear.x - 10, ear.z), true) }
  const again = sixOf(s).cues.map((c) => ringOf(c.pan).shares[SIX_SL]!.param).find((p) => p.events.some((e) => e.kind === 'target'))!
  assert.ok(again, 'one cue voice was used twice')
  assert.deepEqual(again.events.map((e) => e.kind), ['cancel', 'set', 'cancel', 'target'])
  assert.equal(again.events.at(-1)!.tau, SPEAKERS.snap)
  assert.ok(SPEAKERS.snap * 4 < 0.01, 'arrived before the cue sounds, a hundredth of a second on')
  s.dispose()
}))

test('two channels all the same: when asked for, where the output has fewer than six, and where the six cannot be had', withFakes(() => {
  FakeContext.delays = true
  FakeContext.reverb = true
  const plain = new Soundscape()
  plain.unlock()
  const base = ctxOf().nodes.map((n) => n.constructor.name)
  assert.equal(plain.speakers, 2)
  plain.dispose()
  const two = (why: string, set?: (s: Soundscape) => void, opts?: ConstructorParameters<typeof Soundscape>[0]) => {
    const s = new Soundscape(opts)
    set?.(s)
    s.unlock()
    const ctx = ctxOf()
    assert.equal(s.speakers, 2, why)
    assert.equal(s.status().hrtf, true, why)
    assert.deepEqual(ctx.nodes.map((n) => n.constructor.name), base, `${why}: node for node the two-channel graph`)
    assert.equal((ctx.destination as FakeOutput).channelCount, 2, why)
    const hall = reverbOf(s)!.hall
    assert.ok(ctx.of(FakeGain).every((n) => n === hall || !channelsOf(n).some((c) => c !== undefined)), `${why}: no gain's channels are touched but where what is sent into the room is folded into one`)
    s.dispose()
  }
  FakeContext.six = 6
  two('asked for two', (s) => s.setSpeakers('stereo'))
  FakeContext.bare = true
  two('no node to join six channels')
  FakeContext.bare = false
  FakeOutput.stubborn = true
  two('an output that will not be set')
  FakeOutput.stubborn = false
  FakeContext.delays = false
  {
    const s = new Soundscape()
    s.unlock()
    assert.equal(s.speakers, 2, 'no delay line for the room\'s tail')
    assert.equal(ctxOf().of(FakeMerger).length, 0)
    s.dispose()
  }
  FakeContext.delays = true
  for (const max of [1, 2, 4, 5]) { FakeContext.six = max; two(`an output of ${max}`) }
  // Asked for two and then for whatever there is, before the first gesture: six again.
  FakeContext.six = 8
  const s = new Soundscape()
  s.setSpeakers('stereo')
  s.setSpeakers('auto')
  s.unlock()
  assert.equal(s.speakers, 6, 'eight speakers are driven as six')
  assert.equal((ctxOf().destination as FakeOutput).channelCount, 6)
  // Once there is a graph the choice is made.
  s.setSpeakers('stereo')
  assert.equal(s.speakers, 6)
  s.dispose()
  assert.equal(s.speakers, 2)
}))

test('six speakers in split screen: each player\'s sounds round their own head, each leaving the shared output alone when they go', withFakes(() => {
  FakeContext.six = 6
  FakeContext.delays = true
  const share = sharedAudioContext()
  const a = new Soundscape({ context: share, space: 'head', voices: 2, beds: 1 })
  const b = new Soundscape({ context: share, space: 'head', voices: 2, beds: 1 })
  a.unlock()
  b.unlock()
  const ctx = ctxOf()
  assert.equal(FakeContext.instances.length, 1)
  assert.deepEqual([a.speakers, b.speakers], [6, 6])
  assert.equal(ctx.of(FakePanner).length, 0)
  const exits = [sixOf(a).exit, sixOf(b).exit]
  assert.notEqual(exits[0], exits[1])
  const heard = () => ctx.nodes.filter((n) => n.outputs.includes(ctx.destination) && !(n instanceof FakeGain && n.gain.value === 0))
  assert.ok(heard().length === 2 && exits.every((e) => heard().includes(e)))
  // One car, dead ahead of player 1 and to the right of player 2 (who looks down −x: yaw is to the left).
  const sedan = { ...car(0, -(10 + VOICE.nose), 0, Math.PI), kind: KIND.sedan }
  for (let i = 0; i < 3; i++) {
    ctx.currentTime += 1 / 60
    a.update(frame({ listener: { x: 0, y: VOICE.height, z: 0, yaw: 0, pitch: 0 }, cars: [sedan] }))
    b.update(frame({ listener: { x: 0, y: VOICE.height, z: 0, yaw: Math.PI / 2, pitch: 0 }, cars: [sedan] }))
  }
  const ga = sharesOf(voiceOf(a, 0).pan), gb = sharesOf(voiceOf(b, 0).pan)
  assert.ok(ga[SIX_C] > 0.1 && ga[SIX_L] + ga[SIX_R] + ga[SIX_SL] + ga[SIX_SR] < 1e-3, `ahead of player 1: ${ga}`)
  assert.ok(gb[SIX_R] > 0.05 && gb[SIX_SR] > 0.05 && gb[SIX_C] + gb[SIX_L] + gb[SIX_SL] < 1e-3, `to the right of player 2: ${gb}`)
  near(Math.hypot(...ga), Math.hypot(...gb), 1e-6, 'as far from both')
  a.dispose()
  joins(exits[0], [], 'player 1\'s six channels leave the output')
  joins(exits[1], [ctx.destination], 'player 2\'s stay')
  // Its leveller listens to nothing any more: only player 2's still leads on.
  assert.deepEqual(ctx.of(FakeCompressor).filter((c) => c.threshold.value === LEVEL.threshold).map((c) => c.outputs.length), [0, 1])
  assert.notEqual(ctx.state, 'closed')
  b.dispose()
  // A host's own output node is two channels, whatever the context's output has.
  FakeContext.instances = []
  const own = new Soundscape()
  own.unlock()
  const node = new FakeGain(ctxOf())
  own.dispose()
  const share2 = { acquire: () => node.ctx as unknown as AudioContext, release: () => {} }
  const hosted = new Soundscape({ context: share2, output: node as unknown as AudioNode })
  hosted.unlock()
  assert.equal(hosted.speakers, 2)
  assert.equal(hosted.status().hrtf, true)
  hosted.dispose()
}))

test('six speakers: a peer\'s voice has its place among them, and both ends of the place are let go when the peer leaves', withFakes(() => {
  FakeContext.six = 6
  FakeContext.delays = true
  FakeContext.reverb = true
  FakeContext.streams = true
  const s = new Soundscape()
  s.unlock()
  const ctx = ctxOf()
  const p = s.attachPeer({ id: 'remote' } as unknown as MediaStream, 1, 'Mara')!
  assert.ok(p)
  assert.equal(ctx.of(FakePanner).length, 0)
  const pv = peersOf(s).peers.get(1)! as unknown as { gain: FakeGain; wall: FakeBiquad; pan: unknown }
  const place = ringOf(pv.pan)
  assert.deepEqual(outs(pv.wall), [place.node], 'the voice joins the place\'s one-channel end')
  assert.equal(outs(place.out).length, 2, 'the six channels join what is said to the operator, and the room\'s send')
  assert.ok(outs(place.out).includes(nearOf(s)))
  assert.ok(reachesDestination(ctx, place.out))
  // To the listener's left (who looks down −z from x 200): the left speaker and the left surround.
  tick(s, frame())
  p.place(190, 205, 0)
  const got = sharesOf(pv.pan)
  assert.ok(got[SIX_L] > 0.05 && got[SIX_SL] > got[SIX_L] && got[SIX_R] + got[SIX_SR] + got[SIX_C] < 1e-3, `to the left: ${got}`)
  p.detach()
  tick(s, frame(), SPEECH.fade * 6 + 0.01)
  joins(place.out, [], 'the six channels leave the mix')
  joins(place.node, [], 'and the voice\'s end leaves its speakers')
  s.dispose()
}))

// ---------------------------------------------------------------------------- the air, the leveller and the meter

test('the air: one loop of low roar at unit power, the same for a seed, closed without a click', () => {
  const rate = SYNTH_RATE
  assert.equal(airLength(rate), rate * AIR.seconds)
  const a = new Float32Array(airLength(rate)), again = new Float32Array(a.length), other = new Float32Array(a.length)
  renderAir(a, rate, 7)
  renderAir(again, rate, 7)
  renderAir(other, rate, 8)
  assert.deepEqual(a, again, 'a seed renders one loop')
  assert.notDeepEqual(a, other)
  let sum = 0, peak = 0, step = 0
  for (let i = 0; i < a.length; i++) {
    assert.ok(Number.isFinite(a[i]))
    sum += a[i] * a[i]
    peak = Math.max(peak, Math.abs(a[i]))
    if (i > 0) step = Math.max(step, Math.abs(a[i] - a[i - 1]))
  }
  near(sum / a.length, 1, 1e-3, 'unit power: AIR.level alone says how loud it plays')
  assert.ok(peak < 6, `noise, not a spike: peak ${peak}`)
  // The seam: from the last sample round to the first is a step like any other in the loop.
  assert.ok(Math.abs(a[0] - a[a.length - 1]) <= step, `the loop closes: ${Math.abs(a[0] - a[a.length - 1])} against ${step} inside it`)
  // A far road: most of it between AIR.low and AIR.high, next to nothing where a hiss or a rumble would be.
  const band = (f: number) => { let p = 0; for (const k of [0.94, 1, 1.06]) p += power(a, rate, f * k); return p }
  const mid = band(300)
  assert.ok(mid > 25 * band(6000), 'no hiss on top of it')
  assert.ok(mid > 4 * band(20), 'and no rumble under it')
  // It swells: a second of it is louder than another, and never silent.
  const seconds: number[] = []
  for (let t = 0; t < AIR.seconds; t++) { let p = 0; for (let i = t * rate; i < (t + 1) * rate; i++) p += a[i] * a[i]; seconds.push(p / rate) }
  assert.ok(Math.max(...seconds) > 1.15 * Math.min(...seconds) && Math.min(...seconds) > 0.4, `${seconds}`)
  renderAir(new Float32Array(0), rate, 1)
})

test('the air by the hour: whole by day, AIR.night of it at night, and nothing else', () => {
  assert.equal(airLevel(1), 1)
  assert.equal(airLevel(0), AIR.night)
  assert.equal(airLevel(7), 1)
  assert.equal(airLevel(-3), AIR.night)
  assert.equal(airLevel(Number.NaN), AIR.night)
  near(airLevel(0.5), (1 + AIR.night) / 2, 1e-12)
  assert.ok(AIR.night > 0 && AIR.night < 1, 'a city is never silent, and is quieter at night')
})

test('levelOf reads a block in dB under full level: mean and peak, silence at the floor, a non-number as nothing', () => {
  const sine = Float32Array.from({ length: 4800 }, (_, i) => Math.sin((2 * Math.PI * 10 * i) / 4800))
  near(levelOf(sine).rms, -3.0103, 1e-3)
  near(levelOf(sine).peak, 0, 1e-6)
  near(levelOf([0.5, -0.5, 0.5, -0.5]).rms, -6.0206, 1e-3)
  near(levelOf([0.5, -0.5, 0.5, -0.5]).peak, -6.0206, 1e-3)
  assert.deepEqual(levelOf(new Float32Array(64)), { rms: -120, peak: -120 })
  assert.deepEqual(levelOf([]), { rms: -120, peak: -120 })
  assert.deepEqual(levelOf([Number.NaN, Number.NaN]), { rms: -120, peak: -120 })
  near(levelOf([1, Number.NaN, -1, Number.NaN]).peak, 0, 1e-9)
  assert.ok(levelOf([1e-9]).rms === -120, 'the floor holds under it')
})

interface AirView { air: { pan: { node: FakePanner }; gain: { param: FakeParam }; source: FakeBufferSource }[] }
const airOf = (s: Soundscape) => (s as unknown as { graph: AirView }).graph.air

test('the air plays from the first press: two beds of one loop, east and west of the head, lower at night and in a cabin, stopped with the rest', withFakes(() => {
  const s = new Soundscape()
  s.unlock()
  const ctx = ctxOf()
  const air = airOf(s)
  assert.equal(air.length, AIR.rates.length)
  const loop = new Float32Array(airLength(SYNTH_RATE))
  renderAir(loop, SYNTH_RATE, 0xa1e5)
  const cabin = ctx.of(FakeBiquad).find((b) => b.frequency === graphOf(s).cabin.param)!
  for (const [i, a] of air.entries()) {
    assert.deepEqual(a.source.buffer!.data, loop)
    assert.equal(a.source.buffer, air[0].source.buffer, 'one buffer between them')
    assert.ok(a.source.loop && a.source.started >= 0, 'playing before the first pass')
    assert.equal(a.source.playbackRate.value, AIR.rates[i])
    near(a.source.offset, (i * AIR.seconds) / AIR.rates.length, 1e-9, 'each starts somewhere else in the loop')
    // It fades in from nothing, towards its level by day.
    assert.equal(a.gain.param.value, 0)
    near(a.gain.param.target, AIR.level, 1e-12)
    assert.equal(a.pan.node.panningModel, 'equalpower')
    assert.equal(a.pan.node.refDistance, AIR.distance, 'no loss at the distance it stands')
    joins(a.pan.node, [cabin], 'it joins the bus: a cabin muffles it as it does the street')
    assert.ok(reachesDestination(ctx, a.source))
  }
  assert.equal(s.status().voices, 0, 'the ground the other sounds stand on is no voice')
  // East and west of wherever the head is, at its own height.
  const at = { x: 310, y: 1.7, z: 95, yaw: 0, pitch: 0 }
  tick(s, frame({ listener: at, crowd: { near: 0, waiting: 0, crossing: 0 } }))
  assert.deepEqual(air.map((a) => [a.pan.node.positionX.target, a.pan.node.positionY.target, a.pan.node.positionZ.target]), [[at.x + AIR.distance, at.y, at.z], [at.x - AIR.distance, at.y, at.z]])
  for (const a of air) near(a.gain.param.target, AIR.level, 1e-12)
  // Night keeps a share of it.
  tick(s, frame({ listener: at, daylight: 0 }))
  for (const a of air) near(a.gain.param.target, AIR.level * AIR.night, 1e-12)
  const last = air[0].gain.param.events.at(-1)!
  assert.equal(last.kind, 'target')
  assert.equal(last.tau, AIR.glide)
  // A cabin takes its share with the rest of the street: the cabin of a car the listener is in, not a flag alone.
  tick(s, frame({ listener: at, daylight: 1, interior: true }))
  for (const a of air) near(a.gain.param.target, AIR.level, 1e-12)
  tick(s, frame({ listener: at, daylight: 1, interior: true, cars: [car(at.x, at.z, 0, 0, true)] }))
  for (const a of air) near(a.gain.param.target, AIR.level * CABIN.outside, 1e-12)
  s.dispose()
  for (const a of air) assert.ok(a.source.stopped >= 0, 'stopped with everything else')
}))

test('the way out to two speakers: the leveller, the step aside, then the volume, then the limiter; a small speaker loses its lows before and is lifted after', withFakes(() => {
  const way = (s: Soundscape, ctx: FakeContext, small: boolean): number => {
    const g = graphOf(s) as unknown as { aside: { param: FakeParam }; near: FakeGain } & GraphView
    const [limiter, level] = [ctx.of(FakeCompressor)[0], ctx.of(FakeCompressor)[1]]
    assert.equal(ctx.of(FakeCompressor).length, 2)
    assert.deepEqual([limiter.threshold.value, limiter.knee.value, limiter.ratio.value], [-10, 6, 8])
    assert.deepEqual([limiter.attack.value, limiter.release.value], [0.003, 0.25], 'the limiter keeps the node\'s own time constants')
    joins(limiter, [ctx.destination])
    assert.deepEqual([level.threshold.value, level.knee.value, level.ratio.value, level.attack.value, level.release.value], [LEVEL.threshold, LEVEL.knee, LEVEL.ratio, LEVEL.attack, LEVEL.release])
    const gainOf = (p: FakeParam): FakeGain => ctx.of(FakeGain).find((n) => n.gain === p)!
    const master = gainOf(g.master.param), aside = gainOf(g.aside.param), cabin = ctx.of(FakeBiquad).find((n) => n.frequency === g.cabin.param)!
    // The city, in order: the car's glass, the lows off for a small speaker, the leveller, its trim, the step aside.
    let from: FakeNode = cabin
    if (small) {
      const lows = cabin.outputs[0] as FakeBiquad
      joins(cabin, [lows])
      assert.deepEqual([lows.type, lows.frequency.value, lows.Q.value], ['highpass', LEVEL.small.cut, 0.707])
      from = lows
    }
    joins(from, [level], small ? 'the lows are gone before the leveller weighs the sound' : 'the city joins the leveller, and nothing else')
    const lift = level.outputs[0] as FakeGain
    joins(level, [lift])
    assert.equal(lift.gain.value, small ? LEVEL.small.lift : LEVEL.lift)
    joins(lift, [aside])
    joins(aside, [master])
    // What is said to the operator goes round all of that, lifted for a small speaker as the city is.
    assert.equal(g.near.gain.value, small ? LEVEL.small.near : 1)
    joins(g.near, [master])
    // The volume comes last: half of it is a quarter of the level, whatever plays.
    joins(master, [limiter])
    near(master.gain.value, volumeToGain(0.8) * 2, 1e-9)
    s.setVolume(0.4)
    near(master.gain.target, volumeToGain(0.8) * 2 / 4, 1e-9)
    // The city comes up from nothing over about a second, not with the first press.
    assert.equal(aside.gain.value, 0)
    for (let i = 0; i < 3; i++) tick(s, frame())
    assert.deepEqual([aside.gain.target, aside.gain.events.length, aside.gain.events[0].tau], [1, 1, ASIDE.back])
    return lift.gain.value
  }
  assert.ok(ASIDE.back >= 0.2 && ASIDE.back <= 0.5)
  assert.ok(LEVEL.threshold < -40 && LEVEL.ratio > 1 && LEVEL.ratio < 4 && LEVEL.attack > 0.003 && LEVEL.release > 0.25, 'it starts far under the limiter, listens more slowly, and holds a street down gently')
  const full = new Soundscape()
  full.unlock()
  const plain = way(full, ctxOf(), false)
  full.dispose()
  const small = new Soundscape({ small: true })
  small.unlock()
  const over = 20 * Math.log10(way(small, ctxOf(), true) / plain)
  small.dispose()
  assert.ok(over > 3 && over < 6, `a phone is ${over.toFixed(1)} dB over a desk's speakers, not twice as loud`)
}))

test('six speakers have one leveller for all of them: it listens to the city folded into two, and what it takes off is taken off the six', withFakes(() => {
  FakeContext.six = 6
  FakeContext.delays = true
  const s = new Soundscape()
  s.unlock()
  const ctx = ctxOf()
  assert.equal(s.speakers, 6)
  const g = graphOf(s) as unknown as { aside: { param: FakeParam } } & GraphView
  const ear = ctx.of(FakeCompressor).filter((c) => c.threshold.value === LEVEL.threshold)
  assert.equal(ear.length, 1)
  assert.deepEqual([ear[0].knee.value, ear[0].ratio.value, ear[0].attack.value, ear[0].release.value], [LEVEL.knee, LEVEL.ratio, LEVEL.attack, LEVEL.release])
  const cabin = ctx.of(FakeBiquad).find((b) => b.frequency === g.cabin.param)!
  const ride = cabin.outputs.find((n) => n !== ear[0]) as FakeGain
  assert.ok(cabin.outputs.length === 2 && cabin.outputs.includes(ear[0]) && ride instanceof FakeGain, 'the city goes through one gain, and past one listener')
  assert.equal(ride.gain.value, LEVEL.six)
  assert.ok(ride.outputs.length === 1 && (ride.outputs[0] as FakeGain).gain === g.aside.param)
  tick(s, frame())
  assert.equal(ride.gain.target, LEVEL.six, 'a quiet city is left as it is')
  ear[0].reduction = -20
  tick(s, frame())
  near(ride.gain.target, LEVEL.six / 10, 1e-9, 'twenty decibels less')
  // An engine whose reading is not a number leaves the level where it was.
  ;(ear[0] as unknown as { reduction: unknown }).reduction = { value: -40 }
  tick(s, frame())
  near(ride.gain.target, LEVEL.six / 10, 1e-9)
  assert.equal(s.status().state, 'running')
  // The volume and the switch are the same as on two.
  near(graphOf(s).master.param.value, volumeToGain(0.8) * 2, 1e-9)
  s.setVolume(0.5)
  near(graphOf(s).master.param.target, volumeToGain(0.5) * 2, 1e-9)
  s.setEnabled(false)
  assert.equal(graphOf(s).master.param.target, 0)
  s.setEnabled(true)
  near(graphOf(s).master.param.target, volumeToGain(0.5) * 2, 1e-9)
  s.dispose()
}))

test('level() reads what the output is given, and says nothing while nothing sounds', withFakes((doc) => {
  // Where the browser has no AnalyserNode there is no meter, and nothing else changes.
  const bare = new Soundscape()
  bare.unlock()
  assert.equal(bare.level(), null)
  assert.equal(bare.status().state, 'running')
  bare.dispose()

  FakeContext.meter = true
  const s = new Soundscape()
  assert.equal(s.level(), null, 'nothing before the first press')
  s.unlock()
  const ctx = ctxOf()
  const [meter] = ctx.of(FakeAnalyser)
  assert.equal(ctx.of(FakeAnalyser).length, 1)
  assert.equal(meter.fftSize, METER)
  assert.equal(meter.smoothingTimeConstant, 0)
  // It hears the limiter's output and runs on into the output through a gain of nothing.
  const limiter = ctx.of(FakeCompressor)[0]
  joins(limiter, [ctx.destination, meter])
  assert.equal(meter.outputs.length, 1)
  const unheard = meter.outputs[0] as FakeGain
  assert.ok(unheard instanceof FakeGain)
  assert.equal(unheard.gain.value, 0)
  joins(unheard, [ctx.destination])
  assert.deepEqual(s.level(), { rms: -120, peak: -120 }, 'running and silent is a reading too')
  meter.heard = new Float32Array(METER).fill(0.1)
  near(s.level()!.rms, -20, 1e-4)
  near(s.level()!.peak, -20, 1e-4)
  // Switched off, hidden or disposed there is nothing to read.
  s.setEnabled(false)
  assert.equal(s.level(), null)
  s.setEnabled(true)
  near(s.level()!.rms, -20, 1e-4)
  doc.hidden = true
  doc.dispatchEvent(new Event('visibilitychange'))
  assert.equal(s.level(), null, 'a sleeping context gives nothing to hear')
  doc.hidden = false
  doc.dispatchEvent(new Event('visibilitychange'))
  near(s.level()!.rms, -20, 1e-4)
  s.dispose()
  assert.equal(s.level(), null)
}))

test('six speakers are metered at the way out to all six', withFakes(() => {
  FakeContext.six = 6
  FakeContext.delays = true
  FakeContext.meter = true
  const s = new Soundscape()
  s.unlock()
  const ctx = ctxOf()
  assert.equal(s.speakers, 6)
  const [meter] = ctx.of(FakeAnalyser)
  const exit = sixOf(s).exit
  assert.ok(exit.outputs.includes(meter) && exit.outputs.includes(ctx.destination))
  assert.equal(ctx.nodes.filter((n) => n.outputs.includes(meter)).length, 1)
  meter.heard = new Float32Array(METER).fill(-0.5)
  near(s.level()!.peak, -6.0206, 1e-3)
  s.dispose()
}))

test("probe() says what the sound is: its state, the output's own word, the voicing, the level, and why it stopped", withFakes(() => {
  FakeContext.meter = true
  const s = new Soundscape({ small: true })
  const before = s.probe()
  assert.equal(before.state, 'locked')
  assert.equal(before.context, '', 'no output before the first press')
  assert.equal(before.rate, 0)
  assert.equal(before.level, null)
  assert.equal(before.failure, '')
  s.unlock()
  const ctx = ctxOf()
  ctx.currentTime = 3.5
  const p = s.probe()
  assert.equal(p.state, 'running')
  assert.equal(p.context, 'running')
  assert.equal(p.rate, 48000)
  assert.equal(p.time, 3.5)
  assert.equal(p.enabled, true)
  near(p.volume, 0.8, 1e-9)
  assert.equal(p.small, true)
  assert.equal(p.speakers, 2)
  assert.deepEqual(p.level, { rms: -120, peak: -120 })
  // A browser that does not say its delays is not made to: -1, never NaN. Nor one that does not count its gaps.
  assert.equal(p.baseLatency, -1)
  assert.equal(p.outputLatency, -1)
  assert.equal(p.gaps, null)
  Object.assign(ctx, { playbackStats: { underrunEvents: 2, underrunDuration: 0.03, totalDuration: 3.5 } })
  assert.deepEqual(s.probe().gaps, { events: 2, seconds: 0.03, of: 3.5 })
  // An output the browser interrupted is not running, and the probe passes the browser's own word on.
  ctx.state = 'interrupted'
  assert.equal(s.probe().state, 'suspended')
  assert.equal(s.probe().context, 'interrupted')
  ctx.state = 'running'
  // A stack that throws is released, and now the reason is kept.
  tick(s, frame({ cars: [car(200, 210, 10)] }))
  const v = graphOf(s).voices.find((x) => x.car === 0)!
  v.freq.param.setTargetAtTime = v.freq.param.linearRampToValueAtTime = () => { throw new TypeError('something unforeseen') }
  tick(s, frame({ cars: [car(200, 211, 12)] }), 0.05)
  const after = s.probe()
  assert.equal(after.state, 'unsupported')
  assert.equal(after.failure, 'TypeError: something unforeseen')
  assert.equal(after.context, '', 'the output is gone')
  s.dispose()
}))

test("beep() plays the sound check's beep through the city's own way out, and nothing where nothing can sound", withFakes(() => {
  const s = new Soundscape()
  assert.equal(s.beep(), false, 'nothing before the first press')
  s.unlock()
  const ctx = ctxOf()
  const sources = ctx.of(FakeBufferSource).length
  ctx.currentTime = 2
  assert.equal(s.beep(), true)
  const src = ctx.of(FakeBufferSource)[sources]
  assert.equal(ctx.of(FakeBufferSource).length, sources + 1)
  assert.equal(src.buffer!.length, Math.round(BEEP.seconds * 48000))
  assert.equal(src.buffer!.sampleRate, 48000)
  let peak = 0
  for (const x of src.buffer!.data) peak = Math.max(peak, Math.abs(x))
  near(peak, BEEP.level, 0.02)
  near(src.started, 2.01, 1e-9)
  // Its own gain, in among what is said to the operator: the switch, the volume and the limiter apply, no more.
  const gain = src.outputs[0] as FakeGain
  assert.ok(gain instanceof FakeGain)
  near(gain.gain.value, BEEP.city, 1e-9)
  joins(gain, [nearOf(s)])
  src.onended!()
  joins(src, [])
  joins(gain, [])
  // Switched off or asleep there is no beep, and no source is made for one.
  s.setEnabled(false)
  assert.equal(s.beep(), false)
  s.setEnabled(true)
  ctx.state = 'suspended'
  assert.equal(s.beep(), false)
  assert.equal(ctx.of(FakeBufferSource).length, sources + 1)
  s.dispose()
  assert.equal(s.beep(), false)
}))

test('bandLevelOf reads the band a phone\'s loudspeaker plays: a voice-band tone whole, the lows and a steady offset as nothing', () => {
  const rate = 48_000
  const tone = (hz: number, amp: number, n = METER): Float32Array => Float32Array.from({ length: n }, (_, i) => amp * Math.sin((2 * Math.PI * hz * i) / rate + 0.3))
  assert.equal(BAND_LOW, 450)
  // Well inside the band a tone reads as levelOf reads it (within a fraction of a dB: the filters' slope is far below).
  for (const hz of [1_500, 3_000, 6_000]) {
    const x = tone(hz, 0.5)
    near(bandLevelOf(x, rate).rms, levelOf(x).rms, 0.15)
    near(bandLevelOf(x, rate).peak, levelOf(x).peak, 0.3)
  }
  // At the band's edge a Butterworth pair is 6 dB down; an octave and more under it, far down.
  near(bandLevelOf(tone(BAND_LOW, 0.5), rate).rms - levelOf(tone(BAND_LOW, 0.5)).rms, -6.02, 0.6)
  assert.ok(bandLevelOf(tone(200, 0.5), rate).rms - levelOf(tone(200, 0.5)).rms < -25, 'an octave and more under the band')
  assert.ok(bandLevelOf(tone(60, 0.5), rate).rms - levelOf(tone(60, 0.5)).rms < -60, 'the lowest rumble')
  // A loud low hum with a quiet tone on top: the meter's whole band is the hum's, the phone band the tone's.
  const mix = Float32Array.from(tone(80, 0.6), (v, i) => v + 0.05 * Math.sin((2 * Math.PI * 2_000 * i) / rate))
  assert.ok(levelOf(mix).rms > -8)
  near(bandLevelOf(mix, rate).rms, levelOf(tone(2_000, 0.05)).rms, 0.5)
  // The window's start is no step: a steady offset reads as nothing, and silence is silence.
  assert.deepEqual(bandLevelOf(new Float32Array(METER).fill(0.5), rate), { rms: -120, peak: -120 })
  assert.deepEqual(bandLevelOf(new Float32Array(METER), rate), { rms: -120, peak: -120 })
  assert.deepEqual(bandLevelOf([], rate), { rms: -120, peak: -120 })
  // A sample that is not a number counts as nothing; a rate or a band that makes no sense reads the whole band.
  const holed = tone(3_000, 0.5)
  holed[1000] = Number.NaN
  near(bandLevelOf(holed, rate).rms, levelOf(tone(3_000, 0.5)).rms, 0.2)
  for (const [r, lo] of [[0, 450], [Number.NaN, 450], [rate, 0], [rate, rate / 2], [rate, Number.NaN]] as const) {
    assert.deepEqual(bandLevelOf(tone(100, 0.5), r, lo), levelOf(tone(100, 0.5)))
  }
  // The band can be given.
  assert.ok(bandLevelOf(tone(700, 0.5), rate, 2_000).rms < bandLevelOf(tone(700, 0.5), rate).rms - 20)
})

test('bandLevel() reads the same meter in the phone band, says nothing when level() says nothing, and touches no node', withFakes(() => {
  FakeContext.meter = true
  const s = new Soundscape()
  assert.equal(s.bandLevel(), null, 'nothing before the first press')
  s.unlock()
  const ctx = ctxOf()
  const [meter] = ctx.of(FakeAnalyser)
  const nodes = ctx.nodes.length
  const wiring = ctx.nodes.map((n) => n.outputs.length)
  const rate = ctx.sampleRate
  // A low hum and a quiet chirp of the city: level() hears the hum, bandLevel() the chirp.
  meter.heard = Float32Array.from({ length: METER }, (_, i) => 0.5 * Math.sin((2 * Math.PI * 70 * i) / rate) + 0.05 * Math.sin((2 * Math.PI * 2_500 * i) / rate))
  assert.ok(s.level()!.rms > -10)
  near(s.bandLevel()!.rms, bandLevelOf(meter.heard, rate).rms, 1e-9)
  near(s.bandLevel()!.rms, -29.03, 0.3)
  assert.ok(s.bandLevel(5_000)!.rms < s.bandLevel()!.rms - 10, 'its band can be given')
  assert.equal(ctx.nodes.length, nodes, 'no node made')
  assert.deepEqual(ctx.nodes.map((n) => n.outputs.length), wiring, 'no connection made')
  s.setEnabled(false)
  assert.equal(s.bandLevel(), null)
  s.setEnabled(true)
  assert.ok(s.bandLevel() !== null)
  s.dispose()
  assert.equal(s.bandLevel(), null)
  // Where the browser has no AnalyserNode there is nothing to read.
  FakeContext.meter = false
  const bare = new Soundscape()
  bare.unlock()
  assert.equal(bare.bandLevel(), null)
  bare.dispose()
}))

test('latency: the context\'s base and output latency as the browser reports them, 0 for what it does not report', withFakes(() => {
  const s = new Soundscape()
  assert.equal(s.latency, 0, 'no context before the first press')
  s.unlock()
  const ctx = ctxOf() as unknown as { baseLatency?: unknown; outputLatency?: unknown }
  assert.equal(s.latency, 0, 'a browser that reports neither')
  ctx.baseLatency = 0.01
  near(s.latency, 0.01, 1e-12)
  ctx.outputLatency = 0.15
  near(s.latency, 0.16, 1e-12, 'read when asked: an output that changes changes it')
  for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, -0.2, '0.1', null]) {
    ctx.outputLatency = bad
    near(s.latency, 0.01, 1e-12, `outputLatency ${String(bad)} counts as none`)
  }
  Object.defineProperty(ctx, 'outputLatency', { configurable: true, get() { throw new Error('InvalidStateError') } })
  assert.equal(s.latency, 0, 'a getter that throws is no answer')
  s.dispose()
}))
