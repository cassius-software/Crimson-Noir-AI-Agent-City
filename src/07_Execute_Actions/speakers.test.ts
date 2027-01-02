// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It holds a surround output's panning to what a room of speakers must do: a sound at a
 * speaker plays from that speaker alone; a sound between two is shared by those two and by no other; wherever it goes
 * it is as loud; going round the listener it never steps, the gap behind the head included; left and right mirror
 * each other; a sound overhead or inside the head comes from everywhere; the subwoofer is never panned to; no place,
 * not even one that is not a number, puts anything but a finite, non-negative gain on a speaker. And the one decision:
 * six channels only on an output that has six, and never when the host asked for two.
 * What breaks if it is removed? A swapped channel or a sign in the vector law would send a car on the left to the
 * right surround, and only someone sitting between six speakers would ever find out.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { OUTPUT_HINT, OUTPUT_KEY, SPEAKERS, keepOutput, keptOutput, outputKind, ringGains, smallSpeaker, soundDevice, soundGrade, speakerCount } from './speakers.ts'

const near = (a: number, b: number, tol: number, msg?: string) => assert.ok(Math.abs(a - b) <= tol, msg ?? `${a} ≉ ${b} (±${tol})`)
const RAD = Math.PI / 180
const [L, R, C, SUB, SL, SR] = [0, 1, 2, 3, 4, 5]

/** The six gains of a sound `d` metres away, `deg` to the right of straight ahead, `lift` degrees above the ears. */
function at(deg: number, d = 10, lift = 0, level = 1): number[] {
  const out = new Array<number>(6).fill(Number.NaN)
  const plan = d * Math.cos(lift * RAD)
  ringGains(plan * Math.sin(deg * RAD), d * Math.sin(lift * RAD), -plan * Math.cos(deg * RAD), level, out)
  return out
}
const power = (g: readonly number[]) => g.reduce((s, v) => s + v * v, 0)

test('the layout is a six-channel output\'s own: five speakers on a ring, the subwoofer apart', () => {
  assert.equal(SPEAKERS.channels, 6)
  assert.equal(SPEAKERS.low, SUB)
  assert.deepEqual(SPEAKERS.ring.map(([c]) => c).sort(), [L, R, C, SL, SR].sort(), 'every channel but the subwoofer, once')
  const degs = SPEAKERS.ring.map(([, d]) => d)
  for (let i = 1; i < degs.length; i++) assert.ok(degs[i] > degs[i - 1], 'clockwise')
  for (let i = 0; i < degs.length; i++) {
    const gap = (degs[(i + 1) % degs.length] - degs[i] + 360) % 360
    assert.ok(gap > 0 && gap < 180, `the gap after ${degs[i]}° is ${gap}°: under a half turn, so two speakers can share any direction`)
  }
  // Mirrored: what stands on the left stands as far round on the right.
  const where = new Map(SPEAKERS.ring.map(([c, d]) => [c, d]))
  assert.equal(where.get(C), 0)
  assert.equal(where.get(L), -where.get(R)!)
  assert.equal(where.get(SL), -where.get(SR)!)
  assert.ok(where.get(R)! > 0 && where.get(SR)! > 90, 'right is to the right, the surrounds behind the shoulders')
  near(SPEAKERS.tail.front ** 2 + SPEAKERS.tail.rear ** 2, 1, 1e-12, 'the tail is as loud from all round as from two')
  assert.ok(SPEAKERS.sub.level > 0 && SPEAKERS.sub.level <= 0.25 && SPEAKERS.sub.cut <= 120)
})

test('a sound at a speaker plays from that speaker alone', () => {
  for (const [channel, deg] of SPEAKERS.ring) {
    const g = at(deg)
    for (let c = 0; c < 6; c++) near(g[c], c === channel ? 1 : 0, 1e-6, `${deg}°, channel ${c}: ${g[c]}`)
  }
})

