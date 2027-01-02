// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It proves that the sky sounds as it is said to and is heard as a sky would be. Every kind's
 * stretch is there whole: no sample that is no number, as loud as the others, the same every time, no click where it
 * comes round, a horn that begins and ends in silence; and each lies in the bands its real thing was measured in. And
 * the ears (Overhead): the nearest of each kind and no more than there is room for, no swapping between two that are
 * alike, a plane where it was when its sound left it, a train all along itself, a song in the wheels only where the line
 * bends, one blast of the horn as a ferry casts off and heard as late as it is far, birds by day and in
 * the trees; dear questions about the buildings asked of one thing at a time; a realm that hands over nonsense costs it
 * nothing. Last, the real city and its whole timetable, from the corner everybody starts at.
 * What breaks if it is removed? A train could sing on the straight, or the sky flicker from one drone to the next, and
 * only somebody listening in the right street at the right minute would know.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import { DOME } from './dome.ts'
import { TRACK_KINDS, TRACK_POSE } from './simProtocol.ts'
import { FLIGHT, lineCentre, Overhead, renderSky, SKY, SKY_KINDS, SKY_MOST, skyLength, skyParts, type SkyKind, type SkySample } from './skySound.ts'

registerHooks({
  resolve: (s, c, next) => next(s, c),
  load: (url, c, next) => (url.includes('.wgsl') ? { format: 'module', source: 'export default ""', shortCircuit: true } : next(url, c)),
})
const { CITY_CENTER, generateCity, streetFurniture } = await import('../01_Initialize_World/city.ts')
const { buildTrackNetwork } = await import('../06_Make_Decisions/tracks.ts')
const { TrackFleet } = await import('./trackFleet.ts')

const RATE = 24000
const BAD = [Number.NaN, Infinity, -Infinity]
const near = (a: number, b: number, tol: number, msg?: string) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ''} ${a} ≉ ${b} (±${tol})`)
const stretches = new Map<SkyKind, Float32Array>(SKY_KINDS.map((k) => [k, renderSky(k, RATE)]))
const stretch = (k: SkyKind) => stretches.get(k)!

/** A sound's power by frequency, `N` / 2 bins of rate / N Hz: Hann windows, half over each other, added up. */
function spectrum(x: Float32Array, N = 4096): Float64Array {
  const out = new Float64Array(N / 2)
  for (let at = 0; at + N <= x.length; at += N / 2) {
    const re = new Float64Array(N), im = new Float64Array(N)
    for (let i = 0; i < N; i++) re[i] = x[at + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N))
    for (let i = 1, j = 0; i < N; i++) {
      let bit = N >> 1
      for (; j & bit; bit >>= 1) j ^= bit
      j ^= bit
      if (i < j) { const a = re[i]; re[i] = re[j]; re[j] = a }
    }
    for (let size = 2; size <= N; size *= 2) for (let k = 0; k < size / 2; k++) {
      const c = Math.cos((2 * Math.PI * k) / size), s = -Math.sin((2 * Math.PI * k) / size)
      for (let a = k; a < N; a += size) {
        const b = a + size / 2, r = re[b] * c - im[b] * s, m = re[b] * s + im[b] * c
        re[b] = re[a] - r; im[b] = im[a] - m; re[a] += r; im[a] += m
      }
    }
    for (let k = 0; k < N / 2; k++) out[k] += re[k] * re[k] + im[k] * im[k]
  }
  return out
}
/** The share of a sound's power between two frequencies, and where its strongest third of an octave lies. */
const share = (p: Float64Array, from: number, to: number) => {
  let all = 0, part = 0
  for (let k = 1; k < p.length; k++) { const f = (k * RATE) / (2 * p.length); all += p[k]; if (f >= from && f < to) part += p[k] }
  return part / all
}
const strongest = (p: Float64Array) => {
  let best = 0, at = 0
  for (let f = 50; f < RATE / 2.3; f *= 2 ** (1 / 6)) { const s = share(p, f * 2 ** (-1 / 6), f * 2 ** (1 / 6)); if (s > best) { best = s; at = f } }
  return at
}

test('every stretch is whole: numbers all through, as loud as the others, the same every time, no click where it comes round', () => {
  for (const k of SKY_KINDS) {
    const x = stretch(k), n = x.length
    assert.equal(n, Math.round(SKY[k].seconds * RATE), k)
    let power = 0, sounding = 0, peak = 0, step = 0
    for (let i = 0; i < n; i++) {
      assert.ok(Number.isFinite(x[i]), `${k} at ${i}`)
      if (x[i] ** 2 > 1e-6) { power += x[i] ** 2; sounding++ }
      peak = Math.max(peak, Math.abs(x[i]))
      if (i > 0) step = Math.max(step, Math.abs(x[i] - x[i - 1]))
    }
    near(power / sounding, 1, 0.02, `${k}: its power`)
    assert.ok(peak < 7, `${k} peaks at ${peak.toFixed(1)}: a limiter's business from there`)
    if (SKY[k].loops) assert.ok(Math.abs(x[0] - x[n - 1]) <= step, `${k} comes round without a click`)
    else { assert.ok(Math.abs(x[0]) < 1e-3 && Math.abs(x[n - 1]) < 1e-3, `${k} begins and ends in silence`) }
    assert.deepEqual(renderSky(k, RATE), x, `${k} is the same every time`)
  }
})

