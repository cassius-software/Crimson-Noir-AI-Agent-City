// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It holds the scenes of the browser check (design section 14.3): small pieces of work that
 * exercise the pinned rules of Nightglass, each run once on the reference renderer in Node and once on the WebGPU back
 * end in a page, so the two can be compared picture by picture and word by word (nightglassCompare.ts). A scene drives
 * the device through the folder's public interface (index.ts) alone; the one other file of the folder the scenes take
 * from is fuzz.ts, whose integer programs `fuzz-int` runs. A scene opens a device on the instance it is handed,
 * records and submits, waits for its fences (the core's onSignal wrapped in a promise, here, outside the folder),
 * takes its readback memory with invalidate, and hands back pictures (with their format and size) and words (with a
 * class for each word). The same code therefore runs on softBackend() and on webgpuBackend(). The file also holds the
 * corpus of section 14.3: every Lens module the check lowers to WGSL and hands the browser's compiler, with the
 * options it is lowered with.
 * What breaks if it is removed? The browser check would have nothing to run, and nothing would show that the GPU back
 * end draws what the reference renderer draws; the corpus would not be compiled by a real WGSL compiler.
 *
 * Rules (pinned by nightglassScenes.test.ts):
 * - A scene imports nothing but the folder's index.ts and fuzz.ts (the integer programs of `fuzz-int`, which the
 *   differential of lowered.test.ts holds too), nightglassCompare.ts and the two files of this folder whose modules
 *   the corpus lists (the kernels, and the back end's choice of the live location); everything it imports is a
 *   relative `.ts` path inside the Nightglass folder or this one, so the page can load it with types stripped.
 * - A scene asks nothing the WebGPU back end refuses: no two storage bindings of one resource that overlap with one of
 *   them writable in one draw or dispatch (it runs indirect draws and dispatches, and copies within one buffer or
 *   within one level of one layer of an image).
 * - A grid scene keeps every edge at least 1/8 pixel from every pixel centre (`grid` lists its shapes, in framebuffer
 *   pixels, and the test measures them), so coverage is the same under any rasteriser that meets the rules, and its
 *   pictures are compared exactly. A shape is a list of triangles drawn in one draw with the same values (a rectangle
 *   is two); an edge two of its triangles share is not an edge of the picture: WebGPU's rasterisation, like every API
 *   under it, covers a centre on an edge shared by two triangles with the same endpoints exactly once, whatever the
 *   tie rule, and both sides give the pixel the same value. Edges between shapes count.
 * - Nothing here reads a clock, randomness or the host: the same scene gives the same bytes on every run.
 * - A part that needs an optional feature (unclipped depth) is drawn only on a device opened with it, into pictures
 *   of its own that `needs` names; every other picture is the same with or without the feature.
 */
import {
  BINARY, FORMATS, LENS_LIMITS, TERNARY, UNARY, VALUE_TYPES, arrayOf, block, isFault, isGrid, layoutBlock, lens, scalarOf, toWgsl, vectorOf, widthOf,
} from '../07_Execute_Actions/terminal/nightglass/index.ts'
import type {
  BinaryFn, BindingEntry, BindingLayout, BindingSet, BindingWrite, Block, Buffer, ColorOutput, CommandList, Compare, ComputePipeline, DepthState, Device,
  Feature, Format, Image, ImageInfo, ImageLayout, ImageRegion, Instance, Lens, LensBuilder, LensModule, Limits, MemoryKindName, PipelineLayout,
  Range, RenderPipeline, SamplerInfo, Scope, Stage, TernaryFn, Topology, UnaryFn, Val, ValueType, VertexBufferLayout, VertexFormat, View, ViewInfo, WgslOptions,
} from '../07_Execute_Actions/terminal/nightglass/index.ts'
import { f32Of, wordOf } from './nightglassCompare.ts'
import type { AccFn, ImageTolerance, PixelClass, SceneOutput, ScenePicture, SceneWords, WordClass } from './nightglassCompare.ts'
import { liveLocation } from './nightglassGpu.ts'
import { KERNEL_WGSL, checkDispatches, checkDraws } from './nightglassKernels.ts'
import { intProgram } from '../07_Execute_Actions/terminal/nightglass/fuzz.ts'

// ---------------------------------------------------------------------------------------------------
// What a scene is

/** A point in framebuffer pixels (x right, y down), and a triangle of three. */
export type Point = readonly [number, number]
export type Tri = readonly [Point, Point, Point]

export interface Scene {
  readonly name: string
  /** The pinned rules it exercises (by the words of design section 12.1) and the approximations (A-numbers, section 12.2). */
  readonly rules: readonly string[]
  /**
   * What the device is opened with: the limits, the features it must have, and the `optional` features it is opened
   * with only when the adapter offers them (the parts that need one are drawn only then: see `needs`).
   */
  readonly device: { readonly limits?: Partial<Limits>; readonly features?: readonly Feature[]; readonly optional?: readonly Feature[] }
  /** Records, submits and waits on the instance's first adapter; closes the device it opened. */
  run(instance: Instance): Promise<SceneOutput>
  /** How each of its pictures is compared. */
  tolerance(picture: ScenePicture): ImageTolerance
  /** A grid scene's shapes, as drawn, in framebuffer pixels of its pictures: each the triangles one draw gives the same values (empty for the others). */
  readonly grid: readonly (readonly Tri[])[]
  /**
   * The pictures a run makes only on a device opened with one of its `optional` features, by name, with that feature:
   * a device without it leaves them out. Where the adapter does not offer the feature, the check says so instead of
   * comparing them; where it offers it, the page opens the device with it and they are compared (nightglassCheck.ts
   * unopened).
   */
  readonly needs?: { readonly [picture: string]: Feature }
}

/** The tolerance of an exact picture: the stored bits, and no outliers. */
const EXACT: ImageTolerance = Object.freeze({ cls: Object.freeze({ c: 'exact' }), edge: 0 })
const tol = (cls: PixelClass, edge = 0): ImageTolerance => Object.freeze({ cls: Object.freeze(cls), edge })

// ---------------------------------------------------------------------------------------------------
// Barriers

const ALL: Scope = Object.freeze({ stages: Object.freeze(['all'] as const), access: Object.freeze(['any-read', 'any-write'] as const) })
const HOST_READ: Scope = Object.freeze({ stages: Object.freeze(['host'] as const), access: Object.freeze(['host-read'] as const) })
const COPY_WRITE: Scope = Object.freeze({ stages: Object.freeze(['copy'] as const), access: Object.freeze(['copy-write'] as const) })

/** Every earlier write made visible to every later access, and every earlier read ordered before later work. */
function full(l: CommandList): void {
  l.barrier({ memory: [{ before: ALL, after: ALL }] })
}

/** Moves (levels and layers of) an image from one layout to another, after everything before and before everything after. */
function move(l: CommandList, image: Image, from: ImageLayout, to: ImageLayout, levels?: Range, layers?: Range): void {
  l.barrier({ images: [{ image, from, to, before: ALL, after: ALL, ...(levels === undefined ? {} : { levels }), ...(layers === undefined ? {} : { layers }) }] })
}

// ---------------------------------------------------------------------------------------------------
// Pipelines as data, so the corpus can list every one the scenes create

export interface RenderSpec {
  readonly kind: 'render'
  readonly name: string
  readonly sets: readonly (readonly BindingEntry[])[]
  readonly constants?: { readonly size: number; readonly stages: readonly Stage[] }
  readonly vertex: LensModule
  readonly fragment: LensModule | null
  readonly buffers: readonly VertexBufferLayout[]
  readonly outputs: readonly (ColorOutput | null)[]
  readonly depth?: DepthState
  readonly topology?: Topology
  readonly cull?: 'none' | 'front' | 'back'
  readonly front?: 'ccw' | 'cw'
  readonly samples?: 1 | 4
}

export interface ComputeSpec {
  readonly kind: 'compute'
  readonly name: string
  readonly sets: readonly (readonly BindingEntry[])[]
  readonly constants?: { readonly size: number; readonly stages: readonly Stage[] }
  readonly module: LensModule
}

/** Every pipeline the scenes create, in the order the file makes them. */
const SPECS: (RenderSpec | ComputeSpec)[] = []

function renderSpec(s: Omit<RenderSpec, 'kind'>): RenderSpec {
  const spec: RenderSpec = Object.freeze({ kind: 'render', ...s })
  SPECS.push(spec)
  return spec
}

function computeSpec(s: Omit<ComputeSpec, 'kind'>): ComputeSpec {
  const spec: ComputeSpec = Object.freeze({ kind: 'compute', ...s })
  SPECS.push(spec)
  return spec
}

// ---------------------------------------------------------------------------------------------------
// The rig: one device, its memory, and the readback that becomes the scene's output

/** A copy into readback memory recorded by the rig, decoded once the work is done. */
type Grab =
  | { readonly kind: 'picture'; readonly name: string; readonly format: Format; readonly width: number; readonly height: number; readonly rowBytes: number; readonly buffer: Buffer }
  | { readonly kind: 'words'; readonly name: string; readonly buffer: Buffer; readonly size: number; readonly classes: readonly WordClass[] | ((words: Uint32Array) => readonly WordClass[]) }

const roundUp = (n: number, m: number): number => Math.ceil(n / m) * m

class Rig {
  readonly device: Device
  private readonly arena
  private readonly pool
  private readonly lenses = new Map<LensModule, Lens>()
  private readonly layouts = new Map<string, BindingLayout>()
  private readonly pipes = new Map<RenderSpec | ComputeSpec, { readonly pipeline: RenderPipeline | ComputePipeline; readonly layout: PipelineLayout; readonly sets: readonly BindingLayout[] }>()
  private readonly grabs: Grab[] = []
  private lists = 0

  constructor(instance: Instance, scene: { readonly name: string; readonly device: Scene['device'] }) {
    const adapter = instance.adapters()[0]
    const optional = (scene.device.optional ?? []).filter((f) => adapter.features.includes(f))
    const features = [...(scene.device.features ?? []), ...optional]
    this.device = instance.open(adapter, { label: scene.name, ...(features.length === 0 ? {} : { features }), ...(scene.device.limits === undefined ? {} : { limits: scene.device.limits }) })
    this.arena = this.device.createCommandArena({ label: scene.name })
    this.pool = this.device.createBindingPool({ sets: 256, label: scene.name })
  }

  private kind(name: MemoryKindName): number {
    const k = this.device.adapter.kinds.find((x) => x.name === name)
    if (k === undefined) throw new Error(`the adapter has no ${name} memory`)
    return k.index
  }

  /** A buffer in memory of its own (device memory unless named). */
  buffer(size: number, use: Buffer['use'], label: string, kind: MemoryKindName = 'device'): Buffer {
    const b = this.device.createBuffer({ size, use, label })
    const need = this.device.needs(b)
    const memory = this.device.allocate({ size: need.size, kind: this.kind(kind), label })
    this.device.bind(b, memory, 0)
    return b
  }

  /** An upload buffer holding bytes, written through map() and flushed. */
  upload(data: ArrayBufferView, label: string): Buffer {
    const bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
    const b = this.buffer(roundUp(Math.max(bytes.length, 4), 4), ['copy-src'], label, 'upload')
    const memory = b.memory
    if (memory === null) throw new Error('unbound')
    memory.map().set(bytes)
    memory.flush()
    return b
  }

  /** A readback buffer. */
  readback(size: number, label: string): Buffer {
    return this.buffer(roundUp(size, 4), ['copy-dst'], label, 'readback')
  }

  image(info: ImageInfo): Image {
    const img = this.device.createImage(info)
    const need = this.device.needs(img)
    const memory = this.device.allocate({ size: need.size, kind: this.kind('images'), label: info.label ?? 'image' })
    this.device.bind(img, memory, 0)
    return img
  }

  view(image: Image, info?: ViewInfo): View {
    return this.device.createView(image, info)
  }

  layout(entries: readonly BindingEntry[]): BindingLayout {
    const key = JSON.stringify(entries)
    let l = this.layouts.get(key)
    if (l === undefined) {
      l = this.device.createBindingLayout({ entries })
      this.layouts.set(key, l)
    }
    return l
  }

  set(layout: BindingLayout, writes: readonly BindingWrite[]): BindingSet {
    const s = this.pool.allocate(layout)
    if (writes.length > 0) s.write(writes)
    return s
  }

  lens(module: LensModule): Lens {
    let l = this.lenses.get(module)
    if (l === undefined) {
      l = this.device.createLens(module)
      this.lenses.set(module, l)
    }
    return l
  }

  /** The pipeline of a spec (made once), its layout and its binding layouts. */
  pipe(spec: RenderSpec | ComputeSpec): { readonly pipeline: RenderPipeline | ComputePipeline; readonly layout: PipelineLayout; readonly sets: readonly BindingLayout[] } {
    const known = this.pipes.get(spec)
    if (known !== undefined) return known
    const sets = spec.sets.map((e) => this.layout(e))
    const layout = this.device.createPipelineLayout({ sets, ...(spec.constants === undefined ? {} : { constants: spec.constants }), label: spec.name })
    const pipeline = spec.kind === 'compute'
      ? this.device.createComputePipeline({ layout, lens: this.lens(spec.module), label: spec.name })
      : this.device.createRenderPipeline({
          layout,
          label: spec.name,
          vertex: { lens: this.lens(spec.vertex), buffers: spec.buffers },
          ...(spec.fragment === null ? {} : { fragment: { lens: this.lens(spec.fragment), outputs: spec.outputs } }),
          ...(spec.topology === undefined ? {} : { topology: spec.topology }),
          ...(spec.cull === undefined ? {} : { cull: spec.cull }),
          ...(spec.front === undefined ? {} : { front: spec.front }),
          ...(spec.depth === undefined ? {} : { depth: spec.depth }),
          ...(spec.samples === undefined ? {} : { samples: spec.samples }),
        })
    const made = { pipeline, layout, sets }
    this.pipes.set(spec, made)
    return made
  }

  /** A command list, started, to be submitted once. */
  list(): CommandList {
    const l = this.arena.allocate(`list ${this.lists++}`)
    l.begin({ once: true })
    return l
  }

  /** Submits ended lists and waits for the fence (the core calls onSignal outside its calls). */
  submit(lists: readonly CommandList[]): Promise<void> {
    const fence = this.device.createFence()
    this.device.queue(0, 0).submit([{ lists }], fence)
    return new Promise((resolve) => fence.onSignal(resolve))
  }

  /** Copies a region of an image (in `copy-src`) into readback memory, to come back as a picture. */
  grabImage(l: CommandList, image: Image, region: ImageRegion, name: string): void {
    const f = FORMATS[image.format]
    const row = region.width * f.bytes
    const rowBytes = region.height > 1 ? roundUp(row, this.device.limits.copyRowAlign) : row
    const buffer = this.readback(rowBytes * (region.height - 1) + row, `${name} readback`)
    l.copyImageToBuffer(image, buffer, [{ offset: 0, rowBytes, region }])
    this.grabs.push({ kind: 'picture', name, format: image.format, width: region.width, height: region.height, rowBytes, buffer })
  }

  /**
   * Copies regions of an image (in `copy-src`) into one picture of width x height texels, each region landing at its
   * (x, y) in the picture; the picture's other texels read as the zeros fresh readback memory holds.
   */
  grabMosaic(l: CommandList, image: Image, width: number, height: number, parts: readonly { readonly region: ImageRegion; readonly x: number; readonly y: number }[], name: string): void {
    const f = FORMATS[image.format]
    const rowBytes = roundUp(width * f.bytes, this.device.limits.copyRowAlign)
    const buffer = this.readback(rowBytes * height, `${name} readback`)
    l.copyImageToBuffer(image, buffer, parts.map((p) => ({ offset: p.y * rowBytes + p.x * f.bytes, rowBytes, region: p.region })))
    this.grabs.push({ kind: 'picture', name, format: image.format, width, height, rowBytes, buffer })
  }

  /** A readback buffer the scene wrote itself, to come back whole as words. */
  grabReadback(buffer: Buffer, name: string, classes: readonly WordClass[]): void {
    this.grabs.push({ kind: 'words', name, buffer, size: buffer.size, classes })
  }

  /** Copies bytes of a buffer into readback memory, to come back as words with their classes. */
  grabWords(l: CommandList, src: Buffer, offset: number, size: number, name: string, classes: readonly WordClass[] | ((words: Uint32Array) => readonly WordClass[])): void {
    const buffer = this.readback(size, `${name} readback`)
    l.copyBuffer(src, buffer, [{ from: offset, to: 0, size }])
    this.grabs.push({ kind: 'words', name, buffer, size, classes })
  }

  /** Words the host already holds (read from mapped readback memory), with their classes. */
  private readonly held: SceneWords[] = []
  hold(name: string, words: Uint32Array, classes: readonly WordClass[]): void {
    this.held.push(Object.freeze({ name, words, classes: Object.freeze([...classes]) }))
  }

  /** Makes every grab's writes visible to the host. */
  hostBarrier(l: CommandList): void {
    l.barrier({ buffers: this.grabs.map((g) => ({ buffer: g.buffer, before: COPY_WRITE, after: HOST_READ })) })
  }

  /** Takes every grab's bytes (once the work that wrote them is done) and closes the device. */
  collect(): SceneOutput {
    const pictures: ScenePicture[] = []
    const words: SceneWords[] = [...this.held]
    for (const g of this.grabs) {
      const memory = g.buffer.memory
      if (memory === null) throw new Error('unbound')
      memory.invalidate()
      const host = memory.map()
      if (g.kind === 'picture') {
        const row = g.width * FORMATS[g.format].bytes
        const bytes = new Uint8Array(row * g.height)
        for (let y = 0; y < g.height; y++) bytes.set(host.subarray(y * g.rowBytes, y * g.rowBytes + row), y * row)
        pictures.push(Object.freeze({ name: g.name, format: g.format, width: g.width, height: g.height, bytes }))
      } else {
        const view = new DataView(host.buffer, host.byteOffset, host.byteLength)
        const w = new Uint32Array(g.size / 4)
        for (let i = 0; i < w.length; i++) w[i] = view.getUint32(i * 4, true)
        const classes = typeof g.classes === 'function' ? g.classes(w) : g.classes
        if (classes.length !== w.length) throw new Error(`${g.name}: ${classes.length} classes for ${w.length} words`)
        words.push(Object.freeze({ name: g.name, words: w, classes: Object.freeze([...classes]) }))
      }
    }
    return Object.freeze({ pictures: Object.freeze(pictures), words: Object.freeze(words) })
  }

  close(): void {
    try {
      this.device.destroy()
    } catch {
      // A device that cannot be destroyed (lost, or work still held) is left to the instance.
    }
  }
}

/** Runs a scene body on a rig and always closes the device. */
async function withRig(instance: Instance, scene: { readonly name: string; readonly device: Scene['device'] }, body: (rig: Rig) => Promise<void>): Promise<SceneOutput> {
  const rig = new Rig(instance, scene)
  try {
    await body(rig)
    return rig.collect()
  } finally {
    rig.close()
  }
}

// ---------------------------------------------------------------------------------------------------
// Bytes

const u32Bytes = (xs: readonly number[]): Uint8Array => new Uint8Array(new Uint32Array(xs.map((x) => x >>> 0)).buffer)
const exactClasses = (n: number): readonly WordClass[] => Array.from({ length: n }, () => EXACT_WORD)
const EXACT_WORD: WordClass = Object.freeze({ c: 'exact' })
const NAN_WORD: WordClass = Object.freeze({ c: 'nan' })

// ---------------------------------------------------------------------------------------------------
// Lenses shared by the drawing scenes

/** Clip space from framebuffer pixels (p.xy) of a w x h viewport, with p.z the depth and p.w the clip w. */
function toClip(b: LensBuilder, p: Val, w: number, h: number): Val {
  const cw = b.pick(p, 'w')
  const x = b.mul(b.sub(b.mul(b.pick(p, 'x'), 2 / w), 1), cw)
  const y = b.mul(b.sub(1, b.mul(b.pick(p, 'y'), 2 / h)), cw)
  return b.make('f32x4', x, y, b.mul(b.pick(p, 'z'), cw), cw)
}

/** Vertex: slot 0 f32x4 (pixel x, pixel y, depth, clip w), slot 1 f32x4 passed on flat at slot 0. */
function flatVertex(w: number, h: number): LensModule {
  const b = lens('vertex')
  const p = b.input(0, 'f32x4')
  const c = b.input(1, 'f32x4')
  b.out(b.output(0, 'f32x4', { flat: true }), c)
  b.position(toClip(b, p, w, h))
  return b.finish()
}

/** Fragment: the flat colour at slot 0 written to colour slot 0. */
function flatFragment(): LensModule {
  const b = lens('fragment')
  b.out(b.output(0, 'f32x4'), b.input(0, 'f32x4', { flat: true }))
  return b.finish()
}

/** Vertex: slot 0 f32x2 framebuffer pixels of a w x h viewport, position only. */
function plainVertex(w: number, h: number): LensModule {
  const b = lens('vertex')
  const p = b.input(0, 'f32x2')
  b.position(toClip(b, b.make('f32x4', p, 0, 1), w, h))
  return b.finish()
}

const FLAT_BUFFERS: readonly VertexBufferLayout[] = Object.freeze([
  Object.freeze({ stride: 32, attributes: Object.freeze([Object.freeze({ slot: 0, format: 'f32x4', offset: 0 } as const), Object.freeze({ slot: 1, format: 'f32x4', offset: 16 } as const)]) }),
])
const PLAIN_BUFFERS: readonly VertexBufferLayout[] = Object.freeze([
  Object.freeze({ stride: 8, attributes: Object.freeze([Object.freeze({ slot: 0, format: 'f32x2', offset: 0 } as const)]) }),
])

export type RGBA = readonly [number, number, number, number]

/** Vertices for flatVertex: x, y, depth, w, then the colour, per vertex. */
function flatVertices(tris: readonly { readonly tri: Tri; readonly colour: RGBA; readonly z?: readonly [number, number, number]; readonly w?: readonly [number, number, number] }[]): Float32Array {
  const out: number[] = []
  for (const t of tris) {
    t.tri.forEach((p, i) => out.push(p[0], p[1], t.z?.[i] ?? 0, t.w?.[i] ?? 1, ...t.colour))
  }
  return new Float32Array(out)
}

/** The two triangles of a rectangle from (x0, y0) to (x1, y1). */
function rect(x0: number, y0: number, x1: number, y1: number): readonly Tri[] {
  return [[[x0, y0], [x1, y0], [x0, y1]], [[x1, y0], [x1, y1], [x0, y1]]]
}

/**
 * The least distance from any pixel centre of a w x h image to any edge of the shapes: every edge of every triangle,
 * except one that two triangles of the same shape share (the same endpoints, in the opposite order).
 */
export function edgeClearance(shapes: readonly (readonly Tri[])[], w: number, h: number): number {
  let least = Infinity
  for (const shape of shapes) {
    const key = (a: Point, b: Point): string => `${a[0]},${a[1]} ${b[0]},${b[1]}`
    const edges = new Set(shape.flatMap((t) => [0, 1, 2].map((e) => key(t[e], t[(e + 1) % 3]))))
    for (const t of shape) {
      for (let e = 0; e < 3; e++) {
        if (edges.has(key(t[(e + 1) % 3], t[e]))) continue
        least = Math.min(least, edgeDistance(t[e], t[(e + 1) % 3], w, h))
      }
    }
  }
  return least
}

/** The least distance from any pixel centre of a w x h image to the segment from a to b. */
function edgeDistance(a: Point, b: Point, w: number, h: number): number {
  const [ax, ay] = a
  const [bx, by] = b
  const dx = bx - ax
  const dy = by - ay
  const len2 = dx * dx + dy * dy
  const x0 = Math.max(0, Math.floor(Math.min(ax, bx)) - 1)
  const x1 = Math.min(w - 1, Math.ceil(Math.max(ax, bx)) + 1)
  const y0 = Math.max(0, Math.floor(Math.min(ay, by)) - 1)
  const y1 = Math.min(h - 1, Math.ceil(Math.max(ay, by)) + 1)
  let least = Infinity
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const px = x + 0.5
      const py = y + 0.5
      const s = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2))
      least = Math.min(least, Math.hypot(px - (ax + s * dx), py - (ay + s * dy)))
    }
  }
  return least
}

// ---------------------------------------------------------------------------------------------------
// 1. clears

const CLEAR_FORMATS: readonly Format[] = ['r8', 'rg8', 'rgba8', 'rgba8-srgb', 'bgra8', 'bgra8-srgb', 'r16f', 'rg16f', 'rgba16f', 'r32f', 'rg32f', 'rgba32f', 'r32u', 'r32i']
/** Four clears per kind, one per layer: in range, past the range (unorm and integers), and values that need rounding. */
const UNORM_CLEARS: readonly RGBA[] = [[0.2, 0.5, 0.8, 1], [-1, 2, 0.123, 0.75], [0.0019, 0.998, 1e-7, 0.5], [0.25, 0.375, 0.625, 0.875]]
const HALF_CLEARS: readonly RGBA[] = [[0.1, -2.5, 65504, -0], [1e-5, 3.14159, -65519, 0.333], [6e-8, -1, 0.5, 2048.5], [1, 2, 3, 4]]
const FLOAT_CLEARS: readonly RGBA[] = [[0.1, -2.5, 3.4e38, -0], [Math.PI, -1e-30, 1 / 3, 16777217], [1e30, -1e30, 0.5, 2 ** -126], [1, 2, 3, 4]]
const UINT_CLEARS: readonly RGBA[] = [[0, 1, 2, 3], [-1, 5e9, 7.9, 4294967295], [2147483648, 3e9, 1.5, -7.9], [65535, 65536, 100000, 4294967296]]
const SINT_CLEARS: readonly RGBA[] = [[0, -1, 2, -3], [-2147483649, 3e9, -7.9, 7.9], [2147483647, -2147483648, 1.5, -1.5], [65535, -65536, 1e10, -1e10]]
const DEPTH_CLEARS: { readonly [f: string]: readonly number[] } = { depth16: [0, 0.25, 0.3, 1], depth32f: [0.1, 0.5, 1 / 3, 1] }

function clearsOf(format: Format): readonly RGBA[] {
  const f = FORMATS[format]
  if (f.kind === 'unorm') return UNORM_CLEARS
  if (f.kind === 'float') return f.channelBytes === 2 ? HALF_CLEARS : FLOAT_CLEARS
  return f.kind === 'uint' ? UINT_CLEARS : SINT_CLEARS
}

const clears: Scene = {
  name: 'clears',
  rules: ['clears are pre-quantised', 'every colour format and both depth formats', 'integer clears past their range', 'readback bytes after done', 'a partial depth copy', 'A6'],
  device: {},
  grid: [],
  tolerance: (p) => (FORMATS[p.format].srgb ? tol({ c: 'u8', k: 1 }) : FORMATS[p.format].kind === 'float' && FORMATS[p.format].channelBytes === 2 ? tol({ c: 'f16', k: 1 }) : EXACT),
  run: (instance) => withRig(instance, clears, async (rig) => {
    const l = rig.list()
    for (const format of [...CLEAR_FORMATS, 'depth16', 'depth32f'] as const) {
      const depth = FORMATS[format].kind === 'depth'
      const img = rig.image({ format, width: 64, height: 64, layers: 4, use: [depth ? 'depth' : 'color', 'copy-src'], label: format })
      const at = depth ? 'depth' : 'color'
      move(l, img, 'blank', at)
      for (let layer = 0; layer < 4; layer++) {
        const view = rig.view(img, { dims: '2d', layers: { base: layer, count: 1 } })
        if (depth) l.beginPass({ colors: [], depth: { view, load: 'clear', store: 'keep', clear: DEPTH_CLEARS[format][layer] } })
        else l.beginPass({ colors: [{ view, load: 'clear', store: 'keep', clear: clearsOf(format)[layer] }] })
        l.endPass()
      }
      move(l, img, at, 'copy-src')
      // Layer i's quadrant lands where it sits: x = 32 (i mod 2), y = 32 floor(i / 2).
      rig.grabMosaic(l, img, 64, 64, [0, 1, 2, 3].map((layer) => {
        const x = 32 * (layer % 2)
        const y = 32 * Math.floor(layer / 2)
        return { region: { layer, x, y, width: 32, height: 32 }, x, y }
      }), format)
    }
    rig.hostBarrier(l)
    l.end()
    await rig.submit([l])
  }),
}

// ---------------------------------------------------------------------------------------------------
// 2. memory

/** Words that differ from each other and from zero. */
const pattern = (n: number, seed: number): number[] => Array.from({ length: n }, (_, i) => (Math.imul(seed + 1, 0x01000193) + Math.imul(i + 1, 0x9e3779b1)) >>> 0)

/**
 * Copies, update and zero, flushes and invalidates, and done order. The copies include those within one buffer and
 * within one level of one layer of an image, which WebGPU has no command for: the GPU back end runs them through
 * scratch memory (nightglassEncode.ts), so they come back here as words and pictures beside the rest.
 */
const memory: Scene = {
  name: 'memory',
  rules: [
    'copies (within one buffer, and within one level and layer of an image, included), update and zero', 'a submission sees every flush made before it', 'host-visible memory is not coherent: stale bytes after a forgotten flush or invalidate',
    'readback bytes after done, in command order, with padding between rows untouched', 'done calls come in submission order', 'fresh memory starts at zero', 'A22',
  ],
  device: {},
  grid: [],
  tolerance: () => EXACT,
  run: (instance) => withRig(instance, memory, async (rig) => {
    // One submit: update and zero; an upload copy into a buffer touched earlier in the submit (staged) and one into a
    // buffer it has not touched (hoisted); device to readback; upload to readback.
    const up = rig.upload(u32Bytes(pattern(32, 1)), 'upload A')
    const d = rig.buffer(256, ['copy-src', 'copy-dst'], 'device D')
    const e = rig.buffer(128, ['copy-src', 'copy-dst'], 'device E')
    const l = rig.list()
    l.updateBuffer(d, 0, new Uint32Array(pattern(16, 2)))
    full(l)
    l.zeroBuffer(d, 16, 32)
    full(l)
    l.copyBuffer(up, d, [{ from: 4, to: 64, size: 64 }, { from: 100, to: 200, size: 12 }])
    l.copyBuffer(up, e, [{ from: 0, to: 0, size: 128 }])
    full(l)
    rig.grabWords(l, d, 0, 256, 'device buffer', exactClasses(64))
    rig.grabWords(l, e, 0, 128, 'hoisted copy', exactClasses(32))
    rig.grabWords(l, up, 8, 96, 'upload to readback', exactClasses(24))

    // Images: three levels filled from a buffer, a one-row copy with an unaligned row length, a copy from level 0 to
    // level 1 of the same image, copies into a second image, and a copy out with rows longer than the image's.
    const texels = (w: number, h: number, seed: number): number[] => {
      const out: number[] = []
      for (let y = 0; y < h; y++) for (let x = 0; x < 64; x++) out.push(x < w * 4 ? (seed * 37 + y * 11 + x * 5 + 1) & 255 : 0)
      return out
    }
    const ui = new Uint8Array(256 * 28)
    ui.set(texels(16, 16, 1), 0)
    for (let y = 0; y < 8; y++) ui.set(texels(8, 1, 2 + y), 4096 + y * 256)
    for (let y = 0; y < 4; y++) ui.set(texels(4, 1, 20 + y), 6144 + y * 256)
    const iUp = rig.upload(ui, 'I texels')
    const jUp = rig.upload(new Uint8Array(256 * 16).map((_, i) => (i * 7 + 3) & 255), 'J texels')
    const rowUp = rig.upload(new Uint8Array(32).map((_, i) => 200 + i), 'one row')
    const I = rig.image({ format: 'rgba8', width: 16, height: 16, levels: 3, use: ['copy-src', 'copy-dst'], label: 'I' })
    const J = rig.image({ format: 'rgba8', width: 16, height: 16, use: ['copy-src', 'copy-dst'], label: 'J' })
    move(l, I, 'blank', 'copy-dst')
    move(l, J, 'blank', 'copy-dst')
    l.copyBufferToImage(iUp, I, [
      { offset: 0, rowBytes: 256, region: { level: 0, width: 16, height: 16 } },
      { offset: 4096, rowBytes: 256, region: { level: 1, width: 8, height: 8 } },
      { offset: 6144, rowBytes: 256, region: { level: 2, width: 4, height: 4 } },
    ])
    l.copyBufferToImage(jUp, J, [{ offset: 0, rowBytes: 256, region: { width: 16, height: 16 } }])
    full(l)
    l.copyBufferToImage(rowUp, I, [{ offset: 8, rowBytes: 20, region: { x: 3, y: 7, width: 5, height: 1 } }])
    move(l, I, 'copy-dst', 'copy-src', { base: 0, count: 1 })
    l.copyImage(I, I, [{ from: { level: 0, x: 2, y: 4, width: 6, height: 3 }, to: { level: 1, x: 1, y: 2 } }])
    move(l, I, 'copy-dst', 'copy-src', { base: 1, count: 2 })
    l.copyImage(I, J, [{ from: { level: 2, width: 4, height: 4 }, to: { x: 10, y: 1 } }, { from: { level: 0, x: 5, y: 6, width: 7, height: 5 }, to: { x: 1, y: 9 } }])
    move(l, J, 'copy-dst', 'copy-src')
    const jBack = rig.readback(4096, 'J rows')
    l.copyBuffer(rig.upload(new Uint8Array(4096).fill(0xab), 'padding'), jBack, [{ from: 0, to: 0, size: 4096 }])
    full(l)
    l.copyImageToBuffer(J, jBack, [{ offset: 0, rowBytes: 256, region: { width: 16, height: 16 } }])
    rig.grabReadback(jBack, 'J with padding', exactClasses(1024))
    for (let level = 0; level < 3; level++) rig.grabImage(l, I, { level, width: 16 >> level, height: 16 >> level }, `I level ${level}`)

    // Copies within one buffer (regions that touch end to end, none reading bytes another writes), and within one
    // level and layer of an image in the general layout, beside one into the other layer.
    const g = rig.buffer(512, ['copy-src', 'copy-dst'], 'same buffer G')
    l.updateBuffer(g, 0, new Uint32Array(pattern(128, 6)))
    full(l)
    l.copyBuffer(g, g, [{ from: 0, to: 256, size: 64 }, { from: 320, to: 96, size: 48 }, { from: 144, to: 160, size: 16 }])
    full(l)
    rig.grabWords(l, g, 0, 512, 'same buffer', exactClasses(128))
    const kTexels = new Uint8Array(256 * 16 * 2 + 256 * 8 * 2).map((_, i) => (i * 11 + (i >> 8) * 7 + 5) & 255)
    const K = rig.image({ format: 'rgba8', width: 16, height: 16, levels: 2, layers: 2, use: ['copy-src', 'copy-dst'], label: 'K' })
    move(l, K, 'blank', 'copy-dst')
    l.copyBufferToImage(rig.upload(kTexels, 'K texels'), K, [
      { offset: 0, rowBytes: 256, region: { level: 0, layer: 0, width: 16, height: 16 } },
      { offset: 4096, rowBytes: 256, region: { level: 0, layer: 1, width: 16, height: 16 } },
      { offset: 8192, rowBytes: 256, region: { level: 1, layer: 0, width: 8, height: 8 } },
      { offset: 10240, rowBytes: 256, region: { level: 1, layer: 1, width: 8, height: 8 } },
    ])
    move(l, K, 'copy-dst', 'general')
    l.copyImage(K, K, [
      { from: { level: 0, layer: 0, x: 0, y: 0, width: 6, height: 5 }, to: { level: 0, layer: 0, x: 8, y: 9 } },
      { from: { level: 0, layer: 1, x: 3, y: 2, width: 4, height: 4 }, to: { level: 0, layer: 1, x: 10, y: 1 } },
      { from: { level: 1, layer: 0, x: 0, y: 0, width: 3, height: 2 }, to: { level: 1, layer: 0, x: 4, y: 5 } },
      { from: { level: 0, layer: 0, x: 0, y: 10, width: 4, height: 4 }, to: { level: 0, layer: 1, x: 0, y: 12 } },
    ])
    move(l, K, 'general', 'copy-src')
    for (let level = 0; level < 2; level++) for (let layer = 0; layer < 2; layer++) rig.grabImage(l, K, { level, layer, width: 16 >> level, height: 16 >> level }, `K level ${level} layer ${layer}`)
    rig.hostBarrier(l)
    l.end()
    await rig.submit([l])

    // Flushes: everything written and flushed, copied out; then everything written again, and only two unaligned
    // ranges flushed (the rest is a forgotten flush), copied out again.
    const fb = rig.buffer(64, ['copy-src'], 'flushed', 'upload')
    const fm = fb.memory
    if (fm === null) throw new Error('unbound')
    fm.map().set(u32Bytes(pattern(16, 3)))
    fm.flush()
    const f1 = rig.list()
    rig.grabWords(f1, fb, 0, 64, 'flush before', exactClasses(16))
    rig.hostBarrier(f1)
    f1.end()
    await rig.submit([f1])
    fm.map().set(u32Bytes(pattern(16, 4)))
    fm.flush(3, 5)
    fm.flush(21, 2)
    const f2 = rig.list()
    rig.grabWords(f2, fb, 0, 64, 'flush after', exactClasses(16))
    rig.hostBarrier(f2)
    f2.end()
    await rig.submit([f2])

    // An unaligned invalidate: only bytes 5 to 11 reach the host; the rest stay the zeros fresh memory holds.
    const ib = rig.readback(64, 'invalidated')
    const im = ib.memory
    if (im === null) throw new Error('unbound')
    const i1 = rig.list()
    i1.updateBuffer(ib, 0, new Uint32Array(pattern(16, 5)))
    i1.barrier({ buffers: [{ buffer: ib, before: COPY_WRITE, after: HOST_READ }] })
    i1.end()
    await rig.submit([i1])
    im.invalidate(5, 7)
    rig.hold('invalidate 5 to 11', new Uint32Array(im.map().slice(0, 64).buffer), exactClasses(16))

    // Three submits in flight writing the same readback bytes, each with its own fence: done comes in submission
    // order, and the bytes are the last submission's (read only once all three are done).
    const rq = rig.readback(16, 'in flight')
    const d3 = rig.buffer(16, ['copy-src', 'copy-dst'], 'third')
    const q1 = rig.list()
    q1.updateBuffer(rq, 0, new Uint32Array([1, 11, 111, 1111]))
    q1.end()
    const q2 = rig.list()
    q2.barrier({ buffers: [{ buffer: rq, before: COPY_WRITE, after: COPY_WRITE }] })
    q2.updateBuffer(rq, 0, new Uint32Array([2, 22, 222, 2222]))
    q2.end()
    const q3 = rig.list()
    q3.updateBuffer(d3, 0, new Uint32Array([3, 33, 333, 3333]))
    full(q3)
    q3.copyBuffer(d3, rq, [{ from: 0, to: 0, size: 16 }])
    q3.barrier({ buffers: [{ buffer: rq, before: COPY_WRITE, after: HOST_READ }] })
    q3.end()
    const order: number[] = []
    const waits = [q1, q2, q3].map((q, i) => {
      const fence = rig.device.createFence()
      rig.device.queue(0, 0).submit([{ lists: [q] }], fence)
      return new Promise<void>((resolve) => fence.onSignal(() => {
        order.push(i + 1)
        resolve()
      }))
    })
    await Promise.all(waits)
    const qm = rq.memory
    if (qm === null) throw new Error('unbound')
    qm.invalidate()
    rig.hold('done order, then the bytes', new Uint32Array([...order, ...new Uint32Array(qm.map().slice(0, 16).buffer)]), exactClasses(7))
  }),
}

