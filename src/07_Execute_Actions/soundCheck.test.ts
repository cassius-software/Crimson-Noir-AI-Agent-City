// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It holds the sound check to what it promises the one who runs it: a beep that is a beep
 * (two notes, no click, never over full level) and a sound file a media player will take; four steps for everyone
 * (a sound file, a fast output, a steady output, the city) and two more with the microphone released only where they
 * can tell anything; a verdict that names the right cause for each pattern of answers, the phone that plays one kind
 * of output and not the other among them, the phone that plays the city as a call, and the city whose beep was passed
 * over while it started; a report that says the build, the output's kind and state, the level, the gaps and the
 * microphone's echo canceller; routes that say why when the browser gives them nothing; and the card wired to
 * `?soundcheck`, brought back by the HUD's chip, and written up in the manual.
 * What breaks if it is removed? A wrong verdict sends the next fix after the wrong cause, on a device nobody here
 * can listen to.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import {
  BEEP, STEPS, addressFor, beepSamples, gapsOf, gapsSaid, gapsSince, playElement, playFresh, reportOf, stepsFor, verdictOf, wavOf,
  type Answers, type Gaps, type PlayerLike, type RouteContext, type RouteEnv, type SoundFacts,
} from './soundCheck.ts'

const read = (rel: string): string => readFileSync(new URL(rel, import.meta.url), 'utf8')

test('the beep is two notes, faded at both ends of each, and never over its level', () => {
  for (const rate of [44100, 48000, 96000]) {
    const s = beepSamples(rate)
    assert.equal(s.length, Math.round(BEEP.seconds * rate))
    let peak = 0
    for (const v of s) peak = Math.max(peak, Math.abs(v))
    assert.ok(peak <= BEEP.level + 1e-6 && peak > BEEP.level * 0.95, `peak ${peak}`)
    const half = s.length >> 1
    // No click: each note starts and ends at nothing.
    for (const i of [0, half - 1, half, s.length - 1]) assert.ok(Math.abs(s[i]) < 0.02, `sample ${i} is ${s[i]}`)
    // The notes: zero crossings counted over the middle of each give its pitch.
    const pitch = (from: number, to: number): number => {
      let crossings = 0
      for (let i = from + 1; i < to; i++) if ((s[i - 1] < 0) !== (s[i] < 0)) crossings++
      return (crossings / 2) / ((to - from) / rate)
    }
    const q = half >> 2
    assert.ok(Math.abs(pitch(q, half - q) - BEEP.low) < 8, `first note ${pitch(q, half - q)}`)
    assert.ok(Math.abs(pitch(half + q, s.length - q) - BEEP.high) < 8, `second note ${pitch(half + q, s.length - q)}`)
  }
  // A rate that is no rate still gives a beep.
  assert.equal(beepSamples(Number.NaN).length, Math.round(BEEP.seconds * 48000))
  assert.equal(beepSamples(0).length, Math.round(BEEP.seconds * 48000))
})

test('the sound file is 16-bit mono PCM in a WAV container, clipped rather than wrapped', () => {
  const samples = new Float32Array([0, 0.5, -0.5, 2, -2])
  const w = wavOf(samples, 48000)
  const v = new DataView(w.buffer)
  const word = (at: number): string => String.fromCharCode(w[at], w[at + 1], w[at + 2], w[at + 3])
  assert.equal(word(0), 'RIFF')
  assert.equal(word(8), 'WAVE')
  assert.equal(word(12), 'fmt ')
  assert.equal(word(36), 'data')
  assert.equal(w.length, 44 + samples.length * 2)
  assert.equal(v.getUint32(4, true), w.length - 8)
  assert.equal(v.getUint16(20, true), 1, 'PCM')
  assert.equal(v.getUint16(22, true), 1, 'one channel')
  assert.equal(v.getUint32(24, true), 48000)
  assert.equal(v.getUint32(28, true), 96000, 'bytes a second')
  assert.equal(v.getUint16(32, true), 2)
  assert.equal(v.getUint16(34, true), 16)
  assert.equal(v.getUint32(40, true), samples.length * 2)
  assert.deepEqual([0, 1, 2, 3, 4].map((i) => v.getInt16(44 + i * 2, true)), [0, 16384, -16383, 32767, -32767])
})

