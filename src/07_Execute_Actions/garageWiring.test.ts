// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It pins the page-side wiring of the Garage (GarageCard.tsx over carBuild.ts, carShop.ts
 * and builtCar.ts), which the engine, the HUD and App carry and Node cannot run. The engine makes the built cars over
 * the fleet's own view and adds them to the scene; the car the operator takes wears the build kept for its body style
 * (or the one being tried on); the built cars are placed right after the fleet each frame and take its dissolve; the
 * driver's eye sits down with a lowered body; B at the wheel asks for the Garage before the shops' and the homes'
 * browse is asked, and it opens only at the wheel of a car that stands still, never in a headset; the Garage's camera
 * is the last of the mirror views and ends when the operator leaves the car; and the snapshot says what the card and
 * the HUD need. App keeps the garage (loaded once, saved on every kept build), hands it and the try-on to the engine,
 * holds the game's input under the card, closes the card when another opens, on foot or in a headset, hides the touch
 * controls under it, and gives the console the same builds through the one purse. The HUD shows the way in only at
 * the wheel of a stopped car, and the Menu has the item only at the wheel. Source-level, as the other wiring tests are.
 * What breaks if it is removed? A built car could be drawn a frame behind the fleet's (two cars in one place), a
 * build could be kept on the card and lost on reload, B could open a shop from the driver's seat, or the card could
 * open over a moving car, and only a browser would show it.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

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
const count = (src: string, needle: string) => src.split(needle).length - 1

const engine = read('./engine.ts')
const app = read('../App.tsx')
const hud = read('./Hud.tsx')

test('the engine makes the built cars over the fleet\'s view, draws them right after it, and gives them its dissolve', () => {
  assert.match(engine, /import \{ BuiltCars \} from '\.\/builtCar\.ts'/)
  // Made from the fleet's own view, paint, night and rain mode, and in the scene from boot (empty until a car is dressed).
  assert.ok(engine.includes('const built = new BuiltCars(view, sim.meta.paint, world.night, world.matrixMode.globalState)'))
  assert.ok(engine.includes('world.scene.add(built.group)'))
  before(engine, 'world.scene.add(...view0.meshes', 'world.scene.add(built.group)', 'the fleet is in the scene first')
  // Placed straight after the fleet, from the same poses: the fleet's instance is zeroed in the frame it is replaced in.
  assert.match(flat(engine), /this\.view\.sync\(st\.poses\) this\.built\.sync\(st\.poses\)/)
  assert.equal(count(engine, 'this.built.sync(st.poses)'), 2, 'each frame, and at once when the garage changes')
  assert.match(flat(engine), /this\.view\.flushDissolve\(\) this\.built\.flushDissolve\(fleet\.bodies\.array as Float32Array, fleet\.wheels\.array as Float32Array\)/)
  assert.ok(engine.includes('this.built.dispose()'))
  // The driver's eye sits down with a lowered body.
  assert.ok(engine.includes('t.y = p[o + POSE.y] - this.built.dropOf(driving)'))
})

test('the car the operator takes wears the build kept for its body style, or the one being tried on', () => {
  assert.ok(engine.includes('this.built.dress(ev.index, this.buildFor(kindOf(ev.kind).id))'), 'on taking the wheel')
  const buildFor = between(engine, 'private buildFor(', '\n  }')
  assert.match(buildFor, /this\.tryBuild && this\.tryBuild\.kind === kind \? this\.tryBuild\.build : this\.garage\[kind\] \?\? null/)
  const set = between(engine, '  setGarage(garage: Garage', '\n  }\n')
  assert.ok(set.includes('this.garage = garage') && set.includes('this.tryBuild = trying'))
  // The car at the wheel takes its kind's build over from a car that wore it; a kind nobody drives keeps the car that wears it.
  assert.ok(set.includes('const car = st.driving >= 0 && this.view.kindOf[st.driving] === k ? st.driving : worn'))
  assert.ok(set.includes('if (worn >= 0 && worn !== car) this.built.dress(worn, null)'))
  before(set, 'this.view.sync(st.poses)', 'this.built.sync(st.poses)', 'drawn at once: the fleet first, the built cars over it')
  assert.ok(engine.includes('private garage: Garage = EMPTY_GARAGE'), 'no builds until the host gives them')
})

