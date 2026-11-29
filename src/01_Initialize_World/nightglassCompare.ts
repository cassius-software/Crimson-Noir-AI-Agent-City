// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is how the browser check decides whether the GPU drew what the reference renderer
 * drew. The scenes (nightglassScenes.ts) run once on the reference renderer in Node and once on the WebGPU back end
 * in a page; each run hands back a SceneOutput (pictures with their format and size, and words with a class for each
 * word). This file holds that shape, its byte form (a u32 length, a JSON header, then the raw bytes, which is what
 * the page POSTs to the loopback server), and the pure comparisons the check applies, as design section 14.4 defines
 * them:
 * - compareImage(ref, gpu, tol): every channel within the picture's class (u8:k, f16:k, f32:rel,abs, depth16:k,
 *   depth32:abs, or exact bytes); pixels that are not form the outliers, which must all lie in the edge mask (pixels
 *   whose 3 x 3 neighbourhood in the reference spans more than 4 x the class in some channel, grown by one pixel),
 *   number at most `tol.edge` of all pixels and at most 25 % of the mask. A grid scene gives `edge` 0, so coverage is
 *   exact there.
 * - compareWords(ref, gpu, classes): per word, `exact` (bitwise, so -0 differs from +0), `nan` (any NaN), `ulp:k`,
 *   `abs:e`, `chain:k` (A9), `fma` (A11), `sub` (A13) and `acc:<fn>` (A12, WGSL's own accuracy bound).
 * - WGSL_ACCURACY: the f32 column of WGSL's accuracy table for the functions Lens lowers to the GPU's own (A12),
 *   as intervals of the results WGSL allows at given inputs; "inherited" bounds are composed by interval arithmetic.
 * What breaks if it is removed? The check would have no rule for "close enough": every picture would have to match
 * the reference bit for bit, which no GPU's rasteriser, blend unit or library functions promise, or the tolerances
 * would be loose everywhere and hide real faults at the edges of the rules.
 *
 * Rules (pinned by nightglassScenes.test.ts):
 * - Everything here is pure: no Nightglass device, no GPU, no clock. The page may import it, and so may Node.
 * - Units are the format's own: 8-bit steps for unorm and sRGB, half-float steps for f16, depth16 steps, numbers for
 *   32-bit floats and depth32f, and the stored bits for `exact` (so -0 and +0 differ there).
 * - WGSL_ACCURACY transcribes the WGSL specification's table "Accuracy of Concrete Floating Point Expressions" (its
 *   f32 column). Where WGSL gives no bound (sin beyond [-pi, pi], an exp that overflows, atan2 with a zero or
 *   unbounded argument, a divisor outside [2^-126, 2^126]) it returns null and the word is not compared, whatever the
 *   GPU's word holds (an infinity or a NaN included). "Correctly rounded" is WGSL's: the exact result when it is an
 *   f32, else either f32 neighbour of it. ULP is WGSL's too (ulpOf): the smallest gap between f32 values a <= x <= b,
 *   so the gap below at a power of two; a k-ULP bound over an interval that holds a power of two reaches as far as the
 *   results just past it do.
 */
import { FORMATS } from '../07_Execute_Actions/terminal/nightglass/index.ts'
import type { Format } from '../07_Execute_Actions/terminal/nightglass/index.ts'

// ---------------------------------------------------------------------------------------------------
// What a scene hands back

/** A picture a scene read back: tight rows of the format's texels (width x texel bytes each), top row first. */
export interface ScenePicture {
  readonly name: string
  readonly format: Format
  readonly width: number
  readonly height: number
  readonly bytes: Uint8Array
}

/** The functions WGSL_ACCURACY bounds (A12). */
export type AccFn = 'sqrt' | 'rsqrt' | 'exp' | 'exp2' | 'log' | 'log2' | 'sin' | 'cos' | 'tan' | 'asin' | 'acos' | 'atan' | 'atan2' | 'pow' | 'length' | 'normalize' | 'distance'

/**
 * How one word is compared (design section 14.4). Float classes read the words as f32 bits.
 * - `exact`: bitwise equal. `nan`: both NaN, whatever the payload.
 * - `ulp`: within k units in the last place. `abs`: within e.
 * - `chain`: within (k + 1) 2^-23 sum, where `sum` is the sum of the absolute values of the terms (A9).
 * - `fma`: within ulp(r) + 2^-24 abs(ab), where `ab` is the exact product of the first two operands, and ulp(r) is
 *   the larger gap around r (A11).
 * - `sub`: equal to the reference, or a zero where the reference is subnormal, or equal to word `alt` of the
 *   reference (the same operation with its subnormal inputs flushed to zero), or a zero where that one is subnormal
 *   (A13). `alt` -1: none.
 * - `acc`: inside WGSL_ACCURACY[fn](x, lane) (A12); not compared where that is null.
 */
