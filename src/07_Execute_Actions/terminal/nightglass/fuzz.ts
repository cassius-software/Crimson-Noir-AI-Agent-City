// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It holds the seeded generator that the differential of lowered.test.ts and the browser
 * check's `fuzz-int` scene (src/01_Initialize_World/nightglassScenes.ts, design section 14.3) share: xorshift32, from
 * which every choice of the differential's generators comes, and the integer programs built from it. An integer
 * program is a compute module of straight and branching code over i32, u32 and bool values, scalars and vectors:
 * wrapping arithmetic, division and remainder, shifts, the bit operations, comparisons, choose, casts (f32 input
 * words to integers among them), bit casts, lanes at value-held indices, and reads and writes at value-held indices
 * that clamp. The differential runs each one on interp.ts and, lowered, on its WGSL evaluator; the scene runs the same
 * modules on the reference renderer and on a real GPU. One file, so both hold the same programs.
 * What breaks if it is removed? The differential's generators would have no source of choices, and the `fuzz-int`
 * scene would have no programs, or a copy of them that could drift from what the differential holds.
 *
 * Rules (pinned by lowered.test.ts):
 * - Every choice comes from xorshift32: the same seed gives the same module and the same input words, and two seeds
 *   give different ones.
 * - A program holds only operations the ledger (design section 12.1) calls exact, under control that depends on them
 *   alone: no f32 arithmetic, no f32 comparison, no f32 written out. The f32 input words reach a result only through a
 *   cast to an integer, where a subnormal gives 0 whether or not it is flushed (A13). So its lowered WGSL gives the
 *   reference's words bit for bit, in exact evaluation and with every freedom WGSL leaves taken the wrong way.
 * - Invocation i reads the FUZZ_INPUTS words from i * FUZZ_INPUTS (and words at value-held indices anywhere in the
 *   bound array, clamped), and writes every word of its own record of FUZZ_RESULTS words and nothing else: the record
 *   is the one its global id names, and a value-held word index clamps inside the record's fixed array.
 * - `families` counts the module's own operations of each family. Across the 32 seeds the scene runs, every family
 *   appears, abs of an i32 and casts of the smallest and largest subnormal f32 of each sign among them.
 */
import { arrayOf, lens } from './builder.ts'
import type { LensBuilder, Val } from './builder.ts'
import { scalarOf, vectorOf, widthOf } from './lens.ts'
import type { LensModule, ValueType } from './lens.ts'

/** xorshift32: every choice the generators make comes from here (the air gap bans the host's own source). */
export function xorshift32(seed: number): (n: number) => number {
  let s = (Math.imul(seed, 0x9e3779b1) + 0x7f4a7c15) >>> 0 || 1
  return (n: number): number => {
    s ^= s << 13
    s >>>= 0
    s ^= s >>> 17
    s ^= s << 5
    s >>>= 0
    return s % n
  }
}

/** Invocations of one program: one workgroup. */
export const FUZZ_INVOCATIONS = 4
/** Input words of one invocation: 8 i32, then 8 u32, then 8 f32. */
export const FUZZ_INPUTS = 24
/** Result words of one invocation. */
export const FUZZ_RESULTS = 32

/** The families of operations a program draws from, counted in `families`. */
export const FUZZ_FAMILIES = [
  'arithmetic', 'vector-scalar', 'bitwise', 'shift', 'unary', 'clamp', 'compare', 'choose', 'logic', 'cast', 'float-cast', 'bits', 'build', 'lane', 'dot',
  'clamped-read', 'literal', 'branch', 'clamped-write',
] as const
export type FuzzFamily = (typeof FUZZ_FAMILIES)[number]

export interface IntProgram {
  readonly seed: number
  readonly module: LensModule
  /** FUZZ_INPUTS words per invocation, invocation after invocation: what binding 0 holds, exactly (no more). */
  readonly inputs: Uint32Array
  /** The words binding 1 holds: FUZZ_RESULTS per invocation. */
  readonly words: number
  /** How many operations of each family the module holds. */
  readonly families: Readonly<Record<FuzzFamily, number>>
}

