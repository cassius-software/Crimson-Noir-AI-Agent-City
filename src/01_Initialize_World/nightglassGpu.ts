// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is Nightglass's GPU back end over the browser's WebGPU: the device core the folder's
 * BackendDevice contract asks for, so that an app's Nightglass calls draw on the real GPU instead of the reference
 * renderer. It has three parts.
 * - prepareNightglassGpu() checks once per GPUDevice that the device can carry Nightglass exactly (P0 its limits, P1
 *   the WGSL shapes the lowering prints, P2 the current viewport rule, P3 the stage interface at its maxima, P4 the
 *   indirect check kernels, P5 whether fine derivatives tell lanes apart) and makes the objects every device shares
 *   (the EMPTY and HIDDEN bind group layouts, the empty bind group, the zero block).
 * - webgpuBackend() turns those facts into a Backend with one adapter, whose devices are GpuDevice.
 * - GpuDevice keeps memory as the reference does (upload and readback memory never become GPU objects, so a forgotten
 *   flush or invalidate shows stale bytes exactly as there), makes buffers, images, views, samplers, bind group layouts
 *   (one per compatible core layout) and bind groups, lowers Lens modules to WGSL with toWgsl when a pipeline is made
 *   (the access of storage from the layout, output kinds from the attachments, the live location when the vertex lens
 *   may leave its position unwritten), gives each pipeline its own layout with EMPTY at every set index its lenses do
 *   not read and HIDDEN at index 3, creates pipelines asynchronously, and runs submits: plans cached per recorded list
 *   (nightglassPlan.ts), one command encoder per submit (nightglassEncode.ts), hoisted queue writes, the arena's pages,
 *   readback through staging buffers merged before `done`.
 * What breaks if it is removed? Nightglass would have only the reference renderer: every app would draw on the CPU,
 * and nothing would check a browser's WebGPU before handing it Nightglass work.
 *
 * Rules (pinned by nightglassGpu.test.ts on the strict fake):
 * - Every WebGPU call the back end makes sits inside a scope trio (validation, out-of-memory, internal), popped at
 *   once; an error any of them holds, or a rejected pop, loses the device. The core refused first, so a WebGPU error
 *   is a bug of this back end, and a loud loss is better than a wrong picture. The back end never destroys the
 *   GPUDevice: a loss is Nightglass's alone.
 * - A submit either refuses before any of its work reaches the queue (a Fault of code `device`, the device going on)
 *   or, once a queue call has run, loses the device before it raises. A draw or dispatch whose storage bindings WebGPU
 *   refuses as aliasing and the core allows (overlapping ranges of one buffer with one of them writable, or one level
 *   and layer of an image bound as a storage image twice), which the back end does not emulate yet, is refused before
 *   any work runs, saying so.
 * - Indirect draws and dispatches run through the check kernels the prepare step compiled (P4, shared by every device
 *   on the GPUDevice, so a submit never waits for them and their refusal refuses the GPUDevice, not a submit). A
 *   kernel's set 0 is made once per (app buffer, window start, work page, slot page) and its block's group once per
 *   (work page, offset), both kept while those buffers live; copies within one buffer go through the submit's scratch
 *   region of a work page, and copies within one level and layer of an image through a pooled scratch image of the
 *   image's format (nightglassEncode.ts says how).
 * - `done` is called once per submit, in submission order, from a promise callback (outside any Nightglass call),
 *   after readback bytes have landed; never after a loss. A loss drops every submit taken and not done (held, or on
 *   the queue), oldest first, through the core's `dropped`, so the core lets go of what they held and the app can
 *   destroy the device and its objects; a submit during which holding finds the limit passed is dropped and refused.
 *   A submit that names a pipeline not compiled yet is held, with the host bytes it reads and the bind groups of its
 *   sets taken at once (a set written before it runs, which checks off allows, does not reach it), and every later
 *   submit waits behind it, so queue order is kept; a hold longer than holdLimitMs loses the device.
 * - close() (the core destroyed the device) destroys the pooled slot and work pages, staging and scratch textures,
 *   releases held work and drops what is not done; the GPUDevice's lost promise holds the device only weakly, and a
 *   closed device hears of no loss, so opening and destroying devices on one GPUDevice leaves nothing behind.
 * - Plans are cached per frozen commands array (a WeakMap), with what in them is refused; pass descriptors per planned
 *   pass, bind groups of slots per page, the kernels' bind groups as above, shader modules by their whole text (a Map
 *   keyed by the text does the hash and the full comparison at once), pipeline layouts by their group layouts, bind
 *   group layouts by the core's compatibility key: a list submitted again plans nothing and allocates nothing per
 *   draw.
 * - A draw or dispatch with no constants and no vertex checks binds one zero block every device on the GPUDevice shares
 *   (made at prepare, never written); slot pages are made only when a block or an indirect command's checked numbers
 *   need a slot, so a submit with neither makes and writes none.
 * - Upload and readback memory are host arrays only; the readback staging still waiting on its map when the device is
 *   lost is destroyed with the pooled staging.
 * - A render pipeline with no attachment is valid in the core but can never draw there (a pass has an attachment and
 *   a bound pipeline matches it slot by slot); WebGPU refuses one, so none is made.
 * - The hold's clock is the browser's (performance.now and setTimeout) unless the options hand another, as a test does.
 */
import { SOFT_LIMITS, WGSL_HIDDEN, arrayOf, fail, FORMATS, isFault, lens, positionSure, toWgsl } from '../07_Execute_Actions/terminal/nightglass/index.ts'
import type {
  AdapterKind, AdapterReport, Backend, BackendDevice, BindingEntry, BindingLayoutInfo, BlendPart, BoundEntry, BufferInfo, ColorOutput, Command, Feature, Format,
  Handle, ImageDims, ImageInfo, Inst, LensModule, Limits, MemoryKindName, Range, RenderPipelineInfo, SamplerInfo, Stage, Val, VertexFormat, WgslOptions, Wrap,
} from '../07_Execute_Actions/terminal/nightglass/index.ts'
import { adapterLine } from './gpuDevice.ts'
import { compilationLines, refusalReason } from './gpuPipelines.ts'
import { aliased, encodeSubmit, passDescriptor } from './nightglassEncode.ts'
import type { EncodeEnv, StorageBinding } from './nightglassEncode.ts'
import { KERNEL_LAYOUT, KERNEL_WGSL, checkDispatches, checkDraws } from './nightglassKernels.ts'
import {
  ARENA, BUF_COPY_DST, BUF_COPY_SRC, BUF_MAP_READ, BUF_STORAGE, BUF_UNIFORM, FORMAT_MAP, MAP_READ, SCRATCH_IMAGE_USAGE, SHADER_COMPUTE, SHADER_FRAGMENT,
  SHADER_VERTEX, SLOT_PAGE_USAGE, STAGING_USAGE, TEX_RENDER_ATTACHMENT, TEX_TEXTURE_BINDING, WORK_PAGE_USAGE, applyMerges, bufferUsage, computeFacts,
  hoistedWrites, imageUsage, planList, planSubmit, renderFacts, takeBytes,
} from './nightglassPlan.ts'
import type {
  BufferFacts, CheckDispatch, ComputeFacts, HostWrite, ImageFacts, ListPlan, PassDesc, PipelineVariant, PlanEnv, RenderFacts, SetFacts, SubmitPlan, ViewFacts,
} from './nightglassPlan.ts'

// ---------------------------------------------------------------------------------------------------
// What the prepare step finds and makes

/** The indirect check kernels, compiled at prepare (P4), with the layout of their set 0. */
export interface KernelPipelines {
  readonly layout: GPUBindGroupLayout
  readonly draws: GPUComputePipeline
  readonly dispatches: GPUComputePipeline
}

/** The objects every Nightglass device on one GPUDevice shares. */
export interface SharedObjects {
  /** A bind group layout with no entries: every set index a pipeline's lenses do not read. */
  readonly empty: GPUBindGroupLayout
  /** Group 3: the hidden block, one uniform buffer of WGSL_HIDDEN.size bytes seen by every stage. */
  readonly hidden: GPUBindGroupLayout
  /** The bind group of EMPTY. */
  readonly emptyGroup: GPUBindGroup
  /** A slot's worth of bytes that are never written (zero), and its bind group on HIDDEN: the hidden block of a draw or dispatch with no constants and no vertex checks. */
  readonly zeroBuffer: GPUBuffer
  readonly zeroGroup: GPUBindGroup
}

/** What prepareNightglassGpu() found a GPUDevice can do, and the objects it made on it. */
export interface NightglassGpuFacts {
  readonly device: GPUDevice
  /** The adapter in one line, from gpuDevice.ts. */
  readonly line: string
  readonly kind: AdapterKind
  /** The optional abilities the device was created with, by Nightglass's names. */
  readonly features: readonly Feature[]
  /** P5: fine derivatives tell the lanes of a quad apart (reported, never required). */
  readonly fine: boolean
  readonly kernels: KernelPipelines
  readonly shared: SharedObjects
}

/**
 * P0: every WebGPU limit SOFT_LIMITS rests on, and what it must be (at least, or at most for the alignments). They are
 * WebGPU's defaults, so a device created with default limits passes; a limit the browser does not report is not short.
 */
export const WEBGPU_LIMIT_NEEDS: readonly { readonly name: string; readonly need: number; readonly most: boolean }[] = Object.freeze(
  ([
    ['maxTextureDimension2D', 8192], ['maxTextureArrayLayers', 256], ['maxBindGroups', 4], ['maxBindingsPerBindGroup', 16],
    ['maxUniformBufferBindingSize', 65536], ['maxStorageBufferBindingSize', 134217728],
    ['minUniformBufferOffsetAlignment', 256, true], ['minStorageBufferOffsetAlignment', 256, true],
    ['maxUniformBuffersPerShaderStage', 12], ['maxStorageBuffersPerShaderStage', 8], ['maxSampledTexturesPerShaderStage', 16],
    ['maxSamplersPerShaderStage', 16], ['maxStorageTexturesPerShaderStage', 4], ['maxDynamicUniformBuffersPerPipelineLayout', 8],
    ['maxDynamicStorageBuffersPerPipelineLayout', 4], ['maxVertexBuffers', 8], ['maxVertexAttributes', 16], ['maxVertexBufferArrayStride', 2048],
    ['maxBindGroupsPlusVertexBuffers', 12], ['maxInterStageShaderVariables', 16], ['maxColorAttachments', 8], ['maxColorAttachmentBytesPerSample', 32],
    ['maxComputeInvocationsPerWorkgroup', 256], ['maxComputeWorkgroupSizeX', 256], ['maxComputeWorkgroupSizeY', 256], ['maxComputeWorkgroupSizeZ', 64],
    ['maxComputeWorkgroupsPerDimension', 65535], ['maxBufferSize', 268435456],
  ] as const).map(([name, need, most]) => Object.freeze({ name, need, most: most === true })),
)

