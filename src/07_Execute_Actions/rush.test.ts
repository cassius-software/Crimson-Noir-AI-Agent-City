// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It pins what a nitrous burn does to the picture (rush.ts): the level rises in a burn and
 * falls after it on the same curve at any frame rate and settles at its ends; the lens opens by RUSH.fov at most and
 * never jerks; the tremor is bounded, gone at rest, and never the same twice in a row; a headset gets nothing of the
 * camera's, and reduced motion gets no lens, no tremor and no longer shutter; no broken number comes out of any of it;
 * and the engine and the post chain apply it where they should (pinned on their sources).
 * What breaks if it is removed? The lens could be left open after a burn, a headset's wearer could have their view
 * moved for them, or a NaN could reach the camera's projection.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { RUSH, flashStep, rushExposure, rushFov, rushShutter, rushStep, rushTremor, rushVignette, type Tremor } from './rush.ts'

const near = (a: number, b: number, tol: number, msg?: string) => assert.ok(Math.abs(a - b) <= tol, msg ?? `${a} ≉ ${b} (±${tol})`)

test('the level rises in a burn and falls after one, on the same curve at any frame rate, and settles at both ends', () => {
  // One time constant in: 63 % of the way, whether in one step or in sixty.
  near(rushStep(0, true, RUSH.rise), 1 - Math.exp(-1), 1e-12)
  let l = 0
  for (let i = 0; i < 60; i++) l = rushStep(l, true, RUSH.rise / 60)
  near(l, 1 - Math.exp(-1), 1e-9)
  // Faster in than out.
  assert.ok(RUSH.rise < RUSH.fall)
  near(rushStep(1, false, RUSH.fall), Math.exp(-1), 1e-12)
  // It arrives: full within a second and a half of a burn at 24 frames a second, gone within six seconds of its end.
  l = 0
  let frames = 0
  while (l < 1) { l = rushStep(l, true, 1 / 24); assert.ok(++frames < 36, 'never full') }
  assert.equal(l, 1)
  frames = 0
  while (l > 0) { l = rushStep(l, false, 1 / 24); assert.ok(++frames < 144, 'never gone') }
  assert.equal(l, 0)
  // Monotonic both ways, and never outside 0..1.
  l = 0
  for (let i = 0; i < 200; i++) { const n = rushStep(l, true, 1 / 60); assert.ok(n >= l && n <= 1); l = n }
  for (let i = 0; i < 600; i++) { const n = rushStep(l, false, 1 / 60); assert.ok(n <= l && n >= 0); l = n }
  // Broken numbers: no time is no change, and a level that is not one is rest.
  for (const dt of [0, -1, Number.NaN, Infinity, -Infinity]) assert.equal(rushStep(0.4, true, dt), 0.4, `dt ${dt}`)
  assert.equal(rushStep(Number.NaN, false, 1 / 60), 0)
  assert.equal(rushStep(7, false, 0), 1)
  assert.equal(rushStep(-3, true, 0), 0)
  assert.ok(Object.isFrozen(RUSH) && Object.isFrozen(RUSH.shake) && Object.isFrozen(RUSH.vignette) && Object.isFrozen(RUSH.flash))
})

test('the flash is the first instant of a burn: 1 on the frame it lights, gone in about a second, never lit by a burn that only goes on', () => {
  assert.equal(flashStep(0, true, 1 / 60), 1)
  assert.equal(flashStep(0.3, true, 0), 1, 'lit again: a fresh flash')
  near(flashStep(1, false, RUSH.flash.fall), Math.exp(-1), 1e-12)
  let f = 1, frames = 0
  while (f > 0) { f = flashStep(f, false, 1 / 24); assert.ok(++frames < 40) }
  assert.equal(flashStep(0, false, 1 / 60), 0, 'a burn going on lights nothing')
  for (const dt of [0, -1, Number.NaN, Infinity]) assert.equal(flashStep(0.5, false, dt), 0.5)
  assert.equal(flashStep(Number.NaN, false, 1 / 60), 0)
  // The exposure it asks for: at most 1 + gain, 1 with none, and a headset's frame is never flashed.
  assert.equal(rushExposure(0), 1)
  near(rushExposure(1), 1 + RUSH.flash.gain, 1e-12)
  near(rushExposure(9), 1 + RUSH.flash.gain, 1e-12)
  assert.equal(rushExposure(Number.NaN), 1)
  assert.equal(rushExposure(1, 'headset'), 1)
  near(rushExposure(1, 'calm'), 1 + RUSH.flash.gain, 1e-12, 'a brighter instant is not motion')
})

