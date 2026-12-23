// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It stands up the WebGPU device (refusing the WebGL fallback, because the
 * crowd is raw WGSL compute) and assembles the static world under a moving sun: physically based sky
 * with clouds, sun/moon light and shadows, aerial haze, an environment probe that follows the time of
 * day, the instanced buildings, streets, lamps, trees and traffic signals, and the one mesh the homes' finishes and
 * furniture are drawn in. It also owns the resident set of procedural texture resolutions the quality autoscaler swaps
 * between.
 * What breaks if it is removed? There is no renderer, no device for the compute passes, and no city.
 */
import {
  ACESFilmicToneMapping, BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry,
  Box3, Float32BufferAttribute, HemisphereLight, IcosahedronGeometry, InstancedBufferAttribute, InstancedBufferGeometry, InstancedMesh, Matrix4,
  Mesh, MeshStandardNodeMaterial, Object3D, PCFShadowMap, PMREMGenerator, PerspectiveCamera, PlaneGeometry,
  PointLight, SRGBColorSpace, Scene, Sphere, SphereGeometry, Vector2, Vector3, WebGPURenderer, type Node, type NodeBuilder, type UniformNode,
} from 'three/webgpu'
import {
  Fn, attribute, cos, exp, float, fog, max, mix, normalLocal, positionLocal, positionPrevious, positionView, positionWorld, select, sin, smoothstep, step,
  time, uniform, vec3,
} from 'three/tsl'
import { SkyMesh } from 'three/addons/objects/SkyMesh.js'
import { SKY_CEILINGS, buildingMaterial, groundMaterial, waterMaterial, type RealLight } from './materials.ts'
import { clusterCityLights, LAMP, LampIndex, lampHead, roomFixtures } from './cityLights.ts'
import { clampTaps, createSun } from './sunShadow.ts'
import type { SunLight } from 'three/addons/lights/SunLight.js'
import { workplaces, type Workplace } from './interiors.ts'
import { CITY, CITY_CENTER, LAKE, STYLE, generateBuildings, streetFurniture, type Box, type Building, type Furniture } from './city.ts'
import { FbmSet } from './fbmTexture.ts'
import { sunAt, type SunState } from './solar.ts'
import { SURFACE_PIECE, paintBounds, paintTexture, regionFrontages, regionMeshes, type RegionLayout, type RegionPaint, type RegionScene } from './region/regionWorld.ts'
import { PAINT_TEXEL, SPILL, bakePaintedLight, paintGrid, type PaintInput } from './region/paintedLight.ts'
import type { RegionTransit } from './region/transit.ts'
import type { RegionPack } from './region/pack.ts'
import { windowFurniture, type StreetGrid } from './region/streets.ts'
import { PROP_FOLD, propKeep, tileFurniture, tileWithin, type TiledFurniture } from './region/propTiles.ts'
import { SIGNAL } from '../02_Define_The_Rules/civic.ts'
import { applyCodeDissolve } from './codeDissolve.ts'
import { applyMatrixMode, createMatrixMode, type MatrixMode } from './matrixMode.ts'
import { createRainParticles, type RainParticles } from './rainParticles.ts'
import { ENV_PROBE_STEP_HOURS, EnvProbe } from './envProbe.ts'
import { acquireDevice, adapterLine, WebGPUUnavailableError } from './gpuDevice.ts'
import { headsetPossible } from '../04_Connect_Hardware/xrSystem.ts'
import { readAdapterLimits, type AdapterLimits } from '../05_Observe_Environment/governor.ts'

export { WebGPUUnavailableError } from './gpuDevice.ts'

/**
 * Pins a SkyMesh to the far plane under either depth convention. three's SkyMesh sets its clip-space z to w, which is
 * the far plane with a conventional depth buffer (z/w = 1) but the NEAR plane with a reversed one, where it would
 * pass the (flipped, greater-or-equal) depth test over the whole city and paint sky over everything. With a reversed
 * buffer the far plane is z/w = 0, the value the buffer is cleared to; the sky writes no depth (SkyMesh sets
 * depthWrite false) and draws after the opaque city (renderOrder 2, world.ts), so it shows exactly where nothing
 * else was drawn, as before. Exported for the wiring test; the vertex node is otherwise SkyMesh's own.
 */
export function skyAtFarPlane(sky: SkyMesh, reversedDepth: boolean): void {
  if (!reversedDepth) return
  const inner = sky.material.vertexNode
  if (!inner) return
  // The sky's own node goes in as the argument, so it stays a visible child of the wrapper (the wiring test walks it).
  sky.material.vertexNode = Fn(([own]: [Node<'vec4'>]) => {
    const p = own.toVar()
    p.z.assign(float(0))
    return p
  })(inner as unknown as Node<'vec4'>)
}

/**
 * The ink of a dissolving prop: the ghost view's pole green (ghost.ts GHOST_COLOR.pole, linear RGB). Stage 01 cannot
 * import stage 07, so the value is repeated here; dissolve.test.ts pins the two equal.
 */
export const PROP_DISSOLVE_INK: readonly [number, number, number] = Object.freeze([0.3, 0.95, 0.6] as [number, number, number])

/**
 * The code dissolve's amounts of one prop list, one float per prop in list order (0 solid, 1 gone): the engine writes
 * `array` and then marks the range it wrote (`mark(start, end)`, end exclusive), which re-uploads the meshes that draw
 * any of it. Each mesh of the list (one, or one per tile of a generated region's map: propTiles.ts) reads its own run of
 * the list through a view of the same array.
 */
export interface PropAmounts {
  readonly array: Float32Array
  mark(start: number, end: number): void
}

/** The code dissolve's amounts of each prop list: the engine writes them. */
export interface PropDissolve {
  lamps: PropAmounts
  trees: PropAmounts
  signals: PropAmounts
}

export interface Gpu {
  renderer: WebGPURenderer
  device: GPUDevice
  adapterInfo: string
  /** three writes GPU timestamps (trackTimestamp asked and kept: the device has timestamp-query): the engine resolves
   *  them only then, so three never warns that tracking is off. */
  timestamps: boolean
  /** The adapter's limits (governor.ts readAdapterLimits): what the card binds, not the defaults the device was made
   *  with (gpuDevice.ts asks for none). The hardware class and the lane ceiling read them (engine.ts Engine.create). */
  limits: AdapterLimits
}

/** A GPUTexture's prototype as far as tolerateIdentitySwizzle touches it. */
interface ViewMaker { createView(descriptor?: { swizzle?: string }): unknown }
const SWIZZLE_SAFE = Symbol.for('crimson-noir.identity-swizzle')

/**
 * three r186 puts `swizzle: 'rgba'` on every texture view it creates (GPUTextureViewDescriptor.js). Chromium builds whose
 * WebGPU still declared that field a dictionary (Chromium 141 is one, and the browsers built on it) refuse the string with
 * a TypeError ("The provided value is not of type 'GPUTextureComponentSwizzle'") on the first view the city draws into,
 * and the page stops at its first frame. 'rgba' is the identity and the default, so it is dropped before the call: where
 * the field is understood nothing changes, where it is not the view is created as it always was. Any other swizzle
 * (none is used here) passes through untouched. Idempotent; exported for the test, which hands in a fake prototype.
 */
export function tolerateIdentitySwizzle(proto: ViewMaker | undefined = (globalThis as { GPUTexture?: { prototype: ViewMaker } }).GPUTexture?.prototype): void {
  if (!proto || (proto as unknown as Record<symbol, boolean>)[SWIZZLE_SAFE]) return
  const native = proto.createView
  proto.createView = function (this: unknown, descriptor?: { swizzle?: string }) {
    if (descriptor && descriptor.swizzle === 'rgba') descriptor.swizzle = undefined
    return native.call(this, descriptor)
  }
  ;(proto as unknown as Record<symbol, boolean>)[SWIZZLE_SAFE] = true
}

