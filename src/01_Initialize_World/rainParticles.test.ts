// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? Rain mode's particles on the page (rainParticles.ts), as far as Node can hold them: the
 * one mesh and what it must never do (write depth, cast a shadow, take the haze or the lamps, be culled by a box it
 * does not have), when it is shown and how many instances it draws (hidden until the mode is on, so the boot neither
 * compiles nor draws it; the tier's budget with it on, and a new tier's at once), its three uniforms (the clock
 * wrapped, the budget, the room kept dry), and the graph the shader's two functions are called with: the instance's
 * index, the quad's corner, the camera that draws, and the one word every pipeline reads the mode from. Its place in
 * the world (in the scene from the start, its budget from the tier, set every frame by the engine) is read from the
 * sources that wire it. Where each particle is, is rainField.test.ts's; that every stage builds, shadowShaders.test.ts's.
 * What breaks if it is removed? A rain that drew while the mode was off, wrote depth over the city, or stopped
 * following the tier would only show in the browser.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { DoubleSide } from 'three/webgpu'
import { cameraPosition, instanceIndex, positionPrevious, setCurrentStack, stack } from 'three/tsl'
import { LITE, PEAK, TIERS } from '../05_Observe_Environment/governor.ts'
import { RAIN, rainBudget } from './rainField.ts'

// Vite's `?raw` import, for Node (crowdCompute.test.ts's hook): rainParticles.ts imports its WGSL that way.
registerHooks({
  load(url, context, nextLoad) {
    if (!url.endsWith('.wgsl?raw')) return nextLoad(url, context)
    const text = readFileSync(fileURLToPath(url.slice(0, -'?raw'.length)), 'utf8')
    return { format: 'module', source: `export default ${JSON.stringify(text)}`, shortCircuit: true }
  },
})
const { RAIN_INK, createRainParticles } = await import('./rainParticles.ts')
const { createMatrixMode } = await import('./matrixMode.ts')
const { BINARY_GLYPHS } = await import('./codeDissolve.ts')

const read = (path: string): string => readFileSync(new URL(path, import.meta.url), 'utf8')

/** Every node reachable from `n` (three's node graph: children by their property names, a call's by its parameters). */
function nodes(n: unknown): Set<object> {
  const out = new Set<object>()
  const visit = (x: unknown) => {
    if (typeof x !== 'object' || x === null || out.has(x)) return
    out.add(x)
    if (Array.isArray(x)) { for (const e of x) visit(e); return }
    const o = x as Record<string, unknown>
    if (!('isNode' in o)) { for (const v of Object.values(o)) if (typeof v === 'object' && v !== null && 'isNode' in v) visit(v); return }
    for (const [k, v] of Object.entries(o)) if (!k.startsWith('_') && k !== 'parent') visit(v)
  }
  visit(n)
  return out
}
/** The calls of the shader's functions in `n`'s graph: each one's function name and its parameters, in order. */
function calls(n: unknown): { name: string; parameters: unknown[] }[] {
  return [...nodes(n)].filter((x) => x.constructor.name === 'FunctionCallNode').map((x) => {
    const call = x as { functionNode: { code: string }; parameters: Record<string, unknown> }
    return { name: /fn (\w+)/.exec(call.functionNode.code)?.[1] ?? '', parameters: Object.values(call.parameters) }
  })
}

