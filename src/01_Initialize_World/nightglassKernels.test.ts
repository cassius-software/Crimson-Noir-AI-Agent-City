// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It proves the indirect check kernels (nightglassKernels.ts) with the reference renderer as
 * the oracle, through Nightglass's public API only. Over about 2,000 fuzzed indirect draws and dispatches (numbers in
 * range, past a vertex-rate or an instance-rate buffer, past the index buffer, sums that would overflow u32, a first
 * instance other than 0, zero counts, negative base vertices, counts past a lowered `groups`), with each draw's record
 * made by the planner (nightglassPlan.ts drawRecord) from the vertex layouts and buffers bound at it:
 * - the two kernels, run as compute pipelines on softBackend(), write exactly what indirectVerdict() says, word for
 *   word, and nothing else;
 * - indirectVerdict() keeps a command exactly when the core would have accepted the equivalent direct command
 *   (recorded on the same device, inside a try) and its first instance is 0;
 * - and the reference renderer itself, running each indirect draw and dispatch, draws or dispatches exactly the ones
 *   indirectVerdict() keeps.
 * What breaks if it is removed? The GPU back end could draw an indirect draw the reference renderer skips, skip one it
 * draws, or read past an index buffer on a phone, and no test in Node would say so.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { arrayOf, createInstance, isFault, lens, softBackend, toWgsl, verify } from '../07_Execute_Actions/terminal/nightglass/index.ts'
import type {
  BindingLayout, BindingSet, Buffer, BufferUse, CommandArena, CommandList, ComputePipeline, Device, LensModule, Queue, RenderPipeline, VertexBufferLayout, View,
} from '../07_Execute_Actions/terminal/nightglass/index.ts'
import {
  ARGUMENT_WORDS, FLAG, KERNEL_CONSTANTS, KERNEL_GROUP, KERNEL_LAYOUT, KERNEL_WGSL, RECORD, RECORD_BYTES, RECORD_WORDS, checkDispatches, checkDraws, indirectVerdict,
} from './nightglassKernels.ts'
import type { Verdict } from './nightglassKernels.ts'
import { drawRecord } from './nightglassPlan.ts'
import type { DrawState } from './nightglassPlan.ts'

// ---------------------------------------------------------------------------------------------------
// The bench

const KIND = Object.freeze({ device: 0, images: 1, upload: 2, readback: 3 })
/** The device's `groups`, lowered so that every dispatch the oracle runs stays small. */
const GROUPS = 5
/** What the slot buffer holds before a kernel runs: a word no kernel writes is still this. */
const SENTINEL = 0xa5a5a5a5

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

/** A device on the reference renderer, with `groups` lowered, and the chores of a test. Checks are off: no barriers. */
class Bench {
  readonly device: Device
  readonly queue: Queue
  private readonly arena: CommandArena

  constructor() {
    const instance = createInstance({ app: 'kernel tests', backends: [softBackend()], checks: false })
    this.device = instance.open(instance.adapters()[0], { limits: { groups: GROUPS } })
    this.queue = this.device.queue(0, 0)
    this.arena = this.device.createCommandArena()
  }

  buffer(size: number, use: readonly BufferUse[], kind: number = KIND.device): Buffer {
    const b = this.device.createBuffer({ size, use })
    const memory = this.device.allocate({ size: this.device.needs(b).size, kind })
    this.device.bind(b, memory, 0)
    return b
  }

  submit(record: (l: CommandList) => void): void {
    const l = this.arena.allocate()
    l.begin({ once: true })
    record(l)
    l.end()
    const fence = this.device.createFence()
    this.queue.submit([{ lists: [l] }], fence)
    assert.ok(fence.signalled)
  }

  /** Writes words into a device buffer (it needs `copy-dst`), 64 KiB per update. */
  fill(b: Buffer, words: Uint32Array, at = 0): void {
    const bytes = new Uint8Array(words.buffer, words.byteOffset, words.byteLength)
    this.submit((l) => {
      for (let o = 0; o < bytes.length; o += 65536) l.updateBuffer(b, at + o, bytes.subarray(o, Math.min(bytes.length, o + 65536)))
    })
  }

