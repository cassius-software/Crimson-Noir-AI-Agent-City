// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It turns a region pack (region/pack.ts) into what the page draws and what the physics
 * worker builds, in the engine's frame:
 * - the layout: where the region sits (away from the procedural grid the GPU crowd still walks, which is hidden in a
 *   region, so none of it can meet the region);
 * - the meshes: every building extruded from its surveyed footprint to its surveyed height, walls and roof, merged by
 *   tile and dressed by the city's own facade shader (its windows follow each wall, at any angle); roads and sidewalks
 *   as ribbons at their surveyed widths, with centre lines and lane dashes, a patch of plain asphalt (and of plain
 *   pavement) over every junction where two ribbons would otherwise share one plane; water; the ground. Each surface
 *   lies at its own height (SURFACE), and that height alone keeps it over the one below: see SURFACE for why no
 *   polygon offset is used; after dark the asphalt, the pavement and the lawn glow with the map's painted light
 *   (region/paintedLight.ts: the lamps' pools, the shopfronts' spill and the rooms' lit floors, one picture, one
 *   texture sample), wherever no real light stands in for it;
 * - the physics: every wall as a segment with its height, the lake's shoreline as a low wall, and the region's edge;
 * - places: the fictional name of the street you stand on and the nearest cross street, and a spawn on a sidewalk;
 * - the workplaces', the shops' and the homes' lots hollowed (hollowLots): the buildings on the lots
 *   region/placement.ts chose, all over the map, are put out of sight and out of the walls, and the
 *   rooms (interiors.ts), the shops (storefronts.ts) and the homes (properties.ts) stand there instead, as boxes the
 *   city's renderer and colliders take: the glass shell, the furniture or the fixtures, the ceiling slab in the
 *   podium's finish, and whatever stood above the slab carried on it; each room's, shop's and home's floor is paved.
 * What breaks if it is removed? A region pack can be compiled but never walked.
 */
import {
  BufferGeometry, ClampToEdgeWrapping, DataTexture, Float32BufferAttribute, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshStandardNodeMaterial, NoColorSpace,
  PlaneGeometry, RGBAFormat, ShapeUtils, UnsignedByteType, Vector2, type Node, type Texture, type UniformNode, type Vector4,
} from 'three/webgpu'
import { abs, attribute, float, fract, length, mix, positionWorld, smoothstep, step, texture, vec2, vec3 } from 'three/tsl'
import { CITY, STYLE, type Box, type Building } from '../city.ts'
import type { FbmSet } from '../fbmTexture.ts'
import { ROOM, doorDir, toWorld, workplacesAt, type Side, type Workplace, type WorkplaceLot } from '../interiors.ts'
import { homesAt, type Home, type HomeLot } from '../properties.ts'
import { shopsAt, type Shop, type ShopLot } from '../storefronts.ts'
import { buildingMaterial, waterMaterial, type RealLight } from '../materials.ts'
import { applyMatrixMode } from '../matrixMode.ts'
import { clipRing, isRect, type Pt, type Rect } from './clip.ts'
import { BUILDING_KIND, DM, FLOW, ROAD_CLASS, WATER_KIND, polygonAt, polygonCount, roadAt, type RegionPack } from './pack.ts'
import { PAINT_MARGIN, PAINT_TEXEL, type PaintedLight } from './paintedLight.ts'
import type { RegionPlacement } from './placement.ts'
import { PROP_FOLD } from './propTiles.ts'
import { quarterAt, quarterName } from './quarters.ts'
import { LANE_WIDTH, SIDEWALK, roadWidth } from './streets.ts'
import type { Crossing, RegionTransit } from './transit.ts'
import { buildingLot, slabPodium, type LotBuilding } from './workplaces.ts'

type F = Node<'float'>
type V3 = Node<'vec3'>
/**
 * The painted light a surface of colour `base` takes (paintedGlow). `fixtures`, given by the pavement alone: 1 on a
 * workplace's floor (its vertices' attribute), 0 elsewhere.
 */
type Glow = (base: V3, fixtures?: F) => V3

/** Where the region's south-west corner sits in the engine's frame: clear of the procedural grid (0..640 m). */
export const REGION_CORNER = Object.freeze({ x: 2000, z: 2000 })
/** Lane width, m, and the sidewalk each side of a street that has one, and a road's width by class: streets.ts holds them (pure, the worker reads them). */
export { LANE_WIDTH, SIDEWALK, roadWidth }
/**
 * The height over the ground, m, of each paved or wet surface the region draws, lowest first; each lies strictly over
 * the one below. The renderer's reversed depth32float buffer (world.ts createRenderer, docs/stutter-and-depth.md)
 * resolves about d · 1.2e-7 m at d metres along the view, so the 5 mm between the closest two is thousands of steps
 * anywhere in the 2.4 km view, and the height alone decides what shows. No surface asks for a polygon offset:
 * three r186's WebGPU backend hands a material's polygonOffset to the pipeline as it is, and under a reversed buffer
 * (where the far plane is 0) the negative offset that means "toward the camera" under a conventional one pushes the
 * surface away instead, by the slope term, about 7e-5 of the depth range per unit of factor at eye height; that is
 * more than 4.5 cm of height past some 18 m, so the streets, the sidewalks and the lake sank under the lawn from there
 * to the horizon (three fixes the sign upstream, after r186: with the fix the same offset would be right again, so
 * none is used, and the result is the same under either three).
 */
export const SURFACE = Object.freeze({
  water: 0.02,
  sidewalk: 0.035,
  /** A junction's pavement, over the two sidewalks that cross there. */
  sidewalkJunction: 0.04,
  road: 0.045,
  /** A junction's asphalt, over the two carriageways that cross there. */
  roadJunction: 0.05,
  /** Painted markings (region/transit.ts: the zebra crossings, the strip's bars and centreline), over the asphalt and the junctions they lie on. */
  marking: 0.055,
})
/** Metres a workplace doorway's sill (regionMeshes) runs past its glass wall's outer face, onto the forecourt. */
export const SILL = 0.25
/**
 * The longest piece, m, any of those surfaces is drawn in: the ground is a grid of cells this wide, a water polygon
 * is cut into the cells it covers, a ribbon's segments are split to this length. A rasteriser interpolates a pixel's
 * depth from its triangle's three vertices, and the farther those lie (an 8.5 km ground plane was two triangles, a
 * lake strip 2.5 km long) the less of the depth's precision survives: near the metropolis's edge the ground won
 * against the streets 4.5 cm over it from the first metre out, and a 2.5 km strip of lake against the causeway on it,
 * on the software adapter. Pieces this short keep every vertex within sight of the pixel, as a building's wall is.
 */
export const SURFACE_PIECE = 128
/**
 * The longest piece, m, a street's ribbons (its carriageway and sidewalks) are drawn in, shorter than SURFACE_PIECE: a
 * junction's pavement lies 5 mm under the carriageway that crosses it, and with the scene multisampled (postfx.ts) each
 * pixel's depth is also taken at four points off its centre, where the software adapter's interpolation across a
 * 128 m piece lost those 5 mm, and a pale line of pavement crossed the road at every junction some 50 m off. In 32 m
 * pieces it holds; the streets take about three times the vertices (some 21,000 more on the metropolis's street window).
 */
export const RIBBON_PIECE = 32
/** Height of the lake's shoreline wall and of the region's edge wall (physics only), m. */
export const SHORE_WALL = 1.2
export const EDGE_WALL = 4

export interface RegionLayout {
  /** Added to the pack's coordinates (metres) to get the engine's. */
  offset: { x: number; z: number }
  /** The region in the engine's frame. */
  bounds: Rect
  /** Ground paved as sidewalk besides the streets', in the engine's frame: the workplaces' floors (hollowLots). */
  floors?: Floor[]
}

/**
 * A paved floor (RegionLayout.floors). `fixtures`: a workplace's room, under its ceiling's real fixtures (paintedGlow).
 * `threshold`: that room's doorway, the strip through its glass wall, `out` the way out (a unit vector along x or z).
 */
export interface Floor extends Rect { fixtures?: true; threshold?: Threshold }
/** A doorway's strip through its glass wall, from the room's side to the forecourt's, `out` the way out. */
export interface Threshold extends Rect { out: { x: number; z: number } }

export function layoutOf(pack: RegionPack): RegionLayout {
  const b = pack.bounds
  const offset = { x: Math.round(REGION_CORNER.x - b.x0), z: Math.round(REGION_CORNER.z - b.z0) }
  return { offset, bounds: { x0: b.x0 + offset.x, z0: b.z0 + offset.z, x1: b.x1 + offset.x, z1: b.z1 + offset.z } }
}

const shift = (l: RegionLayout, pts: readonly Pt[]): Pt[] => pts.map(([x, z]) => [x + l.offset.x, z + l.offset.z] as Pt)

// ---------------------------------------------------------------- physics

/** What the physics worker builds a region from: its bounds, and every wall as (x0, z0, x1, z1, height), m. */
export interface RegionPhysics {
  bounds: Rect
  walls: Float32Array
}

/**
 * Every standing building of a generated region as the box of its footprint, [x0, 0, z0, x1, height, z1] in engine
 * metres: what stands in a sound's way (acoustics.ts boxGrid), all over the map, where the physics worker has the same
 * buildings as walls (regionPhysics). Read from the hollowed pack (hollowLots), so a building put out of a room's way
 * (height 0) is not in it; the rooms' own boxes come with the plan. A generated footprint is a rectangle along the axes
 * (clip.ts isRect), so its box is the building; a surveyed region's are not, and nobody asks for its boxes.
 */
