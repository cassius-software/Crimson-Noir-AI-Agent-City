// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? Nightglass's WebGPU back end must never make a call WebGPU refuses: the core refuses
 * first, and any WebGPU error loses the Nightglass device on purpose (design §1, §13). Node has no GPU, so this is a
 * strict fake of exactly the WebGPU objects and calls the back end makes: the device and its limits, the queue
 * (submit, writeBuffer, writeTexture, onSubmittedWorkDone), buffers (mapAsync, getMappedRange, unmap), textures and
 * views, samplers, bind group layouts, bind groups, pipeline layouts, shader modules (getCompilationInfo), compute and
 * render pipelines made async, command encoders, render and compute passes, copies, clearBuffer, error scopes,
 * device.lost and destroy. Every validation rule of the WebGPU specification (https://www.w3.org/TR/webgpu/) that the
 * back end could plausibly break is implemented, with the section beside it, and refused as WebGPU refuses it: a
 * validation error into the innermost matching error scope (or an uncaptured error), or an exception or rejection
 * where WebGPU throws or rejects. A shader's bindings, entry points and interfaces are read from its WGSL
 * declarations (a reflection of the module-scope subset the lowering prints), so minimum binding sizes, layout
 * matches and stage interfaces are checked as WebGPU checks them.
 * Buffers and textures keep real bytes: writes, copies, clears, render-pass loads and stores, and mapAsync run against
 * them, so uploads and readbacks can be checked byte for byte. Draws and dispatches are recorded, never run by the
 * fake itself (an indirect one that WebGPU's queue skips is recorded as skipped); a test that knows what a compute
 * shader does can stand in for it through runDispatch, which the queue calls for each dispatch it runs, with the live
 * bytes of the buffers the dispatch has bound.
 * Promises (pipelines, mapAsync, onSubmittedWorkDone, popErrorScope, getCompilationInfo, device.lost) settle only on
 * flush(), in the order they were made, and can be held, failed, or overtaken by a loss. Every call records the
 * error-scope depth it was made at, so a test can assert that the back end scoped every call (design E7).
 * Node only (the back end's tests; hence .node.ts): nothing in the page imports it. nightglassFake.test.ts holds one
 * refusing test per rule, and the same calls were run in Chromium's own WebGPU to confirm each verdict.
 * What breaks if it is removed? nightglassFake.test.ts, and the back end's tests, which prove on this fake that no
 * call the back end makes is refused, that its bytes match the reference renderer's and that every loss path is
 * handled. Without it nothing in Node could tell that a back-end change breaks a WebGPU rule; the first sign would be
 * a lost device in the browser check, or on a phone.
 */

// ---------------------------------------------------------------------------------------------------------------
// Flags, limits and formats

/** GPUBufferUsage (WebGPU §5.1.2). */
export const BUFFER_USAGE = Object.freeze({ MAP_READ: 0x1, MAP_WRITE: 0x2, COPY_SRC: 0x4, COPY_DST: 0x8, INDEX: 0x10, VERTEX: 0x20, UNIFORM: 0x40, STORAGE: 0x80, INDIRECT: 0x100, QUERY_RESOLVE: 0x200 })
/** GPUTextureUsage (WebGPU §6.1.2). */
export const TEXTURE_USAGE = Object.freeze({ COPY_SRC: 0x1, COPY_DST: 0x2, TEXTURE_BINDING: 0x4, STORAGE_BINDING: 0x8, RENDER_ATTACHMENT: 0x10 })
/** GPUShaderStage (WebGPU §8.1). */
export const SHADER_STAGE = Object.freeze({ VERTEX: 0x1, FRAGMENT: 0x2, COMPUTE: 0x4 })
/** GPUMapMode (WebGPU §5.2). */
export const MAP_MODE = Object.freeze({ READ: 0x1, WRITE: 0x2 })

/** WebGPU's default limits (WebGPU §3.6.2), which a device asked for with no required limits gets. */
export const DEFAULT_LIMITS = Object.freeze({
  maxTextureDimension1D: 8192, maxTextureDimension2D: 8192, maxTextureDimension3D: 2048, maxTextureArrayLayers: 256,
  maxBindGroups: 4, maxBindGroupsPlusVertexBuffers: 24, maxBindingsPerBindGroup: 1000,
  maxDynamicUniformBuffersPerPipelineLayout: 8, maxDynamicStorageBuffersPerPipelineLayout: 4,
  maxSampledTexturesPerShaderStage: 16, maxSamplersPerShaderStage: 16, maxStorageBuffersPerShaderStage: 8,
  maxStorageTexturesPerShaderStage: 4, maxUniformBuffersPerShaderStage: 12,
  maxUniformBufferBindingSize: 65536, maxStorageBufferBindingSize: 134217728,
  minUniformBufferOffsetAlignment: 256, minStorageBufferOffsetAlignment: 256,
  maxVertexBuffers: 8, maxBufferSize: 268435456, maxVertexAttributes: 16, maxVertexBufferArrayStride: 2048,
  maxInterStageShaderVariables: 16, maxColorAttachments: 8, maxColorAttachmentBytesPerSample: 32,
  maxComputeWorkgroupStorageSize: 16384, maxComputeInvocationsPerWorkgroup: 256,
  maxComputeWorkgroupSizeX: 256, maxComputeWorkgroupSizeY: 256, maxComputeWorkgroupSizeZ: 64,
  maxComputeWorkgroupsPerDimension: 65535,
})
export type FakeLimits = { readonly [K in keyof typeof DEFAULT_LIMITS]: number }

/** What a texture format allows (WebGPU §26.1 Texture Format Capabilities), for the formats the core maps onto. */
interface Caps {
  readonly bytes: number // texel block copy footprint
  readonly kind: 'float' | 'uint' | 'sint' | 'depth'
  readonly channels: number
  readonly render: boolean
  readonly blend: boolean
  readonly ms: boolean // multisampling
  readonly resolve: boolean
  readonly storage: boolean // "write-only" and "read-only" storage in core
  readonly filter: boolean // sample type "float" without a feature
  readonly f32: boolean // a 32-bit float format: float32-filterable and float32-blendable apply
  readonly cost: number // render target pixel byte cost
  readonly align: number // render target component alignment
  readonly copyDst: boolean
}
function caps(bytes: number, kind: Caps['kind'], channels: number, flags: string, cost: number, align: number): Caps {
  const has = (c: string) => flags.includes(c)
  return { bytes, kind, channels, render: has('R'), blend: has('B'), ms: has('M'), resolve: has('V'), storage: has('S'), filter: has('F'), f32: has('3'), cost, align, copyDst: has('D') }
}
// §26.1.1 Plain color formats (r32uint and r32sint have no multisampling; r32float has it, without resolve, on a core
// device) and §26.1.2 Depth-stencil formats (depth32float is no copy destination).
const FORMATS: Readonly<Record<string, Caps>> = {
  r8unorm: caps(1, 'float', 1, 'RBMVFD', 1, 1),
  rg8unorm: caps(2, 'float', 2, 'RBMVFD', 2, 1),
  rgba8unorm: caps(4, 'float', 4, 'RBMVSFD', 8, 1),
  'rgba8unorm-srgb': caps(4, 'float', 4, 'RBMVFD', 8, 1),
  bgra8unorm: caps(4, 'float', 4, 'RBMVFD', 8, 1),
  'bgra8unorm-srgb': caps(4, 'float', 4, 'RBMVFD', 8, 1),
  r16float: caps(2, 'float', 1, 'RBMVFD', 2, 2),
  rg16float: caps(4, 'float', 2, 'RBMVFD', 4, 2),
  rgba16float: caps(8, 'float', 4, 'RBMVSFD', 8, 2),
  r32float: caps(4, 'float', 1, 'RMSD3', 4, 4),
  rg32float: caps(8, 'float', 2, 'RSD3', 8, 4),
  rgba32float: caps(16, 'float', 4, 'RSD3', 16, 4),
  r32uint: caps(4, 'uint', 1, 'RSD', 4, 4),
  r32sint: caps(4, 'sint', 1, 'RSD', 4, 4),
  depth16unorm: caps(2, 'depth', 1, 'RMD', 0, 0),
  depth32float: caps(4, 'depth', 1, 'RM', 0, 0),
}
/** The texture formats the fake models. */
export const FAKE_FORMATS: readonly string[] = Object.freeze(Object.keys(FORMATS))

/** Vertex formats (WebGPU §10.3.7.1): bytes, the vertex data type's kind, components. */
const VERTEX_FORMATS: Readonly<Record<string, readonly [number, 'float' | 'uint' | 'sint', number]>> = {
  float32: [4, 'float', 1], float32x2: [8, 'float', 2], float32x3: [12, 'float', 3], float32x4: [16, 'float', 4],
  uint32: [4, 'uint', 1], uint32x2: [8, 'uint', 2], uint32x3: [12, 'uint', 3], uint32x4: [16, 'uint', 4],
  sint32: [4, 'sint', 1], sint32x2: [8, 'sint', 2], sint32x3: [12, 'sint', 3], sint32x4: [16, 'sint', 4],
  unorm8x4: [4, 'float', 4], uint8x4: [4, 'uint', 4], float16x2: [4, 'float', 2], float16x4: [8, 'float', 4],
}

const roundUp = (a: number, n: number): number => Math.ceil(n / a) * a

/** A GPUExtent3D as [width, height, depthOrArrayLayers]; a wrong shape throws a TypeError ("validate GPUExtent3D shape"). */
function extent3(e: GPUExtent3D): [number, number, number] {
  if (typeof (e as Iterable<number>)[Symbol.iterator] === 'function') {
    const a = [...(e as Iterable<number>)]
    if (a.length < 1 || a.length > 3) throw new TypeError('a GPUExtent3D sequence holds 1 to 3 numbers')
    return [a[0], a[1] ?? 1, a[2] ?? 1]
  }
  const d = e as GPUExtent3DDict
  return [d.width, d.height ?? 1, d.depthOrArrayLayers ?? 1]
}
function origin3(o: GPUOrigin3D | undefined): [number, number, number] {
  if (o === undefined) return [0, 0, 0]
  if (typeof (o as Iterable<number>)[Symbol.iterator] === 'function') {
    const a = [...(o as Iterable<number>)]
    if (a.length > 3) throw new TypeError('a GPUOrigin3D sequence holds at most 3 numbers')
    return [a[0] ?? 0, a[1] ?? 0, a[2] ?? 0]
  }
  const d = o as GPUOrigin3DDict
  return [d.x ?? 0, d.y ?? 0, d.z ?? 0]
}

/** Collects the first unmet requirement of a "validusage" list. */
class Need {
  failed: string | null = null
  ok(cond: boolean, message: string): boolean {
    if (!cond && this.failed === null) this.failed = message
    return cond
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Errors and promises

/** GPUError (WebGPU §22.2) and its kinds. */
export class FakeGpuError {
  readonly message: string
  constructor(message: string) { this.message = message }
}
export class FakeValidationError extends FakeGpuError {}
export class FakeOutOfMemoryError extends FakeGpuError {}
export class FakeInternalError extends FakeGpuError {}
/** GPUPipelineError (WebGPU §10.1): the rejection of createRenderPipelineAsync and createComputePipelineAsync. */
export class FakePipelineError extends DOMException {
  readonly reason: 'validation' | 'internal'
  constructor(message: string, init: { reason: 'validation' | 'internal' }) {
    super(message, 'GPUPipelineError')
    this.reason = init.reason
  }
}

export type FakeErrorType = 'validation' | 'out-of-memory' | 'internal'
/** The promises the fake settles on flush(). */
export type FakeKind = 'pipeline' | 'map' | 'done' | 'scope' | 'compilation' | 'lost'
export interface FakeCall { readonly method: string; readonly depth: number }
export interface FakeErrorRecord { readonly type: FakeErrorType; readonly message: string; readonly captured: boolean }
/** One queue-timeline operation, in the order the queue ran it. Draws and dispatches are recorded, not run (see runDispatch). */
export interface FakeExecuted {
  readonly op: string
  readonly args: readonly number[]
  readonly pipeline?: unknown
  readonly groups?: readonly unknown[]
  /** A draw's vertex buffers by slot, and its index buffer, as set (with their offsets and sizes). */
  readonly vertex?: readonly { readonly slot: number; readonly buffer: unknown; readonly offset: number; readonly size: number }[]
  readonly index?: { readonly buffer: unknown; readonly format: GPUIndexFormat; readonly offset: number; readonly size: number } | null
  /** The viewport [x, y, width, height, minDepth, maxDepth], scissor [x, y, width, height] and blend constant a draw sees. */
  readonly viewport?: readonly number[]
  readonly scissor?: readonly number[]
  readonly blend?: readonly number[]
  /**
   * The queue ran nothing for it (WebGPU's queue-timeline steps): an indirect draw with a first instance other than 0
   * on a device without indirect-first-instance, or an indirect dispatch with a count past
   * maxComputeWorkgroupsPerDimension.
   */
  readonly skipped?: boolean
}
/** A dispatch the queue runs, as runDispatch() sees it. */
export interface FakeDispatch {
  readonly pipeline: unknown
  /** The workgroup counts along x, y and z (read from the indirect buffer, for an indirect dispatch). */
  readonly counts: readonly number[]
  /** The live bytes one buffer binding of the dispatch covers (its dynamic offset applied), or null where none is bound. */
  bytes(group: number, binding: number): Uint8Array | null
}
export interface FakeGpuOptions {
  readonly limits?: Partial<FakeLimits>
  readonly features?: readonly string[]
  readonly info?: Partial<{ vendor: string; architecture: string; device: string; description: string; isFallbackAdapter: boolean }>
  readonly label?: string
}

const opError = (message: string) => new DOMException(message, 'OperationError')
const abortError = (message: string) => new DOMException(message, 'AbortError')

// ---------------------------------------------------------------------------------------------------------------
// WGSL reflection: the module-scope declarations a pipeline is validated against

type WType =
  | { readonly t: 'scalar'; readonly name: string }
  | { readonly t: 'vec'; readonly n: number; readonly el: WType }
  | { readonly t: 'mat'; readonly c: number; readonly r: number; readonly el: WType }
  | { readonly t: 'array'; readonly el: WType; readonly n: number | null }
  | { readonly t: 'atomic'; readonly el: WType }
  | { readonly t: 'struct'; readonly name: string }
  | { readonly t: 'texture'; readonly name: string; readonly args: readonly string[] }
  | { readonly t: 'sampler'; readonly comparison: boolean }
  | { readonly t: 'unknown'; readonly name: string }
interface TNode { readonly name: string; readonly args: readonly TNode[] }
type Attrs = ReadonlyMap<string, readonly string[]>
interface WMember { readonly name: string; readonly attrs: Attrs; readonly type: TNode }
interface WResource { readonly group: number; readonly binding: number; readonly name: string; readonly space: string; readonly access: string | null; readonly type: TNode }
interface WFunction { readonly name: string; readonly attrs: Attrs; readonly params: readonly WMember[]; readonly ret: { readonly attrs: Attrs; readonly type: TNode } | null; readonly body: readonly string[] }
/** A stage input or output at a location. */
interface Io { readonly loc: number; readonly kind: string; readonly comps: number; readonly interp: string }
interface Entry {
  readonly stage: 'vertex' | 'fragment' | 'compute'
  readonly name: string
  readonly inputs: readonly Io[]
  readonly outputs: readonly Io[]
  readonly builtinsIn: ReadonlySet<string>
  readonly builtinsOut: ReadonlySet<string>
  readonly workgroup: readonly [number, number, number]
  /** Identifiers of every function the entry point reaches: a resource named here is statically used. */
  readonly idents: ReadonlySet<string>
  /** (texture, sampler) identifier pairs passed together to a texture builtin. */
  readonly pairs: readonly (readonly [string, string])[]
}
interface Reflection {
  readonly resources: readonly WResource[]
  readonly entries: readonly Entry[]
  readonly errors: readonly string[]
  layoutOf(type: TNode, space: string, errors: string[]): { size: number; align: number }
  typeOf(type: TNode): WType
}

function stripComments(src: string): string {
  let out = ''
  let depth = 0
  for (let i = 0; i < src.length;) {
    if (depth === 0 && src.startsWith('//', i)) {
      const end = src.indexOf('\n', i)
      i = end < 0 ? src.length : end
    } else if (src.startsWith('/*', i)) { depth++; i += 2 }
    else if (depth > 0 && src.startsWith('*/', i)) { depth--; i += 2; out += ' ' }
    else { if (depth === 0) out += src[i]; i++ }
  }
  return out
}

const TOKEN = /\s+|(0[xX][0-9a-fA-F]+[iu]?|[0-9]+\.[0-9]*(?:[eE][+-]?[0-9]+)?[fh]?|\.[0-9]+(?:[eE][+-]?[0-9]+)?[fh]?|[0-9]+(?:[eE][+-]?[0-9]+)?[iufh]?|[A-Za-z_][A-Za-z0-9_]*|->|&&|\|\||==|!=|<=|>=|[-+*/%&|^!~=<>()[\]{},;:.@])/y

function tokenize(src: string): string[] {
  const out: string[] = []
  TOKEN.lastIndex = 0
  while (TOKEN.lastIndex < src.length) {
    const at = TOKEN.lastIndex
    const m = TOKEN.exec(src)
    if (!m) throw new Error(`unexpected character '${src[at]}'`)
    if (m[1] !== undefined) out.push(m[1])
  }
  return out
}

const literal = (s: string): number | null => (/^(?:0[xX][0-9a-fA-F]+|[0-9]+)[iu]?$/.test(s) ? Number.parseInt(s.replace(/[iu]$/, ''), s.startsWith('0x') || s.startsWith('0X') ? 16 : 10) : null)

/** Reads the module-scope declarations of a WGSL module: structs, aliases, constants, resources and functions. */
function reflect(code: string): Reflection {
  const errors: string[] = []
  const structs = new Map<string, WMember[]>()
  const aliases = new Map<string, TNode>()
  const consts = new Map<string, number>()
  const resources: WResource[] = []
  const functions = new Map<string, WFunction>()
  let t: string[] = []
  let i = 0
  const peek = () => t[i]
  const next = () => {
    if (i >= t.length) throw new Error('unexpected end of the module')
    return t[i++]
  }
  const expect = (tok: string) => {
    const got = next()
    if (got !== tok) throw new Error(`expected '${tok}', found '${got}'`)
  }
  const attrs = (): Map<string, string[]> => {
    const out = new Map<string, string[]>()
    while (peek() === '@') {
      next()
      const name = next()
      const args: string[] = []
      if (peek() === '(') {
        next()
        let depth = 0
        let cur = ''
        for (;;) {
          const tok = next()
          if (tok === '(') depth++
          if (tok === ')' && depth-- === 0) break
          if (tok === ',' && depth === 0) { args.push(cur); cur = ''; continue }
          cur += tok
        }
        if (cur !== '') args.push(cur)
      }
      out.set(name, args)
    }
    return out
  }
  const typeNode = (): TNode => {
    const name = next()
    const args: TNode[] = []
    if (peek() === '<') {
      next()
      while (peek() !== '>') {
        args.push(typeNode())
        if (peek() === ',') next()
      }
      next()
    }
    return { name, args }
  }
  const skipTo = (end: string) => {
    let depth = 0
    for (;;) {
      const tok = next()
      if (tok === '(' || tok === '{' || tok === '[') depth++
      if (tok === ')' || tok === '}' || tok === ']') depth--
      if (tok === end && depth <= 0) return
    }
  }
  try {
    t = tokenize(stripComments(code))
    while (i < t.length) {
      if (peek() === ';') { next(); continue }
      const at = attrs()
      const kw = next()
      if (kw === 'enable' || kw === 'requires' || kw === 'diagnostic' || kw === 'const_assert') skipTo(';')
      else if (kw === 'struct') {
        const name = next()
        expect('{')
        const members: WMember[] = []
        while (peek() !== '}') {
          const a = attrs()
          const n = next()
          expect(':')
          members.push({ name: n, attrs: a, type: typeNode() })
          if (peek() === ',') next()
        }
        next()
        if (members.length === 0) throw new Error(`struct ${name} has no members`)
        structs.set(name, members)
      } else if (kw === 'alias') {
        const name = next()
        expect('=')
        aliases.set(name, typeNode())
        expect(';')
      } else if (kw === 'const' || kw === 'override') {
        const name = next()
        if (peek() === ':') { next(); typeNode() }
        if (peek() === '=') {
          next()
          const value: string[] = []
          while (peek() !== ';') value.push(next())
          const n = value.length === 1 ? literal(value[0]) : null
          if (n !== null) consts.set(name, n)
        }
        expect(';')
      } else if (kw === 'var') {
        let space = 'handle'
        let access: string | null = null
        if (peek() === '<') {
          next()
          space = next()
          if (peek() === ',') { next(); access = next() }
          expect('>')
        }
        const name = next()
        expect(':')
        const type = typeNode()
        if (peek() === '=') skipTo(';')
        else expect(';')
        const g = at.get('group')
        const b = at.get('binding')
        if (g && b) {
          const group = literal(g[0] ?? '')
          const binding = literal(b[0] ?? '')
          if (group === null || binding === null) throw new Error(`${name}: @group and @binding take integer literals here`)
          if (space !== 'uniform' && space !== 'storage' && space !== 'handle') throw new Error(`${name}: a resource in the ${space} address space`)
          resources.push({ group, binding, name, space, access: space === 'storage' ? (access ?? 'read') : access, type })
        }
      } else if (kw === 'fn') {
        const name = next()
        expect('(')
        const params: WMember[] = []
        while (peek() !== ')') {
          const a = attrs()
          const n = next()
          expect(':')
          params.push({ name: n, attrs: a, type: typeNode() })
          if (peek() === ',') next()
        }
        next()
        let ret: WFunction['ret'] = null
        if (peek() === '->') {
          next()
          const ra = attrs()
          ret = { attrs: ra, type: typeNode() }
        }
        expect('{')
        const body: string[] = []
        for (let depth = 1; ;) {
          const tok = next()
          if (tok === '{') depth++
          if (tok === '}' && --depth === 0) break
          body.push(tok)
        }
        functions.set(name, { name, attrs: at, params, ret, body })
      } else throw new Error(`unexpected '${kw}' at module scope`)
    }
  } catch (e) {
    errors.push((e as Error).message)
  }

  const typeOf = (n: TNode): WType => {
    const nm = n.name
    if (nm === 'f32' || nm === 'i32' || nm === 'u32' || nm === 'f16' || nm === 'bool') return { t: 'scalar', name: nm }
    let m = /^vec([234])$/.exec(nm)
    if (m && n.args[0]) return { t: 'vec', n: Number(m[1]), el: typeOf(n.args[0]) }
    m = /^vec([234])([fiuh])$/.exec(nm)
    if (m) return { t: 'vec', n: Number(m[1]), el: { t: 'scalar', name: { f: 'f32', i: 'i32', u: 'u32', h: 'f16' }[m[2] as 'f'] } }
    m = /^mat([234])x([234])([fh])?$/.exec(nm)
    if (m) return { t: 'mat', c: Number(m[1]), r: Number(m[2]), el: m[3] === 'h' || n.args[0]?.name === 'f16' ? { t: 'scalar', name: 'f16' } : { t: 'scalar', name: 'f32' } }
    if (nm === 'array' && n.args[0]) {
      const c = n.args[1]
      const count = c === undefined ? null : (literal(c.name) ?? consts.get(c.name) ?? -1)
      return { t: 'array', el: typeOf(n.args[0]), n: count }
    }
    if (nm === 'atomic' && n.args[0]) return { t: 'atomic', el: typeOf(n.args[0]) }
    if (nm === 'sampler' || nm === 'sampler_comparison') return { t: 'sampler', comparison: nm === 'sampler_comparison' }
    if (nm.startsWith('texture_')) return { t: 'texture', name: nm, args: n.args.map((a) => a.name) }
    const alias = aliases.get(nm)
    if (alias) return typeOf(alias)
    if (structs.has(nm)) return { t: 'struct', name: nm }
    return { t: 'unknown', name: nm }
  }

  // WGSL's memory layout (WGSL §14.4): AlignOf and SizeOf, a runtime-sized array counted as one element (the minimum
  // buffer binding size, WebGPU §10.1.2), and the uniform address space's extra constraints (WGSL §14.4.4).
  const layoutType = (ty: WType, space: string, errs: string[]): { size: number; align: number } => {
    switch (ty.t) {
      case 'scalar': return ty.name === 'f16' ? { size: 2, align: 2 } : ty.name === 'bool' ? (errs.push('bool is not host-shareable'), { size: 4, align: 4 }) : { size: 4, align: 4 }
      case 'atomic': return { size: 4, align: 4 }
      case 'vec': {
        const e = layoutType(ty.el, space, errs).size
        return { size: ty.n * e, align: (ty.n === 3 ? 4 : ty.n) * e }
      }
      case 'mat': {
        const col = layoutType({ t: 'vec', n: ty.r, el: ty.el }, space, errs)
        return { size: ty.c * roundUp(col.align, col.size), align: col.align }
      }
      case 'array': {
        const e = layoutType(ty.el, space, errs)
        const stride = roundUp(e.align, e.size)
        if (ty.n === -1) errs.push('an array count the fake cannot read')
        if (space === 'uniform' && ty.n === null) errs.push('a runtime-sized array in the uniform address space')
        if (space === 'uniform' && stride % 16 !== 0) errs.push(`an array in the uniform address space with a stride of ${stride}, not a multiple of 16`)
        return { size: Math.max(1, ty.n ?? 1) * stride, align: space === 'uniform' ? roundUp(16, e.align) : e.align }
      }
      case 'struct': {
        const members = structs.get(ty.name) ?? []
        let offset = 0
        let align = 1
        let prevStruct: { offset: number; size: number } | null = null
        for (const m of members) {
          const mt = typeOf(m.type)
          const ml = layoutType(mt, space, errs)
          const forced = m.attrs.get('align')?.[0]
          const memberAlign = forced !== undefined ? (literal(forced) ?? 1) : ml.align
          offset = roundUp(memberAlign, offset)
          if (space === 'uniform') {
            const required = mt.t === 'struct' || mt.t === 'array' ? roundUp(16, ml.align) : ml.align
            if (offset % required !== 0) errs.push(`${ty.name}.${m.name} sits at ${offset}, not a multiple of ${required} as the uniform address space asks`)
            if (prevStruct && offset - prevStruct.offset < roundUp(16, prevStruct.size)) errs.push(`${ty.name}.${m.name} follows a struct member too closely for the uniform address space`)
          }
          const forcedSize = m.attrs.get('size')?.[0]
          const size = forcedSize !== undefined ? (literal(forcedSize) ?? ml.size) : ml.size
          if (size < ml.size) errs.push(`${ty.name}.${m.name}: @size(${size}) is below its type's size ${ml.size}`)
          prevStruct = mt.t === 'struct' ? { offset, size: ml.size } : null
          offset += size
          align = Math.max(align, memberAlign)
        }
        return { size: roundUp(align, offset), align }
      }
      default:
        errs.push(`the fake cannot lay out ${ty.t === 'unknown' ? ty.name : ty.t}`)
        return { size: 0, align: 1 }
    }
  }
  const layoutOf = (type: TNode, space: string, errs: string[]) => layoutType(typeOf(type), space, errs)

  const kindOf = (ty: WType): [string, number] => ty.t === 'scalar' ? [ty.name, 1] : ty.t === 'vec' && ty.el.t === 'scalar' ? [ty.el.name, ty.n] : ['other', 0]
  const interpOf = (a: Attrs, kind: string): string => {
    const it = a.get('interpolate')
    if (!it) return kind === 'f32' || kind === 'f16' ? 'perspective,center' : 'flat'
    return it[0] === 'flat' ? 'flat' : `${it[0]},${it[1] ?? 'center'}`
  }
  const collectIo = (members: readonly { attrs: Attrs; type: TNode }[], ios: Io[], builtins: Set<string>) => {
    for (const m of members) {
      const ty = typeOf(m.type)
      if (ty.t === 'struct') { collectIo(structs.get(ty.name) ?? [], ios, builtins); continue }
      const b = m.attrs.get('builtin')
      if (b) { builtins.add(b[0]); continue }
      const loc = m.attrs.get('location')
      if (loc) {
        const [kind, comps] = kindOf(ty)
        ios.push({ loc: literal(loc[0]) ?? -1, kind, comps, interp: interpOf(m.attrs, kind) })
      }
    }
  }
  const resourceNames = new Set(resources.map((r) => r.name))
  const entries: Entry[] = []
  for (const f of functions.values()) {
    const stage = f.attrs.has('vertex') ? 'vertex' : f.attrs.has('fragment') ? 'fragment' : f.attrs.has('compute') ? 'compute' : null
    if (!stage) continue
    const inputs: Io[] = []
    const outputs: Io[] = []
    const builtinsIn = new Set<string>()
    const builtinsOut = new Set<string>()
    collectIo(f.params, inputs, builtinsIn)
    if (f.ret) collectIo([f.ret], outputs, builtinsOut)
    const wg = f.attrs.get('workgroup_size') ?? []
    const dim = (k: number) => (wg[k] === undefined ? 1 : (literal(wg[k]) ?? consts.get(wg[k]) ?? -1))
    const idents = new Set<string>()
    const pairs: [string, string][] = []
    const seen = new Set<string>()
    const stack = [f.name]
    while (stack.length > 0) {
      const g = functions.get(stack.pop() as string)
      if (!g || seen.has(g.name)) continue
      seen.add(g.name)
      for (let k = 0; k < g.body.length; k++) {
        const tok = g.body[k]
        idents.add(tok)
        if (functions.has(tok)) stack.push(tok)
        if ((tok.startsWith('textureSample') || tok.startsWith('textureGather')) && g.body[k + 1] === '(') {
          const args: string[] = []
          for (let j = k + 2, depth = 0; j < g.body.length; j++) {
            const a = g.body[j]
            if (a === '(') depth++
            if (a === ')' && depth-- === 0) break
            if (depth === 0 && resourceNames.has(a)) args.push(a)
          }
          for (let p = 0; p + 1 < args.length; p += 2) pairs.push([args[p], args[p + 1]])
        }
      }
    }
    entries.push({ stage, name: f.name, inputs, outputs, builtinsIn, builtinsOut, workgroup: [dim(0), dim(1), dim(2)], idents, pairs })
  }
  for (const r of resources) {
    const ty = typeOf(r.type)
    if (ty.t === 'unknown') errors.push(`${r.name}: unknown type '${ty.name}'`)
    if (r.space !== 'handle') layoutOf(r.type, r.space, errors)
  }
  return { resources, entries, errors, layoutOf, typeOf }
}

// ---------------------------------------------------------------------------------------------------------------
// Texel arithmetic for clears

function half(v: number): number {
  const f = new Float32Array([v])
  const x = new Uint32Array(f.buffer)[0]
  const sign = (x >>> 16) & 0x8000
  let e = (x >>> 23) & 0xff
  let m = x & 0x7fffff
  if (e === 0xff) return sign | 0x7c00 | (m ? 0x200 : 0)
  e = e - 127 + 15
  if (e >= 0x1f) return sign | 0x7c00
  if (e <= 0) {
    if (e < -10) return sign
    m |= 0x800000
    const shift = 14 - e
    let h = m >>> shift
    const rem = m & ((1 << shift) - 1)
    const mid = 1 << (shift - 1)
    if (rem > mid || (rem === mid && (h & 1))) h++
    return sign | h
  }
  let h = (e << 10) | (m >>> 13)
  const rem = m & 0x1fff
  if (rem > 0x1000 || (rem === 0x1000 && (h & 1))) h++
  return sign | h
}
const unorm8 = (v: number) => Math.round(Math.min(1, Math.max(0, Number.isNaN(v) ? 0 : v)) * 255)
const srgb = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055)

/** One texel of `format` holding the clear value `c` (rgba), as WebGPU converts it "to a texel value" (§3.12). */
function clearTexel(format: string, c: readonly number[]): Uint8Array {
  const caps = FORMATS[format]
  const out = new Uint8Array(caps.bytes)
  const dv = new DataView(out.buffer)
  const n = caps.channels
  if (format === 'depth16unorm') dv.setUint16(0, Math.round(Math.min(1, Math.max(0, c[0])) * 65535), true)
  else if (format === 'depth32float') dv.setFloat32(0, c[0], true)
  else if (caps.bytes === n) for (let k = 0; k < n; k++) out[k] = unorm8(format.endsWith('-srgb') && k < 3 ? srgb(c[k]) : c[k])
  else if (format === 'bgra8unorm' || format === 'bgra8unorm-srgb') { /* handled below */ }
  else if (caps.kind === 'uint') for (let k = 0; k < n; k++) dv.setUint32(4 * k, Math.min(0xffffffff, Math.max(0, Math.trunc(c[k]))), true)
  else if (caps.kind === 'sint') for (let k = 0; k < n; k++) dv.setInt32(4 * k, Math.min(0x7fffffff, Math.max(-0x80000000, Math.trunc(c[k]))), true)
  else if (caps.bytes === 2 * n) for (let k = 0; k < n; k++) dv.setUint16(2 * k, half(c[k]), true)
  else for (let k = 0; k < n; k++) dv.setFloat32(4 * k, c[k], true)
  if (format.startsWith('bgra8')) {
    const s = format.endsWith('-srgb')
    out[0] = unorm8(s ? srgb(c[2]) : c[2]); out[1] = unorm8(s ? srgb(c[1]) : c[1]); out[2] = unorm8(s ? srgb(c[0]) : c[0]); out[3] = unorm8(c[3])
  }
  return out
}
/**
 * A GPUColor as four numbers: a sequence of four ("validate GPUColor shape") or a GPUColorDict, whose four members are
 * required. Each is a WebIDL `double`, so a missing member, or one that is not a finite number, throws a TypeError, as
 * the WebIDL conversion does before any WebGPU step runs.
 */
function colorOf(c: GPUColor | undefined): number[] {
  if (c === undefined) return [0, 0, 0, 0]
  let a: unknown[]
  if (typeof (c as Iterable<number>)[Symbol.iterator] === 'function') {
    a = [...(c as Iterable<number>)]
    if (a.length !== 4) throw new TypeError('a GPUColor sequence holds 4 numbers') // "validate GPUColor shape"
  } else {
    const d = c as Partial<GPUColorDict>
    a = [d.r, d.g, d.b, d.a]
    if (a.some((x) => x === undefined)) throw new TypeError('a GPUColorDict has its required members r, g, b and a')
  }
  if (a.some((x) => typeof x !== 'number' || !Number.isFinite(x))) throw new TypeError('The provided double value is non-finite')
  return a as number[]
}

// ---------------------------------------------------------------------------------------------------------------
// The objects

abstract class FakeObject {
  readonly gpu: FakeGpu
  readonly id: number
  label: string
  valid = true
  constructor(gpu: FakeGpu, label: string | undefined) {
    this.gpu = gpu
    this.id = gpu.nextId++
    this.label = label ?? ''
  }
  /** "valid to use with" (WebGPU §3.2.1): valid, on a live device, the same device. */
  usable(gpu: FakeGpu): boolean { return this.valid && this.gpu === gpu && !gpu.isLost }
  get name(): string { return `${this.constructor.name.replace(/^Fake/, '')} "${this.label}"#${this.id}` }
}

interface Mapping { readonly mode: number; readonly start: number; readonly end: number; readonly data: Uint8Array; readonly views: { start: number; ab: ArrayBuffer }[] }

class FakeBuffer extends FakeObject {
  readonly size: number
  readonly usage: number
  bytes: Uint8Array
  /** [[internal state]] (WebGPU §5.1): available, unavailable (mapped or a map pending) or destroyed. */
  state: 'available' | 'unavailable' | 'destroyed' = 'available'
  pending: { reject: (e: unknown) => void } | null = null
  mapping: Mapping | null = null
  constructor(gpu: FakeGpu, d: GPUBufferDescriptor) {
    super(gpu, d.label)
    this.size = d.size
    this.usage = d.usage
    this.bytes = new Uint8Array(0)
  }
  get mapState(): GPUBufferMapState { return this.mapping ? 'mapped' : this.pending ? 'pending' : 'unmapped' }

  // WebGPU §5.2 mapAsync.
  mapAsync(mode: number, offset = 0, size?: number): Promise<undefined> {
    const gpu = this.gpu
    gpu.log('buffer.mapAsync')
    if (this.mapState !== 'unmapped') {
      gpu.validation(`${this.name}.mapAsync while it is ${this.mapState}`) // "early-reject steps"
      return Promise.reject(opError(`${this.name} is already ${this.mapState}`))
    }
    const rangeSize = size ?? Math.max(0, this.size - offset)
    let settle!: { resolve: (v: undefined) => void; reject: (e: unknown) => void }
    const p = new Promise<undefined>((resolve, reject) => { settle = { resolve, reject } })
    const token = { reject: settle.reject }
    this.pending = token
    if (gpu.isLost) {
      gpu.defer('map', () => { if (this.pending === token) { this.pending = null; settle.reject(abortError('the device is lost')) } })
      return p
    }
    const need = new Need()
    need.ok(this.valid, `${this.name} is invalid`)
    need.ok(this.state === 'available', `${this.name} is ${this.state}`)
    need.ok(offset % 8 === 0, `mapAsync offset ${offset} is not a multiple of 8`)
    need.ok(rangeSize % 4 === 0, `mapAsync size ${rangeSize} is not a multiple of 4`)
    need.ok(offset + rangeSize <= this.size, `mapAsync range ${offset}+${rangeSize} passes the buffer's ${this.size} bytes`)
    need.ok(mode === MAP_MODE.READ || mode === MAP_MODE.WRITE, `mapAsync mode ${mode} is not exactly one of READ and WRITE`)
    need.ok(mode !== MAP_MODE.READ || (this.usage & BUFFER_USAGE.MAP_READ) !== 0, `${this.name} has no MAP_READ usage`)
    need.ok(mode !== MAP_MODE.WRITE || (this.usage & BUFFER_USAGE.MAP_WRITE) !== 0, `${this.name} has no MAP_WRITE usage`)
    if (need.failed) {
      gpu.validation(need.failed)
      const why = need.failed
      gpu.defer('map', () => { if (this.pending === token) { this.pending = null; settle.reject(opError(why)) } })
      return p
    }
    this.state = 'unavailable'
    const fail = gpu.takeFailure('map')
    gpu.defer('map', () => {
      if (this.pending !== token) return // unmapped meanwhile: already rejected with an AbortError
      this.pending = null
      if (gpu.isLost) { this.state = this.state === 'destroyed' ? 'destroyed' : 'available'; settle.reject(abortError('the device was lost')); return }
      if (fail) { this.state = 'available'; settle.reject(opError('the map failed (injected)')); return }
      this.mapping = { mode, start: offset, end: offset + rangeSize, data: this.bytes.slice(offset, offset + rangeSize), views: [] }
      settle.resolve(undefined)
    })
    return p
  }

  // WebGPU §5.2 getMappedRange: content-timeline checks throw an OperationError.
  getMappedRange(offset = 0, size?: number): ArrayBuffer {
    const rangeSize = size ?? Math.max(0, this.size - offset)
    const m = this.mapping
    const end = offset + rangeSize
    if (!m) throw opError(`${this.name} is not mapped`)
    if (offset % 8 !== 0) throw opError(`getMappedRange offset ${offset} is not a multiple of 8`)
    if (rangeSize % 4 !== 0) throw opError(`getMappedRange size ${rangeSize} is not a multiple of 4`)
    if (offset < m.start || end > m.end) throw opError(`getMappedRange ${offset}+${rangeSize} is outside the mapped range ${m.start}..${m.end}`)
    if (m.views.some((v) => offset < v.start + v.ab.byteLength && v.start < end)) throw opError(`getMappedRange ${offset}+${rangeSize} overlaps a range already handed out`)
    const ab = new ArrayBuffer(rangeSize)
    new Uint8Array(ab).set(m.data.subarray(offset - m.start, end - m.start))
    m.views.push({ start: offset, ab })
    return ab
  }

  // WebGPU §5.2 unmap: a pending map is rejected with an AbortError; the views are detached; WRITE stores the data.
  unmap(): void {
    this.gpu.log('buffer.unmap')
    if (this.pending) {
      const p = this.pending
      this.pending = null
      p.reject(abortError(`${this.name} was unmapped before its map finished`))
      if (this.state === 'unavailable') this.state = 'available'
    }
    const m = this.mapping
    if (!m) return
    for (const v of m.views) {
      if (m.mode === MAP_MODE.WRITE) m.data.set(new Uint8Array(v.ab), v.start - m.start)
      structuredClone(v.ab, { transfer: [v.ab] }) // DetachArrayBuffer
    }
    if (m.mode === MAP_MODE.WRITE && this.state !== 'destroyed') this.bytes.set(m.data, m.start)
    this.mapping = null
    if (this.state === 'unavailable') this.state = 'available'
  }

  // WebGPU §5.1.4: destroying unmaps; destroying twice is valid.
  destroy(): void {
    this.gpu.log('buffer.destroy')
    this.unmap()
    this.state = 'destroyed'
  }
}

class FakeTexture extends FakeObject {
  readonly width: number
  readonly height: number
  readonly depthOrArrayLayers: number
  readonly mipLevelCount: number
  readonly sampleCount: number
  readonly dimension: GPUTextureDimension
  readonly format: GPUTextureFormat
  readonly usage: number
  readonly viewFormats: readonly string[]
  destroyed = false
  /** Tight texel rows per subresource, at level * depthOrArrayLayers + layer. */
  data: Uint8Array[] = []
  constructor(gpu: FakeGpu, d: GPUTextureDescriptor, size: [number, number, number]) {
    super(gpu, d.label)
    ;[this.width, this.height, this.depthOrArrayLayers] = size
    this.mipLevelCount = d.mipLevelCount ?? 1
    this.sampleCount = d.sampleCount ?? 1
    this.dimension = d.dimension ?? '2d'
    this.format = d.format
    this.usage = d.usage
    this.viewFormats = [...(d.viewFormats ?? [])]
  }
  levelSize(level: number): [number, number] { return [Math.max(1, this.width >> level), Math.max(1, this.height >> level)] }
  sub(level: number, layer: number): Uint8Array { return this.data[level * this.depthOrArrayLayers + layer] }

  // WebGPU §6.2.1 createView.
  createView(d: GPUTextureViewDescriptor = {}): FakeView {
    const gpu = this.gpu
    gpu.log('texture.createView')
    const format = d.format ?? this.format
    const aspect = d.aspect ?? 'all'
    const base = d.baseMipLevel ?? 0
    const layer = d.baseArrayLayer ?? 0
    const dimension = d.dimension ?? (this.depthOrArrayLayers === 1 ? '2d' : '2d-array')
    const levels = d.mipLevelCount ?? this.mipLevelCount - base
    const layers = d.arrayLayerCount ?? (dimension === '2d' ? 1 : dimension === 'cube' ? 6 : this.depthOrArrayLayers - layer)
    const usage = d.usage || this.usage
    const view = new FakeView(gpu, d.label, this, { format, dimension, aspect, base, levels, layer, layers, usage })
    const caps = FORMATS[format]
    const need = new Need()
    need.ok(this.usable(gpu), `${this.name} is invalid`)
    need.ok(aspect === 'all' || (aspect === 'depth-only' && FORMATS[this.format]?.kind === 'depth'), `aspect ${aspect} is not in ${this.format}`)
    need.ok(format === this.format || this.viewFormats.includes(format), `view format ${format} is neither ${this.format} nor one of its viewFormats`)
    need.ok((usage & ~this.usage) === 0, `view usage ${usage} is not a subset of the texture's ${this.usage}`)
    need.ok(!(usage & TEXTURE_USAGE.RENDER_ATTACHMENT) || caps?.render === true, `${format} is not renderable`)
    need.ok(!(usage & TEXTURE_USAGE.STORAGE_BINDING) || gpu.storageFormat(format), `${format} has no storage usage`)
    need.ok(levels > 0 && base + levels <= this.mipLevelCount, `levels ${base}+${levels} pass the texture's ${this.mipLevelCount}`)
    need.ok(layers > 0 && layer + layers <= this.depthOrArrayLayers, `layers ${layer}+${layers} pass the texture's ${this.depthOrArrayLayers}`)
    need.ok(this.sampleCount === 1 || dimension === '2d', 'a multisampled texture is viewed only as 2d')
    need.ok(dimension !== '2d' || layers === 1, `a 2d view holds 1 layer, not ${layers}`)
    need.ok(dimension !== 'cube' || (layers === 6 && this.width === this.height), 'a cube view holds 6 layers of a square texture')
    need.ok(dimension !== 'cube-array' || (layers % 6 === 0 && this.width === this.height), 'a cube-array view holds a multiple of 6 layers of a square texture')
    need.ok(dimension !== '1d' && dimension !== '3d', `a ${dimension} view of a 2d texture`)
    if (need.failed) gpu.invalid(view, need.failed)
    return view
  }

  // WebGPU §6.1.4.
  destroy(): void {
    this.gpu.log('texture.destroy')
    this.destroyed = true
  }
}

interface ViewInfo { readonly format: GPUTextureFormat; readonly dimension: GPUTextureViewDimension; readonly aspect: GPUTextureAspect; readonly base: number; readonly levels: number; readonly layer: number; readonly layers: number; readonly usage: number }
class FakeView extends FakeObject {
  readonly texture: FakeTexture
  readonly info: ViewInfo
  constructor(gpu: FakeGpu, label: string | undefined, texture: FakeTexture, info: ViewInfo) {
    super(gpu, label)
    this.texture = texture
    this.info = info
    if (!texture.valid) this.valid = false
  }
  /** [[renderExtent]]: the size of the view's base level. */
  get extent(): [number, number] { return this.texture.levelSize(this.info.base) }
  /** Each texture subresource the view sees, as a usage-scope key. */
  subresources(): string[] {
    const out: string[] = []
    for (let l = 0; l < this.info.levels; l++) for (let a = 0; a < this.info.layers; a++) out.push(subKey(this.texture, this.info.base + l, this.info.layer + a))
    return out
  }
}
const subKey = (t: FakeTexture, level: number, layer: number) => `texture "${t.label}"#${t.id} level ${level} layer ${layer}`
const bufKey = (b: FakeBuffer) => `buffer "${b.label}"#${b.id}`

class FakeSampler extends FakeObject {
  readonly filtering: boolean
  readonly comparison: boolean
  constructor(gpu: FakeGpu, d: GPUSamplerDescriptor) {
    super(gpu, d.label)
    this.filtering = d.magFilter === 'linear' || d.minFilter === 'linear' || d.mipmapFilter === 'linear'
    this.comparison = d.compare !== undefined
  }
}

/** A GPUBindGroupLayoutEntry with every default filled in (WebGPU §8.1). */
interface LayoutEntry {
  readonly binding: number
  readonly visibility: number
  readonly kind: 'buffer' | 'sampler' | 'texture' | 'storageTexture'
  readonly type: string // buffer type, sampler type, sample type or storage access
  readonly dynamic: boolean
  readonly minBindingSize: number
  readonly dims: string
  readonly multisampled: boolean
  readonly format: string
}
class FakeBindGroupLayout extends FakeObject {
  readonly entries: ReadonlyMap<number, LayoutEntry>
  readonly dynamicCount: number
  /** Group-equivalence (WebGPU §8.1.2) as one string: equal keys, equivalent layouts. */
  readonly key: string
  constructor(gpu: FakeGpu, label: string | undefined, entries: readonly LayoutEntry[]) {
    super(gpu, label)
    this.entries = new Map(entries.map((e) => [e.binding, e]))
    this.dynamicCount = entries.filter((e) => e.dynamic).length
    this.key = JSON.stringify([...entries].sort((a, b) => a.binding - b.binding))
  }
}

interface Bound { readonly binding: number; readonly entry: LayoutEntry; readonly buffer?: FakeBuffer; readonly offset: number; readonly size: number; readonly view?: FakeView; readonly sampler?: FakeSampler }
class FakeBindGroup extends FakeObject {
  readonly layout: FakeBindGroupLayout
  readonly bound: readonly Bound[]
  constructor(gpu: FakeGpu, label: string | undefined, layout: FakeBindGroupLayout, bound: readonly Bound[]) {
    super(gpu, label)
    this.layout = layout
    this.bound = [...bound].sort((a, b) => a.binding - b.binding)
  }
  /** [[usedResources]] (WebGPU §8.2.1): each subresource with its binding usage (§3.4.3). */
  usages(add: (key: string, usage: string) => void): void {
    for (const b of this.bound) {
      if (b.buffer) add(bufKey(b.buffer), b.entry.type === 'uniform' ? 'constant' : b.entry.type === 'storage' ? 'storage' : 'storage-read')
      if (b.view) for (const k of b.view.subresources()) add(k, b.entry.kind === 'texture' ? 'constant' : b.entry.type === 'read-only' ? 'storage-read' : 'storage')
    }
  }
}

class FakePipelineLayout extends FakeObject {
  readonly groups: readonly (FakeBindGroupLayout | null)[]
  constructor(gpu: FakeGpu, label: string | undefined, groups: readonly (FakeBindGroupLayout | null)[]) {
    super(gpu, label)
    this.groups = groups
  }
}

interface CompilationMessage { readonly message: string; readonly type: 'error' | 'warning' | 'info'; readonly lineNum: number; readonly linePos: number; readonly offset: number; readonly length: number }
class FakeShaderModule extends FakeObject {
  readonly code: string
  readonly reflection: Reflection
  constructor(gpu: FakeGpu, d: GPUShaderModuleDescriptor) {
    super(gpu, d.label)
    this.code = d.code
    this.reflection = reflect(d.code)
  }
  // WebGPU §9.1.2: messages of the module's creation; settled on flush().
  getCompilationInfo(): Promise<{ readonly messages: readonly CompilationMessage[] }> {
    this.gpu.log('module.getCompilationInfo')
    const messages = this.reflection.errors.map((message) => ({ message, type: 'error' as const, lineNum: 0, linePos: 0, offset: 0, length: 0 }))
    return new Promise((resolve) => this.gpu.defer('compilation', () => resolve({ messages })))
  }
}

/** What validation and draws need of a pipeline. */
abstract class FakePipeline extends FakeObject {
  layout: FakePipelineLayout | null = null
  /** Minimum buffer binding size (WebGPU §10.1.2) of each statically used buffer variable, by "group:binding". */
  minSizes = new Map<string, number>()
  getBindGroupLayout(index: number): GPUBindGroupLayout {
    this.gpu.log('pipeline.getBindGroupLayout')
    const g = this.layout?.groups[index]
    if (!g) {
      const empty = new FakeBindGroupLayout(this.gpu, undefined, [])
      this.gpu.invalid(empty, `${this.name} has no bind group layout at index ${index}`)
      return empty as unknown as GPUBindGroupLayout
    }
    return g as unknown as GPUBindGroupLayout
  }
}
class FakeComputePipeline extends FakePipeline {
  workgroup: readonly [number, number, number] = [1, 1, 1]
}
interface VertexBufferInfo { readonly stride: number; readonly step: GPUVertexStepMode; readonly lastStride: number }
class FakeRenderPipeline extends FakePipeline {
  buffers: readonly (VertexBufferInfo | null)[] = []
  colors: readonly (string | null)[] = []
  depth: string | null = null
  samples = 1
  writesDepth = false
  topology: GPUPrimitiveTopology = 'triangle-list'
  stripIndexFormat: GPUIndexFormat | undefined = undefined
}

class FakeCommandBuffer extends FakeObject {
  readonly commands: readonly (() => void)[]
  readonly buffers: ReadonlySet<FakeBuffer>
  readonly textures: ReadonlySet<FakeTexture>
  constructor(gpu: FakeGpu, label: string | undefined, commands: readonly (() => void)[], buffers: ReadonlySet<FakeBuffer>, textures: ReadonlySet<FakeTexture>) {
    super(gpu, label)
    this.commands = commands
    this.buffers = buffers
    this.textures = textures
  }
}

/** A usage scope (WebGPU §3.4.4): each subresource and the internal usages it is put to. */
class UsageScope {
  readonly map = new Map<string, Set<string>>()
  add = (key: string, usage: string): void => {
    let s = this.map.get(key)
    if (!s) this.map.set(key, (s = new Set()))
    s.add(usage)
  }
  /** "usage scope validation": every list a compatible usage list (§3.4.3). */
  problem(): string | null {
    const reads = new Set(['input', 'constant', 'storage-read', 'attachment-read'])
    for (const [key, set] of this.map) {
      const u = [...set]
      if (u.every((x) => reads.has(x)) || u.every((x) => x === 'storage') || u.every((x) => x === 'attachment')) continue
      return `${key} is used as ${u.join(' and ')} in one usage scope`
    }
    return null
  }
}

/** The binding state a programmable pass keeps (WebGPU §14.1). */
class Bindings {
  groups: (FakeBindGroup | undefined)[] = []
  offsets: (readonly number[])[] = []

  // setBindGroup (WebGPU §14.1): the index, the group, and its dynamic offsets.
  set(gpu: FakeGpu, index: number, group: GPUBindGroup | null, data: Iterable<number> | Uint32Array | undefined, start?: number, length?: number): string | null {
    let offsets: number[]
    if (start !== undefined || length !== undefined) {
      const arr = data as Uint32Array
      const s = start ?? 0
      const n = length ?? 0
      if (s + n > arr.length) throw new RangeError('dynamicOffsetsDataStart + dynamicOffsetsDataLength passes the data')
      offsets = [...arr.subarray(s, s + n)]
    } else offsets = [...(data ?? [])]
    if (index >= gpu.limits.maxBindGroups) return `bind group index ${index} reaches maxBindGroups (${gpu.limits.maxBindGroups})`
    if (group === null) { this.groups[index] = undefined; this.offsets[index] = []; return null }
    if (!(group instanceof FakeBindGroup)) throw new TypeError('setBindGroup takes a GPUBindGroup')
    if (!group.usable(gpu)) return `${group.name} is invalid`
    if (offsets.length !== group.layout.dynamicCount) return `${offsets.length} dynamic offsets for a group with ${group.layout.dynamicCount} dynamic bindings`
    let k = 0
    for (const b of group.bound) {
      if (!b.entry.dynamic || !b.buffer) continue
      const off = offsets[k++]
      const align = b.entry.type === 'uniform' ? gpu.limits.minUniformBufferOffsetAlignment : gpu.limits.minStorageBufferOffsetAlignment
      if (off % align !== 0) return `dynamic offset ${off} is not a multiple of ${align}`
      if (b.offset + off + b.size > b.buffer.size) return `dynamic offset ${off} puts binding ${b.binding} past the end of ${b.buffer.name}`
    }
    this.groups[index] = group
    this.offsets[index] = offsets
    return null
  }

  /** "Validate encoder bind groups" (WebGPU §14.1), with "Encoder bind groups alias a writable resource". */
  problem(gpu: FakeGpu, pipeline: FakePipeline): string | null {
    const layouts = pipeline.layout?.groups ?? []
    for (let i = 0; i < layouts.length; i++) {
      const L = layouts[i]
      if (!L) continue
      const g = this.groups[i]
      if (!g) return `no bind group is set at index ${i}, which ${pipeline.name}'s layout uses`
      if (g.layout.key !== L.key) return `the bind group at index ${i} has a layout that is not group-equivalent to ${pipeline.name}'s`
      let k = 0
      for (const b of g.bound) {
        if (!b.buffer) continue
        if (b.entry.dynamic) k++
        const need = pipeline.minSizes.get(`${i}:${b.binding}`)
        if (b.entry.minBindingSize === 0 && need !== undefined && b.size < need) return `binding ${b.binding} of group ${i} holds ${b.size} bytes; the shader's variable needs at least ${need}`
      }
    }
    for (const stage of [SHADER_STAGE.VERTEX, SHADER_STAGE.FRAGMENT, SHADER_STAGE.COMPUTE]) {
      const bufs: { b: FakeBuffer; start: number; end: number; w: boolean }[] = []
      const views: { v: FakeView; w: boolean }[] = []
      for (let i = 0; i < layouts.length; i++) {
        const L = layouts[i]
        const g = this.groups[i]
        if (!L || !g) continue
        let k = 0
        for (const b of g.bound) {
          const dyn = b.entry.dynamic ? (this.offsets[i][k++] ?? 0) : 0
          const le = L.entries.get(b.binding)
          if (!le || !(le.visibility & stage)) continue
          if (b.buffer) {
            const r = { b: b.buffer, start: b.offset + dyn, end: b.offset + dyn + b.size, w: le.type === 'storage' }
            if (bufs.some((p) => p.b === r.b && (p.w || r.w) && p.start < r.end && r.start < p.end)) return `a writable binding of ${r.b.name} overlaps another binding of it in one draw or dispatch`
            bufs.push(r)
          } else if (b.view && le.kind === 'storageTexture') {
            const r = { v: b.view, w: le.type !== 'read-only' }
            const overlap = (a: FakeView, c: FakeView) => a.texture === c.texture && a.info.base < c.info.base + c.info.levels && c.info.base < a.info.base + a.info.levels && a.info.layer < c.info.layer + c.info.layers && c.info.layer < a.info.layer + a.info.layers
            if (views.some((p) => (p.w || r.w) && overlap(p.v, r.v))) return `a writable storage texture binding of ${r.v.texture.name} overlaps another binding of it in one draw or dispatch`
            views.push(r)
          }
        }
      }
    }
    void gpu
    return null
  }

  /** The resources of the groups a pipeline's layout uses, into a usage scope (a dispatch, §3.4.4). */
  used(pipeline: FakePipeline, add: (key: string, usage: string) => void): void {
    const layouts = pipeline.layout?.groups ?? []
    for (let i = 0; i < layouts.length; i++) if (layouts[i]) this.groups[i]?.usages(add)
  }
}

/** Shared by command encoders and passes: open, locked (a pass is open) or ended (WebGPU §13.1). */
abstract class FakeEncoderBase extends FakeObject {
  state: 'open' | 'locked' | 'ended' = 'open'
  why: string | null = null
  debug = 0
  invalidate(message: string): void {
    this.valid = false
    this.why ??= message
  }
  /** "Validate the encoder state": locked invalidates; ended generates a validation error. */
  enter(method: string): boolean {
    this.gpu.log(method)
    if (this.state === 'open') return true
    if (this.state === 'locked') this.invalidate(`${method} while a pass is open`)
    else this.gpu.validation(`${method} on ${this.name}, which has ended`)
    return false
  }
  // WebGPU §15 Debug Markers.
  pushDebugGroup(_label: string): void { if (this.enter(`${this.kindName}.pushDebugGroup`)) this.debug++ }
  popDebugGroup(): void {
    if (!this.enter(`${this.kindName}.popDebugGroup`)) return
    if (this.debug === 0) this.invalidate('popDebugGroup with no debug group open')
    else this.debug--
  }
  insertDebugMarker(_label: string): void { this.enter(`${this.kindName}.insertDebugMarker`) }
  abstract get kindName(): string
}

interface Attachment { readonly view: FakeView; readonly resolve: FakeView | null; readonly load: GPULoadOp | undefined; readonly store: GPUStoreOp | undefined; readonly clear: Uint8Array | null; readonly readOnly: boolean }

class FakeCommandEncoder extends FakeEncoderBase {
  readonly commands: (() => void)[] = []
  readonly buffers = new Set<FakeBuffer>()
  readonly textures = new Set<FakeTexture>()
  get kindName(): string { return 'encoder' }
  useBuffer(b: FakeBuffer): void { this.buffers.add(b) }
  useTexture(t: FakeTexture): void { this.textures.add(t) }

  // WebGPU §13.4 copyBufferToBuffer (both overloads).
  copyBufferToBuffer(source: GPUBuffer, a: number | GPUBuffer, b?: GPUBuffer | number, c?: number, d?: number): void {
    let srcOffset = 0
    let dst: unknown
    let dstOffset = 0
    let size: number | undefined
    if (typeof a === 'number') { srcOffset = a; dst = b; dstOffset = c ?? 0; size = d }
    else { dst = a; size = b as number | undefined }
    if (!this.enter('encoder.copyBufferToBuffer')) return
    const src = source as unknown as FakeBuffer
    const to = dst as FakeBuffer
    if (!(src instanceof FakeBuffer) || !(to instanceof FakeBuffer)) throw new TypeError('copyBufferToBuffer takes GPUBuffers')
    const n = size ?? src.size - srcOffset
    const need = new Need()
    need.ok(src.usable(this.gpu), `${src.name} is invalid`)
    need.ok(to.usable(this.gpu), `${to.name} is invalid`)
    need.ok((src.usage & BUFFER_USAGE.COPY_SRC) !== 0, `${src.name} has no COPY_SRC usage`)
    need.ok((to.usage & BUFFER_USAGE.COPY_DST) !== 0, `${to.name} has no COPY_DST usage`)
    need.ok(n % 4 === 0, `copy size ${n} is not a multiple of 4`)
    need.ok(srcOffset % 4 === 0, `source offset ${srcOffset} is not a multiple of 4`)
    need.ok(dstOffset % 4 === 0, `destination offset ${dstOffset} is not a multiple of 4`)
    need.ok(srcOffset + n <= src.size, `source range ${srcOffset}+${n} passes ${src.name}'s ${src.size} bytes`)
    need.ok(dstOffset + n <= to.size, `destination range ${dstOffset}+${n} passes ${to.name}'s ${to.size} bytes`)
    need.ok(src !== to, 'copyBufferToBuffer from a buffer into itself')
    if (need.failed) return this.invalidate(need.failed)
    this.useBuffer(src)
    this.useBuffer(to)
    this.commands.push(() => {
      to.bytes.set(src.bytes.subarray(srcOffset, srcOffset + n), dstOffset)
      this.gpu.executed.push({ op: 'copyBufferToBuffer', args: [srcOffset, dstOffset, n] })
    })
  }

  // WebGPU §13.4 clearBuffer.
  clearBuffer(buffer: GPUBuffer, offset = 0, size?: number): void {
    if (!this.enter('encoder.clearBuffer')) return
    const b = buffer as unknown as FakeBuffer
    if (!(b instanceof FakeBuffer)) throw new TypeError('clearBuffer takes a GPUBuffer')
    const n = size ?? Math.max(0, b.size - offset)
    const need = new Need()
    need.ok(b.usable(this.gpu), `${b.name} is invalid`)
    need.ok((b.usage & BUFFER_USAGE.COPY_DST) !== 0, `${b.name} has no COPY_DST usage`)
    need.ok(n % 4 === 0, `clear size ${n} is not a multiple of 4`)
    need.ok(offset % 4 === 0, `clear offset ${offset} is not a multiple of 4`)
    need.ok(offset + n <= b.size, `clear range ${offset}+${n} passes ${b.name}'s ${b.size} bytes`)
    if (need.failed) return this.invalidate(need.failed)
    this.useBuffer(b)
    this.commands.push(() => {
      b.bytes.fill(0, offset, offset + n)
      this.gpu.executed.push({ op: 'clearBuffer', args: [offset, n] })
    })
  }

  // WebGPU §13.5 copyBufferToTexture.
  copyBufferToTexture(source: GPUTexelCopyBufferInfo, destination: GPUTexelCopyTextureInfo, copySize: GPUExtent3D): void {
    const size = extent3(copySize)
    const at = origin3(destination.origin)
    if (!this.enter('encoder.copyBufferToTexture')) return
    const b = source.buffer as unknown as FakeBuffer
    const t = destination.texture as unknown as FakeTexture
    if (!(b instanceof FakeBuffer) || !(t instanceof FakeTexture)) throw new TypeError('copyBufferToTexture takes a GPUBuffer and a GPUTexture')
    const need = new Need()
    need.ok(b.usable(this.gpu), `${b.name} is invalid`)
    need.ok(source.bytesPerRow === undefined || source.bytesPerRow % 256 === 0, `bytesPerRow ${source.bytesPerRow} is not a multiple of 256`) // §11.2.2
    need.ok((b.usage & BUFFER_USAGE.COPY_SRC) !== 0, `${b.name} has no COPY_SRC usage`)
    const problem = need.failed ?? textureBufferCopy(this.gpu, t, destination, at, source, b.size, size, TEXTURE_USAGE.COPY_DST, true)
    if (problem) return this.invalidate(problem)
    this.useBuffer(b)
    this.useTexture(t)
    const level = destination.mipLevel ?? 0
    const layout = { offset: source.offset ?? 0, bytesPerRow: source.bytesPerRow ?? 0, rowsPerImage: source.rowsPerImage ?? size[1] }
    this.commands.push(() => {
      linearToTexture(b.bytes, layout, t, level, at, size)
      this.gpu.executed.push({ op: 'copyBufferToTexture', args: [layout.offset, layout.bytesPerRow, level, ...at, ...size] })
    })
  }

  // WebGPU §13.5 copyTextureToBuffer.
  copyTextureToBuffer(source: GPUTexelCopyTextureInfo, destination: GPUTexelCopyBufferInfo, copySize: GPUExtent3D): void {
    const size = extent3(copySize)
    const at = origin3(source.origin)
    if (!this.enter('encoder.copyTextureToBuffer')) return
    const b = destination.buffer as unknown as FakeBuffer
    const t = source.texture as unknown as FakeTexture
    if (!(b instanceof FakeBuffer) || !(t instanceof FakeTexture)) throw new TypeError('copyTextureToBuffer takes a GPUTexture and a GPUBuffer')
    const need = new Need()
    need.ok(b.usable(this.gpu), `${b.name} is invalid`)
    need.ok(destination.bytesPerRow === undefined || destination.bytesPerRow % 256 === 0, `bytesPerRow ${destination.bytesPerRow} is not a multiple of 256`) // §11.2.2
    need.ok((b.usage & BUFFER_USAGE.COPY_DST) !== 0, `${b.name} has no COPY_DST usage`)
    const problem = need.failed ?? textureBufferCopy(this.gpu, t, source, at, destination, b.size, size, TEXTURE_USAGE.COPY_SRC, true)
    if (problem) return this.invalidate(problem)
    this.useBuffer(b)
    this.useTexture(t)
    const level = source.mipLevel ?? 0
    const layout = { offset: destination.offset ?? 0, bytesPerRow: destination.bytesPerRow ?? 0, rowsPerImage: destination.rowsPerImage ?? size[1] }
    this.commands.push(() => {
      const bpt = FORMATS[t.format].bytes
      for (let z = 0; z < size[2]; z++) {
        const src = t.sub(level, at[2] + z)
        const w = t.levelSize(level)[0]
        for (let y = 0; y < size[1]; y++) {
          const from = ((at[1] + y) * w + at[0]) * bpt
          b.bytes.set(src.subarray(from, from + size[0] * bpt), layout.offset + z * layout.rowsPerImage * layout.bytesPerRow + y * layout.bytesPerRow)
        }
      }
      this.gpu.executed.push({ op: 'copyTextureToBuffer', args: [layout.offset, layout.bytesPerRow, level, ...at, ...size] })
    })
  }

  // WebGPU §13.5 copyTextureToTexture.
  copyTextureToTexture(source: GPUTexelCopyTextureInfo, destination: GPUTexelCopyTextureInfo, copySize: GPUExtent3D): void {
    const size = extent3(copySize)
    const from = origin3(source.origin)
    const to = origin3(destination.origin)
    if (!this.enter('encoder.copyTextureToTexture')) return
    const s = source.texture as unknown as FakeTexture
    const d = destination.texture as unknown as FakeTexture
    if (!(s instanceof FakeTexture) || !(d instanceof FakeTexture)) throw new TypeError('copyTextureToTexture takes GPUTextures')
    const sl = source.mipLevel ?? 0
    const dl = destination.mipLevel ?? 0
    const strip = (f: string) => f.replace(/-srgb$/, '')
    const need = new Need()
    if (!need.ok(texelCopyTexture(this.gpu, s, source, from, size, need), need.failed ?? '')) return this.invalidate(need.failed as string)
    need.ok((s.usage & TEXTURE_USAGE.COPY_SRC) !== 0, `${s.name} has no COPY_SRC usage`)
    if (!need.ok(texelCopyTexture(this.gpu, d, destination, to, size, need), need.failed ?? '')) return this.invalidate(need.failed as string)
    need.ok((d.usage & TEXTURE_USAGE.COPY_DST) !== 0, `${d.name} has no COPY_DST usage`)
    need.ok(s.sampleCount === d.sampleCount, `sample counts ${s.sampleCount} and ${d.sampleCount} differ`)
    need.ok(strip(s.format) === strip(d.format), `${s.format} and ${d.format} are not copy-compatible`)
    need.ok(FORMATS[s.format]?.kind !== 'depth' || ((source.aspect ?? 'all') !== 'stencil-only' && (destination.aspect ?? 'all') !== 'stencil-only'), 'a depth copy names every aspect')
    // "The set of subresources for texture copy" of source and destination are disjoint.
    need.ok(s !== d || sl !== dl || from[2] + size[2] <= to[2] || to[2] + size[2] <= from[2], 'copyTextureToTexture within one subresource')
    if (need.failed) return this.invalidate(need.failed)
    this.useTexture(s)
    this.useTexture(d)
    this.commands.push(() => {
      const bpt = FORMATS[s.format].bytes
      const sw = s.levelSize(sl)[0]
      const dw = d.levelSize(dl)[0]
      for (let z = 0; z < size[2]; z++) {
        const a = s.sub(sl, from[2] + z)
        const b = d.sub(dl, to[2] + z)
        for (let y = 0; y < size[1]; y++) {
          const o = ((from[1] + y) * sw + from[0]) * bpt
          b.set(a.subarray(o, o + size[0] * bpt), ((to[1] + y) * dw + to[0]) * bpt)
        }
      }
      this.gpu.executed.push({ op: 'copyTextureToTexture', args: [sl, ...from, dl, ...to, ...size] })
    })
  }

  // WebGPU §13.3 beginComputePass.
  beginComputePass(d: GPUComputePassDescriptor = {}): GPUComputePassEncoder {
    const pass = new FakeComputePass(this.gpu, d.label, this)
    if (!this.enter('encoder.beginComputePass')) pass.invalidate('the parent encoder could not begin a pass')
    this.state = this.state === 'ended' ? 'ended' : 'locked'
    return pass as unknown as GPUComputePassEncoder
  }

  // WebGPU §13.3 beginRenderPass, with §17.1.1's valid usage of the descriptor.
  beginRenderPass(d: GPURenderPassDescriptor): GPURenderPassEncoder {
    for (const c of d.colorAttachments) {
      if (!c) continue
      if (c.loadOp === undefined || c.storeOp === undefined) throw new TypeError('a colour attachment needs loadOp and storeOp')
      colorOf(c.clearValue)
    }
    const pass = new FakeRenderPass(this.gpu, d.label, this)
    const open = this.enter('encoder.beginRenderPass')
    if (this.state !== 'ended') this.state = 'locked'
    if (!open) { pass.invalidate('the parent encoder could not begin a pass'); return pass as unknown as GPURenderPassEncoder }
    const gpu = this.gpu
    const lim = gpu.limits
    const need = new Need()
    const colors: (Attachment | null)[] = []
    const extents: string[] = []
    const samples: number[] = []
    const regions: string[] = []
    const renderable = (v: FakeView, what: string) => {
      need.ok((v.info.usage & TEXTURE_USAGE.RENDER_ATTACHMENT) !== 0, `${what} ${v.texture.name} has no RENDER_ATTACHMENT usage`)
      need.ok(v.info.dimension === '2d' || v.info.dimension === '2d-array', `${what} is a ${v.info.dimension} view`)
      need.ok(v.info.levels === 1, `${what} is a view of ${v.info.levels} levels, not 1`)
      need.ok(v.info.layers === 1, `${what} is a view of ${v.info.layers} layers, not 1`)
      need.ok(v.info.aspect === 'all', `${what} is a view of one aspect`)
    }
    need.ok(d.colorAttachments.length <= lim.maxColorAttachments, `${d.colorAttachments.length} colour attachments pass maxColorAttachments`)
    let bytes = 0
    for (const c of d.colorAttachments) {
      if (!c) { colors.push(null); continue }
      const v = c.view as unknown as FakeView
      if (!(v instanceof FakeView)) throw new TypeError('a colour attachment view is a GPUTextureView')
      if (!need.ok(v.usable(gpu), `${v.name} is invalid`)) break
      const caps = FORMATS[v.info.format]
      need.ok(caps.render && caps.kind !== 'depth', `${v.info.format} is not a colour renderable format`)
      renderable(v, 'a colour attachment')
      need.ok(c.depthSlice === undefined, 'depthSlice is given for a view that is not 3d')
      bytes = roundUp(caps.align || 1, bytes) + caps.cost
      extents.push(v.extent.join('x'))
      samples.push(v.texture.sampleCount)
      regions.push(subKey(v.texture, v.info.base, v.info.layer))
      let resolve: FakeView | null = null
      if (c.resolveTarget) {
        const r = c.resolveTarget as unknown as FakeView
        if (!need.ok(r instanceof FakeView && r.usable(gpu), 'the resolve target is invalid')) break
        resolve = r
        need.ok(v.texture.sampleCount > 1, 'a resolve target for an attachment that is not multisampled')
        need.ok(r.texture.sampleCount === 1, 'a multisampled resolve target')
        renderable(r, 'a resolve target')
        need.ok(r.extent.join('x') === v.extent.join('x'), 'the resolve target and its attachment differ in size')
        need.ok(r.info.format === v.info.format && r.texture.format === r.info.format, 'the resolve target has another format')
        need.ok(caps.resolve, `${v.info.format} cannot be resolved`)
        regions.push(subKey(r.texture, r.info.base, r.info.layer))
      }
      colors.push({ view: v, resolve, load: c.loadOp, store: c.storeOp, clear: c.loadOp === 'clear' ? clearTexel(v.info.format, colorOf(c.clearValue)) : null, readOnly: false })
    }
    need.ok(bytes <= lim.maxColorAttachmentBytesPerSample, `the colour attachments take ${bytes} bytes per sample; the device allows ${lim.maxColorAttachmentBytesPerSample}`)
    let depth: Attachment | null = null
    const ds = d.depthStencilAttachment
    if (ds && !need.failed) {
      const v = ds.view as unknown as FakeView
      if (!(v instanceof FakeView)) throw new TypeError('the depth attachment view is a GPUTextureView')
      if (need.ok(v.usable(gpu), `${v.name} is invalid`)) {
        need.ok(FORMATS[v.info.format]?.kind === 'depth', `${v.info.format} is not a depth format`)
        renderable(v, 'the depth attachment')
        const ro = ds.depthReadOnly === true
        if (ds.depthLoadOp === 'clear') need.ok(ds.depthClearValue !== undefined && ds.depthClearValue >= 0 && ds.depthClearValue <= 1, 'a depth clear needs a depthClearValue between 0 and 1')
        if (!ro) need.ok(ds.depthLoadOp !== undefined && ds.depthStoreOp !== undefined, 'a depth attachment that is not read-only needs depthLoadOp and depthStoreOp')
        else need.ok(ds.depthLoadOp === undefined && ds.depthStoreOp === undefined, 'a read-only depth attachment takes no depthLoadOp or depthStoreOp')
        need.ok(ds.stencilLoadOp === undefined && ds.stencilStoreOp === undefined, `${v.info.format} has no stencil aspect, so no stencil ops`)
        extents.push(v.extent.join('x'))
        samples.push(v.texture.sampleCount)
        depth = { view: v, resolve: null, load: ds.depthLoadOp, store: ds.depthStoreOp, clear: ds.depthLoadOp === 'clear' ? clearTexel(v.info.format, [ds.depthClearValue ?? 0]) : null, readOnly: ro }
      }
    }
    need.ok(colors.some((c) => c !== null) || depth !== null, 'a render pass with no attachment')
    need.ok(new Set(samples).size <= 1, 'the attachments differ in sample count')
    need.ok(new Set(extents).size <= 1, 'the attachments differ in size')
    need.ok(new Set(regions).size === regions.length, 'one subresource is two attachments')
    if (need.failed) { pass.invalidate(need.failed); return pass as unknown as GPURenderPassEncoder }
    pass.layout = { colors: trimNulls(colors.map((c) => c?.view.info.format ?? null)), depth: depth?.view.info.format ?? null, samples: samples[0] ?? 1 }
    pass.depthReadOnly = depth?.readOnly ?? false
    pass.extent = depth?.view.extent ?? (colors.find((c) => c) as Attachment).view.extent
    pass.viewport = [0, 0, pass.extent[0], pass.extent[1], 0, 1]
    pass.scissor = [0, 0, pass.extent[0], pass.extent[1]]
    for (const c of colors) {
      if (!c) continue
      pass.scope.add(subKey(c.view.texture, c.view.info.base, c.view.info.layer), 'attachment')
      if (c.resolve) pass.scope.add(subKey(c.resolve.texture, c.resolve.info.base, c.resolve.info.layer), 'attachment')
      this.useTexture(c.view.texture)
      if (c.resolve) this.useTexture(c.resolve.texture)
    }
    if (depth) {
      pass.scope.add(subKey(depth.view.texture, depth.view.info.base, depth.view.info.layer), depth.readOnly ? 'attachment-read' : 'attachment')
      this.useTexture(depth.view.texture)
    }
    pass.attachments = [...colors.filter((c): c is Attachment => c !== null), ...(depth ? [depth] : [])]
    return pass as unknown as GPURenderPassEncoder
  }

  // WebGPU §13.7 finish.
  finish(d: GPUCommandBufferDescriptor = {}): GPUCommandBuffer {
    this.gpu.log('encoder.finish')
    const problem = !this.valid ? (this.why ?? 'the encoder is invalid') : this.state === 'locked' ? 'finish while a pass is open' : this.state === 'ended' ? 'finish on an encoder that has ended' : this.debug > 0 ? 'finish with a debug group open' : null
    this.state = 'ended'
    const cb = new FakeCommandBuffer(this.gpu, d.label, [...this.commands], new Set(this.buffers), new Set(this.textures))
    if (problem) this.gpu.invalid(cb, `${this.name}: ${problem}`)
    return cb as unknown as GPUCommandBuffer
  }
}

const trimNulls = (a: readonly (string | null)[]): (string | null)[] => {
  const out = [...a]
  while (out.length > 0 && out[out.length - 1] === null) out.pop()
  return out
}

/** "validating GPUTexelCopyTextureInfo" (WebGPU §11.2.3) with "validating texture copy range" (§11.2.6). */
function texelCopyTexture(gpu: FakeGpu, t: FakeTexture, info: GPUTexelCopyTextureInfo, at: [number, number, number], size: [number, number, number], need: Need): boolean {
  const level = info.mipLevel ?? 0
  if (!need.ok(t.usable(gpu), `${t.name} is invalid`)) return false
  if (!need.ok(level < t.mipLevelCount, `mip level ${level} is not below ${t.name}'s ${t.mipLevelCount}`)) return false
  // The aspect is one the format has: `all` always, `depth-only` of a depth format; no modelled format has stencil.
  // Chromium refuses a texel copy of any kind that names an aspect its texture's format lacks, as it refuses such a view.
  const aspect = info.aspect ?? 'all'
  if (!need.ok(aspect === 'all' || (aspect === 'depth-only' && FORMATS[t.format].kind === 'depth'), `${t.format} has no ${aspect === 'depth-only' ? 'depth' : 'stencil'} aspect`)) return false
  const [w, h] = t.levelSize(level)
  need.ok(at[0] + size[0] <= w && at[1] + size[1] <= h && at[2] + size[2] <= t.depthOrArrayLayers, `the copy ${at.join(',')} + ${size.join('x')} passes level ${level} of ${t.name} (${w}x${h}x${t.depthOrArrayLayers})`)
  if (FORMATS[t.format].kind === 'depth' || t.sampleCount > 1) need.ok(size[0] === w && size[1] === h, `a copy of ${t.format}${t.sampleCount > 1 ? ' (multisampled)' : ''} covers the whole subresource`)
  return need.failed === null
}

/** "validating texture buffer copy" (WebGPU §11.2.3) with "validating linear texture data" (§11.2.6). */
function textureBufferCopy(gpu: FakeGpu, t: FakeTexture, info: GPUTexelCopyTextureInfo, at: [number, number, number], layout: GPUTexelCopyBufferLayout, dataLength: number, size: [number, number, number], usage: number, aligned: boolean): string | null {
  const need = new Need()
  if (!texelCopyTexture(gpu, t, info, at, size, need)) return need.failed
  const caps = FORMATS[t.format]
  need.ok(t.sampleCount === 1, `${t.name} is multisampled`)
  need.ok((t.usage & usage) !== 0, `${t.name} has no ${usage === TEXTURE_USAGE.COPY_SRC ? 'COPY_SRC' : 'COPY_DST'} usage`)
  let align = caps.bytes
  if (caps.kind === 'depth') {
    need.ok((info.aspect ?? 'all') !== 'stencil-only', `${t.format} has no stencil aspect`)
    need.ok(usage === TEXTURE_USAGE.COPY_SRC || caps.copyDst, `${t.format} is not a valid copy destination`) // §26.1.2
    align = 4
  }
  const offset = layout.offset ?? 0
  if (aligned) need.ok(offset % align === 0, `buffer offset ${offset} is not a multiple of ${align}`)
  const lastRow = size[0] * caps.bytes
  need.ok(size[1] <= 1 || layout.bytesPerRow !== undefined, 'a copy of more than one row needs bytesPerRow')
  need.ok(size[2] <= 1 || (layout.bytesPerRow !== undefined && layout.rowsPerImage !== undefined), 'a copy of more than one layer needs bytesPerRow and rowsPerImage')
  need.ok(layout.bytesPerRow === undefined || layout.bytesPerRow >= lastRow, `bytesPerRow ${layout.bytesPerRow} is below the row's ${lastRow} bytes`)
  need.ok(layout.rowsPerImage === undefined || layout.rowsPerImage >= size[1], `rowsPerImage ${layout.rowsPerImage} is below the copy's ${size[1]} rows`)
  const bpr = layout.bytesPerRow ?? 0
  const rpi = layout.rowsPerImage ?? 0
  let required = 0
  if (size[2] > 0) {
    required += bpr * rpi * (size[2] - 1)
    if (size[1] > 0) required += bpr * (size[1] - 1) + lastRow
  }
  need.ok(offset + required <= dataLength, `the copy reads ${offset}+${required} bytes of ${dataLength}`)
  return need.failed
}

function linearToTexture(bytes: Uint8Array, layout: { offset: number; bytesPerRow: number; rowsPerImage: number }, t: FakeTexture, level: number, at: [number, number, number], size: [number, number, number]): void {
  const bpt = FORMATS[t.format].bytes
  const w = t.levelSize(level)[0]
  for (let z = 0; z < size[2]; z++) {
    const dst = t.sub(level, at[2] + z)
    for (let y = 0; y < size[1]; y++) {
      const from = layout.offset + z * layout.rowsPerImage * layout.bytesPerRow + y * layout.bytesPerRow
      dst.set(bytes.subarray(from, from + size[0] * bpt), ((at[1] + y) * w + at[0]) * bpt)
    }
  }
}

class FakeComputePass extends FakeEncoderBase {
  readonly parent: FakeCommandEncoder
  readonly bindings = new Bindings()
  readonly commands: (() => void)[] = []
  pipeline: FakeComputePipeline | null = null
  constructor(gpu: FakeGpu, label: string | undefined, parent: FakeCommandEncoder) {
    super(gpu, label)
    this.parent = parent
  }
  get kindName(): string { return 'compute' }

  setPipeline(pipeline: GPUComputePipeline): void {
    if (!this.enter('compute.setPipeline')) return
    const p = pipeline as unknown as FakeComputePipeline
    if (!(p instanceof FakeComputePipeline)) throw new TypeError('setPipeline takes a GPUComputePipeline')
    if (!p.usable(this.gpu)) return this.invalidate(`${p.name} is invalid`)
    this.pipeline = p
  }
  setBindGroup(index: number, group: GPUBindGroup | null, data?: Iterable<number> | Uint32Array, start?: number, length?: number): void {
    if (!this.enter('compute.setBindGroup')) return
    const problem = this.bindings.set(this.gpu, index, group, data, start, length)
    if (problem) this.invalidate(problem)
  }

  // WebGPU §16.1.2: each dispatch is its own usage scope.
  dispatchWorkgroups(x: number, y = 1, z = 1): void {
    if (!this.enter('compute.dispatchWorkgroups')) return
    const problem = this.dispatchProblem(null)
    const max = this.gpu.limits.maxComputeWorkgroupsPerDimension
    if (problem) return this.invalidate(problem)
    if (x > max || y > max || z > max) return this.invalidate(`dispatch ${x}x${y}x${z} passes maxComputeWorkgroupsPerDimension (${max})`)
    this.record('dispatch', [x, y, z])
  }
  dispatchWorkgroupsIndirect(indirectBuffer: GPUBuffer, indirectOffset: number): void {
    if (!this.enter('compute.dispatchWorkgroupsIndirect')) return
    const b = indirectBuffer as unknown as FakeBuffer
    if (!(b instanceof FakeBuffer)) throw new TypeError('dispatchWorkgroupsIndirect takes a GPUBuffer')
    const need = new Need()
    need.ok(b.usable(this.gpu), `${b.name} is invalid`)
    need.ok((b.usage & BUFFER_USAGE.INDIRECT) !== 0, `${b.name} has no INDIRECT usage`)
    need.ok(indirectOffset + 12 <= b.size, `indirect offset ${indirectOffset} + 12 passes ${b.name}'s ${b.size} bytes`)
    need.ok(indirectOffset % 4 === 0, `indirect offset ${indirectOffset} is not a multiple of 4`)
    const problem = this.dispatchProblem(b) ?? need.failed
    if (problem) return this.invalidate(problem)
    this.parent.useBuffer(b)
    this.record('dispatchIndirect', [indirectOffset], b, indirectOffset)
  }
  private dispatchProblem(indirect: FakeBuffer | null): string | null {
    const p = this.pipeline
    if (!p) return 'a dispatch with no pipeline set'
    const scope = new UsageScope()
    this.bindings.used(p, scope.add)
    if (indirect) scope.add(bufKey(indirect), 'input')
    return scope.problem() ?? this.bindings.problem(this.gpu, p)
  }
  private record(op: string, args: number[], indirect?: FakeBuffer, offset = 0): void {
    const pipeline = this.pipeline
    const groups = [...this.bindings.groups]
    const offsets = [...this.bindings.offsets]
    for (const g of groups) if (g) usedBy(g, this.parent)
    this.commands.push(() => {
      const a = indirect ? [...new Uint32Array(indirect.bytes.slice(offset, offset + 12).buffer)] : args
      // WebGPU §16.1.2 dispatchWorkgroupsIndirect, queue timeline: a count past the limit runs nothing.
      const max = this.gpu.limits.maxComputeWorkgroupsPerDimension
      if (indirect && a.some((n) => n > max)) {
        this.gpu.executed.push({ op, args: a, pipeline, groups, skipped: true })
        return
      }
      this.gpu.executed.push({ op, args: a, pipeline, groups })
      this.gpu.runDispatch?.({ pipeline, counts: a, bytes: (group, binding) => boundBytes(groups[group], offsets[group] ?? [], binding) })
    })
  }

  // WebGPU §16.1.3 end.
  end(): void {
    this.gpu.log('compute.end')
    if (this.state !== 'open' || this.parent.state !== 'locked') { this.gpu.validation(`end on ${this.name}, which is not open`); return }
    this.state = 'ended'
    this.parent.state = 'open'
    if (!this.valid || this.debug > 0) return this.parent.invalidate(this.why ?? 'a compute pass ended with a debug group open')
    this.parent.commands.push(...this.commands)
  }
}

/** The live bytes a buffer binding of a group covers, with the group's dynamic offsets applied (runDispatch). */
function boundBytes(g: FakeBindGroup | undefined, offsets: readonly number[], binding: number): Uint8Array | null {
  if (!g) return null
  let k = 0
  for (const b of g.bound) {
    const dyn = b.entry.dynamic && b.buffer ? (offsets[k++] ?? 0) : 0
    if (b.binding === binding) return b.buffer ? b.buffer.bytes.subarray(b.offset + dyn, b.offset + dyn + b.size) : null
  }
  return null
}

function usedBy(g: FakeBindGroup, enc: FakeCommandEncoder): void {
  for (const b of g.bound) {
    if (b.buffer) enc.useBuffer(b.buffer)
    if (b.view) enc.useTexture(b.view.texture)
  }
}

class FakeRenderPass extends FakeEncoderBase {
  readonly parent: FakeCommandEncoder
  readonly bindings = new Bindings()
  readonly scope = new UsageScope()
  readonly commands: (() => void)[] = []
  layout: { colors: (string | null)[]; depth: string | null; samples: number } = { colors: [], depth: null, samples: 1 }
  attachments: Attachment[] = []
  depthReadOnly = false
  extent: [number, number] = [0, 0]
  pipeline: FakeRenderPipeline | null = null
  vertex = new Map<number, { buffer: FakeBuffer; offset: number; size: number }>()
  index: { buffer: FakeBuffer; format: GPUIndexFormat; offset: number; size: number } | null = null
  /** The dynamic state draws see: a pass starts with the viewport and scissor over its attachments and a zero blend constant (§17.1.1). */
  viewport: readonly number[] = [0, 0, 0, 0, 0, 1]
  scissor: readonly number[] = [0, 0, 0, 0]
  blend: readonly number[] = [0, 0, 0, 0]
  constructor(gpu: FakeGpu, label: string | undefined, parent: FakeCommandEncoder) {
    super(gpu, label)
    this.parent = parent
  }
  get kindName(): string { return 'pass' }

  // WebGPU §17.2 setPipeline: the pipeline's attachment state equals the pass's (§17.1.1.4).
  setPipeline(pipeline: GPURenderPipeline): void {
    if (!this.enter('pass.setPipeline')) return
    const p = pipeline as unknown as FakeRenderPipeline
    if (!(p instanceof FakeRenderPipeline)) throw new TypeError('setPipeline takes a GPURenderPipeline')
    const need = new Need()
    need.ok(p.usable(this.gpu), `${p.name} is invalid`)
    need.ok(JSON.stringify(trimNulls(p.colors)) === JSON.stringify(this.layout.colors) && p.depth === this.layout.depth && p.samples === this.layout.samples,
      `${p.name} renders to ${JSON.stringify([trimNulls(p.colors), p.depth, p.samples])}, the pass has ${JSON.stringify([this.layout.colors, this.layout.depth, this.layout.samples])}`)
    need.ok(!p.writesDepth || !this.depthReadOnly, `${p.name} writes depth into a read-only depth attachment`)
    if (need.failed) return this.invalidate(need.failed)
    this.pipeline = p
  }
  setBindGroup(index: number, group: GPUBindGroup | null, data?: Iterable<number> | Uint32Array, start?: number, length?: number): void {
    if (!this.enter('pass.setBindGroup')) return
    const problem = this.bindings.set(this.gpu, index, group, data, start, length)
    if (problem) return this.invalidate(problem)
    const g = this.bindings.groups[index]
    if (g) { g.usages(this.scope.add); usedBy(g, this.parent) } // a render pass's usage scope takes what is set (§3.4.4)
  }
  setVertexBuffer(slot: number, buffer: GPUBuffer | null, offset = 0, size?: number): void {
    if (!this.enter('pass.setVertexBuffer')) return
    const b = buffer as unknown as FakeBuffer | null
    const bufferSize = b ? b.size : 0
    const n = size ?? Math.max(0, bufferSize - offset)
    const need = new Need()
    need.ok(slot < this.gpu.limits.maxVertexBuffers, `vertex buffer slot ${slot} reaches maxVertexBuffers`)
    need.ok(offset % 4 === 0, `vertex buffer offset ${offset} is not a multiple of 4`)
    need.ok(offset + n <= bufferSize, `vertex buffer range ${offset}+${n} passes ${bufferSize} bytes`)
    if (b) {
      if (!(b instanceof FakeBuffer)) throw new TypeError('setVertexBuffer takes a GPUBuffer')
      need.ok(b.usable(this.gpu), `${b.name} is invalid`)
      need.ok((b.usage & BUFFER_USAGE.VERTEX) !== 0, `${b.name} has no VERTEX usage`)
    }
    if (need.failed) return this.invalidate(need.failed)
    if (!b) { this.vertex.delete(slot); return }
    this.scope.add(bufKey(b), 'input')
    this.parent.useBuffer(b)
    this.vertex.set(slot, { buffer: b, offset, size: n })
  }
  setIndexBuffer(buffer: GPUBuffer, format: GPUIndexFormat, offset = 0, size?: number): void {
    if (!this.enter('pass.setIndexBuffer')) return
    const b = buffer as unknown as FakeBuffer
    if (!(b instanceof FakeBuffer)) throw new TypeError('setIndexBuffer takes a GPUBuffer')
    const n = size ?? Math.max(0, b.size - offset)
    const need = new Need()
    need.ok(b.usable(this.gpu), `${b.name} is invalid`)
    need.ok((b.usage & BUFFER_USAGE.INDEX) !== 0, `${b.name} has no INDEX usage`)
    need.ok(offset % (format === 'uint16' ? 2 : 4) === 0, `index buffer offset ${offset} is not a multiple of the ${format} size`)
    need.ok(offset + n <= b.size, `index buffer range ${offset}+${n} passes ${b.name}'s ${b.size} bytes`)
    if (need.failed) return this.invalidate(need.failed)
    this.scope.add(bufKey(b), 'input')
    this.parent.useBuffer(b)
    this.index = { buffer: b, format, offset, size: n }
  }

  /** "valid to draw" (WebGPU §17.2.1). */
  private drawProblem(): string | null {
    const p = this.pipeline
    if (!p) return 'a draw with no pipeline set'
    const groups = this.bindings.problem(this.gpu, p)
    if (groups) return groups
    for (let s = 0; s < p.buffers.length; s++) if (p.buffers[s] && !this.vertex.has(s)) return `no vertex buffer is set at slot ${s}, which ${p.name} reads`
    const groupSpace = this.bindings.groups.reduce((m, g, i) => (g ? i + 1 : m), 0)
    const vertexSpace = Math.max(0, ...[...this.vertex.keys()].map((k) => k + 1))
    if (groupSpace + vertexSpace > this.gpu.limits.maxBindGroupsPlusVertexBuffers) return 'bind groups and vertex buffers pass maxBindGroupsPlusVertexBuffers'
    return null
  }
  /** The vertex range check of a direct draw, for the buffers of one step mode. */
  private rangeProblem(step: GPUVertexStepMode, first: number, count: number): string | null {
    const p = this.pipeline as FakeRenderPipeline
    for (let s = 0; s < p.buffers.length; s++) {
      const l = p.buffers[s]
      if (!l || l.step !== step) continue
      const strideCount = first + count
      const size = this.vertex.get(s)?.size ?? 0
      if (strideCount !== 0 && (strideCount - 1) * l.stride + l.lastStride > size) return `the ${step} range ${first}+${count} reads past the ${size} bytes bound at vertex slot ${s}`
    }
    return null
  }
  private indexedProblem(): string | null {
    const p = this.pipeline as FakeRenderPipeline
    if (!this.index) return 'an indexed draw with no index buffer set'
    if ((p.topology === 'triangle-strip' || p.topology === 'line-strip') && this.index.format !== p.stripIndexFormat) return `the index format ${this.index.format} is not ${p.name}'s stripIndexFormat ${p.stripIndexFormat}`
    return null
  }
  draw(vertexCount: number, instanceCount = 1, firstVertex = 0, firstInstance = 0): void {
    if (!this.enter('pass.draw')) return
    const problem = this.drawProblem() ?? this.rangeProblem('vertex', firstVertex, vertexCount) ?? this.rangeProblem('instance', firstInstance, instanceCount)
    if (problem) return this.invalidate(problem)
    this.record('draw', [vertexCount, instanceCount, firstVertex, firstInstance])
  }
  drawIndexed(indexCount: number, instanceCount = 1, firstIndex = 0, baseVertex = 0, firstInstance = 0): void {
    if (!this.enter('pass.drawIndexed')) return
    let problem = this.drawProblem() ?? this.indexedProblem()
    if (!problem && this.index) {
      const count = Math.floor(this.index.size / (this.index.format === 'uint16' ? 2 : 4))
      if (firstIndex + indexCount > count) problem = `indices ${firstIndex}+${indexCount} pass the ${count} the index buffer holds`
    }
    problem ??= this.rangeProblem('instance', firstInstance, instanceCount)
    if (problem) return this.invalidate(problem)
    this.record('drawIndexed', [indexCount, instanceCount, firstIndex, baseVertex, firstInstance])
  }
  drawIndirect(indirectBuffer: GPUBuffer, indirectOffset: number): void { this.indirect('drawIndirect', indirectBuffer, indirectOffset, 16) }
  drawIndexedIndirect(indirectBuffer: GPUBuffer, indirectOffset: number): void { this.indirect('drawIndexedIndirect', indirectBuffer, indirectOffset, 20) }
  private indirect(op: string, buffer: GPUBuffer, offset: number, bytes: number): void {
    if (!this.enter(`pass.${op}`)) return
    const b = buffer as unknown as FakeBuffer
    if (!(b instanceof FakeBuffer)) throw new TypeError(`${op} takes a GPUBuffer`)
    const need = new Need()
    const problem = this.drawProblem() ?? (op === 'drawIndexedIndirect' ? this.indexedProblem() : null)
    need.ok(problem === null, problem ?? '')
    need.ok(b.usable(this.gpu), `${b.name} is invalid`)
    need.ok((b.usage & BUFFER_USAGE.INDIRECT) !== 0, `${b.name} has no INDIRECT usage`)
    need.ok(offset + bytes <= b.size, `indirect offset ${offset} + ${bytes} passes ${b.name}'s ${b.size} bytes`)
    need.ok(offset % 4 === 0, `indirect offset ${offset} is not a multiple of 4`)
    if (need.failed) return this.invalidate(need.failed)
    this.scope.add(bufKey(b), 'input')
    this.parent.useBuffer(b)
    this.record(op, [], b, offset, bytes)
  }
  private record(op: string, args: number[], indirect?: FakeBuffer, offset = 0, bytes = 0): void {
    const pipeline = this.pipeline
    const groups = [...this.bindings.groups]
    const vertex = [...this.vertex.entries()].sort((a, b) => a[0] - b[0]).map(([slot, v]) => ({ slot, ...v }))
    const index = this.index ? { ...this.index } : null
    const { viewport, scissor, blend } = this
    const firstInstanceOk = this.gpu.features.has('indirect-first-instance')
    this.commands.push(() => {
      if (!indirect) { this.gpu.executed.push({ op, args, pipeline, groups, vertex, index, viewport, scissor, blend }); return }
      const a = [...new Uint32Array(indirect.bytes.slice(offset, offset + bytes).buffer)]
      if (op === 'drawIndexedIndirect') a[3] = a[3] | 0
      const fi = a[a.length - 1]
      this.gpu.executed.push({ op, args: a, pipeline, groups, vertex, index, viewport, scissor, blend, skipped: fi !== 0 && !firstInstanceOk })
    })
  }

  // WebGPU §17.2.2 setViewport and setScissorRect.
  setViewport(x: number, y: number, width: number, height: number, minDepth: number, maxDepth: number): void {
    if (!this.enter('pass.setViewport')) return
    const max = this.gpu.limits.maxTextureDimension2D
    const range = max * 2
    const ok = x >= -range && y >= -range && width >= 0 && width <= max && height >= 0 && height <= max && x + width <= range - 1 && y + height <= range - 1 && minDepth >= 0 && minDepth <= 1 && maxDepth >= 0 && maxDepth <= 1 && minDepth <= maxDepth
    if (!ok) return this.invalidate(`viewport ${[x, y, width, height, minDepth, maxDepth].join(', ')} is out of range`)
    this.viewport = [x, y, width, height, minDepth, maxDepth]
  }
  setScissorRect(x: number, y: number, width: number, height: number): void {
    if (!this.enter('pass.setScissorRect')) return
    if (x + width > this.extent[0] || y + height > this.extent[1]) return this.invalidate(`scissor ${[x, y, width, height].join(', ')} passes the ${this.extent.join('x')} attachments`)
    this.scissor = [x, y, width, height]
  }
  setBlendConstant(color: GPUColor): void {
    const c = colorOf(color)
    if (this.enter('pass.setBlendConstant')) this.blend = c
  }
  setStencilReference(_reference: number): void { this.enter('pass.setStencilReference') }

  // WebGPU §17.1.2 end: the pass's usage scope is validated here.
  end(): void {
    this.gpu.log('pass.end')
    if (this.state !== 'open' || this.parent.state !== 'locked') { this.gpu.validation(`end on ${this.name}, which is not open`); return }
    this.state = 'ended'
    this.parent.state = 'open'
    const problem = !this.valid ? (this.why ?? 'the pass is invalid') : this.scope.problem() ?? (this.debug > 0 ? 'a render pass ended with a debug group open' : null)
    if (problem) return this.parent.invalidate(problem)
    const attachments = this.attachments
    this.parent.commands.push(() => {
      for (const a of attachments) {
        const t = a.view.texture
        const sub = t.sub(a.view.info.base, a.view.info.layer)
        if (a.load === 'clear' && a.clear) for (let o = 0; o < sub.length; o += a.clear.length) sub.set(a.clear, o)
      }
      this.gpu.executed.push({ op: 'beginRenderPass', args: [attachments.length] })
    }, ...this.commands, () => {
      for (const a of attachments) {
        const sub = a.view.texture.sub(a.view.info.base, a.view.info.layer)
        if (a.resolve) a.resolve.texture.sub(a.resolve.info.base, a.resolve.info.layer).set(sub)
        if (a.store === 'discard') sub.fill(0)
      }
      this.gpu.executed.push({ op: 'endRenderPass', args: [] })
    })
  }
}

class FakeQueue extends FakeObject {
  // WebGPU §19.2 writeBuffer: content-timeline checks throw an OperationError; device-timeline checks are validation.
  writeBuffer(buffer: GPUBuffer, bufferOffset: number, data: BufferSource | SharedArrayBuffer, dataOffset = 0, size?: number): void {
    const gpu = this.gpu
    gpu.log('queue.writeBuffer')
    const el = ArrayBuffer.isView(data) && !(data instanceof DataView) ? (data as unknown as { BYTES_PER_ELEMENT: number }).BYTES_PER_ELEMENT : 1
    const bytes = ArrayBuffer.isView(data) ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength) : new Uint8Array(data)
    const dataSize = bytes.length / el
    const contents = size ?? dataSize - dataOffset
    if (contents < 0 || dataOffset + contents > dataSize) throw opError(`writeBuffer reads elements ${dataOffset}+${contents} of ${dataSize}`)
    if ((contents * el) % 4 !== 0) throw opError(`writeBuffer size ${contents * el} is not a multiple of 4 bytes`)
    const b = buffer as unknown as FakeBuffer
    if (!(b instanceof FakeBuffer)) throw new TypeError('writeBuffer takes a GPUBuffer')
    const n = contents * el
    const need = new Need()
    need.ok(b.usable(gpu), `${b.name} is invalid`)
    need.ok(b.state === 'available', `${b.name} is ${b.state === 'unavailable' ? 'mapped' : b.state}`)
    need.ok((b.usage & BUFFER_USAGE.COPY_DST) !== 0, `${b.name} has no COPY_DST usage`)
    need.ok(bufferOffset % 4 === 0, `writeBuffer offset ${bufferOffset} is not a multiple of 4`)
    need.ok(bufferOffset + n <= b.size, `writeBuffer range ${bufferOffset}+${n} passes ${b.name}'s ${b.size} bytes`)
    if (need.failed) return gpu.validation(need.failed)
    b.bytes.set(bytes.subarray(dataOffset * el, dataOffset * el + n), bufferOffset)
    gpu.executed.push({ op: 'writeBuffer', args: [bufferOffset, n] })
  }

  // WebGPU §19.2 writeTexture: no alignment of bytesPerRow or offset.
  writeTexture(destination: GPUTexelCopyTextureInfo, data: BufferSource | SharedArrayBuffer, dataLayout: GPUTexelCopyBufferLayout, size: GPUExtent3D): void {
    const gpu = this.gpu
    const at = origin3(destination.origin)
    const sz = extent3(size)
    gpu.log('queue.writeTexture')
    const bytes = ArrayBuffer.isView(data) ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength).slice() : new Uint8Array(data).slice()
    const t = destination.texture as unknown as FakeTexture
    if (!(t instanceof FakeTexture)) throw new TypeError('writeTexture takes a GPUTexture')
    const problem = t.destroyed ? `${t.name} is destroyed` : textureBufferCopy(gpu, t, destination, at, dataLayout, bytes.length, sz, TEXTURE_USAGE.COPY_DST, false)
    if (problem) return gpu.validation(problem)
    const level = destination.mipLevel ?? 0
    linearToTexture(bytes, { offset: dataLayout.offset ?? 0, bytesPerRow: dataLayout.bytesPerRow ?? 0, rowsPerImage: dataLayout.rowsPerImage ?? sz[1] }, t, level, at, sz)
    gpu.executed.push({ op: 'writeTexture', args: [dataLayout.offset ?? 0, dataLayout.bytesPerRow ?? 0, level, ...at, ...sz] })
  }

  // WebGPU §19.2 submit. As in Chromium, every buffer and texture the command buffers use (not only those in bind
  // groups) must be available: not destroyed, and no buffer mapped or with a map pending.
  submit(commandBuffers: Iterable<GPUCommandBuffer>): void {
    const gpu = this.gpu
    gpu.log('queue.submit')
    const cbs = [...commandBuffers] as unknown as FakeCommandBuffer[]
    const need = new Need()
    need.ok(new Set(cbs).size === cbs.length, 'one command buffer is submitted twice in one submit')
    for (const cb of cbs) {
      if (!(cb instanceof FakeCommandBuffer)) throw new TypeError('submit takes GPUCommandBuffers')
      need.ok(cb.usable(gpu), `${cb.name} is invalid or was submitted already`)
      for (const b of cb.buffers) need.ok(b.state === 'available', `${b.name} is ${b.state === 'unavailable' ? 'mapped' : b.state} at submit`)
      for (const t of cb.textures) need.ok(!t.destroyed, `${t.name} is destroyed at submit`)
    }
    for (const cb of cbs) cb.valid = false
    if (need.failed) return gpu.validation(need.failed)
    gpu.submits++
    for (const cb of cbs) for (const c of cb.commands) c()
  }

  // WebGPU §19.2: resolves once the work submitted so far is done (on flush()).
  onSubmittedWorkDone(): Promise<undefined> {
    this.gpu.log('queue.onSubmittedWorkDone')
    return new Promise((resolve) => this.gpu.defer('done', () => resolve(undefined)))
  }
  copyExternalImageToTexture(): void { throw new Error('the fake does not model copyExternalImageToTexture') }
}

/** Counts slots toward the binding slot limits (WebGPU §8.1.1 "exceeds the binding slot limits"). */
function slotProblem(entries: readonly LayoutEntry[], lim: FakeLimits): string | null {
  const dynU = entries.filter((e) => e.kind === 'buffer' && e.dynamic && e.type === 'uniform').length
  const dynS = entries.filter((e) => e.kind === 'buffer' && e.dynamic && e.type !== 'uniform').length
  if (dynU > lim.maxDynamicUniformBuffersPerPipelineLayout) return `${dynU} dynamic uniform buffers pass maxDynamicUniformBuffersPerPipelineLayout (${lim.maxDynamicUniformBuffersPerPipelineLayout})`
  if (dynS > lim.maxDynamicStorageBuffersPerPipelineLayout) return `${dynS} dynamic storage buffers pass maxDynamicStorageBuffersPerPipelineLayout (${lim.maxDynamicStorageBuffersPerPipelineLayout})`
  for (const [stage, name] of [[SHADER_STAGE.VERTEX, 'vertex'], [SHADER_STAGE.FRAGMENT, 'fragment'], [SHADER_STAGE.COMPUTE, 'compute']] as const) {
    const seen = entries.filter((e) => (e.visibility & stage) !== 0)
    const count = (f: (e: LayoutEntry) => boolean) => seen.filter(f).length
    const checks: [number, number, string][] = [
      [count((e) => e.kind === 'buffer' && e.type === 'uniform'), lim.maxUniformBuffersPerShaderStage, 'maxUniformBuffersPerShaderStage'],
      [count((e) => e.kind === 'buffer' && e.type !== 'uniform'), lim.maxStorageBuffersPerShaderStage, 'maxStorageBuffersPerShaderStage'],
      [count((e) => e.kind === 'sampler'), lim.maxSamplersPerShaderStage, 'maxSamplersPerShaderStage'],
      [count((e) => e.kind === 'texture'), lim.maxSampledTexturesPerShaderStage, 'maxSampledTexturesPerShaderStage'],
      [count((e) => e.kind === 'storageTexture'), lim.maxStorageTexturesPerShaderStage, 'maxStorageTexturesPerShaderStage'],
    ]
    for (const [n, max, limit] of checks) if (n > max) return `${n} bindings in the ${name} stage pass ${limit} (${max})`
  }
  return null
}

class FakeDevice extends FakeObject {
  readonly queue: FakeQueue
  readonly lost: Promise<{ readonly reason: string; readonly message: string }>
  onuncapturederror: ((e: { error: FakeGpuError }) => void) | null = null
  constructor(gpu: FakeGpu, label: string | undefined, lost: FakeDevice['lost']) {
    super(gpu, label)
    this.queue = new FakeQueue(gpu, 'queue')
    this.lost = lost
  }
  get limits(): FakeLimits { return this.gpu.limits }
  get features(): ReadonlySet<string> { return this.gpu.features }
  get adapterInfo(): FakeGpu['adapterInfo'] { return this.gpu.adapterInfo }
  addEventListener(type: string, fn: (e: { error: FakeGpuError }) => void): void { if (type === 'uncapturederror') this.gpu.listeners.add(fn) }
  removeEventListener(type: string, fn: (e: { error: FakeGpuError }) => void): void { if (type === 'uncapturederror') this.gpu.listeners.delete(fn) }

  // WebGPU §22.3 error scopes.
  pushErrorScope(filter: GPUErrorFilter): void {
    if (filter !== 'validation' && filter !== 'out-of-memory' && filter !== 'internal') throw new TypeError(`no error filter '${filter}'`)
    this.gpu.scopes.push({ filter, errors: [] })
    this.gpu.log('device.pushErrorScope')
  }
  popErrorScope(): Promise<FakeGpuError | null> {
    const gpu = this.gpu
    gpu.log('device.popErrorScope')
    if (gpu.isLost) return new Promise((resolve) => gpu.defer('scope', () => resolve(null)))
    const scope = gpu.scopes.pop()
    const fail = gpu.takeFailure('scope')
    return new Promise((resolve, reject) => gpu.defer('scope', () => {
      if (!scope) reject(opError('popErrorScope with no error scope pushed'))
      else if (fail) reject(opError('popErrorScope failed (injected)'))
      else resolve(scope.errors[0] ?? null)
    }))
  }

  // WebGPU §5.1.3 createBuffer.
  createBuffer(d: GPUBufferDescriptor): GPUBuffer {
    const gpu = this.gpu
    gpu.log('device.createBuffer')
    if (d.mappedAtCreation && d.size % 4 !== 0) throw new RangeError(`a buffer mapped at creation has a size that is a multiple of 4, not ${d.size}`)
    const b = new FakeBuffer(gpu, d)
    const u = d.usage
    const need = new Need()
    need.ok(u !== 0, 'buffer usage is 0')
    need.ok((u & ~0x3ff) === 0, `buffer usage ${u} has unknown bits`)
    need.ok(!(u & BUFFER_USAGE.MAP_READ) || (u & ~(BUFFER_USAGE.MAP_READ | BUFFER_USAGE.COPY_DST)) === 0, 'MAP_READ is combined with a usage other than COPY_DST')
    need.ok(!(u & BUFFER_USAGE.MAP_WRITE) || (u & ~(BUFFER_USAGE.MAP_WRITE | BUFFER_USAGE.COPY_SRC)) === 0, 'MAP_WRITE is combined with a usage other than COPY_SRC')
    need.ok(d.size <= gpu.limits.maxBufferSize, `buffer size ${d.size} passes maxBufferSize (${gpu.limits.maxBufferSize})`)
    if (need.failed) gpu.invalid(b, need.failed)
    else b.bytes = new Uint8Array(d.size)
    if (d.mappedAtCreation) {
      b.mapping = { mode: MAP_MODE.WRITE, start: 0, end: d.size, data: new Uint8Array(d.size), views: [] }
      b.state = 'unavailable'
    }
    gpu.buffers.add(b)
    return b as unknown as GPUBuffer
  }

  // WebGPU §6.1.3 createTexture ("validating GPUTextureDescriptor").
  createTexture(d: GPUTextureDescriptor): GPUTexture {
    const gpu = this.gpu
    gpu.log('device.createTexture')
    const size = extent3(d.size)
    if ((d.dimension ?? '2d') !== '2d') throw new Error(`the fake models 2d textures only, not ${d.dimension}`)
    const caps = FORMATS[d.format]
    if (!caps) throw new Error(`the fake does not model the format ${d.format}`)
    const t = new FakeTexture(gpu, d, size)
    const lim = gpu.limits
    const u = d.usage
    const levels = t.mipLevelCount
    const maxLevels = Math.floor(Math.log2(Math.max(size[0], size[1], 1))) + 1
    const need = new Need()
    need.ok(u !== 0, 'texture usage is 0')
    need.ok((u & ~0x1f) === 0, `texture usage ${u} has unknown bits`)
    need.ok(size[0] > 0 && size[1] > 0 && size[2] > 0, `texture size ${size.join('x')} has a zero`)
    need.ok(levels > 0, 'mipLevelCount is 0')
    need.ok(t.sampleCount === 1 || t.sampleCount === 4, `sampleCount ${t.sampleCount} is neither 1 nor 4`)
    need.ok(size[0] <= lim.maxTextureDimension2D && size[1] <= lim.maxTextureDimension2D, `texture size ${size[0]}x${size[1]} passes maxTextureDimension2D (${lim.maxTextureDimension2D})`)
    need.ok(size[2] <= lim.maxTextureArrayLayers, `${size[2]} layers pass maxTextureArrayLayers (${lim.maxTextureArrayLayers})`)
    if (t.sampleCount > 1) {
      need.ok(levels === 1, 'a multisampled texture has one level')
      need.ok(size[2] === 1, 'a multisampled texture has one layer')
      need.ok(!(u & TEXTURE_USAGE.STORAGE_BINDING), 'a multisampled texture has no STORAGE_BINDING usage')
      need.ok((u & TEXTURE_USAGE.RENDER_ATTACHMENT) !== 0, 'a multisampled texture needs RENDER_ATTACHMENT usage')
      need.ok(caps.ms, `${d.format} does not support multisampling`)
    }
    need.ok(levels <= maxLevels, `mipLevelCount ${levels} passes the ${maxLevels} levels of ${size[0]}x${size[1]}`)
    need.ok(!(u & TEXTURE_USAGE.RENDER_ATTACHMENT) || caps.render, `${d.format} is not renderable`)
    need.ok(!(u & TEXTURE_USAGE.STORAGE_BINDING) || gpu.storageFormat(d.format), `${d.format} has no storage usage`)
    for (const f of t.viewFormats) need.ok(f === d.format || f.replace(/-srgb$/, '') === d.format.replace(/-srgb$/, ''), `view format ${f} is not compatible with ${d.format}`)
    if (need.failed) gpu.invalid(t, need.failed)
    else for (let l = 0; l < levels; l++) {
      const [w, h] = t.levelSize(l)
      for (let a = 0; a < size[2]; a++) t.data.push(new Uint8Array(w * h * caps.bytes))
    }
    return t as unknown as GPUTexture
  }

  // WebGPU §7.1.2 createSampler.
  createSampler(d: GPUSamplerDescriptor = {}): GPUSampler {
    const gpu = this.gpu
    gpu.log('device.createSampler')
    const s = new FakeSampler(gpu, d)
    const lodMin = d.lodMinClamp ?? 0
    const lodMax = d.lodMaxClamp ?? 32
    const aniso = d.maxAnisotropy ?? 1
    const need = new Need()
    need.ok(lodMin >= 0, `lodMinClamp ${lodMin} is negative`)
    need.ok(lodMax >= lodMin, `lodMaxClamp ${lodMax} is below lodMinClamp ${lodMin}`)
    need.ok(aniso >= 1, `maxAnisotropy ${aniso} is below 1`)
    need.ok(aniso <= 1 || (d.magFilter === 'linear' && d.minFilter === 'linear' && d.mipmapFilter === 'linear'), 'maxAnisotropy above 1 needs every filter linear')
    if (need.failed) gpu.invalid(s, need.failed)
    return s as unknown as GPUSampler
  }

  // WebGPU §8.1.1 createBindGroupLayout.
  createBindGroupLayout(d: GPUBindGroupLayoutDescriptor): GPUBindGroupLayout {
    const gpu = this.gpu
    gpu.log('device.createBindGroupLayout')
    const need = new Need()
    const entries: LayoutEntry[] = []
    for (const e of d.entries) {
      const kinds = (['buffer', 'sampler', 'texture', 'storageTexture', 'externalTexture'] as const).filter((k) => e[k] !== undefined)
      need.ok(kinds.length === 1, `binding ${e.binding} names ${kinds.length} resource types, not exactly one`)
      need.ok(e.binding < gpu.limits.maxBindingsPerBindGroup, `binding ${e.binding} reaches maxBindingsPerBindGroup (${gpu.limits.maxBindingsPerBindGroup})`)
      need.ok((e.visibility & ~7) === 0, `visibility ${e.visibility} has unknown bits`)
      const kind = kinds[0] === 'externalTexture' || kinds[0] === undefined ? 'buffer' : kinds[0]
      if (kinds[0] === 'externalTexture') need.ok(false, 'the fake does not model external textures')
      const entry: LayoutEntry = {
        binding: e.binding,
        visibility: e.visibility,
        kind,
        type: kind === 'buffer' ? (e.buffer?.type ?? 'uniform') : kind === 'sampler' ? (e.sampler?.type ?? 'filtering') : kind === 'texture' ? (e.texture?.sampleType ?? 'float') : (e.storageTexture?.access ?? 'write-only'),
        dynamic: kind === 'buffer' && e.buffer?.hasDynamicOffset === true,
        minBindingSize: kind === 'buffer' ? (e.buffer?.minBindingSize ?? 0) : 0,
        dims: kind === 'texture' ? (e.texture?.viewDimension ?? '2d') : kind === 'storageTexture' ? (e.storageTexture?.viewDimension ?? '2d') : '',
        multisampled: kind === 'texture' && e.texture?.multisampled === true,
        format: kind === 'storageTexture' ? (e.storageTexture?.format ?? '') : '',
      }
      if (e.visibility & SHADER_STAGE.VERTEX) {
        need.ok(kind !== 'buffer' || entry.type !== 'storage', `binding ${e.binding}: a storage buffer visible to the vertex stage is read-only-storage`)
        need.ok(kind !== 'storageTexture' || entry.type === 'read-only', `binding ${e.binding}: a storage texture visible to the vertex stage is read-only`)
      }
      if (entry.multisampled) need.ok(entry.dims === '2d' && entry.type !== 'float', `binding ${e.binding}: a multisampled texture binding is 2d and not "float"`)
      if (kind === 'storageTexture') {
        need.ok(entry.dims !== 'cube' && entry.dims !== 'cube-array', `binding ${e.binding}: a storage texture is not a cube`)
        need.ok(gpu.storageFormat(entry.format) && (entry.type !== 'read-write' || ['r32float', 'r32uint', 'r32sint'].includes(entry.format)), `binding ${e.binding}: ${entry.format} has no ${entry.type} storage usage`)
      }
      entries.push(entry)
    }
    need.ok(new Set(entries.map((e) => e.binding)).size === entries.length, 'two entries share a binding number')
    const sp = slotProblem(entries, gpu.limits)
    if (sp) need.ok(false, sp)
    const layout = new FakeBindGroupLayout(gpu, d.label, entries)
    if (need.failed) gpu.invalid(layout, need.failed)
    return layout as unknown as GPUBindGroupLayout
  }

  // WebGPU §8.3.1 createPipelineLayout.
  createPipelineLayout(d: GPUPipelineLayoutDescriptor): GPUPipelineLayout {
    const gpu = this.gpu
    gpu.log('device.createPipelineLayout')
    const groups = [...d.bindGroupLayouts].map((g) => (g ?? null) as unknown as FakeBindGroupLayout | null)
    const need = new Need()
    need.ok(groups.length <= gpu.limits.maxBindGroups, `${groups.length} bind group layouts pass maxBindGroups (${gpu.limits.maxBindGroups})`)
    for (const g of groups) if (g) need.ok(g instanceof FakeBindGroupLayout && g.usable(gpu), `${g.name} is invalid`)
    if (!need.failed) {
      const sp = slotProblem(groups.flatMap((g) => (g ? [...g.entries.values()] : [])), gpu.limits)
      if (sp) need.ok(false, sp)
    }
    const layout = new FakePipelineLayout(gpu, d.label, groups)
    if (need.failed) gpu.invalid(layout, need.failed)
    return layout as unknown as GPUPipelineLayout
  }

  // WebGPU §8.2.1 createBindGroup.
  createBindGroup(d: GPUBindGroupDescriptor): GPUBindGroup {
    const gpu = this.gpu
    gpu.log('device.createBindGroup')
    const layout = d.layout as unknown as FakeBindGroupLayout
    if (!(layout instanceof FakeBindGroupLayout)) throw new TypeError('createBindGroup takes a GPUBindGroupLayout')
    const lim = gpu.limits
    const need = new Need()
    const bound: Bound[] = []
    const entries = [...d.entries]
    need.ok(layout.usable(gpu), `${layout.name} is invalid`)
    need.ok(entries.length === layout.entries.size, `${entries.length} entries for a layout of ${layout.entries.size}`)
    for (const e of entries) {
      const le = layout.entries.get(e.binding)
      if (!need.ok(le !== undefined, `binding ${e.binding} is not in the layout`) || !le) continue
      const r = e.resource as unknown
      const at = `binding ${e.binding}`
      if (le.kind === 'sampler') {
        if (!need.ok(r instanceof FakeSampler && r.usable(gpu), `${at} needs a valid GPUSampler`)) continue
        const s = r as FakeSampler
        if (le.type === 'filtering') need.ok(!s.comparison, `${at}: a comparison sampler on a filtering binding`)
        if (le.type === 'non-filtering') need.ok(!s.filtering && !s.comparison, `${at}: a filtering sampler on a non-filtering binding`)
        if (le.type === 'comparison') need.ok(s.comparison, `${at}: a non-comparison sampler on a comparison binding`)
        bound.push({ binding: e.binding, entry: le, offset: 0, size: 0, sampler: s })
      } else if (le.kind === 'texture' || le.kind === 'storageTexture') {
        const v = r instanceof FakeTexture ? r.createView() : r
        if (!need.ok(v instanceof FakeView && v.usable(gpu), `${at} needs a valid GPUTextureView`)) continue
        const view = v as FakeView
        const t = view.texture
        need.ok(le.dims === view.info.dimension, `${at}: a ${view.info.dimension} view on a ${le.dims} binding`)
        if (le.kind === 'texture') {
          need.ok(gpu.sampleTypeFits(le.type, view.info.format), `${at}: sample type ${le.type} does not fit ${view.info.format}`)
          need.ok((view.info.usage & TEXTURE_USAGE.TEXTURE_BINDING) !== 0, `${at}: ${t.name} has no TEXTURE_BINDING usage`)
          need.ok(le.multisampled ? t.sampleCount > 1 : t.sampleCount === 1, `${at}: multisampled ${le.multisampled}, but ${t.name} has ${t.sampleCount} samples`)
        } else {
          need.ok(le.format === view.info.format, `${at}: format ${view.info.format} on a ${le.format} binding`)
          need.ok((view.info.usage & TEXTURE_USAGE.STORAGE_BINDING) !== 0, `${at}: ${t.name} has no STORAGE_BINDING usage`)
          need.ok(view.info.levels === 1, `${at}: a storage texture view of ${view.info.levels} levels`)
        }
        bound.push({ binding: e.binding, entry: le, offset: 0, size: 0, view })
      } else {
        const bb = (r instanceof FakeBuffer ? { buffer: r } : r) as { buffer?: unknown; offset?: number; size?: number }
        const b = bb?.buffer
        if (!need.ok(b instanceof FakeBuffer && b.usable(gpu), `${at} needs a valid GPUBuffer`)) continue
        const buf = b as FakeBuffer
        const offset = bb.offset ?? 0
        const size = bb.size ?? Math.max(0, buf.size - offset)
        need.ok(offset + size <= buf.size && size > 0, `${at}: the range ${offset}+${size} is not a non-empty part of ${buf.name}'s ${buf.size} bytes`)
        need.ok(size >= le.minBindingSize, `${at}: ${size} bytes are below the layout's minBindingSize ${le.minBindingSize}`)
        if (le.type === 'uniform') {
          need.ok((buf.usage & BUFFER_USAGE.UNIFORM) !== 0, `${at}: ${buf.name} has no UNIFORM usage`)
          need.ok(size <= lim.maxUniformBufferBindingSize, `${at}: ${size} bytes pass maxUniformBufferBindingSize (${lim.maxUniformBufferBindingSize})`)
          need.ok(offset % lim.minUniformBufferOffsetAlignment === 0, `${at}: offset ${offset} is not a multiple of ${lim.minUniformBufferOffsetAlignment}`)
        } else {
          need.ok((buf.usage & BUFFER_USAGE.STORAGE) !== 0, `${at}: ${buf.name} has no STORAGE usage`)
          need.ok(size <= lim.maxStorageBufferBindingSize, `${at}: ${size} bytes pass maxStorageBufferBindingSize`)
          need.ok(size % 4 === 0, `${at}: a storage binding of ${size} bytes, not a multiple of 4`)
          need.ok(offset % lim.minStorageBufferOffsetAlignment === 0, `${at}: offset ${offset} is not a multiple of ${lim.minStorageBufferOffsetAlignment}`)
        }
        bound.push({ binding: e.binding, entry: le, buffer: buf, offset, size })
      }
    }
    const group = new FakeBindGroup(gpu, d.label, layout, bound)
    if (need.failed) gpu.invalid(group, need.failed)
    return group as unknown as GPUBindGroup
  }

  // WebGPU §9.1.1 createShaderModule: a module the fake cannot read is refused, with its messages.
  createShaderModule(d: GPUShaderModuleDescriptor): GPUShaderModule {
    const gpu = this.gpu
    gpu.log('device.createShaderModule')
    const m = new FakeShaderModule(gpu, d)
    if (m.reflection.errors.length > 0) gpu.invalid(m, `shader module "${m.label}": ${m.reflection.errors.join('; ')}`)
    return m as unknown as GPUShaderModule
  }

  createComputePipeline(d: GPUComputePipelineDescriptor): GPUComputePipeline {
    this.gpu.log('device.createComputePipeline')
    const [p, problem] = this.computePipeline(d)
    if (problem) this.gpu.invalid(p, problem)
    return p as unknown as GPUComputePipeline
  }
  createRenderPipeline(d: GPURenderPipelineDescriptor): GPURenderPipeline {
    this.gpu.log('device.createRenderPipeline')
    const [p, problem] = this.renderPipeline(d)
    if (problem) this.gpu.invalid(p, problem)
    return p as unknown as GPURenderPipeline
  }
  // WebGPU §10.2.1 / §10.3.1: errors reject the promise with a GPUPipelineError instead of reaching a scope.
  createComputePipelineAsync(d: GPUComputePipelineDescriptor): Promise<GPUComputePipeline> {
    this.gpu.log('device.createComputePipelineAsync')
    return this.later(this.computePipeline(d)) as Promise<GPUComputePipeline>
  }
  createRenderPipelineAsync(d: GPURenderPipelineDescriptor): Promise<GPURenderPipeline> {
    this.gpu.log('device.createRenderPipelineAsync')
    return this.later(this.renderPipeline(d)) as Promise<GPURenderPipeline>
  }
  private later([p, problem]: [FakePipeline, string | null]): Promise<unknown> {
    const gpu = this.gpu
    const fail = gpu.takeFailure('pipeline')
    return new Promise((resolve, reject) => gpu.defer('pipeline', () => {
      if (gpu.isLost) { p.valid = false; resolve(p); return } // a lost device resolves with an invalid pipeline
      if (problem) { p.valid = false; reject(new FakePipelineError(problem, { reason: 'validation' })); return }
      if (fail) { p.valid = false; reject(new FakePipelineError(`${p.name} was refused by the GPU's compiler (injected)`, { reason: 'internal' })); return }
      resolve(p)
    }))
  }

  /** "validating GPUProgrammableStage" (WebGPU §10.1.2), returning the entry point. */
  private stage(stage: 'vertex' | 'fragment' | 'compute', s: GPUProgrammableStage, layout: FakePipelineLayout, into: FakePipeline, need: Need): Entry | null {
    const m = s.module as unknown as FakeShaderModule
    if (!need.ok(m instanceof FakeShaderModule && m.usable(this.gpu), `the ${stage} module is invalid`)) return null
    const candidates = m.reflection.entries.filter((e) => e.stage === stage && (s.entryPoint === undefined || e.name === s.entryPoint))
    if (!need.ok(candidates.length === 1, `the ${stage} module has ${s.entryPoint === undefined ? `${candidates.length} ${stage} entry points, not one` : `no ${stage} entry point ${s.entryPoint}`}`)) return null
    const entry = candidates[0]
    const bit = stage === 'vertex' ? SHADER_STAGE.VERTEX : stage === 'fragment' ? SHADER_STAGE.FRAGMENT : SHADER_STAGE.COMPUTE
    const entryOf = new Map<string, LayoutEntry>()
    for (const r of m.reflection.resources) {
      if (!entry.idents.has(r.name)) continue // only statically used bindings are validated
      const at = `${stage} binding ${r.name} (@group(${r.group}) @binding(${r.binding}))`
      const le = layout.groups[r.group]?.entries.get(r.binding)
      if (!need.ok(le !== undefined, `${at} is not in the pipeline layout`) || !le) continue
      entryOf.set(r.name, le)
      need.ok((le.visibility & bit) !== 0, `${at}: the layout entry is not visible to the ${stage} stage`)
      const ty = m.reflection.typeOf(r.type)
      if (le.kind === 'buffer') {
        const want = le.type === 'uniform' ? 'uniform' : le.type === 'storage' ? 'storage,read_write' : 'storage,read'
        need.ok((r.space === 'uniform' ? 'uniform' : `${r.space},${r.access}`) === want, `${at}: declared ${r.space}${r.access ? `, ${r.access}` : ''} for a ${le.type} layout entry`)
        const size = m.reflection.layoutOf(r.type, r.space, []).size
        const key = `${r.group}:${r.binding}`
        into.minSizes.set(key, Math.max(into.minSizes.get(key) ?? 0, size))
        if (le.minBindingSize > 0) need.ok(le.minBindingSize >= size, `${at}: minBindingSize ${le.minBindingSize} is below the variable's ${size} bytes`)
      } else if (le.kind === 'sampler') {
        need.ok(ty.t === 'sampler' && ty.comparison === (le.type === 'comparison'), `${at}: a ${ty.t} for a ${le.type} sampler entry`)
      } else if (le.kind === 'texture') {
        const name = ty.t === 'texture' ? ty.name : ''
        const sampled = ty.t === 'texture' ? ty.args[0] : undefined
        const dims = name.replace(/^texture_(depth_)?(multisampled_)?/, '')
        need.ok(name !== '' && !name.startsWith('texture_storage'), `${at}: not a sampled texture`)
        need.ok(dims === le.dims.replace('-', '_'), `${at}: ${name} for a ${le.dims} entry`)
        need.ok(name.includes('multisampled') === le.multisampled, `${at}: ${name} for an entry with multisampled ${le.multisampled}`)
        const fits = le.type === 'depth' ? name.startsWith('texture_depth') || sampled === 'f32' : !name.startsWith('texture_depth') && sampled === ({ float: 'f32', 'unfilterable-float': 'f32', sint: 'i32', uint: 'u32' } as Record<string, string>)[le.type]
        need.ok(fits, `${at}: ${name}${sampled ? `<${sampled}>` : ''} for sample type ${le.type}`)
      } else {
        const name = ty.t === 'texture' ? ty.name : ''
        const access = ty.t === 'texture' ? ty.args[1] : undefined
        need.ok(name === `texture_storage_${le.dims.replace('-', '_')}`, `${at}: ${name} for a ${le.dims} storage texture entry`)
        need.ok(ty.t === 'texture' && ty.args[0] === le.format, `${at}: format ${ty.t === 'texture' ? ty.args[0] : ''} for a ${le.format} entry`)
        need.ok(le.type === 'write-only' ? access === 'write' : le.type === 'read-only' ? access === 'read' : access === 'read_write' || access === 'write', `${at}: access ${access} for a ${le.type} entry`)
      }
    }
    for (const [tex, smp] of entry.pairs) {
      const t = entryOf.get(tex)
      const s = entryOf.get(smp)
      if (t?.kind === 'texture' && s?.type === 'filtering') need.ok(t.type === 'float', `${stage}: ${tex} (sample type ${t.type}) is sampled with the filtering sampler ${smp}`)
    }
    return entry
  }

  private computePipeline(d: GPUComputePipelineDescriptor): [FakeComputePipeline, string | null] {
    const gpu = this.gpu
    const p = new FakeComputePipeline(gpu, d.label)
    if (d.layout === 'auto') throw new Error('the fake does not model layout "auto"; the back end makes every layout')
    const layout = d.layout as unknown as FakePipelineLayout
    const need = new Need()
    if (!need.ok(layout instanceof FakePipelineLayout && layout.usable(gpu), 'the pipeline layout is invalid')) return [p, need.failed]
    p.layout = layout
    const entry = this.stage('compute', d.compute, layout, p, need)
    if (entry) {
      const [x, y, z] = entry.workgroup
      const lim = gpu.limits
      need.ok(x >= 1 && y >= 1 && z >= 1 && x <= lim.maxComputeWorkgroupSizeX && y <= lim.maxComputeWorkgroupSizeY && z <= lim.maxComputeWorkgroupSizeZ, `workgroup size ${x}x${y}x${z} passes the device's ${lim.maxComputeWorkgroupSizeX}x${lim.maxComputeWorkgroupSizeY}x${lim.maxComputeWorkgroupSizeZ}`)
      need.ok(x * y * z <= lim.maxComputeInvocationsPerWorkgroup, `${x * y * z} invocations per workgroup pass maxComputeInvocationsPerWorkgroup (${lim.maxComputeInvocationsPerWorkgroup})`)
      p.workgroup = [x, y, z]
    }
    return [p, need.failed]
  }

  private renderPipeline(d: GPURenderPipelineDescriptor): [FakeRenderPipeline, string | null] {
    const gpu = this.gpu
    const lim = gpu.limits
    const p = new FakeRenderPipeline(gpu, d.label)
    if (d.layout === 'auto') throw new Error('the fake does not model layout "auto"; the back end makes every layout')
    const layout = d.layout as unknown as FakePipelineLayout
    const need = new Need()
    if (!need.ok(layout instanceof FakePipelineLayout && layout.usable(gpu), 'the pipeline layout is invalid')) return [p, need.failed]
    p.layout = layout
    // §10.3.7 Vertex state.
    const vertex = this.stage('vertex', d.vertex, layout, p, need)
    const buffers = [...(d.vertex.buffers ?? [])]
    need.ok(buffers.length <= lim.maxVertexBuffers, `${buffers.length} vertex buffers pass maxVertexBuffers`)
    const attrs = new Map<number, GPUVertexAttribute>()
    let total = 0
    p.buffers = buffers.map((b, slot) => {
      if (!b) return null
      need.ok(b.arrayStride <= lim.maxVertexBufferArrayStride && b.arrayStride % 4 === 0, `vertex buffer ${slot}: arrayStride ${b.arrayStride} is above ${lim.maxVertexBufferArrayStride} or not a multiple of 4`)
      let last = 0
      for (const a of b.attributes) {
        total++
        const f = VERTEX_FORMATS[a.format]
        if (!f) throw new Error(`the fake does not model the vertex format ${a.format}`)
        need.ok(a.offset + f[0] <= (b.arrayStride === 0 ? lim.maxVertexBufferArrayStride : b.arrayStride), `vertex buffer ${slot}: an attribute at ${a.offset} of ${f[0]} bytes passes the stride ${b.arrayStride}`)
        need.ok(a.offset % Math.min(4, f[0]) === 0, `vertex buffer ${slot}: attribute offset ${a.offset} is not aligned`)
        need.ok(a.shaderLocation < lim.maxVertexAttributes, `shader location ${a.shaderLocation} reaches maxVertexAttributes`)
        need.ok(!attrs.has(a.shaderLocation), `shader location ${a.shaderLocation} is fed twice`)
        attrs.set(a.shaderLocation, a)
        last = Math.max(last, a.offset + f[0])
      }
      return { stride: b.arrayStride, step: b.stepMode ?? 'vertex', lastStride: last }
    })
    need.ok(total <= lim.maxVertexAttributes, `${total} vertex attributes pass maxVertexAttributes`)
    if (vertex) for (const io of vertex.inputs) {
      const a = attrs.get(io.loc)
      if (!need.ok(a !== undefined, `vertex input @location(${io.loc}) is fed by no attribute`) || !a) continue
      const kind = VERTEX_FORMATS[a.format][1]
      need.ok(io.kind === (kind === 'float' ? 'f32' : kind === 'uint' ? 'u32' : 'i32'), `vertex input @location(${io.loc}) is ${io.kind}, its attribute ${a.format}`)
    }
    // §10.3.2 Primitive state.
    const prim = d.primitive ?? {}
    p.topology = prim.topology ?? 'triangle-list'
    p.stripIndexFormat = prim.stripIndexFormat
    need.ok(p.topology === 'line-strip' || p.topology === 'triangle-strip' || prim.stripIndexFormat === undefined, `stripIndexFormat on a ${p.topology} pipeline`)
    need.ok(prim.unclippedDepth !== true || gpu.features.has('depth-clip-control'), 'unclippedDepth without depth-clip-control')
    // §10.3.6 Depth/stencil state.
    const ds = d.depthStencil
    if (ds) {
      need.ok(FORMATS[ds.format]?.kind === 'depth', `${ds.format} is not a depth format`)
      need.ok(ds.depthWriteEnabled !== undefined, 'a depth format needs depthWriteEnabled')
      need.ok(ds.depthWriteEnabled !== true || ds.depthCompare !== undefined, 'depth writes need depthCompare')
      // None of the modelled formats has a stencil aspect, so stencil state other than the default is refused.
      const plainFace = (f: GPUStencilFaceState | undefined) => f === undefined || ((f.compare ?? 'always') === 'always' && (f.failOp ?? 'keep') === 'keep' && (f.depthFailOp ?? 'keep') === 'keep' && (f.passOp ?? 'keep') === 'keep')
      need.ok(plainFace(ds.stencilFront) && plainFace(ds.stencilBack), `stencil state on ${ds.format}, which has no stencil aspect`)
      p.depth = ds.format
      p.writesDepth = ds.depthWriteEnabled === true
    }
    // §10.3.3 Multisample state.
    p.samples = d.multisample?.count ?? 1
    need.ok(p.samples === 1 || p.samples === 4, `multisample count ${p.samples}`)
    const a2c = d.multisample?.alphaToCoverageEnabled === true
    // "validating GPUMultisampleState" and "validating GPURenderPipelineDescriptor": alpha to coverage needs several
    // samples and a first colour target whose format is blendable and has an alpha channel.
    if (a2c) {
      const first = d.fragment ? [...d.fragment.targets][0] : undefined
      need.ok(p.samples > 1, 'alphaToCoverage on a pipeline of one sample')
      need.ok(first !== undefined && first !== null && FORMATS[first.format]?.channels === 4 && FORMATS[first.format]?.kind === 'float' && gpu.blendable(first.format), 'alphaToCoverage needs a first colour target that is blendable and has alpha')
    }
    // §10.3.4 Fragment state and §10.3.5.1 blend state.
    const frag = d.fragment ? this.stage('fragment', d.fragment, layout, p, need) : null
    const targets = d.fragment ? [...d.fragment.targets] : []
    need.ok(targets.length <= lim.maxColorAttachments, `${targets.length} colour targets pass maxColorAttachments`)
    let bytes = 0
    p.colors = targets.map((c, k) => {
      if (!c) return null
      const caps = FORMATS[c.format]
      if (!need.ok(caps !== undefined && caps.render && caps.kind !== 'depth', `target ${k}: ${c.format} is not a colour renderable format`)) return c.format
      const mask = c.writeMask ?? 0xf
      need.ok(mask < 16, `target ${k}: writeMask ${mask}`)
      if (c.blend) {
        need.ok(gpu.blendable(c.format), `target ${k}: ${c.format} is not blendable`)
        for (const comp of [c.blend.color, c.blend.alpha]) {
          if (comp.operation === 'min' || comp.operation === 'max') need.ok((comp.srcFactor ?? 'one') === 'one' && (comp.dstFactor ?? 'zero') === 'one', `target ${k}: a ${comp.operation} blend takes the factor one`)
        }
      }
      bytes = roundUp(caps.align, bytes) + caps.cost
      const out = frag?.outputs.find((o) => o.loc === k)
      if (out) {
        need.ok(out.comps >= caps.channels, `target ${k}: output @location(${k}) has ${out.comps} components for ${c.format}`)
        const srcAlpha = (f: string | undefined) => f === 'src-alpha' || f === 'one-minus-src-alpha' || f === 'src-alpha-saturated' || f === 'src1-alpha' || f === 'one-minus-src1-alpha'
        if (c.blend && (srcAlpha(c.blend.color.srcFactor) || srcAlpha(c.blend.color.dstFactor))) need.ok(out.comps === 4, `target ${k}: a colour blend that reads the source alpha needs a vec4 output, not ${out.comps} components`)
        need.ok(out.kind === (caps.kind === 'uint' ? 'u32' : caps.kind === 'sint' ? 'i32' : 'f32') || (caps.kind === 'float' && out.kind === 'f16'), `target ${k}: output @location(${k}) is ${out.kind} for ${c.format}`)
      } else need.ok(mask === 0 || frag === null, `target ${k} writes (mask ${mask}) but the fragment stage has no output @location(${k})`)
      return c.format
    })
    if (frag) for (const o of frag.outputs) need.ok(o.loc < lim.maxColorAttachments, `fragment output @location(${o.loc}) reaches maxColorAttachments`)
    need.ok(bytes <= lim.maxColorAttachmentBytesPerSample, `the targets take ${bytes} bytes per sample; the device allows ${lim.maxColorAttachmentBytesPerSample}`)
    need.ok(p.colors.some((c) => c !== null) || ds !== undefined, 'a render pipeline with no attachment')
    if (frag?.builtinsOut.has('frag_depth')) need.ok(ds !== undefined && FORMATS[ds.format]?.kind === 'depth', 'a fragment stage that writes frag_depth needs a depth format')
    if (frag?.builtinsOut.has('sample_mask')) need.ok(!a2c, 'a fragment stage that writes sample_mask cannot use alphaToCoverage')
    // §10.3.1 "validating inter-stage interfaces".
    if (vertex) {
      need.ok(vertex.outputs.length <= lim.maxInterStageShaderVariables, `${vertex.outputs.length} vertex outputs pass maxInterStageShaderVariables`)
      for (const o of vertex.outputs) need.ok(o.loc < lim.maxInterStageShaderVariables, `vertex output @location(${o.loc}) reaches maxInterStageShaderVariables`)
      if (frag) {
        const builtins = ['front_facing', 'sample_index', 'sample_mask', 'primitive_index'].filter((b) => frag.builtinsIn.has(b)).length
        need.ok(frag.inputs.length <= lim.maxInterStageShaderVariables - builtins, `${frag.inputs.length} fragment inputs and ${builtins} builtins pass maxInterStageShaderVariables`)
        for (const i of frag.inputs) {
          const o = vertex.outputs.find((v) => v.loc === i.loc)
          if (!need.ok(o !== undefined, `fragment input @location(${i.loc}) is no vertex output`) || !o) continue
          need.ok(o.kind === i.kind && o.comps === i.comps, `@location(${i.loc}) is ${o.kind}x${o.comps} out of the vertex stage, ${i.kind}x${i.comps} into the fragment stage`)
          need.ok(o.interp === i.interp, `@location(${i.loc}) is interpolated ${o.interp} out, ${i.interp} in`)
        }
      }
    }
    return [p, need.failed]
  }

  createCommandEncoder(d: GPUCommandEncoderDescriptor = {}): GPUCommandEncoder {
    this.gpu.log('device.createCommandEncoder')
    return new FakeCommandEncoder(this.gpu, d.label) as unknown as GPUCommandEncoder
  }

  // WebGPU §3.5.2 / §4.3 destroy: the device is lost with reason "destroyed", and every buffer is unmapped.
  destroy(): void {
    this.gpu.log('device.destroy')
    for (const b of this.gpu.buffers) b.unmap()
    this.gpu.lose('destroyed', 'the device was destroyed')
  }
}

// ---------------------------------------------------------------------------------------------------------------
// The fake as a whole: its device, and what a test controls and reads

export class FakeGpu {
  readonly limits: FakeLimits
  readonly features: ReadonlySet<string>
  readonly adapterInfo: { readonly vendor: string; readonly architecture: string; readonly device: string; readonly description: string; readonly isFallbackAdapter: boolean }
  /** The fake GPUDevice. */
  readonly device: GPUDevice
  readonly queue: GPUQueue
  /** Every method call, with the error-scope depth it was made at. */
  readonly calls: FakeCall[] = []
  /** Every error generated, captured by a scope or not. */
  readonly errors: FakeErrorRecord[] = []
  /** Errors no scope captured (each also fired as an "uncapturederror" event). */
  readonly uncaptured: FakeGpuError[] = []
  /** Queue-timeline operations in the order they ran. */
  readonly executed: FakeExecuted[] = []
  /**
   * A test's stand-in for the compute shaders it knows: called as the queue runs each dispatch (after it is recorded
   * in executed, and not for one the queue skips), free to read and write the bytes the dispatch has bound. The fake
   * runs no shader of its own.
   */
  runDispatch: ((d: FakeDispatch) => void) | null = null
  /** Successful queue.submit calls. */
  submits = 0
  isLost = false
  nextId = 1
  readonly scopes: { filter: GPUErrorFilter; errors: FakeGpuError[] }[] = []
  readonly listeners = new Set<(e: { error: FakeGpuError }) => void>()
  readonly buffers = new Set<FakeBuffer>()
  private readonly pendingWork: { kind: FakeKind; run: () => void }[] = []
  private readonly held = new Set<FakeKind>()
  private readonly failures = new Map<FakeKind, number>()
  private readonly raises: { method: string; type: FakeErrorType; message: string }[] = []
  private readonly fake: FakeDevice
  private lostWith!: (info: { reason: string; message: string }) => void

  constructor(options: FakeGpuOptions = {}) {
    this.limits = Object.freeze({ ...DEFAULT_LIMITS, ...options.limits })
    this.features = new Set(options.features ?? [])
    this.adapterInfo = Object.freeze({ vendor: 'fake', architecture: 'strict', device: '', description: 'Nightglass strict fake', isFallbackAdapter: false, ...options.info })
    const lost = new Promise<{ reason: string; message: string }>((resolve) => { this.lostWith = resolve })
    this.fake = new FakeDevice(this, options.label, lost)
    this.device = this.fake as unknown as GPUDevice
    this.queue = this.fake.queue as unknown as GPUQueue
  }

  /** Settles every pending promise that is not held, one at a time in the order made, letting each one's callbacks run. */
  async flush(): Promise<void> {
    for (let quiet = 0; quiet < 3;) {
      const k = this.pendingWork.findIndex((p) => !this.held.has(p.kind))
      if (k >= 0) {
        const [p] = this.pendingWork.splice(k, 1)
        p.run()
        quiet = 0
      } else quiet++
      for (let n = 0; n < 64; n++) await Promise.resolve()
    }
  }
  /** Holds back the promises of one kind until release(). */
  hold(kind: FakeKind): void { this.held.add(kind) }
  release(kind: FakeKind): void { this.held.delete(kind) }
  /** How many promises (of one kind) are waiting for flush(). */
  pendingCount(kind?: FakeKind): number { return this.pendingWork.filter((p) => kind === undefined || p.kind === kind).length }
  /**
   * Makes the next `count` promises of a kind fail: a pipeline rejects with a GPUPipelineError of reason "internal",
   * a map rejects with an OperationError, popErrorScope rejects with an OperationError.
   */
  failNext(kind: 'pipeline' | 'map' | 'scope', count = 1): void { this.failures.set(kind, (this.failures.get(kind) ?? 0) + count) }
  /** Generates an error of `type` the next time `method` (as recorded in calls, e.g. "queue.submit") is called. */
  raiseOn(method: string, type: FakeErrorType, message: string): void { this.raises.push({ method, type, message }) }
  /** Loses the device: device.lost resolves (on flush) with this reason and message, and no error is generated after. */
  lose(reason: string, message: string): void {
    if (this.isLost) return
    this.isLost = true
    this.defer('lost', () => this.lostWith({ reason, message }))
  }
  /** The live bytes of a buffer. */
  bufferBytes(buffer: GPUBuffer): Uint8Array { return (buffer as unknown as FakeBuffer).bytes }
  /** The live texels of one subresource, rows packed tight. */
  textureBytes(texture: GPUTexture, level = 0, layer = 0): Uint8Array { return (texture as unknown as FakeTexture).sub(level, layer) }
  /** The calls made at an error-scope depth below `depth` (the back end makes every call inside a trio: 3). */
  unscoped(depth = 3): FakeCall[] { return this.calls.filter((c) => c.depth < depth && c.method !== 'device.pushErrorScope' && c.method !== 'device.popErrorScope') }

  // --- used by the objects ---
  log(method: string): void {
    this.calls.push({ method, depth: this.scopes.length })
    const k = this.raises.findIndex((r) => r.method === method)
    if (k >= 0) {
      const [r] = this.raises.splice(k, 1)
      this.dispatch(r.type, r.message)
    }
  }
  defer(kind: FakeKind, run: () => void): void { this.pendingWork.push({ kind, run }) }
  takeFailure(kind: FakeKind): boolean {
    const n = this.failures.get(kind) ?? 0
    if (n > 0) this.failures.set(kind, n - 1)
    return n > 0
  }
  /** "dispatch an error" (WebGPU §22.3): into the innermost scope of its filter, else uncaptured. None once lost. */
  dispatch(type: FakeErrorType, message: string): void {
    if (this.isLost) return
    const error = type === 'validation' ? new FakeValidationError(message) : type === 'out-of-memory' ? new FakeOutOfMemoryError(message) : new FakeInternalError(message)
    for (let k = this.scopes.length - 1; k >= 0; k--) {
      if (this.scopes[k].filter === type) {
        this.scopes[k].errors.push(error)
        this.errors.push({ type, message, captured: true })
        return
      }
    }
    this.errors.push({ type, message, captured: false })
    this.uncaptured.push(error)
    for (const fn of this.listeners) fn({ error })
    this.fake.onuncapturederror?.({ error })
  }
  validation(message: string): void { this.dispatch('validation', message) }
  /** "generate a validation error" and "invalidate" a new object. */
  invalid(obj: FakeObject, message: string): void {
    obj.valid = false
    this.validation(message)
  }
  storageFormat(format: string): boolean { return FORMATS[format]?.storage === true || (format === 'bgra8unorm' && this.features.has('bgra8unorm-storage')) }
  blendable(format: string): boolean { const c = FORMATS[format]; return c !== undefined && (c.blend || (c.f32 && this.features.has('float32-blendable'))) }
  /** A texture binding's sample type is compatible with a view format (WebGPU §8.2.1, §26.1). */
  sampleTypeFits(type: string, format: string): boolean {
    const c = FORMATS[format]
    if (!c) return false
    if (c.kind === 'depth') return type === 'depth' || type === 'unfilterable-float'
    if (c.kind === 'uint' || c.kind === 'sint') return type === c.kind
    return type === 'unfilterable-float' || (type === 'float' && (c.filter || (c.f32 && this.features.has('float32-filterable'))))
  }
}

/** A strict fake GPU with WebGPU's default limits (or the ones given). */
export function createFakeGpu(options: FakeGpuOptions = {}): FakeGpu { return new FakeGpu(options) }

/**
 * Puts the WebGPU flag namespaces and error classes a back end names (GPUBufferUsage, GPUTextureUsage, GPUShaderStage,
 * GPUMapMode, GPUValidationError, GPUOutOfMemoryError, GPUInternalError, GPUPipelineError) on globalThis where they are
 * missing, as Node has none of them, and returns a function that takes back exactly what it added.
 */
export function installFakeGlobals(): () => void {
  const g = globalThis as Record<string, unknown>
  const values: Record<string, unknown> = {
    GPUBufferUsage: BUFFER_USAGE, GPUTextureUsage: TEXTURE_USAGE, GPUShaderStage: SHADER_STAGE, GPUMapMode: MAP_MODE,
    GPUValidationError: FakeValidationError, GPUOutOfMemoryError: FakeOutOfMemoryError, GPUInternalError: FakeInternalError, GPUPipelineError: FakePipelineError,
  }
  const added = Object.keys(values).filter((k) => !(k in g))
  for (const k of added) g[k] = values[k]
  return () => { for (const k of added) delete g[k] }
}
