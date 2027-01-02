// Copyright (c) 2026 Julian Cassius Subban
// SPDX-License-Identifier: MIT
// Auxiliary tooling of Crimson Noir OS / Agent City, open source under the MIT License (LICENSES/MIT.txt).
/**
 * Why does this file exist? It drives a real Firefox with no dependency at all, as cdp.mjs drives a real Chrome, so the
 * browser smoke test (smoke.mjs --firefox) can run its scenarios in the other engine a visitor may bring: Gecko, with
 * its own WGSL compiler (naga) and its own WebGPU (wgpu). Until it did, a line of a shader that Chrome compiles and
 * Firefox refuses kept the whole city from starting in Firefox for six weeks with every check green.
 *
 * Firefox speaks WebDriver BiDi, the W3C's protocol, on a WebSocket of this machine (--remote-debugging-port), and says
 * on its error stream where it listens. The class here answers to the names cdp.mjs's Browser answers to (send, on,
 * eval, waitFor, screenshot, gpuPeak, close), and `send` takes the DevTools commands the scenarios are written in and
 * puts each into BiDi's words (COMMANDS). What it has no words for is refused by its name: a scenario that leans on
 * something only Chrome can do fails here and says on what, and never passes without it.
 * - Keys, the mouse and fingers are input.performActions: Firefox makes the events itself, and the page finds them
 *   trusted (isTrusted), as a person's are. A key or a finger held in one command stays down until another lets it go.
 * - A phone is a user agent, a viewport, a screen and its orientation; that the screen is touched (maxTouchPoints, a
 *   coarse pointer) Firefox reads from its preferences alone, so it is chosen at the launch (`touch`), and
 *   Emulation.setTouchEmulationEnabled in a browser launched without it is refused.
 * - WebGPU is switched on by preference (WEBGPU_ON): a released Firefox has it on Windows and on a Mac with Apple
 *   silicon (macOS 26), and on Linux, where this runs, not yet. `webgpu: false` leaves Firefox as it ships there.
 * - It reaches nothing off this machine: every address but this one goes to a proxy that is not there.
 * It needs a Vulkan driver the machine can run without a graphics card (Mesa's lavapipe, or SwiftShader) for an adapter,
 * and a PulseAudio server for its sound (PULSE_SERVER; one that plays into nothing will do): with none, every
 * AudioContext stays suspended there.
 * What breaks if it is removed? Firefox is again a browser the city is only believed to run in.
 */
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'

/** WebGPU, where a released Firefox leaves it off (Linux), and on an adapter Firefox would not choose by itself (a software one). */
export const WEBGPU_ON = Object.freeze({ 'dom.webgpu.enabled': true, 'gfx.webgpu.ignore-blocklist': true })

/** A screen that is touched and has no mouse: five touch points, and a coarse pointer that cannot hover, the only one there. */
export const TOUCHED = Object.freeze({ 'dom.maxtouchpoints.testing.value': 5, 'dom.w3c_touch_events.enabled': 1, 'ui.primaryPointerCapabilities': 1, 'ui.allPointerCapabilities': 1 })

/** What Chrome is given as a switch and Firefox as preferences; a switch that is not here is refused at the launch. */
export const SWITCHES = Object.freeze({
  '--use-fake-device-for-media-stream': { 'media.navigator.streams.fake': true },
  '--use-fake-ui-for-media-stream': { 'media.navigator.permission.disabled': true },
})

/**
 * A quiet profile that reaches nothing but this machine: no first-run page, no session kept, no report or update, and
 * every address except this machine's own handed to a proxy on a port where nothing listens (Firefox never sends
 * 127.0.0.1 or localhost to a proxy).
 */
