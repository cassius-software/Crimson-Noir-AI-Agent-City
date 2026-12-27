// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It holds the card's face picture (facePreview.ts) to the face the city paints: the person's
 * left on the viewer's right, every mark on the drawn head whatever the sliders say, the eye makeup round each eye, the
 * colours faceMarks.ts gives, the hair's second colour where the shader's own text puts it (crowdFace.ts, run through
 * wgslHost.ts), nothing drawn for a row that is off, no number an SVG would refuse, and a sentence that says what is
 * there in plain words.
 * What breaks if it is removed? A slider could carry a mole off the cheek, or the card could put a scar on the wrong
 * side of a face, and the first to see it would be the person whose face it is.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { crowdHash } from '../03_Spawn_Agents/crowdBody.ts'
import { FACE_WGSL } from '../03_Spawn_Agents/crowdFace.ts'
import {
  EYE_PAINT, FACE_FRAME, HIGHLIGHT_PAINT, MOLE_SPOTS, STUDS, birthmarkSwatch, blushSwatch, linearOf, lipSwatch, lumaOf, mixOf, moleSwatch, restOf, scarSwatch, swatchOf,
} from '../03_Spawn_Agents/faceMarks.ts'
import { FACE, FACE_NEUTRAL, PIECE, SHAPE_NEUTRAL, SLOT, faceRings } from '../03_Spawn_Agents/humanoid.ts'
import {
  DYED_BROW, EAR_STUDS, HAIR, HEADPHONES, HEADWEAR, HEARING, HIGHLIGHT, LIP_FINISH_COVER, LOOK_PALETTE, NOSE_STUD, bodyShapeOf, faceShapeOf, lookFromSeed, lookOptions, lookSwatch, validateLook,
  type Look, type LookBody, type LookSlot,
} from '../03_Spawn_Agents/look.ts'
import { compileWgsl } from '../03_Spawn_Agents/wgslHost.ts'
import {
  NATURAL_HAIR_NAMES, STREET_IRIS, describeFace, describeProfile, faceColours, facePreview, frontOf, hairMix, profileOf, type FaceMark, type FaceRing, type FaceView,
} from './facePreview.ts'

/** The rows this picture was made for. */
const ROWS: readonly LookSlot[] = [
  'highlight', 'highlightColour', 'iris', 'irisLeft', 'lipColour', 'lipFinish', 'eyeMakeup', 'eyeShade', 'blush', 'blushPlace', 'mole', 'scar', 'scarTone', 'birthmark', 'birthmarkTone',
  'earStuds', 'noseStud', 'studMetal',
]
/** A plain look: short dark brown hair, nothing on the face, every slider in its middle. */
const PLAIN: Look = Object.freeze({
  ...lookFromSeed(3), body: 0, height: 14, mass: 8, muscle: 8, head: 4, posture: 8, brow: 8, jaw: 8, chin: 8, cheek: 8, nose: 8, eyes: 8, lips: 8, skin: 10,
  hairStyle: HAIR.short, hairColour: 2, headwear: 0, facialHair: 0, hearing: 0, headphones: 0, eyewear: 0, ...Object.fromEntries(ROWS.map((r) => [r, 0])),
})
const look = (over: Partial<Look>): Look => {
  const made = validateLook({ ...PLAIN, ...over })
  assert.ok(made, `a look of the wardrobe: ${JSON.stringify(over)}`)
  return made
}
const count = (slot: LookSlot, body: LookBody = 0): number => lookOptions(body, slot).length
const indexOf = (slot: LookSlot, name: string): number => {
  const i = lookOptions(0, slot).findIndex((o) => o.name === name)
  assert.ok(i >= 0, `${slot} has ${name}`)
  return i
}
const hex6 = (n: number): string => `#${n.toString(16).padStart(6, '0')}`
const near = (a: number, b: number, by: number, what: string) => assert.ok(Math.abs(a - b) <= by, `${what}: ${a} is not within ${by} of ${b}`)

