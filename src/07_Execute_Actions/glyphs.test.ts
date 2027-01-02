// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It proves the control glyphs match the hardware in the player's hands: the
 * exact keyboard keys, the position-true face buttons of each controller layout (on the 'bayx' layout the
 * south button is B and the west one, talk's, is Y; a left hand's talk is the d-pad's up), the touch control labels, the device → family choice, and the hint lists the HUD and
 * the Concierge render — with no platform names, logos or button symbols: letters, numbers, positions and
 * arrows only.
 * What breaks if it is removed? A hint telling a controller player to press a key, the wrong face button on a
 * swapped letter layout, or a trademarked button symbol could ship unnoticed.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  padMenuWord, padWords, controlHints, familyOf, glyph, glyphKind, isPadFamily, modeGlyph, PAD_BUTTON_NAMES, padButtonName, spokenGlyph, type ControlAction, type GlyphFamily,
} from './glyphs.ts'
import { createAnalog, PAD_EDGE, PAD_UI, PadMapper } from '../04_Connect_Hardware/gamepad.ts'

const ACTIONS: readonly ControlAction[] = ['move', 'look', 'run', 'interact', 'handbrake', 'reset', 'throttle', 'brake', 'clock', 'console', 'hud', 'ghost', 'ping', 'mic', 'talk']
const FAMILIES: readonly GlyphFamily[] = ['keyboard', 'abxy', 'bayx', 'numbered', 'generic', 'touch']
const row = (family: GlyphFamily) => Object.fromEntries(ACTIONS.map((a) => [a, glyph(a, family)]))

test('keyboard glyphs are the keys the Input class reads', () => {
  assert.deepEqual(row('keyboard'), {
    move: 'W A S D', look: 'Mouse', run: 'Shift', interact: 'E', handbrake: 'Space', reset: 'R',
    throttle: 'W', brake: 'S', clock: '[ ]', console: '~', hud: 'H', ghost: 'G', ping: 'Q', mic: 'V', talk: 'T',
  })
})

test('numbered layout: face buttons by position (no button symbols), shoulders and stick clicks by number', () => {
  assert.deepEqual(row('numbered'), {
    move: 'L', look: 'R', run: 'L3', interact: 'South', handbrake: 'East', reset: 'North',
    throttle: 'R2', brake: 'L2', clock: 'D-pad ◀ ▶', console: 'Start', hud: 'Start', ghost: 'Start', ping: 'R1', mic: 'R3', talk: 'West',
  })
})

test('abxy layout: A south, B east, X west, Y north', () => {
  assert.deepEqual(row('abxy'), {
    move: 'L', look: 'R', run: 'LS', interact: 'A', handbrake: 'B', reset: 'Y',
    throttle: 'RT', brake: 'LT', clock: 'D-pad ◀ ▶', console: 'Menu', hud: 'Menu', ghost: 'Menu', ping: 'RB', mic: 'RS', talk: 'X',
  })
})

test('bayx layout is position-true: south B, east A, west Y, north X', () => {
  const n = row('bayx')
  assert.equal(n.interact, 'B')
  assert.equal(n.handbrake, 'A')
  assert.equal(n.reset, 'X')
  assert.equal(n.talk, 'Y', 'the west button carries Y on this layout')
  assert.equal(n.throttle, 'ZR')
  assert.equal(n.brake, 'ZL')
  assert.equal(n.ping, 'R', 'the right shoulder, by this layout\'s name')
  // Same positions, different letters from the abxy layout.
  assert.notEqual(n.interact, glyph('interact', 'abxy'))
})

test('generic pads are named by button position', () => {
  const g = row('generic')
  assert.equal(g.interact, 'South')
  assert.equal(g.handbrake, 'East')
  assert.equal(g.reset, 'North')
  assert.equal(g.move, 'L')
  assert.equal(g.look, 'R')
  assert.equal(g.ping, 'RB')
  assert.equal(g.talk, 'West')
})

