// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It pins the browser check's scenes and its rules for "close enough" in Node (design
 * section 15.4), so that what the page later compares is itself known good:
 * - the gallery: every scene of nightglassScenes.ts run on softBackend(), its output pinned by SHA-256, run twice to
 *   the same bytes, and checked for sense (no one-colour picture, a class for every word, every picture equal to
 *   itself under its own tolerance, which also shows the reference meets WGSL's accuracy bounds where a word says so,
 *   every picture compared under an approximation's allowance only in a scene whose rules name it, an edge budget
 *   ImageTolerance documents, and every picture drawn only with a feature drawn on the reference renderer);
 * - what a scene sends the GPU where its output alone cannot show it: the strips' lists (two restarts in a row in a
 *   u16 and a u32 strip, one opening a strip, the pieces, a restart beside a base vertex), the memory scene's copies
 *   within one resource (in one call each: regions that touch end to end, and two in one level and layer), the
 *   indirect scene's indirect buffer written only by its own pass (no copy-dst use) and its draws bound where a buffer
 *   holds nothing or every instance element, unwritten-position's cells and the colours only its pipeline with every
 *   location taken gives, and a vertex buffer with no attributes before one with attributes;
 * - what PR 9's scenes must be to test what they name: depth's compares keep their draws in the right bands, and its
 *   range, planes, read-only tests and unclipped clamp land where the depths say (depth16 and depth32f each), and an
 *   adapter without unclipped depth leaves out exactly the pictures that need it; each msaa picture mixes one, two and
 *   three samples of a shape in more pixels than its edge budget, its edges clear of the samples, and its rgba16f one
 *   moves far past its class where a pixel is shaded off its centre; sampling's exact cases read one texel and level
 *   within 1/8 of each coordinate and level, its linear filters stay within f32's sub-texel precision, and every case
 *   is drawn; lod's plane has no crease and runs from magnified to past the last level; discard-deriv parts quads,
 *   keeps the write before its discard and none after, samples level 1 at texel centres, and takes rates of values
 *   below 1; limits sits exactly at each limit it names (vertex buffers and attributes, values between stages, colour
 *   attachment bytes as WebGPU counts them, workgroup invocations, varBytes, nesting);
 * - the manual's account of the check: the scenes it draws, in order, and the number of shader entries it compiles;
 * - compareImage and compareWords (nightglassCompare.ts) on synthetic pictures and words: each class accepts at its
 *   bound and refuses one step past it, the edge mask is made from the reference's edges alone, the 1 % and 25 %
 *   budgets bite, and `exact` tells -0 from +0;
 * - the grid scenes' geometry (every edge at least 1/8 pixel from every pixel centre, and the colour pictures of
 *   strips, vertex-reach and indirect painted exactly where their shapes lie), the strips' restarts (a strip assembler
 *   that counts its triangles on across a restart, or from the draw position, turns some around in a u16 and in a u32
 *   strip), WGSL_ACCURACY at spot inputs, the corpus lowering without a throw, and the byte form the page posts;
 * - the import closure, walked from nightglassCheck.ts (the module the check's stub page imports): every file the
 *   page loads is a relative `.ts` path inside the Nightglass folder or this one, with no bare specifier and no
 *   `?raw`, and Node's type stripper accepts it (section 14.1 serves the files to the page that way); and the files
 *   nightglassScenes.ts itself imports.
 * What breaks if it is removed? A scene could drift (a moved vertex, a changed class) and the browser check would
 * compare the GPU with a reference nobody reviewed; a scene could stop sending the GPU a case its pictures cannot show
 * (a second restart, a pipeline, a binding) and the check would still say ok; limits could slip below a limit it
 * names, or discard-deriv stop parting quads, and still pass; a comparison could quietly accept everything, or refuse
 * what the design allows; the page could fail to load a file the stripper refuses or a bare import it cannot resolve;
 * and the manual could describe a check that no longer runs.
 */
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import * as nodeModule from 'node:module'
import { dirname, relative, resolve, sep } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { FORMATS, LENS_LIMITS, SOFT_LIMITS, createInstance, decodeTexel, encodeTexel, lens, placeValue, softBackend } from '../07_Execute_Actions/terminal/nightglass/index.ts'
import type { Backend, Block, DataType, Format, Inst, Instance, LensModule, ValueType, Wrap } from '../07_Execute_Actions/terminal/nightglass/index.ts'
import { MASK_SHARE, WGSL_ACCURACY, compareImage, compareOutput, compareWords, f32Of, packOutput, ulpOf, unpackOutput, wordOf } from './nightglassCompare.ts'
import type { ImageTolerance, Interval, PixelClass, SceneOutput, ScenePicture, WordClass } from './nightglassCompare.ts'
import {
  DEPTH_COMPARES, DERIV_RATES, DERIV_SHAPES, INDIRECT_BYTES, INDIRECT_DRAWS, LOD_VERTICES, MSAA_BACK, MSAA_COLOURS, MSAA_FIRST_SHAPES, MSAA_OFF_CENTRE, MSAA_SECOND_SHAPES, PALETTE, SAMPLE_PICTURES, SCENES, SCENE_PIPELINES, STRIP_DRAWS, UNWRITTEN_CELLS, cellCases, corpus,
  derivTexel, edgeClearance, fuzzModule, lowerEntry,
} from './nightglassScenes.ts'
import type { Point, Tri } from './nightglassScenes.ts'

const soft = () => createInstance({ backends: [softBackend()] })
const sha = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex')

// ---------------------------------------------------------------------------------------------------
// The gallery

/**
 * Each scene's output on the reference renderer, by SHA-256 of its canonical bytes: packOutput's form with every word
 * whose class is `nan` written as 0x7fc00000. Which NaN an operation gives is not pinned (docs/nightglass.md), and
 * Node 22's and Node 24's Math functions give NaNs of different signs. A change that moves a hash is a deliberate,
 * reviewed update; the failure lists each picture's and word list's own hash, so the review sees which one moved.
 */
const GALLERY: { readonly [scene: string]: string } = {
  'clears': '537c4be09ad725198844867b55dbac6aeccce58c33cb721833a78e23d6534196',
  'memory': 'ed43d1d685a7d1edbcae424eaeba49c9fc7b962b7dc42c342a0418485cfb318a',
  'quads': '9c65a7edff0ac0dae635089247596cb577c64c7d4111306a5b2e47fc6fa011b2',
  'facing': 'fa76498d5fb47e1fdc64b9954c0306c0772f8887c3fb725bae5be631c7aff7c5',
  'triangles': '59b85f07094aaebe0a0a6c081d75c581d92a6764fed67aa609c59fe1715798ea',
  'strips': '6a8bfb118eb3b99137da0a9e90f826f40111cabcb1e9daf688bac93dd4ebae68',
  'vertex-reach': 'f628bc465b7b7bc41dbbb2ea6b530b6a768b6fb488cb92f19d3d5f86dbcbccaa',
  'depth': '67334b85bf6053a23c3039b43124af9d90653f7f119248b2854b3877ecb2a637',
  'blend': '1feab3445bd2d959f6d003f2adb07664fb99e4b79d9126b7c9b9f6a93829ce1a',
  'msaa': 'c38f64ea0bcc9c71757a2b0799fc048b33261a9e6a339a2109e4b85961331136',
  'sampling': 'bfb7bbe4f867c16366d7b5a3c59e772587f44503a0b349f9d0c4c673b95cecd5',
  'lod': '94aa3e7fa04c3dfec25a6bf6b68e3593880328302db9b039ce2caba40d55ce0f',
  'texel-extent': 'd3af4cc5e7f3267bc6407b7b5ab67afc9d04dddb8f346cfdcbf4d8800b38ebc3',
  'storage': '55e4651f4f503a532ee2c5f1b2c1a9279ffc1af5e424c09ad08a528eb71915ca',
  'alu': '37591bcac0be16617e0c526f8ada758a983353baca04b7ad1cb8b690381b4048',
  'discard-deriv': '7ca3874f2ad5313f53537e4efe255a0e7c2419cb7c1f848ab4fe6a6593fd2893',
  'constants': 'c3986b47bdb459e25b5bea957440e04c693962c4c7e0f0885c181089fd23c818',
  'bindings': 'ac91523dc2047ee0effabef2adb8575d607d590257d29e91bc909f9beb713bf1',
  'indirect': 'c8bbec266ad671c19da0bf5ab5c226b24160bd4268b63063970ae3f514570ebb',
  'unwritten-position': 'df7d3f468b5fa0595e1e27a6751b4a4dd49eda1a3c2d3d065ed921d09903e8c3',
  'limits': 'b878846610f2591e4983d7df762c4a92d7db1648509229b18db5747ba4490d50',
  'fuzz-int': 'ba7a0864978e5e201d0d557202990af2265bd66492df569a7b8199d156852544',
}

const QUIET_NAN = 0x7fc00000

function canonical(out: SceneOutput): SceneOutput {
  return { pictures: out.pictures, words: out.words.map((w) => ({ ...w, words: w.words.map((x, i) => (w.classes[i].c === 'nan' ? QUIET_NAN : x)) })) }
}

/** Each picture's and word list's own hash, for a failure message. */
function itemHashes(out: SceneOutput): string {
  const c = canonical(out)
  return [
    ...c.pictures.map((p) => `picture '${p.name}' (${p.width} x ${p.height} ${p.format}): ${sha(p.bytes)}`),
    ...c.words.map((w) => `words '${w.name}' (${w.words.length}): ${sha(new Uint8Array(w.words.buffer, w.words.byteOffset, w.words.byteLength))}`),
  ].join('\n  ')
}

/** A tolerance class, as the key of ALLOWED_BY. */
function classKey(c: PixelClass): string {
  if (c.c === 'exact') return 'exact'
  if (c.c === 'f32') return `f32 rel ${c.rel} abs ${c.abs}`
  if (c.c === 'depth32') return `depth32 abs ${c.abs}`
  return `${c.c} ${c.k}`
}

/**
 * The ledger entries (design section 12.2) that allow each class the scenes compare a picture under: unorm8 within 1
 * unit (A2's interpolation or A6's writes), f16 within 1 (A6), unorm8 within 2 (A4's blending, A5's resolve with A26's
 * interior sRGB pixels, A7's filtering at an explicit level, A8's implicit level), f16 within 2 (A4, A5), f32 within
 * A2's interpolation bound, f32 within 2^-15 (A2's bound for the difference of two interpolated values below 1, a
 * fine rate of change), f32 within 1 ULP (A15's unorm8x4 attribute), and depth16 within 1 step and depth32f within
 * 2^-20 (A3's depth). A class that needs no entry is exact. A picture whose edge budget is not 0 leans on A1
 * (rasterisation) or A17 (the unwritten position) as well, and one with level steps on A8.
 */
const ALLOWED_BY: { readonly [cls: string]: readonly string[] } = {
  'exact': [],
  'u8 0': [],
  'u8 1': ['A2', 'A6'],
  'f16 1': ['A6'],
  'u8 2': ['A4', 'A5', 'A7', 'A8'],
  'f16 2': ['A4', 'A5'],
  [`f32 rel ${2 ** -16} abs ${2 ** -20}`]: ['A2'],
  [`f32 rel 0 abs ${2 ** -15}`]: ['A2'],
  [`f32 rel ${2 ** -23} abs 0`]: ['A15'],
  'depth16 1': ['A3'],
  [`depth32 abs ${2 ** -20}`]: ['A3'],
}

/** How many different texels a picture holds. */
function distinctTexels(p: ScenePicture): number {
  const size = FORMATS[p.format].bytes
  const seen = new Set<string>()
  for (let i = 0; i < p.width * p.height; i++) seen.add(Array.from(p.bytes.subarray(i * size, (i + 1) * size)).join(','))
  return seen.size
}

test('gallery: the scenes are the twenty-two of PRs 7 to 9, in the design\'s order, each naming its rules and approximations', () => {
  assert.deepEqual(SCENES.map((s) => s.name), [
    'clears', 'memory', 'quads', 'facing', 'triangles', 'strips', 'vertex-reach', 'depth', 'blend', 'msaa', 'sampling', 'lod', 'texel-extent', 'storage', 'alu', 'discard-deriv', 'constants',
    'bindings', 'indirect', 'unwritten-position', 'limits', 'fuzz-int',
  ])
  assert.deepEqual(Object.keys(GALLERY), SCENES.map((s) => s.name), 'every scene has a pinned hash, and only the scenes')
  for (const s of SCENES) {
    assert.ok(s.rules.some((r) => !/^A\d+/.test(r)), `${s.name} names a pinned rule`)
    assert.ok(s.rules.some((r) => /^A\d+/.test(r)), `${s.name} names an approximation`)
    assert.equal(s.grid.length > 0, s.rules.includes('A1 (grid)'), `${s.name}: a grid scene, and only a grid scene, names A1 (grid)`)
  }
})

/** A count below 30 in words, as the manual writes the number of scenes. */
const SMALL = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen']
const inWords = (n: number): string => (n < 20 ? SMALL[n] : n === 20 ? 'twenty' : n < 30 ? `twenty-${SMALL[n - 20]}` : String(n))

test('the manual names the scenes the check draws, in order, and the number of corpus entries it compiles', () => {
  assert.deepEqual([11, 16, 20, 22].map(inWords), ['eleven', 'sixteen', 'twenty', 'twenty-two'])
  const manual = readFileSync(new URL('../../MANUAL.md', import.meta.url), 'utf8').replace(/\s+/g, ' ')
  const drawn = [...manual.matchAll(/It draws ([a-z-]+) scenes \(([^)]*)\)/g)]
  assert.equal(drawn.length, 1, 'the manual says once which scenes the check draws')
  assert.equal(drawn[0][1], inWords(SCENES.length), 'the number of scenes')
  assert.deepEqual(drawn[0][2].split(', '), SCENES.map((s) => s.name), 'the scenes, in the order the check draws them')
  const compiled = [...manual.matchAll(/compiles (\d+) shader entries/g)]
  assert.equal(compiled.length, 1, 'the manual says once how many shader entries the check compiles')
  assert.equal(Number(compiled[0][1]), corpus().length, 'the corpus entries')
})

