// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? The browser smoke's `controls` scenario (tools/browser/smoke.mjs) presses every control
 * action from every input family and checks what each press did. It only means "every" while its list is the
 * city's own: this holds the scenario's list of actions to the ControlAction type the glyph tables are keyed by
 * (07_Execute_Actions/glyphs.ts), each family's table to that list (one labelled check for each action, none twice,
 * none left over), the routine to a check for each action, and the scenario to all four families. It reads the
 * sources as text: the smoke needs a browser, this does not.
 * What breaks if it is removed? A control added to the city, or a family's entry dropped from the smoke, would leave
 * the scenario passing while one control goes unpressed.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8')
const SMOKE = read('../tools/browser/smoke.mjs')
const GLYPHS = read('./07_Execute_Actions/glyphs.ts')

/** The members of glyphs.ts's ControlAction union, in its order. */
const ACTIONS = (() => {
  const m = /export type ControlAction =\s*\n((?:\s*\|[^\n]*\n)+)/.exec(GLYPHS)
  assert.ok(m, 'glyphs.ts declares ControlAction as a union of names')
  return [...m[1].matchAll(/'([a-z]+)'/g)].map((x) => x[1])
})()

/** The smoke's own list. */
const PRESSED = (() => {
  const m = /^const CONTROL_ACTIONS = \[([^\]]*)\]$/m.exec(SMOKE)
  assert.ok(m, 'smoke.mjs keeps its CONTROL_ACTIONS list on one line')
  return [...m[1].matchAll(/'([a-z]+)'/g)].map((x) => x[1])
})()

/** The body of a top-level function of smoke.mjs, from its header to the closing brace in column 0. */
function bodyOf(header: string): string {
  const from = SMOKE.indexOf(`\n${header}`)
  assert.ok(from >= 0, `smoke.mjs has ${header}`)
  const to = SMOKE.indexOf('\n}\n', from)
  assert.ok(to > from, `${header} ends`)
  return SMOKE.slice(from, to)
}

