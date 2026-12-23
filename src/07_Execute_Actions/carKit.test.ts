// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It holds the bolt-on parts (carKit.ts) to the body they are bolted to, for every body
 * style and every option that body can take, alone and in the presets and in drawn builds: a part is a convex prism
 * with real area and a real length; no part reaches past what the code dissolve's test covers (so a mesh is gone
 * before the camera's near plane cuts it), none touches the road with the body at its lowest, and none stands in a
 * wheel's arch, where the tyre turns; the car as it came bolts on nothing, and an option a body cannot carry draws
 * nothing; the triangles a kit becomes are finite, wound outward and toned; each body's arch is inside its own flank,
 * wide enough for its largest tyre and deep enough for the deepest camber; and the wheels' and the stance's numbers
 * stay in the range the view was drawn for.
 * What breaks if it is removed? A wing could hang past the dissolve's reach and be sliced by the camera, a lip could
 * drag through the road on a lowered car, a sill could run through a tyre, or a wheel could lean through its well.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CAR, RIDE_HEIGHT, VEHICLE_KINDS, type VehicleKind } from './car.ts'
import { BUILD_PRESETS, BUILD_SLOT_NAMES, STOCK, buildFromSeed, fitBuild, fits, optionCount, optionsFor, withBuildSlot, type Build, type BuildSlot } from './carBuild.ts'
import {
  KIT_ANCHORS, KIT_TONES, MAX_DROP, WHEEL_TUCK, archOf, kitExtent, kitLimit, kitShapes, kitTriangles, signedArea, stanceOf, topAt, wheelSpec, type KitShape,
} from './carKit.ts'
import { PROFILES } from './carProfile.ts'

/** The slots that bolt something on. */
const KIT_SLOTS: readonly BuildSlot[] = ['frontBumper', 'rearBumper', 'skirts', 'bonnet', 'spoiler', 'roof', 'flares', 'exhaust']

/** Every build worth trying on a kind: each kit option alone, the presets, and drawn builds. */
function buildsFor(kind: VehicleKind['id']): { name: string; build: Build }[] {
  const out: { name: string; build: Build }[] = []
  for (const slot of KIT_SLOTS) {
    for (const value of optionsFor(kind, slot)) {
      if (value === 0) continue
      const b = withBuildSlot(STOCK, slot, value, kind)
      assert.ok(b, `${kind}: ${slot} ${value} fits, so it can be set`)
      out.push({ name: `${slot} ${value}`, build: b })
    }
  }
  for (const p of BUILD_PRESETS) out.push({ name: `preset ${p.id}`, build: fitBuild(p.build, kind) })
  for (let seed = 1; seed <= 40; seed++) out.push({ name: `seed ${seed}`, build: buildFromSeed(seed * 7919, kind) })
  return out
}

/** The height above the road of a point `y` of the profile's own space on a body of `kind`, `drop` metres down. */
const above = (kind: VehicleKind, y: number, drop = 0): number => RIDE_HEIGHT + (y - RIDE_HEIGHT) * kind.scale[1] - drop

