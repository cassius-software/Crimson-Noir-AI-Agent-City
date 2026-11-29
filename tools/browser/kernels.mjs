// Copyright (c) 2026 Julian Cassius Subban
// SPDX-License-Identifier: MIT
// Auxiliary tooling of Crimson Noir OS / Agent City, open source under the MIT License (LICENSES/MIT.txt).
/**
 * Why does this file exist? It compiles every crowd kernel's compute passes under a real browser's WebGPU (a headless
 * Chrome or Chromium on the software adapter, cdp.mjs SOFTWARE_WEBGPU: Dawn's validation, Tint and SwiftShader's
 * compiler), the way the physics worker and the page do at boot (src/01_Initialize_World/gpuPipelines.ts compilePasses),
 * and fails when any pass is refused or the module has a compilation message. The browser smoke (smoke.mjs) boots the
 * city and so compiles the full kernel alone; the rungs below it (src/03_Spawn_Agents/crowdCompute.ts CROWD_KERNELS:
 * the same module at narrow workgroups, the light kernel of crowdWayLite.wgsl) are compiled only on a GPU whose own
 * compiler refused the full one, a phone's, which no CI runner has. This is the evidence that they still compile.
 *
 *   node tools/browser/kernels.mjs [--chrome /path/to/chrome] [--agents 8000]
 *
 * The kernels are assembled from the TypeScript source as the tests do (Node strips the types; the `?raw` import is
 * a hook, which hands over each shader without its comments, as the build does), over the procedural city's geometry
 * at `--agents` pedestrians (the phone default), and again as a generated region's crowd compiles them: over a street
 * window whose corner the module reads from four uniforms (crowdCompute.ts WindowMode 'uniform'). The pass that moves
 * that window's people (crowdApply.wgsl) is compiled too, and run once on the browser's GPU over a crowd laid out by
 * hand (three workgroups of rows: people set down, re-aimed, and those it must never touch); what it writes must be,
 * bit for bit, what the CPU twin the tests run (src/03_Spawn_Agents/wgslHost.ts) writes. The exit code is 1 when a
 * pass is refused (the browser's words and the pass are printed, with the reason: WebGPU's validation or the GPU's own
 * compiler), when a module has a compilation message, when the apply pass's run differs from the twin's, or when the
 * device reports an uncaptured error meanwhile.
 * What breaks if it is removed? A change to crowd.wgsl or a way file that only the fallback kernels compile wrong is
 * found on a phone, by its recovery card, instead of here; so is an apply pass a real GPU compiles or runs otherwise
 * than the tests' twin.
 */
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { fileURLToPath } from 'node:url'
import { Browser, findChrome, loopbackOnly, SOFTWARE_WEBGPU } from './cdp.mjs'
import { leanWgsl } from '../../src/01_Initialize_World/leanWgsl.node.ts'

// Vite's `?raw` import, for Node: the file as a default-exported string, without its comments, which is the text the
// build ships (vite.config.ts leanShaders, the same leanWgsl): what compiles here is what a phone is handed.
registerHooks({
  load(url, context, nextLoad) {
    if (!url.endsWith('.wgsl?raw')) return nextLoad(url, context)
    const text = leanWgsl(readFileSync(fileURLToPath(url.slice(0, -'?raw'.length)), 'utf8'))
    return { format: 'module', source: `export default ${JSON.stringify(text)}`, shortCircuit: true }
  },
})

const arg = (name) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : undefined }

const {
  APPLY_PASSES, APPLY_UNIFORM_SIZE, APPLY_WORKGROUP, CROWD_KERNELS, CULL_PASSES, OP_PLACE, OP_REAIM, ROW_BYTES, SIM_PASSES, crowdApplyShader, crowdShader, packApply, writeRow,
} = await import('../../src/03_Spawn_Agents/crowdCompute.ts')
const { compileWgsl, hostBuffer } = await import('../../src/03_Spawn_Agents/wgslHost.ts')
const agents = Number(arg('agents') ?? 8000)
// A region's window as the worker compiles it: a corner on the pitch far from the city's, a region's street widths.
const WINDOW = { originX: 2000, originZ: 2000, roadHalf: 3.3, lane: 4.9, spawnK: 0, spawnM: 0 }
const crowdPasses = [...SIM_PASSES, ...CULL_PASSES]
const modules = Object.fromEntries([
  ...CROWD_KERNELS.map((k) => [k, { code: crowdShader(agents, undefined, undefined, k), passes: crowdPasses }]),
  ...CROWD_KERNELS.map((k) => [`${k} over a window`, { code: crowdShader(agents, undefined, WINDOW, k, 'uniform'), passes: crowdPasses }]),
  ['the window\'s apply pass', { code: crowdApplyShader(), passes: [...APPLY_PASSES] }],
])

