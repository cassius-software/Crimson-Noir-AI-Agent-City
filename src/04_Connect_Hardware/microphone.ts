// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the microphone as the page holds it: opened on the visitor's own tap or key (the
 * browser asks its permission then), closed by one tap, one key (V), one stick click (R3) or the Menu, and never open
 * without the pill on the HUD saying so. It owns the one stream, a Web Audio graph of its own (a media-stream source
 * into the voice activity detector, vad.ts, in an AudioWorklet where the browser has one, or an AnalyserNode polled
 * from the page where it does not; nothing is connected to the speakers, so the visitor never hears themselves),
 * the level and the speech state the pill draws, the switch kept between visits (MIC_KEY: the visitor who turned the
 * microphone on and left it on finds it on again; one who muted it finds it off), and the barge-in signal: speech
 * starting while the page itself is speaking. No recording, no network and no transcript here. The one way audio
 * leaves this object is the utterance: while the page asked it to hear (`hear`, off until the page's own speech
 * recogniser is ready to read), each sentence the detector marks out is handed over once, as 16 kHz samples in memory
 * (utterance.ts; an `utterance` event), for the recogniser on this device to read and drop; a browser's own
 * recogniser (08_Swarm/recruitment.ts), where one is used instead, opens its own session beside it, and App wires
 * them together. A device that is open and sends nothing (the system holds it muted, or the browser picked an input
 * that is not the one in use: the capture succeeds and every sample is zero) reads as that, Mic silent, after
 * SILENT_MS, instead of a pill that says Listening to a person it will never hear. Mute releases the device (the
 * browser's own indicator goes out with the pill's), it does not merely silence a track: a privacy mute the visitor
 * can trust. Pure where it can be: the settings, the phase words and the meter are functions a Node test runs;
 * `Microphone` takes the browser's objects as arguments.
 * MIC_OPEN_BY_DEFAULT is the one line that decides whether a first visit opens the microphone at boot: it ships true
 * (the owner's choice, 2026-11-07), so the browser asks its permission as the city starts; a saved switch (the visitor's
 * own choice: left on, or muted) wins over it either way, so a mute holds across visits. In an app (the shells in
 * src-tauri) MIC_OPEN_IN_APPS decides instead, and ships true as well (the owner's word, 2026-12-19): a first launch
 * opens it too. An app's words name the app and the system's own settings where a browser's name the browser
 * (micWords).
 * What breaks if it is removed? No microphone pill, no voice to Sloane, no barge-in: the on-device recogniser still
 * answers `recruit listen` in the console, with its own small MIC chip.
 */
import { UTTERANCE, UtteranceTap, utteranceOptions } from './utterance.ts'
import { VAD, VAD_PROCESSOR, VadCore, vadFrame, vadWorkletSource, type VadMessage } from './vad.ts'

/**
 * Whether a visit in a browser with no kept switch opens the microphone as the city starts, without a tap. True (the
 * owner's word, 2026-11-07): the browser asks its permission as the city starts and the pill reads Listening once it is
 * given (Mic blocked when it is refused, and then again on the next visit, until the visitor presses the pill or
 * mutes). A visitor who muted it finds it muted on the next visit, and one who left it on finds it on, whatever this
 * says (their choice, kept under MIC_KEY). False would make a first visit wait for a press. An app follows
 * MIC_OPEN_IN_APPS instead. Flip it here, nowhere else.
 */
export const MIC_OPEN_BY_DEFAULT = true

/**
 * Whether an app (the shells in src-tauri) opens the microphone at its first launch, without a press. True (the
 * owner's word, 2026-12-19: like the web copy). In the Windows and Linux apps no question comes first, since the shell
 * answers its web view's question itself (src-tauri/src/mic.rs): the pill reading Listening is what tells the player,
 * and a press of it mutes. After that the kept switch decides, as in a browser: left on, it opens at the next launch;
 * muted, or refused by the system, it waits for a press. False would make a first launch wait for a press. Flip it
 * here, nowhere else.
 */
export const MIC_OPEN_IN_APPS = true

/**
 * Where the page runs, as the microphone's words need it: a browser (the web copy, the NixOS launcher's page), or an
 * app on one system ('app': a system none of these names).
 */
export type MicPlace = 'browser' | 'windows' | 'mac' | 'linux' | 'android' | 'ios' | 'app'

/** Pure. The place of a page inside an app or not (`app`), on a system (bootFailure.ts platformOf's `os`). */
export function micPlace(app: boolean, os: string): MicPlace {
  if (!app) return 'browser'
  return os === 'windows' || os === 'mac' || os === 'linux' || os === 'android' || os === 'ios' ? os : 'app'
}

/** The line for a first visit or launch with no kept switch: MIC_OPEN_BY_DEFAULT, or in an app MIC_OPEN_IN_APPS. */
export function micDefault(place: MicPlace): boolean {
  return place === 'browser' ? MIC_OPEN_BY_DEFAULT : MIC_OPEN_IN_APPS
}

/** Where the switch is kept between visits. */
export const MIC_KEY = 'civic-simulation:voice:v1'

/** The microphone as the visitor sees it. */
export type MicPhase = 'off' | 'opening' | 'listening' | 'speech' | 'muted' | 'blocked' | 'unavailable' | 'error'

export interface MicState { phase: MicPhase; detail: string }

export interface VoiceSettings {
  /** The visitor turned the microphone on and has not muted it: it opens again on the next visit. */
  readonly on: boolean
  /** The visitor chose (opened it, or muted it) and the choice is kept: `on` decides the boot, not the default. */
  readonly kept: boolean
}
export const VOICE_DEFAULTS: VoiceSettings = Object.freeze({ on: false, kept: false })

export interface KeyStore { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem(key: string): void }

function browserStore(): KeyStore | null {
  try { return (globalThis as { localStorage?: KeyStore }).localStorage ?? null } catch { return null }
}

export function loadVoiceSettings(store: KeyStore | null = browserStore()): VoiceSettings {
  if (!store) return VOICE_DEFAULTS
  try {
    const raw = store.getItem(MIC_KEY)
    if (typeof raw !== 'string' || !raw || raw.length > 64) return VOICE_DEFAULTS
    const d = JSON.parse(raw) as { v?: unknown; on?: unknown }
    if (!d || typeof d !== 'object' || d.v !== 1 || typeof d.on !== 'boolean') return VOICE_DEFAULTS
    return Object.freeze({ on: d.on, kept: true })
  } catch { return VOICE_DEFAULTS }
}

export function saveVoiceSettings(s: VoiceSettings, store: KeyStore | null = browserStore()): void {
  if (!store) return
  try { store.setItem(MIC_KEY, JSON.stringify({ v: 1, on: s.on === true })) } catch { /* storage unavailable */ }
}

/** Whether the microphone opens at boot: the kept switch (left on, or muted), else the one line above. */
export function opensAtBoot(s: VoiceSettings, byDefault = MIC_OPEN_BY_DEFAULT): boolean {
  return s.kept ? s.on : byDefault
}

/** The pill's word for a phase (Sloane speaking is the host's word, not the microphone's: pillWord takes it). */
export function phaseWord(phase: MicPhase): string {
  switch (phase) {
    case 'off': return 'Mic off'
    case 'opening': return 'Mic opening'
    case 'listening': return 'Listening'
    case 'speech': return 'Hearing you'
    case 'muted': return 'Muted'
    case 'blocked': return 'Mic blocked'
    case 'unavailable': return 'No mic'
    case 'error': return 'Mic error'
  }
}

/** The pill's word for an open device that sends nothing at all (see SILENT_MS). */
export const SILENT_WORD = 'Mic silent'
/** Why, for the pill's accessible name, its tooltip and the console. */
export const SILENT_DETAIL = 'no sound is arriving: the system may hold the microphone muted, or the browser may be using another input than yours'
/** The pill's word for an open device that has sent only exact silence since it opened (see SILENT_MS): a hint, not a
 *  failure, since some inputs (a noise gate, a voice-isolation filter) send exact zeros until the visitor speaks. */
export const HUSHED_WORD = 'No sound yet'
/** Why, for the pill's accessible name, its tooltip and the console. */
export const HUSHED_DETAIL = 'nothing has arrived since the microphone opened: if you have spoken, the system may hold it muted or the browser may be using another input than yours'

/** The name the system lists the app under in its settings (src-tauri/tauri.conf.json productName; a test holds it). */
export const APP_LISTED_AS = 'Crimson Noir Agent City'

/** What the microphone says, in one place's words (micWords): for the pill's name, its tooltip and the console. */
export interface MicWords {
  /** While the device is asked for. */
  readonly opening: string
  /** No microphone access at all (no navigator.mediaDevices). */
  readonly none: string
  /** A refusal (NotAllowedError): where to allow it, then a press. */
  readonly blocked: string
  /** No device (NotFoundError). */
  readonly absent: string
  /** The page may not use it (SecurityError). */
  readonly insecure: string
  /** Why Mic silent (SILENT_MS). */
  readonly silent: string
  /** Why No sound yet. */
  readonly hushed: string
}

const BROWSER_WORDS: MicWords = Object.freeze({
  opening: 'waiting for the microphone (the browser may ask for permission)',
  none: 'this browser has no microphone access (a secure page, https or localhost, is needed)',
  blocked: 'microphone permission was refused; allow it in the browser and press the pill again',
  absent: 'no microphone found',
  insecure: 'this page may not use the microphone (a secure page, https or localhost, is needed)',
  silent: SILENT_DETAIL,
  hushed: HUSHED_DETAIL,
})

/**
 * Pure. The microphone's words in a place. In a browser they name the browser. In an app there is no browser to
 * allow it in: a refusal or a missing microphone names the app as the system lists it (APP_LISTED_AS) and the
 * system's own settings for it (desktop apps' access on Windows, which has no switch per desktop app; the app's
 * permissions on Android; the desktop's sound settings on Linux, where the shell itself allows the microphone), and no
 * microphone access at all is the app's system web view's (on Linux, a WebKitGTK older than 2.46, which offers none).
 */
export function micWords(place: MicPlace): MicWords {
  if (place === 'browser') return BROWSER_WORDS
  const app = APP_LISTED_AS
  const settings: Record<Exclude<MicPlace, 'browser'>, string> = {
    windows: 'Settings > Privacy & security > Microphone',
    mac: 'System Settings > Privacy & Security > Microphone',
    ios: 'Settings > Privacy & Security > Microphone',
    android: `the system settings, under Apps > ${app} > Permissions`,
    linux: 'the desktop\'s sound settings',
    app: 'the system settings',
  }
  const allow: Record<Exclude<MicPlace, 'browser'>, string> = {
    windows: `allow microphone access for desktop apps, ${app} among them, in ${settings.windows}`,
    mac: `allow ${app} in ${settings.mac}`,
    ios: `allow ${app} in ${settings.ios}`,
    android: `allow it in ${settings.android}`,
    linux: `check ${settings.linux} for ${app}`,
    app: `allow ${app} in ${settings.app}`,
  }
  return Object.freeze({
    opening: 'waiting for the microphone (the system may ask for permission)',
    none: 'this app\'s system web view offers no microphone',
    blocked: `microphone permission was refused; ${allow[place]}, then press the pill again`,
    absent: `no microphone found for ${app}; connect one, or check ${settings[place]}`,
    insecure: 'this app\'s system web view does not let the page use the microphone',
    silent: 'no sound is arriving: the system may hold the microphone muted, or may be using another input than yours',
    hushed: 'nothing has arrived since the microphone opened: if you have spoken, the system may hold it muted or may be using another input than yours',
  })
}

/** The console's `words` line for the on-device recogniser the browser brings of its own (08_Swarm/recruitment.ts). */
export interface RecognitionWords {
  /** It has none. */
  readonly none: string
  /** It has one, not reading now. */
  readonly available: string
  /** It is reading now. */
  readonly listening: string
}

/**
 * Pure. That line in a place's words: in a browser it is the browser's; in an app it is the app's system web view's,
 * and the page's own reads from the speech pack the app carries, not one served beside the page.
 */
export function recognitionWords(place: MicPlace): RecognitionWords {
  const goal = 'a skill asked for, or "Sloane, ..." for a goal'
  if (place === 'browser') {
    const its = "the browser's on-device recognition"
    return Object.freeze({
      none: `${its}: none in this browser (the page's own reads where its speech pack is served)`,
      available: `${its}: available (the page's own reads first; recruit listen asks for the browser's)`,
      listening: `${its} listening (recruitment.ts): ${goal}`,
    })
  }
  const its = "the system web view's on-device recognition"
  return Object.freeze({
    none: `${its}: none in this app (the page's own reads where the app carries its speech pack)`,
    available: `${its}: available (the page's own reads first; recruit listen asks for the web view's)`,
    listening: `${its} listening (recruitment.ts): ${goal}`,
  })
}

/**
 * The pill's word: the page speaking (Sloane) over an open microphone reads Speaking; an open microphone that sends
 * nothing reads Mic silent, and one that has sent only exact silence since it opened No sound yet (never while it
 * hears speech); else the phase's word.
 */
export function pillWord(phase: MicPhase, speaking: boolean, silent = false, hushed = false): string {
  if (speaking && (phase === 'listening' || phase === 'speech')) return 'Speaking'
  if (silent && phase === 'listening') return SILENT_WORD
  if (hushed && phase === 'listening') return HUSHED_WORD
  return phaseWord(phase)
}

/** Whether the device is open (the pill shows the meter and the browser shows its own indicator). */
export function isOpen(phase: MicPhase): boolean {
  return phase === 'listening' || phase === 'speech'
}

/** What a tap on the pill does in a phase: open it, or mute it. */
export function tapMeans(phase: MicPhase): 'open' | 'mute' {
  return isOpen(phase) || phase === 'opening' ? 'mute' : 'open'
}

/**
 * The accessible name of the pill: the state, what a press does, and the key, in one sentence a screen reader says
 * ("Microphone: listening. Press to mute. Key V."). `detail` (why it failed) follows the state when there is one.
 */
export function pillLabel(phase: MicPhase, speaking: boolean, detail = '', key = 'V', silent = false, hushed = false): string {
  const word = pillWord(phase, speaking, silent, hushed).toLowerCase()
  const state = word.startsWith('mic ') ? word.slice(4) : word
  const does = tapMeans(phase) === 'mute' ? 'mute' : 'listen'
  return `Microphone: ${state}${detail ? ` (${detail})` : ''}. Press to ${does}. Key ${key}.`
}

// ---------------------------------------------------------------- the browser's objects, by what is used of them

export interface TrackLike {
  enabled: boolean
  readyState?: string
  /** The system is holding the source silent (its own mute, a hardware switch, another program's hold): the browser's word. */
  muted?: boolean
  stop(): void
  addEventListener?(type: 'ended' | 'mute' | 'unmute', fn: () => void): void
  /**
   * What the browser made of the constraints (MediaStreamTrack.getSettings), where it says: `echoCancellation` is read
   * by echoOff, and it with `noiseSuppression` and `autoGainControl` by facts() for the sound check's report.
   */
  getSettings?(): Record<string, unknown> | null | undefined
}
export interface StreamLike { getTracks(): TrackLike[]; getAudioTracks?(): TrackLike[] }
export interface MediaLike { getUserMedia(c: { audio: Record<string, unknown> }): Promise<StreamLike> }
export interface NodeLike { connect(to: NodeLike): unknown; disconnect(): void }
export interface AnalyserLike extends NodeLike { fftSize: number; getFloatTimeDomainData(out: Float32Array): void }
export interface WorkletNodeLike extends NodeLike { port: { onmessage: ((e: { data: VadMessage }) => void) | null; postMessage(m: unknown): void } }
export interface ContextLike {
  readonly state: string
  readonly sampleRate: number
  /** The context's clock (seconds of audio rendered): the polled path reads it to feed every sample, none twice. */
  readonly currentTime?: number
  readonly audioWorklet?: { addModule(url: string): Promise<void> }
  createMediaStreamSource(s: StreamLike): NodeLike
  createAnalyser(): AnalyserLike
  resume(): Promise<void>
  close(): Promise<void>
}
export interface MicEnv {
  media: MediaLike | null
  /** The AudioContext constructor, or null where Web Audio is missing (the pill then has no meter and no speech state). */
  Context: (new (o?: { latencyHint?: string }) => ContextLike) | null
  /** The AudioWorkletNode constructor, or null: the AnalyserNode path then. */
  WorkletNode: (new (ctx: ContextLike, name: string, o?: { processorOptions?: unknown }) => WorkletNodeLike) | null
  /** Makes a blob: URL of module source (URL.createObjectURL over a Blob), and revokes it; null where there is none. */
  moduleUrl: ((source: string) => { url: string; revoke(): void }) | null
  /** Schedules the AnalyserNode poll (setInterval) and clears it. */
  setInterval(fn: () => void, ms: number): unknown
  clearInterval(handle: unknown): void
}

export function micEnv(g: object = globalThis): MicEnv {
  const w = g as {
    navigator?: { mediaDevices?: MediaLike }
    AudioContext?: unknown
    webkitAudioContext?: unknown
    AudioWorkletNode?: unknown
    URL?: { createObjectURL?(b: unknown): string; revokeObjectURL?(u: string): void }
    Blob?: new (parts: string[], o: { type: string }) => unknown
    setInterval?: (fn: () => void, ms: number) => unknown
    clearInterval?: (h: unknown) => void
  }
  const media = w.navigator?.mediaDevices && typeof w.navigator.mediaDevices.getUserMedia === 'function' ? w.navigator.mediaDevices : null
  const C = w.AudioContext ?? w.webkitAudioContext
  const U = w.URL
  const canBlob = typeof w.Blob === 'function' && typeof U?.createObjectURL === 'function'
  return {
    media,
    Context: typeof C === 'function' ? (C as MicEnv['Context']) : null,
    WorkletNode: typeof w.AudioWorkletNode === 'function' ? (w.AudioWorkletNode as MicEnv['WorkletNode']) : null,
    moduleUrl: canBlob
      ? (source) => {
          const url = U!.createObjectURL!(new w.Blob!([source], { type: 'text/javascript' }))
          return { url, revoke: () => { try { U!.revokeObjectURL?.(url) } catch { /* already gone */ } } }
        }
      : null,
    setInterval: (fn, ms) => (w.setInterval ?? setInterval)(fn, ms),
    clearInterval: (h) => (w.clearInterval ?? clearInterval)(h as ReturnType<typeof setInterval>),
  }
}

/** The constraints asked of the device: the browser's own echo cancellation (the page's voice is not the visitor's), noise suppression and gain. */
export const MIC_CONSTRAINTS = Object.freeze({ audio: Object.freeze({ echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 }) })

/**
 * The same asked on Android, without the echo canceller. There the canceller is the phone's own, and Chrome puts the
 * phone in call mode to use it (chromium media/audio/android/audio_manager_android.cc, MakeAudioInputStream: an input
 * stream with a platform effect sets MODE_IN_COMMUNICATION; the canceller is the one platform effect Android has).
 * Every sound the page starts after that is played as call audio: at the call volume, not the media volume, and muted
 * outright while the call slider is at its lowest. The microphone opens as the city starts, before the first tap
 * starts the city's sound, so the whole soundscape went out that way. Noise suppression and gain control are the
 * browser's own code there and stay. The price: the microphone hears the phone's loudspeaker, so a sharp sound of the
 * city can be taken for a voice until the detector is given the city's own mix to set against it.
 */
export const MIC_CONSTRAINTS_ANDROID = Object.freeze({ audio: Object.freeze({ echoCancellation: false, noiseSuppression: true, autoGainControl: true, channelCount: 1 }) })

/** What getUserMedia is asked for (MIC_CONSTRAINTS, or Android's). */
export type MicConstraints = typeof MIC_CONSTRAINTS | typeof MIC_CONSTRAINTS_ANDROID

/**
 * Pure. The constraints for a system (bootFailure.ts platformOf's `os`): Android's own set in a browser, an in-app
 * view and the Android app alike (all three are Chrome's engine), MIC_CONSTRAINTS everywhere else.
 */
export function micConstraints(os: string): MicConstraints {
  return os === 'android' ? MIC_CONSTRAINTS_ANDROID : MIC_CONSTRAINTS
}

/**
 * Pure. Whether a microphone track runs without an echo canceller, so it hears the page's own loudspeaker: the track's
 * own word where it gives one (getSettings().echoCancellation, a boolean), else whether the set asked for was
 * Android's, which leaves the canceller out (MIC_CONSTRAINTS_ANDROID). No getSettings, a getSettings that throws or
 * answers nothing, and a field missing or not a boolean (a newer browser may say "all" or "remote-only") are no word.
 */
export function echoOffOf(track: TrackLike | null | undefined, asked: MicConstraints): boolean {
  let said: unknown
  try { said = track?.getSettings?.()?.echoCancellation } catch { said = undefined }
  return typeof said === 'boolean' ? !said : asked === MIC_CONSTRAINTS_ANDROID
}

/** Levels the meter keeps: the newest LEVELS readings, a ring. */
export const LEVELS = 48

/** The meter as the HUD's pill reads it (a Microphone is one): the ring of levels, the slot the next goes in, the newest. */
export interface MicMeter { readonly levels: Float32Array; readonly head: number; readonly level: number }
/** How often the AnalyserNode path polls, ms (the worklet path needs none). */
const POLL_MS = 16
/** A tap on the pill that lands within this many ms of the last is the same tap (a double-fire on touch). */
const DEBOUNCE_MS = 150
/**
 * An open device that has sent no level at all for this long reads Mic silent; one whose every sample has been zero
 * for this long since it opened reads No sound yet. A plain microphone is not exactly silent from the start (its own
 * noise is some tens of decibels above nothing), so four seconds of nothing at all is most often a device that is not
 * delivering (muted by the system, or not the input the visitor speaks into); but an input behind a noise gate or a
 * voice-isolation filter sends exact zeros until the first word, so that case is a hint and not a failure.
 */
export const SILENT_MS = 4_000
/** The level under which a reading counts as nothing at all (about −140 dBFS: far under any real microphone's noise). */
export const SILENT_LEVEL = 1e-7

export interface MicEvents {
  change: MicState
  /** Speech started (true) or ended (false), as the detector sees it. */
  speech: boolean
  /** Speech started while the page itself was speaking: cut the page's voice. */
  barge: undefined
  /** A sentence ended while the page was hearing (`hear`): its samples at `rate`, for the recogniser to read and drop. */
  utterance: MicUtterance
}

/** One utterance as the microphone hands it over: 16 kHz mono samples, and whether it was cut at the cap (more follows). */
export interface MicUtterance { readonly samples: Float32Array; readonly rate: number; readonly cut: boolean }

/** The microphone, its detector and its meter. One per page. */
export class Microphone extends EventTarget {
  readonly #env: MicEnv
  readonly #store: KeyStore | null | undefined
  readonly #now: () => number
  /** A browser, or an app on a system: which line decides the first boot, and whose words the pill says. */
  readonly #place: MicPlace
  /** What the device is asked for (micConstraints: Android's set leaves the echo canceller out). */
  readonly #constraints: MicConstraints
  readonly #words: MicWords
  #settings: VoiceSettings
  #phase: MicPhase = 'off'
  #detail = ''
  #stream: StreamLike | null = null
  #ctx: ContextLike | null = null
  #source: NodeLike | null = null
  #worklet: WorkletNodeLike | null = null
  #analyser: AnalyserLike | null = null
  #poll: unknown = null
  /** The detector on the page's side (the AnalyserNode path runs it; the worklet path keeps it for `speech`), remade
   *  with the frame the context's rate asks for (vadFrame). */
  #core = new VadCore(VAD)
  /** The page is speaking (Sloane): told to the detector, and speech starting then is a barge-in. */
  #speaking = false
  #speech = false
  /** Bumped by every open() and mute(): an open() that awaited the device does nothing if it changed meanwhile. */
  #generation = 0
  #lastTap = -Infinity
  #disposed = false
  /** The page asked for utterances (its recogniser is ready to read them). */
  #hear = false
  /** The tap on the page's side: the AnalyserNode path's, and the tests'. The worklet path keeps its own. */
  #tap: UtteranceTap | null = null
  /** The tracks of the open stream, for their `muted` word. */
  #tracks: TrackLike[] = []
  /** When the device opened (or the system last gave its sound back), when a level last arrived at all, and whether
   *  any level since then was above nothing (the microphone's clock): `silent` runs on them. */
  #openedAt = 0
  #levelAt = 0
  #sounded = false
  /** Why the page could not read the open device (its audio graph failed to build), or '': `silent` says so. */
  #fault = ''
  /** The meter: the newest LEVELS smoothed levels (0..1), `head` the slot the next one goes in. */
  readonly levels = new Float32Array(LEVELS)
  head = 0
  /** The newest level, 0..1. */
  level = 0
  /** Which path analyses the audio: the worklet, the page (AnalyserNode), or none yet. */
  path: 'worklet' | 'page' | 'none' = 'none'

  constructor(env: MicEnv = micEnv(), store?: KeyStore | null, now: () => number = () => (typeof performance === 'undefined' ? Date.now() : performance.now()), place: MicPlace = 'browser', constraints: MicConstraints = MIC_CONSTRAINTS) {
    super()
    this.#env = env
    this.#store = store
    this.#now = now
    this.#place = place
    this.#constraints = constraints
    this.#words = micWords(place)
    this.#settings = loadVoiceSettings(store === undefined ? browserStore() : store)
  }

  /** Where the page runs, as the microphone's words need it. */
  get place(): MicPlace { return this.#place }

  get state(): MicState { return { phase: this.#phase, detail: this.#detail } }
  get phase(): MicPhase { return this.#phase }
  settings(): VoiceSettings { return this.#settings }
  /** Whether the microphone hears a person now. */
  get speech(): boolean { return this.#speech }
  /** Whether the page is speaking, as last told. */
  get speaking(): boolean { return this.#speaking }
  /** Whether the device is open. */
  get open(): boolean { return isOpen(this.#phase) }
  /**
   * Whether the open device sends nothing at all: the system says it holds it muted (the track's word), the page
   * could not build its graph over it, or no level has come at all for SILENT_MS (a context the system put to sleep: a
   * call on a phone). Worked out when read, on the microphone's clock, so the HUD's own tick shows it and no timer runs
   * for it. A browser with no Web Audio at all has no level to judge by: not silent.
   */
  get silent(): boolean {
    if (!this.open) return false
    if (this.#fault !== '') return true
    if (this.#tracks.length > 0 && this.#tracks.every((t) => t.muted === true)) return true
    if (this.path === 'none') return false
    return this.#now() - this.#levelAt >= SILENT_MS
  }
  /**
   * Whether the open device has sent only exact zeros in the SILENT_MS since it opened (or since the system gave it
   * back): the wrong input, or an input behind a gate that opens at the first word, so a hint and never the failure's
   * word. A device that has sounded once is delivering: zeros after that are a gate between words and never count.
   */
  get hushed(): boolean {
    if (!this.open || this.path === 'none' || this.silent) return false
    return !this.#sounded && this.#now() - this.#openedAt >= SILENT_MS
  }
  /** Why it is silent, in words for the pill's name, its tooltip and the console. */
  get silentDetail(): string { return this.#fault !== '' ? this.#fault : this.#words.silent }
  /** Why No sound yet, in this place's words. */
  get hushedDetail(): string { return this.#words.hushed }
  /** Whether the page asked for utterances. */
  get hearing(): boolean { return this.#hear }
  /**
   * Whether the open device runs without an echo canceller (echoOffOf over its audio track and what was asked): it
   * hears the page's own loudspeaker, so a sharp sound of the city can read as a voice (App.tsx guards the barge-in
   * then: cityCover.ts). False while it is not open. Read when asked, nothing kept.
   */
  get echoOff(): boolean {
    return this.open && echoOffOf(this.#tracks[0], this.#constraints)
  }

  /** Whether this page would open the microphone at boot (the kept switch, or the one line for its place). */
  opensAtBoot(byDefault = micDefault(this.#place)): boolean {
    return opensAtBoot(this.#settings, byDefault)
  }

  /** The pill's word now. */
  word(): string { return pillWord(this.#phase, this.#speaking, this.silent, this.hushed) }

  /** The pill's accessible name now. */
  label(key = 'V'): string {
    const quiet = this.#phase === 'listening' && this.silent
    const hushed = this.#phase === 'listening' && this.hushed
    const detail = quiet ? this.silentDetail : hushed ? this.hushedDetail : this.#phase === 'listening' || this.#phase === 'speech' || this.#phase === 'off' || this.#phase === 'muted' ? '' : this.#detail
    return pillLabel(this.#phase, this.#speaking, detail, key, quiet, hushed)
  }

  /**
   * Opens the device (the browser, or in an app the system, asks its permission the first time). Resolves with the
   * state once the device is open or has refused. Call it from the visitor's gesture where the browser needs one
   * (Safari); a boot's call without one works where the permission was kept (Chrome) and reads blocked where it was
   * not.
   */
  async listen(): Promise<MicState> {
    if (this.#disposed) return this.state
    if (this.#phase === 'opening' || this.open) return this.state
    const media = this.#env.media
    if (!media) return this.#set('unavailable', this.#words.none)
    const generation = ++this.#generation
    this.#set('opening', this.#words.opening)
    let stream: StreamLike
    try {
      stream = await media.getUserMedia(this.#constraints as unknown as { audio: Record<string, unknown> })
    } catch (e) {
      if (generation !== this.#generation) return this.state
      const [phase, detail] = refusal(e, this.#place)
      // The visitor said no at the browser's prompt (or the browser keeps their no): kept like a mute, so a page that
      // opens at boot does not ask again on every visit (Firefox asks each time unless told to remember). A press asks
      // again. A missing device or an insecure page is not their choice and keeps nothing.
      if (phase === 'blocked') {
        this.#settings = Object.freeze({ on: false, kept: true })
        this.#keep()
      }
      return this.#set(phase, detail)
    }
    if (generation !== this.#generation || this.#disposed) {
      for (const t of stream.getTracks()) t.stop()
      return this.state
    }
    this.#stream = stream
    const tracks = stream.getAudioTracks?.() ?? stream.getTracks()
    this.#tracks = tracks
    this.#openedAt = this.#levelAt = this.#now()
    this.#sounded = false
    for (const t of tracks) {
      t.addEventListener?.('ended', () => { if (this.#stream === stream) this.#lost() })
      // The system gave the sound back (`silent` reads the track's own word while it holds it): the count starts again.
      t.addEventListener?.('unmute', () => { if (this.#stream === stream) { this.#openedAt = this.#levelAt = this.#now(); this.#sounded = false } })
    }
    await this.#graph(stream)
    if (generation !== this.#generation || this.#disposed) return this.state
    this.#settings = Object.freeze({ on: true, kept: true })
    this.#keep()
    return this.#set('listening', this.path === 'worklet' ? 'on-device detector in an audio worklet' : this.path === 'page' ? 'on-device detector on the page' : this.#fault !== '' ? this.#fault : 'open; this browser has no Web Audio, so no level or speech state')
  }

  /** Closes the device (the browser's indicator goes out), remembers the choice, and reads Muted. */
  mute(): MicState {
    this.#generation++
    this.#teardown()
    this.#settings = Object.freeze({ on: false, kept: true })
    this.#keep()
    return this.#set('muted', '')
  }

  /** The pill's tap, V, R3 and the Menu: open when closed, mute when open. Debounced against a touch double-fire. */
  toggle(): Promise<MicState> | MicState {
    const now = this.#now()
    if (now - this.#lastTap < DEBOUNCE_MS) return this.state
    this.#lastTap = now
    return tapMeans(this.#phase) === 'mute' ? this.mute() : this.listen()
  }

  /** The page is speaking (Sloane's voice): the detector allows for it, and speech starting now is a barge-in. */
  setSpeaking(on: boolean): void {
    const was = this.#speaking
    this.#speaking = on === true
    if (was === this.#speaking) return
    this.#core.speaking = this.#speaking
    this.#worklet?.port.postMessage({ speaking: this.#speaking })
  }

  /**
   * Her next line started while she speaks (speaker.ts onLine; a line that cuts the one still playing is no change of
   * setSpeaking): the detector learns her echo afresh for it (vad.ts VadCore.newLine). Nothing while she is quiet.
   */
  newLine(): void {
    if (!this.#speaking) return
    this.#core.newLine()
    this.#worklet?.port.postMessage({ line: true })
  }

  /**
   * Whether the page wants utterances: each sentence the detector marks out, resampled to 16 kHz, as an `utterance`
   * event. Off until asked (nothing is held before), and whatever was being kept is dropped when it goes off.
   */
  hear(on: boolean): void {
    const want = on === true
    if (want === this.#hear) return
    this.#hear = want
    this.#tap?.reset()
    this.#worklet?.port.postMessage({ hear: want })
  }

  /**
   * What the microphone says of itself, for the sound check's report (07_Execute_Actions/soundCheck.ts): the phase,
   * who reads the audio, its own context's state, whether the device was asked for its echo canceller, and each
   * track's state with what the device gave of what was asked (a phone answers the echo canceller by putting its
   * whole output in call mode: MIC_CONSTRAINTS_ANDROID). Never a device's name or id.
   */
  facts(): { phase: string; detail: string; path: string; context: string; askedEcho: boolean; tracks: { state: string; muted: boolean; echo: string; noise: string; gain: string }[] } {
    const word = (v: unknown): string => (v === true ? 'on' : v === false ? 'off' : 'not said')
    return {
      phase: this.#phase,
      detail: this.#detail,
      path: this.path,
      context: this.#ctx ? String(this.#ctx.state) : '',
      askedEcho: this.#constraints.audio.echoCancellation === true,
      tracks: this.#tracks.map((t) => {
        let s: Record<string, unknown> = {}
        try { s = t.getSettings?.() ?? {} } catch { /* a track that will not say */ }
        return { state: t.readyState ?? 'not said', muted: t.muted === true, echo: word(s.echoCancellation), noise: word(s.noiseSuppression), gain: word(s.autoGainControl) }
      }),
    }
  }

  /** A gesture: a context the browser started asleep (opened at boot, without one) wakes up. */
  resume(): void {
    const ctx = this.#ctx
    if (ctx && ctx.state !== 'running') void ctx.resume().catch(noop)
  }

  /** Closes the device and keeps the switch (the city going away, a halt): reads off, and the next listen() opens it again. */
  close(): MicState {
    this.#generation++
    this.#teardown()
    return this.open || this.#phase === 'opening' ? this.#set('off', '') : this.state
  }

  /** Closes the device for good (this shell unmounting); the kept switch stands for the next page. */
  dispose(): void {
    if (this.#disposed) return
    this.close()
    this.#disposed = true
  }

  /** Feeds a block of samples as the detector would get them: the AnalyserNode path's poll, and the tests. */
  feed(samples: Float32Array): void {
    if (!this.open) return
    const core = this.#core
    core.push(samples)
    this.#level(core.rms)
    if (core.changed) this.#heard(core.speech)
    if (!this.#hear) return
    const tap = this.#tap ??= new UtteranceTap(utteranceOptions(core.rate))
    const u = tap.push(samples, 0, samples.length, core.speech)
    if (u !== null) this.#utter(u, tap.cut)
  }

  /** Builds the graph over the stream: the worklet where the browser has one, else the AnalyserNode poll. */
  async #graph(stream: StreamLike): Promise<void> {
    const C = this.#env.Context
    this.path = 'none'
    this.#fault = ''
    if (!C) return
    // A browser that has Web Audio and cannot put this device in it (a rate it refuses, a device that went as it
    // opened) is a failure the pill says, not a healthy Listening with a dead meter.
    const fault = (e: unknown): void => { this.#fault = `the page could not read the microphone (${e instanceof Error && e.message ? e.message : String(e)})` }
    let ctx: ContextLike
    try { ctx = new C({ latencyHint: 'interactive' }) } catch (e) { fault(e); return }
    this.#ctx = ctx
    let source: NodeLike
    try { source = ctx.createMediaStreamSource(stream) } catch (e) { fault(e); return }
    this.#source = source
    // The frame follows the context's rate, which is the output device's (often 96 kHz on an audio interface), so every
    // count of frames in VAD is the time it says (vad.ts vadFrame).
    const rate = Number(ctx.sampleRate) > 0 ? Number(ctx.sampleRate) : VAD.rate
    const frame = vadFrame(rate)
    const opts = frame === VAD.frame && rate === VAD.rate ? VAD : Object.freeze({ ...VAD, frame, rate })
    if (this.#core.frame !== frame || this.#core.rate !== rate) this.#core = new VadCore(opts)
    this.#core.reset()
    this.#tap = null
    this.#core.speaking = this.#speaking
    this.#speech = false
    const W = this.#env.WorkletNode
    const mod = this.#env.moduleUrl
    if (W && mod && ctx.audioWorklet) {
      const m = mod(vadWorkletSource(VAD))
      try {
        await ctx.audioWorklet.addModule(m.url)
        if (this.#ctx !== ctx) return
        const node = new W(ctx, VAD_PROCESSOR, { processorOptions: { ...opts, tap: utteranceOptions(rate) } })
        node.port.onmessage = (e) => this.#message(e.data)
        node.port.postMessage({ speaking: this.#speaking })
        if (this.#hear) node.port.postMessage({ hear: true })
        source.connect(node)
        this.#worklet = node
        this.path = 'worklet'
        return
      } catch {
        // No worklet (a policy, an older browser): the page polls an analyser instead.
      } finally {
        m.revoke()
      }
    }
    if (this.#ctx !== ctx) return
    try {
      const analyser = ctx.createAnalyser()
      // Room for eight frames: each poll feeds the detector the samples that came since the last one, by the context's
      // clock, so it sees the stream itself (its frames last what VAD says), not one frame a poll with gaps between;
      // polls further apart than eight frames (a throttled tab) lose the rest.
      const size = Math.min(32_768, frame * 8)
      analyser.fftSize = size
      source.connect(analyser)
      this.#analyser = analyser
      const buf = new Float32Array(size)
      let last = ctx.currentTime
      this.#poll = this.#env.setInterval(() => {
        if (this.#analyser !== analyser) return
        analyser.getFloatTimeDomainData(buf)
        const now = ctx.currentTime
        // A context with no clock to read: the latest frame, once a poll.
        if (typeof now !== 'number' || typeof last !== 'number') { this.feed(buf.subarray(size - frame)); return }
        const fresh = Math.min(size, Math.max(0, Math.round((now - last) * ctx.sampleRate)))
        last = now
        if (fresh > 0) this.feed(buf.subarray(size - fresh))
      }, POLL_MS)
      this.path = 'page'
    } catch (e) {
      this.path = 'none'
      fault(e)
    }
  }

  #message(m: VadMessage): void {
    if (!m || typeof m !== 'object') return
    // An utterance is its own message (the level and the boundary came in theirs).
    if (m.utterance instanceof Float32Array) { this.#utter(m.utterance, m.cut === true); return }
    if (typeof m.rms === 'number') this.#level(m.rms)
    if (typeof m.speech === 'boolean') this.#heard(m.speech)
  }

  #level(rms: number): void {
    const v = Number.isFinite(rms) ? Math.min(1, Math.max(0, rms)) : 0
    this.level = v
    this.levels[this.head] = v
    this.head = (this.head + 1) % LEVELS
    this.#levelAt = this.#now()
    if (v > SILENT_LEVEL) this.#sounded = true
  }

  /** An utterance ended: handed on only while the device is open and the page still wants it. */
  #utter(samples: Float32Array, cut: boolean): void {
    if (!this.open || !this.#hear || samples.length === 0) return
    this.#emit('utterance', { samples, rate: UTTERANCE.rate, cut })
  }

  #heard(speech: boolean): void {
    if (speech === this.#speech) return
    this.#speech = speech
    if (!this.open) return
    this.#emit('speech', speech)
    if (speech && this.#speaking) this.#emit('barge', undefined)
    this.#set(speech ? 'speech' : 'listening', this.#detail)
  }

  /** The device went away under the page (unplugged, taken by the system). */
  #lost(): void {
    this.#generation++
    this.#teardown()
    this.#set('error', 'the microphone went away; press the pill to open it again')
  }

  #teardown(): void {
    const stream = this.#stream
    this.#stream = null
    if (stream) for (const t of stream.getTracks()) { try { t.stop() } catch { /* already stopped */ } }
    if (this.#poll !== null) { this.#env.clearInterval(this.#poll); this.#poll = null }
    const worklet = this.#worklet
    this.#worklet = null
    if (worklet) { worklet.port.onmessage = null; try { worklet.disconnect() } catch { /* gone */ } }
    const analyser = this.#analyser
    this.#analyser = null
    if (analyser) { try { analyser.disconnect() } catch { /* gone */ } }
    const source = this.#source
    this.#source = null
    if (source) { try { source.disconnect() } catch { /* gone */ } }
    const ctx = this.#ctx
    this.#ctx = null
    if (ctx) void ctx.close().catch(noop)
    this.#tap = null
    this.#tracks = []
    this.#fault = ''
    this.#speech = false
    this.path = 'none'
    this.level = 0
    this.levels.fill(0)
  }

  #set(phase: MicPhase, detail: string): MicState {
    const changed = phase !== this.#phase || detail !== this.#detail
    this.#phase = phase
    this.#detail = detail
    if (changed) this.#emit('change', this.state)
    return this.state
  }

  #keep(): void { saveVoiceSettings(this.#settings, this.#store === undefined ? browserStore() : this.#store) }

  #emit<K extends keyof MicEvents>(type: K, detail: MicEvents[K]): void {
    this.dispatchEvent(new CustomEvent(type, { detail }))
  }
}

const noop = (): void => {}

/**
 * The phase and the words for a getUserMedia refusal (DOMException names, as the browsers raise them), in the place's
 * words (micWords): a browser's name the browser, an app's the app and the system's settings.
 */
export function refusal(e: unknown, place: MicPlace = 'browser'): [MicPhase, string] {
  const name = typeof e === 'object' && e !== null && 'name' in e ? String((e as { name: unknown }).name) : ''
  const message = e instanceof Error ? e.message : String(e)
  const words = micWords(place)
  switch (name) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
      return ['blocked', words.blocked]
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return ['unavailable', words.absent]
    case 'NotReadableError':
    case 'TrackStartError':
      return ['error', 'the microphone is in use by another program']
    case 'SecurityError':
      return ['unavailable', words.insecure]
    case 'OverconstrainedError':
      return ['error', 'no microphone matched what was asked']
    default:
      return ['error', `the microphone could not be opened: ${message}`]
  }
}

/** The console's `mic` lines over the microphone. */
export function voiceStatus(m: Microphone, speaking: boolean, recognition: string): string[] {
  const s = m.state
  return [
    `mic       ${s.phase}${s.detail ? ` · ${s.detail}` : ''}`,
    `pill      ${pillWord(s.phase, speaking, m.silent, m.hushed)}${s.phase !== 'listening' ? '' : m.silent ? ` · ${m.silentDetail}` : m.hushed ? ` · ${m.hushedDetail}` : ''}  (V, R3, the pill or the Menu mute and unmute; mic on|off here)`,
    `detector  ${m.path === 'worklet' ? 'audio worklet' : m.path === 'page' ? 'on the page' : 'none'}${m.open ? m.speech ? ' · hearing you' : ' · the room' : ''}`,
    `boot      ${m.opensAtBoot() ? 'opens at boot' : 'off until pressed'}  (kept switch ${m.settings().kept ? m.settings().on ? 'on' : 'muted' : 'none'}; ${m.place === 'browser' ? 'the default' : 'the app\'s default'} ${micDefault(m.place) ? 'open' : 'off'})`,
    `words     ${recognition}`,
  ]
}