test('the car at the wheel drives as its kept build is: told to the realm on taking it, on a change of the garage and on leaving a room', () => {
  const send = between(engine, 'private sendCarPerf(kind: number): void {', '\n  }')
  assert.ok(send.includes('if (this.netRoom || this.halted || this.disposed) return'), 'never in a network room: its authority replays the car as it came')
  // The kept build, never the one tried on: a part is driven once it is bought.
  assert.ok(send.includes("this.sim.send({ c: 'carPerf', perf: perfOf(this.garage[id] ?? null, id) })"))
  assert.ok(!send.includes('tryBuild') && !send.includes('buildFor'))
  before(engine, 'this.built.dress(ev.index, this.buildFor(kindOf(ev.kind).id))', 'this.sendCarPerf(ev.kind)', 'dressed, then driven as built')
  const set = between(engine, '  setGarage(garage: Garage', '\n  }\n')
  assert.ok(set.includes('if (st.driving >= 0) this.sendCarPerf(kinds[st.driving])'))
  const letGo = between(engine, 'private netLetGo(why: string): void {', '\n  }\n')
  before(letGo, "this.sim.send({ c: 'room', on: false }, true)", 'this.sendCarPerf(this.sim.meta.kind[this.sim.state.driving])', 'the room is left before the build is given back')
  before(letGo, 'this.netRoom = false', 'this.sendCarPerf(', 'and the page knows it is out')
  assert.equal(count(engine, 'this.sendCarPerf('), 3)
  assert.equal(count(engine, "c: 'carPerf'"), 1, 'one sender')
})

test('B at the wheel asks for the Garage before the shops\' browse is asked; it opens only at the wheel of a car that stands still', () => {
  assert.ok(engine.includes("if (driving >= 0 && input.take('browse')) this.openGarage()"))
  assert.match(flat(engine), /if \(driving >= 0 && input\.take\('browse'\)\) this\.openGarage\(\) if \(input\.take\('browse'\) && !this\.browse\(\)\) this\.openHome\(\)/, 'the press is taken at the wheel before the shops and homes see it')
  const open = between(engine, '  openGarage(): boolean {', '\n  }\n')
  assert.ok(open.includes('if (this.halted || this.disposed || !this.onGarage || this.rig.headset) return false'), 'never halted, gone, without a host or in a headset')
  before(open, "if (!car) { this.toast('Garage', 'Take the wheel of a parked car first.'); return false }", 'this.onGarage()', 'on foot: a toast, no card')
  before(open, "if (!car.stopped) { this.toast('Garage', 'Stop the car first.'); return false }", 'this.onGarage()', 'moving: a toast, no card')
  const car = between(engine, '  garageCar():', '\n  }\n')
  assert.ok(car.includes('if (this.disposed || car < 0) return null'))
  assert.ok(car.includes('stopped: Math.abs(st.poses[car * POSE.stride + POSE.speed]) < GARAGE_ORBIT.stopped'))
  assert.ok(engine.includes('onGarage: (() => void) | null = null'))
})

