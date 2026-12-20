// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It proves the CPU shader host (wgslHost.ts) runs WGSL as the GPU does, on what the
 * crowd depends on: u32 and i32 arithmetic wrap and truncate, round() halves to even, conversions saturate,
 * vectors are copied and not shared, swizzles, select, switch and loops behave, atomics count, and struct layouts
 * follow the uniform rules; then that the shipped crowd.wgsl compiles whole, its Params struct lands where
 * packSimParams writes every block, its pure functions give the CPU's own answers (degreeOf, the walk window,
 * the First-Law corridor against vehicles.ts corridorDistance over random cars and people), and that CrowdHost
 * (crowdHost.ts) steps it as crowdSim.ts steps the GPU: the first reading lands at once, later ones after the
 * latency asked for, the hazard slots read the cars, frames are in the render layout, a car that passes through
 * people (one a person is seated in) still senses them and is nothing else to anyone, two hosts stepped alike agree
 * to the bit, and SimCore primes on it like on the GPU. It also pins, on the shipped shader, what keeps a car and a
 * pedestrian apart: a touch staggers only the person a car's body closes on, once; everything a car's reach will
 * touch as it drives on is in the path it senses, at every lock; a car is told of the person about to walk into its
 * path and of the one standing round the corner its route turns next; and nobody steps into the path of a car that
 * could not stop for them.
 * What breaks if it is removed? The soaks (crowdSoak.test.ts) could pass on a host that runs a different shader
 * from the one that ships, and nothing would say so.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { KERNEL, SIGNAL, walkAllowed } from '../02_Define_The_Rules/civic.ts'
import { ACTIVITY } from './skills.ts'
import { createRng, degreeOf } from '../02_Define_The_Rules/degrees.ts'
import { compileWgsl, hostBuffer } from './wgslHost.ts'

// Vite's `?raw` import, for Node: the file as a default-exported string.
registerHooks({
  load(url, context, nextLoad) {
    if (!url.endsWith('.wgsl?raw')) return nextLoad(url, context)
    const text = readFileSync(fileURLToPath(url.slice(0, -'?raw'.length)), 'utf8')
    return { format: 'module', source: `export default ${JSON.stringify(text)}`, shortCircuit: true }
  },
})

const {
  crowdShader, MAX_CARS, PARAMS_SIZE, PARAMS_STREETS, PARAMS_ROOMS, PARAMS_ROUTES, PARAMS_TRAIL, PARAMS_TRAIL_COUNT, SIM_PASSES, CULL_PASSES,
} = await import('./crowdCompute.ts')
const { ROOM_FLOATS } = await import('../01_Initialize_World/interiors.ts')
const { CAR, corridorDistance } = await import('../07_Execute_Actions/vehicles.ts')
const { CrowdHost } = await import('./crowdHost.ts')
const { SimCore } = await import('../07_Execute_Actions/simCore.ts')

const SMALL = `
struct S { a: vec4f, b: vec2f }
@group(0) @binding(0) var<storage, read_write> out: array<S>;
@group(0) @binding(1) var<storage, read_write> count: array<atomic<u32>>;
const K: u32 = 3u;
fn mul(a: u32, b: u32) -> u32 { return a * b; }
fn addu(a: u32, b: u32) -> u32 { return a + b; }
fn divi(a: i32, b: i32) -> i32 { return a / b; }
fn modi(a: i32, b: i32) -> i32 { return a % b; }
fn rnd(x: f32) -> f32 { return round(x); }
fn copyV(p: vec2f) -> f32 { var q = p; q.x = 5.0; return p.x + q.x; }
fn copyS(i: u32) -> f32 { var s = out[i]; s.a.y = 7.0; return out[i].a.y + s.a.y; }
fn swz(v: vec4f) -> vec2f { return v.zx; }
fn sel(c: bool) -> vec2f { return select(vec2f(1.0, 2.0), vec2f(3.0, 4.0), vec2<bool>(c, !c)); }
fn sw(k: u32) -> i32 { switch (k) { case 0u: { return 10; } case 1u, 2u: { return 20; } default: { return -1; } } }
fn bits(v: vec2f) -> vec2u { return bitcast<vec2u>(v); }
fn conv(x: f32) -> i32 { return i32(x); }
fn convu(x: f32) -> u32 { return u32(x); }
fn shr(x: u32, n: u32) -> u32 { return x >> n; }
fn shri(x: i32, n: u32) -> i32 { return x >> n; }
fn loopSum(n: u32) -> u32 { var s = 0u; for (var k = 0u; k < n; k++) { if (k == 2u) { continue; } s += k; } return s; }
fn vecMath(a: vec2f, s: f32) -> vec2f { return (a * s - 1.0) / vec2f(2.0, 4.0) + f32(K); }
fn cmp(a: vec2i, b: vec2i) -> bool { return any(a < b) && !all(a == b); }
fn f32Round(x: f32) -> f32 { return x * 3.0; }
fn arr(w: u32) -> f32 { let ways = array<f32, 3>(1.5, 2.5, 3.5); return ways[w]; }
@compute @workgroup_size(4)
fn fill(@builtin(global_invocation_id) gid: vec3u) {
  let i = gid.x;
  out[i].a = vec4f(f32(i), 1.0, 2.0, 3.0);
  out[i].b = vec2f(f32(i) * 0.5);
  atomicAdd(&count[0], 1u);
  atomicMin(&count[1], i);
}
`