test('a sound between two speakers is shared by those two, evenly when midway', () => {
  const pairs: [number, number, number][] = [[-70, SL, L], [-15, L, C], [15, C, R], [70, R, SR], [180, SR, SL], [-180, SR, SL]]
  for (const [deg, a, b] of pairs) {
    const g = at(deg)
    near(g[a], Math.SQRT1_2, 1e-6, `${deg}°`)
    near(g[b], Math.SQRT1_2, 1e-6, `${deg}°`)
    for (let c = 0; c < 6; c++) if (c !== a && c !== b) near(g[c], 0, 1e-6)
  }
  // Nearer one of them, that one is the louder; and the vector law holds: the gains laid along the speakers add up
  // to the sound's own direction.
  const g = at(20)
  assert.ok(g[R] > g[C] && g[C] > 0)
  const x = g[R] * Math.sin(30 * RAD), y = g[C] + g[R] * Math.cos(30 * RAD)
  near(Math.atan2(x, y) / RAD, 20, 1e-6)
})

test('a sound is as loud wherever it goes, and never steps on its way round', () => {
  let last = at(-180)
  for (let deg = -180; deg <= 180; deg += 0.25) {
    for (const lift of [0, 20, -35]) near(power(at(deg, 12, lift)), 1, 1e-9, `${deg}°, ${lift}° up`)
    const g = at(deg)
    for (let c = 0; c < 6; c++) {
      assert.ok(g[c] >= 0 && g[c] <= 1 + 1e-9, `${deg}°, channel ${c}: ${g[c]}`)
      assert.ok(Math.abs(g[c] - last[c]) < 0.02, `${deg}°, channel ${c} stepped from ${last[c]} to ${g[c]}`)
    }
    assert.equal(g[SUB], 0)
    last = g
  }
  // Round the back and out the other side: the same gains at −180° as at 180°.
  const a = at(180), b = at(-180)
  for (let c = 0; c < 6; c++) near(a[c], b[c], 1e-9)
  // The level is the sound's own (its distance, taken by the caller): the squares add up to its square.
  near(power(at(47, 30, 0, 0.25)), 0.0625, 1e-12)
  assert.deepEqual(at(47, 30, 0, 0), [0, 0, 0, 0, 0, 0])
})

test('left and right mirror each other', () => {
  for (let deg = 0; deg <= 180; deg += 7.5) {
    for (const lift of [0, 50]) {
      const r = at(deg, 8, lift), l = at(-deg, 8, lift)
      near(r[R], l[L], 1e-9); near(r[L], l[R], 1e-9); near(r[SR], l[SL], 1e-9); near(r[SL], l[SR], 1e-9); near(r[C], l[C], 1e-9)
    }
  }
  // To the right is the right: nothing of a sound at 60° reaches a left speaker.
  const g = at(60)
  assert.ok(g[R] > 0.5 && g[SR] > 0.2)
  near(g[L] + g[SL] + g[C], 0, 1e-6)
  // Behind is behind: a sound at 150° is in the surrounds alone, the right the louder.
  const b = at(150)
  assert.ok(b[SR] > b[SL] && b[SL] > 0.2)
  near(b[L] + b[R] + b[C], 0, 1e-6)
})

test('a sound overhead, underfoot or inside the head comes from all five speakers', () => {
  const even = Math.sqrt(1 / 5)
  for (const g of [at(0, 10, 90), at(77, 4, -90), at(0, 0), at(123, 1e-9)]) {
    for (const c of [L, R, C, SL, SR]) near(g[c], even, 1e-4)
    assert.equal(g[SUB], 0)
  }
  // By degrees: the same direction spreads more the higher it climbs, and hardly at all a little above the ears.
  const low = at(30, 10, 15), mid = at(30, 10, 50), high = at(30, 10, 75)
  assert.ok(low[R] > 0.99 && low[SL] < 0.05, `15° up is still the right speaker: ${low}`)
  assert.ok(mid[R] > high[R] && high[R] > even, 'the right speaker gives way')
  assert.ok(mid[SL] < high[SL] && high[SL] < even, 'the far speaker fills in')
  // And by distance: at arm's length a sound has its direction, inside SPEAKERS.near it starts to lose it.
  const far = at(-30, SPEAKERS.near), half = at(-30, SPEAKERS.near / 2)
  near(far[L], 1, 1e-9)
  assert.ok(half[L] < 1 && half[L] > even && half[SR] > 0)
  near(power(half), 1, 1e-9)
})