const QUIET = Object.freeze({
  'browser.startup.page': 0, 'browser.startup.homepage_override.mstone': 'ignore', 'browser.shell.checkDefaultBrowser': false,
  'browser.aboutwelcome.enabled': false, 'browser.sessionstore.resume_from_crash': false, 'browser.tabs.warnOnClose': false,
  'app.update.disabledForTesting': true, 'datareporting.policy.dataSubmissionEnabled': false, 'toolkit.telemetry.enabled': false,
  'pointer-lock-api.warning.timeout': 0, 'full-screen-api.warning.timeout': 0,
  'network.proxy.type': 1, 'network.proxy.http': '127.0.0.1', 'network.proxy.http_port': 9, 'network.proxy.ssl': '127.0.0.1', 'network.proxy.ssl_port': 9,
  'network.proxy.socks': '127.0.0.1', 'network.proxy.socks_port': 9, 'network.proxy.socks_remote_dns': true,
})

/** Pure. A profile's preferences as Firefox reads them at its start (user.js): `prefs` over the quiet ones. */
export function userJs(prefs = {}) {
  return Object.entries({ ...QUIET, ...prefs }).map(([k, v]) => `user_pref(${JSON.stringify(k)}, ${JSON.stringify(v)});`).join('\n') + '\n'
}

/** Pure. The preferences that stand for Chrome's switches (SWITCHES); throws on one that Firefox has nothing for. */
export function prefsOf(switches = []) {
  const prefs = {}
  for (const s of switches) {
    if (!SWITCHES[s]) throw new Error(`Firefox has nothing for Chrome's ${s}`)
    Object.assign(prefs, SWITCHES[s])
  }
  return prefs
}

/** WebDriver's own characters for the keys that type nothing; every other key is the character it types. */
const NAMED_KEYS = Object.freeze({
  Backspace: '\uE003', Tab: '\uE004', Enter: '\uE007', Shift: '\uE008', Control: '\uE009', Alt: '\uE00A', Escape: '\uE00C',
  PageUp: '\uE00E', PageDown: '\uE00F', End: '\uE010', Home: '\uE011', ArrowLeft: '\uE012', ArrowUp: '\uE013', ArrowRight: '\uE014',
  ArrowDown: '\uE015', Insert: '\uE016', Delete: '\uE017', Meta: '\uE03D',
})

/** Pure. A DevTools key name as WebDriver writes it; throws on a named key it has no character for. */
export function keyOf(key) {
  const named = NAMED_KEYS[key]
  if (named) return named
  if ([...String(key ?? '')].length === 1) return key
  throw new Error(`no WebDriver character for the key ${JSON.stringify(key)}`)
}

/** One input source of input.performActions: `id` keeps its state (what is down, where it is) from one command to the next. */
const source = (type, id, actions, pointerType) => ({ type, id, ...(pointerType ? { parameters: { pointerType } } : {}), actions })
const at = (x, y) => ({ type: 'pointerMove', x: Math.round(x), y: Math.round(y) })

/** Pure. The input sources a DevTools key event stands for: a key pressed, let go, or (a 'char') both. */
export function keyActions({ type, key, text }) {
  const value = keyOf(type === 'char' ? text : key)
  const down = { type: 'keyDown', value }, up = { type: 'keyUp', value }
  const does = { keyDown: [down], rawKeyDown: [down], keyUp: [up], char: [down, up] }[type]
  if (!does) throw new Error(`no such key event: ${type}`)
  return [source('key', 'keys', does)]
}

/** Pure. The input sources a DevTools mouse event stands for; the left button is the only one the scenarios press. */
export function mouseActions({ type, x, y }) {
  const does = { mouseMoved: [], mousePressed: [{ type: 'pointerDown', button: 0 }], mouseReleased: [{ type: 'pointerUp', button: 0 }] }[type]
  if (!does) throw new Error(`no such mouse event: ${type}`)
  return [source('pointer', 'mouse', [at(x, y), ...does], 'mouse')]
}

/**
 * Pure. The input sources a DevTools touch event stands for, given the fingers now down (id to [x, y]), and the fingers
 * down after it. A touchStart lists every finger down and puts the new ones there; a touchMove moves the ones it lists;
 * a touchEnd lets go the ones it lists, or all of them when it lists none. A finger is one input source, by its id.
 */
