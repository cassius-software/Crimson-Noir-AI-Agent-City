// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It proves in Node what the drawer of the headset mode (xrView.ts) promises, on three's own
 * objects and a canvas that writes down what is drawn on it: that nothing is made before a session and nothing shows
 * after it; that the black goes with the head; that a panel faces the wearer whichever way they are turned, its letters
 * the angles xrPlate.ts asks for; that words are drawn and sent again exactly when they change; that a long row breaks
 * on words, a question is never cut and a caption keeps the place it came from; that no panel covers another; that the
 * row a ray meets (xrMenu.ts menuRowAt) is the row that is seen there; that a colour comes out of three's tone curve as
 * it went in and is read at 7 to 1 or better; and that a view disposed of leaves nothing behind.
 * No pixel is drawn here: how it looks was judged on pictures of a software renderer, and no headset has shown it.
 * What breaks if it is removed? A change to the layout could put the highlight on one row and the press on the next,
 * turn a panel's back to the wearer, upload a texture in every frame, or grey the words at noon, with nothing to notice.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import {
  BackSide, FrontSide, PerspectiveCamera, SRGBColorSpace, Scene, Vector2, Vector3,
  type BufferGeometry, type CanvasTexture, type Mesh, type MeshBasicNodeMaterial,
} from 'three/webgpu'
import { compileWgsl } from '../03_Spawn_Agents/wgslHost.ts'
import { XR_MENU, askMenu, menuRowAt, type XrMenuItem } from './xrMenu.ts'
import {
  PLATE_DMM, PLATE_PLACE, PlateFollow, captionText, dashText, plateKey, plateRows, wheelPose,
  type PlateInput, type PlatePose, type PlateRow, type PlateSize,
} from './xrPlate.ts'
import { XR_FONT, XR_PANEL, XR_PX_PER_DMM, XR_TONE, XR_TYPE, XrView, menuPanel, type XrViewFrame } from './xrView.ts'
import { WEARER } from './xrWearer.ts'

const DEG = Math.PI / 180
const near = (a: number, b: number, eps = 1e-6): boolean => Math.abs(a - b) <= eps
const SIZES: readonly PlateSize[] = ['normal', 'large', 'huge']
const PANELS = ['plate', 'dash', 'menu'] as const
type Panel = (typeof PANELS)[number]

// ---------------------------------------------------------------------------------------------------------------------
// A canvas that writes down what is drawn on it

/** One thing drawn, in canvas pixels from the panel's own corner: a filled or stroked shape (its box), or words. */
interface Drawn { what: 'fill' | 'stroke' | 'words'; text: string; x: number; y: number; w: number; h: number; colour: string; font: string; align: string; way: string }

const sizeOf = (font: string): number => Number(/([\d.]+)px/.exec(font)?.[1] ?? Number.NaN)
/** Letters of unequal width, the figures too, as in many system fonts; bold ones a little wider. */
function measured(text: string, font: string): number {
  let ems = 0
  for (const c of text) ems += c === '1' ? 0.4 : /\d/.test(c) ? 0.6 : /\s/.test(c) ? 0.28 : /\p{Lu}/u.test(c) ? 0.66 : /[il.,:'\u00b7]/.test(c) ? 0.27 : 0.52
  return ems * sizeOf(font) * (font.startsWith(String(XR_TYPE.strong)) ? 1.05 : 1)
}

class FakeInk {
  font = ''
  fillStyle = ''
  strokeStyle = ''
  lineWidth = 0
  textAlign = 'left'
  textBaseline = ''
  direction = 'ltr'
  /** How often the canvas was wiped to be drawn anew, and what has been drawn since. */
  redraws = 0
  drawn: Drawn[] = []
  /** Where the panel's own corner lies on the canvas, px. */
  corner = 0
  private path: [number, number][] = []

  setTransform(_a: number, _b: number, _c: number, _d: number, e: number, _f: number): void { this.corner = e }
  clearRect(): void { this.redraws++; this.drawn = [] }
  measureText(text: string): { width: number } { return { width: measured(text, this.font) } }
  beginPath(): void { this.path = [] }
  closePath(): void { /* the box is the same */ }
  moveTo(x: number, y: number): void { this.path.push([x, y]) }
  lineTo(x: number, y: number): void { this.path.push([x, y]) }
  roundRect(x: number, y: number, w: number, h: number): void { this.path.push([x, y], [x + w, y + h]) }
  fill(): void { this.shape('fill', this.fillStyle) }
  stroke(): void { this.shape('stroke', this.strokeStyle) }
  fillRect(x: number, y: number, w: number, h: number): void { this.note('fill', '', x, y, w, h, this.fillStyle) }
  fillText(text: string, x: number, y: number): void { this.note('words', text, x, y, measured(text, this.font), sizeOf(this.font), this.fillStyle) }

  /** The panel's own ground: the first thing drawn. */
  get ground(): Drawn { return this.drawn[0] }
  get words(): Drawn[] { return this.drawn.filter((d) => d.what === 'words') }

  private shape(what: 'fill' | 'stroke', colour: string): void {
    const xs = this.path.map((p) => p[0]), ys = this.path.map((p) => p[1])
    this.note(what, '', Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), colour)
  }
  private note(what: Drawn['what'], text: string, x: number, y: number, w: number, h: number, colour: string): void {
    assert.ok([x, y, w, h].every(Number.isFinite), `${what} ${text} at ${[x, y, w, h]}`)
    this.drawn.push({ what, text, x, y, w, h, colour, font: this.font, align: this.textAlign, way: this.direction })
  }
}

interface FakeCanvas { width: number; height: number; ink: FakeInk; getContext(): FakeInk }
type PanelMesh = Mesh<BufferGeometry, MeshBasicNodeMaterial>
/** As much of a three node as is read here. */
interface AnyNode { type: string; value?: unknown; op?: string; components?: string; node?: AnyNode; nodes?: AnyNode[]; aNode?: AnyNode; bNode?: AnyNode; uvNode?: AnyNode }

const textureOf = (mesh: PanelMesh): CanvasTexture<FakeCanvas> => (mesh.material.opacityNode as unknown as { node: { value: CanvasTexture<FakeCanvas> } }).node.value

/** A city with a head in it, and a view that draws on canvases like the one above. */
function stage(context = true) {
  const scene = new Scene(), canvases: FakeCanvas[] = []
  const view = new XrView(scene, (width, height) => {
    const ink = new FakeInk()
    canvases.push({ width, height, ink, getContext: () => (context ? ink : (null as unknown as FakeInk)) })
    return canvases[canvases.length - 1] as unknown as HTMLCanvasElement
  })
  const camera = new PerspectiveCamera(90, 1, 0.1, 2400)
  const head = (x: number, y: number, z: number, yaw = 0, pitch = 0): PlatePose => {
    camera.position.set(x, y, z)
    camera.rotation.set(pitch, yaw, 0, 'YXZ')
    camera.updateMatrixWorld()
    return { x, y, z, yaw }
  }
  head(0, 1.6, 0)
  const mesh = (name: Panel | 'fade'): PanelMesh => {
    const found = scene.getObjectByName(`XR ${name}`)
    assert.ok(found, `no mesh for the ${name}`)
    return found as PanelMesh
  }
  const ink = (name: Panel): FakeInk => textureOf(mesh(name)).image.ink
  const frame = (over: Partial<XrViewFrame> = {}): XrViewFrame => ({ camera, exposure: 1, contrast: false, fade: 0, plate: null, dash: null, menu: null, ...over })
  return { scene, canvases, view, camera, head, mesh, ink, frame, show: (over: Partial<XrViewFrame>): void => view.update(frame(over)) }
}
type Stage = ReturnType<typeof stage>

