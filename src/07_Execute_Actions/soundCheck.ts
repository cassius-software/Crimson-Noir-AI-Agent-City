// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? A device can run the city's sound (audio.ts: the context's clock moves, the meter reads a
 * level) and still give its owner nothing to hear: a phone that plays the page's sound as a call, a site whose sound
 * is switched off in the browser, an output that went to a headset in a drawer. No check made from here can hear a
 * speaker, so the page asks the one who can. This is the sound check (SoundCheckCard.tsx, `?soundcheck`): one short
 * two-note beep played by each way a page has of making sound (a media element, as a video plays; a fresh sound
 * output, as the city plays; the city's own mixer; the city's kind of sound handed to a media element), then the
 * city's two again with the microphone released, each followed by one question, "Did you hear it?". The answers and
 * what the device says of itself become a verdict in plain words and a report to copy or photograph.
 * Here: the beep and its file form, the steps, the verdict, the report, and the three routes that need no city.
 * What breaks if it is removed? A silent device can only be guessed at from outside, as it was twice.
 */

/** The beep: two notes a fifth apart, each faded in and out, loud enough to hear over a street and no louder. */
export const BEEP = Object.freeze({
  /** Seconds, both notes together. */
  seconds: 0.9,
  /** The two notes, Hz: within what a phone's own speaker plays. */
  low: 660,
  high: 990,
  /** Peak, 1 being full level: about -8 dB. */
  level: 0.4,
  /** Seconds of fade at each end of a note: no click. */
  fade: 0.03,
  /** The beep's gain into the city's master: its volume, leveller and limiter then bring it near the others. */
  city: 0.6,
})

/** The beep's samples at `rate`: mono, -BEEP.level..BEEP.level. A rate that is no rate gives 48 kHz. */
export function beepSamples(rate: number): Float32Array {
  const r = Number.isFinite(rate) && rate >= 3000 ? rate : 48000
  const n = Math.round(BEEP.seconds * r)
  const half = n >> 1
  const out = new Float32Array(n)
  const fade = Math.max(1, Math.round(BEEP.fade * r))
  for (let i = 0; i < n; i++) {
    const second = i >= half
    const k = second ? i - half : i
    const len = second ? n - half : half
    const edge = Math.min(1, k / fade, (len - 1 - k) / fade)
    out[i] = Math.sin((2 * Math.PI * (second ? BEEP.high : BEEP.low) * k) / r) * BEEP.level * Math.max(0, edge)
  }
  return out
}

/** `samples` as a sound file a media element plays: 16-bit mono PCM in a WAV container. */
export function wavOf(samples: Float32Array, rate: number): Uint8Array {
  const bytes = new Uint8Array(44 + samples.length * 2)
  const v = new DataView(bytes.buffer)
  const tag = (at: number, word: string): void => { for (let i = 0; i < 4; i++) bytes[at + i] = word.charCodeAt(i) }
  tag(0, 'RIFF')
  v.setUint32(4, 36 + samples.length * 2, true)
  tag(8, 'WAVE')
  tag(12, 'fmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true)
  v.setUint16(22, 1, true)
  v.setUint32(24, rate, true)
  v.setUint32(28, rate * 2, true)
  v.setUint16(32, 2, true)
  v.setUint16(34, 16, true)
  tag(36, 'data')
  v.setUint32(40, samples.length * 2, true)
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]))
    v.setInt16(44 + i * 2, Math.round(s * 32767), true)
  }
  return bytes
}

// ---------------------------------------------------------------- the steps

/** A way of making the beep. */
export type RouteId = 'element' | 'fresh' | 'city' | 'stream'
export type StepId = 'element' | 'fresh' | 'city' | 'stream' | 'freshQuiet' | 'cityQuiet'
/** What was said of a step: heard, not heard, the beep could not be started at all, or the step was not needed. */
export type Answer = 'heard' | 'silent' | 'failed' | 'skipped'
export type Answers = Partial<Record<StepId, Answer>>

export interface Step {
  id: StepId
  route: RouteId
  /** The microphone is released before this step (and the step is left out where it was never open). */
  quiet: boolean
  /** The step's name on the card and in the report. */
  title: string
  /** One line under the name: what this beep is, in plain words. */
  says: string
}

