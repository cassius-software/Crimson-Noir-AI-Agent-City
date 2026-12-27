// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the arithmetic of the card's face picture: what the card (Customizer.tsx) needs to
 * draw a look's eyes, lips, brows, hair colours, marks, makeup and studs on the head's own rings, from the front and in
 * profile. The rings are humanoid.ts's (faceRings), the places, the tints and the hair's patterns are faceMarks.ts's,
 * so the picture is painted where the city paints it and in the same colours; here they are only carried onto the head
 * the sliders have shaped. A mark's rest place is moved as the skull's rings moved, and paint on a feature (the eyes,
 * the nose, a brow, an ear) as that feature's own rings did, so it stays on it at either end of a slider. Paint is laid
 * at its own strength, so what is under it shows through as it does in the city. The hair's second colour is one linear
 * gradient per hair piece: a stripe is an angle round the head, and an angle is a place along the gradient, so nothing is
 * ever clipped. The front pieces widen as they fall, so they are rings of their own over the hair's. bodyOf() puts the same hair on the body's
 * picture, whose rings are the body's own. describeFace() and describeProfile() say the head's two pictures in words, for
 * their text alternatives, with a sentence of their own for what only the street shows.
 *
 * Everything returned is in the picture's own space: the rig's metres with y negated (across, and down), ready to be
 * written into an SVG beside the rings' bands. Pure: no React, no three, no DOM.
 * What breaks if it is removed? The card's pictures show none of the rows it offers for the eyes, the makeup, the marks,
 * the studs and the hair's second colour: a person would have to go out to the street to see what they chose.
 */
import {
  BIRTHMARKS, BIRTHMARK_EDGE, BIRTHMARK_WAVES, BLUSH_PLACES, EYE_PAINT, FACE_FRAME, HIGHLIGHT_PAINT, MOLE_RADIUS, MOLE_SPOTS, SCAR_BROWS, SCAR_HALF_WIDTH,
  SCAR_LINES, SCAR_TAPER, STUDS, birthmarkSwatch, blushCover, blushSwatch, hangAt, linearOf, lipSwatch, lumaOf, mixOf, moleSwatch, restOf, scarSwatch, swatchOf,
  type BirthPatch, type FacePoint,
} from '../03_Spawn_Agents/faceMarks.ts'
import { FACE, FACE_NEUTRAL, HAIRLINE, PIECE, SHAPE_NEUTRAL, SLOT, bodyTubes, faceRings, silhouetteRings, skullFront, type SilhouetteRing } from '../03_Spawn_Agents/humanoid.ts'
import {
  BLUSH_PLACE, DYED_BROW, DYE_FROM, EAR_STUDS, EYE_MAKEUP, FACIAL_HAIR, GREY_HAIR, HAIR_STYLES, HEADPHONES, HEADWEAR, HEARING, HIGHLIGHT, LAYER, LIP_FINISH,
  LIP_FINISH_COVER, LOOK_PALETTE, NOSE_STUD, WARDROBE, bodyShapeOf, earsSeen, faceShapeOf, greyedBy, headwearCovers, highlightSeen, lookOptions, lookSwatch, lookWears, shaderHash, studsSeen,
  type Look, type LookBody, type LookSlot,
} from '../03_Spawn_Agents/look.ts'

// --- What the card is given --------------------------------------------------------------------------------------

/** One side of the head, the person's own. */
export type FaceSide = 'left' | 'right'

/** An ellipse of the picture: its centre, its half-axes and its turn in degrees, as SVG's rotate(turn cx cy) takes it. */
interface Oval { readonly cx: number; readonly cy: number; readonly rx: number; readonly ry: number; readonly turn: number }
/** Colours that change from an oval's centre (0) to its edge (1) and stay as they are past it: what blush makes of the birthmark it lies on. */
export type FaceGlow = Oval & { readonly stops: readonly (readonly [at: number, colour: string])[] }

/**
 * One mark, ready to draw: its colour, its opacity, the row that puts it there, and where it goes among the bands:
 * after every band whose depth is under `order` and before the rest. A soft ellipse has `stops`, a radial gradient of
 * its fill's opacity from its centre (0) to its edge (1); without them it is solid. A path with a `glow` is painted with
 * that in place of its fill.
 */
interface MarkInk { readonly slot: LookSlot; readonly fill: string; readonly opacity: number; readonly order: number }
export type FaceMark = MarkInk & (
  | { readonly kind: 'circle'; readonly cx: number; readonly cy: number; readonly r: number }
  | Oval & { readonly kind: 'ellipse'; readonly stops: readonly (readonly [at: number, opacity: number])[] | null }
  /** A stroke `width` across with round ends, in `fill`. */
  | { readonly kind: 'line'; readonly x1: number; readonly y1: number; readonly x2: number; readonly y2: number; readonly width: number }
  | { readonly kind: 'path'; readonly d: string; readonly glow: FaceGlow | null }
)

/** A linear gradient in user space (gradientUnits="userSpaceOnUse"), its stops in order along it. */
export interface FaceGradient {
  readonly key: string
  readonly x1: number
  readonly y1: number
  readonly x2: number
  readonly y2: number
  readonly stops: readonly { readonly offset: number; readonly colour: string }[]
}

/**
 * One of the head's rings with its paint: `fill` its own colour (null where its slot's paint holds, as before), and
 * `gradient` the key of the view's gradient that paints it instead of the fill (null for a flat one). Its depth is the
 * ring's, corrected where the open face or an ear would be painted over (see dressed()).
 */
export interface FaceRing extends SilhouetteRing { readonly fill: string | null; readonly gradient: string | null }

/** One view of the head: its rings (only the pieces the look wears), the gradients they name, and the marks over them. */
export interface FaceView {
  readonly rings: readonly FaceRing[]
  readonly gradients: readonly FaceGradient[]
  readonly marks: readonly FaceMark[]
  /**
   * Whether the view is to be drawn mirrored (scale(-1 1)). The rings of a profile run from the back of the head on
   * the left to the nose on the right, which is how a head is seen from its own right; seen from its left it faces
   * the other way.
   */
  readonly mirrored: boolean
}

export interface FacePreview { readonly front: FaceView; readonly profile: FaceView; readonly description: string }

// --- The colours ------------------------------------------------------------------------------------------------

const hex6 = (n: number): string => `#${n.toString(16).padStart(6, '0')}`
/** The skin where a look names none (no look does: the fallback the card's silhouette uses). */
const PLAIN_SKIN = 0xd29f79
/** An eye the street colours: the picture's neutral, so the card never claims a colour the street may not show. */
export const STREET_IRIS = '#4a3a2a'

const skinOf = (look: Look): number => lookSwatch(look, 'skin') ?? PLAIN_SKIN

/** The look's own colours on the head, apart from the skin's: each iris, the lips, the brows and beard, the head's hair and its second colour (null with none to see). */
export interface FaceColours {
  readonly irisLeft: string
  readonly irisRight: string
  readonly lips: string
  readonly brows: string
  readonly hair: string
  readonly highlight: string | null
}
export function faceColours(look: Look): FaceColours {
  const iris = lookSwatch(look, 'iris'), left = lookSwatch(look, 'irisLeft') ?? iris
  /** A hair colour as the age leaves it: a natural one greys, a dye does not (crowd.ts). */
  const aged = (at: number, swatch: number): string => hex6(at >= DYE_FROM ? swatch : blend(swatch, GREY_HAIR, greyedBy(look.age)))
  const hair = lookSwatch(look, 'hairColour') ?? LOOK_PALETTE.hair[DYED_BROW]
  const second = highlightSeen(look) ? lookSwatch(look, 'highlightColour') : null
  const lip = lookSwatch(look, 'lipColour')
  return {
    irisLeft: left === null ? STREET_IRIS : hex6(left),
    irisRight: iris === null ? STREET_IRIS : hex6(iris),
    // A bare lip is the lip's own tone: the skin by LIP_BARE, a colour that covers nothing.
    lips: hex6(lipSwatch(skinOf(look), lip ?? 0, lip === null ? 0 : LIP_FINISH_COVER[look.lipFinish] ?? LIP_FINISH_COVER[LIP_FINISH.satin])),
    brows: look.hairColour >= DYE_FROM ? aged(DYED_BROW, LOOK_PALETTE.hair[DYED_BROW]) : aged(look.hairColour, hair),
    hair: aged(look.hairColour, hair),
    highlight: second === null ? null : aged(look.highlightColour, second),
  }
}

