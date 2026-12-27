// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? The marks, the makeup, the studs and the hair's second colour are drawn by WGSL no GPU
 * runs in a test, so this runs the very text the crowd's fragment stage carries (crowdFace.ts FACE_WGSL, after
 * crowdBody.ts crowdHash) through wgslHost.ts and holds it, and the numbers it is built from (faceMarks.ts), to what
 * the wardrobe promises: a passer-by's skin comes back to the bit; every mark lands on skin a viewer sees, where the
 * catalogue's name says, on the side it says, and nowhere else; none sits at the centre of the forehead or under an
 * eye, and no scar is red; every mark and every blush shows on the lightest skin and the deepest; both cheeks and both
 * eyes are made up alike and the eyes' slider takes the paint with it; whatever is on a face keeps its weight as the
 * person walks away, neither growing nor blinking; a scar is one tone along its length; the card's swatches are the
 * shader's colours; the include table covers every call; and the text keeps to what every WGSL compiler takes.
 * What breaks if it is removed? A mole could move to the brow, a scar turn red, makeup sit beside an eye that moved,
 * or a call missing from the includes build here and fail only when a GPU compiles the stage.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { crowdHash } from './crowdBody.ts'
import { FACE_INCLUDES, FACE_WGSL } from './crowdFace.ts'
import {
  BIRTHMARKS, BIRTHMARK_TINTS, BLUSH_PLACES, BLUSH_STRENGTH, EYE_PAINT, FACE_FRAME, HIGHLIGHT_PAINT, LIP_BARE, MOLE_COVER, MOLE_RADIUS, MOLE_SPOTS,
  SCAR_BROWS, SCAR_LINES, SCAR_SPLIT, STUDS, STUD_METALNESS, birthmarkSwatch, blushSwatch, hangAt, linearOf, lipSwatch, lumaOf, mixOf, moleSwatch, restOf, scarSwatch, swatchOf, tintOf,
  type FacePoint,
} from './faceMarks.ts'
import { BONE, FACE, FACE_NEUTRAL, HAIRLINE, PIECE, SHAPE_NEUTRAL, SLOT, faceRings, humanoidMesh } from './humanoid.ts'
import {
  BIRTHMARK_TONE, BLUSH_PLACE, EAR_STUDS, EYE_MAKEUP, HIGHLIGHT, LIP_FINISH_COVER, LOOK_COLOUR_NAMES, LOOK_FIELD, LOOK_PALETTE, NOSE_STUD, SCAR_TONE, STUD_ROUGHNESS, WARDROBE,
  type LookSlot,
} from './look.ts'
import { compileWgsl } from './wgslHost.ts'

const read = (rel: string): string => readFileSync(new URL(rel, import.meta.url), 'utf8')
const HASH = (crowdHash as unknown as { code: string }).code
const host = compileWgsl(HASH + FACE_WGSL)

type V3 = readonly number[]
const f32 = Math.fround
const { u: U, y: Y, eye: EYE } = FACE_FRAME
/** Every skin the wardrobe offers, linear. */
const SKINS = [...LOOK_PALETTE.skin, ...LOOK_PALETTE.monk]
const MID = linearOf(LOOK_PALETTE.monk[4])
const [LIGHTEST, DEEPEST] = [linearOf(LOOK_PALETTE.monk[0]), linearOf(LOOK_PALETTE.monk[9])]
const PIGMENT = { blush: linearOf(LOOK_PALETTE.blushes[2]), shade: linearOf(LOOK_PALETTE.shades[0]), metal: linearOf(LOOK_PALETTE.metals[0]) }

/** A look's fields as their genome word: only the ones of word `w` count. */
const word = (w: number, of: Partial<Record<LookSlot, number>>): number =>
  Object.entries(of).reduce((bits, [slot, v]) => {
    const [at, shift, width] = LOOK_FIELD[slot as LookSlot]
    assert.ok(v! < 2 ** width, `${slot} ${v} fits its ${width} bits`)
    return at === w ? (bits | (v! << shift)) >>> 0 : bits
  }, 0)

/** faceSkin() itself on the head's skin: (colour, stud), for a look's fields at a rest point. `plain` is the luminance of the person's unmarked skin: `skin`'s own unless told. */
const paint = (of: Partial<Record<LookSlot, number>>, rest: V3, over: { skin?: V3; bone?: number; slot?: number; shift?: number; px?: number; shade?: V3; blush?: V3; plain?: number } = {}): number[] =>
  host.call('faceSkin', (over.skin ?? MID).map(f32), rest.map(f32), over.bone ?? BONE.HEAD, over.slot ?? SLOT.SKIN, word(9, of), word(10, of), f32(over.shift ?? 0),
    (over.blush ?? PIGMENT.blush).map(f32), (over.shade ?? PIGMENT.shade).map(f32), PIGMENT.metal.map(f32), f32(over.px ?? 0.0003), f32(over.plain ?? lumaOf(over.skin ?? MID))) as number[]
/** faceScar() alone at a rest point: the healed line's colour and its cover. */
const scarAt = (of: Partial<Record<LookSlot, number>>, rest: V3, skin: V3 = MID, plain = lumaOf(skin)): number[] =>
  host.call('faceScar', skin.map(f32), rest.map(f32), word(10, of), f32(0.0003), f32(plain)) as number[]
/** A frame place on the front of the head (the paint reads z only for its sign, but for the studs). */
const front = (p: FacePoint): number[] => [...restOf(p), 0.09]
/** How far a colour is from another, linear. */
const gap = (a: V3, b: V3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
const isBare = (out: V3, skin: V3 = MID): boolean => gap(out, skin.map(f32)) === 0 && out[3] === 0

const lab = (rgb: V3): [number, number, number] => {
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 / 116) * t + 16 / 116)
  const x = f((0.4124 * rgb[0] + 0.3576 * rgb[1] + 0.1805 * rgb[2]) / 0.95047), y = f(lumaOf(rgb)), z = f((0.0193 * rgb[0] + 0.1192 * rgb[1] + 0.9505 * rgb[2]) / 1.08883)
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)]
}
const deltaE = (a: V3, b: V3): number => { const p = lab(a), q = lab(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) }

