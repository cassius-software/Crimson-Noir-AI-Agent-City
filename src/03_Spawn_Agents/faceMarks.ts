// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is where on a face the wardrobe's marks and makeup go, as numbers: the frame they are
 * measured in, a mole's seven places, a scar's eight lines, a birthmark's five patches and four tones, the three
 * places blush sits, the four eye-makeup shapes, where an ear stud and a nose stud sit, and how each tints the
 * wearer's own skin. The crowd's fragment stage (crowdFace.ts) builds its WGSL from these, and the card's face view
 * (07_Execute_Actions/Customizer.tsx) draws its small picture from the same ones, so what the card shows is where the
 * city paints it. Pure data and arithmetic: no three, no DOM.
 *
 * The places keep to rules the tests hold (crowdFace.test.ts): nothing at the centre of the forehead (a dot or a line
 * there is a mark of faith for many people, not a mole to hand out), nothing under an eye (a mark there reads as a
 * teardrop), a scar is one healed line on a place the face is commonly cut by accident (a brow, the forehead, the
 * bridge of the nose, a cheek, the lip, the chin), paler or darker than the skin and never red, never below the jaw;
 * every tint is a function of the wearer's own skin, so a mark shows on the lightest tone and the deepest alike.
 * What breaks if it is removed? The shader and the card each keep their own copy of the places, and the first edit
 * to one of them moves a mole on the street and not on the card.
 */

/**
 * The frame every place below is written in: the origin midway between the eyes at their height on the rest head
 * (humanoid.ts: the eyes are laid at x = ±0.0315 m, y = 1.681 m), the unit `u` the distance between the eyes' centres,
 * +x toward the person's own left and +y up. `eye` is the eye white's half-width and half-height in units.
 */
export const FACE_FRAME = Object.freeze({ y: 1.681, u: 0.063, eye: Object.freeze({ x: 0.5, a: 0.206, b: 0.087 }) })

/** A place in the frame's units, as [x, y]. */
export type FacePoint = readonly [x: number, y: number]

/** A frame place as rest metres [x, y] (the shader's positionGeometry). */
export const restOf = (p: FacePoint): [number, number] => [p[0] * FACE_FRAME.u, FACE_FRAME.y + p[1] * FACE_FRAME.u]

/** Luminance weights of linear RGB (Rec. 709), as the shader's dot. */
export const LUMA: readonly [number, number, number] = Object.freeze([0.2126, 0.7152, 0.0722] as [number, number, number])

/**
 * A tint of the wearer's own skin: `pow(skin, power) × gain` per channel in linear RGB, capped at 1. A power above 1
 * darkens deep skin less than a plain multiply would in proportion, so the mark keeps its contrast down the scale.
 */
export interface SkinTint {
  readonly power: number
  readonly gain: readonly [number, number, number]
}
const tint = (power: number, r: number, g: number, b: number): SkinTint => Object.freeze({ power, gain: Object.freeze([r, g, b] as [number, number, number]) })

/**
 * A mole (look.ts WARDROBE.mole, option n is MOLE_SPOTS[n - 1]): one round dot MOLE_RADIUS across its half, on the
 * upper lip either side, a cheek, a cheekbone (out past the eye's corner, well below it) or beside the chin's centre.
 * Common moles are under 6 mm across; this one is 4.4 mm.
 */
export const MOLE_SPOTS: readonly FacePoint[] = Object.freeze([
  [0.24, -0.98], [-0.24, -0.98], [0.56, -0.76], [-0.56, -0.76], [0.92, -0.4], [-0.92, -0.4], [0.2, -1.46],
] as FacePoint[])
export const MOLE_RADIUS = 0.035
export const MOLE_TINT: SkinTint = tint(1.8, 0.19, 0.141, 0.11)
/** How far a mole covers the skin at its centre. */
export const MOLE_COVER = 0.95

/**
 * A scar (WARDROBE.scar, option n is SCAR_LINES[n - 1]): one straight healed line, given by its centre, its length
 * and its tilt from the horizontal in degrees (anticlockwise as seen facing the person's frame). Through the left
 * brow and the right (the brow's hair is parted along it), across the right of the forehead, across the bridge of
 * the nose, down the left cheek and the right (the upper end toward the nose), on the upper lip beside the centre and
 * across the chin: places a face is commonly cut by accident. Which eight, and how long each line is, is judgement.
 */
