// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It pins the page's last way out, index.html's boot watchdog, which has to work where
 * nothing else of the page does: it is classic ES5 (no arrow, no let or const, no template), it sits in <head> before
 * the page's module (in the source and, once built, in dist/index.html, where the module stands after the splash at
 * the end of the body: vite.config.ts moduleAfterBody), and, run here in a fake page, it draws its card with Restart focused when the module never ran (a cut-off
 * download), when it could not be read (a SyntaxError) or when it threw while loading, adds what the city will need
 * where the browser plainly lacks it (a secure address, WebGPU; nothing under ?boot=tty), leads with iOS 26 on an
 * iPhone or iPad known to be older than that, in the recovery card's own words and in words the Safari check accepts
 * (tools/browser/safari.mjs judgeCut), and stays out of the way once main.tsx said it started; Enter and a pad's A restart, and the console it may offer keeps the page's
 * other query words. The <noscript> words and main.tsx's hand-over of React's uncaught errors are pinned too.
 * What breaks if it is removed? A browser that cannot run the page could be left on a black splash with nothing to
 * press, in the installed iPhone app and the Windows app that have no reload of their own, with no test to notice.
 */
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { Script, createContext } from 'node:vm'
import { moduleAfterBody } from '../vite.config.ts'
import { BRAND } from './brand.ts'
import { classify, platformOf, tooOldFor26, webgpuLine } from './07_Execute_Actions/bootFailure.ts'

// tools/ is plain JavaScript with no types; a computed specifier keeps the page's typecheck off it.
const SAFARI: string = '../tools/browser/safari.mjs'
const safari = (await import(SAFARI)) as {
  judgeCut(target: string, probe: unknown, page: unknown): { ok: boolean; what: string; detail: string }[]
}

const SOURCE = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
const DIST = new URL('../dist/index.html', import.meta.url)
const MAIN = readFileSync(new URL('./main.tsx', import.meta.url), 'utf8')

/** The watchdog's code: the classic script with id boot-watchdog. */
function watchdog(html: string): string {
  const m = html.match(/<script id="boot-watchdog">([\s\S]*?)<\/script>/)
  assert.ok(m, 'one boot-watchdog script')
  return m[1]
}

/** The page's layout as the watchdog must find it: in <head>, before the first module script. */
function assertOrder(html: string, where: string): void {
  const dog = html.indexOf('<script id="boot-watchdog">'), mod = html.indexOf('<script type="module"'), head = html.indexOf('</head>')
  assert.ok(dog > 0, `${where}: the watchdog is there`)
  assert.ok(mod > 0, `${where}: the module is there`)
  assert.ok(dog < mod, `${where}: the watchdog comes before the page's module`)
  assert.ok(dog < head, `${where}: in <head>, so it has run before any of the body is parsed`)
  assert.equal(html.split('<script id="boot-watchdog">').length, 2, `${where}: once`)
}