export function regionBoxes(pack: Pick<RegionPack, 'buildings'>, l: RegionLayout): Box[] {
  const { polyStart, ringStart, xz, height } = pack.buildings
  const out: Box[] = []
  for (let i = 0; i < polygonCount(pack.buildings); i++) {
    const h = height[i] / DM, ring = polyStart[i]
    if (!(h > 0) || !(polyStart[i + 1] > ring)) continue
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity
    for (let p = ringStart[ring]; p < ringStart[ring + 1]; p++) {
      const x = xz[2 * p] / DM, z = xz[2 * p + 1] / DM
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (z < z0) z0 = z
      if (z > z1) z1 = z
    }
    if (x1 > x0 && z1 > z0) out.push([x0 + l.offset.x, 0, z0 + l.offset.z, x1 + l.offset.x, h, z1 + l.offset.z])
  }
  return out
}

/** Twice the signed area of a ring in the standard (x, z) sense: positive counter-clockwise with z pointing up. */
const area2 = (r: readonly Pt[]): number => {
  let s = 0
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += r[j][0] * r[i][1] - r[i][0] * r[j][1]
  return s
}

/**
 * `openings`: crossings besides the roads' that open the shore wall, each the width of what crosses (region/transit.ts:
 * the pier, so the avatar walks from the quay onto the deck); none for a region without transit.
 */
export function regionPhysics(pack: RegionPack, l: RegionLayout, openings: readonly Crossing[] = []): RegionPhysics {
  const w: number[] = []
  for (let i = 0; i < polygonCount(pack.buildings); i++) {
    const h = pack.buildings.height[i] / DM
    // A building of no height is one hollowLots put out of a room's way: it has no walls. No pack writes one.
    if (!(h > 0)) continue
    for (const ring of polygonAt(pack.buildings, i)) {
      const r = shift(l, ring)
      for (let k = 0; k < r.length; k++) {
        const a = r[k], b = r[(k + 1) % r.length]
        w.push(a[0], a[1], b[0], b[1], h)
      }
    }
  }
  // The lake's shoreline, but not where the region's edge cut it: an edge lying along one side of the box, and not
  // where a road crosses it (a bridge: the wall is cut for the road's whole width, carriageway and sidewalks).
  const b = l.bounds
  const alongBox = (p: Pt, q: Pt) => (Math.abs(p[0] - b.x0) < 0.2 && Math.abs(q[0] - b.x0) < 0.2) || (Math.abs(p[0] - b.x1) < 0.2 && Math.abs(q[0] - b.x1) < 0.2) ||
    (Math.abs(p[1] - b.z0) < 0.2 && Math.abs(q[1] - b.z0) < 0.2) || (Math.abs(p[1] - b.z1) < 0.2 && Math.abs(q[1] - b.z1) < 0.2)
  const bridges = roadCrossings(pack, l, openings)
  for (let i = 0; i < polygonCount(pack.water); i++) {
    if (pack.water.kind[i] !== WATER_KIND.lake) continue
    for (const ring of polygonAt(pack.water, i)) {
      const r = shift(l, ring)
      for (let k = 0; k < r.length; k++) {
        const p = r[k], q = r[(k + 1) % r.length]
        if (alongBox(p, q)) continue
        for (const [a, c] of bridges.cut(p, q)) w.push(a[0], a[1], c[0], c[1], SHORE_WALL)
      }
    }
  }
  // The region's edge.
  const c: Pt[] = [[b.x0, b.z0], [b.x1, b.z0], [b.x1, b.z1], [b.x0, b.z1]]
  for (let k = 0; k < 4; k++) w.push(c[k][0], c[k][1], c[(k + 1) % 4][0], c[(k + 1) % 4][1], EDGE_WALL)
  return { bounds: b, walls: new Float32Array(w) }
}

/**
 * Where roads cross a wall: the pieces of a wall segment left once every road that crosses or touches it has cut a gap
 * of its own width (regionWorld roadWidth: the carriageway and, where it has them, the sidewalks). A bridge over the
 * lake is a road across the shoreline; without the gap, a car driving it would hit the shore wall.
 */
function roadCrossings(pack: RegionPack, l: RegionLayout, openings: readonly Crossing[] = []): { cut(p: Pt, q: Pt): [Pt, Pt][] } {
  const roads: { a: Pt; b: Pt; half: number }[] = openings.map(({ a, b, half }) => ({ a, b, half }))
  for (let i = 0; i < pack.roads.cls.length; i++) {
    const cls = pack.roads.cls[i]
    if (cls === ROAD_CLASS.ferry) continue
    const { carriage, sidewalk } = roadWidth(cls, pack.roads.lanes[i])
    const half = carriage / 2 + (sidewalk ? SIDEWALK : 0)
    const pts = shift(l, roadAt(pack, i))
    for (let k = 0; k + 1 < pts.length; k++) roads.push({ a: pts[k], b: pts[k + 1], half })
  }
  return {
    cut(p, q) {
      const dx = q[0] - p[0], dz = q[1] - p[1], len = Math.hypot(dx, dz)
      if (!(len > 1e-6)) return []
      const gaps: [number, number][] = []
      for (const { a, b, half } of roads) {
        // The two segments' crossing, as fractions along each; a road end on the wall (a bridge starting at the shore)
        // counts, as does a wall end on the road.
        const ex = b[0] - a[0], ez = b[1] - a[1]
        const den = dx * ez - dz * ex
        if (Math.abs(den) < 1e-9) continue
        const t = ((a[0] - p[0]) * ez - (a[1] - p[1]) * ex) / den
        const u = ((a[0] - p[0]) * dz - (a[1] - p[1]) * dx) / den
        const eps = 1e-6
        if (t < -eps || t > 1 + eps || u < -eps || u > 1 + eps) continue
        // The gap along the wall: the road's half-width, widened by the crossing's slant.
        const cos = Math.abs(dx * ez - dz * ex) / (len * Math.hypot(ex, ez))
        const reach = half / Math.max(cos, 0.2) / len
        gaps.push([t - reach, t + reach])
      }
      if (gaps.length === 0) return [[p, q]]
      gaps.sort((g, h) => g[0] - h[0])
      const out: [Pt, Pt][] = []
      const at = (t: number): Pt => [p[0] + dx * t, p[1] + dz * t]
      let from = 0
      for (const [g0, g1] of gaps) {
        if (g0 > from && g0 - from > 0.05 / len) out.push([at(from), at(Math.min(g0, 1))])
        from = Math.max(from, g1)
        if (from >= 1) break
      }
      if (from < 1 && 1 - from > 0.05 / len) out.push([at(from), q])
      return out
    },
  }
}

// ---------------------------------------------------------------- places

/** A uniform grid of items by their bounding boxes, for nearest queries. */
class Grid2<T> {
  private readonly cells = new Map<number, T[]>()
  private readonly cell: number
  constructor(cell: number) {
    this.cell = cell
  }
  private key(cx: number, cz: number): number { return ((cx + 32768) & 0xffff) * 65536 + ((cz + 32768) & 0xffff) }
  add(item: T, x0: number, z0: number, x1: number, z1: number): void {
    for (let cx = Math.floor(x0 / this.cell); cx <= Math.floor(x1 / this.cell); cx++) {
      for (let cz = Math.floor(z0 / this.cell); cz <= Math.floor(z1 / this.cell); cz++) {
        const k = this.key(cx, cz)
        const list = this.cells.get(k)
        if (list) list.push(item)
        else this.cells.set(k, [item])
      }
    }
  }
  near(x: number, z: number, radius: number): Set<T> {
    const out = new Set<T>()
    for (let cx = Math.floor((x - radius) / this.cell); cx <= Math.floor((x + radius) / this.cell); cx++) {
      for (let cz = Math.floor((z - radius) / this.cell); cz <= Math.floor((z + radius) / this.cell); cz++) {
        for (const t of this.cells.get(this.key(cx, cz)) ?? []) out.add(t)
      }
    }
    return out
  }
}

const segDist = (x: number, z: number, a: Pt, b: Pt): number => {
  const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2)) : 0
  return Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz)
}

const pointIn = (x: number, z: number, ring: readonly Pt[]): boolean => {
  let c = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i], [xj, zj] = ring[j]
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c
  }
  return c
}

/** The region's places: the street under a point, the cross street, whether a point is inside a building, a spawn. */
export class RegionPlaces {
  private readonly roads = new Grid2<number>(50)
  private readonly buildings = new Grid2<number>(50)
  private readonly roadPts: Pt[][] = []
  private readonly rings: Pt[][] = []
  private readonly water: Pt[][][] = []
  private readonly pack: RegionPack
  private readonly offset: { x: number; z: number }