// ---------------------------------------------------------------------------------------------------
// 3. quads

/** Colours whose unorm bytes sit at least 1/8 of a step from a rounding tie (exported for the tests). */
export const PALETTE: readonly RGBA[] = [
  [1, 0.125, 0.25, 1], [0.25, 0.875, 0.125, 1], [0.125, 0.375, 1, 1], [0.875, 0.75, 0.125, 1], [0.625, 0.125, 0.875, 1], [0.375, 1, 0.75, 1],
  [1, 0.625, 0.375, 1], [0.75, 0.25, 0.625, 1], [0, 0.625, 0.75, 1], [0.875, 0.875, 0.875, 1],
]

/** Shapes of one colour each (a rectangle is two triangles). */
const QUAD_SHAPES: readonly { readonly tris: readonly Tri[]; readonly colour: RGBA }[] = [
  { tris: rect(2, 2, 14, 12), colour: PALETTE[0] },
  { tris: rect(16, 2, 30, 8), colour: PALETTE[1] },
  { tris: rect(16, 8, 30, 12), colour: PALETTE[2] },
  // 45-degree edges through half-pixel x: centres sit 0.35 pixel away.
  { tris: [[[34.5, 2], [62.5, 2], [48.5, 16]]], colour: PALETTE[3] },
  // Integer vertices with edges along (2, 1), (1, -2), (2, 3), (2, -3), (1, 2), (3, 2) and the axes.
  { tris: [[[4, 20], [12, 24], [14, 20]]], colour: PALETTE[4] },
  { tris: [[[18, 30], [24, 39], [30, 30]]], colour: PALETTE[5] },
  { tris: [[[34, 22], [40, 34], [46, 22]]], colour: PALETTE[6] },
  { tris: [[[48, 30], [57, 36], [60, 30]]], colour: PALETTE[7] },
  { tris: [[[44, 40], [60, 48], [44, 48]]], colour: PALETTE[8] },
]
const QUAD_TRIS = QUAD_SHAPES.flatMap((s) => s.tris.map((tri) => ({ tri, colour: s.colour })))
/** Drawn indexed (u16): four corners, two triangles. */
const QUAD_INDEXED: readonly Point[] = [[4, 40], [20, 40], [4, 52], [20, 52]]
const QUAD_INDICES = [0, 2, 1, 1, 2, 3, 0, 0]
/** Drawn under a scissor that keeps only part of it. */
const QUAD_SCISSORED: readonly Tri[] = rect(20, 40, 42, 62)
const QUAD_SCISSOR = { x: 24, y: 44, width: 14, height: 10 }
/** Drawn through a viewport moved by (-8, +8): lands at (44, 54), (52, 58), (44, 58). */
const QUAD_SHIFTED: Tri = [[52, 46], [60, 50], [52, 50]]
const QUAD_VIEWPORT = { x: -8, y: 8, width: 64, height: 64 }

const QUADS_PIPE = renderSpec({ name: 'quads', sets: [], vertex: flatVertex(64, 64), fragment: flatFragment(), buffers: FLAT_BUFFERS, outputs: [{ format: 'rgba8' }] })

const quads: Scene = {
  name: 'quads',
  rules: ['coverage at pixel centres with the top-left rule', 'flat values come from the first vertex', 'the viewport', 'the scissor', 'u16 indices', 'A1 (grid)'],
  device: {},
  grid: [
    ...QUAD_SHAPES.map((s) => s.tris),
    [[QUAD_INDEXED[0], QUAD_INDEXED[2], QUAD_INDEXED[1]], [QUAD_INDEXED[1], QUAD_INDEXED[2], QUAD_INDEXED[3]]],
    QUAD_SCISSORED,
    [QUAD_SHIFTED.map(([x, y]) => [x + QUAD_VIEWPORT.x, y + QUAD_VIEWPORT.y] as const) as unknown as Tri],
  ],
  tolerance: () => EXACT,
  run: (instance) => withRig(instance, quads, async (rig) => {
    const shapes = [
      ...QUAD_TRIS,
      ...QUAD_SCISSORED.map((tri) => ({ tri, colour: PALETTE[9] })),
      { tri: QUAD_SHIFTED, colour: PALETTE[2] },
    ]
    const verts = flatVertices(shapes)
    const indexed = flatVertices([{ tri: [QUAD_INDEXED[0], QUAD_INDEXED[1], QUAD_INDEXED[2]], colour: PALETTE[7] }, { tri: [QUAD_INDEXED[3], QUAD_INDEXED[3], QUAD_INDEXED[3]], colour: PALETTE[7] }])
    const vb = rig.buffer(verts.byteLength + indexed.byteLength, ['vertex', 'copy-dst'], 'quads vertices')
    const ib = rig.buffer(16, ['index', 'copy-dst'], 'quads indices')
    const img = rig.image({ format: 'rgba8', width: 64, height: 64, use: ['color', 'copy-src'], label: 'quads' })
    const { pipeline } = rig.pipe(QUADS_PIPE)
    const l = rig.list()
    const all = new Float32Array(verts.length + indexed.length)
    all.set(verts)
    all.set(indexed, verts.length)
    l.updateBuffer(vb, 0, all)
    l.updateBuffer(ib, 0, new Uint16Array(QUAD_INDICES))
    full(l)
    move(l, img, 'blank', 'color')
    l.beginPass({ colors: [{ view: rig.view(img), load: 'clear', store: 'keep', clear: [0.125, 0, 0.25, 1] }] })
    l.bindPipeline(pipeline)
    l.bindVertices(0, [{ buffer: vb }])
    const n = QUAD_TRIS.length * 3
    l.draw(n)
    l.setScissor(QUAD_SCISSOR)
    l.draw(6, 1, n)
    l.setScissor({ x: 0, y: 0, width: 64, height: 64 })
    l.setViewport(QUAD_VIEWPORT)
    l.draw(3, 1, n + 6)
    l.setViewport({ x: 0, y: 0, width: 64, height: 64 })
    l.bindVertices(0, [{ buffer: vb, offset: verts.byteLength }])
    l.bindIndices(ib, 0, 'u16')
    l.drawIndexed(6)
    l.endPass()
    move(l, img, 'color', 'copy-src')
    rig.grabImage(l, img, { width: 64, height: 64 }, 'quads')
    rig.hostBarrier(l)
    l.end()
    await rig.submit([l])
  }),
}

// ---------------------------------------------------------------------------------------------------
// 4. facing

/** Fragment: whether the triangle faces the viewer, and the flat ids, into rgba8; frag-coord into rgba32f. */
function facingFragment(): LensModule {
  const b = lens('fragment')
  const c = b.input(0, 'f32x4', { flat: true })
  const facing = b.choose(b.builtin('front-facing'), 0.875, 0.25)
  b.out(b.output(0, 'f32x4'), b.make('f32x4', facing, b.pick(c, 'x'), b.pick(c, 'y'), 1))
  b.out(b.output(1, 'f32x4'), b.builtin('frag-coord'))
  return b.finish()
}

const FACING_VERTEX = flatVertex(64, 64)
const FACING_FRAGMENT = facingFragment()
const FACING_PIPES: readonly RenderSpec[] = (['ccw', 'cw'] as const).flatMap((front) => (['none', 'front', 'back'] as const).map((cull) => renderSpec({
  name: `facing cull ${cull} front ${front}`, sets: [], vertex: FACING_VERTEX, fragment: FACING_FRAGMENT, buffers: FLAT_BUFFERS, outputs: [{ format: 'rgba8' }, { format: 'rgba32f' }], cull, front,
})))
/** Cell c (16 x 16, four to a row) holds one triangle: cells 2p and 2p + 1 are pipeline p's, wound one way and the other. */
function facingTri(c: number): Tri {
  const ox = 16 * (c % 4)
  const oy = 16 * Math.floor(c / 4)
  const a: Point = [ox + 2, oy + 2]
  const b: Point = [ox + 14, oy + 8]
  const d: Point = [ox + 2, oy + 14]
  return c % 2 === 0 ? [a, b, d] : [a, d, b]
}
const FACING_TRIS = Array.from({ length: 12 }, (_, c) => facingTri(c))

const facing: Scene = {
  name: 'facing',
  rules: ['facing and culling, in framebuffer coordinates', 'front-facing', 'frag-coord', 'A1 (grid)', 'A2', 'A3'],
  device: {},
  grid: FACING_TRIS.map((t) => [t]),
  tolerance: (p) => (p.format === 'rgba32f' ? tol({ c: 'f32', rel: 2 ** -16, abs: 2 ** -20 }) : EXACT),
  run: (instance) => withRig(instance, facing, async (rig) => {
    const verts = flatVertices(FACING_TRIS.map((tri, c) => ({ tri, colour: [(2 * Math.floor(c / 2) + 1) / 16, (2 * c + 1) / 32, 0, 0] as RGBA, z: [0.25, 0.5, 0.75] as const, w: [1, 2, 0.5] as const })))
    const vb = rig.buffer(verts.byteLength, ['vertex', 'copy-dst'], 'facing vertices')
    const ids = rig.image({ format: 'rgba8', width: 64, height: 64, use: ['color', 'copy-src'], label: 'facing' })
    const coords = rig.image({ format: 'rgba32f', width: 64, height: 64, use: ['color', 'copy-src'], label: 'frag-coord' })
    const l = rig.list()
    l.updateBuffer(vb, 0, verts)
    full(l)
    move(l, ids, 'blank', 'color')
    move(l, coords, 'blank', 'color')
    l.beginPass({ colors: [{ view: rig.view(ids), load: 'clear', store: 'keep', clear: [0, 0, 0, 1] }, { view: rig.view(coords), load: 'clear', store: 'keep' }] })
    l.bindVertices(0, [{ buffer: vb }])
    FACING_PIPES.forEach((spec, p) => {
      l.bindPipeline(rig.pipe(spec).pipeline as RenderPipeline)
      l.draw(6, 1, 6 * p)
    })
    l.endPass()
    move(l, ids, 'color', 'copy-src')
    move(l, coords, 'color', 'copy-src')
    rig.grabImage(l, ids, { width: 64, height: 64 }, 'facing')
    rig.grabImage(l, coords, { width: 64, height: 64 }, 'frag-coord')
    rig.hostBarrier(l)
    l.end()
    await rig.submit([l])
  }),
}

// ---------------------------------------------------------------------------------------------------
// 5. triangles

/** Vertex: slot 0 f32x4 clip position, slot 1 f32x4 interpolated into slot 0. */
function smoothVertex(): LensModule {
  const b = lens('vertex')
  const p = b.input(0, 'f32x4')
  b.out(b.output(0, 'f32x4'), b.input(1, 'f32x4'))
  b.position(p)
  return b.finish()
}

function smoothFragment(): LensModule {
  const b = lens('fragment')
  const c = b.input(0, 'f32x4')
  b.out(b.output(0, 'f32x4'), c)
  b.out(b.output(1, 'f32x4'), c)
  return b.finish()
}

/** A fragment that writes one constant into an r8 attachment. */
function constFragment(v: number): LensModule {
  const b = lens('fragment')
  b.out(b.output(0, 'f32'), v)
  return b.finish()
}

const TRIANGLES_PIPE = renderSpec({ name: 'triangles', sets: [], vertex: smoothVertex(), fragment: smoothFragment(), buffers: FLAT_BUFFERS, outputs: [{ format: 'rgba8' }, { format: 'rgba32f' }] })
const ADD: ColorOutput['blend'] = Object.freeze({ color: Object.freeze({ src: 'one', dst: 'one' } as const), alpha: Object.freeze({ src: 'one', dst: 'one' } as const) })
const FAN_PIPE = renderSpec({ name: 'fan', sets: [], vertex: plainVertex(64, 64), fragment: constFragment(1 / 255), buffers: PLAIN_BUFFERS, outputs: [{ format: 'r8', blend: ADD }] })

/**
 * Pixel x, pixel y, depth, clip w, then the colour: three triangles in perspective, one cut by the near plane and one
 * by the right plane. Every vertex, and every point where an edge crosses x = 64, sits on a 1/16 pixel grid: that is
 * the coarsest sub-pixel precision a GPU may have (SwiftShader's), so the A2 bound measures the interpolators and not
 * the snapping of positions, which belongs to A1. Measured on SwiftShader: off the grid the f32 attributes differ by
 * up to 1e-3 inside the triangles; on it, by 2e-7.
 */
const PERSPECTIVE: readonly (readonly [number, number, number, number, RGBA])[] = [
  [3.3125, 4.6875, 0.5, 1, [1, 0, 0, 1]], [40.625, 9.125, 0.5, 3, [0, 1, 0, 0.5]], [8.1875, 38.875, 0.5, 0.625, [0, 0, 1, 0.25]],
  [36.1875, 40.375, 0.5, 1, [1, 1, 0, 1]], [62.6875, 44.125, 0.5, 2, [0, 1, 1, 1]], [44.3125, 61.625, -0.5, 1.5, [1, 0, 1, 0]],
  [48.25, 4.3125, 0.5, 1, [0.2, 0.4, 0.6, 0.8]], [76.25, 20.3125, 0.5, 1, [0.9, 0.1, 0.3, 0.5]], [48.25, 32.3125, 0.25, 2, [0.5, 0.5, 0.1, 1]],
]
/** A fan of twelve triangles around one centre: every pixel inside is covered exactly once. */
const FAN_CENTRE: Point = [37.3, 21.7]
const FAN_RING: readonly Point[] = [
  [51.3, 21.9], [49.6, 28.8], [44.5, 34.2], [37.1, 35.9], [30.0, 33.6], [25.1, 28.3], [23.4, 21.5], [25.3, 14.6], [30.2, 9.4], [37.6, 7.6], [44.8, 9.9], [49.7, 15.2],
]

const triangles: Scene = {
  name: 'triangles',
  rules: ['perspective-correct interpolation', 'clipping against the near and side planes', 'the watertight fan', 'A1', 'A2'],
  device: {},
  grid: [],
  tolerance: (p) => (p.format === 'rgba32f' ? tol({ c: 'f32', rel: 2 ** -16, abs: 2 ** -20 }, 0.01) : p.name === 'fan' ? tol({ c: 'u8', k: 0 }, 0.01) : tol({ c: 'u8', k: 1 }, 0.01)),
  run: (instance) => withRig(instance, triangles, async (rig) => {
    const v: number[] = []
    for (const [px, py, z, w, c] of PERSPECTIVE) v.push((px / 32 - 1) * w, (1 - py / 32) * w, z * w, w, ...c)
    const verts = new Float32Array(v)
    const fan: number[] = []
    FAN_RING.forEach((p, i) => fan.push(...FAN_CENTRE, ...p, ...FAN_RING[(i + 1) % FAN_RING.length]))
    const fanVerts = new Float32Array(fan)
    const vb = rig.buffer(verts.byteLength, ['vertex', 'copy-dst'], 'perspective')
    const fb = rig.buffer(fanVerts.byteLength, ['vertex', 'copy-dst'], 'fan')
    const colour = rig.image({ format: 'rgba8', width: 64, height: 64, use: ['color', 'copy-src'], label: 'colour' })
    const attrs = rig.image({ format: 'rgba32f', width: 64, height: 64, use: ['color', 'copy-src'], label: 'attributes' })
    const count = rig.image({ format: 'r8', width: 64, height: 64, use: ['color', 'copy-src'], label: 'fan' })
    const l = rig.list()
    l.updateBuffer(vb, 0, verts)
    l.updateBuffer(fb, 0, fanVerts)
    full(l)
    for (const img of [colour, attrs, count]) move(l, img, 'blank', 'color')
    l.beginPass({ colors: [{ view: rig.view(colour), load: 'clear', store: 'keep' }, { view: rig.view(attrs), load: 'clear', store: 'keep' }] })
    l.bindPipeline(rig.pipe(TRIANGLES_PIPE).pipeline)
    l.bindVertices(0, [{ buffer: vb }])
    l.draw(PERSPECTIVE.length)
    l.endPass()
    l.beginPass({ colors: [{ view: rig.view(count), load: 'clear', store: 'keep' }] })
    l.bindPipeline(rig.pipe(FAN_PIPE).pipeline)
    l.bindVertices(0, [{ buffer: fb }])
    l.draw(FAN_RING.length * 3)
    l.endPass()
    for (const img of [colour, attrs, count]) move(l, img, 'color', 'copy-src')
    rig.grabImage(l, colour, { width: 64, height: 64 }, 'colour')
    rig.grabImage(l, attrs, { width: 64, height: 64 }, 'attributes')
    rig.grabImage(l, count, { width: 64, height: 64 }, 'fan')
    rig.hostBarrier(l)
    l.end()
    await rig.submit([l])
  }),
}

// ---------------------------------------------------------------------------------------------------
// 6. strips

/** Vertex: slot 0 f32x2 framebuffer pixels of a 64 x 64 viewport, slot 1 (unorm8x4) passed on flat at slot 0. */
function stripVertex(): LensModule {
  const b = lens('vertex')
  const p = b.input(0, 'f32x2')
  b.out(b.output(0, 'f32x4', { flat: true }), b.input(1, 'f32x4'))
  b.position(toClip(b, b.make('f32x4', p, 0, 1), 64, 64))
  return b.finish()
}

const STRIP_BUFFERS: readonly VertexBufferLayout[] = Object.freeze([
  Object.freeze({ stride: 12, attributes: Object.freeze([Object.freeze({ slot: 0, format: 'f32x2', offset: 0 } as const), Object.freeze({ slot: 1, format: 'unorm8x4', offset: 8 } as const)]) }),
])
const STRIPS_PIPE = renderSpec({ name: 'strips', sets: [], vertex: stripVertex(), fragment: flatFragment(), buffers: STRIP_BUFFERS, outputs: [{ format: 'rgba8' }], topology: 'triangle-strip', cull: 'back' })

/**
 * A piece of a band: `columns` columns 4 pixels apart from x0, each a vertex at the band's top and one at its bottom,
 * 8 pixels below. Element `first + 2c + s` is column c's vertex s: s = 0 is the top one when the piece faces the viewer
 * (its strip's first triangle goes top, bottom, next top), the bottom one when it faces away (the band is culled).
 * Every diagonal of a band runs along (1, 2) or (1, -2), so the band is grid-safe.
 */
interface StripPiece {
  readonly row: number
  readonly x0: number
  readonly columns: number
  readonly first: number
  readonly away?: boolean
}
const stripPoint = (p: StripPiece, local: number): Point => {
  const c = local >> 1
  const top = (local & 1) === (p.away === true ? 1 : 0)
  return [p.x0 + 4 * c, 1 + 9 * p.row + (top ? 0 : 8)]
}
/**
 * The unorm8x4 colour of element e: distinct for every element below 512. The attribute reads k/255 within 1 ULP
 * (A15), and the rgba8 attachment stores k again: k/255 times 255 lands within 2^-16 of k, far from a rounding tie.
 */
const stripColour = (e: number): readonly number[] => [8 + 31 * (e % 8), 8 + 31 * ((e >> 3) % 8), 8 + 31 * ((e >> 6) % 8), 254]
const R16 = 0xffff
const R32 = 0xffffffff
/** Elements of the pieces: those of the u16 piece whose index 0xFFFD plus base 2 is element 0xFFFF lie at 0xFFFB to 0x10000. */
const STRIP_PIECES: Readonly<Record<'plain' | 'away' | 'u16' | 'base' | 'high' | 'leading' | 'u32' | 'under' | 'odd', StripPiece>> = {
  plain: { row: 0, x0: 2, columns: 8, first: 0 },
  away: { row: 0, x0: 34, columns: 7, first: 16, away: true },
  u16: { row: 1, x0: 2, columns: 15, first: 30 },
  base: { row: 2, x0: 2, columns: 13, first: 60 },
  high: { row: 3, x0: 2, columns: 3, first: 0xfffb },
  leading: { row: 3, x0: 22, columns: 6, first: 86 },
  u32: { row: 4, x0: 2, columns: 14, first: 98 },
  under: { row: 5, x0: 2, columns: 14, first: 126 },
  odd: { row: 6, x0: 2, columns: 9, first: 155 },
}
/** A list of a piece's vertices (-1 for a restart) as elements moved by `shift`, restarts as `restart`. */
const stripList = (p: StripPiece, ls: readonly number[], restart: number, shift: number): number[] => ls.map((l) => (l < 0 ? restart : p.first + l + shift))
const cols = (from: number, to: number): number[] => Array.from({ length: 2 * (to - from + 1) }, (_, k) => 2 * from + k)
/**
 * The draws: a strip that is not indexed (and one facing away, all culled); u16 strips with restarts (pieces of 2 to 8
 * vertices: one of two, which makes no triangle, one of five, and two restarts in a row), one with a base vertex of 2
 * (a restart compares the index, before the base vertex), one whose index 0xFFFD plus base 2 is element 0xFFFF (no
 * restart), one opening with a restart; u32 strips with restarts (pieces of 3 to 12 vertices) and base vertices 10 and
 * -10; and a strip that is not indexed from an odd first vertex. After each restart the triangles are counted from 0
 * again. A piece that begins at an odd draw position shows they are not counted from the draw position; a piece that
 * follows one of an odd number of vertices, and so of an odd number of triangles (in a u16 and in a u32 strip), shows
 * the count does not run on across the restart. Either mistake turns the piece's triangles around, and they are culled.
 */
export const STRIP_DRAWS: readonly { readonly piece: StripPiece; readonly kind: 'draw' | 'u16' | 'u32'; readonly list: readonly number[]; readonly base: number }[] = [
  { piece: STRIP_PIECES.plain, kind: 'draw', list: cols(0, 7), base: 0 },
  { piece: STRIP_PIECES.away, kind: 'draw', list: cols(0, 6), base: 0 },
  { piece: STRIP_PIECES.u16, kind: 'u16', list: [...cols(0, 2), -1, ...cols(4, 6), -1, ...cols(8, 8), -1, ...cols(10, 11), 24, -1, -1, ...cols(13, 14)], base: 0 },
  { piece: STRIP_PIECES.base, kind: 'u16', list: [...cols(0, 3), -1, ...cols(5, 7), -1, ...cols(9, 12)], base: 2 },
  { piece: STRIP_PIECES.high, kind: 'u16', list: cols(0, 2), base: 2 },
  { piece: STRIP_PIECES.leading, kind: 'u16', list: [-1, ...cols(0, 2), -1, ...cols(4, 5)], base: 0 },
  { piece: STRIP_PIECES.u32, kind: 'u32', list: [...cols(0, 2), -1, ...cols(4, 7), -1, -1, ...cols(9, 9), 20, -1, ...cols(12, 13)], base: 10 },
  { piece: STRIP_PIECES.under, kind: 'u32', list: [...cols(0, 3), -1, ...cols(5, 6), -1, ...cols(8, 13)], base: -10 },
  { piece: STRIP_PIECES.odd, kind: 'draw', list: cols(0, 8), base: 0 },
]
/** An indexed draw's indices: its elements less its base vertex, and its restarts as the all-ones index of its type. */
const stripIndices = (d: (typeof STRIP_DRAWS)[number]): number[] => stripList(d.piece, d.list, d.kind === 'u32' ? R32 : R16, -d.base)
/** The triangles a draw gives facing the viewer, as a strip assembles them: counted from 0 again after each restart. */
function stripTris(d: (typeof STRIP_DRAWS)[number]): Tri[] {
  if (d.piece.away === true) return []
  const out: Tri[] = []
  let run: Point[] = []
  for (const l of d.list) {
    if (l < 0) {
      run = []
      continue
    }
    run.push(stripPoint(d.piece, l))
    const n = run.length
    if (n >= 3) out.push(n % 2 === 1 ? [run[n - 3], run[n - 2], run[n - 1]] : [run[n - 2], run[n - 3], run[n - 1]])
  }
  return out
}
/** The elements of every piece, piece after piece, with their positions. */
const STRIP_ELEMENTS: readonly (readonly [number, Point])[] = Object.values(STRIP_PIECES).flatMap((p) => Array.from({ length: 2 * p.columns }, (_, l) => [p.first + l, stripPoint(p, l)] as const))

const strips: Scene = {
  name: 'strips',
  rules: [
    'an indexed strip restarts at 0xFFFF (u16) or 0xFFFFFFFF (u32), compared before the base vertex', 'a strip begins again after a restart, its triangles counted from 0',
    'a strip that is not indexed, from an even and an odd first vertex', 'flat values come from the first vertex; for strips, vertex i of triangle i', 'facing and culling, in framebuffer coordinates', 'u16 and u32 indices', 'A1 (grid)',
  ],
  device: {},
  grid: STRIP_DRAWS.flatMap((d) => stripTris(d).map((t) => [t])),
  tolerance: () => EXACT,
  run: (instance) => withRig(instance, strips, async (rig) => {
    // Element 0x10000 is the last one read: 0x10001 elements of 12 bytes. Fresh memory starts at zero, so only the
    // elements the pieces use are copied in.
    const size = roundUp((STRIP_PIECES.high.first + 2 * STRIP_PIECES.high.columns) * 12, 4)
    const bytes = new Uint8Array(STRIP_ELEMENTS.length * 12)
    const view = new DataView(bytes.buffer)
    STRIP_ELEMENTS.forEach(([e, [x, y]], k) => {
      view.setFloat32(k * 12, x, true)
      view.setFloat32(k * 12 + 4, y, true)
      bytes.set(stripColour(e), k * 12 + 8)
    })
    const up = rig.upload(bytes, 'strip elements')
    let from = 0
    const regions = Object.values(STRIP_PIECES).map((p) => {
      const r = { from, to: p.first * 12, size: 2 * p.columns * 12 }
      from += r.size
      return r
    })
    const vb = rig.buffer(size, ['vertex', 'copy-dst'], 'strip vertices')
    const lists = STRIP_DRAWS.map(stripIndices)
    const u16 = STRIP_DRAWS.flatMap((d, i) => (d.kind === 'u16' ? lists[i] : []))
    const u32 = STRIP_DRAWS.flatMap((d, i) => (d.kind === 'u32' ? lists[i] : []))
    const ib16 = rig.buffer(roundUp(u16.length * 2, 4), ['index', 'copy-dst'], 'u16 indices')
    const ib32 = rig.buffer(u32.length * 4, ['index', 'copy-dst'], 'u32 indices')
    const img = rig.image({ format: 'rgba8', width: 64, height: 64, use: ['color', 'copy-src'], label: 'strips' })
    const l = rig.list()
    l.copyBuffer(up, vb, regions)
    l.updateBuffer(ib16, 0, new Uint16Array([...u16, ...(u16.length % 2 === 1 ? [0] : [])]))
    l.updateBuffer(ib32, 0, new Uint32Array(u32))
    full(l)
    move(l, img, 'blank', 'color')
    l.beginPass({ colors: [{ view: rig.view(img), load: 'clear', store: 'keep', clear: [0.125, 0.25, 0.375, 1] }] })
    l.bindPipeline(rig.pipe(STRIPS_PIPE).pipeline)
    l.bindVertices(0, [{ buffer: vb }])
    const at = { u16: 0, u32: 0 }
    STRIP_DRAWS.forEach((d, i) => {
      if (d.kind === 'draw') {
        l.draw(d.list.length, 1, d.piece.first + d.list[0])
        return
      }
      l.bindIndices(d.kind === 'u16' ? ib16 : ib32, 0, d.kind)
      l.drawIndexed(lists[i].length, 1, at[d.kind], d.base)
      at[d.kind] += lists[i].length
    })
    l.endPass()
    move(l, img, 'color', 'copy-src')
    rig.grabImage(l, img, { width: 64, height: 64 }, 'strips')
    rig.hostBarrier(l)
    l.end()
    await rig.submit([l])
  }),
}

// ---------------------------------------------------------------------------------------------------
// 7. vertex-reach

/**
 * Vertex: a probe's corner from the low two bits of the vertex index (0 top left, 1 top right, 2 bottom left, 3
 * bottom right) of the 8 x 4 box at (4, 2) in the 16 x 8 cell at the constants' origin, moved by slot 1 (instance
 * rate); slot 0 (f32x4), slot 2 (unorm8x4), slot 3 (u32, from the stride-0 buffer) and the vertex index passed on flat.
 */
function reachVertex(): LensModule {
  const b = lens('vertex')
  const k = b.constants({ origin: 'f32x2' })
  const colour = b.input(0, 'f32x4')
  const shift = b.input(1, 'f32x2')
  const unorm = b.input(2, 'f32x4')
  const same = b.input(3, 'u32')
  const vi = b.builtin('vertex-index')
  const corner = b.make('f32x2', b.cast(b.and(vi, 1), 'f32'), b.cast(b.shr(b.and(vi, 3), 1), 'f32'))
  const p = b.add(b.add(b.read(k, 'origin'), shift), b.add(b.mul(corner, b.make('f32x2', 8, 4)), b.make('f32x2', 4, 2)))
  b.out(b.output(0, 'f32x4', { flat: true }), colour)
  b.out(b.output(1, 'f32x4', { flat: true }), unorm)
  b.out(b.output(2, 'u32', { flat: true }), same)
  b.out(b.output(3, 'u32', { flat: true }), vi)
  b.position(toClip(b, b.make('f32x4', p, 0, 1), 64, 64))
  return b.finish()
}

/** Fragment: the four flat values to the four attachments. */
function reachFragment(): LensModule {
  const b = lens('fragment')
  b.out(b.output(0, 'f32x4'), b.input(0, 'f32x4', { flat: true }))
  b.out(b.output(1, 'f32x4'), b.input(1, 'f32x4', { flat: true }))
  b.out(b.output(2, 'u32'), b.input(2, 'u32', { flat: true }))
  b.out(b.output(3, 'u32'), b.input(3, 'u32', { flat: true }))
  return b.finish()
}

/**
 * Buffer 0: colour and unorm8x4 per vertex; 1: a shift per instance; 2: no attributes; 3: one u32 at stride 0. The
 * buffer with no attributes comes before one with attributes, and is bound with other words: a back end that dropped
 * its layout and numbered the buffers after it anew would read the stride-0 word from it.
 */
const REACH_BUFFERS: readonly VertexBufferLayout[] = Object.freeze([
  Object.freeze({ stride: 20, attributes: Object.freeze([Object.freeze({ slot: 0, format: 'f32x4', offset: 0 } as const), Object.freeze({ slot: 2, format: 'unorm8x4', offset: 16 } as const)]) }),
  Object.freeze({ stride: 8, rate: 'instance', attributes: Object.freeze([Object.freeze({ slot: 1, format: 'f32x2', offset: 0 } as const)]) }),
  Object.freeze({ stride: 16, attributes: Object.freeze([]) }),
  Object.freeze({ stride: 0, attributes: Object.freeze([Object.freeze({ slot: 3, format: 'u32', offset: 0 } as const)]) }),
])
const REACH_OUTPUTS = ['rgba8', 'rgba32f', 'r32u', 'r32u'] as const
const REACH_NAMES = ['colour', 'unorm8x4', 'stride 0', 'vertex index'] as const
const REACH_PIPE = renderSpec({
  name: 'vertex reach', sets: [], constants: { size: 8, stages: ['vertex'] }, vertex: reachVertex(), fragment: reachFragment(), buffers: REACH_BUFFERS, outputs: REACH_OUTPUTS.map((format) => ({ format })),
})

/** The colour and unorm8x4 bytes of element e of buffer 0 (unorm bytes kept within 1 to 254, see A15), and the stride-0 word. */
const reachColour = (e: number): RGBA => [PALETTE[e % 10][0], PALETTE[(e + 3) % 10][1], PALETTE[(e + 6) % 10][2], 1]
const reachUnorm = (e: number): number[] => [17 + 29 * e, 250 - 23 * e, 3 + 31 * e, 128 + e]
const REACH_SAME = 0xa1b2c3d4
/** The instance shifts: element k moves a probe k cells to the right. */
const REACH_SHIFTS = [0, 0, 16, 0, 32, 0, 48, 0]

/**
 * A probe: one draw of `count` vertices (a list of triangles) at a cell (column, row) of 16 x 8 pixels, not indexed
 * from `first`, or indexed through `indices` (u16 or u32) with a base vertex.
 */
interface Reach {
  readonly cell: readonly [number, number]
  readonly kind: 'draw' | 'u16' | 'u32'
  readonly count: number
  readonly first?: number
  readonly indices?: readonly number[]
  readonly base?: number
  readonly instances?: number
  readonly firstInstance?: number
}

/** The element each draw position of a probe reads: first vertex plus position, or index plus base vertex, not wrapped. */
const reachElements = (p: Reach): number[] => Array.from({ length: p.count }, (_, i) => (p.kind === 'draw' ? (p.first ?? 0) + i : (p.indices as readonly number[])[i] + (p.base ?? 0)))

/** The triangles a probe draws: the corner of each vertex is its element wrapped to u32, low two bits. */
function reachTris(p: Reach): Tri[] {
  const out: Tri[] = []
  const elements = reachElements(p)
  for (let k = 0; k < (p.instances ?? 1); k++) {
    const shift = REACH_SHIFTS[2 * ((p.firstInstance ?? 0) + k)]
    const at = (e: number): Point => {
      const c = ((e % 4) + 4) % 4
      return [16 * p.cell[0] + shift + 4 + 8 * (c & 1), 8 * p.cell[1] + 2 + 4 * (c >> 1)]
    }
    for (let t = 0; t + 2 < elements.length; t += 3) out.push([at(elements[t]), at(elements[t + 1]), at(elements[t + 2])])
  }
  return out
}