/** Points on a mark's outline (a line's with its width), in the picture's space. */
function outline(m: FaceMark): [number, number][] {
  const round8 = Array.from({ length: 16 }, (_, i) => (i / 8) * Math.PI)
  switch (m.kind) {
    case 'circle': return round8.map((t) => [m.cx + m.r * Math.cos(t), m.cy + m.r * Math.sin(t)])
    case 'ellipse': {
      const c = Math.cos((m.turn * Math.PI) / 180), s = Math.sin((m.turn * Math.PI) / 180)
      return round8.map((t) => [m.cx + m.rx * Math.cos(t) * c - m.ry * Math.sin(t) * s, m.cy + m.rx * Math.cos(t) * s + m.ry * Math.sin(t) * c])
    }
    case 'line': return [[m.x1, m.y1], [m.x2, m.y2]].flatMap(([x, y]) => round8.map((t) => [x + (m.width / 2) * Math.cos(t), y + (m.width / 2) * Math.sin(t)] as [number, number]))
    case 'path': {
      assert.match(m.d, /^M-?[\d.]+ -?[\d.]+(L-?[\d.]+ -?[\d.]+)+Z$/, 'a path is one closed polygon in plain decimals')
      return [...m.d.matchAll(/[ML](\S+?) ([^LZ]+)/g)].map((p) => [Number(p[1]), Number(p[2])])
    }
  }
}
const centre = (points: readonly [number, number][]): [number, number] => {
  const xs = points.map((p) => p[0]), ys = points.map((p) => p[1])
  return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2]
}
const marksOf = (l: Look, slot: LookSlot): FaceMark[] => frontOf(l).marks.filter((m) => m.slot === slot)
const tubes = (view: FaceView, keep: (r: FaceRing) => boolean): FaceRing[][] => {
  const by = new Map<number, FaceRing[]>()
  for (const r of view.rings) if (keep(r)) by.set(r.tube, [...(by.get(r.tube) ?? []), r])
  return [...by.values()]
}
/** Whether a point of the picture is on one of the tubes' bands. */
const inside = (bands: readonly FaceRing[][], [x, y]: [number, number]): boolean => bands.some((rings) => rings.some((b, i) => {
  if (i === 0) return false
  const p = rings[i - 1]
  const t = (-y - p.y) / (b.y - p.y)
  return t >= 0 && t <= 1 && x >= p.left + (b.left - p.left) * t && x <= p.right + (b.right - p.right) * t
}))
const skin = (r: FaceRing): boolean => r.slot === SLOT.SKIN

test('the person\'s left is on the viewer\'s right: the left ear, the left eye\'s own colour, a mole, a scar and a stud on the left, and the split half', () => {
  const l = look({ iris: 6, irisLeft: 7, mole: 3, scar: 5, earStuds: 1, noseStud: 1, highlight: HIGHLIGHT.split, highlightColour: 12 })
  const ear = faceRings(0, bodyShapeOf(l), faceShapeOf(l), false).filter((r) => r.piece === PIECE.FACE && r.slot === SLOT.SKIN && r.left > 0.05)
  assert.equal(ear.length, 2)
  const [stud] = marksOf(l, 'earStuds')
  assert.ok(stud.kind === 'circle')
  assert.ok(stud.cx > ear[0].left && stud.cx + stud.r <= ear[0].right + 1e-4 && -stud.cy > ear[0].y && -stud.cy < ear[1].y, 'the left stud is on the left ear\'s own rings')
  for (const slot of ['mole', 'scar', 'noseStud'] as const) for (const m of marksOf(l, slot)) assert.ok(centre(outline(m))[0] > 0, slot)
  for (const [slot, over] of [['mole', { mole: 4 }], ['scar', { scar: 6 }], ['noseStud', { noseStud: 2 }], ['earStuds', { earStuds: 2 }]] as const) {
    for (const m of marksOf(look(over), slot)) assert.ok(centre(outline(m))[0] < 0, `${slot} on the right`)
  }
  const irises = tubes(frontOf(l), (r) => r.slot === SLOT.IRIS)
  assert.equal(irises.length, 2)
  for (const [r] of irises) assert.equal(r.fill, hex6(lookOptions(0, 'iris')[r.left > 0 ? 7 : 6].hex!))
})

test('every mark is on the drawn head, at any head size, jaw, cheek and posture, on all four bodies', () => {
  // Eight faces between them wear every mark, place and shape there is.
  const faces = Array.from({ length: 8 }, (_, i): Partial<Look> => ({
    mole: Math.min(i + 1, 7), scar: i + 1, birthmark: (i % 5) + 1, blush: 1, blushPlace: i % 3, eyeMakeup: (i % 4) + 1, earStuds: 3, noseStud: (i % 2) + 1,
  }))
  assert.deepEqual([count('mole'), count('scar'), count('birthmark'), count('blushPlace'), count('eyeMakeup')], [8, 9, 6, 3, 5])
  let seen = 0
  for (const body of [0, 1, 2, 3]) for (const head of [0, 4, 7]) for (const jaw of [0, 8, 15]) for (const cheek of [0, 15]) for (const posture of [0, 15]) {
    const other = { body, bottom: 0, top: 0, shirt: 0, shoes: 0, head, jaw, cheek, posture, height: head * 4, mass: jaw, eyes: cheek, nose: jaw, brow: cheek }
    for (const over of faces) {
      const view = frontOf({ ...PLAIN, ...other, ...over })
      const bands = tubes(view, skin)
      assert.equal(new Set(view.marks.map((m) => m.slot)).size, 7)
      for (const m of view.marks) for (const p of outline(m)) {
        // An ear stud touches the ear's edge: a hair's breadth is the two roundings'.
        if (!inside(bands, p) && !inside(bands, [p[0] - Math.sign(p[0]) * 2e-5, p[1]])) assert.fail(`${m.slot} ${JSON.stringify({ ...other, ...over })}: ${p}`)
        seen++
      }
    }
  }
  assert.ok(seen > 100_000)
})