  constructor(pack: RegionPack, l: RegionLayout) {
    this.pack = pack
    this.offset = { x: l.offset.x, z: l.offset.z }
    for (let i = 0; i < polygonCount(pack.water); i++) this.water.push(polygonAt(pack.water, i).map((r) => shift(l, r)))
    for (let i = 0; i < pack.roads.cls.length; i++) {
      const pts = shift(l, roadAt(pack, i))
      this.roadPts.push(pts)
      if (pack.roads.cls[i] === ROAD_CLASS.ferry) continue
      const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1])
      this.roads.add(i, Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs))
    }
    for (let i = 0; i < polygonCount(pack.buildings); i++) {
      const outer = shift(l, polygonAt(pack.buildings, i)[0])
      this.rings.push(outer)
      const xs = outer.map((p) => p[0]), zs = outer.map((p) => p[1])
      this.buildings.add(i, Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs))
    }
  }

  /** The nearest road (not a ferry) within `radius`, and its distance. */
  nearestRoad(x: number, z: number, radius = 60, except?: number): { road: number; d: number } | null {
    let best: { road: number; d: number } | null = null
    for (const i of this.roads.near(x, z, radius)) {
      if (except !== undefined && this.pack.roads.name[i] === except) continue
      const pts = this.roadPts[i]
      for (let k = 0; k + 1 < pts.length; k++) {
        const d = segDist(x, z, pts[k], pts[k + 1])
        if (d <= radius && (!best || d < best.d)) best = { road: i, d }
      }
    }
    return best
  }

  /**
   * The name of the map's quarter under a point (pack.ts Quarters: the lakefront's five regions), or null over open
   * water, off the map, and in a region without the layer (a surveyed one).
   */
  quarter(x: number, z: number): string | null {
    return quarterName(this.pack, quarterAt(this.pack, this.offset, x, z))
  }

  /** "Street & Cross Street" where the point stands, or the region's name if no street is near. */
  place(x: number, z: number): string {
    const here = this.nearestRoad(x, z, 60)
    const names = this.pack.names
    if (!here || !names[this.pack.roads.name[here.road]]) return this.pack.name
    const n = this.pack.roads.name[here.road]
    const cross = this.nearestRoad(x, z, 90, n)
    const crossName = cross ? names[this.pack.roads.name[cross.road]] : ''
    return crossName ? `${names[n]} & ${crossName}` : names[n]
  }

  /**
   * The HUD's line for a point: "Region · Street & Cross Street". The lead is the one of the map's quarters the point
   * stands in (quarter: the lakefront's five regions, so the line says which of them the visitor is walking), the
   * map's own name where it stands in none (open water, a surveyed region); the lead alone where no street is near.
   */
  label(x: number, z: number): string {
    const here = this.place(x, z)
    const lead = this.quarter(x, z) ?? this.pack.name
    return here !== this.pack.name ? `${lead} · ${here}` : lead
  }

  /**
   * The minimap's layer: water, then buildings, then streets (each at its carriageway width), within `radius` of (x, z),
   * drawn in the engine's metres on a context already transformed to them. The palette's own hexes (brand/tokens.css)
   * over the HUD's ink field, one dark look: water ink-2 behind a titanium-600 shoreline, footprints ink-3, and the
   * streets titanium-800, which carry the map here (a parked car's titanium-100 and the traffic's titanium-400 read on
   * them). Both values of `_dark` draw the same.
   */
  drawMap(ctx: CanvasRenderingContext2D, x: number, z: number, radius: number, _dark: boolean): void {
    ctx.fillStyle = '#0a0a0e'
    for (const poly of this.water) {
      ctx.beginPath()
      for (const ring of poly) {
        ring.forEach(([px, pz], k) => (k ? ctx.lineTo(px, pz) : ctx.moveTo(px, pz)))
        ctx.closePath()
      }
      ctx.fill('evenodd')
      // The shoreline: ink-2 on ink is a shade nobody sees, so a titanium-600 line says where the land ends.
      ctx.strokeStyle = '#5a5a60'
      ctx.lineWidth = 2
      ctx.stroke()
    }
    ctx.fillStyle = '#121216'
    for (const i of this.buildings.near(x, z, radius)) {
      const r = this.rings[i]
      ctx.beginPath()
      r.forEach(([px, pz], k) => (k ? ctx.lineTo(px, pz) : ctx.moveTo(px, pz)))
      ctx.closePath()
      ctx.fill()
    }
    ctx.strokeStyle = '#2c2e36'
    ctx.lineCap = 'round'
    for (const i of this.roads.near(x, z, radius)) {
      const pts = this.roadPts[i]
      ctx.lineWidth = roadWidth(this.pack.roads.cls[i], this.pack.roads.lanes[i]).carriage
      ctx.beginPath()
      pts.forEach(([px, pz], k) => (k ? ctx.lineTo(px, pz) : ctx.moveTo(px, pz)))
      ctx.stroke()
    }
  }

  inBuilding(x: number, z: number, pad = 0): boolean {
    for (const i of this.buildings.near(x, z, pad + 1)) {
      const r = this.rings[i]
      if (pointIn(x, z, r)) return true
      if (pad > 0) for (let k = 0; k < r.length; k++) if (segDist(x, z, r[k], r[(k + 1) % r.length]) < pad) return true
    }
    return false
  }

  /**
   * A place to stand: on the sidewalk of the arterial nearest `near` (the region's centre by default), clear of every
   * building by a metre, facing along the street.
   */
  spawn(near: { x: number; z: number }): { x: number; z: number; heading: number } {
    const order = this.roadPts.map((pts, i) => ({ i, d: Math.min(...pts.map((p) => Math.hypot(p[0] - near.x, p[1] - near.z))) }))
      .filter(({ i }) => this.pack.roads.cls[i] === ROAD_CLASS.arterial)
      .sort((a, b) => a.d - b.d)
    for (const { i } of order.slice(0, 200)) {
      const pts = this.roadPts[i]
      const { carriage } = roadWidth(this.pack.roads.cls[i], this.pack.roads.lanes[i])
      for (let k = 0; k + 1 < pts.length; k++) {
        const [a, b] = [pts[k], pts[k + 1]]
        const len = Math.hypot(b[0] - a[0], b[1] - a[1])
        if (len < 8) continue
        const ux = (b[0] - a[0]) / len, uz = (b[1] - a[1]) / len
        for (const side of [1, -1]) {
          const off = carriage / 2 + SIDEWALK / 2
          const x = (a[0] + b[0]) / 2 - uz * off * side, z = (a[1] + b[1]) / 2 + ux * off * side
          if (!this.inBuilding(x, z, 1)) return { x, z, heading: Math.atan2(ux, uz) }
        }
      }
    }
    return { x: near.x, z: near.z, heading: 0 }
  }

  /**
   * A place to stand at `hint`, a sidewalk's middle (placement.ts PlacedStart: across the street from a quarter's
   * shop): the point `lead` metres on from the hint along its street (the way the visitor faces) where it is clear of
   * every building by a metre and of the water, else the nearest such point to it along the street, a few metres at a
   * time, to either hand; facing along the street, the way that looks more toward `toward` (a quarter's heart,
   * placement.ts anchors) when it is given. Where no street passes within a block of the hint, or the whole stretch is
   * built on, the old rule answers (spawn: the nearest arterial's sidewalk).
   */
  spawnAt(hint: { x: number; z: number }, toward?: { x: number; z: number }, lead = 0): { x: number; z: number; heading: number } {
    let near: { ux: number; uz: number; d: number } | null = null
    for (const i of this.roads.near(hint.x, hint.z, 40)) {
      const pts = this.roadPts[i]
      for (let k = 0; k + 1 < pts.length; k++) {
        const len = Math.hypot(pts[k + 1][0] - pts[k][0], pts[k + 1][1] - pts[k][1])
        if (len < 1e-6) continue
        const d = segDist(hint.x, hint.z, pts[k], pts[k + 1])
        if (d <= 40 && (!near || d < near.d)) near = { ux: (pts[k + 1][0] - pts[k][0]) / len, uz: (pts[k + 1][1] - pts[k][1]) / len, d }
      }
    }
    if (!near) return this.spawn(hint)
    let { ux, uz } = near
    if (toward ? (toward.x - hint.x) * ux + (toward.z - hint.z) * uz < 0 : ux + uz < 0) { ux = -ux; uz = -uz }
    for (const step of [0, 3, -3, 6, -6, 9, -9, 12, -12]) {
      const x = hint.x + ux * (lead + step), z = hint.z + uz * (lead + step)
      if (!this.inBuilding(x, z, 1) && !this.inWater(x, z)) return { x, z, heading: Math.atan2(ux, uz) }
    }
    return this.spawn(hint)
  }

  /** Whether a point is in the region's water (inside a water polygon's outer ring and none of its islands). */
  inWater(x: number, z: number): boolean {
    for (const poly of this.water) {
      if (poly.length > 0 && pointIn(x, z, poly[0]) && !poly.slice(1).some((hole) => pointIn(x, z, hole))) return true
    }
    return false
  }
}

/**
 * Where the visitor of a region first stands, and which way they face. In a generated region (one with a placement,
 * placement.ts): the sidewalk across the street from the shop of the quarter they chose (pack.quarters.home; the
 * first quarter in a pack without the layer), START_LEAD metres on toward that quarter's heart, facing along the
 * street that way. In a surveyed region (no placement): a sidewalk of the arterial nearest the region's origin, its
 * downtown.
 */
export function regionStart(pack: RegionPack, l: RegionLayout, places: RegionPlaces, placement: RegionPlacement | null): { x: number; z: number; heading: number } {
  const quarter = pack.quarters ? pack.quarters.home : 0
  const hint = placement?.starts.find((s) => s.quarter === quarter) ?? placement?.starts[0]
  if (!placement || !hint) return places.spawn({ x: l.offset.x, z: l.offset.z })
  const heart = placement.anchors.find((a) => a.quarter === hint.quarter)
  return places.spawnAt(hint, heart && { x: (heart.k + 0.5) * CITY.pitch, z: (heart.m + 0.5) * CITY.pitch }, START_LEAD)
}

