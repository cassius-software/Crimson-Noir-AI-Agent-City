// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It pins the GPU back end's planner (nightglassPlan.ts) on command lists recorded through
 * Nightglass's own public API: an instance over the reference renderer, wrapped so that every handle the core makes
 * is noted with the facts the planner reads, and every submit hands over the very command lists the core gives a back
 * end. Golden dumps fix what each kind of list becomes (lazy binding and the redundant state dropped, zero-count draws
 * dropped, same-buffer and same-image copies rewritten through scratch, one-row copies without a row pitch, read-only
 * depth without ops, trailing empty colour slots trimmed, hidden blocks shared and owned, uploads hoisted or staged
 * across the lists of a submit, readback merges in command order, indirect records and their batches), and properties
 * hold the planner to the core and to the reference renderer: the hidden vertex limits against the core's own reach
 * rule and the renderer's attribute rule, the pre-quantised clear values against the bytes the renderer clears to, and
 * the readback merges against the bytes the renderer leaves in readback memory. Where the plan leans on what WebGPU
 * allows, the strict fake (nightglassFake.node.ts) is the judge: the usage bits, formats and arena sizes are its
 * numbers, and partial depth copies, which WebGPU refuses as they stand, run on it step by step as the ops document
 * them, accepted, landing the renderer's bytes.
 * What breaks if it is removed? A change to the planner that bound a set no draw reads (which WebGPU counts in the
 * pass), drew a zero-count draw (which WebGPU range-checks), shared a slot an indirect draw's kernel writes, hoisted an
 * upload past a command that reads the old bytes, or merged readbacks out of order would reach the GPU back end and
 * the phone unnoticed.
 *
 * The instance runs with checks off: the ordering checker's barriers and image layouts are not what the planner reads,
 * and the core still refuses every list a back end could not run (ranges, bindings, formats).
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { FORMATS, FORMAT_NAMES, SOFT_LIMITS, WGSL_HIDDEN, createInstance, encodeTexel, isFault, lens, softBackend } from '../07_Execute_Actions/terminal/nightglass/index.ts'
import type {
  Backend, BackendDevice, BindingEntry, BindingLayout, BindingSet, Buffer, BufferUse, Command, CommandArena, CommandList, Device, Format, Handle, Image,
  ImageInfo, LensModule, Limits, MemoryKindName, PipelineLayout, Queue, RenderPipeline, RenderPipelineInfo, VertexBufferLayout, View,
} from '../07_Execute_Actions/terminal/nightglass/index.ts'
import {
  ARENA, BUF_COPY_DST, BUF_COPY_SRC, BUF_INDEX, BUF_INDIRECT, BUF_MAP_READ, BUF_MAP_WRITE, BUF_STORAGE, BUF_UNIFORM, BUF_VERTEX, FORMAT_MAP, HOP_FORMAT, MAP_READ,
  SCRATCH_IMAGE_USAGE, SHADER_COMPUTE, SHADER_FRAGMENT, SHADER_VERTEX, SLOT_PAGE_USAGE, STAGING_USAGE, TEX_COPY_DST, TEX_COPY_SRC, TEX_RENDER_ATTACHMENT,
  TEX_STORAGE_BINDING, TEX_TEXTURE_BINDING, WORK_PAGE_USAGE, applyMerges, bufferUsage, computeFacts, drawRecord, dumpPlan, dumpSubmit, hoistedWrites, imageUsage,
  planList, planSubmit, quantiseColor, quantiseDepth, renderFacts, takeBytes, vertexLimits,
} from './nightglassPlan.ts'
import type { BufferFacts, ComputeFacts, ImageFacts, ListPlan, PlanEnv, RenderFacts, SetFacts, ViewFacts } from './nightglassPlan.ts'
import { FLAG, RECORD } from './nightglassKernels.ts'
import { BUFFER_USAGE, DEFAULT_LIMITS, FAKE_FORMATS, MAP_MODE, SHADER_STAGE, TEXTURE_USAGE, createFakeGpu } from './nightglassFake.node.ts'

// ---------------------------------------------------------------------------------------------------
// The rig: the reference renderer, with every handle noted and every submit's lists kept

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

/**
 * A device on the reference renderer whose back end is wrapped: the wrapper notes, for each handle the core makes, the
 * facts the planner reads (PlanEnv), names it for the dumps, and keeps the command lists of every submit.
 */
class Rig {
  readonly device: Device
  readonly queue: Queue
  readonly env: PlanEnv
  /** The command lists of every submit, as the core handed them to the back end. */
  readonly submits: (readonly (readonly Command[])[])[] = []
  private readonly arena: CommandArena
  private readonly names = new Map<Handle, string>()
  private readonly counts = new Map<string, number>()
  private readonly kinds = new Map<Handle, MemoryKindName>()
  private readonly buffers = new Map<Handle, BufferFacts>()
  private readonly images = new Map<Handle, ImageFacts>()
  private readonly views = new Map<Handle, ViewFacts>()
  private readonly entries = new Map<Handle, readonly BindingEntry[]>()
  private readonly setLayouts = new Map<Handle, Handle>()
  private readonly sets = new Map<Handle, SetFacts>()
  private readonly lenses = new Map<Handle, LensModule>()
  private readonly renders = new Map<Handle, RenderFacts>()
  private readonly computes = new Map<Handle, ComputeFacts>()
  /** Each device buffer's bytes as the test knows them (filled through fill()), by handle. */
  private readonly handles = new Map<Buffer | Image, Handle>()
  private lastMade: Handle = null

  constructor(o: { readonly labels?: boolean; readonly limits?: Partial<Limits> } = {}) {
    const soft = softBackend()
    let limits: Limits = SOFT_LIMITS
    const backend: Backend = {
      name: 'reference',
      adapters: () => soft.adapters(),
      open: (adapter, features, l) => {
        limits = l
        return this.wrap(soft.open(adapter, features, l))
      },
    }
    const instance = createInstance({ app: 'plan tests', backends: [backend], checks: false })
    this.device = instance.open(instance.adapters()[0], { limits: o.limits })
    this.queue = this.device.queue(0, 0)
    this.arena = this.device.createCommandArena()
    const fact = <T>(map: Map<Handle, T>, what: string) => (h: Handle): T => {
      const f = map.get(h)
      if (f === undefined) throw new Error(`plan tests: no ${what} was made with this handle`)
      return f
    }
    this.env = {
      limits,
      labels: o.labels === true,
      buffer: fact(this.buffers, 'buffer'),
      image: fact(this.images, 'image'),
      view: fact(this.views, 'view'),
      set: fact(this.sets, 'set'),
      render: fact(this.renders, 'render pipeline'),
      compute: fact(this.computes, 'compute pipeline'),
    }
  }

  /** A handle's name in the dumps. */
  readonly name = (h: Handle): string => this.names.get(h) ?? '?'

  private named(h: Handle, base: string): Handle {
    const n = this.counts.get(base) ?? 0
    this.counts.set(base, n + 1)
    this.names.set(h, n === 0 && base !== 'set' && base !== 'cp' ? base : `${base}${n}`)
    this.lastMade = h
    return h
  }

  private wrap(d: BackendDevice): BackendDevice {
    return {
      allocate: (kind, size) => {
        const h = d.allocate(kind, size)
        this.kinds.set(h, kind)
        return h
      },
      hostBytes: (m) => d.hostBytes(m),
      flush: (m, offset, size) => d.flush(m, offset, size),
      invalidate: (m, offset, size) => d.invalidate(m, offset, size),
      createBuffer: (info, memory, offset) => {
        const h = d.createBuffer(info, memory, offset)
        this.buffers.set(h, Object.freeze({ size: info.size, memory: this.kinds.get(memory) as MemoryKindName }))
        return this.named(h, info.label ?? 'buffer')
      },
      createImage: (info, memory, offset) => {
        const h = d.createImage(info, memory, offset)
        this.images.set(h, Object.freeze({ format: info.format, width: info.width, height: info.height, layers: info.layers, levels: info.levels, samples: info.samples }))
        return this.named(h, info.label)
      },
      createView: (image, dims, levels, layers) => {
        const h = d.createView(image, dims, levels, layers)
        this.views.set(h, Object.freeze({ image, levels, layers }))
        return this.named(h, `${this.name(image)}.v`)
      },
      createSampler: (info) => d.createSampler(info),
      createBindingLayout: (info) => {
        const h = d.createBindingLayout(info)
        this.entries.set(h, [...info.entries].sort((a, b) => a.binding - b.binding))
        return h
      },
      createPipelineLayout: (sets, constants) => d.createPipelineLayout(sets, constants),
      createBindingSet: (layout) => {
        const h = d.createBindingSet(layout)
        this.setLayouts.set(h, layout)
        this.sets.set(h, Object.freeze({ dynamic: this.dynamicOf(layout), resources: Object.freeze([]) }))
        return this.named(h, 'set')
      },
      writeBindingSet: (set, entries) => {
        d.writeBindingSet(set, entries)
        const resources = entries.flatMap((e) => ('buffer' in e ? [e.buffer] : 'view' in e ? [(this.views.get(e.view) as ViewFacts).image] : []))
        this.sets.set(set, Object.freeze({ dynamic: this.dynamicOf(this.setLayouts.get(set)), resources: Object.freeze(resources) }))
      },
      createLens: (module) => {
        const h = d.createLens(module)
        this.lenses.set(h, module)
        return h
      },
      createRenderPipeline: (info, layout, vertex, fragment) => {
        const h = d.createRenderPipeline(info, layout, vertex, fragment)
        this.renders.set(h, renderFacts(info, this.lenses.get(vertex) as LensModule, fragment === null ? null : (this.lenses.get(fragment) as LensModule)))
        return this.named(h, info.label ?? 'rp')
      },
      createComputePipeline: (layout, lens) => {
        const h = d.createComputePipeline(layout, lens)
        this.computes.set(h, computeFacts(this.lenses.get(lens) as LensModule))
        return this.named(h, 'cp')
      },
      submit: (lists, done, dropped) => {
        this.submits.push(lists)
        d.submit(lists, done, dropped)
      },
      destroy: (h) => d.destroy(h),
      lost: () => d.lost(),
      close: () => d.close(),
    }
  }

  private dynamicOf(layout: Handle): number {
    return (this.entries.get(layout) ?? []).filter((e) => e.dynamic === true).length
  }

  /** The back end's handle of a buffer or image, noted when the core bound it. */
  handle(r: Buffer | Image): Handle {
    const h = this.handles.get(r)
    if (h === undefined) throw new Error('plan tests: not bound through the rig')
    return h
  }

  buffer(label: string, size: number, use: readonly BufferUse[], kind: number = KIND.device): Buffer {
    const b = this.device.createBuffer({ size, use, label })
    const memory = this.device.allocate({ size: this.device.needs(b).size, kind })
    this.device.bind(b, memory, 0)
    this.handles.set(b, this.lastMade)
    return b
  }

  image(info: ImageInfo & { readonly label: string }): Image {
    const img = this.device.createImage(info)
    const memory = this.device.allocate({ size: this.device.needs(img).size, kind: KIND.images })
    this.device.bind(img, memory, 0)
    this.handles.set(img, this.lastMade)
    return img
  }