for (const scene of SCENES) {
  test(`gallery: ${scene.name} on the reference renderer`, async () => {
    const out = await scene.run(soft())
    const again = await scene.run(soft())
    assert.equal(sha(packOutput(again)), sha(packOutput(out)), 'two runs give the same bytes')
    assert.ok(out.pictures.length + out.words.length > 0, 'it hands back something')
    const names = [...out.pictures.map((p) => p.name), ...out.words.map((w) => w.name)]
    assert.equal(new Set(names).size, names.length, 'names are unique')
    const named = new Set(scene.rules.flatMap((r) => /^A\d+/.exec(r)?.[0] ?? []))
    for (const p of out.pictures) {
      assert.equal(p.bytes.length, p.width * p.height * FORMATS[p.format].bytes, `${p.name}: tight rows`)
      assert.ok(p.width <= 64 && p.height <= 64, `${p.name}: at most 64 x 64`)
      assert.ok(distinctTexels(p) >= 2, `${p.name}: not one colour (a GPU that drew nothing could match a one-colour picture)`)
      if (scene.grid.length > 0) assert.equal(scene.tolerance(p).edge, 0, `${p.name}: a grid scene's coverage is exact`)
      // A picture compared under a ledger entry's allowance is compared so only in a scene whose rules name that entry.
      const t = scene.tolerance(p)
      const by = ALLOWED_BY[classKey(t.cls)]
      assert.ok(by !== undefined, `${p.name}: the class ${classKey(t.cls)} is in ALLOWED_BY`)
      if (by.length > 0) assert.ok(by.some((a) => named.has(a)), `${p.name}: compared under ${classKey(t.cls)}, which ${by.join(' or ')} allows, and the rules name none of them`)
      if (t.edge > 0) assert.ok(named.has('A1') || named.has('A17'), `${p.name}: edge outliers, which A1 or A17 allows, and the rules name neither`)
      // The edge budget is one ImageTolerance documents: 0, 1 % of the pixels, or 2 % with four samples (A5's resolve).
      assert.ok(t.edge === 0 || t.edge === 0.01 || (t.edge === 0.02 && named.has('A5')), `${p.name}: an edge budget of ${t.edge}`)
      if (t.steps !== undefined) assert.ok(named.has('A8'), `${p.name}: level steps, which A8 allows, and the rules do not name it`)
    }
    // A picture drawn only with a feature is one the reference renderer, which has every feature, draws; and the scene
    // opens its device with that feature whenever the adapter offers it.
    for (const [picture, feature] of Object.entries(scene.needs ?? {})) {
      assert.ok(out.pictures.some((p) => p.name === picture), `${picture}: named in needs, and drawn on the reference renderer`)
      assert.ok(scene.device.optional?.includes(feature), `${picture}: needs ${feature}, which the scene's device takes when the adapter offers it`)
    }
    for (const w of out.words) {
      assert.equal(w.classes.length, w.words.length, `${w.name}: a class for every word`)
      assert.ok(w.words.some((x) => x !== 0), `${w.name}: not all zero`)
    }
    for (const v of compareOutput(out, out, scene.tolerance)) {
      if ('picture' in v) {
        assert.ok(v.picture.ok, `${v.name} against itself: ${v.picture.why}`)
        assert.equal(v.picture.max, 0, `${v.name} against itself`)
      } else assert.ok(v.words.ok, `${v.name} against itself: ${v.words.why}`)
    }
    assert.equal(sha(packOutput(canonical(out))), GALLERY[scene.name], `${scene.name} moved; its items now hash as:\n  ${itemHashes(out)}`)
  })
}

// ---------------------------------------------------------------------------------------------------
// Pictures

/** A picture of a format from each texel's channels, in the format's stored units (bytes, half bits, floats, u32). */
function picture(format: Format, width: number, height: number, texel: (x: number, y: number) => readonly number[]): ScenePicture {
  const f = FORMATS[format]
  const bytes = new Uint8Array(width * height * f.bytes)
  const view = new DataView(bytes.buffer)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const t = texel(x, y)
      for (let c = 0; c < f.channels; c++) {
        const at = (y * width + x) * f.bytes + c * f.channelBytes
        const v = t[c] ?? t[0]
        if (f.channelBytes === 1) view.setUint8(at, v)
        else if (f.channelBytes === 2) view.setUint16(at, v, true)
        else if (f.kind === 'float' || format === 'depth32f') view.setFloat32(at, v, true)
        else view.setUint32(at, v >>> 0, true)
      }
    }
  }
  return { name: 'p', format, width, height, bytes }
}

const tolOf = (cls: PixelClass, edge = 0, steps?: ImageTolerance['steps']): ImageTolerance => ({ cls, edge, ...(steps === undefined ? {} : { steps }) })
/** The reference with one pixel (x, y) changed to `v`. */
const poke = (format: Format, base: number, v: number, at: readonly [number, number] = [5, 7]) => picture(format, 16, 16, (x, y) => [x === at[0] && y === at[1] ? v : base])
const next32 = (x: number): number => f32Of(wordOf(x) + 1)

test('compareImage: each class accepts at its bound and refuses one step past it', () => {
  const cases: readonly { cls: PixelClass; format: Format; ref: number; at: number; past: number }[] = [
    { cls: { c: 'u8', k: 1 }, format: 'rgba8', ref: 100, at: 101, past: 102 },
    { cls: { c: 'u8', k: 2 }, format: 'rgba8-srgb', ref: 100, at: 98, past: 97 },
    { cls: { c: 'f16', k: 1 }, format: 'rgba16f', ref: 0x3c00, at: 0x3c01, past: 0x3c02 },
    { cls: { c: 'f16', k: 2 }, format: 'r16f', ref: 0x8001, at: 0x0001, past: 0x0002 },
    { cls: { c: 'f32', rel: 2 ** -16, abs: 2 ** -20 }, format: 'rgba32f', ref: 1, at: 1 + 2 ** -16, past: next32(1 + 2 ** -16) },
    { cls: { c: 'f32', rel: 2 ** -16, abs: 2 ** -20 }, format: 'r32f', ref: 0, at: 2 ** -20, past: next32(2 ** -20) },
    { cls: { c: 'depth16', k: 1 }, format: 'depth16', ref: 1000, at: 1001, past: 1002 },
    { cls: { c: 'depth32', abs: 2 ** -20 }, format: 'depth32f', ref: 0.5, at: 0.5 + 2 ** -20, past: next32(0.5 + 2 ** -20) },
    { cls: { c: 'exact' }, format: 'r32u', ref: 7, at: 7, past: 8 },
  ]
  for (const k of cases) {
    const ref = poke(k.format, k.ref, k.ref)
    const atBound = compareImage(ref, poke(k.format, k.ref, k.at), tolOf(k.cls))
    assert.ok(atBound.ok, `${k.cls.c} on ${k.format} at its bound: ${atBound.why}`)
    assert.equal(atBound.outliers, 0)
    const past = compareImage(ref, poke(k.format, k.ref, k.past), tolOf(k.cls, 1))
    assert.equal(past.ok, false, `${k.cls.c} on ${k.format} one step past its bound`)
    assert.deepEqual([past.outliers, past.outside, past.mask, past.at], [1, 1, 0, [5, 7]], `${k.cls.c}: the reference is flat, so the outlier is outside the (empty) mask`)
  }
})

test('compareImage: exact tells -0 from +0; the f32 class does not', () => {
  const ref = picture('r32f', 8, 8, () => [0])
  const gpu = picture('r32f', 8, 8, (x, y) => [x === 3 && y === 3 ? -0 : 0])
  assert.equal(compareImage(ref, gpu, tolOf({ c: 'exact' })).ok, false)
  assert.ok(compareImage(ref, gpu, tolOf({ c: 'f32', rel: 2 ** -16, abs: 2 ** -20 })).ok)
})

test('compareImage: NaN matches NaN only; a NaN against a number is infinitely far', () => {
  const cls: PixelClass = { c: 'f32', rel: 2 ** -16, abs: 2 ** -20 }
  const ref = poke('r32f', 1, Number.NaN)
  assert.ok(compareImage(ref, poke('r32f', 1, Number.NaN), tolOf(cls)).ok)
  const v = compareImage(ref, poke('r32f', 1, 1), tolOf(cls))
  assert.equal(v.ok, false)
  assert.equal(v.max, Infinity)
})

/** A 64 x 64 rgba8 reference: 0 left of column 32, 255 from it. Its edge mask is columns 30 to 33. */
const edgeRef = (): ScenePicture => picture('rgba8', 64, 64, (x) => [x < 32 ? 0 : 255])
/** The edge reference with the pixels `at` flipped. */
function edgeGpu(at: readonly (readonly [number, number])[]): ScenePicture {
  const flip = new Set(at.map(([x, y]) => y * 64 + x))
  return picture('rgba8', 64, 64, (x, y) => [(x < 32) !== flip.has(y * 64 + x) ? 0 : 255])
}
const column = (x: number, n: number, from = 0): [number, number][] => Array.from({ length: n }, (_, i) => [x, from + i])

test('compareImage: the edge mask is the reference\'s edges, grown by one pixel', () => {
  const u8 = tolOf({ c: 'u8', k: 1 }, 1)
  const ref = edgeRef()
  const inside = compareImage(ref, edgeGpu([[30, 0], [31, 1], [32, 2], [33, 3]]), u8)
  assert.ok(inside.ok, inside.why)
  assert.deepEqual([inside.mask, inside.outliers, inside.outside], [256, 4, 0])
  const beyond = compareImage(ref, edgeGpu([[29, 0]]), u8)
  assert.equal(beyond.ok, false, 'column 29 is two pixels from the edge')
  assert.equal(beyond.outside, 1)
  // An edge only the GPU drew makes no mask: a flat reference with a GPU edge fails, however large the budget.
  const flat = picture('rgba8', 64, 64, () => [0])
  const gpuEdge = picture('rgba8', 64, 64, (x) => [x < 32 ? 0 : 255])
  const v = compareImage(flat, gpuEdge, u8)
  assert.equal(v.ok, false)
  assert.deepEqual([v.mask, v.outside], [0, 32 * 64])
})

test('compareImage: a neighbourhood seeds the mask only when it spans more than 4 x the class', () => {
  const u8 = tolOf({ c: 'u8', k: 1 }, 1)
  const ramp = (step: number) => picture('rgba8', 64, 64, (x) => [x * step])
  const off = (step: number) => picture('rgba8', 64, 64, (x, y) => [x * step + (x === 10 && y === 10 ? 2 : 0)])
  // Step 2: a 3 x 3 neighbourhood spans 4 = 4 x 1, not more, so there is no mask and the outlier is outside it.
  const gentle = compareImage(ramp(2), off(2), u8)
  assert.deepEqual([gentle.ok, gentle.mask, gentle.outside], [false, 0, 1])
  // Step 3: it spans 6, so the whole ramp is mask and the one outlier is allowed.
  const steep = compareImage(ramp(3), off(3), u8)
  assert.deepEqual([steep.ok, steep.mask, steep.outside], [true, 64 * 64, 0])
})

test('compareImage: the 1 % budget bites', () => {
  const edge = tolOf({ c: 'u8', k: 1 }, 0.01)
  const ref = edgeRef()
  const n = Math.floor(0.01 * 64 * 64)
  assert.equal(n, 40)
  assert.ok(compareImage(ref, edgeGpu(column(32, n)), edge).ok, '40 outliers: at the budget')
  const v = compareImage(ref, edgeGpu(column(32, n + 1)), edge)
  assert.equal(v.ok, false)
  assert.match(v.why, /more than 1 % of 4096/)
  assert.doesNotMatch(v.why, /edge mask/, 'well inside the mask\'s share')
  const grid = compareImage(ref, edgeGpu([[32, 0]]), tolOf({ c: 'u8', k: 1 }, 0))
  assert.equal(grid.ok, false, 'a grid scene (edge 0) allows no outlier at all')
})

test('compareImage: the 25 % budget of the mask bites', () => {
  const loose = tolOf({ c: 'u8', k: 1 }, 1)
  const ref = edgeRef()
  const quarter = MASK_SHARE * 256
  assert.equal(quarter, 64)
  assert.ok(compareImage(ref, edgeGpu(column(32, 64)), loose).ok, '64 outliers: a quarter of the 256-pixel mask')
  const v = compareImage(ref, edgeGpu([...column(32, 64), [31, 0]]), loose)
  assert.equal(v.ok, false)
  assert.match(v.why, /more than 25 % of the 256 px edge mask/)
})

test('compareImage: steps allows a share of pixels within one step anywhere; nothing further', () => {
  const steps = tolOf({ c: 'u8', k: 0 }, 0, { within: 1, share: 0.01 })
  const ref = picture('rgba8', 64, 64, () => [80])
  const off = (n: number, by: number) => picture('rgba8', 64, 64, (x, y) => [y * 64 + x < n ? 80 + by : 80])
  const ok = compareImage(ref, off(40, 1), steps)
  assert.deepEqual([ok.ok, ok.stepped, ok.outliers], [true, 40, 0])
  assert.equal(compareImage(ref, off(41, 1), steps).ok, false)
  assert.equal(compareImage(ref, off(1, 2), steps).ok, false, 'two steps is an outlier')
})

