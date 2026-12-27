// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? tools/browser/safari.mjs opens the web copy in a real Safari on GitHub's Macs and in the
 * iOS Simulator (iphone.yml), the only check that runs the page in WebKit at all. Its browser work needs a Mac; the
 * parts that decide what is served, which iPhone is driven, and whether a run counts as the city running or as the
 * right card are plain functions, and this pins them without a browser: the static host never leaves its folder, the
 * newest iPhone is the one picked, a start only counts as running once frames are drawn and the crowd advances, and the
 * verdict follows what the browser was given (a GPU: the city must run; no GPU: the card for exactly that, in words
 * that send an iPhone to no other browser; a Safari older than 26: the card that says first that the iPhone needs
 * iOS 26). An older iPhone is picked only from an older iOS, and the page with its script cut off half way must be
 * left with the watchdog's card (cutPage, judgeCut). It pins iphone.yml too: the runners, GitHub's own actions only,
 * and no run that only observes.
 * What breaks if it is removed? The Safari check could pass on a card that sends an iPhone to Chrome, or on a runner
 * that never drew the city, and nothing would say so.
 */
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve, sep } from 'node:path'
import { test } from 'node:test'
import { Script } from 'node:vm'

// tools/ is plain JavaScript with no types; a computed specifier keeps the page's typecheck off it.
const SAFARI: string = '../tools/browser/safari.mjs'
interface Verdict { ok: boolean; unjudged: boolean; what: string; detail: string }
interface Hang { at: string; atMs: number; restarts: number; begun: number; gpu: string | null; refused: string | null }
const safari = (await import(SAFARI)) as {
  VISITOR: string
  fileFor(root: string, pathname: string): string | null
  serve(root: string, how?: { record?: boolean; trace?: boolean; cut?: boolean }): Promise<{ server: { close(): void; closeAllConnections?: () => void }; origin: string }>
  isRunning(state: unknown, crowdFrom?: number): boolean
  pickIphone(listing: unknown, named?: string, below?: number): { name: string; udid: string; ios: string } | null
  safariVersion(ua: unknown): number | null
  sessionUpMs(target: string): number
  halfMade(why: string): boolean
  cutPage(html: string): string | null
  judgeCut(target: string, probe: unknown, page: unknown): Verdict[]
  deviceSays(ua: unknown): { device: string; webgpu: RegExp; old: RegExp[] }
  unknownOptions(argv: string[]): string[]
  expected(target: string, probe: unknown): { outcome: 'running' | 'card'; kind: string | null; why: string }
  judge(target: string, probe: unknown, page: unknown, hang?: Hang | null): Verdict[]
  PROBE: string
  PROBE_PLAIN: string
  STATE: string
  RECORDER: string
  TRACE: string
  LADDER: string
  withRecorder(html: string, trace?: boolean): string
  crashDigest(text: string, frames?: number): string[]
  logDigest(text: string, most?: number): string[]
  hangOf(text: string): Hang | null
  hangWords(hang: Hang): string
  placed(atMs: number, spans: { name: string; from: number; to: number }[]): string
  stamp(ms: number): string
  drawing(render: unknown): { ok: boolean; stages: { name: string; ok: boolean; began: number; ended: number }[]; words: string }
  verdictOf(target: string, checks: { state: string; what: string }[], hang?: Hang | null): { line: string; summary: string }
}

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8')
const TOOL = read('../tools/browser/safari.mjs')
const FLOW = read('../.github/workflows/iphone.yml')

test('fileFor: a request never leaves the folder it serves; a folder is its index.html', () => {
  const root = resolve('/srv/site')
  assert.equal(safari.fileFor(root, '/'), join(root, 'index.html'))
  assert.equal(safari.fileFor(root, '/sw.js'), join(root, 'sw.js'))
  assert.equal(safari.fileFor(root, '/models/'), join(root, 'models', 'index.html'))
  assert.equal(safari.fileFor(root, '/a%20b.png'), join(root, 'a b.png'))
  for (const path of ['/../secret', '/..%2f..%2fetc/passwd', '/a/../../b', '/%00', '/%E0%A4%A', '/..']) {
    const file = safari.fileFor(root, path)
    assert.ok(file === null || file === join(root, 'index.html') || file.startsWith(root + sep), `${path} stays inside: ${file}`)
    assert.ok(file === null || !file.includes('secret') && !file.includes('passwd'), `${path}: ${file}`)
  }
  assert.equal(safari.fileFor(root, '/%00'), null)
  assert.equal(safari.fileFor(root, '/%E0%A4%A'), null, 'a path that does not decode names nothing')
})