test('the marks move with the head: at the middle sliders they stand where faceMarks.ts puts them, a cheek raised lifts the cheek and not the lip, and a brow\'s scar parts the brow on its own rings', () => {
  const base = { height: 0, body: 0 }
  // The base person: 1.75 m is between two steps of the stature, so the rest place is scaled by the look's own.
  const shape = bodyShapeOf(look(base))
  const scale = shape.height / SHAPE_NEUTRAL.height
  for (let i = 1; i <= MOLE_SPOTS.length; i++) {
    const [m] = marksOf(look({ ...base, mole: i }), 'mole')
    assert.ok(m.kind === 'circle')
    const [x, y] = restOf(MOLE_SPOTS[i - 1])
    const f = faceRings(0, shape, FACE_NEUTRAL)[2].right / faceRings(0, SHAPE_NEUTRAL, FACE_NEUTRAL)[2].right
    near(m.cx, x * f, 2e-4, `mole ${i} across`)
    near(-m.cy, y * scale, 1.5e-3, `mole ${i} up`)
  }
  const up = (over: Partial<Look>) => { const m = marksOf(look(over), 'mole')[0]; assert.ok(m.kind === 'circle'); return -m.cy }
  assert.ok(up({ mole: 5, cheek: 15 }) - up({ mole: 5, cheek: 0 }) > 0.001, 'the cheekbone\'s mole rises with the cheek')
  near(up({ mole: 1, cheek: 15 }), up({ mole: 1, cheek: 0 }), 6e-4, 'the lip\'s mole stays')
  for (const scar of [1, 2]) for (const brow of [0, 15]) {
    const l = look({ scar, brow })
    const [on, cut, ...rest] = marksOf(l, 'scar')
    assert.equal(rest.length, 0)
    assert.ok(on.kind === 'line' && cut.kind === 'line' && cut.order > 4 && on.order < 4)
    const rings = tubes(frontOf(l), (r) => r.slot === SLOT.HAIR && r.piece === PIECE.FACE).find(([r]) => (r.left > 0) === (scar === 1))!
    near(-cut.y1, rings[0].y, 1e-4, 'from the brow\'s lower edge')
    near(-cut.y2, rings[1].y, 1e-4, 'to its upper one')
    for (const x of [cut.x1, cut.x2]) assert.ok(x > rings[0].left && x < rings[0].right)
  }
  for (const scar of [3, 4, 5, 6, 7, 8]) assert.equal(marksOf(look({ scar }), 'scar').length, 1)
})

test('the eye makeup is centred on each eye\'s own rings at both ends of the eyes slider, grows out of the eye white, and wings outward', () => {
  for (const eyes of [0, 8, 15]) for (const posture of [0, 15]) for (const eyeMakeup of [1, 2, 3, 4]) {
    const l = look({ eyes, posture, eyeMakeup, eyeShade: 3 })
    const marks = marksOf(l, 'eyeMakeup')
    for (const side of [1, -1]) {
      const white = tubes(frontOf(l), (r) => r.slot === SLOT.EYE).find(([r]) => Math.sign(r.left) === side)!
      const x = (white[1].left + white[1].right) / 2, y = (white[0].y + white[white.length - 1].y) / 2
      const mine = marks.filter((m) => Math.sign(centre(outline(m))[0]) === side)
      assert.equal(mine.length, marks.length / 2)
      const [cx, cy] = centre(outline(mine[0]))
      if (eyeMakeup === 1) {
        near(cx, x + side * EYE_PAINT.wash.at[0] * FACE_FRAME.u, 4e-4, 'the wash across')
        assert.ok(-cy > y + 0.005 && -cy < y + 0.015, 'the wash is on the upper lid')
      } else {
        near(cx, x, 1e-4, `makeup ${eyeMakeup} at eyes ${eyes}`)
        if (eyeMakeup === 4) near(-cy, y, 2e-3, 'the smoky surround is all round')
        const w = outline(mine[0]).map((p) => p[0])
        assert.ok(Math.min(...w) < white[1].left && Math.max(...w) > white[1].right, 'wider than the white')
      }
      if (eyeMakeup === 3) assert.ok(outline(mine[1]).every((p) => side * p[0] > side * x) && outline(mine[1]).some((p) => side * (p[0] - x) > 0.019), 'the wing is at the outer corner')
    }
  }
  const x = (eyes: number) => Math.max(...outline(marksOf(look({ eyes, eyeMakeup: 2 }), 'eyeMakeup')[0]).map((p) => p[0]))
  assert.ok(x(15) - x(0) > FACE.eyes.spread)
})