test('compareImage: a different size or format, or a class that does not read the format, fails', () => {
  const u8 = tolOf({ c: 'u8', k: 1 })
  const ref = picture('rgba8', 8, 8, () => [1])
  assert.equal(compareImage(ref, picture('rgba8', 8, 4, () => [1]), u8).ok, false)
  assert.equal(compareImage(ref, picture('bgra8', 8, 8, () => [1]), u8).ok, false)
  assert.equal(compareImage(picture('r32f', 8, 8, () => [1]), picture('r32f', 8, 8, () => [1]), u8).ok, false)
  assert.equal(compareImage(ref, { ...ref, bytes: ref.bytes.subarray(1) }, u8).ok, false, 'bytes short of the size')
})

// ---------------------------------------------------------------------------------------------------
// Words

const w32 = (...xs: number[]): Uint32Array => Uint32Array.from(xs.map((x) => x >>> 0))
const f32w = (x: number): number => wordOf(x)
/** The word of 1.0. */
const ONE = wordOf(1)

test('compareWords: each class accepts at its bound and refuses one step past it', () => {
  const one = ONE
  const cases: readonly { cls: WordClass; ref: number; at: number; past: number }[] = [
    { cls: { c: 'exact' }, ref: 0x12345678, at: 0x12345678, past: 0x12345679 },
    { cls: { c: 'ulp', k: 3 }, ref: one, at: one + 3, past: one + 4 },
    { cls: { c: 'ulp', k: 2 }, ref: 0x80000001, at: 0x00000001, past: 0x00000002 },
    { cls: { c: 'abs', e: 2 ** -10 }, ref: one, at: f32w(1 + 2 ** -10), past: f32w(1 + 2 ** -10) + 1 },
    { cls: { c: 'chain', k: 1, sum: 4 }, ref: one, at: f32w(1 + 2 ** -20), past: f32w(1 + 2 ** -20) + 1 },
    { cls: { c: 'fma', ab: 2 }, ref: one, at: f32w(1 + 2 ** -22), past: f32w(1 + 2 ** -22) + 1 },
    { cls: { c: 'acc', fn: 'sin', x: [1] }, ref: f32w(Math.sin(1)), at: f32w(Math.sin(1) + 2 ** -11 - 2 ** -20), past: f32w(Math.sin(1) + 2 ** -11 + 2 ** -20) },
  ]
  for (const k of cases) {
    assert.ok(compareWords(w32(k.ref), w32(k.at), [k.cls]).ok, `${k.cls.c} at its bound`)
    const v = compareWords(w32(k.ref), w32(k.past), [k.cls])
    assert.deepEqual([v.ok, v.bad, v.first], [false, 1, 0], `${k.cls.c} one step past`)
  }
})

test('compareWords: exact tells -0 from +0; nan takes any NaN and nothing else', () => {
  assert.equal(compareWords(w32(0), w32(0x80000000), [{ c: 'exact' }]).ok, false)
  assert.ok(compareWords(w32(0x7fc00000), w32(0xffc00001), [{ c: 'nan' }]).ok)
  assert.equal(compareWords(w32(0x7fc00000), w32(0x7f800000), [{ c: 'nan' }]).ok, false, 'infinity is not NaN')
  assert.ok(compareWords(w32(0x7fc00000), w32(0xff800001), [{ c: 'ulp', k: 0 }]).ok, 'a float class takes NaN for NaN')
  assert.equal(compareWords(w32(f32w(Infinity)), w32(f32w(3.4028234663852886e38)), [{ c: 'ulp', k: 1 }]).ok, false, 'an infinity only matches itself')
})

test('compareWords: sub takes the reference, a zero for a subnormal, or the flushed alternative', () => {
  const sub = 0x00400000
  const ref = w32(sub, ONE, 0)
  const cls: WordClass[] = [{ c: 'sub', alt: 1 }, { c: 'exact' }, { c: 'exact' }]
  const at = (g: number) => compareWords(ref, w32(g, ONE, 0), cls).ok
  assert.ok(at(sub))
  assert.ok(at(0))
  assert.ok(at(0x80000000), 'a zero of either sign')
  assert.ok(at(ONE), 'the operation with its subnormal inputs flushed')
  assert.equal(at(ONE + 1), false)
  assert.equal(compareWords(w32(sub), w32(ONE), [{ c: 'sub', alt: -1 }]).ok, false, 'no alternative')
  assert.equal(compareWords(w32(ONE), w32(0), [{ c: 'sub', alt: -1 }]).ok, false, 'a zero only where the reference is subnormal')
})

test('compareWords: acc skips a word where WGSL gives no bound; the verdict counts', () => {
  const v = compareWords(w32(f32w(0.5), 0xdeadbeef, 3), w32(f32w(0.5), 0, 4), [{ c: 'acc', fn: 'sqrt', x: [0.25] }, { c: 'acc', fn: 'cos', x: [4] }, { c: 'exact' }])
  assert.deepEqual([v.ok, v.words, v.bad, v.skipped, v.first], [false, 3, 1, 1, 2])
  assert.match(v.why, /word 2 \(exact\): GPU 0x00000004, reference 0x00000003/)
  assert.equal(compareWords(w32(1, 2), w32(1), [{ c: 'exact' }, { c: 'exact' }]).ok, false, 'a word short')
  assert.equal(compareWords(w32(1), w32(1), []).ok, false, 'a class short')
})

test('compareWords: an overflowing exp is not compared, whatever the GPU gives (WGSL bounds nothing there)', () => {
  const cls: WordClass[] = [{ c: 'acc', fn: 'exp', x: [100] }]
  assert.equal(WGSL_ACCURACY.exp([100]), null)
  for (const g of [f32w(Infinity), 0x7f7fffff, QUIET_NAN, f32w(1e30), 0]) {
    const v = compareWords(w32(f32w(Infinity)), w32(g), cls)
    assert.deepEqual([v.ok, v.bad, v.skipped], [true, 0, 1], `GPU 0x${g.toString(16)}`)
  }
  // Where WGSL gives a bound, an infinity or a NaN from the GPU is outside it.
  assert.equal(compareWords(w32(f32w(Math.exp(1))), w32(f32w(Infinity)), [{ c: 'acc', fn: 'exp', x: [1] }]).ok, false)
  assert.equal(compareWords(w32(f32w(Math.exp(1))), w32(QUIET_NAN), [{ c: 'acc', fn: 'exp', x: [1] }]).ok, false)
})

test('compareOutput: a picture or word list the GPU run lacks fails; classes come from the reference', () => {
  const ref: SceneOutput = { pictures: [{ ...picture('rgba8', 4, 4, () => [9]), name: 'a' }], words: [{ name: 'w', words: w32(QUIET_NAN), classes: [{ c: 'nan' }] }] }
  const gpu: SceneOutput = { pictures: [], words: [{ name: 'w', words: w32(0xffc00000), classes: [{ c: 'exact' }] }] }
  const v = compareOutput(ref, gpu, () => tolOf({ c: 'exact' }))
  assert.deepEqual(v.map((x) => [x.name, 'picture' in x ? x.picture.ok : x.words.ok]), [['a', false], ['w', true]])
  // The word list missing, the picture there: the words fail.
  const noWords = compareOutput(ref, { pictures: ref.pictures, words: [] }, () => tolOf({ c: 'exact' }))
  assert.deepEqual(noWords.map((x) => [x.name, 'picture' in x ? x.picture.ok : x.words.ok]), [['a', true], ['w', false]])
  const missing = noWords[1]
  assert.ok('words' in missing && missing.words.why === 'the GPU run has no such words' && missing.words.bad === 1)
})

test('packOutput and unpackOutput: a round trip keeps pictures, words and classes, NaN and -0 included', () => {
  const out: SceneOutput = {
    pictures: [picture('rgba16f', 3, 2, (x, y) => [x * 7 + y]), { ...picture('depth32f', 2, 2, () => [0.25]), name: 'q' }],
    words: [
      { name: 'w', words: w32(1, 0xffffffff, 0x80000000), classes: [{ c: 'exact' }, { c: 'acc', fn: 'pow', x: [Number.NaN, -0] }, { c: 'chain', k: 2, sum: Infinity }] },
      { name: 'empty', words: w32(), classes: [] },
    ],
  }
  const back = unpackOutput(packOutput(out))
  assert.deepEqual(back, out)
  const cls = back.words[0].classes[1]
  assert.ok(cls.c === 'acc' && Number.isNaN(cls.x[0]) && Object.is(cls.x[1], -0))
  const bytes = packOutput(out)
  assert.throws(() => unpackOutput(bytes.subarray(0, bytes.length - 1)), /shorter than the header says/)
  assert.throws(() => unpackOutput(Uint8Array.from([...bytes, 0])), /follow what the header lists/)
  assert.throws(() => unpackOutput(bytes.subarray(0, 3)), /fewer than 4 bytes/)
})

// ---------------------------------------------------------------------------------------------------
// Grid geometry

test('grid scenes keep every edge of their shapes at least 1/8 pixel from every pixel centre', () => {
  const grids = SCENES.filter((s) => s.grid.length > 0)
  assert.deepEqual(grids.map((s) => s.name), [
    'quads', 'facing', 'strips', 'vertex-reach', 'depth', 'blend', 'sampling', 'lod', 'texel-extent', 'storage', 'discard-deriv', 'constants', 'bindings', 'indirect', 'limits',
  ])
  for (const s of grids) {
    const least = edgeClearance(s.grid, 64, 64)
    assert.ok(least >= 1 / 8, `${s.name}: an edge passes ${least} px from a pixel centre`)
  }
})

/** Whether a pixel centre lies inside a triangle (a grid shape's edges never pass through one). */
function inside(t: Tri, px: number, py: number): boolean {
  const side = (a: Point, b: Point): number => (b[0] - a[0]) * (py - a[1]) - (b[1] - a[1]) * (px - a[0])
  const s = [side(t[0], t[1]), side(t[1], t[2]), side(t[2], t[0])]
  return s.every((x) => x > 0) || s.every((x) => x < 0)
}

test('strips, vertex-reach and indirect: the colour picture is painted exactly where the grid shapes lie, so a culled or skipped draw paints nothing', async () => {
  for (const name of ['strips', 'vertex-reach', 'indirect']) {
    const scene = SCENES.find((s) => s.name === name)
    assert.ok(scene !== undefined)
    const p = (await scene.run(soft())).pictures[0]
    assert.equal(p.format, 'rgba8')
    // The clear colour (0.125, 0.25, 0.375, 1) in bytes; every probe paints another colour, zero included.
    const clear = '32,64,96,255'
    const tris = scene.grid.flat()
    let painted = 0
    for (let y = 0; y < p.height; y++) {
      for (let x = 0; x < p.width; x++) {
        const texel = Array.from(p.bytes.subarray((y * p.width + x) * 4, (y * p.width + x + 1) * 4)).join(',')
        const covered = tris.some((t) => inside(t, x + 0.5, y + 0.5))
        assert.equal(texel !== clear, covered, `${name}: pixel ${x}, ${y}`)
        if (covered) painted++
      }
    }
    // Every shape is half of a 4 x 8 or 8 x 4 box, cut along a diagonal no pixel centre lies on, and none overlap: 16 pixels each.
    assert.equal(painted, 16 * tris.length, `${name}: pixels painted`)
  }
})

/**
 * The triangles a strip's list gives (-1 a restart), each as its draw positions in winding order, by a rule for
 * which triangles are odd: `reset` counts them from 0 again after each restart (the rule the spec pins), `running`
 * counts them on across restarts, and `position` takes the parity of the triangle's first draw position.
 */
function stripOrder(list: readonly number[], rule: 'reset' | 'running' | 'position'): string[] {
  const out: string[] = []
  let run = 0
  let count = 0
  list.forEach((l, i) => {
    if (l < 0) {
      run = 0
      return
    }
    run++
    if (run < 3) return
    const j = i - 2
    const odd = rule === 'reset' ? (run - 3) % 2 === 1 : rule === 'running' ? count % 2 === 1 : j % 2 === 1
    count++
    out.push(odd ? `${j + 1} ${j} ${j + 2}` : `${j} ${j + 1} ${j + 2}`)
  })
  return out
}

test('strips: a strip assembler that counts on across a restart, or from the draw position, turns a triangle of a u16 and of a u32 strip around', () => {
  assert.deepEqual(stripOrder([0, 1, 2, 3, -1, 4, 5, 6], 'reset'), ['0 1 2', '2 1 3', '5 6 7'])
  assert.deepEqual(stripOrder([0, 1, 2, -1, 3, 4, 5], 'running'), ['0 1 2', '5 4 6'])
  assert.deepEqual(stripOrder([0, 1, 2, -1, 3, 4, 5], 'position'), ['0 1 2', '4 5 6'])
  for (const kind of ['u16', 'u32'] as const) {
    const draws = STRIP_DRAWS.filter((d) => d.kind === kind)
    // Every indexed strip faces the viewer, so a triangle turned around is culled, and its 16 pixels show the clear
    // colour (the test above holds the picture to the shapes).
    assert.ok(draws.every((d) => d.piece.away !== true), `${kind}: every strip faces the viewer`)
    for (const rule of ['running', 'position'] as const) {
      const caught = draws.filter((d) => stripOrder(d.list, rule).some((t, k) => t !== stripOrder(d.list, 'reset')[k]))
      assert.ok(caught.length > 0, `${kind}: some strip tells the ${rule} count from the count that begins again at each restart`)
    }
  }
})

