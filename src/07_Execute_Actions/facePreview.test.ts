// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It holds the card's face picture (facePreview.ts) to the face the city paints: the person's
 * left on the viewer's right, every mark on the drawn head whatever the sliders say, the eye makeup round each eye, the
 * colours faceMarks.ts gives, two marks in one place as the city's paint has them and the hair's second colour where the
 * shader's own text puts it (crowdFace.ts, run through wgslHost.ts), the same hair on the body's picture, nothing drawn
 * for a row that is off, no number an SVG would refuse, and a sentence that says what is there in plain words.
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
import { BONE, FACE, FACE_NEUTRAL, PIECE, SHAPE_NEUTRAL, SLOT, bodyTubes, faceRings } from '../03_Spawn_Agents/humanoid.ts'
import {
  DYED_BROW, DYE_FROM, EAR_STUDS, GREY_HAIR, HAIR, HAIR_PIECES, HAIR_STYLES, HEADPHONES, HEADWEAR, HEARING, HIGHLIGHT, LIP_FINISH_COVER, LOOK_PALETTE, LOOK_PIECE_BIT, NOSE_STUD, WARDROBE, bodyShapeOf,
  faceShapeOf, highlightSeen, lookFromSeed, lookOptions, lookSwatch, lookWears, packGenome, validateLook, type Look, type LookBody, type LookSlot,
} from '../03_Spawn_Agents/look.ts'
import { compileWgsl } from '../03_Spawn_Agents/wgslHost.ts'
import {
  NATURAL_HAIR_NAMES, STREET_IRIS, bodyOf, describeFace, describeProfile, endsBelowHead, faceColours, facePreview, frontOf, hairMix, profileOf, type FaceMark, type FaceRing, type FaceView,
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

let host: ReturnType<typeof compileWgsl> | null = null
/** The city's own face paint (crowdFace.ts), run on the CPU. */
const city = () => (host ??= compileWgsl((crowdHash as unknown as { code: string }).code + FACE_WGSL))
/** How much of a mark's ink a point of the picture takes. */
function inkAt(mark: FaceMark, x: number, y: number): number {
  switch (mark.kind) {
    case 'circle': return Math.hypot(x - mark.cx, y - mark.cy) <= mark.r ? mark.opacity : 0
    case 'line': {
      const dx = mark.x2 - mark.x1, dy = mark.y2 - mark.y1, t = Math.min(1, Math.max(0, ((x - mark.x1) * dx + (y - mark.y1) * dy) / (dx * dx + dy * dy)))
      return Math.hypot(x - mark.x1 - dx * t, y - mark.y1 - dy * t) <= mark.width / 2 ? mark.opacity : 0
    }
    case 'ellipse': {
      const r = out(mark, x, y)
      if (r > 1) return 0
      if (mark.stops === null) return mark.opacity
      const [from, to, t] = along(mark.stops, r)
      return mark.opacity * (from + (to - from) * t)
    }
    case 'path': {
      const points = outline(mark)
      let inside = false
      points.forEach(([x1, y1], i) => {
        const [x0, y0] = points[(i || points.length) - 1]
        if (y1 > y !== y0 > y && x < ((x0 - x1) * (y - y1)) / (y0 - y1) + x1) inside = !inside
      })
      return inside ? mark.opacity : 0
    }
  }
}
const channels = (hex: string): number[] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
/** Two stops of a gradient either side of a place on it, and how far between them it is. */
function along<T>(stops: readonly (readonly [at: number, value: T])[], r: number): [from: T, to: T, t: number] {
  const found = stops.findIndex(([at]) => at >= r), i = found < 0 ? stops.length - 1 : Math.max(1, found)
  return [stops[i - 1][1], stops[i][1], Math.min(1, Math.max(0, (r - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0])))]
}
/** How far out of an ellipse a point is: 1 on its edge. */
const out = (o: { cx: number; cy: number; rx: number; ry: number; turn: number }, x: number, y: number): number => {
  const c = Math.cos((o.turn * Math.PI) / 180), s = Math.sin((o.turn * Math.PI) / 180), dx = x - o.cx, dy = y - o.cy
  return Math.hypot((dx * c + dy * s) / o.rx, (dy * c - dx * s) / o.ry)
}
/** The skin of the picture at a point, the marks laid over it as a page lays them: sRGB, 0..255. */
const laid = (l: Look, marks: readonly FaceMark[], x: number, y: number): number[] => marks.reduce((under, mark) => {
  const k = inkAt(mark, x, y)
  if (k === 0) return under
  let ink = channels(mark.fill)
  if (mark.kind === 'path' && mark.glow) {
    const [from, to, t] = along(mark.glow.stops, out(mark.glow, x, y))
    ink = channels(from).map((v, i) => v + (channels(to)[i] - v) * t)
  }
  return under.map((v, i) => v + (ink[i] - v) * k)
}, channels(hex6(lookSwatch(l, 'skin')!)))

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
  // The brow slides over a line that stays: the city's shader looks for the line where the slider has carried the brow to.
  for (const scar of [1, 2]) for (const brow of [0, 8, 15]) {
    const l = look({ scar, brow }), up = faceShapeOf(l).brow * FACE.brow.lift
    const [on, cut, ...rest] = marksOf(l, 'scar')
    assert.equal(rest.length, 0)
    assert.ok(on.kind === 'line' && cut.kind === 'line' && cut.order > 4 && on.order < 4)
    const mine = (r: { slot: number; piece: number; left: number }) => r.slot === SLOT.HAIR && r.piece === PIECE.FACE && (r.left > 0) === (scar === 1)
    const drawn = frontOf(l).rings.filter(mine), base = faceRings(0, SHAPE_NEUTRAL, FACE_NEUTRAL).filter(mine)
    assert.ok(drawn.length === 2 && base.length === 2)
    for (const [x, y] of [[cut.x1, -cut.y1], [cut.x2, -cut.y2]]) {
      const across = (x - drawn[0].left) / (drawn[0].right - drawn[0].left), high = (y - drawn[0].y) / (drawn[1].y - drawn[0].y)
      assert.ok(high > -0.01 && high < 1.01, `the cut keeps to the brow: ${high}`)
      let at = 0, sum = 0
      for (let k = 0; k <= 72; k++) {
        const w = (city().call('faceScar', [0.5, 0.5, 0.5], [base[0].left + (k / 72) * (base[0].right - base[0].left), base[0].y + high * (base[1].y - base[0].y) + up, 0.1], packGenome(l)[10], 1e-4, 0.5) as number[])[3]
        at += w * (k / 72)
        sum += w
      }
      near(across, at / sum, 0.03, `the cut of scar ${scar} at brow ${brow}, ${high} of the way up`)
    }
    // Edge to edge in the middle, and at either end of the slider all but a sliver, which is past the line's own end.
    assert.ok((cut.y1 - cut.y2) / (drawn[1].y - drawn[0].y) > (brow === 8 ? 0.99 : 0.75))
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
    /** What a mark alone comes to at its middle (the smoky surround and the upper line beside the eye, which the white covers). */
    const comes = (over: Partial<Look>, slot: LookSlot): string => {
      const l = look({ skin: s, ...over }), marks = marksOf(l, slot)
      assert.ok(marks.length > 0, slot)
      const [x, y] = slot === 'eyeMakeup' && over.eyeMakeup !== 1 ? outline(marks.at(-1)!).reduce((p, q) => (q[1] < p[1] ? q : p)).map((v, i) => v + (i === 1 ? 2e-4 : 0)) : centre(outline(marks.at(-1)!))
      return hex6(laid(l, marks, x, y).reduce((n, c) => n * 256 + Math.round(c), 0))
    }
    /** The same swatch, but for a step of rounding. */
    const same = (seen: string, want: number, what: string) => {
      for (const shift of [16, 8, 0]) near((parseInt(seen.slice(1), 16) >> shift) & 255, (want >> shift) & 255, 1, `${what} on tone ${s}: ${seen} for ${hex6(want)}`)
    }
    same(comes({ mole: 3 }, 'mole'), moleSwatch(tone), 'a mole')
    for (const scarTone of [0, 1, 2]) same(comes({ scar: 5, scarTone }, 'scar'), scarSwatch(tone, scarTone), 'a scar')
    for (const birthmarkTone of [0, 1, 2, 3]) same(comes({ birthmark: 1, birthmarkTone }, 'birthmark'), birthmarkSwatch(tone, birthmarkTone), 'a birthmark')
    for (const blush of [1, 3, 5]) for (const blushPlace of [0, 1, 2]) same(comes({ blush, blushPlace }, 'blush'), blushSwatch(tone, lookSwatch(look({ blush }), 'blush')!), 'blush')
    same(comes({ earStuds: 1, studMetal: 3 }, 'earStuds'), LOOK_PALETTE.metals[3], 'a stud')
    const painted = (cover: number, shade: number) => swatchOf(mixOf(linearOf(tone), linearOf(LOOK_PALETTE.shades[shade]), cover))
    for (const shade of [0, 4, 6]) {
      same(comes({ eyeMakeup: 1, eyeShade: shade }, 'eyeMakeup'), painted(EYE_PAINT.wash.base + EYE_PAINT.wash.range * (1 - Math.sqrt(lumaOf(linearOf(tone)))), shade), 'a wash')
      same(comes({ eyeMakeup: 2, eyeShade: shade }, 'eyeMakeup'), painted(EYE_PAINT.line.cover, shade), 'an upper line')
      same(comes({ eyeMakeup: 4, eyeShade: shade }, 'eyeMakeup'), painted(EYE_PAINT.smoky.cover, shade), 'a smoky surround')
    }
    const l = look({ skin: s, lipColour: 6, lipFinish: 1 })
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
})

