// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? A device can run the city's sound (audio.ts: the context's clock moves, the meter reads a
 * level) and still give its owner nothing to hear: a phone whose fast sound output will not open, where the browser
 * plays on into nothing and reports no fault; a phone that plays the page's sound as a call; a site whose sound is
 * switched off in the browser; an output that went to a headset in a drawer. No check made from here can hear a
 * speaker, so the page asks the one who can. This is the sound check (SoundCheckCard.tsx, `?soundcheck`): one short
 * two-note beep played by each way a page has of making sound (a media player, as a video plays; a new sound output of
 * the fast kind; one of the steady kind, which a video's sound takes; the city's own mixer), each followed by one
 * question, "Did you hear it?", and where none of the city's ways was heard and the microphone is open, two more with
 * the microphone released. The answers and what the device says of itself become a verdict in plain words and a
 * report to copy or photograph.
 * Here: the beep and its file form, the steps, the verdict, the report, and the routes that need no city.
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
  /** The beep's gain into the city's mixer: at the volume the city starts with it comes out within 2 dB of the others. */
  city: 0.4,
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
export type RouteId = 'element' | 'quick' | 'steady' | 'city' | 'fresh'
export type StepId = 'element' | 'quick' | 'steady' | 'city' | 'freshQuiet' | 'cityQuiet'
/** What was said of a step: heard, not heard, the beep could not be started at all, or the step was passed over. */
export type Answer = 'heard' | 'silent' | 'failed' | 'skipped'
export type Answers = Partial<Record<StepId, Answer>>

export interface Step {
  id: StepId
  /** 'fresh' is a new output of the kind the city uses. */
  route: RouteId
  /** The microphone is released before this step. */
  quiet: boolean
  /** The step's name on the card and in the report. */
  title: string
  /** One line under the name: what this beep is, in plain words. */
  says: string
}

export const STEPS: readonly Step[] = Object.freeze([
  { id: 'element', route: 'element', quiet: false, title: 'The way a video plays', says: 'A sound file, played as any web page plays music or a video.' },
  { id: 'quick', route: 'quick', quiet: false, title: 'A fast sound output', says: 'A new sound output of the fast kind, the one games and calls use. Nothing of the city is in it.' },
  { id: 'steady', route: 'steady', quiet: false, title: 'A steady sound output', says: "A new sound output of the steady kind, the one a video's sound takes. Nothing of the city is in it." },
  { id: 'city', route: 'city', quiet: false, title: "The city's own mixer", says: 'Through the city itself: its volume, its mixer and its output.' },
  { id: 'freshQuiet', route: 'fresh', quiet: true, title: 'A new sound output, microphone off', says: "A new output of the kind the city uses, now that the microphone is released." },
  { id: 'cityQuiet', route: 'city', quiet: true, title: "The city's own mixer, microphone off", says: 'The city again, now that the microphone is released.' },
])

const heard = (a: Answer | undefined): boolean => a === 'heard'

/**
 * The steps this device takes, given what has been answered so far. Four for everyone: a sound file, a fast output, a
 * steady output, the city. Two more, with the microphone released, only where they can tell anything: the city was
 * not heard, neither was a new output of either kind (one that was heard with the microphone open clears it), and the
 * microphone was open.
 */
export function stepsFor(answers: Answers, micOpen: boolean): readonly Step[] {
  const base = STEPS.filter((s) => !s.quiet)
  if (answers.city === undefined || heard(answers.city)) return base
  return micOpen && !heard(answers.quick) && !heard(answers.steady) ? STEPS : base
}

// ---------------------------------------------------------------- the verdict

export type Cause =
  /** The city's own mixer was heard: the device plays the city. */
  | 'heard'
  /** A new output of the other kind than the city's is heard, and one of the city's kind is not: the city is on the wrong one. */
  | 'switch'
  /** Heard only once the microphone was released. */
  | 'microphone'
  /** A new output of the city's kind is heard and the city's own is not: the fault is in the city's mixer. */
  | 'mixer'
  /** A new output of the city's kind is heard, and the city's own beep was passed over while the city was starting. */
  | 'starting'
  /** Only a sound file is heard: neither kind of output plays on this device, microphone or not. */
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
  /** 'switch': the kind of output the city should ask for instead. */
  to?: 'quick' | 'steady'
}

