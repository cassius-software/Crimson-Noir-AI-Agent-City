// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the evidence for the microphone (microphone.ts): open at boot on a first visit
 * (MIC_OPEN_BY_DEFAULT true) and after that as the visitor left it (a mute, or a no at the browser's prompt, holds
 * across visits; a missing device keeps nothing), the device opened with echo
 * cancellation and released by mute (the browser's indicator goes out: tracks stopped, the context closed), the
 * worklet path taken where the browser has one and the page's analyser poll where it has not, a refusal read in the
 * browser's own words, speech from the detector turning the pill and a barge-in raised only while the page speaks, an
 * open() overtaken by a mute() leaving nothing open, a device unplugged reading as an error, the pill's words and its
 * accessible name, and the console's lines. In an app (the shells in src-tauri): a first launch that opens it as a
 * browser's first visit does (MIC_OPEN_IN_APPS true) and later launches that follow the kept switch, and words that
 * name the app and the system's settings, never the browser. Nothing here is a browser: every object is a fake handed
 * in.
 * What breaks if it is removed? A hot microphone at boot, a mute that keeps the device, or a pill that lies, with
 * every other test green.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import {
  APP_LISTED_AS, LEVELS, MIC_CONSTRAINTS, MIC_CONSTRAINTS_ANDROID, MIC_KEY, MIC_OPEN_BY_DEFAULT, MIC_OPEN_IN_APPS, Microphone, VOICE_DEFAULTS,
  isOpen, loadVoiceSettings, micConstraints, micDefault, micEnv, micPlace, micWords, opensAtBoot, phaseWord, recognitionWords,
  type MicPlace,
  HUSHED_DETAIL, HUSHED_WORD, SILENT_DETAIL, SILENT_MS, SILENT_WORD, pillLabel, pillWord, refusal, saveVoiceSettings, tapMeans, voiceStatus, type AnalyserLike, type MicUtterance, type ContextLike, type KeyStore, type MicEnv, type MicState,
  type NodeLike, type StreamLike, type TrackLike, type WorkletNodeLike,
} from './microphone.ts'
import { echoOffOf } from './microphone.ts'
import { UTTERANCE, utteranceOptions } from './utterance.ts'
import { VAD, VAD_PROCESSOR, VadCore, type VadMessage } from './vad.ts'
import { platformOf } from '../07_Execute_Actions/bootFailure.ts'

function memoryStore(): KeyStore & { map: Map<string, string> } {
  const map = new Map<string, string>()
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => { map.set(k, v) }, removeItem: (k) => { map.delete(k) } }
}

class FakeTrack implements TrackLike {
  enabled = true
  readyState = 'live'
  muted = false
  stopped = 0
  private on: Record<string, (() => void) | undefined> = {}
  stop(): void { this.stopped++; this.readyState = 'ended' }
  addEventListener(type: 'ended' | 'mute' | 'unmute', fn: () => void): void { this.on[type] = fn }
  unplug(): void { this.readyState = 'ended'; this.on.ended?.() }
  /** The system holds the source silent, or gives it back. */
  hold(muted: boolean): void { this.muted = muted; this.on[muted ? 'mute' : 'unmute']?.() }
}
class FakeStream implements StreamLike {
  readonly track = new FakeTrack()
  getTracks(): TrackLike[] { return [this.track] }
  getAudioTracks(): TrackLike[] { return [this.track] }
}

class FakeNode implements NodeLike {
  connected: NodeLike[] = []
  disconnected = 0
  connect(to: NodeLike): unknown { this.connected.push(to); return to }
  disconnect(): void { this.disconnected++ }
}
class FakeAnalyser extends FakeNode implements AnalyserLike {
  fftSize = 2048
  samples: Float32Array | null = null
  getFloatTimeDomainData(out: Float32Array): void { if (this.samples) out.set(this.samples.subarray(0, out.length)); else out.fill(0) }
}
class FakeWorklet extends FakeNode implements WorkletNodeLike {
  static made: FakeWorklet[] = []
  readonly name: string
  readonly options: unknown
  port = { onmessage: null as ((e: { data: VadMessage }) => void) | null, sent: [] as unknown[], postMessage(m: unknown) { this.sent.push(m) } }
  constructor(_ctx: ContextLike, name: string, o?: { processorOptions?: unknown }) { super(); this.name = name; this.options = o?.processorOptions; FakeWorklet.made.push(this) }
  /** The worklet speaks: a message from the audio thread. */
  say(m: VadMessage): void { this.port.onmessage?.({ data: m }) }
}
class FakeContext implements ContextLike {
  static made: FakeContext[] = []
  state = 'running'
  sampleRate = 48_000
  /** The context's clock; undefined for one that has none to read. */
  currentTime: number | undefined = 0
  closed = 0
  resumed = 0
  modules: string[] = []
  readonly source = new FakeNode()
  readonly analyser = new FakeAnalyser()
  audioWorklet?: { addModule(url: string): Promise<void> }
  readonly worklet: 'ok' | 'refuse' | 'none'
  constructor(worklet: 'ok' | 'refuse' | 'none' = 'ok') {
    this.worklet = worklet
    FakeContext.made.push(this)
    if (worklet !== 'none') this.audioWorklet = { addModule: async (url) => { this.modules.push(url); if (worklet === 'refuse') throw new Error('no worklet here') } }
  }
  createMediaStreamSource(): NodeLike { return this.source }
  createAnalyser(): AnalyserLike { return this.analyser }
  async resume(): Promise<void> { this.resumed++; this.state = 'running' }
  async close(): Promise<void> { this.closed++; this.state = 'closed' }
}

interface Fake { env: MicEnv; streams: FakeStream[]; asked: unknown[]; urls: string[]; revoked: number; timers: Map<unknown, () => void>; tick(): void }

function fake(o: { media?: 'ok' | 'refuse' | 'missing' | 'nodevice'; worklet?: 'ok' | 'refuse' | 'none'; workletNode?: boolean; context?: boolean; rate?: number; clock?: boolean } = {}): Fake {
  const streams: FakeStream[] = []
  const asked: unknown[] = []
  const urls: string[] = []
  const timers = new Map<unknown, () => void>()
  let id = 0
  const f: Fake = {
    streams, asked, urls, revoked: 0, timers,
    tick: () => { for (const fn of [...timers.values()]) fn() },
    env: {
      media: o.media === 'missing' ? null : {
        getUserMedia: async (c) => {
          asked.push(c)
          if (o.media === 'refuse') throw Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' })
          if (o.media === 'nodevice') throw Object.assign(new Error('Requested device not found'), { name: 'NotFoundError' })
          const s = new FakeStream()
          streams.push(s)
          return s
        },
      },
      Context: o.context === false ? null : class extends FakeContext { constructor() { super(o.worklet ?? 'ok'); if (o.rate) this.sampleRate = o.rate; if (o.clock === false) this.currentTime = undefined } },
      WorkletNode: o.workletNode === false ? null : FakeWorklet,
      moduleUrl: (source) => { const url = `blob:fake/${urls.length}`; urls.push(source); return { url, revoke: () => { f.revoked++ } } },
      setInterval: (fn) => { const h = ++id; timers.set(h, fn); return h },
      clearInterval: (h) => { timers.delete(h) },
    },
  }
  return f
}

