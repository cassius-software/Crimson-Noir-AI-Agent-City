// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the half of the GPU back end's command translation that touches WebGPU: it replays
 * the work items of one submit (the plans nightglassPlan.ts made once per recorded list, laid out by planSubmit) as
 * calls on one GPUCommandEncoder. Each render pass becomes one WebGPU render pass with its attachments as the planner
 * described them (pre-quantised clears, `any` loads cleared and `any` stores discarded, read-only depth without ops),
 * and its body the state the planner chose to set (lazily: only what the next draw reads and what changed) and its
 * draws; the indirect draws of a pass are checked by the draw kernel in a compute pass right before it, and drawn from
 * the checked numbers; consecutive dispatches share one compute pass, an indirect one checked by the dispatch kernel
 * just before it; copies, copies within one buffer or one level and layer of one image (through scratch), staged
 * uploads, the GPU half of readbacks (copies into staging), zeroes and debug groups become the encoder's own calls.
 * The device (nightglassGpu.ts) resolves handles to GPU objects, owns the arena's buffers and the bind groups of the
 * kernels, decides nothing here, and runs this inside the submit's error scopes.
 * What breaks if it is removed? The GPU back end would have nothing that turns a plan into WebGPU work: no submit
 * could run.
 *
 * Rules (pinned by nightglassGpu.test.ts on the strict fake):
 * - Encoding is a switch over the plan's prebuilt op objects. Per draw nothing is allocated: groups, offsets, colours
 *   and rectangles are handed to WebGPU as the plan holds them (frozen arrays are sequences WebGPU accepts), and a
 *   hidden block's group is looked up where the plan binds it.
 * - A render pass with check batches is preceded by one compute pass holding every kernel dispatch of its batches, in
 *   batch order, one per batch and slot page as planSubmit laid them out; each sets the draw kernel, its set 0 (the
 *   window of the app's buffer, the work page of its records, the slot page it writes), the empty group at 1 and 2,
 *   its block (first and count, the kernel's inline constants) at 3, and dispatches its workgroups. Nothing inside the
 *   render pass writes the app's buffer (the core counts the indirect read in the pass's scope), so the kernels, run
 *   right before it, read what its draws would have read.
 * - An indirect draw draws from its checked numbers in its slot page (drawIndirect, or drawIndexedIndirect, whose
 *   base vertex the kernel also wrote into the draw's own hidden block), never from the app's buffer. An indirect
 *   dispatch's check is the dispatch kernel's one dispatch where the plan puts it, in the same compute pass, and the
 *   dispatch then reads its checked counts in the slot page (dispatchWorkgroupsIndirect).
 * - A one-row copy between a buffer and an image omits bytesPerRow, as the planner says (WebGPU's 256-byte row rule
 *   holds only when it is given); a depth image is read through its depth aspect.
 * - A staged upload copies from its work-page region; a hoisted one is nothing here (the device writes it on the
 *   queue before the submit). A readback copies into its staging region at the region's stride.
 * - A part of a depth level copied into a device buffer (`copy-tb-via`) runs as the op documents it: the level whole
 *   into the submit's scratch region, then each tile through a colour scratch image of the depth texel's bytes into
 *   the buffer.
 * - A copy within one buffer (`copy-bb-via`), which WebGPU refuses, runs chunk by chunk (at most 4 MiB each, as the
 *   planner cut them) through the submit's scratch region: the chunk's source into scratch, then scratch into the
 *   chunk's destination. A copy within one level and layer of one image (`copy-tt-via`), which WebGPU refuses too,
 *   runs tile by tile (at most 1024 on a side) through a scratch image of the image's own format: the tile's source
 *   rectangle into the scratch image's corner, then from there to the destination. The core keeps every region from
 *   reading what it or another region of the copy writes, and copies no depth or four-sample image into an image, so
 *   the order is exact and a colour copy of the whole aspect is all WebGPU is asked for.
 * - What WebGPU refuses as aliasing and the core allows is refused before any work runs (aliased()): within one draw
 *   or dispatch, in one shader stage, two bindings of one buffer whose ranges overlap with either of them writable
 *   storage, or two storage image bindings of one level and layer of an image. The core lets two storage bindings of
 *   one buffer share a scope (docs/nightglass.md, the usage scope), and WebGPU's "encoder bind groups alias a writable
 *   resource" refuses them at the draw; until the back end emulates such a draw (later work), it says it does not
 *   support it yet. The device turns that into a Fault of code `device`.
 */
import { FORMATS } from '../07_Execute_Actions/terminal/nightglass/index.ts'
import type { Format, Handle } from '../07_Execute_Actions/terminal/nightglass/index.ts'
import type { CheckDispatch, GroupBinding, ListPlan, PassDesc, PipelineVariant, SubmitPlan } from './nightglassPlan.ts'

/** What the encoder asks the device for: GPU objects of handles, all made already and alive. */
export interface EncodeEnv {
  /** The indirect check kernels (compiled when the GPUDevice was prepared). */
  readonly kernels: { readonly draws: GPUComputePipeline; readonly dispatches: GPUComputePipeline }
  /** The GPUBuffer of a buffer in device memory. */
  buffer(h: Handle): GPUBuffer
  /** The GPUTexture of an image. */
  texture(h: Handle): GPUTexture
  /** The bind group of a binding set, or the shared empty group for null. */
  group(set: Handle | null): GPUBindGroup
  /** The WebGPU pipeline of a variant; the hold saw to it that it is ready. */
  pipeline(v: PipelineVariant): GPURenderPipeline | GPUComputePipeline
  /** The render pass descriptor of a planned pass (the device keeps one per pass, built by passDescriptor()). */
  pass(desc: PassDesc): GPURenderPassDescriptor
  /** A scratch texture of a colour format and size, with COPY_SRC and COPY_DST, for this submit. */
  scratch(format: Format, width: number, height: number): GPUTexture
}

/** One submit's arena as GPU objects: work pages, slot pages and staging buffers by index, and the groups bound on them. */
export interface SubmitObjects {
  readonly plan: SubmitPlan
  readonly workPages: readonly GPUBuffer[]
  readonly staging: readonly GPUBuffer[]
  /** A slot page of this submit, which some hidden block or checked numbers lie in. */
  slotPage(page: number): GPUBuffer
  /** The bind group of the slot a hidden block of a list's plan has in this submit. */
  hidden(list: number, block: number): GPUBindGroup
  /** The bind group of the zero slot (block -1): 208 bytes that are never written. */
  readonly zero: GPUBindGroup
  /** A kernel dispatch's set 0: the window of the app's buffer, its records' work page whole, its slot page whole. */
  checkSet(d: CheckDispatch): GPUBindGroup
  /** A kernel dispatch's group 3: its 208-byte block (first and count at the inline constants) in a work page. */
  checkBlock(d: CheckDispatch): GPUBindGroup
}

/** A storage binding of a written binding set, as aliased() reads it. */
export interface StorageBinding {
  /** The buffer's or the image's handle: only bindings of one resource are compared. */
  readonly resource: Handle
  readonly image: boolean
  /** The WebGPU shader stages it is visible in (GPUShaderStage bits). */
  readonly stages: number
  readonly writable: boolean
  /** A buffer: its byte range before its dynamic offset. An image: its level and layer as one unit (level x 65536 + layer, end = start + 1). */
  readonly start: number
  readonly end: number
  /** The index of its dynamic offset among its set's, or -1. */
  readonly dynamic: number
}

interface Placed {
  readonly resource: Handle
  readonly image: boolean
  readonly stages: number
  readonly writable: boolean
  readonly start: number
  readonly end: number
}

/** The first pair of storage bindings among groups 0 to 2 that WebGPU refuses as aliasing (see the head of the file), as words, or null. */
function aliasIn(groups: readonly (GroupBinding | null)[], storage: (set: Handle) => readonly StorageBinding[], what: string): string | null {
  const seen: Placed[] = []
  for (const g of groups) {
    if (g === null || g.set === null) continue
    for (const b of storage(g.set)) {
      const shift = b.dynamic >= 0 ? (g.offsets[b.dynamic] ?? 0) : 0
      const start = b.start + shift
      const end = b.end + shift
      for (const o of seen) {
        if (o.resource !== b.resource || o.image !== b.image || (!o.writable && !b.writable) || (o.stages & b.stages) === 0 || o.start >= end || start >= o.end) continue
        return b.image
          ? `${what} that binds one level and layer of an image as a storage image twice, which the WebGPU back end does not support yet`
          : `${what} whose storage bindings overlap in one buffer with one of them writable, which the WebGPU back end does not support yet`
      }
      seen.push({ resource: b.resource, image: b.image, stages: b.stages, writable: b.writable, start, end })
    }
  }
  return null
}

/**
 * The first draw or dispatch of a plan whose bindings WebGPU refuses as aliasing (see the head of the file), as words
 * for a refusal; null when none does. It follows the groups each draw or dispatch sees through the plan's lazy group
 * calls (the planner binds the empty group at every index a pipeline does not read), and checks again only after a
 * group changed.
 */
export function aliased(plan: ListPlan, storage: (set: Handle) => readonly StorageBinding[]): string | null {
  const groups: (GroupBinding | null)[] = [null, null, null]
  let changed = false
  for (const op of plan.ops) {
    if (op.o === 'render') {
      groups.fill(null)
      changed = false
      for (const r of op.body) {
        if (r.r === 'group') {
          groups[r.index] = r.group
          changed = true
        } else if (changed && (r.r === 'draw' || r.r === 'draw-indexed' || r.r === 'draw-indirect')) {
          const problem = aliasIn(groups, storage, 'a draw')
          if (problem !== null) return problem
          changed = false
        }
      }
    } else if (op.o === 'compute') {
      groups.fill(null)
      changed = false
      for (const c of op.body) {
        if (c.c === 'group') {
          groups[c.index] = c.group
          changed = true
        } else if (c.c === 'check') {
          groups.fill(null)
        } else if (changed && (c.c === 'dispatch' || c.c === 'dispatch-indirect')) {
          const problem = aliasIn(groups, storage, 'a dispatch')
          if (problem !== null) return problem
          changed = false
        }
      }
    }
  }
  return null
}

/** A planned pass as WebGPU's render pass descriptor (views resolved by `view`, the single-level, single-layer 2d attachment views of design section 7.1). */
export function passDescriptor(desc: PassDesc, view: (h: Handle) => GPUTextureView, label: string | undefined): GPURenderPassDescriptor {
  const colorAttachments = desc.colors.map((c): GPURenderPassColorAttachment | null => {
    if (c === null) return null
    const a: GPURenderPassColorAttachment = { view: view(c.view), loadOp: c.loadOp, storeOp: c.storeOp }
    if (c.resolve !== null) a.resolveTarget = view(c.resolve)
    if (c.loadOp === 'clear') a.clearValue = [...c.clearValue]
    return a
  })
  const out: GPURenderPassDescriptor = { colorAttachments }
  const d = desc.depth
  if (d !== null) {
    out.depthStencilAttachment = d.readOnly
      ? { view: view(d.view), depthReadOnly: true }
      : d.loadOp === 'clear'
        ? { view: view(d.view), depthLoadOp: 'clear', depthStoreOp: d.storeOp, depthClearValue: d.clearValue }
        : { view: view(d.view), depthLoadOp: 'load', depthStoreOp: d.storeOp }
  }
  if (label !== undefined) out.label = label
  return out
}

/** One kernel dispatch of a check batch, in an open compute pass (see the head of the file). */
function check(p: GPUComputePassEncoder, d: CheckDispatch, work: SubmitObjects, env: EncodeEnv): void {
  const empty = env.group(null)
  p.setPipeline(d.kernel === 'draws' ? env.kernels.draws : env.kernels.dispatches)
  p.setBindGroup(0, work.checkSet(d))
  p.setBindGroup(1, empty)
  p.setBindGroup(2, empty)
  p.setBindGroup(3, work.checkBlock(d))
  p.dispatchWorkgroups(d.groups)
}

/** Replays one submit's plans on the encoder, list after list (see the head of the file). */
export function encodeSubmit(work: SubmitObjects, encoder: GPUCommandEncoder, env: EncodeEnv): void {
  const sp = work.plan
  const zero = work.zero
  sp.lists.forEach((l, li) => {
    for (const op of l.plan.ops) {
      switch (op.o) {
        case 'render': {
          if (op.checks.length > 0) {
            const c = encoder.beginComputePass()
            for (const b of op.checks) for (const d of l.checks[b]) check(c, d, work, env)
            c.end()
          }
          const p = encoder.beginRenderPass(env.pass(op.pass))
          for (const r of op.body) {
            switch (r.r) {
              case 'pipeline': p.setPipeline(env.pipeline(r.variant) as GPURenderPipeline); break
              case 'group':
                if (r.group.offsets.length === 0) p.setBindGroup(r.index, env.group(r.group.set))
                else p.setBindGroup(r.index, env.group(r.group.set), r.group.offsets)
                break
              case 'hidden': p.setBindGroup(3, r.block < 0 ? zero : work.hidden(li, r.block)); break
              case 'vertex': p.setVertexBuffer(r.slot, env.buffer(r.buffer), r.offset); break
              case 'index': p.setIndexBuffer(env.buffer(r.buffer), r.format, r.offset); break
              case 'viewport': p.setViewport(r.x, r.y, r.width, r.height, r.near, r.far); break
              case 'scissor': p.setScissorRect(r.x, r.y, r.width, r.height); break
              case 'blend': p.setBlendConstant(r.rgba); break
              case 'draw': p.draw(r.vertices, r.instances, r.firstVertex, r.firstInstance); break
              case 'draw-indexed': p.drawIndexed(r.indices, r.instances, r.firstIndex, r.baseVertex, r.firstInstance); break
              case 'draw-indirect': {
                const at = l.args[r.record]
                if (r.indexed) p.drawIndexedIndirect(work.slotPage(at.page), at.offset)
                else p.drawIndirect(work.slotPage(at.page), at.offset)
                break
              }
              case 'push': p.pushDebugGroup(r.label); break
              case 'pop': p.popDebugGroup(); break
            }
          }
          p.end()
          break
        }
        case 'compute': {
          const p = encoder.beginComputePass()
          for (const c of op.body) {
            switch (c.c) {
              case 'pipeline': p.setPipeline(env.pipeline(c.variant) as GPUComputePipeline); break
              case 'group':
                if (c.group.offsets.length === 0) p.setBindGroup(c.index, env.group(c.group.set))
                else p.setBindGroup(c.index, env.group(c.group.set), c.group.offsets)
                break
              case 'hidden': p.setBindGroup(3, c.block < 0 ? zero : work.hidden(li, c.block)); break
              case 'dispatch': p.dispatchWorkgroups(c.x, c.y, c.z); break
              case 'check': for (const d of l.checks[c.batch]) check(p, d, work, env); break
              case 'dispatch-indirect': {
                const at = l.args[c.record]
                p.dispatchWorkgroupsIndirect(work.slotPage(at.page), at.offset)
                break
              }
            }
          }
          p.end()
          break
        }
        case 'copy-bb': {
          const src = env.buffer(op.src)
          const dst = env.buffer(op.dst)
          for (const r of op.regions) encoder.copyBufferToBuffer(src, r.from, dst, r.to, r.size)
          break
        }
        case 'copy-bb-via': {
          const s = sp.scratch
          if (s === null) throw new Error('nightglass encode: a copy within one buffer has no scratch region')
          const page = work.workPages[s.page]
          const buffer = env.buffer(op.buffer)
          for (const c of op.chunks) {
            encoder.copyBufferToBuffer(buffer, c.from, page, s.offset, c.size)
            encoder.copyBufferToBuffer(page, s.offset, buffer, c.to, c.size)
          }
          break
        }
        case 'copy-bt': {
          const buffer = env.buffer(op.src)
          const texture = env.texture(op.dst)
          for (const r of op.regions) {
            encoder.copyBufferToTexture({ buffer, offset: r.offset, bytesPerRow: r.bytesPerRow }, { texture, mipLevel: r.level, origin: [r.x, r.y, r.layer] }, [r.width, r.height, 1])
          }
          break
        }
        case 'copy-tb': {
          const texture = env.texture(op.src)
          const buffer = env.buffer(op.dst)
          const aspect: GPUTextureAspect = op.depth ? 'depth-only' : 'all'
          for (const r of op.regions) {
            encoder.copyTextureToBuffer({ texture, mipLevel: r.level, origin: [r.x, r.y, r.layer], aspect }, { buffer, offset: r.offset, bytesPerRow: r.bytesPerRow }, [r.width, r.height, 1])
          }
          break
        }
        case 'copy-tb-via': {
          const s = sp.scratch
          if (s === null) throw new Error('nightglass encode: a partial depth copy has no scratch region')
          const page = work.workPages[s.page]
          const texture = env.texture(op.src)
          const buffer = env.buffer(op.dst)
          const hop = env.scratch(op.hop, op.scratch.width, op.scratch.height)
          const texel = FORMATS[op.hop].bytes
          for (const lv of op.levels) {
            encoder.copyTextureToBuffer(
              { texture, mipLevel: lv.level, origin: [0, 0, lv.layer], aspect: 'depth-only' },
              { buffer: page, offset: s.offset, bytesPerRow: lv.height > 1 ? lv.stride : undefined },
              [lv.width, lv.height, 1],
            )
            for (const t of lv.tiles) {
              encoder.copyBufferToTexture({ buffer: page, offset: s.offset + t.y * lv.stride + t.x * texel, bytesPerRow: t.height > 1 ? lv.stride : undefined }, { texture: hop }, [t.width, t.height, 1])
              encoder.copyTextureToBuffer({ texture: hop }, { buffer, offset: t.offset, bytesPerRow: t.bytesPerRow }, [t.width, t.height, 1])
            }
          }
          break
        }
        case 'copy-tt': {
          const src = env.texture(op.src)
          const dst = env.texture(op.dst)
          for (const m of op.regions) {
            encoder.copyTextureToTexture(
              { texture: src, mipLevel: m.from.level, origin: [m.from.x, m.from.y, m.from.layer] },
              { texture: dst, mipLevel: m.to.level, origin: [m.to.x, m.to.y, m.to.layer] },
              [m.from.width, m.from.height, 1],
            )
          }
          break
        }
        case 'copy-tt-via': {
          const texture = env.texture(op.image)
          const hop = env.scratch(op.format, op.scratch.width, op.scratch.height)
          for (const m of op.tiles) {
            encoder.copyTextureToTexture({ texture, mipLevel: m.from.level, origin: [m.from.x, m.from.y, m.from.layer] }, { texture: hop }, [m.from.width, m.from.height, 1])
            encoder.copyTextureToTexture({ texture: hop }, { texture, mipLevel: m.to.level, origin: [m.to.x, m.to.y, m.to.layer] }, [m.from.width, m.from.height, 1])
          }
          break
        }
        case 'upload': {
          const regions = l.staged[op.use]
          if (regions === null) break
          const u = l.plan.uploads[op.use]
          if (u.u === 'update') {
            encoder.copyBufferToBuffer(work.workPages[regions[0].page], regions[0].offset, env.buffer(u.dst), u.offset, u.bytes.length)
          } else if (u.u === 'buffer') {
            const dst = env.buffer(u.dst)
            u.regions.forEach((r, k) => encoder.copyBufferToBuffer(work.workPages[regions[k].page], regions[k].offset, dst, r.to, r.size))
          } else {
            const texture = env.texture(u.dst)
            u.regions.forEach((r, k) => {
              // Staged rows sit at roundUp(256, row), or tight for one row (planSubmit's stagedRows).
              const bytesPerRow = r.height > 1 ? Math.ceil((r.width * u.texel) / 256) * 256 : undefined
              encoder.copyBufferToTexture({ buffer: work.workPages[regions[k].page], offset: regions[k].offset, bytesPerRow }, { texture, mipLevel: r.level, origin: [r.x, r.y, r.layer] }, [r.width, r.height, 1])
            })
          }
          break
        }
        case 'readback': {
          const m = sp.merges[l.merges[op.merge]]
          const u = m.use
          if (u.m === 'buffer') {
            const src = env.buffer(u.src)
            u.regions.forEach((r, k) => encoder.copyBufferToBuffer(src, r.from, work.staging[m.staging[k].buffer], m.staging[k].offset, r.size))
          } else if (u.m === 'image') {
            const texture = env.texture(u.src)
            const aspect: GPUTextureAspect = u.depth ? 'depth-only' : 'all'
            u.copies.forEach((r, k) => {
              const s = m.staging[k]
              encoder.copyTextureToBuffer({ texture, mipLevel: r.level, origin: [r.x, r.y, r.layer], aspect }, { buffer: work.staging[s.buffer], offset: s.offset, bytesPerRow: r.height > 1 ? s.stride : undefined }, [r.width, r.height, 1])
            })
          }
          break
        }
        case 'clear-buffer': encoder.clearBuffer(env.buffer(op.buffer), op.offset, op.size); break
        case 'group': encoder.pushDebugGroup(op.label); break
        case 'end-group': encoder.popDebugGroup(); break
      }
    }
  })
}