test('a stretch can be worked out a little at a time, by whoever has a picture to draw in between', () => {
  for (const k of SKY_KINDS) {
    const out = new Float32Array(skyLength(k, 12000))
    let steps = 0
    for (const parts = skyParts(k, out, 12000, 256); !parts.next().done;) steps++
    assert.deepEqual(out, renderSky(k, 12000), k)
    assert.ok(steps >= out.length / 256, `${k}: ${steps} steps`)
  }
  for (const rate of [0, -1, ...BAD]) assert.equal(renderSky('train', rate).length, 0)
})

test('each sounds where its real thing was measured', () => {
  const p = new Map(SKY_KINDS.map((k) => [k, spectrum(stretch(k))]))
  const of = (k: SkyKind, from: number, to: number) => share(p.get(k)!, from, to)
  // Rolling noise peaks near 630 Hz over the bridge's 100 to 315; the wheels come in above 2 kHz, far below both.
  assert.ok(strongest(p.get('train')!) > 300 && strongest(p.get('train')!) < 1000, 'the rail is loudest')
  assert.ok(of('train', 80, 1000) > 0.75 && of('train', 1900, 5000) > 0.01 && of('train', 1900, 5000) < 0.1)
  assert.ok(of('squeal', 1000, 5000) > 0.95)
  // Blades at 175 and 225 Hz, their harmonics to 1 kHz the strongest part of them, under a rush of air.
  assert.ok(of('drone', 160, 1100) > 0.3 && of('drone', 0, 150) < 0.02)
  assert.ok(of('vtol', 0, 500) > 0.5 && strongest(p.get('vtol')!) < 500)
  assert.ok(strongest(p.get('plane')!) > 90 && strongest(p.get('plane')!) < 420)
  assert.ok(of('ferry', 20, 700) > 0.7)
  assert.ok(of('horn', 0, 250) < 0.01 && of('horn', 250, 700) > 0.35, "its lowest note is a small ship's")
  for (const k of ['song', 'chirp'] as const) assert.ok(of(k, 2500, 6500) > 0.9, `${k}: where height is heard`)
})

// ---------------------------------------------------------------------------------------------- the ears

/** A realm's stream of craft: what each entry says, in TRACK_POSE's order. */
const stream = (...craft: { kind: (typeof TRACK_KINDS)[number]; x?: number; y?: number; z?: number; heading?: number; speed?: number }[]): Float32Array => {
  const out = new Float32Array(craft.length * TRACK_POSE.stride)
  craft.forEach((c, i) => {
    const o = i * TRACK_POSE.stride
    out[o + TRACK_POSE.x] = c.x ?? 0; out[o + TRACK_POSE.y] = c.y ?? 0; out[o + TRACK_POSE.z] = c.z ?? 0
    out[o + TRACK_POSE.heading] = c.heading ?? 0; out[o + TRACK_POSE.kind] = TRACK_KINDS.indexOf(c.kind); out[o + TRACK_POSE.speed] = c.speed ?? 0
  })
  return out
}
const heard = (list: readonly SkySample[]) => list.filter((s) => s.kind >= 0)
const names = (list: readonly SkySample[]) => heard(list).map((s) => SKY_KINDS[s.kind])