  /** A device buffer's words, read back through readback memory (it needs `copy-src`). */
  read(b: Buffer): Uint32Array {
    const rb = this.buffer(b.size, ['copy-dst'], KIND.readback)
    this.submit((l) => l.copyBuffer(b, rb, [{ from: 0, to: 0, size: b.size }]))
    const memory = rb.memory as NonNullable<Buffer['memory']>
    memory.invalidate()
    const out = new Uint32Array(memory.map().slice().buffer)
    rb.destroy()
    memory.destroy()
    return out
  }

  set(layout: BindingLayout, writes: Parameters<BindingSet['write']>[0]): BindingSet {
    const s = this.device.createBindingPool({ sets: 1 }).allocate(layout)
    s.write(writes)
    return s
  }
}

// ---------------------------------------------------------------------------------------------------
// The kernels on the reference renderer

/** Runs a kernel over records (in dispatches of `chunks`, each [first, count]) and returns the slot buffer's words. */
function runKernel(bench: Bench, module: LensModule, window: Uint32Array, records: readonly (readonly number[])[], slotWords: number, chunks: readonly (readonly [number, number])[]): Uint32Array {
  const L = bench.device.createBindingLayout(KERNEL_LAYOUT)
  const layout = bench.device.createPipelineLayout({ sets: [L], constants: KERNEL_CONSTANTS })
  const pipe = bench.device.createComputePipeline({ layout, lens: bench.device.createLens(module) })
  const win = bench.buffer(window.byteLength, ['storage', 'copy-dst'])
  const rec = bench.buffer(Math.max(4, records.length * RECORD_BYTES), ['storage', 'copy-dst'])
  const out = bench.buffer(slotWords * 4, ['storage', 'copy-src', 'copy-dst'])
  bench.fill(win, window)
  bench.fill(rec, Uint32Array.from(records.flat()))
  bench.fill(out, new Uint32Array(slotWords).fill(SENTINEL))
  const set = bench.set(L, [{ binding: 0, buffer: win }, { binding: 1, buffer: rec }, { binding: 2, buffer: out }])
  bench.submit((l) => {
    l.bindPipeline(pipe)
    l.bindSets(layout, 0, [set])
    for (const [first, count] of chunks) {
      l.setConstants(layout, 0, new Uint32Array([first, count]))
      l.dispatch(Math.ceil(count / KERNEL_GROUP))
    }
  })
  return bench.read(out)
}

/** Chunks over n records: a single one, a dispatch of a partial workgroup, and dispatches of several workgroups. */
function chunksOf(n: number): (readonly [number, number])[] {
  const out: (readonly [number, number])[] = []
  let at = 0
  const sizes = [1, 37, 64, 65, 300, 1]
  for (let i = 0; at < n; i++) {
    const count = Math.min(sizes[i % sizes.length], n - at)
    out.push([at, count])
    at += count
  }
  return out
}

/** Checks a kernel's slot words against the verdicts: each record's words and base, and the sentinel everywhere else. */
function checkSlots(slots: Uint32Array, verdicts: readonly Verdict[], outOf: (r: number) => number, baseOf: (r: number) => number): void {
  const written = new Map<number, number>()
  verdicts.forEach((v, r) => {
    v.words.forEach((w, k) => written.set(outOf(r) + k, w >>> 0))
    if (v.base !== null) written.set(baseOf(r), v.base >>> 0)
  })
  for (let i = 0; i < slots.length; i++) {
    const want = written.get(i) ?? SENTINEL
    if (slots[i] !== want) assert.fail(`slot word ${i}: the kernel wrote ${slots[i].toString(16)}, the verdict says ${want.toString(16)}`)
  }
}

// ---------------------------------------------------------------------------------------------------
// Fuzzed cases

/** A vertex layout of float attributes only, which a lens input reads as the type of the same name. */
interface FloatLayout extends VertexBufferLayout {
  readonly attributes: readonly { readonly slot: number, readonly format: 'f32' | 'f32x2' | 'f32x3' | 'f32x4', readonly offset: number }[]
}

