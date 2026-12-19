// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It holds the quiet screen's rule book (idleFade.ts) to its rules: everything is up when
 * the city first shows and rests after its time; each kind of news wakes its own groups and no others; walking and
 * looking are not news; a press on a resting panel wakes that panel, a tap on the city wakes everything, a drag or a
 * press on a control does not; a cursor that moves wakes everything and holds what it rests on; speeding holds the
 * speedometer and the pad's menu holds everything; and the switch is held off by high contrast, scanning and dwell.
 * And it pins the wiring no Node test can run: that every resting piece carries its group, that the stylesheet fades
 * exactly those groups to the brand's levels and leaves a pressed, focused or latched piece alone, and that App starts
 * the host only while the quiet screen is in force and feeds it every snapshot; and that the browser check's tap on
 * the city carries its own stamps, since an injected tap's length otherwise depends on how fast the page draws.
 * What breaks if it is removed? A rule that wakes too much (the screen never rests) or too little (a new button
 * appears as a ghost) ships with every other test green.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import ts from 'typescript'
import { ACCESS_DEFAULTS } from './access.ts'
import { FADE, FADE_GROUPS, FADE_LIMIT_KMH, IdleFade, clockMinute, fadeFacts, fadeHeldBy, fadeInForce, restAttribute, type FadeFacts } from './idleFade.ts'
import type { SipocSnapshot } from '../05_Observe_Environment/telemetry.ts'

const read = (p: string): string => readFileSync(new URL(p, import.meta.url), 'utf8')

const FOOT: FadeFacts = Object.freeze({ shown: true, mode: 'foot', near: false, district: 'Financial District', speeding: false, burning: false, ping: 0, beacon: false, minute: 17 * 60, family: 'touch', menu: false, guideOpen: false })
const ALL = [...FADE_GROUPS]

/** A rule book that has shown the city at 0 and come to rest: every group at rest from `FADE.arriveMs` on. */
function rested(facts: FadeFacts = FOOT): { fade: IdleFade; t: number } {
  const fade = new IdleFade()
  fade.facts(facts, 0)
  return { fade, t: FADE.arriveMs + 1000 }
}

test('the city shows: everything is up for the arrival, then everything rests, and the clock says when to ask again', () => {
  const fade = new IdleFade()
  assert.deepEqual(fade.resting(0), [], 'before the first facts nothing rests: nothing is known of the city yet')
  assert.equal(fade.next(0), null)
  fade.facts({ ...FOOT, shown: false }, 0)
  assert.deepEqual(fade.resting(1), ALL, 'with the HUD hidden there is no arrival, and the thumb controls rest as ever')
  fade.facts(FOOT, 100)
  assert.deepEqual(fade.resting(100), [], 'shown: all of it, once, to be read')
  assert.equal(fade.next(100), 100 + FADE.arriveMs)
  assert.deepEqual(fade.resting(100 + FADE.arriveMs - 1), [])
  assert.deepEqual(fade.resting(100 + FADE.arriveMs), ALL)
  assert.equal(fade.next(100 + FADE.arriveMs), null, 'nothing waits on the clock once all is at rest')
  // The same facts again, a few times a second, are not news.
  for (let t = 9000; t < 20000; t += 250) fade.facts(FOOT, t)
  assert.deepEqual(fade.resting(20000), ALL)
  // H hides the HUD and shows it again: read once more.
  fade.facts({ ...FOOT, shown: false }, 20000)
  fade.facts(FOOT, 21000)
  assert.deepEqual(fade.resting(21000 + FADE.arriveMs - 1), [])
  assert.deepEqual(fade.resting(21000 + FADE.arriveMs), ALL)
  assert.ok(FADE.arriveMs > FADE.lingerMs && FADE.lingerMs >= 3000, 'long enough to read a panel once woken')
})