  /** Host-visible memory's bytes: written, then flushed (upload), or invalidated, then read (readback). */
  host(b: Buffer): Uint8Array {
    return (b.memory as NonNullable<Buffer['memory']>).map()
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
    readonly label: string
    readonly layout: PipelineLayout
    readonly vertex: LensModule
    readonly buffers: readonly VertexBufferLayout[]
    readonly fragment?: LensModule
    readonly outputs?: RenderPipelineInfo['fragment'] extends infer F ? F extends { readonly outputs: infer O } ? O : never : never
    readonly topology?: 'triangles' | 'triangle-strip'
    readonly depth?: RenderPipelineInfo['depth']
  }): RenderPipeline {
    return this.device.createRenderPipeline({
      label: o.label,
      layout: o.layout,
      vertex: { lens: this.device.createLens(o.vertex), buffers: o.buffers },
      fragment: o.fragment === undefined ? undefined : { lens: this.device.createLens(o.fragment), outputs: o.outputs ?? [{ format: 'rgba8' }] },
      topology: o.topology,
      depth: o.depth,
    })
  }

  /** Records one list per function and submits them together; returns the lists the back end was handed. */
  run(...records: ((l: CommandList) => void)[]): readonly (readonly Command[])[] {
    const lists = records.map((r) => {
      const l = this.arena.allocate()
      l.begin({ once: true })
      r(l)
      l.end()
      return l
    })
    const fence = this.device.createFence()
    this.queue.submit([{ lists }], fence)
    assert.ok(fence.signalled)
    return this.submits[this.submits.length - 1]
  }

  /** Plans the one list of a submit. */
  plan(record: (l: CommandList) => void): ListPlan {
    return planList(this.run(record)[0], this.env)
  }

  dump(plan: ListPlan): string {
    return dumpPlan(plan, this.name)
  }
}

// ---------------------------------------------------------------------------------------------------
// Lenses

/** A vertex lens that reads f32x4 inputs at the slots given (position from the first) and, optionally, a uniform block of each set index given. */
function vertexLens(slots: readonly number[], uniformSets: readonly number[] = [], constants = false): LensModule {
  const b = lens('vertex')
  let pos = b.input(slots[0], 'f32x4')
  for (const s of slots.slice(1)) pos = b.add(pos, b.input(s, 'f32x4'))
  for (const set of uniformSets) pos = b.add(pos, b.read(b.uniform(set, 0, { v: 'f32x4' }), 'v'))
  if (constants) pos = b.add(pos, b.read(b.constants({ c: 'f32x4' }), 'c'))
  b.position(pos)
  return b.finish()
}

function colorLens(): LensModule {
  const b = lens('fragment')
  b.out(b.output(0, 'f32x4'), b.lit('f32x4', 1, 0, 0, 1))
  return b.finish()
}

/** A compute lens of one invocation that writes one word of a storage block at set 0. */
function computeLens(): LensModule {
  const b = lens('compute', { group: [1, 1, 1] })
  const s = b.storage(0, 0, { w: 'u32' }, { writable: true })
  b.write(s, ['w'], b.u32(1))
  return b.finish()
}

const ONE_SLOT: readonly VertexBufferLayout[] = [{ stride: 16, attributes: [{ slot: 0, format: 'f32x4', offset: 0 }] }]
const UNIFORM_ENTRY: readonly BindingEntry[] = [{ binding: 0, kind: 'uniform', stages: ['vertex'] }]

/** A colour attachment to draw into: an rgba8 image and its view. */
function attachment(rig: Rig, label: string, width = 8, height = 8, format: Format = 'rgba8'): { readonly image: Image; readonly view: View } {
  const image = rig.image({ label, format, width, height, use: [FORMATS[format].depth ? 'depth' : 'color', 'copy-src', 'copy-dst'] })
  return { image, view: rig.device.createView(image) }
}

const lines = (...xs: readonly string[]): string => xs.join('\n')

// ---------------------------------------------------------------------------------------------------
// WebGPU's numbers, spelled out

test('the usage bits are WebGPU\'s numbers, and each core use maps to the least it needs (indirect: storage, read by the kernels)', () => {
  assert.deepEqual([BUF_MAP_READ, BUF_COPY_SRC, BUF_COPY_DST, BUF_INDEX, BUF_VERTEX, BUF_UNIFORM, BUF_STORAGE, BUF_INDIRECT], [0x1, 0x4, 0x8, 0x10, 0x20, 0x40, 0x80, 0x100])
  assert.deepEqual([TEX_COPY_SRC, TEX_COPY_DST, TEX_TEXTURE_BINDING, TEX_STORAGE_BINDING, TEX_RENDER_ATTACHMENT], [0x1, 0x2, 0x4, 0x8, 0x10])
  assert.equal(bufferUsage(['vertex', 'index', 'uniform', 'storage', 'copy-src', 'copy-dst']), 0x20 | 0x10 | 0x40 | 0x80 | 0x4 | 0x8)
  assert.equal(bufferUsage(['indirect']), BUF_STORAGE, 'WebGPU draws only from the checked copy')
  assert.equal(bufferUsage([]), 0)
  assert.equal(imageUsage(['sampled', 'storage', 'color', 'depth', 'copy-src', 'copy-dst']), 0x1f)
  assert.equal(imageUsage(['depth']), TEX_RENDER_ATTACHMENT)
  assert.equal(SLOT_PAGE_USAGE, BUF_UNIFORM | BUF_STORAGE | BUF_INDIRECT | BUF_COPY_DST)
  assert.equal(WORK_PAGE_USAGE, BUF_UNIFORM | BUF_STORAGE | BUF_COPY_SRC | BUF_COPY_DST)
  assert.equal(STAGING_USAGE, BUF_MAP_READ | BUF_COPY_DST)
  assert.deepEqual(Object.keys(FORMAT_MAP).sort(), [...FORMAT_NAMES].sort(), 'every format, one to one')
  assert.equal(new Set(Object.values(FORMAT_MAP)).size, FORMAT_NAMES.length)
  assert.equal(FORMAT_MAP['bgra8-srgb'], 'bgra8unorm-srgb')
  assert.equal(FORMAT_MAP.depth16, 'depth16unorm')
  assert.equal(ARENA.slot, WGSL_HIDDEN.slot)
  assert.equal(ARENA.hidden, WGSL_HIDDEN.size)
  assert.equal(ARENA.page / ARENA.slot, ARENA.slots)
})

test('the planner\'s WebGPU numbers are the strict fake\'s, its formats are ones the fake models, and its arena fits the default limits the fake enforces', () => {
  const buffer = { MAP_READ: BUF_MAP_READ, MAP_WRITE: BUF_MAP_WRITE, COPY_SRC: BUF_COPY_SRC, COPY_DST: BUF_COPY_DST, INDEX: BUF_INDEX, VERTEX: BUF_VERTEX, UNIFORM: BUF_UNIFORM, STORAGE: BUF_STORAGE, INDIRECT: BUF_INDIRECT }
  for (const [k, v] of Object.entries(buffer)) assert.equal(v, BUFFER_USAGE[k as keyof typeof BUFFER_USAGE], `GPUBufferUsage.${k}`)
  const texture = { COPY_SRC: TEX_COPY_SRC, COPY_DST: TEX_COPY_DST, TEXTURE_BINDING: TEX_TEXTURE_BINDING, STORAGE_BINDING: TEX_STORAGE_BINDING, RENDER_ATTACHMENT: TEX_RENDER_ATTACHMENT }
  assert.deepEqual(texture, { ...TEXTURE_USAGE })
  assert.deepEqual({ VERTEX: SHADER_VERTEX, FRAGMENT: SHADER_FRAGMENT, COMPUTE: SHADER_COMPUTE }, { ...SHADER_STAGE })
  assert.equal(MAP_READ, MAP_MODE.READ)
  for (const f of Object.values(FORMAT_MAP)) assert.ok(FAKE_FORMATS.includes(f), `${f} is a format the fake models`)
  // A partial depth copy's tiles pass through a colour format of the depth texel's bytes.
  for (const f of ['depth16', 'depth32f'] as const) assert.equal(FORMATS[HOP_FORMAT[FORMATS[f].bytes]].bytes, FORMATS[f].bytes, f)
  assert.ok(!FORMATS[HOP_FORMAT[2]].depth && !FORMATS[HOP_FORMAT[4]].depth)
  assert.equal(SCRATCH_IMAGE_USAGE, TEXTURE_USAGE.COPY_SRC | TEXTURE_USAGE.COPY_DST)
  // Hidden slots are bound as uniforms at slot offsets; check windows as storage at 256-aligned starts.
  assert.equal(ARENA.slot % DEFAULT_LIMITS.minUniformBufferOffsetAlignment, 0)
  assert.equal(ARENA.align % DEFAULT_LIMITS.minStorageBufferOffsetAlignment, 0)
  assert.ok(ARENA.hidden <= DEFAULT_LIMITS.maxUniformBufferBindingSize)
  assert.ok(ARENA.window <= DEFAULT_LIMITS.maxStorageBufferBindingSize)
  assert.ok(Math.max(ARENA.page, ARENA.work, ARENA.bigWork, ARENA.staging, ARENA.chunk) <= DEFAULT_LIMITS.maxBufferSize)
  assert.ok(ARENA.tile <= DEFAULT_LIMITS.maxTextureDimension2D)
})

// ---------------------------------------------------------------------------------------------------
// Golden plans

test('lazy binding: a pipeline gets only the sets it reads (the empty group elsewhere), and state that repeats what is set is dropped', () => {
  const rig = new Rig()
  const rt = attachment(rig, 'rt')
  const vb = rig.buffer('vb', 256, ['vertex'])
  const vb2 = rig.buffer('vb2', 256, ['vertex'])
  const ib = rig.buffer('ib', 64, ['index'])
  const L = rig.layoutOf(UNIFORM_ENTRY)
  const s0 = rig.set(L, [{ binding: 0, buffer: rig.buffer('ub0', 256, ['uniform']) }])
  const s1 = rig.set(L, [{ binding: 0, buffer: rig.buffer('ub1', 256, ['uniform']) }])
  const layout = rig.device.createPipelineLayout({ sets: [L, L] })
  const p1 = rig.pipeline({ label: 'p1', layout, vertex: vertexLens([0], [1]), buffers: ONE_SLOT, fragment: colorLens() })
  const p2 = rig.pipeline({ label: 'p2', layout, vertex: vertexLens([0], [0, 1]), buffers: ONE_SLOT, fragment: colorLens() })
  const plan = rig.plan((l) => {
    l.beginPass({ colors: [{ view: rt.view, load: 'clear', store: 'keep' }] })
    l.bindSets(layout, 0, [s0, s1])
    l.bindVertices(0, [{ buffer: vb }])
    l.bindIndices(ib, 0, 'u16')
    l.bindPipeline(p1)
    l.setViewport({ x: 0, y: 0, width: 8, height: 8 })
    l.draw(3)
    l.draw(3)
    l.setViewport({ x: 0, y: 0, width: 4, height: 4 })
    l.setViewport({ x: 0, y: 0, width: 4, height: 4 })
    l.setScissor({ x: 0, y: 0, width: 8, height: 8 })
    l.setBlendConstant([0, 0, 0, 0])
    l.setBlendConstant([1, 0, 0, 1])
    l.bindPipeline(p2)
    l.draw(6)
    l.bindVertices(0, [{ buffer: vb }])
    l.bindVertices(0, [{ buffer: vb2 }])
    l.draw(3, 2)
    l.bindPipeline(p1)
    l.draw(3)
    l.endPass()
    l.beginPass({ colors: [{ view: rt.view, load: 'keep', store: 'any' }] })
    l.bindSets(layout, 0, [s0, s1])
    l.bindVertices(0, [{ buffer: vb, offset: 16 }])
    l.bindPipeline(p1)
    l.draw(3)
    l.endPass()
  })
  assert.equal(rig.dump(plan), lines(
    '0 render 8x8',
    '  color 0 rt.v clear/store [0,0,0,0]',
    '  pipeline p1',
    '  group 0 empty',
    '  group 1 set1',
    '  group 2 empty',
    '  hidden zero',
    '  vertex 0 vb +0',
    '  draw 3 1 0 0',
    '  draw 3 1 0 0',
    '  viewport [0,0,4,4,0,1]',
    '  blend [1,0,0,1]',
    '  pipeline p2',
    '  group 0 set0',
    '  draw 6 1 0 0',
    '  vertex 0 vb2 +0',
    '  draw 3 2 0 0',
    '  pipeline p1',
    '  group 0 empty',
    '  draw 3 1 0 0',
    '1 render 8x8',
    '  color 0 rt.v load/discard',
    '  pipeline p1',
    '  group 0 empty',
    '  group 1 set1',
    '  group 2 empty',
    '  hidden zero',
    '  vertex 0 vb +16',
    '  draw 3 1 0 0',
    'touch rt@0 ub1@0 vb@0 ub0@0 vb2@0',
    'variants p1, p2',
  ))
  assert.ok(!plan.firstTouch.has(rig.handle(ib)), 'an index buffer no indexed draw reads never reaches WebGPU')
  assert.equal(plan.handles.has(rig.handle(ib)), false)
})