/** Two swatches mixed in linear light, as the shader mixes them. */
const blend = (a: number, b: number, k: number): number => (k <= 0 ? a : k >= 1 ? b : swatchOf(mixOf(linearOf(a), linearOf(b), k)))

/**
 * The ink that, laid at `cover` over the bare skin, comes out as the finished swatch. A page mixes the numbers a swatch is
 * written in, so this is worked out in those; what else is under the paint then shows through by the rest.
 */
const inkOf = (bare: number, finished: number, cover: number): string => hex6([16, 8, 0].reduce((ink, shift) => {
  const from = (bare >> shift) & 255, to = (finished >> shift) & 255
  return ink | (Math.round(Math.min(255, Math.max(0, from + (to - from) / cover))) << shift)
}, 0))

// --- The rings, and the way from the rest head to the drawn one ---------------------------------------------------

/** A hundredth of a millimetre: finer than the picture can show, and no longer than it needs to be. */
const round = (v: number): number => Math.round(v * 1e5) / 1e5 + 0
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t
const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v)
const rad = (degrees: number): number => (degrees * Math.PI) / 180

type Point = readonly [x: number, y: number]
/** A tube's place in a list of rings: its first ring and one past its last. */
type Span = readonly [from: number, to: number]

/** The head's rings three times over, ring for ring: at rest, on the look's body with the base face, and as the look has them. */
interface Rings { readonly rest: readonly SilhouetteRing[]; readonly posed: readonly SilhouetteRing[]; readonly drawn: readonly SilhouetteRing[] }

const restRings = new Map<number, readonly SilhouetteRing[]>()
/** The rest head's rings, kept: they are the same for every look of a body. */
function restOfBody(body: number, side: boolean): readonly SilhouetteRing[] {
  const key = body * 2 + (side ? 1 : 0)
  const have = restRings.get(key)
  if (have) return have
  const rings = faceRings(body, SHAPE_NEUTRAL, FACE_NEUTRAL, side)
  restRings.set(key, rings)
  return rings
}

const ringsOf = (look: Look, side: boolean): Rings => {
  const shape = bodyShapeOf(look)
  return { rest: restOfBody(look.body, side), posed: faceRings(look.body, shape, FACE_NEUTRAL, side), drawn: faceRings(look.body, shape, faceShapeOf(look), side) }
}

/** The features by their tubes, found on the rest head from the front (the ring lists of both views run alike). */
interface Features { readonly skull: Span; readonly nose: Span; readonly eye: Record<FaceSide, Span>; readonly iris: Record<FaceSide, Span>; readonly brow: Record<FaceSide, Span>; readonly ear: Record<FaceSide, Span> }
function featuresOf(body: number): Features {
  const rings = restOfBody(body, false)
  const spans: Span[] = []
  for (let i = 0; i < rings.length; i++) if (i === 0 || rings[i].tube !== rings[i - 1].tube) spans.push([i, rings.findLastIndex((r) => r.tube === rings[i].tube) + 1])
  const mid = ([i]: Span) => (rings[i].left + rings[i].right) / 2
  const find = (slot: number, where: (x: number) => boolean): Span =>
    spans.find((s) => rings[s[0]].piece === PIECE.FACE && rings[s[0]].slot === slot && where(mid(s)))!
  const pair = (slot: number, off = 0): Record<FaceSide, Span> => ({ left: find(slot, (x) => x > off), right: find(slot, (x) => x < -off) })
  return { skull: spans[0], nose: find(SLOT.SKIN, (x) => Math.abs(x) < 0.02), eye: pair(SLOT.EYE), iris: pair(SLOT.IRIS), brow: pair(SLOT.HAIR), ear: pair(SLOT.SKIN, 0.05) }
}

/** The two rings of a tube about a rest height, and how far from the first to the second it is (past the tube's ends, the end pair run on). */
function between(rest: readonly SilhouetteRing[], [from, to]: Span, y: number): readonly [a: number, b: number, t: number] {
  const up = rest[to - 1].y >= rest[from].y
  let i = from + 1
  while (i < to - 1 && (up ? rest[i].y < y : rest[i].y > y)) i++
  return [i - 1, i, (y - rest[i - 1].y) / (rest[i].y - rest[i - 1].y)]
}
/** A tube's edges and height at a rest height, on one of the ring lists (the edges hold past the tube's ends, the height runs on). */
function sliceAt(rings: readonly SilhouetteRing[], [a, b, t]: readonly [number, number, number]): { left: number; right: number; y: number } {
  const k = clamp01(t)
  return { left: lerp(rings[a].left, rings[b].left, k), right: lerp(rings[a].right, rings[b].right, k), y: lerp(rings[a].y, rings[b].y, t) }
}
/** A rest point of a tube on the drawn head: its share of the way between the tube's edges kept, its height between the same two rings. `h` is x from the front and z from the side. */
function onTube(rings: Rings, span: Span, h: number, y: number): Point {
  const at = between(rings.rest, span, y)
  const from = sliceAt(rings.rest, at), to = sliceAt(rings.drawn, at)
  return [lerp(to.left, to.right, (h - from.left) / (from.right - from.left)), to.y]
}

const middle = (rings: readonly SilhouetteRing[], [from, to]: Span): { x: number; y: number; half: number; tall: number } => {
  const mine = rings.slice(from, to)
  const lo = Math.min(...mine.map((r) => r.y)), hi = Math.max(...mine.map((r) => r.y))
  const left = Math.min(...mine.map((r) => r.left)), right = Math.max(...mine.map((r) => r.right))
  return { x: (left + right) / 2, y: (lo + hi) / 2, half: (right - left) / 2, tall: (hi - lo) / 2 }
}

/**
 * The front of the head as the look has it: a rest point of the face's skin onto the drawn head (rig metres, y up).
 * Across, it keeps its share of the skull ring's half-width. Up, it follows the skull's rings on the look's body, with
 * two corrections the rings' edges cannot give: the cheek slider lifts the side of the face and not its middle (the
 * lift is by cos², humanoid.ts's sideWeight), and a head held up or down swings the front of the face further than its
 * sides (the eyes' own rings say by how much).
 */
function skinMap(rings: Rings, features: Features): (x: number, y: number) => Point {
  const eye = middle(rings.rest, features.eye.left)
  const level = sliceAt(rings.posed, between(rings.rest, features.skull, eye.y)).y
  const swing = (middle(rings.posed, features.eye.left).y - level) / skullFront(eye.y, eye.x)
  return (x, y) => {
    const at = between(rings.rest, features.skull, y)
    const rest = sliceAt(rings.rest, at), posed = sliceAt(rings.posed, at), drawn = sliceAt(rings.drawn, at)
    const share = x / rest.right
    return [share * drawn.right, posed.y + (drawn.y - posed.y) * Math.min(1, share * share) + swing * skullFront(y, x)]
  }
}

// --- The marks --------------------------------------------------------------------------------------------------

/** Where the marks go among the bands: on the skin (over the skull, the ears and the nose), on an eyebrow or a feature. */
const ON_SKIN = 2.5
const ON_FEATURE = 4.5

