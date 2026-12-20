// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? On the software graphics adapter the browser smoke test runs on, the first frame of a
 * start draws every material for the first time inside the browser's GPU process, and that process dies when it
 * holds too much. On 2026-12-19, in the cloud container, one start of the Lakefront check went with one merge from a
 * peak of 4.5 GiB to the 6 GiB at which the process died, while every run in CI stayed green and said nothing of how
 * near it was. The smoke now prints that peak after each scenario. This holds the three parts of the row without a
 * browser: the reading (tools/browser/cdp.mjs gpuPeakBytes: the GPU process among the browser's own descendants, the
 * high-water mark of its memory, null where it cannot be read), the browser's latch (the largest reading so far, kept
 * once the browser has gone), and the smoke's wiring (every browser a scenario opens is counted, a start is read as
 * soon as it is up, one row after each scenario).
 * What breaks if it is removed? The reading could count another browser's process, or lose the mark of a process that
 * died and was started again, and the row would print a number nobody could trust.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PassThrough } from 'node:stream'
import { test } from 'node:test'

// tools/ is plain JavaScript with no types; a computed specifier keeps the page's typecheck off it.
const CDP: string = '../tools/browser/cdp.mjs'
type Fs = { readdirSync(path: string): string[]; readFileSync(path: string, encoding: string): string }
type Driver = { peakOf: (pid: number) => number | null; gpuPeak(): number | null }
const { Browser, gpuPeakBytes } = (await import(CDP)) as {
  Browser: new (child: unknown, profile: string) => Driver
  gpuPeakBytes: (root: number, proc?: string, fs?: Fs) => number | null
}
const SMOKE = readFileSync(new URL('../tools/browser/smoke.mjs', import.meta.url), 'utf8')
const DRIVER = readFileSync(new URL('../tools/browser/cdp.mjs', import.meta.url), 'utf8')

type Proc = { name?: string; parent: number; cmdline: string; hwmKb?: number; gone?: boolean }
/** A /proc of its own: each process by its id, as the three files the reading opens. */
function proc(table: Record<number, Proc>): Fs {
  return {
    readdirSync: () => [...Object.keys(table), 'self', 'meminfo', 'sys'],
    readFileSync: (path) => {
      const m = /^\/proc\/(\d+)\/(stat|cmdline|status)$/.exec(path)
      const p = m ? table[Number(m[1])] : undefined
      if (!m || !p) throw new Error(`ENOENT ${path}`)
      if (m[2] === 'stat') return `${m[1]} (${p.name ?? 'chrome'}) S ${p.parent} ${m[1]} ${m[1]} 0 -1 4194560 100 0 0 0`
      if (p.gone) throw new Error(`ESRCH ${path}`)
      if (m[2] === 'cmdline') return p.cmdline
      return `Name:\tchrome\nVmPeak:\t99999999 kB\nVmSize:\t 9999999 kB\n${p.hwmKb === undefined ? '' : `VmHWM:\t ${p.hwmKb} kB\n`}VmRSS:\t    1024 kB\n`
    },
  }
}
const GIB_KB = 1024 * 1024
const GPU = '/opt/chrome/chrome --type=gpu-process --ozone-platform=headless --use-angle=swiftshader-webgl'
/** A browser as the container starts it: the script (100), the browser (101), its GPU process (102) and a page (103). */
const tree = (more: Record<number, Proc> = {}): Record<number, Proc> => ({
  1: { name: 'init', parent: 0, cmdline: '/sbin/init\0' },
  100: { name: 'bash', parent: 50, cmdline: '/bin/bash\0/usr/bin/google-chrome\0--headless\0' },
  101: { parent: 100, cmdline: '/opt/chrome/chrome\0--headless\0--remote-debugging-pipe\0' },
  102: { parent: 101, cmdline: GPU, hwmKb: 4.5 * GIB_KB },
  103: { parent: 101, cmdline: '/opt/chrome/chrome --type=renderer --lang=en-US', hwmKb: 9 * GIB_KB },
  ...more,
})

