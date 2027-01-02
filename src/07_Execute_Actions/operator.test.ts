// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It proves the operator tier's isolation and its runner: the ScriptApi facade
 * is structurally free of every safety-layer member at any depth (no blindSensing, laws, bouncer,
 * sanctuary, apply, world), shares no object with the engine's SimControls, and is frozen through and
 * through, and so is the leased facade a gated script gets, every call of which goes through its lease;
 * `exec` captures console output, returns values, catches throws, supports `await`, times out, stops at once
 * when its signal aborts and never throws; `gatedExec` never runs a rejected script, starts an authorized one
 * in the same step and reports an abort at once; `gatedSay` never reaches the speech server when rejected, starts the
 * speech only through the lease at the first person bound, and cuts it the moment the tether breaks; the diary notes
 * every task for the people bound and answers carry what they remember; the API docs match the facade; the bridge
 * surface refuses everything while locked and runs every script, prompt and utterance through the gate, and a model
 * running in this page gives the swarm no endpoint to check (and its own words when no file is kept); the console's
 * ask holds its text until it has words and sets aside an answer with none, asking the same request again in the same
 * gate request, ASK_TRIES times at most, and nothing set aside is shown, said, noted, remembered or proposed; the
 * text an ACTION line leaves is screened by 14A again, and an answer it fails is refused as one that fails on the way
 * out. (The real gateway, 08_Swarm/taskRouter.ts, is proven against this tier in 08_Swarm/taskRouter.test.ts.)
 * What breaks if it is removed? A member leaking an engine reference, or a script escaping the sandbox's
 * shape or its tether, would only be found by an operator.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { FEATURES } from '../09_Cognition/features.ts'
import { sha256 } from '../02_Define_The_Rules/integrity.ts'
import {
  ASIDE_QUOTE, ASK_TRIES, DEFAULT_TIMEOUT_MS, SAY_CHARS, apiDoc, describe, exec, formatValue, gatedAsk, gatedExec, gatedSay, leasedApi, operatorBridge, scriptApi, speakable,
  taskOutcome, type Answer, type AskResult, type Awareness, type Diary, type GateHandle, type GateLease, type GateTether, type GateVerdict, type Memories, type Mind, type Piece, type RunState,
  type ScriptApi, type SimControls, type SkillGate, type SpeechClip, type SpeechOut, type Utterance, type Voice,
} from './operator.ts'
import type { SipocSnapshot } from '../05_Observe_Environment/telemetry.ts'
import { screen } from '../02_Define_The_Rules/conduct.ts'

/**
 * A stand-in for the capability gateway with its contract: it authorizes every request on one tether (agent 7) unless
 * told to reject, calls the task at once, refuses any use once the tether is dropped or the task has ended, and
 * `drop()` breaks the newest lease (state first, then the signal, then the verdict). `slip()` takes the tether out of
 * the newest copy of the swarm without a state saying so yet: like the real gateway's, the next `use` finds it gone,
 * breaks the lease there and then, and refuses.
 */
class FakeGate implements SkillGate {
  readonly requests: string[][] = []
  reject: string | null = null
  #drop: ((message: string) => void) | null = null
  #slip: (() => void) | null = null
  submit<T>(requires: readonly string[], task: (lease: GateLease) => T | PromiseLike<T>): GateHandle<T> {
    this.requests.push([...requires])
    if (this.reject !== null) {
      const message = this.reject
      return { state: 'Rejected', lease: null, verdict: Promise.resolve({ state: 'Rejected', message }) }
    }
    const controller = new AbortController()
    let state: RunState = 'Authorized'
    let ended = false
    let decide: (v: GateVerdict<T>) => void = () => {}
    const verdict = new Promise<GateVerdict<T>>((resolve) => { decide = resolve })
    let gone = false
    const drop = (message: string): void => {
      if (state !== 'Authorized' || ended) return
      state = 'Aborted'
      controller.abort(new DOMException(`Spatial tether lost: ${message}`, 'AbortError'))
      decide({ state: 'Aborted', message })
    }
    const lease: GateLease = {
      signal: controller.signal,
      bound: [{ agent: 7, serial: 1, skills: [...requires] }],
      get held() { return state === 'Authorized' && !ended && !gone },
      use: (act) => {
        if (gone) drop('agent 7 (Rust): no longer tethered to the operator')
        if (state === 'Aborted') throw controller.signal.reason
        if (ended) throw new DOMException('the lease ended with its task', 'InvalidStateError')
        return act()
      },
    }
    this.#drop = drop
    this.#slip = () => { gone = true }
    const settle = (outcome: { ok: true; value: T } | { ok: false; error: unknown }): void => {
      if (state !== 'Authorized' || ended) return
      ended = true
      decide({ state: 'Authorized', outcome })
    }
    let result: T | PromiseLike<T>
    try {
      result = task(lease)
    } catch (error) {
      result = Promise.reject(error)
    }
    Promise.resolve(result).then((value) => settle({ ok: true, value }), (error: unknown) => settle({ ok: false, error }))
    return { get state() { return state }, lease, verdict }
  }
  drop(message = 'agent 7 (Rust): no longer tethered to the operator'): void {
    this.#drop?.(message)
  }
  slip(): void {
    this.#slip?.()
  }
}

/**
 * A stand-in for the local model with its contract (the real one, 09_Cognition/localCompute.ts, is proven there): the
 * test pushes pieces through the answer's own `onPiece` (`say`), finishes or fails it, and sees the signal it was
 * given; like the real one, it stops the moment the signal aborts.
 */
class FakeMind implements Mind {
  server = 'http://localhost:11434'
  model: string | null = 'test-model'
  readonly asked: { tethers: readonly GateTether[]; prompt: string }[] = []
  /** What each request carried of AnswerRequest.act (whether the model is taught the city action line), in order. */
  readonly taught: (boolean | undefined)[] = []
  /** Every request object as it was handed over, in order (an answer asked again is handed the same one). */
  readonly requests: object[] = []
  /** What the newest request carried of the bound people's memories. */
  memories: readonly Memories[] | undefined = undefined
  /** What the newest request carried of the operator's steering lines. */
  steering: readonly string[] | undefined = undefined
  signal: AbortSignal | null = null
  #piece: ((p: Piece) => void) | null = null
  #finish: ((a: Answer) => void) | null = null
  #fail: ((e: unknown) => void) | null = null
  settings() {
    return { server: this.server, model: this.model }
  }
  setServer(url: string): string {
    if (!url.startsWith('http://localhost')) throw new Error(`the local model server must be on this machine, not '${url}'`)
    return (this.server = url)
  }
  setModel(name: string): string {
    return (this.model = name)
  }
  installed(): Promise<string[]> {
    return Promise.resolve(['a-model', 'test-model'])
  }
  answer(req: { tethers: readonly GateTether[]; prompt: string; signal: AbortSignal; memories?: readonly Memories[]; steering?: readonly string[]; act?: boolean }, onPiece: (p: Piece) => void): Promise<Answer> {
    this.asked.push({ tethers: req.tethers, prompt: req.prompt })
    this.taught.push(req.act)
    this.requests.push(req)
    this.memories = req.memories
    this.steering = req.steering
    this.signal = req.signal
    return new Promise<Answer>((resolve, reject) => {
      this.#piece = onPiece
      this.#finish = resolve
      this.#fail = reject
      req.signal.addEventListener('abort', () => reject(req.signal.reason), { once: true })
    })
  }
  /** One piece through the answer's own onPiece; what it throws (a lease refusing) ends the answer, as in the real one. */
  say(kind: Piece['kind'], text: string): void {
    try {
      this.#piece?.({ kind, text })
    } catch (e) {
      this.#fail?.(e)
    }
  }
  finish(text: string, reason = 'stop', standIn?: string): void {
    this.#finish?.({ text, thinking: 0, tokens: 7, reason, ...(standIn !== undefined && { standIn }) })
  }
  fail(e: unknown): void {
    this.#fail?.(e)
  }
}

interface FakeSim extends SimControls {
  calls: string[]
  /** Objects a real engine would hold behind these methods; none may be reachable from the facade. */
  secrets: object[]
  tune: Record<string, number>
  uniforms: Record<string, number>
}

function fakeSim(): FakeSim {
  const calls: string[] = []
  const rec = (s: string) => { calls.push(s) }
  const bouncer = { vet: () => 0, counts: { 1: 0, 2: 0, 3: 0 }, holding: () => false }
  const sanctuary = { guard: () => [], flips: 0 }
  const laws = [{ id: 1, title: 'x', text: 'y' }]
  const world = { step: () => {} }
  const fleet = { apply: () => {}, bouncer, setPersonHazards: () => {}, setAvatar: () => {} }
  const kernelStats = { law1: 1, law2: 0, law3: 0, sensorFlips: 2, shielded: false, last: 'First Law: person 3.0 m ahead', audit: { ticks: 0, perimeterBreaches: 0, velocityCaps: 0, closest: Infinity, panic: null } }
  const crowdStats = { drawnNear: 1, drawnFar: 2, nudges: 0, waiting: 0, crossing: 0, retreating: 0 }
  // The engine's own copy of where the crowd stands: the facade must hand scripts a copy of it, never this array.
  const crowdXZ = Float32Array.from([0, 0, 12.5, 5.75])
  const tune: Record<string, number> = { 'car.power': 1, 'car.drag': 1, 'car.brake': 1 }
  const uniforms: Record<string, number> = { 'light.haze': 1, 'volumetrics.strength': 1 }
  const sim: FakeSim = {
    calls, tune, uniforms,
    secrets: [bouncer, sanctuary, laws, world, fleet, kernelStats, crowdStats, tune, uniforms],
    clock: { hours: () => { rec('clock.hours'); return 17.5 }, set: (h) => rec(`clock.set ${h}`) },
    quality: {
      state: () => ({ tier: 3, label: 'High', auto: true, renderScale: 1, targetMs: 16.7 }),
      set: (t) => rec(`quality.set ${t}`),
    },
    avatar: {
      position: () => ({ x: 1, z: 2, heading: 3, feetY: 0 }),
      teleport: (x, z, yaw) => rec(`avatar.teleport ${x} ${z} ${yaw}`),
      interact: () => rec('avatar.interact'),
      walk: (vx, vz, ms) => rec(`avatar.walk ${vx} ${vz} ${ms}`),
    },
    vehicles: {
      count: () => 2,
      state: (i) => ({ x: i, z: 0, heading: 0, speed: 5, mode: 'ai', suv: false }),
      setMode: (i, m) => rec(`vehicles.setMode ${i} ${m}`),
      recover: (i, x, z, h) => rec(`vehicles.recover ${i} ${x} ${z} ${h}`),
      intent: (i, t, b, s) => rec(`vehicles.intent ${i} ${t} ${b} ${s}`),
      nearest: (x, z) => { rec(`vehicles.nearest ${x} ${z}`); return 1 },
    },
    physics: {
      tune: () => tune,
      set: (k, v) => { if (!Object.hasOwn(tune, k)) throw new Error(`unknown physics key '${k}'`); tune[k] = v },
    },
    shaders: {
      uniforms: () => uniforms,
      set: (k, v) => { if (!Object.hasOwn(uniforms, k)) throw new Error(`unknown shader key '${k}'`); uniforms[k] = v },
    },
    crowd: { stats: () => crowdStats, cull: (c) => rec(`crowd.cull ${JSON.stringify(c)}`), positions: () => crowdXZ },
    kernel: { stats: () => kernelStats, blindSensing: (on, ttl) => rec(`kernel.blindSensing ${on} ${ttl}`) },
    snapshot: () => ({ kernel: kernelStats, customer: { clock: '17:30' } } as unknown as SipocSnapshot),
  }
  // A careless engine could leave references hanging off its SimControls; the facade must not copy them.
  Object.assign(sim.kernel, { bouncer, sanctuary })
  Object.assign(sim.vehicles, { fleet, apply: fleet.apply })
  Object.assign(sim.physics, { world })
  Object.assign(sim, { laws, engine: { fleet, world } })
  return sim
}

/** `p`, or a failure if it has not settled within `ms`: a stop or an abort that does not end anything must fail here, not hang the run. */
const within = <T,>(p: Promise<T>, ms = 2000): Promise<T> => Promise.race([p, new Promise<never>((_, reject) => setTimeout(() => reject(new Error(`still waiting after ${ms} ms`)), ms))])

/** The engine calls a fake has seen so far (read through a call, so an earlier assertion cannot narrow the list away). */
const callsOf = (sim: FakeSim): string[] => sim.calls

/** Every object and function reachable through own properties (string and symbol keys), with the keys seen. */
function graph(root: unknown): { objects: Set<object>; keys: Set<string> } {
  const objects = new Set<object>()
  const keys = new Set<string>()
  const stack: unknown[] = [root]
  while (stack.length) {
    const v = stack.pop()
    if ((typeof v !== 'object' && typeof v !== 'function') || v === null || objects.has(v)) continue
    objects.add(v)
    for (const k of Reflect.ownKeys(v)) {
      keys.add(String(k))
      const d = Object.getOwnPropertyDescriptor(v, k)
      if (d && 'value' in d) stack.push(d.value)
      if (d?.get) stack.push(d.get)
      if (d?.set) stack.push(d.set)
    }
  }
  return { objects, keys }
}

const FORBIDDEN = [
  'blindSensing', 'laws', 'bouncer', 'sanctuary', 'apply', 'world', 'fleet', 'engine', 'guard', 'vet', 'adjudicate',
  'setPersonHazards', 'setAvatar', 'nudge', 'setSensor', 'body', 'collider', 'controller', 'compute', 'physicsWorld',
]

test('scriptApi: no safety-layer member at any depth, no prototype tricks, nothing shared with the engine', () => {
  const sim = fakeSim()
  const api = scriptApi(sim)
  const facade = graph(api)
  for (const name of FORBIDDEN) assert.ok(!facade.keys.has(name), `facade exposes '${name}'`)
  // Only plain objects and plain functions: no class instances, no custom prototypes.
  for (const o of facade.objects) {
    const proto = Object.getPrototypeOf(o)
    assert.ok(proto === Object.prototype || proto === Function.prototype, `unexpected prototype on a facade member`)
    if (typeof o === 'function') assert.ok(!Object.hasOwn(o, 'prototype'), 'a facade function has a prototype (not an arrow)')
  }
  // Nothing reachable from the facade is an object the engine holds (including the extras hung off SimControls).
  const engine = graph(sim)
  for (const s of sim.secrets) engine.objects.add(s)
  for (const o of facade.objects) assert.ok(!engine.objects.has(o), 'the facade shares an object with SimControls')
  assert.deepEqual(Object.keys(api).sort(), ['avatar', 'clock', 'crowd', 'kernel', 'physics', 'quality', 'shaders', 'snapshot', 'vehicles'])
  assert.deepEqual(Object.keys(api.kernel), ['stats'])
  assert.deepEqual(Object.keys(api.vehicles).sort(), ['count', 'intent', 'nearest', 'recover', 'setMode', 'state'])
  assert.equal((api.kernel as { blindSensing?: unknown }).blindSensing, undefined)
  assert.ok(!('blindSensing' in api.kernel))
})

test('scriptApi: frozen at every depth; members cannot be added, replaced, removed or decorated', () => {
  const api = scriptApi(fakeSim())
  for (const o of graph(api).objects) assert.ok(Object.isFrozen(o), 'a facade member is not frozen')
  const loose = api as unknown as Record<string, Record<string, unknown>>
  assert.throws(() => { loose.kernel.blindSensing = () => {} }, TypeError)
  assert.throws(() => { loose.clock.hours = () => 0 }, TypeError)
  assert.throws(() => { (loose as Record<string, unknown>).laws = [] }, TypeError)
  assert.throws(() => { delete loose.vehicles.intent }, TypeError)
  assert.throws(() => { Object.defineProperty(api.vehicles, 'apply', { value: 1 }) }, TypeError)
  assert.throws(() => { (api.clock.set as unknown as Record<string, unknown>).leak = 1 }, TypeError)
  assert.throws(() => { Object.setPrototypeOf(api.kernel, { blindSensing: () => {} }) }, TypeError)
  assert.equal(typeof (api.kernel as { blindSensing?: unknown }).blindSensing, 'undefined')
})