test('compileWgsl: integer wrap and truncation, round half to even, saturating conversions, copies, swizzles, select, switch, loops, atomics', () => {
  const m = compileWgsl(SMALL)
  assert.deepEqual(m.entries, { fill: 4 })
  assert.equal(m.call('mul', 0xffffffff, 2), 0xfffffffe)
  assert.equal(m.call('mul', 747796405, 3), (747796405 * 3) % 2 ** 32)
  assert.equal(m.call('addu', 0xffffffff, 1), 0)
  assert.equal(m.call('divi', -7, 2), -3)
  assert.equal(m.call('divi', 7, -2), -3)
  assert.equal(m.call('modi', -7, 2), -1)
  assert.deepEqual([2.5, 3.5, -2.5, -3.5, 0.5, 1.5].map((x) => m.call('rnd', x)), [2, 4, -2, -4, 0, 2])
  assert.equal(m.call('copyV', [1, 2]), 6)
  assert.deepEqual(m.call('swz', [1, 2, 3, 4]), [3, 1])
  assert.deepEqual(m.call('sel', true), [3, 2])
  assert.deepEqual(m.call('sel', false), [1, 4])
  assert.deepEqual([0, 1, 2, 9].map((k) => m.call('sw', k)), [10, 20, 20, -1])
  assert.deepEqual(m.call('bits', [1, -0]), [0x3f800000, 0x80000000])
  assert.deepEqual([-3.7, NaN, 1e10, -1e10].map((x) => m.call('conv', x)), [-3, 0, 2147483647, -2147483648])
  assert.deepEqual([-1, 3.9, 1e10].map((x) => m.call('convu', x)), [0, 3, 4294967295])
  assert.equal(m.call('shr', 0x80000000, 31), 1)
  assert.equal(m.call('shri', -8, 1), -4)
  assert.equal(m.call('loopSum', 5), 8)
  assert.deepEqual(m.call('vecMath', [2, 4], 1.5), [Math.fround((2 * 1.5 - 1) / 2 + 3), Math.fround((4 * 1.5 - 1) / 4 + 3)])
  assert.equal(m.call('cmp', [1, 5], [2, 5]), true)
  assert.equal(m.call('cmp', [2, 5], [2, 5]), false)
  // Every float operation is rounded to f32 as the GPU rounds it.
  assert.equal(m.call('f32Round', 0.1), Math.fround(Math.fround(0.1) * 3))
  assert.equal(m.call('arr', 1), 2.5)
  assert.deepEqual(m.layout('S'), { size: 32, align: 16, members: [{ name: 'a', offset: 0, type: 'vec4<f32>' }, { name: 'b', offset: 16, type: 'vec2<f32>' }] })
  const out = hostBuffer(8 * 32), count = hostBuffer(8)
  count.u[1] = 0xffffffff
  m.bind('out', out)
  m.bind('count', count)
  m.dispatch('fill', 2)
  assert.deepEqual([...out.f.subarray(7 * 8, 7 * 8 + 6)], [7, 1, 2, 3, 3.5, 3.5])
  assert.deepEqual([...count.u], [8, 0])
  // A struct read from a buffer is a copy: writing the copy leaves the buffer alone.
  assert.equal(m.call('copyS', 3), 1 + 7)
  assert.equal(out.f[3 * 8 + 1], 1)
  assert.throws(() => m.dispatch('nope', 1), /no entry point/)
  assert.throws(() => compileWgsl('fn f() -> f32 { return g(); }'), /unknown function g/)
})

test('a scalar uniform read as a bare name inside a function: each binds its own buffer and reads its first word', () => {
  const m = compileWgsl(`
@group(0) @binding(15) var<uniform> ORIGIN_X: f32;
@group(0) @binding(16) var<uniform> ORIGIN_Z: f32;
@group(0) @binding(1) var<storage, read_write> out: array<vec4f>;
const PITCH: f32 = 40.0;
fn origin() -> vec2f { return vec2f(ORIGIN_X, ORIGIN_Z); }
@compute @workgroup_size(4)
fn main(@builtin(global_invocation_id) gid: vec3u) {
  let i = gid.x;
  out[i] = vec4f(origin(), ORIGIN_X + f32(i) * PITCH, select(-1.0, 1.0, 3000.0 - (ORIGIN_Z + f32(i) * PITCH) >= 0.0));
}`)
  const x = hostBuffer(16), z = hostBuffer(16), out = hostBuffer(4 * 16)
  x.f[0] = 2960; z.f[0] = 2960; x.f[1] = 99
  m.bind('ORIGIN_X', x); m.bind('ORIGIN_Z', z); m.bind('out', out)
  m.dispatch('main', 1)
  assert.deepEqual([...out.f], [2960, 2960, 2960, 1, 2960, 2960, 3000, 1, 2960, 2960, 3040, -1, 2960, 2960, 3080, -1])
  // A new value is read at the next dispatch: nothing is baked.
  x.f[0] = 0
  m.dispatch('main', 1)
  assert.deepEqual([...out.f.subarray(8, 12)], [0, 2960, 80, -1])
})

test('crowd.wgsl compiles whole: the entry points are the passes at their workgroup sizes, and Params lands where packSimParams writes', () => {
  const m = compileWgsl(crowdShader(256))
  assert.deepEqual(Object.keys(m.entries).sort(), [...SIM_PASSES, ...CULL_PASSES].sort())
  assert.deepEqual(m.entries, { clearGrid: 256, binAgents: 128, spawn: 128, simulate: 128, cull: 128 })
  const p = m.layout('Params')
  const at = (name: string) => p.members.find((x) => x.name === name)!.offset
  assert.equal(p.size, PARAMS_SIZE)
  assert.equal(at('cars'), 192)
  assert.equal(at('summons'), 192 + MAX_CARS * 48)
  assert.equal(at('streets'), PARAMS_STREETS)
  assert.equal(at('rooms'), PARAMS_ROOMS)
  assert.equal(at('routes'), PARAMS_ROUTES)
  assert.equal(at('trail'), PARAMS_TRAIL)
  assert.equal(at('trailCount'), PARAMS_TRAIL_COUNT)
  assert.equal(m.layout('Car').size, 48)
  assert.equal(m.layout('Summon').size, 16)
  assert.equal(m.layout('Brain').size, 64)
  assert.equal(m.layout('Room').size, ROOM_FLOATS * 4)
})

