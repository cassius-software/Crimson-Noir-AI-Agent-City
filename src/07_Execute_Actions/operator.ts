// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the Ring-0 operator tier behind `operator unlock`: the SimControls
 * contract the engine fulfils, the deep-frozen ScriptApi facade a script sees (SimControls minus the
 * harness-only sensing blind, and structurally nothing else: no laws, no Bouncer, no Sanctuary, no crowd
 * nudge, no world), the sandboxed script runner behind `run <skill>: <js>`, the API text behind `api`, and the
 * factory that builds the bridge's `operator` surface for the engine. Every script goes through the capability
 * gateway the host hands in (SkillGate: 08_Swarm/taskRouter.ts over the recruiter, not imported here): it runs only
 * while someone tethered to the operator has the skills it names, over a facade whose every call is checked against
 * that tether, and it is stopped the moment the tether breaks. A prompt to the local model (`ask <skill>: …`,
 * Mind: 09_Cognition/localCompute.ts, handed in the same way) goes through the same gate: it is answered for the
 * people it is bound to, with what they remember (Diary: 08_Swarm/memory.ts), streamed while they stay, and cut off
 * with them. Speech (`say <skill>: …`, Voice: 09_Cognition/localSpeech.ts; SpeechOut: the engine's soundscape) is
 * said by the person it is bound to, from where they stand, and cut mid-word when they are left behind. Every vehicle
 * command a script issues still goes through Fleet's vetting; the facade only forwards plain numbers and strings.
 * Before any model is asked, the Ring-0 action gate (02_Define_The_Rules/ring0Gate.ts admitAsk) holds the ask to the
 * Zeroth Law: the page contained (what the host vouches through `contained`), the model on this machine or none, the
 * tier unlocked; the keeper of city actions (acts.ts) asks the same gate before a proposal is shown and before it runs.
 * What breaks if it is removed? `operator`, `run`, `ask`, `say`, `api`, `get`, `set` and `harness` have nothing
 * behind them, and the engine has no contract to implement.
 */
import { DISENGAGED, HOLD_REACH, disengaged, lonelyTail, openShield, screen } from '../02_Define_The_Rules/conduct.ts'
import { CHECKS, admitAsk, sentence as lawSentence, type Vouched } from '../02_Define_The_Rules/ring0Gate.ts'

/** The gate's fifteen checks by name, in its order (ring0Gate.ts CHECKS), for a reader that may not hold the gate itself (the first walk's seal). */
export const GATE_CHECK_NAMES: readonly string[] = Object.freeze(CHECKS.map((c) => c.name))
import type { CrowdStats } from '../03_Spawn_Agents/crowdCompute.ts'
import type { KernelStats, QualityState, SipocSnapshot } from '../05_Observe_Environment/telemetry.ts'
import type { EliteWrites, OperatorBridge } from './terminal/bridge.ts'
import { sha256 } from '../02_Define_The_Rules/integrity.ts'
import { asksForChange, hasWords, parseAction, type CityKnobs } from '../06_Make_Decisions/actions.ts'
import type { AuditEntry, verifyChain } from '../02_Define_The_Rules/guardrails.ts'
import { createActs, PROPOSAL_WAITING } from './acts.ts'
import { harnesses, runHarness, type HarnessReport } from './harness.ts'
import type { AgentContext } from '../08_Swarm/shortTerm.ts'
import { createSwarm } from '../08_Swarm/orchestrator.ts'
import {
  FEATURES, NO_STEERING, about as featuresAbout, activations, clampFeature, featureById, featureLines, knobEffects, readingsOf,
  release as releaseFeature, steer as steerFeature, steeringLines, type FeatureDef, type Steering,
} from '../09_Cognition/features.ts'
import { personAbout } from '../09_Cognition/personFeatures.ts'
import { readBrain } from '../09_Cognition/brainReadout.ts'
export type { AgentContext } from '../08_Swarm/shortTerm.ts'

/** What the ENGINE provides (engine.ts implements it). Rich enough for scripts and harnesses. */
export interface SimControls {
  clock: { hours(): number; set(hours: number): void }
  quality: { state(): QualityState; set(tier: number | 'auto'): void }
  avatar: {
    /** Where the avatar stands (feetY: the feet's height, 0 on the ground, the deck's height on the pier). */
    position(): { x: number; z: number; heading: number; feetY: number }
    teleport(x: number, z: number, yaw?: number): void
    interact(): void
    /** Walks at (vx, vz) m/s (the physics realm caps it at a run) for `ms` (default 1000, at most 10 000); walk(0, 0) stops. On foot only. */
    walk(vx: number, vz: number, ms?: number): void
  }
  vehicles: {
    count(): number
    state(i: number): { x: number; z: number; heading: number; speed: number; mode: 'ai' | 'player' | 'parked'; suv: boolean }
    setMode(i: number, mode: 'ai' | 'parked'): void
    recover(i: number, x?: number, z?: number, heading?: number): void
    /** Player-style intent for vehicle i (throttle −1..1, brake m/s², steer rad) — vetted by the Bouncer like any other. */
    intent(i: number, throttle: number, brake: number, steer: number): void
    nearest(x: number, z: number): number
  }
  /** Bounded, engine-defined keys (e.g. 'car.power', 'car.drag'); throws on an unknown key or out of bounds. */
  physics: { tune(): Record<string, number>; set(key: string, value: number): void }
  /** e.g. 'light.haze', 'light.exposure', 'light.sun', 'light.fill', 'volumetrics.strength'. */
  shaders: { uniforms(): Record<string, number>; set(key: string, value: number): void }
  crowd: {
    stats(): CrowdStats
    cull(c: { lodDistance?: number; nearRadius?: number; density?: number; maxDistance?: number }): void
    /** Where every pedestrian stood in the newest reading, x then z for each (index 0 is the player's own body); a copy. Empty before the first reading. */
    positions(): Float32Array
  }
  kernel: { stats(): KernelStats; /** HARNESS-ONLY: blinds the fleet's person sensing for ≤ ttlMs so a harness can prove the Sanctuary alone. */ blindSensing(on: boolean, ttlMs?: number): void }
  snapshot(): SipocSnapshot
}

/** What SCRIPTS see: SimControls minus kernel.blindSensing (and never laws/bouncer/sanctuary). Deep-frozen facade. */
export type ScriptApi = Omit<SimControls, 'kernel'> & { kernel: { stats(): KernelStats } }

export interface ExecResult {
  value: string
  logs: string[]
  error?: string
  ms: number
  /** The script produced no value (undefined): `value` spells it, but there is nothing to print. A string "undefined" carries no flag. */
  empty?: true
}

/** The capability gateway's three states (08_Swarm/taskRouter.ts), as the operator tier reports a script's. */
export type RunState = 'Authorized' | 'Rejected' | 'Aborted'

/** A tether a script is bound to, as the gateway reports it: the person, the recruitment, the skills they bring. */
export interface GateTether {
  readonly agent: number
  readonly serial: number
  readonly skills: readonly string[]
}

/** A script's hold on its tethers (the gateway's Lease). */
export interface GateLease {
  /** Aborted the moment a bound tether breaks. */
  readonly signal: AbortSignal
  readonly bound: readonly GateTether[]
  readonly held: boolean
  /** Runs `act` in the same step as a check of the newest copy of the swarm; throws instead once the lease is gone. */
  use<R>(act: () => R): R
}

/** The gateway's final word on a script. */
export type GateVerdict<T> =
  | { readonly state: 'Authorized'; readonly outcome: { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: unknown } }
  | { readonly state: 'Rejected' | 'Aborted'; readonly message: string }

export interface GateHandle<T> {
  readonly state: RunState
  readonly lease: GateLease | null
  readonly verdict: Promise<GateVerdict<T>>
}

/**
 * The capability gateway as the operator tier uses it: 08_Swarm/taskRouter.ts's TaskRouter over the recruiter,
 * handed in by the host (App.tsx). This tier knows only this shape; the host's compiler checks that the gateway fits.
 */
export interface SkillGate {
  submit<T>(requires: readonly string[], task: (lease: GateLease) => T | PromiseLike<T>): GateHandle<T>
}

/** A script's outcome under the gateway. */
export interface RunResult extends ExecResult {
  readonly state: RunState
  /** Rejected or Aborted: the gateway's reason (what nobody tethered has, or which tether broke). */
  readonly reason?: string
}

/** A script handed to the gateway: its state now, who it is bound to, and its outcome later. */
export interface GatedRun {
  /** Decided at submission: Authorized (running under its lease) or Rejected (it never ran). */
  readonly state: RunState
  /** The tethers it is bound to (none unless Authorized). */
  readonly bound: readonly GateTether[]
  /** Settles once and never rejects: the script's result, or why it did not run or was stopped. */
  readonly result: Promise<RunResult>
}

/** A piece of a model's answer as it streams in: a token of its thinking, or text of the answer. */
export interface Piece {
  readonly kind: 'thinking' | 'text'
  readonly text: string
}

/** A model's finished answer: its text, how many pieces it thought, how many tokens it wrote, why it stopped. */
export interface Answer {
  readonly text: string
  readonly thinking: number
  readonly tokens: number
  /** 'stop' (it finished) or 'length' (it reached the token limit), as the server says. */
  readonly reason: string
  /** The SHA-256 of the exact system prompt sent (02_Define_The_Rules/integrity.ts), so an audit can prove what the model was given. */
  readonly promptHash?: string
  /**
   * The script answered in place of a model that did not (09_Cognition/scripted.ts withScriptedFallback): why the model
   * did not, in one line. Absent for a model's answer, and for the scripted provider the operator chose.
   */
  readonly standIn?: string
  /** Tokens a second as the server timed its own writing (Ollama's eval_count over eval_duration); absent when it does not say. */
  readonly pace?: number
}

/**
 * The local model as the operator tier uses it: 09_Cognition/localCompute.ts, handed in by the host (App.tsx) like
 * the gate. This tier knows only this shape. `answer` speaks for the tethers it is given, streams through `onPiece`
 * and stops the moment `signal` aborts.
 */
export interface Mind {
  /**
   * `think`: the model reasons before it answers (absent: the server's own default). `api`: the wire format the server
   * is spoken to in (absent: the mind has one only). `provider`: which model provider answers (absent: the mind has one
   * only); `key`: the network provider's key, masked (null: none set); `effort`: how hard it works (absent: its default).
   * `runtime` and `storage`: for a model run in this page (09_Cognition/inPage.ts), what runs it and how, and where its
   * file is kept, one line each (absent for a model behind a server); `runtime` for the model the app runs itself
   * (09_Cognition/nativeMind.ts): how it ran the last answer.
   */
  settings(): { server: string; model: string | null; think?: boolean; api?: string; provider?: string; key?: string | null; effort?: string; cache?: string; fallback?: string; scripted?: string; auto?: string; found?: string; resolved?: string; runtime?: string; storage?: string; fit?: string }
  setServer(url: string): string
  setModel(name: string): string
  /** Whether the model reasons before it answers; returns the new value. Absent: the mind has no such switch. */
  setThink?(on: boolean): boolean
  /** The wire format (09_Cognition/localCompute.ts WireFormat); returns the new one. Absent: the mind has one only. */
  setApi?(format: string): string
  /** The provider that answers (09_Cognition/router.ts Provider); returns the new one. Absent: the mind has one only. */
  setProvider?(name: string): string
  /** The network provider's key (empty clears it); returns it masked. Absent: no provider takes a key. */
  setKey?(key: string): string | null
  /** The network provider's effort (empty clears it); returns it. Absent: no provider takes one. */
  setEffort?(level: string): string | null
  /** The GPUs' memory for auto's Ollama model (09_Cognition/router.ts setVram). Absent: nothing on this page sizes a model by the GPU. */
  setVram?(value: string): string
  /**
   * One line: the provider and, when given, its server and (the network provider's) key; returns what the provider
   * is and what was set (09_Cognition/router.ts connect). Absent: the mind has one provider only.
   */
  connect?(provider: string, url?: string, key?: string): string
  installed(signal?: AbortSignal): Promise<string[]>
  answer(req: AnswerRequest, onPiece: (p: Piece) => void): Promise<Answer>
}

/**
 * What a mind is asked: the people bound, the prompt, the signal that cuts it off, what each remembers of the operator
 * (the swarm's long-term ledger, Memories) and, when the host senses it, where each stands and what just happened to
 * them (08_Swarm/shortTerm.ts AgentContext). Every provider renders these into one system prompt the same way.
 */
export interface AnswerRequest {
  tethers: readonly GateTether[]
  prompt: string
  signal: AbortSignal
  memories?: readonly Memories[]
  context?: readonly AgentContext[]
  /**
   * The operator's steering (09_Cognition/features.ts steeringLines): fixed lines every provider puts in the system
   * prompt after the expertise; absent when nothing is steered, so the prompt is then as it was.
   */
  steering?: readonly string[]
  /**
   * A conversation (Sloane's chat, onboarding/voice.ts sloaneChat): every provider sends the talk prompt
   * (09_Cognition/localCompute.ts TALK_PROMPT, through systemFor) instead of the base reality, since a conversation is
   * bound to no one, carries no steering and never acts. Absent or false: the prompt is as it was.
   */
  talk?: boolean
  /**
   * The console's ask, and one that reads as a request for a change to the city (06_Make_Decisions/actions.ts
   * asksForChange): every provider then tells the model the city action rules (ACTION_RULES, through systemFor), and
   * the scripted provider ends its answer with its line. Absent or false: no prompt teaches the line, and the
   * operator tier does not read one.
   */
  act?: boolean
  /**
   * This request's own phase until its first word, as the model in this page reports it (09_Cognition/inPage.ts: its
   * turn behind another answer, its load, the share of the prompt read), and null once the first word comes or the
   * request ends. Only that provider reports one; a listener that throws costs the answer nothing. Absent: none.
   */
  onPhase?: (phase: string | null) => void
}

/** What one of the people an answer speaks for remembers of the operator (Diary.recall), oldest first. */
export interface Memories {
  readonly agent: number
  readonly lines: readonly string[]
}

/**
 * The local speech server as the operator tier uses it: 09_Cognition/localSpeech.ts, handed in by the host like the
 * mind. `synthesize` resolves with the audio's bytes and stops the moment `signal` aborts. `auto`: answers to `ask`
 * are spoken as well.
 */
export interface Voice {
  /** `provider`: which speech provider answers (absent: the voice has one only); `key`: a network provider's key, masked (null: none kept). */
  settings(): { server: string; model: string | null; voice: string | null; auto: boolean; provider?: string; key?: string | null }
  setServer(url: string): string
  setModel(name: string): string
  setVoice(name: string): string
  setAuto(on: boolean): boolean
  /** Chooses the provider (absent: the voice has one only). */
  setProvider?(name: string): string
  /** Keeps a network provider's key on the page (empty or 'none' clears it); returns it masked (absent: no provider takes one). */
  setKey?(key: string): string | null
  voices(signal?: AbortSignal): Promise<string[] | null>
  /** The audio for `text`, in the chosen voice, or in `voice` (a hired agent's own) when given. */
  synthesize(text: string, signal: AbortSignal, voice?: string): Promise<ArrayBuffer>
}

/** Decoded speech, ready to play (opaque to this tier): how long it lasts. */
export interface SpeechClip {
  readonly seconds: number
}

/** Speech playing: when it is over, and the way to stop it. */
export interface Utterance {
  /** Resolves when the clip has played to its end or was stopped; never rejects. */
  readonly ended: Promise<void>
  /** Fades the speech out now; idempotent. */
  stop(): void
}

/**
 * Where speech is heard: the city's soundscape (engine.ts speechOut; the engine holds no network code). It places a
 * voice at a pedestrian's head and keeps it there as they walk.
 */
export interface SpeechOut {
  /** Decodes the audio a speech server sent; rejects when it is not audio or the city's sound is off. */
  decode(bytes: ArrayBuffer): Promise<SpeechClip>
  /**
   * Starts `clip` at pedestrian `agent`'s head at once (synchronous); throws when it cannot sound. It cuts any other.
   * `text` is what the clip says (already screened), for the soundscape's captions; it reaches no speech server.
   */
  play(clip: SpeechClip, agent: number, text?: string): Utterance
}

/**
 * The swarm's memory as the operator tier uses it (08_Swarm/memory.ts SwarmMemory.diary), handed in by the host: what
 * a person remembers, as lines a prompt can carry, and a note of what a task did with the people it was bound to.
 */
export interface Diary {
  recall(agent: number): readonly string[]
  /**
   * `at`: when the task began, ms since the epoch (it is noted when it ends, but belongs where it began). `promptHash`:
   * an ask's, the SHA-256 of the exact system prompt the model was given (AskResult.promptHash), for the audit.
   * `outcome`: how an Authorized task ended (taskOutcome), what the swarm's memory learns from.
   */
  note(bound: readonly GateTether[], kind: 'run' | 'ask' | 'say', skills: readonly string[], text: string, state: RunState, at: number, promptHash?: string, outcome?: Outcome): void
}

/**
 * How an Authorized task ended, in the few words the swarm's memory learns from (08_Swarm/memory.ts rewardOf):
 * an ask answered, cut at the token limit, stopped by the operator, or failed by its server; a script that ran
 * through or threw; a line said to the end. A Rejected or Aborted task has none: the agent was not at fault.
 */
export type Outcome = 'answered' | 'cut' | 'stopped' | 'failed' | 'ok' | 'error' | 'said'

/** The outcome of a finished ask, run or say (undefined unless Authorized). Pure. */
export function taskOutcome(r: AskResult | RunResult | SayResult): Outcome | undefined {
  if (r.state !== 'Authorized') return undefined
  if ('stopped' in r && r.stopped) return 'stopped'
  if ('done' in r || 'thinking' in r) {
    const a = r as AskResult
    if (a.error !== undefined) return 'failed'
    return a.done === 'length' ? 'cut' : 'answered'
  }
  if ('value' in r) return r.error !== undefined ? 'error' : 'ok'
  return r.error !== undefined ? 'failed' : 'said'
}

/** What the host hands the operator tier besides the gate and the mind; each is optional (the tier says what is missing). */
/** Where the host keeps the elite tier's passphrase record (a salted hash, never the words): one string, or none yet. */
export interface EliteVault {
  load(): string | null
  save(value: string): void
}

/** What `ring0 unlock --elite` prints: what is open now, and what stays in force and out of reach. */
export const ELITE_BANNER: readonly string[] = Object.freeze([
  'Ring-0 elite tier unlocked for this console session.',
  "Open now: Crimson Noir Script's writes (tune, intent, cull, steer), each through the operator's own facade, with raised limits.",
  'Still in force, out of reach: the three laws and the Bouncer in the physics realm (a car intent is vetted as the',
  "wheel's is), the Sanctuary, the Ring-0 auditor and the 14A screen. No write here can reach or alter any of them.",
  "Type 'ring0 lock' to close this tier; 'operator lock' closes both.",
])

/** Wrong passphrases in a row the elite tier takes before it refuses until the operator tier is locked and unlocked again. */
const ELITE_MAX_WRONG = 5

export interface Senses {
  /** Where the host keeps the elite tier's passphrase record; absent when the page cannot keep one (the tier then cannot open). */
  readonly vault?: EliteVault
  readonly voice?: Voice
  readonly speech?: SpeechOut
  readonly diary?: Diary
  readonly awareness?: Awareness
  /** What each pedestrian is measured doing (09_Cognition/personFeatures.ts over the page's crowd frames), for the feature inspector's `person` and `people`. */
  readonly people?: PeopleSense
  /** The voice a hired agent speaks in (08_Swarm/roster.ts), or null for the chosen one. */
  readonly voiceOf?: (agent: number) => string | null
  /** The name a hired agent goes by (08_Swarm/roster.ts), or null when they have none. */
  readonly nameOf?: (agent: number) => string | null
  /** The two city knobs an allowed action may turn that are not facade leaves: rain mode and the sound. */
  readonly city?: CityKnobs
  /**
   * What the host vouches to the Ring-0 action gate: the page's outbound primitives are held to this machine
   * (02_Define_The_Rules/airgap.ts airgapInstalled on the page's global). Left out, the host has vouched nothing, and the
   * gate admits no ask and no action: it fails closed.
   */
  readonly contained?: () => boolean
}

/**
 * The swarm's here and now as the operator tier uses it (08_Swarm/shortTerm.ts over the engine's readings, handed in by
 * the host like the diary): where a person stands and what just happened to them, for a prompt; and a note of a moment
 * between them and the player (what was asked, what was said), kept for the next few prompts only.
 */
export interface Awareness {
  /** Where `agent` stands and the last few moments with them, or null when nothing is known. */
  context(agent: number): AgentContext | null
  /** Notes a moment between `agent` and `who` (what was said or done), now, where they stand. */
  remember(agent: number, who: string, what: string): void
}

/**
 * The crowd's per-person readings as the feature inspector reads them (09_Cognition/personFeatures.ts PersonReadings,
 * kept by the host over the crowd frames it already receives): read-only, every row formatted.
 */
export interface PeopleSense {
  /** One person's card: who and what they are measured doing, then a row per reading over its threshold; null when nothing is known of them. */
  lines(agent: number): string[] | null
  /** The crowd's rows: how many were measured, then each reading's share of them, the stuck ones named. */
  crowdLines(): string[]
}

/** What a say ended as. */
export interface SayResult {
  readonly state: RunState
  /** Authorized: who spoke (the first tether the text is bound to). */
  readonly speaker?: GateTether
  /** Authorized and synthesized: the clip's length, seconds. */
  readonly seconds?: number
  /** Rejected or Aborted: the gateway's reason. */
  readonly reason?: string
  /** Authorized, but not spoken to the end: why (the speech server, the soundscape, or the operator's stop). */
  readonly error?: string
  readonly stopped?: true
  /** Authorized, but not said at all: the 14A screen (02_Define_The_Rules/conduct.ts) found the text inadmissible. */
  readonly silent?: true
  readonly ms: number
}

/** A text handed to the gateway to be said aloud: its state now, who it is bound to, the outcome later. */
export interface GatedSay {
  readonly state: RunState
  readonly bound: readonly GateTether[]
  /** Settles once and never rejects. */
  readonly result: Promise<SayResult>
}

/** The local speech server as configured, and what it says it has. */
export interface VoiceStatus {
  readonly server: string
  readonly model: string | null
  readonly voice: string | null
  readonly auto: boolean
  /** The provider that answers (absent: the voice has one only); a network provider's key, masked. */
  readonly provider?: string
  readonly key?: string | null
  /** The voices the server lists; null when it keeps no list, or did not answer (`error` then says why). */
  readonly voices: readonly string[] | null
  readonly error?: string
  /** Whether something is being said now. */
  readonly speaking: boolean
}

/** Longest text said at once, characters (09_Cognition/localSpeech.ts SPEECH_CHARS; operator.test.ts pins them). */
export const SAY_CHARS = 1200

/**
 * The most times the console's ask puts its one request to the model (gatedAsk with a guard): a whole answer with no
 * words outside its ACTION line is set aside and the same request asked again, inside the same task and lease.
 */
export const ASK_TRIES = 3

/** Longest first line of a try set aside that the console quotes, characters (AsideTry.line). */
export const ASIDE_QUOTE = 60

/** One try of the console's ask set aside for want of words (AskResult.tries). */
export interface AsideTry {
  readonly text: string
  readonly tokens: number
  /** From the request to the answer's end, ms. */
  readonly ms: number
  /** Its first line that holds anything, as the console quotes it: cut at ASIDE_QUOTE, screened by 14A, or empty. */
  readonly line: string
}

/** What an ask ended as. */
export interface AskResult {
  readonly state: RunState
  /** The answer's text: all of it, or what arrived before it was stopped, aborted or failed. */
  readonly text: string
  /** Being said aloud as well (Voice auto): how that ends. */
  readonly speech?: Promise<SayResult>
  /** Pieces of thinking that arrived. */
  readonly thinking: number
  /** Rejected or Aborted: the gateway's reason. */
  readonly reason?: string
  /** Authorized, but no whole answer: why (the server's failure, or the operator's stop), in one line. */
  readonly error?: string
  readonly stopped?: true
  /** Authorized and answered: why the model stopped ('stop', or 'length' at the token limit), and its tokens. */
  readonly done?: string
  readonly tokens?: number
  /** Authorized and answered: the SHA-256 of the exact system prompt the model was given (Answer.promptHash), for the audit. */
  readonly promptHash?: string
  /** Authorized, but the agent did not engage (the 14A screen, or the model's own refusal): no reply. */
  readonly disengaged?: true
  /** Authorized and answered by the script in place of a model that did not (Answer.standIn): why the model did not. */
  readonly standIn?: string
  readonly ms: number
  /**
   * The console's ask only, on an ask that asked for no change (06_Make_Decisions/actions.ts asksForChange false):
   * the ACTION line the answer had anyway, wherever it stood, taken out of the text and never read, so nothing was
   * proposed. With two or more, the one the parser names (all of them are taken out). The console quotes it in a
   * line of its own, so it is screened by 14A again on its own: a line the screen refuses there (a phrase that
   * shielded a word across the line break is cut in two) is `an action line`, never quoted.
   */
  readonly unread?: string
  /**
   * The console's ask only: the tries set aside before the answer came, in order, each one a whole answer with no
   * words outside its ACTION line (06_Make_Decisions/actions.ts hasWords; gatedAsk with a guard): its text, tokens
   * and time, and `line`, its first line as the console quotes it (cut at ASIDE_QUOTE characters and screened by 14A;
   * empty when nothing can be quoted). None of it was shown, said, remembered or read. Absent when the first try had
   * words. With `error` and `done` both set, the last of them ended the ask: no try was left, or the gate refused
   * another.
   */
  readonly tries?: readonly AsideTry[]
  /**
   * The console's ask only: the try that answered wrote text with no words and was not asked again (cut at the
   * token limit, declined, or the script's), so that text was held and never shown: `text` is empty, though the
   * model wrote.
   */
  readonly withheld?: true
  /** The console's ask only: the city action the answer proposed (now waiting for the operator's OK), or the line refused and why. */
  readonly act?:
    | { readonly kind: 'proposed'; readonly seq: number; readonly who: string; readonly sentence: string; readonly note?: string; readonly line: string }
    | { readonly kind: 'refused'; readonly reason: string; readonly line?: string; readonly told?: number }
}

/** Who decided a proposed city action: the console line, the card, a host through the bridge, or the gateway itself. */
export type ActBy = 'console' | 'card' | 'host' | 'gateway'

/** A proposed city action waiting for the operator's OK (acts.ts; one at a time). */
export interface PendingAct {
  readonly seq: number
  /** `Mara (agent 17, Design)` when hired, else `agent 17 (Design)`. */
  readonly who: string
  readonly agent: number
  readonly serial: number
  readonly skills: readonly string[]
  readonly verb: string
  readonly canonical: string
  /** The city's own words for it: `set the clock to 22:00`. */
  readonly sentence: string
  readonly note?: string
  readonly since: number
}

/** How a proposed city action ended, and the line that says so. */
/** How a proposal ended: done, failed, refused by a person, denied by the Ring-0 action gate after a person allowed it (`line` names the law), withdrawn, or aborted with its tether. */
export type ActEnd = { readonly state: 'done' | 'failed' | 'refused' | 'denied' | 'withdrawn' | 'aborted'; readonly line: string }

/** What a follower of the proposals sees: one proposed, one allowed, one ended. */
export type ActEvent =
  | { readonly kind: 'proposed'; readonly act: PendingAct }
  | { readonly kind: 'allowed'; readonly act: PendingAct; readonly by: ActBy }
  | { readonly kind: 'ended'; readonly act: PendingAct; readonly end: ActEnd; readonly by: ActBy }

/** The proposed city actions as the console, the card and a host see them (terminal/bridge.ts `operator.acts`). */
export interface ActsBridge {
  /** The proposal waiting for the operator's OK, or null; readable any time, locked too. */
  pending(): PendingAct | null
  /** Calls `fn` on every proposal, decision and end; returns the unsubscribe. Readable any time. */
  follow(fn: (ev: ActEvent) => void): () => void
  /** Allows the waiting proposal: it runs once under the proposer's lease. Throws while locked, or when none waits. */
  allow(by?: ActBy): { act: PendingAct; result: Promise<ActEnd> }
  /** Refuses the waiting proposal (the proposer is told next time). Throws while locked, or when none waits. */
  refuse(by?: ActBy): PendingAct
  /** The hash-chained trail of every proposal, decision and end on this page. */
  log(): readonly AuditEntry[]
  verify(): ReturnType<typeof verifyChain>
  /** The catalogue, one row per verb; documentation, no unlock. */
  list(): readonly string[]
}

/** A prompt handed to the gateway: its state now, who it is bound to, the answer as it streams, the outcome later. */
export interface GatedAsk {
  readonly state: RunState
  readonly bound: readonly GateTether[]
  /** Calls `fn` with each piece of the answer as it arrives (only while the lease holds); returns the unsubscribe. */
  follow(fn: (p: Piece) => void): () => void
  /** Settles once and never rejects. */
  readonly result: Promise<AskResult>
}

/** The local model server as configured, and what it says it has (null, with the reason, when it did not answer). */
export interface MindStatus {
  readonly server: string
  readonly model: string | null
  /** The model reasons before it answers (absent: the mind has no such switch). */
  readonly think?: boolean
  /** The wire format the server is spoken to in (absent: the mind has one only). */
  readonly api?: string
  /** The provider that answers (absent: the mind has one only); the network provider's key, masked; its effort. */
  readonly provider?: string
  readonly key?: string | null
  readonly effort?: string
  /** The prompt-prefix page table's counts, one line (absent: the mind keeps none, or has paged nothing yet). */
  readonly cache?: string
  /** The cloud fallback throttle's state, one line (09_Cognition/cloudFallback.ts; absent: the mind has none in front of it). */
  readonly fallback?: string
  /** Answers the script gave because no backend was answering, one line (09_Cognition/scripted.ts; absent until one has). */
  readonly scripted?: string
  /** Under the auto provider: what it found answering, or that it has not looked yet, one line (09_Cognition/router.ts). */
  readonly auto?: string
  /** Under auto with the GPUs' memory given: how big a model it gives Ollama and why, one line (09_Cognition/modelFit.ts fitLine). */
  readonly fit?: string
  /** The model the server's placeholder name stood for at the last answer (09_Cognition/localCompute.ts ANY_MODEL). */
  readonly resolved?: string
  /** A model run in this page (or by the app itself: runtime only): what runs it and how, and where its file is kept, one line each (absent for a server). */
  readonly runtime?: string
  readonly storage?: string
  /** Which brain Sloane is using and how her default model stands, one plain line (09_Cognition/brainReadout.ts where; absent until the page binds a readout). */
  readonly brain?: string
  readonly installed: readonly string[] | null
  readonly error?: string
}

/** A script that has not finished by then is abandoned (its timers are cleared) and reported as timed out. */
export const DEFAULT_TIMEOUT_MS = 30_000
/** Longest `value` a script result carries; anything longer is cut with an ellipsis. */
const MAX_VALUE_CHARS = 16_384
type CullKey = 'lodDistance' | 'nearRadius' | 'density' | 'maxDistance'
const CULL_KEYS: ReadonlySet<string> = new Set<CullKey>(['lodDistance', 'nearRadius', 'density', 'maxDistance'])
const isCullKey = (k: string): k is CullKey => CULL_KEYS.has(k)

/**
 * A finite number from a script's argument: a number, or a numeric string. Anything else (NaN, Infinity,
 * undefined, null, booleans, objects) is a TypeError here, because the engine does not guard every path:
 * NaN hours break the sun, a NaN pose puts a Rapier body or the avatar's head at NaN.
 */
function num(v: unknown, what: string): number {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN
  if (!Number.isFinite(n)) throw new TypeError(`${what} must be a finite number`)
  return n
}
const opt = (v: unknown, what: string): number | undefined => (v === undefined ? undefined : num(v, what))
const copy = <T extends object>(o: T): T => ({ ...o })
const now = (): number => (typeof performance === 'undefined' ? Date.now() : performance.now())

/** Freezes every object and function reachable through own properties (the facade holds no cycles). */
function deepFreeze<T>(value: T): T {
  if ((typeof value === 'object' && value !== null) || typeof value === 'function') {
    Object.freeze(value)
    for (const key of Reflect.ownKeys(value as object)) deepFreeze((value as Record<PropertyKey, unknown>)[key])
  }
  return value
}

/**
 * The facade scripts get as `sim`. Every member is a fresh arrow function forwarding validated plain
 * values (finite numbers, the two mode names) to the engine's SimControls, so no engine object, method
 * or `this` is reachable from it; objects the engine hands back are copied (the snapshot, which nests,
 * by structured clone, so a script never holds an object the HUD still reads). Frozen at every depth:
 * a script cannot add, replace or remove a member.
 */
export function scriptApi(sim: SimControls): ScriptApi {
  const api: ScriptApi = {
    clock: {
      hours: () => sim.clock.hours(),
      set: (hours) => sim.clock.set(num(hours, 'hours')),
    },
    quality: {
      state: () => copy(sim.quality.state()),
      set: (tier) => sim.quality.set(tier === 'auto' ? 'auto' : num(tier, "tier (or 'auto')")),
    },
    avatar: {
      position: () => copy(sim.avatar.position()),
      teleport: (x, z, yaw) => sim.avatar.teleport(num(x, 'x'), num(z, 'z'), opt(yaw, 'yaw')),
      interact: () => sim.avatar.interact(),
      walk: (vx, vz, ms) => sim.avatar.walk(num(vx, 'vx'), num(vz, 'vz'), opt(ms, 'ms')),
    },
    vehicles: {
      count: () => sim.vehicles.count(),
      state: (i) => copy(sim.vehicles.state(num(i, 'vehicle index'))),
      setMode: (i, mode) => {
        if (mode !== 'ai' && mode !== 'parked') throw new TypeError("mode must be 'ai' or 'parked'")
        sim.vehicles.setMode(num(i, 'vehicle index'), mode)
      },
      recover: (i, x, z, heading) => sim.vehicles.recover(num(i, 'vehicle index'), opt(x, 'x'), opt(z, 'z'), opt(heading, 'heading')),
      intent: (i, throttle, brake, steer) =>
        sim.vehicles.intent(num(i, 'vehicle index'), num(throttle, 'throttle'), num(brake, 'brake'), num(steer, 'steer')),
      nearest: (x, z) => sim.vehicles.nearest(num(x, 'x'), num(z, 'z')),
    },
    physics: {
      tune: () => copy(sim.physics.tune()),
      set: (key, value) => sim.physics.set(String(key), num(value, `physics.${String(key)}`)),
    },
    shaders: {
      uniforms: () => copy(sim.shaders.uniforms()),
      set: (key, value) => sim.shaders.set(String(key), num(value, `shaders.${String(key)}`)),
    },
    crowd: {
      stats: () => copy(sim.crowd.stats()),
      positions: () => Float32Array.from(sim.crowd.positions()),
      cull: (c) => {
        if (typeof c !== 'object' || c === null) throw new TypeError('cull takes an object of lodDistance, nearRadius, density, maxDistance')
        // The known keys, in the order the script wrote them; anything else is dropped.
        const clean: { [K in CullKey]?: number } = {}
        for (const k of Object.keys(c)) if (isCullKey(k) && c[k] !== undefined) clean[k] = num(c[k], `cull.${k}`)
        sim.crowd.cull(clean)
      },
    },
    kernel: {
      stats: () => copy(sim.kernel.stats()),
    },
    // Plain data by contract (SipocSnapshot), so the clone never throws; it isolates nested objects the engine keeps.
    snapshot: () => structuredClone(sim.snapshot()),
  }
  return deepFreeze(api)
}

// ---------------------------------------------------------------------------------------------------
// Script runner

/** A compiled script: `sim`, `console`, `sleep` and `signal` are its whole scope beyond the language's globals. */
type Compiled = (sim: ScriptApi, console: object, sleep: (ms: number) => Promise<void>, signal: AbortSignal) => Promise<unknown>

const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor as new (...args: string[]) => Compiled

class TimeoutError extends Error {
  override readonly name = 'TimeoutError'
}

/** Numbers JSON cannot carry, functions and bigints become readable strings instead of null. */
function replacer(_key: string, v: unknown): unknown {
  if (typeof v === 'number' && !Number.isFinite(v)) return String(v)
  if (typeof v === 'bigint') return `${v}n`
  if (typeof v === 'function') return `[Function ${v.name || 'anonymous'}]`
  return v
}

/** One line for a script value: strings as they are, objects as JSON (parseable by `get`), the rest as JS would print it. */
export function formatValue(v: unknown): string {
  if (v === undefined) return 'undefined'
  if (typeof v === 'string') return clip(v)
  if (typeof v === 'function') return `[Function ${v.name || 'anonymous'}]`
  if (typeof v === 'bigint') return `${v}n`
  if (typeof v === 'symbol') return v.toString()
  if (v instanceof Error) return describe(v)
  if (typeof v !== 'object' || v === null) return String(v)
  try {
    const json = JSON.stringify(v, replacer)
    return clip(json === undefined ? String(v) : json)
  } catch {
    return clip(String(v))
  }
}

const clip = (s: string): string => (s.length > MAX_VALUE_CHARS ? `${s.slice(0, MAX_VALUE_CHARS)}…` : s)

/** `Name: message` for errors, String() for anything else thrown. */
export function describe(e: unknown): string {
  if (e instanceof Error) return e.name && e.name !== 'Error' ? `${e.name}: ${e.message}` : e.message || e.name || 'Error'
  return String(e)
}

/** The script's `console`: every method captures a line; nothing reaches the browser console. */
function capture(logs: string[]): object {
  const line = (prefix: string) => (...args: unknown[]) => { logs.push(prefix + args.map(formatValue).join(' ')) }
  const quiet = () => {}
  return {
    log: line(''), info: line(''), debug: line(''), table: line(''), dir: line(''), trace: line(''),
    warn: line('warn: '), error: line('error: '),
    assert: (ok: unknown, ...args: unknown[]) => { if (!ok) logs.push(`assert: ${args.length ? args.map(formatValue).join(' ') : 'failed'}`) },
    count: quiet, group: quiet, groupEnd: quiet, time: quiet, timeEnd: quiet, clear: quiet,
  }
}

/**
 * Compiles a script as one expression (its value is the result), or, when that does not parse, as a
 * statement body where `return` gives the value. Strict mode either way.
 */
function compile(script: string): Compiled {
  try {
    return new AsyncFunction('sim', 'console', 'sleep', 'signal', `"use strict"; return (\n${script}\n);`)
  } catch (e) {
    if (!(e instanceof SyntaxError)) throw e
    return new AsyncFunction('sim', 'console', 'sleep', 'signal', `"use strict";\n${script}`)
  }
}

/**
 * Runs one script with `sim` (the ScriptApi facade), a capturing `console`, `sleep(ms)` and `signal` in
 * scope, async-aware (`await` is allowed at the top level), against a wall-clock timeout after which the
 * script is abandoned (its sleeps are cancelled). The moment `signal` aborts, the script is stopped: its
 * sleeps reject with the reason, and the result reports the abort without waiting for the script (with the
 * lines it logged until then). Never throws. This is the operator's own local page, like the browser's
 * devtools: the isolation here is structural (what `sim` can reach), not a security boundary.
 */
export async function exec(script: string, sim: ScriptApi, timeoutMs: number = DEFAULT_TIMEOUT_MS, signal: AbortSignal = new AbortController().signal): Promise<ExecResult> {
  // Stopped before it began: nothing is compiled, nothing runs.
  if (signal.aborted) return { value: '', logs: [], error: describe(signal.reason), ms: 0 }
  const logs: string[] = []
  const t0 = now()
  const limit = Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : DEFAULT_TIMEOUT_MS
  const timers = new Set<ReturnType<typeof setTimeout>>()
  const sleep = (ms: number): Promise<void> => new Promise((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason)
    const n = Number(ms)
    const stop = (): void => { clearTimeout(id); timers.delete(id); reject(signal.reason) }
    const id = setTimeout(() => { timers.delete(id); signal.removeEventListener('abort', stop); resolve() }, Number.isFinite(n) && n > 0 ? n : 0)
    timers.add(id)
    signal.addEventListener('abort', stop, { once: true })
  })
  let deadline: ReturnType<typeof setTimeout> | undefined
  let stopped: (() => void) | undefined
  // What the script logged by the time its result is decided: lines it logs later (if it keeps going) are not part of it.
  const lines = (): string[] => [...logs]
  try {
    const fn = compile(String(script))
    const run = Promise.resolve(fn(sim, capture(logs), sleep, signal))
    // The race may abandon `run`; its own rejection must not surface as unhandled.
    run.catch(() => {})
    const timeout = new Promise<never>((_, reject) => {
      deadline = setTimeout(() => reject(new TimeoutError(`script timed out after ${limit} ms`)), limit)
    })
    const aborted = new Promise<never>((_, reject) => {
      if (signal.aborted) return reject(signal.reason)
      stopped = () => reject(signal.reason)
      signal.addEventListener('abort', stopped, { once: true })
    })
    aborted.catch(() => {})
    const value = await Promise.race([run, timeout, aborted])
    if (value === undefined) return { value: 'undefined', logs: lines(), ms: now() - t0, empty: true }
    return { value: formatValue(value), logs: lines(), ms: now() - t0 }
  } catch (e) {
    return { value: '', logs: lines(), error: describe(e), ms: now() - t0 }
  } finally {
    if (deadline !== undefined) clearTimeout(deadline)
    if (stopped) signal.removeEventListener('abort', stopped)
    for (const id of timers) clearTimeout(id)
  }
}