const QUIET: PlateInput = { safety: null, ask: null, notices: [], prompt: null, captions: [], mic: 'muted', driving: null, clock: null, breakDue: false }
const plate = (rows: readonly PlateRow[], pose: PlatePose, size: PlateSize = 'normal'): NonNullable<XrViewFrame['plate']> => ({ key: plateKey(rows), rows, size, pose })
const says = (input: Partial<PlateInput>): PlateRow[] => plateRows({ ...QUIET, ...input })
const menu = (rows: readonly XrMenuItem[], highlight: number, pose: PlatePose, over: Partial<NonNullable<XrViewFrame['menu']>> = {}): NonNullable<XrViewFrame['menu']> =>
  ({ key: JSON.stringify([rows, highlight, over]), title: 'Headset menu', rows, highlight, above: false, below: false, pose, ...over })
const items = (n: number): XrMenuItem[] => Array.from({ length: n }, (_, i) => ({ id: `r${i}`, label: `Row number ${i}`, ...(i % 2 ? { value: `Value ${i}` } : {}) }))

/** Where the wearer's modules put things (xrWearer.ts WEARER, as this file was written): ahead of the eye, below it. */
const ahead = (eye: PlatePose, far: number, down: number): PlatePose => ({ x: eye.x - Math.sin(eye.yaw) * far, y: eye.y - down, z: eye.z - Math.cos(eye.yaw) * far, yaw: eye.yaw })
const menuFor = (eye: PlatePose): PlatePose => ahead(eye, 1.3, 0.12)
const dashFor = (eye: PlatePose): PlatePose => ahead(eye, 0.9, 0.44)
const wheelFor = (eye: PlatePose): PlatePose => wheelPose(eye, eye.yaw, { x: 0, y: 0, z: 0, yaw: 0 })
const SPEECH = 'Ana (12): \u201cEvening. The tram stop is just round the corner, past the bakery with the green door.\u201d'
const CUES = [
  captionText({ text: SPEECH, arrow: '\u2196', word: 'ahead left', metres: 7 }),
  captionText({ text: '[engine approaching]', arrow: '\u2192', word: 'right', metres: 25 }),
  captionText({ text: '[murmur of a crowd, busy with the evening and with itself, and in no hurry]', arrow: '\u2193', word: 'behind', metres: 40 }),
]

/** A point of a panel (canvas pixels from its own corner) in the city. */
function inCity(s: Stage, name: Panel, x: number, y: number): Vector3 {
  const { corner: m, ground: { w, h } } = s.ink(name), mesh = s.mesh(name)
  mesh.updateMatrixWorld()
  return new Vector3((x + m) / (w + 2 * m) - 0.5, 0.5 - (y + m) / (h + 2 * m), 0).applyMatrix4(mesh.matrixWorld)
}
/** How high the head and the foot of a panel stand as seen from the camera, degrees from the level. */
function span(s: Stage, name: Panel): { head: number; foot: number } {
  const { w, h } = s.ink(name).ground, eye = s.camera.position
  const up = (y: number): number => { const p = inCity(s, name, w / 2, y); return Math.atan2(p.y - eye.y, Math.hypot(p.x - eye.x, p.z - eye.z)) / DEG }
  return { head: up(0), foot: up(h) }
}
/** The lines of words on a panel, top to bottom, as they are read: a no-break space is a space. */
const linesOf = (ink: FakeInk): string[] => [...ink.words].sort((a, b) => a.y - b.y).map((d) => d.text.replaceAll('\u00a0', ' '))

// ---------------------------------------------------------------------------------------------------------------------
// What there is, and when

test('nothing is made before a session begins; then four hidden meshes, once, all of them the scene\'s own and none the camera\'s', () => {
  const s = stage()
  const all = s.frame({ fade: 1, plate: plate(says({}), menuFor(s.head(0, 1.6, 0))) })
  s.view.update(all)
  s.view.end()
  assert.equal(s.scene.children.length, 0)
  assert.equal(s.canvases.length, 0)
  s.view.begin()
  assert.deepEqual(s.scene.children.map((c) => c.name), ['XR plate', 'XR dash', 'XR menu', 'XR fade'])
  assert.ok(s.scene.children.every((c) => !c.visible), 'made, and hidden until there is something to show')
  assert.equal(s.canvases.length, 3, 'one canvas a panel')
  assert.ok(s.canvases.every((c) => c.ink.drawn.length === 0))
  const made = [...s.scene.children]
  s.view.end()
  s.view.begin()
  s.view.update(all)
  assert.deepEqual(s.scene.children, made, 'a second session finds them there')
  assert.equal(s.canvases.length, 3)
  for (const c of made) assert.equal(c.parent, s.scene)
  assert.equal(s.camera.children.length, 0)
})

test('each is drawn as a thing of the city that no wall hides: no lamp, no haze, no depth, the menu over the words and the black over all', () => {
  const s = stage()
  s.view.begin()
  for (const name of [...PANELS, 'fade'] as const) {
    const { material: m, renderOrder } = s.mesh(name)
    assert.deepEqual([m.lights, m.fog, m.transparent, m.depthWrite, m.depthTest], [false, false, true, false, false], name)
    assert.equal(m.side, name === 'fade' ? BackSide : FrontSide)
    assert.equal(renderOrder, { plate: 10, dash: 10, menu: 12, fade: 100 }[name])
  }
  for (const name of PANELS) {
    const t = textureOf(s.mesh(name))
    assert.equal(t.colorSpace, SRGBColorSpace)
    assert.equal(t.generateMipmaps, true, 'small letters far off must not shimmer')
  }
})

test('with nothing to say nothing shows, and after the session nothing does whatever is asked', () => {
  const s = stage(), eye = s.head(2, 1.7, -3, 0.4)
  const full = s.frame({ fade: 0.5, plate: plate(says({ prompt: 'Enter the car: trigger' }), ahead(eye, 1.5, 0.5)), dash: { text: '48 km/h', pose: dashFor(eye) }, menu: menu(askMenu(), 0, menuFor(eye)) })
  const shown = (): string[] => s.scene.children.filter((c) => c.visible).map((c) => c.name)
  s.view.begin()
  s.view.update(full)
  assert.deepEqual(shown(), ['XR plate', 'XR dash', 'XR menu', 'XR fade'])
  s.view.update({ ...full, plate: null })
  assert.deepEqual(shown(), ['XR dash', 'XR menu', 'XR fade'])
  s.view.update({ ...full, plate: plate([], ahead(eye, 1.5, 0.5)), dash: { text: '', pose: dashFor(eye) }, menu: null })
  assert.deepEqual(shown(), ['XR fade'], 'a plate without a row and a speed without a figure are nothing')
  for (const fade of [0, -1, Number.NaN]) {
    s.show({ fade })
    assert.deepEqual(shown(), [], `fade ${fade}`)
  }
  s.view.update(full)
  s.view.end()
  assert.deepEqual(shown(), [])
  s.view.update(full)
  assert.deepEqual(shown(), [], 'no session, no words')
  s.view.begin()
  assert.deepEqual(shown(), [], 'and none from the last one')
  s.view.update(full)
  assert.equal(shown().length, 4)
})