export async function createRenderer(
  canvas: HTMLCanvasElement, pixelRatio: number, profile = false, timestamps: (adapter: string) => boolean = () => false,
  samples: (adapter: string) => 0 | 4 = () => 0,
): Promise<Gpu> {
  // The device is asked for here, not by three (gpuDevice.ts): a core adapter as the physics worker asks, three's own
  // features, and a coded error naming the real cause when there is none. Handed a device, three makes no request of
  // its own and so never falls back to WebGL2, which would also claim the canvas for good.
  // Where a headset session is possible, the adapter is asked for as xrCompatible (the WebXR/WebGPU binding wants it).
  const headset = await headsetPossible(navigator)
  const { adapter, device } = await acquireDevice(navigator.gpu, window.isSecureContext !== false, window.location.origin, headset)
  tolerateIdentitySwizzle()
  // The device's own copy first (what the profile always read), the adapter's where a browser has no device copy. Read
  // before three is made: a Peak candidate's three writes GPU timestamps (engine.ts peakOf, governor.ts peakCandidate).
  const info = (device as GPUDevice & { adapterInfo?: GPUAdapterInfo }).adapterInfo ?? adapter.info
  const line = adapterLine(info)
  // Reversed depth: a depth32float buffer that keeps near-equal precision out to the far plane, so the streets and
  // sidewalks laid 3.5 and 4.5 cm over the ground (regionWorld.ts) and the lake 2 cm over it do not fight the ground
  // at a distance. With the plain 24-bit buffer the resolution at d metres is about d² · 6e-7 m for this camera (near
  // 0.1 m): 4 cm at 260 m, 60 cm at 1,000 m, which is the flashing on far streets. Reversed, it is d · 1.2e-7 m
  // (0.12 mm at 1,000 m). three flips the depth functions, the shadow bias and the clear value itself; the sky, which
  // puts itself on the far plane by hand, is told in buildWorld (skyAtFarPlane). WebGPU always honours the setting
  // (only the WebGL backend can refuse it), and createRenderer insists on the WebGPU backend below.
  // `samples` multisamples the renderer's own frame (the direct path), fixed for its life: 4 only for split screen on an
  // MSAA candidate (engine.ts splitSamplesOf); the post chain's passes pin their own (postfx.ts buildPost).
  const renderer = new WebGPURenderer({ canvas, antialias: false, samples: samples(line), powerPreference: 'high-performance', trackTimestamp: profile || timestamps(line), reversedDepthBuffer: true, device })
  await renderer.init()
  const backend = renderer.backend as unknown as { isWebGPUBackend?: boolean; device?: GPUDevice; trackTimestamp?: boolean }
  if (!backend.isWebGPUBackend || !backend.device) {
    releaseGpu({ renderer, device })
    throw new WebGPUUnavailableError('no-adapter', 'WebGPU adapter unavailable; three.js fell back to WebGL2, which cannot run the WGSL crowd.')
  }
  renderer.setPixelRatio(pixelRatio)
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = 0.8
  renderer.outputColorSpace = SRGBColorSpace
  renderer.shadowMap.enabled = true
  // PCFSoftShadowMap was removed from three's WebGPU renderer; PCF with a blur radius replaces it.
  renderer.shadowMap.type = PCFShadowMap
  return { renderer, device, adapterInfo: line, timestamps: backend.trackTimestamp === true, limits: readAdapterLimits(adapter.limits) }
}

/**
 * Lets go of the page's GPU: three's resources, then the device. three destroys only a device it made itself, and this
 * one is the page's (acquireDevice), so a disposed engine or a boot that failed partway destroys it here.
 */
export function releaseGpu(gpu: Pick<Gpu, 'renderer' | 'device'>): void {
  void Promise.resolve(gpu.renderer.dispose()).catch(() => {}).finally(() => gpu.device.destroy())
}

/**
 * The GPUBuffer three created for an attribute. Valid after the attribute has been drawn once. three draws nothing
 * once its device is lost (Renderer._isDeviceLost: a phone taking the GPU back while the page was in the background),
 * so a missing buffer then is a graphics reset, not a bug, and says so.
 */
export function gpuBufferOf(renderer: WebGPURenderer, attribute: BufferAttribute): GPUBuffer {
  const data = (renderer.backend as unknown as { get(o: object): { buffer?: GPUBuffer } }).get(attribute)
  if (data.buffer) return data.buffer
  if ((renderer as unknown as { _isDeviceLost?: boolean })._isDeviceLost === true) {
    throw new WebGPUUnavailableError('gpu-reset', `The GPU device was lost before the city's first frame ("${attribute.name}" was never drawn)`)
  }
  throw new Error(`three has not allocated a GPU buffer for "${attribute.name}" yet`)
}

/** Scale factors the Ring-0 operator may set on the lighting; the engine clamps them to LIGHT_TUNE_RANGE. */
export interface LightTuning {
  /** Aerial haze density. */
  haze: number
  /** Tone-mapping exposure. */
  exposure: number
  /** Direct sun / moon intensity. */
  sun: number
  /** Sky fill (hemisphere light and environment probe). */
  fill: number
}
export const LIGHT_TUNE_RANGE: Readonly<Record<keyof LightTuning, readonly [number, number]>> = {
  haze: [0, 4], exposure: [0.25, 3], sun: [0, 3], fill: [0, 3],
}

/**
 * How far the exposure comes down in daylight, stops: 0 at night, −log₂ 0.56 ≈ 0.84 in full daylight (ND 0.25).
 * The direct render path applies it through the renderer's tone-mapping exposure; the cinema camera applies it as
 * a variable neutral-density filter in its post chain (postfx.ts). Daylight is clamped to 0..1; NaN reads as night.
 */
export function ndStopsFor(daylight: number): number {
  const d = daylight > 0 ? Math.min(1, daylight) : 0
  return Math.log2(1 / (0.56 + 0.44 * (1 - d)))
}

export interface World {
  scene: Scene
  camera: PerspectiveCamera
  boxes: Box[]
  /**
   * Every street prop the page draws: the city's, or a generated region's along every street of its map, listed tile by
   * tile (region/propTiles.ts). Index i of the three lists in turn is the pole index (contact.ts PoleIndex) and the
   * code dissolve's slot (dissolve.ts poleSlot).
   */
  furniture: Furniture
  /** The props the physics realm stands its pole sensors on, which the ghost view draws: the city's own furniture, or a
   *  generated region's street window's (as a region's furniture was before its whole map was furnished). */
  sensors: Furniture
  /** 0 by day, 1 at night: drives window, shop, lamp and signal-head emission. */
  night: UniformNode<'float', number>
  /** Where the real lamp light reaches (materials.ts RealLight): the painted pools fade out inside it. With no lamp lit
   *  (a lite boot, a headset, a tier that lights none, the day) its focus is NO_REAL_LIGHT, so every pool is painted. */
  realLight: RealLight
  /** Seconds on the shared signal clock (drivers and pedestrians read the same value). */
  signalClock: UniformNode<'float', number>
  /**
   * Rain mode (matrixMode.ts): the global-state uniform every surface here reads (the buildings, the streets, the
   * lake, the props, a region's meshes), which the fleet, the rigs and the crowd take too; the engine sets it once a
   * frame and tells the physics realm the mode. The sky never takes it: it is drawn as ever, in every mode.
   */
  matrixMode: MatrixMode
  /**
   * Rain mode's falling code (rainParticles.ts): one mesh of particles in the scene, laid round whichever camera draws
   * it and drawn only while the mode is on. The engine sets it once a frame (the clock, the mode, the room the rain
   * keeps out of); the tier gives it its budget (setRainStreams).
   */
  rain: RainParticles
  /** How many streams of falling code rain mode draws (governor rainStreams): a count and a uniform, so the change never recompiles. */
  setRainStreams(streams: number): void
  /** Sun by day, moon by night: the one shadow-casting light, three's cascaded sun light (sunShadow.ts; quality.ts
   *  tunes its shadow map, its distance and its filter). Its position is its direction: update() writes it. */
  sun: SunLight
  /** The sun shadow filter's tap count (governor shadowTaps): an int uniform, so the change never recompiles. */
  setShadowTaps(count: number): void
  /** Procedural texture resolution, texels per edge: the largest resident size not above `size` (FBM_SIZES).
   *  A swap between textures uploaded at startup: no upload, no shader or pipeline rebuild, no hitch. */
  setTextureSize(size: number): void
  /**
   * How many street lamps, the nearest to the focus, carry a real PointLight after dark (governor lampLights), at most
   * WorldDetail.lampLights; 0 lights none and turns the rooms' ceiling fixtures off. The lights are clustered
   * (cityLights.ts), so the count is a uniform and the change never recompiles; the ground's painted pools fade in
   * beyond the farthest lit lamp.
   */
  setLampLights(count: number): void
  /**
   * How far from the focus a generated region's street furniture is drawn, m (governor propReach): a tile of props with
   * ground within it is shown, and each prop folds down to its foot over the last PROP_FOLD metres. The first reach is
   * taken at once; a later one is glided to by update() (REACH_GLIDE metres a second of its `signalSeconds`), so a tier
   * step's band of props grows or folds rather than popping. Tiles are shown and hidden and the reach is a uniform, so
   * the change never recompiles. The city's furniture is always drawn.
   */
  setPropReach(metres: number): void
  /** Operator tuning read every update(): scale factors (1 = the authored look). Bounds in LIGHT_TUNE_RANGE. */
  tuning: LightTuning
  /**
   * Instanced meshes whose instances update() re-orders (the buildings, sorted front to back for early-z): a slot's
   * previous matrix may be another instance's, so a motion-vector pass must not trust three's per-instance history
   * for them. They never move.
   */
  resorted: readonly InstancedMesh[]
  /**
   * Re-centres the sky and a region's street furniture (the tiles shown, their fold, and with them the painted pools'
   * fade) on another camera before it draws (local split screen: each viewport's head). update() centres them on
   * `camera` and the focus; the lamp lights stay on the lamps update() chose, dimmed for this camera as their poles fold
   * (a lit lamp past its reach goes dark for its draw), the building sort stays where update() put it, and the sun's
   * shadow cascades are fitted to whichever camera three renders (sunShadow.ts), so each viewport gets shadows of its own.
   */
  follow(camera: PerspectiveCamera): void
  /** The region drawn instead of the procedural city (?region), with its counts; null for the city. */
  region: RegionScene | null
  /** A region's painted light (region/paintedLight.ts): its texels a side and the boot's bake, ms; null without one. */
  paintStats: { size: number; ms: number } | null
  /**
   * The code dissolve (codeDissolve.ts) of the props: per-prop amounts the engine writes when the user's body is
   * inside a lamp, a tree or a signal pole (slot i is furniture list index i, whichever tile's mesh draws it). Empty in
   * a region without furniture. View-only. Buildings never dissolve: walls are solid by law.
   */
  dissolve: PropDissolve
  /**
   * Draws the homes' finishes and furniture (07_Execute_Actions/homeView.ts homeInstances): each box, in city metres,
   * in its finish (city.ts STYLE), in the one HomeFurniture mesh. The list replaces whatever was drawn before; an empty
   * list draws nothing. Throws when the list holds more than HOME_INSTANCES boxes (homeView keeps far under it).
   */
  setHomes(list: readonly Building[]): void
  update(hours: number, signalSeconds: number, focusX: number, focusZ: number): SunState
}