test('touch glyphs are the on-screen control labels; the keyboard\'s one-key actions are in the Menu', () => {
  const t = row('touch')
  assert.equal(t.move, 'Stick')
  assert.equal(t.look, 'Drag')
  assert.equal(t.run, 'Run')
  assert.equal(t.interact, 'Enter car')
  assert.equal(t.brake, 'Brake')
  assert.equal(t.handbrake, 'Handbrake')
  assert.equal(t.reset, 'Reset')
  assert.equal(t.ping, 'Ping')
  assert.equal(t.clock, 'Menu')
  assert.equal(t.console, 'Menu')
  assert.equal(t.hud, 'Menu')
  assert.equal(t.ghost, 'Menu')
  assert.equal(t.talk, '', 'touch talks through the HUD\'s chip, which carries its own words')
  // In the car the door button reads Exit car, so the car's toast names that button (engine.ts).
  assert.equal(modeGlyph('interact', 'touch', true), 'Exit car')
  assert.equal(modeGlyph('interact', 'touch', false), 'Enter car')
  assert.equal(modeGlyph('interact', 'keyboard', true), 'E')
})

test('every glyph is plain text or an arrow: no private-use logo code points, no button symbols', () => {
  for (const f of FAMILIES) {
    for (const a of ACTIONS) {
      const g = glyph(a, f)
      assert.ok(/^[A-Za-z0-9 [\]~\-+◀▶▲]*$/u.test(g), `${f}.${a} = ${JSON.stringify(g)}`)
      assert.ok(!/[✕×○◯△□▢⨯]/u.test(g), `${f}.${a}: a button symbol`)
      assert.ok(!/[-]/u.test(g))
    }
    // A pad reaches the console, the HUD and ghost view through its own menu (PadMenu.tsx): its menu button, as printed.
    if (isPadFamily(f)) {
      for (const a of ['console', 'hud', 'ghost'] as const) assert.equal(glyph(a, f), PAD_BUTTON_NAMES[f][9], `${f}.${a}`)
      assert.equal(glyphKind('ghost', f), 'pill')
    }
  }
  assert.equal(glyph('move', 'bogus' as GlyphFamily), '')
})

test('familyOf follows the device in use and the pad vendor', () => {
  assert.equal(familyOf('keyboard+mouse', null), 'keyboard')
  assert.equal(familyOf('keyboard+mouse', 'numbered'), 'keyboard', 'a pad that was set down does not win')
  assert.equal(familyOf('touch', 'abxy'), 'touch')
  assert.equal(familyOf('gamepad', 'numbered'), 'numbered')
  assert.equal(familyOf('gamepad', 'abxy'), 'abxy')
  assert.equal(familyOf('gamepad', 'bayx'), 'bayx')
  assert.equal(familyOf('gamepad', 'generic'), 'generic')
  assert.equal(familyOf('gamepad', null), 'generic')
  assert.deepEqual(FAMILIES.filter(isPadFamily), ['abxy', 'bayx', 'numbered', 'generic'])
})

test('glyphKind: keycaps, round face buttons, sticks, pills', () => {
  assert.equal(glyphKind('interact', 'keyboard'), 'key')
  assert.equal(glyphKind('move', 'keyboard'), 'key')
  assert.equal(glyphKind('interact', 'abxy'), 'button')
  assert.equal(glyphKind('reset', 'bayx'), 'button')
  assert.equal(glyphKind('interact', 'numbered'), 'pill', 'a position word, not a button symbol')
  assert.equal(glyphKind('interact', 'generic'), 'pill', 'a word does not fit a round button')
  assert.equal(glyphKind('move', 'abxy'), 'stick')
  assert.equal(glyphKind('look', 'bayx'), 'stick')
  assert.equal(glyphKind('throttle', 'numbered'), 'pill')
  assert.equal(glyphKind('run', 'abxy'), 'pill')
  assert.equal(glyphKind('ping', 'abxy'), 'pill', 'a shoulder button is a pill, not a face button')
  assert.equal(glyphKind('ping', 'keyboard'), 'key')
  assert.equal(glyphKind('console', 'numbered'), 'pill', 'the pad\'s menu button, a word')
  assert.equal(glyphKind('hud', 'generic'), 'pill')
  assert.equal(glyphKind('console', 'keyboard'), 'key')
  for (const a of ACTIONS) assert.equal(glyphKind(a, 'touch'), 'pill')
})

test('talk: T on the keyboard and the west face button on a pad, its letter drawn as a round button; nothing on touch', () => {
  // The west face button is the one gamepad.ts reads for PAD_EDGE.talk: X where A is south, Y where B is south.
  assert.deepEqual(FAMILIES.map((f) => glyph('talk', f)), ['T', 'X', 'Y', 'West', 'West', ''])
  assert.deepEqual(FAMILIES.map((f) => glyphKind('talk', f)), ['key', 'button', 'button', 'pill', 'pill', 'pill'])
  assert.equal(glyph('talk', 'abxy'), glyph('reset', 'bayx'), 'the same letter, at the other layout\'s other position')
  assert.equal(modeGlyph('talk', 'keyboard', true), 'T', 'no override at the wheel (the engine ignores talk there)')
  assert.equal(spokenGlyph(glyph('talk', 'numbered')), 'West')
})

