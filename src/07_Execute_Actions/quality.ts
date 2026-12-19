// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It turns a quality tier into renderer state, touching only what changed and
 * only through mechanisms three r186's WebGPU renderer absorbs without rebuilding pipelines:
 * - Render scale: renderer.setPixelRatio() resizes the canvas drawing buffer only (CSS size untouched);
 *   the post pass, bloom and FXAA follow the drawing-buffer size each frame. Same path as a window resize.
 * - Render scale above 1 (Peak): the same setPixelRatio, held so the drawing buffer's longer edge stays within the
 *   device's largest 2D texture (pixelRatioFor); a window resize refits it (refitPixelRatio).
 * - Sun shadow distance: the far plane of the sun's shadow camera, which three's SunLightShadow reads every shadow
 *   pass to fit its two cascades to the view out to it (sunShadow.ts): a number, no projection to recompute.
 * - Shadow softness: the filter's disk radius (shadow.radius, a uniform three's filter reads) and its tap count
 *   (World.setShadowTaps: the uniform the filter's taps past five are taken behind, sunShadow.ts). Two writes.
 * - Shadow map size: SunShadowNode.renderShadow() sizes the atlas (two cascades of mapSize side by side) before
 *   every shadow render, so a new mapSize reallocates the depth target on the next shadow pass; the filter reads
 *   the atlas size as a uniform and bind groups are rebuilt when the texture is replaced. No shader changes.
 * - Shadows off/on: renderer.shadowMap.enabled is part of every render object's dynamic cache key, and
 *   light.castShadow is part of the lights cache key, so flipping either rebuilds every lit pipeline (a
 *   visible hitch, again on the way back). Once the shadowed variant exists, shadows are instead parked:
 *   shadow.intensity = 0 (a uniform: fully lit), shadow.autoUpdate = false (the shadow pass is skipped),
 *   and shadow.needsUpdate with a 16² map releases the full-size depth target (the resize bumps the depth
 *   texture's version, so ShadowNode renders the tiny map twice, then stops). The first application (no `prev`)
 *   decides whether the shadowed variant is compiled at all, so a device that starts without shadows
 *   never pays for them; turning them on later compiles that variant once.
 * - Procedural texture resolution: the world swaps the one TextureNode every city material samples through
 *   between FBM textures uploaded (with mips) at startup. Each draw's texture binding notices the new
 *   texture and gets a bind group for it (cached per texture); material cache keys ignore node values and
 *   the layout depends only on format and dimension, so nothing recompiles and nothing uploads (fbmTexture.ts).
 * - Post and crowd culling (the GPU density lottery and draw distance) are delegated to the engine
 *   (render path switch, compute uniform).
 * - Not here: the scene's multisampling, in every scene pipeline's key, so the boot decides it (msaaCandidate).
 * - Lit street lamps and prop reach: World.setLampLights, the lamps nearest the player with a real PointLight (clustered,
 *   cityLights.ts: a uniform count, an unlit lamp's light simply not visible), and World.setPropReach, how far a region's
 *   tiles of street furniture are drawn (meshes shown or hidden, the edge's fold a uniform). Neither recompiles.
 * - Rain mode's falling code: World.setRainStreams, how many streams of particles fall round the eye
 *   (01_Initialize_World/rainParticles.ts: an instance count and a uniform of one pipeline). Nothing recompiles, and
 *   with rain mode off nothing is drawn at any count.
 * - Golden-hour volumetrics and ambient occlusion (Ultra and Peak): the rays' strength uniform (volumetrics.ts) and the
 *   occlusion's tap count, strength and pass switch (postfx.ts GatedSSAO), which the engine writes; each shader compiles
 *   once with the chain, so a tier change writes numbers and a flag: no recompile either way.
 * All of it is silent: no toast, no HUD notice; the terminal's `quality` command shows the tier.
 * What breaks if it is removed? The governor's tier changes and the terminal's `quality` command have no
 * visible effect, and the start tier chosen for a phone is never applied.
 */
import type { WebGPURenderer } from 'three/webgpu'
import type { SunLight } from 'three/addons/lights/SunLight.js'
import type { QualityKnobs } from '../05_Observe_Environment/governor.ts'

export interface QualityTargets {
  renderer: WebGPURenderer
  /** The world's sun (sunShadow.ts): its shadow's map size, distance (camera.far), radius, intensity and update flags. */
  sun: SunLight
  /** Pixel ratio at renderScale 1. */
  basePixelRatio: number
  setCrowd(c: { lodDistance: number; nearRadius: number; density: number; maxDistance: number }): void
  setPost(on: boolean): void
  /** Sun shafts in the post chain: Volumetrics.strength 1 or 0 (a uniform; nothing recompiles). Only
   *  ever true together with `post`. */
  setVolumetrics(on: boolean): void
  /** Ambient occlusion in the post chain: its taps per half-resolution pixel, 0 = off (the engine skips its passes and
   *  writes its strength to 0; nothing recompiles). Only ever above 0 together with `post`. */
  setAmbientOcclusion(taps: number): void
  /** Procedural (FBM) texture resolution, texels per edge: World.setTextureSize. */
  setTextureSize(size: number): void
  /** Street lamps lit by a real PointLight, the nearest to the player: World.setLampLights (0: none, and the rooms'
   *  fixtures off). */
  setLampLights(count: number): void
  /** How far a generated region's street furniture is drawn, m: World.setPropReach (the city's is always drawn). */
  setPropReach(metres: number): void
  /** The sun shadow filter's taps per fragment: World.setShadowTaps (a uniform loop bound; nothing recompiles). */
  setShadowTaps(count: number): void
  /** Streams of falling code rain mode draws: World.setRainStreams (an instance count and a uniform; nothing recompiles). */
  setRainStreams(streams: number): void
  /** The drawing buffer's limit: its longer edge stays within maxEdge texels (the device's maxTextureDimension2D) for a
   *  canvas cssEdge() CSS pixels on its longer side. Absent: no limit (the tests' mock). */
  fit?: { maxEdge: number; cssEdge(): number }
}

/** Shadow map edge while shadows are parked. */
export const PARKED_SHADOW_MAP = 16

/** Pure. The pixel ratio for a render scale, lowered only as far as keeps the drawing buffer's longer edge within maxEdge
 *  texels (WebGPU's default 8192 here: the device asks no limits). A cssEdge under 1 reads as 1. */
export function pixelRatioFor(base: number, scale: number, cssEdge: number, maxEdge = Infinity): number {
  return Math.min(base * scale, maxEdge / Math.max(1, cssEdge))
}
const ratioOf = (k: QualityKnobs, t: QualityTargets): number => pixelRatioFor(t.basePixelRatio, k.renderScale, t.fit?.cssEdge() ?? 1, t.fit?.maxEdge)

/** After a resize (engine.ts resize): the ratio again for the canvas's new size, set only when it moved (the limit
 *  engaged or let go). */
export function refitPixelRatio(k: QualityKnobs, t: QualityTargets): void {
  const r = ratioOf(k, t)
  if (t.renderer.getPixelRatio() !== r) t.renderer.setPixelRatio(r)
}

/** Shadow intensity before parking, restored on the way back (1 unless someone tuned it). */
const parkedIntensity = new WeakMap<object, number>()

/** Call once without `prev` before the scene is first compiled, then with the previously applied knobs
 *  on every change. Only fields that differ from `prev` are applied. */
export function applyQuality(k: QualityKnobs, t: QualityTargets, prev?: QualityKnobs): void {
  if (!prev || prev.renderScale !== k.renderScale) t.renderer.setPixelRatio(ratioOf(k, t))
  if (!prev) t.renderer.shadowMap.enabled = k.shadows
  if (!prev || prev.shadows !== k.shadows || (k.shadows && prev.shadowMapSize !== k.shadowMapSize)) applyShadows(k, t)
  if (!prev || prev.shadowDistance !== k.shadowDistance) t.sun.shadow.camera.far = k.shadowDistance
  if (!prev || prev.shadowRadius !== k.shadowRadius) t.sun.shadow.radius = k.shadowRadius
  if (!prev || prev.shadowTaps !== k.shadowTaps) t.setShadowTaps(k.shadowTaps)
  if (!prev || prev.post !== k.post) t.setPost(k.post)
  // The shafts live in the post chain: a post cap (?post=0) folded into the knobs keeps them off too.
  const rays = k.volumetrics && k.post
  if (!prev || (prev.volumetrics && prev.post) !== rays) t.setVolumetrics(rays)
  // So does the occlusion: a post cap writes 0 taps whatever the tier says.
  const ao = k.post ? k.aoTaps : 0
  if (!prev || (prev.post ? prev.aoTaps : 0) !== ao) t.setAmbientOcclusion(ao)
  if (!prev || prev.textureSize !== k.textureSize) t.setTextureSize(k.textureSize)
  if (!prev || prev.lampLights !== k.lampLights) t.setLampLights(k.lampLights)
  if (!prev || prev.propReach !== k.propReach) t.setPropReach(k.propReach)
  if (!prev || prev.rainStreams !== k.rainStreams) t.setRainStreams(k.rainStreams)
  if (!prev || prev.crowdDensity !== k.crowdDensity || prev.lodDistance !== k.lodDistance ||
    prev.nearRadius !== k.nearRadius || prev.maxDistance !== k.maxDistance) {
    t.setCrowd({ lodDistance: k.lodDistance, nearRadius: k.nearRadius, density: k.crowdDensity, maxDistance: k.maxDistance })
  }
}

function applyShadows(k: QualityKnobs, t: QualityTargets): void {
  const { renderer, sun } = t
  const shadow = sun.shadow
  if (k.shadows) {
    // Compiles the shadowed variant once if this renderer started without it; a no-op afterwards.
    if (!renderer.shadowMap.enabled) renderer.shadowMap.enabled = true
    if (!sun.castShadow) sun.castShadow = true
    if (shadow.mapSize.x !== k.shadowMapSize || shadow.mapSize.y !== k.shadowMapSize) shadow.mapSize.set(k.shadowMapSize, k.shadowMapSize)
    const intensity = parkedIntensity.get(shadow)
    if (intensity !== undefined) {
      shadow.intensity = intensity
      parkedIntensity.delete(shadow)
    }
    shadow.autoUpdate = true
    return
  }
  if (!parkedIntensity.has(shadow)) parkedIntensity.set(shadow, shadow.intensity > 0 ? shadow.intensity : 1)
  shadow.intensity = 0
  shadow.autoUpdate = false
  // Without the shadowed variant there is no shadow map to release.
  if (renderer.shadowMap.enabled && (shadow.mapSize.x !== PARKED_SHADOW_MAP || shadow.mapSize.y !== PARKED_SHADOW_MAP)) {
    shadow.mapSize.set(PARKED_SHADOW_MAP, PARKED_SHADOW_MAP)
    shadow.needsUpdate = true
  }
}