export type WordClass =
  | { readonly c: 'exact' }
  | { readonly c: 'nan' }
  | { readonly c: 'ulp'; readonly k: number }
  | { readonly c: 'abs'; readonly e: number }
  | { readonly c: 'chain'; readonly k: number; readonly sum: number }
  | { readonly c: 'fma'; readonly ab: number }
  | { readonly c: 'sub'; readonly alt: number }
  | { readonly c: 'acc'; readonly fn: AccFn; readonly x: readonly number[]; readonly lane?: number }

/** Words a scene read back (u32 each; floats as their bits), with one class per word. */
export interface SceneWords {
  readonly name: string
  readonly words: Uint32Array
  readonly classes: readonly WordClass[]
}

/** Everything one run of a scene hands back. */
export interface SceneOutput {
  readonly pictures: readonly ScenePicture[]
  readonly words: readonly SceneWords[]
}

// ---------------------------------------------------------------------------------------------------
// The byte form: a u32 length (little-endian), a JSON header of that many bytes, then the raw bytes

/** Numbers JSON cannot carry (NaN, the infinities, -0), as strings the header reviver turns back. */
const SPECIAL: { readonly [token: string]: number } = Object.freeze({ '#NaN': Number.NaN, '#Infinity': Infinity, '#-Infinity': -Infinity, '#-0': -0 })

function replacer(_key: string, v: unknown): unknown {
  if (typeof v !== 'number') return v
  if (Number.isNaN(v)) return '#NaN'
  if (v === Infinity) return '#Infinity'
  if (v === -Infinity) return '#-Infinity'
  if (Object.is(v, -0)) return '#-0'
  return v
}

function reviver(_key: string, v: unknown): unknown {
  return typeof v === 'string' && Object.hasOwn(SPECIAL, v) ? SPECIAL[v] : v
}

interface Header {
  readonly pictures: readonly { readonly name: string; readonly format: Format; readonly width: number; readonly height: number; readonly bytes: number }[]
  readonly words: readonly { readonly name: string; readonly count: number; readonly classes: readonly WordClass[] }[]
}

/** A scene's output as one byte string: what the page POSTs, and what unpackOutput reads back. */
export function packOutput(out: SceneOutput): Uint8Array {
  const header: Header = {
    pictures: out.pictures.map((p) => ({ name: p.name, format: p.format, width: p.width, height: p.height, bytes: p.bytes.length })),
    words: out.words.map((w) => ({ name: w.name, count: w.words.length, classes: w.classes })),
  }
  const json = new TextEncoder().encode(JSON.stringify(header, replacer))
  const raw = out.pictures.reduce((n, p) => n + p.bytes.length, 0) + out.words.reduce((n, w) => n + w.words.length * 4, 0)
  const all = new Uint8Array(4 + json.length + raw)
  const view = new DataView(all.buffer)
  view.setUint32(0, json.length, true)
  all.set(json, 4)
  let at = 4 + json.length
  for (const p of out.pictures) {
    all.set(p.bytes, at)
    at += p.bytes.length
  }
  for (const w of out.words) {
    for (let i = 0; i < w.words.length; i++) view.setUint32(at + i * 4, w.words[i], true)
    at += w.words.length * 4
  }
  return all
}

/** The SceneOutput packOutput made; throws a plain Error on bytes that are not one. */
export function unpackOutput(bytes: Uint8Array): SceneOutput {
  if (bytes.length < 4) throw new Error('scene output: fewer than 4 bytes')
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const n = view.getUint32(0, true)
  if (4 + n > bytes.length) throw new Error(`scene output: a header of ${n} bytes runs past the ${bytes.length} bytes`)
  const header = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + n)), reviver) as Header
  if (!Array.isArray(header.pictures) || !Array.isArray(header.words)) throw new Error('scene output: the header lists no pictures or words')
  let at = 4 + n
  const take = (len: number): Uint8Array => {
    if (!Number.isSafeInteger(len) || len < 0 || at + len > bytes.length) throw new Error('scene output: the raw bytes are shorter than the header says')
    const out = bytes.slice(at, at + len)
    at += len
    return out
  }
  const pictures = header.pictures.map((p) => ({ name: p.name, format: p.format, width: p.width, height: p.height, bytes: take(p.bytes) }))
  const words = header.words.map((w) => {
    const raw = take(w.count * 4)
    const v = new DataView(raw.buffer)
    const out = new Uint32Array(w.count)
    for (let i = 0; i < w.count; i++) out[i] = v.getUint32(i * 4, true)
    return { name: w.name, words: out, classes: w.classes }
  })
  if (at !== bytes.length) throw new Error(`scene output: ${bytes.length - at} bytes follow what the header lists`)
  return { pictures, words }
}

// ---------------------------------------------------------------------------------------------------
// Pictures

