// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It holds the use of a home's furniture (02_Define_The_Rules/homeUse.ts) to its place in the
 * engine. On foot in a home of the player's own, with the look on a piece that has a use, E goes to that use (engine.ts
 * homeUse, useHome): after a car's door and a shop's card, before the home's own doorstep card, which B always has. In
 * every other state E does what it did before a piece had a use, and that is tried, not only read: the engine's code is
 * loaded with the physics worker stood in for, an engine that never started is given by hand the few fields that code
 * reads, and the very line frame() holds is run on it, beside the same line without the use, for the wheel, a car in
 * reach, a shop, an open card, furnishing, the console, a network room, a headset, a home not owned and a sky floor.
 * It also holds that a look costs nothing between changes (the pieces are listed once, and nothing is allocated), that
 * one home's furniture is never offered in the next, that the snapshot carries the use beside the home, and that a use
 * is told to the page alone: nothing goes to the realm, the record or the operator's script facade, and the engine does
 * not know what a use opens.
 * The page's side is tried the same way (App.tsx, HomeUsePrompt.tsx, Hud.tsx and the console's handle cannot be loaded by
 * Node, so their own lines are run on stand-ins): what each use does (homeUseHost.ts) goes through what the page already
 * has, the rest by the home card's own words; a piece is used and its prompt shown under the same conditions, with the
 * HUD shown and nothing else of the page over the city, so E never does what no prompt says; the prompt is one real
 * button that uses the piece it shows and no other, and Sloane's chip never covers it; the HUD's chip shows B while E is
 * the piece's; and a report's command never becomes the input of a program that reads what is typed.
 * What breaks if it is removed? E could open a home's furniture from a driver's seat, through an open card or in a
 * network room that has no furniture, could stop opening the doorstep card or a car's door, or could offer a piece
 * the player does not own or cannot see; a use could open nothing, two things or the wrong one, and the prompt could
 * stay over a card; and only a browser would show it.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { CITY } from '../01_Initialize_World/city.ts'
import { doorDir, toWorld, type Side } from '../01_Initialize_World/interiors.ts'
import { cityHomes, homesAt, type Home } from '../01_Initialize_World/properties.ts'
import { shops as cityShops } from '../01_Initialize_World/storefronts.ts'
import { HOME_STAGING, OVERLAY, SHAPE_IDS, canPlace, solidBox, type Piece } from '../02_Define_The_Rules/homeLayout.ts'
import { lineUse } from '../02_Define_The_Rules/homeUse.ts'
import { freshHomes, layoutOf, withHome, type HomeRecord } from '../05_Observe_Environment/homeStore.ts'
import { EYE_HEIGHT, aimRay, type AimRay, type HeadPose } from './head.ts'
import { glyph, type GlyphFamily } from './glyphs.ts'
import { dropHeldRepeats, runUse, type UseHost } from './homeUseHost.ts'
import { homeUses, offerAt, type HomeUse } from './homeView.ts'
import { ENTER_RANGE, POSE } from './simProtocol.ts'

// Vite's own imports, for Node: the inlined physics worker (nothing here starts one) and the WGSL the world reads as text.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.endsWith('?worker&inline')) return { url: 'data:text/javascript,export default class {}', shortCircuit: true }
    return nextResolve(specifier, context)
  },
  load(url, context, nextLoad) {
    if (!url.endsWith('.wgsl?raw')) return nextLoad(url, context)
    const text = readFileSync(fileURLToPath(url.slice(0, -'?raw'.length)), 'utf8')
    return { format: 'module', source: `export default ${JSON.stringify(text)}`, shortCircuit: true }
  },
})
const { Engine } = await import('./engine.ts')

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), 'utf8')
const flat = (s: string) => s.replace(/\s+/g, ' ')
const before = (src: string, first: string, second: string, why: string) => {
  const a = src.indexOf(first), b = src.indexOf(second)
  assert.ok(a >= 0, `missing ${first}`)
  assert.ok(b >= 0, `missing ${second}`)
  assert.ok(a < b, why)
}
const between = (src: string, from: string, to: string) => {
  const a = src.indexOf(from)
  assert.ok(a >= 0, `missing ${from}`)
  const b = src.indexOf(to, a + from.length)
  assert.ok(b > a, `missing ${to} after ${from}`)
  return src.slice(a, b)
}
const count = (src: string, what: RegExp) => (src.match(what) ?? []).length
/** What a module imports: every `from '...'` it names, a multi-line import list included. */
const importsOf = (src: string): string[] => [...src.matchAll(/^import\b[^;]*?from '([^']+)'/gm)].map((m) => m[1])

/** frame()'s E line. The state table below runs this text itself, so what it tries is what ships. */
const E_LINE = "if (input.take('interact') && !this.browse(true) && !this.useHome(true) && !this.openHome(true)) { this.doorPressedAt = performance.now(); this.interact() }"
/** The same line as it was before a piece had a use. */
const E_LINE_BEFORE = E_LINE.replace(' && !this.useHome(true)', '')

const ENGINE = read('./engine.ts')
const FLAT = flat(ENGINE)