export const STEPS: readonly Step[] = Object.freeze([
  { id: 'element', route: 'element', quiet: false, title: 'The way a video plays', says: 'A sound file, played as any web page plays music or a video.' },
  { id: 'fresh', route: 'fresh', quiet: false, title: 'The way the city plays', says: 'A new sound output of the kind the city uses, with nothing of the city in it.' },
  { id: 'city', route: 'city', quiet: false, title: "The city's own mixer", says: 'Through the city itself: its volume, its mixer and its output.' },
  { id: 'stream', route: 'stream', quiet: false, title: "The city's kind of sound, the video's way", says: "A sound output of the city's kind, handed to a media player to play." },
  { id: 'freshQuiet', route: 'fresh', quiet: true, title: 'The way the city plays, microphone off', says: 'The second beep again, now that the microphone is released.' },
  { id: 'cityQuiet', route: 'city', quiet: true, title: "The city's own mixer, microphone off", says: 'The third beep again, now that the microphone is released.' },
])

/** The steps this device takes: the last two only where the microphone was open when the check began. */
export function stepsFor(micOpen: boolean): readonly Step[] {
  return micOpen ? STEPS : STEPS.filter((s) => !s.quiet)
}

// ---------------------------------------------------------------- the verdict

export type Cause =
  /** The city's own mixer was heard: the device plays the city. */
  | 'heard'
  /** Heard only once the microphone was released. */
  | 'microphone'
  /** A fresh output is heard and the city's own is not: the fault is in the city's mixer. */
  | 'mixer'
  /** Only the media player's ways are heard: the city's kind of output is silent on this device, microphone or not. */
  | 'output'
  /** Nothing at all was heard: the page is silenced as a whole (volume, a site setting, another output). */
  | 'page'
  /** Not every question is answered yet. */
  | 'open'
  /** The answers fit none of the above. */
  | 'unclear'

export interface Verdict {
  cause: Cause
  headline: string
  /** What the one who ran the check can do now. */
  advice: string
}

const said = (a: Answer | undefined): boolean => a === 'heard'

/** What the answers say, once every step the device takes has one (`steps`: stepsFor). */
export function verdictOf(answers: Answers, steps: readonly Step[] = STEPS): Verdict {
  if (steps.some((s) => answers[s.id] === undefined)) {
    return { cause: 'open', headline: 'The check is not finished.', advice: 'Play each beep and say whether you heard it.' }
  }
  const quiet = steps.some((s) => s.quiet)
  if (said(answers.city)) {
    return {
      cause: 'heard',
      headline: 'This device plays the city.',
      advice: 'The beep reached you through the city itself. If the streets are still silent with this card closed, send the report: the fault is then in what the city plays, not in how it reaches you.',
    }
  }
  // The microphone is the cause only where releasing it changed something: the city's own beep, or a fresh output's.
  if (quiet && (said(answers.cityQuiet) || (said(answers.freshQuiet) && !said(answers.fresh)))) {
    return {
      cause: 'microphone',
      headline: 'The open microphone silences the city on this device.',
      advice: said(answers.cityQuiet)
        ? 'With the microphone off the city is heard. Keep it off to hear the city now, and send the report so that both can work together.'
        : 'With the microphone off a new sound output is heard and the city is not until the page is loaded again. Keep the microphone off, load the page again, and send the report.',
    }
  }
  if (said(answers.fresh)) {
    return {
      cause: 'mixer',
      headline: "The device plays sound of the city's kind, and the city's own mixer is silent.",
      advice: 'The fault is in the city. Send the report: it says what state the mixer is in.',
    }
  }
  if (said(answers.element) || said(answers.stream)) {
    return {
      cause: 'output',
      headline: said(answers.stream) ? "The city's kind of sound is heard only when a media player plays it." : 'Only a sound file is heard here.',
      advice: 'The city can be made to play that way on this device. Send the report.',
    }
  }
  if (steps.every((s) => answers[s.id] !== 'heard')) {
    return {
      cause: 'page',
      headline: 'Nothing this page plays is heard on this device.',
      advice: "Not even a plain sound file was heard, so the city is not the cause. Check the media volume, whether a headset or a speaker is connected, and whether this site's sound is switched off in the browser (in Chrome: the lock or tune mark beside the address, then Sound). Then run the check again.",
    }
  }
  return { cause: 'unclear', headline: 'The answers do not fit one cause.', advice: 'Send the report as it is.' }
}