/**
 * A picture's per-pixel class (design section 14.4): `u8` 8-bit steps (unorm and sRGB formats), `f16` half-float
 * steps, `f32` abs(g - r) <= max(rel abs(r), abs) (32-bit float formats), `depth16` steps, `depth32` abs(g - r) <= abs,
 * and `exact`: the stored bits of every channel, for any format (integers, and floats where -0 and +0 must differ).
 */
export type PixelClass =
  | { readonly c: 'exact' }
  | { readonly c: 'u8'; readonly k: number }
  | { readonly c: 'f16'; readonly k: number }
  | { readonly c: 'f32'; readonly rel: number; readonly abs: number }
  | { readonly c: 'depth16'; readonly k: number }
  | { readonly c: 'depth32'; readonly abs: number }

/** What a picture is compared by. */
export interface ImageTolerance {
  readonly cls: PixelClass
  /** The most outliers may be, as a share of all pixels, all inside the edge mask: 0.01 (0.02 with four samples), or 0 on a grid scene. */
  readonly edge: number
  /** The `lod` scene's allowance: up to `share` of all pixels may differ by at most `within` units anywhere (one level step). */
  readonly steps?: { readonly within: number; readonly share: number }
}

/** The outliers may be at most this share of the edge mask. */
export const MASK_SHARE = 0.25

export interface ImageVerdict {
  readonly ok: boolean
  readonly pixels: number
  /** Pixels with a channel outside the class (those `steps` allows not counted). */
  readonly outliers: number
  /** Outliers outside the edge mask (any one fails). */
  readonly outside: number
  /** Pixels in the edge mask. */
  readonly mask: number
  /** Pixels `steps` allowed. */
  readonly stepped: number
  /** The largest difference of any channel, in the class's units (Infinity for a NaN against a number). */
  readonly max: number
  /** The first outlier, row by row. */
  readonly at: readonly [number, number] | null
  /** Why it fails, in words; '' when it passes. */
  readonly why: string
}

/** A picture's channels in the class's units, pixel by pixel. */
function unitsOf(p: ScenePicture, cls: PixelClass): Float64Array | string {
  const f = FORMATS[p.format]
  const n = p.width * p.height * f.channels
  if (p.bytes.length !== p.width * p.height * f.bytes) return `${p.name} holds ${p.bytes.length} bytes, not ${p.width} x ${p.height} texels of ${p.format}`
  const view = new DataView(p.bytes.buffer, p.bytes.byteOffset, p.bytes.byteLength)
  const out = new Float64Array(n)
  const fits =
    cls.c === 'exact' ||
    (cls.c === 'u8' && f.kind === 'unorm' && f.channelBytes === 1) ||
    (cls.c === 'f16' && f.kind === 'float' && f.channelBytes === 2) ||
    (cls.c === 'f32' && f.kind === 'float' && f.channelBytes === 4) ||
    (cls.c === 'depth16' && p.format === 'depth16') ||
    (cls.c === 'depth32' && p.format === 'depth32f')
  if (!fits) return `the class ${cls.c} does not read ${p.format}`
  for (let i = 0; i < n; i++) {
    const at = i * f.channelBytes
    if (cls.c === 'f32' || cls.c === 'depth32') out[i] = view.getFloat32(at, true)
    else if (cls.c === 'f16') {
      const h = view.getUint16(at, true)
      const mag = h & 0x7fff
      out[i] = mag > 0x7c00 ? Number.NaN : h & 0x8000 ? -mag : mag
    } else if (f.channelBytes === 1) out[i] = view.getUint8(at)
    else if (f.channelBytes === 2) out[i] = view.getUint16(at, true)
    else out[i] = view.getUint32(at, true)
  }
  return out
}

/** The class's bound at a reference value (for the edge mask, at the larger magnitude of a neighbourhood). */
function boundAt(cls: PixelClass, magnitude: number): number {
  switch (cls.c) {
    case 'exact': return 0
    case 'u8': case 'f16': case 'depth16': return cls.k
    case 'f32': return Math.max(cls.rel * magnitude, cls.abs)
    case 'depth32': return cls.abs
  }
}

/** How far a GPU channel is from the reference's, in units; Infinity for a NaN against a number, 0 for two NaNs. */
function distance(r: number, g: number): number {
  if (Number.isNaN(r) || Number.isNaN(g)) return Number.isNaN(r) && Number.isNaN(g) ? 0 : Infinity
  if (r === g) return 0
  return Math.abs(g - r)
}