const MESH = humanoidMesh(0, true)
/** The head as seen from the front, with a short crop on unless told: the slot and the piece of the surface nearest the viewer at (x, y), or null past the head. */
const seen = (x: number, y: number, worn: readonly number[] = [PIECE.NONE, PIECE.FACE, PIECE.HAIR_CAP]): { slot: number; piece: number; z: number } | null => {
  let best: { slot: number; piece: number; z: number } | null = null
  const { position: p, rig, index } = MESH as unknown as { position: Float32Array; rig: Float32Array; index?: ArrayLike<number> | null; vertexCount: number }
  const n = index ? index.length : MESH.vertexCount
  for (let t = 0; t < n; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => (index ? index[t + k] : t + k))
    const piece = rig[a * 3 + 2]
    if (rig[a * 3] !== BONE.HEAD || !worn.includes(piece)) continue
    const [ax, ay, bx, by, cx, cy] = [p[a * 3], p[a * 3 + 1], p[b * 3], p[b * 3 + 1], p[c * 3], p[c * 3 + 1]]
    const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay)
    if (Math.abs(area) < 1e-12) continue
    const u = ((bx - x) * (cy - y) - (cx - x) * (by - y)) / area, v = ((cx - x) * (ay - y) - (ax - x) * (cy - y)) / area, w = 1 - u - v
    if (u < 0 || v < 0 || w < 0) continue
    const z = u * p[a * 3 + 2] + v * p[b * 3 + 2] + w * p[c * 3 + 2]
    if (best === null || z > best.z) best = { slot: rig[a * 3 + 1], piece, z }
  }
  return best
}
/** The same with a bob on: the piece of the surface nearest the viewer. */
const bobbed = (x: number, y: number) => seen(x, y, [PIECE.NONE, PIECE.FACE, PIECE.HAIR_CAP, PIECE.BOB])
const isBrow = (s: { slot: number; piece: number } | null): boolean => s !== null && s.slot === SLOT.HAIR && s.piece === PIECE.FACE
const isSkin = (s: { slot: number } | null): boolean => s !== null && s.slot === SLOT.SKIN

const line = (s: (typeof SCAR_LINES)[number], t: number): FacePoint => [s.at[0] + (t * s.length * Math.cos((s.tilt * Math.PI) / 180)) / 2, s.at[1] + (t * s.length * Math.sin((s.tilt * Math.PI) / 180)) / 2]
const rim = (b: { at: FacePoint; a: number; b: number; tilt: number }, r: number, turn: number): FacePoint => {
  const [cs, sn] = [Math.cos((b.tilt * Math.PI) / 180), Math.sin((b.tilt * Math.PI) / 180)]
  const [x, y] = [r * b.a * Math.cos(turn), r * b.b * Math.sin(turn)]
  return [b.at[0] + x * cs - y * sn, b.at[1] + x * sn + y * cs]
}

test('the face\'s frame is the mesh\'s own eyes: their centres one unit apart at its height, the eye white\'s half-width and half-height', () => {
  const eye: number[][] = []
  for (let i = 0; i < MESH.vertexCount; i++) if (MESH.rig[i * 3 + 1] === SLOT.EYE && MESH.position[i * 3] > 0) eye.push([MESH.position[i * 3], MESH.position[i * 3 + 1]])
  const [xs, ys] = [eye.map((v) => v[0]), eye.map((v) => v[1])]
  const mid = (v: number[]) => (Math.min(...v) + Math.max(...v)) / 2, half = (v: number[]) => (Math.max(...v) - Math.min(...v)) / 2
  assert.ok(Math.abs(mid(xs) - U / 2) < 1e-6 && Math.abs(mid(ys) - Y) < 1e-6, `the left eye at (${mid(xs)}, ${mid(ys)})`)
  assert.ok(Math.abs(half(xs) - EYE.a * U) < 3e-4 && Math.abs(half(ys) - EYE.b * U) < 3e-4, `its white ${half(xs)} by ${half(ys)}`)
  assert.equal(EYE.x, 0.5)
})

test('the numbers match the catalogue: a place for every mole, scar and birthmark the wardrobe names, on the side its name says, a tint for every tone, a sheen for every metal', () => {
  assert.equal(MOLE_SPOTS.length, WARDROBE.mole.length - 1)
  assert.equal(SCAR_LINES.length, WARDROBE.scar.length - 1)
  assert.equal(BIRTHMARKS.length, WARDROBE.birthmark.length - 1)
  assert.equal(BIRTHMARK_TINTS.length, WARDROBE.birthmarkTone.length)
  assert.equal(STUD_ROUGHNESS.length, LOOK_PALETTE.metals.length)
  assert.ok(STUD_METALNESS > 0.5 && STUD_METALNESS < 1)
  const side = (name: string, x: number) => {
    if (/\bleft\b/.test(name)) assert.ok(x > 0.05, `${name} is on the person's left (+x), at ${x}`)
    if (/\bright\b/.test(name)) assert.ok(x < -0.05, `${name} is on the person's right, at ${x}`)
  }
  MOLE_SPOTS.forEach((p, i) => side(WARDROBE.mole[i + 1], p[0]))
  SCAR_LINES.forEach((s, i) => { side(WARDROBE.scar[i + 1], line(s, -1)[0]); side(WARDROBE.scar[i + 1], line(s, 1)[0]) })
  BIRTHMARKS.forEach((b, i) => side(WARDROBE.birthmark[i + 1], b.at[0]))
  // The words mean what they say, by height: a brow at the brow's, a lip mark between the nose and the mouth, a chin below it.
  const height = (names: readonly string[], i: number, y: number) => {
    const name = names[i + 1]
    if (/brow$/.test(name)) assert.ok(y > 0.2 && y < 0.45, `${name} at ${y}`)
    if (/forehead/.test(name)) assert.ok(y > 0.42 && y < 0.8, `${name} at ${y}`)
    if (/lip/.test(name)) assert.ok(y < -0.94 && y > -1.09, `${name} at ${y}`)
    if (/chin/.test(name)) assert.ok(y < -1.24 && y > -1.7, `${name} at ${y}`)
    if (/cheek$/.test(name)) assert.ok(y < -0.35 && y > -0.95, `${name} at ${y}`)
    if (/cheekbone/.test(name)) assert.ok(y < -0.2 && y > -0.5, `${name} at ${y}`)
    if (/nose/.test(name)) assert.ok(y < -0.1 && y > -0.95, `${name} at ${y}`)
  }
  MOLE_SPOTS.forEach((p, i) => height(WARDROBE.mole, i, p[1]))
  SCAR_LINES.forEach((s, i) => height(WARDROBE.scar, i, s.at[1]))
  BIRTHMARKS.forEach((b, i) => height(WARDROBE.birthmark, i, b.at[1]))
  assert.deepEqual(SCAR_BROWS.map((n) => WARDROBE.scar[n]), ['left brow', 'right brow'], 'the two that part a brow')
})

test('no mark sits at the centre of the forehead, none under an eye, none below the jaw; a scar is one line, never red', () => {
  const points: { what: string; p: FacePoint; small: boolean }[] = [
    ...MOLE_SPOTS.map((p, i) => ({ what: `mole ${WARDROBE.mole[i + 1]}`, p, small: true })),
    ...SCAR_LINES.flatMap((s, i) => [-1, -0.5, 0, 0.5, 1].map((t) => ({ what: `scar ${WARDROBE.scar[i + 1]}`, p: line(s, t), small: true }))),
    ...BIRTHMARKS.flatMap((b, i) => Array.from({ length: 12 }, (_, k) => ({ what: `birthmark ${WARDROBE.birthmark[i + 1]}`, p: rim(b, 1, (k * Math.PI) / 6), small: false }))),
  ]
  for (const { what, p: [x, y], small } of points) {
    assert.ok(!(y > 0.15 && Math.abs(x) < 0.2), `${what} keeps off the forehead's centre, at (${x.toFixed(2)}, ${y.toFixed(2)})`)
    // Under an eye, about as far down as a tear runs: a small mark there reads as a drawn tear.
    if (small) assert.ok(!(y < 0 && y > -0.36 && Math.abs(Math.abs(x) - EYE.x) < 0.3), `${what} is not under an eye, at (${x.toFixed(2)}, ${y.toFixed(2)})`)
    assert.ok(y > -1.7, `${what} is above the jaw's edge`)
  }
  // Neither tone moves the skin's own balance far toward red: less than the smallest difference a person calls a redder skin.
  for (const hex of SKINS) for (const tone of [SCAR_TONE.bySkin, SCAR_TONE.lighter, SCAR_TONE.darker]) {
    const skin = linearOf(hex), scar = linearOf(scarSwatch(hex, tone))
    assert.ok(lab(scar)[1] - lab(skin)[1] < 6, `a scar on #${hex.toString(16)} is no redder than its skin`)
    assert.ok(scar[0] >= scar[1] && scar[1] >= scar[2] * 0.85, 'and keeps skin\'s order of red, green and blue')
  }
})