export interface ScarLine { readonly at: FacePoint; readonly length: number; readonly tilt: number }
export const SCAR_LINES: readonly ScarLine[] = Object.freeze(([
  { at: [0.62, 0.33], length: 0.24, tilt: 75 },
  { at: [-0.62, 0.33], length: 0.24, tilt: 105 },
  { at: [-0.42, 0.7], length: 0.34, tilt: 8 },
  { at: [0, -0.3], length: 0.2, tilt: 0 },
  { at: [0.86, -0.57], length: 0.36, tilt: 120 },
  { at: [-0.86, -0.57], length: 0.36, tilt: 60 },
  { at: [0.13, -1.01], length: 0.13, tilt: 80 },
  { at: [-0.1, -1.5], length: 0.24, tilt: 5 },
] as ScarLine[]).map((s) => Object.freeze(s)))
/** A scar's half-width at its middle (2.5 mm across); it narrows to SCAR_TAPER of that at each end. */
export const SCAR_HALF_WIDTH = 0.02
export const SCAR_TAPER = 0.4
/** The scar's options (1-based) that run through a brow: the brow's hair is parted along them. */
export const SCAR_BROWS: readonly number[] = Object.freeze([1, 2])
/**
 * A healed scar's two tones, neither red. The darker is a browner line, a tint of the skin. The lighter is the skin
 * taken toward a pale one (`toward`, linear) by `base + range × its luminance`: a small step on deep skin, where a
 * little light is a wide difference, and most of the way on the palest, where only a near-white line still reads as
 * lighter. By the skin (look.ts SCAR_TONE.bySkin) it is the darker where the skin's luminance is above SCAR_SPLIT and
 * the lighter below: the one that shows there (scars heal both ways on every skin, so both can be chosen on any). The
 * skin asked is the person's own, before a freckle, a patch or a birthmark: a scar is one tone along its length.
 */
export const SCAR_DARKER: SkinTint = tint(1.26, 1, 0.9, 0.84)
export const SCAR_LIGHTER = Object.freeze({ toward: Object.freeze([0.98, 0.96, 0.95] as [number, number, number]), base: 0.04, range: 0.7 })
export const SCAR_SPLIT = 0.35
export const SCAR_COVER = 0.85

/**
 * A birthmark's patch (WARDROBE.birthmark, option n is BIRTHMARKS[n - 1]): an oval by its centre, its two half-axes
 * and its tilt in degrees, its edge waved by `ragged` (0 a clean oval). On the left cheek (a broad patch), the right
 * cheek (a small round one), along the left of the jaw, on the right of the forehead and round the outer end of the
 * left brow. One side of the face each, as such patches keep to.
 */
export interface BirthPatch { readonly at: FacePoint; readonly a: number; readonly b: number; readonly tilt: number; readonly ragged: number }
export const BIRTHMARKS: readonly BirthPatch[] = Object.freeze(([
  { at: [0.72, -0.62], a: 0.3, b: 0.24, tilt: 20, ragged: 0.16 },
  { at: [-0.64, -0.8], a: 0.11, b: 0.1, tilt: 0, ragged: 0.05 },
  { at: [0.62, -1.2], a: 0.22, b: 0.11, tilt: 35, ragged: 0.1 },
  { at: [-0.52, 0.55], a: 0.16, b: 0.09, tilt: -10, ragged: 0.1 },
  { at: [0.94, 0.28], a: 0.22, b: 0.18, tilt: 0, ragged: 0.16 },
] as BirthPatch[]).map((s) => Object.freeze(s)))
/** The four tones (look.ts BIRTHMARK_TONE order: brown, wine, grey, dark), each a tint of the wearer's skin. */
export const BIRTHMARK_TINTS: readonly SkinTint[] = Object.freeze([
  tint(1.34, 0.98, 0.862, 0.725), tint(1.5, 1.15, 0.667, 0.92), tint(1.24, 0.768, 0.845, 0.96), tint(1.6, 0.47, 0.376, 0.301),
])
export const BIRTHMARK_COVER = 0.85
/** How much of a patch's radius its soft edge takes. */
export const BIRTHMARK_EDGE = 0.24
/**
 * The waves that make a patch's outline its own: two sines over the face's frame, as [x, y] frequencies, each adding
 * up to half of `ragged` to the oval's measure. Slow ones (about three lobes round the broadest patch), so the edge
 * wanders as a birthmark's does and never reads as a cut-out star or flower.
 */