test('the reading is the GPU process\'s high-water mark, in bytes, under the script that started the browser', () => {
  assert.equal(gpuPeakBytes(100, '/proc', proc(tree())), 4.5 * 2 ** 30)
  assert.equal(gpuPeakBytes(101, '/proc', proc(tree())), 4.5 * 2 ** 30, 'and under the browser itself, where no script stands between')
})

test('a page\'s process is not the GPU process, however much it holds', () => {
  const t = tree()
  delete t[102]
  assert.equal(gpuPeakBytes(100, '/proc', proc(t)), null)
})

test('another browser\'s GPU process is not counted: two halves of the suite run side by side', () => {
  const t = tree({ 200: { name: 'bash', parent: 50, cmdline: '/bin/bash\0' }, 201: { parent: 200, cmdline: '/opt/chrome/chrome\0' }, 202: { parent: 201, cmdline: GPU, hwmKb: 5.5 * GIB_KB } })
  assert.equal(gpuPeakBytes(100, '/proc', proc(t)), 4.5 * 2 ** 30)
  assert.equal(gpuPeakBytes(200, '/proc', proc(t)), 5.5 * 2 ** 30)
})

test('the switch is found whether the command line is divided by NULs or, as a child\'s title is, by spaces', () => {
  const nul = tree({ 102: { parent: 101, cmdline: '/opt/chrome/chrome\0--type=gpu-process\0--no-sandbox\0', hwmKb: 2 * GIB_KB } })
  assert.equal(gpuPeakBytes(100, '/proc', proc(nul)), 2 * 2 ** 30)
  const last = tree({ 102: { parent: 101, cmdline: '/opt/chrome/chrome --type=gpu-process', hwmKb: 3 * GIB_KB } })
  assert.equal(gpuPeakBytes(100, '/proc', proc(last)), 3 * 2 ** 30)
  for (const cmdline of ['/opt/chrome/chrome --type=gpu-process-helper', '/opt/chrome/chrome --note=--type=gpu-process', '/opt/chrome/chrome --type=utility --utility-sub-type=gpu-process.mojom']) {
    assert.equal(gpuPeakBytes(100, '/proc', proc(tree({ 102: { parent: 101, cmdline, hwmKb: 7 * GIB_KB } }))), null, cmdline)
  }
})

test('a name with spaces and brackets of its own does not move the parent\'s place in the line', () => {
  const t = tree({ 101: { name: 'chrome) R 1 (x', parent: 100, cmdline: '/opt/chrome/chrome\0' } })
  assert.equal(gpuPeakBytes(100, '/proc', proc(t)), 4.5 * 2 ** 30)
})

test('a GPU process that died and was started again: the larger mark of those alive', () => {
  const t = tree({ 104: { parent: 101, cmdline: GPU, hwmKb: 0.5 * GIB_KB } })
  assert.equal(gpuPeakBytes(100, '/proc', proc(t)), 4.5 * 2 ** 30)
  t[102].hwmKb = 0.25 * GIB_KB
  assert.equal(gpuPeakBytes(100, '/proc', proc(t)), 0.5 * 2 ** 30)
})

test('null where it cannot be read: no /proc, no GPU process, a process gone between the listing and the read, no mark in its status', () => {
  const none: Fs = { readdirSync: () => { throw new Error('ENOENT /proc') }, readFileSync: () => { throw new Error('unreachable') } }
  assert.equal(gpuPeakBytes(100, '/proc', none), null)
  assert.equal(gpuPeakBytes(100, '/proc', proc({ 1: { parent: 0, cmdline: '/sbin/init\0' } })), null)
  assert.equal(gpuPeakBytes(100, '/proc', proc(tree({ 102: { parent: 101, cmdline: GPU, hwmKb: 4 * GIB_KB, gone: true } }))), null)
  assert.equal(gpuPeakBytes(100, '/proc', proc(tree({ 102: { parent: 101, cmdline: GPU } }))), null)
})

test('a parent chain that turns back on itself ends', () => {
  const t = tree({ 300: { parent: 301, cmdline: GPU, hwmKb: 8 * GIB_KB }, 301: { parent: 300, cmdline: '/bin/x\0' } })
  assert.equal(gpuPeakBytes(100, '/proc', proc(t)), 4.5 * 2 ** 30)
})