test('the black goes with the head, as strong as it is told, and never leaves a gap near the eye', () => {
  const s = stage()
  s.view.begin()
  const fade = s.mesh('fade'), strength = (): unknown => (fade.material.opacityNode as unknown as { value: unknown }).value
  for (const [x, y, z, level] of [[0, 1.6, 0, 1], [40, 3.2, -900.5, 0.5], [-7, 0.4, 12, 0.02]]) {
    s.head(x, y, z, 1, -0.3)
    s.show({ fade: level })
    assert.equal(fade.visible, true)
    assert.equal(strength(), level)
    assert.ok(fade.position.distanceTo(s.camera.position) < 1e-9)
  }
  s.show({ fade: 7 })
  assert.equal(strength(), 1)
  assert.equal(fade.frustumCulled, false)
  fade.geometry.computeBoundingSphere()
  const radius = fade.geometry.boundingSphere!.radius
  assert.ok(radius > s.camera.near * 2 && radius < 1, `a ball of ${radius} m`)
  // The camera may hang under something (a rig): its place in the city is what counts.
  s.camera.position.set(0, 1, 0)
  const rig = new Scene()
  rig.position.set(100, 0, 0)
  rig.add(s.camera)
  rig.updateMatrixWorld(true)
  s.show({ fade: 1 })
  assert.ok(fade.position.distanceTo(new Vector3(100, 1, 0)) < 1e-9)
})

// ---------------------------------------------------------------------------------------------------------------------
// Where it stands

test('a panel shows the wearer its front, level and the right way round, whichever way they are turned', () => {
  const s = stage()
  s.view.begin()
  for (const yaw of [0, 0.7, -2.4, Math.PI, 5]) {
    const eye = s.head(3, 1.7, -8, yaw, -0.2)
    const right = new Vector3(Math.cos(yaw), 0, -Math.sin(yaw))
    for (const lift of [0, 1.1]) {
      const pose = new PlateFollow().snap(eye)
      s.show({ plate: plate(says({ prompt: 'Open' }), { ...pose, y: pose.y + lift }), dash: null, menu: null })
      const mesh = s.mesh('plate'), front = mesh.getWorldDirection(new Vector3()), to = s.camera.position.clone().sub(mesh.position).normalize()
      assert.ok(front.dot(to) > 1 - 1e-9, `the plate looks at the eye from ${lift ? 'above' : 'below'} it at yaw ${yaw}`)
      assert.ok(inCity(s, 'plate', 100, 0).sub(inCity(s, 'plate', 0, 0)).normalize().dot(right) > 1 - 1e-9, 'its lines run level, from left to right')
      assert.ok(inCity(s, 'plate', 0, 0).y > inCity(s, 'plate', 0, 10).y, 'and downwards')
    }
    s.show({ dash: { text: '48 km/h', pose: dashFor(eye) }, menu: null })
    const dash = s.mesh('dash')
    assert.ok(dash.getWorldDirection(new Vector3()).dot(s.camera.position.clone().sub(dash.position).normalize()) > 1 - 1e-9)
    // The menu stands upright: menuRowAt knows no other panel.
    s.show({ menu: menu(items(3), 0, menuFor(eye)) })
    const front = s.mesh('menu').getWorldDirection(new Vector3())
    assert.ok(near(front.y, 0))
    assert.ok(front.dot(new Vector3(Math.sin(yaw), 0, Math.cos(yaw))) > 1 - 1e-9)
    assert.ok(front.dot(s.camera.position.clone().sub(s.mesh('menu').position)) > 0)
  }
})

test('letters are the angles they are asked for from where a panel was put, and grow for a wearer who leans in', () => {
  /** The size in dmm that the words `text` stands in have from the eye. */
  const dmmOf = (s: Stage, name: Panel, text: string, distance: number): number => {
    const d = s.ink(name).words.find((w) => w.text.includes(text))
    assert.ok(d, `${text} is on the ${name}`)
    return (inCity(s, name, 0, 0).distanceTo(inCity(s, name, 0, d.h)) / distance) * 1000
  }
  for (const size of SIZES) {
    const s = stage(), eye = s.head(5, 1.62, 5, 0.3)
    s.view.begin()
    const rows = says({ prompt: 'Open', captions: ['[engine]'] })
    s.show({ plate: plate(rows, new PlateFollow().snap(eye), size) })
    assert.ok(near(dmmOf(s, 'plate', 'Open', PLATE_PLACE.distance), PLATE_DMM[size].text))
    assert.ok(near(dmmOf(s, 'plate', '[engine]', PLATE_PLACE.distance), PLATE_DMM[size].caption))
    // The seat is taken: the plate and the speed are a metre off now.
    s.show({ plate: plate(rows, wheelFor(eye), size), dash: { text: 'D', pose: dashFor(eye) } })
    assert.ok(near(dmmOf(s, 'plate', '[engine]', Math.hypot(PLATE_PLACE.wheel.ahead, PLATE_PLACE.wheel.down)), PLATE_DMM[size].caption))
    assert.ok(near(dmmOf(s, 'dash', 'D', Math.hypot(0.9, 0.44)), PLATE_DMM[size].caption))
    // The menu is in the same size as the rest, its panel the same for all of them.
    s.show({ menu: menu(askMenu(), 0, menuFor(eye)) })
    assert.ok(near(dmmOf(s, 'menu', 'Allow', XR_PANEL.menuDistance), XR_TYPE.menuRow[size]))
    assert.ok(XR_TYPE.menuRow[size] >= PLATE_DMM[size].text)
  }
  const s = stage(), eye = s.head(0, 1.6, 0), pose = new PlateFollow().snap(eye), rows = says({ prompt: 'Open' })
  s.view.begin()
  s.show({ plate: plate(rows, pose) })
  const was = s.mesh('plate').scale.y
  for (let i = 1; i <= 8; i++) { s.head(0, 1.6 - i * 0.02, -i * 0.05); s.show({ plate: plate(rows, pose) }) }
  assert.equal(s.mesh('plate').scale.y, was, 'the plate is a thing in the city, and does not shrink from a face')
  s.head(0, 1.6, 0.6)
  s.show({ plate: plate(rows, pose) })
  assert.ok(near(s.mesh('plate').scale.y / was, Math.hypot(pose.x, pose.y - 1.6, pose.z - 0.6) / PLATE_PLACE.distance), 'a jump of the view puts it anew')
  s.head(0, 1.6, 0.5)
  s.show({ plate: plate(rows, pose), fade: 1 })
  assert.ok(near(s.mesh('plate').scale.y / was, Math.hypot(pose.x, pose.y - 1.6, pose.z - 0.5) / PLATE_PLACE.distance), 'and so does all black, however small the step')
})

