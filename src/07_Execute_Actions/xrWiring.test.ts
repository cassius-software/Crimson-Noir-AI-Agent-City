// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It pins the headset's wiring across the engine, Input, the head rig, the frame pacer,
 * the session, the console, the bridge, the touch menu and App: the session asked for inside the user's gesture
 * with no await before the browser, and never before the safety notice has been agreed to; the headset's loop driving
 * the frame while the page's own frames are let go; the head rig composed and given back; the controllers' edges under
 * the pad's shield; the post chain, the ghost, the rain and the canvas resize held off under a headset; the wearer's
 * menu, words and black in the one order that works; and that no file of the headset's can store or send anything.
 * Structural: nothing here runs a browser, and no headset has run any of it (UNCONFIRMED on real hardware).
 * What breaks if it is removed? A refactor could ask for the session after an await (every browser refuses it
 * outside the activation), leave the page's animation loop fighting the headset's, start a session nobody was warned
 * about, or let a measurement of a person out of the page unnoticed.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { PINCH, XR_MENU_HOLD_MS, XR_STEP_OUT_SPEED } from '../04_Connect_Hardware/xrInput.ts'
import { HEADSET_BODY } from './head.ts'
import { HEADSET_NOTICE } from './headsetNotice.ts'
import { XR_FADE, XR_STRAY_M } from './xrComfort.ts'
import { XR_MENU } from './xrMenu.ts'

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), 'utf8')
const ENGINE = read('./engine.ts')
const INPUT = read('../04_Connect_Hardware/input.ts')
const HEAD = read('./head.ts')
const CINEMA = read('./cinema.ts')
const SESSION = read('./xrSession.ts')
const COMMANDS = read('./terminal/commands.ts')
const BRIDGE = read('./terminal/bridge.ts')
const MENU_ITEMS = read('../04_Connect_Hardware/menuItems.ts')
const APP = read('../App.tsx')
const NAMESPACE = read('../05_Observe_Environment/namespace.ts')
const TELEMETRY = read('../05_Observe_Environment/telemetry.ts')
const NOTICE_CARD = read('./HeadsetNotice.tsx')

const between = (src: string, from: string, to: string): string => {
  const a = src.indexOf(from)
  assert.ok(a >= 0, `missing ${from}`)
  const b = src.indexOf(to, a + from.length)
  assert.ok(b > a, `missing ${to} after ${from}`)
  return src.slice(a, b)
}
const before = (src: string, first: string, second: string, why: string) => {
  const a = src.indexOf(first), b = src.indexOf(second)
  assert.ok(a >= 0, `missing ${first}`)
  assert.ok(b >= 0, `missing ${second}`)
  assert.ok(a < b, why)
}

test('the engine owns one headset mapper and one session, built over the renderer; Input holds the mapper before any session can fill it', () => {
  assert.match(ENGINE, /^ {2}private readonly xrInput = new XrMapper\(\)$/m)
  assert.match(ENGINE, /^ {2}private readonly xr: XrPresence$/m)
  before(ENGINE, 'this.input.setXr(this.xrInput)', 'this.xr = new XrPresence(', 'Input reads the mapper before a session exists')
  assert.match(ENGINE, /this\.xr = new XrPresence\(xrSystemOf\(\(globalThis as \{ navigator\?: object \}\)\.navigator\), p\.gpu\.renderer as unknown as XrRendererLike, this\.xrHost\(\), this\.xrInput\)/)
  assert.match(ENGINE, /void this\.xr\.supported\(\)\.then\(\(m\) => \{ this\.xrModes = m \}\)/)
  assert.match(ENGINE, /this\.disposed = true\n\s+this\.stopLongTasks\(\)\n\s+this\.xr\.dispose\(\)\n\s+this\.xrView\.dispose\(\)/, 'the session ends before the renderer goes, and what was drawn for the wearer with it')
  assert.match(ENGINE, /this\.xrView = new XrView\(p\.world\.scene\)/)
  assert.match(ENGINE, /private readonly wearer = new XrWearer\(menuPanel\)/, 'the rows a hand points at are the rows that are drawn')
  // The kept choices reach the rig, the mapper and the pulses in one place, once the haptics switch has been read.
  before(ENGINE, 'this.hapticsOn = p.options.haptics !== false', 'this.applyComfort()', 'the switch first: haptics off stills every pulse')
  const apply = between(ENGINE, '  private applyComfort(): void {', '\n  }\n')
  assert.match(apply, /this\.rig\.setPosture\(c\.posture\)\n\s+this\.rig\.ride = c\.ride\n\s+xi\.snapTo\(\(c\.snapDeg \* Math\.PI\) \/ 180\)\n\s+xi\.haptics\.level = this\.hapticsOn \? c\.vibration : 'off'/)
})