/**
 * The most boxes the homes' mesh (HomeFurniture) draws: seven homes of a floor, five wall panels and sixteen pieces of
 * up to four boxes (490), the two sky floors' floors and pieces (130, no panels), and the furnishing draft's ghost and
 * cursor (5), with room to spare. The instances' transforms
 * then fit one uniform buffer under WebGPU's default binding size (64 KiB, 64 bytes each), which is the path three r186
 * picks from the attribute's capacity, not from how many are drawn (Instance.js): past 1,024 it would read them as
 * instanced attributes instead, a different vertex shader from the one the shader tests build (shadowShaders.test.ts).
 */
export const HOME_INSTANCES = 640

/**
 * How much of the world's fixed cost a boot builds: chosen once (engine.ts, from the device profile) before anything
 * compiles, because whether the lamps are lit by clustered PointLights is part of every lit material's shader and the
 * geometry is built once. FULL_WORLD is the city as authored; LITE_WORLD is the one a lite profile (an entry-level
 * phone GPU) boots.
 */
export interface WorldDetail {
  /** The pool of real PointLights for the street lamps nearest the player (cityLights.ts): the most a tier may light
   *  (governor lampLights, World.setLampLights). 0 builds no clustered lighting at all: the lamps are emissive only
   *  after dark and the rooms have no fixtures. */
  lampLights: number
  /** Environment probe cube edge, texels (three's PMREMGenerator size). */
  probeSize: number
  /** Game hours the clock moves between two probe bakes (envProbe.ts). */
  probeStepHours: number
  /** Sky clouds, 0..1 (a uniform; 0 skips the sky shader's cloud noise). */
  cloudCoverage: number
  /** Tree canopy lobes: IcosahedronGeometry detail. */
  canopyDetail: number
  /** Signal lenses: SphereGeometry width and height segments. */
  lensSegments: readonly [number, number]
  /** How far the focus moves before the buildings are re-sorted front to back, m. */
  resortMetres: number
}

export const FULL_WORLD: Readonly<WorldDetail> = Object.freeze({
  lampLights: 384, probeSize: 256, probeStepHours: ENV_PROBE_STEP_HOURS, cloudCoverage: 0.32, canopyDetail: 1, lensSegments: [10, 6] as const, resortMetres: 6,
})

/**
 * The lite boot: no lamp PointLights and no clustered lighting (shorter lit shaders; the lamp heads stay emissive and
 * the ground under them is lit by paint: the city's pools, materials.ts lampPool, and a region's picture,
 * region/paintedLight.ts, with the city's glow on what stands there, CITY_GLOW), a
 * 64² probe baked once a game hour, a cloudless sky, canopies of 20 faces a lobe and coarser lenses (about half the
 * street furniture's triangles), and a building re-sort every 24 m.
 */
export const LITE_WORLD: Readonly<WorldDetail> = Object.freeze({
  lampLights: 0, probeSize: 64, probeStepHours: 1, cloudCoverage: 0, canopyDetail: 0, lensSegments: [6, 4] as const, resortMetres: 24,
})

/** How far the focus moves before the lit lamps are chosen again, m (world.ts placeLampLights). */
export const RESELECT_M = 3

/**
 * The real light's focus while no lamp is lit, engine metres on both axes: far off every map, so the painted pools'
 * fade round it (materials.ts groundMaterial, regionWorld.ts paintedGlow) is whole everywhere. Left at the place of the
 * last choice with a radius of 0, the fade still cut a disc a metre or two wide out of the pools there, for good: on a
 * lite boot (which never lights a lamp) right where the visitor started.
 */
export const NO_REAL_LIGHT = 1e6

/**
 * The glow of a lit city on whatever stands in it, on a night without real lamp light (a lite boot, a headset, a tier
 * that lights no lamp): the irradiance, linear RGB, the hemisphere light gains at full night, from the sky's side (the
 * haze over the streets, cool) and from the ground's (the lit pavement, warm). Paint lights only the ground it is on
 * (materials.ts lampPool, region/paintedLight.ts), and the sky's own night fill is under a fortieth of this (wherever
 * lamps are lit they do the rest), which the tone curve shows as black: without the glow the trees, the people, the
 * cars and the poles of a painted night are black cut-outs over the lit ground; with it they keep a dim colour of
 * their own (a light shirt and a canopy read, a dark suit stays a silhouette). It follows the night as the lamp
 * heads' glow does, and the operator's fill scales it.
 */
export const CITY_GLOW = Object.freeze({ sky: [0.18, 0.21, 0.3] as const, ground: [0.38, 0.29, 0.18] as const })

/** Whether the pass being built writes motion vectors (three's builder knows; its typings leave the method out). */
const needsPrevious = (b: NodeBuilder): boolean => (b as NodeBuilder & { needsPreviousData(): boolean }).needsPreviousData()

/** Merges parts into one geometry with a per-vertex `part` id, so one material can shade them all. */
function assemble(parts: [BufferGeometry, number][]): BufferGeometry {
  const pos: number[] = [], nor: number[] = [], id: number[] = [], idx: number[] = []
  for (const [g, part] of parts) {
    const base = pos.length / 3
    const count = g.getAttribute('position').count
    pos.push(...(g.getAttribute('position').array as Float32Array))
    nor.push(...(g.getAttribute('normal').array as Float32Array))
    for (let i = 0; i < count; i++) id.push(part)
    if (g.index) for (const i of g.index.array) idx.push(base + i)
    else for (let i = 0; i < count; i++) idx.push(base + i)
    g.dispose()
  }
  const out = new BufferGeometry()
  out.setAttribute('position', new Float32BufferAttribute(pos, 3))
  out.setAttribute('normal', new Float32BufferAttribute(nor, 3))
  out.setAttribute('part', new Float32BufferAttribute(id, 1))
  out.setIndex(idx)
  return out
}