test('the nearest of each kind, as many as there is room for, the loudest first; a car is not in the sky', () => {
  const ears = new Overhead()
  const craft = stream(
    { kind: 'car', x: 2 }, { kind: 'drone', x: 60, y: 40 }, { kind: 'drone', x: 20, y: 40 }, { kind: 'drone', x: 90, y: 40 }, { kind: 'drone', x: 5, y: 40 },
    { kind: 'plane', y: 400, z: 300 }, { kind: 'train', x: 12, y: 9, speed: 12 }, { kind: 'train', x: 90, y: 9, speed: 12 },
  )
  const list = heard(ears.read(craft, 0, 0, 1.7, 0, 0))
  assert.deepEqual([...names(list)].sort(), ['drone', 'drone', 'plane', 'train'])
  assert.deepEqual(list.filter((s) => SKY_KINDS[s.kind] === 'drone').map((s) => s.id).sort(), [2, 4])
  assert.equal(list[0].id, 6)
  for (let i = 1; i < list.length; i++) assert.ok(list[i].score <= list[i - 1].score)
  assert.equal(ears.heard.length, SKY_MOST)
  for (const s of ears.heard.slice(list.length)) assert.ok(s.kind === -1 && s.id === -1 && s.score === 0, 'the rest is empty')
  // Out of earshot is out of it, and an empty sky is empty.
  assert.deepEqual(names(ears.read(stream({ kind: 'drone', x: SKY.drone.reach + 60, y: 40 }), 1, 0, 1.7, 0, 0)), [])
  assert.deepEqual(names(ears.read(null, 2, 0, 1.7, 0, 0)), [])
})

test('two that are alike do not take turns: whoever is heard gives way only to something a good deal louder', () => {
  const ears = new Overhead(), at = (a: number, b: number, t: number) => heard(ears.read(stream({ kind: 'plane', x: a, y: 400 }, { kind: 'plane', x: b, y: 400 }), t, 0, 0, 0, 0))[0].id
  assert.equal(at(300, 320, 0), 0)
  for (let t = 1; t < 20; t++) assert.equal(at(300 + (t % 2) * 40, 320, t), 0, 'a little louder is not enough')
  assert.equal(at(1000, 100, 21), 1, 'a good deal is')
  assert.equal(at(300, 320, 22), 1, 'and then it is the other that stays')
})

test('a thing is heard where it was when the sound left it, going the way it went', () => {
  const plane = heard(new Overhead().read(stream({ kind: 'plane', x: 0, y: 400, z: 100, heading: Math.PI / 2, speed: 60 }), 0, 0, 0, 0, 0))[0]
  const late = Math.hypot(400, 100) / DOME.sound
  near(plane.x, -60 * late, 0.5)
  near(plane.z, 100, 1e-3)
  near(plane.vx, 60, 1e-4)
  near(plane.vz, 0, 1e-4)
  assert.ok(Math.abs(plane.rate - 1) <= 0.0701, 'each has fans of its own')
  // Two of a kind never sound the same note.
  const two = heard(new Overhead().read(stream({ kind: 'drone', x: 9, y: 40 }, { kind: 'drone', x: 30, y: 40 }), 0, 0, 0, 0, 0))
  assert.notEqual(two[0].rate, two[1].rate)
})