/**
 * The facade a script under a lease gets as `sim`: the same members over the same ScriptApi, every call made through
 * the lease's `use`, so each one is checked against the newest copy of the swarm and made in that same step. Once the
 * tether breaks, or the run is over, every call throws instead of reaching the city. Plain arrows and plain objects,
 * frozen at every depth, like the facade it wraps.
 */
export function leasedApi(api: ScriptApi, lease: Pick<GateLease, 'use'>): ScriptApi {
  const wrap = (v: unknown): unknown => {
    if (typeof v === 'function') {
      const f = v as (...args: unknown[]) => unknown
      return (...args: unknown[]) => lease.use(() => f(...args))
    }
    if (typeof v === 'object' && v !== null) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, wrap(x)]))
    return v
  }
  return deepFreeze(wrap(api) as ScriptApi)
}

/**
 * A script through the capability gateway, with the skills it needs: decided at once. Rejected, it is never compiled
 * or run. Authorized, it starts in that same step, with the leased facade, the lease's `signal` and a `sleep` the
 * signal cancels. When a bound tether breaks, the result is Aborted at once, with the gateway's reason and whatever
 * the script logged before, and from then on the script cannot reach the city. Throws only if the gateway refuses the
 * request itself (no skill named).
 */
export function gatedExec(gate: SkillGate, skills: readonly string[], script: string, api: ScriptApi, timeoutMs: number = DEFAULT_TIMEOUT_MS): GatedRun {
  const run: { started?: Promise<ExecResult> } = {}
  const handle = gate.submit(skills, (lease) => (run.started = exec(script, leasedApi(api, lease), timeoutMs, lease.signal)))
  const result = handle.verdict.then(async (v): Promise<RunResult> => {
    if (v.state === 'Authorized') {
      const r: ExecResult = v.outcome.ok ? v.outcome.value : { value: '', logs: [], error: describe(v.outcome.error), ms: 0 }
      return { ...r, state: 'Authorized' }
    }
    // Aborted: the lines the script logged before its tether broke (it stops at once: its sleeps and sim calls refuse).
    const partial = v.state === 'Aborted' && run.started ? await run.started : null
    return { value: '', logs: partial ? partial.logs : [], ms: partial ? partial.ms : 0, state: v.state, reason: v.message }
  })
  return Object.freeze({ state: handle.state, bound: handle.lease?.bound ?? [], result })
}

