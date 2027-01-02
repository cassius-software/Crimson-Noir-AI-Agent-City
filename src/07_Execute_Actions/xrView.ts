// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the only thing that draws for a wearer in the experimental headset mode: the page's
 * cards, panels and captions are never seen in there, so their words are put into the city itself. Four meshes at most,
 * all in the city's scene and none under the camera: the plate of words (xrPlate.ts says which), the speed at the
 * wheel, the wearer's menu (xrMenu.ts), and the black that hides a jump of the view (xrComfort.ts XrFade). They are
 * made when the first session starts, so a boot neither compiles nor draws them, and hidden whenever there is nothing
 * to show. xrWearer.ts decides what is said and where it stands; this file decides how it looks and nothing else.
 *
 * Words are drawn on a 2D canvas with the system's own font and sent to the GPU only when they change (a key, a size,
 * the contrast setting), never per frame. Their sizes are angles (xrPlate.ts PLATE_DMM), their colours come out of the
 * renderer as they were put on the canvas whatever the time of day (XR_TONE), and nothing here moves by itself, blinks
 * or pulses: this file has no clock.
 *
 * Nothing here has been seen in a physical headset: sizes and contrasts were read off pictures of a software renderer
 * at a headset's rough pixel density, and every distance is a proposal.
 * What breaks if it is removed? A wearer sees no prompt, caption, notice, question or menu, cannot find the way out,
 * and sees the view jump at every seat change and recentre.
 */
import {
  BackSide, CanvasTexture, FrontSide, Mesh, MeshBasicNodeMaterial, PlaneGeometry, SRGBColorSpace, SphereGeometry, Vector2, Vector3,
  type Node, type Object3D, type Scene, type UniformNode,
} from 'three/webgpu'
import { float, texture, uniform, uv, vec2, vec3, wgslFn } from 'three/tsl'
import { XR_MENU, type XrMenuItem } from './xrMenu.ts'
import { PLATE, PLATE_DMM, dmmToMetres, plateLines, type PlatePose, type PlateRow, type PlateSize } from './xrPlate.ts'

// ---------------------------------------------------------------------------------------------------------------------
// What is shown

/** One headset frame, as the wearer is to see it. */
export interface XrViewFrame {
  /** The camera after the head rig has run: its world pose is the wearer's head. */
  camera: Object3D
  /** renderer.toneMappingExposure. Colours are divided by it so that the panels stay as bright all through the day. */
  exposure: number
  /** The page's high-contrast setting: an opaque black ground and pure white words. */
  contrast: boolean
  /** 0 clear, 1 black (XrFade.level). */
  fade: number
  plate: { key: string; rows: readonly PlateRow[]; size: PlateSize; pose: PlatePose } | null
  dash: { text: string; pose: PlatePose } | null
  /** `highlight`: an index into `rows`, -1 for none. `above`, `below`: there are more rows out of sight that way. */
  menu: { key: string; title: string; rows: readonly XrMenuItem[]; highlight: number; above: boolean; below: boolean; pose: PlatePose } | null
}

type Canvas = HTMLCanvasElement | OffscreenCanvas
type Ink = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D
type V3 = Node<'vec3'>

// ---------------------------------------------------------------------------------------------------------------------
// Sizes

/** The page's own text face (brand/tokens.css --noir-font-text): the system's, so there is no font to fetch. */
export const XR_FONT = "system-ui, -apple-system, 'SF Pro Text', 'Segoe UI Variable Text', 'Segoe UI', Roboto, sans-serif"

/**
 * Canvas pixels for one dmm (1 mm seen from 1 m, 0.057 degrees). A headset shows roughly 20 to 35 pixels a degree, which
 * is 1.1 to 2 a dmm: at 2 a letter is never stretched where its panel is meant to stand, and the mip levels take it down
 * from there. More would only cost memory and a longer upload each time the words change.
 */
export const XR_PX_PER_DMM = 2

/** One number for each of the wearer's caption sizes. */
type BySize = Readonly<Record<PlateSize, number>>