/**
 * The apply pass's run: buffers that hold 168 people, a crowd of 160, laid out by hand, each a distinct state (a goal
 * inside or outside the keep box, every workday phase that matters, rooms present and absent, some asked over), and
 * 153 rows (three workgroups): every fourth person set down, the rest re-aimed, and a row each for the visitor and two
 * past the crowd (whose buffers hold them, so a write there would show), which the pass must skip. The CPU twin runs it
 * here; the page runs it on the GPU; the two must write the same bits.
 */
function applyCase() {
  const n = 160, held = 168
  const keep = [2000 - 6.5, 2320 - 6.5, 2640 + 6.5, 2960 + 6.5]
  const absent = 0b10100110
  const state = { pos: new Float32Array(held * 4), vel: new Float32Array(held * 4), pose: new Float32Array(held * 4), brain: new Float32Array(held * 16) }
  for (const b of Object.values(state)) for (let k = 0; k < b.length; k++) b[k] = 1000 + k * 0.25
  // Nobody asked over but those below: the visitor and the people past the crowd are kept by their own guards.
  for (let i = 0; i < held; i++) state.brain[16 * i + 7] = 0
  for (let i = n; i < held; i++) state.brain.set([2000 - 35.1, 2400], 16 * i)
  const phases = [0, 1, 2, 3, 6, 9]
  for (let i = 1; i < n; i++) {
    // Outside past x0, outside past z1, or inside the keep box (whose four bounds differ).
    const goal = i % 3 === 0 ? [2000 - 35.1 - i, 2400 + i] : i % 3 === 1 && i % 2 === 0 ? [2100 + i, 2990 + i] : [2004.9 + i, 2324.9 + i]
    state.brain.set([...goal, 1.1 + (i % 5) * 0.1, 0.4, 1, 2, i % 3, i % 11 === 0 ? 1 + (i % 2) : 0, 3, 4, 5, 6, phases[i % phases.length], i % 8, 0.5, 0], 16 * i)
  }
  const plan = []
  for (let i = 1; i <= 150; i++) {
    plan.push(i % 4 === 0
      ? { agent: i, op: OP_PLACE, pos: [2300 + i, 0, 2310 + i, 0.5], vel: [0, 0, 4.25, 0], pose: [0, 0, 0, 0], brain: [2304.9 + i, 2324.9, 9, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }
      : { agent: i, op: OP_REAIM, brain: [2004.9, 2044.9 + i] })
  }
  plan.push({ agent: 0, op: OP_PLACE, pos: [1, 2, 3, 4], vel: [1, 2, 3, 4], pose: [1, 2, 3, 4], brain: new Array(16).fill(7) })
  plan.push({ agent: n, op: OP_PLACE, pos: [1, 2, 3, 4], vel: [1, 2, 3, 4], pose: [1, 2, 3, 4], brain: new Array(16).fill(7) })
  plan.push({ agent: n + 5, op: OP_REAIM, brain: [2004.9, 2324.9] })
  const rows = new Float32Array(plan.length * (ROW_BYTES / 4))
  plan.forEach((r, i) => writeRow(rows, i, r))
  const uniform = new ArrayBuffer(APPLY_UNIFORM_SIZE)
  packApply(new Float32Array(uniform), new Uint32Array(uniform), { count: plan.length, absent, keep }, n)
  const groups = Math.ceil(plan.length / APPLY_WORKGROUP)
  // The CPU twin.
  const m = compileWgsl(crowdApplyShader())
  const host = {}
  for (const [name, b] of Object.entries(state)) { host[name] = hostBuffer(b.byteLength); host[name].f.set(b); m.bind(name, host[name]) }
  const hostRows = hostBuffer(rows.byteLength); hostRows.f.set(rows); m.bind('rows', hostRows)
  const A = hostBuffer(APPLY_UNIFORM_SIZE); A.u.set(new Uint32Array(uniform)); m.bind('A', A)
  m.dispatch('apply', groups)
  const bits = (f) => [...new Uint32Array(f.buffer, f.byteOffset, f.length)]
  // A run that wrote nothing, or wrote the visitor or anyone past the crowd, would prove nothing.
  const same = (a, b, from, to) => a.subarray(from, to).every((x, i) => Object.is(x, b[from + i]))
  if (same(host.pos.f, state.pos, 0, n * 4) || same(host.brain.f, state.brain, 0, n * 16)) throw new Error('kernels.mjs: the apply case moved nobody')
  if (!same(host.pos.f, state.pos, 0, 4) || !same(host.brain.f, state.brain, 0, 16)) throw new Error('kernels.mjs: the apply case moved the visitor')
  if (!same(host.pos.f, state.pos, n * 4, held * 4) || !same(host.brain.f, state.brain, n * 16, held * 16)) throw new Error('kernels.mjs: the apply case moved someone past the crowd')
  return {
    input: { groups, uniform: bits(new Float32Array(uniform)), rows: bits(rows), state: Object.fromEntries(Object.entries(state).map(([k, b]) => [k, bits(b)])) },
    want: Object.fromEntries(Object.keys(state).map((k) => [k, bits(host[k].f)])),
  }
}
const apply = applyCase()

// The page in the browser: compile every module's passes on one device and report each verdict in the browser's words;
// then run the apply pass once and read back what it wrote.
const IN_PAGE = `(async ({ modules, apply }) => {
  const adapter = await navigator.gpu?.requestAdapter()
  if (!adapter) return { error: 'no WebGPU adapter in this browser' }
  const device = await adapter.requestDevice()
  const info = adapter.info ? [adapter.info.vendor, adapter.info.architecture, adapter.info.description].filter(Boolean).join(' / ') : 'adapter unknown'
  const uncaptured = []
  device.addEventListener('uncapturederror', (e) => uncaptured.push(e.error.message))
  const kernels = {}
  for (const [kernel, { code, passes }] of Object.entries(modules)) {
    const module = device.createShaderModule({ label: kernel, code })
    const messages = (await module.getCompilationInfo()).messages.map((m) => m.type + ' at ' + m.lineNum + ':' + m.linePos + ': ' + m.message)
    const verdicts = {}
    for (const entryPoint of passes) {
      const t0 = performance.now()
      try {
        await device.createComputePipelineAsync({ label: kernel + '.' + entryPoint, layout: 'auto', compute: { module, entryPoint } })
        verdicts[entryPoint] = { ok: true, ms: Math.round(performance.now() - t0) }
      } catch (e) {
        verdicts[entryPoint] = { ok: false, reason: e.reason ?? 'unknown', message: e.message }
      }
    }
    kernels[kernel] = { messages, verdicts }
  }
  // The apply pass's run: the crowd's four buffers, the rows and the uniform as the worker makes them (crowdSim.ts).
  let ran = null
  try {
    const S = GPUBufferUsage
    const make = (label, words, usage) => {
      const b = device.createBuffer({ label, size: words.length * 4, usage, mappedAtCreation: true })
      new Uint32Array(b.getMappedRange()).set(words)
      b.unmap()
      return b
    }
    const crowd = Object.fromEntries(Object.entries(apply.state).map(([k, w]) => [k, make('crowd.' + k, w, S.STORAGE | S.COPY_SRC | S.COPY_DST)]))
    const rows = make('crowd.rows', apply.rows, S.STORAGE | S.COPY_DST)
    const uniform = make('crowd.apply', apply.uniform, S.UNIFORM | S.COPY_DST)
    const module = device.createShaderModule({ label: 'crowdApply.wgsl', code: modules["the window's apply pass"].code })
    const pipeline = await device.createComputePipelineAsync({ label: 'crowd.apply', layout: 'auto', compute: { module, entryPoint: 'apply' } })
    const group = device.createBindGroup({ label: 'crowd.apply', layout: pipeline.getBindGroupLayout(0), entries: [uniform, crowd.pos, crowd.vel, crowd.pose, crowd.brain, rows].map((buffer, binding) => ({ binding, resource: { buffer } })) })
    const enc = device.createCommandEncoder()
    const pass = enc.beginComputePass()
    pass.setPipeline(pipeline)
    pass.setBindGroup(0, group)
    pass.dispatchWorkgroups(apply.groups)
    pass.end()
    const back = Object.fromEntries(Object.entries(crowd).map(([k, b]) => [k, device.createBuffer({ size: b.size, usage: S.MAP_READ | S.COPY_DST })]))
    for (const [k, b] of Object.entries(crowd)) enc.copyBufferToBuffer(b, 0, back[k], 0, b.size)
    device.queue.submit([enc.finish()])
    ran = {}
    for (const [k, b] of Object.entries(back)) {
      await b.mapAsync(GPUMapMode.READ)
      ran[k] = [...new Uint32Array(b.getMappedRange().slice(0))]
      b.unmap()
    }
  } catch (e) {
    ran = { error: String(e && e.message || e) }
  }
  await device.queue.onSubmittedWorkDone()
  return { info, kernels, ran, uncaptured }
})`

async function main() {
  const chrome = findChrome(arg('chrome'))
  if (!chrome) {
    console.error('kernels.mjs: no Chrome or Chromium found (set CHROME=/path/to/chrome)')
    return 1
  }
  // A page of its own on 127.0.0.1 (about:blank gets no adapter); the browser can reach nothing else.
  const server = createServer((_req, res) => { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end('<!doctype html><title>kernels</title><p>crowd kernels') })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  const net = loopbackOnly([...SOFTWARE_WEBGPU])
  const b = await Browser.launch(chrome, net.args, { env: net.env })
  let failures = 0
  try {
    await b.send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/` })
    await b.waitFor('document.readyState === "complete" && document.title === "kernels"', 15_000)
    const result = await b.eval(`${IN_PAGE}(${JSON.stringify({ modules, apply: apply.input })})`)
    if (result.error) {
      console.error(`kernels.mjs: ${result.error}`)
      return 1
    }
    console.log(`kernels.mjs: ${result.info}; ${agents} pedestrians`)
    for (const [kernel, { messages, verdicts }] of Object.entries(result.kernels)) {
      const { code, passes } = modules[kernel]
      const line = passes.map((p) => (verdicts[p].ok ? `${p} ok ${verdicts[p].ms} ms` : `${p} REFUSED`)).join(', ')
      console.log(`  ${kernel} (${code.length} chars): ${line}`)
      for (const m of messages) { console.log(`    compilation message: ${m}`); failures++ }
      for (const p of passes) if (!verdicts[p].ok) { console.log(`    ${p}: refused (${verdicts[p].reason}): ${verdicts[p].message}`); failures++ }
    }
    if (result.ran?.error) {
      console.log(`  the apply pass's run failed: ${result.ran.error}`)
      failures++
    } else {
      const differ = Object.keys(apply.want).flatMap((k) => {
        const got = result.ran[k], want = apply.want[k]
        const at = want.findIndex((w, i) => got[i] !== w)
        return got.length !== want.length || at >= 0 ? [`${k} at word ${at} (gpu ${got[at]}, twin ${want[at]})`] : []
      })
      console.log(`  the apply pass's run (${apply.input.groups} workgroups): ${differ.length ? 'DIFFERS from the CPU twin' : 'the same bits as the CPU twin'}`)
      for (const d of differ) { console.log(`    ${d}`); failures++ }
    }
    for (const m of result.uncaptured) { console.log(`  uncaptured GPU error: ${m}`); failures++ }
  } finally {
    await b.close()
    server.close()
  }
  console.log(failures ? `kernels.mjs: ${failures} failure${failures === 1 ? '' : 's'}` : `kernels.mjs: every pass of every kernel compiled`)
  return failures ? 1 : 0
}

process.exitCode = await main()