test('nothing is drawn for a row that is off, whatever its follower says, and studs under a scarf, a full rounded style or headphones are not drawn', () => {
  const none = look({ eyeShade: 3, blushPlace: 2, scarTone: 1, birthmarkTone: 2, studMetal: 1, highlightColour: 12, lipFinish: 2 })
  for (const view of [frontOf(none), profileOf(none), profileOf(none, 'right')]) {
    assert.deepEqual(view.marks, [])
    assert.deepEqual(view.gradients, [])
    for (const r of view.rings) assert.equal(r.gradient, null)
  }
  for (const over of [{ headwear: HEADWEAR.hijab }, { hairStyle: HAIR.afro }, { headphones: HEADPHONES.overEar }, { headphones: HEADPHONES.onEar }]) {
    const p = facePreview(look({ earStuds: 3, ...over }))
    assert.deepEqual([...p.front.marks, ...p.profile.marks], [], JSON.stringify(over))
    assert.doesNotMatch(p.description, /stud/)
  }
  assert.equal(frontOf(look({ earStuds: 3, headphones: HEADPHONES.earbuds })).marks.length, 2)
})

test('a profile shows its own side alone: the studs there on their own rings, the half of a split there, and the left side drawn mirrored', () => {
  const l = look({ earStuds: 1, noseStud: 2, mole: 3, eyeMakeup: 4, blush: 1, highlight: HIGHLIGHT.split, highlightColour: 12, studMetal: 2 })
  const left = profileOf(l), right = profileOf(l, 'right')
  assert.deepEqual([left.mirrored, right.mirrored, frontOf(l).mirrored], [true, false, false])
  assert.deepEqual(left.marks.map((m) => m.slot), ['earStuds'])
  assert.deepEqual(right.marks.map((m) => m.slot), ['noseStud'])
  const cap = (v: FaceView) => v.rings.find((r) => r.piece === PIECE.HAIR_CAP)!
  assert.deepEqual([cap(left).fill, cap(left).gradient], [faceColours(l).highlight, null])
  assert.deepEqual([cap(right).fill, cap(right).gradient], [faceColours(l).hair, null])
  for (const nose of [0, 15]) for (const posture of [0, 8, 15]) {
    const v = profileOf(look({ nose, posture, earStuds: 3, noseStud: 1 }))
    for (const m of v.marks) assert.ok(outline(m).every((p) => inside(tubes(v, (r) => skin(r) && r.piece === PIECE.FACE), p)), `${m.slot} at nose ${nose}, posture ${posture}`)
    const ear = v.rings.find((r) => r.piece === PIECE.FACE && r.depth === 3.5)
    assert.ok(ear && v.marks[0].order > ear.depth, 'the ear is over the hair and its stud over the ear')
  }
  assert.ok(STUDS.ear.r > STUDS.nose.r)
})

test('the colours are faceMarks.ts\'s own: the lips, the mole, the scar, the birthmark, the blush, the eye makeup, the metals, and the irises', () => {
  for (const s of [0, 6, 8, 12, 17]) {
    const tone = lookOptions(0, 'skin')[s].hex!
    const l = look({ skin: s, lipColour: 6, lipFinish: 1, mole: 3, scar: 5, scarTone: 0, birthmark: 1, birthmarkTone: 2, blush: 3, eyeMakeup: 2, eyeShade: 4, earStuds: 3, studMetal: 3 })
    const fill = (slot: LookSlot) => new Set(marksOf(l, slot).map((m) => m.fill))
    assert.deepEqual(fill('mole'), new Set([hex6(moleSwatch(tone))]))
    assert.deepEqual(fill('scar'), new Set([hex6(scarSwatch(tone, 0))]))
    assert.deepEqual(fill('birthmark'), new Set([hex6(birthmarkSwatch(tone, 2))]))
    assert.deepEqual(fill('blush'), new Set([hex6(blushSwatch(tone, lookSwatch(l, 'blush')!))]))
    assert.deepEqual(fill('earStuds'), new Set([hex6(LOOK_PALETTE.metals[3])]))
    assert.deepEqual(fill('eyeMakeup'), new Set([hex6(swatchOf(mixOf(linearOf(tone), linearOf(LOOK_PALETTE.shades[4]), EYE_PAINT.line.cover)))]))
    const wash = marksOf(look({ skin: s, eyeMakeup: 1, eyeShade: 6 }), 'eyeMakeup')[0]
    assert.equal(wash.fill, hex6(swatchOf(mixOf(linearOf(tone), linearOf(LOOK_PALETTE.shades[6]), EYE_PAINT.wash.base + EYE_PAINT.wash.range * (1 - Math.sqrt(lumaOf(linearOf(tone))))))))
    assert.equal(faceColours(l).lips, hex6(lipSwatch(tone, LOOK_PALETTE.lips[5], LIP_FINISH_COVER[1])))
    assert.equal(faceColours(look({ skin: s, lipFinish: 2 })).lips, hex6(lipSwatch(tone, 0xffffff, 0)), 'a bare lip is the lip\'s own tone, whatever its finish')
    for (const r of frontOf(l).rings) if (r.slot === SLOT.LIP) assert.equal(r.fill, faceColours(l).lips)
  }
  // The irises: the street's neutral, one colour, the left's own.
  const eyes = (over: Partial<Look>) => { const c = faceColours(look(over)); return [c.irisRight, c.irisLeft] }
  assert.deepEqual(eyes({}), [STREET_IRIS, STREET_IRIS])
  assert.deepEqual(eyes({ iris: 6 }), [hex6(LOOK_PALETTE.eyes[5]), hex6(LOOK_PALETTE.eyes[5])])
  assert.deepEqual(eyes({ iris: 6, irisLeft: 2 }), [hex6(LOOK_PALETTE.eyes[5]), hex6(LOOK_PALETTE.eyes[1])])
  assert.deepEqual(eyes({ irisLeft: 2 }), [STREET_IRIS, hex6(LOOK_PALETTE.eyes[1])])
  // A dye is on the head's hair alone.
  const dyed = frontOf(look({ hairColour: 13, facialHair: 6 }))
  for (const r of dyed.rings) if (r.slot === SLOT.HAIR) assert.equal(r.fill, hex6(r.piece === PIECE.HAIR_CAP ? LOOK_PALETTE.dyes[4] : LOOK_PALETTE.hair[DYED_BROW]))
  for (const r of frontOf(look({ hairColour: 5 })).rings) if (r.slot === SLOT.HAIR) assert.equal(r.fill, hex6(LOOK_PALETTE.hair[5]))
  // Nested outlines add up to their full colour in the middle: the last is opaque.
  for (const over of [{ birthmark: 1 }, { eyeMakeup: 4 }, { blush: 1, blushPlace: 2 }]) assert.equal(frontOf(look(over)).marks.at(-1)!.opacity, 1)
})