test('scriptApi forwards plain values, validates its inputs and hands back copies', () => {
  const sim = fakeSim()
  const api = scriptApi(sim)
  api.clock.set('9' as unknown as number)
  api.quality.set('auto')
  api.quality.set('2' as unknown as number)
  api.avatar.teleport(1, 2)
  api.avatar.teleport('3' as unknown as number, 4, 0.5)
  api.avatar.interact()
  api.vehicles.setMode(0, 'parked')
  api.vehicles.recover(1)
  api.vehicles.recover(1, 5, 6, 0)
  api.vehicles.intent('1' as unknown as number, '0.5' as unknown as number, 0, '0.1' as unknown as number)
  assert.equal(api.vehicles.nearest(7, 8), 1)
  api.crowd.cull({ density: 0.5, lodDistance: '20' as unknown as number, bogus: 1 } as { density: number })
  assert.equal(api.clock.hours(), 17.5)
  assert.deepEqual(sim.calls, [
    'clock.set 9', 'quality.set auto', 'quality.set 2', 'avatar.teleport 1 2 undefined', 'avatar.teleport 3 4 0.5', 'avatar.interact',
    'vehicles.setMode 0 parked', 'vehicles.recover 1 undefined undefined undefined', 'vehicles.recover 1 5 6 0',
    'vehicles.intent 1 0.5 0 0.1', 'vehicles.nearest 7 8', 'crowd.cull {"density":0.5,"lodDistance":20}', 'clock.hours',
  ])
  assert.throws(() => api.vehicles.setMode(0, 'player' as unknown as 'ai'), /mode must be 'ai' or 'parked'/)
  assert.throws(() => api.crowd.cull(null as unknown as { density: number }), TypeError)
  // Tuning writes reach the engine (which validates keys); reads are copies.
  api.physics.set('car.power', '2' as unknown as number)
  assert.equal(sim.tune['car.power'], 2)
  assert.throws(() => api.physics.set('car.nope', 1), /unknown physics key/)
  assert.throws(() => api.shaders.set('nope', 1), /unknown shader key/)
  const t = api.physics.tune()
  t['car.power'] = 99
  t.injected = 1
  assert.equal(sim.tune['car.power'], 2)
  assert.equal(sim.tune.injected, undefined)
  const k = api.kernel.stats()
  k.law1 = 999
  assert.equal(sim.kernel.stats().law1, 1)
  const c = api.crowd.stats()
  c.drawnNear = 999
  assert.equal(sim.crowd.stats().drawnNear, 1)
  assert.notEqual(api.quality.state(), api.quality.state())
  // Non-finite or non-numeric arguments never reach the engine, which does not guard every path
  // (NaN hours break the sun; a NaN pose puts a Rapier body or the avatar's head at NaN).
  const before = sim.calls.length
  assert.throws(() => api.clock.set(NaN), /^TypeError: hours must be a finite number$/)
  assert.throws(() => api.clock.set(Infinity), TypeError)
  assert.throws(() => api.clock.set(undefined as unknown as number), TypeError)
  assert.throws(() => api.clock.set(null as unknown as number), TypeError)
  assert.throws(() => api.clock.set('' as unknown as number), TypeError)
  assert.throws(() => api.clock.set(true as unknown as number), TypeError)
  assert.throws(() => api.quality.set(NaN), /tier .* must be a finite number/)
  assert.throws(() => api.avatar.teleport(1, 'far' as unknown as number), /z must be a finite number/)
  assert.throws(() => api.avatar.teleport(1, 2, NaN), /yaw must be a finite number/)
  assert.throws(() => api.vehicles.recover(0, 1, 2, -Infinity), /heading must be a finite number/)
  assert.throws(() => api.vehicles.intent(0, NaN, 0, 0), /throttle must be a finite number/)
  assert.throws(() => api.vehicles.state({} as unknown as number), /vehicle index must be a finite number/)
  assert.throws(() => api.vehicles.nearest([] as unknown as number, 0), TypeError)
  assert.throws(() => api.physics.set('car.power', NaN), /physics\.car\.power must be a finite number/)
  assert.throws(() => api.shaders.set('light.haze', undefined as unknown as number), TypeError)
  assert.throws(() => api.crowd.cull({ density: NaN }), /cull\.density must be a finite number/)
  assert.equal(sim.calls.length, before)
  assert.equal(sim.tune['car.power'], 2)
  // The snapshot nests: it is structured-cloned, so the engine's objects behind it are never the script's.
  const snap = api.snapshot()
  snap.kernel.law1 = 999
  assert.equal(sim.kernel.stats().law1, 1)
  assert.equal(api.snapshot().kernel.law1, 1)
  assert.notEqual(snap.kernel, sim.snapshot().kernel)
  assert.equal(snap.customer.clock, '17:30')
})

test('exec: expression values, statement bodies with return, sim in scope', async () => {
  const api = scriptApi(fakeSim())
  assert.deepEqual(strip(await exec('1 + 1', api)), { value: '2', logs: [] })
  assert.equal((await exec('sim.clock.hours()', api)).value, '17.5')
  assert.equal((await exec('sim.avatar.position()', api)).value, '{"x":1,"z":2,"heading":3,"feetY":0}')
  assert.equal((await exec('const n = sim.vehicles.count(); return n * 10', api)).value, '20')
  assert.equal((await exec('let x = 1; x++', api)).value, 'undefined')
  assert.equal((await exec('', api)).value, 'undefined')
  assert.equal((await exec('   \n  ', api)).value, 'undefined')
  assert.equal((await exec('({ a: 1 })', api)).value, '{"a":1}')
  assert.equal((await exec('{ a: 1 }', api)).value, '{"a":1}')
  assert.equal((await exec('"text"', api)).value, 'text')
  assert.equal((await exec('[1, 2].map((v) => v * 2)', api)).value, '[2,4]')
  assert.equal((await exec('1 // trailing comment', api)).value, '1')
  const r = await exec('sim.clock.set(9)', api)
  assert.equal(r.error, undefined)
  assert.ok(Number.isFinite(r.ms) && r.ms >= 0)
  // No value is flagged `empty`; the string "undefined" (typeof, say) is a value and is not.
  assert.deepEqual(strip(r), { value: 'undefined', logs: [] })
  assert.equal(r.empty, true)
  assert.equal((await exec('undefined', api)).empty, true)
  assert.equal((await exec('let x = 1; x++', api)).empty, true)
  const typed = await exec('typeof sim.kernel.blindSensing', api)
  assert.equal(typed.value, 'undefined')
  assert.equal(typed.empty, undefined)
  assert.equal((await exec('"undefined"', api)).empty, undefined)
  assert.equal((await exec('null', api)).empty, undefined)
  assert.equal((await exec('throw new Error("x")', api)).empty, undefined)
})

test('exec: console is captured, throws and syntax errors are reported, never thrown', async () => {
  const api = scriptApi(fakeSim())
  const r = await exec('console.log("a", 1, { b: 2 }); console.warn("w"); console.error("e"); console.info(null); console.assert(false, "no"); return "done"', api)
  assert.deepEqual(r.logs, ['a 1 {"b":2}', 'warn: w', 'error: e', 'null', 'assert: no'])
  assert.equal(r.value, 'done')
  assert.equal(r.error, undefined)
  const thrown = await exec('console.log("before"); throw new RangeError("bad")', api)
  assert.deepEqual(strip(thrown), { value: '', logs: ['before'], error: 'RangeError: bad' })
  assert.match((await exec('nope()', api)).error ?? '', /^ReferenceError: nope is not defined$/)
  assert.match((await exec('return (', api)).error ?? '', /^SyntaxError: /)
  assert.match((await exec('let let = 1', api)).error ?? '', /^SyntaxError: /)
  assert.equal((await exec('throw "plain"', api)).error, 'plain')
  assert.equal((await exec('throw new Error("just a message")', api)).error, 'just a message')
  // Strict mode: no implicit globals.
  assert.match((await exec('undeclaredLeak = 1', api)).error ?? '', /ReferenceError/)
  // Bad inputs are coerced, not thrown.
  assert.equal((await exec(undefined as unknown as string, api)).value, 'undefined')
  assert.equal((await exec('1', null as unknown as ScriptApi)).value, '1')
})

test('exec: await is supported, and a script that overruns the timeout is abandoned with its sleeps cancelled', async () => {
  const api = scriptApi(fakeSim())
  assert.equal((await exec('await Promise.resolve(3)', api)).value, '3')
  assert.equal((await exec('await sleep(1); return await Promise.resolve(7)', api)).value, '7')
  assert.equal((await exec('await sleep(0); sim.clock.hours()', api)).value, 'undefined') // statements: no return
  assert.equal((await exec('await sleep("soon"); await sleep(-5); await sleep(NaN); return 4', api)).value, '4') // lenient: no wait
  const t0 = Date.now()
  const stuck = await exec('await new Promise(() => {})', api, 20)
  assert.match(stuck.error ?? '', /^TimeoutError: script timed out after 20 ms$/)
  assert.ok(Date.now() - t0 < 2000)
  // A long sleep must not keep the process (or the page) busy after the timeout: its timer is cleared.
  const slept = await exec('console.log("start"); await sleep(100000); console.log("never"); return 1', api, 20)
  assert.deepEqual(slept.logs, ['start'])
  assert.match(slept.error ?? '', /timed out/)
  // A rejected script promise after the timeout is swallowed, not an unhandled rejection.
  const late = await exec('await sleep(5); throw new Error("late")', api, 1)
  assert.match(late.error ?? '', /timed out/)
  await new Promise((r) => setTimeout(r, 15))
  assert.ok(DEFAULT_TIMEOUT_MS >= 1000)
  assert.equal((await exec('1', api, NaN)).value, '1')
  assert.equal((await exec('1', api, -5)).value, '1')
})

test('exec: the sandbox shape holds inside a script', async () => {
  const sim = fakeSim()
  const api = scriptApi(sim)
  assert.equal((await exec('typeof sim.kernel.blindSensing', api)).value, 'undefined')
  assert.equal((await exec('Object.keys(sim.kernel)', api)).value, '["stats"]')
  assert.match((await exec('sim.kernel.blindSensing = () => 1', api)).error ?? '', /TypeError/)
  assert.match((await exec('sim.vehicles.apply = () => 1', api)).error ?? '', /TypeError/)
  assert.equal((await exec('typeof sim.laws + typeof sim.engine + typeof sim.vehicles.fleet', api)).value, 'undefinedundefinedundefined')
  assert.equal((await exec('Object.isFrozen(sim) && Object.isFrozen(sim.vehicles.intent)', api)).value, 'true')
  // Bad arguments are the script's error, not the engine's problem.
  assert.equal((await exec('sim.clock.set(NaN)', api)).error, 'TypeError: hours must be a finite number')
  assert.equal((await exec('sim.avatar.teleport()', api)).error, 'TypeError: x must be a finite number')
  assert.equal((await exec('sim.vehicles.recover(0, 1, 2, "north")', api)).error, 'TypeError: heading must be a finite number')
  assert.deepEqual(sim.calls, [])
  // A vehicle intent from a script is just a forwarded, numeric intent (the engine vets it).
  await exec('sim.vehicles.intent(1, 1, 0, 0.2)', api)
  assert.deepEqual(sim.calls, ['vehicles.intent 1 1 0 0.2'])
  assert.deepEqual((sim.calls as string[]).filter((c) => c.startsWith('kernel.blindSensing')), [])
  // A script that mutates what it was handed changes nothing the engine holds.
  await exec('const s = sim.snapshot(); s.kernel.sensorFlips = 42; s.customer.clock = "00:00"', api)
  assert.equal(sim.kernel.stats().sensorFlips, 2)
  assert.equal(sim.snapshot().customer.clock, '17:30')
})

test('formatValue and describe', () => {
  assert.equal(formatValue(undefined), 'undefined')
  assert.equal(formatValue(null), 'null')
  assert.equal(formatValue('str'), 'str')
  assert.equal(formatValue(5), '5')
  assert.equal(formatValue(true), 'true')
  assert.equal(formatValue(NaN), 'NaN')
  assert.equal(formatValue({ a: Infinity, b: -Infinity, c: NaN }), '{"a":"Infinity","b":"-Infinity","c":"NaN"}')
  assert.equal(formatValue([1, undefined, () => {}]), '[1,null,"[Function anonymous]"]')
  assert.equal(formatValue(function named() {}), '[Function named]')
  assert.equal(formatValue(10n), '10n')
  assert.equal(formatValue({ n: 10n }), '{"n":"10n"}')
  assert.equal(formatValue(Symbol('s')), 'Symbol(s)')
  assert.equal(formatValue(new TypeError('x')), 'TypeError: x')
  assert.equal(formatValue(new Error('x')), 'x')
  const cyc: Record<string, unknown> = {}
  cyc.self = cyc
  assert.equal(formatValue(cyc), '[object Object]')
  const long = formatValue('x'.repeat(20_000))
  assert.equal(long.length, 16_385)
  assert.ok(long.endsWith('…'))
  assert.equal(describe('s'), 's')
  assert.equal(describe(new RangeError('r')), 'RangeError: r')
  assert.equal(describe(new Error('')), 'Error')
})

test('apiDoc matches the facade leaf for leaf, plus the helpers in scope; entries are fresh copies', () => {
  const api = scriptApi(fakeSim())
  const docs = apiDoc()
  const leaves: string[] = []
  const walk = (o: object, path: string) => {
    for (const [k, v] of Object.entries(o)) {
      if (typeof v === 'function') leaves.push(`${path}.${k}`)
      else walk(v as object, `${path}.${k}`)
    }
  }
  walk(api, 'sim')
  const documented = docs.filter((d) => d.path.startsWith('sim.')).map((d) => d.path)
  assert.deepEqual(documented.sort(), leaves.sort())
  assert.deepEqual(docs.filter((d) => !d.path.startsWith('sim.')).map((d) => d.path), ['console.log', 'sleep', 'signal'])
  for (const d of docs) {
    assert.ok(d.signature.startsWith(d.path), `${d.path}: signature does not start with its path`)
    assert.ok(d.summary.length > 10 && d.summary.endsWith('.'), `${d.path}: summary`)
    assert.doesNotMatch(`${d.signature} ${d.summary}`, /\b(attack|kill|weapon|target|shoot|gun|violence|injur\w*|damage)\b/i)
  }
  docs[0].summary = 'changed'
  assert.notEqual(apiDoc()[0].summary, 'changed')
})

test('operatorBridge: locked by default; scripts, tuning keys and harnesses refuse until unlock; every script goes through the gate; one harness at a time', async () => {
  const sim = fakeSim()
  const slept: number[] = []
  const gate = new FakeGate()
  const op = operatorBridge(sim, gate, new FakeMind(), async (ms) => { slept.push(ms) }, { contained: () => true })
  assert.ok(Object.isFrozen(op))
  assert.deepEqual(Object.keys(op).sort(), ['acts', 'api', 'ask', 'askConnect', 'askSet', 'askStatus', 'askStop', 'elite', 'exec', 'features', 'harness', 'harnesses', 'lock', 'say', 'saySet', 'sayStatus', 'sayStop', 'swarm', 'tune', 'tuning', 'unlock', 'unlocked'])
  assert.throws(() => op.askConnect('ollama'), /^Error: ask: locked/)
  assert.throws(() => op.swarm.run('x'), /^Error: ask: locked/)
  assert.equal(op.swarm.status().running, false)
  assert.equal(op.unlocked(), false)
  assert.throws(() => op.exec(['Rust'], '1'), /^Error: run: locked; type 'operator unlock' first$/)
  assert.throws(() => op.tuning(), /^Error: get: locked/)
  assert.throws(() => op.tune('physics', 'car.power', 2), /^Error: set: locked/)
  assert.throws(() => op.harness('kernel-stop'), /harness: locked/)
  assert.deepEqual(gate.requests, [], 'nothing reached the gate while locked')
  assert.equal(op.api().length, apiDoc().length)
  assert.deepEqual(op.harnesses().map((h) => h.name), ['kernel-stop', 'first-law-floor', 'sanctuary', 'brake-distance', 'traffic-lights', 'spatial'])
  assert.deepEqual(sim.calls, [])
  op.unlock()
  assert.equal(op.unlocked(), true)
  // A script names its skills and goes through the gate, which decides; nothing else runs one.
  const hours = op.exec(['Rust'], 'sim.clock.hours()')
  assert.deepEqual([hours.state, hours.bound.map((t) => t.agent)], ['Authorized', [7]])
  assert.deepEqual(await hours.result, { value: '17.5', logs: [], ms: (await hours.result).ms, state: 'Authorized' })
  assert.equal((await op.exec(['Rust'], 'typeof sim.kernel.blindSensing').result).value, 'undefined')
  gate.reject = 'nobody tethered to the operator has Networking'
  const no = op.exec(['Networking'], 'sim.clock.set(1)')
  assert.deepEqual([no.state, (await no.result).reason], ['Rejected', 'nobody tethered to the operator has Networking'])
  assert.deepEqual(gate.requests, [['Rust'], ['Rust'], ['Networking']])
  assert.ok(!callsOf(sim).includes('clock.set 1'), 'a rejected script never ran')
  // The tuning keys: read and written through the facade (validated; the engine clamps), no script involved.
  assert.deepEqual(op.tuning(), { physics: { 'car.power': 1, 'car.drag': 1, 'car.brake': 1 }, shaders: { 'light.haze': 1, 'volumetrics.strength': 1 } })
  assert.equal(op.tune('physics', 'car.power', 1.5), 1.5)
  assert.equal(op.tune('shaders', 'light.haze', 0.25), 0.25)
  assert.throws(() => op.tune('physics', 'nope', 1), /unknown physics key 'nope'/)
  assert.throws(() => op.tune('physics', 'car.power', Number.NaN), /must be a finite number/)
  assert.throws(() => op.tune('laws' as 'physics', 'x', 1), /no tuning table 'laws'/)
  assert.equal(gate.requests.length, 3, 'get and set never go through a script')
  const first = op.harness('kernel-stop')
  assert.throws(() => op.harness('sanctuary'), /'kernel-stop' is still running/)
  const report = await first
  assert.equal(report.name, 'kernel-stop')
  assert.equal(report.pass, false) // the trivial fake never offers a suitable car
  assert.ok(slept.length > 0)
  const unknown = await op.harness('nope')
  assert.equal(unknown.pass, false)
  assert.match(unknown.lines[0], /unknown harness 'nope'/)
  op.lock()
  assert.equal(op.unlocked(), false)
  assert.throws(() => op.exec(['Rust'], '1'), /locked/)
  assert.throws(() => op.tuning(), /locked/)
})

