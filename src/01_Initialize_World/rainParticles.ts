// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? Rain mode's falling code, on the page: one mesh, every instance of whose quad is a
 * particle (a glyph of a stream, or a bit of a splash) that rainParticles.wgsl places from its instance index alone,
 * and the material that draws a '0' or a '1' on it from the product's own two-glyph alphabet (codeDissolve.ts
 * BINARY_GLYPHS: strokes, no font and no texture). rainField.ts says what a stream, a window and a budget are.
 * - No buffer and no compute pass: the geometry is one quad and an instance count. A tier's budget (governor.ts
 *   rainStreams) is a count and a uniform, so a tier change never recompiles; with rain mode off the count is 0 and
 *   nothing is drawn at all.
 * - The mesh is in the scene from the start and hidden until rain mode is on, so the boot neither compiles nor draws
 *   it: its pipeline is built the first time the mode is switched on (once; three keeps it), at the moment the whole
 *   city changes its look. Drawn at boot it cost every start for a mode most never use, and on a software adapter the
 *   first frame's memory, which is what stopped a Lakefront start in the cloud container (measured there: the GPU
 *   process at 5.9 GiB and dead with the rain's material in the boot's first frame, 4.5 GiB and up without it).
 * - Unlit, blended over the frame, read against the depth buffer and never written to it: the rain falls behind a
 *   wall and in front of the sky. The haze does not take it (it is light, and close). Under the cinema camera a glyph
 *   writes the camera's motion alone into the velocity buffer: it stands still in its cell, so it is sharp while the
 *   head is still, and only where its ink is (the rest of its quad is discarded and leaves the street's motion be).
 * - Every camera draws its own: the field is laid round `cameraPosition`, so a split screen's views, the mirror
 *   camera and a headset's eyes each see the rain round themselves, the same streams at the same places.
 * - Pure: it builds nodes and never needs a renderer, so the graph is tested under Node.
 * What breaks if it is removed? Rain mode shows a dark, quiet city and nothing falling in it.
 */
import { DoubleSide, InstancedBufferGeometry, Mesh, MeshBasicNodeMaterial, PlaneGeometry, Vector4 } from 'three/webgpu'
import type { Node, NodeBuilder, UniformNode } from 'three/webgpu'
import {
  Fn, cameraPosition, clamp, dot, float, fwidth, instanceIndex, length, max, min, mix, positionGeometry, positionPrevious, smoothstep, uniform, uv,
  varying, vec2, vec3, wgslFn,
} from 'three/tsl'
import source from './rainParticles.wgsl?raw'
import { BINARY_GLYPHS } from './codeDissolve.ts'
import { NO_SHELTER, RAIN, rainBudget, rainClock, type RainBudget, type RainShelter } from './rainField.ts'

type F1 = Node<'float'>
type V2 = Node<'vec2'>
type V3 = Node<'vec3'>
type V4 = Node<'vec4'>

/** The look of a glyph's ink. Starting values, judged on the software adapter's pictures only. */
export const RAIN_INK = Object.freeze({
  /** The alphabet's box inside the quad: this much of the quad is margin on every side, so a stroke's width fits. */
  inset: 0.12,
  /** Half a stroke's width, in glyph heights. */
  stroke: 0.06,
  /** The trail's green and the head's white (scene-referred, before the output transform). */
  trail: Object.freeze([0.03, 1, 0.2] as const),
  head: Object.freeze([0.62, 1, 0.74] as const),
  /** The trail's glow: this at its dimmest, this more at its brightest; and the head's. */
  glowLow: 0.35,
  glowHigh: 2.4,
  glowHead: 6,
  /** How solid the dimmest of a trail is. */
  solidLow: 0.25,
  /** A fragment with less ink than this is discarded: it leaves the depth of field, the velocity and the blend alone. */
  cut: 0.02,
})

/** Whether the pass being built writes motion vectors (three's builder knows; its typings leave the method out). */
const needsPrevious = (b: NodeBuilder): boolean => (b as NodeBuilder & { needsPreviousData(): boolean }).needsPreviousData()

/** Distance from p to the segment ab. */
const segment = (p: V2, a: V2, b: V2): F1 => {
  const pa = p.sub(a), ba = b.sub(a)
  const t = clamp(dot(pa, ba).div(dot(ba, ba)), 0, 1)
  return length(pa.sub(ba.mul(t)))
}

/**
 * How much of a glyph's ink covers this fragment, 0..1: `at` is the fragment's place on the quad (0..1 each way) and
 * `one` says which digit (1: the '1', 0: the '0'). The strokes are the alphabet's own (BINARY_GLYPHS), laid in a box
 * 0.64 as wide as tall inside the quad's margin, a stroke's width across and anti-aliased over one pixel, so a glyph
 * a few pixels tall is a soft mark and never a flicker.
 */
export function glyphCover(at: V2, one: F1): F1 {
  const box = vec2(RAIN.glyphWidth / RAIN.glyphHeight, 1)
  const p = at.sub(RAIN_INK.inset).div(1 - 2 * RAIN_INK.inset).mul(box)
  const pixel = max(fwidth(p.x), fwidth(p.y)).max(1e-5)
  const away = (strokes: readonly (readonly [number, number, number, number])[]): F1 => {
    let d: F1 = float(1e3)
    for (const [ax, ay, bx, by] of strokes) d = min(d, segment(p, vec2(ax, ay).mul(box), vec2(bx, by).mul(box)))
    return d
  }
  const d = mix(away(BINARY_GLYPHS.zero), away(BINARY_GLYPHS.one), one)
  return float(1).sub(smoothstep(float(RAIN_INK.stroke).sub(pixel), float(RAIN_INK.stroke).add(pixel), d))
}

/** Rain mode's particles on the page. */
export interface RainParticles {
  /** The one mesh: add it to the scene. Its name is 'Rain'. */
  readonly mesh: Mesh<InstancedBufferGeometry, MeshBasicNodeMaterial>
  /** The budget being drawn (rainField.ts rainBudget of the tier's streams). */
  readonly budget: Readonly<RainBudget>
  /** How many instances the mesh draws now: the budget's while rain mode is on, 0 while it is off (the mesh hidden). */
  readonly drawn: number
  /** The uniforms, for the tests: (the wrapped clock, 0, 0, 0), (streams, trail, splash, side), the room kept dry. */
  readonly clock: UniformNode<'vec4', Vector4>
  readonly field: UniformNode<'vec4', Vector4>
  readonly shelter: UniformNode<'vec4', Vector4>
  /** A tier's budget, in streams (governor.ts rainStreams): a count and a uniform, nothing recompiled. */
  setStreams(streams: number): void
  /**
   * One presented frame: the clock both pipelines share (wrapped here: rainField.ts rainClock), whether rain mode is
   * on, and the room the eye is in, which the rain keeps out of (absent: none).
   */
  set(seconds: number, on: boolean, shelter?: Readonly<RainShelter> | null): void
}

// The WGSL file holds the helpers and the two functions the material calls; wgslFn takes one function per call and the
// rest as includes, so the source is cut where each of the two begins. The first piece starts at rainHash and carries
// every helper behind it (WGSL declares in any order, and three writes a function's source out whole).
const [helperSource, placeSource, inkSource] = source.split(/(?=^fn rainGlyph(?:Place|Ink)\b)/m)
const rainHelpers = wgslFn(helperSource)
const includes = [rainHelpers] as unknown as Parameters<typeof wgslFn>[1]
const rainGlyphPlace = wgslFn(placeSource, includes)
const rainGlyphInk = wgslFn(inkSource, includes)

/**
 * The particles for a page whose rain mode is `globalState` (matrixMode.ts: its y is the mode, the one word every
 * pipeline reads). `streams` is the first budget; the tier sets its own before the first frame.
 */
export function createRainParticles(globalState: UniformNode<'vec4', Vector4>, streams = 0): RainParticles {
  const clock = uniform(new Vector4(0, 0, 0, 0))
  const field = uniform(new Vector4(0, 0, 0, 0))
  const shelter = uniform(new Vector4(0, 0, 0, 0))

  const material = new MeshBasicNodeMaterial()
  const placed = rainGlyphPlace(instanceIndex, positionGeometry.xy, cameraPosition, globalState, clock, field, shelter) as unknown as V3
  material.positionNode = Fn((builder: NodeBuilder) => {
    const at = vec3(placed).toVar()
    // A glyph stands still in its cell: where it was a frame ago is where it is (only a pass with a velocity target asks).
    if (needsPrevious(builder)) positionPrevious.assign(at)
    return at
  })()
  // The ink is the particle's, the same at its four corners: computed in the vertex stage, carried flat.
  const ink = varying(rainGlyphInk(instanceIndex, cameraPosition, globalState, clock, field, shelter) as unknown as V4, 'vRainInk').setInterpolation('flat') as unknown as V4
  // The alphabet's box has its top at 0 (codeDissolve.ts draws it down the screen); a quad's v runs up.
  const face = uv() as unknown as V2
  const cover = glyphCover(vec2(face.x, float(1).sub(face.y)), ink.z)
  const trail = vec3(...RAIN_INK.trail).mul(mix(float(RAIN_INK.glowLow), float(RAIN_INK.glowHigh), ink.x))
  material.colorNode = mix(trail, vec3(...RAIN_INK.head).mul(RAIN_INK.glowHead), ink.y)
  material.opacityNode = cover.mul(ink.w).mul(mix(mix(float(RAIN_INK.solidLow), float(1), ink.x), float(1), ink.y))
  // Unlit for good: a basic material still runs the scene's lights (three keeps them for its light map), which here
  // would be every clustered lamp, a fragment at a time, to light nothing.
  material.lights = false
  material.alphaTest = RAIN_INK.cut
  material.transparent = true
  material.depthWrite = false
  // Both faces in one pass: three draws a blended two-sided mesh twice (its backs, then its fronts) unless told not
  // to, which here would place every particle twice to throw one of the two away. A glyph is flat and faces the eye.
  material.side = DoubleSide
  material.forceSinglePass = true
  material.fog = false

  const quad = new PlaneGeometry(1, 1)
  const geometry = new InstancedBufferGeometry()
  geometry.setIndex(quad.index)
  geometry.setAttribute('position', quad.getAttribute('position'))
  geometry.setAttribute('uv', quad.getAttribute('uv'))
  const mesh = new Mesh(geometry, material)
  mesh.name = 'Rain'
  // Placed by the shader round whichever camera draws it: there is no box to cull it by.
  mesh.frustumCulled = false
  mesh.castShadow = false
  mesh.receiveShadow = false
  // After the opaque city and the sky (world.ts draws the sky at 2).
  mesh.renderOrder = 3

  let budget = rainBudget(streams)
  let on = false
  // Hidden while the mode is off: three leaves a hidden mesh out of what it compiles and out of every frame, the
  // boot's included. Shown, it draws the tier's budget.
  const apply = (): void => {
    field.value.set(budget.streams, budget.trail, budget.splash, budget.side)
    geometry.instanceCount = on ? budget.instances : 0
    mesh.visible = on && budget.instances > 0
  }
  apply()

  return {
    mesh,
    clock,
    field,
    shelter,
    get budget() { return budget },
    get drawn() { return on ? budget.instances : 0 },
    setStreams(next) {
      budget = rainBudget(next)
      apply()
    },
    set(seconds, isOn, room = null) {
      on = isOn === true
      clock.value.set(rainClock(seconds), 0, 0, 0)
      const r = room ?? NO_SHELTER
      const dry = Number.isFinite(r.x) && Number.isFinite(r.z) && r.halfX > 0 && r.halfZ > 0
      shelter.value.set(dry ? r.x : 0, dry ? r.z : 0, dry ? r.halfX : 0, dry ? r.halfZ : 0)
      apply()
    },
  }
}