const I_EDGES: readonly number[] = [0, 1, -1, 2, -2, 3, 7, -7, 31, 32, 33, -32, 255, -256, 65536, -65536, 16777217, 0x7fffffff, -0x80000000, -0x7fffffff, 0x40000000]
const U_EDGES: readonly number[] = [0, 1, 2, 3, 31, 32, 33, 64, 255, 256, 0xffff, 0x10000, 0x7fffffff, 0x80000000, 0x80000001, 0xffffffff, 0xfffffffe, 1000]
/**
 * f32 words, as bits: signed zeros, halves and near-integers, the ends of the casts to i32 and u32 (2^31 - 128, 2^31,
 * -2^31, the f32 below -2^31, 2^32 - 256, 2^32), past them (3e9, 1e30), the infinities, NaNs, subnormals and the
 * largest and smallest normals.
 */
const F_EDGES: readonly number[] = [
  0, 0x80000000, 0x3f800000, 0xbf800000, 0x3f000000, 0xbf000000, 0x3fc00000, 0xc0200000, 0x40f80000, 0xc0f80000, 0x3f7fffff, 0xbf7fffff, 0x42c90000,
  0x4effffff, 0x4f000000, 0xcf000000, 0xcf000001, 0x4f7fffff, 0x4f800000, 0x4f32d05e, 0xcf32d05e, 0x7149f2ca, 0xf149f2ca, 0x4b800000, 0xcb800000,
  0x7f800000, 0xff800000, 0x7fc00000, 0xffc00000, 0x7f800001, 1, 0x80000001, 0x007fffff, 0x807fffff, 0x00800000, 0x7f7fffff, 0xff7fffff,
]

const INT_TYPES: readonly ValueType[] = ['i32', 'i32', 'u32', 'u32', 'i32x2', 'i32x3', 'i32x4', 'u32x2', 'u32x3', 'u32x4']
const BOOL_TYPES: readonly ValueType[] = ['bool', 'bool', 'boolx2', 'boolx3', 'boolx4']
const ARITHMETIC = ['add', 'sub', 'mul', 'div', 'rem', 'min', 'max'] as const
const BITWISE = ['and', 'or', 'xor'] as const
const COMPARE = ['eq', 'ne', 'lt', 'le', 'gt', 'ge'] as const
const LANES = 'xyzw'

/** The input words of a program: edges often, else small numbers or any word; f32 words often near the casts' ends. */
function inputWords(seed: number): Uint32Array {
  const r = xorshift32(seed ^ 0x3c6ef372)
  const out = new Uint32Array(FUZZ_INVOCATIONS * FUZZ_INPUTS)
  const any = (): number => ((r(0x10000) << 16) | r(0x10000)) >>> 0
  for (let inv = 0; inv < FUZZ_INVOCATIONS; inv++) {
    for (let j = 0; j < FUZZ_INPUTS; j++) {
      const kind = Math.floor(j / 8)
      let w: number
      if (r(2) === 0) w = (kind === 0 ? I_EDGES[r(I_EDGES.length)] : kind === 1 ? U_EDGES[r(U_EDGES.length)] : F_EDGES[r(F_EDGES.length)]) >>> 0
      else if (kind === 2) w = r(4) === 0 ? any() : ((r(2) << 31) | ((110 + r(50)) << 23) | (r(0x800) << 12) | r(0x1000)) >>> 0
      else w = r(3) === 0 ? (r(64) - 32) >>> 0 : any()
      out[inv * FUZZ_INPUTS + j] = w
    }
  }
  return out
}

