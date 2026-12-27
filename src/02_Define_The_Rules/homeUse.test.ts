// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It holds what the furniture is for (homeUse.ts) to its promises. The kinds and the table
 * of uses are shipped data, pinned here: every line with a use is a furniture line of the catalogue, every kind has a
 * line, and no line is both a workstation's seat and a use. usesIn lists a room's pieces with a use in reading order.
 * lookBox is the piece's solid grown by the same margin on each side and stood up to a height a look can find. pickUse
 * picks the nearest box the ray enters and nothing else: a hit, a miss, the nearer of two, a piece without a use hiding
 * the one behind it, a ray that starts inside a box, a ray along a face, a ray with no direction or a number that is
 * not finite, and the reach; and 3,000 seeded cases (the shared harness, property.ts) never get an index outside the
 * list, a box the ray misses, or a box behind one the ray clearly enters first. The file stays pure: it imports only
 * the floor plan and the furnishing rules, names no page, clock or store, and names no function as a React hook is.
 * What breaks if it is removed? A line's use could change under a player who has learned it, a look could pick the
 * piece behind the one in front, or a ray with a bad number could pick a piece, with nothing to say so.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { itemById } from '../07_Execute_Actions/storeCatalog.ts'
import { CELL, GRID_HALF } from './homeGrid.ts'
import { CEILING, GLASS, HOME_STAGING, PIECE_TOP, SHAPES, SHAPE_IDS, canPlace, shapeOf, solidBox, solidOf, type Piece, type RoomBox } from './homeLayout.ts'
import * as homeUse from './homeUse.ts'
import { USE, USE_KINDS, USE_OF, lineUse, lookBox, pickUse, usesIn, type UseBox, type UseKind, type UseRay, type UseTarget } from './homeUse.ts'
import { forAll, nastyNumber, type Gen } from './property.ts'