test('a long thing is heard all along itself near by and as a point far off, and never jumps in between', () => {
  const half = FLIGHT.halfTrain
  /** The same worked out the long way: a thousand short pieces, each weighed by the square of its nearness. */
  const pieces = (a: number, beside: number) => {
    let sum = 0, all = 0
    for (let i = 0; i < 1000; i++) { const s = -half + ((i + 0.5) * half) / 500, w = 1 / (beside * beside + (s - a) ** 2); sum += s * w; all += w }
    return sum / all
  }
  for (const beside of [2, 9, 40, 200]) {
    let last = lineCentre(-400, beside, half)
    for (let a = -400; a <= 400; a += 0.5) {
      const c = lineCentre(a, beside, half)
      assert.ok(Math.abs(c) <= half && Math.abs(c - last) < 0.55, `${a} m along, ${beside} beside: from ${last} to ${c}`)
      near(c, -lineCentre(-a, beside, half), 1e-6, 'the same from either end')
      if (a % 20 === 0) near(c, pieces(a, beside), 0.05, `${a} m along, ${beside} beside`)
      last = c
    }
  }
  assert.ok(Math.abs(lineCentre(30, 200, half)) < 0.1, 'a train 200 m off is a point')
  assert.ok(lineCentre(8, 2, half) > 6, 'the end of one at arm\'s length is where one hears it')
  for (const v of BAD) assert.ok(Number.isFinite(lineCentre(v, 9, half)) && Number.isFinite(lineCentre(3, v, half)))
})

test('a train is heard where it is nearest, rises with its speed, and is still in a station', () => {
  const ears = new Overhead(), train = (z: number, speed: number, t: number) => heard(ears.read(stream({ kind: 'train', x: 8, y: 9, z, heading: 0, speed }), t, 0, 1.7, 0, 0)).find((s) => SKY_KINDS[s.kind] === 'train')
  near(train(0, 0.01, 0)!.z, 0, 0.01, 'abreast of its middle')
  assert.ok(train(8, 0.01, 0.5)!.z < 6 && train(8, 0.01, 0.5)!.z > 0, 'its middle has gone by, its end has not')
  near(train(-40, 0.01, 1)!.z, -40 + lineCentre(40, Math.hypot(8, 7.3), FLIGHT.halfTrain), 0.05)
  // The list is the same one every time, filled anew: whoever compares two readings keeps a copy.
  const fast = { ...train(0, FLIGHT.rail, 3)! }, slow = { ...train(0, FLIGHT.rail / 4, 4)! }
  near(fast.power, 1, 1e-6); near(fast.rate, 1, 1e-6)
  near(20 * Math.log10(fast.power / slow.power), 30 * Math.log10(4), 0.01, 'thirty times the logarithm of the speed')
  near(slow.rate, 0.25, 1e-6)
  assert.equal(train(0, 0, 5), undefined)
})

test('the wheels sing where the line bends, not on the straight and not at a walking pace', () => {
  const curve = (radius: number, speed: number) => {
    const ears = new Overhead(), list: string[] = []
    for (let i = 0; i < 20; i++) {
      const t = i * 0.05
      list.push(...names(ears.read(stream({ kind: 'train', x: 20, y: 9, heading: (speed * t) / radius, speed }), t, 0, 1.7, 0, 0)).filter((k) => k === 'squeal'))
    }
    return list.length
  }
  assert.ok(curve(15, 12) >= 18, "the loop's own corners")
  assert.ok(curve(-15, 12) >= 18, 'to the left as to the right')
  assert.equal(curve(200, 12), 0)
  assert.equal(curve(15, 2), 0)
  // Through the turn of the compass, where a heading jumps by a whole circle, it goes on singing and does not shriek.
  const ears = new Overhead()
  let sang = 0
  for (let i = 0; i < 20; i++) {
    const a = Math.PI - 0.3 + i * 0.04
    const s = heard(ears.read(stream({ kind: 'train', x: 20, y: 9, heading: a > Math.PI ? a - 2 * Math.PI : a, speed: 12 }), i * 0.05, 0, 1.7, 0, 0)).find((v) => SKY_KINDS[v.kind] === 'squeal')
    if (s) { sang++; assert.ok(s.power <= 1) }
  }
  assert.ok(sang >= 18)
})

