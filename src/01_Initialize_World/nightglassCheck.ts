// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the page side of the browser check (design section 14.2): what runs in a real
 * browser's WebGPU while tools/browser/nightglass.mjs runs the same scenes on the reference renderer in Node and
 * compares. runOnGpu() asks for the adapter and a device (every feature the adapter offers among float32-filterable
 * and depth-clip-control, default limits), prepares it for Nightglass (prepareNightglassGpu, whose refusal ends the
 * run), compiles the corpus (every module lowered to WGSL, each module's compilation messages read, every pipeline
 * made with layout 'auto', all in parallel), then runs each scene of nightglassScenes.ts on webgpuBackend() inside a
 * 20 s race and posts what it read back. The loopback server serves this file and everything it imports with the
 * types stripped, so it imports only relative `.ts` files of the Nightglass folder and this one (pinned by the import
 * closure test in nightglassScenes.test.ts); nothing in the app imports it.
 * The file also holds what the page and the Node side must agree on: the paths results are posted to, the time a
 * scene may take, the descriptor a corpus entry's pipeline is made with, and the scenes the check runs and reports
 * but does not count on an adapter with a known fault outside the ledger (DEFERRED, with the evidence, and pinned to
 * the words that fault changes and the values it gives: anything else wrong in such a scene still fails), and which
 * of a scene's pictures are left out of the comparison because the adapter does not offer the feature they need
 * (unopened: a picture whose feature the adapter offers is always compared, so a page that did not open the device
 * with that feature fails instead of skipping it).
 * What breaks if it is removed? The browser check would have no page: nothing would run the WebGPU back end on a real
 * GPU or hand the lowered WGSL to a real compiler, and a back end, lowering or browser change that draws wrong would
 * be found on a phone instead of in CI.
 *
 * Rules:
 * - Every result goes out through `post` (the stub page's fetch): the info once prepared, the corpus report, one
 *   body per scene (packOutput's bytes, or a failure's words), each WebGPU error as it happens, and `done` last,
 *   whatever went wrong before it.
 * - Zero WebGPU errors: every corpus call sits in its own scope trio (validation, out-of-memory, internal), pushed and
 *   popped with no await between, so the calls of different entries never share a scope; the back end scopes its own
 *   calls and loses its device on any error, which ends the scene at once (onLost); and every uncaptured error is
 *   posted with the phase it came in.
 * - A scene's 20 s race leaves the scene running when it loses, but its device is never used again: every scene opens
 *   its own instance and device.
 */
import { createInstance, toWgsl } from '../07_Execute_Actions/terminal/nightglass/index.ts'
import type { ColorOutput, VertexFormat, WgslOut } from '../07_Execute_Actions/terminal/nightglass/index.ts'
import { compilationLines, refusalReason } from './gpuPipelines.ts'
import { compareOutput, packOutput } from './nightglassCompare.ts'
import type { ImageTolerance, SceneOutput, ScenePicture } from './nightglassCompare.ts'
import { nightglassFeatures, prepareNightglassGpu, webgpuBackend } from './nightglassGpu.ts'
import type { NightglassGpuFacts } from './nightglassGpu.ts'
import { FORMAT_MAP } from './nightglassPlan.ts'
import { SCENES, corpus } from './nightglassScenes.ts'
import type { CorpusEntry, Scene } from './nightglassScenes.ts'

// ---------------------------------------------------------------------------------------------------
// What the page and the Node side agree on

/** Where the page posts. A scene's body goes to `scene` + its name (URI-encoded) + `?ms=<run time>`, with `&failed=1` and the words when it failed. */
export const CHECK_PATHS = Object.freeze({
  info: '/nightglass/info',
  corpus: '/nightglass/corpus',
  scene: '/nightglass/scene/',
  error: '/nightglass/error',
  done: '/nightglass/done',
})

/** How long one scene may run on the GPU before the check calls it failed (design section 14.5). */
export const SCENE_LIMIT_MS = 20_000

/** What the page found once the device was prepared. */
export interface CheckInfo {
  /** The adapter in one line (gpuDevice.ts adapterLine), e.g. "google / swiftshader". */
  readonly adapter: string
  readonly kind: string
  /** Nightglass's optional abilities the device has (what the page opened it with). */
  readonly features: readonly string[]
  /**
   * Nightglass's optional abilities the adapter offers. The page opens the device with every one of them, so one here
   * and not in `features` is the page's fault, and unopened does not let the pictures that need it drop out.
   */
  readonly offered: readonly string[]
  /** P5: fine derivatives tell the lanes of a quad apart. */
  readonly fine: boolean
  /**
   * Milliseconds from the page's time origin (its navigation) until runOnGpu started (the module graph loaded, every
   * file's types stripped by the server), and until the adapter, the device and the prepared facts were in hand.
   */
  readonly startedMs: number
  readonly adapterMs: number
  readonly deviceMs: number
  readonly preparedMs: number
}

/** One corpus message: the entry, and one line in compilationLines' words (or a refusal, a scope error, a lowering refusal). */
export interface CorpusFailure {
  readonly entry: string
  readonly line: string
}

/** What the corpus compile found. */
export interface CorpusReport {
  readonly entries: number
  readonly modules: number
  readonly pipelines: number
  readonly ms: number
  readonly failures: readonly CorpusFailure[]
}

/** The scenes a check runs on its own (a comma list, as the page's `?only=` gives it), or null for all. */
export function onlyOf(list: string | null | undefined): readonly string[] | null {
  if (list === null || list === undefined) return null
  const names = list.split(',').map((s) => s.trim()).filter((s) => s !== '')
  return names.length === 0 ? null : names
}

/** The scenes to run, in SCENES order; a name that is no scene is an error, not a silent skip. */
export function scenesOf(only: readonly string[] | null): readonly Scene[] {
  if (only === null) return SCENES
  const unknown = only.filter((n) => !SCENES.some((s) => s.name === n))
  if (unknown.length > 0) throw new Error(`no scene named ${unknown.join(', ')} (the scenes: ${SCENES.map((s) => s.name).join(', ')})`)
  return SCENES.filter((s) => only.includes(s.name))
}

// ---------------------------------------------------------------------------------------------------
// Scenes deferred on an adapter, with the evidence

/**
 * A scene the check runs and reports on an adapter whose known fault, outside the ledger, breaks it, and does not count
 * there as long as that fault is all that is wrong (beyondDeferral).
 */
export interface Deferral {
  readonly scene: string
  /** The adapters (by CheckInfo.adapter) the fault is known on. */
  readonly adapter: RegExp
  /**
   * Everything the fault is known to change: in the word list `list`, each [word, value] is a word the fault leaves at
   * `value` (what the adapter is known to give there) instead of the reference's. Nothing else of the scene is waived.
   */
  readonly words: { readonly list: string; readonly known: readonly (readonly [word: number, value: number])[] }
  /** The fault, and the evidence that it lies below Nightglass. */
  readonly why: string
}

/**
 * texel-extent on SwiftShader. Through a view whose base level b is above 0 and which holds more than one level,
 * SwiftShader's textureLoad at view level L reads view level max(L, b), clamped into the view: the base level is
 * taken as a floor in the view's own levels. A plain WebGPU page with no Nightglass in it shows the same (16 x 16
 * image, five levels, 2d and 2d-array views alike: base 1 count 2 reads image levels [2, 2] for view levels [0, 1],
 * base 1 count 4 [2, 2, 3, 4], base 2 count 3 [4, 4, 4]), while textureSampleLevel through the same views, every view
 * with one level, and textureDimensions and textureNumLevels are right. The scene reads level 0 of its levels 1..2
 * view and gets image level 2: words 18 and 19 of 82 (a texel of level 2 where level 1's is pinned, and zero for a
 * position inside level 1 that level 2 does not reach). WGSL and WebGPU make view level 0 the base level, the rule is
 * pinned exactly (texel reads the level asked for), and no A-number allows it. The deferral is kept on purpose: the
 * fault is SwiftShader's textureLoad, below Nightglass, so the back end carries no workaround for one software
 * adapter; the rule stays pinned exactly, words 18 and 19 are still held to the reference's value or the known one,
 * and the scene, as the design wrote it, runs on every adapter and counts on every one but SwiftShader.
 */
export const DEFERRED: readonly Deferral[] = Object.freeze([
  Object.freeze({
    scene: 'texel-extent',
    adapter: /swiftshader/i,
    // Word 18: image level 2's texel at (0, 0) of layer 1, where level 1's is pinned. Word 19: zero, for (3, 3) of
    // layer 2, which is inside level 1 (4 x 4) but not level 2 (2 x 2).
    words: Object.freeze({ list: 'texel-extent', known: Object.freeze([Object.freeze([18, 0xff960609] as const), Object.freeze([19, 0x00000000] as const)]) }),
    why: 'SwiftShader reads textureLoad level L through a view with base level b > 0 and more than one level as view level max(L, b); a plain WebGPU page shows it, without Nightglass; kept deferred on purpose: the rule stays pinned exactly, and every other adapter counts the scene',
  }),
])

/** The deferral of a scene on an adapter, or null. */
export function deferralOf(scene: string, adapter: string): Deferral | null {
  return DEFERRED.find((d) => d.scene === scene && d.adapter.test(adapter)) ?? null
}

const hex = (w: number): string => `0x${(w >>> 0).toString(16).padStart(8, '0')}`

/**
 * A scene's reference run without the pictures it makes only with a feature the adapter does not offer (Scene
 * `needs`; `features`, the device's, and `offered`, the adapter's, as the page's info lists them, or null when the
 * page said nothing), and those pictures, each with the feature it needs: the page could not draw them, so they are
 * not compared, and the check says so. Every other picture is compared. A picture whose feature the adapter offers is
 * compared even when the device lacks it (the page should have opened the device with it), so it fails as missing,
 * and `unasked` names those features for the line: a page that stops asking for a feature cannot make the pictures
 * that need it drop out of the check.
 */
export function unopened(
  scene: Scene, ref: SceneOutput, features: readonly string[] | null, offered: readonly string[] | null,
): { readonly ref: SceneOutput; readonly skipped: readonly string[]; readonly unasked: readonly string[] } {
  const needs = scene.needs ?? {}
  const lacks = (name: string): boolean => features !== null && Object.hasOwn(needs, name) && !features.includes(needs[name])
  const left = (name: string): boolean => lacks(name) && !(offered ?? []).includes(needs[name])
  const skipped = ref.pictures.filter((p) => left(p.name)).map((p) => `${p.name} (needs ${needs[p.name]})`)
  const unasked = [...new Set(ref.pictures.filter((p) => lacks(p.name) && !left(p.name)).map((p) => needs[p.name]))]
  return { ref: skipped.length === 0 ? ref : { pictures: ref.pictures.filter((p) => !left(p.name)), words: ref.words }, skipped, unasked }
}

/**
 * Why a run of a deferred scene goes beyond the deferral's known fault, in words, or null when that fault explains
 * every difference. Each of the deferral's words must hold the reference's value or the known one; then, with those
 * words put back to the reference's, every picture and every word of the run must match the reference as it must on
 * any other adapter. So a fault the deferral does not name (another word, a picture, a missing list) still fails.
 */
export function beyondDeferral(d: Deferral, ref: SceneOutput, gpu: SceneOutput, tolerance: (picture: ScenePicture) => ImageTolerance): string | null {
  const r = ref.words.find((w) => w.name === d.words.list)
  const g = gpu.words.find((w) => w.name === d.words.list)
  if (r === undefined || g === undefined || g.words.length !== r.words.length) return `the word list ${d.words.list} that the deferral names is missing or of another length`
  const odd: string[] = []
  const repaired = Uint32Array.from(g.words)
  for (const [i, value] of d.words.known) {
    const w = g.words[i] >>> 0
    if (w !== value >>> 0 && w !== r.words[i] >>> 0) odd.push(`word ${i}: GPU ${hex(w)}, neither the reference's ${hex(r.words[i])} nor the known fault's ${hex(value)}`)
    repaired[i] = r.words[i]
  }
  const rest = compareOutput(ref, { pictures: gpu.pictures, words: gpu.words.map((w) => (w === g ? { ...w, words: repaired } : w)) }, tolerance)
  for (const v of rest) {
    if ('picture' in v ? !v.picture.ok : !v.words.ok) odd.push(`${v.name}: ${'picture' in v ? v.picture.why : v.words.why}`)
  }
  return odd.length === 0 ? null : odd.join('; ')
}

// ---------------------------------------------------------------------------------------------------
// The corpus's pipelines

const VERTEX_FORMATS: { readonly [K in VertexFormat]: GPUVertexFormat } = Object.freeze({
  f32: 'float32', f32x2: 'float32x2', f32x3: 'float32x3', f32x4: 'float32x4', u32: 'uint32', u32x2: 'uint32x2', u32x3: 'uint32x3', u32x4: 'uint32x4',
  i32: 'sint32', i32x2: 'sint32x2', i32x3: 'sint32x3', i32x4: 'sint32x4', unorm8x4: 'unorm8x4',
})

function colorTarget(o: ColorOutput): GPUColorTargetState {
  const t: GPUColorTargetState = { format: FORMAT_MAP[o.format] as GPUTextureFormat, writeMask: o.mask ?? 15 }
  if (o.blend !== undefined) {
    t.blend = {
      color: { srcFactor: o.blend.color.src, dstFactor: o.blend.color.dst, operation: o.blend.color.op ?? 'add' },
      alpha: { srcFactor: o.blend.alpha.src, dstFactor: o.blend.alpha.dst, operation: o.blend.alpha.op ?? 'add' },
    }
  }
  return t
}

/** A compiled module of an entry and the entry point its lowering named. */
export interface EntryModule {
  readonly module: GPUShaderModule
  readonly entry: string
}

/**
 * The pipeline a corpus entry is made into, with layout 'auto' (so the WGSL alone decides the layout), or null for a
 * module compiled on its own. A render entry's buffers, attachments, depth and samples are the back end's own reading
 * (nightglassGpu.ts createRenderPipeline): stride 0 for a buffer with no attributes, trailing empty attachments
 * trimmed, a strip with no index format. A pipeline that keeps depth unclipped is made clipped here: the corpus is
 * compiled on any device, and the feature that pipeline needs only changes its rasterisation, not its WGSL.
 */
export function corpusPipeline(e: CorpusEntry, modules: readonly EntryModule[]): { readonly kind: 'compute'; readonly desc: GPUComputePipelineDescriptor } | { readonly kind: 'render'; readonly desc: GPURenderPipelineDescriptor } | null {
  if (e.kind === 'module') return null
  if (e.kind === 'compute') return { kind: 'compute', desc: { label: e.name, layout: 'auto', compute: { module: modules[0].module, entryPoint: modules[0].entry } } }
  const desc: GPURenderPipelineDescriptor = {
    label: e.name,
    layout: 'auto',
    vertex: {
      module: modules[0].module,
      entryPoint: modules[0].entry,
      buffers: (e.buffers ?? []).map((b) => ({
        arrayStride: b.attributes.length === 0 ? 0 : b.stride,
        stepMode: b.rate === 'instance' ? 'instance' : 'vertex',
        attributes: b.attributes.map((a) => ({ shaderLocation: a.slot, offset: a.offset, format: VERTEX_FORMATS[a.format] })),
      })),
    },
    primitive: { topology: e.topology === 'triangle-strip' ? 'triangle-strip' : 'triangle-list' },
    multisample: { count: e.samples ?? 1 },
  }
  if (e.depth !== undefined) desc.depthStencil = { format: FORMAT_MAP[e.depth.format] as GPUTextureFormat, depthWriteEnabled: e.depth.write ?? false, depthCompare: e.depth.compare ?? 'always' }
  if (modules[1] !== undefined) {
    const targets = (e.outputs ?? []).map((o) => (o === null ? null : colorTarget(o)))
    while (targets.length > 0 && targets[targets.length - 1] === null) targets.pop()
    desc.fragment = { module: modules[1].module, entryPoint: modules[1].entry, targets }
  }
  return { kind: 'render', desc }
}

// ---------------------------------------------------------------------------------------------------
// The page

/** The stub page's fetch: a POST of the body to the path. The answer's text, when it has one, is a line the page shows. */
export type Post = (path: string, body: string | Uint8Array) => Promise<unknown>

export interface RunOptions {
  /** The scenes to run (a comma list, as `?only=` gives it), or null for all. */
  readonly only: string | null
  readonly post: Post
  /** Shows a line in the page (the verdicts the server answers with, on a phone). */
  readonly show?: (line: string) => void
  /** The browser's WebGPU entry point (navigator.gpu by default). */
  readonly gpu?: GPU
  /** Skips the corpus. */
  readonly noCorpus?: boolean
}

/** An error's words, with the Fault code or the pipeline refusal's reason when it has one. */
function words(e: unknown): string {
  if (e instanceof Error) {
    const code = (e as { code?: unknown }).code
    return `${typeof code === 'string' ? `${code}: ` : ''}${e.message}`
  }
  return String(e)
}

const ERROR_FILTERS: readonly GPUErrorFilter[] = Object.freeze(['validation', 'out-of-memory', 'internal'])

/** Runs `build` under a scope trio pushed and popped with no await between; resolves with its value and the errors each scope held. */
function scoped<T>(device: GPUDevice, build: () => T): { readonly value: T; readonly errors: Promise<readonly string[]> } {
  for (const f of ERROR_FILTERS) device.pushErrorScope(f)
  let made: { readonly value: T } | null = null
  let thrown: unknown = null
  try {
    made = { value: build() }
  } catch (e) {
    thrown = e
  }
  // Popped whatever build did, innermost (internal) first, so the device's scope stack is as it was.
  const pops = ERROR_FILTERS.map(() => device.popErrorScope().catch((e: unknown) => ({ message: `the scope's pop was refused: ${words(e)}` }) as GPUError))
  if (made === null) throw thrown
  const errors = Promise.all(pops).then((popped) => popped.flatMap((err, i) => (err === null ? [] : [`WebGPU ${ERROR_FILTERS[ERROR_FILTERS.length - 1 - i]} error: ${err.message}`])))
  return { value: made.value, errors }
}

/** Every corpus entry lowered, compiled and made into its pipeline; every message a failure. */
export async function compileCorpus(device: GPUDevice): Promise<CorpusReport> {
  const t0 = performance.now()
  const entries = corpus()
  const failures: CorpusFailure[] = []
  let modules = 0
  const built = entries.map((e) => {
    let lowered: WgslOut[]
    try {
      lowered = e.modules.map((m) => toWgsl(m.module, m.options))
    } catch (err) {
      failures.push({ entry: e.name, line: `lowering refused it: ${words(err)}` })
      return null
    }
    modules += lowered.length
    const made = scoped(device, () => lowered.map((l, i) => device.createShaderModule({ label: `${e.name} [${i}]`, code: l.code })))
    return { e, lowered, made }
  })
  await Promise.all(built.map(async (b) => {
    if (b === null) return
    const infos = await Promise.all(b.made.value.map((m) => m.getCompilationInfo()))
    infos.forEach((info, i) => {
      for (const line of compilationLines(info, b.lowered[i].code)) failures.push({ entry: b.e.name, line })
    })
    for (const line of await b.made.errors) failures.push({ entry: b.e.name, line })
  }))
  const pipes = built.map((b) => {
    if (b === null) return null
    const p = corpusPipeline(b.e, b.made.value.map((module, i) => ({ module, entry: b.lowered[i].entry })))
    if (p === null) return null
    const made = scoped(device, (): Promise<unknown> => (p.kind === 'render' ? device.createRenderPipelineAsync(p.desc) : device.createComputePipelineAsync(p.desc)))
    return { e: b.e, made }
  })
  await Promise.all(pipes.map(async (x) => {
    if (x === null) return
    try {
      await x.made.value
    } catch (err) {
      failures.push({ entry: x.e.name, line: `refused (${refusalReason(err)}): ${words(err)}` })
    }
    for (const line of await x.made.errors) failures.push({ entry: x.e.name, line })
  }))
  // The entries' order, whatever order the promises settled in.
  const order = new Map(entries.map((e, i) => [e.name, i]))
  failures.sort((a, b) => (order.get(a.entry) ?? 0) - (order.get(b.entry) ?? 0))
  return { entries: entries.length, modules, pipelines: pipes.filter((p) => p !== null).length, ms: Math.round(performance.now() - t0), failures }
}

/** Runs one scene on the WebGPU back end, inside its race against SCENE_LIMIT_MS and against a loss of its device. */
export async function runScene(scene: Scene, facts: NightglassGpuFacts, limitMs = SCENE_LIMIT_MS): Promise<SceneOutput> {
  let timer: ReturnType<typeof setTimeout> | undefined
  let onLost: (reason: string) => void = () => {}
  const lost = new Promise<never>((_, reject) => {
    onLost = (reason) => reject(new Error(`the Nightglass device was lost: ${reason}`))
  })
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`past ${limitMs / 1000} s`)), limitMs)
  })
  try {
    const backend = webgpuBackend(facts, { labels: true, onLost: (reason) => onLost(reason) })
    return await Promise.race([scene.run(createInstance({ backends: [backend] })), lost, late])
  } finally {
    clearTimeout(timer)
  }
}