test('no place puts anything but a finite gain on a speaker', () => {
  const out = new Float32Array(6)
  for (const x of [Number.NaN, Infinity, -Infinity, 1e300, 0, -0, 3]) {
    for (const y of [Number.NaN, Infinity, 0, -2]) {
      for (const z of [Number.NaN, -Infinity, 1e300, 0, -0, 5]) {
        for (const level of [1, Number.NaN, Infinity]) {
          out.fill(9)
          ringGains(x, y, z, level, out)
          for (let c = 0; c < 6; c++) assert.ok(out[c] >= 0 && out[c] <= 1.000001, `(${x}, ${y}, ${z}) at ${level}: channel ${c} = ${out[c]}`)
          assert.equal(out[SUB], 0)
          if (![x, y, z, level].every(Number.isFinite) || Math.abs(x) > 1e200 || Math.abs(z) > 1e200) continue
          near(power([...out]), 1, 1e-6, `(${x}, ${y}, ${z})`)
        }
      }
    }
  }
})

test('six channels only where the output has six, and never when two were asked for', () => {
  assert.equal(speakerCount(6), 6)
  assert.equal(speakerCount(8), 6, 'eight speakers are driven as six: the output maps the rest')
  for (const max of [undefined, 0, 1, 2, 4, 5, Number.NaN, -6]) assert.equal(speakerCount(max), 2, String(max))
  assert.equal(speakerCount('6' as unknown as number), 2, 'a reading that is not a number is two')
  assert.equal(speakerCount(6, 'auto'), 6)
  assert.equal(speakerCount(6, 'stereo'), 2)
  assert.equal(speakerCount(8, 'stereo'), 2)
  assert.equal(speakerCount(Infinity), 6)
})

test('wiring: two channels can be asked for in the address, and the ask reaches every player\'s soundscape before it starts', () => {
  const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), 'utf8')
  const app = read('../App.tsx')
  assert.ok(app.includes("    speakers: q.get('speakers') === '2' ? 'stereo' : undefined,"), 'App.tsx reads ?speakers=2')
  const engine = read('./engine.ts')
  assert.ok(engine.includes("  speakers?: 'stereo'\n"), 'an engine option')
  assert.ok(engine.includes("    if (p.options.speakers === 'stereo') this.audio.setSpeakers('stereo')\n"), 'player 1')
  assert.ok(engine.includes("      if (p.options.speakers === 'stereo') audio.setSpeakers('stereo')\n"), 'every other player')
  // Before the first gesture: both are set where the soundscapes are made, in the constructor, ahead of any unlock().
  assert.ok(engine.indexOf("this.audio.setSpeakers('stereo')") < engine.indexOf('v.audio.unlock()'))
  assert.ok(engine.includes("const through = st.hrtf ? 'HRTF' : audio.speakers === 6 ? 'six speakers' : 'stereo'"), 'the console says which')
  // And it is never silent: the first time six speakers are the graph, a toast says so and names the way back.
  const unlock = engine.slice(engine.indexOf('  unlockAudio(): void {'), engine.indexOf('  get adapter(): string {'))
  assert.ok(unlock.includes('if (!this.saidSpeakers && this.audio.speakers === 6) {'))
  assert.ok(unlock.includes('this.saidSpeakers = true'))
  assert.match(unlock, /this\.toast\('Sound', '[^']*\?speakers=2[^']*'\)/)
  const audio = read('./audio.ts')
  // The one decision is speakers.ts's, taken on the output's own word, and never for a host's own output node.
  assert.ok(audio.includes('const six = this.wantsSix(ctx) && surroundOutput(ctx)'))
  assert.ok(audio.includes('return !this.output && !this.atEars && surrounds(ctx, this.want)'), 'nor at the ears: a headset has two, and so has whoever wears headphones')
  assert.ok(audio.includes('return this.worn || this.phones'))
  assert.ok(audio.includes('speakerCount(out.maxChannelCount, want) === SPEAKERS.channels'))
  // A place has two ends (audio.ts Spatial): a source joins `node`, and whatever a place sounds through takes `out`.
  // On two channels they are one node, so a slip would show on six speakers alone, as a sound from no direction: no
  // place's `node` is ever connected onward or sent to the room.
  const slips = [...audio.matchAll(/\b[\w.]+\.node\.connect\(|\bsend(?:For)?\([^)\n]*\.node\b[^)\n]*\)/g)].map((m) => m[0])
  assert.deepEqual(slips, [], 'take a place\'s output from `.out`, not `.node`')
  assert.ok((audio.match(/\.out\.connect\(/g) ?? []).length >= 9, 'every place joins the bus by its `out`')
  // speakers.ts is pure numbers: it imports nothing.
  assert.doesNotMatch(read('./speakers.ts'), /^import /m)
  const manual = read('../../MANUAL.md')
  assert.ok(manual.includes('| `?speakers=2` |'), 'the option is written up')
})