const events = (m: Microphone) => {
  const out: string[] = []
  m.addEventListener('change', (e) => out.push(`change:${(e as CustomEvent<{ phase: string }>).detail.phase}`))
  m.addEventListener('speech', (e) => out.push(`speech:${(e as CustomEvent<boolean>).detail}`))
  m.addEventListener('barge', () => out.push('barge'))
  return out
}

test('the settings: open at boot by default (the owner\'s line is true), kept under one key, anything odd reads as no choice; the boot follows the kept switch, else the line', () => {
  assert.equal(MIC_OPEN_BY_DEFAULT, true, 'a first visit opens the microphone as the city starts (the owner\'s word)')
  const store = memoryStore()
  assert.deepEqual(loadVoiceSettings(store), VOICE_DEFAULTS)
  assert.deepEqual(VOICE_DEFAULTS, { on: false, kept: false }, 'no choice kept')
  saveVoiceSettings({ on: true, kept: true }, store)
  assert.equal(store.map.get(MIC_KEY), '{"v":1,"on":true}')
  assert.deepEqual(loadVoiceSettings(store), { on: true, kept: true })
  saveVoiceSettings({ on: false, kept: true }, store)
  assert.equal(store.map.get(MIC_KEY), '{"v":1,"on":false}', 'a mute is kept as the same record, on false')
  assert.deepEqual(loadVoiceSettings(store), { on: false, kept: true })
  store.map.set(MIC_KEY, '{"v":2,"on":true}')
  assert.deepEqual(loadVoiceSettings(store), VOICE_DEFAULTS, 'another version')
  store.map.set(MIC_KEY, 'not json')
  assert.deepEqual(loadVoiceSettings(store), VOICE_DEFAULTS)
  store.map.set(MIC_KEY, JSON.stringify({ v: 1, on: 'yes' }))
  assert.deepEqual(loadVoiceSettings(store), VOICE_DEFAULTS, 'on must be a boolean')
  store.map.set(MIC_KEY, JSON.stringify({ v: 1 }))
  assert.deepEqual(loadVoiceSettings(store), VOICE_DEFAULTS, 'and present')
  assert.deepEqual(loadVoiceSettings(null), VOICE_DEFAULTS)
  assert.equal(opensAtBoot(VOICE_DEFAULTS), true, 'no choice kept: the line opens it')
  assert.equal(opensAtBoot(VOICE_DEFAULTS, false), false, 'and with the line false, a first visit would wait for a press')
  assert.equal(opensAtBoot({ on: true, kept: true }, false), true, 'the visitor left it on')
  assert.equal(opensAtBoot({ on: false, kept: true }), false, 'the visitor muted it: the line does not reopen it')
})

test('the words: a word per phase, Speaking over an open microphone while the page talks, a tap opens or mutes, and the accessible name says state, action and key', () => {
  for (const p of ['off', 'opening', 'listening', 'speech', 'muted', 'blocked', 'unavailable', 'error'] as const) assert.ok(phaseWord(p).length > 0)
  assert.equal(pillWord('listening', true), 'Speaking')
  assert.equal(pillWord('speech', true), 'Speaking')
  assert.equal(pillWord('muted', true), 'Muted', 'the page speaking over a muted microphone is not the microphone\'s news')
  assert.equal(pillWord('off', false), 'Mic off')
  assert.deepEqual(['listening', 'speech'].map((p) => isOpen(p as never)), [true, true])
  assert.deepEqual(['off', 'opening', 'muted', 'blocked'].map((p) => isOpen(p as never)), [false, false, false, false])
  assert.equal(tapMeans('off'), 'open')
  assert.equal(tapMeans('muted'), 'open')
  assert.equal(tapMeans('blocked'), 'open', 'a refused permission is asked again on the next press')
  assert.equal(tapMeans('listening'), 'mute')
  assert.equal(tapMeans('opening'), 'mute', 'a press while the prompt is open withdraws')
  assert.equal(pillLabel('listening', false), 'Microphone: listening. Press to mute. Key V.')
  assert.equal(pillLabel('off', false), 'Microphone: off. Press to listen. Key V.')
  assert.equal(pillLabel('blocked', false, 'permission refused'), 'Microphone: blocked (permission refused). Press to listen. Key V.')
  assert.equal(pillLabel('listening', true), 'Microphone: speaking. Press to mute. Key V.')
  // An open device that sends nothing: its own word, never over speech it does hear, never over a closed device.
  assert.equal(pillWord('listening', false, true), SILENT_WORD)
  assert.equal(pillWord('speech', false, true), 'Hearing you')
  assert.equal(pillWord('listening', true, true), 'Speaking')
  assert.equal(pillWord('muted', false, true), 'Muted')
  assert.equal(pillLabel('listening', false, SILENT_DETAIL, 'V', true), `Microphone: silent (${SILENT_DETAIL}). Press to mute. Key V.`)
})

test('micEnv reads the browser\'s objects, or nulls, and makes blob: URLs only where it can', () => {
  const none = micEnv({})
  assert.deepEqual([none.media, none.Context, none.WorkletNode, none.moduleUrl], [null, null, null, null])
  const made: unknown[] = []
  const g = {
    navigator: { mediaDevices: { getUserMedia: async () => new FakeStream() } },
    webkitAudioContext: FakeContext,
    AudioWorkletNode: FakeWorklet,
    Blob: class { constructor(parts: string[], o: { type: string }) { made.push([parts, o]) } },
    URL: { createObjectURL: () => 'blob:x', revokeObjectURL: () => { made.push('revoked') } },
  }
  const env = micEnv(g)
  assert.equal(env.media, g.navigator.mediaDevices)
  assert.equal(env.Context, FakeContext, 'the prefixed constructor stands in')
  assert.equal(env.WorkletNode, FakeWorklet)
  const m = env.moduleUrl!('source')
  assert.equal(m.url, 'blob:x')
  m.revoke()
  assert.equal(made.length, 2)
  assert.equal(micEnv({ navigator: { mediaDevices: {} } }).media, null, 'mediaDevices without getUserMedia')
})

test('a first visit: opened at boot (the line); listen() opens the device with echo cancellation, takes the worklet, keeps the switch and reads Listening', async () => {
  const f = fake()
  const store = memoryStore()
  const m = new Microphone(f.env, store)
  const log = events(m)
  assert.equal(m.phase, 'off', 'nothing is open before the boot asks')
  assert.equal(m.opensAtBoot(), true, 'no choice kept: the boot opens it')
  assert.equal(m.opensAtBoot(false), false, 'with the line false it would wait for a press')
  const p = m.listen()
  assert.equal(m.phase, 'opening')
  const s = await p
  assert.deepEqual([s.phase, m.path], ['listening', 'worklet'])
  assert.deepEqual(f.asked, [MIC_CONSTRAINTS])
  assert.equal((f.asked[0] as { audio: { echoCancellation: boolean } }).audio.echoCancellation, true)
  assert.equal(f.urls.length, 1, 'the worklet module loaded once')
  assert.ok(f.urls[0].includes(`registerProcessor(${JSON.stringify(VAD_PROCESSOR)}`))
  assert.equal(f.revoked, 1, 'and its URL revoked')
  const ctx = FakeContext.made.at(-1)!
  const node = FakeWorklet.made.at(-1)!
  assert.equal(ctx.source.connected[0], node, 'the stream feeds the detector')
  assert.equal(node.connected.length, 0, 'and nothing reaches the speakers')
  assert.deepEqual(node.options, { ...VAD, tap: utteranceOptions(48_000) }, 'the detector\'s tuning, and the tap\'s for this context\'s rate')
  assert.deepEqual(node.port.sent, [{ speaking: false }])
  assert.deepEqual(loadVoiceSettings(store), { on: true, kept: true })
  assert.equal(m.opensAtBoot(), true, 'the next visit opens it')
  assert.deepEqual(log, ['change:opening', 'change:listening'])
  assert.equal(m.word(), 'Listening')
  assert.deepEqual(await m.listen(), s, 'listening already: nothing more')
  assert.equal(f.asked.length, 1)
})

