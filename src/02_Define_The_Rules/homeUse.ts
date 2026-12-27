// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It says what the furniture in a home is for, and which piece a look picks. A furniture
 * line (homeLayout.ts SHAPES) may have one use, the same in every home and on every device, chosen for what the piece
 * means: a bed or a sofa is rest, a desk is where progress is read, a bookcase holds the lessons. The page opens that
 * function from wherever the player stands, with no walk to the piece, and every function stays reachable without the
 * furniture (the Menu, the console, Sloane's card, the home card, a deed's row at the design house): a piece reminds,
 * it never gates. This file holds the table of uses, the box a look is tested against (lookBox: the piece's solid,
 * grown a little so a low piece is easy to aim at), and the pick itself (pickUse: a ray against the room's boxes,
 * nearest first, so a piece in front hides the one behind it).
 *
 * It is pure and page-safe: no DOM, no clock, no storage, and it imports only homeLayout.ts. Using a piece never moves
 * anything in the realm; what a use does is the page's (07_Execute_Actions), which reads the kind this file names.
 * What breaks if it is removed? Nothing in a home could be used: the engine would have no piece to offer under the
 * player's look and the page no kind to act on, and a home's furniture would again only be walked round.
 */
import { footprint, shapeOf, solidBox, type Piece, type RoomBox } from './homeLayout.ts'

// ---------------------------------------------------------------- the uses

/** What using a piece opens, by name. The page words each one and acts on it; this file only names them. */
export const USE_KINDS = Object.freeze(['rest', 'console', 'progress', 'lessons', 'team', 'hardware', 'wardrobe', 'travel'] as const)
export type UseKind = (typeof USE_KINDS)[number]

/**
 * Each furniture line's use, by catalogue id. Shipped data, like the shapes: a line's use never changes once shipped,
 * so a piece a player has learned keeps its meaning. One use a line; a line that is not here has none, and still
 * counts for comfort (homeLayout.ts comfortOf).
 */
export const USE_OF: Readonly<Record<number, UseKind>> = Object.freeze({
  160: 'progress', // the desk: where the operator's progress is read
  161: 'console', // the console station
  162: 'travel', // the holographic city table: the way to another home of one's own
  163: 'rest', // the sofa
  164: 'lessons', // the bookcase
  169: 'rest', // the bed
  170: 'wardrobe', // the armoire
  175: 'team', // the wall display: the team at work
  176: 'hardware', // the server rack
})

/**
 * The use of furniture line `id`, or null when the line has none (or no line has that id). No function of this file is
 * named "use" and a capital: the page's linter reads such a name as a React hook and refuses a plain call of it.
 */
export function lineUse(id: number): UseKind | null {
  return Object.hasOwn(USE_OF, id) ? USE_OF[id] : null
}

/** A placed piece and what it is used for. */
export interface PieceUse { readonly piece: Piece; readonly kind: UseKind }

/**
 * The pieces of `placed` with a use, in reading order: back row first, then left to right (as homeLayout.ts stationsIn
 * lists workstations). A piece that is not well formed has none.
 */
export function usesIn(placed: readonly Piece[]): PieceUse[] {
  const out: PieceUse[] = []
  for (const piece of placed) {
    const kind = lineUse(piece.id)
    if (kind !== null && footprint(piece) !== null) out.push({ piece, kind })
  }
  return out.sort((a, b) => a.piece.r - b.piece.r || a.piece.c - b.piece.c)
}

// ---------------------------------------------------------------- the look

/**
 * The look's numbers, m. `grow`: how far a piece's box reaches past its solid on each side, so its edge need not be hit
 * exactly. `top`: the least height the box stands to, so a bed or a sofa is as easy to aim at as a bookcase. `reach`:
 * how far a look picks, a room's far corner from its near one.
 */
export const USE = Object.freeze({ grow: 0.12, top: 1.2, reach: 40 })

/**
 * The box a look at piece `p` is tested against, in the room frame: its solid (homeLayout.ts solidBox) grown USE.grow
 * on each side, from the floor to the piece's own top or USE.top, whichever is higher. The top is the drawn one, not
 * the solid's, which never passes SOLID_MAX: to a look the top shelves of a bookcase are the bookcase. Every piece has
 * a box, with a use or without, because a piece without a use still hides the one behind it. Null for a piece that is
 * not well formed.
 */