const pathOf = (points: readonly Point[]): string => `${points.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${round(x)} ${round(-y)}`).join('')}Z`

/** A soft-edged patch as nested outlines, each laid over the last so that the innermost comes to `cover` of the ink: `outline(f)` is where the paint is `f` of its strongest. */
function nested(levels: number, cover: number, ink: Omit<MarkInk, 'opacity'>, outline: (f: number) => Point[], glow: FaceGlow | null = null): FaceMark[] {
  return Array.from({ length: levels }, (_, j) => ({ ...ink, opacity: round((cover / levels) / (1 - (cover * j) / levels)), kind: 'path' as const, d: pathOf(outline((j + 0.5) / levels)), glow }))
}

/** How far out of an oval a frame place is, in the oval's own measure: 0 at its centre, 1 on its edge. */
const outOf = (p: { readonly at: FacePoint; readonly a: number; readonly b: number; readonly tilt: number }, [x, y]: FacePoint): number => {
  const c = Math.cos(rad(p.tilt)), s = Math.sin(rad(p.tilt)), dx = x - p.at[0], dy = y - p.at[1]
  return Math.hypot((dx * c + dy * s) / p.a, (dy * c - dx * s) / p.b)
}
/** The same for a birthmark, its edge waved as the shader waves it. */
const outOfPatch = (p: BirthPatch, q: FacePoint): number => outOf(p, q) + (p.ragged * BIRTHMARK_WAVES.reduce((sum, w) => sum + Math.sin(q[0] * w[0] + q[1] * w[1]), 0)) / 2
/** How strong blush is at a frame place, 0..1 of its strongest, on either cheek. */
function blushAt(place: number, [x, y]: FacePoint): number {
  if (place === BLUSH_PLACE.across) {
    const { y: middle, half, reach, fade } = BLUSH_PLACES.across
    return (clamp01(1 - ((y - middle) / half) ** 2) * clamp01((reach - Math.abs(x)) / fade)) ** 2
  }
  return clamp01(1 - outOf(place === BLUSH_PLACE.cheekbone ? BLUSH_PLACES.cheekbone : BLUSH_PLACES.apple, [Math.abs(x), y]) ** 2) ** 2
}

/** The eye white's edge in the frame's units, at an angle about the eye's centre. */
const eyeEdge = (th: number): number => 1 / Math.hypot(Math.cos(th) / FACE_FRAME.eye.a, Math.sin(th) / FACE_FRAME.eye.b)

/**
 * Everything the look wears on its face, from the front: blush, a birthmark, a scar, a mole, the eye makeup, the studs.
 * In the city the blush goes on after the marks, and takes less of a dark one than of the skin beside it; here it is laid
 * on the bare skin and the marks are drawn over it, each in the colours it comes to there.
 */
function frontMarks(look: Look, rings: Rings, features: Features, earsShown: boolean): FaceMark[] {
  const skin = skinOf(look)
  const u = FACE_FRAME.u
  const onSkin = skinMap(rings, features)
  const at = (p: FacePoint): Point => onSkin(...restOf(p))
  /** How much the drawn head stretches the frame about a place, across and up. */
  const stretch = ([x, y]: FacePoint): readonly [number, number] => {
    const e = 0.05
    return [(at([x + e, y])[0] - at([x - e, y])[0]) / (2 * e * u), (at([x, y + e])[1] - at([x, y - e])[1]) / (2 * e * u)]
  }
  /** An oval of the frame on the drawn head. */
  const oval = (x: number, y: number, a: number, b: number, tilt: number, [sx, sy]: readonly [number, number]): Oval => {
    const c = Math.cos(rad(tilt)), s = Math.sin(rad(tilt))
    return {
      cx: round(x), cy: round(-y), rx: round(a * u * Math.hypot(c * sx, s * sy)), ry: round(b * u * Math.hypot(s * sx, c * sy)),
      turn: round((-Math.atan2(s * sy, c * sx) * 180) / Math.PI),
    }
  }
  const out: FaceMark[] = []

  const blush = lookSwatch(look, 'blush'), { across } = BLUSH_PLACES
  /** The oval blush has on a cheek (1 the person's left, -1 their right), or null where it is the band across both. */
  const cheek = look.blushPlace === BLUSH_PLACE.across ? null : look.blushPlace === BLUSH_PLACE.cheekbone ? BLUSH_PLACES.cheekbone : BLUSH_PLACES.apple
  const onCheek = (p: { readonly at: FacePoint; readonly a: number; readonly b: number; readonly tilt: number }, side: number): Oval => {
    const place: FacePoint = [side * p.at[0], p.at[1]]
    return oval(...at(place), p.a, p.b, side * p.tilt, stretch(place))
  }
  /** From the middle of the blush to its edge, and how strong it is there. */
  const softly = [0, 0.2, 0.4, 0.6, 0.8, 1].map((k) => [k, round((1 - k * k) ** 2)] as const)
  if (blush !== null) {
    const cover = blushCover(skin)
    const ink = { slot: 'blush' as const, fill: inkOf(skin, blushSwatch(skin, blush), cover), order: ON_SKIN }
    if (cheek) for (const side of [1, -1]) out.push({ ...ink, kind: 'ellipse', opacity: round(cover), ...onCheek(cheek, side), stops: softly })
    else {
      out.push(...nested(5, cover, ink, (f) => {
        const c = Math.sqrt(f), top = Math.sqrt(1 - c)
        const rows = Array.from({ length: 13 }, (_, i) => { const v = top * (1 - i / 6); return [across.reach - (across.fade * c) / (1 - v * v), across.y + v * across.half] as const })
        return [...rows.map(([x, h]) => at([x, h])), ...rows.toReversed().map(([x, h]) => at([-x, h]))]
      }))
    }
  }

  const patch = BIRTHMARKS[look.birthmark - 1], marked = birthmarkSwatch(skin, look.birthmarkTone)
  if (patch) {
    const c = Math.cos(rad(patch.tilt)), s = Math.sin(rad(patch.tilt))
    /** The place `k` of the way to the oval's edge along an angle. */
    const place = (k: number, th: number): FacePoint => {
      const x = patch.a * k * Math.cos(th), y = patch.b * k * Math.sin(th)
      return [patch.at[0] + x * c - y * s, patch.at[1] + x * s + y * c]
    }
    // The blush on it, in what the two come to: an oval's own colours, and for the band the oval nearest to how its end fades.
    const glow: FaceGlow | null = blush === null ? null
      : { ...onCheek(cheek ?? { at: [across.reach - 0.46, across.y], a: 0.46, b: across.half, tilt: 0 }, Math.sign(patch.at[0])), stops: softly.map(([k, share]) => [k, hex6(blushSwatch(marked, blush, share))] as const) }
    out.push(...nested(3, 1, { slot: 'birthmark', fill: hex6(marked), order: ON_SKIN }, (f) => Array.from({ length: 28 }, (_, i) => {
      const th = (i / 28) * Math.PI * 2
      let lo = 0, hi = 1.5
      for (let n = 0; n < 16; n++) { const k = (lo + hi) / 2; if (outOfPatch(patch, place(k, th)) < 1 - BIRTHMARK_EDGE * f) lo = k; else hi = k }
      return at(place(lo, th))
    }), glow))
  }

  /** The skin a small mark at a frame place is a tint of: the birthmark's there, as far as it reaches. */
  const under = (q: FacePoint): number => (patch ? blend(skin, marked, clamp01((1 - outOfPatch(patch, q)) / BIRTHMARK_EDGE)) : skin)
  /** What a small mark there comes to with the blush that goes over it. */
  const finished = (mark: number, q: FacePoint): string => hex6(blush === null ? mark : blushSwatch(mark, blush, blushAt(look.blushPlace, q)))

  const scar = SCAR_LINES[look.scar - 1]
  if (scar) {
    const dx = (scar.length / 2) * Math.cos(rad(scar.tilt)), dy = (scar.length / 2) * Math.sin(rad(scar.tilt))
    const from: FacePoint = [scar.at[0] - dx, scar.at[1] - dy], to: FacePoint = [scar.at[0] + dx, scar.at[1] + dy]
    const [sx, sy] = stretch(scar.at)
    // One stroke for a line that narrows to SCAR_TAPER of its width at each end: its mean width.
    const ink = { slot: 'scar' as const, fill: finished(scarSwatch(under(scar.at), look.scarTone, skin), scar.at), opacity: 1, kind: 'line' as const, width: round(SCAR_HALF_WIDTH * (1 + SCAR_TAPER) * u * Math.sqrt(sx * sy)) }
    const line = (a: Point, b: Point, order: number): FaceMark => ({ ...ink, order, x1: round(a[0]), y1: round(-a[1]), x2: round(b[0]), y2: round(-b[1]) })
    // Across the bridge the line is on the nose's own skin, and goes as wide as the nose does.
    const place = scar.at[0] === 0 ? (p: FacePoint) => onTube(rings, features.nose, ...restOf(p)) : at
    out.push(line(place(from), place(to), ON_SKIN))
    if (SCAR_BROWS.includes(look.scar)) {
      // Through a brow the hair parts where the line crosses it: the brow rises and falls with its slider, over a line that stays.
      const brow = features.brow[scar.at[0] > 0 ? 'left' : 'right'], up = faceShapeOf(look).brow * FACE.brow.lift
      const [x0, y0] = restOf(from), [x1, y1] = restOf(to)
      const cross = (y: number): Point => onTube(rings, brow, lerp(x0, x1, (y + up - y0) / (y1 - y0)), y)
      out.push(line(cross(Math.max(rings.rest[brow[0]].y, y0 - up)), cross(Math.min(rings.rest[brow[1] - 1].y, y1 - up)), ON_FEATURE))
    }
  }

  const mole = MOLE_SPOTS[look.mole - 1]
  if (mole) {
    const [x, y] = at(mole), [sx, sy] = stretch(mole)
    out.push({ slot: 'mole', fill: finished(moleSwatch(under(mole)), mole), opacity: 1, order: ON_SKIN, kind: 'circle', cx: round(x), cy: round(-y), r: round(MOLE_RADIUS * u * Math.sqrt(sx * sy)) })
  }

  const shade = lookSwatch(look, 'eyeShade')
  if (look.eyeMakeup !== EYE_MAKEUP.none && shade !== null) {
    const { wash, line, wing, smoky } = EYE_PAINT
    for (const side of ['left', 'right'] as const) {
      // Round the eye's own rings: +x is toward its outer corner, on either side.
      const rest = middle(rings.rest, features.eye[side]), eye = middle(rings.drawn, features.eye[side])
      const out1 = side === 'left' ? 1 : -1
      const grow = [eye.half / rest.half, eye.tall / rest.tall] as const
      const near = (x: number, y: number): Point => [eye.x + out1 * x * u * grow[0], eye.y + y * u * grow[1]]
      const polar = (r: number, th: number): Point => near(r * Math.cos(th), r * Math.sin(th))
      const ink = (cover: number) => ({ slot: 'eyeMakeup' as const, fill: inkOf(skin, blend(skin, shade, cover), cover), opacity: round(cover), order: ON_SKIN })
      if (look.eyeMakeup === EYE_MAKEUP.wash) {
        out.push({
          ...ink(wash.base + wash.range * (1 - Math.sqrt(lumaOf(linearOf(skin))))), kind: 'ellipse', ...oval(...near(...wash.at), wash.a, wash.b, 0, grow),
          stops: [[0, 1], [round(1 - wash.edge), 1], [1, 0]],
        })
      } else if (look.eyeMakeup === EYE_MAKEUP.smoky) {
        out.push(...nested(4, smoky.cover, ink(smoky.cover), (f) => Array.from({ length: 36 }, (_, i) => {
          const th = (i / 36) * Math.PI * 2, edge = eyeEdge(th)
          const strength = lerp(smoky.lower, 1, clamp01((edge * Math.sin(th)) / smoky.rise + 0.5))
          const left = 1 - f / strength
          return polar(Math.max(0, edge + smoky.reach * (left > 0 ? Math.sqrt(left) : left)), th)
        })))
      } else {
        // The upper half of the eye's outline, the line's thickness out: the eye's white covers all but the line.
        out.push({ ...ink(line.cover), kind: 'path', d: pathOf(Array.from({ length: 25 }, (_, i) => polar(eyeEdge((i / 24) * Math.PI) + line.thickness, (i / 24) * Math.PI))), glow: null })
        if (look.eyeMakeup === EYE_MAKEUP.wing) {
          const [x0, y0] = wing.from, [x1, y1] = wing.to
          const long = Math.hypot(x1 - x0, y1 - y0), half = wing.thickness / 2
          const nx = (-(y1 - y0) / long) * half, ny = ((x1 - x0) / long) * half
          out.push({ ...ink(line.cover), kind: 'path', d: pathOf([near(x0 + nx, y0 + ny), near(x1, y1), near(x0 - nx, y0 - ny)]), glow: null })
        }
      }
    }
  }

  const metal = lookSwatch(look, 'studMetal')
  if (metal !== null) {
    const wears = (row: number, side: FaceSide): boolean => (row & (side === 'left' ? EAR_STUDS.left : EAR_STUDS.right)) !== 0
    for (const side of ['left', 'right'] as const) {
      const sign = side === 'left' ? 1 : -1
      if (earsShown && wears(look.earStuds, side)) {
        // On the ear's outer skin, so from the front it stands at the ear's edge.
        const at0 = sliceAt(rings.drawn, between(rings.rest, features.ear[side], STUDS.ear.y))
        const r = STUDS.ear.r * studScale(rings, features)
        out.push({ slot: 'earStuds', fill: hex6(metal), opacity: 1, order: ON_SKIN, kind: 'circle', cx: round(sign > 0 ? at0.right - r : at0.left + r), cy: round(-at0.y), r: round(r) })
      }
      if (look.noseStud !== NOSE_STUD.none && wears(look.noseStud, side)) {
        const [x, y] = onTube(rings, features.nose, sign * STUDS.nose.x, STUDS.nose.y)
        out.push({ slot: 'noseStud', fill: hex6(metal), opacity: 1, order: ON_SKIN, kind: 'circle', cx: round(x), cy: round(-y), r: round(STUDS.nose.r * studScale(rings, features)) })
      }
    }
  }
  return out
}

/** How much larger the drawn head is than the rest one, for a dot on an ear or the nose: the mean of the skull's growth across and up, on the look's body. */
function studScale(rings: Rings, { skull }: Features): number {
  const rest = middle(rings.rest, skull), drawn = middle(rings.posed, skull)
  return Math.sqrt((drawn.half / rest.half) * (drawn.tall / rest.tall))
}

/** What shows from one side: that side's ear stud and nose stud. The other marks are the front view's. */
function sideMarks(look: Look, side: FaceSide, rings: Rings, features: Features, earsShown: boolean): FaceMark[] {
  const metal = lookSwatch(look, 'studMetal')
  if (metal === null) return []
  const bit = side === 'left' ? EAR_STUDS.left : EAR_STUDS.right
  const stud = (slot: LookSlot, order: number, r: number, [z, y]: Point): FaceMark =>
    ({ slot, fill: hex6(metal), opacity: 1, order, kind: 'circle', cx: round(z), cy: round(-y), r: round(r * studScale(rings, features)) })
  const out: FaceMark[] = []
  if (earsShown && (look.earStuds & bit) !== 0) out.push(stud('earStuds', EAR_DEPTH + 0.1, STUDS.ear.r, onTube(rings, features.ear[side], STUDS.ear.z, STUDS.ear.y)))
  if ((look.noseStud & bit) !== 0) out.push(stud('noseStud', ON_FEATURE, STUDS.nose.r, onTube(rings, features.nose, STUDS.nose.z, STUDS.nose.y)))
  return out
}

// --- The hair's second colour --------------------------------------------------------------------------------------

/** The hair pieces by their PIECE number, and which of them the ends colour. */
const HAIR_PIECE_NUMBERS: ReadonlySet<number> = new Set([PIECE.HAIR_CAP, PIECE.LONG_HAIR, PIECE.BOB, PIECE.BUN, PIECE.VOLUME, PIECE.TOP_BUN, PIECE.PONYTAIL])
const ENDS_BY_PIECE: Readonly<Record<number, { readonly top: number; readonly span: number }>> = Object.freeze({
  [PIECE.LONG_HAIR]: HIGHLIGHT_PAINT.ends.longHair, [PIECE.BOB]: HIGHLIGHT_PAINT.ends.bob, [PIECE.PONYTAIL]: HIGHLIGHT_PAINT.ends.ponytail,
  // A bun is dipped whole.
  [PIECE.BUN]: { top: 9, span: 1 }, [PIECE.TOP_BUN]: { top: 9, span: 1 },
})

/**
 * How much of the second colour the hair takes at a rest point, 0..1: crowdFace.ts's faceHair at a pixel no wider than
 * a point, for a piece (humanoid.ts PIECE) and a pattern (look.ts HIGHLIGHT).
 */
export function hairMix(kind: number, piece: number, x: number, y: number, z: number): number {
  const { axisZ, streaks, wideStreaks, vary, streakCover, frontPieces: front, crown, hang } = HIGHLIGHT_PAINT
  // Round the head's axis, or the piece's own where it hangs away from the head.
  const striped = kind === HIGHLIGHT.streaks || kind === HIGHLIGHT.wideStreaks
  const own = piece === PIECE.LONG_HAIR ? hang.longHair : !striped ? null : piece === PIECE.BOB ? hang.bob : piece === PIECE.PONYTAIL ? hang.ponytail : piece === PIECE.BUN ? hang.bun : null
  const [behind, wide] = own ? hangAt(own, y) : [-axisZ, 1]
  const a = Math.atan2(x, (z + behind) * wide)
  switch (kind) {
    case HIGHLIGHT.streaks: case HIGHLIGHT.wideStreaks: {
      const { count, half } = kind === HIGHLIGHT.wideStreaks ? wideStreaks : streaks
      const t = (a / (Math.PI * 2) + 0.5) * count, i = Math.floor(t)
      return Math.abs(t - i - 0.5) < half * (vary.least + vary.spread * shaderHash(i + vary.salt)) ? streakCover : 0
    }
    case HIGHLIGHT.frontPieces: {
      const to = front.to + (piece === PIECE.LONG_HAIR ? 0 : front.fall.by * clamp01((front.fall.top - y) / front.fall.over))
      return clamp01((Math.abs(a) - front.from) / front.edgeIn) * clamp01((to - Math.abs(a)) / front.edgeOut)
    }
    case HIGHLIGHT.split: return x > 0 ? 1 : 0
    case HIGHLIGHT.crown: return clamp01((y - (piece === PIECE.VOLUME ? crown.volumeFrom : crown.from)) / crown.span)
    case HIGHLIGHT.ends: { const e = ENDS_BY_PIECE[piece]; return e ? clamp01((e.top - y) / e.span) : 0 }
    default: return 0
  }
}

/** A ring of hair at rest, seen from above: about (0, z), `rx` to either side, `ahead` in front and `back` behind. */
interface HairLoop { readonly rx: number; readonly ahead: number; readonly back: number; readonly z: number }
const loopBetween = (a: HairLoop, b: HairLoop, t: number): HairLoop => ({ rx: lerp(a.rx, b.rx, t), ahead: lerp(a.ahead, b.ahead, t), back: lerp(a.back, b.back, t), z: lerp(a.z, b.z, t) })
/** The place on a loop an angle round from its front, toward the person's left. */
const roundLoop = ({ rx, ahead, back, z }: HairLoop, th: number): readonly [x: number, z: number] => [rx * Math.sin(th), z + (Math.abs(th) < Math.PI / 2 ? ahead : back) * Math.cos(th)]
const loops = new Map<number, readonly HairLoop[]>()
/** Every ring of the head (or of the `whole` body) as the city lofts it (humanoid.ts), in the ring lists' own order. */
function loopsOf(body: number, whole: boolean): readonly HairLoop[] {
  const key = body * 2 + (whole ? 1 : 0)
  const have = loops.get(key)
  if (have) return have
  const made = bodyTubes(body).filter((t) => whole || t.head).flatMap((t) => t.rings.map((r) => ({ rx: r.rx, ahead: r.rz ?? r.rx, back: r.back ?? r.rz ?? r.rx, z: r.z ?? 0 })))
  loops.set(key, made)
  return made
}

/** One view of a set of rings, ring for ring: as they are drawn, as they are at rest from this view, and as the city lofts them. */
interface HairRings { readonly drawn: readonly SilhouetteRing[]; readonly rest: readonly SilhouetteRing[]; readonly loops: readonly HairLoop[] }

/**
 * One hair piece's paint (the rings of `span`): its flat colour, or the gradient that carries the pattern over it. The
 * crown and the ends run down the piece, between the two heights they fade over. The streaks and the split run across
 * it, along the near half of the piece's widest ring (a full rounded shell's widest above the forehead, which is what
 * shows of its front), where a place across the picture is an angle round the head: x = R sin a from the front and
 * z = R cos a from the side. The front pieces widen as they fall, so they are shapes of their own (locksOf).
 */
function hairPaint(kind: number, piece: number, span: Span, tone: (share: number) => string, view: FaceSide | 'front', rings: HairRings): { fill: string; gradient: FaceGradient | null } {
  const key = `hair-${piece}`
  const flat = (c: number) => ({ fill: tone(c), gradient: null })
  const { rest, drawn } = rings
  if (kind === HIGHLIGHT.frontPieces) return flat(0)
  if (kind === HIGHLIGHT.crown || kind === HIGHLIGHT.ends) {
    const mine = rest.slice(...span)
    const lo = Math.min(...mine.map((r) => r.y)), hi = Math.max(...mine.map((r) => r.y))
    const low = hairMix(kind, piece, 0, lo, 0), high = hairMix(kind, piece, 0, hi, 0)
    if (low === high) return flat(low)
    const e = ENDS_BY_PIECE[piece]
    const [none, full] = kind === HIGHLIGHT.ends ? [e.top, e.top - e.span]
      : [HIGHLIGHT_PAINT.crown.from, HIGHLIGHT_PAINT.crown.from + HIGHLIGHT_PAINT.crown.span].map((y) => (piece === PIECE.VOLUME ? y + HIGHLIGHT_PAINT.crown.volumeFrom - HIGHLIGHT_PAINT.crown.from : y))
    const down = (y: number) => round(-sliceAt(drawn, between(rest, span, y)).y)
    return { fill: tone(0), gradient: { key, x1: 0, y1: down(none), x2: 0, y2: down(full), stops: [0, 0.25, 0.5, 0.75, 1].map((c) => ({ offset: c, colour: tone(c) })) } }
  }
  // From the side, a split is the whole of that side.
  if (kind === HIGHLIGHT.split && view !== 'front') return flat(view === 'left' ? 1 : 0)
  let at = span[0]
  for (let i = span[0]; i < span[1]; i++) {
    const over = (j: number) => piece === PIECE.VOLUME && rest[j].y > HAIRLINE.y
    if ((over(i) && !over(at)) || (over(i) === over(at) && rings.loops[i].rx > rings.loops[at].rx)) at = i
  }
  /** The near half of the ring, 0..1 across the picture: where it is, and the pattern there. */
  const place = (t: number): readonly [h: number, c: number] => {
    const [x, z] = roundLoop(rings.loops[at], view === 'front' ? Math.PI * (t - 0.5) : (view === 'left' ? 1 : -1) * Math.PI * (1 - t))
    return [view === 'front' ? x : z, hairMix(kind, piece, x, rest[at].y, z)]
  }
  const [h0] = place(0), [h1] = place(1)
  const drawnAt = (h: number): number => lerp(drawn[at].left, drawn[at].right, (h - rest[at].left) / (rest[at].right - rest[at].left))
  const stops: { offset: number; colour: string }[] = []
  const stop = (t: number, c: number) => stops.push({ offset: round((place(t)[0] - h0) / (h1 - h0)), colour: tone(c) })
  // The edges are hard: each is found between two samples and takes two stops at one place.
  const steps = 1440
  const c = Array.from({ length: steps + 1 }, (_, i) => place(i / steps)[1])
  stop(0, c[0])
  for (let i = 1; i <= steps; i++) {
    if (c[i] === c[i - 1]) continue
    let lo = (i - 1) / steps, hi = i / steps
    for (let n = 0; n < 24; n++) { const t = (lo + hi) / 2; if (place(t)[1] === c[i - 1]) lo = t; else hi = t }
    stop(lo, c[i - 1])
    stop(hi, c[i])
  }
  stop(1, c[steps])
  if (stops.every((s) => s.colour === stops[0].colour)) return { fill: stops[0].colour, gradient: null }
  return { fill: tone(0), gradient: { key, x1: round(drawnAt(h0)), y1: 0, x2: round(drawnAt(h1)), y2: 0, stops } }
}

/**
 * How far apart (m, along the piece's edge) the heights a lock is measured at, how many places round it, the least width
 * drawn, and how far a band that stands in front of the one under it reaches down over it (or the piece shows between):
 * no more than closes the line, since at the hairline what it reaches over is the forehead, and a scar there.
 */
const LOCK_STEP = 0.012, LOCK_PLACES = 24, LOCK_LEAST = 1e-4, LOCK_TUCK = 0.0005
/**
 * The front pieces on one hair piece (the rings of `span`): the lock either side of the face as rings of its own, to go
 * over the piece's, at the piece's own depths. Its edges are where the pattern is half way between two shades, found on
 * the ring at each height; `levels` shades laid one in another make its soft edge. Where none of it is in sight (above
 * the temple in profile) it runs out to a point, and starts again below as another tube.
 */
function locksOf(piece: number, [from, to]: Span, tone: (share: number) => string, view: FaceSide | 'front', rings: HairRings, levels: number): FaceRing[] {
  const { drawn, rest } = rings
  const out: FaceRing[] = []
  let tube = 1000 * (piece + 1)
  for (let level = 0; level < levels; level++) {
    const half = (level + 0.5) / levels, fill = tone((level + 1) / levels)
    for (const s of view === 'front' ? [1, -1] : [view === 'left' ? 1 : -1]) {
      /** The lock's edges across the picture a share `t` of the way from ring i to the next; null where none is in sight. */
      const across = (i: number, t: number): readonly [number, number] | null => {
        const a = rest[i], b = rest[i + 1], loop = loopBetween(rings.loops[i], rings.loops[i + 1], t)
        const y = lerp(a.y, b.y, t), left = lerp(a.left, b.left, t), right = lerp(a.right, b.right, t)
        // From the farthest forward this view sees (the middle of the face, or the temple) round to its edge.
        const start = view === 'front' ? 0 : Math.acos(Math.min(1, Math.max(-1, (right - loop.z) / (right > loop.z ? loop.ahead : loop.back))))
        const end = view === 'front' ? Math.PI / 2 : Math.PI
        const turn = (k: number): number => lerp(start, end, k / LOCK_PLACES)
        const on = (th: number): boolean => { const [x, z] = roundLoop(loop, s * th); return hairMix(HIGHLIGHT.frontPieces, piece, x, y, z) >= half }
        let first = -1, last = -1
        for (let k = 0; k <= LOCK_PLACES; k++) if (on(turn(k))) { if (first < 0) first = k; last = k }
        if (first < 0) return null
        /** Where the edge is between two neighbours, `lock` the one that is on it. */
        const edge = (off: number, lock: number): number => {
          let [no, yes] = [turn(Math.min(LOCK_PLACES, Math.max(0, off))), turn(lock)]
          for (let n = 0; n < 12 && no !== yes; n++) { const mid = (no + yes) / 2; if (on(mid)) yes = mid; else no = mid }
          const at = roundLoop(loop, s * yes)[view === 'front' ? 0 : 1]
          return lerp(lerp(drawn[i].left, drawn[i + 1].left, t), lerp(drawn[i].right, drawn[i + 1].right, t), (at - left) / (right - left))
        }
        const one = edge(first - 1, first), other = edge(last + 1, last)
        return Math.abs(one - other) < LOCK_LEAST ? null : [Math.min(one, other), Math.max(one, other)]
      }
      const lay = (i: number, t: number, [left, right]: readonly [number, number]) =>
        out.push({ y: lerp(drawn[i].y, drawn[i + 1].y, t), left, right, slot: SLOT.HAIR, piece, tube, depth: drawn[i + 1].depth, fill, gradient: null })
      let before = across(from, 0)
      tube++
      if (before) lay(from, 0, before)
      for (let i = from; i < to - 1; i++) {
        const a = rest[i], b = rest[i + 1]
        const steps = Math.ceil(Math.hypot(b.y - a.y, Math.max(Math.abs(b.left - a.left), Math.abs(b.right - a.right))) / LOCK_STEP)
        // Each shade a little lower than the one it lies on, or that one's edge shows as a line.
        const tuck = i + 2 < to && drawn[i + 2].depth > drawn[i + 1].depth ? (LOCK_TUCK * (level + 1)) / Math.abs(b.y - a.y) : 0
        for (let k = 1; k <= steps; k++) {
          const n = k === steps ? steps * (1 - tuck) : k
          const now = across(i, n / steps)
          if ((now === null) !== (before === null)) {
            // The point it runs out at.
            let [none, some, point] = now ? [k - 1, n, now] : [n, k - 1, before!]
            for (let j = 0; j < 8; j++) { const mid = (none + some) / 2, h = across(i, mid / steps); if (h) { some = mid; point = h } else none = mid }
            if (now) tube++
            lay(i, some / steps, point)
          }
          if (now) lay(i, n / steps, now)
          before = now
        }
      }
    }
  }
  return out
}

// --- The two views -------------------------------------------------------------------------------------------------

/** An ear in profile: over the hair at the side of the head, which it stands out of by a centimetre. */
const EAR_DEPTH = 3.5
/** What is worn behind one ear, by the side it is on: a picture from the other side has the head in front of it. */
const DEVICES: ReadonlyMap<number, FaceSide> = new Map([[PIECE.AID_L, 'left'], [PIECE.COIL_L, 'left'], [PIECE.AID_R, 'right'], [PIECE.COIL_R, 'right']])
const inSpan = (i: number, s: Span): boolean => i >= s[0] && i < s[1]

/** Whether the look wears a piece, each asked for once and not once a ring: the answer packs the whole look. */
function wornBy(look: Look): (piece: number) => boolean {
  const known = new Map<number, boolean>()
  return (piece) => {
    let on = known.get(piece)
    if (on === undefined) { on = lookWears(look, piece); known.set(piece, on) }
    return on
  }
}

/** The hair of a view: what paints each of its rings, the gradients that takes, and what goes over a piece once its rings are down. */
interface Hair { paint(r: SilhouetteRing, i: number): { fill: string; gradient: string | null }; readonly gradients: readonly FaceGradient[]; over(piece: number, span: Span, depths: readonly SilhouetteRing[]): readonly FaceRing[] }
/**
 * The brows and the beard in their own colour, and the head's hair in its, with the second colour. `small` is a picture a
 * head is a dozen pixels wide in: streaks are finer than its pixels, so they are the shade they come to together, as they
 * are far off in the city.
 */
function hairOf(look: Look, view: FaceSide | 'front', rings: HairRings, worn: (piece: number) => boolean, small: boolean): Hair {
  const colours = faceColours(look)
  const base = parseInt(colours.hair.slice(1), 16), second = colours.highlight === null ? base : parseInt(colours.highlight.slice(1), 16)
  const tone = (share: number): string => hex6(blend(base, second, share))
  const kind = look.highlight, { streaks, wideStreaks, streakCover } = HIGHLIGHT_PAINT
  const gradients: FaceGradient[] = []
  const made = new Map<number, { fill: string; gradient: string | null }>()
  const paint = (r: SilhouetteRing, i: number): { fill: string; gradient: string | null } => {
    if (!HAIR_PIECE_NUMBERS.has(r.piece)) return { fill: colours.brows, gradient: null }
    // A layered cut's ends are its long hair's: the bob over it keeps the hair's own colour (crowd.ts).
    if (colours.highlight === null || (kind === HIGHLIGHT.ends && r.piece === PIECE.BOB && worn(PIECE.LONG_HAIR))) return { fill: colours.hair, gradient: null }
    if (small && (kind === HIGHLIGHT.streaks || kind === HIGHLIGHT.wideStreaks)) return { fill: tone(2 * (kind === HIGHLIGHT.streaks ? streaks : wideStreaks).half * streakCover), gradient: null }
    let done = made.get(r.tube)
    if (done === undefined) {
      const { fill, gradient } = hairPaint(kind, r.piece, spanOf(rings.rest, i), tone, view, rings)
      if (gradient) gradients.push(gradient)
      done = { fill, gradient: gradient?.key ?? null }
      made.set(r.tube, done)
    }
    return done
  }
  const over = (piece: number, span: Span, drawn: readonly SilhouetteRing[]): readonly FaceRing[] =>
    (colours.highlight !== null && kind === HIGHLIGHT.frontPieces && HAIR_PIECE_NUMBERS.has(piece) ? locksOf(piece, span, tone, view, { ...rings, drawn }, small ? 1 : 3) : [])
  return { paint, gradients, over }
}
/** The rings of one tube in a list, by one of them. */
function spanOf(rings: readonly SilhouetteRing[], i: number): Span {
  let from = i, to = i + 1
  while (from > 0 && rings[from - 1].tube === rings[i].tube) from--
  while (to < rings.length && rings[to].tube === rings[i].tube) to++
  return [from, to]
}

/**
 * The rings a look wears, each with its paint, and the gradients they name. Three depths are set right on the way. From
 * the front, a full rounded style and a head scarf are open at the face under the hairline (their fronts are inside
 * the head there, humanoid.ts), so those bands go behind the skull, and with them out of the way the ears they cover
 * are left out; the nose goes under the makeup that is on it; a cap's peak goes over the brows. From the side, an ear
 * goes over the hair it stands out of, and what is worn behind the other ear is left out.
 */
function dressed(look: Look, view: FaceSide | 'front', rings: Rings, features: Features): Pick<FaceView, 'rings' | 'gradients'> {
  const colours = faceColours(look), worn = wornBy(look), ears = earsSeen(look)
  const front = restOfBody(look.body, false)
  const hair = hairOf(look, view, { drawn: rings.drawn, rest: rings.rest, loops: loopsOf(look.body, false) }, worn, false)
  const paintOf = (r: SilhouetteRing, i: number): { fill: string | null; gradient: string | null } => {
    if (r.slot === SLOT.IRIS) return { fill: inSpan(i, features.iris.left) ? colours.irisLeft : colours.irisRight, gradient: null }
    if (r.slot === SLOT.LIP) return { fill: colours.lips, gradient: null }
    return r.slot === SLOT.HAIR ? hair.paint(r, i) : { fill: null, gradient: null }
  }
  const depthOf = (r: SilhouetteRing, i: number): number => {
    if (view !== 'front') return ears && (inSpan(i, features.ear.left) || inSpan(i, features.ear.right)) ? EAR_DEPTH : r.depth
    if ((r.piece === PIECE.VOLUME || r.piece === PIECE.WRAP) && front[i].y < HAIRLINE.y) return 0
    return inSpan(i, features.nose) ? 2 : r.piece === PIECE.BRIM ? 5 : r.depth
  }
  const drawn = rings.drawn.map((r, i) => ({ ...r, depth: depthOf(r, i) }))
  const hidden = (r: SilhouetteRing, i: number): boolean => {
    const device = DEVICES.get(r.piece)
    if (view !== 'front') return device !== undefined && device !== view
    return !ears && (device !== undefined || inSpan(i, features.ear.left) || inSpan(i, features.ear.right))
  }
  return { rings: wearing(drawn, (r, i) => worn(r.piece) && !hidden(r, i), paintOf, hair), gradients: hair.gradients }
}

/** The rings that are in a picture, painted, with what goes over each hair piece after it. */
function wearing(drawn: readonly SilhouetteRing[], on: (r: SilhouetteRing, i: number) => boolean, paintOf: (r: SilhouetteRing, i: number) => { fill: string | null; gradient: string | null }, hair: Hair): FaceRing[] {
  const out: FaceRing[] = []
  drawn.forEach((r, i) => {
    if (!on(r, i)) return
    out.push({ ...r, ...paintOf(r, i) })
    if (r.slot === SLOT.HAIR && drawn[i + 1]?.tube !== r.tube) out.push(...hair.over(r.piece, spanOf(drawn, i), drawn))
  })
  return out
}

/** The look's marks and hair from the front. */
export function frontOf(look: Look): FaceView {
  const rings = ringsOf(look, false), features = featuresOf(look.body)
  return { ...dressed(look, 'front', rings, features), marks: frontMarks(look, rings, features, studsSeen(look)), mirrored: false }
}
/** The look's head from one side, the person's left unless said: what is on that side of it. */
export function profileOf(look: Look, side: FaceSide = 'left'): FaceView {
  const rings = ringsOf(look, true), features = featuresOf(look.body)
  return { ...dressed(look, side, rings, features), marks: sideMarks(look, side, rings, features, studsSeen(look)), mirrored: side === 'left' }
}

/** Everything the card's face picture draws of a look, and the picture in words. */
export const facePreview = (look: Look): FacePreview => ({ front: frontOf(look), profile: profileOf(look), description: describeFace(look) })

// --- The body --------------------------------------------------------------------------------------------------------

const restBodies = new Map<number, readonly SilhouetteRing[]>()
/** The rest body's rings, kept: what the patterns of its hair are read from. */
function restOfWhole(body: number, side: boolean): readonly SilhouetteRing[] {
  const key = body * 2 + (side ? 1 : 0)
  const have = restBodies.get(key)
  if (have) return have
  const rings = silhouetteRings(body, SHAPE_NEUTRAL, side)
  restBodies.set(key, rings)
  return rings
}

/**
 * The whole body as the look has it, standing, from the front or from the person's left: the rings of what it wears, and
 * its hair with the second colour, down to ends that hang below the head's picture. The face under a head scarf and a
 * full rounded style is open, as in the head's picture; the features are that picture's, since at this size they would
 * only clutter the head. The lower cut's shape (a wide leg, a midi hem), the coat's and the stance on a heel are the
 * vertex stage's own (humanoid.ts).
 */
export function bodyOf(look: Look, view: 'front' | 'left'): FaceView {
  const side = view === 'left', worn = wornBy(look)
  const drawn = silhouetteRings(look.body, bodyShapeOf(look), side, look.bottomCut, look.layer === LAYER.coat, look.heel)
  const front = restOfWhole(look.body, false), rest = side ? restOfWhole(look.body, true) : front
  const chin = restOfBody(look.body, false)[0].y
  const hair = hairOf(look, view, { drawn, rest, loops: loopsOf(look.body, true) }, worn, true)
  const open = (r: SilhouetteRing, i: number) => !side && (r.piece === PIECE.VOLUME || r.piece === PIECE.WRAP) && front[i].y > chin && front[i].y < HAIRLINE.y
  const rings = wearing(
    drawn.map((r, i) => (open(r, i) ? { ...r, depth: 0 } : r)), (r) => r.piece !== PIECE.FACE && worn(r.piece) && !(side && DEVICES.get(r.piece) === 'right'),
    (r, i) => (r.slot === SLOT.HAIR ? hair.paint(r, i) : { fill: null, gradient: null }), hair,
  )
  return { rings, gradients: hair.gradients, marks: [], mirrored: side }
}

/** Whether the second colour is only on ends that hang below the head's picture: long hair's, dipped, with no bun above it that is dipped too. */
export const endsBelowHead = (look: Look): boolean =>
  look.highlight === HIGHLIGHT.ends && highlightSeen(look) && lookWears(look, PIECE.LONG_HAIR) && !lookWears(look, PIECE.BUN)

// --- The picture in words -------------------------------------------------------------------------------------------

/** The eight natural hair colours and grey, in the palette's order (LOOK_PALETTE.hair, whose options carry only their swatch): a colour word and a shade. */
export const NATURAL_HAIR_NAMES: readonly string[] = Object.freeze(['black', 'very dark brown', 'dark brown', 'brown', 'auburn', 'blonde', 'light brown', 'ash grey', 'grey'])

/** The share of grey from which hair is said to be greying: the slider's step past the middle has a twentieth of it, the next one two fifths. */
const GREYING = 0.25
/** Styles whose name is the hair's length, and styles whose name is many (no article). The rest are one thing: a bob, a braided bun. */
const LENGTHS: ReadonlySet<string> = new Set(['short', 'long', 'layered'])
/** How each highlight is said, by its number (look.ts HIGHLIGHT), in its colour's name. */
const HIGHLIGHT_WORDS: Readonly<Record<number, (tone: string) => string>> = Object.freeze({
  [HIGHLIGHT.streaks]: (tone) => `${tone} streaks`, [HIGHLIGHT.wideStreaks]: (tone) => `wide ${tone} streaks`, [HIGHLIGHT.frontPieces]: (tone) => `${tone} front pieces`,
  [HIGHLIGHT.split]: (tone) => `the left half in ${tone}`, [HIGHLIGHT.crown]: (tone) => `${tone} at the crown`, [HIGHLIGHT.ends]: (tone) => `dipped ${tone} ends`,
})
const MANY = /(cornrows|braids|locs|twists|waves)$/

/** How each place reads after the thing that is there (WARDROBE's option names in a sentence). */
const PLACE_WORDS: Readonly<Record<string, string>> = Object.freeze({
  'left upper lip': 'above the lip on the left', 'right upper lip': 'above the lip on the right', 'left cheekbone': 'on the left cheekbone', 'right cheekbone': 'on the right cheekbone',
  'left cheek': 'on the left cheek', 'right cheek': 'on the right cheek', chin: 'on the chin', 'left brow': 'through the left brow', 'right brow': 'through the right brow',
  'right forehead': 'on the right of the forehead', 'nose bridge': 'across the bridge of the nose', 'upper lip': 'above the lip', 'left jaw': 'on the left of the jaw',
})
const BLUSH_WORDS: readonly string[] = Object.freeze(['on the apples of the cheeks', 'along the cheekbones', 'across the nose and cheeks'])
const HEARING_WORDS: Readonly<Record<number, string>> = Object.freeze({
  [HEARING.aids]: 'hearing aids', [HEARING.implant]: 'a cochlear implant on the right', [HEARING.implants]: 'cochlear implants', [HEARING.implantAndAid]: 'a cochlear implant on the right and a hearing aid on the left',
})
const HEADPHONE_WORDS: readonly string[] = Object.freeze(['', 'over-ear headphones', 'on-ear headphones', 'earbuds'])

const a = (words: string): string => `${/^[aeiou]/.test(words) ? 'an' : 'a'} ${words}`
/** The parts as a list in words. A last part with an "and" of its own ("a brown right eye and a blue left eye") closes it without another. */
const listed = (parts: readonly string[]): string => {
  const last = parts[parts.length - 1]
  return parts.length < 2 ? last : `${parts.slice(0, -1).join(', ')}${last.includes(' and ') ? ',' : ' and'} ${last}`
}

/**
 * The head's hair and what is over it: "short copper hair with wide violet streaks", "long black hair under a beanie",
 * "a hijab over the hair", "a bald head". A kippah is paint on the crown, which the picture leaves to the street (streetWords).
 */
function hairWords(look: Look): string {
  const over = look.headwear === HEADWEAR.none || look.headwear === HEADWEAR.kippah ? null : a(WARDROBE.headwear[look.headwear])
  const style = HAIR_STYLES[look.hairStyle]
  if (over !== null && headwearCovers(look.headwear) === 'all') return style.pieces.length === 0 ? over : `${over} over the hair`
  const under = over === null ? '' : ` under ${over}`
  if (style.pieces.length === 0) return `a bald head${under}`
  /** A hair colour's name, as the age leaves it: natural hair greys, and is grey at the last. */
  const tone = (i: number): string => {
    const name = NATURAL_HAIR_NAMES[i] ?? lookOptions(look.body as LookBody, 'hairColour')[i].name, greyed = i < DYE_FROM ? greyedBy(look.age) : 0
    return greyed === 1 ? 'grey' : greyed > GREYING && !name.endsWith('grey') ? `greying ${name}` : name
  }
  const colour = tone(look.hairColour)
  let words = style.name === 'half up' ? `half up ${colour} hair` : LENGTHS.has(style.name) ? `${style.name} ${colour} hair`
    : style.name === 'bun with fade' ? a(`${colour} bun with a fade`) : MANY.test(style.name) ? style.name.replace(/^(short |long )?/, `$1${colour} `) : a(`${colour} ${style.name}`)
  // The second colour, where it can be seen: a cap over the crown hides the hair's own, and a crop has no ends to dip.
  if (highlightSeen(look)) words += `${words.includes(' with ') ? ' and' : ' with'} ${HIGHLIGHT_WORDS[look.highlight](tone(look.highlightColour))}`
  return words + under
}

const sentence = (parts: readonly string[]): string => {
  const words = listed(parts)
  return `${words[0].toUpperCase()}${words.slice(1)}.`
}
/** What is worn on the head that the street paints and neither picture draws, as a second sentence, or nothing: " On the street also a kippah and a full beard." */
function streetWords(look: Look): string {
  const parts: string[] = []
  if (look.headwear === HEADWEAR.kippah) parts.push(a(WARDROBE.headwear[HEADWEAR.kippah]))
  if (look.facialHair !== FACIAL_HAIR.none && look.facialHair !== FACIAL_HAIR.longBeard) parts.push(look.facialHair === FACIAL_HAIR.stubble ? WARDROBE.facialHair[look.facialHair] : a(WARDROBE.facialHair[look.facialHair]))
  return parts.length === 0 ? '' : ` On the street also ${listed(parts)}.`
}
/** The device on one ear in words, or null: the implant is the right ear's where there is one of each (look.ts HEARING). */
function deviceOn(look: Look, side: FaceSide): string | null {
  switch (look.hearing) {
    case HEARING.aids: return 'a hearing aid'
    case HEARING.implants: return 'a cochlear implant'
    case HEARING.implant: return side === 'right' ? 'a cochlear implant' : null
    case HEARING.implantAndAid: return side === 'right' ? 'a cochlear implant' : 'a hearing aid'
    default: return null
  }
}

/**
 * The profile's picture in one plain sentence: the hair, the glasses, and what is on that ear and that side of the nose.
 * The eyes, the makeup and the marks are the front view's to say, as they are its to draw (sideMarks).
 */
export function describeProfile(look: Look, side: FaceSide = 'left'): string {
  const metal = lookOptions(look.body as LookBody, 'studMetal')[look.studMetal].name
  const bit = side === 'left' ? EAR_STUDS.left : EAR_STUDS.right
  const parts: string[] = [hairWords(look)]
  if (look.facialHair === FACIAL_HAIR.longBeard) parts.push(a(WARDROBE.facialHair[look.facialHair]))
  if (look.eyewear !== 0) parts.push('glasses')
  if ((look.earStuds & bit) !== 0 && studsSeen(look)) parts.push(`${a(metal)} stud in the ear`)
  if ((look.noseStud & bit) !== 0) parts.push(`${a(metal)} stud on the nose`)
  const device = earsSeen(look) ? deviceOn(look, side) : null
  if (device !== null) parts.push(device)
  if (look.headphones !== HEADPHONES.none) parts.push(HEADPHONE_WORDS[look.headphones])
  return sentence(parts)
}

/**
 * The face's picture in one plain sentence, for its text alternative: the hair, the eyes, the makeup, the marks and what
 * is worn on the face, each by its option's name and only where one is chosen. Left and right are the person's own. What
 * the picture cannot draw and the street does (a kippah, a beard short of a long one) is said apart, in a second.
 */
export function describeFace(look: Look): string {
  const option = (slot: LookSlot): string => lookOptions(look.body as LookBody, slot, look.layer)[look[slot]].name
  const parts: string[] = [hairWords(look)]
  if (look.facialHair === FACIAL_HAIR.longBeard) parts.push(a(option('facialHair')))

  // The left eye follows the right unless it has a colour of its own; an eye the street colours is not named.
  const right = look.iris === 0 ? null : option('iris')
  const left = look.irisLeft === 0 ? right : option('irisLeft')
  if (left !== null && left === right) parts.push(`${left} eyes`)
  else if (left !== null) parts.push(`${right === null ? '' : `${a(right)} right eye and `}${a(left)} left eye`)
  if (look.eyewear !== 0) parts.push(option('eyewear'))

  const shade = option('eyeShade')
  // A line is black unless it is said not to be.
  const inShade = look.eyeShade === 0 ? '' : ` in ${shade}`
  if (look.eyeMakeup === EYE_MAKEUP.wash) parts.push(`a soft wash of ${shade} over the eyelids`)
  else if (look.eyeMakeup === EYE_MAKEUP.smoky) parts.push(`smoky eye makeup in ${shade}`)
  else if (look.eyeMakeup === EYE_MAKEUP.line || look.eyeMakeup === EYE_MAKEUP.wing) parts.push(`${a(option('eyeMakeup'))}${inShade}`)
  if (look.blush !== 0) parts.push(`${option('blush')} blush ${BLUSH_WORDS[look.blushPlace]}`)
  const finish = look.lipFinish === LIP_FINISH.matte ? 'matte ' : look.lipFinish === LIP_FINISH.gloss ? 'glossy ' : ''
  if (look.lipColour !== 0 || finish !== '') parts.push(`${finish}${look.lipColour === 0 ? '' : `${option('lipColour')} `}lips`)

  if (look.mole !== 0) parts.push(`a mole ${PLACE_WORDS[option('mole')]}`)
  if (look.scar !== 0) parts.push(`a scar ${PLACE_WORDS[option('scar')]}`)
  if (look.birthmark !== 0) parts.push(`${a(option('birthmarkTone'))} birthmark ${option('birthmark') === 'left brow' ? 'by the left brow' : PLACE_WORDS[option('birthmark')]}`)

  const metal = option('studMetal')
  // What is on an ear is said only where the ear is out.
  if (look.earStuds !== EAR_STUDS.none && studsSeen(look)) parts.push(look.earStuds === EAR_STUDS.both ? `${metal} studs in both ears` : `${a(metal)} stud in the ${option('earStuds')} ear`)
  if (look.noseStud !== NOSE_STUD.none) parts.push(`${a(metal)} stud on the ${option('noseStud')} of the nose`)
  if (look.hearing !== HEARING.none && earsSeen(look)) parts.push(HEARING_WORDS[look.hearing])
  if (look.headphones !== HEADPHONES.none) parts.push(HEADPHONE_WORDS[look.headphones])

  return `${sentence(parts)}${streetWords(look)}`
}
