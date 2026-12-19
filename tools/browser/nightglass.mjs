// Copyright (c) 2026 Julian Cassius Subban
// SPDX-License-Identifier: MIT
// Auxiliary tooling of Crimson Noir OS / Agent City, open source under the MIT License (LICENSES/MIT.txt).
/**
 * Why does this file exist? It is Nightglass's browser check (docs/nightglass.md's GPU back end; design section 14):
 * every scene of src/01_Initialize_World/nightglassScenes.ts is run on the WebGPU back end in a real browser and on
 * the reference renderer in Node, and the two are compared picture by picture and word by word
 * (nightglassCompare.ts); the corpus, every module the back end lowers to WGSL, is handed to the browser's compiler.
 *
 *   node tools/browser/nightglass.mjs [--out <dir>] [--only scene,scene] [--no-corpus] [--chrome /path/to/chrome]
 *   node tools/browser/nightglass.mjs --serve [--port 8123] [--tls cert.pem key.pem --host <lan address>]
 *
 * - A node:http server on 127.0.0.1 at a free port serves the stub page and, through node:module's
 *   stripTypeScriptTypes, the TypeScript of src/07_Execute_Actions/terminal/nightglass/ and src/01_Initialize_World/
 *   (nothing else: any other path, a `..`, a percent sign or a backslash gets 404). The page,
 *   src/01_Initialize_World/nightglassCheck.ts (runOnGpu), posts its results back to it.
 * - A worker thread runs the scenes on softBackend() while Chrome starts (the references).
 * - Chrome is the headless one cdp.mjs drives, on the software WebGPU adapter (SOFTWARE_WEBGPU: Dawn on
 *   SwiftShader), able to reach nothing but 127.0.0.1 (loopbackOnly), as tools/browser/kernels.mjs runs it.
 * - Each scene prints one line as its GPU result arrives (`ok`, `FAIL`, or `deferred` for a scene
 *   nightglassCheck.ts DEFERRED names on this adapter, with its evidence, when its known fault is all that differs:
 *   the words the deferral names at the values it names, and nothing else; a picture the scene draws only with a
 *   feature the adapter does not offer is left out and named, while one whose feature the adapter offers is compared
 *   even if the page did not open the device with it, and fails: nightglassCheck.ts unopened); the corpus prints
 *   one line, or one FAIL line per message; then the times of each step and a summary line.
 * - The exit code is 1 for a failed scene, a corpus message, any WebGPU error (an uncaptured one, or one that lost a
 *   scene's device), a page exception or console error, a refused prepare, a scene past 20 s, Chrome failing to
 *   start, or the whole run past 120 s (counted from the process's start, Chrome's start and the first navigation
 *   included: a browser that hangs there is killed and the run ends).
 * - With --out, each failing scene writes reference.png, gpu.png and diff.png (its pictures stacked top to bottom,
 *   small ones scaled up; diff marks every texel whose bytes differ in red over the reference dimmed) and, for word
 *   lists, words.txt, to <dir>/<scene>/ (CI passes $BROWSER_SHOTS/nightglass, which the browser job keeps).
 * - --serve is the manual phone run (design section 14.8): the same page and the same comparisons, no Chrome, no time
 *   limit, each visit's verdicts printed here and shown in the page. It stays on 127.0.0.1 (Android: `adb reverse
 *   tcp:8123 tcp:8123`, then http://localhost:8123/) unless --host is given, which needs --tls (an iPhone: mkcert's
 *   certificate for the LAN address, then https://<lan address>:8123/), since WebGPU needs a secure context.
 * Nothing in the page (the app) imports this file or nightglassCheck.ts. A test imports the pure helpers below
 * (src/01_Initialize_World/nightglassCheck.test.ts); the check itself runs only when this file is the script.
 * What breaks if it is removed? Nothing would compare the GPU back end with the reference renderer on a real WebGPU,
 * or show that the WGSL the lowering prints compiles: a back end, lowering or browser change that draws wrong would
 * be found on a phone.
 */
