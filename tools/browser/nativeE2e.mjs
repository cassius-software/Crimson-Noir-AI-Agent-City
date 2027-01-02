#!/usr/bin/env node
// Copyright (c) 2026 Julian Cassius Subban
// SPDX-License-Identifier: MIT
// Auxiliary tooling of Crimson Noir OS / Agent City, open source under the MIT License (LICENSES/MIT.txt).
/**
 * Why does this file exist? It drives the Linux app, built with the native model runner and the tiny test model
 * (src-tauri features tiny-model; tools/browser/tinyGguf.mjs tiny-a.gguf as the resource models/tiny-a.gguf), in its
 * real web view (WebKitGTK) through tauri-driver and the W3C WebDriver protocol, spoken here with fetch alone, and asks
 * the model with the page's own code: before the run it bundles the page's shellRunner (src/07_Execute_Actions/
 * desktopShell.ts) and createNativeMind (src/09_Cognition/nativeMind.ts) from their sources into one script with vite
 * (an entry written to a temporary folder, never committed), and injects it into the app's page once the page's own
 * module has run, and again after the reload. Every check runs inside that page, under its real Content-Security-Policy
 * and air gap (src/02_Define_The_Rules/airgap.ts, which refuses Tauri's ipc:// fetch, so every command and every
 * channel message takes the message path the product takes). The answers are asked through
 * createNativeMind({ host: shellRunner() }); the host is watched (each event, how the shell's answer ended, each stop
 * and its answer are recorded and passed on unchanged), and each Tauri channel's end is recorded
 * (Channel.prototype.cleanupCallback, wrapped). In this web view Tauri hands a channel its end before the command's
 * reply, so an answer as it comes does not show that shellRunner waits for the end before it hands back the reply
 * (DRAIN_MS; desktopShell.test.ts holds that with fakes). One answer shows it: its channel's every message, and then
 * its end, are handed over HOLD_MS late (Channel.prototype's onmessage and cleanupCallback, wrapped), as a reply that
 * overtakes them would find them, and a shellRunner that hands back the reply without waiting loses that text.
 * It asserts:
 * - the web view has no JSPI (WebAssembly.Suspending and promising), so this is the path the product takes on Linux,
 *   and the page's CSP is in force and its air gap refuses the ipc:// fetch Tauri tries first;
 * - the web view, recorded: its WebKitGTK release (dpkg-query -W libwebkit2gtk-4.1-0, which must say), the page's
 *   origin, whether it is a secure context, and whether it offers navigator.mediaDevices, which it must from
 *   WebKitGTK 2.46 on (the release that turns media devices on for GTK); getUserMedia is not tried (under tauri-driver
 *   the view is automation-controlled, and the runner has no device);
 * - the speech pack inside the app (dist-app/speech/, built in with src-tauri/tauri.speech.conf.json), read as the
 *   page reads it on this system (its page is served from tauri://localhost, so through the shell's app_speech_read)
 *   with the page's own shellSpeechFetch, speechOffered and fetchSpeechFile, bundled from their sources: the manifest
 *   offers the page's pin (speechPack.ts SPEECH_PACK), and each file comes whole with the pin's size and SHA-256
 *   (crypto.subtle), the time each took recorded;
 * - native_model (shellRunner's model()) answers exactly { file: "tiny-a.gguf", bytes: 156992, status }, its status
 *   reaching ready (the model is loaded at the first answer, not before); the mind lists tiny-a.gguf and says the
 *   model is still to be loaded (cold), and no longer once the first answer has run;
 * - the first answer through the mind is the tiny model's 16 "a"s, reason 'length', 16 tokens, its pieces making up
 *   that text; the runner ended it by its token cap with exactly the 16 tokens asked (the tiny model never writes its
 *   end-of-text token); its events came in order, the load first (its fractions rising to 1), then the prompt read
 *   (to its end), then the text; the asker's phases went "loading the model in the app", "reading the prompt" up to
 *   100%, then none; the channel had ended when shellRunner handed back the reply; the timings are sane and the plan
 *   is the computer's; a longer answer (512 tokens) comes in several events, each under 8 KiB of JSON;
 * - an answer (64 tokens) whose channel's every message and its end reach shellRunner HOLD_MS (300 ms) or more after
 *   they came still comes whole through the mind, and its end had come when shellRunner handed back the reply;
 * - a Stop at the first piece: the mind rejects at once with AbortError and hands the asker nothing more, its stop
 *   reaches the runner (native_stop answers true) and the runner ends the long answer 'stopped' with fewer tokens than
 *   asked; a second stop answers false. A 1 ms first-piece wait runs out: the mind rejects with a 'timeout'
 *   CognitionError in a plain sentence, and the runner ends the answer 'stopped';
 * - a stop sent right behind its request stops it every time (24 times in the same task through shellRunner, 12 times
 *   through the mind aborting as soon as it asked): native_generate is async, so the stop can reach the runner first,
 *   and the runner keeps it for the answer (src-tauri/src/runner.rs);
 * - a request with the number of an answer still being made is refused with a plain sentence (asked through
 *   shellRunner: the mind picks its own numbers);
 * - a reload while 32 long answers are going (asked through shellRunner; each one asked while another is being made
 *   is told it waits) stops them (src-tauri/src/lib.rs on_page_load), proved by the new page's first request through
 *   its own mind: the model is no longer cold, the answer ("aaaaaaaa", 8 tokens) is told to wait for nothing and
 *   completes long before the old answers could have ended by themselves at the rate measured above; and the old
 *   number is free again;
 * - the console alone talks to Sloane (src/07_Execute_Actions/terminal/consoleBridge.ts, over the page's own router):
 *   where the page shows the recovery card, it says so once the app's runner has its model ready (RecoveryCard.tsx
 *   data-console-sloane, bootFailure.ts CONSOLE_TALKS_LINE) and its Open the console button, clicked through
 *   WebDriver, opens ?boot=tty (without a card the address is changed instead), which draws no city; there
 *   `operator unlock` and `ask hello`, typed into the real console with WebDriver's keys, are answered: the ask is put
 *   to Sloane, the tiny model's "a"s arrive (whole at the end: they hold no space to stream by) and the answer ends
 *   with its time; and `ask` alone says auto found the model this app carries.
 * It also records, without asserting, whether the page reaches Sloane's card in this web view at all, or shows the
 * recovery card (risk K1: no WebGPU in WebKitGTK).
 * With --packaged it drives an installed app instead (build-matrix.yml installs its .deb and passes /usr/bin/<binary>),
 * with the model the package carries, named by --file and --bytes (the pin, so CI passes the real model's), and asserts
 * only what holds for any model: the same web view and speech pack checks (every app is built with the pack
 * inside); native_model answers exactly { file, bytes, status } with that file and size, its status reaching ready;
 * and one answer of at most PACKAGED_TOKENS (16) tokens, asked through the mind, arrives as text events (after the load
 * and the prompt read) and ends with a reason, the model's own end or the cap, the mind naming the carried file; then
 * the same console steps with one short `ask hello`, stopped with `ask stop` once its first words have streamed (or
 * ended by the model first), whose answer is text, whatever words.
 *   node tools/browser/nativeE2e.mjs --app src-tauri/target/debug/crimson-noir-app [--driver tauri-driver]
 *                                    [--port 4444] [--out report.json]
 *   node tools/browser/nativeE2e.mjs --packaged --app /usr/bin/crimson-noir-app --file <model file> --bytes <size>
 *                                    [--driver tauri-driver] [--port 4444] [--out report.json]
 * It needs the repository's node_modules (vite), a display (xvfb-run in .github/workflows/native-e2e.yml), tauri-driver
 * and WebKitWebDriver. The exit code is 1 when any check fails; the report (--out) holds every check, the bundled
 * modules, the K1 observation, the web view and the speech pack's reads with their times.
 * What breaks if it is removed? The shell's commands and the page's own runner path are proved against fakes only,
 * and a channel that loses the answer's tail, a stop that does not stop, or a reload that leaves the old page's answer
 * running reaches users.
 */
import { execFileSync, spawn } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative, resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { build } from 'vite'
import { HPARAMS } from './tinyGguf.mjs'

