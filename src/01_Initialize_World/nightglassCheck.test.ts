// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It pins, in Node and without a browser, what the Nightglass browser check is built from
 * (design section 14): the page's side (nightglassCheck.ts) and the Node side (tools/browser/nightglass.mjs).
 * - The page: the scenes `?only=` picks, the deferrals (only texel-extent, only on SwiftShader), the 'auto' pipeline
 *   each corpus entry is made into, and that runOnGpu posts `done` whatever goes wrong before it.
 * - The server: it serves the stub and the two folders' TypeScript with the types stripped, and 404s everything else,
 *   `..` and encoded traversal included; the stub imports nightglassCheck.ts, where the import closure test of
 *   nightglassScenes.test.ts starts.
 * - The options: --host only with --tls, and both only with --serve; the port.
 * - The lines and the pictures: a scene compared on its output prints ok, a changed one FAIL (with reference.png,
 *   gpu.png, diff.png and words.txt under --out), a deferred one `deferred` and counts as no failure; a page failure,
 *   a missing output and an error each fail the run; the PNG writer's bytes read back as PNG.
 * What breaks if it is removed? A change could quietly widen what the server hands out, drop a scene's line, count a
 * deferred scene or a failure wrongly, or write PNGs no viewer opens, and only a CI run in Chrome, or nobody, would
 * notice.
 */
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { request } from 'node:http'
import type { IncomingMessage } from 'node:http'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { crc32 as zlibCrc32, inflateSync } from 'node:zlib'
import { FORMATS, createInstance, decodeTexel, softBackend } from '../07_Execute_Actions/terminal/nightglass/index.ts'
import type { Format } from '../07_Execute_Actions/terminal/nightglass/index.ts'
import { CHECK_PATHS, DEFERRED, corpusPipeline, deferralOf, onlyOf, runOnGpu, scenesOf } from './nightglassCheck.ts'
import { compareOutput, packOutput, unpackOutput } from './nightglassCompare.ts'
import type { SceneOutput } from './nightglassCompare.ts'
import { FORMAT_MAP } from './nightglassPlan.ts'
import { SCENES, corpus } from './nightglassScenes.ts'

// The check's Node side is tooling under tools/, outside the page's build: loaded as the test's own module.
const TOOL: string = '../../tools/browser/nightglass.mjs'
interface Picture { readonly name: string; readonly format: Format; readonly width: number; readonly height: number; readonly bytes: Uint8Array }
interface Options { out: string | null; only: string | null; chrome: string | null; corpus: boolean; serve: boolean; port: number; tls: { cert: string; key: string } | null; host: string }
interface RunLike {
  posted(path: string, query: URLSearchParams, body: Buffer): Promise<string>
  settle(): void
  summary(refsMs: number | null, chromeMs: number | null): number
}
const tool = (await import(TOOL)) as {
  SERVED: readonly string[]
  STUB_PAGE: string
  RUN_LIMIT_MS: number
  nodeProblem(version: string, mod: object, features: object): string | null
  parseArgs(argv: readonly string[]): Options
  sourceFile(path: string): string | null
  handler(posted: (path: string, query: URLSearchParams, body: Buffer) => Promise<string>, onPage: () => void): Parameters<typeof createServer>[1]
  crc32(bytes: Uint8Array): number
  png(width: number, height: number, rgba: Uint8Array): Buffer
  displayRgba(p: Picture, formats: typeof FORMATS, decode: typeof decodeTexel): Uint8Array
  sheet(pictures: readonly { width: number; height: number; rgba: Uint8Array }[]): { width: number; height: number; rgba: Uint8Array }
  Run: new (o: { mods: object; scenes: typeof SCENES; refs: Map<string, { out?: SceneOutput; error?: string }>; out: string | null; print: (l: string) => void; corpus: boolean; started?: number }) => RunLike
}

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)), '..', '..')

// ---------------------------------------------------------------------------------------------------
// The page's side