/** A family's table as [action, label] pairs: the entries `action: { label: '...'` of the function's returned object. */
function tableOf(header: string): [string, string][] {
  return [...bodyOf(header).matchAll(/^ {4}(\w+): \{ label: (['`])(.*?)\2,/gm)].map((m) => [m[1], m[3]])
}

const sorted = (list: readonly string[]) => [...list].sort()

test('the scenario\'s list of actions is the city\'s own ControlAction, each once', () => {
  assert.ok(ACTIONS.length >= 15, `${ACTIONS.length} control actions in glyphs.ts`)
  assert.equal(new Set(ACTIONS).size, ACTIONS.length)
  assert.equal(new Set(PRESSED).size, PRESSED.length, 'no action twice in CONTROL_ACTIONS')
  assert.deepEqual(sorted(PRESSED), sorted(ACTIONS), 'a new control action is added to CONTROL_ACTIONS, to pressEveryControl and to each family')
  // Every family of the glyph table is keyed by the same actions, so the type is the whole list.
  for (const family of ['keyboard', 'abxy', 'bayx', 'numbered', 'generic', 'touch']) {
    const row = new RegExp(`^  ${family}: \\{\\n([^}]*)\\}`, 'm').exec(GLYPHS)
    assert.ok(row, `glyphs.ts has the ${family} row`)
    assert.deepEqual(sorted([...row[1].matchAll(/(\w+): '/g)].map((x) => x[1])), sorted(ACTIONS), `the ${family} row names every action`)
  }
})

test('each family\'s table has one labelled check for every action, in the family\'s own name', () => {
  for (const [header, prefix] of [
    ['function keysFamily(p) {', 'controls: keys: '],
    ['function padFamily(p) {', 'controls: pad: '],
    ['function touchFamily(p, who) {', 'controls: ${who} touch: '],
  ] as const) {
    const table = tableOf(header)
    assert.deepEqual(sorted(table.map(([action]) => action)), sorted(PRESSED), `${header} one entry for each action, none twice`)
    for (const [action, label] of table) {
      assert.ok(label.startsWith(prefix), `${header} ${action}: its label begins "${prefix}"`)
      assert.ok(label.length > prefix.length + 12, `${header} ${action}: its label says what the press does`)
    }
    assert.equal(new Set(table.map(([, label]) => label)).size, table.length, `${header} no label twice`)
  }
  // How each entry is pressed is what the routine calls: held (down and up), pressed once (tap), or a look (sweep).
  const HELD = ['move', 'run', 'handbrake', 'throttle', 'brake'], ONCE = ['clock', 'ghost', 'hud', 'ping', 'mic', 'console', 'talk', 'interact', 'reset']
  assert.deepEqual(sorted([...HELD, ...ONCE, 'look']), sorted(PRESSED))
  const routine = bodyOf('async function pressEveryControl(p, family, d) {')
  for (const action of HELD) assert.ok(routine.includes(`d.${action}.down()`) && routine.includes(`d.${action}.up()`), `${action} is held and let go`)
  for (const action of ONCE) assert.ok(routine.includes(`d.${action}.tap()`), `${action} is pressed`)
  assert.ok(routine.includes('d.look.sweep()') && routine.includes('d.console.shut()'))
})

test('the routine checks every action, and counts them at the end', () => {
  const routine = bodyOf('async function pressEveryControl(p, family, d) {')
  for (const action of PRESSED) {
    assert.ok(new RegExp(`\\bsay\\('${action}', `).test(routine), `pressEveryControl has a check of its own for ${action}`)
  }
  // The four actions at the wheel are failed by name when the door did not open, never passed over.
  assert.ok(routine.includes(`for (const action of ['handbrake', 'throttle', 'brake', 'reset']) say(action, false, 'not at the wheel')`))
  // Only a check that passed is counted: an action failed without a press (no car reached, a touch button not found, a
  // menu item never stepped to) is then missing from the count, and the last line fails for it as it says.
  assert.ok(routine.includes('if (check(ok, d[action].label, detail)) pressed.push(action)'), 'a check carries its family\'s label, and is counted only when it passed')
  assert.ok(/const missing = CONTROL_ACTIONS\.filter\(\(a\) => !pressed\.includes\(a\)\)\n {2}check\(missing\.length === 0 && pressed\.length === CONTROL_ACTIONS\.length, `controls: \$\{family\}: every control action was pressed, /.test(routine),
    'the last check fails when an action\'s press was not shown, or one was counted twice')
  // What is held is held by the realm's own clock: a count of frames is no time at all on a fast machine, and a car
  // with nothing holding it had not yet left the quarter metre a held one is allowed.
  assert.ok(routine.includes('await until(`${CTL.at}.t >= ${k0.t + 1}`, 30_000)'), 'the handbrake is held against the throttle for a second of the realm\'s clock')
  // The microphone is waited for until it has settled at the other of its two states, never at the first change.
  assert.ok(routine.includes("mic0 === 'Microphone muted' ? 'Microphone listening' : 'Microphone muted'"), 'the microphone must settle open or muted, the other of the two')
})

test('a ping is told by its number, so an older one going out in the same moment hides nothing', () => {
  const source = /^ {2}ping: '(.*)',$/m.exec(SMOKE)
  assert.ok(source, 'CTL.ping is one expression on one line')
  /** The expression as the page would answer it with these pings standing. */
  const newest = (pings: { id: number }[] | undefined): number =>
    (new Function('window', `return ${source[1]}`) as (w: unknown) => number)({ __SIM__: { snapshot: () => ({ output: { pings } }) } })
  assert.equal(newest(undefined), 0, 'nothing pinged yet: the page leaves the list out')
  assert.equal(newest([]), 0)
  assert.equal(newest([{ id: 1 }]), 1)
  // Seen in Firefox on 27 December 2026: the keys' ping (1) went out as the pad's (2) landed, one standing either way.
  assert.ok(newest([{ id: 2 }]) > newest([{ id: 1 }]))
  assert.ok(newest([{ id: 3 }, { id: 4 }]) > newest([{ id: 3 }]))
  assert.ok(!(newest([{ id: 1 }]) > newest([{ id: 1 }])), 'a press that left nothing is still no ping')
  assert.ok(bodyOf('async function pressEveryControl(p, family, d) {').includes('const pinged = await until(`${CTL.ping} > ${p0}`)'))
})

test('the scenario runs the routine for all four families: keys and a pad on a desktop, touch on both phones', () => {
  const from = SMOKE.indexOf('\n  async controls(chrome, origin) {\n')
  assert.ok(from > 0, 'smoke.mjs has the controls scenario')
  const scenario = SMOKE.slice(from, SMOKE.indexOf('\n  },\n', from))
  // (Whole lines of the scenario's own code: a call in a comment runs nothing.)
  const calls = [...scenario.matchAll(/^ {6}await pressEveryControl\(p, '([^']+)', (\w+)\(p(?:, '(\w+)')?\)\)$/gm)].map((m) => [m[1], m[2], m[3] ?? ''])
  assert.deepEqual(calls, [['keys', 'keysFamily', ''], ['pad', 'padFamily', ''], ['iPhone touch', 'touchFamily', 'iPhone'], ['Android touch', 'touchFamily', 'Android']])
  // Each family runs under the device it is for: the plain desktop, the iPhone profile, the Android profile.
  assert.ok(/let p = await open\(chrome, \{ args: FAKE_MIC \}\)[\s\S]*'keys'[\s\S]*'pad'[\s\S]*p = await open\(chrome, \{ mobile: true, args: FAKE_MIC \}\)[\s\S]*'iPhone touch'[\s\S]*p = await androidPhone\(chrome, FAKE_MIC\)[\s\S]*'Android touch'/.test(scenario))
  assert.equal([...scenario.matchAll(/^ {6}p\.health\('controls, /gm)].length, 3, 'each of the three pages ends with the health checks')
  // The mouse looks two ways, and each is told from the other: captured after a click on the city (a check of the
  // scenario's own, before the keys' routine), and as a drag with the lock let go and read again (the keys' look).
  const lock = scenario.indexOf("'controls: keys: a click on the city captures the mouse, and the captured mouse turns the head with no button held'")
  assert.ok(lock > 0 && lock < scenario.indexOf("await pressEveryControl(p, 'keys', keysFamily(p))"), 'the captured mouse is checked before the keys take their turn')
  assert.ok(scenario.includes("document.pointerLockElement?.tagName === 'CANVAS' && window.__SIM__.engine.input.locked === true"), 'captured by the document\'s word and the page\'s own')
  const keys = bodyOf('function keysFamily(p) {'), drag = bodyOf('async function dragLook(p, rise = 0) {')
  assert.ok(keys.includes('sweep: () => dragLook(p) }'), 'the keys\' look is the drag')
  assert.ok(drag.includes('document.exitPointerLock()') && drag.includes('window.__SIM__.engine.input.locked === false') && drag.includes("return await p.eval('document.pointerLockElement === null')"),
    'the drag is a look with the mouse free, before it and after')
  // Both press where the page says the city itself shows: Sloane's card stands in the middle of a desktop window.
  assert.ok(scenario.includes('await p.eval(BARE_CITY)') && drag.includes('await p.eval(BARE_CITY)'), 'the mouse presses on bare city, never at a fixed place')
})