export const BIRTHMARK_WAVES: readonly (readonly [number, number])[] = Object.freeze([[13, 8], [-9, 17]] as [number, number][])

/**
 * Blush (look.ts BLUSH_PLACE order), on both cheeks alike (the places are given for the left; the right mirrors):
 * the apple of the cheek and a sweep along the cheekbone as ovals (centre, half-axes, tilt), and a band across the
 * nose and both cheeks (its centre height, its half-height, how far out it reaches and how soon it fades there).
 */
export const BLUSH_PLACES = Object.freeze({
  apple: Object.freeze({ at: [0.62, -0.62] as FacePoint, a: 0.34, b: 0.3, tilt: 0 }),
  cheekbone: Object.freeze({ at: [0.82, -0.44] as FacePoint, a: 0.4, b: 0.15, tilt: 25 }),
  across: Object.freeze({ y: -0.5, half: 0.24, reach: 1, fade: 0.3 }),
})
/**
 * How strongly blush sits: its pigment is first dimmed to at most twice the skin's own luminance (a pale pink on deep
 * skin would otherwise read as chalk), then laid at `base + range × (1 - sqrt(luminance))`: a little stronger on
 * deep skin, where the same pigment shows less.
 */
export const BLUSH_STRENGTH = Object.freeze({ base: 0.27, range: 0.15, lift: 2 })

/**
 * Eye makeup (look.ts EYE_MAKEUP order after none), measured from an eye's centre with +x toward its outer corner:
 * a soft wash over the lid (an oval; stronger on deep skin, base + range × (1 - sqrt(luminance))), a line along the
 * upper lashes (its thickness outside the eye white's edge), that line with a wing drawn out from the outer corner
 * (a stroke from `from` to `to`, tapering to nothing), and a smoky surround (a halo that holds near the eye and is
 * gone at `reach`, by 1 - the square of the way there; the lower half at `lower` of the upper). The line is on the
 * upper half alone: it fades in over `rise` about the eye's level, as the smoky surround's upper strength does.
 */
export const EYE_PAINT = Object.freeze({
  wash: Object.freeze({ at: [0.012, 0.15] as FacePoint, a: 0.26, b: 0.095, edge: 0.35, base: 0.55, range: 0.2 }),
  line: Object.freeze({ thickness: 0.034, cover: 0.95, rise: 0.03 }),
  wing: Object.freeze({ from: [0.185, 0.004] as FacePoint, to: [0.345, 0.095] as FacePoint, thickness: 0.044 }),
  smoky: Object.freeze({ reach: 0.11, lower: 0.6, cover: 0.8, rise: 0.04 }),
})

/**
 * The studs, in rest metres (not frame units: an ear is off the face's plane). An ear stud is a small ball on the
 * lobe, seen from the side: on the ear's own skin, which lies outside `x`, a disc of radius `r` about (y, z); the
 * other ear's is its mirror. A nose stud is a dot on the side of the nostril: the nose's own skin within `r` of the
 * point (x, y, z), mirrored for the other side. STUD_METALNESS is short of 1 so the metal's own colour still reads
 * under the street's flat light.
 */
export const STUDS = Object.freeze({
  ear: Object.freeze({ x: 0.104, y: 1.661, z: 0.0005, r: 0.0032 }),
  nose: Object.freeze({ x: 0.0099, y: 1.634, z: 0.1149, r: 0.0022 }),
})
export const STUD_METALNESS = 0.9

/**
 * Whatever is on the face (a stud, a mole, a birthmark, blush, the paint on a lid) is drawn no smaller than this share of
 * a pixel across its half, dimmed by as much as that enlarges it: far off it is a faint tint or glint that holds steady,
 * and not a dot that comes and goes as the person walks between two pixels.
 */
export const MARK_PIXELS = 0.75