/** How words are set. Lengths in dmm unless said. */
export const XR_TYPE = Object.freeze({
  /** One line's pitch, in letter sizes. */
  leading: 1.25,
  /** The space between two rows of one kind, and between two kinds, in sizes of plain text. */
  rowGap: 0.25,
  kindGap: 0.7,
  /** From a panel's edge to its words, at the sides and at the head and foot. */
  side: 26,
  pad: 20,
  corner: 12,
  /** The plate's width. Larger words get a wider one, still inside what the head may turn before the plate follows. */
  width: Object.freeze({ normal: PLATE.widthDmm, large: PLATE.widthDmm * 1.25, huge: PLATE.widthDmm * 1.5 }) as BySize,
  /** The plate's most height: it hangs by its middle 17 degrees under the eye, so on foot it never reaches eye level. */
  height: 580,
  /**
   * The same beside another panel. At the wheel the speed stands below it and the road shows above it: from the one to
   * the foot of the windscreen's opening (7 degrees under the horizon, xrPlate.ts PLATE_PLACE) are some 16 degrees.
   */
  heightBeside: 290,
  /** Between two panels, one over the other. */
  apart: 12,
  /** The menu's rows and its title, as large as these where they fit on one line and never smaller than the second. */
  menuRow: Object.freeze({ normal: 30, large: 36, huge: 40 }) as BySize,
  menuRowLeast: 24,
  menuTitle: Object.freeze({ normal: 34, large: 38, huge: 42 }) as BySize,
  menuTitleLeast: 26,
  /** Font weights: a row, and a row to read first. */
  weight: 500,
  strong: 700,
})

/** The menu panel, m. */
export const XR_PANEL = Object.freeze({
  /** How far from the eye the panel is meant to stand (xrWearer.ts places it): its letters are sized for there. */
  menuDistance: 1.3,
  menuWidth: 0.86,
  /** One row's pitch: 62 dmm, 3.5 degrees. */
  menuRow: 0.08,
  /** The band the title stands in, and the bands over the first row and under the last that hold the "more" marks. */
  menuTitle: 0.085,
  menuMore: 0.036,
})

/** The panel's height for a number of rows, m. */
const menuHeight = (rows: number): number => XR_PANEL.menuTitle + 2 * XR_PANEL.menuMore + rows * XR_PANEL.menuRow

/** Rows a panel can hold: as many as the menu ever shows at once. */
const onPanel = (rows: number): number => (rows > 0 ? Math.min(Math.floor(rows), XR_MENU.rowsShown) : 0)

/**
 * The menu panel as menuRowAt (xrMenu.ts) wants it, for a pose and a number of rows shown: `top` is how far above the
 * panel's middle the first row begins. The drawing uses these same numbers, so a ray meets the row it is seen to meet.
 */