test('strips: the lists hold what STRIP_DRAWS names: two restarts in a row (u16 and u32), a strip opening with one, the pieces, and a restart beside each base vertex', () => {
  /** The vertex counts of a list's pieces, between restarts. */
  const pieces = (list: readonly number[]): number[] => {
    const out: number[] = []
    let n = 0
    for (const l of [...list, -1]) {
      if (l >= 0) n++
      else if (n > 0) {
        out.push(n)
        n = 0
      }
    }
    return out
  }
  const twice = (list: readonly number[]): boolean => list.some((l, i) => l < 0 && list[i + 1] < 0)
  const of = (kind: 'u16' | 'u32') => STRIP_DRAWS.filter((d) => d.kind === kind)
  for (const kind of ['u16', 'u32'] as const) assert.ok(of(kind).some((d) => twice(d.list)), `${kind}: two restarts in a row`)
  assert.ok(STRIP_DRAWS.some((d) => d.kind !== 'draw' && d.list[0] < 0), 'an indexed strip opens with a restart')
  const u16 = of('u16').flatMap((d) => pieces(d.list))
  assert.ok(u16.every((n) => n >= 2 && n <= 8) && u16.includes(2) && u16.includes(5), `u16 pieces of 2 to 8 vertices, one of two and one of five: ${u16.join(', ')}`)
  const u32 = of('u32').flatMap((d) => pieces(d.list))
  assert.ok(u32.every((n) => n >= 3 && n <= 12), `u32 pieces of 3 to 12 vertices: ${u32.join(', ')}`)
  // A restart compares the index, before the base vertex: a u16 strip with a base vertex other than 0 restarts, and
  // one whose index 0xFFFD plus a base of 2 is element 0xFFFF draws on.
  assert.ok(of('u16').some((d) => d.base !== 0 && d.list.includes(-1)), 'a u16 strip with a base vertex other than 0 restarts')
  assert.ok(of('u16').some((d) => d.base === 2 && d.list.some((l) => l >= 0 && d.piece.first + l - d.base === 0xfffd)), 'a u16 index 0xFFFD with a base vertex of 2')
  assert.deepEqual(of('u32').filter((d) => d.list.includes(-1)).map((d) => d.base), [10, -10], 'u32 strips that restart, with base vertices 10 and -10')
})

/**
 * A soft instance whose command lists record each call of the methods named, with its arguments, in order; its device
 * records each createBuffer too (method `createBuffer`, the info and the buffer made).
 */
function traced(methods: readonly string[]): { readonly instance: Instance; readonly calls: { readonly method: string; readonly args: readonly unknown[]; readonly made?: unknown }[] } {
  type Methods = Record<string, (...a: unknown[]) => unknown>
  const calls: { method: string; args: readonly unknown[]; made?: unknown }[] = []
  const wrap = <T>(o: T, method: string, then: (made: unknown) => void): T => {
    const m = o as unknown as Methods
    const real = m[method].bind(o)
    m[method] = (...a: unknown[]) => {
      const made = real(...a)
      then(made)
      return made
    }
    return o
  }
  /** Records each call of a method of an object, and what it made. */
  const record = (o: unknown, method: string): void => {
    const m = o as Methods
    const real = m[method].bind(o)
    m[method] = (...args: unknown[]) => {
      const made = real(...args)
      calls.push({ method, args, made })
      return made
    }
  }
  const instance = wrap(soft(), 'open', (device) => {
    record(device, 'createBuffer')
    wrap(device, 'createCommandArena', (arena) => wrap(arena, 'allocate', (list) => methods.forEach((m) => record(list, m))))
  })
  return { instance, calls }
}

test('memory: one copy within a buffer has regions that touch end to end, and one copy within an image has two regions in one level and layer beside one into another layer', async () => {
  const scene = SCENES.find((s) => s.name === 'memory')
  assert.ok(scene !== undefined)
  const { instance, calls } = traced(['copyBuffer', 'copyImage'])
  await scene.run(instance)
  const within = (method: string) => calls.filter((c) => c.method === method && c.args[0] === c.args[1]).map((c) => c.args[2])
  // A region whose destination ends where another's source begins, or begins where it ends.
  type BufferRegion = { readonly from: number; readonly to: number; readonly size: number }
  const touch = (a: BufferRegion, b: BufferRegion): boolean => a.to + a.size === b.from || b.from + b.size === a.to
  const buffers = within('copyBuffer') as (readonly BufferRegion[])[]
  assert.ok(buffers.some((rs) => rs.some((a, i) => rs.some((b, j) => i !== j && touch(a, b)))), 'a copy within one buffer whose regions touch end to end')
  type ImageRegion = { readonly from: { readonly level?: number; readonly layer?: number }; readonly to: { readonly level?: number; readonly layer?: number } }
  const inPlace = (r: ImageRegion): boolean => (r.from.level ?? 0) === (r.to.level ?? 0) && (r.from.layer ?? 0) === (r.to.layer ?? 0)
  const images = within('copyImage') as (readonly ImageRegion[])[]
  assert.ok(images.some((rs) => rs.filter(inPlace).length >= 2 && rs.some((r) => !inPlace(r))), 'a copy within one image with two regions in one level and layer, and one into another layer')
})

test('indirect: only the pass of the scene\'s own compute pipeline writes the indirect buffer (it has no copy-dst use), before the first indirect draw', async () => {
  const scene = SCENES.find((s) => s.name === 'indirect')
  assert.ok(scene !== undefined)
  const { instance, calls } = traced(['copyBuffer', 'updateBuffer', 'zeroBuffer', 'dispatch', 'drawIndirect', 'drawIndexedIndirect'])
  await scene.run(instance)
  const first = calls.findIndex((c) => c.method === 'drawIndirect' || c.method === 'drawIndexedIndirect')
  assert.ok(first >= 0)
  const args = calls[first].args[0]
  const made = calls.find((c) => c.method === 'createBuffer' && c.made === args)
  const use = (made?.args[0] as { readonly use?: readonly string[] } | undefined)?.use
  assert.ok(use !== undefined && use.includes('storage') && !use.includes('copy-dst'), `the indirect buffer's uses: ${use?.join(', ')}`)
  const into = (c: (typeof calls)[number]): unknown => (c.method === 'copyBuffer' ? c.args[1] : c.method === 'updateBuffer' || c.method === 'zeroBuffer' ? c.args[0] : undefined)
  assert.deepEqual(calls.filter((c) => into(c) === args).map((c) => c.method), [], 'no transfer command writes it')
  assert.ok(calls.slice(0, first).some((c) => c.method === 'dispatch'), 'a dispatch runs before the first indirect draw')
})

test('indirect: draws bound where a buffer holds nothing are skipped, and draws reach every instance element the instance buffer holds from where it is bound', () => {
  const reach = SCENE_PIPELINES.find((p) => p.name === 'vertex reach')
  assert.ok(reach !== undefined && reach.kind === 'render')
  const [vertex, instance] = reach.buffers
  const end = (a: { readonly offset: number; readonly format: string }): number => a.offset + (a.format === 'f32x4' ? 16 : a.format === 'f32x2' ? 8 : 4)
  const at = (k: 'vertex' | 'instance' | 'index') => INDIRECT_DRAWS.filter((d) => d.at?.[k] !== undefined)
  // Buffer 0 bound where none of its attributes has a whole element (vNone, and no attribute of it limits the draw).
  assert.ok(at('vertex').some((d) => d.kind === 'draw' && !d.drawn && d.args[0] > 0 && vertex.attributes.every((a) => INDIRECT_BYTES.vertex - (d.at?.vertex ?? 0) < end(a))), 'buffer 0 holding no element')
  // The instance buffer bound where it holds none (iNone).
  assert.ok(at('instance').some((d) => !d.drawn && d.args[1] > 0 && instance.attributes.every((a) => INDIRECT_BYTES.instance - (d.at?.instance ?? 0) < end(a))), 'the instance buffer holding no element')
  // The index buffer bound at its end (no index), an indexed draw with indices.
  assert.ok(at('index').some((d) => d.kind === 'u16' && !d.drawn && d.args[0] > 0 && d.at?.index === INDIRECT_BYTES.u16), 'the index buffer bound at its end')
  // Drawn, plain and indexed, with as many instances as the instance buffer holds from where it is bound.
  for (const kind of ['draw', 'u16'] as const) {
    assert.ok(at('instance').some((d) => d.kind === kind && d.drawn && d.args[1] === (INDIRECT_BYTES.instance - (d.at?.instance ?? 0)) / instance.stride), `${kind}: every instance element`)
  }
})

test('unwritten-position: the cells cover each vertex of B unwritten, two, all three, A\'s first and last, and none; the pipeline with every location taken draws in colours the other never gives', async () => {
  const is = (vs: readonly number[], want: readonly number[]): boolean => vs.length === want.length && want.every((v) => vs.includes(v))
  for (const b of [[0], [1], [2], [1, 2], [0, 1, 2]]) assert.ok(UNWRITTEN_CELLS.some((c) => is(c.b, b)), `B with ${b.join(', ')} unwritten`)
  for (const a of [[0], [2]]) assert.ok(UNWRITTEN_CELLS.some((c) => is(c.a, a)), `A with ${a.join(', ')} unwritten`)
  assert.ok(UNWRITTEN_CELLS.some((c) => c.a.length === 0 && c.b.length === 0), 'a cell with every position written')
  const scene = SCENES.find((s) => s.name === 'unwritten-position')
  assert.ok(scene !== undefined)
  const p = (await scene.run(soft())).pictures[0]
  assert.equal(p.format, 'rgba8')
  // Cells 0 to 7 (a free location) lie above y = 32, cells 8 to 15 (all 16 taken) below; the clear colour is in both.
  const clear = '32,64,96,255'
  const colours = (rows: readonly [number, number]): Set<string> => {
    const out = new Set<string>()
    for (let y = rows[0]; y < rows[1]; y++) {
      for (let x = 0; x < p.width; x++) {
        const texel = Array.from(p.bytes.subarray((y * p.width + x) * 4, (y * p.width + x + 1) * 4)).join(',')
        if (texel !== clear) out.add(texel)
      }
    }
    return out
  }
  const free = colours([0, 32])
  const taken = colours([32, 64])
  assert.ok(free.size > 0 && taken.size > 0, 'both pipelines draw')
  assert.deepEqual([...taken].filter((c) => free.has(c)), [], 'cells 8 to 15 show only colours cells 0 to 7 never show')
})

/** The rgba8 bytes a colour is written as. */
const bytesOf = (c: readonly number[]): string => c.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255)).join(',')

test('depth: each compare keeps its test draws exactly where it should, on depth16 and depth32f; the depth range, the planes, the read-only tests and the clamp land where the depths say', async () => {
  const scene = SCENES.find((s) => s.name === 'depth')
  assert.ok(scene !== undefined)
  const out = await scene.run(soft())
  // Which bands of a cell show its test draw: band 0 nearer, band 1 the base's own triangles drawn again by another
  // pipeline (equal), band 2 farther.
  const keeps: { readonly [compare: string]: string } = { 'never': '---', 'less': 'x--', 'equal': '-x-', 'less-equal': 'xx-', 'greater': '--x', 'not-equal': 'x-x', 'greater-equal': '-xx', 'always': 'xxx' }
  assert.deepEqual(DEPTH_COMPARES.map((t) => t.compare), Object.keys(keeps), 'every compare, once')
  const turned = (c: readonly number[]): readonly number[] => [1 - c[0], 1 - c[1], 1 - c[2], c[3]]
  for (const format of ['depth16', 'depth32f']) {
    const p = out.pictures.find((x) => x.name === `${format} colour`)
    assert.ok(p !== undefined && p.format === 'rgba8')
    const at = (x: number, y: number): string => Array.from(p.bytes.subarray((y * 64 + x) * 4, (y * 64 + x + 1) * 4)).join(',')
    DEPTH_COMPARES.forEach(({ compare }, c) => {
      const ox = 16 * (c % 4)
      const oy = 16 * Math.floor(c / 4)
      const shown = [0, 1, 2].map((b) => {
        const here = at(ox + 7, oy + 3 + 5 * b)
        const base = bytesOf(PALETTE[(c + b) % 10])
        const test = bytesOf(turned(PALETTE[(c + b + (b === 1 ? 0 : 5)) % 10]))
        assert.ok(here === base || here === test, `${format} ${compare} band ${b}: ${here}`)
        return here === test ? 'x' : '-'
      }).join('')
      assert.equal(shown, keeps[compare], `${format}: ${compare}`)
    })
    const row = (y: number, xs: readonly number[]): string[] => xs.map((x) => at(x, y))
    // The 0.5 test over the slope 0.25 + x / 64 flips at x = 16; over the flat 0.5, 0.4375 is kept and 0.5625 is not.
    assert.deepEqual(row(36, [15, 16]), [bytesOf(PALETTE[3]), bytesOf(turned(PALETTE[6]))], `${format}: the depth range`)
    assert.deepEqual(row(44, [8, 24]), [bytesOf(turned(PALETTE[7])), bytesOf(PALETTE[4])], `${format}: a depth range of no width`)
    // The near and far planes cut the slope at x = 40 and x = 56.
    const clear = bytesOf([0.125, 0.25, 0.375, 1])
    assert.deepEqual(row(40, [39, 40, 55, 56]), [clear, bytesOf(PALETTE[5]), bytesOf(PALETTE[5]), clear], `${format}: the planes`)
    // The read-only pass: less at 0.5 kept right of x = 32, greater-equal at 0.25 kept left of x = 16.
    assert.deepEqual(row(52, [31, 32]), [bytesOf(PALETTE[9]), bytesOf(turned(PALETTE[1]))], `${format}: read-only less`)
    assert.deepEqual(row(59, [15, 16]), [bytesOf(turned(PALETTE[2])), bytesOf(PALETTE[9])], `${format}: read-only greater-equal`)
  }
  // Unclipped, through the depth range 0.25 to 0.75: held to its ends where the slope runs past 0 and past 1, on
  // depth16 (as the format stores each depth) and on depth32f.
  const wanted = [1, 0.25, 0.25 + (32.5 - 16) / 64, 0.75, 0.75, 0.25]
  for (const format of ['depth16', 'depth32f'] as const) {
    const u = out.pictures.find((x) => x.name === `unclipped ${format}`)
    assert.ok(u !== undefined && u.format === format, `unclipped ${format}`)
    const size = FORMATS[format].bytes
    const stored = (v: number): string => {
      const b = new Uint8Array(size)
      encodeTexel(format, [v], b, 0)
      return Array.from(b).join(',')
    }
    const depth = (x: number, y: number): string => Array.from(u.bytes.subarray((y * 64 + x) * size, (y * 64 + x + 1) * size)).join(',')
    assert.deepEqual([depth(0, 4), depth(4, 4), depth(32, 4), depth(60, 4), depth(4, 12), depth(60, 12)], wanted.map(stored), `unclipped ${format}`)
  }
})