test('an air taxi idles on its pad, labours going up and settles in cruise', () => {
  const ears = new Overhead()
  const at = (y: number, speed: number, t: number) => heard(ears.read(stream({ kind: 'vtol', x: 30, y, speed }), t, 0, 1.7, 0, 0))[0]
  const pad = { ...at(40, 0, 0) }
  const pads = { ...at(40, 0, 0.05) }
  near(pads.power, FLIGHT.vtol.pad[1], 1e-6); near(pad.rate, FLIGHT.vtol.pad[0], 1e-6)
  const climb = { ...at(40.2, 0, 0.1) }
  near(climb.power, FLIGHT.vtol.climb[1], 1e-3); near(climb.vy, 4, 0.01)
  const cruise = { ...at(40.2, 20, 0.15) }
  near(cruise.power, FLIGHT.vtol.cruise[1], 1e-6); near(cruise.rate, FLIGHT.vtol.cruise[0], 1e-6)
  assert.ok(climb.power > cruise.power && cruise.power > pad.power && climb.rate > cruise.rate && cruise.rate > pad.rate)
})

test('a ferry blows its horn once, as it casts off, and is heard to as late as it is far', () => {
  const ears = new Overhead(), far = 343, blown: number[] = []
  let last = -1
  for (let i = 0; i < 400; i++) {
    const t = i * 0.05, speed = t < 2 ? 0 : Math.min(6, (t - 2) * 0.5)
    const horn = heard(ears.read(stream({ kind: 'ferry', x: far, y: 0, speed }), t, 0, 7, 0, 0)).find((s) => SKY_KINDS[s.kind] === 'horn')
    if (!horn) continue
    blown.push(t)
    assert.ok(horn.since > last && horn.since < SKY.horn.seconds, 'it goes on from where it was')
    last = horn.since
  }
  // Away from the berth at two and a bit, over the water in a second, and silent when it has been blown out.
  assert.ok(blown[0] > 3 && blown[0] < 3.4, `first heard at ${blown[0]}`)
  near(blown.at(-1)! - blown[0], SKY.horn.seconds, 0.15, 'one blast')
  near(blown.length, SKY.horn.seconds / 0.05, 3)
  // Someone who comes along while it is under way hears an engine and no horn.
  const late = new Overhead()
  for (let t = 0; t < 3; t += 0.05) assert.ok(!names(late.read(stream({ kind: 'ferry', x: 100, speed: 6 }), t, 0, 7, 0, 0)).includes('horn'))
})

test('birds sing by day, in trees near by, each for a while', () => {
  const trees = Array.from({ length: 400 }, (_, i): [number, number, number] => [(i % 20) * 9, Math.floor(i / 20) * 9, 1])
  const ears = new Overhead(trees), mid = 85
  const birds = new Set<number>(), kinds = new Set<string>()
  let stayed = 0, last = -1, sung = 0
  for (let t = 0; t < 300; t += 0.5) {
    const list = heard(ears.read(null, t, mid, 1.7, mid, 1))
    for (const s of list) {
      kinds.add(SKY_KINDS[s.kind]); birds.add(s.id)
      near(s.y, FLIGHT.bird.up, 1e-6)
      assert.ok(Math.hypot(s.x - mid, s.z - mid) <= SKY.song.reach && s.since >= 0 && s.since <= FLIGHT.bird.stay)
      assert.ok(trees.some(([x, z]) => x === s.x && z === s.z), 'in a tree')
    }
    if (list.length > 0) { sung++; if (list[0].id === last) stayed++; last = list[0].id }
  }
  assert.deepEqual([...kinds].sort(), ['chirp', 'song'])
  assert.ok(birds.size > 8, `${birds.size} birds in five minutes`)
  assert.ok(stayed / sung > 0.85, 'no hopping about')
  assert.equal(heard(ears.read(null, 300, mid, 1.7, mid, 0)).length, 0, 'none at night')
  assert.equal(heard(ears.read(null, 300, 5000, 1.7, 5000, 1)).length, 0, 'none where no tree is')
  // At first light only a few of them are awake.
  const count = (light: number) => { let n = 0; for (let t = 0; t < 600; t += 13) n += heard(new Overhead(trees.slice(180, 200)).read(null, t, mid, 1.7, mid, light)).length; return n }
  assert.ok(count(0.3) < count(1) && count(0.3) > 0, `${count(0.3)} at dawn, ${count(1)} by day`)
})