test('talk follows a one-handed pad: the left hand\'s is the d-pad\'s up, as its controls list names it; the keyboard and touch ignore the hand', () => {
  // gamepad.ts reads no west button for a left hand (it talks with the d-pad's up), so a hint naming X, Y or West there
  // names a button that does nothing: the label over the person, the HUD's chip and the panel's Done all read glyph().
  for (const f of ['abxy', 'bayx', 'numbered', 'generic'] as const) {
    assert.equal(glyph('talk', f, 'left'), padButtonName(f, 12), `${f}: the d-pad's up as the pad prints it`)
    assert.equal(glyph('talk', f, 'left'), 'Up')
    assert.equal(glyphKind('talk', f, 'left'), 'pill', `${f}: a word, not a round face button`)
    assert.equal(glyph('talk', f, 'right'), glyph('talk', f), `${f}: the right hand keeps west`)
    assert.equal(glyph('talk', f, 'both'), glyph('talk', f))
    assert.equal(glyph('talk', f, 'left'), controlHints(f, false, 'all', 'left').find((h) => h.action === 'talk')?.glyph, `${f}: the same as its controls list`)
  }
  assert.equal(glyphKind('talk', 'abxy', 'right'), 'button')
  assert.equal(glyph('talk', 'keyboard', 'left'), 'T')
  assert.equal(glyph('talk', 'touch', 'left'), '')
  // Only talk: the other actions keep their buttons whatever the hand (the mic is not hand-aware yet).
  for (const a of ACTIONS.filter((x) => x !== 'talk')) assert.equal(glyph(a, 'abxy', 'left'), glyph(a, 'abxy'), a)
})

test('spokenGlyph reads the arrows and symbols as words for screen readers', () => {
  assert.equal(spokenGlyph('South'), 'South')
  assert.equal(spokenGlyph('D-pad ◀ ▶'), 'D-pad left right')
  assert.equal(spokenGlyph('~'), 'Tilde')
  assert.equal(spokenGlyph('W A S D'), 'W A S D')
  assert.equal(spokenGlyph('Stick ▲'), 'Stick up')
})

const summary = (family: GlyphFamily, driving: boolean, scope: 'tips' | 'all') =>
  controlHints(family, driving, scope).map((h) => `${h.glyph}=${h.label}`)

test('Concierge tips: three per family and mode, glyph-aware', () => {
  assert.deepEqual(summary('keyboard', false, 'tips'), ['W A S D=Walk', 'Mouse=Look around', '~=Ring-0 console'])
  assert.deepEqual(summary('numbered', false, 'tips'), ['L=Walk', 'R=Look around', 'South=Enter a car'])
  assert.deepEqual(summary('bayx', false, 'tips'), ['L=Walk', 'R=Look around', 'B=Enter a car'])
  assert.deepEqual(summary('touch', false, 'tips'), ['Stick=Walk', 'Drag=Look around', 'Enter car=Appears near a car'])
  assert.deepEqual(summary('keyboard', true, 'tips'), ['W=Accelerate', 'A D=Steer', 'E=Leave the car'])
  assert.deepEqual(summary('abxy', true, 'tips'), ['RT=Accelerate', 'LT=Brake · reverse', 'A=Leave the car'])
  assert.deepEqual(summary('touch', true, 'tips'), ['Stick=Steer and accelerate', 'Brake=Brake · reverse', 'Exit car=Leave the car'])
  for (const f of FAMILIES) for (const d of [false, true]) assert.equal(controlHints(f, d, 'tips').length, 3, `${f} ${d}`)
})