test('a small speaker is a phone\'s or a tablet\'s own, unless the visitor says otherwise', () => {
  // The page cannot ask what is plugged in: the system decides.
  for (const os of ['android', 'ios']) assert.equal(smallSpeaker(null, os), true, os)
  for (const os of ['windows', 'mac', 'linux', 'chromeos', 'other', '']) assert.equal(smallSpeaker(null, os), false, os)
  assert.equal(smallSpeaker(undefined, 'android'), true)
  // The visitor's word wins either way: headphones on a phone are not small, a laptop's speakers may be.
  for (const os of ['android', 'ios', 'windows', 'other']) {
    assert.equal(smallSpeaker('full', os), false, os)
    assert.equal(smallSpeaker('small', os), true, os)
  }
  // Any other word is no word.
  for (const word of ['', 'SMALL', 'big', '1', 'true']) {
    assert.equal(smallSpeaker(word, 'android'), true, word)
    assert.equal(smallSpeaker(word, 'windows'), false, word)
  }
  const manual = readFileSync(new URL('../../MANUAL.md', import.meta.url), 'utf8')
  assert.ok(manual.includes('| `?speaker=small` |') && manual.includes('| `?speaker=full` |'), 'both words are written up')
})

test('the kind of sound output: steady on Android, quick elsewhere, unless the address or a kept choice says otherwise', () => {
  // The two kinds and the hint that asks the browser for each: the steady one is the hint a video's sound has.
  assert.deepEqual(OUTPUT_HINT, { quick: 'balanced', steady: 'playback' })
  // The system decides where nobody has spoken.
  assert.deepEqual(outputKind(null, 'android'), { kind: 'steady', why: 'system' })
  for (const os of ['ios', 'windows', 'mac', 'linux', 'chromeos', 'other', '']) assert.deepEqual(outputKind(null, os), { kind: 'quick', why: 'system' }, os)
  assert.deepEqual(outputKind(undefined, 'android', null), { kind: 'steady', why: 'system' })
  // A kept choice (the sound check's switch) wins over the system.
  assert.deepEqual(outputKind(null, 'android', 'quick'), { kind: 'quick', why: 'kept' })
  assert.deepEqual(outputKind(null, 'windows', 'steady'), { kind: 'steady', why: 'kept' })
  // The address wins over both.
  assert.deepEqual(outputKind('quick', 'android', 'steady'), { kind: 'quick', why: 'address' })
  assert.deepEqual(outputKind('steady', 'windows', 'quick'), { kind: 'steady', why: 'address' })
  // Any other word is no word, in the address or in the store.
  for (const word of ['', 'STEADY', 'fast', 'playback', '1']) {
    assert.deepEqual(outputKind(word, 'android', word), { kind: 'steady', why: 'system' }, word)
    assert.deepEqual(outputKind(word, 'windows', word), { kind: 'quick', why: 'system' }, word)
  }
  const manual = readFileSync(new URL('../../MANUAL.md', import.meta.url), 'utf8')
  assert.ok(manual.includes('| `?output=steady` |') && manual.includes('| `?output=quick` |'), 'both words are written up')
})