test('no panel covers another, at any size: the plate stands over the speed and off the road, and a question\'s words over its answers, where a level look meets them', () => {
  const much: Partial<PlateInput> = { notices: [{ title: 'Headset', body: 'Stop the car to step out' }], prompt: 'Leave the car: squeeze', captions: CUES, mic: 'live', breakDue: true }
  const question = { title: 'City action', body: 'The night watch wants to move your car to the yard on the east side of the river. Let it?' }
  for (const size of SIZES) for (const yaw of [0, 2]) {
    const s = stage(), eye = s.head(-4, 1.21, 9, yaw)
    s.view.begin()
    const dash = { text: dashText({ kmh: 48.3, gear: 'D', limitKmh: 50 }), pose: dashFor(eye) }
    s.show({ plate: plate(says(much), wheelFor(eye), size), dash })
    const words = span(s, 'plate'), speed = span(s, 'dash')
    assert.ok(words.foot > speed.head + 0.3, `${size}: the words end at ${words.foot.toFixed(1)}, the speed begins at ${speed.head.toFixed(1)}`)
    assert.ok(words.head < -5, `${size}: the road from ${words.head.toFixed(1)} degrees up stays free`)
    assert.ok(near(s.mesh('dash').position.y, dash.pose.y), 'the speed is where it is always')
    // Few words leave the plate on its own pose.
    s.show({ plate: plate(says({}), wheelFor(eye), size), dash })
    assert.ok(near(s.mesh('plate').position.y, wheelFor(eye).y))
    // A question on foot, and at the wheel: its words are given the answers' own pose (xrWearer.ts frame).
    const at = ahead(eye, WEARER.menuAhead, WEARER.askDrop)
    for (const wheel of [false, true]) {
      s.show({ plate: plate(says({ ask: question, captions: CUES, mic: 'live' }), at, size), dash: wheel ? dash : null, menu: menu(askMenu(), 0, at, { title: question.title }) })
      const answers = span(s, 'menu'), asked = span(s, 'plate')
      assert.ok(asked.foot > answers.head + 0.3, `${size}: the answers begin at ${answers.head.toFixed(1)}, the question ends at ${asked.foot.toFixed(1)}`)
      assert.ok(asked.foot < -5 && asked.head > 0 && asked.head < 15, `${size}: the words from ${asked.head.toFixed(1)} to ${asked.foot.toFixed(1)}`)
      assert.ok(near(s.mesh('menu').position.y, at.y), 'the answers do not move: a ray is on them')
      if (wheel) assert.ok(span(s, 'dash').head < answers.foot - 0.3, `${size}: and the speed under both`)
      else assert.equal(s.mesh('dash').visible, false)
      assert.equal(linesOf(s.ink('plate')).slice(1).join(' ').startsWith(question.body), true, 'the question is there, whole')
    }
  }
})

test('a pose or an eye that is no number shows no panel and leaves no broken place behind', () => {
  const s = stage(), eye = s.head(0, 1.6, 0), rows = says({ prompt: 'Open' })
  s.view.begin()
  s.show({ plate: plate(rows, { ...menuFor(eye), yaw: Number.NaN }), dash: { text: 'D', pose: { ...dashFor(eye), x: Infinity } }, menu: menu(askMenu(), 0, { ...menuFor(eye), y: Number.NaN }) })
  for (const name of PANELS) assert.equal(s.mesh(name).visible, false, name)
  s.head(0, Number.NaN, 0)
  s.show({ plate: plate(rows, menuFor(eye)), exposure: Number.NaN, fade: 1 })
  assert.equal(s.mesh('plate').visible, false)
  s.scene.updateMatrixWorld(true)
  for (const c of s.scene.children) assert.ok(c.matrixWorld.elements.every(Number.isFinite), c.name)
  s.head(0, 1.6, 0)
  s.show({ plate: plate(rows, menuFor(eye)), exposure: 0 })
  assert.equal(s.mesh('plate').visible, true, 'and it is back with the next good one')
  // A browser that gives no canvas to draw on: the black still works, and it is quiet.
  const blind = stage(false)
  blind.view.begin()
  blind.show({ fade: 1, plate: plate(rows, menuFor(eye)), dash: { text: 'D', pose: dashFor(eye) }, menu: menu(askMenu(), 0, menuFor(eye)) })
  assert.deepEqual(blind.scene.children.filter((c) => c.visible).map((c) => c.name), ['XR fade'])
})

// ---------------------------------------------------------------------------------------------------------------------
// When it is drawn

test('words are drawn and sent again exactly when they change: a key, a size or the contrast, and never a frame, a step, the light or the black', () => {
  const s = stage(), eye = s.head(0, 1.6, 0)
  s.view.begin()
  const work = (): number[] => PANELS.flatMap((n) => [s.ink(n).redraws, textureOf(s.mesh(n)).version])
  let last = work()
  /** What the last frame drew, and that whatever was drawn was sent, once. */
  const fresh = (): string => {
    const now = work(), names = PANELS.filter((_, i) => now[i * 2] !== last[i * 2])
    PANELS.forEach((n, i) => {
      assert.ok(now[i * 2] - last[i * 2] <= 1, `${n} is drawn once`)
      assert.equal(now[i * 2 + 1] - last[i * 2 + 1], now[i * 2] - last[i * 2], `${n} is sent when it is drawn`)
    })
    last = now
    return names.join(' ')
  }
  const rows = says({ prompt: 'Open' }), other = says({ prompt: 'Close' })
  let f = s.frame({ plate: plate(rows, new PlateFollow().snap(eye)), dash: { text: '48 km/h', pose: dashFor(eye) }, menu: menu(items(3), 0, menuFor(eye)) })
  s.view.update(f)
  assert.equal(fresh(), 'plate dash menu')
  for (let i = 0; i < 200; i++) {
    // The same words in new objects, as a frame may bring them, while everything else changes.
    const at = s.head(i * 0.01, 1.6 + 0.02 * Math.sin(i), -i * 0.03, i * 0.02)
    s.view.update({ ...f, exposure: 0.56 + (i % 45) / 100, fade: (i % 10) / 10, plate: plate([...rows], ahead(at, 1.5, 0.4)), dash: { ...f.dash!, pose: dashFor(at) }, menu: { ...f.menu!, pose: menuFor(at) } })
    assert.equal(fresh(), '', `frame ${i}`)
  }
  const step = (over: Partial<XrViewFrame>, drew: string): void => { f = { ...f, ...over }; s.view.update(f); assert.equal(fresh(), drew); s.view.update(f); assert.equal(fresh(), '') }
  step({ plate: plate(other, f.plate!.pose) }, 'plate')
  step({ dash: { text: '49 km/h', pose: f.dash!.pose } }, 'dash')
  step({ menu: menu(items(3), 1, f.menu!.pose) }, 'menu')
  step({ contrast: true }, 'plate dash menu')
  step({ contrast: false }, 'plate dash menu')
  step({ plate: plate(other, f.plate!.pose, 'huge') }, 'plate dash menu')
  // Away and back, and into another session: what is on the canvases is still true.
  step({ plate: null, dash: null, menu: null }, '')
  step({ plate: plate(other, menuFor(eye), 'huge'), dash: { text: '49 km/h', pose: dashFor(eye) }, menu: menu(items(3), 1, menuFor(eye)) }, '')
  s.view.end()
  s.view.begin()
  step({}, '')
})

test('a plate beside another panel is drawn again only when its words have to be cut for it', () => {
  const s = stage(), eye = s.head(0, 1.2, 0), dash = { text: '48 km/h', pose: dashFor(eye) }
  s.view.begin()
  const few = plate(says({ captions: CUES.slice(1, 2), mic: 'live' }), wheelFor(eye)), many = plate(says({ captions: CUES, mic: 'live' }), wheelFor(eye))
  const drew = (over: Partial<XrViewFrame>): number => { const was = s.ink('plate').redraws; s.show(over); return s.ink('plate').redraws - was }
  assert.equal(drew({ plate: few }), 1)
  assert.equal(drew({ plate: few, dash }), 0, 'there was room for these all along')
  assert.equal(drew({ plate: few }), 0)
  assert.equal(drew({ plate: many }), 1)
  const alone = linesOf(s.ink('plate'))
  assert.equal(drew({ plate: many, dash }), 1)
  const beside = linesOf(s.ink('plate'))
  assert.ok(beside.length < alone.length, 'less is said at the wheel')
  assert.equal(beside.at(-1), 'Microphone live', 'but never that the microphone listens')
  assert.equal(beside[0], alone[0], 'and the first caption stays')
  assert.equal(drew({ plate: many, dash }), 0)
  assert.equal(drew({ plate: many }), 1)
  assert.deepEqual(linesOf(s.ink('plate')), alone)
})

