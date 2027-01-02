// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It holds the site's model to what the page was built for: the pin equals the SHA256SUMS
 * line and the notice beside the model's licence (third_party/qwen3.5-0.8b/; the Windows app's, APP_MODEL,
 * equally its own, and the shell's file and size and the installer's config name the same file; the runner's pins in
 * the shell, the computer's SHA-256, the phones' file, size and hash, and the tiny test model's, are the page's and
 * the tiny model's own), the file's name is one the
 * in-page model accepts as a text model, siteUrl admits only a models/ file (or a speech/ file: the speech pack's folder) beside the page on its own origin, the
 * manifest offers only exactly the pin, and fetchSiteModel turns into a File only what arrived whole, with the pinned
 * size and SHA-256 (a short body, a long one, a wrong hash, an HTTP error and a stop each end with no File and a plain
 * sentence), counting as it goes. The fetch is a fake serving the tiny model (tools/browser/tinyGguf.mjs) under a pin
 * made from its bytes. downloadSiteModel is driven against a real HTTP server on this machine (node:http, through
 * Node's own fetch) that honours Range with If-Range, ignores it, changes its ETag, gives a weak ETag or only
 * Last-Modified, answers 416 or a range that does not fit, encodes its body, or cuts the connection off in the middle
 * of a hash block, writing into a part (modelPart.ts) over in-memory files that last across tries as the page's
 * storage does: a cut-off keeps what arrived and the next try asks only for the rest and ends with the pin's SHA-256;
 * anything the part cannot trust starts from the first byte (a whole part with a byte changed on disk among it); a
 * flipped byte after a resume is still refused and the part deleted. What breaks if it is removed? A pin that drifted
 * from its record, a fetch that strayed off the page's folder, a model kept before its hash was checked, or a resume
 * that stitched the wrong bytes together would pass in silence.
 */
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { APP_MODEL, LAUNCHER_WORD, SITE_DIR, SITE_MANIFEST, SITE_MODEL, contentRange, downloadSiteModel, fetchSiteModel, launcherServes, manifestText, parseManifest, restFits, siteUrl, validatorOf, type SiteFetch, type SiteModelPin, type SiteSink } from './siteModel.ts'
import { openPart, parseNote, type PartNote, type SyncFile } from './modelPart.ts'
import { APP_READ_BYTES } from '../07_Execute_Actions/desktopShell.ts'
import { localText } from './localCompute.ts'

// The tiny model is plain JavaScript (tools/ carries no types); a computed specifier keeps the page's typecheck off it.
const TINY: string = '../../tools/browser/tinyGguf.mjs'
const { tinyGguf } = (await import(TINY)) as { tinyGguf(o?: { letter?: string }): Uint8Array }

const read = (p: string): string => readFileSync(new URL(p, import.meta.url), 'utf8')
const sha = (b: Uint8Array): string => createHash('sha256').update(b).digest('hex')

test('the pin is the record beside the licence: the SHA256SUMS line, the notice\'s size and hash, and a name the in-page model takes as text', () => {
  assert.equal(read('../../third_party/qwen3.5-0.8b/SHA256SUMS'), `${SITE_MODEL.sha256}  ${SITE_MODEL.file}\n`)
  const notice = read('../../third_party/qwen3.5-0.8b/NOTICE')
  assert.ok(notice.includes(`${SITE_MODEL.file}   ${SITE_MODEL.bytes} bytes, sha256 ${SITE_MODEL.sha256}`), 'the notice names the pinned file, size and hash')
  assert.ok(notice.includes(SITE_MODEL.revision) && notice.includes(SITE_MODEL.repo), 'the notice names the repository and revision')
  assert.match(read('../../third_party/qwen3.5-0.8b/LICENSE'), /Apache License\s+Version 2\.0, January 2004[\s\S]*Copyright 2026 Alibaba Cloud/)
  assert.match(SITE_MODEL.sha256, /^[0-9a-f]{64}$/)
  assert.ok(Number.isSafeInteger(SITE_MODEL.bytes) && SITE_MODEL.bytes > 0)
  assert.match(SITE_MODEL.file, /^[A-Za-z0-9][A-Za-z0-9._-]*\.gguf$/)
  assert.match(SITE_MODEL.revision, /^[0-9a-f]{40}$/)
  assert.ok(localText(SITE_MODEL.file), 'the in-page model takes the file as a text model, not an embedder')
  assert.ok(Object.isFrozen(SITE_MODEL))
  assert.equal(SITE_MANIFEST, `${SITE_DIR}manifest.json`)
})

test('the app\'s pin is its own record beside its licence, and the shell and the installer name the same file and size', () => {
  assert.equal(read('../../third_party/qwen3.5-2b/SHA256SUMS'), `${APP_MODEL.sha256}  ${APP_MODEL.file}\n`)
  const notice = read('../../third_party/qwen3.5-2b/NOTICE')
  assert.ok(notice.includes(`${APP_MODEL.file}   ${APP_MODEL.bytes} bytes, sha256 ${APP_MODEL.sha256}`), 'the notice names the pinned file, size and hash')
  assert.ok(notice.includes(APP_MODEL.revision) && notice.includes(APP_MODEL.repo), 'the notice names the repository and revision')
  assert.match(read('../../third_party/qwen3.5-2b/LICENSE'), /Apache License\s+Version 2\.0, January 2004[\s\S]*Copyright 2026 Alibaba Cloud/)
  assert.match(APP_MODEL.sha256, /^[0-9a-f]{64}$/)
  assert.ok(Number.isSafeInteger(APP_MODEL.bytes) && APP_MODEL.bytes > 0)
  assert.match(APP_MODEL.file, /^[A-Za-z0-9][A-Za-z0-9._-]*\.gguf$/)
  assert.match(APP_MODEL.revision, /^[0-9a-f]{40}$/)
  assert.ok(localText(APP_MODEL.file), 'the in-page model takes the file as a text model, not an embedder')
  assert.ok(Object.isFrozen(APP_MODEL))
  assert.notEqual(APP_MODEL.file, SITE_MODEL.file, 'two models, two names: a copy of one is never taken for the other')
  // The shell's reading half names the same file and size, and gives at most what the page asks for in one read.
  const rs = read('../../src-tauri/src/model_file.rs')
  assert.match(rs, new RegExp(`pub const FILE: &str = "${APP_MODEL.file.replace(/\./g, '\\.')}";`))
  assert.match(rs, new RegExp(`pub const BYTES: u64 = ${APP_MODEL.bytes.toLocaleString('en-US').replace(/,/g, '_')};`))
  assert.match(rs, /pub const MAX_READ: u64 = 4 \* 1024 \* 1024;/)
  assert.equal(APP_READ_BYTES, 4 * 1024 * 1024)
  // The installer's config bundles exactly that file, its licence and its notice under models/.
  const conf = JSON.parse(read('../../src-tauri/tauri.model.conf.json')) as { bundle: { resources: Record<string, string> } }
  assert.deepEqual(conf.bundle.resources, Object.fromEntries([APP_MODEL.file, 'LICENSE', 'NOTICE'].map((f) => [`models/${f}`, `models/${f}`])))
  assert.match(read('../../src-tauri/.gitignore'), /^models$/m, 'the model is never committed')
  // The NixOS package fetches the same file at the same revision, refuses other bytes, and writes the manifest the
  // page reads from its pin's own values.
  const nix = read('../../tools/nix/model.nix')
  assert.ok(nix.includes(`file = "${APP_MODEL.file}";`), 'model.nix names the file')
  assert.ok(nix.includes(`bytes = ${APP_MODEL.bytes};`), 'and its size')
  assert.ok(nix.includes(`sha256 = "${APP_MODEL.sha256}";`), 'and its SHA-256, which fetchurl holds the download to')
  assert.ok(nix.includes(`repo = "${APP_MODEL.repo}";`) && nix.includes(`revision = "${APP_MODEL.revision}";`), 'and where it comes from')
  assert.match(nix, /url = "https:\/\/huggingface\.co\/\$\{repo\}\/resolve\/\$\{revision\}\/\$\{file\}";\n\s*name = file;\n\s*inherit sha256;/, 'one address, the pinned revision, named for the file (CI puts it in the store by that name)')
  assert.match(nix, /manifest = builtins\.toJSON \{\n\s*v = 1;\n\s*inherit file bytes sha256;\n\s*\};/, 'the manifest parseManifest takes, from the same values')
  assert.match(nix, /ln -s \$\{gguf\} \$dir\/\$\{file\}/, 'linked from its fetch, so the store holds it once')
  for (const f of ['LICENSE', 'NOTICE']) assert.ok(nix.includes(`install -m444 \${../../third_party/qwen3.5-2b/${f}} $dir/${f}`), `its ${f} beside it`)
  assert.match(nix, /license = lib\.licenses\.asl20;/)
  assert.deepEqual(parseManifest(JSON.stringify({ bytes: APP_MODEL.bytes, file: APP_MODEL.file, sha256: APP_MODEL.sha256, v: 1 }), APP_MODEL), { file: APP_MODEL.file, bytes: APP_MODEL.bytes, sha256: APP_MODEL.sha256 }, 'builtins.toJSON sorts the keys; the page reads them in any order')
  assert.match(notice, /The NixOS package \(the flake's `nix run` and its NixOS module\) carries the same file: tools\/nix\/model\.nix/)
})

test('every carrier of the app\'s model is named where its licence is: the notice beside it, the tool that places it, NOTICE.md and the audit', () => {
  // The four that carry it: the Windows installer, the Linux packages, the macOS app and the NixOS package. A fifth must
  // be named in each of these before it ships the file.
  const CARRIERS: Record<string, RegExp> = {
    'the Windows installer': /Windows installer/,
    'the Linux packages (.deb, .rpm, AppImage)': /Linux (?:packages|app's|app’s)[^]{0,80}\.deb[^]{0,40}\.rpm[^]{0,40}AppImage/,
    'the macOS app (.dmg, zipped .app)': /macOS app[^]{0,80}\.dmg/,
    'the NixOS package': /NixOS package/,
  }
  const flat = (t: string): string => t.replace(/\s*\n\s*(?:\* ?)?/g, ' ')
  const tool = read('../../tools/web/siteModel.mjs')
  const places = {
    'third_party/qwen3.5-2b/NOTICE': flat(read('../../third_party/qwen3.5-2b/NOTICE')),
    'NOTICE.md (shipped part)': flat(read('../../NOTICE.md').split('\n## Operator notes')[0]),
    'docs/ip-audit.md': flat(read('../../docs/ip-audit.md')),
    'tools/web/siteModel.mjs header': flat(tool.slice(0, tool.indexOf('*/'))),
  }
  for (const [where, text] of Object.entries(places)) {
    for (const [carrier, re] of Object.entries(CARRIERS)) {
      // The tool places the file for the two app packages; the NixOS package fetches it itself (tools/nix/model.nix).
      if (where.startsWith('tools/') && carrier === 'the NixOS package') continue
      assert.match(text, re, `${where} names ${carrier}`)
    }
  }
  // The Linux packages put it where the runner looks, and the notice says so.
  assert.ok(places['third_party/qwen3.5-2b/NOTICE'].includes(`/usr/lib/Crimson Noir Agent City/models/${APP_MODEL.file}`))
  // llama.cpp, compiled into the Linux app, travels with its licence text and a notice in every Linux package.
  const conf = JSON.parse(read('../../src-tauri/tauri.model.conf.json')) as { bundle: { linux: Record<string, { files: Record<string, string>; compression?: { type: string } }> } }
  const files = conf.bundle.linux.deb.files
  assert.deepEqual(Object.keys(files).sort(), ['/usr/share/doc/crimson-noir-agent-city/llama.cpp/LICENSE', '/usr/share/doc/crimson-noir-agent-city/llama.cpp/NOTICE'])
  for (const kind of ['rpm', 'appimage']) assert.deepEqual(conf.bundle.linux[kind].files, files, `the ${kind} carries the same two`)
  assert.equal(conf.bundle.linux.rpm.compression?.type, 'none', 'the .rpm stores the model as it is')
  assert.match(read('../../third_party/llama.cpp/LICENSE'), /^MIT License\n\nCopyright \(c\) 2023-2026 The ggml authors\n/)
  const notice = flat(read('../../third_party/llama.cpp/NOTICE'))
  assert.match(notice, /llama-cpp-sys-2 0\.1\.161/)
  assert.match(notice, /e7af607ebd5ec2932709ef918c17cca2f9b0fce4/)
  assert.match(notice, /\/usr\/share\/doc\/crimson-noir-agent-city\/llama\.cpp\/NOTICE and LICENSE/)
  assert.match(places['NOTICE.md (shipped part)'], /The native model runner in the Linux and macOS apps\./)
  // The macOS app holds the same two texts in its resources (bundle.macOS.files), and the notice says where.
  const mac = (JSON.parse(read('../../src-tauri/tauri.model.conf.json')) as { bundle: { macOS: { files: Record<string, string> } } }).bundle.macOS.files
  assert.deepEqual(mac, { 'Resources/licenses/llama.cpp/LICENSE': '../third_party/llama.cpp/LICENSE', 'Resources/licenses/llama.cpp/NOTICE': '../third_party/llama.cpp/NOTICE' })
  assert.match(notice, /Contents\/Resources\/licenses\/llama\.cpp\/NOTICE and LICENSE/)
  assert.doesNotMatch(notice, /The Windows, macOS/, 'the notice no longer says the macOS build does not compile it')
})

test('launcherServes: only a page on http://127.0.0.1 with models=1 in its address, the NixOS launcher\'s, is served the launcher\'s model', () => {
  assert.equal(LAUNCHER_WORD, 'models')
  for (const href of ['http://127.0.0.1:4180/?models=1', 'http://127.0.0.1:4180/?vram=8.0&models=1', 'http://127.0.0.1:5000/index.html?quality=4&models=1#x']) assert.equal(launcherServes(href), true, href)
  for (const href of [
    'http://127.0.0.1:4180/', // a launcher with no model folder adds nothing
    'http://127.0.0.1:4180/?models=0', // the command line said no
    'http://127.0.0.1:4180/?models=true',
    'http://localhost:4180/?models=1', // the launcher listens on 127.0.0.1 alone
    'http://[::1]:4180/?models=1',
    'https://127.0.0.1:4180/?models=1',
    'https://cassius-software.github.io/Crimson-Noir-AI-Agent-City/?models=1', // the web copy
    'http://tauri.localhost/?models=1', // the Windows app
    'file:///home/me/dist/index.html?models=1',
    'not an address',
  ]) assert.equal(launcherServes(href), false, href)
})

test('the runner\'s pins in the shell are the page\'s: the computer\'s hash, the phones\' model, and the tiny test model as tinyGguf writes it', () => {
  const rs = read('../../src-tauri/src/model_file.rs')
  const num = (n: number): string => n.toLocaleString('en-US').replace(/,/g, '_')
  const esc = (f: string): string => f.replace(/\./g, '\\.')
  assert.match(rs, new RegExp(`pub const APP_SHA256: &str = "${APP_MODEL.sha256}";`))
  assert.match(rs, new RegExp(`pub const PHONE_FILE: &str = "${esc(SITE_MODEL.file)}";`))
  assert.match(rs, new RegExp(`pub const PHONE_BYTES: u64 = ${num(SITE_MODEL.bytes)};`))
  assert.match(rs, new RegExp(`pub const PHONE_SHA256: &str = "${SITE_MODEL.sha256}";`))
  const tiny = tinyGguf()
  assert.match(rs, /pub const TINY_FILE: &str = "tiny-a\.gguf";/)
  assert.match(rs, new RegExp(`pub const TINY_BYTES: u64 = ${num(tiny.length)};`))
  assert.match(rs, new RegExp(`pub const TINY_SHA256: &str = "${sha(tiny)}";`))
  // Which the runner is handed: the tiny model only with the tiny-model feature, the phones' on a phone, else the computer's.
  assert.match(rs, /pub const fn carried\(\) -> Carried \{\n {4}if cfg!\(feature = "tiny-model"\) \{\n {8}Carried \{ file: TINY_FILE, bytes: TINY_BYTES, sha256: TINY_SHA256 \}\n {4}\} else if cfg!\(mobile\) \{\n {8}Carried \{ file: PHONE_FILE, bytes: PHONE_BYTES, sha256: PHONE_SHA256 \}\n {4}\} else \{\n {8}Carried \{ file: FILE, bytes: BYTES, sha256: APP_SHA256 \}\n {4}\}\n\}/)
  // The end-to-end build's config bundles exactly the tiny model under models/, and no shipped config names it.
  const conf = JSON.parse(read('../../src-tauri/tauri.tiny.conf.json')) as { bundle: Record<string, unknown> }
  assert.deepEqual(conf.bundle, { resources: { 'models/tiny-a.gguf': 'models/tiny-a.gguf' } })
  for (const shipped of ['tauri.conf.json', 'tauri.model.conf.json']) assert.ok(!read(`../../src-tauri/${shipped}`).includes('tiny-a'), shipped)
})

test('siteModel.ts names no address and fetches nothing itself: the fetch is handed in', () => {
  const code = read('./siteModel.ts').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
  assert.doesNotMatch(code, /https?:\/\//)
  assert.doesNotMatch(code, /\bfetch\s*\(/)
})

test('siteUrl admits a models/ or speech/ file beside the page on its own origin, and nothing else', () => {
  const base = 'https://owner.github.io/Crimson-Noir-AI-Agent-City/?players=2#x'
  assert.equal(siteUrl('models/manifest.json', base), 'https://owner.github.io/Crimson-Noir-AI-Agent-City/models/manifest.json')
  assert.equal(siteUrl(`models/${SITE_MODEL.file}`, base), `https://owner.github.io/Crimson-Noir-AI-Agent-City/models/${SITE_MODEL.file}`)
  assert.equal(siteUrl('models/LICENSE', 'https://owner.github.io/Crimson-Noir-AI-Agent-City/index.html'), 'https://owner.github.io/Crimson-Noir-AI-Agent-City/models/LICENSE')
  assert.equal(siteUrl('models/x.gguf', 'http://127.0.0.1:8000/'), 'http://127.0.0.1:8000/models/x.gguf')
  // The origin's root is another site on GitHub Pages; anything that climbs, names a host or a scheme is refused.
  // The speech pack's folder is the one other folder the page serves itself from (speechPack.ts), under the same rules.
  assert.equal(siteUrl('speech/manifest.json', base), 'https://owner.github.io/Crimson-Noir-AI-Agent-City/speech/manifest.json')
  assert.equal(siteUrl('speech/encoder_model.onnx', 'http://127.0.0.1:8000/'), 'http://127.0.0.1:8000/speech/encoder_model.onnx')
  for (const path of ['/speech/x.onnx', 'speech/../index.html', 'speech/', 'speech/a/b.onnx', 'speech/..', 'speech/.hidden', 'speechx/a.onnx', 'other/a.onnx', 'modelsspeech/a']) {
    assert.throws(() => siteUrl(path, base), /is not a file this site serves beside the page/, path)
  }
  for (const path of ['/models/x.gguf', 'models/../index.html', 'models/', 'models/a/b.gguf', '../models/x.gguf', 'https://evil.example/models/x.gguf', '//evil.example/models/x.gguf', 'models/..', 'models/.hidden', 'x.gguf', 'models/x y.gguf', 'models/x?.gguf', 'models\\x.gguf']) {
    assert.throws(() => siteUrl(path, base), /is not a file this site serves beside the page/, path)
  }
  for (const page of ['file:///C:/Users/me/Downloads/index.html', 'blob:https://owner.github.io/1234', 'data:text/html,hi', 'tauri://localhost/index.html']) {
    assert.throws(() => siteUrl('models/x.gguf', page), /not served by a web server/, page)
  }
  assert.throws(() => siteUrl('models/x.gguf', 'not a url'), /no address/)
})

test('the manifest offers the model only when it names exactly the pin', () => {
  assert.deepEqual(parseManifest(manifestText()), { file: SITE_MODEL.file, bytes: SITE_MODEL.bytes, sha256: SITE_MODEL.sha256 })
  assert.equal(manifestText(), `{"v":1,"file":"${SITE_MODEL.file}","bytes":${SITE_MODEL.bytes},"sha256":"${SITE_MODEL.sha256}"}\n`)
  const m = JSON.parse(manifestText()) as Record<string, unknown>
  for (const [k, v] of [['v', 2], ['file', 'other.gguf'], ['bytes', SITE_MODEL.bytes + 1], ['bytes', String(SITE_MODEL.bytes)], ['sha256', SITE_MODEL.sha256.toUpperCase()], ['sha256', '0'.repeat(64)]] as const) {
    assert.equal(parseManifest(JSON.stringify({ ...m, [k]: v })), null, `${k} = ${String(v)}`)
  }
  for (const text of ['', '<!doctype html><title>404</title>', 'null', '[]', '{"v":1}', '{']) assert.equal(parseManifest(text), null, text)
  const other: SiteModelPin = { ...SITE_MODEL, file: 'tiny-a.gguf', bytes: 10, sha256: 'a'.repeat(64) }
  assert.equal(parseManifest(manifestText(), other), null, 'a manifest for another pin is no offer')
  assert.ok(parseManifest(manifestText(other), other))
})

/** A pin for the tiny model, and a fake site serving `body` (the model's bytes by default) in `pieces` pieces. */
function site(opts: { body?: Uint8Array; status?: number; pieces?: number; breakAt?: number } = {}) {
  const model = tinyGguf({ letter: 'a' })
  const pin: SiteModelPin = { ...SITE_MODEL, file: 'tiny-a.gguf', bytes: model.length, sha256: sha(model) }
  const body = opts.body ?? model
  const asked: { path: string; init: RequestInit }[] = []
  const fetchFn: SiteFetch = async (path, init) => {
    asked.push({ path, init })
    if ((opts.status ?? 200) !== 200) return new Response('<!doctype html>not here', { status: opts.status })
    const pieces = opts.pieces ?? 7
    const size = Math.ceil(body.length / pieces)
    let at = 0
    const stream = new ReadableStream<Uint8Array>({
      pull(ctl) {
        if (opts.breakAt !== undefined && at >= opts.breakAt) { ctl.error(new TypeError('network error')); return }
        if (at >= body.length) { ctl.close(); return }
        ctl.enqueue(body.slice(at, at + size))
        at += size
      },
    })
    return new Response(stream, { status: 200 })
  }
  return { model, pin, fetchFn, asked }
}

test('fetchSiteModel: the whole model, its size and hash the pin\'s, becomes a File named for it; progress counts up to the size; nothing is kept in the HTTP cache', async () => {
  const s = site()
  const seen: [number, number][] = []
  const file = await fetchSiteModel(s.fetchFn, s.pin, (done, total) => seen.push([done, total]))
  assert.ok(file instanceof File)
  assert.equal(file.name, 'tiny-a.gguf')
  assert.equal(file.size, s.model.length)
  assert.deepEqual(new Uint8Array(await file.arrayBuffer()), s.model)
  assert.deepEqual(s.asked.map((a) => a.path), ['models/tiny-a.gguf'])
  assert.equal(s.asked[0].init.cache, 'no-store')
  assert.deepEqual(seen[0], [0, s.model.length])
  assert.deepEqual(seen.at(-1), [s.model.length, s.model.length])
  for (let i = 1; i < seen.length; i++) assert.ok(seen[i][0] >= seen[i - 1][0], 'progress never goes back')
  assert.ok(seen.length > 3, 'told as it arrives')
})

test('fetchSiteModel refuses what is not the pinned model, with no File: a flipped byte, a short body, a long one, a broken connection, an HTTP error', async () => {
  const flipped = site()
  const bad = flipped.model.slice()
  bad[bad.length - 1] ^= 1
  const f1 = site({ body: bad })
  await assert.rejects(fetchSiteModel(f1.fetchFn, flipped.pin, () => {}), /not the model this page was built for \(its SHA-256 differs\), so nothing was kept/)
  const short = site()
  await assert.rejects(fetchSiteModel(site({ body: short.model.slice(0, short.model.length - 100) }).fetchFn, short.pin, () => {}), /the download stopped at [\d,]+ of [\d,]+ bytes: try again/)
  const long = site()
  const more = new Uint8Array(long.model.length + 1)
  more.set(long.model)
  let last = 0
  await assert.rejects(fetchSiteModel(site({ body: more, pieces: 3 }).fetchFn, long.pin, (d) => { last = d }), /larger than the model this page was built for/)
  assert.ok(last <= long.pin.bytes, 'nothing past the pin\'s size is counted')
  const broken = site({ breakAt: 1 })
  await assert.rejects(fetchSiteModel(broken.fetchFn, broken.pin, () => {}), /the download stopped at [\d,]+ of [\d,]+ (?:MB|bytes): try again/)
  for (const status of [404, 429, 500]) {
    const s = site({ status })
    await assert.rejects(fetchSiteModel(s.fetchFn, s.pin, () => {}), new RegExp(`this site did not send the model \\(HTTP ${status}${status === 429 ? ', too many downloads for now' : ''}\\): try again later`))
  }
  const away: SiteFetch = async () => { throw new TypeError('Failed to fetch') }
  await assert.rejects(fetchSiteModel(away, site().pin, () => {}), /this site could not be reached for the model \(Failed to fetch\)/)
})

test('fetchSiteModel from the app: the same checks, in the app\'s words (copied from the app, never "this site" or "download")', async () => {
  const s = site()
  const file = await fetchSiteModel(s.fetchFn, s.pin, () => {}, undefined, 'app')
  assert.deepEqual(new Uint8Array(await file.arrayBuffer()), s.model)
  const bad = s.model.slice()
  bad[0] ^= 1
  await assert.rejects(fetchSiteModel(site({ body: bad }).fetchFn, s.pin, () => {}, undefined, 'app'), /^Error: what the app sent is not the model this page was built for \(its SHA-256 differs\), so nothing was kept$/)
  await assert.rejects(fetchSiteModel(site({ body: s.model.slice(0, 100) }).fetchFn, s.pin, () => {}, undefined, 'app'), /^Error: the copy from the app stopped at [\d,]+ of [\d,]+ bytes: try again$/)
  const more = new Uint8Array(s.model.length + 1)
  more.set(s.model)
  await assert.rejects(fetchSiteModel(site({ body: more }).fetchFn, s.pin, () => {}, undefined, 'app'), /^Error: what the app sent is larger than the model/)
  const unread: SiteFetch = async () => { throw new Error('the app\'s model is not beside the app (os error 2)') }
  await assert.rejects(fetchSiteModel(unread, s.pin, () => {}, undefined, 'app'), /^Error: the app could not read the model it carries \(the app's model is not beside the app \(os error 2\)\): install the app again and try again$/)
})

test('fetchSiteModel from the launcher: the same checks, in the launcher\'s words (copied from the launcher, never "this site", "download" or "the app")', async () => {
  const s = site()
  const file = await fetchSiteModel(s.fetchFn, s.pin, () => {}, undefined, 'launcher')
  assert.deepEqual(new Uint8Array(await file.arrayBuffer()), s.model)
  const bad = s.model.slice()
  bad[0] ^= 1
  await assert.rejects(fetchSiteModel(site({ body: bad }).fetchFn, s.pin, () => {}, undefined, 'launcher'), /^Error: what the launcher sent is not the model this page was built for \(its SHA-256 differs\), so nothing was kept$/)
  await assert.rejects(fetchSiteModel(site({ body: s.model.slice(0, 100) }).fetchFn, s.pin, () => {}, undefined, 'launcher'), /^Error: the copy from the launcher stopped at [\d,]+ of [\d,]+ bytes: try again$/)
  const more = new Uint8Array(s.model.length + 1)
  more.set(s.model)
  await assert.rejects(fetchSiteModel(site({ body: more }).fetchFn, s.pin, () => {}, undefined, 'launcher'), /^Error: what the launcher sent is larger than the model/)
  await assert.rejects(fetchSiteModel(site({ status: 404 }).fetchFn, s.pin, () => {}, undefined, 'launcher'), /^Error: the launcher did not send the model \(HTTP 404\)/)
  const away: SiteFetch = async () => { throw new TypeError('Failed to fetch') }
  await assert.rejects(fetchSiteModel(away, s.pin, () => {}, undefined, 'launcher'), /^Error: the launcher that opened this page could not be reached for its model \(Failed to fetch\): start the city again and try again$/)
})

test('fetchSiteModel stops when asked: before it starts, and mid-download, with the stop\'s own reason', async () => {
  const s = site({ pieces: 50 })
  const early = new AbortController()
  early.abort(new Error('stopped'))
  await assert.rejects(fetchSiteModel(s.fetchFn, s.pin, () => {}, early.signal), /stopped/)
  assert.equal(s.asked.length, 0, 'nothing is asked of the site after a stop')
  const mid = new AbortController()
  await assert.rejects(fetchSiteModel(s.fetchFn, s.pin, (done) => { if (done > 0) mid.abort(new Error('the visitor stopped it')) }, mid.signal), /the visitor stopped it/)
})

test('the refusal survives a browser whose blob() reports any stream error as a bare "Failed to fetch" (Chrome does)', async () => {
  const real = Response.prototype.blob
  Response.prototype.blob = async function (this: Response) {
    try {
      return await real.call(this)
    } catch {
      throw new TypeError('Failed to fetch')
    }
  }
  try {
    const good = site()
    const bad = good.model.slice()
    bad[10] ^= 1
    await assert.rejects(fetchSiteModel(site({ body: bad }).fetchFn, good.pin, () => {}), /its SHA-256 differs\), so nothing was kept/)
    const more = new Uint8Array(good.model.length + 1)
    more.set(good.model)
    await assert.rejects(fetchSiteModel(site({ body: more }).fetchFn, good.pin, () => {}), /larger than the model this page was built for/)
    const broken = site({ breakAt: 1 })
    await assert.rejects(fetchSiteModel(broken.fetchFn, broken.pin, () => {}), /the download stopped at [\d,]+ of [\d,]+ (?:MB|bytes): try again/)
    assert.ok(await fetchSiteModel(good.fetchFn, good.pin, () => {}), 'and the right file still arrives')
  } finally {
    Response.prototype.blob = real
  }
})

test('a download that ended short reads in megabytes while they differ, and in bytes once they would read the same (never "N of N MB")', async () => {
  const MIB = 1024 * 1024
  const pinOf = (bytes: number): SiteModelPin => ({ ...site().pin, bytes })
  const cut = (got: number): SiteFetch => async () => new Response(new Uint8Array(got))
  await assert.rejects(fetchSiteModel(cut(2 * MIB + 5), pinOf(379 * MIB + 400_000), () => {}), /the download stopped at 2 of 379 MB: try again/)
  await assert.rejects(fetchSiteModel(cut(379 * MIB + 1), pinOf(379 * MIB + 400_000), () => {}), /the download stopped at 397,410,305 of 397,810,304 bytes: try again/)
  // The model's size is rounded, as the card shows it (App.tsx sizeText, Concierge.tsx gettingLine): the site's model
  // is 552.76 MB, so "of 553 MB" even a byte short of the end, never "552 of 552 MB"; the app's is 1331.5 MB. The real
  // pins' sizes are too big to stream here, so a part that says it holds the whole file ends at the size given.
  assert.equal(Math.round(SITE_MODEL.bytes / MIB), 553)
  assert.equal(Math.round(APP_MODEL.bytes / MIB), 1332)
  const ended = (pin: SiteModelPin, bytes: number): SiteSink => ({
    at: pin.bytes, validator: null, begin: () => {}, put: async () => {}, hold: async () => bytes, discard: async () => {},
    end: async () => ({ bytes, sha256: null }),
  })
  const stopped = (pin: SiteModelPin, bytes: number, from?: 'app'): Promise<void> => downloadSiteModel(() => assert.fail('nothing asked'), pin, ended(pin, bytes), () => {}, undefined, from)
  await assert.rejects(stopped(SITE_MODEL, 2 * MIB + 5), /^Error: the download stopped at 2 of 553 MB: try again$/)
  await assert.rejects(stopped(SITE_MODEL, SITE_MODEL.bytes - 1), /^Error: the download stopped at 552 of 553 MB: try again$/)
  await assert.rejects(stopped(APP_MODEL, APP_MODEL.bytes - 1, 'app'), /^Error: the copy from the app stopped at 1331 of 1332 MB: try again$/)
  // A size that rounds down: past its last whole megabyte, bytes.
  const down = pinOf(1331 * MIB + 400_000)
  await assert.rejects(stopped(down, 1331 * MIB + 1), /^Error: the download stopped at 1,395,654,657 of 1,396,054,656 bytes: try again$/)
})

test('a body that arrived whole and checked, which the browser then could not hold, says so (not "the download stopped")', async () => {
  const real = Response.prototype.blob
  Response.prototype.blob = async function (this: Response) {
    await real.call(this)
    throw new DOMException('The requested file could not be read', 'NotReadableError')
  }
  try {
    const s = site()
    await assert.rejects(fetchSiteModel(s.fetchFn, s.pin, () => {}), /the model arrived whole and checked, but this browser could not hold it \(The requested file could not be read\), so nothing was kept/)
  } finally {
    Response.prototype.blob = real
  }
})

test('a stop that comes after the last byte, while the browser still makes the file, hands nothing on', async () => {
  const real = Response.prototype.blob
  const late = new AbortController()
  Response.prototype.blob = async function (this: Response) {
    const b = await real.call(this)
    late.abort(new Error('stopped at the very end'))
    return b
  }
  try {
    const s = site()
    await assert.rejects(fetchSiteModel(s.fetchFn, s.pin, () => {}, late.signal), /stopped at the very end/)
  } finally {
    Response.prototype.blob = real
  }
})


/** A file of the page's storage in memory (the part, or its note), kept across tries as the storage keeps it. */
class MemFile implements SyncFile {
  data = new Uint8Array(0)
  read(buf: Uint8Array, o: { at: number }): number {
    const n = Math.max(0, Math.min(buf.length, this.data.length - o.at))
    buf.set(this.data.subarray(o.at, o.at + n))
    return n
  }
  write(buf: Uint8Array, o: { at: number }): number {
    if (o.at + buf.length > this.data.length) {
      const grown = new Uint8Array(o.at + buf.length)
      grown.set(this.data)
      this.data = grown
    }
    this.data.set(buf, o.at)
    return buf.length
  }
  truncate(n: number): void { this.data = this.data.slice(0, n) }
  getSize(): number { return this.data.length }
  flush(): void {}
  close(): void {}
}

/** One directory of the page's storage: the part and its note, and whether the part was deleted. */
interface Shelf { part: MemFile; note: MemFile; discarded: number }
const shelf = (): Shelf => ({ part: new MemFile(), note: new MemFile(), discarded: 0 })
const noteOn = (sh: Shelf): PartNote | null => parseNote(new TextDecoder().decode(sh.note.data))

/** A sink over the part on `sh` (modelPart.ts openPart, writes of `buffer` bytes), its calls run in order as the worker runs them. */
async function sinkOn(sh: Shelf, pin: SiteModelPin, buffer = 4096): Promise<SiteSink> {
  const w = await openPart(sh.part, sh.note, pin, Date.now, buffer)
  let q: Promise<unknown> = Promise.resolve()
  const then = <T>(f: () => Promise<T>): Promise<T> => {
    const p = q.then(f)
    q = p.catch(() => undefined)
    return p
  }
  return {
    at: w.found.at,
    validator: w.found.validator,
    begin: (at, v) => { void then(() => w.begin(at, v)) },
    put: (b) => then(() => w.put(b.slice())).then(() => undefined),
    hold: () => then(() => w.hold()),
    end: () => then(() => w.end()),
    discard: () => then(async () => {
      await w.close().catch(() => undefined)
      sh.part.data = new Uint8Array(0)
      sh.note.data = new Uint8Array(0)
      sh.discarded++
    }),
  }
}

/** How the fake server answers a request for the model. */
interface Serve {
  /** The ETag it sends (null: none); a function of the request's number to change it between requests. */
  etag?: string | null | ((n: number) => string | null)
  lastModified?: string | null
  /** Ranges: honoured with If-Range (the default), ignored (always 200), 416, or a 206 whose range starts elsewhere. */
  range?: 'honour' | 'ignore' | '416' | 'elsewhere'
  /** The body of request n (the model by default). */
  body?: (n: number) => Uint8Array
  /** Request n's connection is cut after this many bytes of its body. */
  cutAt?: (n: number) => number | null
  encoding?: string
  status?: number
}

/** A server on this machine serving one model under models/, and what it was asked: each request's Range, If-Range, status and bytes sent. */
async function serve(model: Uint8Array, o: Serve = {}) {
  const asked: { range: string | null; ifRange: string | null; status: number; sent: number }[] = []
  const server = createServer((req: IncomingMessage, res: ServerResponse) => {
    const n = asked.length
    const body = o.body?.(n) ?? model
    const etag = typeof o.etag === 'function' ? o.etag(n) : o.etag === undefined ? '"m-1"' : o.etag
    const head: Record<string, string> = { 'Content-Type': 'application/octet-stream', 'Accept-Ranges': 'bytes' }
    if (etag !== null) head.ETag = etag
    if (o.lastModified) head['Last-Modified'] = o.lastModified
    if (o.encoding) head['Content-Encoding'] = o.encoding
    const range = typeof req.headers.range === 'string' ? req.headers.range : null
    const ifRange = typeof req.headers['if-range'] === 'string' ? req.headers['if-range'] : null
    const entry = { range, ifRange, status: 200, sent: 0 }
    asked.push(entry)
    if (o.status) {
      entry.status = o.status
      res.writeHead(o.status, head).end('not now')
      return
    }
    let from = 0
    const m = range ? /^bytes=(\d+)-$/.exec(range) : null
    const matches = ifRange === null || ifRange === etag || (etag === null && ifRange === o.lastModified)
    if (m && o.range !== 'ignore' && matches) {
      if (o.range === '416' || Number(m[1]) >= body.length) {
        entry.status = 416
        res.writeHead(416, { ...head, 'Content-Range': `bytes */${body.length}` }).end()
        return
      }
      from = Number(m[1])
      const said = o.range === 'elsewhere' ? from + 1 : from
      entry.status = 206
      res.writeHead(206, { ...head, 'Content-Range': `bytes ${said}-${body.length - 1}/${body.length}`, 'Content-Length': String(body.length - from) })
    } else {
      res.writeHead(200, { ...head, 'Content-Length': String(body.length) })
    }
    const rest = body.subarray(from)
    const cut = o.cutAt?.(n) ?? null
    if (cut !== null && cut < rest.length) {
      entry.sent = cut
      res.write(rest.subarray(0, cut), () => setTimeout(() => res.socket?.destroy(), 10))
      return
    }
    entry.sent = rest.length
    res.end(rest)
  })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}/city/`
  const fetchFn: SiteFetch = (path, init) => fetch(siteUrl(path, base), init)
  return { asked, fetchFn, close: () => new Promise<void>((r) => { server.closeAllConnections(); server.close(() => r()) }) }
}

/** The tiny model and its pin. */
function tinyPinned(): { model: Uint8Array; pin: SiteModelPin } {
  const model = tinyGguf({ letter: 'a' })
  return { model, pin: { ...SITE_MODEL, file: 'tiny-a.gguf', bytes: model.length, sha256: sha(model) } }
}

/** Where the first try is cut: about 40% in, and not on a hash block's edge (the saved hash holds a tail). */
const cutOf = (model: Uint8Array): number => Math.floor(model.length * 0.4) + 13

test('downloadSiteModel: cut off mid-hash, it keeps what arrived; the next try asks only for the rest (Range, If-Range), takes the 206 and ends with the pin\'s SHA-256', async () => {
  const { model, pin } = tinyPinned()
  const cut = cutOf(model)
  const srv = await serve(model, { cutAt: (n) => (n === 0 ? cut : null) })
  try {
    const sh = shelf()
    const first: number[] = []
    await assert.rejects(downloadSiteModel(srv.fetchFn, pin, await sinkOn(sh, pin), (d) => first.push(d)), /the download stopped at [\d,]+ of [\d,]+ bytes: try again, and the next try asks this site only for the rest$/)
    assert.equal(first[0], 0, 'a first try counts from 0')
    const kept = noteOn(sh)
    assert.equal(kept?.at, cut, 'every byte that arrived is written and noted, not only whole writes')
    assert.equal(kept?.validator, '"m-1"')
    assert.equal(cut % 64 !== 0 && (kept?.hash.tail.length ?? 0) > 0, true, 'the hash was saved in the middle of a block')
    const again: [number, number][] = []
    const sink = await sinkOn(sh, pin)
    assert.equal(sink.at, cut)
    await downloadSiteModel(srv.fetchFn, pin, sink, (d, t) => again.push([d, t]))
    assert.deepEqual(again[0], [cut, pin.bytes], 'a resumed download\'s first count is where it stopped')
    assert.deepEqual(again.at(-1), [pin.bytes, pin.bytes])
    assert.deepEqual(sh.part.data, model)
    assert.deepEqual(srv.asked.map((a) => [a.range, a.ifRange, a.status]), [[null, null, 200], [`bytes=${cut}-`, '"m-1"', 206]])
    assert.equal(srv.asked.reduce((n, a) => n + a.sent, 0), model.length, 'every byte was sent once')
  } finally {
    await srv.close()
  }
})

test('downloadSiteModel starts over from the first byte when the server ignores Range (200), or its ETag changed (If-Range fails: 200 with the new file)', async () => {
  const { model, pin } = tinyPinned()
  const cut = cutOf(model)
  for (const o of [{ range: 'ignore' as const }, { etag: (n: number) => `"m-${n}"` }]) {
    const srv = await serve(model, { ...o, cutAt: (n) => (n === 0 ? cut : null) })
    try {
      const sh = shelf()
      await assert.rejects(downloadSiteModel(srv.fetchFn, pin, await sinkOn(sh, pin), () => {}), /stopped at/)
      const counts: number[] = []
      await downloadSiteModel(srv.fetchFn, pin, await sinkOn(sh, pin), (d) => counts.push(d))
      assert.equal(counts[0], 0, `${JSON.stringify(o)}: counted from 0 again`)
      assert.deepEqual(sh.part.data, model, 'the part was emptied first, not written over')
      assert.equal(srv.asked[1].range, `bytes=${cut}-`)
      assert.equal(srv.asked[1].status, 200)
      // The second answer's ETag ("m-1": the first was "m-0" where it changes) is the one the part now holds.
      assert.equal(noteOn(sh)?.validator, '"m-1"', 'the note takes the validator of the answer it holds')
    } finally {
      await srv.close()
    }
  }
})

test('downloadSiteModel picks up with Last-Modified where there is no ETag, and never with a weak ETag, an encoded body or Accept-Ranges: none', async () => {
  const { model, pin } = tinyPinned()
  const cut = cutOf(model)
  const date = 'Wed, 11 Nov 2026 10:00:00 GMT'
  const lm = await serve(model, { etag: null, lastModified: date, cutAt: (n) => (n === 0 ? cut : null) })
  try {
    const sh = shelf()
    await assert.rejects(downloadSiteModel(lm.fetchFn, pin, await sinkOn(sh, pin), () => {}), /only for the rest/)
    await downloadSiteModel(lm.fetchFn, pin, await sinkOn(sh, pin), () => {})
    assert.deepEqual(lm.asked.map((a) => [a.range, a.ifRange, a.status]), [[null, null, 200], [`bytes=${cut}-`, date, 206]])
    assert.deepEqual(sh.part.data, model)
  } finally {
    await lm.close()
  }
  for (const o of [{ etag: 'W/"m-1"' }, { encoding: 'gzip' }]) {
    const srv = await serve(model, { ...o, cutAt: (n) => (n === 0 ? cut : null) })
    try {
      const sh = shelf()
      // The body is not really gzip, so Node's fetch fails it as it decodes: only what the header does to the note is looked at.
      await assert.rejects(downloadSiteModel(srv.fetchFn, pin, await sinkOn(sh, pin), () => {}), (e: Error) => /stopped at/.test(e.message) && !/the rest/.test(e.message))
      assert.equal(noteOn(sh)?.validator, null, `${JSON.stringify(o)}: nothing to ask with`)
      const sink = await sinkOn(sh, pin)
      assert.equal(sink.at, 0)
      if (!o.encoding) {
        await downloadSiteModel(srv.fetchFn, pin, sink, () => {})
        assert.equal(srv.asked[1].range, null, 'no Range is sent without a validator')
        assert.deepEqual(sh.part.data, model)
      }
    } finally {
      await srv.close()
    }
  }
  const h = (o: Record<string, string>): Headers => new Headers(o)
  assert.equal(validatorOf(h({ etag: '"a"' })), '"a"')
  assert.equal(validatorOf(h({ etag: 'W/"a"', 'last-modified': date })), null, 'a weak ETag: no fallback to the date')
  assert.equal(validatorOf(h({ 'last-modified': date })), date)
  assert.equal(validatorOf(h({ 'last-modified': 'yesterday-ish' })), null)
  assert.equal(validatorOf(h({ etag: '"a"', 'accept-ranges': 'none' })), null)
  assert.equal(validatorOf(h({ etag: '"a"', 'content-encoding': 'br' })), null)
  assert.equal(validatorOf(h({ etag: '"a"', 'content-encoding': 'identity' })), '"a"')
  assert.equal(validatorOf(h({ etag: 'a' })), null, 'an ETag without its quotes is not one')
  assert.equal(validatorOf(h({})), null)
})

test('downloadSiteModel asks once more from the first byte when the rest cannot be sent (416) or the 206 does not fit the part', async () => {
  const { model, pin } = tinyPinned()
  const cut = cutOf(model)
  for (const range of ['416', 'elsewhere'] as const) {
    const srv = await serve(model, { cutAt: (n) => (n === 0 ? cut : null) })
    try {
      const sh = shelf()
      await assert.rejects(downloadSiteModel(srv.fetchFn, pin, await sinkOn(sh, pin), () => {}), /stopped at/)
      const again = await serve(model, { range })
      try {
        await downloadSiteModel(again.fetchFn, pin, await sinkOn(sh, pin), () => {})
        assert.deepEqual(again.asked.map((a) => [a.range, a.status]), [[`bytes=${cut}-`, range === '416' ? 416 : 206], [null, 200]], range)
        assert.deepEqual(sh.part.data, model)
      } finally {
        await again.close()
      }
    } finally {
      await srv.close()
    }
  }
  const res = (status: number, h: Record<string, string>): Response => new Response(status === 206 ? 'x' : null, { status, headers: h })
  const rest = `bytes 100-${pin.bytes - 1}/${pin.bytes}`
  assert.ok(restFits(res(206, { 'content-range': rest, etag: '"v"' }), 100, pin, '"v"'))
  assert.ok(restFits(res(206, { 'content-range': rest }), 100, pin, '"v"'), 'a 206 that does not repeat the ETag')
  assert.ok(!restFits(res(206, { 'content-range': rest, etag: '"w"' }), 100, pin, '"v"'), 'another ETag')
  assert.ok(!restFits(res(206, { 'content-range': `bytes 100-200/${pin.bytes}` }), 100, pin, '"v"'), 'not to the end')
  assert.ok(!restFits(res(206, { 'content-range': `bytes 100-${pin.bytes}/${pin.bytes + 1}` }), 100, pin, '"v"'), 'another total')
  assert.ok(!restFits(res(206, { 'content-range': rest, 'content-length': '5' }), 100, pin, '"v"'), 'a length that is not the rest')
  assert.ok(!restFits(res(206, { 'content-range': rest, 'content-encoding': 'gzip' }), 100, pin, '"v"'), 'encoded')
  assert.ok(!restFits(res(200, { 'content-range': rest }), 100, pin, '"v"'), 'not a 206')
  assert.deepEqual(contentRange('bytes 0-0/10'), { first: 0, last: 0, total: 10 })
  for (const bad of ['bytes */10', 'bytes 5-4/10', 'bytes 0-10/10', 'items 0-1/2', '', null]) assert.equal(contentRange(bad), null, String(bad))
})

test('a flipped byte in what came after a resume is still refused, and the part is deleted; so is a body that runs long', async () => {
  const { model, pin } = tinyPinned()
  const cut = cutOf(model)
  const bad = model.slice()
  bad[bad.length - 100] ^= 0xff
  const srv = await serve(model, { cutAt: (n) => (n === 0 ? cut : null), body: (n) => (n === 0 ? model : bad) })
  try {
    const sh = shelf()
    await assert.rejects(downloadSiteModel(srv.fetchFn, pin, await sinkOn(sh, pin), () => {}), /stopped at/)
    await assert.rejects(downloadSiteModel(srv.fetchFn, pin, await sinkOn(sh, pin), () => {}), /^Error: what this site sent is not the model this page was built for \(its SHA-256 differs\), so nothing was kept$/)
    assert.equal(srv.asked[1].status, 206, 'it was the resumed rest that carried the flipped byte')
    assert.equal(sh.discarded, 1)
    assert.equal(sh.part.data.length, 0)
    assert.equal(noteOn(sh), null)
  } finally {
    await srv.close()
  }
  const more = new Uint8Array(model.length + 9)
  more.set(model)
  const long = await serve(model, { body: () => more })
  try {
    const sh = shelf()
    await assert.rejects(downloadSiteModel(long.fetchFn, pin, await sinkOn(sh, pin), () => {}), /larger than the model this page was built for/)
    assert.equal(sh.discarded, 1)
  } finally {
    await long.close()
  }
})

test('downloadSiteModel stopped keeps what arrived and rejects with the stop\'s reason; an HTTP error leaves the part as it was; a whole part is checked with nothing asked, or asked again whole once a byte of it changed on disk', async () => {
  const { model, pin } = tinyPinned()
  const cut = cutOf(model)
  // The server stalls after `cut` bytes (the connection left open); the stop comes then.
  const stalled = new Set<ServerResponse>()
  const server = createServer((_req, res) => {
    res.writeHead(200, { ETag: '"m-1"', 'Content-Length': String(model.length) })
    res.write(model.subarray(0, cut))
    stalled.add(res)
  })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}/`
  try {
    const sh = shelf()
    const stop = new AbortController()
    let seen = 0
    const going = downloadSiteModel((path, init) => fetch(siteUrl(path, base), init), pin, await sinkOn(sh, pin), (d) => {
      seen = d
      if (d >= cut) stop.abort(new DOMException('stopped (person)', 'AbortError'))
    }, stop.signal)
    await assert.rejects(going, /stopped \(person\)/)
    assert.equal(seen, cut)
    assert.equal(noteOn(sh)?.at, cut, 'what arrived before the stop is kept to be picked up')
    // Already stopped: nothing is asked, and the part stays as it is.
    await assert.rejects(downloadSiteModel(() => assert.fail('nothing asked'), pin, await sinkOn(sh, pin), () => {}, stop.signal), /stopped \(person\)/)
    assert.equal(noteOn(sh)?.at, cut)
  } finally {
    for (const r of stalled) r.destroy()
    server.closeAllConnections()
    server.close()
  }
  const down = await serve(model, { status: 503 })
  try {
    const sh = shelf()
    const w = await sinkOn(sh, pin)
    w.begin(0, '"m-1"')
    await w.put(model.subarray(0, cut))
    await w.hold()
    await assert.rejects(downloadSiteModel(down.fetchFn, pin, await sinkOn(sh, pin), () => {}), /this site did not send the model \(HTTP 503\): try again later/)
    assert.equal(down.asked[0].range, `bytes=${cut}-`)
    assert.equal(noteOn(sh)?.at, cut, 'the part is left as it was')
    // The rest written by hand: a part that holds the whole file is checked and passes, with no request.
    const all = await sinkOn(sh, pin)
    all.begin(cut, '"m-1"')
    await all.put(model.subarray(cut))
    await all.hold()
    const whole = await sinkOn(sh, pin)
    assert.equal(whole.at, pin.bytes)
    const counts: number[] = []
    await downloadSiteModel(() => assert.fail('nothing asked'), pin, whole, (d) => counts.push(d))
    assert.deepEqual(counts, [pin.bytes])
  } finally {
    await down.close()
  }
  // A whole part whose bytes changed on disk since its note (byte 10, far from its end) is not kept as it is: read back
  // and hashed again at the open, it starts over from the first byte, and what is kept is the pin's.
  const fine = await serve(model)
  try {
    const sh = shelf()
    const w = await sinkOn(sh, pin)
    w.begin(0, '"m-1"')
    await w.put(model)
    await w.hold()
    sh.part.data[10] ^= 1
    const again = await sinkOn(sh, pin)
    assert.deepEqual([again.at, again.validator], [0, null], 'not picked up')
    await downloadSiteModel(fine.fetchFn, pin, again, () => {})
    assert.deepEqual(fine.asked.map((a) => [a.range, a.status]), [[null, 200]], 'asked whole, once')
    assert.deepEqual(sh.part.data, model)
  } finally {
    await fine.close()
  }
})