test('hairMix() is the shader\'s faceHair: the same share of the second colour for every pattern, piece and place', () => {
  const host = compileWgsl((crowdHash as unknown as { code: string }).code + FACE_WGSL)
  const f = Math.fround
  let checked = 0, off = 0
  for (const kind of [0, 1, 2, 3, 4, 5, 6]) for (const piece of [PIECE.HAIR_CAP, PIECE.LONG_HAIR, PIECE.BOB, PIECE.BUN, PIECE.VOLUME, PIECE.TOP_BUN, PIECE.PONYTAIL]) {
    for (let k = 0; k < 120; k++) {
      const th = (k / 120) * Math.PI * 2 + 0.013, y = 1.4 + (k % 12) * 0.04
      const x = 0.1 * Math.sin(th), z = HIGHLIGHT_PAINT.axisZ + 0.1 * Math.cos(th)
      const [c] = host.call('faceHair', [0, 0, 0], [1, 1, 1], [f(x), f(y), f(z)], piece, kind, f(1e-6)) as number[]
      checked++
      if (Math.abs(c - hairMix(kind, piece, x, y, z)) > 1e-3) off++
    }
  }
  assert.equal(off, 0, `${off} of ${checked} differ`)
})

test('the hair\'s gradients sit where HIGHLIGHT_PAINT says: the split at the middle, the crown and the ends at their heights, the front pieces between their angles, the stripes by the hash', () => {
  const gradient = (l: Look, piece: number, view = frontOf(l)) => {
    const ring = view.rings.find((r) => r.piece === piece)!
    const g = view.gradients.find((v) => v.key === ring.gradient)
    if (g) {
      assert.equal(g.stops[0].offset, 0)
      assert.equal(g.stops.at(-1)!.offset, 1)
      g.stops.forEach((s, i) => assert.ok(i === 0 || s.offset >= g.stops[i - 1].offset, 'the stops run in order'))
    }
    return { ring, g }
  }
  const style = (name: string) => indexOf('hairStyle', name)
  const dye = { hairColour: 0, highlightColour: 12 }
  const second = hex6(LOOK_PALETTE.dyes[3]), base = hex6(LOOK_PALETTE.hair[0])

  const split = gradient(look({ ...dye, highlight: HIGHLIGHT.split }), PIECE.HAIR_CAP).g!
  assert.deepEqual(split.stops.map((s) => s.colour), [base, base, second, second])
  near(split.x1 + (split.x2 - split.x1) * split.stops[1].offset, 0, 1e-4, 'the parting')
  assert.ok(split.x1 < 0 && split.x2 > 0)

  // The heights, on a base head as tall as the look's.
  const l0 = look({ ...dye })
  const tall = bodyShapeOf(l0).height / SHAPE_NEUTRAL.height * (1 + (bodyShapeOf(l0).head - 0.5) * 0.16)
  const neck = 1.5
  const crownOf = (l: Look, piece: number) => gradient(l, piece).g!
  const heights = (g: { y1: number; y2: number }) => [-g.y1, -g.y2]
  const { crown, ends } = HIGHLIGHT_PAINT
  const cap = crownOf(look({ ...dye, highlight: HIGHLIGHT.crown }), PIECE.HAIR_CAP)
  const afro = crownOf(look({ ...dye, hairStyle: HAIR.afro, highlight: HIGHLIGHT.crown }), PIECE.VOLUME)
  assert.ok(cap.stops[0].colour === base && cap.stops.at(-1)!.colour === second)
  near((heights(cap)[1] - heights(cap)[0]) / tall, crown.span, 1e-3, 'the crown\'s span')
  near((heights(afro)[0] - heights(cap)[0]) / tall, crown.volumeFrom - crown.from, 1e-3, 'a full rounded style\'s crown starts higher')
  assert.ok(heights(cap)[0] > neck)
  const long = crownOf(look({ ...dye, hairStyle: HAIR.long, highlight: HIGHLIGHT.ends }), PIECE.LONG_HAIR)
  const bob = crownOf(look({ ...dye, hairStyle: HAIR.bob, highlight: HIGHLIGHT.ends }), PIECE.BOB)
  near((heights(bob)[0] - heights(bob)[1]) / tall, ends.bob.span, 1e-3, 'the bob\'s ends')
  near((heights(long)[0] - heights(long)[1]) / tall, ends.longHair.span, 6e-3, 'the long hair\'s ends')
  assert.ok(crownOf(look({ ...dye, hairStyle: style('ponytail'), highlight: HIGHLIGHT.ends }), PIECE.PONYTAIL))
  assert.equal(gradient(look({ ...dye, hairStyle: HAIR.bun, highlight: HIGHLIGHT.ends }), PIECE.BUN).ring.fill, second, 'a bun is dipped whole')
  assert.equal(gradient(look({ ...dye, hairStyle: style('top knot'), highlight: HIGHLIGHT.ends }), PIECE.TOP_BUN).ring.fill, second)
  const crop = gradient(look({ ...dye, highlight: HIGHLIGHT.ends }), PIECE.HAIR_CAP)
  assert.deepEqual([crop.ring.fill, crop.ring.gradient], [base, null], 'a crop has no ends')

  // Across the cap from the front: a place at x is the angle whose sine is x over the hair's half-width.
  const at = (g: { x1: number; x2: number; stops: readonly { offset: number; colour: string }[] }, x: number): string => {
    const t = (x - g.x1) / (g.x2 - g.x1)
    return g.stops[Math.max(0, g.stops.findLastIndex((s) => s.offset <= t))].colour
  }
  const front = crownOf(look({ ...dye, highlight: HIGHLIGHT.frontPieces }), PIECE.HAIR_CAP)
  for (const side of [1, -1]) {
    assert.equal(at(front, side * front.x2 * Math.sin(0.5)), second, 'between the two angles')
    assert.equal(at(front, side * front.x2 * Math.sin(1.1)), base, 'past them')
  }
  assert.equal(at(front, 0.001), base, 'and not over the middle')
  for (const kind of [HIGHLIGHT.streaks, HIGHLIGHT.wideStreaks]) {
    const mixed = hex6(swatchOf(mixOf(linearOf(LOOK_PALETTE.hair[0]), linearOf(LOOK_PALETTE.dyes[3]), HIGHLIGHT_PAINT.streakCover)))
    const l = look({ ...dye, highlight: kind })
    const f = crownOf(l, PIECE.HAIR_CAP), p = gradient(l, PIECE.HAIR_CAP, profileOf(l)).g!
    const want = (th: number) => (hairMix(kind, PIECE.HAIR_CAP, Math.sin(th), 1.75, HIGHLIGHT_PAINT.axisZ + Math.cos(th)) > 0 ? mixed : base)
    // The cap's ring is a circle to within a twentieth, so a stripe's edge may stand two degrees off a circle's.
    const stands = (seen: string, th: number, what: string) => assert.ok([-0.035, 0, 0.035].some((d) => want(th + d) === seen), `${what}, the stripes of ${kind} at ${th}`)
    for (let a = -1.4; a <= 1.4; a += 0.02) {
      stands(at(f, f.x2 * Math.sin(a)), a, 'front')
      stands(at(p, (p.x1 + p.x2) / 2 + ((p.x2 - p.x1) / 2) * Math.cos(a + Math.PI / 2)), a + Math.PI / 2, 'profile')
    }
    assert.ok(new Set(f.stops.map((s) => s.colour)).size === 2 && f.stops.length > (kind === HIGHLIGHT.streaks ? 30 : 12))
  }
})