/**
 * How far along the street from the placement's hint (the middle of the shop's lot, across the street) the visitor
 * stands, m. A street's trees stand at its blocks' middles and its lamps a quarter of a block either side, all on the
 * furniture line half a metre from the sidewalk's middle (streets.ts windowFurniture), so the hint itself has a trunk
 * at the visitor's shoulder; an eighth of a block on, the nearest pole is five metres away and the shop still across
 * the street.
 */
export const START_LEAD = CITY.pitch / 8

// ---------------------------------------------------------------- meshes

/**
 * The painted light as the materials read it (region/paintedLight.ts bakes the picture of the map, or of a street
 * window for a map too big; world.ts hands it over with the night, where the real lamp light reaches and whether the
 * rooms' fixtures are off).
 */
export interface RegionPaint {
  /** The picture's place and size (paintedLight.ts PaintedLight), without its bytes. */
  originX: number
  originZ: number
  size: number
  /** The picture as a texture (paintTexture). */
  map: Texture
  /** 0 by day, 1 at night (world.ts). */
  night: UniformNode<'float', number>
  /** Where the real lamp light reaches (materials.ts RealLight): the pools fade out inside it, as the city ground's do. */
  real: RealLight
  /** 1 while no ceiling fixture is lit (a lite boot, a headset: world.ts setLampLights), 0 while they are: the
   *  workplaces' painted floors stand in for their fixtures, never under them. */
  floors: UniformNode<'float', number>
  /** How far the region's props are drawn round the view being drawn (world.ts showProps): the pools fade past it as
   *  their lamps fold (propTiles.ts propKeep), so no pool lies under a lamp that view does not draw. Null: never. */
  props?: { focus: UniformNode<'vec2', Vector2>; reach: UniformNode<'float', number> } | null
}

/**
 * The painted light's colours (linear RGB) and strengths, each a share of the surface's own colour at the picture's
 * full value. The pools are the city ground's (materials.ts groundMaterial: the same warm tint at 0.7). The spill is
 * the shopfronts' cream (materials.ts shopGlow), at about three times what a strip of that glass would really cast,
 * as the pools are about three times a real lamp's light (cityLights.ts LAMP): a painted night is drawn to be read.
 * The floors take the fixtures' cool white (cityLights.ts FIXTURE.color).
 */
export const PAINT_LIGHT = Object.freeze({
  pool: Object.freeze({ color: [1.0, 0.8, 0.55] as const, gain: 0.7 }),
  spill: Object.freeze({ color: [1.0, 0.86, 0.66] as const, gain: 0.5 }),
  floor: Object.freeze({ color: [0.95, 0.97, 1.0] as const, gain: 0.45 }),
})

/**
 * The picture as a texture: filtered between texels and mipmapped (a pool a street away is smaller than a pixel),
 * clamped at its edge, linear data. Its format is the FBM textures' (fbmTexture.ts), so three builds its mips with the
 * pass it already built for theirs.
 */
export function paintTexture(p: PaintedLight): DataTexture {
  const tex = new DataTexture(p.data, p.size, p.size, RGBAFormat, UnsignedByteType)
  tex.wrapS = tex.wrapT = ClampToEdgeWrapping
  tex.magFilter = LinearFilter
  tex.minFilter = LinearMipmapLinearFilter
  tex.generateMipmaps = true
  tex.colorSpace = NoColorSpace
  tex.needsUpdate = true
  tex.name = 'paintedLight'
  return tex
}

/**
 * The glow a surface of colour `base` takes from the painted light at its place: one sample of the picture, by the
 * world position (so a junction's patch, a plaza and a room's floor read it as the ribbons do, with no attribute).
 * Outside the picture there is none: the mask says so, because the sampler's clamp would otherwise repeat the edge of
 * the coarser mips, which average lit texels in, as far as the ground goes. The pools fade inside the real light's
 * reach (a lamp is lit by its light or by its pool, never both) and past the prop reach (their lamps fold there: the
 * smoothstep of propTiles.ts propKeep, taken at the ground's place); the spill has no real light anywhere; a workplace's
 * floor shows only while its fixtures are off, a shop's and a home's always (no light hangs there). The glass of a lot
 * lies on a texel centre and that texel takes the glass's full spill, which the filter carries up to a texel into the
 * room: on a workplace's floor (the pavement's `fixtures`) that spill goes out with the floor's own paint while the
 * fixtures are lit, so no painted band lies along the inside of its glass under the real light, and across its doorway
 * the threshold's patch brings it back over the half metre the glass wall is thick (regionMeshes). A lamp's pool still
 * reaches in through the glass, as the real light of a lamp would.
 */
function paintedGlow(paint: RegionPaint): Glow {
  const p = positionWorld
  const uv = p.xz.sub(vec2(paint.originX, paint.originZ)).div(paint.size * PAINT_TEXEL)
  const picture = texture(paint.map, uv).setName('paintedLight')
  picture.updateMatrix = false
  const inside = step(abs(uv.x.sub(0.5)), 0.5).mul(step(abs(uv.y.sub(0.5)), 0.5))
  const beyondReal = smoothstep(paint.real.radius.mul(0.75).max(1), paint.real.radius.max(1.5), length(p.xz.sub(paint.real.focus)))
  const drawn = paint.props ? float(1).sub(smoothstep(paint.props.reach.sub(PROP_FOLD), paint.props.reach, length(p.xz.sub(paint.props.focus)))) : float(1)
  const { pool, spill, floor } = PAINT_LIGHT
  const pools = vec3(...pool.color).mul(picture.r.mul(beyondReal).mul(drawn).mul(pool.gain))
  const spilt = vec3(...spill.color).mul(picture.g.mul(spill.gain))
  const floors = vec3(...floor.color).mul(picture.b.mul(paint.floors).add(picture.a).mul(floor.gain))
  const shown = inside.mul(paint.night)
  const lit = pools.add(spilt).add(floors).mul(shown)
  return (base, fixtures) => base.mul(fixtures ? pools.add(spilt.mul(float(1).sub(float(1).sub(paint.floors).mul(fixtures)))).add(floors).mul(shown) : lit)
}

/**
 * A dark, fine-grained asphalt with a yellow centre line on two-way streets and dashed white lines between lanes. A
 * junction patch (junctions) carries `lanes` 0, which draws no marking at all: the asphalt grain alone, read from the
 * world position like the carriageways', so the patch is seamless with them. `glow`: the painted light (paintedGlow),
 * on the asphalt and its paint alike.
 */
function asphaltMaterial(fbm: FbmSet, glow: Glow | null): MeshStandardNodeMaterial {
  const m = new MeshStandardNodeMaterial()
  const p = positionWorld
  const across = attribute('across', 'float') as unknown as F // −1 … 1 over the carriageway
  const dist = attribute('dist', 'float') as unknown as F // m along the road
  const lanes = attribute('lanes', 'float') as unknown as F
  const twoWay = attribute('twoWay', 'float') as unknown as F
  const halfW = attribute('halfWidth', 'float') as unknown as F
  const n = fbm.sample(p.xz.div(3)).r
  const base = mix(vec3(0.07, 0.07, 0.075), vec3(0.11, 0.11, 0.115), n)
  const x = across.mul(halfW) // m from the centreline
  // Centre: a double yellow on two-way streets of two lanes or more.
  const centre = step(abs(abs(x).sub(0.12)), 0.06).mul(twoWay).mul(step(1.5, lanes))
  // Lane dashes: 3 m of paint every 9 m, between lanes of the same direction.
  const laneW = halfW.mul(2).div(lanes.max(1))
  const k = x.add(halfW).div(laneW)
  const nearDivider = step(abs(k.sub(k.round())), float(0.07).div(laneW)).mul(step(0.5, k.round())).mul(step(k.round(), lanes.sub(0.5)))
  const isCentre = step(abs(k.round().sub(lanes.div(2))), 0.01).mul(twoWay)
  const dash = step(fract(dist.div(9)), 0.33).mul(nearDivider).mul(float(1).sub(isCentre)).mul(step(2.5, lanes))
  const edge = step(float(1).sub(float(0.15).div(halfW)), abs(across)).mul(step(1.5, lanes))
  const colour = mix(mix(base, vec3(0.78, 0.6, 0.12), centre), vec3(0.78, 0.78, 0.74), dash.add(edge).min(1))
  m.colorNode = colour
  m.roughnessNode = float(0.88)
  if (glow) m.emissiveNode = glow(colour)
  return m
}

/**
 * Concrete sidewalk slabs with joints every 1.5 m along the street (a junction patch, at `dist` 0, has none). `glow`: the
 * painted light, told by the `fixtures` attribute where the pavement is a workplace's floor.
 */
function sidewalkMaterial(fbm: FbmSet, glow: Glow | null): MeshStandardNodeMaterial {
  const m = new MeshStandardNodeMaterial()
  const p = positionWorld
  const dist = attribute('dist', 'float') as unknown as F
  const n = fbm.sample(p.xz.div(2.5)).g
  const joint = smoothstep(0.96, 0.99, fract(dist.div(1.5)))
  const colour = mix(vec3(0.5, 0.49, 0.46), vec3(0.58, 0.57, 0.54), n).mul(float(1).sub(joint.mul(0.3)))
  m.colorNode = colour
  m.roughnessNode = float(0.9)
  if (glow) m.emissiveNode = glow(colour, attribute('fixtures', 'float') as unknown as F)
  return m
}