/** Vertex layouts the draws are fuzzed over (f32 formats only), each with a pipeline on the bench. */
const LAYOUTS: readonly (readonly FloatLayout[])[] = [
  [{ stride: 16, attributes: [{ slot: 0, format: 'f32x4', offset: 0 }] }],
  [{ stride: 12, attributes: [{ slot: 0, format: 'f32x3', offset: 0 }] }, { stride: 8, rate: 'instance', attributes: [{ slot: 1, format: 'f32x2', offset: 0 }] }],
  [{ stride: 0, attributes: [{ slot: 0, format: 'f32', offset: 4 }] }, { stride: 16, rate: 'instance', attributes: [{ slot: 1, format: 'f32x4', offset: 0 }] }],
  [{ stride: 32, attributes: [{ slot: 0, format: 'f32x4', offset: 0 }, { slot: 1, format: 'f32x2', offset: 24 }] }, { stride: 8, attributes: [{ slot: 2, format: 'f32x2', offset: 0 }] }],
  [],
  [{ stride: 0, rate: 'instance', attributes: [{ slot: 0, format: 'f32x2', offset: 8 }] }],
  [{ stride: 20, attributes: [{ slot: 0, format: 'f32', offset: 16 }] }, { stride: 12, rate: 'instance', attributes: [{ slot: 1, format: 'f32x3', offset: 0 }] }, { stride: 4, rate: 'instance', attributes: [{ slot: 2, format: 'f32', offset: 0 }] }],
  [{ stride: 64, attributes: [] }, { stride: 16, attributes: [{ slot: 0, format: 'f32x4', offset: 0 }] }],
]

/** Sizes of the pool's vertex and index buffers. */
const POOL = [4, 8, 16, 24, 40, 64, 100, 128, 256, 1024]

/**
 * A vertex lens that reads every attribute (multiplied by 0: the pool's bytes are zero) and puts vertex index & 3 at a
 * corner of a square around the picture, so that any three consecutive indices make a triangle covering pixels.
 */
function drawVertex(layouts: readonly FloatLayout[]): LensModule {
  const b = lens('vertex')
  const k = b.and(b.builtin('vertex-index'), b.u32(3))
  let x = b.choose(b.lor(b.eq(k, b.u32(1)), b.eq(k, b.u32(2))), b.f32(4), b.f32(-4))
  const y = b.choose(b.ge(k, b.u32(2)), b.f32(4), b.f32(-4))
  for (const l of layouts) {
    for (const a of l.attributes) {
      const v = b.input(a.slot, a.format)
      x = b.add(x, b.mul(a.format === 'f32' ? v : b.pick(v, 'x'), b.f32(0)))
    }
  }
  b.position(b.make('f32x4', x, y, b.f32(0), b.f32(1)))
  return b.finish()
}

/** A fragment lens that marks word `c` (an inline constant) of a storage block: the draw drew. */
function markFragment(): LensModule {
  const b = lens('fragment')
  const k = b.constants({ c: 'u32' })
  const s = b.storage(0, 0, { w: arrayOf('u32') }, { writable: true })
  b.write(s, ['w', b.read(k, 'c')], b.u32(1))
  b.out(b.output(0, 'f32x4'), b.lit('f32x4', 1, 1, 1, 1))
  return b.finish()
}

/** A compute lens of one invocation per workgroup that marks word `c` of a storage block: the dispatch ran. */
function markCompute(): LensModule {
  const b = lens('compute', { group: [1, 1, 1] })
  const k = b.constants({ c: 'u32' })
  const s = b.storage(0, 0, { w: arrayOf('u32') }, { writable: true })
  b.write(s, ['w', b.read(k, 'c')], b.u32(1))
  return b.finish()
}

interface DrawCase {
  readonly indexed: boolean
  readonly layout: number
  /** Per buffer slot: the pool buffer and the bind offset. */
  readonly bound: readonly { readonly buffer: number; readonly offset: number }[]
  readonly index: { readonly buffer: number; readonly offset: number; readonly type: 'u16' | 'u32' }
  /** The command's numbers: 4 words, or 5 for an indexed draw (its base vertex as u32 bits). */
  readonly args: readonly number[]
  readonly why: string
}

const U32 = 0x100000000