/** What a post's answer says to show, if anything. */
async function shown(answer: unknown, show: ((line: string) => void) | undefined): Promise<void> {
  if (show === undefined || typeof answer !== 'object' || answer === null || typeof (answer as { text?: unknown }).text !== 'function') return
  const text = await (answer as { text(): Promise<string> }).text()
  if (text !== '') show(text)
}

/** The page's run (see the head of the file). Never throws: what goes wrong is posted, and `done` always is. */
export async function runOnGpu(options: RunOptions): Promise<void> {
  const { post, show } = options
  const startedMs = Math.round(performance.now())
  const ms = (): number => Math.round(performance.now())
  let phase = 'start'
  const error = async (text: string): Promise<void> => {
    show?.(`error: ${text}`)
    await post(CHECK_PATHS.error, text)
  }
  try {
    const scenes = scenesOf(onlyOf(options.only))
    const gpu = options.gpu ?? (globalThis as { navigator?: { gpu?: GPU } }).navigator?.gpu
    if (gpu === undefined) {
      await error('this browser has no WebGPU (navigator.gpu is missing)')
      return
    }
    phase = 'adapter'
    const adapter = await gpu.requestAdapter()
    if (adapter === null) {
      await error('no WebGPU adapter')
      return
    }
    const adapterMs = ms()
    const requiredFeatures = (['float32-filterable', 'depth-clip-control'] as const).filter((f) => adapter.features.has(f))
    phase = 'device'
    const device = await adapter.requestDevice({ requiredFeatures })
    const deviceMs = ms()
    device.addEventListener('uncapturederror', (ev) => {
      void error(`WebGPU uncaptured error (during ${phase}): ${(ev as GPUUncapturedErrorEvent).error.message}`)
    })
    let finished = false
    void device.lost.then((info) => {
      if (!finished) void error(`the GPUDevice was lost (during ${phase}): ${info.reason}: ${info.message}`)
    })
    phase = 'prepare'
    const facts = await prepareNightglassGpu(device, adapter.info ?? null)
    if ('refused' in facts) {
      await error(`prepare refused the device: ${facts.refused}`)
      return
    }
    const info: CheckInfo = { adapter: facts.line, kind: facts.kind, features: facts.features, offered: nightglassFeatures(adapter.features), fine: facts.fine, startedMs, adapterMs, deviceMs, preparedMs: ms() }
    await shown(await post(CHECK_PATHS.info, JSON.stringify(info)), show)
    if (options.noCorpus !== true) {
      phase = 'corpus'
      await shown(await post(CHECK_PATHS.corpus, JSON.stringify(await compileCorpus(device))), show)
    }
    for (const scene of scenes) {
      phase = `scene ${scene.name}`
      const s0 = performance.now()
      const at = (): string => `${CHECK_PATHS.scene}${encodeURIComponent(scene.name)}?ms=${Math.round(performance.now() - s0)}`
      let out: SceneOutput
      try {
        out = await runScene(scene, facts)
      } catch (e) {
        await shown(await post(`${at()}&failed=1`, (e instanceof Error && e.stack) || words(e)), show)
        continue
      }
      await shown(await post(at(), packOutput(out)), show)
    }
    phase = 'end'
    await device.queue.onSubmittedWorkDone()
    finished = true
  } catch (e) {
    await error(`the page stopped (during ${phase}): ${(e instanceof Error && e.stack) || words(e)}`)
  } finally {
    await shown(await post(CHECK_PATHS.done, JSON.stringify({ ms: ms() })), show)
  }
}
