// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It pins the on-screen keys' wiring across the page: mounted once beside the app (so the
 * console shell, which App returns on its own, has them too); the pad's menu and keys buttons carried from the engine
 * to App; the pads lent per lender and given back; a card that must be answered first folding the keys; Sloane's card
 * and the first walk not taking a finger on a key for a press outside them; the panels standing clear of the keys; the
 * watcher's device changes reaching the desk; the buzz, the held key's other characters, the space bar's slide and
 * the page's selection reaching the desk from the page; a controller the browser lists reaching the watcher each
 * frame, and a pad the browser does not map reaching the keys where no city reads it. Structural: the behaviour is in keysDesk.test.ts,
 * keyboardSense.test.ts, keysPad.test.ts, keysBuzz.test.ts and the browser smoke test (tty, lite).
 * What breaks if it is removed? A refactor could mount the keys inside one shell only, leave the game reading the pad
 * while the keys type, or let a tap on a key put Sloane's card away under the player's thumb.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), 'utf8')
const MAIN = read('../main.tsx')
const APP = read('../App.tsx')
const ENGINE = read('../07_Execute_Actions/engine.ts')
const CONCIERGE = read('../07_Execute_Actions/Concierge.tsx')
const FIRST_WALK = read('../07_Execute_Actions/onboarding/FirstWalk.tsx')
const PAD_MENU = read('../07_Execute_Actions/PadMenu.tsx')
const SCREEN_KEYS = read('./ScreenKeys.tsx')
const PAD_NAV = read('../07_Execute_Actions/padNav.ts')
const CSS = read('../index.css')

const count = (src: string, s: string) => src.split(s).length - 1
const before = (src: string, first: string, second: string, why: string) => {
  const a = src.indexOf(first), b = src.indexOf(second)
  assert.ok(a >= 0, `missing ${first}`)
  assert.ok(b >= 0, `missing ${second}`)
  assert.ok(a < b, why)
}

test('the keys are mounted once, after the app, outside every shell', () => {
  assert.equal(count(MAIN, '<ScreenKeys />'), 1, 'one mount, in main.tsx')
  before(MAIN, '<App />', '<ScreenKeys />', 'after the app: above the console at its height, in the console shell too')
  assert.equal(count(APP, '<ScreenKeys'), 0, 'not inside App, which returns the console shell on its own')
})

test('the pad\'s menu and keys buttons go from the engine to App, unless a doorstep card has the pad or a headset is on', () => {
  before(ENGINE, 'if (this.homeCard !== null || this.drainNext) { input.drain(); this.drainNext = false }', 'const padUi = input.takeUi()',
    'taken after the drain, which leaves the page\'s buttons alone')
  assert.match(ENGINE, /const draining = this\.homeCard !== null \|\| this\.drainNext\n\s+input\.poll\(dt\)/, 'read before the poll: the poll right after a card closes is drained')
  assert.match(ENGINE, /if \(padUi !== 0 && !draining && !this\.rig\.headset\) this\.onPadUi\?\.\(padUi\)/, 'never under a headset: no page card shows inside it')
  assert.match(APP, /e\.onPadUi = \(ui\) => \{\n\s+if \(ui & PAD_UI\.menu\) setPadMenu\(\(o\) => !o\)\n\s+if \(ui & PAD_UI\.keys\) summonKeys\(\)\n\s+\}/)
})

test('the pads are lent per lender and the game has them back once every lender gave them back', () => {
  assert.match(APP, /lend: \(owner, on\) => \{\n\s+if \(on\) lenders\.add\(owner\)\n\s+else lenders\.delete\(owner\)\n\s+engine\.input\.lend\(lenders\.size > 0\)\n\s+\}/)
  assert.match(APP, /return \(\) => \{\n\s+keysHost\.set\(null\)\n\s+engine\.input\.lend\(false\)\n\s+\}/)
  assert.match(PAD_MENU, /lentTo\?\.lend\('menu', true\)\n\s+const giveBack = borrowPads\('menu'\)/)
  assert.match(PAD_MENU, /lentTo\?\.lend\('menu', false\)\n\s+giveBack\(\)/)
  assert.match(SCREEN_KEYS, /lentTo\?\.lend\('keys', true\)\n\s+giveBack = borrowPads\('keys'\)/)
  assert.match(SCREEN_KEYS, /lentTo\?\.lend\('keys', false\)/)
})