test('news wakes its own groups for the linger, and no others', () => {
  const news = (change: Partial<FadeFacts>, from: FadeFacts = FOOT): string[] => {
    const { fade, t } = rested(from)
    fade.facts(from, t - 250)
    fade.facts({ ...from, ...change }, t)
    const up = ALL.filter((g) => !fade.resting(t).includes(g))
    assert.deepEqual(fade.resting(t + FADE.lingerMs), ALL, 'and back to rest after the linger')
    return up
  }
  assert.deepEqual(news({}), [], 'nothing changed')
  assert.deepEqual(news({ district: 'Harbourfront' }), ['status', 'map'], 'another district: where you are, on the header and the map')
  assert.deepEqual(news({ mode: 'vehicle' }), ALL, 'into a car: other buttons, a speedometer')
  assert.deepEqual(news({ mode: 'foot' }, { ...FOOT, mode: 'vehicle' }), ALL, 'and out of it')
  assert.deepEqual(news({ near: true }), ['controls'], 'a car in reach: Enter car has appeared among the buttons')
  assert.deepEqual(news({ near: false }, { ...FOOT, near: true }), [], 'the car out of reach again is no news')
  assert.deepEqual(news({ ping: 7 }), ['map'], 'a ping placed is on the map')
  assert.deepEqual(news({ ping: 0 }, { ...FOOT, ping: 7 }), [], 'a ping fading away is not')
  assert.deepEqual(news({ beacon: true }), ['map'], "the first walk's marker")
  assert.deepEqual(news({ minute: 18 * 60 }), ['status'], 'the clock set an hour on')
  assert.deepEqual(news({ minute: 16 * 60 }), ['status'], 'or back')
  assert.deepEqual(news({ minute: 20 }, { ...FOOT, minute: 23 * 60 + 20 }), ['status'], 'across midnight an hour is an hour')
  assert.deepEqual(news({ minute: 17 * 60 + 3 }), [], 'the clock running is not news')
  assert.deepEqual(news({ minute: 1 }, { ...FOOT, minute: 23 * 60 + 59 }), [], 'nor its running past midnight')
  assert.deepEqual(news({ minute: -1 }), [], 'a clock that cannot be read says nothing')
  assert.deepEqual(news({ family: 'abxy' }), ALL, 'another controller in the hands: every glyph changed')
  assert.deepEqual(news({ guideOpen: false }, { ...FOOT, guideOpen: true }), ['guide'], "Sloane's card settled into her chip")
  assert.deepEqual(news({ guideOpen: true }), [], 'her card opening is the card itself')
})

test('what lasts holds its group up, and lets it linger when it ends', () => {
  const drive: FadeFacts = { ...FOOT, mode: 'vehicle' }
  const { fade, t } = rested(drive)
  fade.facts({ ...drive, speeding: true }, t)
  assert.deepEqual(fade.resting(t + 60_000), ALL.filter((g) => g !== 'speed'), 'over the limit the speedometer stays, however long')
  assert.equal(fade.next(t), null, 'a held group does not wait on the clock')
  fade.facts({ ...drive, speeding: true }, t + 60_000)
  fade.facts(drive, t + 61_000)
  assert.deepEqual(fade.resting(t + 61_000 + FADE.lingerMs - 1), ALL.filter((g) => g !== 'speed'), 'back under it, it lingers')
  assert.deepEqual(fade.resting(t + 61_000 + FADE.lingerMs), ALL)
  // A nitrous tank that burns: its gauge rides the speedometer, which stays for the burn under the limit too, and
  // lingers after it; speeding on after the burn keeps it up without a gap.
  const lit = t + 65_000
  fade.facts({ ...drive, burning: true }, lit)
  assert.deepEqual(fade.resting(lit + 60_000), ALL.filter((g) => g !== 'speed'), 'the speedometer stays while the tank burns')
  fade.facts({ ...drive, speeding: true }, lit + 4000)
  assert.deepEqual(fade.resting(lit + 4000 + FADE.lingerMs * 4), ALL.filter((g) => g !== 'speed'), 'the burn over, the car still over the limit')
  fade.facts(drive, lit + 5000)
  assert.deepEqual(fade.resting(lit + 5000 + FADE.lingerMs - 1), ALL.filter((g) => g !== 'speed'), 'it lingers')
  assert.deepEqual(fade.resting(lit + 5000 + FADE.lingerMs), ALL)
  // The pad's menu: everything, since a pad has no way to press a panel.
  fade.facts({ ...drive, menu: true }, t + 70_000)
  assert.deepEqual(fade.resting(t + 170_000), [])
  fade.facts(drive, t + 171_000)
  assert.deepEqual(fade.resting(t + 171_000 + FADE.lingerMs), ALL)
})