test('the watchdog is classic ES5 in <head> before the page\'s module, in the source and in the built single file', () => {
  assertOrder(SOURCE, 'index.html')
  const code = watchdog(SOURCE)
  assert.doesNotMatch(code, /=>|`|\b(?:let|const|class|async|await)\s/, 'ES5: an old browser parses it')
  assert.doesNotMatch(code, /\binset:|overflow-wrap:\s*anywhere/, 'and lays the card out')
  if (existsSync(DIST)) {
    const built = readFileSync(DIST, 'utf8')
    assertOrder(built, 'dist/index.html')
    assert.doesNotMatch(watchdog(built), /%BRAND_/, 'the brand tokens are filled in')
    assert.match(built, /<noscript>/)
  }
})

test('the built page paints its splash before the 12 MB module has downloaded: the module ends the body', () => {
  const page = '<html><head><script id="boot-watchdog">w()</script><script type="module" crossorigin>a("<script>");b()</script><style>x</style></head><body><div id="root">splash</div><noscript>n</noscript></body></html>'
  const moved = moduleAfterBody(page)
  assert.equal(moved, '<html><head><script id="boot-watchdog">w()</script><style>x</style></head><body><div id="root">splash</div><noscript>n</noscript><script type="module" crossorigin>a("<script>");b()</script>\n  </body></html>')
  assert.equal(moved.length, page.length + 3, 'nothing lost but the line break added')
  const two = page.replace('<style>', '<script type="module">c()</script><style>')
  assert.equal(moduleAfterBody(two), two, 'two module scripts: left as it is')
  assert.equal(moduleAfterBody('<html><body></body></html>'), '<html><body></body></html>', 'none: left as it is')
  if (existsSync(DIST)) {
    const built = readFileSync(DIST, 'utf8')
    const mod = built.indexOf('<script type="module"'), root = built.indexOf('<div id="root">'), body = built.lastIndexOf('</body>')
    assert.ok(root > 0 && root < mod, 'dist/index.html: the splash comes before the module')
    assert.ok(built.indexOf('</script>', mod) < body, 'dist/index.html: and the module ends inside the body')
  }
})

test('without JavaScript the page says how to turn it on, and that the Files app preview runs no scripts', () => {
  const m = SOURCE.match(/<body>[\s\S]*<noscript>([\s\S]*?)<\/noscript>[\s\S]*<\/body>/)
  assert.ok(m, 'a <noscript> in the body')
  assert.match(m[1], /%BRAND_NAME% needs JavaScript/)
  assert.match(m[1], /Settings &gt; Apps &gt; Safari &gt; Advanced &gt; JavaScript/)
  assert.match(m[1], /Files app.*open the page's https:\/\/ address in Safari/s)
  assert.match(m[1], /z-index: 10002/, 'above the splash')
})

/** A fake element: enough DOM for the watchdog's card. */
class El {
  tagName: string
  children: (El | { text: string })[] = []
  attrs: Record<string, string> = {}
  type = ''
  onclick: (() => void) | null = null
  private page: Page
  constructor(tag: string, page: Page) { this.tagName = tag.toUpperCase(); this.page = page }
  setAttribute(k: string, v: string) { this.attrs[k] = v }
  getAttribute(k: string) { return this.attrs[k] ?? null }
  appendChild(c: El | { text: string }) { this.children.push(c); return c }
  focus() { this.page.document.activeElement = this }
  click() { this.onclick?.() }
  get text(): string { return this.children.map((c) => c.text).join('') }
  /** Every element below this one, depth first. */
  all(): El[] { return this.children.flatMap((c) => (c instanceof El ? [c, ...c.all()] : [])) }
}

/** A fake page the watchdog runs in. */
class Page {
  listeners: Record<string, ((e: unknown) => void)[]> = {}
  timers: (() => void)[] = []
  intervals: (() => void)[] = []
  reloads = 0
  assigned: string[] = []
  pads: { buttons: { pressed: boolean }[] }[] = []
  body: El
  document: { body: El; documentElement: El; activeElement: El | null; createElement(t: string): El; createTextNode(t: string): { text: string }; querySelector(q: string): unknown }
  window: Record<string, unknown>
  ua = 'TestAgent/1.0'
  nav: Record<string, unknown> = {}
  constructor(search = '') {
    this.body = new El('body', this)
    this.document = {
      body: this.body,
      documentElement: new El('html', this),
      activeElement: null,
      createElement: (t) => new El(t, this),
      createTextNode: (t) => ({ text: t }),
      querySelector: (q) => (q === 'meta[name="application-name"]' ? { getAttribute: () => 'Crimson Noir: Agent City' } : null),
    }
    this.window = {
      location: { search, pathname: '/play/index.html', hash: '', reload: () => { this.reloads++ }, assign: (u: string) => { this.assigned.push(u) } },
      addEventListener: (t: string, f: (e: unknown) => void) => { (this.listeners[t] ??= []).push(f) },
    }
  }
  run(code: string) {
    const context = createContext({
      window: this.window,
      document: this.document,
      navigator: { userAgent: this.ua, getGamepads: () => this.pads, ...this.nav },
      setTimeout: (f: () => void) => { this.timers.push(f) },
      setInterval: (f: () => void) => { this.intervals.push(f) },
    })
    new Script(code).runInContext(context)
  }
  fire(type: string, e: unknown = {}) {
    for (const f of this.listeners[type] ?? []) f(e)
    for (const t of this.timers.splice(0)) t()
  }
  get card(): El | undefined { return this.body.children.find((c): c is El => c instanceof El && c.attrs.role === 'alertdialog') }
  buttons(): El[] { return this.card?.all().filter((e) => e.tagName === 'BUTTON') ?? [] }
}

test('a module that never ran: at load the card says so, with Restart focused and no console', () => {
  const p = new Page()
  p.run(watchdog(SOURCE))
  p.fire('load')
  const card = p.card
  assert.ok(card, 'the card is up')
  assert.equal(card.all().find((e) => e.tagName === 'H1')?.text, 'Crimson Noir: Agent City couldn’t start', 'the name from the page\'s application-name')
  assert.match(card.all().map((e) => e.text).join(' '), /did not finish downloading, or this browser did not run its script/)
  assert.match(card.all().map((e) => e.text).join(' '), /Software Update/)
  assert.deepEqual(p.buttons().map((b) => b.text), ['Restart'], 'the console is in the same script that never ran')
  assert.equal(p.document.activeElement, p.buttons()[0], 'Restart has focus')
  p.buttons()[0].click()
  assert.equal(p.reloads, 1, 'Restart reloads the page')
})

test('under the web copy\'s worker a page whose script never ran loads again by itself, once a minute at most; then the card', () => {
  /** A tab's session storage, as a browser gives it (or one that refuses, or forgets what it is told). */
  const storage = (kept: Record<string, string> = {}, how: 'keeps' | 'refuses' | 'forgets' = 'keeps') => ({
    kept,
    getItem: (k: string) => { if (how === 'refuses') throw new Error('denied'); return kept[k] ?? null },
    setItem: (k: string, v: string) => { if (how === 'refuses') throw new Error('denied'); if (how === 'keeps') kept[k] = v },
  })
  const KEY = 'civic-simulation:loaded-again'
  const under = (session: unknown, nav: Record<string, unknown> = { serviceWorker: { controller: {} } }, fail?: unknown): Page => {
    const p = new Page()
    p.nav = nav
    if (session) p.window.sessionStorage = session
    p.run(watchdog(SOURCE))
    if (fail) p.fire('error', fail)
    p.fire('load')
    return p
  }
  // The worker ended a download it gave up half way: the page's script never ran, and nothing threw.
  const first = storage()
  const once = under(first)
  assert.equal(once.reloads, 1, 'the page loads again by itself')
  assert.equal(once.card, undefined, 'with no card')
  assert.ok(Math.abs(Number(first.kept[KEY]) - Date.now()) < 60_000, 'and the tab remembers when')
  // The second load ends the same way within the minute: the card, with Restart.
  const twice = under(storage({ [KEY]: String(Date.now() - 5_000) }))
  assert.equal(twice.reloads, 0, 'not sent round again')
  assert.deepEqual(twice.buttons().map((b) => b.text), ['Restart'])
  // A minute on it is tried again, not sooner; a clock that went backwards does not hold it for ever.
  assert.equal(under(storage({ [KEY]: String(Date.now() - 59_000) })).reloads, 0, 'still inside the minute: the card')
  assert.equal(under(storage({ [KEY]: String(Date.now() - 61_000) })).reloads, 1, 'a minute later: once more')
  assert.equal(under(storage({ [KEY]: String(Date.now() + 3_600_000) })).reloads, 1, 'a time from the future is not a hold')
  // Never where nothing would stop a second time, where no worker answers the page, or where the page's script threw.
  for (const [what, p] of [
    ['a browser that keeps nothing for the page', under(storage({}, 'refuses'))],
    ['a browser that forgets what it is told', under(storage({}, 'forgets'))],
    ['a browser with no session storage', under(null)],
    ['a page no worker answers', under(storage(), { serviceWorker: { controller: null } })],
    ['a browser with no service workers', under(storage(), {})],
    ['a script that threw', under(storage(), undefined, { error: { name: 'TypeError', message: 'x is not a function' } })],
  ] as const) {
    assert.equal(p.reloads, 0, `${what}: not loaded again`)
    assert.ok(p.card, `${what}: the card`)
  }
  // A page that started is left alone.
  const started = new Page()
  started.nav = { serviceWorker: { controller: {} } }
  started.window.sessionStorage = storage()
  started.run(watchdog(SOURCE))
  started.window.__bootDone = true
  started.fire('load')
  assert.equal(started.reloads, 0)
})

test('a SyntaxError or a throw while loading has its own words and its message; a page that started is left alone', () => {
  const old = new Page()
  old.run(watchdog(SOURCE))
  old.fire('error', { error: { name: 'SyntaxError', message: 'Unexpected token \'?\'' } })
  old.fire('load')
  const words = old.card!.all().map((e) => e.text).join(' ')
  assert.match(words, /could not read the page’s script: it is older than Crimson Noir: Agent City needs, or the download was cut off/)
  assert.match(words, /SyntaxError: Unexpected token '\?' · build %BRAND_VERSION% · TestAgent\/1\.0/, 'the detail line (the token is filled at build)')
  const threw = new Page()
  threw.run(watchdog(SOURCE))
  threw.fire('error', { error: { name: 'TypeError', message: 'x is not a function' } })
  threw.fire('load')
  assert.match(threw.card!.all().map((e) => e.text).join(' '), /stopped while it was loading.*TypeError: x is not a function/s)
  const fine = new Page()
  fine.run(watchdog(SOURCE))
  fine.window.__bootDone = true
  fine.fire('error', { error: { name: 'Error', message: 'later' } })
  fine.fire('load')
  assert.equal(fine.card, undefined, 'main.tsx said it started: no card')
})

const IOS18 = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1'
const IPAD17 = 'Mozilla/5.0 (iPad; CPU OS 17_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.7 Mobile/15E148 Safari/604.1'

test('an iPhone or iPad before iOS 26: the card says what the device needs before anything else, in the recovery card\'s own words, whatever stopped the load', () => {
  /** The card of a page opened by `ua` whose load ended as `fail` says (nothing: the script never ran). */
  const cardOf = (ua: string, fail?: { name: string; message: string }, nav: Record<string, unknown> = {}, search = '', win: Record<string, unknown> = {}) => {
    const p = new Page(search)
    p.ua = ua
    p.nav = nav
    Object.assign(p.window, win)
    p.run(watchdog(SOURCE))
    if (fail) p.fire('error', { error: fail })
    p.fire('load')
    const card = p.card
    assert.ok(card, 'the card is up')
    const all = card.all()
    return { p, title: all.find((e) => e.tagName === 'H1')?.text, lines: all.filter((e) => e.tagName === 'P').map((e) => e.text), text: all.filter((e) => e.tagName !== 'DIV').map((e) => e.text).join(' ') }
  }
  const NAME = 'Crimson Noir: Agent City'
  assert.equal(NAME, BRAND.name, 'the page\'s application-name is the brand\'s')
  const phone = platformOf(IOS18, 5)
  const pad = platformOf(IPAD17, 5)
  // The three ways a load ends without the page's script: each keeps its own line, last, under the same lead.
  const ends: [string, { name: string; message: string } | undefined, string, string][] = [
    ['never ran', undefined, 'The page did not finish downloading, or this browser did not run its script.', 'the page’s script never ran'],
    ['could not be read', { name: 'SyntaxError', message: 'Unexpected token \'?\'' }, `This browser could not read the page’s script: it is older than ${NAME} needs, or the download was cut off.`, 'SyntaxError: Unexpected token \'?\''],
    ['threw', { name: 'TypeError', message: 'x is not a function' }, 'The page stopped while it was loading.', 'TypeError: x is not a function'],
  ]
  for (const [what, fail, happened, detail] of ends) {
    const c = cardOf(IOS18, fail)
    assert.equal(c.title, 'This iPhone needs iOS 26', what)
    assert.deepEqual(c.lines.slice(0, 4), [
      webgpuLine(phone).replace(' The crowd simulation runs as WGSL compute and has no WebGL path.', ''),
      'Update in Settings > General > Software Update (iOS 26 runs on iPhone 11, iPhone SE (2nd generation) and newer), then open the page again.',
      tooOldFor26(false),
      happened,
    ], what)
    assert.equal(c.lines.length, 5, `${what}: the lead, the update, the step for an iPhone too old, what happened, and the detail line`)
    assert.ok(c.lines[4].startsWith(`${detail} · build `), `${what}: ${c.lines[4]}`)
    assert.doesNotMatch(c.text, /couldn’t start|update the browser|Chrome\b(?! and the other browsers)|Edge|Brave/, `${what}: nothing sends it to another browser, and no line asks for a browser update`)
    assert.deepEqual(c.p.buttons().map((b) => b.text), ['Restart'], what)
    assert.equal(c.p.document.activeElement, c.p.buttons()[0], `${what}: Restart has focus`)
    // The Safari check reads the same card in a real Safari (iphone.yml, --ios-below 26 --cut): these words pass it.
    const judged = safari.judgeCut('iphone', { userAgent: IOS18 }, { ms: 2000, end: { card: { kind: c.p.card!.attrs['data-failure'], text: c.text, buttons: c.p.buttons().map((b) => b.text) }, bootDone: false } })
    assert.deepEqual(judged.filter((v) => !v.ok), [], `${what}: the Safari check's own verdict on these words`)
    assert.equal(judged.length, 4, `${what}: the card, Restart, no other browser, and the lead`)
  }
  // The headline and the update are the recovery card's own (bootFailure.ts), which the same iPhone gets once the
  // page's script does run: one device, one account of what it needs.
  const react = classify(Object.assign(new Error('x'), { code: 'no-api' }), { ua: IOS18, secure: true, standalone: false, native: false, origin: 'https://city.example', touchPoints: 5 })
  const dog = cardOf(IOS18)
  assert.equal(dog.title, react.headline)
  assert.equal(dog.lines[1], react.steps[1])
  assert.equal(dog.lines[2], react.steps[2])
  // An iPad is told of iPadOS, with no list of iPhones; an iPod is told what an iPhone is.
  const tablet = cardOf(IPAD17, { name: 'SyntaxError', message: 'x' })
  assert.equal(tablet.title, 'This iPad needs iPadOS 26')
  assert.deepEqual(tablet.lines.slice(0, 3), [
    webgpuLine(pad).replace(' The crowd simulation runs as WGSL compute and has no WebGL path.', ''),
    'Update in Settings > General > Software Update, then open the page again.',
    tooOldFor26(true),
  ])
  assert.equal(cardOf('Mozilla/5.0 (iPod touch; CPU iPhone OS 15_8 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.6 Mobile/15E148 Safari/604.1').title, 'This iPhone needs iOS 26')
  // Known older without a Version token: Chrome (or another browser) on an iPhone whose system token is below 18_6,
  // which iOS 26 freezes at 18_6 or 18_7; and an iPad that asked for the desktop site, says it is a Mac, and has no
  // WebGPU, by Safari's Version token. Each gets the lead its recovery card opens with.
  const CRIOS17 = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/141.0.7390.96 Mobile/15E148 Safari/604.1'
  const PAD_AS_MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Safari/605.1.15'
  const env = (ua: string, standalone = false) => ({ ua, secure: true, standalone, native: false, origin: 'https://city.example', touchPoints: 5 })
  const noApi = () => Object.assign(new Error('x'), { code: 'no-api' })
  for (const [what, ua, nav, react] of [
    ['Chrome on an iPhone of iOS 17', CRIOS17, {}, classify(noApi(), env(CRIOS17))],
    ['an iPad as a desktop, Safari 17', PAD_AS_MAC, { maxTouchPoints: 5 }, classify(noApi(), env(PAD_AS_MAC))],
  ] as const) {
    const c = cardOf(ua, undefined, nav)
    assert.equal(c.title, react.headline, what)
    assert.deepEqual(c.lines.slice(1, 3), react.steps.slice(1, 3), `${what}: the update and the step, as its recovery card says them`)
    assert.equal(c.lines[3], 'The page did not finish downloading, or this browser did not run its script.', `${what}: no word of Lockdown Mode, the version is known`)
  }
  // The home-screen app has no Version token. With a system token below 18_6 it is known older; with 18_6 or 18_7
  // (an iOS 18.6 or 18.7, or any iOS 26) only a missing WebGPU tells, and that may be Lockdown Mode on an iOS 26: the
  // card leads with iOS 26 and also names Lockdown Mode, as the recovery card does. Either way it is the app, and the
  // update step says to open the app again. With WebGPU and nothing known it is not led.
  const HOME = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148'
  const home = cardOf(HOME, undefined, { standalone: true })
  const homeReact = classify(noApi(), env(HOME, true))
  assert.equal(home.title, homeReact.headline)
  assert.deepEqual(home.lines.slice(1, 5), [...homeReact.steps.slice(1, 4), 'The page did not finish downloading, or this browser did not run its script.'], 'the update (open the app again), the step, Lockdown Mode, then what happened')
  assert.match(home.lines[1], /then open the app again\.$/)
  assert.equal(home.lines[3], 'Already on iOS 26? Lockdown Mode turns WebGPU off: Settings > Privacy & Security > Lockdown Mode.')
  const home17 = cardOf(HOME.replace('18_6', '17_5'), undefined, { standalone: true })
  assert.equal(home17.title, 'This iPhone needs iOS 26')
  assert.deepEqual(home17.lines.slice(1, 4), [...classify(noApi(), env(HOME.replace('18_6', '17_5'), true)).steps.slice(1, 3), 'The page did not finish downloading, or this browser did not run its script.'], 'known older: no word of Lockdown Mode')
  const padHome = cardOf(HOME.replace('iPhone; CPU iPhone OS', 'iPad; CPU OS'), undefined, { standalone: true })
  assert.equal(padHome.title, 'This iPad needs iPadOS 26')
  assert.equal(padHome.lines[3], 'Already on iPadOS 26? Lockdown Mode turns WebGPU off: Settings > Privacy & Security > Lockdown Mode.')
  assert.equal(cardOf(HOME, undefined, { standalone: true, gpu: {} }).title, `${NAME} couldn’t start`)
  // A page the system shows as an installed app (display-mode standalone) is the app too.
  const shownAsApp = cardOf(IOS18, undefined, {}, '', { matchMedia: (q: string) => ({ matches: q === '(display-mode: standalone)' }) })
  assert.match(shownAsApp.lines[1], /then open the app again\.$/)
  // Under the web copy's worker an old iPhone's page whose script never ran is loaded again first, like any other;
  // the lead comes only with the card.
  const KEY = 'civic-simulation:loaded-again'
  const kept: Record<string, string> = {}
  const session = { getItem: (k: string) => kept[k] ?? null, setItem: (k: string, v: string) => { kept[k] = v } }
  const worker = { serviceWorker: { controller: {} } }
  const reloaded = new Page()
  reloaded.ua = IOS18
  reloaded.nav = worker
  reloaded.window.sessionStorage = session
  reloaded.run(watchdog(SOURCE))
  reloaded.fire('load')
  assert.equal(reloaded.reloads, 1, 'an old iPhone under the worker: loaded again by itself')
  assert.equal(reloaded.card, undefined, 'with no card')
  assert.ok(kept[KEY])
  const again = cardOf(IOS18, undefined, worker, '', { sessionStorage: session })
  assert.equal(again.p.reloads, 0, 'within the minute: not sent round again')
  assert.equal(again.title, 'This iPhone needs iOS 26', 'and then the lead')
  // Not where the device is not known to be older: a Safari of 26 or newer, Chrome on an iPhone whose system token
  // tells nothing, an iPad as a desktop in Chrome (which sends a fixed old Version token), and nothing at all under
  // ?boot=tty, where the console needs no WebGPU. Whatever stopped the load, the card is the general one, whole.
  for (const [what, ua, nav, search] of [
    ['Safari 26 with WebGPU', IOS18.replace('Version/18.5', 'Version/26.1'), { gpu: {} }, ''],
    ['Safari 26 without WebGPU', IOS18.replace('Version/18.5', 'Version/26.1'), {}, ''],
    ['Chrome on an iPhone of iOS 18.6 or later', CRIOS17.replace('17_5', '18_6'), {}, ''],
    ['an iPad as a desktop in Chrome', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/141.0.7390.96 Version/11.1.1 Safari/605.1.15', { maxTouchPoints: 5 }, ''],
    ['an iPad as a desktop, Safari 17, with WebGPU', PAD_AS_MAC, { maxTouchPoints: 5, gpu: {} }, ''],
    ['the console on an old iPhone', IOS18, {}, '?boot=tty'],
  ] as const) {
    for (const [end, fail, happened] of ends) {
      const c = cardOf(ua, fail, nav, search)
      assert.equal(c.title, `${NAME} couldn’t start`, `${what}, ${end}`)
      assert.deepEqual(c.lines.slice(0, 3), [happened, 'Restart to load it again.', 'If it happens again, update the browser (on an iPhone or iPad: Settings > General > Software Update).'], `${what}, ${end}`)
    }
  }
  // A plain http address on an old iPhone is told of the address, which comes first: nothing loads WebGPU there.
  const plain = new Page()
  plain.ua = IOS18
  plain.window.isSecureContext = false
  plain.run(watchdog(SOURCE))
  plain.fire('load')
  assert.match(plain.card!.all().map((e) => e.text).join(' '), /couldn’t start.*needs a secure address/s)
})

test('what the city will need, where the browser plainly lacks it; nothing of the GPU under ?boot=tty', () => {
  const words = (p: Page) => { p.run(watchdog(SOURCE)); p.fire('load'); return p.card!.all().map((e) => e.text).join(' ') }
  const old = new Page('?map=lakefront')
  old.ua = IOS18
  assert.match(words(old), /^This iPhone needs iOS 26/, 'an iPhone before iOS 26: the test above has the whole card')
  const ipad = new Page()
  ipad.ua = IPAD17
  assert.match(words(ipad), /^This iPad needs iPadOS 26/)
  const plain = new Page()
  plain.window.isSecureContext = false
  assert.match(words(plain), /needs a secure address: open the page over https:\/\//)
  assert.match(words(new Page()), /needs WebGPU: a current Chrome, Edge or Brave, or Safari on macOS 26 or newer\./, 'no navigator.gpu')
  // Chrome on an iPhone (Safari's engine, no Version/ token) and an app's built-in browser there: never sent to Chrome.
  for (const ua of [
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/141.0.7390.96 Mobile/15E148 Safari/604.1',
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22G86 Instagram 400.0.0.29.92',
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1',
  ]) {
    const phone = new Page()
    phone.ua = ua
    const said = words(phone)
    assert.match(said, /needs WebGPU, which an iPhone has from iOS 26 on \(Settings > General > Software Update\); another browser does not add it\./, ua)
    assert.doesNotMatch(said, /Chrome|Edge|Brave/, 'an iPhone has no other engine to switch to')
  }
  const pad = new Page()
  pad.ua = 'Mozilla/5.0 (iPad; CPU OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/141.0.7390.96 Mobile/15E148 Safari/604.1'
  assert.match(words(pad), /which an iPad has from iPadOS 26 on/)
  // An iPad asked for the desktop site (Safari's default on an iPad) says it is a Mac; its touch points tell it apart
  // from one, and without WebGPU it is told what an iPad is told, and sent to no other browser. Its Version token
  // decides nothing: Chrome there sends a fixed old one, so with WebGPU it is told nothing more, whatever the token.
  // A Mac, which has no touch points, keeps the general line.
  const DESKTOP = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)'
  for (const tail of ['Version/17.6 Safari/605.1.15', 'Version/26.1 Safari/605.1.15', 'CriOS/141.0.7390.96 Version/11.1.1 Safari/605.1.15', 'CriOS/141.0.7390.96 Safari/605.1.15']) {
    const padAsMac = new Page()
    padAsMac.ua = `${DESKTOP} ${tail}`
    padAsMac.nav = { maxTouchPoints: 5 }
    const said = words(padAsMac)
    // Safari's own Version token below 26 says the iPadOS is older (the test above has that card whole); Chrome's
    // fixed old one says nothing, and a Safari of 26 or newer without WebGPU is told the iPad line last.
    if (tail.startsWith('Version/17')) assert.match(said, /^This iPad needs iPadOS 26/, tail)
    else assert.match(said, /needs WebGPU, which an iPad has from iPadOS 26 on \(Settings > General > Software Update\); another browser does not add it\./, tail)
    assert.doesNotMatch(said, /a current Chrome|Edge|Brave|macOS/, 'an iPad has no other engine to switch to')
    const withGpu = new Page()
    withGpu.ua = padAsMac.ua
    withGpu.nav = { maxTouchPoints: 5, gpu: {} }
    const told = words(withGpu)
    assert.doesNotMatch(told, /also needs|needs iPadOS 26/, `an iPad with WebGPU is told nothing more, whatever its Version token: ${tail}`)
  }
  const mac = new Page()
  mac.ua = `${DESKTOP} Version/18.6 Safari/605.1.15`
  mac.nav = { maxTouchPoints: 0 }
  assert.match(words(mac), /needs WebGPU: a current Chrome, Edge or Brave, or Safari on macOS 26 or newer\./, 'a Mac is a Mac')
  const phoneApp = new Page()
  phoneApp.ua = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148'
  phoneApp.window.__TAURI_INTERNALS__ = {}
  assert.doesNotMatch(words(phoneApp), /WebView2|Windows/, 'the iPhone app is not told to update Windows')
  const home = new Page()
  home.ua = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148'
  home.nav = { standalone: true }
  assert.match(words(home), /^This iPhone needs iOS 26/, 'a home-screen app has no Version/ token: no WebGPU there means an old iOS')
  const homeNew = new Page()
  homeNew.ua = home.ua
  homeNew.nav = { standalone: true, gpu: {} }
  assert.doesNotMatch(words(homeNew), /also needs/, 'a home-screen app with WebGPU is told nothing more')
  const app = new Page()
  app.window.__TAURI_INTERNALS__ = {}
  const appWords = words(app)
  assert.match(appWords, /needs WebGPU: update WebView2 \(Windows Update\) and the graphics driver/, 'the Windows app')
  assert.doesNotMatch(appWords, /Chrome|Safari/, 'the Windows app cannot switch browsers')
  const fine = new Page()
  fine.nav = { gpu: {} }
  assert.doesNotMatch(words(fine), /also needs/, 'a browser with WebGPU on a secure page is told nothing more')
  const tty = new Page('?boot=tty')
  tty.ua = old.ua
  assert.doesNotMatch(words(tty), /also needs|WebGPU|iOS 26/, 'the console needs no GPU and no iOS 26')
})

test('__bootFatal draws once, offers the console on ?boot=tty keeping the other query words, and Enter and A restart', () => {
  const p = new Page('?map=lakefront&boot=gui&players=2')
  p.run(watchdog(SOURCE))
  const fatal = p.window.__bootFatal as (t: string, l: string[], d: string, c: boolean) => void
  fatal('Crimson Noir: Agent City stopped', ['Something failed.'], 'Error: boom', true)
  fatal('again', [], '', false)
  assert.equal(p.body.children.length, 1, 'once')
  assert.deepEqual(p.buttons().map((b) => b.text), ['Restart', 'Open the console'])
  p.buttons()[1].click()
  assert.deepEqual(p.assigned, ['/play/index.html?boot=tty&map=lakefront&players=2'])
  // Enter outside a button restarts (a focused button takes Enter natively).
  p.fire('keydown', { key: 'Enter', target: { tagName: 'BODY' } })
  assert.equal(p.reloads, 1)
  p.fire('keydown', { key: 'Enter', target: { tagName: 'BUTTON' } })
  assert.equal(p.reloads, 1)
  // A pad's A: an edge, so the A held when the card appeared does nothing until it is let go.
  p.pads = [{ buttons: [{ pressed: true }] }]
  p.document.activeElement = p.buttons()[0]
  for (const f of p.intervals) f()
  assert.equal(p.reloads, 1, 'held from before: nothing')
  p.pads = [{ buttons: [{ pressed: false }] }]
  for (const f of p.intervals) f()
  p.pads = [{ buttons: [{ pressed: true }] }]
  for (const f of p.intervals) f()
  assert.equal(p.reloads, 2, 'a fresh press of A presses the focused Restart')
  // A second pad that shows up with A down (a browser reveals a pad on a press) presses nothing until it is let go.
  p.pads = [{ buttons: [{ pressed: false }] }, { buttons: [{ pressed: true }] }]
  for (const f of p.intervals) f()
  assert.equal(p.reloads, 2, 'a pad appearing with A down: nothing')
  p.pads = [{ buttons: [{ pressed: false }] }, { buttons: [{ pressed: false }] }]
  for (const f of p.intervals) f()
  p.pads = [{ buttons: [{ pressed: false }] }, { buttons: [{ pressed: true }] }]
  for (const f of p.intervals) f()
  assert.equal(p.reloads, 3, 'then let go and pressed: a press')
})

test('main.tsx hands React\'s uncaught errors to the watchdog and stands it down once it has run', () => {
  assert.match(MAIN, /createRoot\(document\.getElementById\('root'\)!, \{\n\s+\/\/[^\n]*\n[^\n]*\n\s+onUncaughtError\(error\) \{/)
  assert.match(MAIN, /window\.__bootFatal\?\.\(/)
  assert.match(MAIN, /<\/StrictMode>,\n\)\n\/\/[^\n]*\nwindow\.__bootDone = true\n/, 'right after render')
})