import { existsSync, mkdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { createServer as createSecureServer } from 'node:https'
import * as nodeModule from 'node:module'
import { dirname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { deflateSync } from 'node:zlib'
import { Browser, findChrome, loopbackOnly, SOFTWARE_WEBGPU } from './cdp.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
/** The two folders the server serves TypeScript from (and the import closure test keeps the page inside). */
export const SERVED = Object.freeze(['src/07_Execute_Actions/terminal/nightglass', 'src/01_Initialize_World'])
/** The whole run's limit (design section 14.5); a scene's own 20 s is the page's (nightglassCheck.ts SCENE_LIMIT_MS). */
export const RUN_LIMIT_MS = 120_000
/** How long the check waits for the page's `done` after a page exception or console error. */
const GRACE_MS = 10_000
const MAX_BODY = 64 * 2 ** 20
const source = (path) => new URL(`../../${path}`, import.meta.url)

// ---------------------------------------------------------------------------------------------------
// Options and Node

/** Why this Node cannot run the check, or null. */
export function nodeProblem(version = process.version, mod = nodeModule, features = process.features) {
  if (typeof mod.stripTypeScriptTypes !== 'function') return `Node ${version} has no module.stripTypeScriptTypes: the check needs Node 22.13 or later (22.18 or later runs TypeScript unflagged)`
  if (!features.typescript) return `Node ${version} does not run TypeScript files: use Node 22.18 or later, or run it with --experimental-strip-types`
  return null
}

/** The command line, read; throws a plain Error naming what is wrong. */
export function parseArgs(argv) {
  const o = { out: null, only: null, chrome: null, corpus: true, serve: false, port: null, tls: null, host: '127.0.0.1' }
  let hostGiven = false
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    const value = () => {
      const v = argv[++i]
      if (v === undefined || v.startsWith('--')) throw new Error(`${a} needs a value`)
      return v
    }
    switch (a) {
      case '--out': o.out = value(); break
      case '--only': o.only = value(); break
      case '--chrome': o.chrome = value(); break
      case '--no-corpus': o.corpus = false; break
      case '--serve': o.serve = true; break
      case '--port': {
        const p = Number(value())
        if (!Number.isInteger(p) || p < 0 || p > 65535) throw new Error('--port takes a port number, 0 to 65535')
        o.port = p
        break
      }
      case '--tls': o.tls = { cert: value(), key: value() }; break
      case '--host': o.host = value(); hostGiven = true; break
      default: throw new Error(`no option ${a}`)
    }
  }
  if ((hostGiven || o.tls !== null || o.port !== null) && !o.serve) throw new Error('--port, --host and --tls are for --serve (the phone run); the check takes a free port')
  if (hostGiven && o.tls === null) throw new Error('--host needs --tls: a page off localhost is no secure context, so it has no WebGPU, and the LAN would get the server in the clear')
  o.port ??= o.serve ? 8123 : 0
  return o
}

// ---------------------------------------------------------------------------------------------------
// Serving the TypeScript

/**
 * The file a request path names, or null for 404: only `/src/<folder>/<path>.ts` inside the two served folders, made
 * of letters, digits, `_`, `-`, `.` and `/`, with no `.` or `..` segment and no empty one, and whose real path (links
 * followed) stays inside. A percent sign (an encoded traversal or slash), a backslash or a query never gets that far.
 */
export function sourceFile(path, root = ROOT) {
  if (typeof path !== 'string' || !/^\/src\/[A-Za-z0-9_\-./]+\.ts$/.test(path)) return null
  const parts = path.slice(1).split('/')
  if (parts.some((p) => p === '' || p === '.' || p === '..')) return null
  const dirs = SERVED.map((d) => resolve(root, d) + sep)
  const file = resolve(root, ...parts)
  if (!dirs.some((d) => file.startsWith(d))) return null
  try {
    if (!statSync(file).isFile()) return null
    const real = realpathSync(file)
    const realDirs = SERVED.map((d) => realpathSync(resolve(root, d)) + sep)
    return realDirs.some((d) => real.startsWith(d)) ? real : null
  } catch {
    return null
  }
}

/** The stub page (design section 14.1): runOnGpu with the scenes of `?only=`, posting to this server, showing its answers. */
export const STUB_PAGE = `<!doctype html><meta charset="utf-8"><title>nightglass check</title>
<style>body { font: 13px/1.4 monospace; margin: 12px; background: #111; color: #ddd } pre { white-space: pre-wrap }</style>
<pre id="log">nightglass check: running\n</pre>
<script type="module">
  import { runOnGpu } from '/src/01_Initialize_World/nightglassCheck.ts'
  const post = (path, body) => fetch(path, { method: 'POST', body })
  const log = document.getElementById('log')
  const show = (line) => { log.textContent += line + '\\n' }
  const q = new URLSearchParams(location.search)
  runOnGpu({ only: q.get('only'), noCorpus: q.has('nocorpus'), post, show }).catch((e) => post('/nightglass/error', String((e && e.stack) || e)))
</script>
`

function readBody(req) {
  return new Promise((ok, no) => {
    const parts = []
    let size = 0
    req.on('data', (c) => {
      size += c.length
      if (size > MAX_BODY) {
        no(new Error(`a body past ${MAX_BODY} bytes`))
        req.destroy()
      } else parts.push(c)
    })
    req.on('end', () => ok(Buffer.concat(parts)))
    req.on('error', no)
  })
}

/**
 * The request handler: the stub (each load handed to `onPage`), the TypeScript of the two folders with its types
 * stripped, and the page's posts, handed to `posted(path, query, body)`, whose answer is the text the page shows.
 * Everything else is 404.
 */
export function handler(posted, onPage) {
  const strip = nodeModule.stripTypeScriptTypes
  const cache = new Map()
  return async (req, res) => {
    const [path, query = ''] = (req.url ?? '').split('?', 2)
    const send = (status, type, body) => {
      res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' })
      res.end(body)
    }
    try {
      if (req.method === 'GET' && path === '/') {
        onPage()
        return send(200, 'text/html; charset=utf-8', STUB_PAGE)
      }
      if (req.method === 'GET' && path === '/favicon.ico') return send(204, 'text/plain', '')
      if (req.method === 'GET' && path.startsWith('/src/')) {
        const file = sourceFile(path)
        if (file === null) return send(404, 'text/plain', 'not served')
        const mtime = statSync(file).mtimeMs
        let js = cache.get(file)
        if (js === undefined || js.mtime !== mtime) {
          js = { mtime, text: strip(readFileSync(file, 'utf8'), { mode: 'strip' }) }
          cache.set(file, js)
        }
        return send(200, 'text/javascript; charset=utf-8', js.text)
      }
      if (req.method === 'POST' && path.startsWith('/nightglass/')) {
        const body = await readBody(req)
        return send(200, 'text/plain; charset=utf-8', (await posted(path, new URLSearchParams(query), body)) ?? '')
      }
      send(404, 'text/plain', 'not served')
    } catch (e) {
      send(500, 'text/plain', 'the check failed to answer')
      posted('/nightglass/error', new URLSearchParams(), Buffer.from(`the check's server: ${e?.stack ?? e}`))
    }
  }
}

// ---------------------------------------------------------------------------------------------------
// Pictures: a small PNG writer over node:zlib, and the sheets --out writes

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})