test('depth on an adapter without depth-unclipped: the run leaves out exactly the pictures its needs names, and draws every other one as with the feature', async () => {
  const scene = SCENES.find((s) => s.name === 'depth')
  assert.ok(scene !== undefined)
  const inner = softBackend()
  const without: Backend = {
    name: inner.name,
    adapters: () => inner.adapters().map((a) => ({ ...a, features: a.features.filter((f) => f !== 'depth-unclipped') })),
    open: (adapter, features, limits) => inner.open(adapter, features, limits),
  }
  const full = await scene.run(soft())
  const part = await scene.run(createInstance({ backends: [without] }))
  const needs = scene.needs ?? {}
  assert.ok(Object.keys(needs).length > 0)
  assert.deepEqual(part.pictures.map((p) => p.name), full.pictures.map((p) => p.name).filter((n) => !Object.hasOwn(needs, n)))
  for (const p of part.pictures) assert.equal(sha(p.bytes), sha(full.pictures.find((q) => q.name === p.name)?.bytes ?? new Uint8Array()), p.name)
})

/** A texel of an msaa picture in the format's units: the stored bytes of rgba8 and rgba8-srgb, the half floats of rgba16f. */
function msaaUnits(format: Format, bytes: Uint8Array, offset: number): number[] {
  if (format !== 'rgba16f') return Array.from(bytes.subarray(offset, offset + 4))
  const t: number[] = []
  decodeTexel(format, bytes, offset, t)
  return t
}

test('msaa: each resolved picture (rgba8, rgba8-srgb, rgba16f) mixes one, two and three samples of a shape, in more pixels than the edge budget, so a resolve that kept one sample fails', async () => {
  const scene = SCENES.find((s) => s.name === 'msaa')
  assert.ok(scene !== undefined)
  const out = await scene.run(soft())
  for (const format of ['rgba8', 'rgba8-srgb', 'rgba16f'] as const) {
    const p = out.pictures.find((x) => x.name === `msaa ${format}`)
    assert.ok(p !== undefined && p.format === format, format)
    const size = FORMATS[format].bytes
    // The background and the shapes' colours as the format stores them, in its units and in its bytes.
    const pureBytes = [MSAA_BACK, ...MSAA_COLOURS].map((c) => {
      const b = new Uint8Array(size)
      encodeTexel(format, c, b, 0)
      return b
    })
    const pure = pureBytes.map((b) => msaaUnits(format, b, 0))
    const texels = Array.from({ length: 64 * 64 }, (_, i) => msaaUnits(format, p.bytes, i * size))
    const mixed = texels.filter((t) => !pure.some((c) => c.every((v, k) => v === t[k])))
    assert.ok(mixed.length > 0.02 * 64 * 64 * 2, `${format}: ${mixed.length} mixed pixels`)
    // The first shape's colour over the background, by one, two and three samples of four: exact in rgba8 (a whole
    // number of units) and rgba16f (an exact binary fraction); in rgba8-srgb, whose resolve averages light, within
    // the 1 unit by which that differs from averaging the stored bytes (A26).
    const within = format === 'rgba8-srgb' ? 1 : 0
    for (const k of [1, 2, 3]) {
      const want = pure[0].map((b, i) => (b * (4 - k) + pure[1][i] * k) / 4)
      assert.ok(texels.some((t) => t.every((v, i) => Math.abs(v - want[i]) <= within)), `${format}: ${k} of 4 samples: ${want.join(',')}`)
    }
    // Each mixed pixel replaced by the pure colour nearest it, as a resolve that kept one sample would leave it.
    const gap = (a: readonly number[], t: readonly number[]): number => a.reduce((n, v, i) => n + Math.abs(v - t[i]), 0)
    const near = (t: readonly number[]): Uint8Array => pureBytes[pure.reduce((a, c, i) => (gap(c, t) < gap(pure[a], t) ? i : a), 0)]
    const one = { ...p, bytes: Uint8Array.from(texels.flatMap((t) => [...near(t)])) }
    assert.equal(compareImage(p, one, scene.tolerance(p)).ok, false, `${format}: a resolve that kept one sample`)
  }
})

test('msaa: shaded anywhere but at the pixel\'s centre, the rgba16f picture moves by MSAA_OFF_CENTRE x the squared distance in every pixel inside a shape, far past f16:2, and the 8-bit ones do not move', async () => {
  const scene = SCENES.find((s) => s.name === 'msaa')
  assert.ok(scene !== undefined)
  // The scene's pipelines given a vertex lens that hands the fragment lens a position (0.125, 0.375) of a pixel past
  // the one it draws at: a pixel's centre then reads the fourth standard sample's place, (0.625, 0.875) into the pixel,
  // as a GPU that shaded each sample, or interpolated at a sample, would. Coverage stays as it is.
  const b = lens('vertex')
  const p = b.input(0, 'f32x4')
  b.out(b.output(0, 'f32x4', { flat: true }), b.input(1, 'f32x4'))
  b.out(b.output(1, 'f32x2'), b.add(b.pick(p, 'xy'), b.make('f32x2', 0.125, 0.375)))
  const cw = b.pick(p, 'w')
  b.position(b.make('f32x4', b.mul(b.sub(b.mul(b.pick(p, 'x'), 2 / 64), 1), cw), b.mul(b.sub(1, b.mul(b.pick(p, 'y'), 2 / 64)), cw), b.mul(b.pick(p, 'z'), cw), cw))
  const offVertex = b.finish()
  type Calls = Record<string, (...a: unknown[]) => unknown>
  const moved = soft()
  const open = (moved as unknown as Calls).open.bind(moved)
  ;(moved as unknown as Calls).open = (...a: unknown[]) => {
    const device = open(...a) as Calls
    const create = device.createRenderPipeline.bind(device)
    device.createRenderPipeline = (info: unknown) => {
      const i = info as { readonly label?: string; readonly vertex: object }
      return create(i.label?.startsWith('msaa ') === true ? { ...i, vertex: { ...i.vertex, lens: device.createLens(offVertex) } } : i)
    }
    return device
  }
  const [centre, off] = [await scene.run(soft()), await scene.run(moved)]
  const pic = (o: SceneOutput, format: Format): ScenePicture => {
    const x = o.pictures.find((q) => q.name === `msaa ${format}`)
    assert.ok(x !== undefined)
    return x
  }
  for (const format of ['rgba8', 'rgba8-srgb'] as const) assert.equal(sha(pic(off, format).bytes), sha(pic(centre, format).bytes), `${format} does not move`)
  const shapes = MSAA_COLOURS.map((c) => c.map((v) => Math.round(v * 255)).join(','))
  const half = (q: ScenePicture, i: number): number[] => msaaUnits('rgba16f', q.bytes, i * 8)
  const shift = (10 / 64) * MSAA_OFF_CENTRE
  let inside = 0
  for (let i = 0; i < 64 * 64; i++) {
    const k = shapes.indexOf(Array.from(pic(centre, 'rgba8').bytes.subarray(i * 4, i * 4 + 4)).join(','))
    if (k < 0) continue
    inside++
    const colour = MSAA_COLOURS[k]
    assert.deepEqual(half(pic(centre, 'rgba16f'), i), colour, `pixel ${i}: shaded at its centre, the colour alone`)
    assert.deepEqual(half(pic(off, 'rgba16f'), i), [...colour.slice(0, 3).map((v) => v + shift), colour[3]], `pixel ${i}: shaded off its centre`)
  }
  assert.ok(inside > 0.02 * 64 * 64 * 4, `${inside} pixels inside a shape`)
  const q = pic(centre, 'rgba16f')
  assert.equal(compareImage(q, pic(off, 'rgba16f'), scene.tolerance(q)).ok, false, 'a run shaded off the centre fails msaa\'s rgba16f comparison')
})

test('msaa: every edge keeps clear of the four sample positions, a rectangle\'s (a quarter, a half or three quarters into a pixel) by 1/8 pixel, a slanted one by 1/64', () => {
  const samples: readonly Point[] = [[0.375, 0.125], [0.875, 0.375], [0.125, 0.625], [0.625, 0.875]]
  const key = (a: Point, b: Point): string => `${a[0]},${a[1]} ${b[0]},${b[1]}`
  for (const shape of [...MSAA_FIRST_SHAPES, ...MSAA_SECOND_SHAPES]) {
    const edges = new Set(shape.tris.flatMap((t) => [0, 1, 2].map((e) => key(t[e], t[(e + 1) % 3]))))
    for (const t of shape.tris) {
      for (let e = 0; e < 3; e++) {
        const a = t[e]
        const b = t[(e + 1) % 3]
        if (edges.has(key(b, a))) continue
        const dx = b[0] - a[0]
        const dy = b[1] - a[1]
        let least = Infinity
        for (let y = Math.floor(Math.min(a[1], b[1])) - 1; y <= Math.ceil(Math.max(a[1], b[1])); y++) {
          for (let x = Math.floor(Math.min(a[0], b[0])) - 1; x <= Math.ceil(Math.max(a[0], b[0])); x++) {
            for (const [sx, sy] of samples) {
              const px = x + sx
              const py = y + sy
              const k = Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / (dx * dx + dy * dy)))
              least = Math.min(least, Math.hypot(px - (a[0] + k * dx), py - (a[1] + k * dy)))
            }
          }
        }
        const slanted = dx !== 0 && dy !== 0
        assert.ok(least >= (slanted ? 1 / 64 : 1 / 8), `${key(a, b)}: ${least} px from a sample`)
        for (const v of [a, b]) assert.ok(Number.isInteger(v[0] * 16) && Number.isInteger(v[1] * 16), `${key(a, b)}: on the 1/16 pixel grid`)
      }
    }
  }
})

test('a scene pipeline has a vertex buffer with no attributes before one with attributes', () => {
  const hits = SCENE_PIPELINES.filter((s) => s.kind === 'render' && s.buffers.some((b, i) => b.attributes.length === 0 && s.buffers.slice(i + 1).some((c) => c.attributes.length > 0)))
  assert.ok(hits.length > 0, 'a back end that dropped such a layout and numbered the buffers after it anew would read the wrong buffer')
})

test('constants: every draw the scene lists shows in its picture, and nothing it does not list paints there', async () => {
  const scene = SCENES.find((s) => s.name === 'constants')
  assert.ok(scene !== undefined)
  const p = (await scene.run(soft())).pictures.find((x) => x.name === 'constants')
  assert.ok(p !== undefined && p.format === 'rgba8')
  // Each draw's square, from its triangles: [x0, y0, x1, y1].
  const boxes = scene.grid.map((tris) => {
    const xs = tris.flatMap((t) => t.map((v) => v[0]))
    const ys = tris.flatMap((t) => t.map((v) => v[1]))
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] as const
  })
  const inside = (b: readonly number[], x: number, y: number): boolean => x + 0.5 > b[0] && x + 0.5 < b[2] && y + 0.5 > b[1] && y + 0.5 < b[3]
  // The clear colour, 0.125 grey, is 32 in each channel; every draw paints another colour.
  const wrong: string[] = []
  for (let y = 0; y < p.height; y++) {
    for (let x = 0; x < p.width; x++) {
      const at = (y * p.width + x) * 4
      const painted = [32, 32, 32, 255].some((c, i) => p.bytes[at + i] !== c)
      if (painted !== boxes.some((b) => inside(b, x, y))) wrong.push(`${x},${y} ${painted ? 'painted by no listed draw' : 'left clear inside a listed draw'}`)
    }
  }
  assert.deepEqual(wrong.slice(0, 4), [], `${wrong.length} pixels`)
  // Each draw leaves a pixel that no later one covers, but for the first of two draws with identical constants.
  boxes.forEach((b, i) => {
    if (i + 1 < boxes.length && boxes[i + 1].every((v, k) => v === b[k])) return
    let shows = false
    for (let y = b[1]; y < b[3] && !shows; y++) for (let x = b[0]; x < b[2] && !shows; x++) shows = !boxes.slice(i + 1).some((c) => inside(c, x, y))
    assert.ok(shows, `draw ${i} (${b.join(', ')}) is hidden by later draws`)
  })
})

