// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? The browser smoke test (tools/browser/smoke.mjs) waits for animation frames between a
 * press and what the press did, on a software graphics adapter that draws the big desktop's city once in about three
 * seconds on a fast runner and once in six on a slow one. Its wait for ten frames had one limit of sixty seconds for
 * the ten together, so it was a limit on the runner: it passed at 26 to 57 s in seven runs of 2026-12-19 and failed
 * main's own run on the slowest. This holds the wait to what it is for, without a browser: the limit is on one frame
 * (a page still drawing is waited for, a page that stopped fails within one limit and says how many frames had
 * come), frames that come many at a time are not waited for one by one, a page that counts no frames fails at once,
 * and any other failure is passed on as it is. It also holds the two parts that make a thin margin visible while a
 * run is still green: the driver (tools/browser/cdp.mjs) tells of every wait that ends, and the smoke lists the met
 * waits that took more than half their limit, the nearest first, after each scenario.
 * What breaks if it is removed? The wait could go back to one limit for all its frames, or stop failing on a page
 * that draws nothing, and the first to say so would be a red browser job an hour later on a slow runner.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PassThrough } from 'node:stream'
import { test } from 'node:test'

const SMOKE = readFileSync(new URL('../tools/browser/smoke.mjs', import.meta.url), 'utf8')

/** A constant of the smoke by its name, as a number. */
const constant = (name: string): number => {
  const m = new RegExp(`^const ${name} = ([\\d_.]+)$`, 'm').exec(SMOKE)
  assert.ok(m, `smoke.mjs has ${name}`)
  return Number(m[1].replaceAll('_', ''))
}
const FRAME_STALL_MS = constant('FRAME_STALL_MS')
const NEAR_LIMIT = constant('NEAR_LIMIT')

type FakePage = { eval(x: string): Promise<unknown>; waitFor(x: string, ms: number): Promise<unknown> }
/** Page.frames as the smoke has it, built from its source: the smoke starts a browser when it is loaded, so it is not imported. */
const frames = (() => {
  const m = /^ {2}async frames\(n\) \{\n(?:.*\n)*? {2}\}$/m.exec(SMOKE)
  assert.ok(m, 'smoke.mjs has Page.frames')
  return new Function('FRAME_STALL_MS', `return ${m[0].trim().replace(/^async frames/, 'async function frames')}`)(FRAME_STALL_MS) as (this: FakePage, n: number) => Promise<void>
})()

type Wait = { expression: string; ms: number; took: number }
/** nearLimit as the smoke has it. */
const nearLimit = (() => {
  const m = /^function nearLimit\([^)]*\) \{\n(?:.*\n)*?\}$/m.exec(SMOKE)
  assert.ok(m, 'smoke.mjs has nearLimit')
  return new Function('NEAR_LIMIT', `${m[0]}\nreturn nearLimit`)(NEAR_LIMIT) as (list: Wait[], share?: number) => string[]
})()

/**
 * A page on a clock of its own: `count(ms)` is how many frames it has drawn `ms` after the start, and its waitFor
 * polls as the driver's does (every 250 ms, the limit checked after a miss), moving the clock instead of sleeping.
 */
function page(count: (ms: number) => number | undefined) {
  const state = { clock: 0, waits: [] as { expression: string; ms: number; took: number }[] }
  const read = (x: string) => new Function('window', `return (${x})`)({ __smokeFrames: count(state.clock) }) as unknown
  const p: FakePage = {
    eval: async (x) => read(x),
    waitFor: async (x, ms) => {
      const start = state.clock
      for (;;) {
        const v = read(x)
        if (v) { state.waits.push({ expression: x, ms, took: state.clock - start }); return v }
        if (state.clock > start + ms) throw new Error(`timed out after ${ms} ms waiting for ${x}`)
        state.clock += 250
      }
    },
  }
  return { p, state }
}