test('the Garage\'s camera: only at the wheel and out of a headset, ended when the operator leaves the car, the last of the mirror views', () => {
  const show = between(engine, '  setCarShow(on: boolean): boolean {', '\n  }\n')
  assert.ok(show.includes('if (!on) { this.carShow = null; return false }'))
  assert.ok(show.includes('if (this.disposed || car < 0 || this.rig.headset) { this.carShow = null; return false }'))
  assert.ok(engine.includes('if (lot && (driving !== lot.car || this.rig.headset)) this.carShow = null'))
  assert.match(engine, /const mirror = .*\|\| this\.furnishView\(\) \|\| this\.garageEye\(st\.poses\)\n/)
  // It stands where no wall is between it and the car, and rises over the car as a wall brings it in.
  const reach = between(engine, '  private garageReach(', '\n  }\n')
  assert.ok(reach.includes('if (wallsBetween(walls, from, to, 1) === 0) { clear = d; break }'))
  assert.ok(reach.includes('garageLift(lot.lift, d, reach)'))
  assert.ok(engine.includes('const garageLift = (lift: number, radius: number, reach: number): number => Math.max(lift, Math.sqrt(Math.max(0, (GARAGE_ORBIT.keep * reach) ** 2 - radius * radius)))'))
  // Where the room the card leaves is too narrow for a car's length (a phone held upright), it stands farther out, in
  // the distance it tries and in the height it keeps alike; and it starts above the heads of the people walking past.
  const fit = between(engine, '  private garageFit(): number {', '\n  }\n')
  assert.ok(fit.includes('const across = Math.tan((cam.fov * Math.PI) / 360) * cam.aspect * (1 - Math.abs(this.garageFrame.x))'))
  assert.ok(fit.includes('return Math.min(GARAGE_ORBIT.fit[1], Math.max(1, GARAGE_ORBIT.fit[0] / Math.max(1e-3, across)))'))
  assert.ok(reach.includes('const reach = kindOf(this.sim.meta.kind[lot.car]).scale[0] * this.garageFit()'))
  assert.ok(between(engine, '  private garageEye(', '\n  }\n').includes('garageLift(lot.lift, lot.radius, kindOf(this.sim.meta.kind[lot.car]).scale[0] * this.garageFit())'))
  const orbit = /const GARAGE_ORBIT = Object\.freeze\(\{ radii: Object\.freeze\(\[([\d., ]+)\]\).* start: ([\d.]+),.* fit: Object\.freeze\(\[([\d.]+), ([\d.]+)\]\) \}\)/.exec(engine)
  assert.ok(orbit, 'the orbit\'s numbers are read')
  const farthest = Number(orbit[1].split(',')[0]), start = Number(orbit[2]), least = Number(orbit[3]), most = Number(orbit[4])
  // The eye starts over a tall person's head: the car's centre stands about 0.56 m off the road.
  assert.ok(0.56 + start > 2.1, `the eye starts ${0.56 + start} m up`)
  // A desktop's room (a 62 degree view, 16:9, the card on the right third) needs no more distance; a phone held upright
  // (9:19.5, the whole width) stands out by enough that half a car's length, 2.4 m and a tenth, fits half the picture.
  const tan = Math.tan((62 * Math.PI) / 360)
  const out = (aspect: number, room: number) => Math.min(most, Math.max(1, least / (tan * aspect * room)))
  assert.equal(out(16 / 9, 0.6), 1)
  const phone = out(9 / 19.5, 1)
  assert.ok(phone > 1.3 && phone <= most, `a phone held upright stands out by ${phone}`)
  assert.ok(farthest * phone * tan * (9 / 19.5) >= 2.4 * 1.1 - 1e-9, 'a car\'s length fits the phone\'s width')
  const frame = between(engine, '  frameCarShow(x: number, y: number): void {', '\n  }\n')
  assert.ok(frame.includes('Math.min(0.6, Math.max(-0.6, x))') && frame.includes('Math.min(0.6, Math.max(-0.6, y))'), 'the car never leaves the picture')
  const turn = between(engine, '  turnCarShow(turn: number, lift = 0): void {', '\n  }\n')
  assert.ok(turn.includes('if (!lot || !Number.isFinite(turn) || !Number.isFinite(lift)) return'))
  assert.ok(turn.includes('lot.idle = 0'), 'its own turn rests after a hand turned it')
})