/**
 * Buffer 0 holds seven whole elements and the colour of an eighth (156 bytes), so element 7 reads its colour and a
 * zero unorm8x4. The probes: draws that are not indexed from each first vertex, with two instances and with a first
 * instance; u16 indices in range, past the buffer, at its last element, with base vertices -20 (in range, and below
 * element 0), 10 (past) and 3, and 0xFFFC to 0xFFFE with a base of -0xFFF8; u32 indices at 2^32 - 4 with a base of 8
 * (index + base >= 2^32: past the buffer, while the vertex index wraps to 4 and the stride-0 word is still read),
 * with bases -1 and -2^31 (in range, and below element 0), up to element 7, and one at 2^32 - 2 with a base of 2;
 * indexed draws with two instances and with a first instance. None of the lists holds 0xFFFF or 0xFFFFFFFF (A21).
 */
const REACH_PROBES: readonly Reach[] = [
  { cell: [0, 0], kind: 'draw', count: 3, first: 0 },
  { cell: [1, 0], kind: 'draw', count: 3, first: 1 },
  { cell: [2, 0], kind: 'draw', count: 3, first: 2 },
  { cell: [3, 0], kind: 'draw', count: 3, first: 3 },
  { cell: [0, 1], kind: 'draw', count: 3, first: 4 },
  { cell: [2, 1], kind: 'draw', count: 3, first: 0, instances: 2 },
  { cell: [0, 2], kind: 'draw', count: 3, first: 2, instances: 2, firstInstance: 2 },
  { cell: [0, 2], kind: 'draw', count: 3, first: 1, firstInstance: 1 },
  { cell: [0, 3], kind: 'u16', count: 6, indices: [0, 1, 2, 2, 1, 3] },
  { cell: [1, 3], kind: 'u16', count: 3, indices: [12, 13, 14] },
  { cell: [2, 3], kind: 'u16', count: 3, indices: [7, 9, 10] },
  { cell: [3, 3], kind: 'u16', count: 3, indices: [21, 22, 23], base: -20 },
  { cell: [0, 4], kind: 'u16', count: 3, indices: [4, 5, 6], base: -20 },
  { cell: [1, 4], kind: 'u16', count: 3, indices: [0, 1, 2], base: 10 },
  { cell: [2, 4], kind: 'u16', count: 3, indices: [0, 1, 2], base: 3 },
  { cell: [3, 4], kind: 'u16', count: 3, indices: [0xfffc, 0xfffd, 0xfffe], base: -0xfff8 },
  { cell: [0, 5], kind: 'u16', count: 3, indices: [0, 1, 2], instances: 2 },
  { cell: [2, 5], kind: 'u16', count: 3, indices: [3, 0, 1], firstInstance: 1 },
  { cell: [0, 6], kind: 'u32', count: 3, indices: [0xfffffffc, 0xfffffffd, 0xfffffffe], base: 8 },
  { cell: [1, 6], kind: 'u32', count: 3, indices: [1, 2, 3], base: -1 },
  { cell: [2, 6], kind: 'u32', count: 3, indices: [0x80000004, 0x80000005, 0x80000006], base: -0x80000000 },
  { cell: [3, 6], kind: 'u32', count: 3, indices: [3, 4, 5], base: -0x80000000 },
  { cell: [0, 7], kind: 'u32', count: 3, indices: [5, 6, 7] },
  { cell: [1, 7], kind: 'u32', count: 3, indices: [0xfffffffe, 0, 1], base: 2 },
]

/** Buffer 0's bytes: `whole` elements of colour and unorm8x4, then the colour of one more when `part`. */
function reachVertexBytes(whole: number, part: boolean): Uint8Array {
  const bytes = new Uint8Array(whole * 20 + (part ? 16 : 0))
  const view = new DataView(bytes.buffer)
  for (let e = 0; e < whole + (part ? 1 : 0); e++) {
    reachColour(e).forEach((c, i) => view.setFloat32(e * 20 + 4 * i, c, true))
    if (e < whole) bytes.set(reachUnorm(e), e * 20 + 16)
  }
  return bytes
}

/** The four attachments of the vertex reach pipeline: reachPass clears them for a pass, grabReach takes them as pictures. */
function reachTargets(rig: Rig, label: string): readonly Image[] {
  return REACH_OUTPUTS.map((format, i) => rig.image({ format, width: 64, height: 64, use: ['color', 'copy-src'], label: `${label} ${REACH_NAMES[i]}` }))
}

function reachPass(rig: Rig, l: CommandList, images: readonly Image[]): void {
  for (const img of images) move(l, img, 'blank', 'color')
  l.beginPass({ colors: images.map((img, i) => ({ view: rig.view(img), load: 'clear', store: 'keep', ...(i === 0 ? { clear: [0.125, 0.25, 0.375, 1] as const } : {}) })) })
}

function grabReach(rig: Rig, l: CommandList, images: readonly Image[], label: string): void {
  images.forEach((img, i) => {
    move(l, img, 'color', 'copy-src')
    rig.grabImage(l, img, { width: 64, height: 64 }, `${label} ${REACH_NAMES[i]}`)
  })
}

const vertexReach: Scene = {
  name: 'vertex-reach',
  rules: [
    'a vertex-rate attribute reads element first vertex + i, or index + base vertex', 'an attribute whose bytes lie outside its buffer, or whose element is negative, reads zero',
    'index + base vertex is not wrapped; the vertex-index builtin wraps to u32', 'an instance-rate attribute reads element first instance + instance', 'a stride-0 attribute reads the same bytes for every element',
    'a buffer with no attributes', 'a direct first instance', 'u16 and u32 indices', 'A15', 'A1 (grid)',
  ],
  device: {},
  grid: REACH_PROBES.flatMap((p) => reachTris(p).map((t) => [t])),
  tolerance: (p) => (p.format === 'rgba32f' ? tol({ c: 'f32', rel: 2 ** -23, abs: 0 }) : EXACT),
  run: (instance) => withRig(instance, vertexReach, async (rig) => {
    const vb = rig.buffer(156, ['vertex', 'copy-dst'], 'colour and unorm8x4')
    const shifts = rig.buffer(32, ['vertex', 'copy-dst'], 'instance shifts')
    const same = rig.buffer(4, ['vertex', 'copy-dst'], 'stride 0')
    const none = rig.buffer(16, ['vertex', 'copy-dst'], 'no attributes')
    const u16 = REACH_PROBES.flatMap((p) => (p.kind === 'u16' ? (p.indices as readonly number[]) : []))
    const u32 = REACH_PROBES.flatMap((p) => (p.kind === 'u32' ? (p.indices as readonly number[]) : []))
    const ib16 = rig.buffer(roundUp(u16.length * 2, 4), ['index', 'copy-dst'], 'u16 indices')
    const ib32 = rig.buffer(u32.length * 4, ['index', 'copy-dst'], 'u32 indices')
    const images = reachTargets(rig, 'reach')
    const { pipeline, layout } = rig.pipe(REACH_PIPE)
    const l = rig.list()
    l.updateBuffer(vb, 0, reachVertexBytes(7, true))
    l.updateBuffer(shifts, 0, new Float32Array(REACH_SHIFTS))
    l.updateBuffer(same, 0, new Uint32Array([REACH_SAME]))
    l.updateBuffer(none, 0, new Uint32Array([1, 2, 3, 4]))
    l.updateBuffer(ib16, 0, new Uint16Array([...u16, ...(u16.length % 2 === 1 ? [0] : [])]))
    l.updateBuffer(ib32, 0, new Uint32Array(u32))
    full(l)
    reachPass(rig, l, images)
    l.bindPipeline(pipeline)
    l.bindVertices(0, [{ buffer: vb }, { buffer: shifts }, { buffer: none }, { buffer: same }])
    const at = { u16: 0, u32: 0 }
    for (const p of REACH_PROBES) {
      l.setConstants(layout, 0, new Float32Array([16 * p.cell[0], 8 * p.cell[1]]))
      if (p.kind === 'draw') {
        l.draw(p.count, p.instances ?? 1, p.first ?? 0, p.firstInstance ?? 0)
        continue
      }
      l.bindIndices(p.kind === 'u16' ? ib16 : ib32, 0, p.kind)
      l.drawIndexed(p.count, p.instances ?? 1, at[p.kind], p.base ?? 0, p.firstInstance ?? 0)
      at[p.kind] += p.count
    }
    l.endPass()
    grabReach(rig, l, images, 'reach')
    rig.hostBarrier(l)
    l.end()
    await rig.submit([l])
  }),
}

// ---------------------------------------------------------------------------------------------------
// 8. depth

/**
 * Vertex: as flatVertex, its position computed by the same instructions (the lowering hands the position on
 * invariant, so a pipeline with either lens lands on the same depths), the colour handed on turned over (1 - c in each
 * colour channel): a test draw that draws flatVertex's triangles again shows another colour on the very same depths.
 */
function turnedVertex(w: number, h: number): LensModule {
  const b = lens('vertex')
  const p = b.input(0, 'f32x4')
  const c = b.input(1, 'f32x4')
  b.out(b.output(0, 'f32x4', { flat: true }), b.make('f32x4', b.sub(1, b.pick(c, 'xyz')), b.pick(c, 'w')))
  b.position(toClip(b, p, w, h))
  return b.finish()
}

/**
 * A rectangle from (x0, y0) to (x1, y1) whose depth and clip w run from their left values (at x0) to their right ones
 * (at x1). The depth given is z / w, so it is linear in x on the screen whatever w does.
 */
interface DepthRect {
  readonly x0: number
  readonly y0: number
  readonly x1: number
  readonly y1: number
  readonly z: readonly [number, number]
  readonly w?: readonly [number, number]
  readonly colour: RGBA
}

/** A rectangle's two triangles for flatVertices. */
function depthTris(r: DepthRect): readonly { readonly tri: Tri; readonly colour: RGBA; readonly z: readonly [number, number, number]; readonly w: readonly [number, number, number] }[] {
  const at = (pair: readonly [number, number], p: Point): number => (p[0] === r.x0 ? pair[0] : pair[1])
  const w = r.w ?? [1, 1]
  return rect(r.x0, r.y0, r.x1, r.y1).map((tri) => ({ tri, colour: r.colour, z: [at(r.z, tri[0]), at(r.z, tri[1]), at(r.z, tri[2])], w: [at(w, tri[0]), at(w, tri[1]), at(w, tri[2])] }))
}

/**
 * The compares, one to a 16 x 16 cell of the top half (cell c at (16 (c mod 4), 16 floor(c / 4))), and whether the
 * cell's test draws write depth. `less` and `greater-equal` write none, so the read-only pass can test with them.
 */
export const DEPTH_COMPARES: readonly { readonly compare: Compare; readonly write: boolean }[] = [
  { compare: 'never', write: false }, { compare: 'less', write: false }, { compare: 'equal', write: true }, { compare: 'less-equal', write: true },
  { compare: 'greater', write: false }, { compare: 'not-equal', write: true }, { compare: 'greater-equal', write: false }, { compare: 'always', write: true },
]
/**
 * Band b (0 to 2) of cell c's base surface: 14 x 4 pixels, its depth from 0.25 at the left to 0.75 at the right, its
 * clip w from 1 to 2.
 */
function depthBand(c: number, b: number): DepthRect {
  const ox = 16 * (c % 4)
  const oy = 16 * Math.floor(c / 4)
  return { x0: ox + 1, y0: oy + 1 + 5 * b, x1: ox + 15, y1: oy + 5 + 5 * b, z: [0.25, 0.75], w: [1, 2], colour: PALETTE[(c + b) % 10] }
}
/**
 * The test draw over band 0 (b = 0) or band 2 (b = 2) of cell c: 10 x 4 pixels at depth 0.125, nearer than the band
 * everywhere, or 0.875, farther. Over band 1 the test draw is the band's own two triangles drawn again (`equal`).
 */
function depthProbe(c: number, b: 0 | 2): DepthRect {
  const ox = 16 * (c % 4)
  const oy = 16 * Math.floor(c / 4)
  const z = b === 0 ? 0.125 : 0.875
  return { x0: ox + 3, y0: oy + 1 + 5 * b, x1: ox + 13, y1: oy + 5 + 5 * b, z: [z, z], colour: PALETTE[(c + b + 5) % 10] }
}
const DEPTH_BANDS: readonly (readonly DepthRect[])[] = Array.from({ length: 8 }, (_, c) => [0, 1, 2].map((b) => depthBand(c, b)))
const DEPTH_TESTS: readonly (readonly [DepthRect, DepthRect])[] = Array.from({ length: 8 }, (_, c) => [depthProbe(c, 0), depthProbe(c, 2)] as const)
/** Depth x / 32 (z from 1/32 to 31/32), drawn through a viewport whose depth range is 0.25 to 0.75: 0.25 + x / 64. */
const DEPTH_RANGED: DepthRect = { x0: 1, y0: 33, x1: 31, y1: 39, z: [1 / 32, 31 / 32], colour: PALETTE[3] }
/** The same slope drawn through a viewport whose depth range is 0.5 to 0.5: 0.5 everywhere. */
const DEPTH_FLAT: DepthRect = { x0: 1, y0: 41, x1: 31, y1: 47, z: [1 / 32, 31 / 32], colour: PALETTE[4] }
/**
 * Drawn with `less` through the full depth range: at 0.5 over the ranged slope (kept right of x = 16, where the slope
 * is farther), and at 0.4375 and 0.5625 over the flat one (kept on the left, not on the right). Where a test flips,
 * the depths differ by at least 1/128 at every pixel centre, hundreds of depth16 steps.
 */
const DEPTH_RANGE_PROBES: readonly DepthRect[] = [
  { x0: 1, y0: 34, x1: 31, y1: 38, z: [0.5, 0.5], colour: PALETTE[6] },
  { x0: 1, y0: 42, x1: 16, y1: 46, z: [0.4375, 0.4375], colour: PALETTE[7] },
  { x0: 16, y0: 42, x1: 31, y1: 46, z: [0.5625, 0.5625], colour: PALETTE[8] },
]
/**
 * Depth (x - 40) / 16, from -0.4375 at x = 33 to 1.4375 at x = 63, clip w from 0.5 to 2: the near and far planes cut it
 * at x = 40 and x = 56, where its depth is 0 and 1 (the depth is z / w, so the planes cut it there whatever w does).
 */
const DEPTH_CLIPPED: DepthRect = { x0: 33, y0: 33, x1: 63, y1: 47, z: [-0.4375, 1.4375], w: [0.5, 2], colour: PALETTE[5] }
/** What is left of DEPTH_CLIPPED once the planes cut it. */
const DEPTH_CUT = rect(40, 33, 56, 47)
/** Depth x / 64: the surface the read-only pass tests. */
const DEPTH_SLOPE: DepthRect = { x0: 1, y0: 49, x1: 63, y1: 63, z: [1 / 64, 63 / 64], colour: PALETTE[9] }
/**
 * The read-only pass's tests of DEPTH_SLOPE: `less` at 0.5 (kept right of x = 32) and `greater-equal` at 0.25 (kept left
 * of x = 16), neither writing depth.
 */
const DEPTH_READ_PROBES: readonly { readonly rect: DepthRect; readonly test: number }[] = [
  { rect: { x0: 1, y0: 50, x1: 63, y1: 55, z: [0.5, 0.5], colour: PALETTE[1] }, test: 1 },
  { rect: { x0: 1, y0: 57, x1: 63, y1: 62, z: [0.25, 0.25], colour: PALETTE[2] }, test: 6 },
]
/**
 * Drawn unclipped into 64 x 16 depth images through a viewport whose depth range is 0.25 to 0.75: depth (x - 16) / 32
 * and (48 - x) / 32 (clip w from 2 to 0.5), each past 0 and past 1 at its ends, so the stored depth is 0.25 + z / 2
 * held to 0.25 and to 0.75.
 */
const DEPTH_UNCLIPPED: readonly DepthRect[] = [
  { x0: 1, y0: 1, x1: 63, y1: 7, z: [-15 / 32, 47 / 32], colour: PALETTE[0] },
  { x0: 1, y0: 9, x1: 63, y1: 15, z: [47 / 32, -15 / 32], w: [2, 0.5], colour: PALETTE[1] },
]

const DEPTH_FORMATS = ['depth16', 'depth32f'] as const
const DEPTH_VERTEX = flatVertex(64, 64)
const DEPTH_TURNED = turnedVertex(64, 64)
const DEPTH_FRAGMENT = flatFragment()
const DEPTH_UNCLIPPED_VERTEX = flatVertex(64, 16)
const DEPTH_PIPES: { readonly [F in (typeof DEPTH_FORMATS)[number]]: { readonly base: RenderSpec; readonly tests: readonly RenderSpec[]; readonly unclipped: RenderSpec } } = {
  depth16: depthPipes('depth16'),
  depth32f: depthPipes('depth32f'),
}
function depthPipes(format: (typeof DEPTH_FORMATS)[number]): { readonly base: RenderSpec; readonly tests: readonly RenderSpec[]; readonly unclipped: RenderSpec } {
  const outputs = [{ format: 'rgba8' as const }]
  return {
    base: renderSpec({ name: `depth ${format} base`, sets: [], vertex: DEPTH_VERTEX, fragment: DEPTH_FRAGMENT, buffers: FLAT_BUFFERS, outputs, depth: { format, write: true, compare: 'always' } }),
    tests: DEPTH_COMPARES.map((t) => renderSpec({
      name: `depth ${format} ${t.compare}${t.write ? ' writing' : ''}`, sets: [], vertex: DEPTH_TURNED, fragment: DEPTH_FRAGMENT, buffers: FLAT_BUFFERS, outputs, depth: { format, write: t.write, compare: t.compare },
    })),
    unclipped: renderSpec({ name: `depth ${format} unclipped`, sets: [], vertex: DEPTH_UNCLIPPED_VERTEX, fragment: null, buffers: FLAT_BUFFERS, outputs: [], depth: { format, write: true, compare: 'always', unclipped: true } }),
  }
}

const depthScene: Scene = {
  name: 'depth',
  rules: [
    'the viewport and its depth range', 'every compare, on depth16 and on depth32f', '`equal` holds for a surface drawn again by a different pipeline', 'depth is linear in screen space, mapped to near..far',
    'clipping against the near and far planes', 'with depth.unclipped, kept and clamped to near..far', 'depthReadOnly', 'a depth image copied out whole', 'A3', 'A1 (grid)',
  ],
  device: { optional: ['depth-unclipped'] },
  needs: { 'unclipped depth16': 'depth-unclipped', 'unclipped depth32f': 'depth-unclipped' },
  grid: [
    ...DEPTH_BANDS.flat(),
    ...DEPTH_TESTS.flat(),
    DEPTH_RANGED, DEPTH_FLAT, ...DEPTH_RANGE_PROBES, DEPTH_SLOPE, ...DEPTH_READ_PROBES.map((p) => p.rect), ...DEPTH_UNCLIPPED,
  ].map((r) => rect(r.x0, r.y0, r.x1, r.y1)).concat([DEPTH_CUT]),
  tolerance: (p) => (p.format === 'depth16' ? tol({ c: 'depth16', k: 1 }) : p.format === 'depth32f' ? tol({ c: 'depth32', abs: 2 ** -20 }) : EXACT),
  run: (instance) => withRig(instance, depthScene, async (rig) => {
    // Every rectangle in one buffer, each at its own first vertex.
    const firsts = new Map<DepthRect, number>()
    const tris: ReturnType<typeof depthTris>[number][] = []
    const add = (r: DepthRect): void => {
      firsts.set(r, tris.length * 3)
      tris.push(...depthTris(r))
    }
    for (const r of [...DEPTH_BANDS.flat(), ...DEPTH_TESTS.flat()]) add(r)
    for (const r of [DEPTH_RANGED, DEPTH_FLAT, ...DEPTH_RANGE_PROBES, DEPTH_CLIPPED, DEPTH_SLOPE, ...DEPTH_READ_PROBES.map((p) => p.rect), ...DEPTH_UNCLIPPED]) add(r)
    const verts = flatVertices(tris)
    const vb = rig.buffer(verts.byteLength, ['vertex', 'copy-dst'], 'depth vertices')
    const unclipped = rig.device.features.includes('depth-unclipped')
    const l = rig.list()
    l.updateBuffer(vb, 0, verts)
    full(l)
    const draw = (r: DepthRect): void => {
      const first = firsts.get(r)
      if (first === undefined) throw new Error('a rectangle not in the buffer')
      l.draw(6, 1, first)
    }
    const bind = (spec: RenderSpec): void => {
      l.bindPipeline(rig.pipe(spec).pipeline as RenderPipeline)
    }
    const whole = { x: 0, y: 0, width: 64, height: 64 }
    for (const format of DEPTH_FORMATS) {
      const pipes = DEPTH_PIPES[format]
      const colour = rig.image({ format: 'rgba8', width: 64, height: 64, use: ['color', 'copy-src'], label: `${format} colour` })
      const depth = rig.image({ format, width: 64, height: 64, use: ['depth', 'copy-src'], label: format })
      move(l, colour, 'blank', 'color')
      move(l, depth, 'blank', 'depth')
      l.beginPass({ colors: [{ view: rig.view(colour), load: 'clear', store: 'keep', clear: [0.125, 0.25, 0.375, 1] }], depth: { view: rig.view(depth), load: 'clear', store: 'keep', clear: 1 } })
      l.bindVertices(0, [{ buffer: vb }])
      bind(pipes.base)
      for (const r of DEPTH_BANDS.flat()) draw(r)
      DEPTH_COMPARES.forEach((_, c) => {
        bind(pipes.tests[c])
        draw(DEPTH_TESTS[c][0])
        draw(DEPTH_BANDS[c][1])
        draw(DEPTH_TESTS[c][1])
      })
      bind(pipes.base)
      l.setViewport({ ...whole, near: 0.25, far: 0.75 })
      draw(DEPTH_RANGED)
      l.setViewport({ ...whole, near: 0.5, far: 0.5 })
      draw(DEPTH_FLAT)
      l.setViewport(whole)
      draw(DEPTH_CLIPPED)
      draw(DEPTH_SLOPE)
      bind(pipes.tests[1])
      for (const r of DEPTH_RANGE_PROBES) draw(r)
      l.endPass()
      move(l, depth, 'depth', 'depth-read')
      full(l)
      l.beginPass({ colors: [{ view: rig.view(colour), load: 'keep', store: 'keep' }], depth: { view: rig.view(depth), load: 'keep', store: 'keep', readOnly: true } })
      l.bindVertices(0, [{ buffer: vb }])
      for (const p of DEPTH_READ_PROBES) {
        bind(pipes.tests[p.test])
        draw(p.rect)
      }
      l.endPass()
      move(l, colour, 'color', 'copy-src')
      move(l, depth, 'depth-read', 'copy-src')
      rig.grabImage(l, colour, { width: 64, height: 64 }, `${format} colour`)
      rig.grabImage(l, depth, { width: 64, height: 64 }, format)
    }
    if (unclipped) {
      for (const format of DEPTH_FORMATS) {
        const depth = rig.image({ format, width: 64, height: 16, use: ['depth', 'copy-src'], label: `unclipped ${format}` })
        move(l, depth, 'blank', 'depth')
        l.beginPass({ colors: [], depth: { view: rig.view(depth), load: 'clear', store: 'keep', clear: 1 } })
        l.bindVertices(0, [{ buffer: vb }])
        bind(DEPTH_PIPES[format].unclipped)
        l.setViewport({ x: 0, y: 0, width: 64, height: 16, near: 0.25, far: 0.75 })
        for (const r of DEPTH_UNCLIPPED) draw(r)
        l.endPass()
        move(l, depth, 'depth', 'copy-src')
        rig.grabImage(l, depth, { width: 64, height: 16 }, `unclipped ${format}`)
      }
    }
    rig.hostBarrier(l)
    l.end()
    await rig.submit([l])
  }),
}

// ---------------------------------------------------------------------------------------------------
// 9. blend

const BLEND_FACTORS = ['zero', 'one', 'src', 'one-minus-src', 'src-alpha', 'one-minus-src-alpha', 'dst', 'one-minus-dst', 'dst-alpha', 'one-minus-dst-alpha', 'src-alpha-saturated', 'constant', 'one-minus-constant'] as const

/** The destination pattern, from frag-coord: every slot gets values inside [0, 1]. */
function blendDst(): LensModule {
  const b = lens('fragment')
  const fc = b.builtin('frag-coord')
  const u = b.div(b.pick(fc, 'x'), 64)
  const v = b.div(b.pick(fc, 'y'), 64)
  const c = b.make('f32x4', u, v, b.sub(1, u), b.add(0.25, b.mul(v, 0.5)))
  for (let s = 0; s < 4; s++) b.out(b.output(s, 'f32x4'), c)
  return b.finish()
}

/** The source colour, from frag-coord, partly outside [0, 1]; `noAlpha` writes slot 3 (r8) as two components, so its alpha reads 1. */
function blendSrc(noAlpha: boolean): LensModule {
  const b = lens('fragment')
  const fc = b.builtin('frag-coord')
  const u = b.div(b.pick(fc, 'x'), 64)
  const v = b.div(b.pick(fc, 'y'), 64)
  const c = b.make('f32x4', b.sub(b.mul(u, 2), 0.25), b.sub(1.125, b.mul(v, 2)), b.sub(b.add(u, v), 0.5), b.sub(b.mul(v, 1.5), 0.25))
  for (let s = 0; s < 3; s++) b.out(b.output(s, 'f32x4'), c)
  if (noAlpha) b.out(b.output(3, 'f32x2'), b.pick(c, 'xy'))
  else b.out(b.output(3, 'f32x4'), c)
  return b.finish()
}

type Blend = NonNullable<ColorOutput['blend']>
interface BlendCell {
  readonly blend: Blend | null
  readonly mask: number
  readonly noAlpha: boolean
  /** Drawn before the pass sets its blend constant (which starts transparent black). */
  readonly early?: boolean
}
const part = (src: Blend['color']['src'], dst: Blend['color']['dst'], op: NonNullable<Blend['color']['op']> = 'add'): Blend['color'] => Object.freeze({ src, dst, op })
const OVER: Blend = Object.freeze({ color: part('src-alpha', 'one-minus-src-alpha'), alpha: part('one', 'one-minus-src-alpha') })
const CONSTANT: Blend = Object.freeze({ color: part('constant', 'one-minus-constant'), alpha: part('one-minus-constant', 'constant') })
const F = BLEND_FACTORS
const BLEND_CELLS: readonly BlendCell[] = [
  { blend: CONSTANT, mask: 15, noAlpha: false, early: true },
  { blend: CONSTANT, mask: 15, noAlpha: false },
  { blend: null, mask: 15, noAlpha: false },
  // Each factor as the colour source and as the colour destination, with rotating alpha factors and operations.
  ...F.map((f, i): BlendCell => ({ blend: { color: part(f, F[(i + 5) % 13]), alpha: part(F[(i + 2) % 13], F[(i + 9) % 13]) }, mask: 15, noAlpha: false })),
  ...F.map((f, i): BlendCell => ({ blend: { color: part(F[(i + 7) % 13], f, i % 2 === 0 ? 'reverse-subtract' : 'subtract'), alpha: part(f, F[(i + 4) % 13], i % 3 === 0 ? 'subtract' : 'add') }, mask: 15, noAlpha: false })),
  { blend: { color: part('one', 'one', 'min'), alpha: part('one', 'one', 'max') }, mask: 15, noAlpha: false },
  { blend: { color: part('one', 'one', 'max'), alpha: part('one', 'one', 'min') }, mask: 15, noAlpha: false },
  ...[0, 1, 2, 4, 8, 5, 10, 15].map((mask): BlendCell => ({ blend: OVER, mask, noAlpha: false })),
  { blend: OVER, mask: 15, noAlpha: true },
  { blend: { color: part('src-alpha-saturated', 'one'), alpha: part('src-alpha-saturated', 'zero') }, mask: 15, noAlpha: true },
  { blend: { color: part('one-minus-src-alpha', 'src-alpha'), alpha: part('src-alpha', 'one-minus-dst-alpha') }, mask: 15, noAlpha: true },
  { blend: null, mask: 15, noAlpha: true },
]
/** Slot 3 (r8) always blends by the source alpha: the source's, or 1 where the output has no alpha. */
const R8_BLEND: Blend = Object.freeze({ color: part('src-alpha', 'one-minus-src-alpha'), alpha: part('one', 'zero') })
const BLEND_FORMATS = ['rgba8', 'rgba8-srgb', 'rgba16f', 'r8'] as const
const BLEND_SRC = [blendSrc(false), blendSrc(true)]
const BLEND_VERTEX = plainVertex(64, 64)
const BLEND_DST_PIPE = renderSpec({ name: 'blend destination', sets: [], vertex: BLEND_VERTEX, fragment: blendDst(), buffers: PLAIN_BUFFERS, outputs: BLEND_FORMATS.map((format) => ({ format })) })
const BLEND_PIPES: readonly RenderSpec[] = BLEND_CELLS.map((cell, i) => renderSpec({
  name: `blend cell ${i}`,
  sets: [],
  vertex: BLEND_VERTEX,
  fragment: BLEND_SRC[cell.noAlpha ? 1 : 0],
  buffers: PLAIN_BUFFERS,
  outputs: BLEND_FORMATS.map((format, s): ColorOutput => (s === 3 ? { format, blend: R8_BLEND } : cell.blend === null ? { format, mask: cell.mask } : { format, blend: cell.blend, mask: cell.mask })),
}))
/** Cell i is the 8 x 8 square at (8 (i mod 8), 8 floor(i / 8)). */
const blendCellTris = (i: number): readonly Tri[] => rect(8 * (i % 8), 8 * Math.floor(i / 8), 8 * (i % 8) + 8, 8 * Math.floor(i / 8) + 8)

const blend: Scene = {
  name: 'blend',
  rules: ['every blend factor and operation', 'unorm colours clamped before blending', 'the blend constant starts transparent black', 'write masks', 'a missing alpha reads 1', 'A4', 'A1 (grid)'],
  device: {},
  grid: [rect(0, 0, 64, 64), ...BLEND_CELLS.map((_, i) => blendCellTris(i))],
  tolerance: (p) => (p.format === 'rgba16f' ? tol({ c: 'f16', k: 2 }) : tol({ c: 'u8', k: 2 })),
  run: (instance) => withRig(instance, blend, async (rig) => {
    const pts: number[] = []
    for (const t of [...rect(0, 0, 64, 64), ...BLEND_CELLS.flatMap((_, i) => blendCellTris(i))]) for (const p of t) pts.push(p[0], p[1])
    const verts = new Float32Array(pts)
    const vb = rig.buffer(verts.byteLength, ['vertex', 'copy-dst'], 'blend vertices')
    const images = BLEND_FORMATS.map((format) => rig.image({ format, width: 64, height: 64, use: ['color', 'copy-src'], label: `blend ${format}` }))
    const l = rig.list()
    l.updateBuffer(vb, 0, verts)
    full(l)
    for (const img of images) move(l, img, 'blank', 'color')
    l.beginPass({ colors: images.map((img) => ({ view: rig.view(img), load: 'clear', store: 'keep', clear: [0.125, 0.25, 0.375, 1] as const })) })
    l.bindVertices(0, [{ buffer: vb }])
    l.bindPipeline(rig.pipe(BLEND_DST_PIPE).pipeline)
    l.draw(6)
    const draw = (i: number): void => {
      l.bindPipeline(rig.pipe(BLEND_PIPES[i]).pipeline)
      l.draw(6, 1, 6 + 6 * i)
    }
    BLEND_CELLS.forEach((c, i) => {
      if (c.early === true) draw(i)
    })
    l.setBlendConstant([0.25, 0.625, 0.875, 0.375])
    BLEND_CELLS.forEach((c, i) => {
      if (c.early !== true) draw(i)
    })
    l.endPass()
    images.forEach((img, s) => {
      move(l, img, 'color', 'copy-src')
      rig.grabImage(l, img, { width: 64, height: 64 }, `blend ${BLEND_FORMATS[s]}`)
    })
    rig.hostBarrier(l)
    l.end()
    await rig.submit([l])
  }),
}

// ---------------------------------------------------------------------------------------------------
// 10. msaa

/**
 * The background and the shapes' colours. Every colour channel is 0.1875, 0.25 or 0.3125: one sample of four moves a
 * pixel by 4 units or more, and a resolve that averages sRGB bytes instead of light lands within 1 unit of one that
 * averages light, for any four samples (A26: the averaging space is not pinned). Alpha is 0.625, 0.875 or 1. Stored
 * in rgba8, any two values lie a multiple of 16 units apart, so the average of four stored samples is a whole number
 * of units; in rgba16f every value and every average is an exact binary fraction (with msaaFragment's off-centre term,
 * 0 where each pixel is shaded at its centre).
 */
export const MSAA_BACK: RGBA = [0.25, 0.25, 0.25, 1]
export const MSAA_COLOURS: readonly RGBA[] = [[0.3125, 0.1875, 0.25, 0.875], [0.1875, 0.3125, 0.3125, 0.625], [0.3125, 0.3125, 0.1875, 1], [0.1875, 0.1875, 0.3125, 0.875], [0.25, 0.3125, 0.1875, 0.625]]

/** Vertex: flatVertex's, and the vertex's framebuffer pixels at slot 1, interpolated. */
function msaaVertex(w: number, h: number): LensModule {
  const b = lens('vertex')
  const p = b.input(0, 'f32x4')
  const c = b.input(1, 'f32x4')
  b.out(b.output(0, 'f32x4', { flat: true }), c)
  b.out(b.output(1, 'f32x2'), b.pick(p, 'xy'))
  b.position(toClip(b, p, w, h))
  return b.finish()
}

/**
 * What msaaFragment adds to the rgba16f colour per square pixel of squared distance from the pixel's centre: shaded
 * at the centre it adds nothing; shaded at each of the four standard sample positions, each 10/64 (squared) from the
 * centre, every sample and so the resolve gets 10/64 x 1/4 = 0.0390625 more in red, green and blue, 160 half-float
 * steps or more (every channel lies below 0.5).
 */
export const MSAA_OFF_CENTRE = 0.25

/**
 * Fragment: the flat colour at slot 0 written to colour slots 0 and 1 (rgba8, rgba8-srgb), and to slot 2 (rgba16f)
 * with MSAA_OFF_CENTRE times the squared distance, in pixels, between where the pixel was shaded and its centre added
 * to red, green and blue. That distance comes from the interpolated framebuffer position (slot 1), so it is 0 when
 * the pixel is shaded once at its centre and grows where it is shaded per sample, or interpolated at a sample or a
 * centroid of a partly covered pixel. The square keeps it flat at the centre, so A2's error in the position (at most
 * 2^-10 pixel at 64, on each axis) adds at most 2^-21, far below a half-float step of the colours (2^-13 or more).
 */
function msaaFragment(): LensModule {
  const b = lens('fragment')
  const c = b.input(0, 'f32x4', { flat: true })
  const off = b.sub(b.fract(b.input(1, 'f32x2')), 0.5)
  const dx = b.pick(off, 'x')
  const dy = b.pick(off, 'y')
  const far = b.mul(b.add(b.mul(dx, dx), b.mul(dy, dy)), MSAA_OFF_CENTRE)
  for (let s = 0; s < 2; s++) b.out(b.output(s, 'f32x4'), c)
  b.out(b.output(2, 'f32x4'), b.add(c, b.make('f32x4', far, far, far, 0)))
  return b.finish()
}

/**
 * A shape: its triangles, its colour, its depth (in the second pass). The rectangles' edges sit a quarter, a half or
 * three quarters into a pixel, so they cover one, two or three of its four samples, each at least 1/8 pixel from
 * every sample; the triangles' edges are slanted, on a 1/16 pixel grid, at least 1/64 pixel from every sample.
 */
export interface MsaaShape {
  readonly tris: readonly Tri[]
  readonly colour: RGBA
  readonly z: number
}
/** Drawn in the first pass, which keeps its four samples (store `keep`, no resolve). */
export const MSAA_FIRST_SHAPES: readonly MsaaShape[] = [
  { tris: rect(2.25, 2.5, 12.75, 11.75), colour: MSAA_COLOURS[0], z: 0 },
  { tris: [[[15.75, 2.75], [29.75, 6.25], [19.25, 13.3125]]], colour: MSAA_COLOURS[1], z: 0 },
]
/**
 * Drawn in the second pass, which loads those samples, tests depth per sample (`less`) and resolves with store `any`:
 * a rectangle over parts of both first shapes; a near rectangle, then a farther one behind it, which shows only in the
 * samples the near one left; a slanted triangle, then a farther rectangle behind its edge.
 */