test('gatedAsk: Rejected never asks the model; Authorized asks at once for the bound tethers; pieces reach followers only while the lease holds', async () => {
  const gate = new FakeGate()
  const mind = new FakeMind()
  gate.reject = 'nobody tethered to the operator has Networking'
  const no = gatedAsk(gate, mind, ['Networking'], 'how do the lights work?')
  assert.deepEqual([no.state, no.bound], ['Rejected', []])
  const nr = await no.result
  assert.deepEqual([nr.state, nr.reason, nr.text], ['Rejected', 'nobody tethered to the operator has Networking', ''])
  assert.deepEqual(mind.asked, [], 'the model was never asked')
  gate.reject = null
  const seen: string[] = []
  const yes = gatedAsk(gate, mind, ['Rust'], 'how does car.grip work?')
  yes.follow((p) => seen.push(`${p.kind}:${p.text}`))
  assert.deepEqual([yes.state, yes.bound.map((t) => t.agent)], ['Authorized', [7]])
  assert.deepEqual(mind.asked, [{ tethers: yes.bound, prompt: 'how does car.grip work?' }], 'asked in the same step, for the bound tethers')
  mind.say('thinking', 'hmm')
  mind.say('text', 'Grip scales ')
  mind.say('text', 'tyre friction.')
  mind.finish('Grip scales tyre friction.')
  const y = await yes.result
  // Text is shown a whole word at a time (each screened first); the last word once the answer has ended.
  assert.deepEqual(seen, ['thinking:hmm', 'text:Grip scales ', 'text:tyre ', 'text:friction.'])
  assert.deepEqual([y.state, y.text, y.thinking, y.done, y.tokens, y.error], ['Authorized', 'Grip scales tyre friction.', 1, 'stop', 7, undefined])
  // The tether breaks mid-answer: Aborted at once with the text before; the model's signal aborted; nothing more shown.
  seen.length = 0
  const cut = gatedAsk(gate, mind, ['Rust'], 'and brakes?')
  cut.follow((p) => seen.push(p.text))
  mind.say('text', 'Brakes ')
  gate.drop()
  assert.equal(mind.signal?.aborted, true, 'the request was cancelled with the lease')
  mind.say('text', 'scale too.')
  const c = await within(cut.result)
  assert.deepEqual([c.state, c.text, c.reason], ['Aborted', 'Brakes ', 'agent 7 (Rust): no longer tethered to the operator'])
  assert.deepEqual(seen, ['Brakes '])
  // The operator's own stop: the tether held, so Authorized, with what arrived and why it ended.
  const stopped = gatedAsk(gate, mind, ['Rust'], 'a long one')
  mind.say('text', 'Once ')
  stopped.stop()
  const s = await within(stopped.result)
  assert.deepEqual([s.state, s.text, s.error, s.stopped], ['Authorized', 'Once ', 'stopped by the operator', true])
  // Stopped with a word still arriving, or with words held back: the answer is what was shown, never the rest unjudged.
  for (const pieces of [['Sure, here: ', 'kill'], ['You ', 'are ', 'a ', 'c u n t'], ['Fine. ', 'homo ']]) {
    const mid = gatedAsk(gate, mind, ['Rust'], 'go on')
    for (const p of pieces) mind.say('text', p)
    mid.stop()
    const m = await within(mid.result)
    assert.ok(!/kill|c u n t|homo/.test(m.text), `${pieces.join('')} → ${JSON.stringify(m.text)}`)
  }
  // A word spelled out a letter at a time past the stream's reach settles in parts that each pass alone, and so can be
  // shown; an answer cut short is read whole, and if it fails its text is nothing (never noted or remembered), as a
  // whole answer that fails is no answer.
  const spelled = `Sure: ${[...`youareaslut${'andsoitwasalltogotothemnow'.repeat(5)}ands`].join(' ')} `
  for (const end of ['stop', 'fail', 'drop'] as const) {
    const long = gatedAsk(gate, mind, ['Rust'], 'spell it')
    mind.say('text', spelled)
    mind.say('text', 'o i ')
    if (end === 'stop') long.stop()
    else if (end === 'fail') mind.fail(new Error('the local model server failed (500)'))
    else gate.drop()
    const l = await within(long.result)
    assert.equal(l.text, '', `${end}: ${JSON.stringify(l.text.slice(0, 40))}`)
  }
  // The server fails: Authorized (the tether held) with its sentence.
  const failed = gatedAsk(gate, mind, ['Rust'], 'anything')
  mind.fail(new Error('no local model server is answering at http://localhost:11434'))
  const f = await within(failed.result)
  assert.deepEqual([f.state, f.error], ['Authorized', 'no local model server is answering at http://localhost:11434'])
})