test('a card that must be answered first closes the pad\'s menu and folds the keys', () => {
  assert.match(APP, /keysBlocked\.set\(blocked\)\n\s+if \(blocked\) setPadMenu\(false\)/)
  assert.match(APP, /<PadMenu open=\{padMenu && !blocked\} items=\{padItems\} onClose=\{closePadMenu\} \/>/)
  assert.match(APP, /\.\.\.\(access\.keys === 'off' \? \[\] : \[\{ id: 'keyboard', label: tr\('menu\.keyboard'\), run: \(\) => \{ summonKeys\(\) \} \}\]\),/)
  assert.match(APP, /const blocked = \(act !== null && veilDone && locked === null && bridge !== null\) \|\| failure !== null \|\| locked !== null \|\| inHeadset/)
  // The pad's Console raises the keys on the prompt it focuses (the first walk says they rise with it).
  assert.match(APP, /\.\.\.menuItems\(\{ \.\.\.menuHost, onConsole: \(\) => \{ expectKeys\(\); menuHost\.onConsole\(\) \} \}, engine\.input\),/)
  assert.match(PAD_MENU, /case 'close': case 'enter': case 'back': case 'caretLeft': onClose\(\); return/)
})

test('a finger on a key is not a press outside Sloane\'s card or the first walk', () => {
  assert.match(CONCIERGE, /if \(e\.pointerType === 'mouse' \|\| cardRef\.current\?\.contains\(e\.target as Node\) \|\| insideKeys\(e\.target\)\) return/)
  assert.match(FIRST_WALK, /if \(e\.pointerType === 'mouse' \|\| insideKeys\(e\.target\)\) return/)
  assert.match(SCREEN_KEYS, /<div \{\.\.\.\{ \[KEYS_ROOT\]: '' \}\} data-way-out="">/)
})

test('the watcher\'s device changes reach the desk, and the panels stand clear of the open keys', () => {
  assert.match(SCREEN_KEYS, /sense\.onChange = \(\) => d\.deviceChanged\(\)/)
  assert.match(CSS, /html\[data-keys-room\] main > \.ui-zoom \{[^}]*bottom: calc\(var\(--keys-height, 0px\) \/ var\(--ui-zoom, 1\)\) !important;/)
  assert.match(CSS, /html\[data-keys-room\] \.r0-root\[data-full\] \{[^}]*height: calc\(100% - var\(--keys-height, 0px\)\)/)
  // The room is the chip's while only it shows, so the prompt line at the foot is not under it.
  assert.match(SCREEN_KEYS, /toggleAttribute\('data-keys-room', v\.mode !== 'hidden'\)\n\s+if \(v\.mode === 'hidden'\) document\.documentElement\.style\.removeProperty\('--keys-height'\)/)
  assert.match(SCREEN_KEYS, /<div ref=\{rowRef\} className="sk-chip-row ui-zoom">/)
  // Sloane's cards take the keys' height off the viewport's, so a card anchored at the top ends above them.
  const cardAt = /const CARD_AT = \{[\s\S]*?\} as const/.exec(CONCIERGE)?.[0] ?? ''
  assert.equal(cardAt.split('calc(calc(100dvh_-_var(--keys-height,0px))_/_var(--ui-zoom,1))').length - 1, 5)
  assert.ok(!cardAt.includes('calc(100dvh_/_var(--ui-zoom,1))'), 'no height left that ignores the keys')
})