/** The ground between streets and buildings: lawns and bare earth. `glow`: the painted light (a frontage's spill falls on the lawn before it). */
function groundMaterial(fbm: FbmSet, glow: Glow | null): MeshStandardNodeMaterial {
  const m = new MeshStandardNodeMaterial()
  const p = positionWorld
  const a = fbm.sample(p.xz.div(11)).r, b = fbm.sample(p.xz.div(1.7)).g
  const grass = mix(vec3(0.13, 0.2, 0.08), vec3(0.2, 0.27, 0.11), b)
  const earth = mix(vec3(0.24, 0.21, 0.17), vec3(0.3, 0.27, 0.22), b)
  const colour = mix(grass, earth, smoothstep(0.55, 0.75, a))
  m.colorNode = colour
  m.roughnessNode = float(0.95)
  if (glow) m.emissiveNode = glow(colour)
  return m
}

interface Buffers { pos: number[]; nor: number[]; idx: number[]; extra: Record<string, number[]> }
const buffers = (...extra: string[]): Buffers => ({ pos: [], nor: [], idx: [], extra: Object.fromEntries(extra.map((k) => [k, []])) })

function geometryOf(b: Buffers): BufferGeometry {
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(b.pos, 3))
  g.setAttribute('normal', new Float32BufferAttribute(b.nor, 3))
  for (const [k, v] of Object.entries(b.extra)) g.setAttribute(k, new Float32BufferAttribute(v, 1))
  g.setIndex(b.idx)
  g.computeBoundingSphere()
  return g
}

/** The polyline with a point added along every segment longer than `piece`, so none is (SURFACE_PIECE). */
function pieces(pts: readonly Pt[], piece: number): Pt[] {
  const out: Pt[] = [pts[0]]
  for (let k = 1; k < pts.length; k++) {
    const a = pts[k - 1], b = pts[k]
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / piece))
    for (let i = 1; i < n; i++) out.push([a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n])
    out.push(b)
  }
  return out
}

/**
 * A ribbon `half` wide each side of a polyline, at height y, mitred at its bends, in pieces no longer than
 * RIBBON_PIECE. Extra per-vertex values from `v`.
 */
function ribbon(b: Buffers, line: readonly Pt[], half: number, y: number, v: (across: number, dist: number) => Record<string, number>): void {
  if (line.length < 2) return
  const pts = pieces(line, RIBBON_PIECE)
  let dist = 0
  const base = b.pos.length / 3
  for (let k = 0; k < pts.length; k++) {
    const prev = pts[Math.max(0, k - 1)], next = pts[Math.min(pts.length - 1, k + 1)]
    if (k > 0) dist += Math.hypot(pts[k][0] - prev[0], pts[k][1] - prev[1])
    let tx = next[0] - prev[0], tz = next[1] - prev[1]
    const tl = Math.hypot(tx, tz) || 1
    tx /= tl; tz /= tl
    // Miter: scale the normal so each side stays `half` from both segments, capped at twice.
    let scale = 1
    if (k > 0 && k < pts.length - 1) {
      const ax = pts[k][0] - prev[0], az = pts[k][1] - prev[1], al = Math.hypot(ax, az) || 1
      const cos = (ax / al) * tx + (az / al) * tz
      scale = Math.min(2, 1 / Math.max(0.5, cos))
    }
    const nx = -tz * half * scale, nz = tx * half * scale
    for (const side of [-1, 1]) {
      b.pos.push(pts[k][0] + nx * side, y, pts[k][1] + nz * side)
      b.nor.push(0, 1, 0)
      const e = v(side, dist)
      for (const key of Object.keys(b.extra)) b.extra[key].push(e[key] ?? 0)
    }
    if (k > 0) {
      const i = base + 2 * (k - 1)
      // Up-facing: (i, i+2, i+1) and (i+1, i+2, i+3) wind counter-clockwise seen from above for a left side at −1.
      b.idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2)
    }
  }
}

/** A building's finish: towers mixed, mid-rise stone or brick, the smallest sheds plain, places of worship stone. */
function styleOf(kind: number, height: number, area: number, seed: number): number {
  if (kind === BUILDING_KIND.worship) return STYLE.stone
  if (area < 40 && height < 6) return STYLE.concrete
  if (height > 30) return STYLE.mixed
  if (kind === BUILDING_KIND.school || kind === BUILDING_KIND.civic) return STYLE.brick
  return seed < 0.6 ? STYLE.brick : seed < 0.85 ? STYLE.stone : STYLE.condo
}

/** Building i's finish from its outer ring in the engine's frame: styleOf, with the index's own dice. */
const finishOf = (pack: RegionPack, i: number, outer: readonly Pt[]): number =>
  styleOf(pack.buildings.kind[i], pack.buildings.height[i] / DM, Math.abs(area2(outer)) / 2, ((i * 2654435761) >>> 0) / 2 ** 32)

/** A road as regionMeshes lays it: its points, the carriageway's half-width, and the sidewalks' (0 without them). */
interface RoadRibbon { pts: readonly Pt[]; half: number; walkHalf: number }

/** A convex polygon cut to the side of a line where `side` is not negative (Sutherland–Hodgman against one edge). */
function clipHalf(poly: readonly Pt[], side: (p: Pt) => number): Pt[] {
  const out: Pt[] = []
  for (let i = 0; i < poly.length; i++) {
    const cur = poly[i], prev = poly[(i + poly.length - 1) % poly.length]
    const sc = side(cur), sp = side(prev)
    if (sc >= 0) {
      if (sp < 0) out.push(lerp(prev, cur, sp / (sp - sc)))
      out.push(cur)
    } else if (sp >= 0) out.push(lerp(prev, cur, sp / (sp - sc)))
  }
  return out
}
const lerp = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]

/**
 * Where two ribbons cross they lie on one plane, and the depth test cannot choose between them: the markings of both
 * speckle through each other wherever the two triangles' depths round apart. The overlap is the two strips'
 * intersection, a parallelogram about the crossing, less what lies past a ribbon's end cap (a T junction, or two roads
 * meeting at a corner); a patch of it is laid a little higher (`y`), drawing no marking, so the junction reads as plain
 * asphalt (or pavement), as a junction does. The strips are tested with each segment reaching `half` of the other past
 * its caps, so a road that stops short of the other's centre line, inside its carriageway, is still met. Only the
 * roads' own crossings count: a ribbon's bends are mitred by ribbon(), and the pieces of one road never overlap.
 */