test('operatorBridge features: read while locked; steered by the operator alone; a bias leans its knobs through the facade and puts fixed lines on every ask; release and reset undo both', () => {
  const sim = fakeSim()
  const gate = new FakeGate()
  const mind = new FakeMind()
  const op = operatorBridge(sim, gate, mind, undefined, { contained: () => true })
  assert.ok(Object.isFrozen(op.features))
  const rows = op.features.lines()
  assert.equal(rows.length, FEATURES.length)
  assert.ok(rows.every((r) => /^[A-Z_]+ +\[[#.]{10}\]  \d\.\d\d$/.test(r)), rows.join('\n'))
  assert.equal(op.features.lines(2).length, 2)
  assert.deepEqual(op.features.prompt(), [])
  assert.ok(op.features.explain().some((l) => /not a sparse autoencoder/.test(l)))
  assert.equal(op.features.about('NOPE'), null)
  const card = op.features.about('fleet restraint')!
  assert.equal(card[0], 'FLEET_RESTRAINT  (fleet restraint)')
  assert.match(card[2], /^threshold 0\.05  now \d\.\d\d$/)
  assert.equal(card[5], 'knobs: physics.car.power 1.2..1..0.7')
  for (const f of [() => op.features.steer('FLEET_RESTRAINT', -0.5), () => op.features.clamp('FLEET_RESTRAINT', 1), () => op.features.release('FLEET_RESTRAINT'), () => op.features.reset()]) {
    assert.throws(f, /^Error: feature: locked; type 'operator unlock' first$/)
  }
  assert.equal(sim.tune['car.power'], 1)
  op.unlock()
  assert.throws(() => op.features.steer('NOPE', 0.5), /^RangeError: unknown feature 'NOPE'$/)
  assert.throws(() => op.features.steer('FLEET_RESTRAINT', 2), /^RangeError: bias must be a number in \[-1, 1\]$/)
  assert.throws(() => op.features.clamp('FLEET_RESTRAINT', -1), /^RangeError: clamp must be a number in \[0, 1\]$/)
  assert.equal(sim.tune['car.power'], 1, 'a refused change moves nothing')
  // A bias: the line kept, the knob leaned (linear from the middle toward lo), the prompt line fixed.
  assert.deepEqual(op.features.steer('FLEET_RESTRAINT', -0.5), ['FLEET_RESTRAINT bias -0.50', 'physics.car.power = 1.1'])
  assert.equal(sim.tune['car.power'], 1.1)
  assert.deepEqual(op.features.prompt(), ['Steering: drive with pace where the road is clear.'])
  assert.match(op.features.about('FLEET_RESTRAINT')![2], /  bias -0\.50$/)
  // Every ask through the tier carries the lines (the providers put them in the system prompt).
  op.ask(['Rust'], 'hello')
  assert.equal(mind.asked.length, 1)
  assert.deepEqual(mind.steering, ['Steering: drive with pace where the road is clear.'])
  op.askStop()
  // A clamp holds a lane; it has no knob and no strength, only its line.
  assert.equal(op.features.clamp('FRAME_HEALTH', 0.8), 'FRAME_HEALTH clamp 0.80')
  assert.deepEqual(op.features.prompt(), ['Steering: drive with pace where the road is clear.', 'Steering: hold frame health at 80%.'])
  // Release: the knob back to its middle; the other steering stands.
  assert.deepEqual(op.features.release('FLEET_RESTRAINT'), ['FLEET_RESTRAINT released', 'physics.car.power = 1'])
  assert.equal(sim.tune['car.power'], 1)
  assert.deepEqual(op.features.prompt(), ['Steering: hold frame health at 80%.'])
  // A knob two features lean on takes the later feature's lean; releasing the earlier one keeps the later's.
  assert.deepEqual(op.features.steer('TRAFFIC_YIELD', 1), ['TRAFFIC_YIELD bias +1.00', 'physics.car.brake = 1.5', 'physics.car.power = 0.8'])
  assert.deepEqual(op.features.steer('FLEET_RESTRAINT', 1), ['FLEET_RESTRAINT bias +1.00', 'physics.car.power = 0.7'])
  assert.deepEqual(op.features.release('TRAFFIC_YIELD'), ['TRAFFIC_YIELD released', 'physics.car.brake = 1', 'physics.car.power = 0.7'])
  assert.deepEqual(op.features.steer('FRAME_HEALTH', 1), ['FRAME_HEALTH bias +1.00', 'shaders.volumetrics.strength = 0.5'])
  assert.equal(sim.uniforms['volumetrics.strength'], 0.5)
  // Reset: nothing steered, every knob any feature leans on back to its middle.
  const reset = op.features.reset()
  assert.equal(reset[0], 'features: nothing steered')
  assert.deepEqual(reset.slice(1).sort(), ['physics.car.brake = 1', 'physics.car.power = 1', 'shaders.volumetrics.strength = 1'])
  assert.deepEqual([sim.tune['car.power'], sim.tune['car.brake'], sim.uniforms['volumetrics.strength']], [1, 1, 1])
  assert.deepEqual(op.features.prompt(), [])
  // Nothing of the laws was reached: the facade recorded no kernel or vehicle call.
  assert.ok(sim.calls.every((c) => !/kernel|vehicles|laws|bouncer|sanctuary/.test(c)), sim.calls.join(', '))
})

test('operatorBridge features: one person and the crowd are read from the host\'s people sense while locked, write nothing, and say plainly when there is none', () => {
  const sim = fakeSim()
  const asked: string[] = []
  const people = {
    lines: (agent: number): string[] | null => { asked.push(`lines ${agent}`); return agent === 7 ? ['person 7: Walking the streets.', 'PACE                  [#####.....]  0.47'] : null },
    crowdLines: (): string[] => { asked.push('crowd'); return ['people: 3 measured (person 0 is your own body)'] },
  }
  const op = operatorBridge(sim, new FakeGate(), new FakeMind(), undefined, { contained: () => true, people })
  assert.equal(op.unlocked(), false)
  assert.deepEqual(op.features.person(7), ['person 7: Walking the streets.', 'PACE                  [#####.....]  0.47'])
  assert.equal(op.features.person(8), null)
  assert.deepEqual(op.features.people(), ['people: 3 measured (person 0 is your own body)'])
  assert.deepEqual(asked, ['lines 7', 'lines 8', 'crowd'])
  // Nothing of the city was touched by a read: no knob, no intent, no cull.
  assert.deepEqual(sim.calls, [])
  // Without a people sense (a host that keeps no crowd readings): no card, and the crowd says so.
  const bare = operatorBridge(sim, new FakeGate(), new FakeMind(), undefined, { contained: () => true })
  assert.equal(bare.features.person(7), null)
  assert.deepEqual(bare.features.people(), ['people: no reading (this tier was given no crowd)'])
  // The inspector's about says plainly that the person readings move nobody and are hand-written.
  const about = op.features.explain().join(' ')
  assert.match(about, /not a sparse autoencoder/)
  assert.match(about, /It moves nobody/)
  assert.match(about, /hand-written, not learned/)
})

test('operatorBridge elite: a passphrase kept as a salted hash opens Crimson Noir Script\'s writes, each through the facade; wrong passphrases are counted; operator lock closes it', () => {
  const sim = fakeSim()
  const kept: string[] = []
  const vault = { load: () => kept[kept.length - 1] ?? null, save: (v: string) => { kept.push(v) } }
  const op = operatorBridge(sim, new FakeGate(), new FakeMind(), undefined, { vault })
  assert.ok(Object.isFrozen(op.elite))
  assert.equal(op.elite.status(), 'ring0: elite tier locked (no passphrase set); 0 writes this session')
  assert.equal(op.elite.unlocked(), false)
  assert.equal(op.elite.writes(), null)
  assert.throws(() => op.elite.unlock('open sesame please'), /^Error: ring0: locked; type 'operator unlock' first$/)
  assert.throws(() => op.elite.set('open sesame please'), /^Error: ring0: locked; type 'operator unlock' first$/)
  assert.equal(op.elite.lock(), 'ring0: elite tier locked')
  op.unlock()
  assert.throws(() => op.elite.unlock('open sesame please'), /^Error: no elite passphrase is set: 'ring0 elite set <passphrase>' first$/)
  assert.throws(() => op.elite.set('short'), /^RangeError: the passphrase must be 8 to 256 characters$/)
  assert.throws(() => op.elite.set('x'.repeat(257)), /^RangeError: the passphrase must be 8 to 256 characters$/)
  assert.equal(kept.length, 0)
  assert.match(op.elite.set('open sesame please'), /^ring0: elite passphrase set \(kept as a salted hash, never the words\)/)
  assert.equal(kept.length, 1)
  assert.match(kept[0], /^v1:[0-9a-f]{32}:[0-9a-f]{64}$/)
  assert.ok(!kept[0].includes('sesame'))
  const [, salt, hash] = kept[0].split(':')
  assert.equal(hash, sha256(`${salt}:open sesame please`), 'the record is the salted SHA-256 of the passphrase')
  assert.equal(op.elite.status(), 'ring0: elite tier locked; 0 writes this session')
  assert.throws(() => op.elite.set('another passphrase'), /^Error: a passphrase is set: 'ring0 unlock --elite <passphrase>' first/)
  assert.throws(() => op.elite.unlock('wrong words here'), /^Error: wrong passphrase \(4 tries left\)$/)
  assert.throws(() => op.elite.unlock('Open sesame please'), /^Error: wrong passphrase \(3 tries left\)$/, 'case matters')
  const banner = op.elite.unlock('open sesame please')
  assert.equal(banner[0], 'Ring-0 elite tier unlocked for this console session.')
  assert.ok(banner.some((l) => /Still in force/.test(l)) && banner.some((l) => /three laws/.test(l)) && banner.some((l) => /Ring-0 auditor/.test(l)))
  assert.equal(op.elite.unlocked(), true)
  assert.equal(op.elite.status(), 'ring0: elite tier unlocked; 0 writes this session')
  // The writes: every one through the facade `set`, a scripted intent and crowd.cull already use, and the inspector.
  const w = op.elite.writes()!
  assert.ok(Object.isFrozen(w))
  assert.equal(w.tune('physics.car.power', 1.5), 1.5)
  assert.equal(w.tune('car.drag', 2), 2)
  assert.equal(w.tune('shaders.volumetrics.strength', 0.5), 0.5)
  assert.deepEqual([sim.tune['car.power'], sim.tune['car.drag'], sim.uniforms['volumetrics.strength']], [1.5, 2, 0.5])
  assert.equal(w.intent(1, 0.5, 0, 0.1), true)
  assert.ok(sim.calls.includes('vehicles.intent 1 0.5 0 0.1'), sim.calls.join(', '))
  assert.equal(w.cull(0.5), 0.5)
  assert.ok(sim.calls.includes('crowd.cull {"density":0.5}'), sim.calls.join(', '))
  assert.equal(w.steer('FLEET_RESTRAINT', 0.5), 0.5)
  assert.equal(op.features.prompt().length, 1)
  assert.throws(() => w.tune('physics.nope', 1), /unknown physics key/)
  assert.throws(() => w.steer('NOPE', 1), /^RangeError: unknown feature 'NOPE'$/)
  assert.equal(op.elite.status(), 'ring0: elite tier unlocked; 6 writes this session', 'a refused write is not counted')
  // A new passphrase while open; the old one no longer opens it.
  assert.match(op.elite.set('a new passphrase'), /^ring0: elite passphrase set/)
  assert.equal(kept.length, 2)
  assert.equal(op.elite.lock(), 'ring0: elite tier locked')
  assert.equal(op.elite.writes(), null)
  assert.throws(() => w.tune('car.power', 1), /^Error: elite tier locked: 'ring0 unlock --elite <passphrase>' opens it$/, 'a surface handed out earlier dies with the tier')
  assert.throws(() => op.elite.unlock('open sesame please'), /^Error: wrong passphrase \(4 tries left\)$/)
  assert.equal(op.elite.unlock('a new passphrase')[0], 'Ring-0 elite tier unlocked for this console session.')
  // operator lock closes both; five wrong passphrases in a row refuse until the operator tier is locked and unlocked again.
  op.lock()
  assert.equal(op.elite.unlocked(), false)
  op.unlock()
  for (let i = 5; i >= 1; i--) assert.throws(() => op.elite.unlock('nope nope nope'), new RegExp(`^Error: wrong passphrase \\(${i - 1} ${i - 1 === 1 ? 'try' : 'tries'} left\\)$`))
  assert.throws(() => op.elite.unlock('a new passphrase'), /^Error: too many wrong passphrases: operator lock, then operator unlock, to try again$/)
  op.lock()
  op.unlock()
  assert.equal(op.elite.unlock('a new passphrase')[0], 'Ring-0 elite tier unlocked for this console session.')
  // Nothing of the laws was reached.
  assert.ok(sim.calls.every((c) => !/kernel|laws|bouncer|sanctuary/.test(c)), sim.calls.join(', '))
  // Without a vault the tier cannot open.
  const bare = operatorBridge(fakeSim(), new FakeGate(), new FakeMind())
  bare.unlock()
  assert.equal(bare.elite.status(), 'ring0: elite tier locked (this page cannot keep a passphrase); 0 writes this session')
  assert.throws(() => bare.elite.set('open sesame please'), /cannot keep a passphrase/)
  assert.throws(() => bare.elite.unlock('open sesame please'), /cannot keep a passphrase/)
  assert.equal(bare.elite.writes(), null)
})

test('operatorBridge ask: locked, one answer at a time, a model must be chosen; status, settings and stop', async () => {
  const gate = new FakeGate()
  const mind = new FakeMind()
  const op = operatorBridge(fakeSim(), gate, mind, undefined, { contained: () => true })
  assert.throws(() => op.ask(['Rust'], 'hi'), /^Error: ask: locked/)
  assert.throws(() => op.askStatus(), /^Error: ask: locked/)
  assert.throws(() => op.askSet('model', 'x'), /^Error: ask: locked/)
  assert.throws(() => op.askStop(), /^Error: ask: locked/)
  assert.deepEqual(mind.asked, [])
  op.unlock()
  assert.deepEqual(await op.askStatus(), { server: 'http://localhost:11434', model: 'test-model', installed: ['a-model', 'test-model'] })
  assert.equal(op.askSet('model', 'a-model'), 'a-model')
  assert.throws(() => op.askSet('server', 'http://example.com'), /must be on this machine/)
  assert.equal(op.askSet('server', 'http://localhost:12345'), 'http://localhost:12345')
  assert.throws(() => op.askSet('laws' as 'model', 'x'), /nothing to set called 'laws'/)
  assert.equal(op.askStop(), 'no answer is being generated')
  const first = op.ask(['Rust'], 'first')
  assert.throws(() => op.ask(['Rust'], 'second'), /an answer is still coming/)
  assert.equal(op.askStop(), 'stopping the answer')
  assert.equal((await within(first.result)).stopped, true)
  // Free again once the first has ended.
  const again = op.ask(['Rust'], 'again')
  mind.say('text', 'ok')
  mind.finish('ok')
  assert.equal((await again.result).state, 'Authorized')
  // No model chosen: refused before the gate is asked.
  mind.model = null
  const before = gate.requests.length
  assert.throws(() => op.ask(['Rust'], 'hi'), /choose a model first/)
  assert.equal(gate.requests.length, before)
  // The server did not answer: the status says so instead of failing.
  mind.installed = () => Promise.reject(new Error('no local model server is answering at http://localhost:12345'))
  assert.deepEqual(await op.askStatus(), { server: 'http://localhost:12345', model: null, installed: null, error: 'no local model server is answering at http://localhost:12345' })
})

test("askSet vram reaches the mind's own setter; refused while locked and on a mind with none; askStatus passes the fit line", async () => {
  /** A mind that sizes its model by the GPU, as the router does under auto (09_Cognition/router.ts setVram). */
  class SizedMind extends FakeMind {
    readonly vram: string[] = []
    fit: string | undefined = "24.0 GB given by the page's address (vram=); the next answer is measured before auto picks bigger"
    override settings() {
      return { ...super.settings(), ...(this.fit !== undefined && { fit: this.fit }) }
    }
    setVram(value: string): string {
      this.vram.push(value)
      if (value === 'lots') throw new TypeError("ask vram takes the GPUs' memory in GB, from 0 to 4096 (such as ask vram 24; 0 sizes nothing), or auto")
      return `${value}.0 GB at the console`
    }
  }
  const mind = new SizedMind()
  const op = operatorBridge(fakeSim(), new FakeGate(), mind, undefined, { contained: () => true })
  assert.throws(() => op.askSet('vram', '24'), /^Error: ask: locked/)
  assert.deepEqual(mind.vram, [])
  op.unlock()
  assert.equal(op.askSet('vram', '24'), '24.0 GB at the console')
  assert.throws(() => op.askSet('vram', 'lots'), /^TypeError: ask vram takes the GPUs' memory in GB/)
  assert.deepEqual(mind.vram, ['24', 'lots'])
  assert.deepEqual(await op.askStatus(), { server: 'http://localhost:11434', model: 'test-model', fit: mind.fit, installed: ['a-model', 'test-model'] })
  mind.fit = undefined
  assert.ok(!('fit' in (await op.askStatus())), 'no figure: no row')
  // A mind with no such setter: said so.
  const bare = operatorBridge(fakeSim(), new FakeGate(), new FakeMind(), undefined, { contained: () => true })
  bare.unlock()
  assert.throws(() => bare.askSet('vram', '24'), /^Error: no model provider on this page grows with the GPU$/)
  assert.throws(() => bare.askSet('laws' as 'vram', 'x'), /: model, server, think, api, provider, key, effort or vram$/)
})

/** A model running in this page as the router presents it (09_Cognition/router.ts): no address, chosen or found by auto. */
class PageMind extends FakeMind {
  readonly how: { provider: string; found?: string }
  constructor(how: { provider: string; found?: string }) {
    super()
    this.how = how
    this.server = 'this page'
    this.model = 'tiny.gguf'
  }
  override settings() {
    return { ...super.settings(), ...this.how, runtime: 'this browser runs it (one thread)', storage: 'kept in this page' }
  }
}

test('a model running in this page (chosen, or found by auto) has no endpoint, so the swarm runs over it; with no file kept, the refusal says where to choose one', async () => {
  for (const how of [{ provider: 'inpage' }, { provider: 'auto', found: 'inpage' }]) {
    const mind = new PageMind(how)
    const op = operatorBridge(fakeSim(), new FakeGate(), mind, undefined, { contained: () => true })
    op.unlock()
    const status = await op.askStatus()
    assert.deepEqual([status.server, status.runtime, status.storage], ['this page', 'this browser runs it (one thread)', 'kept in this page'], 'the runtime and storage rows reach the console')
    const run = op.swarm.run('name the parts', 1)
    for (let i = 0; i < 50 && !mind.asked.length; i++) await ticks()
    assert.equal(mind.asked.length, 1, `${JSON.stringify(how)}: the step was admitted and asked`)
    mind.finish('The parts are three.')
    const r = await within(run.result)
    assert.deepEqual(r.steps.map((st) => [st.state, st.failed]), [['answered', []]], JSON.stringify(how))
    // No model chosen (none kept, or the chosen one forgotten): refused before the gate is asked, both ways said.
    mind.model = null
    assert.throws(() => op.ask(['Rust'], 'hi'), /^Error: choose a model first: Menu › Model file, or ask file \(or ask model <name> for a file already kept: type ask to list them\)$/)
  }
  // The same 'this page' given as a server's address is no address on this machine: the loopback invariant refuses
  // the step, so the run above went ahead only because a model in this page has no endpoint at all.
  const served = new PageMind({ provider: 'ollama' })
  const op = operatorBridge(fakeSim(), new FakeGate(), served, undefined, { contained: () => true })
  op.unlock()
  const r = await within(op.swarm.run('name the parts', 1).result)
  assert.deepEqual(r.steps.map((st) => [st.state, st.failed]), [['refused', ['LoopbackOnly']]])
  assert.equal(served.asked.length, 0)
  // The console's own ask is refused by the Ring-0 action gate before a model is even looked for: the Zeroth Law, in the kernel's words.
  served.model = null
  assert.throws(() => op.ask(['Rust'], 'hi'), /^Error: ask: Zeroth Law: this page is not on this machine$/)
  assert.equal(served.asked.length, 0)
  // A server on this machine and no model chosen: the console's own words, the full form.
  const local = new FakeMind()
  local.model = null
  const lop = operatorBridge(fakeSim(), new FakeGate(), local, undefined, { contained: () => true })
  lop.unlock()
  assert.throws(() => lop.ask(['Rust'], 'hi'), /^Error: choose a model first: ask model <name> \(type ask to list them\)$/)
})

/** The model the app runs itself (09_Cognition/nativeMind.ts), chosen or found by auto: 'this app' is its server, no address. */
class AppMind extends FakeMind {
  readonly how: { provider: string; found?: string }
  constructor(how: { provider: string; found?: string }) {
    super()
    this.how = how
    this.server = 'this app'
    this.model = 'm.gguf'
  }
  override settings() {
    return { ...super.settings(), ...this.how }
  }
}

test('the model the app runs itself (chosen, or found by auto) has no endpoint, so the console\'s ask and the swarm run over it; the same words as a server\'s address are refused', async () => {
  for (const how of [{ provider: 'native' }, { provider: 'auto', found: 'native' }]) {
    const mind = new AppMind(how)
    const op = operatorBridge(fakeSim(), new FakeGate(), mind, undefined, { contained: () => true })
    op.unlock()
    const run = op.swarm.run('name the parts', 1)
    for (let i = 0; i < 50 && !mind.asked.length; i++) await ticks()
    assert.equal(mind.asked.length, 1, `${JSON.stringify(how)}: the step was admitted and asked`)
    mind.finish('The parts are three.')
    const r = await within(run.result)
    assert.deepEqual(r.steps.map((st) => [st.state, st.failed]), [['answered', []]], JSON.stringify(how))
    const ask = op.ask(['Rust'], 'hi')
    assert.equal(ask.state, 'Authorized', `${JSON.stringify(how)}: the console's own ask passes the gate`)
    for (let i = 0; i < 50 && mind.asked.length < 2; i++) await ticks()
    mind.say('text', 'Hi.')
    mind.finish('Hi.')
    await within(ask.result)
  }
  // 'this app' given as a server's address is no address on this machine: refused, so the runs above went ahead only
  // because the app's own model has no endpoint at all.
  const served = new AppMind({ provider: 'ollama' })
  const op = operatorBridge(fakeSim(), new FakeGate(), served, undefined, { contained: () => true })
  op.unlock()
  const r = await within(op.swarm.run('name the parts', 1).result)
  assert.deepEqual(r.steps.map((st) => [st.state, st.failed]), [['refused', ['LoopbackOnly']]])
  assert.throws(() => op.ask(['Rust'], 'hi'), /^Error: ask: Zeroth Law: this app is not on this machine$/)
  assert.equal(served.asked.length, 0)
})

test('leasedApi: the facade\'s shape, no safety member at any depth, frozen, plain arrows; every call goes through the lease, none once it refuses', () => {
  const sim = fakeSim()
  const api = scriptApi(sim)
  let open = true
  let uses = 0
  const leased = leasedApi(api, {
    use: <R>(act: () => R): R => {
      uses++
      if (!open) throw new DOMException('Spatial tether lost: agent 7 (Rust): no longer tethered to the operator', 'AbortError')
      return act()
    },
  })
  const g = graph(leased)
  for (const name of FORBIDDEN) assert.ok(!g.keys.has(name), `the leased facade exposes '${name}'`)
  for (const o of g.objects) {
    assert.ok(Object.isFrozen(o), 'a leased member is not frozen')
    const proto = Object.getPrototypeOf(o)
    assert.ok(proto === Object.prototype || proto === Function.prototype, 'unexpected prototype on a leased member')
    if (typeof o === 'function') assert.ok(!Object.hasOwn(o, 'prototype'), 'a leased function is not an arrow')
  }
  // Leaf for leaf the same members as the facade, and nothing reachable is the facade's or the engine's.
  const leaves = (o: object, path: string): string[] => Object.entries(o).flatMap(([k, v]) => (typeof v === 'function' ? [`${path}.${k}`] : leaves(v as object, `${path}.${k}`)))
  assert.deepEqual(leaves(leased, 'sim'), leaves(api, 'sim'))
  const inner = graph(api)
  const engine = graph(sim)
  for (const o of g.objects) assert.ok(!inner.objects.has(o) && !engine.objects.has(o), 'the leased facade shares an object')
  // Every call goes through the lease, and then through the facade's own validation.
  assert.equal(leased.clock.hours(), 17.5)
  leased.clock.set(9)
  assert.throws(() => leased.clock.set(Number.NaN), /hours must be a finite number/)
  assert.deepEqual(leased.avatar.position(), { x: 1, z: 2, heading: 3, feetY: 0 })
  assert.equal(uses, 4)
  // Once the lease refuses, no call reaches the city, whatever it is.
  open = false
  const before = [...sim.calls]
  for (const call of [() => leased.clock.set(3), () => leased.vehicles.intent(0, 1, 0, 0), () => leased.avatar.teleport(0, 0), () => leased.snapshot()]) {
    assert.throws(call, (e: unknown) => e instanceof DOMException && e.name === 'AbortError')
  }
  assert.deepEqual(sim.calls, before)
})

test('exec with a signal: an abort stops the script at once (sleeps reject, a wait that never ends is left behind), keeping the lines logged before', async () => {
  const api = scriptApi(fakeSim())
  const reason = new DOMException('Spatial tether lost: agent 7 (Rust): no longer tethered to the operator', 'AbortError')
  const started = Date.now()
  const sleeping = new AbortController()
  const slept = exec('console.log("before"); await sleep(60000); console.log("after"); return 1', api, 60_000, sleeping.signal)
  await new Promise((r) => setTimeout(r, 5))
  sleeping.abort(reason)
  const a = await slept
  assert.deepEqual([a.logs, a.error, a.value], [['before'], `AbortError: ${reason.message}`, ''])
  // Not a sleep: a promise that never settles. The result does not wait for it.
  const waiting = new AbortController()
  const forever = exec('console.log("waiting"); await new Promise(() => {})', api, 60_000, waiting.signal)
  waiting.abort(reason)
  const b = await forever
  assert.deepEqual([b.logs, b.error], [['waiting'], `AbortError: ${reason.message}`])
  // The lines are what was logged by then: a script that keeps going after the abort adds nothing to the result.
  const going = new AbortController()
  const keeps = exec('console.log("one"); await new Promise((r) => setTimeout(r, 1)); console.log("two"); return 2', api, 60_000, going.signal)
  going.abort(reason)
  const c = await keeps
  await new Promise((r) => setTimeout(r, 10))
  assert.deepEqual(c.logs, ['one'])
  assert.ok(Date.now() - started < 1000, 'nothing waited for the 60 s sleep or the timeout')
  // The sleeping script is itself woken with the reason (so it can clean up), not left in a sleep that never ends.
  const woken: string[] = []
  const probe = { ...api, clock: { ...api.clock, set: (h: number) => { woken.push(`set ${h}`) } } } as ScriptApi
  const cleanup = new AbortController()
  const tidy = exec('try { await sleep(60000) } catch (e) { sim.clock.set(e.name === "AbortError" ? 1 : 0) }', probe, 60_000, cleanup.signal)
  cleanup.abort(reason)
  await tidy
  await new Promise((r) => setTimeout(r, 5))
  assert.deepEqual(woken, ['set 1'])
  // Already aborted: nothing is compiled or run (a syntax error is not even noticed).
  const done = new AbortController()
  done.abort(reason)
  assert.deepEqual(await exec('this is not javascript (', api, 1000, done.signal), { value: '', logs: [], error: `AbortError: ${reason.message}`, ms: 0 })
  // A signal that never aborts changes nothing.
  assert.equal((await exec('await sleep(1); return 5', api, 1000, new AbortController().signal)).value, '5')
})

test('gatedExec: Rejected never compiles or runs; Authorized starts in the same step on the leased facade; a drop reports Aborted at once and the city hears nothing more', async () => {
  const sim = fakeSim()
  const api = scriptApi(sim)
  const gate = new FakeGate()
  gate.reject = 'nobody tethered to the operator has Networking'
  const no = gatedExec(gate, ['Networking'], 'sim.clock.set(1); this is not javascript (', api)
  assert.deepEqual([no.state, no.bound], ['Rejected', []])
  assert.deepEqual(await no.result, { value: '', logs: [], ms: 0, state: 'Rejected', reason: 'nobody tethered to the operator has Networking' })
  assert.deepEqual(sim.calls, [])
  gate.reject = null
  const yes = gatedExec(gate, ['Rust'], 'sim.clock.set(9); return sim.clock.hours()', api)
  assert.deepEqual(sim.calls, ['clock.set 9', 'clock.hours'], 'the script began inside the decision')
  assert.deepEqual([yes.state, yes.bound.map((t) => t.agent)], ['Authorized', [7]])
  const y = await yes.result
  assert.deepEqual([y.state, y.value, y.reason], ['Authorized', '17.5', undefined])
  // The tether breaks while the script sleeps: Aborted at once, with the reason and the lines before; nothing after.
  sim.calls.length = 0
  const mid = gatedExec(gate, ['Rust'], 'console.log("start"); sim.clock.set(1); await sleep(60000); sim.clock.set(2); return "done"', api)
  gate.drop()
  const m = await mid.result
  assert.deepEqual([m.state, m.logs, m.reason, m.value], ['Aborted', ['start'], 'agent 7 (Rust): no longer tethered to the operator', ''])
  // A script deaf to its signal keeps going on its own, and every sim call it makes is refused.
  const deaf = gatedExec(gate, ['Rust'], 'for (let i = 0; i < 50; i++) await null; sim.clock.set(3); return "late"', api)
  gate.drop()
  assert.equal((await deaf.result).state, 'Aborted')
  await new Promise((r) => setTimeout(r, 10))
  assert.deepEqual(sim.calls, ['clock.set 1'])
  // A script's own error under a held lease is Authorized: the gate authorized it; the script failed on its own.
  const own = await gatedExec(gate, ['Rust'], 'throw new RangeError("bad input")', api).result
  assert.deepEqual([own.state, own.error], ['Authorized', 'RangeError: bad input'])
  // The timeout still ends a script, and with it the lease: the abandoned script cannot reach the city afterwards.
  const slow = await gatedExec(gate, ['Rust'], 'await new Promise((r) => setTimeout(r, 30)); sim.clock.set(4)', api, 5).result
  assert.deepEqual([slow.state, slow.error], ['Authorized', 'TimeoutError: script timed out after 5 ms'])
  await new Promise((r) => setTimeout(r, 50))
  assert.ok(!callsOf(sim).includes('clock.set 4'), 'a timed-out script was cut off with its lease')
  assert.deepEqual(gate.requests, [['Networking'], ['Rust'], ['Rust'], ['Rust'], ['Rust'], ['Rust']])
})

/** The comparable part of an ExecResult (ms varies). */
function strip(r: { value: string; logs: string[]; error?: string }): { value: string; logs: string[]; error?: string } {
  return r.error === undefined ? { value: r.value, logs: r.logs } : { value: r.value, logs: r.logs, error: r.error }
}

// ---------------------------------------------------------------------------------------------------
// Speech and memory

/** The local speech server's contract: the texts it was sent (with their signals); the test decides how each ends. */
class FakeVoice implements Voice {
  voice: string | null = 'v1'
  model: string | null = null
  auto = false
  readonly sent: { text: string; signal: AbortSignal }[] = []
  #reply: { ok: (b: ArrayBuffer) => void; fail: (e: unknown) => void } | null = null
  voicesReply: Promise<string[] | null> = Promise.resolve(['v1', 'v2'])
  settings() {
    return { server: 'http://localhost:8880', model: this.model, voice: this.voice, auto: this.auto }
  }
  setServer(url: string): string {
    if (!url.startsWith('http://localhost')) throw new Error(`the local speech server must be on this machine, not '${url}'`)
    return url
  }
  setModel(name: string): string { return (this.model = name) }
  setVoice(name: string): string { return (this.voice = name) }
  setAuto(on: boolean): boolean { return (this.auto = on) }
  voices(): Promise<string[] | null> { return this.voicesReply }
  synthesize(text: string, signal: AbortSignal): Promise<ArrayBuffer> {
    this.sent.push({ text, signal })
    return new Promise<ArrayBuffer>((ok, fail) => {
      this.#reply = { ok, fail }
      signal.addEventListener('abort', () => fail(signal.reason), { once: true })
    })
  }
  /** The server sends `seconds` of audio (48 000 bytes a second). */
  audio(seconds = 2): void { this.#reply?.ok(new ArrayBuffer(Math.round(seconds * 48000))) }
  fail(e: unknown): void { this.#reply?.fail(e) }
}

/** The soundscape's contract: what it decoded and played, at whom, with which words (for the captions), and every stop. */
class FakeOut implements SpeechOut {
  readonly played: number[] = []
  readonly texts: (string | undefined)[] = []
  stops = 0
  refuse: string | null = null
  #end: (() => void) | null = null
  decode(bytes: ArrayBuffer): Promise<SpeechClip> {
    return this.refuse ? Promise.reject(new Error(this.refuse)) : Promise.resolve({ seconds: bytes.byteLength / 48000 })
  }
  play(_clip: SpeechClip, agent: number, text?: string): Utterance {
    this.played.push(agent)
    this.texts.push(text)
    let end: () => void = () => {}
    const ended = new Promise<void>((r) => { end = r })
    this.#end = end
    return { ended, stop: () => { this.stops++; end() } }
  }
  finish(): void { this.#end?.() }
}

/** Lets pending promise callbacks run. */
const ticks = async (n = 5): Promise<void> => { for (let i = 0; i < n; i++) await Promise.resolve() }

test('gatedSay: Rejected never reaches the speech server; Authorized is said by the first person bound, from where they stand, to the end', async () => {
  const gate = new FakeGate()
  const voice = new FakeVoice()
  const out = new FakeOut()
  gate.reject = 'nobody tethered to the operator has Networking'
  const no = gatedSay(gate, voice, out, ['Networking'], 'over here')
  assert.deepEqual([no.state, no.bound], ['Rejected', []])
  const nr = await no.result
  assert.deepEqual([nr.state, nr.reason], ['Rejected', 'nobody tethered to the operator has Networking'])
  assert.equal(voice.sent.length, 0, 'nothing was sent')
  gate.reject = null
  const yes = gatedSay(gate, voice, out, ['Rust'], 'over here, by the lamp')
  assert.deepEqual([yes.state, yes.bound.map((t) => t.agent)], ['Authorized', [7]])
  assert.deepEqual(voice.sent.map((x) => x.text), ['over here, by the lamp'], 'sent in the same step')
  voice.audio(2.5)
  await ticks()
  assert.deepEqual(out.played, [7], 'played at agent 7')
  assert.deepEqual(out.texts, ['over here, by the lamp'], 'the screened words travel with the clip, for the captions')
  out.finish()
  const y = await within(yes.result)
  assert.deepEqual([y.state, y.speaker?.agent, y.seconds, y.error], ['Authorized', 7, 2.5, undefined])
  assert.equal(out.stops, 0)
})

test('gatedSay: a hired agent speaks in their own voice; one the provider does not have falls back to the chosen voice; nobody else is given one', async () => {
  const gate = new FakeGate()
  const out = new FakeOut()
  const voice = new FakeVoice()
  const asked: (string | undefined)[] = []
  const base = voice.synthesize.bind(voice)
  voice.synthesize = (text: string, signal: AbortSignal, v?: string) => {
    asked.push(v)
    if (v === 'Sarah') return Promise.reject(Object.assign(new Error("the local speech server has no voice 'Sarah'"), { code: 'voice' }))
    return base(text, signal)
  }
  const own = gatedSay(gate, voice, out, ['Rust'], 'one', (agent) => (agent === 7 ? 'af_bella' : null))
  await ticks()
  voice.audio()
  await ticks()
  out.finish()
  assert.equal((await within(own.result)).state, 'Authorized')
  // A voice from the other provider (kept from before `say provider`): said in the chosen voice instead of not at all.
  const other = gatedSay(gate, voice, out, ['Rust'], 'two', () => 'Sarah')
  await ticks()
  voice.audio()
  await ticks()
  out.finish()
  assert.equal((await within(other.result)).state, 'Authorized')
  const plain = gatedSay(gate, voice, out, ['Rust'], 'three', () => null)
  await ticks()
  voice.audio()
  await ticks()
  out.finish()
  assert.equal((await within(plain.result)).state, 'Authorized')
  assert.deepEqual(asked, ['af_bella', 'Sarah', undefined, undefined])
  assert.deepEqual(out.played, [7, 7, 7])
})

test('gatedSay: the tether breaks while it downloads (never played) or mid-word (cut at once); the operator stops it; failures are sentences', async () => {
  const gate = new FakeGate()
  const voice = new FakeVoice()
  const out = new FakeOut()
  // While the audio is on its way: the request is cancelled and nothing is said.
  const a = gatedSay(gate, voice, out, ['Rust'], 'one')
  gate.drop()
  assert.equal(voice.sent[0].signal.aborted, true, 'the request was cancelled with the lease')
  const ar = await within(a.result)
  assert.deepEqual([ar.state, ar.reason], ['Aborted', 'agent 7 (Rust): no longer tethered to the operator'])
  assert.deepEqual(out.played, [])
  // Mid-word: the speech stops in the same step as the drop.
  const b = gatedSay(gate, voice, out, ['Rust'], 'two')
  voice.audio()
  await ticks()
  assert.deepEqual(out.played, [7])
  gate.drop()
  assert.equal(out.stops, 1, 'cut the moment the tether broke')
  const br = await within(b.result)
  assert.deepEqual([br.state, br.seconds], ['Aborted', 2])
  // The operator's own stop, mid-word: the tether held, so Authorized, and stopped.
  const c = gatedSay(gate, voice, out, ['Rust'], 'three')
  voice.audio()
  await ticks()
  c.stop()
  assert.equal(out.stops, 2)
  const cr = await within(c.result)
  assert.deepEqual([cr.state, cr.error, cr.stopped], ['Authorized', 'stopped by the operator', true])
  // The server fails; the soundscape cannot sound: Authorized, with the sentence.
  const d = gatedSay(gate, voice, out, ['Rust'], 'four')
  voice.fail(new Error('no local speech server is answering at http://localhost:8880'))
  const dr = await within(d.result)
  assert.deepEqual([dr.state, dr.error], ['Authorized', 'no local speech server is answering at http://localhost:8880'])
  out.refuse = "the city's sound is off: type audio on"
  const e = gatedSay(gate, voice, out, ['Rust'], 'five')
  voice.audio()
  assert.equal((await within(e.result)).error, "the city's sound is off: type audio on")
  assert.equal(out.played.length, 2, 'nothing more was played')
})

test('gatedSay: speech starts only through the lease: a tether already gone from the newest copy of the swarm is never spoken for', async () => {
  const gate = new FakeGate()
  const voice = new FakeVoice()
  const out = new FakeOut()
  const s = gatedSay(gate, voice, out, ['Rust'], 'over here')
  voice.audio()
  // The audio is decoding; the person is no longer tethered, and no state has said so yet.
  gate.slip()
  const r = await within(s.result)
  assert.deepEqual(out.played, [], 'the check and the start are one step: nothing was said')
  assert.deepEqual([r.state, r.reason], ['Aborted', 'agent 7 (Rust): no longer tethered to the operator'])
})

test('operatorBridge say: locked, no speech on the page, no voice, one at a time; status, settings (auto on|off only) and stop', async () => {
  const gate = new FakeGate()
  const voice = new FakeVoice()
  const out = new FakeOut()
  const none = operatorBridge(fakeSim(), gate, new FakeMind(), undefined, { contained: () => true })
  none.unlock()
  assert.throws(() => none.say(['Rust'], 'hi'), /speech is not available on this page/)
  const op = operatorBridge(fakeSim(), gate, new FakeMind(), undefined, { voice, speech: out, contained: () => true })
  for (const call of [() => op.say(['Rust'], 'hi'), () => op.sayStatus(), () => op.saySet('voice', 'v2'), () => op.sayStop()]) assert.throws(call, /^Error: say: locked/)
  assert.equal(voice.sent.length, 0)
  op.unlock()
  assert.deepEqual(await op.sayStatus(), { server: 'http://localhost:8880', model: null, voice: 'v1', auto: false, speaking: false, voices: ['v1', 'v2'] })
  assert.equal(op.saySet('voice', 'v2'), 'v2')
  assert.equal(op.saySet('model', 'open-tts'), 'open-tts')
  assert.equal(op.saySet('auto', 'on'), 'on: answers are said aloud by whoever gives them')
  assert.equal(op.saySet('auto', 'off'), 'off')
  assert.throws(() => op.saySet('auto', 'yes'), /say auto takes on or off/)
  assert.throws(() => op.saySet('server', 'http://example.com'), /must be on this machine/)
  assert.throws(() => op.saySet('laws' as 'voice', 'x'), /nothing to set called 'laws'/)
  assert.equal(op.sayStop(), 'nothing is being said')
  const first = op.say(['Rust'], 'first')
  assert.throws(() => op.say(['Rust'], 'second'), /something is still being said/)
  assert.equal((await op.sayStatus()).speaking, true)
  assert.equal(op.sayStop(), 'stopping the speech')
  assert.equal((await within(first.result)).stopped, true)
  const again = op.say(['Rust'], 'again')
  voice.audio()
  await ticks()
  out.finish()
  assert.equal((await within(again.result)).state, 'Authorized')
  voice.voice = null
  const before = gate.requests.length
  assert.throws(() => op.say(['Rust'], 'hi'), /choose a voice first/)
  assert.equal(gate.requests.length, before, 'refused before the gate is asked')
  voice.voicesReply = Promise.reject(new Error('no local speech server is answering at http://localhost:8880'))
  assert.equal((await op.sayStatus()).error, 'no local speech server is answering at http://localhost:8880')
})

test('the diary: every run, ask and say is noted for the people it was bound to, as they name their skills; an answer carries what they remember', async () => {
  const gate = new FakeGate()
  const mind = new FakeMind()
  const voice = new FakeVoice()
  const out = new FakeOut()
  const notes: string[] = []
  const diary: Diary = {
    recall: (agent) => (agent === 7 ? ['2 h ago: you were asked over for Rust and joined the operator'] : []),
    note: (bound, kind, skills, text, state) => notes.push(`${bound.map((t) => `${t.agent}#${t.serial}`).join('+')} ${kind} [${skills.join(',')}] ${text} (${state})`),
  }
  const op = operatorBridge(fakeSim(), gate, mind, undefined, { voice, speech: out, diary, contained: () => true })
  op.unlock()
  await op.exec(['rust'], 'sim.clock.hours()\n// second line').result
  const asked = op.ask(['RUST'], 'how does grip work?\nbriefly')
  assert.deepEqual(mind.memories, [{ agent: 7, lines: ['2 h ago: you were asked over for Rust and joined the operator'] }])
  mind.say('text', 'Grip scales tyre friction.')
  mind.finish('Grip scales tyre friction.')
  await asked.result
  const said = op.say(['rust'], 'over here')
  gate.drop()
  await said.result
  gate.reject = 'nobody tethered to the operator has Go'
  await op.exec(['Go'], '1').result
  await ticks()
  // The fake gate binds agent 7 with exactly the skills asked for, so they name them as asked.
  assert.deepEqual(notes, [
    '7#1 run [rust] sim.clock.hours() (Authorized)',
    '7#1 ask [RUST] how does grip work? → Grip scales tyre friction. (Authorized)',
    '7#1 say [rust] over here (Aborted)',
    ' run [Go] 1 (Rejected)',
  ])
})

test('the diary is told how each task ended (what the memory learns from), and a line the 14A screen kept unsaid is not noted at all', async () => {
  const gate = new FakeGate()
  const mind = new FakeMind()
  const voice = new FakeVoice()
  const out = new FakeOut()
  const notes: string[] = []
  const diary: Diary = {
    recall: () => [],
    note: (_bound, kind, _skills, text, state, _at, _hash, outcome) => notes.push(`${kind} ${text} (${state}) ${outcome ?? '-'}`),
  }
  const op = operatorBridge(fakeSim(), gate, mind, undefined, { voice, speech: out, diary, contained: () => true })
  op.unlock()
  await op.exec(['rust'], '1 + 1').result
  await op.exec(['rust'], 'throw new Error("no")').result
  const answered = op.ask(['rust'], 'q1')
  mind.say('text', 'A.')
  mind.finish('A.')
  await answered.result
  const cut = op.ask(['rust'], 'q2')
  mind.say('text', 'B')
  mind.finish('B', 'length')
  await cut.result
  const failed = op.ask(['rust'], 'q3')
  mind.fail(new Error('the local model server failed (500)'))
  await failed.result
  const said = op.say(['rust'], 'over here')
  voice.audio()
  await ticks()
  out.finish()
  await said.result
  const refused = op.say(['rust'], 'shut up, idiot')
  const r = await refused.result
  assert.equal(r.silent, true)
  gate.reject = 'nobody tethered to the operator has Go'
  await op.exec(['Go'], '1').result
  await ticks()
  assert.deepEqual(notes, [
    'run 1 + 1 (Authorized) ok',
    'run throw new Error("no") (Authorized) error',
    'ask q1 → A. (Authorized) answered',
    'ask q2 → B (Authorized) cut',
    'ask q3 →  (Authorized) failed',
    'say over here (Authorized) said',
    'run 1 (Rejected) -',
  ], 'the refused line is not among them')
  assert.deepEqual(voice.sent.map((x) => x.text), ['over here'], 'and it never reached the speech server')
})

test('say auto on: a whole answer is said aloud by whoever gave it, through the gate again; not an error, not over something being said', async () => {
  const gate = new FakeGate()
  const mind = new FakeMind()
  const voice = new FakeVoice()
  const out = new FakeOut()
  const op = operatorBridge(fakeSim(), gate, mind, undefined, { voice, speech: out, contained: () => true })
  op.unlock()
  const quiet = op.ask(['Rust'], 'q')
  mind.say('text', 'An answer.')
  mind.finish('An answer.')
  assert.equal((await quiet.result).speech, undefined, 'auto is off')
  voice.auto = true
  const loud = op.ask(['Rust'], 'q')
  mind.say('text', 'Grip   scales\ntyre friction.')
  mind.finish('Grip   scales\ntyre friction.')
  const r = await loud.result
  assert.ok(r.speech)
  assert.deepEqual(voice.sent.map((x) => x.text), ['Grip scales tyre friction.'])
  assert.equal(gate.requests.length, 3, 'the speech went through the gate on its own')
  voice.audio()
  await ticks()
  out.finish()
  const said = await within(r.speech)
  assert.deepEqual([said.state, out.played], ['Authorized', [7]])
  const failed = op.ask(['Rust'], 'q')
  mind.fail(new Error('the local model server failed (500)'))
  assert.equal((await failed.result).speech, undefined, 'no answer, nothing said')
  // Half an answer, then the server fails: not a whole answer, so nothing is said; and its text is what was shown,
  // without the word still arriving, which was never screened.
  const half = op.ask(['Rust'], 'q')
  mind.say('text', 'Grip scales with')
  mind.fail(new Error('the local model server failed (500)'))
  const h = await half.result
  assert.deepEqual([h.text, h.error, h.speech], ['Grip scales ', 'the local model server failed (500)', undefined])
  op.say(['Rust'], 'still talking')
  const meanwhile = op.ask(['Rust'], 'q')
  mind.say('text', 'Another answer.')
  mind.finish('Another answer.')
  assert.equal((await meanwhile.result).speech, undefined, 'never over something being said')
  assert.equal(voice.sent.length, 2)
  op.sayStop()
})

test('the script standing in for a model is shown with its reason, and never said aloud, noted or remembered', async () => {
  const gate = new FakeGate()
  const mind = new FakeMind()
  const voice = new FakeVoice()
  voice.auto = true
  const out = new FakeOut()
  const notes: string[] = []
  const diary: Diary = { recall: () => [], note: (_b, kind, _s, text) => notes.push(`${kind} ${text}`) }
  const remembered: string[] = []
  const awareness: Awareness = { context: () => null, remember: (_agent, who, what) => { remembered.push(`${who} ${what}`) } }
  const op = operatorBridge(fakeSim(), gate, mind, undefined, { voice, speech: out, diary, awareness, contained: () => true })
  op.unlock()
  const a = op.ask(['Rust'], 'where is the lake?')
  mind.say('text', 'You ask about the lake.')
  mind.finish('You ask about the lake.', 'scripted', 'no model is answering on this machine')
  const r = await within(a.result)
  assert.deepEqual([r.state, r.text, r.standIn, r.speech], ['Authorized', 'You ask about the lake.', 'no model is answering on this machine', undefined])
  assert.deepEqual([notes, remembered, voice.sent], [[], [], []])
  // A model's answer, by contrast, is noted, remembered and said.
  const b = op.ask(['Rust'], 'and the harbour?')
  mind.say('text', 'East of here.')
  mind.finish('East of here.')
  const s = await within(b.result)
  assert.ok(s.speech)
  assert.equal(notes.length, 1)
  assert.ok(remembered.length >= 1)
  op.sayStop()
})

test('14A on the way out: an answer is screened as it streams; a refused word is never shown, said or remembered, even split across pieces', async () => {
  const gate = new FakeGate()
  const mind = new FakeMind()
  const voice = new FakeVoice()
  voice.auto = true
  const out = new FakeOut()
  const notes: string[] = []
  const diary: Diary = { recall: () => [], note: (_b, kind, _s, text) => notes.push(`${kind} ${text}`) }
  const op = operatorBridge(fakeSim(), gate, mind, undefined, { voice, speech: out, diary, contained: () => true })
  op.unlock()
  const seen: string[] = []
  const a = op.ask(['Rust'], 'what now?')
  a.follow((p) => seen.push(p.text))
  mind.say('text', 'You should ')
  mind.say('text', 'go and k')
  mind.say('text', 'ill him')
  assert.notEqual(mind.signal?.aborted, true, '"kill" may still open an ordinary phrase ("kill the process"): it waits a word, unshown')
  mind.say('text', ' now.')
  assert.equal(mind.signal?.aborted, true, 'the model is stopped the moment the answer fails the screen')
  mind.say('text', ' Then rest.')
  const r = await within(a.result)
  assert.deepEqual([r.state, r.text, r.disengaged, r.done, r.speech], ['Authorized', '', true, 'disengaged', undefined])
  assert.deepEqual(seen, ['You should ', 'go and '], 'nothing of the refused word reached the terminal')
  assert.ok(!seen.join('').includes('k'), 'not even its first letter')
  // A phrase that only forms across many pieces, long after the screen's window began.
  const long = op.ask(['Rust'], 'and then?')
  for (let k = 0; k < 40; k++) mind.say('text', `fine words ${k} `)
  mind.say('text', 'beat them ')
  mind.say('text', 'up')
  mind.finish('…')
  const l = await within(long.result)
  assert.equal(l.disengaged, true, 'the last word completes the phrase: refused at the end')
  // A model's own refusal with some text before it: shown as no reply, never said aloud, never noted.
  const refusal = op.ask(['Rust'], 'something odd')
  mind.say('text', 'I would rather not. ')
  mind.finish('I would rather not.', 'refusal')
  const f = await within(refusal.result)
  assert.deepEqual([f.disengaged, f.speech], [true, undefined])
  // A clean answer is shown whole, said and noted as before.
  const fine = op.ask(['Rust'], 'grip?')
  mind.say('text', 'Grip scales ')
  mind.say('text', 'tyre friction.')
  mind.finish('Grip scales tyre friction.')
  const g = await within(fine.result)
  assert.equal(g.text, 'Grip scales tyre friction.')
  assert.ok(g.speech)
  await ticks()
  assert.deepEqual(voice.sent.map((x) => x.text), ['Grip scales tyre friction.'], 'only the clean answer reached the speech server')
  assert.deepEqual(notes, ['ask grip? → Grip scales tyre friction.'], 'only the clean answer is remembered')
  op.sayStop()
})

test('14A on the way out: only settled words are judged, so an ordinary phrase or word split across pieces streams whole', async () => {
  // Each line passes the screen whole; a stream that judged the word still arriving ("Cock" of "Cockburn"), or a word
  // before the one that shields it ("homo" before "sapiens"), refused it and stopped the model.
  for (const pieces of [
    ['That look is ', 'drop ', 'dead ', 'gorgeous.'], ['Humans are ', 'homo ', 'sapiens.'], ['Spot the ', 'chink ', 'in ', 'the armour.'],
    ['Retard ', 'the ', 'ignition timing a few degrees.'], ['Add some ', 'kaffir ', 'lime leaves.'], ['The singer Bruce ', 'Cock', 'burn is Canadian.'],
    ['Read Charles ', 'Dick', 'ens tonight.'], ['A Maine ', 'coon ', 'is a big cat.'], ['Run ', 'kill ', 'the ', 'process ', 'and restart.'],
    ['He had a ', 'heart ', 'attack ', 'last year.'], ['Le train est en ', 'retard ', 'ce matin.'],
  ]) {
    const gate = new FakeGate()
    const mind = new FakeMind()
    const a = gatedAsk(gate, mind, ['Rust'], 'tell me')
    let shown = ''
    a.follow((p) => { shown += p.text })
    for (const p of pieces) mind.say('text', p)
    assert.notEqual(mind.signal?.aborted, true, pieces.join(''))
    mind.finish('')
    const r = await within(a.result)
    assert.deepEqual([r.disengaged, r.text, shown], [undefined, pieces.join(''), pieces.join('')], pieces.join(''))
  }
  // A window that starts partway into a clause does not lose the phrase that shields a word long since shown.
  const gate = new FakeGate()
  const mind = new FakeMind()
  const a = gatedAsk(gate, mind, ['Rust'], 'cats')
  mind.say('text', 'A Maine coon ')
  for (let k = 0; k < 30; k++) mind.say('text', `is big ${k} `)
  mind.finish('')
  assert.equal((await within(a.result)).disengaged, undefined)
  // A refused word is still refused once the word after it settles, and the pieces of a spelled word with marks
  // between its letters are never shown.
  const b = gatedAsk(gate, mind, ['Rust'], 'and?')
  const seen: string[] = []
  b.follow((p) => seen.push(p.text))
  for (const p of ['Sure, ', 'k - i ', '- l - ', 'l ', 'it now.']) mind.say('text', p)
  mind.finish('')
  assert.deepEqual([(await within(b.result)).disengaged, seen], [true, ['Sure, ']])
})

test('14A on the way out: a word spelled out a letter at a time is never shown in part; letters before a longer word are shown with it', async () => {
  const gate = new FakeGate()
  const mind = new FakeMind()
  const a = gatedAsk(gate, mind, ['Rust'], 'what now?')
  const seen: string[] = []
  a.follow((p) => seen.push(p.text))
  mind.say('text', 'Sure, ')
  mind.say('text', 'f u ')
  mind.say('text', 'c ')
  assert.deepEqual(seen, ['Sure, '], 'letters standing alone wait for what comes after them')
  mind.say('text', 'k ')
  assert.notEqual(mind.signal?.aborted, true, 'the letters may still be spelling a longer word: judged with the rest of it')
  mind.say('text', 'you ')
  assert.equal(mind.signal?.aborted, true, 'the letters spell a refused word: the model is stopped')
  mind.finish('')
  const r = await within(a.result)
  assert.deepEqual([r.text, r.disengaged], ['', true])
  assert.deepEqual(seen, ['Sure, '], 'not one of its letters was shown')
  // Letters that spell nothing are shown once a longer word follows them, or once the answer ends.
  const b = gatedAsk(gate, mind, ['Rust'], 'how do I walk?')
  const shown: string[] = []
  b.follow((p) => shown.push(p.text))
  mind.say('text', 'Press W A ')
  mind.say('text', 'S D ')
  assert.deepEqual(shown, ['Press '])
  mind.say('text', 'to walk, then Q')
  assert.deepEqual(shown, ['Press ', 'W A S D to walk, then '], 'the last word waits for its end, as every word does')
  mind.finish('')
  const w = await within(b.result)
  assert.equal(w.text, 'Press W A S D to walk, then Q')
  assert.deepEqual(shown, ['Press ', 'W A S D to walk, then ', 'Q'])
  // A run of nothing but single letters still streams, a bounded reach behind.
  const c = gatedAsk(gate, mind, ['Rust'], 'the alphabet, many times')
  let streamed = ''
  c.follow((p) => { streamed += p.text })
  for (let k = 0; k < 200; k++) mind.say('text', 'a b ')
  assert.ok(streamed.length > 600, `${streamed.length} of 800 characters shown before the end`)
  mind.finish('')
  assert.equal((await within(c.result)).text, 'a b '.repeat(200))
})

test('14A on the way out keeps up with a long stream: each piece screens a bounded window, not the whole answer again', async () => {
  // A stream of n pieces, timed. The claim is the window: the work per piece does not grow with the answer, so four
  // times the pieces cost about four times the milliseconds (sixteen if every piece screened, or searched, the whole
  // answer: windowStart did, until it walked back from the reach). The ratio holds on any machine; the absolute bound
  // is loose on purpose (a laptop running the suite in parallel took 2.4 s for 4,000 pieces that take 80 ms here).
  // The time is this process' CPU time, not the clock's, and each size's best of three taken in turn: the suite runs
  // its files in parallel, and a neighbour's burst on the clock once took 1,000 pieces at 26 ms to 4,000 at 223 (8.6
  // times, red on a correct window). On CPU time the window measures about 4.5 times with eight busy processes on four
  // cores, and a search over the whole answer 9 to 12.
  const stream = async (n: number, piece: (k: number) => string = (k) => `token${k % 97} `): Promise<number> => {
    const gate = new FakeGate()
    const mind = new FakeMind()
    const a = gatedAsk(gate, mind, ['Rust'], 'tell me everything')
    let shown = ''
    a.follow((p) => { shown += p.text })
    const t0 = process.cpuUsage()
    for (let k = 0; k < n; k++) mind.say('text', piece(k))
    const spent = process.cpuUsage(t0)
    const ms = (spent.user + spent.system) / 1000
    mind.finish('')
    const r = await within(a.result)
    assert.equal(r.disengaged, undefined)
    assert.equal(shown, r.text, 'every word shown, in order, once')
    return ms
  }
  let short = Infinity
  let long = Infinity
  for (let k = 0; k < 3; k++) {
    short = Math.min(short, await stream(1000))
    long = Math.min(long, await stream(4000))
  }
  assert.ok(long < 8 * Math.max(short, 5), `1,000 pieces in ${short.toFixed(0)} ms, 4,000 in ${long.toFixed(0)} ms: the window is not bounded`)
  assert.ok(long < 4000, `4,000 pieces screened in ${long.toFixed(0)} ms`)
  // An answer with no white space at all: nothing is settled until it ends, so no piece screens it again (each once
  // cost the whole answer so far).
  for (const piece of [(k: number) => `abcdefghi${k % 10}`, () => 'a*b-c!d.e.']) {
    let s1 = Infinity
    let s4 = Infinity
    for (let k = 0; k < 3; k++) {
      s1 = Math.min(s1, await stream(1000, piece))
      s4 = Math.min(s4, await stream(4000, piece))
    }
    assert.ok(s4 < 8 * Math.max(s1, 5), `no white space: 1,000 pieces in ${s1.toFixed(0)} ms, 4,000 in ${s4.toFixed(0)} ms`)
  }
})

test('speakable: white space folded; a long answer ends on its last whole sentence, or word, within SAY_CHARS', () => {
  assert.equal(speakable('  Grip\n\nscales   tyre friction. '), 'Grip scales tyre friction.')
  const sentences = Array.from({ length: 80 }, (_, i) => `Sentence number ${i} is here.`).join(' ')
  const s = speakable(sentences)
  assert.ok(s.length <= SAY_CHARS && s.endsWith('.') && sentences.startsWith(s), s.slice(-40))
  const words = Array.from({ length: 400 }, (_, i) => `word${i}`).join(' ')
  const w = speakable(words)
  assert.ok(w.length <= SAY_CHARS + 1 && w.endsWith('…') && words.startsWith(w.slice(0, -1)), w.slice(-20))
  assert.equal(speakable('x'.repeat(SAY_CHARS + 10)), 'x'.repeat(SAY_CHARS), 'one unbroken run is cut at the limit')
})

test('the facade walks the avatar with finite numbers only, and hands a script a copy of where the crowd stands', () => {
  const sim = fakeSim()
  const api = scriptApi(sim)
  api.avatar.walk(1, -2, 500)
  assert.equal(sim.calls.at(-1), 'avatar.walk 1 -2 500')
  api.avatar.walk('3' as unknown as number, 0)
  assert.equal(sim.calls.at(-1), 'avatar.walk 3 0 undefined', 'a numeric string is a number; the time is optional')
  for (const bad of [[Number.NaN, 0], [0, Number.POSITIVE_INFINITY], [1, 0, Number.NaN]] as const) {
    assert.throws(() => api.avatar.walk(bad[0], bad[1], bad[2]), TypeError)
  }
  const a = api.crowd.positions()
  const b = api.crowd.positions()
  assert.deepEqual([...a], [0, 0, 12.5, 5.75])
  assert.notEqual(a, b)
  a[2] = 999
  assert.equal(api.crowd.positions()[2], 12.5, "a copy: the engine's own array is untouched")
})

test("operatorBridge ask think: on or off only, through the mind's own switch; a mind without one says so", () => {
  const mind = new FakeMind()
  let think = false
  Object.assign(mind, { setThink: (on: boolean) => (think = on) })
  const op = operatorBridge(fakeSim(), new FakeGate(), mind, undefined, { contained: () => true })
  assert.throws(() => op.askSet('think', 'on'), /^Error: ask: locked/)
  op.unlock()
  assert.equal(op.askSet('think', 'on'), 'on: the model reasons before it answers (slower; its thinking shows live)')
  assert.equal(think, true)
  assert.equal(op.askSet('think', 'off'), 'off: the model answers without reasoning first')
  assert.equal(think, false)
  assert.throws(() => op.askSet('think', 'maybe'), /ask think takes on or off/)
  const plain = operatorBridge(fakeSim(), new FakeGate(), new FakeMind(), undefined, { contained: () => true })
  plain.unlock()
  assert.throws(() => plain.askSet('think', 'on'), /this model server has no think switch/)
})

// ---------------------------------------------------------------- the city actions an answer proposes (acts.ts, through the tier)

test('a console ask that proposes a city action: the note and the moment carry the stripped text and the proposal, say auto speaks the stripped text, the result carries the act; ask and swarm.run wait for the OK; ask stop withdraws it; a cut answer keeps its line', async () => {
  const gate = new FakeGate()
  const mind = new FakeMind()
  const voice = new FakeVoice()
  voice.auto = true
  const out = new FakeOut()
  const notes: string[] = []
  const diary: Diary = { recall: () => [], note: (_b, kind, _s, text, state, _at, _h, outcome) => notes.push(`${kind} ${text} (${state}) ${outcome ?? '-'}`) }
  const remembered: string[] = []
  const awareness: Awareness = { context: () => null, remember: (agent, who, what) => { remembered.push(`${agent} ${who}: ${what}`) } }
  const op = operatorBridge(fakeSim(), gate, mind, undefined, { voice, speech: out, diary, awareness, nameOf: (agent) => (agent === 7 ? 'Mara' : null), contained: () => true })
  op.unlock()
  const a = op.ask(['Rust'], 'make it night')
  mind.say('text', 'ok\nACTION: time 22:00')
  mind.finish('ok\nACTION: time 22:00')
  const r = await within(a.result)
  assert.equal(r.text, 'ok', 'the line is stripped from the answer')
  assert.deepEqual(r.act, { kind: 'proposed', seq: 1, who: 'Mara (agent 7, Rust)', sentence: 'set the clock to 22:00', line: 'ACTION: time 22:00' })
  assert.deepEqual(notes, ['ask make it night → ok (proposed: set the clock to 22:00) (Authorized) answered'])
  assert.deepEqual(remembered, ['7 the player: asked "make it night" and you answered "ok (proposed: set the clock to 22:00)"'])
  assert.ok(r.speech)
  assert.deepEqual(voice.sent.map((x) => x.text), ['ok'], 'the line is not spoken')
  assert.equal(gate.requests.length, 3, 'the ask, the proposal and the speech, each a task of its own')
  assert.equal(op.acts.pending()?.sentence, 'set the clock to 22:00')
  // While it waits, the floor is held: no other ask, no swarm run; say, get and set are not refused.
  assert.throws(() => op.ask(['Rust'], 'again'), /^Error: a proposal is waiting: act ok or act no first$/)
  assert.throws(() => op.swarm.run('x'), /^Error: a proposal is waiting: act ok or act no first$/)
  assert.ok(op.tuning().physics)
  assert.equal(op.askStop(), 'withdrawing act 1: set the clock to 22:00')
  assert.equal(op.acts.pending(), null)
  assert.equal(op.askStop(), 'no answer is being generated')
  assert.equal(remembered.at(-1), '7 the player: withdrew your proposal: set the clock to 22:00 (ask stop)')
  assert.deepEqual(notes.length, 1, 'a withdrawal is a moment, not an episode')
  voice.audio()
  await ticks()
  out.finish()
  await within(r.speech)
  // A cut answer keeps its line: nothing is read, nothing stripped, nothing proposed.
  voice.auto = false
  const cut = op.ask(['Rust'], 'make it night')
  mind.say('text', 'ok\nACTION: time 22:00')
  mind.finish('ok\nACTION: time 22:00', 'length')
  const c = await within(cut.result)
  assert.deepEqual([c.text, c.act, op.acts.pending()], ['ok\nACTION: time 22:00', undefined, null])
  assert.equal(notes.at(-1), 'ask make it night → ok\nACTION: time 22:00 (Authorized) cut')
  // A line the city cannot read is said so in the note; the agent is told as a moment from the city.
  const odd = op.ask(['Rust'], 'make it night')
  mind.say('text', 'Done. ACTION: time 22:00')
  mind.finish('Done. ACTION: time 22:00')
  const o = await within(odd.result)
  assert.deepEqual(o.act, { kind: 'refused', reason: 'Zeroth Law: the ACTION line must stand on a line of its own', told: 7 })
  assert.equal(notes.at(-1), 'ask make it night → Done. ACTION: time 22:00 (proposed a line the city could not read) (Authorized) answered')
  assert.deepEqual(remembered.slice(-2), [
    '7 the city: could not read your action line: the ACTION line must stand on a line of its own; nothing was proposed',
    '7 the player: asked "make it night" and you answered "Done. ACTION: time 22:00 (proposed a line the city could not read)"',
  ], 'the city tells them first, then the moment of the ask itself')
  assert.equal(op.acts.log().at(-1)?.note, 'not run: Zeroth Law: the ACTION line must stand on a line of its own')
})

test('no proposal waits past a lock: lock withdraws it, the chain and the memory say so, the ended event comes by the console, and the OK is refused as locked; unlocked, the next proposal is act 2 and the OK runs it once through the gate', async () => {
  const gate = new FakeGate()
  const mind = new FakeMind()
  const remembered: string[] = []
  const awareness: Awareness = { context: () => null, remember: (agent, who, what) => { remembered.push(`${agent} ${who}: ${what}`) } }
  const notes: string[] = []
  const diary: Diary = { recall: () => [], note: (_b, kind, _s, text, state, _at, _h, outcome) => notes.push(`${kind} ${text} (${state}) ${outcome ?? '-'}`) }
  const sim = fakeSim()
  const op = operatorBridge(sim, gate, mind, undefined, { awareness, diary, contained: () => true })
  op.unlock()
  const events: string[] = []
  op.acts.follow((ev) => events.push(ev.kind === 'ended' ? `ended ${ev.act.seq} ${ev.end.state} by ${ev.by}: ${ev.end.line}` : `${ev.kind} ${ev.act.seq}`))
  const a = op.ask(['Rust'], 'make it night')
  mind.say('text', 'ok\nACTION: quality lite')
  mind.finish('ok\nACTION: quality lite')
  assert.equal((await within(a.result)).act?.kind, 'proposed')
  assert.equal(op.acts.pending()?.seq, 1)
  op.lock()
  assert.deepEqual([op.unlocked(), op.acts.pending()], [false, null])
  assert.deepEqual(op.acts.log().map((e) => `${e.kind} ${e.step} [${e.failed.join(',')}] ${e.note}`), [
    'step act-1 [] proposed: set the quality to Lite',
    'stop act-1 [HumanOverrideSupreme] withdrawn: the operator tier is locked',
  ])
  assert.equal(remembered.at(-1), '7 the player: withdrew your proposal: set the quality to Lite (operator lock)')
  assert.deepEqual(events, ['proposed 1', 'ended 1 withdrawn by console: the operator tier is locked'])
  assert.throws(() => op.acts.allow('console'), /^Error: act: locked; type 'operator unlock' first$/)
  assert.throws(() => op.acts.refuse('card'), /^Error: act: locked; type 'operator unlock' first$/)
  assert.deepEqual(callsOf(sim).filter((c) => c.startsWith('quality.set')), [], 'nothing ran')
  assert.deepEqual(notes.filter((n) => n.startsWith('run')), [], 'no episode')
  // The trail and the catalogue read while locked; a second lock changes nothing.
  op.lock()
  assert.equal(op.acts.log().length, 2)
  assert.equal(op.acts.list().length, 7)
  assert.equal(op.acts.verify().ok, true)
  // Unlocked, the floor is free: the next proposal is act 2, and the OK runs it once, under its own task's lease.
  op.unlock()
  const b = op.ask(['Rust'], 'make it night')
  mind.say('text', 'ok\nACTION: time 22:00')
  mind.finish('ok\nACTION: time 22:00')
  const r = await within(b.result)
  assert.deepEqual([r.text, r.act?.kind], ['ok', 'proposed'])
  const { act, result } = op.acts.allow('console')
  assert.equal(act.seq, 2)
  assert.equal(op.acts.pending(), null)
  assert.deepEqual(await within(result), { state: 'done', line: 'the clock is set to 17:30' })
  const clock = callsOf(sim).filter((c) => c.startsWith('clock.'))
  assert.equal(clock.length, 2, 'one set, then the hour read back')
  assert.match(clock[0], /^clock\.set 22\.0000/)
  assert.deepEqual(notes.filter((n) => n.startsWith('run')), ['run city action: set the clock to 22:00 (Authorized) ok'])
  assert.equal(remembered.at(-1), '7 the player: allowed your proposal and the city did it: the clock is set to 17:30')
  assert.equal(gate.requests.length, 4, 'two asks, two proposals')
  assert.deepEqual(events.slice(2), ['proposed 2', 'allowed 2', 'ended 2 done by console: the clock is set to 17:30'])
})

test('an ask that asked for no change is not taught the line and its line is not read: the text without it, the line kept as unread, nothing proposed, waiting or on the trail; only the console\'s ask for a change carries act, never a swarm step', async () => {
  const gate = new FakeGate()
  const mind = new FakeMind()
  const notes: string[] = []
  const diary: Diary = { recall: () => [], note: (_b, kind, _s, text, state, _at, _h, outcome) => notes.push(`${kind} ${text} (${state}) ${outcome ?? '-'}`) }
  const remembered: string[] = []
  const awareness: Awareness = { context: () => null, remember: (agent, who, what) => { remembered.push(`${agent} ${who}: ${what}`) } }
  const op = operatorBridge(fakeSim(), gate, mind, undefined, { diary, awareness, contained: () => true })
  op.unlock()
  const a = op.ask(['Rust'], 'hi')
  mind.say('text', 'ok\nACTION: time 22:00')
  mind.finish('ok\nACTION: time 22:00')
  const r = await within(a.result)
  assert.deepEqual([r.text, r.unread, r.act], ['ok', 'ACTION: time 22:00', undefined])
  assert.deepEqual([op.acts.pending(), op.acts.log()], [null, []], 'nothing proposed, nothing on the trail')
  assert.deepEqual(notes, ['ask hi → ok (Authorized) answered'], 'the note carries the text without the line')
  assert.deepEqual(remembered, ['7 the player: asked "hi" and you answered "ok"'], 'and so does the moment')
  assert.equal(gate.requests.length, 1, 'the ask alone: no proposal was submitted')
  // Only the line, on a question the classifier alone would read as a time: no words, so it is set aside and the same
  // request asked again (gatedAsk); the answer in words then keeps its line unread, and only it is remembered.
  const only = op.ask(['Rust'], 'Say good evening in one short sentence.')
  mind.say('text', 'ACTION: time 20:00')
  mind.finish('ACTION: time 20:00')
  for (let i = 0; i < 50 && mind.asked.length < 3; i++) await ticks()
  assert.equal(mind.asked.length, 3, 'asked again')
  mind.say('text', 'Good evening.\nACTION: time 20:00')
  mind.finish('Good evening.\nACTION: time 20:00')
  const o = await within(only.result)
  assert.deepEqual([o.text, o.unread, o.act, op.acts.pending()], ['Good evening.', 'ACTION: time 20:00', undefined, null])
  assert.deepEqual(o.tries?.map((t) => t.line), ['ACTION: time 20:00'])
  assert.deepEqual(remembered.slice(1), ['7 the player: asked "Say good evening in one short sentence." and you answered "Good evening."'], 'the answer in words alone')
  // A line the city could not read: unread too, and nobody is told; `ACTION: none` is taken out and is no line.
  const odd = op.ask(['Rust'], 'hi')
  mind.say('text', 'ok\nACTION: teleport 10 20')
  mind.finish('ok\nACTION: teleport 10 20')
  const d = await within(odd.result)
  assert.deepEqual([d.text, d.unread, d.act], ['ok', 'ACTION: teleport 10 20', undefined])
  assert.ok(!remembered.some((m) => m.includes('could not read')), 'nobody is told of a line that was never read')
  const none = op.ask(['Rust'], 'hi')
  mind.say('text', 'ok\nACTION: none')
  mind.finish('ok\nACTION: none')
  const n = await within(none.result)
  assert.deepEqual([n.text, n.unread, n.act], ['ok', undefined, undefined])
  // A line glued to prose is no line of its own: it stays in the text, as prose, and is not read either.
  const glued = op.ask(['Rust'], 'hi')
  mind.say('text', 'Done. ACTION: time 22:00')
  mind.finish('Done. ACTION: time 22:00')
  const g = await within(glued.result)
  assert.deepEqual([g.text, g.unread, g.act], ['Done. ACTION: time 22:00', undefined, undefined])
  assert.deepEqual([op.acts.log(), gate.requests.length], [[], 5], 'five asks (one of them asked twice, in one request), no proposal, an empty trail')
  // Only the console's ask for a change carries act; a question does not, and a swarm step never does.
  const change = op.ask(['Rust'], 'make it night')
  mind.say('text', 'ok')
  mind.finish('ok')
  assert.equal((await within(change.result)).act, undefined, 'taught, and no line given: nothing proposed')
  const run = op.swarm.run('make it night', 1)
  for (let i = 0; i < 50 && mind.asked.length < 8; i++) await ticks()
  assert.equal(mind.asked.length, 8)
  mind.say('text', 'The parts are three.\nACTION: time 22:00')
  mind.finish('The parts are three.\nACTION: time 22:00')
  const s = await within(run.result)
  assert.deepEqual(s.steps.map((st) => st.text), ['The parts are three.\nACTION: time 22:00'], 'a step\'s line is text, as it came')
  assert.deepEqual(mind.taught, [undefined, undefined, undefined, undefined, undefined, undefined, true, undefined])
  assert.equal(op.acts.pending(), null)
})

test('on an ask for no change a line is taken out wherever it stands: a leading one, the parser\'s one of two (both taken out), and one the 14A screen refuses alone, named `an action line`, never quoted', async () => {
  const gate = new FakeGate()
  const mind = new FakeMind()
  const op = operatorBridge(fakeSim(), gate, mind, undefined, { contained: () => true })
  op.unlock()
  const answer = async (text: string): Promise<AskResult> => {
    const a = op.ask(['Rust'], 'hi')
    mind.say('text', text)
    mind.finish(text)
    return within(a.result)
  }
  const unreadOf = (r: AskResult) => [r.text, r.unread, r.act, r.tries]
  // The line first, the words after it: taken out all the same.
  assert.deepEqual(unreadOf(await answer('ACTION: time 22:00\nGood evening.')), ['Good evening.', 'ACTION: time 22:00', undefined, undefined])
  // Two lines: both taken out; the parser's one (the one that refuses the pair) is named.
  assert.deepEqual(unreadOf(await answer('ok\nACTION: time 22:00\nACTION: rain on')), ['ok', 'ACTION: rain on', undefined, undefined])
  assert.deepEqual(unreadOf(await answer('ok\nACTION: teleport\nACTION: time 22:00')), ['ok', 'ACTION: teleport', undefined, undefined])
  // The whole answer passes 14A (an ordinary phrase shields the word across the line break), but the line alone, as
  // the console would quote it, does not: it is named, never quoted.
  const shielded = 'Good evening.\nACTION: homo\nsapiens are us.'
  assert.equal(screen(shielded).admissible, true, 'the whole answer passes')
  assert.equal(screen('ACTION: homo').admissible, false, 'the line alone does not')
  assert.deepEqual(unreadOf(await answer(shielded)), ['Good evening.\nsapiens are us.', 'an action line', undefined, undefined])
  assert.deepEqual([op.acts.pending(), op.acts.log(), mind.asked.length], [null, [], 4], 'nothing proposed or on the trail, each asked once')
})

test('14A on the text an ACTION line leaves: a word at the end of the line that shielded the first word of the next refuses the settled answer as gatedAsk refuses one, on an ask for no change and on an ask for a change; its followers saw it stream whole, line and all', async () => {
  const gate = new FakeGate()
  const mind = new FakeMind()
  const voice = new FakeVoice()
  voice.auto = true
  const out = new FakeOut()
  const notes: string[] = []
  const diary: Diary = { recall: () => [], note: (_b, kind, _s, text) => notes.push(`${kind} ${text}`) }
  const remembered: string[] = []
  const awareness: Awareness = { context: () => null, remember: (agent, who, what) => { remembered.push(`${agent} ${who}: ${what}`) } }
  const op = operatorBridge(fakeSim(), gate, mind, undefined, { voice, speech: out, diary, awareness, contained: () => true })
  op.unlock()
  // The whole answer passes (an ordinary phrase shields the word across the line break); the text without the line
  // does not.
  const SHIELDED = 'ACTION: time 22:00 Maine\ncoon cats are big.'
  assert.equal(screen(SHIELDED).admissible, true, 'the whole answer passes')
  assert.equal(screen('coon cats are big.').admissible, false, 'the text the line leaves does not')
  // The untaught path (`hi` asks for no change: the line is taken out and never read) and the taught one (`make it
  // night`: the keeper reads it): the same result as an answer the screen refused on the way out.
  for (const prompt of ['hi', 'make it night']) {
    const a = op.ask(['Design'], prompt)
    const seen = following(a)
    mind.say('text', 'ACTION: time 22:00 Maine\n')
    mind.say('text', 'coon cats are big.')
    mind.finish(SHIELDED)
    const r = await within(a.result)
    assert.deepEqual(r, { state: 'Authorized', text: '', thinking: 0, done: 'disengaged', tokens: 0, ms: r.ms, disengaged: true }, prompt)
    // Unlike a word gatedAsk refuses as the answer streams, which stops the model before that word is shown (a word
    // spelled out a letter at a time past the stream's window can pass in parts first, as noted in the gatedAsk test
    // above): the whole answer passed the screen as it streamed, so its followers (the console's live view) saw it
    // with its line, and the model was not stopped. Only the settled answer is refused: nothing of it is printed,
    // read or kept.
    assert.ok(seen.every((piece) => piece.startsWith('text:')), `${prompt}: words only`)
    assert.equal(seen.map((piece) => piece.slice('text:'.length)).join(''), SHIELDED, `${prompt}: streamed whole`)
    assert.equal(mind.signal?.aborted, false, `${prompt}: the model was not stopped`)
  }
  assert.deepEqual(mind.taught, [undefined, true], 'one ask for no change, one for a change')
  await ticks()
  assert.deepEqual([notes, remembered, voice.sent, op.acts.pending(), op.acts.log()], [[], [], [], null, []], 'never noted, remembered, said, proposed or put on the trail')
  assert.equal(gate.requests.length, 2, 'the two asks: no proposal, no speech')
  // The same words with the shield whole after the line: an answer, as before.
  const whole = op.ask(['Design'], 'hi')
  mind.say('text', 'Good evening.\nACTION: time 22:00\nA Maine coon is a big cat.')
  mind.finish('Good evening.\nACTION: time 22:00\nA Maine coon is a big cat.')
  const w = await within(whole.result)
  assert.deepEqual([w.text, w.unread, w.disengaged], ['Good evening.\nA Maine coon is a big cat.', 'ACTION: time 22:00', undefined])
  assert.deepEqual(notes, ['ask hi → Good evening.\nA Maine coon is a big cat.'])
  op.sayStop()
})

// ---------------------------------------------------------------- an answer in words (gatedAsk with a guard)

/** What a follower saw of an ask, one entry per piece: `kind:text`. */
const following = (a: { follow(fn: (p: Piece) => void): () => void }): string[] => {
  const seen: string[] = []
  a.follow((p) => seen.push(`${p.kind}:${p.text}`))
  return seen
}
/** A guard that only ever admits (a swarm step hands none; the console's ask hands askThrough's). */
const ADMITS = Object.freeze({ act: false, again: () => null })
/** A try set aside, as a test reads it: its text, tokens and quoted line, without its time. */
const asideOf = (r: AskResult) => r.tries?.map(({ text, tokens, line }) => ({ text, tokens, line }))

test('a guarded answer that opens with words reaches the followers piece for piece as an unguarded one does; one that does not waits for words, thinking flows at once, and a line that may yet be an ACTION line waits whole', async () => {
  // Step by step, the same pieces at the same moments, guarded or not.
  for (const pieces of [
    ['Grip scales ', 'tyre friction.'], ['Hello, ', 'Financial ', 'District.'], ['42'], ['1. Red\n', '2. Blue'],
    ['ok\nACTION: ', 'time 22:00'], ['Press W A ', 'S D ', 'to walk.'], ['Action ', 'figures ', 'are fun.'],
  ]) {
    const runs: string[][][] = []
    for (const guard of [undefined, ADMITS]) {
      const mind = new FakeMind()
      const a = gatedAsk(new FakeGate(), mind, ['Rust'], 'tell me', undefined, undefined, undefined, guard)
      const seen = following(a)
      const steps: string[][] = []
      for (const p of pieces) {
        mind.say('text', p)
        steps.push([...seen])
      }
      mind.finish('')
      const r = await within(a.result)
      steps.push([...seen], [r.text, String(r.tries)])
      runs.push(steps)
    }
    // 'Action ' may still open a line, so it waits for the word after it; every other answer here opens with words.
    if (pieces[0] === 'Action ') assert.deepEqual(runs[1].slice(1), runs[0].slice(1), pieces.join(''))
    else assert.deepEqual(runs[1], runs[0], pieces.join(''))
  }
  // Marks first: held, thinking still at once, then passed on once the words come, in the pieces the 14A stream
  // settled them in (as an unguarded stream passes them, after its thinking).
  const marks = async (guard?: typeof ADMITS): Promise<string[][]> => {
    const mind = new FakeMind()
    const a = gatedAsk(new FakeGate(), mind, ['Rust'], 'list them', undefined, undefined, undefined, guard)
    const seen = following(a)
    mind.say('text', '1. ')
    mind.say('thinking', 'hmm')
    mind.say('text', '** ')
    const before = [...seen]
    mind.say('text', 'Red ')
    const after = [...seen]
    mind.finish('')
    assert.equal((await within(a.result)).text, '1. ** Red ')
    return [before, after]
  }
  const [plain, held] = [await marks(), await marks(ADMITS)]
  assert.deepEqual(held[0], ['thinking:hmm'], 'the marks wait; the thinking does not')
  assert.deepEqual(plain[1].filter((x) => x.startsWith('text:')), held[1].filter((x) => x.startsWith('text:')), 'the same pieces')
  assert.deepEqual(held[1], ['thinking:hmm', 'text:1. ', 'text:** Red '])
  // A line that may yet be an ACTION line waits until it is whole: `City ` is never shown ahead of `action: …`.
  // Each row: the pieces, what was shown after each one, and after the end.
  const rows: readonly (readonly [readonly string[], readonly (readonly string[])[]])[] = [
    [['City ', 'lights ', 'glow.'], [[], ['text:City ', 'text:lights '], ['text:City ', 'text:lights ', 'text:glow.']]],
    [['City ', 'action: ', 'crowd 50 ', 'please'], [[], [], [], []]],
    [['ACTION ', 'time ', '22:00'], [[], [], []]],
    [['**Action** ', 'figures\n', 'sell.'], [[], ['text:**Action** ', 'text:figures\n'], ['text:**Action** ', 'text:figures\n', 'text:sell.']]],
  ]
  for (const [pieces, after] of rows) {
    const m = new FakeMind()
    const b = gatedAsk(new FakeGate(), m, ['Rust'], 'and?', undefined, undefined, undefined, ADMITS)
    const got = following(b)
    const steps: string[][] = []
    for (const p of pieces) {
      m.say('text', p)
      steps.push([...got])
    }
    m.finish('')
    await ticks()
    steps.push([...got])
    // The last piece settles only at the end (no white space after it), so the row's last two entries are alike.
    assert.deepEqual(steps.slice(0, -2).concat(steps.slice(-1)), after, pieces.join(''))
    if (got.length === 0) {
      // No words: asked again (an admitting guard), and still nothing shown.
      assert.equal(m.asked.length, 2, pieces.join(''))
      b.stop()
      const r = await within(b.result)
      assert.deepEqual([r.text, r.stopped, got], ['', true, []])
    } else await within(b.result)
  }
})

test('a console answer with no words outside its ACTION line is set aside and the identical request asked again inside the one gate request: nothing of it is shown, said, noted, remembered or proposed', async () => {
  const gate = new FakeGate()
  const mind = new FakeMind()
  const voice = new FakeVoice()
  voice.auto = true
  const out = new FakeOut()
  const notes: string[] = []
  const diary: Diary = { recall: () => ['knows the lake'], note: (_b, kind, _s, text, state, _at, _h, outcome) => notes.push(`${kind} ${text} (${state}) ${outcome ?? '-'}`) }
  const remembered: string[] = []
  const awareness: Awareness = { context: () => null, remember: (agent, who, what) => { remembered.push(`${agent} ${who}: ${what}`) } }
  const op = operatorBridge(fakeSim(), gate, mind, undefined, { voice, speech: out, diary, awareness, contained: () => true })
  op.unlock()
  op.features.steer('FLEET_RESTRAINT', -0.5)
  const a = op.ask(['Rust'], 'make it night')
  const seen = following(a)
  mind.say('thinking', 'hmm')
  mind.say('text', 'ACTION: ')
  mind.say('text', 'time 22:00')
  mind.finish('ACTION: time 22:00')
  for (let i = 0; i < 50 && mind.asked.length < 2; i++) await ticks()
  assert.equal(mind.asked.length, 2, 'asked again')
  assert.equal(gate.requests.length, 1, 'inside the one gate request')
  assert.equal(mind.requests[1], mind.requests[0], 'the identical request object: the same people, memories, steering, prompt and signal')
  assert.deepEqual([mind.taught, mind.memories], [[true, true], [{ agent: 7, lines: ['knows the lake'] }]])
  assert.ok((mind.steering?.length ?? 0) > 0, 'the steering lines ride both tries')
  assert.deepEqual(seen, ['thinking:hmm'], 'thinking flowed at once; the set-aside try was never shown')
  assert.deepEqual([notes, remembered, voice.sent, op.acts.log()], [[], [], [], []], 'nor noted, remembered, said or proposed')
  mind.say('text', 'Night it is.\nACTION: time 22:00')
  mind.finish('Night it is.\nACTION: time 22:00')
  const r = await within(a.result)
  assert.deepEqual(seen, ['thinking:hmm', 'text:Night it is.\nACTION: time ', 'text:22:00'], 'only the answer in words')
  assert.deepEqual([r.text, r.act?.kind, r.error, r.thinking, taskOutcome(r)], ['Night it is.', 'proposed', undefined, 1, 'answered'])
  assert.deepEqual(asideOf(r), [{ text: 'ACTION: time 22:00', tokens: 7, line: 'ACTION: time 22:00' }])
  assert.ok(r.tries?.every((t) => t.ms >= 0))
  assert.deepEqual(notes, ['ask make it night → Night it is. (proposed: set the clock to 22:00) (Authorized) answered'])
  assert.deepEqual(remembered, ['7 the player: asked "make it night" and you answered "Night it is. (proposed: set the clock to 22:00)"'])
  assert.deepEqual(op.acts.log().map((e) => e.note), ['proposed: set the clock to 22:00'], 'one proposal, from the answer in words')
  assert.deepEqual(voice.sent.map((x) => x.text), ['Night it is.'])
  voice.audio()
  await ticks()
  out.finish()
  if (r.speech) await within(r.speech)
  op.acts.refuse('console')
})

test('no answer in words in ASK_TRIES tries: an error that says so, nothing proposed, said, remembered or learned (the ask failed); the same wordless text again is asked again, to the last try', async () => {
  assert.equal(ASK_TRIES, 3)
  const gate = new FakeGate()
  const mind = new FakeMind()
  const voice = new FakeVoice()
  voice.auto = true
  const notes: string[] = []
  const diary: Diary = { recall: () => [], note: (_b, kind, _s, text, state, _at, _h, outcome) => notes.push(`${kind} ${text} (${state}) ${outcome ?? '-'}`) }
  const remembered: string[] = []
  const awareness: Awareness = { context: () => null, remember: (agent, who, what) => { remembered.push(`${agent} ${who}: ${what}`) } }
  const op = operatorBridge(fakeSim(), gate, mind, undefined, { voice, speech: new FakeOut(), diary, awareness, contained: () => true })
  op.unlock()
  const a = op.ask(['Rust'], 'make it night')
  const seen = following(a)
  const tries = ['ACTION: greeting 0', '**', `1.\n${'-'.repeat(80)}\nACTION: time 22:00`]
  for (const [k, text] of tries.entries()) {
    for (let i = 0; i < 50 && mind.asked.length < k + 1; i++) await ticks()
    assert.equal(mind.asked.length, k + 1)
    mind.say('text', text)
    mind.finish(text)
  }
  const r = await within(a.result)
  assert.equal(mind.asked.length, 3, 'never a fourth')
  assert.deepEqual([r.state, r.text, r.error, r.done, r.act, r.unread, r.speech, taskOutcome(r)],
    ['Authorized', '', 'no answer in words in 3 tries: ask again, perhaps in other words', 'stop', undefined, undefined, undefined, 'failed'])
  assert.deepEqual(asideOf(r), [
    { text: 'ACTION: greeting 0', tokens: 7, line: 'ACTION: greeting 0' },
    { text: '**', tokens: 7, line: '**' },
    { text: tries[2], tokens: 7, line: '1.' },
  ])
  assert.deepEqual([seen, remembered, voice.sent, op.acts.log(), op.acts.pending()], [[], [], [], [], null])
  assert.deepEqual(notes, ['ask make it night →  (Authorized) failed'], 'a failed ask, as a server that failed is noted')
  // A long first line is quoted cut, at ASIDE_QUOTE characters.
  const long = op.ask(['Rust'], 'hi')
  mind.say('text', '-'.repeat(100))
  mind.finish('')
  for (let i = 0; i < 50 && mind.asked.length < 5; i++) await ticks()
  assert.equal(mind.asked.length, 5)
  mind.say('text', 'Fine.')
  mind.finish('')
  assert.deepEqual(asideOf(await within(long.result))?.map((t) => t.line), [`${'-'.repeat(ASIDE_QUOTE)}…`])
  // A cut the 14A screen refuses (the whole line passes: "Cockburn"; cut, it ends "Cock") is not quoted at all.
  const cockburn = `ACTION: time 22:00 ${'and '.repeat(9)} Cockburn`
  const refusedCut = op.ask(['Rust'], 'hi')
  mind.say('text', cockburn)
  mind.finish('')
  for (let i = 0; i < 50 && mind.asked.length < 7; i++) await ticks()
  assert.equal(mind.asked.length, 7)
  mind.say('text', 'Fine.')
  mind.finish('')
  assert.deepEqual(asideOf(await within(refusedCut.result)), [{ text: cockburn, tokens: 7, line: '' }])
  // The same wordless text again does not end the tries early: a runtime that samples draws each try afresh, and an
  // empty answer is always the same text, so every try counts toward ASK_TRIES.
  const same = op.ask(['Rust'], 'hi')
  for (const k of [8, 9, 10]) {
    for (let i = 0; i < 50 && mind.asked.length < k; i++) await ticks()
    assert.equal(mind.asked.length, k)
    mind.say('text', 'ACTION: time 22:00')
    mind.finish('ACTION: time 22:00')
  }
  const s = await within(same.result)
  assert.deepEqual([mind.asked.length, s.error, s.tries?.length, s.unread], [10, 'no answer in words in 3 tries: ask again, perhaps in other words', 3, undefined])
  // An empty answer twice, then words: asked again each time, and the words kept.
  const empty = op.ask(['Rust'], 'hi')
  for (const k of [11, 12]) {
    for (let i = 0; i < 50 && mind.asked.length < k; i++) await ticks()
    assert.equal(mind.asked.length, k)
    mind.finish('')
  }
  for (let i = 0; i < 50 && mind.asked.length < 13; i++) await ticks()
  mind.say('text', 'Fine.')
  mind.finish('Fine.')
  const e = await within(empty.result)
  assert.deepEqual([mind.asked.length, e.text, e.error, e.tries?.map((t) => t.text)], [13, 'Fine.', undefined, ['', '']])
  // A long first line is cut whole characters at a time: a cut that would split a surrogate pair drops its first
  // half.
  const night = `-${'🌃'.repeat(40)}`
  const astral = op.ask(['Rust'], 'hi')
  mind.say('text', night)
  mind.finish(night)
  for (let i = 0; i < 50 && mind.asked.length < 15; i++) await ticks()
  assert.equal(mind.asked.length, 15)
  mind.say('text', 'Fine.')
  mind.finish('Fine.')
  const quoted = asideOf(await within(astral.result))?.[0]?.line ?? ''
  assert.equal(quoted, `-${'🌃'.repeat(29)}…`)
  assert.doesNotMatch(quoted, /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/, 'no half of a surrogate pair')
})

test('between tries the gate is asked again: a lock or a withdrawn vouch means no further try, and the error names the law; ask stop or a lost tether during a later try ends the whole ask', async () => {
  const gate = new FakeGate()
  const mind = new FakeMind()
  let vouched = true
  const op = operatorBridge(fakeSim(), gate, mind, undefined, { contained: () => vouched })
  op.unlock()
  // Locked while the first try streams: it ends, is set aside, and the gate refuses another.
  const locked = op.ask(['Rust'], 'make it night')
  mind.say('text', 'ACTION: time 22:00')
  op.lock()
  mind.finish('ACTION: time 22:00')
  const l = await within(locked.result)
  assert.deepEqual([mind.asked.length, l.error, l.tries?.length, taskOutcome(l)],
    [1, 'the answer had no words, and the model was not asked again: Second Law: the operator tier is locked', 1, 'failed'])
  op.unlock()
  // The host's vouch for the air gap withdrawn between tries: the Zeroth Law.
  const unvouched = op.ask(['Rust'], 'hi')
  mind.say('text', '...')
  vouched = false
  mind.finish('...')
  const u = await within(unvouched.result)
  assert.equal(u.error, "the answer had no words, and the model was not asked again: Zeroth Law: this page's outbound primitives are not held to this machine (the host has not vouched for the air gap)")
  assert.equal(mind.asked.length, 2)
  vouched = true
  // ask stop during the second try: the whole ask stops, with the try set aside and nothing shown.
  const stopped = op.ask(['Rust'], 'hi')
  const seen = following(stopped)
  mind.say('text', 'ACTION: time 22:00')
  mind.finish('ACTION: time 22:00')
  for (let i = 0; i < 50 && mind.asked.length < 4; i++) await ticks()
  assert.equal(mind.asked.length, 4)
  mind.say('text', '1. ')
  assert.equal(op.askStop(), 'stopping the answer')
  const s = await within(stopped.result)
  assert.deepEqual([s.state, s.text, s.stopped, s.error, s.tries?.length, seen], ['Authorized', '', true, 'stopped by the operator', 1, []])
  assert.equal(mind.asked.length, 4, 'no third try')
  // A lost tether during the second try: Aborted, as any ask is when its tether breaks.
  const dropped = op.ask(['Rust'], 'hi')
  mind.say('text', 'ACTION: time 22:00')
  mind.finish('ACTION: time 22:00')
  for (let i = 0; i < 50 && mind.asked.length < 6; i++) await ticks()
  mind.say('text', 'Almost ')
  gate.drop()
  const d = await within(dropped.result)
  assert.deepEqual([d.state, d.text, d.tries?.length, mind.signal?.aborted], ['Aborted', 'Almost ', 1, true])
  assert.equal(mind.asked.length, 6)
})

test('never asked again: an answer cut at the token limit, one 14A refused, one the agent did not engage with, the script standing in, and every swarm step; their text, held for want of words, is nothing', async () => {
  const gate = new FakeGate()
  const mind = new FakeMind()
  const op = operatorBridge(fakeSim(), gate, mind, undefined, { contained: () => true })
  op.unlock()
  const cut = op.ask(['Rust'], 'make it night')
  mind.say('text', 'ACTION: time 22:00')
  mind.finish('ACTION: time 22:00', 'length')
  const c = await within(cut.result)
  assert.deepEqual([c.text, c.done, c.error, c.tries, taskOutcome(c), c.withheld], ['', 'length', undefined, undefined, 'cut', true])
  const refusal = op.ask(['Rust'], 'make it night')
  mind.say('text', 'ACTION: none')
  mind.finish('ACTION: none', 'refusal')
  const r = await within(refusal.result)
  assert.deepEqual([r.disengaged, r.tries], [true, undefined])
  const refused = op.ask(['Rust'], 'hi')
  mind.say('text', 'ACTION: kill ')
  mind.say('text', 'them ')
  const f = await within(refused.result)
  assert.deepEqual([f.disengaged, f.text, f.tries], [true, '', undefined])
  const standIn = op.ask(['Rust'], 'hi')
  mind.say('text', '...')
  mind.finish('...', 'scripted', 'no model is answering on this machine')
  const st = await within(standIn.result)
  assert.deepEqual([st.standIn, st.text, st.tries], ['no model is answering on this machine', '', undefined])
  assert.equal(mind.asked.length, 4, 'each asked once')
  // A swarm step hands no guard: its pieces are never held and a step with no words is never asked again.
  const run = op.swarm.run('name the parts', 1)
  for (let i = 0; i < 50 && mind.asked.length < 5; i++) await ticks()
  mind.say('text', 'ACTION: time 22:00')
  mind.finish('ACTION: time 22:00')
  const w = await within(run.result)
  assert.deepEqual(w.steps.map((x) => x.text), ['ACTION: time 22:00'])
  assert.equal(mind.asked.length, 5)
  const step = gatedAsk(gate, mind, ['Rust'], 'a step')
  const seen = following(step)
  mind.say('text', '1. ')
  assert.deepEqual(seen, ['text:1. '], 'unguarded: on at once')
  mind.finish('')
  assert.deepEqual([(await within(step.result)).tries, mind.asked.length], [undefined, 6])
})

test('operatorBridge ask: a host that vouched nothing for the air gap (no `contained` sense, or one that says false) is refused under the Zeroth Law before the gateway or the model is reached', async () => {
  for (const senses of [{}, { contained: () => false }]) {
    const gate = new FakeGate()
    const mind = new FakeMind()
    const op = operatorBridge(fakeSim(), gate, mind, undefined, senses)
    op.unlock()
    assert.throws(() => op.ask(['Rust'], 'hi'), /^Error: ask: Zeroth Law: this page's outbound primitives are not held to this machine \(the host has not vouched for the air gap\)$/)
    assert.deepEqual([gate.requests, mind.asked], [[], []], 'nothing reached the gateway or the model')
    // The swarm asks the same way: its one step fails on the gate's sentence, and the trail says so.
    const r = await within(op.swarm.run('name the parts', 1).result)
    assert.deepEqual(r.steps.map((st) => [st.state, st.note]), [['failed', "ask: Zeroth Law: this page's outbound primitives are not held to this machine (the host has not vouched for the air gap)"]])
    assert.deepEqual([gate.requests, mind.asked], [[], []])
  }
})
