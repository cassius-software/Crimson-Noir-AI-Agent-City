// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the evidence for the accessibility settings and their arithmetic (access.ts): what is
 * kept and read back, what the URL sets for one visit, when high contrast is in force, the console's words, the Menu's
 * toggle and cycle, the colour-vision matrices (a grey through every filter is that grey, the pair a viewer confuses
 * is pulled apart), what is written onto the page's root, and the console's bridge.
 * What breaks if it is removed? A kept setting could read as another, a filter could tint the greys or do nothing.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  ACCESS_DEFAULTS, ACCESS_FIELDS, ACCESS_KEY, CAPTION_PX, CVD_SIM, DALTON_K, IDENTITY, SCALES, accessBridge, accessFromQuery, accessStatus,
  applyAccess, applyGlass, glassFlat, glassOf, glassTurns, keepAccess, applyMat3, cycleScale, highContrast, loadAccess, nextScale, saveAccess, solidGlass, toggleContrast, toggleFade, toggleGlass, visionMatrix, visionWord, withAccess,
  GLASS_SETTINGS, PLAIN_MACHINE,
  type AccessSettings, type KeyStore, type Mat3,
} from './access.ts'

const store = (init: Record<string, string> = {}): KeyStore & { map: Map<string, string> } => {
  const map = new Map(Object.entries(init))
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => { map.set(k, v) }, removeItem: (k) => { map.delete(k) } }
}
const near = (a: readonly number[], b: readonly number[], eps = 1e-6): boolean => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < eps)
const rowSums = (m: Mat3): number[] => [0, 1, 2].map((r) => m[r * 3] + m[r * 3 + 1] + m[r * 3 + 2])

test('kept settings: the defaults without a store or a record, or with anything odd; a record field by field, an unknown value as its default; save then load is the identity', () => {
  assert.equal(loadAccess(null), ACCESS_DEFAULTS)
  assert.equal(loadAccess(store()), ACCESS_DEFAULTS)
  assert.equal(loadAccess(store({ [ACCESS_KEY]: 'not json' })), ACCESS_DEFAULTS)
  assert.equal(loadAccess(store({ [ACCESS_KEY]: JSON.stringify({ v: 2, contrast: 'high' }) })), ACCESS_DEFAULTS, 'another version')
  assert.equal(loadAccess(store({ [ACCESS_KEY]: `{"v":1,"contrast":"high","pad":"${'x'.repeat(300)}"}` })), ACCESS_DEFAULTS, 'too long to be ours')
  assert.deepEqual(
    loadAccess(store({ [ACCESS_KEY]: JSON.stringify({ v: 1, contrast: 'high', vision: 'sepia', scale: 150, captions: 'huge' }) })),
    { ...ACCESS_DEFAULTS, contrast: 'high', scale: 150, captions: 'huge' }, 'an unknown value reads as its default, the rest kept',
  )
  assert.equal(loadAccess(store({ [ACCESS_KEY]: JSON.stringify({ v: 1, scale: 160 }) })).scale, 100, 'a scale off the steps')
  const s = store()
  const next: AccessSettings = { contrast: 'normal', vision: 'tritan', scale: 200, captions: 'large', dwell: true, scan: true, pad: 'left', announce: false, keys: 'on', buzz: 'strong', fade: false, glass: 'off' }
  assert.deepEqual(loadAccess(store({ [ACCESS_KEY]: JSON.stringify({ v: 1, dwell: 'yes', scan: 1, pad: 'feet', announce: false, keys: 'always', buzz: 'hard' }) })), { ...ACCESS_DEFAULTS, announce: false }, 'the hands\' fields: booleans, a hand, a keys word and a buzz word, or the defaults')
  assert.equal(loadAccess(store({ [ACCESS_KEY]: JSON.stringify({ v: 1, keys: 'off' }) })).keys, 'off')
  assert.equal(loadAccess(store({ [ACCESS_KEY]: JSON.stringify({ v: 1, buzz: 'off' }) })).buzz, 'off')
  assert.equal(loadAccess(store({ [ACCESS_KEY]: JSON.stringify({ v: 1, keys: 'on' }) })).buzz, 'medium', 'a record kept before the buzz was a setting reads as the default')
  assert.equal(loadAccess(store({ [ACCESS_KEY]: JSON.stringify({ v: 1, fade: false }) })).fade, false, 'the quiet screen switched off is kept')
  assert.equal(loadAccess(store({ [ACCESS_KEY]: JSON.stringify({ v: 1, glass: 'on' }) })).glass, 'on', 'the glass is kept')
  assert.equal(loadAccess(store({ [ACCESS_KEY]: JSON.stringify({ v: 1, glass: 'frosted' }) })).glass, 'auto', 'a glass word that is not one reads as auto')
  assert.equal(loadAccess(store({ [ACCESS_KEY]: JSON.stringify({ v: 1, contrast: 'high' }) })).glass, 'auto', 'settings kept before the glass had a switch read as auto')
  assert.equal(loadAccess(store({ [ACCESS_KEY]: JSON.stringify({ v: 1, fade: 'never' }) })).fade, true, 'a fade that is no boolean reads as the default: on')
  // The longest record the settings can make is well inside the length a record is trusted at (256).
  saveAccess({ contrast: 'normal', vision: 'protan', scale: 200, captions: 'normal', dwell: false, scan: false, pad: 'right', announce: false, keys: 'auto', buzz: 'medium', fade: false, glass: 'auto' }, s)
  assert.ok(s.map.get(ACCESS_KEY)!.length < 216, `${s.map.get(ACCESS_KEY)!.length} characters`)
  saveAccess(next, s)
  assert.deepEqual(loadAccess(s), next)
  assert.ok(Object.isFrozen(loadAccess(s)))
  assert.deepEqual(JSON.parse(s.map.get(ACCESS_KEY)!), { v: 1, ...next })
  const blocked: KeyStore = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') }, removeItem: () => {} }
  assert.equal(loadAccess(blocked), ACCESS_DEFAULTS)
  assert.doesNotThrow(() => saveAccess(next, blocked))
  assert.doesNotThrow(() => saveAccess(next, null))
})