test('every mark is on skin a viewer sees from the front: no mole, scar or patch lands on an eye, a lip, the hair or past the head; a brow\'s scar crosses the brow', () => {
  const mostly = (what: string, points: readonly FacePoint[], fair: number, alsoBrow = false) => {
    const on = points.filter((p) => { const s = seen(...restOf(p)); return isSkin(s) || (alsoBrow && isBrow(s)) }).length
    assert.ok(on >= fair * points.length, `${what}: ${on} of ${points.length} points on skin`)
  }
  MOLE_SPOTS.forEach((p, i) => mostly(`mole ${WARDROBE.mole[i + 1]}`, Array.from({ length: 9 }, (_, k): FacePoint => (k === 8 ? p : [p[0] + MOLE_RADIUS * Math.cos((k * Math.PI) / 4), p[1] + MOLE_RADIUS * Math.sin((k * Math.PI) / 4)])), 1))
  SCAR_LINES.forEach((s, i) => mostly(`scar ${WARDROBE.scar[i + 1]}`, Array.from({ length: 21 }, (_, k) => line(s, k / 10 - 1)), 0.95, SCAR_BROWS.includes(i + 1)))
  BIRTHMARKS.forEach((b, i) => mostly(`birthmark ${WARDROBE.birthmark[i + 1]}`, Array.from({ length: 48 }, (_, k) => rim(b, k % 2 ? 0.9 : 0.5, (k * Math.PI) / 24)), 0.85, /brow/.test(WARDROBE.birthmark[i + 1])))
  for (const n of SCAR_BROWS) assert.ok(Array.from({ length: 21 }, (_, k) => seen(...restOf(line(SCAR_LINES[n - 1], k / 10 - 1)))).some(isBrow), `${WARDROBE.scar[n]} crosses the brow's hair`)
  assert.ok(restOf([0, 0.8])[1] < HAIRLINE.y, 'the forehead\'s marks are under the hairline')
})

test('a passer-by, and a chosen look with nothing chosen, keeps the skin to the bit; the paint is on the head\'s skin alone, and its marks and makeup on the front of it alone', () => {
  const all = { mole: 3, scar: 5, birthmark: 1, blush: 3, eyeMakeup: 4, lipColour: 4, earStuds: 3, noseStud: 1, iris: 3 }
  let seed = 7
  const next = () => (seed = (seed * 48271) % 2147483647) / 2147483647
  for (let i = 0; i < 400; i++) {
    const rest = [next() * 0.24 - 0.12, 1.55 + next() * 0.3, next() * 0.24 - 0.11]
    assert.ok(isBare(paint({}, rest)), 'both words zero')
    assert.ok(isBare(paint({ lipColour: 5, lipFinish: 2, iris: 4, irisLeft: 2, eyeShade: 3, blushPlace: 1, scarTone: 2, birthmarkTone: 3, studMetal: 2 }, rest)), 'a tone, a place, a metal or the eyes\' and lips\' own fields paint no skin')
    assert.ok(isBare(paint(all, rest, { slot: SLOT.HAIR })), 'not the hair')
    assert.ok(isBare(paint(all, rest, { bone: BONE.HAND_L })), 'not a hand')
    if (rest[2] < 0 && Math.abs(rest[0]) < STUDS.ear.x) assert.ok(isBare(paint(all, rest)), 'nothing on the back of the head')
  }
  // The very numbers the crowd's shader reads for "none".
  for (const slot of ['mole', 'scar', 'birthmark', 'earStuds', 'noseStud', 'blush', 'eyeMakeup', 'lipColour'] as const) assert.equal((WARDROBE as unknown as Record<string, readonly string[]>)[slot]?.[0] ?? 'none', 'none')
})

test('each mole is a round dot of its own tint at its place and nowhere else', () => {
  MOLE_SPOTS.forEach((p, i) => {
    const of = { mole: i + 1 }
    const at = paint(of, front(p))
    assert.ok(gap(at, mixOf(MID, tintOf(MID, { power: 1.8, gain: [0.19, 0.141, 0.11] }), MOLE_COVER)) < 1e-6, 'its tint at its centre')
    for (let k = 0; k < 12; k++) {
      const turn = (k * Math.PI) / 6
      const by = (r: number): FacePoint => [p[0] + r * Math.cos(turn), p[1] + r * Math.sin(turn)]
      assert.ok(gap(paint(of, front(by(MOLE_RADIUS * 0.8))), at) < 1e-6, 'solid inside')
      assert.ok(isBare(paint(of, front(by(MOLE_RADIUS * 1.25)))), 'bare skin outside')
    }
    MOLE_SPOTS.forEach((q, j) => { if (j !== i) assert.ok(isBare(paint(of, front(q))), `not at ${WARDROBE.mole[j + 1]}`) })
  })
})

test('each scar follows its line, tapers to its ends and leaves the skin beside it alone; its tone is the look\'s, or by the skin the darker on light skin and the lighter on deep; over a brow it is the same line the hair is cut by', () => {
  SCAR_LINES.forEach((s, i) => {
    const of = { scar: i + 1 }
    for (const t of [-0.8, -0.4, 0, 0.4, 0.8]) {
      assert.ok(gap(paint(of, front(line(s, t))), MID) > 0.02, `${WARDROBE.scar[i + 1]} at ${t}`)
      const [x, y] = line(s, t), across = ((s.tilt + 90) * Math.PI) / 180
      for (const side of [-1, 1]) assert.ok(isBare(paint(of, front([x + side * 0.04 * Math.cos(across), y + side * 0.04 * Math.sin(across)]))), 'the skin beside it')
      assert.ok(scarAt(of, front(line(s, t)))[3] > 0.95, 'the brow\'s cut is as wide')
    }
    for (const t of [-1.3, 1.3]) assert.ok(isBare(paint(of, front(line(s, t)))), 'past its ends')
    assert.equal(scarAt(of, [...restOf(s.at), -0.05])[3], 0, 'none on the back of the head')
  })
  const [light, deep] = [linearOf(LOOK_PALETTE.monk[2]), linearOf(LOOK_PALETTE.monk[7])]
  const at = front(SCAR_LINES[4].at)
  const tone = (skin: V3, scarTone: number) => lumaOf(paint({ scar: 5, scarTone }, at, { skin })) - lumaOf(skin)
  assert.ok(tone(light, SCAR_TONE.bySkin) < 0 && tone(deep, SCAR_TONE.bySkin) > 0, 'by the skin')
  // Or as chosen: the darker is darker than every skin the wardrobe offers and the lighter lighter, the palest included.
  for (const hex of SKINS) assert.ok(tone(linearOf(hex), SCAR_TONE.darker) < 0 && tone(linearOf(hex), SCAR_TONE.lighter) > 0, `#${hex.toString(16)}`)
})