test('all controls: complete per family, unbound ones skipped', () => {
  assert.deepEqual(summary('keyboard', false, 'all'), [
    'W A S D=Walk', 'Mouse=Look around', 'Shift=Run', 'E=Enter a car', 'Q=Ping a spot or a person', 'T=Talk to someone near', 'V=Microphone on · mute',
    '[ ]=Clock −1 h / +1 h', '~=Ring-0 console', 'H=Hide the HUD', 'G=Ghost view',
  ])
  assert.deepEqual(summary('abxy', false, 'all'), [
    'L=Walk', 'R=Look around', 'LS=Run', 'A=Enter a car', 'RB=Ping a spot or a person', 'X=Talk to someone near', 'RS=Microphone on · mute',
    'D-pad ◀ ▶=Clock −1 h / +1 h', 'Menu=Menu: console, HUD, ghost view, on-screen keys',
  ])
  assert.deepEqual(summary('numbered', false, 'all'), [
    'L=Walk', 'R=Look around', 'L3=Run', 'South=Enter a car', 'R1=Ping a spot or a person', 'West=Talk to someone near', 'R3=Microphone on · mute',
    'D-pad ◀ ▶=Clock −1 h / +1 h', 'Start=Menu: console, HUD, ghost view, on-screen keys',
  ])
  // A left hand talks with the d-pad's up (gamepad.ts PadHand): its list names that button; the right hand's is west.
  for (const f of ['abxy', 'bayx', 'numbered', 'generic'] as const) {
    assert.equal(controlHints(f, false, 'all', 'left').find((h) => h.action === 'talk')?.glyph, 'Up', `${f}: left hand`)
    assert.equal(controlHints(f, false, 'all', 'right').find((h) => h.action === 'talk')?.glyph, glyph('talk', f), `${f}: right hand`)
  }
  for (const f of ['bayx', 'generic'] as const) {
    assert.ok(summary(f, false, 'all').includes(`${glyph('talk', f)}=Talk to someone near`), `${f}: the pad's foot list names talk`)
  }
  // At the wheel nobody is talked to (the engine takes no talk while driving): no family's driving list has it.
  for (const f of FAMILIES) assert.ok(!controlHints(f, true, 'all').some((h) => h.action === 'talk'), `${f}: not at the wheel`)
  assert.deepEqual(summary('keyboard', true, 'all'), [
    'A D=Steer', 'W=Accelerate', 'S=Brake · reverse', 'Space=Handbrake', 'R=Right the car', 'E=Leave the car', 'Q=Ping a spot or a person',
    'Mouse=Look around', 'V=Microphone on · mute', '[ ]=Clock −1 h / +1 h', '~=Ring-0 console', 'H=Hide the HUD', 'G=Ghost view',
  ])
  assert.deepEqual(summary('numbered', true, 'all'), [
    'L=Steer', 'R2=Accelerate', 'L2=Brake · reverse', 'East=Handbrake', 'North=Right the car', 'South=Leave the car', 'R1=Ping a spot or a person',
    'R=Look around', 'R3=Microphone on · mute', 'D-pad ◀ ▶=Clock −1 h / +1 h', 'Start=Menu: console, HUD, ghost view, on-screen keys',
  ])
  // Touch's Menu holds five keyboard rows: one row says so, or the list would push a landscape phone's card off the top.
  // Talk is unbound on touch (its chip carries the words), so the touch list is unchanged by it.
  assert.deepEqual(summary('touch', false, 'all'), [
    'Stick=Walk', 'Drag=Look around', 'Run=Run', 'Enter car=Enter a car', 'Ping=Ping a spot or a person', 'Menu=Microphone, clock, console, HUD, ghost view',
  ])
  assert.deepEqual(summary('touch', true, 'all'), [
    'Stick=Steer and accelerate', 'Brake=Brake · reverse', 'Handbrake=Handbrake', 'Reset=Right the car', 'Exit car=Leave the car', 'Ping=Ping a spot or a person', 'Drag=Look around',
    'Menu=Microphone, clock, console, HUD, ghost view',
  ])
  for (const f of FAMILIES) {
    for (const d of [false, true]) {
      const hints = controlHints(f, d, 'all')
      assert.equal(new Set(hints.map((h) => h.action)).size, hints.length, 'no action twice')
      for (const h of hints) {
        assert.ok(h.glyph.length > 0 && h.label.length > 0)
        assert.equal(h.kind, glyphKind(h.action, f))
      }
    }
  }
})