test('the limit is the one the red run met: sixty seconds, on a frame', () => {
  assert.equal(FRAME_STALL_MS, 60_000)
  // No wait of the smoke names the frame count against a number of its own any more: every one goes through frames().
  const direct = [...SMOKE.matchAll(/waitFor\(`window\.__smokeFrames[^`]*`, ([\w_]+)\)/g)].map((m) => m[1])
  assert.deepEqual(direct, ['FRAME_STALL_MS'], 'the one wait on the frame count is frames() own, on the stall limit')
})

test('ten frames at six and a half seconds each are waited for: the runner that failed main is slow, not stopped', async () => {
  const { p, state } = page((ms) => 3529 + Math.floor(ms / 6500))
  await frames.call(p, 10)
  assert.ok(state.clock > 60_000, `the ten took ${state.clock} ms, more than the old limit for all of them`)
  assert.ok(state.clock <= 10 * 6500 + 250, `and no longer than the frames themselves (${state.clock} ms)`)
  assert.ok(state.waits.every((w) => w.ms === FRAME_STALL_MS), 'each wait is on the stall limit, never on a multiple of it')
  assert.ok(state.waits.every((w) => w.took <= 6500 + 250), 'and each took one frame')
  assert.equal(state.waits.length, 10)
})

test('a page that stops drawing fails within one limit and says how many frames had come', async () => {
  const { p, state } = page((ms) => 100 + Math.min(3, Math.floor(ms / 3000)))
  await assert.rejects(() => frames.call(p, 10), (e: Error) => {
    assert.match(e.message, /^no animation frame in 60000 ms, after 3 of the 10 frames waited for$/)
    return true
  })
  assert.ok(state.clock <= 3 * 3000 + FRAME_STALL_MS + 500, `it gave up ${state.clock - 9000} ms after the last frame`)
})

test('a page that never draws fails after one limit, not after one for each frame asked for', async () => {
  const { p, state } = page(() => 7)
  await assert.rejects(() => frames.call(p, 90), /after 0 of the 90 frames waited for/)
  assert.ok(state.clock <= FRAME_STALL_MS + 500, `${state.clock} ms`)
})

test('frames that come many at a time are counted together', async () => {
  const { p, state } = page((ms) => Math.floor(ms / 16))
  await frames.call(p, 90)
  assert.ok(state.waits.length <= 9, `${state.waits.length} waits for 90 frames at 60 a second`)
  assert.ok(state.clock <= 90 * 16 + 500, `${state.clock} ms for a second and a half of frames`)
})

test('the frames asked for are all waited for, none taken on trust', async () => {
  for (const n of [1, 2, 3, 10, 30]) {
    const { p, state } = page((ms) => 40 + Math.floor(ms / 1000))
    await frames.call(p, n)
    assert.ok(state.clock >= n * 1000, `frames(${n}) came back after ${state.clock} ms of a page drawing once a second`)
  }
})

test('a page that counts no frames fails at once', async () => {
  const { p, state } = page(() => undefined)
  await assert.rejects(() => frames.call(p, 3), /the page counts no animation frames/)
  assert.equal(state.clock, 0)
})

test('any other failure of the wait is passed on as it is', async () => {
  const gone = new Error('the browser exited')
  const p: FakePage = { eval: async () => 12, waitFor: async () => { throw gone } }
  await assert.rejects(() => frames.call(p, 3), (e) => e === gone)
})

test('the waits listed are the met ones past half their limit, the nearest to it first', () => {
  assert.equal(NEAR_LIMIT, 0.5)
  const lines = nearLimit([
    { expression: 'a', ms: 60_000, took: 30_000 },
    { expression: 'b', ms: 60_000, took: 30_001 },
    { expression: 'c', ms: 240_000, took: 228_000 },
    { expression: 'd', ms: 30_000, took: 200 },
    { expression: 'window.__smokeFrames > 3529\n      && window.__smokeFrames', ms: 60_000, took: 52_800 },
  ])
  assert.deepEqual(lines, [
    '95 % of its limit (228.0 of 240 s): c',
    '88 % of its limit (52.8 of 60 s): window.__smokeFrames > 3529 && window.__smokeFrames',
    '50 % of its limit (30.0 of 60 s): b',
  ])
  assert.deepEqual(nearLimit([]), [])
  const long = nearLimit([{ expression: 'x'.repeat(400), ms: 1000, took: 900 }])
  assert.equal(long[0], `90 % of its limit (0.9 of 1 s): ${'x'.repeat(160)}`)
})

test('every browser the smoke opens is heard, and each scenario lists its own near waits', () => {
  const open = /^async function open\(chrome[^\n]*\n(?:.*\n)*?\}$/m.exec(SMOKE)
  assert.ok(open, 'smoke.mjs has open()')
  assert.match(open[0], /const b = await Browser\.launch\([^\n]*\n {2}b\.onWait = heardWait\n/, 'open() gives the browser the listener before anything waits')
  const launches = [...SMOKE.matchAll(/Browser\.launch\(/g)].length
  assert.equal(launches, 1, 'every scenario starts its browser through open()')
  assert.match(SMOKE, /^const heardWait = \(expression, ms, took, met\) => \{ if \(met\) waits\.push\(\{ expression, ms, took \}\) \}$/m, 'a wait that timed out is the failed check itself, not a near one')
  const loop = /for \(const name of chosen\) \{\n(?:.*\n)*? {4}\}/.exec(SMOKE)
  assert.ok(loop, 'smoke.mjs runs its scenarios in a loop')
  const order = ['waits = []', 'await run(chrome, origin, port)', 'for (const line of nearLimit(waits)) info(`${name}: a wait passed at ${line}`)'].map((s) => loop[0].indexOf(s))
  assert.ok(order.every((i) => i >= 0) && order[0] < order[1] && order[1] < order[2], `emptied before the scenario, listed after it (${order.join(', ')})`)
})

test('the boot veil has two minutes to go: its wait took 22.7 s of its 30 in ci on a runner of middling speed', () => {
  const VEIL_MS = constant('VEIL_MS')
  assert.ok(VEIL_MS >= 4 * 25_100, `four times the longest seen, 25.1 s: ${VEIL_MS} ms`)
  assert.ok(VEIL_MS <= constant('QUIET_SETTLE_MS') * 12, 'and not so long that a veil that stays is waited for past the job')
  const booted = /^ {2}async booted\(\) \{\n(?:.*\n)*? {2}\}$/m.exec(SMOKE)
  assert.ok(booted, 'smoke.mjs has Page.booted')
  assert.match(booted[0], /await this\.waitFor\(`!document\.querySelector\('\.boot-veil'\)`, VEIL_MS\)\n/, 'booted() waits for the veil by that limit')
})

test('the quiet screen\'s fades have twenty seconds to end: one took 5.8 s of its 8 in ci on a runner of usual speed', () => {
  const QUIET_SETTLE_MS = constant('QUIET_SETTLE_MS')
  assert.ok(QUIET_SETTLE_MS >= 2 * 1.7 * 5_800, `twice what a slow runner would take, 1.7 times 5.8 s: ${QUIET_SETTLE_MS} ms`)
  assert.match(SMOKE, /^ {6}const off = async \(level, ms = QUIET_SETTLE_MS\) => \{$/m, 'the wait for a level takes it unless a row gives its own')
  assert.match(SMOKE, /q\.off\(q\.AT_REST, FADE\.touchLingerMs \+ QUIET_SETTLE_MS\)/, 'and the rest after a touch adds it to the linger')
  assert.doesNotMatch(SMOKE, /\boff\([^\n]*8_000\)/, 'no fade is left on the old eight seconds')
})

// tools/ is plain JavaScript with no types; a computed specifier keeps the page's typecheck off it.
const CDP: string = '../tools/browser/cdp.mjs'
type Heard = [expression: string, ms: number, took: number, met: boolean]
type Driver = { onWait: ((...a: Heard) => void) | null; sessionId: string; waitFor(x: string, ms: number, every?: number): Promise<unknown> }
const { Browser } = (await import(CDP)) as { Browser: new (child: unknown, profile: string) => Driver }

/** A browser whose page answers every Runtime.evaluate with `answer(expression)`: the driver's own pipe, no process. */
function driver(answer: (expression: string) => unknown): Driver {
  const toBrowser = new PassThrough(), fromBrowser = new PassThrough(), stderr = new PassThrough()
  let buffer = Buffer.alloc(0)
  toBrowser.on('data', (chunk: Buffer) => {
    buffer = Buffer.concat([buffer, chunk])
    for (let end = buffer.indexOf(0); end >= 0; end = buffer.indexOf(0)) {
      const msg = JSON.parse(buffer.subarray(0, end).toString('utf8')) as { id: number; method: string; params: { expression: string } }
      buffer = buffer.subarray(end + 1)
      assert.equal(msg.method, 'Runtime.evaluate')
      fromBrowser.write(`${JSON.stringify({ id: msg.id, result: { result: { value: answer(msg.params.expression) } } })}\0`)
    }
  })
  return new Browser({ stdio: [null, null, stderr, toBrowser, fromBrowser], stderr, on() {}, kill() {} }, '')
}

test('the driver tells of a wait that is met: what it waited for, its limit, how long it took', async () => {
  let asked = 0
  const b = driver(() => (++asked >= 3 ? 41 : 0))
  const heard: Heard[] = []
  b.onWait = (...a) => heard.push(a)
  assert.equal(await b.waitFor('window.ready', 2000, 5), 41)
  assert.equal(heard.length, 1)
  const [expression, ms, took, met] = heard[0]
  assert.deepEqual([expression, ms, met], ['window.ready', 2000, true])
  assert.ok(took >= 10 && took < 2000, `two polls of 5 ms before the third answer: ${took} ms`)
})

test('the driver tells of a wait that times out too, and throws what it always threw', async () => {
  const b = driver(() => 0)
  const heard: Heard[] = []
  b.onWait = (...a) => heard.push(a)
  await assert.rejects(() => b.waitFor('window.never', 30, 5), /^Error: timed out after 30 ms waiting for window\.never$/)
  assert.equal(heard.length, 1)
  assert.deepEqual([heard[0][0], heard[0][1], heard[0][3]], ['window.never', 30, false])
  assert.ok(heard[0][2] > 30, `it took its whole limit: ${heard[0][2]} ms`)
})

test('with nobody listening the driver waits as before', async () => {
  const b = driver((x) => (x === '1 + 1' ? 2 : 0))
  assert.equal(b.onWait, null)
  assert.equal(await b.waitFor('1 + 1', 1000, 5), 2)
  await assert.rejects(() => b.waitFor('0', 20, 5), /timed out after 20 ms waiting for 0/)
})