test('the compiled shader\'s pure functions give the CPU\'s answers: degreeOf, the walk window, the First-Law corridor', () => {
  const m = compileWgsl(crowdShader(256))
  for (let dc = 0; dc <= 40; dc += 2) {
    for (let mod = -10; mod <= 25; mod += 3) {
      for (let n = 1; n <= 20; n++) assert.equal(m.call('degreeOf', n, n + mod, dc), degreeOf(n, n + mod, dc), `n=${n} mod=${mod} dc=${dc}`)
    }
  }
  for (let t = 0; t < 2 * SIGNAL.cycle; t += 0.125) {
    assert.equal((m.call('walkElapsed', true, t) as number) >= 0, walkAllowed('ew', t), `ew t=${t}`)
    assert.equal((m.call('walkElapsed', false, t) as number) >= 0, walkAllowed('ns', t), `ns t=${t}`)
  }
  // corridorGap in the car's frame, driving on and reversing, against vehicles.ts corridorDistance (f64). The host
  // computes in f32, so a contact may differ by millimetres; the range edge and a contact the footprint has only
  // just left (the shader's hair rule) are the other two places the two may read differently.
  const axle = CAR.wheelbase / 2
  const fullLock = Math.tan(CAR.maxSteer) / CAR.wheelbase
  const rng = createRng(777)
  let agreed = 0, contacts = 0, apart = 0
  for (let n = 0; n < 12000; n++) {
    const kind = rng()
    const curvature = kind < 0.1 ? 0 : kind < 0.3 ? (rng() - 0.5) * 2e-3 : (rng() * 2 - 1) * fullLock
    const heading = (rng() * 2 - 1) * Math.PI
    const cx = rng() * 480, cz = rng() * 480
    const px = cx + (rng() * 2 - 1) * 12, pz = cz + (rng() * 2 - 1) * 12
    const dir = n % 2 ? -1 : 1
    const fx = Math.sin(heading), fz = Math.cos(heading)
    const dx = px - cx, dz = pz - cz
    const lz = dx * fx + dz * fz, lx = dx * -fz + dz * fx
    const raw = m.call('corridorGap', dir > 0 ? lz : -lz, -lx, CAR.halfWidth, CAR.halfLength, curvature, dir > 0 ? -axle : axle) as number
    const gpu = raw < 0 ? Infinity : raw
    const cpu = corridorDistance(px, pz, cx, cz, heading, curvature, dir)
    if (cpu === gpu || Math.abs(cpu - gpu) < 5e-3) { agreed++; if (cpu !== Infinity) contacts++; continue }
    const edge = (Math.min(cpu, gpu) > KERNEL.range - 0.05) || (Math.min(cpu, gpu) === 0 && Math.max(cpu, gpu) < 0.05)
    assert.ok(edge || Math.abs(cpu - gpu) < 0.05, `car (${cx}, ${cz}) heading ${heading} k ${curvature} person (${px}, ${pz}) dir ${dir}: cpu ${cpu} host ${gpu}`)
    apart++
  }
  assert.ok(contacts > 1000 && apart < 24, `${contacts} contacts of ${agreed} agreed, ${apart} apart`)
})

const input = (seq: number, dt: number, time: number, cars: { x: number; z: number; heading: number; speed: number }[] = []) => ({
  seq, dt, time, player: { x: 0, z: 0, heading: 0, speed: 0, visible: false },
  cars: cars.map((c) => ({ ...c, halfWidth: CAR.halfWidth, halfLength: CAR.halfLength, curvature: 0 })), summons: [],
})

test('CrowdHost steps crowd.wgsl as crowdSim.ts does: the first reading at once, later ones after the latency; the hazards read the cars; frames in the render layout', () => {
  const host = new CrowdHost(256, null, null, null, { latency: 2 })
  // (Compared as booleans: an assertion on the property itself would narrow its type for the rest of the test.)
  assert.equal(host.readout === null, true)
  assert.equal(host.lost === null, true)
  // Pedestrian 1 put down on a sidewalk lane, a car 8 m behind it on the road facing it: the car senses it 8 − halfLength ahead.
  host.place(1, 100, 125.8, 0)
  host.step(input(1, 1 / 60, 1 / 60, [{ x: 100, z: 117.8, heading: 0, speed: 0 }]))
  const r = host.readout
  assert.ok(r !== null && r.seq === 1)
  assert.ok(Math.abs(r.hazardsAhead[0] - (8 - CAR.halfLength)) < 0.02, `ahead ${r.hazardsAhead[0]}`)
  assert.equal(r.hazardsBehind[0], Infinity)
  assert.equal(r.hazardsAhead[1], Infinity)
  // The positions read back are the step's end (the GPU's readback copies the buffers after simulate), a step's walk on.
  assert.ok(Math.abs(r.xz[2] - 100) < 0.1 && Math.abs(r.xz[3] - 125.8) < 0.1, `xz ${r.xz[2]}, ${r.xz[3]}`)
  // The reading is stamped with the start of the substep it measured.
  assert.ok(Math.abs(r.time) < 1e-9)
  // Latency 2: the reading of step n lands with step n + 2.
  for (let n = 2; n <= 4; n++) host.step(input(n, 1 / 60, n / 60))
  assert.equal(host.readout!.seq, 2)
  host.step(input(5, 1 / 60, 5 / 60))
  assert.equal(host.readout!.seq, 3)
  const frame = host.takeFrame()
  assert.ok(frame !== null && frame.length === 256 * 12)
  assert.equal(host.takeFrame(), null)
  assert.equal(frame[4], host.readout!.xz[2])
  // A long step is taken in substeps of at most CROWD_SUBSTEP, and the reading is the last substep's.
  host.step(input(6, 0.1, 0.2))
  host.step(input(7, 1 / 60, 0.2 + 1 / 60))
  host.step(input(8, 1 / 60, 0.2 + 2 / 60))
  assert.ok(Math.abs(host.readout!.time - (0.2 - 0.05)) < 1e-6)
  // Everyone is finite and on the ground, and the realm's own copy agrees with the buffers.
  const s = host.state
  for (let i = 0; i < 256; i++) {
    assert.ok(Number.isFinite(s.pos[4 * i]) && Number.isFinite(s.pos[4 * i + 2]), `agent ${i}`)
    assert.equal(s.pos[4 * i + 1], i === 0 ? -100 : 0)
  }
})

