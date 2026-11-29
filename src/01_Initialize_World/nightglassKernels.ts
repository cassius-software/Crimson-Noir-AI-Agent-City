// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It holds the two kernels that check indirect work on the GPU before WebGPU runs it, and
 * their mirror on the CPU. The reference renderer reads an indirect draw's or dispatch's numbers when it runs the
 * command and skips the ones the same direct command would have been refused for (a vertex or instance range past a
 * vertex buffer, an index range past the index buffer, a first instance other than 0, more workgroups along an axis
 * than the device's `groups`). WebGPU would draw them, or read past a buffer. So the GPU back end runs a check kernel
 * that reads the app's numbers and writes checked ones (the same numbers, or zeros for a skipped command, which
 * WebGPU accepts and draws nothing for) into a slot page, and WebGPU draws from those. The kernels are written in Lens
 * with the folder's own builder and lowered by the same toWgsl as any app's shader, so the reference renderer can run
 * them too: nightglassKernels.test.ts runs them on softBackend() over thousands of argument sets and holds them to
 * indirectVerdict(), and indirectVerdict() to the reference renderer's own skips.
 * What breaks if it is removed? The GPU back end could not run an indirect draw or dispatch the way the reference
 * does: a skipped draw would be drawn, an index range past its buffer would read whatever WebGPU's robustness gives,
 * and a dispatch past `groups` would run.
 *
 * THE RECORD. The planner (nightglassPlan.ts) writes one record of RECORD_WORDS u32 words for each indirect command,
 * from the state bound at that command and the opened device's limits:
 *   0 src       word offset of the command's numbers in the window (binding 0)
 *   1 flags     bit 0 indexed, bit 1 dispatch, bit 2 vLimited, bit 3 vNone, bit 4 iLimited, bit 5 iNone
 *   2 maxV      the last whole element every vertex-rate attribute holds (with vLimited)
 *   3 maxI      the same for the instance-rate attributes (with iLimited)
 *   4 cap       indexed: the indices the index buffer holds past its offset; dispatch: the device's `groups`
 *   5 out       word offset in the slot page (binding 2) where the checked numbers go (eight words reserved)
 *   6 baseWord  indexed: word offset of the draw's own hidden slot's `base`, which the kernel writes
 *   7           0
 * vLimited: some vertex-rate attribute has a stride other than 0 and holds at least one element; vNone: some
 * vertex-rate attribute holds no element. iLimited and iNone say the same of the instance-rate attributes.
 *
 * THE RULE, in u32 arithmetic that cannot overflow:
 *   fit(first, n, max, limited, none) = n == 0 || (!none && (!limited || (first <= max && n - 1 <= max - first)))
 *   draw (count, instances, first, firstInstance):
 *     keep = firstInstance == 0 && fit(first, count, maxV, vLimited, vNone) && fit(0, instances, maxI, iLimited, iNone)
 *   indexed (count, instances, firstIndex, base, firstInstance):
 *     keep = firstInstance == 0 && fit(firstIndex, count, cap - 1, true, cap == 0) && fit(0, instances, maxI, iLimited, iNone)
 *   dispatch (x, y, z): keep = x <= cap && y <= cap && z <= cap
 * A kept draw writes its four numbers (five for an indexed one, whose base also goes to baseWord) with the first
 * instance 0; a skipped one writes zeros in the same words (and 0 to baseWord). A dispatch writes its three counts,
 * or zeros. Nothing else is written.
 *
 * Rules (pinned by nightglassKernels.test.ts):
 * - Both kernels are compute modules of 64 invocations along x. Set 0 holds three storage blocks of one array of u32
 *   without a length (binding 0 the window of the app's buffer, read only; binding 1 the records, read only; binding 2
 *   the slot page, written), and the inline constants are `{ first: u32, count: u32 }`: invocation i handles record
 *   first + i when i < count, and returns otherwise.
 * - indirectVerdict() computes exactly what a kernel writes for one record, word for word, in the same u32 arithmetic,
 *   reading the window as Lens reads an array without a length (an index past the end reads the last element, and an
 *   empty window reads 0).
 */
import { arrayOf, lens } from '../07_Execute_Actions/terminal/nightglass/index.ts'
import type { BindingLayoutInfo, LensBuilder, LensModule, Stage, Val, WgslOptions } from '../07_Execute_Actions/terminal/nightglass/index.ts'

