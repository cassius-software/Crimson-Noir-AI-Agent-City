// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? nightglassFake.node.ts stands in for WebGPU in the Nightglass back end's tests, and a fake
 * that quietly accepts a call WebGPU refuses would let a back-end bug through to a lost device on a phone. So every
 * rule the fake enforces has one refusing test here, each beside an accepted twin that differs from it in one thing
 * (`run(k, bad)`), with the WebGPU section it comes from. The buffers' and textures' bytes are pinned too: writes,
 * copies, clears, render-pass loads, stores and resolves, mapped reads and writes. The rest pins what a test of the back
 * end leans on: promises that settle only on flush(), held or failed on demand, the device lost or destroyed, the
 * scope depth of every call, draws and dispatches recorded as the queue runs them (an indirect one its queue skips
 * recorded as skipped), and runDispatch, through which a test stands in for a compute shader the fake cannot run.
 * Each case uses nothing but its `k` (makeKit: the device and WebGPU's flag namespaces), so the same source runs in a
 * real browser: a scratch script ran RULES and BYTES in headless Chromium on its software WebGPU and confirmed that
 * every refused call is refused there in the same way, every accepted twin is accepted, and every byte is the same.
 * What breaks if it is removed? Nothing would show that the fake still refuses what WebGPU refuses, so the back end's
 * tests could pass against a fake that has drifted from the browser.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Script } from 'node:vm'
import { BUFFER_USAGE, createFakeGpu, DEFAULT_LIMITS, FakePipelineError, FakeValidationError, installFakeGlobals, MAP_MODE, SHADER_STAGE, TEXTURE_USAGE, type FakeGpu, type FakeGpuOptions } from './nightglassFake.node.ts'

// ---------------------------------------------------------------------------------------------------------------
// The kit every case is handed

/** WebGPU's flag namespaces, as the browser has them (GPUBufferUsage, GPUTextureUsage, GPUShaderStage, GPUMapMode). */
export interface Flags { readonly BU: typeof BUFFER_USAGE; readonly TU: typeof TEXTURE_USAGE; readonly SS: typeof SHADER_STAGE; readonly MM: typeof MAP_MODE }
interface TexMore { readonly layers?: number; readonly levels?: number; readonly samples?: number; readonly viewFormats?: GPUTextureFormat[] }
interface RenderOpts {
  readonly code?: string
  readonly groups?: GPUBindGroupLayout[]
  readonly buffers?: (GPUVertexBufferLayout | null)[]
  readonly targets?: (GPUColorTargetState | null)[] | null
  readonly depth?: GPUDepthStencilState
  readonly topology?: GPUPrimitiveTopology
  readonly strip?: GPUIndexFormat
  readonly samples?: number
  readonly unclipped?: boolean
  readonly a2c?: boolean
}

/**
 * The helpers the cases share, built on `device` alone. It names nothing outside its parameters, so its source is
 * shipped as it is to the browser for the cross-check.
 */
export function makeKit(device: GPUDevice, flags: Flags) {
  const { BU, TU, SS, MM } = flags
  const VS_FS = '@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { return vec4f(f32(i), 0.0, 0.0, 1.0); }\n' +
    '@fragment fn fs() -> @location(0) vec4f { return vec4f(1.0, 0.0, 0.0, 1.0); }\n'
  const VS_IN = '@vertex fn vs(@location(0) p: vec2f) -> @builtin(position) vec4f { return vec4f(p, 0.0, 1.0); }\n' +
    '@fragment fn fs() -> @location(0) vec4f { return vec4f(1.0, 0.0, 0.0, 1.0); }\n'
  const STORAGE_CS = '@group(0) @binding(0) var<storage, read_write> data: array<u32>;\n@compute @workgroup_size(1) fn main() { data[0] = 1u; }\n'
  const buf = (size: number, usage: number) => device.createBuffer({ size, usage })
  const tex = (w: number, h: number, format: GPUTextureFormat, usage: number, more: TexMore = {}) =>
    device.createTexture({ size: [w, h, more.layers ?? 1], format, usage, mipLevelCount: more.levels ?? 1, sampleCount: more.samples ?? 1, viewFormats: more.viewFormats ?? [] })
  const module = (code: string) => device.createShaderModule({ code })
  const bgl = (entries: GPUBindGroupLayoutEntry[]) => device.createBindGroupLayout({ entries })
  const layout = (groups: GPUBindGroupLayout[]) => device.createPipelineLayout({ bindGroupLayouts: groups })
  const group = (l: GPUBindGroupLayout, resources: GPUBindingResource[]) => device.createBindGroup({ layout: l, entries: resources.map((resource, binding) => ({ binding, resource })) })
  const computeDesc = (code: string, groups: GPUBindGroupLayout[] = [], entryPoint = 'main'): GPUComputePipelineDescriptor => ({ layout: layout(groups), compute: { module: module(code), entryPoint } })
  const compute = (code: string, groups: GPUBindGroupLayout[] = [], entryPoint = 'main') => device.createComputePipeline(computeDesc(code, groups, entryPoint))
  const renderDesc = (o: RenderOpts = {}): GPURenderPipelineDescriptor => {
    const m = module(o.code ?? VS_FS)
    return {
      layout: layout(o.groups ?? []),
      vertex: { module: m, entryPoint: 'vs', buffers: o.buffers ?? [] },
      primitive: { topology: o.topology ?? 'triangle-list', stripIndexFormat: o.strip, unclippedDepth: o.unclipped },
      depthStencil: o.depth,
      multisample: { count: o.samples ?? 1, alphaToCoverageEnabled: o.a2c },
      fragment: o.targets === null ? undefined : { module: m, entryPoint: 'fs', targets: o.targets ?? [{ format: 'rgba8unorm' }] },
    }
  }
  const render = (o: RenderOpts = {}) => device.createRenderPipeline(renderDesc(o))
  /**
   * An object made invalid at its creation, whose creation error an inner scope of its own catches, so that only its
   * use is judged. What makes it invalid leaves what its use checks (usage, size, levels) as a valid one would have it.
   */
  const invalid = <T>(make: () => T): T => {
    device.pushErrorScope('validation')
    const made = make()
    void device.popErrorScope()
    return made
  }
  const encode = (f: (e: GPUCommandEncoder) => void) => {
    const e = device.createCommandEncoder()
    f(e)
    return e.finish()
  }
  const submit = (f: (e: GPUCommandEncoder) => void) => device.queue.submit([encode(f)])
  const RA = TU.RENDER_ATTACHMENT | TU.COPY_SRC | TU.TEXTURE_BINDING
  const view = (format: GPUTextureFormat = 'rgba8unorm', w = 4, h = 4, samples = 1) => tex(w, h, format, samples > 1 ? TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING : RA, { samples }).createView()
  const color = (v: GPUTextureView, more: Partial<GPURenderPassColorAttachment> = {}): GPURenderPassColorAttachment => ({ view: v, loadOp: 'clear', storeOp: 'store', ...more })
  const depthAt = (v: GPUTextureView): GPURenderPassDepthStencilAttachment => ({ view: v, depthLoadOp: 'clear', depthStoreOp: 'store', depthClearValue: 1 })
  const pass = (e: GPUCommandEncoder, colors: (GPUTextureView | null)[], depth?: GPURenderPassDepthStencilAttachment) =>
    e.beginRenderPass({ colorAttachments: colors.map((v) => (v ? color(v) : null)), depthStencilAttachment: depth })
  const inPass = (f: (p: GPURenderPassEncoder) => void, colors: (GPUTextureView | null)[] = [view()], depth?: GPURenderPassDepthStencilAttachment) => encode((e) => {
    const p = pass(e, colors, depth)
    f(p)
    p.end()
  })
  const inCompute = (f: (p: GPUComputePassEncoder) => void) => encode((e) => {
    const p = e.beginComputePass()
    f(p)
    p.end()
  })
  /** `size` bytes of a buffer from `offset`, through a mapped copy. */
  const read = async (src: GPUBuffer, offset: number, size: number) => {
    const r = buf(size, BU.MAP_READ | BU.COPY_DST)
    submit((e) => e.copyBufferToBuffer(src, offset, r, 0, size))
    await r.mapAsync(MM.READ)
    const out = [...new Uint8Array(r.getMappedRange())]
    r.unmap()
    return out
  }
  /** The rows of one subresource, `rowBytes` each, through a copy with 256-byte rows. */
  const readTexture = async (t: GPUTexture, w: number, h: number, rowBytes: number, level = 0, layer = 0, aspect: GPUTextureAspect = 'all') => {
    const r = buf(256 * h, BU.MAP_READ | BU.COPY_DST)
    submit((e) => e.copyTextureToBuffer({ texture: t, mipLevel: level, origin: [0, 0, layer], aspect }, { buffer: r, bytesPerRow: 256, rowsPerImage: h }, [w, h, 1]))
    await r.mapAsync(MM.READ)
    const all = new Uint8Array(r.getMappedRange())
    const out: number[] = []
    for (let y = 0; y < h; y++) out.push(...all.subarray(y * 256, y * 256 + rowBytes))
    r.unmap()
    return out
  }
  return { device, queue: device.queue, BU, TU, SS, MM, VS_FS, VS_IN, STORAGE_CS, RA, buf, tex, module, bgl, layout, group, computeDesc, compute, renderDesc, render, invalid, encode, submit, view, color, depthAt, pass, inPass, inCompute, read, readTexture }
}
export type Kit = ReturnType<typeof makeKit>

const FLAGS: Flags = { BU: BUFFER_USAGE, TU: TEXTURE_USAGE, SS: SHADER_STAGE, MM: MAP_MODE }

// ---------------------------------------------------------------------------------------------------------------
// The rules: each refused call (bad) beside its accepted twin

/**
 * How a refused call shows, joined by '+': `validation` (an error in the case's validation scope), `throw:<name>` (an
 * exception), `reject:<name>` (a promise the case returned rejected), `uncaptured` (an error no scope caught).
 */
export interface Rule {
  readonly section: string
  readonly name: string
  readonly expect: string
  readonly run: (k: Kit, bad: boolean) => unknown
  /** The case pushes and pops its own scopes: the runner pushes none. */
  readonly bare?: boolean
  /**
   * What Chromium 153 does instead, where it departs from the specification. The fake keeps the specification's rule,
   * the stricter of the two, so a back end that passes the fake passes both.
   */
  readonly chromium?: string
}
export const RULES: Rule[] = []
const rule = (section: string, name: string, expect: string, run: Rule['run'], bare = false, chromium?: string) => { RULES.push({ section, name, expect, run, bare, chromium }) }
const V = 'validation'
const MAPREJECT = 'validation+reject:OperationError'

// §5.1.3 Buffer creation.
rule('5.1.3', 'createBuffer: the usage is not 0', V, (k, bad) => k.buf(4, bad ? 0 : k.BU.COPY_DST))
rule('5.1.3', 'createBuffer: MAP_READ goes with COPY_DST only', V, (k, bad) => k.buf(4, k.BU.MAP_READ | (bad ? k.BU.UNIFORM : k.BU.COPY_DST)))
rule('5.1.3', 'createBuffer: MAP_WRITE goes with COPY_SRC only', V, (k, bad) => k.buf(4, k.BU.MAP_WRITE | (bad ? k.BU.COPY_DST : k.BU.COPY_SRC)))
rule('5.1.3', 'createBuffer: the size is within maxBufferSize', V, (k, bad) => k.buf(bad ? 268435456 + 4 : 256, k.BU.COPY_DST))
rule('5.1.3', 'createBuffer: a buffer mapped at creation has a size that is a multiple of 4', 'throw:RangeError', (k, bad) => k.device.createBuffer({ size: bad ? 6 : 8, usage: k.BU.COPY_SRC, mappedAtCreation: true }))
rule('5.1.3', 'createBuffer: the usage has no unknown bits', V, (k, bad) => k.buf(16, k.BU.COPY_DST | (bad ? 0x10000 : 0)))

// §5.2 Buffer mapping.
rule('5.2', 'mapAsync READ needs MAP_READ', MAPREJECT, (k, bad) => k.buf(16, bad ? k.BU.COPY_DST : k.BU.MAP_READ | k.BU.COPY_DST).mapAsync(k.MM.READ))
rule('5.2', 'mapAsync WRITE needs MAP_WRITE', MAPREJECT, (k, bad) => k.buf(16, bad ? k.BU.MAP_READ | k.BU.COPY_DST : k.BU.MAP_WRITE | k.BU.COPY_SRC).mapAsync(k.MM.WRITE))
rule('5.2', 'mapAsync: the offset is a multiple of 8', MAPREJECT, (k, bad) => k.buf(32, k.BU.MAP_READ | k.BU.COPY_DST).mapAsync(k.MM.READ, bad ? 4 : 8, 8))
rule('5.2', 'mapAsync: the size is a multiple of 4', MAPREJECT, (k, bad) => k.buf(32, k.BU.MAP_READ | k.BU.COPY_DST).mapAsync(k.MM.READ, 0, bad ? 6 : 8))
rule('5.2', 'mapAsync: the range lies in the buffer', MAPREJECT, (k, bad) => k.buf(32, k.BU.MAP_READ | k.BU.COPY_DST).mapAsync(k.MM.READ, 16, bad ? 24 : 16))
rule('5.2', 'mapAsync: the mode is exactly one of READ and WRITE', MAPREJECT, (k, bad) => k.buf(16, k.BU.MAP_READ | k.BU.COPY_DST).mapAsync(bad ? k.MM.READ | k.MM.WRITE : k.MM.READ))
rule('5.2', 'mapAsync: the buffer is valid', MAPREJECT, (k, bad) => (bad ? k.invalid(() => k.buf(16, k.BU.MAP_READ | k.BU.COPY_DST | k.BU.COPY_SRC)) : k.buf(16, k.BU.MAP_READ | k.BU.COPY_DST)).mapAsync(k.MM.READ))
// The specification's "early-reject steps" generate a validation error too; Chromium only rejects.
rule('5.2', 'mapAsync: not while a map is pending', MAPREJECT, (k, bad) => {
  const b = k.buf(16, k.BU.MAP_READ | k.BU.COPY_DST)
  return [b.mapAsync(k.MM.READ), bad ? b.mapAsync(k.MM.READ) : null]
}, false, 'reject:OperationError')
rule('5.2', 'mapAsync: not on a destroyed buffer', MAPREJECT, (k, bad) => {
  const b = k.buf(16, k.BU.MAP_READ | k.BU.COPY_DST)
  if (bad) b.destroy()
  return b.mapAsync(k.MM.READ)
})
rule('5.2', 'getMappedRange: only on a mapped buffer', 'throw:OperationError', (k, bad) => k.device.createBuffer({ size: 16, usage: k.BU.COPY_SRC, mappedAtCreation: !bad }).getMappedRange())
rule('5.2', 'getMappedRange: the offset is a multiple of 8', 'throw:OperationError', (k, bad) => k.device.createBuffer({ size: 16, usage: k.BU.COPY_SRC, mappedAtCreation: true }).getMappedRange(bad ? 4 : 8, 8))
rule('5.2', 'getMappedRange: the size is a multiple of 4', 'throw:OperationError', (k, bad) => k.device.createBuffer({ size: 16, usage: k.BU.COPY_SRC, mappedAtCreation: true }).getMappedRange(0, bad ? 6 : 8))
rule('5.2', 'getMappedRange: the range lies in the mapping', 'throw:OperationError', (k, bad) => k.device.createBuffer({ size: 16, usage: k.BU.COPY_SRC, mappedAtCreation: true }).getMappedRange(8, bad ? 16 : 8))
rule('5.2', 'getMappedRange: no two ranges handed out overlap', 'throw:OperationError', (k, bad) => {
  const b = k.device.createBuffer({ size: 32, usage: k.BU.COPY_SRC, mappedAtCreation: true })
  b.getMappedRange(0, 16)
  b.getMappedRange(bad ? 8 : 16, 16)
})
rule('5.2', 'unmap rejects a pending map with an AbortError', 'reject:AbortError', (k, bad) => {
  const b = k.buf(16, k.BU.MAP_READ | k.BU.COPY_DST)
  const p = b.mapAsync(k.MM.READ)
  if (bad) b.unmap()
  return p
})
rule('5.2', 'writeBuffer: not into a mapped buffer', V, (k, bad) => {
  const b = k.device.createBuffer({ size: 16, usage: k.BU.COPY_DST | k.BU.UNIFORM, mappedAtCreation: true })
  if (!bad) b.unmap()
  k.queue.writeBuffer(b, 0, new Uint8Array(4))
})
rule('5.2', 'submit: no buffer the commands use is mapped', V, (k, bad) => {
  const b = k.device.createBuffer({ size: 16, usage: k.BU.COPY_DST | k.BU.COPY_SRC, mappedAtCreation: true })
  if (!bad) b.unmap()
  k.submit((e) => e.clearBuffer(b))
})
rule('5.2', 'submit: no buffer the commands use has a map pending', V, (k, bad) => {
  const b = k.buf(16, k.BU.MAP_READ | k.BU.COPY_DST)
  const p = bad ? b.mapAsync(k.MM.READ) : null
  k.submit((e) => e.clearBuffer(b))
  return p
})

// §19.2 writeBuffer.
rule('19.2', 'writeBuffer: the buffer has COPY_DST', V, (k, bad) => k.queue.writeBuffer(k.buf(16, bad ? k.BU.UNIFORM : k.BU.UNIFORM | k.BU.COPY_DST), 0, new Uint8Array(4)))
rule('19.2', 'writeBuffer: the offset is a multiple of 4', V, (k, bad) => k.queue.writeBuffer(k.buf(16, k.BU.COPY_DST), bad ? 2 : 4, new Uint8Array(4)))
rule('19.2', 'writeBuffer: the size is a multiple of 4 bytes', 'throw:OperationError', (k, bad) => k.queue.writeBuffer(k.buf(16, k.BU.COPY_DST), 0, new Uint8Array(bad ? 3 : 4)))
rule('19.2', 'writeBuffer: the range lies in the buffer', V, (k, bad) => k.queue.writeBuffer(k.buf(16, k.BU.COPY_DST), bad ? 16 : 12, new Uint8Array(4)))
rule('19.2', 'writeBuffer: the range lies in the data, counted in elements', 'throw:OperationError', (k, bad) => k.queue.writeBuffer(k.buf(16, k.BU.COPY_DST), 0, new Uint32Array(2), 1, bad ? 2 : 1))
rule('19.2', 'writeBuffer: not into a destroyed buffer', V, (k, bad) => {
  const b = k.buf(16, k.BU.COPY_DST)
  if (bad) b.destroy()
  k.queue.writeBuffer(b, 0, new Uint8Array(4))
})
rule('19.2', 'writeBuffer: the buffer is valid', V, (k, bad) => k.queue.writeBuffer(bad ? k.invalid(() => k.buf(16, k.BU.COPY_DST | k.BU.MAP_WRITE)) : k.buf(16, k.BU.COPY_DST), 0, new Uint8Array(4)))