const close = (a: number, b: number, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`)
const P = (id: number, c: number, r: number, rot = 0): Piece => ({ id, c, r, rot })
const ROTS = [0, 1, 2, 3]
/** A room-frame box as a world box, for a room whose u runs along x and v along z (a lot that is not turned). */
const world = (b: RoomBox): UseBox => [b[0], b[4], b[1], b[2], b[5], b[3]]
const target = (box: UseBox, use: UseKind | null = null): UseTarget => ({ box, use })
const ray = (ox: number, oy: number, oz: number, dx: number, dy: number, dz: number): UseRay => ({ ox, oy, oz, dx, dy, dz })

// ---------------------------------------------------------------- the shipped data

test('the kinds and the table of uses are shipped data, frozen: every line with a use is a furniture line and every kind has a line', () => {
  assert.deepEqual([...USE_KINDS], ['rest', 'console', 'progress', 'lessons', 'team', 'hardware', 'wardrobe', 'travel'])
  assert.deepEqual({ ...USE_OF }, { 160: 'progress', 161: 'console', 162: 'travel', 163: 'rest', 164: 'lessons', 169: 'rest', 170: 'wardrobe', 175: 'team', 176: 'hardware' })
  assert.ok(Object.isFrozen(USE_KINDS) && Object.isFrozen(USE_OF) && Object.isFrozen(USE))
  for (const [key, kind] of Object.entries(USE_OF)) {
    const id = Number(key)
    assert.ok(shapeOf(id), `line ${id} has no shape`)
    const line = itemById(id)
    assert.ok(line && line.kind === 'furniture', `line ${id} is not furniture in the catalogue`)
    assert.ok((USE_KINDS as readonly string[]).includes(kind), `line ${id}: ${kind}`)
  }
  for (const kind of USE_KINDS) assert.ok(Object.values(USE_OF).includes(kind), `no line is for ${kind}`)
  // The names say what each use means: the two a person lies or sits on are rest, and the armoire is the wardrobe.
  assert.deepEqual([163, 169].map((id) => SHAPES[id].name), ['Modular sectional sofa', 'Oak platform bed'])
  assert.equal(SHAPES[170].name, 'Mirrored oak armoire')
})

test('lineUse: the table\'s kind for a line that has one, null for every other line and for anything that is not a line', () => {
  for (const id of SHAPE_IDS) assert.equal(lineUse(id), Object.hasOwn(USE_OF, id) ? USE_OF[id] : null, `line ${id}`)
  assert.deepEqual(SHAPE_IDS.filter((id) => lineUse(id) === null), [165, 166, 167, 168, 171, 172, 173, 174, 177, 178], 'the lines that are furniture and nothing more')
  for (const bad of [159, 179, 224, -1, 0, 163.5, Number.NaN, Infinity]) assert.equal(lineUse(bad), null, String(bad))
})

test('no line is both a workstation and a use: a seat is an agent\'s post, never the player\'s prompt', () => {
  assert.deepEqual(SHAPE_IDS.filter((id) => SHAPES[id].station !== null && lineUse(id) !== null), [])
  assert.deepEqual(SHAPE_IDS.filter((id) => SHAPES[id].station !== null), [168])
})

// ---------------------------------------------------------------- a room's uses

test('usesIn lists the pieces with a use in reading order, back row first, then left to right', () => {
  const sofa = P(163, 2, 24), bed = P(169, 10, 21), desk = P(160, 14, 21), lamp = P(174, 8, 24), station = P(168, 20, 24), shelf = P(164, 5, 20)
  const placed = [sofa, lamp, bed, station, desk, shelf]
  const before = [...placed]
  assert.deepEqual(usesIn(placed), [
    { piece: shelf, kind: 'lessons' }, { piece: bed, kind: 'rest' }, { piece: desk, kind: 'progress' }, { piece: sofa, kind: 'rest' },
  ])
  assert.deepEqual(placed, before, 'the layout is left in its own order')
  assert.equal(usesIn(placed)[0].piece, shelf, 'the layout\'s own pieces, not copies')
  // Copies are each listed; a piece that is not well formed, or not a line, has no use.
  assert.deepEqual(usesIn([P(164, 9, 20), P(164, 2, 20)]).map((x) => x.piece.c), [2, 9])
  assert.deepEqual(usesIn([P(163, 2, 24, 4), P(163, 2.5, 24), P(999, 2, 24), P(224, 2, 24)]), [])
  assert.deepEqual(usesIn([]), [])
  // The micro-loft's show home: two bookcases, the desk and the sofa.
  assert.deepEqual(usesIn(HOME_STAGING[0]).map((x) => [x.piece.id, x.kind]), [[164, 'lessons'], [164, 'lessons'], [160, 'progress'], [163, 'rest']])
})

// ---------------------------------------------------------------- the box a look is tested against

test('the look\'s numbers: 12 cm of margin, a box at least 1.2 m tall, and a reach past a hall\'s far corner', () => {
  assert.deepEqual({ ...USE }, { grow: 0.12, top: 1.2, reach: 40 })
  assert.ok(Math.hypot(2 * GLASS, 2 * GLASS, CEILING) < USE.reach, 'corner to corner of the largest hall, floor to slab')
  assert.ok(USE.grow < CELL / 2, 'the margin never reaches the middle of the next cell')
})

test('lookBox is the solid grown by the margin on each side, from the floor to the piece\'s drawn top or 1.2 m, for every line at every turn', () => {
  for (const id of SHAPE_IDS) {
    for (const rot of ROTS) {
      const p = P(id, 10, 12, rot)
      const s = solidBox(p)!, b = lookBox(p)!
      close(b[0], s[0] - 0.12); close(b[1], s[1] - 0.12); close(b[2], s[2] + 0.12); close(b[3], s[3] + 0.12)
      assert.equal(b[4], 0, `line ${id}: from the floor`)
      assert.equal(b[5], Math.max(...shapeOf(id)!.boxes.map((x) => x.y1), 1.2), `line ${id}: its top`)
      assert.ok(b[2] > b[0] && b[3] > b[1] && b[5] >= 1.2 && b[5] >= solidOf(id)!.top && b[5] <= PIECE_TOP, `line ${id} turn ${rot}: ${b}`)
    }
  }
  // A low piece stands up to 1.2 m; a tall one keeps its own top, also where its solid ends lower (2.4 m).
  assert.equal(lookBox(P(163, 2, 24))![5], 1.2, 'the sofa, 0.85 m')
  assert.equal(lookBox(P(169, 2, 24))![5], 1.2, 'the bed, 1.1 m at its headboard')
  assert.equal(lookBox(P(175, 2, 20))![5], 1.95, 'the wall display')
  assert.equal(lookBox(P(164, 2, 20))![5], 4.1, 'the bookcase, to its top shelf')
  assert.equal(lookBox(P(167, 2, 20))![5], 3.2, 'the green wall')
  // The sofa at (2, 24): rows 24 and 25 from its back, columns 2 to 5, 1 cm inside its cells, then the margin.
  const sofa = lookBox(P(163, 2, 24))!
  close(sofa[0], -GRID_HALF + 24 * CELL + 0.01 - 0.12)
  close(sofa[2], -GRID_HALF + 25.6 * CELL - 0.01 + 0.12)
  close(sofa[1], -GRID_HALF + 2 * CELL + 0.01 - 0.12)
  close(sofa[3], -GRID_HALF + 6 * CELL - 0.01 + 0.12)
  for (const bad of [P(999, 2, 24), P(163, 2, 24, 4), P(163, 2.5, 24), P(163, Number.NaN, 24)]) assert.equal(lookBox(bad), null, JSON.stringify(bad))
})

// ---------------------------------------------------------------- the pick

/** A box 2 m wide and 1 m tall standing 1 m deep at distance `x` along +x, across the x axis. */
const slabAt = (x: number): UseBox => [x, 0, -1, x + 1, 1, 1]

test('pickUse: a hit, a miss, and the nearer of two whatever their order in the list', () => {
  const near = target(slabAt(5), 'rest'), far = target(slabAt(9), 'lessons')
  const look = ray(0, 0.5, 0, 1, 0, 0)
  assert.equal(pickUse([near], look), 0, 'straight at it')
  assert.equal(pickUse([near], ray(0, 0.5, 0, 0, 0, 1)), -1, 'looking along it')
  assert.equal(pickUse([near], ray(0, 0.5, 0, -1, 0, 0)), -1, 'it is behind the eye')
  assert.equal(pickUse([near], ray(0, 0.5, 3, 1, 0, 0)), -1, 'past its side')
  assert.equal(pickUse([near], ray(0, 3, 0, 1, 0, 0)), -1, 'over its top')
  assert.equal(pickUse([near, far], look), 0)
  assert.equal(pickUse([far, near], look), 1, 'the nearer, not the first')
  assert.equal(pickUse([far, near], ray(20, 0.5, 0, -1, 0, 0)), 0, 'from the other side the other is nearer')
  assert.equal(pickUse([], look), -1, 'an empty room')
  // Looking down at a low box from standing height, and up from the floor past it.
  assert.equal(pickUse([near], ray(0, 1.6, 0, 5.5, -1.1, 0)), 0)
  assert.equal(pickUse([near], ray(0, 1.6, 0, 5.5, 1.1, 0)), -1)
  // A direction need not be a unit one: its length changes nothing.
  for (const k of [1e-9, 0.5, 3, 1e9, 1e300]) {
    assert.equal(pickUse([far, near], ray(0, 0.5, 0, k, 0, 0)), 1, `a direction ${k} long`)
    assert.equal(pickUse([near], ray(0, 1.6, 0, 5.5 * k, -1.1 * k, 0)), 0, `a direction ${k} long, looking down`)
  }
  assert.equal(pickUse([near], ray(0, 0.5, 0, Number.MAX_VALUE, Number.MAX_VALUE, 0)), -1, 'the longest direction there is, half up: over its top')
  assert.equal(pickUse([near], ray(0, 0.5, 0, Number.MAX_VALUE, 0, 0)), 0)
  assert.equal(pickUse([near], ray(0, 0.5, 0, Number.MIN_VALUE, 0, 0)), 0, 'and the shortest')
})

test('pickUse: a piece without a use hides the one behind it, and the caller reads the picked piece\'s use', () => {
  const sofa = target(slabAt(9), 'rest'), plant = target(slabAt(5), null)
  const boxes = [sofa, plant]
  const picked = pickUse(boxes, ray(0, 0.5, 0, 1, 0, 0))
  assert.equal(picked, 1, 'the plant in front')
  assert.equal(boxes[picked].use, null, 'which has no use: nothing is offered')
  assert.equal(boxes[pickUse(boxes, ray(20, 0.5, 0, -1, 0, 0))].use, 'rest', 'from the sofa\'s side it is the sofa')
  // Past the plant's side the sofa shows again.
  assert.equal(pickUse([target([9, 0, -3, 10, 1, 3], 'rest'), plant], ray(0, 0.5, 2, 1, 0, 0)), 0)
})

test('pickUse: a ray that starts inside a box picks it, and of two entered at the same distance the earlier in the list', () => {
  const round = target([-1, 0, -1, 1, 2, 1], 'rest'), ahead = target(slabAt(3), 'lessons')
  assert.equal(pickUse([ahead, round], ray(0, 1, 0, 1, 0, 0)), 1, 'the box the eye is in, not the one ahead')
  assert.equal(pickUse([ahead, round], ray(0, 1, 0, 0, 1, 0)), 1, 'whichever way it looks')
  assert.equal(pickUse([ahead, round], ray(1, 1, 0, 1, 0, 0)), 1, 'on its face, looking out')
  assert.equal(pickUse([ahead, round], ray(1.001, 1, 0, 1, 0, 0)), 0, 'a millimetre outside it, the one ahead')
  // Two boxes round the eye, and two whose near faces are one plane.
  const other = target([-2, 0, -2, 2, 2, 2], 'console')
  assert.equal(pickUse([round, other], ray(0, 1, 0, 1, 0, 0)), 0)
  assert.equal(pickUse([other, round], ray(0, 1, 0, 1, 0, 0)), 0)
  assert.equal(pickUse([target(slabAt(5)), target([5, 0, -3, 8, 1, 3])], ray(0, 0.5, 0, 1, 0, 0)), 0)
})

test('pickUse: a ray along a face is inside it or beside it, never in between', () => {
  const box = target(slabAt(5), 'rest')
  assert.equal(pickUse([box], ray(0, 0.5, 0, 1, 0, 0)), 0, 'level, between its top and the floor')
  assert.equal(pickUse([box], ray(0, 1, 0, 1, 0, 0)), 0, 'level with its top: on the face counts')
  assert.equal(pickUse([box], ray(0, 1.0001, 0, 1, 0, 0)), -1, 'just over it')
  assert.equal(pickUse([box], ray(0, 0, 1, 1, 0, 0)), 0, 'along the edge where its side meets the floor')
  assert.equal(pickUse([box], ray(0, 0.5, 1.0001, 1, 0, 0)), -1, 'just beside it')
  assert.equal(pickUse([box], ray(5.5, 5, 0, 0, -1, 0)), 0, 'straight down onto it')
  assert.equal(pickUse([box], ray(5.5, 5, 0, -0, -1, -0)), 0, 'a zero with a sign is still no way across')
  assert.equal(pickUse([box], ray(4.9999, 5, 0, 0, -1, 0)), -1, 'straight down beside it')
  // A box with no depth is still a face to look at.
  assert.equal(pickUse([target([5, 0, -1, 5, 1, 1], 'team')], ray(0, 0.5, 0, 1, 0, 0)), 0)
})

test('pickUse: a ray with no direction or with a number that is not finite picks nothing; a box that is not sound is never picked', () => {
  const box = target(slabAt(5), 'rest')
  const good = ray(0, 0.5, 0, 1, 0, 0)
  assert.equal(pickUse([box], good), 0)
  assert.equal(pickUse([box], ray(0, 0.5, 0, 0, 0, 0)), -1, 'no direction')
  assert.equal(pickUse([box], ray(5.5, 0.5, 0, 0, 0, 0)), -1, 'no direction, even from inside it')
  for (const bad of [Number.NaN, Infinity, -Infinity]) {
    for (const key of ['ox', 'oy', 'oz', 'dx', 'dy', 'dz'] as const) assert.equal(pickUse([box], { ...good, [key]: bad }), -1, `${key} ${bad}`)
  }
  for (const k of [0, 1, 2, 3, 4, 5]) {
    for (const bad of [Number.NaN, Infinity, -Infinity]) {
      const b = [...slabAt(5)] as [number, number, number, number, number, number]
      b[k] = bad
      assert.equal(pickUse([target(b, 'rest')], good), -1, `box number ${k} ${bad}`)
      assert.equal(pickUse([target(b, 'rest'), target(slabAt(9), 'lessons')], good), 1, 'and the sound box behind it is picked')
    }
  }
  assert.equal(pickUse([target([6, 0, -1, 5, 1, 1], 'rest')], good), -1, 'a low corner past its high one')
  assert.equal(pickUse([target([5, 1, -1, 6, 0, 1], 'rest')], ray(0, 0.5, 0, 1, 0, 0)), -1)
})

test('pickUse: the reach is 40 m to where the ray enters, measured along the look', () => {
  const look = ray(0, 0.5, 0, 1, 0, 0)
  assert.equal(pickUse([target(slabAt(39), 'rest')], look), 0)
  assert.equal(pickUse([target(slabAt(40), 'rest')], look), 0, 'at the reach')
  assert.equal(pickUse([target(slabAt(40.001), 'rest')], look), -1, 'a millimetre past it')
  assert.equal(pickUse([target(slabAt(40.001), 'rest')], ray(0, 0.5, 0, 7, 0, 0)), -1, 'however long the direction')
  assert.equal(pickUse([target(slabAt(40), 'rest')], ray(0, 0.5, 0, 1e-6, 0, 0)), 0, 'or short')
  // Along a slant the distance is the ray's, not one axis's: 30 m forward and 30 m across is past the reach.
  const wide: UseBox = [30, 0, -50, 31, 1, 50]
  assert.equal(pickUse([target(wide, 'rest')], ray(0, 0.5, 0, 1, 0, 0.8)), 0, '38.4 m')
  assert.equal(pickUse([target(wide, 'rest')], ray(0, 0.5, 0, 1, 0, 1)), -1, '42.4 m')
})

test('in a furnished room: a look from the doorway picks the piece it rests on, and a plant set in the way hides it', () => {
  const home = 0
  const sofa = P(163, 2, 24), bed = P(169, 10, 21), plant = P(177, 4, 27), lamp = P(174, 20, 24)
  const placed: Piece[] = []
  for (const p of [sofa, bed, lamp]) { assert.equal(canPlace(home, placed, p), 'ok', JSON.stringify(p)); placed.push(p) }
  const targets = (pieces: readonly Piece[]): UseTarget[] => pieces.map((p) => target(world(lookBox(p)!), lineUse(p.id)))
  const centre = (p: Piece) => { const b = lookBox(p)!; return { u: (b[0] + b[2]) / 2, v: (b[1] + b[3]) / 2 } }
  // An eye 1.6 m up, on the plant's column a few cells toward the doorway, looking down at the sofa's seat.
  const eye = { u: -GRID_HALF + 30 * CELL, v: -GRID_HALF + 4.5 * CELL }
  const at = (p: Piece, y = 0.5) => ray(eye.u, 1.6, eye.v, centre(p).u - eye.u, y - 1.6, centre(p).v - eye.v)
  assert.equal(placed[pickUse(targets(placed), at(sofa))], sofa)
  assert.equal(lineUse(placed[pickUse(targets(placed), at(sofa))].id), 'rest')
  assert.equal(placed[pickUse(targets(placed), at(bed))], bed, 'past the sofa\'s end, the bed behind it')
  assert.equal(placed[pickUse(targets(placed), at(lamp))], lamp)
  assert.equal(lineUse(lamp.id), null, 'a lamp is looked at and offers nothing')
  // Straight up at the ceiling, and down at the bare floor between the pieces: nothing.
  assert.equal(pickUse(targets(placed), ray(eye.u, 1.6, eye.v, 0, 1, 0)), -1)
  assert.equal(pickUse(targets(placed), ray(eye.u, 1.6, eye.v, 0, -1, 0)), -1)
  // The plant goes between the eye and the sofa: the same look now rests on the plant, which has no use.
  assert.equal(canPlace(home, placed, plant), 'ok')
  const withPlant = [...placed, plant]
  const down = ray(eye.u, 1.6, eye.v, centre(sofa).u - eye.u, 0.5 - 1.6, 0)
  assert.equal(placed[pickUse(targets(placed), down)], sofa, 'before the plant, straight down the column')
  assert.equal(withPlant[pickUse(targets(withPlant), down)], plant)
  assert.equal(lineUse(plant.id), null)
})

// ---------------------------------------------------------------- the fuzz

/** Numbers of an ordinary room: positions within ±20 m, and no size or direction the arithmetic cannot hold. */
const ordinary = (xs: readonly number[]) => xs.every((x) => Number.isFinite(x) && Math.abs(x) <= 1e3)

/**
 * Where a unit ray first comes inside `b` padded by `pad` (negative: shrunk), within `reach`, or Infinity: the ray is
 * inside at once, or it comes in through one of the six faces, so the first of those seven places that lies in the box
 * is the answer. Written from the box's faces, not from the slab test pickUse runs.
 */
function enters(b: UseBox, pad: number, o: readonly number[], d: readonly number[], reach: number): number {
  const lo = [b[0] - pad, b[1] - pad, b[2] - pad], hi = [b[3] + pad, b[4] + pad, b[5] + pad]
  if (lo.some((x, k) => x > hi[k])) return Infinity
  const places = [0]
  for (let k = 0; k < 3; k++) if (d[k] !== 0) places.push((lo[k] - o[k]) / d[k], (hi[k] - o[k]) / d[k])
  let first = Infinity
  for (const t of places) {
    if (!(t >= 0 && t <= reach) || t >= first) continue
    if ([0, 1, 2].every((k) => o[k] + t * d[k] >= lo[k] - 1e-9 && o[k] + t * d[k] <= hi[k] + 1e-9)) first = t
  }
  return first
}

test('3,000 seeded cases: pickUse never returns an index outside the list, a box the ray misses, or a box behind one the ray clearly enters first', () => {
  const TOL = 1e-6
  const number = (g: Gen, lo: number, hi: number) => (g.bool(0.03) ? nastyNumber(g, g.float(lo, hi)) : g.float(lo, hi))
  let picks = 0, misses = 0, refused = 0
  forAll('pickUse picks only what the ray enters first', { seed: 0x05e5eed, runs: 3000 }, (g) => {
    const boxes: UseTarget[] = Array.from({ length: g.int(0, 16) }, () => {
      const x = number(g, -15, 15), y = number(g, 0, 3), z = number(g, -15, 15)
      return target([x, y, z, x + number(g, 0, 4), y + number(g, 0, 2.5), z + number(g, 0, 4)], g.bool() ? g.pick(USE_KINDS) : null)
    })
    // An eye in the room. It looks at a point of one of the boxes (through whatever stands in the way), along an axis
    // (so the ray runs along faces), or anywhere; now and then one of its numbers is not a number a ray can have.
    const o = [number(g, -15, 15), number(g, 0, 3), number(g, -15, 15)]
    let d = [number(g, -1, 1), number(g, -1, 1), number(g, -1, 1)]
    const how = g.next()
    if (how < 0.55 && boxes.length > 0) {
      const b = g.pick(boxes).box
      d = [0, 1, 2].map((k) => b[k] + (b[k + 3] - b[k]) * g.next() - o[k])
    } else if (how < 0.7) {
      const k = g.int(0, 2)
      d = [0, 1, 2].map((j) => (j === k ? g.pick([1, -1]) : 0))
    }
    const numbers = [...o, ...d]
    if (g.bool(0.03)) numbers[g.int(0, 5)] = g.pick([Number.NaN, Infinity, -Infinity])
    if (g.bool(0.01)) numbers.fill(0, 3)
    const look = ray(numbers[0], numbers[1], numbers[2], numbers[3], numbers[4], numbers[5])
    return { boxes, look }
  }, ({ boxes, look }) => {
    const i = pickUse(boxes, look)
    assert.ok(Number.isInteger(i) && i >= -1 && i < boxes.length, `index ${i} of ${boxes.length}`)
    const o = [look.ox, look.oy, look.oz], raw = [look.dx, look.dy, look.dz]
    const most = Math.max(...raw.map(Math.abs))
    if (![...o, ...raw].every(Number.isFinite) || most === 0) { assert.equal(i, -1, 'a ray that is no ray'); refused++; return }
    const sound = (b: UseBox) => b.every(Number.isFinite) && b[0] <= b[3] && b[1] <= b[4] && b[2] <= b[5]
    if (i >= 0) assert.ok(sound(boxes[i].box), 'a box that is not sound was picked')
    if (!ordinary([...o, ...raw.map((x) => x / most)])) return
    const length = Math.hypot(...raw.map((x) => x / most)), d = raw.map((x) => x / most / length)
    const known = boxes.map((t) => sound(t.box) && ordinary(t.box))
    if (i >= 0 && known[i]) {
      const mine = enters(boxes[i].box, TOL, o, d, USE.reach + TOL)
      assert.ok(Number.isFinite(mine), 'the ray misses the box it picked')
      for (const [j, t] of boxes.entries()) if (known[j]) assert.ok(enters(t.box, -TOL, o, d, USE.reach - TOL) >= mine - 1e-9, `box ${j} is clearly entered before box ${i}`)
      picks++
    } else if (i < 0) {
      for (const [j, t] of boxes.entries()) if (known[j]) assert.equal(enters(t.box, -TOL, o, d, USE.reach - TOL), Infinity, `box ${j} is clearly entered and nothing was picked`)
      misses++
    }
  })
  assert.ok(picks > 300 && misses > 300 && refused > 20, `${picks} picks, ${misses} misses, ${refused} rays refused`)
})

// ---------------------------------------------------------------- the file itself

test('homeUse.ts is pure: it imports only the floor plan and the furnishing rules, and names no page, clock or store', () => {
  const src = readFileSync(new URL('./homeUse.ts', import.meta.url), 'utf8')
  const imports = [...src.matchAll(/^import [^\n]* from '([^']+)'$/gm)].map((m) => m[1])
  assert.ok(imports.length > 0 && imports.every((from) => from === './homeGrid.ts' || from === './homeLayout.ts'), imports.join(', '))
  assert.doesNotMatch(src, /\bimport\(/, 'no import at run time')
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '')
  assert.doesNotMatch(code, /\b(?:document|window|navigator|localStorage|sessionStorage|performance|Date|setTimeout|setInterval|requestAnimationFrame|fetch|postMessage)\b/)
  assert.doesNotMatch(code, /Math\.random/)
})

test('no function of homeUse.ts is named as a React hook is, so the page may call each one anywhere', () => {
  // The linter (react/rules-of-hooks) reads any call of a name that is "use" and a capital as a hook, and refuses it
  // inside a plain function, a loop or a branch. These are plain functions, called in all three.
  const names = Object.keys(homeUse)
  assert.deepEqual(names.sort(), ['USE', 'USE_KINDS', 'USE_OF', 'lineUse', 'lookBox', 'pickUse', 'usesIn'])
  for (const name of names) assert.doesNotMatch(name, /^use[A-Z0-9]/, name)
})