/** A car as a test drives it: where it is, and how it moves (m/s along its heading, 1/m of lock, + = to the left). */
interface Driven { x: number; z: number; heading: number; speed: number; curvature?: number; passage?: boolean; route?: { lead: number; curvature: number; length: number } }
/** The shader's BODY_PAD (a person's reach, m), read from its text. */
const REACH = Number(/const BODY_PAD: f32 = ([\d.]+);/.exec(crowdShader(256))![1])
/** The world place `lx` m to a car's right and `lz` m ahead of its centre (crowd.wgsl: f = (sin, cos), r = (−f.y, f.x)). */
const beside = (car: Driven, lx: number, lz: number) => {
  const fx = Math.sin(car.heading), fz = Math.cos(car.heading)
  return { x: car.x - fz * lx + fx * lz, z: car.z + fx * lx + fz * lz }
}
/** How far (x, z) is from a car's body: 0 on its box, negative inside it. */
const clearOf = (car: Driven, x: number, z: number): number => {
  const fx = Math.sin(car.heading), fz = Math.cos(car.heading)
  const dx = x - car.x, dz = z - car.z
  const ox = Math.abs(dx * -fz + dz * fx) - CAR.halfWidth, oz = Math.abs(dx * fx + dz * fz) - CAR.halfLength
  return Math.hypot(Math.max(ox, 0), Math.max(oz, 0)) + Math.min(Math.max(ox, oz), 0)
}
/** The car `t` seconds on, driven straight along its heading. */
const after = (car: Driven, t: number): Driven => ({ ...car, x: car.x + Math.sin(car.heading) * car.speed * t, z: car.z + Math.cos(car.heading) * car.speed * t })
const packed = (car: Driven) => ({ halfWidth: CAR.halfWidth, halfLength: CAR.halfLength, curvature: 0, ...car })

/**
 * Pedestrian 1 set down at `at` (walking at `walk` m/s, when given) beside one car, stepped `steps` ticks as the car
 * drives on. brain floats (16 per person): 4 and 5 the stagger springs' kicks, 10 the step-back timer (crowd.wgsl
 * Brain b.x, b.y, c.z).
 */
function meet(car: Driven, at: { x: number; z: number }, steps = 1, walk?: { x: number; z: number }) {
  const host = new CrowdHost(256)
  host.place(1, at.x, at.z, Math.PI)
  const s = host.state
  if (walk) s.vel.set([walk.x, walk.z, 0, Math.hypot(walk.x, walk.z)], 4)
  let kick = 0, tilt = 0, now = car
  for (let n = 1; n <= steps; n++) {
    now = after(car, (n - 1) / 60)
    host.step({ ...input(n, 1 / 60, n / 60), cars: [packed(now)] })
    kick = Math.max(kick, Math.hypot(s.brain[16 + 4], s.brain[16 + 5]))
    tilt = Math.max(tilt, Math.abs(s.brain[16 + 4]))
  }
  const r = host.readout!
  return {
    moved: Math.hypot(s.pos[4] - at.x, s.pos[6] - at.z), kick, tilt, back: s.brain[16 + 10], nudges: r.stats.nudges,
    ahead: r.hazardsAhead[0], behind: r.hazardsBehind[0], clear: clearOf(now, s.pos[4], s.pos[6]),
  }
}

test('a car that passes through people (a person seated at its wheel) senses them as ever, and pushes, staggers and turns back nobody', () => {
  // Standing on someone: a car at rest on a street (x = 120 is a street line) with a person 0.2 m off its centreline.
  const standing: Driven = { x: 122, z: 140, heading: 0, speed: 0 }, inside = { x: 122.2, z: 140.5 }
  const pushed = meet(standing, inside), passed = meet({ ...standing, passage: true }, inside)
  assert.ok(pushed.moved > 0.9 && pushed.clear > REACH - 0.06, `an ordinary car sets them out at its side: moved ${pushed.moved.toFixed(3)} m, ${pushed.clear.toFixed(3)} m clear`)
  assert.ok(passed.moved < 0.1, `passing through: moved ${passed.moved.toFixed(3)} m (their own step at most)`)
  assert.equal(passed.kick, 0, 'no stagger')
  assert.equal(passed.nudges, 0, 'no nudge counted')
  assert.equal(passed.ahead, 0, 'sensed as ever: inside the footprint is 0 m')
  assert.equal(pushed.ahead, 0)
  // Driving at someone a hand's width off its nose: the ordinary car nudges and staggers them, the passing one does neither.
  const driving: Driven = { x: 122, z: 100, heading: 0, speed: 2 }, nose = beside(driving, 0.1, CAR.halfLength + 0.2)
  const nudged = meet(driving, nose), through = meet({ ...driving, passage: true }, nose)
  assert.ok(nudged.kick > 1 && nudged.nudges === 1, `an ordinary car: a stagger (kick ${nudged.kick.toFixed(2)}, nudges ${nudged.nudges})`)
  assert.equal(through.kick, 0)
  assert.equal(through.nudges, 0)
  // Coming at someone in the road 6 m ahead at 8 m/s: the ordinary car makes them step back, the passing one does not.
  const coming: Driven = { x: 122, z: 100, heading: 0, speed: 8 }, road = { x: 122.3, z: 106 }
  const saved = meet(coming, road), stood = meet({ ...coming, passage: true }, road)
  assert.ok(saved.back > 1, `an ordinary car: a step back (${saved.back.toFixed(2)} s)`)
  assert.ok(stood.back <= 0, `passing through: no step back (${stood.back.toFixed(2)})`)
  assert.ok(Math.abs(stood.ahead - saved.ahead) < 0.02 && stood.ahead > 3 && stood.ahead < 4, `sensed alike: ${stood.ahead} and ${saved.ahead} m`)
})

