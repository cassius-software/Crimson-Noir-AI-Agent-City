// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It holds the Garage card's side drawing (carBlueprint.ts) to the car the city draws: the
 * body is its own profile at the kind's scale about its chassis centre, set down by the stance and by nothing else;
 * the kit is the same prisms the view bolts on, one outline each, in the build's finishes; the two wheels stand on the
 * road at the axles, at the size the build asks for, and never move with the body; the box holds all of it; every
 * colour is a plain six-digit one; and the glow is there only for a build that has one.
 * What breaks if it is removed? The card could draw a wing the car does not wear, a lowered body with floating
 * wheels, or a van whose floor hangs a hand's breadth off where the city puts it.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CAR, RIDE_HEIGHT, VEHICLE_KINDS } from './car.ts'
import { BUILD_PRESETS, GLOWS, PAINTS, STOCK, buildFromSeed, fitBuild, optionCount } from './carBuild.ts'
import { BLUEPRINT_FACTORY, RIM_FILL, blueprint } from './carBlueprint.ts'
import { kitShapes, stanceOf, wheelSpec } from './carKit.ts'
import { PROFILES } from './carProfile.ts'

const HEX = /^#[0-9a-f]{6}$/

test('the body is its own profile at the kind\'s scale about its chassis centre; the car as it came has no kit and no glow', () => {
  for (const kind of VEHICLE_KINDS) {
    const d = blueprint(kind.id, STOCK)
    const [sx, sy] = kind.scale
    assert.equal(d.shapes.length, 1, `${kind.id}: the body alone`)
    assert.equal(d.shapes[0].part, 'body')
    assert.equal(d.shapes[0].fill, `#${BLUEPRINT_FACTORY.toString(16)}`)
    assert.equal(d.glow, null)
    PROFILES[kind.id].forEach(([x, y], i) => {
      assert.ok(Math.abs(d.shapes[0].points[i][0] - x * sx) < 1e-9)
      assert.ok(Math.abs(d.shapes[0].points[i][1] - (RIDE_HEIGHT + (y - RIDE_HEIGHT) * sy)) < 1e-9, `${kind.id}: a point at the height the city draws it`)
    })
    // Two wheels, on the road, at the axles.
    assert.equal(d.wheels.length, 2)
    const r = CAR.wheelRadius * kind.wheel
    assert.deepEqual(d.wheels.map((w) => w.x), [(CAR.wheelbase / 2) * sx, (-CAR.wheelbase / 2) * sx])
    for (const w of d.wheels) {
      assert.ok(Math.abs(w.tyre - r) < 1e-9 && Math.abs(w.y - r) < 1e-9, `${kind.id}: the wheel stands on the road`)
      assert.ok(w.rim > 0 && w.rim < w.tyre)
      assert.match(w.fill, HEX)
    }
  }
})

test('the kit drawn is the kit the view bolts on, one outline a prism, and everything is inside the box', () => {
  for (const kind of VEHICLE_KINDS) {
    const builds = [...BUILD_PRESETS.map((p) => fitBuild(p.build, kind.id)), ...[3, 17, 91, 4001].map((s) => buildFromSeed(s, kind.id))]
    for (const build of builds) {
      const d = blueprint(kind.id, build)
      const kit = kitShapes(kind.id, build)
      assert.equal(d.shapes.length, 1 + kit.length, `${kind.id}: the body and each prism`)
      d.shapes.slice(1).forEach((s, i) => {
        assert.equal(s.part, kit[i].part)
        assert.ok(s.points.length >= 3)
        assert.match(s.fill, HEX)
      })
      for (const s of d.shapes) {
        for (const [x, y] of s.points) {
          assert.ok(Number.isFinite(x) && Number.isFinite(y))
          assert.ok(x >= d.box.x0 && x <= d.box.x1 && y >= d.box.y0 && y <= d.box.y1, `${kind.id}, ${s.part}: (${x.toFixed(2)}, ${y.toFixed(2)}) is in the box`)
        }
      }
      for (const w of d.wheels) assert.ok(w.x - w.tyre >= d.box.x0 && w.x + w.tyre <= d.box.x1 && w.y - w.tyre >= d.box.y0 && w.y + w.tyre <= d.box.y1, `${kind.id}: the wheels are in the box`)
      assert.ok(d.box.y0 < 0, 'the road is in the picture')
      assert.equal(d.glow === null, build.glow === 0)
      if (build.glow > 0) assert.equal(d.glow, `#${GLOWS[build.glow - 1].hex.toString(16).padStart(6, '0')}`)
    }
  }
})

