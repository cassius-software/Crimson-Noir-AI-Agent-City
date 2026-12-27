// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the evidence for the first walk: seventeen steps in seven chapters in a fixed order,
 * each finished only by the reading or event that means it was done (a turn of the head and three metres; running on
 * foot; a new ping; a goal, the microphone or the captions; the clock turned by its controls; a car entered; 25 metres
 * driven; the Garage's card put away; out of the car; a room entered; a shop's card, a home's card, the wardrobe put
 * away; rain mode, the HUD and ghost view each turned and turned back; the console open on the last step, which passes
 * the walk), nothing skipping a step before the console (the exit program opens the city on the last step only), a
 * step done early kept and said aside, the console opened early answered once, a step the map or the device cannot
 * offer passed over (and the card's count with it), progress kept step by step for a reload, Sloane's line at every
 * start, a hand lent after assistMs, one hint per step after hintMs, one offer to do it after stuckMs (and the button
 * made to stand out), never before the cooldown, and every spoken line plain, true to the city, admissible under the
 * conduct screen and never calling the walk a lesson.
 * What breaks if it is removed? A walk that skips a step, ticks one that was not done, nags, leaves a stalled visitor
 * alone, holds one on a step that cannot be done, forgets their progress or ends before the console would ship
 * unnoticed.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { screen } from '../02_Define_The_Rules/conduct.ts'
import { CHAPTERS, FirstWalk, PROGRAM, STAGES, SWARM_ROLE, SWARM_SIZE, WALK, askFor, assistControlsOf, assistLine, assistTargetOf, available, cardFor, chapterOf, eli5Of, FIVE_WS, fiveWsOf, hintFor, inWords, LEAVABLE, lineOf, passedBanner, passedLine, stepsOf, stuckFor, type FirstWalkOptions, type Stage, type WalkReading } from './firstWalk.ts'

const S = 1000
const KEYS: FirstWalkOptions = { family: 'keyboard', words: { move: 'W A S D', look: 'Mouse', interact: 'E', console: '~', run: 'Shift', ping: 'Q', throttle: 'W', brake: 'S' }, city: { fleet: true, rooms: true } }
const PAD: FirstWalkOptions = { family: 'pad', words: { move: 'L', look: 'R', interact: 'A', console: 'Menu', run: 'LS', ping: 'RB', throttle: 'RT', brake: 'LT' }, city: { fleet: true, rooms: true } }
const TOUCH: FirstWalkOptions = { family: 'touch', words: { move: 'Stick', look: 'Drag', interact: 'Enter car', console: 'Menu', run: 'Run', ping: 'Ping', throttle: 'Stick ▲', brake: 'Brake' }, city: { fleet: true, rooms: true } }
/** The same devices on a map with shops and homes for sale (the city's, Lakefront Metro's). */
const everything = (o: FirstWalkOptions): FirstWalkOptions => ({ ...o, city: { ...o.city, stores: true, homes: true } })
/** A step's five W's as the card shows them, one after another. */
const said = (ws: readonly { w: string; answer: string }[]): string => ws.map((w) => `${w.w}? ${w.answer}`).join(' ')
const still = (over: Partial<WalkReading> = {}): WalkReading => ({ x: 0, z: 0, yaw: 0, travelled: 0, driving: false, inside: false, consoleOpen: false, running: false, ping: 0, turns: 0, driven: 0, rain: false, hud: true, ghost: false, ...over })

/** A walk started at 0 with a first reading taken. */
function begun(o: FirstWalkOptions = KEYS): FirstWalk {
  const w = new FirstWalk(o)
  w.start(0)
  w.read(still(), 0)
  return w
}

/** Every step but the console, as `done` takes it: a walk on its last step. */
const ALL_BUT_CONSOLE: readonly Stage[] = STAGES.filter((s) => s !== 'console')
/** Every step before `s`. */
const before = (s: Stage): readonly Stage[] => STAGES.slice(0, STAGES.indexOf(s))

/**
 * Does step `s` the way a visitor does, on walk `w` whose last reading is `r`, at `t`: the reading or event that means
 * it was done. Returns the new reading.
 */
function doStep(w: FirstWalk, s: Stage, r: WalkReading, t: number): WalkReading {
  const read = (over: Partial<WalkReading>): WalkReading => { const n = { ...r, ...over }; w.read(n, t); r = n; return n }
  switch (s) {
    case 'move': read({ yaw: r.yaw + 0.5 }); return read({ travelled: r.travelled + 3.2 })
    case 'run': return read({ running: true, travelled: r.travelled + 5 })
    case 'ping': return read({ running: false, ping: (r.ping ?? 0) + 1 })
    case 'voice': w.note('goal', t); return r
    case 'clock': return read({ turns: (r.turns ?? 0) + 1 })
    case 'fleet': return read({ driving: true })
    case 'drive': return read({ driven: (r.driven ?? 0) + 30 })
    case 'garage': w.note('garage', t); return r
    case 'out': return read({ driving: false })
    case 'work': read({ inside: true }); return read({ inside: false })
    case 'shop': w.note('store', t); return r
    case 'home': w.note('home', t); return r
    case 'style': w.note('wardrobe', t); return r
    case 'rain': read({ rain: true }); return read({ rain: false })
    case 'hud': read({ hud: false }); return read({ hud: true })
    case 'ghost': read({ ghost: true }); return read({ ghost: false })
    case 'console': return read({ consoleOpen: true })
  }
}

test('seventeen steps in seven chapters, in order', () => {
  assert.deepEqual([...STAGES], ['move', 'run', 'ping', 'voice', 'clock', 'fleet', 'drive', 'garage', 'out', 'work', 'shop', 'home', 'style', 'rain', 'hud', 'ghost', 'console'])
  assert.deepEqual(CHAPTERS.map(([c, s]) => [c, [...s]]), [
    ['foot', ['move', 'run', 'ping']], ['sloane', ['voice', 'clock']], ['cars', ['fleet', 'drive', 'garage', 'out']],
    ['places', ['work', 'shop', 'home']], ['you', ['style']], ['views', ['rain', 'hud', 'ghost']], ['console', ['console']],
  ])
  for (const s of STAGES) assert.ok(CHAPTERS.find(([c]) => c === chapterOf(s))![1].includes(s), s)
  assert.equal(STAGES.at(-1), 'console', 'the console is last: the walk ends there')
  assert.ok(Object.isFrozen(STAGES) && Object.isFrozen(CHAPTERS) && CHAPTERS.every(([, s]) => Object.isFrozen(s)))
})

test('every step in order, each finished by its own reading or event; Sloane speaks at every start; the console on the last one passes the walk', () => {
  for (const o of [everything(KEYS), everything(PAD), everything(TOUCH)]) {
    const w = begun(o)
    let r = still(), t = 0
    const first = w.tick(0)
    assert.ok(first && first.kind === 'ask' && first.stage === 'move' && first.id === 1, 'the first step is said at once')
    assert.equal(w.tick(0.5 * S), null, 'and only once')
    for (const s of STAGES) {
      assert.equal(w.stage, s, `${o.family}: on ${s}`)
      assert.equal(w.card.stage, s)
      assert.equal(w.card.index, STAGES.indexOf(s) + 1)
      assert.equal(w.card.count, STAGES.length)
      t += S
      r = doStep(w, s, r, t)
      const b = w.tick(t)
      if (s === 'console') {
        assert.ok(b && b.kind === 'passed' && b.stage === 'console', 'passed when the console opens')
        assert.equal(b.text, passedLine())
      } else {
        const next = STAGES[STAGES.indexOf(s) + 1]!
        assert.ok(b && b.kind === 'ask' && b.stage === next, `${o.family}: ${s} done, ${next} said (${b?.kind} ${b?.stage})`)
        assert.equal(b.text, askFor(next, o).text)
      }
      assert.ok(w.did.has(s) || s === 'console', `${s} kept as done by the visitor`)
    }
    assert.equal(w.passed, true)
    assert.equal(w.tick(t + 1000 * S), null, 'nothing more, ever')
    for (const s of STAGES) assert.ok(w.done.has(s), `${s} counts as done once passed`)
  }
})

test('half a step is not a step: a turn without the walk, the view turned on but not back, the car standing still, a press with nothing changed', () => {
  const a = begun()
  a.read(still({ yaw: 0.5 }), 1 * S)
  a.read(still({ yaw: 0.9 }), 2 * S)
  assert.equal(a.stage, 'move', 'a turn of the head alone')
  const b = begun()
  b.read(still({ travelled: 3.2 }), 1 * S)
  assert.equal(b.stage, 'move', 'three metres alone')
  b.read(still({ travelled: 3.2, yaw: 0.5 }), 2 * S)
  assert.equal(b.stage, 'run', 'both, one after the other')
  const w = begun(everything(KEYS))
  w.read(still({ yaw: 0.5, travelled: 3.2 }), 3 * S)
  assert.equal(w.stage, 'run')
  w.read(still({ yaw: 0.5, travelled: 3.2, running: true, driving: true }), 4 * S)
  assert.equal(w.done.has('run'), false, 'the run control at the wheel is not running')
  // The views: on alone is half; off again is the step.
  const v = new FirstWalk({ ...everything(KEYS), done: before('rain') })
  v.start(0)
  v.read(still(), 0)
  v.read(still({ rain: true }), 1 * S)
  assert.equal(v.stage, 'rain')
  v.read(still({ rain: true }), 5 * S)
  assert.equal(v.stage, 'rain', 'still on: the way back is still to learn')
  v.read(still({ rain: false }), 6 * S)
  assert.equal(v.stage, 'hud')
  v.read(still({ hud: true }), 7 * S)
  assert.equal(v.stage, 'hud', 'a HUD that shows was never hidden')
  v.read(still({ hud: false }), 8 * S)
  v.read(still({ hud: true }), 9 * S)
  assert.equal(v.stage, 'ghost')
  v.read(still({ ghost: false }), 10 * S)
  assert.equal(v.stage, 'ghost', 'off without having been on is nothing')
  // Driving: less than the distance is not enough, and it counts from the first reading.
  const d = new FirstWalk({ ...KEYS, done: before('drive') })
  d.start(0)
  d.read(still({ driving: true, driven: 100 }), 0)
  d.read(still({ driving: true, driven: 124 }), 1 * S)
  assert.equal(d.stage, 'drive', `${WALK.driveMetres} m from where the walk began: 24 is short`)
  d.read(still({ driving: true, driven: 125 }), 2 * S)
  assert.equal(d.stage, 'garage')
  // A ping or a clock turn already standing at the first reading is not one made now.
  const p = new FirstWalk({ ...KEYS, done: before('ping') })
  p.start(0)
  p.read(still({ ping: 7, turns: 3 }), 0)
  p.read(still({ ping: 7, turns: 3 }), 1 * S)
  assert.equal(p.stage, 'ping')
  p.read(still({ ping: 0, turns: 3 }), 2 * S)
  assert.equal(p.stage, 'ping', 'the pings faded: nothing new')
  p.read(still({ ping: 8, turns: 3 }), 3 * S)
  assert.equal(p.stage, 'voice')
  p.note('goal', 4 * S)
  assert.equal(p.stage, 'clock')
  p.read(still({ ping: 8, turns: 4 }), 5 * S)
  assert.equal(p.stage, 'fleet')
  // Out of the car is out of a car: at the wheel on the step, getting out is the step.
  const o = new FirstWalk({ ...KEYS, done: before('out') })
  o.start(0)
  o.read(still({ driving: true }), 0)
  o.read(still({ driving: true }), 1 * S)
  assert.equal(o.stage, 'out')
  o.read(still({ driving: false }), 3 * S)
  assert.equal(o.stage, 'work')
  // A reload on that step finds the visitor on foot: already out, and Sloane goes on to the next.
  const r = new FirstWalk({ ...KEYS, done: before('out') })
  r.start(0)
  r.read(still(), 0)
  assert.equal(r.stage, 'work')
  assert.equal(r.tick(0)?.stage, 'work')
  // The Garage's card put away by leaving the wheel (the reading first, then the card's close): out is done on the way.
  const g = new FirstWalk({ ...KEYS, done: before('garage') })
  g.start(0)
  g.read(still({ driving: true }), 0)
  g.read(still({ driving: false }), 1 * S)
  g.note('garage', 1 * S)
  assert.equal(g.stage, 'work')
  // And the other order: the card's close first, already on foot.
  const h = new FirstWalk({ ...KEYS, done: before('garage') })
  h.start(0)
  h.read(still({ driving: false }), 0)
  h.note('garage', 1 * S)
  assert.equal(h.stage, 'work')
})

test('the console reported open (the event, not the reading) on the last step passes too; opened on any earlier step it passes nothing, and Sloane says why, once', () => {
  const w = new FirstWalk({ ...KEYS, done: ALL_BUT_CONSOLE })
  w.start(0)
  w.read(still(), 0)
  assert.equal(w.stage, 'console')
  w.note('console', 1 * S)
  assert.equal(w.passed, true)
  // Early: the console opens on the first step, and the walk carries on where it was.
  const v = begun()
  v.tick(0)
  v.note('console', 1 * S)
  v.read(still({ consoleOpen: true }), 1 * S)
  assert.equal(v.passed, false)
  assert.equal(v.stage, 'move')
  const aside = v.tick(1 * S)
  assert.ok(aside && aside.kind === 'aside' && aside.why === 'console' && aside.stage === 'move', 'said once, by the event or the reading')
  assert.match(aside.text, /^That’s the console, the last stop of this walk\. Esc puts it away for now; let’s finish “Look and walk” first\.$/)
  v.read(still({ consoleOpen: true }), 2 * S)
  assert.equal(v.tick(2 * S), null, 'not again while it stays open')
  v.read(still(), 30 * S)
  v.read(still({ consoleOpen: true }), 31 * S)
  assert.equal(v.tick(31 * S)?.why, 'console', 'closed and opened again: said again')
  const t = begun(TOUCH)
  t.tick(0)
  t.note('console', 1 * S)
  assert.match(t.tick(1 * S)!.text, /Close puts it away for now; let’s finish/)
})

test('arriving at the last step with the console already open is reaching it: passed at once, by a reading or by the event that finished the step before', () => {
  const w = new FirstWalk({ ...KEYS, done: before('ghost') })
  w.start(0)
  w.read(still({ ghost: true }), 0)
  w.tick(0)
  w.read(still({ ghost: true, consoleOpen: true }), 1 * S)
  assert.equal(w.stage, 'ghost')
  assert.equal(w.passed, false)
  w.read(still({ ghost: false, consoleOpen: true }), 2 * S)
  assert.equal(w.passed, true)
  const after = [w.tick(2 * S), w.tick(3 * S)]
  assert.ok(after.some((b) => b?.kind === 'passed'), 'no ask for a step already reached')
  assert.ok(!after.some((b) => b?.kind === 'ask'))
  // The other order: the step finished by an event, then the reading with the console open.
  const v = new FirstWalk({ ...KEYS, city: { ...KEYS.city, rain: false, ghost: false }, done: before('style') })
  v.start(0)
  v.read(still(), 0)
  v.read(still({ hud: false }), 0.5 * S)
  v.note('wardrobe', 1 * S)
  v.read(still({ hud: true }), 1.1 * S)
  assert.equal(v.stage, 'console')
  v.read(still({ consoleOpen: true }), 1.2 * S)
  assert.equal(v.passed, true)
  // A first reading with the console open on the last step passes too (a reload with the console open).
  const u = new FirstWalk({ ...KEYS, done: ALL_BUT_CONSOLE })
  u.start(0)
  u.read(still({ consoleOpen: true }), 0)
  assert.equal(u.passed, true)
})

test('nothing skips a step: the exit program\'s unlock opens the city on the last step only; the seal and swarm doors are remembered whenever they are reported', () => {
  const w = begun()
  w.tick(0)
  w.note('seal', 1 * S)
  assert.equal(w.exam.seal, true)
  w.note('swarm', 2 * S)
  assert.deepEqual(w.exam, { seal: true, swarm: true })
  w.note('unlock', 3 * S)
  assert.equal(w.passed, false, 'not from the first step')
  assert.equal(w.stage, 'move')
  for (const s of ALL_BUT_CONSOLE) {
    const v = new FirstWalk({ ...everything(KEYS), done: before(s) })
    v.start(0)
    v.read(still({ driving: s === 'out' }), 0)
    v.note('unlock', 1 * S)
    assert.equal(v.passed, false, `not from ${s}`)
    assert.equal(v.stage, s)
  }
  const last = new FirstWalk({ ...KEYS, done: ALL_BUT_CONSOLE })
  last.start(0)
  last.read(still(), 0)
  last.note('unlock', 1 * S)
  assert.equal(last.passed, true, 'on the last step it opens the city')
  last.tick(1 * S)
  last.note('unlock', 2 * S)
  assert.equal(last.tick(2 * S), null, 'passed once')
})

test('a later step done early is kept, its turn passed by, and Sloane says so aside (spaced, and never over a step\'s own line)', () => {
  const w = begun()
  w.tick(0)
  // Into a car while still on the first step: the car is kept, the card still says look and walk.
  w.read(still({ driving: true }), 1 * S)
  assert.equal(w.stage, 'move')
  assert.ok(w.done.has('fleet') && w.did.has('fleet'))
  const a = w.tick(1 * S)
  assert.ok(a && a.kind === 'aside' && a.why === 'early' && a.stage === 'fleet')
  assert.equal(a.text, 'Ahead of me: that’s “The parked fleet” done too.')
  // A second early step within asideMs is kept without a word; after it, said.
  w.read(still({ driving: true, driven: 40 }), 2 * S)
  assert.ok(w.done.has('drive'))
  assert.equal(w.tick(2 * S), null, 'spaced')
  w.read(still({ driving: false, driven: 40 }), 1 * S + WALK.asideMs)
  assert.equal(w.tick(1 * S + WALK.asideMs)?.stage, 'out')
  // The step on the card done along with a later one: the card's next line wins.
  const t = 20 * S
  w.read(still({ yaw: 1, travelled: 5, running: true }), t)
  assert.equal(w.stage, 'ping', 'move and run done together')
  const b = w.tick(t)
  assert.ok(b && b.kind === 'ask' && b.stage === 'ping')
  // Their turns pass by.
  w.read(still({ yaw: 1, travelled: 5, ping: 1 }), 21 * S)
  w.note('goal', 22 * S)
  w.read(still({ yaw: 1, travelled: 5, ping: 1, turns: 1 }), 23 * S)
  assert.equal(w.stage, 'garage', 'the car, the drive: done early')
  // The wardrobe put away during an earlier step counts the same way.
  const v = begun()
  v.note('wardrobe', 1 * S)
  assert.ok(v.done.has('style'))
  assert.equal(v.stage, 'move')
})

test('a step the map or the device cannot offer is passed over, and not counted on the card; the console never is', () => {
  const w = new FirstWalk({ ...KEYS, city: { fleet: false, rooms: false, wardrobe: false, rain: false, ghost: false }, done: ['console'] })
  for (const s of ['fleet', 'drive', 'garage', 'out', 'work', 'shop', 'home', 'style', 'rain', 'ghost'] as const) assert.ok(w.done.has(s), s)
  assert.equal(w.done.has('console'), false, 'done may not name the console')
  assert.equal(w.did.size, 0, 'passed over is not done by the visitor')
  assert.deepEqual([...w.steps], ['move', 'run', 'ping', 'voice', 'clock', 'hud', 'console'])
  w.start(0)
  w.read(still(), 0)
  assert.deepEqual([w.card.index, w.card.count], [1, 7])
  doStep(w, 'move', still(), 1 * S)
  w.read(still({ yaw: 0.5, travelled: 9, running: true, ping: 1, turns: 1 }), 2 * S)
  w.note('goal', 2 * S)
  assert.equal(w.stage, 'hud')
  assert.deepEqual([w.card.index, w.card.count], [6, 7])
  w.read(still({ hud: false }), 3 * S)
  w.read(still({ hud: true }), 4 * S)
  assert.equal(w.stage, 'console')
  const city = { fleet: true, rooms: true }
  assert.equal(available('fleet', { fleet: false, rooms: true }), false)
  assert.equal(available('drive', { fleet: false, rooms: true }), false)
  assert.equal(available('garage', city), true, 'a page that does not say has the Garage')
  assert.equal(available('garage', { ...city, garage: false }), false, 'a headset has no Garage')
  assert.equal(available('work', { fleet: true, rooms: false }), false)
  assert.equal(available('shop', city), false, 'a page that does not say has no shops')
  assert.equal(available('shop', { ...city, stores: true }), true)
  assert.equal(available('home', { ...city, homes: true }), true)
  assert.equal(available('style', { ...city, wardrobe: false }), false)
  assert.equal(available('style', { ...city, wardrobe: false, stores: true, homes: true }), false, 'the shops and homes are steps of their own now')
  assert.equal(available('style', city), true, 'a page that does not say has the wardrobe card')
  assert.equal(available('ghost', { ...city, ghost: false }), false)
  assert.equal(available('rain', { ...city, rain: false }), false)
  for (const s of ['move', 'run', 'ping', 'voice', 'clock', 'hud', 'console'] as const) assert.equal(available(s, { fleet: false, rooms: false, wardrobe: false, rain: false, ghost: false, garage: false }), true, s)
  assert.deepEqual([...stepsOf(everything(KEYS).city)], [...STAGES])
  assert.equal(stepsOf(KEYS.city).length, STAGES.length - 2, 'no shops and no homes')
})

test('a step the page finds it cannot show after all is passed over on the spot, and the next one said; never the console', () => {
  const w = new FirstWalk({ ...KEYS, done: before('ghost') })
  w.start(0)
  w.read(still(), 0)
  w.tick(0)
  assert.equal(w.card.count, STAGES.length - 2)
  w.passOver('ghost', 1 * S)
  assert.equal(w.stage, 'console')
  assert.equal(w.did.has('ghost'), false)
  assert.equal(w.card.count, STAGES.length - 3, 'no longer counted')
  const next = w.tick(1 * S)!
  assert.equal(next.stage, 'console')
  assert.equal(next.kind, 'ask')
  assert.deepEqual(next.over, { stage: 'ghost', asked: false })
  assert.equal(next.text, `“Ghost view” doesn’t work on this device, so I’ve left it out. ${askFor('console', KEYS).text}`, 'the next line says why the step went, then what to do')
  assert.deepEqual(next.keep, askFor('console', KEYS).keep)
  assert.equal(lineOf(next, w.options), next.text, 'said again the same way on the card')
  w.passOver('console', 2 * S)
  assert.equal(w.stage, 'console')
  assert.equal(w.passed, false, 'the console is never passed over')
})

test('only the step on the card is said to be left out, once, and the get-out step found done on foot carries the word on', () => {
  // A step left out that is not the one on the card: nothing said, and the next step's line is plain.
  const a = new FirstWalk({ ...everything(KEYS), done: before('rain') })
  a.start(0)
  a.read(still(), 0)
  a.tick(0)
  a.passOver('ghost', 1 * S)
  assert.equal(a.tick(1 * S), null, 'nothing to say about a step still ahead')
  let r = still()
  r = doStep(a, 'rain', r, 2 * S)
  const rainNext = a.tick(2 * S)!
  assert.equal(rainNext.stage, 'hud')
  assert.equal(rainNext.over, null)
  assert.equal(rainNext.text, askFor('hud', everything(KEYS)).text)
  // The Garage left out at the wheel's step with the visitor already on foot: the get-out step is done at once, and
  // the workplace's line carries the word.
  const b = new FirstWalk({ ...everything(KEYS), done: before('garage') })
  b.start(0)
  b.read(still(), 0)
  b.tick(0)
  b.passOver('garage', 1 * S)
  assert.equal(b.stage, 'work')
  const work = b.tick(1 * S)!
  assert.deepEqual(work.over, { stage: 'garage', asked: false })
  assert.match(work.text, /^“The Garage” doesn’t work on this device, so I’ve left it out\. /)
  // A hint later on the same step is plain again.
  assert.equal(b.tick(1 * S + WALK.hintMs)?.over ?? null, null)
})

test('rain mode and ghost view can be passed by choice, said as asked, kept for a reload; no other step can', () => {
  const o = everything(KEYS)
  assert.deepEqual([...LEAVABLE], ['rain', 'ghost'])
  const w = new FirstWalk({ ...o, done: before('rain') })
  w.start(0)
  w.read(still(), 0)
  w.tick(0)
  w.leave('hud', 1 * S)
  assert.equal(w.stage, 'rain', 'a step without moving lights is never passed this way')
  w.leave('ghost', 1 * S)
  assert.equal(w.done.has('ghost'), false, 'nor one still ahead')
  w.leave('rain', 2 * S)
  assert.equal(w.stage, 'hud')
  assert.deepEqual([...w.left], ['rain'])
  assert.equal(w.did.has('rain'), false, 'passed, not done')
  assert.equal(w.steps.includes('rain'), false, 'no longer counted')
  const next = w.tick(2 * S)!
  assert.deepEqual(next.over, { stage: 'rain', asked: true })
  assert.equal(next.text, `Passed “Rain mode”, as you asked. ${askFor('hud', o).text}`)
  assert.equal(lineOf(next, w.options), next.text)
  // A reload keeps the choice: the step is not asked again, and only steps of moving lights are taken back.
  const again = new FirstWalk({ ...o, done: [...w.did], left: [...w.left, 'hud', 'console', 'nonsense'] })
  assert.equal(again.stage, 'hud')
  assert.deepEqual([...again.left], ['rain'])
  // The device asks for less motion: the page leaves both out from the start, and nothing is said about them.
  const calm = new FirstWalk({ ...o, city: { ...o.city, rain: false, ghost: false }, done: before('rain') })
  calm.start(0)
  assert.equal(calm.stage, 'hud')
  assert.equal(calm.tick(0)?.over, null)
  assert.equal(calm.steps.includes('rain') || calm.steps.includes('ghost'), false)
})

test('progress is kept step by step: a reload carries on where it was; passed-over and unknown steps are not restored, the console never', () => {
  const w = begun(everything(KEYS))
  let r = still()
  for (const [i, s] of ['move', 'run', 'ping', 'voice'].entries()) r = doStep(w, s as Stage, r, (i + 1) * S)
  assert.deepEqual([...w.did], ['move', 'run', 'ping', 'voice'])
  const again = new FirstWalk({ ...everything(KEYS), done: [...w.did, 'console', 'unheard-of', 'toString'] })
  assert.equal(again.stage, 'clock')
  assert.deepEqual([...again.did], ['move', 'run', 'ping', 'voice'])
  again.start(0)
  assert.equal(again.tick(0)?.stage, 'clock', 'Sloane picks up with the step the visitor is on')
  // A map without cars: the car steps are passed over, not kept; on a map with cars they are asked again.
  const noCars = new FirstWalk({ ...KEYS, city: { fleet: false, rooms: true } })
  assert.equal(noCars.did.has('fleet'), false)
})

test('the stall ladder: a hand at assistMs, one hint at hintMs, one offer at stuckMs (the button stands out from then), never before the cooldown; progress on the step restarts it', () => {
  const w = begun()
  w.tick(0)
  w.tick(7.9 * S)
  assert.equal(w.assisting, false, 'patient for eight seconds')
  w.tick(8 * S)
  assert.equal(w.assisting, true)
  for (let t = 9; t < 20; t++) assert.equal(w.tick(t * S), null, `patient at ${t}s`)
  const hint = w.tick(20 * S)
  assert.ok(hint && hint.kind === 'hint' && hint.stage === 'move')
  assert.match(hint.text, /drag/)
  for (let t = 21; t < 45; t++) assert.equal(w.tick(t * S), null, `no offer yet at ${t}s`)
  assert.equal(w.offering, false)
  const stuck = w.tick(45 * S)
  assert.ok(stuck && stuck.kind === 'stuck' && stuck.stage === 'move')
  assert.equal(stuck.text, 'No rush. If this one is fiddly, use “Walk for me” on this card and I’ll do it for you, so you can watch how it goes.')
  assert.deepEqual([...stuck.keep], ['Walk for me'])
  assert.equal(w.offering, true)
  assert.equal(w.tick(200 * S), null, 'one hint and one offer a step')
  assert.equal(w.offering, true, 'the button stands out until something moves')
  // Looking around is progress on the first step: the hand and the offer are withdrawn at the next tick.
  w.read(still({ yaw: 1 }), 201 * S)
  w.tick(201 * S)
  assert.equal(w.assisting, false)
  assert.equal(w.offering, false)
  w.tick(209 * S)
  assert.equal(w.assisting, true)
  // The step done: the next one gets its own ladder.
  w.read(still({ yaw: 1, travelled: 4 }), 210 * S)
  assert.equal(w.stage, 'run')
  assert.equal(w.tick(210 * S)?.kind, 'ask')
  assert.equal(w.assisting, false)
  assert.equal(w.tick(229 * S), null)
  assert.equal(w.tick(230 * S)?.kind, 'hint')
  assert.equal(w.tick(254 * S), null)
  assert.equal(w.tick(255 * S)?.kind, 'stuck')
  // A view turned on is halfway: the ladder waits for the way back from then.
  const v = new FirstWalk({ ...KEYS, done: before('rain') })
  v.start(0)
  v.read(still(), 0)
  v.tick(0)
  v.read(still({ rain: true }), 15 * S)
  assert.equal(v.tick(20 * S), null, 'on at 15 s: the hint waits')
  assert.equal(v.tick(35 * S)?.kind, 'hint')
  // The cooldown holds a line back when her last line is recent.
  const c = new FirstWalk({ ...KEYS, hintMs: 1000, stuckMs: 2000, cooldownMs: 5000 })
  c.start(0)
  c.read(still(), 0)
  assert.equal(c.tick(0)?.kind, 'ask')
  assert.equal(c.tick(1500), null, 'quiet for longer than hintMs, but the ask was said 1.5 s ago')
  assert.equal(c.tick(5000)?.kind, 'hint')
  assert.equal(c.tick(9999), null)
  assert.equal(c.tick(10_000)?.kind, 'stuck')
  // Passed: no hand, no offer.
  const p = new FirstWalk({ ...KEYS, done: ALL_BUT_CONSOLE, assistMs: 10, stuckMs: 20 })
  p.start(0)
  p.read(still(), 0)
  p.tick(100)
  assert.ok(p.assisting && p.offering)
  p.note('console', 101)
  assert.equal(p.assisting, false)
  assert.equal(p.offering, false)
  p.tick(1000)
  assert.ok(!p.assisting && !p.offering)
  // Not before start; shorter timing for the hook's tests.
  const q = new FirstWalk({ ...KEYS, assistMs: 500 })
  q.tick(10 * S)
  assert.equal(q.assisting, false)
  q.start(0)
  q.tick(499)
  assert.equal(q.assisting, false)
  q.tick(500)
  assert.equal(q.assisting, true)
  assert.deepEqual([WALK.assistMs, WALK.hintMs, WALK.stuckMs, WALK.cooldownMs], [8_000, 20_000, 45_000, 20_000])
  assert.ok(WALK.assistMs < WALK.hintMs && WALK.hintMs < WALK.stuckMs, 'the hand, then the hint, then the offer')
})

test('the lent hand: the control lit, the keys shown and the offer, per step and device', () => {
  assert.deepEqual(STAGES.map((s) => assistTargetOf(s, 'touch')), ['stick', 'run', 'ping', 'chip', 'menu', 'enter', 'stick', 'garage', 'exit', null, 'shop', 'home', 'look', 'menu', 'menu', 'menu', 'menu'])
  assert.deepEqual(STAGES.map((s) => assistTargetOf(s, 'keyboard')), [null, null, null, 'chip', null, null, null, 'garage', null, null, 'shop', 'home', 'look', null, null, null, null])
  assert.deepEqual(STAGES.map((s) => assistTargetOf(s, 'pad')), STAGES.map((s) => assistTargetOf(s, 'keyboard')))
  assert.deepEqual(STAGES.map((s) => [...assistControlsOf(s)]), [['look', 'move'], ['run', 'move'], ['look', 'ping'], [], ['clock'], ['interact'], ['throttle', 'move'], [], ['leave'], [], [], [], [], [], ['hud'], ['ghost'], ['console']])
  for (const family of ['keyboard', 'pad', 'touch'] as const) {
    for (const s of STAGES) {
      const line = assistLine(s, { family })
      assert.match(line, /^Want a hand\? /, `${family} ${s}`)
      assert.match(line, family === 'touch' ? /tap the button below/i : /use the button below/i, `${family} ${s}`)
      assert.doesNotMatch(line, /tutorial|lesson|step \d/i)
      assert.equal(screen(line).admissible, true, line)
    }
  }
  assert.match(assistLine('fleet', { family: 'keyboard' }), /Follow the marker to a parked car/)
  assert.match(assistLine('work', { family: 'touch' }), /Follow the marker to a doorway/)
  assert.match(assistLine('move', { family: 'touch' }), /^Want a hand\? Tap the button below and I’ll do it for you\.$/)
})

test('nothing before start, nothing after the pass, and the first reading only anchors the head and the odometer', () => {
  const w = new FirstWalk(KEYS)
  assert.equal(w.tick(0), null)
  w.note('goal', 0)
  w.read(still({ yaw: 2, travelled: 50 }), 0)
  assert.equal(w.stage, 'move')
  w.start(1 * S)
  w.read(still({ yaw: 2, travelled: 50 }), 1 * S)
  w.read(still({ yaw: 2.1, travelled: 51 }), 2 * S)
  assert.equal(w.stage, 'move', 'a reading is measured from the first one after start')
  w.start(5 * S)
  w.tick(5 * S)
  w.tick(6 * S)
  assert.equal(w.said, 1, 'start twice is start once')
})

test('the exit program is the three lines, in order, with the role and the swarm it asks for', () => {
  assert.deepEqual(PROGRAM, ['let seal = verify_ring0();', 'let swarm = spawn_subagents(24, "sim2real_workplaces");', 'unlock_city(seal, swarm);'])
  assert.equal(SWARM_ROLE, 'sim2real_workplaces')
  assert.equal(SWARM_SIZE, 24)
  assert.equal(inWords(24), 'twenty-four')
  assert.equal(inWords(6), 'six')
  assert.equal(inWords(99), '99')
})

test('the banner the console prints when the walk is passed: Sloane\'s line, where to go from here, and the way to the console lessons', () => {
  assert.deepEqual([...passedBanner()], [`Sloane: ${passedLine()}`, 'The city is open: nothing is held back any more. Esc closes the console; help lists every command.', 'When you like, tutorial lists sixteen short lessons: Crimson Noir Script, then files and the shell.'])
  assert.match(passedBanner('Dana')[0]!, /The city is yours, Dana\./)
  assert.equal(passedBanner('', 'touch')[1], 'The city is open: nothing is held back any more. Close puts the console away; help lists every command.', 'touch has the console\'s Close button, no Esc')
  assert.equal(passedBanner('', 'pad')[1], passedBanner()[1])
  // The walk itself is never called a lesson: only the last line names one, and it names Stage 2's console lessons.
  for (const l of [...passedBanner('Dana').slice(0, 2), ...passedBanner('Dana', 'touch').slice(0, 2)]) assert.doesNotMatch(l, /tutorial|lesson|step \d/i)
  for (const l of [...passedBanner('Dana'), ...passedBanner('Dana', 'touch')]) assert.equal(screen(l).admissible, true, l)
  assert.equal(passedBanner('Dana', 'touch')[2], passedBanner()[2])
})

test('every spoken line is plain words, admissible, true to the device, and never calls the walk a lesson', () => {
  // (The brand scrub itself, compliance.test.ts, already reads every line here for the words it bans.)
  const banned = /tutorial|lesson|step \d|toronto|cn tower/i
  const check = (text: string, label: string) => {
    assert.ok(text.length > 20 && text.length < 420, `${label}: ${text.length} chars`)
    assert.doesNotMatch(text, banned, `${label}: ${text}`)
    assert.doesNotMatch(text, /\{|\}/, `${label}: a value left unfilled: ${text}`)
    assert.equal(screen(text).admissible, true, `${label}: ${text}`)
  }
  for (const o of [KEYS, PAD, TOUCH, { ...KEYS, name: 'Dana' }, { ...TOUCH, place: () => ({ name: 'the clinic', metres: 120.4, bearing: 'north' }) }, everything(KEYS), everything({ ...PAD, name: 'Dana' }), everything({ ...TOUCH, name: 'Dana' })]) {
    for (const s of STAGES) {
      const ask = askFor(s, o), hint = hintFor(s, o), stuck = stuckFor(s, o)
      check(ask.text, `${o.family} ${s} ask`)
      check(hint.text, `${o.family} ${s} hint`)
      check(stuck.text, `${o.family} ${s} offer`)
      for (const k of [...ask.keep, ...hint.keep]) assert.ok(ask.text.includes(k) || hint.text.includes(k), `${o.family} ${s}: keeps '${k}'`)
      for (const k of ask.keep) assert.ok(ask.text.includes(k), `${o.family} ${s}: the ask names '${k}' itself`)
      check(eli5Of(s, o.city), `${s} eli5`)
      const ws = fiveWsOf(s, o.city)
      assert.deepEqual(ws.map((w) => w.w), ['Who', 'What', 'When', 'Where', 'Why'], `${s}: the five W's, in order`)
      for (const w of ws) check(`${w.w}? ${w.answer}`, `${s} ${w.w}`)
      assert.match(ws[4]!.answer, /^Because /, `${s}: why is answered with a because`)
      const card = cardFor(s, o)
      assert.equal(card.chapter, chapterOf(s))
      assert.ok(card.title && card.show && card.chapterTitle && card.ask === ask.text)
      assert.match(stuck.text, new RegExp(`“${card.show}” on this card`), 'the offer names the card\'s own button')
    }
  }
  check(passedLine(), 'passed')
  check(passedLine('Dana'), 'passed named')
  assert.match(passedLine('Dana'), /Dana/)
  // The device's words reach the lines.
  assert.match(askFor('move', KEYS).text, /W A S D/)
  assert.match(askFor('move', PAD).text, /the R stick/)
  assert.match(askFor('move', TOUCH).text, /stick in the corner/)
  assert.match(askFor('run', KEYS).text, /^Now run\. Hold Shift while you walk\. Running is more than twice as fast as walking\.$/)
  assert.match(askFor('run', PAD).text, /Press LS while you walk, and you run until the stick goes back to the middle\./)
  assert.match(askFor('run', TOUCH).text, /Tap Run, then walk with the stick: you run until you tap Run again\./)
  assert.match(askFor('ping', KEYS).text, /press Q: a ping marks it/)
  assert.match(askFor('ping', TOUCH).text, /tap Ping: a ping marks it/)
  assert.match(hintFor('ping', PAD).text, /^RB is the right shoulder button\./)
  assert.match(askFor('clock', KEYS).text, /Press \] to go an hour ahead, or \[ to go an hour back\./)
  assert.match(askFor('clock', PAD).text, /Press right on the d-pad/)
  assert.match(askFor('clock', TOUCH).text, /Open the Menu in the corner and tap Clock \+1 h, or Clock −1 h\./)
  assert.match(askFor('fleet', TOUCH).text, /tap Enter car/)
  assert.match(askFor('fleet', PAD).text, /press A/)
  assert.match(askFor('drive', KEYS).text, /^Now drive a little way, about 25 metres\. W goes, S brakes and backs up, and A and D steer\.$/)
  assert.match(askFor('drive', PAD).text, /RT goes, LT brakes, and the L stick steers\./)
  assert.match(askFor('drive', TOUCH).text, /Push the stick up to go and to the sides to steer; Brake slows you down\./)
  assert.match(askFor('garage', KEYS).text, /press B or click the Garage chip/)
  assert.match(askFor('garage', PAD).text, /press Menu and choose Garage/)
  assert.match(askFor('garage', TOUCH).text, /tap the Garage chip/)
  assert.match(askFor('out', KEYS).text, /Press E, the same control that got you in\./)
  assert.match(askFor('out', TOUCH).text, /Tap Exit car\./)
  assert.match(askFor('shop', KEYS).text, /Walk into one and press B: its card shows what it sells, and trying things on is free\./)
  assert.match(askFor('shop', PAD).text, /Walk into one and press A:/)
  assert.match(askFor('shop', TOUCH).text, /Walk into one and tap Browse:/)
  assert.match(askFor('home', KEYS).text, /Step into one and press B: its card shows the deed, the paper that says who owns it\. The smallest home is free to claim\./)
  assert.match(askFor('home', TOUCH).text, /Step into one and tap For sale:/)
  for (const [s, key, item] of [['rain', 'M', 'Rain mode'], ['hud', 'H', 'Hide HUD'], ['ghost', 'G', 'Ghost view']] as const) {
    assert.match(askFor(s, KEYS).text, new RegExp(`Press ${key}\\b`), `${s}: the key`)
    assert.match(askFor(s, PAD).text, new RegExp(`Press Menu and choose ${item}`), `${s}: the pad's menu`)
    assert.match(askFor(s, TOUCH).text, new RegExp(`Open the Menu and tap ${item}`), `${s}: the touch Menu`)
    assert.match(askFor(s, KEYS).text + hintFor(s, KEYS).text, /the same way|again/, `${s}: and the way back`)
  }
  assert.match(askFor('console', TOUCH).text, /Open the Menu in the corner and tap Console/)
  assert.match(askFor('console', KEYS).text, /Press the ~ key to open the console/)
  const padTilde: FirstWalkOptions = { ...PAD, words: { ...PAD.words, console: 'Menu' } }
  assert.match(askFor('console', padTilde).text, /the button on this card, or press Menu and choose Console: [^.]*, on keys that rise with it\./, 'a pad has no ~ key: its own menu')
  assert.match(hintFor('console', padTilde).text, /so does Menu, then Console, with keys that rise with it\. On a keyboard it is the key left of 1, under Esc\./)
  assert.match(askFor('console', { ...KEYS, name: 'Dana' }).text, /^Last one, Dana, and then the city is yours\./)
  assert.match(hintFor('console', KEYS).text, /the one left of 1, under Esc/)
  assert.deepEqual([...askFor('console', TOUCH).keep], ['Menu', 'Console'])
  assert.match(askFor('style', TOUCH).text, /Tap Look/)
  assert.match(askFor('style', KEYS).text, /Click Look/)
  assert.deepEqual([...askFor('style', PAD).keep], ['Look', 'Done'])
  assert.match(askFor('style', { ...KEYS, name: 'Dana' }).text, /how you look, Dana/)
  assert.match(askFor('style', KEYS).text, /Look at the end of my chip/)
  // The wardrobe is its own step now: the shops and the homes have theirs, and the wardrobe's lines name neither,
  // but its why still says no shop can dress anyone in anything else on a map with shops.
  for (const o of [KEYS, everything(KEYS), everything(TOUCH)]) {
    assert.doesNotMatch(askFor('style', o).text + hintFor('style', o).text + eli5Of('style', o.city) + said(fiveWsOf('style', o.city).slice(0, 4)), /shop|\bhomes?\b|deed/i, `${o.family}: the wardrobe alone`)
  }
  assert.match(fiveWsOf('style', everything(KEYS).city)[4]!.answer, /no typed word, no shared code and no shop can dress anyone in anything else/)
  assert.match(fiveWsOf('style')[4]!.answer, /no typed word and no shared code can dress anyone/)
  assert.match(fiveWsOf('style')[0]!.answer, /all ten skin tones, with freckles on some and vitiligo on a few/)
  assert.match(fiveWsOf('shop')[3]!.answer, /circles you like a mirror \(not in a headset or a shared room\)/)
  assert.match(fiveWsOf('shop')[4]!.answer, /Credits are play money: they never turn into real money\./)
  assert.match(fiveWsOf('home')[4]!.answer, /Its deed is one line in the city’s catalogue, kept in one place/)
  assert.match(eli5Of('home'), /the smallest one is free/)
  assert.match(askFor('move', { ...KEYS, name: 'Dana' }).text, /Welcome in, Dana/)
  assert.match(hintFor('work', { ...KEYS, place: () => ({ name: 'the clinic', metres: 120.4, bearing: 'north' }) }).text, /the clinic, about 120 metres to the north/)
  assert.match(hintFor('work', KEYS).text, /wide open doorway/)
  // Facts the lines state, as the city has them.
  assert.match(fiveWsOf('run')[1]!.answer, /walking is about 2 metres a second, and running about 5/)
  assert.match(fiveWsOf('ping')[1]!.answer, /go, look, gather or wait/)
  assert.match(fiveWsOf('ping')[3]!.answer, /up to 60 metres away/)
  assert.match(fiveWsOf('ghost')[2]!.answer, /does not work in a headset or a split screen/)
  // The last step's W's say what the console is, and where its language lives, by its whole name.
  assert.match(fiveWsOf('console')[4]!.answer, /four laws in rank order/)
  assert.match(fiveWsOf('console')[1]!.answer, /its own language too, Crimson Noir Script: type noir and a line to try it/)
  assert.deepEqual([...FIVE_WS], ['Who', 'What', 'When', 'Where', 'Why'])
  // Sloane's own questions are a few, not a fixed five, and the card asks the five W's, never five whys.
  assert.match(askFor('voice', KEYS).text, /I may ask a few questions to be sure what you mean/)
  for (const o of [KEYS, everything(TOUCH)]) for (const s of STAGES) assert.doesNotMatch(eli5Of(s, o.city) + said(fiveWsOf(s, o.city)) + askFor(s, o).text, /five whys|why five times|eight-year-old/i)
})