/** The edge mask: pixels whose 3 x 3 neighbourhood in the reference spans more than 4 x the class, grown by one pixel. */
function edgeMask(ref: Float64Array, w: number, h: number, ch: number, cls: PixelClass): Uint8Array {
  const seed = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      for (let c = 0; c < ch && seed[y * w + x] === 0; c++) {
        let lo = Infinity
        let hi = -Infinity
        let nans = 0
        let count = 0
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const xx = x + dx
            const yy = y + dy
            if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue
            const v = ref[(yy * w + xx) * ch + c]
            count++
            if (Number.isNaN(v)) nans++
            else {
              lo = Math.min(lo, v)
              hi = Math.max(hi, v)
            }
          }
        }
        if (nans > 0 && nans < count) seed[y * w + x] = 1
        else if (nans === 0 && hi - lo > 4 * boundAt(cls, Math.max(Math.abs(lo), Math.abs(hi)))) seed[y * w + x] = 1
      }
    }
  }
  const mask = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (seed[y * w + x] === 0) continue
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx
          const yy = y + dy
          if (xx >= 0 && yy >= 0 && xx < w && yy < h) mask[yy * w + xx] = 1
        }
      }
    }
  }
  return mask
}

const classWords = (cls: PixelClass): string => {
  switch (cls.c) {
    case 'exact': return 'exact'
    case 'u8': case 'f16': case 'depth16': return `${cls.c}:${cls.k}`
    case 'f32': return `f32:${cls.rel},${cls.abs}`
    case 'depth32': return `depth32:${cls.abs}`
  }
}

/** Compares a GPU picture with the reference's (see the head of the file). Pure. */
export function compareImage(ref: ScenePicture, gpu: ScenePicture, tol: ImageTolerance): ImageVerdict {
  const pixels = ref.width * ref.height
  const fail = (why: string): ImageVerdict => ({ ok: false, pixels, outliers: 0, outside: 0, mask: 0, stepped: 0, max: Infinity, at: null, why })
  if (gpu.format !== ref.format || gpu.width !== ref.width || gpu.height !== ref.height) {
    return fail(`the GPU's ${gpu.name} is ${gpu.width} x ${gpu.height} ${gpu.format}, the reference's ${ref.width} x ${ref.height} ${ref.format}`)
  }
  const r = unitsOf(ref, tol.cls)
  if (typeof r === 'string') return fail(r)
  const g = unitsOf(gpu, tol.cls)
  if (typeof g === 'string') return fail(g)
  const ch = FORMATS[ref.format].channels
  const w = ref.width
  const mask = edgeMask(r, w, ref.height, ch, tol.cls)
  let maskCount = 0
  for (const m of mask) maskCount += m
  let outliers = 0
  let outside = 0
  let stepped = 0
  let max = 0
  let at: [number, number] | null = null
  for (let i = 0; i < pixels; i++) {
    let worst = 0
    let close = true
    for (let c = 0; c < ch; c++) {
      const rv = r[i * ch + c]
      const d = distance(rv, g[i * ch + c])
      worst = Math.max(worst, d)
      // A NaN reference has no magnitude: its bound is the class's floor, so NaN passes NaN (d 0) and nothing else.
      if (d > boundAt(tol.cls, Number.isNaN(rv) ? 0 : Math.abs(rv))) close = false
    }
    max = Math.max(max, worst)
    if (close) continue
    if (tol.steps !== undefined && worst <= tol.steps.within) {
      stepped++
      continue
    }
    outliers++
    if (mask[i] === 0) outside++
    at ??= [i % w, Math.floor(i / w)]
  }
  const whys: string[] = []
  const where = at === null ? '' : `, at ${at[0]},${at[1]}`
  if (outside > 0) whys.push(`${outside} px over ${classWords(tol.cls)} outside the edge mask (max ${max}${where})`)
  if (outliers > tol.edge * pixels) whys.push(`${outliers} px over ${classWords(tol.cls)}, more than ${tol.edge * 100} % of ${pixels} (max ${max}${where})`)
  if (outliers > MASK_SHARE * maskCount) whys.push(`${outliers} px over ${classWords(tol.cls)}, more than ${MASK_SHARE * 100} % of the ${maskCount} px edge mask`)
  if (tol.steps !== undefined && stepped > tol.steps.share * pixels) whys.push(`${stepped} px within one level step, more than ${tol.steps.share * 100} % of ${pixels}`)
  return { ok: whys.length === 0, pixels, outliers, outside, mask: maskCount, stepped, max, at, why: whys.join('; ') }
}

// ---------------------------------------------------------------------------------------------------
// WGSL's accuracy table (A12)

/** An interval of f32 results. */
export interface Interval {
  readonly lo: number
  readonly hi: number
}

const F32_MAX = 3.4028234663852886e38
const MIN_NORMAL = 2 ** -126

/** The e with 2^e <= a < 2^(e + 1), for a finite a > 0. */
function exponentOf(a: number): number {
  let e = Math.floor(Math.log2(a))
  if (2 ** e > a) e--
  else if (2 ** (e + 1) <= a) e++
  return e
}

