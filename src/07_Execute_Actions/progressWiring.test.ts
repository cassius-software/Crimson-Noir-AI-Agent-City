// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It pins the page-side wiring of the operator's progression cues and the checks the city
 * earns, which App, the engine and the HUD carry and Node cannot run: the deeds the engine hands App (the door key's
 * boarding, the clock, ghost and rain keys, a headset from the touch menu, a stretch driven or walked by the player's
 * own input, a word with someone near from the one setter a conversation names its partner through) and nowhere else,
 * so no setter the console, a script or an agent's act shares ever earns; a check's tap on the pad only while no guardrail holds the motors and
 * the page is shown, on the rumble alone; the chime in player 1's ears alone; one keeper listener in App, cueing a
 * success but not a reroll that stayed one, taken back on a halt and with the city; the wardrobe's check once per
 * visit from the card; the HUD's chip from the snapshot alone, read as text, its glow once, never cut, and still under
 * reduced motion, and on a phone the standing as a line of the header itself, always there, so no check moves the
 * screen, and no taller during the first walk than the header was without it; the progress card's ways in (the chip,
 * a phone's header, the Menu), one card at a time, the city's keys and mouse held under it by its own effect after
 * the other cards', its pad borrowed from the game while it reads it, and its every line the keeper's; the keeper
 * never built at module scope or by the engine or the recruiter; and a rest at home only
 * through the furnishing hooks, where the engine allows furnishing.
 * What breaks if it is removed? A shared setter could start earning (the console's own check would then be lost to the
 * skill's rest), a check's tap could drown out or stand in for the limiter's hum, the chime could play in every seat,
 * a stale listener could drive a stopped city, or a Node test could build the page's keeper, with no test going red.
 */
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), 'utf8')
const between = (src: string, from: string, to: string): string => {
  const a = src.indexOf(from), b = src.indexOf(to, a + from.length)
  assert.ok(a >= 0 && b > a, `missing ${from} … ${to}`)
  return src.slice(a, b)
}
const before = (src: string, first: string, second: string, why: string) => {
  const a = src.indexOf(first), b = src.indexOf(second)
  assert.ok(a >= 0, `missing ${first}`)
  assert.ok(b >= 0, `missing ${second}`)
  assert.ok(a < b, why)
}
/** The code without its comments (a line comment starts at // not preceded by a colon, as in URLs; JSX comments too). */
const code = (text: string): string => text.replace(/\{?\/\*[\s\S]*?\*\/\}?/g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
const count = (src: string, re: RegExp): number => src.match(re)?.length ?? 0
/** A method of the engine, from its signature to its closing brace at two spaces. */
const method = (src: string, signature: string): string => between(src, `  ${signature}`, '\n  }\n')

const ENGINE = read('./engine.ts')
const ENGINE_CODE = code(ENGINE)
const APP = read('../App.tsx')
const APP_CODE = code(APP)
const HUD = read('./Hud.tsx')
const CSS = read('../index.css')
const CARD = read('./ProgressCard.tsx')
const MENU_ITEMS = read('../04_Connect_Hardware/menuItems.ts')
const TOUCH = read('../04_Connect_Hardware/TouchControls.tsx')
const RECRUITMENT = read('../08_Swarm/recruitment.ts')
const FRAME = between(ENGINE, '  frame(nowMs: number): void {', '  /** One drawn frame')
const RECEIVED = method(ENGINE, 'private received(s: StepState, prev: StepState): void {')
const ENTERED = between(RECEIVED, "if (ev.e === 'entered') {", "} else if (ev.e === 'exited') {")
const TOGGLE_XR = method(ENGINE, 'toggleXr(): void {')
const DISTANCE_DEED = method(ENGINE, 'private distanceDeed(d: number, metres: number): void {')
const TALKING_TO = method(ENGINE, 'setTalkingTo(agent: number | null): void {')
const CHECK_CUE = method(ENGINE, 'checkCue(degree: number, label?: string, run = 0): void {')
const WORK_CUE = method(ENGINE, 'workCue(label?: string): void {')
const TAP = method(ENGINE, 'private tap(twice: boolean): void {')
const TRAVELLED = method(ENGINE, 'private travelled(d: number, metres: number): void {')
/** The effect that builds the city around the engine (its frame loop, the engine's wiring, its teardown). */
const EFFECT = between(APP, '    const canvas = canvasRef.current\n', '  // The boot\'s failure first')
const HALT = between(EFFECT, '        e.onHalt = (reason) => {', '\n        }\n')
const TEARDOWN = between(EFFECT, '    return () => {\n      cancelled = true', '\n    }\n  }, [')
const GUI = between(APP, 'function GuiShell(', 'export default App')

test('engine: a check\'s tap joins the rumble alone, after the guardrails, and only where they leave the motors still', () => {
  const motors = between(FRAME, 'lightbar: number = LIGHTBAR.rest\n', 'this.rumble(rumble, hold, snap, lightbar)')
  assert.equal(count(ENGINE, /this\.rumble\(rumble, hold, snap, lightbar\)/g), 1, 'one send to the motors a frame, byte-identical')
  assert.match(motors, /\n {4}if \(rumble === 0\) rumble = pulseLevel\(nowMs - this\.rewardAt, this\.rewardTaps\)\n {4}if \(!this\.hapticsOn\) \{ rumble = 0; snap = 0 \}\n/)
  before(motors, 'rumble = thump ? HAPTICS.pulse : st.haptics.limited ? HAPTICS.limiter : 0', 'if (rumble === 0) rumble = pulseLevel(', 'the guardrails decide first, so the thump and the limiter\'s hum win')
  const body = code(motors)
  for (const line of body.split('\n').filter((l) => /pulseLevel|rewardAt|rewardTaps/.test(l))) {
    assert.doesNotMatch(line, /\b(?:hold|snap|lightbar|trigger)\s*=(?!=)/, `a cue never reaches the hold, the snap, the lightbar or the trigger: ${line.trim()}`)
  }
  assert.deepEqual(body.match(/\bsnap = [^\n;}]+/g)?.map((m) => m.trim()), ['snap = thump ? HAPTICS.pulse : 0', 'snap = 0'], 'the thump and the haptics-off zeroing, nothing else')
  assert.deepEqual(body.match(/\blightbar = [^\n;}]+/g)?.map((m) => m.trim()), ['lightbar = thump ? LIGHTBAR.thump : st.haptics.limited ? LIGHTBAR.limited : LIGHTBAR.rest'])
  assert.deepEqual(body.match(/\bhold = [^\n;}]+/g)?.map((m) => m.trim()), ['hold = st.haptics.limited ? HAPTICS.hold : 0'])
  // The guardrails' own resets leave the cue's fields alone.
  for (const reset of [FRAME, RECEIVED]) assert.doesNotMatch(code(reset), /this\.reward(?:At|Taps) = /, 'only the cue\'s tap and setHaptics write the cue')
  assert.match(ENGINE, /^import \{ PULSE, pulseLevel, type HalOutputs \} from '\.\.\/04_Connect_Hardware\/hal\.ts'$/m, 'the envelope is hal.ts\'s, tested there')
})