test('onlyOf and scenesOf: a comma list picks scenes in SCENES order; an unknown name is refused, not skipped', () => {
  assert.equal(onlyOf(null), null)
  assert.equal(onlyOf(''), null)
  assert.deepEqual(onlyOf(' quads, ,alu '), ['quads', 'alu'])
  assert.equal(scenesOf(null), SCENES)
  assert.deepEqual(scenesOf(['alu', 'quads']).map((s) => s.name), ['quads', 'alu'])
  assert.throws(() => scenesOf(['quads', 'msaa']), /no scene named msaa/)
})

test('DEFERRED: only texel-extent, only on SwiftShader, with its evidence', () => {
  assert.deepEqual(DEFERRED.map((d) => d.scene), ['texel-extent'])
  for (const d of DEFERRED) assert.ok(SCENES.some((s) => s.name === d.scene), d.scene)
  assert.ok(deferralOf('texel-extent', 'google / swiftshader') !== null)
  assert.equal(deferralOf('texel-extent', 'arm / valhall / Mali-G78'), null, 'every other adapter counts it')
  for (const s of SCENES) if (s.name !== 'texel-extent') assert.equal(deferralOf(s.name, 'google / swiftshader'), null, s.name)
  assert.match(DEFERRED[0].why, /plain WebGPU page shows it/)
})