/**
 * WGSL's ULP(x): the smallest distance between two different finite f32 values a and b with a <= x <= b. So at a
 * power of two 2^e it is the gap below, 2^(e - 24) (ULP(1) is 2^-24), elsewhere the gap around x, 2^-149 at and below
 * the smallest normal, and the gap between the two largest finite f32 values, 2^104, past them (Infinity for an
 * infinite x, which no bound is taken around).
 */
export function ulpOf(x: number): number {
  const a = Math.abs(x)
  if (!Number.isFinite(a)) return Infinity
  if (a <= MIN_NORMAL) return 2 ** -149
  if (a >= F32_MAX) return 2 ** 104
  const e = exponentOf(a)
  return 2 ** (a === 2 ** e ? e - 24 : e - 23)
}

/**
 * The larger of the two gaps between f32 values around x (2^-149 below the normal range): the ulp(r) of the fma class
 * (A11), where a result rounded twice next to a power of two can land one step above it, a whole upper gap away.
 */
function gapAround(x: number): number {
  const a = Math.abs(x)
  if (!Number.isFinite(a)) return Infinity
  if (a < MIN_NORMAL) return 2 ** -149
  return 2 ** (exponentOf(a) - 23)
}

type Iv = Interval | null

const iv = (lo: number, hi: number): Interval => ({ lo, hi })
const point = (x: number): Interval => iv(x, x)

/**
 * The least of x - k ULP(x) over the exact results x in [lo, hi]: at lo, or just above the smallest power of two 2^e
 * in [lo, hi) past the normal range's floor, where ULP doubles to 2^(e - 23).
 */
function reachBelow(lo: number, hi: number, k: number): number {
  let r = lo - k * ulpOf(lo)
  const from = Math.max(lo, 2 ** -125)
  if (from < hi) {
    let e = Math.ceil(Math.log2(from))
    if (2 ** (e - 1) >= from) e--
    else if (2 ** e < from) e++
    if (2 ** e < hi) r = Math.min(r, 2 ** e - k * 2 ** (e - 23))
  }
  return r
}

/** Widened by k ULP of every exact result in the interval (WGSL's ULP; see reachBelow for a power of two inside). */
const ulps = (v: Iv, k: number): Iv => (v === null ? null : bounded(iv(reachBelow(v.lo, v.hi, k), -reachBelow(-v.hi, -v.lo, k))))
/** Widened by e at each end. */
const absolute = (v: Iv, e: number): Iv => (v === null ? null : bounded(iv(v.lo - e, v.hi + e)))
/** Null where the interval leaves the finite f32 range (WGSL bounds nothing there). */
const bounded = (v: Interval): Iv => (Number.isFinite(v.lo) && Number.isFinite(v.hi) && Math.abs(v.lo) <= F32_MAX && Math.abs(v.hi) <= F32_MAX ? v : null)
const hull = (a: Iv, b: Iv): Iv => (a === null || b === null ? null : iv(Math.min(a.lo, b.lo), Math.max(a.hi, b.hi)))
const spread = (xs: readonly number[]): Interval => iv(Math.min(...xs), Math.max(...xs))

// Correctly rounded operations: the exact result when it is an f32, else either f32 neighbour of it. Each exact result
// is a double and its exact error (an error-free sum or product), so an exact f32 is never widened.

/** The f32 value after f (f an f32 value), towards +Infinity. */
function nextUp32(f: number): number {
  if (Number.isNaN(f) || f === Infinity) return f
  if (f === 0) return 2 ** -149
  const w = wordOf(f)
  return f32Of(f > 0 ? w + 1 : w - 1)
}

/** The largest f32 at or below the exact value s + e, where e is s's own rounding error (smaller than half its gap). */
function down32(s: number, e: number): number {
  const f = Math.fround(s)
  return f > s || (f === s && e < 0) ? -nextUp32(-f) : f
}
const up32 = (s: number, e: number): number => -down32(-s, -e)

/** a + b as a double and its exact error (Knuth's two-sum). */
function twoSum(a: number, b: number): readonly [number, number] {
  const s = a + b
  const bb = s - a
  return [s, a - (s - bb) + (b - bb)]
}

/** A double split into two halves of 26 bits (Veltkamp), for an exact product. */
function split(a: number): readonly [number, number] {
  const c = 134217729 * a
  const h = c - (c - a)
  return [h, a - h]
}

/** a b as a double and its exact error (Dekker's two-product). */
function twoProduct(a: number, b: number): readonly [number, number] {
  const p = a * b
  const [ah, al] = split(a)
  const [bh, bl] = split(b)
  return [p, ah * bh - p + ah * bl + al * bh + al * bl]
}

/** Correctly rounded over the exact results: from the largest f32 at or below the least, to the smallest at or above the greatest. */
const roundOut = (exact: readonly (readonly [number, number])[]): Iv =>
  bounded(iv(Math.min(...exact.map(([v, e]) => down32(v, e))), Math.max(...exact.map(([v, e]) => up32(v, e)))))