/**
 * What the console's ask hands gatedAsk (operator.ts askThrough; a swarm step hands nothing). `act`: the ask reads as
 * a request for a change (06_Make_Decisions/actions.ts asksForChange), so the request carries AnswerRequest.act and
 * the model is told the city action rules. `again`: the gate asked once more (admitAsk, as before the first ask),
 * null when it still admits the ask, else the law's sentence; for an answer asked again.
 */
export interface AskGuard {
  readonly act: boolean
  readonly again: () => string | null
}

/**
 * The start of a line that more text may still make an ACTION line (06_Make_Decisions/actions.ts reads `action` or
 * `city action` after a list number and any decoration, as its CANDIDATE does): a guarded stream holds it until the
 * next word says, so `City ` or `ACTION ` is never shown ahead of a line that turns out to be all the answer had. A
 * separator or a catalogue word after the word makes the line one already, and any other word means it never will be.
 */
const MAYBE_ACTION = /^\s*(?:\d+[.)]\s+)?[\x60*_>"#\-\s]*(?:(?:city\s+)?action[\x60*_"]*\s*|(?:city\s+)?(?:a|ac|act|acti|actio)|c|ci|cit|city\s*)?$/i

/**
 * A try set aside as the console quotes it: its first line that holds anything, cut (never inside a character: a cut
 * that would split a surrogate pair drops its first half, as 06_Make_Decisions/intent.ts clean does), and only if
 * 14A passes it.
 */