test('the frame: only the headset\'s frames run while presenting; the head offset is set before Input polls; a driven body faces the car', () => {
  assert.match(ENGINE, /if \(this\.xr\.presenting && \(this\.gpu\.renderer as unknown as XrRendererLike\)\.xr\.getFrame\(\) === null\) return/)
  before(ENGINE, '.xr.getFrame() === null) return', 'this.pacer.tick(nowMs)', 'a page frame without a headset frame is let go before anything is paced')
  // What is at hand, told before the poll reads the sticks: the wheel, a door in reach, a car slow enough to leave, and
  // the head's yaw against the body's on foot (the sticks walk where the headset looks; at the wheel the car's way).
  // `facing` is that yaw laid flat (head.ts flatYaw): a wearer looking down at their feet does not walk sideways.
  const ctx = between(ENGINE, '    const xi = this.xrInput, worn = this.rig.headset\n', '    input.poll(dt)')
  assert.match(ctx, /if \(worn\) \{\n\s+xi\.driving = driving >= 0\n\s+xi\.headOffset = driving >= 0 \? 0 : this\.rig\.facing - input\.yaw\n\s+xi\.nearCar = driving < 0 && this\.nearestCar\(st\.avatar\.x, st\.avatar\.z, ENTER_RANGE, true\) >= 0\n\s+xi\.stopped = driving < 0 \|\| Math\.abs\(st\.poses\[driving \* POSE\.stride \+ POSE\.speed\]\) < XR_STEP_OUT_SPEED\n\s+xi\.room = this\.rig\.roomYaw\n\s+xi\.menuUp = this\.wearer\.holding\n\s+xi\.mayTurn = this\.wearer\.mayTurn\(nowMs\)\n\s+\} else \{\n\s+xi\.driving = false; xi\.headOffset = 0; xi\.nearCar = false; xi\.stopped = true; xi\.room = 0; xi\.menuUp = false; xi\.mayTurn = true\n\s+\}/)
  assert.match(ENGINE, /input\.poll\(dt\)[^]*?if \(xi\.takeRefused\(\)\) this\.refuseStepOut\(\)/, 'a refused step out is said')
  assert.match(ENGINE, /private refuseStepOut\(\): void \{\n\s+this\.audio\.chime\('refused', 'step out'\)\n\s+this\.toast\('Headset', 'Stop the car to step out'\)\n\s+\}/, 'heard in the headset, shown on its plate and on the monitor')
  // A pad held inside a headset walks where the headset looks and snap-turns, never smoothly.
  before(INPUT, 'if (xr && xr.live) xr.toHead(this.pad)', 'p = xr ? mergeAnalog(this.padXr, this.pad, xr.analog)', 'turned before the merge, so the controllers\' own (already turned) moves are not turned twice')
  assert.match(INPUT, /if \(xr && xr\.live\) \{\n\s+const step = xr\.padSnap\(a\.lookX\)\n\s+if \(step !== 0\) this\.yaw -= step\n\s+a\.lookX = 0\n\s+a\.lookY = 0\n\s+\}/)
  assert.match(ENGINE, /input\.yaw = this\.rig\.headset \? yawFacing\(h\) : carriedYaw\(input\.yaw, this\.carHeading, h\)/)
})