test('the mesh: one quad drawn many times, unlit, blended, read against depth and never written to it, culled by nothing', () => {
  const mode = createMatrixMode()
  const rain = createRainParticles(mode.globalState, TIERS[3].rainStreams)
  const { mesh } = rain
  assert.equal(mesh.name, 'Rain')
  assert.equal(mesh.visible, false, 'hidden until rain mode is on')
  assert.equal(mesh.frustumCulled, false, 'the shader places it round whichever camera draws')
  assert.equal(mesh.castShadow, false)
  assert.equal(mesh.receiveShadow, false)
  assert.ok(mesh.renderOrder > 2, 'after the sky (world.ts draws it at 2)')
  const g = mesh.geometry
  assert.equal(g.isInstancedBufferGeometry, true)
  assert.deepEqual(Object.keys(g.attributes).sort(), ['position', 'uv'], 'no attribute per particle: nothing is stored')
  assert.equal(g.getAttribute('position').count, 4)
  assert.equal(g.index?.count, 6)
  // The quad's corners are the shader's `corner`: half a unit each way.
  const p = g.getAttribute('position')
  for (let i = 0; i < 4; i++) assert.deepEqual([Math.abs(p.getX(i)), Math.abs(p.getY(i)), p.getZ(i)], [0.5, 0.5, 0])
  const m = mesh.material
  assert.equal(m.transparent, true)
  assert.equal(m.depthWrite, false)
  assert.equal(m.depthTest, true)
  assert.equal(m.fog, false, 'the haze does not take the rain')
  assert.equal(m.lights, false, 'nor the lamps: a basic material would still run every clustered light, to light nothing')
  assert.equal(m.side, DoubleSide)
  assert.equal(m.forceSinglePass, true, 'one pass for both faces: three would draw a blended two-sided mesh twice, every particle placed twice')
  assert.equal(m.alphaTest, RAIN_INK.cut)
  assert.ok(m.alphaTest > 0 && m.alphaTest < 0.1, 'a quad\'s empty part is discarded: it leaves the velocity buffer alone')
})

test('how many are drawn: hidden and none until the mode is on, the tier\'s budget with it on, hidden again with it off', () => {
  const mode = createMatrixMode()
  const rain = createRainParticles(mode.globalState)
  const count = (): number => rain.mesh.geometry.instanceCount
  assert.equal(count(), 0, 'no budget yet')
  assert.equal(rain.mesh.visible, false)
  assert.equal(rain.drawn, 0)
  rain.setStreams(TIERS[3].rainStreams)
  const high = rainBudget(TIERS[3].rainStreams)
  assert.deepEqual(rain.budget, high)
  // Before a frame has set the mode, and with the mode off: the mesh is hidden, so three leaves it out of what the
  // boot compiles and out of the boot's frames. Its pipeline is built the first time the mode is switched on.
  assert.equal(rain.mesh.visible, false, 'the boot neither compiles nor draws it')
  assert.equal(count(), 0)
  assert.equal(rain.drawn, 0)
  assert.deepEqual(rain.field.value.toArray(), [high.streams, high.trail, high.splash, high.side])
  rain.set(1, false)
  assert.equal(rain.mesh.visible, false, 'off: hidden')
  assert.equal(count(), 0, 'and not one instance')
  rain.set(1.5, true)
  assert.equal(rain.mesh.visible, true)
  assert.equal(count(), high.instances)
  assert.equal(rain.drawn, high.instances)
  // A tier step while it rains: the count and the uniform at once, the same mesh, the same material.
  const material = rain.mesh.material
  const compiled = material.version
  for (const k of [LITE, TIERS[0], PEAK, TIERS[2]]) {
    rain.setStreams(k.rainStreams)
    const b = rainBudget(k.rainStreams)
    assert.equal(count(), b.instances, k.label)
    assert.equal(rain.mesh.visible, true, k.label)
    assert.deepEqual(rain.field.value.toArray(), [b.streams, b.trail, b.splash, b.side], k.label)
    assert.equal(rain.mesh.material, material)
    assert.equal(material.version, compiled, 'nothing asks the material to compile again')
  }
  // A budget of none while it rains: nothing to show.
  rain.setStreams(0)
  assert.equal(rain.mesh.visible, false)
  assert.equal(count(), 0)
  rain.setStreams(TIERS[2].rainStreams)
  assert.equal(rain.mesh.visible, true)
  rain.set(2, false)
  assert.equal(rain.mesh.visible, false, 'off again: hidden again')
  assert.equal(count(), 0)
  rain.setStreams(PEAK.rainStreams)
  assert.equal(rain.mesh.visible, false, 'a tier step with the mode off shows nothing')
  assert.equal(count(), 0)
  rain.set(2, true)
  assert.equal(rain.mesh.visible, true)
  assert.equal(count(), rainBudget(PEAK.rainStreams).instances)
})