test('a press on a resting panel wakes its group; a tap on the city wakes everything; a drag, a hold or a control does not', () => {
  const city = { control: false, under: [] }
  {
    const { fade, t } = rested()
    fade.press(1, 100, 300, t, city)
    assert.deepEqual(fade.resting(t), ALL, 'a finger down on the city is not yet a tap')
    assert.equal(fade.lift(1, 104, 303, t + 120), true)
    assert.deepEqual(fade.resting(t + 120), [], 'a tap: everything, the way a video brings its controls back')
    assert.deepEqual(fade.resting(t + 120 + FADE.lingerMs), ALL)
  }
  {
    const { fade, t } = rested()
    fade.press(1, 100, 300, t, city)
    assert.equal(fade.lift(1, 100 + FADE.tapPx + 1, 300, t + 120), false, 'a look is not a tap')
    fade.press(2, 100, 300, t + 200, city)
    assert.equal(fade.lift(2, 100, 300, t + 200 + FADE.tapMs + 1), false, 'nor is a hold')
    fade.press(3, 100, 300, t + 900, city)
    fade.drop(3)
    assert.equal(fade.lift(3, 100, 300, t + 950), false, 'nor a touch the system took away')
    assert.equal(fade.lift(9, 100, 300, t + 960), false, 'nor a lift with no press before it')
    assert.deepEqual(fade.resting(t + 1000), ALL, 'walking and looking leave the screen at rest')
  }
  {
    const { fade, t } = rested()
    // The header is a panel that takes no pointer: the finger lands on the stick or the look area under it.
    fade.press(1, 60, 40, t, { control: false, under: ['status'] })
    assert.deepEqual(fade.resting(t), ALL.filter((g) => g !== 'status'), 'pressed on, it is back at once, a tap or not')
    assert.equal(fade.lift(1, 90, 40, t + 800), false)
    assert.deepEqual(fade.resting(t + 800), ALL.filter((g) => g !== 'status'))
  }
  {
    const { fade, t } = rested()
    // A thumb button: lit by the host for its own press, alone (the host lists no group for the control that took the
    // press); a quick press of it is no tap on the city.
    fade.press(1, 300, 500, t, { control: true, under: [] })
    assert.equal(fade.lift(1, 300, 500, t + 80), false)
    assert.deepEqual(fade.resting(t + 80), ALL, 'Ping pressed brings back neither the header nor the other buttons')
    // The microphone's badge stands on the minimap: pressed, the map under it comes up.
    fade.press(2, 250, 110, t + 100, { control: true, under: ['map'] })
    assert.deepEqual(fade.resting(t + 100), ALL.filter((g) => g !== 'map'))
    // A second finger on a control while the first may be a tap: each pointer is judged alone.
    fade.press(4, 100, 300, t + 5000, city)
    fade.press(5, 300, 500, t + 5010, { control: true, under: [] })
    assert.equal(fade.lift(5, 300, 500, t + 5050), false)
    assert.equal(fade.lift(4, 100, 300, t + 5100), true)
  }
  {
    // A phone that draws five frames a second hears of a touch a frame late and of its lift a frame later still: the
    // tap is measured between the two events' own times, and what it wakes lingers from when the page heard.
    const { fade, t } = rested()
    fade.press(1, 100, 300, t + 200, city, t)
    assert.equal(fade.lift(1, 100, 300, t + 650, t + 90), true, 'a 90 ms tap heard 450 ms apart is a tap')
    assert.deepEqual(fade.resting(t + 650 + FADE.lingerMs - 1), [])
    assert.deepEqual(fade.resting(t + 650 + FADE.lingerMs), ALL)
    fade.press(2, 100, 300, t + 9000, city, t + 8000)
    assert.equal(fade.lift(2, 100, 300, t + 9010, t + 8000 + FADE.tapMs + 1), false, 'a hold heard in one frame is a hold')
  }
})