/**
 * How fast a generated region's prop reach moves to a new one, m a second of the realm's clock (World.setPropReach):
 * when the tier steps, the band between the two reaches grows out of the street or folds back into it, one fold's
 * depth (PROP_FOLD, propTiles.ts) a second, never all at once. A step counts at most REACH_STEP_MAX seconds, so a
 * frame that hitched does not skip the glide.
 */
export const REACH_GLIDE = PROP_FOLD
export const REACH_STEP_MAX = 0.25

/** A generated region's tiles of props (propTiles.ts) and their fold by distance (PROP_FOLD): the focus (x, z, engine metres) and the reach, m. */
interface PropTiles {
  tiled: TiledFurniture
  focus: UniformNode<'vec2', Vector2>
  reach: UniformNode<'float', number>
}

/** A prop list's amounts (PropAmounts) and the instanced attributes that read its runs. */
function propAmounts(count: number): PropAmounts & { run(start: number, end: number): InstancedBufferAttribute } {
  const array = new Float32Array(count)
  const runs: { start: number; end: number; attribute: InstancedBufferAttribute }[] = []
  return {
    array,
    run(start, end) {
      const attribute = new InstancedBufferAttribute(array.subarray(start, end), 1)
      runs.push({ start, end, attribute })
      return attribute
    },
    mark(start, end) {
      for (const r of runs) if (r.start < end && start < r.end) r.attribute.needsUpdate = true
    },
  }
}

/** Matrices for [x, z, yaw-or-scale] entries. Trees pass `scaleOf` and get a pseudo-random yaw. */
function placed(list: readonly (readonly [number, number, number])[], scaleOf?: (e: readonly [number, number, number]) => number): Matrix4[] {
  const o = new Object3D()
  return list.map((e) => {
    o.position.set(e[0], 0, e[1])
    o.rotation.set(0, scaleOf ? e[2] * 7.3 : e[2], 0)
    o.scale.setScalar(scaleOf ? scaleOf(e) : 1)
    o.updateMatrix()
    return o.matrix.clone()
  })
}

function instanced(geo: BufferGeometry, mat: MeshStandardNodeMaterial, matrices: Matrix4[], name: string): InstancedMesh {
  const mesh = new InstancedMesh(geo, mat, matrices.length)
  matrices.forEach((mx, i) => mesh.setMatrixAt(i, mx))
  mesh.computeBoundingSphere()
  mesh.castShadow = true
  mesh.receiveShadow = true
  mesh.name = name
  return mesh
}

/** A tree's sway in the wind at a place (x, z) and height y over the ground, m: the canopy's alone (part 1). */
const swayAt = (x: Node<'float'>, y: Node<'float'>, z: Node<'float'>, part: Node<'float'>): Node<'vec3'> => {
  const w = sin(time.mul(1.3).add(x.mul(0.21)).add(z.mul(0.17))).mul(0.07).mul(max(y.sub(2.5), 0))
  return vec3(w, 0, w.mul(0.6)).mul(step(0.5, part))
}

/**
 * A generated region's prop material places its own instances: a tile is a plain mesh over instanced geometry, the
 * instance's `place` attribute its foot (x, z), its yaw and its scale, because three builds an InstancedMesh's shader
 * for each mesh (its cache key holds the mesh's id) and a map has hundreds of tiles; as plain meshes every tile of a
 * kind shares one shader and one pipeline, built before the first frame. On the placed prop, the trees' sway (`swayed`),
 * then the fold onto the foot as it nears the reach (PROP_FOLD), so a tile shown or hidden at the reach's edge holds
 * only points on the ground. The geometry's normal turns with the yaw, as three's instancing turns it (a scale is the
 * same on every axis, so it never bends one), so every reader of it sees the prop as it stands: the lit normal, rain
 * mode's plane (matrixMode.ts) and the roughness of a curved face.
 * A pass that writes motion vectors places, sways and folds the previous position the same way: the props never move,
 * so the velocity buffer reads no motion from any of it.
 */
function placeInTiles(material: MeshStandardNodeMaterial, tiles: PropTiles, swayed: ((at: Node<'vec3'>) => Node<'vec3'>) | null): void {
  const place = attribute('place', 'vec4')
  const c = cos(place.z), s = sin(place.z)
  const turn = (p: Node<'vec3'>): Node<'vec3'> => vec3(c.mul(p.x).add(s.mul(p.z)), p.y, c.mul(p.z).sub(s.mul(p.x)))
  const at = (p: Node<'vec3'>): Node<'vec3'> => turn(p).mul(place.w).add(vec3(place.x, 0, place.y))
  const ground = vec3(place.x, 0, place.y)
  const keep = float(1).sub(smoothstep(tiles.reach.sub(PROP_FOLD), tiles.reach, place.xy.sub(tiles.focus).length()))
  material.positionNode = Fn((builder: NodeBuilder) => {
    normalLocal.assign(turn(normalLocal))
    const own = at(positionLocal).toVar()
    const wind = swayed ? swayed(own) : vec3(0, 0, 0)
    if (needsPrevious(builder)) positionPrevious.assign(mix(ground, at(positionPrevious).add(wind), keep))
    return mix(ground, own.add(wind), keep)
  })()
}

/**
 * The street furniture's meshes and their dissolve amounts. The city's (`tiles` null): one instanced mesh of each kind,
 * every prop. A generated region's: one plain mesh of each kind per tile (placeInTiles), sharing the kind's material
 * and shape, its instances its run of the tiled lists (none for an empty run), bounded by a sphere round its props so
 * the camera's frustum and each shadow cascade cull it whole. Returns the meshes per tile (the city's one), in the
 * order lamps, trees, signals.
 */
