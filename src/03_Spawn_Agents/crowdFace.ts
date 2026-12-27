// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the face's marks and makeup and the hair's second colour on the GPU: the WGSL the
 * crowd's fragment stage (crowd.ts) runs for a person who wears a chosen look. faceSkin() paints, on the head's skin
 * and in this order, a birthmark, a scar, a mole, blush, the eye makeup and the studs, each where faceMarks.ts puts
 * it and each a tint of the wearer's own skin or one of the look's pigments (look.ts LOOK_FIELD's words 9 and 10);
 * faceScar() is the scar alone, which the brow's hair reads too, so a scar through a brow parts it; faceHair() mixes
 * a second colour into the hair by the highlight's pattern, for the near body and the far one alike. Everything is
 * drawn from the rest position, so a mark keeps its place as the head turns and as the face sliders reshape it, with
 * no texture, no sampler and no uniform of its own. The text is built at load from faceMarks.ts's numbers and
 * look.ts's fields, so the shader, the card's picture and the tests read one set; the comments live here beside the
 * WGSL they describe, and the text itself is squeezed of spare whitespace once, at load.
 *
 * A person of the street wears none of it: both words are zero for anyone without a chosen look, and faceSkin
 * returns the skin as it came on its first line.
 * What breaks if it is removed? The wardrobe's marks, makeup, studs and highlights are rows on a card that change
 * nothing on the body.
 */
import { wgslFn } from 'three/tsl'
import { crowdHash } from './crowdBody.ts'
import {
  BIRTHMARKS, BIRTHMARK_COVER, BIRTHMARK_EDGE, BIRTHMARK_TINTS, BIRTHMARK_WAVES, BLUSH_PLACES, BLUSH_STRENGTH, EYE_PAINT, FACE_FRAME, HIGHLIGHT_PAINT, LUMA, MARK_PIXELS,
  MOLE_COVER, MOLE_RADIUS, MOLE_SPOTS, MOLE_TINT, SCAR_COVER, SCAR_DARKER, SCAR_HALF_WIDTH, SCAR_LIGHTER, SCAR_LINES, SCAR_SPLIT, SCAR_TAPER, STUDS,
  type HangRow, type SkinTint,
} from './faceMarks.ts'
import { BONE, PIECE, SLOT } from './humanoid.ts'
import { BLUSH_PLACE, EYE_MAKEUP, HIGHLIGHT, LOOK_FIELD, SCAR_TONE } from './look.ts'

/**
 * A computed number as the shortest WGSL f32 literal that reads back as the same f32 (a cosine is seventeen digits in
 * a double; its literal is seven or eight).
 */
const lit = (n: number): string => {
  if (Number.isInteger(n)) return `${n}.0`
  for (let p = 1; p <= 17; p++) {
    const s = String(Number(n.toPrecision(p)))
    if (Math.fround(Number(s)) === Math.fround(n)) return s.includes('.') || s.includes('e') ? s : `${s}.0`
  }
  return `${n}`
}
const vec = (...n: number[]): string => `vec${n.length}f(${n.map(lit).join(', ')})`
/** `- n` as WGSL, for a number that may be negative (the squeeze closes `- -n` into a decrement). */
const less = (n: number): string => (n < 0 ? `+ ${lit(-n)}` : `- ${lit(n)}`)
const rad = (degrees: number): number => (degrees * Math.PI) / 180
/** A field of a genome word as WGSL: `(w >> shift) & mask`. */
const field = (word: string, [, shift, width]: readonly [number, number, number]): string => `((${word} >> ${shift}u) & ${(1 << width) - 1}u)`
/** A tint as (gain, power). */
const tintOf = (t: SkinTint): string => vec(...t.gain, t.power)

const { u: U, y: Y, eye: EYE } = FACE_FRAME

/**
 * An oval (its half-axes `ab`, turned by the angle whose cosine and sine are `cs`) as a pixel `pq` wide sees it at `d`
 * from its centre: (how far out that is in the oval's own measure, 1 on its edge; how much the oval is dimmed; how wide
 * the pixel is in the same measure). No smaller than MARK_PIXELS of the pixel, and dimmed by as much as that enlarges it.
 */
const FACE_SPOT = `
fn faceSpot(d: vec2f, ab: vec2f, cs: vec2f, pq: f32) -> vec3f {
  let r = max(ab, vec2f(${lit(MARK_PIXELS)} * pq));
  return vec3f(length(vec2f(d.x * cs.x + d.y * cs.y, d.y * cs.x - d.x * cs.y) / r), ab.x * ab.y / (r.x * r.y), pq / min(r.x, r.y));
}`
/** The share of a patch at faceSpot's `o`, its edge `soft` of its radius and never harder than the pixel; `wave` moves the edge in and out. */
const patch = (soft: number, o = 'o', wave = ''): string => `clamp((${lit(1 - soft / 2)} - ${o}.x${wave}) / max(${lit(soft)}, ${o}.z) + 0.5, 0.0, 1.0) * ${o}.y`

/**
 * How much of a pixel `pq` wide a stroke covers at `q`: the stroke runs from `a - h` to `a + h` with round ends, and
 * its half-width is `w.x` at the first end, `w.y` at the middle and `w.z` at the last. A box filter across the
 * stroke, so a line thinner than a pixel dims instead of breaking up; the filter runs half a pixel past each end as
 * well, so a stroke short beside the pixel is dimmed by as much as that adds to it.
 */
const FACE_LINE = `
fn faceLine(q: vec2f, a: vec2f, h: vec2f, w: vec3f, pq: f32) -> f32 {
  let d = q - a;
  let t = clamp(dot(d, h) / dot(h, h), -1.0, 1.0);
  let hw = mix(w.y, select(w.x, w.z, t > 0.0), abs(t));
  let e = length(d - h * t);
  let past = (w.x + w.z) / (w.x + 2.0 * w.y + w.z) * max(pq - 2.0 * w.y, 0.0) * ${lit(Math.PI / 4)} / length(h);
  return (clamp((hw - e) / pq + 0.5, 0.0, 1.0) - clamp(0.5 - (hw + e) / pq, 0.0, 1.0)) / (1.0 + past);
}`

/**
 * A tint of the skin (faceMarks.ts SkinTint as (gain, power)): the skin to the power, by the gain, capped at white.
 * One channel at a time: wgslHost.ts, which the tests run this text through, raises scalars alone.
 */
const FACE_TINT = `
fn faceTint(skin: vec3f, g: vec4f) -> vec3f {
  return min(vec3f(pow(max(skin.x, 0.0), g.w), pow(max(skin.y, 0.0), g.w), pow(max(skin.z, 0.0), g.w)) * g.xyz, vec3f(1.0));
}`

/**
 * The scar (the marks word's scar and its tone): the healed line's colour over the skin, and how much of this
 * fragment it covers. Each line is its centre and half its length as a vector, in the face's frame; none is drawn on
 * the back of the head. By the skin, a scar is the darker tint on a person whose skin is lighter than SCAR_SPLIT and
 * the lighter below: `plain` is the luminance of their skin with nothing on it, so one freckle or a birthmark under
 * the line does not turn a piece of it the other way.
 */
const FACE_SCAR = `
fn faceScar(skin: vec3f, rest: vec3f, w10: u32, px: f32, plain: f32) -> vec4f {
  let n = ${field('w10', LOOK_FIELD.scar)};
  if (n == 0u || n > ${SCAR_LINES.length}u || rest.z < 0.0) { return vec4f(skin, 0.0); }
  var sc = array<vec4f, ${SCAR_LINES.length}>(${SCAR_LINES.map((s) => vec(s.at[0], s.at[1], (s.length / 2) * Math.cos(rad(s.tilt)), (s.length / 2) * Math.sin(rad(s.tilt)))).join(', ')});
  let s = sc[n - 1u];
  let tone = ${field('w10', LOOK_FIELD.scarTone)};
  let ys = dot(skin, ${vec(...LUMA)});
  let dk = tone == ${SCAR_TONE.darker}u || (tone == ${SCAR_TONE.bySkin}u && plain > ${lit(SCAR_SPLIT)});
  let tint = select(mix(skin, ${vec(...SCAR_LIGHTER.toward)}, ${lit(SCAR_LIGHTER.base)} + ${lit(SCAR_LIGHTER.range)} * ys), faceTint(skin, ${tintOf(SCAR_DARKER)}), dk);
  return vec4f(mix(skin, tint, ${lit(SCAR_COVER)}), faceLine((rest.xy - ${vec(0, Y)}) / ${lit(U)}, s.xy, s.zw, ${vec(SCAR_HALF_WIDTH * SCAR_TAPER, SCAR_HALF_WIDTH, SCAR_HALF_WIDTH * SCAR_TAPER)}, px / ${lit(U)}));
}`

const { apple: APPLE, cheekbone: CHEEKBONE, across: ACROSS } = BLUSH_PLACES
const { wash: WASH, line: LINE, wing: WING, smoky: SMOKY } = EYE_PAINT
/** The eye white's edge, all the way round (Ramanujan's oval), in the face's units: what the paint outside it is measured against as it widens. */
const RIM = Math.PI * (3 * (EYE.a + EYE.b) - Math.sqrt((3 * EYE.a + EYE.b) * (EYE.a + 3 * EYE.b)))
const [LINE_RIM, SMOKY_RIM] = [(3 * RIM) / (2 * Math.PI), (4 * RIM) / (3 * Math.PI)]
const WING_MID = [(WING.from[0] + WING.to[0]) / 2, (WING.from[1] + WING.to[1]) / 2]
const WING_HALF = [(WING.to[0] - WING.from[0]) / 2, (WING.to[1] - WING.from[1]) / 2]

/**
 * The head's skin with a chosen look's marks and makeup: faceSkin(skin, rest, bone, slot, w9, w10, shift, blush,
 * shade, metal, px, plain) → (colour, how much of the fragment is a stud's metal). `shift` is how far the eyes' slider
 * has moved each eye outward (m): the eyes slide over the skull, so the paint round them follows. The brow's slider
 * moves the brow alone, over skin that stays (crowd.ts moves a scar's cut in it back to meet the line); every other
 * slider moves the skin the paint is on. `blush`, `shade` and `metal` are the look's pigments, read from the palette by
 * the caller; `px` is a pixel's width on the rest body and `plain` the luminance of the person's own unmarked skin.
 *
 * `q` is the fragment in the face's frame (faceMarks.ts FACE_FRAME) and `m` the same with the two sides folded onto
 * the person's left, for what is worn on both. Only the front of the head takes the marks and the makeup (they are
 * laid flat onto it from the front); the studs are on the ear's own skin and the nose's. Whatever a pixel is wide
 * beside is widened to it and dimmed in step (faceMarks.ts MARK_PIXELS): a patch, a mole, a cheek's blush and a stud
 * by their area, a line and the smoky surround along the eye's rim by the ring they grow into.
 */
const FACE_SKIN = `
fn faceSkin(skinIn: vec3f, rest: vec3f, bone: f32, slot: f32, w9: u32, w10: u32, shift: f32, blush: vec3f, shade: vec3f, metal: vec3f, px: f32, plain: f32) -> vec4f {
  if ((w9 | w10) == 0u || u32(slot + 0.5) != ${SLOT.SKIN}u || u32(bone + 0.5) != ${BONE.HEAD}u) { return vec4f(skinIn, 0.0); }
  var skin = skinIn;
  let lum = ${vec(...LUMA)};
  let q = (rest.xy - ${vec(0, Y)}) / ${lit(U)};
  let m = vec2f(abs(q.x), q.y);
  let pq = px / ${lit(U)};
  if (rest.z > 0.0) {
    let b = ${field('w10', LOOK_FIELD.birthmark)};
    if (b > 0u && b <= ${BIRTHMARKS.length}u) {
      var bo = array<vec4f, ${BIRTHMARKS.length}>(${BIRTHMARKS.map((p) => vec(p.at[0], p.at[1], p.a, p.b)).join(', ')});
      var bt = array<vec3f, ${BIRTHMARKS.length}>(${BIRTHMARKS.map((p) => vec(Math.cos(rad(p.tilt)), Math.sin(rad(p.tilt)), p.ragged)).join(', ')});
      var tn = array<vec4f, ${BIRTHMARK_TINTS.length}>(${BIRTHMARK_TINTS.map(tintOf).join(', ')});
      let i = b - 1u;
      let o = faceSpot(q - bo[i].xy, bo[i].zw, bt[i].xy, pq);
      let v = bt[i].z * (${BIRTHMARK_WAVES.map((v) => `sin(dot(q, ${vec(...v)}))`).join(' + ')}) * 0.5;
      skin = mix(skin, faceTint(skin, tn[${field('w10', LOOK_FIELD.birthmarkTone)}]), ${patch(BIRTHMARK_EDGE, 'o', ' - v')} * ${lit(BIRTHMARK_COVER)});
    }
    let s = faceScar(skin, rest, w10, px, plain);
    skin = mix(skin, s.xyz, s.w);
    let mo = ${field('w10', LOOK_FIELD.mole)};
    if (mo > 0u && mo <= ${MOLE_SPOTS.length}u) {
      var ms = array<vec2f, ${MOLE_SPOTS.length}>(${MOLE_SPOTS.map((p) => vec(p[0], p[1])).join(', ')});
      let r = max(${lit(MOLE_RADIUS)}, ${lit(MARK_PIXELS)} * pq);
      let k = ${lit(MOLE_RADIUS)} / r;
      skin = mix(skin, faceTint(skin, ${tintOf(MOLE_TINT)}), clamp((r - length(q - ms[mo - 1u])) / pq + 0.5, 0.0, 1.0) * k * k * ${lit(MOLE_COVER)});
    }
    if (${field('w9', LOOK_FIELD.blush)} > 0u) {
      let place = ${field('w9', LOOK_FIELD.blushPlace)};
      let ys = max(dot(skin, lum), 0.0);
      var c = 0.0;
      if (place == ${BLUSH_PLACE.across}u) {
        let hh = max(${lit(ACROSS.half)}, ${lit(MARK_PIXELS)} * pq);
        let v = (q.y ${less(ACROSS.y)}) / hh;
        c = max(1.0 - v * v, 0.0) * clamp((${lit(ACROSS.reach)} - m.x) / ${lit(ACROSS.fade)}, 0.0, 1.0);
        c = c * c * ${lit(ACROSS.half)} / hh;
      } else {
        let o = select(faceSpot(m - ${vec(...APPLE.at)}, ${vec(APPLE.a, APPLE.b)}, ${vec(Math.cos(rad(APPLE.tilt)), Math.sin(rad(APPLE.tilt)))}, pq), faceSpot(m - ${vec(...CHEEKBONE.at)}, ${vec(CHEEKBONE.a, CHEEKBONE.b)}, ${vec(Math.cos(rad(CHEEKBONE.tilt)), Math.sin(rad(CHEEKBONE.tilt)))}, pq), place == ${BLUSH_PLACE.cheekbone}u);
        c = max(1.0 - o.x * o.x, 0.0);
        c = c * c * o.y;
      }
      skin = mix(skin, blush * min(1.0, ${lit(BLUSH_STRENGTH.lift)} * ys / max(dot(blush, lum), 0.0001)), c * (${lit(BLUSH_STRENGTH.base + BLUSH_STRENGTH.range)} - ${lit(BLUSH_STRENGTH.range)} * sqrt(ys)));
    }
    let em = ${field('w9', LOOK_FIELD.eyeMakeup)};
    if (em > 0u && em <= ${EYE_MAKEUP.smoky}u) {
      let e = vec2f(m.x - ${lit(EYE.x)} - shift / ${lit(U)}, q.y);
      let r = length(e);
      let dOut = r - r / max(length(e / ${vec(EYE.a, EYE.b)}), 0.0001);
      var c = 0.0;
      if (em == ${EYE_MAKEUP.wash}u) {
        let o = faceSpot(e - ${vec(...WASH.at)}, ${vec(WASH.a, WASH.b)}, ${vec(1, 0)}, pq);
        c = ${patch(WASH.edge)} * (${lit(WASH.base + WASH.range)} - ${lit(WASH.range)} * sqrt(max(dot(skin, lum), 0.0)));
      } else if (em == ${EYE_MAKEUP.smoky}u) {
        let reach = max(${lit(SMOKY.reach)}, ${lit(MARK_PIXELS)} * pq);
        let away = clamp(dOut / reach, 0.0, 1.0);
        c = (1.0 - away * away) * mix(${lit(SMOKY.lower)}, 1.0, clamp(e.y / max(${lit(SMOKY.rise)}, pq) + 0.5, 0.0, 1.0)) * ${lit(SMOKY.cover * SMOKY.reach * (SMOKY_RIM + SMOKY.reach))} / (reach * (${lit(SMOKY_RIM)} + reach));
      } else {
        let wide = max(pq, ${lit(2 * LINE.thickness)});
        let reach = ${lit(LINE.thickness)} + 0.5 * wide;
        c = clamp((${lit(LINE.thickness)} - dOut) / pq + 0.5, 0.0, 1.0) * clamp(e.y / max(${lit(LINE.rise)}, pq) + 0.5, 0.0, 1.0) * ${lit(2 * LINE.thickness * (LINE_RIM + 2 * LINE.thickness))} * wide / (reach * reach * (${lit(LINE_RIM)} + reach));
        if (em == ${EYE_MAKEUP.wing}u) { c = max(c, faceLine(e, ${vec(...WING_MID)}, ${vec(...WING_HALF)}, ${vec(WING.thickness / 2, WING.thickness / 4, 0)}, pq)); }
        c = c * ${lit(LINE.cover)};
      }
      skin = mix(skin, shade, c);
    }
  }
  let side = select(2u, 1u, rest.x > 0.0);
  let rp = ${lit(MARK_PIXELS)} * px;
  var st = 0.0;
  if ((${field('w10', LOOK_FIELD.earStuds)} & side) != 0u && abs(rest.x) > ${lit(STUDS.ear.x)}) {
    let r = max(${lit(STUDS.ear.r)}, rp);
    let k = ${lit(STUDS.ear.r)} / r;
    st = clamp((r - length(rest.yz - ${vec(STUDS.ear.y, STUDS.ear.z)})) / px + 0.5, 0.0, 1.0) * k * k;
  }
  if ((${field('w10', LOOK_FIELD.noseStud)} & side) != 0u) {
    let r = max(${lit(STUDS.nose.r)}, rp);
    let k = ${lit(STUDS.nose.r)} / r;
    st = max(st, clamp((r - length(vec3f(abs(rest.x), rest.yz) - ${vec(STUDS.nose.x, STUDS.nose.y, STUDS.nose.z)})) / px + 0.5, 0.0, 1.0) * k * k);
  }
  return vec4f(mix(skin, metal, st), st);
}`

const { streaks: THIN, wideStreaks: WIDE, vary: VARY, frontPieces: FRONT, crown: CROWN, hang: HANG, ends: ENDS } = HIGHLIGHT_PAINT
/** One column of a hanging piece's rows (faceMarks.ts hangAt) as WGSL over rest.y. */
const down = (rows: readonly HangRow[], column: 1 | 2): string => rows.slice(1).reduce((text, r, i) => {
  const from = rows[i], fall = from[0] - r[0]
  return r[column] === from[column] ? text : `${text} + ${lit((r[column] - from[column]) / fall)} * clamp(${lit(from[0])} - rest.y, 0.0, ${lit(fall)})`
}, lit(rows[0][column]))

/**
 * The hair with its second colour: faceHair(base, second, rest, piece, kind, px) → the colour, `kind` the look's
 * highlight (look.ts HIGHLIGHT; 0 returns the base). `a` is the angle round the head's own axis, or round the piece's
 * where it hangs away from the head (the long hair's for its front pieces too), 0 at the front and positive toward the
 * person's left. Streaks are stripes of that angle, each stripe's width its own (a hash of its
 * number), box-filtered across a pixel and, as a pixel nears a stripe's spacing (far off, and at the crown where the
 * stripes meet), faded toward the share of the head they colour. The near body and the far one wear the same pattern
 * with the same average, so nothing changes as a person comes close. The caller keeps the brows and the beard out of
 * it, and a bob worn over long hair out of the dipped ends (crowd.ts).
 */
const FACE_HAIR = `
fn faceHair(base: vec3f, second: vec3f, rest: vec3f, piece: f32, kind: u32, px: f32) -> vec3f {
  if (kind == 0u || kind > ${HIGHLIGHT.ends}u) { return base; }
  let p = u32(piece + 0.5);
  var behind = ${lit(-HIGHLIGHT_PAINT.axisZ)};
  var wd = 1.0;
  if (p == ${PIECE.LONG_HAIR}u) { behind = ${down(HANG.longHair, 1)}; wd = ${down(HANG.longHair, 2)}; }
  if (kind <= ${HIGHLIGHT.wideStreaks}u) {
    if (p == ${PIECE.BOB}u) { behind = ${down(HANG.bob, 1)}; }
    if (p == ${PIECE.PONYTAIL}u) { behind = ${down(HANG.ponytail, 1)}; }
    if (p == ${PIECE.BUN}u) { behind = ${down(HANG.bun, 1)}; }
  }
  let back = (rest.z + behind) * wd;
  let a = atan2(rest.x, back);
  var c = 0.0;
  if (kind <= ${HIGHLIGHT.wideStreaks}u) {
    let wide = kind == ${HIGHLIGHT.wideStreaks}u;
    let n = select(${lit(THIN.count)}, ${lit(WIDE.count)}, wide);
    let hw = select(${lit(THIN.half)}, ${lit(WIDE.half)}, wide);
    let t = (a / 6.2831853 + 0.5) * n;
    let i = floor(t);
    let w = hw * (${lit(VARY.least)} + ${lit(VARY.spread)} * crowdHash(i + ${lit(VARY.salt)}));
    let e = px * n / (6.2831853 * max(length(vec2f(rest.x / wd, back)), 0.0002));
    let d = abs(t - i - 0.5);
    c = mix(clamp((w - d) / e + 0.5, 0.0, 1.0) - clamp(0.5 - (w + d) / e, 0.0, 1.0), 2.0 * hw, clamp(2.0 * e - 0.5, 0.0, 1.0)) * ${lit(HIGHLIGHT_PAINT.streakCover)};
  } else if (kind == ${HIGHLIGHT.frontPieces}u) {
    let to = ${lit(FRONT.to)} + select(${lit(FRONT.fall.by)} * clamp((${lit(FRONT.fall.top)} - rest.y) / ${lit(FRONT.fall.over)}, 0.0, 1.0), 0.0, p == ${PIECE.LONG_HAIR}u);
    c = clamp((abs(a) - ${lit(FRONT.from)}) / ${lit(FRONT.edgeIn)}, 0.0, 1.0) * clamp((to - abs(a)) / ${lit(FRONT.edgeOut)}, 0.0, 1.0);
  } else if (kind == ${HIGHLIGHT.split}u) {
    c = clamp(rest.x / px + 0.5, 0.0, 1.0);
  } else if (kind == ${HIGHLIGHT.crown}u) {
    c = clamp((rest.y - select(${lit(CROWN.from)}, ${lit(CROWN.volumeFrom)}, p == ${PIECE.VOLUME}u)) / ${lit(CROWN.span)}, 0.0, 1.0);
  } else {
    let top = select(select(select(select(0.0, 9.0, p == ${PIECE.BUN}u || p == ${PIECE.TOP_BUN}u), ${lit(ENDS.ponytail.top)}, p == ${PIECE.PONYTAIL}u), ${lit(ENDS.bob.top)}, p == ${PIECE.BOB}u), ${lit(ENDS.longHair.top)}, p == ${PIECE.LONG_HAIR}u);
    let span = select(select(${lit(ENDS.longHair.span)}, ${lit(ENDS.ponytail.span)}, p == ${PIECE.PONYTAIL}u), ${lit(ENDS.bob.span)}, p == ${PIECE.BOB}u);
    c = clamp((top - rest.y) / span, 0.0, 1.0);
  }
  return mix(base, second, c);
}`

/** The same squeeze crowdTattoo.ts gives its text: spare whitespace out, nothing else changed. */
const squeeze = (src: string): string => src
  .replace(/\s+/g, ' ')
  .replace(/ ?([{}()[\],;:=+*/<>&|!?^%]) ?/g, '$1')
  .replace(/ ?- ?/g, '-')
  .trim()

/** The functions by name, in the order a reader meets their calls bottom up; each its own wgslFn. */
const FUNCTIONS: ReadonlyMap<string, string> = new Map([
  ['faceSpot', FACE_SPOT], ['faceLine', FACE_LINE], ['faceTint', FACE_TINT], ['faceScar', FACE_SCAR], ['faceSkin', FACE_SKIN], ['faceHair', FACE_HAIR],
].map(([name, src]) => [name, squeeze(src)]))

/**
 * The module's WGSL as three writes it into the stage (crowdBody.ts crowdHash, which faceHair calls, comes before it
 * from its own wgslFn): what crowdFace.test.ts runs through wgslHost.ts.
 */
export const FACE_WGSL: string = [...FUNCTIONS.values()].join('')

/**
 * Which functions each function calls (its wgslFn includes, so three writes each once per shader). A call the table
 * misses would build in Node and fail only when a GPU compiles the module: crowdFace.test.ts checks every `faceX(`
 * and `crowdHash(` in the text against this table, transitively.
 */
export const FACE_INCLUDES: Readonly<Record<string, readonly string[]>> = Object.freeze({
  faceScar: Object.freeze(['faceTint', 'faceLine']),
  faceSkin: Object.freeze(['faceSpot', 'faceLine', 'faceTint', 'faceScar']),
  faceHair: Object.freeze(['crowdHash']),
})

type Includes = Parameters<typeof wgslFn>[1]
const built = new Map<string, ReturnType<typeof wgslFn>>([['crowdHash', crowdHash]])
/** The TSL function of a WGSL `fn`, its includes built first from the table (each once; crowdHash is crowdBody.ts's). */
const fn = (name: string): ReturnType<typeof wgslFn> => {
  const have = built.get(name)
  if (have) return have
  const includes = (FACE_INCLUDES[name] ?? []).map(fn)
  const made = wgslFn(FUNCTIONS.get(name)!, includes as Includes)
  built.set(name, made)
  return made
}

/** The near body's face: faceSkin(skin, rest, bone, slot, w9, w10, shift, blush, shade, metal, px, plain) → (colour, stud). */
export const faceSkin = fn('faceSkin')
/** The scar alone, for the brow it parts: faceScar(skin, rest, w10, px, plain) → (the scar's colour, its cover). */
export const faceScar = fn('faceScar')
/** Both bodies' hair with its second colour: faceHair(base, second, rest, piece, kind, px) → the colour. */
export const faceHair = fn('faceHair')
