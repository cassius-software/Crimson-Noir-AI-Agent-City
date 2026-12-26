// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the side profile of each kind of vehicle (car.ts VEHICLE_KINDS) as plain numbers,
 * apart from anything that draws: the fleet's view extrudes a body from it (fleetView.ts carBodyGeometry), the lamps
 * start from its nose and tail (lampEdges), and the workshop's kit is measured against it (carKit.ts: where a bonnet,
 * a roof or a boot lid is on each body, and how high), so a part sits on the body the page draws and a test in Node
 * can say so without a GPU. It imports only the kinds' ids.
 * What breaks if it is removed? The view and the kit would each need their own copy of the bodies, and could drift.
 */
import type { VehicleKind } from './car.ts'

/** A side profile: x along the length (front = +x), y height above the road, closed in order. */
export type Profile = readonly (readonly [number, number])[]

/**
 * The side profiles, one per kind, authored at the sedan's scale (the kind's scale in car.ts stretches them about the
 * chassis origin). Every one stays inside x ±2.34 (the sedan's bumpers) but the forklift's fork tips (2.46, which its
 * 0.62 scale along the car brings inside the box), and above the road by at least 0.3 m.
 */
export const PROFILES: Readonly<Record<VehicleKind['id'], Profile>> = Object.freeze({
  sedan: [
    [-2.3, 0.3], [-2.33, 0.56], [-2.22, 0.84], [-1.3, 0.92], [-0.82, 1.38], [0.42, 1.42], [1.12, 0.98],
    [2.18, 0.8], [2.34, 0.56], [2.3, 0.3],
  ],
  // Bi-directional: the same nose at both ends, a glass canopy over the whole cabin.
  pod: [[-2.0, 0.3], [-2.1, 0.6], [-1.9, 1.1], [-1.4, 1.4], [1.4, 1.4], [1.9, 1.1], [2.1, 0.6], [2.0, 0.3]],
  // A short bonnet under a high cargo box.
  van: [[-2.3, 0.36], [-2.33, 0.6], [-2.3, 1.42], [-2.2, 1.5], [0.9, 1.5], [1.2, 1.42], [1.6, 1.0], [2.2, 0.85], [2.34, 0.56], [2.3, 0.36]],
  // A box on wheels, windows all along.
  coach: [[-2.3, 0.42], [-2.34, 0.7], [-2.3, 1.46], [-2.15, 1.55], [2.15, 1.55], [2.3, 1.46], [2.34, 0.7], [2.3, 0.42]],
  // A low rounded box: the sidewalk courier.
  courier: [[-2.0, 0.4], [-2.05, 0.7], [-1.9, 1.2], [-1.6, 1.3], [1.6, 1.3], [1.9, 1.2], [2.05, 0.7], [2.0, 0.4]],
  // The sedan with a squared tailgate and a longer roof.
  suv: [[-2.3, 0.3], [-2.33, 0.6], [-2.25, 1.0], [-2.1, 1.42], [-1.6, 1.46], [0.4, 1.44], [1.1, 1.02], [2.18, 0.84], [2.34, 0.56], [2.3, 0.3]],
  // Low roof, long bonnet.
  coupe: [[-2.3, 0.3], [-2.33, 0.56], [-2.2, 0.84], [-1.5, 0.9], [-0.9, 1.26], [0.1, 1.3], [0.9, 1.0], [1.4, 0.84], [2.2, 0.74], [2.34, 0.52], [2.3, 0.3]],
  // A cab forward of a flat bed. The cab's back wall stands behind the driver's eye (head.ts DRIVER_EYE), so they
  // sit under its roof.
  utility: [
    [-2.3, 0.4], [-2.33, 0.7], [-2.3, 1.0], [-2.25, 1.05], [-0.9, 1.05], [-0.9, 0.95], [-0.6, 0.95], [-0.5, 1.52], [-0.3, 1.56],
    [1.5, 1.52], [1.9, 1.1], [2.2, 0.9], [2.34, 0.6], [2.3, 0.4],
  ],
  // Cab-over: a flat, tall front with the windscreen high, a cargo box behind the cab to the tail. The driver's eye
  // sits in the box as in the van and the coach.
  truck: [
    [-2.3, 0.4], [-2.34, 0.7], [-2.3, 2.28], [-2.2, 2.36], [0.75, 2.36], [0.85, 2.2], [0.9, 2.02], [1.05, 1.98],
    [1.95, 1.94], [2.18, 1.6], [2.3, 1.0], [2.34, 0.56], [2.3, 0.4],
  ],
  // Bi-directional and cab-less: a tall box with the same bevelled end both ways and a sensor dome amidships.
  agv: [
    [-2.0, 0.34], [-2.08, 0.72], [-2.04, 1.52], [-1.88, 1.74], [-0.42, 1.78], [-0.26, 1.96], [0.26, 1.96], [0.42, 1.78],
    [1.88, 1.74], [2.04, 1.52], [2.08, 0.72], [2.0, 0.34],
  ],
  // Drawn at 0.62 of the length: a counterweight at the tail, the seat under an overhead guard, the mast at the nose
  // with the fork tips just under it (the head lamps sit on the mast's face, within lampEdges of the tips).
  forklift: [
    [-2.3, 0.4], [-2.34, 0.7], [-2.26, 1.08], [-1.4, 1.16], [-1.0, 1.28], [-0.62, 2.1], [-0.5, 2.18], [1.3, 2.18],
    [1.42, 2.1], [1.6, 2.3], [2.22, 2.3], [2.3, 1.2], [2.3, 0.44], [2.46, 0.44], [2.46, 0.3], [2.0, 0.3],
  ],
})

/**
 * Where a kind's lamps begin, along its length: 0.19 m in from its nose and 0.18 m in from its tail (the sedan's ±2.15),
 * so a shorter body (the pod, the courier) still has head lamps, tail lamps and brake lights.
 */
export function lampEdges(kind: VehicleKind['id']): { nose: number; tail: number } {
  const xs = PROFILES[kind].map(([x]) => x)
  return { nose: Math.max(...xs) - 0.19, tail: Math.min(...xs) + 0.18 }
}