test('a touch is the car\'s doing only where its body closes on the person: then one stagger, however long it lasts; a person who walks into a car is set back at its side', () => {
  const quiet = (name: string, m: ReturnType<typeof meet>) => {
    assert.equal(m.kick, 0, `${name}: no stagger`)
    assert.equal(m.nudges, 0, `${name}: no nudge counted`)
    assert.ok(m.clear > REACH - 0.06, `${name}: set out to their reach from the body (${m.clear.toFixed(3)} m)`)
  }
  const struck = (name: string, m: ReturnType<typeof meet>, ticks = 1) => {
    assert.ok(m.kick > 1, `${name}: a stagger (kick ${m.kick.toFixed(2)})`)
    // Every stagger tilts the body as well as bending it. crowdSoak.test.ts rests on that: a person leaning to a desk
    // bends and never tilts, so the soak reads a tilt as a push wherever the person is.
    assert.ok(m.tilt > 0.5, `${name}: the stagger tilts (the tilt spring at ${m.tilt.toFixed(2)})`)
    assert.equal(m.nudges, ticks, `${name}: every tick of it counted`)
  }
  const still: Driven = { x: 122, z: 140, heading: 0, speed: 0 }
  // A standing car is a wall to the person on it or against it: set out, with no stagger and nothing counted.
  quiet('standing, a person inside the box', meet(still, { x: 122.2, z: 140.5 }))
  quiet('standing, a person against its side', meet(still, beside(still, CAR.halfWidth + 0.2, 0.5)))
  // A car going by: the person at its flank is not in its way (its side slides past them).
  const by: Driven = { ...still, speed: 8 }
  quiet('passing at 8 m/s, a person at its flank', meet(by, beside(by, CAR.halfWidth + 0.2, 0.5)))
  quiet('passing, a person at its other flank', meet(by, beside(by, -CAR.halfWidth - 0.2, -1)))
  // Its nose comes at the person ahead; its tail leaves the person behind. Reversing, the other way about.
  const on: Driven = { ...still, speed: 2 }, back: Driven = { ...still, speed: -2 }
  struck('driving on, a person at its nose', meet(on, beside(on, 0.1, CAR.halfLength + 0.2)))
  quiet('driving on, a person at its tail', meet(on, beside(on, 0.1, -CAR.halfLength - 0.2)))
  struck('reversing, a person at its tail', meet(back, beside(back, 0.1, -CAR.halfLength - 0.2)))
  quiet('reversing, a person at its nose', meet(back, beside(back, 0.1, CAR.halfLength + 0.2)))
  // Turning left, the nose swings in: into the person inside the turn at its front, away from the one outside it;
  // and the tail swings out, behind the rear axle.
  const turning: Driven = { ...still, speed: 2, curvature: 0.2 }
  struck('turning left, a person at its front left', meet(turning, beside(turning, -CAR.halfWidth - 0.2, 1.8)))
  quiet('turning left, a person at its front right', meet(turning, beside(turning, CAR.halfWidth + 0.2, 1.8)))
  struck('turning left, a person at its rear right', meet(turning, beside(turning, CAR.halfWidth + 0.2, -2.1)))
  // A person's reach is round: off a corner of the box they touch nothing until nearer than REACH to the corner itself.
  const corner = (d: number) => meet(still, beside(still, CAR.halfWidth + d, CAR.halfLength + d))
  assert.ok(corner(0.3).moved < 0.06, `0.3 m off each face at a corner is ${Math.hypot(0.3, 0.3).toFixed(2)} m from it: not touched (moved ${corner(0.3).moved.toFixed(3)} m)`)
  quiet('0.2 m off each face at a corner', corner(0.2))
  // A touch that lasts: the car pushes on for a quarter of a second. Every tick is counted, and the stagger is the
  // one impulse (tilt 1.2, bend 4), given to a body standing calm and never added to one already swaying.
  const long = meet(on, beside(on, 0.1, CAR.halfLength + 0.2), 15)
  struck('pushed for 15 ticks', long, 15)
  assert.ok(long.kick <= Math.hypot(1.2, 4) + 1e-3, `one impulse, not one a tick: the largest kick was ${long.kick.toFixed(2)}`)
})