test('a finger on a key reaches the desk: its buzz, its other characters when held, the space bar\'s slide', () => {
  // The buzz is the player's word on <html>, asked of the real navigator; the desk only says which kind.
  assert.match(SCREEN_KEYS, /buzz: \(kind\) => \{ buzz\(navigator, buzzLevelOf\(document\.documentElement\.dataset\.buzz\), kind\) \}/)
  assert.match(read('../07_Execute_Actions/access.ts'), /root\.dataset\.buzz = s\.buzz/, 'access.ts writes the word the keys read')
  // What a page shows selected outside a field is offered to Copy; a field's own selection is the desk's to read.
  assert.match(SCREEN_KEYS, /pageSelection: \(\) => \{/)
  // Down tells the desk (buzz, the wait for more), a move picks or slides, up commits; a cancel never types.
  before(SCREEN_KEYS, 'desk.keyDown(id, finger)', 'const onPointerMove', 'the press is told before any move')
  assert.match(SCREEN_KEYS, /if \(more && more\.key === p\.id\) \{ desk\.morePick\(cellAt\(e\.clientX, e\.clientY, p\)\); return \}/)
  assert.match(SCREEN_KEYS, /desk\.caretStep\(dir\)/)
  assert.match(SCREEN_KEYS, /if \(desk\.get\(\)\.more\?\.key === p\.id\) \{ desk\.moreEnd\(commit\); return \}/)
  assert.match(SCREEN_KEYS, /onPointerMove=\{onPointerMove\}/)
  // The row height is the root's, so the bubble above a key is cut from the same measure as the keys.
  assert.match(CSS, /\.sk-root \{[^}]*--sk-row: clamp\(/)
  assert.doesNotMatch(/\.sk-board \{[^}]*\}/.exec(CSS)?.[0] ?? '', /--sk-row:/)
  assert.match(CSS, /\.sk-pop \{[^}]*pointer-events: none;/, 'the bubble never takes the finger from the key under it')
  assert.match(CSS, /\.sk-more \{[^}]*pointer-events: none;/)
})

test('a controller the browser lists is told to the watcher every frame, after the press that showed it', () => {
  // Anything connected in the browser's own list, or a pad the city reads for player 1: mapped or not, used or not.
  assert.match(SCREEN_KEYS, /sense\.attach\(pads\.length > 0 \|\| anyController\(readPadsNow\(\)\)\)/)
  // A pad that arrives holding a button is the device in use (a browser shows a page a pad at that press), though
  // the press itself is no press here: it summons nothing and opens no console.
  assert.match(SCREEN_KEYS, /if \(held === undefined\) \{ arrived = true; if \(mask !== 0\) came = true; continue \}/)
  assert.match(SCREEN_KEYS, /if \(edge\) d\.padPressed\(\)\n\s+if \(edge \|\| came\) sense\.note\('gamepad'\)/)
  before(SCREEN_KEYS, "if (edge || came) sense.note('gamepad')", 'sense.attach(pads.length > 0', 'the pad is the device in use before it is attached, so the keys it opens show its highlight from the start')
  before(SCREEN_KEYS, 'sense.attach(pads.length > 0', "const nowOpen = v.mode === 'open'", 'and the frame reads the keys as the attaching left them')
})

test('a pad\'s first press on keys a finger or a mouse was driving only brings the highlight, and a pad that arrives holding a button types nothing', () => {
  before(SCREEN_KEYS, "const drove = sense.last === 'gamepad' || sense.last === 'headset'", "if (edge || came) sense.note('gamepad')", 'who drove is read before this frame\'s press changes it')
  assert.match(SCREEN_KEYS, /if \(nowOpen !== open \|\| \(nowOpen && \(arrived \|\| \(edge && !drove\)\)\)\) \{ pad\.reset\(\); open = nowOpen \}\n\s+if \(nowOpen\) \{ for \(const ask of pad\.read\(pads, t, pageHand\(\)\)\) d\.padAsk\(ask\) \}/)
})

test('where no city reads the pads, the keys and the pad\'s menu read the browser\'s own, an unmapped one by position', () => {
  assert.match(PAD_NAV, /if \(host !== null && now - host\.polledAt\(\) < HOST_FRESH_MS\) return \{ pads: host\.pads\(\), fresh: true \}\n\s+return \{ pads: loosePads\(readPadsNow\(\) as ArrayLike<GamepadLike \| null>, now, LOOSE\), fresh: false \}/)
  assert.match(PAD_NAV, /if \(!pressesFaceButton\(p\)\) \{ state\.woken\.delete\(p\.index\); continue \}/, 'asleep until one of its first four buttons, as in the city (hal.ts)')
  assert.match(SCREEN_KEYS, /const \{ pads, fresh \} = playerPads\(\)/)
  assert.match(PAD_MENU, /const \{ pads \} = playerPads\(\)/)
})