// §13.4 Buffer copy commands.
rule('13.4', 'copyBufferToBuffer: the source has COPY_SRC', V, (k, bad) => k.encode((e) => e.copyBufferToBuffer(k.buf(16, bad ? k.BU.COPY_DST : k.BU.COPY_SRC), 0, k.buf(16, k.BU.COPY_DST), 0, 16)))
rule('13.4', 'copyBufferToBuffer: the destination has COPY_DST', V, (k, bad) => k.encode((e) => e.copyBufferToBuffer(k.buf(16, k.BU.COPY_SRC), 0, k.buf(16, bad ? k.BU.COPY_SRC : k.BU.COPY_DST), 0, 16)))
rule('13.4', 'copyBufferToBuffer: the size is a multiple of 4', V, (k, bad) => k.encode((e) => e.copyBufferToBuffer(k.buf(16, k.BU.COPY_SRC), 0, k.buf(16, k.BU.COPY_DST), 0, bad ? 6 : 8)))
rule('13.4', 'copyBufferToBuffer: the offsets are multiples of 4', V, (k, bad) => k.encode((e) => e.copyBufferToBuffer(k.buf(16, k.BU.COPY_SRC), bad ? 2 : 4, k.buf(16, k.BU.COPY_DST), 0, 8)))
rule('13.4', 'copyBufferToBuffer: both ranges lie in their buffers', V, (k, bad) => k.encode((e) => e.copyBufferToBuffer(k.buf(16, k.BU.COPY_SRC), 0, k.buf(16, k.BU.COPY_DST), bad ? 12 : 8, 8)))
rule('13.4', 'copyBufferToBuffer: the source is not the destination', V, (k, bad) => {
  const b = k.buf(32, k.BU.COPY_SRC | k.BU.COPY_DST)
  k.encode((e) => e.copyBufferToBuffer(b, 0, bad ? b : k.buf(32, k.BU.COPY_DST), 16, 16))
})
rule('13.4', 'copyBufferToBuffer: the source is valid', V, (k, bad) => k.encode((e) => e.copyBufferToBuffer(bad ? k.invalid(() => k.buf(16, k.BU.COPY_SRC | k.BU.MAP_READ)) : k.buf(16, k.BU.COPY_SRC), 0, k.buf(16, k.BU.COPY_DST), 0, 16)))
rule('13.4', 'copyBufferToBuffer: the destination is valid', V, (k, bad) => k.encode((e) => e.copyBufferToBuffer(k.buf(16, k.BU.COPY_SRC), 0, bad ? k.invalid(() => k.buf(16, k.BU.COPY_DST | k.BU.MAP_WRITE)) : k.buf(16, k.BU.COPY_DST), 0, 16)))
rule('13.4', 'copyBufferToBuffer: the destination offset is a multiple of 4', V, (k, bad) => k.encode((e) => e.copyBufferToBuffer(k.buf(16, k.BU.COPY_SRC), 0, k.buf(16, k.BU.COPY_DST), bad ? 2 : 4, 8)))
rule('13.4', 'copyBufferToBuffer: the source range lies in the source', V, (k, bad) => k.encode((e) => e.copyBufferToBuffer(k.buf(16, k.BU.COPY_SRC), bad ? 12 : 8, k.buf(16, k.BU.COPY_DST), 0, 8)))
rule('13.4', 'clearBuffer: the buffer has COPY_DST', V, (k, bad) => k.encode((e) => e.clearBuffer(k.buf(16, bad ? k.BU.COPY_SRC : k.BU.COPY_DST))))
rule('13.4', 'clearBuffer: the offset and size are multiples of 4', V, (k, bad) => k.encode((e) => e.clearBuffer(k.buf(16, k.BU.COPY_DST), 4, bad ? 6 : 8)))
rule('13.4', 'clearBuffer: the range lies in the buffer', V, (k, bad) => k.encode((e) => e.clearBuffer(k.buf(16, k.BU.COPY_DST), 8, bad ? 12 : 8)))
rule('13.4', 'clearBuffer: the buffer is valid', V, (k, bad) => k.encode((e) => e.clearBuffer(bad ? k.invalid(() => k.buf(16, k.BU.COPY_DST | k.BU.MAP_WRITE)) : k.buf(16, k.BU.COPY_DST))))
rule('13.4', 'clearBuffer: the offset is a multiple of 4', V, (k, bad) => k.encode((e) => e.clearBuffer(k.buf(16, k.BU.COPY_DST), bad ? 2 : 4, 8)))
rule('19.2', 'submit: no buffer the commands use is destroyed', V, (k, bad) => {
  const s = k.buf(16, k.BU.COPY_SRC)
  const cb = k.encode((e) => e.copyBufferToBuffer(s, 0, k.buf(16, k.BU.COPY_DST), 0, 16))
  if (bad) s.destroy()
  k.queue.submit([cb])
})

// §13.5 Texel copy commands, with §11.2's validation of the buffer layout and the texture range.
rule('11.2.2', 'copyBufferToTexture: bytesPerRow is a multiple of 256', V, (k, bad) => k.encode((e) => e.copyBufferToTexture({ buffer: k.buf(1024, k.BU.COPY_SRC), bytesPerRow: bad ? 16 : 256 }, { texture: k.tex(4, 4, 'rgba8unorm', k.TU.COPY_DST) }, [4, 2])))
rule('11.2.6', 'copyBufferToTexture: bytesPerRow is given for more than one row', V, (k, bad) => k.encode((e) => e.copyBufferToTexture({ buffer: k.buf(1024, k.BU.COPY_SRC), bytesPerRow: bad ? undefined : 256 }, { texture: k.tex(4, 4, 'rgba8unorm', k.TU.COPY_DST) }, [4, 2])))
rule('11.2.6', 'copyBufferToTexture: rowsPerImage is given for more than one layer', V, (k, bad) => k.encode((e) => e.copyBufferToTexture({ buffer: k.buf(4096, k.BU.COPY_SRC), bytesPerRow: 256, rowsPerImage: bad ? undefined : 4 }, { texture: k.tex(4, 4, 'rgba8unorm', k.TU.COPY_DST, { layers: 2 }) }, [4, 4, 2])))
rule('11.2.6', 'copyBufferToTexture: rowsPerImage covers the rows of a layer', V, (k, bad) => k.encode((e) => e.copyBufferToTexture({ buffer: k.buf(4096, k.BU.COPY_SRC), bytesPerRow: 256, rowsPerImage: bad ? 2 : 4 }, { texture: k.tex(4, 4, 'rgba8unorm', k.TU.COPY_DST, { layers: 2 }) }, [4, 4, 2])))
rule('11.2.6', 'copyBufferToTexture: bytesPerRow covers a row', V, (k, bad) => k.encode((e) => e.copyBufferToTexture({ buffer: k.buf(1024, k.BU.COPY_SRC), bytesPerRow: 256 }, { texture: k.tex(128, 2, 'rgba8unorm', k.TU.COPY_DST) }, [bad ? 65 : 64, 2])))
rule('13.5', 'copyBufferToTexture: the offset is a multiple of the texel block size', V, (k, bad) => k.encode((e) => e.copyBufferToTexture({ buffer: k.buf(64, k.BU.COPY_SRC), offset: bad ? 2 : 4 }, { texture: k.tex(4, 4, 'rgba8unorm', k.TU.COPY_DST) }, [1, 1])))
rule('11.2.6', 'copyBufferToTexture: the buffer holds the whole copy', V, (k, bad) => k.encode((e) => e.copyBufferToTexture({ buffer: k.buf(bad ? 268 : 272, k.BU.COPY_SRC), bytesPerRow: 256 }, { texture: k.tex(4, 4, 'rgba8unorm', k.TU.COPY_DST) }, [4, 2])))
rule('13.5', 'copyBufferToTexture: the buffer has COPY_SRC', V, (k, bad) => k.encode((e) => e.copyBufferToTexture({ buffer: k.buf(64, bad ? k.BU.COPY_DST : k.BU.COPY_SRC) }, { texture: k.tex(4, 4, 'rgba8unorm', k.TU.COPY_DST) }, [4, 1])))
rule('13.5', 'copyBufferToTexture: the texture has COPY_DST', V, (k, bad) => k.encode((e) => e.copyBufferToTexture({ buffer: k.buf(64, k.BU.COPY_SRC) }, { texture: k.tex(4, 4, 'rgba8unorm', bad ? k.TU.COPY_SRC : k.TU.COPY_DST) }, [4, 1])))
rule('26.1.2', 'copyBufferToTexture: depth32float is no destination of a buffer copy', V, (k, bad) => k.encode((e) => e.copyBufferToTexture({ buffer: k.buf(1024, k.BU.COPY_SRC), bytesPerRow: 256 }, { texture: k.tex(4, 4, bad ? 'depth32float' : 'depth16unorm', k.TU.COPY_DST), aspect: 'depth-only' }, [4, 4])))
rule('13.5', 'copyBufferToTexture: the buffer is valid', V, (k, bad) => k.encode((e) => e.copyBufferToTexture({ buffer: bad ? k.invalid(() => k.buf(64, k.BU.COPY_SRC | k.BU.MAP_READ)) : k.buf(64, k.BU.COPY_SRC) }, { texture: k.tex(4, 4, 'rgba8unorm', k.TU.COPY_DST) }, [4, 1])))
rule('13.5', 'copyTextureToBuffer: the buffer is valid', V, (k, bad) => k.encode((e) => e.copyTextureToBuffer({ texture: k.tex(4, 4, 'rgba8unorm', k.TU.COPY_SRC) }, { buffer: bad ? k.invalid(() => k.buf(64, k.BU.COPY_DST | k.BU.MAP_WRITE)) : k.buf(64, k.BU.COPY_DST) }, [4, 1])))
rule('11.2.2', 'copyTextureToBuffer: bytesPerRow is a multiple of 256', V, (k, bad) => k.encode((e) => e.copyTextureToBuffer({ texture: k.tex(4, 4, 'rgba8unorm', k.TU.COPY_SRC) }, { buffer: k.buf(1024, k.BU.COPY_DST), bytesPerRow: bad ? 16 : 256 }, [4, 2])))
rule('11.2.3', 'copyTextureToBuffer: the texture is valid', V, (k, bad) => k.encode((e) => e.copyTextureToBuffer({ texture: bad ? k.invalid(() => k.tex(4, 4, 'rgba8unorm', k.TU.COPY_SRC, { levels: 4 })) : k.tex(4, 4, 'rgba8unorm', k.TU.COPY_SRC) }, { buffer: k.buf(64, k.BU.COPY_DST) }, [4, 1])))
rule('11.2.3', 'copyTextureToBuffer: the mip level is below mipLevelCount, even where the region would fit', V, (k, bad) => k.encode((e) => e.copyTextureToBuffer({ texture: k.tex(4, 4, 'rgba8unorm', k.TU.COPY_SRC), mipLevel: bad ? 1 : 0 }, { buffer: k.buf(1024, k.BU.COPY_DST), bytesPerRow: 256 }, [2, 2])))
rule('13.5', 'copyTextureToBuffer: a GPUOrigin3D sequence holds at most 3 numbers', 'throw:TypeError', (k, bad) => k.encode((e) => e.copyTextureToBuffer({ texture: k.tex(4, 4, 'rgba8unorm', k.TU.COPY_SRC), origin: bad ? [0, 0, 0, 0] : [0, 0, 0] }, { buffer: k.buf(64, k.BU.COPY_DST) }, [4, 1])))
rule('11.2.6', 'copyTextureToBuffer: the region lies in the texture', V, (k, bad) => k.encode((e) => e.copyTextureToBuffer({ texture: k.tex(4, 4, 'rgba8unorm', k.TU.COPY_SRC), origin: [bad ? 2 : 0, 0] }, { buffer: k.buf(1024, k.BU.COPY_DST), bytesPerRow: 256 }, [4, 4])))
rule('11.2.3', 'copyTextureToBuffer: the mip level exists', V, (k, bad) => k.encode((e) => e.copyTextureToBuffer({ texture: k.tex(4, 4, 'rgba8unorm', k.TU.COPY_SRC, { levels: 2 }), mipLevel: bad ? 2 : 1 }, { buffer: k.buf(1024, k.BU.COPY_DST), bytesPerRow: 256 }, [2, 2])))
rule('13.5', 'copyTextureToBuffer: the buffer has COPY_DST', V, (k, bad) => k.encode((e) => e.copyTextureToBuffer({ texture: k.tex(4, 4, 'rgba8unorm', k.TU.COPY_SRC) }, { buffer: k.buf(64, bad ? k.BU.COPY_SRC : k.BU.COPY_DST) }, [4, 1])))
rule('13.5', 'copyTextureToBuffer: the texture has COPY_SRC', V, (k, bad) => k.encode((e) => e.copyTextureToBuffer({ texture: k.tex(4, 4, 'rgba8unorm', bad ? k.TU.COPY_DST : k.TU.COPY_SRC) }, { buffer: k.buf(64, k.BU.COPY_DST) }, [4, 1])))
rule('11.2.3', 'copyTextureToBuffer: not from a multisampled texture', V, (k, bad) => k.encode((e) => e.copyTextureToBuffer({ texture: k.tex(4, 4, 'rgba8unorm', k.TU.COPY_SRC | k.TU.RENDER_ATTACHMENT, { samples: bad ? 4 : 1 }) }, { buffer: k.buf(1024, k.BU.COPY_DST), bytesPerRow: 256 }, [4, 4])))
rule('11.2.6', 'copyTextureToBuffer: a depth copy covers the whole subresource', V, (k, bad) => k.encode((e) => e.copyTextureToBuffer({ texture: k.tex(4, 4, 'depth16unorm', k.TU.COPY_SRC), aspect: 'depth-only' }, { buffer: k.buf(1024, k.BU.COPY_DST), bytesPerRow: 256 }, [bad ? 2 : 4, 4])))
rule('11.2.3', 'copyTextureToBuffer: a depth copy has an offset that is a multiple of 4', V, (k, bad) => k.encode((e) => e.copyTextureToBuffer({ texture: k.tex(4, 4, 'depth16unorm', k.TU.COPY_SRC), aspect: 'depth-only' }, { buffer: k.buf(1024, k.BU.COPY_DST), offset: bad ? 2 : 4, bytesPerRow: 256 }, [4, 4])))
rule('11.2.3', 'copyTextureToBuffer: a depth copy names one aspect that the format has', V, (k, bad) => k.encode((e) => e.copyTextureToBuffer({ texture: k.tex(4, 4, 'depth16unorm', k.TU.COPY_SRC), aspect: bad ? 'stencil-only' : 'depth-only' }, { buffer: k.buf(1024, k.BU.COPY_DST), bytesPerRow: 256 }, [4, 4])))
rule('13.5', 'copyTextureToTexture: the source has COPY_SRC', V, (k, bad) => k.encode((e) => e.copyTextureToTexture({ texture: k.tex(4, 4, 'rgba8unorm', bad ? k.TU.COPY_DST : k.TU.COPY_SRC) }, { texture: k.tex(4, 4, 'rgba8unorm', k.TU.COPY_DST) }, [4, 4])))
rule('13.5', 'copyTextureToTexture: the destination has COPY_DST', V, (k, bad) => k.encode((e) => e.copyTextureToTexture({ texture: k.tex(4, 4, 'rgba8unorm', k.TU.COPY_SRC) }, { texture: k.tex(4, 4, 'rgba8unorm', bad ? k.TU.COPY_SRC : k.TU.COPY_DST) }, [4, 4])))
rule('13.5', 'copyTextureToTexture: not within one subresource', V, (k, bad) => {
  const t = k.tex(8, 8, 'rgba8unorm', k.TU.COPY_SRC | k.TU.COPY_DST, { layers: 2 })
  k.encode((e) => e.copyTextureToTexture({ texture: t, origin: [0, 0, 0] }, { texture: t, origin: [4, 0, bad ? 0 : 1] }, [4, 4]))
})
rule('13.5', 'copyTextureToTexture: the formats are copy-compatible (equal but for -srgb)', V, (k, bad) => k.encode((e) => e.copyTextureToTexture({ texture: k.tex(4, 4, 'rgba8unorm', k.TU.COPY_SRC) }, { texture: k.tex(4, 4, bad ? 'bgra8unorm' : 'rgba8unorm-srgb', k.TU.COPY_DST) }, [4, 4])))
rule('13.5', 'copyTextureToTexture: the sample counts are equal', V, (k, bad) => k.encode((e) => e.copyTextureToTexture({ texture: k.tex(4, 4, 'rgba8unorm', k.TU.COPY_SRC | k.TU.RENDER_ATTACHMENT, { samples: 4 }) }, { texture: k.tex(4, 4, 'rgba8unorm', k.TU.COPY_DST | k.TU.RENDER_ATTACHMENT, { samples: bad ? 1 : 4 }) }, [4, 4])))
rule('11.2.6', 'copyTextureToTexture: a depth copy covers the whole subresource', V, (k, bad) => k.encode((e) => e.copyTextureToTexture({ texture: k.tex(4, 4, 'depth16unorm', k.TU.COPY_SRC) }, { texture: k.tex(4, 4, 'depth16unorm', k.TU.COPY_DST) }, [bad ? 2 : 4, bad ? 2 : 4])))
rule('13.5', 'copyTextureToTexture: each side names an aspect its format has', V, (k, bad) => k.encode((e) => e.copyTextureToTexture({ texture: k.tex(4, 4, 'rgba8unorm', k.TU.COPY_SRC) }, { texture: k.tex(4, 4, 'rgba8unorm', k.TU.COPY_DST), aspect: bad ? 'depth-only' : 'all' }, [4, 4])))
rule('11.2.6', 'copyTextureToTexture: the region lies in the destination', V, (k, bad) => k.encode((e) => e.copyTextureToTexture({ texture: k.tex(4, 4, 'rgba8unorm', k.TU.COPY_SRC) }, { texture: k.tex(4, 4, 'rgba8unorm', k.TU.COPY_DST), origin: [bad ? 3 : 2, 0] }, [2, 2])))
rule('19.2', 'submit: no texture the commands use is destroyed', V, (k, bad) => {
  const t = k.tex(4, 4, 'rgba8unorm', k.TU.COPY_SRC)
  const cb = k.encode((e) => e.copyTextureToBuffer({ texture: t }, { buffer: k.buf(64, k.BU.COPY_DST) }, [4, 1]))
  if (bad) t.destroy()
  k.queue.submit([cb])
})

// §19.2 writeTexture.
rule('19.2', 'writeTexture: the texture has COPY_DST (rows need no 256-byte alignment)', V, (k, bad) => k.queue.writeTexture({ texture: k.tex(4, 4, 'rgba8unorm', bad ? k.TU.TEXTURE_BINDING : k.TU.COPY_DST) }, new Uint8Array(64), { bytesPerRow: 16 }, [4, 4]))
rule('19.2', 'writeTexture: the data holds the whole copy', V, (k, bad) => k.queue.writeTexture({ texture: k.tex(4, 4, 'rgba8unorm', k.TU.COPY_DST) }, new Uint8Array(bad ? 60 : 64), { bytesPerRow: 16 }, [4, 4]))
rule('19.2', 'writeTexture: the aspect is one the format has', V, (k, bad) => k.queue.writeTexture({ texture: k.tex(4, 4, 'rgba8unorm', k.TU.COPY_DST), aspect: bad ? 'depth-only' : 'all' }, new Uint8Array(64), { bytesPerRow: 16 }, [4, 4]))
rule('26.1.2', 'writeTexture: depth32float cannot be written', V, (k, bad) => k.queue.writeTexture({ texture: k.tex(4, 4, bad ? 'depth32float' : 'depth16unorm', k.TU.COPY_DST), aspect: 'depth-only' }, new Uint8Array(64), { bytesPerRow: 16 }, [4, 4]))
rule('19.2', 'writeTexture: not into a multisampled texture', V, (k, bad) => k.queue.writeTexture({ texture: k.tex(4, 4, 'rgba8unorm', k.TU.COPY_DST | k.TU.RENDER_ATTACHMENT, { samples: bad ? 4 : 1 }) }, new Uint8Array(64), { bytesPerRow: 16 }, [4, 4]))
rule('19.2', 'writeTexture: not into a destroyed texture', V, (k, bad) => {
  const t = k.tex(4, 4, 'rgba8unorm', k.TU.COPY_DST)
  if (bad) t.destroy()
  k.queue.writeTexture({ texture: t }, new Uint8Array(64), { bytesPerRow: 16 }, [4, 4])
})