const add = (a: Iv, b: Iv): Iv => (a === null || b === null ? null : roundOut([twoSum(a.lo, b.lo), twoSum(a.hi, b.hi)]))
const sub = (a: Iv, b: Iv): Iv => (a === null || b === null ? null : roundOut([twoSum(a.lo, -b.hi), twoSum(a.hi, -b.lo)]))
const mul = (a: Iv, b: Iv): Iv => (a === null || b === null ? null : roundOut([twoProduct(a.lo, b.lo), twoProduct(a.lo, b.hi), twoProduct(a.hi, b.lo), twoProduct(a.hi, b.hi)]))

/** x / y: 2.5 ULP for abs(y) in [2^-126, 2^126]. */
function div(a: Iv, b: Iv): Iv {
  if (a === null || b === null) return null
  if (b.lo <= 0 && b.hi >= 0) return null
  const lo = Math.min(Math.abs(b.lo), Math.abs(b.hi))
  const hi = Math.max(Math.abs(b.lo), Math.abs(b.hi))
  if (lo < MIN_NORMAL || hi > 2 ** 126) return null
  return ulps(spread([a.lo / b.lo, a.lo / b.hi, a.hi / b.lo, a.hi / b.hi]), 2.5)
}

/** inverseSqrt(x): 2 ULP. */
function inverseSqrt(a: Iv): Iv {
  if (a === null || !(a.lo > 0)) return null
  return ulps(iv(1 / Math.sqrt(a.hi), 1 / Math.sqrt(a.lo)), 2)
}

/** sqrt(x): inherited from 1.0 / inverseSqrt(x). */
const sqrt = (a: Iv): Iv => div(point(1), inverseSqrt(a))

/** exp(x) and exp2(x): 3 + 2 abs(x) ULP. */
function expOf(f: (x: number) => number, a: Iv): Iv {
  if (a === null) return null
  const k = 3 + 2 * Math.max(Math.abs(a.lo), Math.abs(a.hi))
  const hi = f(a.hi)
  if (!(hi <= F32_MAX)) return null
  return ulps(iv(f(a.lo), hi), k)
}

/** log(x) and log2(x): absolute 2^-21 inside [0.5, 2.0], 3 ULP outside (both, for an interval across an end). */
function logOf(f: (x: number) => number, a: Iv): Iv {
  if (a === null || !(a.lo > 0)) return null
  const exact = iv(f(a.lo), f(a.hi))
  if (a.lo >= 0.5 && a.hi <= 2) return absolute(exact, 2 ** -21)
  if (a.hi < 0.5 || a.lo > 2) return ulps(exact, 3)
  return hull(absolute(exact, 2 ** -21), ulps(exact, 3))
}

/** sin(x) and cos(x): absolute 2^-11 inside [-pi, pi]; nothing outside. `peak` is where the function has an extremum. */
function trig(f: (x: number) => number, peak: number, a: Iv): Iv {
  if (a === null || a.lo < -Math.PI || a.hi > Math.PI) return null
  const values = [f(a.lo), f(a.hi)]
  for (let k = -2; k <= 2; k++) {
    const x = peak + k * Math.PI
    if (x >= a.lo && x <= a.hi) values.push(f(x))
  }
  return absolute(spread(values), 2 ** -11)
}

/** atan2(y, x): 4096 ULP for abs(x) in [2^-126, 2^126] and y finite and normal. */
function atan2(y: Iv, x: Iv): Iv {
  if (y === null || x === null) return null
  const ax = [Math.abs(x.lo), Math.abs(x.hi)]
  if ((x.lo <= 0 && x.hi >= 0) || !(Math.min(...ax) >= MIN_NORMAL && Math.max(...ax) <= 2 ** 126)) return null
  const ay = [Math.abs(y.lo), Math.abs(y.hi)]
  if ((y.lo <= 0 && y.hi >= 0) || !(Math.min(...ay) >= MIN_NORMAL && Math.max(...ay) <= F32_MAX)) return null
  return ulps(spread([Math.atan2(y.lo, x.lo), Math.atan2(y.lo, x.hi), Math.atan2(y.hi, x.lo), Math.atan2(y.hi, x.hi)]), 4096)
}

/** The sum of x[i] * y[i], each step correctly rounded (dot's inherited bound). */
function dot(a: readonly Iv[], b: readonly Iv[]): Iv {
  let sum: Iv = mul(a[0], b[0])
  for (let i = 1; i < a.length; i++) sum = add(sum, mul(a[i], b[i]))
  return sum
}

/** length: sqrt(dot(x, x)) for a vector, sqrt(x * x) for a scalar. */
const lengthOf = (v: readonly Iv[]): Iv => sqrt(v.length === 1 ? mul(v[0], v[0]) : dot(v, v))