test('two marks in one place come to what the city\'s paint comes to there: blush over a mole, a scar over a birthmark, a wash over a brow\'s scar', () => {
  // A head with its sliders in the middle is the rest head but for its size, so a rest place is on the picture by a straight fit of the seven moles.
  const spots = MOLE_SPOTS.map((p, i) => { const [m] = marksOf(look({ mole: i + 1 }), 'mole'); assert.ok(m.kind === 'circle'); return { rest: restOf(p), seen: [m.cx, m.cy] as const } })
  const fit = (k: 0 | 1) => {
    const n = spots.length, a = spots.reduce((t, p) => t + p.rest[k], 0) / n, b = spots.reduce((t, p) => t + p.seen[k], 0) / n
    const slope = spots.reduce((t, p) => t + (p.rest[k] - a) * (p.seen[k] - b), 0) / spots.reduce((t, p) => t + (p.rest[k] - a) ** 2, 0)
    return (v: number) => b + slope * (v - a)
  }
  const [across, down] = [fit(0), fit(1)]
  for (const p of spots) { near(across(p.rest[0]), p.seen[0], 5e-5, 'the fit across'); near(down(p.rest[1]), p.seen[1], 5e-5, 'the fit down') }
  /** How far a picture is from the city at a frame place, by the largest difference of a channel (sRGB, 0..255). */
  const apart = (l: Look, p: readonly [number, number]): number => {
    const [x, y] = restOf(p), g = packGenome(l), tone = linearOf(lookSwatch(l, 'skin')!)
    const paint = (slot: LookSlot) => linearOf(lookSwatch(l, slot) ?? 0)
    const c = swatchOf((city().call('faceSkin', tone, [x, y, 0.1], BONE.HEAD, SLOT.SKIN, g[9], g[10], 0, paint('blush'), paint('eyeShade'), [1, 1, 1], 1e-4, lumaOf(tone)) as number[]).slice(0, 3))
    return Math.max(...laid(l, frontOf(l).marks, across(x), down(y)).map((v, i) => Math.abs(v - ((c >> (16 - 8 * i)) & 255))))
  }
  for (const s of [1, 5, 9, 14, 17]) {
    for (const blushPlace of [0, 1, 2]) for (const blush of [1, 4]) {
      // At a mole's middle, wherever the blush is, and on the scar down the cheek: a mark is not lost under the paint.
      for (const mole of [3, 4, 5, 6]) assert.ok(apart(look({ skin: s, mole, blush, blushPlace }), MOLE_SPOTS[mole - 1]) <= 3, `mole ${mole} under blush ${blush} at ${blushPlace} on tone ${s}`)
      for (const [scar, x] of [[5, 0.86], [6, -0.86]]) for (const scarTone of [0, 1, 2]) assert.ok(apart(look({ skin: s, scar, scarTone, blush, blushPlace }), [x, -0.57]) <= 3, `scar ${scar} under blush on tone ${s}`)
      // Over a broad patch, all across it: in its middle, where the blush is strongest and where it is nearly gone.
      for (const birthmarkTone of [0, 1, 2, 3]) for (const p of [[0.72, -0.62], [0.62, -0.6], [0.82, -0.5], [0.6, -0.72], [0.86, -0.62]] as const) {
        const over = apart(look({ skin: s, birthmark: 1, birthmarkTone, blush, blushPlace }), p)
        assert.ok(over <= 8, `blush ${blush} at ${blushPlace} over birthmark tone ${birthmarkTone} on tone ${s} at ${p}: ${over}`)
      }
    }
    // A small mark is a tint of the birthmark it is on, and the scar's tone still goes by the person's own skin.
    for (const birthmarkTone of [0, 1, 2, 3]) {
      assert.ok(apart(look({ skin: s, birthmark: 1, birthmarkTone, mole: 3 }), MOLE_SPOTS[2]) <= 3)
      for (const scarTone of [0, 1, 2]) assert.ok(apart(look({ skin: s, birthmark: 1, birthmarkTone, scar: 5, scarTone }), [0.86, -0.57]) <= 3)
    }
    assert.ok(apart(look({ skin: s, birthmark: 5, eyeMakeup: 1, eyeShade: 4 }), [0.72, 0.2]) <= 16, 'a wash over a birthmark at the brow')
  }
})