test('the lens: the field of view opens by RUSH.fov at most, eased at both ends, and only on a flat screen with motion allowed', () => {
  const base = 62
  assert.equal(rushFov(base, 0), base)
  near(rushFov(base, 1), base + RUSH.fov, 1e-12)
  near(rushFov(base, 0.5), base + RUSH.fov / 2, 1e-12)
  let last = base
  for (let i = 1; i <= 100; i++) { const f = rushFov(base, i / 100); assert.ok(f > last); last = f }
  // Eased: the first and last hundredths move the lens far less than a hundredth in the middle.
  const edge = rushFov(base, 0.01) - base, middle = rushFov(base, 0.51) - rushFov(base, 0.5)
  assert.ok(edge < middle / 10, `${edge} at the start against ${middle} in the middle`)
  assert.ok(base + RUSH.fov < 80, 'still a lens, not a fisheye')
  for (const bad of [Number.NaN, -1]) assert.equal(rushFov(base, bad), base)
  assert.equal(rushFov(base, 5), base + RUSH.fov)
  assert.equal(rushFov(base, 1, 'calm'), base)
  assert.equal(rushFov(base, 1, 'headset'), base)
  // The shutter with it.
  assert.equal(rushShutter(0), 1)
  near(rushShutter(1), 1 + RUSH.shutter, 1e-12)
  assert.equal(rushShutter(Number.NaN), 1)
  assert.equal(rushShutter(1, 'calm'), 1)
  assert.equal(rushShutter(1, 'headset'), 1)
  // The vignette is not motion: reduced motion keeps it, a headset has none.
  assert.equal(rushVignette(0.6), 0.6)
  assert.equal(rushVignette(0.6, 'calm'), 0.6)
  assert.equal(rushVignette(0.6, 'headset'), 0)
  assert.equal(rushVignette(Number.NaN), 0)
  assert.equal(rushVignette(4), 1)
})

test('the tremor: bounded in every part, nothing at rest, never still while it runs, and none under a headset or reduced motion', () => {
  const t: Tremor = { x: 9, y: 9, yaw: 9, pitch: 9 }
  assert.equal(rushTremor(1.234, 0, t), false)
  assert.deepEqual(t, { x: 0, y: 0, yaw: 0, pitch: 0 })
  let peakX = 0, peakYaw = 0, moved = 0
  let was = { x: 0, y: 0, yaw: 0, pitch: 0 }
  for (let i = 0; i < 2400; i++) {
    assert.equal(rushTremor(i / 24, 1, t), true)
    for (const v of [t.x, t.y, t.yaw, t.pitch]) assert.ok(Number.isFinite(v))
    assert.ok(Math.abs(t.x) <= RUSH.shake.metres && Math.abs(t.y) <= RUSH.shake.metres, `frame ${i}: ${t.x}, ${t.y}`)
    assert.ok(Math.abs(t.yaw) <= RUSH.shake.radians && Math.abs(t.pitch) <= RUSH.shake.radians)
    peakX = Math.max(peakX, Math.abs(t.x)); peakYaw = Math.max(peakYaw, Math.abs(t.yaw))
    if (Math.hypot(t.x - was.x, t.y - was.y) > RUSH.shake.metres / 50) moved++
    was = { ...t }
  }
  assert.ok(peakX > RUSH.shake.metres * 0.6 && peakYaw > RUSH.shake.radians * 0.6, 'it uses the travel it is given')
  assert.ok(moved > 2400 * 0.9, `it moves from one presented frame to the next (${moved} of 2400 at 24 a second)`)
  // A centimetre of travel and an eighth of a degree at the most: felt, not read as the head moving.
  assert.ok(RUSH.shake.metres <= 0.01 && RUSH.shake.radians <= 0.0025)
  // It fades with the level squared: at half level a quarter of it.
  const full: Tremor = { x: 0, y: 0, yaw: 0, pitch: 0 }, half: Tremor = { x: 0, y: 0, yaw: 0, pitch: 0 }
  rushTremor(3.21, 1, full)
  rushTremor(3.21, 0.5, half)
  near(half.x, full.x / 4, 1e-12)
  near(half.pitch, full.pitch / 4, 1e-12)
  // Deterministic for a clock; nothing for a broken one, a headset or reduced motion.
  const again: Tremor = { x: 0, y: 0, yaw: 0, pitch: 0 }
  rushTremor(3.21, 1, again)
  assert.deepEqual(again, full)
  for (const mode of ['calm', 'headset'] as const) {
    assert.equal(rushTremor(3.21, 1, t, mode), false, mode)
    assert.deepEqual(t, { x: 0, y: 0, yaw: 0, pitch: 0 })
  }
  for (const bad of [Number.NaN, Infinity]) {
    assert.equal(rushTremor(bad, 1, t), false)
    assert.deepEqual(t, { x: 0, y: 0, yaw: 0, pitch: 0 })
  }
  assert.equal(rushTremor(1, Number.NaN, t), false)
})

