// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? Rain mode's particles are placed by a vertex shader no test under Node can run, so the
 * rules they must keep are held on the processor's copy of the same arithmetic (rainField.ts rainGlyphAt), and the
 * shader's source is held to that copy: the same constants, the same hash, the same branches in the same order. What
 * is pinned: a budget for every tier (a small one draws less of everything), the clock's wrap, the hash's bits, a
 * stream standing still in the world however the eye moves, a glyph standing still in its cell while the head falls
 * past it, nothing drawn where it could pop (the field's edge, the window's ends, the eye's own space, a room kept
 * dry), and a splash that leaves the street and comes back to it.
 * What breaks if it is removed? A particle that slid with the camera, popped at the field's edge or fell through a
 * room would only show in the browser, and the shader could drift from the numbers every tier's budget is sized by.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { LITE, PEAK, TIERS } from '../05_Observe_Environment/governor.ts'
import { NO_SHELTER, RAIN, rainBudget, rainClock, rainGlyphAt, rainHash, rainHead, rainStreamAt, rainUnit, rainWindowLow, type RainGlyph } from './rainField.ts'

const WGSL = readFileSync(new URL('./rainParticles.wgsl', import.meta.url), 'utf8')
const uncomment = (s: string) => s.replace(/\/\/.*$/gm, '')
const CODE = uncomment(WGSL)

/** Every instance of a budget for an eye at a clock. */
const all = (eye: { x: number; y: number; z: number }, clock: number, streams: number, shelter = NO_SHELTER): RainGlyph[] => {
  const b = rainBudget(streams)
  return Array.from({ length: b.instances }, (_, i) => rainGlyphAt(i, eye, clock, b, shelter))
}
const drawn = (g: RainGlyph): boolean => g.size > 0 && g.fade > 0
const STREET = { x: 37.3, y: 1.7, z: -212.9 }

// ---------------------------------------------------------------- the budget

test('rainBudget: every tier draws more than the one below it, on a field no smaller, with trails no shorter', () => {
  const tiers = [LITE, ...TIERS, PEAK]
  const budgets = tiers.map((k) => rainBudget(k.rainStreams))
  for (let i = 1; i < budgets.length; i++) {
    const lo = budgets[i - 1], hi = budgets[i]
    assert.ok(hi.streams > lo.streams && hi.instances > lo.instances, `${tiers[i].label} draws more than ${tiers[i - 1].label}`)
    assert.ok(hi.side >= lo.side && hi.trail >= lo.trail && hi.splash >= lo.splash, `${tiers[i].label} gives up nothing ${tiers[i - 1].label} has`)
  }
  assert.deepEqual(budgets[0], { streams: 256, trail: 8, splash: 0, side: 28, instances: 2048 }, 'Lite: two thousand quads, no splashes, 14 m round the eye')
  assert.deepEqual(budgets.at(-1), { streams: 12288, trail: 16, splash: 3, side: 128, instances: 233472 }, 'Peak: the widest field, at twice Ultra\'s density')
  for (const b of budgets) {
    assert.equal(b.instances, b.streams * (b.trail + b.splash))
    assert.ok(b.side >= RAIN.sideMin && b.side <= RAIN.sideMax && Number.isInteger(b.side))
    // A trail fits inside a period with room for the window: its foot's fade, its top's and something between.
    assert.ok(b.trail * RAIN.cell + RAIN.fadeLow + RAIN.fadeHigh < RAIN.period * RAIN.cell / 2)
    // Every index is a whole number an f32 holds, as the shader's budget uniform carries them.
    assert.ok(b.instances < 2 ** 24)
  }
})

test('rainBudget: nothing for no streams or a count that is not a number; a fraction is rounded down', () => {
  const none = { streams: 0, trail: 0, splash: 0, side: 0, instances: 0 }
  for (const n of [0, -5, Number.NaN, Infinity, -Infinity]) assert.deepEqual(rainBudget(n), none)
  assert.deepEqual(rainBudget(300.9), rainBudget(300))
  assert.equal(rainBudget(1).side, RAIN.sideMin, 'the smallest field is still a field')
})

// ---------------------------------------------------------------- the clock and the hash