test('a scar left to the skin is one tone along its length: it goes by the person\'s unmarked skin, whatever freckle, patch or birthmark it crosses, and the undertone never turns it the other way from the card\'s', () => {
  const at = front(SCAR_LINES[4].at)
  // Fair skin just above the split, with a freckle's darker skin under one point of the line: still the darker tone there.
  const fair = linearOf(LOOK_PALETTE.skin[2]), freckle = fair.map((v) => v * 0.7)
  assert.ok(lumaOf(fair) > SCAR_SPLIT && lumaOf(freckle) < SCAR_SPLIT, 'the two sides of the split')
  const on = (skin: V3, plain?: number) => lumaOf(paint({ scar: 5 }, at, { skin, plain })) - lumaOf(skin)
  assert.ok(on(fair) < 0 && on(freckle, lumaOf(fair)) < 0, 'darker on the skin and on the freckle')
  assert.ok(on(freckle) > 0, 'where going by the freckle itself would have paled it')
  assert.ok(scarAt({ scar: 1 }, front(SCAR_LINES[0].at), freckle, lumaOf(fair))[0] < freckle[0], 'the line that parts a brow too')
  // A dark birthmark under the whole line: the patch's colour darkened, not paled.
  const patch = lumaOf(paint({ birthmark: 1, birthmarkTone: BIRTHMARK_TONE.dark }, at, { skin: fair }))
  assert.ok(patch < SCAR_SPLIT && lumaOf(paint({ birthmark: 1, birthmarkTone: BIRTHMARK_TONE.dark, scar: 5 }, at, { skin: fair })) < patch, 'over a birthmark')
  // The card decides by the skin's swatch, the crowd by the skin under its undertone (crowd.ts `toned`): the same way for all.
  const CROWD = read('./crowd.ts')
  const tints = [...(/const tint = select\(([\s\S]*?)\n/.exec(CROWD)?.[1] ?? '').matchAll(/vec3\(([\d.]+), ([\d.]+), ([\d.]+)\)/g)].map((m) => m.slice(1).map(Number))
  assert.equal(tints.length, WARDROBE.undertone.length, 'the four undertones were read')
  for (const hex of SKINS) for (const t of tints) {
    const skin = linearOf(hex)
    assert.equal(lumaOf(skin.map((v, i) => v * t[i])) > SCAR_SPLIT, lumaOf(skin) > SCAR_SPLIT, `#${hex.toString(16)} under (${t.join(', ')})`)
  }
})

/** Every mark and every makeup by name, as a look's fields, in the pigment that shows it most. */
const PAINTS: Readonly<Record<string, Partial<Record<LookSlot, number>>>> = {
  mole: { mole: 3 },
  ...Object.fromEntries(SCAR_LINES.map((_, i) => [`scar, ${WARDROBE.scar[i + 1]}`, { scar: i + 1, scarTone: SCAR_TONE.darker }])),
  ...Object.fromEntries(BIRTHMARKS.map((_, i) => [`birthmark, ${WARDROBE.birthmark[i + 1]}`, { birthmark: i + 1, birthmarkTone: BIRTHMARK_TONE.dark }])),
  ...Object.fromEntries(Object.entries(BLUSH_PLACE).map(([name, blushPlace]) => [`blush, ${name}`, { blush: 3, blushPlace }])),
  ...Object.fromEntries(Object.entries(EYE_MAKEUP).filter(([, k]) => k > 0).map(([name, eyeMakeup]) => [`eyes, ${name}`, { eyeMakeup, eyeShade: 0 }])),
}

test('whatever is on a face keeps its weight as the person walks away: its darkening times its area holds from close up to a pixel wider than the eye, on average and between two pixels, so nothing grows, breaks up or blinks', () => {
  const skin = linearOf(LOOK_PALETTE.monk[3]), black = [0.005, 0.005, 0.005]
  // The face from the front as a grid of pixels `p` apart, shifted by a share of one (its footprint is the diagonal's: crowd.ts); the whites of the eyes cover what is on them.
  const weight = (of: Partial<Record<LookSlot, number>>, p: number, dx: number, dy: number): number => {
    const n = Math.ceil(0.26 / p)
    let sum = 0
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const [x, y] = [((i + dx - n / 2) * p) / U, (1.655 - Y + (j + dy - n / 2) * p) / U]
      if (Math.hypot((Math.abs(x) - EYE.x) / EYE.a, y / EYE.b) < 1) continue
      sum += lumaOf(skin) - lumaOf(paint(of, front([x, y]), { skin, shade: black, px: p * Math.SQRT2 }))
    }
    return sum * p * p
  }
  const shifts = [0, 0.25, 0.5, 0.75].flatMap((dx) => [0, 0.25, 0.5, 0.75].map((dy) => [dx, dy] as const))
  for (const [name, of] of Object.entries(PAINTS)) {
    const close = weight(of, 0.0008, 0.5, 0.5)
    assert.ok(close > 0, `${name} darkens`)
    // A line's width is under a tenth of the last of these pixels, so the grid it falls on still shows; a patch is steady.
    const thin = /^(scar|eyes)/.test(name)
    for (const p of [0.004, 0.009, 0.018, 0.033]) {
      const got = shifts.map(([dx, dy]) => weight(of, p, dx, dy) / close)
      const mean = got.reduce((a, b) => a + b, 0) / got.length
      assert.ok(Math.abs(mean - 1) < 0.25, `${name} at ${p * 1000} mm a pixel: ${mean.toFixed(2)} of its weight`)
      assert.ok(Math.min(...got) > (thin ? 0.15 : 0.8) && Math.max(...got) < (thin ? 2.1 : 1.35), `${name} at ${p * 1000} mm a pixel: from ${Math.min(...got).toFixed(2)} to ${Math.max(...got).toFixed(2)} as it moves by a pixel`)
    }
  }
})