test('every part is a convex prism with real area and a real length, on every body, alone and together', () => {
  let prisms = 0
  for (const kind of VEHICLE_KINDS) {
    for (const { name, build } of buildsFor(kind.id)) {
      for (const s of kitShapes(kind.id, build)) {
        const where = `${kind.id}, ${name}, ${s.part}`
        prisms++
        assert.ok(s.axis === 'z' || s.axis === 'x', where)
        assert.ok(s.poly.length >= 3, `${where}: an outline`)
        assert.ok(s.poly.every(([u, v]) => Number.isFinite(u) && Number.isFinite(v)) && Number.isFinite(s.a0) && Number.isFinite(s.a1), `${where}: finite`)
        assert.ok(s.a1 - s.a0 > 0.004, `${where}: ${(s.a1 - s.a0).toFixed(4)} m long`)
        assert.ok(Math.abs(signedArea(s.poly)) > 1e-4, `${where}: its outline has area (${signedArea(s.poly).toExponential(2)})`)
        // Convex: every corner turns the same way as the outline runs.
        const turn = Math.sign(signedArea(s.poly))
        for (let i = 0; i < s.poly.length; i++) {
          const [ax, ay] = s.poly[i], [bx, by] = s.poly[(i + 1) % s.poly.length], [cx, cy] = s.poly[(i + 2) % s.poly.length]
          const cross = (bx - ax) * (cy - by) - (by - ay) * (cx - bx)
          assert.ok(cross * turn > -1e-7, `${where}: corner ${i} turns the wrong way (${cross.toExponential(2)})`)
        }
        assert.ok((KIT_TONES as readonly string[]).includes(s.tone), where)
        assert.ok((KIT_SLOTS as readonly string[]).includes(s.part), `${where}: named for its slot`)
      }
    }
  }
  assert.ok(prisms > 2000, `${prisms} prisms were looked at`)
})

test('no part reaches past the dissolve\'s cover, touches the road at the lowest stance, or rises absurdly', () => {
  for (const kind of VEHICLE_KINDS) {
    const limit = kitLimit(kind)
    const roof = Math.max(...PROFILES[kind.id].map(([, y]) => y))
    for (const { name, build } of buildsFor(kind.id)) {
      const shapes = kitShapes(kind.id, build)
      if (shapes.length === 0) continue
      const e = kitExtent(shapes)
      const where = `${kind.id}, ${name}`
      assert.ok(e.along <= limit.along + 1e-9, `${where}: ${e.along.toFixed(3)} along, the limit is ${limit.along.toFixed(3)}`)
      assert.ok(e.across <= limit.across + 1e-9, `${where}: ${e.across.toFixed(3)} across, the limit is ${limit.across.toFixed(3)}`)
      assert.ok(above(kind, e.low, MAX_DROP) >= 0.03, `${where}: ${above(kind, e.low, MAX_DROP).toFixed(3)} m above the road at the lowest stance`)
      assert.ok(e.high <= roof + 0.75, `${where}: ${e.high.toFixed(2)} high over a roof at ${roof.toFixed(2)}`)
    }
  }
})

/** Whether (x, y) is inside the arch about `cx`, shrunk by `by` of its own size. */
const inArch = (arch: ReturnType<typeof archOf>, cx: number, x: number, y: number, by = 0.995): boolean => ((x - cx) / (arch.rx * by)) ** 2 + ((y - arch.cy) / (arch.ry * by)) ** 2 < 1

test('no part stands in a wheel\'s arch, on any body: a tyre turns there', () => {
  for (const kind of VEHICLE_KINDS) {
    const arch = archOf(kind)
    for (const { name, build } of buildsFor(kind.id)) {
      for (const s of kitShapes(kind.id, build)) {
        const where = `${kind.id}, ${name}, ${s.part}`
        if (s.axis === 'z') {
          // Only a prism that crosses the wheel's own room across the car can meet it.
          if (Math.max(Math.abs(s.a0), Math.abs(s.a1)) <= arch.inner && s.a0 * s.a1 >= 0) continue
          if (s.a0 < 0 && s.a1 > 0 ? false : Math.min(Math.abs(s.a0), Math.abs(s.a1)) > CAR.halfWidth + 0.2) continue
          for (const cx of [arch.x, -arch.x]) {
            // Its outline's edges, sampled, and the arch's own middle: none inside.
            for (let i = 0; i < s.poly.length; i++) {
              const [x0, y0] = s.poly[i], [x1, y1] = s.poly[(i + 1) % s.poly.length]
              for (let k = 0; k <= 8; k++) {
                const x = x0 + ((x1 - x0) * k) / 8, y = y0 + ((y1 - y0) * k) / 8
                assert.ok(!inArch(arch, cx, x, y), `${where}: (${x.toFixed(3)}, ${y.toFixed(3)}) is in the arch about x ${cx}`)
              }
            }
            const turn = Math.sign(signedArea(s.poly))
            const holdsCentre = s.poly.every(([ax, ay], i) => { const [bx, by] = s.poly[(i + 1) % s.poly.length]; return ((bx - ax) * (arch.cy - ay) - (by - ay) * (cx - ax)) * turn > 0 })
            assert.ok(!holdsCentre, `${where}: covers the arch about x ${cx}`)
          }
        } else {
          // A prism along the car (a pipe): clear of both arches' lengths, or inboard of the wells.
          const inboard = s.poly.every(([z]) => Math.abs(z) < arch.inner)
          const clear = [arch.x, -arch.x].every((cx) => s.a1 <= cx - arch.rx || s.a0 >= cx + arch.rx)
          assert.ok(inboard || clear, `${where}: runs ${s.a0.toFixed(2)} to ${s.a1.toFixed(2)} through an arch`)
        }
      }
    }
  }
})