export function crc32(bytes) {
  let c = 0xffffffff
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length)
  out.writeUInt32BE(data.length, 0)
  out.write(type, 4, 'latin1')
  Buffer.from(data.buffer, data.byteOffset, data.length).copy(out, 8)
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length)
  return out
}

/** An 8-bit RGBA PNG of `rgba` (width x height x 4 bytes, top row first). */
export function png(width, height, rgba) {
  const row = width * 4
  const raw = Buffer.alloc((row + 1) * height)
  for (let y = 0; y < height; y++) Buffer.from(rgba.buffer, rgba.byteOffset + y * row, row).copy(raw, y * (row + 1) + 1)
  const head = Buffer.alloc(13)
  head.writeUInt32BE(width, 0)
  head.writeUInt32BE(height, 4)
  head.set([8, 6, 0, 0, 0], 8)
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
}

/**
 * A picture as 8-bit RGBA to look at: 8-bit unorm and sRGB texels as stored, other float and depth texels clamped to
 * [0, 1] (NaN magenta; depth grey), integers by their low byte. `formats` and `decodeTexel` are the folder's.
 */
export function displayRgba(p, formats, decodeTexel) {
  const f = formats[p.format]
  const n = p.width * p.height
  const out = new Uint8Array(n * 4)
  const t = [0, 0, 0, 1]
  for (let i = 0; i < n; i++) {
    const at = i * 4
    if (f.kind === 'unorm' && f.channelBytes === 1) {
      for (let c = 0; c < 4; c++) out[at + c] = c < f.channels ? p.bytes[i * f.bytes + (f.order === 'bgra' && c < 3 ? 2 - c : c)] : c === 3 ? 255 : 0
      continue
    }
    decodeTexel(p.format, p.bytes, i * f.bytes, t)
    if (f.kind === 'depth') t[1] = t[2] = t[0]
    if (f.kind !== 'uint' && f.kind !== 'sint' && t.some((v) => Number.isNaN(v))) {
      out.set([255, 0, 255, 255], at)
      continue
    }
    for (let c = 0; c < 4; c++) {
      const v = t[c]
      out[at + c] = f.kind === 'uint' || f.kind === 'sint' ? (c < f.channels ? v & 255 : c === 3 ? 255 : 0) : Math.round(Math.min(1, Math.max(0, v)) * 255)
    }
  }
  return out
}

/** Pictures (each { width, height, rgba }) stacked top to bottom, each scaled up by a whole factor to at least 64 wide, 2 px apart. */
export function sheet(pictures) {
  const scaled = pictures.map((p) => ({ ...p, k: Math.max(1, Math.floor(64 / p.width)) }))
  const width = Math.max(1, ...scaled.map((p) => p.width * p.k))
  const height = Math.max(1, scaled.reduce((h, p) => h + p.height * p.k, 0) + 2 * Math.max(0, scaled.length - 1))
  const out = new Uint8Array(width * height * 4)
  for (let i = 0; i < out.length; i += 4) out.set([48, 48, 48, 255], i)
  let top = 0
  for (const p of scaled) {
    for (let y = 0; y < p.height * p.k; y++) {
      for (let x = 0; x < p.width * p.k; x++) {
        const src = (Math.floor(y / p.k) * p.width + Math.floor(x / p.k)) * 4
        out.set(p.rgba.subarray(src, src + 4), ((top + y) * width + x) * 4)
      }
    }
    top += p.height * p.k + 2
  }
  return { width, height, rgba: out }
}