function junctions(roads: readonly RoadRibbon[], out: Buffers, y: number, halfOf: (r: RoadRibbon) => number, extra: Record<string, number>): number {
  interface Seg { road: number; a: Pt; b: Pt; capA: boolean; capB: boolean; half: number }
  const segs: Seg[] = []
  const cell = 64
  const cells = new Map<string, number[]>()
  for (let i = 0; i < roads.length; i++) {
    const r = roads[i], half = halfOf(r)
    if (!(half > 0)) continue
    for (let k = 0; k + 1 < r.pts.length; k++) {
      const a = r.pts[k], b = r.pts[k + 1]
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1e-6) continue
      const s = segs.push({ road: i, a, b, capA: k === 0, capB: k + 2 === r.pts.length, half }) - 1
      const pad = half + 20
      for (let cx = Math.floor((Math.min(a[0], b[0]) - pad) / cell); cx <= Math.floor((Math.max(a[0], b[0]) + pad) / cell); cx++) {
        for (let cz = Math.floor((Math.min(a[1], b[1]) - pad) / cell); cz <= Math.floor((Math.max(a[1], b[1]) + pad) / cell); cz++) {
          const key = `${cx},${cz}`
          const list = cells.get(key)
          if (list) list.push(s)
          else cells.set(key, [s])
        }
      }
    }
  }
  const seen = new Set<number>()
  let patches = 0
  for (const list of cells.values()) {
    for (let p = 0; p < list.length; p++) {
      for (let q = p + 1; q < list.length; q++) {
        const i = Math.min(list[p], list[q]), j = Math.max(list[p], list[q])
        const A = segs[i], B = segs[j]
        if (A.road === B.road || seen.has(i * segs.length + j)) continue
        seen.add(i * segs.length + j)
        const poly = junctionPatch(A, B)
        if (!poly) continue
        const base = out.pos.length / 3
        for (const [x, z] of poly) {
          out.pos.push(x, y, z)
          out.nor.push(0, 1, 0)
          for (const key of Object.keys(out.extra)) out.extra[key].push(extra[key] ?? 0)
        }
        // A fan from the first vertex, up-facing (the cross product's y positive, as waterGeometry winds its rings).
        for (let k = 1; k + 1 < poly.length; k++) {
          const a = poly[0], c = poly[k], d = poly[k + 1]
          const up = (c[1] - a[1]) * (d[0] - a[0]) - (c[0] - a[0]) * (d[1] - a[1]) > 0
          out.idx.push(base, up ? base + k : base + k + 1, up ? base + k + 1 : base + k)
        }
        patches++
      }
    }
  }
  return patches

  /** The overlap of the two ribbons' strips, as a convex ring, or null where they do not meet. */
  function junctionPatch(A: Seg, B: Seg): Pt[] | null {
    const ax = A.b[0] - A.a[0], az = A.b[1] - A.a[1], la = Math.hypot(ax, az)
    const bx = B.b[0] - B.a[0], bz = B.b[1] - B.a[1], lb = Math.hypot(bx, bz)
    const ua: Pt = [ax / la, az / la], ub: Pt = [bx / lb, bz / lb]
    const na: Pt = [-ua[1], ua[0]], nb: Pt = [-ub[1], ub[0]]
    const det = na[0] * nb[1] - na[1] * nb[0]
    // Parallel (or nearly): two roads along one line never overlap but at a shared end, where they abut.
    if (Math.abs(det) < 1e-3) return null
    // Each segment reaches the other's half-width past a cap, so a road stopping inside the other's strip is met.
    const p: Pt = [A.a[0] - (A.capA ? ua[0] * B.half : 0), A.a[1] - (A.capA ? ua[1] * B.half : 0)]
    const q: Pt = [A.b[0] + (A.capB ? ua[0] * B.half : 0), A.b[1] + (A.capB ? ua[1] * B.half : 0)]
    const c0: Pt = [B.a[0] - (B.capA ? ub[0] * A.half : 0), B.a[1] - (B.capA ? ub[1] * A.half : 0)]
    const c1: Pt = [B.b[0] + (B.capB ? ub[0] * A.half : 0), B.b[1] + (B.capB ? ub[1] * A.half : 0)]
    const dx = q[0] - p[0], dz = q[1] - p[1], ex = c1[0] - c0[0], ez = c1[1] - c0[1]
    const den = dx * ez - dz * ex
    const t = ((c0[0] - p[0]) * ez - (c0[1] - p[1]) * ex) / den
    const u = ((c0[0] - p[0]) * dz - (c0[1] - p[1]) * dx) / den
    const eps = 1e-9
    if (t < -eps || t > 1 + eps || u < -eps || u > 1 + eps) return null
    const c: Pt = [p[0] + dx * t, p[1] + dz * t]
    // The strips' intersection: the four points at ±half of each centre line (Cramer's rule on the two normals).
    const corner = (sa: number, sb: number): Pt => {
      const ha = sa * A.half, hb = sb * B.half
      return [c[0] + (ha * nb[1] - hb * na[1]) / det, c[1] + (na[0] * hb - nb[0] * ha) / det]
    }
    let poly: Pt[] = [corner(1, 1), corner(-1, 1), corner(-1, -1), corner(1, -1)]
    // Less what lies past a cap: a ribbon ends square at its last point.
    if (A.capA) poly = clipHalf(poly, (v) => (v[0] - A.a[0]) * ua[0] + (v[1] - A.a[1]) * ua[1])
    if (A.capB) poly = clipHalf(poly, (v) => (A.b[0] - v[0]) * ua[0] + (A.b[1] - v[1]) * ua[1])
    if (B.capA) poly = clipHalf(poly, (v) => (v[0] - B.a[0]) * ub[0] + (v[1] - B.a[1]) * ub[1])
    if (B.capB) poly = clipHalf(poly, (v) => (B.b[0] - v[0]) * ub[0] + (B.b[1] - v[1]) * ub[1])
    if (poly.length < 3 || Math.abs(area2(poly)) < 1e-3) return null
    return poly
  }
}

/** Building i's finish, as its walls are drawn (a room's ceiling slab and what it carries take their building's). */
export function buildingStyle(pack: RegionPack, l: RegionLayout, i: number): number {
  return finishOf(pack, i, shift(l, polygonAt(pack.buildings, i)[0]))
}

/** The finishes the facade draws without windows or shopfronts (materials.ts buildingMaterial `blind`) among those styleOf gives. */
const BLIND = new Set<number>([STYLE.concrete])

/**
 * The frontages the painted light spills from (region/paintedLight.ts): the outer ring, in the engine's frame, of every
 * building that stands (a hollowed lot's has no height), whose finish has a lit ground floor (every finish styleOf
 * gives but the sheds' plain concrete) and whose box comes within `reach` of the rectangle `around`.
 */
export function regionFrontages(pack: RegionPack, l: RegionLayout, around: Rect, reach: number): Pt[][] {
  const out: Pt[][] = []
  for (let i = 0; i < polygonCount(pack.buildings); i++) {
    if (!(pack.buildings.height[i] > 0)) continue
    const outer = shift(l, polygonAt(pack.buildings, i)[0])
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity
    for (const [x, z] of outer) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z) }
    if (x1 < around.x0 - reach || x0 > around.x1 + reach || z1 < around.z0 - reach || z0 > around.z1 + reach) continue
    if (BLIND.has(finishOf(pack, i, outer))) continue
    out.push(outer)
  }
  return out
}

/** The rectangle a street grid's painted picture covers (paintedLight.ts: the grid, the map's or a window's, and PAINT_MARGIN round it). */
export function paintBounds(w: { originX: number; originZ: number; blocks: number }): Rect {
  return { x0: w.originX - PAINT_MARGIN, z0: w.originZ - PAINT_MARGIN, x1: w.originX + w.blocks * CITY.pitch + PAINT_MARGIN, z1: w.originZ + w.blocks * CITY.pitch + PAINT_MARGIN }
}

/** Every building of the pack, merged by `tile`-metre tiles, walls and roofs, with the facade attributes. */
function buildingGeometries(pack: RegionPack, l: RegionLayout, tile: number): Map<string, BufferGeometry> {
  const tiles = new Map<string, Buffers>()
  for (let i = 0; i < polygonCount(pack.buildings); i++) {
    const h = pack.buildings.height[i] / DM
    // A building of no height is one hollowLots put out of sight: nothing to draw, and no tile opened for it.
    if (!(h > 0)) continue
    const rings = polygonAt(pack.buildings, i).map((r) => shift(l, r))
    const outer = rings[0]
    const key = `${Math.floor(outer[0][0] / tile)},${Math.floor(outer[0][1] / tile)}`
    let b = tiles.get(key)
    if (!b) tiles.set(key, (b = buffers('style', 'along')))
    const style = finishOf(pack, i, outer)
    // Walls: one quad per edge, facing out of the solid (holes face into the courtyard).
    rings.forEach((r, ri) => {
      // In (x, z) taken as a plane, a counter-clockwise ring (area2 > 0) has its inside on the left of every edge. A wall
      // faces away from the solid: out of an outer ring, into a courtyard.
      const ccw = area2(r) > 0
      const faceLeft = ri === 0 ? !ccw : ccw
      let along = 0
      for (let k = 0; k < r.length; k++) {
        const a = r[k], c = r[(k + 1) % r.length]
        const ex = c[0] - a[0], ez = c[1] - a[1], len = Math.hypot(ex, ez)
        if (len < 1e-3) continue
        // Left of the edge is (−ez, ex).
        let nx = -ez / len, nz = ex / len
        if (!faceLeft) { nx = -nx; nz = -nz }
        const base = b.pos.length / 3
        b.pos.push(a[0], 0, a[1], c[0], 0, c[1], c[0], h, c[1], a[0], h, a[1])
        for (let q = 0; q < 4; q++) { b.nor.push(nx, 0, nz); b.extra.style.push(style) }
        b.extra.along.push(along, along + len, along + len, along)
        along += len
        // The triangles (a0, c0, c1) and (a0, c1, a1) face left of the edge: (c − a) × (c1 − a) = h·(−ez, 0, ex).
        if (faceLeft) b.idx.push(base, base + 1, base + 2, base, base + 2, base + 3)
        else b.idx.push(base, base + 2, base + 1, base, base + 3, base + 2)
      }
    })
    // Roof.
    const contour = outer.map(([x, z]) => new Vector2(x, z))
    const holes = rings.slice(1).map((r) => r.map(([x, z]) => new Vector2(x, z)))
    const tris = ShapeUtils.triangulateShape(contour, holes)
    const all = [contour, ...holes].flat()
    const base = b.pos.length / 3
    for (const p of all) {
      b.pos.push(p.x, h, p.y)
      b.nor.push(0, 1, 0)
      b.extra.style.push(style)
      b.extra.along.push(p.x)
    }
    for (const [p0, p1, p2] of tris) {
      const a = all[p0], c = all[p1], d = all[p2]
      // Up-facing: the cross product's y is (c − a).z·(d − a).x − (c − a).x·(d − a).z > 0.
      const up = (c.y - a.y) * (d.x - a.x) - (c.x - a.x) * (d.y - a.y) > 0
      b.idx.push(base + p0, up ? base + p1 : base + p2, up ? base + p2 : base + p1)
    }
  }
  const out = new Map<string, BufferGeometry>()
  for (const [k, b] of tiles) out.set(k, geometryOf(b))
  return out
}

/**
 * Water polygons triangulated, at height y, in pieces: each polygon is cut to the SURFACE_PIECE cells it covers (its
 * rings clipped to the cell, clip.ts clipRing, so two cells' pieces meet on the cell's edge at the same points) and
 * each piece triangulated on its own. A cell lying wholly inside a hole (an island) has nothing to draw.
 */