function furnitureMeshes(f: Furniture, fbm: FbmSet, night: UniformNode<'float', number>, signalClock: UniformNode<'float', number>, matrixMode: MatrixMode, detail: Readonly<WorldDetail>, tiles: PropTiles | null): { meshes: (Mesh | null)[][]; dissolve: PropDissolve } {
  const part = attribute('part', 'float')
  // The code dissolve: a per-instance amount, read by the helper in every stage, each mesh's run of its list's amounts.
  const dissolve = { lamps: propAmounts(f.lamps.length), trees: propAmounts(f.trees.length), signals: propAmounts(f.signals.length) }
  const amount = attribute('dissolve', 'float')
  const origin = positionLocal.mul(0)

  // Street lamps: pole, arm over the road, luminaire (part 1).
  const lampGeo = assemble([
    [new CylinderGeometry(0.06, 0.09, 6.2, 8).translate(0, 3.1, 0), 0],
    [new BoxGeometry(0.08, 0.08, 1.5).translate(0, 6.1, 0.72), 0],
    [new BoxGeometry(0.28, 0.1, 0.55).translate(0, 6.02, 1.4), 1],
  ])
  const lampMat = new MeshStandardNodeMaterial()
  lampMat.colorNode = select(part.greaterThan(0.5), vec3(0.9, 0.9, 0.85), vec3(0.16, 0.17, 0.18))
  lampMat.metalnessNode = float(0.6)
  lampMat.roughnessNode = float(0.45)
  lampMat.emissiveNode = vec3(1.0, 0.82, 0.55).mul(step(0.5, part).mul(night).mul(6))
  if (tiles) placeInTiles(lampMat, tiles, null)
  applyMatrixMode(lampMat, matrixMode.globalState)
  applyCodeDissolve(lampMat, amount, origin, PROP_DISSOLVE_INK)

  // Street trees: trunk (part 0) and a three-lobed canopy (part 1) that sways in the wind.
  const treeGeo = assemble([
    [new CylinderGeometry(0.12, 0.18, 3.2, 7).translate(0, 1.6, 0), 0],
    [new IcosahedronGeometry(1.6, detail.canopyDetail).translate(0, 4.2, 0), 1],
    [new IcosahedronGeometry(1.2, detail.canopyDetail).translate(0.9, 3.7, 0.3), 1],
    [new IcosahedronGeometry(1.1, detail.canopyDetail).translate(-0.7, 3.9, -0.5), 1],
  ])
  const treeMat = new MeshStandardNodeMaterial()
  const leafTone = fbm.sample(positionWorld.xz.div(7)).r
  treeMat.colorNode = select(part.greaterThan(0.5), mix(vec3(0.12, 0.2, 0.07), vec3(0.24, 0.32, 0.1), leafTone), vec3(0.2, 0.15, 0.11))
  treeMat.roughnessNode = float(0.85)
  if (tiles) placeInTiles(treeMat, tiles, (at) => swayAt(at.x, at.y, at.z, part))
  else {
    const swayed = swayAt(positionWorld.x, positionLocal.y, positionWorld.z, part)
    treeMat.positionNode = Fn((builder: NodeBuilder) => {
      // A motion-vector pass sees the canopy where it sways now in both frames: the sway itself moves millimetres per
      // exposure, but a previous position without it would read the whole offset as motion.
      if (needsPrevious(builder)) positionPrevious.assign(positionPrevious.add(swayed))
      return positionLocal.add(swayed)
    })()
  }
  applyMatrixMode(treeMat, matrixMode.globalState)
  applyCodeDissolve(treeMat, amount, origin, PROP_DISSOLVE_INK)

  // Traffic signals: pole, head (part 1), and red / amber / green lenses (parts 2, 3, 4) facing local +z.
  const [lensW, lensH] = detail.lensSegments
  const signalGeo = assemble([
    [new CylinderGeometry(0.08, 0.1, 5.0, 8).translate(0, 2.5, 0), 0],
    [new BoxGeometry(0.36, 1.05, 0.28).translate(0, 4.4, 0.1), 1],
    [new SphereGeometry(0.1, lensW, lensH).scale(1, 1, 0.4).translate(0, 4.75, 0.25), 2],
    [new SphereGeometry(0.1, lensW, lensH).scale(1, 1, 0.4).translate(0, 4.42, 0.25), 3],
    [new SphereGeometry(0.1, lensW, lensH).scale(1, 1, 0.4).translate(0, 4.09, 0.25), 4],
  ])
  const axes = new Float32Array(f.signals.map((s) => s[3]))
  const signalMat = new MeshStandardNodeMaterial()
  const ns = attribute('signalAxis', 'float').greaterThan(0.5)
  const ph = signalClock.mod(SIGNAL.cycle)
  const ewGreen = ph.lessThan(SIGNAL.ewGreen)
  const ewAmber = ph.greaterThanEqual(SIGNAL.ewGreen).and(ph.lessThan(SIGNAL.ewAmber))
  const nsGreen = ph.greaterThanEqual(SIGNAL.ewAmber).and(ph.lessThan(SIGNAL.nsGreen))
  const nsAmber = ph.greaterThanEqual(SIGNAL.nsGreen)
  const green = select(ns, nsGreen, ewGreen)
  const amber = select(ns, nsAmber, ewAmber)
  const red = green.or(amber).not()
  const lens = (id: number, on: Node<'bool'>, c: [number, number, number]) =>
    vec3(...c).mul(step(id - 0.5, part).mul(step(part, id + 0.5)).mul(select(on, float(9), float(0.04))))
  const isLens = part.greaterThan(1.5)
  signalMat.colorNode = select(isLens, vec3(0.05, 0.05, 0.05), select(part.greaterThan(0.5), vec3(0.03, 0.035, 0.03), vec3(0.2, 0.21, 0.2)))
  signalMat.roughnessNode = select(isLens, float(0.15), float(0.5))
  signalMat.metalnessNode = float(0.4)
  signalMat.emissiveNode = lens(2, red, [1.0, 0.08, 0.04]).add(lens(3, amber, [1.0, 0.55, 0.05])).add(lens(4, green, [0.1, 1.0, 0.45]))
  if (tiles) placeInTiles(signalMat, tiles, null)
  applyMatrixMode(signalMat, matrixMode.globalState)
  applyCodeDissolve(signalMat, amount, origin, PROP_DISSOLVE_INK)

  if (!tiles) {
    lampGeo.setAttribute('dissolve', dissolve.lamps.run(0, f.lamps.length))
    treeGeo.setAttribute('dissolve', dissolve.trees.run(0, f.trees.length))
    signalGeo.setAttribute('dissolve', dissolve.signals.run(0, f.signals.length))
    signalGeo.setAttribute('signalAxis', new InstancedBufferAttribute(axes, 1))
    return {
      meshes: [[
        instanced(lampGeo, lampMat, placed(f.lamps), 'StreetLamps'),
        instanced(treeGeo, treeMat, placed(f.trees, (e) => e[2]), 'StreetTrees'),
        instanced(signalGeo, signalMat, placed(f.signals.map((s) => [s[0], s[1], s[2]])), 'TrafficSignals'),
      ]],
      dissolve,
    }
  }

  // Each prop's place for placeInTiles: its foot, its yaw and its scale (a tree's yaw from its size, as the city's).
  const places = (list: readonly (readonly number[])[], tree: boolean): Float32Array => {
    const out = new Float32Array(list.length * 4)
    list.forEach((e, i) => out.set([e[0], e[1], tree ? e[2] * 7.3 : e[2], tree ? e[2] : 1], 4 * i))
    return out
  }
  const placeOf = { lamps: places(f.lamps, false), trees: places(f.trees, true), signals: places(f.signals, false) }
  for (const g of [lampGeo, treeGeo, signalGeo]) g.computeBoundingSphere()
  // A tile mesh of a kind over the run [start, end) of its list: the shape's attributes shared, its own views of the
  // places, the dissolve amounts and the signals' axes, and a sphere round every instance it holds.
  const tileMesh = (kind: 'lamps' | 'trees' | 'signals', base: BufferGeometry, mat: MeshStandardNodeMaterial, [start, end]: readonly [number, number], name: string): Mesh | null => {
    if (end <= start) return null
    const g = new InstancedBufferGeometry()
    for (const [n, a] of Object.entries(base.attributes)) g.setAttribute(n, a)
    g.setIndex(base.index)
    const place = placeOf[kind].subarray(4 * start, 4 * end)
    g.setAttribute('place', new InstancedBufferAttribute(place, 4))
    g.setAttribute('dissolve', dissolve[kind].run(start, end))
    if (kind === 'signals') g.setAttribute('signalAxis', new InstancedBufferAttribute(axes.subarray(start, end), 1))
    g.instanceCount = end - start
    // The shape's sphere at each instance (its centre turned, scaled and moved; its radius scaled), and a little more
    // for the canopy's sway.
    const own = base.boundingSphere!
    const box = new Box3()
    const centre = new Vector3()
    for (let i = 0; i < place.length; i += 4) box.expandByPoint(centre.set(place[i], own.center.y, place[i + 1]))
    box.getCenter(centre)
    let radius = 0
    for (let i = 0; i < place.length; i += 4) {
      const reachOf = Math.hypot(place[i] - centre.x, place[i + 1] - centre.z) + (own.center.length() + own.radius) * place[i + 3]
      radius = Math.max(radius, reachOf)
    }
    g.boundingSphere = new Sphere(centre.clone(), radius + 0.5)
    g.boundingBox = new Box3().setFromCenterAndSize(centre.clone(), new Vector3(2 * radius + 1, 2 * radius + 1, 2 * radius + 1))
    const m = new Mesh(g, mat)
    m.castShadow = true
    m.receiveShadow = true
    m.name = name
    // A tile stands at the origin for good: its matrices are never recomposed, so hundreds of tiles cost the scene's
    // matrix pass nothing each frame.
    m.matrixAutoUpdate = false
    m.matrixWorldAutoUpdate = false
    return m
  }
  const meshes = tiles.tiled.tiles.map((r) => [
    tileMesh('lamps', lampGeo, lampMat, r.lamps, `StreetLamps ${r.i},${r.j}`),
    tileMesh('trees', treeGeo, treeMat, r.trees, `StreetTrees ${r.i},${r.j}`),
    tileMesh('signals', signalGeo, signalMat, r.signals, `TrafficSignals ${r.i},${r.j}`),
  ])
  return { meshes, dissolve }
}

/**
 * The world under its sky. With a region (a pack and where it sits), the region's surveyed buildings, streets and water
 * stand in for the procedural city: no city ground or lake, and no city boxes but the region's own `plan` (a generated
 * region's workplaces, regionWorld.ts hollowLots: each room's glass shell, furniture and ceiling slab, and what the slab
 * carries, and a region's pier), drawn, walled and rasterised as the city's are, and `rooms`, the workplaces among
 * them, whose ceilings get fixtures (the city's are its seed's, interiors.ts workplaces); `transit` (region/transit.ts)
 * adds the window's painted crossings and its strip to the region's meshes; `interiors`, every lot of the map that
 * is a room, a shop or a home (`fixtures`: its ceiling hangs real lights, as a workplace's does), for the painted light
 * (region/paintedLight.ts), which a region with a street window always has; `map`, the whole map's street grid
 * (region/streets.ts mapStreetGrid), along every street of which the region's lamps, trees and signals stand, drawn in
 * tiles by distance (World.setPropReach; without it, the window's), and over which the light is painted (paintGrid). `detail`: FULL_WORLD, or LITE_WORLD for a lite
 * device profile.
 */