test('the open face: a head scarf and a full rounded style stand behind the skull under the hairline, the nose under the makeup, and nothing not worn is in the picture', () => {
  for (const [over, piece] of [[{ headwear: HEADWEAR.hijab }, PIECE.WRAP], [{ hairStyle: HAIR.afro }, PIECE.VOLUME]] as const) {
    const v = frontOf(look(over))
    const mine = v.rings.filter((r) => r.piece === piece)
    assert.ok(mine.some((r) => r.depth === 0) && mine.at(-1)!.depth === 3)
    const brow = v.rings.find((r) => r.piece === PIECE.FACE && r.slot === SLOT.HAIR)!
    for (const r of mine) if (r.y < brow.y) assert.equal(r.depth, 0)
  }
  const v = frontOf(look({ hairStyle: HAIR.bald, noseStud: 1 }))
  assert.ok(v.rings.every((r) => r.piece === PIECE.NONE || r.piece === PIECE.FACE))
  const nose = v.rings.filter((r) => r.piece === PIECE.FACE && r.slot === SLOT.SKIN && Math.abs(r.left + r.right) < 1e-6)
  assert.ok(nose.length === 5 && nose.every((r) => r.depth < v.marks[0].order))
})

const BANNED = /\b(matrix|target|ragdoll|flaw\w*|blemish\w*|imperfect\w*|defect\w*|damage\w*|disfigur\w*|deform\w*|abnormal\w*|odd|mismatched|exotic|battle|menacing|mysterious|gypsy|tribal|ethnic)\b|\u2014|#|undefined|null/i