const KIND_WORD = Object.freeze({ quick: 'fast', steady: 'steady' })

/**
 * What the answers say, once every step the device takes has one. `cityKind` is the kind of output the city asks for
 * (audio.ts Soundscape.probe), `micOpen` whether the microphone was open during the check (stepsFor).
 */
export function verdictOf(answers: Answers, cityKind: 'quick' | 'steady' = 'quick', micOpen = false): Verdict {
  const steps = stepsFor(answers, micOpen)
  if (steps.some((s) => answers[s.id] === undefined)) {
    return { cause: 'open', headline: 'The check is not finished.', advice: 'Play each beep and say whether you heard it.' }
  }
  const other = cityKind === 'quick' ? 'steady' : 'quick'
  if (heard(answers.city)) {
    // Said for the record where one kind of output is silent on this device: it is why the city uses the other.
    const lost = !heard(answers[other]) && heard(answers[cityKind]) ? ` The ${KIND_WORD[other]} kind of output is silent on this device; the city uses the ${KIND_WORD[cityKind]} one.` : ''
    return {
      cause: 'heard',
      headline: 'This device plays the city.',
      advice: `The beep reached you through the city itself.${lost} If the streets are still silent with this card closed, send the report: the fault is then in what the city plays, not in how it reaches you.`,
    }
  }
  if (heard(answers[cityKind])) {
    // Passed over is not silent: the card offers that only while the city is starting, and no beep was played.
    if (answers.city === 'skipped') {
      return {
        cause: 'starting',
        headline: `This device plays the ${KIND_WORD[cityKind]} kind of sound output, the one the city uses.`,
        advice: 'The city was still starting when its own beep was passed over, so its mixer has not been asked yet. Once the city is up, go back to that beep with the button below.',
      }
    }
    return {
      cause: 'mixer',
      headline: "The device plays the city's kind of sound, and the city's own mixer is silent.",
      advice: 'The fault is in the city. Send the report: it says what state the mixer is in.',
    }
  }
  if (heard(answers[other])) {
    return {
      cause: 'switch',
      to: other,
      headline: `This device plays the ${KIND_WORD[other]} kind of sound output and not the ${KIND_WORD[cityKind]} one, which the city is using.`,
      advice: `Move the city to the ${KIND_WORD[other]} output with the button below: the page loads again and keeps the choice. Then send the report.`,
    }
  }
  if (heard(answers.cityQuiet) || heard(answers.freshQuiet)) {
    return {
      cause: 'microphone',
      headline: 'The open microphone silences the city on this device.',
      advice: heard(answers.cityQuiet)
        ? 'With the microphone off the city is heard. Keep it off to hear the city now, and send the report so that both can work together.'
        : 'With the microphone off a new sound output is heard, and the city is not until the page is loaded again. Keep the microphone off, load the page again, and send the report.',
    }
  }
  if (heard(answers.element)) {
    return {
      cause: 'output',
      headline: 'Only a sound file is heard here.',
      advice: 'Neither kind of sound output the city can ask for is heard on this device. Send the report.',
    }
  }
  if (steps.every((s) => !heard(answers[s.id]))) {
    return {
      cause: 'page',
      headline: 'Nothing this page plays is heard on this device.',
      advice: "Not even a plain sound file was heard, so the city is not the cause. Check the media volume, whether a headset or a speaker is connected, and whether this site's sound is switched off in the browser (in Chrome: the mark beside the address, then Sound). Then run the check again.",
    }
  }
  return { cause: 'unclear', headline: 'The answers do not fit one cause.', advice: 'Send the report as it is.' }
}

/**
 * The address the page loads again at once the city is moved to the `to` kind of output (the 'switch' verdict's
 * button). Where the choice was kept the address loses any `output` word of its own, which would outrank the kept
 * one (speakers.ts outputKind); where it could not be kept (a window that keeps nothing) the address carries it for
 * this visit. Everything else in the address stays: the sound check opens again, on the output that plays.
 */