test('sampling: where a picture is compared exactly, a nearest filter reads the same texel anywhere within 1/8 texel of each coordinate, and the same level within 1/8 of each level', () => {
  /** texture.ts's wrap of a texel index into [0, n). */
  const wrapIndex = (i: number, n: number, mode: Wrap): number => {
    if (mode === 'clamp') return Math.min(n - 1, Math.max(0, i))
    const period = mode === 'repeat' ? n : 2 * n
    const r = i - period * Math.floor(i / period)
    return r < n ? r : period - 1 - r
  }
  /** texture.ts's coordinate: NaN reads 0, and the size is held to 2^24. */
  const hold = (u: number): number => (Number.isNaN(u) ? 0 : Math.max(-(2 ** 24), Math.min(2 ** 24, u)))
  let measured = 0
  let exactByConstruction = 0
  const exact = SAMPLE_PICTURES.filter((p) => p.exact)
  assert.deepEqual(exact.map((p) => p.image), ['rgba8', 'r32f'])
  for (const p of exact) {
    for (const g of p.groups) {
      const s = g.sampler
      assert.ok(s.mag === 'nearest' && s.min === 'nearest' && s.mip === 'nearest', `${p.name}: nearest filters and nearest mips only`)
      const wrap: readonly Wrap[] = typeof s.wrap === 'string' ? [s.wrap, s.wrap] : s.wrap === undefined ? ['clamp', 'clamp'] : [s.wrap[0], s.wrap[1]]
      const lodMin = s.lodMin ?? 0
      const lodMax = s.lodMax ?? 32
      const base = g.view?.levels.base ?? 0
      const last = (g.view?.levels.count ?? 4) - 1
      // The level a nearest mip picks: magnified at or below 0, else ceil(lod + 0.5) - 1, held to the view's last.
      const pick = (lod: number): number => (lod <= 0 ? 0 : Math.min(Math.ceil(lod + 0.5) - 1, last))
      for (const [u, v, level] of g.cases) {
        const lod = Number.isNaN(level) ? lodMin : Math.min(lodMax, Math.max(lodMin, level))
        const at = pick(lod)
        assert.ok(pick(lod - 1 / 8) === at && pick(lod + 1 / 8) === at, `${p.name}: level ${level} lies 1/8 or less from a switch to another level`)
        const size = Math.max(1, 8 >> (base + at))
        for (const [c, mode] of [[u, wrap[0]], [v, wrap[1]]] as const) {
          const x = hold(c)
          // NaN's 0 and the hold's 2^24 are whole numbers of texels that every step of a GPU's addressing keeps exact.
          if (x === 0 || Math.abs(x) === 2 ** 24) {
            assert.ok(Number.isNaN(c) || Math.abs(c) >= 2 ** 24, `${p.name}: the coordinate ${c} lies on a texel edge`)
            exactByConstruction++
            continue
          }
          const t = x * size
          // The texel just above t - 1/8 and the one just below t + 1/8: an edge exactly 1/8 away is far enough.
          assert.equal(wrapIndex(Math.floor(t - 1 / 8), size, mode), wrapIndex(Math.ceil(t + 1 / 8) - 1, size, mode), `${p.name}: the coordinate ${c} (${mode}) lies less than 1/8 texel from an edge at level ${base + at}`)
          measured++
        }
      }
    }
  }
  assert.ok(measured > 300 && exactByConstruction > 50, `${measured} coordinates measured, ${exactByConstruction} exact by construction`)
})

test('sampling: where a picture is compared within A7, a linear filter wraps only texel positions an f32 holds to 1/256 texel; the hold\'s 2^24 meets it under clamp alone', () => {
  let linear = 0
  for (const p of SAMPLE_PICTURES.filter((q) => !q.exact)) {
    for (const g of p.groups) {
      const s = g.sampler
      if (s.mag !== 'linear' && s.min !== 'linear') continue
      const wrap: readonly Wrap[] = typeof s.wrap === 'string' ? [s.wrap, s.wrap] : s.wrap === undefined ? ['clamp', 'clamp'] : [s.wrap[0], s.wrap[1]]
      for (const [u, v] of g.cases) {
        for (const [c, mode] of [[u, wrap[0]], [v, wrap[1]]] as const) {
          linear++
          // 8 texels at the first level: below 2^15 texels an f32 keeps 8 bits below the texel's unit.
          if (mode !== 'clamp' && !Number.isNaN(c)) assert.ok(Math.abs(c * 8) < 2 ** 15, `${p.name}: a linear filter wraps the coordinate ${c} (${mode})`)
        }
      }
    }
  }
  assert.ok(linear > 200, `${linear} coordinates`)
})

test('sampling: each picture\'s groups fit its 16 rows of cells; every case of a group is drawn, and only cells below the last group sample nothing', () => {
  for (const p of SAMPLE_PICTURES) {
    const cells = cellCases(p)
    assert.equal(cells.length, 256)
    for (const g of p.groups) for (const c of g.cases) assert.ok(cells.includes(c), `${p.name}: a case is drawn`)
    const used = cells.findLastIndex((c) => c !== null)
    assert.ok(cells.slice(0, used + 1).every((c) => c !== null), `${p.name}: no empty cell between groups`)
    assert.equal((used + 1) % 16, 0, `${p.name}: each group fills its last row`)
  }
})

test('lod: one plane in perspective (1/w, u/w and v/w affine in the picture across both triangles, so they meet without a crease), its level running from magnified to past the last level', async () => {
  // Each vertex: clip x, y, z, w, then u, v; the six vertices name four corners.
  const corners = new Map<string, readonly number[]>()
  for (let i = 0; i < 6; i++) {
    const [x, y, , w, u, v] = LOD_VERTICES.subarray(i * 8, i * 8 + 8)
    corners.set(`${(x / w + 1) * 32},${(1 - y / w) * 32}`, [(x / w + 1) * 32, (1 - y / w) * 32, 1 / w, u / w, v / w])
  }
  assert.deepEqual([...corners.keys()].sort(), ['0,0', '0,64', '64,0', '64,64'], 'the plane fills the picture')
  const [a, b, c, d] = ['0,0', '64,0', '0,64', '64,64'].map((k) => corners.get(k) ?? [])
  // An affine function of the picture takes at the fourth corner of a rectangle the sum of two corners less the third.
  for (let k = 2; k < 5; k++) assert.ok(Math.abs(d[k] - (b[k] + c[k] - a[k])) < 1e-9, `quantity ${k}: not affine`)
  const scene = SCENES.find((s) => s.name === 'lod')
  assert.ok(scene !== undefined)
  const p = (await scene.run(soft())).pictures[0]
  const red = (x: number, y: number): number => p.bytes[(y * 64 + x) * 4]
  for (let x = 0; x < 64; x++) {
    assert.equal(red(x, 0), 136, 'the far edge reads the last level (40 + 16 x 6)')
    assert.equal(red(x, 63), 40, 'the near edge is magnified and reads the first')
    for (let y = 1; y < 64; y++) assert.ok(red(x, y) <= red(x, y - 1), `column ${x}: the level falls toward the near edge`)
  }
})

test('discard-deriv: a discard parts quads, so surviving pixels take a discarded neighbour\'s own value in their rates; a write before the discard stays and none after it; the sample reads level 1 at its texel centres', async () => {
  const scene = SCENES.find((s) => s.name === 'discard-deriv')
  assert.ok(scene !== undefined)
  const out = await scene.run(soft())
  const d = out.pictures.find((p) => p.name === 'derivatives')
  const w = out.words.find((x) => x.name === 'discard-deriv words')
  assert.ok(d !== undefined && d.format === 'rgba32f' && w !== undefined)
  const f = new Float32Array(d.bytes.buffer, d.bytes.byteOffset, d.bytes.byteLength / 4)
  const words = w.words
  const tris = scene.grid.flat()
  const covered = (x: number, y: number): boolean => tris.some((t) => inside(t, x + 0.5, y + 0.5))
  const discarded = (x: number, y: number): boolean => (3 * x + 5 * y) % 7 < 2
  const SENTINEL = 0xeeeeeeee
  let fromHelper = 0
  let partial = 0
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      const p = 64 * y + x
      const [w0, w1, w2] = words.subarray(3 * p, 3 * p + 3)
      if (!covered(x, y)) {
        assert.deepEqual([w0, w1, w2], [SENTINEL, SENTINEL, SENTINEL], `${x},${y}: not covered, nothing written`)
        continue
      }
      assert.equal(w0, x * 256 + y + 1, `${x},${y}: the write before the discard`)
      if (discarded(x, y)) {
        assert.deepEqual([w1, w2], [SENTINEL, SENTINEL], `${x},${y}: discarded, nothing written after`)
        continue
      }
      // Level 1's texel at this pixel: the level is exactly 1, and the coordinate a texel centre (no A7, no A8).
      const [r, g, b, a] = derivTexel(x % 32, y % 32, 1)
      assert.equal(w1, (r | (g << 8) | (b << 16) | (a << 24)) >>> 0, `${x},${y}: the sample`)
      // The fine rate along x, in the row: the plain rate is the other frag-coord, y + 0.5; next to a discarded pixel
      // the helper's doubled value shows instead.
      const nx = x ^ 1
      const ny = y ^ 1
      const plain = (k: number): number => (k === 0 ? y + 0.5 : x + 0.5)
      const t = (px: number, py: number): number => (px + 0.5) * (py + 0.5) * (discarded(px, py) ? 2 : 1)
      const at = 4 * p
      assert.equal(f[at], (x & 1) === 0 ? t(nx, y) - t(x, y) : t(x, y) - t(nx, y), `${x},${y}: dx`)
      assert.equal(f[at + 1], (y & 1) === 0 ? t(x, ny) - t(x, y) : t(x, y) - t(x, ny), `${x},${y}: dy`)
      if (discarded(nx, y) && f[at] !== plain(0)) fromHelper++
      if (discarded(x, ny) && f[at + 1] !== plain(1)) fromHelper++
      if (!covered(nx, y) || !covered(x, ny)) partial++
    }
  }
  assert.ok(fromHelper >= 400, `rates that take a discarded neighbour's own value: ${fromHelper}`)
  assert.ok(partial >= 32, `surviving pixels in quads the shapes cover in part: ${partial}`)
  // Only the rates of the interpolated values are compared within A2 (DERIV_RATES); the rates of frag-coord, the
  // sample and the words are exact.
  for (const p of out.pictures) {
    if (p.name === 'interpolated') assert.equal(scene.tolerance(p), DERIV_RATES)
    else assert.equal(scene.tolerance(p).cls.c, 'exact', p.name)
  }
  // DERIV_RATES takes each rate as a difference of two interpolated values below 1 in magnitude: slot 0's x and y,
  // perspective-correct, at every pixel centre of a quad one of the triangles covers in part or whole (its helpers'
  // centres included), stay below 1.
  let most = 0
  for (const tri of DERIV_SHAPES.flat()) {
    const [[x0, y0, w0, a0], [x1, y1, w1, a1], [x2, y2, w2, a2]] = tri
    const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)
    const shape: Tri = [[x0, y0], [x1, y1], [x2, y2]]
    for (let y = 0; y < 64; y++) {
      for (let x = 0; x < 64; x++) {
        if (![0, 1, 2, 3].some((k) => inside(shape, (x & ~1) + (k & 1) + 0.5, (y & ~1) + (k >> 1) + 0.5))) continue
        const b1 = ((x + 0.5 - x0) * (y2 - y0) - (x2 - x0) * (y + 0.5 - y0)) / area
        const b2 = ((x1 - x0) * (y + 0.5 - y0) - (x + 0.5 - x0) * (y1 - y0)) / area
        const b0 = 1 - b1 - b2
        const d = b0 / w0 + b1 / w1 + b2 / w2
        for (const c of [0, 1]) most = Math.max(most, Math.abs((b0 * a0[c] / w0 + b1 * a1[c] / w1 + b2 * a2[c] / w2) / d))
      }
    }
  }
  assert.ok(most < 1, `slot 0's x and y reach ${most}`)
  assert.deepEqual(DERIV_RATES.cls, { c: 'f32', rel: 0, abs: 2 * Math.max(2 ** -16 * 1, 2 ** -20) }, 'twice A2\'s bound for one value below 1')
})

/** Every instruction of a module's body, nested ones included, with the number of loops around it. */
function instructions(body: readonly Inst[], loops = 0): { readonly i: Inst; readonly loops: number }[] {
  return body.flatMap((i) => [
    { i, loops },
    ...(i.op === 'if' ? [...instructions(i.then, loops), ...instructions(i.else, loops)] : i.op === 'loop' ? instructions(i.body, loops + 1) : []),
  ])
}

/** How deep the number fields of a block sit: the top block's fields at 0, a nested block's or an array's contents one deeper. */
function fieldDepth(b: Block, level = 0): number {
  const of = (t: DataType, l: number): number => (typeof t === 'string' ? l : 'struct' in t ? fieldDepth(t.struct, l + 1) : of(t.array, l + 1))
  return Math.max(...b.fields.map((f) => of(f.type, level)))
}