const all = (a: Partial<Record<string, 'heard' | 'silent' | 'failed' | 'skipped'>>): Answers => a as Answers
const ids = (a: Answers, mic: boolean): string[] => stepsFor(a, mic).map((s) => s.id)

test('four steps for everyone, and two with the microphone released only where they can tell anything', () => {
  assert.deepEqual(STEPS.map((s) => s.id), ['element', 'quick', 'steady', 'city', 'freshQuiet', 'cityQuiet'])
  assert.deepEqual(STEPS.map((s) => s.route), ['element', 'quick', 'steady', 'city', 'fresh', 'city'])
  assert.deepEqual(STEPS.filter((s) => s.quiet).map((s) => s.id), ['freshQuiet', 'cityQuiet'])
  for (const s of STEPS) assert.ok(s.title.length > 0 && s.says.length > 0)
  const four = ['element', 'quick', 'steady', 'city']
  // Until the city's own beep is answered, and whenever it was heard: four.
  assert.deepEqual(ids({}, true), four)
  assert.deepEqual(ids(all({ element: 'heard', quick: 'silent', steady: 'silent' }), true), four)
  assert.deepEqual(ids(all({ element: 'heard', quick: 'silent', steady: 'silent', city: 'heard' }), true), four)
  // The city silent, both kinds of output silent, the microphone open: six.
  assert.deepEqual(ids(all({ element: 'heard', quick: 'silent', steady: 'silent', city: 'silent' }), true), STEPS.map((s) => s.id))
  assert.deepEqual(ids(all({ element: 'silent', quick: 'failed', steady: 'silent', city: 'failed' }), true), STEPS.map((s) => s.id))
  // No microphone to release: four.
  assert.deepEqual(ids(all({ element: 'heard', quick: 'silent', steady: 'silent', city: 'silent' }), false), four)
  // An output heard with the microphone open clears the microphone: four.
  assert.deepEqual(ids(all({ element: 'heard', quick: 'silent', steady: 'heard', city: 'silent' }), true), four)
  assert.deepEqual(ids(all({ element: 'heard', quick: 'heard', steady: 'silent', city: 'silent' }), true), four)
})

test('the verdict names the cause each pattern of answers points to', () => {
  // Not finished.
  assert.equal(verdictOf({}).cause, 'open')
  assert.equal(verdictOf(all({ element: 'heard', quick: 'heard', steady: 'heard' })).cause, 'open')
  assert.equal(verdictOf(all({ element: 'heard', quick: 'silent', steady: 'silent', city: 'silent' }), 'quick', true).cause, 'open', 'two steps are still owed')
  // The city's own mixer was heard: whatever else was said, the device plays the city.
  assert.equal(verdictOf(all({ element: 'heard', quick: 'heard', steady: 'heard', city: 'heard' })).cause, 'heard')
  assert.equal(verdictOf(all({ element: 'silent', quick: 'silent', steady: 'failed', city: 'heard' }), 'steady', true).cause, 'heard')
  // ... and where one kind of output is silent on the device, that is said for the record.
  const onSteady = verdictOf(all({ element: 'heard', quick: 'silent', steady: 'heard', city: 'heard' }), 'steady', true)
  assert.equal(onSteady.cause, 'heard')
  assert.match(onSteady.advice, /The fast kind of output is silent on this device; the city uses the steady one\./)
  assert.doesNotMatch(verdictOf(all({ element: 'heard', quick: 'heard', steady: 'heard', city: 'heard' }), 'steady').advice, /silent on this device/)
})