export const MSAA_SECOND_SHAPES: readonly MsaaShape[] = [
  { tris: rect(7.5, 8.25, 17.25, 18), colour: MSAA_COLOURS[4], z: 0.5 },
  { tris: rect(34.5, 2.75, 44.25, 10.5), colour: MSAA_COLOURS[2], z: 0.25 },
  { tris: rect(38, 5, 52, 16), colour: MSAA_COLOURS[3], z: 0.75 },
  { tris: [[[6, 24], [57.75, 29.75], [20.25, 59.75]]], colour: MSAA_COLOURS[2], z: 0.5 },
  { tris: rect(40.25, 36.75, 60.5, 50.5), colour: MSAA_COLOURS[0], z: 0.875 },
]
const MSAA_FORMATS = ['rgba8', 'rgba8-srgb', 'rgba16f'] as const
const MSAA_VERTEX = msaaVertex(64, 64)
const MSAA_FRAGMENT = msaaFragment()
const MSAA_OUTPUTS: readonly ColorOutput[] = MSAA_FORMATS.map((format) => ({ format }))
const MSAA_FIRST = renderSpec({ name: 'msaa first pass', sets: [], vertex: MSAA_VERTEX, fragment: MSAA_FRAGMENT, buffers: FLAT_BUFFERS, outputs: MSAA_OUTPUTS, samples: 4 })
const MSAA_SECOND = renderSpec({
  name: 'msaa second pass', sets: [], vertex: MSAA_VERTEX, fragment: MSAA_FRAGMENT, buffers: FLAT_BUFFERS, outputs: MSAA_OUTPUTS, depth: { format: 'depth32f', write: true, compare: 'less' }, samples: 4,
})

const msaa: Scene = {
  name: 'msaa',
  rules: [
    'four samples at the standard positions, each pixel shaded once at its centre', 'the resolve averages the four samples', 'a four-sample attachment stored with any is still resolved',
    'samples kept from one pass to the next', 'depth tested at each sample', 'rgba8, rgba8-srgb and rgba16f', 'A5', 'A26', 'A2', 'A1',
  ],
  device: {},
  grid: [],
  tolerance: (p) => (p.format === 'rgba16f' ? tol({ c: 'f16', k: 2 }, 0.02) : tol({ c: 'u8', k: 2 }, 0.02)),
  run: (instance) => withRig(instance, msaa, async (rig) => {
    const shapes = [...MSAA_FIRST_SHAPES, ...MSAA_SECOND_SHAPES]
    const verts = flatVertices(shapes.flatMap((s) => s.tris.map((tri) => ({ tri, colour: s.colour, z: [s.z, s.z, s.z] as const }))))
    const first = MSAA_FIRST_SHAPES.reduce((n, s) => n + 3 * s.tris.length, 0)
    const second = MSAA_SECOND_SHAPES.reduce((n, s) => n + 3 * s.tris.length, 0)
    const vb = rig.buffer(verts.byteLength, ['vertex', 'copy-dst'], 'msaa vertices')
    const many = MSAA_FORMATS.map((format) => rig.image({ format, width: 64, height: 64, samples: 4, use: ['color'], label: `four-sample ${format}` }))
    const one = MSAA_FORMATS.map((format) => rig.image({ format, width: 64, height: 64, use: ['color', 'copy-src'], label: `resolved ${format}` }))
    const depth = rig.image({ format: 'depth32f', width: 64, height: 64, samples: 4, use: ['depth'], label: 'four-sample depth' })
    const l = rig.list()
    l.updateBuffer(vb, 0, verts)
    full(l)
    for (const img of [...many, ...one]) move(l, img, 'blank', 'color')
    move(l, depth, 'blank', 'depth')
    l.beginPass({ colors: many.map((img) => ({ view: rig.view(img), load: 'clear', store: 'keep', clear: MSAA_BACK })) })
    l.bindVertices(0, [{ buffer: vb }])
    l.bindPipeline(rig.pipe(MSAA_FIRST).pipeline)
    l.draw(first)
    l.endPass()
    full(l)
    l.beginPass({
      colors: many.map((img, s) => ({ view: rig.view(img), load: 'keep', store: 'any', resolve: rig.view(one[s]) })),
      depth: { view: rig.view(depth), load: 'clear', store: 'any', clear: 1 },
    })
    l.bindVertices(0, [{ buffer: vb }])
    l.bindPipeline(rig.pipe(MSAA_SECOND).pipeline)
    l.draw(second, 1, first)
    l.endPass()
    one.forEach((img, s) => {
      move(l, img, 'color', 'copy-src')
      rig.grabImage(l, img, { width: 64, height: 64 }, `msaa ${MSAA_FORMATS[s]}`)
    })
    rig.hostBarrier(l)
    l.end()
    await rig.submit([l])
  }),
}

// ---------------------------------------------------------------------------------------------------
// 11. sampling

/** One sample: the coordinate (u, v), the explicit level, and the layer (an i32, or a u32 where the lens reads one). */
export type SampleCase = readonly [u: number, v: number, level: number, layer: number]

/** Samples taken through one sampler and one view: one draw, over rows of cells of its own. */
export interface SampleGroup {
  readonly sampler: SamplerInfo
  /** The view's levels and layers (default: the whole image). */
  readonly view?: { readonly levels: Range; readonly layers: Range }
  readonly cases: readonly SampleCase[]
}

/** The images the scene samples, each 8 x 8 with four levels: rgba8 with three layers, rgba8-srgb with one, r32f with two. */
export type SampledImage = 'rgba8' | 'rgba8-srgb' | 'r32f'

/**
 * A picture of the scene: 64 x 64 in cells of 4 x 4 pixels, 16 to a row, each cell one sample written to an attachment
 * of the image's format. Each group starts a row of its own and fills the rest of its last row with its first case.
 */
export interface SamplePicture {
  readonly name: string
  readonly image: SampledImage
  /**
   * Addressing alone, compared exactly: nearest filters and nearest mips, coordinates the test holds off texel edges
   * and levels off exact halves, so the texel read is the reference's on any GPU. Otherwise filtering, within A7.
   */
  readonly exact: boolean
  readonly groups: readonly SampleGroup[]
}

const CELLS = 16
const CELL = 64 / CELLS
const I32_MIN = -2147483648
const I32_MAX = 2147483647

/**
 * Coordinates on the texel centres of the 8-texel first level, inside [0, 1] and a period or more outside it. At every
 * level of the image they lie at least 1/8 texel from an edge between two texels a wrap mode tells apart, so a nearest
 * filter reads the reference's texel on any GPU (nightglassScenes.test.ts measures it).
 */
const CENTRES = [0.0625, 0.3125, 0.5625, 0.9375, 1.3125, -0.6875, 2.8125, -1.1875, 7.4375, -3.5625, 0.6875, 0.1875]
/** Coordinates anywhere in a texel, for linear filters, inside [0, 1] and out of it. */
const SPOTS: readonly (readonly [number, number])[] = [
  [0.3, 0.71], [0.123, 0.877], [0.5, 0.5], [0, 1], [0.97, 0.03], [0.4375, 0.5625], [1.37, -0.21], [-0.66, 2.41], [3.1, -2.9], [0.25, 0.8125], [0.61, 0.39], [0.8, 0.2],
]
/** NaN coordinates (read as 0). */
const NAN_COORDS: readonly (readonly [number, number])[] = [[Number.NaN, 0.3125], [0.5625, Number.NaN], [Number.NaN, Number.NaN]]
/**
 * NaN coordinates, and coordinates the hold takes to +-2^24 (1e30, the infinities, the largest f32). A linear filter
 * meets the hold's 2^24 under clamp alone, where both texels it blends are the edge texel: under repeat and mirror its
 * weights there lie past the precision of an f32 texel position (2^27 for 8 texels), which A7 leaves to the GPU.
 */
const ODD_COORDS: readonly (readonly [number, number])[] = [
  ...NAN_COORDS, [1e30, 0.3125], [-1e30, 0.5625], [0.3125, 1e30], [0.9375, -1e30], [Infinity, -Infinity], [-Infinity, 0.6875], [3.4e38, -3.4e38],
]
/**
 * Explicit levels for nearest mips: magnified, between levels at least 0.2 from a half (the switch to the next level
 * is a rounding the GPU may make either way), past the last level, and the NaN and infinite levels the sampler's
 * clamp takes to lodMin and its ends.
 */
const NEAREST_LEVELS = [-0.7, 0.3, 0.7, 1.2, 1.75, 2.3, 2.8, 3.3, 9, 1e30, -1e30, Number.NaN, Infinity, -Infinity]
/** Explicit levels for linear mips, between levels and past the ends. */
const LINEAR_LEVELS = [-0.6, 0.3, 0.6, 1.2, 1.75, 2.4, 3.6, 9, 1e30, -1e30, Number.NaN, Infinity, -Infinity]
/** Layers of a three-layer view as an i32 (negative and too large clamp), and of a two-layer one as a u32. */
const I32_LAYERS = [-1, 0, 1, 2, 3, 100, I32_MIN, I32_MAX]
const U32_LAYERS = [0, 1, 2, 3, 0xffffffff, 0x80000000, 0x7fffffff]

const centred = (level: number, layer: number): SampleCase[] => CENTRES.map((u, i) => [u, CENTRES[(i + 5) % CENTRES.length], level, layer])
const spots = (level: number, layer: number): SampleCase[] => SPOTS.map(([u, v]) => [u, v, level, layer])
const odd = (level: number, layer: number): SampleCase[] => ODD_COORDS.map(([u, v]) => [u, v, level, layer])
const nans = (level: number, layer: number): SampleCase[] => NAN_COORDS.map(([u, v]) => [u, v, level, layer])
const atLevels = (u: number, v: number, list: readonly number[], layer: number): SampleCase[] => list.map((level) => [u, v, level, layer])
const atLayers = (u: number, v: number, level: number, list: readonly number[]): SampleCase[] => list.map((layer) => [u, v, level, layer])

type Wrap3 = Exclude<SamplerInfo['wrap'], undefined>
const nearest = (wrap: Wrap3, more: Partial<SamplerInfo> = {}): SamplerInfo => ({ mag: 'nearest', min: 'nearest', mip: 'nearest', wrap, ...more })
const linear = (wrap: Wrap3, more: Partial<SamplerInfo> = {}): SamplerInfo => ({ mag: 'linear', min: 'linear', mip: 'linear', wrap, ...more })

export const SAMPLE_PICTURES: readonly SamplePicture[] = [
  {
    name: 'sampling nearest',
    image: 'rgba8',
    exact: true,
    groups: [
      { sampler: nearest('clamp'), cases: [...centred(0.3, 1), ...odd(1.2, 0), ...atLevels(0.3125, 0.6875, NEAREST_LEVELS, 2), ...atLayers(0.5625, 0.1875, 0.7, I32_LAYERS)] },
      { sampler: nearest('repeat'), cases: [...centred(0.3, 2), ...odd(0.7, 1)] },
      { sampler: nearest('mirror'), cases: [...centred(1.2, 0), ...odd(0.3, 2)] },
      { sampler: nearest(['repeat', 'mirror', 'clamp']), cases: [...centred(1.75, 1), ...odd(2.3, 1)] },
      // The level clamped to [1, 2]: NaN reads 1, the infinities the ends.
      { sampler: nearest('clamp', { lodMin: 1, lodMax: 2 }), cases: atLevels(0.3125, 0.6875, NEAREST_LEVELS, 1) },
      // A view of levels 1 and 2 and layers 1 and 2: levels and layers counted from the view's first, held to its last.
      { sampler: nearest('repeat'), view: { levels: { base: 1, count: 2 }, layers: { base: 1, count: 2 } }, cases: [...atLevels(0.8125, 0.4375, NEAREST_LEVELS, 0), ...atLayers(0.1875, 0.9375, 0.3, [-1, 0, 1, 2, 100])] },
    ],
  },
  {
    name: 'sampling linear',
    image: 'rgba8',
    exact: false,
    groups: [
      { sampler: linear('clamp'), cases: [...spots(0.3, 0), ...odd(0.6, 1), ...atLevels(0.41, 0.63, LINEAR_LEVELS, 2), ...atLayers(0.27, 0.58, 1.3, I32_LAYERS)] },
      { sampler: linear('repeat'), cases: [...spots(0.2, 1), ...nans(1.4, 2)] },
      { sampler: linear('mirror'), cases: [...spots(1.6, 2), ...nans(0.9, 0)] },
      // Magnified, a linear filter; minified, nearest texels of two levels blended (so the coordinates sit on centres).
      { sampler: { mag: 'linear', min: 'nearest', mip: 'linear', wrap: 'repeat' }, cases: [...centred(-0.6, 0), ...centred(0.4, 1), ...centred(1.3, 2), ...centred(2.7, 0)] },
      // Magnified, a nearest texel; minified, a linear filter on the level a nearest mip picks.
      { sampler: { mag: 'nearest', min: 'linear', mip: 'nearest', wrap: 'mirror' }, cases: [...centred(-0.5, 1), ...centred(0.3, 2), ...centred(0.8, 0), ...centred(2.2, 1)] },
      // The level clamped to [0.75, 1.5], with linear mips.
      { sampler: linear('clamp', { lodMin: 0.75, lodMax: 1.5 }), cases: atLevels(0.41, 0.63, LINEAR_LEVELS, 1) },
    ],
  },
  {
    name: 'sampling srgb',
    image: 'rgba8-srgb',
    exact: false,
    groups: [
      { sampler: nearest('clamp'), cases: [...centred(0.3, 0), ...atLevels(0.3125, 0.6875, NEAREST_LEVELS, 0)] },
      { sampler: linear('clamp'), cases: [...spots(0.3, 0), ...atLevels(0.41, 0.63, LINEAR_LEVELS, 0)] },
      { sampler: linear('repeat', { mip: 'nearest' }), cases: [...spots(0.7, 0), ...spots(1.7, 0)] },
      { sampler: linear('mirror'), cases: spots(2.6, 0) },
    ],
  },
  {
    name: 'sampling r32f',
    image: 'r32f',
    exact: true,
    groups: [
      { sampler: nearest('clamp'), cases: [...centred(0.3, 1), ...odd(0.7, 0), ...atLevels(0.3125, 0.6875, NEAREST_LEVELS, 1), ...atLayers(0.5625, 0.1875, 1.2, U32_LAYERS)] },
      { sampler: nearest('repeat'), cases: [...centred(1.2, 0), ...odd(2.3, 1)] },
      { sampler: nearest('mirror'), cases: [...centred(0.7, 1), ...odd(0.3, 0)] },
    ],
  },
]

/** The first row of cells of each group of a picture, then the row past its last. */
function groupRows(p: SamplePicture): number[] {
  const rows = [0]
  for (const g of p.groups) rows.push(rows[rows.length - 1] + Math.ceil(g.cases.length / CELLS))
  return rows
}

/** The rectangle each group of a picture draws, in framebuffer pixels. */
const groupRects = (p: SamplePicture): readonly (readonly Tri[])[] => {
  const rows = groupRows(p)
  return p.groups.map((_, g) => rect(0, CELL * rows[g], 64, CELL * rows[g + 1]))
}

/** The case each cell of a picture samples (cells below the last group: none). */
export function cellCases(p: SamplePicture): readonly (SampleCase | null)[] {
  const rows = groupRows(p)
  if (rows[rows.length - 1] > CELLS) throw new Error(`${p.name}: its groups take ${rows[rows.length - 1]} rows of cells, more than ${CELLS}`)
  const cells: (SampleCase | null)[] = new Array<SampleCase | null>(CELLS * CELLS).fill(null)
  p.groups.forEach((g, k) => {
    for (let c = 0; c < (rows[k + 1] - rows[k]) * CELLS; c++) cells[rows[k] * CELLS + c] = g.cases[c] ?? g.cases[0]
  })
  return cells
}

/** The table a picture's lens reads, one 16-byte element per cell: u, v and the level as f32, the layer as i32 or u32. */
function caseTable(p: SamplePicture): Uint8Array {
  const bytes = new Uint8Array(CELLS * CELLS * 16)
  const view = new DataView(bytes.buffer)
  cellCases(p).forEach((c, i) => {
    if (c === null) return
    view.setFloat32(i * 16, c[0], true)
    view.setFloat32(i * 16 + 4, c[1], true)
    view.setFloat32(i * 16 + 8, c[2], true)
    view.setUint32(i * 16 + 12, c[3] >>> 0, true)
  })
  return bytes
}

/**
 * A texel of each sampled image (stored units: bytes, or the f32 of r32f). In rgba8, red and green name the position,
 * the level and the layer, so the nearest picture shows which texel was read; blue and alpha change little from a texel
 * to the next, so that a GPU's 8-bit sub-texel weights (A7) stay well within two units wherever they meet.
 */
function sampledTexel(image: SampledImage, x: number, y: number, layer: number, level: number): number[] {
  if (image === 'rgba8') return [x * 32 + level * 8 + 4, y * 32 + layer * 8 + 4, 30 + x * 9 + y * 11 + layer * 20 + level * 5, 255 - x * 4 - y * 5 - layer * 9 - level * 3]
  if (image === 'rgba8-srgb') return [x * 34 + level * 3, y * 34 + level * 5, 250 - level * 60 - x * 2, 40 + y * 30]
  if (x === 7 && y === 7 && layer === 1 && level === 0) return [1e30]
  if (x === 0 && y === 0 && layer === 1 && level === 0) return [-3.5e-20]
  return [(layer * 4096 + level * 512 + y * 16 + x + 0.25) * (x % 2 === 0 ? 1 : -1)]
}

const SAMPLED_LAYERS: { readonly [K in SampledImage]: number } = { 'rgba8': 3, 'rgba8-srgb': 1, 'r32f': 2 }

/** Fragment: the cell's case read from the table, sampled at its explicit level (and layer), written out. */
function samplingFragment(layer: 'i32' | 'u32' | null): LensModule {
  const b = lens('fragment')
  const img = b.image(0, 0, layer === null ? {} : { dims: '2d-array' })
  const smp = b.sampler(0, 1)
  const table = b.storage(0, 2, { c: arrayOf({ uv: 'f32x2', level: 'f32', layer: layer ?? 'i32' }, CELLS * CELLS) })
  const cell = b.cast(b.div(b.pick(b.builtin('frag-coord'), 'xy'), CELL), 'u32x2')
  const i = b.add(b.pick(cell, 'x'), b.mul(b.pick(cell, 'y'), CELLS))
  const uv = b.read(table, 'c', i, 'uv')
  const level = b.read(table, 'c', i, 'level')
  b.out(b.output(0, 'f32x4'), layer === null ? b.sample(img, smp, uv, { level }) : b.sample(img, smp, uv, { level, layer: b.read(table, 'c', i, 'layer') }))
  return b.finish()
}

const samplingEntries = (dims: '2d' | '2d-array', unfiltered: boolean): readonly BindingEntry[] => [
  { binding: 0, kind: 'image', stages: ['fragment'], ...(dims === '2d' ? {} : { dims }), ...(unfiltered ? { unfiltered: true } : {}) },
  { binding: 1, kind: 'sampler', stages: ['fragment'], ...(unfiltered ? { filtering: false } : {}) },
  { binding: 2, kind: 'storage-read', stages: ['fragment'] },
]
const SAMPLING_VERTEX = plainVertex(64, 64)
/** One pipeline per image: rgba8 (an array, an i32 layer), rgba8-srgb (2d), r32f (an array never filtered, a u32 layer, a non-filtering sampler). */
const SAMPLING_PIPES: { readonly [K in SampledImage]: RenderSpec } = {
  'rgba8': renderSpec({ name: 'sampling rgba8', sets: [samplingEntries('2d-array', false)], vertex: SAMPLING_VERTEX, fragment: samplingFragment('i32'), buffers: PLAIN_BUFFERS, outputs: [{ format: 'rgba8' }] }),
  'rgba8-srgb': renderSpec({ name: 'sampling rgba8-srgb', sets: [samplingEntries('2d', false)], vertex: SAMPLING_VERTEX, fragment: samplingFragment(null), buffers: PLAIN_BUFFERS, outputs: [{ format: 'rgba8-srgb' }] }),
  'r32f': renderSpec({ name: 'sampling r32f', sets: [samplingEntries('2d-array', true)], vertex: SAMPLING_VERTEX, fragment: samplingFragment('u32'), buffers: PLAIN_BUFFERS, outputs: [{ format: 'r32f' }] }),
}

const sampling: Scene = {
  name: 'sampling',
  rules: [
    'sampler addressing: NaN coordinates read 0', 'coordinates are held to +-2^24', 'wrap modes apply', 'the layer is clamped',
    'the level is clamped to [lodMin, lodMax] with NaN reading lodMin', 'nearest mip is ceil(lod + 0.5) - 1', 'sRGB decoded before filtering',
    'r32f through a non-filtering sampler', 'views of some levels and layers', 'A7', 'A1 (grid)',
  ],
  device: {},
  grid: SAMPLE_PICTURES.flatMap(groupRects),
  tolerance: (p) => (SAMPLE_PICTURES.find((q) => q.name === p.name)?.exact === true ? EXACT : tol({ c: 'u8', k: 2 })),
  run: (instance) => withRig(instance, sampling, async (rig) => {
    // Texels: every level of every layer of each image at rows of 256 bytes.
    const kinds: readonly SampledImage[] = ['rgba8', 'rgba8-srgb', 'r32f']
    const regions: { image: SampledImage; offset: number; layer: number; level: number }[] = []
    let at = 0
    for (const image of kinds) {
      for (let layer = 0; layer < SAMPLED_LAYERS[image]; layer++) {
        for (let level = 0; level < 4; level++) {
          regions.push({ image, offset: at, layer, level })
          at += 256 * (8 >> level)
        }
      }
    }
    const texels = new Uint8Array(at)
    const dv = new DataView(texels.buffer)
    for (const r of regions) {
      const s = 8 >> r.level
      for (let y = 0; y < s; y++) {
        for (let x = 0; x < s; x++) {
          const t = sampledTexel(r.image, x, y, r.layer, r.level)
          if (r.image === 'r32f') dv.setFloat32(r.offset + y * 256 + x * 4, t[0], true)
          else texels.set(t, r.offset + y * 256 + x * 4)
        }
      }
    }
    const up = rig.upload(texels, 'sampled texels')
    const images = Object.fromEntries(kinds.map((image) => [image, rig.image({ format: image, width: 8, height: 8, layers: SAMPLED_LAYERS[image], levels: 4, use: ['sampled', 'copy-dst'], label: `sampled ${image}` })])) as { [K in SampledImage]: Image }
    const tables = SAMPLE_PICTURES.map((p) => rig.buffer(CELLS * CELLS * 16, ['storage', 'copy-dst'], `${p.name} cases`))
    const rects = SAMPLE_PICTURES.flatMap(groupRects)
    const verts = new Float32Array(rects.flatMap((shape) => shape.flatMap((t) => t.flatMap((p) => [p[0], p[1]]))))
    const vb = rig.buffer(verts.byteLength, ['vertex', 'copy-dst'], 'sampling cells')
    const targets = SAMPLE_PICTURES.map((p) => rig.image({ format: p.image, width: 64, height: 64, use: ['color', 'copy-src'], label: p.name }))
    const l = rig.list()
    l.updateBuffer(vb, 0, verts)
    SAMPLE_PICTURES.forEach((p, i) => l.updateBuffer(tables[i], 0, caseTable(p)))
    for (const image of kinds) {
      move(l, images[image], 'blank', 'copy-dst')
      l.copyBufferToImage(up, images[image], regions.filter((r) => r.image === image).map((r) => ({ offset: r.offset, rowBytes: 256, region: { layer: r.layer, level: r.level, width: 8 >> r.level, height: 8 >> r.level } })))
      move(l, images[image], 'copy-dst', 'shader-read')
    }
    full(l)
    let first = 0
    SAMPLE_PICTURES.forEach((p, i) => {
      const { pipeline, layout, sets } = rig.pipe(SAMPLING_PIPES[p.image])
      move(l, targets[i], 'blank', 'color')
      l.beginPass({ colors: [{ view: rig.view(targets[i]), load: 'clear', store: 'keep' }] })
      l.bindPipeline(pipeline)
      l.bindVertices(0, [{ buffer: vb }])
      p.groups.forEach((g, k) => {
        const view = rig.view(images[p.image], { dims: p.image === 'rgba8-srgb' ? '2d' : '2d-array', ...(g.view ?? {}) })
        const sampler = rig.device.createSampler({ ...g.sampler, label: `${p.name} group ${k}` })
        l.bindSets(layout, 0, [rig.set(sets[0], [{ binding: 0, view }, { binding: 1, sampler }, { binding: 2, buffer: tables[i] }])])
        l.draw(6, 1, first)
        first += 6
      })
      l.endPass()
      move(l, targets[i], 'color', 'copy-src')
      rig.grabImage(l, targets[i], { width: 64, height: 64 }, p.name)
    })
    rig.hostBarrier(l)
    l.end()
    await rig.submit([l])
  }),
}

// ---------------------------------------------------------------------------------------------------
// 12. lod

/** The lod image: 64 x 64 down to 1 x 1 in seven levels, each one colour, 16 units from the next in red and in green. */
const LOD_LEVELS = 7
const lodColour = (level: number): readonly number[] => [40 + 16 * level, 200 - 16 * level, 160, 255]

/** Fragment: the image sampled at the interpolated coordinate, its level from the coordinate's fine rates of change. */
function lodFragment(): LensModule {
  const b = lens('fragment')
  const img = b.image(0, 0)
  const smp = b.sampler(0, 1)
  b.out(b.output(0, 'f32x4'), b.sample(img, smp, b.pick(b.input(0, 'f32x4'), 'xy')))
  return b.finish()
}
const LOD_PIPE = renderSpec({
  name: 'lod', sets: [[{ binding: 0, kind: 'image', stages: ['fragment'] }, { binding: 1, kind: 'sampler', stages: ['fragment'] }]], vertex: smoothVertex(), fragment: lodFragment(), buffers: FLAT_BUFFERS, outputs: [{ format: 'rgba8' }],
})

/**
 * A plane in perspective that fills the picture: the far edge at the top (clip w LOD_FAR), the near edge at the bottom
 * (w 1). u runs along x as 0.5 + LOD_U X and v with depth as LOD_V (w - 1), both linear on the plane, so the two
 * triangles meet without a crease, and the level runs from below 0 at the bottom (magnified) past the last level at
 * the top.
 */
const LOD_FAR = 10
const LOD_U = 0.25
const LOD_V = 1
/** The plane's corners in framebuffer pixels, as drawn: the two triangles of rect(0, 0, 64, 64). */
const LOD_TRIS = rect(0, 0, 64, 64)
/** The plane's six vertices, for smoothVertex: clip x, y, z and w, then u, v, 0, 0. */
export const LOD_VERTICES: Float32Array = new Float32Array(LOD_TRIS.flatMap((t) => t.flatMap(([px, py]) => {
  const w = py === 0 ? LOD_FAR : 1
  const x = (px / 32 - 1) * w
  return [x, (1 - py / 32) * w, 0.5 * w, w, 0.5 + LOD_U * x, LOD_V * (w - 1), 0, 0]
})))

const lod: Scene = {
  name: 'lod',
  rules: ['the implicit level of detail from fine rates of change', 'derivatives and implicit sampling sit at the top level', 'levels coloured 16 units apart', 'A8', 'A1 (grid)'],
  device: {},
  grid: [LOD_TRIS],
  tolerance: () => Object.freeze({ cls: Object.freeze({ c: 'u8', k: 2 } as const), edge: 0, steps: Object.freeze({ within: 16, share: 0.01 }) }),
  run: (instance) => withRig(instance, lod, async (rig) => {
    const texels = new Uint8Array(256 * 127)
    let at = 0
    const regions: { offset: number; level: number }[] = []
    for (let level = 0; level < LOD_LEVELS; level++) {
      const s = 64 >> level
      for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) texels.set(lodColour(level), at + y * 256 + x * 4)
      regions.push({ offset: at, level })
      at += 256 * s
    }
    const up = rig.upload(texels, 'lod texels')
    const img = rig.image({ format: 'rgba8', width: 64, height: 64, levels: LOD_LEVELS, use: ['sampled', 'copy-dst'], label: 'lod levels' })
    const vb = rig.buffer(LOD_VERTICES.byteLength, ['vertex', 'copy-dst'], 'lod plane')
    const target = rig.image({ format: 'rgba8', width: 64, height: 64, use: ['color', 'copy-src'], label: 'lod' })
    const { pipeline, layout, sets } = rig.pipe(LOD_PIPE)
    const sampler = rig.device.createSampler({ ...linear('repeat'), label: 'lod' })
    const l = rig.list()
    l.updateBuffer(vb, 0, LOD_VERTICES)
    move(l, img, 'blank', 'copy-dst')
    l.copyBufferToImage(up, img, regions.map((r) => ({ offset: r.offset, rowBytes: 256, region: { level: r.level, width: 64 >> r.level, height: 64 >> r.level } })))
    move(l, img, 'copy-dst', 'shader-read')
    full(l)
    move(l, target, 'blank', 'color')
    l.beginPass({ colors: [{ view: rig.view(target), load: 'clear', store: 'keep' }] })
    l.bindPipeline(pipeline)
    l.bindVertices(0, [{ buffer: vb }])
    l.bindSets(layout, 0, [rig.set(sets[0], [{ binding: 0, view: rig.view(img) }, { binding: 1, sampler }])])
    l.draw(6)
    l.endPass()
    move(l, target, 'color', 'copy-src')
    rig.grabImage(l, target, { width: 64, height: 64 }, 'lod')
    rig.hostBarrier(l)
    l.end()
    await rig.submit([l])
  }),
}

// ---------------------------------------------------------------------------------------------------
// 13. texel-extent

type Probe = readonly [x: number, y: number, layer: number, level: number, kind: 'i' | 'u']
const ARRAY_PROBES: readonly Probe[] = [
  [0, 0, 0, 0, 'u'], [7, 7, 2, 0, 'u'], [3, 5, 1, 0, 'i'], [8, 0, 0, 0, 'u'], [0, 8, 0, 0, 'i'], [-1, 0, 0, 0, 'i'], [0, -1, 1, 0, 'i'],
  [3, 3, 0, 1, 'u'], [4, 0, 0, 1, 'u'], [1, 1, 2, 2, 'u'], [2, 1, 2, 2, 'i'], [0, 0, 3, 0, 'u'], [0, 0, -1, 0, 'i'], [0, 0, 0, 3, 'u'],
  [0, 0, 0, -1, 'i'], [0xffffffff, 0, 0, 0, 'u'], [-2147483648, 0, 0, 0, 'i'], [5, 2, 2, 0, 'i'],
]
/** Through the view of levels 1 and 2 and layers 1 and 2: positions, levels and layers counted from the view's own. */
const PART_PROBES: readonly Probe[] = [[0, 0, 0, 0, 'u'], [3, 3, 1, 0, 'u'], [4, 0, 0, 0, 'u'], [1, 1, 1, 1, 'i'], [2, 0, 0, 1, 'u'], [0, 0, 2, 0, 'u'], [0, 0, 0, 2, 'i'], [0, 0, -1, 0, 'i']]
const UINT_PROBES: readonly Probe[] = [[0, 0, 0, 0, 'u'], [3, 3, 0, 0, 'u'], [4, 0, 0, 0, 'u'], [1, 1, 0, 1, 'i'], [2, 0, 0, 1, 'u'], [0, 0, 0, 2, 'u'], [-1, 0, 0, 0, 'i']]
const SINT_PROBES: readonly Probe[] = [[0, 0, 0, 0, 'u'], [3, 2, 0, 0, 'i'], [3, 3, 0, 0, 'u'], [4, 0, 0, 0, 'u'], [0, -1, 0, 0, 'i']]
const DEPTH_PROBES: readonly Probe[] = [[0, 0, 0, 0, 'u'], [7, 7, 0, 0, 'u'], [3, 4, 0, 0, 'i'], [4, 4, 0, 0, 'u'], [8, 0, 0, 0, 'u'], [0, 0, 0, 1, 'u']]
/** Extents: image (0 the whole array, 1 the partial view, 2 the uint image, 4 the depth image) and level. */
const EXTENT_PROBES: readonly (readonly [number, number, 'i' | 'u'])[] = [[0, 0, 'u'], [0, 1, 'u'], [0, 2, 'u'], [0, 3, 'u'], [0, -1, 'i'], [0, 7, 'i'], [1, 0, 'u'], [1, 1, 'u'], [1, 5, 'u'], [2, 0, 'u'], [2, 1, 'i'], [2, 9, 'u'], [4, 0, 'u']]

/** A texel of the array image: distinct non-zero bytes per position, layer and level. */
const arrayTexel = (x: number, y: number, layer: number, level: number): number[] => [x * 16 + level * 4 + 1, y * 16 + layer * 4 + 2, 100 + layer * 30 + level * 10, 255 - x - y]
const uintTexel = (x: number, y: number, level: number): number => 1000 + level * 100 + y * 10 + x
const sintTexel = (x: number, y: number): number => (x === 3 && y === 3 ? -2147483648 : -(100 + y * 10 + x))

const TEXEL_ENTRIES: readonly BindingEntry[] = [
  { binding: 0, kind: 'image', stages: ['compute'], dims: '2d-array' },
  { binding: 1, kind: 'image', stages: ['compute'], dims: '2d-array' },
  { binding: 2, kind: 'image', stages: ['compute'], sample: 'uint' },
  { binding: 3, kind: 'image', stages: ['compute'], sample: 'sint' },
  { binding: 4, kind: 'image', stages: ['compute'], sample: 'depth' },
  { binding: 5, kind: 'storage', stages: ['compute'] },
]

function texelModule(): LensModule {
  const b = lens('compute')
  const imgs = [b.image(0, 0, { dims: '2d-array' }), b.image(0, 1, { dims: '2d-array' }), b.image(0, 2, { sample: 'uint' }), b.image(0, 3, { sample: 'sint' }), b.image(0, 4, { sample: 'depth' })]
  const out = b.storage(0, 5, { w: arrayOf('u32') }, { writable: true })
  let k = 0
  const put = (v: Val): void => b.write(out, ['w', k++], v)
  const num = (kind: 'i' | 'u', x: number): Val => (kind === 'i' ? b.i32(x | 0) : b.u32(x >>> 0))
  const at = (p: Probe): Val => b.make(p[4] === 'i' ? 'i32x2' : 'u32x2', num(p[4], p[0]), num(p[4], p[1]))
  const unorm = (t: Val, lane: string): Val => b.cast(b.round(b.mul(b.pick(t, lane), 255)), 'u32')
  for (const [probes, img] of [[ARRAY_PROBES, imgs[0]], [PART_PROBES, imgs[1]]] as const) {
    for (const p of probes) {
      const t = b.texel(img, at(p), { layer: num(p[4], p[2]), level: num(p[4], p[3]) })
      put(b.or(b.or(unorm(t, 'x'), b.shl(unorm(t, 'y'), 8)), b.or(b.shl(unorm(t, 'z'), 16), b.shl(unorm(t, 'w'), 24))))
    }
  }
  for (const p of UINT_PROBES) {
    const t = b.texel(imgs[2], at(p), { level: num(p[4], p[3]) })
    put(b.pick(t, 'x'))
    put(b.pick(t, 'w'))
  }
  for (const p of SINT_PROBES) {
    const t = b.texel(imgs[3], at(p), { level: num(p[4], p[3]) })
    put(b.bits(b.pick(t, 'x'), 'u32'))
    put(b.bits(b.pick(t, 'w'), 'u32'))
  }
  for (const p of DEPTH_PROBES) put(b.bits(b.texel(imgs[4], at(p), { level: num(p[4], p[3]) }), 'u32'))
  for (const [i, level, kind] of EXTENT_PROBES) {
    const e = b.extent(imgs[i], num(kind, level))
    put(b.pick(e, 'x'))
    put(b.pick(e, 'y'))
  }
  return b.finish()
}
const TEXEL_WORDS = (ARRAY_PROBES.length + PART_PROBES.length) + 2 * (UINT_PROBES.length + SINT_PROBES.length) + DEPTH_PROBES.length + 2 * EXTENT_PROBES.length
const TEXEL_PIPE = computeSpec({ name: 'texel-extent', sets: [TEXEL_ENTRIES], module: texelModule() })
/** Depth only: a vertex lens whose position is slot 0 as given, no fragment stage. */
function clipVertex(): LensModule {
  const b = lens('vertex')
  b.position(b.input(0, 'f32x4'))
  return b.finish()
}
const CLIP_BUFFERS: readonly VertexBufferLayout[] = Object.freeze([Object.freeze({ stride: 16, attributes: Object.freeze([Object.freeze({ slot: 0, format: 'f32x4', offset: 0 } as const)]) })])
const DEPTH_HALF_PIPE = renderSpec({ name: 'depth left half', sets: [], vertex: clipVertex(), fragment: null, buffers: CLIP_BUFFERS, outputs: [], depth: { format: 'depth32f', write: true, compare: 'always' } })