/** diff.png's picture: red where the GPU's texel bytes differ from the reference's, the reference dimmed elsewhere. */
export function diffRgba(ref, gpu, refRgba, texelBytes) {
  const n = ref.width * ref.height
  const out = new Uint8Array(n * 4)
  for (let i = 0; i < n; i++) {
    let same = gpu.bytes.length === ref.bytes.length
    for (let b = 0; same && b < texelBytes; b++) same = ref.bytes[i * texelBytes + b] === gpu.bytes[i * texelBytes + b]
    if (same) out.set([refRgba[i * 4] >> 2, refRgba[i * 4 + 1] >> 2, refRgba[i * 4 + 2] >> 2, 255], i * 4)
    else out.set([255, 0, 0, 255], i * 4)
  }
  return out
}

// ---------------------------------------------------------------------------------------------------
// The lines

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
const hex = (w) => `0x${(w >>> 0).toString(16).padStart(8, '0')}`

/** The scene's verdict words: what passed, or why each failing picture and word list fails. */
export function verdictWords(verdicts) {
  const bad = verdicts.filter((v) => !('picture' in v ? v.picture.ok : v.words.ok))
  if (bad.length > 0) return { ok: false, text: bad.map((v) => `${v.name}: ${'picture' in v ? v.picture.why : v.words.why}`).join('; ') }
  const pics = verdicts.filter((v) => 'picture' in v).map((v) => v.picture)
  const words = verdicts.filter((v) => 'words' in v).map((v) => v.words)
  const parts = []
  if (pics.length > 0) {
    const pixels = pics.reduce((n, p) => n + p.pixels, 0)
    parts.push(`${plural(pics.length, 'picture')}, max ${Math.max(...pics.map((p) => p.max))}, ${pics.reduce((n, p) => n + p.outliers, 0)} edge px of ${pixels}, ${pics.reduce((n, p) => n + p.outside, 0)} outside`)
  }
  if (words.length > 0) parts.push(`${plural(words.length, 'word list')}, ${words.reduce((n, w) => n + w.words, 0)} words, ${words.reduce((n, w) => n + w.skipped, 0)} not compared`)
  return { ok: true, text: parts.join('; ') }
}

/** The words a failing word list writes to words.txt: every word whose bits differ, with its class. */
function wordsReport(ref, gpu, verdict) {
  const lines = [`${ref.name}: ${verdict.why || 'every word matches its class'}`]
  for (let i = 0; i < ref.words.length; i++) {
    if (gpu === undefined || gpu.words[i] !== ref.words[i]) lines.push(`word ${i} (${ref.classes[i]?.c ?? '?'}): GPU ${gpu === undefined ? 'none' : hex(gpu.words[i] ?? 0)}, reference ${hex(ref.words[i])}`)
  }
  return lines.join('\n') + '\n'
}

// ---------------------------------------------------------------------------------------------------
// One run of the page: what it posts, compared as it arrives

export class Run {
  constructor({ mods, scenes, refs, out, print, corpus, started = performance.now() }) {
    this.mods = mods
    this.scenes = scenes
    this.refs = refs
    this.out = out
    this.print = print
    this.corpusAsked = corpus
    this.started = started
    this.info = null
    this.infoAt = null
    this.corpus = null
    this.corpusAt = null
    this.gpu = new Map()
    this.compared = new Set()
    this.failed = 0
    this.deferred = 0
    this.errors = []
    this.compareMs = 0
    this.sceneMs = 0
    this.doneAt = null
    this.finished = new Promise((ok) => { this.finish = ok })
  }

  error(text) {
    this.errors.push(text)
    const [head, ...rest] = String(text).split('\n')
    this.print(`nightglass: error ${head}`)
    for (const l of rest.slice(0, 12)) if (l.trim()) this.print(`  ${l.trim()}`)
  }