test('everything a car\'s reach will touch as it drives on or reverses, at any lock it can hold, the path it senses has already seen', (t) => {
  const m = compileWgsl(crowdShader(256))
  const axle = CAR.wheelbase / 2, fullLock = Math.tan(CAR.maxSteer) / CAR.wheelbase
  // How near the body's box a point is, in the car's frame (x to its right, z ahead).
  const box = (x: number, z: number, pad: number) => {
    const ox = Math.abs(x) - CAR.halfWidth, oz = Math.abs(z) - CAR.halfLength
    return pad === 0 ? Math.max(ox, oz) : Math.hypot(Math.max(ox, 0), Math.max(oz, 0)) + Math.min(Math.max(ox, oz), 0)
  }
  // The first metre of travel (to 2 cm) at which the body's reach touches (x, z), on the bicycle's path: the rear axle
  // on a circle of radius 1/k about a centre to the left (k > 0), the body turning with it.
  const firstTouch = (x: number, z: number, k: number, dir: number, touches: (lx: number, lz: number) => boolean): number => {
    for (let s = 0.02; s <= 14; s += 0.02) {
      const phi = k * s * dir
      const ax = k === 0 ? 0 : (Math.cos(phi) - 1) / k, az = -axle + (k === 0 ? s * dir : Math.sin(phi) / k)
      const fx = -Math.sin(phi), fz = Math.cos(phi)
      const dx = x - (ax + fx * axle), dz = z - (az + fz * axle)
      if (touches(dx * fz - dz * fx, dx * fx + dz * fz)) return s
    }
    return Infinity
  }
  const rng = createRng(4242)
  let touched = 0, squareOnly = 0, lead = 0
  for (let n = 0; n < 12000; n++) {
    const kind = rng()
    const k = kind < 0.15 ? 0 : kind < 0.5 ? (rng() < 0.5 ? -fullLock : fullLock) : (rng() * 2 - 1) * fullLock
    const dir = n % 4 === 0 ? -1 : 1
    const x = (rng() * 2 - 1) * 9, z = (rng() * 2 - 1) * 10
    if (box(x, z, REACH) < REACH + 0.02) continue // already within reach: the contact's, not the sensing's
    const gap = m.call('corridorGap', dir * z, -x, CAR.halfWidth, CAR.halfLength, k, -dir * axle) as number
    const first = firstTouch(x, z, k, dir, (lx, lz) => box(lx, lz, REACH) < REACH)
    if (first < Infinity) {
      touched++
      // Seen. The reading is the travel to the footprint's front, which the body's reach leads by REACH (by more
      // metres of travel along the inside of a turn, where the body moves slower than its rear axle): never by as
      // much as half the standoff the kernel stops a car at.
      assert.ok(gap >= 0 && gap <= first + KERNEL.standoff / 2, `lock ${k.toFixed(3)} ${dir > 0 ? 'on' : 'back'}: the reach touches (${x.toFixed(2)}, ${z.toFixed(2)}) after ${first.toFixed(2)} m, the path reads ${gap}`)
      lead = Math.max(lead, gap - first)
    } else if (gap < 0 && firstTouch(x, z, k, dir, (lx, lz) => Math.abs(lx) < CAR.halfWidth + REACH && Math.abs(lz) < CAR.halfLength + REACH) < Infinity) {
      squareOnly++
    }
  }
  // (A square margin of the same size would touch people the path never saw: its front corner swings outside it.)
  t.diagnostic(`${touched} points touched, each seen first; the reach led the reading by at most ${lead.toFixed(2)} m; ${squareOnly} more would be touched, unseen, by a square margin`)
  assert.ok(touched > 1000 && squareOnly > 0, `${touched} points touched, ${squareOnly} more only by a square margin`)
})

test('a car is told of the person about to walk into its path, and not of one walking into its side', () => {
  const car: Driven = { x: 122, z: 100, heading: 0, speed: 5 }
  // 2 m to its right and 6 m ahead: outside the path (the footprint and KERNEL.corridor on each side).
  const off = beside(car, 2, 6), gap = 6 - CAR.halfLength
  const walk = (lx: number, lz: number, speed = 1.4) => { const d = beside({ ...car, x: 0, z: 0 }, lx, lz); return { x: d.x * speed, z: d.z * speed } }
  assert.equal(meet(car, off).ahead, Infinity, 'standing beside the path: not in it')
  const inward = meet(car, off, 1, walk(-1, 0))
  assert.ok(Math.abs(inward.ahead - gap) < 0.05, `walking in at 1.4 m/s: told of them where their walk will have them, ${inward.ahead} m ahead (${gap})`)
  assert.equal(meet(car, off, 1, walk(1, 0)).ahead, Infinity, 'walking away: not told')
  assert.equal(meet(car, off, 1, walk(-1, 0, 0.1)).ahead, Infinity, 'drifting in at 0.1 m/s: not a walk')
  // Reversing, the same behind it.
  const backing: Driven = { ...car, speed: -5 }
  const behind = meet(backing, beside(backing, 2, -6), 1, walk(-1, 0))
  assert.ok(Math.abs(behind.behind - gap) < 0.05 && behind.ahead === Infinity, `reversing: ${behind.behind} m behind, ${behind.ahead} ahead`)
  // Walking at its side, level with the body: their walk leads into the footprint itself, which is theirs to wait
  // for (below) and no reason for the car to stop dead.
  assert.equal(meet(car, beside(car, 2, 0), 1, walk(-1, 0)).ahead, Infinity, 'walking into its flank: no hold on the car')
})