/** Words of one check record. */
export const RECORD_WORDS = 8
/** Bytes of one check record. */
export const RECORD_BYTES = RECORD_WORDS * 4
/** Where each field sits in a record (see the head of the file). */
export const RECORD = Object.freeze({ src: 0, flags: 1, maxV: 2, maxI: 3, cap: 4, out: 5, baseWord: 6 })
/** The bits of a record's flags word. */
export const FLAG = Object.freeze({ indexed: 1, dispatch: 2, vLimited: 4, vNone: 8, iLimited: 16, iNone: 32 })
/** Invocations of one kernel workgroup (along x). */
export const KERNEL_GROUP = 64
/** Words of the numbers each kind of indirect command reads: a draw 4, an indexed draw 5, a dispatch 3. */
export const ARGUMENT_WORDS = Object.freeze({ draw: 4, indexed: 5, dispatch: 3 })

/** The binding layout of the kernels' set 0: the window, the records, and the slot page they write. */
export const KERNEL_LAYOUT: BindingLayoutInfo = Object.freeze({
  entries: Object.freeze([
    Object.freeze({ binding: 0, kind: 'storage-read' as const, stages: Object.freeze(['compute'] as Stage[]) }),
    Object.freeze({ binding: 1, kind: 'storage-read' as const, stages: Object.freeze(['compute'] as Stage[]) }),
    Object.freeze({ binding: 2, kind: 'storage' as const, stages: Object.freeze(['compute'] as Stage[]) }),
  ]),
  label: 'nightglass check kernels',
})
/** The kernels' inline constants: `first` and `count`, eight bytes read by the compute stage. */
export const KERNEL_CONSTANTS: { readonly size: number; readonly stages: readonly Stage[] } = Object.freeze({ size: 8, stages: Object.freeze(['compute'] as Stage[]) })
/** The options toWgsl lowers both kernels with: the access of each storage block follows KERNEL_LAYOUT's entries. */
export const KERNEL_WGSL: WgslOptions = Object.freeze({
  storage: Object.freeze(['read', 'read', 'read_write', null] as const),
  outputs: Object.freeze([]),
  vertexRate: 0,
  live: null,
  arithmetic: 'native',
})

/** What a kernel writes for one record: the checked numbers at `out`, and for an indexed draw the base at `baseWord`. */
export interface Verdict {
  readonly keep: boolean
  /** The words written from `out` on: 4 for a draw, 5 for an indexed draw, 3 for a dispatch. */
  readonly words: readonly number[]
  /** The word written at `baseWord`: an indexed draw's base vertex (as u32 bits), or 0 when skipped; null otherwise. */
  readonly base: number | null
}

/** The resources and the record's fields, as both kernels begin. */
interface Start {
  readonly b: LensBuilder
  readonly out: ReturnType<LensBuilder['storage']>
  readonly field: (k: number) => Val
  readonly arg: (k: number) => Val
}

/** Declares the kernel's resources in KERNEL_LAYOUT's order, returns early past `count`, and reads its record. */
function start(): Start {
  const b = lens('compute', { group: [KERNEL_GROUP, 1, 1] })
  const win = b.storage(0, 0, { w: arrayOf('u32') })
  const rec = b.storage(0, 1, { r: arrayOf('u32') })
  const out = b.storage(0, 2, { w: arrayOf('u32') }, { writable: true })
  const k = b.constants({ first: 'u32', count: 'u32' })
  const i = b.pick(b.builtin('global-id'), 'x')
  b.if(b.ge(i, b.read(k, 'count')), () => b.return())
  const at = b.mul(b.add(b.read(k, 'first'), i), RECORD_WORDS)
  const field = (n: number): Val => b.read(rec, 'r', b.add(at, n))
  const src = field(RECORD.src)
  const arg = (n: number): Val => b.read(win, 'w', b.add(src, n))
  return { b, out, field, arg }
}

/** fit(first, n, max, limited, none) of the head of the file, as Lens instructions. */
function fit(b: LensBuilder, first: Val | number, n: Val, max: Val, limited: Val | boolean, none: Val): Val {
  const inside = b.land(b.le(first, max), b.le(b.sub(n, 1), b.sub(max, first)))
  return b.lor(b.eq(n, 0), b.land(b.not(none), b.lor(b.not(limited), inside)))
}