test('frame(): one E line, a shop\'s card before a piece\'s use before the home\'s card, after the drain that an open card makes; B never goes to a use', () => {
  const frame = between(ENGINE, '  frame(nowMs: number): void {', '  /** One drawn frame')
  assert.equal(frame.split(E_LINE).length, 2, 'the line, once')
  before(frame, 'if (this.disposed || this.halted) return', E_LINE, 'nothing is asked of a stopped city')
  before(frame, 'if (this.homeCard !== null || this.drainNext) { input.drain(); this.drainNext = false }', E_LINE, 'no press reaches it under an open doorstep card, nor the press that closed it')
  assert.ok(frame.includes("if (input.take('browse') && !this.browse()) this.openHome()"), 'B always has the card')
  assert.equal(count(ENGINE, /this\.useHome\(/g), 1, 'asked for by the E line alone')
})

test('the engine: when a use is at hand, the ask, the one list built again only on a change, and what a use may not touch', () => {
  const use = between(FLAT, ' get homeUse(): HomeUse | null {', ' private homeRoomAt(')
  assert.ok(use.includes('const room = this.homeHere if (room < 0 || this.halted || this.disposed || this.netRoom || this.sim.state.driving >= 0 || this.rig.headset) return null'), 'outside every home first, one comparison; then on foot, in a city that runs, out of a network room and a headset')
  assert.ok(use.includes('if (this.homeCard !== null || this.furnishHome !== null || this.showroom !== null || this.input.suspended) return null'), 'no card, no furnishing, no catalogue, no console')
  assert.ok(use.includes('if (((this.homeDeeds >>> deedOf(room)) & 1) !== 1) return null'), 'the deed owned, before any list is asked for')
  assert.ok(use.includes('return offerAt(this.lookPiecesIn(room), aimRay(this.rig.pose, this.ray))'), 'the look as a ping takes it, over the kept ray')
  assert.ok(use.includes('if (!use || !this.onUse || (interact && this.nearestCar(at.x, at.z, ENTER_RANGE) >= 0)) return false this.onUse(use) return true'), 'openHome\'s rule: a car in reach keeps E, and only E, for its door')
  assert.equal(count(ENGINE, /this\.onUse\(/g), 1, 'the host is told in that one place')
  assert.ok(FLAT.includes(' onUse: ((use: HomeUse) => void) | null = null'))
  // Nothing but what is read: no message to the realm or the room, no record, no storage.
  assert.doesNotMatch(use, /sim\.send|sim\.request|netClient|sendHomes|redrawHomes|homeRecord|[sS]torage|\.deed\(/)
  // The list: what it was built from compared field by field (no array made to compare with), and built in one place.
  const list = between(FLAT, ' private lookPiecesIn(room: number): readonly LookPiece[] {', ' private sendHomes(')
  before(list, 'if (from.record !== this.homeRecord || from.deeds !== this.homeDeeds || from.lines !== this.homeLines || from.shared !== this.netRoom) {', 'homeUses(this.homes, this.homeRecord, this.homeDeeds, this.homeLines, { room: this.netRoom, base: this.homeBase })', 'built again only on a change')
  assert.ok(list.includes('return this.lookPieces[room]'), 'the room\'s own list')
  assert.equal(count(ENGINE, /\bhomeUses\(/g), 1)
  assert.equal(count(ENGINE, /this\.lookPieces = /g), 1)
  // What a use opens is the page's: the engine imports none of it, and the operator's scripts are told of no use.
  const imports = importsOf(ENGINE)
  assert.ok(imports.includes('./homeView.ts'))
  for (const never of ['homeUseHost.ts', 'HomeUsePrompt.tsx']) assert.ok(!imports.some((m) => m.endsWith(never)), `engine.ts never imports ${never}`)
  assert.doesNotMatch(read('./operator.ts'), /\bhomes?\b|homeUse|useHome|onUse/i, 'no home and no use on the operator\'s script facade')
})

test('the snapshot carries the use beside the home, and only while there is one', () => {
  const snap = between(FLAT, ' snapshot(): SipocSnapshot {', ' terminalBridge(')
  before(snap, 'const use = this.homeUse', 'const snap: SipocSnapshot = {', 'read once a snapshot')
  before(snap, '...(this.homeHere >= 0 && { home: this.homeView(this.homeHere) }),', '...(use && { use }),', 'after the home')
  before(snap, '...(use && { use }),', 'ownedHomes: this.ownedHomes,', 'in the customer\'s own part')
  const telemetry = flat(read('../05_Observe_Environment/telemetry.ts'))
  assert.ok(telemetry.includes('use?: { readonly room: number; readonly id: number; readonly kind: UseKind; readonly c: number; readonly r: number }'))
  before(telemetry, 'home?: { index: number; room: number;', 'use?: { readonly room: number;', 'beside the home')
})

// ---------------------------------------------------------------- the engine's own code, on an engine that never started

const P = (id: number, c: number, r: number, rot = 0): Piece => ({ id, c, r, rot })
const ALL_LINES = (1 << SHAPE_IDS.length) - 1
const HOMES = cityHomes(1337)
const SHOPS = cityShops(1337)
/** The brownstone's furniture (home 1): a bed at the back, and a plant, which has no use, in front of it. */
const BED = P(169, 12, 16), PLANT = P(177, 13, 20)
/** The Penthouse's sky floor (room 7 of home 3): a sofa. Its hall is left empty. */
const SOFA = P(163, 13, 9)
const RECORD = withHome(withHome(freshHomes(), 1, layoutOf(1, 1, [BED, PLANT])), 7, layoutOf(1, 0, [SOFA]))
/** The deeds of the brownstone and the Penthouse. */
const DEEDS = (1 << 1) | (1 << 3)

/** An engine made without its constructor, the fields the code under test reads set by hand, and a line for each thing it asked of the host or the realm. */
function standIn(homes: readonly Home[] = HOMES) {
  const said: string[] = []
  const pose: HeadPose = { x: 0, y: EYE_HEIGHT, z: 0, yaw: 0, pitch: 0 }
  const ray: AimRay = { ox: 0, oy: 0, oz: 0, dx: 0, dy: 0, dz: -1 }
  // One car, far from everyone until a state brings it near.
  const poses = new Float32Array(POSE.stride)
  poses[POSE.x] = 1e5
  const fields = {
    homes, shops: SHOPS, homeBase: 0, halted: false, disposed: false, netRoom: false, homeHere: -1,
    homeCard: null as number | null, furnishHome: null as number | null, showroom: null as { shop: number; angle: number } | null,
    homeRecord: RECORD, homeDeeds: DEEDS, homeLines: ALL_LINES,
    lookPiecesFrom: { record: null as HomeRecord | null, deeds: 0, lines: 0, shared: false }, lookPieces: [],
    ray, rig: { pose, headset: false }, input: { suspended: false }, doorPressedAt: -Infinity,
    sim: { state: { driving: -1, avatar: { x: 0, feetY: 0, z: 0 }, poses }, meta: { count: 1 }, send: (m: { c: string }) => { said.push(`realm: ${m.c}`) } },
    onBrowse: (shop: number) => { said.push(`shop ${shop}`) },
    onHome: (room: number) => { said.push(`card ${room}`) },
    onUse: ((u: HomeUse) => { said.push(`use ${words(u)}`) }) as ((u: HomeUse) => void) | null,
  }
  const engine = Object.assign(Object.create(Engine.prototype) as object, fields) as unknown as typeof Engine.prototype
  const state = engine as unknown as typeof fields
  /** The avatar at the city's (x, z) with its feet at `feetY`, its head over it, and the room it is in as frame() works it out. */
  const stand = (x: number, z: number, feetY = 0) => {
    Object.assign(state.sim.state.avatar, { x, feetY, z })
    Object.assign(pose, { x, y: feetY + EYE_HEIGHT, z })
    state.homeHere = (engine as unknown as { homeRoomAt(x: number, feetY: number, z: number): number }).homeRoomAt(x, feetY, z)
  }
  /** The head turned to the middle of piece `p` of a room of `h` whose pieces stand `lift` up. */
  const lookAt = (h: Home, p: Piece, lift = 0) => {
    const [u0, v0, u1, v1, , top] = solidBox(p)!
    const at = toWorld(h, (u0 + u1) / 2, (v0 + v1) / 2)
    const dx = at.x - pose.x, dz = at.z - pose.z
    Object.assign(pose, { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(lift + top / 2 - pose.y, Math.hypot(dx, dz)) })
  }
  /** What a press of E does, by the line given: every ask it made of the host or the realm. */
  const press = (line: string): string => {
    said.length = 0
    ;(new Function('input', line) as (this: unknown, input: { take(action: string): boolean }) => void).call(engine, { take: (action) => action === 'interact' })
    return said.join(', ')
  }
  return { engine, state, said, pose, stand, lookAt, press }
}
type Stand = ReturnType<typeof standIn>
const words = (u: HomeUse | null): string | null => u && `${u.kind} in ${u.room}: line ${u.id} at ${u.c}, ${u.r}`

/** On foot in the owned brownstone, aside of the plant, the look on the bed. */
const atTheBed = (s: Stand) => {
  const at = toWorld(HOMES[1], 8, -6)
  s.stand(at.x, at.z)
  s.lookAt(HOMES[1], BED)
}
const BED_USE = 'rest in 1: line 169 at 12, 16', SOFA_USE = 'rest in 7: line 163 at 13, 9'

test('E in every state it can be pressed in: a use only where one is at hand, and everywhere else what it did before', () => {
  for (const [home, layout] of [[1, [BED, PLANT]], [7, [SOFA]]] as const) layout.forEach((p, i) => assert.equal(canPlace(home, layout.slice(0, i), p), 'ok'))
  const pent = HOMES[3], y = pent.sky!.y
  /** Each state: how it is made from standing at the bed, the use offered in it (null: none), and what E does. */
  const states: readonly [what: string, make: (s: Stand) => void, use: string | null, e: string][] = [
    ['the look on the bed', () => {}, BED_USE, `use ${BED_USE}`],
    ['from across the room, by the doorway', (s) => { const at = toWorld(HOMES[1], 12, 6); s.stand(at.x, at.z); s.lookAt(HOMES[1], BED) }, BED_USE, `use ${BED_USE}`],
    ['the look on the plant, which has no use', (s) => s.lookAt(HOMES[1], PLANT), null, 'card 1'],
    ['the plant between the eye and the bed', (s) => { const at = toWorld(HOMES[1], 8, -2); s.stand(at.x, at.z); s.lookAt(HOMES[1], BED) }, null, 'card 1'],
    ['the look on nothing', (s) => { s.pose.pitch = 1 }, null, 'card 1'],
    ['a car in reach', (s) => { s.state.sim.state.poses[POSE.x] = s.state.sim.state.avatar.x + ENTER_RANGE - 0.5; s.state.sim.state.poses[POSE.z] = s.state.sim.state.avatar.z }, BED_USE, 'realm: interact'],
    ['at the wheel', (s) => { s.state.sim.state.driving = 0 }, null, 'realm: interact'],
    ['the doorstep card open (its presses are dropped before the line)', (s) => { s.state.homeCard = 1 }, null, 'card 1'],
    ['furnishing (its card is open then too, but the rule stands without it)', (s) => { s.state.furnishHome = 1 }, null, 'card 1'],
    ['the console, the wardrobe or another card of the page up, and a pad\'s press under it', (s) => { s.state.input.suspended = true }, null, 'card 1'],
    ['in a network room', (s) => { s.state.netRoom = true }, null, 'card 1'],
    ['under a headset', (s) => { s.state.rig.headset = true }, null, 'realm: interact'],
    ['the host takes no uses', (s) => { s.state.onUse = null }, BED_USE, 'card 1'],
    ['the bed\'s line not owned', (s) => { s.state.homeLines = ALL_LINES & ~(1 << (169 - 160)) }, null, 'card 1'],
    ['the deed not owned, the look on its show home', (s) => { s.state.homeDeeds = DEEDS & ~(1 << 1); s.lookAt(HOMES[1], HOME_STAGING[1].find((p) => lineUse(p.id) !== null)!) }, null, 'card 1'],
    ['in a shop', (s) => { s.stand(SHOPS[0].fitting.x, SHOPS[0].fitting.z) }, null, 'shop 0'],
    ['in a shop, its catalogue open', (s) => { s.stand(SHOPS[0].fitting.x, SHOPS[0].fitting.z); s.state.showroom = { shop: 0, angle: 0 } }, null, 'shop 0'],
    ['a shop\'s catalogue not yet put away as the avatar arrives in the home', (s) => { s.state.showroom = { shop: 0, angle: 0 } }, null, 'card 1'],
    ['on the sidewalk', (s) => { s.stand(HOMES[1].cx + (CITY.pitch / 2) - 1, HOMES[1].cz + (CITY.pitch / 2) - 1) }, null, 'realm: interact'],
    ['on the sky floor, the look on its sofa', (s) => { const at = toWorld(pent, 6, 3); s.stand(at.x, at.z, y + OVERLAY.y1); s.lookAt(pent, SOFA, y) }, SOFA_USE, `use ${SOFA_USE}`],
    ['in the hall under it, turned the same way', (s) => { const at = toWorld(pent, 6, 3); s.stand(at.x, at.z); s.lookAt(pent, SOFA) }, null, 'card 3'],
  ]
  for (const [what, make, use, e] of states) {
    const s = standIn()
    atTheBed(s)
    make(s)
    assert.equal(words(s.engine.homeUse), use, `${what}: the use at hand`)
    const did = s.press(E_LINE)
    assert.equal(did, e, `${what}: what E does`)
    assert.equal(Number.isFinite(s.state.doorPressedAt), e === 'realm: interact', `${what}: only a press that went to the door is stamped`)
    // A use takes E from the home's card and from nothing else; with no use, E is what it was.
    const was = s.press(E_LINE_BEFORE)
    assert.equal(was, e.startsWith('use ') ? `card ${s.state.homeHere}` : did, `${what}: what E did before`)
  }
})

test('useHome: the prompt\'s own tap needs no car out of reach; nothing at hand, a stopped city and a disposed engine do nothing; the realm never hears of it', () => {
  const s = standIn()
  atTheBed(s)
  const { avatar, poses } = s.state.sim.state
  poses[POSE.x] = avatar.x + 1
  poses[POSE.z] = avatar.z
  assert.equal(s.engine.useHome(true), false, 'E leaves the press to the car')
  assert.deepEqual(s.said, [])
  assert.equal(s.engine.useHome(), true, 'a tap on the prompt is not a press for a door')
  assert.deepEqual(s.said, [`use ${BED_USE}`], 'the host, once, and nothing to the realm')
  for (const field of ['halted', 'disposed'] as const) {
    s.said.length = 0
    s.state[field] = true
    assert.equal(s.engine.homeUse, null, field)
    assert.equal(s.engine.useHome(), false, field)
    assert.deepEqual(s.said, [], field)
    s.state[field] = false
  }
  s.pose.pitch = 1
  assert.equal(s.engine.useHome(), false, 'nothing at hand')
  assert.deepEqual(s.said, [])
})

test('the look costs nothing between changes: the pieces are listed once, the same use comes back, and only a change of the furnishing, the deeds or the lines lists them again', () => {
  /** How often the pieces were listed from here on: each list takes the place of the last. */
  const counted = (s: Stand) => {
    let lists = 0, kept = s.state.lookPieces
    Object.defineProperty(s.engine, 'lookPieces', { get: () => kept, set: (next: typeof kept) => { lists++; kept = next } })
    return () => lists
  }
  const s = standIn()
  const lists = counted(s)
  atTheBed(s)
  const first = s.engine.homeUse
  assert.equal(words(first), BED_USE)
  assert.ok(Object.isFrozen(first))
  for (let i = 0; i < 1000; i++) assert.equal(s.engine.homeUse, first, 'the same object while the look rests on the bed')
  s.lookAt(HOMES[1], PLANT)
  assert.equal(s.engine.homeUse, null)
  s.lookAt(HOMES[1], BED)
  assert.equal(s.engine.homeUse, first)
  // A network room joined and left: nothing in it, and the furniture as it was after.
  s.state.netRoom = true
  assert.equal(s.engine.homeUse, null)
  s.state.netRoom = false
  assert.equal(s.engine.homeUse, first)
  assert.equal(lists(), 1, 'one list for all of it')
  // A commit: a new record, and the bed put away in it.
  s.state.homeRecord = withHome(RECORD, 1, layoutOf(1, 1, [PLANT]))
  assert.equal(s.engine.homeUse, null, 'the bed put away')
  s.state.homeRecord = RECORD
  assert.equal(words(s.engine.homeUse), BED_USE)
  assert.equal(lists(), 3)
  // A line: the bed stands only while its line is owned.
  s.state.homeLines = 1 << (177 - 160)
  assert.equal(s.engine.homeUse, null, 'the bed\'s line not owned')
  s.state.homeLines = ALL_LINES
  assert.equal(words(s.engine.homeUse), BED_USE)
  assert.equal(lists(), 5)
  // A deed: with the Penthouse alone the bed is not listed, and it is there from the first look once the brownstone is
  // the player's too.
  s.state.homeDeeds = 1 << 3
  const pent = HOMES[3], y = pent.sky!.y, up = toWorld(pent, 6, 3)
  s.stand(up.x, up.z, y + OVERLAY.y1)
  s.lookAt(pent, SOFA, y)
  assert.equal(words(s.engine.homeUse), SOFA_USE)
  assert.equal(lists(), 6)
  atTheBed(s)
  assert.equal(s.engine.homeUse, null, 'not the player\'s yet')
  assert.equal(lists(), 6, 'a home not owned lists nothing')
  s.state.homeDeeds = DEEDS
  assert.equal(words(s.engine.homeUse), BED_USE)
  assert.equal(lists(), 7)
  // Before the first look in a home of the player's own, no list is made at all.
  const other = standIn()
  const none = counted(other)
  assert.equal(other.engine.homeUse, null, 'outside every home')
  other.state.homeDeeds = 1 << 3
  atTheBed(other)
  assert.equal(other.engine.homeUse, null, 'in a home not owned')
  assert.equal(none(), 0)
})

test('a look between changes makes nothing for the collector to clear: no object, no array, not even a boxed number', () => {
  const s = standIn()
  atTheBed(s)
  const facing = s.pose.yaw
  let offers = 0
  /** How much the heap grew over 2,000 looks, the head turning past the bed and the plant. */
  const grown = (): number => {
    const was = process.memoryUsage().heapUsed
    for (let i = 0; i < 2000; i++) {
      s.pose.yaw = facing + (i % 700) / 1000 - 0.35
      if (s.engine.homeUse) offers++
    }
    return process.memoryUsage().heapUsed - was
  }
  // Until the code is compiled every sum is boxed, and a collection makes the heap smaller: so three rounds running
  // must leave it as it was, within 8 bytes a look, half of the smallest thing there is to allocate.
  let still = 0, rounds = 0, last = 0
  for (; rounds < 600 && still < 3; rounds++) {
    last = grown()
    still = Math.abs(last) < 2000 * 8 ? still + 1 : 0
  }
  assert.equal(still, 3, `after ${rounds} rounds a look still leaves ${(last / 2000).toFixed(1)} bytes`)
  assert.ok(offers > 0, 'and the bed was met on the way')
})

test('one home\'s furniture is never offered in the next, though a look reaches across the street', () => {
  // Two homes on neighbouring lots, both owned: a loft with nothing in it, and to its +x side the brownstone, its doorway
  // facing on away from it, so that the bed at its back is the nearer to the loft.
  const away = ([0, 1, 2, 3] as const satisfies readonly Side[]).find((side) => doorDir(side).x === 1)!
  const [loft, brownstone] = homesAt([{ home: 0, k: 6, m: 6, side: 0 }, { home: 1, k: 7, m: 6, side: away }])
  const s = standIn([loft, brownstone])
  s.state.homeDeeds = 0b11
  s.stand(loft.cx + 11, loft.cz)
  assert.equal(s.state.homeHere, 0)
  s.lookAt(brownstone, BED)
  const every = homeUses([loft, brownstone], RECORD, 0b11, ALL_LINES, { room: false, base: 0 })
  assert.equal(words(offerAt(every, aimRay(s.pose, { ox: 0, oy: 0, oz: 0, dx: 0, dy: 0, dz: -1 }))), BED_USE, 'the look does reach that bed')
  assert.equal(s.engine.homeUse, null, 'and is not offered it: the room is the loft\'s')
  assert.equal(s.press(E_LINE), 'card 0')
})

// ---------------------------------------------------------------- the page's own lines, on stand-ins

const APP = read('../App.tsx'), HUD = read('./Hud.tsx'), PROMPT = read('./HomeUsePrompt.tsx'), TERMINAL = read('./terminal/Terminal.tsx'), CSS = read('../index.css')
/** The text after `from` and up to `to`, to be run as the page runs it. */
const inside = (src: string, from: string, to: string) => {
  assert.equal(src.split(from).length, 2, `${from}: once`)
  return between(src, from, to).slice(from.length)
}

/** What App.tsx lets a piece be used by: its own sum over the page's states. */
const CITY_CLEAR = inside(APP, '  const cityClear = ', '\n  useEffect(')
/** The page with the HUD shown and nothing else over the city: the states `cityClear` reads, by App's own names. */
const CLEAR = {
  veilDone: true, hudVisible: true, termOpen: false, lookOpen: false, storeOpen: null, homeOpen: null, garageOpen: false, act: null, locked: null, error: null,
  sloaneOpen: false, padMenu: false, talking: false, soundCheck: false, walking: false, fw: { card: null },
}
const cityClear = (over: Record<string, unknown> = {}): boolean => {
  const states = { ...CLEAR, ...over }
  return (new Function(...Object.keys(states), `return ${CITY_CLEAR}`) as (...of: unknown[]) => boolean)(...Object.values(states))
}

test('App: a piece may be used while the HUD is shown and nothing else stands over the city: with the HUD hidden, or under any one card, the console, the veil or the first walk\'s card, never', () => {
  assert.equal(cityClear(), true, 'the city and its HUD')
  const over: readonly [what: string, states: Record<string, unknown>][] = [
    ['the HUD hidden: no prompt could say what E does', { hudVisible: false }], ['the boot veil', { veilDone: false }], ['the console', { termOpen: true }], ['the wardrobe', { lookOpen: true }],
    ['the first shop\'s card', { storeOpen: 0 }], ['the first home\'s card', { homeOpen: 0 }], ['the Garage\'s card', { garageOpen: true }],
    ['a city action waiting for the operator\'s OK', { act: {} }], ['a halted city\'s screen', { locked: 'why' }], ['the way-out card', { error: {} }],
    ['Sloane\'s card', { sloaneOpen: true }], ['the pad\'s menu', { padMenu: true }], ['an open conversation', { talking: true }],
    ['the sound check', { soundCheck: true }], ['the first walk\'s card', { walking: true, fw: { card: {} } }],
  ]
  for (const [what, states] of over) assert.equal(cityClear(states), false, what)
  assert.equal(cityClear({ walking: true }), true, 'the walk with no card up holds nothing')
  assert.equal(cityClear({ fw: { card: {} } }), true, 'nor does the last card of a walk that is over')
  // Every state is in the table above, so a new one here needs its line there.
  assert.deepEqual([...new Set(CITY_CLEAR.match(/\b[a-z]\w*\b(?=[ )\n]|$)/gi))].filter((w) => w !== 'null' && w !== 'card').sort(), Object.keys(CLEAR).filter((w) => w !== 'fw').sort())
  // Whatever the conversation with a person waits for is waited for here too.
  const talk = inside(APP, '    talkCtl?.setBlocked(!(', '))\n').split(' && ')
  assert.ok(talk.length >= 11, `${talk.length} reasons`)
  for (const reason of talk) assert.ok(CITY_CLEAR.split(/\s*&& /).includes(reason), reason)
})

const HOST = inside(APP, '  const homeHost = useMemo((): UseHost | null => {\n', '\n  }, [engine, keeper, furnishHooks, closeHome, openLook])\n')
/** App's host, built by its own lines over a page that writes down what it is asked. */
function pageHost(o: { device?: string; went?: boolean; why?: string | null; halted?: boolean; hooks?: object | null; engine?: null } = {}) {
  const did: string[] = []
  const note = (what: string) => () => { did.push(what) }
  const engine = o.engine === null ? null : {
    input: { device: o.device ?? 'keyboard+mouse' }, halted: o.halted ?? false, homes: [{ home: 0 }, { home: 1 }, { home: 5 }],
    goHome: (home: number) => { did.push(`go to ${home}`); return o.went ?? true },
    homeWhere: () => ({ line: 'an address', why: o.why ?? null }),
    toast: (title: string, body: string) => { did.push(`${title}: ${body}`) },
  }
  const hooks = o.hooks !== undefined ? o.hooks : { rest: { take: (room: number) => `rested in ${room}` }, staff: { homeName: (home: number) => `home ${home}` } }
  const termRef = { current: { open: note('the console'), run: (line: string) => { did.push(`the console: ${line}`) } } }
  const host = (new Function('engine', 'keeper', 'furnishHooks', 'closeHome', 'openLook', 'termRef', 'expectKeys', 'ownedHomes', HOST) as (...of: unknown[]) => UseHost | null)(
    engine, 'the keeper', hooks, note('the home card closed'), note('the wardrobe'), termRef, note('the on-screen keys'), (keeper: string) => (keeper === 'the keeper' ? 0b100011 : 0))
  return { host, did }
}
const using = (kind: HomeUse['kind'], room = 1): HomeUse => ({ room, id: 160, kind, c: 0, r: 0 })

test('App\'s host does each use through what the page already has: the Rest tab\'s rest, the console, the wardrobe after any home card, the way to the next home or the engine\'s reason', () => {
  const does = (kind: HomeUse['kind'], o: Parameters<typeof pageHost>[0] = {}, room = 1): string[] => {
    const { host, did } = pageHost(o)
    runUse(using(kind, room), host!)
    return did
  }
  assert.deepEqual(does('rest', {}, 7), ['Rest: rested in 7'], 'the very hook the card\'s tab rests by')
  assert.deepEqual(does('console'), ['the console'])
  assert.deepEqual(does('progress'), ['the console: progress'])
  assert.deepEqual(does('wardrobe'), ['the home card closed', 'the wardrobe'])
  // The way: the homes owned and standing here, 0, 1 and 5.
  assert.deepEqual(does('travel'), ['go to 5', 'Home: home 5'])
  assert.deepEqual(does('travel', {}, 5), ['go to 0', 'Home: home 0'])
  assert.deepEqual(does('travel', { went: false, why: 'not in a shared room: walk there' }), ['go to 5', 'Home: home 5 · not in a shared room: walk there'], 'as the deed\'s row says it')
  assert.deepEqual(does('travel', { went: false, halted: true }), ['go to 5', 'Home: home 5 · the city has stopped'])
  assert.deepEqual(does('travel', { went: false }), ['go to 5', 'Home: home 5 · step out of the car first'], 'goHome\'s last reason to refuse')
  assert.ok(flat(ENGINE).includes('if (!h || this.halted || this.disposed || this.netRoom || this.sim.state.driving >= 0) return false this.sim.send({ c: \'teleport\''), 'every reason goHome has')
  // A pad's press that opens the console asks for the on-screen keys before the prompt takes the focus; a keyboard's
  // press and a tap never do (the keys would stand over a keyboard's console).
  for (const kind of ['console', 'progress', 'lessons', 'team', 'hardware'] as const) {
    assert.equal(does(kind, { device: 'gamepad' })[0], 'the on-screen keys', kind)
    assert.equal(does(kind, { device: 'gamepad' }).length, 2, kind)
    for (const device of ['keyboard+mouse', 'touch']) assert.ok(!does(kind, { device }).includes('the on-screen keys'), `${kind} by ${device}`)
  }
  for (const kind of ['rest', 'wardrobe', 'travel'] as const) assert.ok(!does(kind, { device: 'gamepad' }).includes('the on-screen keys'), kind)
  // No engine, or hooks without a rest or the names: no host, so E is the home card's.
  for (const none of [{ engine: null }, { hooks: null }, { hooks: { staff: {} } }, { hooks: { rest: {} } }] as const) assert.equal(pageHost(none).host, null)
})

test('App: the engine is told of the ask only while a piece may be used, one press uses a piece once, and a tap uses the piece its prompt showed and no other', () => {
  const effect = inside(APP, '    if (engine) engine.onUse = ', '\n')
  assert.ok(APP.includes(`  useEffect(() => {\n    if (engine) engine.onUse = ${effect}\n  }, [engine, homeHost, cityClear])\n`))
  assert.equal(count(APP, /\.onUse = /g), 1, 'set in that one place')
  const page = new EventTarget()
  const ask = (host: UseHost | null, clear: boolean) => (new Function('homeHost', 'cityClear', 'dropHeldRepeats', 'runUse', 'window', `return ${effect}`) as (...of: unknown[]) => ((use: HomeUse) => void) | null)(host, clear, dropHeldRepeats, runUse, page)
  const { host, did } = pageHost()
  assert.equal(ask(host, false), null)
  assert.equal(ask(null, true), null)
  // On the engine's own E line: the bed rests; with a card over the city the press is the doorstep card's, as before.
  const s = standIn()
  atTheBed(s)
  s.state.onUse = ask(host, true)
  assert.equal(s.press(E_LINE), '')
  assert.deepEqual(did, ['Rest: rested in 1'])
  const held = Object.assign(new Event('keydown', { cancelable: true }), { repeat: true })
  page.dispatchEvent(held)
  assert.equal(held.defaultPrevented, true, 'E held on types nothing into what it opened')
  s.state.onUse = ask(host, false)
  assert.equal(s.press(E_LINE), 'card 1')
  assert.equal(did.length, 1)
  // The tap: the piece shown while it is still the one at hand.
  const tap = inside(APP, '  const onUseTap = useCallback((use: HomeUse) => { ', ' }, [])\n')
  const press = (use: HomeUse | null, engine: unknown = s.engine) => { (new Function('engineRef', 'use', tap) as (...of: unknown[]) => void)({ current: engine }, use) }
  s.state.onUse = ask(host, true)
  const shown = s.engine.homeUse!
  press(shown)
  assert.equal(did.length, 2)
  s.lookAt(HOMES[1], PLANT)
  press(shown)
  assert.equal(did.length, 2, 'the look has left the bed: its prompt uses nothing')
  s.lookAt(HOMES[1], BED)
  press({ ...shown, id: 163 })
  press(shown, null)
  assert.equal(did.length, 2, 'nor does another piece\'s, nor one left on screen by a city that is gone')
  press(shown)
  assert.equal(did.length, 3)
})

test('App mounts the prompt once, a layer of the page under the HUD, for the piece in the snapshot, on the very condition the key has', () => {
  const main = inside(APP, '    <main ref={mainRef} ', '    </main>\n')
  const mount = '{hud?.customer.use && homeHost && cityClear && <HomeUsePrompt use={hud.customer.use} host={homeHost} family={hud.supplier.glyphs} overlay={hud.supplier.touch} nearCar={hud.input.nearVehicle} onUse={onUseTap} />}'
  assert.ok(main.includes(`\n      ${mount}\n`), 'a child of the page itself, so the on-screen keys\' room holds for it (index.css data-keys-room)')
  assert.equal(count(APP, /<HomeUsePrompt/g), 1)
  before(main, '<TalkLabel', '<HomeUsePrompt', 'beside the label over a person\'s head')
  before(main, '<HomeUsePrompt', '<Hud s={hud}', 'under the HUD\'s own chips')
})

test('the prompt: one real button of a finger\'s size with a label, its key only where a key uses the piece, its words in either reading direction, clear of the thumbs', () => {
  assert.equal(count(PROMPT, /<button\b/g), 1)
  const button = inside(PROMPT, '<button type="button" onClick={() => onUse(use)} ', '</button>')
  // Tailwind's 12 is 48 px: Material's least size for a finger (touchLayout.ts minTarget).
  for (const has of ['pointer-events-auto', 'min-h-12', 'max-w-full', 'focus-visible:outline-2', 'rounded-noir-panel noir-glass"', 'data-hint="use" data-use={use.kind}', 'aria-label={`${verb}: ${piece}`}', "aria-keyshortcuts={family === 'keyboard' && key ? key : undefined}"]) assert.ok(button.includes(has), has)
  assert.ok(PROMPT.includes('const { verb, piece } = promptOf(use, host)'))
  // Never taller than a small phone's screen at the largest text: three lines, the whole of it in the label.
  assert.ok(button.includes('<span className="line-clamp-3 min-w-0"><span className="font-semibold">{verb}</span>'))
  // The key: the interact control's, none where the button itself is the way, none with a car in reach (E is its door's).
  const key = (overlay: boolean, family: GlyphFamily, nearCar: boolean) => (new Function('overlay', 'family', 'nearCar', 'glyph', `return ${inside(PROMPT, '  const key = ', '\n')}`) as (...of: unknown[]) => string)(overlay, family, nearCar, glyph)
  assert.equal(key(false, 'keyboard', false), 'E')
  assert.equal(key(false, 'abxy', false), 'A')
  assert.equal(key(false, 'numbered', false), glyph('interact', 'numbered'))
  for (const [overlay, family, nearCar] of [[true, 'keyboard', false], [true, 'touch', false], [false, 'touch', false], [false, 'keyboard', true], [false, 'abxy', true]] as const) assert.equal(key(overlay, family, nearCar), '')
  // Every class of the file: none takes a side of its own, so a page read right to left needs no second set.
  const classes = [...PROMPT.matchAll(/(?:className=(?:"|\{`)|(?:wide|small|between): ')([^"'`]*)/g)].flatMap((m) => m[1].split(/\s+/))
  assert.ok(classes.length > 40 && classes.includes('text-start'))
  for (const c of classes) assert.doesNotMatch(c, /^(?:[a-z-]+:)*-?(?:m[lr]|p[lr]|left|right|border-[lr]|rounded-(?:[lr]|[tb][lr]))(?:-|$)|^(?:[a-z-]+:)*(?:text|float)-(?:left|right)$/, c)
  // It is a prompt: over the touch layer, never faded by the quiet screen, its panel the HUD's glass.
  assert.ok(PROMPT.includes('<div className="ui-zoom pointer-events-none absolute inset-0 z-20 font-noir-text text-[13px] antialiased select-none">'))
  assert.doesNotMatch(PROMPT.replace(/\/\*[\s\S]*?\*\//g, ''), /data-fade|backdrop|transition|animate/)
  // Its places: what the page publishes in window pixels is divided by the text size's zoom, as every overlay's is.
  const places = inside(PROMPT, 'const PLACE = {\n', '} as const')
  for (const [v, times] of [['hud-foot', 2], ['touch-top', 1], ['touch-left', 1]] as const) {
    assert.equal(count(places, new RegExp(`var\\(--${v},`, 'g')), times, v)
    assert.equal(count(places, new RegExp(`calc\\(var\\(--${v},\\w+\\)_/_var\\(--ui-zoom,1\\)\\)`, 'g')), times, `every --${v} is divided by the zoom`)
  }
  assert.ok(places.includes('calc(12.5rem_/_var(--ui-zoom,1))'), 'and the stick\'s zone, the HUD\'s own number (Hud.tsx FOOT_BETWEEN)')
  assert.ok(HUD.includes('calc(12.5rem_/_var(--ui-zoom,1))'))
  assert.ok(PROMPT.includes('${overlay && short ? PLACE.between : overlay || small ? PLACE.small : PLACE.wide}'))
  // In a wide window it is over the HUD's own chips (two lines of one end 157 px up: the frame's 20, 5 rem, and 57) and
  // wholly on the screen at every height, from the lowest wide window at the largest text (500 px at 200 %) up; and its
  // middle is no higher than the screen's, but where the chips take that room.
  const wide = inside(places, "wide: 'inset-x-5 bottom-[", "]'").replaceAll('_', ' ').replaceAll('calc(', '(').replaceAll('50%', 'tall / 2').replace(/([\d.]+)rem/g, '$1 * 16')
  const up = new Function('tall', 'clamp', 'max', `return ${wide}`) as (tall: number, clamp: (least: number, v: number, most: number) => number, max: typeof Math.max) => number
  for (let tall = 250; tall <= 2160; tall += 2) {
    const foot = up(tall, (least, v, most) => Math.max(least, Math.min(v, most)), Math.max)
    assert.ok(foot > 157 && foot + 48 < tall, `${tall} px tall: ${foot} px up`)
    if (tall >= 376) assert.ok(foot + 24 <= tall / 2, `${tall} px tall: ${foot} px up`)
  }
})

test('the prompt and Sloane\'s chip: where the two meet her chip is hidden while the prompt stands, never covered, and is back when it goes', () => {
  // Asked with every drawing (no list of what to wait for), once the button is in the page and before it is painted.
  const body = inside(PROMPT, '  useLayoutEffect(() => {\n', '\n  })\n')
  const box = (left: number, top: number, right: number, bottom: number) => ({ getBoundingClientRect: () => ({ left, top, right, bottom }) })
  /** The effect's own lines over the two boxes: the marks on <html> while the prompt stands, and once it has gone. */
  const marks = (prompt: object | null, chip: object | null) => {
    const on = new Map<string, string>()
    const root = { setAttribute: (name: string, value: string) => { on.set(name, value) }, removeAttribute: (name: string) => { on.delete(name) } }
    const page = { documentElement: root, querySelector: (what: string) => { assert.equal(what, '[data-concierge-pill]'); return chip } }
    const undo = (new Function('button', 'document', body) as (...of: unknown[]) => (() => void) | undefined)({ current: prompt }, page)
    const stands = [...on]
    undo?.()
    return { stands, gone: [...on] }
  }
  const hidden = { stands: [['data-use-over-chip', '']], gone: [] }, none = { stands: [], gone: [] }
  // As Chrome drew them on a phone held sideways (874 x 402): at 200 % text one place, at 100 % each its own.
  assert.deepEqual(marks(box(344, 191, 530, 287), box(274, 170, 610, 238)), hidden)
  assert.deepEqual(marks(box(390, 225, 484, 273), box(588, 132, 862, 166)), none)
  // Side by side, edge to edge, they do not meet; one pixel nearer they do.
  const prompt = box(100, 100, 200, 150)
  for (const [left, top, right, bottom] of [[0, 90, 100, 160], [200, 90, 300, 160], [90, 50, 210, 100], [90, 150, 210, 200]]) {
    assert.deepEqual(marks(prompt, box(left, top, right, bottom)), none)
    assert.deepEqual(marks(prompt, box(left - 1, top - 1, right + 1, bottom + 1)), hidden)
  }
  // With her card open there is no chip in the page, so nothing to hide; without the button, nothing to measure.
  assert.deepEqual(marks(prompt, null), none)
  assert.deepEqual(marks(null, prompt), none)
  // Hidden, not covered: no tap or reader lands on a chip nobody can see. The mark is the prompt's own, so its going
  // never brings the chip back over a conversation that has just opened (TalkLayer.tsx data-chip-tucked).
  assert.match(CSS, /\nhtml\[data-use-over-chip\] \[data-concierge-pill\],\nhtml\[data-chip-tucked\] \[data-concierge-pill\] \{\n {2}visibility: hidden;\n\}/)
  assert.equal(count(CSS, /data-use-over-chip/g), 1)
  assert.doesNotMatch(PROMPT, /data-chip-tucked/)
})

test('the HUD: while E is a piece\'s, the home chip shows B on a keyboard and no key on a pad, as beside a car', () => {
  const chip = (family: GlyphFamily, use: object | undefined, nearVehicle = false, touch = false) => (new Function('touch', 'family', 's', 'c', 'glyph', `return ${inside(HUD, '  const shopGlyph = ', '\n')}`) as (...of: unknown[]) => string | null)(touch, family, { input: { nearVehicle } }, { use }, glyph)
  assert.equal(chip('keyboard', undefined), 'E')
  assert.equal(chip('keyboard', {}), 'B')
  assert.equal(chip('keyboard', undefined, true), 'B')
  assert.equal(chip('abxy', undefined), 'A')
  assert.equal(chip('abxy', {}), null)
  assert.equal(chip('abxy', undefined, true), null)
  for (const use of [undefined, {}]) assert.equal(chip('keyboard', use, false, true), null, 'none on a touch screen')
})

test('the console: a report\'s command is run as a command, never handed to a program that reads what is typed, and what the operator was typing stays', () => {
  const body = inside(TERMINAL, '    run(line) {\n', '\n    },\n    print(lines) {')
  /** The handle's own lines on a console whose prompt holds `typed`: what was submitted and said, and what the prompt holds after. */
  const asked = (line: string | undefined, typed: string, reading: boolean) => {
    const did: string[] = []
    const input = { value: typed }, caretTo = { current: null as number | null }
    const names = {
      line, fullRef: { current: false }, flushSync: (fn: () => void) => fn(), setOpen: (open: boolean) => { did.push(open ? 'opened' : 'closed') },
      readingRef: { current: reading }, inputRef: { current: input }, append: (rows: { kind: string; text: string }[]) => { did.push(...rows.map((r) => `${r.kind}: ${r.text}`)) },
      // As the console's own submit does: the line goes, and the prompt is emptied.
      submitRef: { current: (raw: string) => { did.push(`submitted ${raw}`); input.value = '' } },
      setValue: (v: string) => { input.value = v }, setSel: () => {}, caretTo,
    }
    ;(new Function(...Object.keys(names), body) as (...of: unknown[]) => void)(...Object.values(names))
    return { did, prompt: input.value, caret: caretTo.current }
  }
  assert.deepEqual(asked('progress', '', false), { did: ['opened', 'submitted progress'], prompt: '', caret: null })
  assert.deepEqual(asked('progress', 'noir pri', false), { did: ['opened', 'submitted progress'], prompt: 'noir pri', caret: 8 }, 'the half-typed line is still there, the caret after it')
  const busy = asked('progress', 'a note', true)
  assert.deepEqual([busy.did[0], busy.did.length, busy.prompt], ['opened', 2, 'a note'])
  assert.match(busy.did[1], /^sys: 'progress' was not run: /)
  // With no line it is the prompt's own Enter: it submits what is typed, to whoever reads it, and empties the prompt.
  for (const reading of [false, true]) assert.deepEqual(asked(undefined, 'a note', reading), { did: ['opened', 'submitted a note'], prompt: '', caret: null })
  // What it asks is what the End input button shows by: set after every turn of the operating layer.
  assert.ok(TERMINAL.includes('    readingRef.current = reading\n') && TERMINAL.includes('    setReading(os.system.capturing)\n'))
})