test('the car as it came bolts on nothing, and an option a body cannot carry draws nothing', () => {
  for (const kind of VEHICLE_KINDS) {
    assert.deepEqual(kitShapes(kind.id, STOCK), [], kind.id)
    for (const slot of KIT_SLOTS) {
      for (let value = 1; value < optionCount(slot); value++) {
        const worn = kitShapes(kind.id, { ...STOCK, [slot]: value })
        if (fits(kind.id, slot, value)) assert.ok(worn.length > 0 && worn.every((s) => s.part === slot), `${kind.id}: ${slot} ${value} draws its own part`)
        else assert.deepEqual(worn, [], `${kind.id}: ${slot} ${value} does not fit, so nothing is drawn`)
      }
    }
    // A slot that is not a kit's changes no prism.
    const some = fitBuild(BUILD_PRESETS[3].build, kind.id)
    const count = kitShapes(kind.id, some).length
    for (const slot of BUILD_SLOT_NAMES) {
      if ((KIT_SLOTS as readonly string[]).includes(slot)) continue
      const other = withBuildSlot(some, slot, some[slot] === 0 ? 1 : 0, kind.id)
      if (other) assert.equal(kitShapes(kind.id, other).length, count, `${kind.id}: ${slot} is not a kit part`)
    }
  }
})

test('a body that has a bonnet, a boot lid or a stack carries what stands on it there, and its anchors are on its skin', () => {
  for (const kind of VEHICLE_KINDS) {
    const a = KIT_ANCHORS[kind.id], profile = PROFILES[kind.id]
    const xs = profile.map(([x]) => x)
    for (const [name, span] of [['roof', a.roof], ['bonnet', a.bonnet], ['deck', a.deck]] as const) {
      if (!span) continue
      assert.ok(span[0] < span[1] && span[0] >= Math.min(...xs) && span[1] <= Math.max(...xs), `${kind.id}: the ${name} is on the body`)
      assert.ok(Number.isFinite(topAt(profile, (span[0] + span[1]) / 2)), `${kind.id}: the ${name} has a skin`)
    }
    assert.equal(optionsFor(kind.id, 'bonnet').length > 1, a.bonnet !== null, `${kind.id}: bonnets only where there is one`)
  }
})