const asideQuote = (text: string): string => {
  const first = text.split('\n').map((l) => l.trim()).find((l) => l.length > 0) ?? ''
  const q = first.length > ASIDE_QUOTE ? `${first.slice(0, ASIDE_QUOTE).replace(/[\uD800-\uDBFF]$/, '')}…` : first
  return q && screen(q).admissible ? q : ''
}

/**
 * A prompt through the capability gateway, answered by the local model for the people it is bound to: decided at once.
 * Rejected, the model is never asked. Authorized, the request starts in that same step, under a signal that aborts
 * when the tether breaks or when `stop` is called; each piece of the answer reaches the followers only through the
 * lease (checked and shown in one step), so nothing arrives once the tether is gone. Aborted keeps the text that came
 * before; a stop or a server failure is Authorized with the reason (the tether held). With a diary, the answer carries
 * what each bound person remembers; with a guard whose `act` holds, the request carries `act` (AskGuard).
 * With a guard (the console's ask), the text waits until it has words (`show`; thinking still flows at once),
 * and a whole answer with none outside its ACTION line is set aside, never shown, and the identical request put to
 * the model again under the same lease and stop, ASK_TRIES times at most, while the gate still admits the ask
 * (AskGuard.again); a cut, refused, disengaged or stand-in answer is never asked again. Every try set aside is in the
 * result (AskResult.tries); when no try had words, the result is an error that says so. The same wordless text
 * twice does not end the tries early: a runtime that samples (the page's and the app's) draws each try afresh, and
 * an empty answer is always the same text.
 */