const read = (rel: string): string => readFileSync(new URL(rel, import.meta.url), 'utf8')
const between = (s: string, from: string, to: string): string => {
  const a = s.indexOf(from)
  assert.ok(a >= 0, `missing ${from}`)
  const b = s.indexOf(to, a + from.length)
  assert.ok(b > a, `missing ${to}`)
  return s.slice(a, b)
}
const before = (s: string, a: string, b: string, why: string): void => {
  const i = s.indexOf(a), j = s.indexOf(b)
  assert.ok(i >= 0, `missing ${a}`)
  assert.ok(j >= 0, `missing ${b}`)
  assert.ok(i < j, why)
}

test('wiring: the level is stepped every animation frame from the realm\'s own word; the lens and the tremor are on for the draw and the head is put back', () => {
  const engine = read('./engine.ts')
  const frame = between(engine, '  frame(nowMs: number): void {', '  /** One drawn frame')
  // Before the pacer, so a frame that is not drawn still moves the level; from the tank the realm reports, at the wheel.
  before(frame, 'v.rush = rushStep(v.rush, lit, dt)', 'this.pacer.tick(nowMs)', 'stepped whether or not the frame is drawn')
  assert.match(frame, /const lit = \(st\.drivings\[k\] \?\? -1\) >= 0 && st\.nitrous\?\.\[k\]\?\.burning === true\n\s+v\.flash = flashStep\(v\.flash, lit && !v\.lit, dt\)\n\s+v\.lit = lit\n\s+v\.rush = rushStep\(v\.rush, lit, dt\)/)
  const present = between(engine, '  private present(', '  private presentView(')
  // Player 1's: after the mirror's pose (never trembled), before the cull's matrix; off after the draw, before the mirror's head goes back.
  assert.match(present, /const trembling = this\.rushOn\(this\.views\[0\], nowMs, rushMode, !mirror\)\n\s+this\.projScreen\.multiplyMatrices\(cam\.projectionMatrix, cam\.matrixWorldInverse\)/)
  before(present, 'cam.lookAt(mirror.at.x, mirror.at.y, mirror.at.z)', 'this.rushOn(this.views[0]', 'the mirror first')
  assert.match(present, /else this\.gpu\.renderer\.render\(this\.world\.scene, cam\)\n\s+if \(trembling\) this\.rushOff\(this\.views\[0\]\)\n/)
  // The flash on the direct path's exposure, over what the world set this frame (so it never compounds), and the vignette's level.
  before(present, 'this.sun = this.world.update(', 'this.exposureBase = this.gpu.renderer.toneMappingExposure', 'the world sets the exposure first')
  assert.match(present, /this\.gpu\.renderer\.toneMappingExposure = this\.exposureBase \* rushExposure\(this\.views\[0\]\.flash, rushMode\)\n\s+this\.rushLevel\.value = rushVignette\(this\.views\[0\]\.rush, rushMode\)/)
  // The flames and the cabin's lamp with each fresh step, after the built cars are set (the flames come out of what a
  // car wears, and a built car's cabin has the lamp too); none of it in rain mode.
  assert.match(present, /this\.burnView\.sync\(st\.poses, this\.sim\.meta\.kind, st\.drivings, st\.nitrous, st\.simTime, !this\.matrixOn, this\.built\)\n\s+this\.view\.cabinLamps\(st\.drivings, this\.burnView\)\n\s+this\.built\.cabinLamps\(st\.drivings, this\.burnView\)/)
  before(present, 'this.built.sync(st.poses)', 'this.burnView.sync(st.poses', 'the built cars first')
  // Every other viewport: its own level, on and off round its own draw.
  const view = between(engine, '  private presentView(', '  /**\n   * Player k')
  before(view, 'const trembling = this.rushOn(v, this.lastDrawnMs, rushMode, true)', 'v.projScreen.multiplyMatrices(', 'before its cull')
  assert.match(view, /this\.gpu\.renderer\.render\(this\.world\.scene, cam\)\n\s+if \(trembling\) this\.rushOff\(v\)\n/)
  assert.match(view, /this\.gpu\.renderer\.toneMappingExposure = this\.exposureBase \* rushExposure\(v\.flash, rushMode\)/)
  // The cinema camera: a longer shutter, never past the interval, and the flash on its own exposure.
  const expose = between(engine, '  private expose(', '  /** What a burn may ask')
  assert.match(expose, /c\.shutter\.exposure\.value = Math\.min\(1, scale \* rushShutter\(this\.views\[0\]\.rush, rushMode\)\)/)
  assert.match(expose, /c\.exposure\.value = this\.world\.tuning\.exposure \* rushExposure\(this\.views\[0\]\.flash, rushMode\)/)
  // A headset's camera is never written; reduced motion is the system's word.
  const on = between(engine, '  private rushOn(', '  /** The head\'s own pose back')
  before(on, "if (mode === 'headset') return false", 'cam.fov = fov', 'nothing under a headset')
  assert.match(on, /if \(cam\.fov !== fov\) \{\n\s+cam\.fov = fov\n\s+cam\.updateProjectionMatrix\(\)\n\s+\}/, 'the projection is rebuilt only when the lens moves')
  assert.match(on, /cam\.rotation\.set\(s\.pitch \+ t\.pitch, s\.yaw \+ t\.yaw, s\.roll\)/, 'yaw and pitch, never a roll')
  assert.match(engine, /return this\.rig\.headset \? 'headset' : this\.calm\?\.matches \? 'calm' : 'full'/)
  assert.match(engine, /matchMedia\('\(prefers-reduced-motion: reduce\)'\)/)
  assert.match(engine, /this\.lensFov = p\.world\.camera\.fov/, 'the lens is the camera\'s own, read once')
  // The pool on the road moves with the camera alone in the velocity buffer.
  assert.match(engine, /\{ resorted: \[\.\.\.world\.resorted, burnView\.pool\] \}/)
})

test('wiring: the vignette is the frame\'s own at level 0, in both chains, and the chain hands its level out', () => {
  const post = read('./postfx.ts')
  assert.match(post, /const rush = uniform\(0\)\n\s+const vignette = float\(1\)\.sub\(smoothstep\(float\(0\.55\)\.sub\(rush\.mul\(RUSH\.vignette\.reach\)\), 1\.2, length\(screenUV\.sub\(0\.5\)\)\.mul\(1\.4\)\)\.mul\(float\(0\.3\)\.add\(rush\.mul\(RUSH\.vignette\.depth\)\)\)\)/)
  assert.equal((post.match(/vision, ao, rush, release \}/g) ?? []).length, 2, 'both chains')
  // Still a vignette at full level: it starts inside the corners (0.99 in its own measure) and never reaches black.
  assert.ok(0.55 - RUSH.vignette.reach > 0.2 && 0.3 + RUSH.vignette.depth < 0.6)
})