const texelExtent: Scene = {
  name: 'texel-extent',
  rules: ['texel reads zero outside the image, level or layer', 'i32 and u32 positions', 'integer and depth images', 'extent clamps the level', 'views of some levels and layers', 'A1 (grid)'],
  device: {},
  grid: [rect(0, 0, 4, 8)],
  tolerance: () => EXACT,
  run: (instance) => withRig(instance, texelExtent, async (rig) => {
    const arr = rig.image({ format: 'rgba8', width: 8, height: 8, layers: 3, levels: 3, use: ['sampled', 'copy-dst'], label: 'array' })
    const uints = rig.image({ format: 'r32u', width: 4, height: 4, levels: 2, use: ['sampled', 'copy-dst'], label: 'uint' })
    const sints = rig.image({ format: 'r32i', width: 4, height: 4, use: ['sampled', 'copy-dst'], label: 'sint' })
    const depth = rig.image({ format: 'depth32f', width: 8, height: 8, use: ['sampled', 'depth'], label: 'depth' })
    // Texels: every level of every layer of the array at rows of 256 bytes; then the integer images.
    const texels = new Uint8Array(256 * 8 * 9 + 256 * 4 * 3)
    let at = 0
    const regions: { arr: { offset: number; layer: number; level: number }[]; uint: { offset: number; level: number }[]; sint: number } = { arr: [], uint: [], sint: 0 }
    for (let layer = 0; layer < 3; layer++) {
      for (let level = 0; level < 3; level++) {
        const s = 8 >> level
        for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) texels.set(arrayTexel(x, y, layer, level), at + y * 256 + x * 4)
        regions.arr.push({ offset: at, layer, level })
        at += 256 * s
      }
    }
    const dv = new DataView(texels.buffer)
    for (let level = 0; level < 2; level++) {
      const s = 4 >> level
      for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) dv.setUint32(at + y * 256 + x * 4, uintTexel(x, y, level), true)
      regions.uint.push({ offset: at, level })
      at += 256 * s
    }
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) dv.setInt32(at + y * 256 + x * 4, sintTexel(x, y), true)
    regions.sint = at
    const up = rig.upload(texels, 'texels')
    const quad = rig.buffer(96, ['vertex', 'copy-dst'], 'left half')
    const out = rig.buffer(TEXEL_WORDS * 4, ['storage', 'copy-src'], 'texel words')
    const { pipeline, layout, sets } = rig.pipe(TEXEL_PIPE)
    const set = rig.set(sets[0], [
      { binding: 0, view: rig.view(arr) },
      { binding: 1, view: rig.view(arr, { dims: '2d-array', levels: { base: 1, count: 2 }, layers: { base: 1, count: 2 } }) },
      { binding: 2, view: rig.view(uints) },
      { binding: 3, view: rig.view(sints) },
      { binding: 4, view: rig.view(depth) },
      { binding: 5, buffer: out },
    ])
    const l = rig.list()
    // Left half of the 8 x 8 depth image, in clip space, at depth 0.625.
    l.updateBuffer(quad, 0, new Float32Array([-1, 1, 0.625, 1, 0, 1, 0.625, 1, -1, -1, 0.625, 1, 0, 1, 0.625, 1, 0, -1, 0.625, 1, -1, -1, 0.625, 1]))
    for (const img of [arr, uints, sints]) move(l, img, 'blank', 'copy-dst')
    move(l, depth, 'blank', 'depth')
    l.copyBufferToImage(up, arr, regions.arr.map((r) => ({ offset: r.offset, rowBytes: 256, region: { layer: r.layer, level: r.level, width: 8 >> r.level, height: 8 >> r.level } })))
    l.copyBufferToImage(up, uints, regions.uint.map((r) => ({ offset: r.offset, rowBytes: 256, region: { level: r.level, width: 4 >> r.level, height: 4 >> r.level } })))
    l.copyBufferToImage(up, sints, [{ offset: regions.sint, rowBytes: 256, region: { width: 4, height: 4 } }])
    full(l)
    l.beginPass({ colors: [], depth: { view: rig.view(depth), load: 'clear', store: 'keep', clear: 0.375 } })
    l.bindPipeline(rig.pipe(DEPTH_HALF_PIPE).pipeline)
    l.bindVertices(0, [{ buffer: quad }])
    l.draw(6)
    l.endPass()
    for (const img of [arr, uints, sints]) move(l, img, 'copy-dst', 'shader-read')
    move(l, depth, 'depth', 'depth-read')
    l.bindPipeline(pipeline)
    l.bindSets(layout, 0, [set])
    l.dispatch(1)
    full(l)
    rig.grabWords(l, out, 0, TEXEL_WORDS * 4, 'texel-extent', exactClasses(TEXEL_WORDS))
    rig.hostBarrier(l)
    l.end()
    await rig.submit([l])
  }),
}

// ---------------------------------------------------------------------------------------------------
// 14. storage

const SENTINEL = 0xeeeeeeee
const STORAGE_ENTRIES: readonly BindingEntry[] = [
  { binding: 0, kind: 'storage', stages: ['compute'] },
  { binding: 1, kind: 'storage', stages: ['compute'] },
  { binding: 2, kind: 'storage', stages: ['compute'] },
  { binding: 3, kind: 'storage-read', stages: ['compute'] },
  { binding: 4, kind: 'storage', stages: ['compute'] },
]
/** What the compute lens reads back into words: reads of a raw block bound with no elements, of a final array, of a typed block. */
const STORAGE_READS = 12

/**
 * Compute, one invocation: a raw block bound with no elements (reads give zero, element writes do nothing, the fixed
 * part is written); a final array bound with six elements (indices past them clamp to the last, a negative i32 to
 * the first); a typed block with fixed arrays read and written at value-held indices that clamp; a read-only block
 * holding the indices, so nothing folds.
 */
function storageModule(): LensModule {
  const b = lens('compute')
  const raw = b.storage(0, 0, { n: 'u32', items: arrayOf('u32x4') }, { writable: true })
  const fin = b.storage(0, 1, { items: arrayOf('u32') }, { writable: true })
  const typed = b.storage(0, 2, { pad: 'u32', arr: arrayOf('i32', 4), g: 'm3', s: { a: 'f32', b: 'u32x2' }, list: arrayOf({ p: 'f32x3', q: 'u32' }, 3) }, { writable: true })
  const idx = b.storage(0, 3, { u: arrayOf('u32', 8), i: arrayOf('i32', 8) })
  const out = b.storage(0, 4, { w: arrayOf('u32') }, { writable: true })
  const u = (k: number): Val => b.read(idx, 'u', k)
  const i = (k: number): Val => b.read(idx, 'i', k)
  let k = 0
  const put = (v: Val): void => b.write(out, ['w', k++], v)
  // Raw, no elements: reads at 0 and at 5 give zero; writes do nothing; n is written.
  put(b.pick(b.read(raw, 'items', u(0)), 'x'))
  put(b.pick(b.read(raw, 'items', u(1)), 'w'))
  b.write(raw, ['items', u(0)], b.make('u32x4', 1, 2, 3, 4))
  b.write(raw, ['n'], b.add(b.read(raw, 'n'), 7))
  // Final array of six: reads at 3, past the end (clamped to 5), at u32 max (5), at i32 -1 (0); then writes.
  put(b.read(fin, 'items', u(2)))
  put(b.read(fin, 'items', u(3)))
  put(b.read(fin, 'items', u(4)))
  put(b.read(fin, 'items', i(0)))
  b.write(fin, ['items', u(2)], 33)
  b.write(fin, ['items', u(3)], 66)
  b.write(fin, ['items', u(4)], 100)
  b.write(fin, ['items', i(0)], 11)
  // Typed: fixed arrays at clamped indices, a grid, a struct, an array of structs.
  put(b.bits(b.read(typed, 'arr', i(0)), 'u32'))
  put(b.bits(b.read(typed, 'arr', u(5)), 'u32'))
  put(b.read(typed, 'list', u(5), 'q'))
  put(b.bits(b.pick(b.read(typed, 'list', i(0), 'p'), 'y'), 'u32'))
  b.write(typed, ['arr', i(0)], -5)
  b.write(typed, ['arr', u(5)], 9)
  b.write(typed, ['g'], b.make('m3', b.make('f32x3', 1, 2, 3), b.make('f32x3', 4, 5, 6), b.make('f32x3', 7, 8, 9)))
  b.write(typed, ['s', 'b'], b.make('u32x2', u(6), u(7)))
  b.write(typed, ['list', u(5), 'q'], 77)
  b.write(typed, ['list', 1, 'p'], b.make('f32x3', 0.5, -0.25, 8))
  put(b.read(raw, 'n'))
  put(b.read(fin, 'items', u(5)))
  put(b.bits(b.read(typed, 's', 'a'), 'u32'))
  put(b.read(typed, 'pad'))
  return b.finish()
}

/** Compute, 16 x 16 invocations: puts to an rgba8 storage image inside it (left 12 columns) and outside it (i32 past both ends, u32 max). */
function putModule(): LensModule {
  const b = lens('compute', { group: [4, 4, 1] })
  const img = b.storageImage(0, 0, 'rgba8')
  const id = b.builtin('global-id')
  const x = b.pick(id, 'x')
  const y = b.pick(id, 'y')
  const level = (v: Val): Val => b.div(b.cast(b.add(b.mul(v, 16), 3), 'f32'), 255)
  const c = b.make('f32x4', level(x), level(y), level(b.add(x, y)), 1)
  b.if(b.lt(x, 12), () => b.put(img, b.make('u32x2', x, y), c))
  const xi = b.cast(x, 'i32')
  const yi = b.cast(y, 'i32')
  b.put(img, b.make('i32x2', b.add(xi, 16), yi), b.make('f32x4', 1, 0, 0, 1))
  b.put(img, b.make('i32x2', b.sub(xi, 16), yi), b.make('f32x4', 0, 1, 0, 1))
  b.put(img, b.make('u32x2', 0xffffffff, y), b.make('f32x4', 0, 0, 1, 1))
  return b.finish()
}

/** Fragment: puts its pixel into an r32u storage image unless (x + y) mod 3 is 0, which discards; writes coverage. */
function putFragment(): LensModule {
  const b = lens('fragment')
  const img = b.storageImage(0, 0, 'r32u')
  const fc = b.cast(b.pick(b.builtin('frag-coord'), 'xy'), 'u32x2')
  const x = b.pick(fc, 'x')
  const y = b.pick(fc, 'y')
  b.if(b.eq(b.rem(b.add(x, y), 3), 0), () => b.discard())
  b.put(img, fc, b.make('u32x4', b.add(b.mul(x, 64), b.add(y, 1)), 0, 0, 0))
  b.out(b.output(0, 'f32'), 0.875)
  return b.finish()
}

const STORAGE_PIPE = computeSpec({ name: 'storage blocks', sets: [STORAGE_ENTRIES], module: storageModule() })
const PUT_PIPE = computeSpec({ name: 'storage put', sets: [[{ binding: 0, kind: 'storage-image', stages: ['compute'], format: 'rgba8' }]], module: putModule() })
/** Partly covers 2 x 2 quads all along its slanted edges. */
const PUT_TRI: Tri = [[3, 3], [43, 23], [3, 43]]
const PUT_FRAGMENT_PIPE = renderSpec({
  name: 'storage put from fragments', sets: [[{ binding: 0, kind: 'storage-image', stages: ['fragment'], format: 'r32u' }]], vertex: plainVertex(64, 64), fragment: putFragment(), buffers: PLAIN_BUFFERS, outputs: [{ format: 'r8' }],
})

const storage: Scene = {
  name: 'storage',
  rules: [
    'a final array is clamped to the elements held; with none held, reads give zero and writes do nothing', 'value-held fixed-array indices are clamped', 'typed fixed blocks',
    'put writes nothing outside', 'storage images write the view\'s first level and first layer', 'discard makes a helper that writes nothing', 'A6', 'A1 (grid)',
  ],
  device: {},
  grid: [[PUT_TRI]],
  tolerance: () => EXACT,
  run: (instance) => withRig(instance, storage, async (rig) => {
    const raw = rig.buffer(256, ['storage', 'copy-src', 'copy-dst'], 'raw')
    const fin = rig.buffer(64, ['storage', 'copy-src', 'copy-dst'], 'final')
    const typed = rig.buffer(256, ['storage', 'copy-src', 'copy-dst'], 'typed')
    const idx = rig.buffer(64, ['storage', 'copy-dst'], 'indices')
    const out = rig.buffer(STORAGE_READS * 4 + 16, ['storage', 'copy-src'], 'storage words')
    const quad = rig.buffer(24, ['vertex', 'copy-dst'], 'put triangle')
    const { pipeline, layout, sets } = rig.pipe(STORAGE_PIPE)
    const set = rig.set(sets[0], [
      { binding: 0, buffer: raw, offset: 0, size: 16 },
      { binding: 1, buffer: fin, offset: 0, size: 24 },
      { binding: 2, buffer: typed },
      { binding: 3, buffer: idx },
      { binding: 4, buffer: out },
    ])
    const img = rig.image({ format: 'rgba8', width: 16, height: 16, use: ['storage', 'copy-src', 'copy-dst'], label: 'put compute' })
    const ints = rig.image({ format: 'r32u', width: 64, height: 64, use: ['storage', 'copy-src', 'copy-dst'], label: 'put fragment' })
    const cover = rig.image({ format: 'r8', width: 64, height: 64, use: ['color', 'copy-src'], label: 'coverage' })
    const fill = rig.upload(new Uint8Array(256 * 64).map((_, i) => (i % 4 === 3 ? 255 : (i * 13) & 127)), 'image fill')
    const zeros = rig.upload(new Uint8Array(256 * 64), 'zeros')
    const put = rig.pipe(PUT_PIPE)
    const putSet = rig.set(put.sets[0], [{ binding: 0, view: rig.view(img) }])
    const frag = rig.pipe(PUT_FRAGMENT_PIPE)
    const fragSet = rig.set(frag.sets[0], [{ binding: 0, view: rig.view(ints) }])
    const l = rig.list()
    l.updateBuffer(raw, 0, new Uint32Array(64).fill(SENTINEL))
    l.updateBuffer(fin, 0, new Uint32Array([10, 20, 30, 40, 50, 60, SENTINEL, SENTINEL, SENTINEL, SENTINEL, SENTINEL, SENTINEL, SENTINEL, SENTINEL, SENTINEL, SENTINEL]))
    // The padding after each column of the grid starts at zero: whether a store of the grid writes it is not pinned.
    l.updateBuffer(typed, 0, new Uint32Array(64).map((_, k) => (k === 11 || k === 15 || k === 19 ? 0 : k + 1)))
    l.updateBuffer(idx, 0, new Uint32Array([0, 5, 3, 1000, 0xffffffff, 7, 0xabc, 0xdef, -1 >>> 0, 0, 0, 0, 0, 0, 0, 0]))
    l.updateBuffer(quad, 0, new Float32Array(PUT_TRI.flat()))
    move(l, img, 'blank', 'copy-dst')
    move(l, ints, 'blank', 'copy-dst')
    l.copyBufferToImage(fill, img, [{ offset: 0, rowBytes: 256, region: { width: 16, height: 16 } }])
    l.copyBufferToImage(zeros, ints, [{ offset: 0, rowBytes: 256, region: { width: 64, height: 64 } }])
    full(l)
    l.bindPipeline(pipeline)
    l.bindSets(layout, 0, [set])
    l.dispatch(1)
    move(l, img, 'copy-dst', 'general')
    move(l, ints, 'copy-dst', 'general')
    l.bindPipeline(put.pipeline)
    l.bindSets(put.layout, 0, [putSet])
    l.dispatch(4, 4)
    move(l, cover, 'blank', 'color')
    l.beginPass({ colors: [{ view: rig.view(cover), load: 'clear', store: 'keep' }] })
    l.bindPipeline(frag.pipeline)
    l.bindSets(frag.layout, 0, [fragSet])
    l.bindVertices(0, [{ buffer: quad }])
    l.draw(3)
    l.endPass()
    full(l)
    move(l, img, 'general', 'copy-src')
    move(l, ints, 'general', 'copy-src')
    move(l, cover, 'color', 'copy-src')
    rig.grabWords(l, out, 0, STORAGE_READS * 4 + 16, 'storage reads', exactClasses(STORAGE_READS + 4))
    rig.grabWords(l, raw, 0, 256, 'raw block', exactClasses(64))
    rig.grabWords(l, fin, 0, 64, 'final array', exactClasses(16))
    rig.grabWords(l, typed, 0, 256, 'typed block', exactClasses(64))
    rig.grabImage(l, img, { width: 16, height: 16 }, 'put compute')
    rig.grabImage(l, ints, { width: 64, height: 64 }, 'put fragment')
    rig.grabImage(l, cover, { width: 64, height: 64 }, 'coverage')
    rig.hostBarrier(l)
    l.end()
    await rig.submit([l])
  }),
}

// ---------------------------------------------------------------------------------------------------
// 15. alu

type ArgKind = 'f32' | 'i32' | 'u32'
interface Arg {
  readonly t: ArgKind
  readonly v: readonly number[]
}
const fa = (...v: number[]): Arg => ({ t: 'f32', v: v.map((x) => Math.fround(x)) })
const ia = (...v: number[]): Arg => ({ t: 'i32', v: v.map((x) => x | 0) })
const ua = (...v: number[]): Arg => ({ t: 'u32', v: v.map((x) => x >>> 0) })

/** How a row's words are compared: a class, or `fexact` (bitwise, or any NaN where the reference gives a NaN). */
type RowClass = WordClass | 'fexact'

interface AluRow {
  readonly name: string
  readonly args: readonly Arg[]
  readonly op: (b: LensBuilder, a: readonly Val[]) => Val
  /** One class for every lane, or one per lane (from the arguments, as f32 values). */
  readonly cls: RowClass | ((lane: number, a: readonly (readonly number[])[]) => RowClass)
  /** A `sub` row: the row that computes the same with its subnormal inputs flushed to zero. */
  readonly alt?: string
}

const MIN_I32 = -2147483648
const FEXACT = 'fexact' as const
const row = (name: string, args: readonly Arg[], op: AluRow['op'], cls: AluRow['cls'] = EXACT_WORD, alt?: string): AluRow => ({ name, args, op, cls, ...(alt === undefined ? {} : { alt }) })
const un = (fn: UnaryFn) => (b: LensBuilder, a: readonly Val[]): Val => b.unary(fn, a[0])
const bin = (fn: BinaryFn) => (b: LensBuilder, a: readonly Val[]): Val => b.binary(fn, a[0], a[1])
const ter = (fn: TernaryFn) => (b: LensBuilder, a: readonly Val[]): Val => b.ternary(fn, a[0], a[1], a[2])
const acc = (fn: AccFn) => (lane: number, a: readonly (readonly number[])[]): RowClass => ({ c: 'acc', fn, x: a.map((v) => v[lane]) })
const chain = (k: number, sum: (lane: number, a: readonly (readonly number[])[]) => number) => (lane: number, a: readonly (readonly number[])[]): RowClass => ({ c: 'chain', k, sum: sum(lane, a) })
const NAN = Number.NaN
const INF = Infinity

/** The exact rules of section 12.1 first (integers, casts, the f32 rules that do not depend on precision, indexing, the loop cap, the domain edges), then the precision classes. */
const ALU_ROWS: readonly AluRow[] = [
  // Integers.
  row('i32 add wraps', [ia(0x7fffffff, MIN_I32), ia(1, -1)], bin('add')),
  row('i32 sub and mul wrap', [ia(MIN_I32, 65536, 46341, -7), ia(1, 65536, 46341, 3)], (b, [x, y]) => b.make('i32x4', b.sub(b.pick(x, 'x'), b.pick(y, 'x')), b.mul(b.pick(x, 'y'), b.pick(y, 'y')), b.mul(b.pick(x, 'z'), b.pick(y, 'z')), b.mul(b.pick(x, 'w'), b.pick(y, 'w')))),
  row('u32 add sub mul wrap', [ua(0xffffffff, 0, 0xffffffff), ua(2, 1, 0xffffffff)], (b, [x, y]) => b.make('u32x3', b.add(b.pick(x, 'x'), b.pick(y, 'x')), b.sub(b.pick(x, 'y'), b.pick(y, 'y')), b.mul(b.pick(x, 'z'), b.pick(y, 'z')))),
  row('i32 division by zero, MIN by -1, truncation', [ia(7, MIN_I32, -7, 7), ia(0, -1, 2, -2)], bin('div')),
  row('i32 remainder by zero, MIN by -1, signs', [ia(7, MIN_I32, -7, 7), ia(0, -1, 2, -2)], bin('rem')),
  row('u32 division and remainder', [ua(7, 7, 0xffffffff, 0xffffffff), ua(0, 0, 3, 10)], (b, [x, y]) => b.make('u32x4', b.div(b.pick(x, 'x'), b.pick(y, 'x')), b.rem(b.pick(x, 'y'), b.pick(y, 'y')), b.div(b.pick(x, 'z'), b.pick(y, 'z')), b.rem(b.pick(x, 'w'), b.pick(y, 'w')))),
  row('u32 shl counts modulo 32', [ua(1, 1, 3, 0x80000001), ua(32, 33, 63, 1)], bin('shl')),
  row('u32 shr counts modulo 32', [ua(0x80000000, 0x80000000, 0xf0, 7), ua(31, 63, 36, 0)], bin('shr')),
  row('i32 shl', [ia(1, 3, -1), ua(31, 35, 64)], bin('shl')),
  row('i32 shr is arithmetic', [ia(MIN_I32, -8, -8, 0x7fffffff), ua(31, 1, 33, 30)], bin('shr')),
  row('i32 abs and neg of MIN', [ia(MIN_I32)], (b, [a]) => b.make('i32x2', b.abs(a), b.neg(a))),
  row('i32 sign', [ia(-5, 0, 9, MIN_I32)], un('sign')),
  row('i32 abs', [ia(-5, 0, 9, -0x7fffffff)], un('abs')),
  row('i32 min max clamp, lo above hi', [ia(-1), ia(1), ia(5)], (b, [x, y, z]) => b.make('i32x4', b.min(x, y), b.max(x, y), b.clamp(z, 3, 1), b.clamp(x, y, z))),
  row('u32 min max', [ua(0xffffffff), ua(1)], (b, [x, y]) => b.make('u32x2', b.min(x, y), b.max(x, y))),
  row('i32 comparisons', [ia(-1), ia(1)], (b, [x, y]) => b.make('boolx4', b.lt(x, y), b.le(y, x), b.gt(x, y), b.ge(x, x))),
  row('u32 comparisons', [ua(0xffffffff), ua(1)], (b, [x, y]) => b.make('boolx4', b.lt(x, y), b.gt(x, y), b.eq(x, x), b.ne(x, y))),
  row('u32 bit operations', [ua(0xf0f0f0f0), ua(0xff00ff00)], (b, [x, y]) => b.make('u32x4', b.and(x, y), b.or(x, y), b.xor(x, y), b.bitnot(x))),
  row('i32 bit operations', [ia(-65536), ia(255)], (b, [x, y]) => b.make('i32x4', b.and(x, y), b.or(x, y), b.xor(x, y), b.bitnot(y))),
  row('bool operations', [fa(1), fa(2)], (b, [x, y]) => {
    const p = b.lt(x, y)
    const q = b.gt(x, y)
    return b.make('boolx4', b.land(p, q), b.lor(p, q), b.xor(p, q), b.not(p))
  }),
  // Casts.
  row('f32 to i32 saturates, NaN gives 0', [fa(NAN, INF, -INF, 3e9)], (b, [a]) => b.cast(a, 'i32x4')),
  row('f32 to i32 truncates', [fa(-3e9, -1.5, 2147483520, 2147483648)], (b, [a]) => b.cast(a, 'i32x4')),
  row('f32 to u32 saturates, NaN gives 0', [fa(NAN, -1, 5e9, 3.99)], (b, [a]) => b.cast(a, 'u32x4')),
  row('f32 to u32 edges', [fa(INF, 4294967040, 4294967296, -0)], (b, [a]) => b.cast(a, 'u32x4')),
  row('i32 and u32 keep the bits', [ia(-1), ua(0x80000000)], (b, [x, y]) => b.make('u32x2', b.cast(x, 'u32'), b.bits(b.cast(y, 'i32'), 'u32'))),
  row('f32 to bool is not zero, NaN true', [fa(NAN, -0, 1e-30, 0)], (b, [a]) => b.cast(a, 'boolx4')),
  row('integers to bool', [ia(0, -1), ua(5, 0)], (b, [x, y]) => b.make('boolx4', b.cast(x, 'boolx2'), b.cast(y, 'boolx2'))),
  row('bool to numbers', [fa(1), fa(2)], (b, [x, y]) => {
    const p = b.lt(x, y)
    return b.make('f32x3', b.cast(p, 'f32'), b.cast(b.cast(p, 'i32'), 'f32'), b.cast(b.gt(x, y), 'f32'))
  }, FEXACT),
  row('u32 to f32 rounds to nearest even', [ua(16777217, 16777219, 0xffffffff, 0xffffff81)], (b, [a]) => b.cast(a, 'f32x4'), FEXACT),
  row('i32 to f32 rounds to nearest even', [ia(-16777217, MIN_I32, 0x7fffffff, 33554435)], (b, [a]) => b.cast(a, 'f32x4'), FEXACT),
  // f32 rules that do not depend on precision.
  row('add rounds once', [fa(0.1, 3e38, -0, 1e-30), fa(0.2, 3e38, -0, -1e-30)], bin('add'), FEXACT),
  row('sub rounds once', [fa(0.3, 0, 1, -3e38), fa(0.1, 0, 1, 3e38)], bin('sub'), FEXACT),
  row('mul rounds once', [fa(0.1, 1e20, -0, 3), fa(3, 1e20, 5, 1 / 3)], bin('mul'), FEXACT),
  row('min gives way to NaN, first zero wins', [fa(NAN, 1, -0, 0), fa(1, NAN, 0, -0)], bin('min'), FEXACT),
  row('max gives way to NaN, first zero wins', [fa(NAN, 2, -0, 0), fa(2, NAN, 0, -0)], bin('max'), FEXACT),
  row('min of two NaN', [fa(NAN), fa(NAN)], bin('min'), FEXACT),
  row('clamp as min(max()), lo above hi and NaN', [fa(5, 0, NAN, 0.5), fa(3, 3, 0, NAN), fa(1, 1, 1, 1)], ter('clamp'), FEXACT),
  row('clamp of signed zeros', [fa(-0, 0), fa(0, -0), fa(1, 1)], ter('clamp'), FEXACT),
  row('saturate: NaN gives 0, -0 stays', [fa(NAN, -0, 2, -1)], un('saturate'), FEXACT),
  row('step: NaN gives 0', [fa(1, NAN, 1, 2), fa(NAN, 1, 1, 1)], bin('step'), FEXACT),
  row('step of signed zeros', [fa(-0), fa(0)], bin('step'), FEXACT),
  row('sign: NaN and zeros give +0', [fa(NAN, -0, 0, -3)], un('sign'), FEXACT),
  row('sign of tiny numbers', [fa(1e-30, -1e-30)], un('sign'), FEXACT),
  row('round takes halves to even', [fa(0.5, 1.5, 2.5, -0.5)], un('round'), FEXACT),
  row('round, more halves', [fa(-1.5, 4194304.5, 0.49999997, -2.5)], un('round'), FEXACT),
  row('floor ceil trunc of -0.5', [fa(-0.5)], (b, [a]) => b.make('f32x3', b.floor(a), b.ceil(a), b.trunc(a)), FEXACT),
  row('trunc', [fa(-1.7, -0, 0, -0.3)], un('trunc'), FEXACT),
  row('abs and neg', [fa(-0, 0, -2, 1)], (b, [a]) => b.make('f32x4', b.pick(b.abs(a), 'xz'), b.pick(b.neg(a), 'yw')), FEXACT),
  row('fract is x - floor(x), 1 just below a whole number', [fa(-0.25, 1e-8, -1e-8, -0)], un('fract'), FEXACT),
  row('fract, more', [fa(8388607.5, INF, -1.5, 3.75)], un('fract'), FEXACT),
  row('bits reinterprets', [ua(0x80000000, 1, 0x7f7fffff, 0x3f800001)], (b, [a]) => b.bits(b.bits(a, 'f32x4'), 'u32x4')),
  // Indexing.
  row('lane is clamped', [fa(10, 20, 30, 40), ua(7), ia(-1), ua(0xffffffff)], (b, [v, i, j, k]) => b.make('f32x3', b.lane(v, i), b.lane(v, j), b.lane(v, k)), FEXACT),
  row('lane of an i32 vector', [ia(1, 2, 3), ia(2)], (b, [v, i]) => b.lane(v, i)),
  // NaN comparisons (A14).
  row('comparisons with NaN are false', [fa(NAN), fa(1)], (b, [x, y]) => b.make('boolx4', b.lt(x, y), b.gt(x, y), b.le(y, x), b.ge(x, x))),
  row('eq and ne with NaN and signed zeros', [fa(NAN), fa(-0), fa(0)], (b, [x, z, o]) => b.make('boolx4', b.eq(x, x), b.ne(x, x), b.eq(z, o), b.ne(z, o))),
  row('ne of NaN and a number, both ways', [fa(NAN), fa(1)], (b, [x, y]) => b.make('boolx2', b.ne(x, y), b.ne(y, x))),
  // The loop cap.
  row('a loop leaves after 65,536 iterations', [ua(100000)], (b, [limit]) => {
    const n = b.var('u32', 0)
    b.loop(() => {
      b.if(b.ge(b.get(n), limit), () => b.break())
      b.set(n, b.add(b.get(n), 1))
    })
    return b.get(n)
  }),
  // The domain edges of the library functions and pow.
  row('sqrt edges', [fa(-1, -0, INF, NAN)], un('sqrt'), FEXACT),
  row('rsqrt edges', [fa(-1, 0, -0, INF)], un('rsqrt'), FEXACT),
  row('log edges', [fa(-1, 0, -0, INF)], un('log'), FEXACT),
  row('log2 edges', [fa(-1, 0, -0, INF)], un('log2'), FEXACT),
  row('exp edges', [fa(INF, -INF, NAN)], un('exp'), FEXACT),
  row('exp2 edges', [fa(INF, -INF, NAN)], un('exp2'), FEXACT),
  row('sin and cos of infinities', [fa(INF, -INF)], (b, [a]) => b.make('f32x4', b.sin(a), b.cos(a)), FEXACT),
  row('tan edges', [fa(INF, -INF, NAN)], un('tan'), FEXACT),
  row('asin and acos outside [-1, 1]', [fa(1.5, -2)], (b, [a]) => b.make('f32x4', b.asin(a), b.acos(a)), FEXACT),
  row('atan of infinities', [fa(INF, -INF)], un('atan'), FEXACT),
  row('atan2 of signed zeros', [fa(0, 0, -0, -0), fa(0, -0, 0, -0)], bin('atan2'), FEXACT),
  row('atan2 with NaN', [fa(NAN, 1), fa(1, NAN)], bin('atan2'), FEXACT),
  row('normalize of a zero vector', [fa(0, 0, 0)], un('normalize'), FEXACT),
  row('pow: exponent NaN or zero, base NaN, base 1 to infinity', [fa(NAN, 2, NAN, 1), fa(0, NAN, 1, INF)], bin('pow'), FEXACT),
  row('pow: infinite exponents', [fa(-1, 2, 2, 0.5), fa(-INF, INF, -INF, INF)], bin('pow'), FEXACT),
  row('pow: infinite bases', [fa(0.5, INF, -INF, -INF), fa(-INF, -1, 3, 2)], bin('pow'), FEXACT),
  row('pow: odd-integer rule', [fa(-INF, 0, -0, -0), fa(-3, -1, -1, 3)], bin('pow'), FEXACT),
  row('pow: zero bases and a negative base', [fa(-0, -8, -0, 0), fa(2, 1 / 3, -2, 3)], bin('pow'), FEXACT),
  // Precision: division (A10), float rem (A9, A10), fma (A11), chains (A9), library functions (A12), subnormals (A13).
  row('division', [fa(1, -7, 1e30, 22), fa(3, 0.1, 3e-7, 7)], bin('div'), { c: 'ulp', k: 3 }),
  row('float rem', [fa(7.5, -5.3, 1, 100.7), fa(2, 1.1, 0.3, -9.9)], bin('rem'), chain(1, (l, [a, b]) => Math.abs(a[l]) + Math.abs(b[l] * Math.trunc(a[l] / b[l])))),
  row('fma', [fa(1.1, 1e-3), fa(2.3, 3), fa(-2.53, 1)], ter('fma'), (l, [a, b]) => ({ c: 'fma', ab: a[l] * b[l] })),
  row('a product plus a sum, as written', [fa(1.1), fa(2.3), fa(-2.53)], (b, [x, y, z]) => b.add(b.mul(x, y), z), chain(1, (_, [x, y, z]) => Math.abs(x[0] * y[0]) + Math.abs(z[0]))),
  row('dot', [fa(1.1, 2.2, 3.3), fa(4.4, -5.5, 6.6)], bin('dot'), chain(3, (_, [x, y]) => x.reduce((n, v, j) => n + Math.abs(v * y[j]), 0))),
  row('cross', [fa(1.5, -2.25, 3.1), fa(0.7, 4.4, -1.3)], bin('cross'), chain(2, (l, [x, y]) => Math.abs(x[(l + 1) % 3] * y[(l + 2) % 3]) + Math.abs(x[(l + 2) % 3] * y[(l + 1) % 3]))),
  row('mix', [fa(1.3, -2), fa(7.9, 5.5), fa(0.37, 0.9)], ter('mix'), chain(2, (l, [a, b, t]) => Math.abs(a[l] * Math.fround(1 - t[l])) + Math.abs(b[l] * t[l]))),
  row('grid times vector', [fa(1.1, 2.2, 3.3), fa(-0.4, 0.5, 0.6), fa(7, -8, 9.5), fa(0.25, -1.75, 3.125)], (b, [c0, c1, c2, v]) => b.mul(b.make('m3', c0, c1, c2), v), chain(3, (l, [c0, c1, c2, v]) => Math.abs(c0[l] * v[0]) + Math.abs(c1[l] * v[1]) + Math.abs(c2[l] * v[2]))),
  row('smoothstep', [fa(0.2, 0), fa(1.7, 1), fa(0.9, 0.37)], ter('smoothstep'), { c: 'abs', e: 2 ** -20 }),
  row('reflect', [fa(0.3, -0.4, 0.5), fa(0, 0.6, 0.8)], bin('reflect'), chain(4, (l, [i, n]) => Math.abs(i[l]) + 2 * Math.abs(n[l]) * n.reduce((s, v, j) => s + Math.abs(v * i[j]), 0))),
  row('sqrt', [fa(2, 1e-20, 12345.678, 0.3)], un('sqrt'), acc('sqrt')),
  row('rsqrt', [fa(3, 1e-10, 7e20, 0.5)], un('rsqrt'), acc('rsqrt')),
  row('exp (the last overflows: not compared)', [fa(1, -10.5, 20.25, 100)], un('exp'), acc('exp')),
  row('exp2', [fa(7.3, -20.1, 0.5, 0.001)], un('exp2'), acc('exp2')),
  row('log', [fa(1.5, 100, 0.7, 1e-10)], un('log'), acc('log')),
  row('log2', [fa(0.7, 1000, 1.9, 3e30)], un('log2'), acc('log2')),
  row('sin (the last is past pi: not compared)', [fa(1, -3, 0.001, 4)], un('sin'), acc('sin')),
  row('cos', [fa(2.5, 0.001, -1, 3.1)], un('cos'), acc('cos')),
  row('tan', [fa(0.7, -1.2, 0.01, 3)], un('tan'), acc('tan')),
  row('asin', [fa(0.5, -0.99, 0.01, 1)], un('asin'), acc('asin')),
  row('acos', [fa(0.3, -0.7, 0.999, -1)], un('acos'), acc('acos')),
  row('atan', [fa(1, -1000, 0.1, 1e-5)], un('atan'), acc('atan')),
  row('atan2', [fa(1, -3, 2, -0.1), fa(2, -0.5, -7, 3)], bin('atan2'), acc('atan2')),
  row('pow', [fa(2, -2, 3, 10), fa(0.5, 3, -2.5, 1.7)], bin('pow'), acc('pow')),
  row('length of two', [fa(3, 4)], un('length'), () => ({ c: 'acc', fn: 'length', x: [3, 4] })),
  row('length of three', [fa(1.1, 2.2, 3.3)], un('length'), (_, [x]) => ({ c: 'acc', fn: 'length', x: [...x] })),
  row('normalize', [fa(3, 4, 12)], un('normalize'), (l, [x]) => ({ c: 'acc', fn: 'normalize', x: [...x], lane: l })),
  row('distance', [fa(1, 2), fa(4, 6.5)], bin('distance'), (_, [x, y]) => ({ c: 'acc', fn: 'distance', x: [...x, ...y] })),
  row('a subnormal sum', [fa(2 ** -149), fa(2 ** -149)], bin('add'), { c: 'sub', alt: -1 }, 'the sum flushed'),
  row('the sum flushed', [fa(0), fa(0)], bin('add'), FEXACT),
  row('a subnormal product of normal numbers', [fa(2 ** -126), fa(0.5)], bin('mul'), { c: 'sub', alt: -1 }),
  row('a subnormal input', [fa(2 ** -140), fa(2 ** 20)], bin('mul'), { c: 'sub', alt: -1 }, 'the input flushed'),
  row('the input flushed', [fa(0), fa(2 ** 20)], bin('mul'), FEXACT),
  row('a subnormal difference', [fa(1.5 * 2 ** -126), fa(2 ** -126)], bin('sub'), { c: 'sub', alt: -1 }),
]