// ---------------------------------------------------------------- the report

/** What the city's sound says of itself (audio.ts Soundscape.probe), or null where the city has not started. */
export interface CityFacts {
  state: string
  context: string
  rate: number
  /** Seconds, or -1 where the browser does not say. */
  baseLatency: number
  outputLatency: number
  time: number
  channels: number
  mostChannels: number
  enabled: boolean
  volume: number
  small: boolean
  speakers: number
  hrtf: boolean
  voices: number
  failure: string
  level: { rms: number; peak: number } | null
}

/** What the microphone says of itself (microphone.ts Microphone.facts). */
export interface MicFacts {
  phase: string
  detail: string
  path: string
  context: string
  /** The page asked the device for its echo canceller. */
  askedEcho: boolean
  tracks: { state: string; muted: boolean; echo: string; noise: string; gain: string }[]
}

export interface SoundFacts {
  /** The published build's word, '' off the web copy. */
  build: string
  version: string
  /** Whether a saved copy's worker serves this page. */
  worker: string
  agent: string
  /** What the browser says of the device beyond the user agent (bootFailure.ts deviceHints), or ''. */
  device: string
  os: string
  adapter: string
  visible: string
  /** Whether the page has had a gesture (navigator.userActivation), or '' where the browser does not say. */
  touched: string
  city: CityFacts | null
  mic: MicFacts
  /** Who reads speech: the page's own recogniser's phase and the browser's recogniser's state. */
  ears: string
  /** The sound outputs and inputs the browser lists, by kind and name ('' where it lists none or gives no names). */
  devices: string
}

/** What a route did when asked to beep: whether it started, and what it saw of itself, for the report. */
export interface Played {
  ok: boolean
  note: string
}

const yes = (b: boolean): string => (b ? 'yes' : 'no')
const dB = (n: number): string => (Number.isFinite(n) ? `${Math.round(n)} dB` : 'nothing')
const ms = (s: number): string => (s >= 0 ? `${Math.round(s * 1000)} ms` : 'not said')

/** The report: one fact a line, plain enough to read on the card and whole enough to act on from a photograph. */
export function reportOf(facts: SoundFacts, steps: readonly Step[], answers: Answers, played: Partial<Record<StepId, Played>>): string[] {
  const lines: string[] = []
  const v = verdictOf(answers, steps)
  lines.push(`Sound check: ${v.cause}`)
  lines.push(`build ${facts.version}${facts.build ? ` ${facts.build}` : ' (not the web copy)'} · saved copy ${facts.worker}`)
  lines.push(`device ${facts.os}${facts.device ? ` · ${facts.device}` : ''}`)
  lines.push(`browser ${facts.agent}`)
  lines.push(`page ${facts.visible}${facts.touched ? ` · touched ${facts.touched}` : ''} · graphics ${facts.adapter || 'not started'}`)
  for (const s of steps) {
    const a = answers[s.id]
    const p = played[s.id]
    lines.push(`${STEPS.indexOf(s) + 1} ${s.id}: ${a ?? 'not asked'}${p ? ` · ${p.note}` : ''}`)
  }
  const c = facts.city
  if (c === null) lines.push('city sound: the city has not started')
  else {
    lines.push(`city sound: ${c.state}${c.context && c.context !== c.state ? ` (output ${c.context})` : ''} · on ${yes(c.enabled)} · volume ${Math.round(c.volume * 100)}`)
    lines.push(`city output: ${c.rate} Hz · ${c.channels} of ${c.mostChannels} channels · ${c.speakers} speakers · ${c.small ? 'small-speaker voicing' : 'full voicing'} · delay ${ms(c.baseLatency)} + ${ms(c.outputLatency)} · clock ${c.time.toFixed(1)} s`)
    lines.push(`city level: ${c.level ? `${dB(c.level.rms)} (peak ${dB(c.level.peak)})` : 'no reading'} · ${c.voices} voices · head placing ${yes(c.hrtf)}`)
    if (c.failure) lines.push(`city sound stopped: ${c.failure}`)
  }
  const m = facts.mic
  lines.push(`microphone: ${m.phase}${m.detail ? ` (${m.detail})` : ''} · reads by ${m.path}${m.context ? ` · its output ${m.context}` : ''} · asked for the echo canceller ${yes(m.askedEcho)}`)
  for (const t of m.tracks) lines.push(`microphone track: ${t.state}${t.muted ? ', held silent' : ''} · echo canceller ${t.echo} · noise ${t.noise} · gain ${t.gain}`)
  lines.push(`speech: ${facts.ears}`)
  if (facts.devices) lines.push(`sound devices: ${facts.devices}`)
  return lines
}