export function gatedAsk(gate: SkillGate, mind: Mind, skills: readonly string[], prompt: string, diary?: Diary, awareness?: Awareness, steering?: readonly string[], guard?: AskGuard): GatedAsk & { stop(): void } {
  const followers = new Set<(p: Piece) => void>()
  const stopper = new AbortController()
  const t0 = now()
  /** Every piece of text that arrived; `shown` of it has reached the followers (through the last whole word). */
  let said = ''
  let shown = 0
  /** Just past the last white space in `text`. */
  let white = 0
  let thinking = 0
  /** The answer itself failed the 14A screen: the model was stopped, and the agent does not engage. */
  let refused = false
  /**
   * A guarded ask's text shown so far but not yet passed to the followers, for want of words (null: passed, as with
   * no guard, where every piece goes on at once).
   */
  let held: Piece[] | null = guard ? [] : null
  /** The tries set aside for want of words, and why the tries ended with no answer in words (null: they did not). */
  const aside: AsideTry[] = []
  let wordless: string | null = null
  const remembered = (bound: readonly GateTether[]): Memories[] =>
    diary ? bound.map((t) => ({ agent: t.agent, lines: [...diary.recall(t.agent)] })).filter((m) => m.lines.length > 0) : []
  // The here and now of each bound person, read in the step the request starts (where they stand this moment).
  const aware = (bound: readonly GateTether[]): AgentContext[] => {
    if (!awareness) return []
    const out: AgentContext[] = []
    for (const t of [...new Set(bound.map((b) => b.agent))]) {
      const c = awareness.context(t)
      if (c && (c.surroundings !== null || c.recent.length > 0)) out.push(c)
    }
    return out
  }
  const tell = (p: Piece) => {
    for (const fn of [...followers]) {
      try {
        fn(p)
      } catch {
        // a follower's own failure does not stop the answer
      }
    }
  }
  // Text the 14A screen passed, on its way to the followers: at once, unless a guarded ask's answer has no words yet
  // that more text cannot take away; then held, and passed on in the pieces it came in once it has (an answer that
  // opens with words is passed on piece for piece as it comes, as with no guard).
  const flush = () => {
    const out = held ?? []
    held = null
    for (const p of out) tell(p)
  }
  // Words no more text can take away (06_Make_Decisions/actions.ts hasWords reads each line on its own): a whole line
  // with words, or a last line with words that can no longer become an ACTION line (MAYBE_ACTION). Each whole line is
  // read once: `judged` is where the lines not yet found without words begin.
  let judged = 0
  const show = (p: Piece) => {
    if (held === null) return tell(p)
    held.push(p)
    const sofar = said.slice(0, shown)
    const whole = sofar.lastIndexOf('\n') + 1
    if (whole > judged && hasWords(sofar.slice(judged, whole))) return flush()
    judged = Math.max(judged, whole)
    const last = sofar.slice(whole)
    if (!MAYBE_ACTION.test(last) && hasWords(last)) flush()
  }
  // 14A on the way out: the answer is screened as it streams, before any of it is shown (and so before it can be said
  // or remembered). Only settled words are judged: the word still arriving may be the start of a longer one ("Cock"
  // of "Cockburn"), and words an ordinary phrase may still be opening wait for the next ("homo" for "sapiens"), so the
  // stream refuses only what more text cannot change. The newest words are screened with the words before them (a
  // phrase can span pieces), so a refused word is never shown even in part; letters standing alone wait for the word
  // after them, so a word spelled out a letter at a time is not shown in part either. A refusal stops the model at once.
  const pass = (more: string, end: boolean) => {
    if (refused) return
    const before = said.length
    said += more
    const text = said
    // Just past the last white space so far (the end of the last whole word), found in the new piece alone: an answer
    // with no white space would otherwise cost its whole length again with every piece.
    for (let at = more.length; at > 0; at--) {
      if (/\s/.test(more[at - 1])) {
        white = before + at
        break
      }
    }
    const whole = end ? text.length : Math.max(shown, white)
    if (whole <= shown && !end) return
    // Settled: through the last whole word, less letters standing alone at the end, which may still be spelling a word
    // ("c h o k e" of "choker") and are judged with the rest of it. Refused when settled: refused for good, unless an
    // ordinary phrase is still opening at the end (it may have begun in words already shown: "drop", then "dead") and
    // the words before it pass, so that the refused word is among the words it may yet shield; those words then wait.
    let settled = end ? whole : lonelyTail(text, shown, whole)
    if (settled > shown && refusedNow(text, shown, settled)) {
      const open = end ? -1 : openShield(text, wordsBack(text, shown, PHRASE_WORDS), settled)
      if (open < 0 || (open > shown && refusedNow(text, shown, open))) settled = -1
      else settled = Math.max(shown, open)
    }
    if (settled < 0 || (end && !screen(text).admissible)) {
      refused = true
      stopper.abort(new DOMException('the answer failed the 14A screen', 'AbortError'))
      return
    }
    if (settled > shown) {
      const piece = text.slice(shown, settled)
      shown = settled
      show({ kind: 'text', text: piece })
    }
  }
  // One request, built in the step the first try starts and put to the model as it is on every try: the same people,
  // memories, here and now, steering and prompt (so the same system prompt and hash), under the same lease and stop.
  let req: AnswerRequest | undefined
  let began = t0
  const tryAnswer = (lease: GateLease): Promise<Answer> => mind.answer(
    req ??= { tethers: lease.bound, prompt, signal: AbortSignal.any([lease.signal, stopper.signal]), memories: remembered(lease.bound), ...(awareness && { context: aware(lease.bound) }), ...(steering && steering.length > 0 ? { steering } : {}), ...(guard?.act ? { act: true as const } : {}) },
    (p) => lease.use(() => {
      if (p.kind === 'text') pass(p.text, false)
      else if (!refused) {
        thinking++
        tell(p)
      }
    }),
  ).then((answer) => {
    // The last word, held back until the answer ended, is shown once the whole answer passes; a guarded answer held
    // for want of words goes on now if, whole, it has them.
    lease.use(() => {
      pass('', true)
      if (held !== null && !refused && hasWords(said)) flush()
    })
    // A whole answer with no words outside its ACTION line, on the console's ask: set aside (never shown, so never
    // said, remembered or read), and the same request put to the model again, unless no try is left or the gate no
    // longer admits the ask. An answer cut at the token limit, refused by 14A, not engaged with or given by the
    // script standing in stays as it was.
    if (!guard || refused || answer.reason === 'length' || disengaged(answer.reason) || answer.standIn !== undefined || hasWords(said)) return answer
    aside.push({ text: said, tokens: answer.tokens, ms: now() - began, line: asideQuote(said) })
    if (aside.length >= ASK_TRIES) {
      wordless = `no answer in words in ${aside.length} tries: ask again, perhaps in other words`
      return answer
    }
    const law = guard.again()
    if (law !== null) {
      wordless = `the answer had no words, and the model was not asked again: ${law}`
      return answer
    }
    // The operator's stop in the same step ends the ask here, as it would end the next try.
    stopper.signal.throwIfAborted()
    said = ''
    shown = 0
    white = 0
    held = []
    judged = 0
    began = now()
    return tryAnswer(lease)
  })
  // 14A: an inadmissible prompt (any category of the conduct screen, or text it cannot read) is not engaged with: it reaches no model, whichever
  // provider answers, nothing streams, and the answer is nothing at once.
  const handle = gate.submit(skills, (lease) => screen(prompt).admissible ? tryAnswer(lease) : Promise.resolve(DISENGAGED))
  const result = handle.verdict.then((v): AskResult => {
    const ms = now() - t0
    const tries = aside.length > 0 ? { tries: Object.freeze([...aside]) } : {}
    if (refused) return { state: 'Authorized', text: '', thinking, done: DISENGAGED.reason, tokens: 0, ms, disengaged: true, ...tries }
    // Only what was shown is the answer: a stop, a broken tether or a failed server leaves the last word and any words
    // held back unjudged, and they are never printed, written in the diary or remembered. A whole answer was read whole
    // at its end; one cut short is read whole here, and if it fails (the stream judges a bounded window, so a word spelled
    // out a letter at a time past its reach can pass it) its text is nothing. Text a guarded ask held for want of
    // words was never shown, so it is nothing too.
    const shownText = held === null ? said.slice(0, shown) : ''
    const text = (v.state === 'Authorized' && v.outcome.ok) || screen(shownText).admissible ? shownText : ''
    if (v.state !== 'Authorized') return { state: v.state, text, thinking, reason: v.message, ms, ...tries }
    if (v.outcome.ok) {
      const { reason, tokens, promptHash, standIn } = v.outcome.value
      // No try had words: an error (so the ask failed, and nothing is proposed, said, remembered or learned), with
      // how the last try ended.
      if (wordless !== null) return { state: 'Authorized', text: '', thinking, done: reason, tokens, error: wordless, ms, ...(promptHash !== undefined && { promptHash }), ...tries }
      // Text a guarded ask held for want of words, from a try not asked again (cut, declined, the script's): the
      // model wrote, so the console does not say it returned no text (AskResult.withheld).
      const withheld = held !== null && said !== '' ? { withheld: true as const } : {}
      return {
        state: 'Authorized', text, thinking, done: reason, tokens, ms,
        ...(promptHash !== undefined && { promptHash }), ...(disengaged(reason) && { disengaged: true as const }), ...(standIn !== undefined && { standIn }), ...tries, ...withheld,
      }
    }
    if (stopper.signal.aborted) return { state: 'Authorized', text, thinking, error: 'stopped by the operator', stopped: true, ms, ...tries }
    const e = v.outcome.error
    return { state: 'Authorized', text, thinking, error: e instanceof Error ? e.message : String(e), ms, ...tries }
  })
  return Object.freeze({
    state: handle.state,
    bound: handle.lease?.bound ?? [],
    follow: (fn: (p: Piece) => void) => {
      followers.add(fn)
      return () => { followers.delete(fn) }
    },
    result,
    stop: () => stopper.abort(new DOMException('stopped by the operator', 'AbortError')),
  })
}

/** Longest lexicon phrase, in characters, a streamed window reaches back for before the text already shown. */
const SCREEN_REACH = HOLD_REACH
/** Longest lexicon phrase or ordinary phrase, in words: the near window a stream judges new words with. */
const PHRASE_WORDS = 8

/**
 * Whether the words a stream has newly settled (`text` from `shown` to `settled`) are refused, read with the words
 * before them (a phrase can span pieces, and so can an ordinary phrase that shields a word: "Maine", then "coon"). A
 * window that starts partway into an ordinary phrase can cut it from the word it shields ("heart | attack"), so the
 * text already shown reads refused in it: the window then reaches back a phrase further, so the phrase is whole. The
 * window is never narrowed: what it still refuses is refused.
 */
function refusedNow(text: string, shown: number, settled: number): boolean {
  const from = windowStart(text, shown)
  if (screen(text.slice(from, settled)).admissible) return false
  if (from === 0 || screen(text.slice(from, shown)).admissible) return true
  return !screen(text.slice(wordsBack(text, from, PHRASE_WORDS), settled)).admissible
}

/** Where the `n` words before `shown` begin (at a word's start), looking back no further than SCREEN_REACH. */
function wordsBack(text: string, shown: number, n: number): number {
  const limit = Math.max(0, shown - SCREEN_REACH)
  let at = shown
  for (let words = 0; words < n && at > limit; words++) {
    while (at > limit && /\s/.test(text[at - 1])) at--
    while (at > limit && !/\s/.test(text[at - 1])) at--
  }
  while (at < shown && at > 0 && !/\s/.test(text[at - 1])) at++
  return at
}

/**
 * Where the streamed screen's window starts: a word boundary SCREEN_REACH characters other than white space before
 * `shown` (white space runs collapse when a line is read, so a phrase stretched across a long one is still in reach),
 * walking back no further than four reaches; or the start.
 */
function windowStart(text: string, shown: number): number {
  if (shown <= SCREEN_REACH) return 0
  // Found walking back from `shown`: a search over the whole prefix from its start made every piece cost the length of
  // the answer so far (4,000 pieces took sixteen times 1,000), and the window is bounded only if finding it is too.
  const limit = Math.max(0, shown - 4 * SCREEN_REACH)
  let at = shown
  for (let seen = 0; at > limit && seen < SCREEN_REACH; at--) if (!/\s/.test(text[at - 1])) seen++
  while (at > limit && !/\s/.test(text[at - 1])) at--
  return at <= limit ? limit : at - 1
}


/** A promise that rejects with the signal's reason once it aborts (never settles otherwise). */
function abortion(signal: AbortSignal): Promise<never> {
  const p = new Promise<never>((_, reject) => {
    if (signal.aborted) reject(signal.reason)
    else signal.addEventListener('abort', () => reject(signal.reason), { once: true })
  })
  p.catch(() => {})
  return p
}

/**
 * A text through the capability gateway, said aloud by the first person it is bound to, from where they stand:
 * decided at once. Rejected, nothing is sent to the speech server. Authorized, the request starts in that same step,
 * under a signal that aborts when the tether breaks or when `stop` is called; the audio is decoded, then started
 * through the lease (checked and started in one step), at the speaker's head, and followed as they walk. The moment
 * the tether breaks the speech is cut, wherever it is (synthesizing, decoding or mid-word). A stop, a server failure
 * or a soundscape that cannot sound is Authorized with the reason (the tether held).
 */