/** About `n` fuzzed draws, in the categories of the head of the file. */
function fuzzDraws(n: number, rnd: () => number): DrawCase[] {
  const int = (k: number): number => Math.floor(rnd() * k)
  const pick = <T>(xs: readonly T[]): T => xs[int(xs.length)]
  const out: DrawCase[] = []
  for (let i = 0; i < n; i++) {
    const layout = int(LAYOUTS.length)
    const bound = LAYOUTS[layout].map(() => {
      const buffer = int(POOL.length)
      return { buffer, offset: 4 * int(POOL[buffer] / 4 + 1) }
    })
    const type = rnd() < 0.5 ? 'u16' as const : 'u32' as const
    const ib = int(POOL.length)
    const index = { buffer: ib, offset: (type === 'u16' ? 2 : 4) * int(POOL[ib] / (type === 'u16' ? 2 : 4) + 1), type }
    const indexed = rnd() < 0.45
    const rec = drawRecord(stateOf({ indexed, layout, bound, index, args: [], why: '' }), indexed, 0)
    const maxV = rec[RECORD.maxV]
    const maxI = rec[RECORD.maxI]
    const cap = rec[RECORD.cap]
    const flags = rec[RECORD.flags]
    // The last vertex (or index position) the draw may reach: none past its buffer's limit, 60 when nothing limits it.
    const top = indexed ? cap - 1 : flags & FLAG.vNone ? -1 : flags & FLAG.vLimited ? maxV : 60
    const why = pick(['in range', 'in range', 'past the vertices or indices', 'past the instances', 'overflow', 'first instance', 'zero', 'negative base', 'wild'])
    let count = 1 + int(5)
    let first = int(Math.max(0, top) + 1)
    let inst = 1 + int(3)
    let fi = 0
    switch (why) {
      case 'in range':
        first = int(Math.min(Math.max(0, top), 10) + 1)
        count = top < first ? int(2) : 1 + int(Math.min(top - first + 1, 30))
        inst = flags & FLAG.iLimited ? 1 + int(Math.min(maxI, 3) + 1) : 1 + int(4)
        break
      case 'past the vertices or indices':
        first = int(top + 2)
        count = top - first + 2 + int(3)
        break
      case 'past the instances':
        inst = maxI + 1 + int(3)
        break
      case 'overflow':
        first = pick([U32 - 1, U32 - 2, U32 - 16, 0x80000000, top + 1, top])
        count = pick([U32 - 1, 0x80000000, U32 - first, U32 - first + 1, 2, 3])
        if (rnd() < 0.5) inst = pick([U32 - 1, 0x80000000, maxI + 2])
        break
      case 'first instance':
        fi = pick([1, 2, U32 - 1, 0x80000000])
        break
      case 'zero':
        if (rnd() < 0.5) count = 0
        else inst = 0
        if (rnd() < 0.3) first = pick([U32 - 1, top + 5])
        break
      case 'wild':
        count = int(U32)
        first = int(U32)
        inst = int(U32)
        fi = rnd() < 0.8 ? 0 : int(U32)
        break
    }
    const base = why === 'negative base' ? pick([-1, -2, -3, -1000, -0x80000000, -(first + 1)]) : int(9) - 2
    const args = indexed ? [count, inst, first, base >>> 0, fi] : [count, inst, first, fi]
    out.push({ indexed, layout, bound, index, args: args.map((x) => x >>> 0), why })
  }
  return out
}

/** The planner's view of a case's bound state. */
function stateOf(c: DrawCase): DrawState {
  const buffers = LAYOUTS[c.layout].map((l) => ({ stride: l.stride, rate: l.rate ?? 'vertex', attributes: l.attributes }))
  return { buffers, room: c.bound.map((b) => POOL[b.buffer] - b.offset), indices: c.indexed ? { room: POOL[c.index.buffer] - c.index.offset, type: c.index.type } : null }
}

interface DispatchCase {
  readonly args: readonly number[]
  readonly why: string
}

function fuzzDispatches(n: number, rnd: () => number): DispatchCase[] {
  const int = (k: number): number => Math.floor(rnd() * k)
  const pick = <T>(xs: readonly T[]): T => xs[int(xs.length)]
  const out: DispatchCase[] = []
  for (let i = 0; i < n; i++) {
    const why = pick(['in range', 'past groups', 'zero', 'wild'])
    const one = (): number => {
      switch (why) {
        case 'in range': return 1 + int(GROUPS)
        case 'past groups': return rnd() < 0.5 ? GROUPS + int(3) : int(GROUPS + 1)
        case 'zero': return rnd() < 0.5 ? 0 : int(GROUPS + 2)
        default: return pick([int(U32), U32 - 1, 0x80000000, GROUPS, GROUPS + 1, 65535, 65536])
      }
    }
    out.push({ args: [one(), one(), one()], why })
  }
  return out
}

// ---------------------------------------------------------------------------------------------------
// The tests