test('a car whose route is known is told of the person standing round the corner it turns next', () => {
  // Straight wheels, a right turn of 5 m radius starting 4 m ahead and 6 m long. Someone stands where the car's
  // centre will be 3 m into the turn: off the straight path, on the turn.
  const car: Driven = { x: 122, z: 100, heading: 0, speed: 5 }, route = { lead: 4, curvature: -0.2, length: 6 }
  const start = after({ ...car, speed: 1 }, route.lead)
  const onTurn = (s: number) => {
    const phi = route.curvature * s, axle = CAR.wheelbase / 2
    const ax = (Math.cos(phi) - 1) / route.curvature, az = -axle + Math.sin(phi) / route.curvature
    return beside(start, ax - Math.sin(phi) * axle, az + Math.cos(phi) * axle)
  }
  const at = onTurn(3)
  const want = route.lead + corridorDistance(at.x, at.z, start.x, start.z, start.heading, route.curvature, 1)
  assert.ok(Number.isFinite(want) && want > route.lead && want < route.lead + 3)
  assert.equal(meet(car, at).ahead, Infinity, 'with no route, the straight wheels do not show them')
  const told = meet({ ...car, route }, at)
  assert.ok(Math.abs(told.ahead - want) < 0.05, `told of them ${told.ahead} m on: the ${route.lead} m to the turn and the way round it (${want.toFixed(2)})`)
  assert.ok(Math.abs(meet({ ...car, route, passage: true }, at).ahead - want) < 0.05, 'a car that passes through people is told alike')
  // Not of anyone past the turn's end, nor reversing (a route is the way on), nor with a route that is not one.
  const past = onTurn(route.length + 4)
  assert.equal(meet({ ...car, route }, past).ahead, Infinity, 'past the end of the turn: not this reading\'s')
  const backing = meet({ ...car, speed: -5, route }, at)
  assert.ok(backing.ahead === Infinity && backing.behind === Infinity, 'reversing: the route is not read')
  assert.equal(meet({ ...car, route: { ...route, length: 0 } }, at).ahead, Infinity, 'a turn of no length is no turn')
  assert.equal(meet({ ...car, route: { ...route, lead: NaN } }, at).ahead, Infinity, 'a route that is not finite is no route')
})

test('nobody steps into the path of a car that could not stop for them: they wait at its edge, untouched, and walk on once it has gone by', () => {
  // Pedestrian 1, set down on a sidewalk, walks south along x = 126.7 at about 1 m/s (no car: the free walk). A car
  // driven east at 5 m/s along z = 141 crosses their way, its centre at their line `cross` seconds in. The test drives
  // it: it does not brake for anyone, as a car too near to stop cannot.
  const TICKS = 720, cross = 8, line = 141
  const run = (car?: (t: number) => Driven) => {
    const host = new CrowdHost(256)
    host.place(1, 125.8, 150, 0)
    const s = host.state
    const z: number[] = []
    let clear = Infinity, waited = 0, kick = 0
    for (let n = 1; n <= TICKS; n++) {
      const now = car?.((n - 1) / 60)
      host.step({ ...input(n, 1 / 60, n / 60), cars: now ? [packed(now)] : [] })
      z.push(s.pos[6])
      kick = Math.max(kick, Math.hypot(s.brain[16 + 4], s.brain[16 + 5]))
      if (now) clear = Math.min(clear, clearOf(now, s.pos[4], s.pos[6]))
      if (s.pose[7] === ACTIVITY.waiting) waited++
    }
    return { z, clear, waited, kick, x: s.pos[4] }
  }
  const free = run()
  assert.ok(Math.abs(free.x - 126.7) < 0.3 && free.z[cross * 60] > line + 0.5 && free.z[cross * 60] < line + 1.4 && free.z[TICKS - 1] < line - 1.5, `the free walk is in the car's way as it crosses: z ${free.z[cross * 60].toFixed(2)} then, ${free.z[TICKS - 1].toFixed(2)} at the end`)
  const driven = (passage: boolean) => (t: number): Driven => ({ x: free.x + 5 * (t - cross), z: line, heading: Math.PI / 2, speed: 5, passage })
  const held = run(driven(false))
  assert.ok(held.clear > 0.5, `never nearer the body than ${held.clear.toFixed(2)} m (their reach is ${REACH})`)
  assert.equal(held.kick, 0, 'no stagger')
  assert.ok(held.waited >= 30, `they waited for it (${held.waited} ticks)`)
  assert.ok(held.z[cross * 60] > line + CAR.halfWidth + 0.5, `and stood clear of its side as it crossed: z ${held.z[cross * 60].toFixed(2)}`)
  assert.ok(held.z[TICKS - 1] < line - 0.5 && held.z[TICKS - 1] > free.z[TICKS - 1] + 0.5, `then walked on, behind the free walk: z ${held.z[TICKS - 1].toFixed(2)} against ${free.z[TICKS - 1].toFixed(2)}`)
  // A car that passes through people holds nobody: the walk is the free walk, to the bit.
  assert.deepEqual(run(driven(true)).z, free.z)
})