export function menuPanel(pose: PlatePose, rows: number): { x: number; y: number; z: number; yaw: number; width: number; rowHeight: number; rows: number; top: number } {
  const n = onPanel(rows)
  return {
    x: pose.x, y: pose.y, z: pose.z, yaw: pose.yaw,
    width: XR_PANEL.menuWidth, rowHeight: XR_PANEL.menuRow, rows: n,
    top: menuHeight(n) / 2 - XR_PANEL.menuTitle - XR_PANEL.menuMore,
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Colours

/** `ground` is under the plate's words and the speed, `list` under the menu's; `edgeWidth` in dmm. */
interface Look { ground: string; list: string; words: string; bar: string; barWords: string; edge: string; edgeWidth: number; mark: string }
/**
 * The city's own colours (brand/tokens.css: ink, titanium, one crimson hairline). Contrast, read off pictures of the
 * software renderer at the exposures the city has from night (1) to noon (0.56): 16.7 to 1 for words on their ground at
 * both, 12.2 for the highlighted row. The plate's ground lets one part in 255 through, the least a canvas can hold, so
 * a light of the street still glimmers behind it as through smoked glass: 14.4 to 1 in front of a lit lamp (6 times
 * white), 12.7 in front of a green signal (9 times), the brightest light the city hangs up. That one alone comes under
 * 7 (6.6), and only with the operator's exposure dial at its very end, 3 times. The menu's ground lets nothing through:
 * it stands across the horizon, where the sun can be behind it.
 */
const NOIR: Readonly<Look> = Object.freeze({
  ground: 'rgba(5, 5, 7, 0.996)', list: '#050507', words: '#e7e9ec', bar: '#c8c8cc', barWords: '#050507', edge: '#2c2e36', edgeWidth: 1, mark: '#e8203a',
})
/** The page's high-contrast setting: 21 to 1 everywhere, whatever stands behind. */
const HIGH: Readonly<Look> = Object.freeze({
  ground: '#000000', list: '#000000', words: '#ffffff', bar: '#ffffff', barWords: '#000000', edge: '#ffffff', edgeWidth: 2, mark: '#ffffff',
})

/**
 * The renderer's tone curve run backwards, in WGSL: the scene light that comes out of the renderer as `shown` (both
 * linear). three puts every pixel through its ACES fit at an exposure that follows the sun, and `toneMapped = false` is
 * ignored by its WebGPU renderer, so a white laid down as plain white comes out as a grey, a different one at noon and
 * at night. With this a colour on the canvas is the colour in the picture at any exposure, but for the strongest greens,
 * blues and yellows (an emoji's), which the curve only has paler. The numbers are three's own (ToneMappingFunctions.js),
 * its two matrices inverted; the test reads them from the three that is installed.
 */
export const XR_TONE = `
fn xrScene(shown: vec3<f32>, exposure: f32) -> vec3<f32> {
  let y = vec3<f32>(
    dot(shown, vec3<f32>(0.64303825, 0.31118675, 0.04577546)),
    dot(shown, vec3<f32>(0.05926869, 0.93143649, 0.00929492)),
    dot(shown, vec3<f32>(0.00596190, 0.06392902, 0.93011838)));
  let p = y * 0.42590645 - 0.0245786;
  let q = 1.0 - y * 0.983729;
  let v = (p + sqrt(p * p + q * (y * 0.952324 + 0.000362148))) / (q * 2.0);
  let scene = vec3<f32>(
    dot(v, vec3<f32>(1.76474097, -0.67577768, -0.08896329)),
    dot(v, vec3<f32>(-0.14702785, 1.16025151, -0.01322366)),
    dot(v, vec3<f32>(-0.03633683, -0.16243644, 1.19877327)));
  return max(scene, vec3<f32>(0.0)) * 0.6 / exposure;
}`
const sceneFor = wgslFn(XR_TONE)

// ---------------------------------------------------------------------------------------------------------------------
// Words

const PX = XR_PX_PER_DMM
/** Clear pixels round every panel, so that its edges are smoothed by the texture filter: nothing else does it here. */
const MARGIN = 4
/** Letters stand on a line this far under the middle of their row, in letter sizes: half a capital's height. */
const DROP = 0.36

const fontOf = (dmm: number, strong: boolean): string => `${strong ? XR_TYPE.strong : XR_TYPE.weight} ${dmm * PX}px ${XR_FONT}`
const widthOf = (ink: Ink, text: string): number => ink.measureText(text).width
const widest = (ink: Ink, lines: readonly string[]): number => lines.reduce((w, l) => Math.max(w, widthOf(ink, l)), 0)

/** The text's first letter is of a script written from right to left, which is how a page's dir="auto" decides. */
const RIGHT_TO_LEFT = /^\P{L}*(?=\p{L})[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff\u{10800}-\u{10fff}\u{1e800}-\u{1efff}]/u

/** One line of words, starting at `left` or, for a script that runs the other way, starting at `right`. */
function write(ink: Ink, text: string, left: number, right: number, base: number): void {
  const back = RIGHT_TO_LEFT.test(text)
  ink.direction = back ? 'rtl' : 'ltr'
  ink.textAlign = back ? 'right' : 'left'
  ink.fillText(text, back ? right : left, base)
}

/**
 * A caption in at most `most` lines. The place the sound came from, which xrPlate.ts captionText writes after a middle
 * dot at its end, is kept in one piece (no-break spaces) and its words are cut before it: a wearer who cannot hear the
 * sound has nothing else to turn to. On a single line it would leave no room for a word: there the arrow has to do.
 */
function captionLines(text: string, fits: (line: string) => boolean, most: number): string[] {
  const at = text.lastIndexOf(' \u00b7 '), place = text.slice(at + 1).replaceAll(' ', '\u00a0')
  if (most < 2 || at < 1 || !fits(place)) return plateLines(text, fits, most)
  const words = text.slice(0, at), whole = plateLines(`${words} ${place}`, fits, most + 1)
  if (whole.length <= most) return whole
  const head = plateLines(words, fits, most + 1).slice(0, most - 1)
  let rest = words
  for (const line of head) rest = rest.slice(line.length).trimStart()
  const [last = ''] = plateLines(rest, (line) => fits(`${line} ${place}`), 1)
  return [...head, `${last} ${place}`]
}

/** The words of a warning or a question are never cut to fit (xrPlate.ts PLATE.wholeChars): they must be read whole. */
const isWhole = (row: PlateRow): boolean => row.kind === 'safety' || row.kind === 'ask'

/** A solid triangle of half-width `r` round (x, y), pointing up, down or right: drawn, since a glyph may be missing. */
function triangle(ink: Ink, x: number, y: number, r: number, way: 'up' | 'down' | 'right'): void {
  const h = r * 0.6
  ink.beginPath()
  if (way === 'right') { ink.moveTo(x - h, y - r); ink.lineTo(x + h, y); ink.lineTo(x - h, y + r) }
  else { const s = way === 'up' ? 1 : -1; ink.moveTo(x - r, y + h * s); ink.lineTo(x, y - h * s); ink.lineTo(x + r, y + h * s) }
  ink.closePath()
  ink.fill()
}

function rounded(ink: Ink, x: number, y: number, w: number, h: number, r: number): void {
  ink.beginPath()
  if (typeof ink.roundRect === 'function') ink.roundRect(x, y, w, h, r)
  else ink.rect(x, y, w, h)
}

// ---------------------------------------------------------------------------------------------------------------------
// Panels

/** The length of (a, b). Math.sqrt, since Math.hypot allocates in some engines and this is asked in every frame. */
const reach = (a: number, b: number): number => Math.sqrt(a * a + b * b)

/** The exposure that colours are divided by. Written only when it differs: each write of a fraction leaves garbage. */
function expose(to: UniformNode<'float', number>, exposure: number): void {
  const e = exposure > 0 && exposure < Infinity ? exposure : 1
  if (to.value !== e) to.value = e
}

/** One panel: a canvas, its texture, and a quad that shows the part of the canvas in use. */
class Sheet {
  readonly mesh: Mesh<PlaneGeometry, MeshBasicNodeMaterial>
  readonly map: CanvasTexture<Canvas>
  /** Null where the browser gives no 2D context: the panel then never shows. */
  private readonly ink: Ink | null
  /** It stands upright, its letters sized for XR_PANEL.menuDistance; if not, it faces the eye and is sized for that. */
  private readonly upright: boolean
  /** The share of the canvas in use, from its upper left corner. */
  private readonly part: UniformNode<'vec2', Vector2> = uniform(new Vector2(1, 1))

  /** What is on the canvas. */
  private key: string | null = null
  private size: PlateSize = 'normal'
  private contrast = false
  /** The panel drawn, px, without its margin; the height it was given, and the height all its words would have taken. */
  wide = 0
  tall = 0
  private room = 0
  need = 0

  /** Where the eye was when the panel was put where it stands: how far off on the level and how far above it, m. */
  private level = 0
  private over = 0
  /** The eye's distance last frame, m. */
  private away = 0
  /** How far the panel stands above its pose, to be clear of another one, m. */
  private lift = 0

  constructor(name: string, order: number, upright: boolean, quad: PlaneGeometry, exposure: UniformNode<'float', number>, canvas: Canvas) {
    this.upright = upright
    this.ink = (canvas as HTMLCanvasElement).getContext('2d')
    this.map = new CanvasTexture<Canvas>(canvas)
    this.map.colorSpace = SRGBColorSpace
    this.map.anisotropy = 4
    const at = uv()
    // Only the part in use is shown, so an almost empty plate covers almost nothing: the quad and its window on the
    // canvas shrink together. (A full quad with a clear rest would cost its whole area in both eyes, every frame.)
    const texel = texture(this.map, vec2(at.x.mul(this.part.x), float(1).sub(float(1).sub(at.y).mul(this.part.y))))
    const material = new MeshBasicNodeMaterial()
    material.colorNode = sceneFor(texel.rgb, exposure) as unknown as V3
    material.opacityNode = texel.a
    // Light of its own: no lamp, no haze. Words must never be buried in a wall, so nothing is tested against the depth
    // of the scene. The price is a conflict: over something that stands nearer than the panel the words are drawn on
    // top of it and yet look farther away, which the eyes cannot settle. The panels stand close to keep that rare.
    material.lights = false
    material.fog = false
    material.transparent = true
    material.depthWrite = false
    material.depthTest = false
    material.side = FrontSide
    const mesh = new Mesh(quad, material)
    mesh.name = name
    mesh.renderOrder = order
    mesh.visible = false
    // Asked again as the panel is drawn: the engine may move the sun between update() and the draw, and an hour's step
    // of the clock would else show the row just picked brighter or darker for one frame.
    mesh.onBeforeRender = (renderer) => { expose(exposure, renderer.toneMappingExposure) }
    this.mesh = mesh
  }

  /**
   * Something differs from what is on the canvas; from now on this is what is on it. Another height to fit in (`room`,
   * px) counts only where words were cut for the one, or would be for the other.
   */
  stale(key: string, size: PlateSize, contrast: boolean, room = 0): boolean {
    if (key === this.key && size === this.size && contrast === this.contrast && (room === this.room || this.need <= Math.min(room, this.room))) return false
    this.key = key
    this.size = size
    this.contrast = contrast
    this.room = room
    return true
  }

  /** A clean canvas with the origin at the panel's own corner, or null where there is nothing to draw on. */
  open(): Ink | null {
    const ink = this.ink
    if (!ink) return null
    const { width, height } = this.map.image as Canvas
    ink.setTransform(1, 0, 0, 1, 0, 0)
    ink.clearRect(0, 0, width, height)
    ink.setTransform(1, 0, 0, 1, MARGIN, MARGIN)
    ink.textBaseline = 'alphabetic'
    return ink
  }

  /** The panel's ground and edge, `wide` by `tall` px, and the window on it. */
  ground(ink: Ink, wide: number, tall: number, look: Look, under = look.ground): void {
    const { width, height } = this.map.image as Canvas
    this.wide = wide
    this.tall = tall
    this.part.value.set((wide + 2 * MARGIN) / width, (tall + 2 * MARGIN) / height)
    this.map.needsUpdate = true
    ink.fillStyle = under
    rounded(ink, 0, 0, wide, tall, XR_TYPE.corner * PX)
    ink.fill()
    const line = look.edgeWidth * PX
    ink.strokeStyle = look.edge
    ink.lineWidth = line
    rounded(ink, line / 2, line / 2, wide - line, tall - line, XR_TYPE.corner * PX - line / 2)
    ink.stroke()
  }

  hide(): boolean {
    this.mesh.visible = false
    return false
  }

  /**
   * Whether the panel shows at `pose` this frame. What is told from the eye (how large the words are, what is clear of
   * what) is told from where the eye was when the panel was put there, and holds while the wearer moves about it. So the
   * words grow as a wearer leans in to read them, as a sign's do: sized anew every frame they would shrink away at the
   * same rate. A panel is put somewhere the first time it shows, when its distance jumps by more than a head moves in a
   * frame (a seat taken), and in every frame that is all black (`unseen`: a session's first ones, before the headset has
   * said where the head is); one that is far off its distance all the same is put there again.
   */
  put(pose: PlatePose, eye: Vector3, unseen: boolean): boolean {
    const over = eye.y - pose.y, level = reach(eye.x - pose.x, eye.z - pose.z), away = reach(level, over)
    if (!(this.wide > 0) || !Number.isFinite(away + pose.yaw)) return this.hide()
    const was = reach(this.level, this.over)
    if (unseen || !(was > 0) || Math.abs(away - this.away) > 0.25 || away > was * 1.75 || away * 1.75 < was) { this.level = level; this.over = over }
    this.away = away
    this.lift = 0
    this.mesh.visible = true
    return true
  }

  /** Metres to a canvas pixel. */
  private get scale(): number {
    return dmmToMetres(1 / PX, this.upright ? XR_PANEL.menuDistance : reach(this.level, this.over))
  }

  /** How high the panel's head (1) or foot (-1) stands as seen from the eye: an angle from the level, rad. */
  private edge(way: 1 | -1): number {
    const half = (way * this.tall * this.scale) / 2, up = this.lift - this.over
    return this.upright ? Math.atan2(up + half, this.level) : Math.atan2(up, this.level) + Math.atan2(half, reach(up, this.level))
  }

  /** Moves the panel, if it must be moved, clear of `other`: up over its head (way 1) or down under its foot (-1). */
  clear(other: Sheet, way: 1 | -1): void {
    // Taken at its nearest, on the eye's own level: a hair more than is needed, and never too little.
    const half = Math.atan2((this.tall * this.scale) / 2, this.level)
    const middle = other.edge(way) + way * (half + XR_TYPE.apart / 1000)
    const lift = this.level * Math.tan(Math.max(-1.2, Math.min(1.2, middle))) + this.over
    if (way * lift > 0) this.lift = lift
  }

  /** Into the scene, once it is known what it must be clear of. */
  stand(pose: PlatePose, eye: Vector3): void {
    const { mesh, scale } = this, y = pose.y + this.lift
    mesh.position.set(pose.x, y, pose.z)
    // A turn about x by a negative angle lifts the front (+z) up, to an eye that looks down on the panel.
    mesh.rotation.set(this.upright ? 0 : -Math.atan2(eye.y - y, reach(eye.x - pose.x, eye.z - pose.z)), pose.yaw, 0, 'YXZ')
    mesh.scale.set((this.wide + 2 * MARGIN) * scale, (this.tall + 2 * MARGIN) * scale, 1)
  }

  dispose(): void {
    this.mesh.removeFromParent()
    this.mesh.material.dispose()
    this.map.dispose()
  }
}

function drawPlate(sheet: Sheet, rows: readonly PlateRow[], size: PlateSize, look: Look, room: number): void {
  const ink = sheet.open()
  if (!ink) return
  const dmm = PLATE_DMM[size], side = XR_TYPE.side * PX, pad = XR_TYPE.pad * PX, inner = XR_TYPE.width[size] * PX - 2 * side
  const fits = (line: string): boolean => widthOf(ink, line) <= inner
  const breaks = (row: PlateRow, most: number): string[] => (row.kind === 'caption' ? captionLines : plateLines)(row.text, fits, most)
  const laid = rows.map((row) => {
    const letter = row.kind === 'caption' ? dmm.caption : dmm.text, font = fontOf(letter, row.strong)
    ink.font = font
    return { row, font, pitch: letter * XR_TYPE.leading * PX, lines: breaks(row, isWhole(row) ? Infinity : 2) }
  })
  const gap = (i: number): number => (i === 0 ? 0 : (laid[i - 1].row.kind === laid[i].row.kind ? XR_TYPE.rowGap : XR_TYPE.kindGap) * dmm.text * PX)
  const tall = (): number => laid.reduce((h, l, i) => h + gap(i) + l.lines.length * l.pitch, 2 * pad)
  sheet.need = tall()
  // Too much to say: the last rows give way first, to one line and then altogether. Never a warning or a question, and
  // never the microphone's row, which is the city's word on whether it listens.
  for (let i = laid.length - 1; i >= 0 && tall() > room; i--) {
    const l = laid[i]
    if (isWhole(l.row) || l.row.kind === 'status') continue
    ink.font = l.font
    l.lines = breaks(l.row, 1)
    if (tall() > room) laid.splice(i, 1)
  }
  // The canvas is the end of it, even for those: far more than the city ever asks, and the cut shows.
  const most = XR_TYPE.height * PX
  for (let i = laid.length - 1; i >= 0; i--) {
    const l = laid[i]
    ink.font = l.font
    while (tall() > most && l.lines.length > 1) l.lines = breaks(l.row, l.lines.length - 1)
  }
  // A plate that is read from line to line keeps its full width, so that the left edge the eye comes back to does not
  // shift with every new caption. Short rows alone (what a press does, the microphone) get a plate as wide as they are.
  let wide = 0
  for (const l of laid) { ink.font = l.font; wide = Math.max(wide, l.row.kind === 'prompt' || l.row.kind === 'status' ? widest(ink, l.lines) : inner) }
  sheet.ground(ink, Math.ceil(Math.min(wide, inner)) + 2 * side, Math.ceil(Math.min(tall(), most)), look)
  // The one touch of the city's crimson: a still hairline at the left edge.
  ink.fillStyle = look.mark
  ink.fillRect(0, XR_TYPE.corner * PX, 2 * PX, sheet.tall - 2 * XR_TYPE.corner * PX)
  ink.fillStyle = look.words
  let y = pad
  laid.forEach((l, i) => {
    y += gap(i)
    ink.font = l.font
    for (const line of l.lines) {
      write(ink, line, side, sheet.wide - side, y + l.pitch * (0.5 + DROP / XR_TYPE.leading))
      y += l.pitch
    }
  })
}

function drawDash(sheet: Sheet, text: string, size: PlateSize, look: Look): void {
  const ink = sheet.open()
  if (!ink) return
  const letter = PLATE_DMM[size].caption, side = XR_TYPE.side * PX, tall = (letter * XR_TYPE.leading + 2 * XR_TYPE.pad) * PX
  ink.font = fontOf(letter, true)
  // Every figure gets the room of the widest, whatever the font does: a changing speed must not push the words about.
  const figure = widest(ink, ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'])
  const parts = (line: string): { s: string; w: number }[] =>
    line.split(/(\d)/).filter((s) => s !== '').map((s) => ({ s, w: /^\d$/.test(s) ? figure : widthOf(ink, s) }))
  const across = (line: string): number => parts(line).reduce((w, p) => w + p.w, 0)
  const [line = ''] = plateLines(text, (l) => across(l) <= XR_TYPE.width.huge * PX - 2 * side, 1)
  sheet.ground(ink, Math.ceil(across(line)) + 2 * side, tall, look)
  ink.fillStyle = look.words
  ink.direction = 'ltr'
  ink.textAlign = 'center'
  let x = side
  for (const { s, w } of parts(line)) { ink.fillText(s, x + w / 2, tall / 2 + letter * PX * DROP); x += w }
}

function drawMenu(sheet: Sheet, menu: NonNullable<XrViewFrame['menu']>, size: PlateSize, look: Look): void {
  const ink = sheet.open()
  if (!ink) return
  const perMetre = (1000 * PX) / XR_PANEL.menuDistance
  const n = onPanel(menu.rows.length), rows = menu.rows.slice(0, n)
  const wide = XR_PANEL.menuWidth * perMetre, row = XR_PANEL.menuRow * perMetre, title = XR_PANEL.menuTitle * perMetre, more = XR_PANEL.menuMore * perMetre
  const side = XR_TYPE.side * PX, left = side + 24 * PX, right = wide - side, gap = 16 * PX, first = title + more
  sheet.ground(ink, wide, menuHeight(n) * perMetre, look, look.list)

  /** The letters for a line that is `need` px wide at `most`: that size, or as much smaller as makes it fit. */
  const letters = (need: number, most: number, least: number): number => (need <= right - left ? most : Math.max(least, Math.floor((most * (right - left)) / need)))
  /** Up to two lines between `from` and `to`, round `middle`. */
  const lay = (lines: readonly string[], letter: number, from: number, to: number, middle: number): void => {
    lines.forEach((line, i) => write(ink, line, from, to, middle + ((i - (lines.length - 1) / 2) * 1.15 + DROP) * letter * PX))
  }

  ink.fillStyle = look.words
  ink.font = fontOf(XR_TYPE.menuTitle[size], true)
  const big = letters(widthOf(ink, menu.title), XR_TYPE.menuTitle[size], XR_TYPE.menuTitleLeast)
  ink.font = fontOf(big, true)
  lay(plateLines(menu.title, (l) => widthOf(ink, l) <= right - left, 2), big, left, right, title / 2 + more / 4)
  if (menu.above) triangle(ink, wide / 2, title + more / 2, 10 * PX, 'up')
  if (menu.below) triangle(ink, wide / 2, first + n * row + more / 2, 10 * PX, 'down')

  // One letter size for all the rows on show, the longest of them deciding; one that is still too long takes two lines.
  // They are measured bold, as the highlighted row is written, so that no letter changes size as the highlight moves.
  ink.font = fontOf(XR_TYPE.menuRow[size], true)
  const need = rows.reduce((w, r) => Math.max(w, widthOf(ink, r.label) + (r.value ? gap + widthOf(ink, r.value) : 0)), 0)
  const letter = letters(need, XR_TYPE.menuRow[size], XR_TYPE.menuRowLeast)
  rows.forEach(({ label, value }, i) => {
    const middle = first + (i + 0.5) * row, lit = i === menu.highlight
    ink.font = fontOf(letter, lit)
    ink.fillStyle = look.words
    if (lit) {
      ink.fillStyle = look.bar
      rounded(ink, side / 2, first + i * row, wide - side, row, 8 * PX)
      ink.fill()
      ink.fillStyle = look.barWords
      triangle(ink, side + 8 * PX, middle, 9 * PX, 'right')
    }
    let end = right
    if (value) {
      const room = Math.max((right - left) / 2, right - left - gap - widthOf(ink, label))
      const lines = plateLines(value, (l) => widthOf(ink, l) <= room, 2), w = widest(ink, lines)
      lay(lines, letter, right - w, right, middle)
      end = right - w - gap
    }
    lay(plateLines(label, (l) => widthOf(ink, l) <= end - left, 2), letter, left, end, middle)
  })
}

// ---------------------------------------------------------------------------------------------------------------------
// The view

/** What a session has, made when the first one begins. */
interface Made { quad: PlaneGeometry; plate: Sheet; dash: Sheet; menu: Sheet; fade: Mesh<SphereGeometry, MeshBasicNodeMaterial> }

const pageCanvas = (w: number, h: number): Canvas => {
  if (typeof document === 'undefined') return new OffscreenCanvas(w, h)
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}

/** The wearer's words, menu and fade in the city's scene. */
export class XrView {
  private readonly scene: Scene
  private readonly canvas: (w: number, h: number) => Canvas
  private made: Made | null = null
  private running = false
  private readonly eye = new Vector3()
  private readonly exposure: UniformNode<'float', number> = uniform(1)
  private readonly black: UniformNode<'float', number> = uniform(0)
  /** The wearer's caption size as the plate last had it: the speed and the menu are set in it too. */
  private size: PlateSize = 'normal'

  /** Makes nothing yet. `canvas` hands out the canvases to draw on (a test hands in its own). */
  constructor(scene: Scene, canvas: (w: number, h: number) => Canvas = pageCanvas) {
    this.scene = scene
    this.canvas = canvas
  }

  /** A session started: the meshes are made (once) and may show. */
  begin(): void {
    this.running = true
    if (this.made) return
    const quad = new PlaneGeometry(1, 1)
    const sheet = (name: string, order: number, upright: boolean, wide: number, tall: number): Sheet =>
      new Sheet(name, order, upright, quad, this.exposure, this.canvas(Math.ceil(wide * PX) + 2 * MARGIN, Math.ceil(tall * PX) + 2 * MARGIN))
    const perMetre = 1000 / XR_PANEL.menuDistance
    const plate = sheet('XR plate', 10, false, XR_TYPE.width.huge, XR_TYPE.height)
    const dash = sheet('XR dash', 10, false, XR_TYPE.width.huge, PLATE_DMM.huge.caption * XR_TYPE.leading + 2 * XR_TYPE.pad)
    const menu = sheet('XR menu', 12, true, XR_PANEL.menuWidth * perMetre, menuHeight(XR_MENU.rowsShown) * perMetre)

    // The black: a ball round the head seen from inside, well past the near plane (0.1 m), so that it covers both eyes'
    // views whatever their shape. Its strength is a uniform, so it is never compiled again.
    const material = new MeshBasicNodeMaterial()
    material.colorNode = vec3(0)
    material.opacityNode = this.black
    material.lights = false
    material.fog = false
    material.transparent = true
    material.depthWrite = false
    material.depthTest = false
    material.side = BackSide
    const fade = new Mesh(new SphereGeometry(0.5, 24, 16), material)
    fade.name = 'XR fade'
    fade.renderOrder = 100
    fade.frustumCulled = false
    fade.visible = false

    this.scene.add(plate.mesh, dash.mesh, menu.mesh, fade)
    this.made = { quad, plate, dash, menu, fade }
  }

  /** Every headset frame, after the head rig and before the render. */
  update(f: XrViewFrame): void {
    const m = this.made
    if (!m || !this.running) return
    const eye = f.camera.getWorldPosition(this.eye), look = f.contrast ? HIGH : NOIR
    expose(this.exposure, f.exposure)
    const p = f.plate !== null && f.plate.rows.length > 0 ? f.plate : null
    const d = f.dash !== null && f.dash.text !== '' ? f.dash : null
    const n = f.menu
    if (p) this.size = p.size

    // Drawn again only when something in the picture differs.
    if (p) {
      const room = (d || n ? XR_TYPE.heightBeside : XR_TYPE.height) * PX
      if (m.plate.stale(p.key, p.size, f.contrast, room)) drawPlate(m.plate, p.rows, p.size, look, room)
    }
    if (d && m.dash.stale(d.text, this.size, f.contrast)) drawDash(m.dash, d.text, this.size, look)
    if (n && m.menu.stale(n.key, this.size, f.contrast)) drawMenu(m.menu, n, this.size, look)

    // None may cover another. A question's words stand over its answers, so that reading them never leads the head
    // across the answers, and the speed under both; with no menu the plate stands over the speed. Each keeps to its own
    // pose wherever that is clear.
    const black = f.fade > 0 ? Math.min(1, f.fade) : 0
    const words = p ? m.plate.put(p.pose, eye, black === 1) : m.plate.hide()
    const speed = d ? m.dash.put(d.pose, eye, black === 1) : m.dash.hide()
    const list = n ? m.menu.put(n.pose, eye, black === 1) : m.menu.hide()
    if (list && words) m.plate.clear(m.menu, 1)
    if (list && speed) m.dash.clear(m.menu, -1)
    if (!list && words && speed) m.plate.clear(m.dash, 1)
    if (p && words) m.plate.stand(p.pose, eye)
    if (d && speed) m.dash.stand(d.pose, eye)
    if (n && list) m.menu.stand(n.pose, eye)

    if (this.black.value !== black) this.black.value = black
    m.fade.visible = black > 0
    if (Number.isFinite(eye.x + eye.y + eye.z)) m.fade.position.copy(eye)
  }

  /** The session ended: everything hidden. */
  end(): void {
    this.running = false
    const m = this.made
    if (!m) return
    m.plate.hide()
    m.dash.hide()
    m.menu.hide()
    m.fade.visible = false
  }

  dispose(): void {
    this.end()
    const m = this.made
    if (!m) return
    this.made = null
    m.plate.dispose()
    m.dash.dispose()
    m.menu.dispose()
    m.fade.removeFromParent()
    m.fade.material.dispose()
    m.fade.geometry.dispose()
    m.quad.dispose()
  }
}