/** Nightglass's optional abilities and the WebGPU features they are. */
const FEATURE_MAP: readonly (readonly [Feature, string])[] = Object.freeze([['float32-filter', 'float32-filterable'], ['depth-unclipped', 'depth-clip-control']] as const)

/** Nightglass's optional abilities among a set of WebGPU features: a device's (what it was opened with) or an adapter's (what it offers). */
export function nightglassFeatures(supported: { has(name: string): boolean }): Feature[] {
  return FEATURE_MAP.filter(([, f]) => supported.has(f)).map(([n]) => n)
}

/** The text of P2's refusal. */
const OLD_VIEWPORT = 'this browser keeps the old viewport rule; the reference renderer is used'

/** What kind of device an adapter is, from what the browser says of it (`reference` stays the reference renderer's). */
export function adapterKind(info: Partial<Pick<GPUAdapterInfo, 'vendor' | 'architecture' | 'description' | 'isFallbackAdapter'>> | null | undefined): 'gpu' | 'integrated' | 'software' {
  if (!info) return 'gpu'
  if (info.isFallbackAdapter === true) return 'software'
  if (/swiftshader|llvmpipe|lavapipe|software/i.test([info.vendor, info.architecture, info.description].join(' '))) return 'software'
  if (/^(arm|qualcomm|apple|imagination|intel)$/i.test(info.vendor ?? '')) return 'integrated'
  return 'gpu'
}

/** What was thrown, as words. */
const words = (e: unknown): string => (e instanceof Error || e instanceof DOMException ? e.message : typeof e === 'object' && e !== null && 'message' in e ? String((e as { message: unknown }).message) : String(e))

// ---------------------------------------------------------------------------------------------------
// Error scopes

/** The first error a scope trio held: its filter and the browser's words. */
interface ScopeError {
  readonly type: GPUErrorFilter
  readonly message: string
}

const quiet = (): void => undefined

function openScope(device: GPUDevice): void {
  device.pushErrorScope('validation')
  device.pushErrorScope('out-of-memory')
  device.pushErrorScope('internal')
}

/** Pops the trio (innermost first, at once) and settles on the first error, validation first; rejects if a pop does. */
function closeScope(device: GPUDevice): Promise<ScopeError | null> {
  const internal = device.popErrorScope()
  const memory = device.popErrorScope()
  const validation = device.popErrorScope()
  const result = Promise.all([validation, memory, internal]).then(([v, m, i]): ScopeError | null =>
    v !== null ? { type: 'validation', message: v.message } : m !== null ? { type: 'out-of-memory', message: m.message } : i !== null ? { type: 'internal', message: i.message } : null,
  )
  // Whoever reads the result later reads it then; a rejection before that is not an unhandled one.
  result.catch(quiet)
  return result
}

// ---------------------------------------------------------------------------------------------------
// Mappings shared by the prepare step and the device

const STAGE_BITS: { readonly [K in Stage]: number } = Object.freeze({ vertex: SHADER_VERTEX, fragment: SHADER_FRAGMENT, compute: SHADER_COMPUTE })
const stageBits = (stages: readonly Stage[]): number => stages.reduce((v, s) => v | STAGE_BITS[s], 0)

const VERTEX_MAP: { readonly [K in VertexFormat]: GPUVertexFormat } = Object.freeze({
  f32: 'float32', f32x2: 'float32x2', f32x3: 'float32x3', f32x4: 'float32x4', u32: 'uint32', u32x2: 'uint32x2', u32x3: 'uint32x3', u32x4: 'uint32x4',
  i32: 'sint32', i32x2: 'sint32x2', i32x3: 'sint32x3', i32x4: 'sint32x4', unorm8x4: 'unorm8x4',
})

const WRAP_MAP: { readonly [K in Wrap]: GPUAddressMode } = Object.freeze({ clamp: 'clamp-to-edge', repeat: 'repeat', mirror: 'mirror-repeat' })

const gpuFormat = (f: Format): GPUTextureFormat => FORMAT_MAP[f] as GPUTextureFormat

/** A core binding entry (sorted and filled in) as WebGPU's layout entry; minBindingSize 0 leaves the size to draw time. */
function layoutEntry(e: BindingEntry): GPUBindGroupLayoutEntry {
  const binding = e.binding
  const visibility = stageBits(e.stages)
  const hasDynamicOffset = e.dynamic === true
  switch (e.kind) {
    case 'uniform': return { binding, visibility, buffer: { type: 'uniform', hasDynamicOffset, minBindingSize: 0 } }
    case 'storage': return { binding, visibility, buffer: { type: 'storage', hasDynamicOffset, minBindingSize: 0 } }
    case 'storage-read': return { binding, visibility, buffer: { type: 'read-only-storage', hasDynamicOffset, minBindingSize: 0 } }
    case 'image': {
      const s = e.sample ?? 'float'
      const sampleType: GPUTextureSampleType = s === 'depth' ? 'depth' : s === 'uint' ? 'uint' : s === 'sint' ? 'sint' : e.unfiltered === true ? 'unfilterable-float' : 'float'
      return { binding, visibility, texture: { sampleType, viewDimension: e.dims ?? '2d', multisampled: false } }
    }
    case 'sampler': return { binding, visibility, sampler: { type: e.filtering === false ? 'non-filtering' : 'filtering' } }
    case 'storage-image':
      if (e.format === undefined) throw new Error('a storage image entry has no format')
      return { binding, visibility, storageTexture: { access: 'write-only', format: gpuFormat(e.format), viewDimension: '2d' } }
  }
}

/** The hidden group's layout. */
const HIDDEN_ENTRY: GPUBindGroupLayoutEntry = Object.freeze({
  binding: WGSL_HIDDEN.binding,
  visibility: SHADER_VERTEX | SHADER_FRAGMENT | SHADER_COMPUTE,
  buffer: Object.freeze({ type: 'uniform' as const, hasDynamicOffset: false, minBindingSize: WGSL_HIDDEN.size }),
})

function makeShared(device: GPUDevice): SharedObjects {
  const empty = device.createBindGroupLayout({ entries: [], label: 'nightglass empty' })
  const hidden = device.createBindGroupLayout({ entries: [HIDDEN_ENTRY], label: 'nightglass hidden' })
  const zeroBuffer = device.createBuffer({ size: ARENA.slot, usage: BUF_UNIFORM, label: 'nightglass zero block' })
  return Object.freeze({
    empty,
    hidden,
    emptyGroup: device.createBindGroup({ layout: empty, entries: [], label: 'nightglass empty' }),
    zeroBuffer,
    zeroGroup: device.createBindGroup({ layout: hidden, entries: [{ binding: 0, resource: { buffer: zeroBuffer, offset: 0, size: WGSL_HIDDEN.size } }], label: 'nightglass zero block' }),
  })
}

// ---------------------------------------------------------------------------------------------------
// The lowering's options, from the pipeline

const INTER_STAGE = 16

/** True when the instructions read a builtin, nested ones included. */
function readsBuiltin(insts: readonly Inst[], name: string): boolean {
  return insts.some((i) => (i.op === 'builtin' && i.name === name) || (i.op === 'if' && (readsBuiltin(i.then, name) || readsBuiltin(i.else, name))) || (i.op === 'loop' && readsBuiltin(i.body, name)))
}

/**
 * The location carrying the live value: the lowest one the vertex lens (and the fragment lens's inputs) leave free,
 * when the vertex lens may leave its position unwritten and the stages have room for one more value; else null (A17).
 */
export function liveLocation(vertex: LensModule, fragment: LensModule | null): number | null {
  if (positionSure(vertex)) return null
  if (vertex.outputs.length + 1 > INTER_STAGE) return null
  if (fragment !== null && fragment.inputs.length + 1 + (readsBuiltin(fragment.body, 'front-facing') ? 1 : 0) > INTER_STAGE) return null
  for (let at = 0; at < INTER_STAGE; at++) {
    if (vertex.outputs.some((p) => p.slot === at)) continue
    if (fragment !== null && fragment.inputs.some((p) => p.slot === at)) continue
    return at
  }
  return null
}

/** The scalar kind a colour attachment's format hands the fragment stage's output. */
const outputKind = (f: Format): 'f32' | 'i32' | 'u32' => (FORMATS[f].kind === 'uint' ? 'u32' : FORMATS[f].kind === 'sint' ? 'i32' : 'f32')

function trimNulls<T>(list: (T | null)[]): (T | null)[] {
  while (list.length > 0 && list[list.length - 1] === null) list.pop()
  return list
}

const blendComponent = (p: BlendPart): GPUBlendComponent => ({ srcFactor: p.src, dstFactor: p.dst, operation: p.op ?? 'add' })

function colorTarget(o: ColorOutput): GPUColorTargetState {
  const t: GPUColorTargetState = { format: gpuFormat(o.format), writeMask: o.mask ?? 15 }
  if (o.blend !== undefined) t.blend = { color: blendComponent(o.blend.color), alpha: blendComponent(o.blend.alpha) }
  return t
}

/** A fragment lens that does nothing: what a depth-only pipeline whose vertex lens carries the live value discards through. */
const EMPTY_FRAGMENT: LensModule = lens('fragment').finish()

// ---------------------------------------------------------------------------------------------------
// The prepare step's probes

/** What a probe built: modules whose compilation messages it reads, and promises it waits on. */
interface Trial {
  readonly modules?: readonly (readonly [GPUShaderModule, string])[]
  readonly waits?: readonly Promise<unknown>[]
}

/** A probe's first problem: the scope filter it came through (null for others) and the words. */
interface Problem {
  readonly scope: GPUErrorFilter | null
  readonly words: string
}

/**
 * Runs `build` inside a scope trio (its modules' getCompilationInfo calls too), then waits on the scope, the
 * messages and the probe's promises. Any error, message or rejection is a problem; null when there is none.
 */
async function trial(device: GPUDevice, build: () => Trial): Promise<Problem | null> {
  openScope(device)
  let t: Trial
  let infos: Promise<string[][]>
  try {
    t = build()
    const modules = t.modules ?? []
    infos = Promise.all(modules.map(([m, code]) => m.getCompilationInfo().then((i) => compilationLines(i, code))))
  } catch (e) {
    closeScope(device)
    throw e
  }
  const scope = closeScope(device)
  const [s, c, w] = await Promise.allSettled([scope, infos, Promise.all(t.waits ?? [])])
  if (s.status === 'rejected') return { scope: null, words: `the error scopes could not be read (${words(s.reason)})` }
  if (s.value !== null) return { scope: s.value.type, words: `${s.value.type}: ${s.value.message}` }
  if (c.status === 'rejected') return { scope: null, words: `the compilation messages could not be read (${words(c.reason)})` }
  const lines = c.value.flat()
  if (lines.length > 0) return { scope: null, words: lines.join('; ') }
  if (w.status === 'rejected') return { scope: null, words: `${refusalReason(w.reason)}: ${words(w.reason)}` }
  return null
}