// §6.1.3 Texture creation.
rule('6.1.3', 'createTexture: the usage is not 0', V, (k, bad) => k.tex(4, 4, 'rgba8unorm', bad ? 0 : k.TU.COPY_DST))
rule('6.1.3', 'createTexture: the usage has no unknown bits', V, (k, bad) => k.tex(4, 4, 'rgba8unorm', k.TU.COPY_DST | (bad ? 0x10000 : 0)))
rule('6.1.3', 'createTexture: mipLevelCount is not 0', V, (k, bad) => k.tex(4, 4, 'rgba8unorm', k.TU.COPY_DST, { levels: bad ? 0 : 1 }))
rule('6.1.3', 'createTexture: a GPUExtent3D sequence holds 1 to 3 numbers', 'throw:TypeError', (k, bad) => k.device.createTexture({ size: bad ? [4, 4, 1, 1] : [4, 4, 1], format: 'rgba8unorm', usage: k.TU.COPY_DST }))
rule('6.1.3', 'createTexture: no dimension is 0', V, (k, bad) => k.tex(bad ? 0 : 1, 1, 'rgba8unorm', k.TU.COPY_DST))
rule('6.1.3', 'createTexture: the width is within maxTextureDimension2D', V, (k, bad) => k.tex(bad ? 8193 : 8192, 1, 'r8unorm', k.TU.COPY_DST))
rule('6.1.3', 'createTexture: the layers are within maxTextureArrayLayers', V, (k, bad) => k.tex(1, 1, 'r8unorm', k.TU.COPY_DST, { layers: bad ? 257 : 256 }))
rule('6.1.3', 'createTexture: mipLevelCount is within the levels of the size', V, (k, bad) => k.tex(4, 4, 'rgba8unorm', k.TU.COPY_DST, { levels: bad ? 4 : 3 }))
rule('6.1.3', 'createTexture: sampleCount is 1 or 4', V, (k, bad) => k.tex(4, 4, 'rgba8unorm', k.TU.RENDER_ATTACHMENT, { samples: bad ? 2 : 4 }))
rule('6.1.3', 'createTexture: a multisampled texture has one level', V, (k, bad) => k.tex(4, 4, 'rgba8unorm', k.TU.RENDER_ATTACHMENT, { samples: 4, levels: bad ? 2 : 1 }))
rule('6.1.3', 'createTexture: a multisampled texture has one layer', V, (k, bad) => k.tex(4, 4, 'rgba8unorm', k.TU.RENDER_ATTACHMENT, { samples: 4, layers: bad ? 2 : 1 }))
rule('6.1.3', 'createTexture: a multisampled texture has no STORAGE_BINDING', V, (k, bad) => k.tex(4, 4, 'rgba8unorm', k.TU.RENDER_ATTACHMENT | (bad ? k.TU.STORAGE_BINDING : k.TU.TEXTURE_BINDING), { samples: 4 }))
rule('6.1.3', 'createTexture: a multisampled texture has RENDER_ATTACHMENT', V, (k, bad) => k.tex(4, 4, 'rgba8unorm', bad ? k.TU.TEXTURE_BINDING : k.TU.TEXTURE_BINDING | k.TU.RENDER_ATTACHMENT, { samples: 4 }))
rule('26.1.1', 'createTexture: the format supports multisampling (r32uint does not)', V, (k, bad) => k.tex(4, 4, bad ? 'r32uint' : 'r32float', k.TU.RENDER_ATTACHMENT, { samples: 4 }))
rule('26.1.1', 'createTexture: STORAGE_BINDING needs a storage format', V, (k, bad) => k.tex(4, 4, bad ? 'rgba8unorm-srgb' : 'rgba8unorm', k.TU.STORAGE_BINDING))
rule('6.1.3', 'createTexture: the view formats are compatible with the format', V, (k, bad) => k.tex(4, 4, 'rgba8unorm', k.TU.TEXTURE_BINDING, { viewFormats: [bad ? 'bgra8unorm' : 'rgba8unorm-srgb'] }))

// §6.2.1 Texture view creation.
rule('6.2.1', 'createView: the format is the texture\'s or one of its view formats', V, (k, bad) => k.tex(4, 4, 'rgba8unorm', k.TU.TEXTURE_BINDING, { viewFormats: bad ? [] : ['rgba8unorm-srgb'] }).createView({ format: 'rgba8unorm-srgb' }))
rule('6.2.1', 'createView: the levels lie in the texture', V, (k, bad) => k.tex(4, 4, 'rgba8unorm', k.TU.TEXTURE_BINDING, { levels: 2 }).createView({ baseMipLevel: 1, mipLevelCount: bad ? 2 : 1 }))
rule('6.2.1', 'createView: the layers lie in the texture', V, (k, bad) => k.tex(4, 4, 'rgba8unorm', k.TU.TEXTURE_BINDING, { layers: 2 }).createView({ dimension: '2d-array', baseArrayLayer: 1, arrayLayerCount: bad ? 2 : 1 }))
rule('6.2.1', 'createView: a 2d view holds one layer', V, (k, bad) => k.tex(4, 4, 'rgba8unorm', k.TU.TEXTURE_BINDING, { layers: 2 }).createView({ dimension: '2d', arrayLayerCount: bad ? 2 : 1 }))
rule('6.2.1', 'createView: a cube view holds 6 layers of a square texture', V, (k, bad) => k.tex(4, bad ? 2 : 4, 'rgba8unorm', k.TU.TEXTURE_BINDING, { layers: 6 }).createView({ dimension: 'cube' }))
rule('6.2.1', 'createView: the aspect is one the format has', V, (k, bad) => k.tex(4, 4, 'rgba8unorm', k.TU.TEXTURE_BINDING).createView({ aspect: bad ? 'depth-only' : 'all' }))
rule('6.2.1', 'createView: the usage is part of the texture\'s', V, (k, bad) => k.tex(4, 4, 'rgba8unorm', k.TU.TEXTURE_BINDING).createView({ usage: bad ? k.TU.RENDER_ATTACHMENT : k.TU.TEXTURE_BINDING }))
rule('6.2.1', 'createView: a multisampled texture is viewed as 2d', V, (k, bad) => k.tex(4, 4, 'rgba8unorm', k.TU.RENDER_ATTACHMENT, { samples: 4 }).createView({ dimension: bad ? '2d-array' : '2d' }))
rule('6.2.1', 'createView: the texture is valid', V, (k, bad) => (bad ? k.invalid(() => k.tex(4, 4, 'rgba8unorm', k.TU.TEXTURE_BINDING, { levels: 4 })) : k.tex(4, 4, 'rgba8unorm', k.TU.TEXTURE_BINDING)).createView())
rule('6.2.1', 'createView: a view with STORAGE_BINDING usage has a storage format', V, (k, bad) => k.tex(4, 4, 'rgba8unorm', k.TU.STORAGE_BINDING | k.TU.TEXTURE_BINDING, { viewFormats: ['rgba8unorm-srgb'] }).createView({ format: 'rgba8unorm-srgb', usage: bad ? k.TU.STORAGE_BINDING : k.TU.TEXTURE_BINDING }))
rule('6.2.1', 'createView: a cube-array view holds a multiple of 6 layers', V, (k, bad) => k.tex(4, 4, 'rgba8unorm', k.TU.TEXTURE_BINDING, { layers: 12 }).createView({ dimension: 'cube-array', arrayLayerCount: bad ? 8 : 6 }))
rule('6.2.1', 'createView: a 2d texture has no 1d or 3d view', V, (k, bad) => k.tex(4, 4, 'rgba8unorm', k.TU.TEXTURE_BINDING).createView({ dimension: bad ? '1d' : '2d' }))

// §7.1.2 Sampler creation.
rule('7.1.2', 'createSampler: lodMinClamp is not negative', V, (k, bad) => k.device.createSampler({ lodMinClamp: bad ? -1 : 0 }))
rule('7.1.2', 'createSampler: lodMaxClamp is at least lodMinClamp', V, (k, bad) => k.device.createSampler({ lodMinClamp: 4, lodMaxClamp: bad ? 2 : 4 }))
rule('7.1.2', 'createSampler: maxAnisotropy is at least 1', V, (k, bad) => k.device.createSampler({ maxAnisotropy: bad ? 0 : 1 }))
rule('7.1.2', 'createSampler: maxAnisotropy above 1 needs every filter linear', V, (k, bad) => k.device.createSampler({ maxAnisotropy: 4, magFilter: 'linear', minFilter: 'linear', mipmapFilter: bad ? 'nearest' : 'linear' }))

// §8.1.1 Bind group layout creation.
rule('8.1.1', 'createBindGroupLayout: binding numbers are unique', V, (k, bad) => k.bgl([{ binding: 0, visibility: 4, buffer: {} }, { binding: bad ? 0 : 1, visibility: 4, buffer: {} }]))
rule('8.1.1', 'createBindGroupLayout: an entry names exactly one resource type', V, (k, bad) => k.bgl([bad ? { binding: 0, visibility: 4, buffer: {}, sampler: {} } : { binding: 0, visibility: 4, buffer: {} }]))
rule('8.1.1', 'createBindGroupLayout: the visibility has no unknown bits', V, (k, bad) => k.bgl([{ binding: 0, visibility: bad ? 4 | 8 : 4, buffer: {} }]))
rule('8.1.1', 'createBindGroupLayout: the binding number is below maxBindingsPerBindGroup', V, (k, bad) => k.bgl([{ binding: bad ? 1000 : 999, visibility: 4, buffer: {} }]))
rule('8.1.1', 'createBindGroupLayout: a writable storage buffer is not visible to the vertex stage', V, (k, bad) => k.bgl([{ binding: 0, visibility: bad ? 1 : 2, buffer: { type: 'storage' } }]))
rule('8.1.1', 'createBindGroupLayout: a write-only storage texture is not visible to the vertex stage', V, (k, bad) => k.bgl([{ binding: 0, visibility: bad ? 1 : 2, storageTexture: { format: 'rgba8unorm' } }]))
rule('8.1.1', 'createBindGroupLayout: dynamic uniform buffers are within maxDynamicUniformBuffersPerPipelineLayout', V, (k, bad) => k.bgl(Array.from({ length: bad ? 9 : 8 }, (_, binding) => ({ binding, visibility: 4, buffer: { hasDynamicOffset: true } }))))
rule('8.1.1', 'createBindGroupLayout: dynamic storage buffers are within maxDynamicStorageBuffersPerPipelineLayout', V, (k, bad) => k.bgl(Array.from({ length: bad ? 5 : 4 }, (_, binding) => ({ binding, visibility: 4, buffer: { type: 'storage', hasDynamicOffset: true } }))))
rule('8.1.1', 'createBindGroupLayout: uniform buffers per stage are within maxUniformBuffersPerShaderStage', V, (k, bad) => k.bgl(Array.from({ length: bad ? 13 : 12 }, (_, binding) => ({ binding, visibility: 2, buffer: {} }))))
rule('8.1.1', 'createBindGroupLayout: storage buffers per stage are within maxStorageBuffersPerShaderStage', V, (k, bad) => k.bgl(Array.from({ length: bad ? 9 : 8 }, (_, binding) => ({ binding, visibility: 4, buffer: { type: 'read-only-storage' } }))))
rule('8.1.1', 'createBindGroupLayout: sampled textures per stage are within maxSampledTexturesPerShaderStage', V, (k, bad) => k.bgl(Array.from({ length: bad ? 17 : 16 }, (_, binding) => ({ binding, visibility: 2, texture: {} }))))
rule('8.1.1', 'createBindGroupLayout: samplers per stage are within maxSamplersPerShaderStage', V, (k, bad) => k.bgl(Array.from({ length: bad ? 17 : 16 }, (_, binding) => ({ binding, visibility: 2, sampler: {} }))))
rule('8.1.1', 'createBindGroupLayout: storage textures per stage are within maxStorageTexturesPerShaderStage', V, (k, bad) => k.bgl(Array.from({ length: bad ? 5 : 4 }, (_, binding) => ({ binding, visibility: 4, storageTexture: { format: 'rgba8unorm' as const } }))))
rule('8.1.1', 'createBindGroupLayout: a multisampled texture binding is not of sample type float', V, (k, bad) => k.bgl([{ binding: 0, visibility: 2, texture: { multisampled: true, sampleType: bad ? 'float' : 'unfilterable-float' } }]))
rule('8.1.1', 'createBindGroupLayout: a multisampled texture binding is 2d', V, (k, bad) => k.bgl([{ binding: 0, visibility: 2, texture: { multisampled: true, sampleType: 'unfilterable-float', viewDimension: bad ? '2d-array' : '2d' } }]))
rule('8.1.1', 'createBindGroupLayout: a storage texture binding is no cube', V, (k, bad) => k.bgl([{ binding: 0, visibility: 4, storageTexture: { format: 'rgba8unorm', viewDimension: bad ? 'cube' : '2d-array' } }]))
rule('26.1.1', 'createBindGroupLayout: a storage texture format supports storage', V, (k, bad) => k.bgl([{ binding: 0, visibility: 4, storageTexture: { format: bad ? 'rgba8unorm-srgb' : 'rgba8unorm' } }]))
rule('26.1.1', 'createBindGroupLayout: read-write storage needs a read-write format', V, (k, bad) => k.bgl([{ binding: 0, visibility: 4, storageTexture: { access: 'read-write', format: bad ? 'rgba8unorm' : 'r32float' } }]))

// §8.3.1 Pipeline layout creation.
rule('8.3.1', 'createPipelineLayout: the groups are within maxBindGroups', V, (k, bad) => k.layout(Array.from({ length: bad ? 5 : 4 }, () => k.bgl([]))))
rule('8.3.1', 'createPipelineLayout: each bind group layout is valid', V, (k, bad) => k.layout([bad ? k.invalid(() => k.bgl([{ binding: 1000, visibility: 4, buffer: {} }])) : k.bgl([{ binding: 999, visibility: 4, buffer: {} }])]))
rule('8.3.1', 'createPipelineLayout: per-stage counts hold across all its groups', V, (k, bad) => k.layout([
  k.bgl(Array.from({ length: 7 }, (_, binding) => ({ binding, visibility: 2, buffer: {} }))),
  k.bgl(Array.from({ length: bad ? 6 : 5 }, (_, binding) => ({ binding, visibility: 2, buffer: {} }))),
]))
rule('8.3.1', 'createPipelineLayout: dynamic counts hold across all its groups', V, (k, bad) => k.layout([
  k.bgl(Array.from({ length: 2 }, (_, binding) => ({ binding, visibility: 4, buffer: { type: 'storage', hasDynamicOffset: true } }))),
  k.bgl(Array.from({ length: bad ? 3 : 2 }, (_, binding) => ({ binding, visibility: 4, buffer: { type: 'storage', hasDynamicOffset: true } }))),
]))

// §8.2.1 Bind group creation.
rule('8.2.1', 'createBindGroup: one entry per layout entry', V, (k, bad) => k.group(k.bgl([{ binding: 0, visibility: 4, buffer: {} }, { binding: 1, visibility: 4, buffer: {} }]), bad ? [{ buffer: k.buf(64, k.BU.UNIFORM) }] : [{ buffer: k.buf(64, k.BU.UNIFORM) }, { buffer: k.buf(64, k.BU.UNIFORM) }]))
rule('8.2.1', 'createBindGroup: each entry\'s binding is in the layout', V, (k, bad) => k.device.createBindGroup({ layout: k.bgl([{ binding: 0, visibility: 4, buffer: {} }]), entries: [{ binding: bad ? 1 : 0, resource: { buffer: k.buf(64, k.BU.UNIFORM) } }] }))
rule('8.2.1', 'createBindGroup: the resource is of the entry\'s type', V, (k, bad) => k.group(k.bgl([{ binding: 0, visibility: 4, buffer: {} }]), [bad ? k.device.createSampler() : { buffer: k.buf(64, k.BU.UNIFORM) }]))
rule('8.2.1', 'createBindGroup: a uniform binding\'s buffer has UNIFORM', V, (k, bad) => k.group(k.bgl([{ binding: 0, visibility: 4, buffer: {} }]), [{ buffer: k.buf(64, bad ? k.BU.STORAGE : k.BU.UNIFORM) }]))
rule('8.2.1', 'createBindGroup: a storage binding\'s buffer has STORAGE', V, (k, bad) => k.group(k.bgl([{ binding: 0, visibility: 4, buffer: { type: 'storage' } }]), [{ buffer: k.buf(64, bad ? k.BU.UNIFORM : k.BU.STORAGE) }]))
rule('8.2.1', 'createBindGroup: a uniform offset is a multiple of minUniformBufferOffsetAlignment', V, (k, bad) => k.group(k.bgl([{ binding: 0, visibility: 4, buffer: {} }]), [{ buffer: k.buf(512, k.BU.UNIFORM), offset: bad ? 128 : 256, size: 64 }]))
rule('8.2.1', 'createBindGroup: a storage offset is a multiple of minStorageBufferOffsetAlignment', V, (k, bad) => k.group(k.bgl([{ binding: 0, visibility: 4, buffer: { type: 'read-only-storage' } }]), [{ buffer: k.buf(512, k.BU.STORAGE), offset: bad ? 128 : 256, size: 64 }]))
rule('8.2.1', 'createBindGroup: the bound range lies in the buffer', V, (k, bad) => k.group(k.bgl([{ binding: 0, visibility: 4, buffer: {} }]), [{ buffer: k.buf(256, k.BU.UNIFORM), offset: 0, size: bad ? 260 : 256 }]))
rule('8.2.1', 'createBindGroup: a storage binding\'s size is a multiple of 4', V, (k, bad) => k.group(k.bgl([{ binding: 0, visibility: 4, buffer: { type: 'read-only-storage' } }]), [{ buffer: k.buf(64, k.BU.STORAGE), size: bad ? 6 : 8 }]))
rule('8.2.1', 'createBindGroup: the bound size is at least the layout\'s minBindingSize', V, (k, bad) => k.group(k.bgl([{ binding: 0, visibility: 4, buffer: { minBindingSize: 16 } }]), [{ buffer: k.buf(64, k.BU.UNIFORM), size: bad ? 8 : 16 }]))
rule('8.2.1', 'createBindGroup: a uniform size is within maxUniformBufferBindingSize', V, (k, bad) => k.group(k.bgl([{ binding: 0, visibility: 4, buffer: {} }]), [{ buffer: k.buf(65540, k.BU.UNIFORM), size: bad ? 65540 : 65536 }]))
rule('8.2.1', 'createBindGroup: a storage size is within maxStorageBufferBindingSize', V, (k, bad) => k.group(k.bgl([{ binding: 0, visibility: 4, buffer: { type: 'read-only-storage' } }]), [{ buffer: k.buf(134217732, k.BU.STORAGE), size: bad ? 134217732 : 134217728 }]))
rule('8.2.1', 'createBindGroup: a texture\'s sample type fits the view format', V, (k, bad) => k.group(k.bgl([{ binding: 0, visibility: 2, texture: {} }]), [k.tex(4, 4, bad ? 'r32uint' : 'rgba8unorm', k.TU.TEXTURE_BINDING).createView()]))
rule('26.1.1', 'createBindGroup: r32float is not filterable without float32-filterable', V, (k, bad) => k.group(k.bgl([{ binding: 0, visibility: 2, texture: { sampleType: bad ? 'float' : 'unfilterable-float' } }]), [k.tex(4, 4, 'r32float', k.TU.TEXTURE_BINDING).createView()]))
rule('26.1.2', 'createBindGroup: a depth texture does not bind as float', V, (k, bad) => k.group(k.bgl([{ binding: 0, visibility: 2, texture: { sampleType: bad ? 'float' : 'depth' } }]), [k.tex(4, 4, 'depth16unorm', k.TU.TEXTURE_BINDING).createView()]))
rule('8.2.1', 'createBindGroup: a texture binding\'s texture has TEXTURE_BINDING', V, (k, bad) => k.group(k.bgl([{ binding: 0, visibility: 2, texture: {} }]), [k.tex(4, 4, 'rgba8unorm', bad ? k.TU.COPY_DST : k.TU.TEXTURE_BINDING).createView()]))
rule('8.2.1', 'createBindGroup: the view dimension is the entry\'s', V, (k, bad) => k.group(k.bgl([{ binding: 0, visibility: 2, texture: {} }]), [k.tex(4, 4, 'rgba8unorm', k.TU.TEXTURE_BINDING, { layers: 2 }).createView({ dimension: bad ? '2d-array' : '2d' })]))
rule('8.2.1', 'createBindGroup: multisampled as the entry says', V, (k, bad) => k.group(k.bgl([{ binding: 0, visibility: 2, texture: { sampleType: 'unfilterable-float' } }]), [k.tex(4, 4, 'rgba8unorm', k.TU.TEXTURE_BINDING | k.TU.RENDER_ATTACHMENT, { samples: bad ? 4 : 1 }).createView()]))
rule('8.2.1', 'createBindGroup: a storage texture\'s format is the entry\'s', V, (k, bad) => k.group(k.bgl([{ binding: 0, visibility: 4, storageTexture: { format: 'rgba8unorm' } }]), [k.tex(4, 4, bad ? 'r32float' : 'rgba8unorm', k.TU.STORAGE_BINDING).createView()]))
rule('8.2.1', 'createBindGroup: a storage texture has STORAGE_BINDING', V, (k, bad) => k.group(k.bgl([{ binding: 0, visibility: 4, storageTexture: { format: 'rgba8unorm' } }]), [k.tex(4, 4, 'rgba8unorm', bad ? k.TU.TEXTURE_BINDING : k.TU.STORAGE_BINDING).createView()]))
rule('8.2.1', 'createBindGroup: a storage texture view has one level', V, (k, bad) => k.group(k.bgl([{ binding: 0, visibility: 4, storageTexture: { format: 'rgba8unorm' } }]), [k.tex(4, 4, 'rgba8unorm', k.TU.STORAGE_BINDING, { levels: 2 }).createView({ mipLevelCount: bad ? 2 : 1 })]))
rule('8.2.1', 'createBindGroup: a filtering binding takes no comparison sampler', V, (k, bad) => k.group(k.bgl([{ binding: 0, visibility: 2, sampler: {} }]), [k.device.createSampler(bad ? { compare: 'less' } : {})]))
rule('8.2.1', 'createBindGroup: a comparison binding takes a comparison sampler', V, (k, bad) => k.group(k.bgl([{ binding: 0, visibility: 2, sampler: { type: 'comparison' } }]), [k.device.createSampler(bad ? {} : { compare: 'less' })]))
rule('8.2.1', 'createBindGroup: a non-filtering binding takes a sampler that does not filter', V, (k, bad) => k.group(k.bgl([{ binding: 0, visibility: 2, sampler: { type: 'non-filtering' } }]), [k.device.createSampler({ magFilter: bad ? 'linear' : 'nearest' })]))
rule('8.2.1', 'createBindGroup: a sampler binding takes a valid sampler', V, (k, bad) => k.group(k.bgl([{ binding: 0, visibility: 2, sampler: {} }]), [bad ? k.invalid(() => k.device.createSampler({ lodMinClamp: -1 })) : k.device.createSampler({ lodMinClamp: 0 })]))
rule('8.2.1', 'createBindGroup: a texture binding takes a valid view', V, (k, bad) => k.group(k.bgl([{ binding: 0, visibility: 2, texture: {} }]), [bad ? k.invalid(() => k.tex(4, 4, 'rgba8unorm', k.TU.TEXTURE_BINDING, { levels: 4 }).createView()) : k.tex(4, 4, 'rgba8unorm', k.TU.TEXTURE_BINDING).createView()]))