test('on this machine the reading of a process with no browser under it is null, and never throws', () => {
  assert.equal(gpuPeakBytes(process.pid), null)
})

/** A browser on the driver's own pipe with no process behind it: its child has an id, and `exit()` ends it. */
function browser(pid: number) {
  const stderr = new PassThrough()
  let exited: () => void = () => {}
  const child = { pid, stdio: [null, null, stderr, new PassThrough(), new PassThrough()], stderr, on(what: string, f: () => void) { if (what === 'exit') exited = f }, kill() {} }
  return { b: new Browser(child, ''), exit: () => exited() }
}

test('the browser keeps the largest reading so far, asks for its own child, and keeps the mark once it has gone', () => {
  const { b, exit } = browser(4242)
  const asked: number[] = []
  const readings: (number | null)[] = [null, 1 * 2 ** 30, 3 * 2 ** 30, 2 * 2 ** 30, null]
  b.peakOf = (pid) => { asked.push(pid); return readings.shift() ?? null }
  assert.equal(b.gpuPeak(), null, 'nothing read yet')
  assert.equal(b.gpuPeak(), 1 * 2 ** 30)
  assert.equal(b.gpuPeak(), 3 * 2 ** 30)
  assert.equal(b.gpuPeak(), 3 * 2 ** 30, 'a GPU process started again begins a lower mark: the old one stands')
  assert.equal(b.gpuPeak(), 3 * 2 ** 30, 'and a reading that fails takes nothing away')
  assert.deepEqual(asked, [4242, 4242, 4242, 4242, 4242])
  exit()
  b.peakOf = () => { throw new Error('a browser that has gone is not read: its id may be another process\'s by now') }
  assert.equal(b.gpuPeak(), 3 * 2 ** 30)
})

test('the driver reads once more before it closes the browser', () => {
  assert.match(DRIVER, /^ {2}async close\(\) \{\n {4}if \(!this\.#closed\) \{\n {6}this\.gpuPeak\(\)\n/m)
})

test('the smoke counts every browser a scenario opens, reads a start as soon as it is up, and prints one row after the scenario', () => {
  const open = /^async function open\(chrome[^\n]*\n(?:.*\n)*?\}$/m.exec(SMOKE)
  assert.ok(open, 'smoke.mjs has open()')
  assert.match(open[0], /\n {2}b\.onWait = heardWait\n {2}opened\.push\(b\)\n/, 'open() counts the browser it starts')
  const booted = /^ {2}async booted\(\) \{\n(?:.*\n)*? {2}\}$/m.exec(SMOKE)
  assert.ok(booted, 'smoke.mjs has Page.booted')
  const up = ['fps > 0', '.boot-veil', 'this.b.gpuPeak()'].map((s) => booted[0].indexOf(s))
  assert.ok(up.every((i) => i >= 0) && up[0] < up[1] && up[1] < up[2], `the mark is read once the first frame is behind (${up.join(', ')})`)
  const loop = /for \(const name of chosen\) \{\n(?:.*\n)*? {4}\}/.exec(SMOKE)
  assert.ok(loop, 'smoke.mjs runs its scenarios in a loop')
  const order = ['opened = []', 'await run(chrome, origin, port)', 'const held = opened.map((b) => b.gpuPeak()).filter((bytes) => bytes !== null)', 'if (held.length > 0) info(`${name}: ${gpuLine(Math.max(...held))}`)'].map((s) => loop[0].indexOf(s))
  assert.ok(order.every((i) => i >= 0) && order.every((at, i) => i === 0 || order[i - 1] < at), `emptied before the scenario, read and printed after it (${order.join(', ')})`)
})

test('the row says the peak in GiB to two places', () => {
  const m = /^const gpuLine = \(bytes\) => (`[^`\n]*`)$/m.exec(SMOKE)
  assert.ok(m, 'smoke.mjs has gpuLine')
  const gpuLine = new Function('bytes', `return ${m[1]}`) as (bytes: number) => string
  assert.equal(gpuLine(4.53 * 2 ** 30), 'the GPU process held at most 4.53 GiB at one time')
  assert.equal(gpuLine(121_110_528), 'the GPU process held at most 0.11 GiB at one time')
})