/** The device's limits WEBGPU_LIMIT_NEEDS finds short, as words, or null. */
function shortLimits(limits: GPUSupportedLimits): string | null {
  const short: string[] = []
  for (const n of WEBGPU_LIMIT_NEEDS) {
    const have = (limits as unknown as { readonly [name: string]: unknown })[n.name]
    if (typeof have !== 'number') continue
    if (n.most ? have > n.need : have < n.need) short.push(`${n.name} is ${have}, and Nightglass needs ${n.most ? 'at most' : 'at least'} ${n.need}`)
  }
  return short.length === 0 ? null : `the device's limits are short: ${short.join('; ')}`
}

/** A vertex lens that always writes its position: one triangle over the whole attachment. */
function coverLens(): LensModule {
  const v = lens('vertex')
  const i = v.builtin('vertex-index')
  const x = v.sub(v.mul(v.cast(v.and(i, 1), 'f32'), 4), 1)
  const y = v.sub(v.mul(v.cast(v.shr(i, 1), 'f32'), 4), 1)
  v.position(v.make('f32x4', x, y, 0, 1))
  return v.finish()
}

/**
 * P1: a vertex lens that may leave its position unwritten (so the live value and the NaN position are printed) with a
 * flat u32 output, and a fragment lens reading front-facing and the fragment position that samples with an implicit
 * level and takes dx, dy and width after a loop whose break depends on the lane.
 */
function wgslLenses(): { readonly vertex: LensModule; readonly fragment: LensModule } {
  const v = lens('vertex')
  const i = v.builtin('vertex-index')
  v.out(v.output(0, 'u32', { flat: true }), i)
  v.if(v.lt(i, 3), () => {
    const x = v.sub(v.mul(v.cast(v.and(i, 1), 'f32'), 4), 1)
    const y = v.sub(v.mul(v.cast(v.shr(i, 1), 'f32'), 4), 1)
    v.position(v.make('f32x4', x, y, 0, 1))
  })
  const f = lens('fragment')
  const image = f.image(0, 0)
  const sampler = f.sampler(0, 1)
  const tri = f.input(0, 'u32', { flat: true })
  const at = f.builtin('frag-coord')
  const facing = f.builtin('front-facing')
  const n = f.var('f32', 0)
  f.loop(() => {
    f.if(f.ge(f.get(n), f.pick(at, 'x')), () => f.break())
    f.set(n, f.add(f.get(n), 1))
  })
  const s = f.sample(image, sampler, f.mul(f.pick(at, 'xy'), f.lit('f32x2', 0.25)))
  const x = f.pick(at, 'x')
  const d = f.add(f.add(f.dx(x), f.dy(x)), f.deriv('width', x))
  f.out(f.output(0, 'f32x4'), f.add(s, f.make('f32x4', d, f.choose(facing, 1, 0), f.get(n), f.cast(tri, 'f32'))))
  return { vertex: v.finish(), fragment: f.finish() }
}

/** P3: `count` values passed between the stages, and front-facing read too when `facing`. */
function interfaceLenses(count: number, facing: boolean): { readonly vertex: LensModule; readonly fragment: LensModule } {
  const v = lens('vertex')
  for (let k = 0; k < count; k++) v.out(v.output(k, 'f32'), k)
  v.position(v.make('f32x4', 0, 0, 0, 1))
  const f = lens('fragment')
  let sum: Val = f.f32(0)
  for (let k = 0; k < count; k++) sum = f.add(sum, f.input(k, 'f32'))
  if (facing) sum = f.add(sum, f.choose(f.builtin('front-facing'), 1, 0))
  f.out(f.output(0, 'f32x4'), f.make('f32x4', sum, 0, 0, 1))
  return { vertex: v.finish(), fragment: f.finish() }
}

/** P5: each lane of a 2 x 2 attachment writes dx of its lane number squared into a storage buffer. */
function fineLens(): LensModule {
  const f = lens('fragment')
  const out = f.storage(0, 0, { v: arrayOf('f32') }, { writable: true })
  const at = f.builtin('frag-coord')
  const lane = f.add(f.floor(f.pick(at, 'x')), f.mul(f.floor(f.pick(at, 'y')), 2))
  const d = f.dx(f.mul(lane, lane))
  f.write(out, ['v', f.cast(lane, 'u32')], d)
  f.out(f.output(0, 'f32x4'), f.make('f32x4', 0, 0, 0, 1))
  return f.finish()
}

const NATIVE = (storage: WgslOptions['storage'], outputs: WgslOptions['outputs'], live: number | null): WgslOptions => ({ storage, outputs, vertexRate: 0, live, arithmetic: 'native' })

/**
 * Checks once that a GPUDevice can carry Nightglass exactly (P0 to P5, see the head of the file), and makes the
 * objects its devices share. Refuses with words a card can show; P5 never refuses, it only sets `fine`.
 */
export async function prepareNightglassGpu(device: GPUDevice, info: GPUAdapterInfo | null): Promise<NightglassGpuFacts | { readonly refused: string }> {
  const short = shortLimits(device.limits)
  if (short !== null) return { refused: short }
  const features = nightglassFeatures(device.features)
  const trash: { destroy(): void }[] = []
  const mapped: GPUBuffer[] = []
  const cleanup = async (): Promise<Problem | null> => trial(device, () => {
    for (const b of mapped) b.unmap()
    for (const t of trash) t.destroy()
    return {}
  })
  const refuse = async (words: string): Promise<{ readonly refused: string }> => {
    await cleanup().catch(quiet)
    return { refused: words }
  }
  try {
    let shared: SharedObjects | undefined
    const made = await trial(device, () => {
      shared = makeShared(device)
      return {}
    })
    if (made !== null || shared === undefined) return refuse(`the shared objects were refused: ${made?.words ?? 'none was made'}`)
    const sh = shared
    // A refusal destroys the zero block with the probes' objects; facts that are handed out keep it.
    trash.push(sh.zeroBuffer)
    const layoutOf = (first: GPUBindGroupLayout | null): GPUPipelineLayout => device.createPipelineLayout({ bindGroupLayouts: [first ?? sh.empty, sh.empty, sh.empty, sh.hidden] })
    const attachmentOf = (format: GPUTextureFormat, size: number): GPUTexture => {
      const t = device.createTexture({ size: [size, size, 1], format, usage: TEX_RENDER_ATTACHMENT | TEX_TEXTURE_BINDING })
      trash.push(t)
      return t
    }

    // P1: the WGSL shapes the lowering prints.
    const p1 = await trial(device, () => {
      const l = wgslLenses()
      const live = liveLocation(l.vertex, l.fragment)
      const vcode = toWgsl(l.vertex, NATIVE([], [], live)).code
      const fcode = toWgsl(l.fragment, NATIVE([null, null], ['f32'], live)).code
      const vm = device.createShaderModule({ code: vcode })
      const fm = device.createShaderModule({ code: fcode })
      const bgl = device.createBindGroupLayout({ entries: [layoutEntry({ binding: 0, kind: 'image', stages: ['fragment'] }), layoutEntry({ binding: 1, kind: 'sampler', stages: ['fragment'] })] })
      const pipeline = device.createRenderPipelineAsync({
        layout: layoutOf(bgl),
        vertex: { module: vm, entryPoint: 'ng_vertex', buffers: [] },
        primitive: { topology: 'triangle-list' },
        fragment: { module: fm, entryPoint: 'ng_fragment', targets: [{ format: 'rgba8unorm' }] },
      })
      return { modules: [[vm, vcode], [fm, fcode]], waits: [pipeline] }
    })
    if (p1 !== null) return refuse(`WGSL as the lowering prints it was refused: ${p1.words}`)

    // P2: a viewport past the attachment, which WebGPU's current rule allows.
    const p2 = await trial(device, () => {
      const t = attachmentOf('rgba8unorm', 4)
      const encoder = device.createCommandEncoder()
      const pass = encoder.beginRenderPass({ colorAttachments: [{ view: t.createView(), loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 0] }] })
      pass.setViewport(-8, -8, 16, 16, 0, 1)
      pass.end()
      device.queue.submit([encoder.finish()])
      return {}
    })
    if (p2 !== null) return refuse(p2.scope === 'validation' ? OLD_VIEWPORT : `the viewport check failed: ${p2.words}`)

    // P3: the stage interface at the core's two maxima.
    const p3 = await trial(device, () => {
      const modules: [GPUShaderModule, string][] = []
      const waits = [[INTER_STAGE, false], [INTER_STAGE - 1, true]].map(([count, facing]) => {
        const l = interfaceLenses(count as number, facing as boolean)
        const vcode = toWgsl(l.vertex, NATIVE([], [], null)).code
        const fcode = toWgsl(l.fragment, NATIVE([], ['f32'], null)).code
        const vm = device.createShaderModule({ code: vcode })
        const fm = device.createShaderModule({ code: fcode })
        modules.push([vm, vcode], [fm, fcode])
        return device.createRenderPipelineAsync({
          layout: layoutOf(null),
          vertex: { module: vm, entryPoint: 'ng_vertex', buffers: [] },
          primitive: { topology: 'triangle-list' },
          fragment: { module: fm, entryPoint: 'ng_fragment', targets: [{ format: 'rgba8unorm' }] },
        })
      })
      return { modules, waits }
    })
    if (p3 !== null) return refuse(`the stage interface of ${INTER_STAGE} values was refused: ${p3.words}`)

    // P4: the indirect check kernels.
    let kernels: KernelPipelines | undefined
    const p4 = await trial(device, () => {
      const layout = device.createBindGroupLayout({ entries: KERNEL_LAYOUT.entries.map(layoutEntry), label: 'nightglass check kernels' })
      const pl = layoutOf(layout)
      const make = (m: LensModule, label: string): [GPUShaderModule, string, Promise<GPUComputePipeline>] => {
        const code = toWgsl(m, KERNEL_WGSL).code
        const module = device.createShaderModule({ code, label })
        return [module, code, device.createComputePipelineAsync({ layout: pl, compute: { module, entryPoint: 'ng_compute' }, label })]
      }
      const draws = make(checkDraws(), 'nightglass draw checks')
      const dispatches = make(checkDispatches(), 'nightglass dispatch checks')
      const both = Promise.all([draws[2], dispatches[2]]).then(([d, x]) => {
        kernels = Object.freeze({ layout, draws: d, dispatches: x })
      })
      return { modules: [[draws[0], draws[1]], [dispatches[0], dispatches[1]]], waits: [both] }
    })
    if (p4 !== null || kernels === undefined) return refuse(`the indirect check kernels were refused: ${p4?.words ?? 'none was made'}`)

    // P5: whether fine derivatives tell the lanes apart. Never refuses.
    let fine = false
    let p5pipeline: Promise<GPURenderPipeline> | undefined
    let p5bgl: GPUBindGroupLayout | undefined
    const p5a = await trial(device, () => {
      const vcode = toWgsl(coverLens(), NATIVE([], [], null)).code
      const fcode = toWgsl(fineLens(), NATIVE(['read_write'], ['f32'], null)).code
      p5bgl = device.createBindGroupLayout({ entries: [layoutEntry({ binding: 0, kind: 'storage', stages: ['fragment'] })] })
      p5pipeline = device.createRenderPipelineAsync({
        layout: layoutOf(p5bgl),
        vertex: { module: device.createShaderModule({ code: vcode }), entryPoint: 'ng_vertex', buffers: [] },
        primitive: { topology: 'triangle-list' },
        fragment: { module: device.createShaderModule({ code: fcode }), entryPoint: 'ng_fragment', targets: [{ format: 'rgba8unorm' }] },
      })
      return { waits: [p5pipeline] }
    })
    if (p5a === null && p5pipeline !== undefined && p5bgl !== undefined) {
      const pipeline = await p5pipeline
      const bgl = p5bgl
      let read: GPUBuffer | undefined
      const p5b = await trial(device, () => {
        const t = attachmentOf('rgba8unorm', 2)
        const storage = device.createBuffer({ size: 16, usage: BUF_STORAGE | BUF_COPY_SRC })
        read = device.createBuffer({ size: 16, usage: BUF_MAP_READ | BUF_COPY_DST })
        trash.push(storage, read)
        const group = device.createBindGroup({ layout: bgl, entries: [{ binding: 0, resource: { buffer: storage, offset: 0, size: 16 } }] })
        const encoder = device.createCommandEncoder()
        const pass = encoder.beginRenderPass({ colorAttachments: [{ view: t.createView(), loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 0] }] })
        pass.setPipeline(pipeline)
        pass.setBindGroup(0, group)
        pass.setBindGroup(1, sh.emptyGroup)
        pass.setBindGroup(2, sh.emptyGroup)
        pass.setBindGroup(3, sh.zeroGroup)
        pass.draw(3)
        pass.end()
        encoder.copyBufferToBuffer(storage, 0, read, 0, 16)
        device.queue.submit([encoder.finish()])
        const r = read
        return { waits: [r.mapAsync(MAP_READ).then(() => {
          mapped.push(r)
          const lanes = new Float32Array(r.getMappedRange(0, 16).slice(0))
          fine = lanes[0] === 1 && lanes[1] === 1 && lanes[2] === 5 && lanes[3] === 5
        })] }
      })
      if (p5b !== null) fine = false
    }

    trash.splice(trash.indexOf(sh.zeroBuffer), 1)
    const done = await cleanup()
    if (done !== null) return { refused: `the check's objects could not be destroyed: ${done.words}` }
    return Object.freeze({ device, line: adapterLine(info), kind: adapterKind(info), features: Object.freeze(features), fine, kernels, shared: sh })
  } catch (e) {
    return refuse(`the checks stopped: ${words(e)}`)
  }
}