// §9.1.1 Shader module creation.
rule('9.1.1', 'createShaderModule: the module compiles', V, (k, bad) => k.module(bad ? 'fn main( {' : '@compute @workgroup_size(1) fn main() {}'))

// §10.1.2 GPUProgrammableStage and §10.2.1 compute pipeline creation.
rule('10.1.2', 'compute pipeline: a binding the shader uses is in the layout', V, (k, bad) => k.compute(k.STORAGE_CS, [k.bgl(bad ? [] : [{ binding: 0, visibility: 4, buffer: { type: 'storage' } }])]))
rule('10.1.2', 'compute pipeline: storage access matches the entry type', V, (k, bad) => k.compute(k.STORAGE_CS, [k.bgl([{ binding: 0, visibility: 4, buffer: { type: bad ? 'read-only-storage' : 'storage' } }])]))
rule('10.1.2', 'compute pipeline: the address space matches the entry type', V, (k, bad) => k.compute(k.STORAGE_CS, [k.bgl([{ binding: 0, visibility: 4, buffer: { type: bad ? 'uniform' : 'storage' } }])]))
rule('10.1.2', 'compute pipeline: the entry is visible to the stage', V, (k, bad) => k.compute(k.STORAGE_CS, [k.bgl([{ binding: 0, visibility: bad ? 2 : 4, buffer: { type: 'storage' } }])]))
rule('10.1.2', 'compute pipeline: minBindingSize covers the variable', V, (k, bad) => k.compute('@group(0) @binding(0) var<uniform> u: vec4u;\n@group(0) @binding(1) var<storage, read_write> o: array<u32>;\n@compute @workgroup_size(1) fn main() { o[0] = u.x; }\n',
  [k.bgl([{ binding: 0, visibility: 4, buffer: { minBindingSize: bad ? 8 : 16 } }, { binding: 1, visibility: 4, buffer: { type: 'storage' } }])]))
rule('10.1.2', 'compute pipeline: the entry point exists', V, (k, bad) => k.compute('@compute @workgroup_size(1) fn main() {}', [], bad ? 'nope' : 'main'))
rule('10.2.1', 'compute pipeline: the workgroup size is within maxComputeWorkgroupSizeX', V, (k, bad) => k.compute(`@compute @workgroup_size(${bad ? 512 : 256}) fn main() {}`))
rule('10.2.1', 'compute pipeline: the workgroup size is within maxComputeWorkgroupSizeZ', V, (k, bad) => k.compute(`@compute @workgroup_size(1, 1, ${bad ? 128 : 64}) fn main() {}`))
rule('10.2.1', 'compute pipeline: invocations are within maxComputeInvocationsPerWorkgroup', V, (k, bad) => k.compute(`@compute @workgroup_size(16, ${bad ? 32 : 16}) fn main() {}`))
rule('10.2.1', 'createComputePipelineAsync: a refused pipeline rejects with a GPUPipelineError and raises no error', 'reject:GPUPipelineError', (k, bad) => k.device.createComputePipelineAsync(k.computeDesc(k.STORAGE_CS, [k.bgl([{ binding: 0, visibility: 4, buffer: { type: bad ? 'uniform' : 'storage' } }])])))
rule('10.1.2', 'compute pipeline: a sampled texture\'s type fits the entry\'s sample type', V, (k, bad) => k.compute('@group(0) @binding(0) var t: texture_2d<f32>;\n@group(0) @binding(1) var<storage, read_write> o: array<f32>;\n@compute @workgroup_size(1) fn main() { o[0] = textureLoad(t, vec2i(0), 0).x; }\n',
  [k.bgl([{ binding: 0, visibility: 4, texture: { sampleType: bad ? 'uint' : 'unfilterable-float' } }, { binding: 1, visibility: 4, buffer: { type: 'storage' } }])]))
rule('10.1.2', 'compute pipeline: a texture\'s dimension is the entry\'s', V, (k, bad) => k.compute('@group(0) @binding(0) var t: texture_2d<f32>;\n@group(0) @binding(1) var<storage, read_write> o: array<f32>;\n@compute @workgroup_size(1) fn main() { o[0] = textureLoad(t, vec2i(0), 0).x; }\n',
  [k.bgl([{ binding: 0, visibility: 4, texture: { viewDimension: bad ? '2d-array' : '2d' } }, { binding: 1, visibility: 4, buffer: { type: 'storage' } }])]))
rule('10.1.2', 'compute pipeline: a filtering sampler samples only a filterable texture', V, (k, bad) => k.compute('@group(0) @binding(0) var t: texture_2d<f32>;\n@group(0) @binding(1) var s: sampler;\n@group(0) @binding(2) var<storage, read_write> o: array<f32>;\n@compute @workgroup_size(1) fn main() { o[0] = textureSampleLevel(t, s, vec2f(0.5), 0.0).x; }\n',
  [k.bgl([{ binding: 0, visibility: 4, texture: { sampleType: bad ? 'unfilterable-float' : 'float' } }, { binding: 1, visibility: 4, sampler: { type: 'filtering' } }, { binding: 2, visibility: 4, buffer: { type: 'storage' } }])]))
rule('10.1.2', 'compute pipeline: a comparison sampler binds to a comparison entry', V, (k, bad) => k.compute('@group(0) @binding(0) var d: texture_depth_2d;\n@group(0) @binding(1) var s: sampler_comparison;\n@group(0) @binding(2) var<storage, read_write> o: array<f32>;\n@compute @workgroup_size(1) fn main() { o[0] = textureSampleCompareLevel(d, s, vec2f(0.5), 0.5); }\n',
  [k.bgl([{ binding: 0, visibility: 4, texture: { sampleType: 'depth' } }, { binding: 1, visibility: 4, sampler: { type: bad ? 'filtering' : 'comparison' } }, { binding: 2, visibility: 4, buffer: { type: 'storage' } }])]))
rule('10.1.2', 'compute pipeline: a storage texture\'s format is the entry\'s', V, (k, bad) => k.compute('@group(0) @binding(0) var st: texture_storage_2d<rgba8unorm, write>;\n@compute @workgroup_size(1) fn main() { textureStore(st, vec2i(0), vec4f(1.0)); }\n',
  [k.bgl([{ binding: 0, visibility: 4, storageTexture: { format: bad ? 'r32float' : 'rgba8unorm' } }])]))
rule('10.1.2', 'compute pipeline: a storage texture\'s access is the entry\'s', V, (k, bad) => k.compute('@group(0) @binding(0) var st: texture_storage_2d<r32float, read_write>;\n@compute @workgroup_size(1) fn main() { textureStore(st, vec2i(0), textureLoad(st, vec2i(1))); }\n',
  [k.bgl([{ binding: 0, visibility: 4, storageTexture: { format: 'r32float', access: bad ? 'write-only' : 'read-write' } }])]))
rule('10.1.2', 'compute pipeline: a sampler that compares nothing binds to no comparison entry', V, (k, bad) => k.compute('@group(0) @binding(0) var t: texture_2d<f32>;\n@group(0) @binding(1) var s: sampler;\n@group(0) @binding(2) var<storage, read_write> o: array<f32>;\n@compute @workgroup_size(1) fn main() { o[0] = textureSampleLevel(t, s, vec2f(0.5), 0.0).x; }\n',
  [k.bgl([{ binding: 0, visibility: 4, texture: { sampleType: 'float' } }, { binding: 1, visibility: 4, sampler: { type: bad ? 'comparison' : 'filtering' } }, { binding: 2, visibility: 4, buffer: { type: 'storage' } }])]))
rule('10.1.2', 'compute pipeline: a multisampled texture binds to a multisampled entry', V, (k, bad) => k.compute('@group(0) @binding(0) var t: texture_multisampled_2d<f32>;\n@group(0) @binding(1) var<storage, read_write> o: array<f32>;\n@compute @workgroup_size(1) fn main() { o[0] = textureLoad(t, vec2i(0), 0).x; }\n',
  [k.bgl([{ binding: 0, visibility: 4, texture: { sampleType: 'unfilterable-float', multisampled: !bad } }, { binding: 1, visibility: 4, buffer: { type: 'storage' } }])]))
rule('10.1.2', 'compute pipeline: a storage texture\'s dimension is the entry\'s', V, (k, bad) => k.compute('@group(0) @binding(0) var st: texture_storage_2d<rgba8unorm, write>;\n@compute @workgroup_size(1) fn main() { textureStore(st, vec2i(0), vec4f(1.0)); }\n',
  [k.bgl([{ binding: 0, visibility: 4, storageTexture: { format: 'rgba8unorm', viewDimension: bad ? '2d-array' : '2d' } }])]))
rule('10.2.1', 'compute pipeline: the pipeline layout is valid', V, (k, bad) => k.device.createComputePipeline({
  layout: bad ? k.invalid(() => k.layout(Array.from({ length: 5 }, () => k.bgl([])))) : k.layout(Array.from({ length: 4 }, () => k.bgl([]))),
  compute: { module: k.module('@compute @workgroup_size(1) fn main() {}'), entryPoint: 'main' },
}))