test('set: the clock is wrapped to one period, and the room kept dry is the one given, or none', () => {
  const rain = createRainParticles(createMatrixMode().globalState, LITE.rainStreams)
  rain.set(RAIN.period * 40 + 7.5, true)
  assert.deepEqual(rain.clock.value.toArray(), [7.5, 0, 0, 0])
  assert.deepEqual(rain.shelter.value.toArray(), [0, 0, 0, 0], 'no room')
  rain.set(3, true, { x: 120, z: -64, halfX: 13, halfZ: 13 })
  assert.deepEqual(rain.shelter.value.toArray(), [120, -64, 13, 13])
  rain.set(3.1, true, null)
  assert.deepEqual(rain.shelter.value.toArray(), [0, 0, 0, 0], 'out of the room again')
  // A room that is not one: no size, or not a number.
  rain.set(3.2, true, { x: 5, z: 5, halfX: 0, halfZ: 13 })
  assert.deepEqual(rain.shelter.value.toArray(), [0, 0, 0, 0])
  rain.set(3.3, true, { x: Number.NaN, z: 5, halfX: 13, halfZ: 13 })
  assert.deepEqual(rain.shelter.value.toArray(), [0, 0, 0, 0])
  rain.set(Number.NaN, true)
  assert.deepEqual(rain.clock.value.toArray(), [0, 0, 0, 0])
})

/**
 * The material's position, as a pass builds it: three runs the function behind `positionNode` when it builds a stage,
 * handing it the builder. Run here with a stand-in that only says whether the pass writes motion vectors; the
 * statements it adds (an assignment, in a pass that does) are gathered in `said`.
 */
function positionOf(material: { positionNode: unknown }, motion: boolean): { at: unknown; said: object[] } {
  const call = (material.positionNode as { node: { shaderNode: { jsFunc(builder: unknown): unknown } } }).node
  const gathered = stack()
  setCurrentStack(gathered)
  try {
    const at = call.shaderNode.jsFunc({ needsPreviousData: () => motion })
    return { at, said: [...(gathered as unknown as { nodes: object[] }).nodes] }
  } finally {
    setCurrentStack(null)
  }
}

test('the graph: each vertex is placed, and each particle inked, from its index, the drawing camera and the one word', () => {
  const mode = createMatrixMode()
  const rain = createRainParticles(mode.globalState, TIERS[2].rainStreams)
  const m = rain.mesh.material
  const { at, said } = positionOf(m, false)
  const placed = calls(at).filter((c) => c.name === 'rainGlyphPlace')
  assert.equal(placed.length, 1, 'the position is the shader\'s rainGlyphPlace')
  const [index, corner, eye, word, clock, field, shelter] = placed[0].parameters
  assert.equal(index, instanceIndex, 'its particle is its instance')
  assert.equal((corner as { constructor: { name: string } }).constructor.name, 'SplitNode', 'the quad\'s corner: two of its position\'s parts')
  assert.equal((corner as { components: string }).components, 'xy')
  assert.equal(eye, cameraPosition, 'the field is laid round the camera that draws: every view sees its own')
  assert.equal(word, mode.globalState, 'the mode is read from the one word the surfaces and the crowd read')
  assert.equal(clock, rain.clock)
  assert.equal(field, rain.field)
  assert.equal(shelter, rain.shelter)
  assert.equal(said.filter((n) => n.constructor.name === 'AssignNode').length, 0, 'a pass with no velocity target is told nothing about a frame ago')
  // The ink: the same arguments less the corner, in the colour and in the opacity.
  for (const node of [m.colorNode, m.opacityNode]) {
    const inked = calls(node).filter((c) => c.name === 'rainGlyphInk')
    assert.equal(inked.length, 1)
    assert.deepEqual(inked[0].parameters, [instanceIndex, cameraPosition, mode.globalState, rain.clock, rain.field, rain.shelter])
  }
  assert.equal(calls(m.colorNode).filter((c) => c.name === 'rainGlyphPlace').length, 0)
  // Both of the shader's functions carry its helpers behind them, as one include: the hash first.
  const fn = [...nodes(at)].find((x) => x.constructor.name === 'FunctionCallNode') as unknown as { functionNode: { includes: { code: string }[] } }
  assert.equal(fn.functionNode.includes.length, 1)
  const helpers = fn.functionNode.includes[0].code
  assert.ok(helpers.slice(helpers.indexOf('fn ')).startsWith('fn rainHash('), 'three reads a source from its first function')
  assert.ok(helpers.includes('fn rainGlyph('))
  assert.doesNotMatch(helpers, /fn rainGlyph(?:Place|Ink)\b/, 'the two the material calls are their own nodes')
  // Nothing else of the material is asked for: no mask and no normal of its own.
  assert.equal(m.maskNode, null)
  assert.equal(m.normalNode, null)
})