  /** A post from the page; resolves with the line the page shows. */
  async posted(path, query, body) {
    const { CHECK_PATHS } = this.mods.check
    if (path === CHECK_PATHS.info) {
      this.info = JSON.parse(body.toString('utf8'))
      this.infoAt = performance.now()
      const i = this.info
      const unasked = (i.offered ?? []).filter((f) => !i.features.includes(f))
      const asked = unasked.length === 0 ? '' : ` (offered by the adapter and not opened: ${unasked.join(', ')})`
      return this.line(`nightglass: adapter ${i.adapter} (${i.kind}); features ${i.features.join(', ') || 'none'}${asked}; fine derivatives ${i.fine ? 'yes' : 'no'}`)
    }
    if (path === CHECK_PATHS.corpus) {
      this.corpus = JSON.parse(body.toString('utf8'))
      this.corpusAt = performance.now()
      const c = this.corpus
      if (c.failures.length === 0) return this.line(`nightglass: corpus ok (${c.entries} entries, ${c.modules} modules, ${c.pipelines} pipelines, ${c.ms} ms)`)
      return c.failures.map((f) => this.line(`nightglass: corpus FAIL ${f.entry}: ${f.line}`)).join('\n')
    }
    if (path.startsWith(CHECK_PATHS.scene)) {
      let name
      try {
        name = decodeURIComponent(path.slice(CHECK_PATHS.scene.length))
      } catch {
        name = path
      }
      const scene = this.scenes.find((s) => s.name === name)
      if (scene === undefined) {
        this.error(`the page posted a scene the check did not ask for: ${name}`)
        return ''
      }
      const ms = Number(query.get('ms') ?? 0)
      this.sceneMs += ms
      if (query.has('failed')) {
        this.gpu.set(name, { failed: body.toString('utf8'), ms })
        this.compared.add(name)
        this.failed++
        const [head, ...rest] = body.toString('utf8').split('\n')
        const line = this.line(`nightglass: ${name} FAIL (the page: ${head}; ${ms} ms; rules: ${scene.rules.join(', ')})`)
        for (const l of rest.slice(0, 8)) if (l.trim()) this.print(`  ${l.trim()}`)
        return line
      }
      let out
      try {
        out = this.mods.compare.unpackOutput(new Uint8Array(body.buffer, body.byteOffset, body.length))
      } catch (e) {
        this.gpu.set(name, { failed: e.message, ms })
        this.compared.add(name)
        this.failed++
        return this.line(`nightglass: ${name} FAIL (its output does not read: ${e.message}; ${ms} ms)`)
      }
      this.gpu.set(name, { out, ms })
      return this.compare(name) ?? ''
    }
    if (path === CHECK_PATHS.error) {
      this.error(`the page: ${body.toString('utf8')}`)
      return ''
    }
    if (path === CHECK_PATHS.done) {
      if (this.doneAt === null) this.doneAt = performance.now()
      this.finish('done')
      return ''
    }
    this.error(`the page posted to ${path}, which the check does not know`)
    return ''
  }

  line(text) {
    this.print(text)
    return text
  }

  /** Compares a scene once both its runs are in; returns its line, or null while one is missing. */
  compare(name) {
    const g = this.gpu.get(name)
    const ref = this.refs.get(name)
    if (g === undefined || g.out === undefined || ref === undefined || this.compared.has(name)) return null
    this.compared.add(name)
    const t0 = performance.now()
    const scene = this.scenes.find((s) => s.name === name)
    if (ref.error !== undefined) {
      this.failed++
      return this.line(`nightglass: ${name} FAIL (the reference renderer: ${ref.error})`)
    }
    // The pictures a scene draws only with a feature the adapter does not offer are left out, and the line says so;
    // those whose feature the adapter offers and the device lacks are compared (and missing), and the line says why.
    const { ref: refOut, skipped, unasked } = this.mods.check.unopened(scene, ref.out, this.info === null ? null : this.info.features, this.info === null ? null : (this.info.offered ?? null))
    const notDrawn = (skipped.length === 0 ? '' : `; not drawn on this device: ${skipped.join(', ')}`) +
      (unasked.length === 0 ? '' : `; the adapter offers ${unasked.join(', ')}, and the page did not open the device with it`)
    const verdicts = this.mods.compare.compareOutput(refOut, g.out, scene.tolerance)
    const v = verdictWords(verdicts)
    const deferral = this.info === null ? null : this.mods.check.deferralOf(name, this.info.adapter)
    // A deferral waives its known fault alone: the words it names, at the values it names. Anything more fails.
    const beyond = deferral === null || v.ok ? null : this.mods.check.beyondDeferral(deferral, refOut, g.out, scene.tolerance)
    let text
    if (deferral !== null && v.ok) {
      this.deferred++
      text = `nightglass: ${name} ok (${v.text}${notDrawn}; ${g.ms} ms; deferred on this adapter, and it passes now: take it out of DEFERRED in nightglassCheck.ts)`
    } else if (deferral !== null && beyond === null) {
      this.deferred++
      text = `nightglass: ${name} deferred (fails on ${this.info.adapter}, by its known fault alone: ${v.text}${notDrawn}; known fault: ${deferral.why}; ${g.ms} ms)`
    } else if (v.ok) {
      text = `nightglass: ${name} ok (${v.text}${notDrawn}; ${g.ms} ms)`
    } else {
      this.failed++
      const more = beyond === null ? '' : `; beyond the known fault on ${this.info.adapter}: ${beyond}`
      text = `nightglass: ${name} FAIL (${v.text}${more}${notDrawn}; ${g.ms} ms; rules: ${scene.rules.join(', ')})`
    }
    if (!v.ok && this.out !== null) this.writeShots(name, refOut, g.out, verdicts)
    this.compareMs += performance.now() - t0
    return this.line(text)
  }