test('how far behind the buildings: asked at once of something new, of one of the others each time, never of a bird', () => {
  const trees: [number, number, number][] = Array.from({ length: 60 }, (_, i) => [(i % 8) * 4, Math.floor(i / 8) * 4, 1])
  const ears = new Overhead(trees), craft = stream({ kind: 'drone', x: 20, y: 40 }, { kind: 'drone', x: 5, y: 40 }, { kind: 'plane', y: 400 }, { kind: 'train', x: 12, y: 9, speed: 12 })
  let asked = 0, dark = 0.5
  const shadow = () => { asked++; return dark }
  const first = heard(ears.read(craft, 0, 0, 1.7, 0, 1, shadow))
  const birds = first.filter((s) => SKY[SKY_KINDS[s.kind]].shade === 0).length
  assert.ok(birds > 0)
  assert.equal(asked, 4)
  for (const s of first) near(s.shade, 0.5 * SKY[SKY_KINDS[s.kind]].shade, 1e-9, SKY_KINDS[s.kind])
  dark = 1
  for (let i = 1; i <= first.length; i++) { asked = 0; ears.read(craft, i * 1e-3, 0, 1.7, 0, 1, shadow); assert.ok(asked <= 1, `${asked} at once`) }
  for (const s of heard(ears.heard)) near(s.shade, SKY[SKY_KINDS[s.kind]].shade, 1e-9, 'and in the end all of them know')
  // An answer that is none counts for the open.
  const other = new Overhead()
  for (const s of heard(other.read(craft, 0, 0, 1.7, 0, 0, () => Number.NaN))) assert.equal(s.shade, 0)
})

test('nonsense costs it nothing: a stream of no numbers, ears that are nowhere, a clock that runs back, another realm', () => {
  const ears = new Overhead([[Number.NaN, 3, 1], [4, 4, 1]])
  for (const v of BAD) {
    for (let k = 0; k < TRACK_POSE.stride; k++) {
      const craft = stream({ kind: 'train', x: 12, y: 9, speed: 12 }, { kind: 'vtol', x: 9, y: 80, speed: 9 }, { kind: 'ferry', x: 50, speed: 1 })
      craft[k] = v; craft[k + TRACK_POSE.stride] = v; craft[k + 2 * TRACK_POSE.stride] = v
      for (const t of [1, 1.05, 1.1]) for (const s of heard(ears.read(craft, t, 0, 1.7, 0, 1))) {
        for (const n of [s.x, s.y, s.z, s.power, s.rate, s.since, s.score, s.shade]) assert.ok(Number.isFinite(n), `${v} in field ${k}: ${SKY_KINDS[s.kind]} ${JSON.stringify(s)}`)
      }
    }
    const good = stream({ kind: 'train', x: 12, y: 9, speed: 12 })
    assert.equal(heard(ears.read(good, v, 0, 1.7, 0, 1)).length, 0)
    assert.equal(heard(ears.read(good, 2, v, 1.7, 0, 1)).length, 0)
    ears.read(good, 2, 0, 1.7, 0, v)
    assert.deepEqual(names(ears.read(good, 2, 0, 1.7, 0, 0)), ['train'], 'and the next good word is taken as if nothing had been')
  }
  // Back an hour, then a realm with more craft in it: nobody has climbed or turned meanwhile.
  assert.deepEqual(names(ears.read(stream({ kind: 'vtol', x: 9, y: 80 }), -3600, 0, 1.7, 0, 0)), ['vtol'])
  const more = heard(ears.read(stream({ kind: 'vtol', x: 9, y: 20 }, { kind: 'train', x: 9, y: 9, heading: 2, speed: 12 }), -3599.95, 0, 1.7, 0, 0))
  assert.deepEqual(names(more).sort(), ['train', 'vtol'])
  near(more.find((s) => SKY_KINDS[s.kind] === 'vtol')!.vy, 0, 1e-9)
})