// ---------------------------------------------------------------------------------------------------
// The factory

/** A clock the hold reads and wakes on (the browser's by default; a test hands its own). */
export interface HoldClock {
  now(): number
  wake(ms: number, run: () => void): void
}

export interface WebgpuBackendOptions {
  /** The adapter's name (default `WebGPU: ${facts.line}`). */
  readonly name?: string
  /** Bytes of heap 0 (default 1 GiB) and of heap 1 (default 512 MiB). */
  readonly deviceHeap?: number
  readonly hostHeap?: number
  /** Labels on GPU objects and debug groups (default false). */
  readonly labels?: boolean
  /** The lowering's arithmetic (default 'native'; 'stepwise' is refused by the lowering until its part of the slice). */
  readonly arithmetic?: 'native' | 'stepwise'
  /** How long a submit may wait for a pipeline to compile before the device is lost (default 60 s). */
  readonly holdLimitMs?: number
  /** Called once with the reason when a device is lost. */
  readonly onLost?: (reason: string) => void
  /** The hold's clock (default the browser's: performance.now and setTimeout). */
  readonly clock?: HoldClock
}

interface Options {
  readonly labels: boolean
  readonly arithmetic: 'native' | 'stepwise'
  readonly holdLimitMs: number
  readonly onLost: ((reason: string) => void) | null
  readonly clock: HoldClock
  readonly heaps: readonly [number, number]
}

const BROWSER_CLOCK: HoldClock = Object.freeze({
  now: (): number => performance.now(),
  wake: (ms: number, run: () => void): void => {
    const t: unknown = setTimeout(run, ms)
    // Where timers keep a process alive (Node), the hold's does not.
    if (typeof t === 'object' && t !== null && 'unref' in t && typeof t.unref === 'function') t.unref()
  },
})

function optionsOf(o: WebgpuBackendOptions | undefined): Options & { readonly name: string | null } {
  const where = 'webgpuBackend'
  if (o === undefined) return { name: null, labels: false, arithmetic: 'native', holdLimitMs: 60_000, onLost: null, clock: BROWSER_CLOCK, heaps: [2 ** 30, 2 ** 29] }
  if (typeof o !== 'object' || o === null) fail('invalid', `${where}: the options are an object`)
  const known = ['name', 'deviceHeap', 'hostHeap', 'labels', 'arithmetic', 'holdLimitMs', 'onLost', 'clock']
  for (const k of Object.keys(o)) if (!known.includes(k)) fail('invalid', `${where}: the options have no field ${JSON.stringify(k)}`)
  const bytes = (x: unknown, what: string, d: number): number => {
    if (x === undefined) return d
    if (typeof x !== 'number' || !Number.isSafeInteger(x) || x < 1) fail('invalid', `${where}: ${what} is a whole number of bytes of at least 1`)
    return x
  }
  if (o.name !== undefined && (typeof o.name !== 'string' || o.name === '')) fail('invalid', `${where}: the name is a string of at least one character`)
  if (o.labels !== undefined && typeof o.labels !== 'boolean') fail('invalid', `${where}: labels is true or false`)
  if (o.arithmetic !== undefined && o.arithmetic !== 'native' && o.arithmetic !== 'stepwise') fail('invalid', `${where}: arithmetic is native or stepwise`)
  if (o.holdLimitMs !== undefined && (typeof o.holdLimitMs !== 'number' || !(o.holdLimitMs > 0) || !Number.isFinite(o.holdLimitMs))) fail('invalid', `${where}: holdLimitMs is a number of milliseconds above 0`)
  if (o.onLost !== undefined && typeof o.onLost !== 'function') fail('invalid', `${where}: onLost is a function`)
  if (o.clock !== undefined && (typeof o.clock !== 'object' || o.clock === null || typeof o.clock.now !== 'function' || typeof o.clock.wake !== 'function')) fail('invalid', `${where}: the clock has now() and wake()`)
  return {
    name: o.name ?? null,
    labels: o.labels ?? false,
    arithmetic: o.arithmetic ?? 'native',
    holdLimitMs: o.holdLimitMs ?? 60_000,
    onLost: o.onLost ?? null,
    clock: o.clock ?? BROWSER_CLOCK,
    heaps: [bytes(o.deviceHeap, 'deviceHeap', 2 ** 30), bytes(o.hostHeap, 'hostHeap', 2 ** 29)],
  }
}

/** The GPU back end over a prepared GPUDevice: one adapter, whose devices are GpuDevice (see the head of the file). */
export function webgpuBackend(facts: NightglassGpuFacts, options?: WebgpuBackendOptions): Backend {
  const o = optionsOf(options)
  const report: AdapterReport = Object.freeze({
    name: `${o.name ?? `WebGPU: ${facts.line}`}${facts.fine ? '' : ', coarse derivatives'}`,
    kind: facts.kind,
    limits: SOFT_LIMITS,
    features: facts.features,
    heaps: Object.freeze([Object.freeze({ index: 0, size: o.heaps[0], local: true }), Object.freeze({ index: 1, size: o.heaps[1], local: false })]),
    kinds: Object.freeze([
      Object.freeze({ index: 0, name: 'device', heap: 0, host: false }),
      Object.freeze({ index: 1, name: 'images', heap: 0, host: false }),
      Object.freeze({ index: 2, name: 'upload', heap: 1, host: true }),
      Object.freeze({ index: 3, name: 'readback', heap: 1, host: true }),
    ] as const),
    groups: Object.freeze([Object.freeze({ index: 0, graphics: true, compute: true, copy: true, count: 1 })]),
  })
  const adapters = Object.freeze([report])
  return Object.freeze({
    name: 'webgpu',
    adapters: (): readonly AdapterReport[] => adapters,
    open: (adapter: number, features: readonly Feature[], limits: Limits): BackendDevice => {
      if (adapter !== 0) fail('invalid', `WebGPU back end: open: it has one adapter, 0, not ${String(adapter)}`)
      for (const f of features) if (!facts.features.includes(f)) fail('device', `WebGPU back end: open: the device was not created with ${f}`)
      return new GpuDevice(facts, o, limits)
    },
  })
}

// ---------------------------------------------------------------------------------------------------
// The device's handles

/** Memory: upload and readback memory keep the host's bytes and the bytes commands see; device memory keeps none. */
class GpuMemory {
  readonly kind: MemoryKindName
  readonly size: number
  readonly heap: 0 | 1
  private hostArray: Uint8Array | null = null
  private deviceArray: Uint8Array | null = null

  constructor(kind: MemoryKindName, size: number) {
    this.kind = kind
    this.size = size
    this.heap = kind === 'device' || kind === 'images' ? 0 : 1
  }

  get seen(): boolean {
    return this.kind === 'upload' || this.kind === 'readback'
  }

  hostBytes(): Uint8Array {
    this.hostArray ??= new Uint8Array(this.size)
    return this.hostArray
  }

  deviceBytes(): Uint8Array {
    this.deviceArray ??= new Uint8Array(this.size)
    return this.deviceArray
  }

  drop(): void {
    this.hostArray = null
    this.deviceArray = null
  }
}

/** A buffer: a GPUBuffer in device memory, else a range of its memory's bytes. */
class GpuBuffer implements BufferFacts {
  readonly size: number
  readonly memory: MemoryKindName
  readonly mem: GpuMemory
  readonly offset: number
  readonly gpu: GPUBuffer | null
  /** Held submits that name it; a destroy waits for them to reach the queue. */
  holds = 0
  doomed = false

  constructor(size: number, mem: GpuMemory, offset: number, gpu: GPUBuffer | null) {
    this.size = size
    this.memory = mem.kind
    this.mem = mem
    this.offset = offset
    this.gpu = gpu
  }
}

class GpuImage implements ImageFacts {
  readonly format: Format
  readonly width: number
  readonly height: number
  readonly layers: number
  readonly levels: number
  readonly samples: 1 | 4
  readonly texture: GPUTexture
  holds = 0
  doomed = false