test('the URL for one visit: each option over the kept settings, ?ui rounded to the nearest step, anything else left as it was (the same object back)', () => {
  const q = (s: string) => new URLSearchParams(s)
  assert.equal(accessFromQuery(q(''), ACCESS_DEFAULTS), ACCESS_DEFAULTS, 'nothing asked: the same object')
  assert.equal(accessFromQuery(q('contrast=loud&vision=x&ui=abc&captions=0'), ACCESS_DEFAULTS), ACCESS_DEFAULTS, "nothing valid (captions=0 is the strip's own switch)")
  assert.deepEqual(accessFromQuery(q('contrast=high&vision=deutan&ui=150&captions=huge')), { ...ACCESS_DEFAULTS, contrast: 'high', vision: 'deutan', scale: 150, captions: 'huge' })
  assert.deepEqual(accessFromQuery(q('dwell=1&scan=on&pad=right&announce=0')), { ...ACCESS_DEFAULTS, dwell: true, scan: true, pad: 'right', announce: false })
  assert.deepEqual(accessFromQuery(q('dwell=maybe&pad=feet&announce=&keys=always'), ACCESS_DEFAULTS), ACCESS_DEFAULTS, 'words that are neither on nor off, a hand that is not one and a keys word that is not one change nothing')
  assert.deepEqual(accessFromQuery(q('keys=on')), { ...ACCESS_DEFAULTS, keys: 'on' })
  assert.deepEqual(accessFromQuery(q('glass=off')), { ...ACCESS_DEFAULTS, glass: 'off' })
  assert.deepEqual(accessFromQuery(q('glass=ON')), { ...ACCESS_DEFAULTS, glass: 'on' }, 'any case')
  assert.deepEqual(accessFromQuery(q('glass=0')), { ...ACCESS_DEFAULTS, glass: 'off' }, 'the off words')
  assert.deepEqual(accessFromQuery(q('glass=1')), { ...ACCESS_DEFAULTS, glass: 'on' }, 'and the on words')
  assert.deepEqual(accessFromQuery(q('glass=auto'), { ...ACCESS_DEFAULTS, glass: 'off' }), ACCESS_DEFAULTS, 'auto over a kept off')
  assert.equal(accessFromQuery(q('glass=frosted&glass2=on'), ACCESS_DEFAULTS), ACCESS_DEFAULTS, 'a word that is not one changes nothing')
  assert.deepEqual(accessFromQuery(q('keys=off'), { ...ACCESS_DEFAULTS, keys: 'on' }), { ...ACCESS_DEFAULTS, keys: 'off' })
  assert.deepEqual(accessFromQuery(q('buzz=strong')), { ...ACCESS_DEFAULTS, buzz: 'strong' })
  assert.deepEqual(accessFromQuery(q('buzz=off'), { ...ACCESS_DEFAULTS, buzz: 'light' }), { ...ACCESS_DEFAULTS, buzz: 'off' })
  assert.equal(accessFromQuery(q('buzz=1'), ACCESS_DEFAULTS), ACCESS_DEFAULTS, 'a buzz word that is not one changes nothing')
  assert.deepEqual(accessFromQuery(q('fade=0')), { ...ACCESS_DEFAULTS, fade: false }, 'the quiet screen off for one visit')
  assert.deepEqual(accessFromQuery(q('fade=on'), { ...ACCESS_DEFAULTS, fade: false }), ACCESS_DEFAULTS, 'and on over a kept off')
  assert.equal(accessFromQuery(q('fade=slowly'), ACCESS_DEFAULTS), ACCESS_DEFAULTS, 'a fade word that is neither changes nothing')
  assert.deepEqual(accessFromQuery(q('dwell=0&scan=false'), { ...ACCESS_DEFAULTS, dwell: true, scan: true }), ACCESS_DEFAULTS, 'off over a kept on')
  assert.ok(Object.isFrozen(accessFromQuery(q('ui=125'))))
  assert.equal(accessFromQuery(q('ui=140')).scale, 150)
  assert.equal(accessFromQuery(q('ui=112')).scale, 100)
  assert.equal(accessFromQuery(q('ui=112.5')).scale, 100, 'a tie goes to the smaller step')
  assert.equal(accessFromQuery(q('ui=900')).scale, 200)
  assert.equal(accessFromQuery(q('ui=0')).scale, 100)
  assert.equal(accessFromQuery(q('ui='), { ...ACCESS_DEFAULTS, scale: 150 }).scale, 150, 'an empty number is none: the kept size holds')
  assert.equal(accessFromQuery(q('ui=%20'), { ...ACCESS_DEFAULTS, scale: 150 }).scale, 150, 'a blank number is none too')
  const kept: AccessSettings = { ...ACCESS_DEFAULTS, contrast: 'normal', vision: 'protan', scale: 125, captions: 'large' }
  assert.deepEqual(accessFromQuery(q('vision=none'), kept), { ...kept, vision: 'none' }, 'one option over the kept ones')
  assert.equal(accessFromQuery(q('vision=protan'), kept), kept, 'the kept value asked again: the same object')
})