  writeShots(name, ref, gpu, verdicts) {
    const { FORMATS, decodeTexel } = this.mods.index
    const dir = join(this.out, name.replace(/[^A-Za-z0-9_-]/g, '_'))
    mkdirSync(dir, { recursive: true })
    const pics = ref.pictures.map((r) => ({ r, g: gpu.pictures.find((p) => p.name === r.name) }))
    if (pics.length > 0) {
      const refRgba = pics.map(({ r }) => displayRgba(r, FORMATS, decodeTexel))
      const fit = ({ r, g }) => g !== undefined && g.width === r.width && g.height === r.height && g.format === r.format && g.bytes.length === r.bytes.length
      const blank = (r) => new Uint8Array(r.width * r.height * 4)
      const write = (file, list) => {
        const s = sheet(list)
        writeFileSync(join(dir, file), png(s.width, s.height, s.rgba))
      }
      write('reference.png', pics.map(({ r }, i) => ({ width: r.width, height: r.height, rgba: refRgba[i] })))
      write('gpu.png', pics.map((x) => ({ width: x.r.width, height: x.r.height, rgba: fit(x) ? displayRgba(x.g, FORMATS, decodeTexel) : blank(x.r) })))
      write('diff.png', pics.map((x, i) => ({ width: x.r.width, height: x.r.height, rgba: fit(x) ? diffRgba(x.r, x.g, refRgba[i], FORMATS[x.r.format].bytes) : blank(x.r).fill(255) })))
      writeFileSync(join(dir, 'pictures.txt'), pics.map(({ r }) => `${r.name}: ${r.width} x ${r.height} ${r.format}`).join('\n') + '\n')
    }
    const badWords = verdicts.filter((v) => 'words' in v && !v.words.ok)
    if (badWords.length > 0) {
      writeFileSync(join(dir, 'words.txt'), badWords.map((v) => wordsReport(ref.words.find((w) => w.name === v.name), gpu.words.find((w) => w.name === v.name), v.words)).join('\n'))
    }
  }

  /** Every scene not yet given a line: compared if both runs are in, else failed for what is missing. */
  settle() {
    for (const s of this.scenes) {
      if (this.compared.has(s.name)) continue
      if (this.compare(s.name) !== null) continue
      this.compared.add(s.name)
      this.failed++
      const what = !this.gpu.has(s.name) ? 'the page posted nothing for it' : 'the reference renderer gave nothing for it'
      this.line(`nightglass: ${s.name} FAIL (${what})`)
    }
  }

  /** The times line and the summary line; resolves with the exit code. */
  summary(refsMs, chromeMs) {
    const s = (ms) => `${(ms / 1000).toFixed(1)} s`
    const parts = []
    if (chromeMs !== null) parts.push(`Chrome started in ${s(chromeMs)}`)
    if (this.info !== null) {
      const i = this.info
      parts.push(`page loaded in ${s(i.startedMs)}, adapter ${s(i.adapterMs - i.startedMs)}, device ${s(i.deviceMs - i.adapterMs)} and prepare ${s(i.preparedMs - i.deviceMs)}`)
    }
    if (refsMs !== null) parts.push(`references ${s(refsMs)} (in a worker, while Chrome starts)`)
    if (this.corpus !== null) parts.push(`corpus ${s(this.corpus.ms)}`)
    parts.push(`scenes ${s(this.sceneMs)}`)
    parts.push(`comparison and PNGs ${s(this.compareMs)}`)
    this.print(`nightglass: times: ${parts.join('; ')}`)
    const corpus = !this.corpusAsked ? 'skipped' : this.corpus === null ? 'missing' : this.corpus.failures.length === 0 ? 'ok' : 'FAIL'
    const fails = this.failed + (corpus === 'ok' || corpus === 'skipped' ? 0 : 1) + this.errors.length
    this.print(`nightglass: ${plural(this.scenes.length, 'scene')}, ${this.failed} failed${this.deferred > 0 ? `, ${this.deferred} deferred` : ''}, corpus ${corpus}${this.errors.length > 0 ? `, ${plural(this.errors.length, 'error')}` : ''}, ${s(performance.now() - this.started)}`)
    return fails > 0 ? 1 : 0
  }
}

// ---------------------------------------------------------------------------------------------------
// The references, in a worker

/** The four modules the check runs on: the folder's index, the scenes, the comparisons and the page's side. */
export async function loadModules() {
  const [index, scenes, compare, check] = await Promise.all([
    import(source('src/07_Execute_Actions/terminal/nightglass/index.ts')),
    import(source('src/01_Initialize_World/nightglassScenes.ts')),
    import(source('src/01_Initialize_World/nightglassCompare.ts')),
    import(source('src/01_Initialize_World/nightglassCheck.ts')),
  ])
  return { index, scenes, compare, check }
}