  constructor(info: Required<ImageInfo>, texture: GPUTexture) {
    this.format = info.format
    this.width = info.width
    this.height = info.height
    this.layers = info.layers
    this.levels = info.levels
    this.samples = info.samples
    this.texture = texture
  }
}

/** A view, and (made when first needed) its single-level, single-layer 2d view for attachments and storage images. */
class GpuView implements ViewFacts {
  readonly image: GpuImage
  readonly dims: ImageDims
  readonly levels: Range
  readonly layers: Range
  readonly view: GPUTextureView
  one: GPUTextureView | null

  constructor(image: GpuImage, dims: ImageDims, levels: Range, layers: Range, view: GPUTextureView) {
    this.image = image
    this.dims = dims
    this.levels = levels
    this.layers = layers
    this.view = view
    this.one = dims === '2d' && levels.count === 1 && layers.count === 1 ? view : null
  }
}

class GpuSampler {
  readonly sampler: GPUSampler

  constructor(sampler: GPUSampler) {
    this.sampler = sampler
  }
}

class GpuLayout {
  /** Sorted by binding. */
  readonly entries: readonly BindingEntry[]
  readonly bgl: GPUBindGroupLayout
  /** The bind group layout's number on this device (equal for compatible core layouts). */
  readonly id: number
  readonly dynamic: number
  /** Per binding with a dynamic offset: its index among the set's offsets (in binding order, as WebGPU takes them). */
  readonly dynamicIndex: ReadonlyMap<number, number>

  constructor(entries: readonly BindingEntry[], bgl: GPUBindGroupLayout, id: number) {
    this.entries = entries
    this.bgl = bgl
    this.id = id
    const dynamic = entries.filter((e) => e.dynamic === true)
    this.dynamic = dynamic.length
    this.dynamicIndex = new Map(dynamic.map((e, k) => [e.binding, k]))
  }
}

class GpuPipelineLayout {
  readonly sets: readonly GpuLayout[]

  constructor(sets: readonly GpuLayout[]) {
    this.sets = sets
  }
}

class GpuSet implements SetFacts {
  readonly layout: GpuLayout
  readonly dynamic: number
  resources: readonly Handle[] = []
  /** Its storage buffer and storage image bindings, for the aliasing refusal (aliased() in nightglassEncode.ts). */
  storage: readonly StorageBinding[] = []
  group: GPUBindGroup | null = null

  constructor(layout: GpuLayout) {
    this.layout = layout
    this.dynamic = layout.dynamic
  }
}

class GpuLens {
  readonly module: LensModule

  constructor(module: LensModule) {
    this.module = module
  }
}

/** A pipeline variant's WebGPU pipeline: null until its promise resolves. */
interface VariantState {
  gpu: GPURenderPipeline | GPUComputePipeline | null
}

type Modules = readonly (readonly [GPUShaderModule, string])[]

class GpuRender {
  readonly facts: RenderFacts
  /** The descriptor of the plain (or uint16 strip) variant; null for a pipeline with no attachment, which is never made. */
  readonly base: GPURenderPipelineDescriptor | null
  readonly modules: Modules
  readonly states = new Map<'none' | 'uint16' | 'uint32', VariantState>()

  constructor(facts: RenderFacts, base: GPURenderPipelineDescriptor | null, modules: Modules) {
    this.facts = facts
    this.base = base
    this.modules = modules
  }
}

class GpuCompute {
  readonly facts: ComputeFacts
  readonly state: VariantState

  constructor(facts: ComputeFacts, state: VariantState) {
    this.facts = facts
    this.state = state
  }
}

/** A handle as the class the back end made it as. */
function the<T>(h: Handle, c: abstract new (...args: never[]) => T, what: string): T {
  if (!(h instanceof c)) throw new Error(`${what} is not an object this back end made`)
  return h
}

/** A submit the back end took: the core's two ways of hearing how it ended (see BackendDevice.submit). */
interface Taken {
  readonly done: () => void
  readonly dropped: () => void
}

/** A submit held for a pipeline, with the host bytes it reads and the bind groups of its sets taken at submit. */
interface Held {
  readonly work: SubmitPlan
  readonly taken: Taken
  readonly writes: readonly HostWrite[]
  readonly groups: ReadonlyMap<GpuSet, GPUBindGroup>
  readonly since: number
  readonly holds: readonly (GpuBuffer | GpuImage)[]
  released: boolean
}

interface Pooled<T> {
  readonly object: T
  last: number
}
interface SlotPage extends Pooled<GPUBuffer> {
  readonly groups: (GPUBindGroup | undefined)[]
}

/** A list's plan, and the words of its refusal when WebGPU would refuse its bindings as aliasing (aliased()). */
interface Cached {
  readonly plan: ListPlan
  readonly refusal: string | null
}

/** Pooled arena objects unused for this many submits are destroyed. */
const IDLE_SUBMITS = 120

/** A loss whose words are whole already. */
class Loss extends Error {}

const WHERE = 'WebGPU back end'

// ---------------------------------------------------------------------------------------------------
// The device

class GpuDevice implements BackendDevice {
  private readonly device: GPUDevice
  private readonly queue: GPUQueue
  private readonly shared: SharedObjects
  private readonly options: Options
  private readonly limit: number
  private lostReason: string | null = null
  private readonly heapUsed = [0, 0]
  private readonly env: PlanEnv
  private readonly encodeEnv: EncodeEnv
  private readonly plans = new WeakMap<readonly Command[], Cached>()
  private readonly passes = new WeakMap<PassDesc, GPURenderPassDescriptor>()
  private readonly layouts = new Map<string, { readonly bgl: GPUBindGroupLayout; readonly id: number }>()
  private readonly pipelineLayouts = new Map<string, GPUPipelineLayout>()
  private readonly modules = new Map<string, GPUShaderModule>()
  private readonly held: Held[] = []
  /** Submits taken (held, or on the queue) whose `done` has not come: a loss or the close drops each. */
  private readonly open = new Set<Taken>()
  /** The bind groups of the sets a held submit names, as they were at submit, while it is encoded. */
  private heldGroups: ReadonlyMap<GpuSet, GPUBindGroup> | null = null
  /** Set by close(): the core destroyed the device, and nothing of it is heard again. */
  private closed = false
  private tail: Promise<void> = Promise.resolve()
  private submits = 0
  private readonly slotPool: SlotPage[] = []
  private readonly workPool = new Map<number, Pooled<GPUBuffer>[]>()
  private readonly stagingFree = new Map<number, Pooled<GPUBuffer>[]>()
  /** Staging buffers a submitted readback has not merged yet. */
  private readonly stagingOut = new Set<GPUBuffer>()
  private readonly scratchPool = new Map<string, Pooled<GPUTexture>>()
  private readonly kernels: KernelPipelines
  /** The kernels' set 0, per app buffer, then work page, then slot page (their GPUBuffers), then window start. */
  private readonly checkSets = new WeakMap<GPUBuffer, WeakMap<GPUBuffer, WeakMap<GPUBuffer, Map<number, GPUBindGroup>>>>()
  /** The group 3 of the kernels' blocks, per work page (its GPUBuffer), then offset. */
  private readonly checkBlocks = new WeakMap<GPUBuffer, Map<number, GPUBindGroup>>()

  constructor(facts: NightglassGpuFacts, options: Options, limits: Limits) {
    this.device = facts.device
    this.queue = facts.device.queue
    this.shared = facts.shared
    this.kernels = facts.kernels
    this.options = options
    this.limit = options.holdLimitMs
    // The GPUDevice outlives this device; its lost promise must not keep this device (and its pools) alive.
    const self = new WeakRef(this)
    this.device.lost.then(
      (info) => self.deref()?.lose(`${info.reason}: ${info.message}`),
      (e: unknown) => self.deref()?.lose(`device.lost rejected (${words(e)})`),
    )
    this.env = Object.freeze({
      limits,
      labels: options.labels,
      buffer: (h: Handle): BufferFacts => the(h, GpuBuffer, 'the buffer'),
      image: (h: Handle): ImageFacts => the(h, GpuImage, 'the image'),
      view: (h: Handle): ViewFacts => the(h, GpuView, 'the view'),
      set: (h: Handle): SetFacts => the(h, GpuSet, 'the binding set'),
      render: (h: Handle): RenderFacts => the(h, GpuRender, 'the render pipeline').facts,
      compute: (h: Handle): ComputeFacts => the(h, GpuCompute, 'the compute pipeline').facts,
    })
    this.encodeEnv = Object.freeze({
      kernels: facts.kernels,
      buffer: (h: Handle): GPUBuffer => {
        const b = the(h, GpuBuffer, 'the buffer').gpu
        if (b === null) throw new Error('a buffer in host memory reached the encoder')
        return b
      },
      texture: (h: Handle): GPUTexture => the(h, GpuImage, 'the image').texture,
      group: (set: Handle | null): GPUBindGroup => {
        if (set === null) return this.shared.emptyGroup
        const s = the(set, GpuSet, 'the binding set')
        const g = this.heldGroups?.get(s) ?? s.group
        if (g === null) throw new Error('a binding set that was never written reached the encoder')
        return g
      },
      pipeline: (v: PipelineVariant): GPURenderPipeline | GPUComputePipeline => {
        const p = this.stateOf(v).gpu
        if (p === null) throw new Error('a pipeline that is not ready reached the encoder')
        return p
      },
      pass: (desc: PassDesc): GPURenderPassDescriptor => {
        let d = this.passes.get(desc)
        if (d === undefined) {
          d = passDescriptor(desc, (h) => this.single(the(h, GpuView, 'the attachment view')), undefined)
          this.passes.set(desc, d)
        }
        return d
      },
      scratch: (format: Format, width: number, height: number): GPUTexture => {
        const key = `${format} ${width}x${height}`
        let s = this.scratchPool.get(key)
        if (s === undefined) {
          s = { object: this.device.createTexture({ size: [width, height, 1], format: gpuFormat(format), usage: SCRATCH_IMAGE_USAGE, label: this.label('nightglass scratch') }), last: 0 }
          this.scratchPool.set(key, s)
        }
        s.last = this.submits
        return s.object
      },
    })
  }

  // -------------------------------------------------------------------------------------------------
  // Scopes and loss

  private label(text: string | undefined): string | undefined {
    return this.options.labels && text !== undefined && text !== '' ? text : undefined
  }

  /** Runs WebGPU calls inside a scope trio, popped at once; an error it holds loses the device (see the head of the file). */
  private scoped<T>(what: string, f: () => T): T {
    openScope(this.device)
    let value: T
    try {
      value = f()
    } finally {
      this.watch(what, closeScope(this.device))
    }
    return value
  }

  private watch(what: string, result: Promise<ScopeError | null>): void {
    result.then(
      (err) => {
        if (err !== null) this.lose(lossWords(what, err))
      },
      (e: unknown) => this.lose(`${what}: the error scopes could not be read (${words(e)})`),
    )
  }