test('limits: the scene sits at the limits it names', () => {
  const pipe = (name: string) => {
    const p = SCENE_PIPELINES.find((x) => x.name === name)
    assert.ok(p !== undefined, name)
    return p
  }
  const values = pipe('limits: 16 values')
  const facing = pipe('limits: 15 values and front-facing')
  assert.ok(values.kind === 'render' && facing.kind === 'render' && values.fragment !== null && facing.fragment !== null)
  const reads = (m: LensModule, name: string): boolean => instructions(m.body).some(({ i }) => i.op === 'builtin' && i.name === name)
  for (const p of [values, facing]) {
    assert.equal(p.buffers.length, SOFT_LIMITS.vertexBuffers, `${p.name}: vertex buffers`)
    assert.deepEqual(p.buffers.flatMap((b) => b.attributes.map((a) => a.slot)).sort((a, b) => a - b), Array.from({ length: SOFT_LIMITS.vertexAttributes }, (_, k) => k), `${p.name}: attributes`)
    assert.equal(p.vertex.inputs.length, SOFT_LIMITS.vertexAttributes)
    assert.equal(p.outputs.length, SOFT_LIMITS.colorAttachments, `${p.name}: colour attachments`)
    // WebGPU's count: each format first rounds the count up to its alignment, then adds its cost.
    let bytes = 0
    let unaligned = 0
    for (const o of p.outputs) {
      assert.ok(o !== null)
      bytes = Math.ceil(bytes / FORMATS[o.format].colorAlign) * FORMATS[o.format].colorAlign + FORMATS[o.format].colorCost
      unaligned += FORMATS[o.format].colorCost
    }
    assert.equal(bytes, SOFT_LIMITS.colorBytes, `${p.name}: colour bytes`)
    assert.ok(unaligned < bytes, `${p.name}: the count reaches the limit only through an alignment`)
  }
  assert.equal(values.vertex.outputs.length, SOFT_LIMITS.interStage)
  assert.equal(values.fragment.inputs.length, SOFT_LIMITS.interStage)
  assert.equal(reads(values.fragment, 'front-facing'), false)
  assert.equal(facing.vertex.outputs.length, SOFT_LIMITS.interStage - 1)
  assert.equal(facing.fragment.inputs.length, SOFT_LIMITS.interStage - 1)
  assert.equal(reads(facing.fragment, 'front-facing'), true)
  // Workgroups of the limit's invocations, one reaching the limit along x and one along z.
  const groups = SCENE_PIPELINES.filter((p) => p.name.startsWith('limits: workgroup '))
  assert.equal(groups.length, 2)
  for (const g of groups) {
    assert.ok(g.kind === 'compute')
    assert.equal(g.module.group[0] * g.module.group[1] * g.module.group[2], SOFT_LIMITS.groupInvocations, g.name)
  }
  assert.ok(groups.some((g) => g.kind === 'compute' && g.module.group[0] === SOFT_LIMITS.groupSize[0]), 'x at its limit')
  assert.ok(groups.some((g) => g.kind === 'compute' && g.module.group[2] === SOFT_LIMITS.groupSize[2]), 'z at its limit')
  // Variables of exactly varBytes, each counted once at its rounded size, in loops nested to the depth bound.
  const vars = pipe('limits: variables at varBytes')
  assert.ok(vars.kind === 'compute')
  const all = instructions(vars.module.body)
  const size = (t: ValueType): number => {
    const p = placeValue(t as Parameters<typeof placeValue>[0])
    return Math.ceil(p.size / p.align) * p.align
  }
  assert.equal(all.reduce((n, { i }) => n + (i.op === 'var' ? size(i.t) : 0), 0), LENS_LIMITS.varBytes)
  assert.equal(Math.max(...all.map(({ loops }) => loops)), LENS_LIMITS.depth)
  // Blocks nested to the bound in both spaces.
  const nested = pipe('limits: blocks nested 8 deep')
  assert.ok(nested.kind === 'compute')
  const blocks = nested.module.resources.flatMap((r) => (r.kind === 'uniform' || r.kind === 'storage' ? [r] : []))
  assert.deepEqual(blocks.map((r) => r.kind).sort(), ['storage', 'uniform'])
  for (const r of blocks) assert.equal(fieldDepth(r.block), LENS_LIMITS.nesting, `${r.kind}: the depth of its number fields`)
})

test('edgeClearance measures the distance from pixel centres to the edges', () => {
  const tri = (a: [number, number], b: [number, number], c: [number, number]): Tri => [a, b, c]
  const close = (a: number, b: number) => Math.abs(a - b) < 1e-12
  // x + y = 4.5 against centres whose x + y is a whole number: half a pixel along the diagonal.
  assert.ok(close(edgeClearance([[tri([0, 0], [4.5, 0], [0, 4.5])]], 8, 8), Math.SQRT1_2 / 2))
  assert.ok(close(edgeClearance([[tri([1, 1], [5.5, 1], [1, 5.5])]], 8, 8), Math.SQRT1_2 / 2))
  assert.equal(edgeClearance([[tri([0, 0], [4, 0], [0, 4])]], 8, 8), 0, 'x + y = 4 passes through (2.5, 1.5)')
  assert.equal(edgeClearance([[tri([2.5, 0], [2.5, 4], [6, 4])]], 8, 8), 0, 'an edge through a centre')
  assert.equal(edgeClearance([[tri([2.375, 0], [2.375, 4], [6.375, 0])]], 8, 8), 0.125, 'x = 2.375 is 1/8 from x = 2.5')
  assert.ok(edgeClearance([[tri([2.38, 0], [2.38, 4], [6.38, 0])]], 8, 8) < 0.125)
  // A square from (2, 2) to (6, 6) as two triangles: their shared diagonal x + y = 8 passes through (3.5, 4.5).
  const halves = [tri([2, 2], [6, 2], [2, 6]), tri([6, 2], [6, 6], [2, 6])]
  assert.equal(edgeClearance([halves], 8, 8), 0.5, 'inside one shape the shared diagonal is no edge of the picture')
  assert.equal(edgeClearance([[halves[0]], [halves[1]]], 8, 8), 0, 'between two shapes it is')
  assert.equal(edgeClearance([[halves[0], tri([6, 2], [2, 6], [6, 6])]], 8, 8), 0, 'an edge run the same way twice is not shared')
})

// ---------------------------------------------------------------------------------------------------
// WGSL_ACCURACY

const span = (v: Interval | null): readonly [number, number] => {
  assert.ok(v !== null, 'a bound')
  return [v.lo, v.hi]
}
const holds = (v: Interval | null, x: number): boolean => v !== null && v.lo <= x && x <= v.hi

test('WGSL_ACCURACY: the table\'s bounds at spot inputs', () => {
  const A = WGSL_ACCURACY
  // sin and cos: absolute 2^-11 inside [-pi, pi], nothing outside.
  assert.deepEqual(span(A.sin([1])), [Math.sin(1) - 2 ** -11, Math.sin(1) + 2 ** -11])
  assert.deepEqual(span(A.cos([0])), [1 - 2 ** -11, 1 + 2 ** -11])
  assert.equal(A.cos([4]), null)
  assert.equal(A.sin([3.5]), null)
  // exp and exp2: 3 + 2 abs(x) ULP; nothing where the result overflows.
  assert.deepEqual(span(A.exp([1])), [Math.exp(1) - 5 * 2 ** -22, Math.exp(1) + 5 * 2 ** -22])
  // ULP(x) is WGSL's: the smaller gap at a power of two, so ULP(1024) is 2^-14.
  assert.deepEqual(span(A.exp2([10])), [1024 - 23 * 2 ** -14, 1024 + 23 * 2 ** -14])
  assert.ok(A.exp([88]) !== null)
  assert.equal(A.exp([89]), null)
  assert.equal(A.exp([100]), null)
  // log and log2: absolute 2^-21 inside [0.5, 2], 3 ULP outside, nothing at or below zero.
  assert.deepEqual(span(A.log([1.5])), [Math.log(1.5) - 2 ** -21, Math.log(1.5) + 2 ** -21])
  assert.deepEqual(span(A.log([8])), [Math.log(8) - 3 * 2 ** -22, Math.log(8) + 3 * 2 ** -22])
  assert.deepEqual(span(A.log2([4])), [2 - 3 * 2 ** -23, 2 + 3 * 2 ** -23])
  assert.equal(A.log([0]), null)
  assert.equal(A.log([-1]), null)
  // inverseSqrt: 2 ULP; sqrt inherited from 1 / inverseSqrt (2.5 ULP more).
  assert.deepEqual(span(A.rsqrt([4])), [0.5 - 2 * 2 ** -25, 0.5 + 2 * 2 ** -25])
  assert.equal(A.rsqrt([0]), null)
  // sqrt(4) = 1 / inverseSqrt(4): the quotients run from 1 / (0.5 + 2^-24) to 1 / (0.5 - 2^-24), across 2, and those
  // just above 2 have ULP 2^-22, so the low end is 2 - 2.5 2^-22, not the bound at 1 / (0.5 + 2^-24).
  const sq = span(A.sqrt([4]))
  const top = 1 / (0.5 - 2 ** -24)
  assert.deepEqual(sq, [2 - 2.5 * 2 ** -22, top + 2.5 * ulpOf(top)])
  assert.equal(ulpOf(top), 2 ** -22)
  assert.equal(A.sqrt([-1]), null)
  // atan and atan2: 4096 ULP; atan2 bounds nothing with a zero argument.
  assert.deepEqual(span(A.atan2([1, 1])), [Math.atan2(1, 1) - 4096 * 2 ** -24, Math.atan2(1, 1) + 4096 * 2 ** -24])
  assert.equal(ulpOf(Math.atan2(1, 1)), 2 ** -24)
  assert.equal(A.atan2([1, 0]), null)
  assert.equal(A.atan2([0, 1]), null)
  assert.equal(A.atan2([Infinity, 1]), null, 'y must be finite')
  assert.equal(A.atan2([-Infinity, 1]), null)
  assert.equal(A.atan2([1, Infinity]), null)
  assert.deepEqual(span(A.atan([1])), [Math.atan(1) - 4096 * 2 ** -24, Math.atan(1) + 4096 * 2 ** -24])
  // asin and acos: at least the absolute bound; nothing outside [-1, 1].
  const as = span(A.asin([0.5]))
  assert.ok(as[0] <= Math.PI / 6 - 6.81e-5 && as[1] >= Math.PI / 6 + 6.81e-5)
  assert.equal(A.acos([2]), null)
  // pow: inherited from exp2(y log2(x)); a negative base only with a whole exponent.
  assert.equal(A.pow([-8, 1 / 3]), null)
  assert.equal(A.pow([0, 2]), null)
  assert.ok(holds(A.pow([-2, 3]), -8) && span(A.pow([-2, 3]))[1] < 0, 'an odd exponent keeps the sign')
  assert.ok(holds(A.pow([-2, 2]), 4))
  assert.ok(holds(A.pow([2, 0.5]), Math.SQRT2))
  // length, normalize, distance: inherited.
  // length(3, 4): 9 + 16 = 25 is exact (correctly rounded is the value itself when it is an f32), inverseSqrt(25) is
  // 0.2 within 2 ULP(0.2) = 2^-25, 1 / that is 5 within 25 2^-25, and the division adds 2.5 ULP(5): 4.0625 ULP(5) in all.
  const len = span(A.length([3, 4]))
  assert.ok(Math.abs(len[0] - (5 - 4.0625 * 2 ** -21)) < 2 ** -40 && Math.abs(len[1] - (5 + 4.0625 * 2 ** -21)) < 2 ** -40, `length(3, 4): ${len}`)
  assert.ok(holds(A.length([-2]), 2))
  assert.ok(holds(A.normalize([3, 4], 1), 0.8))
  assert.ok(holds(A.normalize([3, 4]), 0.6))
  assert.equal(A.normalize([0, 0], 0), null)
  assert.ok(holds(A.distance([1, 1, 4, 5]), 5))
  // Correctly rounded: 1 - 2^-60 is no f32, so either neighbour, 1 - 2^-24 or 1; 1 - 0 is 1 alone.
  assert.ok(span(A.distance([1, 2 ** -60]))[0] < span(A.distance([1, 0]))[0])
  assert.ok(span(A.distance([1, 2 ** -60]))[0] <= 1 - 2 ** -24)
  assert.ok(holds(A.tan([0.5]), Math.tan(0.5)))
})

test('ulpOf: WGSL\'s ULP, the smallest gap between f32 values a <= x <= b, so the smaller gap at a power of two', () => {
  assert.equal(ulpOf(1), 2 ** -24, 'between 1 - 2^-24 and 1')
  assert.equal(ulpOf(1 + 2 ** -30), 2 ** -23, 'just above 1, between 1 and 1 + 2^-23')
  assert.equal(ulpOf(1.5), 2 ** -23)
  assert.equal(ulpOf(2), 2 ** -23)
  assert.equal(ulpOf(1024), 2 ** -14)
  assert.equal(ulpOf(-0.75), 2 ** -24)
  assert.equal(ulpOf(-0.5), 2 ** -25)
  assert.equal(ulpOf(2 ** -125), 2 ** -149)
  assert.equal(ulpOf(2 ** -126), 2 ** -149, 'the smallest normal: subnormals below are 2^-149 apart too')
  assert.equal(ulpOf(2 ** -130), 2 ** -149)
  assert.equal(ulpOf(3.4028234663852886e38), 2 ** 104)
  assert.equal(ulpOf(Infinity), Infinity)
})

test('WGSL_ACCURACY: the inherited bounds, composed by hand at spot inputs (tan, asin, acos, normalize, distance)', () => {
  const A = WGSL_ACCURACY
  const near = (got: Interval | null, lo: number, hi: number, what: string): void => {
    const [a, b] = span(got)
    assert.ok(Math.abs(a - lo) <= 2 ** -40 && Math.abs(b - hi) <= 2 ** -40, `${what}: [${a}, ${b}], not [${lo}, ${hi}]`)
  }
  /** A k-ULP bound at the ends of an interval of exact results (none of these intervals holds a power of two). */
  const widen = (lo: number, hi: number, k: number): [number, number] => [lo - k * ulpOf(lo), hi + k * ulpOf(hi)]
  // tan(x), inherited from sin(x) / cos(x): each within 2^-11, then the division's 2.5 ULP.
  const e = 2 ** -11
  near(A.tan([0.5]), ...widen((Math.sin(0.5) - e) / (Math.cos(0.5) + e), (Math.sin(0.5) + e) / (Math.cos(0.5) - e), 2.5), 'tan(0.5)')
  // normalize(3, 4, 12), lane 0: 3 / length; the length is 1 / inverseSqrt(169), inverseSqrt within 2 ULP(1 / 13) = 2 2^-27
  // and the division within 2.5 ULP; then 3 / length within 2.5 ULP. The dot product 9 + 16 + 144 is exact.
  const len = widen(1 / (1 / 13 + 2 * 2 ** -27), 1 / (1 / 13 - 2 * 2 ** -27), 2.5)
  near(A.normalize([3, 4, 12], 0), ...widen(3 / len[1], 3 / len[0], 2.5), 'normalize(3, 4, 12).x')
  // distance((1, 2), (4, 6.5)), inherited from length((1, 2) - (4, 6.5)): -3 and -4.5 exact, 9 + 20.25 = 29.25 exact.
  const r = widen(1 / Math.sqrt(29.25), 1 / Math.sqrt(29.25), 2)
  near(A.distance([1, 2, 4, 6.5]), ...widen(1 / r[1], 1 / r[0], 2.5), 'distance((1, 2), (4, 6.5))')
  // asin(0.5): the worse of absolute 6.81e-5 and atan2(0.5, sqrt(1 - 0.25)), 4096 ULP over sqrt(0.75)'s interval.
  const q = widen(1 / Math.sqrt(0.75), 1 / Math.sqrt(0.75), 2)
  const root = widen(1 / q[1], 1 / q[0], 2.5)
  const as = widen(Math.atan2(0.5, root[1]), Math.atan2(0.5, root[0]), 4096)
  near(A.asin([0.5]), Math.min(as[0], Math.asin(0.5) - 6.81e-5), Math.max(as[1], Math.asin(0.5) + 6.81e-5), 'asin(0.5)')
  // acos(x) at the f32 nearest 0.3: the worse of absolute 6.77e-5 and atan2(sqrt(1 - x x), x), whose 4096 ULP(1.27) = 2^-11
  // dominate; x x and 1 - x x round, so the interval of the sqrt adds a little.
  const x = Math.fround(0.3)
  const [lo, hi] = span(A.acos([x]))
  assert.ok(lo <= Math.acos(x) - 2 ** -11 && hi >= Math.acos(x) + 2 ** -11, `acos: at least 4096 ULP: [${lo}, ${hi}]`)
  assert.ok(lo >= Math.acos(x) - 2 ** -11 - 2 ** -20 && hi <= Math.acos(x) + 2 ** -11 + 2 ** -20, `acos: little more than 4096 ULP: [${lo}, ${hi}]`)
})