test("high contrast: the setting, or the system's switch under auto; the Menu's toggle turns off whichever is on; the scale cycles round from the top", () => {
  assert.equal(highContrast(ACCESS_DEFAULTS, false), false)
  assert.equal(highContrast(ACCESS_DEFAULTS, true), true)
  assert.equal(highContrast({ ...ACCESS_DEFAULTS, contrast: 'normal' }, true), false, 'normal overrides the system')
  assert.equal(highContrast({ ...ACCESS_DEFAULTS, contrast: 'high' }, false), true)
  assert.equal(toggleContrast(ACCESS_DEFAULTS, true).contrast, 'normal', 'on by the system: the toggle turns it off')
  assert.equal(toggleContrast(ACCESS_DEFAULTS, false).contrast, 'high')
  assert.equal(toggleContrast({ ...ACCESS_DEFAULTS, contrast: 'high' }, false).contrast, 'normal')
  assert.equal(toggleContrast({ ...ACCESS_DEFAULTS, contrast: 'normal' }, true).contrast, 'high')
  assert.ok(Object.isFrozen(toggleContrast(ACCESS_DEFAULTS, false)))
  assert.deepEqual(SCALES, [100, 125, 150, 175, 200])
  assert.equal(nextScale(100), 125)
  assert.equal(nextScale(200), 100, 'round again from the top')
  let s = ACCESS_DEFAULTS
  const seen: number[] = []
  for (let i = 0; i < SCALES.length; i++) {
    s = cycleScale(s)
    seen.push(s.scale)
  }
  assert.deepEqual(seen, [125, 150, 175, 200, 100])
  assert.ok(Object.isFrozen(s))
  assert.equal(s.vision, ACCESS_DEFAULTS.vision, 'the other fields ride along')
})