export function addressFor(href: string, to: 'quick' | 'steady', kept: boolean): string {
  try {
    const url = new URL(href)
    if (kept) url.searchParams.delete('output')
    else url.searchParams.set('output', to)
    return url.toString()
  } catch {
    return href
  }
}

// ---------------------------------------------------------------- the report

/** The gaps an output has had since it was made: the times it had nothing to play, how long they came to, and out of how much, s. */
export interface Gaps { events: number; seconds: number; of: number }

/**
 * Pure. The gaps `ctx` has had, from the browser's own count (AudioContext.playbackStats: Chrome 146 on, updated once a
 * second), or null where the browser does not count them. A sound whose work takes longer than it plays breaks off and
 * comes back, many times a second, while its state reads `running` and its meter a good level.
 */
export function gapsOf(ctx: object | null): Gaps | null {
  try {
    const s = (ctx as { playbackStats?: { underrunEvents?: unknown; underrunDuration?: unknown; totalDuration?: unknown } } | null)?.playbackStats
    const [events, seconds, of] = [s?.underrunEvents, s?.underrunDuration, s?.totalDuration]
    const counted = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0
    return counted(events) && counted(seconds) && counted(of) ? { events, seconds, of } : null
  } catch {
    return null
  }
}

/**
 * Pure. The gaps since the count read `then`: a walk's own, without those of the city's start, when a slow device has
 * the most to do. The whole count where a new output has begun another since; null where either is not known.
 */
export function gapsSince(now: Gaps | null | undefined, then: Gaps | null | undefined): Gaps | null {
  if (!now || !then) return null
  if (now.events < then.events || now.of < then.of) return now
  return { events: now.events - then.events, seconds: Math.max(0, now.seconds - then.seconds), of: now.of - then.of }
}

/** A length of silence, s: a gap can be a hundredth of a second, and many come to whole ones. */
const silence = (s: number): string => s.toFixed(s < 1 ? 2 : 1)

/**
 * Pure. The gaps in plain words, for the card itself: whoever heard the city break off reads there whether the device
 * counted it too, since the card was closed where that is known. '' where nothing can be said: no city yet, a browser
 * that does not count, a second not yet played.
 */
export function gapsSaid(g: Gaps | null | undefined, since: Gaps | null = null): string {
  const n = since && since.of >= 1 ? since : g
  if (!n || n.of < 1) return ''
  const when = n === since ? 'since this card was closed' : 'so far'
  const played = `${Math.round(n.of)} seconds of playing`
  if (n.events === 0) return `The city's sound has not broken off ${when}, in ${played}.`
  return `The city's sound has broken off ${n.events === 1 ? 'once' : `${n.events} times`} ${when}: ${silence(n.seconds)} seconds of silence in ${played}.`
}