test('on Android the device is asked for without the echo canceller, in a browser, an in-app view and the app alike; everywhere else with it', async () => {
  // The phone's own canceller puts Chrome in call mode there, and the city's sound goes out at the call volume.
  assert.deepEqual(MIC_CONSTRAINTS_ANDROID, { audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true, channelCount: 1 } })
  assert.ok(Object.isFrozen(MIC_CONSTRAINTS_ANDROID) && Object.isFrozen(MIC_CONSTRAINTS_ANDROID.audio))
  assert.equal(micConstraints('android'), MIC_CONSTRAINTS_ANDROID)
  for (const os of ['ios', 'windows', 'mac', 'linux', 'chromeos', 'other', '']) assert.equal(micConstraints(os), MIC_CONSTRAINTS, os)
  const uas = [
    'Mozilla/5.0 (Linux; Android 14; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36',
    'Mozilla/5.0 (Linux; Android 15; Pixel 9; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36',
  ]
  for (const ua of uas) assert.equal(micConstraints(platformOf(ua, 5).os), MIC_CONSTRAINTS_ANDROID, ua)
  assert.equal(micConstraints(platformOf('Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1', 5).os), MIC_CONSTRAINTS)
  assert.equal(micConstraints(platformOf('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36').os), MIC_CONSTRAINTS)
  // A microphone built with them asks the device for exactly them; nothing else about the opening changes.
  const f = fake()
  const m = new Microphone(f.env, memoryStore(), undefined, 'browser', micConstraints('android'))
  assert.equal(m.opensAtBoot(), true, 'it still opens as the city starts')
  const s = await m.listen()
  assert.deepEqual([s.phase, m.path], ['listening', 'worklet'])
  assert.deepEqual(f.asked, [MIC_CONSTRAINTS_ANDROID])
  await m.mute()
  await m.listen()
  assert.deepEqual(f.asked, [MIC_CONSTRAINTS_ANDROID, MIC_CONSTRAINTS_ANDROID], 'and every later opening asks the same')
  // The page builds its one microphone through micConstraints, with the system it is on.
  const app = readFileSync(new URL('../App.tsx', import.meta.url), 'utf8')
  assert.match(app, /new Microphone\(micEnv\(\), undefined, undefined, micPlace\(env\.native, os\), micConstraints\(os\)\)/)
  assert.equal((app.match(/new Microphone\(/g) ?? []).length, 1)
})

test('facts(): what the microphone says of itself for the sound check, with what each track gave of what was asked', async () => {
  const f = fake()
  const m = new Microphone(f.env, memoryStore(), undefined, 'browser', micConstraints('android'))
  // Closed: a phase, no context, no tracks, and what it will ask for.
  assert.deepEqual(m.facts(), { phase: 'off', detail: '', path: 'none', context: '', askedEcho: false, tracks: [] })
  await m.listen()
  const track = f.streams[0].track as FakeTrack & { getSettings?(): Record<string, unknown> }
  // A track that says nothing of its settings reads 'not said', never a guess.
  let facts = m.facts()
  assert.equal(facts.phase, 'listening')
  assert.equal(facts.path, 'worklet')
  assert.equal(facts.askedEcho, false)
  assert.equal(facts.context, 'running')
  assert.deepEqual(facts.tracks, [{ state: 'live', muted: false, echo: 'not said', noise: 'not said', gain: 'not said' }])
  // What the device gave: a phone may keep its echo canceller on whatever was asked, and that is the news.
  track.getSettings = () => ({ echoCancellation: true, noiseSuppression: true, autoGainControl: false, deviceId: 'never shown', label: 'never shown' })
  track.hold(true)
  facts = m.facts()
  assert.deepEqual(facts.tracks, [{ state: 'live', muted: true, echo: 'on', noise: 'on', gain: 'off' }])
  assert.ok(!JSON.stringify(facts).includes('never shown'), "no device's name or id")
  // A track that throws when asked is still a track.
  track.getSettings = () => { throw new Error('no') }
  assert.equal(m.facts().tracks[0].echo, 'not said')
  m.mute()
  assert.deepEqual(m.facts().tracks, [])
  assert.equal(m.facts().phase, 'muted')
  // Everywhere else the canceller is asked for, and the facts say so.
  assert.equal(new Microphone(fake().env, memoryStore()).facts().askedEcho, true)
})

test('the worklet speaks: levels fill the meter, speech turns the pill, a barge-in only while the page is speaking', async () => {
  const f = fake()
  const m = new Microphone(f.env, memoryStore())
  await m.listen()
  const log = events(m)
  const node = FakeWorklet.made.at(-1)!
  node.say({ rms: 0.2, t: 1 })
  node.say({ rms: 0.4, t: 1.1 })
  assert.equal(m.level, 0.4)
  assert.ok(Math.abs(m.levels[0] - 0.2) < 1e-6 && Math.abs(m.levels[1] - 0.4) < 1e-6, 'the ring holds the readings (float32)')
  assert.equal(m.head, 2)
  node.say({ rms: 0.5, speech: true, t: 1.2 })
  assert.equal(m.phase, 'speech')
  assert.equal(m.word(), 'Hearing you')
  node.say({ rms: 0.5, speech: true, t: 1.3 })
  node.say({ rms: 0.1, speech: false, t: 2 })
  assert.equal(m.phase, 'listening')
  assert.deepEqual(log, ['speech:true', 'change:speech', 'speech:false', 'change:listening'], 'a repeated boundary is nothing')
  log.length = 0
  m.setSpeaking(true)
  assert.deepEqual(node.port.sent.at(-1), { speaking: true }, 'the detector is told')
  assert.equal(m.word(), 'Speaking')
  node.say({ rms: 0.6, speech: true, t: 3 })
  assert.deepEqual(log, ['speech:true', 'barge', 'change:speech'])
  m.newLine()
  assert.deepEqual(node.port.sent.at(-1), { line: true }, 'a line that cuts the one still playing: the detector learns afresh')
  m.setSpeaking(false)
  m.setSpeaking(false)
  assert.equal(node.port.sent.filter((x) => (x as { speaking?: boolean }).speaking === false).length, 2, 'told once per change (the first was the open)')
  const sent = node.port.sent.length
  m.newLine()
  assert.equal(node.port.sent.length, sent, 'nothing while she is quiet')
  node.say({ rms: 2, t: 4 })
  assert.equal(m.level, 1, 'the meter is clamped')
  node.say({ rms: Number.NaN, t: 4 })
  assert.equal(m.level, 0)
  for (let i = 0; i < LEVELS + 3; i++) node.say({ rms: 0.1, t: 5 })
  assert.equal(m.head, (2 + 4 + 2 + LEVELS + 3) % LEVELS, 'a ring')
})