export function buildWorld(renderer: WebGPURenderer, seed: number, region: { pack: RegionPack; layout: RegionLayout; streets?: StreetGrid | null; map?: StreetGrid | null; plan?: readonly Building[]; rooms?: readonly Workplace[]; transit?: RegionTransit | null; interiors?: PaintInput['interiors'] } | null = null, detail: Readonly<WorldDetail> = FULL_WORLD): World {
  const scene = new Scene()
  const camera = new PerspectiveCamera(62, 1, 0.1, 2400)
  const plan = region ? [...(region.plan ?? [])] : generateBuildings(seed)
  const boxes = plan.map((b) => b.box)
  // The sky floors' ceilings (materials.ts SKY_CEILINGS): each lot whose clear panes stand round a sky floor, at the
  // panes' top, which is the slab's underside; far below for none (a region has none).
  const skies = new Map<number, Vector3>()
  for (const { box: [x0, , z0, x1, y1, z1], style } of plan) {
    if (style !== STYLE.clear) continue
    const k = Math.floor((x0 + x1) / 2 / CITY.pitch), m = Math.floor((z0 + z1) / 2 / CITY.pitch)
    skies.set(k * 1e4 + m, new Vector3((k + 0.5) * CITY.pitch, y1, (m + 0.5) * CITY.pitch))
  }
  SKY_CEILINGS.forEach((u, i) => u.value.copy([...skies.values()][i] ?? new Vector3(0, -1e9, 0)))
  // A generated region's street furniture stands along every street of its map (region/streets.ts windowFurniture over
  // the whole map's grid; the window's without one), listed tile by tile (region/propTiles.ts) for the meshes below; the
  // physics realm's pole sensors and the ghost view stand along the window alone, as they did before the map was
  // furnished (`sensors`). A surveyed region without a window has none.
  const none: Furniture = { lamps: [], trees: [], signals: [] }
  const propGrid = region ? region.map ?? region.streets ?? null : null
  const tiled = propGrid ? tileFurniture(windowFurniture(propGrid, seed), propGrid) : null
  const furniture: Furniture = region ? tiled?.furniture ?? none : streetFurniture(seed)
  const sensors: Furniture = region ? (region.streets ? windowFurniture(region.streets, seed) : none) : furniture
  const night = uniform(0)
  const signalClock = uniform(0)
  // Where the real lamp light reaches (below): the focus and the farthest lit lamp's distance, for the ground's pools.
  const realLight: RealLight = { focus: uniform(new Vector2()), radius: uniform(0) }
  // Rain mode's one uniform: every surface below takes it; the sky (next) does not. Its falling code is particles in
  // the air (rainParticles.ts), one mesh that reads the same word: in the scene from the start and hidden until
  // the mode is on, so the boot neither compiles nor draws it (its pipeline is built when the mode is first used).
  const matrixMode = createMatrixMode()
  const rain = createRainParticles(matrixMode.globalState)
  scene.add(rain.mesh)

  const skyParams = { turbidity: 3.2, rayleigh: 1.6, mieCoefficient: 0.004, mieDirectionalG: 0.78, cloudCoverage: detail.cloudCoverage }
  const makeSky = () => {
    const s = new SkyMesh()
    s.scale.setScalar(1000)
    for (const [k, v] of Object.entries(skyParams) as [keyof typeof skyParams, number][]) s[k].value = v
    s.frustumCulled = false
    skyAtFarPlane(s, renderer.reversedDepthBuffer)
    return s
  }
  const sky = makeSky()
  sky.renderOrder = 2
  scene.add(sky)

  // Aerial perspective: exp² haze tinted by the sun's height, thinner with altitude.
  const hazeColor = uniform(new Color(0.62, 0.71, 0.82))
  const hazeDensity = uniform(0.0022)
  const heightFade = exp(positionWorld.y.max(0).mul(-0.006)).mul(0.7).add(0.3)
  const optical = hazeDensity.mul(heightFade).mul(positionView.z.negate())
  ;(scene as Scene & { fogNode: unknown }).fogNode = fog(hazeColor, float(1).sub(exp(optical.mul(optical).negate())))

  const envScene = new Scene()
  const envSky = makeSky()
  envScene.add(envSky)
  const pmrem = new PMREMGenerator(renderer)
  // The probe's schedule (envProbe.ts): every bake after the first renders into the first bake's target, so
  // scene.environment stays one texture object and no material is re-keyed. One console line per bake
  // ("[envprobe] 3.1 ms"), five a minute at ?day=24, sits beside the [longtask] lines in a saved console log. The
  // size is the same for every bake (the reused target is that size).
  const probeSize = detail.probeSize
  const envProbe = new EnvProbe<ReturnType<PMREMGenerator['fromScene']>>(
    (reuse) => pmrem.fromScene(envScene, 0.02, 0.1, 100, { renderTarget: reuse, size: probeSize }),
    { stepHours: detail.probeStepHours, onBake: (ms) => console.debug('[envprobe]', `${Math.round(ms * 10) / 10} ms`) },
  )

  const hemi = new HemisphereLight(0xbfd4ea, 0x3a3530, 0.6)
  scene.add(hemi)
  // The sun: three's cascaded sun light, two shadow cascades fitted to the view each shadow pass (sunShadow.ts).
  const sunRig = createSun(renderer)
  const sun = sunRig.light
  scene.add(sun)
  const setShadowTaps = (count: number) => { sunRig.taps.value = clampTaps(count) }

  // One bake, every resolution the quality tiers use, all uploaded (with mips) before the first frame.
  const fbm = new FbmSet(seed)
  fbm.upload(renderer)
  const unit = new BoxGeometry(1, 1, 1).translate(0, 0.5, 0)
  // Each box's finish (city.ts STYLE), per instance: it moves with its matrix when the instances are re-sorted.
  const styles = new InstancedBufferAttribute(new Float32Array(boxes.length), 1)
  unit.setAttribute('style', styles)
  const buildings = new InstancedMesh(unit, applyMatrixMode(buildingMaterial(fbm, night), matrixMode.globalState), boxes.length)
  const matrices = boxes.map(([x0, y0, z0, x1, y1, z1]) => {
    const o = new Object3D()
    o.position.set((x0 + x1) / 2, y0, (z0 + z1) / 2)
    o.scale.set(x1 - x0, y1 - y0, z1 - z0)
    o.updateMatrix()
    return o.matrix.clone()
  })
  const order = boxes.map((_, i) => i)
  const centre = boxes.map(([x0, , z0, x1, , z1]) => [(x0 + x1) / 2, (z0 + z1) / 2])
  const sortedAt = { x: Infinity, z: Infinity }
  // A sky floor's clear panes (STYLE.clear) collide but are never drawn: the view shows through them. Only the drawn
  // boxes keep an instance slot, so the mesh draws order.length of them.
  order.splice(0, order.length, ...order.filter((i) => plan[i].style !== STYLE.clear))
  // One InstancedMesh is one draw, so three cannot depth-sort it. Re-ordering instances front to back
  // lets early-z reject hidden facades before their procedural fragment shading runs.
  const sortBuildings = (x: number, z: number) => {
    if (Math.hypot(x - sortedAt.x, z - sortedAt.z) < detail.resortMetres) return
    sortedAt.x = x
    sortedAt.z = z
    const d = centre.map(([cx, cz]) => (cx - x) ** 2 + (cz - z) ** 2)
    order.sort((a, b) => d[a] - d[b])
    order.forEach((box, slot) => {
      buildings.setMatrixAt(slot, matrices[box])
      styles.setX(slot, plan[box].style)
    })
    buildings.instanceMatrix.needsUpdate = true
    styles.needsUpdate = true
  }
  sortBuildings(CITY_CENTER, CITY_CENTER)
  buildings.count = order.length
  buildings.computeBoundingSphere()
  buildings.castShadow = true
  buildings.receiveShadow = true
  buildings.name = 'Buildings'
  if (!region || plan.length > 0) scene.add(buildings)

  // The seven homes' floors, wall panels and furniture (07_Execute_Actions/homeView.ts): one more instanced draw in the
  // buildings' own material, so a finish or a piece changes by an instance's style and no shader is ever made for it.
  // It has a unit box and a style attribute of its own (the buildings' is sized to their boxes). It starts empty (a
  // count of 0 skips only the draw) yet visible and never culled, and joins the scene with the buildings, so the
  // engine's compileAsync builds its pipeline at boot. Indoors under the slab, it takes shadows and casts none.
  const homeUnit = new BoxGeometry(1, 1, 1).translate(0, 0.5, 0)
  const homeStyles = new InstancedBufferAttribute(new Float32Array(HOME_INSTANCES), 1)
  homeUnit.setAttribute('style', homeStyles)
  const homeMesh = new InstancedMesh(homeUnit, buildings.material, HOME_INSTANCES)
  homeMesh.count = 0
  homeMesh.visible = true
  homeMesh.frustumCulled = false
  homeMesh.castShadow = false
  homeMesh.receiveShadow = true
  homeMesh.name = 'HomeFurniture'
  if (!region || plan.length > 0) scene.add(homeMesh)
  // Each instance's transform, 16 floats a slot, column by column: the box's size on the diagonal and the centre of its
  // foot in the last column (the unit box stands on its own foot, as the buildings' does).
  const homeSlots = homeMesh.instanceMatrix
  const setHomes = (list: readonly Building[]) => {
    if (list.length > HOME_INSTANCES) throw new RangeError(`at most ${HOME_INSTANCES} home boxes, not ${list.length}`)
    const t = homeSlots.array as Float32Array
    t.fill(0, 0, list.length * 16)
    list.forEach(({ box: [x0, y0, z0, x1, y1, z1], style }, i) => {
      const o = i * 16
      t[o] = x1 - x0
      t[o + 5] = y1 - y0
      t[o + 10] = z1 - z0
      t[o + 12] = (x0 + x1) / 2
      t[o + 13] = y0
      t[o + 14] = (z0 + z1) / 2
      t[o + 15] = 1
      homeStyles.setX(i, style)
    })
    homeMesh.count = list.length
    homeSlots.needsUpdate = true
    homeStyles.needsUpdate = true
  }
  // A generated region's props are drawn by distance (showProps below): the focus of the view being drawn and the reach.
  const propFocus = uniform(new Vector2(NO_REAL_LIGHT, NO_REAL_LIGHT))
  const propReach = uniform(0)
  // The map's painted light (region/paintedLight.ts): the lamps' pools, the frontages' spill and the lit floors, baked
  // once into one picture the region's ground reads, over the grid paintGrid picks (the whole map, whose lamps the page
  // draws; a map too big paints its window and the window's lamps, sensors). The picture holds each pool whole
  // (PAINT_MARGIN). The pools fade inside the real light's reach, as the city ground's do, and past the prop reach, as
  // their poles fold (propKeep); the floors under real fixtures show only while those are off (setLampLights).
  const paintFloors = uniform(1)
  let paint: RegionPaint | null = null
  let paintStats: World['paintStats'] = null
  const paintOn = region ? paintGrid(region.map ?? null, region.streets ?? null) : null
  if (region && paintOn) {
    const baking = performance.now()
    const picture = bakePaintedLight({
      window: paintOn, lamps: paintOn === propGrid ? furniture.lamps : sensors.lamps, interiors: region.interiors ?? [],
      frontages: regionFrontages(region.pack, region.layout, paintBounds(paintOn), SPILL.reach),
    })
    paintStats = { size: picture.size, ms: performance.now() - baking }
    console.debug('[paint]', `${picture.size}² at ${PAINT_TEXEL} m, ${Math.round(paintStats.ms)} ms`)
    const map = paintTexture(picture)
    renderer.initTexture(map)
    paint = {
      originX: picture.originX, originZ: picture.originZ, size: picture.size, map, night, real: realLight, floors: paintFloors,
      props: tiled ? { focus: propFocus, reach: propReach } : null,
    }
  }
  const regionScene = region ? regionMeshes(region.pack, region.layout, fbm, night, matrixMode.globalState, region.transit ?? null, paint) : null
  if (regionScene) for (const m of regionScene.meshes) scene.add(m)

  // The ground stops at the seawall; the lake takes over from there (never water over ground: at a distance the
  // two would fight for the depth buffer). It is a grid of SURFACE_PIECE cells, as a region's is: as two triangles
  // 3.2 km by 2 km the depth the software adapter interpolated across them came out centimetres high in many views,
  // and the street won against a home's floor finish 3 to 15 mm over it (homeLayout.ts OVERLAY) and the draft's cursor.
  const south = CITY_CENTER - 1600, north = CITY_CENTER + 1600
  const landDepth = LAKE.shore + LAKE.wall.thickness - south
  const ground = new Mesh(new PlaneGeometry(3200, landDepth, Math.ceil(3200 / SURFACE_PIECE), Math.ceil(landDepth / SURFACE_PIECE)).rotateX(-Math.PI / 2).translate(CITY_CENTER, 0, south + landDepth / 2), applyMatrixMode(groundMaterial(fbm, night, realLight), matrixMode.globalState))
  ground.receiveShadow = true
  ground.renderOrder = 1
  ground.name = 'Streets'
  if (!region) scene.add(ground)
  const lakeDepth = north - (LAKE.shore + LAKE.wall.thickness)
  const lake = new Mesh(new PlaneGeometry(3200, lakeDepth).rotateX(-Math.PI / 2).translate(CITY_CENTER, LAKE.water, north - lakeDepth / 2), applyMatrixMode(waterMaterial(fbm), matrixMode.globalState))
  lake.receiveShadow = true
  lake.name = 'Lake'
  if (!region) scene.add(lake)
  // The street furniture: the city's in one mesh of each kind, always drawn; a generated region's in one of each kind per
  // tile, shown while the tile has ground within the prop reach of the focus (showProps, from update() and follow()),
  // each prop folding to its foot over the reach's last PROP_FOLD metres. A region without furniture draws none and its
  // dissolve amounts are empty (nothing to write).
  const props = !region || tiled ? furnitureMeshes(furniture, fbm, night, signalClock, matrixMode, detail, tiled ? { tiled, focus: propFocus, reach: propReach } : null) : null
  const dissolve: PropDissolve = props?.dissolve ?? { lamps: { array: new Float32Array(0), mark: () => {} }, trees: { array: new Float32Array(0), mark: () => {} }, signals: { array: new Float32Array(0), mark: () => {} } }
  const propMeshes = props?.meshes ?? []
  for (const kinds of propMeshes) for (const mesh of kinds) if (mesh) scene.add(mesh)
  // Which tiles a focus needs (none until the first update), and the fold's focus with them. The city's are always drawn.
  const showProps = (x: number, z: number) => {
    if (!tiled) return
    if (Number.isFinite(x) && Number.isFinite(z)) propFocus.value.set(x, z)
    tiled.tiles.forEach((t, n) => {
      const on = tileWithin(t, x, z, propReach.value)
      for (const mesh of propMeshes[n]) if (mesh) mesh.visible = on
    })
  }
  for (const kinds of tiled ? propMeshes : []) for (const mesh of kinds) if (mesh) mesh.visible = false
  let shownX = Number.NaN, shownZ = Number.NaN
  // The reach asked for (setPropReach); update() glides the drawn one to it (REACH_GLIDE) on the realm's clock.
  let reachWanted = 0, reachSeconds = Number.NaN
  const setPropReach = (metres: number) => {
    reachWanted = Number.isFinite(metres) ? Math.max(0, metres) : 0
    // While nothing is drawn (the boot's first tier, before any glide) the reach is taken at once.
    if (propReach.value === 0) {
      propReach.value = reachWanted
      showProps(shownX, shownZ)
    }
  }
  const glideReach = (seconds: number) => {
    const dt = seconds - reachSeconds
    reachSeconds = seconds
    const gap = reachWanted - propReach.value
    if (gap === 0 || !(dt > 0)) return
    propReach.value += Math.sign(gap) * Math.min(Math.abs(gap), REACH_GLIDE * Math.min(dt, REACH_STEP_MAX))
  }

  // Real light after dark from the lamps nearest the player (as many as the tier allows: setLampLights), so the street,
  // the people, the cars and the facades under them are lit, and from every workplace's ceiling fixtures; the rest of
  // the lamps are emissive heads over the ground's painted pools. The lights are clustered (cityLights.ts): one shader
  // whatever the count, so the tier moves the count and dusk never recompiles. A lite boot builds none of it, and
  // every lamp is emissive only.
  const lampLights = Array.from({ length: detail.lampLights }, () => {
    const l = new PointLight(new Color(...LAMP.color), 0, LAMP.range, LAMP.decay)
    l.visible = false
    scene.add(l)
    return l
  })
  const rooms = detail.lampLights > 0 ? (region ? region.rooms ?? [] : workplaces(seed)) : []
  const fixtureLights = roomFixtures(rooms).map((f) => {
    const l = new PointLight(new Color(...f.color), f.candela, f.range, f.decay)
    l.position.set(f.x, f.y, f.z)
    l.visible = false
    scene.add(l)
    return l
  })
  if (detail.lampLights > 0) clusterCityLights(renderer, scene)
  // A boot that lights no lamp (lite: LITE_WORLD) never asks for one, so it builds no heads and an empty index.
  const lampHeads = detail.lampLights > 0 ? furniture.lamps.map(lampHead) : []
  // The heads in cells (cityLights.ts LampIndex): a region's map has some 23,000 lamps, too many to sort at each reselect.
  const lamps = new LampIndex(lampHeads)
  const nearest: number[] = []
  let litLamps = 0
  /** A lit lamp's intensity this update, before the prop reach dims it (dimBeyondReach). */
  let lampBright = 0
  let placedCount = -1, placedX = Number.NaN, placedZ = Number.NaN
  const setLampLights = (count: number) => {
    litLamps = Math.max(0, Math.min(lampLights.length, Math.floor(count)))
    for (const l of fixtureLights) l.visible = litLamps > 0
    paintFloors.value = litLamps > 0 ? 0 : 1
  }
  // The nearest lamps are chosen again when the focus has moved RESELECT_M or the count changed (the lamp index, the
  // same choice as a sort of every lamp head, cityLights.ts nearestLamps); the brightness follows the night every update.
  const placeLampLights = (fx: number, fz: number, nightness: number) => {
    const want = nightness > 0.002 ? litLamps : 0
    if (want !== placedCount || (want > 0 && (fx - placedX) ** 2 + (fz - placedZ) ** 2 > RESELECT_M * RESELECT_M)) {
      realLight.radius.value = Math.sqrt(lamps.nearest(fx, fz, want, nearest))
      if (want > 0) realLight.focus.value.set(fx, fz)
      else realLight.focus.value.set(NO_REAL_LIGHT, NO_REAL_LIGHT)
      for (let n = 0; n < lampLights.length; n++) {
        const l = lampLights[n]
        if (n < nearest.length) {
          const [x, y, z] = lampHeads[nearest[n]]
          l.position.set(x, y, z)
          l.visible = true
        } else {
          l.visible = false
        }
      }
      placedCount = want; placedX = fx; placedZ = fz
    }
    lampBright = LAMP.candela * nightness
    for (let n = 0; n < nearest.length; n++) lampLights[n].intensity = lampBright
  }
  // In a generated region a lit lamp shines only as far as its pole stands for the view being drawn (propKeep: whole
  // inside the reach's fold, out past it), so no pool of real light lies under a lamp that view does not draw.
  const dimBeyondReach = (fx: number, fz: number) => {
    if (!tiled || !Number.isFinite(fx) || !Number.isFinite(fz)) return
    for (let n = 0; n < nearest.length; n++) {
      const [x, , z] = lampHeads[nearest[n]]
      lampLights[n].intensity = lampBright * propKeep(Math.hypot(x - fx, z - fz), propReach.value)
    }
  }

  const warm = new Color(1.0, 0.62, 0.36)
  const white = new Color(1.0, 0.97, 0.92)
  const moon = new Color(0.55, 0.64, 0.85)
  const dayHaze = new Color(0.66, 0.74, 0.84)
  const duskHaze = new Color(0.86, 0.66, 0.5)
  // Night haze carries a faint city glow so the skyline never sits on pure black.
  const nightHaze = new Color(0.03, 0.036, 0.052)
  const tmp = new Color()
  const lightDir = new Vector3()
  const tuning: LightTuning = { haze: 1, exposure: 1, sun: 1, fill: 1 }

  const update = (hours: number, signalSeconds: number, focusX: number, focusZ: number): SunState => {
    const s = sunAt(hours)
    const day = s.daylight
    night.value = 1 - day
    signalClock.value = signalSeconds
    sky.sunPosition.value.set(s.x, s.y, s.z)
    sky.position.copy(camera.position)

    // Low sun is warm; below the horizon a dim, cool moon lights the city from the opposite sky.
    const golden = Math.max(0, Math.min(1, s.elevationDeg / 25))
    // As the sun drops the sky fill falls faster than the direct beam, which is what makes golden-hour
    // shadows (the city's and your own) long and legible. Both factors are 1 from 25° up (noon unchanged), and the
    // fill cut fades out with daylight (nights unchanged).
    const fill = 1 - 0.45 * (1 - golden) * day
    if (s.elevationDeg > -2) {
      lightDir.set(s.x, Math.max(s.y, 0.04), s.z).normalize()
      sun.color.copy(warm).lerp(white, golden)
      sun.intensity = 3.0 * day * (1 + 0.8 * (1 - golden)) * tuning.sun
    } else {
      lightDir.set(-s.x, Math.max(-s.y, 0.25), -s.z).normalize()
      sun.color.copy(moon)
      sun.intensity = 0.22 * tuning.sun
    }
    hemi.intensity = (0.04 + 0.16 * day) * fill * tuning.fill
    hemi.color.setRGB(0.1, 0.14, 0.22).lerp(tmp.setRGB(0.75, 0.83, 0.92), day)
    hemi.groundColor.setRGB(0.03, 0.03, 0.035).lerp(tmp.setRGB(0.24, 0.22, 0.2), day)
    // A night no real lamp lights (CITY_GLOW): the city's glow joins the fill, as irradiance, so it is divided by the
    // intensity the colours are multiplied by; it fades with the night.
    if (litLamps === 0 && day < 1) {
      const glow = (1 - day) / (0.04 + 0.16 * day)
      hemi.color.setRGB(hemi.color.r + CITY_GLOW.sky[0] * glow, hemi.color.g + CITY_GLOW.sky[1] * glow, hemi.color.b + CITY_GLOW.sky[2] * glow)
      hemi.groundColor.setRGB(hemi.groundColor.r + CITY_GLOW.ground[0] * glow, hemi.groundColor.g + CITY_GLOW.ground[1] * glow, hemi.groundColor.b + CITY_GLOW.ground[2] * glow)
    }
    hazeColor.value.copy(nightHaze).lerp(tmp.copy(duskHaze).lerp(dayHaze, golden), day)
    hazeDensity.value = (0.0022 + 0.0012 * (1 - day)) * tuning.haze
    renderer.toneMappingExposure = 2 ** -ndStopsFor(day) * tuning.exposure

    // Refresh the environment probe as the light changes (about every 12 game minutes), into the same target.
    envSky.sunPosition.value.set(s.x, s.y, s.z)
    if (envProbe.refresh(hours) && scene.environment !== envProbe.target!.texture) scene.environment = envProbe.target!.texture
    scene.environmentIntensity = (0.12 + 0.28 * day) * fill * tuning.fill
    glideReach(signalSeconds)
    placeLampLights(focusX, focusZ, 1 - day)
    dimBeyondReach(focusX, focusZ)
    shownX = focusX; shownZ = focusZ
    showProps(focusX, focusZ)

    if (!region) sortBuildings(focusX, focusZ)
    // The sun light's position is its direction (it shines toward the origin); its two shadow cascades are fitted
    // to the camera and snapped to whole shadow texels by three each shadow pass (sunShadow.ts).
    sun.position.copy(lightDir)
    return s
  }

  const setTextureSize = (size: number) => { fbm.setSize(size) }
  const setRainStreams = (streams: number) => { rain.setStreams(streams) }
  const follow = (other: PerspectiveCamera) => {
    sky.position.copy(other.position)
    showProps(other.position.x, other.position.z)
    dimBeyondReach(other.position.x, other.position.z)
  }

  return { scene, camera, boxes, furniture, sensors, night, realLight, signalClock, matrixMode, rain, setRainStreams, sun, setTextureSize, setLampLights, setPropReach, setShadowTaps, tuning, resorted: region ? [] : [buildings], follow, setHomes, paintStats, region: regionScene, dissolve, update }
}