/** The worker's body: every scene asked for, on the reference renderer, each posted as packOutput's bytes. */
async function referenceWorker({ only }) {
  const t0 = performance.now()
  const { createInstance, softBackend } = await import(source('src/07_Execute_Actions/terminal/nightglass/index.ts'))
  const { packOutput } = await import(source('src/01_Initialize_World/nightglassCompare.ts'))
  const { scenesOf, onlyOf } = await import(source('src/01_Initialize_World/nightglassCheck.ts'))
  for (const s of scenesOf(onlyOf(only))) {
    try {
      const bytes = packOutput(await s.run(createInstance({ backends: [softBackend()] })))
      parentPort.postMessage({ scene: s.name, bytes }, [bytes.buffer])
    } catch (e) {
      parentPort.postMessage({ scene: s.name, error: String(e?.stack ?? e) })
    }
  }
  parentPort.postMessage({ done: true, ms: performance.now() - t0 })
}

/** Starts the worker; `refs` fills as it posts (each scene handed to `onScene`), `done` resolves with its time (or null when it failed). */
function startReferences(only, mods, onScene, onError) {
  const refs = new Map()
  let settle
  const done = new Promise((ok) => { settle = ok })
  const worker = new Worker(new URL(import.meta.url), { workerData: { mode: 'refs', only } })
  worker.on('message', (m) => {
    if (m.done) return settle(m.ms)
    if (m.error !== undefined) refs.set(m.scene, { error: m.error.split('\n')[0] })
    else refs.set(m.scene, { out: mods.compare.unpackOutput(m.bytes) })
    onScene(m.scene)
  })
  worker.on('error', (e) => {
    onError(`the reference renderer's worker: ${e?.stack ?? e}`)
    settle(null)
  })
  worker.on('exit', () => settle(null))
  return { refs, done, worker }
}

// ---------------------------------------------------------------------------------------------------
// The check, and the phone run

/** The stub's query for --only and --no-corpus: the page runs what the check compares. */
function pageQuery(o) {
  const q = new URLSearchParams()
  if (o.only) q.set('only', o.only)
  if (!o.corpus) q.set('nocorpus', '1')
  return o.only || !o.corpus ? `?${q}` : ''
}

/** Resolves with the port once `server` listens; `start` calls its listen(), written out where it is used. */
function listening(server, start) {
  return new Promise((ok, no) => {
    server.once('error', no)
    server.once('listening', () => ok(server.address().port))
    start()
  })
}

function closeServer(server) {
  server.closeAllConnections?.()
  return new Promise((ok) => server.close(() => ok()))
}

/**
 * The check (see the head of the file); resolves with the exit code. The whole run's limit counts from the process's
 * start and covers every wait: Chrome's start, the first navigation, the page's run and the references. A launch still
 * under way when it passes is stopped (its signal aborted, which kills the half-started browser) before the check
 * returns. `limit` (a promise that resolves 'limit'), `launch` and `print` are for the tests; by default they are the
 * 120 s timer, cdp.mjs Browser.launch and the console.
 */
export async function check(o, mods, { limit = null, launch = (chrome, args, opts) => Browser.launch(chrome, args, opts), print = (l) => console.log(l) } = {}) {
  let timer
  const capped = limit ?? new Promise((ok) => { timer = setTimeout(() => ok('limit'), Math.max(0, RUN_LIMIT_MS - performance.now())) })
  /** A wait raced against the limit: its value, or 'limit'. */
  const within = (p) => Promise.race([p, capped])
  const scenes = mods.check.scenesOf(mods.check.onlyOf(o.only))
  let run = null
  const early = []
  const { refs, done: refsDone, worker } = startReferences(o.only, mods, (name) => run?.compare(name), (t) => (run === null ? early.push(t) : run.error(t)))
  // The whole run counts from the process's start, as the 120 s limit does.
  run = new Run({ mods, scenes, refs, out: o.out, print, corpus: o.corpus, started: 0 })
  for (const t of early) run.error(t)
  const server = createServer(handler((path, query, body) => run.posted(path, query, body), () => {}))
  const stop = new AbortController()
  let launched = null
  let browser = null
  let grace = null
  try {
    // As every test server does (src/zeroTrust.test.ts): a free port on the loopback literal.
    const port = await listening(server, () => server.listen(0, '127.0.0.1'))
    const chrome = findChrome(o.chrome ?? undefined)
    if (!chrome) {
      console.error('nightglass: no Chrome or Chromium found (set CHROME=/path/to/chrome or pass --chrome)')
      return 1
    }
    const net = loopbackOnly([...SOFTWARE_WEBGPU])
    const c0 = performance.now()
    launched = launch(chrome, net.args, { env: net.env, signal: stop.signal })
    let why = await within(launched.then((b) => {
      browser = b
      return 'launched'
    }))
    const chromeMs = browser === null ? null : performance.now() - c0
    if (browser !== null) {
      // A page exception or a console error fails the run; the page then has GRACE_MS to post `done` before the check ends.
      const trouble = (text) => {
        run.error(text)
        grace ??= setTimeout(() => run.finish('grace'), GRACE_MS)
      }
      browser.on('Runtime.exceptionThrown', (p) => trouble(`page exception: ${p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text}`))
      browser.on('Runtime.consoleAPICalled', (p) => {
        const text = p.args.map((a) => a.value ?? a.description ?? '').join(' ')
        if (p.type === 'error' || p.type === 'assert') trouble(`console ${p.type}: ${text}`)
        else if (p.type === 'warning') print(`nightglass: page warning: ${text}`)
      })
      browser.on('Log.entryAdded', ({ entry }) => {
        if (entry.level === 'error') trouble(`browser log: ${entry.text}${entry.url ? ` (${entry.url})` : ''}`)
        else if (entry.level === 'warning') print(`nightglass: browser warning: ${entry.text}`)
      })
      const page = browser
      why = await within(page.send('Log.enable').then(() => page.send('Page.navigate', { url: `http://127.0.0.1:${port}/${pageQuery(o)}` })).then(() => run.finished))
    }
    // The references ran while Chrome started: in by now, or soon after.
    let refsMs = null
    if (why !== 'limit') {
      const r = await within(refsDone.then((ms) => ({ ms })))
      if (r === 'limit') why = r
      else refsMs = r.ms
    }
    if (why === 'limit') {
      const where = browser === null ? 'Chrome had not started' : `scenes still without a line: ${scenes.filter((s) => !run.compared.has(s.name)).map((s) => s.name).join(', ') || 'none'}`
      run.error(`the whole run passed ${RUN_LIMIT_MS / 1000} s (${where})`)
    }
    run.settle()
    return run.summary(refsMs, chromeMs)
  } catch (e) {
    // Chrome did not start, or the page could not be opened.
    run.error(`the check stopped: ${e?.stack ?? e}`)
    run.settle()
    return run.summary(null, null)
  } finally {
    clearTimeout(timer)
    clearTimeout(grace)
    // A launch still under way is stopped: it kills what it started and rejects. A browser that did start is closed.
    stop.abort()
    const started = launched === null ? null : await launched.catch(() => null)
    await started?.close()
    await worker.terminate()
    await closeServer(server)
  }
}