test('a mouse that moves while it is not captured wakes everything and holds what it rests on', () => {
  const { fade, t } = rested({ ...FOOT, family: 'keyboard' })
  fade.hover([], t)
  assert.deepEqual(fade.resting(t), [], 'the cursor moved: it is at the interface, not in the city')
  assert.deepEqual(fade.resting(t + FADE.lingerMs), ALL, 'and still again, the screen rests')
  fade.hover(['status'], t + 10_000)
  assert.deepEqual(fade.resting(t + 60_000), ALL.filter((g) => g !== 'status'), 'resting on the readout, it is read for as long as it takes')
  fade.hover(['map'], t + 61_000)
  assert.deepEqual(fade.resting(t + 61_000 + FADE.lingerMs), ALL.filter((g) => g !== 'map'), 'moved onto the map: the map is held, the readout let go')
  fade.hover(null, t + 70_000)
  assert.deepEqual(fade.resting(t + 70_000), ALL.filter((g) => g !== 'map'), 'captured (or out of the window): what it held lingers')
  assert.deepEqual(fade.resting(t + 70_000 + FADE.lingerMs), ALL)
  fade.hover(null, t + 80_000)
  assert.deepEqual(fade.resting(t + 80_000), ALL, 'gone twice is gone once')
})

test('waking never shortens what a group already has, and the attribute lists the groups in their order', () => {
  const fade = new IdleFade()
  fade.facts({ ...FOOT, shown: false }, 0)
  fade.wake(['map'], 0, 10_000)
  fade.wake(['map'], 1000, 2000)
  assert.equal(fade.next(1000), 10_000)
  fade.wake(['status'], 1000)
  assert.equal(fade.next(1000), 1000 + FADE.lingerMs, 'the soonest of them')
  assert.equal(restAttribute(fade.resting(1000)), 'speed controls guide')
  assert.equal(restAttribute([]), null)
  assert.equal(restAttribute(ALL), 'status map speed controls guide')
  fade.hold('x', [])
  fade.release('x', 0)
  assert.deepEqual(fade.resting(20_000), ALL, 'holding nothing holds nothing')
})

test('the facts of a snapshot: the district without its corner, speeding by the posted limit, the newest ping, the clock', () => {
  const snap = (over: { mode?: string; near?: boolean; district?: string; speed?: number; pings?: { id: number }[]; beacon?: object; clock?: string; glyphs?: string; nitrous?: { burning: boolean } }): SipocSnapshot => ({
    input: { mode: over.mode ?? 'foot', nearVehicle: over.near ?? false },
    customer: { district: over.district ?? 'Financial District · 9th Ave & 9th St', speedKmh: over.speed ?? 0, clock: over.clock ?? '17:05', nitrous: over.nitrous },
    output: { pings: over.pings, beacon: over.beacon },
    supplier: { glyphs: over.glyphs ?? 'keyboard' },
  }) as unknown as SipocSnapshot
  const host = { shown: true, menu: false, guideOpen: true }
  assert.deepEqual(fadeFacts(snap({}), host), { shown: true, mode: 'foot', near: false, district: 'Financial District', speeding: false, burning: false, ping: 0, beacon: false, minute: 17 * 60 + 5, family: 'keyboard', menu: false, guideOpen: true })
  assert.equal(fadeFacts(snap({ district: 'Lakeshore' }), host).district, 'Lakeshore', 'a place with no corner is itself')
  assert.equal(fadeFacts(snap({ near: true }), host).near, true)
  assert.equal(fadeFacts(snap({ near: true, mode: 'vehicle' }), host).near, false, 'at the wheel no Enter car button is drawn')
  assert.equal(FADE_LIMIT_KMH, 40, "the sign's number")
  assert.equal(fadeFacts(snap({ mode: 'vehicle', speed: FADE_LIMIT_KMH + FADE.speedingKmh }), host).speeding, false, 'at the limit, and the needle wavering on it, is not speeding')
  assert.equal(fadeFacts(snap({ mode: 'vehicle', speed: FADE_LIMIT_KMH + FADE.speedingKmh + 0.5 }), host).speeding, true)
  assert.equal(fadeFacts(snap({ mode: 'foot', speed: 90 }), host).speeding, false, 'on foot there is no speedometer to hold')
  assert.equal(fadeFacts(snap({ mode: 'vehicle', nitrous: { burning: true } }), host).burning, true, 'a tank that burns at any speed')
  assert.equal(fadeFacts(snap({ mode: 'vehicle', nitrous: { burning: false } }), host).burning, false, 'a tank that refills is not news')
  assert.equal(fadeFacts(snap({ mode: 'vehicle' }), host).burning, false, 'a car in a room carries no gauge')
  assert.equal(fadeFacts(snap({ mode: 'foot', nitrous: { burning: true } }), host).burning, false)
  assert.equal(fadeFacts(snap({ pings: [{ id: 3 }, { id: 9 }] }), host).ping, 9)
  assert.equal(fadeFacts(snap({ beacon: {} }), host).beacon, true)
  assert.equal(clockMinute('00:00'), 0)
  assert.equal(clockMinute('7:30'), 450)
  assert.equal(clockMinute('23:59'), 1439)
  for (const odd of ['', 'noon', '24:00', '12:60', ':30']) assert.equal(clockMinute(odd), -1, odd)
})