test('the real city, ten minutes of its timetable: the sky over the first corner is never empty, a train comes by the loop, and nothing leaps about', () => {
  const seed = 1337, fleet = new TrackFleet(buildTrackNetwork(seed, generateCity(seed))), craft = new Float32Array(fleet.length)
  const trees = streetFurniture(seed).trees, corner = new Overhead(trees), loop = new Overhead(trees)
  assert.ok(trees.length > 0)
  const kinds = new Set<string>(), was = new Map<number, SkySample>()
  let nearest = Infinity, frames = 0, changed = 0
  for (let t = 0; t < 600; t += 0.1) {
    fleet.writePoses(t, craft)
    const up = heard(corner.read(craft, t, CITY_CENTER + 4.6, 1.7, CITY_CENTER + 12, 1))
    assert.ok(up.length > 0, `silence at ${t.toFixed(1)}`)
    const now = new Map<number, SkySample>()
    for (const s of [...up, ...heard(loop.read(craft, t, 165, 1.7, 330, 1))]) kinds.add(SKY_KINDS[s.kind])
    for (const s of up) {
      assert.ok(Number.isFinite(s.x + s.y + s.z + s.vx + s.vy + s.vz + s.power + s.rate + s.score))
      const before = was.get(s.id)
      // Between two readings a thing has moved as far as it goes, and hardly further: what is heard of it glides.
      const most = 0.1 * (1.4 * Math.max(Math.hypot(s.vx, s.vy, s.vz), before ? Math.hypot(before.vx, before.vy, before.vz) : 0) + 8) + 0.3
      if (before) assert.ok(Math.hypot(s.x - before.x, s.y - before.y, s.z - before.z) < most, `${SKY_KINDS[s.kind]} leapt at ${t.toFixed(1)}`)
      else changed++
      now.set(s.id, { ...s })
    }
    was.clear()
    for (const [id, s] of now) was.set(id, s)
    for (const s of heard(loop.heard)) if (SKY_KINDS[s.kind] === 'train') nearest = Math.min(nearest, Math.hypot(s.x - 165, s.y - 1.7, s.z - 330))
    frames++
  }
  assert.ok(nearest < 12, `a train at ${nearest.toFixed(0)} m`)
  for (const k of ['train', 'squeal', 'drone', 'vtol', 'plane', 'song', 'chirp']) assert.ok(kinds.has(k), k)
  assert.ok(changed / (frames / 10) < 1.5, `${changed} comings in ${frames / 10} s`)
})

// ---------------------------------------------------------------------------------------------------
// Wiring (engine.ts is not Node-testable: its text is pinned)

test('wiring: every head hears its own sky, from the newest state, behind the same buildings a car would be, before its frame goes to the soundscape', () => {
  const engine = readFileSync(new URL('./engine.ts', import.meta.url), 'utf8')
  const part = (from: string, to: string): string => engine.slice(engine.indexOf(from), engine.indexOf(to, engine.indexOf(from) + from.length))
  assert.match(engine, /overhead: new Overhead\(this\.world\.furniture\.trees\)/, 'one a player, each with the birds of this city\'s trees')
  const listen = part('  private listen(', '  private listenFor('), each = part('  private listenFor(', '  private bounced('), sky = part('  private skyOver(', '  private wallsTo(')
  for (const [text, call, update] of [
    [listen, 'this.skyOver(f, cam, st, this.views[0].overhead)', 'this.audio.update(f)'], [each, 'this.skyOver(f, cam, st, v.overhead)', 'v.audio.update(f)'],
  ]) assert.ok(text.includes(call) && text.indexOf('this.soundFrame(f, cam') < text.indexOf(call) && text.indexOf(call) < text.indexOf(update), call)
  assert.match(sky, /f\.sky = overhead\.read\(st\.craft \?\? null, st\.simTime, x, y, z, f\.daylight, \(sx, sy, sz\) => shadowOf\(this\.shadows, x, y, z, sx, sy, sz\)\)/)
  const frame = part('  private soundFrame(', '  private listen(')
  assert.match(frame, /f\.daylight = /, 'the birds know the hour')
  assert.match(frame, /f\.turn = this\.rig\.headset && cam === this\.world\.camera \? cam\.quaternion\.toArray\(\) : undefined/, 'a head tilted in a headset is heard so')
})