test('hairMix() is the shader\'s faceHair: the same share of the second colour for every pattern, piece and place', () => {
  const f = Math.fround
  let checked = 0, off = 0
  for (const kind of [0, 1, 2, 3, 4, 5, 6]) for (const piece of [PIECE.HAIR_CAP, PIECE.LONG_HAIR, PIECE.BOB, PIECE.BUN, PIECE.VOLUME, PIECE.TOP_BUN, PIECE.PONYTAIL]) {
    for (let k = 0; k < 120; k++) {
      const th = (k / 120) * Math.PI * 2 + 0.013, y = 1.4 + (k % 12) * 0.04
      const x = 0.1 * Math.sin(th), z = HIGHLIGHT_PAINT.axisZ + 0.1 * Math.cos(th)
      const [c] = city().call('faceHair', [0, 0, 0], [1, 1, 1], [f(x), f(y), f(z)], piece, kind, f(1e-6)) as number[]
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
  // The front pieces widen as they fall, so they are shapes of their own over the hair's: three shades one in another, whose
  // edges are where the pattern crosses from one to the next, all over the piece and from both sides.
  const shades = [0, 1 / 3, 2 / 3, 1].map((share) => hex6(swatchOf(mixOf(linearOf(LOOK_PALETTE.hair[0]), linearOf(LOOK_PALETTE.dyes[3]), share))))
  let compared = 0
  for (const [hair, piece] of [[HAIR.short, PIECE.HAIR_CAP], [HAIR.bob, PIECE.BOB], [HAIR.afro, PIECE.VOLUME], [HAIR.long, PIECE.LONG_HAIR]] as const) for (const view of ['front', 'left', 'right'] as const) {
    const l = look({ ...dye, hairStyle: hair, highlight: HIGHLIGHT.frontPieces }), v = view === 'front' ? frontOf(l) : profileOf(l, view)
    assert.deepEqual(v.gradients, [])
    const mine = v.rings.filter((r) => r.piece === piece)
    const rest = faceRings(0, SHAPE_NEUTRAL, FACE_NEUTRAL, view !== 'front').filter((r) => r.piece === piece), loops = bodyTubes(0).find((tube) => tube.piece === piece)!.rings
    /** The colour of the piece's topmost band at a point of the picture. */
    const seen = (x: number, y: number): string => {
      let top = ''
      mine.forEach((b, i) => {
        const a = mine[i - 1]
        if (i === 0 || a.tube !== b.tube || y < Math.min(a.y, b.y) || y > Math.max(a.y, b.y)) return
        const t = (y - a.y) / (b.y - a.y)
        if (x >= a.left + (b.left - a.left) * t - 1e-9 && x <= a.right + (b.right - a.right) * t + 1e-9) top = a.fill!
      })
      return top
    }
    for (let i = 0; i < rest.length - 1; i++) for (const t of [0.2, 0.5, 0.8]) {
      const of = (list: readonly { y: number; left: number; right: number }[], edge: 'y' | 'left' | 'right') => list[i][edge] + (list[i + 1][edge] - list[i][edge]) * t
      const between = (value: (ring: typeof loops[number]) => number) => value(loops[i]) + (value(loops[i + 1]) - value(loops[i])) * t
      const rx = between((r) => r.rx), ahead = between((r) => r.rz!), behind = between((r) => r.back ?? r.rz!), middle = between((r) => r.z ?? 0), y = of(rest, 'y')
      /** The pattern round the near half of the ring: each place's angle, where the picture has it across, and its shade. */
      const round = Array.from({ length: 361 }, (_, k) => {
        const turn = view === 'front' ? (k / 360 - 0.5) * Math.PI : (view === 'left' ? 1 : -1) * (k / 360) * Math.PI
        const x = rx * Math.sin(turn), z = middle + (Math.cos(turn) > 0 ? ahead : behind) * Math.cos(turn)
        return { turn, h: view === 'front' ? x : z, shade: shades[Math.floor(3 * hairMix(HIGHLIGHT.frontPieces, piece, x, y, z) + 0.5)] }
      })
      for (let k = 4; k < 360; k += 4) {
        const { turn, h } = round[k]
        if (h > of(rest, 'right')) continue
        const x = of(mine, 'left') + (of(mine, 'right') - of(mine, 'left')) * ((h - of(rest, 'left')) / (of(rest, 'right') - of(rest, 'left')))
        const up = of(mine, 'y'), got = seen(x, up)
        compared++
        // The locks' edges are straight between heights two centimetres apart: a few hundredths of a radian round, or a
        // millimetre across (under half a pixel of the card), off the pattern's own.
        const near = round.some((p) => p.shade === got && (Math.abs(p.turn - turn) < 0.061 || Math.abs(p.h - h) < 0.001))
        assert.ok(near || [-0.001, 0.001].some((d) => seen(x + d, up) === round[k].shade), `${view} ${piece} at ${turn.toFixed(2)} round, ${y.toFixed(3)} up: ${got} where the city has ${round[k].shade}`)
      }
    }
  }
  assert.ok(compared > 2500, `${compared} places`)
  // At the hairline a lock ends where the hair does: the few tenths of a millimetre each shade reaches past the one it lies
  // on hide nothing of the forehead, and a scar there is as clear as under plain hair, on every style.
  HAIR_STYLES.forEach(({ name, pieces }, hairStyle) => {
    if (pieces.length === 0) return
    for (const body of [0, 3]) {
      const [plain, locks] = [HIGHLIGHT.none, HIGHLIGHT.frontPieces].map((highlight) => frontOf(look({ ...dye, body, hairStyle, scar: 3, highlight })))
      const bands = (v: FaceView) => v.rings.flatMap((b, i) => (b.slot === SLOT.HAIR && i > 0 && v.rings[i - 1].tube === b.tube && b.depth > v.marks[0].order ? [[v.rings[i - 1], b]] : []))
      const low = (v: FaceView) => Math.min(...bands(v).filter(([, b]) => b.piece === PIECE.HAIR_CAP || b.piece === PIECE.VOLUME).map(([a, b]) => Math.min(a.y, b.y)))
      assert.ok(locks.rings.length > plain.rings.length)
      assert.ok(low(plain) - low(locks) < 0.0016, `${name}: the lock hangs ${(1000 * (low(plain) - low(locks))).toFixed(1)} mm over the forehead`)
      const clear = (v: FaceView) => outline(v.marks[0]).filter((p) => !inside(bands(v), p)).length
      assert.equal(clear(locks), clear(plain), `${name}: the scar`)
      if (!pieces.includes('volume')) assert.equal(clear(plain), outline(plain.marks[0]).length, `${name}: all of it`)
    }
  })
  // From the parting, past the temple to the jaw: in profile the lock comes out at a point and is on the bob's front edge
  // from there down to its hem.
  const bobbed = profileOf(look({ ...dye, hairStyle: HAIR.bob, highlight: HIGHLIGHT.frontPieces })).rings.filter((r) => r.piece === PIECE.BOB)
  const [edge, lock] = [base, second].map((colour) => bobbed.filter((r) => r.fill === colour))
  assert.ok(lock[0].right - lock[0].left < 5e-4 && lock.filter((r) => r.right - r.left > 0.02).length > 6, 'from a point to a lock')
  near(lock.at(-1)!.y, edge.at(-1)!.y, 1e-6, 'down to the hem')
  for (const r of lock) if (r.y > edge.at(-2)!.y) near(r.right, edge[1].right, 3e-4, 'on the front edge')
  // A layered cut is a bob over long hair: its ends are the long hair's, and the bob keeps the hair's own colour.
  const layered = frontOf(look({ ...dye, hairStyle: style('layered'), highlight: HIGHLIGHT.ends }))
  for (const r of layered.rings) if (r.piece === PIECE.BOB) assert.deepEqual([r.fill, r.gradient], [base, null])
  assert.ok(layered.rings.some((r) => r.piece === PIECE.BOB) && layered.rings.some((r) => r.piece === PIECE.LONG_HAIR && r.gradient !== null))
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

test('a highlight is said to show just where the city paints some of it on hair that is worn: every style under every headwear', () => {
  const pieces = new Set<number>(HAIR_PIECES.map((p) => LOOK_PIECE_BIT[p]))
  const tubes = bodyTubes(0).filter((t) => pieces.has(t.piece ?? PIECE.NONE))
  assert.equal(tubes.length, pieces.size)
  let covered = 0
  HAIR_STYLES.forEach((style, hairStyle) => {
    for (const headwear of Object.values(HEADWEAR)) for (const highlight of Object.values(HIGHLIGHT)) {
      const l = look({ hairStyle, headwear, hairColour: 0, highlight, highlightColour: 12 })
      const painted = tubes.some((tube) => lookWears(l, tube.piece!) && tube.rings.some((r) =>
        Array.from({ length: 48 }, (_, k) => (k / 24) * Math.PI).some((th) => hairMix(highlight, tube.piece!, r.rx * Math.sin(th), r.y, (r.z ?? 0) + (r.rz ?? r.rx) * Math.cos(th)) > 0)))
      assert.equal(highlightSeen(l), painted, `${style.name} under ${WARDROBE.headwear[headwear]}, highlight ${highlight}`)
      if (!painted && highlight !== HIGHLIGHT.none) covered++
    }
  })
  assert.ok(covered > 50, `${covered} that nothing shows of`)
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

test('what is worn behind an ear is in the profile of that ear alone, and in the front view on its own side', () => {
  const devices = (v: FaceView) => new Set(v.rings.filter((r) => r.slot === SLOT.DEVICE).map((r) => r.piece))
  for (const [hearing, left, right] of [
    [HEARING.aids, [PIECE.AID_L], [PIECE.AID_R]], [HEARING.implant, [], [PIECE.COIL_R]], [HEARING.implants, [PIECE.COIL_L], [PIECE.COIL_R]], [HEARING.implantAndAid, [PIECE.AID_L], [PIECE.COIL_R]],
  ] as const) {
    const l = look({ hearing })
    assert.deepEqual(devices(profileOf(l)), new Set(left), `the left of ${hearing}`)
    assert.deepEqual(devices(profileOf(l, 'right')), new Set(right), `the right of ${hearing}`)
    assert.deepEqual(devices(frontOf(l)), new Set([...left, ...right]))
    for (const r of frontOf(l).rings) if (r.slot === SLOT.DEVICE) assert.equal(r.left > 0, (left as readonly number[]).includes(r.piece))
    // The words and the pictures agree, and so does the body's side view.
    for (const side of ['left', 'right'] as const) assert.equal(/hearing aid|cochlear implant/.test(describeProfile(l, side)), devices(profileOf(l, side)).size > 0)
    assert.deepEqual(devices(bodyOf(l, 'left')), new Set(left))
  }
})

test('the body\'s picture wears the same hair: the second colour where the head\'s has it, its ends below the chin, streaks as the shade they come to, the beard in its own brown', () => {
  const style = (name: string) => indexOf('hairStyle', name)
  const dye = { hairColour: 13, highlightColour: 9 }
  const [base, second] = [LOOK_PALETTE.dyes[4], LOOK_PALETTE.dyes[0]]
  const hairOf = (v: FaceView, piece: number) => v.rings.filter((r) => r.piece === piece)
  const dip = look({ ...dye, hairStyle: HAIR.long, highlight: HIGHLIGHT.ends })
  const gradientOf = (v: FaceView, piece: number) => v.gradients.find((g) => g.key === hairOf(v, piece)[0].gradient)!
  for (const [whole, head] of [[bodyOf(dip, 'front'), frontOf(dip)], [bodyOf(dip, 'left'), profileOf(dip)]]) {
    const a = gradientOf(whole, PIECE.LONG_HAIR), b = gradientOf(head, PIECE.LONG_HAIR)
    near(a.y1, b.y1, 1e-4, 'the ends begin where the head\'s do')
    near(a.y2, b.y2, 1e-4, 'and are full where the head\'s are')
    assert.deepEqual(a.stops, b.stops)
    assert.equal(a.stops.at(-1)!.colour, hex6(second))
    const chin = Math.min(...head.rings.filter((r) => r.tube === 0).map((r) => r.y))
    assert.ok(-a.y1 < chin + 0.01, 'below the head\'s picture, which the card says')
  }
  // On a heel the whole body is up, its hair with it.
  const heeled = look({ ...dip, heel: 1 }), rise = hairOf(bodyOf(heeled, 'front'), PIECE.LONG_HAIR)[0].y - hairOf(bodyOf(dip, 'front'), PIECE.LONG_HAIR)[0].y
  assert.ok(rise > 0.01)
  near(gradientOf(bodyOf(heeled, 'front'), PIECE.LONG_HAIR).y1, gradientOf(bodyOf(dip, 'front'), PIECE.LONG_HAIR).y1 - rise, 1e-4, 'the ends are up by the heel')
  for (const [kind, { half }] of [[HIGHLIGHT.streaks, HIGHLIGHT_PAINT.streaks], [HIGHLIGHT.wideStreaks, HIGHLIGHT_PAINT.wideStreaks]] as const) {
    const v = bodyOf(look({ ...dye, highlight: kind }), 'front')
    assert.deepEqual(v.gradients, [])
    assert.equal(hairOf(v, PIECE.HAIR_CAP)[0].fill, hex6(swatchOf(mixOf(linearOf(base), linearOf(second), 2 * half * HIGHLIGHT_PAINT.streakCover))))
  }
  const bearded = bodyOf(look({ ...dye, facialHair: 6 }), 'front')
  assert.equal(hairOf(bearded, PIECE.BEARD)[0].fill, hex6(LOOK_PALETTE.hair[DYED_BROW]), 'a dye is on the head\'s hair alone')
  assert.equal(hairOf(bearded, PIECE.HAIR_CAP)[0].fill, hex6(base))
  // Seen from the left it is drawn mirrored, as the profile is, and a split is all that side's.
  const split = look({ ...dye, highlight: HIGHLIGHT.split })
  assert.deepEqual([bodyOf(split, 'front').mirrored, bodyOf(split, 'left').mirrored], [false, true])
  assert.equal(hairOf(bodyOf(split, 'left'), PIECE.HAIR_CAP)[0].fill, hex6(second))
  assert.equal(gradientOf(bodyOf(split, 'front'), PIECE.HAIR_CAP).stops.at(-1)!.colour, hex6(second))
  // A face under a scarf or a full rounded style is open; the neck under a scarf is not.
  for (const [over, piece] of [[{ headwear: HEADWEAR.hijab }, PIECE.WRAP], [{ hairStyle: HAIR.afro }, PIECE.VOLUME]] as const) {
    const v = bodyOf(look(over), 'front'), head = v.rings.filter((r) => r.slot === SLOT.SKIN && r.y > 1.4)
    const chin = v.rings.filter((r) => r.piece === piece && r.y < Math.min(...frontOf(look(over)).rings.filter((h) => h.tube === 0).map((h) => h.y)))
    assert.ok(head.length > 0)
    assert.ok(hairOf(v, piece).some((r) => r.depth === 0) && hairOf(v, piece).at(-1)!.depth === 3)
    for (const r of chin) assert.equal(r.depth, 3, 'the neck is covered')
  }
  // Nothing not worn, no features, and every gradient found, on 200 looks from both sides.
  for (let seed = 0; seed < 200; seed++) for (const view of ['front', 'left'] as const) {
    const l = look({ ...lookFromSeed(seed), highlight: seed % 7, highlightColour: 9 + (seed % 5) }), v = bodyOf(l, view)
    assert.ok(v.rings.every((r) => r.piece !== PIECE.FACE) && v.rings.some((r) => r.slot === SLOT.SHOES))
    for (const r of v.rings) assert.ok(r.gradient === null || v.gradients.some((g) => g.key === r.gradient))
    assert.equal(new Set(v.gradients.map((g) => g.key)).size, v.gradients.length)
    assert.deepEqual(v.marks, [])
  }
  assert.ok(endsBelowHead(dip) && endsBelowHead(look({ ...dip, hairStyle: style('layered') })))
  for (const over of [{ hairStyle: HAIR.bob }, { hairStyle: HAIR.short }, { headwear: HEADWEAR.hijab }, { highlight: HIGHLIGHT.streaks }, { highlightColour: 13 }]) assert.ok(!endsBelowHead(look({ ...dip, ...over })), JSON.stringify(over))
  // Whatever the style and whatever is over it, the card's line is there just where the profile shows none of the colour.
  HAIR_STYLES.forEach(({ name }, hairStyle) => {
    for (const headwear of Object.values(HEADWEAR)) {
      const l = look({ ...dip, hairStyle, headwear }), v = profileOf(l), chin = Math.min(...v.rings.filter((r) => r.tube === 0).map((r) => r.y))
      const above = v.rings.some((r) => r.fill === hex6(second) && r.gradient === null && r.y > chin) || v.gradients.some((g) => -Math.min(g.y1, g.y2) > chin)
      assert.equal(endsBelowHead(l), highlightSeen(l) && !above, `${name} under ${WARDROBE.headwear[headwear]}`)
    }
  })
})

test('the age greys the picture\'s hair as it does the city\'s: the head\'s, the brows\' and a natural second colour, never a dye, and the words with it', () => {
  const smooth = (x: number) => { const t = Math.min(1, Math.max(0, (x - 0.5) / 0.5)); return t * t * (3 - 2 * t) }
  const last = WARDROBE.ageSteps - 1, grey = [0.6, 0.6, 0.58]
  /** A swatch as the shader greys it, and a step of rounding either way. */
  const same = (seen: string, hex: number, age: number, what: string) => {
    const want = swatchOf(mixOf(linearOf(hex), grey, smooth(age / last)))
    for (const shift of [16, 8, 0]) near((parseInt(seen.slice(1), 16) >> shift) & 255, (want >> shift) & 255, 1, `${what} at age ${age}: ${seen} for ${hex6(want)}`)
  }
  const natural = [...LOOK_PALETTE.hair, GREY_HAIR]
  for (let age = 0; age <= last; age++) for (let i = 0; i < DYE_FROM; i++) {
    const other = (i + 3) % DYE_FROM, dye = DYE_FROM + (i % LOOK_PALETTE.dyes.length)
    const l = look({ age, hairStyle: HAIR.long, hairColour: i, highlight: HIGHLIGHT.split, highlightColour: other }), c = faceColours(l)
    same(c.hair, natural[i], age, 'the hair')
    same(c.brows, natural[i], age, 'the brows')
    if (age === last) assert.equal(c.highlight, null, 'every natural colour is one grey, so there is none to see')
    else same(c.highlight!, natural[other], age, 'the second colour')
    const dyed = faceColours(look({ age, hairStyle: HAIR.long, hairColour: dye, highlight: HIGHLIGHT.split, highlightColour: i }))
    assert.equal(dyed.hair, hex6(LOOK_PALETTE.dyes[dye - DYE_FROM]), 'a dye does not grey')
    same(dyed.brows, LOOK_PALETTE.hair[DYED_BROW], age, 'the brows under a dye')
    same(dyed.highlight!, natural[i], age, 'a natural second colour in it')
    assert.equal(faceColours(look({ age, hairColour: i, highlight: HIGHLIGHT.streaks, highlightColour: dye })).highlight, hex6(LOOK_PALETTE.dyes[dye - DYE_FROM]))
    // Both pictures are painted in these, the body's beard too.
    for (const v of [frontOf(l), profileOf(l), bodyOf(l, 'front')]) assert.ok(v.rings.some((r) => r.slot === SLOT.HAIR && r.fill === c.hair))
    assert.equal(bodyOf(look({ age, hairColour: i, facialHair: 6 }), 'front').rings.find((r) => r.piece === PIECE.BEARD)!.fill, c.brows)
  }
  const says = (over: Partial<Look>, words: string) => assert.equal(describeFace(look({ hairStyle: HAIR.long, hairColour: 0, highlight: HIGHLIGHT.frontPieces, highlightColour: 5, ...over })), words)
  says({ age: 4 }, 'Long black hair with blonde front pieces.')
  for (const age of [5, 6]) says({ age }, 'Long greying black hair with greying blonde front pieces.')
  says({ age: 6, hairStyle: HAIR.bob, hairColour: 7, highlightColour: 12 }, 'An ash grey bob with rose front pieces.')
  says({ age: last }, 'Long grey hair.')
  says({ age: last, highlightColour: 12 }, 'Long grey hair with rose front pieces.')
  says({ age: last, hairColour: 12, highlightColour: 0 }, 'Long rose hair with grey front pieces.')
  says({ age: last, hairStyle: HAIR.bob }, 'A grey bob.')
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