export function touchActions({ type, touchPoints = [] }, down = new Map()) {
  const fingers = new Map(down)
  const sources = []
  const finger = (id, actions) => sources.push(source('pointer', `finger-${id}`, actions, 'touch'))
  const moved = (p) => { const was = fingers.get(p.id); return !was || was[0] !== p.x || was[1] !== p.y }
  if (type === 'touchStart' || type === 'touchMove') {
    for (const p of touchPoints) {
      const known = fingers.has(p.id)
      if (!known && type === 'touchMove') continue
      if (!known) finger(p.id, [at(p.x, p.y), { type: 'pointerDown', button: 0 }])
      else if (moved(p)) finger(p.id, [at(p.x, p.y)])
      fingers.set(p.id, [p.x, p.y])
    }
  } else if (type === 'touchEnd' || type === 'touchCancel') {
    const gone = touchPoints.length ? touchPoints.map((p) => p.id) : [...fingers.keys()]
    for (const id of gone) if (fingers.delete(id)) finger(id, [{ type: 'pointerUp', button: 0 }])
  } else throw new Error(`no such touch event: ${type}`)
  return { sources, fingers }
}

/** What Firefox logs as an error of the page and is none of its scripts': a request that was refused or found nobody. (Chrome keeps these from the page's events too.) */
const NOTICE = /^(?:Cross-Origin Request Blocked|Content-Security-Policy): /

/**
 * What Firefox logs when a page ends a worker one of whose threads waits inside a WebAssembly call that can be suspended,
 * as the model's runtime waits when its model is let go (tried in Firefox 162, with the call's promise caught or not):
 * an exception with no value and no place. The page itself hears nothing. One the page throws has its place, the stack.
 */
const WORKER_ENDED = 'uncaught exception: undefined'

/**
 * Pure. An event of Firefox's as the DevTools event the smoke's Page listens for: what the page's console was given, an
 * error nobody caught, one of Firefox's own lines about the page (a warning: its WebGPU says there what it refused),
 * which joins the console's, or a file input that would have opened its dialog. Null for what is none of them.
 */
export function eventOf({ method, params: entry }) {
  if (method === 'input.fileDialogOpened') return { method: 'Page.fileChooserOpened', params: { mode: entry.multiple ? 'selectMultiple' : 'selectSingle', backendNodeId: entry.element?.sharedId } }
  if (method !== 'log.entryAdded') return null
  const text = String(entry?.text ?? '')
  if (entry?.type === 'console') {
    const type = entry.method === 'warn' ? 'warning' : entry.method ?? 'log'
    return { method: 'Runtime.consoleAPICalled', params: { type, args: [{ type: 'string', value: text }] } }
  }
  if (entry?.type !== 'javascript') return null
  const f = entry.stackTrace?.callFrames?.[0]
  if (entry.level === 'error' && !NOTICE.test(text) && (text !== WORKER_ENDED || f)) {
    const where = f ? ` (${String(f.url).slice(0, 120)}:${f.lineNumber}:${f.columnNumber})` : ''
    return { method: 'Runtime.exceptionThrown', params: { exceptionDetails: { text, exception: { description: `${text}${where}` } } } }
  }
  return { method: 'Runtime.consoleAPICalled', params: { type: entry.level === 'warn' ? 'warning' : entry.level ?? 'log', args: [{ type: 'string', value: text }] } }
}

/** Where a Firefox usually lives. `FIREFOX` (or --firefox) overrides all of them. */
function candidates() {
  if (process.platform === 'win32') return [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA].filter(Boolean).map((base) => join(base, 'Mozilla Firefox', 'firefox.exe'))
  if (process.platform === 'darwin') return ['/Applications/Firefox.app/Contents/MacOS/firefox']
  return ['/usr/bin/firefox', '/usr/lib/firefox/firefox', '/opt/firefox/firefox', '/run/current-system/sw/bin/firefox']
}