// §10.3 Render pipeline creation: §10.3.7 vertex state, §10.3.2 primitive, §10.3.6 depth, §10.3.3 multisample,
// §10.3.4 and §10.3.5 fragment and colour targets, §10.3.1 the inter-stage interface.
rule('10.3.7', 'render pipeline: each vertex input is fed by an attribute', V, (k, bad) => k.render({ code: k.VS_IN, buffers: bad ? [] : [{ arrayStride: 8, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x2' }] }] }))
rule('10.3.7', 'render pipeline: an attribute\'s type fits its vertex input', V, (k, bad) => k.render({ code: k.VS_IN, buffers: [{ arrayStride: 8, attributes: [{ shaderLocation: 0, offset: 0, format: bad ? 'uint32x2' : 'float32x2' }] }] }))
rule('10.3.7', 'render pipeline: arrayStride is a multiple of 4', V, (k, bad) => k.render({ code: k.VS_IN, buffers: [{ arrayStride: bad ? 10 : 12, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x2' }] }] }))
rule('10.3.7', 'render pipeline: arrayStride is within maxVertexBufferArrayStride', V, (k, bad) => k.render({ code: k.VS_IN, buffers: [{ arrayStride: bad ? 2052 : 2048, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x2' }] }] }))
rule('10.3.7', 'render pipeline: an attribute lies in its stride', V, (k, bad) => k.render({ code: k.VS_IN, buffers: [{ arrayStride: 8, attributes: [{ shaderLocation: 0, offset: bad ? 4 : 0, format: 'float32x2' }] }] }))
rule('10.3.7', 'render pipeline: an attribute\'s offset is aligned', V, (k, bad) => k.render({ code: k.VS_IN, buffers: [{ arrayStride: 16, attributes: [{ shaderLocation: 0, offset: bad ? 2 : 4, format: 'float32x2' }] }] }))
rule('10.3.7', 'render pipeline: no shader location is fed twice', V, (k, bad) => k.render({ code: k.VS_IN, buffers: [{ arrayStride: 16, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x2' }, { shaderLocation: bad ? 0 : 1, offset: 8, format: 'float32x2' }] }] }))
rule('10.3.7', 'render pipeline: shader locations are below maxVertexAttributes', V, (k, bad) => k.render({ code: k.VS_IN, buffers: [{ arrayStride: 16, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x2' }, { shaderLocation: bad ? 16 : 15, offset: 8, format: 'float32x2' }] }] }))
rule('10.3.7', 'render pipeline: vertex buffers are within maxVertexBuffers', V, (k, bad) => k.render({ buffers: Array.from({ length: bad ? 9 : 8 }, () => ({ arrayStride: 0, attributes: [] })) }))
rule('10.3.2', 'render pipeline: stripIndexFormat only on a strip topology', V, (k, bad) => k.render({ topology: bad ? 'triangle-list' : 'triangle-strip', strip: 'uint16' }))
rule('10.3.2', 'render pipeline: unclippedDepth needs depth-clip-control', V, (k, bad) => k.render({ unclipped: bad }))
rule('10.3.6', 'render pipeline: the depth-stencil format is a depth format', V, (k, bad) => k.render({ targets: [], depth: { format: bad ? 'rgba8unorm' : 'depth16unorm', depthWriteEnabled: false, depthCompare: 'always' } }))
rule('10.3.6', 'render pipeline: depthWriteEnabled is given for a depth format', V, (k, bad) => k.render({ targets: [], depth: bad ? { format: 'depth16unorm', depthCompare: 'always' } : { format: 'depth16unorm', depthWriteEnabled: false, depthCompare: 'always' } }))
rule('10.3.6', 'render pipeline: depthCompare is given when depth is written', V, (k, bad) => k.render({ targets: [], depth: bad ? { format: 'depth16unorm', depthWriteEnabled: true } : { format: 'depth16unorm', depthWriteEnabled: true, depthCompare: 'less' } }))
rule('10.3.3', 'render pipeline: the sample count is 1 or 4', V, (k, bad) => k.render({ samples: bad ? 2 : 4 }))
rule('10.3.5', 'render pipeline: a colour target has a colour-renderable format', V, (k, bad) => k.render({ targets: [{ format: bad ? 'depth16unorm' : 'rgba8unorm' }] }))
rule('10.3.5', 'render pipeline: a blended target has a blendable format', V, (k, bad) => k.render({ targets: [{ format: bad ? 'r32float' : 'r16float', blend: { color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha' }, alpha: {} } }] }))
rule('10.3.4', 'render pipeline: a colour blend that reads the source alpha needs a vec4 output', V, (k, bad) => k.render({
  code: '@vertex fn vs() -> @builtin(position) vec4f { return vec4f(0.0); }\n@fragment fn fs() -> @location(0) vec3f { return vec3f(1.0); }\n',
  targets: [{ format: 'rg8unorm', blend: { color: { srcFactor: bad ? 'src-alpha' : 'one', dstFactor: 'zero' }, alpha: {} } }],
}))
rule('10.3.3', 'render pipeline: alpha to coverage needs several samples', V, (k, bad) => k.render({ a2c: true, samples: bad ? 1 : 4 }))
rule('10.3.1', 'render pipeline: alpha to coverage needs a first target with alpha', V, (k, bad) => k.render({ a2c: true, samples: 4, targets: [{ format: bad ? 'rg8unorm' : 'rgba8unorm' }] }))
rule('10.3.1', 'render pipeline: a fragment stage that writes frag_depth needs a depth format', V, (k, bad) => k.render({
  code: '@vertex fn vs() -> @builtin(position) vec4f { return vec4f(0.0); }\n@fragment fn fs() -> @builtin(frag_depth) f32 { return 0.5; }\n',
  targets: [],
  depth: bad ? undefined : { format: 'depth16unorm', depthWriteEnabled: true, depthCompare: 'always' },
}))
rule('10.3.6', 'render pipeline: no stencil state on a format without stencil', V, (k, bad) => k.render({ targets: [], depth: { format: 'depth16unorm', depthWriteEnabled: false, depthCompare: 'always', stencilFront: bad ? { passOp: 'replace' } : {} } }))
rule('10.3.1', 'render pipeline: at least one colour target or a depth format', V, (k, bad) => k.render(bad ? { targets: [] } : { targets: [], depth: { format: 'depth16unorm', depthWriteEnabled: false, depthCompare: 'always' } }))
rule('10.3.5.1', 'render pipeline: a min or max blend takes the factor one', V, (k, bad) => k.render({ targets: [{ format: 'rgba8unorm', blend: { color: { operation: 'max', srcFactor: bad ? 'src-alpha' : 'one', dstFactor: 'one' }, alpha: {} } }] }))
rule('10.3.4', 'render pipeline: a target that is written has a shader output', V, (k, bad) => k.render({ targets: [{ format: 'rgba8unorm' }, { format: 'rgba8unorm', writeMask: bad ? 15 : 0 }] }))
rule('10.3.4', 'render pipeline: a shader output\'s type fits its target', V, (k, bad) => k.render({ targets: [{ format: bad ? 'r32uint' : 'r32float' }] }))
rule('10.3.4', 'render pipeline: colour bytes per sample are within maxColorAttachmentBytesPerSample', V, (k, bad) => k.render({
  code: '@vertex fn vs() -> @builtin(position) vec4f { return vec4f(0.0); }\nstruct O { @location(0) a: vec4f, @location(1) b: vec4f, @location(2) c: vec4f }\n@fragment fn fs() -> O { var o: O; return o; }\n',
  targets: bad ? [{ format: 'rgba32float' }, { format: 'rgba32float' }, { format: 'rgba32float' }] : [{ format: 'rgba32float' }, { format: 'rgba32float' }],
}))
rule('10.3.4', 'render pipeline: colour targets are within maxColorAttachments', V, (k, bad) => k.render({ targets: Array.from({ length: bad ? 9 : 8 }, (_, i) => ({ format: 'r8unorm' as const, writeMask: i === 0 ? 15 : 0 })) }))
rule('10.3.1', 'render pipeline: each fragment input is a vertex output', V, (k, bad) => k.render({
  code: `struct V { @builtin(position) p: vec4f, @location(0) c: vec4f }\n@vertex fn vs() -> V { var v: V; return v; }\n@fragment fn fs(@location(${bad ? 1 : 0}) c: vec4f) -> @location(0) vec4f { return c; }\n`,
}))
rule('10.3.1', 'render pipeline: the inter-stage types match', V, (k, bad) => k.render({
  code: `struct V { @builtin(position) p: vec4f, @location(0) c: vec4f }\n@vertex fn vs() -> V { var v: V; return v; }\n@fragment fn fs(@location(0) c: ${bad ? 'vec3f' : 'vec4f'}) -> @location(0) vec4f { return vec4f(c.x); }\n`,
}))
rule('10.3.1', 'render pipeline: the inter-stage interpolation matches', V, (k, bad) => k.render({
  code: `struct V { @builtin(position) p: vec4f, @location(0) c: vec4f }\n@vertex fn vs() -> V { var v: V; return v; }\n@fragment fn fs(@location(0) @interpolate(${bad ? 'linear' : 'perspective'}) c: vec4f) -> @location(0) vec4f { return c; }\n`,
}))
rule('10.3.1', 'render pipeline: vertex outputs are within maxInterStageShaderVariables', V, (k, bad) => k.render({
  code: `struct V { @builtin(position) p: vec4f, ${Array.from({ length: bad ? 17 : 16 }, (_, i) => `@location(${i}) c${i}: vec4f`).join(', ')} }\n@vertex fn vs() -> V { var v: V; return v; }\n@fragment fn fs() -> @location(0) vec4f { return vec4f(1.0); }\n`,
}))
rule('10.3.1', 'render pipeline: fragment inputs and the builtins counted with them are within maxInterStageShaderVariables', V, (k, bad) => k.render({
  code: `struct V { @builtin(position) p: vec4f, ${Array.from({ length: 16 }, (_, i) => `@location(${i}) c${i}: vec4f`).join(', ')} }\n@vertex fn vs() -> V { var v: V; return v; }\n` +
    `struct F { ${bad ? '@builtin(front_facing) ff: bool, ' : ''}${Array.from({ length: bad ? 16 : 15 }, (_, i) => `@location(${i}) c${i}: vec4f`).join(', ')} }\n@fragment fn fs(f: F) -> @location(0) vec4f { return f.c0; }\n`,
}))
rule('10.3.2', 'createRenderPipelineAsync: a refused pipeline rejects with a GPUPipelineError and raises no error', 'reject:GPUPipelineError', (k, bad) => k.device.createRenderPipelineAsync(k.renderDesc({ samples: bad ? 2 : 1 })))
rule('10.3.1', 'render pipeline: the pipeline layout is valid', V, (k, bad) => k.device.createRenderPipeline({
  ...k.renderDesc(),
  layout: bad ? k.invalid(() => k.layout(Array.from({ length: 5 }, () => k.bgl([])))) : k.layout(Array.from({ length: 4 }, () => k.bgl([]))),
}))
rule('10.3.5', 'render pipeline: writeMask holds only the four channel bits', V, (k, bad) => k.render({ targets: [{ format: 'rgba8unorm', writeMask: bad ? 31 : 15 }] }))
rule('10.3.4', 'render pipeline: a shader output has as many components as its target\'s format', V, (k, bad) => k.render({
  code: '@vertex fn vs() -> @builtin(position) vec4f { return vec4f(0.0); }\n@fragment fn fs() -> @location(0) vec2f { return vec2f(1.0); }\n',
  targets: [{ format: bad ? 'rgba8unorm' : 'rg8unorm' }],
}))
rule('10.3.4', 'render pipeline: fragment output locations are below maxColorAttachments, with or without a target', V, (k, bad) => k.render({
  code: `@vertex fn vs() -> @builtin(position) vec4f { return vec4f(0.0); }\nstruct O { @location(0) a: vec4f, @location(${bad ? 8 : 7}) b: vec4f }\n@fragment fn fs() -> O { var o: O; return o; }\n`,
}))
rule('10.3.1', 'render pipeline: frag_depth needs a depth format even beside a colour target', V, (k, bad) => k.render({
  code: '@vertex fn vs() -> @builtin(position) vec4f { return vec4f(0.0); }\nstruct O { @location(0) c: vec4f, @builtin(frag_depth) d: f32 }\n@fragment fn fs() -> O { var o: O; return o; }\n',
  depth: bad ? undefined : { format: 'depth16unorm', depthWriteEnabled: true, depthCompare: 'always' },
}))
rule('10.3.3', 'render pipeline: a fragment stage that writes sample_mask has no alpha to coverage', V, (k, bad) => k.render({
  code: '@vertex fn vs() -> @builtin(position) vec4f { return vec4f(0.0); }\nstruct O { @location(0) c: vec4f, @builtin(sample_mask) m: u32 }\n@fragment fn fs() -> O { var o: O; return o; }\n',
  samples: 4,
  a2c: bad,
}))
rule('10.3.1', 'render pipeline: vertex output locations are below maxInterStageShaderVariables, however few', V, (k, bad) => k.render({
  code: `struct V { @builtin(position) p: vec4f, @location(${bad ? 16 : 15}) c: vec4f }\n@vertex fn vs() -> V { var v: V; return v; }\n@fragment fn fs() -> @location(0) vec4f { return vec4f(1.0); }\n`,
}))

// §13 Command encoding: the encoder state (§13.1), finish (§13.7) and debug markers (§15).
rule('13.1', 'encoder: a command while a pass is open invalidates the encoder', V, (k, bad) => {
  const e = k.device.createCommandEncoder()
  const p = e.beginComputePass()
  if (bad) e.clearBuffer(k.buf(16, k.BU.COPY_DST))
  p.end()
  e.finish()
})
rule('13.1', 'encoder: no command after finish', V, (k, bad) => {
  const e = k.device.createCommandEncoder()
  e.finish()
  if (bad) e.clearBuffer(k.buf(16, k.BU.COPY_DST))
})
rule('13.7', 'encoder: finish once', V, (k, bad) => {
  const e = k.device.createCommandEncoder()
  e.finish()
  if (bad) e.finish()
})
rule('13.7', 'encoder: no pass is open at finish', V, (k, bad) => {
  const e = k.device.createCommandEncoder()
  const p = e.beginComputePass()
  if (!bad) p.end()
  e.finish()
})
rule('13.7', 'encoder: debug groups are balanced at finish', V, (k, bad) => {
  const e = k.device.createCommandEncoder()
  e.pushDebugGroup('a')
  if (!bad) e.popDebugGroup()
  e.finish()
})
rule('15', 'encoder: popDebugGroup has a group to pop', V, (k, bad) => {
  const e = k.device.createCommandEncoder()
  if (bad) e.popDebugGroup()
  e.finish()
})
rule('16.1.3', 'pass: debug groups are balanced at end', V, (k, bad) => k.inCompute((p) => {
  p.pushDebugGroup('a')
  if (!bad) p.popDebugGroup()
}))
rule('16.1.3', 'pass: end once', V, (k, bad) => {
  const e = k.device.createCommandEncoder()
  const p = e.beginComputePass()
  p.end()
  if (bad) p.end()
  e.finish()
})
rule('13.1', 'pass: no command after end', V, (k, bad) => {
  const e = k.device.createCommandEncoder()
  const p = e.beginComputePass()
  p.end()
  if (bad) p.insertDebugMarker('late')
  e.finish()
})

// §14.1 Bind groups.
rule('14.1', 'setBindGroup: the index is below maxBindGroups', V, (k, bad) => k.inCompute((p) => p.setBindGroup(bad ? 4 : 3, k.group(k.bgl([]), []))))
rule('14.1', 'setBindGroup: one dynamic offset per dynamic binding', V, (k, bad) => {
  const l = k.bgl([{ binding: 0, visibility: 4, buffer: { hasDynamicOffset: true } }])
  const g = k.group(l, [{ buffer: k.buf(1024, k.BU.UNIFORM), size: 256 }])
  k.inCompute((p) => p.setBindGroup(0, g, bad ? [] : [0]))
})
rule('14.1', 'setBindGroup: a dynamic offset is a multiple of the offset alignment', V, (k, bad) => {
  const l = k.bgl([{ binding: 0, visibility: 4, buffer: { hasDynamicOffset: true } }])
  const g = k.group(l, [{ buffer: k.buf(1024, k.BU.UNIFORM), size: 256 }])
  k.inCompute((p) => p.setBindGroup(0, g, [bad ? 128 : 256]))
})
rule('14.1', 'setBindGroup: a dynamic offset keeps the binding in its buffer', V, (k, bad) => {
  const l = k.bgl([{ binding: 0, visibility: 4, buffer: { type: 'read-only-storage', hasDynamicOffset: true } }])
  const g = k.group(l, [{ buffer: k.buf(512, k.BU.STORAGE), size: 256 }])
  k.inCompute((p) => p.setBindGroup(0, g, [bad ? 512 : 256]))
})
rule('14.1', 'setBindGroup: as many dynamic offsets as dynamic bindings, however aligned', V, (k, bad) => {
  const l = k.bgl([{ binding: 0, visibility: 4, buffer: { hasDynamicOffset: true } }])
  const g = k.group(l, [{ buffer: k.buf(1024, k.BU.UNIFORM), size: 256 }])
  k.inCompute((p) => p.setBindGroup(0, g, bad ? [0, 0] : [0]))
})
rule('14.1', 'setBindGroup: dynamicOffsetsDataStart and dynamicOffsetsDataLength lie in the data', 'throw:RangeError', (k, bad) => {
  const l = k.bgl([{ binding: 0, visibility: 4, buffer: { hasDynamicOffset: true } }])
  const g = k.group(l, [{ buffer: k.buf(1024, k.BU.UNIFORM), size: 256 }])
  k.inCompute((p) => p.setBindGroup(0, g, new Uint32Array([256]), bad ? 1 : 0, 1))
})
rule('14.1', 'setBindGroup: the group is valid', V, (k, bad) => {
  const l = k.bgl([{ binding: 0, visibility: 4, buffer: {} }])
  const g = bad ? k.invalid(() => k.group(l, [{ buffer: k.buf(64, k.BU.STORAGE) }])) : k.group(l, [{ buffer: k.buf(64, k.BU.UNIFORM) }])
  k.inCompute((p) => p.setBindGroup(0, g))
})

// §16.1.2 Dispatch: a pipeline, the groups its layout names (§14.1 "Validate encoder bind groups"), the dispatch's
// usage scope (§3.4.4), writable aliasing, and the limits.
rule('16.1.2', 'dispatch: a pipeline is set', V, (k, bad) => {
  const pl = k.compute('@compute @workgroup_size(1) fn main() {}')
  k.inCompute((p) => {
    if (!bad) p.setPipeline(pl)
    p.dispatchWorkgroups(1)
  })
})
rule('14.1', 'dispatch: every group of the pipeline layout is set', V, (k, bad) => {
  const l = k.bgl([{ binding: 0, visibility: 4, buffer: { type: 'storage' } }])
  const pl = k.compute(k.STORAGE_CS, [l])
  const g = k.group(l, [{ buffer: k.buf(64, k.BU.STORAGE) }])
  k.inCompute((p) => {
    p.setPipeline(pl)
    if (!bad) p.setBindGroup(0, g)
    p.dispatchWorkgroups(1)
  })
})
rule('8.1.2', 'dispatch: the group\'s layout is group-equivalent to the pipeline\'s (an equal one is)', V, (k, bad) => {
  const pl = k.compute(k.STORAGE_CS, [k.bgl([{ binding: 0, visibility: 4, buffer: { type: 'storage' } }])])
  const other = k.bgl([{ binding: 0, visibility: 4, buffer: { type: 'storage', minBindingSize: bad ? 4 : 0 } }])
  const g = k.group(other, [{ buffer: k.buf(64, k.BU.STORAGE) }])
  k.inCompute((p) => {
    p.setPipeline(pl)
    p.setBindGroup(0, g)
    p.dispatchWorkgroups(1)
  })
})
rule('14.1', 'dispatch: a binding holds the shader variable\'s minimum binding size', V, (k, bad) => {
  const l = k.bgl([{ binding: 0, visibility: 4, buffer: { type: 'storage' } }])
  const pl = k.compute('@group(0) @binding(0) var<storage, read_write> v: vec4u;\n@compute @workgroup_size(1) fn main() { v.x = 1u; }\n', [l])
  const g = k.group(l, [{ buffer: k.buf(64, k.BU.STORAGE), size: bad ? 8 : 16 }])
  k.inCompute((p) => {
    p.setPipeline(pl)
    p.setBindGroup(0, g)
    p.dispatchWorkgroups(1)
  })
})
// §10.1.2 "minimum buffer binding size": SizeOf the store type with a runtime-sized array taken as one element, so the
// struct's size rounded up to its alignment (32 here, not 20).
rule('14.1', 'dispatch: a binding holds the struct with one element of its runtime-sized array, rounded up to its alignment', V, (k, bad) => {
  const l = k.bgl([{ binding: 0, visibility: 4, buffer: { type: 'storage' } }])
  const pl = k.compute('struct S { head: vec4u, tail: array<u32> }\n@group(0) @binding(0) var<storage, read_write> s: S;\n@compute @workgroup_size(1) fn main() { s.head.x = arrayLength(&s.tail); }\n', [l])
  const g = k.group(l, [{ buffer: k.buf(64, k.BU.STORAGE), size: bad ? 20 : 32 }])
  k.inCompute((p) => {
    p.setPipeline(pl)
    p.setBindGroup(0, g)
    p.dispatchWorkgroups(1)
  })
})
rule('14.1', 'dispatch: no two writable bindings of one buffer overlap', V, (k, bad) => {
  const l = k.bgl([{ binding: 0, visibility: 4, buffer: { type: 'storage' } }, { binding: 1, visibility: 4, buffer: { type: 'storage' } }])
  const pl = k.compute('@group(0) @binding(0) var<storage, read_write> a: array<u32>;\n@group(0) @binding(1) var<storage, read_write> b: array<u32>;\n@compute @workgroup_size(1) fn main() { a[0] = b[0]; }\n', [l])
  const x = k.buf(512, k.BU.STORAGE)
  const g = k.group(l, [{ buffer: x, offset: 0, size: 256 }, { buffer: x, offset: bad ? 0 : 256, size: 256 }])
  k.inCompute((p) => {
    p.setPipeline(pl)
    p.setBindGroup(0, g)
    p.dispatchWorkgroups(1)
  })
})
rule('14.1', 'dispatch: no two bindings of one subresource as writable storage textures', V, (k, bad) => {
  const l = k.bgl([{ binding: 0, visibility: 4, storageTexture: { format: 'rgba8unorm' } }, { binding: 1, visibility: 4, storageTexture: { format: 'rgba8unorm' } }])
  const pl = k.compute('@group(0) @binding(0) var a: texture_storage_2d<rgba8unorm, write>;\n@group(0) @binding(1) var b: texture_storage_2d<rgba8unorm, write>;\n' +
    '@compute @workgroup_size(1) fn main() { textureStore(a, vec2i(0), vec4f(1.0)); textureStore(b, vec2i(1), vec4f(1.0)); }\n', [l])
  const t = k.tex(4, 4, 'rgba8unorm', k.TU.STORAGE_BINDING, { layers: 2 })
  const g = k.group(l, [t.createView({ dimension: '2d', baseArrayLayer: 0, arrayLayerCount: 1 }), t.createView({ dimension: '2d', baseArrayLayer: bad ? 0 : 1, arrayLayerCount: 1 })])
  k.inCompute((p) => {
    p.setPipeline(pl)
    p.setBindGroup(0, g)
    p.dispatchWorkgroups(1)
  })
})
rule('16.1.2', 'setPipeline: the compute pipeline is valid', V, (k, bad) => {
  const l = k.bgl([{ binding: 0, visibility: 4, buffer: { type: bad ? 'uniform' : 'storage' } }])
  const pl = k.invalid(() => k.compute(k.STORAGE_CS, [l]))
  k.inCompute((p) => p.setPipeline(pl))
})
rule('16.1.2', 'dispatchWorkgroupsIndirect: the buffer is valid', V, (k, bad) => {
  const pl = k.compute('@compute @workgroup_size(1) fn main() {}')
  k.inCompute((p) => {
    p.setPipeline(pl)
    p.dispatchWorkgroupsIndirect(bad ? k.invalid(() => k.buf(16, k.BU.INDIRECT | k.BU.MAP_READ)) : k.buf(16, k.BU.INDIRECT), 0)
  })
})
rule('3.4.4', 'dispatch: one buffer is not writable storage and uniform in one dispatch', V, (k, bad) => {
  const l = k.bgl([{ binding: 0, visibility: 4, buffer: {} }, { binding: 1, visibility: 4, buffer: { type: 'storage' } }])
  const pl = k.compute('@group(0) @binding(0) var<uniform> u: vec4u;\n@group(0) @binding(1) var<storage, read_write> s: array<u32>;\n@compute @workgroup_size(1) fn main() { s[0] = u.x; }\n', [l])
  const x = k.buf(512, k.BU.STORAGE | k.BU.UNIFORM)
  const g = k.group(l, [{ buffer: bad ? x : k.buf(256, k.BU.UNIFORM), offset: bad ? 256 : 0, size: 256 }, { buffer: x, offset: 0, size: 256 }])
  k.inCompute((p) => {
    p.setPipeline(pl)
    p.setBindGroup(0, g)
    p.dispatchWorkgroups(1)
  })
})
rule('3.4.4', 'dispatch: an indirect buffer is not writable storage of the same dispatch', V, (k, bad) => {
  const l = k.bgl([{ binding: 0, visibility: 4, buffer: { type: 'storage' } }])
  const pl = k.compute(k.STORAGE_CS, [l])
  const x = k.buf(512, k.BU.STORAGE | k.BU.INDIRECT)
  const g = k.group(l, [{ buffer: x, offset: 0, size: 256 }])
  k.inCompute((p) => {
    p.setPipeline(pl)
    p.setBindGroup(0, g)
    p.dispatchWorkgroupsIndirect(bad ? x : k.buf(16, k.BU.INDIRECT), bad ? 256 : 0)
  })
})
rule('16.1.2', 'dispatch: the counts are within maxComputeWorkgroupsPerDimension', V, (k, bad) => {
  const pl = k.compute('@compute @workgroup_size(1) fn main() {}')
  k.inCompute((p) => {
    p.setPipeline(pl)
    p.dispatchWorkgroups(1, bad ? 65536 : 65535)
  })
})
rule('16.1.2', 'dispatchWorkgroupsIndirect: the buffer has INDIRECT', V, (k, bad) => {
  const pl = k.compute('@compute @workgroup_size(1) fn main() {}')
  k.inCompute((p) => {
    p.setPipeline(pl)
    p.dispatchWorkgroupsIndirect(k.buf(16, bad ? k.BU.STORAGE : k.BU.INDIRECT), 0)
  })
})
rule('16.1.2', 'dispatchWorkgroupsIndirect: the offset is a multiple of 4', V, (k, bad) => {
  const pl = k.compute('@compute @workgroup_size(1) fn main() {}')
  k.inCompute((p) => {
    p.setPipeline(pl)
    p.dispatchWorkgroupsIndirect(k.buf(32, k.BU.INDIRECT), bad ? 2 : 4)
  })
})
rule('16.1.2', 'dispatchWorkgroupsIndirect: the 12 bytes lie in the buffer', V, (k, bad) => {
  const pl = k.compute('@compute @workgroup_size(1) fn main() {}')
  k.inCompute((p) => {
    p.setPipeline(pl)
    p.dispatchWorkgroupsIndirect(k.buf(16, k.BU.INDIRECT), bad ? 8 : 4)
  })
})
rule('3.4.4', 'dispatch: only the groups the pipeline layout names are in its usage scope', '', (k, bad) => {
  const l0 = k.bgl([{ binding: 0, visibility: 4, buffer: { type: 'storage' } }])
  const l1 = k.bgl([{ binding: 0, visibility: 4, buffer: {} }])
  const pl = k.compute(k.STORAGE_CS, [l0])
  const x = k.buf(512, k.BU.STORAGE | k.BU.UNIFORM)
  k.inCompute((p) => {
    p.setPipeline(pl)
    p.setBindGroup(0, k.group(l0, [{ buffer: x, offset: 0, size: 256 }]))
    if (bad) p.setBindGroup(1, k.group(l1, [{ buffer: x, offset: 256, size: 256 }]))
    p.dispatchWorkgroups(1)
  })
})

// §17.1.1 Render pass creation.
rule('17.1.1.1', 'beginRenderPass: an attachment has RENDER_ATTACHMENT', V, (k, bad) => k.inPass(() => {}, [k.tex(4, 4, 'rgba8unorm', bad ? k.TU.TEXTURE_BINDING : k.TU.RENDER_ATTACHMENT).createView()]))
rule('17.1.1.1', 'beginRenderPass: an attachment view has one level', V, (k, bad) => k.inPass(() => {}, [k.tex(4, 4, 'rgba8unorm', k.TU.RENDER_ATTACHMENT, { levels: 2 }).createView({ mipLevelCount: bad ? 2 : 1 })]))
rule('17.1.1.1', 'beginRenderPass: an attachment view has one layer (2d-array of one layer is fine)', V, (k, bad) => k.inPass(() => {}, [k.tex(4, 4, 'rgba8unorm', k.TU.RENDER_ATTACHMENT, { layers: 2 }).createView({ dimension: '2d-array', arrayLayerCount: bad ? 2 : 1 })]))
rule('17.1.1.1', 'beginRenderPass: a colour attachment has a colour-renderable format', V, (k, bad) => k.inPass(() => {}, [k.view(bad ? 'depth16unorm' : 'rgba8unorm')]))
rule('17.1.1.2', 'beginRenderPass: the depth attachment has a depth format', V, (k, bad) => k.inPass(() => {}, [], k.depthAt(k.view(bad ? 'rgba8unorm' : 'depth16unorm'))))
rule('17.1.1', 'beginRenderPass: the attachments share one size', V, (k, bad) => k.inPass(() => {}, [k.view('rgba8unorm', 4, 4), k.view('rgba8unorm', bad ? 8 : 4, 4)]))
rule('17.1.1', 'beginRenderPass: the attachments share one sample count', V, (k, bad) => k.inPass(() => {}, [k.view('rgba8unorm', 4, 4, 4)], k.depthAt(k.view('depth16unorm', 4, 4, bad ? 1 : 4))))
rule('17.1.1', 'beginRenderPass: one subresource is not two attachments', V, (k, bad) => {
  const v = k.view()
  k.inPass(() => {}, [v, bad ? v : k.view()])
})
rule('17.1.1.4', 'beginRenderPass: colour bytes per sample are within maxColorAttachmentBytesPerSample', V, (k, bad) => k.inPass(() => {}, Array.from({ length: bad ? 3 : 2 }, () => k.view('rgba32float'))))
rule('17.1.1', 'beginRenderPass: colour attachments are within maxColorAttachments', V, (k, bad) => k.inPass(() => {}, Array.from({ length: bad ? 9 : 8 }, () => k.view('r8unorm'))))
rule('17.1.1.1', 'beginRenderPass: a resolve target is for a multisampled attachment', V, (k, bad) => k.encode((e) => e.beginRenderPass({ colorAttachments: [k.color(k.view('rgba8unorm', 4, 4, bad ? 1 : 4), { resolveTarget: k.view() })] }).end()))
rule('17.1.1.1', 'beginRenderPass: a resolve target is not multisampled', V, (k, bad) => k.encode((e) => e.beginRenderPass({ colorAttachments: [k.color(k.view('rgba8unorm', 4, 4, 4), { resolveTarget: k.view('rgba8unorm', 4, 4, bad ? 4 : 1) })] }).end()))
rule('17.1.1.1', 'beginRenderPass: a resolve target has a format that resolves (r32float does not)', V, (k, bad) => {
  const f = bad ? 'r32float' : 'r16float'
  k.encode((e) => e.beginRenderPass({ colorAttachments: [k.color(k.view(f, 4, 4, 4), { resolveTarget: k.view(f) })] }).end())
})
rule('17.1.1.1', 'beginRenderPass: depthSlice only for a 3d view', V, (k, bad) => k.encode((e) => e.beginRenderPass({ colorAttachments: [k.color(k.view(), { depthSlice: bad ? 0 : undefined })] }).end()))
rule('17.1.1', 'beginRenderPass: at least one attachment', V, (k, bad) => k.encode((e) => e.beginRenderPass({ colorAttachments: bad ? [] : [k.color(k.view())] }).end()))
rule('17.1.1.1', 'beginRenderPass: a resolve target has the attachment\'s format', V, (k, bad) => k.encode((e) => e.beginRenderPass({ colorAttachments: [k.color(k.view('rgba8unorm', 4, 4, 4), { resolveTarget: k.view(bad ? 'bgra8unorm' : 'rgba8unorm') })] }).end()))
rule('17.1.1.1', 'beginRenderPass: a resolve target has the attachment\'s size', V, (k, bad) => k.encode((e) => e.beginRenderPass({ colorAttachments: [k.color(k.view('rgba8unorm', 4, 4, 4), { resolveTarget: k.view('rgba8unorm', bad ? 8 : 4, 4) })] }).end()))
rule('17.1.1.2', 'beginRenderPass: a read-only depth attachment takes no load or store op', V, (k, bad) => k.encode((e) => e.beginRenderPass({ colorAttachments: [], depthStencilAttachment: bad ? { view: k.view('depth16unorm'), depthReadOnly: true, depthLoadOp: 'load', depthStoreOp: 'store' } : { view: k.view('depth16unorm'), depthReadOnly: true } }).end()))
rule('17.1.1.2', 'beginRenderPass: a depth attachment that is not read-only takes both ops', V, (k, bad) => k.encode((e) => e.beginRenderPass({ colorAttachments: [], depthStencilAttachment: bad ? { view: k.view('depth16unorm'), depthStoreOp: 'store' } : { view: k.view('depth16unorm'), depthLoadOp: 'load', depthStoreOp: 'store' } }).end()))
rule('17.1.1.2', 'beginRenderPass: a depth clear value lies in [0, 1]', V, (k, bad) => k.encode((e) => e.beginRenderPass({ colorAttachments: [], depthStencilAttachment: { view: k.view('depth16unorm'), depthLoadOp: 'clear', depthStoreOp: 'store', depthClearValue: bad ? 1.5 : 1 } }).end()))
rule('17.1.1.2', 'beginRenderPass: no stencil ops on a format without stencil', V, (k, bad) => k.encode((e) => e.beginRenderPass({ colorAttachments: [], depthStencilAttachment: bad ? { view: k.view('depth16unorm'), depthLoadOp: 'load', depthStoreOp: 'store', stencilLoadOp: 'load', stencilStoreOp: 'store' } : { view: k.view('depth16unorm'), depthLoadOp: 'load', depthStoreOp: 'store' } }).end()))
// A GPUColor ("validate GPUColor shape") is a sequence of four or a GPUColorDict with its four required members, each a
// WebIDL double, which a non-finite number does not convert to: WebIDL throws a TypeError before WebGPU's steps run.
rule('17.1.1', 'beginRenderPass: a clear value sequence holds four numbers', 'throw:TypeError', (k, bad) => k.encode((e) => e.beginRenderPass({ colorAttachments: [k.color(k.view(), { clearValue: bad ? [0, 0, 0] : [0, 0, 0, 1] })] }).end()))
rule('17.1.1', 'beginRenderPass: a clear value sequence holds finite numbers (not Infinity)', 'throw:TypeError', (k, bad) => k.encode((e) => e.beginRenderPass({ colorAttachments: [k.color(k.view('rgba16float'), { clearValue: [bad ? Infinity : 65504, 0, 0, 1] })] }).end()))
rule('17.1.1', 'beginRenderPass: a clear value sequence holds finite numbers (not NaN)', 'throw:TypeError', (k, bad) => k.encode((e) => e.beginRenderPass({ colorAttachments: [k.color(k.view('r32float'), { clearValue: [0, bad ? NaN : 0, 0, 1] })] }).end()))
rule('17.1.1', 'beginRenderPass: a clear value dictionary holds finite numbers', 'throw:TypeError', (k, bad) => k.encode((e) => e.beginRenderPass({ colorAttachments: [k.color(k.view('r32float'), { clearValue: { r: bad ? -Infinity : -3.4028234663852886e38, g: 0, b: 0, a: 1 } })] }).end()))
rule('17.1.1', 'beginRenderPass: a clear value dictionary has all four members', 'throw:TypeError', (k, bad) => k.encode((e) => e.beginRenderPass({ colorAttachments: [k.color(k.view(), { clearValue: (bad ? { r: 0, g: 0, b: 0 } : { r: 0, g: 0, b: 0, a: 1 }) as GPUColorDict })] }).end()))
rule('17.2.2', 'setBlendConstant: the colour holds finite numbers', 'throw:TypeError', (k, bad) => k.inPass((p) => p.setBlendConstant(bad ? [0, NaN, 0, 0] : [0, 0.5, 0, 0])))
rule('17.2.2', 'setBlendConstant: a dictionary holds finite numbers', 'throw:TypeError', (k, bad) => k.inPass((p) => p.setBlendConstant({ r: 0, g: 0, b: bad ? Infinity : 1, a: 0 })))

// §17.2 Render commands: the pass's layout against the pipeline's (§17.1.1.4), drawing (§17.2.1), state (§17.2.2).
rule('17.1.1.4', 'setPipeline: the pipeline\'s colour formats are the pass\'s', V, (k, bad) => {
  const pl = k.render({ targets: [{ format: bad ? 'bgra8unorm' : 'rgba8unorm' }] })
  k.inPass((p) => p.setPipeline(pl))
})
rule('17.1.1.4', 'setPipeline: colour slots match, trailing empty ones trimmed', V, (k, bad) => {
  const pl = k.render({ targets: bad ? [null, { format: 'rgba8unorm', writeMask: 0 }] : [{ format: 'rgba8unorm' }, null] })
  k.inPass((p) => p.setPipeline(pl))
})
rule('17.1.1.4', 'setPipeline: the sample counts match', V, (k, bad) => {
  const pl = k.render({ samples: bad ? 4 : 1 })
  k.inPass((p) => p.setPipeline(pl))
})
rule('17.1.1.4', 'setPipeline: the depth formats match', V, (k, bad) => {
  const pl = k.render(bad ? {} : { depth: { format: 'depth16unorm', depthWriteEnabled: false, depthCompare: 'always' } })
  k.inPass((p) => p.setPipeline(pl), [k.view()], k.depthAt(k.view('depth16unorm')))
})
rule('17.2', 'setPipeline: a pipeline that writes depth needs a writable depth attachment', V, (k, bad) => {
  const pl = k.render({ depth: { format: 'depth16unorm', depthWriteEnabled: bad, depthCompare: 'less' } })
  k.inPass((p) => p.setPipeline(pl), [k.view()], { view: k.view('depth16unorm'), depthReadOnly: true })
})
rule('17.2.1', 'draw: a pipeline is set', V, (k, bad) => {
  const pl = k.render()
  k.inPass((p) => {
    if (!bad) p.setPipeline(pl)
    p.draw(3)
  })
})
rule('14.1', 'draw: every group of the pipeline layout is set', V, (k, bad) => {
  const l = k.bgl([{ binding: 0, visibility: 2, buffer: {} }])
  const pl = k.render({ groups: [l, l] })
  const g = k.group(l, [{ buffer: k.buf(64, k.BU.UNIFORM) }])
  k.inPass((p) => {
    p.setPipeline(pl)
    p.setBindGroup(0, g)
    if (!bad) p.setBindGroup(1, g)
    p.draw(3)
  })
})
// "Validate encoder bind groups" skips only a null layout; Chromium also lets a group with an empty layout go unset.
// The back end binds its EMPTY group there (design §7.3), which both accept.
rule('14.1', 'draw: a group of the pipeline layout is set even where its layout is empty', V, (k, bad) => {
  const l = k.bgl([])
  const pl = k.render({ groups: [l, l] })
  const g = k.group(l, [])
  k.inPass((p) => {
    p.setPipeline(pl)
    p.setBindGroup(0, g)
    if (!bad) p.setBindGroup(1, g)
    p.draw(3)
  })
}, false, '')
rule('17.2.1', 'draw: each vertex buffer the pipeline reads is set', V, (k, bad) => {
  const pl = k.render({ code: k.VS_IN, buffers: [{ arrayStride: 8, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x2' }] }] })
  k.inPass((p) => {
    p.setPipeline(pl)
    if (!bad) p.setVertexBuffer(0, k.buf(64, k.BU.VERTEX))
    p.draw(3)
  })
})
rule('17.2.1', 'draw: the vertex range lies in the vertex buffer', V, (k, bad) => {
  const pl = k.render({ code: k.VS_IN, buffers: [{ arrayStride: 8, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x2' }] }] })
  k.inPass((p) => {
    p.setPipeline(pl)
    p.setVertexBuffer(0, k.buf(32, k.BU.VERTEX))
    p.draw(bad ? 5 : 4)
  })
})
rule('17.2.1', 'draw: a zero count still checks the first vertex (the stride count)', V, (k, bad) => {
  const pl = k.render({ code: k.VS_IN, buffers: [{ arrayStride: 8, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x2' }] }] })
  k.inPass((p) => {
    p.setPipeline(pl)
    p.setVertexBuffer(0, k.buf(32, k.BU.VERTEX))
    p.draw(0, 1, bad ? 5 : 4)
  })
})
rule('17.2.1', 'draw: a buffer layout without attributes still has its stride checked', V, (k, bad) => {
  const pl = k.render({ buffers: [{ arrayStride: bad ? 16 : 0, attributes: [] }] })
  k.inPass((p) => {
    p.setPipeline(pl)
    p.setVertexBuffer(0, k.buf(16, k.BU.VERTEX))
    p.draw(4)
  })
})
rule('17.2.1', 'draw: the instance range lies in an instance-rate buffer', V, (k, bad) => {
  const pl = k.render({ code: k.VS_IN, buffers: [{ arrayStride: 8, stepMode: 'instance', attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x2' }] }] })
  k.inPass((p) => {
    p.setPipeline(pl)
    p.setVertexBuffer(0, k.buf(32, k.BU.VERTEX))
    p.draw(3, bad ? 5 : 4)
  })
})
rule('17.2.1', 'drawIndexed: an index buffer is set', V, (k, bad) => {
  const pl = k.render()
  k.inPass((p) => {
    p.setPipeline(pl)
    if (!bad) p.setIndexBuffer(k.buf(16, k.BU.INDEX), 'uint16')
    p.drawIndexed(3)
  })
})
rule('17.2.1', 'drawIndexed: the indices lie in the index buffer', V, (k, bad) => {
  const pl = k.render()
  k.inPass((p) => {
    p.setPipeline(pl)
    p.setIndexBuffer(k.buf(8, k.BU.INDEX), 'uint16')
    p.drawIndexed(bad ? 5 : 4)
  })
})
rule('17.2.1', 'drawIndexed: a strip pipeline\'s stripIndexFormat is the index format', V, (k, bad) => {
  const pl = k.render({ topology: 'triangle-strip', strip: 'uint16' })
  k.inPass((p) => {
    p.setPipeline(pl)
    p.setIndexBuffer(k.buf(16, k.BU.INDEX), bad ? 'uint32' : 'uint16')
    p.drawIndexed(3)
  })
})
rule('17.2.1', 'drawIndirect: the buffer has INDIRECT', V, (k, bad) => {
  const pl = k.render()
  k.inPass((p) => {
    p.setPipeline(pl)
    p.drawIndirect(k.buf(16, bad ? k.BU.STORAGE : k.BU.INDIRECT), 0)
  })
})
rule('17.2.1', 'drawIndirect: the 16 bytes lie in the buffer', V, (k, bad) => {
  const pl = k.render()
  k.inPass((p) => {
    p.setPipeline(pl)
    p.drawIndirect(k.buf(20, k.BU.INDIRECT), bad ? 8 : 4)
  })
})
rule('17.2.1', 'drawIndexedIndirect: the 20 bytes lie in the buffer, and the offset is a multiple of 4', V, (k, bad) => {
  const pl = k.render()
  k.inPass((p) => {
    p.setPipeline(pl)
    p.setIndexBuffer(k.buf(16, k.BU.INDEX), 'uint16')
    p.drawIndexedIndirect(k.buf(24, k.BU.INDIRECT), bad ? 2 : 4)
  })
})
rule('17.2.1', 'drawIndirect: a pipeline is set', V, (k, bad) => {
  const pl = k.render()
  k.inPass((p) => {
    if (!bad) p.setPipeline(pl)
    p.drawIndirect(k.buf(16, k.BU.INDIRECT), 0)
  })
})
rule('17.2.1', 'drawIndirect: the buffer is valid', V, (k, bad) => {
  const pl = k.render()
  k.inPass((p) => {
    p.setPipeline(pl)
    p.drawIndirect(bad ? k.invalid(() => k.buf(16, k.BU.INDIRECT | k.BU.MAP_READ)) : k.buf(16, k.BU.INDIRECT), 0)
  })
})
rule('17.2.1', 'setVertexBuffer: the buffer is valid', V, (k, bad) => k.inPass((p) => p.setVertexBuffer(0, bad ? k.invalid(() => k.buf(16, k.BU.VERTEX | k.BU.MAP_READ)) : k.buf(16, k.BU.VERTEX))))
rule('17.2.1', 'setIndexBuffer: the buffer is valid', V, (k, bad) => k.inPass((p) => p.setIndexBuffer(bad ? k.invalid(() => k.buf(16, k.BU.INDEX | k.BU.MAP_READ)) : k.buf(16, k.BU.INDEX), 'uint16')))
rule('17.2.1', 'setIndexBuffer: the range lies in the buffer', V, (k, bad) => k.inPass((p) => p.setIndexBuffer(k.buf(16, k.BU.INDEX), 'uint16', 8, bad ? 12 : 8)))
rule('17.1.2', 'end: a render pass is ended once', V, (k, bad) => k.encode((e) => {
  const p = k.pass(e, [k.view()])
  p.end()
  if (bad) p.end()
}))
rule('17.2.1', 'setVertexBuffer: the buffer has VERTEX', V, (k, bad) => k.inPass((p) => p.setVertexBuffer(0, k.buf(16, bad ? k.BU.INDEX : k.BU.VERTEX))))
rule('17.2.1', 'setVertexBuffer: the offset is a multiple of 4', V, (k, bad) => k.inPass((p) => p.setVertexBuffer(0, k.buf(16, k.BU.VERTEX), bad ? 2 : 4)))
rule('17.2.1', 'setVertexBuffer: the slot is below maxVertexBuffers', V, (k, bad) => k.inPass((p) => p.setVertexBuffer(bad ? 8 : 7, k.buf(16, k.BU.VERTEX))))
rule('17.2.1', 'setVertexBuffer: the range lies in the buffer', V, (k, bad) => k.inPass((p) => p.setVertexBuffer(0, k.buf(16, k.BU.VERTEX), 8, bad ? 12 : 8)))
rule('17.2.1', 'setIndexBuffer: the buffer has INDEX', V, (k, bad) => k.inPass((p) => p.setIndexBuffer(k.buf(16, bad ? k.BU.VERTEX : k.BU.INDEX), 'uint16')))
rule('17.2.1', 'setIndexBuffer: the offset is a multiple of the index size', V, (k, bad) => k.inPass((p) => p.setIndexBuffer(k.buf(16, k.BU.INDEX), 'uint32', bad ? 2 : 4)))
rule('3.4.4', 'render pass: a texture is not an attachment and a binding in one pass', V, (k, bad) => {
  const t = k.tex(4, 4, 'rgba8unorm', k.TU.RENDER_ATTACHMENT | k.TU.TEXTURE_BINDING)
  const l = k.bgl([{ binding: 0, visibility: 2, texture: {} }])
  const g = k.group(l, [(bad ? t : k.tex(4, 4, 'rgba8unorm', k.TU.TEXTURE_BINDING)).createView()])
  k.inPass((p) => p.setBindGroup(0, g), [t.createView()])
})
rule('3.4.4', 'render pass: whatever is set is in the scope, drawn or not', V, (k, bad) => {
  const x = k.buf(256, k.BU.STORAGE | k.BU.VERTEX)
  const l = k.bgl([{ binding: 0, visibility: 2, buffer: { type: 'storage' } }])
  const g = k.group(l, [{ buffer: x }])
  k.inPass((p) => {
    p.setBindGroup(0, g)
    p.setVertexBuffer(0, bad ? x : k.buf(256, k.BU.VERTEX))
  })
})
rule('3.4.3', 'render pass: writable storage bound for two draws is allowed, storage beside a uniform is not', V, (k, bad) => {
  const x = k.buf(512, k.BU.STORAGE | k.BU.UNIFORM)
  const ls = k.bgl([{ binding: 0, visibility: 2, buffer: { type: 'storage' } }])
  const lu = k.bgl([{ binding: 0, visibility: 2, buffer: {} }])
  k.inPass((p) => {
    p.setBindGroup(0, k.group(ls, [{ buffer: x, offset: 0, size: 256 }]))
    p.setBindGroup(0, bad ? k.group(lu, [{ buffer: x, offset: 256, size: 256 }]) : k.group(ls, [{ buffer: x, offset: 256, size: 256 }]))
  })
})
rule('17.2.2', 'setViewport: minDepth is at most maxDepth', V, (k, bad) => k.inPass((p) => p.setViewport(0, 0, 4, 4, bad ? 0.5 : 0.25, 0.25)))
rule('17.2.2', 'setViewport: the size is not negative', V, (k, bad) => k.inPass((p) => p.setViewport(0, 0, bad ? -1 : 4, 4, 0, 1)))
rule('17.2.2', 'setScissorRect: the rectangle lies in the attachments', V, (k, bad) => k.inPass((p) => p.setScissorRect(0, 0, bad ? 5 : 4, 4)))

// §19.2 submit.
rule('19.2', 'submit: a command buffer is submitted once', V, (k, bad) => {
  const cb = k.encode(() => {})
  k.queue.submit([cb])
  if (bad) k.queue.submit([cb])
})
rule('19.2', 'submit: a command buffer is not twice in one submit', V, (k, bad) => {
  const cb = k.encode(() => {})
  k.queue.submit(bad ? [cb, cb] : [cb])
})
rule('19.2', 'submit: an invalid command buffer is refused', V, (k, bad) => k.queue.submit([k.encode((e) => e.clearBuffer(k.buf(16, bad ? k.BU.COPY_SRC : k.BU.COPY_DST)))]))

// §22.3 Error scopes.
rule('22.3', 'popErrorScope: rejects with an OperationError when no scope is pushed', 'reject:OperationError', (k, bad) => {
  if (!bad) k.device.pushErrorScope('validation')
  return k.device.popErrorScope()
}, true)
rule('22.3', 'pushErrorScope: the filter is a GPUErrorFilter', 'throw:TypeError', (k, bad) => {
  k.device.pushErrorScope((bad ? 'everything' : 'validation') as GPUErrorFilter)
  return k.device.popErrorScope()
}, true)
rule('22.3', 'an error no scope of its filter catches is uncaptured', 'uncaptured', (k, bad) => {
  k.device.pushErrorScope('out-of-memory')
  k.buf(4, bad ? 0 : k.BU.COPY_DST)
  return k.device.popErrorScope()
}, true)

// §3.5.2 and §5.2: a device destroyed or lost.
rule('5.2', 'a map pending when the device is destroyed rejects with an AbortError', 'reject:AbortError', (k, bad) => {
  const p = k.buf(16, k.BU.MAP_READ | k.BU.COPY_DST).mapAsync(k.MM.READ)
  if (bad) k.device.destroy()
  return p
})
rule('5.2', 'mapAsync on a lost device rejects with an AbortError, and raises no error', 'reject:AbortError', (k, bad) => {
  const b = k.buf(16, k.BU.MAP_READ | k.BU.COPY_DST)
  if (bad) k.device.destroy()
  return b.mapAsync(k.MM.READ)
})

// ---------------------------------------------------------------------------------------------------------------
// The bytes: each case returns what it read back, pinned here and compared with the browser's by the cross-check

export interface Bytes { readonly name: string; readonly run: (k: Kit) => Promise<number[]>; readonly expect: readonly number[] }
export const BYTES: Bytes[] = []
const bytes = (name: string, expect: readonly number[], run: Bytes['run']) => { BYTES.push({ name, run, expect }) }
const repeat = (n: number, texel: readonly number[]) => Array.from({ length: n }, () => texel).flat()

bytes('writeBuffer, then copyBufferToBuffer, then a mapped read', [0, 0, 0, 0, 1, 2, 3, 4, 5, 6, 7, 8, 0, 0, 0, 0], async (k) => {
  const a = k.buf(16, k.BU.COPY_DST | k.BU.COPY_SRC)
  k.queue.writeBuffer(a, 4, new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]))
  return k.read(a, 0, 16)
})
bytes('writeBuffer counts its data offset and size in elements of a typed array', [8, 7, 6, 5, 12, 11, 10, 9, 0, 0, 0, 0], async (k) => {
  const a = k.buf(12, k.BU.COPY_DST | k.BU.COPY_SRC)
  k.queue.writeBuffer(a, 0, new Uint32Array([0x01020304, 0x05060708, 0x090a0b0c]), 1, 2)
  return k.read(a, 0, 12)
})
bytes('clearBuffer zeroes its range only', [255, 255, 255, 255, 0, 0, 0, 0, 0, 0, 0, 0, 255, 255, 255, 255], async (k) => {
  const a = k.buf(16, k.BU.COPY_DST | k.BU.COPY_SRC)
  k.queue.writeBuffer(a, 0, new Uint8Array(16).fill(255))
  k.submit((e) => e.clearBuffer(a, 4, 8))
  return k.read(a, 0, 16)
})
bytes('a buffer mapped at creation holds what was written into its range at unmap', [9, 8, 7, 6, 5, 4, 3, 2], async (k) => {
  const m = k.device.createBuffer({ size: 8, usage: k.BU.COPY_SRC, mappedAtCreation: true })
  new Uint8Array(m.getMappedRange()).set([9, 8, 7, 6, 5, 4, 3, 2])
  m.unmap()
  return k.read(m, 0, 8)
})
bytes('a MAP_WRITE buffer takes what was written while it was mapped', [0, 0, 0, 0, 1, 1, 2, 2], async (k) => {
  const w = k.buf(8, k.BU.MAP_WRITE | k.BU.COPY_SRC)
  await w.mapAsync(k.MM.WRITE, 0, 8)
  new Uint8Array(w.getMappedRange(0, 8)).set([0, 0, 0, 0, 1, 1, 2, 2])
  w.unmap()
  return k.read(w, 0, 8)
})
bytes('mapAsync of part of a buffer, read through getMappedRange of that part', [8, 9, 10, 11, 12, 13, 14, 15], async (k) => {
  const r = k.buf(16, k.BU.MAP_READ | k.BU.COPY_DST)
  k.queue.writeBuffer(r, 0, new Uint8Array(Array.from({ length: 16 }, (_, i) => i)))
  await r.mapAsync(k.MM.READ, 8, 8)
  const out = [...new Uint8Array(r.getMappedRange(8, 8))]
  r.unmap()
  return out
})
bytes('unmap detaches the mapped range', [0], async (k) => {
  const m = k.device.createBuffer({ size: 8, usage: k.BU.COPY_SRC, mappedAtCreation: true })
  const range = m.getMappedRange()
  m.unmap()
  return [range.byteLength]
})
bytes('copyBufferToTexture with 256-byte rows into an origin, read back row by row', [
  0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
  0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
  0, 0, 0, 0, 1, 2, 3, 4, 5, 6, 7, 8, 0, 0, 0, 0,
  0, 0, 0, 0, 9, 10, 11, 12, 13, 14, 15, 16, 0, 0, 0, 0,
], async (k) => {
  const src = k.buf(512, k.BU.COPY_DST | k.BU.COPY_SRC)
  k.queue.writeBuffer(src, 0, new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]))
  k.queue.writeBuffer(src, 256, new Uint8Array([9, 10, 11, 12, 13, 14, 15, 16]))
  const t = k.tex(4, 4, 'rgba8unorm', k.TU.COPY_DST | k.TU.COPY_SRC)
  k.submit((e) => e.copyBufferToTexture({ buffer: src, bytesPerRow: 256 }, { texture: t, origin: [1, 2] }, [2, 2]))
  return k.readTexture(t, 4, 4, 16)
})
bytes('writeTexture with tight rows, an offset and two layers', [21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36], async (k) => {
  const t = k.tex(2, 2, 'rgba8unorm', k.TU.COPY_DST | k.TU.COPY_SRC, { layers: 2 })
  k.queue.writeTexture({ texture: t }, new Uint8Array(Array.from({ length: 36 }, (_, i) => i + 1)), { offset: 4, bytesPerRow: 8, rowsPerImage: 2 }, [2, 2, 2])
  return k.readTexture(t, 2, 2, 8, 0, 1)
})
bytes('copyTextureToTexture from one level and layer into another', [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 2, 3, 4], async (k) => {
  const t = k.tex(4, 4, 'rgba8unorm', k.TU.COPY_DST | k.TU.COPY_SRC, { layers: 2, levels: 2 })
  k.queue.writeTexture({ texture: t, origin: [3, 3, 0] }, new Uint8Array([1, 2, 3, 4]), {}, [1, 1])
  k.submit((e) => e.copyTextureToTexture({ texture: t, origin: [3, 3, 0] }, { texture: t, mipLevel: 1, origin: [1, 1, 1] }, [1, 1]))
  return k.readTexture(t, 2, 2, 8, 1, 1)
})
bytes('a clear of rgba8unorm', repeat(4, [51, 102, 153, 255]), async (k) => {
  const t = k.tex(2, 2, 'rgba8unorm', k.TU.RENDER_ATTACHMENT | k.TU.COPY_SRC)
  k.submit((e) => e.beginRenderPass({ colorAttachments: [{ view: t.createView(), loadOp: 'clear', storeOp: 'store', clearValue: [0.2, 0.4, 0.6, 1] }] }).end())
  return k.readTexture(t, 2, 2, 8)
})
bytes('a clear of bgra8unorm stores blue first', repeat(4, [153, 102, 51, 255]), async (k) => {
  const t = k.tex(2, 2, 'bgra8unorm', k.TU.RENDER_ATTACHMENT | k.TU.COPY_SRC)
  k.submit((e) => e.beginRenderPass({ colorAttachments: [{ view: t.createView(), loadOp: 'clear', storeOp: 'store', clearValue: { r: 0.2, g: 0.4, b: 0.6, a: 1 } }] }).end())
  return k.readTexture(t, 2, 2, 8)
})
bytes('a clear of rgba8unorm-srgb encodes colour, not alpha', repeat(4, [137, 255, 0, 153]), async (k) => {
  const t = k.tex(2, 2, 'rgba8unorm-srgb', k.TU.RENDER_ATTACHMENT | k.TU.COPY_SRC)
  k.submit((e) => e.beginRenderPass({ colorAttachments: [{ view: t.createView(), loadOp: 'clear', storeOp: 'store', clearValue: [0.25, 1, 0, 0.6] }] }).end())
  return k.readTexture(t, 2, 2, 8)
})
bytes('a clear of rgba16float', repeat(4, [0x00, 0x3c, 0x00, 0xc0, 0x00, 0x38, 0x00, 0x00]), async (k) => {
  const t = k.tex(2, 2, 'rgba16float', k.TU.RENDER_ATTACHMENT | k.TU.COPY_SRC)
  k.submit((e) => e.beginRenderPass({ colorAttachments: [{ view: t.createView(), loadOp: 'clear', storeOp: 'store', clearValue: [1, -2, 0.5, 0] }] }).end())
  return k.readTexture(t, 2, 2, 16)
})
bytes('a clear of r32uint and of r32float', [...repeat(4, [7, 0, 0, 0]), ...repeat(4, [0, 0, 0xc0, 0x3f])], async (k) => {
  const u = k.tex(2, 2, 'r32uint', k.TU.RENDER_ATTACHMENT | k.TU.COPY_SRC)
  const f = k.tex(2, 2, 'r32float', k.TU.RENDER_ATTACHMENT | k.TU.COPY_SRC)
  k.submit((e) => e.beginRenderPass({ colorAttachments: [{ view: u.createView(), loadOp: 'clear', storeOp: 'store', clearValue: [7, 0, 0, 0] }, { view: f.createView(), loadOp: 'clear', storeOp: 'store', clearValue: [1.5, 0, 0, 0] }] }).end())
  return [...await k.readTexture(u, 2, 2, 8), ...await k.readTexture(f, 2, 2, 8)]
})
bytes('a clear of depth16unorm and of depth32float, read with depth-only copies', [...repeat(4, [0x00, 0x40]), ...repeat(4, [0x00, 0x00, 0xc0, 0x3e])], async (k) => {
  const d16 = k.tex(2, 2, 'depth16unorm', k.TU.RENDER_ATTACHMENT | k.TU.COPY_SRC)
  const d32 = k.tex(2, 2, 'depth32float', k.TU.RENDER_ATTACHMENT | k.TU.COPY_SRC)
  for (const [t, v] of [[d16, 0.25], [d32, 0.375]] as const) k.submit((e) => e.beginRenderPass({ colorAttachments: [], depthStencilAttachment: { view: t.createView(), depthLoadOp: 'clear', depthStoreOp: 'store', depthClearValue: v } }).end())
  return [...await k.readTexture(d16, 2, 2, 4, 0, 0, 'depth-only'), ...await k.readTexture(d32, 2, 2, 8, 0, 0, 'depth-only')]
})
bytes('a load keeps the texels; a discard store leaves zeros', [...repeat(4, [1, 2, 3, 4]), ...repeat(4, [0, 0, 0, 0])], async (k) => {
  const keep = k.tex(2, 2, 'rgba8unorm', k.TU.RENDER_ATTACHMENT | k.TU.COPY_SRC | k.TU.COPY_DST)
  const gone = k.tex(2, 2, 'rgba8unorm', k.TU.RENDER_ATTACHMENT | k.TU.COPY_SRC | k.TU.COPY_DST)
  for (const t of [keep, gone]) k.queue.writeTexture({ texture: t }, new Uint8Array([1, 2, 3, 4, 1, 2, 3, 4, 1, 2, 3, 4, 1, 2, 3, 4]), { bytesPerRow: 8 }, [2, 2])
  k.submit((e) => e.beginRenderPass({ colorAttachments: [{ view: keep.createView(), loadOp: 'load', storeOp: 'store' }, { view: gone.createView(), loadOp: 'load', storeOp: 'discard' }] }).end())
  return [...await k.readTexture(keep, 2, 2, 8), ...await k.readTexture(gone, 2, 2, 8)]
})
bytes('a multisampled clear resolves into its resolve target', repeat(4, [51, 102, 153, 255]), async (k) => {
  const ms = k.tex(2, 2, 'rgba8unorm', k.TU.RENDER_ATTACHMENT, { samples: 4 })
  const one = k.tex(2, 2, 'rgba8unorm', k.TU.RENDER_ATTACHMENT | k.TU.COPY_SRC)
  k.submit((e) => e.beginRenderPass({ colorAttachments: [{ view: ms.createView(), resolveTarget: one.createView(), loadOp: 'clear', storeOp: 'discard', clearValue: [0.2, 0.4, 0.6, 1] }] }).end())
  return k.readTexture(one, 2, 2, 8)
})

// ---------------------------------------------------------------------------------------------------------------
// Running a case on the fake

/**
 * A function rebuilt from its own source in the global scope, which is how the cross-check ships it to the browser:
 * a case that leaned on a binding of this file would fail here with a ReferenceError, not only in the browser.
 */
function fromSource<F extends (...args: never[]) => unknown>(fn: F): F {
  return new Script(`(${fn.toString()})`).runInThisContext() as F
}
const shippedKit = fromSource(makeKit)

const errorName = (e: unknown): string => (e instanceof Error || e instanceof DOMException ? e.name : typeof e)

/** What a case did on a fresh fake: the outcome string of Rule.expect ('' when nothing was refused). */
export async function outcomeOnFake(run: Rule['run'], bad: boolean, bare = false, options: FakeGpuOptions = {}): Promise<string> {
  const gpu = createFakeGpu(options)
  const k = shippedKit(gpu.device, FLAGS)
  if (!bare) gpu.device.pushErrorScope('validation')
  let thrown = ''
  let result: unknown
  try {
    result = fromSource(run)(k, bad)
  } catch (e) {
    thrown = errorName(e)
  }
  const settled = Promise.allSettled((Array.isArray(result) ? result : [result]).map((p) => Promise.resolve(p)))
  await gpu.flush()
  const rejected = (await settled).find((s) => s.status === 'rejected')
  const popped = bare ? Promise.resolve(null) : gpu.device.popErrorScope()
  await gpu.flush()
  const error = await popped
  return [error ? 'validation' : '', thrown ? `throw:${thrown}` : '', rejected ? `reject:${errorName(rejected.reason)}` : '', gpu.uncaptured.length > 0 ? 'uncaptured' : ''].filter(Boolean).join('+')
}

/** A case's bytes on a fresh fake, every promise settled by flush(). */
export async function bytesOnFake(run: Bytes['run']): Promise<number[]> {
  const gpu = createFakeGpu()
  const k = shippedKit(gpu.device, FLAGS)
  gpu.device.pushErrorScope('validation')
  const p = fromSource(run)(k)
  const settled = Promise.allSettled([p])
  await gpu.flush()
  const [s] = await settled
  const popped = gpu.device.popErrorScope()
  await gpu.flush()
  assert.equal(await popped, null, 'no call of a bytes case is refused')
  assert.equal(s.status, 'fulfilled', s.status === 'rejected' ? String(s.reason) : '')
  return (s as PromiseFulfilledResult<number[]>).value
}

for (const r of RULES) {
  test(`§${r.section} ${r.name}`, async () => {
    assert.equal(await outcomeOnFake(r.run, false, r.bare), '', 'the accepted twin is accepted')
    assert.equal(await outcomeOnFake(r.run, true, r.bare), r.expect, 'the call is refused as WebGPU refuses it')
  })
}

test('every rule names its section and refuses something, and no two rules share a name', () => {
  assert.ok(RULES.length >= 200, `${RULES.length} rules`)
  assert.equal(new Set(RULES.map((r) => r.name)).size, RULES.length)
  for (const r of RULES) assert.match(r.section, /^\d+(?:\.\d+)*$/, r.name)
  // The one rule whose refused-looking call is accepted: a dispatch's usage scope holds only its layout's groups.
  assert.deepEqual(RULES.filter((r) => r.expect === '').map((r) => r.name), ['dispatch: only the groups the pipeline layout names are in its usage scope'])
  // Where Chromium departs from the specification, the fake is the stricter.
  assert.deepEqual(RULES.filter((r) => r.chromium !== undefined).map((r) => [r.name, r.chromium]), [
    ['mapAsync: not while a map is pending', 'reject:OperationError'],
    ['draw: a group of the pipeline layout is set even where its layout is empty', ''],
  ])
})

test('a case rebuilt from its source sees no binding of this file, as in the browser', () => {
  const outer = 1
  assert.throws(() => fromSource(() => outer)(), ReferenceError)
  assert.equal(fromSource((n: number) => n + 1)(1), 2)
})

for (const b of BYTES) {
  test(`bytes: ${b.name}`, async () => {
    assert.deepEqual(await bytesOnFake(b.run), b.expect)
  })
}

// ---------------------------------------------------------------------------------------------------------------
// What a test of the back end controls and reads

/** A fresh fake and its kit. */
function fresh(options: FakeGpuOptions = {}): { gpu: FakeGpu; k: Kit } {
  const gpu = createFakeGpu(options)
  return { gpu, k: makeKit(gpu.device, FLAGS) }
}

test('the device has WebGPU\'s default limits, its features and its adapter info; options change them', () => {
  const { gpu } = fresh()
  assert.deepEqual({ ...gpu.device.limits }, { ...DEFAULT_LIMITS })
  assert.equal(gpu.device.limits.maxUniformBuffersPerShaderStage, 12)
  assert.equal(gpu.device.features.size, 0)
  const tuned = createFakeGpu({ limits: { maxBindGroups: 2 }, features: ['float32-filterable'], info: { vendor: 'acme', isFallbackAdapter: true } })
  assert.equal(tuned.device.limits.maxBindGroups, 2)
  assert.ok(tuned.device.features.has('float32-filterable'))
  const info = (tuned.device as unknown as { adapterInfo: GPUAdapterInfo }).adapterInfo
  assert.equal(info.vendor, 'acme')
  assert.equal(info.isFallbackAdapter, true)
})

test('a tighter limit and an enabled feature move the rules with them', async () => {
  const run = (k: Kit) => k.layout([k.bgl([]), k.bgl([]), k.bgl([])])
  assert.equal(await outcomeOnFake(run, true, false, { limits: { maxBindGroups: 2 } }), 'validation')
  const filter = (k: Kit) => k.group(k.bgl([{ binding: 0, visibility: 2, texture: { sampleType: 'float' } }]), [k.tex(4, 4, 'r32float', k.TU.TEXTURE_BINDING).createView()])
  assert.equal(await outcomeOnFake(filter, true), 'validation')
  assert.equal(await outcomeOnFake(filter, true, false, { features: ['float32-filterable'] }), '')
  const blend = (k: Kit) => k.render({ targets: [{ format: 'r32float', blend: { color: {}, alpha: {} } }] })
  assert.equal(await outcomeOnFake(blend, true), 'validation')
  assert.equal(await outcomeOnFake(blend, true, false, { features: ['float32-blendable'] }), '')
  const unclipped = (k: Kit) => k.render({ unclipped: true })
  assert.equal(await outcomeOnFake(unclipped, true, false, { features: ['depth-clip-control'] }), '')
})

test('promises settle only on flush(), in the order they were made; hold() keeps a kind back until release()', async () => {
  const { gpu, k } = fresh()
  const order: string[] = []
  const b = k.buf(16, k.BU.MAP_READ | k.BU.COPY_DST)
  void b.mapAsync(k.MM.READ).then(() => order.push('map'))
  void k.queue.onSubmittedWorkDone().then(() => order.push('done'))
  void k.device.createComputePipelineAsync(k.computeDesc('@compute @workgroup_size(1) fn main() {}')).then(() => order.push('pipeline'))
  for (let i = 0; i < 16; i++) await Promise.resolve()
  assert.deepEqual(order, [], 'nothing settles before flush()')
  assert.equal(b.mapState, 'pending')
  assert.equal(gpu.pendingCount(), 3)
  gpu.hold('pipeline')
  await gpu.flush()
  assert.deepEqual(order, ['map', 'done'])
  assert.equal(b.mapState, 'mapped')
  assert.equal(gpu.pendingCount('pipeline'), 1)
  gpu.release('pipeline')
  await gpu.flush()
  assert.deepEqual(order, ['map', 'done', 'pipeline'])
})

test('failNext() fails the next pipeline, map or popErrorScope as a browser would', async () => {
  const { gpu, k } = fresh()
  gpu.failNext('pipeline')
  gpu.failNext('map')
  gpu.failNext('scope')
  const pipeline = k.device.createComputePipelineAsync(k.computeDesc('@compute @workgroup_size(1) fn main() {}'))
  const map = k.buf(16, k.BU.MAP_READ | k.BU.COPY_DST).mapAsync(k.MM.READ)
  k.device.pushErrorScope('validation')
  const scope = k.device.popErrorScope()
  const settled = Promise.allSettled([pipeline, map, scope])
  await gpu.flush()
  const [p, m, s] = await settled
  assert.ok(p.status === 'rejected' && p.reason instanceof FakePipelineError && p.reason.reason === 'internal' && p.reason.name === 'GPUPipelineError')
  assert.ok(m.status === 'rejected' && (m.reason as DOMException).name === 'OperationError')
  assert.ok(s.status === 'rejected' && (s.reason as DOMException).name === 'OperationError')
  // Each failure is used once.
  const again = k.device.createComputePipelineAsync(k.computeDesc('@compute @workgroup_size(1) fn main() {}'))
  await gpu.flush()
  await again
})

test('lose(): device.lost settles with the reason; nothing raises an error after; maps abort; pipelines resolve; scopes give null', async () => {
  const { gpu, k } = fresh()
  const map = k.buf(16, k.BU.MAP_READ | k.BU.COPY_DST).mapAsync(k.MM.READ)
  k.device.pushErrorScope('validation')
  gpu.lose('unknown', 'the GPU process went away')
  k.buf(4, 0)
  const scope = k.device.popErrorScope()
  const pipeline = k.device.createRenderPipelineAsync(k.renderDesc({ samples: 2 }))
  const settled = Promise.allSettled([map, scope, pipeline, k.device.lost])
  await gpu.flush()
  const [m, s, p, lost] = await settled
  assert.ok(m.status === 'rejected' && (m.reason as DOMException).name === 'AbortError')
  assert.deepEqual(s, { status: 'fulfilled', value: null })
  assert.equal(p.status, 'fulfilled', 'a lost device resolves pipeline creation, with an invalid pipeline')
  assert.deepEqual(lost, { status: 'fulfilled', value: { reason: 'unknown', message: 'the GPU process went away' } })
  assert.deepEqual(gpu.errors, [])
  assert.deepEqual(gpu.uncaptured, [])
})

test('device.destroy() unmaps every buffer, detaching its ranges, and loses the device with the reason "destroyed"', async () => {
  const { gpu, k } = fresh()
  const b = k.device.createBuffer({ size: 16, usage: k.BU.COPY_SRC, mappedAtCreation: true })
  const range = b.getMappedRange()
  k.device.destroy()
  assert.equal(range.byteLength, 0)
  assert.equal(b.mapState, 'unmapped')
  assert.throws(() => b.getMappedRange(), { name: 'OperationError' })
  const lost = k.device.lost
  await gpu.flush()
  assert.equal((await lost).reason, 'destroyed')
})

test('every call records the error-scope depth it was made at, and unscoped() lists those made outside a trio', () => {
  const { gpu, k } = fresh()
  k.buf(16, k.BU.COPY_DST)
  for (const f of ['validation', 'out-of-memory', 'internal'] as const) k.device.pushErrorScope(f)
  const b = k.buf(16, k.BU.COPY_DST)
  k.submit((e) => e.clearBuffer(b))
  void k.device.popErrorScope()
  assert.deepEqual(gpu.unscoped().map((c) => c.method), ['device.createBuffer'])
  assert.deepEqual(gpu.calls.filter((c) => c.depth === 3).map((c) => c.method), ['device.pushErrorScope', 'device.createBuffer', 'device.createCommandEncoder', 'encoder.clearBuffer', 'encoder.finish', 'queue.submit', 'device.popErrorScope'])
})

test('raiseOn() makes the next call of a method raise an error of the type given', async () => {
  const { gpu, k } = fresh()
  gpu.raiseOn('queue.submit', 'out-of-memory', 'no room')
  k.device.pushErrorScope('out-of-memory')
  k.submit(() => {})
  const popped = k.device.popErrorScope()
  await gpu.flush()
  assert.equal((await popped)?.message, 'no room')
  assert.deepEqual(gpu.errors, [{ type: 'out-of-memory', message: 'no room', captured: true }])
})

test('an error no scope catches is uncaptured: the uncapturederror listeners and onuncapturederror hear it', () => {
  const { gpu, k } = fresh()
  const heard: string[] = []
  const listener = (e: { error: { message: string } }) => heard.push(`listener: ${e.error.message}`)
  k.device.addEventListener('uncapturederror', listener as unknown as EventListener)
  k.device.onuncapturederror = (e) => { heard.push(`handler: ${e.error.message}`) }
  k.buf(4, 0)
  assert.equal(gpu.uncaptured.length, 1)
  assert.ok(gpu.uncaptured[0] instanceof FakeValidationError)
  assert.deepEqual(heard, ['listener: buffer usage is 0', 'handler: buffer usage is 0'])
  k.device.removeEventListener('uncapturederror', listener as unknown as EventListener)
  k.buf(4, 0)
  assert.equal(heard.length, 3)
})

test('getCompilationInfo() gives the messages of a module the fake cannot read, and none for one it can', async () => {
  const { gpu, k } = fresh()
  k.device.pushErrorScope('validation')
  const bad = k.module('fn main( {').getCompilationInfo()
  const good = k.module(k.STORAGE_CS).getCompilationInfo()
  void k.device.popErrorScope()
  await gpu.flush()
  const messages = (await bad).messages
  assert.equal(messages.length, 1)
  assert.equal(messages[0].type, 'error')
  assert.deepEqual((await good).messages, [])
})

test('draws and dispatches are recorded with their state, never run; indirect arguments are read when the queue runs them', async () => {
  const { gpu, k } = fresh()
  const pl = k.compute('@compute @workgroup_size(1) fn main() {}')
  const args = k.buf(32, k.BU.INDIRECT | k.BU.COPY_DST)
  const rp = k.render()
  const cb = k.encode((e) => {
    const c = e.beginComputePass()
    c.setPipeline(pl)
    c.dispatchWorkgroups(2, 3, 4)
    c.dispatchWorkgroupsIndirect(args, 0)
    c.end()
    const p = k.pass(e, [k.view()])
    p.setPipeline(rp)
    p.draw(3, 2, 1, 0)
    p.drawIndirect(args, 16)
    p.end()
  })
  k.queue.writeBuffer(args, 0, new Uint32Array([5, 6, 7, 0, 3, 1, 0, 9]))
  k.queue.submit([cb])
  const ops = gpu.executed.map((x) => [x.op, [...x.args], x.skipped ?? false])
  assert.deepEqual(ops, [
    ['writeBuffer', [0, 32], false],
    ['dispatch', [2, 3, 4], false],
    ['dispatchIndirect', [5, 6, 7], false],
    ['beginRenderPass', [1], false],
    ['draw', [3, 2, 1, 0], false],
    ['drawIndirect', [3, 1, 0, 9], true],
    ['endRenderPass', [], false],
  ])
  assert.equal(gpu.executed[1].pipeline, pl)
  assert.equal(gpu.submits, 1)
  // With indirect-first-instance, a first instance other than 0 is drawn.
  const { gpu: g2, k: k2 } = fresh({ features: ['indirect-first-instance'] })
  const a2 = k2.buf(16, k2.BU.INDIRECT | k2.BU.COPY_DST)
  k2.queue.writeBuffer(a2, 0, new Uint32Array([3, 1, 0, 9]))
  const rp2 = k2.render()
  k2.submit((e) => {
    const p = k2.pass(e, [k2.view()])
    p.setPipeline(rp2)
    p.drawIndirect(a2, 0)
    p.end()
  })
  assert.equal(g2.executed.find((x) => x.op === 'drawIndirect')?.skipped, false)
})

test('the queue runs nothing for an indirect dispatch with a count past the limit; runDispatch() stands in for the shader of each dispatch it runs', () => {
  const { gpu, k } = fresh()
  const layout = k.bgl([{ binding: 0, visibility: k.SS.COMPUTE, buffer: { type: 'storage', hasDynamicOffset: true } }])
  const pl = k.compute(k.STORAGE_CS, [layout])
  const data = k.buf(512, k.BU.STORAGE | k.BU.COPY_SRC)
  const g = k.group(layout, [{ buffer: data, offset: 0, size: 16 }])
  const args = k.buf(32, k.BU.INDIRECT | k.BU.COPY_DST)
  const max = DEFAULT_LIMITS.maxComputeWorkgroupsPerDimension
  k.queue.writeBuffer(args, 0, new Uint32Array([1, max + 1, 1, 0, 2, 1, max, 0]))
  const seen: unknown[] = []
  gpu.runDispatch = (d) => {
    const bytes = d.bytes(0, 0)
    assert.ok(bytes !== null)
    bytes[0]++
    seen.push([d.pipeline === pl, [...d.counts], bytes.byteOffset, bytes.length, d.bytes(0, 1), d.bytes(1, 0)])
  }
  k.submit((e) => {
    const c = e.beginComputePass()
    c.setPipeline(pl)
    c.setBindGroup(0, g, [256])
    c.dispatchWorkgroupsIndirect(args, 0)
    c.dispatchWorkgroupsIndirect(args, 16)
    c.setBindGroup(0, g, [0])
    c.dispatchWorkgroups(3)
    c.end()
  })
  assert.deepEqual(gpu.executed.filter((x) => x.op.startsWith('dispatch')).map((x) => [x.op, [...x.args], x.skipped ?? false]), [
    ['dispatchIndirect', [1, max + 1, 1], true],
    ['dispatchIndirect', [2, 1, max], false],
    ['dispatch', [3, 1, 1], false],
  ])
  assert.deepEqual(seen, [[true, [2, 1, max], 256, 16, null, null], [true, [3, 1, 1], 0, 16, null, null]])
  assert.deepEqual([gpu.bufferBytes(data)[0], gpu.bufferBytes(data)[256]], [1, 1])
})

test('a draw is recorded with the pass state it sees: vertex and index bindings with their offsets, viewport, scissor and blend constant', () => {
  const { gpu, k } = fresh()
  const rp = k.render({ code: k.VS_IN, buffers: [{ arrayStride: 8, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x2' }] }] })
  const vb = k.buf(256, k.BU.VERTEX)
  const ib = k.buf(64, k.BU.INDEX)
  k.submit((e) => {
    const p = k.pass(e, [k.view('rgba8unorm', 8, 4)])
    p.setPipeline(rp)
    p.setVertexBuffer(0, vb, 64)
    p.setIndexBuffer(ib, 'uint32', 8)
    p.draw(3)
    p.setViewport(1, 2, 4, 2, 0.25, 0.75)
    p.setScissorRect(3, 1, 2, 2)
    p.setBlendConstant({ r: 0.5, g: 0.25, b: 0.125, a: 1 })
    p.setVertexBuffer(0, vb, 128, 64)
    p.setIndexBuffer(ib, 'uint16', 2)
    p.drawIndexed(3, 1, 0, 0, 0)
    p.end()
  })
  const draws = gpu.executed.filter((x) => x.op === 'draw' || x.op === 'drawIndexed')
  assert.deepEqual(draws.map((d) => [d.vertex?.map((v) => [v.slot, v.offset, v.size]), d.index === null || d.index === undefined ? null : [d.index.format, d.index.offset, d.index.size]]), [
    [[[0, 64, 192]], ['uint32', 8, 56]],
    [[[0, 128, 64]], ['uint16', 2, 62]],
  ])
  assert.deepEqual(draws.map((d) => [d.viewport, d.scissor, d.blend]), [
    [[0, 0, 8, 4, 0, 1], [0, 0, 8, 4], [0, 0, 0, 0]],
    [[1, 2, 4, 2, 0.25, 0.75], [3, 1, 2, 2], [0.5, 0.25, 0.125, 1]],
  ])
})

test('a refused submit runs nothing and spends its command buffers', () => {
  const { gpu, k } = fresh()
  const b = k.buf(16, k.BU.COPY_DST | k.BU.COPY_SRC)
  k.queue.writeBuffer(b, 0, new Uint8Array(16).fill(7))
  const good = k.encode((e) => e.clearBuffer(b))
  k.device.pushErrorScope('validation')
  const bad = k.encode((e) => e.clearBuffer(k.buf(16, k.BU.COPY_SRC)))
  k.queue.submit([good, bad])
  void k.device.popErrorScope()
  assert.equal(gpu.uncaptured.length, 0)
  assert.deepEqual([...gpu.bufferBytes(b)], new Array(16).fill(7), 'the valid buffer of a refused submit did not run')
  assert.equal(gpu.submits, 0)
  k.queue.submit([good])
  assert.equal(gpu.uncaptured.length, 1, 'a command buffer of a refused submit is spent')
})

test('bufferBytes() and textureBytes() are the live bytes', () => {
  const { gpu, k } = fresh()
  const b = k.buf(8, k.BU.COPY_DST)
  k.queue.writeBuffer(b, 0, new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]))
  assert.deepEqual([...gpu.bufferBytes(b)], [1, 2, 3, 4, 5, 6, 7, 8])
  const t = k.tex(2, 1, 'r8unorm', k.TU.COPY_DST, { layers: 2 })
  k.queue.writeTexture({ texture: t, origin: [0, 0, 1] }, new Uint8Array([9, 10]), {}, [2, 1])
  assert.deepEqual([...gpu.textureBytes(t, 0, 1)], [9, 10])
  assert.deepEqual([...gpu.textureBytes(t, 0, 0)], [0, 0])
})

test('installFakeGlobals() adds the WebGPU namespaces Node lacks, and takes back exactly those', () => {
  const g = globalThis as Record<string, unknown>
  const before = 'GPUBufferUsage' in g
  const restore = installFakeGlobals()
  assert.equal((g.GPUBufferUsage as typeof BUFFER_USAGE).STORAGE, 0x80)
  assert.equal((g.GPUMapMode as typeof MAP_MODE).READ, 1)
  assert.equal(g.GPUPipelineError, FakePipelineError)
  restore()
  assert.equal('GPUBufferUsage' in g, before)
  assert.equal('GPUPipelineError' in g, false)
})