test('the snapshot says what the card and the HUD need of the car at the wheel', () => {
  assert.ok(engine.includes('...(st.driving >= 0 && { car: { index: st.driving, kind: kindOf(this.sim.meta.kind[st.driving]).id, built: this.built.buildOf(st.driving) !== null, stopped: Math.abs(speedKmh) < GARAGE_ORBIT.stopped * 3.6, showroom: this.carShow !== null } }),'))
  assert.ok(read('../05_Observe_Environment/telemetry.ts').includes('car?: { index: number; kind: string; built: boolean; stopped: boolean; showroom: boolean }'))
})

test('App keeps the garage, hands it and the try-on to the engine, and holds the game\'s input under the card', () => {
  assert.ok(app.includes('const [garage, setGarage] = useState<Garage>(loadGarage)'), 'loaded once')
  const keep = between(app, 'const keepBuild = useCallback(', '}, [])')
  before(keep, 'garageRef.current = next', 'saveGarage(next)', 'kept, then saved')
  assert.ok(keep.includes('const next = withGarageBuild(garageRef.current, kind, build)') && keep.includes('setGarage(next)'))
  assert.ok(app.includes('useEffect(() => { if (engine) engine.onGarage = openGarage }, [engine, openGarage])'))
  assert.ok(app.includes('useEffect(() => { engine?.setGarage(garage, garageOpen ? garageTry : null) }, [engine, garage, garageTry, garageOpen])'), 'a try-on is worn only while the card is open')
  const open = between(app, 'const openGarage = useCallback(', '}, [])')
  assert.ok(open.includes('if (termOpenRef.current) return'), 'never over the console')
  assert.ok(open.includes('setLookOpen(false); setStoreOpen(null); setTrying(null); setHomeOpen(null); setGarageOpen(true)'), 'one card at a time')
  assert.ok(app.includes('const closeGarage = useCallback(() => { setGarageOpen(false); setGarageTry(null) }, [])'), 'closing takes the try-on off')
  assert.ok(app.includes('useEffect(() => { if (lookOpen || storeOpen !== null || homeOpen !== null || termOpen || sloaneOpen) closeGarage() }, [lookOpen, storeOpen, homeOpen, termOpen, sloaneOpen, closeGarage])'))
  // The card's own effect: the input held, the camera circling, once per change of the card.
  const held = between(app, 'garageOpenRef.current = garageOpen', '}, [garageOpen, engine])')
  assert.ok(held.includes('engine?.input.suspend(garageOpen || lookOpenRef.current || storeOpenRef.current !== null || homeOpenRef.current !== null || termOpenRef.current)'))
  assert.ok(held.includes('engine?.setCarShow(garageOpen)'))
  // On foot or in a headset the card is put away.
  assert.ok(app.includes("const garageGone = hud !== null && (hud.customer.car === undefined || hud.supplier.xr.state === 'vr' || hud.supplier.xr.state === 'ar')"))
  // Not on the HUD's word alone where it only says "no car": its picture can trail the wheel, so the engine is asked too.
  assert.ok(app.includes("const garageLeft = hud !== null && garageGone && (hud.supplier.xr.state === 'vr' || hud.supplier.xr.state === 'ar' || !engine?.garageCar())"))
  assert.ok(app.includes('useEffect(() => { if (garageOpen && garageLeft) closeGarage() }, [garageOpen, garageLeft, closeGarage])'))
  // The card itself, under the boot veil, the console and the lock as the other cards are.
  const card = between(app, '<GarageCard', '/>')
  assert.ok(card.includes('visible={garageOpen && veilDone && !termOpen && locked === null}'))
  for (const prop of ['purse={keeper.purse}', 'garage={garage}', 'onTry={tryBuild}', 'onKeep={keepBuild}', 'onTurn={turnGarage}', 'onFrame={frameGarage}', 'padFrom={playerOnePad}', 'onClose={closeGarage}']) assert.ok(card.includes(prop), prop)
  // No touch controls under it.
  const touch = between(app, '{!garageOpen && (', '<TouchControls')
  assert.ok(touch.includes('{engine && hud && !termOpen && homeOpen === null && ('), 'the home card\'s own rule is kept inside it')
})