test('under a headset: the canvas resize waits, the post chain and the ghost are off, the pacer passes every frame through, and the host gives it all back', () => {
  assert.match(ENGINE, /resize\([^)]*\)[^{]*\{\n(?:\s*\/\/[^\n]*\n)*\s+if \(this\.rig\.headset\) return/, 'three refuses setSize while presenting')
  assert.match(ENGINE, /if \(on && this\.rig\.headset\) return 'needs the post-processing chain, which is off under a headset'/)
  assert.match(ENGINE, /if \(this\.rig\.headset\) \{ k\.post = false; k\.lampLights = 0 \}/, 'and the clustered lamps, binned for the one render the headset does not present')
  const host = between(ENGINE, '  private xrHost(): XrHost {', '\n  }\n')
  const started = between(host, '      started: (mode, blend) => {', '\n      },\n'), ended = between(host, '      ended: () => {', '\n      },\n')
  assert.match(started, /this\.rig\.setHeadset\(composerFor\(this\.gpu\.renderer as unknown as XrRendererLike\), this\.xr\.floorless\)\n\s+if \(this\.pacer\) this\.pacer\.passthrough = true\n\s+this\.applyTier\(\)/)
  assert.match(ended, /this\.rig\.setHeadset\(null\)\n\s+if \(this\.pacer\) this\.pacer\.passthrough = false/)
  assert.match(ended, /if \(!this\.disposed\) \{ this\.resize\(\); this\.toast\('Headset', 'off'\) \}/)
  // What the wearer is told and shown begins and ends with the session, once the head is theirs.
  before(started, 'this.rig.setHeadset(', 'this.wearer.begin(performance.now())', 'the head first')
  before(started, 'this.wearer.begin(performance.now())', 'this.xrView.begin()', 'then what they are told, then what draws it')
  assert.match(ended, /this\.wearer\.end\(\)\n\s+this\.xrView\.end\(\)/)
  assert.match(host, /sources: \(list\) => this\.input\.hal\.setHeadset\(list\)/)
  assert.match(host, /this\.input\.press\(near \? 'interact' : 'ping'\)/, 'a pinch is the interaction at hand, else a ping')
  assert.match(host, /if \(st\.driving >= 0 && Math\.abs\(st\.poses\[st\.driving \* POSE\.stride \+ POSE\.speed\]\) >= XR_STEP_OUT_SPEED\) \{\n\s+this\.xrInput\.haptics\.fireOn\('refused', src\)\n\s+this\.refuseStepOut\(\)\n\s+return\n\s+\}/, 'never out of a moving car on a tap')
  // A tap while the menu is up is the menu's, and one from a wearer who cannot see the city is nobody's.
  before(host, 'if (this.wearer.away) return', 'if (this.wearer.menu.open) {', 'nobody\'s first')
  before(host, 'if (this.wearer.menu.open) {', "this.input.press(near ? 'interact' : 'ping')", 'then the menu\'s, before any door or ping')
  assert.match(CINEMA, /if \(this\.passthrough\) return this\.present\(nowMs\)/)
})

test('the frame, for a wearer: their menu takes the presses before the city does, nobody walks behind it, the words are placed once the head is posed, and the page\'s work goes on', () => {
  const frame = between(ENGINE, '  frame(nowMs: number): void {', '  /** One drawn frame')
  before(frame, 'input.poll(dt)', 'if (worn) this.wearerHands(nowMs, padUi, input.yaw !== facing)', 'the poll that read the hands first')
  before(frame, 'if (worn) this.wearerHands(', "if (input.take('interact')", 'no press reaches a door from behind the menu')
  const hands = between(ENGINE, '  private wearerHands(', '\n  }\n')
  assert.match(hands, /held = w\.holding\n/)
  before(hands, 'held = w.holding', 'w.toggle(nowMs, ', 'as the frame begins')
  assert.match(hands, /if \(held \|\| w\.holding\) \{ input\.drain\(\); this\.doorOwed = false \}/, 'nor any other key, nor the press that sent the menu away, nor one that waited at a door')
  // A press is for the row that was lit in the last picture, so it is taken before anything moves the highlight.
  before(hands, 'this.wearerPicked(w.pick(nowMs), true, nowMs)', 'w.steer(y, nowMs)', 'the press first')
  // The one press nothing holds back is the microphone's mute, taken before.
  before(frame, "const mute = input.take('mute')", 'if (worn) this.wearerHands(', 'a privacy switch works behind the menu too')
  assert.match(frame, /if \(worn\) readControls\(input, driving >= 0, foot, drive, this\.wearerPace\)\n\s+else readControls\(input, driving >= 0, foot, drive\)\n\s+if \(worn && this\.wearer\.holding\) restControls\(foot, drive, /, 'the body stands and the car is braked')
  // The body goes after a wearer who has walked in their own room: never where its place is sent to others or saved.
  assert.match(frame, /if \(worn && !this\.bodyOnRecord\) \{\n\s+walking = foot\.x !== 0 \|\| foot\.z !== 0\n\s+if \(!walking && !this\.wearer\.away\) this\.rig\.follow\(foot, WALK\)\n\s+\}/)
  assert.equal(ENGINE.match(/this\.rig\.follow\(/g)?.length, 1)
  before(frame, 'this.rig.onFoot(cam, av.x', 'if (worn) this.showWearer(nowMs, dt, st)', 'placed against this frame\'s head')
  before(frame, 'if (worn) this.showWearer(nowMs, dt, st)', 'this.lookAtOperator(driving >= 0, dt)', 'before anything reads what it changed')
  assert.match(frame, /if \(worn\) try \{ this\.onBeat\?\.\(nowMs\) \}/)
  assert.match(APP, /engine\.frame\(now\)\n(?:\s*\/\/[^\n]*\n)*\s+if \(!engine\.worn \|\| now - lastBeat > BEAT_LATE_MS\) beat\(now\)/, 'once a frame, from the headset\'s or the page\'s, never both; the page\'s own goes on where the headset\'s draws nothing')
  assert.match(APP, /const beat = \(now: number\) => \{\n\s+if \(!engine\) return\n\s+lastBeat = now\n/)
  assert.match(APP, /e\.onBeat = beat\n/)
  // The console says the hour it has set, also while the light of the city has still to follow it (payClock).
  assert.match(ENGINE, /\n {6}clock: \(\) => formatClock\(this\.askedHour\),/)
})

test('the session is asked for synchronously inside the gesture, and only from the safety notice\'s Start; the console and the touch menu bring the notice up; split screen refuses', () => {
  // One line asks the browser, in the one call the notice's Start makes.
  const start = between(ENGINE, '  startXr(mode: XrSessionMode): Promise<string> {', '\n  }\n')
  assert.match(start, /return \(refusal === null \? this\.xr\.enter\(mode\) : Promise\.resolve\(refusal\)\)\.then\(/)
  assert.equal(ENGINE.match(/this\.xr\.enter\(/g)?.length, 1)
  assert.doesNotMatch(ENGINE, /this\.startXr\(/, 'nothing in the engine starts one for itself')
  assert.match(ENGINE, /^ {2}enterXr\(mode: XrSessionMode\): string \{\n\s+const refusal = this\.xrRefusal\(\)\n\s+if \(refusal !== null\) return refusal\n\s+if \(!this\.onXrNotice\) return 'refused: the safety notice cannot be shown here'\n\s+this\.onXrNotice\(mode\)\n\s+return NOTICE_FIRST\n\s+\}/m, 'a host that cannot show it starts nothing')
  assert.doesNotMatch(ENGINE, /async (enterXr|startXr|xrCommand|toggleXr)\(/, 'no await before the browser is asked: the user activation would be spent')
  assert.match(ENGINE, /^ {2}toggleXr\(\): void \{\n\s+if \(this\.xr\.presenting\) \{ void this\.xr\.exit\(\); return \}\n\s+const line = this\.enterXr\(/m)
  // The page's part: the card asks every time (no agreement is remembered), and its Start asks the engine in the press.
  assert.match(APP, /const startHeadset = \(\): void => \{\n\s+const mode = notice\?\.mode\n\s+setNotice\(null\)\n(?:\s*\/\/[^\n]*\n)*\s+if \(mode\) void engine\?\.startXr\(mode\)\.then\(\(line\) => \{ if \(termOpenRef\.current\) termRef\.current\?\.print\(/)
  assert.equal(APP.match(/startXr\(/g)?.length, 1)
  assert.match(APP, /e\.onXrNotice = \(mode\) => setNotice\(\{ mode \}\)/)
  assert.match(APP, /\{notice && engine && failure === null && locked === null && <HeadsetNotice asking=\{notice\.mode !== null\} onStart=\{startHeadset\} onClose=\{closeNotice\} \/>\}/)
  assert.match(NOTICE_CARD, /data-headset="start" onClick=\{onStart\}/, 'the press itself, not a timer or a promise after it')
  before(NOTICE_CARD, 'data-headset="later"', 'data-headset="start"', 'a pad\'s press with nothing focused leaves')
  assert.match(NOTICE_CARD, /noticeParagraphs\('opaque'\)/, 'the full warning: before a session nothing says whether the room will show')
  assert.match(ENGINE, /xr: \(arg\?: 'vr' \| 'ar' \| 'off' \| 'notice' \| 'recentre'\) => this\.xrCommand\(arg\),/)
  assert.match(ENGINE, /xr: \{ state: this\.xr\.state, detail: this\.xrLine\(\) \},/)
  const cmd = between(COMMANDS, '  xr(args, b) {', '\n  },\n')
  assert.match(cmd, /const r = b\.xr\(a\)\n\s+if \(typeof r === 'string'\) return/)
  assert.doesNotMatch(cmd, /await/)
  assert.match(COMMANDS, /\{ name: 'xr', usage: 'xr \[vr\|ar\|off\|notice\|recentre\]', summary: '[^']*experimental/)
  assert.match(COMMANDS, /^ {2}xr: \['ar', 'notice', 'off', 'recentre', 'vr'\],$/m)
  assert.match(BRIDGE, /^ {2}xr\(arg\?: 'vr' \| 'ar' \| 'off' \| 'notice' \| 'recentre'\): string \| Promise<string>$/m)
  assert.match(BRIDGE, /xr: down,/)
  assert.match(MENU_ITEMS, /\.\.\.\(host\.onHeadset \? \[\{ id: 'headset', label: tr\('menu\.headset'\), on: host\.headset === true, run: host\.onHeadset, gesture: true \}\] : \[\]\),/)
  assert.match(APP, /onHeadset: hud\.supplier\.xr\.state === 'unsupported' \? undefined : \(\) => engine\.toggleXr\(\),/)
  assert.match(APP, /headset: hud\.supplier\.xr\.state === 'vr' \|\| hud\.supplier\.xr\.state === 'ar',/)
})

test('the page\'s part: the kept choices come back, its reading settings and the microphone reach the wearer, it knows when they see the city, and its notice holds the game\'s input', () => {
  // What the engine does with each of them is run in xrCity.test.ts.
  for (const line of [
    'e.setComfort(loadComfort(localStore()))\n',
    'e.onWorn = setHeadsetOn\n',
    'engine?.setWearerReading({ size: access.captions, contrast: high, calm })',
    "engine.setWearerMic(micIsOpen(mic.phase) ? 'live' : mic.phase === 'muted' ? 'muted' : 'off')",
    'if (notice !== null) engine?.input.suspend(true)',
  ]) assert.ok(APP.includes(line), line)
  assert.match(ENGINE, /if \(this\.rig\.headset\) this\.xrInput\.haptics\.fire\('ping', this\.xrInput\.sources\)\n/, 'and a ping that was placed is felt')
})

test('Input: the headset mapper is read with the pad under the same shield; its turn moves the body yaw once; suspend and release reset it; it counts as engagement', () => {
  const readXr = between(INPUT, '  private readXr(): number {', '\n  }\n')
  assert.match(readXr, /const edges = xr\.read\(\)\n\s+if \(xr\.turn !== 0\) \{ this\.yaw -= xr\.turn; xr\.turn = 0 \}\n\s+if \(xr\.active\) this\.lastSource = 'gamepad'\n\s+return edges/)
  assert.match(INPUT, /const a = this\.analog, p = xr \? mergeAnalog\(this\.padXr, this\.pad, xr\.analog\) : this\.pad/)
  assert.equal(INPUT.match(/this\.xr\?\.reset\(\)/g)?.length, 2, 'suspend and releaseHeld')
  assert.match(INPUT, /return this\.locked \|\| this\.touchEngaged \|\| this\.mapper\.used \|\| \(this\.xr\?\.used \?\? false\)/)
})

test('the head rig: under a headset the camera is composed under the rig and detached with its world transform (xrHead.test.ts has what it does)', () => {
  const place = between(HEAD, '  private composeAt(', '\n  }\n')
  before(place, 'camera.parent = rig', 'this.compose!(camera)', 'composed under the rig')
  before(place, 'this.compose!(camera)', 'camera.parent = null', 'and let go of it')
  // A frame that is posed and one whose jump has to wait are both read back.
  for (const way of ['applyHeadset', 'stay']) assert.match(between(HEAD, `  private ${way}(`, '\n  }\n'), /\n {4}this\.readBack\(camera\)$/, way)
  const back = between(HEAD, '  private readBack(', '\n  }\n')
  assert.match(back, /camera\.rotation\.order = 'YXZ'\n\s+camera\.matrix\.copy\(camera\.matrixWorld\)\n\s+camera\.matrix\.decompose\(camera\.position, camera\.quaternion, camera\.scale\)/)
  assert.match(back, /pose\.pitch = camera\.rotation\.x/, 'unclamped: the headset owns the pitch')
})

test('no pose of a wearer\'s can leave: no file of the headset\'s names a store or a way out, only the nine choices are kept, a recording made in a session holds the body\'s eye, the body goes nowhere for the wearer\'s own steps while its place is sent or saved, and the one thing their look decides there, the way a walk by stick goes, is said', () => {
  const WAYS_OUT = /\blocalStorage\b|\bsessionStorage\b|\bindexedDB\b|\bcaches\b|\bfetch\(|\bXMLHttpRequest\b|\bWebSocket\b|\bEventSource\b|\bRTCPeerConnection\b|\bBroadcastChannel\b|\bsendBeacon\b|\bpostMessage\b|\bdocument\.cookie\b|\bnew Worker\b|\bconsole\.|\bshowSaveFilePicker\b|\bcreateObjectURL\b/
  const files = ['./xrSession.ts', './xrComfort.ts', './xrPlate.ts', './xrMenu.ts', './xrView.ts', './xrWearer.ts', './head.ts', './headsetNotice.ts', './HeadsetNotice.tsx', '../04_Connect_Hardware/xrInput.ts', '../04_Connect_Hardware/xrHaptics.ts', '../04_Connect_Hardware/xrSystem.ts']
  for (const f of files) {
    // The code, not what the comments say about it.
    const code = read(f).replace(/\/\*[^]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
    assert.ok(code.length > 200, f)
    assert.doesNotMatch(code, WAYS_OUT, f)
  }
  assert.match(APP, /e\.onComfort = \(c\) => saveComfort\(localStore\(\), c\)/)
  // The features asked of the browser are the ones used: no joints of a hand, no outline of a room, no eye tracking.
  assert.match(SESSION, /optional: Object\.freeze\(\['local-floor'\]\)/)
  assert.match(ENGINE, /cam = this\.rig\.headset \? \{ x: s\.customer\.x, y: at\.feetY \+ this\.rig\.eyeHeight, z: s\.customer\.z \} : this\.world\.camera\.position/)
  assert.match(ENGINE, /private get bodyOnRecord\(\): boolean \{\n\s+return this\.netRoom \|\| this\.recorder\.state\.active\n\s+\}/)
  assert.match(ENGINE, /if \(this\.sim\.state\.driving < 0 && !this\.bodyOnRecord\) this\.input\.yaw = this\.rig\.facing\n\s+this\.rig\.recentre\(\)/, 'nor is it turned to their facing')
  // The stick walks where the headset looks, and what a room is sent of a step is its velocity: so it shows the way they
  // faced, as it does from a flat screen. The notice says so in the line under what is read, wherever that is shown.
  assert.match(between(ENGINE, '  private netMoveOf(', '\n  }\n'), /return \{ mode: 'foot', x: sent\.x, z: sent\.z, n, heading: this\.foot\.heading, at: /)
  assert.match(HEADSET_NOTICE.room, /\bgoes the way you look\b.*\brecording\b.*\bway you faced\b/)
  before(NOTICE_CARD, '{HEADSET_NOTICE.reads}</p>', '{HEADSET_NOTICE.room}</p>', 'both, one under the other')
  // What the check and the ?debug harness may read of a session says what is shown, not where the wearer is.
  const debug = between(ENGINE, '  xrDebug(): object {', '\n  }\n')
  assert.doesNotMatch(debug, /\bpose\b|headAt|facing|centre/)
})

test('the session: the loop is registered before setSession and the end listener after it; the loop is given back on every end; the state reaches the HUD and the namespace', () => {
  const start = between(SESSION, '  private async start(', '\n  }\n')
  before(start, 'void r.setAnimationLoop(this.loop)', 'await r.xr.setSession(session)', 'setSession captures the loop registered at that moment')
  before(start, 'await r.xr.setSession(session)', "session.addEventListener('end', this.onEnd)", "three's own end handler runs first")
  assert.match(start, /r\.xr\.cameraAutoUpdate = false/)
  const detach = between(SESSION, '  private detach(', '\n  }\n')
  assert.match(detach, /void r\.setAnimationLoop\(null\)\n\s+r\.xr\.enabled = false/)
  assert.match(SESSION, /required: Object\.freeze\(\['webgpu'\]\)/)
  assert.match(TELEMETRY, /xr: \{ state: XrState; detail: string \}/)
  assert.match(NAMESPACE, /put\('Hardware', 'Bus', 'xr', sup\.xr\.state\)/)
})

test('the numbers that the manual and docs/headset.md say of the headset are the code\'s', () => {
  const flat = (text: string): string => text.replace(/\s+/g, ' ')
  const manual = flat(between(read('../../MANUAL.md'), '## Headsets (WebXR)', '\n## Split screen')), page = flat(read('../../docs/headset.md'))
  const cm = (m: number): string => `${+(m * 100).toFixed(1)} cm`, sec = (ms: number): string => `${ms / 1000} s`
  const body = HEADSET_BODY, held = sec(XR_MENU_HOLD_MS)
  for (const said of [
    `once the head is ${cm(body.from)} from over the body`, `stops within ${cm(body.to)} of it`,
    `A head more than ${cm(XR_STRAY_M)} from the body for a second`, `or ${cm(body.rise)} higher or lower`,
    `a head lower than ${body.seatedBelow} m above the headset's floor`,
    `the left squeeze held for ${held} on foot`, `A pinch kept still for ${held} or longer`,
    `(under ${sec(PINCH.tapMs)} and ${cm(PINCH.tapM)}) is a tap`, `a run past ${cm(PINCH.runM)}`,
    `while the car is faster than ${XR_STEP_OUT_SPEED} m/s`,
  ]) assert.ok(manual.includes(said), `the manual: ${said}`)
  for (const said of [
    `comes after the head from ${cm(body.from)} away and stops under it within ${cm(body.to)}`, `a head under ${body.seatedBelow} m when it is captured`,
    `behind black: ${XR_FADE.holdMs} ms, then clear over ${XR_FADE.inMs} ms`,
    `moves the light after ${XR_MENU.firstRepeatMs} ms and then every ${XR_MENU.repeatMs} ms`, `has to rest on a row for ${XR_MENU.dwellMs} ms`,
  ]) assert.ok(page.includes(said), `docs/headset.md: ${said}`)
  // Said in words: for a second; back within a quarter of a second; clears within 0.4 s, and no other within a second of it.
  assert.deepEqual([body.hold, PINCH.lostMs, XR_FADE.holdMs + XR_FADE.inMs <= 400, XR_FADE.minGapMs], [1, 250, true, 1000])
})