test('a kit becomes finite triangles, wound outward, each with its tone', () => {
  for (const kind of VEHICLE_KINDS) {
    for (const { name, build } of buildsFor(kind.id).filter((_, i) => i % 3 === 0)) {
      const shapes = kitShapes(kind.id, build)
      const t = kitTriangles(shapes, RIDE_HEIGHT)
      const want = shapes.reduce((sum, s) => sum + (2 * (s.poly.length - 2) + 2 * s.poly.length) * 3, 0)
      assert.equal(t.position.length, want * 3, `${kind.id}, ${name}: every cap and wall`)
      assert.equal(t.normal.length, want * 3)
      assert.equal(t.tone.length, want)
      assert.ok(t.position.every(Number.isFinite) && t.normal.every(Number.isFinite), `${kind.id}, ${name}: finite`)
      assert.ok(t.tone.every((v) => Number.isInteger(v) && v >= 0 && v < KIT_TONES.length))
      for (let i = 0; i < t.normal.length; i += 3) assert.ok(Math.abs(Math.hypot(t.normal[i], t.normal[i + 1], t.normal[i + 2]) - 1) < 1e-4, 'a unit normal')
    }
  }
  // Outward: every triangle of a prism faces away from the prism's own middle.
  const one: KitShape = { axis: 'z', poly: [[0, 0], [0, 1], [2, 1], [2, 0]], a0: -1, a1: 1, tone: 'kit', part: 'roof' }
  const pipe: KitShape = { axis: 'x', poly: [[0.4, 0.2], [0.5, 0.2], [0.5, 0.3], [0.4, 0.3]], a0: -2, a1: -1.5, tone: 'metal', part: 'exhaust' }
  for (const [shape, mid] of [[one, [1, 0.5, 0]], [pipe, [-1.75, 0.25, 0.45]]] as const) {
    const t = kitTriangles([shape], 0)
    for (let i = 0; i < t.position.length; i += 9) {
      const cx = (t.position[i] + t.position[i + 3] + t.position[i + 6]) / 3, cy = (t.position[i + 1] + t.position[i + 4] + t.position[i + 7]) / 3, cz = (t.position[i + 2] + t.position[i + 5] + t.position[i + 8]) / 3
      const out = (cx - mid[0]) * t.normal[i] + (cy - mid[1]) * t.normal[i + 1] + (cz - mid[2]) * t.normal[i + 2]
      assert.ok(out > 0, `a ${shape.axis} prism's triangle ${i / 9} faces out (${out.toFixed(3)})`)
    }
  }
  assert.equal(kitTriangles([one], 0.56).position[1], Math.fround(-0.56), 'the ride height comes off, as the body\'s own geometry has it')
})

test('each body\'s arch is in its own flank, clears its largest tyre and its well clears the deepest camber', () => {
  const sizes = optionCount('rimSize'), cambers = optionCount('camber'), tracks = optionCount('track')
  let widest = 0, deepest = 0, furthest = 0
  for (let i = 0; i < sizes; i++) widest = Math.max(widest, wheelSpec({ ...STOCK, rimSize: i }).radius)
  for (let i = 0; i < cambers; i++) deepest = Math.max(deepest, stanceOf({ ...STOCK, camber: i }).camber)
  for (let i = 0; i < tracks; i++) furthest = Math.max(furthest, stanceOf({ ...STOCK, track: i }).track)
  for (const kind of VEHICLE_KINDS) {
    const arch = archOf(kind), profile = PROFILES[kind.id]
    const [sx, sy, sz] = kind.scale
    const xs = profile.map(([x]) => x)
    assert.equal(arch.x, CAR.wheelbase / 2, kind.id)
    // A circle about the wheel's centre as the car came, once the kind's scale is on it.
    assert.ok(Math.abs(arch.rx * sx - arch.radius) < 1e-9 && Math.abs(arch.ry * sy - arch.radius) < 1e-9, `${kind.id}: a circle in the world`)
    assert.ok(Math.abs(above(kind, arch.cy) - CAR.wheelRadius * kind.wheel) < 1e-9, `${kind.id}: about the wheel's own centre`)
    const tyre = CAR.wheelRadius * kind.wheel * widest
    assert.ok(arch.radius >= tyre + 0.02 && arch.radius <= tyre + 0.06, `${kind.id}: ${arch.radius.toFixed(3)} m round a ${tyre.toFixed(3)} m tyre`)
    // Inside the flank: short of the nose and the tail, and under the skin above it all the way across.
    assert.ok(arch.x + arch.rx < Math.max(...xs) - 0.1 && -arch.x - arch.rx > Math.min(...xs) + 0.1, `${kind.id}: short of both ends`)
    for (const cx of [arch.x, -arch.x]) {
      for (let k = -8; k <= 8; k++) {
        const x = cx + (arch.rx * k) / 8
        const edge = arch.cy + arch.ry * Math.sqrt(Math.max(0, 1 - (k / 8) ** 2))
        assert.ok(topAt(profile, x) - edge > 0.04, `${kind.id}: ${(topAt(profile, x) - edge).toFixed(3)} of skin over the arch at x ${x.toFixed(2)}`)
      }
    }
    assert.ok(Math.abs(arch.floor - (Math.min(...profile.map(([, y]) => y)) - 0.06)) < 1e-9, `${kind.id}: the underside, bevel and all`)
    // The well's wall: inboard of the wheel's inner wall at its deepest lean, and still well out from the middle.
    const inner = (CAR.track / 2) * sz - WHEEL_TUCK - 0.12 - Math.sin(deepest) * tyre
    assert.ok(arch.inner * sz < inner - 0.005, `${kind.id}: the well at ${(arch.inner * sz).toFixed(3)} m, the wheel in to ${inner.toFixed(3)} m`)
    assert.ok(arch.inner > 0.2 && arch.inner < CAR.halfWidth - 0.2, `${kind.id}: the well is in the body (${arch.inner.toFixed(3)})`)
    // The widest track still stands the tyre's wall no more than a flare's width proud of the skin.
    assert.ok((CAR.track / 2) * sz + 0.12 + furthest - WHEEL_TUCK <= CAR.halfWidth * sz + 0.12, `${kind.id}: the widest track`)
  }
})