test('the stance sets the body and its kit down and leaves the wheels on the road; a larger rim is a larger wheel', () => {
  const base = { ...STOCK, spoiler: 3, frontBumper: 1 }
  const a = blueprint('sedan', base)
  for (let ride = 1; ride < optionCount('ride'); ride++) {
    const build = { ...base, ride }
    const b = blueprint('sedan', build)
    const drop = stanceOf(build).drop
    a.shapes.forEach((s, i) => s.points.forEach(([x, y], j) => {
      assert.ok(Math.abs(b.shapes[i].points[j][0] - x) < 1e-9)
      assert.ok(Math.abs(b.shapes[i].points[j][1] - (y - drop)) < 1e-9, `ride ${ride}: ${s.part} is ${drop} m down`)
    }))
    assert.deepEqual(b.wheels, a.wheels, 'the wheels do not move')
  }
  let last = 0
  for (let rimSize = 0; rimSize < optionCount('rimSize'); rimSize++) {
    const build = { ...STOCK, rimSize }
    const [w] = blueprint('suv', build).wheels
    const spec = wheelSpec(build)
    const r = CAR.wheelRadius * VEHICLE_KINDS.find((k) => k.id === 'suv')!.wheel * spec.radius
    assert.ok(Math.abs(w.tyre - r) < 1e-9 && Math.abs(w.rim - r * spec.rim) < 1e-9 && Math.abs(w.y - r) < 1e-9)
    assert.ok(w.rim >= last)
    last = w.rim
  }
})

test('the paint, the kit\'s finish and the rim\'s are the build\'s; a body cannot be drawn in a part it cannot carry', () => {
  const red = PAINTS[2]
  const d = blueprint('sedan', { ...STOCK, paint: 3, spoiler: 3 })
  assert.equal(d.shapes[0].fill, `#${red.hex.toString(16).padStart(6, '0')}`)
  assert.equal(d.shapes.find((s) => s.part === 'spoiler')!.fill, d.shapes[0].fill, 'a kit in the body\'s colour')
  assert.equal(blueprint('sedan', { ...STOCK, paint: 3, spoiler: 3, partFinish: 1 }).shapes.find((s) => s.part === 'spoiler')!.fill, '#0c0c0e')
  assert.equal(blueprint('sedan', STOCK, 0x112233).shapes[0].fill, '#112233', 'the factory paint is the car\'s own')
  assert.equal(RIM_FILL.length, optionCount('rimFinish'))
  for (let rimFinish = 0; rimFinish < RIM_FILL.length; rimFinish++) {
    const [w] = blueprint('sedan', { ...STOCK, paint: 3, rimFinish }).wheels
    assert.equal(w.fill, RIM_FILL[rimFinish] < 0 ? d.shapes[0].fill : `#${RIM_FILL[rimFinish].toString(16).padStart(6, '0')}`)
  }
  assert.equal(blueprint('van', { ...STOCK, spoiler: 3 }).shapes.length, 1, 'a van has no boot lid: no wing is drawn')
  assert.equal(blueprint('hovercraft' as never, STOCK).shapes[0].points.length, PROFILES.sedan.length, 'an unknown body style is drawn as the first one')
})