test('each birthmark is its own patch in its tone, whole at its middle and gone past its edge, its outline neither an oval nor a star', () => {
  BIRTHMARKS.forEach((b, i) => {
    const of = { birthmark: i + 1, birthmarkTone: BIRTHMARK_TONE.brown }
    assert.ok(gap(paint(of, front(b.at)), MID) > 0.05, WARDROBE.birthmark[i + 1])
    for (let k = 0; k < 24; k++) assert.ok(isBare(paint(of, front(rim(b, 1 + b.ragged + 0.02, (k * Math.PI) / 12)))), 'gone past its edge')
    // The radius at which the patch is half gone, round it: it wanders, in a few slow lobes (never a many-pointed one).
    const radii = Array.from({ length: 72 }, (_, k) => {
      const whole = gap(paint(of, front(b.at)), MID)
      let [on, off] = [0.3, 1.3]
      while (off - on > 1e-4) { const r = (on + off) / 2; if (gap(paint(of, front(rim(b, r, (k * Math.PI) / 36))), MID) < whole / 2) off = r; else on = r }
      return on
    })
    const spread = Math.max(...radii) - Math.min(...radii)
    const lobes = radii.filter((r, k) => r > radii[(k + 71) % 72] && r >= radii[(k + 1) % 72]).length
    assert.ok(spread > 0.01 && spread < 0.4, `${WARDROBE.birthmark[i + 1]}: its edge wanders by ${spread.toFixed(2)}`)
    assert.ok(lobes <= 7, `${WARDROBE.birthmark[i + 1]}: ${lobes} lobes`)
  })
  const tones = [0, 1, 2, 3].map((birthmarkTone) => paint({ birthmark: 1, birthmarkTone }, front(BIRTHMARKS[0].at)))
  for (const a of tones) for (const b of tones) if (a !== b) assert.ok(deltaE(a, b) > 4, 'four tones, each its own')
})

test('every mark and every blush shows on every skin the wardrobe offers, and the card\'s swatches are the shader\'s colours', () => {
  const near = (a: V3, hex: number, what: string) => assert.ok(gap(linearOf(swatchOf(a)), linearOf(hex)) < 0.012, `${what}: #${swatchOf(a).toString(16)} on the body, #${hex.toString(16)} on the card`)
  for (const hex of SKINS) {
    const skin = linearOf(hex)
    const mole = paint({ mole: 3 }, front(MOLE_SPOTS[2]), { skin })
    assert.ok(deltaE(mole, skin) > 12, `a mole on #${hex.toString(16)}`)
    near(mole, moleSwatch(hex), 'mole')
    for (const scarTone of [0, 1, 2]) {
      const scar = paint({ scar: 5, scarTone }, front(SCAR_LINES[4].at), { skin })
      // A lighter line has little room above the palest skins: fainter there, still past what an eye can tell apart.
      const least = scarTone === SCAR_TONE.lighter && lumaOf(skin) > 0.75 ? 3.5 : 5.5
      assert.ok(deltaE(scar, skin) > least, `a scar (${WARDROBE.scarTone[scarTone]}) on #${hex.toString(16)}: ${deltaE(scar, skin).toFixed(1)}`)
      near(scar, scarSwatch(hex, scarTone), 'scar')
    }
    for (const birthmarkTone of [0, 1, 2, 3]) {
      const patch = paint({ birthmark: 1, birthmarkTone }, front(BIRTHMARKS[0].at), { skin })
      assert.ok(deltaE(patch, skin) > 7, `a birthmark (${WARDROBE.birthmarkTone[birthmarkTone]}) on #${hex.toString(16)}`)
      near(patch, birthmarkSwatch(hex, birthmarkTone), 'birthmark')
    }
    LOOK_PALETTE.blushes.forEach((pigment, i) => {
      const cheek = paint({ blush: i + 1 }, front(BLUSH_PLACES.apple.at), { skin, blush: linearOf(pigment) })
      assert.ok(deltaE(cheek, skin) > 5, `${LOOK_COLOUR_NAMES.blushes[i]} blush on #${hex.toString(16)}: ${deltaE(cheek, skin).toFixed(1)}`)
      near(cheek, blushSwatch(hex, pigment), 'blush')
    })
  }
  // The lips' three finishes over the skin's own lip, as crowd.ts mixes them (LIP_BARE, look.ts LIP_FINISH_COVER).
  const bare = swatchOf(MID.map((v, i) => v * LIP_BARE[i]))
  assert.equal(lipSwatch(LOOK_PALETTE.monk[4], LOOK_PALETTE.lips[5], 0), bare)
  for (const cover of LIP_FINISH_COVER) assert.ok(deltaE(linearOf(lipSwatch(LOOK_PALETTE.monk[4], LOOK_PALETTE.lips[5], cover)), linearOf(bare)) > 20)
})

test('blush is laid on both cheeks alike in each of its places, softly, and a little stronger on deep skin, where it never reads as chalk', () => {
  for (const blushPlace of Object.values(BLUSH_PLACE)) {
    const of = { blush: 3, blushPlace }
    let most = 0
    for (let y = -1.3; y <= 0.4; y += 0.05) for (let x = 0; x <= 1.4; x += 0.05) {
      const left = paint(of, front([x, y])), right = paint(of, front([-x, y]))
      assert.deepEqual(left, right, 'the two cheeks')
      const step = gap(left, paint(of, front([x + 0.01, y])))
      assert.ok(step < 0.02, 'no edge')
      most = Math.max(most, gap(left, MID))
    }
    assert.ok(most > 0.03, 'and it shows')
    assert.ok(isBare(paint(of, front([0.5, 0]))) && isBare(paint(of, front([0, -1.2]))), 'never on the eyes or the mouth')
  }
  assert.ok(isBare(paint({ blush: 3, blushPlace: BLUSH_PLACE.apple }, front([0, -0.6]))), 'the apples leave the nose')
  assert.ok(!isBare(paint({ blush: 3, blushPlace: BLUSH_PLACE.across }, front([0, -0.5]))), 'the band crosses it')
  const cover = (skin: V3) => BLUSH_STRENGTH.base + BLUSH_STRENGTH.range * (1 - Math.sqrt(lumaOf(skin)))
  assert.ok(cover(DEEPEST) > cover(LIGHTEST) && cover(DEEPEST) < 0.5)
  for (const pigment of LOOK_PALETTE.blushes) {
    const deep = paint({ blush: 1 }, front(BLUSH_PLACES.apple.at), { skin: DEEPEST, blush: linearOf(pigment) })
    assert.ok(lumaOf(deep) < 2 * lumaOf(DEEPEST), 'dimmed to the skin it sits on')
  }
})