test('zero counts: a direct draw with no vertices, indices or instances is dropped before anything is bound; a dispatch keeps its zero', () => {
  const rig = new Rig()
  const rt = attachment(rig, 'rt')
  const vb = rig.buffer('vb', 256, ['vertex'])
  const ib = rig.buffer('ib', 64, ['index'])
  const store = rig.buffer('out', 256, ['storage'])
  const SL = rig.layoutOf([{ binding: 0, kind: 'storage', stages: ['compute'] }])
  const s = rig.set(SL, [{ binding: 0, buffer: store }])
  const p = rig.pipeline({ label: 'p', layout: rig.device.createPipelineLayout({ sets: [] }), vertex: vertexLens([0]), buffers: ONE_SLOT, fragment: colorLens() })
  const clayout = rig.device.createPipelineLayout({ sets: [SL] })
  const c = rig.device.createComputePipeline({ layout: clayout, lens: rig.device.createLens(computeLens()) })
  const plan = rig.plan((l) => {
    l.beginPass({ colors: [{ view: rt.view, load: 'keep', store: 'keep' }] })
    l.bindPipeline(p)
    l.bindVertices(0, [{ buffer: vb }])
    l.bindIndices(ib, 0, 'u32')
    l.draw(0)
    l.draw(3, 0)
    l.drawIndexed(0)
    l.drawIndexed(3, 0)
    l.draw(0, 1, 1000)
    l.endPass()
    l.bindPipeline(c)
    l.bindSets(clayout, 0, [s])
    l.dispatch(0, 1, 1)
    l.dispatch(2, 3, 4)
  })
  assert.equal(rig.dump(plan), lines(
    '0 render 8x8',
    '  color 0 rt.v load/store',
    '1 compute',
    '  pipeline cp0',
    '  group 0 set0',
    '  group 1 empty',
    '  group 2 empty',
    '  hidden zero',
    '  dispatch 0 1 1',
    '  dispatch 2 3 4',
    'touch rt@0 out@1',
    'variants cp0',
  ))
})

test('copies: same-buffer regions go through scratch in chunks of 4 MiB; adjacent regions merge; same-subresource image regions go through a scratch image in tiles of 1024', () => {
  const rig = new Rig()
  const big = rig.buffer('big', 0x900000, ['copy-src', 'copy-dst'])
  const a = rig.buffer('a', 256, ['copy-src'])
  const b = rig.buffer('b', 256, ['copy-dst'])
  const atlas = rig.image({ label: 'atlas', format: 'r8', width: 2048, height: 4, levels: 2, use: ['copy-src', 'copy-dst'] })
  const other = rig.image({ label: 'other', format: 'r8', width: 64, height: 4, use: ['copy-dst'] })
  const plan = rig.plan((l) => {
    l.copyBuffer(big, big, [{ from: 0, to: 0x480000, size: 0x400008 }, { from: 0x8c0000, to: 0x8e0000, size: 0x100 }])
    l.copyBuffer(a, b, [{ from: 16, to: 32, size: 16 }, { from: 0, to: 16, size: 16 }, { from: 64, to: 0, size: 8 }])
    l.copyImage(atlas, atlas, [{ from: { width: 2000, height: 2 }, to: { y: 2 } }, { from: { width: 16, height: 1 }, to: { level: 1 } }])
    l.copyImage(atlas, other, [{ from: { x: 8, y: 1, width: 4, height: 2 }, to: { x: 1, y: 1 } }])
  })
  assert.equal(rig.dump(plan), lines(
    '0 copy-bb-via big 0->4718592 x4194304, 4194304->8912896 x8, 9175040->9306112 x256',
    '1 copy-bb a -> b 0->16 x32, 64->0 x8',
    '2 copy-tt atlas -> atlas L0/0 0,0 16x1 -> L1/0 0,0',
    '3 copy-tt-via atlas r8 scratch 1024x2 L0/0 0,0 1024x2 -> L0/0 0,2, L0/0 1024,0 976x2 -> L0/0 1024,2',
    '4 copy-tt atlas -> other L0/0 8,1 4x2 -> L0/0 1,1',
    'touch big@0 a@1 b@1 atlas@2 other@4',
    'variants ',
  ))
  const work = planSubmit([plan])
  assert.deepEqual(work.scratch, { page: 0, offset: 0, size: 0x400000 }, 'one scratch region, of the largest chunk')
  assert.equal(work.workPages[0].size, 0x400000)
  assert.equal(work.workPages[0].bytes.length, 0, 'scratch is written on the GPU, never by the host')
})

test('copies: regions merge only where one continues the other at both ends; adjacent at the source but apart at the destination stays two, hoisted too', () => {
  const rig = new Rig()
  const up = rig.buffer('up', 256, ['copy-src'], KIND.upload)
  const a = rig.buffer('a', 256, ['copy-src'])
  const b = rig.buffer('b', 256, ['copy-dst'])
  const c = rig.buffer('c', 256, ['copy-dst'])
  const regions = [{ from: 0, to: 0, size: 4 }, { from: 4, to: 8, size: 4 }, { from: 8, to: 12, size: 4 }]
  const plan = rig.plan((l) => {
    l.copyBuffer(a, b, regions)
    l.copyBuffer(up, c, regions)
  })
  assert.equal(rig.dump(plan).split('\n')[0], '0 copy-bb a -> b 0->0 x4, 4->8 x8')
  const work = planSubmit([plan])
  assert.deepEqual(work.lists[0].hoisted, [true], 'nothing earlier touches c: the upload is a queue write')
  const host = Uint8Array.from({ length: 256 }, (_, i) => i)
  const writes = hoistedWrites(work, () => host, false)
  assert.deepEqual(writes.map((w) => (w.w === 'buffer' ? [w.offset, [...w.bytes]] : null)), [[0, [0, 1, 2, 3]], [8, [4, 5, 6, 7, 8, 9, 10, 11]]])
})

test('lazy binding: the same vertex buffer bound at another offset, and the same index buffer and offset with another type, are bound again', () => {
  const rig = new Rig()
  const rt = attachment(rig, 'rt')
  const vb = rig.buffer('vb', 256, ['vertex'])
  const ib = rig.buffer('ib', 64, ['index'])
  const p = rig.pipeline({ label: 'p', layout: rig.device.createPipelineLayout({ sets: [] }), vertex: vertexLens([0]), buffers: ONE_SLOT, fragment: colorLens() })
  const plan = rig.plan((l) => {
    l.beginPass({ colors: [{ view: rt.view, load: 'keep', store: 'keep' }] })
    l.bindPipeline(p)
    l.bindVertices(0, [{ buffer: vb }])
    l.bindIndices(ib, 0, 'u16')
    l.drawIndexed(3)
    l.bindVertices(0, [{ buffer: vb, offset: 64 }])
    l.bindIndices(ib, 0, 'u32')
    l.drawIndexed(3)
    l.bindVertices(0, [{ buffer: vb, offset: 64 }])
    l.bindIndices(ib, 0, 'u32')
    l.drawIndexed(3)
    l.endPass()
  })
  const ops = rig.dump(plan).split('\n').filter((x) => /^ {2}(vertex|index|draw)/.test(x))
  assert.deepEqual(ops, [
    '  vertex 0 vb +0',
    '  index ib uint16 +0',
    '  draw-indexed 3 1 0 0 0',
    '  vertex 0 vb +64',
    '  index ib uint32 +0',
    '  draw-indexed 3 1 0 0 0',
    '  draw-indexed 3 1 0 0 0',
  ])
})

test('constants: a pass starts with them zero, so a draw in a pass that writes none binds the zero block, whatever the pass before wrote', () => {
  const rig = new Rig()
  const rt = attachment(rig, 'rt')
  const vb = rig.buffer('vb', 256, ['vertex'])
  const layout = rig.device.createPipelineLayout({ sets: [], constants: { size: 16, stages: ['vertex'] } })
  const p = rig.pipeline({ label: 'p', layout, vertex: vertexLens([0], [], true), buffers: ONE_SLOT, fragment: colorLens() })
  const plan = rig.plan((l) => {
    for (const write of [true, false]) {
      l.beginPass({ colors: [{ view: rt.view, load: 'keep', store: 'keep' }] })
      l.bindPipeline(p)
      l.bindVertices(0, [{ buffer: vb }])
      if (write) l.setConstants(layout, 0, new Float32Array([1, 2, 3, 4]))
      l.draw(3)
      l.endPass()
    }
  })
  const hidden = rig.dump(plan).split('\n').filter((x) => /^ {2}hidden/.test(x))
  assert.deepEqual(hidden, ['  hidden 0', '  hidden zero'])
  assert.equal(plan.hidden.length, 1)
})

