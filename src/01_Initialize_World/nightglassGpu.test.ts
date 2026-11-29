// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It pins the GPU back end's device core (nightglassGpu.ts, with nightglassEncode.ts) on the
 * strict fake of WebGPU (nightglassFake.node.ts), through Nightglass's own public API: the prepare step's checks and
 * each of its refusals, the adapter report, every object kind and the WebGPU calls it makes (and the ones it shares or
 * never makes), uploads, copies, clears and readbacks landing the reference renderer's bytes bit for bit, draws and
 * dispatches judged by what the fake recorded (lazy binding, EMPTY groups, the zero block, dropped zero counts,
 * dynamic offsets split per set), fuzzed draws and dispatches the core accepts making no WebGPU error, one queue
 * submit and one `done` per submit in order, the hold (host bytes taken at submit, queue order kept, destroys
 * waiting), both branches of the submit contract (refused before the queue, or lost once a queue call ran), every way
 * the device is lost (device.lost, each scope filter, a rejected pop, a pipeline refused, a map refused, held work
 * that raises, the hold limit, an error behind any BackendDevice method), work taken before a loss dropped (its fence
 * never signalled, everything it used let go), a destroyed device freeing every pooled GPU object, held work encoding
 * its sets as they were at submit, and the refusals of what the next part of the slice brings and of storage bindings
 * WebGPU refuses as aliasing. Every WebGPU call made is checked to sit inside a scope trio.
 * What breaks if it is removed? A change to the GPU back end that called WebGPU outside a scope, refused a submit
 * after work had reached the queue, called `done` early, twice or out of order, dropped a host byte, drew with a stale
 * group, or carried on after a WebGPU error would reach the browser check (or a phone) unnoticed.
 *
 * The fake settles its promises only on flush(), so every test steps time itself; the hold's clock is a test clock.
 * Instances run with checks off where the ordering checker's barriers and image layouts are not what is under test;
 * the core still refuses every list a back end could not run.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { FORMATS, arrayOf, createInstance, isFault, lens, softBackend } from '../07_Execute_Actions/terminal/nightglass/index.ts'
import type {
  Backend, BindingEntry, BindingLayout, BindingSet, Buffer, BufferUse, CommandArena, CommandList, Device, Fence, Format, Image, ImageInfo, LensModule,
  PipelineLayout, Queue, RenderPipeline, RenderPipelineInfo, VertexBufferLayout, View,
} from '../07_Execute_Actions/terminal/nightglass/index.ts'
import { SOFT_LIMITS } from '../07_Execute_Actions/terminal/nightglass/index.ts'
import { FakePipelineError, createFakeGpu } from './nightglassFake.node.ts'
import type { FakeGpu, FakeGpuOptions } from './nightglassFake.node.ts'
import { WEBGPU_LIMIT_NEEDS, adapterKind, liveLocation, prepareNightglassGpu, webgpuBackend } from './nightglassGpu.ts'
import type { HoldClock, NightglassGpuFacts, WebgpuBackendOptions } from './nightglassGpu.ts'
import { BUF_COPY_DST, BUF_MAP_READ, STAGING_USAGE, bufferUsage, imageUsage } from './nightglassPlan.ts'

// ---------------------------------------------------------------------------------------------------
// The rig

const KIND = Object.freeze({ device: 0, images: 1, upload: 2, readback: 3 })

/** A seeded xorshift generator: the same numbers on every run. */
function xorshift(seed: number): () => number {
  let s = seed >>> 0 || 1
  return () => {
    s ^= s << 13
    s >>>= 0
    s ^= s >>> 17
    s ^= s << 5
    s >>>= 0
    return s / 2 ** 32
  }
}

/** The hold's clock in a test: time moves only when the test advances it, and the wakes due then run. */
class TestClock implements HoldClock {
  t = 0
  private wakes: { readonly at: number; readonly run: () => void }[] = []
  readonly now = (): number => this.t
  readonly wake = (ms: number, run: () => void): void => {
    this.wakes.push({ at: this.t + ms, run })
  }
  advance(ms: number): void {
    this.t += ms
    const due = this.wakes.filter((w) => w.at <= this.t)
    this.wakes = this.wakes.filter((w) => w.at > this.t)
    for (const w of due) w.run()
  }
}

/** Prepares a fake GPU; throws the refusal if there is one. */
async function prepared(options: FakeGpuOptions = {}): Promise<{ readonly fake: FakeGpu; readonly facts: NightglassGpuFacts }> {
  const fake = createFakeGpu(options)
  const p = prepareNightglassGpu(fake.device, fake.adapterInfo as unknown as GPUAdapterInfo)
  await fake.flush()
  const facts = await p
  if ('refused' in facts) throw new Error(`prepare refused: ${facts.refused}`)
  return { fake, facts }
}

/** The refusal of a prepare step on a fake whose device a test may change first. */
async function refusalOf(fake: FakeGpu): Promise<string> {
  const p = prepareNightglassGpu(fake.device, fake.adapterInfo as unknown as GPUAdapterInfo)
  await fake.flush()
  const r = await p
  assert.ok('refused' in r, 'the prepare step refuses')
  return r.refused
}

/** A Nightglass device on a back end, with what the tests make and run. */
class Rig {
  readonly device: Device
  readonly queue: Queue
  readonly arena: CommandArena

  constructor(backend: Backend, checks = false) {
    const instance = createInstance({ app: 'gpu tests', backends: [backend], checks })
    this.device = instance.open(instance.adapters()[0], { features: instance.adapters()[0].features })
    this.queue = this.device.queue(0, 0)
    this.arena = this.device.createCommandArena()
  }

  buffer(label: string, size: number, use: readonly BufferUse[], kind: number = KIND.device): Buffer {
    const b = this.device.createBuffer({ size, use, label })
    this.device.bind(b, this.device.allocate({ size: this.device.needs(b).size, kind }), 0)
    return b
  }

  image(info: ImageInfo): Image {
    const img = this.device.createImage(info)
    this.device.bind(img, this.device.allocate({ size: this.device.needs(img).size, kind: KIND.images }), 0)
    return img
  }

  /** Host-visible memory's bytes. */
  host(b: Buffer): Uint8Array {
    return (b.memory as NonNullable<Buffer['memory']>).map()
  }

  /** Fills an upload buffer with bytes and flushes them. */
  upload(b: Buffer, bytes: Uint8Array): void {
    this.host(b).set(bytes)
    ;(b.memory as NonNullable<Buffer['memory']>).flush()
  }

  /** A readback buffer's bytes once its work is done. */
  readback(b: Buffer): Uint8Array {
    ;(b.memory as NonNullable<Buffer['memory']>).invalidate()
    return this.host(b).slice()
  }

  layoutOf(entries: readonly BindingEntry[]): BindingLayout {
    return this.device.createBindingLayout({ entries })
  }

  set(layout: BindingLayout, writes: Parameters<BindingSet['write']>[0]): BindingSet {
    const s = this.device.createBindingPool({ sets: 1 }).allocate(layout)
    s.write(writes)
    return s
  }

  pipeline(o: {
    readonly layout: PipelineLayout
    readonly vertex: LensModule
    readonly buffers?: readonly VertexBufferLayout[]
    readonly fragment?: LensModule
    readonly outputs?: NonNullable<RenderPipelineInfo['fragment']>['outputs']
    readonly topology?: 'triangles' | 'triangle-strip'
    readonly depth?: RenderPipelineInfo['depth']
    readonly label?: string
  }): RenderPipeline {
    return this.device.createRenderPipeline({
      label: o.label,
      layout: o.layout,
      vertex: { lens: this.device.createLens(o.vertex), buffers: o.buffers ?? [] },
      fragment: o.fragment === undefined ? undefined : { lens: this.device.createLens(o.fragment), outputs: o.outputs ?? [{ format: 'rgba8' }] },
      topology: o.topology,
      depth: o.depth,
    })
  }

  /** A list recorded once (or kept to be submitted again). */
  list(record: (l: CommandList) => void, once = true): CommandList {
    const l = this.arena.allocate()
    l.begin({ once })
    record(l)
    l.end()
    return l
  }

  /** Records one list per function and submits them together with a fence. */
  submit(...records: ((l: CommandList) => void)[]): Fence {
    const fence = this.device.createFence()
    this.queue.submit([{ lists: records.map((r) => this.list(r)) }], fence)
    return fence
  }
}

interface GpuRig {
  readonly rig: Rig
  readonly fake: FakeGpu
  readonly facts: NightglassGpuFacts
  readonly clock: TestClock
  /** Every reason onLost was called with. */
  readonly losses: string[]
}

async function gpuRig(o: { readonly fake?: FakeGpuOptions; readonly checks?: boolean; readonly options?: WebgpuBackendOptions } = {}): Promise<GpuRig> {
  const { fake, facts } = await prepared(o.fake)
  const clock = new TestClock()
  const losses: string[] = []
  const backend = webgpuBackend(facts, { clock, onLost: (r) => losses.push(r), ...o.options })
  return { rig: new Rig(backend, o.checks === true), fake, facts, clock, losses }
}

/** The method names of the calls made since a mark. */
const callsSince = (fake: FakeGpu, mark: number): string[] => fake.calls.slice(mark).map((c) => c.method).filter((m) => m !== 'device.pushErrorScope' && m !== 'device.popErrorScope')
const count = (list: readonly string[], method: string): number => list.filter((m) => m === method).length

/** Nothing WebGPU-side went wrong: no error, none uncaptured, every call inside a scope trio. */
function clean(g: GpuRig): void {
  assert.deepEqual(g.fake.errors, [], 'no WebGPU error')
  assert.deepEqual(g.fake.uncaptured, [])
  assert.deepEqual(g.fake.unscoped(), [], 'every call sits inside a scope trio')
  assert.equal(g.rig.device.lost(), null)
  assert.deepEqual(g.losses, [])
}

/** Records the descriptors handed to device methods (the back end calls them on the device object). */
function spy(fake: FakeGpu, methods: readonly string[]): { readonly method: string; readonly arg: unknown }[] {
  const seen: { method: string; arg: unknown }[] = []
  const d = fake.device as unknown as Record<string, (...a: unknown[]) => unknown>
  for (const m of methods) {
    const real = d[m].bind(d)
    d[m] = (...a: unknown[]) => {
      seen.push({ method: m, arg: a[0] })
      return real(...a)
    }
  }
  return seen
}

/** The descriptor of the last spied call (of one method, when it is named). */
function lastArg<T>(seen: readonly { readonly method: string; readonly arg: unknown }[], method?: string): T {
  const hit = method === undefined ? seen.at(-1) : seen.filter((x) => x.method === method).at(-1)
  assert.ok(hit !== undefined, `a call of ${method ?? 'a spied method'} was made`)
  return hit.arg as T
}

/** The Fault a call raises. */
function faultOf(f: () => void): { readonly code: string; readonly message: string } {
  try {
    f()
  } catch (e) {
    if (isFault(e)) return { code: e.code, message: e.message }
    throw e
  }
  assert.fail('the call was refused')
}

// ---------------------------------------------------------------------------------------------------
// Lenses

/** A vertex lens that reads f32x4 inputs at the slots given (position from the first), and optionally a uniform of each set given and constants. */
function vertexLens(slots: readonly number[], uniformSets: readonly number[] = [], constants = false): LensModule {
  const b = lens('vertex')
  let pos = slots.length === 0 ? b.lit('f32x4', 0, 0, 0, 1) : b.input(slots[0], 'f32x4')
  for (const s of slots.slice(1)) pos = b.add(pos, b.input(s, 'f32x4'))
  for (const set of uniformSets) pos = b.add(pos, b.read(b.uniform(set, 0, { v: 'f32x4' }), 'v'))
  if (constants) pos = b.add(pos, b.read(b.constants({ c: 'f32x4' }), 'c'))
  b.position(pos)
  return b.finish()
}

/** A vertex lens that writes its position only for the first three vertices (so it carries the live value). */
function unsureLens(): LensModule {
  const b = lens('vertex')
  const i = b.builtin('vertex-index')
  b.if(b.lt(i, 3), () => b.position(b.lit('f32x4', 0, 0, 0, 1)))
  return b.finish()
}

function colorLens(): LensModule {
  const b = lens('fragment')
  b.out(b.output(0, 'f32x4'), b.lit('f32x4', 1, 0, 0, 1))
  return b.finish()
}

/** A compute lens that writes one word of a storage block at set 0. */
function computeLens(): LensModule {
  const b = lens('compute', { group: [1, 1, 1] })
  const s = b.storage(0, 0, { w: 'u32' }, { writable: true })
  b.write(s, ['w'], b.u32(1))
  return b.finish()
}

const ONE_SLOT: readonly VertexBufferLayout[] = [{ stride: 16, attributes: [{ slot: 0, format: 'f32x4', offset: 0 }] }]
const UNIFORM_ENTRY: readonly BindingEntry[] = [{ binding: 0, kind: 'uniform', stages: ['vertex'] }]

function attachment(rig: Rig, format: Format = 'rgba8', width = 8, height = 8, samples: 1 | 4 = 1): { readonly image: Image; readonly view: View } {
  const use: ImageInfo['use'] = samples === 4 ? [FORMATS[format].depth ? 'depth' : 'color'] : [FORMATS[format].depth ? 'depth' : 'color', 'copy-src', 'copy-dst']
  const image = rig.image({ format, width, height, samples, use })
  return { image, view: rig.device.createView(image) }
}

function pattern(n: number, seed: number): Uint8Array {
  const r = xorshift(seed)
  return Uint8Array.from({ length: n }, () => Math.floor(r() * 256))
}

// ---------------------------------------------------------------------------------------------------
// The prepare step and the adapter report

test('the prepare step passes on the fake: every call scoped, no error, nothing left pending, and the probe objects destroyed', async () => {
  const fake = createFakeGpu()
  const p = prepareNightglassGpu(fake.device, fake.adapterInfo as unknown as GPUAdapterInfo)
  await fake.flush()
  const facts = await p
  assert.ok(!('refused' in facts), 'refused' in facts ? facts.refused : '')
  assert.equal(facts.device, fake.device)
  assert.equal(facts.line, 'fake / strict / Nightglass strict fake')
  assert.equal(facts.kind, 'gpu')
  assert.deepEqual(facts.features, [])
  assert.equal(facts.fine, false, 'the fake runs no draw, so the lanes read alike: coarse')
  assert.deepEqual(fake.errors, [])
  assert.deepEqual(fake.unscoped(), [])
  assert.equal(fake.pendingCount(), 0)
  const calls = fake.calls.map((c) => c.method)
  assert.equal(count(calls, 'device.createRenderPipelineAsync'), 4, 'P1, the two of P3, P5')
  assert.equal(count(calls, 'device.createComputePipelineAsync'), 2, 'P4: the two kernels')
  assert.equal(count(calls, 'texture.destroy'), count(calls, 'device.createTexture'), 'every probe texture is destroyed')
  assert.equal(count(calls, 'device.createBuffer'), 3, 'the zero block, and P5\'s storage and read buffers')
  assert.equal(count(calls, 'buffer.destroy'), 2, 'the zero block stays')
  assert.equal(count(calls, 'buffer.unmap'), 3, 'P5\'s read buffer once it is read, and inside each destroy')
  assert.equal(count(calls, 'queue.submit'), 2, 'P2 and P5')
})

test('the prepare step reports the features the device was created with, by Nightglass\'s names', async () => {
  const { facts } = await prepared({ features: ['depth-clip-control', 'float32-filterable'] })
  assert.deepEqual(facts.features, ['float32-filter', 'depth-unclipped'])
  const { facts: one } = await prepared({ features: ['depth-clip-control'] })
  assert.deepEqual(one.features, ['depth-unclipped'])
})