/** pow(x, y): inherited from exp2(y * log2(x)); a negative base only with a whole exponent (the wrapper's sign rule). */
function pow(a: number, b: number): Iv {
  const inner = (x: number): Iv => expOf((t) => 2 ** t, mul(point(b), logOf(Math.log2, point(x))))
  if (a > 0) return inner(a)
  if (a < 0 && Number.isInteger(b) && Math.abs(b) < 2 ** 24) {
    const m = inner(-a)
    if (m === null) return null
    return Math.abs(b) % 2 === 1 ? iv(-m.hi, -m.lo) : m
  }
  return null
}

/**
 * WGSL's f32 accuracy bound for each function the lowering hands to the GPU's own (A12): the interval of results
 * WGSL allows at the inputs `x` (for normalize, of component `lane`; for distance, x is a then b), or null where WGSL
 * bounds nothing. Transcribed from the WGSL specification, "Accuracy of Concrete Floating Point Expressions" (f32).
 */
export const WGSL_ACCURACY: { readonly [F in AccFn]: (x: readonly number[], lane?: number) => Interval | null } = Object.freeze({
  /** Inherited from 1.0 / inverseSqrt(x). */
  sqrt: (x) => sqrt(point(x[0])),
  /** 2 ULP. */
  rsqrt: (x) => inverseSqrt(point(x[0])),
  /** 3 + 2 abs(x) ULP. */
  exp: (x) => expOf(Math.exp, point(x[0])),
  exp2: (x) => expOf((t) => 2 ** t, point(x[0])),
  /** Absolute 2^-21 inside [0.5, 2.0]; 3 ULP outside. */
  log: (x) => logOf(Math.log, point(x[0])),
  log2: (x) => logOf(Math.log2, point(x[0])),
  /** Absolute 2^-11 inside [-pi, pi]. */
  sin: (x) => trig(Math.sin, Math.PI / 2, point(x[0])),
  cos: (x) => trig(Math.cos, 0, point(x[0])),
  /** Inherited from sin(x) / cos(x). */
  tan: (x) => div(trig(Math.sin, Math.PI / 2, point(x[0])), trig(Math.cos, 0, point(x[0]))),
  /** The worse of absolute 6.81e-5 and the bound inherited from atan2(x, sqrt(1.0 - x * x)). */
  asin: (x) => hull(absolute(point(Math.asin(x[0])), 6.81e-5), atan2(point(x[0]), sqrt(sub(point(1), mul(point(x[0]), point(x[0])))))),
  /** The worse of absolute 6.77e-5 and the bound inherited from atan2(sqrt(1.0 - x * x), x). */
  acos: (x) => hull(absolute(point(Math.acos(x[0])), 6.77e-5), atan2(sqrt(sub(point(1), mul(point(x[0]), point(x[0])))), point(x[0]))),
  /** 4096 ULP. */
  atan: (x) => ulps(point(Math.atan(x[0])), 4096),
  /** 4096 ULP for abs(x) in [2^-126, 2^126] and y finite and normal; x here is [y, x]. */
  atan2: (x) => atan2(point(x[0]), point(x[1])),
  /** Inherited from exp2(y * log2(x)); x here is [x, y]. */
  pow: (x) => pow(x[0], x[1]),
  /** Inherited from sqrt(dot(x, x)), or sqrt(x * x) for a scalar. */
  length: (x) => lengthOf(x.map(point)),
  /** Inherited from x / length(x), component `lane`. */
  normalize: (x, lane = 0) => div(point(x[lane]), lengthOf(x.map(point))),
  /** Inherited from length(x - y); x here is the components of x, then of y. */
  distance: (x) => {
    const n = x.length / 2
    return lengthOf(Array.from({ length: n }, (_, i) => sub(point(x[i]), point(x[n + i]))))
  },
})

// ---------------------------------------------------------------------------------------------------
// Words

const bitsView = new DataView(new ArrayBuffer(4))
/** The f32 a word holds. */
export function f32Of(word: number): number {
  bitsView.setUint32(0, word >>> 0, true)
  return bitsView.getFloat32(0, true)
}
/** The word an f32 is (a double is rounded to f32 first). */
export function wordOf(x: number): number {
  bitsView.setFloat32(0, x, true)
  return bitsView.getUint32(0, true)
}

const isNan = (w: number): boolean => (w & 0x7fffffff) >>> 0 > 0x7f800000
const isZero = (w: number): boolean => (w & 0x7fffffff) === 0
const isSubnormal = (w: number): boolean => (w & 0x7f800000) === 0 && (w & 0x7fffff) !== 0
/** Words as integers in the order of the floats they hold, so that their difference counts ULPs. */
const ordered = (w: number): number => (w & 0x80000000 ? -(w & 0x7fffffff) : w)