test('the kernels are Lens compute modules of 64 invocations the core accepts, with the resources and constants the record format names', () => {
  for (const make of [checkDraws, checkDispatches]) {
    const m = make()
    assert.doesNotThrow(() => verify(m))
    assert.equal(m.stage, 'compute')
    assert.deepEqual(m.group, [KERNEL_GROUP, 1, 1])
    const blocks = m.resources.filter((r) => r.kind !== 'constants')
    assert.deepEqual(blocks.map((r) => [r.set, r.binding, r.kind, r.kind === 'storage' ? r.writable : null]), [[0, 0, 'storage', false], [0, 1, 'storage', false], [0, 2, 'storage', true]])
    // The WGSL access of each block is its layout entry's: read, read, read_write.
    blocks.forEach((r, i) => assert.equal(KERNEL_WGSL.storage[m.resources.indexOf(r)], KERNEL_LAYOUT.entries[i].kind === 'storage' ? 'read_write' : 'read'))
    const out = toWgsl(m, KERNEL_WGSL)
    assert.match(out.code, /@compute @workgroup_size\(64, 1, 1\) fn ng_compute/)
    assert.match(out.code, /var<storage, read_write> r2: array<u32>;/)
    assert.equal(toWgsl(make(), KERNEL_WGSL).code, out.code, 'deterministic')
  }
  assert.equal(RECORD_WORDS, 8)
  assert.equal(RECORD_BYTES, 32)
  assert.deepEqual(ARGUMENT_WORDS, { draw: 4, indexed: 5, dispatch: 3 })
  assert.deepEqual(KERNEL_CONSTANTS, { size: 8, stages: ['compute'] })
})

test('indirectVerdict on hand-worked records: the reference renderer\'s skip rules, in u32 arithmetic that cannot overflow', () => {
  const rec = (flags: number, maxV: number, maxI: number, cap: number, src = 0): number[] => [src, flags, maxV, maxI, cap, 0, 0, 0]
  const vL = FLAG.vLimited
  // A vertex buffer holding elements 0 to 9: a draw of 10 from 0 fits, 10 from 1 does not; 0 vertices always fit.
  assert.deepEqual(indirectVerdict(rec(vL, 9, 0, 0), [10, 1, 0, 0]), { keep: true, words: [10, 1, 0, 0], base: null })
  assert.deepEqual(indirectVerdict(rec(vL, 9, 0, 0), [10, 1, 1, 0]), { keep: false, words: [0, 0, 0, 0], base: null })
  assert.equal(indirectVerdict(rec(vL, 9, 0, 0), [0, 1, 0xffffffff, 0]).keep, true)
  // first + count - 1 would wrap: refused, not wrapped into range.
  assert.equal(indirectVerdict(rec(vL, 9, 0, 0), [0xffffffff, 1, 2, 0]).keep, false)
  assert.equal(indirectVerdict(rec(vL, 0xfffffffe, 0, 0), [2, 1, 0xfffffffe, 0]).keep, false)
  // No element at all, and no limit (stride 0, or no vertex-rate attribute).
  assert.equal(indirectVerdict(rec(FLAG.vNone, 0, 0, 0), [1, 1, 0, 0]).keep, false)
  assert.equal(indirectVerdict(rec(FLAG.vNone, 0, 0, 0), [0, 1, 0, 0]).keep, true)
  assert.equal(indirectVerdict(rec(0, 0, 0, 0), [0xffffffff, 0xffffffff, 0xffffffff, 0]).keep, true)
  // Instances: the range from 0; a first instance other than 0 skips even an empty draw.
  assert.equal(indirectVerdict(rec(FLAG.iLimited, 0, 3, 0), [3, 4, 0, 0]).keep, true)
  assert.equal(indirectVerdict(rec(FLAG.iLimited, 0, 3, 0), [3, 5, 0, 0]).keep, false)
  assert.equal(indirectVerdict(rec(FLAG.iNone, 0, 0, 0), [3, 0, 0, 0]).keep, true)
  assert.equal(indirectVerdict(rec(0, 0, 0, 0), [0, 0, 0, 1]).keep, false)
  // Indexed: cap indices past the offset; the base vertex is carried (any i32) and written to baseWord.
  const ix = FLAG.indexed
  assert.deepEqual(indirectVerdict(rec(ix, 0, 0, 6), [3, 1, 3, 0xffffffff, 0]), { keep: true, words: [3, 1, 3, 0xffffffff, 0], base: 0xffffffff })
  assert.deepEqual(indirectVerdict(rec(ix, 0, 0, 6), [3, 1, 4, 5, 0]), { keep: false, words: [0, 0, 0, 0, 0], base: 0 })
  assert.equal(indirectVerdict(rec(ix, 0, 0, 0), [1, 1, 0, 0, 0]).keep, false, 'an empty index buffer holds no index')
  assert.equal(indirectVerdict(rec(ix, 0, 0, 0), [0, 1, 0xffffffff, 0, 0]).keep, true)
  assert.equal(indirectVerdict(rec(ix | vL | FLAG.vNone, 0, 0, 6), [3, 1, 0, 0, 0]).keep, true, 'an indexed draw\'s vertex range is not checked')
  // Dispatch: every count at most cap.
  const d = FLAG.dispatch
  assert.deepEqual(indirectVerdict(rec(d, 0, 0, 5), [5, 0, 1]), { keep: true, words: [5, 0, 1], base: null })
  assert.deepEqual(indirectVerdict(rec(d, 0, 0, 5), [6, 1, 1]), { keep: false, words: [0, 0, 0], base: null })
  // The window is read as Lens reads an array without a length: clamped to its last element.
  assert.deepEqual(indirectVerdict(rec(d, 0, 0, 9, 1), [7, 2, 3]).words, [2, 3, 3])
  assert.deepEqual(indirectVerdict(rec(d, 0, 0, 9, 100), [7, 2, 3]).words, [3, 3, 3])
  assert.deepEqual(indirectVerdict(rec(d, 0, 0, 9), []).words, [0, 0, 0])
})