function waterGeometry(pack: RegionPack, l: RegionLayout, y: number, piece = SURFACE_PIECE): BufferGeometry {
  const b = buffers()
  for (let i = 0; i < polygonCount(pack.water); i++) {
    const rings = polygonAt(pack.water, i).map((r) => shift(l, r))
    const xs = rings[0].map((p) => p[0]), zs = rings[0].map((p) => p[1])
    for (let cx = Math.floor(Math.min(...xs) / piece); cx <= Math.floor(Math.max(...xs) / piece); cx++) {
      for (let cz = Math.floor(Math.min(...zs) / piece); cz <= Math.floor(Math.max(...zs) / piece); cz++) {
        const cell: Rect = { x0: cx * piece, z0: cz * piece, x1: (cx + 1) * piece, z1: (cz + 1) * piece }
        const outer = clipRing(rings[0], cell)
        if (outer.length < 3) continue
        const outerArea = Math.abs(area2(outer))
        if (outerArea < 1e-6) continue
        const holeRings = rings.slice(1).map((r) => clipRing(r, cell)).filter((r) => r.length >= 3 && Math.abs(area2(r)) >= 1e-6)
        if (holeRings.some((r) => Math.abs(area2(r)) >= outerArea - 1e-6)) continue
        const contour = outer.map(([x, z]) => new Vector2(x, z))
        const holes = holeRings.map((r) => r.map(([x, z]) => new Vector2(x, z)))
        const tris = ShapeUtils.triangulateShape(contour, holes)
        const all = [contour, ...holes].flat()
        const base = b.pos.length / 3
        for (const p of all) { b.pos.push(p.x, y, p.y); b.nor.push(0, 1, 0) }
        for (const [p0, p1, p2] of tris) {
          const a = all[p0], c = all[p1], d = all[p2]
          const up = (c.y - a.y) * (d.x - a.x) - (c.x - a.x) * (d.y - a.y) > 0
          b.idx.push(base + p0, up ? base + p1 : base + p2, up ? base + p2 : base + p1)
        }
      }
    }
  }
  return geometryOf(b)
}

export interface RegionScene {
  meshes: Mesh[]
  /** Counts, for the HUD and the probes. */
  stats: { buildings: number; roads: number; junctions: number; water: number; tiles: number; vertices: number }
}

/** Painted road markings: near-white, rough, the paint of a zebra crossing or a runway's bars. `glow`: the painted light (a crossing under a lamp is the brightest thing on the road). */
function markingMaterial(glow: Glow | null): MeshStandardNodeMaterial {
  const m = new MeshStandardNodeMaterial()
  const colour = vec3(0.8, 0.8, 0.77)
  m.colorNode = colour
  m.roughnessNode = float(0.85)
  if (glow) m.emissiveNode = glow(colour)
  return m
}

/** A flat axis-aligned rectangle at height y, wound up-facing as ribbon's quads are. */
function quad(b: Buffers, r: Rect, y: number): void {
  const i = b.pos.length / 3
  for (const [x, z] of [[r.x0, r.z0], [r.x0, r.z1], [r.x1, r.z0], [r.x1, r.z1]]) { b.pos.push(x, y, z); b.nor.push(0, 1, 0) }
  b.idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2)
}

/**
 * Everything the page draws for a region. `transit` (region/transit.ts regionTransit, a generated region with a street
 * window): the STOL strip's paving, as a road ribbon of one lane (no centre line, no dashes), and every painted
 * marking (the crossings' stripes, the strip's bars and centreline) as quads at SURFACE.marking in one mesh of one
 * material; the pier's boxes come as the plan (world.ts), not here. `paint` (a region with a street window): the
 * painted light, which the asphalt, the pavement and the lawn glow with after dark.
 */
export function regionMeshes(pack: RegionPack, l: RegionLayout, fbm: FbmSet, night: UniformNode<'float', number>, matrixMode: UniformNode<'vec4', Vector4> | null = null, transit: Pick<RegionTransit, 'markings' | 'strip'> | null = null, paint: RegionPaint | null = null): RegionScene {
  const meshes: Mesh[] = []
  let vertices = 0
  // Every surface takes rain mode (01_Initialize_World/matrixMode.ts), as the city's do: once per material, where the
  // material is made, never per mesh. The buildings' one facade is every tile's, and each wrap reads the colour under
  // it twice, so a wrap per tile doubled the shadow pass's shader with every tile until no browser could build it.
  const moded = (m: MeshStandardNodeMaterial): MeshStandardNodeMaterial => (matrixMode ? applyMatrixMode(m, matrixMode) : m)
  // The painted light: the ground's materials (the lawn, the pavement, the asphalt, the markings) each sample the
  // picture once, where they are made.
  const glow = paint ? paintedGlow(paint) : null
  const add = (g: BufferGeometry, m: MeshStandardNodeMaterial, name: string, shadow: boolean, order = 0) => {
    const mesh = new Mesh(g, m)
    mesh.name = name
    mesh.receiveShadow = true
    mesh.castShadow = shadow
    mesh.renderOrder = order
    meshes.push(mesh)
    vertices += g.getAttribute('position').count
  }
  // The ground: the region and a margin, under everything, as a grid of SURFACE_PIECE cells.
  const b = l.bounds, margin = 3000
  const w = b.x1 - b.x0 + 2 * margin, d = b.z1 - b.z0 + 2 * margin
  const ground = new PlaneGeometry(w, d, Math.ceil(w / SURFACE_PIECE), Math.ceil(d / SURFACE_PIECE))
  add(ground.rotateX(-Math.PI / 2).translate((b.x0 + b.x1) / 2, 0, (b.z0 + b.z1) / 2), moded(groundMaterial(fbm, glow)), 'RegionGround', false, 1)
  add(waterGeometry(pack, l, SURFACE.water), moded(waterMaterial(fbm)), 'RegionWater', false, 2)
  // Roads: sidewalks under the carriageways, each surface at its SURFACE height and nothing else keeping them apart.
  // The pavement's `fixtures` (1 on a workplace's floor, sidewalkMaterial) only where it is painted.
  const walkKeys = glow ? ['dist', 'fixtures'] : ['dist']
  const walks = buffers(...walkKeys), roads = buffers('across', 'dist', 'lanes', 'twoWay', 'halfWidth')
  const ribbons: RoadRibbon[] = []
  for (let i = 0; i < pack.roads.cls.length; i++) {
    const cls = pack.roads.cls[i]
    if (cls === ROAD_CLASS.ferry) continue
    const pts = shift(l, roadAt(pack, i))
    const { carriage, sidewalk } = roadWidth(cls, pack.roads.lanes[i])
    const half = carriage / 2
    if (sidewalk) ribbon(walks, pts, half + SIDEWALK, SURFACE.sidewalk, (_s, dist) => ({ dist }))
    const lanes = pack.roads.lanes[i], twoWay = pack.roads.flow[i] === FLOW.both ? 1 : 0
    ribbon(roads, pts, half, SURFACE.road, (across, dist) => ({ across, dist, lanes, twoWay, halfWidth: half }))
    ribbons.push({ pts, half, walkHalf: sidewalk ? half + SIDEWALK : 0 })
  }
  // The paved floors (the workplaces' rooms and forecourts): each a ribbon along x, at the sidewalks' height.
  for (const f of l.floors ?? []) {
    const z = (f.z0 + f.z1) / 2, fixtures = f.fixtures ? 1 : 0
    ribbon(walks, [[f.x0, z], [f.x1, z]], (f.z1 - f.z0) / 2, SURFACE.sidewalk, (_s, dist) => ({ dist, fixtures }))
  }
  // The plazas (pack.plazas, a generated map's plaza lots: one rectangle each, inside the lot's square, so it never
  // overlaps a sidewalk ribbon): paved at the sidewalks' height, the lawn under them.
  if (pack.plazas) {
    for (let i = 0; i < polygonCount(pack.plazas); i++) {
      const r = shift(l, polygonAt(pack.plazas, i)[0] ?? [])
      if (r.length < 3) continue
      const xs = r.map((p) => p[0]), zs = r.map((p) => p[1])
      const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), z = (z0 + z1) / 2
      ribbon(walks, [[x0, z], [x1, z]], (z1 - z0) / 2, SURFACE.sidewalk, (_s, dist) => ({ dist }))
    }
  }
  // The STOL strip's paving: a road ribbon of one lane (the asphalt's lane paint needs two), no sidewalk.
  if (transit?.strip) {
    const { a, b: bb, half } = transit.strip.paving
    ribbon(roads, [a, bb], half, SURFACE.road, (across, dist) => ({ across, dist, lanes: 1, twoWay: 0, halfWidth: half }))
  }
  // The junctions: plain pavement over the sidewalks' crossings, plain asphalt over the carriageways'.
  const walkJunctions = buffers(...walkKeys), roadJunctions = buffers('across', 'dist', 'lanes', 'twoWay', 'halfWidth')
  junctions(ribbons, walkJunctions, SURFACE.sidewalkJunction, (r) => r.walkHalf, { dist: 0 })
  // A workplace's doorway, where the room's floor (whose `fixtures` drops the glass's spill while they are lit) meets
  // the forecourt (which keeps it) with no wall standing on the line: a patch over them at the junctions' height, a
  // jointless sill as a junction's patch is, its `fixtures` falling from 1 on the room's side of the glass wall to 0 on
  // its outer face and 0 on to its edge SILL past it, so the spill comes back across the threshold instead of at a hard
  // edge. Its sides lie against the doorway wall's two pieces, and past the wall on the forecourt, whose light is the
  // same; seen low from the forecourt, what shows under its outer edge is forecourt too, never the room's floor. Only
  // where it is painted.
  if (glow) {
    for (const f of l.floors ?? []) {
      const t = f.threshold
      if (!t) continue
      const o = t.out, a = { x: o.z, z: -o.x }
      const along = (x: number, z: number) => x * o.x + z * o.z, across = (x: number, z: number) => x * a.x + z * a.z
      const inner = Math.min(along(t.x0, t.z0), along(t.x1, t.z1)), outer = Math.max(along(t.x0, t.z0), along(t.x1, t.z1))
      const sides = [across(t.x0, t.z0), across(t.x1, t.z1)]
      const rows = [[inner, 1], [outer, 0], [outer + SILL, 0]] as const
      const i = walkJunctions.pos.length / 3, at: Pt[] = []
      for (const [s, fixtures] of rows) {
        for (const c of sides) {
          const p: Pt = [s * o.x + c * a.x, s * o.z + c * a.z]
          at.push(p)
          walkJunctions.pos.push(p[0], SURFACE.sidewalkJunction, p[1])
          walkJunctions.nor.push(0, 1, 0)
          walkJunctions.extra.dist.push(0)
          walkJunctions.extra.fixtures.push(fixtures)
        }
      }
      // Two quads, each two triangles wound up-facing (the cross product's y positive, as the junctions' fans are).
      for (const [p, q, r] of [[0, 1, 2], [1, 3, 2], [2, 3, 4], [3, 5, 4]]) {
        const A = at[p], B = at[q], C = at[r]
        const up = (B[1] - A[1]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[1] - A[1]) > 0
        walkJunctions.idx.push(i + p, up ? i + q : i + r, up ? i + r : i + q)
      }
    }
  }
  const junctionCount = junctions(ribbons, roadJunctions, SURFACE.roadJunction, (r) => r.half, { across: 0, dist: 0, lanes: 0, twoWay: 0, halfWidth: 1 })
  const pavement = moded(sidewalkMaterial(fbm, glow)), asphalt = moded(asphaltMaterial(fbm, glow))
  add(geometryOf(walks), pavement, 'RegionSidewalks', false, 3)
  if (walkJunctions.idx.length > 0) add(geometryOf(walkJunctions), pavement, 'RegionSidewalkJunctions', false, 3)
  add(geometryOf(roads), asphalt, 'RegionRoads', false, 4)
  if (roadJunctions.idx.length > 0) add(geometryOf(roadJunctions), asphalt, 'RegionRoadJunctions', false, 4)
  // The painted markings, every one a quad at SURFACE.marking over the asphalt it lies on, in one mesh of one material.
  if (transit && transit.markings.length > 0) {
    const marks = buffers()
    for (const r of transit.markings) quad(marks, r, SURFACE.marking)
    add(geometryOf(marks), moded(markingMaterial(glow)), 'RegionMarkings', false, 5)
  }
  // Buildings, by tile, every tile in the one facade.
  const facade = moded(buildingMaterial(fbm, night, attribute('along', 'float') as unknown as F))
  const tiles = buildingGeometries(pack, l, 400)
  for (const [k, g] of tiles) add(g, facade, `RegionBuildings ${k}`, true)
  return {
    meshes,
    stats: { buildings: polygonCount(pack.buildings), roads: pack.roads.cls.length, junctions: junctionCount, water: polygonCount(pack.water), tiles: tiles.size, vertices },
  }
}