/** Where each row's words start, and how many it has, from the module the rows build. */
interface AluLayout {
  readonly module: LensModule
  readonly inputs: Uint32Array
  readonly rows: readonly { readonly row: AluRow; readonly at: number; readonly words: number }[]
  readonly words: number
}

function aluLayout(rows: readonly AluRow[]): AluLayout {
  const b = lens('compute')
  const inp = b.storage(0, 0, { w: arrayOf('u32') })
  const out = b.storage(0, 1, { w: arrayOf('u32') }, { writable: true })
  const inputs: number[] = []
  const placed: { row: AluRow; at: number; words: number }[] = []
  let k = 0
  for (const r of rows) {
    const vals = r.args.map((a) => {
      const comps = a.v.map((x) => {
        const w = b.read(inp, 'w', inputs.length)
        inputs.push(a.t === 'f32' ? wordOf(x) : x >>> 0)
        return a.t === 'u32' ? w : b.bits(w, a.t)
      })
      return comps.length === 1 ? comps[0] : b.make(vectorOf(a.t, comps.length as 2 | 3 | 4), ...comps)
    })
    const res = r.op(b, vals)
    const n = widthOf(res.t)
    const sc = scalarOf(res.t)
    const asWords = sc === 'bool' ? b.cast(res, vectorOf('u32', n)) : sc === 'u32' ? res : b.bits(res, vectorOf('u32', n))
    for (let j = 0; j < n; j++) b.write(out, ['w', k + j], n === 1 ? asWords : b.pick(asWords, 'xyzw'[j]))
    placed.push({ row: r, at: k, words: n })
    k += n
  }
  return { module: b.finish(), inputs: new Uint32Array(inputs), rows: placed, words: k }
}

const ALU = aluLayout(ALU_ROWS)
const ALU_PIPE = computeSpec({ name: 'alu', sets: [[{ binding: 0, kind: 'storage-read', stages: ['compute'] }, { binding: 1, kind: 'storage', stages: ['compute'] }]], module: ALU.module })

/** The class of every word of the alu table, `fexact` settled by the run's own word (the check takes the reference's). */
function aluClasses(words: Uint32Array): readonly WordClass[] {
  const out: WordClass[] = []
  for (const p of ALU.rows) {
    const args = p.row.args.map((a) => a.v)
    for (let j = 0; j < p.words; j++) {
      const c = typeof p.row.cls === 'function' ? p.row.cls(j, args) : p.row.cls
      if (c === 'fexact') out.push(Number.isNaN(f32Of(words[p.at + j])) ? NAN_WORD : EXACT_WORD)
      else if (c.c === 'sub' && p.row.alt !== undefined) {
        const alt = ALU.rows.find((q) => q.row.name === p.row.alt)
        if (alt === undefined) throw new Error(`alu: no row ${p.row.alt}`)
        out.push({ c: 'sub', alt: alt.at + j })
      } else out.push(c)
    }
  }
  return out
}

const alu: Scene = {
  name: 'alu',
  rules: [
    'i32 and u32 wrap', 'division by zero gives the dividend and remainder 0; MIN / -1 gives MIN', 'shift counts modulo 32; >> on i32 is arithmetic', 'abs(MIN) = MIN',
    'saturating f32 to integer casts, NaN giving 0', 'integer to f32 rounds to nearest even', 'min and max give way to NaN; the first of two signed zeros wins', 'clamp as min(max())',
    'saturate, step, sign', 'round takes halves to even', 'fract as x - floor(x)', 'lane is clamped', 'the loop cap of 65,536', 'the domain edges and pow',
    'A9', 'A10', 'A11', 'A12', 'A13', 'A14',
  ],
  device: {},
  grid: [],
  tolerance: () => EXACT,
  run: (instance) => withRig(instance, alu, async (rig) => {
    const inp = rig.buffer(ALU.inputs.byteLength, ['storage', 'copy-dst'], 'alu inputs')
    const out = rig.buffer(ALU.words * 4, ['storage', 'copy-src'], 'alu words')
    const { pipeline, layout, sets } = rig.pipe(ALU_PIPE)
    const set = rig.set(sets[0], [{ binding: 0, buffer: inp }, { binding: 1, buffer: out }])
    const l = rig.list()
    l.copyBuffer(rig.upload(ALU.inputs, 'alu inputs'), inp, [{ from: 0, to: 0, size: ALU.inputs.byteLength }])
    full(l)
    l.bindPipeline(pipeline)
    l.bindSets(layout, 0, [set])
    l.dispatch(1)
    full(l)
    rig.grabWords(l, out, 0, ALU.words * 4, 'alu', aluClasses)
    rig.hostBarrier(l)
    l.end()
    await rig.submit([l])
  }),
}

// ---------------------------------------------------------------------------------------------------
// 16. discard-deriv

/**
 * Fragment. First a storage write (word 3p of pixel p = 64 y + x). Then t = x y of frag-coord (exact at every pixel
 * centre of 64 x 64), doubled before a discard where (3 x + 5 y) mod 7 < 2, so the helper that discard makes runs on
 * with a value of its own, which its neighbours' fine differences take. Then, at the top level: the fine rates of t
 * (all exact) to the first rgba32f output, and the fine rates along x and y of the interpolated slot 0's x and y to
 * the second (32 bytes, all a pass may take): each a difference of two interpolated values below 1, so within twice
 * A2's bound for one value, 2^-15 (DERIV_RATES); an implicit-level sample at frag-coord / 32, which makes the rates
 * 1/32 of a 64-texel image, a level of exactly 1, and coordinates at level 1's texel centres, so with nearest filters
 * and mips nothing of A7 or A8 is left; and words 3p + 1 (the sample's bytes) and 3p + 2, written only where the
 * pixel was not discarded.
 */
function derivFragment(): LensModule {
  const b = lens('fragment')
  const out = b.storage(0, 0, { w: arrayOf('u32') }, { writable: true })
  const img = b.image(0, 1)
  const smp = b.sampler(0, 2)
  const a = b.input(0, 'f32x4')
  const fc = b.builtin('frag-coord')
  const xy = b.pick(fc, 'xy')
  const at = b.cast(xy, 'u32x2')
  const x = b.pick(at, 'x')
  const y = b.pick(at, 'y')
  const word = b.mul(b.add(b.mul(y, 64), x), 3)
  b.write(out, ['w', word], b.add(b.mul(x, 256), b.add(y, 1)))
  const t = b.var('f32', b.mul(b.pick(fc, 'x'), b.pick(fc, 'y')))
  b.if(b.lt(b.rem(b.add(b.mul(x, 3), b.mul(y, 5)), 7), 2), () => {
    b.set(t, b.mul(b.get(t), 2))
    b.discard()
  })
  const v = b.get(t)
  const width = b.deriv('width', v)
  b.out(b.output(0, 'f32x4'), b.make('f32x4', b.dx(v), b.dy(v), width, v))
  const ax = b.pick(a, 'x')
  const ay = b.pick(a, 'y')
  b.out(b.output(1, 'f32x4'), b.make('f32x4', b.dx(ax), b.dy(ax), b.dx(ay), b.dy(ay)))
  const c = b.cast(b.round(b.mul(b.sample(img, smp, b.mul(xy, 1 / 32)), 255)), 'u32x4')
  b.write(out, ['w', b.add(word, 1)], b.or(b.or(b.pick(c, 'x'), b.shl(b.pick(c, 'y'), 8)), b.or(b.shl(b.pick(c, 'z'), 16), b.shl(b.pick(c, 'w'), 24))))
  b.write(out, ['w', b.add(word, 2)], b.add(b.bits(width, 'u32'), x))
  return b.finish()
}

const DERIV_ENTRIES: readonly BindingEntry[] = [
  { binding: 0, kind: 'storage', stages: ['fragment'] },
  { binding: 1, kind: 'image', stages: ['fragment'] },
  { binding: 2, kind: 'sampler', stages: ['fragment'] },
]
const DERIV_PIPE = renderSpec({
  name: 'discard-deriv', sets: [DERIV_ENTRIES], vertex: smoothVertex(), fragment: derivFragment(), buffers: FLAT_BUFFERS, outputs: [{ format: 'rgba32f' }, { format: 'rgba32f' }],
})

/** A vertex: pixel x and y, clip w, and the value interpolated into slot 0. */
export type DerivVertex = readonly [x: number, y: number, w: number, a: RGBA]
/** One plane of values inside [0, 1], with rates of change that are powers of two. */
const derivPlane = (x: number, y: number): DerivVertex => [x, y, 1, [x / 64, y / 64, (x + y) / 128, 0.75 - x / 256]]
/**
 * The shapes, none overlapping: a rectangle in one plane cut along a (-2, 1) diagonal, so quads across the cut are
 * shaded once for each triangle; a triangle with edges along (2, 1), (-1, 2) and (1, 2), so quads all along them are
 * partly covered; a triangle in perspective; and a rectangle cut along a (2, 1) diagonal into two triangles of
 * different values and perspectives. Every vertex is a whole pixel, so every edge passes at least 1/8 pixel from
 * every pixel centre.
 */
export const DERIV_SHAPES: readonly (readonly (readonly [DerivVertex, DerivVertex, DerivVertex])[])[] = [
  [[derivPlane(2, 2), derivPlane(34, 2), derivPlane(2, 18)], [derivPlane(34, 2), derivPlane(34, 18), derivPlane(2, 18)]],
  [[derivPlane(38, 4), derivPlane(62, 16), derivPlane(53, 34)]],
  [[[4, 24, 1, [0.875, 0.125, 0.2, 0.3]], [30, 37, 2, [0.2, 0.8, 0.6, 0.9]], [4, 50, 0.5, [0.4, 0.5, 1, 0.1]]]],
  [[[34, 42, 1.5, [0.1, 0.9, 0.3, 0.7]], [62, 42, 1, [0.6, 0.4, 0.9, 0.2]], [62, 56, 0.75, [0.3, 0.2, 0.5, 1]]]],
  [[[34, 42, 1, [0.5, 0.25, 0.75, 0.125]], [62, 56, 2, [0.9, 0.7, 0.1, 0.4]], [34, 56, 1.25, [0.2, 0.6, 0.8, 0.6]]]],
]
/**
 * The class of the 'interpolated' picture, which holds fine rates of change of interpolated values: each a difference
 * of two values A2 bounds by max(2^-16 abs(r), 2^-20), all below 1 in magnitude (helpers included:
 * nightglassScenes.test.ts measures it), so within 2 x 2^-16 = 2^-15, whatever the rate itself is.
 */
export const DERIV_RATES: ImageTolerance = tol({ c: 'f32', rel: 0, abs: 2 ** -15 })

/** Level l's texel (i, j) of the sampled image: blue tells the three levels apart. */
export const derivTexel = (i: number, j: number, level: number): number[] => [4 * i + 1, 4 * j + 2, 60 + 80 * level + ((i ^ j) & 15), 255]

const discardDeriv: Scene = {
  name: 'discard-deriv',
  rules: [
    'discard makes a helper that runs on and writes nothing', 'derivatives and implicit sampling sit at the top level', 'fine derivatives: within the row for x, within the column for y',
    'a write before a discard takes place; one after it does not', 'an implicit-level sample after a discard, at a level of exactly 1 and at texel centres, so nothing is left to filter', 'A16',
    'A2 (rates of change of interpolated values, each a difference of two)', 'A1 (grid)',
  ],
  device: {},
  grid: DERIV_SHAPES.map((s) => s.map((t) => t.map(([x, y]) => [x, y] as const) as unknown as Tri)),
  tolerance: (p) => (p.name === 'interpolated' ? DERIV_RATES : EXACT),
  run: (instance) => withRig(instance, discardDeriv, async (rig) => {
    const v: number[] = []
    for (const shape of DERIV_SHAPES) for (const tri of shape) for (const [px, py, w, a] of tri) v.push((px / 32 - 1) * w, (1 - py / 32) * w, 0.5 * w, w, ...a)
    const verts = new Float32Array(v)
    const vb = rig.buffer(verts.byteLength, ['vertex', 'copy-dst'], 'discard-deriv vertices')
    const words = rig.buffer(64 * 64 * 12, ['storage', 'copy-src', 'copy-dst'], 'discard-deriv words')
    const tex = rig.image({ format: 'rgba8', width: 64, height: 64, levels: 3, use: ['sampled', 'copy-dst'], label: 'levels' })
    const texels = new Uint8Array(256 * (64 + 32 + 16))
    let row = 0
    for (let level = 0; level < 3; level++) {
      const s = 64 >> level
      for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) texels.set(derivTexel(i, j, level), (row + j) * 256 + i * 4)
      row += s
    }
    const up = rig.upload(texels, 'levels')
    const sampler = rig.device.createSampler({ mag: 'nearest', min: 'nearest', mip: 'nearest', wrap: 'repeat', label: 'nearest' })
    const derivs = rig.image({ format: 'rgba32f', width: 64, height: 64, use: ['color', 'copy-src'], label: 'derivatives' })
    const interp = rig.image({ format: 'rgba32f', width: 64, height: 64, use: ['color', 'copy-src'], label: 'interpolated' })
    const { pipeline, layout, sets } = rig.pipe(DERIV_PIPE)
    const set = rig.set(sets[0], [{ binding: 0, buffer: words }, { binding: 1, view: rig.view(tex) }, { binding: 2, sampler }])
    const l = rig.list()
    l.updateBuffer(vb, 0, verts)
    l.updateBuffer(words, 0, new Uint32Array(64 * 64 * 3).fill(SENTINEL))
    move(l, tex, 'blank', 'copy-dst')
    l.copyBufferToImage(up, tex, [0, 1, 2].map((level) => ({ offset: 256 * (level === 0 ? 0 : level === 1 ? 64 : 96), rowBytes: 256, region: { level, width: 64 >> level, height: 64 >> level } })))
    full(l)
    move(l, tex, 'copy-dst', 'shader-read')
    for (const img of [derivs, interp]) move(l, img, 'blank', 'color')
    l.beginPass({ colors: [derivs, interp].map((img) => ({ view: rig.view(img), load: 'clear', store: 'keep', clear: [0.125, 0.25, 0.375, 1] as const })) })
    l.bindPipeline(pipeline)
    l.bindSets(layout, 0, [set])
    l.bindVertices(0, [{ buffer: vb }])
    l.draw(verts.length / 8)
    l.endPass()
    full(l)
    for (const img of [derivs, interp]) move(l, img, 'color', 'copy-src')
    rig.grabImage(l, derivs, { width: 64, height: 64 }, 'derivatives')
    rig.grabImage(l, interp, { width: 64, height: 64 }, 'interpolated')
    rig.grabWords(l, words, 0, 64 * 64 * 12, 'discard-deriv words', exactClasses(64 * 64 * 3))
    rig.hostBarrier(l)
    l.end()
    await rig.submit([l])
  }),
}

// ---------------------------------------------------------------------------------------------------
// 17. constants

/** Vertex: slot 0 f32x2, scaled and moved by the constants' first 12 bytes. */
function constantsVertex(): LensModule {
  const b = lens('vertex')
  const k = b.constants({ offset: 'f32x2', scale: 'f32' })
  const p = b.add(b.mul(b.input(0, 'f32x2'), b.read(k, 'scale')), b.read(k, 'offset'))
  b.position(toClip(b, b.make('f32x4', p, 0, 1), 64, 64))
  return b.finish()
}

/** Fragment: the colour in bytes 16 to 31 of the constants. */
function constantsFragment(): LensModule {
  const b = lens('fragment')
  const k = b.constants({ pad: 'f32x4', tint: 'f32x4' })
  b.out(b.output(0, 'f32x4'), b.read(k, 'tint'))
  return b.finish()
}

/** Compute: words slot * 4 + 0..3 of the output take (slot, a, b, c) from the constants. */
function constantsCompute(): LensModule {
  const b = lens('compute')
  const k = b.constants({ slot: 'u32', a: 'u32', b: 'u32', c: 'u32' })
  const out = b.storage(0, 0, { w: arrayOf('u32') }, { writable: true })
  const slot = b.read(k, 'slot')
  const at = b.mul(slot, 4)
  b.write(out, ['w', at], slot)
  b.write(out, ['w', b.add(at, 1)], b.read(k, 'a'))
  b.write(out, ['w', b.add(at, 2)], b.read(k, 'b'))
  b.write(out, ['w', b.add(at, 3)], b.read(k, 'c'))
  return b.finish()
}

const CONSTANTS_DRAW_PIPE = renderSpec({
  name: 'constants draw', sets: [], constants: { size: 32, stages: ['vertex', 'fragment'] }, vertex: constantsVertex(), fragment: constantsFragment(), buffers: PLAIN_BUFFERS, outputs: [{ format: 'rgba8' }],
})
const CONSTANTS_COMPUTE_PIPE = computeSpec({ name: 'constants compute', sets: [[{ binding: 0, kind: 'storage', stages: ['compute'] }]], constants: { size: 16, stages: ['compute'] }, module: constantsCompute() })
/**
 * An 8 x 8 square at the origin, scaled and moved by the constants; where each draw lands (scale, offset), in order. A
 * negative scale turns the square about its offset, into the 8 |scale| square above and left of it.
 */
const CONSTANTS_DRAWS: readonly (readonly [number, number, number])[] = [[1, 2, 2], [1, 16, 2], [2, 30, 2], [2, 30, 2], [1, 50, 2], [2, 2, 30], [2, 40, 30], [-1.5, 40, 30]]

const constants: Scene = {
  name: 'constants',
  rules: ['constants start at zero', 'binding state per list, reset at beginPass and endPass', 'partial setConstants', 'bytes never written read zero', 'constants read by vertex, fragment and compute lenses', 'A1 (grid)'],
  device: {},
  grid: CONSTANTS_DRAWS.map(([s, x, y]) => rect(Math.min(x, x + 8 * s), Math.min(y, y + 8 * s), Math.max(x, x + 8 * s), Math.max(y, y + 8 * s))),
  tolerance: () => EXACT,
  run: (instance) => withRig(instance, constants, async (rig) => {
    const vb = rig.buffer(48, ['vertex', 'copy-dst'], 'square')
    const out = rig.buffer(64, ['storage', 'copy-src', 'copy-dst'], 'constant words')
    const img = rig.image({ format: 'rgba8', width: 64, height: 64, use: ['color', 'copy-src'], label: 'constants' })
    const draw = rig.pipe(CONSTANTS_DRAW_PIPE)
    const comp = rig.pipe(CONSTANTS_COMPUTE_PIPE)
    const set = rig.set(comp.sets[0], [{ binding: 0, buffer: out }])
    const f = (...xs: number[]): Float32Array => new Float32Array(xs)
    const u = (...xs: number[]): Uint32Array => new Uint32Array(xs)
    const l = rig.list()
    l.updateBuffer(vb, 0, f(...rect(0, 0, 8, 8).flat(2)))
    l.zeroBuffer(out, 0, 64)
    full(l)
    // Compute: every constant set; then only the slot; then two partial writes.
    l.bindPipeline(comp.pipeline)
    l.bindSets(comp.layout, 0, [set])
    l.setConstants(comp.layout, 0, u(0, 11, 12, 13))
    l.dispatch(1)
    full(l)
    l.setConstants(comp.layout, 0, u(1))
    l.dispatch(1)
    full(l)
    l.setConstants(comp.layout, 8, u(99))
    l.setConstants(comp.layout, 0, u(2))
    l.dispatch(1)
    full(l)
    move(l, img, 'blank', 'color')
    // Pass 1: every byte set, then partial changes, and two draws with identical constants.
    l.beginPass({ colors: [{ view: rig.view(img), load: 'clear', store: 'keep', clear: [0.125, 0.125, 0.125, 1] }] })
    l.bindPipeline(draw.pipeline)
    l.bindVertices(0, [{ buffer: vb }])
    l.setConstants(draw.layout, 0, f(2, 2, 1, 0, 0.25, 0.75, 0.125, 1))
    l.draw(6)
    l.setConstants(draw.layout, 0, f(16, 2))
    l.draw(6)
    l.setConstants(draw.layout, 0, f(30, 2, 2))
    l.setConstants(draw.layout, 16, f(0.875, 0.375, 0.625, 1))
    l.draw(6)
    l.setConstants(draw.layout, 0, f(30, 2, 2))
    l.draw(6)
    l.setConstants(draw.layout, 0, f(50, 2, 1))
    l.draw(6)
    l.endPass()
    full(l)
    // Pass 2: the constants start at zero again, so the first draw's colour, never written, is transparent black. The
    // second writes the offset and the colour and keeps the first's scale (2). The third writes bytes 8 to 11 alone:
    // scale -1.5 turns the square about the same offset into the clear corner above and left of the second's.
    l.beginPass({ colors: [{ view: rig.view(img), load: 'keep', store: 'keep' }] })
    l.bindPipeline(draw.pipeline)
    l.bindVertices(0, [{ buffer: vb }])
    l.setConstants(draw.layout, 0, f(2, 30, 2))
    l.draw(6)
    l.setConstants(draw.layout, 0, f(40, 30))
    l.setConstants(draw.layout, 16, f(1, 0.875, 0.25, 1))
    l.draw(6)
    l.setConstants(draw.layout, 8, f(-1.5))
    l.draw(6)
    l.endPass()
    // Compute after a pass: only the slot set, so a, b and c read zero.
    l.bindPipeline(comp.pipeline)
    l.bindSets(comp.layout, 0, [set])
    l.setConstants(comp.layout, 0, u(3))
    l.dispatch(1)
    full(l)
    move(l, img, 'color', 'copy-src')
    rig.grabWords(l, out, 0, 64, 'compute constants', exactClasses(16))
    rig.grabImage(l, img, { width: 64, height: 64 }, 'constants')
    rig.hostBarrier(l)
    l.end()
    await rig.submit([l])
  }),
}

// ---------------------------------------------------------------------------------------------------
// 18. bindings

/** Fragment: eleven uniform blocks over sets 0 and 2 (set 1 is never read) and the constants, summed into rgba32f. */
function bindingsFragment(): LensModule {
  const b = lens('fragment')
  const blocks = [
    ...[0, 1, 2, 3, 4, 5].map((k) => b.uniform(0, k, { v: 'f32x4' })),
    ...[0, 1, 2, 3, 4].map((k) => b.uniform(2, k, { v: 'f32x4' })),
  ]
  const k = b.constants({ v: 'f32x4' })
  let sum = b.read(k, 'v')
  for (const u of blocks) sum = b.add(sum, b.read(u, 'v'))
  b.out(b.output(0, 'f32x4'), sum)
  return b.finish()
}

/** Fragment: writes one word of a storage block (the index buffer) and a colour. */
function indexWriterFragment(): LensModule {
  const b = lens('fragment')
  const s = b.storage(0, 0, { w: arrayOf('u32') }, { writable: true })
  b.write(s, ['w', 2], 0xabcd0123)
  b.out(b.output(0, 'f32x4'), b.make('f32x4', 0.25, 0.625, 0.875, 1))
  return b.finish()
}

const UNIFORMS_0: readonly BindingEntry[] = [0, 1, 2, 3, 4, 5].map((binding) => ({ binding, kind: 'uniform', stages: ['fragment'], ...(binding === 0 ? { dynamic: true } : {}) }))
const READ_ONLY_1: readonly BindingEntry[] = [{ binding: 0, kind: 'storage-read', stages: ['fragment'] }]
const UNIFORMS_2: readonly BindingEntry[] = [0, 1, 2, 3, 4].map((binding) => ({ binding, kind: 'uniform', stages: ['fragment'], ...(binding === 2 ? { dynamic: true } : {}) }))
const STORAGE_FRAGMENT: readonly BindingEntry[] = [{ binding: 0, kind: 'storage', stages: ['fragment'] }]
const BINDINGS_PIPE = renderSpec({
  name: 'bindings eleven uniforms', sets: [UNIFORMS_0, READ_ONLY_1, UNIFORMS_2], constants: { size: 16, stages: ['fragment'] }, vertex: plainVertex(16, 16), fragment: bindingsFragment(), buffers: PLAIN_BUFFERS, outputs: [{ format: 'rgba32f' }],
})
const INDEX_WRITER_PIPE = renderSpec({ name: 'bindings index buffer as storage', sets: [STORAGE_FRAGMENT], vertex: plainVertex(16, 16), fragment: indexWriterFragment(), buffers: PLAIN_BUFFERS, outputs: [{ format: 'rgba8' }] })
/** A layout of two sets, only to bind a set at index 1, which the index writer's layout does not have. */
const TWO_SETS: readonly (readonly BindingEntry[])[] = [STORAGE_FRAGMENT, STORAGE_FRAGMENT]
/** Bit k of each uniform's value: every binding, read through the right offset, shows in the sum. */
const uniformValue = (k: number, quad: number): number[] => [2 ** (k - 12), 2 ** (k - 12) * (quad + 1), quad === 3 ? 2 ** (k - 20) : 0, 2 ** (k - 14)]

const bindings: Scene = {
  name: 'bindings',
  rules: ['dynamic offsets on several sets', 'eleven uniform bindings plus constants in one stage', 'a set at an index the pipeline does not read', 'a set the pipeline does not read holding a vertex buffer as writable storage', 'an index buffer with storage use bound for draws that are not indexed', 'A1 (grid)'],
  device: {},
  grid: [rect(0, 0, 8, 8), rect(8, 0, 16, 8), rect(0, 8, 8, 16), rect(8, 8, 16, 16), rect(2, 2, 14, 14)],
  tolerance: () => EXACT,
  run: (instance) => withRig(instance, bindings, async (rig) => {
    // Uniforms: one 256-byte slot each; the two dynamic ones hold four slots, one per quad.
    const slots = 11 + 2 * 3
    const ub = rig.buffer(256 * slots, ['uniform', 'copy-dst'], 'uniforms')
    const data = new Float32Array(64 * slots)
    const staticAt: number[] = []
    let next = 0
    for (let k = 0; k < 11; k++) {
      const dynamic = k === 0 || k === 8
      staticAt.push(next)
      for (let q = 0; q < (dynamic ? 4 : 1); q++) data.set(uniformValue(k, dynamic ? q : 0), (next + q) * 64)
      next += dynamic ? 4 : 1
    }
    const ro = rig.buffer(256, ['storage', 'copy-dst'], 'never read')
    const quads = rig.buffer(4 * 6 * 8, ['vertex', 'copy-dst'], 'quads')
    const vb = rig.buffer(6 * 8, ['vertex', 'storage', 'copy-dst'], 'vertex buffer, also storage')
    const ib = rig.buffer(16, ['index', 'storage', 'copy-src', 'copy-dst'], 'index buffer, also storage')
    const sum = rig.image({ format: 'rgba32f', width: 16, height: 16, use: ['color', 'copy-src'], label: 'sum' })
    const quiet = rig.image({ format: 'rgba8', width: 16, height: 16, use: ['color', 'copy-src'], label: 'index writer' })
    const p1 = rig.pipe(BINDINGS_PIPE)
    const w = (k: number): BindingWrite => ({ binding: k < 6 ? k : k - 6, buffer: ub, offset: 256 * staticAt[k], size: 16 })
    const set0 = rig.set(p1.sets[0], [0, 1, 2, 3, 4, 5].map(w))
    const set1 = rig.set(p1.sets[1], [{ binding: 0, buffer: ro }])
    const set2 = rig.set(p1.sets[2], [6, 7, 8, 9, 10].map(w))
    const p2 = rig.pipe(INDEX_WRITER_PIPE)
    const ibSet = rig.set(p2.sets[0], [{ binding: 0, buffer: ib }])
    const two = rig.device.createPipelineLayout({ sets: TWO_SETS.map((e) => rig.layout(e)) })
    const vbSet = rig.set(rig.layout(STORAGE_FRAGMENT), [{ binding: 0, buffer: vb }])
    const l = rig.list()
    l.updateBuffer(ub, 0, data)
    l.updateBuffer(quads, 0, new Float32Array([...rect(0, 0, 8, 8), ...rect(8, 0, 16, 8), ...rect(0, 8, 8, 16), ...rect(8, 8, 16, 16)].flat(2)))
    l.updateBuffer(vb, 0, new Float32Array(rect(2, 2, 14, 14).flat(2)))
    l.updateBuffer(ib, 0, new Uint32Array([7, 8, 9, 10]))
    l.zeroBuffer(ro, 0, 256)
    full(l)
    move(l, sum, 'blank', 'color')
    move(l, quiet, 'blank', 'color')
    l.beginPass({ colors: [{ view: rig.view(sum), load: 'clear', store: 'keep' }] })
    l.bindPipeline(p1.pipeline)
    l.bindVertices(0, [{ buffer: quads }])
    l.setConstants(p1.layout, 0, new Float32Array([2 ** -1, 0, 2 ** -2, 2 ** -1]))
    l.bindSets(p1.layout, 1, [set1])
    for (let q = 0; q < 4; q++) {
      l.bindSets(p1.layout, 0, [set0], [256 * q])
      l.bindSets(p1.layout, 2, [set2], [256 * (3 - q)])
      l.draw(6, 1, 6 * q)
    }
    l.endPass()
    l.beginPass({ colors: [{ view: rig.view(quiet), load: 'clear', store: 'keep' }] })
    l.bindSets(two, 1, [vbSet])
    l.bindPipeline(p2.pipeline)
    l.bindSets(p2.layout, 0, [ibSet])
    l.bindVertices(0, [{ buffer: vb }])
    l.bindIndices(ib, 0, 'u32')
    l.draw(6)
    l.endPass()
    full(l)
    move(l, sum, 'color', 'copy-src')
    move(l, quiet, 'color', 'copy-src')
    rig.grabWords(l, ib, 0, 16, 'index buffer', exactClasses(4))
    rig.grabImage(l, sum, { width: 16, height: 16 }, 'sum')
    rig.grabImage(l, quiet, { width: 16, height: 16 }, 'index writer')
    rig.hostBarrier(l)
    l.end()
    await rig.submit([l])
  }),
}

// ---------------------------------------------------------------------------------------------------
// 19. indirect

/** The mask the argument words are held under: only the pass that writes the indirect buffer takes it off. */
const INDIRECT_MASK = 0x5a5a5a5a

/**
 * Compute, 64 invocations a group: words 0 to n - 1 of the source, each XOR INDIRECT_MASK, into the destination (an
 * indirect buffer).
 */
function copyWordsModule(): LensModule {
  const b = lens('compute', { group: [64, 1, 1] })
  const k = b.constants({ n: 'u32' })
  const src = b.storage(0, 0, { w: arrayOf('u32') })
  const dst = b.storage(0, 1, { w: arrayOf('u32') }, { writable: true })
  const i = b.pick(b.builtin('global-id'), 'x')
  b.if(b.lt(i, b.read(k, 'n')), () => b.write(dst, ['w', i], b.xor(b.read(src, 'w', i), b.u32(INDIRECT_MASK))))
  return b.finish()
}

/**
 * Compute, one invocation a group: each workgroup writes its linear number plus 1 at word at + 3 + its linear number;
 * workgroup 0 also writes the group count at words at to at + 2.
 */
function groupsModule(): LensModule {
  const b = lens('compute')
  const k = b.constants({ at: 'u32' })
  const out = b.storage(0, 0, { w: arrayOf('u32') }, { writable: true })
  const g = b.builtin('group-id')
  const n = b.builtin('group-count')
  const linear = b.add(b.pick(g, 'x'), b.mul(b.pick(n, 'x'), b.add(b.pick(g, 'y'), b.mul(b.pick(n, 'y'), b.pick(g, 'z')))))
  const at = b.read(k, 'at')
  b.write(out, ['w', b.add(b.add(at, 3), linear)], b.add(linear, 1))
  b.if(b.eq(linear, 0), () => {
    b.write(out, ['w', at], b.pick(n, 'x'))
    b.write(out, ['w', b.add(at, 1)], b.pick(n, 'y'))
    b.write(out, ['w', b.add(at, 2)], b.pick(n, 'z'))
  })
  return b.finish()
}

const COPY_WORDS_PIPE = computeSpec({
  name: 'indirect arguments', sets: [[{ binding: 0, kind: 'storage-read', stages: ['compute'] }, { binding: 1, kind: 'storage', stages: ['compute'] }]], constants: { size: 4, stages: ['compute'] }, module: copyWordsModule(),
})
const GROUPS_PIPE = computeSpec({ name: 'indirect groups', sets: [[{ binding: 0, kind: 'storage', stages: ['compute'] }]], constants: { size: 4, stages: ['compute'] }, module: groupsModule() })

/**
 * The indirect draws, through the vertex reach pipeline, each at its cell (column, row): `draw` takes vertices,
 * instances, first vertex, first instance; `u16` and `u32` take indices, instances, first index, base vertex, first
 * instance. Buffer 0 holds eight whole elements, the instance buffer four, the u16 index buffer twelve indices. Valid
 * numbers draw; each case the direct draw would refuse is skipped: vertices or instances past their buffers, indices
 * past the index buffer, and counts whose sums pass 2^32. So is a first instance other than 0, which a direct draw
 * keeps and only an indirect one skips. No vertex count, no instance: nothing. The indexed ones also draw with base
 * vertices that take every element below 0 or past the buffer (every input but the vertex index reads zero; the
 * stride-0 word too, below 0), and u32 indices at 2^32 - 4 with a base vertex of 8. The last five are drawn with a
 * buffer bound from a byte past its start (`at`): buffer 0 from byte 148, where neither of its attributes has a whole
 * element (12 bytes; no other attribute of the draw limits it); the instance buffer from byte 28, where it holds none;
 * the index buffer at its end, where it holds no index: each skipped, though its numbers lie in range. Then every
 * instance element the instance buffer holds from where it is bound: two from byte 16 and one from byte 24 (shifts 2
 * and 3, so those draws paint two and three cells to the right of their cells). The rgba32f picture holds the
 * unorm8x4 attribute, as vertex-reach's does, so it is compared within 1 ULP of k/255 (A15); the others exactly.
 */