test('a phone that plays one kind of output and not the one the city uses: the verdict says which to move to', () => {
  // The city on the fast output, the phone plays only the steady one.
  const toSteady = verdictOf(all({ element: 'heard', quick: 'silent', steady: 'heard', city: 'silent' }), 'quick', true)
  assert.equal(toSteady.cause, 'switch')
  assert.equal(toSteady.to, 'steady')
  assert.match(toSteady.headline, /plays the steady kind of sound output and not the fast one, which the city is using/)
  assert.match(toSteady.advice, /button below/)
  // The other way about.
  const toQuick = verdictOf(all({ element: 'heard', quick: 'heard', steady: 'silent', city: 'silent' }), 'steady')
  assert.equal(toQuick.cause, 'switch')
  assert.equal(toQuick.to, 'quick')
  // A browser that could not start one kind at all counts as not heard.
  assert.equal(verdictOf(all({ element: 'heard', quick: 'failed', steady: 'heard', city: 'silent' }), 'quick').to, 'steady')
  // The city's own kind is heard and the city is not: nothing to move, the fault is the city's.
  const mixer = verdictOf(all({ element: 'heard', quick: 'silent', steady: 'heard', city: 'silent' }), 'steady', true)
  assert.equal(mixer.cause, 'mixer')
  assert.equal(mixer.to, undefined)
  assert.equal(verdictOf(all({ element: 'heard', quick: 'heard', steady: 'heard', city: 'failed' }), 'quick').cause, 'mixer')
  assert.equal(verdictOf(all({ element: 'heard', quick: 'heard', steady: 'heard', city: 'silent' }), 'steady').cause, 'mixer')
})