test('while the Garage is open the HUD\'s panels and Sloane\'s chip step aside: the room the card leaves is the car\'s', () => {
  assert.ok(app.includes('<Hud s={hud} adapter={adapter} visible={hudVisible && !garageOpen} terminalOpen={termOpen}'))
  // Sloane stays mounted (her card's own condition is other tests' to pin): the box round her is none of the layout
  // while she shows and nothing at all under the Garage's card.
  assert.match(app, /\{hud && \(\n\s*<div className=\{garageOpen \? 'hidden' : 'contents'\} data-sloane-room=\{garageOpen \? 'garage' : undefined\}>\n\s*<Concierge\n/)
  assert.match(between(app, '<Concierge\n', '<TalkPanel\n'), /^[^]*?\/>\n\s*<\/div>\n\s*\)\}\n/)
  // What outlives the H key outlives the Garage too: the captions and the microphone's badge are not behind `visible`.
  const hud = read('./Hud.tsx')
  assert.ok(hud.includes('const micShown = voice && (micOpen || (visible && (!compact || micNeeded)))'))
})

test('the console\'s car command works on the same builds, through the one purse', () => {
  const bridge = between(app, 'car: createCarConsole({', '}),')
  assert.ok(bridge.includes('atWheel: () => e.garageCar()?.kind ?? null'))
  assert.ok(bridge.includes('build: (kind) => garageRef.current[kind] ?? STOCK'))
  assert.ok(bridge.includes('keep: (kind, build) => keepBuildRef.current(kind, build)'))
  assert.ok(bridge.includes('purse: keeper.purse'))
  const commands = read('./terminal/commands.ts')
  assert.match(commands, /\{ name: 'car', usage: 'car \[show \[<body style>\]\|style <body style\|auto>\|parts \[<slot>\]\|<slot> <n\|name>\|buy \[<slot> <n\|name>\]\|preset <name>\|code <code>\|random \[<seed>\]\|reset\]'/)
  before(commands, "{ name: 'look',", "{ name: 'car',", 'listed after the look, with the things an operator owns')
  // It earns as the look does: for a change, not for a read (progress.ts).
  const progress = read('./progress.ts')
  assert.ok(progress.includes("case 'car': return any && head !== 'show' && head !== 'parts' && head !== 'style' ? COMMERCE : -1"))
})

test('the HUD shows the way in only at the wheel of a stopped car; the Menu has the item only at the wheel', () => {
  assert.ok(hud.includes('const garageChip = car && car.stopped && !car.showroom && !terminalOpen && ('))
  const chip = between(hud, 'const garageChip =', '</button>')
  assert.ok(chip.includes('onClick={() => onGarage?.()}') && chip.includes('data-hint="garage"') && chip.includes('<span>Garage</span>'))
  assert.equal(count(hud, '{garageChip}'), 2, 'in both layouts')
  assert.ok(app.includes("onGarage: hud.input.mode === 'vehicle' ? askGarage : undefined,"))
  assert.ok(app.includes('const askGarage = useCallback(() => { engineRef.current?.openGarage() }, [])'), 'the chip and the Menu ask the engine, which checks')
  assert.match(app, /onBrowse=\{openStore\} onGarage=\{askGarage\}/)
  const menu = read('../04_Connect_Hardware/menuItems.ts')
  assert.ok(menu.includes("...(host.onGarage ? [{ id: 'garage', label: tr('menu.garage'), run: host.onGarage }] : []),"))
  assert.ok(read('../04_Connect_Hardware/TouchControls.tsx').includes('onGarage?: () => void'))
})