export interface IndirectDraw {
  readonly cell: readonly [number, number]
  readonly kind: 'draw' | 'u16' | 'u32'
  readonly args: readonly number[]
  readonly drawn: boolean
  /** The bytes from which buffer 0, the instance buffer and the index buffer are bound (0 where not given). */
  readonly at?: { readonly vertex?: number; readonly instance?: number; readonly index?: number }
}
export const INDIRECT_DRAWS: readonly IndirectDraw[] = [
  { cell: [0, 0], kind: 'draw', args: [3, 1, 0, 0], drawn: true },
  { cell: [1, 0], kind: 'draw', args: [3, 1, 0, 1], drawn: false },
  { cell: [2, 0], kind: 'draw', args: [3, 1, 6, 0], drawn: false },
  { cell: [3, 0], kind: 'draw', args: [3, 5, 0, 0], drawn: false },
  { cell: [0, 1], kind: 'draw', args: [3, 2, 1, 0], drawn: true },
  { cell: [2, 1], kind: 'draw', args: [0, 1, 0, 0], drawn: false },
  { cell: [3, 1], kind: 'draw', args: [3, 0, 0, 0], drawn: false },
  { cell: [0, 2], kind: 'draw', args: [3, 1, 0xfffffffe, 0], drawn: false },
  { cell: [1, 2], kind: 'draw', args: [3, 1, 5, 0], drawn: true },
  { cell: [2, 2], kind: 'draw', args: [0xffffffff, 1, 1, 0], drawn: false },
  { cell: [3, 2], kind: 'u16', args: [3, 1, 0, 0, 0], drawn: true },
  { cell: [0, 3], kind: 'u16', args: [3, 1, 3, -4, 0], drawn: true },
  { cell: [1, 3], kind: 'u16', args: [3, 1, 0, -20, 0], drawn: true },
  { cell: [2, 3], kind: 'u16', args: [3, 1, 0, 100, 0], drawn: true },
  { cell: [3, 3], kind: 'u16', args: [3, 1, 10, 0, 0], drawn: false },
  { cell: [0, 4], kind: 'u16', args: [3, 1, 0xffffffff, 0, 0], drawn: false },
  { cell: [1, 4], kind: 'u16', args: [3, 1, 0, 0, 2], drawn: false },
  { cell: [2, 4], kind: 'u16', args: [3, 5, 0, 0, 0], drawn: false },
  { cell: [3, 4], kind: 'u16', args: [0, 1, 0, 0, 0], drawn: false },
  { cell: [0, 5], kind: 'u16', args: [3, 2, 6, 0, 0], drawn: true },
  { cell: [2, 5], kind: 'u16', args: [0xffffffff, 1, 2, 0, 0], drawn: false },
  { cell: [3, 5], kind: 'u16', args: [3, 1, 9, 2, 0], drawn: true },
  { cell: [0, 6], kind: 'u32', args: [3, 1, 0, 8, 0], drawn: true },
  { cell: [1, 6], kind: 'u32', args: [3, 1, 3, -1, 0], drawn: true },
  { cell: [0, 7], kind: 'draw', args: [3, 1, 0, 0], drawn: false, at: { vertex: 148 } },
  { cell: [1, 7], kind: 'draw', args: [3, 1, 0, 0], drawn: false, at: { instance: 28 } },
  { cell: [2, 7], kind: 'u16', args: [3, 1, 0, 0, 0], drawn: false, at: { index: 24 } },
  { cell: [0, 6], kind: 'draw', args: [3, 2, 0, 0], drawn: true, at: { instance: 16 } },
  { cell: [0, 7], kind: 'u16', args: [3, 1, 0, 0, 0], drawn: true, at: { instance: 24 } },
]
const INDIRECT_U16 = [0, 1, 2, 4, 5, 6, 3, 0, 1, 1, 2, 3]
const INDIRECT_U32 = [0xfffffffc, 0xfffffffd, 0xfffffffe, 1, 2, 3]
/** The bytes of buffer 0 (eight whole elements), the instance buffer (four) and the u16 index buffer (twelve indices). */
export const INDIRECT_BYTES = Object.freeze({ vertex: 8 * 20, instance: 4 * 8, u16: INDIRECT_U16.length * 2 })
/**
 * The indirect dispatches (x, y, z) and the word each writes from. The device opens with a `groups` limit of 1000:
 * (1000, 1, 1), (1, 1000, 1) and (1, 1, 1000) run a thousand groups each, (2, 3, 4) twenty-four, (0, 5, 1) none, and
 * each one past 1000 along an axis is skipped, so the words from 3104, where they would write, keep the sentinel the
 * buffer starts with.
 */
const INDIRECT_DISPATCHES: readonly { readonly groups: readonly [number, number, number]; readonly at: number }[] = [
  { groups: [1000, 1, 1], at: 0 },
  { groups: [2, 3, 4], at: 1008 },
  { groups: [0, 5, 1], at: 1040 },
  { groups: [1, 1000, 1], at: 1088 },
  { groups: [1, 1, 1000], at: 2096 },
  { groups: [1001, 1, 1], at: 3104 },
  { groups: [1, 1001, 1], at: 3104 },
  { groups: [1, 1, 1001], at: 3104 },
  { groups: [65536, 1, 1], at: 3104 },
  { groups: [0xffffffff, 0xffffffff, 1], at: 3104 },
]
/** The words of the groups buffer: a direct dispatch of three groups after the indirect ones writes from word 1072. */
const GROUP_WORDS = 3104 + 1040

/** The probe a drawn indirect draw makes, for its grid shapes: its instance elements from where the instance buffer is bound. */
function indirectProbe(d: IndirectDraw): Reach {
  const [count, instances, first] = d.args
  const firstInstance = (d.at?.instance ?? 0) / 8
  if (d.kind === 'draw') return { cell: d.cell, kind: 'draw', count, first, instances, firstInstance }
  const list = d.kind === 'u16' ? INDIRECT_U16 : INDIRECT_U32
  const from = first + (d.at?.index ?? 0) / 2
  return { cell: d.cell, kind: d.kind, count, indices: list.slice(from, from + count), base: d.args[3], instances, firstInstance }
}

const indirect: Scene = {
  name: 'indirect',
  rules: [
    'indirect numbers are read from the buffer when the command runs', 'an indirect draw or dispatch the direct one would refuse is skipped', 'an indirect draw whose first instance is not 0 draws nothing',
    'an attribute whose bytes lie outside its buffer, or whose element is negative, reads zero', 'the groups limit the device opens with', 'A15', 'A1 (grid)',
  ],
  device: { limits: { groups: 1000 } },
  grid: INDIRECT_DRAWS.filter((d) => d.drawn).flatMap((d) => reachTris(indirectProbe(d)).map((t) => [t])),
  tolerance: (p) => (p.format === 'rgba32f' ? tol({ c: 'f32', rel: 2 ** -23, abs: 0 }) : EXACT),
  run: (instance) => withRig(instance, indirect, async (rig) => {
    // The arguments: draws first (four or five words each), then dispatches (three each), written into the indirect
    // buffer by a compute pass at the start of the submit, from words held under INDIRECT_MASK: a copy of the host's
    // words into the indirect buffer cannot stand in for the pass.
    const words: number[] = []
    const drawAt = INDIRECT_DRAWS.map((d) => {
      const at = words.length * 4
      words.push(...d.args.map((x) => x >>> 0))
      return at
    })
    const dispatchAt = INDIRECT_DISPATCHES.map((d) => {
      const at = words.length * 4
      words.push(...d.groups)
      return at
    })
    const source = rig.buffer(words.length * 4, ['storage', 'copy-dst'], 'argument words')
    const args = rig.buffer(words.length * 4, ['storage', 'indirect', 'copy-src'], 'indirect arguments')
    const vb = rig.buffer(INDIRECT_BYTES.vertex, ['vertex', 'copy-dst'], 'colour and unorm8x4')
    const shifts = rig.buffer(INDIRECT_BYTES.instance, ['vertex', 'copy-dst'], 'instance shifts')
    const same = rig.buffer(4, ['vertex', 'copy-dst'], 'stride 0')
    const none = rig.buffer(16, ['vertex', 'copy-dst'], 'no attributes')
    const ib16 = rig.buffer(INDIRECT_BYTES.u16, ['index', 'copy-dst'], 'u16 indices')
    const ib32 = rig.buffer(INDIRECT_U32.length * 4, ['index', 'copy-dst'], 'u32 indices')
    const groups = rig.buffer(GROUP_WORDS * 4, ['storage', 'copy-src', 'copy-dst'], 'groups')
    const images = reachTargets(rig, 'indirect')
    const copy = rig.pipe(COPY_WORDS_PIPE)
    const copySet = rig.set(copy.sets[0], [{ binding: 0, buffer: source }, { binding: 1, buffer: args }])
    const draw = rig.pipe(REACH_PIPE)
    const count = rig.pipe(GROUPS_PIPE)
    const countSet = rig.set(count.sets[0], [{ binding: 0, buffer: groups }])
    const l = rig.list()
    l.copyBuffer(rig.upload(new Uint32Array(words.map((w) => (w ^ INDIRECT_MASK) >>> 0)), 'argument words'), source, [{ from: 0, to: 0, size: words.length * 4 }])
    l.copyBuffer(rig.upload(new Uint32Array(GROUP_WORDS).fill(SENTINEL), 'sentinels'), groups, [{ from: 0, to: 0, size: GROUP_WORDS * 4 }])
    l.updateBuffer(vb, 0, reachVertexBytes(8, false))
    l.updateBuffer(shifts, 0, new Float32Array(REACH_SHIFTS))
    l.updateBuffer(same, 0, new Uint32Array([REACH_SAME]))
    l.updateBuffer(none, 0, new Uint32Array([1, 2, 3, 4]))
    l.updateBuffer(ib16, 0, new Uint16Array(INDIRECT_U16))
    l.updateBuffer(ib32, 0, new Uint32Array(INDIRECT_U32))
    full(l)
    l.bindPipeline(copy.pipeline)
    l.bindSets(copy.layout, 0, [copySet])
    l.setConstants(copy.layout, 0, new Uint32Array([words.length]))
    l.dispatch(Math.ceil(words.length / 64))
    full(l)
    reachPass(rig, l, images)
    l.bindPipeline(draw.pipeline)
    l.bindVertices(0, [{ buffer: vb }, { buffer: shifts }, { buffer: none }, { buffer: same }])
    let bound = [0, 0]
    INDIRECT_DRAWS.forEach((d, i) => {
      const from = [d.at?.vertex ?? 0, d.at?.instance ?? 0]
      if (from[0] !== bound[0] || from[1] !== bound[1]) l.bindVertices(0, [{ buffer: vb, offset: from[0] }, { buffer: shifts, offset: from[1] }])
      bound = from
      l.setConstants(draw.layout, 0, new Float32Array([16 * d.cell[0], 8 * d.cell[1]]))
      if (d.kind === 'draw') {
        l.drawIndirect(args, drawAt[i])
        return
      }
      l.bindIndices(d.kind === 'u16' ? ib16 : ib32, d.at?.index ?? 0, d.kind)
      l.drawIndexedIndirect(args, drawAt[i])
    })
    l.endPass()
    l.bindPipeline(count.pipeline)
    l.bindSets(count.layout, 0, [countSet])
    INDIRECT_DISPATCHES.forEach((d, i) => {
      l.setConstants(count.layout, 0, new Uint32Array([d.at]))
      l.dispatchIndirect(args, dispatchAt[i])
      full(l)
    })
    l.setConstants(count.layout, 0, new Uint32Array([1072]))
    l.dispatch(3)
    full(l)
    grabReach(rig, l, images, 'indirect')
    rig.grabWords(l, args, 0, words.length * 4, 'indirect arguments', exactClasses(words.length))
    rig.grabWords(l, groups, 0, GROUP_WORDS * 4, 'groups', exactClasses(GROUP_WORDS))
    rig.hostBarrier(l)
    l.end()
    await rig.submit([l])
  }),
}

// ---------------------------------------------------------------------------------------------------
// 20. unwritten-position

/**
 * Vertex: slot 0 f32x2 framebuffer pixels, slot 1 u32 a flag, slot 2 f32x4 the colour, passed on flat at slot 0; with
 * `taken`, the colour turned over (1 - c in each colour channel, so a cell this pipeline draws shows a colour the other
 * never gives) and slots 1 to 15 carrying values too, so all 16 locations are taken. A vertex whose flag is not 0
 * returns before it writes its position.
 */
function unwrittenVertex(taken: boolean): LensModule {
  const b = lens('vertex')
  const p = b.input(0, 'f32x2')
  const flag = b.input(1, 'u32')
  const c = b.input(2, 'f32x4')
  b.out(b.output(0, 'f32x4', { flat: true }), taken ? b.make('f32x4', b.sub(1, b.pick(c, 'xyz')), b.pick(c, 'w')) : c)
  if (taken) for (let s = 1; s < LENS_LIMITS.ports; s++) b.out(b.output(s, 'f32x4', { flat: true }), b.mul(c, s))
  b.if(b.ne(flag, 0), () => b.return())
  b.position(toClip(b, b.make('f32x4', p, 0, 1), 64, 64))
  return b.finish()
}

const UNWRITTEN_BUFFERS: readonly VertexBufferLayout[] = Object.freeze([
  Object.freeze({
    stride: 28,
    attributes: Object.freeze([Object.freeze({ slot: 0, format: 'f32x2', offset: 0 } as const), Object.freeze({ slot: 1, format: 'u32', offset: 8 } as const), Object.freeze({ slot: 2, format: 'f32x4', offset: 12 } as const)]),
  }),
])
const UNWRITTEN_FREE = renderSpec({ name: 'unwritten position, a location free', sets: [], vertex: unwrittenVertex(false), fragment: flatFragment(), buffers: UNWRITTEN_BUFFERS, outputs: [{ format: 'rgba8' }] })
const UNWRITTEN_TAKEN = renderSpec({ name: 'unwritten position, all locations taken', sets: [], vertex: unwrittenVertex(true), fragment: flatFragment(), buffers: UNWRITTEN_BUFFERS, outputs: [{ format: 'rgba8' }] })

/**
 * Cell c (16 x 16, four to a row) holds a 12 x 6 rectangle split along its diagonal from top right to bottom left
 * (grid-safe: (2, -1)) into triangle A (top left) and triangle B (bottom right). `a` and `b` list the vertices of each
 * that write no position (0, 1, 2 in drawing order; B's vertex 1 is the corner opposite the diagonal): B with each one
 * alone, two, and all three; A with its first and its last; and both whole. Cells 0 to 7 are drawn by the pipeline
 * with a free location, 8 to 15 (the same eight again) by the one with all 16 taken.
 */
export const UNWRITTEN_CELLS: readonly { readonly a: readonly number[]; readonly b: readonly number[] }[] = [
  { a: [], b: [0] }, { a: [], b: [1] }, { a: [], b: [2] }, { a: [], b: [0, 1, 2] }, { a: [], b: [1, 2] }, { a: [], b: [] }, { a: [0], b: [] }, { a: [2], b: [1] },
]
function unwrittenTris(c: number): readonly [Tri, Tri] {
  const ox = 16 * (c % 4) + 2
  const oy = 16 * Math.floor(c / 4) + 5
  const tl: Point = [ox, oy]
  const tr: Point = [ox + 12, oy]
  const bl: Point = [ox, oy + 6]
  const br: Point = [ox + 12, oy + 6]
  return [[tl, tr, bl], [tr, br, bl]]
}

const unwrittenPosition: Scene = {
  name: 'unwritten-position',
  rules: ['a triangle with a vertex that wrote no position draws nothing', 'a vertex lens may return before it writes its position', 'A17', 'A1'],
  device: {},
  grid: [],
  tolerance: () => tol({ c: 'u8', k: 0 }, 0.01),
  run: (instance) => withRig(instance, unwrittenPosition, async (rig) => {
    const view = new DataView(new ArrayBuffer(16 * 6 * 28))
    for (let c = 0; c < 16; c++) {
      const cell = UNWRITTEN_CELLS[c % 8]
      unwrittenTris(c).forEach((tri, t) => tri.forEach(([x, y], v) => {
        const at = ((c * 2 + t) * 3 + v) * 28
        view.setFloat32(at, x, true)
        view.setFloat32(at + 4, y, true)
        view.setUint32(at + 8, (t === 0 ? cell.a : cell.b).includes(v) ? 1 : 0, true)
        PALETTE[(2 * c + t) % 10].forEach((k, i) => view.setFloat32(at + 12 + 4 * i, k, true))
      }))
    }
    const vb = rig.buffer(view.byteLength, ['vertex', 'copy-dst'], 'unwritten vertices')
    const img = rig.image({ format: 'rgba8', width: 64, height: 64, use: ['color', 'copy-src'], label: 'unwritten position' })
    const l = rig.list()
    l.updateBuffer(vb, 0, new Uint8Array(view.buffer))
    full(l)
    move(l, img, 'blank', 'color')
    l.beginPass({ colors: [{ view: rig.view(img), load: 'clear', store: 'keep', clear: [0.125, 0.25, 0.375, 1] }] })
    l.bindVertices(0, [{ buffer: vb }])
    l.bindPipeline(rig.pipe(UNWRITTEN_FREE).pipeline)
    l.draw(48)
    l.bindPipeline(rig.pipe(UNWRITTEN_TAKEN).pipeline)
    l.draw(48, 1, 48)
    l.endPass()
    move(l, img, 'color', 'copy-src')
    rig.grabImage(l, img, { width: 64, height: 64 }, 'unwritten position')
    rig.hostBarrier(l)
    l.end()
    await rig.submit([l])
  }),
}

// ---------------------------------------------------------------------------------------------------
// 21. limits

/**
 * The 16 vertex attributes, two to each of the 8 vertex buffers (slots 2k and 2k + 1 in buffer k; buffer 5 at the
 * instance rate). Slot 0 is the position in pixels of the 16 x 16 picture.
 */
const LIMIT_SLOTS: readonly VertexFormat[] = ['f32x2', 'u32', 'u32x2', 'i32', 'f32', 'unorm8x4', 'u32x4', 'i32x2', 'u32x3', 'f32x2', 'i32x4', 'u32', 'f32x4', 'i32x3', 'u32', 'f32x3']
const LIMIT_INSTANCED = 5
const limitType = (f: VertexFormat): ValueType => (f === 'unorm8x4' ? 'f32x4' : f)
const limitBytes = (f: VertexFormat): number => (f === 'unorm8x4' ? 4 : 4 * widthOf(f))
const LIMIT_BUFFERS: readonly VertexBufferLayout[] = Object.freeze(Array.from({ length: 8 }, (_, k): VertexBufferLayout => {
  const [a, b] = [LIMIT_SLOTS[2 * k], LIMIT_SLOTS[2 * k + 1]]
  return Object.freeze({
    stride: limitBytes(a) + limitBytes(b),
    ...(k === LIMIT_INSTANCED ? { rate: 'instance' as const } : {}),
    attributes: Object.freeze([Object.freeze({ slot: 2 * k, format: a, offset: 0 }), Object.freeze({ slot: 2 * k + 1, format: b, offset: limitBytes(a) })]),
  })
}))

/**
 * One slot's value folded into a u32 below 1024: the sum of its components, component c weighted 2c + 1. Slot 0's
 * components are whole pixels, the unorm8x4 slot's bytes come back as round(255 x), and the i32 slots' components
 * are moved up by 16. So every component is a whole number from 0 to 63 and the sum stays below 1024.
 */
function limitFold(b: LensBuilder, v: Val, f: VertexFormat): Val {
  const n = widthOf(limitType(f))
  const one = (c: Val): Val => (f === 'unorm8x4' ? b.cast(b.round(b.mul(c, 255)), 'u32') : scalarOf(limitType(f)) === 'f32' ? b.cast(c, 'u32') : scalarOf(limitType(f)) === 'i32' ? b.cast(b.add(c, 16), 'u32') : c)
  let sum: Val | null = null
  for (let c = 0; c < n; c++) {
    const term = b.mul(one(n === 1 ? v : b.pick(v, 'xyzw'[c])), 2 * c + 1)
    sum = sum === null ? term : b.add(sum, term)
  }
  return sum as Val
}

/**
 * Vertex: all 16 attributes read; with 16 values, each passed on flat at its own location; with 15, slot 15 folded
 * into location 14's value, so the fragment lens can read front-facing as the sixteenth.
 */
function limitsVertex(values: 15 | 16): LensModule {
  const b = lens('vertex')
  const ins = LIMIT_SLOTS.map((f, k) => b.input(k, limitType(f)))
  for (let k = 0; k < values; k++) {
    if (values === 15 && k === 14) b.out(b.output(14, 'u32', { flat: true }), b.add(ins[14], limitFold(b, ins[15], LIMIT_SLOTS[15])))
    else b.out(b.output(k, limitType(LIMIT_SLOTS[k]), { flat: true }), ins[k])
  }
  b.position(toClip(b, b.make('f32x4', ins[0], 0, 1), 16, 16))
  return b.finish()
}

/** The 8 colour attachments: 2 bytes, 2 of padding, then 7 of 4 bytes, 32 in all as WebGPU counts them (limits.colorBytes). */
const LIMIT_FORMATS = ['r16f', 'r32u', 'r32i', 'r32f', 'rg16f', 'r32u', 'r32u', 'r32u'] as const

/**
 * Fragment: the 16 values read (with `facing`, 15 and front-facing as the sixteenth), each folded below 1024, and
 * packed into the 8 attachments so that every value shows: r16f r0; r32u r1 r2; r32i the bits of not (r3 r4); r32f
 * 1024 r5 + r6; rg16f r7 and r8; r32u r9 r10, r11 r12, and r13 r14 r15 (10 bits each).
 */
function limitsFragment(facing: boolean): LensModule {
  const b = lens('fragment')
  const r: Val[] = []
  for (let k = 0; k < 16; k++) {
    if (facing && k === 15) r.push(b.cast(b.builtin('front-facing'), 'u32'))
    else if (facing && k === 14) r.push(b.input(14, 'u32', { flat: true }))
    else r.push(limitFold(b, b.input(k, limitType(LIMIT_SLOTS[k]), { flat: true }), LIMIT_SLOTS[k]))
  }
  const pair = (i: number, j: number): Val => b.or(b.shl(r[i], 16), r[j])
  b.out(b.output(0, 'f32'), b.cast(r[0], 'f32'))
  b.out(b.output(1, 'u32'), pair(1, 2))
  b.out(b.output(2, 'i32'), b.bits(b.bitnot(pair(3, 4)), 'i32'))
  b.out(b.output(3, 'f32'), b.cast(b.add(b.mul(r[5], 1024), r[6]), 'f32'))
  b.out(b.output(4, 'f32x2'), b.cast(b.make('u32x2', r[7], r[8]), 'f32x2'))
  b.out(b.output(5, 'u32'), pair(9, 10))
  b.out(b.output(6, 'u32'), pair(11, 12))
  b.out(b.output(7, 'u32'), b.or(b.or(b.shl(r[13], 20), b.shl(r[14], 10)), r[15]))
  return b.finish()
}

const LIMIT_OUTPUTS: readonly ColorOutput[] = LIMIT_FORMATS.map((format) => ({ format }))
const LIMITS_VALUES_PIPE = renderSpec({ name: 'limits: 16 values', sets: [], vertex: limitsVertex(16), fragment: limitsFragment(false), buffers: LIMIT_BUFFERS, outputs: LIMIT_OUTPUTS })
const LIMITS_FACING_PIPE = renderSpec({ name: 'limits: 15 values and front-facing', sets: [], vertex: limitsVertex(15), fragment: limitsFragment(true), buffers: LIMIT_BUFFERS, outputs: LIMIT_OUTPUTS })
/**
 * Four triangles, each with values of its own: two drawn by the pipeline of 16 values (top), two by the one with
 * front-facing (bottom), wound opposite ways. Edges run along the axes and (2, -1), so every one passes at least 1/8
 * pixel from every pixel centre.
 */
const LIMIT_TRIS: readonly Tri[] = [[[1, 1], [13, 1], [1, 7]], [[15, 2], [15, 8], [3, 8]], [[1, 9], [13, 9], [1, 15]], [[15, 10], [3, 16], [15, 16]]]
/** Component c of slot k for element e (a vertex, or for the instance-rate buffer an instance): a whole number from 1 to 31. */
const limitValue = (e: number, k: number, c: number): number => ((e * 7 + k * 3 + c * 5) % 31) + 1

/** Buffer k's bytes: one element per vertex (12), or per triangle for the instance-rate buffer (4). */
function limitBuffer(k: number): Uint8Array {
  const count = k === LIMIT_INSTANCED ? LIMIT_TRIS.length : 3 * LIMIT_TRIS.length
  const layout = LIMIT_BUFFERS[k]
  const view = new DataView(new ArrayBuffer(layout.stride * count))
  for (let e = 0; e < count; e++) {
    for (const a of layout.attributes) {
      const at = e * layout.stride + a.offset
      const t = limitType(a.format)
      for (let c = 0; c < widthOf(t); c++) {
        const x = limitValue(e, a.slot, c)
        if (a.slot === 0) view.setFloat32(at + 4 * c, LIMIT_TRIS[Math.floor(e / 3)][e % 3][c], true)
        else if (a.format === 'unorm8x4') view.setUint8(at + c, 2 * x + 1)
        else if (scalarOf(t) === 'f32') view.setFloat32(at + 4 * c, x, true)
        else if (scalarOf(t) === 'i32') view.setInt32(at + 4 * c, x - 16, true)
        else view.setUint32(at + 4 * c, x, true)
      }
    }
  }
  return new Uint8Array(view.buffer)
}

/** Compute: workgroups of 256 invocations; each writes its local id and group (word 2i) and its global id and group count (word 2i + 1), i its local index plus 256 times its group. */
function groupModule(group: readonly [number, number, number]): LensModule {
  const b = lens('compute', { group: [group[0], group[1], group[2]] })
  const out = b.storage(0, 0, { w: arrayOf('u32') }, { writable: true })
  const lid = b.builtin('local-id')
  const g = b.builtin('group-id')
  const gid = b.builtin('global-id')
  const i = b.add(b.builtin('local-index'), b.mul(b.pick(g, 'x'), 256))
  const pack = (v: Val, last: Val): Val => b.or(b.or(b.pick(v, 'x'), b.shl(b.pick(v, 'y'), 9)), b.or(b.shl(b.pick(v, 'z'), 18), b.shl(last, 27)))
  b.write(out, ['w', b.mul(i, 2)], pack(lid, b.pick(g, 'x')))
  b.write(out, ['w', b.add(b.mul(i, 2), 1)], pack(gid, b.pick(b.builtin('group-count'), 'x')))
  return b.finish()
}
const GROUP_SHAPES: readonly (readonly [number, number, number])[] = [[256, 1, 1], [2, 2, 64]]
const GROUP_PIPES: readonly ComputeSpec[] = GROUP_SHAPES.map((s) => computeSpec({ name: `limits: workgroup ${s.join(' x ')}`, sets: [[{ binding: 0, kind: 'storage', stages: ['compute'] }]], module: groupModule(s) }))

/**
 * Compute: variables of exactly LENS_LIMITS.varBytes (125 m4, 15 f32 and a u32: 8064 bytes) in loops nested
 * LENS_LIMITS.depth deep, so the 32 loop counters the lowering adds bring the WGSL function to its 8192 bytes. Each
 * grid is the input times its number; f32 k grows by k + 1 in loop k; the innermost loop has no break, so the u32
 * counts the cap's 65,536 iterations. Every sum is of whole numbers below 2^24, so exact.
 */
function varBytesModule(): LensModule {
  const b = lens('compute')
  const inp = b.storage(0, 0, { g: 'm4', f: arrayOf('f32', 15) })
  const out = b.storage(0, 1, { g: 'm4', f: arrayOf('f32', 15), n: 'u32' }, { writable: true })
  const g = b.read(inp, 'g')
  const grids = Array.from({ length: 125 }, (_, i) => b.var('m4', b.mul(g, i + 1)))
  const fs = Array.from({ length: 15 }, (_, i) => b.var('f32', b.read(inp, 'f', i)))
  const n = b.var('u32', 0)
  const nest = (d: number): void => {
    b.loop(() => {
      if (d < fs.length) b.set(fs[d], b.add(b.get(fs[d]), d + 1))
      if (d < LENS_LIMITS.depth - 1) {
        nest(d + 1)
        b.break()
      } else b.set(n, b.add(b.get(n), 1))
    })
  }
  nest(0)
  let sum = b.get(grids[0])
  for (let i = 1; i < grids.length; i++) sum = b.add(sum, b.get(grids[i]))
  b.write(out, ['g'], sum)
  fs.forEach((f, i) => b.write(out, ['f', i], b.get(f)))
  b.write(out, ['n'], b.get(n))
  return b.finish()
}
const VAR_BYTES_PIPE = computeSpec({
  name: 'limits: variables at varBytes', sets: [[{ binding: 0, kind: 'storage-read', stages: ['compute'] }, { binding: 1, kind: 'storage', stages: ['compute'] }]], module: varBytesModule(),
})

/**
 * A block whose number fields sit LENS_LIMITS.nesting (8) levels below its top: nested blocks and arrays of two
 * blocks, with fields of several types at every level between.
 */
const NESTED: Block = block({
  a: 'u32', v: 'f32x3',
  s: { b: 'i32x2', s: arrayOf({ c: 'f32', m: 'm2', s: { d: 'u32x4', s: { e: 'f32x2', s: { f: 'i32', s: arrayOf({ g: 'u32', h: 'f32x4' }, 2) } } } }, 2) },
})
/** Every number field of NESTED as a path (each array element taken), with its type. */
function nestedLeaves(blk: Block, prefix: readonly (string | number)[] = []): { readonly path: readonly (string | number)[]; readonly t: ValueType }[] {
  const out: { path: readonly (string | number)[]; t: ValueType }[] = []
  const visit = (t: Block['fields'][number]['type'], path: readonly (string | number)[]): void => {
    if (typeof t === 'string') out.push({ path, t })
    else if ('struct' in t) out.push(...nestedLeaves(t.struct, path))
    else for (let i = 0; i < t.len; i++) visit(t.array, [...path, i])
  }
  for (const f of blk.fields) visit(f.type, [...prefix, f.name])
  return out
}

/**
 * Compute: the uniform block and the storage block, both NESTED (each laid out by its own space), and every number
 * field of the storage one replaced by its sum with the uniform one's; then one field reached through value-held
 * indices into both arrays, a large u32 (clamped to the last element) and a negative i32 (clamped to the first).
 */
function nestedModule(): LensModule {
  const b = lens('compute')
  const u = b.uniform(0, 0, NESTED)
  const s = b.storage(0, 1, NESTED, { writable: true })
  for (const leaf of nestedLeaves(NESTED)) b.write(s, leaf.path, b.add(b.read(s, ...leaf.path), b.read(u, ...leaf.path)))
  const big = b.read(u, 'a')
  const negative = b.neg(b.bits(big, 'i32'))
  b.write(s, ['a'], b.add(b.read(s, 'a'), b.read(u, 's', 's', big, 's', 's', 's', 's', negative, 'g')))
  return b.finish()
}
const NESTED_PIPE = computeSpec({ name: 'limits: blocks nested 8 deep', sets: [[{ binding: 0, kind: 'uniform', stages: ['compute'] }, { binding: 1, kind: 'storage', stages: ['compute'] }]], module: nestedModule() })

/** Words of f32 whole numbers from `from` up: every word a different number, and every integer field a different word. */
const wholeFloats = (n: number, from: number): Uint32Array => new Uint32Array(Array.from({ length: n }, (_, i) => wordOf(from + i)))

const limits: Scene = {
  name: 'limits',
  rules: [
    'the limits are equal to the reference renderer\'s', '16 values between stages, or 15 and front-facing', '8 colour attachments taking 32 bytes per sample, counted as WebGPU counts them',
    '8 vertex buffers with 16 attributes', '256 invocations in a workgroup', 'variables of exactly varBytes in loops nested to the depth bound', 'blocks nested to the nesting bound',
    'the loop cap of 65,536', 'flat values come from the first vertex', 'facing and culling, in framebuffer coordinates', 'value-held fixed-array indices are clamped', 'A15', 'A1 (grid)',
  ],
  device: {},
  grid: LIMIT_TRIS.map((t) => [t]),
  tolerance: () => EXACT,
  run: (instance) => withRig(instance, limits, async (rig) => {
    const limitsNow = rig.device.limits as unknown as { readonly [name: string]: number | readonly number[] }
    rig.hold('device limits', new Uint32Array(Object.keys(limitsNow).sort().flatMap((k) => [limitsNow[k]].flat()).map((x) => x >>> 0)), exactClasses(Object.values(limitsNow).flat().length))
    const vbs = LIMIT_BUFFERS.map((_, k) => {
      const bytes = limitBuffer(k)
      const vb = rig.buffer(bytes.length, ['vertex', 'copy-dst'], `limits buffer ${k}`)
      return { vb, bytes }
    })
    const images = LIMIT_FORMATS.map((format, s) => rig.image({ format, width: 16, height: 16, use: ['color', 'copy-src'], label: `limits slot ${s}` }))
    const groupOuts = GROUP_PIPES.map((spec) => rig.buffer(512 * 8, ['storage', 'copy-src'], spec.name))
    const varIn = rig.buffer(256, ['storage', 'copy-dst'], 'varBytes input')
    const varOut = rig.buffer(256, ['storage', 'copy-src'], 'varBytes output')
    const uSize = roundUp(layoutBlock(NESTED, 'uniform').size, 16)
    const sSize = roundUp(layoutBlock(NESTED, 'storage').size, 16)
    const nu = rig.buffer(uSize, ['uniform', 'copy-dst'], 'nested uniform')
    const ns = rig.buffer(sSize, ['storage', 'copy-src', 'copy-dst'], 'nested storage')
    const l = rig.list()
    for (const { vb, bytes } of vbs) l.updateBuffer(vb, 0, bytes)
    const grid = Array.from({ length: 16 }, (_, i) => ((i * 5) % 16) + 1)
    l.updateBuffer(varIn, 0, new Float32Array([...grid, ...Array.from({ length: 15 }, (_, i) => 100 * (i + 1))]))
    l.updateBuffer(nu, 0, wholeFloats(uSize / 4, 1))
    l.updateBuffer(ns, 0, wholeFloats(sSize / 4, 1000))
    full(l)
    for (const img of images) move(l, img, 'blank', 'color')
    l.beginPass({ colors: images.map((img) => ({ view: rig.view(img), load: 'clear', store: 'keep' })) })
    l.bindVertices(0, vbs.map(({ vb }) => ({ buffer: vb })))
    l.bindPipeline(rig.pipe(LIMITS_VALUES_PIPE).pipeline)
    l.draw(3, 1, 0, 0)
    l.draw(3, 1, 3, 1)
    l.bindPipeline(rig.pipe(LIMITS_FACING_PIPE).pipeline)
    l.draw(3, 1, 6, 2)
    l.draw(3, 1, 9, 3)
    l.endPass()
    GROUP_PIPES.forEach((spec, i) => {
      const p = rig.pipe(spec)
      l.bindPipeline(p.pipeline)
      l.bindSets(p.layout, 0, [rig.set(p.sets[0], [{ binding: 0, buffer: groupOuts[i] }])])
      l.dispatch(2)
    })
    const vp = rig.pipe(VAR_BYTES_PIPE)
    l.bindPipeline(vp.pipeline)
    l.bindSets(vp.layout, 0, [rig.set(vp.sets[0], [{ binding: 0, buffer: varIn }, { binding: 1, buffer: varOut }])])
    l.dispatch(1)
    const np = rig.pipe(NESTED_PIPE)
    l.bindPipeline(np.pipeline)
    l.bindSets(np.layout, 0, [rig.set(np.sets[0], [{ binding: 0, buffer: nu }, { binding: 1, buffer: ns }])])
    l.dispatch(1)
    full(l)
    images.forEach((img, s) => {
      move(l, img, 'color', 'copy-src')
      rig.grabImage(l, img, { width: 16, height: 16 }, `limits slot ${s} ${LIMIT_FORMATS[s]}`)
    })
    GROUP_PIPES.forEach((spec, i) => rig.grabWords(l, groupOuts[i], 0, 512 * 8, spec.name, exactClasses(1024)))
    rig.grabWords(l, varOut, 0, 256, 'variables at varBytes', exactClasses(64))
    rig.grabWords(l, ns, 0, sSize, 'blocks nested 8 deep', exactClasses(sSize / 4))
    rig.hostBarrier(l)
    l.end()
    await rig.submit([l])
  }),
}

// ---------------------------------------------------------------------------------------------------
// 22. fuzz-int

/** The 32 seeded integer programs the differential of lowered.test.ts holds too (fuzz.ts). */
const FUZZ_INT = Array.from({ length: 32 }, (_, i) => intProgram(i + 1))
const FUZZ_INT_ENTRIES: readonly BindingEntry[] = [{ binding: 0, kind: 'storage-read', stages: ['compute'] }, { binding: 1, kind: 'storage', stages: ['compute'] }]
const FUZZ_INT_PIPES: readonly ComputeSpec[] = FUZZ_INT.map((p) => computeSpec({ name: `fuzz-int ${p.seed}`, sets: [FUZZ_INT_ENTRIES], module: p.module }))
/** Where each program's inputs and record words sit: 512 bytes apart, a multiple of the binding offset alignment. */
const FUZZ_SLOT = 512