async function serve(o, mods) {
  const print = (l) => console.log(l)
  const scenes = mods.check.scenesOf(mods.check.onlyOf(o.only))
  let run = null
  const { refs, done } = startReferences(o.only, mods, (name) => run?.compare(name), (t) => print(`nightglass: error ${t}`))
  // A run per page load. Its last lines (the scenes never compared, the times, the summary) are the answer to the
  // page's `done`, so the phone shows them too.
  const fresh = () => {
    const said = []
    run = new Run({ mods, scenes, refs, out: o.out, print: (l) => { print(l); said.push(l) }, corpus: o.corpus })
    run.said = said
  }
  fresh()
  const answer = handler(async (path, query, body) => {
    const r = run
    const text = await r.posted(path, query, body)
    if (path !== mods.check.CHECK_PATHS.done || r.summarised) return text
    r.summarised = true
    await done
    const from = r.said.length
    r.settle()
    r.summary(null, null)
    return r.said.slice(from).join('\n')
  }, () => fresh())
  const server = o.tls === null ? createServer(answer) : createSecureServer({ cert: readFileSync(o.tls.cert), key: readFileSync(o.tls.key) }, answer)
  // 127.0.0.1 unless --host named another address, which parseArgs takes only with --tls (src/zeroTrust.test.ts).
  const port = await listening(server, () => server.listen(o.port, o.host))
  const where = `${o.tls === null ? 'http' : 'https'}://${o.host === '127.0.0.1' ? 'localhost' : o.host}:${port}/${pageQuery(o)}`
  print(`nightglass: serving the check at ${where} (${o.host === '127.0.0.1' ? `127.0.0.1 only; on Android run adb reverse tcp:${port} tcp:${port} first` : 'the LAN, over TLS'}); Ctrl-C ends it`)
  const ms = await done
  print(`nightglass: references ready (${ms === null ? 'the worker failed' : `${(ms / 1000).toFixed(1)} s`}); open the page`)
  await new Promise(() => {})
}

async function main(argv) {
  let o
  try {
    o = parseArgs(argv)
  } catch (e) {
    console.error(`nightglass: ${e.message}`)
    return 2
  }
  const problem = nodeProblem()
  if (problem !== null) {
    console.error(`nightglass: ${problem}`)
    return 1
  }
  const mods = await loadModules()
  try {
    mods.check.scenesOf(mods.check.onlyOf(o.only))
  } catch (e) {
    console.error(`nightglass: ${e.message}`)
    return 2
  }
  return o.serve ? serve(o, mods) : check(o, mods)
}

if (!isMainThread && workerData?.mode === 'refs') {
  await referenceWorker(workerData)
} else if (isMainThread && process.argv[1] !== undefined && existsSync(process.argv[1]) && realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url))) {
  const code = await main(process.argv.slice(2))
  process.exitCode = code
  // Anything still holding the loop (a socket the browser left half closed) is not a reason to hang a CI job.
  setTimeout(() => process.exit(code), 2000).unref()
}