test('the eye makeup sits round both eyes alike, on the lid and never the brow or the cheek, each kind its own shape; the eyes\' slider takes it along', () => {
  const box = (eyeMakeup: number, shift = 0) => {
    const on: FacePoint[] = []
    for (let y = -0.4; y <= 0.45; y += 0.01) for (let x = 0; x <= 1.1; x += 0.01) {
      const left = paint({ eyeMakeup }, front([x, y]), { shift })
      assert.deepEqual(left, paint({ eyeMakeup }, front([-x, y]), { shift }), 'both eyes')
      if (gap(left, MID) > 0.01) on.push([x, y])
    }
    return { on, x0: Math.min(...on.map((p) => p[0])), x1: Math.max(...on.map((p) => p[0])), y0: Math.min(...on.map((p) => p[1])), y1: Math.max(...on.map((p) => p[1])) }
  }
  const [wash, upper, wing, smoky] = [EYE_MAKEUP.wash, EYE_MAKEUP.line, EYE_MAKEUP.wing, EYE_MAKEUP.smoky].map((k) => box(k))
  const browLow = (1.6975 - Y) / U
  for (const b of [wash, upper, wing, smoky]) assert.ok(b.y1 < browLow + 0.03 && b.y0 > -0.3 && b.x0 > 0.15 && b.x1 < 0.95, 'between the brow and the cheekbone')
  assert.ok(wash.y0 > 0, 'the wash is on the lid')
  assert.ok(upper.y0 > -0.05 && upper.x1 < EYE.x + EYE.a + 0.05, 'the line is on the upper lashes')
  assert.ok(wing.x1 > upper.x1 + 0.05 && wing.y1 <= upper.y1 + 0.02, 'the wing runs on past the outer corner')
  assert.ok(smoky.y0 < -EYE.b, 'the smoky surround goes under the eye too')
  assert.ok(smoky.on.length > upper.on.length)
  // Under the eye the surround is fainter than over it.
  const smoke = (y: number) => gap(paint({ eyeMakeup: EYE_MAKEUP.smoky }, front([EYE.x, y])), MID)
  assert.ok(smoke(EYE.b + 0.03) > smoke(-EYE.b - 0.03) * 1.3 && EYE_PAINT.smoky.lower < 1)
  for (const step of [-1, 1]) {
    const moved = box(EYE_MAKEUP.wing, step * FACE.eyes.spread)
    assert.ok(Math.abs(moved.x0 - wing.x0 - (step * FACE.eyes.spread) / U) < 0.02 && Math.abs(moved.x1 - wing.x1 - (step * FACE.eyes.spread) / U) < 0.02, 'as far as the eyes moved')
  }
  // Deep skin takes the wash a little more strongly, or it would vanish.
  const strength = (skin: V3) => gap(paint({ eyeMakeup: EYE_MAKEUP.wash }, front([EYE.x + EYE_PAINT.wash.at[0], EYE_PAINT.wash.at[1]]), { skin, shade: [0.5, 0.5, 0.5] }), skin) / gap([0.5, 0.5, 0.5], skin)
  assert.ok(strength(DEEPEST) > strength(LIGHTEST) + 0.1)
})

test('a stud is on the ear or the nostril the look names, in its metal, on the mesh\'s own skin; it dims as it falls under a pixel', () => {
  const ear = [STUDS.ear.x + 0.006, STUDS.ear.y, STUDS.ear.z], nose = [STUDS.nose.x, STUDS.nose.y, STUDS.nose.z]
  const flip = (p: number[]) => [-p[0], p[1], p[2]]
  const st = (of: Partial<Record<LookSlot, number>>, p: number[], px?: number) => paint(of, p, { px })[3]
  assert.deepEqual([st({ earStuds: EAR_STUDS.left }, ear), st({ earStuds: EAR_STUDS.left }, flip(ear))], [1, 0])
  assert.deepEqual([st({ earStuds: EAR_STUDS.right }, ear), st({ earStuds: EAR_STUDS.right }, flip(ear))], [0, 1])
  assert.deepEqual([st({ earStuds: EAR_STUDS.both }, ear), st({ earStuds: EAR_STUDS.both }, flip(ear))], [1, 1])
  assert.deepEqual([st({ noseStud: NOSE_STUD.left }, nose), st({ noseStud: NOSE_STUD.left }, flip(nose))], [1, 0])
  assert.deepEqual([st({ noseStud: NOSE_STUD.right }, nose), st({ noseStud: NOSE_STUD.right }, flip(nose))], [0, 1])
  assert.ok(gap(paint({ earStuds: 3 }, ear), PIGMENT.metal) < 1e-6, 'its metal\'s colour')
  // Not on the side of the head behind the ear, which has the same height and depth.
  assert.equal(st({ earStuds: 3 }, [STUDS.ear.x - 0.01, STUDS.ear.y, STUDS.ear.z]), 0)
  // The mesh really has skin there: a point of the ear within the stud, and the nose's own surface through the nostril's.
  const near = (p: number[]): number => {
    let best = Infinity
    const { position: v, rig } = MESH
    const index = (MESH as unknown as { index?: ArrayLike<number> | null }).index
    const n = index ? index.length : MESH.vertexCount
    for (let t = 0; t < n; t += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => (index ? index[t + k] : t + k))
      if (rig[a * 3] !== BONE.HEAD || rig[a * 3 + 1] !== SLOT.SKIN || rig[a * 3 + 2] !== PIECE.FACE) continue
      for (let i = 0; i <= 12; i++) for (let j = 0; j <= 12 - i; j++) {
        const [u, w] = [i / 12, j / 12], k = 1 - u - w
        best = Math.min(best, Math.hypot(...[0, 1, 2].map((d) => u * v[a * 3 + d] + w * v[b * 3 + d] + k * v[c * 3 + d] - p[d])))
      }
    }
    return best
  }
  assert.ok(near(nose) < STUDS.nose.r * 0.6, `the nostril's skin is ${(near(nose) * 1000).toFixed(2)} mm from the stud`)
  assert.ok(near([0.1115, STUDS.ear.y, STUDS.ear.z]) < 0.0015, 'the lobe\'s skin at the stud')
  // Its share of a pixel, not its size, falls with distance: coverage times area holds.
  const effect = (px: number) => { let sum = 0; const n = 61, span = 0.06; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) sum += st({ earStuds: 1 }, [ear[0], ear[1] + (i / (n - 1) - 0.5) * span, ear[2] + (j / (n - 1) - 0.5) * span], px); return sum }
  for (const px of [0.002, 0.005, 0.01]) assert.ok(Math.abs(effect(px) / effect(0.0005) - 1) < 0.4, `at ${px * 1000} mm a pixel: ${(effect(px) / effect(0.0005)).toFixed(2)}`)
  assert.ok(st({ earStuds: 1 }, ear, 0.02) < 0.06, 'a far stud is a faint glint')
})

const BASE = [0.02, 0.01, 0.008], SECOND = [0.7, 0.2, 0.1]
/** faceHair() as the share of the second colour at a rest point of a piece. */
const share = (kind: number, rest: V3, piece: number = PIECE.HAIR_CAP, px = 0.0004): number => {
  const out = host.call('faceHair', BASE.map(f32), SECOND.map(f32), rest.map(f32), piece, kind, f32(px)) as number[]
  return (out[0] - f32(BASE[0])) / (f32(SECOND[0]) - f32(BASE[0]))
}
/** A point of the hair's shell at an angle round the head from the front (toward the person's left) and a height. */
const round = (a: number, y: number, r = 0.1): number[] => [r * Math.sin(a), y, r * Math.cos(a) + HIGHLIGHT_PAINT.axisZ]