test('describeFace() says what is chosen in one plain sentence', () => {
  const says = (over: Partial<Look>, words: string) => assert.equal(describeFace(look(over)), words)
  const hair = (name: string) => indexOf('hairStyle', name)
  const colour = (name: string) => indexOf('hairColour', name)
  says({}, 'Short dark brown hair.')
  says({ hairColour: colour('copper'), highlight: 2, highlightColour: colour('violet'), iris: indexOf('iris', 'green'), eyeMakeup: 3, lipColour: indexOf('lipColour', 'true red'), mole: 3, earStuds: 3, studMetal: 2 },
    'Short copper hair with wide violet streaks, green eyes, a winged line, true red lips, a mole on the left cheek and silver studs in both ears.')
  says({ hairStyle: HAIR.bald, iris: indexOf('iris', 'brown'), irisLeft: indexOf('irisLeft', 'blue') }, 'A bald head, a brown right eye and a blue left eye.')
  says({ hairStyle: HAIR.long, hairColour: 0, headwear: HEADWEAR.beanie, irisLeft: indexOf('irisLeft', 'amber'), facialHair: 6 }, 'Long black hair under a beanie, a long beard and an amber left eye.')
  // What the picture does not draw is not said to be in it: a moustache, a kippah.
  says({ facialHair: 2, iris: indexOf('iris', 'green') }, 'Short dark brown hair and green eyes. On the street also a moustache.')
  says({ hairStyle: HAIR.bald, headwear: HEADWEAR.kippah, facialHair: 5 }, 'A bald head. On the street also a kippah and a full beard.')
  says({ headwear: HEADWEAR.hijab, highlight: 1, highlightColour: 9, eyeMakeup: 4, eyeShade: 3, lipFinish: 1 }, 'A hijab over the hair, smoky eye makeup in plum and matte lips.')
  says({ hairStyle: HAIR.bald, headwear: HEADWEAR.flatCap }, 'A bald head under a flat cap.')
  says({ hairStyle: hair('box braids'), hairColour: 4, highlight: 6, highlightColour: colour('teal'), blush: 2, blushPlace: 1, scar: 2 }, 'Auburn box braids with dipped teal ends, peach blush along the cheekbones and a scar through the right brow.')
  says({ hairStyle: hair('bun with fade'), highlight: 5, highlightColour: colour('platinum'), birthmark: 5, birthmarkTone: 1, noseStud: 2, studMetal: 4 }, 'A dark brown bun with a fade and platinum at the crown, a wine birthmark by the left brow and a black steel stud on the right of the nose.')
  says({ hairStyle: hair('short locs'), highlight: 4, highlightColour: colour('rose'), eyeMakeup: 1, eyeShade: 6, earStuds: 1 }, 'Short dark brown locs with the left half in rose, a soft wash of lilac over the eyelids and a yellow gold stud in the left ear.')
  says({ highlight: 6, highlightColour: 9, eyeMakeup: 2, eyeShade: 1, eyewear: 1, lipFinish: 2, lipColour: 11 }, 'Short dark brown hair, glasses, an upper line in dark brown and glossy wine lips.')
  says({ highlight: 1, highlightColour: 2, mole: 7, scar: 3 }, 'Short dark brown hair, a mole on the chin and a scar on the right of the forehead.')
  assert.equal(NATURAL_HAIR_NAMES.length, indexOf('hairColour', 'platinum'))
  // Every option of every row, one at a time, reads without a word the card never prints.
  for (const slot of [...ROWS, 'hairStyle', 'hairColour', 'headwear', 'facialHair', 'hearing', 'headphones'] as LookSlot[]) for (let i = 0; i < count(slot); i++) {
    const words = describeFace(look({ highlight: 1, highlightColour: 9, eyeMakeup: 1, blush: 1, scar: 1, birthmark: 1, earStuds: 3, lipColour: 1, [slot]: i }))
    assert.doesNotMatch(words, BANNED, `${slot} ${i}: ${words}`)
    assert.match(words, /^[A-Z][^.]+\.( On the street also [^.]+\.)?$/)
    assert.doesNotMatch(words, / {2}|\ba [aeiou]|\ban [^aeiou]/)
  }
})