// ---------------------------------------------------------------------------------------------------------------------
// The words

test('a long row breaks between words into two lines and is then cut; a warning and a question are given whole; short rows get a small plate', () => {
  const long = 'The last tram has left the depot and will not stop at the harbour tonight because the bridge is raised for a ship that nobody expected'
  for (const size of SIZES) {
    const s = stage(), pose = new PlateFollow().snap(s.head(0, 1.6, 0))
    s.view.begin()
    s.show({ plate: plate([{ kind: 'notice', text: long, strong: false }], pose, size) })
    const lines = linesOf(s.ink('plate')), inner = (XR_TYPE.width[size] - 2 * XR_TYPE.side) * XR_PX_PER_DMM
    assert.equal(lines.length, 2, size)
    assert.ok(lines[1].endsWith('\u2026'))
    const kept = lines.join(' ').slice(0, -1)
    assert.ok(long.startsWith(`${kept} `), `cut between two words: ${kept}`)
    for (const d of s.ink('plate').words) assert.ok(d.w <= inner && d.x >= 0 && d.x + d.w <= s.ink('plate').ground.w)
    // Whole on its own, and whole where there is little room and something else gives way.
    for (const kind of ['safety', 'ask'] as const) for (const beside of [false, true]) {
      const rows: PlateRow[] = [{ kind, text: `First. ${long}`, strong: false }, { kind, text: long, strong: true }, ...says({ prompt: 'Open', captions: CUES, mic: 'live' })]
      s.show({ plate: plate(rows, pose, size), menu: beside ? menu(askMenu(), 0, menuFor(s.head(0, 1.6, 0))) : null })
      assert.ok(linesOf(s.ink('plate')).join(' ').startsWith(`First. ${long} ${long}`), `${kind} at ${size}`)
      assert.equal(linesOf(s.ink('plate')).at(-1), 'Microphone live')
    }
    s.show({ plate: plate(says({ ask: { title: 'City action', body: long } }), pose, size) })
    const wide = s.ink('plate').ground.w
    assert.equal(wide, XR_TYPE.width[size] * XR_PX_PER_DMM)
    s.show({ plate: plate(says({}), pose, size) })
    assert.ok(s.ink('plate').ground.w < wide / 1.5 && s.ink('plate').ground.h < s.canvases[0].height / 5, 'one short row covers little of the street')
  }
})

test('a caption that is cut keeps the place it came from; on a single line its arrow has to do', () => {
  const s = stage(), eye = s.head(0, 1.6, 0), pose = new PlateFollow().snap(eye)
  s.view.begin()
  s.show({ plate: plate(says({ captions: [CUES[0]], mic: 'off' }), pose) })
  const [first, second, ...rest] = linesOf(s.ink('plate'))
  assert.equal(rest.length, 0)
  assert.ok(first.startsWith('\u2196 Ana (12): '), first)
  assert.match(second, /^[^\u2026]+\u2026 \u00b7 ahead left, 7 m$/u)
  assert.ok(CUES[0].startsWith(`${first} ${second.slice(0, second.indexOf('\u2026'))}`), 'nothing is missing before the cut')
  // However long the words, the place ends the last line, in one piece: never a distance on a line of its own.
  for (const size of SIZES) for (let n = 1; n < 40; n++) {
    s.show({ plate: plate([{ kind: 'caption', text: `\u2193 [${'a crowd '.repeat(n).trim()}] \u00b7 behind, 40 m`, strong: false }], pose, size) })
    const lines = linesOf(s.ink('plate'))
    assert.ok(lines.length <= 2 && lines.at(-1)!.endsWith('\u00b7 behind, 40 m'), lines.join(' / '))
  }
  // What follows a middle dot in somebody's own words is no place when it is longer than a line, and breaks as words do.
  const dotted = `Ana (12): one \u00b7 ${'more of the same '.repeat(4)}`.trim()
  s.show({ plate: plate(says({ captions: [dotted], mic: 'off' }), pose) })
  assert.ok(linesOf(s.ink('plate')).every((l) => dotted.split(' ').includes(l.split(' ')[0])), linesOf(s.ink('plate')).join(' / '))
  // One that fits is left alone, and so is one without a place.
  for (const text of [CUES[1], '[engine]']) {
    s.show({ plate: plate(says({ captions: [text], mic: 'off' }), pose) })
    assert.deepEqual(linesOf(s.ink('plate')), [text])
  }
  // So much at once that the last ones give way: whole lines go, the arrow in front stays.
  const all = says({ ask: { title: 'City action', body: 'May the watch look in the boot?' }, captions: CUES, mic: 'live' })
  s.show({ plate: plate(all, pose), menu: menu(askMenu(), 0, menuFor(eye)) })
  const lines = linesOf(s.ink('plate'))
  assert.equal(lines.at(-1), 'Microphone live')
  assert.ok(lines.some((l) => l.startsWith('\u2196 Ana (12)')))
  assert.ok(!lines.some((l) => l.startsWith('\u2193')), 'the third caption is the first to go')
  assert.ok(s.ink('plate').ground.h <= XR_TYPE.heightBeside * XR_PX_PER_DMM)
})