test('rainClock: the time wrapped to one period, exact however long the page has run; 0 for a time that is not a number', () => {
  assert.equal(rainClock(0), 0)
  assert.equal(rainClock(12.5), 12.5)
  assert.equal(rainClock(RAIN.period), 0)
  assert.equal(rainClock(RAIN.period * 1000 + 3.25), 3.25)
  assert.equal(rainClock(-1), RAIN.period - 1)
  for (const t of [Number.NaN, Infinity, -Infinity]) assert.equal(rainClock(t), 0)
  // A week in: the wrapped clock still resolves a thousandth of a cell at the fastest fall (an f32 holds 96 to 8e-6).
  const week = rainClock(7 * 86400 + 0.001) - rainClock(7 * 86400)
  assert.ok(Math.abs(week - 0.001) < 1e-9)
})

test('rainHash: the PCG output function on 32 bits, and rainUnit its top 24 bits in [0, 1)', () => {
  // Pinned: the shader computes these same bits (u32 arithmetic wraps as Math.imul and >>> do).
  assert.deepEqual([0, 1, 2, 12345, 0xffffffff].map(rainHash), [129708002, 2831084092, 2055130248, 4099845390, 3861530882])
  for (const n of [0, 7, 1 << 20, 0xfffffff0]) {
    const u = rainUnit(n)
    assert.ok(u >= 0 && u < 1)
    assert.equal(u * 16777216, Math.floor(u * 16777216), '24 bits: exact in f32')
    assert.equal(Math.fround(u), u)
  }
  // Spread: a thousand consecutive keys fill the unit interval evenly enough to place streams by.
  const us = Array.from({ length: 1000 }, (_, i) => rainUnit(i))
  const mean = us.reduce((a, b) => a + b, 0) / us.length
  assert.ok(Math.abs(mean - 0.5) < 0.03)
  for (let bin = 0; bin < 10; bin++) assert.ok(us.filter((u) => Math.floor(u * 10) === bin).length > 60, `bin ${bin}`)
  assert.ok(CODE.includes('var x = n * 747796405u + 2891336453u;'))
  assert.ok(CODE.includes('x = ((x >> ((x >> 28u) + 4u)) ^ x) * 277803737u;'))
  assert.ok(CODE.includes('return (x >> 22u) ^ x;'))
  assert.ok(CODE.includes('return f32(rainHash(n) >> 8u) * (1.0 / 16777216.0);'))
})

// ---------------------------------------------------------------- the shader is this file's arithmetic

test('rainParticles.wgsl: its constants are RAIN, number for number', () => {
  const consts = Object.fromEntries([...CODE.matchAll(/^const (RAIN_[A-Z0-9_]+): f32 = ([0-9.]+);$/gm)].map((m) => [m[1], Number(m[2])]))
  assert.deepEqual(consts, {
    RAIN_CELL: RAIN.cell, RAIN_GLYPH_WIDTH: RAIN.glyphWidth, RAIN_GLYPH_HEIGHT: RAIN.glyphHeight, RAIN_PERIOD: RAIN.period,
    RAIN_SPEED_MIN: RAIN.speedMin, RAIN_SPEED_MAX: RAIN.speedMax, RAIN_EDGE: RAIN.edge, RAIN_NEAR_0: RAIN.near0, RAIN_NEAR_1: RAIN.near1,
    RAIN_FLOOR: RAIN.floor, RAIN_BELOW: RAIN.below, RAIN_FADE_LOW: RAIN.fadeLow, RAIN_FADE_HIGH: RAIN.fadeHigh, RAIN_SHORT: RAIN.short,
    RAIN_GAMMA: RAIN.gamma, RAIN_LEAD_0: RAIN.lead0, RAIN_LEAD_1: RAIN.lead1, RAIN_GROW: RAIN.grow, RAIN_FLIP: RAIN.flip,
    RAIN_SPLASH_OUT_0: RAIN.splashOut0, RAIN_SPLASH_OUT_1: RAIN.splashOut1, RAIN_SPLASH_UP_0: RAIN.splashUp0, RAIN_SPLASH_UP_1: RAIN.splashUp1,
    RAIN_GRAVITY: RAIN.gravity, RAIN_SPLASH_SIZE: RAIN.splashSize,
  })
  // The glyph's box is the alphabet's: 0.64 as wide as tall. The clock's wrap is the period, so a whole-number fall closes.
  assert.ok(Math.abs(RAIN.glyphWidth / RAIN.glyphHeight - 0.64) < 1e-9)
  assert.ok(Number.isInteger(RAIN.period) && Number.isInteger(RAIN.speedMin) && Number.isInteger(RAIN.speedMax))
  assert.ok(RAIN.glyphHeight < RAIN.cell, 'a glyph fits its cell')
})

