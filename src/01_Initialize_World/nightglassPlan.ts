// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the pure half of the GPU back end's command translation. planList() turns the
 * commands of one recorded Nightglass list into a plan of work items for WebGPU, once, with no GPU object made:
 * render passes with their binding state applied lazily (a pipeline, group, vertex or index buffer set only right
 * before a draw that reads it, and only when it changed), compute passes that gather consecutive dispatches, the
 * 208-byte hidden block of each draw and dispatch (the inline constants and the vertex limits of an indexed draw),
 * check records for indirect draws and dispatches, copies with the forms WebGPU refuses rewritten (same buffer, same
 * image subresource, part of a depth image's level), reads of upload memory, and writes into readback memory as
 * merges in command order.
 * planSubmit() then lays one submit's plans out: hidden blocks and checked arguments into slot pages, records,
 * kernel blocks and staged bytes into work pages, readbacks into staging buffers, and each upload hoisted to a queue
 * write or staged. The GPU back end (nightglassGpu.ts, nightglassEncode.ts) resolves the handles to GPU objects and
 * replays the ops. Everything here is plain data and loads in Node: WebGPU's usage bits are numbers here, and no
 * browser global is read.
 * What breaks if it is removed? The GPU back end would have to decide, while encoding, everything WebGPU is stricter
 * about than the core (a group or buffer set in a pass but never drawn with, a same-buffer copy, a zero-count draw,
 * an indirect draw the reference renderer skips), and a list submitted again would be planned again on every frame.
 *
 * THE LIST PLAN (planList; pinned by nightglassPlan.test.ts):
 * - Binding state starts empty in every list and is cleared at each pass's start and end, as the core and the
 *   reference renderer clear it. The inline constants are one 128-byte block that starts zero and that `constants`
 *   commands write into; it is cleared with the rest.
 * - Before each draw or dispatch, and only then, the plan sets what that command reads and what differs from what the
 *   open WebGPU pass already has: the pipeline (a strip pipeline as its uint16 or uint32 variant, by the draw's index
 *   type), groups 0 to 2 (the app's set with its dynamic offsets where the pipeline reads that set, the empty group
 *   elsewhere), group 3 (the hidden block), the vertex buffers of the pipeline's slots, and the index buffer before an
 *   indexed draw. Viewport, scissor and blend constant are set where their commands stand, a repeat of the value in
 *   force dropped. A dispatch-indirect's check kernel replaces the pipeline and every group, so the dispatch after it
 *   sets them all again.
 * - A direct draw with no vertices, indices or instances is dropped. A dispatch with a zero count is kept.
 * - The hidden block of a draw or dispatch is the constants as they stand, then for an indexed draw the vertex limits
 *   of each vertex-rate input slot the vertex lens reads (A = buffer size - bind offset; `none` when A < offset +
 *   bytes, `lim` 0xFFFFFFFF for stride 0, else floor((A - offset - bytes) / stride); `checked`; the base vertex). A
 *   block equal to the one bound reuses its slot; an all-zero block binds the zero slot (block -1). An indexed indirect
 *   draw owns a block of its own, which no draw shares, since its kernel writes the base into it.
 * - Consecutive dispatches share one compute pass; a pass, a copy, an upload, a readback copy, a zero and (with
 *   labels) a debug group end it. Barriers emit nothing. Debug groups are planned only with `labels`.
 * - Each indirect command gets a record (nightglassKernels.ts) with the window it reads: per pass, a draw joins a batch
 *   of its buffer when its numbers lie within 128 MiB of the batch's 256-aligned start; a dispatch is a batch of one.
 * - Uploads (a copy from upload memory, an update into device memory) and merges (any write into readback memory)
 *   keep their order; `firstTouch` holds, for every resource the GPU reads or writes, the first op that does.
 * - WebGPU copies a depth image only a whole level and layer at a time (a copy's "validating texture copy range"),
 *   and the core copies any rectangle of one into a buffer. A readback of a depth image stages each level and layer
 *   its regions read whole, and its merge picks the regions' rows out. A partial depth copy into device memory goes
 *   through scratch: the level whole into a work page, then each tile of at most 1024 on a side through a colour
 *   scratch image of the depth texel's bytes (rg8 for depth16, rgba8 for depth32f) into the buffer.
 *
 * THE SUBMIT PLAN (planSubmit):
 * - An upload is hoisted to a queue write when no earlier list of the submit and no earlier op of its list touches
 *   its destination; otherwise each region is staged at a 256-aligned offset of a work page (image rows repacked at a
 *   stride of roundUp(256, row), or tight for one row) and copied on the GPU where the command stands.
 * - Slot pages hold 256 slots of 256 bytes. Slot 0 of page 0 is never written (the zero slot); the rest of each page
 *   is handed out in order: one slot per hidden block, and slots of eight 32-byte checked-argument records. An indexed
 *   indirect draw's own slot and its arguments share a page, since its kernel writes both through one binding.
 * - Work pages are 64 KiB; a region over 64 KiB gets a page of its own of the next power of two. They hold each check
 *   dispatch's records and its 256-byte kernel block, the staged regions, and one scratch region, as large as the
 *   largest chunk of a same-buffer copy and the largest level of a partial depth copy.
 * - A check batch becomes one kernel dispatch per slot page its records' arguments fall in.
 * - Readbacks get staging regions at 256-aligned offsets, in buffers of a power of two of at least 64 KiB (one per
 *   buffer region, one per copy of an image), and the merges run in command order across the lists, copying each
 *   region's row bytes only.
 */
import { FORMATS, LENS_LIMITS, WGSL_HIDDEN, decodeTexel, encodeTexel } from '../07_Execute_Actions/terminal/nightglass/index.ts'
import type {
  BufferCopy, BufferUse, Command, Format, Handle, ImageUse, LensModule, Limits, MemoryKindName, Range, RenderPipelineInfo, VertexBufferLayout,
  VertexFormat,
} from '../07_Execute_Actions/terminal/nightglass/index.ts'
import { ARGUMENT_WORDS, FLAG, KERNEL_GROUP, RECORD, RECORD_BYTES, RECORD_WORDS } from './nightglassKernels.ts'

// ---------------------------------------------------------------------------------------------------
// WebGPU's numbers, spelled out so this file loads where no browser global exists

/** GPUBufferUsage. */
export const BUF_MAP_READ = 0x0001
export const BUF_MAP_WRITE = 0x0002
export const BUF_COPY_SRC = 0x0004
export const BUF_COPY_DST = 0x0008
export const BUF_INDEX = 0x0010
export const BUF_VERTEX = 0x0020
export const BUF_UNIFORM = 0x0040
export const BUF_STORAGE = 0x0080
export const BUF_INDIRECT = 0x0100
/** GPUTextureUsage. */
export const TEX_COPY_SRC = 0x01
export const TEX_COPY_DST = 0x02
export const TEX_TEXTURE_BINDING = 0x04
export const TEX_STORAGE_BINDING = 0x08
export const TEX_RENDER_ATTACHMENT = 0x10
/** GPUShaderStage. */
export const SHADER_VERTEX = 0x1
export const SHADER_FRAGMENT = 0x2
export const SHADER_COMPUTE = 0x4
/** GPUMapMode.READ. */
export const MAP_READ = 0x1

const BUFFER_USAGE: { readonly [K in BufferUse]: number } = Object.freeze({
  vertex: BUF_VERTEX,
  index: BUF_INDEX,
  uniform: BUF_UNIFORM,
  storage: BUF_STORAGE,
  // The check kernels read the app's indirect buffer as storage; WebGPU draws only from the checked copy.
  indirect: BUF_STORAGE,
  'copy-src': BUF_COPY_SRC,
  'copy-dst': BUF_COPY_DST,
})
const IMAGE_USAGE: { readonly [K in ImageUse]: number } = Object.freeze({
  sampled: TEX_TEXTURE_BINDING,
  storage: TEX_STORAGE_BINDING,
  color: TEX_RENDER_ATTACHMENT,
  depth: TEX_RENDER_ATTACHMENT,
  'copy-src': TEX_COPY_SRC,
  'copy-dst': TEX_COPY_DST,
})

/** The WebGPU usage of a device buffer: the minimum each core use needs, nothing added for the back end. */
export function bufferUsage(use: readonly BufferUse[]): number {
  return use.reduce((u, x) => u | BUFFER_USAGE[x], 0)
}

/** The WebGPU usage of an image. */
export function imageUsage(use: readonly ImageUse[]): number {
  return use.reduce((u, x) => u | IMAGE_USAGE[x], 0)
}

/** Slot pages: hidden blocks bound as uniforms, checked arguments written by the kernels and drawn from. */
export const SLOT_PAGE_USAGE = BUF_UNIFORM | BUF_STORAGE | BUF_INDIRECT | BUF_COPY_DST
/** Work pages: staged uploads, kernel blocks and records, the scratch of same-buffer and partial depth copies. */
export const WORK_PAGE_USAGE = BUF_UNIFORM | BUF_STORAGE | BUF_COPY_SRC | BUF_COPY_DST
/** Readback staging buffers. */
export const STAGING_USAGE = BUF_MAP_READ | BUF_COPY_DST
/** Scratch images of same-subresource image copies and of partial depth copies. */
export const SCRATCH_IMAGE_USAGE = TEX_COPY_SRC | TEX_COPY_DST
/**
 * The colour format a partial depth copy's tiles pass through, by the depth texel's bytes (depth16: 2, depth32f: 4):
 * a copy moves bytes unchanged, and WebGPU lets a colour image be copied in part and written by a copy.
 */
export const HOP_FORMAT: { readonly [bytes: number]: Format } = Object.freeze({ 2: 'rg8', 4: 'rgba8' })

/** Every Nightglass format and the WebGPU format it is, one to one. */
export const FORMAT_MAP: { readonly [K in Format]: string } = Object.freeze({
  r8: 'r8unorm', rg8: 'rg8unorm', rgba8: 'rgba8unorm', 'rgba8-srgb': 'rgba8unorm-srgb', bgra8: 'bgra8unorm', 'bgra8-srgb': 'bgra8unorm-srgb',
  r16f: 'r16float', rg16f: 'rg16float', rgba16f: 'rgba16float', r32f: 'r32float', rg32f: 'rg32float', rgba32f: 'rgba32float', r32u: 'r32uint',
  r32i: 'r32sint', depth16: 'depth16unorm', depth32f: 'depth32float',
})

// ---------------------------------------------------------------------------------------------------
// Sizes

/** The arena's sizes and the bounds of the rewritten copies. */
export const ARENA = Object.freeze({
  /** One hidden slot, and its 208 bytes. */
  slot: WGSL_HIDDEN.slot,
  hidden: WGSL_HIDDEN.size,
  /** A slot page, and the slots in it. */
  page: 65536,
  slots: 256,
  /** Checked-argument records in one slot. */
  argsPerSlot: WGSL_HIDDEN.slot / RECORD_BYTES,
  /** Every region of a page or a staging buffer starts on this. */
  align: 256,
  /** A work page, and the largest power of two a region gets a page of. */
  work: 65536,
  bigWork: 4 * 2 ** 20,
  /** The smallest staging buffer. */
  staging: 65536,
  /** A same-buffer copy goes through scratch in chunks of at most this. */
  chunk: 4 * 2 ** 20,
  /** A same-subresource image copy goes through scratch in tiles of at most this along each axis. */
  tile: 1024,
  /** The most of an app's indirect buffer one check binding covers. */
  window: 128 * 2 ** 20,
})

const CONSTANT_BYTES = LENS_LIMITS.constants

const roundUp = (align: number, n: number): number => Math.ceil(n / align) * align
const pow2 = (n: number): number => 2 ** Math.ceil(Math.log2(Math.max(1, n)))
/** The size of a level along one axis, as the core has it. */
const levelSize = (size: number, level: number): number => Math.max(1, Math.floor(size / 2 ** level))

// ---------------------------------------------------------------------------------------------------
// What the planner reads of the back end's handles

/** A buffer: its size and the kind of memory it is bound to. */
export interface BufferFacts {
  readonly size: number
  readonly memory: MemoryKindName
}
/** An image. */
export interface ImageFacts {
  readonly format: Format
  readonly width: number
  readonly height: number
  readonly layers: number
  readonly levels: number
  readonly samples: 1 | 4
}
/** A view: its image (a handle) and its ranges. */
export interface ViewFacts {
  readonly image: Handle
  readonly levels: Range
  readonly layers: Range
}
/** A binding set: how many dynamic offsets it takes, and the buffers and images (not views) it holds. */
export interface SetFacts {
  readonly dynamic: number
  readonly resources: readonly Handle[]
}
/** A render pipeline: the set indices its lenses read, its vertex buffer layouts, the vertex lens's input slots, its topology. */
export interface RenderFacts {
  readonly reads: readonly boolean[]
  readonly buffers: readonly Required<VertexBufferLayout>[]
  readonly inputs: readonly number[]
  readonly strip: boolean
}
/** A compute pipeline: the set indices its lens reads. */
export interface ComputeFacts {
  readonly reads: readonly boolean[]
}

/**
 * Where the planner reads facts of handles, all of them fixed once the handle is made (a set's resources change only
 * with a write, which leaves every list recorded with it stale), and what it plans for.
 */
export interface PlanEnv {
  /** The opened device's limits. */
  readonly limits: Limits
  /** Debug groups are planned (the back end's `labels` option). */
  readonly labels: boolean
  buffer(h: Handle): BufferFacts
  image(h: Handle): ImageFacts
  view(h: Handle): ViewFacts
  set(h: Handle): SetFacts
  render(h: Handle): RenderFacts
  compute(h: Handle): ComputeFacts
}

/** The set indices (0 to 2) the lenses declare a resource in. */
function readsOf(modules: readonly (LensModule | null)[]): readonly boolean[] {
  const reads = [false, false, false]
  for (const m of modules) if (m !== null) for (const r of m.resources) if (r.kind !== 'constants') reads[r.set] = true
  return Object.freeze(reads)
}

/** A render pipeline's facts, from what createRenderPipeline is handed. */
export function renderFacts(info: RenderPipelineInfo, vertex: LensModule, fragment: LensModule | null): RenderFacts {
  return Object.freeze({
    reads: readsOf([vertex, fragment]),
    buffers: Object.freeze((info.vertex.buffers ?? []).map((b) => Object.freeze({ stride: b.stride, rate: b.rate ?? 'vertex', attributes: b.attributes }))),
    inputs: Object.freeze(vertex.inputs.map((p) => p.slot)),
    strip: info.topology === 'triangle-strip',
  })
}

/** A compute pipeline's facts, from its lens. */
export function computeFacts(lens: LensModule): ComputeFacts {
  return Object.freeze({ reads: readsOf([lens]) })
}

/** Bytes one attribute of each vertex format takes. */
export const VERTEX_BYTES: { readonly [K in VertexFormat]: number } = Object.freeze({
  f32: 4, f32x2: 8, f32x3: 12, f32x4: 16, u32: 4, u32x2: 8, u32x3: 12, u32x4: 16, i32: 4, i32x2: 8, i32x3: 12, i32x4: 16, unorm8x4: 4,
})

// ---------------------------------------------------------------------------------------------------
// The list plan

/** A pipeline as WebGPU sees it: a strip pipeline has one variant per strip index format. */
export interface PipelineVariant {
  readonly pipeline: Handle
  readonly compute: boolean
  readonly strip: 'uint16' | 'uint32' | null
}

/** A hidden block: its 208 bytes, and whether one draw owns it (an indexed indirect draw, whose kernel writes its base). */
export interface HiddenBlock {
  readonly bytes: Uint8Array
  readonly owned: boolean
}

/** One indirect command's record, as far as the list decides it (out and baseWord are the submit's). */
export interface CheckRecord {
  readonly kind: 'draw' | 'indexed' | 'dispatch'
  /** The app's indirect buffer and where the numbers are in it. */
  readonly buffer: Handle
  readonly offset: number
  /** The record's eight words with out and baseWord 0. */
  readonly words: readonly number[]
  /** The batch it is checked in. */
  readonly batch: number
  /** An indexed draw's own hidden block, else -1. */
  readonly block: number
}

/** One dispatch's worth of records of one kernel, reading one window of one app buffer. */
export interface CheckBatch {
  readonly kernel: 'draws' | 'dispatches'
  readonly buffer: Handle
  /** The window: a 256-aligned start and at most 128 MiB. */
  readonly window: number
  readonly size: number
  readonly records: readonly number[]
}

/** A colour attachment as WebGPU takes it. */
export interface ColorDesc {
  readonly view: Handle
  readonly resolve: Handle | null
  readonly loadOp: 'load' | 'clear'
  readonly storeOp: 'store' | 'discard'
  /** Pre-quantised: the clear value encodes to the reference's bytes and back. */
  readonly clearValue: readonly [number, number, number, number]
}
/** A depth attachment as WebGPU takes it: with ops, or read-only without them. */
export type DepthDesc =
  | { readonly view: Handle; readonly readOnly: false; readonly loadOp: 'load' | 'clear'; readonly storeOp: 'store' | 'discard'; readonly clearValue: number }
  | { readonly view: Handle; readonly readOnly: true }
export interface PassDesc {
  /** By slot, trailing empty slots trimmed. */
  readonly colors: readonly (ColorDesc | null)[]
  readonly depth: DepthDesc | null
  readonly width: number
  readonly height: number
}

/** A group's binding at index 0 to 2: the app's set with its dynamic offsets, or null for the empty group. */
export interface GroupBinding {
  readonly set: Handle | null
  readonly offsets: readonly number[]
}

export type RenderOp =
  | { readonly r: 'pipeline'; readonly variant: PipelineVariant }
  | { readonly r: 'group'; readonly index: number; readonly group: GroupBinding }
  /** Group 3: a hidden block of the plan, or -1 for the zero slot. */
  | { readonly r: 'hidden'; readonly block: number }
  | { readonly r: 'vertex'; readonly slot: number; readonly buffer: Handle; readonly offset: number }
  | { readonly r: 'index'; readonly buffer: Handle; readonly format: 'uint16' | 'uint32'; readonly offset: number }
  | { readonly r: 'viewport'; readonly x: number; readonly y: number; readonly width: number; readonly height: number; readonly near: number; readonly far: number }
  | { readonly r: 'scissor'; readonly x: number; readonly y: number; readonly width: number; readonly height: number }
  | { readonly r: 'blend'; readonly rgba: readonly [number, number, number, number] }
  | { readonly r: 'draw'; readonly vertices: number; readonly instances: number; readonly firstVertex: number; readonly firstInstance: number }
  | { readonly r: 'draw-indexed'; readonly indices: number; readonly instances: number; readonly firstIndex: number; readonly baseVertex: number; readonly firstInstance: number }
  /** Draws from the record's checked numbers in a slot page. */
  | { readonly r: 'draw-indirect'; readonly record: number; readonly indexed: boolean }
  | { readonly r: 'push'; readonly label: string }
  | { readonly r: 'pop' }

export type ComputeOp =
  | { readonly c: 'pipeline'; readonly variant: PipelineVariant }
  | { readonly c: 'group'; readonly index: number; readonly group: GroupBinding }
  | { readonly c: 'hidden'; readonly block: number }
  | { readonly c: 'dispatch'; readonly x: number; readonly y: number; readonly z: number }
  /** The dispatch kernel for a batch of one record; it sets its own pipeline and groups. */
  | { readonly c: 'check'; readonly batch: number }
  | { readonly c: 'dispatch-indirect'; readonly record: number }

/** One region of a copy between a buffer and an image, as WebGPU takes it. */
export interface TexelCopy {
  /** In the buffer. */
  readonly offset: number
  /** Omitted (undefined) for one row, which WebGPU lets be any length. */
  readonly bytesPerRow: number | undefined
  readonly level: number
  readonly layer: number
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

/** A rectangle of one level and layer of an image. */
export interface ImageRect {
  readonly level: number
  readonly layer: number
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

/**
 * One level of one layer of a depth image, which a partial depth copy reads whole into scratch, rows at `stride`
 * (roundUp(256, row), or the tight row for one row; `size` bytes in all), and the tiles it copies out of it: each a
 * rectangle of at most ARENA.tile on a side of that level and layer, with where it lands in the destination buffer.
 */
export interface DepthLevel {
  readonly level: number
  readonly layer: number
  readonly width: number
  readonly height: number
  readonly stride: number
  readonly size: number
  readonly tiles: readonly TexelCopy[]
}

/** One region of a copy between images: the source rectangle and the destination corner. */
export interface ImageMove {
  readonly from: { readonly level: number; readonly layer: number; readonly x: number; readonly y: number; readonly width: number; readonly height: number }
  readonly to: { readonly level: number; readonly layer: number; readonly x: number; readonly y: number }
}

export type Op =
  | { readonly o: 'render'; readonly pass: PassDesc; readonly checks: readonly number[]; readonly body: readonly RenderOp[] }
  | { readonly o: 'compute'; readonly body: readonly ComputeOp[] }
  | { readonly o: 'copy-bb'; readonly src: Handle; readonly dst: Handle; readonly regions: readonly BufferCopy[] }
  /** A copy within one buffer: each chunk goes into scratch and back. */
  | { readonly o: 'copy-bb-via'; readonly buffer: Handle; readonly chunks: readonly BufferCopy[] }
  | { readonly o: 'copy-bt'; readonly src: Handle; readonly dst: Handle; readonly regions: readonly TexelCopy[] }
  /** A depth copy here covers its level and layer whole, as WebGPU requires of a depth copy. */
  | { readonly o: 'copy-tb'; readonly src: Handle; readonly dst: Handle; readonly depth: boolean; readonly regions: readonly TexelCopy[] }
  /**
   * A copy of part of a depth image's level into a device buffer, which WebGPU refuses (a depth copy covers its whole
   * subresource). Per level: the level whole into scratch (depth only, bytesPerRow `stride` with more than one row);
   * then per tile, from scratch at `stride` × y + texel × x (bytesPerRow `stride` with more than one row) into the
   * scratch image (`hop`, a colour format of the depth texel's bytes, of `scratch` size) at its corner, and from there
   * into the buffer at the tile's offset and bytesPerRow.
   */
  | { readonly o: 'copy-tb-via'; readonly src: Handle; readonly dst: Handle; readonly hop: Format; readonly scratch: { readonly width: number; readonly height: number }; readonly levels: readonly DepthLevel[] }
  | { readonly o: 'copy-tt'; readonly src: Handle; readonly dst: Handle; readonly regions: readonly ImageMove[] }
  /** A copy within one level and layer of an image: each tile goes into a scratch image of `scratch` and back. */
  | { readonly o: 'copy-tt-via'; readonly image: Handle; readonly format: Format; readonly scratch: { readonly width: number; readonly height: number }; readonly tiles: readonly ImageMove[] }
  /** Hoisted (nothing to encode) or staged (a copy from a work page), as the submit decides. */
  | { readonly o: 'upload'; readonly use: number }
  /** The GPU half of a staged readback: a copy into staging. */
  | { readonly o: 'readback'; readonly merge: number }
  | { readonly o: 'clear-buffer'; readonly buffer: Handle; readonly offset: number; readonly size: number }
  | { readonly o: 'group'; readonly label: string }
  | { readonly o: 'end-group' }

/** A row-by-row region between a buffer and an image, every default filled in. */
export interface RowRegion {
  readonly offset: number
  readonly rowBytes: number
  readonly level: number
  readonly layer: number
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

/** A read of upload memory, or bytes the list carries, into device memory. `op` is its op. */
export type UploadUse =
  | { readonly u: 'buffer'; readonly op: number; readonly src: Handle; readonly dst: Handle; readonly regions: readonly BufferCopy[] }
  | { readonly u: 'update'; readonly op: number; readonly dst: Handle; readonly offset: number; readonly bytes: Uint8Array }
  | { readonly u: 'image'; readonly op: number; readonly src: Handle; readonly dst: Handle; readonly texel: number; readonly regions: readonly RowRegion[] }

/** A write into readback memory, in command order. */
export type MergeUse =
  /** From a device buffer: staged on the GPU. */
  | { readonly m: 'buffer'; readonly src: Handle; readonly dst: Handle; readonly regions: readonly BufferCopy[] }
  /**
   * From an image: staged on the GPU by `copies` (one per region, or, for a depth image, which WebGPU copies only a
   * whole level and layer of, one per level and layer the regions read), and merged row by row; `copyOf` gives each
   * region's copy.
   */
  | { readonly m: 'image'; readonly src: Handle; readonly dst: Handle; readonly texel: number; readonly depth: boolean; readonly regions: readonly RowRegion[]; readonly copies: readonly ImageRect[]; readonly copyOf: readonly number[] }
  /** From upload memory: the bytes are taken at submit. */
  | { readonly m: 'copy'; readonly src: Handle; readonly dst: Handle; readonly regions: readonly BufferCopy[] }
  | { readonly m: 'update'; readonly dst: Handle; readonly offset: number; readonly bytes: Uint8Array }
  | { readonly m: 'zero'; readonly dst: Handle; readonly offset: number; readonly size: number }

/** One recorded list, planned once (the back end caches it by the frozen commands array). Plain data, no GPU object. */
export interface ListPlan {
  readonly ops: readonly Op[]
  readonly hidden: readonly HiddenBlock[]
  readonly records: readonly CheckRecord[]
  readonly batches: readonly CheckBatch[]
  readonly uploads: readonly UploadUse[]
  readonly merges: readonly MergeUse[]
  /** Every resource (buffer or image handle) the GPU reads or writes, and the first op that does. */
  readonly firstTouch: ReadonlyMap<Handle, number>
  readonly variants: ReadonlySet<PipelineVariant>
  /** Every handle the plan names, directly or through a set or a view (for the destroy hold). */
  readonly handles: ReadonlySet<Handle>
}

// ---------------------------------------------------------------------------------------------------
// Pieces the planner and its tests share

/** A colour clear value that encodes to the reference's bytes for the format and back: what WebGPU is handed. */
export function quantiseColor(format: Format, clear: readonly [number, number, number, number]): readonly [number, number, number, number] {
  const bytes = new Uint8Array(16)
  encodeTexel(format, clear, bytes, 0)
  const out = [0, 0, 0, 1]
  decodeTexel(format, bytes, 0, out)
  return Object.freeze([out[0], out[1], out[2], out[3]] as const)
}

/** A depth clear value quantised as the reference stores it (k / 65535 for depth16, an f32 for depth32f). */
export function quantiseDepth(format: Format, clear: number): number {
  return quantiseColor(format, [clear, 0, 0, 0])[0]
}

/** Bytes from a bind offset to the end of a bound buffer, per vertex buffer slot, and the index binding's. */
export interface DrawState {
  readonly buffers: readonly Required<VertexBufferLayout>[]
  readonly room: readonly number[]
  readonly indices: { readonly room: number; readonly type: 'u16' | 'u32' } | null
}

/** The vertex limits of an indexed draw for the vertex-rate input slots the vertex lens reads (see the head of the file). */
export function vertexLimits(state: DrawState, inputs: readonly number[]): { readonly lim: readonly number[]; readonly none: number; readonly checked: number } {
  const lim = new Array<number>(LENS_LIMITS.slots).fill(0)
  let none = 0
  let checked = 0
  state.buffers.forEach((layout, b) => {
    if (layout.rate !== 'vertex') return
    const room = state.room[b] ?? 0
    for (const a of layout.attributes) {
      if (!inputs.includes(a.slot)) continue
      const end = a.offset + VERTEX_BYTES[a.format]
      if (room < end) none |= 1 << a.slot
      else lim[a.slot] = layout.stride === 0 ? 0xffffffff : Math.floor((room - end) / layout.stride)
      checked |= 1 << a.slot
    }
  })
  return { lim, none: none >>> 0, checked: checked >>> 0 }
}

/**
 * The record of an indirect draw from the state bound at it (out and baseWord 0): the vertex-rate and instance-rate
 * limits over every attribute of the pipeline's layouts (the reference's verticesFit reads them all), and for an
 * indexed draw the indices the index buffer holds past its offset.
 */
export function drawRecord(state: DrawState, indexed: boolean, src: number): readonly number[] {
  let flags = indexed ? FLAG.indexed : 0
  let maxV = 0
  let maxI = 0
  state.buffers.forEach((layout, b) => {
    const room = state.room[b] ?? 0
    const instance = layout.rate === 'instance'
    for (const a of layout.attributes) {
      const end = a.offset + VERTEX_BYTES[a.format]
      if (room < end) {
        flags |= instance ? FLAG.iNone : FLAG.vNone
        continue
      }
      if (layout.stride === 0) continue
      const m = Math.floor((room - end) / layout.stride)
      const bit = instance ? FLAG.iLimited : FLAG.vLimited
      if (instance) maxI = (flags & bit) === 0 ? m : Math.min(maxI, m)
      else maxV = (flags & bit) === 0 ? m : Math.min(maxV, m)
      flags |= bit
    }
  })
  const ib = state.indices
  const cap = indexed && ib !== null ? Math.floor(ib.room / (ib.type === 'u16' ? 2 : 4)) : 0
  const words = new Array<number>(RECORD_WORDS).fill(0)
  words[RECORD.src] = src
  words[RECORD.flags] = flags
  words[RECORD.maxV] = maxV
  words[RECORD.maxI] = maxI
  words[RECORD.cap] = cap
  return Object.freeze(words)
}

/** The record of an indirect dispatch: the device's `groups` as the cap. */
export function dispatchRecord(groups: number, src: number): readonly number[] {
  const words = new Array<number>(RECORD_WORDS).fill(0)
  words[RECORD.src] = src
  words[RECORD.flags] = FLAG.dispatch
  words[RECORD.cap] = groups
  return Object.freeze(words)
}

/** The bytes of the numbers each kind of indirect command reads. */
const ARGUMENT_BYTES = Object.freeze({ draw: ARGUMENT_WORDS.draw * 4, indexed: ARGUMENT_WORDS.indexed * 4, dispatch: ARGUMENT_WORDS.dispatch * 4 })

// ---------------------------------------------------------------------------------------------------
// planList

interface SetBinding {
  readonly set: Handle
  readonly offsets: readonly number[]
}
interface VertexBinding {
  readonly buffer: Handle
  readonly offset: number
}
interface IndexBinding {
  readonly buffer: Handle
  readonly offset: number
  readonly type: 'u16' | 'u32'
}
type Bound =
  | { readonly h: Handle; readonly kind: 'render'; readonly facts: RenderFacts }
  | { readonly h: Handle; readonly kind: 'compute'; readonly facts: ComputeFacts }

/** What the open WebGPU pass has set; undefined: nothing yet. */
interface Emitted {
  variant: PipelineVariant | undefined
  groups: (GroupBinding | undefined)[]
  /** The hidden block bound, and its bytes (null for an owned block, whose base the kernel writes). */
  hidden: { readonly block: number; readonly bytes: Uint8Array | null } | undefined
  vertices: (VertexBinding | undefined)[]
  index: IndexBinding | undefined
  viewport: readonly number[]
  scissor: readonly number[]
  blend: readonly number[]
}

/**
 * The variants of each pipeline handle, so that every list's plan names the same object for the same pipeline and
 * strip format and a back end can key its WebGPU pipelines by it. It only remembers what a pure function of the
 * handle gives (a WeakMap: a destroyed pipeline's variants go with it); a handle that is not an object is interned per
 * list instead.
 */
const VARIANTS = new WeakMap<object, PipelineVariant[]>()

const ZERO_BLOCK = new Uint8Array(ARENA.hidden)
const sameBytes = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && a.every((x, i) => x === b[i])
const sameOffsets = (a: readonly number[], b: readonly number[]): boolean => a.length === b.length && a.every((x, i) => x === b[i])
const sameNumbers = sameOffsets
const EMPTY_GROUP: GroupBinding = Object.freeze({ set: null, offsets: Object.freeze([]) })

/** Walks one list's commands once (see the head of the file). */
class Planner {
  private readonly env: PlanEnv
  readonly ops: Op[] = []
  readonly hidden: HiddenBlock[] = []
  readonly records: CheckRecord[] = []
  readonly batches: CheckBatch[] = []
  readonly uploads: UploadUse[] = []
  readonly merges: MergeUse[] = []
  readonly firstTouch = new Map<Handle, number>()
  readonly variants = new Set<PipelineVariant>()
  readonly handles = new Set<Handle>()
  private readonly interned = new Map<Handle, PipelineVariant[]>()

  private bound: Bound | null = null
  private sets: (SetBinding | undefined)[] = []
  private vertices: (VertexBinding | undefined)[] = []
  private indices: IndexBinding | null = null
  private readonly constants = new Uint8Array(CONSTANT_BYTES)

  private pass: { readonly at: number; readonly desc: PassDesc; readonly body: RenderOp[]; readonly records: number[] } | null = null
  private computing: { readonly at: number; readonly body: ComputeOp[] } | null = null
  private emitted: Emitted = Planner.fresh(0, 0)

  constructor(env: PlanEnv) {
    this.env = env
  }

  private static fresh(width: number, height: number): Emitted {
    return { variant: undefined, groups: [], hidden: undefined, vertices: [], index: undefined, viewport: [0, 0, width, height, 0, 1], scissor: [0, 0, width, height], blend: [0, 0, 0, 0] }
  }

  run(commands: readonly Command[]): ListPlan {
    for (const cmd of commands) this.command(cmd)
    this.endCompute()
    return Object.freeze({
      ops: Object.freeze(this.ops),
      hidden: Object.freeze(this.hidden),
      records: Object.freeze(this.records),
      batches: Object.freeze(this.batches),
      uploads: Object.freeze(this.uploads),
      merges: Object.freeze(this.merges),
      firstTouch: this.firstTouch,
      variants: this.variants,
      handles: this.handles,
    })
  }

  /** The index the op being built has (or will have). */
  private get at(): number {
    return this.pass?.at ?? this.computing?.at ?? this.ops.length
  }

  private touch(resource: Handle): void {
    this.handles.add(resource)
    if (!this.firstTouch.has(resource)) this.firstTouch.set(resource, this.at)
  }

  private name(h: Handle): void {
    this.handles.add(h)
  }

  private clearState(): void {
    this.bound = null
    this.sets = []
    this.vertices = []
    this.indices = null
    this.constants.fill(0)
  }

  private command(cmd: Command): void {
    switch (cmd.c) {
      case 'pass': this.beginPass(cmd); break
      case 'end-pass': this.endPass(); break
      case 'pipeline': {
        this.name(cmd.pipeline)
        this.bound = cmd.compute
          ? { h: cmd.pipeline, kind: 'compute', facts: this.env.compute(cmd.pipeline) }
          : { h: cmd.pipeline, kind: 'render', facts: this.env.render(cmd.pipeline) }
        break
      }
      case 'sets': {
        let k = 0
        cmd.sets.forEach((h, i) => {
          const n = this.env.set(h).dynamic
          this.sets[cmd.first + i] = { set: h, offsets: Object.freeze(cmd.offsets.slice(k, k + n)) }
          k += n
        })
        break
      }
      case 'vertices':
        cmd.buffers.forEach((b, i) => {
          this.vertices[cmd.first + i] = { buffer: b.buffer, offset: b.offset }
        })
        break
      case 'indices': this.indices = { buffer: cmd.buffer, offset: cmd.offset, type: cmd.type }; break
      case 'viewport': this.state('viewport', [cmd.x, cmd.y, cmd.width, cmd.height, cmd.near, cmd.far], { r: 'viewport', x: cmd.x, y: cmd.y, width: cmd.width, height: cmd.height, near: cmd.near, far: cmd.far }); break
      case 'scissor': this.state('scissor', [cmd.x, cmd.y, cmd.width, cmd.height], { r: 'scissor', x: cmd.x, y: cmd.y, width: cmd.width, height: cmd.height }); break
      case 'blend-constant': this.state('blend', cmd.rgba, { r: 'blend', rgba: cmd.rgba }); break
      case 'constants': this.constants.set(cmd.bytes, cmd.offset); break
      case 'draw': case 'draw-indexed': case 'draw-indirect': this.draw(cmd); break
      case 'dispatch': case 'dispatch-indirect': this.dispatch(cmd); break
      case 'copy-buffer': this.copyBuffer(cmd); break
      case 'copy-buffer-image': this.copyBufferImage(cmd); break
      case 'copy-image-buffer': this.copyImageBuffer(cmd); break
      case 'copy-image': this.copyImage(cmd); break
      case 'update': this.update(cmd); break
      case 'zero': this.zero(cmd); break
      case 'barrier': break
      case 'group': case 'end-group': this.group(cmd); break
    }
  }

  // -------------------------------------------------------------------------------------------------
  // Passes and state

  private beginPass(cmd: Extract<Command, { readonly c: 'pass' }>): void {
    this.endCompute()
    const colors = cmd.colors.map((c): ColorDesc | null => {
      if (c === null) return null
      this.name(c.view)
      this.touch(this.env.view(c.view).image)
      if (c.resolve !== null) {
        this.name(c.resolve)
        this.touch(this.env.view(c.resolve).image)
      }
      const format = this.env.image(this.env.view(c.view).image).format
      return Object.freeze({
        view: c.view,
        resolve: c.resolve,
        loadOp: c.load === 'keep' ? 'load' : 'clear',
        storeOp: c.store === 'keep' ? 'store' : 'discard',
        clearValue: c.load === 'clear' ? quantiseColor(format, c.clear) : Object.freeze([0, 0, 0, 0] as const),
      })
    })
    while (colors.length > 0 && colors[colors.length - 1] === null) colors.pop()
    let depth: DepthDesc | null = null
    const d = cmd.depth
    if (d !== null) {
      this.name(d.view)
      const image = this.env.view(d.view).image
      this.touch(image)
      depth = d.readOnly
        ? Object.freeze({ view: d.view, readOnly: true })
        : Object.freeze({
            view: d.view,
            readOnly: false,
            loadOp: d.load === 'keep' ? 'load' : 'clear',
            storeOp: d.store === 'keep' ? 'store' : 'discard',
            clearValue: d.load === 'clear' ? quantiseDepth(this.env.image(image).format, d.clear) : 0,
          })
    }
    const desc: PassDesc = Object.freeze({ colors: Object.freeze(colors), depth, width: cmd.width, height: cmd.height })
    this.pass = { at: this.ops.length, desc, body: [], records: [] }
    this.ops.push({ o: 'render', pass: desc, checks: [], body: [] })
    this.emitted = Planner.fresh(cmd.width, cmd.height)
    this.clearState()
  }

  private endPass(): void {
    const pass = this.pass
    if (pass !== null) {
      const checks = this.batch(pass.records)
      this.ops[pass.at] = Object.freeze({ o: 'render', pass: pass.desc, checks: Object.freeze(checks), body: Object.freeze(pass.body) })
    }
    this.pass = null
    this.clearState()
  }

  /** A viewport, scissor or blend constant: set where it stands, unless it repeats the value in force. */
  private state(which: 'viewport' | 'scissor' | 'blend', value: readonly number[], op: RenderOp): void {
    const pass = this.pass
    if (pass === null) return
    if (sameNumbers(this.emitted[which], value)) return
    this.emitted[which] = value
    pass.body.push(Object.freeze(op))
  }

  private endCompute(): void {
    const c = this.computing
    if (c === null) return
    this.ops[c.at] = Object.freeze({ o: 'compute', body: Object.freeze(c.body) })
    this.computing = null
  }

  private openCompute(): ComputeOp[] {
    if (this.computing === null) {
      this.computing = { at: this.ops.length, body: [] }
      this.ops.push({ o: 'compute', body: [] })
      this.emitted = Planner.fresh(0, 0)
    }
    return this.computing.body
  }

  /** An op outside every pass: it ends the open compute pass. */
  private push(op: Op): number {
    this.endCompute()
    this.ops.push(Object.freeze(op))
    return this.ops.length - 1
  }

  private group(cmd: Extract<Command, { readonly c: 'group' | 'end-group' }>): void {
    if (!this.env.labels) return
    const pass = this.pass
    if (pass !== null) pass.body.push(Object.freeze(cmd.c === 'group' ? { r: 'push', label: cmd.label } : { r: 'pop' }))
    else this.push(cmd.c === 'group' ? { o: 'group', label: cmd.label } : { o: 'end-group' })
  }

  /** The variant of a pipeline: one object per pipeline and strip format, shared by every plan (see VARIANTS). */
  private variant(pipeline: Handle, compute: boolean, strip: 'uint16' | 'uint32' | null): PipelineVariant {
    const keyed = (typeof pipeline === 'object' && pipeline !== null) || typeof pipeline === 'function'
    const list = (keyed ? VARIANTS.get(pipeline as object) : this.interned.get(pipeline)) ?? []
    if (keyed) VARIANTS.set(pipeline as object, list)
    else this.interned.set(pipeline, list)
    let v = list.find((x) => x.strip === strip)
    if (v === undefined) {
      v = Object.freeze({ pipeline, compute, strip })
      list.push(v)
    }
    this.variants.add(v)
    return v
  }

  // -------------------------------------------------------------------------------------------------
  // Hidden blocks and lazy binding

  /** The 208 bytes of a draw's or dispatch's hidden block (see the head of the file). */
  private block(limits: { readonly lim: readonly number[]; readonly none: number; readonly checked: number } | null, base: number): Uint8Array {
    const bytes = new Uint8Array(ARENA.hidden)
    bytes.set(this.constants, WGSL_HIDDEN.constants)
    if (limits !== null) {
      const view = new DataView(bytes.buffer)
      limits.lim.forEach((v, s) => view.setUint32(WGSL_HIDDEN.lim + 4 * s, v, true))
      view.setUint32(WGSL_HIDDEN.none, limits.none, true)
      view.setUint32(WGSL_HIDDEN.checked, limits.checked, true)
      view.setInt32(WGSL_HIDDEN.base, base, true)
    }
    return bytes
  }

  /** Binds a hidden block at group 3: the one bound when equal, the zero slot when all zero, else a new block. Returns its index. */
  private bindHidden(bytes: Uint8Array, owned: boolean, emit: (block: number) => void): number {
    const now = this.emitted.hidden
    if (!owned && now !== undefined && now.bytes !== null && sameBytes(now.bytes, bytes)) return now.block
    let block = -1
    if (owned || !sameBytes(bytes, ZERO_BLOCK)) {
      block = this.hidden.length
      this.hidden.push(Object.freeze({ bytes, owned }))
    }
    if (now === undefined || now.block !== block) emit(block)
    this.emitted.hidden = { block, bytes: owned ? null : bytes }
    return block
  }

  /** Sets the pipeline and groups 0 to 2 a draw or dispatch needs, where they differ from what is set. */
  private bindCommon(variant: PipelineVariant, reads: readonly boolean[], pipeline: (v: PipelineVariant) => void, group: (i: number, g: GroupBinding) => void): void {
    if (this.emitted.variant !== variant) {
      pipeline(variant)
      this.emitted.variant = variant
    }
    for (let i = 0; i < 3; i++) {
      const s = reads[i] === true ? this.sets[i] : undefined
      const want: GroupBinding = s === undefined ? EMPTY_GROUP : { set: s.set, offsets: s.offsets }
      const now = this.emitted.groups[i]
      if (now !== undefined && now.set === want.set && sameOffsets(now.offsets, want.offsets)) continue
      group(i, Object.freeze(want))
      this.emitted.groups[i] = want
      if (want.set !== null) {
        this.name(want.set)
        for (const r of this.env.set(want.set).resources) this.touch(r)
      }
    }
  }

  // -------------------------------------------------------------------------------------------------
  // Draws

  private drawState(facts: RenderFacts): DrawState {
    const room = facts.buffers.map((_, slot) => {
      const vb = this.vertices[slot]
      return vb === undefined ? 0 : this.env.buffer(vb.buffer).size - vb.offset
    })
    const ib = this.indices
    return { buffers: facts.buffers, room, indices: ib === null ? null : { room: this.env.buffer(ib.buffer).size - ib.offset, type: ib.type } }
  }

  private draw(cmd: Extract<Command, { readonly c: 'draw' | 'draw-indexed' | 'draw-indirect' }>): void {
    const pass = this.pass
    const p = this.bound
    if (pass === null || p === null || p.kind !== 'render') return
    if (cmd.c === 'draw' && (cmd.vertices === 0 || cmd.instances === 0)) return
    if (cmd.c === 'draw-indexed' && (cmd.indices === 0 || cmd.instances === 0)) return
    const indexed = cmd.c === 'draw-indexed' || (cmd.c === 'draw-indirect' && cmd.indexed)
    const ib = this.indices
    const strip = p.facts.strip ? (indexed && ib !== null && ib.type === 'u32' ? 'uint32' : 'uint16') : null
    const body = pass.body
    this.bindCommon(this.variant(p.h, false, strip), p.facts.reads, (variant) => body.push({ r: 'pipeline', variant }), (index, group) => body.push({ r: 'group', index, group }))
    const state = this.drawState(p.facts)
    const limits = indexed ? vertexLimits(state, p.facts.inputs) : null
    const owned = cmd.c === 'draw-indirect' && cmd.indexed
    const block = this.bindHidden(this.block(limits, cmd.c === 'draw-indexed' ? cmd.baseVertex : 0), owned, (b) => body.push({ r: 'hidden', block: b }))
    p.facts.buffers.forEach((_, slot) => {
      const vb = this.vertices[slot]
      if (vb === undefined) return
      this.touch(vb.buffer)
      const now = this.emitted.vertices[slot]
      if (now !== undefined && now.buffer === vb.buffer && now.offset === vb.offset) return
      body.push({ r: 'vertex', slot, buffer: vb.buffer, offset: vb.offset })
      this.emitted.vertices[slot] = vb
    })
    if (indexed && ib !== null) {
      this.touch(ib.buffer)
      const now = this.emitted.index
      if (now === undefined || now.buffer !== ib.buffer || now.offset !== ib.offset || now.type !== ib.type) {
        body.push({ r: 'index', buffer: ib.buffer, format: ib.type === 'u16' ? 'uint16' : 'uint32', offset: ib.offset })
        this.emitted.index = ib
      }
    }
    if (cmd.c === 'draw') {
      body.push({ r: 'draw', vertices: cmd.vertices, instances: cmd.instances, firstVertex: cmd.firstVertex, firstInstance: cmd.firstInstance })
    } else if (cmd.c === 'draw-indexed') {
      body.push({ r: 'draw-indexed', indices: cmd.indices, instances: cmd.instances, firstIndex: cmd.firstIndex, baseVertex: cmd.baseVertex, firstInstance: cmd.firstInstance })
    } else {
      this.touch(cmd.buffer)
      const record = this.records.length
      this.records.push({ kind: indexed ? 'indexed' : 'draw', buffer: cmd.buffer, offset: cmd.offset, words: drawRecord(state, indexed, 0), batch: -1, block: owned ? block : -1 })
      pass.records.push(record)
      body.push({ r: 'draw-indirect', record, indexed })
    }
  }

  /**
   * Gathers a pass's indirect draws into batches: by buffer, in order of offset, a batch's window starting at the
   * 256-aligned offset at or below its first numbers and taking every later draw whose numbers end within 128 MiB.
   */
  private batch(records: readonly number[]): number[] {
    const byBuffer = new Map<Handle, number[]>()
    for (const r of records) {
      const b = this.records[r].buffer
      const list = byBuffer.get(b) ?? []
      byBuffer.set(b, list)
      list.push(r)
    }
    const made: number[] = []
    for (const [buffer, list] of byBuffer) {
      const sorted = [...list].sort((a, b) => this.records[a].offset - this.records[b].offset || a - b)
      let current: { window: number; records: number[] } | null = null
      const close = (): void => {
        if (current === null) return
        made.push(this.addBatch('draws', buffer, current.window, current.records.sort((a, b) => a - b)))
        current = null
      }
      for (const r of sorted) {
        const rec = this.records[r]
        const end = rec.offset + ARGUMENT_BYTES[rec.kind === 'indexed' ? 'indexed' : 'draw']
        if (current !== null && end > (current as { window: number }).window + ARENA.window) close()
        if (current === null) current = { window: Math.floor(rec.offset / ARENA.align) * ARENA.align, records: [] }
        current.records.push(r)
      }
      close()
    }
    return made
  }

  /** Makes a batch over a window of an app buffer and points its records' src into it. */
  private addBatch(kernel: 'draws' | 'dispatches', buffer: Handle, window: number, records: readonly number[]): number {
    const index = this.batches.length
    const size = Math.min(this.env.buffer(buffer).size - window, ARENA.window)
    this.batches.push(Object.freeze({ kernel, buffer, window, size, records: Object.freeze([...records]) }))
    for (const r of records) {
      const rec = this.records[r]
      const words = [...rec.words]
      words[RECORD.src] = (rec.offset - window) / 4
      this.records[r] = Object.freeze({ ...rec, words: Object.freeze(words), batch: index })
    }
    return index
  }

  // -------------------------------------------------------------------------------------------------
  // Dispatches

  private dispatch(cmd: Extract<Command, { readonly c: 'dispatch' | 'dispatch-indirect' }>): void {
    const p = this.bound
    if (this.pass !== null || p === null || p.kind !== 'compute') return
    const body = this.openCompute()
    if (cmd.c === 'dispatch-indirect') {
      this.touch(cmd.buffer)
      const record = this.records.length
      this.records.push({ kind: 'dispatch', buffer: cmd.buffer, offset: cmd.offset, words: dispatchRecord(this.env.limits.groups, 0), batch: -1, block: -1 })
      const batch = this.addBatch('dispatches', cmd.buffer, Math.floor(cmd.offset / ARENA.align) * ARENA.align, [record])
      body.push({ c: 'check', batch })
      // The kernel set its own pipeline and groups: everything is set again for the dispatch.
      this.emitted = Planner.fresh(0, 0)
      this.bindDispatch(p, body)
      body.push({ c: 'dispatch-indirect', record })
      return
    }
    this.bindDispatch(p, body)
    body.push({ c: 'dispatch', x: cmd.x, y: cmd.y, z: cmd.z })
  }

  private bindDispatch(p: { readonly h: Handle; readonly facts: ComputeFacts }, body: ComputeOp[]): void {
    this.bindCommon(this.variant(p.h, true, null), p.facts.reads, (variant) => body.push({ c: 'pipeline', variant }), (index, group) => body.push({ c: 'group', index, group }))
    this.bindHidden(this.block(null, 0), false, (block) => body.push({ c: 'hidden', block }))
  }

  // -------------------------------------------------------------------------------------------------
  // Copies, updates, zeroes

  private memoryOf(h: Handle): MemoryKindName {
    return this.env.buffer(h).memory
  }

  private copyBuffer(cmd: Extract<Command, { readonly c: 'copy-buffer' }>): void {
    const src = this.memoryOf(cmd.src)
    const dst = this.memoryOf(cmd.dst)
    this.name(cmd.src)
    this.name(cmd.dst)
    const regions = cmd.regions.map((r) => Object.freeze({ from: r.from, to: r.to, size: r.size }))
    if (dst === 'readback') {
      if (src === 'upload') {
        this.merges.push(Object.freeze({ m: 'copy', src: cmd.src, dst: cmd.dst, regions: Object.freeze(regions) }))
        return
      }
      const merge = this.merges.length
      this.merges.push(Object.freeze({ m: 'buffer', src: cmd.src, dst: cmd.dst, regions: Object.freeze(regions) }))
      this.endCompute()
      this.touch(cmd.src)
      this.push({ o: 'readback', merge })
      return
    }
    if (src === 'upload') {
      this.endCompute()
      this.touch(cmd.dst)
      const use = this.uploads.length
      this.uploads.push(Object.freeze({ u: 'buffer', op: this.ops.length, src: cmd.src, dst: cmd.dst, regions: Object.freeze(regions) }))
      this.push({ o: 'upload', use })
      return
    }
    this.endCompute()
    this.touch(cmd.src)
    this.touch(cmd.dst)
    if (cmd.src === cmd.dst) {
      const chunks: BufferCopy[] = []
      for (const r of regions) {
        for (let c = 0; c < r.size; c += ARENA.chunk) chunks.push(Object.freeze({ from: r.from + c, to: r.to + c, size: Math.min(ARENA.chunk, r.size - c) }))
      }
      this.push({ o: 'copy-bb-via', buffer: cmd.src, chunks: Object.freeze(chunks) })
      return
    }
    this.push({ o: 'copy-bb', src: cmd.src, dst: cmd.dst, regions: Object.freeze(mergeAdjacent(regions)) })
  }

  private copyBufferImage(cmd: Extract<Command, { readonly c: 'copy-buffer-image' }>): void {
    this.name(cmd.src)
    this.name(cmd.dst)
    const format = this.env.image(cmd.dst).format
    const regions = cmd.regions.map(rowRegion)
    this.endCompute()
    this.touch(cmd.dst)
    if (this.memoryOf(cmd.src) === 'upload') {
      const use = this.uploads.length
      this.uploads.push(Object.freeze({ u: 'image', op: this.ops.length, src: cmd.src, dst: cmd.dst, texel: FORMATS[format].bytes, regions: Object.freeze(regions) }))
      this.push({ o: 'upload', use })
      return
    }
    this.touch(cmd.src)
    this.push({ o: 'copy-bt', src: cmd.src, dst: cmd.dst, regions: Object.freeze(regions.map(texelCopy)) })
  }

  private copyImageBuffer(cmd: Extract<Command, { readonly c: 'copy-image-buffer' }>): void {
    this.name(cmd.src)
    this.name(cmd.dst)
    const image = this.env.image(cmd.src)
    const texel = FORMATS[image.format].bytes
    const depth = FORMATS[image.format].depth
    const regions = cmd.regions.map(rowRegion)
    // WebGPU copies a depth image only a whole level and layer at a time; the core copies any rectangle of one.
    const level = (r: ImageRect): ImageRect => Object.freeze({ level: r.level, layer: r.layer, x: 0, y: 0, width: levelSize(image.width, r.level), height: levelSize(image.height, r.level) })
    const whole = (r: ImageRect): boolean => !depth || (r.x === 0 && r.y === 0 && r.width === levelSize(image.width, r.level) && r.height === levelSize(image.height, r.level))
    this.endCompute()
    this.touch(cmd.src)
    if (this.memoryOf(cmd.dst) === 'readback') {
      const copies: ImageRect[] = []
      const copyOf = regions.map((r) => {
        const c = whole(r) ? imageRect(r) : level(r)
        const k = depth ? copies.findIndex((d) => d.level === c.level && d.layer === c.layer) : -1
        if (k >= 0) return k
        copies.push(c)
        return copies.length - 1
      })
      const merge = this.merges.length
      this.merges.push(Object.freeze({ m: 'image', src: cmd.src, dst: cmd.dst, texel, depth, regions: Object.freeze(regions), copies: Object.freeze(copies), copyOf: Object.freeze(copyOf) }))
      this.push({ o: 'readback', merge })
      return
    }
    this.touch(cmd.dst)
    // The core refuses regions that write overlapping bytes of the buffer, so the whole and the partial ones may part.
    const direct = regions.filter(whole)
    const partial = regions.filter((r) => !whole(r))
    if (direct.length > 0) this.push({ o: 'copy-tb', src: cmd.src, dst: cmd.dst, depth, regions: Object.freeze(direct.map(texelCopy)) })
    if (partial.length === 0) return
    const levels: (Omit<DepthLevel, 'tiles'> & { readonly tiles: TexelCopy[] })[] = []
    let w = 1
    let h = 1
    for (const r of partial) {
      let at = levels.find((d) => d.level === r.level && d.layer === r.layer)
      if (at === undefined) {
        const l = level(r)
        const s = stagedRows(l.width, l.height, texel)
        at = { level: r.level, layer: r.layer, width: l.width, height: l.height, stride: s.stride, size: s.size, tiles: [] }
        levels.push(at)
      }
      for (let ty = 0; ty < r.height; ty += ARENA.tile) {
        for (let tx = 0; tx < r.width; tx += ARENA.tile) {
          const width = Math.min(ARENA.tile, r.width - tx)
          const height = Math.min(ARENA.tile, r.height - ty)
          w = Math.max(w, width)
          h = Math.max(h, height)
          at.tiles.push(Object.freeze({ offset: r.offset + ty * r.rowBytes + tx * texel, bytesPerRow: height > 1 ? r.rowBytes : undefined, level: r.level, layer: r.layer, x: r.x + tx, y: r.y + ty, width, height }))
        }
      }
    }
    this.push({
      o: 'copy-tb-via', src: cmd.src, dst: cmd.dst, hop: HOP_FORMAT[texel], scratch: Object.freeze({ width: pow2(w), height: pow2(h) }),
      levels: Object.freeze(levels.map((l): DepthLevel => Object.freeze({ ...l, tiles: Object.freeze(l.tiles) }))),
    })
  }

  private copyImage(cmd: Extract<Command, { readonly c: 'copy-image' }>): void {
    this.name(cmd.src)
    this.name(cmd.dst)
    this.endCompute()
    this.touch(cmd.src)
    this.touch(cmd.dst)
    const moves = cmd.regions.map((r): ImageMove => Object.freeze({
      from: Object.freeze({ level: r.from.level ?? 0, layer: r.from.layer ?? 0, x: r.from.x ?? 0, y: r.from.y ?? 0, width: r.from.width, height: r.from.height }),
      to: Object.freeze({ level: r.to.level ?? 0, layer: r.to.layer ?? 0, x: r.to.x ?? 0, y: r.to.y ?? 0 }),
    }))
    const inPlace = (m: ImageMove): boolean => cmd.src === cmd.dst && m.from.level === m.to.level && m.from.layer === m.to.layer
    const direct = moves.filter((m) => !inPlace(m))
    const via = moves.filter(inPlace)
    if (direct.length > 0) this.push({ o: 'copy-tt', src: cmd.src, dst: cmd.dst, regions: Object.freeze(direct) })
    if (via.length > 0) {
      const tiles: ImageMove[] = []
      let w = 1
      let h = 1
      for (const m of via) {
        for (let ty = 0; ty < m.from.height; ty += ARENA.tile) {
          for (let tx = 0; tx < m.from.width; tx += ARENA.tile) {
            const width = Math.min(ARENA.tile, m.from.width - tx)
            const height = Math.min(ARENA.tile, m.from.height - ty)
            w = Math.max(w, width)
            h = Math.max(h, height)
            tiles.push(Object.freeze({
              from: Object.freeze({ level: m.from.level, layer: m.from.layer, x: m.from.x + tx, y: m.from.y + ty, width, height }),
              to: Object.freeze({ level: m.to.level, layer: m.to.layer, x: m.to.x + tx, y: m.to.y + ty }),
            }))
          }
        }
      }
      const format = this.env.image(cmd.src).format
      this.push({ o: 'copy-tt-via', image: cmd.src, format, scratch: Object.freeze({ width: pow2(w), height: pow2(h) }), tiles: Object.freeze(tiles) })
    }
  }

  private update(cmd: Extract<Command, { readonly c: 'update' }>): void {
    this.name(cmd.dst)
    if (this.memoryOf(cmd.dst) === 'readback') {
      this.merges.push(Object.freeze({ m: 'update', dst: cmd.dst, offset: cmd.offset, bytes: cmd.bytes }))
      return
    }
    this.endCompute()
    this.touch(cmd.dst)
    const use = this.uploads.length
    this.uploads.push(Object.freeze({ u: 'update', op: this.ops.length, dst: cmd.dst, offset: cmd.offset, bytes: cmd.bytes }))
    this.push({ o: 'upload', use })
  }

  private zero(cmd: Extract<Command, { readonly c: 'zero' }>): void {
    this.name(cmd.dst)
    if (this.memoryOf(cmd.dst) === 'readback') {
      this.merges.push(Object.freeze({ m: 'zero', dst: cmd.dst, offset: cmd.offset, size: cmd.size }))
      return
    }
    this.endCompute()
    this.touch(cmd.dst)
    this.push({ o: 'clear-buffer', buffer: cmd.dst, offset: cmd.offset, size: cmd.size })
  }
}

/** A region of a copy between a buffer and an image with every default filled in. */
function rowRegion(r: { readonly offset: number; readonly rowBytes: number; readonly region: { readonly level?: number; readonly layer?: number; readonly x?: number; readonly y?: number; readonly width: number; readonly height: number } }): RowRegion {
  const g = r.region
  return Object.freeze({ offset: r.offset, rowBytes: r.rowBytes, level: g.level ?? 0, layer: g.layer ?? 0, x: g.x ?? 0, y: g.y ?? 0, width: g.width, height: g.height })
}

/** A region's rectangle. */
function imageRect(r: RowRegion): ImageRect {
  return Object.freeze({ level: r.level, layer: r.layer, x: r.x, y: r.y, width: r.width, height: r.height })
}

/** A region as WebGPU's copies between a buffer and an image take it: bytesPerRow only with more than one row. */
function texelCopy(r: RowRegion): TexelCopy {
  return Object.freeze({ offset: r.offset, bytesPerRow: r.height > 1 ? r.rowBytes : undefined, level: r.level, layer: r.layer, x: r.x, y: r.y, width: r.width, height: r.height })
}

/** Buffer regions in order of source, two merged where one continues the other at both ends. */
function mergeAdjacent(regions: readonly BufferCopy[]): BufferCopy[] {
  const sorted = [...regions].sort((a, b) => a.from - b.from || a.to - b.to)
  const out: BufferCopy[] = []
  for (const r of sorted) {
    const last = out[out.length - 1]
    if (last !== undefined && last.from + last.size === r.from && last.to + last.size === r.to) out[out.length - 1] = Object.freeze({ from: last.from, to: last.to, size: last.size + r.size })
    else out.push(r)
  }
  return out
}

/** Plans one recorded list. Pure: it reads only fixed facts of handles, so the plan holds every time the same frozen list is submitted. */
export function planList(commands: readonly Command[], env: PlanEnv): ListPlan {
  return new Planner(env).run(commands)
}

// ---------------------------------------------------------------------------------------------------
// planSubmit

/** A slot of a slot page. */
export interface SlotRef {
  readonly page: number
  readonly slot: number
}
/** Bytes of a slot page: where they are. */
export interface PageByte {
  readonly page: number
  readonly offset: number
}
/** A region of a work page. */
export interface WorkRegion {
  readonly page: number
  readonly offset: number
  readonly size: number
}
/** A region of a staging buffer: where a readback copy's first row lands, and its row stride there. */
export interface StagingRegion {
  readonly buffer: number
  readonly offset: number
  readonly stride: number
}
/** One kernel dispatch: what its bindings and constants are. */
export interface CheckDispatch {
  readonly kernel: 'draws' | 'dispatches'
  /** Binding 0: the window of the app's buffer. */
  readonly buffer: Handle
  readonly window: number
  readonly size: number
  /** Binding 1 is the records' work page, whole; the dispatch's records start at first (= offset / 32 there). */
  readonly records: WorkRegion
  readonly first: number
  readonly count: number
  /** Binding 2: the slot page the arguments and bases go into. */
  readonly slotPage: number
  /** Group 3: the kernel's hidden block (first and count) in a work page. */
  readonly hidden: WorkRegion
  readonly groups: number
}
/** A slot page's bytes: written from `from` (256 on page 0, past the zero slot) to the end of `bytes`. */
export interface SlotPage {
  readonly from: number
  readonly bytes: Uint8Array
}
/**
 * A work page: its size, and the bytes the host writes into it from 0 (the kernel data and the staged regions; the
 * scratch of same-buffer and partial depth copies is written on the GPU and lies past them, so a page holding only
 * scratch has none).
 */
export interface WorkPage {
  readonly size: number
  readonly bytes: Uint8Array
}
/**
 * One merge of the submit, in command order, with its staging regions (staged kinds: one per region of a buffer merge,
 * one per copy of an image merge) and, for a copy, the bytes taken at submit.
 */
export interface PlacedMerge {
  readonly list: number
  readonly use: MergeUse
  readonly staging: readonly StagingRegion[]
  taken: readonly Uint8Array[] | null
}
/** One list's share of the submit. */
export interface SubmitList {
  readonly plan: ListPlan
  /** Per upload use: hoisted to a queue write, or staged. */
  readonly hoisted: readonly boolean[]
  /** Per upload use: where each of its regions (or its bytes) is staged, or null when hoisted. */
  readonly staged: readonly (readonly WorkRegion[] | null)[]
  /** Per hidden block: its slot. */
  readonly slots: readonly SlotRef[]
  /** Per record: where its checked numbers are, and its eight words as the kernel reads them. */
  readonly args: readonly PageByte[]
  readonly records: readonly (readonly number[])[]
  /** Per batch: its kernel dispatches (one per slot page its records fall in). */
  readonly checks: readonly (readonly CheckDispatch[])[]
  /** Per merge of the list: its index in the submit's merges. */
  readonly merges: readonly number[]
}
export interface SubmitPlan {
  readonly lists: readonly SubmitList[]
  readonly slotPages: readonly SlotPage[]
  readonly workPages: readonly WorkPage[]
  /** Bytes of each staging buffer. */
  readonly staging: readonly number[]
  readonly merges: readonly PlacedMerge[]
  /** The scratch of same-buffer copies and partial depth copies (the largest chunk or level), or null. */
  readonly scratch: WorkRegion | null
  /** Every pipeline variant the work names (the hold waits on them). */
  readonly variants: ReadonlySet<PipelineVariant>
}

/** Slot pages, handed out slot by slot; each page keeps one open slot of checked-argument records. */
class Slots {
  readonly pages: { used: number; args: { slot: number; next: number } | null }[] = [{ used: 1, args: null }]

  private get last(): number {
    return this.pages.length - 1
  }

  /** Room for n more slots on the last page, else a new page. */
  private room(n: number): number {
    if (this.pages[this.last].used + n > ARENA.slots) this.pages.push({ used: 0, args: null })
    return this.last
  }

  take(): SlotRef {
    const page = this.room(1)
    const slot = this.pages[page].used++
    return { page, slot }
  }

  /** A slot and, on the same page, a checked-argument record (an indexed indirect draw's). */
  takeOwned(): { readonly slot: SlotRef; readonly args: PageByte } {
    const p = this.pages[this.last]
    const needs = p.args === null || p.args.next === ARENA.argsPerSlot ? 2 : 1
    const page = this.room(needs)
    return { slot: this.take(), args: this.args(page) }
  }

  /** A checked-argument record on the last page (or a new one). */
  takeArgs(): PageByte {
    const p = this.pages[this.last]
    return this.args(p.args === null || p.args.next === ARENA.argsPerSlot ? this.room(1) : this.last)
  }

  private args(page: number): PageByte {
    const p = this.pages[page]
    if (p.args === null || p.args.next === ARENA.argsPerSlot) p.args = { slot: p.used++, next: 0 }
    const offset = p.args.slot * ARENA.slot + p.args.next * RECORD_BYTES
    p.args.next++
    return { page, offset }
  }
}

/** Work pages: small regions share 64 KiB pages; a larger one gets a page of its own, of the next power of two. */
class Work {
  /** Per page: its size, the bytes handed out, and the bytes the host writes (scratch, written on the GPU, is not). */
  readonly pages: { size: number; used: number; written: number }[] = []
  private open = -1

  take(size: number, written = true): WorkRegion {
    const need = roundUp(ARENA.align, Math.max(4, size))
    if (need > ARENA.work) {
      this.pages.push({ size: pow2(need), used: need, written: written ? need : 0 })
      return { page: this.pages.length - 1, offset: 0, size }
    }
    if (this.open < 0 || this.pages[this.open].used + need > ARENA.work) {
      this.pages.push({ size: ARENA.work, used: 0, written: 0 })
      this.open = this.pages.length - 1
    }
    const p = this.pages[this.open]
    const offset = p.used
    p.used += need
    if (written) p.written = p.used
    return { page: this.open, offset, size }
  }
}

/** Staging buffers for readbacks: regions in order, a new buffer (a power of two of at least 64 KiB) when one is full. */
class Staging {
  readonly buffers: { size: number; used: number }[] = []

  take(size: number, stride: number): StagingRegion {
    const need = roundUp(ARENA.align, Math.max(4, size))
    let b = this.buffers.length - 1
    if (b < 0 || this.buffers[b].used + need > this.buffers[b].size) {
      this.buffers.push({ size: Math.max(ARENA.staging, pow2(need)), used: 0 })
      b++
    }
    const offset = this.buffers[b].used
    this.buffers[b].used += need
    return { buffer: b, offset, stride }
  }
}

/** The bytes a staged image region takes: rows at a stride of roundUp(256, row), or one tight row. */
function stagedRows(width: number, height: number, texel: number): { readonly row: number; readonly stride: number; readonly size: number } {
  const row = width * texel
  const stride = height > 1 ? roundUp(ARENA.align, row) : row
  return { row, stride, size: stride * (height - 1) + row }
}

/** Lays out one submit's plans (see the head of the file). Pure: no GPU object, no host bytes read. */
export function planSubmit(plans: readonly ListPlan[]): SubmitPlan {
  const slots = new Slots()
  const work = new Work()
  const staging = new Staging()
  const touched = new Set<Handle>()
  const merges: PlacedMerge[] = []
  const variants = new Set<PipelineVariant>()
  let scratchSize = 0
  const lists = plans.map((plan, list): SubmitList => {
    for (const v of plan.variants) variants.add(v)
    // Uploads: hoisted when nothing earlier in the submit touches the destination.
    const hoisted = plan.uploads.map((u) => !touched.has(u.dst) && plan.firstTouch.get(u.dst) === u.op)
    for (const h of plan.firstTouch.keys()) touched.add(h)
    const staged = plan.uploads.map((u, i): readonly WorkRegion[] | null => {
      if (hoisted[i]) return null
      if (u.u === 'update') return [work.take(u.bytes.length)]
      if (u.u === 'buffer') return u.regions.map((r) => work.take(r.size))
      return u.regions.map((r) => work.take(stagedRows(r.width, r.height, u.texel).size))
    })
    // Slots: one per hidden block, an owned one with its draw's arguments on its page; then the other arguments.
    const args: (PageByte | undefined)[] = plan.records.map(() => undefined)
    const ownerOf = new Map<number, number>()
    plan.records.forEach((r, i) => {
      if (r.block >= 0) ownerOf.set(r.block, i)
    })
    const blockSlots = plan.hidden.map((h, k): SlotRef => {
      if (!h.owned) return slots.take()
      const owned = slots.takeOwned()
      const r = ownerOf.get(k)
      if (r !== undefined) args[r] = owned.args
      return owned.slot
    })
    const placed = plan.records.map((_, i) => args[i] ?? slots.takeArgs())
    const records = plan.records.map((r, i): readonly number[] => {
      const words = [...r.words]
      words[RECORD.out] = placed[i].offset / 4
      if (r.block >= 0) words[RECORD.baseWord] = (blockSlots[r.block].slot * ARENA.slot + WGSL_HIDDEN.base) / 4
      return Object.freeze(words)
    })
    // Check dispatches: one per batch and slot page, records and a kernel block in work pages.
    const checks = plan.batches.map((b) => {
      const byPage = new Map<number, number[]>()
      for (const r of b.records) {
        const page = placed[r].page
        const list = byPage.get(page) ?? []
        byPage.set(page, list)
        list.push(r)
      }
      return Object.freeze([...byPage].map(([slotPage, recs]): CheckDispatch => {
        const region = work.take(recs.length * RECORD_BYTES)
        return Object.freeze({
          kernel: b.kernel, buffer: b.buffer, window: b.window, size: b.size,
          records: region, first: region.offset / RECORD_BYTES, count: recs.length, slotPage,
          hidden: work.take(ARENA.slot), groups: Math.ceil(recs.length / KERNEL_GROUP),
        })
      }))
    })
    // Readbacks: staging in command order.
    const mine = plan.merges.map((use) => {
      const regions = use.m === 'buffer'
        ? use.regions.map((r) => staging.take(r.size, r.size))
        : use.m === 'image'
          ? use.copies.map((c) => {
              const s = stagedRows(c.width, c.height, use.texel)
              return staging.take(s.size, s.stride)
            })
          : []
      merges.push({ list, use, staging: Object.freeze(regions), taken: null })
      return merges.length - 1
    })
    for (const op of plan.ops) {
      if (op.o === 'copy-bb-via') for (const c of op.chunks) scratchSize = Math.max(scratchSize, c.size)
      if (op.o === 'copy-tb-via') for (const l of op.levels) scratchSize = Math.max(scratchSize, l.size)
    }
    return Object.freeze({
      plan,
      hoisted: Object.freeze(hoisted),
      staged: Object.freeze(staged),
      slots: Object.freeze(blockSlots),
      args: Object.freeze(placed),
      records: Object.freeze(records),
      checks: Object.freeze(checks),
      merges: Object.freeze(mine),
    })
  })
  const scratch = scratchSize > 0 ? work.take(scratchSize, false) : null
  // Slot pages: the hidden blocks' bytes (owned ones with base 0, which the kernel overwrites); argument slots zero.
  const slotPages = slots.pages.map((p, i): SlotPage => ({ from: i === 0 ? ARENA.slot : 0, bytes: new Uint8Array(p.used * ARENA.slot) }))
  lists.forEach((l) => l.plan.hidden.forEach((h, k) => slotPages[l.slots[k].page].bytes.set(h.bytes, l.slots[k].slot * ARENA.slot)))
  // Work pages: the records and kernel blocks; staged bytes go in with takeBytes().
  const workPages = work.pages.map((p): WorkPage => ({ size: p.size, bytes: new Uint8Array(p.written) }))
  for (const l of lists) {
    l.checks.forEach((dispatches, b) => {
      const batch = l.plan.batches[b]
      for (const d of dispatches) {
        const recs = batch.records.filter((r) => l.args[r].page === d.slotPage)
        const page = workPages[d.records.page].bytes
        const view = new DataView(page.buffer)
        recs.forEach((r, k) => l.records[r].forEach((w, j) => view.setUint32(d.records.offset + k * RECORD_BYTES + 4 * j, w, true)))
        const hidden = new DataView(workPages[d.hidden.page].bytes.buffer)
        hidden.setUint32(d.hidden.offset, d.first, true)
        hidden.setUint32(d.hidden.offset + 4, d.count, true)
      }
    })
  }
  return Object.freeze({
    lists: Object.freeze(lists),
    slotPages: Object.freeze(slotPages),
    workPages: Object.freeze(workPages),
    staging: Object.freeze(staging.buffers.map((b) => b.size)),
    merges: Object.freeze(merges),
    scratch,
    variants,
  })
}

// ---------------------------------------------------------------------------------------------------
// Host bytes: staging, hoisted writes and merges

/** A buffer's bytes in its memory's device array (upload memory: what commands read; readback memory: what copies land in). */
export type BytesOf = (buffer: Handle) => Uint8Array

/**
 * Takes the host bytes a submit reads, now: each staged upload's regions into its work pages (image rows repacked at
 * their staging stride) and each copy from upload into readback memory. The back end calls it when the submit runs,
 * or at submit time for a submit that is held, so a flush after submit never reaches it.
 */
export function takeBytes(work: SubmitPlan, bytesOf: BytesOf): void {
  for (const l of work.lists) {
    l.plan.uploads.forEach((u, i) => {
      const regions = l.staged[i]
      if (regions === null) return
      if (u.u === 'update') {
        work.workPages[regions[0].page].bytes.set(u.bytes, regions[0].offset)
        return
      }
      const src = bytesOf(u.src)
      if (u.u === 'buffer') {
        u.regions.forEach((r, k) => work.workPages[regions[k].page].bytes.set(src.subarray(r.from, r.from + r.size), regions[k].offset))
        return
      }
      u.regions.forEach((r, k) => {
        const s = stagedRows(r.width, r.height, u.texel)
        const page = work.workPages[regions[k].page].bytes
        for (let y = 0; y < r.height; y++) page.set(src.subarray(r.offset + y * r.rowBytes, r.offset + y * r.rowBytes + s.row), regions[k].offset + y * s.stride)
      })
    })
  }
  for (const m of work.merges) {
    if (m.use.m !== 'copy') continue
    const src = bytesOf(m.use.src)
    m.taken = Object.freeze(m.use.regions.map((r) => src.slice(r.from, r.from + r.size)))
  }
}

/** One hoisted write, as queue.writeBuffer or queue.writeTexture takes it. */
export type HostWrite =
  | { readonly w: 'buffer'; readonly dst: Handle; readonly offset: number; readonly bytes: Uint8Array }
  | { readonly w: 'image'; readonly dst: Handle; readonly level: number; readonly layer: number; readonly x: number; readonly y: number; readonly width: number; readonly height: number; readonly bytes: Uint8Array; readonly bytesPerRow: number }

/**
 * The hoisted writes of a submit, in order. `copy` makes each write's bytes its own (for a held submit, taken at
 * submit time); without it the bytes are views of the memory, to be written at once.
 */
export function hoistedWrites(work: SubmitPlan, bytesOf: BytesOf, copy: boolean): readonly HostWrite[] {
  const out: HostWrite[] = []
  const take = (b: Uint8Array): Uint8Array => (copy ? b.slice() : b)
  for (const l of work.lists) {
    l.plan.uploads.forEach((u, i) => {
      if (!l.hoisted[i]) return
      if (u.u === 'update') {
        out.push({ w: 'buffer', dst: u.dst, offset: u.offset, bytes: u.bytes })
        return
      }
      const src = bytesOf(u.src)
      if (u.u === 'buffer') {
        for (const r of mergeAdjacent(u.regions)) out.push({ w: 'buffer', dst: u.dst, offset: r.to, bytes: take(src.subarray(r.from, r.from + r.size)) })
        return
      }
      for (const r of u.regions) {
        const row = r.width * u.texel
        out.push({ w: 'image', dst: u.dst, level: r.level, layer: r.layer, x: r.x, y: r.y, width: r.width, height: r.height, bytes: take(src.subarray(r.offset, r.offset + r.rowBytes * (r.height - 1) + row)), bytesPerRow: r.rowBytes })
      }
    })
  }
  return out
}

/**
 * Applies a submit's merges in command order into readback memory's device bytes: staged regions row by row from the
 * mapped staging buffers (the bytes between rows never written), copies from the bytes takeBytes() took, updates
 * from the commands' own bytes, zeroes.
 */
export function applyMerges(work: SubmitPlan, staging: readonly Uint8Array[], bytesOf: BytesOf): void {
  for (const m of work.merges) {
    const u = m.use
    const dst = bytesOf(u.dst)
    switch (u.m) {
      case 'buffer':
        u.regions.forEach((r, k) => {
          const s = m.staging[k]
          dst.set(staging[s.buffer].subarray(s.offset, s.offset + r.size), r.to)
        })
        break
      case 'image':
        u.regions.forEach((r, k) => {
          const c = u.copies[u.copyOf[k]]
          const s = m.staging[u.copyOf[k]]
          const row = r.width * u.texel
          const at = s.offset + (r.y - c.y) * s.stride + (r.x - c.x) * u.texel
          for (let y = 0; y < r.height; y++) dst.set(staging[s.buffer].subarray(at + y * s.stride, at + y * s.stride + row), r.offset + y * r.rowBytes)
        })
        break
      case 'copy': {
        const taken = m.taken
        if (taken === null) throw new Error('nightglass plan: a copy into readback memory was merged before its bytes were taken')
        u.regions.forEach((r, k) => dst.set(taken[k], r.to))
        break
      }
      case 'update': dst.set(u.bytes, u.offset); break
      case 'zero': dst.fill(0, u.offset, u.offset + u.size); break
    }
  }
}

// ---------------------------------------------------------------------------------------------------
// Dumps, for golden tests and for reading a plan

/** A hidden block's nonzero words, `word index=hex`. */
function words(bytes: Uint8Array): string {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const out: string[] = []
  for (let i = 0; i < bytes.length / 4; i++) {
    const w = view.getUint32(4 * i, true)
    if (w !== 0) out.push(`${i}=${w.toString(16)}`)
  }
  return out.length === 0 ? 'zero' : out.join(' ')
}

const num = (x: number): string => (Object.is(x, -0) ? '-0' : String(x))
const list = (xs: readonly number[]): string => `[${xs.map(num).join(',')}]`
const move = (m: ImageMove): string => `L${m.from.level}/${m.from.layer} ${m.from.x},${m.from.y} ${m.from.width}x${m.from.height} -> L${m.to.level}/${m.to.layer} ${m.to.x},${m.to.y}`
const texel = (t: TexelCopy): string => `@${t.offset} row ${t.bytesPerRow ?? '-'} L${t.level}/${t.layer} ${t.x},${t.y} ${t.width}x${t.height}`
const bufferRegion = (r: BufferCopy): string => `${r.from}->${r.to} x${r.size}`
const rect = (r: ImageRect): string => `L${r.level}/${r.layer} ${r.x},${r.y} ${r.width}x${r.height}`
const rectEqual = (a: ImageRect, b: ImageRect): boolean => a.level === b.level && a.layer === b.layer && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height

/** A plan as text, one line per op and per piece of data; `name` names a handle. */
export function dumpPlan(plan: ListPlan, name: (h: Handle) => string): string {
  const out: string[] = []
  const variant = (v: PipelineVariant): string => `${name(v.pipeline)}${v.strip === null ? '' : ` ${v.strip}`}`
  const group = (i: number, g: GroupBinding): string => `group ${i} ${g.set === null ? 'empty' : `${name(g.set)}${g.offsets.length === 0 ? '' : ` ${list(g.offsets)}`}`}`
  plan.ops.forEach((op, i) => {
    switch (op.o) {
      case 'render': {
        out.push(`${i} render ${op.pass.width}x${op.pass.height}`)
        op.pass.colors.forEach((c, s) => out.push(c === null ? `  color ${s} none` : `  color ${s} ${name(c.view)} ${c.loadOp}/${c.storeOp}${c.loadOp === 'clear' ? ` ${list(c.clearValue)}` : ''}${c.resolve === null ? '' : ` resolve ${name(c.resolve)}`}`))
        const d = op.pass.depth
        if (d !== null) out.push(d.readOnly ? `  depth ${name(d.view)} read-only` : `  depth ${name(d.view)} ${d.loadOp}/${d.storeOp}${d.loadOp === 'clear' ? ` ${num(d.clearValue)}` : ''}`)
        for (const b of op.checks) out.push(`  check batch ${b}`)
        for (const r of op.body) {
          switch (r.r) {
            case 'pipeline': out.push(`  pipeline ${variant(r.variant)}`); break
            case 'group': out.push(`  ${group(r.index, r.group)}`); break
            case 'hidden': out.push(`  hidden ${r.block < 0 ? 'zero' : r.block}`); break
            case 'vertex': out.push(`  vertex ${r.slot} ${name(r.buffer)} +${r.offset}`); break
            case 'index': out.push(`  index ${name(r.buffer)} ${r.format} +${r.offset}`); break
            case 'viewport': out.push(`  viewport ${list([r.x, r.y, r.width, r.height, r.near, r.far])}`); break
            case 'scissor': out.push(`  scissor ${list([r.x, r.y, r.width, r.height])}`); break
            case 'blend': out.push(`  blend ${list(r.rgba)}`); break
            case 'draw': out.push(`  draw ${r.vertices} ${r.instances} ${r.firstVertex} ${r.firstInstance}`); break
            case 'draw-indexed': out.push(`  draw-indexed ${r.indices} ${r.instances} ${r.firstIndex} ${r.baseVertex} ${r.firstInstance}`); break
            case 'draw-indirect': out.push(`  draw-indirect record ${r.record}${r.indexed ? ' indexed' : ''}`); break
            case 'push': out.push(`  push ${JSON.stringify(r.label)}`); break
            case 'pop': out.push('  pop'); break
          }
        }
        break
      }
      case 'compute':
        out.push(`${i} compute`)
        for (const c of op.body) {
          switch (c.c) {
            case 'pipeline': out.push(`  pipeline ${variant(c.variant)}`); break
            case 'group': out.push(`  ${group(c.index, c.group)}`); break
            case 'hidden': out.push(`  hidden ${c.block < 0 ? 'zero' : c.block}`); break
            case 'dispatch': out.push(`  dispatch ${c.x} ${c.y} ${c.z}`); break
            case 'check': out.push(`  check batch ${c.batch}`); break
            case 'dispatch-indirect': out.push(`  dispatch-indirect record ${c.record}`); break
          }
        }
        break
      case 'copy-bb': out.push(`${i} copy-bb ${name(op.src)} -> ${name(op.dst)} ${op.regions.map(bufferRegion).join(', ')}`); break
      case 'copy-bb-via': out.push(`${i} copy-bb-via ${name(op.buffer)} ${op.chunks.map(bufferRegion).join(', ')}`); break
      case 'copy-bt': out.push(`${i} copy-bt ${name(op.src)} -> ${name(op.dst)} ${op.regions.map(texel).join(', ')}`); break
      case 'copy-tb': out.push(`${i} copy-tb ${name(op.src)} -> ${name(op.dst)}${op.depth ? ' depth-only' : ''} ${op.regions.map(texel).join(', ')}`); break
      case 'copy-tb-via':
        out.push(`${i} copy-tb-via ${name(op.src)} -> ${name(op.dst)} ${op.hop} scratch ${op.scratch.width}x${op.scratch.height}`)
        for (const l of op.levels) out.push(`  level L${l.level}/${l.layer} ${l.width}x${l.height} stride ${l.stride} x${l.size}: ${l.tiles.map(texel).join(', ')}`)
        break
      case 'copy-tt': out.push(`${i} copy-tt ${name(op.src)} -> ${name(op.dst)} ${op.regions.map(move).join(', ')}`); break
      case 'copy-tt-via': out.push(`${i} copy-tt-via ${name(op.image)} ${op.format} scratch ${op.scratch.width}x${op.scratch.height} ${op.tiles.map(move).join(', ')}`); break
      case 'upload': out.push(`${i} upload ${op.use}`); break
      case 'readback': out.push(`${i} readback ${op.merge}`); break
      case 'clear-buffer': out.push(`${i} clear-buffer ${name(op.buffer)} +${op.offset} x${op.size}`); break
      case 'group': out.push(`${i} group ${JSON.stringify(op.label)}`); break
      case 'end-group': out.push(`${i} end-group`); break
    }
  })
  plan.hidden.forEach((h, k) => out.push(`hidden ${k}${h.owned ? ' owned' : ''}: ${words(h.bytes)}`))
  plan.batches.forEach((b, k) => out.push(`batch ${k} ${b.kernel} ${name(b.buffer)} window ${b.window} x${b.size} records ${list(b.records)}`))
  plan.records.forEach((r, k) => out.push(`record ${k} ${r.kind} ${name(r.buffer)} +${r.offset} batch ${r.batch}${r.block >= 0 ? ` block ${r.block}` : ''} ${list(r.words)}`))
  plan.uploads.forEach((u, k) => {
    if (u.u === 'update') out.push(`upload ${k} op ${u.op} update ${name(u.dst)} +${u.offset} x${u.bytes.length}`)
    else if (u.u === 'buffer') out.push(`upload ${k} op ${u.op} buffer ${name(u.src)} -> ${name(u.dst)} ${u.regions.map(bufferRegion).join(', ')}`)
    else out.push(`upload ${k} op ${u.op} image ${name(u.src)} -> ${name(u.dst)} ${u.regions.map((r) => texel(texelCopy(r))).join(', ')}`)
  })
  plan.merges.forEach((m, k) => {
    switch (m.m) {
      case 'buffer': out.push(`merge ${k} buffer ${name(m.src)} -> ${name(m.dst)} ${m.regions.map(bufferRegion).join(', ')}`); break
      case 'image': {
        const copied = m.copies.length === m.regions.length && m.copies.every((c, j) => m.copyOf[j] === j && rectEqual(c, m.regions[j]))
        out.push(`merge ${k} image ${name(m.src)} -> ${name(m.dst)}${m.depth ? ' depth-only' : ''} ${m.regions.map((r) => `@${r.offset} row ${r.rowBytes} L${r.level}/${r.layer} ${r.x},${r.y} ${r.width}x${r.height}`).join(', ')}${copied ? '' : ` copies ${m.copies.map(rect).join(', ')} of ${list(m.copyOf)}`}`)
        break
      }
      case 'copy': out.push(`merge ${k} copy ${name(m.src)} -> ${name(m.dst)} ${m.regions.map(bufferRegion).join(', ')}`); break
      case 'update': out.push(`merge ${k} update ${name(m.dst)} +${m.offset} x${m.bytes.length}`); break
      case 'zero': out.push(`merge ${k} zero ${name(m.dst)} +${m.offset} x${m.size}`); break
    }
  })
  out.push(`touch ${[...plan.firstTouch].map(([h, op]) => `${name(h)}@${op}`).join(' ')}`)
  out.push(`variants ${[...plan.variants].map(variant).join(', ')}`)
  return out.join('\n')
}

/** A submit plan as text: decisions and places, list by list, then pages, staging and merges. */
export function dumpSubmit(work: SubmitPlan, name: (h: Handle) => string): string {
  const out: string[] = []
  const region = (r: WorkRegion): string => `w${r.page}+${r.offset}`
  work.lists.forEach((l, i) => {
    out.push(`list ${i}`)
    l.hoisted.forEach((h, k) => {
      const s = l.staged[k]
      out.push(`  upload ${k} ${h ? 'hoisted' : `staged ${(s ?? []).map(region).join(' ')}`}`)
    })
    l.slots.forEach((s, k) => out.push(`  hidden ${k} slot p${s.page}#${s.slot}`))
    l.records.forEach((r, k) => out.push(`  record ${k} args p${l.args[k].page}+${l.args[k].offset} ${list(r)}`))
    l.checks.forEach((ds, b) => {
      for (const d of ds) out.push(`  batch ${b} ${d.kernel} ${name(d.buffer)} window ${d.window} x${d.size} records ${region(d.records)} first ${d.first} count ${d.count} slot page ${d.slotPage} block ${region(d.hidden)} groups ${d.groups}`)
    })
  })
  work.slotPages.forEach((p, i) => out.push(`slot page ${i} from ${p.from} bytes ${p.bytes.length}`))
  work.workPages.forEach((p, i) => out.push(`work page ${i} size ${p.size} used ${p.bytes.length}`))
  work.staging.forEach((s, i) => out.push(`staging ${i} size ${s}`))
  work.merges.forEach((m, i) => out.push(`merge ${i} list ${m.list} ${m.use.m}${m.staging.length === 0 ? '' : ` ${m.staging.map((s) => `s${s.buffer}+${s.offset}/${s.stride}`).join(' ')}`}`))
  if (work.scratch !== null) out.push(`scratch ${region(work.scratch)} x${work.scratch.size}`)
  return out.join('\n')
}