// ---------------------------------------------------------------- the workplaces

/** A region with its workplaces' lots hollowed (hollowLots): what the page draws and the physics worker walls. */
export interface HollowRegion {
  /** The pack, with every building on a chosen lot at height 0 (drawn nowhere and walled nowhere), indices kept. */
  pack: RegionPack
  /**
   * Boxes the city's renderer draws over the region and the physics worker takes as colliders: each room's shell and
   * furniture, and what stood above its ceiling slab.
   */
  plan: Building[]
  /** The rooms', the shops' and the homes' floors and forecourts, for RegionLayout.floors (a room's own floor marked `fixtures`, with its doorway's threshold). */
  floors: Floor[]
  rooms: Workplace[]
  /** The shops (storefronts.ts shopsAt) on the shop lots, their slabs in their podiums' height and finish. */
  shops: Shop[]
  /** The homes (properties.ts homesAt) on the home lots, their slabs in their podiums' height and finish. */
  homes: Home[]
}

/**
 * The region with rooms on `lots`, shops on `shopLots` (never one of the rooms' lots) and homes on `homeLots` (never a
 * room's or a shop's lot), the three lists of region/placement.ts regionPlacement, as a copy: the pack is only read, since the page builds its world again whenever it remounts. A
 * shop's lot and a home's are hollowed exactly as a room's is; only what stands inside differs. The rooms' boxes and
 * floors come first, then the shops', then the homes', so each kind leaves the ones before it as they were.
 * - Every building standing on a chosen lot (its box's centre in the lot's square: workplaces.ts buildingLot) gets
 *   height 0 in the copy, so the meshes and the walls skip it. Every index is kept, so every other building's finish
 *   (its index's dice) is as before.
 * - The room's ceiling slab stands for the lot's podium (workplaces.ts slabPodium): its height (the room's and a slab
 *   at least) and its finish. A lot with no podium gets the slab's least height, in the downtown mix.
 * - What stood a floor or more above the slab is carried on it, from the slab up, as the box it was and in its own
 *   finish: a hub's tower over its podium. Only a footprint that is one rectangle along the axes is a box; any other
 *   is dropped with the rest.
 * - Each room's floor (its whole lot, the doorway's threshold too) and its forecourt (the doorway's width and half a
 *   metre either side, out to the sidewalk's edge of the street it faces) are paved, at the sidewalks' height: the
 *   ground under them is lawn. A workplace's own floor is marked `fixtures` (its ceiling hangs real lights: paintedGlow),
 *   with its doorway's threshold (regionMeshes).
 */
export function hollowLots(pack: RegionPack, l: RegionLayout, lots: readonly WorkplaceLot[], shopLots: readonly ShopLot[] = [], homeLots: readonly HomeLot[] = []): HollowRegion {
  const chosen = new Set([...lots, ...shopLots, ...homeLots].map(({ k, m }) => `${k},${m}`))
  if (chosen.size !== lots.length + shopLots.length + homeLots.length) throw new RangeError('one room or shop to a lot (homes included)')
  const height = pack.buildings.height.slice()
  const on = new Map<string, LotBuilding[]>()
  for (let i = 0; i < height.length; i++) {
    const at = buildingLot(pack, l.offset, i)
    if (!at || !chosen.has(`${at.K},${at.M}`)) continue
    height[i] = 0
    const key = `${at.K},${at.M}`
    on.set(key, [...(on.get(key) ?? []), at.b])
  }
  const least = ROOM.height + 0.3
  const slabOf = (k: number, m: number): { top: number; finish: number } => {
    const p = slabPodium(on.get(`${k},${m}`) ?? [])
    return p ? { top: Math.max(p.height, least), finish: buildingStyle(pack, l, p.i) } : { top: least, finish: STYLE.mixed }
  }
  const rooms = workplacesAt(lots, (k, m) => slabOf(k, m).top)
  const plan: Building[] = [], floors: Floor[] = []
  const rect = (a: { x: number; z: number }, b: { x: number; z: number }): Rect => ({ x0: Math.min(a.x, b.x), z0: Math.min(a.z, b.z), x1: Math.max(a.x, b.x), z1: Math.max(a.z, b.z) })
  // The sidewalk's edge, m from the lot's centre: the street's centre half a pitch out, less a two-lane carriageway's
  // half and the sidewalk (fromMacro.ts: every street a car uses has two lanes).
  const h = CITY.lotHalf, edge = CITY.pitch / 2 - roadWidth(ROAD_CLASS.local, 2).carriage / 2 - SIDEWALK
  // A lot's tower carried on its slab, and its floor and forecourt paved: a room's, a shop's and a home's alike.
  const carry = (room: { k: number; m: number; cx: number; cz: number; side: Side }, top: number, fixtures = false) => {
    for (const b of on.get(`${room.k},${room.m}`) ?? []) {
      const rings = polygonAt(pack.buildings, b.i)
      if (b.height >= top + 3.3 - 1e-6 && rings.length === 1 && isRect(rings[0])) plan.push({ box: [b.x0, top, b.z0, b.x1, b.height, b.z1], style: buildingStyle(pack, l, b.i) })
    }
    const own = rect(toWorld(room, -h, -h), toWorld(room, h, h))
    const threshold = (): Threshold => ({ ...rect(toWorld(room, h - ROOM.wall, -ROOM.door), toWorld(room, h, ROOM.door)), out: doorDir(room.side) })
    floors.push(fixtures ? { ...own, fixtures: true, threshold: threshold() } : own, rect(toWorld(room, h, -ROOM.door - 0.5), toWorld(room, edge, ROOM.door + 0.5)))
  }
  for (const room of rooms) {
    const { top, finish } = slabOf(room.k, room.m)
    room.shell[5] = { ...room.shell[5], style: finish }
    plan.push(...room.shell, ...room.furniture)
    carry(room, top, true)
  }
  const shops = shopsAt(shopLots, (k, m) => { const s = slabOf(k, m); return { top: s.top, style: s.finish } })
  for (const shop of shops) {
    plan.push(...shop.shell, ...shop.furniture)
    carry(shop, slabOf(shop.k, shop.m).top)
  }
  const homes = homesAt(homeLots, (k, m) => { const s = slabOf(k, m); return { top: s.top, style: s.finish } })
  for (const home of homes) {
    plan.push(...home.shell, ...home.fixtures)
    carry(home, slabOf(home.k, home.m).top)
  }
  return { pack: { ...pack, buildings: { ...pack.buildings, height } }, plan, floors, rooms, shops, homes }
}