export function gatedSay(gate: SkillGate, voice: Voice, out: SpeechOut, skills: readonly string[], text: string, voiceOf?: (agent: number) => string | null): GatedSay & { stop(): void } {
  const stopper = new AbortController()
  const t0 = now()
  let seconds: number | undefined
  let silent = false
  const handle = gate.submit(skills, async (lease) => {
    // 14A: an inadmissible line is not said: it reaches no speech server, and the speaker stays silent.
    if (!screen(text).admissible) {
      silent = true
      return lease.bound[0]
    }
    const signal = AbortSignal.any([lease.signal, stopper.signal])
    const speaker = lease.bound[0]
    // A hired agent speaks in the voice their identity names (08_Swarm/roster.ts); anyone else in the chosen voice.
    const own = voiceOf?.(speaker.agent) ?? null
    let bytes: ArrayBuffer
    try {
      bytes = await voice.synthesize(text, signal, own ?? undefined)
    } catch (e) {
      // Their voice is not one the provider has (a name from the other provider, after `say provider`): the chosen
      // voice says it instead, so a provider switch never leaves a hired agent mute.
      if (own === null || signal.aborted || (e as { code?: unknown } | null)?.code !== 'voice') throw e
      bytes = await voice.synthesize(text, signal)
    }
    signal.throwIfAborted()
    const clip = await out.decode(bytes)
    signal.throwIfAborted()
    seconds = clip.seconds
    // P5: the tether is checked against the newest copy of the swarm and the speech started in that one step.
    const speaking = lease.use(() => out.play(clip, speaker.agent, text))
    const cut = (): void => speaking.stop()
    signal.addEventListener('abort', cut, { once: true })
    try {
      await Promise.race([speaking.ended, abortion(signal)])
    } finally {
      signal.removeEventListener('abort', cut)
    }
    // Cutting the speech ends it too, in the same step as the abort: an utterance that ended because it was cut
    // was not said to the end.
    signal.throwIfAborted()
    return speaker
  })
  const result = handle.verdict.then((v): SayResult => {
    const ms = now() - t0
    if (v.state !== 'Authorized') return { state: v.state, reason: v.message, ms, ...(seconds !== undefined && { seconds }) }
    if (v.outcome.ok) return { state: 'Authorized', speaker: v.outcome.value, ms, ...(seconds !== undefined && { seconds }), ...(silent && { silent: true as const }) }
    if (stopper.signal.aborted) return { state: 'Authorized', error: 'stopped by the operator', stopped: true, ms }
    return { state: 'Authorized', error: describeError(v.outcome.error), ms }
  })
  return Object.freeze({
    state: handle.state,
    bound: handle.lease?.bound ?? [],
    result,
    stop: () => stopper.abort(new DOMException('stopped by the operator', 'AbortError')),
  })
}

/** An error's own message (no "Name:" prefix): what a speech server or the soundscape said. */
const describeError = (e: unknown): string => (e instanceof Error ? e.message : String(e))

/**
 * An answer as speech: at most SAY_CHARS characters, ending on the last whole sentence that fits (or the last whole
 * word), runs of white space folded.
 */
export function speakable(text: string): string {
  const t = String(text).replace(/\s+/g, ' ').trim()
  if (t.length <= SAY_CHARS) return t
  const head = t.slice(0, SAY_CHARS)
  const stop = Math.max(head.lastIndexOf('. '), head.lastIndexOf('! '), head.lastIndexOf('? '))
  if (stop > SAY_CHARS / 3) return head.slice(0, stop + 1)
  const space = head.lastIndexOf(' ')
  return space > 0 ? `${head.slice(0, space)}…` : head
}

/** The skills a task named, as the people bound to it name them (the gateway matches names in any case). */
function asNamed(skills: readonly string[], bound: readonly GateTether[]): string[] {
  const theirs = bound.flatMap((t) => t.skills)
  return skills.map((s) => theirs.find((k) => k.toLowerCase() === s.trim().toLowerCase()) ?? s.trim())
}

// ---------------------------------------------------------------------------------------------------
// Documentation

export interface ApiEntry { path: string; signature: string; summary: string }

/** Members of `sim` (the ScriptApi), one per leaf function, in the order `api` prints them. */
const SIM_DOCS: readonly ApiEntry[] = [
  { path: 'sim.clock.hours', signature: 'sim.clock.hours(): number', summary: 'Local solar time in hours, 0 to 24, minutes as a fraction.' },
  { path: 'sim.clock.set', signature: 'sim.clock.set(hours: number): void', summary: 'Set the city clock (wraps into 0 to 24).' },
  { path: 'sim.quality.state', signature: 'sim.quality.state(): QualityState', summary: 'Tier, label, auto flag, render scale and frame budget of the quality governor.' },
  { path: 'sim.quality.set', signature: "sim.quality.set(tier: number | 'auto'): void", summary: 'Pin a tier -1 (Lite) to 5 (Peak), or hand control back to the governor.' },
  { path: 'sim.avatar.position', signature: 'sim.avatar.position(): { x, z, heading, feetY }', summary: 'Where the avatar stands, the way it faces (forward = sin heading, cos heading) and how high its feet are (0 on the ground).' },
  { path: 'sim.avatar.teleport', signature: 'sim.avatar.teleport(x: number, z: number, yaw?: number): void', summary: 'Move the avatar (it leaves a car first); yaw sets the head.' },
  { path: 'sim.avatar.interact', signature: 'sim.avatar.interact(): void', summary: 'Enter the nearest car, or leave the current one.' },
  { path: 'sim.avatar.walk', signature: 'sim.avatar.walk(vx: number, vz: number, ms?: number): void', summary: 'Walk at (vx, vz) m/s, capped at a run, for ms (default 1 s, at most 10 s); walk(0, 0) stops. On foot only.' },
  { path: 'sim.vehicles.count', signature: 'sim.vehicles.count(): number', summary: 'Number of vehicles; indices run 0 to count - 1.' },
  { path: 'sim.vehicles.state', signature: 'sim.vehicles.state(i: number): { x, z, heading, speed, mode, suv }', summary: "Pose, chassis-forward speed (m/s) and mode ('ai' | 'player' | 'parked') of vehicle i." },
  { path: 'sim.vehicles.setMode', signature: "sim.vehicles.setMode(i: number, mode: 'ai' | 'parked'): void", summary: 'Hand a car to its AI driver or park it (not the car being driven).' },
  { path: 'sim.vehicles.recover', signature: 'sim.vehicles.recover(i: number, x?: number, z?: number, heading?: number): void', summary: 'Set a car back on its wheels where it is, or at a pose.' },
  { path: 'sim.vehicles.intent', signature: 'sim.vehicles.intent(i: number, throttle: -1..1, brake: m/s2, steer: rad): void', summary: 'Drive car i for one frame as a player would (call it every frame; it coasts otherwise): a parked car only, as a player takes one; a car with a driver is refused. Vetted by the kernel: a person in its envelope stops it.' },
  { path: 'sim.vehicles.nearest', signature: 'sim.vehicles.nearest(x: number, z: number): number', summary: 'Index of the vehicle nearest to a point (-1 if none).' },
  { path: 'sim.physics.tune', signature: 'sim.physics.tune(): Record<string, number>', summary: 'The bounded tuning keys (car.power, car.drag, car.grip, car.brake) and their scale factors.' },
  { path: 'sim.physics.set', signature: 'sim.physics.set(key: string, value: number): void', summary: 'Set a tuning key; clamped to the engine range (grip and brakes only ever get stronger). Throws on an unknown key.' },
  { path: 'sim.shaders.uniforms', signature: 'sim.shaders.uniforms(): Record<string, number>', summary: 'The lighting and post uniforms (light.haze, light.exposure, light.sun, light.fill, volumetrics.strength).' },
  { path: 'sim.shaders.set', signature: 'sim.shaders.set(key: string, value: number): void', summary: 'Set a uniform scale factor; clamped to the engine range. Throws on an unknown key.' },
  { path: 'sim.crowd.stats', signature: 'sim.crowd.stats(): CrowdStats', summary: 'Drawn near/far, waiting, crossing, retreating pedestrians and safety nudges this frame.' },
  { path: 'sim.crowd.cull', signature: 'sim.crowd.cull({ lodDistance?, nearRadius?, density?, maxDistance? }): void', summary: 'Override the crowd culling until the quality tier next changes.' },
  { path: 'sim.crowd.positions', signature: 'sim.crowd.positions(): Float32Array', summary: 'Where every pedestrian stood in the newest reading: x, z per person (index 0 is your own body), a copy.' },
  { path: 'sim.kernel.stats', signature: 'sim.kernel.stats(): KernelStats', summary: 'Interventions per law, Solid->Sensor flips, shield state and the last reason. Read-only: the laws cannot be reached.' },
  { path: 'sim.snapshot', signature: 'sim.snapshot(): SipocSnapshot', summary: 'The HUD snapshot: supplier, input, process, output, kernel, quality, customer, experience, map.' },
]

/** Also in scope while a script runs. */
const SCOPE_DOCS: readonly ApiEntry[] = [
  { path: 'console.log', signature: 'console.log(...values): void', summary: 'Captured (log, info, warn, error, table, dir) and printed after the script.' },
  { path: 'sleep', signature: 'sleep(ms: number): Promise<void>', summary: 'Wait inside a script (await it). The whole script must finish within the timeout; a broken tether ends the wait.' },
  { path: 'signal', signature: 'signal: AbortSignal', summary: 'Aborted the moment a tether the script is bound to breaks; from then on every sim call throws.' },
]

/** For the `api` command: every `sim.*` member, then the helpers in scope. Fresh copies each call. */
export function apiDoc(): ApiEntry[] {
  return [...SIM_DOCS, ...SCOPE_DOCS].map(copy)
}

// ---------------------------------------------------------------------------------------------------
// The bridge surface

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

/** The provider that answers (09_Cognition/router.ts): the chosen one, or the one auto found (absent: one only, or none found yet). */
const answeringProvider = (mind: Mind): string | undefined => {
  const s = mind.settings()
  return s.provider === 'auto' ? s.found : s.provider
}

/**
 * The answering provider's server, for the gate's loopback bound: none for the scripted provider, a model running in
 * this page or the model the app runs itself (none of them addresses a server).
 */
const endpointOf = (mind: Mind): string | null => {
  const p = answeringProvider(mind)
  return p === 'scripted' || p === 'inpage' || p === 'native' ? null : mind.settings().server
}

/**
 * The Zeroth Law before a model is asked (ring0Gate.ts admitAsk), as the operator tier asks it: the page contained,
 * the model on this machine or none, the tier unlocked. Its sentence, or null when admitted. The console alone asks it
 * before each of Sloane's answers (terminal/consoleBridge.ts); the tier asks it inline (askThrough).
 */
export function askRefusal(mind: Mind, contained: Vouched, unlocked: boolean): string | null {
  const admitted = admitAsk({ contained, endpoint: endpointOf(mind), unlocked })
  return admitted.admitted ? null : lawSentence(admitted)
}

/** The knobs `ask <key> <value>` turns (terminal/bridge.ts OperatorBridge askSet). */
export type MindKnob = 'model' | 'server' | 'think' | 'api' | 'provider' | 'key' | 'effort' | 'vram'

/**
 * `ask` alone: the settings as they are after the server was asked (the auto provider looks for one as it is asked),
 * and what it has. The operator tier's askStatus and the console alone's (terminal/consoleBridge.ts) are this. With
 * them goes the brain readout's line (09_Cognition/brainReadout.ts readBrain), read after the look, so the console
 * says what the first walk says; where the page has bound no readout (a test, a page without the router), none.
 */
export function mindStatus(mind: Mind): Promise<MindStatus> {
  const base = () => {
    const { server, model, think, api, provider, key, effort, cache, fallback, scripted, auto, resolved, runtime, storage, fit } = mind.settings()
    const brain = readBrain()
    return {
      ...(brain.provider !== null && { brain: brain.where }),
      server, model, ...(think !== undefined && { think }), ...(api !== undefined && { api }),
      ...(provider !== undefined && { provider }), ...(key !== undefined && { key }), ...(effort !== undefined && { effort }), ...(cache !== undefined && { cache }),
      ...(fallback !== undefined && { fallback }), ...(scripted !== undefined && { scripted }), ...(auto !== undefined && { auto }), ...(resolved !== undefined && { resolved }),
      ...(runtime !== undefined && { runtime }), ...(storage !== undefined && { storage }), ...(fit !== undefined && { fit }),
    }
  }
  return mind.installed().then(
    (installed) => ({ ...base(), installed }),
    (e: unknown) => ({ ...base(), installed: null, error: e instanceof Error ? e.message : String(e) }),
  )
}

/**
 * `ask <key> <value>`: one of the mind's settings; returns the console's line for its new value. Throws on a bad one,
 * and where the mind has no such setting. The operator tier's askSet and the console alone's are this.
 */