test('mute releases the device: tracks stopped, the graph torn down, the context closed, the switch off, the pill Muted; the next press opens again', async () => {
  const f = fake()
  const store = memoryStore()
  const m = new Microphone(f.env, store, () => 1000)
  await m.listen()
  const ctx = FakeContext.made.at(-1)!
  const node = FakeWorklet.made.at(-1)!
  node.say({ rms: 0.3, t: 1 })
  const s = m.mute()
  assert.deepEqual([s.phase, m.open, m.path, m.level, m.speech], ['muted', false, 'none', 0, false])
  assert.equal(f.streams[0].track.stopped, 1)
  assert.equal(ctx.closed, 1)
  assert.equal(node.disconnected, 1)
  assert.equal(ctx.source.disconnected, 1)
  assert.equal(node.port.onmessage, null, 'a late message from the old worklet reaches nothing')
  assert.deepEqual(loadVoiceSettings(store), { on: false, kept: true })
  assert.equal(m.opensAtBoot(), false, 'muted: the next visit starts off, though the line opens a first visit')
  assert.equal(new Microphone(f.env, store).opensAtBoot(), false, 'and a page loaded afterwards reads the mute')
  assert.equal(m.word(), 'Muted')
  await m.listen()
  assert.equal(m.phase, 'listening')
  assert.equal(f.streams.length, 2, 'a fresh stream')
  assert.equal(FakeContext.made.at(-1) !== ctx, true, 'a fresh context')
})

test('toggle: open when closed, mute when open, blocked asked again; two presses within the debounce are one', async () => {
  const f = fake()
  let now = 0
  const m = new Microphone(f.env, memoryStore(), () => now)
  await m.toggle()
  assert.equal(m.phase, 'listening')
  now += 50
  assert.equal((m.toggle() as MicState).phase, 'listening', 'the double-fire of a touch is one press')
  now += 500
  assert.equal((m.toggle() as MicState).phase, 'muted')
  now += 500
  await m.toggle()
  assert.equal(m.phase, 'listening')
})