// ---------------------------------------------------------------- the three routes that need no city

/** The browser's objects the routes use, by what is used of them (a test passes its own). */
export interface RouteEnv {
  Context: (new (o?: { latencyHint?: string }) => RouteContext) | null
  /** A media element (new Audio()), or null where there is none. */
  player: (() => PlayerLike) | null
  /** A blob: address for bytes, and its release. */
  address: ((bytes: Uint8Array, type: string) => { url: string; revoke(): void }) | null
  wait(ms: number): Promise<void>
}
export interface PlayerLike {
  src: string
  srcObject: unknown
  volume: number
  muted: boolean
  readonly paused: boolean
  readonly currentTime: number
  readonly error: { code: number; message?: string } | null
  play(): Promise<void>
  pause(): void
}
interface RouteNode { connect(to: unknown): unknown; disconnect(): void }
interface RouteSource extends RouteNode { buffer: unknown; start(at?: number): void }
export interface RouteContext {
  readonly state: string
  readonly sampleRate: number
  readonly currentTime: number
  readonly baseLatency?: number
  readonly outputLatency?: number
  readonly destination: unknown
  createBuffer(channels: number, length: number, rate: number): { getChannelData(c: number): Float32Array }
  createBufferSource(): RouteSource
  createMediaStreamDestination?(): RouteNode & { stream: unknown }
  resume(): Promise<void>
  close(): Promise<void>
}

export function routeEnv(g: object = globalThis): RouteEnv {
  const w = g as {
    AudioContext?: unknown
    webkitAudioContext?: unknown
    Audio?: new () => PlayerLike
    URL?: { createObjectURL?(b: unknown): string; revokeObjectURL?(u: string): void }
    Blob?: new (parts: BlobPart[], o: { type: string }) => unknown
  }
  const C = w.AudioContext ?? w.webkitAudioContext
  const U = w.URL, B = w.Blob, A = w.Audio
  return {
    Context: typeof C === 'function' ? (C as RouteEnv['Context']) : null,
    player: typeof A === 'function' ? () => new A() : null,
    address: typeof B === 'function' && typeof U?.createObjectURL === 'function'
      ? (bytes, type) => {
          const url = U.createObjectURL!(new B([bytes as unknown as BlobPart], { type }))
          return { url, revoke: () => { try { U.revokeObjectURL?.(url) } catch { /* gone with the page */ } } }
        }
      : null,
    wait: (t) => new Promise((resolve) => setTimeout(resolve, t)),
  }
}

const words = (e: unknown): string => (e instanceof Error ? `${e.name}: ${e.message}` : String(e))
/** How long a route waits on the browser (a play() or a resume() that never answers) before it says so. */
const ANSWER_MS = 2500
const TAIL_MS = 250

async function within<T>(p: Promise<T>, env: RouteEnv, late: T): Promise<T> {
  return Promise.race([p, env.wait(ANSWER_MS).then(() => late)])
}