test('the kernels on the reference renderer write exactly what indirectVerdict says; indirectVerdict keeps exactly what the core accepts; the renderer draws and dispatches exactly what it keeps', () => {
  const rnd = xorshift(0x1d1ec7)
  const draws = fuzzDraws(1500, rnd)
  const dispatches = fuzzDispatches(500, rnd)
  const bench = new Bench()

  // The window: each command's numbers at its own word offset, then a few records whose numbers run off its end.
  const words: number[] = []
  const src: number[] = []
  for (const c of [...draws.map((d) => d.args), ...dispatches.map((d) => d.args)]) {
    src.push(words.length)
    words.push(...c, int32(rnd))
  }
  const window = Uint32Array.from(words)
  const tail = [window.length - 1, window.length - 3, window.length, window.length + 1000]

  // The draw kernel: records from the planner, each one's eight output words at 8 r, its base at a word of its own.
  const drawRecords = draws.map((c, r) => {
    const w = [...drawRecord(stateOf(c), c.indexed, src[r])]
    w[RECORD.out] = 8 * r
    w[RECORD.baseWord] = 8 * (draws.length + tail.length) + r
    return w
  })
  tail.forEach((s, k) => {
    const r = draws.length + k
    drawRecords.push([s, k % 2 === 0 ? FLAG.indexed : 0, 3, 3, 7, 8 * r, 8 * (draws.length + tail.length) + r, 0])
  })
  const drawSlots = runKernel(bench, checkDraws(), window, drawRecords, 9 * (draws.length + tail.length), chunksOf(drawRecords.length))
  const drawVerdicts = drawRecords.map((rec) => indirectVerdict(rec, window))
  checkSlots(drawSlots, drawVerdicts, (r) => drawRecords[r][RECORD.out], (r) => drawRecords[r][RECORD.baseWord])

  // The dispatch kernel: the device's groups as cap; the back end runs it with count 1, here in chunks too.
  const dispatchRecords = dispatches.map((_, i) => [src[draws.length + i], FLAG.dispatch, 0, 0, GROUPS, 8 * i, 0, 0])
  tail.forEach((s, k) => dispatchRecords.push([s, FLAG.dispatch, 0, 0, GROUPS, 8 * (dispatches.length + k), 0, 0]))
  const dispatchSlots = runKernel(bench, checkDispatches(), window, dispatchRecords, 8 * dispatchRecords.length, chunksOf(dispatchRecords.length))
  const dispatchVerdicts = dispatchRecords.map((rec) => indirectVerdict(rec, window))
  checkSlots(dispatchSlots, dispatchVerdicts, (r) => 8 * r, () => -1)

  // The core as oracle: the equivalent direct command, recorded inside a try on the same device.
  // Vertex buffers hold zeros. Index buffers count up from 0 in their index type, so any three consecutive positions
  // name three consecutive vertices, whose indices & 3 differ whatever the base vertex adds (u32 arithmetic wraps).
  const pool = POOL.map((size) => bench.buffer(size, ['vertex']))
  const indexPool = (['u16', 'u32'] as const).map((type) => POOL.map((size) => {
    const b = bench.buffer(size, ['index', 'copy-dst'])
    const counting = type === 'u16' ? Uint16Array.from({ length: size / 2 }, (_, k) => k) : Uint32Array.from({ length: size / 4 }, (_, k) => k)
    bench.fill(b, new Uint32Array(counting.buffer))
    return b
  }))
  const marks = bench.buffer(4 * (draws.length + dispatches.length), ['storage', 'copy-src', 'copy-dst'])
  bench.fill(marks, new Uint32Array(draws.length + dispatches.length))
  const ML = bench.device.createBindingLayout({ entries: [{ binding: 0, kind: 'storage', stages: ['fragment', 'compute'] }] })
  const markSet = bench.set(ML, [{ binding: 0, buffer: marks }])
  const playout = bench.device.createPipelineLayout({ sets: [ML], constants: { size: 4, stages: ['fragment', 'compute'] } })
  const frag = bench.device.createLens(markFragment())
  const pipes: RenderPipeline[] = LAYOUTS.map((buffers) => bench.device.createRenderPipeline({
    layout: playout,
    vertex: { lens: bench.device.createLens(drawVertex(buffers)), buffers },
    fragment: { lens: frag, outputs: [{ format: 'rgba8' }] },
  }))
  const cpipe: ComputePipeline = bench.device.createComputePipeline({ layout: playout, lens: bench.device.createLens(markCompute()) })
  const image = bench.device.createImage({ format: 'rgba8', width: 4, height: 4, use: ['color'] })
  const imem = bench.device.allocate({ size: bench.device.needs(image).size, kind: KIND.images })
  bench.device.bind(image, imem, 0)
  const view: View = bench.device.createView(image)
  const bindDraw = (l: CommandList, c: DrawCase): void => {
    l.bindPipeline(pipes[c.layout])
    l.bindSets(playout, 0, [markSet])
    if (c.bound.length > 0) l.bindVertices(0, c.bound.map((b) => ({ buffer: pool[b.buffer], offset: b.offset })))
    l.bindIndices(indexPool[c.index.type === 'u16' ? 0 : 1][c.index.buffer], c.index.offset, c.index.type)
  }
  const accepted: boolean[] = []
  {
    const arena = bench.device.createCommandArena()
    const l = arena.allocate()
    l.begin()
    l.beginPass({ colors: [{ view, load: 'clear', store: 'keep' }] })
    for (const c of draws) {
      bindDraw(l, c)
      const [count, inst, first] = c.args
      try {
        if (c.indexed) l.drawIndexed(count, inst, first, c.args[3] | 0, c.args[4])
        else l.draw(count, inst, first, c.args[3])
        accepted.push(true)
      } catch (e) {
        if (!isFault(e)) throw e
        accepted.push(false)
      }
    }
    l.endPass()
    l.bindPipeline(cpipe)
    l.bindSets(playout, 0, [markSet])
    for (const c of dispatches) {
      try {
        l.dispatch(c.args[0], c.args[1], c.args[2])
        accepted.push(true)
      } catch (e) {
        if (!isFault(e)) throw e
        accepted.push(false)
      }
    }
    l.end()
    arena.destroy()
  }
  const firstInstanceOf = (c: DrawCase): number => c.args[c.indexed ? 4 : 3]
  draws.forEach((c, r) => {
    const want = firstInstanceOf(c) === 0 && accepted[r]
    if (drawVerdicts[r].keep !== want) assert.fail(`draw ${r} (${c.why}, ${c.indexed ? 'indexed' : 'plain'} layout ${c.layout}, numbers ${c.args.join(' ')}): the verdict keeps ${drawVerdicts[r].keep}, the core ${want}`)
  })
  dispatches.forEach((c, i) => {
    if (dispatchVerdicts[i].keep !== accepted[draws.length + i]) assert.fail(`dispatch ${i} (${c.args.join(' ')}): the verdict keeps ${dispatchVerdicts[i].keep}, the core ${accepted[draws.length + i]}`)
  })

  // The renderer itself, on the indirect commands: a draw drew (marked its word) exactly when it is kept and makes a
  // triangle of some instance; a dispatch ran exactly when it is kept and has a workgroup. Kept draws too large for a
  // test are left to the two checks above.
  const indirect = bench.buffer(window.byteLength, ['indirect', 'copy-dst'])
  bench.fill(indirect, window)
  const small = (r: number): boolean => {
    const [count, inst] = draws[r].args
    return !drawVerdicts[r].keep || count < 3 || inst === 0 || (count <= 48 && inst <= 4)
  }
  const ran = draws.map((_, r) => r).filter(small)
  for (let at = 0; at < ran.length; at += 250) {
    bench.submit((l) => {
      l.beginPass({ colors: [{ view, load: 'clear', store: 'keep' }] })
      for (const r of ran.slice(at, at + 250)) {
        const c = draws[r]
        bindDraw(l, c)
        l.setConstants(playout, 0, new Uint32Array([r]))
        if (c.indexed) l.drawIndexedIndirect(indirect, 4 * src[r])
        else l.drawIndirect(indirect, 4 * src[r])
      }
      l.endPass()
    })
  }
  bench.submit((l) => {
    l.bindPipeline(cpipe)
    l.bindSets(playout, 0, [markSet])
    dispatches.forEach((_, i) => {
      l.setConstants(playout, 0, new Uint32Array([draws.length + i]))
      l.dispatchIndirect(indirect, 4 * src[draws.length + i])
    })
  })
  const marked = bench.read(marks)
  let drew = 0
  for (const r of ran) {
    const [count, inst] = draws[r].args
    const want = drawVerdicts[r].keep && count >= 3 && inst >= 1
    if ((marked[r] === 1) !== want) assert.fail(`draw ${r} (${draws[r].why}, numbers ${draws[r].args.join(' ')}): the renderer ${marked[r] === 1 ? 'drew' : 'did not draw'}, the verdict keeps ${drawVerdicts[r].keep}`)
    if (want) drew++
  }
  let dispatched = 0
  dispatches.forEach((c, i) => {
    const want = dispatchVerdicts[i].keep && c.args.every((x) => x > 0)
    if ((marked[draws.length + i] === 1) !== want) assert.fail(`dispatch ${i} (${c.args.join(' ')}): the renderer ${want ? 'did not run' : 'ran'}`)
    if (want) dispatched++
  })

  // Every category was met, with both outcomes where it has two.
  const kept = drawVerdicts.slice(0, draws.length).filter((v) => v.keep).length
  assert.ok(kept > 300 && kept < draws.length - 300, `${kept} of ${draws.length} draws kept`)
  for (const why of ['in range', 'past the vertices or indices', 'past the instances', 'overflow', 'first instance', 'zero', 'negative base', 'wild']) {
    assert.ok(draws.filter((c) => c.why === why).length > 50, why)
  }
  assert.ok(draws.some((c, r) => c.why === 'negative base' && c.indexed && drawVerdicts[r].keep), 'a kept draw with a negative base vertex')
  assert.ok(ran.length > 1000 && drew > 150, `${ran.length} draws run on the renderer, ${drew} drew`)
  assert.ok(dispatched > 50 && dispatched < 400, `${dispatched} of ${dispatches.length} dispatches ran`)
})