/** The kernel that checks a batch of indirect draws, indexed or not (one record per invocation). */
export function checkDraws(): LensModule {
  const { b, out, field, arg } = start()
  const flags = field(RECORD.flags)
  const bit = (f: number): Val => b.ne(b.and(flags, f), 0)
  const indexed = bit(FLAG.indexed)
  const maxV = field(RECORD.maxV)
  const maxI = field(RECORD.maxI)
  const cap = field(RECORD.cap)
  const to = field(RECORD.out)
  const a = [0, 1, 2, 3, 4].map(arg)
  const instances = fit(b, 0, a[1], maxI, bit(FLAG.iLimited), bit(FLAG.iNone))
  const plain = b.land(b.eq(a[3], 0), b.land(fit(b, a[2], a[0], maxV, bit(FLAG.vLimited), bit(FLAG.vNone)), instances))
  const indices = b.land(b.eq(a[4], 0), b.land(fit(b, a[2], a[0], b.sub(cap, 1), true, b.eq(cap, 0)), instances))
  const keep = b.choose(indexed, indices, plain)
  const put = (k: number, v: Val | number): void => b.write(out, ['w', b.add(to, k)], b.choose(keep, v, 0))
  put(0, a[0])
  put(1, a[1])
  put(2, a[2])
  // Word 3 is an indexed draw's base vertex, or a plain draw's first instance, which a kept plain draw has as 0.
  put(3, a[3])
  b.if(indexed, () => {
    b.write(out, ['w', b.add(to, 4)], b.u32(0))
    b.write(out, ['w', field(RECORD.baseWord)], b.choose(keep, a[3], 0))
  })
  return b.finish()
}

/** The kernel that checks one indirect dispatch (count 1: the record of the dispatch that follows it). */
export function checkDispatches(): LensModule {
  const { b, out, field, arg } = start()
  const cap = field(RECORD.cap)
  const to = field(RECORD.out)
  const a = [0, 1, 2].map(arg)
  const keep = b.land(b.le(a[0], cap), b.land(b.le(a[1], cap), b.le(a[2], cap)))
  a.forEach((v, k) => b.write(out, ['w', b.add(to, k)], b.choose(keep, v, 0)))
  return b.finish()
}

/** u32 subtraction, wrapping as the kernels' does. */
const sub = (x: number, y: number): number => (x - y) >>> 0

/** fit() of the head of the file, in the kernels' u32 arithmetic. */
function fits(first: number, n: number, max: number, limited: boolean, none: boolean): boolean {
  return n === 0 || (!none && (!limited || (first <= max && sub(n, 1) <= sub(max, first))))
}

/**
 * What a kernel writes for one record, given the window's words (see the head of the file). The record's flags say
 * which kernel handles it: bit 1 the dispatch kernel, otherwise the draw kernel.
 */
export function indirectVerdict(record: ArrayLike<number>, window: ArrayLike<number>): Verdict {
  const w = (k: number): number => (record[k] ?? 0) >>> 0
  const n = window.length
  const src = w(RECORD.src)
  // An array without a length is read at an index clamped into the elements held, and as 0 when none are.
  const arg = (k: number): number => (n === 0 ? 0 : window[Math.min((src + k) >>> 0, n - 1)] >>> 0)
  const flags = w(RECORD.flags)
  const cap = w(RECORD.cap)
  if ((flags & FLAG.dispatch) !== 0) {
    const a = [arg(0), arg(1), arg(2)]
    const keep = a[0] <= cap && a[1] <= cap && a[2] <= cap
    return { keep, words: a.map((v) => (keep ? v : 0)), base: null }
  }
  const a = [arg(0), arg(1), arg(2), arg(3), arg(4)]
  const bit = (f: number): boolean => (flags & f) !== 0
  const indexed = bit(FLAG.indexed)
  const instances = fits(0, a[1], w(RECORD.maxI), bit(FLAG.iLimited), bit(FLAG.iNone))
  const keep = indexed
    ? a[4] === 0 && fits(a[2], a[0], sub(cap, 1), true, cap === 0) && instances
    : a[3] === 0 && fits(a[2], a[0], w(RECORD.maxV), bit(FLAG.vLimited), bit(FLAG.vNone)) && instances
  const words = [a[0], a[1], a[2], indexed ? a[3] : 0].map((v) => (keep ? v : 0))
  if (!indexed) return { keep, words, base: null }
  return { keep, words: [...words, 0], base: keep ? a[3] : 0 }
}