/** The Firefox to drive: the explicit one when given (a path that exists, or a command on PATH), else the first found where one usually lives, else null. */
export function findFirefox(explicit = process.env.FIREFOX) {
  if (!explicit) return candidates().find((p) => existsSync(p)) ?? null
  if (/[/\\]/.test(explicit)) return existsSync(explicit) ? explicit : null
  const names = process.platform === 'win32' ? [`${explicit}.exe`, explicit] : [explicit]
  for (const dir of (process.env.PATH ?? '').split(delimiter).filter(Boolean)) for (const n of names) if (existsSync(join(dir, n))) return join(dir, n)
  return null
}

/** How long Firefox may take to say where it listens: its first start on a cold runner, its profile made and its graphics asked. */
const LISTEN_MS = 90_000

/**
 * The page Firefox starts on. Not about:blank: that is a new window to Firefox, whose address bar takes the keyboard,
 * and it grants the mouse's capture (requestPointerLock) to a focused document alone.
 */
const FIRST_PAGE = 'data:text/html,<title>Agent City smoke</title>'

export class Firefox {
  #child
  #socket
  #profile
  #closed = false
  #next = 1
  #pending = new Map()
  #listeners = new Map()
  #touch
  #fingers = new Map()
  #inputs = Promise.resolve()
  /** stderr lines, kept for the report when something fails. */
  stderr = []
  /** One page, one context: a listener that asks whose event it is (cdp.mjs) finds its own. */
  sessionId = ''
  /** What Firefox says it is (session.new's capabilities: its version, its system, its user agent). */
  capabilities = {}
  onWait = null