export function lookBox(p: Piece): RoomBox | null {
  const s = solidBox(p)
  if (!s) return null
  const top = Math.max(USE.top, ...shapeOf(p.id)!.boxes.map((part) => part.y1))
  return [s[0] - USE.grow, s[1] - USE.grow, s[2] + USE.grow, s[3] + USE.grow, 0, top]
}

/** A box in the world, as the city writes one: [x0, y0, z0, x1, y1, z1], m, y up. */
export type UseBox = readonly [number, number, number, number, number, number]

/** One placed piece as a look meets it: its box in the world, and its use (null: it only hides what is behind it). */
export interface UseTarget { readonly box: UseBox; readonly use: UseKind | null }

/** A look: from (ox, oy, oz) along (dx, dy, dz), in the world. The direction need not be a unit one. */
export interface UseRay { readonly ox: number; readonly oy: number; readonly oz: number; readonly dx: number; readonly dy: number; readonly dz: number }

/**
 * The slab test's running interval, m along the ray: [where it enters, where it leaves]. It is module scratch, so that
 * pickUse allocates nothing, and a typed array, because a number is written into one in place; a module variable would
 * make a new object of every fraction written to it, some ninety a look in a full room.
 */
const span = new Float64Array(2)

/** Narrows `span` to where o + t · d lies between lo and hi; it is empty once its first number passes its second. */
function slab(o: number, d: number, lo: number, hi: number): void {
  if (d === 0) {
    // Along the faces: the ray stays between them all the way, or never comes between them.
    if (o < lo || o > hi) span[0] = Infinity
    return
  }
  const a = (lo - o) / d, b = (hi - o) / d
  span[0] = Math.max(span[0], Math.min(a, b))
  span[1] = Math.min(span[1], Math.max(a, b))
}

/** Whether `b` is a box a ray can be tested against: six finite numbers, no low corner past its high one. */
function sound(b: UseBox): boolean {
  for (let k = 0; k < 6; k++) if (!Number.isFinite(b[k])) return false
  return b[0] <= b[3] && b[1] <= b[4] && b[2] <= b[5]
}

/**
 * Which of `boxes` the look `ray` picks: the index of the nearest box the ray enters within USE.reach, or -1 for
 * none. `boxes` is every placed piece of the room, with a use or without, so a piece in front hides the one behind it;
 * the caller reads the picked piece's use. A ray that starts inside a box picks that box (it is entered at once), and
 * of two entered at the same distance the earlier in the list is picked. A ray with no direction, or with a number
 * that is not finite, picks nothing; a box that is not sound (a number that is not finite, or a low corner past its
 * high one) is never picked.
 */
export function pickUse(boxes: readonly UseTarget[], ray: UseRay): number {
  const { ox, oy, oz } = ray
  // The direction is scaled by its largest part before its length is taken, so no finite direction overflows (and a
  // plain square root will do: Math.hypot makes an array of what it is given).
  const most = Math.max(Math.abs(ray.dx), Math.abs(ray.dy), Math.abs(ray.dz))
  if (!Number.isFinite(ox) || !Number.isFinite(oy) || !Number.isFinite(oz) || !Number.isFinite(most) || most === 0) return -1
  const sx = ray.dx / most, sy = ray.dy / most, sz = ray.dz / most
  const length = Math.sqrt(sx * sx + sy * sy + sz * sz)
  const dx = sx / length, dy = sy / length, dz = sz / length
  let best = -1, nearest = Infinity
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i].box
    if (!sound(b)) continue
    span[0] = 0
    span[1] = USE.reach
    slab(ox, dx, b[0], b[3])
    slab(oy, dy, b[1], b[4])
    slab(oz, dz, b[2], b[5])
    // The direction is a unit one here, so span[0] is the distance to where the ray enters, m.
    if (span[0] <= span[1] && span[0] < nearest) { best = i; nearest = span[0] }
  }
  return best
}