test('how much of itself the city sounds with: light on Android, all of it elsewhere, unless the address says; the page hands it to the sound before it starts', () => {
  assert.equal(soundGrade(null, 'android'), 'light')
  for (const os of ['ios', 'windows', 'mac', 'linux', 'chromeos', 'other', '']) assert.equal(soundGrade(null, os), 'full', os)
  for (const word of ['full', 'light', 'least'] as const) for (const os of ['android', 'windows']) assert.equal(soundGrade(word, os), word)
  for (const word of ['', 'FULL', 'low', '1', undefined]) assert.deepEqual([soundGrade(word, 'android'), soundGrade(word, 'mac')], ['light', 'full'], String(word))
  const read = (file: string) => readFileSync(new URL(file, import.meta.url), 'utf8')
  assert.ok(read('../App.tsx').includes("soundGrade: soundGrade(q.get('sound'), heardOn),"))
  const engine = read('./engine.ts')
  assert.ok(engine.includes('if (p.options.soundGrade) this.audio.setGrade(p.options.soundGrade)'), 'one player')
  assert.ok(engine.includes('if (p.options.soundGrade) audio.setGrade(p.options.soundGrade)'), 'and each of several')
  const manual = read('../../MANUAL.md')
  for (const word of ['full', 'light', 'least']) assert.ok(manual.includes(`| \`?sound=${word}\` |`), `?sound=${word} is written up`)
})

test('a browser that runs on a headset itself: not small, the quick output, and light to start with', () => {
  const engine = 'AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.7103.177'
  for (const [ua, os, heard] of [
    [`Mozilla/5.0 (X11; Linux x86_64; Some Headset) ${engine} VR Safari/537.36`, 'linux', 'headset'],
    [`Mozilla/5.0 (Linux; Android 14; Some Headset) ${engine} Mobile VR Safari/537.36`, 'android', 'headset'],
    ['Mozilla/5.0 (Android 10; Mobile VR; rv:136.0) Gecko/136.0 Firefox/136.0', 'android', 'headset'],
    [`Mozilla/5.0 (Linux; Android 14; K) ${engine} Mobile Safari/537.36`, 'android', 'android'],
    [`Mozilla/5.0 (Linux; Android 14; VRX-200) ${engine} Mobile Safari/537.36`, 'android', 'android'],
    [`Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${engine} Safari/537.36`, 'windows', 'windows'],
    ['', 'other', 'other'],
  ]) assert.equal(soundDevice(ua, os), heard, ua)
  assert.deepEqual([smallSpeaker(null, 'headset'), outputKind(null, 'headset').kind, soundGrade(null, 'headset')], [false, 'quick', 'light'])
  // The visitor's own word wins there as anywhere.
  assert.deepEqual([smallSpeaker('small', 'headset'), outputKind('steady', 'headset').kind, soundGrade('full', 'headset')], [true, 'steady', 'full'])
  const read = (file: string) => readFileSync(new URL(file, import.meta.url), 'utf8')
  const app = read('../App.tsx')
  assert.ok(app.includes('const heardOn = soundDevice(navigator.userAgent, platformOf(navigator.userAgent, navigator.maxTouchPoints).os)'))
  assert.ok(app.includes("smallSpeaker: smallSpeaker(q.get('speaker'), heardOn),") && app.includes("steadyOutput: outputKind(q.get('output'), heardOn, keptOutput()).kind === 'steady',"))
  assert.ok(read('./SoundCheckCard.tsx').includes('outputKind(word, soundDevice(env.ua, platformOf(env.ua, env.touchPoints).os), keptOutput())'), 'and the sound check says the same')
})

test('a choice of output is kept under its own key, and a store that is missing or refuses costs nothing', () => {
  const held = new Map<string, string>()
  const store = { getItem: (k: string) => held.get(k) ?? null, setItem: (k: string, v: string) => { held.set(k, v) } }
  assert.equal(keptOutput(store), null)
  assert.equal(keepOutput('steady', store), true)
  assert.deepEqual([...held], [[OUTPUT_KEY, 'steady']])
  assert.equal(keptOutput(store), 'steady')
  assert.equal(keepOutput('quick', store), true)
  assert.equal(keptOutput(store), 'quick')
  assert.equal(OUTPUT_KEY, 'civic-simulation:sound-output:v1')
  // No store (a private window that gives none), and one that throws (storage switched off).
  assert.equal(keptOutput(null), null)
  assert.equal(keepOutput('steady', null), false)
  const refuses = { getItem: (): string | null => { throw new Error('denied') }, setItem: (): void => { throw new Error('denied') } }
  assert.equal(keptOutput(refuses), null)
  assert.equal(keepOutput('steady', refuses), false)
})