test('over a generated region\'s window, the corner read from the window\'s uniforms steps the crowd to the bit as the corner baked in', async () => {
  // A region's crowd reads its window's corner from four uniforms (crowdCompute.ts WindowMode 'uniform'), so the window
  // can move without a compile; a window that does not move must walk everyone exactly as the module that bakes it did.
  const { generateLakefront, ZONE } = await import('../01_Initialize_World/lakefront.ts')
  const { packOf } = await import('../01_Initialize_World/lakefrontPack.ts')
  const { layoutOf, RegionPlaces, regionStart } = await import('../01_Initialize_World/region/regionWorld.ts')
  const { regionPlacement } = await import('../01_Initialize_World/region/placement.ts')
  const { streetGridOf, lotInWindow } = await import('../01_Initialize_World/region/streets.ts')
  const { workplacesAt } = await import('../01_Initialize_World/interiors.ts')
  const map = generateLakefront(1337, 64)
  let roomsSeen = 0
  for (const zone of [ZONE.metropolis, ZONE.northRidge]) {
    const pack = packOf(map, zone)
    const layout = layoutOf(pack)
    const placement = regionPlacement(pack, layout, 1337)!
    const start = regionStart(pack, layout, new RegionPlaces(pack, layout), placement)
    const streets = streetGridOf(pack, layout.offset, start)!
    assert.ok(streets.originX > 1000 && streets.originZ > 1000, 'a corner far from the city\'s')
    const rooms = workplacesAt(placement.workplaces)
    roomsSeen += placement.workplaces.filter((l) => lotInWindow(streets, l.k, l.m)).length
    const baked = new CrowdHost(384, null, streets, rooms, { windowMode: 'const' })
    const read = new CrowdHost(384, null, streets, rooms)
    assert.notEqual(read.js, baked.js, 'two modules')
    assert.ok(/ORIGIN/.test(read.js))
    const bits = (h: InstanceType<typeof CrowdHost>) => ['pos', 'vel', 'pose', 'brain'].map((k) => [...new Uint32Array(h.state[k as 'pos'].slice().buffer)])
    assert.deepEqual(bits(read), bits(baked), 'the spawn places everyone alike')
    // Two huddles in the hash grid's margins (within 6.5 m outside the window's west and east edges, three 2 m columns
    // by eight rows 0.6 m apart): a grid corner read wrong, even by whole cells, would fold their columns into its
    // clamped edge cells and the two crowds would part at the first step.
    let agent = 1
    for (const x0 of [streets.originX - 5.5, streets.originX + 640.5]) {
      for (let c = 0; c < 3; c++) {
        for (let r = 0; r < 8; r++) {
          const x = x0 + 2 * c, z = streets.originZ + 100 + 0.6 * r
          baked.place(agent, x, z, 0); read.place(agent, x, z, 0); agent++
        }
      }
    }
    const huddled = { ...input(1, 1 / 30, 1 / 30, []), player: { x: start.x, z: start.z, heading: 0, speed: 0, visible: true } }
    baked.step(huddled); read.step(huddled)
    assert.deepEqual(bits(read), bits(baked), 'the huddles in the margins, one step on')
    // Cars on the window's streets: the sensing, the dodge and the contact run in the same frame.
    const cx = streets.originX + 6 * 40, cz = streets.originZ + 8 * 40
    for (let n = 2; n <= 240; n++) {
      const cars = [{ x: cx + n * 0.15, z: cz + 2, heading: Math.PI / 2, speed: 9 }, { x: cx - 2, z: cz + 80 - n * 0.1, heading: Math.PI, speed: 6 }]
      const dt = n % 7 === 0 ? 0.1 : 1 / 30
      baked.step({ ...input(n, dt, n / 30, cars), player: { x: start.x, z: start.z, heading: 0, speed: 0, visible: true } })
      read.step({ ...input(n, dt, n / 30, cars), player: { x: start.x, z: start.z, heading: 0, speed: 0, visible: true } })
    }
    assert.deepEqual(bits(read), bits(baked), `zone ${zone}: everyone to the bit after 240 steps`)
    assert.deepEqual(read.readout!.stats, baked.readout!.stats)
    // Not a crowd standing still: people walked, inside the window.
    const p = read.state.pos
    let moved = 0
    for (let i = 1; i < 384; i++) {
      const x = p[4 * i], z = p[4 * i + 2]
      assert.ok(x >= streets.originX - 6.5 && x <= streets.originX + 646.5 && z >= streets.originZ - 6.5 && z <= streets.originZ + 646.5, `agent ${i} in the window`)
      if (read.state.vel[4 * i + 3] > 0.5) moved++
    }
    assert.ok(moved > 200, `${moved} walking`)
  }
  assert.ok(roomsSeen > 0, 'the windows hold workplaces: the commute and the rooms ran too')
})

test('two hosts stepped alike agree to the bit, and a host inside the realm primes SimCore like the GPU', async () => {
  const a = new CrowdHost(256), b = new CrowdHost(256)
  for (let n = 1; n <= 40; n++) {
    const cars = [{ x: 200 + n * 0.2, z: 205.8, heading: Math.PI / 2, speed: 12 }]
    a.step(input(n, 1 / 60, n / 60, cars))
    b.step(input(n, 1 / 60, n / 60, cars))
  }
  assert.deepEqual([...a.state.pos], [...b.state.pos])
  assert.deepEqual([...a.state.brain], [...b.state.brain])
  assert.ok(a.readout!.stats.crossing + a.readout!.stats.waiting >= 0)
  let host: InstanceType<typeof CrowdHost> | null = null
  const core = await SimCore.create(
    { seed: 11, cars: 2, agents: 256, boxes: [], furniture: { lamps: [], trees: [], signals: [] }, spawn: { x: -600, z: 0 }, debug: false },
    async (agents, grid, streets, rooms) => (host = new CrowdHost(agents, grid, streets, rooms)),
  )
  assert.ok(host !== null && (host as InstanceType<typeof CrowdHost>).readout !== null)
  const poses = new Float32Array(2 * 28)
  let st = core.step({ dt: 1 / 60, foot: { x: 0, z: 0, heading: NaN }, drive: { steer: 0, fwd: 0, back: 0, handbrake: false }, cmds: [] }, poses)
  for (let n = 0; n < 10; n++) st = core.step({ dt: 1 / 60, foot: { x: 0, z: 0, heading: NaN }, drive: { steer: 0, fwd: 0, back: 0, handbrake: false }, cmds: [] }, poses)
  assert.equal(core.halted, false)
  assert.ok(st.crowd.ageMs !== null && st.crowd.ageMs >= 0 && st.crowd.ageMs < 100)
  assert.ok(st.crowdFrame instanceof Float32Array)
})