test('hidden blocks: an indexed indirect draw owns a block of its own even when a block bound before holds the same bytes', () => {
  const rig = new Rig()
  const rt = attachment(rig, 'rt')
  const vb = rig.buffer('vb', 100, ['vertex'])
  const ib = rig.buffer('ib', 64, ['index'])
  const ind = rig.buffer('ind', 256, ['indirect'])
  const layout = rig.device.createPipelineLayout({ sets: [], constants: { size: 16, stages: ['vertex'] } })
  const p = rig.pipeline({ label: 'p', layout, vertex: vertexLens([0], [], true), buffers: ONE_SLOT, fragment: colorLens() })
  const plan = rig.plan((l) => {
    l.beginPass({ colors: [{ view: rt.view, load: 'keep', store: 'keep' }] })
    l.bindPipeline(p)
    l.bindVertices(0, [{ buffer: vb }])
    l.bindIndices(ib, 0, 'u16')
    l.setConstants(layout, 0, new Uint32Array([1, 2, 3, 4]))
    l.drawIndexed(3)
    l.drawIndexedIndirect(ind, 0)
    l.endPass()
  })
  const dump = rig.dump(plan).split('\n')
  // The two blocks hold the same bytes (base vertex 0), yet the kernel writes the second: it is never shared.
  assert.deepEqual([...plan.hidden[0].bytes], [...plan.hidden[1].bytes])
  assert.deepEqual(dump.filter((x) => /^ {2}hidden|^hidden|^record/.test(x)).map((x) => x.replace(/ \[.*$|:.*$/, '')), [
    '  hidden 0',
    '  hidden 1',
    'hidden 0',
    'hidden 1 owned',
    'record 0 indexed ind +0 batch 0 block 1',
  ])
})

test('slot pages: a page holds at most 256 slots, and an indexed indirect draw\'s owned slot and its checked arguments share a page', () => {
  const rig = new Rig()
  const rt = attachment(rig, 'rt')
  const vb = rig.buffer('vb', 256, ['vertex'])
  const ib = rig.buffer('ib', 64, ['index'])
  const ind = rig.buffer('ind', 256, ['indirect'])
  const layout = rig.device.createPipelineLayout({ sets: [], constants: { size: 16, stages: ['vertex'] } })
  const p = rig.pipeline({ label: 'p', layout, vertex: vertexLens([0], [], true), buffers: ONE_SLOT, fragment: colorLens() })
  const fits = (work: ReturnType<typeof planSubmit>): void => {
    for (const page of work.slotPages) assert.ok(page.bytes.length <= ARENA.page, `a slot page of ${page.bytes.length} bytes`)
    for (const l of work.lists) {
      l.slots.forEach((r) => assert.ok((r.slot + 1) * ARENA.slot <= ARENA.page && r.slot * ARENA.slot + ARENA.hidden <= work.slotPages[r.page].bytes.length, `slot ${r.page}#${r.slot}`))
      l.args.forEach((a) => assert.ok(a.offset + 32 <= ARENA.page && a.offset + 32 <= work.slotPages[a.page].bytes.length, `args ${a.page}+${a.offset}`))
    }
  }
  // Distinct constants for each draw: slot 0 of page 0 is the zero slot, so 255 blocks fill page 0 and the 256th opens page 1.
  for (const n of [255, 256]) {
    const plan = rig.plan((l) => {
      l.beginPass({ colors: [{ view: rt.view, load: 'keep', store: 'keep' }] })
      l.bindPipeline(p)
      l.bindVertices(0, [{ buffer: vb }])
      for (let k = 0; k < n; k++) {
        l.setConstants(layout, 0, new Uint32Array([k + 1, 0, 0, 0]))
        l.draw(3)
      }
      l.endPass()
    })
    const work = planSubmit([plan])
    fits(work)
    assert.deepEqual(work.slotPages.map((page) => page.bytes.length), n === 255 ? [ARENA.page] : [ARENA.page, ARENA.slot])
  }
  // 254 distinct blocks leave one slot on page 0: an owned slot needs a second for its arguments, so both go to page 1.
  const plan = rig.plan((l) => {
    l.beginPass({ colors: [{ view: rt.view, load: 'keep', store: 'keep' }] })
    l.bindPipeline(p)
    l.bindVertices(0, [{ buffer: vb }])
    l.bindIndices(ib, 0, 'u16')
    for (let k = 0; k < 254; k++) {
      l.setConstants(layout, 0, new Uint32Array([k + 1, 0, 0, 0]))
      l.draw(3)
    }
    l.drawIndexedIndirect(ind, 0)
    l.endPass()
  })
  const work = planSubmit([plan])
  fits(work)
  const owned = work.lists[0].slots[254]
  const args = work.lists[0].args[0]
  assert.deepEqual([owned.page, args.page], [1, 1], 'the owned slot and its arguments share page 1')
})

test('copies between buffers and images: the row pitch only with more than one row, depth read through its depth aspect', () => {
  const rig = new Rig()
  const src = rig.buffer('src', 2048, ['copy-src', 'copy-dst'])
  const img = rig.image({ label: 'img', format: 'rgba8', width: 4, height: 4, layers: 2, use: ['copy-src', 'copy-dst'] })
  const depth = rig.image({ label: 'depth', format: 'depth16', width: 4, height: 2, use: ['depth', 'copy-src'] })
  const plan = rig.plan((l) => {
    l.copyBufferToImage(src, img, [{ offset: 0, rowBytes: 300, region: { width: 4, height: 1 } }, { offset: 512, rowBytes: 256, region: { y: 1, layer: 1, width: 4, height: 2 } }])
    l.copyImageToBuffer(img, src, [{ offset: 1024, rowBytes: 16, region: { x: 1, width: 3, height: 1 } }])
    l.copyImageToBuffer(depth, src, [{ offset: 1536, rowBytes: 256, region: { width: 4, height: 2 } }])
  })
  assert.equal(rig.dump(plan), lines(
    '0 copy-bt src -> img @0 row - L0/0 0,0 4x1, @512 row 256 L0/1 0,1 4x2',
    '1 copy-tb img -> src @1024 row - L0/0 1,0 3x1',
    '2 copy-tb depth -> src depth-only @1536 row 256 L0/0 0,0 4x2',
    'touch img@0 src@0 depth@2',
    'variants ',
  ))
})

test('passes: clear values pre-quantised, `any` loads cleared to zero and `any` stores discarded, read-only depth without ops, trailing empty slots trimmed', () => {
  const rig = new Rig()
  const c0 = attachment(rig, 'c0')
  const c1 = attachment(rig, 'c1', 8, 8, 'r16f')
  const d16 = attachment(rig, 'd16', 8, 8, 'depth16')
  const d32 = attachment(rig, 'd32', 8, 8, 'depth32f')
  const plan = rig.plan((l) => {
    l.beginPass({ colors: [null, { view: c0.view, load: 'clear', store: 'keep', clear: [0.5, 0.25, 1, 0.1] }, null, null], depth: { view: d16.view, load: 'clear', store: 'any', clear: 0.3 } })
    l.endPass()
    l.beginPass({ colors: [{ view: c0.view, load: 'any', store: 'any', clear: [1, 1, 1, 1] }, { view: c1.view, load: 'clear', store: 'keep', clear: [0.1, 2, 3, 4] }], depth: { view: d32.view, load: 'keep', store: 'keep', readOnly: true } })
    l.endPass()
    l.beginPass({ colors: [], depth: { view: d32.view, load: 'clear', store: 'keep', clear: 0.1 } })
    l.endPass()
  })
  assert.equal(rig.dump(plan), lines(
    '0 render 8x8',
    '  color 0 none',
    // The decoded values are the f32 the texel decodes to: each converts back to its byte, k / 255 within 2^-25.
    `  color 1 c0.v clear/store [${[128 / 255, 64 / 255, 1, 26 / 255].map(Math.fround).join(',')}]`,
    `  depth d16.v clear/discard ${Math.fround(19661 / 65535)}`,
    '1 render 8x8',
    '  color 0 c0.v clear/discard [0,0,0,0]',
    '  color 1 c1.v clear/store [0.0999755859375,0,0,1]',
    '  depth d32.v read-only',
    '2 render 8x8',
    `  depth d32.v clear/store ${Math.fround(0.1)}`,
    'touch c0@0 d16@0 c1@1 d32@1',
    'variants ',
  ))
})

test('hidden blocks: equal blocks share the slot bound, zero ones the zero slot, an indexed draw carries its vertex limits, and an indexed indirect draw owns its block', () => {
  const rig = new Rig()
  const rt = attachment(rig, 'rt')
  const vb = rig.buffer('vb', 100, ['vertex'])
  const inst = rig.buffer('inst', 64, ['vertex'])
  const ib = rig.buffer('ib', 64, ['index'])
  const ind = rig.buffer('ind', 256, ['indirect'])
  const layout = rig.device.createPipelineLayout({ sets: [], constants: { size: 16, stages: ['vertex'] } })
  const buffers: readonly VertexBufferLayout[] = [
    { stride: 16, attributes: [{ slot: 0, format: 'f32x4', offset: 0 }] },
    { stride: 32, rate: 'instance', attributes: [{ slot: 1, format: 'f32x4', offset: 16 }] },
  ]
  const p = rig.pipeline({ label: 'p', layout, vertex: vertexLens([0, 1], [], true), buffers, fragment: colorLens() })
  const k = new Uint32Array([1, 2, 3, 4])
  const plan = rig.plan((l) => {
    l.beginPass({ colors: [{ view: rt.view, load: 'keep', store: 'keep' }] })
    l.bindPipeline(p)
    l.bindVertices(0, [{ buffer: vb, offset: 4 }, { buffer: inst }])
    l.bindIndices(ib, 8, 'u16')
    l.draw(3)
    l.setConstants(layout, 0, k)
    l.draw(3)
    l.draw(3)
    l.drawIndexed(3, 1, 0, 5)
    l.drawIndexed(3, 1, 0, 5)
    l.drawIndexed(3, 1, 0, -6)
    l.drawIndirect(ind, 0)
    l.drawIndexedIndirect(ind, 32)
    l.drawIndexedIndirect(ind, 64)
    l.endPass()
  })
  // vb from offset 4 holds 96 bytes: elements 0 to floor((96 - 16) / 16) = 5 of slot 0; slot 1 is instance-rate, never checked.
  const limits = '32=5 49=1'
  assert.equal(rig.dump(plan), lines(
    '0 render 8x8',
    '  color 0 rt.v load/store',
    '  check batch 0',
    '  pipeline p',
    '  group 0 empty',
    '  group 1 empty',
    '  group 2 empty',
    '  hidden zero',
    '  vertex 0 vb +4',
    '  vertex 1 inst +0',
    '  draw 3 1 0 0',
    '  hidden 0',
    '  draw 3 1 0 0',
    '  draw 3 1 0 0',
    '  hidden 1',
    '  index ib uint16 +8',
    '  draw-indexed 3 1 0 5 0',
    '  draw-indexed 3 1 0 5 0',
    '  hidden 2',
    '  draw-indexed 3 1 0 -6 0',
    '  hidden 3',
    '  draw-indirect record 0',
    '  hidden 4',
    '  draw-indirect record 1 indexed',
    '  hidden 5',
    '  draw-indirect record 2 indexed',
    'hidden 0: 0=1 1=2 2=3 3=4',
    `hidden 1: 0=1 1=2 2=3 3=4 ${limits} 50=5`,
    `hidden 2: 0=1 1=2 2=3 3=4 ${limits} 50=fffffffa`,
    'hidden 3: 0=1 1=2 2=3 3=4',
    `hidden 4 owned: 0=1 1=2 2=3 3=4 ${limits}`,
    `hidden 5 owned: 0=1 1=2 2=3 3=4 ${limits}`,
    'batch 0 draws ind window 0 x256 records [0,1,2]',
    // maxV = floor((96 - 16) / 16) = 5; maxI = floor((64 - 32) / 32) = 1; cap = (64 - 8) / 2 = 28.
    `record 0 draw ind +0 batch 0 [0,${FLAG.vLimited | FLAG.iLimited},5,1,0,0,0,0]`,
    `record 1 indexed ind +32 batch 0 block 4 [8,${FLAG.indexed | FLAG.vLimited | FLAG.iLimited},5,1,28,0,0,0]`,
    `record 2 indexed ind +64 batch 0 block 5 [16,${FLAG.indexed | FLAG.vLimited | FLAG.iLimited},5,1,28,0,0,0]`,
    'touch rt@0 vb@0 inst@0 ib@0 ind@0',
    'variants p',
  ))
  const work = planSubmit([plan])
  assert.equal(dumpSubmit(work, rig.name), lines(
    'list 0',
    '  hidden 0 slot p0#1',
    '  hidden 1 slot p0#2',
    '  hidden 2 slot p0#3',
    '  hidden 3 slot p0#4',
    '  hidden 4 slot p0#5',
    '  hidden 5 slot p0#7',
    // The owned blocks' records share their slot page; record 0's goes into the open slot of records after them.
    `  record 0 args p0+${6 * 256 + 64} [0,${FLAG.vLimited | FLAG.iLimited},5,1,0,${(6 * 256 + 64) / 4},0,0]`,
    `  record 1 args p0+${6 * 256} [8,${FLAG.indexed | FLAG.vLimited | FLAG.iLimited},5,1,28,${(6 * 256) / 4},${(5 * 256 + WGSL_HIDDEN.base) / 4},0]`,
    `  record 2 args p0+${6 * 256 + 32} [16,${FLAG.indexed | FLAG.vLimited | FLAG.iLimited},5,1,28,${(6 * 256 + 32) / 4},${(7 * 256 + WGSL_HIDDEN.base) / 4},0]`,
    '  batch 0 draws ind window 0 x256 records w0+0 first 0 count 3 slot page 0 block w0+256 groups 1',
    `slot page 0 from 256 bytes ${8 * 256}`,
    'work page 0 size 65536 used 512',
  ))
  // The slot page holds each block's bytes at its slot; slot 0 stays zero and is never written.
  const page = work.slotPages[0].bytes
  plan.hidden.forEach((h, i) => assert.deepEqual(page.subarray(work.lists[0].slots[i].slot * 256, work.lists[0].slots[i].slot * 256 + 208), h.bytes))
  assert.ok(page.subarray(0, 256).every((x) => x === 0))
  // The work page holds the three records from word 0 and the kernel's first and count at 256.
  const words = new Uint32Array(work.workPages[0].bytes.buffer)
  assert.deepEqual([...words.subarray(0, 24)], work.lists[0].records.flatMap((r) => [...r]))
  assert.deepEqual([...words.subarray(64, 66)], [0, 3])
})

test('indirect records: batched per pass and buffer within a 128 MiB window from a 256-aligned start; an indirect dispatch is checked alone, right before it', () => {
  const rig = new Rig()
  const rt = attachment(rig, 'rt')
  const vb = rig.buffer('vb', 256, ['vertex'])
  const ib = rig.buffer('ib', 64, ['index'])
  const A = rig.buffer('A', 256, ['indirect'])
  const B = rig.buffer('B', ARENA.window + 0x200, ['indirect'])
  const store = rig.buffer('out', 256, ['storage'])
  const SL = rig.layoutOf([{ binding: 0, kind: 'storage', stages: ['compute'] }])
  const s = rig.set(SL, [{ binding: 0, buffer: store }])
  const p = rig.pipeline({ label: 'p', layout: rig.device.createPipelineLayout({ sets: [] }), vertex: vertexLens([0]), buffers: [{ stride: 0, attributes: [{ slot: 0, format: 'f32x4', offset: 0 }] }], fragment: colorLens() })
  const clayout = rig.device.createPipelineLayout({ sets: [SL] })
  const c = rig.device.createComputePipeline({ layout: clayout, lens: rig.device.createLens(computeLens()) })
  const plan = rig.plan((l) => {
    l.beginPass({ colors: [{ view: rt.view, load: 'keep', store: 'keep' }] })
    l.bindPipeline(p)
    l.bindVertices(0, [{ buffer: vb }])
    l.bindIndices(ib, 0, 'u32')
    l.drawIndirect(B, ARENA.window + 0x100)
    l.drawIndirect(A, 0)
    l.drawIndirect(B, 0x104)
    l.drawIndexedIndirect(A, 20)
    l.endPass()
    l.beginPass({ colors: [{ view: rt.view, load: 'keep', store: 'keep' }] })
    l.bindPipeline(p)
    l.bindVertices(0, [{ buffer: vb }])
    l.drawIndirect(A, 64)
    l.endPass()
    l.bindPipeline(c)
    l.bindSets(clayout, 0, [s])
    l.dispatch(1, 1, 1)
    l.dispatchIndirect(A, 40)
    l.dispatch(2, 1, 1)
  })
  const dump = rig.dump(plan).split('\n')
  const pick = (re: RegExp): string[] => dump.filter((x) => re.test(x))
  assert.deepEqual(pick(/^(\d+ |  check|  draw|  dispatch|batch|record)/), [
    '0 render 8x8',
    '  check batch 0',
    '  check batch 1',
    '  check batch 2',
    '  draw-indirect record 0',
    '  draw-indirect record 1',
    '  draw-indirect record 2',
    '  draw-indirect record 3 indexed',
    '1 render 8x8',
    '  check batch 3',
    '  draw-indirect record 4',
    '2 compute',
    '  dispatch 1 1 1',
    '  check batch 4',
    '  dispatch-indirect record 5',
    '  dispatch 2 1 1',
    // B's draws in order of offset: 0x104 opens a window at 0x100, and 0x8000100 + 16 ends past 0x100 + 128 MiB.
    `batch 0 draws B window 256 x${ARENA.window} records [2]`,
    `batch 1 draws B window ${ARENA.window + 0x100} x256 records [0]`,
    'batch 2 draws A window 0 x256 records [1,3]',
    'batch 3 draws A window 0 x256 records [4]',
    'batch 4 dispatches A window 0 x256 records [5]',
    // stride 0 sets no limit (the attribute fits); the index buffer holds 64 / 4 = 16 indices.
    'record 0 draw B +134217984 batch 1 [0,0,0,0,0,0,0,0]',
    'record 1 draw A +0 batch 2 [0,0,0,0,0,0,0,0]',
    'record 2 draw B +260 batch 0 [1,0,0,0,0,0,0,0]',
    `record 3 indexed A +20 batch 2 block 0 [5,${FLAG.indexed},0,0,16,0,0,0]`,
    'record 4 draw A +64 batch 3 [16,0,0,0,0,0,0,0]',
    `record 5 dispatch A +40 batch 4 [10,${FLAG.dispatch},0,0,65535,0,0,0]`,
  ])
  // The dispatch after its check sets the pipeline and every group again: the kernel replaced them.
  const at = dump.indexOf('2 compute')
  assert.deepEqual(dump.slice(at, at + 15), [
    '2 compute', '  pipeline cp0', '  group 0 set0', '  group 1 empty', '  group 2 empty', '  hidden zero', '  dispatch 1 1 1',
    '  check batch 4', '  pipeline cp0', '  group 0 set0', '  group 1 empty', '  group 2 empty', '  hidden zero', '  dispatch-indirect record 5',
    '  dispatch 2 1 1',
  ])
  // A lowered `groups` is the dispatch record's cap.
  const low = new Rig({ limits: { groups: 7 } })
  const lA = low.buffer('A', 256, ['indirect'])
  const lstore = low.buffer('out', 256, ['storage'])
  const lSL = low.layoutOf([{ binding: 0, kind: 'storage', stages: ['compute'] }])
  const ls = low.set(lSL, [{ binding: 0, buffer: lstore }])
  const llayout = low.device.createPipelineLayout({ sets: [lSL] })
  const lc = low.device.createComputePipeline({ layout: llayout, lens: low.device.createLens(computeLens()) })
  const lp = low.plan((l) => {
    l.bindPipeline(lc)
    l.bindSets(llayout, 0, [ls])
    l.dispatchIndirect(lA, 0)
  })
  assert.equal(lp.records[0].words[RECORD.cap], 7)
  assert.equal(lp.records[0].words[RECORD.flags], FLAG.dispatch)
})

test('dynamic offsets split set by set, a strip pipeline is drawn as its uint16 or uint32 variant, and a variant is one object across lists', () => {
  const rig = new Rig()
  const rt = attachment(rig, 'rt')
  const vb = rig.buffer('vb', 256, ['vertex'])
  const ib16 = rig.buffer('ib16', 64, ['index'])
  const ib32 = rig.buffer('ib32', 64, ['index'])
  const ub = rig.buffer('ub', 2048, ['uniform'])
  const L2 = rig.layoutOf([{ binding: 0, kind: 'uniform', stages: ['vertex'], dynamic: true }, { binding: 1, kind: 'uniform', stages: ['vertex'], dynamic: true }])
  const L1 = rig.layoutOf([{ binding: 0, kind: 'uniform', stages: ['vertex'], dynamic: true }])
  const s0 = rig.set(L2, [{ binding: 0, buffer: ub, size: 16 }, { binding: 1, buffer: ub, size: 16 }])
  const s1 = rig.set(L1, [{ binding: 0, buffer: ub, size: 16 }])
  const layout = rig.device.createPipelineLayout({ sets: [L2, L1] })
  const strip = rig.pipeline({ label: 'strip', layout, vertex: vertexLens([0], [0, 1]), buffers: ONE_SLOT, fragment: colorLens(), topology: 'triangle-strip' })
  const record = (l: CommandList): void => {
    l.beginPass({ colors: [{ view: rt.view, load: 'keep', store: 'keep' }] })
    l.bindPipeline(strip)
    l.bindVertices(0, [{ buffer: vb }])
    l.bindSets(layout, 0, [s0, s1], [256, 512, 768])
    l.draw(4)
    l.bindIndices(ib16, 0, 'u16')
    l.drawIndexed(4)
    l.bindIndices(ib32, 0, 'u32')
    l.drawIndexed(4)
    l.bindSets(layout, 1, [s1], [1024])
    l.drawIndexed(4)
    l.endPass()
  }
  const lists = rig.run(record, record)
  const plans = lists.map((c) => planList(c, rig.env))
  assert.equal(rig.dump(plans[0]), lines(
    '0 render 8x8',
    '  color 0 rt.v load/store',
    '  pipeline strip uint16',
    '  group 0 set0 [256,512]',
    '  group 1 set1 [768]',
    '  group 2 empty',
    '  hidden zero',
    '  vertex 0 vb +0',
    '  draw 4 1 0 0',
    // An indexed draw carries its vertex limits: (256 - 16) / 16 = 15 elements of slot 0.
    '  hidden 0',
    '  index ib16 uint16 +0',
    '  draw-indexed 4 1 0 0 0',
    '  pipeline strip uint32',
    '  index ib32 uint32 +0',
    '  draw-indexed 4 1 0 0 0',
    '  group 1 set1 [1024]',
    '  draw-indexed 4 1 0 0 0',
    'hidden 0: 32=f 49=1',
    'touch rt@0 ub@0 vb@0 ib16@0 ib32@0',
    'variants strip uint16, strip uint32',
  ))
  assert.equal(rig.dump(plans[1]), rig.dump(plans[0]), 'the same commands plan the same')
  assert.deepEqual([...plans[1].variants], [...plans[0].variants], 'the same variant objects in every list')
  assert.equal(planSubmit(plans).variants.size, 2)
})

test('a list recorded once and submitted again hands the back end the same frozen commands, so its plan is made once', () => {
  const rig = new Rig()
  const a = rig.buffer('a', 256, ['copy-src'])
  const b = rig.buffer('b', 256, ['copy-dst'])
  const arena = rig.device.createCommandArena()
  const l = arena.allocate()
  l.begin()
  l.copyBuffer(a, b, [{ from: 0, to: 0, size: 16 }])
  l.end()
  for (let i = 0; i < 2; i++) {
    const fence = rig.device.createFence()
    rig.queue.submit([{ lists: [l] }], fence)
    assert.ok(fence.signalled)
  }
  const [first, second] = rig.submits.slice(-2).map((s) => s[0])
  assert.equal(first, second)
  assert.ok(Object.isFrozen(first))
})

test('debug groups: planned only with labels; outside a pass a group ends the open compute pass', () => {
  for (const labels of [false, true]) {
    const rig = new Rig({ labels })
    const rt = attachment(rig, 'rt')
    const vb = rig.buffer('vb', 256, ['vertex'])
    const store = rig.buffer('out', 256, ['storage'])
    const SL = rig.layoutOf([{ binding: 0, kind: 'storage', stages: ['compute'] }])
    const s = rig.set(SL, [{ binding: 0, buffer: store }])
    const p = rig.pipeline({ label: 'p', layout: rig.device.createPipelineLayout({ sets: [] }), vertex: vertexLens([0]), buffers: ONE_SLOT, fragment: colorLens() })
    const clayout = rig.device.createPipelineLayout({ sets: [SL] })
    const c = rig.device.createComputePipeline({ layout: clayout, lens: rig.device.createLens(computeLens()) })
    const plan = rig.plan((l) => {
      l.beginGroup('frame')
      l.bindPipeline(c)
      l.bindSets(clayout, 0, [s])
      l.dispatch(1)
      l.beginGroup('inner "quoted"')
      l.dispatch(1)
      l.endGroup()
      l.barrier({ memory: [{ before: { stages: ['all'] }, after: { stages: ['all'] } }] })
      l.dispatch(1)
      l.beginPass({ colors: [{ view: rt.view, load: 'keep', store: 'keep' }] })
      l.beginGroup('pass')
      l.bindPipeline(p)
      l.bindVertices(0, [{ buffer: vb }])
      l.draw(3)
      l.endGroup()
      l.endPass()
      l.endGroup()
    })
    const ops = rig.dump(plan).split('\n').filter((x) => /^\d/.test(x) || /push|pop/.test(x))
    assert.deepEqual(ops, labels
      ? ['0 group "frame"', '1 compute', '2 group "inner \\"quoted\\""', '3 compute', '4 end-group', '5 compute', '6 render 8x8', '  push "pass"', '  pop', '7 end-group']
      : ['0 compute', '1 render 8x8'], `labels ${labels}`)
  }
})

test('uploads: hoisted to a queue write when nothing earlier in the submit touches the destination, else staged in a work page; readbacks merge in command order', () => {
  const rig = new Rig()
  const X = rig.buffer('X', 256, ['copy-src', 'copy-dst'])
  const Y = rig.buffer('Y', 256, ['copy-dst'])
  const Z = rig.buffer('Z', 256, ['copy-dst'])
  const W = rig.buffer('W', 256, ['copy-dst'])
  const U = rig.buffer('U', 4096, ['copy-src'], KIND.upload)
  const R = rig.buffer('R', 4096, ['copy-dst'], KIND.readback)
  const img = rig.image({ label: 'img', format: 'rgba8', width: 4, height: 4, use: ['copy-src', 'copy-dst'] })
  const host = rig.host(U)
  for (let i = 0; i < host.length; i++) host[i] = (i * 13 + 1) & 255
  ;(U.memory as NonNullable<Buffer['memory']>).flush()
  const payload = new Uint8Array(16).fill(0xab)
  const lists = rig.run(
    (l) => {
      l.updateBuffer(X, 16, payload)
      l.copyBuffer(U, Y, [{ from: 0, to: 0, size: 32 }, { from: 32, to: 32, size: 32 }])
      l.copyBuffer(X, Z, [{ from: 0, to: 0, size: 64 }])
      l.copyBuffer(X, R, [{ from: 0, to: 128, size: 64 }])
      l.copyBufferToImage(X, img, [{ offset: 0, rowBytes: 16, region: { width: 4, height: 1 } }])
    },
    (l) => {
      l.updateBuffer(Z, 0, payload)
      l.copyBuffer(U, W, [{ from: 64, to: 0, size: 16 }])
      l.updateBuffer(W, 16, payload)
      l.copyBufferToImage(U, img, [{ offset: 1024, rowBytes: 512, region: { y: 1, width: 4, height: 3 } }])
      l.zeroBuffer(R, 120, 16)
      l.copyBuffer(U, R, [{ from: 8, to: 0, size: 8 }])
      l.updateBuffer(R, 4, payload.subarray(0, 8))
      l.copyImageToBuffer(img, R, [{ offset: 1024, rowBytes: 256, region: { width: 3, height: 2 } }])
    },
  )
  const plans = lists.map((c) => planList(c, rig.env))
  assert.equal(rig.dump(plans[0]), lines(
    '0 upload 0',
    '1 upload 1',
    '2 copy-bb X -> Z 0->0 x64',
    '3 readback 0',
    '4 copy-bt X -> img @0 row - L0/0 0,0 4x1',
    'upload 0 op 0 update X +16 x16',
    'upload 1 op 1 buffer U -> Y 0->0 x32, 32->32 x32',
    'merge 0 buffer X -> R 0->128 x64',
    'touch X@0 Y@1 Z@2 img@4',
    'variants ',
  ))
  assert.equal(rig.dump(plans[1]), lines(
    '0 upload 0',
    '1 upload 1',
    '2 upload 2',
    '3 upload 3',
    '4 readback 3',
    'upload 0 op 0 update Z +0 x16',
    'upload 1 op 1 buffer U -> W 64->0 x16',
    'upload 2 op 2 update W +16 x16',
    'upload 3 op 3 image U -> img @1024 row 512 L0/0 0,1 4x3',
    'merge 0 zero R +120 x16',
    'merge 1 copy U -> R 8->0 x8',
    'merge 2 update R +4 x8',
    'merge 3 image img -> R @1024 row 256 L0/0 0,0 3x2',
    'touch Z@0 W@1 img@3',
    'variants ',
  ))
  const work = planSubmit(plans)
  assert.equal(dumpSubmit(work, rig.name), lines(
    'list 0',
    '  upload 0 hoisted',
    '  upload 1 hoisted',
    'list 1',
    '  upload 0 staged w0+0',
    '  upload 1 hoisted',
    '  upload 2 staged w0+256',
    '  upload 3 staged w0+512',
    // Page 0 holds the zero slot whether or not a draw binds it; with no block past it, the host writes none of it.
    'slot page 0 from 256 bytes 256',
    'work page 0 size 65536 used 1280',
    'staging 0 size 65536',
    'merge 0 list 0 buffer s0+0/64',
    'merge 1 list 1 zero',
    'merge 2 list 1 copy',
    'merge 3 list 1 update',
    'merge 4 list 1 image s0+256/256',
  ))
  // The host's bytes: staged regions packed (image rows at a pitch of 256), hoisted writes as views or copies.
  const bytesOf = (h: Handle): Uint8Array => {
    assert.equal(h, rig.handle(U))
    return host
  }
  takeBytes(work, bytesOf)
  const page = work.workPages[0].bytes
  assert.deepEqual(page.subarray(0, 16), payload)
  assert.deepEqual(page.subarray(256, 272), payload)
  for (let y = 0; y < 3; y++) assert.deepEqual(page.subarray(512 + 256 * y, 512 + 256 * y + 16), host.subarray(1024 + 512 * y, 1024 + 512 * y + 16), `row ${y}`)
  assert.ok(page.subarray(512 + 16, 512 + 256).every((x) => x === 0), 'nothing between staged rows')
  assert.deepEqual(work.merges[2].taken, [host.slice(8, 16)])
  const writes = hoistedWrites(work, bytesOf, false)
  assert.deepEqual(writes.map((w) => (w.w === 'buffer' ? `${rig.name(w.dst)} +${w.offset} x${w.bytes.length}` : '')), ['X +16 x16', 'Y +0 x64', 'W +0 x16'])
  assert.equal(writes[1].bytes.buffer, host.buffer, 'adjacent regions merged into one view of the memory')
  const copied = hoistedWrites(work, bytesOf, true)
  assert.notEqual(copied[1].bytes.buffer, host.buffer, 'a held submit owns its bytes')
  assert.deepEqual(copied[1].bytes, host.subarray(0, 64))
})

test('readback: the merges, applied in command order from staging, leave readback memory byte for byte as the reference renderer does, the bytes between rows untouched', () => {
  const rig = new Rig()
  const src = rig.buffer('src', 256, ['copy-src', 'copy-dst'])
  const pic = rig.image({ label: 'pic', format: 'rgba8', width: 8, height: 4, use: ['copy-src', 'copy-dst'] })
  const up = rig.buffer('up', 1024, ['copy-src'], KIND.upload)
  const rb = rig.buffer('rb', 1024, ['copy-dst'], KIND.readback)
  const srcBytes = Uint8Array.from({ length: 256 }, (_, i) => (i * 7 + 3) & 255)
  const texel = (x: number, y: number, c: number): number => (x * 31 + y * 17 + c * 5 + 1) & 255
  const upHost = rig.host(up)
  for (let y = 0; y < 4; y++) for (let x = 0; x < 8; x++) for (let c = 0; c < 4; c++) upHost[y * 256 + x * 4 + c] = texel(x, y, c)
  ;(up.memory as NonNullable<Buffer['memory']>).flush()
  rig.run((l) => {
    l.updateBuffer(src, 0, srcBytes)
    l.copyBufferToImage(up, pic, [{ offset: 0, rowBytes: 256, region: { width: 8, height: 4 } }])
  })
  for (let i = 0; i < 64; i++) upHost[i] = (i * 13 + 5) & 255
  ;(up.memory as NonNullable<Buffer['memory']>).flush()
  const marks = new Uint8Array(16).fill(0xaa)
  const lists = rig.run(
    (l) => {
      l.copyBuffer(src, rb, [{ from: 16, to: 0, size: 64 }, { from: 128, to: 200, size: 8 }])
      l.updateBuffer(rb, 32, marks)
      l.copyImageToBuffer(pic, rb, [{ offset: 256, rowBytes: 256, region: { x: 1, y: 1, width: 3, height: 3 } }])
    },
    (l) => {
      l.zeroBuffer(rb, 40, 8)
      l.copyBuffer(up, rb, [{ from: 0, to: 60, size: 8 }])
      l.copyImageToBuffer(pic, rb, [{ offset: 260, rowBytes: 8, region: { x: 6, y: 3, width: 2, height: 1 } }])
    },
  )
  const work = planSubmit(lists.map((c) => planList(c, rig.env)))
  // What the GPU puts in staging, as the encoder copies: buffer regions whole, each image copy's rows at their staging
  // pitch, and junk everywhere else, which a merge that copied the padding between rows would carry into readback memory.
  const staging = work.staging.map((size) => new Uint8Array(size).fill(0xee))
  for (const m of work.merges) {
    const u = m.use
    if (u.m === 'buffer') u.regions.forEach((r, k) => staging[m.staging[k].buffer].set(srcBytes.subarray(r.from, r.from + r.size), m.staging[k].offset))
    if (u.m === 'image') {
      assert.deepEqual(u.copyOf, u.regions.map((_, k) => k), 'a colour image is copied region by region')
      u.copies.forEach((r, k) => {
        const s = m.staging[k]
        for (let y = 0; y < r.height; y++) for (let x = 0; x < r.width; x++) for (let c = 0; c < 4; c++) staging[s.buffer][s.offset + y * s.stride + x * 4 + c] = texel(r.x + x, r.y + y, c)
      })
    }
  }
  const readback = new Uint8Array(1024)
  const bytesOf = (h: Handle): Uint8Array => (h === rig.handle(up) ? upHost : h === rig.handle(rb) ? readback : assert.fail('a buffer the merges do not read'))
  takeBytes(work, bytesOf)
  applyMerges(work, staging, bytesOf)
  const memory = rb.memory as NonNullable<Buffer['memory']>
  memory.invalidate()
  assert.deepEqual(readback, rig.host(rb))
  assert.ok(readback.subarray(256 + 12, 512).every((x) => x === 0), 'the bytes between rows are never written')
  assert.ok(readback.subarray(40, 48).every((x) => x === 0), 'the zero after the update wins')
  assert.deepEqual(readback.subarray(60, 68), upHost.subarray(0, 8), 'the copy from upload memory after the staged copy wins')
})

/** One level of one layer of a depth image, and its bytes as the reference renderer holds them, rows packed tight. */
interface DepthLevelBytes {
  readonly image: Image
  readonly level: number
  readonly layer: number
  readonly width: number
  readonly height: number
  readonly bytes: Uint8Array
}

/**
 * Depth that varies across every level and layer: each cleared to its own value, then a triangle over half of it with
 * its depth sloped, drawn on the reference renderer. Each level and layer is read back through a whole copy.
 */
function depthScene(rig: Rig): { readonly d16: Image; readonly d32: Image; readonly levels: readonly DepthLevelBytes[] } {
  const d16 = rig.image({ label: 'd16', format: 'depth16', width: 37, height: 6, layers: 2, levels: 2, use: ['depth', 'copy-src'] })
  const d32 = rig.image({ label: 'd32', format: 'depth32f', width: 1100, height: 3, use: ['depth', 'copy-src'] })
  const vb = rig.buffer('vb', 48, ['vertex', 'copy-dst'])
  const seed = rig.buffer('seed', 16384, ['copy-dst'], KIND.readback)
  const layout = rig.device.createPipelineLayout({ sets: [] })
  const pipe = (format: 'depth16' | 'depth32f'): RenderPipeline => rig.pipeline({ label: format, layout, vertex: vertexLens([0]), buffers: ONE_SLOT, depth: { format, write: true, compare: 'always' } })
  const p16 = pipe('depth16')
  const subs = [
    { image: d16, pipe: p16, level: 0, layer: 0, clear: 0.3 },
    { image: d16, pipe: p16, level: 0, layer: 1, clear: 0.4 },
    { image: d16, pipe: p16, level: 1, layer: 0, clear: 0.5 },
    { image: d16, pipe: p16, level: 1, layer: 1, clear: 0.6 },
    { image: d32, pipe: pipe('depth32f'), level: 0, layer: 0, clear: 0.7 },
  ]
  rig.run((l) => {
    l.updateBuffer(vb, 0, new Float32Array([-1, -1, 0.1, 1, 1, -1, 0.9, 1, -1, 1, 0.5, 1]))
    for (const s of subs) {
      const view = rig.device.createView(s.image, { levels: { base: s.level, count: 1 }, layers: { base: s.layer, count: 1 } })
      l.beginPass({ colors: [], depth: { view, load: 'clear', store: 'keep', clear: s.clear } })
      l.bindPipeline(s.pipe)
      l.bindVertices(0, [{ buffer: vb }])
      l.draw(3)
      l.endPass()
    }
  })
  const memory = seed.memory as NonNullable<Buffer['memory']>
  const levels = subs.map((s): DepthLevelBytes => {
    const info = rig.env.image(rig.handle(s.image))
    const texel = FORMATS[info.format].bytes
    const width = Math.max(1, Math.floor(info.width / 2 ** s.level))
    const height = Math.max(1, Math.floor(info.height / 2 ** s.level))
    const row = Math.ceil((width * texel) / 256) * 256
    rig.run((l) => l.copyImageToBuffer(s.image, seed, [{ offset: 0, rowBytes: row, region: { level: s.level, layer: s.layer, width, height } }]))
    memory.invalidate()
    const host = rig.host(seed)
    const bytes = new Uint8Array(width * height * texel)
    for (let y = 0; y < height; y++) bytes.set(host.subarray(y * row, y * row + width * texel), y * width * texel)
    return { image: s.image, level: s.level, layer: s.layer, width, height, bytes }
  })
  return { d16, d32, levels }
}

test('depth copies: WebGPU copies a depth image only a whole level and layer at a time, so a readback stages each level its regions read and a partial copy into device memory goes through scratch; on the strict fake the steps are accepted and land the reference renderer\'s bytes', () => {
  const rig = new Rig()
  const { d16, d32, levels } = depthScene(rig)
  for (const s of levels) {
    const view = new DataView(s.bytes.buffer)
    const texel = s.bytes.length / (s.width * s.height)
    const depths = new Set(Array.from({ length: s.width * s.height }, (_, i) => (texel === 2 ? view.getUint16(2 * i, true) : view.getUint32(4 * i, true))))
    assert.ok(depths.size > 10, `L${s.level}/${s.layer} of a ${texel}-byte depth image varies (${depths.size} depths)`)
  }
  const dst = rig.buffer('dst', 32768, ['copy-src', 'copy-dst'])
  const rb = rig.buffer('rb', 65536, ['copy-dst'], KIND.readback)
  const lists = rig.run(
    (l) => {
      l.copyImageToBuffer(d16, rb, [{ offset: 0, rowBytes: 256, region: { x: 3, y: 1, width: 5, height: 4 } }])
      l.copyImageToBuffer(d16, rb, [
        { offset: 2048, rowBytes: 256, region: { level: 1, layer: 1, x: 1, width: 17, height: 3 } },
        { offset: 4096, rowBytes: 256, region: { layer: 1, width: 37, height: 6 } },
        { offset: 6144, rowBytes: 256, region: { layer: 1, x: 7, y: 5, width: 9, height: 1 } },
        { offset: 6400, rowBytes: 20, region: { level: 1, layer: 1, x: 3, y: 2, width: 3, height: 1 } },
      ])
      l.copyImageToBuffer(d32, rb, [{ offset: 8192, rowBytes: 4608, region: { x: 5, y: 1, width: 1090, height: 2 } }])
      l.copyImageToBuffer(d16, dst, [
        { offset: 0, rowBytes: 256, region: { x: 1, y: 2, width: 33, height: 3 } },
        { offset: 1024, rowBytes: 256, region: { level: 1, layer: 1, x: 3, y: 1, width: 9, height: 2 } },
        { offset: 2048, rowBytes: 256, region: { layer: 1, width: 37, height: 6 } },
        { offset: 4000, rowBytes: 16, region: { x: 5, y: 4, width: 7, height: 1 } },
      ])
      l.copyImageToBuffer(d32, dst, [{ offset: 8192, rowBytes: 4608, region: { x: 3, width: 1093, height: 3 } }])
    },
    (l) => l.copyBuffer(dst, rb, [{ from: 0, to: 32768, size: 32768 }]),
  )
  const plans = lists.map((c) => planList(c, rig.env))
  assert.equal(rig.dump(plans[0]), lines(
    '0 readback 0',
    '1 readback 1',
    '2 readback 2',
    '3 copy-tb d16 -> dst depth-only @2048 row 256 L0/1 0,0 37x6',
    '4 copy-tb-via d16 -> dst rg8 scratch 64x4',
    '  level L0/0 37x6 stride 256 x1354: @0 row 256 L0/0 1,2 33x3, @4000 row - L0/0 5,4 7x1',
    '  level L1/1 18x3 stride 256 x548: @1024 row 256 L1/1 3,1 9x2',
    '5 copy-tb-via d32 -> dst rgba8 scratch 1024x4',
    '  level L0/0 1100x3 stride 4608 x13616: @8192 row 4608 L0/0 3,0 1024x3, @12288 row 4608 L0/0 1027,0 69x3',
    'merge 0 image d16 -> rb depth-only @0 row 256 L0/0 3,1 5x4 copies L0/0 0,0 37x6 of [0]',
    'merge 1 image d16 -> rb depth-only @2048 row 256 L1/1 1,0 17x3, @4096 row 256 L0/1 0,0 37x6, @6144 row 256 L0/1 7,5 9x1, @6400 row 20 L1/1 3,2 3x1 copies L1/1 0,0 18x3, L0/1 0,0 37x6 of [0,1,1,0]',
    'merge 2 image d32 -> rb depth-only @8192 row 4608 L0/0 5,1 1090x2 copies L0/0 0,0 1100x3 of [0]',
    'touch d16@0 d32@2 dst@3',
    'variants ',
  ))
  const work = planSubmit(plans)
  assert.equal(dumpSubmit(work, rig.name), lines(
    'list 0',
    'list 1',
    'slot page 0 from 256 bytes 256',
    'work page 0 size 65536 used 0',
    'staging 0 size 65536',
    // One staging region per level and layer copied, whole: a merge picks its regions' rows out.
    'merge 0 list 0 image s0+0/256',
    'merge 1 list 0 image s0+1536/256 s0+2304/256',
    'merge 2 list 0 image s0+3840/4608',
    'merge 3 list 1 buffer s0+17664/32768',
    'scratch w0+0 x13616',
  ), 'one scratch region, of the largest level a partial copy reads')

  // The steps each op documents, encoded on the strict fake, its depth images holding the reference renderer's bytes.
  const gpu = createFakeGpu()
  const d = gpu.device
  const textures = new Map<Handle, GPUTexture>()
  for (const image of [d16, d32]) {
    const f = rig.env.image(rig.handle(image))
    textures.set(rig.handle(image), d.createTexture({ size: [f.width, f.height, f.layers], mipLevelCount: f.levels, format: FORMAT_MAP[f.format] as GPUTextureFormat, usage: imageUsage(['depth', 'copy-src']) }))
  }
  const tex = (h: Handle): GPUTexture => textures.get(h) ?? assert.fail('an image the copies do not name')
  for (const s of levels) gpu.textureBytes(tex(rig.handle(s.image)), s.level, s.layer).set(s.bytes)
  const buffers = new Map<Handle, GPUBuffer>([[rig.handle(dst), d.createBuffer({ size: 32768, usage: bufferUsage(['copy-src', 'copy-dst']) })]])
  const buf = (h: Handle): GPUBuffer => buffers.get(h) ?? assert.fail('a buffer the copies do not name')
  const workPages = work.workPages.map((p) => d.createBuffer({ size: p.size, usage: WORK_PAGE_USAGE }))
  const staging = work.staging.map((size) => d.createBuffer({ size, usage: STAGING_USAGE }))
  const e = d.createCommandEncoder()
  for (const l of work.lists) {
    for (const op of l.plan.ops) {
      switch (op.o) {
        case 'copy-tb':
          for (const r of op.regions) e.copyTextureToBuffer({ texture: tex(op.src), mipLevel: r.level, origin: [r.x, r.y, r.layer], aspect: op.depth ? 'depth-only' : 'all' }, { buffer: buf(op.dst), offset: r.offset, bytesPerRow: r.bytesPerRow }, [r.width, r.height, 1])
          break
        case 'copy-tb-via': {
          const scratch = work.scratch ?? assert.fail('a partial depth copy with no scratch')
          const page = workPages[scratch.page]
          const hop = d.createTexture({ size: [op.scratch.width, op.scratch.height, 1], format: FORMAT_MAP[op.hop] as GPUTextureFormat, usage: SCRATCH_IMAGE_USAGE })
          const texel = FORMATS[op.hop].bytes
          for (const v of op.levels) {
            assert.ok(v.size <= scratch.size, 'the scratch holds the level')
            e.copyTextureToBuffer({ texture: tex(op.src), mipLevel: v.level, origin: [0, 0, v.layer], aspect: 'depth-only' }, { buffer: page, offset: scratch.offset, bytesPerRow: v.height > 1 ? v.stride : undefined }, [v.width, v.height, 1])
            for (const t of v.tiles) {
              e.copyBufferToTexture({ buffer: page, offset: scratch.offset + t.y * v.stride + t.x * texel, bytesPerRow: t.height > 1 ? v.stride : undefined }, { texture: hop }, [t.width, t.height, 1])
              e.copyTextureToBuffer({ texture: hop }, { buffer: buf(op.dst), offset: t.offset, bytesPerRow: t.bytesPerRow }, [t.width, t.height, 1])
            }
          }
          break
        }
        case 'readback': {
          const m = work.merges[l.merges[op.merge]]
          const u = m.use
          if (u.m === 'image') {
            u.copies.forEach((c, k) => e.copyTextureToBuffer({ texture: tex(u.src), mipLevel: c.level, origin: [c.x, c.y, c.layer], aspect: u.depth ? 'depth-only' : 'all' }, { buffer: staging[m.staging[k].buffer], offset: m.staging[k].offset, bytesPerRow: c.height > 1 ? m.staging[k].stride : undefined }, [c.width, c.height, 1]))
          } else if (u.m === 'buffer') {
            u.regions.forEach((r, k) => e.copyBufferToBuffer(buf(u.src), r.from, staging[m.staging[k].buffer], m.staging[k].offset, r.size))
          } else assert.fail(`a ${u.m} merge`)
          break
        }
        default: assert.fail(`an op these copies do not plan: ${op.o}`)
      }
    }
  }
  d.queue.submit([e.finish()])
  assert.deepEqual(gpu.errors, [], 'WebGPU accepts every step')
  assert.equal(gpu.executed.filter((x) => x.op === 'copyBufferToTexture').length, 5, 'five tiles went through the scratch image')
  const readback = new Uint8Array(65536)
  applyMerges(work, staging.map((b) => gpu.bufferBytes(b)), (h) => (h === rig.handle(rb) ? readback : assert.fail('a buffer the merges do not write')))
  const memory = rb.memory as NonNullable<Buffer['memory']>
  memory.invalidate()
  const reference = rig.host(rb)
  assert.deepEqual(readback.subarray(0, 32768), reference.subarray(0, 32768), 'the readbacks')
  assert.deepEqual(gpu.bufferBytes(buf(rig.handle(dst))), reference.subarray(32768), 'the copies into device memory')
})

// ---------------------------------------------------------------------------------------------------
// Properties

test('property: the hidden vertex limits say exactly which elements the reference renderer reads, and which direct draws the core accepts', () => {
  const rnd = xorshift(0x5eed)
  const int = (n: number): number => Math.floor(rnd() * n)
  const formats = ['f32', 'f32x2', 'f32x3', 'f32x4'] as const
  const bytes = { f32: 4, f32x2: 8, f32x3: 12, f32x4: 16 }
  let cases = 0
  let refused = 0
  for (let round = 0; round < 12; round++) {
    const rig = new Rig()
    const rt = attachment(rig, 'rt')
    const ib = rig.buffer('ib', 64, ['index'])
    for (let c = 0; c < 10; c++) {
      // Up to three buffers of one or two attributes each, slots 0 to 5, at either rate, strides 0 to 48.
      let slot = 0
      const layouts: { stride: number, rate: 'vertex' | 'instance', attributes: { slot: number, format: keyof typeof bytes, offset: number }[] }[] = []
      const nb = 1 + int(3)
      for (let b = 0; b < nb; b++) {
        const stride = [0, 4, 8, 16, 20, 32, 48][int(7)]
        const room = stride === 0 ? 64 : stride
        const attributes = []
        for (let a = 0; a < 1 + int(2); a++) {
          const fits = formats.filter((f) => bytes[f] <= room)
          if (fits.length === 0) break
          const format = fits[int(fits.length)]
          const offset = 4 * int((room - bytes[format]) / 4 + 1)
          attributes.push({ slot: slot++, format, offset })
        }
        if (attributes.length === 0) attributes.push({ slot: slot++, format: 'f32' as const, offset: 0 })
        layouts.push({ stride, rate: rnd() < 0.3 ? 'instance' : 'vertex', attributes })
      }
      const vertexOnly = layouts.flatMap((l) => (l.rate === 'vertex' ? l.attributes : []))
      // The vertex lens reads every attribute, so each slot is one the hidden block describes.
      const vlens = lens('vertex')
      let pos = vlens.lit('f32x4', 0, 0, 0, 1)
      for (const l of layouts) {
        for (const a of l.attributes) {
          const v = vlens.input(a.slot, a.format)
          const parts = a.format === 'f32' ? [v, v, v, v] : a.format === 'f32x2' ? [v, v] : a.format === 'f32x3' ? [v, 0] : [v]
          pos = vlens.add(pos, parts.length === 1 ? v : vlens.make('f32x4', ...parts))
        }
      }
      vlens.position(pos)
      const p = rig.pipeline({ label: 'p', layout: rig.device.createPipelineLayout({ sets: [] }), vertex: vlens.finish(), buffers: layouts, fragment: colorLens() })
      // Vertex-rate buffers of 4 to 160 bytes bound anywhere in them; instance-rate ones always hold the one instance drawn.
      const bound = layouts.map((l) => {
        if (l.rate === 'instance') return { buffer: rig.buffer('vb', 256, ['vertex']), offset: 4 * int(17) }
        const size = 4 * (1 + int(40))
        return { buffer: rig.buffer('vb', size, ['vertex']), offset: 4 * int(size / 4 + 1) }
      })
      const tries: { first: number; count: number; ok: boolean }[] = []
      const lists = rig.run((l) => {
        l.beginPass({ colors: [{ view: rt.view, load: 'keep', store: 'keep' }] })
        l.bindPipeline(p)
        l.bindVertices(0, bound)
        l.bindIndices(ib, 0, 'u16')
        l.drawIndexed(1, 1, 0, int(9) - 4)
        for (let t = 0; t < 12; t++) {
          const first = int(12)
          const count = int(12)
          let ok = true
          try {
            l.draw(count, 0, first)
          } catch (e) {
            if (!isFault(e)) throw e
            ok = false
          }
          tries.push({ first, count, ok })
        }
        l.endPass()
      })
      const plan = planList(lists[0], rig.env)
      const block = plan.hidden.find((h) => !h.owned)
      const view = block === undefined ? null : new DataView(block.bytes.buffer)
      const word = (at: number): number => (view === null ? 0 : view.getUint32(at, true))
      const lim = (s: number): number => word(WGSL_HIDDEN.lim + 4 * s)
      const none = word(WGSL_HIDDEN.none)
      const checked = word(WGSL_HIDDEN.checked)
      // Every vertex-rate slot the lens reads is checked; no other bit is set.
      assert.equal(checked, vertexOnly.reduce((m, a) => m | (1 << a.slot), 0))
      // The renderer's attribute rule, element by element: element e of an attribute (offset o, n bytes) in a buffer of
      // A bytes past its bind offset, stride S, is read when e * S + o + n <= A.
      layouts.forEach((l, b) => {
        if (l.rate !== 'vertex') return
        const A = (rig.env.buffer(rig.handle(bound[b].buffer)).size) - bound[b].offset
        for (const a of l.attributes) {
          for (const e of [0, 1, 2, 3, 5, 8, 13, 40, lim(a.slot), lim(a.slot) + 1]) {
            if (e > 0xfffffff) continue
            const reads = e * l.stride + a.offset + bytes[a.format] <= A
            const says = (none & (1 << a.slot)) === 0 && (lim(a.slot) === 0xffffffff || e <= lim(a.slot))
            assert.equal(says, reads, `slot ${a.slot} element ${e}: stride ${l.stride}, offset ${a.offset}, ${a.format}, ${A} bytes`)
          }
        }
      })
      // The core's reach rule on a direct draw of the vertex range [first, first + count): accepted exactly when every
      // vertex-rate slot holds its last element.
      for (const t of tries) {
        const says = t.count === 0 || vertexOnly.every((a) => (none & (1 << a.slot)) === 0 && (lim(a.slot) === 0xffffffff || t.first + t.count - 1 <= lim(a.slot)))
        assert.equal(says, t.ok, `draw ${t.count} from ${t.first}`)
        if (!t.ok) refused++
        cases++
      }
    }
  }
  assert.ok(cases > 1000 && refused > 100 && refused < cases - 100, `${cases} draws, ${refused} refused`)
})

test('property: each pre-quantised clear value encodes to exactly the bytes the reference renderer clears to', () => {
  const rnd = xorshift(0xc1ea)
  const specials = [0, 1, -1, 0.5, 1 / 255, 0.5 / 255, 254.5 / 255, 2, 1e9, -1e9, 65504, 65520, 1e-8, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, 0.1, 0.30000001]
  const pick = (): number => (rnd() < 0.4 ? specials[Math.floor(rnd() * specials.length)] : (rnd() - 0.25) * (rnd() < 0.5 ? 2 : 70000))
  let n = 0
  for (const format of FORMAT_NAMES) {
    const texel = FORMATS[format].bytes
    for (let i = 0; i < 300; i++) {
      const clear = [pick(), pick(), pick(), pick()] as const
      const want = new Uint8Array(texel)
      encodeTexel(format, FORMATS[format].depth ? [clear[0], 0, 0, 0] : clear, want, 0)
      const got = new Uint8Array(texel)
      if (FORMATS[format].depth) encodeTexel(format, [quantiseDepth(format, clear[0]), 0, 0, 0], got, 0)
      else encodeTexel(format, quantiseColor(format, clear), got, 0)
      assert.deepEqual(got, want, `${format} ${clear.join(' ')}`)
      n++
    }
  }
  assert.equal(n, 300 * FORMAT_NAMES.length)
  // Through the planner and the renderer itself: the pass's clear value encodes to the bytes the renderer left.
  const rig = new Rig()
  for (const format of ['rgba8', 'rgba8-srgb', 'bgra8', 'r16f', 'rg32f', 'r32u', 'r32i'] as const) {
    const t = attachment(rig, format, 2, 2, format)
    const clear = [0.3, -7.25, 300.5, 0.7] as const
    const rb = rig.buffer(`${format}-rb`, 256, ['copy-dst'], KIND.readback)
    const lists = rig.run((l) => {
      l.beginPass({ colors: [{ view: t.view, load: 'clear', store: 'keep', clear }] })
      l.endPass()
      l.copyImageToBuffer(t.image, rb, [{ offset: 0, rowBytes: 0 + FORMATS[format].bytes, region: { width: 1, height: 1 } }])
    })
    const plan = planList(lists[0], rig.env)
    const op = plan.ops[0]
    assert.ok(op.o === 'render')
    const c = op.pass.colors[0]
    assert.ok(c !== null)
    const got = new Uint8Array(FORMATS[format].bytes)
    encodeTexel(format, c.clearValue, got, 0)
    ;(rb.memory as NonNullable<Buffer['memory']>).invalidate()
    assert.deepEqual(got, rig.host(rb).subarray(0, FORMATS[format].bytes), format)
  }
})

test('vertexLimits and drawRecord: a buffer with no room for an attribute marks it none; stride 0 is unlimited once the attribute fits', () => {
  const buffers = [
    { stride: 16, rate: 'vertex' as const, attributes: [{ slot: 0, format: 'f32x4' as const, offset: 0 }, { slot: 3, format: 'f32' as const, offset: 12 }] },
    { stride: 0, rate: 'vertex' as const, attributes: [{ slot: 1, format: 'f32x2' as const, offset: 8 }] },
    { stride: 8, rate: 'instance' as const, attributes: [{ slot: 2, format: 'f32x2' as const, offset: 0 }] },
  ]
  const lim = vertexLimits({ buffers, room: [40, 16, 4], indices: null }, [0, 1, 2, 3])
  assert.deepEqual(lim.lim.slice(0, 4), [1, 0xffffffff, 0, 1])
  assert.equal(lim.none, 0)
  assert.equal(lim.checked, 0b1011)
  const tight = vertexLimits({ buffers, room: [12, 12, 4], indices: null }, [0, 1, 3])
  assert.equal(tight.none, 0b1011, 'slots 0, 1 and 3 all end at byte 16, past the 12 bytes bound')
  assert.deepEqual(drawRecord({ buffers, room: [40, 16, 4], indices: { room: 10, type: 'u16' } }, true, 3), [3, FLAG.indexed | FLAG.vLimited | FLAG.iNone, 1, 0, 5, 0, 0, 0])
  assert.deepEqual(drawRecord({ buffers, room: [40, 15, 24], indices: null }, false, 0), [0, FLAG.vLimited | FLAG.vNone | FLAG.iLimited, 1, 2, 0, 0, 0, 0])
})