  /**
   * Loses the device: the first reason stays; held work is released (destroys that waited on it run); every submit
   * taken and not done is dropped, oldest first, so the core lets go of what it held (no `done` is called from now on);
   * then the host is told. A closed device hears of no loss.
   */
  private lose(reason: string): void {
    if (this.lostReason !== null || this.closed) return
    this.lostReason = reason
    for (const h of this.held.splice(0)) this.release(h)
    // Staging, pooled or still waiting on its map: no merge will read it now.
    const staging = [...[...this.stagingFree.values()].flat().map((p) => p.object), ...this.stagingOut]
    this.stagingFree.clear()
    this.stagingOut.clear()
    if (staging.length > 0) this.scoped('destroy', () => staging.forEach((b) => b.destroy()))
    this.dropAll()
    try {
      this.options.onLost?.(reason)
    } catch {
      // The host's callback raised; the device is lost all the same.
    }
  }

  /** Drops every submit taken and not done, oldest first. */
  private dropAll(): void {
    const taken = [...this.open]
    this.open.clear()
    for (const t of taken) t.dropped()
  }

  lost(): string | null {
    return this.lostReason
  }

  // -------------------------------------------------------------------------------------------------
  // Memory

  allocate(kind: MemoryKindName, size: number): Handle {
    const m = new GpuMemory(kind, size)
    const left = this.options.heaps[m.heap] - this.heapUsed[m.heap]
    if (size > left) fail('memory', `${WHERE}: allocate: heap ${m.heap} has ${left} bytes left, not ${size}`)
    this.heapUsed[m.heap] += size
    return m
  }

  private seenMemory(memory: Handle, where: string): GpuMemory {
    const m = the(memory, GpuMemory, 'the memory')
    if (!m.seen) fail('memory', `${WHERE}: ${where}: ${m.kind} memory is not seen by the host`)
    return m
  }

  hostBytes(memory: Handle): Uint8Array {
    return this.seenMemory(memory, 'hostBytes').hostBytes()
  }

  flush(memory: Handle, offset: number, size: number): void {
    const m = this.seenMemory(memory, 'flush')
    m.deviceBytes().set(m.hostBytes().subarray(offset, offset + size), offset)
  }

  invalidate(memory: Handle, offset: number, size: number): void {
    const m = this.seenMemory(memory, 'invalidate')
    m.hostBytes().set(m.deviceBytes().subarray(offset, offset + size), offset)
  }

  /** A buffer's bytes in host memory as commands see them. */
  private readonly bytesOf = (h: Handle): Uint8Array => {
    const b = the(h, GpuBuffer, 'the buffer')
    return b.mem.deviceBytes().subarray(b.offset, b.offset + b.size)
  }

  // -------------------------------------------------------------------------------------------------
  // Resources

  createBuffer(info: BufferInfo, memory: Handle, offset: number): Handle {
    const m = the(memory, GpuMemory, 'the memory')
    const gpu = m.kind === 'device' ? this.scoped('createBuffer', () => this.device.createBuffer({ size: Math.max(4, info.size), usage: bufferUsage(info.use), label: this.label(info.label) })) : null
    return new GpuBuffer(info.size, m, offset, gpu)
  }

  createImage(info: Required<ImageInfo>, memory: Handle, _offset: number): Handle {
    the(memory, GpuMemory, 'the memory')
    const texture = this.scoped('createTexture', () => this.device.createTexture({
      size: [info.width, info.height, info.layers],
      mipLevelCount: info.levels,
      sampleCount: info.samples,
      dimension: '2d',
      format: gpuFormat(info.format),
      usage: imageUsage(info.use),
      label: this.label(info.label),
    }))
    return new GpuImage(info, texture)
  }

  createView(image: Handle, dims: ImageDims, levels: Range, layers: Range): Handle {
    const i = the(image, GpuImage, 'the image')
    const view = this.scoped('createView', () => i.texture.createView({ dimension: dims, baseMipLevel: levels.base, mipLevelCount: levels.count, baseArrayLayer: layers.base, arrayLayerCount: layers.count, aspect: 'all' }))
    return new GpuView(i, dims, levels, layers, view)
  }

  /** The view's single-level, single-layer 2d view; made inside the caller's scope. */
  private single(v: GpuView): GPUTextureView {
    v.one ??= v.image.texture.createView({ dimension: '2d', baseMipLevel: v.levels.base, mipLevelCount: 1, baseArrayLayer: v.layers.base, arrayLayerCount: 1, aspect: 'all' })
    return v.one
  }

  createSampler(info: Required<Omit<SamplerInfo, 'wrap' | 'label'>> & { readonly wrap: readonly [Wrap, Wrap, Wrap]; readonly label: string }): Handle {
    return new GpuSampler(this.scoped('createSampler', () => this.device.createSampler({
      addressModeU: WRAP_MAP[info.wrap[0]],
      addressModeV: WRAP_MAP[info.wrap[1]],
      addressModeW: WRAP_MAP[info.wrap[2]],
      magFilter: info.mag,
      minFilter: info.min,
      mipmapFilter: info.mip,
      lodMinClamp: info.lodMin,
      lodMaxClamp: info.lodMax,
      maxAnisotropy: 1,
      label: this.label(info.label),
    })))
  }

  createBindingLayout(info: BindingLayoutInfo): Handle {
    const entries = [...info.entries].sort((a, b) => a.binding - b.binding)
    const key = JSON.stringify(entries.map((e) => [e.binding, e.kind, [...e.stages].sort(), e.dynamic === true, e.sample ?? 'float', e.dims ?? '2d', e.unfiltered === true, e.format ?? null, e.filtering !== false]))
    let l = this.layouts.get(key)
    if (l === undefined) {
      const bgl = this.scoped('createBindGroupLayout', () => this.device.createBindGroupLayout({ entries: entries.map(layoutEntry), label: this.label(info.label) }))
      l = { bgl, id: this.layouts.size + 1 }
      this.layouts.set(key, l)
    }
    return new GpuLayout(Object.freeze(entries), l.bgl, l.id)
  }

  createPipelineLayout(sets: readonly Handle[], _constants: { readonly size: number; readonly stages: readonly Stage[] } | null): Handle {
    return new GpuPipelineLayout(Object.freeze(sets.map((s) => the(s, GpuLayout, 'the binding layout'))))
  }

  createBindingSet(layout: Handle): Handle {
    return new GpuSet(the(layout, GpuLayout, 'the binding layout'))
  }

  writeBindingSet(set: Handle, entries: readonly BoundEntry[]): void {
    const s = the(set, GpuSet, 'the binding set')
    const resources: Handle[] = []
    const storage: StorageBinding[] = []
    s.group = this.scoped('createBindGroup', () => this.device.createBindGroup({
      layout: s.layout.bgl,
      entries: entries.map((e): GPUBindGroupEntry => {
        const entry = s.layout.entries.find((x) => x.binding === e.binding)
        const stages = entry === undefined ? 0 : stageBits(entry.stages)
        if ('buffer' in e) {
          const b = the(e.buffer, GpuBuffer, 'the bound buffer')
          if (b.gpu === null) throw new Error('a buffer in host memory was bound')
          resources.push(b)
          if (entry?.kind === 'storage' || entry?.kind === 'storage-read') {
            storage.push(Object.freeze({ resource: b, image: false, stages, writable: entry.kind === 'storage', start: e.offset, end: e.offset + e.size, dynamic: s.layout.dynamicIndex.get(e.binding) ?? -1 }))
          }
          return { binding: e.binding, resource: { buffer: b.gpu, offset: e.offset, size: e.size } }
        }
        if ('view' in e) {
          const v = the(e.view, GpuView, 'the bound view')
          resources.push(v.image)
          if (entry?.kind !== 'storage-image') return { binding: e.binding, resource: v.view }
          // A storage image is written at the first level and layer of its view.
          const unit = v.levels.base * 0x10000 + v.layers.base
          storage.push(Object.freeze({ resource: v.image, image: true, stages, writable: true, start: unit, end: unit + 1, dynamic: -1 }))
          return { binding: e.binding, resource: this.single(v) }
        }
        return { binding: e.binding, resource: the(e.sampler, GpuSampler, 'the bound sampler').sampler }
      }),
    }))
    s.resources = Object.freeze(resources)
    s.storage = Object.freeze(storage)
  }

  // -------------------------------------------------------------------------------------------------
  // Lenses and pipelines

  createLens(module: LensModule): Handle {
    return new GpuLens(module)
  }

  /** A shader module for WGSL text: one per text on the device. */
  private module(code: string): GPUShaderModule {
    let m = this.modules.get(code)
    if (m === undefined) {
      m = this.scoped('createShaderModule', () => this.device.createShaderModule({ code }))
      this.modules.set(code, m)
    }
    return m
  }

  /** The pipeline's own layout: each set its lenses read, EMPTY elsewhere, HIDDEN at 3; one per combination. */
  private pipelineLayout(pl: GpuPipelineLayout, reads: readonly boolean[]): GPUPipelineLayout {
    const groups = [0, 1, 2].map((i) => (reads[i] === true && pl.sets[i] !== undefined ? pl.sets[i] : null))
    const key = groups.map((g) => (g === null ? 0 : g.id)).join(',')
    let l = this.pipelineLayouts.get(key)
    if (l === undefined) {
      l = this.scoped('createPipelineLayout', () => this.device.createPipelineLayout({ bindGroupLayouts: [...groups.map((g) => (g === null ? this.shared.empty : g.bgl)), this.shared.hidden] }))
      this.pipelineLayouts.set(key, l)
    }
    return l
  }

  /** The access of each storage resource of a lens, from its layout entry's kind (never from the lens). */
  private storageOf(m: LensModule, pl: GpuPipelineLayout): WgslOptions['storage'] {
    return m.resources.map((r) => {
      if (r.kind !== 'storage') return null
      const e = pl.sets[r.set]?.entries.find((x) => x.binding === r.binding)
      return e?.kind === 'storage' ? 'read_write' : e?.kind === 'storage-read' ? 'read' : r.writable ? 'read_write' : 'read'
    })
  }

