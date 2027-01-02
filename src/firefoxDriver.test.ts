// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? The browser smoke test runs its scenarios in a real Firefox too (smoke.mjs --firefox), and
 * tools/browser/firefox.mjs is what puts the DevTools commands those scenarios are written in into the words Firefox
 * takes (WebDriver BiDi). A press put into the wrong words is a control that seems not to answer, or, worse, a check
 * that passes on a press nobody made. This holds the putting-into-words without a browser: each key, mouse and finger
 * event as the input Firefox is asked to make, a finger that stays down while another comes and goes, a Chrome switch
 * or a command Firefox has nothing for refused by name instead of left out, what the page logs and throws handed on as
 * the smoke reads it, a profile that reaches nothing but this machine, and a Firefox that will not start leaving words
 * and no profile behind. It also holds the job in ci.yml that runs it: on every change, on a driver of its own.
 * What breaks if it is removed? The Firefox job could press nothing, or stop running, and stay green.
 */
import assert from 'node:assert/strict'
import { chmodSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

const FF = await import(new URL('../tools/browser/firefox.mjs', import.meta.url).href)
const read = (path: string): string => readFileSync(new URL(path, import.meta.url), 'utf8')
const SMOKE = read('../tools/browser/smoke.mjs')

test('a key is the character it types, or WebDriver\'s own for a key that types nothing, and stays down until it is let go', () => {
  assert.deepEqual(FF.keyActions({ type: 'keyDown', code: 'KeyW', key: 'w' }), [{ type: 'key', id: 'keys', actions: [{ type: 'keyDown', value: 'w' }] }])
  assert.deepEqual(FF.keyActions({ type: 'keyUp', code: 'KeyW', key: 'w' }), [{ type: 'key', id: 'keys', actions: [{ type: 'keyUp', value: 'w' }] }])
  // Typing: the character goes down and up again in one command.
  assert.deepEqual(FF.keyActions({ type: 'char', text: 'é' })[0].actions, [{ type: 'keyDown', value: 'é' }, { type: 'keyUp', value: 'é' }])
  assert.equal(FF.keyOf('Shift'), '\uE008')
  assert.equal(FF.keyOf('Escape'), '\uE00C')
  assert.equal(FF.keyOf('Enter'), '\uE007')
  assert.equal(FF.keyOf(' '), ' ')
  // A key it does not know is a press that would never happen: refused, with its name.
  assert.throws(() => FF.keyOf('MediaPlayPause'), /MediaPlayPause/)
  assert.throws(() => FF.keyOf(''), /no WebDriver character/)
  assert.throws(() => FF.keyActions({ type: 'keyPress', key: 'w' }), /no such key event: keyPress/)
})

test('every named key the smoke presses has a character', () => {
  const pressed = new Set([...SMOKE.matchAll(/\.(?:tap|key)\((?:'key(?:Down|Up)', )?'\w+', '((?:[^'\\]|\\.)+)'/g)].map((m) => m[1]))
  assert.ok(pressed.size > 10, `${pressed.size} keys found in smoke.mjs`)
  for (const key of pressed) assert.doesNotThrow(() => FF.keyOf(key), `the key ${key}`)
})

test('the mouse moves to where the event is before its button goes down or up', () => {
  const [press] = FF.mouseActions({ type: 'mousePressed', x: 480.4, y: 151.6, button: 'left', buttons: 1 })
  assert.deepEqual(press, { type: 'pointer', id: 'mouse', parameters: { pointerType: 'mouse' }, actions: [{ type: 'pointerMove', x: 480, y: 152 }, { type: 'pointerDown', button: 0 }] })
  assert.deepEqual(FF.mouseActions({ type: 'mouseMoved', x: 1, y: 2 })[0].actions, [{ type: 'pointerMove', x: 1, y: 2 }])
  assert.deepEqual(FF.mouseActions({ type: 'mouseReleased', x: 3, y: 4 })[0].actions, [{ type: 'pointerMove', x: 3, y: 4 }, { type: 'pointerUp', button: 0 }])
  assert.throws(() => FF.mouseActions({ type: 'mouseWheel', x: 0, y: 0 }), /no such mouse event: mouseWheel/)
})

test('two fingers: one holds the stick while the other comes, taps and goes, each an input of its own', () => {
  type Did = { sources: { id: string; parameters: { pointerType: string }; actions: unknown[] }[]; fingers: Map<number, [number, number]> }
  const did = (e: object, down?: Did['fingers']): Did => FF.touchActions(e, down)
  const what = (d: Did) => d.sources.map((s) => [s.id, ...s.actions.map((a) => { const t = a as { type: string; x?: number; y?: number }; return t.type === 'pointerMove' ? `to ${t.x},${t.y}` : t.type })])
  let d = did({ type: 'touchStart', touchPoints: [{ id: 1, x: 100, y: 300 }] })
  assert.deepEqual(what(d), [['finger-1', 'to 100,300', 'pointerDown']])
  assert.equal(d.sources[0].parameters.pointerType, 'touch')
  d = did({ type: 'touchMove', touchPoints: [{ id: 1, x: 100, y: 240 }] }, d.fingers)
  assert.deepEqual(what(d), [['finger-1', 'to 100,240']])
  // The second finger's touchStart lists both, as DevTools has it: the first, where it was, is left alone.
  d = did({ type: 'touchStart', touchPoints: [{ id: 1, x: 100, y: 240 }, { id: 3, x: 700, y: 300 }] }, d.fingers)
  assert.deepEqual(what(d), [['finger-3', 'to 700,300', 'pointerDown']])
  // Lifted while the first stays down: a touchEnd that lists the lifted finger lets go that one alone.
  d = did({ type: 'touchEnd', touchPoints: [{ id: 3, x: 700, y: 300 }] }, d.fingers)
  assert.deepEqual(what(d), [['finger-3', 'pointerUp']])
  assert.deepEqual([...d.fingers.keys()], [1])
  // A touchEnd that lists none lets go what is left, and one with nothing down does nothing.
  d = did({ type: 'touchEnd', touchPoints: [] }, d.fingers)
  assert.deepEqual(what(d), [['finger-1', 'pointerUp']])
  assert.deepEqual(what(did({ type: 'touchEnd', touchPoints: [] }, d.fingers)), [])
  // A finger that never came down is not moved, and the map handed in is not changed.
  assert.deepEqual(what(did({ type: 'touchMove', touchPoints: [{ id: 9, x: 1, y: 1 }] })), [])
  const kept = new Map<number, [number, number]>([[1, [5, 5]]])
  did({ type: 'touchEnd', touchPoints: [] }, kept)
  assert.equal(kept.size, 1)
  assert.throws(() => FF.touchActions({ type: 'touchTap', touchPoints: [] }), /no such touch event: touchTap/)
})

test('what the page logs, throws or is told by Firefox reaches the smoke as it reads Chrome\'s, and so does a file it asks for', () => {
  const eventOf = (params: object) => FF.eventOf({ method: 'log.entryAdded', params })
  assert.deepEqual(eventOf({ type: 'console', method: 'error', level: 'error', text: 'THREE.TSL: no' }), { method: 'Runtime.consoleAPICalled', params: { type: 'error', args: [{ type: 'string', value: 'THREE.TSL: no' }] } })
  // DevTools' word for console.warn is 'warning'.
  assert.equal(eventOf({ type: 'console', method: 'warn', level: 'warn', text: 'x' }).params.type, 'warning')
  const thrown = eventOf({ type: 'javascript', level: 'error', text: 'Error: late', stackTrace: { callFrames: [{ url: 'http://127.0.0.1/', lineNumber: 7, columnNumber: 3 }] } })
  assert.equal(thrown.method, 'Runtime.exceptionThrown')
  assert.match(thrown.params.exceptionDetails.exception.description, /^Error: late \(http:\/\/127\.0\.0\.1\/:7:3\)$/)
  // Firefox's own warning about the page (its WebGPU says there what it refused) is a line of the console, no exception.
  const told = eventOf({ type: 'javascript', level: 'warn', text: 'WebGPU uncaptured error' })
  assert.deepEqual([told.method, told.params.type, told.params.args[0].value], ['Runtime.consoleAPICalled', 'warning', 'WebGPU uncaptured error'])
  // And a request nobody answered (a model server that is not running) is none of the page's exceptions, whatever its level.
  const refused = eventOf({ type: 'javascript', level: 'error', text: 'Cross-Origin Request Blocked: The Same Origin Policy disallows reading the remote resource at http://localhost:11434/api/tags.' })
  assert.deepEqual([refused.method, refused.params.type], ['Runtime.consoleAPICalled', 'error'])
  // Nor is what it logs when the page ends the model's worker (no value, no place); a page that throws nothing at all is.
  const ended = { type: 'javascript', level: 'error', text: 'uncaught exception: undefined' }
  assert.deepEqual([eventOf(ended).method, eventOf(ended).params.type], ['Runtime.consoleAPICalled', 'error'])
  const threw = eventOf({ ...ended, stackTrace: { callFrames: [{ url: 'http://127.0.0.1/', lineNumber: 18, columnNumber: 58 }] } })
  assert.equal(threw.method, 'Runtime.exceptionThrown')
  assert.equal(eventOf({ ...ended, text: 'Error: a worker of the page stopped' }).method, 'Runtime.exceptionThrown', 'an error of a worker\'s own, whose stack Firefox does not send')
  assert.equal(eventOf({ type: 'network', text: 'x' }), null)
  assert.equal(FF.eventOf({ method: 'network.beforeRequestSent', params: {} }), null)
  assert.deepEqual(FF.eventOf({ method: 'input.fileDialogOpened', params: { multiple: true, element: { type: 'node', sharedId: 'f.1' } } }), { method: 'Page.fileChooserOpened', params: { mode: 'selectMultiple', backendNodeId: 'f.1' } })
  // The smoke's Page listens for exactly these.
  for (const e of ['Runtime.exceptionThrown', 'Runtime.consoleAPICalled', 'Page.fileChooserOpened']) assert.match(SMOKE, new RegExp(`\\b(?:browser|this\\.b)\\.on\\('${e.replace('.', '\\.')}'`), e)
})

test('Chrome\'s switches are put into Firefox\'s preferences, and one it has nothing for is refused', () => {
  const mic = /const FAKE_MIC = \[([^\]]*)\]/.exec(SMOKE)
  assert.ok(mic, 'smoke.mjs has FAKE_MIC')
  const switches = [...mic[1].matchAll(/'([^']+)'/g)].map((m) => m[1])
  assert.deepEqual(FF.prefsOf(switches), { 'media.navigator.streams.fake': true, 'media.navigator.permission.disabled': true })
  assert.deepEqual(FF.prefsOf([]), {})
  assert.throws(() => FF.prefsOf(['--disable-features=Translate']), /--disable-features=Translate/)
})

test('a profile reaches nothing but this machine, and holds the preferences it was given over its own', () => {
  const js: string = FF.userJs({ ...FF.WEBGPU_ON, 'network.proxy.http_port': 10 })
  const pref = (name: string): unknown => { const m = new RegExp(`^user_pref\\("${name.replaceAll('.', '\\.')}", (.*)\\);$`, 'm').exec(js); return m ? JSON.parse(m[1]) : undefined }
  assert.equal(pref('network.proxy.type'), 1, 'a proxy set by hand')
  for (const kind of ['http', 'ssl', 'socks']) assert.equal(pref(`network.proxy.${kind}`), '127.0.0.1', kind)
  assert.equal(pref('network.proxy.ssl_port'), 9, 'where nothing listens')
  assert.equal(pref('network.proxy.http_port'), 10)
  assert.equal(pref('dom.webgpu.enabled'), true)
  assert.equal(js.match(/network\.proxy\.http_port/g)?.length, 1)
})

test('a Firefox that ends before it listens is an error in its own words, and leaves no profile behind', { skip: process.platform === 'win32' && 'the stand-in is a shell script' }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'firefox-driver-test-'))
  try {
    const firefox = join(dir, 'firefox')
    writeFileSync(firefox, '#!/bin/sh\necho "no display, no luck" >&2\nexit 3\n')
    chmodSync(firefox, 0o755)
    const profiles = () => readdirSync(tmpdir()).filter((n) => n.startsWith('agent-city-firefox-'))
    const before = new Set(profiles())
    await assert.rejects(FF.Firefox.launch(firefox, { env: { PATH: process.env.PATH } }), /ended \(3\) before it listened: .*no display, no luck/)
    assert.deepEqual(profiles().filter((n) => !before.has(n)), [])
    assert.equal(FF.findFirefox(firefox), firefox)
    assert.equal(FF.findFirefox(join(dir, 'not-there')), null)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('the smoke opens Firefox for every scenario under --firefox, reads its compiler\'s word on every shader, and has no iPhone for it', () => {
  const open = /^async function open\([^)]*\) \{\n(?:.*\n)*?\}$/m.exec(SMOKE)?.[0] ?? ''
  assert.match(open, /FIREFOX \? await Firefox\.launch\(chrome, \{ width, height, args, touch, webgpu \}\) : await Browser\.launch\(/)
  assert.match(open, /if \(FIREFOX && mobile\) throw new Error/)
  assert.match(open, /if \(FIREFOX\) await b\.send\('Page\.addScriptToEvaluateOnNewDocument', \{ source: SHADER_WORDS \}\)/)
  // Every scenario a plain run takes is one the smoke has, its own three and the controls among them.
  const runs = /^const FIREFOX_RUNS = \[([^\]]*)\]$/m.exec(SMOKE)
  assert.ok(runs, 'smoke.mjs has FIREFOX_RUNS')
  const names = [...runs[1].matchAll(/'(\w+)'/g)].map((m) => m[1])
  for (const n of ['engine', 'nogpu', 'mind', 'controls', 'launcher']) assert.ok(names.includes(n), `${n} runs in Firefox`)
  const own = SMOKE.slice(SMOKE.indexOf('\nconst IN_FIREFOX = {\n'))
  const shared = SMOKE.slice(SMOKE.indexOf('\nconst SCENARIOS = {\n'), SMOKE.indexOf('\nconst IN_FIREFOX = {\n'))
  for (const n of names) assert.ok(new RegExp(`^  async ${n}\\((?:chrome|firefox)[,)]`, 'm').test(own.slice(0, own.indexOf('\n}\n')) + shared), n)
  assert.match(SMOKE, /\?\? \(FIREFOX \? FIREFOX_RUNS : undefined\)\n/)
})

test('ci runs it on every change: the runner\'s own Firefox, on a driver that needs no graphics card, its pictures kept', () => {
  const ci = read('../.github/workflows/ci.yml')
  const job = /^  firefox:\n(?: {4}.*\n|\n)+/m.exec(ci)?.[0] ?? ''
  assert.ok(job, 'ci.yml has a firefox job')
  assert.doesNotMatch(job, /continue-on-error|^\s+if: (?!always\(\))/m, 'it blocks like the others')
  assert.match(job, /mesa-vulkan-drivers pulseaudio\n/)
  // The sound output is one nobody hears, and the check is told where it is.
  assert.match(job, /module-null-sink/)
  assert.match(job, /socket=\$PULSE /)
  assert.match(job, /echo "PULSE_SERVER=unix:\$PULSE" >> "\$GITHUB_ENV"\n/)
  assert.match(job, /run: sh tools\/selfheal\/checks\.sh page-build page-firefox\n/)
  assert.match(read('../tools/selfheal/checks.sh'), /\n {4}page-firefox\)\s+node tools\/browser\/smoke\.mjs --firefox \$\{BROWSER_SHOTS:\+--out "\$BROWSER_SHOTS"\} ;;\n/)
  assert.match(job, /persist-credentials: false/)
})