const fuzzInt: Scene = {
  name: 'fuzz-int',
  rules: [
    'i32 and u32 wrap', 'division by zero gives the dividend and remainder 0; MIN / -1 gives MIN', 'shift counts modulo 32; >> on i32 is arithmetic', 'abs(MIN) = MIN',
    'saturating f32 to integer casts, NaN giving 0', 'lane is clamped', 'a final array is clamped to the elements held', 'value-held fixed-array indices are clamped', 'A13',
  ],
  device: {},
  grid: [],
  tolerance: () => EXACT,
  run: (instance) => withRig(instance, fuzzInt, async (rig) => {
    const inputs = new Uint8Array(FUZZ_SLOT * FUZZ_INT.length)
    FUZZ_INT.forEach((p, i) => inputs.set(new Uint8Array(p.inputs.buffer, p.inputs.byteOffset, p.inputs.byteLength), FUZZ_SLOT * i))
    const inp = rig.buffer(inputs.length, ['storage', 'copy-dst'], 'fuzz-int inputs')
    const out = rig.buffer(FUZZ_SLOT * FUZZ_INT.length, ['storage', 'copy-src', 'copy-dst'], 'fuzz-int records')
    const l = rig.list()
    l.copyBuffer(rig.upload(inputs, 'fuzz-int inputs'), inp, [{ from: 0, to: 0, size: inputs.length }])
    l.copyBuffer(rig.upload(new Uint32Array(out.size / 4).fill(SENTINEL), 'sentinels'), out, [{ from: 0, to: 0, size: out.size }])
    full(l)
    FUZZ_INT.forEach((p, i) => {
      const { pipeline, layout, sets } = rig.pipe(FUZZ_INT_PIPES[i])
      l.bindPipeline(pipeline)
      l.bindSets(layout, 0, [rig.set(sets[0], [{ binding: 0, buffer: inp, offset: FUZZ_SLOT * i, size: p.inputs.byteLength }, { binding: 1, buffer: out, offset: FUZZ_SLOT * i, size: p.words * 4 }])])
      l.dispatch(1)
      // The records share one buffer, and the core orders writes to a buffer, not to its ranges.
      full(l)
    })
    FUZZ_INT.forEach((p, i) => rig.grabWords(l, out, FUZZ_SLOT * i, p.words * 4, `fuzz-int seed ${p.seed}`, exactClasses(p.words)))
    rig.hostBarrier(l)
    l.end()
    await rig.submit([l])
  }),
}

// ---------------------------------------------------------------------------------------------------
// The scenes, in the order the check runs them

export const SCENES: readonly Scene[] = Object.freeze([
  clears, memory, quads, facing, triangles, strips, vertexReach, depthScene, blend, msaa, sampling, lod, texelExtent, storage, alu, discardDeriv, constants, bindings, indirect,
  unwrittenPosition, limits, fuzzInt,
])


// ---------------------------------------------------------------------------------------------------
// The corpus (design section 14.3): every module the check lowers and hands the browser's compiler

/** A module and the options it is lowered with. */
export interface CorpusModule {
  readonly module: LensModule
  readonly options: WgslOptions
}

export interface CorpusEntry {
  readonly name: string
  /**
   * `compute`: one compute module, made into a pipeline of its own. `render`: a vertex module and a fragment module
   * (or none), made into a render pipeline with the buffers, outputs, depth state, topology and samples given. `module`: a
   * vertex or fragment module compiled on its own.
   */
  readonly kind: 'compute' | 'render' | 'module'
  readonly modules: readonly CorpusModule[]
  readonly buffers?: readonly VertexBufferLayout[]
  readonly outputs?: readonly (ColorOutput | null)[]
  readonly depth?: DepthState
  readonly topology?: Topology
  readonly samples?: 1 | 4
}

const NATIVE = (o: Partial<WgslOptions>): WgslOptions => ({ storage: [], outputs: [], vertexRate: 0, live: null, arithmetic: 'native', ...o })

/** The access of each storage resource, from its layout entry's kind, as the GPU back end decides it. */
function storageFrom(m: LensModule, sets: readonly (readonly BindingEntry[])[]): WgslOptions['storage'] {
  return m.resources.map((r) => {
    if (r.kind !== 'storage') return null
    const e = sets[r.set]?.find((x) => x.binding === r.binding)
    return e?.kind === 'storage' ? 'read_write' : e?.kind === 'storage-read' ? 'read' : r.writable ? 'read_write' : 'read'
  })
}

/** The fragment module a depth-only pipeline gets when its vertex module needs the live value: empty. */
const EMPTY_FRAGMENT = lens('fragment').finish()

/** A scene pipeline as the GPU back end lowers it. */
function specEntry(spec: RenderSpec | ComputeSpec): CorpusEntry {
  if (spec.kind === 'compute') return { name: `scene: ${spec.name}`, kind: 'compute', modules: [{ module: spec.module, options: NATIVE({ storage: storageFrom(spec.module, spec.sets) }) }] }
  const live = liveLocation(spec.vertex, spec.fragment)
  const vertexRate = spec.buffers.reduce((mask, b) => ((b.rate ?? 'vertex') === 'vertex' ? b.attributes.reduce((x, a) => x | (1 << a.slot), mask) : mask), 0)
  const kinds = spec.outputs.map((o) => (o === null ? null : FORMATS[o.format].kind === 'uint' ? 'u32' as const : FORMATS[o.format].kind === 'sint' ? 'i32' as const : 'f32' as const))
  while (kinds.length > 0 && kinds[kinds.length - 1] === null) kinds.pop()
  const modules: CorpusModule[] = [{ module: spec.vertex, options: NATIVE({ storage: storageFrom(spec.vertex, spec.sets), vertexRate, live }) }]
  if (spec.fragment !== null) modules.push({ module: spec.fragment, options: NATIVE({ storage: storageFrom(spec.fragment, spec.sets), outputs: kinds, live }) })
  else if (live !== null) modules.push({ module: EMPTY_FRAGMENT, options: NATIVE({ live }) })
  return {
    name: `scene: ${spec.name}`, kind: 'render', modules, buffers: spec.buffers, outputs: spec.outputs,
    ...(spec.depth === undefined ? {} : { depth: spec.depth }), ...(spec.topology === undefined ? {} : { topology: spec.topology }),
    ...(spec.samples === undefined ? {} : { samples: spec.samples }),
  }
}

/** The options a module's own resources and ports ask for (as wgsl.test.ts lowers its goldens), with any given over them. */
function ownOptions(m: LensModule, over: Partial<WgslOptions> = {}): WgslOptions {
  const storage = m.resources.map((r): 'read' | 'read_write' | null => (r.kind === 'storage' ? (r.writable ? 'read_write' : 'read') : null))
  const slots = m.stage === 'fragment' ? Math.min(8, Math.max(0, ...m.outputs.map((p) => p.slot + 1))) : 0
  const outputs = Array.from({ length: slots }, (_, s) => {
    const p = m.outputs.find((q) => q.slot === s)
    return p === undefined ? null : (p.type.slice(0, 3) as 'f32' | 'i32' | 'u32')
  })
  const vertexRate = m.stage === 'vertex' ? m.inputs.reduce((r, p) => r | (1 << p.slot), 0) : 0
  return NATIVE({ storage, outputs, vertexRate, ...over })
}

const alone = (name: string, module: LensModule, over: Partial<WgslOptions> = {}): CorpusEntry => ({ name, kind: module.stage === 'compute' ? 'compute' : 'module', modules: [{ module, options: ownOptions(module, over) }] })

// The golden modules of wgsl.test.ts, built here again the same way (a source file never imports a test).

/** Values the lowering knows nothing about: read from a uniform block, never literals. */
function unknowns(b: LensBuilder) {
  const u = b.uniform(0, 0, { a: 'f32', b: 'f32', c: 'f32', i: 'i32', n: 'u32', v: 'f32x3', w: 'f32x3', p: 'f32x2', g: 'm3' })
  return { a: b.read(u, 'a'), b: b.read(u, 'b'), c: b.read(u, 'c'), i: b.read(u, 'i'), n: b.read(u, 'n'), v: b.read(u, 'v'), w: b.read(u, 'w'), p: b.read(u, 'p'), g: b.read(u, 'g') }
}

const GOLDENS: { readonly [name: string]: () => LensModule } = {
  small: () => {
    const b = lens('compute', { group: [8, 1, 1] })
    const u = b.uniform(0, 0, { scale: 'f32', offset: 'f32x3' })
    const st = b.storage(0, 1, { data: arrayOf('f32', 64) }, { writable: true })
    const i = b.pick(b.builtin('global-id'), 'x')
    b.write(st, ['data', i], b.mul(b.read(st, 'data', i), b.read(u, 'scale')))
    return b.finish()
  },
  literals: () => {
    const b = lens('compute')
    b.f32(1); b.f32(-3); b.f32(0.5); b.f32(-0); b.f32(16777215); b.f32(16777216); b.f32(2 ** -149)
    b.lit('f32x3', 1, 0.25, -0)
    b.i32(-2147483648); b.i32(-7); b.u32(4294967295); b.bool(true); b.lit('boolx2', true, false)
    return b.finish()
  },
  families: () => {
    const b = lens('compute')
    const { a, b: y, i, n, v } = unknowns(b)
    b.min(a, y); b.max(a, y); b.cast(a, 'bool'); b.saturate(a); b.step(a, y); b.sign(a); b.cast(a, 'i32'); b.cast(a, 'u32'); b.cast(i, 'f32'); b.cast(n, 'f32')
    b.sqrt(a); b.rsqrt(a); b.exp(a); b.unary('exp2', a); b.log(a); b.unary('log2', a); b.sin(a); b.cos(a); b.tan(a); b.asin(a); b.acos(a); b.atan(a); b.atan2(a, y); b.pow(a, y)
    b.length(v); b.normalize(v); b.floor(a); b.ceil(a); b.trunc(a); b.round(a); b.fract(a)
    return b.finish()
  },
  widths: () => {
    const b = lens('compute')
    const { a, p, v } = unknowns(b)
    b.exp(p); b.unary('exp2', a); b.log(p); b.unary('log2', a); b.atan(p); b.atan2(a, a); b.min(v, v); b.min(a, a)
    return b.finish()
  },
  minmax: () => {
    const b = lens('compute')
    const { a, b: y, c, i } = unknowns(b)
    const k = b.f32(2)
    b.min(a, y); b.max(a, k); b.min(k, a); b.max(k, b.f32(3))
    b.clamp(a, y, c); b.clamp(a, b.f32(0), b.f32(1)); b.clamp(i, b.i32(0), b.i32(9))
    return b.finish()
  },
  casts: () => {
    const b = lens('compute')
    const { a, i, n, p } = unknowns(b)
    b.cast(a, 'i32'); b.cast(a, 'u32'); b.cast(a, 'bool'); b.cast(i, 'f32'); b.cast(i, 'u32'); b.cast(i, 'bool'); b.cast(n, 'f32'); b.cast(n, 'i32'); b.cast(n, 'bool')
    const t = b.bool(true)
    b.cast(t, 'f32'); b.cast(t, 'i32'); b.cast(t, 'u32')
    b.cast(p, 'i32x2'); b.bits(a, 'u32'); b.bits(n, 'f32')
    return b.finish()
  },
  arithmetic: () => {
    const b = lens('compute')
    const { a, b: y, c, i, n, v, w } = unknowns(b)
    b.add(a, y); b.sub(v, a); b.mul(a, y); b.div(a, y); b.div(i, i); b.rem(i, i); b.rem(n, n); b.rem(a, y); b.rem(v, a)
    b.fract(a); b.mix(v, w, a); b.smoothstep(a, y, c); b.fma(a, y, c)
    b.pow(a, y); b.pow(b.f32(2), b.f32(0.5)); b.atan2(a, y); b.step(a, y); b.sign(a); b.sign(i)
    b.exp(a); b.exp(b.f32(1)); b.length(a); b.distance(a, y); b.distance(v, w); b.abs(i); b.neg(a); b.floor(a); b.ceil(a); b.trunc(a); b.round(a)
    return b.finish()
  },
  logic: () => {
    const b = lens('compute')
    const { a, b: y, i, n } = unknowns(b)
    const p = b.lt(a, y); const q = b.ge(i, i)
    b.xor(p, q); b.xor(n, n); b.and(n, n); b.or(i, i); b.land(p, q); b.lor(p, q); b.not(p); b.bitnot(n)
    b.shl(n, n); b.shr(i, n); b.eq(a, y); b.ne(n, n); b.le(a, y); b.gt(i, i)
    return b.finish()
  },
  geometry: () => {
    const b = lens('compute')
    const { a, i, n, v, w, g } = unknowns(b)
    b.dot(v, w); b.cross(v, w); b.reflect(v, w); b.normalize(v); b.length(v)
    const tg = b.transpose(g)
    b.mul(g, v); b.mul(g, g); b.mul(v, g); b.mul(g, a)
    const m = b.make('f32x4', v, a); b.make('f32x3', a); b.make('m2', b.make('f32x2', a, a), b.make('f32x2', a, a))
    b.pick(m, 'zyx'); b.pick(m, 'w'); b.lane(v, n); b.lane(v, i); b.column(g, 2)
    const bv = b.lt(v, w)
    b.any(bv); b.all(bv); b.any(b.lt(a, a)); b.choose(b.lt(a, a), v, w); b.choose(bv, v, w); b.choose(b.lt(a, a), g, tg)
    return b.finish()
  },
  control: () => {
    const b = lens('compute')
    const { a, n } = unknowns(b)
    const x = b.var('f32', a); const k = b.var('u32')
    b.if(b.lt(b.get(x), 1), () => { b.set(x, b.f32(1)) }, () => { b.set(x, b.mul(b.get(x), 0.5)) })
    b.loop(() => {
      b.set(k, b.add(b.get(k), 1))
      b.loop(() => {
        b.if(b.gt(b.get(k), n), () => b.break())
        b.continue()
      })
      b.if(b.ge(b.get(k), 10), () => b.break())
    })
    b.loop(() => { b.if(b.lt(b.get(x), 0), () => b.return()); b.break() })
    return b.finish()
  },
  unreachable: () => {
    const b = lens('compute')
    const { a, n } = unknowns(b)
    const c = b.lt(a, 0)
    b.loop(() => {
      b.if(c, () => b.break(), () => b.continue())
      b.add(n, 1)
    })
    b.if(c, () => b.return(), () => b.return())
    b.add(n, 2)
    b.loop(() => b.break())
    return b.finish()
  },
  blocks: () => {
    const b = lens('compute')
    const u = b.uniform(0, 0, { x: 'f32', inner: { a: 'f32', b: 'f32x2' }, list: arrayOf('f32x4', 3), g: 'm3', after: 'f32' })
    const st = b.storage(1, 0, { count: 'u32', items: arrayOf({ pos: 'f32x3', mass: 'f32' }, 4) })
    const o = b.storage(1, 1, { out: arrayOf('f32', 8) }, { writable: true })
    const k = b.constants({ scale: 'f32', tint: 'f32x3' })
    const n = b.read(st, 'count'); const j = b.cast(n, 'i32')
    const m = b.read(st, 'items', j, 'mass')
    const l = b.read(u, 'list', n)
    b.write(o, ['out', n], b.add(m, b.mul(b.read(k, 'scale'), b.pick(l, 'x'))))
    b.write(o, ['out', 7], b.add(b.read(u, 'inner', 'a'), b.read(u, 'after')))
    return b.finish()
  },
  entry: () => {
    const b = lens('compute', { group: [4, 2, 1] })
    const o = b.storage(0, 0, { out: arrayOf('u32', 4) }, { writable: true })
    const sum = b.add(b.add(b.pick(b.builtin('global-id'), 'x'), b.pick(b.builtin('local-id'), 'y')), b.add(b.pick(b.builtin('group-id'), 'z'), b.builtin('local-index')))
    b.write(o, ['out', 0], b.add(sum, b.pick(b.builtin('group-count'), 'x')))
    return b.finish()
  },
  hidden: () => {
    const b = lens('compute')
    const o = b.storage(0, 0, { out: 'f32' }, { writable: true })
    b.write(o, 'out', b.sqrt(b.read(o, 'out')))
    return b.finish()
  },
  allHelpers: () => {
    const b = lens('compute')
    const u = b.uniform(0, 0, { f: 'f32x4', i: 'i32x4', n: 'u32x4' })
    const [f4, i4, n4] = [b.read(u, 'f'), b.read(u, 'i'), b.read(u, 'n')]
    for (const lanes of ['x', 'xy', 'xyz', 'xyzw']) {
      const w = lanes.length
      const [a, i, n] = [b.pick(f4, lanes), b.pick(i4, lanes), b.pick(n4, lanes)]
      const of = (sc: string): ValueType => (w === 1 ? sc : `${sc}x${w}`) as ValueType
      b.min(a, a); b.max(a, a); b.cast(a, of('bool')); b.saturate(a); b.step(a, a); b.sign(a); b.cast(a, of('i32')); b.cast(a, of('u32')); b.cast(i, of('f32')); b.cast(n, of('f32'))
      for (const fn of ['sqrt', 'rsqrt', 'exp', 'exp2', 'log', 'log2', 'sin', 'cos', 'tan', 'asin', 'acos', 'atan'] as const) b.unary(fn, a)
      b.atan2(a, a); b.pow(a, a)
      if (w > 1) { b.length(a); b.normalize(a) }
    }
    return b.finish()
  },
  raw: () => {
    const b = lens('compute')
    const a = b.storage(0, 0, { n: 'u32', g: 'm2', pair: arrayOf('i32x2', 2), items: arrayOf({ p: 'f32x3', k: 'i32' }) })
    const o = b.storage(0, 1, { xs: arrayOf('u32') }, { writable: true })
    const n = b.read(a, 'n')
    const j = b.cast(n, 'i32')
    const g = b.read(a, 'g')
    const q = b.read(a, 'pair', j)
    const pp = b.read(a, 'items', n, 'p')
    const k = b.read(a, 'items', 2, 'k')
    b.write(o, ['xs', j], b.add(b.bits(b.pick(pp, 'y'), 'u32'), b.bits(b.add(k, b.pick(q, 'x')), 'u32')))
    b.write(o, ['xs', 0], b.bits(b.pick(b.column(g, 1), 'x'), 'u32'))
    return b.finish()
  },
  rawFixed: () => {
    const b = lens('compute')
    const a = b.storage(0, 0, { n: 'u32', pair: arrayOf('f32x2', 3), gs: arrayOf('m2', 2), items: arrayOf({ q: arrayOf('i32', 2), w: 'u32' }) })
    const o = b.storage(0, 1, { f: arrayOf('f32x2', 2), g: 'm2', k: arrayOf('i32', 2) }, { writable: true })
    const n = b.read(a, 'n')
    b.write(o, ['f', 0], b.read(a, 'pair', 2))
    b.write(o, ['f', 1], b.read(a, 'pair', n))
    b.write(o, ['g'], b.read(a, 'gs', 1))
    b.write(o, ['k', 0], b.read(a, 'items', n, 'q', 1))
    b.write(o, ['k', 1], b.read(a, 'items', 1, 'q', n))
    return b.finish()
  },
  images: () => {
    const b = lens('compute')
    const img = b.image(0, 0)
    const arr = b.image(0, 1, { dims: '2d-array' })
    const depth = b.image(0, 2, { sample: 'depth' })
    const ints = b.image(0, 3, { sample: 'uint', dims: '2d-array' })
    const smp = b.sampler(0, 4)
    const st = b.storageImage(1, 0, 'rgba8')
    const su = b.storageImage(1, 1, 'r32u')
    const at = b.make('i32x2', b.i32(-1), b.i32(2))
    const un = b.make('u32x2', b.u32(1), b.u32(0))
    const t0 = b.texel(img, at, { level: b.u32(1) })
    const t1 = b.texel(arr, un, { layer: b.i32(2), level: b.i32(0) })
    const t2 = b.texel(depth, at)
    const t3 = b.texel(ints, un, { layer: b.u32(1) })
    const e0 = b.extent(img, b.i32(-3))
    const e1 = b.extent(st)
    const s0 = b.sample(img, smp, b.make('f32x2', b.f32(0.25), b.f32(0.75)), { level: b.f32(0.5) })
    const s1 = b.sample(arr, smp, b.make('f32x2', b.f32(0.5)), { layer: b.u32(1), level: b.f32(2) })
    b.put(st, at, b.add(b.add(t0, t1), b.mul(b.add(s0, s1), t2)))
    b.put(su, un, b.add(t3, b.make('u32x4', b.pick(e0, 'x'), b.pick(e1, 'y'), b.u32(0), b.u32(0))))
    return b.finish()
  },
  vertex: () => {
    const b = lens('vertex')
    const pp = b.input(0, 'f32x4')
    const w = b.input(2, 'u32x2')
    const sc = b.input(5, 'f32')
    const c = b.output(1, 'f32x2')
    const f = b.output(4, 'u32', { flat: true })
    const k = b.add(b.builtin('vertex-index'), b.builtin('instance-index'))
    b.out(f, b.add(k, b.pick(w, 'y')))
    b.out(c, b.mul(b.pick(pp, 'xy'), sc))
    b.if(b.gt(k, 3), () => b.position(pp))
    return b.finish()
  },
  sure: () => {
    const b = lens('vertex')
    const u = b.uniform(0, 0, { scale: 'f32' })
    const pp = b.input(1, 'f32x4')
    b.position(b.mul(pp, b.read(u, 'scale')))
    return b.finish()
  },
  fragment: () => {
    const b = lens('fragment')
    const uv = b.input(0, 'f32x2')
    const n = b.input(1, 'u32', { flat: true })
    const o0 = b.output(0, 'f32')
    const o1 = b.output(1, 'f32x3')
    const o2 = b.output(2, 'i32x2')
    const o3 = b.output(3, 'u32')
    const o5 = b.output(5, 'f32x4')
    const img = b.image(0, 0)
    const smp = b.sampler(0, 1)
    const out = b.storage(0, 2, { hits: 'u32', xs: arrayOf('f32') }, { writable: true })
    const st = b.storageImage(0, 3, 'r32f')
    const c = b.sample(img, smp, uv)
    const dx = b.dx(uv)
    const dy = b.dy(b.pick(uv, 'y'))
    const wd = b.deriv('width', c)
    const fc = b.builtin('frag-coord')
    b.if(b.not(b.builtin('front-facing')), () => b.discard())
    b.write(out, ['xs', n], b.add(b.pick(dx, 'x'), dy))
    b.put(st, b.cast(b.pick(fc, 'xy'), 'u32x2'), wd)
    b.out(o0, b.pick(c, 'x'))
    b.out(o1, b.pick(c, 'xyz'))
    b.out(o2, b.make('i32x2', b.cast(n, 'i32')))
    b.out(o3, n)
    b.out(o5, c)
    return b.finish()
  },
  depthOnly: () => lens('fragment').finish(),
}

/** The options each golden is lowered with beyond its own, as wgsl.test.ts gives them. */
const GOLDEN_OVER: { readonly [name: string]: Partial<WgslOptions> } = {
  vertex: { vertexRate: 0b101, live: 3 },
  fragment: { outputs: ['f32', 'f32', 'i32', 'f32', null, 'f32'], live: 6 },
  sure: { vertexRate: 0 },
  depthOnly: { live: 0 },
}

// The bound modules of section 11.12.

/** Variables at exactly LENS_LIMITS.varBytes, loops nested to LENS_LIMITS.depth, blocks nested to LENS_LIMITS.nesting with LENS_LIMITS.fields fields. */
function boundsModule(): LensModule {
  const b = lens('compute')
  const wide: { [name: string]: 'f32' } = {}
  for (let i = 0; i < LENS_LIMITS.fields; i++) wide[`g${i}`] = 'f32'
  let inner: Block = block(wide)
  for (let d = 0; d < 5; d++) inner = block({ pad: 'u32', s: inner })
  inner = block({ pad: 'u32', s: arrayOf(inner, 1) })
  const io = b.storage(0, 0, { deep: inner, r: arrayOf('u32', 8) }, { writable: true })
  // 125 m4 (64 bytes each), 15 f32 and one u32: 8064 bytes.
  const grids = Array.from({ length: 125 }, () => b.var('m4'))
  for (let k = 0; k < 15; k++) b.var('f32')
  const total = b.var('u32', 0)
  const nest = (d: number): void => {
    b.loop(() => {
      if (d < LENS_LIMITS.depth - 1) nest(d + 1)
      else b.set(total, b.add(b.get(total), 1))
      b.break()
    })
  }
  nest(0)
  b.write(io, ['r', 0], b.get(total))
  b.write(io, ['r', 1], b.bits(b.pick(b.column(b.get(grids[124]), 3), 'w'), 'u32'))
  b.write(io, ['r', 2], b.bits(b.read(io, 'deep', 's', 0, 's', 's', 's', 's', 's', 'g63'), 'u32'))
  return b.finish()
}

/** 16 inputs and 16 outputs, both builtins, the position written in a branch. */
function boundsVertex(): LensModule {
  const v = lens('vertex')
  const ins = Array.from({ length: LENS_LIMITS.ports }, (_, sl) => v.input(sl, 'f32x4'))
  const k = v.add(v.builtin('vertex-index'), v.builtin('instance-index'))
  for (let sl = 0; sl < LENS_LIMITS.ports; sl++) v.out(v.output(sl, sl % 2 === 0 ? 'f32x4' : 'u32x4', { flat: true }), sl % 2 === 0 ? ins[sl] : v.make('u32x4', k))
  v.if(v.gt(k, 0), () => v.position(ins[0]))
  return v.finish()
}

/** `inputs` inputs (15 leave one location free, 14 leave room for the live value beside front-facing), 16 outputs, both builtins, a discard. */
function boundsFragment(inputs: number): LensModule {
  const f = lens('fragment')
  const fins = Array.from({ length: inputs }, (_, sl) => f.input(sl, 'f32x4'))
  const facing = f.cast(f.builtin('front-facing'), 'f32')
  const c = f.pick(f.builtin('frag-coord'), 'x')
  for (let sl = 0; sl < LENS_LIMITS.ports; sl++) f.out(f.output(sl, 'f32x4'), f.mul(fins[sl % fins.length], f.add(facing, c)))
  f.if(f.gt(c, 0), () => f.discard())
  return f.finish()
}

// One module per instruction family and value type.

/** Operands of a type, read from a uniform block (bools from comparisons), the k-th of three. */
function operand(b: LensBuilder, u: ReturnType<LensBuilder['uniform']>, t: ValueType, k: number): Val {
  const lanes = ['xyzw', 'yzwx', 'zwxy'][k]
  const w = widthOf(t)
  const take = (src: string): Val => b.pick(b.read(u, src), lanes.slice(0, w))
  if (isGrid(t)) return k === 1 ? b.transpose(b.read(u, t)) : b.read(u, t)
  const sc = scalarOf(t)
  if (sc === 'bool') return b.lt(take('f'), b.pick(b.read(u, 'f'), ['wzyx', 'xwzy', 'yxwz'][k].slice(0, w)))
  return take(sc === 'f32' ? 'f' : sc === 'i32' ? 'i' : 'u')
}

const FAMILIES = ['unary', 'binary', 'ternary', 'convert', 'build'] as const

/** Every instruction of a family the builder accepts at a value type (with scalar and grid partners where they apply), or null when it accepts none. */
function familyModule(family: (typeof FAMILIES)[number], t: ValueType): LensModule | null {
  const b = lens('compute')
  const u = b.uniform(0, 0, { f: 'f32x4', i: 'i32x4', u: 'u32x4', m2: 'm2', m3: 'm3', m4: 'm4' })
  const [x, y, z] = [0, 1, 2].map((k) => operand(b, u, t, k))
  const w = widthOf(t)
  const sc = scalarOf(t)
  let made = 0
  const attempt = (f: () => unknown): void => {
    try {
      f()
      made++
    } catch (e) {
      if (!isFault(e, 'lens')) throw e
    }
  }
  const scalar = isGrid(t) || sc === 'bool' ? operand(b, u, 'f32', 0) : operand(b, u, sc, 1)
  const counts = operand(b, u, vectorOf('u32', isGrid(t) ? 1 : w), 2)
  const column = isGrid(t) ? operand(b, u, vectorOf('f32', w), 1) : null
  switch (family) {
    case 'unary':
      for (const fn of UNARY) attempt(() => b.unary(fn, x))
      break
    case 'binary':
      for (const fn of BINARY) {
        attempt(() => b.binary(fn, x, y))
        if (w > 1 || isGrid(t)) attempt(() => b.binary(fn, x, scalar))
        if (fn === 'shl' || fn === 'shr') attempt(() => b.binary(fn, x, counts))
        if (column !== null) {
          attempt(() => b.binary(fn, x, column))
          attempt(() => b.binary(fn, column, x))
        }
      }
      break
    case 'ternary':
      for (const fn of TERNARY) {
        attempt(() => b.ternary(fn, x, y, z))
        if (w > 1) attempt(() => b.ternary(fn, x, y, scalar))
        if (w > 1) attempt(() => b.ternary(fn, x, scalar, scalar))
      }
      attempt(() => b.choose(b.lt(operand(b, u, 'f32', 0), operand(b, u, 'f32', 1)), x, y))
      if (!isGrid(t) && w > 1) attempt(() => b.choose(operand(b, u, vectorOf('bool', w), 2), x, y))
      break
    case 'convert':
      for (const to of VALUE_TYPES) {
        attempt(() => b.cast(x, to))
        attempt(() => b.bits(x, to))
      }
      break
    case 'build':
      if (isGrid(t)) {
        attempt(() => b.column(x, 0))
        attempt(() => b.column(x, w - 1))
        attempt(() => b.make(t, ...Array.from({ length: w }, () => b.column(x, 1))))
      } else if (w > 1) {
        attempt(() => b.make(t, ...Array.from({ length: w }, (_, k) => b.lane(x, k))))
        attempt(() => b.pick(x, 'xyzw'.slice(0, w).split('').reverse().join('')))
        attempt(() => b.lane(x, operand(b, u, 'u32', 0)))
        attempt(() => b.lane(x, operand(b, u, 'i32', 0)))
        attempt(() => b.make(vectorOf(sc, 4), x, ...Array.from({ length: 4 - w }, () => b.lane(x, 0))))
      } else {
        for (const n of [2, 3, 4] as const) attempt(() => b.make(vectorOf(sc, n), x))
      }
      break
  }
  return made === 0 ? null : b.finish()
}

// Fuzzed modules: a seeded generator of straight and branching code over every scalar kind.

function xorshift(seed: number): (n: number) => number {
  let st = seed >>> 0 || 1
  return (n: number): number => {
    st ^= st << 13
    st ^= st >>> 17
    st ^= st << 5
    st >>>= 0
    return st % n
  }
}

const FUZZ_SPECIAL = [0, -0, 1, -1, 0.5, 2 ** -149, 2 ** -126, 16777216, -16777215, 3.4028234663852886e38, Math.fround(0.1), Math.PI]

/** A compute module from a seed: float and integer arithmetic, casts, comparisons, branches, loops, variables and writes. */
export function fuzzModule(seed: number): LensModule {
  const r = xorshift(seed)
  const pick = <T>(xs: readonly T[]): T => xs[r(xs.length)]
  const b = lens('compute', { group: [1 + r(8), 1, 1] })
  const k = unknowns(b)
  const o = b.storage(1, 0, { f: arrayOf('f32', 4), n: arrayOf('u32', 4) }, { writable: true })
  const x = b.var('f32', k.a)
  const m = b.var('u32', k.n)
  interface Pools { readonly f: Val[]; readonly v: Val[]; readonly i: Val[]; readonly n: Val[]; readonly c: Val[] }
  const copy = (p: Pools): Pools => ({ f: [...p.f], v: [...p.v], i: [...p.i], n: [...p.n], c: [...p.c] })
  const gen = (p: Pools, depth: number, count: number): void => {
    for (let s = 0; s < count; s++) {
      const fl = r(2) === 0 ? p.f : p.v
      switch (r(15)) {
        case 0: p.f.push(b.lit('f32', pick(FUZZ_SPECIAL))); break
        case 1: fl.push(b.unary(pick(['neg', 'abs', 'sign', 'floor', 'ceil', 'round', 'trunc', 'fract', 'sqrt', 'rsqrt', 'exp', 'exp2', 'log', 'log2', 'sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'saturate'] as const), pick(fl))); break
        case 2: fl.push(b.binary(pick(['add', 'sub', 'mul', 'div', 'rem', 'min', 'max', 'pow', 'atan2', 'step'] as const), pick(fl), pick(fl))); break
        case 3: fl.push(b.ternary(pick(['mix', 'clamp', 'smoothstep', 'fma'] as const), pick(fl), pick(fl), pick(fl))); break
        case 4:
        case 5: {
          const ints = r(2) === 0 ? p.i : p.n
          const fn = pick(['add', 'sub', 'mul', 'div', 'rem', 'min', 'max', 'and', 'or', 'xor', 'shl', 'shr'] as const)
          ints.push(b.binary(fn, pick(ints), fn === 'shl' || fn === 'shr' ? pick(p.n) : pick(ints)))
          break
        }
        case 6: p.c.push(b.binary(pick(['lt', 'le', 'gt', 'ge', 'eq', 'ne'] as const), pick(p.f), pick(p.f))); break
        case 7: p.c.push(b.binary(pick(['lt', 'eq', 'ne'] as const), pick(p.i), pick(p.i))); break
        case 8: p.f.push(b.choose(pick(p.c), pick(p.f), pick(p.f))); p.n.push(b.choose(pick(p.c), pick(p.n), pick(p.n))); break
        case 9: { const f = pick(p.f); p.i.push(b.cast(f, 'i32')); p.n.push(b.cast(f, 'u32'), b.cast(pick(p.i), 'u32')); p.f.push(b.cast(pick(p.i), 'f32'), b.cast(pick(p.n), 'f32')); break }
        case 10: p.f.push(b.length(pick(p.v)), b.dot(pick(p.v), pick(p.v)), b.lane(pick(p.v), pick(p.n))); p.v.push(b.normalize(pick(p.v)), b.make('f32x3', pick(p.f), b.pick(pick(p.v), 'zy'))); break
        case 11: if (depth < 4) b.if(pick(p.c), () => gen(copy(p), depth + 1, r(6)), () => gen(copy(p), depth + 1, r(4))); break
        case 12: if (depth < 4) b.loop(() => { gen(copy(p), depth + 1, r(6)); b.if(pick(p.c), () => b.break()) }); break
        case 13: b.set(x, pick(p.f)); p.f.push(b.get(x)); b.set(m, pick(p.n)); p.n.push(b.get(m)); break
        default:
          if (r(2) === 0) b.write(o, ['f', pick(p.n)], pick(p.f))
          else b.write(o, ['n', pick(p.i)], pick(p.n))
      }
    }
  }
  gen({ f: [k.a, k.b, k.c], v: [k.v, k.w], i: [k.i], n: [k.n], c: [b.lt(k.a, k.b)] }, 0, 10 + r(60))
  return b.finish()
}

/**
 * The corpus: every pipeline the scenes create, one module per instruction family and value type, every golden module
 * of wgsl.test.ts, the bound modules of section 11.12, 32 fuzzed modules and the two kernels, each with the options it
 * is lowered with (the only arithmetic yet is `native`; `stepwise` joins with PR 10).
 */
export function corpus(): readonly CorpusEntry[] {
  const out: CorpusEntry[] = SPECS.map(specEntry)
  for (const family of FAMILIES) {
    for (const t of VALUE_TYPES) {
      const m = familyModule(family, t)
      if (m !== null) out.push(alone(`family: ${family} ${t}`, m))
    }
  }
  for (const [name, make] of Object.entries(GOLDENS)) out.push(alone(`golden: ${name}`, make(), GOLDEN_OVER[name]))
  out.push(alone('bounds: variables, nesting and fields', boundsModule()))
  out.push(alone('bounds: vertex ports', boundsVertex()))
  out.push(alone('bounds: fragment ports, one location free', boundsFragment(LENS_LIMITS.ports - 1)))
  out.push(alone('bounds: fragment ports and the live value', boundsFragment(LENS_LIMITS.ports - 2), { live: LENS_LIMITS.ports - 1 }))
  for (let seed = 1; seed <= 32; seed++) out.push(alone(`fuzz: ${seed}`, fuzzModule(seed)))
  out.push({ name: 'kernel: draws', kind: 'compute', modules: [{ module: checkDraws(), options: KERNEL_WGSL }] })
  out.push({ name: 'kernel: dispatches', kind: 'compute', modules: [{ module: checkDispatches(), options: KERNEL_WGSL }] })
  return Object.freeze(out)
}

/** Every pipeline the scenes create. */
export const SCENE_PIPELINES: readonly (RenderSpec | ComputeSpec)[] = SPECS

/** Lowers a corpus entry's modules to WGSL (throws a Fault of code `lens` where the lowering refuses). */
export function lowerEntry(e: CorpusEntry): readonly string[] {
  return e.modules.map((m) => toWgsl(m.module, m.options).code)
}