  /** Whether the browser has gone (it exited or was closed): nothing can be asked of it any more. */
  get closed() { return this.#closed }

  constructor(child, profile, { touch = false } = {}) {
    this.#child = child
    this.#profile = profile
    this.#touch = touch
    child.on('exit', () => this.#gone())
    child.stderr.on('data', (d) => { for (const l of String(d).split('\n')) if (l.trim()) this.stderr.push(l) })
    child.stderr.on('error', () => {})
  }

  #gone() {
    this.#closed = true
    for (const { reject } of this.#pending.values()) reject(new Error('the browser exited'))
    this.#pending.clear()
  }

  /**
   * Starts Firefox with a profile of its own and one blank page of `width` by `height` CSS pixels. `args` are Chrome
   * switches a scenario asks for, put into preferences (prefsOf); `touch` makes the screen a touched one; `webgpu: false`
   * leaves Firefox's own setting for the system it runs on; `prefs` go over all of them. A launch that fails for any
   * reason leaves no browser running and no profile behind.
   */
  static async launch(firefox, { width = 960, height = 540, args = [], touch = false, webgpu = true, prefs = {}, env = process.env } = {}) {
    const chosen = { ...prefsOf(args), ...(webgpu ? WEBGPU_ON : {}), ...(touch ? TOUCHED : {}), ...prefs }
    const profile = mkdtempSync(join(tmpdir(), 'agent-city-firefox-'))
    writeFileSync(join(profile, 'user.js'), userJs(chosen))
    // Its own home, so it reads and leaves nothing in the user's; no proxy variable, whose proxy would go round the preferences.
    const own = { ...Object.fromEntries(Object.entries(env).filter(([k]) => !/_proxy$/i.test(k))), HOME: profile, MOZ_HEADLESS: '1', MOZ_CRASHREPORTER_DISABLE: '1' }
    const child = spawn(firefox, ['--headless', '--no-remote', '--profile', profile, '--remote-debugging-port', '0', FIRST_PAGE], { stdio: ['ignore', 'ignore', 'pipe'], env: own })
    const b = new Firefox(child, profile, { touch })
    try {
      const address = await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`Firefox did not say where it listens in ${LISTEN_MS} ms: ${b.stderr.slice(-5).join(' | ')}`)), LISTEN_MS)
        const over = (fn) => (v) => { clearTimeout(timer); fn(v) }
        child.stderr.on('data', () => { const said = b.stderr.map((l) => /WebDriver BiDi listening on (ws:\/\/\S+)/.exec(l)).find(Boolean); if (said) over(resolve)(said[1]) })
        child.on('error', over(reject))
        child.on('exit', (code) => over(reject)(new Error(`Firefox ended (${code}) before it listened: ${b.stderr.slice(-5).join(' | ')}`)))
      })
      await b.#connect(`${address}/session`)
      b.capabilities = (await b.#ask('session.new', { capabilities: { alwaysMatch: { acceptInsecureCerts: true } } })).capabilities ?? {}
      b.context = (await b.#ask('browsingContext.getTree')).contexts[0].context
      await b.#ask('session.subscribe', { events: ['log.entryAdded'] })
      await b.#view({ width, height, deviceScaleFactor: 1 })
      return b
    } catch (e) {
      await b.close()
      throw e
    }
  }

  #connect(url) {
    return new Promise((resolve, reject) => {
      const socket = this.#socket = new WebSocket(url)
      socket.onopen = () => resolve()
      socket.onerror = () => reject(new Error(`no connection to Firefox at ${url}`))
      socket.onclose = () => this.#gone()
      socket.onmessage = ({ data }) => this.#receive(JSON.parse(data))
    })
  }

  #receive(msg) {
    if (msg.type === 'event') {
      const e = eventOf(msg)
      if (e) for (const fn of this.#listeners.get(e.method) ?? []) fn(e.params, this.sessionId)
      return
    }
    const p = this.#pending.get(msg.id)
    if (!p) return
    this.#pending.delete(msg.id)
    if (msg.type === 'error') p.reject(new Error(`${p.method}: ${msg.error}: ${msg.message}`))
    else p.resolve(msg.result ?? {})
  }

  /** One BiDi command. */
  #ask(method, params = {}) {
    if (this.#closed) return Promise.reject(new Error('the browser exited'))
    const id = this.#next++
    return new Promise((resolve, reject) => {
      this.#pending.set(id, { resolve, reject, method })
      this.#socket.send(JSON.stringify({ id, method, params }))
    })
  }

  /** Input goes out one command after another, in the order it was sent: a key's press is over before its release begins. */
  #input(actions) {
    if (actions.length === 0) return Promise.resolve({})
    const sent = this.#inputs.then(() => this.#ask('input.performActions', { context: this.context, actions }))
    this.#inputs = sent.catch(() => {})
    return sent
  }

  async #view({ width, height, deviceScaleFactor, screenOrientation }) {
    await this.#ask('browsingContext.setViewport', { context: this.context, viewport: { width, height }, devicePixelRatio: deviceScaleFactor || null })
    await this.#ask('emulation.setScreenSettingsOverride', { contexts: [this.context], screenArea: { width, height } })
    if (screenOrientation) {
      const type = screenOrientation.type.replace(/(Primary|Secondary)$/, (w) => `-${w.toLowerCase()}`)
      await this.#ask('emulation.setScreenOrientationOverride', { contexts: [this.context], screenOrientation: { natural: 'portrait', type } })
    }
    return {}
  }

  /** The DevTools commands the scenarios send, each in BiDi's words. */
  #COMMANDS = {
    // Not waited for: a scenario waits on what the page shows, as after Chrome's own Page.navigate.
    'Page.navigate': ({ url }) => this.#ask('browsingContext.navigate', { context: this.context, url, wait: 'none' }),
    'Page.reload': () => this.#ask('browsingContext.reload', { context: this.context, wait: 'none' }),
    'Page.addScriptToEvaluateOnNewDocument': async ({ source: text }) => ({ identifier: (await this.#ask('script.addPreloadScript', { functionDeclaration: `() => {\n${text}\n}`, contexts: [this.context] })).script }),
    'Page.captureScreenshot': () => this.#ask('browsingContext.captureScreenshot', { context: this.context, origin: 'viewport' }),
    // A file input asks this driver instead of a person: Firefox opens no dialog in a driven browser, and says which input it was.
    'Page.setInterceptFileChooserDialog': ({ enabled }) => this.#ask(`session.${enabled ? 'subscribe' : 'unsubscribe'}`, { events: ['input.fileDialogOpened'] }),
    'DOM.setFileInputFiles': ({ files, backendNodeId }) => this.#ask('input.setFiles', { context: this.context, element: { sharedId: backendNodeId }, files }),
    'Input.dispatchKeyEvent': (p) => this.#input(keyActions(p)),
    'Input.dispatchMouseEvent': (p) => this.#input(mouseActions(p)),
    'Input.dispatchTouchEvent': (p) => {
      const { sources, fingers } = touchActions(p, this.#fingers)
      this.#fingers = fingers
      return this.#input(sources)
    },
    'Emulation.setDeviceMetricsOverride': (p) => this.#view(p),
    // (The platform and the client hints go with it in Chrome; Firefox sends no client hints.)
    'Emulation.setUserAgentOverride': ({ userAgent }) => this.#ask('emulation.setUserAgentOverride', { contexts: [this.context], userAgent }),
    'Emulation.setTouchEmulationEnabled': ({ enabled }) => {
      if (enabled !== this.#touch) throw new Error(`this Firefox was launched ${this.#touch ? 'with' : 'without'} a touched screen (launch: touch)`)
      return Promise.resolve({})
    },
  }

  /** One DevTools command, in Firefox's words; one it has none for is refused by name. */
  async send(method, params = {}) {
    const does = this.#COMMANDS[method]
    if (!does) throw new Error(`${method}: Firefox has no such command here (firefox.mjs)`)
    return does(params)
  }

  on(method, fn) {
    const list = this.#listeners.get(method) ?? []
    list.push(fn)
    this.#listeners.set(method, list)
  }

  /** Evaluates an expression in the page and returns its value (JSON-serialisable values only). */
  async eval(expression) {
    // The value comes back as JSON, and what was thrown as words: BiDi would describe an object property by property.
    const asked = `(async () => (${expression}\n))().then((v) => JSON.stringify({ v }), (e) => JSON.stringify({ e: String(e && e.message !== undefined ? e.name + ': ' + e.message + '\\n' + (e.stack || '') : e) }))`
    const r = await this.#ask('script.evaluate', { expression: asked, target: { context: this.context }, awaitPromise: true })
    if (r.type === 'exception') throw new Error(r.exceptionDetails?.text ?? 'the expression could not be read')
    const { v, e } = JSON.parse(r.result.value)
    if (e !== undefined) throw new Error(e)
    return v
  }

  /** Polls `expression` until it is truthy; returns its value, or throws after `ms` (as cdp.mjs's Browser does). */
  async waitFor(expression, ms, every = 250) {
    const start = Date.now(), end = start + ms
    for (;;) {
      let v
      try { v = await this.eval(expression) } catch (e) { if (this.#closed) throw e; v = undefined }
      if (v) { this.onWait?.(expression, ms, Date.now() - start, true); return v }
      if (Date.now() > end) { this.onWait?.(expression, ms, Date.now() - start, false); throw new Error(`timed out after ${ms} ms waiting for ${expression}`) }
      await new Promise((r) => setTimeout(r, every))
    }
  }

  async screenshot() {
    const { data } = await this.send('Page.captureScreenshot')
    return Buffer.from(data, 'base64')
  }

  /** Not known for Firefox: on Linux its WebGPU lives in the browser's own process, with everything else in it. */
  gpuPeak() { return null }

  /** Asks Firefox to end, ends it if it has not in 5 s (a socket that closed first is no proof that it did), and removes its profile. */
  async close() {
    const child = this.#child
    const runs = () => child.exitCode === null && child.signalCode === null
    if (runs()) {
      const ended = new Promise((r) => { child.once('exit', r) })
      if (this.#socket?.readyState === 1) this.#ask('browser.close').catch(() => {})
      await Promise.race([ended, new Promise((r) => setTimeout(r, 5000))])
      if (runs()) { child.kill('SIGKILL'); await Promise.race([ended, new Promise((r) => setTimeout(r, 3000))]) }
    }
    this.#closed = true
    try { this.#socket?.close() } catch { /* gone with it */ }
    try { rmSync(this.#profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) } catch { /* a file still held */ }
  }
}