/** A hanging piece's own centre line, top to bottom: at a height (m), how far behind the rest origin its centre is, and how many times wider than deep it is there. */
export type HangRow = readonly [y: number, behind: number, wide: number]
const hang = (rows: HangRow[]): readonly HangRow[] => Object.freeze(rows.map((r) => Object.freeze(r)))
/**
 * The hair's second colour (look.ts HIGHLIGHT), from the rest position: the head's axis is `axisZ` behind the rest
 * origin, and an angle round it is 0 at the front and positive toward the person's own left. A piece that hangs or
 * stands away from the head has its own axis (`hang`, humanoid.ts's rings: the long hair and the bob drift back as they
 * fall, a tail is a hand's breadth behind), so a stripe runs straight down it as a lock does. Streaks are `count`
 * stripes round the head, each `half` of a stripe's spacing wide at its half on average (one stripe to the next the
 * width varies from `least` of that to `least + spread`, by a hash of its number and `salt`, chosen so the widths average
 * out to the half and the two sides of the head carry alike), and where a pixel grows past a stripe they fade to their
 * average, so nothing shimmers far off; `streakCover` leaves a little of the hair's own colour in each. The front pieces
 * lie between two angles either side of the face (`from` to `to`, radians, with soft edges `edgeIn` and `edgeOut`), on
 * down the front of the long hair. Below the hairline the front edge of the head's own hair and of a bob is beside the
 * face, over a radian round, so there the pieces widen by `fall.by` as they fall from the height `fall.top` over
 * `fall.over` (m): one lock from the parting past the temple to the jaw. The crown is the hair above `from` (m), full
 * `span` higher (a full rounded style's from `volumeFrom`). Dipped ends colour a length piece below `top`, full `span`
 * lower; a bun is dipped whole, and a bob over long hair (a layered cut) not at all: the ends are the long hair's.
 */
export const HIGHLIGHT_PAINT = Object.freeze({
  axisZ: -0.015,
  streaks: Object.freeze({ count: 22, half: 0.15 }),
  wideStreaks: Object.freeze({ count: 10, half: 0.22 }),
  vary: Object.freeze({ least: 0.4, spread: 1.2, salt: 48 }),
  streakCover: 0.85,
  frontPieces: Object.freeze({ from: 0.15, to: 0.95, edgeIn: 0.08, edgeOut: 0.12, fall: Object.freeze({ top: 1.72, over: 0.06, by: 0.7 }) }),
  crown: Object.freeze({ from: 1.728, volumeFrom: 1.79, span: 0.035 }),
  hang: Object.freeze({
    longHair: hang([[1.66, 0.075, 2], [1.56, 0.1, 2.2], [1.44, 0.15, 2.667], [1.33, 0.158, 2.875]]),
    bob: hang([[1.71, 0.012, 1], [1.65, 0.03, 1], [1.6, 0.04, 1], [1.58, 0.05, 1]]),
    ponytail: hang([[1.7, 0.108, 1], [1.62, 0.13, 1], [1.52, 0.135, 1], [1.42, 0.15, 1]]),
    bun: hang([[1.705, 0.118, 1]]),
  }),
  ends: Object.freeze({ longHair: Object.freeze({ top: 1.56, span: 0.1 }), bob: Object.freeze({ top: 1.64, span: 0.05 }), ponytail: Object.freeze({ top: 1.63, span: 0.08 }) }),
})

/** A hanging piece's centre line at a height: straight between its rows and held past its ends. */
export function hangAt(rows: readonly HangRow[], y: number): readonly [behind: number, wide: number] {
  let [, behind, wide] = rows[0]
  for (let i = 1; i < rows.length; i++) {
    const [y0, b0, w0] = rows[i - 1], [y1, b1, w1] = rows[i]
    const t = Math.min(1, Math.max(0, (y0 - y) / (y0 - y1)))
    behind += (b1 - b0) * t
    wide += (w1 - w0) * t
  }
  return [behind, wide]
}

// --- The same arithmetic on the CPU, for the card's picture -------------------------------------------------------