test('the hair\'s second colour: none is the hair as it was; the split is the person\'s left half; the crown and the dipped ends sit where the pieces are; the front pieces frame the face; a kind past the list paints nothing', () => {
  for (const kind of [HIGHLIGHT.none, 7]) for (let k = 0; k < 24; k++) assert.deepEqual(host.call('faceHair', BASE.map(f32), SECOND.map(f32), round((k * Math.PI) / 12, 1.72).map(f32), PIECE.HAIR_CAP, kind, f32(0.001)), BASE.map(f32))
  for (let k = 1; k < 12; k++) {
    const a = (k * Math.PI) / 12
    assert.deepEqual([share(HIGHLIGHT.split, round(a, 1.72)), share(HIGHLIGHT.split, round(-a, 1.72))], [1, 0], 'the left half, front to back')
  }
  const { crown, ends, frontPieces } = HIGHLIGHT_PAINT
  assert.equal(share(HIGHLIGHT.crown, round(1, crown.from + crown.span + 0.001)), 1)
  assert.equal(share(HIGHLIGHT.crown, round(1, crown.from - 0.001)), 0)
  assert.equal(share(HIGHLIGHT.crown, round(1, crown.from + crown.span), PIECE.VOLUME), 0, 'a full rounded style\'s crown is higher')
  assert.equal(share(HIGHLIGHT.crown, round(1, crown.volumeFrom + crown.span + 0.001), PIECE.VOLUME), 1)
  // The ends: each piece below its own height; a crop has none; a bun is dipped whole.
  for (const [piece, at] of [[PIECE.LONG_HAIR, ends.longHair], [PIECE.BOB, ends.bob], [PIECE.PONYTAIL, ends.ponytail]] as const) {
    assert.equal(share(HIGHLIGHT.ends, round(3, at.top + 0.001), piece), 0)
    assert.ok(Math.abs(share(HIGHLIGHT.ends, round(3, at.top - at.span / 2), piece) - 0.5) < 0.01)
    assert.equal(share(HIGHLIGHT.ends, round(3, at.top - at.span - 0.001), piece), 1)
  }
  for (const y of [1.63, 1.7, 1.77]) {
    assert.equal(share(HIGHLIGHT.ends, round(3, y), PIECE.HAIR_CAP), 0, 'nothing on a crop')
    assert.equal(share(HIGHLIGHT.ends, round(3, y), PIECE.VOLUME), 0)
    for (const bun of [PIECE.BUN, PIECE.TOP_BUN]) assert.equal(share(HIGHLIGHT.ends, round(3, y), bun), 1)
  }
  for (const side of [-1, 1]) {
    assert.equal(share(HIGHLIGHT.frontPieces, round(side * 0.5, 1.74)), 1, 'either side of the face')
    assert.equal(share(HIGHLIGHT.frontPieces, round(side * (frontPieces.to + 0.01), 1.74)), 0, 'not the sides')
    // Under the hairline the hair begins beside the face: the lock runs on down past the temple, to the bob's end by the jaw.
    for (const piece of [PIECE.HAIR_CAP, PIECE.BOB, PIECE.VOLUME]) for (const y of [frontPieces.fall.top - frontPieces.fall.over, 1.62, 1.59]) {
      assert.equal(share(HIGHLIGHT.frontPieces, round(side * 1.3, y), piece), 1, 'beside the face')
      assert.equal(share(HIGHLIGHT.frontPieces, round(side * 1.7, y), piece), 0, 'not behind the ear')
    }
  }
  // Where a head's own hair and a bob are seen from the front below the hairline is past where the window above it ends.
  const edge = (piece: number, y: number): number => {
    let least = Infinity
    for (let x = 0.03; x < 0.12; x += 0.001) { const s = bobbed(x, y); if (s !== null && s.piece === piece) least = Math.min(least, Math.atan2(x, s.z - HIGHLIGHT_PAINT.axisZ)) }
    return least
  }
  for (const y of [1.66, 1.62]) { const from = edge(PIECE.BOB, y); assert.ok(from > frontPieces.to && from < frontPieces.to + frontPieces.fall.by - 0.2, `a bob's front edge at ${y} is ${from.toFixed(2)} rad round`) }
  assert.equal(share(HIGHLIGHT.frontPieces, round(0, 1.74)), 0, 'a parting between them')
  assert.equal(share(HIGHLIGHT.frontPieces, round(Math.PI, 1.74)), 0)
  // The pieces the ends name are the ones the mesh has, and each really reaches below where its dip begins.
  const low = (piece: number) => { let y = Infinity; for (let i = 0; i < MESH.vertexCount; i++) if (MESH.rig[i * 3 + 2] === piece) y = Math.min(y, MESH.position[i * 3 + 1]); return y }
  assert.ok(low(PIECE.LONG_HAIR) < ends.longHair.top - ends.longHair.span && low(PIECE.BOB) < ends.bob.top - ends.bob.span && low(PIECE.PONYTAIL) < ends.ponytail.top - ends.ponytail.span)
})

test('streaks and wide streaks: separate stripes round the head of uneven widths, a fifth to a half of it, that fade to their own average as a pixel grows past them and at the crown where they meet', () => {
  const mean = (kind: number, px: number, r = 0.1): number => { let sum = 0; for (let k = 0; k < 7200; k++) sum += share(kind, round((k * 2 * Math.PI) / 7200 - Math.PI, 1.72, r), PIECE.HAIR_CAP, px); return sum / 7200 }
  for (const [kind, s] of [[HIGHLIGHT.streaks, HIGHLIGHT_PAINT.streaks], [HIGHLIGHT.wideStreaks, HIGHLIGHT_PAINT.wideStreaks]] as const) {
    const sample = Array.from({ length: 7200 }, (_, k) => share(kind, round((k * 2 * Math.PI) / 7200 - Math.PI, 1.72), PIECE.HAIR_CAP, 0.0002))
    const stripes = sample.filter((v, k) => v > 0.4 && sample[(k + 7199) % 7200] <= 0.4).length
    assert.equal(stripes, s.count, 'each stripe apart from the next')
    assert.ok(Math.abs(Math.max(...sample) - HIGHLIGHT_PAINT.streakCover) < 1e-3, 'a little of the hair\'s own colour in each')
    const close = mean(kind, 0.0002), far = mean(kind, 0.05)
    assert.ok(close > 0.18 && close < 0.5, `${close.toFixed(2)} of the head`)
    assert.ok(Math.abs(far - close) < 0.06, `far off (${far.toFixed(2)}) the head keeps its average (${close.toFixed(2)})`)
    const flat = Array.from({ length: 360 }, (_, k) => share(kind, round((k * Math.PI) / 180, 1.72), PIECE.HAIR_CAP, 0.05))
    assert.ok(Math.max(...flat) - Math.min(...flat) < 1e-6, 'with no stripe left to shimmer')
    const middle = share(kind, round(1, 1.775, 0.0005), PIECE.HAIR_CAP, 0.0004)
    assert.ok(middle > 0.1 && middle < 0.6, 'and no pinwheel at the crown')
  }
  assert.ok(mean(HIGHLIGHT.wideStreaks, 0.0002) > mean(HIGHLIGHT.streaks, 0.0002))
})