/** The sound file through a media element. Resolves when the beep has had its time. */
export async function playElement(env: RouteEnv = routeEnv()): Promise<Played> {
  if (!env.player || !env.address) return { ok: false, note: 'this browser has no media player for a page' }
  const rate = 48000
  const file = env.address(wavOf(beepSamples(rate), rate), 'audio/wav')
  try {
    const a = env.player()
    a.volume = 1
    a.muted = false
    a.src = file.url
    const answer = await within(a.play().then(() => 'playing', (e) => `refused (${words(e)})`), env, 'no answer')
    if (answer !== 'playing') return { ok: false, note: `media player ${answer}` }
    await env.wait(BEEP.seconds * 1000 + TAIL_MS)
    const at = a.currentTime
    const err = a.error
    a.pause()
    return { ok: err === null && at > 0, note: err ? `media player error ${err.code}` : `media player moved ${at.toFixed(1)} s` }
  } catch (e) {
    return { ok: false, note: `media player failed (${words(e)})` }
  } finally {
    file.revoke()
  }
}

function contextNote(ctx: RouteContext, before: number): string {
  const moved = ctx.currentTime - before
  const base = typeof ctx.baseLatency === 'number' ? ctx.baseLatency : -1
  const out = typeof ctx.outputLatency === 'number' ? ctx.outputLatency : -1
  return `output ${ctx.state} at ${ctx.sampleRate} Hz · clock moved ${moved.toFixed(1)} s · delay ${ms(base)} + ${ms(out)}`
}

/** A fresh output of the city's kind (the same hint the city gives), the beep straight into it. */
export async function playFresh(env: RouteEnv = routeEnv()): Promise<Played> {
  if (!env.Context) return { ok: false, note: 'this browser has no sound output for a page' }
  let ctx: RouteContext | null = null
  try {
    ctx = new env.Context({ latencyHint: 'balanced' })
    if (ctx.state !== 'running') await within(ctx.resume().catch(() => undefined), env, undefined)
    const before = ctx.currentTime
    const samples = beepSamples(ctx.sampleRate)
    const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate)
    buffer.getChannelData(0).set(samples)
    const src = ctx.createBufferSource()
    src.buffer = buffer
    src.connect(ctx.destination)
    src.start()
    await env.wait(BEEP.seconds * 1000 + TAIL_MS)
    const moved = ctx.currentTime - before
    return { ok: ctx.state === 'running' && moved > BEEP.seconds / 2, note: contextNote(ctx, before) }
  } catch (e) {
    return { ok: false, note: `sound output failed (${words(e)})` }
  } finally {
    if (ctx) void ctx.close().catch(() => undefined)
  }
}

/** An output of the city's kind whose sound a media element plays (the context itself plays nothing). */
export async function playStream(env: RouteEnv = routeEnv()): Promise<Played> {
  if (!env.Context || !env.player) return { ok: false, note: 'this browser has no sound output or no media player for a page' }
  let ctx: RouteContext | null = null
  try {
    ctx = new env.Context({ latencyHint: 'playback' })
    if (typeof ctx.createMediaStreamDestination !== 'function') return { ok: false, note: 'this browser cannot hand a sound output to a media player' }
    if (ctx.state !== 'running') await within(ctx.resume().catch(() => undefined), env, undefined)
    const out = ctx.createMediaStreamDestination()
    const a = env.player()
    a.volume = 1
    a.muted = false
    a.srcObject = out.stream
    const answer = await within(a.play().then(() => 'playing', (e) => `refused (${words(e)})`), env, 'no answer')
    if (answer !== 'playing') return { ok: false, note: `media player ${answer}` }
    const before = ctx.currentTime
    const samples = beepSamples(ctx.sampleRate)
    const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate)
    buffer.getChannelData(0).set(samples)
    const src = ctx.createBufferSource()
    src.buffer = buffer
    src.connect(out)
    src.start()
    await env.wait(BEEP.seconds * 1000 + TAIL_MS * 2)
    const moved = ctx.currentTime - before
    a.pause()
    a.srcObject = null
    return { ok: ctx.state === 'running' && moved > BEEP.seconds / 2, note: `media player playing · ${contextNote(ctx, before)}` }
  } catch (e) {
    return { ok: false, note: `handing the sound to a media player failed (${words(e)})` }
  } finally {
    if (ctx) void ctx.close().catch(() => undefined)
  }
}