test('the paths the page posts to are distinct and under /nightglass/', () => {
  const paths = Object.values(CHECK_PATHS)
  assert.equal(new Set(paths).size, paths.length)
  for (const p of paths) assert.match(p, /^\/nightglass\//)
})

test('corpusPipeline: layout auto for every entry, modules alone make none, buffers and attachments as the back end reads them', () => {
  const fake = { module: {} as GPUShaderModule, entry: 'main' }
  let render = 0
  let compute = 0
  let none = 0
  for (const e of corpus()) {
    const p = corpusPipeline(e, e.modules.map(() => fake))
    if (e.kind === 'module') {
      assert.equal(p, null, e.name)
      none++
      continue
    }
    assert.ok(p !== null, e.name)
    assert.equal(p.desc.layout, 'auto', e.name)
    if (p.kind === 'compute') {
      compute++
      assert.equal(e.kind, 'compute')
      assert.equal(p.desc.compute.entryPoint, 'main')
      continue
    }
    render++
    assert.equal(e.kind, 'render')
    const d = p.desc
    for (const [i, b] of [...(d.vertex.buffers ?? [])].entries()) {
      const spec = (e.buffers ?? [])[i]
      assert.equal(b?.arrayStride, spec.attributes.length === 0 ? 0 : spec.stride, `${e.name}: buffer ${i}`)
    }
    const targets = [...(d.fragment?.targets ?? [])]
    assert.ok(targets.length === 0 || targets[targets.length - 1] !== null, `${e.name}: trailing empty attachments trimmed`)
    for (const t of targets) if (t !== null && t !== undefined) assert.ok(Object.values(FORMAT_MAP).includes(t.format), `${e.name}: ${t.format}`)
    assert.equal(d.fragment === undefined, e.modules.length === 1, `${e.name}: a fragment stage when the entry has a fragment module`)
  }
  assert.ok(render > 40 && compute > 100 && none > 0, `${render} render, ${compute} compute, ${none} alone`)
})

/** A GPU that never gives an adapter, or one whose request fails: the page must say so and still post done. */
function noAdapter(reject: boolean): GPU {
  return { requestAdapter: () => (reject ? Promise.reject(new Error('the adapter request failed')) : Promise.resolve(null)) } as unknown as GPU
}

test('runOnGpu posts what went wrong and then done, whatever happens before it, and never throws', async () => {
  for (const [gpu, words] of [[noAdapter(false), /no WebGPU adapter/], [noAdapter(true), /the page stopped \(during adapter\): Error: the adapter request failed/]] as const) {
    const posts: [string, string][] = []
    const shown: string[] = []
    await runOnGpu({ only: null, gpu, post: async (path, body) => { posts.push([path, String(body)]); return { text: async () => '' } }, show: (l) => shown.push(l) })
    assert.deepEqual(posts.map(([p]) => p), [CHECK_PATHS.error, CHECK_PATHS.done])
    assert.match(posts[0][1], words)
    assert.match(shown[0], words)
  }
  // An unknown scene in ?only= is refused before the adapter is asked for.
  const posts: string[] = []
  await runOnGpu({ only: 'quads,nope', gpu: noAdapter(false), post: async (path, body) => { posts.push(`${path} ${String(body)}`) } })
  assert.equal(posts.length, 2)
  assert.match(posts[0], /no scene named nope/)
})

// ---------------------------------------------------------------------------------------------------
// The server

test('the stub page imports nightglassCheck.ts, and the server serves the folders the import closure keeps the page in', () => {
  assert.match(tool.STUB_PAGE, /import \{ runOnGpu \} from '\/src\/01_Initialize_World\/nightglassCheck\.ts'/)
  assert.deepEqual([...tool.SERVED], ['src/07_Execute_Actions/terminal/nightglass', 'src/01_Initialize_World'])
  assert.equal(tool.RUN_LIMIT_MS, 120_000)
})

test('sourceFile: a .ts file of the two folders, nothing else', () => {
  assert.equal(tool.sourceFile('/src/01_Initialize_World/nightglassCheck.ts'), join(ROOT, 'src/01_Initialize_World/nightglassCheck.ts'))
  assert.equal(tool.sourceFile('/src/07_Execute_Actions/terminal/nightglass/index.ts'), join(ROOT, 'src/07_Execute_Actions/terminal/nightglass/index.ts'))
  for (const bad of [
    '/src/01_Initialize_World/../01_Initialize_World/nightglassCheck.ts', '/src/01_Initialize_World/../../package.json', '/src/../vite.config.ts',
    '/src/01_Initialize_World/%2e%2e/%2e%2e/vite.config.ts', '/src/01_Initialize_World/..%2F..%2Fvite.config.ts', '/src/01_Initialize_World/nightglassCheck%2Ets',
    '/src/01_Initialize_World\\..\\..\\vite.config.ts', '/src/01_Initialize_World/./nightglassCheck.ts', '/src/01_Initialize_World//nightglassCheck.ts',
    '/src/03_Spawn_Agents/crowdCompute.ts', '/src/main.tsx', '/src/01_Initialize_World/matrixMesh.wgsl', '/src/01_Initialize_World/nope.ts',
    '/src/01_Initialize_World', '/src/01_Initialize_World/region', '/vite.config.ts', '/etc/passwd', 'src/01_Initialize_World/nightglassCheck.ts',
    '/src/01_Initialize_World/nightglassCheck.ts\0.ts',
  ]) {
    assert.equal(tool.sourceFile(bad), null, bad)
  }
})

/** One raw GET (the path sent as written, with no URL normalisation) against a server on 127.0.0.1. */
function get(port: number, path: string): Promise<{ status: number; type: string; body: string }> {
  return new Promise((ok, no) => {
    const req = request({ host: '127.0.0.1', port, path, method: 'GET' }, (res: IncomingMessage) => {
      const parts: Buffer[] = []
      res.on('data', (c: Buffer) => parts.push(c))
      res.on('end', () => ok({ status: res.statusCode ?? 0, type: String(res.headers['content-type'] ?? ''), body: Buffer.concat(parts).toString('utf8') }))
    })
    req.on('error', no)
    req.end()
  })
}

test('the server: the stub at /, the TypeScript with its types stripped, a post answered with the page\'s line, 404 for the rest', async () => {
  const posted: string[] = []
  let pages = 0
  const server = createServer(tool.handler(async (path, query, body) => {
    posted.push(`${path}?${query} ${body.toString('utf8')}`)
    return 'a line to show'
  }, () => pages++))
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', () => ok()))
  const port = (server.address() as { port: number }).port
  try {
    const stub = await get(port, '/?only=quads')
    assert.equal(stub.status, 200)
    assert.match(stub.type, /^text\/html/)
    assert.equal(stub.body, tool.STUB_PAGE)
    assert.equal(pages, 1)
    const ts = await get(port, '/src/01_Initialize_World/nightglassCheck.ts')
    assert.equal(ts.status, 200)
    assert.match(ts.type, /^text\/javascript/)
    assert.match(ts.body, /export async function runOnGpu\(options\s*\)/, 'the types are gone')
    assert.doesNotMatch(ts.body, /import type/)
    assert.equal(ts.body.length, readFileSync(join(ROOT, 'src/01_Initialize_World/nightglassCheck.ts'), 'utf8').length, 'stripped in place: positions kept')
    for (const bad of ['/src/01_Initialize_World/../../package.json', '/src/01_Initialize_World/%2e%2e/%2e%2e/package.json', '/src/01_Initialize_World/..%2f..%2fpackage.json', '/package.json', '/src/03_Spawn_Agents/crowdCompute.ts', '/tools/browser/nightglass.mjs', '/nightglass/done']) {
      assert.equal((await get(port, bad)).status, 404, bad)
    }
    const answer = await new Promise<string>((ok, no) => {
      const req = request({ host: '127.0.0.1', port, path: `${CHECK_PATHS.scene}quads?ms=12`, method: 'POST' }, (res) => {
        const parts: Buffer[] = []
        res.on('data', (c: Buffer) => parts.push(c))
        res.on('end', () => ok(Buffer.concat(parts).toString('utf8')))
      })
      req.on('error', no)
      req.end('the body')
    })
    assert.equal(answer, 'a line to show')
    assert.deepEqual(posted, ['/nightglass/scene/quads?ms=12 the body'])
  } finally {
    await new Promise((ok) => server.close(ok))
  }
})

test('parseArgs: --host only with --tls, and --port, --host and --tls only with --serve; the phone run\'s port is 8123, the check\'s a free one', () => {
  assert.deepEqual(tool.parseArgs([]), { out: null, only: null, chrome: null, corpus: true, serve: false, port: 0, tls: null, host: '127.0.0.1' })
  assert.deepEqual(tool.parseArgs(['--out', '/x', '--only', 'quads', '--no-corpus']), { out: '/x', only: 'quads', chrome: null, corpus: false, serve: false, port: 0, tls: null, host: '127.0.0.1' })
  assert.equal(tool.parseArgs(['--serve']).port, 8123)
  assert.equal(tool.parseArgs(['--serve']).host, '127.0.0.1', 'the phone run stays on 127.0.0.1')
  assert.deepEqual(tool.parseArgs(['--serve', '--port', '9000', '--tls', 'c.pem', 'k.pem', '--host', '192.168.1.20']), { out: null, only: null, chrome: null, corpus: true, serve: true, port: 9000, tls: { cert: 'c.pem', key: 'k.pem' }, host: '192.168.1.20' })
  assert.throws(() => tool.parseArgs(['--serve', '--host', '192.168.1.20']), /--host needs --tls/)
  assert.throws(() => tool.parseArgs(['--host', '192.168.1.20', '--tls', 'c', 'k']), /for --serve/)
  assert.throws(() => tool.parseArgs(['--tls', 'c', 'k']), /for --serve/)
  assert.throws(() => tool.parseArgs(['--port', '9000']), /for --serve \(the phone run\); the check takes a free port/)
  assert.throws(() => tool.parseArgs(['--serve', '--port', '70000']), /--port takes/)
  assert.throws(() => tool.parseArgs(['--out']), /--out needs a value/)
  assert.throws(() => tool.parseArgs(['--frobnicate']), /no option --frobnicate/)
})

test('nodeProblem: a Node without stripTypeScriptTypes, or one that does not run TypeScript, is named', () => {
  assert.equal(tool.nodeProblem('v22.23.0', { stripTypeScriptTypes: () => '' }, { typescript: 'strip' }), null)
  assert.match(tool.nodeProblem('v22.12.0', {}, { typescript: false }) ?? '', /Node v22\.12\.0 has no module\.stripTypeScriptTypes: the check needs Node 22\.13 or later/)
  assert.match(tool.nodeProblem('v22.13.0', { stripTypeScriptTypes: () => '' }, { typescript: false }) ?? '', /does not run TypeScript files/)
})

// ---------------------------------------------------------------------------------------------------
// Pictures

test('png: signature, IHDR of 8-bit RGBA, every chunk\'s CRC as zlib computes it, and the rows back from IDAT', () => {
  const w = 3
  const h = 2
  const rgba = Uint8Array.from({ length: w * h * 4 }, (_, i) => (i * 37) & 255)
  const file = tool.png(w, h, rgba)
  assert.deepEqual([...file.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10])
  const chunks: { type: string; data: Buffer }[] = []
  for (let at = 8; at < file.length;) {
    const len = file.readUInt32BE(at)
    const type = file.toString('latin1', at + 4, at + 8)
    const data = file.subarray(at + 8, at + 8 + len)
    assert.equal(file.readUInt32BE(at + 8 + len), zlibCrc32(file.subarray(at + 4, at + 8 + len)), `${type} CRC`)
    chunks.push({ type, data })
    at += 12 + len
  }
  assert.deepEqual(chunks.map((c) => c.type), ['IHDR', 'IDAT', 'IEND'])
  assert.deepEqual([chunks[0].data.readUInt32BE(0), chunks[0].data.readUInt32BE(4), ...chunks[0].data.subarray(8)], [3, 2, 8, 6, 0, 0, 0])
  const raw = inflateSync(chunks[1].data)
  assert.equal(raw.length, h * (1 + w * 4))
  for (let y = 0; y < h; y++) {
    assert.equal(raw[y * (1 + w * 4)], 0, 'filter: none')
    assert.deepEqual([...raw.subarray(y * (1 + w * 4) + 1, (y + 1) * (1 + w * 4))], [...rgba.subarray(y * w * 4, (y + 1) * w * 4)])
  }
  assert.equal(tool.crc32(new TextEncoder().encode('123456789')), 0xcbf43926, 'the check value of CRC-32')
})

test('displayRgba: 8-bit texels as stored (bgra swapped), floats clamped, NaN magenta, depth grey, integers by their low byte', () => {
  const one = (format: Format, bytes: number[]): number[] => [...tool.displayRgba({ name: 'p', format, width: 1, height: 1, bytes: Uint8Array.from(bytes) }, FORMATS, decodeTexel)]
  assert.deepEqual(one('rgba8-srgb', [10, 20, 30, 40]), [10, 20, 30, 40])
  assert.deepEqual(one('bgra8', [10, 20, 30, 40]), [30, 20, 10, 40])
  assert.deepEqual(one('r8', [99]), [99, 0, 0, 255])
  const f32 = (xs: number[]): number[] => [...new Uint8Array(Float32Array.from(xs).buffer)]
  assert.deepEqual(one('rg32f', f32([0.5, 2])), [128, 255, 0, 255])
  assert.deepEqual(one('r32f', f32([Number.NaN])), [255, 0, 255, 255])
  assert.deepEqual(one('rgba32f', f32([0, Number.NaN, 0, 1])), [255, 0, 255, 255])
  assert.deepEqual(one('depth32f', f32([0.25])), [64, 64, 64, 255])
  assert.deepEqual(one('r32u', [0x34, 0x12, 0, 0]), [0x34, 0, 0, 255])
})

test('sheet: pictures stacked, each scaled by a whole factor to at least 64 wide, 2 px apart', () => {
  const a = { width: 64, height: 2, rgba: new Uint8Array(64 * 2 * 4).fill(200) }
  const b = { width: 16, height: 1, rgba: new Uint8Array(16 * 4).fill(100) }
  const s = tool.sheet([a, b])
  assert.deepEqual([s.width, s.height], [64, 2 + 2 + 4])
  const px = (x: number, y: number): number[] => [...s.rgba.subarray((y * s.width + x) * 4, (y * s.width + x) * 4 + 4)]
  assert.deepEqual(px(0, 0), [200, 200, 200, 200])
  assert.deepEqual(px(0, 2), [48, 48, 48, 255], 'the gap')
  assert.deepEqual(px(63, 7), [100, 100, 100, 100], 'scaled by 4')
})

// ---------------------------------------------------------------------------------------------------
// Runs: the lines, the counts and the pictures of a failing scene

const MODS = { index: { FORMATS, decodeTexel }, compare: { compareOutput, unpackOutput }, check: { CHECK_PATHS, deferralOf } }
const soft = (name: string): Promise<SceneOutput> => (SCENES.find((s) => s.name === name) as (typeof SCENES)[number]).run(createInstance({ backends: [softBackend()] }))
const INFO = { adapter: 'google / swiftshader', kind: 'software', features: [], fine: true, startedMs: 100, adapterMs: 120, deviceMs: 130, preparedMs: 400 }
const CORPUS = { entries: 218, modules: 275, pipelines: 211, ms: 7000, failures: [] }
const q = (s = ''): URLSearchParams => new URLSearchParams(s)
const buf = (x: string | Uint8Array): Buffer => (typeof x === 'string' ? Buffer.from(x) : Buffer.from(x.buffer, x.byteOffset, x.length))

test('a run: ok, FAIL with its pictures under --out, deferred, a page failure, a missing output and an error, and the exit code', async () => {
  const quads = await soft('quads')
  const texel = await soft('texel-extent')
  const scenes = SCENES.filter((s) => ['quads', 'texel-extent', 'alu', 'bindings'].includes(s.name))
  const refs = new Map<string, { out?: SceneOutput; error?: string }>([['quads', { out: quads }], ['texel-extent', { out: texel }], ['alu', { out: { pictures: [], words: [] } }]])
  const out = mkdtempSync(join(tmpdir(), 'nightglass-check-test-'))
  try {
    const lines: string[] = []
    const run = new tool.Run({ mods: MODS, scenes, refs, out, print: (l) => lines.push(l), corpus: true, started: 0 })
    assert.match(await run.posted(CHECK_PATHS.info, q(), buf(JSON.stringify(INFO))), /^nightglass: adapter google \/ swiftshader \(software\); features none; fine derivatives yes$/)
    assert.equal(await run.posted(CHECK_PATHS.corpus, q(), buf(JSON.stringify(CORPUS))), 'nightglass: corpus ok (218 entries, 275 modules, 211 pipelines, 7000 ms)')
    // quads with one texel changed: FAIL, its rules named, and the three sheets written.
    const bad = { ...quads, pictures: quads.pictures.map((p, i) => (i === 0 ? { ...p, bytes: p.bytes.map((b, k) => (k === 4 * (64 * 10 + 33) ? b ^ 0xff : b)) } : p)) }
    const quadsLine = await run.posted(`${CHECK_PATHS.scene}quads`, q('ms=40'), buf(packOutput(bad)))
    assert.match(quadsLine, /^nightglass: quads FAIL \(quads: 1 px over exact outside the edge mask \(max \d+, at 33,10\)/)
    assert.match(quadsLine, /; 40 ms; rules: .*A1 \(grid\)\)$/)
    for (const f of ['reference.png', 'gpu.png', 'diff.png', 'pictures.txt']) assert.ok(existsSync(join(out, 'quads', f)), f)
    assert.deepEqual([...readFileSync(join(out, 'quads', 'diff.png')).subarray(1, 4)], [80, 78, 71])
    // texel-extent with a word changed, on SwiftShader: deferred, and its words written.
    const words = { ...texel, words: texel.words.map((w) => ({ ...w, words: w.words.map((x, i) => (i === 18 ? x ^ 1 : x)) })) }
    assert.match(await run.posted(`${CHECK_PATHS.scene}texel-extent`, q('ms=900'), buf(packOutput(words))), /^nightglass: texel-extent deferred \(fails on google \/ swiftshader: texel-extent: 1 of 82 words differ: word 18 \(exact\)/)
    assert.match(readFileSync(join(out, 'texel-extent', 'words.txt'), 'utf8'), /^word 18 \(exact\): GPU 0x[0-9a-f]{8}, reference 0x[0-9a-f]{8}$/m)
    // alu: the page's failure. bindings: nothing posted. And an error.
    assert.match(await run.posted(`${CHECK_PATHS.scene}alu`, q('ms=20001&failed=1'), buf('Error: past 20 s\n    at runScene')), /^nightglass: alu FAIL \(the page: Error: past 20 s; 20001 ms; rules: /)
    await run.posted(CHECK_PATHS.error, q(), buf('WebGPU uncaptured error (during scene alu): nope'))
    await run.posted(CHECK_PATHS.done, q(), buf('{}'))
    run.settle()
    assert.equal(run.summary(300, 600), 1)
    assert.ok(lines.includes('nightglass: bindings FAIL (the page posted nothing for it)'), lines.join('\n'))
    assert.ok(lines.includes('nightglass: error the page: WebGPU uncaptured error (during scene alu): nope'))
    assert.match(lines[lines.length - 2], /^nightglass: times: Chrome started in 0\.6 s; page loaded in 0\.1 s, adapter 0\.0 s, device 0\.0 s and prepare 0\.3 s; references 0\.3 s \(in a worker, while Chrome starts\); corpus 7\.0 s; scenes 20\.9 s; comparison and PNGs \d+\.\d s$/)
    assert.match(lines[lines.length - 1], /^nightglass: 4 scenes, 3 failed, 1 deferred, corpus ok, 1 error, \d+\.\d s$/)
  } finally {
    rmSync(out, { recursive: true, force: true })
  }
})

test('a run where every scene matches (one deferred and passing) exits 0; a corpus message alone exits 1', async () => {
  const quads = await soft('quads')
  const texel = await soft('texel-extent')
  const scenes = SCENES.filter((s) => s.name === 'quads' || s.name === 'texel-extent')
  const refs = new Map([['quads', { out: quads }], ['texel-extent', { out: texel }]])
  for (const failures of [[], [{ entry: 'scene: quads', line: 'warning at line 3:1: unused "let x"' }]]) {
    const lines: string[] = []
    const run = new tool.Run({ mods: MODS, scenes, refs, out: null, print: (l) => lines.push(l), corpus: true })
    await run.posted(CHECK_PATHS.info, q(), buf(JSON.stringify(INFO)))
    await run.posted(CHECK_PATHS.corpus, q(), buf(JSON.stringify({ ...CORPUS, failures })))
    assert.match(await run.posted(`${CHECK_PATHS.scene}quads`, q('ms=40'), buf(packOutput(quads))), /^nightglass: quads ok \(1 picture, max 0, 0 edge px of 4096, 0 outside; 40 ms\)$/)
    assert.match(await run.posted(`${CHECK_PATHS.scene}texel-extent`, q('ms=900'), buf(packOutput(texel))), /^nightglass: texel-extent ok \(1 word list, 82 words, 0 not compared; 900 ms; deferred on this adapter, and it passes now: take it out of DEFERRED in nightglassCheck\.ts\)$/)
    run.settle()
    assert.equal(run.summary(null, null), failures.length === 0 ? 0 : 1)
    if (failures.length > 0) assert.ok(lines.includes('nightglass: corpus FAIL scene: quads: warning at line 3:1: unused "let x"'))
    assert.match(lines[lines.length - 1], failures.length === 0 ? /^nightglass: 2 scenes, 0 failed, 1 deferred, corpus ok, / : /^nightglass: 2 scenes, 0 failed, 1 deferred, corpus FAIL, /)
  }
})

test('a run with nothing failing writes nothing under --out', () => {
  const out = mkdtempSync(join(tmpdir(), 'nightglass-check-test-'))
  try {
    writeFileSync(join(out, 'keep'), '')
    const run = new tool.Run({ mods: MODS, scenes: [], refs: new Map(), out, print: () => {}, corpus: false })
    run.settle()
    assert.equal(run.summary(null, null), 0)
    assert.ok(existsSync(join(out, 'keep')))
  } finally {
    rmSync(out, { recursive: true, force: true })
  }
})