test('on the long hair and a tail the stripes run straight down with the lock, a bob and a bun have their own, and the long hair\'s front pieces go on down its front', () => {
  const front = faceRings(0, SHAPE_NEUTRAL, FACE_NEUTRAL, false), side = faceRings(0, SHAPE_NEUTRAL, FACE_NEUTRAL, true)
  const { hang } = HIGHLIGHT_PAINT
  for (const [piece, rows] of [[PIECE.LONG_HAIR, hang.longHair], [PIECE.BOB, hang.bob], [PIECE.PONYTAIL, hang.ponytail], [PIECE.BUN, hang.bun]] as const) {
    const rings = front.flatMap((r, i) => (r.piece === piece ? [{ y: r.y, rx: (r.right - r.left) / 2, z: (side[i].left + side[i].right) / 2, rz: (side[i].right - side[i].left) / 2 }] : []))
    assert.ok(rings.length >= 3, 'the rings were read')
    if (rows.length > 1) for (const r of rings) {
      const [behind, wide] = hangAt(rows, r.y)
      // The bob's rings are deeper behind their centre than before it: its centre is where the two halves meet.
      if (piece !== PIECE.BOB) assert.ok(Math.abs(behind + r.z) < 0.002, `${piece} at ${r.y}: its centre is ${(-r.z).toFixed(3)} back, not ${behind.toFixed(3)}`)
      if (piece !== PIECE.BOB) assert.ok(Math.abs(wide - r.rx / r.rz) < 0.1, `${piece} at ${r.y}: ${(r.rx / r.rz).toFixed(2)} times wider than deep, not ${wide.toFixed(2)}`)
    }
    if (piece === PIECE.BOB) continue
    // A column of the loft is one angle on every ring: it keeps its colour from the first ring to the last, between them too.
    for (const kind of [HIGHLIGHT.streaks, HIGHLIGHT.wideStreaks]) {
      let bent = 0, lit = 0
      for (let k = 0; k < 360; k++) {
        const th = ((k + 0.5) * Math.PI) / 180, seen: number[] = []
        for (let i = 1; i < rings.length; i++) for (const t of [0, 0.5, 1]) {
          const mix = (a: number, b: number) => a + (b - a) * t, a = rings[i - 1], b = rings[i]
          seen.push(share(kind, [mix(a.rx, b.rx) * Math.sin(th), mix(a.y, b.y), mix(a.z, b.z) + mix(a.rz, b.rz) * Math.cos(th)], piece, 0.0002))
        }
        if (Math.max(...seen) - Math.min(...seen) > 0.4) bent++
        if (seen[0] > 0.4) lit++
      }
      // A tail is drawn as if as deep as it is wide: a millimetre's drift at a stripe's edge. A bun is a coil, its stripes too.
      if (piece !== PIECE.BUN) assert.ok(bent < (piece === PIECE.LONG_HAIR ? 26 : 90), `piece ${piece}: ${bent} of 360 columns change colour on the way down`)
      assert.ok(lit > 40 && lit < 220, `piece ${piece}: ${lit} of 360 columns take the second colour`)
    }
  }
  // The front pieces: beside the neck on both sides, all the way down, and not at the back.
  for (const y of [1.62, 1.5, 1.4]) for (const s of [-1, 1]) {
    const [behind, wide] = hangAt(hang.longHair, y), rx = 0.11
    const at = (th: number): V3 => [s * rx * Math.sin(th), y, -behind + (rx / wide) * Math.cos(th)]
    assert.equal(share(HIGHLIGHT.frontPieces, at(0.6), PIECE.LONG_HAIR), 1)
    assert.equal(share(HIGHLIGHT.frontPieces, at(2.5), PIECE.LONG_HAIR), 0)
  }
  for (const piece of [PIECE.PONYTAIL, PIECE.BUN]) assert.equal(share(HIGHLIGHT.frontPieces, [0.02, 1.68, -0.1], piece), 0, 'gathered hair has none')
})

test('FACE_INCLUDES: every faceX( and crowdHash( call in each function is an include of it (transitively), every include is a function, and the three the crowd calls reach them all', () => {
  const parts = new Map([...FACE_WGSL.matchAll(/fn (\w+)\(/g)].map((m, i, all) => [m[1], FACE_WGSL.slice(m.index, all[i + 1]?.index ?? FACE_WGSL.length)]))
  assert.deepEqual([...parts.keys()], ['faceSpot', 'faceLine', 'faceTint', 'faceScar', 'faceSkin', 'faceHair'])
  const reach = (name: string, seen = new Set<string>()): Set<string> => {
    for (const inc of FACE_INCLUDES[name] ?? []) if (!seen.has(inc)) { seen.add(inc); reach(inc, seen) }
    return seen
  }
  for (const [name, text] of parts) {
    const calls = new Set([...text.slice(text.indexOf('{')).matchAll(/\b(face\w+|crowdHash)\(/g)].map((m) => m[1]))
    const included = reach(name)
    for (const c of calls) assert.ok(included.has(c), `${name} calls ${c}, which FACE_INCLUDES does not reach from it`)
    for (const inc of FACE_INCLUDES[name] ?? []) assert.ok(parts.has(inc) || inc === 'crowdHash', `${name} includes ${inc}, which is no function`)
  }
  const used = new Set(['faceScar', 'faceSkin', 'faceHair', ...['faceScar', 'faceSkin', 'faceHair'].flatMap((n) => [...reach(n)])])
  for (const name of parts.keys()) assert.ok(used.has(name), `${name} is reached`)
})

/** The words WGSL reserves, read from the tattoo module's test so the two lists stay one. */
const RESERVED = new Set((read('./tattoo.test.ts').match(/const RESERVED = new Set\(\('([^']+)'/)?.[1] ?? '').split(/\s+/))

test('source hygiene: the WGSL uses nothing wgslHost.ts or a GPU compiler would refuse, carries no comment and no non-finite number, raises only what cannot be negative, and keeps its size', () => {
  for (const banned of [/\bfract\(/, /\bsmoothstep\(/, /\bstep\(/, /\bdpdx/, /\bdpdy/, /\bfwidth/, /--/, /\/\//, /\/\*/, /NaN|Infinity|undefined/]) assert.doesNotMatch(FACE_WGSL, banned, String(banned))
  assert.ok(RESERVED.size > 100, 'the reserved words were read')
  const declared = new Set<string>()
  for (const m of FACE_WGSL.matchAll(/\b(?:let|var)\s*(\w+)\s*=/g)) declared.add(m[1])
  for (const m of FACE_WGSL.matchAll(/fn \w+\(([^)]*)\)/g)) for (const p of m[1].split(',')) declared.add(p.split(':')[0].trim())
  assert.ok(declared.has('sc') && declared.has('shift'), 'the names were read')
  for (const name of declared) assert.ok(!RESERVED.has(name), `${name} is a reserved word`)
  assert.doesNotMatch(FACE_WGSL, /\blet \w+=array</, 'an array indexed at run time is a var')
  assert.equal([...FACE_WGSL.matchAll(/\bpow\(max\(/g)].length, [...FACE_WGSL.matchAll(/\bpow\(/g)].length)
  for (const m of FACE_WGSL.matchAll(/\bsqrt\((\w+)/g)) assert.ok(m[1] === 'ys' || m[1] === 'max', `sqrt of ${m[1]}: never of a negative`)
  assert.ok(FACE_WGSL.length < 6_600, `the module is ${FACE_WGSL.length} characters: the near fragment has room for about 13 thousand more (shadowShaders.test.ts NEAR_TARGET)`)
})