test('the wheels\' and the stance\'s numbers stay in the range the view draws', () => {
  let last = 0
  for (let size = 0; size < optionCount('rimSize'); size++) {
    for (let rim = 0; rim < optionCount('rim'); rim++) {
      const spec = wheelSpec({ ...STOCK, rimSize: size, rim })
      assert.ok(spec.radius >= 1 && spec.radius <= 1.12, `size ${size}: radius ${spec.radius}`)
      assert.ok(spec.rim >= 0.6 && spec.rim <= 0.9, `size ${size}: the rim is ${spec.rim} of the wheel`)
      assert.ok(spec.dish >= 0 && spec.dish <= 0.5, `rim ${rim}: dish ${spec.dish}`)
      if (rim === 0) { assert.ok(spec.rim >= last, 'a larger size is a larger rim'); last = spec.rim }
    }
  }
  assert.deepEqual(wheelSpec(STOCK), { radius: 1, rim: 0.647, dish: 0 }, 'the wheel as it came')
  assert.deepEqual(stanceOf(STOCK), { drop: 0, camber: 0, track: 0 }, 'the stance as it came')
  let lowest = 0
  for (let ride = 0; ride < optionCount('ride'); ride++) {
    const { drop } = stanceOf({ ...STOCK, ride })
    assert.ok(drop >= -0.08 && drop <= MAX_DROP, `ride ${ride}: ${drop}`)
    lowest = Math.max(lowest, drop)
  }
  assert.equal(lowest, MAX_DROP, 'the lowest stance is the one the kit is judged at')
  for (let camber = 0; camber < optionCount('camber'); camber++) assert.ok(stanceOf({ ...STOCK, camber }).camber <= (9.001 * Math.PI) / 180)
  for (let track = 0; track < optionCount('track'); track++) assert.ok(stanceOf({ ...STOCK, track }).track <= 0.04)
  // The lowest stance leaves every body's underside off the road.
  for (const kind of VEHICLE_KINDS) assert.ok(above(kind, archOf(kind).floor, MAX_DROP) >= 0.09, `${kind.id}: ${above(kind, archOf(kind).floor, MAX_DROP).toFixed(3)} m under the floor`)
})