test('a pad\'s printed button names: position-true, plain words and signs, no button symbols, the same length for every layout', () => {
  for (const f of ['abxy', 'bayx', 'numbered', 'generic'] as const) {
    assert.equal(PAD_BUTTON_NAMES[f].length, 17, f)
    for (const n of PAD_BUTTON_NAMES[f]) {
      assert.ok(/^[A-Za-z0-9+−]+$/u.test(n), `${f}: ${JSON.stringify(n)}`)
      assert.ok(!/[✕×○◯△□▢⨯]/u.test(n), `${f}: a button symbol`)
    }
    // The same buttons the controls table names.
    assert.equal(padButtonName(f, 0), glyph('interact', f))
    assert.equal(padButtonName(f, 1), glyph('handbrake', f))
    assert.equal(padButtonName(f, 3), glyph('reset', f))
    assert.equal(padButtonName(f, 7), glyph('throttle', f))
    assert.equal(padButtonName(f, 6), glyph('brake', f))
    assert.equal(padButtonName(f, 5), glyph('ping', f))
  }
  assert.deepEqual([padButtonName('abxy', 8), padButtonName('abxy', 9)], ['View', 'Menu'])
  assert.deepEqual([padButtonName('bayx', 8), padButtonName('bayx', 9)], ['−', '+'])
  assert.deepEqual([padButtonName('numbered', 8), padButtonName('numbered', 9)], ['Select', 'Start'])
  assert.equal(padButtonName('generic', 99), '', 'an index the mapping has no name for')
})

test('the pad\'s menu is named for the player\'s hand: start with both, select with that hand\'s shoulder with one', () => {
  assert.equal(padMenuWord('abxy', 'both'), 'Menu')
  assert.equal(padMenuWord('numbered', 'both'), 'Start')
  assert.equal(padMenuWord('abxy', 'left'), 'View with LB held')
  assert.equal(padMenuWord('bayx', 'right'), '− with R held')
  const one = controlHints('abxy', false, 'all', 'left').find((h) => h.action === 'console')
  assert.equal(one?.glyph, 'View with LB held')
  assert.equal(controlHints('abxy', false, 'all').find((h) => h.action === 'console')?.glyph, 'Menu')
})

test('a pad held inside a headset has its own words: what its printed buttons do for each hand, read back through the mapper that plays them', () => {
  assert.deepEqual(padWords('abxy', 'both'), { enter: 'A', leave: 'A', menu: 'the Menu button', drive: 'RT', brake: 'LT' })
  assert.deepEqual(padWords('bayx', 'both'), { enter: 'B', leave: 'B', menu: 'the + button', drive: 'ZR', brake: 'ZL' })
  assert.deepEqual(padWords('numbered', 'left'), { enter: 'D-pad Down', leave: 'D-pad Down', menu: 'Select with L1 held', drive: 'D-pad Up', brake: 'L2' })
  assert.deepEqual(padWords('generic', 'right'), { enter: 'South', leave: 'South', menu: 'Select with RB held', drive: 'RT', brake: 'West' })
  for (const family of ['abxy', 'bayx', 'numbered', 'generic'] as const) {
    for (const hand of ['both', 'left', 'right'] as const) {
      const words = padWords(family, hand), names = PAD_BUTTON_NAMES[family]
      const press = (...said: string[]) => {
        const m = new PadMapper()
        m.hand = hand
        const down = new Set(said.map((w) => names.indexOf(w.replace(/^D-pad |^the | button$/g, ''))))
        assert.ok(!down.has(-1), `${family}, ${hand}: ${said.join(' and ')} is on the pad`)
        const pad = (on: boolean) => ({ index: 0, id: 'pad', mapping: 'standard', connected: true, timestamp: 1, axes: [0, 0, 0, 0], buttons: names.map((_, i) => ({ pressed: on && down.has(i), value: on && down.has(i) ? 1 : 0 })) })
        const out = createAnalog()
        m.read([pad(false)] as never, out)
        return { edges: m.read([pad(true)] as never, out), ui: m.ui, out }
      }
      assert.ok(press(words.enter).edges & PAD_EDGE.interact, `${family}, ${hand}: ${words.enter} is the door`)
      assert.ok(press(words.leave).edges & PAD_EDGE.interact)
      assert.equal(press(words.drive).out.throttle, 1, `${family}, ${hand}: ${words.drive} drives`)
      assert.equal(press(words.brake).out.brake, 1, `${family}, ${hand}: ${words.brake} brakes`)
      const held = /^(.+) with (.+) held$/.exec(words.menu)
      assert.ok(press(...(held ? [held[1], held[2]] : [words.menu])).ui & PAD_UI.menu, `${family}, ${hand}: ${words.menu} opens the menu`)
    }
  }
})