test('whatever is said, every line stands on the panel, none on another, and right-to-left words and emoji are drawn as they are', () => {
  const FOREIGN = [
    '\u2196 \u05d3\u05e0\u05d4 (7): \u201c\u05e2\u05e8\u05d1 \u05d8\u05d5\u05d1\u201d \u00b7 ahead left, 7 m',
    '\u2192 \u0633\u0644\u0645\u0649 (3): \u201c\u0645\u0633\u0627\u0621 \u0627\u0644\u062e\u064a\u0631\u201d \u00b7 right, 9 m',
    `\u2191 Mei (4): \u201c${'\u665a\u4e0a\u597d\ud83d\ude0a\ud83d\udc69\u200d\ud83d\udcbb'.repeat(12)}\u201d \u00b7 ahead, 4 m`,
  ]
  // Far more than the city ever warns of or asks: the canvas is the end even of what is otherwise never cut.
  const heavy = says({ safety: Array.from({ length: 8 }, (_, i) => `${i} ${'warning '.repeat(23)}`) })
  const asking = says({ ask: { title: 'A request about the car', body: 'question '.repeat(21) }, notices: [{ title: 'Headset', body: SPEECH }], prompt: 'Open', captions: CUES, mic: 'live', breakDue: true })
  const broken: PlateRow[] = [{ kind: 'caption', text: '\ud83d', strong: false }, { kind: 'caption', text: ' \u00b7 ', strong: true }, { kind: 'caption', text: '\u00b7 x \u00b7 '.repeat(60), strong: false }, { kind: 'status', text: 'x'.repeat(400), strong: false }]
  const eye = { x: 0, y: 1.6, z: 0, yaw: 0 }, pose = new PlateFollow().snap(eye)
  for (const size of SIZES) for (const rows of [says({ captions: FOREIGN }), says({ captions: CUES, notices: [{ title: 'Headset', body: SPEECH }], prompt: 'Open', breakDue: true }), heavy, asking, broken]) {
    const s = stage()
    s.view.begin()
    s.show({ plate: plate(rows, pose, size), dash: { text: size === 'huge' ? '1'.repeat(200) : '9'.repeat(200), pose: dashFor(eye) } })
    for (const name of ['plate', 'dash'] as const) {
      const ink = s.ink(name), { w, h } = ink.ground, canvas = textureOf(s.mesh(name)).image
      assert.ok(w + 2 * ink.corner <= canvas.width && h + 2 * ink.corner <= canvas.height, `${name} ${size}: ${w} x ${h} on ${canvas.width} x ${canvas.height}`)
      let foot = 0
      for (const d of [...ink.words].sort((a, b) => a.y - b.y)) {
        if (name === 'plate') assert.ok(d.y - 0.75 * d.h >= foot - 1e-6, `${d.text} stands clear of the line above`)
        foot = name === 'plate' ? d.y : 0
        assert.ok(d.y - 0.75 * d.h > 0 && d.y + 0.25 * d.h <= h, `${d.text} at ${d.y} of ${h}`)
        const left = d.align === 'right' ? d.x - d.w : d.align === 'center' ? d.x - d.w / 2 : d.x
        assert.ok(left >= 0 && left + d.w <= w + 1e-6, `${d.text.slice(0, 20)} from ${left} to ${left + d.w} of ${w}`)
      }
    }
  }
  const s = stage()
  s.view.begin()
  s.show({ plate: plate(says({ captions: FOREIGN }), pose) })
  const { words, ground } = s.ink('plate'), side = XR_TYPE.side * XR_PX_PER_DMM
  for (const d of words) {
    const back = /[\u0590-\u06ff]/.test(d.text)
    assert.deepEqual([d.way, d.align, d.x], back ? ['rtl', 'right', ground.w - side] : ['ltr', 'left', side], d.text)
    assert.ok(!/\p{Cs}/u.test(d.text), 'no emoji is cut in two')
  }
  assert.deepEqual(linesOf(s.ink('plate')).slice(0, 2), FOREIGN.slice(0, 2))
})

test('the speed changes its figures and nothing else: every other letter stays where it was', () => {
  const s = stage(), pose = dashFor(s.head(0, 1.2, 0))
  s.view.begin()
  const seen = [48, 11, 99, 50, 10].map((kmh) => {
    s.show({ dash: { text: dashText({ kmh, gear: 'D', limitKmh: 50 }), pose } })
    assert.equal(s.ink('dash').words.map((d) => d.text).join(''), `${kmh} km/h  D  limit 50`)
    return { wide: s.mesh('dash').scale.x, still: s.ink('dash').words.slice(2).map((d) => [d.text, d.x]) }
  })
  for (const at of seen) assert.deepEqual(at, seen[0])
})

// ---------------------------------------------------------------------------------------------------------------------
// The menu

test('the row a ray meets is the row that is seen there, for every number of rows, wherever the menu stands', () => {
  const s = stage()
  s.view.begin()
  for (const [n, yaw] of [[1, 0], [2, 0.9], [5, -2.2], [8, Math.PI], [11, 4]]) {
    const eye = s.head(6 - n, 1.7, n * 3, yaw), pose = menuFor(eye), rows = items(n), panel = menuPanel(pose, n)
    assert.equal(panel.rows, Math.min(n, XR_MENU.rowsShown))
    for (let k = 0; k < panel.rows; k++) {
      s.show({ menu: menu(rows, k, pose) })
      assert.ok(s.mesh('menu').position.distanceTo(new Vector3(panel.x, panel.y, panel.z)) < 1e-9)
      const ink = s.ink('menu'), label = ink.words.find((d) => d.text === rows[k].label)!
      const bar = ink.drawn.find((d) => d.what === 'fill' && d !== ink.ground && d.w > ink.ground.w * 0.8)!
      assert.ok(label && bar, `row ${k} of ${n} is lit`)
      assert.ok(label.y - 0.75 * label.h > bar.y && label.y + 0.25 * label.h < bar.y + bar.h, 'its words stand on the bar')
      // Rays from the head and from a hand, to the middle of the bar, to its four corners and to the letters.
      for (const [x, y] of [[bar.x + bar.w / 2, bar.y + bar.h / 2], [bar.x + 1, bar.y + 1], [bar.x + bar.w - 1, bar.y + 1], [bar.x + 1, bar.y + bar.h - 1], [bar.x + bar.w - 1, bar.y + bar.h - 1], [label.x, label.y]]) {
        const to = inCity(s, 'menu', x, y)
        for (const from of [s.camera.position, s.camera.localToWorld(new Vector3(0.3, -0.6, -0.2))]) {
          const ray = { ox: from.x, oy: from.y, oz: from.z, dx: to.x - from.x, dy: to.y - from.y, dz: to.z - from.z }
          assert.equal(menuRowAt(ray, panel), k, `row ${k} of ${n} at (${x.toFixed(0)}, ${y.toFixed(0)})`)
        }
      }
      // The title and the band under the last row are no row.
      for (const y of [ink.words[0].y, ink.ground.h - 2]) {
        const to = inCity(s, 'menu', ink.ground.w / 2, y), from = s.camera.position
        assert.equal(menuRowAt({ ox: from.x, oy: from.y, oz: from.z, dx: to.x - from.x, dy: to.y - from.y, dz: to.z - from.z }, panel), null)
      }
    }
  }
  for (const rows of [0, -3, Number.NaN]) assert.equal(menuPanel({ x: 0, y: 0, z: 0, yaw: 0 }, rows).rows, 0)
})

test('the highlighted row is told by more than its colour, values stand at the right, and marks say when there is more', () => {
  const s = stage(), pose = menuFor(s.head(0, 1.6, 0)), rows = items(6)
  s.view.begin()
  s.show({ menu: menu(rows, 3, pose) })
  const ink = s.ink('menu')
  const of = (text: string): Drawn => ink.words.find((d) => d.text === text)!
  assert.match(of('Row number 3').font, new RegExp(`^${XR_TYPE.strong} `), 'bold')
  assert.match(of('Row number 2').font, new RegExp(`^${XR_TYPE.weight} `))
  assert.notEqual(of('Row number 3').colour, of('Row number 2').colour)
  const marks = (): Drawn[] => ink.drawn.filter((d) => d.what === 'fill' && d.w < 60)
  assert.equal(marks().length, 1, 'one small mark')
  assert.ok(marks()[0].x + marks()[0].w < of('Row number 3').x && Math.abs(marks()[0].y + marks()[0].h / 2 - of('Row number 3').y) < 40, 'to the left of its words')
  const ends = ink.words.filter((d) => d.text.startsWith('Value')).map((d) => d.x + d.w)
  assert.equal(ends.length, 3)
  for (const end of ends) assert.ok(near(end, ends[0], 1e-6))
  // No highlight, no bar; more rows out of sight, a triangle on that side of the list.
  s.show({ menu: menu(rows, -1, pose, { above: true, below: true }) })
  assert.equal(ink.words.filter((d) => d.colour !== ink.words[0].colour).length, 0)
  const [up, down] = marks()
  assert.equal(marks().length, 2)
  assert.ok(up.y + up.h < of('Row number 0').y - of('Row number 0').h * 0.75 && up.y > ink.words[0].y, 'between the title and the first row')
  assert.ok(down.y > of('Row number 5').y && down.y + down.h < ink.ground.h, 'under the last')
  // Long words shrink, then break, and stay on the panel and in their row.
  const wordy: XrMenuItem[] = [{ id: 'a', label: 'A label that goes on and on until the row is full', value: 'and a value just as long as that' }, { id: 'b', label: 'Short', value: 'On' }]
  for (const size of SIZES) {
    s.show({ plate: plate(says({}), pose, size), menu: menu(wordy, 0, pose, { title: 'A question whose name alone is longer than one line of the panel' }) })
    for (const d of ink.words) {
      const left = d.align === 'right' ? d.x - d.w : d.x
      assert.ok(left >= 0 && left + d.w <= ink.ground.w, d.text)
      assert.ok(d.h >= XR_TYPE.menuRowLeast * XR_PX_PER_DMM, `${d.text} is not too small to read`)
    }
    const bar = ink.drawn.find((d) => d.what === 'fill' && d !== ink.ground && d.w > ink.ground.w * 0.8)!
    const lit = ink.words.filter((d) => d.font.startsWith(String(XR_TYPE.strong)) && d.y > bar.y)
    assert.ok(lit.length >= 3 && lit.every((d) => d.y - 0.75 * d.h > bar.y && d.y + 0.25 * d.h < bar.y + bar.h), 'two lines still stand on one bar')
  }
})