  createRenderPipeline(info: RenderPipelineInfo, layout: Handle, vertex: Handle, fragment: Handle | null): Handle {
    const pl = the(layout, GpuPipelineLayout, 'the pipeline layout')
    const vm = the(vertex, GpuLens, 'the vertex lens').module
    const fm = fragment === null ? null : the(fragment, GpuLens, 'the fragment lens').module
    const facts = renderFacts(info, vm, fm)
    const outputs = info.fragment?.outputs ?? []
    if (!outputs.some((o) => o !== null) && info.depth === undefined) return new GpuRender(facts, null, [])
    const arithmetic = this.options.arithmetic
    const live = liveLocation(vm, fm)
    const vertexRate = facts.buffers.reduce((mask, b) => (b.rate === 'vertex' ? b.attributes.reduce((x, a) => x | (1 << a.slot), mask) : mask), 0)
    const v = toWgsl(vm, { storage: this.storageOf(vm, pl), outputs: [], vertexRate, live, arithmetic })
    const kinds = trimNulls(outputs.map((o) => (o === null ? null : outputKind(o.format))))
    const f = fm !== null
      ? toWgsl(fm, { storage: this.storageOf(fm, pl), outputs: kinds, vertexRate: 0, live, arithmetic })
      : live !== null ? toWgsl(EMPTY_FRAGMENT, { storage: [], outputs: [], vertexRate: 0, live, arithmetic }) : null
    const vmodule = this.module(v.code)
    const fmodule = f === null ? null : this.module(f.code)
    const modules: [GPUShaderModule, string][] = [[vmodule, v.code]]
    if (f !== null && fmodule !== null) modules.push([fmodule, f.code])
    const primitive: GPUPrimitiveState = { topology: facts.strip ? 'triangle-strip' : 'triangle-list', frontFace: info.front ?? 'ccw', cullMode: info.cull ?? 'none' }
    if (info.depth?.unclipped === true) primitive.unclippedDepth = true
    const desc: GPURenderPipelineDescriptor = {
      layout: this.pipelineLayout(pl, facts.reads),
      vertex: {
        module: vmodule,
        entryPoint: v.entry,
        buffers: facts.buffers.map((b) => ({
          // A layout with no attributes reaches nothing; with stride 0 WebGPU asks nothing of its buffer either.
          arrayStride: b.attributes.length === 0 ? 0 : b.stride,
          stepMode: b.rate === 'instance' ? 'instance' : 'vertex',
          attributes: b.attributes.map((a) => ({ shaderLocation: a.slot, offset: a.offset, format: VERTEX_MAP[a.format] })),
        })),
      },
      primitive,
      multisample: { count: info.samples ?? 1, mask: 0xffffffff, alphaToCoverageEnabled: false },
    }
    if (info.depth !== undefined) desc.depthStencil = { format: gpuFormat(info.depth.format), depthWriteEnabled: info.depth.write ?? false, depthCompare: info.depth.compare ?? 'always' }
    if (f !== null && fmodule !== null) desc.fragment = { module: fmodule, entryPoint: f.entry, targets: trimNulls(outputs.map((o) => (o === null ? null : colorTarget(o)))) }
    const label = this.label(info.label)
    if (label !== undefined) desc.label = label
    const r = new GpuRender(facts, desc, Object.freeze(modules))
    const first = facts.strip ? 'uint16' : null
    r.states.set(first ?? 'none', this.compileRender(r, first))
    return r
  }

  createComputePipeline(layout: Handle, lensHandle: Handle): Handle {
    const pl = the(layout, GpuPipelineLayout, 'the pipeline layout')
    const m = the(lensHandle, GpuLens, 'the lens').module
    const facts = computeFacts(m)
    const c = toWgsl(m, { storage: this.storageOf(m, pl), outputs: [], vertexRate: 0, live: null, arithmetic: this.options.arithmetic })
    const module = this.module(c.code)
    const state: VariantState = { gpu: null }
    const made = this.scoped('createComputePipelineAsync', () => this.device.createComputePipelineAsync({ layout: this.pipelineLayout(pl, facts.reads), compute: { module, entryPoint: c.entry } }))
    made.then(
      (p) => {
        state.gpu = p
        this.pump()
      },
      (e: unknown) => this.refused('compute', e, [[module, c.code]]),
    )
    return new GpuCompute(facts, state)
  }

  /** Starts compiling a render pipeline's variant (the strip index format, or none). */
  private compileRender(r: GpuRender, strip: 'uint16' | 'uint32' | null): VariantState {
    const base = r.base
    if (base === null) throw new Error('a render pipeline with no attachment cannot draw')
    const desc = strip === null ? base : { ...base, primitive: { ...base.primitive, stripIndexFormat: strip } }
    const state: VariantState = { gpu: null }
    const made = this.scoped('createRenderPipelineAsync', () => this.device.createRenderPipelineAsync(desc))
    made.then(
      (p) => {
        state.gpu = p
        this.pump()
      },
      (e: unknown) => this.refused('render', e, r.modules),
    )
    return state
  }

  /** A pipeline WebGPU refused: the device is lost with the browser's words and the modules' messages. */
  private refused(kind: string, e: unknown, modules: Modules): void {
    if (this.lostReason !== null || this.closed) return
    const head = `pipeline: WebGPU refused a ${kind} pipeline (${refusalReason(e)}): ${words(e)}`
    let infos: Promise<GPUCompilationInfo>[] = []
    try {
      infos = this.scoped('getCompilationInfo', () => modules.map(([m]) => m.getCompilationInfo()))
    } catch {
      // No messages to add.
    }
    Promise.all(infos)
      .then((list) => list.flatMap((info, k) => compilationLines(info, modules[k][1])), (): string[] => [])
      .then((lines) => this.lose(lines.length > 0 ? `${head} [${lines.join(' | ')}]` : head))
  }

  /** A variant's state; the uint32 variant of a strip pipeline is started the first time a submit names it. */
  private stateOf(v: PipelineVariant): VariantState {
    if (v.compute) return the(v.pipeline, GpuCompute, 'the compute pipeline').state
    const r = the(v.pipeline, GpuRender, 'the render pipeline')
    const key = v.strip ?? 'none'
    let s = r.states.get(key)
    if (s === undefined) {
      s = this.compileRender(r, v.strip)
      r.states.set(key, s)
    }
    return s
  }

  private ready(work: SubmitPlan): boolean {
    let all = true
    for (const v of work.variants) if (this.stateOf(v).gpu === null) all = false
    return all
  }

  // -------------------------------------------------------------------------------------------------
  // Submission

  /** A list's plan, made once per recorded list. */
  private planOf(commands: readonly Command[]): Cached {
    let c = this.plans.get(commands)
    if (c === undefined) {
      const plan = planList(commands, this.env)
      c = { plan, refusal: aliased(plan, (h) => the(h, GpuSet, 'the binding set').storage) }
      this.plans.set(commands, c)
    }
    return c
  }

  submit(lists: readonly (readonly Command[])[], done: () => void, dropped: () => void): void {
    const where = `${WHERE}: submit`
    if (this.lostReason !== null) fail('device', `${where}: the device is lost (${this.lostReason})`)
    const taken: Taken = { done, dropped }
    try {
      const plans: ListPlan[] = []
      for (const commands of lists) {
        const c = this.planOf(commands)
        if (c.refusal !== null) fail('device', `${where}: a list holds ${c.refusal}`)
        plans.push(c.plan)
      }
      const work = planSubmit(plans)
      if (this.held.length > 0 || !this.ready(work)) {
        this.hold(work, taken)
        // Holding may find the oldest hold past its limit (its timer late) and lose the device, dropping this submit
        // with the rest: it is refused, as the contract asks of a submit the device is lost inside.
        if (this.lostReason !== null) fail('device', `${where}: the device is lost (${this.lostReason})`)
        return
      }
      this.run(work, taken, null)
    } catch (e) {
      if (isFault(e)) throw e
      fail('device', `${where}: ${words(e)}`)
    }
  }

  /** Holds a submit until its pipelines are ready (see the head of the file). */
  private hold(work: SubmitPlan, taken: Taken): void {
    takeBytes(work, this.bytesOf)
    const writes = hoistedWrites(work, this.bytesOf, true)
    const holds: (GpuBuffer | GpuImage)[] = []
    // The sets as they are now, which the plan's aliasing refusal and holds were worked out from: a write to one
    // before the work runs (allowed with checks off) must not reach it.
    const groups = new Map<GpuSet, GPUBindGroup>()
    for (const l of work.lists) {
      for (const h of l.plan.handles) {
        if ((h instanceof GpuBuffer && h.gpu !== null) || h instanceof GpuImage) {
          h.holds++
          holds.push(h)
        } else if (h instanceof GpuSet && h.group !== null) groups.set(h, h.group)
      }
    }
    const item: Held = { work, taken, writes, groups, since: this.options.clock.now(), holds, released: false }
    this.open.add(taken)
    this.held.push(item)
    this.expireLater(item, this.limit)
    this.pump()
  }

  private expireLater(item: Held, ms: number): void {
    this.options.clock.wake(ms, () => {
      if (this.lostReason !== null || !this.held.includes(item)) return
      const left = item.since + this.limit - this.options.clock.now()
      if (left > 0) this.expireLater(item, left)
      else this.pump()
    })
  }

  /** Runs held submits in order as their pipelines become ready; loses the device past the hold limit. */
  private pump(): void {
    while (this.lostReason === null && this.held.length > 0) {
      const h = this.held[0]
      let ready: boolean
      try {
        ready = this.ready(h.work)
      } catch (e) {
        this.lose(`hold: ${words(e)}`)
        return
      }
      if (!ready) {
        if (this.options.clock.now() - h.since >= this.limit) this.lose(`hold: a pipeline did not finish compiling in ${this.limit / 1000} s`)
        return
      }
      this.held.shift()
      try {
        this.run(h.work, h.taken, h)
      } catch (e) {
        this.lose(`hold: held work stopped before it reached the queue (${words(e)})`)
        return
      }
    }
  }

  /** Releases a held submit's holds; a destroy that waited on them runs now. */
  private release(h: Held): void {
    if (h.released) return
    h.released = true
    const doomed: (GPUBuffer | GPUTexture)[] = []
    for (const x of h.holds) {
      x.holds--
      if (x.holds === 0 && x.doomed) doomed.push(x instanceof GpuBuffer ? (x.gpu as GPUBuffer) : x.texture)
    }
    if (doomed.length > 0) this.scoped('destroy', () => doomed.forEach((o) => o.destroy()))
  }

  private write(w: HostWrite): void {
    if (w.w === 'buffer') {
      this.queue.writeBuffer(this.encodeEnv.buffer(w.dst), w.offset, w.bytes as Uint8Array<ArrayBuffer>)
      return
    }
    this.queue.writeTexture(
      { texture: this.encodeEnv.texture(w.dst), mipLevel: w.level, origin: [w.x, w.y, w.layer] },
      w.bytes as Uint8Array<ArrayBuffer>,
      { offset: 0, bytesPerRow: w.bytesPerRow, rowsPerImage: w.height },
      [w.width, w.height, 1],
    )
  }

  private slotPage(i: number): SlotPage {
    while (this.slotPool.length <= i) this.slotPool.push({ object: this.device.createBuffer({ size: ARENA.page, usage: SLOT_PAGE_USAGE, label: this.label('nightglass slots') }), groups: [], last: 0 })
    const p = this.slotPool[i]
    p.last = this.submits
    return p
  }