test('engine: checkCue chimes in player 1\'s ears alone, taps a pad only unsplit and unguarded, and vibrates a phone; all of it behind haptics', () => {
  assert.match(CHECK_CUE, /if \(this\.halted \|\| this\.disposed \|\| !\(degree >= SUCCESS\)\) return/, 'nothing once the city has stopped, nothing for a miss')
  assert.equal(count(CHECK_CUE, /this\.audio\.chime\(/g), 1, 'player 1\'s soundscape')
  assert.match(CHECK_CUE, /this\.audio\.chime\(critical \? 'critical' : 'success', label, run\)\n\s+this\.tap\(critical\)$/, 'the run raises the chime and nothing else; the hands get one tap or two by the degree')
  // A job done or a mark reached: its own figure and two taps, by the same road, and nothing once the city has stopped.
  assert.match(WORK_CUE, /if \(this\.halted \|\| this\.disposed\) return\n\s+this\.audio\.chime\('job', label\)\n\s+this\.tap\(true\)$/)
  assert.equal(count(ENGINE_CODE, /this\.tap\(/g), 2, 'the two cues and nothing else tap')
  for (const cue of [CHECK_CUE, WORK_CUE, TAP]) {
    assert.doesNotMatch(code(cue), /views\[|for \(|forEach|\.map\(/, 'never every seat\'s soundscape')
    assert.doesNotMatch(code(cue), /\bset[A-Z]\w*\(|await\b|new (?:Float32Array|AudioBuffer)\b/, 'it starts a buffer and sets numbers, nothing more')
    assert.doesNotMatch(cue, /\b(?:hold|snap|lightbar|trigger):/, 'the immediate tap carries nothing but the rumble')
  }
  assert.match(TAP, /^[^\n]*\n\s+if \(!this\.hapticsOn\) return\n/, 'the chime is sound, not haptics: the tap alone is behind the setting')
  assert.match(TAP, /if \(device === 'touch'\) \{\n\s+this\.input\.hal\.vibrate\(twice \? PULSE\.phoneCritical : PULSE\.phone\)/)
  assert.match(TAP, /if \(device !== 'gamepad' \|\| this\.views\.length > 1 \|\| this\.input\.hal\.asleep\) return/, 'the bus sends one rumble to every pad, so never in split screen; and no tap kept while the page is hidden')
  before(TAP, 'this.input.hal.asleep) return', 'this.rewardAt = performance.now()', 'a hidden page stamps no tap')
  before(TAP, 'this.input.hal.asleep) return', 'this.input.hal.output(', 'and sends none for the bus to replay on return (hal.test.ts asleep)')
  assert.match(TAP, /if \(!guarded\) this\.input\.hal\.output\(\{ rumble: PULSE\.level \}\)/, 'the first tap at once, on the rumble alone')
})

test('engine: the metres the jobs count are player 1\'s own, told beside the deeds paid by distance and under the same test', () => {
  assert.match(ENGINE, /^ {2}onTravel: \(\(deed: number, metres: number\) => void\) \| null = null$/m)
  assert.match(TRAVELLED, /if \(!this\.onTravel \|\| this\.halted \|\| this\.disposed\) return\n\s+try \{ this\.onTravel\(d, metres\) \} catch \(e\) \{ this\.errors\.push\(`progress: /, 'a host\'s error never breaks the frame')
  assert.equal(count(ENGINE_CODE, /this\.travelled\(/g), 2)
  assert.equal(count(code(RECEIVED), /this\.travelled\(/g), 2, 'both from the audited states, where the distance is measured')
  assert.match(RECEIVED, /if \(this\.ownWalk\) this\.distanceDeed\(DEED\.walk, d\)\n\s+if \(this\.ownWalk\) this\.travelled\(DEED\.walk, d\)\n\s+\}/, 'inside the teleport test, and only a walk the player made')
  assert.match(RECEIVED, /if \(this\.ownDrive\) this\.distanceDeed\(DEED\.drive, d\)\n\s+if \(this\.ownDrive\) this\.travelled\(DEED\.drive, d\)\n/)
  assert.equal(count(ENGINE_CODE, /onTravel/g), 3, 'declared, tested and called once')
})

test('engine: the deeds are player 1\'s presses, boarding and own stretches, never a setter the console, a script or an agent\'s act shares', () => {
  const deeds = count(ENGINE_CODE, /this\.deed\(/g)
  const inFrame = count(code(FRAME), /this\.deed\(/g)
  const inEntered = count(code(ENTERED), /this\.deed\(/g)
  const inXr = count(code(TOGGLE_XR), /this\.deed\(/g)
  const inDistance = count(code(DISTANCE_DEED), /this\.deed\(/g)
  const inTalk = count(code(TALKING_TO), /this\.deed\(/g)
  assert.equal(inFrame, 4, 'the two clock keys, the ghost key and the rain key')
  assert.equal(inEntered, 1, 'the boarding')
  assert.equal(inXr, 1, 'a headset from the touch menu')
  assert.equal(inDistance, 1, 'a stretch driven or walked')
  assert.equal(inTalk, 1, 'a word with someone near')
  assert.equal(deeds, inFrame + inEntered + inXr + inDistance + inTalk, 'and nowhere else')
  // A word with someone near: from the one setter a conversation names its partner through (talk.ts #link, which the
  // debug hook's stand-in never reaches), once for each person named and never for nobody or the same person again.
  assert.match(TALKING_TO, /const was = this\.talkingTo\n\s+this\.talkingTo = [^\n]+\n(?:\s+\/\/[^\n]*\n)+\s+if \(this\.talkingTo >= 0 && this\.talkingTo !== was\) this\.deed\('voice'\)/)
  assert.match(read('./talk.ts'), /False for the debug partner: no link, no partner call, no caption\./, 'the stand-in is nobody\'s deed')
  for (const sig of ['setGhost(on: boolean): string {', 'setMatrix(on: boolean): string {', 'debugSetHour(h: number): void {', 'cityKnobs(): CityKnobs {', 'interact(): void {', 'private xrHost(): XrHost {', 'checkCue(degree: number, label?: string, run = 0): void {']) {
    assert.doesNotMatch(code(method(ENGINE, sig)), /\bdeed\(|onDeed/, `${sig} earns nothing`)
  }
  // Once per press: each of the frame's deeds sits on a key's edge.
  assert.match(FRAME, /^ {4}if \(input\.take\('timeForward'\)\) \{ [^\n]*this\.deed\('optics'\) \}$/m)
  assert.match(FRAME, /^ {4}if \(input\.take\('timeBack'\)\) \{ [^\n]*this\.deed\('optics'\) \}$/m)
  assert.match(FRAME, /^ {4}if \(input\.take\('matrix'\)\) \{ this\.toast\('Rain mode', [^\n]*this\.deed\('optics'\) \}$/m, 'the touch menu\'s name for it')
  const ghost = between(FRAME, "    if (input.take('ghost')) {", '\n    }\n')
  assert.match(ghost, /if \(line\.startsWith\('on:'\) \|\| \(line === 'off' && this\.views\.length === 1 && !this\.rig\.headset && this\.options\.post\)\) this\.deed\('optics'\)/, 'only a view that showed or went away')
  // The door key is stamped where the press is taken, never in interact() (scripts, harnesses and __SIM__ share it).
  // (A press a shop's card took is no door press: storefronts.ts, storeWiring.test.ts.)
  assert.match(FRAME, /^ {4}if \(input\.take\('interact'\) && !this\.browse\(true\) && !this\.openHome\(true\)\) \{ this\.doorPressedAt = performance\.now\(\); this\.interact\(\) \}$/m)
  assert.doesNotMatch(method(ENGINE, 'interact(): void {'), /doorPressedAt/)
  assert.equal(count(ENGINE_CODE, /this\.doorPressedAt = performance\.now\(\)/g), 1)
  assert.match(ENTERED, /if \(!ev\.room && performance\.now\(\) - this\.doorPressedAt < DOOR_DEED_MS\) \{\n\s+this\.doorPressedAt = -Infinity\n\s+this\.deed\('piloting'\)/, 'a room\'s correction never pays, and one press pays one boarding')
  assert.match(TOGGLE_XR, /if \(!this\.xr\.presenting\) this\.toast\('Headset', line\)\n\s+else this\.deed\('optics'\)/)
  // A host's error never breaks the frame, and the host's answer (a check was made) comes back for the meters.
  const deed = method(ENGINE, 'private deed(skill: OperatorSkill): boolean {')
  assert.match(deed, /if \(this\.halted \|\| this\.disposed\) return false/)
  assert.match(deed, /try \{ return this\.onDeed\?\.\(skill\) === true \} catch \(e\) \{ this\.errors\.push\(`progress: /)
  assert.match(ENGINE, /^ {2}onDeed: \(\(skill: OperatorSkill\) => boolean\) \| null = null$/m)
})

test('engine: a stretch earns only by player 1\'s own keys, stick or pedals, counted from the audited states, and a refused one is settled, never banked', () => {
  // The rule is cityDeeds.ts's (tested there); the engine only says which metres are the player's own.
  assert.match(ENGINE, /^import \{ DEED, DEED_SKILL, cover, newDeedMeters, settle \} from '\.\.\/02_Define_The_Rules\/cityDeeds\.ts'$/m)
  assert.match(DISTANCE_DEED, /if \(!this\.onDeed \|\| !cover\(this\.deedMeters, d, metres\)\) return\n\s+settle\(this\.deedMeters, d, this\.deed\(DEED_SKILL\[d\]\)\)/, 'nothing counted without a host; the host\'s answer settles the meter')
  assert.equal(count(ENGINE_CODE, /this\.distanceDeed\(/g), 2)
  assert.equal(count(code(RECEIVED), /this\.distanceDeed\(/g), 2, 'both from the audited states, where the distance is measured')
  assert.match(RECEIVED, /if \(d <= 0\.5 \+ RUN \* stepDt \* 1\.5\) \{\n\s+this\.walked \+= d\n\s+if \(this\.ownWalk\) this\.distanceDeed\(DEED\.walk, d\)\n\s+if \(this\.ownWalk\) this\.travelled\(DEED\.walk, d\)\n\s+\}/, 'a teleport is not a walk, and a walk nobody made is not a deed')
  assert.match(RECEIVED, /const d = Math\.abs\(s\.poses\[s\.driving \* POSE\.stride \+ POSE\.speed\]\) \* stepDt\n\s+this\.driven \+= d\n\s+if \(this\.ownDrive\) this\.distanceDeed\(DEED\.drive, d\)/)
  // Whose move it is: read off the controls frame() built for player 1, before a script's walk takes the feet over.
  assert.deepEqual(ENGINE_CODE.match(/this\.own(?:Walk|Drive) = [^\n;}]+/g)?.map((m) => m.trim()), [
    'this.ownDrive = driving >= 0 && (drive.fwd > 0 || drive.back > 0)',
    'this.ownWalk = driving < 0 && (foot.x !== 0 || foot.z !== 0)',
    'this.ownWalk = false',
    'this.ownWalk = false',
  ], 'set in one place, and only ever taken back after it')
  assert.equal(count(code(FRAME), /this\.own(?:Walk|Drive) = /g), 4, 'all in frame()')
  before(FRAME, 'readControls(input, driving >= 0, foot, drive)', 'this.ownDrive = driving >= 0', 'from the controls just read')
  before(FRAME, 'this.ownWalk = driving < 0', 'applyWalk(this.scriptedWalk, nowMs, foot)', 'before a script\'s walk overrides the keys')
  assert.match(FRAME, /if \(applyWalk\(this\.scriptedWalk, nowMs, foot\)\) this\.ownWalk = false\n/, 'a script\'s or a harness\'s walk earns nothing')
  assert.match(FRAME, /if \(this\.homeCard !== null\) \{ foot\.x = 0; foot\.z = 0 \}\n(?:\s+\/\/[^\n]*\n)?\s+if \(foot\.x === 0 && foot\.z === 0\) this\.ownWalk = false\n/, 'nor a stick held under a card that holds the avatar')
})

test('the keeper: built in App\'s city shell alone, never at module scope, never by the engine or the recruiter', () => {
  const calls = count(APP_CODE, /\bpageProgress\(/g)
  assert.ok(calls > 0)
  assert.equal(count(code(GUI), /\bpageProgress\(/g), calls, 'every call inside GuiShell\'s closures')
  assert.doesNotMatch(between(APP, 'function TtyShell({ vram }: { vram: string | null }) {', 'function App() {'), /pageProgress|progress/i, 'the console shell has no city to earn in')
  for (const [name, src] of [['engine.ts', ENGINE], ['recruitment.ts', RECRUITMENT]] as const) {
    assert.doesNotMatch(code(src), /pageProgress|progress\.ts'/, `${name} never reaches the keeper`)
  }
  assert.match(ENGINE, /^import type \{ OperatorSkill \} from '\.\.\/02_Define_The_Rules\/progression\.ts'$/m, 'a type, erased at runtime')
  assert.doesNotMatch(ENGINE, /^import \{[^}]*\} from '[^']*progression\.ts'$/m, 'no value from the rules')
})

test('App: one keeper listener cues every success and is taken back on a halt and with the city; the deeds and the recruiter earn into the same keeper', () => {
  assert.equal(count(APP_CODE, /pageProgress\(\)\.subscribe\(/g), 1, 'one listener')
  const listener = between(EFFECT, '        uncheck = pageProgress().subscribe((c, news) => {', '\n        })\n')
  assert.match(listener, /const at = performance\.now\(\)\n\s+if \(worthCue\(c\)\) \{\n\s+cue = cueOf\(c, at, news\)\n\s+e\.checkCue\(c\.degree, cueLabel\(c, news\), news\?\.runBefore \?\? 0\)\n/, 'a success, but not a reroll that stayed one (progress.ts worthCue, tested there); the run it was made on raises its chime and is named in its caption')
  assert.match(listener, /\n\s+const surprise = surpriseToast\(c\)\n\s+if \(surprise\) e\.toast\(surprise\.title, surprise\.body\)\n\s+\}\n/, 'a find or a windfall is toasted, inside the same guard, in finished words (progress.ts surpriseToast, tested there)')
  // The work that repeats, on the same listener: the job in hand for the HUD from every step, and a job done or a
  // mark reached cued and toasted once, outside the check's guard, since a stretch driven or walked is no check.
  assert.match(listener, /\n {10}work = workCueOf\(news, at, work\)\n {10}if \(worthWork\(news\)\) \{\n\s+const done = workToast\(news\)\n\s+e\.workCue\(done\?\.title\)\n\s+if \(done\) e\.toast\(done\.title, done\.body\)\n {10}\}\n/)
  // And a board that stands still under this player's checks, said once with the way out (progress.ts stillAfter and stillToast, tested there).
  assert.match(listener, /\n {10}const was = still\n {10}still = stillAfter\(was, c, news\)\n {10}const swap = stillToast\(was, still\)\n {10}if \(swap\) e\.toast\(swap\.title, swap\.body\)$/)
  assert.match(EFFECT, /^ {4}let still = 0$/m, 'a plain variable beside the cues')
  assert.equal(count(APP_CODE, /workToast\(/g), 1)
  assert.equal(count(APP_CODE, /e\.workCue\(/g), 1)
  assert.match(EFFECT, /^ {8}e\.onTravel = \(deed, metres\) => pageProgress\(\)\.travel\(deed, metres\)$/m, 'the engine\'s own metres reach the keeper, which counts them for the jobs')
  assert.match(EFFECT, /s\.supplier\.progress = hudProgress\(pageProgress\(\), cue, now, work\)/, 'the HUD reads both cues from the loop')
  assert.match(EFFECT, /^ {4}let work: WorkCue \| null = null$/m, 'a plain variable, as the check\'s cue is')
  assert.equal(count(APP_CODE, /surpriseToast\(/g), 1)
  assert.doesNotMatch(code(listener), /\bset[A-Z]\w*\(|await\b/, 'a check inside a frame or a worker message touches no React state')
  assert.match(EFFECT, /^ {8}e\.onDeed = \(skill\) => pageProgress\(\)\.earn\(skill\) !== null$/m, 'and the engine hears whether a check was made')
  assert.equal(count(APP_CODE, /earn\('voice'\)/g), 0, 'a word with someone near is the engine\'s to say (setTalkingTo), through that seam')
  assert.match(EFFECT, /^ {8}unearn = earnFromRecruiter\(pageProgress\(\), r\)$/m)
  before(EFFECT, 'e.onRally = (req) =>', 'e.onDeed = (skill) =>', 'beside the engine\'s other host seam')
  for (const [where, slice] of [['onHalt', HALT], ['the cleanup', TEARDOWN]] as const) {
    assert.match(slice, /unfollow\?\.\(\)\n\s+uncheck\?\.\(\)\n\s+unearn\?\.\(\)\n/, `${where} takes both back after the recruiter's other listeners`)
  }
  assert.match(EFFECT, /unfollow = \(\) => \{ unfollowMemory\(\); unmirror\(\); roster\.keepOnly\(\[\]\) \}/, 'unfollow is unchanged')
  // The HUD's chip: from the loop, read off the plain cue, before the snapshot goes to React.
  const loop = between(EFFECT, 'const loop = (now: number) => {', 'raf = requestAnimationFrame(loop)')
  assert.match(loop, /s\.supplier\.progress = hudProgress\(pageProgress\(\), cue, now, work\)/)
  before(loop, 's.supplier.progress = hudProgress(', 'setHud(s)', 'on the snapshot React sees')
  assert.equal(count(APP_CODE, /\bhudProgress\(/g), 1)
  assert.match(APP, /^ {4}haptics: q\.get\('haptics'\) !== '0',$/m, '?haptics=0 starts them off')
})

test('App: a rest at home goes through the page\'s one keeper from the furnishing hooks inside GuiShell, only where engine.furnishRefusal is null, with the deed\'s level and the kinds homePlaced draws; the engine, the HUD and the operator never reach it', () => {
  assert.equal(count(APP_CODE, /\brestTake\(/g), 1)
  assert.equal(count(APP_CODE, /\brestOffer\(/g), 1)
  const hooks = between(GUI, '  const furnishHooks = useMemo((): FurnishHooks | null => (engine ? {', '} : null), [engine, keeper])')
  assert.match(hooks, /^ {6}offer: \(home: number\) => \{ const r = restInputs\(home, homesRef\.current, keeper\); return restOffer\(pageProgress\(\), r\.level, r\.kinds\) \},$/m)
  assert.match(hooks, /^ {6}take: \(home: number\) => \{ const r = restInputs\(home, homesRef\.current, keeper\); return engine\.furnishRefusal\(home\) \?\? restTake\(pageProgress\(\), r\.level, r\.kinds\) \},$/m, 'the engine\'s gate checked again before the keeper rests')
  // What a rest is measured by: the deed's level in the catalogue (a sky floor's is its deed's), and the kinds the
  // engine draws there.
  const inputs = between(APP, 'function restInputs(', '\n}\n')
  assert.ok(inputs.includes('level: itemById(DEED_BASE + deedOf(home))?.level ?? 0'))
  assert.ok(inputs.includes('kinds: comfortOf(homePlaced(home, record, ownedHomes(keeper), ownedLines(keeper)))'))
  assert.match(APP, /^import \{ homePlaced, roomName \} from '\.\/07_Execute_Actions\/homeView\.ts'$/m)
  assert.match(APP, /^import \{ deedOf \} from '\.\/02_Define_The_Rules\/homeGrid\.ts'$/m)
  // Nothing else reaches the rest: not the engine, the HUD, the operator's script facade or the recruiter.
  for (const [name, src] of [['engine.ts', ENGINE], ['Hud.tsx', HUD], ['operator.ts', read('./operator.ts')], ['recruitment.ts', RECRUITMENT]] as const) {
    assert.doesNotMatch(code(src), /restAtHome|homeRest|restTake|restOffer/, `${name} never rests`)
  }
})

test('App: the wardrobe card earns once a visit when the look really changes; the console\'s look keeps wearLook', () => {
  assert.match(APP, /onChange=\{wearFromCard\}/)
  assert.doesNotMatch(APP, /onChange=\{wearLook\}/)
  assert.match(APP, /^ {12}wear: wearLook,$/m, 'the console\'s knob earns for itself through its command')
  assert.match(APP, /const wearLook = useCallback\(\(next: Look\) => \{ setLook\(next\); saveLook\(next\) \}, \[\]\)/, 'and earns nothing itself')
  assert.match(APP, /const openLook = useCallback\(\(\) => \{ lookDeedRef\.current = false; setLookOpen\(true\)/, 'a new visit starts again')
  const card = between(APP, 'const wearFromCard = useCallback((next: Look) => {', '}, [wearLook])')
  assert.match(card, /wearLook\(next\)/)
  assert.match(card, /if \(!lookDeedRef\.current && LOOK_SLOTS\.some\(\(slot\) => next\[slot\] !== was\[slot\]\) && pageProgress\(\)\.earn\('commerce'\)\) lookDeedRef\.current = true/)
  assert.equal(count(APP_CODE, /earn\('commerce'\)/g), 1)
})

test('HUD: the progress chip reads the snapshot alone, goes with the H key, and glows once, softly, and never under reduced motion', () => {
  assert.doesNotMatch(HUD, /^import[^\n]*progress(?:Store)?\.ts'/m, 'the HUD imports no keeper: its words come finished in the snapshot')
  assert.match(HUD, /^import type \{ HudPing, HudProgress, Light, SipocSnapshot \} from '\.\.\/05_Observe_Environment\/telemetry\.ts'$/m)
  assert.match(HUD, /^const CALM = mediaStore\('\(prefers-reduced-motion: reduce\)'\)$/m)
  assert.match(HUD, /const progressChip = pr && !compact && <ProgressChip /, 'the chip is the wide screen\'s')
  assert.match(HUD, /const wallet = pr && compact && <WalletLine /, 'a phone has the standing in its header instead, whatever way it is held')
  assert.doesNotMatch(HUD, /toastAtWheel/, 'nothing comes and goes in the phone\'s column for a check any more')
  before(HUD, 'const progressChip =', 'const renderChip =', 'before the render chip\'s pinned stretch')
  assert.equal(count(HUD, /\{progressChip\}/g), 1, 'after the render chip in the wide layout')
  assert.equal(count(HUD, /\{renderChip\}/g), 3, 'the render chip\'s pin is untouched')
  assert.match(HUD, /\{renderChip\}\n\s+\{progressChip\}\n\s+<\/div>/, 'the wide column\'s last chip')
  assert.match(HUD, /\{renderChip\}\n\s+\{stacked && /, 'the compact column holds no chip of the progression\'s')
  // The phone's line: inside the header panel (so the panels' measure and Sloane's chip under them take it in), under
  // the name row, in both the upright and the short layout, and nowhere else.
  assert.equal(count(HUD, /\{wallet\}/g), 1)
  const header = between(HUD, '<div className={`relative max-w-full py-2 pr-3.5 pl-2.5 ${panel}`} data-hud="panel" data-fade={pr?.cue ? undefined : \'status\'}>', '{/* On a short screen the readout keeps to three lines')
  assert.match(header, /\n {18}<\/div>\n {18}\{wallet\}\n(?: {18,}[^\n]*\n)*? {18}\{upright && \(\n {20}<div className="mt-1 flex max-w-full items-center gap-2 text-\[11px\]" data-hud="status">/, 'the header\'s second row, not gated on upright or short, over the status line')
  const hidden = HUD.slice(HUD.indexOf('{!visible && (recChip || rc?.listening || captionStrip) && ('))
  assert.doesNotMatch(hidden, /progressChip|ProgressChip p=|\{wallet\}|WalletLine p=/, 'game feedback: it goes with the H key')
  const line = between(HUD, 'function WalletLine(', '\n}\n')
  assert.match(line, /data-hint="wallet" data-cue=\{p\.cue \?\? undefined\}/, 'its own name: [data-hint="progress"] stays the wide chip')
  assert.match(line, /\{paid \? \(p\.bonus \? `\$\{p\.bonus\} \$\{p\.delta\}` : p\.delta\) : done \? p\.workBrief : moving \? p\.job : p\.brief\}/, 'what the check paid in the standing\'s own place, a bonus\'s multiple leading it; then a job just done, then the job while its count moves, then the standing')
  assert.match(line, /const done = !paid && p\.workBrief !== ''\n\s+const moving = !paid && !done && p\.jobFresh && p\.job !== ''\n/, 'one at a time, the check first')
  assert.match(line, /paid \? \(p\.cue === 'critical' \|\| p\.bonus \? 'text-noir-amber' : 'text-white'\) : done \? 'text-white' : muted/, 'amber for a critical success and for a bonus; white for a job done; the job\'s count in the standing\'s own tone')
  assert.match(line, /data-line=\{paid \? 'paid' : done \? 'done' : moving \? 'job' : 'standing'\}/, 'which of them the line shows, for the browser\'s check')
  assert.match(line, /style=\{\{ width: `\$\{\(p\.jobShare \* 100\)\.toFixed\(1\)\}%` \}\}/, 'the job in hand as a bar beside the XP\'s')
  assert.match(line, /data-bonus=\{\(paid && p\.bonus\) \|\| undefined\}/)
  assert.match(line, /const paid = p\.cue !== null && p\.delta !== ''/, 'a check that paid nothing leaves the standing up')
  assert.match(line, /style=\{\{ width: `\$\{\(p\.xp \* 100\)\.toFixed\(1\)\}%` \}\}/, 'the XP as a bar')
  assert.match(line, /\n {6}<span className="sr-only">\{p\.label\}\{p\.jobSaid \? `\. \$\{p\.jobSaid\}` : ''\}<\/span>\n/, 'read in the chip\'s full words, the job and the run after the standing')
  assert.doesNotMatch(line, /aria-live|role="status"|role="alert"|animate-|scale-|translate-|\.animate\(/, 'not a live region, and nothing moves')
  assert.doesNotMatch(between(line, 'data-wallet="xp"', '</div>\n      <span'), /<div className="[^"]*rounded-full[^"]*" style=/, 'the fill is square-ended: high contrast rings every empty rounded mark as a dot (index.css)')
  // The line's box is no taller than the status line's (an 11 px line at 1.5 under a 4 px margin: 20.5 px): 2 px over
  // an 11 px line at 1.25, then 2 px over the 2 px bar: 19.75 px. The job's bar stands beside the XP's in that one
  // 2 px row, so the work that repeats adds no height. And while the first walk's strip stands in the
  // column the status line steps aside for it, so the header is no taller there than it was before the standing: the
  // header and the strip are all the column holds beside the minimap (walkphone, the browser's check of it, fails on
  // a 360 x 552 page with 24 px more).
  assert.match(line, /<div className="mt-0\.5 max-w-full text-\[11px\] leading-tight font-semibold tabular-nums" data-hint="wallet"/)
  assert.match(line, /<div aria-hidden className="mt-0\.5 flex w-full gap-1">\n\s+<div className="h-0\.5 min-w-0 flex-1 overflow-hidden rounded-full bg-noir-divider" data-wallet="xp">/)
  assert.match(line, /\{p\.job && \(\n\s+<div className="h-0\.5 min-w-0 flex-1 overflow-hidden rounded-full bg-noir-divider" data-wallet="job">\n\s+<div className="h-full bg-noir-titanium-200" style=/, 'the same 2 px, titanium: the crimson is the XP\'s')
  assert.equal(count(line, /\bmt-|\bpt-|\bpb-|\bmb-|\bh-\[/g), 2, 'no other margin or height in the line: the two the comment counts')
  assert.match(CSS, /\n\[data-hud-row\]:has\(~ \[data-hud='walk-slot'\]:not\(:empty\)\) \[data-hud='status'\] \{\n {2}display: none;\n\}\n/, 'the status line steps aside while the strip is in the slot')
  assert.match(HUD, /<div className=\{short \? 'flex max-w-full flex-wrap items-start gap-2' : 'contents'\} data-hud-row>/, 'the row the rule starts from, a sibling of the slot')
  assert.match(HUD, /\{lifted && <div ref=\{holdWalkSlot\} className="max-w-full empty:hidden" data-hud="walk-slot" \/>\}/, 'the slot the rule reads, empty without a strip')
  before(HUD, 'data-hud-row>', 'data-hud="walk-slot"', 'the row comes before the slot, as the rule\'s sibling combinator needs')
  const chip = between(HUD, 'function ProgressChip(', '\n}\n')
  assert.match(chip, /\n {6}<span className="sr-only">\{p\.label\}\{p\.jobSaid \? `\. \$\{p\.jobSaid\}` : ''\}\{onOpen \? '\. Open your progress' : ''\}<\/span>\n/, 'read in full words, as text a browse mode lands on (GlyphKey\'s way), and what a press does')
  // The work that repeats on the wide chip: the job in hand always, a job just done in its line (so the chip keeps its
  // size), the run beside it, and a bar of its share; hidden from a screen reader, which has the words above.
  assert.match(chip, /\{p\.job && \(\n\s+<span aria-hidden className="flex w-full max-w-full flex-col overflow-hidden pl-4" style=\{\{ maxHeight: workFold\(above, p\.cue \? \(p\.found \? 2 : 1\) : 0\) \}\}\n\s+data-hud="job" data-work=\{p\.work \? '' : undefined\}>/)
  // In a window too low for it that part folds away instead of reaching under Sloane's chip and the minimap: all or
  // nothing within a pixel of height, by the window less the on-screen keys in the HUD's own pixels, a check's lines, the
  // chips above and a header on two lines taking their room first. The numbers are the layout's, in rem of 16 px.
  const fold = between(HUD, 'const workFold = ', '\n}\n')
  assert.match(fold, /const room = `\$\{29\.375 \+ above \* 2\.40625 \+ lines \* 1\.03125\}rem \+ clamp\(0px, \(26\.625rem - 100vw \/ var\(--ui-zoom, 1\)\) \* 999, 2rem\)`/)
  assert.match(fold, /return `clamp\(0px, \(\(100dvh - var\(--keys-height, 0px\)\) \/ var\(--ui-zoom, 1\) - \(\$\{room\}\)\) \* 999, 3rem\)`/)
  const herChip = /\n {2}wide: 'bottom-\[min\(calc\(max\(([\d.]+)rem,env\(safe-area-inset-bottom\)\)_\+_([\d.]+)rem\),calc\(100%_-_max\([\d.]+rem,env\(safe-area-inset-top\)\)_-_([\d.]+)rem\)\)\]/.exec(read('./Concierge.tsx'))
  assert.ok(herChip, 'where her chip stands on a wide screen, and how tall it is')
  assert.equal(29.375, 188 / 16 + 8 / 16 + Number(herChip[1]) + Number(herChip[2]) + Number(herChip[3]), 'the chip\'s foot, the gap, and her chip\'s top from the window\'s foot')
  assert.equal(1.03125 * 16, 11 * 1.5, 'an 11 px line at 1.5')
  assert.equal(2.40625 * 16, 11 * 1.5 + 12 + 2 + 8, 'a chip of one line, its padding and border, and the column\'s gap')
  assert.match(HUD, /const over = \[recChip, micChip, ghostChip, s\.output\.rendering === false\]\.filter\(Boolean\)\.length\n/, 'the chips that can stand between the microphone\'s pill and this one')
  assert.match(chip, /<span className="min-w-0 truncate" data-job="line">\{p\.work \|\| p\.job\}<\/span>\n\s+\{p\.run && !p\.work && <span className="shrink-0 text-noir-titanium-100" data-job="run">\{p\.run\}<\/span>\}/)
  assert.match(chip, /data-wallet="job">\n\s+<span className="block h-full bg-noir-titanium-200" style=\{\{ width: `\$\{\(p\.jobShare \* 100\)\.toFixed\(1\)\}%` \}\} \/>/)
  before(chip, 'data-found>', 'data-hud="job"', 'under the check\'s own lines')
  assert.doesNotMatch(chip, /role="group"|aria-label=/, 'no name on a container whose content is all hidden')
  assert.match(chip, /\{p\.delta \? `\$\{p\.cueText\} · \$\{p\.delta\}` : p\.cueText\}/, 'no separator left hanging when the check paid nothing')
  assert.match(chip, /\$\{p\.bonus \? 'text-noir-amber' : muted\}`\} data-bonus=\{p\.bonus \|\| undefined\}/, 'a bonus turns the check\'s line amber; its words name it (progress.ts hudProgress)')
  assert.match(chip, /\{p\.cue && p\.found && <span aria-hidden className="[^"]*truncate[^"]*" data-found>Found: \{p\.found\}<\/span>\}/, 'a find has its own line while the check is fresh')
  assert.doesNotMatch(code(chip), /\.cancel\(|return \(\) =>/, 'a ring still fading finishes: never cut by the next check or a remount')
  assert.doesNotMatch(chip, /aria-live|role="status"|role="alert"|animate-pulse|animate-ping|scale-|translate-/, 'not a live region; no pulse, no strobe, no movement')
  assert.match(chip, /if \(!el \|\| cueAt < 0 \|\| !young \|\| CALM\.matches\(\)\) return/, 'a fresh check only, and still under reduced motion')
  assert.match(chip, /if \(now - glowedAt < GLOW_GAP_MS\) return/, 'at most once a second')
  assert.match(chip, /el\.animate\(\[\{ opacity: 0 \}, \{ opacity: 1, offset: 0\.3 \}, \{ opacity: 0 \}\], \{ duration: GLOW_MS, easing: 'ease-out' \}\)/, 'opacity alone, once')
  assert.match(chip, /\}, \[cueAt\]\)/, 'keyed on the check, so a later snapshot never replays it')
  assert.match(HUD, /^const GLOW_MS = 600$/m)
  assert.match(HUD, /^const GLOW_GAP_MS = 1000$/m)
})

// ---------------------------------------------------------------------------------------------------
// The progress card: its ways in, one card at a time, the city's input held under it, and the pad

test('the progress card opens from the chip, a phone\'s header and the Menu, and only where the host gives the way', () => {
  // The HUD: the wide chip is a button when there is a card to open, and a phone's whole header is (a clear button
  // over the panel, which is its positioned box); with no host both are as they were.
  assert.match(HUD, /^ {2}onProgress\?: \(\) => void$/m)
  assert.match(HUD, /const progressChip = pr && !compact && <ProgressChip p=\{pr\} panel=\{panel\} muted=\{muted\} above=\{over\} onOpen=\{onProgress\} \/>/)
  assert.match(HUD, /const wallet = pr && compact && <WalletLine p=\{pr\} muted=\{muted\} \/>/)
  const chip = between(HUD, 'function ProgressChip(', '\n}\n')
  assert.match(chip, /const Chip = onOpen \? 'button' : 'div'/)
  assert.match(chip, /<Chip \{\.\.\.\(onOpen \? \{ type: 'button' as const, onClick: onOpen \} : \{\}\)\}/)
  assert.match(chip, /\$\{onOpen \? 'pointer-events-auto focus-visible:outline-2 [^']*' : ''\}/, 'the HUD\'s layer takes no pointer: the button does')
  // The header's own button, in the HUD's zoomed root (accessWiring's sweep reads it there), last in the panel so it lies over every line.
  const button = between(HUD, '{pr && onProgress && (\n', '\n                  )}\n                </div>\n')
  assert.match(button, /^\{pr && onProgress && \(\n {20}<button\n {22}type="button"\n {22}aria-label="Open your progress"\n/)
  assert.match(button, /\n {22}className="pointer-events-auto absolute inset-0 [^"]*"\n {22}data-action="progress"\n {20}\/>$/)
  assert.equal(count(HUD, /data-action="progress"/g), 1)
  assert.match(HUD, /<div className=\{`relative max-w-full py-2 pr-3\.5 pl-2\.5 \$\{panel\}`\} data-hud="panel" data-fade=\{pr\?\.cue \? undefined : 'status'\}>\n {18}<div className="flex max-w-full items-center gap-2\.5">\n {20}<MonolithLogo/, 'the compact header is the overlay\'s positioned box')
  // With the quiet screen (idleFade.ts): a payout lights the header that shows it, as a fresh check lights the wide
  // chip; and the header's button is pressed only while the header is lit. At rest it takes no pointer (the rule's
  // condition is the fade's own, word for word), and the click a waking tap may still bring is not its own.
  assert.match(chip, / data-hint="progress" data-fade=\{p\.cue \? undefined : 'status'\}>/)
  assert.match(button, /onPointerDown=\{\(e\) => \{ headerPress\.current\.downAt = e\.timeStamp \}\}\n {22}onPointerUp=\{endHeaderPress\}\n {22}onPointerLeave=\{endHeaderPress\}\n {22}onPointerCancel=\{endHeaderPress\}/)
  assert.match(button, /onClick=\{\(e\) => \{\n {24}if \(!ownHeaderClick\(headerPress\.current, e\.timeStamp, e\.detail\)\) return\n {24}headerPress\.current = noHeaderPress\(\)\n {24}onProgress\(\)\n {22}\}\}/)
  assert.match(HUD, /const headerPress = useRef\(noHeaderPress\(\)\)\n {2}const endHeaderPress = \(e: \{ timeStamp: number \}\) => \{ headerPress\.current\.endAt = e\.timeStamp \}/)
  const lit = ":not([data-woke], [data-woke] *, :focus-visible, :has(:focus-visible), [aria-pressed='true'], [aria-expanded='true'])"
  assert.ok(CSS.includes(`html[data-rest~='status'] [data-fade='status']${lit} > [data-action='progress'] {\n  pointer-events: none;\n}`), 'at rest the header\'s button takes no pointer')
  assert.ok(CSS.includes(`html[data-rest~='status'] [data-fade='status']${lit} {\n  --noir-rest-ms: var(--noir-rest-out);`), 'the same condition as the fade\'s own rule')
  assert.match(APP, /<Hud [^\n]* onMic=\{onMic\} onProgress=\{openProgress\} onBrowse=\{openStore\} [^\n]* onHome=\{openHome\} onTalkChip=\{onTalkChip\} \/>/)
  // The Menu (a phone's sheet and a pad's menu read the same list): after Console, and absent without a host.
  assert.match(MENU_ITEMS, /\{ id: 'console', label: tr\('menu\.console'\), run: host\.onConsole \},\n(?:\s*\/\/[^\n]*\n)*\s*\.\.\.\(host\.onProgress \? \[\{ id: 'progress', label: tr\('menu\.progress'\), run: host\.onProgress \}\] : \[\]\),/)
  assert.match(TOUCH, /^ {2}onProgress\?: \(\) => void$/m)
  assert.match(APP, /^ {4}onProgress: termOpen \? undefined : openProgress,$/m, 'no item under the console, where the card never shows')
})

test('App: one card at a time, the city\'s keys and mouse held under the progress card, and its pad is player 1\'s', () => {
  const open = between(APP, 'const openProgress = useCallback(() => {', '}, [])')
  assert.match(open, /if \(termOpenRef\.current\) return\n\s*setLookOpen\(false\); setStoreOpen\(null\); setTrying\(null\); setHomeOpen\(null\); setProgressOpen\(true\)/, 'never under the console; the other cards are put away')
  // The Garage's card is one of the other cards, both ways: this one opening takes it and its try-on away, and its
  // opening takes this one away. Without that the two would stand open together (the pad's menu opens over either).
  assert.match(open, /setProgressOpen\(true\)\n\s*setGarageOpen\(false\); setGarageTry\(null\)\n/, 'the Garage\'s card and its try-on are put away')
  assert.match(between(APP, 'const openGarage = useCallback(() => {', '}, [])'), /setGarageOpen\(true\)\n(?:\s*\/\/[^\n]*\n)*\s*setProgressOpen\(false\)\n/, 'and the Garage opening puts this card away')
  assert.match(APP, /const closeProgress = useCallback\(\(\) => setProgressOpen\(false\), \[\]\)/)
  assert.match(APP, /useEffect\(\(\) => \{\n\s*if \(termOpen \|\| lookOpen \|\| storeOpen !== null \|\| homeOpen !== null \|\| locked !== null\) setProgressOpen\(false\)\n\s*\}, \[termOpen, lookOpen, storeOpen, homeOpen, locked\]\)/, 'the console, another card or a halt puts it away')
  // The hold: its own effect, giving every reason the three sites before it give and its own, and after them in the
  // source, so in a commit where two run it has the last word (a shop\'s card or the Garage\'s closing as this one
  // opens: the Garage\'s own effect, which does not know this card, would otherwise let the keys go under it).
  const hold = /useEffect\(\(\) => \{\n\s*engine\?\.input\.suspend\(progressOpen \|\| garageOpen \|\| lookOpen \|\| storeOpen !== null \|\| homeOpen !== null \|\| termOpen\)\n\s*\}, \[engine, progressOpen, garageOpen, lookOpen, storeOpen, homeOpen, termOpen\]\)/
  assert.match(APP, hold)
  before(APP, 'engineRef.current?.input.suspend(lookOpen || storeOpen !== null || homeOpen !== null || termOpenRef.current)', 'engine?.input.suspend(progressOpen ||', 'after the cards\' own effect')
  before(APP, 'engineRef.current?.input.suspend(open || lookOpenRef.current || storeOpenRef.current !== null || homeOpenRef.current !== null)', 'engine?.input.suspend(progressOpen ||', 'and after the console\'s')
  before(APP, 'engine?.input.suspend(garageOpen ||', 'engine?.input.suspend(progressOpen ||', 'and after the Garage\'s')
  assert.equal(count(APP_CODE, /input\.suspend\(/g), 5, 'the four sites the other cards pin, and this one')
  // Drawn only while open (each opening starts quiet), never over the veil, the console or a halted city, whatever
  // the H key says; the pad is the action card\'s while a proposal waits, and player 1\'s in split screen.
  assert.match(APP, /\{hud && progressOpen && <ProgressCard visible=\{veilDone && !termOpen && locked === null\} keeper=\{pageProgress\(\)\} pad=\{act === null \|\| !bridge\} padFrom=\{playerOnePad\} onClose=\{closeProgress\} \/>\}/)
  before(APP, '<HomeCard', '<ProgressCard', 'after the other cards')
  before(APP, '<ProgressCard', '<PadMenu open={padMenu && !blocked}', 'under the pad\'s menu, which may open over it')
})

test('ProgressCard: a view of the keeper\'s words, with the pad borrowed from the game while it reads it', () => {
  assert.match(CARD, /^import \{ cardOf, cardSwap, progressBridge, type CardJob, type CardSkill, type Progress \} from '\.\/progress\.ts'$/m)
  assert.match(CARD, /const v = cardOf\(keeper\)\n\s*const words = progressBridge\(keeper\)/, 'every line is the keeper\'s; the buttons speak the console\'s own words')
  assert.match(CARD, /try \{ done\(words\.train\(k\.name\), e\) \} catch \(err\) \{ done\(err instanceof Error \? err\.message : String\(err\), e\) \}/, 'a refusal is said, never thrown into the page')
  assert.match(CARD, /try \{ words\.reroll\(\); done\(cardOf\(keeper\)\.last\[0\], e\) \} catch \(err\) \{ done\(err instanceof Error \? err\.message : String\(err\), e\) \}/, 'the reroll said as the card shows it')
  // The focus after a press: a pointer's goes back to the card; a key's or a pad's stays on the button, or moves to
  // the next of the SAME kind when the button is gone (never on to Reroll or Done), or to the card.
  assert.match(CARD, /if \(e\.detail > 0\) \{ cardRef\.current\?\.focus\(\{ preventScroll: true \}\); return \}\n\s*const action = e\.currentTarget\.dataset\.action \?\? ''\n\s*kept\.current = \{ action, at: /)
  assert.match(CARD, /if \(!k \|\| !card \|\| card\.contains\(document\.activeElement\)\) return\n\s*const same = \[\.\.\.card\.querySelectorAll<HTMLButtonElement>\(`button\[data-action="\$\{k\.action\}"\]`\)\]\n\s*;\(same\[Math\.min\(k\.at, same\.length - 1\)\] \?\? card\)\.focus\(\{ preventScroll: true \}\)/)
  assert.match(CARD, /if \(e\.key === 'Enter' && e\.repeat && e\.target instanceof HTMLButtonElement && cardRef\.current\?\.contains\(e\.target\)\) \{ e\.preventDefault\(\); return \}/, 'Enter held presses once: a repeat must not spend a second increase')
  assert.match(CARD, /useEffect\(\(\) => keeper\.subscribe\(\(\) => setVersion\(\(n\) => n \+ 1\)\), \[keeper\]\)|useEffect\(\(\) => keeper\.subscribe\(\(\) => setVersion\(\(v\) => v \+ 1\)\), \[keeper\]\)/, 'redrawn on every change of the keeper\'s')
  assert.match(CARD, /const id = setInterval\(\(\) => setVersion\(\(v\) => v \+ 1\), 1000\)\n\s*return \(\) => clearInterval\(id\)/, 'and each second, for the rests, while it is up')
  // A dialog that is not modal (the city runs under it), named, focused when it opens, with one polite live line.
  assert.match(CARD, /role="dialog"\n\s*aria-modal="false"\n\s*aria-label="Your progress"\n\s*data-progress-card/)
  assert.equal(count(CARD, /role="status" aria-live="polite"/g), 1)
  assert.match(CARD, /if \(e\.key === 'Escape'\) \{ e\.preventDefault\(\); e\.stopPropagation\(\); onClose\(\); return \}/)
  assert.match(CARD, /window\.addEventListener\('keydown', onKey, true\)\n\s*cardRef\.current\?\.focus\(\{ preventScroll: true \}\)\n\s*return \(\) => window\.removeEventListener\('keydown', onKey, true\)/)
  assert.match(CARD, /if \(by === undefined \|\| e\.altKey \|\| e\.ctrlKey \|\| e\.metaKey \|\| isEditableTarget\(e\.target\)\) return/, 'the arrows scroll it, but in a field they are the caret\'s')
  // The pad: south and the d-pad through usePadNav; east or (with both hands) the menu button closes; lent by the
  // game for exactly as long as the card reads it, and again to a city made anew.
  assert.match(CARD, /usePadNav\(cardRef, visible && pad, padFrom\)/)
  const pad = between(CARD, 'usePadNav(cardRef, visible && pad, padFrom)', '}, [visible, pad, padFrom, onClose])')
  assert.match(pad, /if \(!visible \|\| !pad\) return\n\s*let lentTo = keysHost\.get\(\)\n\s*lentTo\?\.lend\('progress', true\)/)
  assert.match(pad, /if \(host !== lentTo\) \{ lentTo\?\.lend\('progress', false\); lentTo = host; lentTo\?\.lend\('progress', true\) \}/)
  assert.match(pad, /return \(\) => \{\n\s*cancelAnimationFrame\(raf\)\n\s*lentTo\?\.lend\('progress', false\)\n\s*\}/, 'given back when it closes')
  assert.equal(count(CARD, /lend\('progress', true\)/g), 2)
  assert.equal(count(CARD, /lend\('progress', false\)/g), 2)
  assert.match(pad, /const pads = padsFor\(readPads\(\), padFrom\)\n\s*const \{ held, down \} = padEdges\(prev, pads, PAD_CLOSE\)/, 'through readPads: none while the pad\'s menu or the on-screen keys have them')
  assert.match(pad, /if \(down\.has\(PAD_EAST\) \|\| \(down\.has\(PAD_MENU\) && pageHand\(\) === 'both'\)\) \{ onClose\(\); return \}/, 'with one hand the menu button is that hand\'s press or next')
  assert.match(CARD, /^const PAD_EAST = 1\nconst PAD_MENU = 9$/m)
  // Its buttons: named for the browser\'s check, each ringed when in focus (a d-pad sends no key for focus-visible).
  for (const action of ['train', 'reroll', 'swap', 'done']) assert.match(CARD, new RegExp(`data-action="${action}"`), action)
  // The jobs: every word the keeper's, the bar hidden from a reader that has the count, Swap named in full, a refusal said.
  assert.match(CARD, /<ul>\{v\.jobs\.map\(\(j, slot\) => <JobRow key=\{slot\} j=\{j\} slot=\{slot\} onSwap=\{swap\} \/>\)\}<\/ul>\n\s+<p className="[^"]*" data-run>\{v\.run\}<\/p>\n\s+<p className=\{`[^`]*`\} data-jobs-note>\{v\.jobsNote\}<\/p>/)
  assert.match(CARD, /try \{ done\(cardSwap\(keeper, slot\), e\) \} catch \(err\) \{ done\(err instanceof Error \? err\.message : String\(err\), e\) \}/)
  const jobRow = between(CARD, 'function JobRow(', '\n}\n')
  assert.match(jobRow, /<div aria-hidden className="[^"]*" data-bar>\n\s+<div className="h-full bg-noir-titanium-200" style=\{\{ width: `\$\{\(j\.share \* 100\)\.toFixed\(1\)\}%` \}\} \/>/)
  assert.match(jobRow, /<button type="button" onClick=\{\(e\) => onSwap\(slot, e\)\} aria-label=\{j\.swap\} className=\{`[^`]*\$\{T\.pill\}`\} data-action="swap">Swap<\/button>/)
  before(CARD, 'data-group="jobs"', 'data-group="skills"', 'the work in hand first')
  assert.match(CARD, /data-mark>\{k\.mark\[0\]\.toUpperCase\(\) \+ k\.mark\.slice\(1\)\}<\/div>/, 'each skill\'s marks under it')
  assert.match(CARD, /aria-label="Close"/)
  assert.match(CARD, /^const RING = 'focus:outline-2 focus:outline-offset-2 focus:outline-noir-crimson-tint'$/m)
  assert.equal(count(CARD, /\$\{RING\}/g), 3, 'the pill, the action and the primary button')
  assert.equal(count(CARD, /<button /g), 5, 'Close, Swap, Train, Reroll, Done: each takes one of the three')
  assert.equal(count(CARD, /<button type="button" /g), 5, 'none submits anything')
  assert.deepEqual([count(CARD, /\$\{T\.pill\}/g), count(CARD, /\$\{T\.act\}/g), count(CARD, /\$\{T\.primary\}/g)], [2, 2, 1], 'Close and Swap; Train and Reroll; Done')
  assert.doesNotMatch(CARD, /\b(?:bg|text|border|ring|outline)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d|backdrop-/, 'the palette\'s own colours and the glass\'s classes only')
  assert.doesNotMatch(code(CARD), /localStorage|pageProgress\(|\.earn\(|\.spend\(/, 'it keeps nothing and earns nothing: the host hands it the keeper')
})

test('the odds are the same for everyone, always: no clock in the rules, no sale anywhere, the record never on the wire', () => {
  // The rules read no clock, so no reward and no odds can turn on the hour, on time played or on time away (the
  // keeper's two pacing limits, the round and a skill's rest, slow earning and change no odds).
  for (const file of ['../02_Define_The_Rules/progression.ts', '../02_Define_The_Rules/grind.ts', '../02_Define_The_Rules/cityDeeds.ts', './finds.ts']) {
    assert.doesNotMatch(code(read(file)), /\bDate\b|\bperformance\b|setTimeout|setInterval|requestAnimationFrame|\bnow\(/, `${file} reads no clock`)
  }
  // A surprise is drawn from the record's seed and the dice's position; its odds are constants the table prints, and
  // the one counter that changes them (the paying checks gone without a bonus) is shown on the card.
  const rules = code(read('../02_Define_The_Rules/progression.ts'))
  assert.match(rules, /^export const LUCK_IN = 256\nexport const WINDFALL_CHANCE = 4\nexport const BONUS_CHANCE = 32\nexport const FIND_CHANCE = 16$/m)
  assert.match(rules, /const luck = createRng\(diceSeed\(rec\[AT\.seed\] \^ LUCK_SALT, position\)\)\n\s+const drawn = bonusOf\(Math\.floor\(luck\(\) \* LUCK_IN\), rec\[AT\.dry\]\)/)
  assert.doesNotMatch(between(rules, 'export function bonusOf(', '\n}\n'), /level|credits|uses|checks|\brec\b/, 'the draw and the dry count alone: nothing about the operator')
  // Nothing is sold for money: no file of the product takes a payment, so nothing random can be bought or eased by one.
  const sources = (dir: URL): URL[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? sources(new URL(`${e.name}/`, dir)) : /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [new URL(e.name, dir)] : [])
  const all = sources(new URL('../', import.meta.url))
  assert.ok(all.length > 300, 'the product\'s sources were found')
  for (const file of all) {
    assert.doesNotMatch(readFileSync(file, 'utf8'), /PaymentRequest|paypal|applePay|googlePay|StoreKit|BillingClient|in-app purchase|js\.stripe\.com|@stripe\/|squareup|gumroad|checkout\.session/i, `${file.pathname} takes no payment`)
  }
  // The record stays on the device: the network layer imports none of the progression.
  const net = all.filter((f) => f.pathname.includes('/10_Network/'))
  assert.ok(net.length > 5, 'the network layer was found')
  for (const file of net) {
    assert.doesNotMatch(readFileSync(file, 'utf8'), /from '[^']*(?:progression|grind|cityDeeds|finds|progressStore|07_Execute_Actions\/progress)(?:\.ts)?'/, `${file.pathname} imports none of the progression`)
  }
})