test("withAccess: each field from the console's words, case, blanks and a trailing % forgiven; a bad value or field is the error line and nothing else", () => {
  assert.deepEqual(withAccess(ACCESS_DEFAULTS, 'contrast', 'HIGH'), { ...ACCESS_DEFAULTS, contrast: 'high' })
  assert.deepEqual(withAccess(ACCESS_DEFAULTS, 'vision', 'tritan'), { ...ACCESS_DEFAULTS, vision: 'tritan' })
  assert.deepEqual(withAccess(ACCESS_DEFAULTS, 'text', '175%'), { ...ACCESS_DEFAULTS, scale: 175 })
  assert.deepEqual(withAccess(ACCESS_DEFAULTS, ' Captions ', 'large'), { ...ACCESS_DEFAULTS, captions: 'large' })
  assert.deepEqual(withAccess(ACCESS_DEFAULTS, 'contrast', 'auto'), ACCESS_DEFAULTS)
  assert.ok(Object.isFrozen(withAccess(ACCESS_DEFAULTS, 'text', '125')))
  assert.equal(withAccess(ACCESS_DEFAULTS, 'contrast', 'loud'), 'access: contrast is one of auto, high, normal')
  assert.equal(withAccess(ACCESS_DEFAULTS, 'vision', 'sepia'), 'access: vision is one of none, protan, deutan, tritan')
  assert.equal(withAccess(ACCESS_DEFAULTS, 'text', '160'), 'access: text is one of 100, 125, 150, 175, 200 (percent)')
  assert.equal(withAccess(ACCESS_DEFAULTS, 'text', ''), 'access: text is one of 100, 125, 150, 175, 200 (percent)', 'an empty number is not 0')
  assert.equal(withAccess(ACCESS_DEFAULTS, 'captions', 'big'), 'access: captions is one of normal, large, huge')
  assert.equal(withAccess(ACCESS_DEFAULTS, 'font', '12'), "access: nothing to set called 'font': contrast, vision, text, captions, dwell, scan, pad, announce, keys, buzz, fade, glass")
  assert.deepEqual([...ACCESS_FIELDS], ['contrast', 'vision', 'text', 'captions', 'dwell', 'scan', 'pad', 'announce', 'keys', 'buzz', 'fade', 'glass'])
  assert.deepEqual(withAccess(ACCESS_DEFAULTS, 'buzz', ' Strong '), { ...ACCESS_DEFAULTS, buzz: 'strong' })
  assert.deepEqual(withAccess(ACCESS_DEFAULTS, 'buzz', 'off'), { ...ACCESS_DEFAULTS, buzz: 'off' })
  assert.equal(withAccess(ACCESS_DEFAULTS, 'buzz', 'on'), 'access: buzz is one of off, light, medium, strong')
  assert.deepEqual(withAccess(ACCESS_DEFAULTS, 'fade', 'OFF'), { ...ACCESS_DEFAULTS, fade: false })
  assert.equal(withAccess(ACCESS_DEFAULTS, 'fade', 'slow'), 'access: fade is on or off')
  assert.deepEqual(toggleFade(ACCESS_DEFAULTS), { ...ACCESS_DEFAULTS, fade: false })
  assert.deepEqual(toggleFade(toggleFade(ACCESS_DEFAULTS)), ACCESS_DEFAULTS)
  assert.ok(Object.isFrozen(toggleFade(ACCESS_DEFAULTS)))
  assert.deepEqual(withAccess(ACCESS_DEFAULTS, 'glass', 'Off'), { ...ACCESS_DEFAULTS, glass: 'off' })
  assert.deepEqual(withAccess({ ...ACCESS_DEFAULTS, glass: 'off' }, 'glass', 'auto'), ACCESS_DEFAULTS)
  assert.equal(withAccess(ACCESS_DEFAULTS, 'glass', 'frosted'), 'access: glass is one of auto, on, off')
  assert.deepEqual([...GLASS_SETTINGS], ['auto', 'on', 'off'])
  assert.deepEqual(withAccess(ACCESS_DEFAULTS, 'keys', 'ON'), { ...ACCESS_DEFAULTS, keys: 'on' })
  assert.equal(withAccess(ACCESS_DEFAULTS, 'keys', 'always'), 'access: keys is one of auto, on, off')
  assert.deepEqual(withAccess(ACCESS_DEFAULTS, 'dwell', 'ON'), { ...ACCESS_DEFAULTS, dwell: true })
  assert.deepEqual(withAccess(ACCESS_DEFAULTS, 'scan', '1'), { ...ACCESS_DEFAULTS, scan: true })
  assert.deepEqual(withAccess({ ...ACCESS_DEFAULTS, announce: true }, 'announce', 'off'), { ...ACCESS_DEFAULTS, announce: false })
  assert.deepEqual(withAccess(ACCESS_DEFAULTS, 'pad', 'Left'), { ...ACCESS_DEFAULTS, pad: 'left' })
  assert.equal(withAccess(ACCESS_DEFAULTS, 'dwell', 'maybe'), 'access: dwell is on or off')
  assert.equal(withAccess(ACCESS_DEFAULTS, 'pad', 'feet'), 'access: pad is one of both, left, right')
})

test('the colour-vision matrices: every simulation row sums to one; the filter is the identity for none and I + K(I − M) otherwise, so a grey passes unchanged; red keeps its red and gains green and blue for a protan or deutan viewer, blue keeps its blue and gains red and green for a tritan; the words name the viewer', () => {
  assert.equal(visionMatrix('none'), IDENTITY)
  assert.deepEqual([...IDENTITY], [1, 0, 0, 0, 1, 0, 0, 0, 1])
  assert.deepEqual([...DALTON_K.protan], [0, 0, 0, 0.7, 1, 0, 0.7, 0, 1])
  assert.equal(DALTON_K.deutan, DALTON_K.protan, 'the same shift for the two red-green viewers')
  assert.deepEqual([...DALTON_K.tritan], [1, 0, 0.7, 0, 1, 0.7, 0, 0, 0])
  for (const v of ['protan', 'deutan', 'tritan'] as const) {
    assert.ok(near(rowSums(CVD_SIM[v]), [1, 1, 1], 1e-5), `${v}: a grey is simulated as that grey`)
    const t = visionMatrix(v)
    assert.notEqual(t, IDENTITY)
    assert.ok(near(rowSums(t), [1, 1, 1], 1e-5), `${v}: the filter keeps every grey`)
    assert.ok(near(applyMat3(t, [0.5, 0.5, 0.5]), [0.5, 0.5, 0.5], 1e-5))
    assert.ok(near(applyMat3(t, [0, 0, 0]), [0, 0, 0]))
    // By hand, element by element: T = I + K·(I − M).
    const m = CVD_SIM[v], k = DALTON_K[v]
    const d = IDENTITY.map((x, i) => x - m[i])
    const expected = IDENTITY.map((x, i) => {
      const r = Math.floor(i / 3), c = i % 3
      return x + k[r * 3] * d[c] + k[r * 3 + 1] * d[3 + c] + k[r * 3 + 2] * d[6 + c]
    })
    assert.ok(near(t, expected), `${v}: the filter is the formula`)
    assert.match(visionWord(v), new RegExp(`^${v} \\(`))
  }
  for (const v of ['protan', 'deutan'] as const) {
    const out = applyMat3(visionMatrix(v), [1, 0, 0])
    assert.ok(Math.abs(out[0] - 1) < 1e-6, `${v}: red kept (the shift's first row is zero)`)
    assert.ok(out[1] > 0.1 && out[2] > 0.1, `${v}: red gains green and blue: ${out.join(', ')}`)
    const green = applyMat3(visionMatrix(v), [0, 1, 0])
    assert.ok(green[1] < 0.95 && green[0] < 1e-6, `${v}: green is pulled the other way: ${green.join(', ')}`)
  }
  const blue = applyMat3(visionMatrix('tritan'), [0, 0, 1])
  assert.ok(Math.abs(blue[2] - 1) < 1e-6, 'tritan: blue kept')
  assert.ok(blue[0] > 0.1 && blue[1] > 0.1, `tritan: blue gains red and green: ${blue.join(', ')}`)
  const yellow = applyMat3(visionMatrix('tritan'), [1, 1, 0])
  assert.ok(yellow[0] < 0.9 && yellow[1] < 0.9 && Math.abs(yellow[2]) < 1e-6, `tritan: yellow is pulled the other way: ${yellow.join(', ')}`)
  assert.equal(visionWord('none'), "none (the camera's colours)")
})