  private slotGroup(p: SlotPage, slot: number): GPUBindGroup {
    let g = p.groups[slot]
    if (g === undefined) {
      g = this.device.createBindGroup({ layout: this.shared.hidden, entries: [{ binding: 0, resource: { buffer: p.object, offset: slot * ARENA.slot, size: ARENA.hidden } }] })
      p.groups[slot] = g
    }
    return g
  }

  /** A kernel dispatch's set 0 (see the head of the file); made inside the submit's scope. */
  private checkSet(d: CheckDispatch, records: GPUBuffer, slots: GPUBuffer): GPUBindGroup {
    const app = this.encodeEnv.buffer(d.buffer)
    const byWindow = cached(cached(cached(this.checkSets, app, () => new WeakMap()), records, () => new WeakMap()), slots, () => new Map<number, GPUBindGroup>())
    let g = byWindow.get(d.window)
    if (g === undefined) {
      g = this.device.createBindGroup({
        layout: this.kernels.layout,
        entries: [
          { binding: 0, resource: { buffer: app, offset: d.window, size: d.size } },
          { binding: 1, resource: { buffer: records, offset: 0, size: records.size } },
          { binding: 2, resource: { buffer: slots, offset: 0, size: slots.size } },
        ],
      })
      byWindow.set(d.window, g)
    }
    return g
  }

  /** A kernel dispatch's block as group 3: 208 bytes of a work page; made inside the submit's scope. */
  private checkBlock(page: GPUBuffer, offset: number): GPUBindGroup {
    const byOffset = cached(this.checkBlocks, page, () => new Map<number, GPUBindGroup>())
    let g = byOffset.get(offset)
    if (g === undefined) {
      g = this.device.createBindGroup({ layout: this.shared.hidden, entries: [{ binding: 0, resource: { buffer: page, offset, size: ARENA.hidden } }] })
      byOffset.set(offset, g)
    }
    return g
  }

  private workPage(size: number, k: number): GPUBuffer {
    let list = this.workPool.get(size)
    if (list === undefined) {
      list = []
      this.workPool.set(size, list)
    }
    let p = list[k]
    if (p === undefined) {
      p = { object: this.device.createBuffer({ size, usage: WORK_PAGE_USAGE, label: this.label('nightglass work') }), last: 0 }
      list.push(p)
    }
    p.last = this.submits
    return p.object
  }

  private takeStaging(size: number): GPUBuffer {
    const p = this.stagingFree.get(size)?.pop()
    return p !== undefined ? p.object : this.device.createBuffer({ size, usage: STAGING_USAGE, label: this.label('nightglass staging') })
  }

  private giveStaging(b: GPUBuffer): void {
    let list = this.stagingFree.get(b.size)
    if (list === undefined) {
      list = []
      this.stagingFree.set(b.size, list)
    }
    list.push({ object: b, last: this.submits })
  }

  /** Destroys pooled arena objects no submit has used for IDLE_SUBMITS submits. */
  private trim(): void {
    const old = this.submits - IDLE_SUBMITS
    const gone: { destroy(): void }[] = []
    while (this.slotPool.length > 0 && this.slotPool[this.slotPool.length - 1].last < old) gone.push((this.slotPool.pop() as SlotPage).object)
    for (const list of this.workPool.values()) while (list.length > 0 && list[list.length - 1].last < old) gone.push((list.pop() as Pooled<GPUBuffer>).object)
    for (const [size, list] of this.stagingFree) {
      const keep = list.filter((p) => p.last >= old)
      for (const p of list) if (p.last < old) gone.push(p.object)
      this.stagingFree.set(size, keep)
    }
    for (const [key, s] of this.scratchPool) {
      if (s.last < old) {
        gone.push(s.object)
        this.scratchPool.delete(key)
      }
    }
    if (gone.length > 0) this.scoped('destroy', () => gone.forEach((o) => o.destroy()))
  }

  /** Runs one submit's work (see the head of the file): refuses cleanly before the queue is reached, else loses. */
  private run(work: SubmitPlan, taken: Taken, h: Held | null): void {
    let writes: readonly HostWrite[]
    if (h !== null) writes = h.writes
    else {
      takeBytes(work, this.bytesOf)
      writes = hoistedWrites(work, this.bytesOf, false)
    }
    const d = this.device
    const q = this.queue
    this.submits++
    openScope(d)
    let reached = false
    let submitted = false
    let staging: GPUBuffer[] = []
    let finished: Promise<unknown>
    try {
      // A slot page with nothing past the zero slot (no block of a draw or dispatch, no checked numbers) is not needed.
      const slots = work.slotPages.map((p, i) => (p.bytes.length > p.from ? this.slotPage(i) : null))
      const sizes = new Map<number, number>()
      const pages = work.workPages.map((p) => {
        const k = sizes.get(p.size) ?? 0
        sizes.set(p.size, k + 1)
        return this.workPage(p.size, k)
      })
      staging = work.staging.map((size) => this.takeStaging(size))
      for (const b of staging) this.stagingOut.add(b)
      const slotPage = (i: number): SlotPage => {
        const page = slots[i]
        if (page === null || page === undefined) throw new Error('a slot page that was not made reached the encoder')
        return page
      }
      const encoder = d.createCommandEncoder()
      this.heldGroups = h?.groups ?? null
      try {
        encodeSubmit({
          plan: work,
          workPages: pages,
          staging,
          slotPage: (i) => slotPage(i).object,
          hidden: (list, block) => {
            const s = work.lists[list].slots[block]
            return this.slotGroup(slotPage(s.page), s.slot)
          },
          zero: this.shared.zeroGroup,
          checkSet: (c) => this.checkSet(c, pages[c.records.page], slotPage(c.slotPage).object),
          checkBlock: (c) => this.checkBlock(pages[c.hidden.page], c.hidden.offset),
        }, encoder, this.encodeEnv)
      } finally {
        this.heldGroups = null
      }
      const commands = encoder.finish()
      for (const w of writes) {
        this.write(w)
        reached = true
      }
      work.slotPages.forEach((p, i) => {
        const page = slots[i]
        if (page === null) return
        q.writeBuffer(page.object, p.from, p.bytes as Uint8Array<ArrayBuffer>, p.from, p.bytes.length - p.from)
        reached = true
      })
      work.workPages.forEach((p, i) => {
        if (p.bytes.length === 0) return
        q.writeBuffer(pages[i], 0, p.bytes as Uint8Array<ArrayBuffer>)
        reached = true
      })
      q.submit([commands])
      reached = true
      submitted = true
      finished = staging.length > 0 ? Promise.all(staging.map((b) => b.mapAsync(MAP_READ))) : q.onSubmittedWorkDone()
    } catch (e) {
      this.watch('submit', closeScope(d))
      if (!submitted) {
        for (const b of staging) {
          this.stagingOut.delete(b)
          this.giveStaging(b)
        }
      }
      if (h !== null) this.release(h)
      if (reached) {
        this.lose(`submit: the work stopped part way (${words(e)})`)
        fail('device', `${WHERE}: submit: the work stopped part way, and the device is lost (${words(e)})`)
      }
      throw e
    }
    const result = closeScope(d)
    finished.catch(quiet)
    this.open.add(taken)
    if (h !== null) this.release(h)
    this.trim()
    const waited = staging.length > 0 ? 'mapAsync' : 'onSubmittedWorkDone'
    this.tail = this.tail
      .then(() => result)
      .then((err) => {
        if (err !== null) throw new Loss(lossWords('submit', err))
      })
      .then(() => finished.catch((e: unknown) => {
        throw new Loss(`${waited}: rejected (${words(e)})`)
      }))
      .then(() => this.complete(work, staging, taken))
      .catch((e: unknown) => this.lose(e instanceof Loss ? e.message : `submit: ${words(e)}`))
  }

  /** A submit's work is done: readback bytes land in command order, staging goes back to the pool, then `done`. */
  private complete(work: SubmitPlan, staging: readonly GPUBuffer[], taken: Taken): void {
    // Lost or closed meanwhile: the submit was dropped and its staging destroyed, and no done is called.
    if (!this.open.delete(taken)) return
    if (work.merges.length > 0) applyMerges(work, staging.map((b, i) => new Uint8Array(b.getMappedRange(0, work.staging[i]))), this.bytesOf)
    if (staging.length > 0) this.scoped('unmap', () => staging.forEach((b) => b.unmap()))
    for (const b of staging) {
      this.stagingOut.delete(b)
      this.giveStaging(b)
    }
    try {
      taken.done()
    } catch (e) {
      // A fence callback's error is the page's, not the device's: it is raised where nothing catches it.
      queueMicrotask(() => {
        throw e
      })
    }
  }

  destroy(handle: Handle): void {
    if (handle instanceof GpuMemory) {
      this.heapUsed[handle.heap] -= handle.size
      handle.drop()
    } else if (handle instanceof GpuBuffer) {
      if (handle.gpu !== null) this.retire(handle, handle.gpu)
    } else if (handle instanceof GpuImage) {
      this.retire(handle, handle.texture)
    }
    // Views, samplers, layouts, sets, lenses and pipelines hold no memory of their own; WebGPU frees them with their last reference.
  }

  private retire(h: GpuBuffer | GpuImage, o: GPUBuffer | GPUTexture): void {
    if (h.holds > 0) h.doomed = true
    else this.scoped('destroy', () => o.destroy())
  }

  /**
   * The core destroyed the device (every handle is destroyed already): the pooled arena objects, staging and scratch
   * are destroyed, held work (checks off lets a device go under it) is released and every submit not done is
   * dropped, and no later loss or completion is heard. The shared objects stay: other devices use them.
   */
  close(): void {
    if (this.closed) return
    this.closed = true
    for (const h of this.held.splice(0)) this.release(h)
    const gone: { destroy(): void }[] = [
      ...this.slotPool.splice(0).map((p) => p.object),
      ...[...this.workPool.values()].flat().map((p) => p.object),
      ...[...this.stagingFree.values()].flat().map((p) => p.object),
      ...this.stagingOut,
      ...[...this.scratchPool.values()].map((p) => p.object),
    ]
    this.workPool.clear()
    this.stagingFree.clear()
    this.stagingOut.clear()
    this.scratchPool.clear()
    if (gone.length > 0) this.scoped('close', () => gone.forEach((o) => o.destroy()))
    this.dropAll()
  }
}

/** The value a map holds for a key, made and kept the first time it is asked for. */
function cached<K, V>(map: { get(k: K): V | undefined; set(k: K, v: V): unknown }, key: K, make: () => V): V {
  let v = map.get(key)
  if (v === undefined) {
    v = make()
    map.set(key, v)
  }
  return v
}

/** A scope's error as the reason the device is lost. */
function lossWords(what: string, err: ScopeError): string {
  if (err.type === 'out-of-memory') return `memory: ${what}: ${err.message}`
  if (err.type === 'internal') return `internal: ${what}: ${err.message}`
  return `validation: ${what}: ${err.message} (WebGPU refused what the core accepted, a bug of the GPU back end)`
}
