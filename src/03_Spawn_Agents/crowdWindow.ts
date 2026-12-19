// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? A generated region's crowd walks one street window of its map (16 blocks, 640 m), and
 * the window travels with the players so people walk the whole map. This decides where the window goes: a block at a
 * time behind the players (follow), straight to where someone stands (recentre), never past the map's streets
 * (bounds), and what the crowd needs to walk a window there (packs: its street words, rooms, route table and the
 * rooms it does not hold), all from the whole map's grid (streets.ts mapStreetGrid). Pure: no GPU, no clock.
 * What breaks if it is removed? Nothing would say where the window goes, so the crowd would stay round the start.
 */
import { CITY } from '../01_Initialize_World/city.ts'
import { lotInWindow, packStreets, windowOf, windowOrigin, WINDOW_BLOCKS, type StreetGrid } from '../01_Initialize_World/region/streets.ts'
import { packRooms, type Workplace } from '../01_Initialize_World/interiors.ts'
import { packRoutes } from '../01_Initialize_World/region/workplaces.ts'

const P = CITY.pitch
const B = WINDOW_BLOCKS
/** The window's side, m. */
const SIDE = B * P

/**
 * How far the players' centre may stand from the window's centre along an axis before the window steps a block that
 * way, m: just short of a block, so a step leaves them 4 m past the new centre on the far side (no step back at once)
 * and the people it leaves stand some 320 m from them (crowdReseat.ts HIDE keeps 280 m).
 */
export const FOLLOW = 36

/** Where a window stands: the street lines (k0, m0) of its north-west corner, engine block indices. */
export interface WindowCorner {
  readonly k0: number
  readonly m0: number
}

/** What the crowd needs to walk the window at a corner (crowdSensor.ts CrowdMove): its grid and the tables packed from it. */
export interface WindowPacks {
  /** The window's own street grid (streets.ts windowOf). */
  readonly grid: StreetGrid
  /** Its street words (streets.ts packStreets). */
  readonly streets: Uint32Array
  /** The rooms block (interiors.ts packRooms: only the rooms on its lots) and route table; absent without rooms. */
  readonly rooms?: Float32Array
  readonly routes?: Uint32Array
  /** The room slots not on its lots (bit r): a workday leg into one is re-aimed. */
  readonly absent: number
}

/** How many windows' packs are kept (a step plans at most three tries; a teleport and a step back add two). */
const PACKS_KEPT = 8

/** The window of one region's crowd over its whole map: where it may stand, and where it goes. */
export class CrowdWindow {
  readonly map: StreetGrid
  /** The region's rooms, as the crowd was built with them (slot r is room r): frozen copies. */
  readonly rooms: readonly Workplace[]
  /** The corners the window may take, inclusive: inside the map's streets on each axis (as windowOrigin clamps). */
  readonly bounds: { readonly k0: readonly [number, number]; readonly m0: readonly [number, number] }
  readonly #packs = new Map<string, WindowPacks>()

  /** `map`: the whole map's grid (at least a window across, its corner on the pitch); `rooms`: the region's workplaces. */
  constructor(map: StreetGrid, rooms: readonly Workplace[] | null) {
    const S = map.blocks
    if (!(Number.isInteger(S) && S >= B && map.h.length === (S + 1) * S && map.v.length === (S + 1) * S)) {
      throw new RangeError(`a crowd map is at least ${B} whole blocks across with a segment list each way`)
    }
    if (map.originX % P !== 0 || map.originZ % P !== 0) throw new RangeError('a crowd map\'s corner stands on the pitch')
    this.map = map
    this.rooms = Object.freeze([...(rooms ?? [])])
    // The window's corners at the two ends of each axis: where windowOrigin puts it for someone far off either way.
    const far = 1e9
    const lo = windowOrigin(map, { x: -far, z: -far }), hi = windowOrigin(map, { x: far, z: far })
    this.bounds = Object.freeze({ k0: Object.freeze([lo.k0, hi.k0] as const), m0: Object.freeze([lo.m0, hi.m0] as const) })
  }

  /**
   * The window centred on the block under `around`, inside the map's streets: streets.ts windowOrigin's corner, read
   * off `bounds` (which windowOrigin gave) so a teleport costs no pass over the map.
   */
  recentre(around: { x: number; z: number }): WindowCorner {
    const at = (along: number, [lo, hi]: readonly [number, number]) => Math.max(lo, Math.min(hi, Math.round(along / P) - B / 2))
    return { k0: at(around.x, this.bounds.k0), m0: at(around.z, this.bounds.m0) }
  }

  /**
   * Where the window at `at` goes for players whose centre is `centre`: a block towards them on each axis along which
   * they stand more than FOLLOW from its centre, inside `bounds`; `at` itself (the same object) when it stays.
   */
  follow<T extends WindowCorner>(at: T, centre: { x: number; z: number }): T | WindowCorner {
    const step = (corner: number, along: number, [lo, hi]: readonly [number, number]) => {
      const off = along - (corner * P + SIDE / 2)
      const to = off > FOLLOW ? corner + 1 : off < -FOLLOW ? corner - 1 : corner
      return Math.max(lo, Math.min(hi, to))
    }
    if (!Number.isFinite(centre.x) || !Number.isFinite(centre.z)) return at
    const k0 = step(at.k0, centre.x, this.bounds.k0), m0 = step(at.m0, centre.z, this.bounds.m0)
    return k0 === at.k0 && m0 === at.m0 ? at : { k0, m0 }
  }

  /** What the crowd walks the window at `to` with (kept for the last few corners asked; never to be written to). */
  packs(to: WindowCorner): WindowPacks {
    const key = `${to.k0},${to.m0}`
    const kept = this.#packs.get(key)
    if (kept) return kept
    const grid = windowOf(this.map, to.k0, to.m0)
    const rooms = this.rooms
    const on = (room: Workplace) => lotInWindow(grid, room.k, room.m)
    let absent = 0
    rooms.forEach((room, r) => { if (!on(room)) absent |= 1 << r })
    const packs: WindowPacks = Object.freeze({
      grid, streets: packStreets(grid),
      ...(rooms.length > 0 && { rooms: packRooms(rooms, undefined, on), routes: packRoutes(rooms, grid) }),
      absent: absent >>> 0,
    })
    if (this.#packs.size >= PACKS_KEPT) this.#packs.delete(this.#packs.keys().next().value!)
    this.#packs.set(key, packs)
    return packs
  }
}