test('a refusal reads in the browser\'s own words and the pill offers another press; no media at all is unavailable', async () => {
  const kept = memoryStore()
  const refused = new Microphone(fake({ media: 'refuse' }).env, kept)
  assert.equal(refused.opensAtBoot(), true, 'a first visit: the line opens it at boot')
  const s = await refused.listen()
  assert.equal(s.phase, 'blocked')
  assert.match(s.detail, /permission was refused/)
  assert.equal(tapMeans(refused.phase), 'open')
  assert.match(refused.label(), /^Microphone: blocked \(microphone permission was refused/)
  assert.deepEqual(loadVoiceSettings(kept), { on: false, kept: true }, 'the visitor\'s no is kept like a mute')
  assert.equal(new Microphone(fake().env, kept).opensAtBoot(), false, 'so the next visit does not ask again at boot')
  const dry = memoryStore()
  const gone = await new Microphone(fake({ media: 'nodevice' }).env, dry).listen()
  assert.deepEqual([gone.phase, gone.detail], ['unavailable', 'no microphone found'])
  const none = await new Microphone(fake({ media: 'missing' }).env, dry).listen()
  assert.equal(none.phase, 'unavailable')
  assert.match(none.detail, /secure page/)
  assert.equal(dry.map.size, 0, 'no device, or no secure page, is not the visitor\'s choice: nothing kept')
  assert.deepEqual(refusal({ name: 'NotReadableError' }), ['error', 'the microphone is in use by another program'])
  assert.deepEqual(refusal({ name: 'SecurityError' })[0], 'unavailable')
  assert.deepEqual(refusal({ name: 'OverconstrainedError' })[0], 'error')
  assert.deepEqual(refusal(new Error('boom')), ['error', 'the microphone could not be opened: boom'])
  assert.deepEqual(refusal('odd')[0], 'error')
})

test('the detector\'s frame follows the context\'s rate (96 kHz: 1024 samples, as long as 512 at 48 kHz) in the worklet and the poll; the poll feeds the samples since the last one by the clock, or the latest frame with no clock', async () => {
  // The sixth review's case: at 96 kHz a 512-sample frame is 5.3 ms, so every time in VAD (the 1.5 s learning, the
  // 32 ms knock) was half as long.
  const w = fake({ rate: 96_000 })
  const wm = new Microphone(w.env, memoryStore())
  await wm.listen()
  assert.equal(wm.path, 'worklet')
  assert.equal((FakeWorklet.made.at(-1)!.options as { frame: number }).frame, 1024, 'the worklet gets the frame for 96 kHz')
  assert.equal((FakeWorklet.made.at(-1)!.options as { rate: number }).rate, 96_000, 'and the rate, which the hiss test reads its band by')
  assert.equal((FakeWorklet.made.at(-1)!.options as { onsetFrames: number }).onsetFrames, VAD.onsetFrames, 'and the rest of the tuning')
  wm.mute()
  const p = fake({ worklet: 'refuse', rate: 96_000 })
  const pm = new Microphone(p.env, memoryStore())
  await pm.listen()
  const pc = FakeContext.made.at(-1)!
  assert.deepEqual([pm.path, pc.analyser.fftSize], ['page', 1024 * 8])
  // A voice at 96 kHz, polled with the clock 2.5 frames on each time: an onset of four frames takes two polls.
  const n = 1024 * 8, voice = new Float32Array(n)
  for (let i = 0; i < n; i++) { let v = 0; for (let h = 1; h <= 8; h++) v += Math.sin((2 * Math.PI * 140 * h * i) / 96_000 + h) / h; voice[i] = v * 0.05 }
  pc.analyser.samples = voice
  const fed: number[] = []
  const feed = pm.feed.bind(pm)
  pm.feed = (x: Float32Array) => { fed.push(x.length); feed(x) }
  for (let i = 0; i < 2; i++) { pc.currentTime = (pc.currentTime ?? 0) + (2.5 * 1024) / 96_000; p.tick() }
  assert.deepEqual(fed, [2560, 2560], 'the samples since the last poll')
  assert.equal(pm.phase, 'speech', 'five frames of 1024: past the onset')
  pc.currentTime = (pc.currentTime ?? 0) + 60
  p.tick()
  assert.equal(fed.at(-1), n, 'a poll a minute late feeds what the analyser holds')
  pm.mute()
  // A context with no clock to read: the latest frame, once a poll.
  const q = fake({ worklet: 'refuse', clock: false })
  const qm = new Microphone(q.env, memoryStore())
  await qm.listen()
  const sizes: number[] = []
  const qfeed = qm.feed.bind(qm)
  qm.feed = (x: Float32Array) => { sizes.push(x.length); qfeed(x) }
  q.tick()
  q.tick()
  assert.deepEqual(sizes, [VAD.frame, VAD.frame])
  qm.mute()
  assert.equal(new VadCore({ ...VAD, frame: 1024 }).frame, 1024)
})

test('without a worklet the page polls an analyser through the same detector; without Web Audio the device is open with no meter', async () => {
  const f = fake({ worklet: 'refuse' })
  const m = new Microphone(f.env, memoryStore())
  await m.listen()
  assert.deepEqual([m.phase, m.path], ['listening', 'page'])
  const ctx = FakeContext.made.at(-1)!
  assert.equal(ctx.analyser.fftSize, VAD.frame * 8, 'room for eight frames')
  assert.equal(ctx.source.connected.at(-1), ctx.analyser)
  assert.equal(f.timers.size, 1, 'one poll')
  // A voice through the poll: a 140 Hz harmonic signal, loud enough; each poll the clock has moved one frame on.
  const voice = (n: number, rate: number): Float32Array => {
    const out = new Float32Array(n)
    for (let i = 0; i < n; i++) { let v = 0; for (let h = 1; h <= 8; h++) v += Math.sin((2 * Math.PI * 140 * h * i) / rate + h) / h; out[i] = v * 0.05 }
    return out
  }
  const frame = voice(VAD.frame, 48_000)
  const log = events(m)
  ctx.analyser.samples = voice(VAD.frame * 8, 48_000)
  f.tick()
  assert.equal(m.phase, 'listening', 'the clock has not moved: nothing new to feed')
  for (let i = 0; i < VAD.onsetFrames; i++) { ctx.currentTime = (ctx.currentTime ?? 0) + VAD.frame / 48_000; f.tick() }
  assert.equal(m.phase, 'speech', 'one frame a poll: speech after the onset frames')
  assert.ok(m.level > 0.01)
  assert.deepEqual(log, ['speech:true', 'change:speech'])
  m.mute()
  assert.equal(f.timers.size, 0, 'the poll stops with the device')
  const g = fake({ worklet: 'none', workletNode: false })
  const n = new Microphone(g.env, memoryStore())
  await n.listen()
  assert.equal(n.path, 'page', 'no AudioWorkletNode constructor: the page path too')
  const h = fake({ context: false })
  const o = new Microphone(h.env, memoryStore())
  const s = await o.listen()
  assert.deepEqual([s.phase, o.path], ['listening', 'none'])
  assert.match(s.detail, /no Web Audio/)
  o.feed(frame)
  assert.equal(o.phase, 'listening', 'no detector, no speech state')
})

test('an open() overtaken by a mute() leaves nothing open; the device unplugged reads as an error; close and dispose keep the switch', async () => {
  const gate: { release: ((s: StreamLike) => void) | null } = { release: null }
  const stream = new FakeStream()
  const f = fake()
  f.env.media = { getUserMedia: () => new Promise<StreamLike>((resolve) => { gate.release = resolve }) }
  const store = memoryStore()
  const m = new Microphone(f.env, store)
  const p = m.listen()
  assert.equal(m.phase, 'opening')
  m.mute()
  gate.release!(stream)
  const s = await p
  assert.equal(s.phase, 'muted')
  assert.equal(stream.track.stopped, 1, 'the late stream is stopped at once')
  assert.equal(m.open, false)
  // Unplugged.
  const g = fake()
  const n = new Microphone(g.env, store)
  await n.listen()
  g.streams[0].track.unplug()
  assert.equal(n.phase, 'error')
  assert.match(n.state.detail, /went away/)
  assert.equal(FakeContext.made.at(-1)!.closed, 1)
  // Close (the city going away, a halt), then dispose (the shell unmounting).
  const h = fake()
  const o = new Microphone(h.env, store)
  await o.listen()
  assert.deepEqual(loadVoiceSettings(store), { on: true, kept: true })
  assert.equal(o.close().phase, 'off')
  assert.deepEqual([o.phase, h.streams[0].track.stopped, o.open], ['off', 1, false])
  assert.deepEqual(loadVoiceSettings(store), { on: true, kept: true }, 'the city going away is not the visitor muting')
  assert.equal(o.opensAtBoot(), true)
  assert.equal(o.close().phase, 'off', 'closed twice: nothing more')
  await o.listen()
  assert.equal(o.phase, 'listening', 'and it opens again')
  o.dispose()
  assert.deepEqual([o.phase, h.streams[1].track.stopped], ['off', 1])
  assert.equal((await o.listen()).phase, 'off', 'disposed: nothing opens')
  o.mute()
  assert.equal(o.phase, 'muted', 'but a mute still records the choice')
})

test('resume wakes a context the browser started asleep; the console lines say the phase, the pill, the detector, the boot rule and the words', async () => {
  const f = fake()
  const m = new Microphone(f.env, memoryStore())
  m.resume()
  await m.listen()
  const ctx = FakeContext.made.at(-1)!
  ctx.state = 'suspended'
  m.resume()
  assert.equal(ctx.resumed, 1)
  m.resume()
  assert.equal(ctx.resumed, 1, 'running: nothing to do')
  const lines = voiceStatus(m, false, 'on-device recognition: none in this browser')
  assert.equal(lines.length, 5)
  assert.match(lines[0], /^mic {7}listening/)
  assert.match(lines[1], /^pill {6}Listening/)
  assert.match(lines[2], /^detector {2}audio worklet · the room/)
  assert.match(lines[3], /^boot {6}opens at boot {2}\(kept switch on; the default open\)/)
  assert.match(lines[4], /^words {5}on-device recognition: none/)
  m.mute()
  assert.match(voiceStatus(m, true, '')[1], /^pill {6}Muted/)
  assert.match(voiceStatus(m, true, '')[3], /off until pressed {2}\(kept switch muted; the default open\)/)
  assert.match(voiceStatus(new Microphone(fake().env, memoryStore()), false, '')[3], /^boot {6}opens at boot {2}\(kept switch none; the default open\)/, 'a first visit')
})

test('hear: no utterance leaves until the page asks; the worklet is told, a sentence it posts is handed on once at 16 kHz, and nothing after a mute or a hear(false)', async () => {
  FakeWorklet.made.length = 0
  const f = fake()
  const m = new Microphone(f.env, memoryStore())
  const got: MicUtterance[] = []
  m.addEventListener('utterance', (e) => got.push((e as CustomEvent<MicUtterance>).detail))
  await m.listen()
  const node = FakeWorklet.made.at(-1)!
  assert.equal(m.hearing, false)
  assert.ok(!node.port.sent.some((x) => 'hear' in (x as object)), 'opened without asking: the worklet keeps nothing')
  const samples = new Float32Array(16_000).fill(0.1)
  node.say({ rms: 0.1, t: 1, utterance: samples, cut: false })
  assert.equal(got.length, 0, 'not asked: an utterance that came anyway is dropped')
  m.hear(true)
  m.hear(true)
  assert.deepEqual(node.port.sent.filter((x) => 'hear' in (x as object)), [{ hear: true }], 'told once')
  const head = m.head
  node.say({ rms: 0.1, t: 2, utterance: samples, cut: true })
  assert.deepEqual([got.length, got[0].samples, got[0].rate, got[0].cut], [1, samples, UTTERANCE.rate, true])
  assert.equal(m.head, head, 'an utterance is not a level reading')
  node.say({ rms: 0.1, t: 2, utterance: new Float32Array(0) })
  assert.equal(got.length, 1, 'an empty one is nothing')
  m.hear(false)
  assert.deepEqual(node.port.sent.at(-1), { hear: false })
  node.say({ rms: 0.1, t: 3, utterance: samples })
  assert.equal(got.length, 1)
  // Asked before the device opened: the next worklet is told as it starts.
  m.hear(true)
  m.mute()
  node.say({ rms: 0.1, t: 4, utterance: samples })
  assert.equal(got.length, 1, 'muted: nothing is handed on')
  await m.listen()
  const next = FakeWorklet.made.at(-1)!
  assert.notEqual(next, node)
  assert.deepEqual(next.port.sent.filter((x) => 'hear' in (x as object)), [{ hear: true }])
  next.say({ rms: 0.1, t: 5, utterance: samples })
  assert.equal(got.length, 2)
})

test('hear on the page path: the polled samples go through the tap with the detector\'s word, and a spoken sentence comes out once, 16 kHz, with its lead', async () => {
  const f = fake({ worklet: 'none' })
  const m = new Microphone(f.env, memoryStore())
  const got: MicUtterance[] = []
  m.addEventListener('utterance', (e) => got.push((e as CustomEvent<MicUtterance>).detail))
  await m.listen()
  assert.equal(m.path, 'page')
  const rate = 48_000
  const room = (n: number, seed: number): Float32Array => { const out = new Float32Array(n); let s = seed; for (let i = 0; i < n; i++) { s = (s * 1664525 + 1013904223) >>> 0; out[i] = (s / 0xffffffff - 0.5) * 0.006 } return out }
  const voice = (n: number): Float32Array => { const out = room(n, 5); for (let i = 0; i < n; i++) { let v = 0; for (let h = 1; h <= 8; h++) v += Math.sin((2 * Math.PI * 140 * h * i) / rate + h) / h; out[i] += v * 0.05 } return out }
  const play = (x: Float32Array): void => { for (let i = 0; i + VAD.frame <= x.length; i += VAD.frame) m.feed(x.subarray(i, i + VAD.frame)) }
  play(room(rate, 1))
  play(voice(rate))
  play(room(rate * 2, 2))
  assert.equal(got.length, 0, 'not asked: nothing kept')
  m.hear(true)
  play(room(rate, 3))
  play(voice(rate))
  play(room(rate * 2, 4))
  assert.equal(got.length, 1)
  const secs = got[0].samples.length / UTTERANCE.rate
  assert.ok(secs > 1.2 && secs < 2.4, `${secs.toFixed(2)} s`)
  assert.equal(got[0].cut, false)
  m.hear(false)
  play(voice(rate))
  play(room(rate * 2, 6))
  assert.equal(got.length, 1, 'told to stop')
})

test('Mic silent and No sound yet: an open device that sends no level at all, or whose track the system holds muted, is silent; one that has sent only zeros since it opened is a hint, No sound yet; one sound clears that for good (zeros after it are a noise gate); a graph that could not be built is said, not a healthy Listening', async () => {
  FakeWorklet.made.length = 0
  let now = 1_000
  const f = fake()
  const m = new Microphone(f.env, memoryStore(), () => now)
  assert.equal(m.silent, false, 'closed: not silent')
  await m.listen()
  const node = FakeWorklet.made.at(-1)!
  assert.equal(m.silent, false, 'just opened')
  now += SILENT_MS - 1
  node.say({ rms: 0, t: 1 })
  assert.equal(m.silent, false)
  now += 1
  node.say({ rms: 0, t: 1 })
  // Four seconds of exact zeros since it opened: the wrong input, or a gate that opens at the first word. A hint.
  assert.equal(m.silent, false, 'zeros arriving are levels: not the failure')
  assert.equal(m.hushed, true, 'four seconds of nothing at all since it opened')
  assert.equal(m.word(), HUSHED_WORD)
  assert.equal(m.label(), `Microphone: no sound yet (${HUSHED_DETAIL}). Press to mute. Key V.`)
  assert.match(voiceStatus(m, false, 'x').join('\n'), /No sound yet · nothing has arrived since the microphone opened/)
  node.say({ rms: 0.0004, t: 2 })
  assert.equal(m.hushed, false, 'a real microphone\'s own noise is sound')
  assert.equal(m.word(), 'Listening')
  // It has sounded: exact zeros between words are a noise gate, not a dead device, however long they last.
  for (let i = 0; i < 20; i++) { now += 1_000; node.say({ rms: 0, t: 3 + i }) }
  assert.equal(m.silent || m.hushed, false, 'a gate\'s zeros after a sound never read silent')
  // No level at all (a context the system put to sleep sends none): silent after SILENT_MS, cleared by the next level.
  now += SILENT_MS
  assert.equal(m.silent, true, 'nothing arriving at all')
  assert.equal(m.word(), SILENT_WORD)
  assert.equal(m.label(), `Microphone: silent (${SILENT_DETAIL}). Press to mute. Key V.`)
  assert.match(voiceStatus(m, false, 'x').join('\n'), /Mic silent · no sound is arriving/)
  assert.equal(m.hushed, false, 'silent wins over the hint')
  node.say({ rms: 0, t: 30 })
  assert.equal(m.silent, false, 'levels arriving again')
  // The system's own mute: at once, and gone when it lets go (the count starts again from there).
  const track = f.streams[0].track
  track.hold(true)
  assert.equal(m.silent, true)
  now += SILENT_MS * 2
  track.hold(false)
  assert.equal(m.silent, false, 'the count starts again when the sound comes back')
  now += SILENT_MS
  node.say({ rms: 0, t: 40 })
  assert.equal(m.hushed, true, 'given back, and still nothing: the hint again')
  m.mute()
  assert.equal(m.silent, false, 'muted by the visitor is Muted, not silent')
  // No Web Audio at all: nothing to judge by.
  const g = fake({ context: false })
  const n = new Microphone(g.env, memoryStore(), () => now)
  await n.listen()
  now += SILENT_MS * 3
  assert.equal(n.silent, false)
  // Web Audio that refuses this device (Firefox does, for a context at another rate than the capture's).
  const h = fake()
  h.env.Context = class extends FakeContext { constructor() { super('ok') } override createMediaStreamSource(): NodeLike { throw new Error('different sample-rate') } }
  const o = new Microphone(h.env, memoryStore(), () => now)
  const s = await o.listen()
  assert.deepEqual([s.phase, o.path, o.silent], ['listening', 'none', true])
  assert.match(s.detail, /could not read the microphone \(different sample-rate\)/)
  assert.equal(o.word(), SILENT_WORD)
  assert.match(o.label(), /: silent \(the page could not read the microphone/)
})

// ---- In an app ----------------------------------------------------------------------------------------------------

/** Every app place, and the one browser. */
const APPS: readonly MicPlace[] = ['windows', 'mac', 'linux', 'android', 'ios', 'app']

test('the place: a browser, or an app on the system its user agent names (each shell\'s own web view), from the Tauri globals and platformOf', () => {
  assert.equal(micPlace(false, 'windows'), 'browser', 'no app: a browser, whatever the system')
  for (const os of ['windows', 'mac', 'linux', 'android', 'ios']) assert.equal(micPlace(true, os), os)
  assert.equal(micPlace(true, 'chromeos'), 'app', 'a system none of the words name')
  assert.equal(micPlace(true, 'other'), 'app')
  // The user agents the shells' web views send (WebView2, WKWebView, WebKitGTK, the Android System WebView), as
  // bootFailure.ts reads them.
  const os = (ua: string, touch = 0) => micPlace(true, platformOf(ua, touch).os)
  assert.equal(os('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0'), 'windows')
  assert.equal(os('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)'), 'mac')
  assert.equal(os('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/605.1.15 (KHTML, like Gecko)'), 'linux')
  assert.equal(os('Mozilla/5.0 (Linux; Android 15; Pixel 9; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36'), 'android')
  assert.equal(os('Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148'), 'ios')
  assert.equal(new Microphone(fake().env, memoryStore()).place, 'browser', 'a microphone told nothing is a browser\'s')
  assert.equal(new Microphone(fake().env, memoryStore(), undefined, 'mac').place, 'mac')
  // The app's name as the systems list it is the shell's product name.
  const conf = JSON.parse(readFileSync(new URL('../../src-tauri/tauri.conf.json', import.meta.url), 'utf8')) as { productName: string }
  assert.equal(APP_LISTED_AS, conf.productName)
})

test('in an app the first launch opens it as a browser\'s first visit does (MIC_OPEN_IN_APPS true); a mute or a refusal is kept, so the next launch waits for a press; a press opens it and keeps the switch', async () => {
  assert.equal(MIC_OPEN_IN_APPS, true)
  assert.equal(micDefault('browser'), MIC_OPEN_BY_DEFAULT)
  for (const place of APPS) {
    assert.equal(micDefault(place), true, place)
    assert.equal(new Microphone(fake().env, memoryStore(), undefined, place).opensAtBoot(), true, `${place}: a first launch opens it`)
  }
  assert.equal(new Microphone(fake().env, memoryStore()).opensAtBoot(), true, 'a browser\'s first visit opens it, as before')
  // The first launch opens it with no press; a press then mutes it and keeps the switch, so the next launch waits.
  const store = memoryStore()
  let now = 0
  const f = fake()
  const first = new Microphone(f.env, store, () => now, 'windows')
  assert.equal(first.opensAtBoot(), true)
  assert.equal((await first.listen()).phase, 'listening')
  assert.equal(f.asked.length, 1, 'the device asked for once, at the start')
  now += 500
  first.toggle()
  assert.equal(first.phase, 'muted')
  assert.deepEqual(loadVoiceSettings(store), { on: false, kept: true })
  assert.equal(new Microphone(fake().env, store, undefined, 'windows').opensAtBoot(), false, 'muted: the next launch waits for a press')
  // A press opens it again and keeps the switch on: the launch after opens it at the start.
  now += 500
  await first.toggle()
  assert.equal(first.phase, 'listening')
  assert.deepEqual(loadVoiceSettings(store), { on: true, kept: true })
  assert.equal(new Microphone(fake().env, store, undefined, 'windows').opensAtBoot(), true, 'left on: the next launch opens it')
  // A refusal by the system at the first launch is kept like a mute, as a browser's no is.
  const refused = memoryStore()
  const r = new Microphone(fake({ media: 'refuse' }).env, refused, undefined, 'mac')
  assert.equal(r.opensAtBoot(), true, 'a first launch asks')
  assert.equal((await r.listen()).phase, 'blocked')
  assert.deepEqual(loadVoiceSettings(refused), { on: false, kept: true })
  assert.equal(new Microphone(fake().env, refused, undefined, 'mac').opensAtBoot(), false, 'refused: the next launch waits for a press')
  // The console's lines say which line decides.
  const lines = voiceStatus(new Microphone(fake().env, memoryStore(), undefined, 'linux'), false, '')
  assert.match(lines[3], /^boot {6}opens at boot {2}\(kept switch none; the app's default open\)$/)
  assert.match(voiceStatus(new Microphone(fake().env, memoryStore()), false, '')[3], /\(kept switch none; the default open\)$/)
})

const RECOGNITION_TEST = 'the console\'s line for a recogniser of the browser\'s own is the browser\'s in a browser, '
  + 'as it was, and the system web view\'s in an app'
test(RECOGNITION_TEST, () => {
  assert.deepEqual(recognitionWords('browser'), {
    none: "the browser's on-device recognition: none in this browser "
      + "(the page's own reads where its speech pack is served)",
    available: "the browser's on-device recognition: available "
      + "(the page's own reads first; recruit listen asks for the browser's)",
    listening: 'the browser\'s on-device recognition listening (recruitment.ts): '
      + 'a skill asked for, or "Sloane, ..." for a goal',
  })
  assert.equal(recognitionWords('linux').none, "the system web view's on-device recognition: none in this app "
    + "(the page's own reads where the app carries its speech pack)")
  for (const place of APPS) {
    const w = recognitionWords(place)
    assert.deepEqual(w, recognitionWords('app'), `${place}: one wording for every app`)
    for (const [k, v] of Object.entries(w)) {
      assert.doesNotMatch(v, /browser|served/i, `${place}.${k}: ${v}`)
      assert.doesNotMatch(v, /Chrome|Edge|WebView2|WebKit|Safari|Google|Microsoft|Apple/,
        `${place}.${k}: no other company's names`)
    }
  }
  // The console's status line takes it as the microphone's place gives it (App.tsx, the mic bridge).
  const app = new Microphone(fake().env, memoryStore(), undefined, 'windows')
  assert.match(voiceStatus(app, false, recognitionWords(app.place).none)[4],
    /^words {5}the system web view's on-device recognition: none in this app/)
})

test('in an app a refusal, a missing microphone or none at all name the app and the system\'s settings, never the browser; a browser\'s words are as they were', async () => {
  // The browser's, unchanged.
  assert.deepEqual(micWords('browser'), {
    opening: 'waiting for the microphone (the browser may ask for permission)',
    none: 'this browser has no microphone access (a secure page, https or localhost, is needed)',
    blocked: 'microphone permission was refused; allow it in the browser and press the pill again',
    absent: 'no microphone found',
    insecure: 'this page may not use the microphone (a secure page, https or localhost, is needed)',
    silent: SILENT_DETAIL,
    hushed: HUSHED_DETAIL,
  })
  assert.deepEqual(refusal({ name: 'NotAllowedError' }), ['blocked', micWords('browser').blocked], 'the browser is the default place')
  // Each system's settings, by their own names; the app by the name they list it under.
  assert.equal(micWords('windows').blocked, 'microphone permission was refused; allow microphone access for desktop apps, Crimson Noir Agent City among them, in Settings > Privacy & security > Microphone, then press the pill again')
  assert.equal(micWords('mac').blocked, 'microphone permission was refused; allow Crimson Noir Agent City in System Settings > Privacy & Security > Microphone, then press the pill again')
  assert.equal(micWords('android').blocked, 'microphone permission was refused; allow it in the system settings, under Apps > Crimson Noir Agent City > Permissions, then press the pill again')
  assert.equal(micWords('linux').blocked, 'microphone permission was refused; check the desktop\'s sound settings for Crimson Noir Agent City, then press the pill again')
  assert.equal(micWords('ios').blocked, 'microphone permission was refused; allow Crimson Noir Agent City in Settings > Privacy & Security > Microphone, then press the pill again')
  assert.equal(micWords('app').blocked, 'microphone permission was refused; allow Crimson Noir Agent City in the system settings, then press the pill again')
  assert.equal(micWords('linux').none, 'this app\'s system web view offers no microphone')
  assert.equal(micWords('mac').absent, 'no microphone found for Crimson Noir Agent City; connect one, or check System Settings > Privacy & Security > Microphone')
  for (const place of APPS) {
    const w = micWords(place)
    for (const [k, v] of Object.entries(w)) assert.doesNotMatch(v, /browser|https|localhost|secure page/i, `${place}.${k}: ${v}`)
    assert.ok(w.blocked.includes(APP_LISTED_AS) && w.absent.includes(APP_LISTED_AS), `${place}: names the app`)
    assert.match(w.blocked, /settings|Settings/, `${place}: names the system's settings`)
    assert.match(w.blocked, /, then press the pill again$/, `${place}: and what to do after`)
    assert.doesNotMatch(Object.values(w).join(' '), /Chrome|Edge|WebView2|WebKit|Safari|Google|Microsoft|Apple/, `${place}: no other company's names`)
    assert.deepEqual(refusal({ name: 'NotAllowedError' }, place), ['blocked', w.blocked])
    assert.deepEqual(refusal({ name: 'NotFoundError' }, place), ['unavailable', w.absent])
    assert.deepEqual(refusal({ name: 'SecurityError' }, place), ['unavailable', w.insecure])
    assert.deepEqual(refusal({ name: 'NotReadableError' }, place), ['error', 'the microphone is in use by another program'])
  }
  // Through the microphone itself: the opening line, a refusal and its pill, no access at all, no device.
  const m = new Microphone(fake({ media: 'refuse' }).env, memoryStore(), undefined, 'mac')
  const p = m.listen()
  assert.deepEqual(m.state, { phase: 'opening', detail: 'waiting for the microphone (the system may ask for permission)' })
  const s = await p
  assert.deepEqual(s, { phase: 'blocked', detail: micWords('mac').blocked })
  assert.equal(m.label(), `Microphone: blocked (${micWords('mac').blocked}). Press to listen. Key V.`)
  const dry = memoryStore()
  const none = await new Microphone(fake({ media: 'missing' }).env, dry, undefined, 'linux').listen()
  assert.deepEqual(none, { phase: 'unavailable', detail: 'this app\'s system web view offers no microphone' })
  const gone = await new Microphone(fake({ media: 'nodevice' }).env, dry, undefined, 'android').listen()
  assert.deepEqual(gone, { phase: 'unavailable', detail: micWords('android').absent })
  assert.equal(dry.map.size, 0, 'no access, or no device, is not the player\'s choice: nothing kept')
  // An open device that sends nothing: the system, not a browser.
  const quiet = new Microphone(fake().env, memoryStore(), undefined, 'windows')
  assert.equal(quiet.silentDetail, micWords('windows').silent)
  assert.equal(quiet.hushedDetail, micWords('windows').hushed)
  assert.doesNotMatch(quiet.silentDetail + quiet.hushedDetail, /browser/)
  assert.equal(new Microphone(fake().env, memoryStore()).hushedDetail, HUSHED_DETAIL, 'a browser\'s as before')
})

test('echoOff: true only while open and the track says its echo canceller is off; with no word from the track, only when Android\'s set was asked; false when closed', async () => {
  // Every shape a track's settings can take, with each set of constraints: the track's boolean wins; anything else is
  // no word, and then the set asked for decides.
  const shapes: [string, TrackLike['getSettings'] | undefined, boolean | null][] = [
    ['no getSettings', undefined, null],
    ['echo cancellation off', () => ({ echoCancellation: false }), true],
    ['echo cancellation on', () => ({ echoCancellation: true }), false],
    ['the field missing', () => ({}), null],
    ['a word instead of a boolean ("remote-only")', () => ({ echoCancellation: 'remote-only' }), null],
    ['a word instead of a boolean ("all")', () => ({ echoCancellation: 'all' }), null],
    ['a number', () => ({ echoCancellation: 0 }), null],
    ['null settings', () => null, null],
    ['undefined settings', () => undefined, null],
    ['a getSettings that throws', () => { throw new Error('gone') }, null],
  ]
  for (const asked of [MIC_CONSTRAINTS, MIC_CONSTRAINTS_ANDROID]) {
    const android = asked === MIC_CONSTRAINTS_ANDROID
    for (const [name, getSettings, word] of shapes) {
      const expected = word === null ? android : word
      const track = { enabled: true, stop() {}, ...(getSettings ? { getSettings } : {}) } as TrackLike
      assert.equal(echoOffOf(track, asked), expected, `${name}, ${android ? 'Android\'s set' : 'the usual set'}`)
      // Through a microphone: closed it is false whatever the track would say; open it is the same answer; closed again false.
      const f = fake()
      const m = new Microphone(f.env, memoryStore(), undefined, android ? 'android' : 'browser', asked)
      assert.equal(m.echoOff, false, `${name}: false before it opens`)
      const opening = m.listen()
      assert.equal(m.phase, 'opening')
      assert.equal(m.echoOff, false, `${name}: false while it opens`)
      await opening
      if (getSettings) Object.assign(f.streams[0].track, { getSettings })
      assert.equal(m.echoOff, expected, `${name}, ${android ? 'Android\'s set' : 'the usual set'}: open`)
      m.mute()
      assert.equal(m.echoOff, false, `${name}: false once muted`)
      await m.listen()
      if (getSettings) Object.assign(f.streams[1].track, { getSettings })
      assert.equal(m.echoOff, expected, `${name}: the same on the next opening`)
      m.close()
      assert.equal(m.echoOff, false, `${name}: false once closed`)
    }
  }
  // No track at all: the set asked for. Gone from under the page (unplugged): false.
  assert.equal(echoOffOf(null, MIC_CONSTRAINTS_ANDROID), true)
  assert.equal(echoOffOf(undefined, MIC_CONSTRAINTS), false)
  const f = fake()
  const m = new Microphone(f.env, memoryStore(), undefined, 'android', MIC_CONSTRAINTS_ANDROID)
  await m.listen()
  assert.equal(m.echoOff, true)
  f.streams[0].track.unplug()
  assert.equal(m.phase, 'error')
  assert.equal(m.echoOff, false, 'a device that went away hears nothing')
  // Read when asked: a track whose word changes is followed, and asking changes nothing (no device asked again).
  await m.listen()
  const t = f.streams[1].track as FakeTrack & { getSettings?: () => { echoCancellation: boolean } }
  t.getSettings = () => ({ echoCancellation: true })
  assert.equal(m.echoOff, false)
  t.getSettings = () => ({ echoCancellation: false })
  assert.equal(m.echoOff, true)
  assert.equal(f.asked.length, 2, 'reading it opens nothing')
  // A microphone open with no Web Audio at all still says what its track says.
  const bare = fake({ context: false })
  const n = new Microphone(bare.env, memoryStore(), undefined, 'browser', MIC_CONSTRAINTS)
  await n.listen()
  Object.assign(bare.streams[0].track, { getSettings: () => ({ echoCancellation: false }) })
  assert.deepEqual([n.path, n.echoOff], ['none', true])
})