test('the quad shows the used part of its canvas and no more, clear edge and all', () => {
  /** What a small graph of three's nodes comes to at a point of the quad: only what the window is made of. */
  const at = (n: AnyNode | undefined, uv: { x: number; y: number }): unknown => {
    assert.ok(n)
    switch (n.type) {
      case 'VarNode': return at(n.node, uv)
      case 'ConstNode': case 'UniformNode': return n.value
      case 'AttributeNode': return uv
      case 'SplitNode': return (at(n.node, uv) as Record<string, number>)[n.components!]
      case 'JoinNode': { const [x, y] = n.nodes!.map((c) => at(c, uv) as number); return new Vector2(x, y) }
      case 'OperatorNode': { const a = at(n.aNode, uv) as number, b = at(n.bNode, uv) as number; return n.op === '*' ? a * b : n.op === '-' ? a - b : assert.fail(n.op) }
      default: return assert.fail(`a node this does not know: ${n.type}`)
    }
  }
  const s = stage(), eye = s.head(0, 1.6, 0)
  s.view.begin()
  for (const rows of [says({}), says({ captions: CUES })]) for (const n of [2, 8]) {
    s.show({ plate: plate(rows, new PlateFollow().snap(eye)), dash: { text: 'D', pose: dashFor(eye) }, menu: menu(items(n), 0, menuFor(eye)) })
    for (const name of PANELS) {
      const mesh = s.mesh(name), { corner, ground } = s.ink(name), { width, height } = textureOf(mesh).image
      const window = (mesh.material.opacityNode as unknown as { node: AnyNode }).node.uvNode
      const [first, last] = [{ x: 0, y: 1 }, { x: 1, y: 0 }].map((uv) => at(window, uv) as Vector2)
      // v runs up from the canvas's foot, since three turns a canvas over as it is sent.
      assert.ok(near(first.x, 0) && near(first.y, 1), name)
      assert.ok(near(last.x * width, ground.w + 2 * corner, 0.01) && near((1 - last.y) * height, ground.h + 2 * corner, 0.01), name)
      assert.ok(corner >= 2 && ground.x === 0 && ground.y === 0)
    }
  }
})

// ---------------------------------------------------------------------------------------------------------------------
// The colours

const read = (rel: string): string => readFileSync(new URL(rel, import.meta.url), 'utf8')
const TOKENS = read('../brand/tokens.css')
type Rgb = [number, number, number]
const linear = (v: number): number => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
const encoded = (v: number): number => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)
/** A colour of the canvas: linear, with its opacity as eight bits hold it. */
function parsed(style: string): { rgb: Rgb; alpha: number } {
  const hex = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/.exec(style)
  if (hex) return { rgb: hex.slice(1).map((h) => linear(parseInt(h, 16) / 255)) as Rgb, alpha: 1 }
  const n = /^rgba\(([\d.]+), ([\d.]+), ([\d.]+), ([\d.]+)\)$/.exec(style)!.slice(1).map(Number)
  return { rgb: n.slice(0, 3).map((v) => linear(v / 255)) as Rgb, alpha: Math.round(n[3] * 255) / 255 }
}
const brightness = (c: Rgb): number => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
const contrast = (a: Rgb, b: Rgb): number => (Math.max(brightness(a), brightness(b)) + 0.05) / (Math.min(brightness(a), brightness(b)) + 0.05)

/** three's tone curve with the numbers of the three that is installed. */
const shownBy = (() => {
  const src = read('../../node_modules/three/src/nodes/display/ToneMappingFunctions.js')
  const numbers = (text: string): number[] => (text.match(/-?\s*\d+\.\d+/g) ?? []).map((n) => Number(n.replace(/\s/g, '')))
  const part = (from: string, to: string): number[] => { const a = src.indexOf(from); assert.ok(a >= 0, from); return numbers(src.slice(a, src.indexOf(to, a))) }
  const into = part('const ACESInputMat = mat3(', ');'), out = part('const ACESOutputMat = mat3(', ');')
  const [a, b, c, d, e] = part('const RRTAndODTFit', 'return')
  assert.deepEqual([into.length, out.length, part('const RRTAndODTFit', 'return').length], [9, 9, 5], 'three has another curve now')
  assert.match(src.slice(src.indexOf('export const acesFilmicToneMapping')), /^[^;]*?ACESInputMat[^]*?color = color\.mul\( exposure \)\.div\( 0\.6 \);/)
  const times = (m: number[], v: Rgb): Rgb => [0, 3, 6].map((i) => m[i] * v[0] + m[i + 1] * v[1] + m[i + 2] * v[2]) as Rgb
  return (scene: Rgb, exposure: number): Rgb => {
    const fit = times(into, scene.map((v) => (v * exposure) / 0.6) as Rgb).map((v) => (v * (v + a) - b) / (v * ((v + c) * d) + e)) as Rgb
    return times(out, fit).map((v) => Math.max(0, Math.min(1, v))) as Rgb
  }
})()
const wgsl = compileWgsl(XR_TONE)
const sceneOf = (shown: Rgb, exposure: number): Rgb => Array.from(wgsl.call('xrScene', shown, exposure) as ArrayLike<number>).slice(0, 3) as Rgb

/** From night to noon, the frame before the city's first light, and the ends of the operator's own dial (world.ts). */
const EXPOSURES = [1, 0.8, 0.56, 0.14, 3]