const srgbToLinear = (c: number): number => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
const linearToSrgb = (c: number): number => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055)
/** An sRGB swatch (0xrrggbb) as linear RGB, 0..1. */
export const linearOf = (hex: number): [number, number, number] => [srgbToLinear(((hex >> 16) & 255) / 255), srgbToLinear(((hex >> 8) & 255) / 255), srgbToLinear((hex & 255) / 255)]
/** Linear RGB as the nearest sRGB swatch. */
export const swatchOf = (rgb: readonly number[]): number => {
  const c = (v: number) => Math.round(Math.min(1, Math.max(0, linearToSrgb(Math.min(1, Math.max(0, v))))) * 255)
  return (c(rgb[0]) << 16) | (c(rgb[1]) << 8) | c(rgb[2])
}
/** The luminance of linear RGB. */
export const lumaOf = (rgb: readonly number[]): number => rgb[0] * LUMA[0] + rgb[1] * LUMA[1] + rgb[2] * LUMA[2]
/** A tint of linear skin, as the shader computes it. */
export const tintOf = (skin: readonly number[], t: SkinTint): [number, number, number] => [0, 1, 2].map((i) => Math.min(1, Math.max(0, skin[i]) ** t.power * t.gain[i])) as [number, number, number]
/** A mix of two linear colours. */
export const mixOf = (a: readonly number[], b: readonly number[], k: number): [number, number, number] => [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * k) as [number, number, number]

/**
 * The scar's colour on a skin swatch, for a tone (look.ts SCAR_TONE: 0 by the skin, 1 lighter, 2 darker). `plainHex` is
 * the person's own skin where a birthmark is under the line: by the skin, it is that one the tone goes by.
 */
export function scarSwatch(skinHex: number, tone: number, plainHex = skinHex): number {
  const skin = linearOf(skinHex)
  const darker = tone === 2 || (tone === 0 && lumaOf(linearOf(plainHex)) > SCAR_SPLIT)
  return swatchOf(mixOf(skin, darker ? tintOf(skin, SCAR_DARKER) : mixOf(skin, SCAR_LIGHTER.toward, SCAR_LIGHTER.base + SCAR_LIGHTER.range * lumaOf(skin)), SCAR_COVER))
}
/** A mole's colour on a skin swatch. */
export const moleSwatch = (skinHex: number): number => swatchOf(mixOf(linearOf(skinHex), tintOf(linearOf(skinHex), MOLE_TINT), MOLE_COVER))
/** A birthmark's colour on a skin swatch, for a tone (look.ts BIRTHMARK_TONE). */
export const birthmarkSwatch = (skinHex: number, tone: number): number =>
  swatchOf(mixOf(linearOf(skinHex), tintOf(linearOf(skinHex), BIRTHMARK_TINTS[Math.min(BIRTHMARK_TINTS.length - 1, Math.max(0, tone))]), BIRTHMARK_COVER))
/** How much of a skin swatch blush covers at its strongest point, 0..1. */
export const blushCover = (skinHex: number): number => BLUSH_STRENGTH.base + BLUSH_STRENGTH.range * (1 - Math.sqrt(lumaOf(linearOf(skinHex))))
/** Blush on a skin swatch: the colour it reaches at its strongest point, or at `share` of that. */
export function blushSwatch(skinHex: number, blushHex: number, share = 1): number {
  const skin = linearOf(skinHex), pigment = linearOf(blushHex)
  const dim = Math.min(1, (BLUSH_STRENGTH.lift * lumaOf(skin)) / Math.max(lumaOf(pigment), 1e-4))
  return swatchOf(mixOf(skin, pigment.map((v) => v * dim), blushCover(skinHex) * share))
}
/** A lip colour over the lip's own tone (the skin by the shader's lip factors), at a finish's cover (look.ts LIP_FINISH_COVER). */
export function lipSwatch(skinHex: number, lipHex: number, cover: number): number {
  const skin = linearOf(skinHex)
  return swatchOf(mixOf([skin[0] * LIP_BARE[0], skin[1] * LIP_BARE[1], skin[2] * LIP_BARE[2]], linearOf(lipHex), cover))
}
/** The bare lip: the skin's linear colour by these factors (crowd.ts). */
export const LIP_BARE: readonly [number, number, number] = Object.freeze([0.82, 0.55, 0.55] as [number, number, number])
