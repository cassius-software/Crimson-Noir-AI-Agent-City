// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It holds the sound check to what it promises the one who runs it: a beep that is a beep
 * (two notes, no click, never over full level) and a sound file a media player will take; six steps, the last two
 * only where a microphone was open; a verdict that names the right cause for each pattern of answers, the pattern of
 * a phone that plays the city as a call among them; a report that says the build, the output's state, the level and
 * the microphone's echo canceller; routes that say why when the browser gives them nothing; and the card wired to
 * `?soundcheck` and written up in the manual.
 * What breaks if it is removed? A wrong verdict sends the next fix after the wrong cause, on a device nobody here
 * can listen to.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import {
  BEEP, STEPS, beepSamples, playElement, playFresh, playStream, reportOf, stepsFor, verdictOf, wavOf,
  type Answers, type PlayerLike, type RouteContext, type RouteEnv, type SoundFacts,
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

test('six steps, the last two only where the microphone was open', () => {
  assert.deepEqual(STEPS.map((s) => s.id), ['element', 'fresh', 'city', 'stream', 'freshQuiet', 'cityQuiet'])
  assert.deepEqual(stepsFor(true).map((s) => s.id), STEPS.map((s) => s.id))
  assert.deepEqual(stepsFor(false).map((s) => s.id), ['element', 'fresh', 'city', 'stream'])
  assert.deepEqual(STEPS.filter((s) => s.quiet).map((s) => s.route), ['fresh', 'city'])
  for (const s of STEPS) assert.ok(s.title.length > 0 && s.says.length > 0)
})

const all = (a: Partial<Record<string, 'heard' | 'silent' | 'failed' | 'skipped'>>): Answers => a as Answers

test('the verdict names the cause each pattern of answers points to', () => {
  // Not finished.
  assert.equal(verdictOf({}, stepsFor(false)).cause, 'open')
  assert.equal(verdictOf(all({ element: 'heard', fresh: 'heard', city: 'heard' }), stepsFor(false)).cause, 'open')
  // The city's own mixer was heard: whatever else was said, the device plays the city.
  assert.equal(verdictOf(all({ element: 'heard', fresh: 'heard', city: 'heard', stream: 'heard' }), stepsFor(false)).cause, 'heard')
  assert.equal(verdictOf(all({ element: 'silent', fresh: 'silent', city: 'heard', stream: 'failed', freshQuiet: 'heard', cityQuiet: 'heard' }), stepsFor(true)).cause, 'heard')
  // A phone that plays the page as a call: a sound file is heard, the city's kind only once the microphone is released.
  const call = verdictOf(all({ element: 'heard', fresh: 'silent', city: 'silent', stream: 'silent', freshQuiet: 'heard', cityQuiet: 'heard' }), stepsFor(true))
  assert.equal(call.cause, 'microphone')
  assert.match(call.advice, /Keep it off/)
  // The city's own output was made while the microphone was open and stays as it was: a fresh one is heard.
  const stale = verdictOf(all({ element: 'heard', fresh: 'silent', city: 'silent', stream: 'silent', freshQuiet: 'heard', cityQuiet: 'silent' }), stepsFor(true))
  assert.equal(stale.cause, 'microphone')
  assert.match(stale.advice, /load the page again/)
  // A fresh output is heard and the city's own is not, microphone or no.
  assert.equal(verdictOf(all({ element: 'heard', fresh: 'heard', city: 'silent', stream: 'heard' }), stepsFor(false)).cause, 'mixer')
  assert.equal(verdictOf(all({ element: 'heard', fresh: 'heard', city: 'failed', stream: 'heard', freshQuiet: 'heard', cityQuiet: 'failed' }), stepsFor(true)).cause, 'mixer', 'a fresh output heard with the microphone off counts for the microphone only when it was silent with it on')
  // Only the media player's ways.
  const viaPlayer = verdictOf(all({ element: 'heard', fresh: 'silent', city: 'silent', stream: 'heard', freshQuiet: 'silent', cityQuiet: 'silent' }), stepsFor(true))
  assert.equal(viaPlayer.cause, 'output')
  assert.match(viaPlayer.headline, /media player/)
  assert.equal(verdictOf(all({ element: 'heard', fresh: 'silent', city: 'silent', stream: 'silent' }), stepsFor(false)).cause, 'output')
  // Nothing at all: the page as a whole is silenced, and the advice says where to look.
  const nothing = verdictOf(all({ element: 'silent', fresh: 'silent', city: 'silent', stream: 'failed', freshQuiet: 'silent', cityQuiet: 'skipped' }), stepsFor(true))
  assert.equal(nothing.cause, 'page')
  assert.match(nothing.advice, /media volume/)
  assert.match(nothing.advice, /site's sound/)
})

test('a fresh output heard both with and without the microphone, and a silent city, is the mixer', () => {
  const v = verdictOf(all({ element: 'heard', fresh: 'heard', city: 'silent', stream: 'heard', freshQuiet: 'heard', cityQuiet: 'silent' }), stepsFor(true))
  assert.equal(v.cause, 'mixer')
})

const FACTS: SoundFacts = {
  build: 'd271f6afc018', version: '1.3.0-stable-beta', worker: 'yes', agent: 'Mozilla/5.0 (Linux; Android 10; K)', device: 'Android 14', os: 'android · chrome',
  adapter: 'mali', visible: 'visible', touched: 'yes',
  city: { state: 'running', context: 'running', rate: 48000, baseLatency: 0.01, outputLatency: 0.04, time: 12.34, channels: 2, mostChannels: 2, enabled: true, volume: 0.8, small: true, speakers: 2, hrtf: true, voices: 5, failure: '', level: { rms: -25.4, peak: -11.2 } },
  mic: { phase: 'listening', detail: 'on-device detector in an audio worklet', path: 'worklet', context: 'running', askedEcho: false, tracks: [{ state: 'live', muted: false, echo: 'off', noise: 'on', gain: 'on' }] },
  ears: "the page's own recogniser ready · the browser's off", devices: 'out: Speakerphone · in: 1 unnamed',
}

test('the report says the build, each answer, the output, the level and the microphone, one fact a line', () => {
  const answers = all({ element: 'heard', fresh: 'silent', city: 'silent', stream: 'silent', freshQuiet: 'heard', cityQuiet: 'heard' })
  const lines = reportOf(FACTS, stepsFor(true), answers, { fresh: { ok: true, note: 'output running at 48000 Hz' } })
  const text = lines.join('\n')
  assert.equal(lines[0], 'Sound check: microphone')
  assert.match(text, /build 1\.3\.0-stable-beta d271f6afc018 · saved copy yes/)
  assert.match(text, /^1 element: heard$/m)
  assert.match(text, /^2 fresh: silent · output running at 48000 Hz$/m)
  assert.match(text, /^6 cityQuiet: heard$/m)
  assert.match(text, /city sound: running · on yes · volume 80/)
  assert.match(text, /48000 Hz · 2 of 2 channels · 2 speakers · small-speaker voicing · delay 10 ms \+ 40 ms · clock 12\.3 s/)
  assert.match(text, /city level: -25 dB \(peak -11 dB\) · 5 voices/)
  assert.match(text, /microphone: listening .* asked for the echo canceller no/)
  assert.match(text, /microphone track: live · echo canceller off · noise on · gain on/)
  assert.match(text, /speech: the page's own recogniser ready/)
  assert.match(text, /sound devices: out: Speakerphone/)
  for (const l of lines) assert.ok(!l.includes('\n'))
  // A city that never started, an output the browser interrupted, a stack that was released: each is said.
  const none = reportOf({ ...FACTS, city: null, build: '' }, stepsFor(false), {}, {}).join('\n')
  assert.match(none, /city sound: the city has not started/)
  assert.match(none, /not the web copy/)
  assert.match(none, /^3 city: not asked$/m)
  const cut = reportOf({ ...FACTS, city: { ...FACTS.city!, state: 'suspended', context: 'interrupted', failure: 'InvalidStateError: nope', level: null, baseLatency: -1, outputLatency: -1 } }, stepsFor(false), {}, {}).join('\n')
  assert.match(cut, /city sound: suspended \(output interrupted\)/)
  assert.match(cut, /city sound stopped: InvalidStateError: nope/)
  assert.match(cut, /city level: no reading/)
  assert.match(cut, /delay not said \+ not said/)
})

// ---------------------------------------------------------------- the routes, on a browser of this test's making

class FakePlayer implements PlayerLike {
  src = ''
  srcObject: unknown = null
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
    const self = this
    return {
      buffer: null as unknown,
      connect(to: unknown) { self.joined.push(to); return to },
      disconnect() { /* nothing held */ },
      start() { self.started.push(this.buffer) },
    }
  }
  createMediaStreamDestination() {
    return { stream: { name: 'stream' }, connect: (to: unknown) => to, disconnect: () => undefined }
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

test("a fresh output of the city's kind: the city's own hint, the beep at the output's rate, closed after", async () => {
  const { env } = fakeEnv()
  const p = await playFresh(env)
  const ctx = FakeRouteContext.made[0]
  assert.equal(p.ok, true)
  assert.equal(ctx.hint, 'balanced')
  assert.equal(ctx.started.length, 1)
  assert.equal((ctx.started[0] as { getChannelData(c: number): Float32Array }).getChannelData(0).length, Math.round(BEEP.seconds * 44100))
  assert.deepEqual(ctx.joined, [ctx.destination])
  assert.match(p.note, /output running at 44100 Hz · clock moved 1\.\d s · delay 10 ms \+ 30 ms/)
  assert.equal(ctx.closed, true)
})

test('an output whose clock never moves is no beep, and the note says what state it was left in', async () => {
  const { env } = fakeEnv()
  FakeRouteContext.stuck = true
  const p = await playFresh(env)
  assert.equal(p.ok, false)
  assert.match(p.note, /output suspended at 44100 Hz · clock moved 0\.0 s/)
  assert.equal(FakeRouteContext.made[0].closed, true)
  const none = await playFresh(fakeEnv({ Context: null }).env)
  assert.equal(none.ok, false)
  assert.match(none.note, /no sound output/)
  class Throws { constructor() { throw new Error('no device') } }
  const thrown = await playFresh(fakeEnv({ Context: Throws as unknown as RouteEnv['Context'] }).env)
  assert.equal(thrown.ok, false)
  assert.match(thrown.note, /no device/)
})

test("the city's kind of sound handed to a media player: the player plays the output's stream", async () => {
  const { env, player } = fakeEnv()
  const p = await playStream(env)
  const ctx = FakeRouteContext.made[0]
  assert.equal(p.ok, true)
  assert.equal(ctx.hint, 'playback')
  assert.equal(ctx.started.length, 1)
  assert.equal(ctx.joined.includes(ctx.destination), false, "nothing joins the output's own way out")
  assert.equal(player.srcObject, null, 'let go after')
  assert.equal(player.volume, 1)
  assert.match(p.note, /media player playing · output running/)
  assert.equal(ctx.closed, true)
  const refused = new FakePlayer()
  refused.refuse = new Error('blocked')
  const no = await playStream(fakeEnv({}, refused).env)
  assert.equal(no.ok, false)
  assert.match(no.note, /refused/)
})

test('the card is wired to ?soundcheck, and the manual says so', () => {
  const app = read('../App.tsx')
  assert.match(app, /new URLSearchParams\(window\.location\.search\)\.has\('soundcheck'\)/)
  assert.match(app, /\{soundCheck && <SoundCheckCard host=\{soundHost\} onClose=\{closeSoundCheck\} \/>\}/)
  assert.match(app, /city: \(\) => engineRef\.current\?\.audio \?\? null,/)
  const manual = read('../../MANUAL.md')
  assert.ok(manual.includes('| `?soundcheck` |'), 'the address option is in the table')
  assert.ok(manual.includes('Sound check'), 'and the card is written up')
})