test('applyAccess writes data-contrast and --ui-zoom onto the root; the status lines; the bridge reads and writes through, hands back the field\'s line or the error, and the defaults', () => {
  const root = { dataset: {} as { contrast?: string; pad?: string; keys?: string; assist?: string; buzz?: string }, style: { vars: {} as Record<string, string>, setProperty(n: string, v: string) { this.vars[n] = v } } }
  applyAccess(ACCESS_DEFAULTS, false, root)
  assert.equal(root.dataset.contrast, 'normal')
  assert.equal(root.style.vars['--ui-zoom'], '1')
  applyAccess({ ...ACCESS_DEFAULTS, scale: 150 }, true, root)
  assert.equal(root.dataset.contrast, 'high')
  assert.equal(root.style.vars['--ui-zoom'], '1.5')
  assert.equal(root.dataset.pad, 'both')
  applyAccess({ ...ACCESS_DEFAULTS, contrast: 'normal', scale: 125, pad: 'left' }, true, root)
  assert.equal(root.dataset.contrast, 'normal')
  assert.equal(root.style.vars['--ui-zoom'], '1.25')
  assert.equal(root.dataset.pad, 'left', 'the hand the ways out of a stopped city read')
  assert.equal(root.dataset.keys, 'auto', 'the setting the on-screen keys read')
  assert.equal(root.dataset.buzz, 'medium', 'and how hard they buzz')
  assert.equal(root.dataset.assist, '', 'and the hands they serve: none')
  applyAccess({ ...ACCESS_DEFAULTS, keys: 'off', buzz: 'off', scan: true, dwell: true }, false, root)
  assert.equal(root.dataset.keys, 'off')
  assert.equal(root.dataset.buzz, 'off')
  assert.equal(root.dataset.assist, 'scan dwell')
  assert.equal((root.dataset as Record<string, string>).scan, undefined, 'never data-scan, which marks the control the scan offers')

  const lines = accessStatus({ ...ACCESS_DEFAULTS, vision: 'deutan', scale: 175, captions: 'huge', pad: 'left' }, true)
  assert.equal(lines.length, 13)
  assert.match(lines[0], /^contrast {2}auto \(the system asks for more: high\) {2}\(access contrast auto\|high\|normal\)$/)
  assert.match(lines[1], /^vision {4}deutan \(green weak or blind\)/)
  assert.match(lines[2], /^text {6}175 % {2}\(access text 100\|125\|150\|175\|200\)$/)
  assert.match(lines[3], /^captions {2}huge, 24 px/)
  assert.match(lines[4], /^dwell {5}off {2}\(access dwell on\|off\)$/)
  assert.match(lines[5], /^scan {6}off {2}\(access scan on\|off\)$/)
  assert.match(lines[6], /^pad {7}left hand: its stick moves, with L1 held it looks; select runs, start pings {2}\(access pad both\|left\|right\)$/)
  assert.match(lines[7], /^announce {2}on: the district, a vehicle beside you, a seat and the toasts are read {2}\(access announce on\|off\)$/)
  assert.match(lines[8], /^keys {6}auto: on screen for a pad, a switch, a resting pointer, and a phone at the prompt {2}\(access keys auto\|on\|off\)$/)
  assert.match(accessStatus({ ...ACCESS_DEFAULTS, keys: 'on' }, false)[8], /^keys {6}on: on screen for every field {2}/)
  assert.match(accessStatus({ ...ACCESS_DEFAULTS, keys: 'off' }, false)[8], /^keys {6}off: never on screen {2}/)
  assert.match(lines[9], /^buzz {6}medium: the phone buzzes 18 ms under a finger on an on-screen key, where its browser lets a page {2}\(access buzz off\|light\|medium\|strong\)$/)
  assert.match(accessStatus({ ...ACCESS_DEFAULTS, buzz: 'strong' }, false)[9], /^buzz {6}strong: the phone buzzes 30 ms /)
  assert.match(accessStatus({ ...ACCESS_DEFAULTS, buzz: 'off' }, false)[9], /^buzz {6}off: a finger on an on-screen key is not answered on the hand {2}/)
  // The quiet screen: its switch, and what holds it off while it is on (lines[10] is under a system asking for more contrast).
  assert.match(lines[10], /^fade {6}on: the interface rests, faded, while nothing needs it \(held off now by high contrast\) {2}\(access fade on\|off\)$/)
  assert.match(accessStatus(ACCESS_DEFAULTS, false)[10], /^fade {6}on: the interface rests, faded, while nothing needs it {2}\(access fade on\|off\)$/)
  assert.match(accessStatus({ ...ACCESS_DEFAULTS, scan: true, dwell: true }, false)[10], /^fade {6}on: [^(]*\(held off now by scan, dwell\) {2}/)
  assert.match(accessStatus({ ...ACCESS_DEFAULTS, fade: false, scan: true }, true)[10], /^fade {6}off: every panel and control stays at full strength {2}\(access fade on\|off\)$/, 'switched off, nothing is said to hold it')
  assert.match(lines[11], /^glass {5}auto: solid ink, nothing blurred \(high contrast draws every panel flat black\) {2}\(access glass auto\|on\|off\)$/, 'the system asks for more contrast, so every panel is flat')
  assert.match(accessStatus(ACCESS_DEFAULTS, false)[11], /^glass {5}auto: the city blurred behind every panel {2}\(access glass auto\|on\|off\)$/, 'no machine named: one that blurs')
  assert.ok(lines[12].includes(ACCESS_KEY) && lines[12].includes('?contrast= ?vision= ?ui= ?captions= ?dwell= ?scan= ?pad= ?announce= ?keys= ?buzz= ?fade= ?glass='))
  // One line a field, in the fields' order: the bridge answers a change with the line at the field's place.
  assert.equal(lines.length, ACCESS_FIELDS.length + 1)
  ACCESS_FIELDS.forEach((f, i) => assert.ok(lines[i].startsWith(`${f} `), `line ${i} is ${f}'s`))
  assert.match(accessStatus({ ...ACCESS_DEFAULTS, dwell: true, scan: true, pad: 'right', announce: false }, false).slice(4, 8).join('\n'), /^dwell {5}on: a pointer resting[^\n]*\nscan {6}on: the controls are offered[^\n]*\npad {7}right hand: its stick moves, with R1 held[^\n]*\nannounce {2}off/)
  assert.match(accessStatus(ACCESS_DEFAULTS, false)[0], /^contrast {2}auto \(the system asks for no more: normal\)/)
  assert.doesNotMatch(accessStatus({ ...ACCESS_DEFAULTS, contrast: 'high' }, false)[0], /the system/, 'a set contrast says nothing of the system')
  assert.deepEqual(CAPTION_PX, { normal: 13, large: 18, huge: 24 })

  let held: AccessSettings = ACCESS_DEFAULTS
  const writes: AccessSettings[] = []
  const wholes: boolean[] = []
  let note: string | null = null
  const b = accessBridge(() => held, () => false, (n, whole) => { held = n; writes.push(n); wholes.push(whole === true) }, () => note)
  assert.ok(Object.isFrozen(b))
  assert.deepEqual(b.status(), accessStatus(ACCESS_DEFAULTS, false))
  assert.deepEqual(b.set('vision', 'protan'), { line: accessStatus({ ...ACCESS_DEFAULTS, vision: 'protan' }, false)[1] })
  assert.equal(held.vision, 'protan')
  assert.deepEqual(b.set('text', '300'), { error: 'access: text is one of 100, 125, 150, 175, 200 (percent)' })
  assert.equal(writes.length, 1, 'an error writes nothing')
  assert.deepEqual(b.set(' TEXT ', '125'), { line: accessStatus({ ...ACCESS_DEFAULTS, vision: 'protan', scale: 125 }, false)[2] })
  assert.equal(held.scale, 125)
  assert.deepEqual(b.set('pad', 'right'), { line: accessStatus({ ...ACCESS_DEFAULTS, vision: 'protan', scale: 125, pad: 'right' }, false)[6] }, 'the later fields find their own line')
  assert.equal(held.pad, 'right')
  assert.deepEqual(b.set('keys', 'off'), { line: accessStatus({ ...ACCESS_DEFAULTS, vision: 'protan', scale: 125, pad: 'right', keys: 'off' }, false)[8] }, 'and the keys theirs')
  assert.equal(held.keys, 'off')
  assert.deepEqual(b.set('buzz', 'light'), { line: accessStatus({ ...ACCESS_DEFAULTS, vision: 'protan', scale: 125, pad: 'right', keys: 'off', buzz: 'light' }, false)[9] }, 'and the buzz its own')
  assert.equal(held.buzz, 'light')
  assert.deepEqual(b.set('fade', 'off'), { line: accessStatus({ ...ACCESS_DEFAULTS, vision: 'protan', scale: 125, pad: 'right', keys: 'off', buzz: 'light', fade: false }, false)[10] }, 'and the quiet screen its own')
  assert.equal(held.fade, false)
  assert.deepEqual(b.set('glass', 'off'), { line: 'glass     off: solid ink, nothing blurred  (access glass auto|on|off)' }, 'and the glass its own')
  assert.equal(held.glass, 'off')
  note = 'needs the post-processing chain, which ?post=0 turned off'
  assert.match(b.status()[1], /^vision {4}protan[^\n]*, but not drawn now: it needs the post-processing chain, which \?post=0 turned off {2}\(access vision/, 'a filter the chain cannot draw says so')
  assert.match(b.reset(), /^access: the defaults/)
  assert.equal(held, ACCESS_DEFAULTS)
  assert.match(b.reset(), /a medium buzz, auto-fade on, glass by the machine\)$/)
  assert.equal(writes.length, 9)
  assert.deepEqual(wholes, [false, false, false, false, false, false, false, true, true], 'a reset is kept whole; a change only by its field')
  assert.doesNotMatch(b.status()[1], /not drawn/, 'no filter, nothing to say')
})

test('a change keeps only the fields it changes: a setting the URL gave for one visit is not written down by a later switch', () => {
  const kept: AccessSettings = { ...ACCESS_DEFAULTS, scale: 150 }
  const live = accessFromQuery(new URLSearchParams('?ui=200&vision=deutan'), kept)
  assert.equal(live.scale, 200)
  const next = { ...live, contrast: 'high' as const }
  assert.deepEqual(keepAccess(kept, live, next), { ...kept, contrast: 'high' }, 'the contrast is kept; the visit\'s text size and filter are not')
  assert.deepEqual(keepAccess(kept, live, { ...live, scale: 125 }), { ...kept, scale: 125 }, 'a field set again is kept, whatever the URL said')
  assert.deepEqual(keepAccess(kept, live, live), kept, 'nothing changed, nothing new kept')
})

test('the glass: solid with no city, by the player\'s setting otherwise, auto by the profile; the root says so with one attribute', () => {
  const lite = { lite: true }, full = { lite: false }
  for (const setting of GLASS_SETTINGS) assert.equal(glassOf(setting, null), 'solid', `${setting}: nothing lies behind a card with no city`)
  assert.equal(glassOf('auto', lite), 'solid', 'the lite profile has no frame to spare')
  assert.equal(glassOf('auto', full), 'glass')
  assert.equal(glassOf('on', lite), 'clear', 'the player asked for it, even on the lite profile')
  assert.equal(glassOf('on', full), 'clear')
  assert.equal(glassOf('off', full), 'solid')
  const root: { dataset: { glass?: string; contrast?: string } } = { dataset: { contrast: 'normal' } }
  applyGlass('glass', root)
  assert.ok(!('glass' in root.dataset), 'blurred is the stylesheet\'s own default: no attribute')
  applyGlass('solid', root)
  assert.equal(root.dataset.glass, 'solid')
  applyGlass('clear', root)
  assert.equal(root.dataset.glass, 'clear', 'the player\'s own: blurred even where the system asks for less transparency')
  applyGlass('solid', root)
  assert.equal(root.dataset.glass, 'solid')
  applyGlass('glass', root)
  assert.ok(!('glass' in root.dataset), 'and it is taken away again, not left as another word')
  assert.equal(root.dataset.contrast, 'normal', 'nothing else on the root is touched')
})

test('the glass as it will be drawn: the setting, the profile, the system\'s switches, high contrast and a browser that cannot blur; the Menu\'s switch turns what is seen', () => {
  const auto = ACCESS_DEFAULTS, on = { ...ACCESS_DEFAULTS, glass: 'on' as const }, off = { ...ACCESS_DEFAULTS, glass: 'off' as const }
  const m = (lite: boolean | null, lessClear = false, blur = true, forced = false) => ({ lite, lessClear, blur, forced })
  assert.deepEqual(PLAIN_MACHINE, m(false))
  assert.equal(solidGlass(auto, false, m(false)), false)
  assert.equal(solidGlass(auto, false, m(true)), true, 'lite')
  assert.equal(solidGlass(auto, false, m(false, true)), true, 'the system asks for less transparency')
  assert.equal(solidGlass(on, false, m(false, true)), false, 'the player\'s on beats the system\'s switch')
  assert.equal(solidGlass(on, false, m(true)), false, 'and the lite profile')
  assert.equal(solidGlass(on, false, m(false, false, false)), true, 'never a browser that cannot blur')
  assert.equal(solidGlass(off, false, m(false)), true)
  assert.equal(solidGlass(on, false, m(null)), true, 'no city: solid whatever the setting')
  // High contrast and forced colours draw every panel flat (index.css, tokens.css, Terminal.tsx), whatever the glass says.
  const high = { ...ACCESS_DEFAULTS, contrast: 'high' as const }, highOn = { ...high, glass: 'on' as const }
  assert.equal(solidGlass(high, false, m(false)), true, 'the player\'s high contrast')
  assert.equal(solidGlass(auto, true, m(false)), true, '\'auto\' contrast with the system asking for more (an iPhone\'s Increase Contrast)')
  assert.equal(solidGlass({ ...auto, contrast: 'normal' }, true, m(false)), false, 'the player\'s normal contrast beats the system\'s ask')
  assert.equal(solidGlass(highOn, false, m(false)), true, 'the player\'s on does not beat high contrast')
  assert.equal(solidGlass(on, false, m(false, false, true, true)), true, 'nor forced colours')
  assert.equal(glassFlat(auto, false, m(false)), null)
  assert.equal(glassFlat(high, false, m(false)), 'high contrast draws every panel flat black')
  assert.equal(glassFlat(high, false, m(false, false, true, true)), 'the system\'s forced colours draw every panel flat')
  // The Menu's item only where switching it changes what is drawn.
  assert.equal(glassTurns(auto, false, m(false)), true)
  assert.equal(glassTurns(auto, false, m(true)), true, 'solid on the lite profile: on blurs it')
  assert.equal(glassTurns(auto, false, m(null)), true, 'no city yet: the choice holds for the city to come')
  assert.equal(glassTurns(auto, false, m(false, false, false)), false, 'a browser that cannot blur')
  assert.equal(glassTurns(high, false, m(false)), false, 'high contrast')
  assert.equal(glassTurns(auto, true, m(false)), false, 'the system asking for more contrast under \'auto\'')
  assert.equal(glassTurns(auto, false, m(false, false, true, true)), false, 'forced colours')
  // The switch turns what the player sees: solid now (by any cause) to on, blurred now to off.
  assert.equal(toggleGlass(auto, false, m(false)).glass, 'off')
  assert.equal(toggleGlass(auto, false, m(true)).glass, 'on', 'solid on the lite profile: the switch asks for the blur')
  assert.equal(toggleGlass(auto, false, m(false, true)).glass, 'on', 'solid by the system: the switch asks for the blur')
  assert.equal(toggleGlass(on, false, m(true)).glass, 'off')
  assert.equal(toggleGlass(off, false, m(false)).glass, 'on')
  assert.ok(Object.isFrozen(toggleGlass(auto, false, m(false))))
  // The console's line says what is set, what is drawn and why.
  const line = (s: AccessSettings, mm: ReturnType<typeof m>, prefersMore = false) => accessStatus(s, prefersMore, null, mm)[11]
  assert.equal(line(auto, m(false)), 'glass     auto: the city blurred behind every panel  (access glass auto|on|off)')
  assert.equal(line(auto, m(true)), 'glass     auto: solid ink, nothing blurred (the lite profile has no frame to spare for the blur)  (access glass auto|on|off)')
  assert.equal(line(auto, m(false, true)), 'glass     auto: solid ink, nothing blurred (the system asks for less transparency)  (access glass auto|on|off)')
  assert.equal(line(on, m(true, true)), 'glass     on: the city blurred behind every panel  (access glass auto|on|off)')
  assert.equal(line(on, m(false, false, false)), 'glass     on: solid ink, nothing blurred (this browser cannot blur)  (access glass auto|on|off)')
  assert.equal(line(on, m(null)), 'glass     on: solid ink, nothing blurred (no city is running, so nothing lies behind a card)  (access glass auto|on|off)')
  assert.equal(line(off, m(false)), 'glass     off: solid ink, nothing blurred  (access glass auto|on|off)')
  assert.equal(line(highOn, m(false)), 'glass     on: solid ink, nothing blurred (high contrast draws every panel flat black)  (access glass auto|on|off)')
  assert.equal(line(auto, m(true), true), 'glass     auto: solid ink, nothing blurred (high contrast draws every panel flat black)  (access glass auto|on|off)', 'high contrast is named before the lite profile: it is what turning the glass cannot get past')
  assert.equal(line(on, m(false, false, true, true)), 'glass     on: solid ink, nothing blurred (the system\'s forced colours draw every panel flat)  (access glass auto|on|off)')
  // The bridge reads the machine, and the system's contrast switch, as they are when asked.
  let machine = m(true)
  let more = false
  const b = accessBridge(() => auto, () => more, () => {}, () => null, () => machine)
  assert.match(b.status()[11], /lite profile/)
  machine = m(false)
  assert.match(b.status()[11], /^glass {5}auto: the city blurred/)
  more = true
  assert.match(b.status()[11], /^glass {5}auto: solid ink, nothing blurred \(high contrast/)
})