test('serve: a static host on this machine only, with no isolation headers, and nothing outside its folder', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'safari-check-'))
  try {
    mkdirSync(join(dir, 'web'))
    writeFileSync(join(dir, 'web', 'index.html'), '<!doctype html><title>x</title>')
    writeFileSync(join(dir, 'secret.txt'), 'no')
    const host = await safari.serve(join(dir, 'web'))
    try {
      assert.match(host.origin, /^http:\/\/127\.0\.0\.1:\d+$/)
      const page = await fetch(`${host.origin}/?debug`)
      assert.equal(page.status, 200)
      assert.equal(page.headers.get('content-type'), 'text/html; charset=utf-8')
      assert.equal(page.headers.get('cross-origin-opener-policy'), null, 'as a static host serves it: the page isolates itself or not at all')
      assert.equal(page.headers.get('cross-origin-embedder-policy'), null)
      assert.equal(page.headers.get('cache-control'), 'no-store')
      assert.equal(await page.text(), '<!doctype html><title>x</title>')
      assert.equal((await fetch(`${host.origin}/__probe`)).status, 200, 'the probe has a page of its own')
      assert.equal((await fetch(`${host.origin}/missing.js`)).status, 404)
      // fetch normalises dot segments, so the escape is asked for encoded, the way a hostile path would arrive.
      assert.equal((await fetch(`${host.origin}/..%2fsecret.txt`)).status, 404)
    } finally {
      host.server.close()
      host.server.closeAllConnections?.()
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('pickIphone: the newest iOS, the highest model, a Pro before a plain one; a name asked for wins; none is null', () => {
  const listing = {
    devices: {
      'com.apple.CoreSimulator.SimRuntime.iOS-18-6': [{ name: 'iPhone 16 Pro', udid: 'A', isAvailable: true, state: 'Shutdown' }],
      'com.apple.CoreSimulator.SimRuntime.iOS-26-5': [
        { name: 'iPhone 17', udid: 'B', isAvailable: true },
        { name: 'iPhone 17 Pro', udid: 'C', isAvailable: true },
        { name: 'iPhone 17 Pro Max', udid: 'D', isAvailable: true },
        { name: 'iPhone 16e', udid: 'E', isAvailable: true },
        { name: 'iPad Pro 13-inch (M5)', udid: 'F', isAvailable: true },
        { name: 'iPhone 18 Pro', udid: 'G', isAvailable: false },
      ],
      'com.apple.CoreSimulator.SimRuntime.iOS-26-2': [{ name: 'iPhone 17 Pro', udid: 'H', isAvailable: true }],
      'com.apple.CoreSimulator.SimRuntime.watchOS-26-2': [{ name: 'iPhone 99 Pro', udid: 'I', isAvailable: true }],
    },
  }
  assert.deepEqual(safari.pickIphone(listing), { name: 'iPhone 17 Pro', udid: 'C', state: '', version: [26, 5, 0], ios: '26.5' })
  assert.equal(safari.pickIphone(listing, 'iPhone 16e')?.udid, 'E')
  assert.equal(safari.pickIphone(listing, 'iPhone 17 Pro')?.udid, 'C', 'the name on the newest iOS that has it')
  assert.equal(safari.pickIphone(listing, 'iPhone 4'), null)
  assert.equal(safari.pickIphone({ devices: {} }), null)
  assert.equal(safari.pickIphone(null), null)
  // --ios-below: only an iOS older than the one named counts, however new the others are; none that old is none.
  assert.deepEqual(safari.pickIphone(listing, '', 26), { name: 'iPhone 16 Pro', udid: 'A', state: 'Shutdown', version: [18, 6, 0], ios: '18.6' })
  assert.equal(safari.pickIphone(listing, '', 27)?.udid, 'C', 'below 27 the newest is iOS 26.5')
  assert.equal(safari.pickIphone(listing, '', 18), null, 'iOS 18.6 is not older than iOS 18')
  assert.equal(safari.pickIphone(listing, 'iPhone 17 Pro', 26), null, 'a name asked for is not found on a newer iOS')
  assert.equal(safari.pickIphone(listing, 'iPhone 16 Pro', 26)?.udid, 'A')
  assert.equal(safari.pickIphone(listing, '', 0)?.udid, 'C', 'no bound asked')
})

test('safariVersion: Safari\'s own Version token, which on an iPhone is the iOS\'s; nothing where there is none', () => {
  assert.equal(safari.safariVersion(IOS18_UA), 18)
  assert.equal(safari.safariVersion(IOS26_UA), 26, 'iOS 26 still writes iPhone OS 18_7: only the Version token tells')
  assert.equal(safari.safariVersion('Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/141.0 Mobile/15E148 Safari/604.1'), null)
  assert.equal(safari.safariVersion(undefined), null)
  assert.equal(safari.safariVersion(null), null)
})

test('cutPage: the module ends at its middle and the page around it is whole; a page with no module is not cut', () => {
  const body = 'const city = { streets: [1, 2, 3], start() { return "<script>" } }; city.start()'
  const page = `<html><head><script id="boot-watchdog">w()</script></head><body><div id="root">splash</div><script type="module" crossorigin>${body}</script>\n  </body></html>`
  const cut = safari.cutPage(page)
  assert.ok(cut !== null)
  const half = body.slice(0, Math.floor(body.length / 2))
  assert.equal(cut, `<html><head><script id="boot-watchdog">w()</script></head><body><div id="root">splash</div><script type="module" crossorigin>${half}</script>\n  </body></html>`)
  assert.throws(() => new Script(half), SyntaxError, 'half a script is one no browser can read')
  assert.doesNotThrow(() => new Script(body), 'and the whole one was read')
  assert.equal(safari.cutPage('<html><body><script>classic()</script></body></html>'), null, 'no module')
  assert.equal(safari.cutPage('<html><body><script type="module">x</script></body></html>'), null, 'nothing to cut in half')
  assert.equal(safari.cutPage('<html><body><script type="module">never closed'), null)
  assert.equal(safari.cutPage(''), null)
})

test('serve with cut: every page goes out with its script cut off half way, on a host of its own; a page with no module is not found', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'safari-cut-'))
  try {
    const page = '<!doctype html><html><head><title>x</title></head><body><script type="module">start({ a: [1, 2, 3] })</script></body></html>'
    writeFileSync(join(dir, 'index.html'), page)
    writeFileSync(join(dir, 'plain.html'), '<!doctype html><title>no module</title>')
    writeFileSync(join(dir, 'sw.js'), 'self.x = 1')
    const whole = await safari.serve(dir, { record: true })
    const cut = await safari.serve(dir, { record: true, cut: true })
    try {
      const got = await (await fetch(`${cut.origin}/?debug`)).text()
      assert.equal(got, safari.withRecorder(safari.cutPage(page)!), 'cut, with the recorder in its head')
      assert.match(got, /<script type="module">start\(\{ a: <\/script>/, 'the module ends at its middle')
      assert.equal(await (await fetch(`${whole.origin}/?debug`)).text(), safari.withRecorder(page), 'the other host serves the page whole')
      assert.equal((await fetch(`${cut.origin}/plain.html`)).status, 404, 'a page with no module has nothing to cut: not served as if it were whole')
      assert.equal(await (await fetch(`${cut.origin}/sw.js`)).text(), 'self.x = 1', 'every other file byte for byte')
      const bare = await safari.serve(dir, { cut: true })
      try {
        assert.equal(await (await fetch(`${bare.origin}/`)).text(), safari.cutPage(page), 'without the recorder when none is asked')
      } finally {
        bare.server.close()
        bare.server.closeAllConnections?.()
      }
    } finally {
      for (const h of [whole, cut]) {
        h.server.close()
        h.server.closeAllConnections?.()
      }
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('isRunning: frames drawn and the crowd past where it stood, nothing less', () => {
  const state = (fps: unknown, crowdFrames: unknown) => ({ running: { fps, crowdFrames } })
  assert.equal(safari.isRunning(state(30, 12), 9), true)
  assert.equal(safari.isRunning(state(30, 9), 9), false, 'the crowd has not advanced')
  assert.equal(safari.isRunning(state(0, 40), 9), false, 'no frame drawn')
  assert.equal(safari.isRunning(state(null, 40)), false)
  assert.equal(safari.isRunning({ running: null }), false)
  assert.equal(safari.isRunning(null), false)
})

/** What the probe reports, shaped as PROBE fills it. */
const probe = (o: { gpu?: boolean; adapter?: boolean; worker?: boolean; computed?: boolean; ua?: string } = {}) => ({
  secure: true,
  userAgent: o.ua,
  gpu: o.gpu === false ? 'undefined' : 'object',
  adapter: o.gpu === false ? undefined : o.adapter === false ? null : { info: { vendor: 'apple' }, computed: o.computed !== false, features: [], limits: {}, lost: [] },
  worker: o.gpu === false ? { gpu: 'undefined' } : { gpu: 'object', adapter: o.adapter !== false, device: o.adapter !== false && o.worker !== false },
})
const IOS18_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1'
// The user agent of the real Safari 26.5 in the iOS Simulator (iphone.yml): its system token is frozen at 18_7.
const IOS26_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.5 Mobile/15E148 Safari/604.1'
const IPHONE_LINE = 'Crimson Noir: Agent City needs WebGPU, which an iPhone has from iOS 26 on. Chrome and the other browsers on an iPhone are built on Safari’s engine, so another browser does not add it. The crowd simulation runs as WGSL compute and has no WebGL path.'
const card = (kind: string, text: string) => ({ outcome: 'card', query: safari.VISITOR, ms: 4000, end: { card: { kind, text }, running: null, veil: null, bootDone: true, pageErrors: [] } })
const running = (errors: string[] = []) => ({ outcome: 'running', query: safari.VISITOR, ms: 60000, end: { card: null, veil: null, bootDone: true, pageErrors: [], running: { fps: 30, crowdFrames: 99, pedestrians: 8000, vehicles: 36, device: 'touch', gpu: {}, quality: {}, errors } } })
const failures = (v: Verdict[]) => v.filter((c) => !c.ok).map((c) => c.what)

test('expected: what the browser was given decides what the page owes', () => {
  assert.deepEqual([safari.expected('iphone', probe()).outcome, safari.expected('iphone', probe()).kind], ['running', null])
  assert.deepEqual([safari.expected('iphone', probe({ adapter: false })).outcome, safari.expected('iphone', probe({ adapter: false })).kind], ['card', 'no-adapter'])
  assert.deepEqual([safari.expected('mac', probe({ gpu: false })).outcome, safari.expected('mac', probe({ gpu: false })).kind], ['card', 'no-api'])
  assert.deepEqual([safari.expected('mac', probe({ worker: false })).outcome, safari.expected('mac', probe({ worker: false })).kind], ['card', 'worker-gpu'], 'WebGPU on the page and none in a worker is the worker card')
  assert.match(safari.expected('iphone', probe({ adapter: false })).why, /no adapter/)
})

test('judge: with a GPU the city must run, with no engine error and no page error', () => {
  assert.deepEqual(failures(safari.judge('iphone', probe(), running())), [])
  assert.equal(failures(safari.judge('iphone', probe(), running(['Sensing Failure: x']))).length, 1, 'an engine error fails it')
  const oops = running()
  ;(oops.end.pageErrors as string[]).push('TypeError: undefined is not an object')
  assert.equal(failures(safari.judge('iphone', probe(), oops)).length, 1, 'a script error on the page fails it')
  const cardWithGpu = failures(safari.judge('iphone', probe(), card('shader', 'The browser couldn’t build the city’s graphics')))
  assert.equal(cardWithGpu.length >= 1, true, 'a card where the browser has a working GPU is a failure, whatever the card')
  assert.equal(failures(safari.judge('mac', probe(), { outcome: 'timeout', query: 'x', ms: 420000, end: { card: null, running: null, veil: 'Starting', bootDone: false, pageErrors: [] } })).length >= 1, true)
})

test('judge: with no GPU the card must be the one for exactly that, and an iPhone is sent to no other browser', () => {
  const right = card('no-adapter', `No graphics adapter for WebGPU Safari has WebGPU but gave this page no GPU, which happens after a graphics reset or when memory is short. Close the tab, or close Safari in the App Switcher, and open the page again. If it keeps happening, restart the iPhone. ${IPHONE_LINE}`)
  assert.deepEqual(failures(safari.judge('iphone', probe({ adapter: false }), right)), [])
  // The card this check found on the live page before it was fixed: it opened its last line with Chrome.
  const old = card('no-adapter', 'No graphics adapter for WebGPU Safari has WebGPU but gave this page no GPU. Crimson Noir: Agent City needs WebGPU: a current Chrome, Edge or Brave on desktop or Android, or Safari 26 on iPhone, iPad and Mac.')
  assert.equal(failures(safari.judge('iphone', probe({ adapter: false }), old)).length >= 1, true, 'an iPhone told to use Chrome fails the check')
  assert.equal(failures(safari.judge('iphone', probe({ adapter: false }), card('other', `x ${IPHONE_LINE}`))).length >= 1, true, 'another card than the one the browser calls for')
  assert.equal(failures(safari.judge('iphone', probe({ adapter: false }), running())).length >= 1, true, 'a city that runs where the probe found no GPU means the probe is wrong: say so')
  // A Mac with no WebGPU at all (Safari on macOS 15): told what brings it, never that it is "turned off".
  const mac = card('no-api', 'Safari has no WebGPU on this Mac Safari turns WebGPU on from macOS 26; on an older macOS, Safari 26 and newer still come without it. Crimson Noir: Agent City needs WebGPU: on a Mac, Safari on macOS 26 or newer, or a current Chrome, Edge or Brave.')
  assert.deepEqual(failures(safari.judge('mac', probe({ gpu: false }), mac)), [])
  // The same card as an older Safari words it (Safari 17 or 18 on macOS 14 or 15): it too says macOS 26 brings WebGPU.
  const older = card('no-api', 'This Mac needs macOS 26 for Safari Safari 18 doesn’t turn WebGPU on; the Safari that comes with macOS 26 does. Update macOS in System Settings > General > Software Update, or open the page in a current Chrome, Edge or Brave.')
  assert.deepEqual(failures(safari.judge('mac', probe({ gpu: false }), older)), [])
  assert.equal(failures(safari.judge('mac', probe({ gpu: false }), card('no-api', 'WebGPU is turned off in Safari Safari 26 has WebGPU on unless something turned it off.'))).length >= 1, true)
  // The page's script must have run to the end either way: the watchdog's card is never the right one.
  const dead = card('no-adapter', right.end.card.text)
  ;(dead.end as { bootDone: boolean }).bootDone = false
  assert.equal(failures(safari.judge('iphone', probe({ adapter: false }), dead)).length >= 1, true)
})

test('judge: a Safari before iOS 26 must be told first that the iPhone needs iOS 26, then where the update is and what an iPhone too old for it can do', () => {
  const UPDATE = 'Update in Settings > General > Software Update (iOS 26 runs on iPhone 11, iPhone SE (2nd generation) and newer), then open the page again.'
  const STEP = 'If Software Update offers no iOS 26, this iPhone cannot get it: open the page on a newer iPhone or iPad, or on a computer.'
  const OLD = `This iPhone needs iOS 26 Safari 18 doesn’t turn WebGPU on; the Safari that comes with iOS 26 does. ${UPDATE} ${STEP}`
  const old = probe({ gpu: false, ua: IOS18_UA })
  const right = safari.judge('iphone', old, card('no-api', `${OLD} Restart Open the console ${IPHONE_LINE} Details`))
  assert.deepEqual(failures(right), [])
  assert.equal(right.length, 5, 'the card, no other browser, the lead, the script run to its end, no page error')
  assert.match(right[2].what, /an iPhone before iOS 26 is told first that it needs iOS 26/)
  // Each of the three things the card owes, taken away or cut short in turn, fails that one check and no other.
  const LEAD = 'an iPhone before iOS 26 is told first that it needs iOS 26, then where the update is and what an iPhone too old for it can do'
  for (const [what, text] of [
    ['a card that opens with anything else', `No WebGPU in this browser on this iPhone ${OLD.replace('This iPhone needs iOS 26 ', '')} ${IPHONE_LINE}`],
    ['no word of where the update is', `${OLD.replace(`${UPDATE} `, '')} ${IPHONE_LINE}`],
    ['the update with no word of which iPhones get it', `${OLD.replace(UPDATE, 'Update in Settings > General > Software Update, then open the page again.')} ${IPHONE_LINE}`],
    ['the update with no way back to the page', `${OLD.replace(UPDATE, 'Update in Settings > General > Software Update (iOS 26 runs on iPhone 11, iPhone SE (2nd generation) and newer).')} ${IPHONE_LINE}`],
    ['no word for an iPhone the update never reaches', `${OLD.replace(` ${STEP}`, '')} ${IPHONE_LINE}`],
    ['that word with no way on', `${OLD.replace(STEP, 'If Software Update offers no iOS 26, this iPhone cannot get it.')} ${IPHONE_LINE}`],
    ['that word with somewhere else to go', `${OLD.replace(STEP, 'If Software Update offers no iOS 26, this iPhone cannot get it: open the page later.')} ${IPHONE_LINE}`],
    ['the headline somewhere after the start', `Something else. ${OLD} ${IPHONE_LINE}`],
  ] as const) {
    assert.deepEqual(failures(safari.judge('iphone', old, card('no-api', text))).map((w) => w.replace(/^.*?: /, '')), [LEAD], what)
  }
  // The home-screen app is told to open the app again: that passes as the page does.
  assert.deepEqual(failures(safari.judge('iphone', old, card('no-api', `${OLD.replace('then open the page again', 'then open the app again')} ${IPHONE_LINE}`))), [])
  // An iPad's own words pass for an iPad, and not for the iPhone the Simulator drives; nor do words that mix the two.
  const IPAD_LINE = 'Crimson Noir: Agent City needs WebGPU, which an iPad has from iPadOS 26 on. Chrome and the other browsers on an iPad are built on Safari’s engine, so another browser does not add it.'
  const ipad = `This iPad needs iPadOS 26 Safari 17 doesn’t turn WebGPU on; the Safari that comes with iPadOS 26 does. Update in Settings > General > Software Update, then open the page again. If Software Update offers no iPadOS 26, this iPad cannot get it: open the page on a newer iPad or iPhone, or on a computer. ${IPAD_LINE}`
  assert.deepEqual(failures(safari.judge('iphone', probe({ gpu: false, ua: IOS18_UA.replace('iPhone; CPU iPhone OS', 'iPad; CPU OS') }), card('no-api', ipad))), [])
  assert.deepEqual(failures(safari.judge('iphone', old, card('no-api', ipad))).map((w) => w.replace(/^.*?: /, '')), ['the card sends an iPhone to no other browser, and says what brings WebGPU', LEAD], 'an iPad’s words for an iPhone')
  assert.deepEqual(failures(safari.judge('iphone', old, card('no-api', `${OLD.replace('This iPhone needs iOS 26', 'This iPhone needs iPadOS 26')} ${IPHONE_LINE}`))).map((w) => w.replace(/^.*?: /, '')), [LEAD], 'words that mix the two')
  assert.equal(safari.deviceSays(IOS18_UA).device, 'iPhone')
  assert.equal(safari.deviceSays(undefined).device, 'iPhone', 'the Simulator’s devices are iPhones')
  assert.equal(safari.deviceSays('Mozilla/5.0 (iPad; CPU OS 17_7 like Mac OS X)').device, 'iPad')
  // A Safari of 26 or newer with no WebGPU is not an old iPhone (Lockdown Mode turns WebGPU off): its card is not asked
  // for those words, and neither is a browser that states no version.
  const off = `WebGPU is turned off in Safari Safari has WebGPU on from iOS 26 unless something turned it off. ${IPHONE_LINE}`
  for (const ua of [IOS26_UA, undefined]) {
    const v = safari.judge('iphone', probe({ gpu: false, ua }), card('no-api', off))
    assert.deepEqual(failures(v), [])
    assert.equal(v.length, 4, 'no check of the lead')
  }
  // An old Safari with WebGPU and no adapter owes the no-adapter card, not the lead: the lead is asked of no-api only.
  const noAdapter = safari.judge('iphone', probe({ adapter: false, ua: IOS18_UA }), card('no-adapter', `No graphics adapter for WebGPU Safari has WebGPU but gave this page no GPU. ${IPHONE_LINE}`))
  assert.deepEqual([noAdapter.length, failures(noAdapter).length], [4, 0])
  // An old Safari that got the watchdog's card, its script not run, fails twice: not the page's own card, and the
  // page's script did not run.
  const dead = card('page', `${OLD} ${IPHONE_LINE}`)
  ;(dead.end as { bootDone: boolean }).bootDone = false
  assert.deepEqual(failures(safari.judge('iphone', old, dead)).map((w) => w.replace(/^.*?: /, '').slice(0, 24)), ['the no-api card, since t', 'the page’s script ran to'])
})

test('judgeCut: a page whose script is cut off is left with the watchdog\'s card, Restart on it, an iPhone sent nowhere else, and an old iPhone told first what it needs', () => {
  const DOG = 'This iPhone needs iOS 26 Crimson Noir: Agent City needs WebGPU, which an iPhone has from iOS 26 on. Chrome and the other browsers on an iPhone are built on Safari’s engine, so another browser does not add it. Update in Settings > General > Software Update (iOS 26 runs on iPhone 11, iPhone SE (2nd generation) and newer), then open the page again. If Software Update offers no iOS 26, this iPhone cannot get it: open the page on a newer iPhone or iPad, or on a computer. This browser could not read the page’s script: it is older than Crimson Noir: Agent City needs, or the download was cut off. Restart SyntaxError: Unexpected end of script · build 1.0.0 · Mozilla/5.0'
  const PLAIN = 'Crimson Noir: Agent City couldn’t start This browser could not read the page’s script: it is older than Crimson Noir: Agent City needs, or the download was cut off. Restart to load it again. If it happens again, update the browser (on an iPhone or iPad: Settings > General > Software Update). Restart SyntaxError: Unexpected end of script · build 1.0.0 · Mozilla/5.0'
  const cut = (text: string | null, o: { kind?: string; bootDone?: boolean; buttons?: string[] } = {}) => ({ query: safari.VISITOR, ms: 3000, end: { card: text === null ? null : { kind: o.kind ?? 'page', text, buttons: o.buttons ?? ['Restart'] }, bootDone: o.bootDone ?? false, veil: '', body: null } })
  const old = { userAgent: IOS18_UA }
  const now = { userAgent: IOS26_UA }
  // An iPhone before iOS 26: four checks, the last being the lead.
  const right = safari.judgeCut('iphone', old, cut(DOG))
  assert.deepEqual(failures(right), [])
  assert.equal(right.length, 4)
  assert.equal(right.every((c) => c.unjudged === false), true, 'nothing of this page is ever left unjudged')
  // The home-screen app's card (open the app again, and Lockdown Mode where nothing told the version) passes too.
  assert.deepEqual(failures(safari.judgeCut('iphone', old, cut(DOG.replace('open the page again', 'open the app again').replace(' This browser', ' Already on iOS 26? Lockdown Mode turns WebGPU off: Settings > Privacy & Security > Lockdown Mode. This browser')))), [])
  // The watchdog's general card is right for an iPhone on iOS 26, and wrong for one before it.
  assert.deepEqual(failures(safari.judgeCut('iphone', now, cut(PLAIN))), [])
  assert.equal(safari.judgeCut('iphone', now, cut(PLAIN)).length, 3)
  assert.deepEqual(failures(safari.judgeCut('iphone', old, cut(PLAIN))).map((w) => w.slice(0, 44)), ['the cut page: an iPhone before iOS 26 is tol'])
  // A browser that states no version is not asked for the lead.
  const unstated = safari.judgeCut('iphone', {}, cut(PLAIN))
  assert.deepEqual([unstated.length, failures(unstated).length], [3, 0])
  // The lead needs the line on what brings WebGPU too, the headline first, each step whole, and an iPhone's words.
  assert.equal(failures(safari.judgeCut('iphone', old, cut(DOG.replace('Chrome and the other browsers on an iPhone are built on Safari’s engine, so another browser does not add it. ', '')))).length, 1)
  assert.equal(failures(safari.judgeCut('iphone', old, cut(`Crimson Noir: Agent City couldn’t start ${DOG}`))).length, 1)
  assert.equal(failures(safari.judgeCut('iphone', old, cut(DOG.replace(': open the page on a newer iPhone or iPad, or on a computer.', '.')))).length, 1)
  assert.equal(failures(safari.judgeCut('iphone', old, cut(DOG.replace(/iPhone/g, 'iPad').replace(/iOS/g, 'iPadOS')))).length, 1, 'an iPad’s words for an iPhone')
  // No card at all, a card that is not the watchdog's, or a page whose script ran after all: failed at once, alone.
  for (const [what, page] of [
    ['no card', cut(null)],
    ['the recovery card, which only the page\'s script draws', cut(DOG, { kind: 'no-api' })],
    ['a page that started', cut(DOG, { bootDone: true })],
  ] as const) {
    const v = safari.judgeCut('iphone', old, page)
    assert.deepEqual([v.length, failures(v).length], [1, 1], what)
    assert.match(v[0].what, /the watchdog’s card is up, the page’s script not run/)
  }
  assert.match(safari.judgeCut('iphone', old, cut(null))[0].detail, /^no card after 3 s: /)
  // Restart is the card's one way on, as a button: the general card's sentence "Restart to load it again." is not it.
  assert.deepEqual(failures(safari.judgeCut('iphone', now, cut(PLAIN, { buttons: [] }))), ['the cut page: the card has Restart'])
  assert.deepEqual(failures(safari.judgeCut('iphone', now, cut(PLAIN, { buttons: ['Again'] }))), ['the cut page: the card has Restart'])
  assert.deepEqual(failures(safari.judgeCut('iphone', now, { query: 'x', ms: 3000, end: { card: { kind: 'page', text: PLAIN }, bootDone: false } })), ['the cut page: the card has Restart'], 'a card read with no buttons at all')
  // A card that names another browser to an iPhone fails.
  assert.equal(failures(safari.judgeCut('iphone', now, cut(`${PLAIN} The city also needs WebGPU: a current Chrome, Edge or Brave, or Safari on macOS 26 or newer.`))).length, 1)
  // On a Mac the card and Restart are all that is asked: its general line may name the browsers a Mac does have.
  const mac = safari.judgeCut('mac', { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Safari/605.1.15' }, cut(`${PLAIN} The city also needs WebGPU: a current Chrome, Edge or Brave, or Safari on macOS 26 or newer.`))
  assert.deepEqual([mac.length, failures(mac).length], [2, 0])
  // STATE reads the card's buttons by their own words.
  assert.match(safari.STATE, /buttons: \[\.\.\.card\.querySelectorAll\('button'\)\]\.map\(\(b\) => text\(b\)\)/)
})

test('withRecorder: the recorder is the first script of the page, the tracer comes after it only when asked, and both are scripts that parse', () => {
  const page = '<!doctype html><html lang="en"><head data-x="1"><meta charset="utf-8"><script>window.first = 1</script></head><body></body></html>'
  const plain = safari.withRecorder(page)
  assert.equal(plain, page.replace('<head data-x="1">', `<head data-x="1">${safari.RECORDER}`))
  assert.ok(!plain.includes('__safariTrace__'), 'no tracer unless asked')
  const traced = safari.withRecorder(page, true)
  assert.equal(traced, page.replace('<head data-x="1">', `<head data-x="1">${safari.RECORDER}${safari.TRACE}`))
  assert.ok(traced.indexOf('__SAFARI__') < traced.indexOf('window.first = 1'), 'ahead of the page\'s own scripts')
  assert.equal(safari.withRecorder('<p>no head</p>', true), `${safari.RECORDER}${safari.TRACE}<p>no head</p>`)
  // Each is one <script> whose body is JavaScript: a stray newline inside a quoted string once made the tracer a
  // syntax error, and a script that does not parse records nothing and says nothing.
  for (const [name, script] of [['recorder', safari.RECORDER], ['tracer', safari.TRACE]] as const) {
    const body = /^<script>([\s\S]*)<\/script>$/.exec(script)
    assert.ok(body, `${name} is one script element`)
    assert.ok(!body[1]!.includes('</script'), `${name} does not end its own element early`)
    assert.doesNotThrow(() => new Function(body[1]!), `${name} parses`)
  }
})

test('the tracer: in a page with a device, it notes the calls, an error caught in a scope, a shader the compiler refused, and the loss', async () => {
  // A stand-in for the WebGPU classes the tracer wraps, enough to run it without a browser.
  const lostResolve: Array<(l: { reason: string; message: string }) => void> = []
  class GPUDevice extends EventTarget {
    label = 'page'
    lost = new Promise<{ reason: string; message: string }>((r) => lostResolve.push(r))
    createShaderModule(_d: unknown) { return { getCompilationInfo: () => Promise.resolve({ messages: [{ type: 'error', lineNum: 7, message: 'unresolved value' }, { type: 'warning', lineNum: 1, message: 'w' }] }) } }
    createBuffer(_d: unknown) { return {} }
    pushErrorScope(_f: string) {}
    popErrorScope() { return Promise.resolve({ message: 'a pipeline was refused' }) }
  }
  class GPUAdapter { requestDevice(_d?: unknown) { return Promise.resolve(new GPUDevice()) } }
  class GPURenderPassEncoder { label = ''; draw(..._a: number[]) {} }
  class GPUQueue { label = ''; submit(_l: unknown[]) {}; writeBuffer(..._a: unknown[]) {} }
  const body = /^<script>([\s\S]*)<\/script>$/.exec(safari.TRACE)![1]!
  const window: Record<string, unknown> = { GPUDevice, GPUAdapter, GPURenderPassEncoder, GPUQueue, Worker: class {} }
  // The tracer keeps a timer running to know when its thread was last free: here it gets one that never fires, so
  // the test's process is free to end.
  const timers: number[] = []
  new Function('window', 'globalThis', 'self', 'URL', 'Blob', 'Map', 'setInterval', 'location', body)(window, window, window, { createObjectURL: () => 'blob:x' }, Blob, Map, (_f: () => void, ms: number) => { timers.push(ms); return 0 }, { search: '?debug&onboarding=0' })
  assert.deepEqual(timers, [20], 'one timer, the one that marks the thread free: no canvas is held unless the address asks')
  const gpu = (window.__SAFARI__ as { gpu: { calls: string[]; key: string[]; lost: string[]; errors: string[]; total: number; frozen: boolean } }).gpu
  const device = await new GPUAdapter().requestDevice({ label: 'page' })
  device.createShaderModule({ label: 'fragment', code: 'x'.repeat(90) })
  device.createBuffer({ size: 64, usage: 8 })
  device.pushErrorScope('validation')
  await device.popErrorScope()
  new GPUQueue().writeBuffer({}, 0, new Uint8Array(4))
  new GPURenderPassEncoder().draw(3, 2_000_000_000)
  new GPUQueue().submit([{}])
  await new Promise((r) => setTimeout(r, 0))
  const calls = gpu.calls.map((c) => c.replace(/^\d+ /, ''))
  assert.deepEqual(calls.filter((c) => /^RenderPassEncoder\.draw|^Queue\.submit|^Device\.createBuffer/.test(c)), ['Device.createBuffer[page] {"size":64,"usage":8}', 'RenderPassEncoder.draw [3,2000000000]', 'Queue.submit 1'])
  assert.ok(calls.some((c) => c.startsWith('Device.createShaderModule[page] {"label":"fragment","chars":90}')), calls.join(' | '))
  assert.ok(calls.some((c) => c.startsWith('Queue.writeBuffer')), 'every call is in the short list')
  assert.ok(!gpu.key.some((c) => /Queue\.writeBuffer|pushErrorScope|popErrorScope/.test(c)), 'the long list keeps only what can end a device')
  assert.ok(gpu.key.some((c) => /RenderPassEncoder\.draw \[3,2000000000\]/.test(c)))
  assert.ok(gpu.errors.some((e) => /device page, caught in a scope: a pipeline was refused/.test(e)), gpu.errors.join(' | '))
  assert.ok(gpu.errors.some((e) => /shader fragment \(90 chars\), line 7: unresolved value/.test(e)), gpu.errors.join(' | '))
  assert.equal(gpu.errors.some((e) => /: w$/.test(e)), false, 'a warning is not an error')
  const before = gpu.calls.length
  lostResolve[0]!({ reason: 'unknown', message: '' })
  await new Promise((r) => setTimeout(r, 0))
  assert.equal(gpu.lost.length, 1)
  assert.match(gpu.lost[0]!, /^\d+ device page lost: reason unknown, message "" \(heard now; this thread was last free at \d+\)$/)
  new GPUQueue().submit([{}])
  assert.equal(gpu.calls.length, before, 'the list is frozen at the loss: it ends with what came before')
  assert.equal(gpu.frozen, true)
})

test('the tracer: a worker started from a Blob runs the tracer first, and its notes come back over its own postMessage, off the listeners of the page', () => {
  const body = /^<script>([\s\S]*)<\/script>$/.exec(safari.TRACE)![1]!
  class FakeBlob { size = 10; type = 'text/javascript'; parts: unknown[]; constructor(parts: unknown[]) { this.parts = parts } }
  const listeners: Record<string, Array<(e: unknown) => void>> = {}
  const started: string[] = []
  class FakeWorker {
    constructor(url: string) { started.push(url) }
    addEventListener(type: string, f: (e: unknown) => void) { (listeners[type] ??= []).push(f) }
  }
  const blobs: FakeBlob[] = []
  const urls = { createObjectURL: (b: FakeBlob) => { blobs.push(b); return `blob:${blobs.length}` } }
  const window: Record<string, unknown> = { Worker: FakeWorker }
  new Function('window', 'globalThis', 'self', 'URL', 'Blob', 'Map', 'setInterval', 'location', body)(window, window, window, urls, FakeBlob, Map, () => 0, { search: '' })
  const gpu = (window.__SAFARI__ as { gpu: { key: string[]; worker: string[]; lost: string[]; errors: string[]; workers: number } }).gpu
  const Started = window.Worker as new (url: string) => FakeWorker
  const worker = new Started(urls.createObjectURL(new FakeBlob(['postMessage({ t: "ready" })'])))
  assert.ok(worker instanceof FakeWorker, 'the page is handed a worker as before')
  assert.equal(gpu.workers, 1)
  assert.deepEqual(started, ['blob:2'], 'started from a second Blob: the tracer, then the worker as it was')
  const [prelude, source] = blobs[1]!.parts as [string, FakeBlob]
  assert.equal(source, blobs[0], 'the worker as it was, untouched')
  // The part in front is a script of its own, and in a worker it says it runs and notes that worker's WebGPU calls.
  assert.doesNotThrow(() => new Function(prelude), 'the part in front parses')
  const posted: Array<{ __safariTrace__: string; text: string }> = []
  class GPUQueue { label = ''; submit(_l: unknown[]) {} }
  const scope = { postMessage: (m: { __safariTrace__: string; text: string }) => { posted.push(m) }, navigator: { gpu: {} }, GPUQueue }
  new Function('self', 'globalThis', 'setInterval', prelude)(scope, scope, () => 0)
  new GPUQueue().submit([{}])
  assert.deepEqual(posted.map((m) => m.__safariTrace__), ['call', 'call'])
  assert.match(posted[0]!.text, /^\d+ this worker runs \(WebGPU in it: object\)$/)
  assert.match(posted[1]!.text, /^\d+ Queue\.submit 1$/)
  // Back on the page: a note is kept and stopped there; anything else of the worker's goes on to the page untouched.
  let stopped = 0
  const event = (data: unknown) => ({ data, stopImmediatePropagation: () => { stopped++ } })
  listeners.message![0]!(event(posted[1]))
  listeners.message![0]!(event({ t: 'ready' }))
  listeners.message![0]!(event({ __safariTrace__: 'lost', text: '9 device physics-realm crowd lost: reason unknown, message ""' }))
  listeners.error![0]!({ message: 'out of memory' })
  assert.equal(stopped, 2, 'only the notes are taken off')
  assert.equal(gpu.worker.length, 1)
  assert.match(gpu.worker[0]!, /^\d+ Queue\.submit 1$/)
  assert.ok(gpu.key.some((c) => /^worker: \d+ Queue\.submit 1$/.test(c)))
  assert.ok(gpu.key.some((c) => /^\d+ a worker is started \(10 bytes\)$/.test(c)))
  assert.deepEqual(gpu.lost, ['worker: 9 device physics-realm crowd lost: reason unknown, message ""'])
  assert.ok(gpu.errors.some((e) => /^\d+ a worker failed: out of memory$/.test(e)), gpu.errors.join(' | '))
})

test('crashDigest and logDigest: a crash report is told in a few lines; the log gives each kind of line about the GPU process once, the first one first', () => {
  const head = { app_name: 'com.apple.WebKit.GPU', app_version: '21625.1.2', bug_type: '309', timestamp: '2026-11-21 23:40:01.00 +0000' }
  const report = {
    procName: 'com.apple.WebKit.GPU', captureTime: '2026-11-21 23:40:00.1234 +0000',
    exception: { type: 'EXC_BREAKPOINT', signal: 'SIGTRAP', codes: '0x0000000000000001, 0x00000001a0b0c0d0' },
    termination: { namespace: 'SIGNAL', indicator: 'Trace/BPT trap: 5', byProc: 'exc handler' },
    asi: { 'libsystem_c.dylib': ['abort() called'] },
    faultingThread: 1,
    threads: [
      { frames: [{ imageIndex: 0, symbol: 'mach_msg', symbolLocation: 8, imageOffset: 100 }] },
      { triggered: true, queue: 'com.apple.main-thread', frames: [{ imageIndex: 1, symbol: 'WebGPU::Queue::commitMTLCommandBuffer', symbolLocation: 512, imageOffset: 7 }, { imageIndex: 1, imageOffset: 4096 }, { imageIndex: 0, symbol: 'start', imageOffset: 9 }] },
    ],
    usedImages: [{ name: 'dyld' }, { name: 'WebGPU' }],
  }
  const lines = safari.crashDigest(`${JSON.stringify(head)}\n${JSON.stringify(report, null, 2)}`, 2)
  assert.deepEqual(lines, [
    'com.apple.WebKit.GPU 21625.1.2 at 2026-11-21 23:40:00.1234 +0000: EXC_BREAKPOINT, SIGTRAP, 0x0000000000000001, 0x00000001a0b0c0d0',
    'ended: SIGNAL, Trace/BPT trap: 5, by exc handler',
    'libsystem_c.dylib: abort() called',
    'the thread that ended it (com.apple.main-thread):',
    '  WebGPU  WebGPU::Queue::commitMTLCommandBuffer + 512',
    '  WebGPU  +4096',
  ])
  assert.match(safari.crashDigest('not a report at all')[0]!, /^a report that does not parse: not a report at all$/)
  assert.deepEqual(safari.crashDigest(`${JSON.stringify({ app_name: 'Safari', bug_type: '298' })}\n{}`), ['Safari  at ?: report type 298'])
  // The log: each kind of line once, in the order it first came, so the cause leads and its echoes are counted.
  const log = [
    'Timestamp               Ty Process[PID:TID]',
    '2026-11-21 23:28:15.700 E  com.apple.WebKit.GPU[7669:71ff] (Metal) Execution of the command buffer was aborted due to an error during execution. Caused GPU Timeout Error (00000002:kIOGPUCommandBufferCallbackErrorTimeout)',
    '2026-11-21 23:28:15.701 Df com.apple.WebKit.GPU[7669:1a2b] [com.apple.CoreAnalytics:client] an unrelated line',
    '2026-11-21 23:28:25.831 E  com.apple.WebKit.GPU[7669:71ff] (Metal) Execution of the command buffer was aborted due to an error during execution. Ignored (for causing prior/excessive GPU errors) (00000004:kIOGPUCommandBufferCallbackErrorSubmissionsIgnored)',
    '2026-11-21 23:28:25.832 F  com.apple.WebKit.GPU[7669:71fd] (AppleParavirtGPUMetalIOGPUFamily) -[AppleParavirtTexture setupHostResourceInfo]: Info Command Buffer failed NSUnderlyingError=0xad8c992f0',
    '2026-11-21 23:28:25.836 E  com.apple.WebKit.GPU[7669:66af] (Metal) Execution of the command buffer was aborted due to an error during execution. Ignored (for causing prior/excessive GPU errors) (00000004:kIOGPUCommandBufferCallbackErrorSubmissionsIgnored)',
    '2026-11-21 23:28:25.837 F  com.apple.WebKit.GPU[7669:71fd] (AppleParavirtGPUMetalIOGPUFamily) -[AppleParavirtTexture setupHostResourceInfo]: Info Command Buffer failed NSUnderlyingError=0xad8c99111',
    '2026-11-21 23:28:26.000 E  Safari[400:9f] [com.apple.WebKit:Process] 0x1 - GPUProcessProxy::gpuProcessExited: reason=IdleExit',
    "2026-11-21 23:28:49.460 Df log[10137:7f0f] [com.apple.log:] log run noninteractively, args: 'log' 'show' '--predicate' 'eventMessage CONTAINS \"GPUProcess\"'",
  ].join('\n')
  assert.deepEqual(safari.logDigest(log), [
    '23:28:15.700 com.apple.WebKit.GPU[7669] E (Metal) Execution of the command buffer was aborted due to an error during execution. Caused GPU Timeout Error (00000002:kIOGPUCommandBufferCallbackErrorTimeout)',
    '23:28:25.831 com.apple.WebKit.GPU[7669] E (Metal) Execution of the command buffer was aborted due to an error during execution. Ignored (for causing prior/excessive GPU errors) (00000004:kIOGPUCommandBufferCallbackErrorSubmissionsIgnored) (2 times, to 23:28:25.836)',
    '23:28:25.832 com.apple.WebKit.GPU[7669] F (AppleParavirtGPUMetalIOGPUFamily) -[AppleParavirtTexture setupHostResourceInfo]: Info Command Buffer failed NSUnderlyingError=0x.. (2 times, to 23:28:25.837)',
    '23:28:26.000 Safari[400] E [com.apple.WebKit:Process] 0x.. - GPUProcessProxy::gpuProcessExited: reason=IdleExit',
  ])
  assert.deepEqual(safari.logDigest(Array.from({ length: 9 }, (_, i) => `2026-11-21 23:28:0${i}.000 E  kernel[0:1] gpu fault number ${i}`).join('\n'), 3), ['23:28:00.000 kernel[0] E gpu fault number 0', '23:28:01.000 kernel[0] E gpu fault number 1', '23:28:02.000 kernel[0] E gpu fault number 2', 'and 6 more kinds of line'])
})

/** The Mac's kernel on a virtual GPU that hung, as `log show --style compact` prints it (the run of 2026-11-21). */
const KERNEL = [
  '2026-11-21 23:39:31.446 E  com.apple.WebKit.GPU[4787:6f2c] [com.apple.Metal:Metal Compiler Warning] Warning: <private>',
  '2026-11-21 23:39:43.767 F  kernel[0:1a2b] (IOGPUFamily) void IOGPUScheduler::signalHardwareError(eRestartRequest, int32_t): GPURestartSignaled stampIdx=12 type=1 prevType=0 numStamps=32',
  '2026-11-21 23:39:43.767 F  kernel[0:1a2b] (IOGPUFamily) GPU hang: AppleParavirtGPU HardwareDiagnosisReport (BEGIN)',
  '2026-11-21 23:39:43.768 F  kernel[0:1a2b] (IOGPUFamily) void IOGPUCommandQueue::retireCommandBuffer(IOGPUEventFence *): Deny submissions/ignore app[com.apple.WebKit] with 2 GPURestarts in 552 submissions.',
  '2026-11-21 23:39:43.773 F  kernel[0:1a2b] (IOGPUFamily) void IOGPUScheduler::signalHardwareError(eRestartRequest, int32_t): GPURestartSignaled stampIdx=1 type=1 prevType=0 numStamps=32',
  '2026-11-21 23:39:43.775 F  kernel[0:1a2b] (IOGPUFamily) GPU hang: AppleParavirtGPU HardwareDiagnosisReport (BEGIN)',
].join('\n')

test('hangOf: the kernel\'s own word that a GPU hung, when, which GPU, and whom it then refused; no such word is no hang', () => {
  const hang = safari.hangOf(KERNEL)
  assert.ok(hang)
  assert.equal(hang.at, '2026-11-21 23:39:43.767')
  assert.equal(hang.atMs, new Date(2026, 10, 21, 23, 39, 43, 767).getTime())
  assert.equal(hang.restarts, 2)
  assert.equal(hang.gpu, 'AppleParavirtGPU')
  assert.equal(hang.refused, 'com.apple.WebKit')
  assert.equal(safari.hangWords(hang), 'this Mac\'s kernel found its GPU (AppleParavirtGPU) hung at 23:39:43.767 and signalled 2 restarts of it, then took no more GPU work from com.apple.WebKit')
  // The restarts alone are a hang, with no GPU named; the first line of them is when.
  const bare = safari.hangOf(KERNEL.split('\n').filter((l) => /GPURestartSignaled/.test(l)).join('\n'))
  assert.deepEqual([bare?.restarts, bare?.gpu, bare?.refused], [2, null, null])
  // Not a hang: an empty log, the GPU process's own complaints, a lost device nobody in the kernel wrote of, and
  // the same words from any process but the kernel.
  assert.equal(safari.hangOf(''), null)
  assert.equal(safari.hangOf(KERNEL.split('\n')[0]!), null)
  assert.equal(safari.hangOf('2026-11-21 23:39:43.768 E  com.apple.WebKit.GPU[4787:6f2c] (Metal) Execution of the command buffer was aborted due to an error during execution. Caused GPU Hang Error (00000003:kIOGPUCommandBufferCallbackErrorHang)'), null)
  assert.equal(safari.hangOf(KERNEL.replace(/kernel\[0:1a2b\]/g, 'Safari[4592:1a2b]')), null)
  // What `log show --start` and `--end` take: this machine's own time, to the second.
  assert.equal(safari.stamp(new Date(2026, 10, 21, 23, 9, 3, 999).getTime()), '2026-11-21 23:09:03')
})

/**
 * The same kernel on the hang's second shape (the run of 2026-12-20, pull request 219): a command times out, and the
 * progress timer begins a restart of the GPU, the same line 37,968 times in three and a half minutes. Nothing is
 * signalled and nobody is refused, and Safari stops answering its driver. Rebuilt from that job's digest of the log,
 * which prints each kind of line once with its count: the messages are the run's own, and the time of the second
 * restart stands in for one the digest did not print.
 */
const KERNEL_TIMED_OUT = [
  '2026-12-20 03:49:11.320 F  kernel[0:1a2b] (IOGPUFamily) virtual void IOGPUScheduler::progressTimerCheckInterrupt(): command timeout detected - GPU start time 222889 ms, now 232891 ms, priority=0',
  '2026-12-20 03:49:11.320 F  kernel[0:1a2b] (IOGPUFamily) virtual void IOGPUScheduler::progressTimerCheckInterrupt(): GPURestartBegin stamp[idx:12, 286208] type=2',
  '2026-12-20 03:49:11.320 F  kernel[0:1a2b] (IOGPUFamily) GPU hang: AppleParavirtGPU HardwareDiagnosisReport (BEGIN)',
  '2026-12-20 03:49:11.320 Df kernel[0:1a2b] (IOGPUFamily) Trying to restart GPU (Undefined)...',
  '2026-12-20 03:49:11.321 F  kernel[0:1a2b] (IOGPUFamily) virtual void IOGPUScheduler::progressTimerCheckInterrupt(): GPURestartEnd stamp[idx:12, 286208] type=0',
  '2026-12-20 03:49:11.326 F  kernel[0:1a2b] (IOGPUFamily) virtual void IOGPUScheduler::progressTimerCheckInterrupt(): GPURestartBegin stamp[idx:12, 286208] type=2',
  '2026-12-20 03:49:11.326 F  kernel[0:1a2b] (IOGPUFamily) GPU hang: AppleParavirtGPU HardwareDiagnosisReport (BEGIN)',
].join('\n')

test('hangOf: a command that timed out and the restarts the progress timer then began are a hang too, with nothing signalled and nobody refused', () => {
  const hang = safari.hangOf(KERNEL_TIMED_OUT)
  assert.ok(hang)
  assert.deepEqual([hang.at, hang.restarts, hang.begun, hang.gpu, hang.refused], ['2026-12-20 03:49:11.320', 0, 2, 'AppleParavirtGPU', null])
  assert.equal(hang.atMs, new Date(2026, 11, 20, 3, 49, 11, 320).getTime())
  assert.equal(safari.hangWords(hang), 'this Mac\'s kernel found its GPU (AppleParavirtGPU) hung at 03:49:11.320 and began 2 restarts of it after a command that timed out')
  // What the first reading of the log asks for is the one line a restart leaves: a hang by itself, no GPU named yet.
  const bare = safari.hangOf(KERNEL_TIMED_OUT.split('\n').filter((l) => /GPURestartBegin/.test(l)).join('\n'))
  assert.deepEqual([bare?.at, bare?.restarts, bare?.begun, bare?.gpu], ['2026-12-20 03:49:11.320', 0, 2, null])
  assert.equal(safari.hangWords({ ...bare!, begun: 1 }), 'this Mac\'s kernel found its GPU hung at 03:49:11.320 and began 1 restart of it after a command that timed out')
  // Not a hang: a command that timed out with no restart begun, and the same lines from any process but the kernel.
  assert.equal(safari.hangOf(KERNEL_TIMED_OUT.split('\n')[0]!), null)
  assert.equal(safari.hangOf(KERNEL_TIMED_OUT.replace(/kernel\[0:1a2b\]/g, 'Safari[4592:1a2b]')), null)
  // The first shape begins restarts too, from another function, one per restart it signalled: those are not counted
  // a second time, and its words are what they were.
  const first = safari.hangOf(`${KERNEL}\n2026-11-21 23:39:43.768 F  kernel[0:1a2b] (IOGPUFamily) void IOGPUScheduler::hardware_error_interrupt(IOInterruptEventSource *, int): GPURestartBegin stampIdx=12 type=1`)
  assert.deepEqual([first?.restarts, first?.begun], [2, 0])
  assert.equal(safari.hangWords(first!), safari.hangWords(safari.hangOf(KERNEL)!))
  // Both shapes in one log are told as both.
  assert.equal(safari.hangWords(safari.hangOf(`${KERNEL}\n${KERNEL_TIMED_OUT}`)!), 'this Mac\'s kernel found its GPU (AppleParavirtGPU) hung at 23:39:43.767 and signalled 2 restarts of it and began 2 restarts of it after a command that timed out, then took no more GPU work from com.apple.WebKit')
})

test('placed: a moment is put among the run\'s own spans: during one, between two, before or after them all', () => {
  const spans = [{ name: 'idle', from: 100, to: 200 }, { name: 'besideWorker', from: 205, to: 300 }, { name: 'the city', from: 900, to: 1500 }]
  assert.equal(safari.placed(100, spans), 'during idle')
  assert.equal(safari.placed(250, [...spans].reverse()), 'during besideWorker')
  assert.equal(safari.placed(202, spans), 'between idle and besideWorker')
  assert.equal(safari.placed(600, spans), 'between besideWorker and the city')
  assert.equal(safari.placed(50, spans), 'before idle')
  assert.equal(safari.placed(1600, spans), 'after the city')
  assert.equal(safari.placed(5, []), 'at no known moment of the run')
  assert.equal(safari.placed(5, [{ name: 'never ended', from: 1, to: 0 }, { name: 'no clock', from: Number.NaN, to: 9 }]), 'at no known moment of the run')
})

test('drawing: the stages in the order they were asked, whatever order the driver handed them back in; one that did not hold is named with why', () => {
  const stage = (began: number, more: object = {}) => ({ ok: true, lost: null, errors: [], began, ended: began + 9, right: true, ...more })
  const all = safari.drawing({ msaa: stage(30), clear: stage(10), draw: stage(20) })
  assert.equal(all.ok, true)
  assert.deepEqual(all.stages.map((r) => r.name), ['clear', 'draw', 'msaa'])
  assert.equal(all.words, 'clear ok, draw ok, msaa ok')
  const some = safari.drawing({ unread: stage(30, { ok: false, lost: 'unknown' }), clear: stage(10), msaa: stage(20, { ok: false, errors: ['OperationError: map async was not successful'], lost: 'unknown' }), wrong: stage(40, { ok: false, pixel: [1, 2, 3, 4], right: false }) })
  assert.equal(some.ok, false)
  assert.equal(some.words, 'clear ok, msaa NO (device lost, unknown; OperationError: map async was not successful), unread NO (device lost, unknown), wrong NO (pixel 1,2,3,4)')
  // No stage at all is no proof of anything, and a probe that threw says so.
  assert.equal(safari.drawing({}).ok, false)
  assert.deepEqual(safari.drawing({ threw: 'Error: no ladder' }), { ok: false, stages: [], words: 'the drawing probe did not run: Error: no ladder' })
  assert.equal(safari.drawing(null).ok, false)
})

test('judge: a start a hung GPU took is not judged, never passed, and the page must still be left with words and a way on', () => {
  const hang = safari.hangOf(KERNEL)!
  const reset = card('gpu-reset', 'The graphics device was reset The GPU was reset: a driver reset, or a crash in the browser’s GPU process. Restart: the city comes back from the same seed. Restart Open the console Details')
  const v = safari.judge('mac', probe(), reset, hang)
  const city = v.find((c) => /the city runs/.test(c.what))!
  assert.deepEqual([city.ok, city.unjudged], [false, true])
  assert.match(city.detail, /^not seen: this Mac's kernel found its GPU \(AppleParavirtGPU\) hung at 23:39:43\.767 .*; the page: the gpu-reset card: /)
  assert.deepEqual(failures(v), [city.what], 'nothing else is in doubt: the card has words and Restart, the script ran, no page error')
  assert.ok(v.some((c) => c.ok && /with its GPU gone, the page is left with words and a way on \(Restart\)/.test(c.what)))
  // Without the kernel's word the same start is the page's failure, as it always was.
  const strict = safari.judge('mac', probe(), reset)
  assert.deepEqual(strict.filter((c) => !c.ok).map((c) => [/the city runs/.test(c.what), c.unjudged]), [[true, false]])
  assert.ok(!strict.some((c) => /with its GPU gone/.test(c.what)))
  // Still starting when the time ran out: the veil's words carry Restart; a page left blank fails that check outright.
  const waiting = { outcome: 'timeout', query: safari.VISITOR, ms: 90000, end: { card: null, running: null, veil: 'Still starting: starting the physics… a slow GPU can take a few minutes. Restart Open the console', bootDone: true, pageErrors: [] } }
  assert.deepEqual(safari.judge('mac', probe(), waiting, hang).filter((c) => !c.ok).map((c) => c.unjudged), [true])
  const blank = { outcome: 'timeout', query: safari.VISITOR, ms: 90000, end: { card: null, running: null, veil: null, body: '', bootDone: true, pageErrors: [] } }
  const left = safari.judge('mac', probe(), blank, hang).filter((c) => !c.ok)
  assert.deepEqual(left.map((c) => c.unjudged), [true, false])
  assert.match(left[1]!.what, /with its GPU gone, the page is left with words and a way on/)
  // A hang never turns a page error or a script that did not end into anything but a failure.
  const broken = { ...reset, end: { ...reset.end, bootDone: false, pageErrors: ['TypeError: x'] } }
  assert.deepEqual(safari.judge('mac', probe(), broken, hang).filter((c) => !c.ok && !c.unjudged).length, 2)
  // And a city that runs is judged as running, hang or no hang.
  assert.deepEqual(failures(safari.judge('mac', probe(), running(), hang)), [])
  assert.deepEqual(failures(safari.judge('mac', probe(), running(['crowd: step failed']), hang)).length, 1)
  // Where the probe itself found no working GPU, a card is owed; a hang excuses only its absence.
  assert.deepEqual(safari.judge('mac', probe({ computed: false }), waiting, hang).filter((c) => !c.ok).map((c) => c.unjudged), [true])
  assert.deepEqual(failures(safari.judge('mac', probe({ computed: false }), reset, hang)), [])
})

test('judge: a page the driver could not read after a hang is not judged, in its words, its script\'s end or its errors; with no hang it fails as before', () => {
  const hang = safari.hangOf(KERNEL_TIMED_OUT)!
  // The end of the start in the run of 2026-12-20: every asking of the page threw, the last one too.
  const deaf = { outcome: 'timeout', query: safari.VISITOR, ms: 561000, end: { threw: 'The operation was aborted due to timeout' } }
  const v = safari.judge('mac', probe(), deaf, hang)
  assert.deepEqual(v.map((c) => c.what.replace(/^.*?: /, '').replace(/ \(.*$/, '')), ['the city runs', 'with its GPU gone, the page is left with words and a way on', 'the page’s script ran to its end', 'no uncaught error on the page'])
  assert.deepEqual(v.map((c) => [c.ok, c.unjudged]), [[false, true], [false, true], [false, true], [false, true]], 'nothing was seen, so nothing passes and nothing is the page\'s failure')
  assert.match(v[0]!.detail, /^not seen: this Mac's kernel found its GPU \(AppleParavirtGPU\) hung at 03:49:11\.320 and began 2 restarts of it after a command that timed out; the page: still starting after 561 s: /)
  for (const c of v.slice(1)) assert.equal(c.detail, 'not seen: the driver could not read the page (The operation was aborted due to timeout); this Mac\'s kernel found its GPU (AppleParavirtGPU) hung at 03:49:11.320 and began 2 restarts of it after a command that timed out')
  // Without the kernel's word it is what that run printed: two failures, and no error on record.
  assert.deepEqual(safari.judge('mac', probe(), deaf).map((c) => [c.ok, c.unjudged]), [[false, false], [false, false], [true, false]])
  // A page that was read is judged on what was read, hang or no hang: a script that did not end and an error fail.
  const read = { ...deaf, end: { card: null, running: null, veil: 'Still starting: starting the physics… Restart Open the console', bootDone: false, pageErrors: ['TypeError: x'] } }
  assert.deepEqual(safari.judge('mac', probe(), read, hang).map((c) => [c.ok, c.unjudged]), [[false, true], [true, false], [false, false], [false, false]])
  // And a city that runs owes everything, whatever the kernel wrote.
  assert.deepEqual(failures(safari.judge('mac', probe(), running(), hang)), [])
  // The verdict's line tells the second shape in its own words.
  assert.equal(safari.verdictOf('mac', [{ state: 'ok', what: 'a' }, { state: 'not judged', what: 'b' }], hang).line, 'safari (mac): 1 check passed and 1 could NOT BE JUDGED: this Mac\'s kernel found its GPU (AppleParavirtGPU) hung at 03:49:11.320 and began 2 restarts of it after a command that timed out. What that took was not seen here, and nothing is claimed of it.')
})

test('verdictOf: checks not judged are counted apart and said aloud, a failure stays a failure, and the summary lists every check', () => {
  const hang = safari.hangOf(KERNEL)!
  const checks = [{ state: 'ok', what: 'mac: a Safari session' }, { state: 'not judged', what: 'mac-1 ?debug: the city runs | here' }, { state: 'ok', what: 'mac-1 ?debug: no uncaught error on the page' }]
  const v = safari.verdictOf('mac', checks, hang)
  assert.equal(v.line, 'safari (mac): 2 checks passed and 1 could NOT BE JUDGED: this Mac\'s kernel found its GPU (AppleParavirtGPU) hung at 23:39:43.767 and signalled 2 restarts of it, then took no more GPU work from com.apple.WebKit. What that took was not seen here, and nothing is claimed of it.')
  assert.deepEqual(v.summary.split('\n'), ['### Safari (mac)', '', v.line, '', '| | check |', '|---|---|', '| passed | mac: a Safari session |', '| **not judged** | mac-1 ?debug: the city runs \\| here |', '| passed | mac-1 ?debug: no uncaught error on the page |'])
  assert.equal(safari.verdictOf('mac', [...checks, { state: 'failed', what: 'x' }], hang).line, 'safari (mac): 1 check failed, 1 not judged')
  assert.equal(safari.verdictOf('iphone', [{ state: 'ok', what: 'a' }]).line, 'safari (iphone): every check passed')
  assert.equal(safari.verdictOf('mac', [{ state: 'failed', what: 'a' }, { state: 'failed', what: 'b' }]).line, 'safari (mac): 2 checks failed')
})

test('the probe: its drawing ladder parses, runs inside the probe, and tries each kind of work the renderer asks for', () => {
  assert.doesNotThrow(() => new Function(`return ${safari.LADDER}`), 'the ladder is a function expression')
  assert.doesNotThrow(() => new Function(`return ${safari.PROBE}`), 'the probe is an expression with the ladder in it')
  assert.ok(safari.PROBE.includes(safari.LADDER), 'the probe runs the ladder')
  // --part city: the same probe with no ladder in it, so the city's start is the first real work the GPU is given;
  // --part drawing: the ladder, and no city opened.
  assert.doesNotThrow(() => new Function(`return ${safari.PROBE_PLAIN}`))
  assert.ok(!safari.PROBE_PLAIN.includes('const STAGES') && !safari.PROBE_PLAIN.includes("step('render'"), 'the plain probe draws nothing')
  assert.equal(safari.PROBE.replace(/\n {4}\/\/ What this browser's GPU can draw[\s\S]*?\(withTimeout\)\)\n/, '\n    // Nothing more is drawn here: the ladder has a run of its own (--part drawing).\n'), safari.PROBE_PLAIN, 'and is the probe in every other line')
  assert.match(TOOL, /driver\.eval\(part === 'city' \? PROBE_PLAIN : PROBE\)/)
  assert.match(TOOL, /const queries = part === 'drawing' \? \[\] : all\('query'\)\.length \? all\('query'\) : \[VISITOR\]/)
  const stages = /const STAGES = \{([\s\S]*?)\n {2}\}\n/.exec(safari.LADDER)
  assert.ok(stages, 'the stages')
  assert.deepEqual([...stages[1]!.matchAll(/^ {4}(\w+): /gm)].map((m) => m[1]), ['clear', 'draw', 'bundle', 'mips', 'mipsDirect', 'npot', 'fourMips', 'power', 'features', 'cityStart', 'idle', 'besideWorker', 'indirect', 'msaa', 'canvas', 'unread', 'garbage'])
  // Each stage has a device of its own: a browser that drops the device on one kind of work still answers for the rest.
  assert.match(safari.LADDER, /for \(const name of Object\.keys\(STAGES\)\) \{[\s\S]*?requestAdapter\(how\.adapter\)[\s\S]*?requestDevice\(\{ label: how\.label \|\| 'probe: ' \+ name, /)
  assert.match(safari.LADDER, /r\.ok = r\.lost === null && r\.errors\.length === 0 && got !== null && got\.right === true/)
  // Each stage keeps its own clock, and ends it whatever happened in it: a hang is placed among them by it.
  assert.match(safari.LADDER, /const r = \{ ok: false, lost: null, errors: \[\], began: Date\.now\(\), ended: 0 \}/)
  assert.match(safari.LADDER, /\} catch \(e\) \{ r\.errors\.push\(String\(e\)\.slice\(0, 300\)\) \} finally \{ r\.ended = Date\.now\(\) \}/)
})

test('the tool: Safari through safaridriver on this machine only, the two targets, and a verdict that can fail', () => {
  assert.match(TOOL, /spawn\('safaridriver', \['--port', String\(port\)\]/)
  assert.match(TOOL, /'safari:useSimulator': true, 'safari:deviceUDID': phone\.udid/)
  assert.match(TOOL, /server\.listen\(0, '127\.0\.0\.1', r\)/)
  assert.doesNotMatch(TOOL, /--observe|observe \?/, 'no mode that only watches: every run is a verdict')
  assert.doesNotMatch(TOOL, /https?:\/\/(?!127\.0\.0\.1|x\b)[a-z]/i, 'no address but this machine')
  assert.match(safari.PROBE, /requestAdapter\(\)/)
  assert.match(safari.STATE, /\[data-failure\]/)
  assert.equal(safari.VISITOR, 'debug&onboarding=0&audio=0')
  // What a hung GPU took goes unjudged only under --virtual-gpu, only on a Mac that says it is a virtual machine, and
  // only on the kernel's own lines; a failed check still ends the run with 1, and nothing is left of the diagnosis
  // that kept a canvas drawn to.
  assert.match(TOOL, /const virtual = process\.platform === 'darwin' && run\('sysctl', \['-n', 'kern\.hv_vmm_present'\], \{ ms: 10_000 \}\)\.out\.trim\(\) === '1'/)
  assert.match(TOOL, /if \(!flag\('virtual-gpu'\) \|\| !virtual\) return null/)
  assert.match(TOOL, /'process == "kernel" AND \(eventMessage CONTAINS "GPURestartSignaled" OR eventMessage CONTAINS "Deny submissions\/ignore app" OR eventMessage CONTAINS "progressTimerCheckInterrupt\(\): GPURestartBegin"\)'/)
  // A Safari that will not start is excused by a hang only when it is asked for after the GPU was given work (a
  // page's own Safari under --fresh-safari); the run's first session never is, and a run without one still ends 1.
  assert.match(TOOL, /const excused = !session && afterWork && hung\(\) !== null\n/)
  assert.match(TOOL, /const start = async \(label, afterWork = false\) => \{/)
  assert.match(TOOL, /const session = await start\(label, true\)\n {4}if \(session\) console\.log\(`\$\{label\}: a Safari started for this page/)
  assert.match(TOOL, /const session = await start\(target\)\n {4}if \(!session\) \{ save\(\); return 1 \}/)
  assert.match(TOOL, /for \(const c of judge\(target, probe, page, outcome === 'running' \? null : hung\(\)\)\) check\(c\.ok, `\$\{name\} \$\{c\.what\}`, c\.detail, c\.unjudged\)/)
  assert.match(TOOL, /return failed === 0 \? 0 : 1\n\}/)
  // A city counts as running only once the veil is out of the page: while it covers the city with its mark alone its
  // words are the empty string, which is not gone.
  assert.match(TOOL, /isRunning\(state, crowdFrom \+ 2\) && state\.veil === null\) \{ outcome = 'running'; break \}/)
  assert.match(safari.STATE, /veil: veil \? text\(veil\)\.slice\(0, 400\) : null/)
  assert.doesNotMatch(TOOL, /!state\.veil\b/)
  assert.doesNotMatch(TOOL, /safarihold/)
  // --ios-below: the iPhone comes from an older iOS, and the run fails unless the Safari it got is that old, by the
  // user agent the page itself is given, and has no WebGPU: a newer Safari never passes for an old one.
  assert.match(TOOL, /const below = arg\('ios-below'\) === undefined \? 0 : Number\(arg\('ios-below'\)\)\n/)
  assert.match(TOOL, /const phone = pickIphone\(listing, arg\('device'\) \?\? '', below\)/)
  // Both checks are plain ones (no fourth argument): a Safari of 26, or one with WebGPU, fails the leg, never a warning.
  assert.match(TOOL, /if \(below > 0\) \{\n {6}const safari = safariVersion\(probe\?\.userAgent\)\n {6}check\(safari !== null && safari < below, `\$\{target\}: this Safari is older than \$\{below\}, as --ios-below asks`, `Safari \$\{safari \?\? 'of no stated version'\} \(\$\{String\(probe\?\.userAgent \?\? probe\?\.threw \?\? 'no user agent'\)\.slice\(0, 200\)\}\)`\)\n/)
  assert.match(TOOL, /if \(below <= 26\) check\(want\.outcome === 'card' && want\.kind === 'no-api', `\$\{target\}: a Safari before iOS 26 has no WebGPU on the page`, want\.why\)\n/)
  // An option the tool does not read stops the run: a misspelt --ios-below never quietly opens the newest iOS.
  assert.match(TOOL, /const unread = unknownOptions\(argv\)\n {2}if \(unread\.length\) \{ console\.error\(.*\); return 2 \}/)
  assert.deepEqual(safari.unknownOptions(['--web', 'dist-web', '--target', 'iphone', '--ios-below', '26', '--cut', '--boot-ms', '420000', '--out', 'o', '--query', 'a', '--query', 'b']), [])
  assert.deepEqual(safari.unknownOptions(['--web', 'dist-web', '--target', 'mac', '--trace', '--fresh-safari', '--virtual-gpu', '--part', 'city', '--needs-gpu', '--device', 'x', '--port', '4444', '--help']), [])
  assert.deepEqual(safari.unknownOptions(['--ios-under', '26', '--cut']), ['--ios-under', '26'])
  assert.deepEqual(safari.unknownOptions(['--target', 'iphone', 'stray']), ['stray'])
  for (const line of FLOW.split('\n').filter((l) => l.includes('node tools/browser/safari.mjs'))) {
    const words = line.match(/--[a-z-]+/g) ?? []
    assert.deepEqual(words.filter((w) => safari.unknownOptions([w, 'x']).includes(w)), [], `iphone.yml asks the tool only for options it reads: ${line.trim().slice(0, 80)}`)
  }
  // --cut: a host of its own, the same page cut, and every one of its checks counted like any other.
  assert.match(TOOL, /const cutHost = flag\('cut'\) \? await serve\(web, \{ record: true, cut: true \}\) : null/)
  assert.match(TOOL, /await driver\.go\(`\$\{cutHost\.origin\}\/\?\$\{VISITOR\}`\)/)
  assert.match(TOOL, /for \(const c of judgeCut\(target, probe, page\)\) check\(c\.ok, `\$\{target\}-cut \$\{c\.what\}`, c\.detail, c\.unjudged\)/)
  // A session is asked for by the clock: ten minutes in the simulator, where a first try can come too early, a minute
  // on a Mac; every refused try is printed, and a run that never got one still fails.
  assert.equal(safari.sessionUpMs('iphone'), 600_000)
  assert.equal(safari.sessionUpMs('mac'), 60_000)
  assert.match(TOOL, /while \(!session && driverGone === null\) \{\n {6}tries\+\+\n {6}const t0 = Date\.now\(\)\n {6}try \{ session = await driver\.start\(capabilities\) \} catch \(e\) \{/)
  assert.match(TOOL, /console\.log\(`\$\{label\}: no Safari session at try \$\{tries\}, after /)
  assert.match(TOOL, /if \(Date\.now\(\) - wanted \+ SESSION_PAUSE_MS >= sessionUpMs\(target\)\) break\n {8}await sleep\(SESSION_PAUSE_MS\)/)
  assert.match(TOOL, /if \(!check\(Boolean\(session\), `\$\{label\}: a Safari session`, /)
  assert.doesNotMatch(TOOL, /i < 4 && !session/, 'not by a count of tries')
  // A session half made (a try this run gave up on, or a Safari that is paired already) would refuse every later try:
  // the driver, and Safari in the simulator, are ended before the next one. A refusal in the driver's own time is not one.
  for (const why of [
    'The operation was aborted due to timeout',
    'WebDriver POST /session: session not created: Could not create a session: The Safari instance is already paired with another WebDriver session.',
  ]) assert.equal(safari.halfMade(why), true, why)
  for (const why of [
    'WebDriver POST /session: session not created: Could not create a session: The session timed out while connecting to a Safari instance. The following asynchronous operation timed out: Request creation of a new automation session',
    'WebDriver POST /session: session not created: Could not create a session: The host application never became ready, unable to create a WebDriver session.',
    'fetch failed',
  ]) assert.equal(safari.halfMade(why), false, why)
  assert.match(TOOL, /\n {8}await sleep\(SESSION_PAUSE_MS\)\n {8}if \(halfMade\(why\)\) await anew\(\)\n/)
  assert.match(TOOL, /if \(target === 'iphone'\) run\('xcrun', \['simctl', 'terminate', report\.simulator\.udid, 'com\.apple\.mobilesafari'\]/)
  assert.doesNotMatch(TOOL.slice(TOOL.indexOf('const anew = async'), TOOL.indexOf('const listening = await drive()')), /pkill/, 'Safari on a Mac is not ended there')
  assert.match(TOOL, /path === '\/session' \? SESSION_TRY_MS : 280_000\)/)
})

test('iphone.yml: Safari on both Macs and in the Simulator, GitHub\'s own actions only, read-only, and no way to pass unseen', () => {
  assert.match(FLOW, /\nname: iphone\n/)
  assert.match(FLOW, /\npermissions:\n {2}contents: read\n/)
  assert.match(FLOW, /on:\n {2}pull_request:\n {2}push:\n {4}branches: \[main\]\n {2}workflow_dispatch:\n/)
  // Two jobs: Safari on the Mac (where WebKit has a GPU on macOS 26, and must then run the city), and Safari in the
  // iOS Simulator: the newest iOS on the newest runner, and an iPhone before iOS 26 on macOS 15's, in the newest
  // older iOS Simulator its Xcode carries.
  const mac = FLOW.slice(FLOW.indexOf('\n  mac:\n'), FLOW.indexOf('\n  iphone:\n'))
  const phone = FLOW.slice(FLOW.indexOf('\n  iphone:\n'))
  assert.ok(mac.length > 0 && phone.length > 0, 'the mac job and the iphone job')
  // macOS 26 twice, each on a Mac of its own (the city, and the drawing ladder), and macOS 15 for the city's card.
  assert.match(mac, /matrix:\n {8}include:\n {10}- \{ runner: macos-26, part: city \}\n {10}- \{ runner: macos-26, part: drawing \}\n {10}- \{ runner: macos-15, part: city \}\n/)
  assert.match(mac, /name: safari\$\{\{ matrix\.part == 'drawing' && ' draws' \|\| '' \}\} \(\$\{\{ matrix\.runner \}\}\)/)
  assert.match(mac, /name: safari-mac-\$\{\{ matrix\.runner \}\}-\$\{\{ matrix\.part \}\}-\$\{\{ github\.run_id \}\}/, 'two runs on one runner keep their reports apart')
  assert.match(mac, /fail-fast: false/)
  assert.match(mac, /defaults write -g WebKitAllowWebGPUOnVMs -bool YES/, 'WebKit\'s own switch for a virtual Mac, before Safari starts')
  assert.ok(mac.indexOf('WebKitAllowWebGPUOnVMs -bool YES') < mac.indexOf('safari.mjs --web dist-web --target mac'), 'the switch is set before Safari starts')
  assert.match(mac, /node tools\/browser\/safari\.mjs --web dist-web --target mac .*\$\{\{ matrix\.runner == 'macos-26' && '--needs-gpu' \|\| '' \}\}/, 'on macOS 26 a Safari without a GPU fails the check')
  assert.match(mac, /safari\.mjs --web dist-web --target mac --trace /, 'a start WebKit ends says which WebGPU calls came before')
  assert.match(mac, /safari\.mjs --web dist-web --target mac --trace --fresh-safari --virtual-gpu --part \$\{\{ matrix\.part \}\} /, 'each page in a Safari nothing has touched; a hang of the runner\'s virtual GPU is said, not passed')
  assert.doesNotMatch(phone, /--virtual-gpu/, 'the Simulator is given no GPU to hang: nothing there is ever left unjudged')
  assert.doesNotMatch(FLOW, /safarihold/)
  assert.match(phone, /matrix:\n {8}include:\n {10}- \{ runner: macos-26, older: false \}\n {10}- \{ runner: macos-15, older: true \}\n/)
  assert.match(phone, /fail-fast: false/)
  assert.match(phone, /runs-on: \$\{\{ matrix\.runner \}\}\n/)
  assert.match(phone, /name: safari on an iPhone \$\{\{ matrix\.older && 'before iOS 26 ' \|\| '' \}\}\(iOS Simulator\)/, 'the newest iPhone keeps the name its check has always had')
  assert.match(phone, /node tools\/browser\/safari\.mjs --web dist-web --target iphone \$\{\{ matrix\.older && '--ios-below 26' \|\| '' \}\} --cut /, 'the older leg asks for an iOS before 26, and both open the cut page')
  assert.match(phone, /name: safari-iphone\$\{\{ matrix\.older && '-before-ios-26' \|\| '' \}\}-\$\{\{ github\.run_id \}\}/, 'two runs keep their reports apart')
  for (const job of [mac, phone]) {
    assert.match(job, /persist-credentials: false/)
    assert.match(job, /node-version: '22'/)
    assert.match(job, /npm ci --no-audit --no-fund/)
    assert.match(job, /npm run build:web/)
    assert.match(job, /sudo safaridriver --enable/)
    assert.match(job, /timeout-minutes: \d+/)
    assert.match(job, /uses: actions\/upload-artifact@v4\n {8}if: always\(\)/, 'the report and screenshots are kept either way')
  }
  const uses = [...FLOW.matchAll(/uses: (\S+)/g)].map((m) => m[1])
  assert.equal(uses.length, 6)
  for (const u of uses) assert.match(u, /^actions\/[a-z-]+@v\d+$/, u)
  assert.doesNotMatch(FLOW, /--observe|continue-on-error/, 'the check is not allowed to fail quietly')
  for (const line of FLOW.split('\n').filter((l) => l.includes('safari.mjs --web'))) assert.doesNotMatch(line, /\|\| true/, line)
  // No condition lets a leg, or its Safari step, be skipped and still count: the only if: in either job keeps the report.
  for (const job of [mac, phone]) assert.deepEqual([...job.matchAll(/\bif: (.+)/g)].map((m) => m[1].trim()), ['always()'])
})