/** What the city's sound says of itself (audio.ts Soundscape.probe), or null where the city has not started. */
export interface CityFacts {
  state: string
  /** The kind of output it asks the browser for (speakers.ts OutputKind). */
  kind: 'quick' | 'steady'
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
  /** How much of itself the city sounds with (audio.ts GRADES): what the device was given, or lighter since. */
  grade?: string
  /** The gaps the output has had since the first press (gapsOf); null where the browser does not count them. */
  gaps?: Gaps | null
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
  /** What the city is drawing at: frames a second and the quality tier, or '' until it draws. */
  pace: string
  /** The gaps in the city's sound since the card was last closed on this visit (gapsSince), or null. */
  since: Gaps | null
  /** Whether the page has had a gesture (navigator.userActivation), or '' where the browser does not say. */
  touched: string
  /** The kind of output the city asks for and who said so (speakers.ts outputKind), as the page read them at boot. */
  output: string
  city: CityFacts | null
  mic: MicFacts
  /** Whether the microphone was open at any step of the check. */
  micOpen: boolean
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
const gapsLine = (g: Gaps | null | undefined): string =>
  !g ? 'this browser does not count them' : `${g.events === 0 ? 'none' : `${g.events}, ${silence(g.seconds)} s of silence`} in ${g.of.toFixed(0)} s played`

/** The report: one fact a line, plain enough to read on the card and whole enough to act on from a photograph. */
export function reportOf(facts: SoundFacts, answers: Answers, played: Partial<Record<StepId, Played>>): string[] {
  const lines: string[] = []
  const kind = facts.city?.kind ?? 'quick'
  const v = verdictOf(answers, kind, facts.micOpen)
  lines.push(`Sound check: ${v.cause}${v.to ? ` to ${v.to}` : ''}`)
  lines.push(`build ${facts.version}${facts.build ? ` ${facts.build}` : ' (not the web copy)'} · saved copy ${facts.worker}`)
  lines.push(`device ${facts.os}${facts.device ? ` · ${facts.device}` : ''}`)
  lines.push(`browser ${facts.agent}`)
  lines.push(`page ${facts.visible}${facts.touched ? ` · touched ${facts.touched}` : ''} · graphics ${facts.adapter || 'not started'}${facts.pace ? ` · ${facts.pace}` : ''}`)
  for (const s of stepsFor(answers, facts.micOpen)) {
    const a = answers[s.id]
    const p = played[s.id]
    lines.push(`${STEPS.indexOf(s) + 1} ${s.id}: ${a ?? 'not asked'}${p ? ` · ${p.note}` : ''}`)
  }
  const c = facts.city
  lines.push(`city output asked for: ${facts.output}`)
  if (c === null) lines.push('city sound: the city has not started')
  else {
    lines.push(`city sound: ${c.state}${c.context && c.context !== c.state ? ` (output ${c.context})` : ''} · on ${yes(c.enabled)} · volume ${Math.round(c.volume * 100)}`)
    lines.push(`city output: ${c.kind} · ${c.rate} Hz · ${c.channels} of ${c.mostChannels} channels · ${c.speakers} speakers · ${c.small ? 'small-speaker voicing' : 'full voicing'} · delay ${ms(c.baseLatency)} + ${ms(c.outputLatency)} · clock ${c.time.toFixed(1)} s`)
    lines.push(`city level: ${c.level ? `${dB(c.level.rms)} (peak ${dB(c.level.peak)})` : 'no reading'} · ${c.voices} voices · head placing ${yes(c.hrtf)}${c.grade ? ` · grade ${c.grade}` : ''}`)
    lines.push(`city gaps: ${gapsLine(c.gaps)}`)
    if (facts.since) lines.push(`city gaps since the card was closed: ${gapsLine(facts.since)}`)
    if (c.failure) lines.push(`city sound stopped: ${c.failure}`)
  }
  const m = facts.mic
  lines.push(`microphone: ${m.phase}${m.detail ? ` (${m.detail})` : ''} · reads by ${m.path}${m.context ? ` · its output ${m.context}` : ''} · asked for the echo canceller ${yes(m.askedEcho)}`)
  for (const t of m.tracks) lines.push(`microphone track: ${t.state}${t.muted ? ', held silent' : ''} · echo canceller ${t.echo} · noise ${t.noise} · gain ${t.gain}`)
  lines.push(`speech: ${facts.ears}`)
  if (facts.devices) lines.push(`sound devices: ${facts.devices}`)
  return lines
}

// ---------------------------------------------------------------- the routes that need no city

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
export const ANSWER_MS = 2500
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

/**
 * A fresh output asked for with `hint` (speakers.ts OUTPUT_HINT: 'balanced' is the quick kind, 'playback' the steady
 * one), the beep straight into it. A browser that could not open the device may still report a running output whose
 * clock moves; the note says what the output reported, and only an ear says whether it sounded.
 */
export async function playFresh(hint: 'balanced' | 'playback', env: RouteEnv = routeEnv()): Promise<Played> {
  if (!env.Context) return { ok: false, note: 'this browser has no sound output for a page' }
  let ctx: RouteContext | null = null
  try {
    ctx = new env.Context({ latencyHint: hint })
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