test('the adapter report: its name, kind, the reference renderer\'s limits, the heaps, the memory kinds in soft.ts\'s order and one queue', async () => {
  const { facts } = await prepared()
  const report = webgpuBackend(facts).adapters()
  assert.equal(report.length, 1)
  const a = report[0]
  assert.equal(a.name, 'WebGPU: fake / strict / Nightglass strict fake, coarse derivatives')
  assert.equal(a.kind, 'gpu')
  assert.equal(a.limits, SOFT_LIMITS, 'the same frozen object: P0 proved the device gives it')
  assert.deepEqual(a.features, [])
  assert.deepEqual(a.heaps, [{ index: 0, size: 2 ** 30, local: true }, { index: 1, size: 2 ** 29, local: false }])
  assert.deepEqual(a.kinds, softBackend().adapters()[0].kinds)
  assert.deepEqual(a.groups, [{ index: 0, graphics: true, compute: true, copy: true, count: 1 }])
  assert.equal(webgpuBackend(facts).name, 'webgpu')
  assert.equal(webgpuBackend(facts, { name: 'Desk GPU' }).adapters()[0].name, 'Desk GPU, coarse derivatives')
  assert.equal(webgpuBackend({ ...facts, fine: true }, { name: 'Desk GPU' }).adapters()[0].name, 'Desk GPU')
  const sized = webgpuBackend(facts, { deviceHeap: 4096, hostHeap: 8192 }).adapters()[0]
  assert.deepEqual(sized.heaps.map((h) => h.size), [4096, 8192])
  // An instance takes it next to the reference renderer: the GPU first.
  const instance = createInstance({ backends: [softBackend(), webgpuBackend(facts)] })
  assert.deepEqual(instance.adapters().map((x) => x.backend), ['webgpu', 'reference'])
})

test('the factory refuses malformed options with code invalid', async () => {
  const { facts } = await prepared()
  const bad: unknown[] = [{ deviceHeap: 0 }, { hostHeap: 1.5 }, { name: '' }, { labels: 'yes' }, { arithmetic: 'exact' }, { holdLimitMs: 0 }, { onLost: 3 }, { clock: {} }, { colour: true }, null]
  for (const o of bad) assert.equal(faultOf(() => webgpuBackend(facts, o as WebgpuBackendOptions)).code, 'invalid', JSON.stringify(o))
  assert.equal(faultOf(() => webgpuBackend(facts).open(1, [], SOFT_LIMITS)).code, 'invalid')
})

test('the adapter\'s kind comes from what the browser says of it', () => {
  assert.equal(adapterKind(null), 'gpu')
  assert.equal(adapterKind({ vendor: 'nvidia', architecture: 'ampere', description: '' }), 'gpu')
  assert.equal(adapterKind({ vendor: 'nvidia', isFallbackAdapter: true }), 'software')
  assert.equal(adapterKind({ vendor: 'google', architecture: 'swiftshader' }), 'software')
  assert.equal(adapterKind({ vendor: 'mesa', description: 'llvmpipe (LLVM 17)' }), 'software')
  assert.equal(adapterKind({ vendor: 'mesa', description: 'Lavapipe' }), 'software')
  for (const vendor of ['arm', 'qualcomm', 'apple', 'imagination', 'intel', 'Apple']) assert.equal(adapterKind({ vendor }), 'integrated', vendor)
  assert.equal(adapterKind({ vendor: 'amd' }), 'gpu')
})

test('P0: each limit Nightglass rests on refuses the device when it is short, before any WebGPU call, naming it', async () => {
  assert.equal(WEBGPU_LIMIT_NEEDS.length, 28)
  for (const n of WEBGPU_LIMIT_NEEDS) {
    const fake = createFakeGpu({ limits: { [n.name]: n.most ? n.need * 2 : n.need - 1 } })
    const refused = await refusalOf(fake)
    assert.match(refused, new RegExp(`^the device's limits are short: ${n.name} is ${n.most ? n.need * 2 : n.need - 1}, and Nightglass needs at ${n.most ? 'most' : 'least'} ${n.need}$`))
    assert.deepEqual(fake.calls, [], 'no WebGPU call')
  }
  const two = await refusalOf(createFakeGpu({ limits: { maxTextureDimension2D: 4096, maxBindGroups: 3 } }))
  assert.match(two, /maxTextureDimension2D is 4096.*; maxBindGroups is 3/)
})