const arg = (name) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : undefined }
const APP = arg('app')
/** An installed app and the model its package carries (--packaged --file --bytes), or the tiny-model build. */
const PACKAGED = process.argv.includes('--packaged')
const CARRIED = PACKAGED ? Object.freeze({ file: arg('file'), bytes: Number(arg('bytes')) }) : null
if (!APP || (PACKAGED && (!CARRIED.file || !Number.isSafeInteger(CARRIED.bytes) || CARRIED.bytes <= 0))) {
  console.error('usage: node tools/browser/nativeE2e.mjs --app <the app built with --features tiny-model> [--driver tauri-driver] [--port 4444] [--out report.json]\n' +
    '       node tools/browser/nativeE2e.mjs --packaged --app <the installed app> --file <the carried model> --bytes <its size> [--driver tauri-driver] [--port 4444] [--out report.json]')
  process.exit(2)
}
const DRIVER = arg('driver') ?? 'tauri-driver'
const PORT = Number(arg('port') ?? 4444)
const OUT = arg('out')

const ROOT = resolve(import.meta.dirname, '..', '..')
/** The page's own modules the run asks through. */
const SHELL = 'src/07_Execute_Actions/desktopShell.ts'
const MIND = 'src/09_Cognition/nativeMind.ts'
const SPEECH = 'src/09_Cognition/speechPack.ts'
/**
 * The web view's own package (WebKitGTK for GTK 4.1, as Ubuntu names it), and the release from which WebKitGTK turns
 * media devices on for GTK by default (MediaDevicesEnabled), so the page has navigator.mediaDevices from it on.
 */
const WEBKIT_PACKAGE = 'libwebkit2gtk-4.1-0'
const MEDIA_FROM = Object.freeze({ major: 2, minor: 46 })
/** The carried model (src-tauri/src/model_file.rs TINY_*). */
const TINY = Object.freeze({ file: 'tiny-a.gguf', bytes: 156_992 })
/** The runner's plan on a computer (src-tauri/src/runner.rs): the context is lowered to what the model was trained on. */
const PLAN = Object.freeze({ nCtx: Math.min(8192, HPARAMS.nCtxTrain), nBatch: 512, maxTokens: 2048, threadsCap: 8 })
/** The one answer asked of an installed app (--packaged), at most this many tokens. */
const PACKAGED_TOKENS = 16
/** Long answers being made when the page reloads: the first is made, the others wait their turn behind it. */
const LONG_ANSWERS = 32
/** Stops sent right behind their request: in the same task through shellRunner, and through the mind's own abort. */
const RACES = Object.freeze({ shell: 24, mind: 12 })
/** How late the held answer's channel hands over each message and its end, ms: well under DRAIN_MS (1,000). */
const HOLD_MS = 300
/**
 * WebDriver's script timeout, ms: below Node fetch's 300 s headers timeout (wd() would fail with "fetch failed"), and
 * above every in-page wait, so a script that waited in vain still returns what it saw.
 */
const SCRIPT_MS = 180_000
/** How long the installed app's carried file may take to check (a gigabyte), ms: 30 s below SCRIPT_MS. */
const PACKAGED_MODEL_MS = 150_000
/** How long the console's answer may take in the page (the tiny model's, or the carried model's first words), ms. */
const CONSOLE_MS = 150_000
/** WebDriver's Enter key, sent after a console line (W3C WebDriver's key code). */
const ENTER = '\uE007'
/** The recovery card's line where the console still talks to Sloane (src/07_Execute_Actions/bootFailure.ts CONSOLE_TALKS_LINE). */
const CONSOLE_TALKS_LINE = "This app carries Sloane's model, and you can talk with Sloane in the console, without the city: open it, type operator unlock, then ask and your question."