test('the switch: on by default, and held off by high contrast, scanning and the dwell click', () => {
  assert.equal(ACCESS_DEFAULTS.fade, true)
  assert.equal(fadeInForce(ACCESS_DEFAULTS, false), true)
  assert.equal(fadeInForce({ ...ACCESS_DEFAULTS, fade: false }, false), false)
  assert.equal(fadeInForce(ACCESS_DEFAULTS, true), false, 'high contrast is every control at full strength')
  assert.equal(fadeInForce({ ...ACCESS_DEFAULTS, scan: true }, false), false, 'a switch user finds each control where it stands')
  assert.equal(fadeInForce({ ...ACCESS_DEFAULTS, dwell: true }, false), false, 'a resting pointer needs its target to stay')
  assert.equal(fadeHeldBy(ACCESS_DEFAULTS, false), '')
  assert.equal(fadeHeldBy(ACCESS_DEFAULTS, true), 'high contrast')
  assert.equal(fadeHeldBy({ ...ACCESS_DEFAULTS, scan: true, dwell: true }, true), 'high contrast, scan, dwell')
  assert.equal(fadeHeldBy({ ...ACCESS_DEFAULTS, fade: false, scan: true }, true), '', 'switched off, nothing holds it')
})

// ---------------------------------------------------------------- the wiring on the page

const HUD = read('./Hud.tsx')
const TOUCH = read('../04_Connect_Hardware/TouchControls.tsx')
const CONCIERGE = read('./Concierge.tsx')
const HOST = read('./idleFadeHost.ts')
const APP = read('../App.tsx')
const CSS = read('../index.css')
const TOKENS_CSS = read('../brand/tokens.css')
const TOKENS = JSON.parse(read('../../brand/tokens.json')) as { glass: { rest: Record<string, number | string> } }
const MENU_ITEMS = read('../04_Connect_Hardware/menuItems.ts')

/** Every data-fade a source file writes, as its group word or the expression that chooses it. */
const fades = (src: string): string[] => [...src.matchAll(/data-fade=(?:"([a-z]+)"|\{([^}]+)\})/g)].map((m) => m[1] ?? m[2]!)

