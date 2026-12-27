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
 * waits that took more than half their limit, the nearest first, after each scenario. And it holds the wait the
 * `controls` scenario has for what a control did (Page.shown), whose limit is of two parts, seconds and frames: such
 * a wait was first listed at 2.8 s of its 3 (a button of the pad, held until the page shows what it did), and on a
 * machine nearly twice as slow as ci's slowest three of them ran out on a page with nothing wrong (the realm's second
 * once, a car's first half metre twice), and one of those half metres failed three checks.
 * What breaks if it is removed? The wait could go back to one limit for all its frames, or stop failing on a page
 * that draws nothing, or what a control did could again be waited for by the clock alone, and the first to say so
 * would be a red browser job an hour later on a slow runner.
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

type Wait = { expression: string; ms: number; took: number; drawn?: number; of?: number; still?: number }
/** nearLimit as the smoke has it. */
const nearLimit = (() => {
  const m = /^function nearLimit\([^)]*\) \{\n(?:.*\n)*?\}$/m.exec(SMOKE)
  assert.ok(m, 'smoke.mjs has nearLimit')
  return new Function('NEAR_LIMIT', 'FRAME_STALL_MS', `${m[0]}\nreturn nearLimit`)(NEAR_LIMIT, FRAME_STALL_MS) as (list: Wait[], share?: number) => string[]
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
  assert.match(open[0], /const b = FIREFOX \? await Firefox\.launch\([^\n]*\) : await Browser\.launch\([^\n]*\n {2}b\.onWait = heardWait\n/, 'open() gives the browser the listener before anything waits, a Chrome or a Firefox')
  for (const kind of ['Browser', 'Firefox']) assert.equal(SMOKE.split(`${kind}.launch(`).length - 1, 1, `every scenario starts its ${kind} through open()`)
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

const SHOWN_FPS = constant('SHOWN_FPS')
/** The frames Page.shown gives a wait of `ms`: what its seconds hold at SHOWN_FPS. */
const framesOf = (ms: number) => Math.ceil(ms / 1000 * SHOWN_FPS)
type ShownPage = { eval(x: string): Promise<unknown>; b: { closed: boolean } }
type Shown = (this: ShownPage, expression: string, ms?: number, every?: number) => Promise<unknown>

/**
 * Page.shown as the smoke has it, on a clock of the test's own: the smoke's `Date` and `setTimeout` are put in its
 * place, so a wait of a minute takes no time here. `at(ms)` is the page at that moment: how many frames it has drawn
 * and what the expression waited for reads (a function is called, to throw as a page's question can); `lag(ms)` is
 * how long the page takes to answer a look begun then. The smoke's clock does not begin at nought (a wait is timed
 * from its own start, not from the clock's), and it has an end: the loop under test is all promises, so a wait that
 * never gave up would hold the whole run with no test named, and here it fails the test it is in.
 */
const T0 = 1_766_000_000_000
function shownOn(at: (ms: number) => { frames: unknown; value: unknown }, gone: (ms: number) => boolean = () => false, lag: (ms: number) => number = () => 0) {
  const m = /^ {2}async shown\(expression, ms = 60_000, every = 250\) \{\n(?:.*\n)*? {2}\}$/m.exec(SMOKE)
  assert.ok(m, 'smoke.mjs has Page.shown')
  const state = { clock: 0, waits: [] as Wait[], asked: 0, together: 0, order: [] as string[] }
  const sleep = (fn: () => void, ms: number) => {
    state.clock += ms
    if (state.clock > 3_600_000) throw new Error('the wait went on for an hour of the test\'s clock: it never gives up')
    fn()
  }
  const shown = new Function('SHOWN_FPS', 'FRAME_STALL_MS', 'waits', 'Date', 'setTimeout', `return ${m[0].trim().replace(/^async shown/, 'async function shown')}`)(
    SHOWN_FPS, FRAME_STALL_MS, state.waits, { now: () => T0 + state.clock }, sleep) as Shown
  const b = { get closed() { return gone(state.clock) } }
  const read = (v: unknown) => (typeof v === 'function' ? (v as () => unknown)() : v)
  let flying = 0
  const p: ShownPage = {
    b,
    eval: async (x) => {
      if (b.closed) throw new Error('the browser exited')
      state.order.push(x)
      if (x !== 'window.__smokeFrames') state.clock += lag(state.clock)
      state.together = Math.max(state.together, ++flying)
      try {
        // (A question is answered a turn after it is asked, as a page's is: two asked together are both out by then.)
        await null
        const now = at(state.clock)
        if (x === 'window.__smokeFrames') return read(now.frames)
        state.asked++
        return read(now.value)
      } finally { flying-- }
    },
  }
  return { state, wait: (expression: string, ms?: number) => shown.call(p, expression, ms) }
}

test('a wait for what a control did has seconds and frames: on a machine that draws fast the seconds are its limit, as before', async () => {
  // Sixty frames a second: the frames of a three second wait are drawn in a fraction of it, and it still has its seconds.
  const late = shownOn((ms) => ({ frames: Math.floor(ms / 16), value: ms >= 2500 ? 'there' : null }))
  assert.equal(await late.wait('x', 3000), 'there', 'it answers what the page read, as waitFor does')
  assert.ok(late.state.clock >= 2500 && late.state.clock <= 2750, `met at ${late.state.clock} ms, long after its last frame was drawn`)
  const never = shownOn((ms) => ({ frames: Math.floor(ms / 16), value: 0 }))
  await assert.rejects(() => never.wait('window.never', 3000), /^Error: timed out after 3000 ms and \d+ frames waiting for window\.never$/)
  assert.ok(never.state.clock > 3000 && never.state.clock <= 3250, `it gave up after its seconds, no later: ${never.state.clock} ms`)
  assert.deepEqual(never.state.waits, [], 'and a wait that timed out is the failed check itself, not a near one')
  // The look that comes past both parts still counts, as waitFor's last look does.
  const last = shownOn((ms) => ({ frames: Math.floor(ms / 16), value: ms > 3000 }))
  assert.equal(await last.wait('x', 3000), true)
})

test('on a machine that draws a frame in two and a half seconds the frames are its limit: the press is not let go at three seconds', async () => {
  const frames = framesOf(3000)
  // What the pad's wait met in ci at 2.8 s of its 3: here the page shows the step at 9 s, on its fourth frame.
  const slow = shownOn((ms) => ({ frames: 700 + Math.floor(ms / 2500), value: ms >= 9000 }))
  assert.equal(await slow.wait('stepped', 3000), true)
  assert.ok(slow.state.clock >= 9000 && slow.state.clock <= 9250, `met at ${slow.state.clock} ms, past the three seconds`)
  assert.deepEqual(slow.state.waits, [{ expression: 'stepped', ms: 3000, took: slow.state.clock, drawn: 3, of: frames, still: 2500 }],
    'kept for the list of near waits with what it counted: its frames, and the longest the page went without one')
  // And one that never comes is given its frames, each as long as it takes, and no more.
  const never = shownOn((ms) => ({ frames: 700 + Math.floor(ms / 2500), value: null }))
  await assert.rejects(() => never.wait('stepped', 3000), new RegExp(`^Error: timed out after 3000 ms and ${frames} frames waiting for stepped$`))
  assert.ok(never.state.clock >= frames * 2500 && never.state.clock <= frames * 2500 + 250, `it gave up on its last frame: ${never.state.clock} ms`)
})

test('the frames are what the wait\'s seconds hold at SHOWN_FPS, counted from the call; with no limit named it has a minute', async () => {
  for (const ms of [3000, 10_000, 30_000]) {
    const never = shownOn((t) => ({ frames: 5000 + Math.floor(t / 4000), value: '' }))
    await assert.rejects(() => never.wait('x', ms), new RegExp(`^Error: timed out after ${ms} ms and ${framesOf(ms)} frames waiting for x$`))
    assert.ok(never.state.clock >= framesOf(ms) * 4000 && never.state.clock <= framesOf(ms) * 4000 + 250, `${never.state.clock} ms for ${framesOf(ms)} frames at four seconds each`)
  }
  const plain = shownOn((t) => ({ frames: Math.floor(t / 16), value: 0 }))
  await assert.rejects(() => plain.wait('x'), /^Error: timed out after 60000 ms and \d+ frames waiting for x$/)
  assert.ok(plain.state.clock > 60_000 && plain.state.clock <= 60_250, `waitFor's own minute: ${plain.state.clock} ms`)
})

test('past its seconds a page that has stopped drawing is not waited for', async () => {
  // Three frames, then nothing: the wait ends one stall limit after the last frame, and says how far the frames got.
  const stopped = shownOn((ms) => ({ frames: 40 + Math.min(3, Math.floor(ms / 2000)), value: false }))
  await assert.rejects(() => stopped.wait('x', 3000), new RegExp(`^Error: no animation frame in 60000 ms, after 3 of the ${framesOf(3000)} frames given to x$`))
  assert.ok(stopped.state.clock > 6000 + FRAME_STALL_MS && stopped.state.clock <= 6000 + FRAME_STALL_MS + 500, `${stopped.state.clock} ms`)
  assert.deepEqual(stopped.state.waits, [], 'a wait that ended on a stopped page is not a met one')
  // Within its seconds a wait is on the clock alone, as it was: a page still for longer than the stall limit is not failed early.
  const still = shownOn((ms) => ({ frames: 40, value: ms >= 80_000 ? 1 : 0 }))
  assert.equal(await still.wait('x', 90_000), 1)
  const frozen = shownOn(() => ({ frames: 40, value: 0 }))
  await assert.rejects(() => frozen.wait('x', 90_000), new RegExp(`no animation frame in 60000 ms, after 0 of the ${framesOf(90_000)} frames given to x`))
  assert.ok(frozen.state.clock > 90_000 && frozen.state.clock <= 90_250, `at the end of its seconds: ${frozen.state.clock} ms`)
})

test('a page that counts no frames fails the wait at once, and the two questions go to the page together', async () => {
  const none = shownOn(() => ({ frames: undefined, value: true }))
  await assert.rejects(() => none.wait('x', 3000), /the page counts no animation frames \(window\.__smokeFrames is undefined\)/)
  assert.equal(none.state.clock, 0)
  assert.deepEqual(none.state.waits, [])
  // One after the other, each would wait its turn behind a frame in the making, and a button held until the page
  // shows what it did would be let go a frame late: the pad's menu takes that for a second press.
  const met = shownOn((ms) => ({ frames: Math.floor(ms / 16), value: true }))
  await met.wait('x', 3000)
  assert.equal(met.state.together, 2, 'the expression and the count are out at once')
  assert.equal(met.state.asked, 1, 'and the expression is asked once a look, as waitFor asks it')
  assert.deepEqual(met.state.order, ['window.__smokeFrames', 'x'], 'the count first: its frames were all drawn before the expression was looked at')
})

test('the wait is timed by when the page answers: a look that outlasts the stall limit and comes back with a frame is a slow page, not a stopped one', async () => {
  // One look of four seconds on a page that draws fast: the wait is met at 4 s of its 3, and says so.
  const held = shownOn((ms) => ({ frames: Math.floor(ms / 16), value: ms >= 4000 }), () => false, (ms) => (ms === 0 ? 4000 : 0))
  assert.equal(await held.wait('x', 3000), true)
  assert.deepEqual(held.state.waits, [{ expression: 'x', ms: 3000, took: 4000, drawn: 0, of: framesOf(3000), still: 4000 }])
  // A frame every twenty seconds, and one look past the wait's seconds that takes seventy: it comes back with a new
  // count, so the page is drawing and the wait goes on to be met. The 73 s since the frame before are kept for the
  // near list, where they are more than the whole of what a stopped page is given.
  const slow = shownOn((ms) => ({ frames: Math.floor(ms / 20_000), value: ms >= 80_000 }), () => false, (ms) => (ms === 3250 ? 70_000 : 0))
  assert.equal(await slow.wait('x', 3000), true)
  assert.deepEqual(slow.state.waits, [{ expression: 'x', ms: 3000, took: 80_000, drawn: 4, of: framesOf(3000), still: 73_250 }])
  assert.deepEqual(nearLimit(slow.state.waits), ['122 % of its limit (80.0 of 3 s, 4 of 9 frames, 73.3 of 60 s with no frame): x'])
})

test('a count the page cannot give for a moment is not a page without one, and a count that begins again keeps what was drawn', async () => {
  // No answer to the count for the first second and a half (a document on its way in), then frames as usual.
  const late = shownOn((ms) => ({ frames: ms < 1500 ? () => { throw new Error('Cannot find context with specified id') } : 100 + Math.floor(ms / 500), value: ms >= 4000 }))
  assert.equal(await late.wait('x', 3000), true)
  assert.deepEqual(late.state.waits, [{ expression: 'x', ms: 3000, took: 4000, drawn: 5, of: framesOf(3000), still: 500 }],
    'counted from the first count it was given; the longest it went without a frame is counted past its seconds only')
  // Never an answer: the wait ends as on a page that has stopped, one stall limit after it began.
  const mute = shownOn(() => ({ frames: () => { throw new Error('Target crashed') }, value: 0 }))
  await assert.rejects(() => mute.wait('x', 3000), new RegExp(`^Error: no animation frame in 60000 ms, after 0 of the ${framesOf(3000)} frames given to x$`))
  assert.ok(mute.state.clock > FRAME_STALL_MS && mute.state.clock <= FRAME_STALL_MS + 250, `${mute.state.clock} ms`)
  // A new document at 5 s counts from nought again and is first read at three: the six frames seen before it are
  // kept, and the wait gives up when the new document has drawn the rest.
  const rest = framesOf(3000) - 6
  assert.ok(rest > 0, 'a three second wait has more than six frames')
  const again = shownOn((ms) => ({ frames: ms < 5000 ? 900 + Math.floor(ms / 700) : 3 + Math.floor((ms - 5000) / 700), value: null }))
  await assert.rejects(() => again.wait('x', 3000), new RegExp(`^Error: timed out after 3000 ms and ${framesOf(3000)} frames waiting for x$`))
  assert.ok(again.state.clock >= 5000 + rest * 700 && again.state.clock <= 5000 + rest * 700 + 250, `${again.state.clock} ms`)
})

test('an expression that throws is not ready yet; a browser that has gone ends the wait with its own words', async () => {
  const throws = shownOn((ms) => ({ frames: Math.floor(ms / 500), value: ms < 1500 ? () => { throw new Error('TypeError: reading at of null') } : 7 }))
  assert.equal(await throws.wait('menu.at', 3000), 7)
  assert.ok(throws.state.clock >= 1500 && throws.state.clock <= 1750, `${throws.state.clock} ms`)
  const left = shownOn((ms) => ({ frames: Math.floor(ms / 500), value: 0 }), (ms) => ms >= 1000)
  await assert.rejects(() => left.wait('x', 30_000), /^Error: the browser exited$/)
  assert.ok(left.state.clock <= 1250, `it did not wait out its limit on a browser that had gone: ${left.state.clock} ms`)
})

test('the driver says when its browser has gone, which is what ends such a wait at once', () => {
  let exit = () => {}
  const pipe = () => new PassThrough(), stderr = pipe()
  const b = new Browser({ stdio: [null, null, stderr, pipe(), pipe()], stderr, on: (_: string, fn: () => void) => { exit = fn }, kill() {} }, '') as Driver & { closed: boolean }
  assert.equal(b.closed, false)
  exit()
  assert.equal(b.closed, true)
})

test('a wait of two parts is as near its limit as its seconds, or as what would end it past them if that is less', () => {
  const lines = nearLimit([
    // Past its seconds on its third frame of nine: a slow runner, and nowhere near failing.
    { expression: 'slow', ms: 3000, took: 9000, drawn: 3, of: 9, still: 2500 },
    // Past its seconds and on its eighth frame of nine: the next slower page fails it.
    { expression: 'near', ms: 3000, took: 26_000, drawn: 8, of: 9, still: 3300 },
    // All its frames long since drawn, at 2.8 s of its 3 on a machine that draws fast.
    { expression: 'fast', ms: 3000, took: 2800, drawn: 170, of: 9, still: 260 },
    { expression: 'half', ms: 10_000, took: 5000, drawn: 300, of: 30, still: 260 },
    // What ci listed at 92 %: the pad's button shown at 2.8 s of its 3, on the second frame of nine.
    { expression: 'slowpage', ms: 3000, took: 2800, drawn: 2, of: 9, still: 0 },
    // One frame of 55 s inside the wait: five seconds from "no animation frame", whatever its count of frames.
    { expression: 'stopped', ms: 10_000, took: 55_500, drawn: 1, of: 30, still: 55_000 },
    // As long a frame within the wait's seconds ends nothing: until they are up a wait is on the clock alone.
    { expression: 'early', ms: 90_000, took: 40_000, drawn: 1, of: 270, still: 39_000 },
    { expression: 'plain', ms: 60_000, took: 36_000 },
  ])
  assert.deepEqual(lines, [
    '93 % of its limit (2.8 of 3 s, 170 of 9 frames): fast',
    '92 % of its limit (55.5 of 10 s, 1 of 30 frames, 55.0 of 60 s with no frame): stopped',
    '89 % of its limit (26.0 of 3 s, 8 of 9 frames): near',
    '60 % of its limit (36.0 of 60 s): plain',
  ])
})

test('the controls scenario waits by both parts for what every control did, and holds a button of the pad by both', () => {
  const body = (name: string) => {
    const m = new RegExp(`^(?:async )?function ${name}\\([^\\n]*\\n(?:.*\\n)*?\\}$`, 'm').exec(SMOKE)
    assert.ok(m, `smoke.mjs has ${name}`)
    return m[0]
  }
  const every = body('pressEveryControl'), pad = body('padFamily')
  assert.match(every, /^ {2}const until = \(x, ms = 10_000\) => p\.shown\(x, ms\)\.then\(\(\) => true, \(\) => false\)$/m, 'what a control did is waited for through Page.shown')
  // The one wait left on seconds alone there is for the parked car to come to rest before it is walked to: a minute,
  // and not a check. No other goes round Page.shown, whatever its limit is written as.
  assert.equal(every.split('.waitFor(').length - 1, 1)
  assert.match(every, /^ {4}await p\.waitFor\(`Math\.abs\([^\n]*\) < 0\.2`, 60_000\)\.catch\(\(\) => \{\}\)$/m)
  assert.match(pad, /^ {2}const pressUntil = async \(b, seen, ms = 3_000\) => \{\n {4}await button\(b, true\)\n {4}const ok = await p\.shown\(seen, ms\)\.then\(\(\) => true, \(\) => false\)\n {4}await button\(b, false\)\n/m,
    'a button is held until the page shows what it did, or has had its seconds and its frames')
  assert.doesNotMatch(pad, /\.waitFor\(/, 'no button of the pad is let go by the clock alone')
  // A direction that moves nothing twice running is a menu the d-pad does not step: the loop is left there, and the
  // check that asked for the item fails in two presses, not in two dozen.
  assert.match(pad, /^ {4}let unmoved = 0\n {4}for \(let i = 0; i < 24; i\+\+\) \{\n {6}const m = await p\.eval\(MENU\)$/m)
  assert.match(pad, /^ {6}if \(await pressUntil\(down <= n - down \? 13 : 12, `\(\$\{MENU\}\)\?\.at !== \$\{m\.at\}`\)\) unmoved = 0\n {6}else if \(\+\+unmoved > 1\) break\n {4}\}\n {4}await pressUntil\(1, MENU_SHUT\)$/m)
  // What these waits were counted to need (the changed check on four processors and on one, twice each, 2026-12-23):
  // the realm's second 21 frames at the most, a car's first half metre 12, a button of the pad 2. Three frames a
  // second gives each two and a half times that or more; fewer would not. More would make a control that is really
  // broken slow to say so: at four, ci's slowest pace (1.6 frames a second) reports it in two and a half times the
  // time it took, at three in about twice.
  assert.match(every, /^ {4}await until\(`\$\{CTL\.at\}\.t >= \$\{k0\.t \+ 1\}`, 30_000\)$/m)
  assert.match(every, /^ {4}await until\(gone\(k1, 0\.5\)\)$/m)
  assert.equal(SHOWN_FPS, 3)
  assert.ok(framesOf(30_000) >= 2.5 * 21, `the realm's second: ${framesOf(30_000)} frames`)
  assert.ok(framesOf(10_000) >= 2.5 * 12, `the car's half metre: ${framesOf(10_000)} frames`)
  assert.ok(framesOf(3_000) >= 2.5 * 2, `a button of the pad: ${framesOf(3_000)} frames`)
})