test('under the cinema camera a glyph says it stood still: its place a frame ago is its place now', () => {
  const rain = createRainParticles(createMatrixMode().globalState, TIERS[4].rainStreams)
  const { at, said } = positionOf(rain.mesh.material, true)
  const told = said.filter((n) => n.constructor.name === 'AssignNode') as unknown as { targetNode: unknown; sourceNode: unknown }[]
  assert.equal(told.length, 1)
  assert.equal(told[0].targetNode, positionPrevious, 'the velocity pass reads the place a frame ago from here')
  assert.equal(told[0].sourceNode, at, 'and it is the very place this frame: the camera\'s motion alone is written')
})

test('the ink\'s look: the alphabet is the product\'s own two glyphs, a stroke fits the quad\'s margin, the head outshines the trail', () => {
  // The glyphs are the code dissolve's (strokes on the unit box): the rain draws no other and loads no font.
  assert.deepEqual(Object.keys(BINARY_GLYPHS), ['zero', 'one'])
  const source = read('./rainParticles.ts')
  assert.ok(source.includes("import { BINARY_GLYPHS } from './codeDissolve.ts'"))
  assert.ok(source.includes('away(BINARY_GLYPHS.zero), away(BINARY_GLYPHS.one)'))
  assert.doesNotMatch(source, /\btexture\(|FontLoader|TextGeometry|\.ttf|\.woff/)
  // A stroke on the box's edge stays inside the quad: half its width is less than the margin (in glyph heights).
  assert.ok(RAIN_INK.stroke < RAIN_INK.inset / (1 - 2 * RAIN_INK.inset))
  assert.ok(RAIN_INK.glowHead > RAIN_INK.glowHigh && RAIN_INK.glowHigh > RAIN_INK.glowLow && RAIN_INK.glowLow > 0)
  assert.ok(RAIN_INK.solidLow > RAIN_INK.cut, 'the dimmest glyph of a trail is still drawn')
  // Green, as the rest of the mode: the trail's green leads its red and blue; the head is nearly white.
  assert.ok(RAIN_INK.trail[1] > RAIN_INK.trail[0] * 4 && RAIN_INK.trail[1] > RAIN_INK.trail[2] * 4)
  assert.ok(Math.min(...RAIN_INK.head) > 0.5)
})

test('its place in the page: in the scene from the start, its budget the tier\'s, set every frame beside the mode\'s word', () => {
  const world = read('./world.ts')
  assert.ok(world.includes('const rain = createRainParticles(matrixMode.globalState)'), 'it reads the world\'s own rain-mode uniform')
  assert.ok(world.includes('scene.add(rain.mesh)'), 'in the scene from the start, hidden: every camera that draws the scene draws the rain once it is on')
  assert.ok(world.includes('const setRainStreams = (streams: number) => { rain.setStreams(streams) }'))
  const quality = read('../07_Execute_Actions/quality.ts')
  assert.ok(quality.includes('if (!prev || prev.rainStreams !== k.rainStreams) t.setRainStreams(k.rainStreams)'), 'a tier step writes the budget, and only when it moved')
  const engine = read('../07_Execute_Actions/engine.ts')
  assert.ok(engine.includes('setRainStreams: (streams) => world.setRainStreams(streams),'))
  // Every frame, right after the word the surfaces read: the same clock, the same mode.
  const word = engine.indexOf('this.world.matrixMode.set(st.simTime, this.matrixOn, cam.position.x, cam.position.z)')
  const set = engine.indexOf('this.world.rain.set(st.simTime, this.matrixOn, this.rainRoom)')
  assert.ok(word >= 0 && set > word && set - word < 400)
  // The room: the one the avatar stands in on foot, only while it rains.
  assert.ok(engine.includes('this.rainRoom = this.matrixOn && driving < 0 ? this.roomOver(av.x, av.z) : null'))
  assert.ok(engine.includes('return room ? { x: room.cx, z: room.cz, halfX: CITY.lotHalf, halfZ: CITY.lotHalf } : null'))
})