export function setMind(mind: Mind, key: MindKnob, value: string): string {
  if (key === 'model') return mind.setModel(value)
  if (key === 'server') return mind.setServer(value)
  if (key === 'provider') {
    if (!mind.setProvider) throw new Error('this page has one model provider only')
    // The router's own line on the provider (09_Cognition/router.ts PROVIDER_TEXT) when it has one; the name otherwise.
    if (mind.connect) return mind.connect(value)
    return mind.setProvider(value)
  }
  if (key === 'key') {
    if (!mind.setKey) throw new Error('no provider on this page takes a key')
    const masked = mind.setKey(value === 'none' ? '' : value)
    return masked === null ? 'none: cleared (the gateway on this machine adds the key)' : `${masked}: kept in this browser's local storage (ask key none clears it)`
  }
  if (key === 'effort') {
    if (!mind.setEffort) throw new Error('no provider on this page takes an effort')
    return mind.setEffort(value === 'none' ? '' : value) ?? "none: the provider's own default"
  }
  if (key === 'think') {
    if (value !== 'on' && value !== 'off') throw new TypeError('ask think takes on or off')
    if (!mind.setThink) throw new Error('this model server has no think switch')
    return mind.setThink(value === 'on') ? 'on: the model reasons before it answers (slower; its thinking shows live)' : 'off: the model answers without reasoning first'
  }
  if (key === 'api') {
    if (!mind.setApi) throw new Error('this model server speaks one wire format only')
    const api = mind.setApi(value)
    return api === 'chat' ? 'chat: /v1/chat/completions (the chat-completions format most local servers speak)' : `${api}: /api/generate (the default)`
  }
  if (key === 'vram') {
    if (!mind.setVram) throw new Error('no model provider on this page grows with the GPU')
    return mind.setVram(value)
  }
  throw new TypeError(`nothing to set called '${String(key)}': model, server, think, api, provider, key, effort or vram`)
}

/** `ask connect`: the provider and, when given, its server and key in one line (09_Cognition/router.ts connect). */
export function connectMind(mind: Mind, provider: string, url?: string, key?: string): string {
  if (!mind.connect) throw new Error('this page has one model provider only')
  return mind.connect(provider, url, key)
}

/**
 * Builds TerminalBridge.operator for the engine: one facade over `sim`, an unlock latch that gates
 * scripts, prompts, speech, tuning keys and harnesses (the terminal refuses them first; this refuses again), every
 * script, every prompt to the local model and everything said aloud through `gate` (nothing runs any other way), one
 * answer, one utterance and one harness at a time. `get` and `set` read and write the tuning keys through the facade
 * directly: fixed, bounded knobs, not code. With a diary, what each task did is noted for the people it was bound to.
 */