test('compareWords: acc bounds k ULP of WGSL at a power of two, one step past them refused', () => {
  const steps = (x: number, n: number): number => wordOf(x) + n
  const exp2 = (g: number) => compareWords(w32(wordOf(1024)), w32(g), [{ c: 'acc', fn: 'exp2', x: [10] }]).ok
  // 23 ULP(1024) = 23 2^-14: f32 steps are 2^-13 above 1024 and 2^-14 below.
  assert.ok(exp2(steps(1024, 11)))
  assert.equal(exp2(steps(1024, 12)), false, '24 2^-14 above')
  assert.ok(exp2(steps(1024, -23)))
  assert.equal(exp2(steps(1024, -24)), false, '24 2^-14 below')
  const rsqrt = (g: number) => compareWords(w32(wordOf(0.5)), w32(g), [{ c: 'acc', fn: 'rsqrt', x: [4] }]).ok
  // 2 ULP(0.5) = 2^-24: one step above 0.5, two below.
  assert.ok(rsqrt(steps(0.5, 1)))
  assert.equal(rsqrt(steps(0.5, 2)), false)
  assert.ok(rsqrt(steps(0.5, -2)))
  assert.equal(rsqrt(steps(0.5, -3)), false)
  // length(3, 4) within 4.0625 ULP(5): four steps either side, not five.
  const length = (g: number) => compareWords(w32(wordOf(5)), w32(g), [{ c: 'acc', fn: 'length', x: [3, 4] }]).ok
  assert.ok(length(steps(5, 4)) && length(steps(5, -4)))
  assert.equal(length(steps(5, 5)), false)
  assert.equal(length(steps(5, -5)), false)
})

test('compareWords: fma keeps the larger gap at a power of two, where rounding twice can land one step above', () => {
  // a b + c rounded once to 1, rounded twice (a b first) to 1 + 2^-23, with a b tiny: |g - r| = 2^-23 > ULP(1).
  assert.ok(compareWords(w32(ONE), w32(ONE + 1), [{ c: 'fma', ab: 2 ** -30 }]).ok)
  assert.equal(compareWords(w32(ONE), w32(ONE + 2), [{ c: 'fma', ab: 2 ** -30 }]).ok, false)
})

// ---------------------------------------------------------------------------------------------------
// The corpus

test('corpus: every scene pipeline (fuzz-int\'s 32 programs among them), the families, the goldens, the bounds, 32 fuzzed modules and the kernels', () => {
  const entries = corpus()
  const names = entries.map((e) => e.name)
  assert.equal(new Set(names).size, names.length, 'names are unique')
  const count = (prefix: string) => names.filter((n) => n.startsWith(prefix)).length
  assert.equal(count('scene: '), SCENE_PIPELINES.length)
  assert.ok(SCENE_PIPELINES.length > 0)
  for (const family of ['unary', 'binary', 'ternary', 'convert', 'build']) assert.ok(count(`family: ${family} `) > 0, `the ${family} family`)
  assert.ok(count('golden: ') >= 20)
  assert.equal(count('bounds: '), 4)
  assert.equal(count('fuzz: '), 32)
  assert.equal(count('scene: fuzz-int '), 32)
  const entry = (name: string) => entries.find((e) => e.name === name)
  assert.equal(entry('scene: strips')?.topology, 'triangle-strip')
  // The live value goes to the lowest free location; with all 16 taken there is none, and only the NaN position is left (A17).
  assert.deepEqual(entry('scene: unwritten position, a location free')?.modules.map((m) => m.options.live), [1, 1])
  assert.deepEqual(entry('scene: unwritten position, all locations taken')?.modules.map((m) => m.options.live), [null, null])
  assert.deepEqual(names.filter((n) => n.startsWith('kernel: ')), ['kernel: draws', 'kernel: dispatches'])
  for (const e of entries) {
    assert.ok(e.modules.length >= 1 && e.modules.length <= 2, e.name)
    if (e.kind === 'render') assert.ok(e.buffers !== undefined && e.outputs !== undefined, `${e.name}: a render entry carries its vertex buffers and outputs`)
    for (const m of e.modules) assert.equal(m.options.arithmetic, 'native', `${e.name}: only native arithmetic until PR 10`)
  }
})

test('corpus: every entry lowers to WGSL without a throw, the same twice', () => {
  const entries = corpus()
  const first = entries.map((e) => lowerEntry(e))
  const again = corpus().map((e) => lowerEntry(e))
  assert.deepEqual(again, first)
  entries.forEach((e, i) => {
    const code = first[i]
    assert.equal(code.length, e.modules.length)
    e.modules.forEach((m, j) => assert.ok(code[j].includes(`@${m.module.stage}`), `${e.name}: a ${m.module.stage} entry point`))
  })
})

test('fuzzModule: a seed gives one module; different seeds give different modules', () => {
  const lower = (seed: number): string => {
    const module = fuzzModule(seed)
    const storage = module.resources.map((r) => (r.kind === 'storage' ? (r.writable ? 'read_write' as const : 'read' as const) : null))
    return lowerEntry({ name: 'f', kind: 'compute', modules: [{ module, options: { storage, outputs: [], vertexRate: 0, live: null, arithmetic: 'native' } }] })[0]
  }
  assert.equal(lower(7), lower(7))
  assert.notEqual(lower(7), lower(8))
})

// ---------------------------------------------------------------------------------------------------
// The import closure (design section 15.4; section 14.1 serves these files to the page with types stripped)

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const ALLOWED = ['src/07_Execute_Actions/terminal/nightglass', 'src/01_Initialize_World'].map((d) => resolve(ROOT, d) + sep)
/**
 * The check's own entry: the one module the stub page of tools/browser/nightglass.mjs imports (nightglassCheck.test.ts
 * holds the stub to it). The walk starts there, so it covers every file the page loads: the scenes and the comparison
 * it imports, the back end, the planner, the encoder and the kernels, the Nightglass folder.
 */
const CHECK_ENTRY = 'src/01_Initialize_World/nightglassCheck.ts'

/** Static imports and re-exports (over several lines too), side-effect imports, and dynamic imports. */
const STATIC = /(?:^|;)[ \t]*(?:import|export)\b((?:(?!\n[ \t]*(?:import|export)\b)[^;'"`])*?)\bfrom\s*['"]([^'"]+)['"]/gm
const BARE = /(?:^|;)[ \t]*import\s*['"]([^'"]+)['"]/gm
const DYNAMIC = /\bimport\s*\(\s*([^)]*?)\s*\)/g
/** A relative path to a `.ts` file, with no query (`?raw`) and no fragment. */
const RELATIVE_TS = /^\.\.?\/[^?#]*\.ts$/

/** The source with comments blanked (line breaks kept) and strings left as they are. */
function uncommented(src: string): string {
  let out = ''
  let state: 'code' | 'line' | 'block' | "'" | '"' | '`' = 'code'
  for (let i = 0; i < src.length; i++) {
    const c = src[i]
    const next = src[i + 1]
    if (state === 'code') {
      if (c === '/' && next === '/') state = 'line'
      else if (c === '/' && next === '*') state = 'block'
      else if (c === "'" || c === '"' || c === '`') state = c
      out += state === 'line' || state === 'block' ? ' ' : c
    } else if (state === 'line') {
      if (c === '\n') state = 'code'
      out += c === '\n' ? c : ' '
    } else if (state === 'block') {
      if (c === '*' && next === '/') {
        out += '  '
        i++
        state = 'code'
      } else out += c === '\n' ? c : ' '
    } else {
      out += c
      if (c === '\\') {
        out += next ?? ''
        i++
      } else if (c === state || (c === '\n' && state !== '`')) state = 'code'
    }
  }
  return out
}

/** Every specifier a source names (type-only imports included, since the rule is for every specifier). */
function specifiers(src: string): string[] {
  const text = uncommented(src)
  const out = [...text.matchAll(STATIC)].map((m) => m[2]).concat([...text.matchAll(BARE)].map((m) => m[1]))
  for (const m of text.matchAll(DYNAMIC)) {
    const literal = /^(['"])([^'"]+)\1$/.exec(m[1])
    out.push(literal === null ? `(computed: ${m[1]})` : literal[2])
  }
  return out
}

test('import closure: the walk sees every form of import', () => {
  const src = [
    "import { a,\n  b } from './x.ts'",
    "import type { C } from \"../y.ts\"",
    "export * from './z.ts'; import './side.ts'",
    "// import { no } from './commented.ts'",
    "/* import { no } from './blocked.ts' */",
    "const s = 'import nothing from here'",
    "const m = await import('./late.ts')",
    "import raw from './shader.wgsl?raw'",
    "import { thing } from 'some-package'",
  ].join('\n')
  assert.deepEqual(specifiers(src).sort(), ['../y.ts', './late.ts', './shader.wgsl?raw', './side.ts', './x.ts', './z.ts', 'some-package'].sort())
  assert.ok(RELATIVE_TS.test('./x.ts') && RELATIVE_TS.test('../07_Execute_Actions/terminal/nightglass/index.ts'))
  for (const bad of ['some-package', 'node:fs', './shader.wgsl?raw', './a.ts?raw', '/abs/a.ts', './a.js', './a']) assert.equal(RELATIVE_TS.test(bad), false, bad)
})

test('import closure: from nightglassCheck.ts, relative .ts paths inside the two folders, no bare specifier, no ?raw, and the type stripper accepts every file', () => {
  const strip = (nodeModule as { stripTypeScriptTypes?: (code: string, options: { mode: 'strip' }) => string }).stripTypeScriptTypes
  assert.equal(typeof strip, 'function', `Node ${process.version} has module.stripTypeScriptTypes (22.13 or later)`)
  assert.ok(existsSync(resolve(ROOT, CHECK_ENTRY)), `${CHECK_ENTRY} exists`)
  const seen = new Set<string>()
  const todo = [resolve(ROOT, CHECK_ENTRY)]
  const faults: string[] = []
  while (todo.length > 0) {
    const file = todo.pop() as string
    if (seen.has(file)) continue
    seen.add(file)
    const src = readFileSync(file, 'utf8')
    try {
      strip?.(src, { mode: 'strip' })
    } catch (e) {
      faults.push(`${relative(ROOT, file)}: the type stripper refuses it (${(e as Error).message})`)
    }
    for (const spec of specifiers(src)) {
      if (!RELATIVE_TS.test(spec)) {
        faults.push(`${relative(ROOT, file)}: '${spec}' is not a relative .ts path`)
        continue
      }
      const found = resolve(dirname(file), spec)
      if (!ALLOWED.some((d) => found.startsWith(d))) faults.push(`${relative(ROOT, file)}: '${spec}' leaves the two folders`)
      else if (!existsSync(found)) faults.push(`${relative(ROOT, file)}: '${spec}' does not exist`)
      else todo.push(found)
    }
  }
  assert.deepEqual(faults, [])
  const reached = [...seen].map((f) => relative(ROOT, f).split(sep).join('/'))
  for (const f of [
    'src/01_Initialize_World/nightglassScenes.ts', 'src/01_Initialize_World/nightglassCompare.ts', 'src/01_Initialize_World/nightglassKernels.ts',
    'src/01_Initialize_World/nightglassGpu.ts', 'src/01_Initialize_World/nightglassEncode.ts', 'src/01_Initialize_World/nightglassPlan.ts',
    'src/01_Initialize_World/gpuPipelines.ts', 'src/01_Initialize_World/gpuDevice.ts', 'src/07_Execute_Actions/terminal/nightglass/index.ts',
    'src/07_Execute_Actions/terminal/nightglass/soft.ts', 'src/07_Execute_Actions/terminal/nightglass/wgsl.ts',
  ]) {
    assert.ok(reached.includes(f), `the walk reaches ${f}`)
  }
  // Node-only files never reach the page: the fake, and every test.
  assert.deepEqual(reached.filter((f) => f.endsWith('.node.ts') || f.endsWith('.test.ts')), [])
})

test('nightglassScenes.ts imports the public interface, fuzz.ts (the integer programs lowered.test.ts holds too), the comparison, the live location and the kernels, nothing else', () => {
  const src = readFileSync(resolve(ROOT, 'src/01_Initialize_World/nightglassScenes.ts'), 'utf8')
  assert.deepEqual([...new Set(specifiers(src))].sort(), [
    '../07_Execute_Actions/terminal/nightglass/fuzz.ts', '../07_Execute_Actions/terminal/nightglass/index.ts', './nightglassCompare.ts', './nightglassGpu.ts', './nightglassKernels.ts',
  ])
})