test('a colour on the canvas is the colour in the picture, at every exposure the city has', () => {
  for (const exposure of EXPOSURES) {
    for (const style of ['#ffffff', '#e7e9ec', '#c8c8cc', '#e8203a', '#2c2e36', '#050507', '#000000', '#808080', '#80c080', '#ffd0d6']) {
      const { rgb } = parsed(style), out = shownBy(sceneOf(rgb, exposure), exposure)
      // Far closer than the eight bits of the picture: a number of the curve that slips shows here first.
      out.forEach((v, i) => assert.ok(Math.abs(encoded(v) - encoded(rgb[i])) * 255 < 0.005, `${style} at ${exposure} comes out as ${out.map((c) => encoded(c) * 255)}`))
    }
    // The curve has no pure bright green, blue or yellow: an emoji's come out paler, about as bright, and never broken.
    for (const style of ['#00ff00', '#0000ff', '#ffff00', '#00ffff', '#3fcf8e']) {
      const { rgb } = parsed(style), scene = sceneOf(rgb, exposure), out = shownBy(scene, exposure)
      assert.ok(scene.every((v) => v >= 0 && v < 200) && contrast(out, rgb) < 1.6, `${style} at ${exposure} comes out as ${out.map((c) => Math.round(encoded(c) * 255))}`)
    }
  }
  const s = stage(), eye = s.head(0, 1.6, 0)
  s.view.begin()
  // The exposure reaches the shader, and one that is no exposure does not. The engine may move the sun after update():
  // what counts then is the renderer's own as the panel is drawn.
  for (const name of ['plate', 'dash', 'menu'] as const) {
    const mesh = s.mesh(name), inputs = (mesh.material.colorNode as unknown as { parameters: AnyNode[] | Record<string, AnyNode> }).parameters
    const exposure = Object.values(inputs).find((n) => n.type === 'UniformNode')!
    for (const [given, used] of [[0.56, 0.56], [1, 1], [0, 1], [-2, 1], [Number.NaN, 1], [Infinity, 1]]) {
      s.show({ exposure: given, plate: plate(says({}), menuFor(eye)) })
      assert.equal(exposure.value, used)
      s.show({ exposure: 0.8, plate: plate(says({}), menuFor(eye)) })
      mesh.onBeforeRender({ toneMappingExposure: given } as never, s.scene, s.camera, mesh.geometry, mesh.material, null as never)
      assert.equal(exposure.value, used, `the ${name} is drawn in the light as it is then`)
    }
  }
})

test('words are read at 7 to 1 or better in both looks, in front of every light the city hangs up', () => {
  // The brightest things that can stand behind the plate, as scene light: the lamp heads and signal lenses of world.ts,
  // the headlamps and brake lights of fleetView.ts, and by day the sky at the horizon as the sky mesh was measured.
  const night: Record<string, Rgb> = { lamp: [6, 4.92, 3.3], headlamp: [6, 5.7, 5.1], red: [9, 0.72, 0.36], amber: [9, 4.95, 0.45], green: [0.9, 9, 4.05], brake: [9, 0.45, 0.27], dark: [0, 0, 0] }
  const day: Record<string, Rgb> = { sky: [8.4, 12.4, 12.5], wall: [1.7, 1.7, 1.7] }
  const s = stage(), eye = s.head(0, 1.6, 0)
  s.view.begin()
  for (const high of [false, true]) {
    s.show({ contrast: high, plate: plate(says({ captions: CUES }), new PlateFollow().snap(eye)), dash: { text: '48 km/h', pose: dashFor(eye) }, menu: menu(items(4), 1, menuFor(eye)) })
    const over = (style: string, behind: Rgb, exposure: number): Rgb => {
      const { rgb, alpha } = parsed(style)
      return shownBy(sceneOf(rgb, exposure).map((v, i) => v * alpha + behind[i] * (1 - alpha)) as Rgb, exposure)
    }
    const lowest = { plate: Infinity, dash: Infinity, menu: Infinity }
    for (const name of PANELS) {
      const { words, ground } = s.ink(name)
      for (const [exposure, lights] of [[1, night], [0.56, day]] as const) for (const [what, light] of Object.entries(lights)) {
        const under = over(ground.colour, light, exposure)
        for (const d of words.filter((w) => w.colour === words[0].colour)) {
          const got = contrast(over(d.colour, light, exposure), under)
          lowest[name] = Math.min(lowest[name], got)
          assert.ok(got >= 7, `${high ? 'high contrast' : 'normal'} ${name} in front of ${what}: ${got.toFixed(1)}`)
        }
      }
    }
    // The highlighted row, on its own bar; the menu may have the sun itself behind it, so nothing shows through it.
    const { drawn, words, ground } = s.ink('menu')
    const bar = drawn.find((d) => d.what === 'fill' && d !== ground && d.w > ground.w * 0.8)!, lit = words.find((d) => d.text === 'Row number 1')!
    assert.ok(contrast(parsed(bar.colour).rgb, parsed(lit.colour).rgb) >= 7)
    assert.equal(parsed(ground.colour).alpha, 1)
    if (high) {
      for (const name of PANELS) assert.ok(lowest[name] > 20.9 && s.ink(name).ground.colour === '#000000' && s.ink(name).words[0].colour === '#ffffff', name)
    } else {
      // The numbers the comment in xrView.ts gives.
      assert.ok(near(lowest.plate, 12.7, 0.05) && near(lowest.menu, 16.7, 0.05), `${lowest.plate} ${lowest.menu}`)
      assert.ok(parsed(s.ink('plate').ground.colour).alpha < 1, 'the street still glimmers behind the words')
    }
  }
})

test('the letters and the colours are the page\'s own', () => {
  assert.ok(TOKENS.includes(`--noir-font-text: ${XR_FONT};`))
  const s = stage(), eye = s.head(0, 1.6, 0)
  s.view.begin()
  s.show({ plate: plate(says({ captions: CUES }), new PlateFollow().snap(eye)), dash: { text: '48 km/h', pose: dashFor(eye) }, menu: menu(items(4), 1, menuFor(eye), { above: true }) })
  const used = new Set(PANELS.flatMap((n) => s.ink(n).drawn.map((d) => d.colour)))
  for (const colour of used) {
    const { rgb } = parsed(colour), hex = `#${rgb.map((v) => Math.round(encoded(v) * 255).toString(16).padStart(2, '0')).join('')}`
    assert.ok(TOKENS.includes(`: ${hex};`), `${colour} is in brand/tokens.css`)
  }
  for (const n of PANELS) for (const d of s.ink(n).words) assert.ok(d.font.endsWith(`px ${XR_FONT}`), d.font)
  // Crimson is one still line at the plate's edge, and no word is written in it.
  const crimson = PANELS.flatMap((n) => s.ink(n).drawn.filter((d) => d.colour === '#e8203a').map((d) => [n, d.what, d.w / XR_PX_PER_DMM]))
  assert.deepEqual(crimson, [['plate', 'fill', 2]])
})

// ---------------------------------------------------------------------------------------------------------------------
// The end

test('disposed of, it takes every mesh out of the city and gives back every texture, material and shape, once', () => {
  const s = stage(), eye = s.head(0, 1.6, 0)
  s.view.dispose()
  s.view.begin()
  s.show({ fade: 0.5, plate: plate(says({}), menuFor(eye)), menu: menu(askMenu(), 0, menuFor(eye)) })
  const freed = new Map<string, number>()
  const watch = (name: string, thing: { addEventListener(type: 'dispose', f: () => void): void }): void => {
    freed.set(name, 0)
    thing.addEventListener('dispose', () => { freed.set(name, freed.get(name)! + 1) })
  }
  for (const name of PANELS) { watch(`${name} texture`, textureOf(s.mesh(name))); watch(`${name} material`, s.mesh(name).material) }
  watch('fade material', s.mesh('fade').material)
  watch('fade shape', s.mesh('fade').geometry)
  watch('quad', s.mesh('plate').geometry)
  for (const name of PANELS) assert.equal(s.mesh(name).geometry, s.mesh('plate').geometry, 'one quad for the three')
  s.view.dispose()
  assert.equal(s.scene.children.length, 0)
  assert.deepEqual([...freed].filter(([, n]) => n !== 1), [])
  s.view.dispose()
  s.view.end()
  s.show({ fade: 1 })
  assert.equal(s.scene.children.length, 0)
  assert.ok([...freed.values()].every((n) => n === 1))
})