test('rainParticles.wgsl: three functions for three\'s materials, the mode read from the one word, no bind group of its own', () => {
  assert.match(CODE, /^fn rainHash\(n: u32\) -> u32 \{/m)
  assert.match(CODE, /^fn rainGlyph\(index: u32, eye: vec3<f32>, global_state: vec4<f32>, clock: vec4<f32>, budget: vec4<f32>, shelter: vec4<f32>\) -> RainGlyph \{/m)
  assert.match(CODE, /^fn rainGlyphPlace\(index: u32, corner: vec2<f32>, eye: vec3<f32>, global_state: vec4<f32>, clock: vec4<f32>, budget: vec4<f32>, shelter: vec4<f32>\) -> vec3<f32> \{/m)
  assert.match(CODE, /^fn rainGlyphInk\(index: u32, eye: vec3<f32>, global_state: vec4<f32>, clock: vec4<f32>, budget: vec4<f32>, shelter: vec4<f32>\) -> vec4<f32> \{/m)
  // The first thing in the file is rainHash: three's parser reads a source from its first function.
  assert.ok(WGSL.replace(/^(?:\s*\/\/[^\n]*\n)+/, '').trimStart().startsWith('fn rainHash('))
  // Off, an empty budget or an index past it: the quad stays folded onto the eye.
  assert.ok(CODE.includes('g.centre = eye;') && CODE.includes('g.size = 0.0;'))
  assert.ok(CODE.includes('if (global_state.y < 0.5 || slots == 0u || side <= 0.0) { return g; }'))
  assert.ok(CODE.includes('if (stream >= streams) { return g; }'))
  // The branches rainGlyphAt mirrors, in its order: the field, the room, the edge, the window, the trail, the splash.
  const order = [
    'let rel = (fract((home - eye.xz) / side + 0.5) - 0.5) * side;',
    'if (shelter.z > 0.0 && abs(at.x - shelter.x) < shelter.z && abs(at.y - shelter.y) < shelter.w) { return g; }',
    'let edge = 1.0 - smoothstep(radius * (1.0 - RAIN_EDGE), radius, length(rel));',
    'let low = max(RAIN_FLOOR, eye.y - RAIN_BELOW);',
    'let bottom = (low - RAIN_FADE_LOW) / RAIN_CELL - f32(trail);',
    'let speed = floor(mix(RAIN_SPEED_MIN, RAIN_SPEED_MAX + 1.0, rainUnit(key + 2u)));',
    'let fall = rainUnit(key + 3u) * RAIN_PERIOD - speed * clock.x;',
    'let head = bottom + (fall - bottom) - floor((fall - bottom) / RAIN_PERIOD) * RAIN_PERIOD;',
    'if (slot < trail) {',
    'let own = max(3.0, floor(f32(trail) * mix(RAIN_SHORT, 1.0, rainUnit(key + 4u)) + 0.5));',
    'let age = cell + 1.0 - head;',
    'let y = (cell + 0.5) * RAIN_CELL;',
    'let fade = edge * up * near;',
    'let light = pow(clamp(1.0 - (age - 1.0) / (own - 1.0), 0.0, 1.0), RAIN_GAMMA);',
    'let lead = 1.0 - smoothstep(RAIN_LEAD_0, RAIN_LEAD_1, age);',
    'let cell_key = rainHash(key + 5u) + bitcast<u32>(i32(cell)) * 2246822519u;',
    'let digit = f32(rainHash(cell_key + roll * 3266489917u) & 1u);',
    'if (low > RAIN_FLOOR) { return g; }',
    'let since = (RAIN_FLOOR / RAIN_CELL - head) / speed;',
    'let bit_key = rainHash(key + 6u) + (slot - trail) * 4u;',
    'let life = 2.0 * rise / RAIN_GRAVITY;',
    'if (since >= life) { return g; }',
  ]
  let at = 0
  for (const line of order) {
    const next = CODE.indexOf(line, at)
    assert.ok(next >= 0, `in order: ${line}`)
    at = next + line.length
  }
  // Upright, turned round the upright axis to the eye; the ink is the glyph's own.
  assert.ok(CODE.includes('let right = vec3<f32>(facing.y, 0.0, -facing.x);'))
  assert.ok(CODE.includes('return g.centre + right * reach.x + vec3<f32>(0.0, reach.y, 0.0);'))
  assert.doesNotMatch(CODE, /@group|@binding|@fragment|@vertex|textureSample|textureLoad|var<storage/)
})

// ---------------------------------------------------------------- a stream stands still

test('a stream stands at one place in the world: the eye moving any distance moves it by whole fields or not at all', () => {
  const side = rainBudget(TIERS[3].rainStreams).side
  for (let s = 0; s < 200; s += 7) {
    const a = rainStreamAt(s, { x: 0, z: 0 }, side)
    for (const eye of [{ x: 0.37, z: -0.21 }, { x: 13.9, z: 250.4 }, { x: -4020.6, z: 77.7 }, { x: 31999.5, z: -18000.25 }]) {
      const b = rainStreamAt(s, eye, side)
      const dx = (b.x - a.x) / side, dz = (b.z - a.z) / side
      assert.ok(Math.abs(dx - Math.round(dx)) < 1e-6 && Math.abs(dz - Math.round(dz)) < 1e-6, `stream ${s}: a whole number of fields away`)
      assert.ok(Math.abs(b.x - eye.x) <= side / 2 + 1e-9 && Math.abs(b.z - eye.z) <= side / 2 + 1e-9, 'the copy nearest the eye')
      assert.ok(Math.abs(b.away - Math.hypot(b.x - eye.x, b.z - eye.z)) < 1e-6)
    }
  }
  // A step shorter than the faded rim moves no stream that shows: those that change hands were already invisible.
  const eye = { ...STREET }, step = { ...STREET, x: STREET.x + 0.6, z: STREET.z - 0.4 }
  const before = all(eye, 20, TIERS[2].rainStreams), after = all(step, 20, TIERS[2].rainStreams)
  let seen = 0
  for (let i = 0; i < before.length; i++) {
    const p = before[i], q = after[i]
    if (p.splash || !drawn(p) || !drawn(q)) continue
    seen++
    assert.ok(Math.abs(p.x - q.x) < 1e-6 && Math.abs(p.z - q.z) < 1e-6 && Math.abs(p.y - q.y) < 1e-9, `instance ${i} stayed where it was`)
  }
  assert.ok(seen > 500, `${seen} glyphs shown before and after the step`)
})

test('nothing shows where it could pop: the field\'s rim, the window\'s ends and the eye\'s own space are all faded to nothing', () => {
  for (const k of [LITE, TIERS[2], PEAK]) {
    const b = rainBudget(k.rainStreams)
    for (const eye of [STREET, { x: -900.2, y: 64, z: 12.8 }]) {
      const low = rainWindowLow(eye.y)
      const top = low - RAIN.fadeLow - b.trail * RAIN.cell + RAIN.period * RAIN.cell
      let shown = 0
      for (const g of all(eye, 41.7, k.rainStreams)) {
        assert.ok(g.fade >= 0 && g.fade <= 1 && g.light >= 0 && g.light <= 1 && g.lead >= 0 && g.lead <= 1 && (g.digit === 0 || g.digit === 1))
        if (!drawn(g)) { assert.equal(g.size, 0, 'not drawn: folded'); assert.deepEqual([g.x, g.y, g.z], [eye.x, eye.y, eye.z]); continue }
        shown++
        const away = Math.hypot(g.x - eye.x, g.z - eye.z)
        // A splash's bit flies up to a metre from its stream's foot: the stream is inside the rim, the bit just past it at most.
        assert.ok(away < b.side / 2 + (g.splash ? RAIN.splashOut1 : 0), `${k.label}: inside the field (${away.toFixed(2)} m)`)
        assert.ok(Math.hypot(g.x - eye.x, g.y - eye.y, g.z - eye.z) > RAIN.near0, 'never in the eye\'s own space')
        if (!g.splash) assert.ok(g.y > low - RAIN.fadeLow && g.y < top, `inside the window (${g.y.toFixed(2)} m)`)
      }
      assert.ok(shown > b.streams / 20, `${k.label}: ${shown} particles shown of ${b.instances}`)
    }
  }
})

// ---------------------------------------------------------------- the fall

test('a head falls a whole number of cells a second, from speedMin to speedMax, and is back where it began after one period of the clock', () => {
  const speeds = new Set<number>()
  for (let s = 0; s < 400; s++) {
    const a = rainHead(s, 1.7, 10, 16), b = rainHead(s, 1.7, 10.25, 16)
    assert.ok(Number.isInteger(a.speed) && a.speed >= RAIN.speedMin && a.speed <= RAIN.speedMax)
    speeds.add(a.speed)
    // A quarter of a second on: lower by a quarter of its speed, or wrapped up a whole period.
    const fell = a.head - b.head
    assert.ok(Math.abs(fell - a.speed * 0.25) < 1e-6 || Math.abs(fell - a.speed * 0.25 + RAIN.period) < 1e-6, `stream ${s}`)
    assert.ok(a.head >= a.bottom && a.head < a.bottom + RAIN.period, 'the head inside the window')
    // The clock's wrap: at the end of a period every head is where it was at its start.
    const first = rainHead(s, 1.7, 0, 16).head, last = rainHead(s, 1.7, RAIN.period - 1e-7, 16).head
    assert.ok(Math.min(Math.abs(last - first), Math.abs(Math.abs(last - first) - RAIN.period)) < 1e-4)
  }
  assert.equal(speeds.size, RAIN.speedMax - RAIN.speedMin + 1, 'every speed is some stream\'s')
})

test('a glyph stands still in its cell while the head falls past: it is lit as the head arrives, white at first, and fades up the trail', () => {
  const budget = rainBudget(TIERS[4].rainStreams)
  let trails = 0
  for (let s = 0; s < 300 && trails < 40; s++) {
    const glyphs = Array.from({ length: budget.trail }, (_, k) => rainGlyphAt(s * (budget.trail + budget.splash) + k, STREET, 33.3, budget)).filter(drawn)
    if (glyphs.length < 5) continue
    // Only trails wholly inside the window's clear middle, where no fade but the trail's own acts.
    if (glyphs.some((g) => g.fade < 0.999)) continue
    trails++
    for (let k = 0; k < glyphs.length; k++) {
      const g = glyphs[k]
      assert.ok(Math.abs(g.y / RAIN.cell - 0.5 - Math.round(g.y / RAIN.cell - 0.5)) < 1e-9, 'in the middle of a cell')
      assert.equal(g.x, glyphs[0].x); assert.equal(g.z, glyphs[0].z)
      if (k > 0) {
        assert.ok(Math.abs(g.y - glyphs[k - 1].y - RAIN.cell) < 1e-9, 'one cell above the glyph before it')
        assert.ok(g.light <= glyphs[k - 1].light + 1e-12 && g.lead <= glyphs[k - 1].lead + 1e-12, 'dimmer and greener up the trail')
      }
    }
    assert.equal(glyphs[0].light, 1, 'the head is the brightest')
    assert.ok(glyphs[0].lead > 0 && glyphs.at(-1)!.lead === 0, 'white at the head, green at the tail')
    assert.ok(glyphs.at(-1)!.light < 0.3)
  }
  assert.equal(trails, 40)
  // The same cell a little later: the same place, older, never brighter; the head has moved on below it.
  const b = rainBudget(TIERS[4].rainStreams), slots = b.trail + b.splash
  let followed = 0
  for (let s = 0; s < 400 && followed < 25; s++) {
    const then = rainGlyphAt(s * slots + 2, STREET, 50, b)
    if (!drawn(then) || then.fade < 0.999) continue
    const speed = rainHead(s, STREET.y, 50, b.trail).speed
    // One cell of fall later the same cell is one glyph further up the trail.
    const later = rainGlyphAt(s * slots + 3, STREET, 50 + 1 / speed, b)
    if (!drawn(later)) continue
    followed++
    assert.ok(Math.abs(later.y - then.y) < 1e-6 && later.x === then.x && later.z === then.z, `stream ${s}: the cell did not move`)
    assert.ok(later.light <= then.light + 1e-9)
  }
  assert.equal(followed, 25)
})

test('a digit is a 0 or a 1, each about half the time, and is drawn again now and then', () => {
  const now = all(STREET, 12, TIERS[3].rainStreams).filter((g) => drawn(g) && !g.splash)
  const ones = now.filter((g) => g.digit === 1).length
  assert.ok(ones > now.length * 0.42 && ones < now.length * 0.58, `${ones} ones of ${now.length}`)
  // A quarter of a flip later most cells keep their digit; a flip or two later about half have changed.
  const b = rainBudget(TIERS[3].rainStreams)
  const same = (dt: number): number => {
    let kept = 0, n = 0
    for (let s = 0; s < b.streams; s++) {
      const speed = rainHead(s, STREET.y, 12, b.trail).speed
      // The head's own fall aside: compare the same cell, which is `fell` glyphs further up the trail by then.
      const fell = Math.round(speed * dt)
      if (Math.abs(speed * dt - fell) > 1e-9) continue
      for (let k = 0; k + fell < b.trail; k++) {
        const p = rainGlyphAt(s * (b.trail + b.splash) + k, STREET, 12, b), q = rainGlyphAt(s * (b.trail + b.splash) + k + fell, STREET, 12 + dt, b)
        if (!drawn(p) || !drawn(q) || Math.abs(p.y - q.y) > 1e-6) continue
        n++
        if (p.digit === q.digit) kept++
      }
    }
    return kept / Math.max(1, n)
  }
  assert.ok(same(1 / 6) > 0.8, `a sixth of a second on, ${(same(1 / 6) * 100).toFixed(0)} % of the digits are the same`)
  const long = same(1)
  assert.ok(long > 0.4 && long < 0.6, `a second on, ${(long * 100).toFixed(0)} %`)
})

// ---------------------------------------------------------------- the window, the room, the splash

test('the window stands on the street for an eye in the street and follows an eye that is high', () => {
  assert.equal(rainWindowLow(1.7), RAIN.floor)
  assert.equal(rainWindowLow(RAIN.below), RAIN.floor)
  assert.equal(rainWindowLow(70), 70 - RAIN.below)
  const high = all({ x: 0, y: 70, z: 0 }, 5, TIERS[3].rainStreams).filter(drawn)
  assert.ok(high.length > 100)
  assert.ok(high.every((g) => !g.splash), 'no splash without a street under the window')
  assert.ok(Math.min(...high.map((g) => g.y)) > 70 - RAIN.below - RAIN.fadeLow && Math.max(...high.map((g) => g.y)) > 75, 'above and below the eye')
  const street = all(STREET, 5, TIERS[3].rainStreams).filter((g) => drawn(g) && !g.splash)
  assert.ok(Math.max(...street.map((g) => g.y)) > 20, 'well over the roofs of the street\'s low buildings')
  // Underground only inside the foot's fade: what shows whole is at or above the street.
  assert.ok(street.every((g) => g.y > RAIN.floor - RAIN.fadeLow))
  assert.ok(street.filter((g) => g.y < RAIN.floor).every((g) => g.fade < 1))
})

test('a room keeps the rain out: nothing is drawn inside it, and the street outside is untouched', () => {
  const room = { x: STREET.x + 3, z: STREET.z - 2, halfX: 13, halfZ: 13 }
  const open = all(STREET, 8, TIERS[3].rainStreams), dry = all(STREET, 8, TIERS[3].rainStreams, room)
  const inside = (g: RainGlyph): boolean => Math.abs(g.x - room.x) < room.halfX && Math.abs(g.z - room.z) < room.halfZ
  const b = rainBudget(TIERS[3].rainStreams), slots = b.trail + b.splash
  let kept = 0, hidden = 0
  for (let i = 0; i < open.length; i++) {
    // A particle belongs to the room when its stream's foot does (a splash's bit leaves the foot, never the room's stream).
    const foot = rainStreamAt(Math.floor(i / slots), STREET, b.side)
    const under = Math.abs(foot.x - room.x) < room.halfX && Math.abs(foot.z - room.z) < room.halfZ
    if (under) { assert.equal(drawn(dry[i]), false, `instance ${i} is in the room`); if (drawn(open[i])) hidden++ } else { assert.deepEqual(dry[i], open[i]); if (drawn(open[i])) kept++ }
  }
  assert.ok(hidden > 100 && kept > 100, `${hidden} kept out, ${kept} still falling`)
  assert.ok(dry.filter((g) => drawn(g) && !g.splash).every((g) => !inside(g)))
  // No room: a shelter of no size.
  assert.deepEqual(all(STREET, 8, LITE.rainStreams, { x: STREET.x, z: STREET.z, halfX: 0, halfZ: 0 }), all(STREET, 8, LITE.rainStreams))
})

test('a splash leaves the street where the head met it, rises, falls back and is gone; a small budget has none', () => {
  assert.equal(all(STREET, 3, LITE.rainStreams).filter((g) => g.splash && drawn(g)).length, 0)
  const b = rainBudget(TIERS[3].rainStreams), slots = b.trail + b.splash
  let flights = 0
  for (let s = 0; s < b.streams && flights < 30; s++) {
    const foot = rainStreamAt(s, STREET, b.side)
    if (foot.away > b.side * 0.3 || foot.away < 4) continue
    // The moment this stream's head passes the street: its head at the clock's start, over its speed.
    const h0 = rainHead(s, STREET.y, 0, b.trail)
    const hit = (h0.head - RAIN.floor / RAIN.cell) / h0.speed
    if (hit < 0.1 || hit > RAIN.period - 2) continue
    const i = s * slots + b.trail
    assert.equal(drawn(rainGlyphAt(i, STREET, hit - 0.02, b)), false, 'nothing before the head arrives')
    const path = [0.02, 0.1, 0.2, 0.3].map((dt) => rainGlyphAt(i, STREET, hit + dt, b))
    if (!drawn(path[0])) continue
    flights++
    const lift = 0.5 * RAIN.glyphHeight * RAIN.splashSize
    assert.ok(Math.hypot(path[0].x - foot.x, path[0].z - foot.z) < 0.05 && Math.abs(path[0].y - RAIN.floor - lift) < 0.07, 'it starts at the foot of the stream, on the street')
    let far = 0
    for (const g of path) {
      if (!drawn(g)) continue
      assert.ok(g.splash && g.size === RAIN.splashSize)
      assert.ok(g.y >= RAIN.floor + lift - 1e-9, 'never under the street')
      const out = Math.hypot(g.x - foot.x, g.z - foot.z)
      assert.ok(out >= far - 1e-9 && out <= RAIN.splashOut1 * 0.31, 'outward all the way')
      far = out
    }
    assert.ok(path[1].y > path[0].y, 'up first')
    assert.ok(path[1].light < path[0].light, 'fading from the start')
    // Gone by the longest life there is.
    assert.equal(drawn(rainGlyphAt(i, STREET, hit + (2 * RAIN.splashUp1) / RAIN.gravity + 0.01, b)), false)
  }
  assert.equal(flights, 30)
  // Every head on the street has time to finish its splash before the window takes it back up.
  for (const k of [TIERS[1], TIERS[3], PEAK]) {
    const bud = rainBudget(k.rainStreams)
    const under = (RAIN.fadeLow / RAIN.cell + bud.trail) / RAIN.speedMax
    assert.ok(under > (2 * RAIN.splashUp1) / RAIN.gravity, `${k.label}: ${under.toFixed(2)} s under the street, the longest splash ${((2 * RAIN.splashUp1) / RAIN.gravity).toFixed(2)} s`)
  }
})