/** Whether one GPU word matches the reference's under its class; null when the class compares nothing there. */
function wordMatches(cls: WordClass, ref: Uint32Array, i: number, gw: number): boolean | null {
  const rw = ref[i] >>> 0
  const g = gw >>> 0
  if (cls.c === 'exact') return rw === g
  if (cls.c === 'nan') return isNan(rw) && isNan(g)
  // Where WGSL bounds nothing (an exp that overflows, sin past pi), nothing is compared, whatever either word holds.
  const bound = cls.c === 'acc' ? WGSL_ACCURACY[cls.fn](cls.x, cls.lane) : null
  if (cls.c === 'acc' && bound === null) return null
  if (isNan(rw) || isNan(g)) return isNan(rw) && isNan(g)
  const r = f32Of(rw)
  const v = f32Of(g)
  if (!Number.isFinite(r) || !Number.isFinite(v)) return rw === g
  switch (cls.c) {
    case 'ulp': return Math.abs(ordered(rw) - ordered(g)) <= cls.k
    case 'abs': return Math.abs(v - r) <= cls.e
    case 'chain': return Math.abs(v - r) <= (cls.k + 1) * 2 ** -23 * cls.sum
    case 'fma': return Math.abs(v - r) <= gapAround(r) + 2 ** -24 * Math.abs(cls.ab)
    case 'sub': {
      if (rw === g || (isSubnormal(rw) && isZero(g))) return true
      if (cls.alt < 0) return false
      const aw = ref[cls.alt] >>> 0
      return aw === g || (isSubnormal(aw) && isZero(g))
    }
    case 'acc': return bound !== null && v >= bound.lo && v <= bound.hi
  }
}

export interface WordsVerdict {
  readonly ok: boolean
  readonly words: number
  /** Words that do not match. */
  readonly bad: number
  /** Words whose class compares nothing at their inputs (acc where WGSL gives no bound). */
  readonly skipped: number
  /** The first word that does not match. */
  readonly first: number | null
  /** Why it fails, in words, naming up to five words; '' when it passes. */
  readonly why: string
}

const hex = (w: number): string => `0x${(w >>> 0).toString(16).padStart(8, '0')}`
const classLabel = (cls: WordClass): string =>
  cls.c === 'ulp' ? `ulp:${cls.k}` : cls.c === 'abs' ? `abs:${cls.e}` : cls.c === 'chain' ? `chain:${cls.k}` : cls.c === 'acc' ? `acc:${cls.fn}` : cls.c

/** Compares the GPU's words with the reference's, word by word, each under its class (see the head of the file). Pure. */
export function compareWords(ref: Uint32Array, gpu: Uint32Array, classes: readonly WordClass[]): WordsVerdict {
  if (ref.length !== gpu.length || classes.length !== ref.length) {
    return { ok: false, words: ref.length, bad: ref.length, skipped: 0, first: null, why: `the GPU gave ${gpu.length} words, the reference ${ref.length}, with ${classes.length} classes` }
  }
  let bad = 0
  let skipped = 0
  let first: number | null = null
  const named: string[] = []
  for (let i = 0; i < ref.length; i++) {
    const m = wordMatches(classes[i], ref, i, gpu[i])
    if (m === null) skipped++
    else if (!m) {
      bad++
      first ??= i
      if (named.length < 5) named.push(`word ${i} (${classLabel(classes[i])}): GPU ${hex(gpu[i])}, reference ${hex(ref[i])}`)
    }
  }
  return { ok: bad === 0, words: ref.length, bad, skipped, first, why: bad === 0 ? '' : `${bad} of ${ref.length} words differ: ${named.join('; ')}` }
}

/** One picture's or one word list's verdict, by name. */
export type OutputVerdict = { readonly name: string; readonly picture: ImageVerdict } | { readonly name: string; readonly words: WordsVerdict }

/**
 * Compares a GPU run of a scene with the reference's: each picture under the tolerance the scene gives it, each word
 * list under the reference's classes (a class a run works out from its own words, such as `nan` for a NaN result,
 * is taken from the reference). Something the reference has and the GPU run lacks fails.
 */
export function compareOutput(ref: SceneOutput, gpu: SceneOutput, tolerance: (picture: ScenePicture) => ImageTolerance): readonly OutputVerdict[] {
  const out: OutputVerdict[] = []
  for (const p of ref.pictures) {
    const g = gpu.pictures.find((x) => x.name === p.name)
    out.push({ name: p.name, picture: g === undefined ? { ok: false, pixels: p.width * p.height, outliers: 0, outside: 0, mask: 0, stepped: 0, max: Infinity, at: null, why: 'the GPU run has no such picture' } : compareImage(p, g, tolerance(p)) })
  }
  for (const w of ref.words) {
    const g = gpu.words.find((x) => x.name === w.name)
    out.push({ name: w.name, words: g === undefined ? { ok: false, words: w.words.length, bad: w.words.length, skipped: 0, first: null, why: 'the GPU run has no such words' } : compareWords(w.words, g.words, w.classes) })
  }
  return out
}