/** A random u32 word to put between commands' numbers in the window. */
function int32(rnd: () => number): number {
  return Math.floor(rnd() * U32) >>> 0
}

test('the kernels keep their numbers past a window\'s edge as the planner binds it: a check reads the app\'s buffer only through the window', () => {
  // The planner's window always holds the numbers it checks (a 256-aligned start at or below them, at most 128 MiB,
  // ending at the buffer's end or past the numbers). A record's src past the window would read clamped words; this pins
  // that the kernel's reads go through binding 0 alone, so a window that starts at an offset reads the right words.
  const bench = new Bench()
  const buffer = new Uint32Array(256)
  for (let i = 0; i < buffer.length; i++) buffer[i] = i
  const window = buffer.subarray(64)
  const records = [[3, FLAG.dispatch, 0, 0, 1000, 0, 0, 0], [0, FLAG.dispatch, 0, 0, 1000, 8, 0, 0]]
  const slots = runKernel(bench, checkDispatches(), window.slice(), records, 16, [[0, 2]])
  assert.deepEqual([...slots.subarray(0, 3)], [67, 68, 69])
  assert.deepEqual([...slots.subarray(8, 11)], [64, 65, 66])
  assert.deepEqual(records.map((r) => indirectVerdict(r, window).words), [[67, 68, 69], [64, 65, 66]])
})