test('the profile has words of its own: what is on that side of the head, and none of what only the front view draws', () => {
  const says = (over: Partial<Look>, side: 'left' | 'right', words: string) => assert.equal(describeProfile(look(over), side), words)
  const face: Partial<Look> = { mole: 4, scar: 2, birthmark: 1, blush: 1, eyeMakeup: 4, lipColour: 11, iris: 9 }
  says({ ...face, earStuds: EAR_STUDS.right, noseStud: NOSE_STUD.left, studMetal: 2 }, 'left', 'Short dark brown hair and a silver stud on the nose.')
  says({ ...face, earStuds: EAR_STUDS.right, noseStud: NOSE_STUD.left, studMetal: 2 }, 'right', 'Short dark brown hair and a silver stud in the ear.')
  says({ ...face, eyewear: 1, hearing: HEARING.implantAndAid }, 'left', 'Short dark brown hair, glasses and a hearing aid.')
  says({ ...face, eyewear: 1, hearing: HEARING.implantAndAid }, 'right', 'Short dark brown hair, glasses and a cochlear implant.')
  says({ headwear: HEADWEAR.hijab, earStuds: EAR_STUDS.both, hearing: HEARING.aids }, 'left', 'A hijab over the hair.')
  // Word for word against the drawing: a stud is said exactly where one is drawn, on either side of 200 looks.
  for (let seed = 0; seed < 200; seed++) for (const side of ['left', 'right'] as const) {
    const l = look({ ...lookFromSeed(seed), earStuds: seed % 4, noseStud: seed % 3, headphones: seed % 5 === 0 ? 1 : 0 })
    const marks = profileOf(l, side).marks.map((m) => m.slot)
    const words = describeProfile(l, side)
    assert.equal(/stud in the ear/.test(words), marks.includes('earStuds'), words)
    assert.equal(/stud on the nose/.test(words), marks.includes('noseStud'), words)
    assert.doesNotMatch(words, BANNED)
    assert.match(words, /^[A-Z][^.]+\.$/)
  }
})

test('300 looks with random marks, makeup and studs: every number is finite, every colour a swatch, and the picture is the same twice', () => {
  let state = 7
  const next = () => { state = (Math.imul(state, 1103515245) + 12345) >>> 0; return state / 2 ** 32 }
  const walk = (v: unknown, path: string): void => {
    if (typeof v === 'number') assert.ok(Number.isFinite(v), path)
    else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${path}[${i}]`))
    else if (v !== null && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, `${path}.${k}`)
    else if (typeof v === 'string') assert.doesNotMatch(v, /NaN|Infinity|undefined/, path)
  }
  for (let seed = 0; seed < 300; seed++) {
    const raw = { ...lookFromSeed(seed) } as Record<LookSlot, number>
    for (const slot of [...ROWS, 'hairStyle'] as LookSlot[]) raw[slot] = Math.floor(next() * count(slot))
    if (raw.irisLeft === raw.iris) raw.irisLeft = 0
    const l = validateLook(raw)
    assert.ok(l, `seed ${seed}`)
    const p = facePreview(l)
    walk(p, `seed ${seed}`)
    for (const v of [p.front, p.profile]) {
      for (const m of v.marks) { assert.match(m.fill, /^#[0-9a-f]{6}$/); assert.ok(m.opacity > 0 && m.opacity <= 1); outline(m) }
      for (const g of v.gradients) { assert.ok(g.x1 !== g.x2 || g.y1 !== g.y2); for (const s of g.stops) assert.ok(/^#[0-9a-f]{6}$/.test(s.colour) && s.offset >= 0 && s.offset <= 1) }
      for (const r of v.rings) if (r.gradient !== null) assert.ok(v.gradients.some((g) => g.key === r.gradient) && r.fill !== null)
      assert.equal(new Set(v.gradients.map((g) => g.key)).size, v.gradients.length)
    }
    assert.doesNotMatch(p.description, BANNED)
    if (seed < 10) assert.deepEqual(facePreview(l), p)
  }
})

test('the module is one the card may import: the wardrobe and the head\'s rings, no renderer, no page', () => {
  const src = readFileSync(new URL('./facePreview.ts', import.meta.url), 'utf8')
  const from = [...src.matchAll(/from '([^']+)'/g)].map((m) => m[1])
  assert.deepEqual(from, ['../03_Spawn_Agents/faceMarks.ts', '../03_Spawn_Agents/humanoid.ts', '../03_Spawn_Agents/look.ts'])
  assert.doesNotMatch(src, /\b(document|window|import\()/)
})