/** The integer program of a seed (see the file's head). */
export function intProgram(seed: number): IntProgram {
  const r = xorshift32(seed)
  const pick = <T>(xs: readonly T[]): T => xs[r(xs.length)]
  const families = Object.fromEntries(FUZZ_FAMILIES.map((f) => [f, 0])) as Record<FuzzFamily, number>
  const b: LensBuilder = lens('compute', { group: [FUZZ_INVOCATIONS, 1, 1] })
  const inp = b.storage(0, 0, { w: arrayOf('u32') })
  const out = b.storage(0, 1, { inv: arrayOf({ r: arrayOf('u32', FUZZ_RESULTS) }, FUZZ_INVOCATIONS) }, { writable: true })
  const id = b.pick(b.builtin('global-id'), 'x')
  const base = b.mul(id, FUZZ_INPUTS)
  const word = (j: number): Val => b.read(inp, 'w', b.add(base, j))

  const pools = new Map<ValueType, Val[]>()
  const made: Val[] = []
  const put = (v: Val, family: FuzzFamily | null): Val => {
    const p = pools.get(v.t)
    if (p === undefined) pools.set(v.t, [v])
    else p.push(v)
    made.push(v)
    if (family !== null) families[family]++
    return v
  }
  const floats: Val[] = []
  for (let j = 0; j < 8; j++) put(b.bits(word(j), 'i32'), null)
  for (let j = 0; j < 8; j++) put(word(8 + j), null)
  for (let j = 0; j < 8; j++) floats.push(b.bits(word(16 + j), 'f32'))

  /** A value of a type: one already made, mostly, else one built from scalars. */
  const want = (t: ValueType): Val => {
    const p = pools.get(t)
    if (p !== undefined && p.length > 0 && (r(4) !== 0 || (widthOf(t) === 1 && scalarOf(t) !== 'bool'))) return pick(p)
    const n = widthOf(t)
    const k = scalarOf(t)
    if (n === 1) return put(b.binary(pick(COMPARE), want('i32'), want('i32')), 'compare')
    return put(b.make(t, ...Array.from({ length: n }, () => want(k))), 'build')
  }
  const kindOf = (t: ValueType): 'i32' | 'u32' => scalarOf(t) as 'i32' | 'u32'

  const step = (): void => {
    switch (r(16)) {
      case 0:
      case 1: {
        const t = pick(INT_TYPES)
        const fn = pick(ARITHMETIC)
        if (widthOf(t) > 1 && r(3) === 0 && fn !== 'min' && fn !== 'max') {
          put(r(2) === 0 ? b.binary(fn, want(t), want(kindOf(t))) : b.binary(fn, want(kindOf(t)), want(t)), 'vector-scalar')
        } else {
          put(b.binary(fn, want(t), want(t)), 'arithmetic')
        }
        break
      }
      case 2: {
        const t = r(4) === 0 ? pick(BOOL_TYPES) : pick(INT_TYPES)
        put(b.binary(pick(BITWISE), want(t), want(t)), 'bitwise')
        break
      }
      case 3: {
        const t = pick(INT_TYPES)
        const counts = vectorOf('u32', widthOf(t))
        const count = r(3) === 0 ? b.lit(counts, ...Array.from({ length: widthOf(t) }, () => pick([0, 1, 5, 31, 32, 33, 63, 64, 100]))) : want(counts)
        put(b.binary(pick(['shl', 'shr'] as const), want(t), count), 'shift')
        break
      }
      case 4: {
        const t = pick(INT_TYPES)
        const fns = kindOf(t) === 'i32' ? (['abs', 'bitnot', 'neg', 'sign'] as const) : (['abs', 'bitnot'] as const)
        put(b.unary(pick(fns), want(t)), 'unary')
        break
      }
      case 5: {
        const t = pick(INT_TYPES)
        put(b.clamp(want(t), want(t), want(t)), 'clamp')
        break
      }
      case 6: {
        const t = pick(INT_TYPES)
        put(b.binary(pick(COMPARE), want(t), want(t)), 'compare')
        break
      }
      case 7: {
        const t = r(4) === 0 ? pick(BOOL_TYPES) : pick(INT_TYPES)
        const n = widthOf(t)
        const cond = n > 1 && r(2) === 0 ? want(vectorOf('bool', n)) : want('bool')
        put(b.choose(cond, want(t), want(t)), 'choose')
        break
      }
      case 8: {
        const t = pick(BOOL_TYPES)
        const n = widthOf(t)
        switch (r(5)) {
          case 0: put(b.land(want(t), want(t)), 'logic'); break
          case 1: put(b.lor(want(t), want(t)), 'logic'); break
          case 2: put(b.not(want(t)), 'logic'); break
          case 3: put(b.binary(pick(['eq', 'ne'] as const), want(t), want(t)), 'logic'); break
          default: put(n > 1 ? b.unary(pick(['any', 'all'] as const), want(t)) : b.not(want(t)), 'logic')
        }
        break
      }
      case 9: {
        const t = pick(INT_TYPES)
        const n = widthOf(t)
        switch (r(3)) {
          case 0: put(b.cast(want(t), vectorOf(kindOf(t) === 'i32' ? 'u32' : 'i32', n)), 'cast'); break
          case 1: put(b.cast(want(t), vectorOf('bool', n)), 'cast'); break
          default: put(b.cast(want(vectorOf('bool', n)), t), 'cast')
        }
        break
      }
      case 10: {
        const t = pick(INT_TYPES)
        const n = widthOf(t)
        const f = n === 1 ? pick(floats) : b.make(vectorOf('f32', n), ...Array.from({ length: n }, () => pick(floats)))
        put(b.cast(f, t), 'float-cast')
        break
      }
      case 11: {
        const t = pick(INT_TYPES)
        put(b.bits(want(t), vectorOf(kindOf(t) === 'i32' ? 'u32' : 'i32', widthOf(t))), 'bits')
        break
      }
      case 12: {
        const t = pick(INT_TYPES.filter((x) => widthOf(x) > 1))
        const v = want(t)
        if (r(2) === 0) put(b.lane(v, want(pick(['i32', 'u32'] as const))), 'lane')
        else put(b.pick(v, Array.from({ length: 1 + r(4) }, () => LANES[r(widthOf(t))]).join('')), 'build')
        break
      }
      case 13: {
        if (r(2) === 0) {
          const t = pick(INT_TYPES.filter((x) => widthOf(x) > 1))
          put(b.dot(want(t), want(t)), 'dot')
        } else {
          put(b.read(inp, 'w', want(pick(['i32', 'u32'] as const))), 'clamped-read')
        }
        break
      }
      case 14: {
        const t = pick(['i32', 'u32'] as const)
        put(b.lit(t, t === 'i32' ? pick(I_EDGES) : pick(U_EDGES)), 'literal')
        break
      }
      default: {
        // A branch on a value: each side sets one variable from values made before it.
        const t = pick(INT_TYPES)
        const v = b.var(t, want(t))
        const cond = want('bool')
        const x = want(t)
        const y = want(t)
        const yes = pick(ARITHMETIC)
        const no = pick(BITWISE)
        b.if(cond, () => b.set(v, b.binary(yes, x, y)), () => {
          if (r(3) !== 0) b.set(v, b.binary(no, x, y))
        })
        put(b.get(v), 'branch')
      }
    }
  }
  const steps = 24 + r(40)
  for (let s = 0; s < steps; s++) step()

  /** One u32 word of a value: a lane of a vector, the bits of an i32, 0 or 1 for a bool. */
  const asWord = (v: Val, lane: number): Val => {
    const n = widthOf(v.t)
    const one = n === 1 ? v : b.pick(v, LANES[lane % n])
    const k = scalarOf(v.t)
    return k === 'u32' ? one : k === 'i32' ? b.bits(one, 'u32') : b.cast(one, 'u32')
  }
  // Every word of the record, from the values made last; then a few words at value-held indices, which clamp.
  for (let k = 0; k < FUZZ_RESULTS; k++) {
    const v = k < made.length ? made[made.length - 1 - k] : pick(made)
    b.write(out, ['inv', id, 'r', k], asWord(v, r(4)))
  }
  const late = 1 + r(3)
  for (let k = 0; k < late; k++) {
    b.write(out, ['inv', id, 'r', want(pick(['i32', 'u32'] as const))], asWord(pick(made), r(4)))
    families['clamped-write']++
  }
  return Object.freeze({ seed, module: b.finish(), inputs: inputWords(seed), words: FUZZ_INVOCATIONS * FUZZ_RESULTS, families: Object.freeze(families) })
}