export function operatorBridge(sim: SimControls, gate: SkillGate, mind: Mind, sleep: (ms: number) => Promise<void> = wait, senses: Senses = {}): OperatorBridge {
  const api = scriptApi(sim)
  const { voice, speech, diary, awareness, voiceOf, nameOf, city, vault, people } = senses
  /** What the host vouches to the gate (null: nothing, which admits nothing). */
  const contained = (): Vouched => (senses.contained ? senses.contained() === true : null)
  /** The answering provider's server, for the gate's loopback bound (endpointOf). */
  const endpoint = (): string | null => endpointOf(mind)
  let unlocked = false
  let running: string | null = null
  let asking: (GatedAsk & { stop(): void }) | null = null
  let saying: (GatedSay & { stop(): void }) | null = null
  const locked = (what: string): Error => new Error(`${what}: locked; type 'operator unlock' first`)
  const text = (e: unknown): string => (e instanceof Error ? e.message : String(e))
  const speaker = (): { voice: Voice; speech: SpeechOut } => {
    if (!voice || !speech) throw new Error('speech is not available on this page')
    return { voice, speech }
  }
  /** One utterance through the gate; noted for whoever said it. */
  const say = (skills: readonly string[], words: string): GatedSay => {
    const { voice: v, speech: out } = speaker()
    const began = Date.now()
    const s = gatedSay(gate, v, out, skills, words, voiceOf)
    if (s.state === 'Authorized') {
      saying = s
      void s.result.then(() => { if (saying === s) saying = null })
    }
    // A line the 14A screen kept unsaid is not remembered either: it would come back in the next prompt.
    void s.result.then((r) => {
      if (r.silent) return
      diary?.note(s.bound.slice(0, 1), 'say', asNamed(skills, s.bound), words, r.state, began, undefined, taskOutcome(r))
      if (r.state === 'Authorized' && s.bound.length) awareness?.remember(s.bound[0].agent, 'you', `said aloud: ${words}`)
    })
    return s
  }
  // The proposed city actions (acts.ts): one at a time, through the same gate, run only after the operator's OK, over
  // the leased facade a script would get and the two city knobs the host handed in as senses.
  const acts = createActs({
    gate,
    facade: (lease) => leasedApi(api, lease),
    city,
    note: (bound, skills, text, state, began, outcome) => diary?.note(bound, 'run', asNamed(skills, bound), text, state, began, undefined, outcome),
    awareness,
    nameOf,
    now: () => Date.now(),
    unlocked: () => unlocked,
    contained,
  })
  /**
   * One prompt through the gate, with its stop: `ask` hands it out without the stop, the swarm keeps it. `acting`: the
   * console's ask, whose answer may end with one ACTION line the keeper reads when the ask asks for a change
   * (06_Make_Decisions/actions.ts asksForChange; a swarm step's line is text).
   */
  const askThrough = (skills: readonly string[], prompt: string, acting = false): GatedAsk & { stop(): void } => {
    if (!unlocked) throw locked('ask')
    // The gate, before any model is asked: the page contained and the model on this machine or none (the Zeroth Law).
    const admitted = admitAsk({ contained: contained(), endpoint: endpoint(), unlocked })
    if (!admitted.admitted) throw new Error(`ask: ${lawSentence(admitted)}`)
    // A proposal waiting for the operator's OK holds the floor: the console's asks and the swarm's steps alike.
    if (acts.pending()) throw new Error(PROPOSAL_WAITING)
    if (asking) throw new Error("an answer is still coming: wait for it, or type 'ask stop'")
    // The in-page provider may have files kept with none chosen (the chosen one forgotten): both ways are said.
    if (mind.settings().model === null) throw new Error(answeringProvider(mind) === 'inpage' ? 'choose a model first: Menu › Model file, or ask file (or ask model <name> for a file already kept: type ask to list them)' : 'choose a model first: ask model <name> (type ask to list them)')
    const words = String(prompt)
    const began = Date.now()
    // One answer to whether the console's ask asks for a change: the model is taught the ACTION line
    // (AnswerRequest.act) and the line is read only then, so on any other ask a line nobody asked for can never be
    // proposed.
    const taught = acting && asksForChange(words)
    // The gate asked again, in the same words as above: null while it still admits the ask, else the law's sentence.
    const again = (): string | null => {
      const v = admitAsk({ contained: contained(), endpoint: endpoint(), unlocked })
      return v.admitted ? null : lawSentence(v)
    }
    const a = gatedAsk(gate, mind, skills, words, diary, awareness, steeringLines(steering), acting ? { act: taught, again } : undefined)
    if (a.state === 'Authorized') {
      asking = a
      void a.result.then(() => { if (asking === a) asking = null })
    }
    const result = a.result.then(async (r): Promise<AskResult> => {
      let answer = r.text
      let act: AskResult['act'] | undefined
      let unread: string | undefined
      let refused = false
      // The console's ask only, and only a whole answer a model gave (never cut, stopped or failed, never the script
      // standing in, never an agent who did not engage): on an ask for a change its ACTION line, if any, is read now,
      // inside the ask's own settlement, so the proposal binds the tethers the answer had; the text goes on without
      // the line. On any other ask the line was not taught and is not read: wherever it stands it is taken out of the
      // text and kept as `unread`, and nothing is proposed. Everything else keeps its text as it came: a swarm step's
      // line is text. Either way the text the line leaves is screened by 14A again on its own (the keeper does it on
      // an ask for a change): the whole answer passed, but a word at the end of a line taken out may have shielded
      // the first word of the next (`ACTION: time 22:00 Maine`, then `coon cats are big.`).
      if (acting && r.state === 'Authorized' && taskOutcome(r) === 'answered' && !r.disengaged && r.standIn === undefined) {
        if (taught) {
          try {
            const o = await acts.onAnswer(a, r, skills)
            answer = o.text
            act = o.act
            refused = o.disengaged === true
          } catch (e) {
            // The result never rejects: a keeper that could not read or submit refuses with its reason instead.
            act = { kind: 'refused', reason: text(e) }
          }
        } else {
          const p = parseAction(r.text)
          if (!screen(p.text).admissible) refused = true
          else {
            answer = p.text
            // Quoted in a console line of its own, so screened again on its own (AskResult.unread): the whole answer
            // passed, but a phrase across the line break may have shielded a word the line holds alone.
            if (p.kind !== 'none' && p.line !== undefined) unread = screen(p.line).admissible ? p.line : 'an action line'
          }
        }
      }
      // A text the screen refuses once the line is out: the settled answer is refused as gatedAsk refuses one that
      // fails the screen (the same result: no text, nothing read or proposed, the agent did not engage), so it is
      // never printed, written in the diary, remembered or said, and the console says `-- no reply --`. Its
      // followers (the console's live view) saw it stream whole, line and all, which passed the screen; unlike
      // gatedAsk's own refusal, the model was not stopped.
      if (refused) return { state: 'Authorized', text: '', thinking: r.thinking, done: DISENGAGED.reason, tokens: 0, ms: r.ms, disengaged: true, ...(r.tries !== undefined && { tries: r.tries }) }
      const proposed = act === undefined ? '' : act.kind === 'proposed' ? ` (proposed: ${act.sentence})` : ' (proposed a line the city could not read)'
      // A prompt the agent did not engage with is not acknowledged: nothing of it is remembered either. Nor are the
      // script's words when it stood in for a model that did not answer: canned lines would come back in the next
      // prompt as if a person had said them.
      if (!disengaged(r.done) && !r.disengaged && r.standIn === undefined) {
        diary?.note(a.bound, 'ask', asNamed(skills, a.bound), `${words.split('\n')[0]} → ${answer}${proposed}`, r.state, began, r.promptHash, taskOutcome(r))
        // The moment itself, for the next few prompts: what the player asked and what was answered (and proposed).
        if (r.state === 'Authorized' && (answer.trim() || proposed)) for (const t of a.bound) awareness?.remember(t.agent, 'the player', `asked "${words.split('\n')[0]}" and you answered "${answer}${proposed}"`)
      }
      const out: AskResult = { ...r, text: answer, ...(act !== undefined && { act }), ...(unread !== undefined && { unread }) }
      // Said aloud as well (say auto on): a whole answer, through the gate again, while nothing else is being said. Not
      // the script standing in: said aloud, it would be noted and remembered as the person's own words.
      const v = voice?.settings()
      if (r.state !== 'Authorized' || r.error !== undefined || r.disengaged || disengaged(r.done) || r.standIn !== undefined || !answer.trim() || !v?.auto || v.voice === null || !speech || saying) return out
      const s = say(skills, speakable(answer))
      return { ...out, speech: s.result }
    })
    return Object.freeze({ state: a.state, bound: a.bound, follow: a.follow, result, stop: a.stop })
  }
  // The swarm orchestrator (08_Swarm/orchestrator.ts) over the same gated ask, one step at a time; it reads the
  // answering provider's server each step (none for the scripted provider, or for a model running in this page) for
  // the loopback invariant.
  const orchestrator = createSwarm({
    // Never `acting`: a role's ACTION line is text, and the swarm proposes nothing.
    ask: (skills, prompt) => askThrough(skills, prompt),
    endpoint,
  })
  // A run is refused while locked, like a prompt (a host's voice line reaches this surface too, not only the console),
  // and while a proposal waits for the operator's OK.
  const swarm: typeof orchestrator = Object.freeze({
    ...orchestrator,
    run: (goal: string, agents?: number) => {
      if (!unlocked) throw locked('ask')
      if (acts.pending()) throw new Error(PROPOSAL_WAITING)
      return orchestrator.run(goal, agents)
    },
  })
  /** One tuning knob through the facade (validated and clamped by the engine); the value it holds now. */
  const setKnob = (table: 'physics' | 'shaders', key: string, value: number): number => {
    if (table === 'physics') {
      api.physics.set(key, value)
      return api.physics.tune()[String(key)]
    }
    if (table === 'shaders') {
      api.shaders.set(key, value)
      return api.shaders.uniforms()[String(key)]
    }
    throw new TypeError(`no tuning table '${String(table)}': physics or shaders`)
  }
  // The feature inspector (09_Cognition/features.ts): the operator's steering, read into every prompt this tier sends
  // (askThrough hands gatedAsk its lines) and leaned onto the bounded tuning knobs through the same facade as `set`.
  let steering: Steering = NO_STEERING
  const vector = (): Float32Array => activations(readingsOf(api.snapshot()))
  const signedBias = (b: number): string => `${b < 0 ? '-' : '+'}${Math.abs(b).toFixed(2)}`
  /**
   * The knobs of `f` (every feature's, for null) set again: each to its middle, then to the lean of every biased feature
   * in dictionary order (a knob two features lean on takes the later one's); one line per knob with the value it holds.
   */
  const relean = (f: FeatureDef | null): string[] => {
    const knobs = f ? (f.knobs ?? []) : FEATURES.flatMap((d) => d.knobs ?? [])
    const want = new Map<string, { table: 'physics' | 'shaders'; key: string; value: number }>()
    for (const k of knobs) want.set(`${k.table}.${k.key}`, { table: k.table, key: k.key, value: k.mid })
    for (const e of knobEffects(steering)) if (want.has(`${e.table}.${e.key}`)) want.set(`${e.table}.${e.key}`, e)
    return [...want.values()].map((e) => `${e.table}.${e.key} = ${setKnob(e.table, e.key, e.value)}`)
  }
  const features = Object.freeze({
    lines: (k?: number): string[] => featureLines(vector(), steering, k),
    about: (name: string): string[] | null => {
      const f = featureById(name)
      if (!f) return null
      const v = vector()[FEATURES.indexOf(f)]
      const b: number | undefined = steering.bias[f.id]
      const c: number | undefined = steering.clamp[f.id]
      return [
        `${f.id}  (${f.title})`,
        f.doc,
        `threshold ${f.theta}  now ${v.toFixed(2)}${c !== undefined ? `  clamp ${c.toFixed(2)}` : ''}${b !== undefined ? `  bias ${signedBias(b)}` : ''}`,
        `up:   ${f.up}`,
        `down: ${f.down}`,
        f.knobs ? `knobs: ${f.knobs.map((k) => `${k.table}.${k.key} ${k.lo}..${k.mid}..${k.hi}`).join(', ')}` : 'knobs: none (the prompt alone)',
      ]
    },
    prompt: (): string[] => steeringLines(steering),
    explain: (): string[] => [...featuresAbout(), ...personAbout()],
    // One pedestrian, and the crowd, as the host measured them: reads, so they work while locked, and they write nothing.
    person: (agent: number): string[] | null => people?.lines(agent) ?? null,
    people: (): string[] => people?.crowdLines() ?? ['people: no reading (this tier was given no crowd)'],
    steer: (name: string, bias: number): string[] => {
      if (!unlocked) throw locked('feature')
      steering = steerFeature(steering, name, bias)
      const f = featureById(name)!
      return [`${f.id} bias ${signedBias(bias)}`, ...relean(f)]
    },
    clamp: (name: string, value: number): string => {
      if (!unlocked) throw locked('feature')
      steering = clampFeature(steering, name, value)
      return `${featureById(name)!.id} clamp ${value.toFixed(2)}`
    },
    release: (name: string): string[] => {
      if (!unlocked) throw locked('feature')
      steering = releaseFeature(steering, name)
      const f = featureById(name)!
      return [`${f.id} released`, ...relean(f)]
    },
    reset: (): string[] => {
      if (!unlocked) throw locked('feature')
      steering = NO_STEERING
      return ['features: nothing steered', ...relean(null)]
    },
  })
  // The elite tier (bridge.ts EliteBridge): a passphrase record `v1:<salt>:<sha256(salt:passphrase)>` kept by the host's
  // vault, never the words; open for this console session only. What it opens is the write surface below, every
  // write through the facade `set`, a scripted intent and `crowd.cull` already go through, and the feature inspector:
  // nothing of the laws, the Sanctuary, the Ring-0 auditor or the 14A screen is reachable from here.
  let elite = false
  let wrongPassphrases = 0
  let eliteWrites = 0
  const record = (): { salt: string; hash: string } | null => {
    const raw = vault?.load() ?? null
    const m = raw === null ? null : /^v1:([0-9a-f]{32}):([0-9a-f]{64})$/.exec(raw)
    return m ? { salt: m[1], hash: m[2] } : null
  }
  const digest = (salt: string, passphrase: string): string => sha256(`${salt}:${passphrase}`)
  const saltHex = (): string => {
    const bytes = new Uint8Array(16)
    crypto.getRandomValues(bytes)
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  }
  const requireElite = (): void => {
    if (!elite) throw new Error("elite tier locked: 'ring0 unlock --elite <passphrase>' opens it")
  }
  const writes: EliteWrites = Object.freeze({
    tune: (key: string, value: number): number => {
      requireElite()
      const m = /^(physics|shaders)\.(.+)$/.exec(key)
      const table: 'physics' | 'shaders' = m ? (m[1] as 'physics' | 'shaders') : key.startsWith('car.') ? 'physics' : 'shaders'
      const now = setKnob(table, m ? m[2] : key, value)
      eliteWrites++
      return now
    },
    intent: (car: number, throttle: number, brake: number, steer: number): boolean => {
      requireElite()
      api.vehicles.intent(car, throttle, brake, steer)
      eliteWrites++
      return true
    },
    cull: (density: number): number => {
      requireElite()
      api.crowd.cull({ density })
      eliteWrites++
      return density
    },
    steer: (feature: string, value: number): number => {
      requireElite()
      features.steer(feature, value)
      eliteWrites++
      return value
    },
  })
  const eliteTier = Object.freeze({
    status: (): string => {
      const kept = record() ? '' : vault ? ' (no passphrase set)' : ' (this page cannot keep a passphrase)'
      return `ring0: elite tier ${elite ? 'unlocked' : 'locked'}${kept}; ${eliteWrites} write${eliteWrites === 1 ? '' : 's'} this session`
    },
    unlocked: (): boolean => elite,
    unlock: (passphrase: string): string[] => {
      if (!unlocked) throw locked('ring0')
      if (!vault) throw new Error('this page cannot keep a passphrase, so the elite tier cannot open here')
      const r = record()
      if (!r) throw new Error("no elite passphrase is set: 'ring0 elite set <passphrase>' first")
      if (wrongPassphrases >= ELITE_MAX_WRONG) throw new Error('too many wrong passphrases: operator lock, then operator unlock, to try again')
      if (digest(r.salt, String(passphrase)) !== r.hash) {
        wrongPassphrases++
        const left = ELITE_MAX_WRONG - wrongPassphrases
        throw new Error(`wrong passphrase (${left} ${left === 1 ? 'try' : 'tries'} left)`)
      }
      elite = true
      wrongPassphrases = 0
      return [...ELITE_BANNER]
    },
    lock: (): string => {
      elite = false
      return 'ring0: elite tier locked'
    },
    set: (passphrase: string): string => {
      if (!unlocked) throw locked('ring0')
      if (!vault) throw new Error('this page cannot keep a passphrase, so the elite tier cannot open here')
      const words = String(passphrase)
      if (words.length < 8 || words.length > 256) throw new RangeError('the passphrase must be 8 to 256 characters')
      if (record() && !elite) throw new Error("a passphrase is set: 'ring0 unlock --elite <passphrase>' first, then set the new one")
      const salt = saltHex()
      vault.save(`v1:${salt}:${digest(salt, words)}`)
      return "ring0: elite passphrase set (kept as a salted hash, never the words); 'ring0 unlock --elite <passphrase>' opens the tier"
    },
    writes: (): EliteWrites | null => (elite ? writes : null),
  })
  return Object.freeze({
    unlock: () => { unlocked = true },
    // No proposal waits past a lock: the one waiting is withdrawn, and the console (which caused it) prints the line.
    lock: () => {
      unlocked = false
      // The elite tier closes with this one, and its count of wrong passphrases starts again.
      elite = false
      wrongPassphrases = 0
      acts.withdraw('operator lock')
    },
    unlocked: () => unlocked,
    acts,
    exec: (skills: readonly string[], script: string): GatedRun => {
      if (!unlocked) throw locked('run')
      const began = Date.now()
      const r = gatedExec(gate, skills, String(script), api)
      void r.result.then((res) => diary?.note(r.bound, 'run', asNamed(skills, r.bound), String(script).split('\n')[0], res.state, began, undefined, taskOutcome(res)))
      return r
    },
    tuning: () => {
      if (!unlocked) throw locked('get')
      return { physics: api.physics.tune(), shaders: api.shaders.uniforms() }
    },
    tune: (table: 'physics' | 'shaders', key: string, value: number): number => {
      if (!unlocked) throw locked('set')
      return setKnob(table, key, value)
    },
    features,
    elite: eliteTier,
    ask: (skills: readonly string[], prompt: string): GatedAsk => {
      const { stop: _stop, ...handle } = askThrough(skills, prompt, true)
      return Object.freeze(handle)
    },
    askConnect: (provider: string, url?: string, key?: string): string => {
      if (!unlocked) throw locked('ask')
      return connectMind(mind, provider, url, key)
    },
    swarm,
    askStatus: (): Promise<MindStatus> => {
      if (!unlocked) throw locked('ask')
      return mindStatus(mind)
    },
    askSet: (key: 'model' | 'server' | 'think' | 'api' | 'provider' | 'key' | 'effort' | 'vram', value: string): string => {
      if (!unlocked) throw locked('ask')
      return setMind(mind, key, value)
    },
    askStop: (): string => {
      if (!unlocked) throw locked('ask')
      // A proposal waiting for the OK is the ask's unfinished business: `ask stop` withdraws it.
      const withdrawn = acts.withdraw('ask stop')
      if (withdrawn) return `withdrawing act ${withdrawn.seq}: ${withdrawn.sentence}`
      if (!asking) return 'no answer is being generated'
      asking.stop()
      return 'stopping the answer'
    },
    say: (skills: readonly string[], words: string): GatedSay => {
      if (!unlocked) throw locked('say')
      const { voice: v } = speaker()
      if (saying) throw new Error("something is still being said: wait for it, or type 'say stop'")
      if (v.settings().voice === null) throw new Error('choose a voice first: say voice <name> (type say to list them)')
      return say(skills, String(words))
    },
    sayStatus: (): Promise<VoiceStatus> => {
      if (!unlocked) throw locked('say')
      const { voice: v } = speaker()
      const s = v.settings()
      const base = { server: s.server, model: s.model, voice: s.voice, auto: s.auto, speaking: saying !== null, ...(s.provider !== undefined && { provider: s.provider }), ...(s.key !== undefined && { key: s.key }) }
      return v.voices().then(
        (voices): VoiceStatus => ({ ...base, voices }),
        (e: unknown): VoiceStatus => ({ ...base, voices: null, error: text(e) }),
      )
    },
    saySet: (key: 'model' | 'server' | 'voice' | 'auto' | 'provider' | 'key', value: string): string => {
      if (!unlocked) throw locked('say')
      const { voice: v } = speaker()
      if (key === 'model') return v.setModel(value)
      if (key === 'server') return v.setServer(value)
      if (key === 'voice') return v.setVoice(value)
      if (key === 'provider') {
        if (!v.setProvider) throw new Error('this page has one speech provider only')
        const p = v.setProvider(value)
        return p === 'elevenlabs' ? 'elevenlabs: the ElevenLabs API through a gateway on this machine (best with the key in the gateway; say key <key> keeps one in this browser)' : 'local: a speech server on this machine'
      }
      if (key === 'key') {
        if (!v.setKey) throw new Error('no speech provider on this page takes a key')
        const masked = v.setKey(value)
        return masked === null ? 'none: cleared (the gateway on this machine adds the key)' : `${masked}: kept in this browser's local storage (say key none clears it)`
      }
      if (key === 'auto') {
        if (value !== 'on' && value !== 'off') throw new TypeError('say auto takes on or off')
        return v.setAuto(value === 'on') ? 'on: answers are said aloud by whoever gives them' : 'off'
      }
      throw new TypeError(`nothing to set called '${String(key)}': server, voice, model, auto, provider or key`)
    },
    sayStop: (): string => {
      if (!unlocked) throw locked('say')
      if (!saying) return 'nothing is being said'
      saying.stop()
      return 'stopping the speech'
    },
    api: () => apiDoc(),
    harnesses: () => harnesses(),
    harness: (name: string): Promise<HarnessReport> => {
      if (!unlocked) throw locked('harness')
      if (running !== null) throw new Error(`harness: '${running}' is still running`)
      running = String(name)
      return runHarness(running, sim, sleep).finally(() => { running = null })
    },
  })
}