test('every resting piece carries its group, and what must never rest carries none', () => {
  assert.deepEqual(fades(HUD).sort(), [
    "driving ? 'speed' : 'status'", "open ? undefined : 'status'", "open || slot ? undefined : 'map'", "p.cue ? undefined : 'status'",
    'map', 'speed', 'status', 'status', 'status', 'status', 'status',
  ].sort(), 'the HUD: both headers, both readouts, the capture hint, the minimap, both speedometers, a shut microphone, the standing with no fresh check')
  assert.deepEqual(fades(TOUCH), ['controls', 'controls', 'controls', 'controls', 'controls'], "the stick's base and knob, the Menu, a tap button, a hold button")
  assert.deepEqual(fades(CONCIERGE), ['guide', 'guide'], "Sloane's chip in both its forms; never her card")
  // An open microphone's light, a fresh check, the recording, ghost view, render off, captions, prompts and toasts stay.
  for (const hint of ['rec', 'mic', 'ghost', 'render', 'captions', 'shop', 'home', 'talk', 'ping', 'beacon']) {
    const at = HUD.indexOf(`data-hint="${hint}"`)
    assert.ok(at > 0, hint)
    const tag = HUD.slice(HUD.lastIndexOf('<', at), HUD.indexOf('>', at))
    assert.doesNotMatch(tag, /data-fade/, `the ${hint} chip never rests`)
  }
  assert.doesNotMatch(HUD.slice(HUD.indexOf('const toasts ='), HUD.indexOf('const speedChip =')), /data-fade/, 'a toast is news: it never rests')
  // The fade is on the glass itself: a wrapper under 1 would cut the glass off from the city it blurs.
  let glass = 0
  for (const [name, text] of [['Hud.tsx', HUD], ['TouchControls.tsx', TOUCH]] as const) {
    const file = ts.createSourceFile(name, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
    const visit = (n: ts.Node): void => {
      if ((ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) && n.tagName.getText() !== 'canvas') {
        const attr = (k: string) => n.attributes.properties.find((a): a is ts.JsxAttribute => ts.isJsxAttribute(a) && a.name.getText() === k)
        if (attr('data-fade')) {
          glass++
          assert.match(attr('className')?.getText() ?? '', /\$\{panel\}|\$\{GLASS\}|bg-noir-titanium-100/, `${name}: <${n.tagName.getText()} ${attr('data-fade')!.getText()}> is the glass (or the knob), not a box round it`)
        }
      }
      ts.forEachChild(n, visit)
    }
    visit(file)
  }
  assert.equal(glass, 10 + 5, 'every piece but the minimap was read')
  assert.match(HUD, /className=\{`absolute bottom-0 left-0 h-52 w-52 overflow-hidden rounded-full border-4 \$\{mapRing\}`\}/, "the minimap's canvas is its own glass ring")
})

test('the stylesheet fades each group to its level from the tokens, slowly out and fast in, and leaves a lit piece alone', () => {
  const rest = TOKENS.glass.rest
  for (const g of FADE_GROUPS) {
    assert.equal(typeof rest[g], 'number', g)
    assert.ok((rest[g] as number) >= 0.25 && (rest[g] as number) < 1, `${g} rests as a ghost of itself, never gone`)
    assert.match(TOKENS_CSS, new RegExp(`--noir-rest-${g}: ${rest[g]};`), `tokens.css carries ${g}`)
    const lit = ":not\\(\\[data-woke\\], \\[data-woke\\] \\*, :focus-visible, :has\\(:focus-visible\\), \\[aria-pressed='true'\\], \\[aria-expanded='true'\\]\\)"
    const assist = g === 'controls' || g === 'guide' ? ':not\\(\\[data-walk-assist\\]\\)' : ''
    assert.match(CSS, new RegExp(`html\\[data-rest~='${g}'\\]${assist} \\[data-fade='${g}'\\]${lit} \\{\\s*--noir-rest-ms: var\\(--noir-rest-out\\);\\s*opacity: var\\(--noir-rest-${g}\\);\\s*\\}`), `index.css fades ${g}`)
    assert.match(CSS, new RegExp(`@media \\(prefers-reduced-transparency: reduce\\), \\(forced-colors: active\\) \\{\\s*:root \\{[^}]*--noir-rest-${g}: 1;`), `${g} never rests under less transparency or forced colours`)
  }
  assert.ok((rest.controls as number) >= 0.4, "a resting control's word is still read")
  assert.ok((rest.status as number) <= (rest.map as number) && (rest.map as number) <= (rest.speed as number), 'what is glanced at rests less than what is read on demand')
  assert.match(TOKENS_CSS, new RegExp(`--noir-rest-in: ${rest.in}ms;\\s*--noir-rest-out: ${rest.out}ms;`))
  assert.ok((rest.in as number) <= 200 && (rest.out as number) >= 4 * (rest.in as number), 'back at once, away slowly')
  assert.match(CSS, /\[data-fade\] \{\s*--noir-rest-ms: var\(--noir-rest-in\);\s*transition-property: opacity, translate, color, background-color, border-color;\s*transition-duration: var\(--noir-rest-ms\), var\(--fade-move, 0s\), var\(--fade-tint, 0s\), var\(--fade-tint, 0s\), var\(--fade-tint, 0s\);/)
  assert.match(CSS, /@media \(prefers-reduced-motion: reduce\) \{\s*\[data-fade\] \{\s*transition: none;/)
  // Only opacity: a resting piece keeps its box and its press.
  const block = CSS.slice(CSS.indexOf('/* The quiet screen'), CSS.indexOf("/* The first walk's lent hand"))
  assert.doesNotMatch(block, /pointer-events|visibility|display|scale|width|height/, 'nothing but the opacity changes')
  // The two pieces that eased something before say for how long, since one transition serves every piece.
  assert.match(TOUCH, /'flex h-\[76px\] w-\[76px\] items-center justify-center \[--fade-tint:250ms\]'/)
  assert.match(CONCIERGE, /rounded-full text-\[12px\] \[--fade-move:250ms\] \$\{enter\}/)
})

test('the host listens without ever holding a press up, and App runs it only while the quiet screen is in force', () => {
  assert.match(HOST, /const opts = \{ capture: true, passive: true \} as const/)
  for (const type of ['pointerdown', 'pointerup', 'pointercancel', 'pointermove']) {
    assert.match(HOST, new RegExp(`win\\.addEventListener\\('${type}', \\w+, opts\\)`), type)
    assert.match(HOST, new RegExp(`win\\.removeEventListener\\('${type}', \\w+, opts\\)`), `${type} let go`)
  }
  assert.doesNotMatch(HOST, /preventDefault|stopPropagation|setPointerCapture|\.style\./, 'it reads and marks; it takes nothing and paints nothing')
  assert.match(HOST, /const CITY = 'canvas, \[data-touch="look"\]'/, 'the bare city is the canvas and the look area')
  // The stick's zone before the piece itself, so its base and its knob light together; the pressed control's own group
  // is not woken by its own box; taps are timed by the events' own stamps.
  assert.match(HOST, /target\?\.closest\('\[data-touch="stick"\]'\) \?\? target\?\.closest\('\[data-fade\]'\) \?\? null/)
  assert.match(HOST, /under: under\(e\.clientX, e\.clientY, piece\)/)
  assert.match(HOST, /\|\| pressed\?\.contains\(el\)\) continue/)
  assert.match(HOST, /fade\.press\(e\.pointerId, e\.clientX, e\.clientY, now\(\), hit, e\.timeStamp\)/)
  assert.match(HOST, /fade\.lift\(e\.pointerId, e\.clientX, e\.clientY, now\(\), e\.timeStamp\)/)
  assert.match(HOST, /if \(e\.pointerType === 'touch' \|\| e\.buttons !== 0 \|\| doc\.pointerLockElement\) return/, 'a finger, a drag and a captured mouse are the city, not the interface')
  assert.match(HOST, /root\.removeAttribute\('data-rest'\)/, 'gone, it leaves nothing at rest')
  assert.match(APP, /const quiet = fadeInForce\(access, high\)/)
  // Not under the boot veil: the panels would stand faded as it lifts and light up a moment later.
  assert.match(APP, /useEffect\(\(\) => \{\n\s+if \(!quiet \|\| !veilDone\) return\n\s+const host = mountIdleFade\(window\)\n\s+fadeRef\.current = host\n\s+return \(\) => \{ fadeRef\.current = null; host\.dispose\(\) \}\n\s+\}, \[quiet, veilDone\]\)/)
  assert.match(APP, /if \(hud\) fadeRef\.current\?\.facts\(fadeFacts\(hud, \{ shown: veilDone && hudVisible, menu: padMenu, guideOpen: sloaneOpen \}\)\)\n\s+\}, \[hud, quiet, veilDone, hudVisible, padMenu, sloaneOpen\]\)/)
  // The Menu's item only where it changes something: not while high contrast, scanning or the dwell click holds it off.
  assert.match(APP, /fade: access\.fade,\n\s+onFade: fadeHeldBy\(access, high\) === '' \? \(\) => onAccess\(toggleFade\(access\)\) : undefined,/)
  assert.match(MENU_ITEMS, /\.\.\.\(host\.onFade \? \[\{ id: 'auto-fade', label: tr\('menu\.autoFade'\), on: host\.fade === true, run: host\.onFade \}\] : \[\]\),/)
})

test("the browser check's tap on the city is a tap by the events' own stamps, however slowly the page draws", () => {
  // An injected touch's end is sent once the page has answered its start, most of a frame later on a software GPU: at 5
  // frames a second the page saw the plain tap down for 108 to 298 ms, and with the page held up further, 448 ms: a
  // hold, which wakes nothing. So the scenario's tap says when its finger went down and came up.
  const smoke = read('../../tools/browser/smoke.mjs')
  const ms = Number(/\nconst QUIET_TAP_MS = (\d+)\n/.exec(smoke)?.[1])
  assert.ok(ms >= 30 && ms <= FADE.tapMs / 2, `a tap of ${ms} ms, well inside the ${FADE.tapMs} ms a tap may last`)
  const scenario = smoke.slice(smoke.indexOf('\n  async quiet(chrome, origin) {\n'), smoke.indexOf('\n  async fail(chrome, origin, port) {\n'))
  assert.match(scenario, /type: 'touchStart', timestamp: t, touchPoints:/)
  assert.match(scenario, /type: 'touchEnd', timestamp: t \+ QUIET_TAP_MS \/ 1000, touchPoints: \[\]/)
  assert.match(scenario, /if \(bare\) await stampedTap\(p, bare, 50\)/, 'the tap the check rests on')
  // And each check that rests on a tap says in its row how long the page saw the press down.
  assert.equal(scenario.match(/await p\.eval\(QUIET_HELD\)/g)?.length, 2, 'watched on the phone and on the desktop')
  assert.equal(scenario.match(/\$\{await sawDown\(p\)\}/g)?.length, 2)
})

test("nothing inside the browser check's scenario takes the name of one of its own helpers", () => {
  // The scenario's helpers are declared once at its top and used in both of its blocks (the phone's, the desktop's). A
  // `const held` inside the desktop block once stood in front of the helper of that name: the block's later row called a
  // boolean, and the scenario stopped with "held is not a function" on main, where no Node test runs it.
  const file = ts.createSourceFile('smoke.mjs', read('../../tools/browser/smoke.mjs'), ts.ScriptTarget.Latest, true, ts.ScriptKind.JS)
  let quiet: ts.MethodDeclaration | undefined
  const find = (n: ts.Node): void => {
    if (ts.isMethodDeclaration(n) && ts.isIdentifier(n.name) && n.name.text === 'quiet') quiet = n
    else ts.forEachChild(n, find)
  }
  find(file)
  assert.ok(quiet?.body, 'smoke.mjs has its quiet scenario')
  const helpers = new Set<string>()
  for (const st of quiet.body.statements) {
    if (!ts.isVariableStatement(st)) continue
    for (const d of st.declarationList.declarations) {
      if (ts.isIdentifier(d.name) && d.initializer && (ts.isArrowFunction(d.initializer) || ts.isFunctionExpression(d.initializer))) helpers.add(d.name.text)
    }
  }
  for (const name of ['sleep', 'without', 'centreOf', 'worded', 'boxes', 'stampedTap', 'sawDown', 'run']) assert.ok(helpers.has(name), `the helper ${name}`)
  const taken: string[] = []
  const top = new Set<ts.Node>(quiet.body.statements.flatMap((st) => (ts.isVariableStatement(st) ? [...st.declarationList.declarations] : [])))
  const walk = (n: ts.Node): void => {
    if ((ts.isVariableDeclaration(n) || ts.isParameter(n) || ts.isBindingElement(n)) && !top.has(n) && ts.isIdentifier(n.name) && helpers.has(n.name.text)) {
      taken.push(`${n.name.text} (line ${file.getLineAndCharacterOfPosition(n.getStart()).line + 1})`)
    }
    ts.forEachChild(n, walk)
  }
  walk(quiet.body)
  assert.deepEqual(taken, [], 'a name declared again inside the scenario hides its helper from the rest of that block')
})