const report = {
  app: resolve(APP), packaged: CARRIED, checks: [], bundle: null, k1: null, env: null, webview: null, speech: null,
  rate: null, races: null,
}
let failed = 0
function check(ok, what, detail) {
  report.checks.push({ ok: !!ok, what, ...(detail === undefined ? {} : { detail }) })
  if (!ok) failed++
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${!ok && detail !== undefined ? `: ${JSON.stringify(detail).slice(0, 600)}` : ''}`)
}

// ---- The page's own code, bundled -------------------------------------------------------------------------------

/**
 * shellRunner and createNativeMind as one script (an IIFE that sets window.__nativeE2e), built by vite from an entry
 * written to a temporary folder; with them the two phase lines the checks compare (nativeMind.ts LOADING_APP,
 * inPage.ts WAITING), and the page's own way to the speech pack inside an app: shellSpeechFetch, with speechOffered,
 * fetchSpeechFile and the pin, SPEECH_PACK (speechPack.ts).
 */
async function bundle() {
  const dir = mkdtempSync(join(tmpdir(), 'native-e2e-'))
  try {
    const entry = join(dir, 'entry.ts')
    const from = (p) => JSON.stringify(resolve(ROOT, p))
    writeFileSync(entry, [
      `import { shellRunner, shellSpeechFetch } from ${from(SHELL)}`,
      `import { createNativeMind, LOADING_APP } from ${from(MIND)}`,
      `import { WAITING } from ${from('src/09_Cognition/inPage.ts')}`,
      `import { SPEECH_PACK, fetchSpeechFile, speechOffered } from ${from(SPEECH)}`,
      ';(globalThis as Record<string, unknown>).__nativeE2e = Object.freeze({',
      '  shellRunner, createNativeMind, LOADING_APP, WAITING,',
      '  shellSpeechFetch, SPEECH_PACK, speechOffered, fetchSpeechFile,',
      '})',
      '',
    ].join('\n'))
    const built = await build({
      configFile: false, root: dir, logLevel: 'silent', publicDir: false,
      build: { write: false, minify: false, target: 'es2022', lib: { entry, formats: ['iife'], name: 'nativeE2e', fileName: () => 'native-e2e.js' } },
    })
    const [chunk] = (Array.isArray(built) ? built : [built]).flatMap((b) => b.output).filter((o) => o.type === 'chunk')
    const modules = Object.keys(chunk.modules).filter((m) => m.startsWith(ROOT)).map((m) => relative(ROOT, m)).sort()
    return { code: chunk.code, modules }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

// ---- WebDriver over fetch -------------------------------------------------------------------------------------

async function wd(method, path, body) {
  const res = await fetch(`http://127.0.0.1:${PORT}${path}`, {
    method,
    headers: { 'content-type': 'application/json; charset=utf-8' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const text = await res.text()
  let json
  try { json = JSON.parse(text) } catch { json = { value: text } }
  if (!res.ok) throw new Error(`WebDriver ${method} ${path}: HTTP ${res.status}: ${JSON.stringify(json.value ?? json).slice(0, 1500)}`)
  return json.value
}

/**
 * What every script in the page starts with: the page's own code once injected (`own`), and `watched()`, its
 * shellRunner with each answer's events, how the shell's answer ended (and whether its channel had ended by then), and
 * each stop and its answer recorded, every call passed on unchanged.
 */
const PRELUDE = String.raw`
const core = window.__TAURI__ && window.__TAURI__.core
const own = window.__nativeE2e || null
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const randomId = () => crypto.getRandomValues(new Uint32Array(1))[0]
const messages = [{ role: 'system', content: 'You are Sloane.' }, { role: 'user', content: 'Say hi.' }]
const said = (e) => (e instanceof Error ? { name: e.name, code: e.code === undefined ? null : e.code, message: e.message } : e)
const watched = () => {
  const host = own.shellRunner()
  const ends = window.__nativeE2eEnds
  const asked = []
  const stops = []
  return {
    asked,
    stops,
    host: Object.freeze({
      model: () => host.model(),
      generate: (req, onEvent) => {
        const a = { req, events: [], t0: Date.now(), endsBefore: ends.length }
        asked.push(a)
        a.settled = host.generate(req, (e) => { a.events.push(e); onEvent(e) }).then(
          (done) => { a.done = done; return done },
          (error) => { a.error = error; throw error },
        ).finally(() => { a.ms = Date.now() - a.t0; a.drained = ends.length > a.endsBefore })
        return a.settled
      },
      stop: (id) => {
        const s = { id }
        s.answered = host.stop(id).then((v) => { s.answer = v; return v })
        stops.push(s)
        return s.answered
      },
    }),
  }
}
const settledAll = (w) => Promise.all([...w.asked.map((a) => a.settled.catch(() => null)), ...w.stops.map((s) => s.answered.catch(() => null))])
const plain = (w) => ({
  asked: w.asked.map((a) => ({
    req: { id: a.req.id, maxTokens: a.req.maxTokens, think: a.req.think, roles: a.req.messages.map((m) => m.role) },
    events: a.events, done: a.done || null, error: a.error === undefined ? null : said(a.error), ms: a.ms, drained: a.drained,
  })),
  stops: w.stops.map((s) => ({ id: s.id, answer: s.answer })),
})
const ask = async (mind, { signal, onPiece } = {}) => {
  const phases = []
  const pieces = []
  let answer = null
  let error = null
  try {
    answer = await mind.answer({ tethers: [], prompt: 'Say hi.', signal: signal || new AbortController().signal, talk: true, onPhase: (p) => phases.push(p) },
      (p) => { pieces.push(p); if (onPiece) onPiece(p) })
  } catch (e) { error = said(e) }
  return { answer, error, phases, pieces }
}
`

let sid = null
/** Runs `body` (an async function's body, `args` in scope) in the page and returns what it returns. */
async function page(body, ...args) {
  const script = `${PRELUDE}
const __done = arguments[arguments.length - 1]
const __args = Array.prototype.slice.call(arguments, 0, -1)
;(async (args) => {
${body}
})(__args).then((v) => __done({ ok: true, v }), (e) => __done({ ok: false, e: e instanceof Error ? e.message : JSON.stringify(e) }))`
  const r = await wd('POST', `/session/${sid}/execute/async`, { script, args })
  if (!r || r.ok !== true) throw new Error(`in the page: ${r?.e ?? JSON.stringify(r)}`)
  return r.v
}

/** The first element `value` finds (W3C WebDriver's element reference), or null. */
async function element(using, value) {
  try {
    const e = await wd('POST', `/session/${sid}/element`, { using, value })
    return e ? Object.values(e)[0] : null
  } catch { return null }
}

/** Types `text` into the console's prompt as a person would, through WebDriver's own keys (ENTER submits it). */
async function typeLine(text) {
  const id = await element('css selector', 'textarea[aria-label="Ring-0 command line"]')
  if (!id) throw new Error('the console has no prompt to type into')
  await wd('POST', `/session/${sid}/element/${id}/value`, { text })
}

/** Asks the page `body` until it returns something truthy (a page being replaced answers with an error), or `ms` ran out. */
async function pageUntil(body, ms) {
  const end = Date.now() + ms
  let last = null
  for (;;) {
    try { last = await page(body); if (last && last.ok) return last } catch (e) { last = { error: e instanceof Error ? e.message : String(e) } }
    if (Date.now() > end) return last
    await sleep(500)
  }
}

// ---- What the page is asked -------------------------------------------------------------------------------------

/**
 * The page's own module has run (main.tsx sets window.__bootDone after it installed the air gap and mounted the
 * page): the app starts loading before the session is open, so the first script can come before it.
 */
const BOOTED = String.raw`
const deadline = Date.now() + 120000
while (window.__bootDone !== true && Date.now() < deadline) await sleep(50)
`

/**
 * After the bundle: each channel's end recorded (window.__nativeE2eEnds), and a channel made while
 * window.__nativeE2eHold is set holds back every message and then its end that many ms, in order, each recorded with
 * how late it came (window.__nativeE2eHeld). Tauri's Channel calls this.cleanupCallback() at the end, so the end
 * shellRunner sets on its channel is kept by a setter here and handed out by the getter, held when the channel is.
 * Then what the page now holds.
 */
const INSTRUMENT = String.raw`
const C = window.__TAURI__.core.Channel
if (!Array.isArray(window.__nativeE2eEnds)) {
  const proto = C.prototype
  const ends = []
  const held = []
  const base = proto.cleanupCallback
  const recorded = function () { ends.push(Date.now()); return base.call(this) }
  const holds = new WeakMap()
  const theirs = new WeakMap()
  const late = (channel, kind, f) => {
    const at = performance.now()
    setTimeout(() => { held.push({ kind, lateMs: performance.now() - at }); f() }, holds.get(channel))
  }
  const message = Object.getOwnPropertyDescriptor(proto, 'onmessage')
  Object.defineProperty(proto, 'onmessage', {
    configurable: true,
    get() { return message.get.call(this) },
    set(handler) {
      const ms = window.__nativeE2eHold || 0
      const channel = this
      if (ms > 0) holds.set(channel, ms)
      message.set.call(channel, ms > 0 ? (m) => late(channel, 'message', () => handler.call(channel, m)) : handler)
    },
  })
  Object.defineProperty(proto, 'cleanupCallback', {
    configurable: true,
    get() {
      const f = theirs.get(this)
      if (!f) return recorded
      const channel = this
      return holds.has(channel) ? () => late(channel, 'end', () => f.call(channel)) : f
    },
    set(f) { theirs.set(this, f) },
  })
  window.__nativeE2eEnds = ends
  window.__nativeE2eHeld = held
}
const own = window.__nativeE2e
const accessor = (name) => typeof (Object.getOwnPropertyDescriptor(C.prototype, name) || {}).set === 'function'
return {
  bundled: typeof own === 'object' && own !== null
    && ['shellRunner', 'createNativeMind', 'shellSpeechFetch', 'speechOffered', 'fetchSpeechFile']
      .every((f) => typeof own[f] === 'function'),
  host: !!own && own.shellRunner() !== null,
  ends: Array.isArray(window.__nativeE2eEnds) && C.prototype.cleanupCallback.toString().includes('ends.push'),
  holds: Array.isArray(window.__nativeE2eHeld) && accessor('onmessage') && accessor('cleanupCallback'),
  booted: window.__bootDone === true,
}`

const ENV = String.raw`${BOOTED}
const W = WebAssembly
let refusal = null
try { await fetch('ipc://localhost/native_model', { method: 'POST' }); refusal = 'answered' } catch (e) { refusal = String((e && e.message) || e) }
const d = Object.getOwnPropertyDescriptor(window, 'fetch')
return {
  jspi: typeof W.Suspending === 'function' && typeof W.promising === 'function',
  memory64: (() => { try { new W.Memory({ initial: 1, maximum: 2, address: 'i64' }); return true } catch { return false } })(),
  webgpu: typeof navigator.gpu === 'object' && navigator.gpu !== null,
  csp: (document.querySelector('meta[http-equiv="Content-Security-Policy"]') || { content: null }).content,
  fetchFixed: !!d && d.writable === false && d.configurable === false,
  bootDone: window.__bootDone === true,
  refusal,
  shell: !!core && typeof core.invoke === 'function' && typeof core.Channel === 'function',
  origin: location.origin,
  secure: self.isSecureContext === true,
  mediaDevices: typeof navigator.mediaDevices,
  isolated: self.crossOriginIsolated === true,
  agent: navigator.userAgent,
}`

/** Sloane's card or chip, or the recovery card, whichever the page shows within 30 s (risk K1; recorded only). */
const K1 = String.raw`
const deadline = Date.now() + 30000
for (;;) {
  const sloane = document.querySelector('[data-concierge]')
  const recovery = document.querySelector('[role="alertdialog"][data-failure]')
  if (sloane || recovery || Date.now() > deadline) {
    return {
      sloane: sloane ? sloane.getAttribute('data-concierge') : null,
      recovery: recovery ? recovery.getAttribute('data-failure') : null,
      heading: recovery ? ((recovery.querySelector('h1, h2, h3') || {}).textContent || '').trim() : null,
      webgpu: typeof navigator.gpu === 'object' && navigator.gpu !== null,
      waitedMs: 30000 - Math.max(0, deadline - Date.now()),
    }
  }
  await sleep(250)
}`

/**
 * The recovery card, if the page shows one, and its line that the console still talks to Sloane (RecoveryCard.tsx
 * data-console-sloane), waited for up to `args[0]` ms while the card asks the app's runner; Sloane's card instead
 * (a web view with WebGPU) ends the wait at once.
 */
const CARD_LINE = String.raw`
const deadline = Date.now() + args[0]
for (;;) {
  const card = document.querySelector('[role="alertdialog"][data-failure]')
  const line = card && card.querySelector('[data-console-sloane]')
  if ((card && line) || (!card && document.querySelector('[data-concierge]')) || Date.now() > deadline) {
    return {
      card: card ? card.getAttribute('data-failure') : null,
      line: line ? line.textContent.trim() : null,
      open: !!card && Array.from(card.querySelectorAll('button')).some((b) => b.textContent.trim() === 'Open the console'),
      waitedMs: args[0] - Math.max(0, deadline - Date.now()),
    }
  }
  await sleep(250)
}`

/** The console alone (?boot=tty) is up: its module ran, its full-screen terminal is there, and no city was drawn. */
const CONSOLE_UP = String.raw`
const up = location.search.includes('boot=tty') && window.__bootDone === true && !!document.querySelector('[aria-label$="Ring-0 terminal"][data-full]')
return { ok: up, search: location.search, canvases: document.querySelectorAll('canvas').length, focused: (document.activeElement || {}).getAttribute ? document.activeElement.getAttribute('aria-label') : null }`

/** From now on, what streams into the console's live answer block ([data-streaming]: its text, Terminal.tsx) is recorded. */
const CONSOLE_WATCH = String.raw`
const seen = window.__consoleSeen = { blocks: 0, text: 0, first: null }
const look = () => {
  const s = document.querySelector('[data-streaming]')
  if (!s) return
  seen.blocks++
  const t = ((s.querySelector('.r0-out') || {}).textContent || '')
  if (t.length > seen.text) { seen.text = t.length; if (seen.first === null) seen.first = t.slice(0, 120) }
}
new MutationObserver(look).observe(document.body, { subtree: true, childList: true, characterData: true })
return true`

/**
 * The console's lines after the last command that ends with `args[0]`, once one of them ends that command's answer
 * (its time, the operator's stop, no reply, or an ask line that is neither the first nor one of the stop's own replies,
 * which may follow an answer that ended first), or after `args[1]` ms; with what streamed meanwhile (CONSOLE_WATCH).
 * `args[2]`: return as soon as some text has streamed.
 */
const CONSOLE_LINES = String.raw`
const [command, ms, early] = args
const deadline = Date.now() + ms
const done = /^-- answered in \d+\.\d s|^ask: stopped by the operator$|^-- no reply --|^ask: (?!asking Sloane|stopping the answer|no answer is being generated)|^operator: |^Ring-0 operator tier unlocked\.$/
for (;;) {
  const rows = Array.from(document.querySelectorAll('[role="log"][aria-label="Ring-0 output"] .r0-line')).map((e) => ({ kind: (e.className.match(/r0-(\w+)/g) || []).pop(), text: e.textContent }))
  let at = -1
  rows.forEach((r, i) => { if (r.kind === 'r0-cmd' && r.text.trimEnd().endsWith(command)) at = i })
  const after = at < 0 ? [] : rows.slice(at + 1).filter((r) => r.kind !== 'r0-cmd').map((r) => r.text)
  const seen = window.__consoleSeen || null
  const finished = after.some((t) => done.test(t))
  if (finished || (early && seen && seen.text > 0) || Date.now() > deadline) return { found: at >= 0, finished, lines: after, seen, waitedMs: ms - Math.max(0, deadline - Date.now()) }
  await sleep(100)
}`

/** The console's lines after its last bare `ask`, once they reach the server row (the status the city's console prints), or after `args[0]` ms. */
const CONSOLE_STATUS = String.raw`
const deadline = Date.now() + args[0]
for (;;) {
  const rows = Array.from(document.querySelectorAll('[role="log"][aria-label="Ring-0 output"] .r0-line')).map((e) => ({ cmd: e.classList.contains('r0-cmd'), text: e.textContent }))
  let at = -1
  rows.forEach((r, i) => { if (r.cmd && /(?:^|[#$>] ?)ask$/.test(r.text.trimEnd())) at = i })
  const after = at < 0 ? [] : rows.slice(at + 1).map((r) => r.text)
  if (after.some((t) => /^server\s/.test(t)) || Date.now() > deadline) return after
  await sleep(100)
}`

/** What the app carries, through the page's own shellRunner, until the file's check is over (60 s, or `args[0]` ms). */
const MODEL = String.raw`
const host = own.shellRunner()
const deadline = Date.now() + (args[0] || 60000)
const seen = []
for (;;) {
  const m = await host.model()
  const state = m && m.status ? m.status.state : null
  if (seen[seen.length - 1] !== state) seen.push(state)
  if (state === 'ready' || state === 'loaded' || state === 'failed' || Date.now() > deadline) return { m, seen }
  await sleep(50)
}`

/**
 * One answer through a new mind over the watched shellRunner: its look first, then the answer, its channel held back
 * `holdMs` when that is given.
 */
const ANSWER = String.raw`
const [maxTokens, holdMs = 0] = args
const w = watched()
const mind = own.createNativeMind({ host: w.host, maxTokens: () => maxTokens })
let installed
try { installed = await mind.installed() } catch (e) { installed = said(e) }
const coldBefore = mind.cold()
const heldFrom = window.__nativeE2eHeld.length
window.__nativeE2eHold = holdMs
let r
try { r = await ask(mind) } finally { window.__nativeE2eHold = 0 }
await settledAll(w)
const held = window.__nativeE2eHeld.slice(heldFrom)
return { installed, coldBefore, coldAfter: mind.cold(), settings: mind.settings(), ...r, ...plain(w), held, after: await w.host.model(), LOADING_APP: own.LOADING_APP }`

/** A Stop pressed at the first piece of a long answer, then the same number stopped once more. */
const STOP = String.raw`
const w = watched()
const mind = own.createNativeMind({ host: w.host, maxTokens: () => 100000 })
await mind.installed()
const ac = new AbortController()
const r = await ask(mind, { signal: ac.signal, onPiece: () => ac.abort() })
await settledAll(w)
const seen = plain(w)
const again = w.asked.length === 1 ? await own.shellRunner().stop(w.asked[0].req.id) : null
return { ...r, ...seen, again }`

/** The first piece waited for 1 ms (and every later gap): the wait runs out before the runner can answer. */
const TIMEOUT = String.raw`
const w = watched()
const mind = own.createNativeMind({ host: w.host, maxTokens: () => ${PLAN.maxTokens}, timeouts: { firstMs: 1, stallMs: 1 } })
await mind.installed()
const r = await ask(mind)
await settledAll(w)
return { ...r, ...plain(w) }`

/** A request and its stop in the same task, through shellRunner, again and again. */
const RACE_SHELL = String.raw`
const [n] = args
const host = own.shellRunner()
const runs = []
for (let i = 0; i < n; i++) {
  const id = randomId()
  let texts = 0
  const settled = host.generate({ id, messages, maxTokens: ${PLAN.maxTokens}, think: false }, (e) => { if (e && e.kind === 'text') texts++ })
  const stopped = host.stop(id)
  const [end, answer] = await Promise.all([settled.then((d) => d, (e) => ({ error: said(e) })), stopped])
  runs.push({ reason: end.reason || null, tokens: end.tokens === undefined ? null : end.tokens, error: end.error || null, answer, texts })
}
return runs`

/** The mind asked, and its asker's signal aborted at once, again and again. */
const RACE_MIND = String.raw`
const [n] = args
const w = watched()
const mind = own.createNativeMind({ host: w.host, maxTokens: () => ${PLAN.maxTokens} })
await mind.installed()
const runs = []
for (let i = 0; i < n; i++) {
  const ac = new AbortController()
  const asked = mind.answer({ tethers: [], prompt: 'Say hi.', signal: ac.signal, talk: true }, () => {})
  ac.abort()
  let name = null
  try { await asked } catch (e) { name = e && e.name }
  await settledAll(w)
  const g = w.asked[i]
  const s = w.stops[i]
  runs.push({ name, reason: g && g.done ? g.done.reason : null, tokens: g && g.done ? g.done.tokens : null, error: g && g.error ? said(g.error) : null, answer: s ? s.answer : null, sameId: !!g && !!s && g.req.id === s.id })
}
return { runs, asked: w.asked.length, stops: w.stops.length }`

/** A second request with the number of an answer still being made, through shellRunner (the mind picks its own). */
const DUPLICATE = String.raw`
const host = own.shellRunner()
const id = randomId()
let dup = null
const r = await host.generate({ id, messages, maxTokens: 100000, think: false }, (m) => {
  if (m.kind === 'text' && dup === null) {
    const events = []
    dup = host.generate({ id, messages, maxTokens: 8, think: false }, (e) => events.push(e)).then((done) => ({ done }), (error) => ({ error: said(error) }))
      .then(async (d) => ({ ...d, events, stopped: await host.stop(id) }))
  }
}).then((done) => ({ done }), (error) => ({ error: said(error) }))
return { r, dup: await dup }`

/**
 * Long answers set going through shellRunner, the page left while they are being made: the first is being made (its
 * first text came), the others wait behind it (each told so), and the same numbers asked again are refused, so each
 * is still live at that moment. native_generate is async, so a request can reach the runner after the first answer's
 * text has come: the numbers are asked again only once every request has heard from the runner (the first its text,
 * each other that it waits) or been answered, or a request still on its way would find its number taken by the probe.
 */
const BEFORE_RELOAD = String.raw`
const [count] = args
window.__nativeE2eOld = true
const host = own.shellRunner()
const ids = Array.from({ length: count }, randomId)
const heard = ids.map(() => [])
const over = ids.map(() => false)
const first = new Promise((resolve) => {
  let seen = false
  ids.forEach((id, i) => host.generate({ id, messages, maxTokens: 100000, think: false }, (m) => {
    heard[i].push(m.kind)
    if (i === 0 && m.kind === 'text' && !seen) { seen = true; resolve({ at: Date.now(), text: m.text.length }) }
  }).catch(() => undefined).finally(() => { over[i] = true }))
})
const started = await first
const deadline = Date.now() + 10000
while (!heard.every((k, i) => k.length > 0 || over[i]) && Date.now() < deadline) await sleep(5)
const takenMs = Date.now() - started.at
const probes = await Promise.all([ids[0], ids[ids.length - 1]].map((id) => host.generate({ id, messages, maxTokens: 8, think: false }, () => {}).then(() => null, (e) => said(e))))
return { ids, started, takenMs, heard: heard.map((k) => k.join(',')), probes, liveAt: Date.now() }`

/** The new page's first request (a fresh number) through its own mind, then the old first number asked again. */
const AFTER_RELOAD = String.raw`
const [oldId] = args
const at = Date.now()
const old = window.__nativeE2eOld === true
const booted = window.__bootDone === true
const w = watched()
const mind = own.createNativeMind({ host: w.host, maxTokens: () => 8 })
let installed
try { installed = await mind.installed() } catch (e) { installed = said(e) }
const cold = mind.cold()
const r = await ask(mind)
const doneAt = Date.now()
await settledAll(w)
const seen = plain(w)
const again = await own.shellRunner().generate({ id: oldId, messages, maxTokens: 8, think: false }, () => {}).then((done) => ({ done }), (error) => ({ error: said(error) }))
return { at, doneAt, old, booted, installed, cold, ...r, ...seen, again, WAITING: own.WAITING }`

/**
 * The speech pack inside the app, as the page finds it: the page's own shellSpeechFetch (null outside a shell), and
 * the manifest read through it (app_speech_read) held to the page's pin by speechOffered, with the time it took.
 */
const SPEECH_OFFER = String.raw`
const read = own.shellSpeechFetch()
const pin = own.SPEECH_PACK
if (read === null) return { lent: false, pin }
const t0 = performance.now()
let offered = null
let error = null
try { offered = await own.speechOffered(read) } catch (e) { error = said(e) }
return { lent: true, pin, offered, error, ms: Math.round(performance.now() - t0) }`

/**
 * One file of the pack read whole through the shell by the page's own fetchSpeechFile (each piece app_speech_read
 * lends, by offset), then hashed with crypto.subtle: its size, SHA-256, pieces and the time each part took.
 */
const SPEECH_FILE = String.raw`
const [name] = args
const f = own.SPEECH_PACK.files.find((x) => x.file === name)
const read = own.shellSpeechFetch()
const t0 = performance.now()
let pieces = 0
try {
  const bytes = await own.fetchSpeechFile(read, f, () => { pieces++ })
  const readMs = Math.round(performance.now() - t0)
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  const sha256 = Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('')
  const hashMs = Math.round(performance.now() - t0) - readMs
  return { file: name, bytes: bytes.byteLength, sha256, pieces, readMs, hashMs }
} catch (e) { return { file: name, error: said(e), pieces, readMs: Math.round(performance.now() - t0) } }`

// ---- The checks on what came back -------------------------------------------------------------------------------

const kinds = (events) => events.map((e) => e && e.kind)
const textOf = (events) => events.filter((e) => e && e.kind === 'text').map((e) => e.text).join('')
const sentence = (s) => typeof s === 'string' && /^[a-z]/.test(s) && !/[{}]|Err\(|Some\(/.test(s) && !s.endsWith('.')
const readPct = (p) => Number(/^reading the prompt (\d+)%$/.exec(typeof p === 'string' ? p : '')?.[1] ?? NaN)

/**
 * The WebKitGTK the web view runs, as dpkg says it is installed (dpkg-query -W libwebkit2gtk-4.1-0): the package's
 * version and its upstream release, or null where dpkg cannot say.
 */
function webkitgtk() {
  let out
  try {
    out = execFileSync('dpkg-query', ['-W', '-f=${Version}\\n', WEBKIT_PACKAGE],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
  } catch { return null }
  const installed = out.split('\n')[0].trim()
  const m = /^(?:\d+:)?(\d+)\.(\d+)\.(\d+)/.exec(installed)
  if (!m) return { package: installed, version: null }
  return { package: installed, version: `${m[1]}.${m[2]}.${m[3]}`, major: Number(m[1]), minor: Number(m[2]) }
}

/**
 * The web view, recorded: its WebKitGTK, the page's origin, whether it is a secure context and offers
 * navigator.mediaDevices; from WebKitGTK 2.46 on, which turns media devices on for GTK, it must offer them.
 * getUserMedia itself is not tried: under tauri-driver the view is automation-controlled, and the runner has no device.
 */
function webView(what, env) {
  const gtk = webkitgtk()
  report.webview = { webkitgtk: gtk, origin: env.origin, secure: env.secure, mediaDevices: env.mediaDevices }
  console.log(`${what}: WebKitGTK ${gtk?.package ?? 'unknown'}; origin ${env.origin}; secure context ${env.secure}; `
    + `navigator.mediaDevices ${env.mediaDevices}`)
  check(gtk !== null && gtk.version !== null,
    `${what}: the web view's WebKitGTK release is known (dpkg-query -W ${WEBKIT_PACKAGE})`, gtk)
  if (gtk === null || gtk.version === null) return
  const floor = `${MEDIA_FROM.major}.${MEDIA_FROM.minor}`
  if (gtk.major > MEDIA_FROM.major || (gtk.major === MEDIA_FROM.major && gtk.minor >= MEDIA_FROM.minor)) {
    check(env.mediaDevices === 'object',
      `${what}: WebKitGTK ${gtk.version} (${floor} or later) offers the page navigator.mediaDevices`, report.webview)
  } else {
    console.log(`${what}: WebKitGTK ${gtk.version} is older than ${floor}: navigator.mediaDevices is recorded only`)
  }
}

/**
 * The speech pack inside the app, read as the page reads it there (the shell's app_speech_read, through the page's own
 * shellSpeechFetch): the manifest offers the page's pin, and each file comes whole with the pin's size and SHA-256.
 * The times are recorded, not asserted. A failure here is a failed check, and the run goes on.
 */
async function speechThroughShell(what) {
  try {
    const offer = await page(SPEECH_OFFER)
    const pin = offer.pin
    check(offer.lent, `${what}: the page's own shellSpeechFetch (${SHELL}) finds the shell`, offer)
    if (!offer.lent) return
    check(offer.offered === true && offer.error === null,
      `${what}: the speech pack's manifest, read through the shell (app_speech_read), offers the page's pin, ${pin.id}`,
      offer)
    const files = []
    for (const f of pin.files) {
      const r = await page(SPEECH_FILE, f.file)
      files.push(r)
      check(!r.error && r.bytes === f.bytes && r.sha256 === f.sha256,
        `${what}: ${f.file} comes whole through the shell, ${f.bytes} bytes with the pin's SHA-256`,
        { ...r, want: { bytes: f.bytes, sha256: f.sha256 } })
    }
    const total = files.reduce((n, r) => n + (r.bytes ?? 0), 0)
    const ms = files.reduce((n, r) => n + r.readMs, offer.ms)
    report.speech = { id: pin.id, manifestMs: offer.ms, files, bytes: total, readMs: ms }
    const each = files.map((r) => `${r.file} ${r.readMs} ms in ${r.pieces} pieces, hashed in ${r.hashMs} ms`)
    console.log(`${what}: the speech pack through the shell: ${total} bytes in ${ms} ms (${each.join('; ')})`)
  } catch (e) {
    check(false, `${what}: the speech pack is read through the shell`, e instanceof Error ? e.message : String(e))
  }
}

/** The bundle, the end recorder and the hold are in the page. */
async function inject(when) {
  await page(`${BOOTED}\nreturn window.__bootDone === true`)
  const r = await wd('POST', `/session/${sid}/execute/sync`, { script: `${report.bundle.code}\n${INSTRUMENT}`, args: [] })
  check(r && r.bundled && r.host && r.ends && r.holds && r.booted,
    `${when}: the page's own shellRunner and createNativeMind (bundled from ${SHELL} and ${MIND}) are in the page, after its module ran; each channel's end is recorded and a channel can be held back`, r)
}

/**
 * The checks on one answer asked through the mind (`r`, from ANSWER): the mind's answer, the request it sent, and the
 * shell's own answer as shellRunner handed it back; with `holdMs`, that its channel was held back that long.
 */
function answered(name, r, asked, { first = false, holdMs = 0 } = {}) {
  check(r.error === null && r.answer, `${name}: the mind answers`, r.error)
  check(r.asked.length === 1, `${name}: the mind asked shellRunner's generate once`, r.asked.length)
  const g = r.asked[0]
  if (!r.answer || !g) return null
  const a = r.answer
  check(a.text === 'a'.repeat(asked) && a.reason === 'length' && a.tokens === asked,
    `${name}: the mind's answer is the tiny model's ${asked} "a"s, reason 'length', ${asked} tokens`, { text: a.text.slice(0, 80), length: a.text.length, reason: a.reason, tokens: a.tokens })
  check(r.pieces.length > 0 && r.pieces.every((p) => p.kind === 'text') && r.pieces.map((p) => p.text).join('') === a.text, `${name}: the pieces the asker was handed make up that text`, r.pieces.length)
  check(g.req.maxTokens === asked && g.req.think === false && g.req.roles.join(',') === 'system,user',
    `${name}: the mind's request: ${asked} tokens, no thinking, a system and a user message`, g.req)
  const d = g.done
  check(d && !g.error, `${name}: shellRunner's generate answers how it ended`, g.error)
  if (!d) return null
  if (holdMs > 0) {
    const late = Array.isArray(r.held) ? r.held : []
    check(late.length === g.events.length + 1 && late.slice(0, -1).every((h) => h.kind === 'message') && late.at(-1).kind === 'end' && late.every((h) => h.lateMs >= holdMs - 1),
      `${name}: each of its ${g.events.length} messages, and then its end, reached shellRunner ${holdMs} ms or more after it came`, late.slice(-3))
    check(g.drained, `${name}: the held end had come when shellRunner handed back the reply (shellRunner waits for the channel's end)`)
  } else {
    check(g.drained, `${name}: the channel had ended (its cleanupCallback) when shellRunner handed back the reply (in this web view Tauri sends the end first)`)
  }
  check(d.id === g.req.id, `${name}: the ending carries the request's number`, { id: g.req.id, got: d.id })
  check(d.reason === 'maxTokens' && d.tokens === asked,
    `${name}: the runner ended it by its token cap with exactly the ${asked} tokens asked (the tiny model never writes its end-of-text token)`, { reason: d.reason, tokens: d.tokens })
  const seq = kinds(g.events).join(',') + ','
  const order = first ? /^(loading,)+(read,)+(text,)+$/ : /^(read,)+(text,)+$/
  check(order.test(seq), `${name}: the events come in order (${first ? 'the load, then ' : ''}the prompt read, then the text)`, seq.slice(0, 300))
  if (first) {
    const loads = g.events.filter((e) => e.kind === 'loading')
    check(loads.length > 0 && loads.every((e, i) => e.fraction >= 0 && e.fraction <= 1 && (i === 0 || e.fraction >= loads[i - 1].fraction)) && loads.at(-1).fraction === 1,
      `${name}: the load is told, its fractions rising to 1`, loads.map((e) => e.fraction))
  }
  const reads = g.events.filter((e) => e.kind === 'read')
  check(reads.every((e, i) => i === 0 || e.done >= reads[i - 1].done) && reads.length > 0 && reads.at(-1).done === reads.at(-1).total && reads.at(-1).total === d.promptTokens,
    `${name}: the prompt is read to its end, ${d.promptTokens} tokens`, reads.slice(-3))
  check(g.events.every((e) => JSON.stringify(e).length < 8192), `${name}: every event is under 8 KiB of JSON, the size Tauri hands straight to the page`)
  const text = textOf(g.events)
  check(text === 'a'.repeat(d.tokens), `${name}: the events' text is the tiny model's, one "a" a token, nothing lost or repeated`, { tokens: d.tokens, text: text.slice(0, 80), length: text.length })
  check(d.promptTokens > 0 && d.reused >= 0 && d.reused <= d.promptTokens, `${name}: the prompt's tokens and the reused share are sane`, { promptTokens: d.promptTokens, reused: d.reused })
  check(Number.isInteger(d.prefillMs) && Number.isInteger(d.genMs) && d.prefillMs >= 0 && d.genMs >= 0 && d.prefillMs + d.genMs <= g.ms + 1000,
    `${name}: the timings are whole milliseconds within the answer's own time`, { prefillMs: d.prefillMs, genMs: d.genMs, wallMs: g.ms })
  check(d.threads >= 1 && d.threads <= PLAN.threadsCap && d.nCtx === PLAN.nCtx && d.nBatch === PLAN.nBatch && d.gpu === false,
    `${name}: the plan is the computer's (threads 1-8, context ${PLAN.nCtx}, batch ${PLAN.nBatch}, no GPU)`, { threads: d.threads, nCtx: d.nCtx, nBatch: d.nBatch, gpu: d.gpu })
  const reading = r.phases.slice(first ? 1 : 0, -1)
  check((!first || r.phases[0] === r.LOADING_APP) && reading.length > 0 && reading.every((p, i) => readPct(p) >= 0 && (i === 0 || readPct(p) >= readPct(reading[i - 1]))) && readPct(reading.at(-1)) === 100 && r.phases.at(-1) === null,
    `${name}: the asker's phases come in order (${first ? `"${r.LOADING_APP}", then ` : ''}"reading the prompt" up to 100%, then none)`, r.phases)
  check(r.settings.server === 'this app' && r.settings.model === TINY.file && new RegExp(`^the app itself, on the processor, [1-8] threads?, ${PLAN.nCtx} tokens of context; last answer: ${d.promptTokens} prompt tokens .*, ${asked} written in `).test(r.settings.runtime ?? ''),
    `${name}: the mind names the carried file and the runner's measured cost, on the processor`, r.settings)
  return d
}

/**
 * The console alone talks to Sloane: the recovery card (where the page shows one) says so once the app's runner has
 * its model ready, and its Open the console button opens ?boot=tty (without a card, the address is changed instead);
 * there `operator unlock`, then `ask hello`, typed into the real console with WebDriver's keys. `answer(r)` checks the
 * answer's lines; `stopEarly` sends `ask stop` once some text has streamed (an installed app's model writes for a
 * while). Returns what the console printed.
 */
async function consoleAlone(what, { stopEarly = false } = {}) {
  const card = await page(CARD_LINE, 60_000)
  report.console = { card }
  if (card.card !== null) {
    check(card.line === CONSOLE_TALKS_LINE, `${what}: the recovery card says the console still talks to Sloane, once the app's runner has its model ready`, card)
    check(card.open, `${what}: the card offers Open the console`, card)
    const button = await element('xpath', "//button[normalize-space(.)='Open the console']")
    check(button !== null, `${what}: WebDriver finds the card's Open the console button`)
    if (button) await wd('POST', `/session/${sid}/element/${button}/click`, {})
  } else {
    console.log(`${what}: no recovery card here (${JSON.stringify(card)}): the console is opened by its address`)
    await page("const u = new URL(location.href); u.searchParams.set('boot', 'tty'); location.assign(u.toString()); return true")
  }
  const up = await pageUntil(CONSOLE_UP, 60_000)
  check(up && up.ok && up.canvases === 0, `${what}: the console alone opens (?boot=tty, its full-screen terminal, its module ran) and draws no city`, up)
  if (!up || !up.ok) return null
  await typeLine(`operator unlock${ENTER}`)
  const unlocked = await page(CONSOLE_LINES, 'operator unlock', 20_000, false)
  check(unlocked.lines[0] === 'Ring-0 operator tier unlocked.' && unlocked.lines.some((l) => /ask <words> of Sloane/.test(l)), `${what}: operator unlock, typed into the console, grants the ask of Sloane`, unlocked.lines)
  await page(CONSOLE_WATCH)
  const t0 = Date.now()
  await typeLine(`ask hello${ENTER}`)
  let r = await page(CONSOLE_LINES, 'ask hello', CONSOLE_MS, stopEarly)
  if (stopEarly && !r.finished && r.seen && r.seen.text > 0) {
    await typeLine(`ask stop${ENTER}`)
    r = await page(CONSOLE_LINES, 'ask hello', 60_000, false)
  }
  const ms = Date.now() - t0
  report.console = { card, unlocked: unlocked.lines, ask: r, ms }
  console.log(`${what}: the console's ask took ${ms} ms; streamed ${r.seen ? r.seen.text : 0} characters; ${JSON.stringify(r.lines).slice(0, 400)}`)
  check(r.found && r.lines[0] === 'ask: asking Sloane', `${what}: ask hello, typed into the console, is put to Sloane`, r.lines.slice(0, 2))
  check(r.finished, `${what}: the answer ends in the console`, r.lines.slice(-2))
  return r
}

// ---- The run ----------------------------------------------------------------------------------------------------

/**
 * An installed app (--packaged): the web view checks, the model its package carries, and one short answer through the
 * mind. Nothing here depends on the model's words: any model ends its answer by itself or at the cap.
 */
async function packaged() {
  report.env = await page(ENV)
  const env = report.env
  console.log(`web view: ${env.agent}; origin ${env.origin}; webgpu ${env.webgpu}; memory64 ${env.memory64}`)
  check(env.bootDone, 'the installed app\'s page ran its module (window.__bootDone, main.tsx)', env)
  webView('the installed app\'s web view', env)
  check(env.shell, 'the page has Tauri\'s core.invoke and core.Channel (withGlobalTauri)')
  check(env.jspi === false, 'WebKitGTK reports no JSPI: the app takes the native runner, not the model in the page', env)
  check(env.fetchFixed && /is not on this machine/.test(env.refusal ?? ''), 'the air gap holds: fetch is fixed and refuses Tauri\'s ipc:// address, so commands take the message path', env.refusal)

  report.k1 = await page(K1)
  console.log(`K1 (recorded, not asserted): ${JSON.stringify(report.k1)}`)

  await inject('the installed app\'s page')
  await speechThroughShell('the installed app')

  const model = await page(MODEL, PACKAGED_MODEL_MS)
  const m = model.m
  check(m && m.file === CARRIED.file && m.bytes === CARRIED.bytes && Object.keys(m).sort().join(' ') === 'bytes file status',
    `native_model answers exactly { file: "${CARRIED.file}", bytes: ${CARRIED.bytes}, status }: the file the package carries`, m)
  check(m && m.status && m.status.state === 'ready', `native_model's status reaches ready once the carried file is checked (seen: ${model.seen.join(' -> ')})`, m && m.status)

  const r = await page(ANSWER, PACKAGED_TOKENS)
  check(Array.isArray(r.installed) && r.installed.join(',') === CARRIED.file, `the mind lists the carried model, ${CARRIED.file}`, r.installed)
  check(r.error === null && r.answer && typeof r.answer.text === 'string' && r.answer.text.trim() !== '', 'the mind answers with text', r.error ?? r.answer)
  check(r.asked.length === 1 && r.asked[0].req.maxTokens === PACKAGED_TOKENS, `the mind asked shellRunner's generate once, for at most ${PACKAGED_TOKENS} tokens`, r.asked.map((a) => a.req))
  const g = r.asked[0]
  const d = g && g.done
  const texts = g ? g.events.filter((e) => e && e.kind === 'text') : []
  check(texts.length > 0 && textOf(g.events).trim() !== '', `the answer arrives as text events (${texts.length})`, g && kinds(g.events))
  const seq = g ? kinds(g.events).join(',') + ',' : ''
  check(/^(loading,)+(read,)+(text,)+$/.test(seq), 'the events come in order: the load, the prompt read, then the text', seq.slice(0, 300))
  check(d && !g.error && d.id === g.req.id && (d.reason === 'eog' || d.reason === 'maxTokens') && d.tokens >= 1 && d.tokens <= PACKAGED_TOKENS,
    `the answer ends with a reason, the model's own end or the cap, after 1 to ${PACKAGED_TOKENS} tokens`, d ?? (g && g.error))
  check(d && d.gpu === false && d.threads >= 1 && d.threads <= PLAN.threadsCap && d.nBatch === PLAN.nBatch, 'the plan is the computer\'s (the processor, 1-8 threads)', d && { threads: d.threads, nCtx: d.nCtx, nBatch: d.nBatch, gpu: d.gpu })
  check(r.settings.server === 'this app' && r.settings.model === CARRIED.file, 'the mind names this app and the carried file', r.settings)
  report.answer = d ? { text: textOf(g.events), reason: d.reason, tokens: d.tokens, promptTokens: d.promptTokens, prefillMs: d.prefillMs, genMs: d.genMs, threads: d.threads, nCtx: d.nCtx, wallMs: g.ms } : null
  console.log(`answer: ${JSON.stringify(report.answer)}`)

  // The console alone, with the model the package carries: one short ask, stopped once its first words have come
  // (or ended by the model first). Any text will do: nothing here depends on the model's words.
  const c = await consoleAlone('the installed app\'s console', { stopEarly: true })
  if (c) {
    const said = c.lines.slice(1).filter((l) => l.trim() !== '' && !/^(?:ask: |-- )/.test(l))
    // The stop's own reply (typed after the first words) is not how the answer ended: it may follow an answer that ended first.
    const end = c.lines.filter((l) => !/^ask: (?:stopping the answer|no answer is being generated)$/.test(l)).at(-1) ?? ''
    check(said.length > 0 && said.join(' ').trim().length > 0, 'the installed app\'s console: Sloane\'s answer is text from the carried model', c.lines)
    check(/^-- answered in \d+\.\d s --$/.test(end) || end === 'ask: stopped by the operator', 'the installed app\'s console: it ends with its time, or with the operator\'s stop', end)
  }
}

async function run() {
  report.env = await page(ENV)
  const env = report.env
  console.log(`web view: ${env.agent}; origin ${env.origin}; webgpu ${env.webgpu}; memory64 ${env.memory64}`)
  check(env.bootDone, 'the scripts run in the page\'s own world, after its module ran (window.__bootDone, main.tsx)', env)
  webView('the web view', env)
  check(env.shell, 'the page has Tauri\'s core.invoke and core.Channel (withGlobalTauri)')
  check(env.jspi === false, 'WebKitGTK reports no JSPI: the app takes the native runner, not the model in the page', env)
  check(typeof env.csp === 'string' && /connect-src 'self'/.test(env.csp) && !/ipc:/.test(env.csp), 'the page\'s CSP is in force and admits no ipc: address', env.csp)
  check(env.fetchFixed && /is not on this machine/.test(env.refusal ?? ''), 'the air gap holds: fetch is fixed and refuses Tauri\'s ipc:// address, so commands take the message path', env.refusal)

  report.k1 = await page(K1)
  console.log(`K1 (recorded, not asserted): ${JSON.stringify(report.k1)}`)

  await inject('the first page')
  await speechThroughShell('the app')

  const model = await page(MODEL)
  const m = model.m
  check(m && m.file === TINY.file && m.bytes === TINY.bytes && Object.keys(m).sort().join(' ') === 'bytes file status',
    'native_model answers exactly { file: "tiny-a.gguf", bytes: 156992, status }', m)
  check(m && m.status && m.status.state === 'ready', `native_model's status reaches ready, the model not loaded before the first answer (seen: ${model.seen.join(' -> ')})`, m && m.status)

  const short = await page(ANSWER, 16)
  check(Array.isArray(short.installed) && short.installed.join(',') === TINY.file, 'the mind lists the carried model, tiny-a.gguf', short.installed)
  check(short.coldBefore === true && short.coldAfter === false, 'the mind says the app\'s model is still to be loaded before the first answer (cold), and not once it has run', { before: short.coldBefore, after: short.coldAfter })
  answered('first answer (16 tokens)', short, 16, { first: true })
  check(short.after && short.after.status && short.after.status.state === 'loaded', 'after the first answer native_model says loaded', short.after)

  const long = await page(ANSWER, 512)
  const d = answered('longer answer (512 tokens)', long, 512)
  check(long.asked[0] && long.asked[0].events.filter((e) => e.kind === 'text').length > 1, 'the longer answer comes in more than one text event', long.asked[0] && kinds(long.asked[0].events).length)
  const msPerToken = d && d.tokens > 0 ? Math.max(d.genMs, 1) / d.tokens : null
  report.rate = { msPerToken, tokens: d?.tokens, genMs: d?.genMs, prefillMs: d?.prefillMs, threads: d?.threads }
  console.log(`rate: ${msPerToken?.toFixed(3)} ms a token (${d?.tokens} tokens in ${d?.genMs} ms, ${d?.threads} threads)`)

  const held = await page(ANSWER, 64, HOLD_MS)
  answered(`held answer (64 tokens, its channel held back ${HOLD_MS} ms)`, held, 64, { holdMs: HOLD_MS })

  const stop = await page(STOP)
  const sg = stop.asked[0]
  const sd = sg && sg.done
  check(stop.error && stop.error.name === 'AbortError' && stop.answer === null, 'a Stop at the first piece: the mind rejects at once with AbortError', stop.error)
  check(stop.pieces.length === 1, 'nothing the runner sent after the Stop reached the asker', stop.pieces.length)
  check(sg && stop.stops.length === 1 && stop.stops[0].id === sg.req.id && stop.stops[0].answer === true,
    'the mind told the runner (shellRunner\'s stop, native_stop), which answered true', stop.stops)
  check(sd && sd.reason === 'stopped' && sd.id === sg.req.id, 'the runner ended the long answer (100,000 tokens asked) \'stopped\'', sd ?? (sg && sg.error))
  check(sd && sd.tokens >= 1 && sd.tokens < PLAN.maxTokens, `it made fewer tokens than asked (${sd?.tokens} of at most ${PLAN.maxTokens})`, sd)
  const stopText = sg ? textOf(sg.events) : ''
  check(sd && stopText === 'a'.repeat(stopText.length) && stopText.length <= sd.tokens, 'what it wrote before the stop is the tiny model\'s, none of it after its count', { text: stopText.length, tokens: sd?.tokens })
  check(stop.again === false, 'a second native_stop of the ended answer answers false')

  const timeout = await page(TIMEOUT)
  const tg = timeout.asked[0]
  check(timeout.error && timeout.error.name === 'CognitionError' && timeout.error.code === 'timeout' && sentence(timeout.error.message) && timeout.error.message.startsWith('the model inside this app '),
    'a 1 ms first-piece wait runs out: the mind rejects with a \'timeout\' CognitionError, in a plain sentence', timeout.error)
  check(tg && timeout.stops.length === 1 && timeout.stops[0].id === tg.req.id && tg.done && tg.done.reason === 'stopped',
    'the mind told the runner, which ended that answer \'stopped\'', { stops: timeout.stops, done: tg && (tg.done ?? tg.error) })

  const shellRaces = await page(RACE_SHELL, RACES.shell)
  const mindRaces = await page(RACE_MIND, RACES.mind)
  const early = (runs) => runs.filter((r) => r.answer === false).length
  report.races = { shell: shellRaces, mind: mindRaces }
  console.log(`races: ${early(shellRaces)} of ${RACES.shell} stops through shellRunner and ${early(mindRaces.runs)} of ${RACES.mind} through the mind reached the runner before their request`)
  check(shellRaces.length === RACES.shell && shellRaces.every((r) => r.reason === 'stopped' && r.texts <= r.tokens),
    `a stop sent in the same task right behind its request stops it, ${RACES.shell} times of ${RACES.shell} (the runner keeps a stop that comes first)`, shellRaces.filter((r) => r.reason !== 'stopped').slice(0, 4))
  check(mindRaces.runs.length === RACES.mind && mindRaces.asked === RACES.mind && mindRaces.stops === RACES.mind && mindRaces.runs.every((r) => r.name === 'AbortError' && r.reason === 'stopped' && r.sameId),
    `an asker that aborts as soon as it asked the mind: AbortError, and the runner ends that answer 'stopped', ${RACES.mind} times of ${RACES.mind}`, mindRaces.runs.filter((r) => r.reason !== 'stopped' || r.name !== 'AbortError').slice(0, 4))

  const dup = await page(DUPLICATE)
  check(dup.dup && dup.dup.error && dup.dup.error.code === 'model' && sentence(dup.dup.error.message) && dup.dup.events.length === 0,
    'a request with the number of an answer still being made is refused (model) with a plain sentence, and sent nothing', dup.dup)
  check(dup.dup && dup.dup.stopped === true && dup.r.done && dup.r.done.reason === 'stopped', 'the answer that holds the number goes on until it is stopped', dup.r.done ?? dup.r.error)

  // The reload: long answers going, the page reloaded, and the new page asks first.
  const before = await page(BEFORE_RELOAD, LONG_ANSWERS)
  check(before.probes.every((p) => p && p.code === 'model'), 'before the reload the first answer (being made) and the last (waiting) are both live: their numbers are refused', before.probes)
  const waited = before.heard.filter((k) => k.startsWith('waiting')).length
  check(waited >= LONG_ANSWERS - 1, `each answer asked while another is being made is told it waits (${waited} of ${LONG_ANSWERS})`, before.heard.slice(0, 4))
  const reloadAt = Date.now()
  await wd('POST', `/session/${sid}/refresh`, {})
  await inject('after the reload')
  const after = await page(AFTER_RELOAD, before.ids[0])
  const reloadMs = Date.now() - reloadAt
  check(after.old === false && after.booted, 'the reload gave a new page, and its module ran')
  check(Array.isArray(after.installed) && after.installed.join(',') === TINY.file && after.cold === false, 'the new page\'s mind lists tiny-a.gguf and finds the model loaded (not cold)', { installed: after.installed, cold: after.cold })
  const fg = after.asked[0]
  check(after.answer && after.answer.text === 'aaaaaaaa' && after.answer.reason === 'length' && after.answer.tokens === 8 && fg && fg.done && fg.done.reason === 'maxTokens' && fg.done.tokens === 8,
    'the new page\'s first request, through its own mind, completes ("aaaaaaaa", reason \'length\', 8 tokens)', { answer: after.answer, error: after.error, done: fg && (fg.done ?? fg.error) })
  check(fg && !kinds(fg.events).includes('waiting') && !after.phases.includes(after.WAITING),
    'it waits for nothing: every answer of the old page was already ended (lib.rs on_page_load stops them)', { events: fg && kinds(fg.events), phases: after.phases })
  check(after.again.done && after.again.done.reason === 'maxTokens', 'the old page\'s number is free again', after.again.done ?? after.again.error)
  // By themselves, the old answers would still be writing when the new page's first answer ended: the first had at
  // most PLAN.maxTokens to go, each other a full PLAN.maxTokens, at the rate measured above. (Without on_page_load the
  // first request waits behind all of them, and this span is their whole run.)
  const natural = msPerToken === null ? null : (LONG_ANSWERS * PLAN.maxTokens - before.started.text) * msPerToken
  const span = after.doneAt - before.started.at
  report.reload = { reloadMs, spanMs: span, naturalMs: natural, longAnswers: LONG_ANSWERS, takenMs: before.takenMs }
  console.log(`reload: the old answers' first text to the new page's first answer ended ${span} ms; by themselves they would run about ${natural?.toFixed(0)} ms more; every request had reached the runner ${before.takenMs} ms after the first text`)
  check(natural !== null && span < natural / 2, 'the old answers ended because the page reloaded, not by running out: the new page\'s first answer ended well before they could have', report.reload)

  // The console alone, over the page's own router (src/07_Execute_Actions/terminal/consoleBridge.ts): the tiny model
  // writes "a"s with no space, so nothing streams in whole words; its text arrives whole at the end, cut at Sloane's
  // length (onboarding/voice.ts CHAT_MAX, 600), and the answer ends with its time.
  const c = await consoleAlone('the console')
  if (c) {
    check(c.lines.length === 3 && /^a{1,600}…?$/.test(c.lines[1]) && /^-- answered in \d+\.\d s --$/.test(c.lines[2]),
      'the console: Sloane\'s answer is the tiny model\'s "a"s, through the router\'s auto order to the model this app carries, and ends with its time', c.lines.map((l) => l.slice(0, 80)))
    // `ask` alone: which provider answered, as the city's console says it.
    await typeLine(`ask${ENTER}`)
    const status = await page(CONSOLE_STATUS, 30_000)
    check(status.some((l) => /^found\s+native: the model this app carries, found ready to run on this device/.test(l)) && status.some((l) => /^server\s+none: the app runs the model$/.test(l)),
      'the console: ask alone says auto found the model this app carries, and that the app runs it', status)
  }
}

const driver = spawn(DRIVER, ['--port', String(PORT)], { stdio: ['ignore', 'inherit', 'inherit'] })
driver.on('error', (e) => { console.error(`tauri-driver did not start (${e.message})`); process.exit(1) })
const guard = setTimeout(() => { console.error('the run took more than 15 minutes'); driver.kill(); process.exit(1) }, 15 * 60_000)
try {
  report.bundle = await bundle()
  console.log(`bundled the page's own ${SHELL} and ${MIND}: ${report.bundle.code.length} bytes, ${report.bundle.modules.length} modules`)
  const ready = Date.now() + 30_000
  for (;;) {
    try { if ((await wd('GET', '/status'))?.ready !== false) break } catch (e) { if (Date.now() > ready) throw e }
    await sleep(200)
  }
  const session = await wd('POST', '/session', { capabilities: { alwaysMatch: { 'tauri:options': { application: report.app } } } })
  sid = session.sessionId
  await wd('POST', `/session/${sid}/timeouts`, { script: SCRIPT_MS, pageLoad: SCRIPT_MS })
  await (PACKAGED ? packaged() : run())
} catch (e) {
  check(false, 'the run finished', e instanceof Error ? e.message : String(e))
} finally {
  if (sid) await wd('DELETE', `/session/${sid}`).catch(() => {})
  driver.kill()
  clearTimeout(guard)
}
if (report.bundle) report.bundle = { bytes: report.bundle.code.length, modules: report.bundle.modules }
if (OUT) writeFileSync(OUT, JSON.stringify(report, null, 2) + '\n')
console.log(`${report.checks.length - failed} of ${report.checks.length} checks passed`)
process.exit(failed === 0 ? 0 : 1)