test('where neither kind of output is heard: the microphone, the output, or the page as a whole', () => {
  const none = { element: 'heard', quick: 'silent', steady: 'silent', city: 'silent' } as const
  // A phone that plays the page as a call: heard only once the microphone is released.
  const call = verdictOf(all({ ...none, freshQuiet: 'heard', cityQuiet: 'heard' }), 'quick', true)
  assert.equal(call.cause, 'microphone')
  assert.match(call.advice, /Keep it off/)
  // The city's own output was made while the microphone was open and stays as it was: a fresh one is heard.
  const stale = verdictOf(all({ ...none, freshQuiet: 'heard', cityQuiet: 'silent' }), 'steady', true)
  assert.equal(stale.cause, 'microphone')
  assert.match(stale.advice, /load the page again/)
  // Only a sound file, microphone or no.
  const file = verdictOf(all({ ...none, freshQuiet: 'silent', cityQuiet: 'silent' }), 'quick', true)
  assert.equal(file.cause, 'output')
  assert.match(file.headline, /Only a sound file/)
  assert.equal(verdictOf(all(none), 'steady', false).cause, 'output')
  // Nothing at all: the page as a whole is silenced, and the advice says where to look.
  const nothing = verdictOf(all({ element: 'silent', quick: 'silent', steady: 'failed', city: 'silent', freshQuiet: 'silent', cityQuiet: 'skipped' }), 'quick', true)
  assert.equal(nothing.cause, 'page')
  assert.match(nothing.advice, /media volume/)
  assert.match(nothing.advice, /site's sound/)
  assert.equal(verdictOf(all({ element: 'silent', quick: 'silent', steady: 'silent', city: 'silent' })).cause, 'page')
})

test('a city beep passed over while the city was starting is not called silent: the verdict sends back to it', () => {
  const plays = { element: 'heard', quick: 'heard', steady: 'heard' } as const
  for (const [kind, word] of [['quick', 'fast'], ['steady', 'steady']] as const) {
    const v = verdictOf(all({ ...plays, city: 'skipped' }), kind, true)
    assert.equal(v.cause, 'starting')
    assert.ok(v.headline.includes(`plays the ${word} kind of sound output, the one the city uses`), v.headline)
    assert.match(v.advice, /has not been asked yet/)
    assert.match(v.advice, /button below/)
  }
  // A beep that was tried and could not be played is the mixer's fault still, as one that was silent is.
  assert.equal(verdictOf(all({ ...plays, city: 'failed' }), 'steady').cause, 'mixer')
  // What the other three say outranks a beep nobody played: the wrong kind of output, neither kind, nothing at all.
  assert.equal(verdictOf(all({ element: 'heard', quick: 'silent', steady: 'heard', city: 'skipped' }), 'quick').cause, 'switch')
  assert.equal(verdictOf(all({ element: 'heard', quick: 'silent', steady: 'silent', city: 'skipped' }), 'steady').cause, 'output')
  assert.equal(verdictOf(all({ element: 'silent', quick: 'silent', steady: 'silent', city: 'skipped' }), 'steady').cause, 'page')
  assert.equal(verdictOf(all({ element: 'heard', quick: 'silent', steady: 'silent', city: 'skipped', freshQuiet: 'heard', cityQuiet: 'skipped' }), 'steady', true).cause, 'microphone')
})

test('the address the page loads again at, once the city is moved to the output that plays', () => {
  // Kept: the address needs no word, and loses one that would outrank the kept choice.
  assert.equal(addressFor('https://example.test/city/?soundcheck&output=quick', 'steady', true), 'https://example.test/city/?soundcheck=')
  assert.equal(new URL(addressFor('https://example.test/city/?soundcheck', 'steady', true)).searchParams.has('soundcheck'), true)
  assert.equal(new URL(addressFor('https://example.test/city/?soundcheck', 'steady', true)).searchParams.has('output'), false)
  // Not kept (a window that keeps nothing): the address carries the choice for this visit, once.
  const carried = new URL(addressFor('https://example.test/city/?soundcheck&output=quick&debug', 'steady', false))
  assert.deepEqual(carried.searchParams.getAll('output'), ['steady'])
  assert.equal(carried.searchParams.has('soundcheck') && carried.searchParams.has('debug'), true)
  assert.equal(new URL(addressFor('https://example.test/', 'quick', false)).searchParams.get('output'), 'quick')
  // An address that is none is given back as it came.
  assert.equal(addressFor('not an address', 'steady', true), 'not an address')
})

const FACTS: SoundFacts = {
  build: 'd271f6afc018', version: '1.3.0-stable-beta', worker: 'yes', agent: 'Mozilla/5.0 (Linux; Android 10; K)', device: 'Android 14', os: 'android · chrome',
  adapter: 'mali', visible: 'visible', pace: '24 frames a second, Lite', since: null, touched: 'yes', output: "steady (this system's default)",
  city: { state: 'running', kind: 'steady', context: 'running', rate: 48000, baseLatency: 0.01, outputLatency: 0.04, time: 12.34, channels: 2, mostChannels: 2, enabled: true, volume: 0.8, small: true, speakers: 2, hrtf: true, voices: 5, failure: '', level: { rms: -25.4, peak: -11.2 } },
  mic: { phase: 'listening', detail: 'on-device detector in an audio worklet', path: 'worklet', context: 'running', askedEcho: false, tracks: [{ state: 'live', muted: false, echo: 'off', noise: 'on', gain: 'on' }] },
  micOpen: true,
  ears: "the page's own recogniser ready · the browser's off", devices: 'out: Speakerphone · in: 1 unnamed',
}

test('the report says the build, each answer, the output, the level and the microphone, one fact a line', () => {
  const answers = all({ element: 'heard', quick: 'silent', steady: 'silent', city: 'silent', freshQuiet: 'heard', cityQuiet: 'heard' })
  const lines = reportOf(FACTS, answers, { quick: { ok: true, note: 'output running at 48000 Hz' } })
  const text = lines.join('\n')
  assert.equal(lines[0], 'Sound check: microphone')
  assert.match(text, /build 1\.3\.0-stable-beta d271f6afc018 · saved copy yes/)
  assert.match(text, /^1 element: heard$/m)
  assert.match(text, /^2 quick: silent · output running at 48000 Hz$/m)
  assert.match(text, /^3 steady: silent$/m)
  assert.match(text, /^6 cityQuiet: heard$/m)
  assert.match(text, /^city output asked for: steady \(this system's default\)$/m)
  assert.match(text, /city sound: running · on yes · volume 80/)
  assert.match(text, /city output: steady · 48000 Hz · 2 of 2 channels · 2 speakers · small-speaker voicing · delay 10 ms \+ 40 ms · clock 12\.3 s/)
  assert.match(text, /city level: -25 dB \(peak -11 dB\) · 5 voices/)
  const light = reportOf({ ...FACTS, city: { ...FACTS.city!, grade: 'light' } }, answers, {}).join('\n')
  assert.match(light, /^city level: .* · head placing yes · grade light$/m, 'how much of itself the city plays')
  assert.match(text, /microphone: listening .* asked for the echo canceller no/)
  assert.match(text, /microphone track: live · echo canceller off · noise on · gain on/)
  assert.match(text, /speech: the page's own recogniser ready/)
  assert.match(text, /sound devices: out: Speakerphone/)
  for (const l of lines) assert.ok(!l.includes('\n'))
  // The verdict that moves the city says where to, on the first line: a photograph of the top is enough.
  const moved = reportOf({ ...FACTS, city: { ...FACTS.city!, kind: 'quick' } }, all({ element: 'heard', quick: 'silent', steady: 'heard', city: 'silent' }), {})
  assert.equal(moved[0], 'Sound check: switch to steady')
  assert.equal(moved.filter((l) => /^\d /.test(l)).length, 4, 'the steps this device took, no others')
  // A city that never started, an output the browser interrupted, a stack that was released: each is said.
  const none = reportOf({ ...FACTS, city: null, build: '', micOpen: false }, {}, {}).join('\n')
  assert.match(none, /city sound: the city has not started/)
  assert.match(none, /not the web copy/)
  assert.match(none, /^4 city: not asked$/m)
  const cut = reportOf({ ...FACTS, city: { ...FACTS.city!, state: 'suspended', context: 'interrupted', failure: 'InvalidStateError: nope', level: null, baseLatency: -1, outputLatency: -1 } }, {}, {}).join('\n')
  assert.match(cut, /city sound: suspended \(output interrupted\)/)
  assert.match(cut, /city sound stopped: InvalidStateError: nope/)
  assert.match(cut, /city level: no reading/)
  assert.match(cut, /delay not said \+ not said/)
})

test("the gaps are the browser's own count of them, and nothing where it does not count", () => {
  const ctx = (playbackStats: unknown): object => ({ playbackStats })
  assert.deepEqual(gapsOf(ctx({ underrunEvents: 378, underrunDuration: 8.06, totalDuration: 14.61, averageLatency: 0.04 })), { events: 378, seconds: 8.06, of: 14.61 })
  assert.deepEqual(gapsOf(ctx({ underrunEvents: 0, underrunDuration: 0, totalDuration: 0 })), { events: 0, seconds: 0, of: 0 })
  const whole = { underrunEvents: 1, underrunDuration: 0.1, totalDuration: 9 }
  for (const none of [null, {}, ctx(undefined), ctx(null), ctx({}), ctx({ underrunEvents: 1 }), ctx({ ...whole, underrunEvents: Number.NaN }), ctx({ ...whole, underrunDuration: -1 }), ctx({ ...whole, totalDuration: '9' }), ctx({ ...whole, totalDuration: Infinity })]) {
    assert.equal(gapsOf(none), null)
  }
  assert.equal(gapsOf({ get playbackStats() { throw new Error('the output is closed') } }), null)
})

test('the gaps since the card was closed are a walk\'s own, without those of the city\'s start', () => {
  const start = { events: 40, seconds: 2.5, of: 30 }
  assert.deepEqual(gapsSince({ events: 43, seconds: 2.75, of: 75 }, start), { events: 3, seconds: 0.25, of: 45 })
  assert.deepEqual(gapsSince(start, start), { events: 0, seconds: 0, of: 0 })
  // A new output since then (the page's sound was made again) counts from nothing: its whole count is the walk's.
  assert.deepEqual(gapsSince({ events: 1, seconds: 0.1, of: 5 }, start), { events: 1, seconds: 0.1, of: 5 })
  assert.deepEqual(gapsSince({ events: 41, seconds: 0.2, of: 5 }, start), { events: 41, seconds: 0.2, of: 5 })
  for (const none of [null, undefined]) {
    assert.equal(gapsSince(none, start), null)
    assert.equal(gapsSince(start, none), null, 'the card was never closed, or no city had started then')
  }
})

test("the report counts the gaps in the city's sound and says what it is drawn at, and the card says the gaps in words", () => {
  const withGaps = (gaps: Gaps | null | undefined): string => reportOf({ ...FACTS, city: { ...FACTS.city!, gaps } }, {}, {}).join('\n')
  assert.match(withGaps({ events: 378, seconds: 8.06, of: 14.61 }), /^city gaps: 378, 8\.1 s of silence in 15 s played$/m)
  assert.match(withGaps({ events: 1, seconds: 0.021, of: 61.8 }), /^city gaps: 1, 0\.02 s of silence in 62 s played$/m)
  assert.match(withGaps({ events: 0, seconds: 0, of: 61.8 }), /^city gaps: none in 62 s played$/m)
  // A card opened again says those since it was closed on a line of their own; a first opening has no such line.
  assert.doesNotMatch(withGaps({ events: 0, seconds: 0, of: 61.8 }), /since the card was closed/)
  assert.match(reportOf({ ...FACTS, since: { events: 3, seconds: 0.25, of: 45 } }, {}, {}).join('\n'), /^city gaps since the card was closed: 3, 0\.25 s of silence in 45 s played$/m)
  // A browser that does not count them is said to, never taken for a city without any.
  for (const none of [null, undefined]) assert.match(withGaps(none), /^city gaps: this browser does not count them$/m)
  assert.match(withGaps(null), /^page visible · touched yes · graphics mali · 24 frames a second, Lite$/m)
  assert.match(reportOf({ ...FACTS, pace: '' }, {}, {}).join('\n'), /^page visible · touched yes · graphics mali$/m)
  assert.doesNotMatch(reportOf({ ...FACTS, city: null }, {}, {}).join('\n'), /^city gaps/m, 'no city yet, no line of its')
  assert.equal(gapsSaid({ events: 378, seconds: 8.06, of: 14.61 }), "The city's sound has broken off 378 times so far: 8.1 seconds of silence in 15 seconds of playing.")
  assert.equal(gapsSaid({ events: 1, seconds: 0.021, of: 40 }), "The city's sound has broken off once so far: 0.02 seconds of silence in 40 seconds of playing.")
  assert.equal(gapsSaid({ events: 0, seconds: 0, of: 61.8 }), "The city's sound has not broken off so far, in 62 seconds of playing.")
  for (const unsaid of [null, undefined, { events: 0, seconds: 0, of: 0.4 }]) assert.equal(gapsSaid(unsaid), '')
  // Opened again, the card says the walk's own count, and the whole one until there is a second of the walk to speak of.
  const total = { events: 43, seconds: 2.75, of: 75 }
  assert.equal(gapsSaid(total, { events: 3, seconds: 0.25, of: 45 }), "The city's sound has broken off 3 times since this card was closed: 0.25 seconds of silence in 45 seconds of playing.")
  assert.equal(gapsSaid(total, { events: 0, seconds: 0, of: 45 }), "The city's sound has not broken off since this card was closed, in 45 seconds of playing.")
  assert.match(gapsSaid(total, { events: 0, seconds: 0, of: 0.3 }), /broken off 43 times so far/)
})

// ---------------------------------------------------------------- the routes, on a browser of this test's making

class FakePlayer implements PlayerLike {
  src = ''
  volume = 0.2
  muted = true
  paused = true
  currentTime = 0
  error: { code: number } | null = null
  refuse: Error | null = null
  never = false
  play(): Promise<void> {
    if (this.never) return new Promise(() => undefined)
    if (this.refuse) return Promise.reject(this.refuse)
    this.paused = false
    this.currentTime = 0.9
    return Promise.resolve()
  }
  pause(): void { this.paused = true }
}

class FakeRouteContext implements RouteContext {
  static made: FakeRouteContext[] = []
  static stuck = false
  state = 'suspended'
  sampleRate = 44100
  currentTime = 0
  baseLatency = 0.01
  outputLatency = 0.03
  destination = { name: 'destination' }
  closed = false
  started: unknown[] = []
  joined: unknown[] = []
  hint: string | undefined
  constructor(o?: { latencyHint?: string }) {
    this.hint = o?.latencyHint
    FakeRouteContext.made.push(this)
  }
  createBuffer(_c: number, length: number): { getChannelData(c: number): Float32Array } {
    const data = new Float32Array(length)
    return { getChannelData: () => data }
  }
  createBufferSource() {
    const src = {
      buffer: null as unknown,
      connect: (to: unknown): unknown => { this.joined.push(to); return to },
      disconnect: (): void => { /* nothing held */ },
      start: (): void => { this.started.push(src.buffer) },
    }
    return src
  }
  resume(): Promise<void> {
    if (!FakeRouteContext.stuck) this.state = 'running'
    return Promise.resolve()
  }
  close(): Promise<void> { this.closed = true; return Promise.resolve() }
}

function fakeEnv(over: Partial<RouteEnv> = {}, player = new FakePlayer()): { env: RouteEnv; player: FakePlayer; revoked: string[] } {
  const revoked: string[] = []
  FakeRouteContext.made = []
  FakeRouteContext.stuck = false
  const env: RouteEnv = {
    Context: FakeRouteContext,
    player: () => player,
    address: (bytes, type) => ({ url: `blob:${type}:${bytes.length}`, revoke: () => { revoked.push('revoked') } }),
    // The clock of every context made moves with the wait, as a running output's does.
    wait: (ms) => { for (const c of FakeRouteContext.made) if (c.state === 'running') c.currentTime += ms / 1000; return Promise.resolve() },
    ...over,
  }
  return { env, player, revoked }
}

test('a sound file through a media player: at full volume, unmuted, its address given back', async () => {
  const { env, player, revoked } = fakeEnv()
  const p = await playElement(env)
  assert.equal(p.ok, true)
  assert.match(p.note, /media player moved 0\.9 s/)
  assert.equal(player.volume, 1)
  assert.equal(player.muted, false)
  assert.match(player.src, /^blob:audio\/wav:\d+$/)
  assert.equal(player.paused, true)
  assert.deepEqual(revoked, ['revoked'])
})

test('a media player that refuses, errors or never answers is said, not thrown', async () => {
  const refused = new FakePlayer()
  refused.refuse = Object.assign(new Error('play() failed because the user did not interact'), { name: 'NotAllowedError' })
  const a = await playElement(fakeEnv({}, refused).env)
  assert.equal(a.ok, false)
  assert.match(a.note, /refused \(NotAllowedError/)
  const silent = new FakePlayer()
  silent.never = true
  const b = await playElement(fakeEnv({}, silent).env)
  assert.equal(b.ok, false)
  assert.match(b.note, /no answer/)
  const broken = new FakePlayer()
  broken.error = { code: 4 }
  const c = await playElement(fakeEnv({}, broken).env)
  assert.equal(c.ok, false)
  assert.match(c.note, /error 4/)
  const none = await playElement(fakeEnv({ player: null }).env)
  assert.equal(none.ok, false)
})

test('a fresh output of either kind: the hint it is asked with, the beep at its rate, closed after', async () => {
  for (const hint of ['balanced', 'playback'] as const) {
    const { env } = fakeEnv()
    const p = await playFresh(hint, env)
    const ctx = FakeRouteContext.made[0]
    assert.equal(p.ok, true)
    assert.equal(ctx.hint, hint)
    assert.equal(ctx.started.length, 1)
    assert.equal((ctx.started[0] as { getChannelData(c: number): Float32Array }).getChannelData(0).length, Math.round(BEEP.seconds * 44100))
    assert.deepEqual(ctx.joined, [ctx.destination])
    assert.match(p.note, /output running at 44100 Hz · clock moved 1\.\d s · delay 10 ms \+ 30 ms/)
    assert.equal(ctx.closed, true)
  }
})

test('an output whose clock never moves is no beep, and the note says what state it was left in', async () => {
  const { env } = fakeEnv()
  FakeRouteContext.stuck = true
  const p = await playFresh('balanced', env)
  assert.equal(p.ok, false)
  assert.match(p.note, /output suspended at 44100 Hz · clock moved 0\.0 s/)
  assert.equal(FakeRouteContext.made[0].closed, true)
  const none = await playFresh('playback', fakeEnv({ Context: null }).env)
  assert.equal(none.ok, false)
  assert.match(none.note, /no sound output/)
  class Throws { constructor() { throw new Error('no device') } }
  const thrown = await playFresh('playback', fakeEnv({ Context: Throws as unknown as RouteEnv['Context'] }).env)
  assert.equal(thrown.ok, false)
  assert.match(thrown.note, /no device/)
})

test('the card is wired to ?soundcheck, and the manual says so', () => {
  const app = read('../App.tsx')
  assert.match(app, /new URLSearchParams\(window\.location\.search\)\.has\('soundcheck'\)/)
  assert.match(app, /\{soundCheck && <SoundCheckCard host=\{soundHost\} onClose=\{closeSoundCheck\} \/>\}/)
  assert.match(app, /city: \(\) => engineRef\.current\?\.audio \?\? null,/)
  const manual = read('../../MANUAL.md')
  assert.ok(manual.includes('| `?soundcheck` |'), 'the address option is in the table')
  assert.ok(manual.includes('Sound check'), 'and the card is written up')
  // The card takes its routes' hints from the one table the city's own output reads (speakers.ts OUTPUT_HINT).
  const card = read('./SoundCheckCard.tsx')
  assert.match(card, /playFresh\(OUTPUT_HINT\[step\.route === 'fresh' \? cityKind\(host\) : step\.route\]\)/)
  assert.match(card, /const next = addressFor\(window\.location\.href, to, keepOutput\(to\)\)/)
  // The city's output is waited for as long as the other routes wait for theirs, and its beep, passed over, comes again.
  assert.match(card, /for \(let t = 0; t < ANSWER_MS && city\.probe\(\)\.state !== 'running'; t \+= WAKE_MS\) await wait\(WAKE_MS\)/)
  assert.match(card, /\{verdict\.cause === 'starting' && \(/)
  assert.match(card, /data-sound="city" disabled=\{!cityUp\} onClick=\{toCity\}/)
  // What the device says is read again as the city comes up under the card.
  assert.match(card, /\}, \[host, micOpen, at, phase, cityUp, was\]\)/)
})

test('while the card is open Sloane is not heard over its beeps, and the keyboard stays with the card', () => {
  const app = read('../App.tsx'), card = read('./SoundCheckCard.tsx')
  // Her lines all go through onSay (talkLayerWiring.test.ts pins it): shown, never spoken; one under way is cut.
  assert.match(app, /if \(!talkingRef\.current && !checkingRef\.current\) void speaker\.speak\(text\)/)
  assert.match(app, /useEffect\(\(\) => \{\n\s*checkingRef\.current = soundCheck\n\s*if \(soundCheck\) speaker\.stop\(\)\n\s*\}, \[soundCheck, speaker\]\)/)
  // What opens behind the card and asks for focus is given it when the card goes, not before.
  assert.match(card, /if \(!card \|\| !\(to instanceof HTMLElement\) \|\| card\.contains\(to\)\) return\n/)
  assert.match(card, /document\.addEventListener\('focusin', keep\)/)
  assert.match(card, /document\.removeEventListener\('focusin', keep\)\n\s*if \(waits\?\.isConnected\) waits\.focus\(\{ preventScroll: true \}\)/)
})

test('on a visit that asked for the check a chip of the HUD brings the card back as it was, with the gaps in words', () => {
  const app = read('../App.tsx'), hud = read('./Hud.tsx'), card = read('./SoundCheckCard.tsx')
  assert.match(app, /const \[soundCheck, setSoundCheck\] = useState\(soundAsked\)/)
  assert.match(app, /<Hud s=\{hud\}[^\n]* onSoundCheck=\{soundAsked \? openSoundCheck : undefined\}/)
  assert.match(app, /pace: \(\) => paceRef\.current,/)
  assert.match(app, /kept: \(\) => soundKept\.current,\n\s*keep: \(at\) => \{ soundKept\.current = at \},/)
  // In the panels' column of the wide layout and of the compact one, a finger's size, and only where it was asked for.
  assert.match(hud, /const soundChip = onSoundCheck && \(\n\s*<button type="button" onClick=\{onSoundCheck\} className=\{`pointer-events-auto flex min-h-\[var\(--noir-hit\)\]/)
  assert.equal(hud.split('{soundChip}').length, 3, 'once in each layout')
  assert.match(card, /const \[was\] = useState\(\(\) => host\.kept\(\)\)/)
  assert.match(card, /useEffect\(\(\) => \(\) => \{\n\s*if \(here\.current\) host\.keep\(\{ \.\.\.here\.current, gaps: host\.city\(\)\?\.probe\(\)\.gaps \?\? null \}\)\n\s*\}, \[host\]\)/)
  assert.match(card, /since: gapsSince\(city\?\.gaps, closedAt\),/)
  assert.match(card, /void gather\(host, micOpen, was\?\.gaps \?\? null\)/)
  assert.match(card, /const gaps = done \|\| was \? gapsSaid\(facts\?\.city\?\.gaps, facts\?\.since\) : ''/)
})