test('P1: a refused pipeline, or any compilation message, refuses the device with the browser\'s words', async () => {
  const a = createFakeGpu()
  a.failNext('pipeline')
  assert.match(await refusalOf(a), /^WGSL as the lowering prints it was refused: internal: /)
  const b = createFakeGpu()
  const d = b.device as unknown as { createShaderModule: (x: GPUShaderModuleDescriptor) => GPUShaderModule }
  const real = d.createShaderModule.bind(d)
  d.createShaderModule = (x) => {
    const m = real(x) as { getCompilationInfo: () => Promise<unknown> }
    const own = m.getCompilationInfo.bind(m)
    m.getCompilationInfo = () => own().then(() => ({ messages: [{ type: 'warning', message: 'a word of caution', lineNum: 1, linePos: 1, offset: 0, length: 1 }] }))
    return m as unknown as GPUShaderModule
  }
  assert.match(await refusalOf(b), /^WGSL as the lowering prints it was refused: warning at line 1:1: a word of caution "/)
  assert.deepEqual(b.unscoped(), [], 'the messages are read inside the scope too')
})

test('P2: a browser that keeps the old viewport rule is refused with its own words; another error is told apart', async () => {
  const a = createFakeGpu()
  a.raiseOn('pass.setViewport', 'validation', 'the viewport passes the attachment')
  assert.equal(await refusalOf(a), 'this browser keeps the old viewport rule; the reference renderer is used')
  const b = createFakeGpu()
  b.raiseOn('queue.submit', 'out-of-memory', 'no room')
  assert.equal(await refusalOf(b), 'the viewport check failed: out-of-memory: no room')
})

test('P3 and P4: a refused interface pipeline or kernel refuses the device; P5 failing only reports coarse derivatives', async () => {
  const a = createFakeGpu()
  const da = a.device as unknown as { createRenderPipelineAsync: (x: GPURenderPipelineDescriptor) => Promise<GPURenderPipeline> }
  const realA = da.createRenderPipelineAsync.bind(da)
  let n = 0
  da.createRenderPipelineAsync = (x) => (++n === 2 ? Promise.reject(new FakePipelineError('too many values', { reason: 'validation' })) : realA(x))
  assert.equal(await refusalOf(a), 'the stage interface of 16 values was refused: validation: too many values')
  const b = createFakeGpu()
  const db = b.device as unknown as { createComputePipelineAsync: (x: GPUComputePipelineDescriptor) => Promise<GPUComputePipeline> }
  db.createComputePipelineAsync = () => Promise.reject(new FakePipelineError('no kernel', { reason: 'internal' }))
  assert.equal(await refusalOf(b), 'the indirect check kernels were refused: internal: no kernel')
  const c = createFakeGpu()
  c.failNext('map')
  const p = prepareNightglassGpu(c.device, null)
  await c.flush()
  const facts = await p
  assert.ok(!('refused' in facts))
  assert.equal(facts.fine, false)
  assert.equal(facts.line, 'unknown adapter')
})

test('P5: lanes told apart by dx make the derivatives fine, and the adapter\'s name says nothing of them', async () => {
  const fake = createFakeGpu()
  const d = fake.device as unknown as { createBuffer: (x: GPUBufferDescriptor) => GPUBuffer }
  const real = d.createBuffer.bind(d)
  d.createBuffer = (x) => {
    const buf = real(x) as GPUBuffer & { mapAsync: GPUBuffer['mapAsync'] }
    if (x.usage === (BUF_MAP_READ | BUF_COPY_DST)) {
      const map = buf.mapAsync.bind(buf)
      // What a GPU with fine derivatives leaves: dx of 0, 1, 4, 9 by rows of two lanes.
      buf.mapAsync = (...a) => {
        fake.bufferBytes(buf).set(new Uint8Array(new Float32Array([1, 1, 5, 5]).buffer))
        return map(...a)
      }
    }
    return buf
  }
  const p = prepareNightglassGpu(fake.device, fake.adapterInfo as unknown as GPUAdapterInfo)
  await fake.flush()
  const facts = await p
  assert.ok(!('refused' in facts))
  assert.equal(facts.fine, true)
  assert.equal(webgpuBackend(facts).adapters()[0].name, 'WebGPU: fake / strict / Nightglass strict fake')
})

test('the prepare step refuses when the error scopes cannot be read', async () => {
  const fake = createFakeGpu()
  fake.failNext('scope')
  assert.match(await refusalOf(fake), /^the shared objects were refused: the error scopes could not be read/)
})

test('the live location: the lowest one free on both sides, only for a vertex lens that may leave its position unwritten, and only with room', () => {
  const sure = vertexLens([])
  assert.equal(liveLocation(sure, null), null)
  assert.equal(liveLocation(unsureLens(), null), 0)
  const v = lens('vertex')
  const i = v.builtin('vertex-index')
  v.out(v.output(0, 'f32'), 1)
  v.out(v.output(2, 'f32'), 1)
  v.if(v.lt(i, 3), () => v.position(v.lit('f32x4', 0, 0, 0, 1)))
  const vm = v.finish()
  const f = lens('fragment')
  f.out(f.output(0, 'f32x4'), f.make('f32x4', f.input(0, 'f32'), f.input(2, 'f32'), 0, 1))
  assert.equal(liveLocation(vm, f.finish()), 1)
  // Sixteen outputs leave no room.
  const full = lens('vertex')
  const k = full.builtin('vertex-index')
  for (let s = 0; s < 16; s++) full.out(full.output(s, 'f32'), 0)
  full.if(full.lt(k, 3), () => full.position(full.lit('f32x4', 0, 0, 0, 1)))
  assert.equal(liveLocation(full.finish(), null), null)
  // Fifteen fragment inputs and front-facing leave no room either.
  const v15 = lens('vertex')
  const j = v15.builtin('vertex-index')
  for (let s = 0; s < 15; s++) v15.out(v15.output(s, 'f32'), 0)
  v15.if(v15.lt(j, 3), () => v15.position(v15.lit('f32x4', 0, 0, 0, 1)))
  const f15 = lens('fragment')
  let sum = f15.choose(f15.builtin('front-facing'), 1, 0)
  for (let s = 0; s < 15; s++) sum = f15.add(sum, f15.input(s, 'f32'))
  f15.out(f15.output(0, 'f32x4'), f15.make('f32x4', sum, 0, 0, 1))
  assert.equal(liveLocation(v15.finish(), f15.finish()), null)
})

// ---------------------------------------------------------------------------------------------------
// Objects

test('every object kind: the WebGPU calls each makes, what is shared by key or text, and what never reaches WebGPU', async () => {
  const g = await gpuRig()
  const { rig, fake } = g
  const seen = spy(fake, ['createBuffer', 'createTexture', 'createSampler', 'createBindGroupLayout', 'createShaderModule', 'createRenderPipelineAsync', 'createComputePipelineAsync'])
  let mark = fake.calls.length
  const dev = rig.buffer('dev', 10 * 4, ['vertex', 'storage', 'copy-dst'])
  assert.deepEqual(callsSince(fake, mark), ['device.createBuffer'])
  assert.deepEqual(seen.at(-1)?.arg, { size: 40, usage: bufferUsage(['vertex', 'storage', 'copy-dst']), label: undefined })
  mark = fake.calls.length
  rig.buffer('up', 64, ['copy-src'], KIND.upload)
  rig.buffer('rb', 64, ['copy-dst'], KIND.readback)
  assert.deepEqual(callsSince(fake, mark), [], 'host memory never becomes a GPU object')
  mark = fake.calls.length
  const img = rig.image({ format: 'rgba16f', width: 16, height: 8, layers: 3, levels: 2, use: ['sampled', 'copy-dst'] })
  assert.deepEqual(seen.at(-1)?.arg, { size: [16, 8, 3], mipLevelCount: 2, sampleCount: 1, dimension: '2d', format: 'rgba16float', usage: imageUsage(['sampled', 'copy-dst']), label: undefined })
  rig.device.createView(img, { dims: '2d-array', levels: { base: 1, count: 1 }, layers: { base: 0, count: 3 } })
  rig.device.createSampler({ mag: 'linear', wrap: ['clamp', 'repeat', 'mirror'], lodMax: 4 })
  assert.deepEqual(callsSince(fake, mark), ['device.createTexture', 'texture.createView', 'device.createSampler'])
  assert.deepEqual(seen.at(-1)?.arg, { addressModeU: 'clamp-to-edge', addressModeV: 'repeat', addressModeW: 'mirror-repeat', magFilter: 'linear', minFilter: 'nearest', mipmapFilter: 'nearest', lodMinClamp: 0, lodMaxClamp: 4, maxAnisotropy: 1, label: undefined })
  // Compatible core layouts are one WebGPU layout.
  mark = fake.calls.length
  const L1 = rig.device.createBindingLayout({ entries: [{ binding: 1, kind: 'storage', stages: ['compute'] }, { binding: 0, kind: 'uniform', stages: ['vertex', 'fragment'] }], label: 'one' })
  rig.device.createBindingLayout({ entries: [{ binding: 0, kind: 'uniform', stages: ['fragment', 'vertex'] }, { binding: 1, kind: 'storage', stages: ['compute'] }], label: 'two' })
  assert.deepEqual(callsSince(fake, mark), ['device.createBindGroupLayout'])
  assert.deepEqual(lastArg<GPUBindGroupLayoutDescriptor>(seen).entries, [
    { binding: 0, visibility: 3, buffer: { type: 'uniform', hasDynamicOffset: false, minBindingSize: 0 } },
    { binding: 1, visibility: 4, buffer: { type: 'storage', hasDynamicOffset: false, minBindingSize: 0 } },
  ])
  const L2 = rig.layoutOf([
    { binding: 0, kind: 'image', stages: ['fragment'], sample: 'depth' },
    { binding: 1, kind: 'image', stages: ['fragment'], unfiltered: true, dims: '2d-array' },
    { binding: 2, kind: 'sampler', stages: ['fragment'], filtering: false },
    { binding: 3, kind: 'storage-image', stages: ['fragment'], format: 'r32f' },
    { binding: 4, kind: 'storage-read', stages: ['vertex'], dynamic: true },
    { binding: 5, kind: 'image', stages: ['fragment'], sample: 'uint' },
  ])
  assert.deepEqual(lastArg<GPUBindGroupLayoutDescriptor>(seen).entries, [
    { binding: 0, visibility: 2, texture: { sampleType: 'depth', viewDimension: '2d', multisampled: false } },
    { binding: 1, visibility: 2, texture: { sampleType: 'unfilterable-float', viewDimension: '2d-array', multisampled: false } },
    { binding: 2, visibility: 2, sampler: { type: 'non-filtering' } },
    { binding: 3, visibility: 2, storageTexture: { access: 'write-only', format: 'r32float', viewDimension: '2d' } },
    { binding: 4, visibility: 1, buffer: { type: 'read-only-storage', hasDynamicOffset: true, minBindingSize: 0 } },
    { binding: 5, visibility: 2, texture: { sampleType: 'uint', viewDimension: '2d', multisampled: false } },
  ])
  // A pipeline layout and a set are bookkeeping; a write makes the bind group.
  mark = fake.calls.length
  rig.device.createPipelineLayout({ sets: [L1] })
  const pool = rig.device.createBindingPool({ sets: 2 })
  const set = pool.allocate(L1)
  assert.deepEqual(callsSince(fake, mark), [])
  set.write([{ binding: 0, buffer: rig.buffer('ub', 256, ['uniform']) }, { binding: 1, buffer: dev }])
  assert.deepEqual(callsSince(fake, mark), ['device.createBuffer', 'device.createBindGroup'])
  // A storage image is bound through its view's first level and layer.
  const simg = rig.image({ format: 'r32f', width: 4, height: 4, levels: 2, use: ['storage'] })
  mark = fake.calls.length
  const sview = rig.device.createView(simg)
  assert.deepEqual(callsSince(fake, mark), ['texture.createView'])
  void L2
  void sview
  // Lenses are bookkeeping; a pipeline lowers them, and a module, a pipeline layout or a group layout is made once.
  mark = fake.calls.length
  const vl = rig.device.createLens(vertexLens([0]))
  const fl = rig.device.createLens(colorLens())
  assert.deepEqual(callsSince(fake, mark), [])
  const pl0 = rig.device.createPipelineLayout({ sets: [] })
  const info = { layout: pl0, vertex: { lens: vl, buffers: ONE_SLOT }, fragment: { lens: fl, outputs: [{ format: 'rgba8' as const }] } }
  rig.device.createRenderPipeline(info)
  assert.deepEqual(callsSince(fake, mark), ['device.createShaderModule', 'device.createShaderModule', 'device.createPipelineLayout', 'device.createRenderPipelineAsync'])
  const desc = seen.at(-1)?.arg as GPURenderPipelineDescriptor
  assert.equal(desc.vertex.entryPoint, 'ng_vertex')
  assert.deepEqual(desc.vertex.buffers, [{ arrayStride: 16, stepMode: 'vertex', attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x4' }] }])
  assert.deepEqual(desc.primitive, { topology: 'triangle-list', frontFace: 'ccw', cullMode: 'none' })
  assert.deepEqual(desc.multisample, { count: 1, mask: 0xffffffff, alphaToCoverageEnabled: false })
  assert.equal(desc.depthStencil, undefined)
  assert.deepEqual(desc.fragment?.targets, [{ format: 'rgba8unorm', writeMask: 15 }])
  mark = fake.calls.length
  rig.device.createRenderPipeline({ ...info, cull: 'back', front: 'cw' })
  assert.deepEqual(callsSince(fake, mark), ['device.createRenderPipelineAsync'], 'the modules and the layout are reused')
  // A pipeline with no attachment can never draw: WebGPU never sees it.
  mark = fake.calls.length
  rig.device.createRenderPipeline({ layout: pl0, vertex: { lens: vl, buffers: ONE_SLOT }, fragment: { lens: fl, outputs: [{ format: 'rgba8', mask: 0 }].map(() => null) } })
  rig.device.createRenderPipeline({ layout: pl0, vertex: { lens: vl, buffers: ONE_SLOT } })
  assert.deepEqual(callsSince(fake, mark), [])
  // A compute pipeline: the access of storage comes from the layout entry.
  const computeLayout = rig.device.createPipelineLayout({ sets: [rig.layoutOf([{ binding: 0, kind: 'storage', stages: ['compute'] }])] })
  mark = fake.calls.length
  rig.device.createComputePipeline({ layout: computeLayout, lens: rig.device.createLens(computeLens()) })
  assert.deepEqual(callsSince(fake, mark), ['device.createShaderModule', 'device.createPipelineLayout', 'device.createComputePipelineAsync'])
  assert.equal(lastArg<GPUComputePipelineDescriptor>(seen, 'createComputePipelineAsync').compute.entryPoint, 'ng_compute')
  assert.match(lastArg<GPUShaderModuleDescriptor>(seen, 'createShaderModule').code, /var<storage, read_write> r0/)
  await fake.flush()
  clean(g)
})

test('render pipeline descriptors: blends, masks, depth, samples, strips, attribute-less buffers, the live location and the generated fragment', async () => {
  const g = await gpuRig({ fake: { features: ['depth-clip-control'] } })
  const { rig, fake } = g
  const seen = spy(fake, ['createRenderPipelineAsync', 'createShaderModule'])
  const pl = rig.device.createPipelineLayout({ sets: [] })
  rig.pipeline({
    layout: pl,
    vertex: vertexLens([1]),
    buffers: [{ stride: 32, rate: 'instance', attributes: [] }, { stride: 20, attributes: [{ slot: 1, format: 'f32x4', offset: 4 }] }],
    fragment: colorLens(),
    outputs: [{ format: 'rgba8', mask: 5, blend: { color: { src: 'src-alpha', dst: 'one-minus-src-alpha' }, alpha: { src: 'one', dst: 'one', op: 'max' } } }, null, null],
    topology: 'triangle-strip',
    depth: { format: 'depth32f', write: true, compare: 'less', unclipped: true },
  })
  const d = seen.filter((s) => s.method === 'createRenderPipelineAsync').at(-1)?.arg as GPURenderPipelineDescriptor
  assert.deepEqual(d.vertex.buffers, [
    { arrayStride: 0, stepMode: 'instance', attributes: [] },
    { arrayStride: 20, stepMode: 'vertex', attributes: [{ shaderLocation: 1, offset: 4, format: 'float32x4' }] },
  ])
  assert.deepEqual(d.primitive, { topology: 'triangle-strip', frontFace: 'ccw', cullMode: 'none', unclippedDepth: true, stripIndexFormat: 'uint16' })
  assert.deepEqual(d.depthStencil, { format: 'depth32float', depthWriteEnabled: true, depthCompare: 'less' })
  assert.deepEqual(d.fragment?.targets, [{ format: 'rgba8unorm', writeMask: 5, blend: { color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha', operation: 'add' }, alpha: { srcFactor: 'one', dstFactor: 'one', operation: 'max' } } }])
  // A depth-only pipeline whose vertex lens may leave its position unwritten discards through a generated fragment.
  const mark = seen.length
  rig.pipeline({ layout: pl, vertex: unsureLens(), depth: { format: 'depth16' } })
  const made = seen.slice(mark)
  const codes = made.filter((s) => s.method === 'createShaderModule').map((s) => (s.arg as GPUShaderModuleDescriptor).code)
  assert.equal(codes.length, 2)
  assert.match(codes[0], /@location\(0\)/, 'the vertex module carries the live value at location 0')
  assert.match(codes[1], /discard/)
  const dd = made.find((s) => s.method === 'createRenderPipelineAsync')?.arg as GPURenderPipelineDescriptor
  assert.deepEqual(dd.fragment?.targets, [])
  assert.deepEqual(dd.depthStencil, { format: 'depth16unorm', depthWriteEnabled: false, depthCompare: 'always' })
  // Four samples.
  rig.pipeline({ layout: pl, vertex: vertexLens([]), fragment: colorLens() })
  rig.device.createRenderPipeline({ layout: pl, vertex: { lens: rig.device.createLens(vertexLens([])) }, fragment: { lens: rig.device.createLens(colorLens()), outputs: [{ format: 'rgba8' }] }, samples: 4 })
  assert.deepEqual(lastArg<GPURenderPipelineDescriptor>(seen).multisample, { count: 4, mask: 0xffffffff, alphaToCoverageEnabled: false })
  await fake.flush()
  clean(g)
})

test('labels reach GPU objects and debug groups only with the labels option', async () => {
  for (const labels of [false, true]) {
    const g = await gpuRig({ options: { labels } })
    const seen = spy(g.fake, ['createBuffer'])
    const b = g.rig.buffer('named', 64, ['copy-dst'])
    assert.equal((seen[0].arg as GPUBufferDescriptor).label, labels ? 'named' : undefined)
    const mark = g.fake.calls.length
    const f = g.rig.submit((l) => {
      l.beginGroup('outer')
      l.zeroBuffer(b, 0, 16)
      l.endGroup()
    })
    await g.fake.flush()
    assert.ok(f.signalled)
    const calls = callsSince(g.fake, mark)
    assert.equal(count(calls, 'encoder.pushDebugGroup'), labels ? 1 : 0)
    assert.equal(count(calls, 'encoder.popDebugGroup'), labels ? 1 : 0)
    clean(g)
  }
})

// ---------------------------------------------------------------------------------------------------
// Bytes, against the reference renderer

/**
 * Runs a scenario on the reference renderer and on the GPU back end over the fake, and returns what each read back.
 * The scenario submits its work and returns the function that reads the results once the fences are signalled.
 */
async function bothWays(scenario: (rig: Rig) => () => readonly Uint8Array[]): Promise<{ readonly soft: readonly Uint8Array[]; readonly gpu: readonly Uint8Array[]; readonly g: GpuRig }> {
  const soft = new Rig(softBackend())
  const readSoft = scenario(soft)
  const g = await gpuRig()
  const readGpu = scenario(g.rig)
  await g.fake.flush()
  return { soft: readSoft(), gpu: readGpu(), g }
}

function sameBytes(soft: readonly Uint8Array[], gpu: readonly Uint8Array[]): void {
  assert.equal(gpu.length, soft.length)
  soft.forEach((s, i) => {
    const k = s.findIndex((x, j) => x !== gpu[i][j])
    assert.equal(k, -1, `readout ${i}: first difference at byte ${k} (reference ${s[k]}, GPU ${gpu[i][k]})`)
    assert.equal(gpu[i].length, s.length)
  })
}

test('buffers: hoisted and staged uploads, updates and zeroes, across two lists of a submit, land the reference renderer\'s bytes in readback memory', async () => {
  const { soft, gpu, g } = await bothWays((rig) => {
    const up = rig.buffer('up', 1024, ['copy-src'], KIND.upload)
    const dev = rig.buffer('dev', 1024, ['copy-src', 'copy-dst', 'storage'])
    const dev2 = rig.buffer('dev2', 1024, ['copy-src', 'copy-dst'])
    const rb = rig.buffer('rb', 2048, ['copy-dst'], KIND.readback)
    rig.upload(up, pattern(1024, 1))
    const fence = rig.submit(
      (l) => {
        l.copyBuffer(up, dev, [{ from: 0, to: 0, size: 512 }])
        l.copyBuffer(dev, dev2, [{ from: 0, to: 256, size: 256 }])
        l.copyBuffer(up, dev, [{ from: 512, to: 512, size: 256 }, { from: 900, to: 800, size: 64 }])
        l.updateBuffer(dev2, 0, pattern(64, 2))
        l.updateBuffer(dev, 768, pattern(32, 3))
        l.zeroBuffer(dev, 400, 64)
        l.copyBuffer(dev, rb, [{ from: 0, to: 0, size: 1024 }])
        l.copyBuffer(dev2, rb, [{ from: 0, to: 1024, size: 512 }])
        l.copyBuffer(up, rb, [{ from: 4, to: 1536, size: 128 }])
        l.updateBuffer(rb, 1700, pattern(16, 4))
        l.zeroBuffer(rb, 1600, 32)
      },
      (l) => {
        l.updateBuffer(dev2, 512, pattern(128, 5))
        l.copyBuffer(dev2, rb, [{ from: 512, to: 1792, size: 128 }])
      },
    )
    return () => {
      assert.ok(fence.signalled)
      return [rig.readback(rb)]
    }
  })
  sameBytes(soft, gpu)
  const ops = g.fake.executed.map((e) => e.op)
  assert.ok(ops.includes('writeBuffer') && ops.includes('copyBufferToBuffer') && ops.includes('clearBuffer'))
  clean(g)
})

test('images: uploads hoisted and staged (rows repacked), copies between buffers and images and between images, one-row copies of any row length', async () => {
  const { soft, gpu, g } = await bothWays((rig) => {
    const up = rig.buffer('up', 8192, ['copy-src'], KIND.upload)
    rig.upload(up, pattern(8192, 11))
    const src = rig.buffer('src', 4096, ['copy-src', 'copy-dst'])
    const out = rig.buffer('out', 4096, ['copy-src', 'copy-dst'])
    const img = rig.image({ format: 'rgba8', width: 16, height: 8, layers: 2, levels: 2, use: ['copy-src', 'copy-dst'] })
    const img2 = rig.image({ format: 'rgba8', width: 16, height: 8, layers: 2, levels: 2, use: ['copy-src', 'copy-dst'] })
    const half = rig.image({ format: 'r16f', width: 8, height: 4, use: ['copy-src', 'copy-dst'] })
    const rb = rig.buffer('rb', 16384, ['copy-dst'], KIND.readback)
    const fence = rig.submit((l) => {
      l.copyBuffer(up, src, [{ from: 0, to: 0, size: 4096 }])
      l.copyBufferToImage(up, img, [{ offset: 256, rowBytes: 256, region: { width: 16, height: 8 } }])
      l.copyBufferToImage(up, img, [{ offset: 100, rowBytes: 512, region: { layer: 1, x: 2, y: 1, width: 5, height: 3 } }])
      l.copyBufferToImage(src, img, [{ offset: 0, rowBytes: 256, region: { level: 1, width: 8, height: 4 } }])
      l.copyBufferToImage(up, half, [{ offset: 6, rowBytes: 18, region: { x: 1, y: 2, width: 3, height: 1 } }, { offset: 2048, rowBytes: 256, region: { width: 8, height: 2 } }])
      l.copyImage(img, img2, [{ from: { x: 0, y: 0, width: 16, height: 8 }, to: {} }, { from: { level: 1, width: 8, height: 4 }, to: { level: 1, layer: 1 } }])
      l.copyImage(img, img2, [{ from: { layer: 1, x: 1, y: 1, width: 6, height: 3 }, to: { x: 9, y: 4 } }])
      l.copyImageToBuffer(img2, rb, [{ offset: 0, rowBytes: 256, region: { width: 16, height: 8 } }, { offset: 2048, rowBytes: 256, region: { level: 1, layer: 1, width: 8, height: 4 } }])
      l.copyImageToBuffer(img, out, [{ offset: 0, rowBytes: 256, region: { layer: 1, width: 16, height: 8 } }])
      l.copyBuffer(out, rb, [{ from: 0, to: 4096, size: 2048 }])
      l.copyImageToBuffer(img, rb, [{ offset: 7000, rowBytes: 12, region: { x: 3, y: 5, width: 3, height: 1 } }])
      l.copyImageToBuffer(half, rb, [{ offset: 8192, rowBytes: 256, region: { width: 8, height: 4 } }])
    })
    return () => {
      assert.ok(fence.signalled)
      return [rig.readback(rb)]
    }
  })
  sameBytes(soft, gpu)
  const ops = g.fake.executed.map((e) => e.op)
  for (const op of ['writeTexture', 'copyBufferToTexture', 'copyTextureToTexture', 'copyTextureToBuffer']) assert.ok(ops.includes(op), op)
  clean(g)
})

test('passes: pre-quantised clears of every colour kind, a resolve, depth cleared and read whole, and part of a depth level copied through scratch', async () => {
  const { soft, gpu, g } = await bothWays((rig) => {
    const rb = rig.buffer('rb', 32768, ['copy-dst'], KIND.readback)
    const dev = rig.buffer('dev', 4096, ['copy-src', 'copy-dst'])
    const formats: Format[] = ['rgba8', 'rgba8-srgb', 'bgra8', 'r8', 'rg8', 'r16f', 'rgba16f', 'r32f', 'rg32f', 'rgba32f', 'r32u', 'r32i']
    const clears = formats.map((f) => ({ f, a: attachment(rig, f, 4, 4) }))
    const ms = attachment(rig, 'rgba8', 4, 4, 4)
    const resolved = attachment(rig, 'rgba8', 4, 4)
    const d16 = attachment(rig, 'depth16', 8, 4)
    const d32 = attachment(rig, 'depth32f', 8, 4)
    const fence = rig.submit((l) => {
      for (const { f, a } of clears) {
        const value: [number, number, number, number] = FORMATS[f].kind === 'uint' ? [70000, 2, 3, 4] : FORMATS[f].kind === 'sint' ? [-5, 2, 3, 4] : [0.3, 0.62, 0.9, 0.5]
        l.beginPass({ colors: [{ view: a.view, load: 'clear', store: 'keep', clear: value }] })
        l.endPass()
      }
      l.beginPass({ colors: [{ view: ms.view, load: 'clear', store: 'any', clear: [0.2, 0.4, 0.6, 0.8], resolve: resolved.view }] })
      l.endPass()
      l.beginPass({ colors: [], depth: { view: d16.view, load: 'clear', store: 'keep', clear: 0.3 } })
      l.endPass()
      l.beginPass({ colors: [], depth: { view: d32.view, load: 'clear', store: 'keep', clear: 0.7 } })
      l.endPass()
      clears.forEach(({ a }, k) => l.copyImageToBuffer(a.image, rb, [{ offset: k * 256 * 4, rowBytes: 256, region: { width: 4, height: 4 } }]))
      l.copyImageToBuffer(resolved.image, rb, [{ offset: 16384, rowBytes: 256, region: { width: 4, height: 4 } }])
      l.copyImageToBuffer(d16.image, rb, [{ offset: 20480, rowBytes: 256, region: { width: 8, height: 4 } }])
      l.copyImageToBuffer(d32.image, rb, [{ offset: 24576, rowBytes: 256, region: { x: 2, y: 1, width: 4, height: 2 } }])
      l.copyImageToBuffer(d32.image, dev, [{ offset: 0, rowBytes: 256, region: { x: 1, y: 1, width: 3, height: 2 } }])
      l.copyBuffer(dev, rb, [{ from: 0, to: 28672, size: 1024 }])
    })
    return () => {
      assert.ok(fence.signalled)
      return [rig.readback(rb)]
    }
  })
  sameBytes(soft, gpu)
  clean(g)
})

test('float clears at the edge of each format\'s range land the reference\'s bytes; one that would be an infinity is refused by the core on both', async () => {
  const edges: [Format, [number, number, number, number]][] = [
    ['r16f', [65519, 0, 0, 1]],
    ['rgba16f', [-65519, 65504, 6e-8, 1]],
    ['r32f', [3.4028235677973362e38, 0, 0, 1]],
    ['rg32f', [-3.4028234663852886e38, 1e-45, 0, 1]],
    ['rgba32f', [1e38, -1e38, 3.4028235677973362e38, -3.4028235677973362e38]],
  ]
  const { soft, gpu, g } = await bothWays((rig) => {
    const rb = rig.buffer('rb', 256 * 4 * edges.length, ['copy-dst'], KIND.readback)
    const views = edges.map(([f]) => attachment(rig, f, 4, 4))
    const fence = rig.submit((l) => {
      edges.forEach(([, value], k) => {
        l.beginPass({ colors: [{ view: views[k].view, load: 'clear', store: 'keep', clear: value }] })
        l.endPass()
      })
      views.forEach((a, k) => l.copyImageToBuffer(a.image, rb, [{ offset: k * 1024, rowBytes: 256, region: { width: 4, height: 4 } }]))
    })
    return () => {
      assert.ok(fence.signalled)
      return [rig.readback(rb)]
    }
  })
  sameBytes(soft, gpu)
  const halves = new Uint16Array(gpu[0].buffer, gpu[0].byteOffset + 1024, 4)
  assert.deepEqual([...halves], [0xfbff, 0x7bff, 0x0001, 0x3c00], 'the largest finite halves, the smallest subnormal, and 1')
  assert.equal(new Float32Array(gpu[0].buffer, gpu[0].byteOffset + 2048, 1)[0], 3.4028234663852886e38)
  clean(g)
  for (const backend of [softBackend(), webgpuBackend(g.facts, { clock: new TestClock() })]) {
    const rig = new Rig(backend)
    for (const [format, value, channel] of [['r16f', [65520, 0, 0, 1], 0], ['rgba16f', [1e5, -1e5, 1, 1], 0], ['r32f', [1e39, 0, 0, 1], 0], ['rg32f', [0, -3.5e38, 0, 1], 1]] as const) {
      const a = attachment(rig, format, 4, 4)
      const list = rig.arena.allocate()
      list.begin()
      const f = faultOf(() => list.beginPass({ colors: [{ view: a.view, load: 'clear', store: 'keep', clear: value as unknown as [number, number, number, number] }] }))
      assert.equal(f.code, 'invalid', `${backend.name} ${format}`)
      assert.match(f.message, new RegExp(`the clear colour channel ${channel} \\S+ is past what ${format} holds: it would be an infinity`))
    }
  }
  clean(g)
})

test('host memory keeps the reference renderer\'s non-coherence: a forgotten flush or invalidate shows stale bytes on both', async () => {
  const { soft, gpu, g } = await bothWays((rig) => {
    const up = rig.buffer('up', 256, ['copy-src'], KIND.upload)
    const dev = rig.buffer('dev', 256, ['copy-src', 'copy-dst'])
    const rb = rig.buffer('rb', 256, ['copy-dst'], KIND.readback)
    rig.host(up).set(pattern(256, 21))
    ;(up.memory as NonNullable<Buffer['memory']>).flush(0, 64)
    const fence = rig.submit((l) => {
      l.copyBuffer(up, dev, [{ from: 0, to: 0, size: 256 }])
      l.copyBuffer(dev, rb, [{ from: 0, to: 0, size: 256 }])
    })
    return () => {
      assert.ok(fence.signalled)
      const stale = rig.host(rb).slice()
      ;(rb.memory as NonNullable<Buffer['memory']>).invalidate(0, 128)
      return [stale, rig.host(rb).slice()]
    }
  })
  sameBytes(soft, gpu)
  assert.ok(gpu[0].every((x) => x === 0), 'nothing invalidated yet')
  assert.ok(gpu[1].subarray(64, 128).every((x) => x === 0), 'past the flushed range the device saw zeroes')
  clean(g)
})

test('fuzzed copy lists between distinct resources land the reference renderer\'s bytes', async () => {
  for (const seed of [7, 8, 9]) {
    const { soft, gpu, g } = await bothWays((rig) => {
      const r = xorshift(seed)
      const int = (n: number): number => Math.floor(r() * n)
      const up = rig.buffer('up', 4096, ['copy-src'], KIND.upload)
      rig.upload(up, pattern(4096, seed))
      const bufs = [0, 1, 2].map((k) => rig.buffer(`b${k}`, 4096, ['copy-src', 'copy-dst']))
      const imgs = [0, 1].map(() => rig.image({ format: 'rgba8', width: 16, height: 8, use: ['copy-src', 'copy-dst'] }))
      const rb = rig.buffer('rb', 4 * 4096 + 2 * 4096, ['copy-dst'], KIND.readback)
      const fence = rig.submit((l) => {
        for (let n = 0; n < 40; n++) {
          const kind = int(6)
          const size = 4 * (1 + int(128))
          const from = 4 * int((4096 - size) / 4)
          const to = 4 * int((4096 - size) / 4)
          const w = 1 + int(16)
          const h = 1 + int(8)
          const region = { x: int(17 - w), y: int(9 - h), width: w, height: h }
          if (kind === 0) l.copyBuffer(up, bufs[int(3)], [{ from, to, size }])
          else if (kind === 1) {
            const a = int(3)
            l.copyBuffer(bufs[a], bufs[(a + 1 + int(2)) % 3], [{ from, to, size }])
          } else if (kind === 2) l.updateBuffer(bufs[int(3)], to, pattern(size, seed * 100 + n))
          else if (kind === 3) l.zeroBuffer(bufs[int(3)], to, size)
          else if (kind === 4) l.copyBufferToImage(int(2) === 0 ? up : bufs[int(3)], imgs[int(2)], [{ offset: 4 * int(64), rowBytes: h > 1 ? 256 : 4 * w, region }])
          else {
            const a = int(2)
            if (int(2) === 0) l.copyImage(imgs[a], imgs[1 - a], [{ from: region, to: { x: int(17 - w), y: int(9 - h) } }])
            else l.copyImageToBuffer(imgs[a], bufs[int(3)], [{ offset: 4 * int(256), rowBytes: h > 1 ? 256 : 4 * w, region }])
          }
        }
        bufs.forEach((b, k) => l.copyBuffer(b, rb, [{ from: 0, to: k * 4096, size: 4096 }]))
        imgs.forEach((img, k) => l.copyImageToBuffer(img, rb, [{ offset: (4 + k) * 4096, rowBytes: 256, region: { width: 16, height: 8 } }]))
      })
      return () => {
        assert.ok(fence.signalled)
        return [rig.readback(rb)]
      }
    })
    sameBytes(soft, gpu)
    clean(g)
  }
})

test('copy regions adjacent at the source but apart at the destination land apart, device to device and from upload memory alike', async () => {
  const { soft, gpu, g } = await bothWays((rig) => {
    const up = rig.buffer('up', 256, ['copy-src'], KIND.upload)
    rig.upload(up, pattern(256, 41))
    const a = rig.buffer('a', 256, ['copy-src', 'copy-dst'])
    const b = rig.buffer('b', 256, ['copy-src', 'copy-dst'])
    const c = rig.buffer('c', 256, ['copy-src', 'copy-dst'])
    const rb = rig.buffer('rb', 512, ['copy-dst'], KIND.readback)
    const regions = [{ from: 0, to: 0, size: 4 }, { from: 4, to: 8, size: 4 }, { from: 8, to: 12, size: 4 }, { from: 12, to: 32, size: 16 }]
    const fence = rig.submit((l) => {
      l.copyBuffer(up, a, [{ from: 0, to: 0, size: 256 }])
      l.copyBuffer(a, b, regions)
      l.copyBuffer(up, c, regions)
      l.copyBuffer(b, rb, [{ from: 0, to: 0, size: 256 }])
      l.copyBuffer(c, rb, [{ from: 0, to: 256, size: 256 }])
    })
    return () => {
      assert.ok(fence.signalled)
      return [rig.readback(rb)]
    }
  })
  sameBytes(soft, gpu)
  const want = pattern(256, 41)
  assert.deepEqual([...gpu[0].subarray(0, 16)], [...want.subarray(0, 4), 0, 0, 0, 0, ...want.subarray(4, 12)])
  assert.deepEqual([...gpu[0].subarray(256, 272)], [...want.subarray(0, 4), 0, 0, 0, 0, ...want.subarray(4, 12)])
  clean(g)
})

test('a fence\'s onSignal callback already reads the readback bytes of its submit', async () => {
  const { soft, gpu, g } = await bothWays((rig) => {
    const up = rig.buffer('up', 256, ['copy-src'], KIND.upload)
    rig.upload(up, pattern(256, 43))
    const dev = rig.buffer('dev', 1024, ['copy-src', 'copy-dst'])
    const rb = rig.buffer('rb', 256, ['copy-dst'], KIND.readback)
    const img = rig.image({ format: 'rgba8', width: 4, height: 4, use: ['copy-src', 'copy-dst'] })
    const rb2 = rig.buffer('rb2', 1024, ['copy-dst'], KIND.readback)
    let seen: Uint8Array[] = []
    const fence = rig.submit((l) => {
      l.copyBuffer(up, dev, [{ from: 0, to: 0, size: 256 }])
      l.copyBuffer(dev, rb, [{ from: 0, to: 0, size: 256 }])
      l.copyBufferToImage(dev, img, [{ offset: 0, rowBytes: 256, region: { width: 4, height: 2 } }])
      l.copyImageToBuffer(img, rb2, [{ offset: 0, rowBytes: 256, region: { width: 4, height: 4 } }])
    })
    fence.onSignal(() => {
      seen = [rig.readback(rb), rig.readback(rb2)]
    })
    return () => {
      assert.ok(fence.signalled)
      return seen
    }
  })
  sameBytes(soft, gpu)
  assert.deepEqual(gpu[0], pattern(256, 43))
  assert.deepEqual([...gpu[1].subarray(0, 16)], [...pattern(256, 43).subarray(0, 16)])
  clean(g)
})

test('images: a copy from device memory into another layer, and staged uploads into another level and layer, land the reference\'s bytes', async () => {
  const { soft, gpu, g } = await bothWays((rig) => {
    const up = rig.buffer('up', 4096, ['copy-src'], KIND.upload)
    rig.upload(up, pattern(4096, 45))
    const src = rig.buffer('src', 4096, ['copy-src', 'copy-dst'])
    const img = rig.image({ format: 'rgba8', width: 16, height: 8, layers: 2, levels: 2, use: ['copy-src', 'copy-dst'] })
    const rb = rig.buffer('rb', 8192, ['copy-dst'], KIND.readback)
    const fence = rig.submit((l) => {
      l.copyBuffer(up, src, [{ from: 0, to: 0, size: 4096 }])
      // From device memory: a copy-bt, into layer 1 only.
      l.copyBufferToImage(src, img, [{ offset: 1024, rowBytes: 256, region: { layer: 1, width: 16, height: 8 } }])
      // The image is touched earlier in the submit, so these uploads are staged: into level 1 of each layer.
      l.copyBufferToImage(up, img, [{ offset: 512, rowBytes: 256, region: { level: 1, width: 8, height: 4 } }])
      l.copyBufferToImage(up, img, [{ offset: 3000, rowBytes: 256, region: { level: 1, layer: 1, x: 2, y: 1, width: 3, height: 2 } }])
      for (const [k, level, layer] of [[0, 0, 0], [1, 0, 1], [2, 1, 0], [3, 1, 1]]) {
        const [width, height] = level === 0 ? [16, 8] : [8, 4]
        l.copyImageToBuffer(img, rb, [{ offset: k * 2048, rowBytes: 256, region: { level, layer, width, height } }])
      }
    })
    return () => {
      assert.ok(fence.signalled)
      return [rig.readback(rb)]
    }
  })
  sameBytes(soft, gpu)
  assert.ok(gpu[0].subarray(0, 2048).every((x) => x === 0), 'layer 0 of level 0 is never written')
  assert.deepEqual([...gpu[0].subarray(2048, 2112)], [...pattern(4096, 45).subarray(1024, 1088)])
  assert.deepEqual([...gpu[0].subarray(4096, 4128)], [...pattern(4096, 45).subarray(512, 544)])
  assert.ok(g.fake.executed.some((e) => e.op === 'copyBufferToTexture'))
  clean(g)
})

test('part of a depth32f level is copied through scratch texel for texel: the region\'s origin and rows kept', async () => {
  const g = await gpuRig()
  const { rig, fake } = g
  const textures: GPUTexture[] = []
  const d = fake.device as unknown as { createTexture: (x: GPUTextureDescriptor) => GPUTexture }
  const make = d.createTexture.bind(d)
  d.createTexture = (x) => {
    const t = make(x)
    textures.push(t)
    return t
  }
  const depth = attachment(rig, 'depth32f', 8, 4)
  const texture = textures.at(-1)
  assert.ok(texture !== undefined)
  const dev = rig.buffer('dev', 1024, ['copy-src', 'copy-dst'])
  const rb = rig.buffer('rb', 1024, ['copy-dst'], KIND.readback)
  rig.submit((l) => {
    l.beginPass({ colors: [], depth: { view: depth.view, load: 'clear', store: 'keep', clear: 0 } })
    l.endPass()
  })
  await fake.flush()
  // Each texel holds its own index, as a draw could have left it (the fake runs no draw).
  const texels = new Float32Array(32).map((_, i) => i / 32)
  fake.textureBytes(texture).set(new Uint8Array(texels.buffer))
  const fence = rig.submit((l) => {
    l.copyImageToBuffer(depth.image, dev, [{ offset: 0, rowBytes: 256, region: { x: 2, y: 1, width: 3, height: 2 } }, { offset: 512, rowBytes: 4, region: { x: 5, y: 3, width: 1, height: 1 } }])
    l.copyBuffer(dev, rb, [{ from: 0, to: 0, size: 1024 }])
  })
  await fake.flush()
  assert.ok(fence.signalled)
  const out = rig.readback(rb)
  const at = (offset: number, n: number): number[] => [...new Float32Array(out.buffer, out.byteOffset + offset, n)].map((x) => x * 32)
  assert.deepEqual([at(0, 3), at(256, 3), at(512, 1)], [[10, 11, 12], [18, 19, 20], [29]])
  assert.ok(callsSince(fake, 0).includes('encoder.copyBufferToTexture'), 'through a scratch texture')
  clean(g)
})

// ---------------------------------------------------------------------------------------------------
// Draws and dispatches, by what was encoded

test('draws: only the sets a pipeline reads are bound (EMPTY elsewhere), the zero block without constants, a slot with them, zero counts dropped', async () => {
  const g = await gpuRig()
  const { rig, fake, facts } = g
  const rt = attachment(rig)
  const vb = rig.buffer('vb', 256, ['vertex'])
  const ib = rig.buffer('ib', 64, ['index'])
  const L = rig.layoutOf(UNIFORM_ENTRY)
  const s0 = rig.set(L, [{ binding: 0, buffer: rig.buffer('ub0', 256, ['uniform']) }])
  const s1 = rig.set(L, [{ binding: 0, buffer: rig.buffer('ub1', 256, ['uniform']) }])
  const layout = rig.device.createPipelineLayout({ sets: [L, L], constants: { size: 16, stages: ['vertex'] } })
  const p1 = rig.pipeline({ layout, vertex: vertexLens([0], [1]), buffers: ONE_SLOT, fragment: colorLens() })
  const p2 = rig.pipeline({ layout, vertex: vertexLens([0], [0], true), buffers: ONE_SLOT, fragment: colorLens() })
  await fake.flush()
  const mark = fake.executed.length
  const fence = rig.submit((l) => {
    l.beginPass({ colors: [{ view: rt.view, load: 'clear', store: 'keep' }] })
    l.bindSets(layout, 0, [s0, s1])
    l.bindVertices(0, [{ buffer: vb }])
    l.bindIndices(ib, 0, 'u16')
    l.bindPipeline(p1)
    l.draw(3)
    l.draw(0)
    l.draw(3, 0)
    l.bindPipeline(p2)
    l.setConstants(layout, 0, new Float32Array([1, 2, 3, 4]))
    l.drawIndexed(6, 2, 1, 0, 1)
    l.endPass()
  })
  await fake.flush()
  assert.ok(fence.signalled)
  const ran = fake.executed.slice(mark)
  const draws = ran.filter((e) => e.op === 'draw' || e.op === 'drawIndexed')
  assert.deepEqual(draws.map((e) => [e.op, ...e.args]), [['draw', 3, 1, 0, 0], ['drawIndexed', 6, 2, 1, 0, 1]], 'the zero-count draws are dropped')
  const [a, b] = draws
  assert.equal(a.groups?.[0], facts.shared.emptyGroup, 'p1 reads set 1 only')
  assert.notEqual(a.groups?.[1], facts.shared.emptyGroup)
  assert.equal(a.groups?.[2], facts.shared.emptyGroup)
  assert.equal(a.groups?.[3], facts.shared.zeroGroup, 'no constants, no vertex checks: the zero block')
  assert.notEqual(b.groups?.[0], facts.shared.emptyGroup)
  assert.equal(b.groups?.[1], facts.shared.emptyGroup, 'p2 reads set 0 only')
  assert.notEqual(b.groups?.[3], facts.shared.zeroGroup, 'constants: a slot of a slot page')
  assert.equal((b.index as { format: string } | null)?.format, 'uint16')
  // The slot page is written from slot 1 (slot 0 of page 0 stays zero), before the submit.
  assert.deepEqual(ran.filter((e) => e.op === 'writeBuffer').map((e) => e.args), [[256, 256]])
  assert.equal(ran.findIndex((e) => e.op === 'writeBuffer'), 0)
  clean(g)
})

test('draw state reaches WebGPU as recorded: vertex and index offsets, first instance, viewport depth range, scissor origin, blend constant, rebinds', async () => {
  const g = await gpuRig()
  const { rig, fake } = g
  const rt = attachment(rig, 'rgba8', 8, 8)
  const vb = rig.buffer('vb', 512, ['vertex'])
  const ib = rig.buffer('ib', 64, ['index'])
  const pl = rig.device.createPipelineLayout({ sets: [] })
  const p = rig.pipeline({ layout: pl, vertex: vertexLens([0]), buffers: ONE_SLOT, fragment: colorLens() })
  await fake.flush()
  const mark = fake.executed.length
  const f = rig.submit((l) => {
    l.beginPass({ colors: [{ view: rt.view, load: 'clear', store: 'keep' }] })
    l.bindPipeline(p)
    l.bindVertices(0, [{ buffer: vb, offset: 64 }])
    l.bindIndices(ib, 8, 'u16')
    l.setViewport({ x: 1, y: 2, width: 4, height: 4, near: 0.25, far: 0.75 })
    l.setScissor({ x: 3, y: 1, width: 2, height: 2 })
    l.setBlendConstant([0.5, 0.25, 0.125, 1])
    l.draw(3, 2, 0, 1)
    l.drawIndexed(3, 1, 0, 0, 0)
    // The same buffers bound again at another offset, and the same index buffer and offset with another type.
    l.bindVertices(0, [{ buffer: vb, offset: 128 }])
    l.bindIndices(ib, 8, 'u32')
    l.drawIndexed(3, 1, 0, 0, 0)
    l.endPass()
  })
  await fake.flush()
  assert.ok(f.signalled)
  const draws = fake.executed.slice(mark).filter((e) => e.op === 'draw' || e.op === 'drawIndexed')
  assert.deepEqual(draws.map((d) => [d.op, ...d.args]), [['draw', 3, 2, 0, 1], ['drawIndexed', 3, 1, 0, 0, 0], ['drawIndexed', 3, 1, 0, 0, 0]])
  assert.deepEqual(draws.map((d) => d.vertex?.map((v) => [v.slot, v.offset])), [[[0, 64]], [[0, 64]], [[0, 128]]])
  assert.deepEqual(draws.map((d) => (d.index === null || d.index === undefined ? null : [d.index.format, d.index.offset])), [null, ['uint16', 8], ['uint32', 8]], 'the index buffer is bound for the first indexed draw')
  for (const d of draws) {
    assert.deepEqual(d.viewport, [1, 2, 4, 4, 0.25, 0.75])
    assert.deepEqual(d.scissor, [3, 1, 2, 2])
    assert.deepEqual(d.blend, [0.5, 0.25, 0.125, 1])
  }
  clean(g)
})

/** Records every setBindGroup call on the passes of encoders made from now on: the index, and the dynamic offsets. */
function groupCalls(fake: FakeGpu): { readonly index: number; readonly offsets: readonly number[] }[] {
  const seen: { index: number; offsets: readonly number[] }[] = []
  const d = fake.device as unknown as { createCommandEncoder: (x?: GPUCommandEncoderDescriptor) => GPUCommandEncoder }
  const real = d.createCommandEncoder.bind(d)
  const wrap = <P extends { setBindGroup: (...a: never[]) => unknown }>(pass: P): P => {
    const set = (pass.setBindGroup as (...a: unknown[]) => unknown).bind(pass)
    ;(pass as unknown as { setBindGroup: (...a: unknown[]) => unknown }).setBindGroup = (index: unknown, group: unknown, offsets?: unknown) => {
      seen.push({ index: index as number, offsets: [...((offsets as Iterable<number> | undefined) ?? [])] })
      return offsets === undefined ? set(index, group) : set(index, group, offsets)
    }
    return pass
  }
  d.createCommandEncoder = (x) => {
    const e = real(x)
    const render = e.beginRenderPass.bind(e)
    const compute = e.beginComputePass.bind(e)
    e.beginRenderPass = (desc) => wrap(render(desc))
    e.beginComputePass = (desc) => wrap(compute(desc))
    return e
  }
  return seen
}

test('dynamic offsets reach WebGPU split per set, in binding order, and a group is set again only when its set or offsets change', async () => {
  const g = await gpuRig()
  const { rig, fake } = g
  const rt = attachment(rig)
  const A = rig.layoutOf([{ binding: 1, kind: 'uniform', stages: ['vertex'], dynamic: true }, { binding: 0, kind: 'uniform', stages: ['vertex'], dynamic: true }])
  const B = rig.layoutOf([{ binding: 0, kind: 'uniform', stages: ['vertex'], dynamic: true }])
  const ub = rig.buffer('ub', 4096, ['uniform'])
  const sa = rig.set(A, [{ binding: 0, buffer: ub, offset: 0, size: 256 }, { binding: 1, buffer: ub, offset: 256, size: 256 }])
  const sb = rig.set(B, [{ binding: 0, buffer: ub, offset: 512, size: 256 }])
  const layout = rig.device.createPipelineLayout({ sets: [A, B] })
  const v = lens('vertex')
  const x = v.read(v.uniform(0, 0, { v: 'f32x4' }), 'v')
  const y = v.read(v.uniform(0, 1, { v: 'f32x4' }), 'v')
  const z = v.read(v.uniform(1, 0, { v: 'f32x4' }), 'v')
  v.position(v.add(v.add(x, y), z))
  const p = rig.pipeline({ layout, vertex: v.finish(), fragment: colorLens() })
  await fake.flush()
  const calls = groupCalls(fake)
  const f = rig.submit((l) => {
    l.beginPass({ colors: [{ view: rt.view, load: 'clear', store: 'keep' }] })
    l.bindPipeline(p)
    // The core's offsets run set by set and, within a set, binding by binding.
    l.bindSets(layout, 0, [sa, sb], [256, 512, 768])
    l.draw(3)
    l.draw(3)
    l.bindSets(layout, 1, [sb], [1024])
    l.draw(3)
    l.bindSets(layout, 0, [sa], [256, 768])
    l.draw(3)
    l.endPass()
  })
  await fake.flush()
  assert.ok(f.signalled)
  assert.deepEqual(calls.filter((c) => c.index < 3), [
    { index: 0, offsets: [256, 512] },
    { index: 1, offsets: [768] },
    { index: 2, offsets: [] },
    { index: 1, offsets: [1024] },
    { index: 0, offsets: [256, 768] },
  ])
  clean(g)
})

test('dispatches share a compute pass and bind all four groups; a pipeline variant per strip index format, the uint32 one made when a draw needs it', async () => {
  const g = await gpuRig()
  const { rig, fake, facts } = g
  const st = rig.buffer('st', 256, ['storage'])
  const L = rig.layoutOf([{ binding: 0, kind: 'storage', stages: ['compute'] }])
  const layout = rig.device.createPipelineLayout({ sets: [L] })
  const cp = rig.device.createComputePipeline({ layout, lens: rig.device.createLens(computeLens()) })
  const set = rig.set(L, [{ binding: 0, buffer: st }])
  const seen = spy(fake, ['createRenderPipelineAsync'])
  const rt = attachment(rig)
  const vb = rig.buffer('vb', 256, ['vertex'])
  const ib = rig.buffer('ib', 64, ['index'])
  const pl0 = rig.device.createPipelineLayout({ sets: [] })
  const strip = rig.pipeline({ layout: pl0, vertex: vertexLens([0]), buffers: ONE_SLOT, fragment: colorLens(), topology: 'triangle-strip' })
  assert.equal((seen[0].arg as GPURenderPipelineDescriptor).primitive?.stripIndexFormat, 'uint16', 'the uint16 variant is made at once')
  await fake.flush()
  const mark = fake.calls.length
  const fence = rig.submit((l) => {
    l.bindSets(layout, 0, [set])
    l.bindPipeline(cp)
    l.dispatch(2, 3, 1)
    l.dispatch(0)
    l.beginPass({ colors: [{ view: rt.view, load: 'keep', store: 'keep' }] })
    l.bindVertices(0, [{ buffer: vb }])
    l.bindPipeline(strip)
    l.draw(4)
    l.bindIndices(ib, 0, 'u32')
    l.drawIndexed(4)
    l.endPass()
  })
  assert.equal(seen.length, 2, 'the uint32 variant is started by the submit')
  assert.equal((seen[1].arg as GPURenderPipelineDescriptor).primitive?.stripIndexFormat, 'uint32')
  assert.equal(count(callsSince(fake, mark), 'queue.submit'), 0, 'the submit waits for it')
  assert.ok(!fence.signalled)
  await fake.flush()
  assert.ok(fence.signalled)
  const calls = callsSince(fake, mark)
  assert.equal(count(calls, 'encoder.beginComputePass'), 1)
  assert.equal(count(calls, 'queue.submit'), 1)
  const ran = fake.executed.filter((e) => e.op === 'dispatch')
  assert.deepEqual(ran.map((e) => e.args), [[2, 3, 1], [0, 1, 1]])
  assert.deepEqual(ran[0].groups?.slice(1), [facts.shared.emptyGroup, facts.shared.emptyGroup, facts.shared.zeroGroup])
  const draws = fake.executed.filter((e) => e.op === 'draw' || e.op === 'drawIndexed')
  assert.notEqual(draws[0].pipeline, draws[1].pipeline, 'two variants')
  clean(g)
})

test('a list submitted again is planned once: its pass descriptor is the same object, and every submit is one queue submit with one done, in order', async () => {
  const g = await gpuRig()
  const { rig, fake } = g
  const rt = attachment(rig)
  const dev = rig.buffer('dev', 256, ['copy-dst'])
  const descs: GPURenderPassDescriptor[] = []
  const d = fake.device as unknown as { createCommandEncoder: (x?: GPUCommandEncoderDescriptor) => GPUCommandEncoder }
  const real = d.createCommandEncoder.bind(d)
  d.createCommandEncoder = (x) => {
    const e = real(x) as GPUCommandEncoder & { beginRenderPass: GPUCommandEncoder['beginRenderPass'] }
    const begin = e.beginRenderPass.bind(e)
    e.beginRenderPass = (desc) => {
      descs.push(desc)
      return begin(desc)
    }
    return e
  }
  const list = rig.list((l) => {
    l.beginPass({ colors: [{ view: rt.view, load: 'clear', store: 'keep', clear: [1, 0, 0, 1] }] })
    l.endPass()
  }, false)
  // The same list, each time its last run is done (the core refuses a list that is still pending).
  for (let k = 0; k < 3; k++) {
    const f = rig.device.createFence()
    rig.queue.submit([{ lists: [list] }], f)
    assert.ok(!f.signalled, 'done comes later, from a promise')
    await fake.flush()
    assert.ok(f.signalled)
  }
  assert.equal(descs.length, 3)
  assert.ok(descs[1] === descs[0] && descs[2] === descs[0])
  // Several submits in flight at once: one queue submit each, and their dones in submission order.
  const order: number[] = []
  const lists = [0, 1, 2].map((k) => rig.list((l) => l.zeroBuffer(dev, 64 * k, 64), false))
  const fences = [0, 1, 2].map((k) => {
    const f = rig.device.createFence()
    f.onSignal(() => order.push(k))
    return f
  })
  const mark = fake.calls.length
  lists.forEach((l, k) => rig.queue.submit([{ lists: [l] }], fences[k]))
  assert.deepEqual(order, [])
  await fake.flush()
  assert.deepEqual(order, [0, 1, 2])
  assert.equal(count(callsSince(fake, mark), 'queue.submit'), 3)
  // Several lists of one submit: one queue submit, one done.
  const mark2 = fake.calls.length
  const f = rig.submit(
    (l) => l.zeroBuffer(rig.buffer('a', 64, ['copy-dst']), 0, 64),
    (l) => l.zeroBuffer(rig.buffer('b', 64, ['copy-dst']), 0, 64),
  )
  await fake.flush()
  assert.ok(f.signalled)
  assert.equal(count(callsSince(fake, mark2), 'queue.submit'), 1)
  assert.equal(count(callsSince(fake, mark2), 'device.createCommandEncoder'), 1)
  clean(g)
})

test('the arena: pages and staging are reused from submit to submit, and destroyed once unused for 120 submits', async () => {
  const g = await gpuRig()
  const { rig, fake } = g
  const dev = rig.buffer('dev', 256, ['copy-src', 'copy-dst'])
  const rb = rig.buffer('rb', 256, ['copy-dst'], KIND.readback)
  const seen = spy(fake, ['createBuffer'])
  const readback = (): void => {
    rig.submit((l) => {
      l.updateBuffer(dev, 0, pattern(16, 1))
      l.updateBuffer(dev, 0, pattern(16, 2))
      l.copyBuffer(dev, rb, [{ from: 0, to: 0, size: 256 }])
    })
  }
  readback()
  await fake.flush()
  readback()
  await fake.flush()
  const made = seen.map((s) => (s.arg as GPUBufferDescriptor).usage)
  assert.equal(made.filter((u) => u === STAGING_USAGE).length, 1, 'one staging buffer, reused once it is unmapped')
  assert.equal(made.length, 2, 'a work page (the staged update) and a staging buffer; no slot page, as nothing drew')
  const mark = fake.calls.length
  for (let n = 0; n < 121; n++) rig.submit((l) => l.zeroBuffer(dev, 0, 16))
  await fake.flush()
  assert.equal(count(callsSince(fake, mark), 'buffer.destroy'), 2, 'the work page and the staging buffer')
  clean(g)
})

// ---------------------------------------------------------------------------------------------------
// The hold

test('the hold: a submit naming a pipeline still compiling waits with its host bytes taken, later submits wait behind it, and destroys wait for it', async () => {
  const g = await gpuRig()
  const { rig, fake } = g
  const up = rig.buffer('up', 256, ['copy-src'], KIND.upload)
  const dev = rig.buffer('dev', 256, ['copy-src', 'copy-dst', 'vertex'])
  const rb = rig.buffer('rb', 256, ['copy-dst'], KIND.readback)
  const other = rig.buffer('other', 64, ['copy-dst'])
  const rt = attachment(rig)
  fake.hold('pipeline')
  const p = rig.pipeline({ layout: rig.device.createPipelineLayout({ sets: [] }), vertex: vertexLens([0]), buffers: ONE_SLOT, fragment: colorLens() })
  rig.upload(up, pattern(256, 31))
  const order: string[] = []
  const mark = fake.calls.length
  const f1 = rig.submit((l) => {
    l.copyBuffer(up, dev, [{ from: 0, to: 0, size: 256 }])
    l.beginPass({ colors: [{ view: rt.view, load: 'clear', store: 'keep' }] })
    l.bindVertices(0, [{ buffer: dev }])
    l.bindPipeline(p)
    l.draw(3)
    l.endPass()
    l.copyBuffer(dev, rb, [{ from: 0, to: 0, size: 256 }])
  })
  f1.onSignal(() => order.push('first'))
  rig.upload(up, pattern(256, 32))
  const f2 = rig.submit((l) => l.zeroBuffer(other, 0, 64))
  f2.onSignal(() => order.push('second'))
  // With checks off, a buffer the held work reads may be destroyed now; WebGPU sees the destroy once the work is submitted.
  dev.destroy()
  assert.deepEqual(callsSince(fake, mark), [], 'nothing reached WebGPU: not the work, not the destroy')
  await fake.flush()
  assert.ok(!f1.signalled && !f2.signalled)
  fake.release('pipeline')
  await fake.flush()
  assert.deepEqual(order, ['first', 'second'])
  const calls = callsSince(fake, mark)
  assert.equal(count(calls, 'queue.submit'), 2)
  assert.ok(calls.indexOf('buffer.destroy') > calls.indexOf('queue.submit'), 'the destroy runs after the held work is submitted')
  assert.deepEqual(rig.readback(rb), pattern(256, 31), 'the bytes flushed before the submit, not after')
  clean(g)
})

test('the hold takes staged host bytes at submit too: an upload into a buffer touched earlier, and one straight into readback memory', async () => {
  const g = await gpuRig()
  const { rig, fake } = g
  const up = rig.buffer('up', 256, ['copy-src'], KIND.upload)
  const dev = rig.buffer('dev', 256, ['copy-src', 'copy-dst', 'vertex'])
  const rb = rig.buffer('rb', 512, ['copy-dst'], KIND.readback)
  const img = rig.image({ format: 'rgba8', width: 4, height: 4, use: ['copy-src', 'copy-dst'] })
  const rt = attachment(rig)
  fake.hold('pipeline')
  const p = rig.pipeline({ layout: rig.device.createPipelineLayout({ sets: [] }), vertex: vertexLens([0]), buffers: ONE_SLOT, fragment: colorLens() })
  rig.upload(up, pattern(256, 47))
  const f = rig.submit((l) => {
    l.zeroBuffer(dev, 0, 256)
    l.copyBuffer(up, dev, [{ from: 0, to: 0, size: 256 }])
    l.copyBufferToImage(dev, img, [{ offset: 0, rowBytes: 16, region: { width: 4, height: 1 } }])
    l.copyBufferToImage(up, img, [{ offset: 64, rowBytes: 4, region: { x: 1, y: 1, width: 1, height: 1 } }])
    l.beginPass({ colors: [{ view: rt.view, load: 'clear', store: 'keep' }] })
    l.bindVertices(0, [{ buffer: dev }])
    l.bindPipeline(p)
    l.draw(3)
    l.endPass()
    l.copyBuffer(dev, rb, [{ from: 0, to: 0, size: 256 }])
    l.copyBuffer(up, rb, [{ from: 128, to: 256, size: 64 }])
    l.copyImageToBuffer(img, rb, [{ offset: 320, rowBytes: 4, region: { x: 1, y: 1, width: 1, height: 1 } }])
  })
  rig.upload(up, pattern(256, 48))
  await fake.flush()
  assert.ok(!f.signalled)
  fake.release('pipeline')
  await fake.flush()
  assert.ok(f.signalled)
  const out = rig.readback(rb)
  const want = pattern(256, 47)
  assert.deepEqual(out.subarray(0, 256), want, 'the staged upload into dev')
  assert.deepEqual(out.subarray(256, 320), want.subarray(128, 192), 'the upload straight into readback memory')
  assert.deepEqual(out.subarray(320, 324), want.subarray(64, 68), 'the staged image upload')
  clean(g)
})

test('dones keep submit order: a submit with nothing to read back waits for the readback submitted before it', async () => {
  const g = await gpuRig()
  const { rig, fake } = g
  const dev = rig.buffer('dev', 256, ['copy-src', 'copy-dst'])
  const rb = rig.buffer('rb', 256, ['copy-dst'], KIND.readback)
  const other = rig.buffer('other', 64, ['copy-dst'])
  const order: number[] = []
  fake.hold('map')
  rig.submit((l) => {
    l.updateBuffer(dev, 0, pattern(16, 49))
    l.copyBuffer(dev, rb, [{ from: 0, to: 0, size: 256 }])
  }).onSignal(() => order.push(1))
  rig.submit((l) => l.zeroBuffer(other, 0, 64)).onSignal(() => order.push(2))
  await fake.flush()
  assert.deepEqual(order, [], 'the second waits behind the first\'s map')
  fake.release('map')
  await fake.flush()
  assert.deepEqual(order, [1, 2])
  assert.deepEqual(rig.readback(rb).subarray(0, 16), pattern(16, 49))
  clean(g)
})

test('the hold limit is kept with a clock whose wakes come early: the device is lost once the limit passes, not before', async () => {
  const { facts, fake } = await prepared()
  const clock = new TestClock()
  const wake = clock.wake
  // A wake that comes a millisecond early (timers may), so the hold finds time left and must wait again.
  const early: HoldClock = { now: clock.now, wake: (ms, run) => wake(Math.max(0, ms - 1), run) }
  const losses: string[] = []
  const rig = new Rig(webgpuBackend(facts, { clock: early, onLost: (r) => losses.push(r), holdLimitMs: 1000 }))
  fake.hold('pipeline')
  const { list } = dispatchOn(rig)
  const f = rig.device.createFence()
  rig.queue.submit([{ lists: [list] }], f)
  clock.advance(999)
  assert.equal(rig.device.lost(), null, 'a millisecond left')
  clock.advance(1)
  assert.deepEqual(losses, ['hold: a pipeline did not finish compiling in 1 s'])
  assert.ok(!f.signalled)
})

// ---------------------------------------------------------------------------------------------------
// Loss

/** Asserts the device is lost with a reason matching, onLost was told once, and the next call is refused with code device. */
function lostWith(g: GpuRig, reason: RegExp): void {
  const lost = g.rig.device.lost()
  assert.ok(lost !== null, 'the device is lost')
  assert.match(lost, reason)
  assert.equal(g.losses.length, 1)
  assert.equal(g.losses[0], lost)
  const f = faultOf(() => g.rig.submit((l) => l.zeroBuffer(g.rig.buffer('after', 16, ['copy-dst']), 0, 16)))
  assert.equal(f.code, 'device')
}

test('loss: device.lost loses the device with the browser\'s reason and message; done is never called after, and staging in flight is dropped', async () => {
  const idle = await gpuRig()
  idle.fake.lose('unknown', 'the GPU process went away')
  await idle.fake.flush()
  lostWith(idle, /^unknown: the GPU process went away$/)

  // A readback in flight: its map is refused by the loss (whichever of the two the browser settles first names the
  // loss), its done never comes, and its staging buffer is destroyed.
  const g = await gpuRig()
  const rb = g.rig.buffer('rb', 64, ['copy-dst'], KIND.readback)
  const dev = g.rig.buffer('dev', 64, ['copy-src', 'copy-dst'])
  const f = g.rig.submit((l) => l.copyBuffer(dev, rb, [{ from: 0, to: 0, size: 64 }]))
  const mark = g.fake.calls.length
  g.fake.lose('unknown', 'the GPU process went away')
  await g.fake.flush()
  assert.ok(!f.signalled)
  lostWith(g, /^(unknown: the GPU process went away|mapAsync: rejected \(.*\))$/)
  assert.equal(count(callsSince(g.fake, mark), 'buffer.destroy'), 1, 'the staging buffer')
})

test('loss: an error of each scope filter in a submit loses the device; a WebGPU validation error is named a back-end bug', async () => {
  const cases: [string, 'validation' | 'out-of-memory' | 'internal', RegExp][] = [
    ['queue.submit', 'out-of-memory', /^memory: submit: no room$/],
    ['queue.submit', 'internal', /^internal: submit: no room$/],
    ['encoder.finish', 'validation', /^validation: submit: no room \(WebGPU refused what the core accepted, a bug of the GPU back end\)$/],
  ]
  for (const [method, type, reason] of cases) {
    const g = await gpuRig()
    const b = g.rig.buffer('b', 64, ['copy-dst'])
    g.fake.raiseOn(method, type, 'no room')
    const f = g.rig.submit((l) => l.zeroBuffer(b, 0, 64))
    await g.fake.flush()
    assert.ok(!f.signalled, 'no done after a loss')
    lostWith(g, reason)
  }
})

test('loss: a rejected error scope pop, a refused pipeline (with its modules\' messages) and a refused map each lose the device', async () => {
  const a = await gpuRig()
  a.fake.failNext('scope')
  const fa = a.rig.submit((l) => l.zeroBuffer(a.rig.buffer('b', 64, ['copy-dst']), 0, 64))
  await a.fake.flush()
  assert.ok(!fa.signalled)
  lostWith(a, /the error scopes could not be read/)

  const b = await gpuRig()
  b.fake.failNext('pipeline')
  b.rig.pipeline({ layout: b.rig.device.createPipelineLayout({ sets: [] }), vertex: vertexLens([0]), buffers: ONE_SLOT, fragment: colorLens() })
  await b.fake.flush()
  lostWith(b, /^pipeline: WebGPU refused a render pipeline \(internal\): /)
  assert.deepEqual(b.fake.unscoped(), [])

  const c = await gpuRig()
  const dev = c.rig.buffer('dev', 64, ['copy-src', 'copy-dst'])
  const rb = c.rig.buffer('rb', 64, ['copy-dst'], KIND.readback)
  c.fake.failNext('map')
  const fc = c.rig.submit((l) => l.copyBuffer(dev, rb, [{ from: 0, to: 0, size: 64 }]))
  await c.fake.flush()
  assert.ok(!fc.signalled)
  lostWith(c, /^mapAsync: rejected \(/)
})

test('loss: a submit held past the hold limit loses the device, its work dropped for good', async () => {
  const g = await gpuRig({ options: { holdLimitMs: 5000 } })
  const { rig, fake, clock } = g
  const rt = attachment(rig)
  const vb = rig.buffer('vb', 256, ['vertex'])
  fake.hold('pipeline')
  const p = rig.pipeline({ layout: rig.device.createPipelineLayout({ sets: [] }), vertex: vertexLens([0]), buffers: ONE_SLOT, fragment: colorLens() })
  const f = rig.submit((l) => {
    l.beginPass({ colors: [{ view: rt.view, load: 'clear', store: 'keep' }] })
    l.bindVertices(0, [{ buffer: vb }])
    l.bindPipeline(p)
    l.draw(3)
    l.endPass()
  })
  clock.advance(4999)
  assert.equal(rig.device.lost(), null)
  clock.advance(1)
  lostWith(g, /^hold: a pipeline did not finish compiling in 5 s$/)
  const mark = fake.calls.length
  fake.release('pipeline')
  await fake.flush()
  assert.ok(!f.signalled)
  assert.equal(count(callsSince(fake, mark), 'queue.submit'), 0)
})

test('loss: held work that raises when it is run, once its pipeline is ready, loses the device (the core already took the submit)', async () => {
  const g = await gpuRig()
  const { rig, fake } = g
  const rt = attachment(rig)
  const vb = rig.buffer('vb', 256, ['vertex'])
  fake.hold('pipeline')
  const p = rig.pipeline({ layout: rig.device.createPipelineLayout({ sets: [] }), vertex: vertexLens([0]), buffers: ONE_SLOT, fragment: colorLens() })
  const f = rig.submit((l) => {
    l.beginPass({ colors: [{ view: rt.view, load: 'clear', store: 'keep' }] })
    l.bindVertices(0, [{ buffer: vb }])
    l.bindPipeline(p)
    l.draw(3)
    l.endPass()
  })
  const d = fake.device as unknown as { createCommandEncoder: (x?: GPUCommandEncoderDescriptor) => GPUCommandEncoder }
  d.createCommandEncoder = () => {
    throw new TypeError('no encoder today')
  }
  const mark = fake.calls.length
  fake.release('pipeline')
  await fake.flush()
  assert.ok(!f.signalled)
  lostWith(g, /^hold: held work stopped before it reached the queue \(no encoder today\)$/)
  assert.equal(count(callsSince(fake, mark), 'queue.submit'), 0)
})

test('loss: a WebGPU error behind any BackendDevice method loses the device, naming what it was making', async () => {
  const pl = (rig: Rig): PipelineLayout => rig.device.createPipelineLayout({ sets: [] })
  const cases: [string, (rig: Rig) => void, RegExp][] = [
    ['device.createBuffer', (rig) => rig.buffer('b', 64, ['copy-dst']), /^validation: createBuffer: x/],
    ['device.createTexture', (rig) => rig.image({ format: 'rgba8', width: 4, height: 4, use: ['copy-dst'] }), /^validation: createTexture: x/],
    ['texture.createView', (rig) => rig.device.createView(rig.image({ format: 'rgba8', width: 4, height: 4, use: ['sampled'] })), /^validation: createView: x/],
    ['device.createSampler', (rig) => rig.device.createSampler(), /^validation: createSampler: x/],
    ['device.createBindGroupLayout', (rig) => rig.layoutOf(UNIFORM_ENTRY), /^validation: createBindGroupLayout: x/],
    ['device.createBindGroup', (rig) => rig.set(rig.layoutOf(UNIFORM_ENTRY), [{ binding: 0, buffer: rig.buffer('u', 256, ['uniform']) }]), /^validation: createBindGroup: x/],
    ['device.createShaderModule', (rig) => rig.pipeline({ layout: pl(rig), vertex: vertexLens([]), fragment: colorLens() }), /^validation: createShaderModule: x/],
    ['device.createPipelineLayout', (rig) => rig.pipeline({ layout: pl(rig), vertex: vertexLens([]), fragment: colorLens() }), /^validation: createPipelineLayout: x/],
    ['device.createRenderPipelineAsync', (rig) => rig.pipeline({ layout: pl(rig), vertex: vertexLens([]), fragment: colorLens() }), /^validation: createRenderPipelineAsync: x/],
    ['device.createComputePipelineAsync', (rig) => {
      const L = rig.layoutOf([{ binding: 0, kind: 'storage', stages: ['compute'] }])
      rig.device.createComputePipeline({ layout: rig.device.createPipelineLayout({ sets: [L] }), lens: rig.device.createLens(computeLens()) })
    }, /^validation: createComputePipelineAsync: x/],
    ['buffer.destroy', (rig) => rig.buffer('b', 64, ['copy-dst']).destroy(), /^validation: destroy: x/],
    ['texture.destroy', (rig) => rig.image({ format: 'rgba8', width: 4, height: 4, use: ['copy-dst'] }).destroy(), /^validation: destroy: x/],
  ]
  for (const [method, act, reason] of cases) {
    const g = await gpuRig()
    g.fake.raiseOn(method, 'validation', 'x')
    act(g.rig)
    await g.fake.flush()
    lostWith(g, reason)
  }
})

test('loss is one Nightglass device\'s alone: another on the same GPUDevice goes on, and the GPUDevice is never destroyed', async () => {
  const g = await gpuRig()
  const second = new Rig(webgpuBackend(g.facts, { clock: new TestClock() }))
  g.fake.raiseOn('device.createSampler', 'validation', 'x')
  g.rig.device.createSampler()
  await g.fake.flush()
  assert.notEqual(g.rig.device.lost(), null)
  assert.equal(second.device.lost(), null)
  const f = second.submit((l) => l.zeroBuffer(second.buffer('b', 64, ['copy-dst']), 0, 64))
  await g.fake.flush()
  assert.ok(f.signalled)
  assert.ok(!g.fake.calls.some((c) => c.method === 'device.destroy'))
  assert.equal(g.fake.isLost, false)
})

test('an onLost callback that raises leaves the device lost all the same', async () => {
  const g = await gpuRig({ options: { onLost: () => { throw new Error('host trouble') } } })
  g.fake.lose('unknown', 'gone')
  await g.fake.flush()
  assert.equal(g.rig.device.lost(), 'unknown: gone')
})

/** A compute pipeline (set 0: one writable storage binding) over a buffer of its own, and a list dispatching it. */
function dispatchOn(rig: Rig): { readonly buffer: Buffer; readonly list: CommandList } {
  const L = rig.layoutOf([{ binding: 0, kind: 'storage', stages: ['compute'] }])
  const layout = rig.device.createPipelineLayout({ sets: [L] })
  const cp = rig.device.createComputePipeline({ layout, lens: rig.device.createLens(computeLens()) })
  const buffer = rig.buffer('st', 256, ['storage'])
  const set = rig.set(L, [{ binding: 0, buffer }])
  const list = rig.list((l) => {
    l.bindSets(layout, 0, [set])
    l.bindPipeline(cp)
    l.dispatch(1)
  }, false)
  return { buffer, list }
}

/**
 * After a loss with a submit in flight, with checks on: the submit's fence never signals, but the back end let the
 * submit go, so the core holds nothing for it: the list is ready, and the fence resets, and the buffer the work used,
 * the arena and the device are destroyed, as on the reference renderer after it stops a submit.
 */
function letGo(g: GpuRig, list: CommandList, fence: Fence, used: Buffer): void {
  assert.notEqual(g.rig.device.lost(), null)
  assert.ok(!fence.signalled, 'dropped work never signals its fence')
  assert.equal(list.state, 'ready', 'the list is let go, as a refused submit\'s is')
  fence.reset()
  used.destroy()
  g.rig.arena.reset()
  g.rig.device.destroy()
  assert.ok(g.rig.device.destroyed)
}

test('loss with a submit in flight drops it: its fence never signals, and the fence, what it used and the device can be destroyed (checks on)', async () => {
  // A readback in flight, then device.lost.
  const a = await gpuRig({ checks: true })
  const dev = a.rig.buffer('dev', 256, ['copy-src', 'copy-dst'])
  const rb = a.rig.buffer('rb', 256, ['copy-dst'], KIND.readback)
  const la = a.rig.list((l) => l.copyBuffer(dev, rb, [{ from: 0, to: 0, size: 256 }]), false)
  const fa = a.rig.device.createFence()
  a.rig.queue.submit([{ lists: [la] }], fa)
  a.fake.lose('unknown', 'the GPU process went away')
  await a.fake.flush()
  letGo(a, la, fa, dev)

  // A held dispatch, then the hold limit.
  const b = await gpuRig({ checks: true, options: { holdLimitMs: 1000 } })
  b.fake.hold('pipeline')
  const db = dispatchOn(b.rig)
  const fb = b.rig.device.createFence()
  b.rig.queue.submit([{ lists: [db.list] }], fb)
  b.clock.advance(1000)
  letGo(b, db.list, fb, db.buffer)
  b.fake.release('pipeline')
  await b.fake.flush()
  assert.ok(!fb.signalled)

  // Work on the queue whose completion has not come, then a loss that is Nightglass's alone (a refused pipeline): the
  // GPUDevice goes on, and destroying the Nightglass device destroys the GPU buffer the work used.
  const c = await gpuRig({ checks: true, options: { labels: true } })
  const dc = dispatchOn(c.rig)
  await c.fake.flush()
  c.fake.hold('done')
  const fc = c.rig.device.createFence()
  c.rig.queue.submit([{ lists: [dc.list] }], fc)
  c.fake.failNext('pipeline')
  c.rig.pipeline({ layout: c.rig.device.createPipelineLayout({ sets: [] }), vertex: vertexLens([0]), buffers: ONE_SLOT, fragment: colorLens() })
  await c.fake.flush()
  assert.equal(c.fake.isLost, false)
  const st = [...c.fake.buffers].find((x) => x.label === 'st')
  assert.ok(st !== undefined)
  letGo(c, dc.list, fc, dc.buffer)
  assert.equal(st.state, 'destroyed')
  c.fake.release('done')
  await c.fake.flush()
  assert.ok(!fc.signalled, 'its completion, when it comes, calls no done')
})

test('a submit that finds the hold limit passed (its timer late) is refused with code device, and the held work before it is dropped', async () => {
  const g = await gpuRig({ checks: true, options: { holdLimitMs: 1000 } })
  const { rig, fake, clock } = g
  fake.hold('pipeline')
  const held = dispatchOn(rig)
  const f1 = rig.device.createFence()
  rig.queue.submit([{ lists: [held.list] }], f1)
  // The wake is due but has not run (a browser throttles timers in a background tab).
  clock.t += 5000
  const other = rig.buffer('other', 64, ['copy-dst'])
  const l2 = rig.list((l) => l.zeroBuffer(other, 0, 64), false)
  const f2 = rig.device.createFence()
  assert.equal(rig.device.lost(), null)
  const fault = faultOf(() => rig.queue.submit([{ lists: [l2] }], f2))
  assert.equal(fault.code, 'device')
  assert.match(fault.message, /the device is lost \(hold: a pipeline did not finish compiling in 1 s\)/)
  assert.equal(l2.state, 'ready')
  assert.deepEqual(g.losses, ['hold: a pipeline did not finish compiling in 1 s'])
  fake.release('pipeline')
  await fake.flush()
  assert.ok(!f1.signalled && !f2.signalled)
  f2.reset()
  letGo(g, held.list, f1, held.buffer)
})

test('a resource destroyed while a submit is held is destroyed on WebGPU when the hold ends in a loss (device.lost, or the hold limit)', async () => {
  for (const how of ['device.lost', 'hold limit'] as const) {
    const g = await gpuRig({ options: { labels: true, holdLimitMs: 5000 } })
    const { rig, fake, clock } = g
    const rt = attachment(rig)
    const vb = rig.buffer('vb', 256, ['vertex'])
    fake.hold('pipeline')
    const p = rig.pipeline({ layout: rig.device.createPipelineLayout({ sets: [] }), vertex: vertexLens([0]), buffers: ONE_SLOT, fragment: colorLens() })
    const f = rig.submit((l) => {
      l.beginPass({ colors: [{ view: rt.view, load: 'clear', store: 'keep' }] })
      l.bindVertices(0, [{ buffer: vb }])
      l.bindPipeline(p)
      l.draw(3)
      l.endPass()
    })
    vb.destroy()
    const gpu = [...fake.buffers].find((x) => x.label === 'vb')
    assert.ok(gpu !== undefined)
    assert.equal(gpu.state, 'available', `${how}: the destroy waits for the held work`)
    if (how === 'device.lost') {
      fake.lose('unknown', 'gone')
      await fake.flush()
    } else clock.advance(5000)
    assert.notEqual(rig.device.lost(), null)
    assert.equal(gpu.state, 'destroyed', `${how}: the held work is dropped, and the destroy runs`)
    assert.ok(!f.signalled)
  }
})

test('destroying a device frees every pooled GPU object (slot and work pages, staging, scratch), lost or not, and it hears of no later loss', async () => {
  const g = await gpuRig()
  const { fake, facts } = g
  const textures: { destroyed: boolean }[] = []
  const d = fake.device as unknown as { createTexture: (x: GPUTextureDescriptor) => GPUTexture }
  const make = d.createTexture.bind(d)
  d.createTexture = (x) => {
    const t = make(x)
    textures.push(t as unknown as { destroyed: boolean })
    return t
  }
  const live = (): number => [...fake.buffers].filter((b) => b.state !== 'destroyed').length
  const before = live()
  const heard: string[][] = []
  for (const lost of [false, false, true]) {
    const losses: string[] = []
    heard.push(losses)
    const r = new Rig(webgpuBackend(facts, { clock: new TestClock(), onLost: (why) => losses.push(why) }))
    const rt = attachment(r)
    const depth = attachment(r, 'depth32f')
    const vb = r.buffer('vb', 256, ['vertex'])
    const dev = r.buffer('dev', 4096, ['copy-src', 'copy-dst'])
    const rb = r.buffer('rb', 4096, ['copy-dst'], KIND.readback)
    const pl = r.device.createPipelineLayout({ sets: [], constants: { size: 16, stages: ['vertex'] } })
    const p = r.pipeline({ layout: pl, vertex: vertexLens([0], [], true), buffers: ONE_SLOT, fragment: colorLens() })
    await fake.flush()
    const f = r.submit((l) => {
      // A staged update (a work page), a draw with constants (a slot page), part of a depth level (scratch), a readback (staging).
      l.updateBuffer(dev, 0, pattern(64, 1))
      l.updateBuffer(dev, 0, pattern(64, 2))
      l.beginPass({ colors: [{ view: rt.view, load: 'clear', store: 'keep' }] })
      l.bindVertices(0, [{ buffer: vb }])
      l.bindPipeline(p)
      l.setConstants(pl, 0, new Float32Array([1, 2, 3, 4]))
      l.draw(3)
      l.endPass()
      l.beginPass({ colors: [], depth: { view: depth.view, load: 'clear', store: 'keep', clear: 0.5 } })
      l.endPass()
      l.copyImageToBuffer(depth.image, dev, [{ offset: 1024, rowBytes: 256, region: { x: 1, y: 1, width: 3, height: 2 } }])
      l.copyBuffer(dev, rb, [{ from: 0, to: 0, size: 4096 }])
    })
    await fake.flush()
    assert.ok(f.signalled)
    if (lost) {
      fake.failNext('pipeline')
      r.pipeline({ layout: pl, vertex: vertexLens([0]), buffers: ONE_SLOT, fragment: colorLens() })
      await fake.flush()
      assert.notEqual(r.device.lost(), null)
    }
    assert.ok(live() > before)
    r.device.destroy()
    assert.equal(live(), before, 'only what every device on the GPUDevice shares is left')
    assert.ok(textures.every((t) => t.destroyed), 'every texture, scratch included, is destroyed')
  }
  fake.lose('unknown', 'gone')
  await fake.flush()
  assert.deepEqual(heard.map((l) => l.length), [0, 0, 1], 'a destroyed device hears of no later loss')
})

test('held work encodes the sets as they were at submit: a set written meanwhile (checks off) neither changes what runs nor loses the device', async () => {
  const g = await gpuRig()
  const { rig, fake } = g
  const buf = rig.buffer('shared', 1024, ['storage'])
  const other = rig.buffer('other', 1024, ['storage'])
  const L = rig.layoutOf([{ binding: 0, kind: 'storage', stages: ['compute'] }, { binding: 1, kind: 'storage', stages: ['compute'] }])
  const pl = rig.device.createPipelineLayout({ sets: [L] })
  fake.hold('pipeline')
  const cp = rig.device.createComputePipeline({ layout: pl, lens: rig.device.createLens(twoStorageCompute()) })
  const apart = rig.set(L, [{ binding: 0, buffer: buf, offset: 0, size: 256 }, { binding: 1, buffer: buf, offset: 256, size: 256 }])
  const moved = rig.set(L, [{ binding: 0, buffer: buf, offset: 512, size: 256 }, { binding: 1, buffer: buf, offset: 768, size: 256 }])
  const f = rig.submit((l) => {
    l.bindSets(pl, 0, [apart])
    l.bindPipeline(cp)
    l.dispatch(1)
    l.bindSets(pl, 0, [moved])
    l.dispatch(1)
  })
  // Written while the work is held: bindings that overlap (which WebGPU refuses as aliasing), and a buffer the held
  // work never named, destroyed at once.
  apart.write([{ binding: 1, buffer: buf, offset: 0, size: 256 }])
  moved.write([{ binding: 0, buffer: other, offset: 0, size: 256 }])
  other.destroy()
  const mark = fake.executed.length
  fake.release('pipeline')
  await fake.flush()
  assert.ok(f.signalled)
  const ran = fake.executed.slice(mark).filter((e) => e.op === 'dispatch')
  assert.equal(ran.length, 2)
  clean(g)
})

// ---------------------------------------------------------------------------------------------------
// What the next part of the slice brings, refused before any work runs

test('indirect draws and dispatches, and copies within one buffer or one level and layer of an image, are refused before any work runs', async () => {
  const g = await gpuRig()
  const { rig, fake } = g
  const rt = attachment(rig)
  const vb = rig.buffer('vb', 256, ['vertex'])
  const ind = rig.buffer('ind', 256, ['indirect', 'storage'])
  const pl0 = rig.device.createPipelineLayout({ sets: [] })
  const p = rig.pipeline({ layout: pl0, vertex: vertexLens([0]), buffers: ONE_SLOT, fragment: colorLens() })
  const L = rig.layoutOf([{ binding: 0, kind: 'storage', stages: ['compute'] }])
  const layout = rig.device.createPipelineLayout({ sets: [L] })
  const cp = rig.device.createComputePipeline({ layout, lens: rig.device.createLens(computeLens()) })
  const set = rig.set(L, [{ binding: 0, buffer: rig.buffer('st', 256, ['storage']) }])
  const buf = rig.buffer('buf', 1024, ['copy-src', 'copy-dst'])
  const img = rig.image({ format: 'rgba8', width: 16, height: 16, use: ['copy-src', 'copy-dst'] })
  await fake.flush()
  const cases: [(l: CommandList) => void, RegExp][] = [
    [(l) => {
      l.beginPass({ colors: [{ view: rt.view, load: 'clear', store: 'keep' }] })
      l.bindVertices(0, [{ buffer: vb }])
      l.bindPipeline(p)
      l.drawIndirect(ind, 0)
      l.endPass()
    }, /an indirect draw, whose check kernel is not encoded yet/],
    [(l) => {
      l.bindSets(layout, 0, [set])
      l.bindPipeline(cp)
      l.dispatchIndirect(ind, 0)
    }, /an indirect dispatch, whose check kernel is not encoded yet/],
    [(l) => l.copyBuffer(buf, buf, [{ from: 0, to: 512, size: 256 }]), /a copy within one buffer, whose scratch path is not encoded yet/],
    [(l) => l.copyImage(img, img, [{ from: { width: 4, height: 4 }, to: { x: 8, y: 8 } }]), /a copy within one level and layer of one image, whose scratch path is not encoded yet/],
  ]
  for (const [record, words] of cases) {
    const mark = fake.calls.length
    const f = faultOf(() => rig.submit(record))
    assert.equal(f.code, 'device')
    assert.match(f.message, /WebGPU back end: submit: a list holds /)
    assert.match(f.message, words)
    assert.deepEqual(callsSince(fake, mark), [], 'no WebGPU call')
    assert.equal(rig.device.lost(), null, 'the device goes on')
  }
  // The same image at another level or layer is two subresources: it runs.
  const two = rig.image({ format: 'rgba8', width: 16, height: 16, layers: 2, use: ['copy-src', 'copy-dst'] })
  const ok = rig.submit((l) => l.copyImage(two, two, [{ from: { width: 4, height: 4 }, to: { layer: 1 } }]))
  await fake.flush()
  assert.ok(ok.signalled)
  clean(g)
})

/** A fragment lens writing two storage blocks of set 0 (bindings 0 and 1). */
function twoStorageFragment(): LensModule {
  const f = lens('fragment')
  const a = f.storage(0, 0, { v: arrayOf('u32') }, { writable: true })
  const b = f.storage(0, 1, { v: arrayOf('u32') }, { writable: true })
  f.write(a, ['v', 0], f.u32(1))
  f.write(b, ['v', 1], f.u32(2))
  f.out(f.output(0, 'f32x4'), f.lit('f32x4', 0, 0, 0, 1))
  return f.finish()
}

/** A compute lens writing two storage blocks of set 0 (bindings 0 and 1), or reading two when `read`. */
function twoStorageCompute(read = false): LensModule {
  const c = lens('compute', { group: [1, 1, 1] })
  const a = c.storage(0, 0, { v: arrayOf('u32') }, { writable: !read })
  const b = c.storage(0, 1, { v: arrayOf('u32') }, { writable: !read })
  const out = read ? c.storage(1, 0, { w: 'u32' }, { writable: true }) : null
  if (out === null) {
    c.write(a, ['v', 0], c.u32(1))
    c.write(b, ['v', 0], c.u32(2))
  } else c.write(out, ['w'], c.add(c.read(a, 'v', 0), c.read(b, 'v', 0)))
  return c.finish()
}

/** A compute lens putting a texel into two storage images of set 0 (bindings 0 and 1). */
function twoImagesCompute(): LensModule {
  const c = lens('compute', { group: [1, 1, 1] })
  const a = c.storageImage(0, 0, 'r32f')
  const b = c.storageImage(0, 1, 'r32f')
  c.put(a, c.lit('i32x2', 0, 0), c.lit('f32x4', 1, 0, 0, 0))
  c.put(b, c.lit('i32x2', 1, 0), c.lit('f32x4', 2, 0, 0, 0))
  return c.finish()
}

test('storage bindings WebGPU refuses as aliasing and the core allows are refused before any work runs; the ones WebGPU takes run', async () => {
  const g = await gpuRig()
  const { rig, fake } = g
  const buf = rig.buffer('shared', 1024, ['storage'])
  const sum = rig.buffer('sum', 256, ['storage'])
  // A draw: two writable bindings of one buffer whose ranges meet.
  const rt = attachment(rig)
  const FS = rig.layoutOf([{ binding: 0, kind: 'storage', stages: ['fragment'] }, { binding: 1, kind: 'storage', stages: ['fragment'] }])
  const fl = rig.device.createPipelineLayout({ sets: [FS] })
  const p = rig.pipeline({ layout: fl, vertex: vertexLens([]), fragment: twoStorageFragment() })
  // A dispatch: two writable bindings with dynamic offsets, apart or meeting as the offsets say.
  const CD = rig.layoutOf([{ binding: 0, kind: 'storage', stages: ['compute'], dynamic: true }, { binding: 1, kind: 'storage', stages: ['compute'], dynamic: true }])
  const cdl = rig.device.createPipelineLayout({ sets: [CD] })
  const cp = rig.device.createComputePipeline({ layout: cdl, lens: rig.device.createLens(twoStorageCompute()) })
  const dyn = rig.set(CD, [{ binding: 0, buffer: buf, offset: 0, size: 256 }, { binding: 1, buffer: buf, offset: 256, size: 256 }])
  // Two read-only bindings of one buffer may overlap.
  const CR = rig.layoutOf([{ binding: 0, kind: 'storage-read', stages: ['compute'] }, { binding: 1, kind: 'storage-read', stages: ['compute'] }])
  const CW = rig.layoutOf([{ binding: 0, kind: 'storage', stages: ['compute'] }])
  const crl = rig.device.createPipelineLayout({ sets: [CR, CW] })
  const rp = rig.device.createComputePipeline({ layout: crl, lens: rig.device.createLens(twoStorageCompute(true)) })
  const reads = rig.set(CR, [{ binding: 0, buffer: buf, offset: 0, size: 512 }, { binding: 1, buffer: buf, offset: 256, size: 512 }])
  const out = rig.set(CW, [{ binding: 0, buffer: sum }])
  // Storage images: one level and layer twice, or two layers.
  const img = rig.image({ format: 'r32f', width: 4, height: 4, layers: 2, use: ['storage'] })
  const layer0 = rig.device.createView(img, { dims: '2d', layers: { base: 0, count: 1 } })
  const layer0b = rig.device.createView(img, { dims: '2d', layers: { base: 0, count: 1 } })
  const layer1 = rig.device.createView(img, { dims: '2d', layers: { base: 1, count: 1 } })
  const CI = rig.layoutOf([{ binding: 0, kind: 'storage-image', stages: ['compute'], format: 'r32f' }, { binding: 1, kind: 'storage-image', stages: ['compute'], format: 'r32f' }])
  const cil = rig.device.createPipelineLayout({ sets: [CI] })
  const ip = rig.device.createComputePipeline({ layout: cil, lens: rig.device.createLens(twoImagesCompute()) })
  const meeting = rig.set(FS, [{ binding: 0, buffer: buf, offset: 0, size: 512 }, { binding: 1, buffer: buf, offset: 256, size: 512 }])
  const twice = rig.set(CI, [{ binding: 0, view: layer0 }, { binding: 1, view: layer0b }])
  const apart = rig.set(FS, [{ binding: 0, buffer: buf, offset: 0, size: 256 }, { binding: 1, buffer: buf, offset: 256, size: 256 }])
  const layers = rig.set(CI, [{ binding: 0, view: layer0 }, { binding: 1, view: layer1 }])
  await fake.flush()

  const refused: [string, (l: CommandList) => void, RegExp][] = [
    ['a draw, ranges that meet', (l) => {
      l.beginPass({ colors: [{ view: rt.view, load: 'clear', store: 'keep' }] })
      l.bindSets(fl, 0, [meeting])
      l.bindPipeline(p)
      l.draw(3)
      l.endPass()
    }, /a draw whose storage bindings overlap in one buffer with one of them writable, which the WebGPU back end does not support yet/],
    ['a dispatch, ranges moved onto each other by dynamic offsets', (l) => {
      l.bindSets(cdl, 0, [dyn], [0, 512])
      l.bindPipeline(cp)
      l.dispatch(1)
      l.bindSets(cdl, 0, [dyn], [256, 0])
      l.dispatch(1)
    }, /a dispatch whose storage bindings overlap in one buffer with one of them writable/],
    ['one level and layer of an image as a storage image twice', (l) => {
      l.bindSets(cil, 0, [twice])
      l.bindPipeline(ip)
      l.dispatch(1)
    }, /a dispatch that binds one level and layer of an image as a storage image twice, which the WebGPU back end does not support yet/],
  ]
  for (const [what, record, words] of refused) {
    const mark = fake.calls.length
    const f = faultOf(() => rig.submit(record))
    assert.equal(f.code, 'device', what)
    assert.match(f.message, /^WebGPU back end: submit: a list holds /, what)
    assert.match(f.message, words, what)
    assert.deepEqual(callsSince(fake, mark), [], `${what}: no WebGPU call`)
    assert.equal(rig.device.lost(), null, `${what}: the device goes on`)
  }

  // What WebGPU takes: ranges apart (statically or by their offsets), read-only ranges that overlap, two layers.
  const mark = fake.executed.length
  const ok = rig.submit((l) => {
    l.beginPass({ colors: [{ view: rt.view, load: 'clear', store: 'keep' }] })
    l.bindSets(fl, 0, [apart])
    l.bindPipeline(p)
    l.draw(3)
    l.endPass()
    l.bindSets(cdl, 0, [dyn], [0, 512])
    l.bindPipeline(cp)
    l.dispatch(1)
    l.bindSets(crl, 0, [reads, out])
    l.bindPipeline(rp)
    l.dispatch(1)
    l.bindSets(cil, 0, [layers])
    l.bindPipeline(ip)
    l.dispatch(1)
  })
  await fake.flush()
  assert.ok(ok.signalled)
  assert.deepEqual(fake.executed.slice(mark).filter((e) => e.op === 'draw' || e.op === 'dispatch').map((e) => e.op), ['draw', 'dispatch', 'dispatch', 'dispatch'])
  clean(g)
})

test('a submit that raises before any of its work reaches the queue is refused with code device, and the device goes on', async () => {
  const g = await gpuRig()
  const { rig, fake } = g
  const a = rig.buffer('a', 256, ['copy-src', 'copy-dst'])
  const b = rig.buffer('b', 256, ['copy-src', 'copy-dst'])
  const d = fake.device as unknown as { createCommandEncoder: (x?: GPUCommandEncoderDescriptor) => GPUCommandEncoder }
  const real = d.createCommandEncoder.bind(d)
  d.createCommandEncoder = (x) => {
    const e = real(x) as GPUCommandEncoder & { copyBufferToBuffer: (...args: unknown[]) => void }
    e.copyBufferToBuffer = () => {
      throw new TypeError('an encoder that raises')
    }
    return e
  }
  const mark = fake.calls.length
  const f = faultOf(() => rig.submit((l) => l.copyBuffer(a, b, [{ from: 0, to: 0, size: 256 }])))
  assert.equal(f.code, 'device')
  assert.match(f.message, /^WebGPU back end: submit: an encoder that raises$/)
  assert.equal(count(callsSince(fake, mark), 'queue.submit'), 0)
  assert.equal(count(callsSince(fake, mark), 'queue.writeBuffer'), 0)
  d.createCommandEncoder = real
  await fake.flush()
  assert.equal(rig.device.lost(), null)
  const again = rig.submit((l) => l.copyBuffer(a, b, [{ from: 0, to: 0, size: 256 }]))
  await fake.flush()
  assert.ok(again.signalled)
  clean(g)
})

test('a submit that raises once a queue call has run loses the device before it raises', async () => {
  const g = await gpuRig()
  const { rig, fake } = g
  const dev = rig.buffer('dev', 256, ['copy-dst'])
  const q = fake.queue as unknown as { submit: (x: GPUCommandBuffer[]) => void }
  q.submit = () => {
    throw new TypeError('a queue that raises')
  }
  const f = faultOf(() => rig.submit((l) => l.updateBuffer(dev, 0, pattern(16, 3))))
  assert.equal(f.code, 'device')
  assert.match(f.message, /the work stopped part way, and the device is lost \(a queue that raises\)/)
  assert.equal(rig.device.lost(), 'submit: the work stopped part way (a queue that raises)')
  assert.deepEqual(g.losses, ['submit: the work stopped part way (a queue that raises)'])
  assert.equal(faultOf(() => rig.submit((l) => l.zeroBuffer(dev, 0, 16))).code, 'device')
})

test('fuzzed draws and dispatches the core accepts make no WebGPU error: every one encoded, with lazy binding, in one queue submit', async () => {
  for (const seed of [3, 4, 5, 6]) {
    const g = await gpuRig()
    const { rig, fake } = g
    const r = xorshift(seed)
    const int = (n: number): number => Math.floor(r() * n)
    const pick = <T>(xs: readonly T[]): T => xs[int(xs.length)]
    const rt = attachment(rig, 'rgba8', 16, 16)
    const U = rig.layoutOf([{ binding: 0, kind: 'uniform', stages: ['vertex'], dynamic: true }])
    const S = rig.layoutOf([{ binding: 0, kind: 'storage', stages: ['compute'] }])
    const layout = rig.device.createPipelineLayout({ sets: [U, U], constants: { size: 16, stages: ['vertex'] } })
    const ubs = [0, 1].map((k) => rig.buffer(`ub${k}`, 1024, ['uniform']))
    const sets = ubs.map((b) => rig.set(U, [{ binding: 0, buffer: b, offset: 0, size: 256 }]))
    const vbs = [0, 1, 2].map((k) => rig.buffer(`vb${k}`, 16 * (8 + 8 * k), ['vertex']))
    const ibs = [0, 1].map((k) => rig.buffer(`ib${k}`, 64, ['index']))
    const two: VertexBufferLayout[] = [{ stride: 16, attributes: [{ slot: 0, format: 'f32x4', offset: 0 }] }, { stride: 16, rate: 'instance', attributes: [{ slot: 1, format: 'f32x4', offset: 0 }] }]
    const pipelines = [
      rig.pipeline({ layout, vertex: vertexLens([0], [0], true), buffers: ONE_SLOT, fragment: colorLens() }),
      rig.pipeline({ layout, vertex: vertexLens([0], [1]), buffers: ONE_SLOT, fragment: colorLens() }),
      rig.pipeline({ layout, vertex: vertexLens([0, 1], [0, 1]), buffers: two, fragment: colorLens() }),
      rig.pipeline({ layout, vertex: vertexLens([0]), buffers: ONE_SLOT, fragment: colorLens(), topology: 'triangle-strip' }),
    ]
    const clayout = rig.device.createPipelineLayout({ sets: [S] })
    const cp = rig.device.createComputePipeline({ layout: clayout, lens: rig.device.createLens(computeLens()) })
    const cset = rig.set(S, [{ binding: 0, buffer: rig.buffer('st', 256, ['storage']) }])
    await fake.flush()
    const before = fake.executed.length
    let draws = 0
    let dispatches = 0
    const why = new Map<string, number>()
    const tryIt = (f: () => void): boolean => {
      try {
        f()
        return true
      } catch (e) {
        if (!isFault(e)) throw e
        const k = e.message.replace(/^.*?: /, '').slice(0, 90)
        why.set(k, (why.get(k) ?? 0) + 1)
        return false
      }
    }
    const f = rig.submit((l) => {
      for (let pass = 0; pass < 4; pass++) {
        l.beginPass({ colors: [{ view: rt.view, load: pick(['keep', 'clear', 'any'] as const), store: 'keep', clear: [r(), r(), r(), 1] }] })
        // Binding state starts empty in every pass: bind enough for most draws to be accepted, then fuzz.
        l.bindPipeline(pick(pipelines))
        l.bindSets(layout, 0, [pick(sets), pick(sets)], [256 * int(4), 256 * int(4)])
        l.bindVertices(0, [{ buffer: pick(vbs) }, { buffer: pick(vbs) }])
        l.bindIndices(pick(ibs), 0, 'u16')
        for (let n = 0; n < 40; n++) {
          const k = int(13)
          if (k === 0) tryIt(() => l.bindPipeline(pick(pipelines)))
          else if (k === 1) tryIt(() => l.bindSets(layout, int(2), [pick(sets)], [256 * int(4)]))
          else if (k === 2) tryIt(() => l.bindSets(layout, 0, [pick(sets), pick(sets)], [256 * int(4), 256 * int(4)]))
          else if (k === 3) tryIt(() => l.bindVertices(int(2), [{ buffer: pick(vbs), offset: 16 * int(3) }]))
          else if (k === 4) tryIt(() => l.bindIndices(pick(ibs), 4 * int(3), pick(['u16', 'u32'] as const)))
          else if (k === 5) tryIt(() => l.setConstants(layout, 0, new Float32Array([int(3), 0, 0, 0])))
          else if (k === 6) tryIt(() => l.setViewport({ x: int(4), y: int(4), width: 1 + int(16), height: 1 + int(16) }))
          else if (k === 7) tryIt(() => l.setScissor({ x: int(4), y: int(4), width: 1 + int(12), height: 1 + int(12) }))
          else if (k === 8) tryIt(() => l.setBlendConstant([int(2), 0, 0, 1]))
          else if (k <= 10) {
            const v = pick([0, 3, 4, 6])
            const i = pick([0, 1, 2])
            if (tryIt(() => l.draw(v, i, int(3), int(2))) && v > 0 && i > 0) draws++
          } else {
            const v = pick([0, 3, 6])
            const i = pick([0, 1, 2])
            if (tryIt(() => l.drawIndexed(v, i, int(3), int(3) - 1, int(2))) && v > 0 && i > 0) draws++
          }
        }
        l.endPass()
        l.bindSets(clayout, 0, [cset])
        l.bindPipeline(cp)
        for (let n = int(3); n > 0; n--) {
          l.dispatch(int(3), 1 + int(2), 1)
          dispatches++
        }
      }
    })
    const mark = fake.calls.length
    await fake.flush()
    assert.ok(f.signalled, `seed ${seed}`)
    assert.ok(draws > 10, `seed ${seed}: ${draws} draws were accepted ${JSON.stringify([...why])}`)
    const ran = fake.executed.slice(before)
    assert.equal(ran.filter((e) => e.op === 'draw' || e.op === 'drawIndexed').length, draws, `seed ${seed}: every accepted draw with a count is encoded`)
    assert.equal(ran.filter((e) => e.op === 'dispatch').length, dispatches, `seed ${seed}`)
    assert.ok(count(callsSince(fake, mark), 'queue.submit') <= 1)
    assert.equal(fake.submits, 1 + 2, `seed ${seed}: the prepare step's two and this one`)
    clean(g)
  }
})

test('host memory budgets: a heap past its bytes refuses an allocation with code memory, and device memory is not seen by the host', async () => {
  const g = await gpuRig({ options: { hostHeap: 4096 } })
  assert.equal(faultOf(() => g.rig.device.allocate({ size: 8192, kind: KIND.upload })).code, 'memory')
  const m = g.rig.device.allocate({ size: 4096, kind: KIND.readback })
  assert.equal(faultOf(() => g.rig.device.allocate({ size: 4, kind: KIND.upload })).code, 'memory')
  m.destroy()
  g.rig.device.allocate({ size: 4096, kind: KIND.upload })
  const d = g.rig.device.allocate({ size: 256, kind: KIND.device })
  assert.notEqual(faultOf(() => d.map()).code, undefined)
  clean(g)
})
