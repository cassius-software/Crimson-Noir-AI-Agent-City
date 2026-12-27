// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the Ring-0 shell: a pure line parser and command table behind the
 * developer terminal. Every command observes or tunes the city only through the TerminalBridge, so the
 * console stays air-gapped from the agents (`recruit` only asks: the physics worker decides who comes over),
 * and all of it is unit-testable without a browser. The
 * operator tier (`operator unlock`, then `run`, `api`, `get`, `set`, `harness`, `record`) reaches the
 * simulation only through the bridge's `operator` and `record` surfaces, and only once unlocked. A script
 * names the skills it needs (`run rust: …`) and runs only if the capability gateway authorizes it; the
 * console prints the gateway's three states as they happen: Authorized, Rejected, Aborted. A prompt to the
 * local model (`ask rust: …`) goes through the same gateway, and its answer streams in live (`ask file` keeps a model
 * file in this page for it, and `ask gpu` says where that runs: neither sends a prompt, so neither waits for the unlock);
 * so does speech (`say rust: …`), said by the person it is bound to; `swarm run <goal>` splits a goal over up to five roles, each one
 * such prompt through the gateway and the guardrails, with a hash-chained audit trail (`swarm audit`). An answer may end
 * with one city action from a fixed catalogue: the console shows who proposes what, and `act ok` / `act no` (or `y` / `n`
 * while one waits) decide it; nothing runs before that, `act log` prints its own hash-chained trail, and every decision
 * made off the console (the card, a host, the gateway) is printed by the terminal's follower (actEventLines). `memory` reads
 * what the people recruited remember. The view
 * knobs (`ghost`, `render`, `captions`) and `haptics`, the pings (`ping`: a mark where the head looks; `recruit rally` sends an
 * Active recruit to it, through the same worker checks as asking), the player's look (`look`) and the opt-in network
 * session (`net`, operator-gated) go through the bridge the same way. `boot` asks the host to reload on a track
 * (the city, or the console alone); `r0` is the console's own stack machine (repl.ts): it touches no bridge at all.
 * `topic` reads the unified namespace (05_Observe_Environment/namespace.ts): every reading of the city as a retained
 * topic, listed by filter, read one at a time, walked as a tree, or watched live like `stats`; read-only, like `stats`.
 * `feature` is the feature inspector (09_Cognition/features.ts, through the operator tier's surface): the named
 * readings of the city as one vector, read while locked, and each pedestrian's own (`person <n>`, `people`:
 * 09_Cognition/personFeatures.ts), read while locked too; `steer`, `clamp`, `release` and `reset` are the operator's.
 * `ring0` is the elite tier above the operator tier: a passphrase (set once, kept by the host as a salted hash) opens
 * Crimson Noir Script's writes for the session; its status and lock work while locked, unlock and set need the operator
 * tier. `noir` is the console's second language (noirscript/): statically typed, compiled to bytecode and run on a
 * bounded VM; it reads the city's columns as copies through the bridge's `soa` surface, and its write intrinsics reach
 * the city only through the elite tier's surface (`ring0`), failing while that tier is locked.
 * What breaks if it is removed? The terminal cannot interpret a single line.
 */
import type {
  AccessBridge, ActEnd, ActEvent, ActsBridge, AgentBridge, AskResult, ConciergeBridge, EliteWrites, ExecResult, GateTether, GoalPlan, HalDevice, HardwareReport, HarnessReport, LangBridge, LanesBridge, LookBridge, LookChange, MemoryBridge, MicBridge, MindStatus, ModelBridge,
  NetBridge, NetReport, OperatorBridge, PendingAct, Piece, PingKind, PingPick, ProgressBridge, RecordBridge, RecruitBridge, Ring0Stats, RobotConsole, RobotRow, RunResult, SayResult, TerminalBridge, TopicBridge, VoiceStatus,
} from './bridge.ts'
import { offlineBridge } from './bridge.ts'
import type { QualityState, RecordingState } from '../../05_Observe_Environment/telemetry.ts'
import type { SwarmReport, SwarmStatus } from '../../08_Swarm/orchestrator.ts'
import { Machine } from './repl.ts'
import { ELITE_LIMITS, EMPTY_TABLES, NoirSession, type NoirHost, type NoirTables } from './noirscript/index.ts'
import { BUILTIN_NAMES, Later, MANUAL, OsError, PROGRAMS, SEAL_BYTES, System, hasOperator, sealed, sha256, type CityHost, type CityLine, type CityResult, type TtyEvent } from './os/index.ts'
import { CITY_MANUAL, cityFiles } from './cityfs.ts'
import { CNS_MANUAL, cnsPrograms } from './cnsbin.ts'
import { LESSONS, finishedFrom, finishedText, lessonAfter, lessonHint, lessonList, lessonNext, lessonStart, lessonStop, lessonWhole, newLessonRun, type LessonRun } from './lessons.ts'

/** The roster's pronoun choices, as its usage line names them (08_Swarm/roster.ts PRONOUNS; roster.test.ts pins the two). */
export const PRONOUN_WORDS = 'they/them|she/her|he/him|any'
/** A goal is at most this long (06_Make_Decisions/intent.ts GOAL_MAX; intent.test.ts pins the two). */
export const GOAL_CHARS = 160

export type LineKind = 'out' | 'err' | 'cmd' | 'sys'

/** 'cmd' echoes an entered line (the terminal prefixes the prompt); 'sys' is dim console chatter. */
export interface Line { kind: LineKind; text: string }

/**
 * Text that arrives over time (a model's answer): the terminal shows it live, under the command's lines, until the
 * command's `pending` settles, and then prints `pending`'s lines in its place.
 */
export interface TextStream {
  /** Calls `fn` with each piece as it arrives: text of the answer, or a token of thinking. Returns the unsubscribe. */
  subscribe(fn: (piece: Piece) => void): () => void
}

/** How a live view draws its next frame from the bridge (`stats`, `topic watch`): the terminal calls it ~4 times a second. */
export type LiveFrame = (b: TerminalBridge) => string[]

/**
 * `live`: redraw the view in place until cancelled, each frame drawn by the function from the bridge (lines are the
 * first frame). `pending`: lines that arrive later (a device picker, a script, a harness). `stream`: text shown live
 * until `pending` settles. `clear` wipes the screen, `close` hides the console, `boot` asks the host to reload the
 * page on that track ('gui': the city; 'tty': the full-screen console alone, ?boot=tty).
 */
/** `map`: the host keeps the choice (`default` forgets it) and reloads the page on that map (App.tsx remap). */
export interface CommandResult { lines: Line[]; clear?: boolean; live?: LiveFrame; close?: boolean; boot?: 'gui' | 'tty'; map?: 'city' | 'lakefront' | 'default'; pending?: Promise<Line[]>; stream?: TextStream }

/** Quality tier indices: -1 = Lite (governor.ts LITE, below the table) … 0 = Minimal … 4 = Ultra … 5 = Peak (governor.ts PEAK, above the table). */
const MIN_TIER = -1
const MAX_TIER = 5
/** A script slower than this gets its wall time printed after its output. */
const SLOW_MS = 500
/** An R0 line that took this many steps or more gets its count printed after its output. */
const R0_NOTE_STEPS = 100_000
const NOIR_NOTE_STEPS = 100_000
/** What a Crimson Noir Script write intrinsic fails with while the elite tier is locked (operator.ts's requireElite says the same). */
const NOIR_LOCKED = "elite tier locked: 'ring0 unlock --elite <passphrase>' opens it"
/** What an exam intrinsic fails with on a host without the first walk's exam (the console shell). */
const NOIR_NO_EXAM = 'no first walk in this shell: the exit program runs in the city'
/** The exit program as `tutorial program` prints it where no exam is wired (09_Cognition/firstWalk.ts PROGRAM is the one source; a test pins them equal). */
const EXAM_PROGRAM: readonly string[] = Object.freeze(['let seal = verify_ring0();', 'let swarm = spawn_subagents(24, "sim2real_workplaces");', 'unlock_city(seal, swarm);'])
/** A number as typed for a point: -12, 3.5. */
const NUMBER = /^-?\d+(?:\.\d+)?$/

/** Drives `help` and Tab completion. Order is the order `help` prints. */
const CORE = [
  { name: 'help', usage: 'help [command]', summary: 'list commands, or explain one' },
  { name: 'stats', usage: 'stats [--once]', summary: 'live Rapier3D, frame, crowd and kernel readout' },
  { name: 'laws', usage: 'laws', summary: 'the four laws the kernel and the action gate enforce, in rank order' },
  { name: 'kernel', usage: 'kernel', summary: 'interventions per law, Solid->Sensor flips' },
  { name: 'topic', usage: 'topic [list [<filter>]|get <topic>|tree [<prefix>]|watch [<filter>]]', summary: 'the unified namespace: every reading as a retained topic under Enterprise/JCS/Site/AgentCity (~); filter with + for one level and # for the rest' },
  { name: 'feature', usage: 'feature [list|top <k>|watch|<NAME>|person <n>|people|steer <NAME> <-1..1>|clamp <NAME> <0..1>|release <NAME>|reset|prompt|about]', summary: "the feature inspector: named readings of the city in [0, 1], sparsified and ranked, and of each person in the crowd (person, people); steer and clamp lean the agents' prompts and the tuning knobs (operator)" },
  { name: 'quality', usage: 'quality [auto|lite|peak|-1|0-5]', summary: 'show or set the render quality tier' },
  { name: 'hardware', usage: 'hardware', summary: 'the machine the city sized itself for: its class (phone, desktop, workstation), the adapter and its limits, the lanes simulated, the frame-time percentiles' },
  { name: 'time', usage: 'time [HH[:MM]]', summary: 'show or set the city clock' },
  { name: 'audio', usage: 'audio [on|off|0-100]', summary: 'show or set the soundscape' },
  { name: 'ghost', usage: 'ghost [on|off]', summary: 'ghost view: the physics shapes as code over the frame (view-only; G)' },
  { name: 'rain', usage: 'rain [on|off]', summary: 'binary code falling through the city as particles; people and cars pass through each other (M)' },
  { name: 'xr', usage: 'xr [vr|ar|off]', summary: 'the headset (WebXR over WebGPU): the status, enter VR or AR, or leave' },
  { name: 'render', usage: 'render [on|off]', summary: 'draw the city, or stop drawing it (physics, audio and this console keep running)' },
  { name: 'captions', usage: 'captions [on|off]', summary: 'closed captions for every sound: engines, signals, speech, pings (view-only)' },
  { name: 'haptics', usage: 'haptics [on|off]', summary: "controller rumble and phone vibration: the guardrails' feel and a check's tap (the triggers' resistance stays)" },
  { name: 'ping', usage: 'ping [go|look|gather|wait|clear]', summary: 'mark where you look for your swarm (view-only; shown on the minimap and captioned; Q); alone, the marks standing' },
  { name: 'look', usage: 'look [show [<agent>]|<slot> <n|name>|preset <name>|build <name>|face <name>|garment <name>|code <code>|random [<seed>]|shuffle <section> [<seed>]|save [<name>]|saved|wear <name|number>|forget <name|number>|reset]', summary: "your look from the crowd's wardrobe (body, build, height, mass, muscle, shoulders, hips, legs, posture, head, face shape, skin, vitiligo, freckles, a mole, a scar, a birthmark, eye colour, makeup, hair, curl, hair dyes and highlights, headwear, facial hair, hearing devices, studs, prosthetic, garments, cuts, top, weaves, trouser and skirt cuts, bottom, shirt, shoe style, shoes, shoe finish, heel, tie, tie style, lapel pin, eyewear, frames, headphones, watch, bag, bag style, cup, umbrella, tattoos and their ink, sleeves), and up to eight saved to wear again" },
  { name: 'car', usage: 'car [show [<body style>]|style <body style|auto>|parts [<slot>]|<slot> <n|name>|buy [<slot> <n|name>]|preset <name>|code <code>|random [<seed>]|reset]', summary: "your car builds from the workshop: paint, wheels, stance, body kit, lights and vinyl for the car at the wheel (or the body style car style names); a part is bought once and fits every car that can take it" },
  { name: 'agent', usage: 'agent [new <name>|<name> pronouns|role|voice|look|name <value...>|hire <name> [<skill>]|dismiss <name>|forget <name>|voices]', summary: 'your own agents: name, pronouns, role, voice and look; hire one into a pedestrian with a skill (they answer ask and say as themselves)' },
  { name: 'sloane', usage: 'sloane [on|off|voice <name>|voices|say <text...>]', summary: "the concierge's spoken voice: the speech provider's voice at your own head when say has one, else the browser's offline voice" },
  { name: 'mic', usage: 'mic [on|off]', summary: "the microphone: the HUD's pill, the on-device voice detector and barge-in over Sloane; on a first visit, in a browser or an app, it opens as the city starts; after that it opens at the start if you left it on, and mute releases the device (V, the right stick's click, the pill, the touch Menu)" },
  { name: 'access', usage: 'access [contrast auto|high|normal|vision none|protan|deutan|tritan|text 100|125|150|175|200|captions normal|large|huge|dwell on|off|scan on|off|pad both|left|right|announce on|off|keys auto|on|off|fade on|off|glass auto|on|off|reset]', summary: 'accessibility: high contrast for every card, a colour-vision filter over the frame (protan, deutan, tritan), the text size of every card, the caption size, the dwell click, single-switch scanning, a one-handed pad layout, the screen reader\'s lines, the on-screen keys, the interface resting while nothing needs it, the glass blurred or solid; kept between visits (?contrast= ?vision= ?ui= ?captions= ?dwell= ?scan= ?pad= ?announce= ?keys= ?fade= ?glass= for one visit)' },
  { name: 'lang', usage: 'lang [list|auto|<tag>]', summary: "the language of the page's words: the device's own by default, or one you pick (kept between visits; ?lang= for one visit); list shows each with how much of it is translated" },
  { name: 'goal', usage: 'goal <words...>', summary: 'tell the city a goal in plain words, as you would tell Sloane: what can be done now is done, the rest is explained' },
  { name: 'lanes', usage: 'lanes [ledger [verify]|stop]', summary: 'the team at work (Sloane\'s for a goal, or the first walk\'s swarm): each sub-agent\'s lane, its word, its reading or why it was isolated; ledger prints the fault chain; stop closes the lanes' },
  { name: 'progress', usage: 'progress [table|train <skill>|reroll|reset [--yes]]', summary: 'your level, XP, credits, hero points and skills; what a check pays; spend a skill increase or a hero point' },
  { name: 'hal', usage: 'hal [pair hid|serial|ble]', summary: 'hardware bus devices; pair a controller' },
  { name: 'robot', usage: 'robot [relay <ws url> <token>|relay off|spawn <id> [<x> <z>]|urdf <url> [<name>]|demo [<name>]|cell [<kind> <station>]|mode <id> twin|leader|watch|sim|set <id> <joint> <q>|arm <id>|disarm <id>|calibrate <id> <joint>|fit <id> <joint>|shape <id> [<seed>|off]|remove <id>]', summary: 'the robots: physical ones over HAL/1 or the loopback relay, simulated ones from a URDF file or a workstation cell; their bodies in the physics realm as twins or leaders, every setpoint through the gate; fit takes the better of two actuator models, shape randomizes the body\'s domain by a seed (relay, spawn, cell, urdf, arm, calibrate, fit and shape are the operator\'s)' },
  { name: 'recruit', usage: 'recruit [<skill>|rally <agent> [<x> <z>]|listen|stop|install|dismiss]', summary: 'ask someone nearby with a skill over, or an Active recruit to the pinged point; listen by voice (on-device)' },
  { name: 'memory', usage: 'memory [<agent>|forget <agent>|forget all]', summary: 'what the people you recruit remember in this city; forget erases it (operator)' },
  { name: 'clear', usage: 'clear', summary: 'clear the screen (Ctrl+L)' },
  { name: 'history', usage: 'history', summary: 'lines entered this session' },
  { name: 'echo', usage: 'echo [text]', summary: 'print text' },
  { name: 'uname', usage: 'uname [-asnrvmi]', summary: 'system information' },
  { name: 'whoami', usage: 'whoami', summary: 'print the current user' },
  { name: 'version', usage: 'version', summary: 'print the product version' },
  { name: 'boot', usage: 'boot [gui|tty|status]', summary: 'which shell is up; boot gui reloads as the city, boot tty as this console alone (?boot=tty, no 3D engine)' },
  { name: 'map', usage: 'map [city|lakefront|default|status]', summary: 'which map is walked; map city reloads into the procedural city (people and traffic), map lakefront into the metropolis; the choice is kept until map default' },
  { name: 'rooms', usage: 'rooms', summary: 'the indoor workplaces of this map: slot, kind, lot, doorway, stations and name (the city has sixteen; the metropolis the lots its window gave)' },
  { name: 'r0', usage: 'r0 <words...>|r0 reset|r0 words', summary: "the console's own stack machine (Turing-complete, sandboxed: it reaches nothing of the city)" },
  { name: 'noir', usage: 'noir <source>|noir reset|noir words|noir asm <source>', summary: "Crimson Noir Script, the console's typed, compiled language (a bounded bytecode VM with lane types; reads the city's columns as copies; its writes need the elite tier)" },
  { name: 'tutorial', usage: 'tutorial [<n>|hint|next|stop|status|program]', summary: "the console lessons, in Crimson Noir Script and then on files and the shell (tutorial lists them, tutorial <n> starts one), and Sloane's first walk: the stage you are on, and the three-line program that ends it from any stage" },
  { name: 'exit', usage: 'exit', summary: 'close the console (also Esc, or the key left of 1 on an empty line)' },
] as const

/** The operator tier; every one of these that changes anything is refused until `operator unlock`. */
const OPERATOR = [
  { name: 'operator', usage: 'operator [unlock|lock|status]', summary: 'the operator tier: scripts, tuning keys, harnesses' },
  { name: 'ring0', usage: 'ring0 [status|unlock --elite <passphrase>|lock|elite set <passphrase>]', summary: "the Ring-0 elite tier above the operator tier: a passphrase opens Crimson Noir Script's writes and raised limits for this session; the laws stay out of reach" },
  { name: 'run', usage: 'run <skill>[,<skill>...]: <js...>', summary: 'run a script against sim.* while someone tethered has the skill (Shift+Enter adds a line)' },
  { name: 'ask', usage: 'ask [<skill>[,<skill>...]: <prompt...>|provider <name>|connect <provider> [<url>] [<key>]|model <name>|server <url>|key <key>|effort <level>|think on|off|api <format>|vram <GB>|auto|file [forget <name>|load|unload|log]|gpu auto|on|off|stop]', summary: 'ask the model, answering as someone tethered with the skill; the answer streams in' },
  { name: 'swarm', usage: 'swarm [run [--agents <1-5>] <goal...>|plan [--agents <1-5>] <goal...>|status|stop|roles|guardrails|audit [verify]]', summary: 'a goal over up to five roles (architect, coder, tester, auditor, verifier), one gated prompt each, guardrails before and after, a hash-chained audit trail' },
  { name: 'act', usage: 'act [ok|no|log [verify]|list|gate]', summary: 'a city action an agent proposed: allow it, refuse it, read the hash-chained trail, list the catalogue, or read the gate it passes' },
  { name: 'say', usage: 'say [<skill>[,<skill>...]: <text...>|voice <name>|model <name>|server <url>|provider local|elevenlabs|key <key>|none|auto on|off|stop]', summary: 'said aloud by someone tethered with the skill, from where they stand (a speech server on this machine; or ElevenLabs through a gateway on it)' },
  { name: 'api', usage: 'api [path]', summary: 'the script API, or one branch of it' },
  { name: 'get', usage: 'get [path]', summary: 'read physics.* and shaders.* tuning keys' },
  { name: 'set', usage: 'set <path> <value>', summary: 'write a physics.* or shaders.* tuning key' },
  { name: 'harness', usage: 'harness [list|run <name>]', summary: 'physics harnesses: kernel stop, First-Law floor, sanctuary, brakes, lights, the spatial sweep' },
  { name: 'record', usage: 'record [start [canvas|camera]|stop|status]', summary: 'record the view (or the camera) with per-frame telemetry to a local .agv file' },
  { name: 'net', usage: 'net [join <ws-url> [<token>]|leave|status|forget]', summary: 'the opt-in network session: join a room on this machine with its token (kept on this machine), leave it, read it' },
  { name: 'sim', usage: 'sim', summary: 'one-screen summary of the simulation' },
] as const

const COMMANDS = [...CORE, ...OPERATOR] as const

type Name = (typeof COMMANDS)[number]['name']

const NAMES: readonly string[] = COMMANDS.map((c) => c.name).sort()

/** Commands whose argument is the rest of the line, untokenized (a script, a prompt or an R0 line keeps its quotes and newlines). */
/**
 * The feature inspector's dictionary, for completion (09_Cognition/features.ts FEATURES, in lane order; the terminal
 * imports only types of the rest of the engine, so the ids are spelled here and a test pins them to the dictionary).
 */
export const FEATURE_IDS: readonly string[] = Object.freeze([
  'CIVIC_COOPERATION', 'TRAFFIC_YIELD', 'SANDBOX_COMPLIANCE', 'CROWD_CALM', 'SIGNAL_DISCIPLINE', 'FLEET_RESTRAINT',
  'OPERATOR_OBEDIENCE', 'SELF_PRESERVATION', 'FRAME_HEALTH', 'SHIELDING', 'RAIN_MODE', 'WORKDAY',
])

const RAW: ReadonlySet<string> = new Set(['run', 'ask', 'say', 'r0', 'ring0', 'noir', 'goal', 'agent', 'sloane', 'swarm'])

/**
 * The console's own state for as long as it is mounted, kept so definitions outlive a line: the R0 machine (repl.ts),
 * the Crimson Noir Script session (noirscript/index.ts), the operating layer (below, null without a host) and the
 * lesson running (lessons.ts).
 */
export interface ReplSession { machine: Machine; noir: NoirSession; os: OsSession | null; lesson?: LessonRun }

/**
 * A session. With a host (clocks, random bytes, somewhere to keep the disk) it also starts the console's operating
 * layer (os/): files, programs and a shell behind the same prompt. Without one, the console is its command table
 * alone, as it was before the layer existed.
 */
export function replSession(host: OsHost | null = null): ReplSession {
  const session: ReplSession = { machine: new Machine(), noir: new NoirSession(), os: null, lesson: newLessonRun() }
  if (host !== null) session.os = new OsSession(session, host)
  return session
}

/**
 * Where the console's disk is kept between visits (the host's own storage). `load` gives the saved image, or null
 * when there is none; it is refused when the storage cannot be read (the console then says at once that its files are
 * not kept, and saves nothing over what may still be there). `save` puts an image over the one this page last loaded or
 * saved: 'kept'; 'stale' when another page saved since (nothing is written, so the newer disk is not lost); 'failed'.
 * With `now` the page is going: the write is asked for and committed at once, with no read first (a page being
 * reloaded runs nothing more, and its storage work ends with it), so a store learns of another page's newer save
 * some other way (a message between pages) and is told as much in its own docs.
 * `setAside` keeps an image that failed its checks under another name, so it is never written over unseen; false
 * when the copy could not be kept (the console then leaves the stored image alone for the visit).
 */
export interface DiskStore {
  load(): Promise<Uint8Array | null>
  save(image: Uint8Array, now?: boolean): Promise<'kept' | 'stale' | 'failed'>
  setAside(image: Uint8Array): Promise<boolean>
}

/** What the host hands the console's operating layer: the brand it boots under, two clocks, random bytes, a store. */
export interface OsHost {
  readonly brand: TerminalBridge['brand']
  /** Milliseconds that only go up. */
  clock(): number
  /** Milliseconds since 1970. */
  wall(): number
  /** Fills an array with bytes nobody can foretell (/dev/random); without it that device says it has none. */
  entropy?(bytes: Uint8Array): void
  /** Where the disk is kept; without one, files last as long as the page. */
  readonly disk?: DiskStore | null
  /**
   * The SHA-256 of `bytes`, from a digest that does not hold the page up (the browser's own); a save seals the disk's
   * image with it, and the saved image's seal is checked with it before the disk is restored. Without one, or when it
   * fails, the layer's own SHA-256 does both, at once. It must answer or fail within a bounded time (the console's
   * start waits on it).
   */
  digest?(bytes: Uint8Array): Promise<Uint8Array>
}

/** The most kernel calls one turn of the layer may take, so a clock that stands still (a test's) still bounds it. */
const PUMP_STEPS = 200_000
/** How long a typed line may run before the console answers with what it has so far; the rest follows as it comes. */
export const LINE_MS = 30
/**
 * The most console commands the shell may run in one turn of the layer (a file read or written under /proc/city or
 * /sys/city counts as one): past it, a command waits for the next turn, in order. A loop in the shell then drives the
 * city at a pace typing could, and never fills the engine's queue of commands for the physics, which drops what does
 * not fit (the player's own among them).
 */
export const CITY_TURN_MAX = 32
/**
 * A turn's share lasts this long (a frame) when the turn was given because something the layer waited for arrived: a
 * loop whose command answers at once (a promise already settled) would otherwise get a new share on every answer and
 * never let the page draw.
 */
const SHARE_MS = 16

/** What the console says when the shell would answer a proposal: only a person at the prompt does. */
const ANSWERED_AT_THE_PROMPT = 'act: a proposal is answered at the prompt: type act ok, act no, y or n on its own'

/**
 * Whether a console command, run for the shell or for a file, would decide the proposal that waits (allow or refuse
 * it). A job, a loop or a script could otherwise answer a proposal nobody had read, in the person's name.
 */
const decides = (name: string, args: readonly string[]): boolean => name === 'act' && (args[0] === 'ok' || args[0] === 'no')

/** An http(s) address with no name or password in it: what `ask connect` may take before a key, kept in clear. */
const PLAIN_URL = /^(https?:\/\/[^\s@]*)(?:\s+([\s\S]*))?$/i

/**
 * The secret a console command run for the shell carries, as the handler takes it: the key of `ask key` and `say key`
 * (not `none`, which clears it), what follows the provider (and a plain address) in `ask connect`, the token of
 * `net join`, the passphrase of `ring0 unlock --elite` and `ring0 elite set`. Null when it carries none. `args` are as
 * the handler reads them (the rest of the line, whole, for a command that takes it so).
 */
function secretOf(name: string, args: readonly string[]): string | null {
  const rest = (args[0] ?? '').trim()
  const kept = (value: string | undefined): string | null => {
    const v = (value ?? '').trim()
    return v === '' ? null : v
  }
  if (name === 'ask' || name === 'say') {
    const key = /^key\s+(\S[\s\S]*)$/.exec(rest)
    if (key) return /^none$/i.test(key[1].trim()) ? null : kept(key[1])
    if (name === 'say') return null
    const connect = /^connect\s+\S+\s+(\S[\s\S]*)$/.exec(rest)
    if (!connect) return null
    const url = PLAIN_URL.exec(connect[1])
    return url ? kept(url[2]) : kept(connect[1])
  }
  if (name === 'ring0') {
    const pass = /^unlock\s+--elite\s+(\S[\s\S]*)$/.exec(rest) ?? /^elite\s+set\s+(\S[\s\S]*)$/.exec(rest)
    return pass ? kept(pass[1]) : null
  }
  if (name === 'net') return args[0] === 'join' ? kept(args[2]) : null
  return null
}

/** A result that is lines and nothing else: more lines may join it. */
const plainResult = (r: CommandResult): boolean =>
  !r.clear && !r.live && !r.close && !r.boot && !r.map && !r.pending && !r.stream

/**
 * The operating layer as the console holds it: the system (os/), the bridge and history the city's commands run
 * with when the shell calls them, what the layer printed and the console has not shown yet, and the saving of the
 * disk. The console asks two things of it: run a typed line (`run` does, below) and hand over what was printed
 * (`next`); and it takes the secrets console commands were handed by the shell (`takeSecrets`) to dot them in its
 * history. A host with a timer calls `pump` so that jobs in the background and lines that answer later go on.
 */
export class OsSession {
  readonly system: System
  /** The bridge and the history of the line being run: the shell runs the city's commands with these. */
  bridge: TerminalBridge
  history: readonly string[] = []
  /**
   * The line being run as the history keeps it, and the same line dotted where it holds a secret a console command took
   * from the shell since it was set: cut at `lineCut`, the earliest place in `line` (never in the dotted copy) any of
   * them starts, so a key found inside another, or overlapping it, never leaves the other's head. Each secret moves the
   * cut once, as it is taken: nothing grows while a loop runs.
   */
  private line = ''
  private lineKept = ''
  private lineCut = -1
  /** Whether the console has stored that line in its history: it takes the secrets (takeSecrets) right after it does. */
  private stored = false
  private readonly clock: () => number
  private readonly store: DiskStore | null
  private readonly digest: ((bytes: Uint8Array) => Promise<Uint8Array>) | null
  /** Console commands (and city files) run in this turn's share, against CITY_TURN_MAX, and when that share began. */
  private calls = 0
  private shareFrom = Number.NEGATIVE_INFINITY
  /** Whether the next turn is given because something the layer waited for arrived (rouse), not by the host's own timer or a key. */
  private roused = false
  /** Milliseconds this share's turns have taken so far (their own work, not the waits between them). */
  private spent = 0
  /**
   * Console commands past the turn's share, oldest first: each runs at the start of a later turn. Each answers whether
   * it ran (one whose shell gave up waiting for it, at Ctrl+C or when its job ended, is dropped instead).
   */
  private readonly owed: (() => boolean)[] = []
  /** Secrets console commands took from the shell since the console last asked (takeSecrets), each once. */
  private secrets = new Set<string>()
  /**
   * A wait for the line typed last to finish (whenDone): the line (with any rows typed after it while the shell read the
   * rest of it), what it printed so far, and what answers it then.
   */
  private awaiting: { line: string; readonly seen: Line[]; readonly then: (printed: readonly Line[], line: string) => readonly Line[] } | null = null
  /** Whether a line typed at the prompt has reached the shell since the page opened (lineGoing). */
  private typedOne = false
  /** What the layer printed, in order, each entry one result for the console to show. */
  private readonly queue: CommandResult[] = []
  /** The entries of the queue that are this class's own (lines only), which later lines may join. */
  private readonly own = new Set<CommandResult>()
  /** Why the disk is no longer saved (another page saved a newer one, the store keeps failing), once that is so. */
  private volatile: string | null = null
  /** The save on its way to the store, if one is. */
  private saving: Promise<void> | null = null
  /**
   * The body of that save, when it was asked for as a timed save (with a read first, committed when the page's task
   * ends): a page that goes before it has landed takes it with it, so the save made as the page goes asks for it again.
   */
  private asking: Uint8Array | null = null
  /**
   * The save whose image waits for the host's seal, if one does: its body, and once a save that may not wait (the page
   * going) has taken that body over, the promise of that save.
   */
  private sealing: { readonly body: Uint8Array; taken: Promise<void> | null } | null = null
  private failures = 0
  /** Milliseconds the last image took to make (saveCost). */
  private cost = 0
  /** The body of an image whose save failed, to try again before a newer one is made. */
  private unsaved: Uint8Array | null = null
  /** A saved disk that failed its checks: seen, and, until its copy is kept, a reason not to save over it. */
  private aside = false
  private holding = false
  /**
   * Called when something the layer waits for from outside has arrived (the saved disk, a city command's later
   * lines), so a host with a timer can give it a turn at once instead of at its next look.
   */
  wake: (() => void) | null = null

  constructor(session: ReplSession, host: OsHost) {
    this.clock = () => host.clock()
    this.store = host.disk ?? null
    this.digest = host.digest ? (bytes) => host.digest!(bytes) : null
    // Until the first line names the real bridge: the offline one, whose every reading says the engine is not running.
    this.bridge = offlineBridge(host.brand)
    const failed = (lines: readonly Line[]): boolean => lines.some((l) => l.kind === 'err')
    const cityLine = (l: Line): CityLine => ({ err: l.kind === 'err', text: l.text })
    /**
     * One of the console's commands run for the layer (by the shell, or for a file under /proc/city or /sys/city): the
     * same handler, checks and tier locks, but no check of its own. The line typed earns, once, when it has finished
     * (shellLine): a loop does not earn once a turn, and a check's lines never go down a pipe or into a file. Two more
     * things differ from a line typed alone, both decided before this is called: a proposal is never answered this way
     * (decides), and no more than CITY_TURN_MAX of them run in one turn (paced).
     */
    const handled = (name: string, args: string[], line: string): CommandResult => {
      // `history` lists the line as typed (and as the history keeps it), not the shell's words for the command; and the
      // earlier entries as the console's history will hold them once it has dotted the secrets taken since it last
      // asked, so a key handed over in this same turn (by an earlier line typed ahead, or the first half of this one)
      // is never listed, or written to a file, in clear.
      let said = name === 'history' && this.line !== '' ? this.typed : line
      let listed = this.history
      if (name === 'history' && this.line !== '' && (this.stored || this.secrets.size > 0)) {
        // The rows as one text with this line the last of them: the console's own last entry once it has stored the line
        // (dotted there by the console), else the line as it will store it. So a key typed over two lines (its first half
        // before an Enter that left the command open) is dotted in both, and the line is listed once.
        const rows = [...this.history]
        if (!this.stored && rows[rows.length - 1] !== this.line) rows.push(this.line)
        if (this.secrets.size > 0) scrubSecrets(rows, [...this.secrets])
        const last = rows[rows.length - 1]
        if (last !== undefined) {
          // Both are this line cut where a secret starts, or dots alone: the shorter is the one cut earlier.
          if (said.length < last.length) rows[rows.length - 1] = said
          else said = last
        }
        listed = rows
      }
      try {
        return HANDLERS[name as Name](args, this.bridge, listed, said, session)
      } catch (e) {
        return fail(`${name}: ${message(e)}`)
      }
    }
    const city: CityHost = {
      has: (name) => Object.hasOwn(HANDLERS, name),
      whole: (name) => RAW.has(name),
      run: (name, args, line, direct): CityResult => {
        const a = RAW.has(name) ? (args.length ? [args.join(' ')] : []) : [...args]
        // A secret the shell hands a command is recorded at once, whether or not the command takes it, so the console
        // can dot it in the history as it was typed (quoted, escaped, spaced out, after `sh -c`, over two lines).
        const secret = secretOf(name, a)
        if (secret !== null) {
          this.secrets.add(secret)
          const kept = [this.line]
          scrubSecrets(kept, [secret])
          if (kept[0] !== this.line) {
            // scrubSecrets keeps an entry up to where the secret starts and puts DOTS after it.
            const at = kept[0].length - DOTS.length
            if (this.lineCut < 0 || at < this.lineCut) {
              this.lineCut = at
              this.lineKept = `${this.line.slice(0, at)}${DOTS}`
            }
          }
        }
        const answered = decides(name, a)
        // What the shell waits for when the command is owed to a later turn. When the shell gives the wait up (it settles
        // this itself), its task ends, or a Ctrl+C it has yet to notice will make it, the owed command is dropped, not
        // run for nobody.
        const lines = new Later<readonly CityLine[]>()
        const by = this.system.running
        const made = answered ? fail(ANSWERED_AT_THE_PROMPT) : this.paced(() => handled(name, a, line), () => !lines.done && !this.system.givesUp(by))
        if (!(made instanceof Later)) {
          const r = made
          let later: Later<readonly CityLine[]> | null = null
          if (r.pending) {
            const settle = new Later<readonly CityLine[]>()
            r.pending.then((lines) => settle.resolve(lines.map(cityLine)), () => settle.resolve([])).then(() => this.rouse())
            later = settle
          }
          // Straight to the console: the console shows the result itself, exactly as if the line had been typed alone.
          if (direct) return { lines: [], later, post: r, status: failed(r.lines) ? 1 : 0 }
          // Into a pipe or a file: the lines only. What a result would do to the console (clear it, close it, draw live) is left out.
          return { lines: r.lines.map(cityLine), later }
        }
        // Past the turn's share: the command runs at the start of a later turn and the shell waits for it. Straight to
        // the console, its result is then queued for the console in the order the shell would have posted it (the
        // shell posts nothing now); either way the lines the shell waits for are all of its lines, so a pipe gets them
        // and the status counts an error among them.
        made.settled((from) => {
          const r = from.value
          if (from.error !== null || r === undefined) {
            lines.resolve([{ err: true, text: `${name}: ${from.error?.message ?? 'no answer'}` }])
            return
          }
          if (direct) this.queue.push(r)
          const first = r.lines.map(cityLine)
          if (!r.pending) { lines.resolve(first); return }
          r.pending.then((more) => lines.resolve([...first, ...more.map(cityLine)]), () => lines.resolve(first)).then(() => this.rouse())
        })
        return direct ? { lines: [], later: lines, post: null, status: 0 } : { lines: [], later: lines }
      },
    }
    const files = cityFiles({
      bridge: () => this.bridge,
      command: (name, args) => (decides(name, args) ? [err(ANSWERED_AT_THE_PROMPT)]
        : Object.hasOwn(HANDLERS, name) ? handled(name, [...args], [name, ...args].join(' ')).lines : [err(`${name}: not found`)]),
      paced: (job) => {
        const by = this.system.running
        return this.paced(job, () => !this.system.givesUp(by))
      },
      tuning: () => {
        try {
          const op = this.bridge.operator
          return op && op.unlocked() ? tableRows(op.tuning()) : null
        } catch {
          return null
        }
      },
    })
    // The programs written in Crimson Noir Script (/bin/cns): a run that reads the city takes its one snapshot of the
    // tables within the same share of the city per turn as a console command or a city file, and an owed read is dropped
    // once the run has given it up.
    const programs = cnsPrograms({
      tables: () => this.bridge.soa?.tables() ?? EMPTY_TABLES,
      paced: (job) => {
        const by = this.system.running
        return this.paced(job, () => !this.system.givesUp(by))
      },
    })
    const store = this.store
    let image: Later<Uint8Array | null> | null = null
    /** Saved images whose seal the host's own digest found right, so restoring them spares the page its own SHA-256. */
    const checked = new WeakSet<Uint8Array>()
    if (store !== null) {
      const arriving = new Later<Uint8Array | null>()
      const digest = this.digest
      /** The saved image, once the host's digest (when it has one) has checked its seal; a wrong or failed check is left to the layer's own. */
      const check = (bytes: Uint8Array | null): Promise<Uint8Array | null> => {
        if (bytes === null || digest === null || bytes.length <= SEAL_BYTES) return Promise.resolve(bytes)
        const end = bytes.length - SEAL_BYTES
        let asked: Promise<Uint8Array>
        try {
          // A digest that answers bytes, or nothing, rather than a promise is taken as an answer, not a failed read.
          asked = Promise.resolve(digest(bytes.subarray(0, end)))
        } catch {
          return Promise.resolve(bytes)
        }
        return asked.then((seal) => {
          if (seal instanceof Uint8Array && seal.length === SEAL_BYTES && seal.every((x, i) => x === bytes[end + i])) checked.add(bytes)
          return bytes
        }, () => bytes)
      }
      store.load().then(check).then((bytes) => arriving.resolve(bytes), () => {
        // Unread is not empty: the disk starts new, nothing is saved over what the storage may hold, and the console says so now.
        this.lose('the storage could not be read, so nothing is written over what it may hold')
        arriving.resolve(null)
      }).then(() => this.wake?.())
      image = arriving
    }
    this.system = new System({
      hostname: host.brand.host,
      version: `${host.brand.name} ${host.brand.version}`,
      clock: this.clock,
      wall: () => host.wall(),
      image,
      sealChecked: (bytes) => checked.has(bytes),
      entropy: host.entropy ? (bytes) => host.entropy?.(bytes) : undefined,
      city,
      proc: files.proc,
      sys: files.sys,
      programs: { ...PROGRAMS, ...programs },
      manual: { ...MANUAL, ...CITY_MANUAL, ...CNS_MANUAL },
    })
    // The first turn: the tree is laid out and the shell reaches its prompt (or waits for the saved disk).
    this.pump(LINE_MS)
  }

  /** Gives the layer a turn of at most `ms` milliseconds and queues what it printed. */
  pump(ms: number, given = false): void {
    const start = this.clock()
    // A new share of console commands comes with each turn the host gives of its own accord (its timer, a typed line, a
    // key: `given` says so even when something arrived just before); a turn given because something arrived goes on
    // with the share it has until a frame has passed.
    if (given) this.roused = false
    if (!this.roused || start - this.shareFrom >= SHARE_MS) {
      this.calls = 0
      this.shareFrom = start
      this.spent = 0
    }
    this.roused = false
    // A turn given because something arrived keeps to the share's time as well as its count: what is left of `ms` once
    // the share's earlier turns have taken theirs. The waits between turns (for an answer, for the task that brings it)
    // are not the page's work and do not count. Answers that arrive as promises already settled then cannot chain
    // turns, one inside the next, past it (the page would never draw); the host's own timer gives the next share.
    const deadline = start + ms - this.spent
    if (start >= deadline) return
    // Tasks already asked to end (a Ctrl+C, a job stopped) end first, with what they stop as they go, so an owed
    // command whose task went with them is seen to be unwanted.
    if (this.owed.length > 0) this.system.settle()
    // The console commands owed from earlier turns run first, in order, within the share and the turn's time (one at
    // least, so a slow one still gets its turn).
    let ran = 0
    while (this.owed.length > 0 && this.calls < CITY_TURN_MAX && (ran === 0 || this.clock() < deadline)) {
      if (!this.owed.shift()!()) continue
      this.calls++
      ran++
    }
    this.take(this.system.run(PUMP_STEPS, deadline))
    this.spent += this.clock() - start
    this.answerWait()
    // A saved disk that failed its checks is copied under another name before anything is saved over it; if the copy
    // cannot be kept, the stored one is left alone and this visit's files are not kept.
    if (!this.aside && this.system.state === 'refused' && this.system.refused !== null && this.store !== null) {
      this.aside = true
      this.holding = true
      this.store.setAside(this.system.refused).catch(() => false).then((kept) => {
        this.holding = false
        if (kept) this.note('disk: the saved disk failed its check and was set aside; this is a new, empty one')
        else this.lose('the saved disk failed its check and could not be copied aside, so it is left where it is')
        this.rouse()
      })
    }
  }

  /** Something the layer waited for from outside arrived: the host is asked for a turn (one that goes on with the share it has). */
  private rouse(): void {
    this.roused = true
    this.wake?.()
  }

  /**
   * Runs `job` (a console command, or a city file read or written) now while this turn's share of them lasts and none
   * is owed from before; else owes it to a later turn and answers with a Later that holds what it gives then (or its
   * refusal). A job that answers with a Later of its own is waited for. An owed job that is no longer `wanted` by then
   * is dropped, refused as interrupted.
   */
  private paced<T>(job: () => T | Later<T>, wanted: () => boolean = () => true): T | Later<T> {
    if (this.owed.length === 0 && this.calls < CITY_TURN_MAX) {
      this.calls++
      return job()
    }
    const later = new Later<T>()
    this.owed.push(() => {
      if (!wanted()) {
        later.reject(new OsError('EINTR'))
        return false
      }
      let got: T | Later<T>
      try {
        got = job()
      } catch (e) {
        later.reject(e instanceof OsError ? e : new OsError('EIO', message(e)))
        return true
      }
      if (!(got instanceof Later)) { later.resolve(got); return true }
      got.settled((from) => {
        if (from.error !== null) later.reject(from.error)
        else later.resolve(from.value as T)
      })
      return true
    })
    return later
  }

  /**
   * The line being run as the history keeps it (secrets dotted), set by `run`: what `history` lists as its last row
   * when the shell runs it, as it does when the line is typed alone. Empty until a line is typed. Read back, it is also
   * dotted where it holds a secret a console command took from the shell since it was set, as the console's history
   * then is (`"ask" key ...; history > f` writes no key).
   */
  get typed(): string { return this.lineKept }

  set typed(line: string) {
    this.line = line
    this.lineKept = line
    this.lineCut = -1
    this.stored = false
  }

  /**
   * The secrets console commands took from the shell since the last call, oldest first (each handed over once). The
   * console calls it right after it stores a typed line, so from then on `history` lists that line as the console holds it.
   */
  takeSecrets(): string[] {
    const taken = [...this.secrets]
    this.secrets.clear()
    this.stored = true
    return taken
  }

  private take(events: readonly TtyEvent[]): void {
    for (const e of events) {
      if (e.kind === 'post') {
        // Only the shell posts, and only a city command's own result.
        const r = e.payload as CommandResult | null
        if (typeof r === 'object' && r !== null && Array.isArray(r.lines)) this.queue.push(r)
        continue
      }
      this.say({ kind: e.kind, text: e.text })
    }
  }

  private say(line: Line): void {
    const last = this.queue[this.queue.length - 1]
    if (last !== undefined && this.own.has(last)) { last.lines.push(line); return }
    const r: CommandResult = { lines: [line] }
    this.own.add(r)
    this.queue.push(r)
  }

  /** A line of the console's own about the layer (the disk's fate), in order with what the programs print. */
  private note(text: string): void {
    this.system.kernel.log(text)
    this.say(sys(text))
  }

  /** The next result to show, oldest first; null when everything printed has been shown. */
  next(): CommandResult | null {
    const r = this.queue.shift() ?? null
    if (r !== null) {
      this.own.delete(r)
      this.awaiting?.seen.push(...r.lines)
    }
    return r
  }

  /** The lines of everything printed and not shown yet, in order (`next` still hands each result over). */
  queued(): Line[] {
    return this.queue.flatMap((r) => r.lines)
  }

  /**
   * Waits for the line just typed to finish (System.settled: the shell back at its prompt, every typed line read), then
   * hands `then` everything that line printed (`seen`, what was shown of it already, and all shown since) and says what
   * it answers, after everything the line printed. A running lesson judges a shell line this way when it is still going
   * after its first moment (a slow device, a pipe that took longer). Only a line typed when nothing else was running may
   * wait (shellLine), so all it gathers is that line's. One wait at a time: a new one, `lineTyped` (a new line reached
   * the shell) or `lineStopped` (Ctrl+C) drops it.
   */
  whenDone(line: string, seen: readonly Line[], then: (printed: readonly Line[], line: string) => readonly Line[]): void {
    this.awaiting = { line, seen: [...seen], then }
  }

  /**
   * A row typed while the shell reads the rest of a command (a loop's body after its do): it belongs to the line a wait
   * is for, so the line judged then is the whole command, rows and all.
   */
  continueLine(rest: string): void {
    if (this.awaiting !== null) this.awaiting.line += `\n${rest}`
  }

  /**
   * Whether a line typed at the prompt is still going: one was handed to the shell, and the shell has not been back at
   * its prompt with every typed line read since (System.settled). A shell still starting up, with nothing typed yet, is
   * not a line going.
   */
  get lineGoing(): boolean { return this.typedOne && !this.system.settled }

  /**
   * A line typed at the prompt reached the shell: a wait for an earlier line ends, since what shows from now on may be
   * this one's.
   */
  lineTyped(): void {
    this.typedOne = true
    this.awaiting = null
  }

  /**
   * Ctrl+C (and the Stop button), told before the page interrupts the system: a wait for a line to finish ends, so a
   * stopped line (or one typed ahead, which the interrupt throws away unread) is never judged.
   */
  lineStopped(): void {
    this.awaiting = null
  }

  /** The wait whenDone set, once the line it waits for has finished: it is answered, and ends. */
  private answerWait(): void {
    const w = this.awaiting
    if (w === null || !this.system.settled) return
    this.awaiting = null
    const said = w.then([...w.seen, ...this.queued()], w.line)
    if (said.length > 0) this.tell(said)
  }

  /** Whether a call to `pump` would move anything: a task can run, or something printed waits to be shown. */
  get busy(): boolean { return this.queue.length > 0 || this.owed.length > 0 || !this.system.idle }

  /** Whether `first` and everything still queued behind it are lines alone, none of them an error (a line that may earn its check printed so). */
  clean(first: CommandResult): boolean {
    return [first, ...this.queue].every((r) => plainResult(r) && !r.lines.some((l) => l.kind === 'err'))
  }

  /** Lines of the console's own, after everything queued (the check a shell line earned). */
  tell(lines: readonly Line[]): void {
    for (const l of lines) this.say(l)
  }

  /** What the console shows before the next typed line: the shell's prompt, its continuation mark, or nothing while a job has the terminal. */
  get prompt(): string { return this.system.prompt }

  /**
   * Saves the disk if it changed since it was last saved. Resolves when the store has answered; never throws and never
   * rejects. The image is sealed with the host's digest when it has one (so a large disk does not hold the page up),
   * else with the layer's own SHA-256; with `now` (the page is going) it is sealed here and the store is asked before
   * this returns, and a save still waiting for the host's seal is taken over, so the newest change is not left behind
   * a seal that may never come. Asked while a save is with the store, it saves again once that one has answered, so the
   * newest change is not left out. An image that cannot be made (the browser refuses the memory for it) counts as a
   * failed save, and the change stays owed. Once another page has saved a newer disk, or saving has failed three times
   * running, nothing more is saved from this page and the console says so once (the files then last as long as the
   * page).
   */
  save(opts: { readonly now?: boolean } = {}): Promise<void> {
    const now = opts.now === true
    const sealing = this.sealing
    if (now && sealing !== null && sealing.taken === null && this.store !== null && this.volatile === null) {
      // The body that waits for its seal is sealed here, or a newer one is when the disk changed since: it holds both.
      let body = sealing.body
      try {
        body = this.image() ?? body
      } catch {
        // The newer image could not be made: the waiting one still holds what it held, and the change stays owed.
      }
      this.sealing = null
      const taking = this.put(this.store, body, true)
      sealing.taken = taking
      return taking
    }
    if (this.saving !== null) {
      // The page may be going, and nothing runs after it has: the newest image is asked for now, behind the one with
      // the store (a store keeps the order it is asked in), not once that one has answered.
      if (now && this.sealing === null && this.store !== null && this.volatile === null && !this.holding) {
        let body: Uint8Array | null
        try {
          body = this.image() ?? this.asking
        } catch {
          body = this.asking
          this.failed()
        }
        if (body !== null) return this.put(this.store, body, true)
      }
      return this.saving.then(() => this.save(opts))
    }
    if (this.holding || this.volatile !== null) return Promise.resolve()
    const store = this.store
    // With nowhere to keep a disk, a new one that holds only what every disk starts with has nothing to lose yet.
    if (store === null && this.unsaved === null && this.system.pristine) return Promise.resolve()
    // The disk as it is now when it changed since; else the body of the image whose save failed.
    let body: Uint8Array | null
    try {
      body = this.image() ?? this.unsaved
    } catch {
      this.failed()
      return Promise.resolve()
    }
    if (body === null) return Promise.resolve()
    if (store === null) {
      this.lose('this page has nowhere to keep them')
      return Promise.resolve()
    }
    this.unsaved = null
    return this.put(store, body, now)
  }

  /** The disk's image without its seal when it changed (System.snapshotBody), timed for saveCost. */
  private image(): Uint8Array | null {
    const start = this.clock()
    const body = this.system.snapshotBody()
    // Only an image made counts: asking a disk that has not changed costs nothing and says nothing of the next save.
    if (body !== null) this.cost = Math.max(0, this.clock() - start)
    return body
  }

  /**
   * Milliseconds the last image of the disk took to make, on the page's own thread (0 before the first): a host spaces
   * its saves by it, so saving a disk of many files never takes more than a small part of the page's time.
   */
  get saveCost(): number { return this.cost }

  /**
   * Seals `body` and hands the image to the store, then acts on the answer. Sealed here when `now` or the host has no
   * digest (the store is then asked before this returns); else with the host's digest, and with the layer's own
   * SHA-256 when that fails.
   */
  private put(store: DiskStore, body: Uint8Array, now: boolean): Promise<void> {
    this.asking = now ? null : body
    const ask = (image: Uint8Array): Promise<'kept' | 'stale' | 'failed'> => {
      try {
        return store.save(image, now).catch((): 'failed' => 'failed')
      } catch {
        return Promise.resolve('failed')
      }
    }
    const digest = this.digest
    let answer: Promise<'kept' | 'stale' | 'failed' | 'taken'>
    let mine: { readonly body: Uint8Array; taken: Promise<void> | null } | null = null
    if (now || digest === null) {
      let image: Uint8Array | null = null
      try {
        image = sealed(body, sha256(body))
      } catch {
        // The seal could not be made: a failed save, like one the store refused.
      }
      answer = image === null ? Promise.resolve<'failed'>('failed') : ask(image)
    } else {
      const record = { body, taken: null as Promise<void> | null }
      mine = record
      this.sealing = record
      const own = (): Uint8Array => sealed(body, sha256(body))
      let sealing: Promise<Uint8Array>
      try {
        // A seal that is not one (the wrong length, not bytes) is the host's fault, not the store's: the layer's own is used.
        sealing = Promise.resolve(digest(body)).then((seal) => (seal instanceof Uint8Array && seal.length === SEAL_BYTES ? sealed(body, seal) : own()), own)
      } catch {
        sealing = Promise.resolve().then(own)
      }
      answer = sealing.then((image) => {
        // A save that could not wait sealed this body itself and asked the store for it.
        if (record.taken !== null) return 'taken' as const
        this.sealing = null
        return ask(image)
      }, (): 'failed' | 'taken' => {
        if (record.taken !== null) return 'taken'
        this.sealing = null
        return 'failed'
      })
    }
    const saving: Promise<void> = answer.then((how) => {
      if (how === 'taken') return mine?.taken ?? undefined
      if (this.saving === saving) {
        this.saving = null
        this.asking = null
      }
      if (how === 'kept') { this.failures = 0; return }
      if (how === 'stale') { this.lose('another page of this site saved a newer disk (reload this one to open it)'); return }
      // A newer image will hold everything this one does: keep this one only while nothing newer was made or asked for.
      if (this.saving === null && !this.system.dirty) this.unsaved = body
      this.failed()
    })
    this.saving = saving
    return saving
  }

  /** One more save that failed in a row; the third gives up on keeping the files. */
  private failed(): void {
    if (++this.failures >= 3) this.lose('the browser refused to store them')
  }

  private lose(why: string): void {
    if (this.volatile !== null) return
    this.volatile = why
    this.unsaved = null
    this.note(`disk: files are not kept between visits from here on: ${why}`)
  }

  /** Whether a save is on its way to the store and has not been answered. */
  get saveOnItsWay(): boolean { return this.saving !== null }

  /** Whether the disk has changes that were not saved (and saving is still worth trying: not a new disk with nowhere to keep it). */
  get unsavedChanges(): boolean {
    return this.volatile === null && (this.unsaved !== null || (this.system.dirty && (this.store !== null || !this.system.pristine)))
  }
}


/** The model providers, as typed after `ask provider` (commands.test.ts pins them to 09_Cognition/router.ts, which this file must not import). */
export const PROVIDER_ARGS = ['auto', 'claude', 'inpage', 'llamacpp', 'native', 'ollama', 'openai', 'scripted'] as const

/** The harness names, for completion (commands.test.ts pins them to harness.ts, which this file must not import). */
export const HARNESS_NAMES = ['brake-distance', 'first-law-floor', 'kernel-stop', 'sanctuary', 'spatial', 'traffic-lights'] as const

const PAIR_KINDS: Record<string, 'hid' | 'serial' | 'bluetooth'> = { hid: 'hid', serial: 'serial', ble: 'bluetooth', bluetooth: 'bluetooth' }

/** The skills, as typed after `recruit` (commands.test.ts pins them to skills.ts, which this file must not import). */
export const SKILL_ARGS = [
  'accessibility', 'audio', 'c++', 'data', 'design', 'go', 'networking', 'python', 'robotics', 'rust', 'security', 'shaders', 'testing',
  'typescript', 'wgsl', 'writing',
] as const
const RECRUIT_ACTIONS = ['dismiss', 'install', 'listen', 'rally', 'stop'] as const

/** What `ask file` does beside choosing a file (alone, it opens the picker), and the GPU switch's modes. */
const MODEL_FILE_ACTIONS = ['forget', 'load', 'log', 'unload'] as const
const GPU_MODES = ['auto', 'off', 'on'] as const
/** The runtime's log lines `ask file log` prints at most (the newest). */
const LOG_SHOWN = 40

/** The kinds of ping and their words (commands.test.ts pins them to 08_Swarm/ping.ts, which this file must not import). */
const PING_KINDS = ['gather', 'go', 'look', 'wait'] as const
const PING_WORDS: Record<PingKind, string> = { go: 'go there', look: 'look there', gather: 'gather there', wait: 'wait there' }

/** The look's slots, bodies and presets, as typed after `look` (commands.test.ts pins them to 03_Spawn_Agents/look.ts, not imported here). */
export const LOOK_SLOT_ARGS = [
  'body', 'height', 'mass', 'muscle', 'shoulders', 'hips', 'legs', 'posture', 'head', 'brow', 'jaw', 'chin', 'cheek', 'nose', 'eyes', 'lips',
  'skin', 'age', 'undertone', 'vitiligo', 'freckles', 'mole', 'scar', 'scarTone', 'birthmark', 'birthmarkTone',
  'iris', 'irisLeft', 'eyeMakeup', 'eyeShade', 'lipColour', 'lipFinish', 'blush', 'blushPlace',
  'hairStyle', 'curl', 'hairColour', 'highlight', 'highlightColour', 'headwear', 'headwearColour',
  'facialHair', 'hearing', 'earStuds', 'noseStud', 'studMetal', 'prosthetic', 'prostheticFinish',
  'layer', 'cut', 'top', 'topWeave', 'trim', 'bottomCut', 'bottom', 'bottomWeave', 'shirt', 'footwear', 'shoes', 'shoeFinish', 'heel', 'tie', 'tieStyle', 'scarf', 'lapelPin',
  'eyewear', 'frames', 'headphones', 'watch', 'bag', 'bagStyle', 'cup', 'umbrella',
  'tattooHand', 'tattooHandR', 'tattooNeck', 'tattooNape', 'tattooInk', 'sleeves', 'tattooForearm', 'tattooForearmR',
  'legwear', 'tattooCalf', 'tattooAnkleR',
] as const
export const LOOK_BUILD_ARGS = ['athletic', 'broad', 'full', 'lean', 'muscular', 'slight', 'soft', 'stocky'] as const
export const LOOK_BODY_ARGS = ['pantsuit', 'skirt suit', 'smart casual', 'suit'] as const
export const LOOK_PRESET_ARGS = ['burgundy pantsuit', 'camel blazer', 'camel skirt suit', 'charcoal suit', 'cream pantsuit', 'navy blazer', 'navy skirt suit', 'navy suit'] as const
export const LOOK_FACE_ARGS = [
  'broad nose', 'broad square', 'broad triangle', 'defined long', 'defined oval', 'diamond', 'full heart', 'full lips', 'full round', 'heart', 'long',
  'narrow diamond', 'narrow heart', 'narrow long', 'narrow nose', 'oval', 'rectangle', 'round', 'soft oval', 'soft round', 'soft square', 'square',
  'triangle', 'wide eyes',
] as const
export const LOOK_WEAVE_ARGS = [
  'batik', 'cashmere', 'chalk stripe', 'glen check', 'herringbone', 'houndstooth', 'linen', 'merino', 'pinstripe', 'plain', 'silk', 'strip weave',
  'tartan', 'tweed', 'twill', 'windowpane',
] as const
export const LOOK_CUT_ARGS = [
  'band collar', 'belted', 'cardigan', 'cropped', 'double-breasted', 'notch lapel', 'open front', 'patch pockets', 'peak lapel', 'quilted',
  'shawl collar', 'side closure', 'turtleneck', 'waistcoat', 'wrap front', 'zip front',
] as const
/** The lower cuts, trousers' and skirts' together (the host takes the names the body wears). */
export const LOOK_BOTTOM_CUT_ARGS = [
  'A-line', 'back vent', 'belted', 'box pleat', 'button front', 'cropped', 'culottes', 'flared', 'high-waisted', 'midi', 'midi A-line', 'midi pencil',
  'palazzo', 'panelled', 'pencil', 'piped seam', 'pleated', 'pleated turn-ups', 'pressed crease', 'side stripe', 'slim', 'straight', 'tapered', 'tulip',
  'turn-ups', 'wide-leg', 'wrap',
] as const
/** The garments, tops and lower garments together. */
export const LOOK_GARMENT_ARGS = [
  'A-line skirt', 'band-collar batik jacket', 'band-collar jacket', 'band-collar long coat', 'band-collar silk jacket', 'belted jacket', 'belted trench coat',
  'box-pleat check skirt', 'button-front skirt', 'cashmere blazer', 'cashmere cardigan', 'chalk stripe suit jacket', 'check overcoat',
  'cropped houndstooth jacket', 'cropped jacket', 'cropped linen trousers', 'dinner trousers', 'double-breasted chalk stripe jacket',
  'double-breasted glen check jacket', 'double-breasted overcoat', 'double-breasted suit jacket', 'flared trousers', 'glen check trousers',
  'herringbone blazer', 'herringbone overcoat', 'houndstooth blazer', 'linen blazer', 'merino cardigan', 'midi A-line skirt', 'midi pencil skirt',
  'palazzo trousers', 'peak-lapel pinstripe jacket', 'peak-lapel suit jacket', 'pencil skirt', 'pinstripe suit jacket', 'pinstripe suit trousers',
  'pinstripe waistcoat', 'pleated chinos', 'pleated skirt', 'pleated tweed trousers', 'quilted coat', 'quilted jacket', 'shawl-collar dinner jacket',
  'side-closure jacket', 'side-closure silk jacket', 'silk evening jacket', 'silk wrap jacket', 'strip-weave blazer', 'tapered chinos',
  'turn-up wool trousers', 'turtleneck and blazer', 'turtleneck and tweed jacket', 'tweed blazer', 'tweed waistcoat', 'twill culottes',
  'unbuttoned blazer', 'unbuttoned linen blazer', 'waistcoat', 'wide-leg trousers', 'windowpane blazer', 'wrap coat', 'wrap jacket', 'wrap skirt',
  'zip-front jacket',
] as const
/**
 * What a tattoo zone may hold: none and the sixty-four designs by name (03_Spawn_Agents/tattoo.ts TATTOO_MOTIFS),
 * sorted. Typed after any of the four zones; a number is the option's place, 1-based, so 1 is none.
 */
export const LOOK_TATTOO_ARGS = [
  'ammonite', 'anchor', 'anemone', 'apple blossom', 'archimedean spiral', 'atom', 'botanical vine', 'braided rope band', 'cherry blossom',
  'circuit trace', 'comet', 'compass rose', 'daisy', 'dandelion clock', 'diamond', 'dogwood', 'double helix', 'eclipse', 'eucalyptus sprig',
  'euler identity', 'fern leaf', 'fibonacci spiral', 'forget-me-not', 'four-point star', 'gulls in flight', 'heartbeat line', 'hexagon', 'hibiscus',
  'honeycomb', 'hot air balloon', 'isometric cube', 'laurel sprig', 'lavender sprig', 'lighthouse', 'moon phases', 'mountain range', 'nautilus shell',
  'nested diamonds', 'nested triangles', 'none', 'ocean wave band', 'olive branch', 'orbits', 'origami cranes', 'paper plane', 'pentagon',
  'pine twig', 'ringed planet', 'rope coil', 'sailboat', 'scalloped arc band', 'sea star', 'snail shell', 'snowflake', 'soundwave band', 'sparkles',
  'spiral galaxy', 'star chart', 'storm spiral', 'sunburst', 'sunflower', 'triangle', 'water ripples', 'waxing crescent', 'wheat ear',
] as const
/** The eight inks by name (tattoo.ts TATTOO_INKS), sorted: one ink colours every zone of a look. */
export const LOOK_INK_ARGS = ['black', 'brick red', 'forest green', 'gold leaf', 'grey wash', 'indigo', 'luminescent', 'white'] as const
const LOOK_ACTIONS = ['build', 'code', 'face', 'forget', 'garment', 'preset', 'random', 'reset', 'save', 'saved', 'show', 'shuffle', 'wear'] as const
/** The sections `look shuffle` draws again (03_Spawn_Agents/look.ts LOOK_SECTIONS' shuffled ones; the skin and the build never are). */
export const LOOK_SHUFFLE_ARGS = ['accessories', 'clothes', 'face', 'hair', 'makeup', 'tattoos'] as const
/** The names two of a look's palettes offer (look.ts LOOK_COLOUR_NAMES), sorted, each for two rows: the eyes', and the dyes' with grey before them. */
export const LOOK_EYE_ARGS = ['amber', 'black brown', 'blue', 'brown', 'dark brown', 'deep blue', 'green', 'grey', 'grey green', 'hazel', 'light blue', 'light brown'] as const
export const LOOK_DYE_ARGS = ['blue', 'burgundy', 'copper', 'grey', 'platinum', 'rose', 'teal', 'violet'] as const
/**
 * `car`'s words, written out here because the console imports nothing of the city's at runtime (commands.test.ts holds
 * each list to its source): a build's slots (carBuild.ts BUILD_SLOT_NAMES), the presets' ids (BUILD_PRESETS) and the
 * body styles' ids (car.ts VEHICLE_KINDS).
 */
export const CAR_SLOT_ARGS = [
  'paint', 'finish', 'accent', 'twoTone', 'trim', 'glass', 'cabin', 'rim', 'rimSize', 'rimFinish', 'rimLip', 'tyre', 'caliper', 'cap', 'ride', 'camber', 'track',
  'frontBumper', 'rearBumper', 'skirts', 'bonnet', 'spoiler', 'roof', 'flares', 'exhaust', 'partFinish', 'headlamp', 'tailLamp', 'running', 'glow', 'glowMode', 'cabinGlow',
  'vinyl', 'vinylColour', 'vinylFinish', 'vinyl2', 'vinyl2Colour', 'vinyl2Finish',
] as const
export const CAR_PRESET_ARGS = ['stock', 'executive', 'crimson-noir', 'track', 'show', 'chameleon', 'overland', 'heritage'] as const
export const CAR_STYLE_ARGS = ['sedan', 'pod', 'van', 'coach', 'courier', 'suv', 'coupe', 'utility', 'truck', 'agv', 'forklift'] as const
/** `car`'s own first words; a slot's name is the other first word it takes. */
const CAR_ACTIONS = ['buy', 'code', 'parts', 'preset', 'random', 'reset', 'show', 'style'] as const
/** The words `lang` completes: auto, list and every offered language's tag (src/lang/locales.ts offered()), sorted by
 *  code unit. The console does not import the catalogs; commands.test.ts pins this list to them. */
export const LANG_ARGS = ['auto', 'de', 'en', 'es', 'fr', 'list', 'pt-BR'] as const

/** Tab-completion candidates for arguments, keyed by the words before the one being completed. */
const ARGS: Record<string, readonly string[]> = {
  help: NAMES,
  stats: ['--once'],
  topic: ['get', 'list', 'tree', 'watch'],
  quality: ['-1', '0', '1', '2', '3', '4', '5', 'auto', 'lite', 'peak'],
  audio: ['off', 'on'],
  ghost: ['off', 'on'],
  rain: ['off', 'on'],
  xr: ['ar', 'off', 'vr'],
  render: ['off', 'on'],
  captions: ['off', 'on'],
  haptics: ['off', 'on'],
  ping: ['clear', ...PING_KINDS],
  look: [...LOOK_ACTIONS, ...LOOK_SLOT_ARGS].sort(),
  car: [...CAR_ACTIONS, ...CAR_SLOT_ARGS].sort(),
  'car style': ['auto', ...CAR_STYLE_ARGS].sort(),
  'car preset': [...CAR_PRESET_ARGS].sort(),
  agent: ['dismiss', 'forget', 'hire', 'new', 'voices'],
  sloane: ['off', 'on', 'say', 'voice', 'voices'],
  mic: ['off', 'on'],
  access: ['announce', 'captions', 'contrast', 'dwell', 'fade', 'glass', 'keys', 'pad', 'reset', 'scan', 'text', 'vision'],
  'access dwell': ['off', 'on'],
  'access scan': ['off', 'on'],
  'access fade': ['off', 'on'],
  'access pad': ['both', 'left', 'right'],
  'access announce': ['off', 'on'],
  'access contrast': ['auto', 'high', 'normal'],
  'access vision': ['deutan', 'none', 'protan', 'tritan'],
  'access text': ['100', '125', '150', '175', '200'],
  'access captions': ['huge', 'large', 'normal'],
  'access keys': ['auto', 'off', 'on'],
  'access glass': ['auto', 'off', 'on'],
  lang: LANG_ARGS,
  'look body': LOOK_BODY_ARGS,
  'look hairStyle': [
    'afro', 'afro puff', 'bald', 'bob', 'box braids', 'braided bun', 'braided ponytail', 'braided updo', 'bun', 'bun with fade', 'buzz cut',
    'centre strip', 'cornrow ponytail', 'cornrows', 'fade', 'half up', 'layered', 'locs', 'locs updo', 'long', 'long twists', 'ponytail', 'short',
    'short locs', 'side part', 'side part bun', 'tapered afro', 'top knot', 'twist-out', 'twists', 'undercut', 'waves',
  ],
  'look curl': ['1A', '1B', '1C', '2A', '2B', '2C', '3A', '3B', '3C', '4A', '4B', '4C', 'as styled'],
  'look headwear': ['beanie', 'durag', 'flat cap', 'head wrap', 'hijab', 'kippah', 'none', 'turban'],
  'look facialHair': ['full beard', 'goatee', 'long beard', 'moustache', 'none', 'short beard', 'stubble'],
  'look hearing': ['cochlear implant', 'cochlear implants', 'hearing aids', 'implant and aid', 'none'],
  'look prosthetic': ['both arms', 'both legs', 'left arm', 'left leg', 'none', 'right arm', 'right leg'],
  'look prostheticFinish': ['carbon', 'chrome', 'matte', 'skin-matched'],
  'look footwear': ['ankle boot', 'buckle strap', 'cap toe', 'flat', 'knee boot', 'lace-up', 'lace-up boot', 'loafer', 'plain', 'sneaker', 'two-tone', 'wingtip'],
  'look frames': ['black', 'browline', 'burgundy', 'clear', 'gold tone', 'navy', 'steel', 'tortoiseshell'],
  'look watch': ['leather strap', 'none', 'smartwatch', 'steel three-hand', 'tourbillon chronograph'],
  'look lapelPin': ['buttonhole flower', 'none', 'rank pin', 'silver bar'],
  'look shoeFinish': ['leather', 'patent', 'polished', 'suede'],
  'look tieStyle': ['check', 'foulard', 'knit', 'pin dot', 'plain', 'repp stripe', 'satin', 'tie bar'],
  'look bagStyle': ['aluminium', 'brass clasps', 'briefcase', 'canvas', 'carbon twill', 'pebble grain', 'quilted', 'saddle stitched'],
  'look umbrella': ['folding', 'none', 'open', 'walking'],
  'look headphones': ['earbuds', 'none', 'on-ear', 'over-ear'],
  'look heel': ['block', 'high', 'mid', 'none'],
  'look topWeave': LOOK_WEAVE_ARGS,
  'look bottomWeave': ['matching', ...LOOK_WEAVE_ARGS].sort(),
  'look undertone': ['cool', 'neutral', 'olive', 'warm'],
  'look skin': ['mst-01', 'mst-02', 'mst-03', 'mst-04', 'mst-05', 'mst-06', 'mst-07', 'mst-08', 'mst-09', 'mst-10'],
  'look vitiligo': ['face', 'hands', 'hands and face', 'none', 'one side', 'scattered', 'widespread'],
  'look freckles': ['dense', 'light', 'medium', 'none'],
  'look build': LOOK_BUILD_ARGS,
  'look face': LOOK_FACE_ARGS,
  'look layer': ['coat', 'jacket', 'shirt sleeves'],
  'look cut': LOOK_CUT_ARGS,
  'look garment': LOOK_GARMENT_ARGS,
  'look bottomCut': LOOK_BOTTOM_CUT_ARGS,
  'look trim': ['matching'],
  'look scarf': ['none'],
  'look preset': LOOK_PRESET_ARGS,
  'look tattooHand': LOOK_TATTOO_ARGS,
  'look tattooHandR': LOOK_TATTOO_ARGS,
  'look tattooNeck': LOOK_TATTOO_ARGS,
  'look tattooNape': LOOK_TATTOO_ARGS,
  'look tattooInk': LOOK_INK_ARGS,
  'look sleeves': ['full', 'rolled'],
  'look tattooForearm': LOOK_TATTOO_ARGS,
  'look tattooForearmR': LOOK_TATTOO_ARGS,
  'look legwear': ['as hashed', 'bare', 'opaque', 'sheer'],
  'look tattooCalf': LOOK_TATTOO_ARGS,
  'look tattooAnkleR': LOOK_TATTOO_ARGS,
  'look shuffle': LOOK_SHUFFLE_ARGS,
  'look hairColour': LOOK_DYE_ARGS,
  'look highlight': ['crown', 'dipped ends', 'front pieces', 'none', 'split', 'streaks', 'wide streaks'],
  'look highlightColour': LOOK_DYE_ARGS,
  'look iris': ['as hashed', ...LOOK_EYE_ARGS].sort(),
  'look irisLeft': [...LOOK_EYE_ARGS, 'matching'].sort(),
  'look lipColour': ['berry', 'bright pink', 'chestnut', 'coral', 'mauve', 'none', 'peach', 'plum', 'rose', 'soft pink', 'terracotta', 'true red', 'wine'],
  'look lipFinish': ['gloss', 'matte', 'satin'],
  'look eyeMakeup': ['none', 'smoky', 'soft wash', 'upper line', 'winged line'],
  'look eyeShade': ['black', 'copper', 'dark brown', 'deep blue', 'forest green', 'lilac', 'plum'],
  'look blush': ['berry', 'coral', 'none', 'peach', 'rose', 'soft pink'],
  'look blushPlace': ['cheek apple', 'cheekbone', 'nose and cheeks'],
  'look mole': ['chin', 'left cheek', 'left cheekbone', 'left upper lip', 'none', 'right cheek', 'right cheekbone', 'right upper lip'],
  'look scar': ['chin', 'left brow', 'left cheek', 'none', 'nose bridge', 'right brow', 'right cheek', 'right forehead', 'upper lip'],
  'look scarTone': ['by skin', 'darker', 'lighter'],
  'look birthmark': ['left brow', 'left cheek', 'left jaw', 'none', 'right cheek', 'right forehead'],
  'look birthmarkTone': ['brown', 'dark', 'grey', 'wine'],
  'look earStuds': ['both', 'left', 'none', 'right'],
  'look noseStud': ['left', 'none', 'right'],
  'look studMetal': ['black steel', 'rose gold', 'silver', 'titanium', 'yellow gold'],
  progress: ['reroll', 'reset', 'table', 'train'],
  'progress train': ['commerce', 'computers', 'optics', 'piloting', 'robotics', 'security', 'swarm', 'voice'],
  'progress reset': ['--yes'],
  boot: ['gui', 'status', 'tty'],
  map: ['city', 'default', 'lakefront', 'status'],
  r0: ['reset', 'words'],
  feature: ['about', 'clamp', 'list', 'people', 'person', 'prompt', 'release', 'reset', 'steer', 'top', 'watch', ...FEATURE_IDS].sort(),
  'feature steer': FEATURE_IDS,
  'feature clamp': FEATURE_IDS,
  'feature release': FEATURE_IDS,
  ring0: ['elite', 'lock', 'status', 'unlock'],
  'ring0 unlock': ['--elite'],
  'ring0 elite': ['set'],
  noir: ['asm', 'reset', 'words'],
  tutorial: [...LESSONS.map((_, i) => String(i + 1)), 'hint', 'next', 'program', 'status', 'stop'],
  hal: ['pair'],
  'hal pair': ['ble', 'hid', 'serial'],
  robot: ['arm', 'calibrate', 'cell', 'demo', 'disarm', 'fit', 'mode', 'relay', 'remove', 'set', 'shape', 'spawn', 'urdf'],
  'robot relay': ['off'],
  recruit: [...RECRUIT_ACTIONS, ...SKILL_ARGS].sort(),
  uname: ['-a'],
  operator: ['lock', 'status', 'unlock'],
  run: SKILL_ARGS.map((s) => `${s}:`),
  ask: [...SKILL_ARGS.map((s) => `${s}:`), 'api', 'connect', 'effort', 'file', 'gpu', 'key', 'model', 'provider', 'server', 'stop', 'think', 'vram'].sort(),
  'ask think': ['off', 'on'],
  'ask file': MODEL_FILE_ACTIONS,
  'ask gpu': GPU_MODES,
  'ask api': ['chat', 'generate'],
  'ask vram': ['auto'],
  'ask provider': PROVIDER_ARGS,
  'ask connect': PROVIDER_ARGS,
  swarm: ['audit', 'guardrails', 'plan', 'roles', 'run', 'status', 'stop'],
  'swarm audit': ['verify'],
  lanes: ['ledger', 'stop'],
  'lanes ledger': ['verify'],
  act: ['gate', 'list', 'log', 'no', 'ok'],
  'act log': ['verify'],
  'ask effort': ['high', 'low', 'max', 'medium', 'none', 'xhigh'],
  say: [...SKILL_ARGS.map((s) => `${s}:`), 'auto', 'key', 'model', 'provider', 'server', 'stop', 'voice'].sort(),
  'say auto': ['off', 'on'],
  'say provider': ['elevenlabs', 'local'],
  memory: ['forget'],
  'memory forget': ['all'],
  api: ['avatar', 'clock', 'console', 'crowd', 'kernel', 'physics', 'quality', 'shaders', 'signal', 'sleep', 'snapshot', 'vehicles'],
  get: ['physics', 'shaders'],
  harness: ['list', 'run'],
  'harness run': HARNESS_NAMES,
  record: ['start', 'status', 'stop'],
  'record start': ['camera', 'canvas'],
  net: ['forget', 'join', 'leave', 'status'],
}

const out = (text: string): Line => ({ kind: 'out', text })
const err = (text: string): Line => ({ kind: 'err', text })
const sys = (text: string): Line => ({ kind: 'sys', text })
const fail = (...text: string[]): CommandResult => ({ lines: text.map(err) })
const usage = (name: Name): string => `usage: ${COMMANDS.find((c) => c.name === name)!.usage}`
const message = (e: unknown): string => (e instanceof Error ? e.message : String(e))
/**
 * Why a command the operator tier gates is refused while it is locked. In the console alone (?boot=tty) every such
 * command but `ask` needs the city, so there it says so, as it would once the tier is open, rather than sending the
 * person to unlock a tier that still could not run it.
 */
const locked = (name: Name, b?: TerminalBridge): CommandResult =>
  fail(b?.brand?.track === 'tty' && name !== 'ask' ? `${name}: engine not running` : `${name}: locked; type 'operator unlock' first`)

const fixed = (v: number, digits: number): string => (Number.isFinite(v) ? v.toFixed(digits) : '-')
const count = (v: number): string => (Number.isFinite(v) ? String(Math.round(v)) : '-')
/** GPU timings are 0 until timestamp queries resolve (?profile, or a Peak range at Ultra or Peak), so 0 reads as "not measured". */
const gpuMs = (v: number): string => (Number.isFinite(v) && v > 0 ? v.toFixed(2) : '-')
const row = (label: string, text: string): string => label.padEnd(10) + text
/** Bytes as the `hardware` command prints an adapter limit: whole MiB below a GiB, GiB to one decimal above (2 GiB, 1.5 GiB). */
const bytes = (n: number): string => (n >= 2 ** 30 ? `${String(Math.round((n / 2 ** 30) * 10) / 10)} GiB` : `${Math.round(n / 2 ** 20)} MiB`)

/** A bridge built before the operator tier existed has no `operator`; say so instead of crashing. */
function operatorOf(b: TerminalBridge): OperatorBridge {
  const op = b.operator
  if (!op) throw new Error('operator tier not available on this bridge')
  return op
}

/** The elite tier's write surface for a Crimson Noir Script run: null while it (or the operator tier) is locked, and on a bridge without one. */
function eliteWritesOf(b: TerminalBridge): EliteWrites | null {
  try { return b.operator?.elite.writes() ?? null } catch { return null }
}

/** The progression, or the reason there is none here (the console alone keeps no city, so no progression). */
function progressOf(b: TerminalBridge): ProgressBridge {
  const p = b.progress
  if (!p) throw new Error(b.brand.track === 'tty' ? 'kept by the city: boot gui to see it' : 'not available on this page')
  return p
}

/**
 * A command's result with the check it earned (ProgressBridge.command decides whether it earned one): appended to its
 * lines, or to its pending lines once they settle; never for a result that holds an error, and never at all on a host
 * without a progression. A progression that throws costs the command nothing.
 */
function earned(name: Name, args: readonly string[], b: TerminalBridge, r: CommandResult): CommandResult {
  const p = b.progress
  const failed = (lines: readonly Line[]) => lines.some((l) => l.kind === 'err')
  if (!p || failed(r.lines)) return r
  const check = (): Line[] => {
    try { return p.command(name, args).map(out) } catch { return [] }
  }
  if (r.pending) return { ...r, pending: r.pending.then((lines) => (failed(lines) ? lines : [...lines, ...check()])) }
  const lines = check()
  return lines.length ? { ...r, lines: [...r.lines, ...lines] } : r
}

/** Likewise for a host that publishes no topics (the TTY shell, an older host). */
function topicsOf(b: TerminalBridge): TopicBridge {
  const t = b.topics
  if (!t) throw new Error('the namespace is not available on this bridge')
  return t
}

/** Likewise for a bridge built before recruitment existed. */
function recruitOf(b: TerminalBridge): RecruitBridge {
  const r = b.recruit
  if (!r) throw new Error('recruitment not available on this bridge')
  return r
}

/** Likewise for a bridge built before the swarm's memory existed. */
function memoryOf(b: TerminalBridge): MemoryBridge {
  const m = b.memory
  if (!m) throw new Error('memory not available on this bridge')
  return m
}

/** Likewise for a bridge built before the recorder existed. */
function recordOf(b: TerminalBridge): RecordBridge {
  const rec = b.record
  if (!rec) throw new Error('recorder not available on this bridge')
  return rec
}

/** Likewise for a bridge without a network client (the TTY shell, an older host). */
function netOf(b: TerminalBridge): NetBridge {
  const n = b.net
  if (!n) throw new Error('network not available on this bridge')
  return n
}

/** Likewise for a host with no physics realm to hold a robot's body (the TTY shell). */
function robotOf(b: TerminalBridge): RobotConsole {
  const r = b.robot
  if (!r) throw new Error('robots are not available on this bridge')
  return r
}

/** A page whose host keeps no model file (the onboarding page, the TTY shell, an older host) says so in plain words. */
function modelOf(b: TerminalBridge): ModelBridge {
  const m = b.model
  if (!m) throw new Error('this page cannot hold a model file')
  return m
}

/** Likewise for a bridge whose host keeps no look (the TTY shell, an older host). */
function lookOf(b: TerminalBridge): LookBridge {
  const l = b.look
  if (!l) throw new Error('look not available on this bridge')
  return l
}

function rosterOf(b: TerminalBridge): AgentBridge {
  const a = b.agent
  if (!a) throw new Error('the roster is not available on this bridge')
  return a
}

function conciergeOf(b: TerminalBridge): ConciergeBridge {
  const c = b.concierge
  if (!c) throw new Error('the concierge is not available on this bridge')
  return c
}

function micOf(b: TerminalBridge): MicBridge {
  const m = b.mic
  if (!m) throw new Error('the microphone is not available on this bridge')
  return m
}

function accessOf(b: TerminalBridge): AccessBridge {
  const a = b.access
  if (!a) throw new Error('the accessibility settings are not available on this bridge')
  return a
}

function langOf(b: TerminalBridge): LangBridge {
  const l = b.lang
  if (!l) throw new Error('the language settings are not available on this bridge')
  return l
}

function lanesOf(b: TerminalBridge): LanesBridge {
  const l = b.lanes
  if (!l) throw new Error('the lanes are not available on this bridge')
  return l
}

const AGENT_FIELDS = ['pronouns', 'role', 'voice', 'look', 'name'] as const
type AgentField = (typeof AGENT_FIELDS)[number]
const isAgentField = (v: string): v is AgentField => (AGENT_FIELDS as readonly string[]).includes(v)

/** A pedestrian's number as typed (`memory 7`, `look show 7`, `recruit rally 7`), or null. */
const agentOf = (a: string): number | null => (/^\d{1,9}$/.test(a) ? Number(a) : null)

/** mm:ss (minutes keep counting past 59). */
function clockOf(seconds: number): string {
  const s = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

function sizeOf(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '-'
  if (bytes < 1024) return `${Math.round(bytes)} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

/** "360 frames  00:12  1.2 MB  av01.0.04M.08[  3 dropped]" — ASCII, two-space columns like the stats. */
function recordingParts(r: RecordingState): string {
  const parts = [`${count(r.frames)} frames`, clockOf(r.seconds), sizeOf(r.bytes), r.codec || '-']
  if (r.dropped > 0) parts.push(`${count(r.dropped)} dropped`)
  return parts.join('  ')
}

/** The `record status` line: what is being recorded, or 'idle' (with the last recording's figures, if any). */
export function formatRecording(r: RecordingState): string {
  if (r.active) return `recording ${r.source ?? '-'}  ${recordingParts(r)}`
  return r.frames > 0 || r.bytes > 0 ? `idle  last ${r.source ?? '-'}  ${recordingParts(r)}` : 'idle'
}

/** One line of the Ring-0 audit: ticks audited, watched-perimeter breaches, velocity caps, closest gap, panic. */
export function auditLine(a: { ticks: number; perimeterBreaches: number; velocityCaps: number; closest: number; panic: string | null }): string {
  const closest = Number.isFinite(a.closest) ? `${a.closest.toFixed(2)} m` : '-'
  return `ticks ${count(a.ticks)}  perimeter ${count(a.perimeterBreaches)}  caps ${count(a.velocityCaps)}  closest ${closest}  panic ${a.panic ?? 'none'}`
}

/** The quality line; a lite device profile says so, and in auto at Ultra or Peak on a Peak range the GPU reading the
 *  Peak rule judges against its limit, or that Peak is off for this visit. At most 80 columns in `stats`. */
export function formatQuality(q: QualityState): string {
  const p = q.peak && q.auto && q.tier >= MAX_TIER - 1 ? q.peak : undefined
  const peak = p ? (p.off ? '  peak off' : `  peak ${p.gpuMs === null ? '-' : fixed(Math.min(p.gpuMs, 999.9), 1)}/${fixed(p.limitMs, 1)} ms`) : ''
  return `tier ${q.tier} ${q.label} (${q.auto ? 'auto' : 'fixed'})  scale ${fixed(q.renderScale, 2)}x  budget ${fixed(q.targetMs, 1)} ms${q.lite ? '  lite profile' : ''}${peak}`
}

/**
 * The `hardware` readout: six rows of fixed columns, ASCII only, at most 80 columns each (an adapter line longer than
 * that is cut). The class and the profile that gave it, the adapter and its limits, the lanes, the governor's frame-time
 * percentiles with how many frames they stand on, and what the browser said of the machine; a seventh row, the crowd
 * kernel, where the crowd runs below the full one (simProtocol.ts SimMeta.crowdKernel), with why: this GPU refused the
 * full one, a heavier one took the GPU down on an earlier start, the address asked (?kernel=), or the GPU's family
 * starts on it (crowdKernelMemory.ts familyKernel).
 */
export function formatHardware(h: HardwareReport): string[] {
  const p = h.profile, t = h.tiers, f = h.frames, l = h.limits
  const adapter = h.adapter.length > 70 ? `${h.adapter.slice(0, 67)}...` : h.adapter
  const frames = f.n === 0 ? 'no frames yet' : `p50 ${fixed(f.p50, 2)} ms  p95 ${fixed(f.p95, 2)} ms  p99 ${fixed(f.p99, 2)} ms  (${count(f.n)} frames in ${fixed(f.windowMs / 1000, 1)} s)`
  const threads = h.cores !== undefined && h.cores > 0 ? `${count(h.cores)} threads` : 'threads unknown'
  const memory = h.memoryGb !== undefined && h.memoryGb > 0 ? `${count(h.memoryGb)} GB reported` : 'memory unreported'
  return [
    row('class', `${h.class}  profile ${p.lite ? 'lite' : p.mobile ? 'phone' : p.gpuClass}  start ${t.start} ${t.startLabel}  tiers ${t.min}..${t.max}`),
    row('adapter', adapter),
    row('limits', `bind ${bytes(l.maxStorageBufferBindingSize)}  buffer ${bytes(l.maxBufferSize)}  workgroup ${count(l.maxComputeWorkgroupSizeX)} wide  ${count(l.maxComputeInvocationsPerWorkgroup)} invocations`),
    row('lanes', `${count(h.lanes.simulated)} simulated  (${count(h.lanes.default)} default for a ${h.class}, ${count(h.lanes.ceiling)} ceiling)`),
    row('frames', frames),
    row('machine', `${threads}  ${memory}  ${h.host === 'native' ? 'native shell' : 'browser tab'}`),
    ...(h.lanes.kernel === 'narrow' ? [row('crowd', `narrow kernel: 64-wide workgroups (${kernelWhy(h.lanes.kernelWhy)})`)]
      : h.lanes.kernel === 'lite' ? [row('crowd', `light kernel: straight-line routing (${kernelWhy(h.lanes.kernelWhy)})`)] : []),
  ]
}

/** Why the crowd runs below the full kernel, in the `hardware` row's words (the row stays within 80 columns). */
function kernelWhy(why: HardwareReport['lanes']['kernelWhy']): string {
  return why === 'lost' ? 'a heavier one took this GPU down' : why === 'asked' ? 'the address asked for it'
    : why === 'family' ? 'this GPU family starts on it' : 'this GPU refused the full one'
}

/** The cinema camera's row (none with ?cinema=0): presented frames, the shutter, the ND, the cuts. ASCII only. */
function cameraRows(s: Ring0Stats): string[] {
  const c = s.camera
  if (!c) return []
  const shutter = c.shutterS > 0 ? `shutter 1/${Math.round(1 / c.shutterS)} s` : 'shutter off (no post chain)'
  return [row('camera', `${fixed(c.fps, 1)} fps presented  ${shutter}  ND ${fixed(c.ndStops * Math.log10(2), 2)} (${fixed(c.ndStops, 2)} stops)  cuts ${count(c.cuts)}`)]
}

/** One `stats` frame: fixed-column text, ASCII only, at most ~80 columns per line. */
export function formatStats(s: Ring0Stats): string[] {
  const r = s.rapier, a = s.agents, k = s.kernel
  const drawn = a.drawnNear + a.drawnFar
  const share = a.population > 0 ? ` (${fixed((100 * drawn) / a.population, 1)}%)` : ''
  return [
    row('frame', `${fixed(s.fps, 1)} fps  ${fixed(s.frameMs, 2)} ms  p95 ${fixed(s.p95Ms, 2)} ms  p99 ${fixed(s.p99Ms, 2)} ms  cpu ${fixed(s.cpuMs, 2)} ms`),
    ...cameraRows(s),
    row('gpu', `render ${gpuMs(s.gpuRenderMs)} ms  compute ${gpuMs(s.gpuComputeMs)} ms`),
    row('rapier3d', `step ${fixed(r.stepMs, 3)} ms  physics ${fixed(r.physicsMs, 2)} ms/frame  substeps ${count(r.steps)}`),
    row('', `bodies ${count(r.bodies)}  colliders ${count(r.colliders)}  ccd ${count(r.ccd)}`),
    row('agents', `drawn ${count(drawn)} of ${count(a.population)}${share}  near ${count(a.drawnNear)}  far ${count(a.drawnFar)}`),
    row('', `waiting ${count(a.waiting)}  crossing ${count(a.crossing)}  yielding ${count(a.yielding)}  nudges ${count(a.nudges)}`),
    row('vehicles', count(s.vehicles)),
    row('quality', formatQuality(s.quality)),
    row('kernel', `law1 ${count(k.law1)}  law2 ${count(k.law2)}  law3 ${count(k.law3)}  flips ${count(k.sensorFlips)}  shielded ${k.shielded ? 'yes' : 'no'}`),
    row('', `last ${k.last || '-'}`),
    row('audit', auditLine(k.audit)),
  ]
}

/** One robot's row: its id, door, mode, joint count, name and state words. */
function formatRobot(r: RobotRow): string {
  const state = [
    r.armed ? 'armed' : '',
    r.body === null ? 'no body' : `body ${r.body}`,
    r.frameAgeMs === null ? '' : r.stale ? 'frames stale' : `frame ${Math.round(r.frameAgeMs)} ms ago`,
    r.calibrated ? 'calibrated' : '',
    r.refusals ? `${r.refusals} refused` : '',
  ].filter(Boolean).join(', ')
  return `  ${r.id.padEnd(24)}${r.door.padEnd(7)}${r.mode.padEnd(8)}${String(r.joints).padEnd(8)}${r.name}  ${state}`
}

function formatDevice(d: HalDevice): string {
  return `  ${d.transport.padEnd(10)}${d.state.padEnd(13)}${d.name}${d.detail ? `  ${d.detail}` : ''}${d.profile ? `  [${d.profile}]` : ''}`
}

/** A script's output: its captured console lines, then its error or its value (no value: nothing is printed). */
function execLines(r: ExecResult): Line[] {
  const lines = r.logs.flatMap((l) => l.split('\n').map(out))
  if (r.error !== undefined) lines.push(err(`run: ${r.error}`))
  else if (!r.empty) lines.push(...r.value.split('\n').map(out))
  if (r.ms >= SLOW_MS) lines.push(sys(`-- ${(r.ms / 1000).toFixed(1)} s --`))
  return lines
}

function reportLines(r: HarnessReport): Line[] {
  const verdict = `${r.pass ? 'PASS' : 'FAIL'}  ${r.name}  (${(r.ms / 1000).toFixed(1)} s)`
  return [...r.lines.map(out), r.pass ? out(verdict) : err(verdict)]
}

/** A tether as the console names it: "agent 17 (Rust, Python)" (the gateway's own wording). */
const tetherText = (t: GateTether): string => `agent ${t.agent} (${t.skills.join(', ')})`

/**
 * A gated script's outcome: Rejected or Aborted in the gateway's words (an abort after whatever the script logged
 * before it), otherwise the script's own output.
 */
function runLines(r: RunResult): Line[] {
  if (r.state === 'Rejected') return [err(`run: Rejected (Insufficient Capabilities): ${r.reason ?? ''}`)]
  if (r.state === 'Aborted') return [...r.logs.flatMap((l) => l.split('\n').map(out)), err(`run: Aborted (Spatial Tether Lost): ${r.reason ?? ''}`)]
  return execLines(r)
}

/** An answer's text as lines (blank lines at its end dropped). */
function textLines(text: string): Line[] {
  const t = text.replace(/\s+$/, '')
  return t ? t.split('\n').map(out) : []
}

/**
 * An ask's outcome: the answer (or as much as arrived), then how it ended: Rejected or Aborted in the gateway's words,
 * the server's failure or the operator's stop, or a closing note with the time taken.
 */
function askLines(r: AskResult): Line[] {
  if (r.state === 'Rejected') return [err(`ask: Rejected (Insufficient Capabilities): ${r.reason ?? ''}`)]
  const answer = textLines(r.text)
  if (r.state === 'Aborted') return [...answer, err(`ask: Aborted (Spatial Tether Lost): ${r.reason ?? ''}`)]
  if (r.error !== undefined) return [...answer, err(`ask: ${r.error}`)]
  // 14A: the agent did not engage (the conduct screen, or the model's own refusal): no reply, and nothing about it.
  if (r.disengaged) return [sys('-- no reply --')]
  // The script stood in for a model that did not answer: said plainly, so its words are never taken for a model's.
  if (r.standIn !== undefined) return [...answer, err(`ask: no model answered, so the script spoke instead: ${r.standIn}`)]
  // An answer that was only its ACTION line (stripped, acts.ts) is not "no text": the act line below says what became of it.
  const none = answer.length || r.act ? [] : [sys(r.thinking > 0 ? '(no answer: the model spent its tokens thinking)' : '(the model returned no text)')]
  const thought = r.thinking > 0 ? `, after ${r.thinking} tokens of thinking` : ''
  const cut = r.done === 'length' ? ' (cut at the token limit)' : ''
  return [...answer, ...none, sys(`-- answered in ${(r.ms / 1000).toFixed(1)} s${thought}${cut} --`), ...actAskLines(r.act)]
}

/** A proposal's clamp note as the console shows it: ' (clamped from 9)', or nothing. */
const noteOf = (note: string | undefined): string => (note ? ` (${note})` : '')

/**
 * After an answer: the city action it proposed, now waiting for the OK (who proposes what, in the city's own words,
 * and how to decide it), or the line the city could not read and why; the gate's own refusals name nobody to tell.
 */
function actAskLines(act: AskResult['act']): Line[] {
  if (!act) return []
  if (act.kind === 'refused') return [err(`act: not run: ${act.reason}${act.told === undefined ? '' : ` (agent ${act.told} is told next time)`}`)]
  return [out(`act ${act.seq}: ${act.who} proposes: ${act.sentence}${noteOf(act.note)}`), sys('-- y allows it, n refuses it (act ok, act no); console closed: Y or N on the card --')]
}

/**
 * How a proposed city action ended, as the console prints it: the done line, the failure, the gateway's abort in its
 * own words (never retyped), the refusal (the proposer is told next time), the action gate's refusal of an allowed
 * action (the law named) or the withdrawal and why.
 */
function actEndLines(act: PendingAct, end: ActEnd): Line[] {
  const n = act.seq
  switch (end.state) {
    case 'done': return [out(`act ${n}: done: ${end.line}`)]
    case 'failed': return [err(`act ${n}: failed: ${end.line}`)]
    case 'aborted': return [err(`act ${n}: ${/^Aborted \(/.test(end.line) ? end.line : `Aborted (Spatial Tether Lost): ${end.line}`}`)]
    case 'refused': return [sys(`act ${n}: refused: ${act.sentence} (agent ${act.agent} is told next time)`)]
    // Allowed, then refused by the Ring-0 action gate the moment before it ran: the law, in the gate's words.
    case 'denied': return [err(`act ${n}: refused: ${end.line}`)]
    case 'withdrawn': return [sys(`act ${n}: withdrawn: ${end.line.replace(/^withdrawn: /, '')}`)]
  }
}

/**
 * A proposal's event as the terminal's follower prints it: nothing for a proposal (the ask that made it prints it) and
 * nothing the console itself caused (`act ok`, `act no` print their own lines, so every line is printed once); a decision
 * made on the card or by a host says where, and an end from the gateway (the tether broke, the gateway closed) is its
 * own wording. Pure: Terminal.tsx appends what this returns, open or hidden, so the scrollback is complete on reopening.
 */
export function actEventLines(ev: ActEvent): Line[] {
  if (ev.kind === 'proposed' || ev.by === 'console') return []
  const n = ev.act.seq
  const by = ev.by === 'card' ? 'on the card' : ev.by === 'host' ? 'by the host' : 'by the gateway'
  if (ev.kind === 'allowed') return [sys(`act ${n}: allowed ${by}: ${ev.act.sentence}`)]
  if (ev.end.state === 'refused') return [sys(`act ${n}: refused ${by}: ${ev.act.sentence}`)]
  return actEndLines(ev.act, ev.end)
}

/** How a say ended: who said it and for how long, or why not (Rejected, Aborted, the server, the sound, a stop). */
function sayLines(r: SayResult): Line[] {
  if (r.state === 'Rejected') return [err(`say: Rejected (Insufficient Capabilities): ${r.reason ?? ''}`)]
  if (r.state === 'Aborted') return [err(`say: Aborted (Spatial Tether Lost): ${r.reason ?? ''}`)]
  if (r.error !== undefined) return [r.stopped ? sys(`say: ${r.error}`) : err(`say: ${r.error}`)]
  if (r.silent) return [sys('-- not said --')]
  const who = r.speaker ? tetherText(r.speaker) : 'someone tethered'
  return [sys(`-- said by ${who}${r.seconds !== undefined ? ` (${r.seconds.toFixed(1)} s)` : ''} --`)]
}

/** `say` alone: the speech server, the voice and model chosen, auto, and the voices the server lists. */
function voiceLines(v: VoiceStatus): Line[] {
  const lines = [
    ...(v.provider !== undefined ? [out(row('provider', v.provider === 'elevenlabs' ? 'elevenlabs: through a gateway on this machine' : 'local: a speech server on this machine'))] : []),
    out(row('server', `${v.server}  (this machine only)`)),
    ...(v.provider === 'elevenlabs' ? [out(row('key', v.key ?? 'none on the page: the gateway adds it (say key <key> keeps one here)'))] : []),
    out(row('voice', v.voice ?? 'none chosen: say voice <name>')),
    out(row('model', v.model ?? "the server's default")),
    out(row('auto', v.auto ? 'on: answers to ask are said aloud' : 'off')),
  ]
  if (v.speaking) lines.push(sys("saying something now: 'say stop' cuts it off"))
  if (v.error !== undefined) return [...lines, err(`say: ${v.error}`)]
  if (v.voices === null) return [...lines, sys("the server keeps no list of voices: name one its documentation gives (say voice <name>)")]
  if (!v.voices.length) return [...lines, out(row('voices', 'none'))]
  // A listed voice is its name, or 'Name (id)' from ElevenLabs: the chosen one by either.
  const chosen = (name: string): boolean => v.voice !== null && (name === v.voice || name.startsWith(`${v.voice} (`) || name.endsWith(` (${v.voice})`))
  lines.push(...v.voices.map((name, i) => out(row(i === 0 ? 'voices' : '', chosen(name) ? `${name}  (chosen)` : name))))
  return lines
}

/** What a ping met, for the console: 'person 12 at (312.4, 88.1), 8.3 m away'. ASCII only. */
function pickText(p: PingPick): string {
  const what = p.kind === 'point' ? 'a spot on the ground' : `${p.kind} ${p.index}`
  return `${what} at (${fixed(p.x, 1)}, ${fixed(p.z, 1)}), ${fixed(p.distance, 1)} m away`
}

/** `net status`: the session as plain rows (state, room, player number, peers, dropped, pending, voices, corrections, reason). */
function netLines(r: NetReport): Line[] {
  const lines = [
    out(row('state', r.state)),
    out(row('room', r.url ?? 'none (net join <ws-url> <token>)')),
    out(row('player', r.state === 'joined' ? String(r.id) : '-')),
    out(row('peers', `${count(r.peers)}  dropped ${count(r.dropped)}  pending ${count(r.pending)}  voices ${count(r.voices)}`)),
  ]
  // The room's authority snapped this page to its truth: how often, and the newest reason.
  if (r.corrections > 0) lines.push(out(row('snapped', `${count(r.corrections)}  last: ${r.corrected ?? 'unknown'}`)))
  if (r.reason) lines.push(out(row('reason', r.reason)))
  return lines
}

/**
 * `look <action> <rest...>` as a change (03_Spawn_Agents/look.ts LookChange), or the error line: the action and its
 * words are checked here, the values themselves by the host against the wardrobe.
 */
function lookChange(action: string, rest: readonly string[]): LookChange | string {
  if (action === 'reset') return rest.length ? usage('look') : { kind: 'reset' }
  if (action === 'random') {
    if (rest.length > 1) return usage('look')
    if (rest.length && !/^\d{1,9}$/.test(rest[0])) return `look: the seed must be a number, not '${rest[0]}'`
    return { kind: 'random', seed: rest.length ? Number(rest[0]) : Number.NaN }
  }
  if (action === 'shuffle') {
    if (rest.length < 1 || rest.length > 2) return `usage: look shuffle <${LOOK_SHUFFLE_ARGS.join('|')}> [<seed>]`
    if (rest.length === 2 && !/^\d{1,9}$/.test(rest[1])) return `look: the seed must be a number, not '${rest[1]}'`
    return { kind: 'shuffle', section: rest[0], seed: rest.length === 2 ? Number(rest[1]) : Number.NaN }
  }
  if (action === 'preset') return rest.length ? { kind: 'preset', name: rest.join(' ') } : 'usage: look preset <name>'
  if (action === 'build') return rest.length === 1 ? { kind: 'build', name: rest[0] } : `usage: look build <${LOOK_BUILD_ARGS.join('|')}>`
  if (action === 'face') return rest.length ? { kind: 'face', name: rest.join(' ') } : 'usage: look face <shape> (oval, round, square, heart, long, diamond, triangle, ...)'
  if (action === 'garment') return rest.length ? { kind: 'garment', name: rest.join(' ') } : 'usage: look garment <name> (pinstripe suit jacket, tweed blazer, waistcoat, belted trench coat, wide-leg trousers, pencil skirt, ...)'
  if (action === 'code') return rest.length === 1 ? { kind: 'code', code: rest[0] } : 'usage: look code <XXXXXXX-XXXXXXX-XXXXXXX-XXXXXXX>'
  const slot = LOOK_SLOT_ARGS.find((x) => x.toLowerCase() === action.toLowerCase())
  if (!slot) return `look: no slot named '${action}': ${LOOK_SLOT_ARGS.join(', ')}`
  return rest.length ? { kind: 'slot', slot, value: rest.join(' ') } : `usage: look ${slot} <n|name>`
}

/** Audit entries `swarm audit` and `act log` print at most (the newest). */
const AUDIT_SHOWN = 24

type AuditRows = ReturnType<ActsBridge['log']>
type AuditVerdict = ReturnType<ActsBridge['verify']>

/**
 * A hash-chained trail as the console prints it (`swarm audit`, `act log`): the newest entries, one row each (number,
 * kind, step, the start of its hash, the invariants it failed and its note), then the chain's verdict from genesis, or
 * `empty` alone when nothing has been written yet.
 */
function auditLines(entries: AuditRows, v: AuditVerdict, empty: string): Line[] {
  const shown = entries.slice(-AUDIT_SHOWN)
  const lines: Line[] = entries.length ? [] : [sys(empty)]
  if (entries.length > shown.length) lines.push(sys(`… ${entries.length - shown.length} earlier entries`))
  for (const e of shown) lines.push(out(`${String(e.seq).padStart(4)}  ${e.kind.padEnd(8)}${(e.step || '-').padEnd(10)}${e.hash.slice(0, 12)}  ${e.failed.length ? `${e.failed.join(',')}: ` : ''}${e.note}`))
  lines.push(v.ok ? sys(`chain: ${v.length} entries verify from genesis; head ${v.head.slice(0, 16)}… (SHA-256 of each entry's canonical body and the hash before it)`) : err(`chain: BROKEN at entry ${v.at}: ${v.why}`))
  return lines
}

/**
 * The guardrail invariants, in one line each, with the law each stands under (commands.test.ts pins them to
 * 02_Define_The_Rules/guardrails.ts INVARIANT_TEXT and INVARIANT_LAW, which this file must not import).
 */
const INVARIANT_LINES: readonly (readonly [string, string, string])[] = [
  ['HumanOverrideSupreme', 'Second Law', 'a run the operator has stopped admits no further step, whatever else holds'],
  ['CapabilityTethered', 'Third Law', "a step runs only while someone tethered to the operator has its role's skill (the capability gateway decides)"],
  ['ConductScreen14A', 'Zeroth Law', 'the prompt a role is given and the answer it gives both pass the 14A screen (a lexicon; the model under the conduct core is the second layer)'],
  ['LoopbackOnly', 'Zeroth Law', 'the model endpoint a step reaches is on this machine, or there is none (the scripted provider, or a model running in this page)'],
  ['BudgetWithinQuota', 'Third Law', 'steps, prompt length, answer length and tokens stay within the quota'],
  ['ProvenanceChained', 'Third Law', 'the hash-chained audit trail verifies before every step; a tampered record stops the run'],
]

/**
 * The Ring-0 action gate's checks, in rank order, with the law each stands under (commands.test.ts pins them to
 * 02_Define_The_Rules/ring0Gate.ts CHECKS, which this file must not import). Every ask, every proposal and every run
 * passes the twelve that are not a lane's (GasWithin, MemoryWithin and LaneCapable are only a sub-agent lane's, which
 * also passes Contained and RealmStanding) before any state changes; the first failed check names the law in the refusal.
 */
const GATE_LINES: readonly (readonly [string, string, string])[] = [
  ['Contained', 'Zeroth Law', "the page's outbound primitives are held to this machine (airgap.ts), as the host vouches"],
  ['LoopbackOnly', 'Zeroth Law', 'the model the words come from is on this machine, or there is none (the script, a model in this page)'],
  ['Conduct14A', 'Zeroth Law', 'the words pass the 14A screen (conduct.ts); a prompt that fails it is not engaged with at all'],
  ['Catalogued', 'Zeroth Law', 'the effect is one line of the fixed catalogue (actions.ts): nothing else an answer says can change the city'],
  ['GasWithin', 'Zeroth Law', "a sub-agent lane's program took at most its gas for the tick (noirscript MAX_OPS_PER_TICK, 4096 instructions): one that runs the budget out is isolated, not waited for"],
  ['MemoryWithin', 'Zeroth Law', "a sub-agent lane's program stayed inside its own arena: an index past an array or a column, memory, call depth or output beyond its limits is a fault, not a crash"],
  ['RealmStanding', 'First Law', 'the Ring-0 audit (ring0.ts) has not panicked: a halted realm takes no action'],
  ['KineticFree', 'First Law', 'the verb reaches no leaf that moves a body, drives a car or weakens the kernel: a car is only parked, or handed back to a driver the Bouncer vets'],
  ['OperatorUnlocked', 'Second Law', 'the operator tier is unlocked'],
  ['PersonAllowed', 'Second Law', 'a person allowed it, at the console, on the card or through the host; the gateway never allows'],
  ['LaneCapable', 'Second Law', "a sub-agent's lane holds the capability its effect needs (capabilities.ts): a bit it was never granted, or a door no lane is granted, is refused and the lane is isolated"],
  ['LeaseHeld', 'Third Law', "the proposer is still tethered to the operator (the capability gateway's lease holds)"],
  ['ProposerBound', 'Third Law', 'the gate binds the proposer, under the same recruitment, and nobody else'],
  ['ChainVerified', 'Third Law', 'the hash-chained trail verifies before anything runs'],
  ['OneAtATime', 'Third Law', 'no other proposal waits: one effect at a time'],
]

/** `swarm` alone: whether a run is on, where it is, what it has spent, and the audit trail's size and head. */
function swarmStatusLines(s: SwarmStatus): Line[] {
  const lines = [out(row('swarm', s.running ? `running: "${s.goal ?? ''}", ${s.done} of ${s.total} steps answered${s.step ? `, asking ${s.step}` : ''}${s.stopped ? ' (stopping)' : ''}` : 'idle (swarm run <goal> starts one; swarm roles, swarm guardrails explain it)'))]
  if (s.running) lines.push(out(row('spent', `${s.spent.steps} step${s.spent.steps === 1 ? '' : 's'}, ${s.spent.tokens} tokens`)))
  lines.push(out(row('audit', s.audit ? `${s.audit} entries, head ${s.head.slice(0, 16)}… (swarm audit)` : 'empty')))
  return lines
}

/** A finished run: each step's answer under its role, how each ended, then the whole. */
function swarmReportLines(r: SwarmReport): Line[] {
  const lines: Line[] = []
  for (const st of r.steps) {
    lines.push(sys(`-- ${st.title} (${st.skill}) --`))
    lines.push(...textLines(st.text))
    if (st.state === 'answered') lines.push(sys(`   ${st.note}`))
    else lines.push(err(`   ${st.state}: ${st.note}`))
  }
  lines.push(r.ok ? sys(`-- swarm done: ${r.steps.length} step${r.steps.length === 1 ? '' : 's'} in ${(r.ms / 1000).toFixed(1)} s; audit head ${r.head.slice(0, 16)}… (swarm audit) --`) : err(`swarm: ended after ${r.steps.length} of ${r.agents} steps${r.stopped ? ' (stopped)' : ''}; audit head ${r.head.slice(0, 16)}… (swarm audit)`))
  return lines
}

/** `ask` alone: the provider, where its server is, the model chosen, and what the server says it has. */
function mindLines(m: MindStatus): Line[] {
  const auto = m.provider === 'auto'
  // Under auto, what it found decides the rows below (the gateway's key and effort when it found the Claude gateway;
  // the runtime and storage rows when it found the model file kept in this page; no address when it found the model the
  // app runs itself, whose server is 'this app', 09_Cognition/nativeMind.ts NATIVE_SERVER).
  const network = m.provider === 'claude' || (auto && m.key !== undefined)
  const app = m.provider === 'native' || (auto && m.server === 'this app')
  const inPage = !app && (m.provider === 'inpage' || (auto && m.runtime !== undefined))
  const scripted = m.provider === 'scripted'
  const lines: Line[] = []
  if (m.provider !== undefined) {
    lines.push(out(row('provider', auto ? 'auto: the first model that answers on this machine, kept until it stops answering; ask alone looks again (ask provider ollama|llamacpp|openai|claude to choose one)'
      : network ? 'claude: the Claude API through a gateway on this machine (ask provider ollama|llamacpp|openai for a model on this machine, scripted for none)'
        : scripted ? 'scripted: no backend; the script answers on this page, and nothing reaches any network (ask provider claude|ollama|llamacpp|openai for a model)'
          : inPage ? 'inpage: a model file kept in this page, run here on this device; nothing is addressed (ask file chooses the file, ask gpu where it runs)'
            : app ? 'native: the model this app carries, run by the app itself on this device; nothing is addressed (ask provider ollama|llamacpp|openai|claude for another)'
              : `${m.provider}: a model server on this machine (ask provider claude for the Claude API)`)))
  }
  if (m.auto !== undefined) lines.push(out(row('found', m.auto)))
  // Which brain Sloane is using and how her default model stands, in the first walk's words (09_Cognition/brainReadout.ts).
  if (m.brain !== undefined) lines.push(out(row('brain', m.brain)))
  // 'default' in the chat format is the placeholder the client resolves to the model the server has loaded (LM Studio
  // says which), else the first it lists that writes text, in its own order (localCompute.ts ANY_MODEL); `resolved`
  // names it once an answer has asked.
  const placeholder = m.model === 'default' && m.api === 'chat'
  // In this page, none chosen with files kept (the chosen one forgotten) means choosing one of them, not keeping another.
  const model = m.model === null ? (inPage && !m.installed?.length ? 'none chosen: Menu › Model file, or ask file' : 'none chosen: ask model <name>')
    : placeholder ? (m.resolved !== undefined ? `${m.resolved}  (the model the server has loaded, else the first it lists that writes text; ask model <name> to choose)` : 'default: the model the server has loaded, else the first it lists that writes text, asked at the next answer (ask model <name> to choose)')
      : m.model
  if (scripted) lines.push(out(row('server', 'none: nothing is addressed')), out(row('model', 'none: the script')))
  else if (inPage) lines.push(out(row('server', 'none: the model runs in this page')), out(row('model', model)))
  else if (app) lines.push(out(row('server', 'none: the app runs the model')), out(row('model', model)))
  else lines.push(out(row('server', network ? `${m.server}  (a gateway on this machine only)` : `${m.server}  (this machine only)`)), out(row('model', model)))
  // Under auto with the GPUs' memory given: the size of model it gives Ollama and why (09_Cognition/modelFit.ts fitLine).
  if (m.fit !== undefined) lines.push(out(row('fit', m.fit)))
  if (network) {
    lines.push(out(row('key', m.key ? `${m.key}  (kept in this browser's local storage: ask key none clears it)` : 'none in this page: the gateway on this machine adds it (recommended)')))
    lines.push(out(row('effort', m.effort ?? "the model's default (ask effort low|medium|high|xhigh|max)")))
  }
  if (m.api !== undefined) lines.push(out(row('api', m.api === 'chat' ? 'chat: /v1/chat/completions (ask api generate for /api/generate)' : `${m.api}: /api/generate (ask api chat for /v1/chat/completions)`)))
  if (m.think !== undefined) lines.push(out(row('think', m.api === 'chat' ? 'not sent in the chat format: the server decides' : m.think ? 'on: it reasons before it answers' : 'off: it answers without reasoning first (ask think on)')))
  if (m.runtime !== undefined) lines.push(out(row('runtime', m.runtime)))
  if (m.storage !== undefined) lines.push(out(row('storage', m.storage)))
  if (m.cache !== undefined) lines.push(out(row('cache', m.cache)))
  if (m.fallback !== undefined) lines.push(out(row('fallback', m.fallback)))
  if (m.scripted !== undefined) lines.push(out(row('scripted', m.scripted)))
  if (m.installed === null) return [...lines, err(`ask: ${m.error ?? (auto ? 'no model answered on this machine' : network ? 'the gateway to the Claude API did not answer' : inPage ? 'the model in this page cannot run here' : app ? 'the model inside this app cannot start' : 'the local model server did not answer')}`)]
  if (scripted) return lines
  if (!m.installed.length) return [...lines, out(row('installed', inPage ? 'no model file kept: Menu › Model file, or ask file' : app ? 'none: no app around this page runs a model itself' : 'no models'))]
  const answers = placeholder ? m.resolved : m.model
  lines.push(...m.installed.map((name, i) => out(row(i === 0 ? 'installed' : '', name === answers ? `${name}  (chosen)` : name))))
  if (m.model === null) lines.push(sys(inPage ? 'choose one of the files kept: ask model <name>' : 'choose one that writes text: ask model <name>'))
  return lines
}

const isGpuMode = (v: string): v is (typeof GPU_MODES)[number] => (GPU_MODES as readonly string[]).includes(v)

/** No value, or one that `ok` takes. */
const oneOf = (a: readonly string[], ok: (v: string) => boolean): boolean => a.length === 0 || (a.length === 1 && ok(a[0]))
const isProviderArg = (v: string): boolean => (PROVIDER_ARGS as readonly string[]).includes(v.toLowerCase())
/**
 * The console alone puts any other line to Sloane, so there a line is a setting only in its exact form: the setting's
 * name, then nothing or one value of the kind it takes (connect: a provider's name, then at most a url and a key; file:
 * one of its words, or forget and a name, which may hold spaces). `ask key facts about this city` is a question there,
 * not a key.
 */
const TTY_SETTING: Readonly<Record<string, (a: readonly string[]) => boolean>> = Object.freeze({
  connect: (a) => a.length === 0 || (a.length <= 3 && isProviderArg(a[0])),
  provider: (a) => oneOf(a, isProviderArg),
  think: (a) => oneOf(a, (v) => v === 'on' || v === 'off'),
  api: (a) => oneOf(a, (v) => v === 'generate' || v === 'chat'),
  effort: (a) => oneOf(a, (v) => /^(low|medium|high|xhigh|max|none)$/i.test(v)),
  vram: (a) => oneOf(a, (v) => /^(auto|\d+(\.\d+)?)$/i.test(v)),
  gpu: (a) => oneOf(a, (v) => isGpuMode(v.toLowerCase())),
  server: (a) => oneOf(a, (v) => /^(https?:\/\/|localhost\b|127\.|\[::1\])/i.test(v)),
  model: (a) => a.length <= 1,
  key: (a) => a.length <= 1,
  file: (a) => a.length === 0 || a[0] === 'forget' || (a.length === 1 && /^(load|unload|log)$/.test(a[0])),
})
/** Whether a console-alone `ask` line is one of the settings in its exact form (TTY_SETTING). */
const ttySetting = (rest: string): boolean => {
  const [word, ...a] = rest.trim().split(/\s+/)
  return Object.hasOwn(TTY_SETTING, word) && TTY_SETTING[word](a)
}

/**
 * `ask file [forget <name>|load|unload|log]`: alone, the browser's file picker (opened inside the Enter keydown, like
 * `hal pair`), and the file chosen is kept in this page for the in-page provider; `forget` drops the kept model named
 * (a bare `forget`, which Tab completes to, is a usage error: it never drops every file kept), `load` and `unload`
 * load the chosen one now or free it, `log` prints the runtime's newest lines. None of it sends a prompt, so none of
 * it waits for `operator unlock`.
 */
function askFile(b: TerminalBridge, action: string | undefined, name: string): CommandResult {
  const later = (p: Promise<string>): Promise<Line[]> => Promise.resolve(p).then((t) => [out(row('file', t))], (e: unknown): Line[] => [err(`ask: ${message(e)}`)])
  if (action === undefined) {
    const pending = later(modelOf(b).pick())
    return { lines: [sys("ask: choose the model file (.gguf, or every part of a split one) in the browser's picker...")], pending }
  }
  if (action === 'forget') return name ? { lines: [], pending: later(modelOf(b).forget(name)) } : fail('usage: ask file forget <name>')
  if (name) return fail('usage: ask file [forget <name>|load|unload|log]')
  if (action === 'load') return { lines: [sys('ask: loading the model in this page...')], pending: later(modelOf(b).load()) }
  if (action === 'unload') return { lines: [], pending: later(modelOf(b).unload()) }
  if (action === 'log') {
    const log = modelOf(b).log().slice(-LOG_SHOWN)
    return { lines: log.length ? log.map(out) : [sys('ask: the runtime in this page has logged nothing yet')] }
  }
  return fail(`ask: no file command '${action}'`, 'usage: ask file [forget <name>|load|unload|log]')
}

/**
 * `run <skill>[,<skill>...]: <script>`: the skills are the words before the first colon, when those are only skill-like
 * words and commas (a script's own colon comes later: "run rust: ({ a: 1 })"), then the script. Null when the line
 * names no skill ("run 1 + 1", "run ({ a: 1 })", "run a ? b : c").
 */
function runIntent(rest: string): { skills: string[]; script: string } | null {
  const m = /^([A-Za-z][\w+#-]*(?:[ \t]*,[ \t]*[A-Za-z][\w+#-]*)*)[ \t]*:([\s\S]*)$/.exec(rest)
  return m ? { skills: m[1].split(',').map((s) => s.trim()), script: m[2].trim() } : null
}

/** The tuning tables as ['physics.car.power', '1'] rows, or null if they are not the expected shape. */
function tableRows(tables: unknown): [string, string][] | null {
  if (typeof tables !== 'object' || tables === null) return null
  const rows: [string, string][] = []
  for (const ns of ['physics', 'shaders'] as const) {
    const table = (tables as Record<string, unknown>)[ns]
    if (typeof table !== 'object' || table === null) return null
    for (const [k, v] of Object.entries(table)) rows.push([`${ns}.${k}`, typeof v === 'string' ? v : JSON.stringify(v)])
  }
  return rows
}

/**
 * Splits a line the way ash does for plain words: blanks separate words, '…' is literal, "…" honours
 * \" and \\, a bare backslash escapes the next character. Null on an unterminated quote.
 */
function tokenize(line: string): string[] | null {
  const words: string[] = []
  let word = ''
  let inWord = false
  let quote = ''
  for (let i = 0; i < line.length; i++) {
    const c = line[i]
    if (quote === "'") {
      if (c === "'") quote = ''
      else word += c
    } else if (quote === '"') {
      if (c === '"') quote = ''
      else if (c === '\\' && (line[i + 1] === '"' || line[i + 1] === '\\')) word += line[++i]
      else word += c
    } else if (c === "'" || c === '"') {
      quote = c
      inWord = true
    } else if (c === '\\' && i + 1 < line.length) {
      word += line[++i]
      inWord = true
    } else if (c === ' ' || c === '\t' || c === '\n') {
      if (inWord) words.push(word)
      word = ''
      inWord = false
    } else {
      word += c
      inWord = true
    }
  }
  if (quote) return null
  if (inWord) words.push(word)
  return words
}

/**
 * `look save|wear|forget <name>` split at its blanks alone, or null for any other line: a saved look's name is the rest
 * of the line as typed, so the apostrophe of `look save Mira's look` is a letter of it, not a quote left open. A name
 * that starts with a quote is read as anywhere in the console.
 */
const savedLookLine = (line: string): string[] | null => (/^\s*look\s+(?:save|wear|forget)\s+[^\s"'][^"\\]*$/.test(line) ? line.trim().split(/\s+/) : null)

type Handler = (args: string[], b: TerminalBridge, history: readonly string[], line: string, session: ReplSession | null) => CommandResult

/** Commands that take no arguments reject stray ones instead of silently ignoring them. */
const bare = (name: Name, fn: (b: TerminalBridge, history: readonly string[], line: string) => CommandResult): Handler =>
  (args, b, history, line) => (args.length ? fail(`${name}: unexpected argument '${args[0]}'`, usage(name)) : fn(b, history, line))

/** A one-knob on|off command (ghost, rain, render, captions, haptics): the status alone, or the knob set; anything else is refused before the bridge. */
const knob = (name: Name, fn: (b: TerminalBridge, arg: 'on' | 'off' | undefined) => string): Handler => (args, b) => {
  if (args.length > 1) return fail(usage(name))
  if (args.length && args[0] !== 'on' && args[0] !== 'off') return fail(`${name}: invalid argument '${args[0]}'`, usage(name))
  return { lines: [out(fn(b, args[0] as 'on' | 'off' | undefined))] }
}

const HANDLERS: Record<Name, Handler> = {
  help(args, _b, _history, _line, session) {
    if (args.length > 1) return fail(usage('help'))
    if (args.length === 1) {
      const c = COMMANDS.find((x) => x.name === args[0])
      return c ? { lines: [out(`usage: ${c.usage}`), out(`  ${c.summary}`)] } : fail(`help: no help for '${args[0]}'`)
    }
    const width = Math.max(...COMMANDS.map((c) => c.usage.length)) + 2
    const entry = (c: { usage: string; summary: string }) => out(`  ${c.usage.padEnd(width)}${c.summary}`)
    return {
      lines: [
        sys('Ring-0 commands: observe and tune through the bridge; only recruit reaches a pedestrian, and only to ask them over (or to a pinged point).'),
        ...CORE.map(entry),
        sys("Ring-0 operator (after 'operator unlock'): scripts, tuning and harnesses over the simulation; the laws stay in force."),
        ...OPERATOR.map(entry),
        sys('keys: Tab complete  Up/Down history  Shift+Enter new line  Ctrl+C stop live view  Ctrl+L clear  PgUp/PgDn scroll'),
        // Only where the operating layer runs (os/): the console's own table above is the same with or without it.
        ...(session?.os ? [sys("files and programs: this prompt is also a shell (pipes, redirection, scripts): 'man intro' opens the manual, 'ls /bin' lists the programs")] : []),
      ],
    }
  },

  stats(args, b) {
    for (const a of args) if (a !== '--once') return fail(`stats: unrecognized option '${a}'`, usage('stats'))
    const lines = formatStats(b.stats()).map(out)
    return args.length ? { lines } : { lines, live: (bridge) => formatStats(bridge.stats()) }
  },

  // The unified namespace, read-only: the bridge formats every row (the console imports nothing of the bus).
  topic(args, b) {
    const t = topicsOf(b)
    const a = args[0]
    if (a === undefined) return { lines: [out(t.status()), ...t.children().map(out)] }
    if (args.length > 2) return fail(usage('topic'))
    const arg = args[1]
    if (a === 'list') {
      const rows = t.list(arg)
      return { lines: rows.length ? rows.map(out) : [sys(`topic: nothing retained matches '${arg ?? '#'}'`)] }
    }
    if (a === 'get') {
      if (arg === undefined) return fail('usage: topic get <topic>')
      const row = t.get(arg)
      return row === null ? fail(`topic: no topic '${arg}'`) : { lines: [out(row)] }
    }
    if (a === 'tree') {
      const rows = t.children(arg)
      return { lines: rows.length ? rows.map(out) : [sys(`topic: nothing under '${arg ?? '~'}'`)] }
    }
    if (a === 'watch') {
      const frame: LiveFrame = (bridge) => {
        const rows = topicsOf(bridge).list(arg)
        return rows.length ? rows : [`(nothing retained matches '${arg ?? '#'}')`]
      }
      return { lines: frame(b).map(out), live: frame }
    }
    return fail(`topic: unknown action '${a}'`, usage('topic'))
  },

  laws: bare('laws', (b) => {
    const lines: Line[] = []
    for (const l of b.laws()) lines.push(out(`${l.id}. ${l.title}`), out(`   ${l.text}`))
    lines.push(sys('Ranked: a lower law never overrides a higher one. The kernel vets every vehicle intent by the three; the action gate (act gate) holds every ask, proposal and run to all four.'))
    return { lines }
  }),

  kernel: bare('kernel', (b) => {
    const st = b.stats()
    const k = st.kernel
    const counts = [0, k.law1, k.law2, k.law3]
    // The vehicle kernel enforces the three; the Zeroth Law is the action gate's (act gate).
    const laws = b.laws().filter((l) => l.id !== 0)
    const width = Math.max(0, ...laws.map((l) => l.title.length)) + 2
    return {
      lines: [
        out(`LAW  ${'TITLE'.padEnd(width)}INTERVENTIONS`),
        ...laws.map((l) => out(`${String(l.id).padEnd(5)}${l.title.padEnd(width)}${count(counts[l.id] ?? NaN)}`)),
        out(`Solid->Sensor flips ${count(k.sensorFlips)}  shielded ${k.shielded ? 'yes' : 'no'}`),
        out(`last ${k.last || '-'}`),
        out(`Ring-0 audit  ${auditLine(k.audit)}`),
        ...(st.sensing
          ? [out(`pedestrian sensing  physics worker GPU  reading ${st.sensing.ageMs === null ? '-' : `${Math.round(st.sensing.ageMs)} ms`} old  round trip ${Math.round(st.sensing.lagMs)} ms`)]
          : []),
      ],
    }
  }),

  quality(args, b) {
    if (args.length > 1) return fail(usage('quality'))
    if (!args.length) return { lines: [out(formatQuality(b.quality()))] }
    const a = args[0]
    if (a === 'auto') return { lines: [out(formatQuality(b.quality('auto')))] }
    if (a === 'lite') return { lines: [out(formatQuality(b.quality(MIN_TIER)))] }
    if (a === 'peak') return { lines: [out(formatQuality(b.quality(MAX_TIER)))] }
    if (/^(?:-1|\d)$/.test(a) && Number(a) >= MIN_TIER && Number(a) <= MAX_TIER) return { lines: [out(formatQuality(b.quality(Number(a))))] }
    return fail(`quality: invalid tier '${a}'`, usage('quality'))
  },

  hardware(args, b) {
    if (args.length) return fail(usage('hardware'))
    return { lines: formatHardware(b.hardware()).map(out) }
  },

  time(args, b) {
    if (args.length > 1) return fail(usage('time'))
    if (!args.length) return { lines: [out(b.clock())] }
    const m = /^(\d{1,2})(?::(\d{2}))?$/.exec(args[0])
    const hh = m ? Number(m[1]) : NaN
    const mm = m?.[2] ? Number(m[2]) : 0
    if (!m || hh > 23 || mm > 59) return fail(`time: invalid time '${args[0]}'`, usage('time'))
    b.setClock(hh + mm / 60)
    return { lines: [out(b.clock())] }
  },

  audio(args, b) {
    if (args.length > 1) return fail(usage('audio'))
    if (!args.length) return { lines: [out(b.audio())] }
    const a = args[0]
    if (a === 'on' || a === 'off') return { lines: [out(b.audio(a))] }
    const m = /^(\d{1,3})%?$/.exec(a)
    if (m && Number(m[1]) <= 100) return { lines: [out(b.audio(Number(m[1])))] }
    return fail(`audio: invalid argument '${a}'`, usage('audio'))
  },

  ghost: knob('ghost', (b, arg) => `ghost view ${b.ghost(arg)}`),

  rain: knob('rain', (b, arg) => `rain ${b.rain(arg)}`),

  xr(args, b) {
    if (args.length > 1) return fail(usage('xr'))
    const a = args[0]
    if (a !== undefined && a !== 'vr' && a !== 'ar' && a !== 'off') return fail(`xr: invalid argument '${a}'`, usage('xr'))
    // Called synchronously: a browser grants an immersive session only inside the Enter keydown's user activation.
    const r = b.xr(a)
    if (typeof r === 'string') return { lines: [out(`headset ${r}`)] }
    return {
      lines: [sys(a === 'off' ? 'headset: leaving...' : 'headset: asking the browser...')],
      pending: r.then((s): Line[] => [out(`headset ${s}`)], (e: unknown): Line[] => [err(`headset: ${message(e)}`)]),
    }
  },

  render: knob('render', (b, arg) => `render ${b.render(arg)}`),

  captions: knob('captions', (b, arg) => b.captions(arg)),

  haptics: knob('haptics', (b, arg) => b.haptics(arg)),

  // View-only: a mark on the board where the head looks (cued, captioned, on the minimap). A walk ping (go, gather)
  // is offered to the host's recruiter by the engine, as a request the physics worker re-checks; nothing moves here.
  ping(args, b) {
    if (args.length > 1) return fail(usage('ping'))
    const a = args[0]
    if (a === undefined) {
      const lines = b.ping.list()
      return { lines: lines.length ? lines.map(out) : [sys('ping: nothing is pinged (ping go|look|gather|wait marks where you look; Q)')] }
    }
    if (a === 'clear') {
      const n = b.ping.clear()
      return { lines: [out(n ? `ping: ${n} ${n === 1 ? 'mark' : 'marks'} cleared` : 'ping: nothing to clear')] }
    }
    const kind = PING_KINDS.find((k) => k === a)
    if (!kind) return fail(`ping: unknown kind '${a}'`, usage('ping'))
    const pick = b.ping.at(kind)
    if (!pick) return fail('ping: nothing within reach where you look (or less than half a second since the last ping)')
    return { lines: [out(`ping: ${PING_WORDS[kind]}: ${pickText(pick)}`)] }
  },

  // The player's own look (the host keeps it, and the saved ones, between visits); `show <agent>` reads what a pedestrian wears.
  look(args, b) {
    const l = lookOf(b)
    const a = args[0] ?? 'show'
    if (a === 'show') {
      if (args.length > 2) return fail(usage('look'))
      if (args.length < 2) return { lines: l.show().map(out) }
      const agent = agentOf(args[1])
      return agent === null ? fail(`look: not a pedestrian's number: '${args[1]}'`, usage('look')) : { lines: l.show(agent).map(out) }
    }
    // The saved looks (05_Observe_Environment/savedLooks.ts): a name may have spaces, so it is the rest of the line.
    const rest = args.slice(1).join(' ')
    if (a === 'save') return { lines: [out(l.save(rest || undefined))] }
    if (a === 'saved') return args.length > 1 ? fail('usage: look saved') : { lines: l.saved().map(out) }
    if (a === 'wear') return rest ? { lines: l.wear(rest).map(out) } : fail('usage: look wear <name|number>')
    if (a === 'forget') return rest ? { lines: [out(l.forget(rest))] } : fail('usage: look forget <name|number>')
    const change = lookChange(a, args.slice(1))
    if (typeof change === 'string') return fail(change)
    return { lines: l.set(change).map(out) }
  },

  // The operator's car builds (carConsole.ts): the body style at the wheel, or the one `car style` named.
  car(args, b) {
    const c = b.car
    if (!c) throw new Error('car not available on this bridge')
    const a = args[0] ?? 'show'
    const rest = args.slice(1)
    if (a === 'show') return { lines: c.show(rest.length ? rest.join(' ') : undefined).map(out) }
    if (a === 'style') return rest.length ? { lines: c.style(rest.join(' ')).map(out) } : fail(`usage: car style <${CAR_STYLE_ARGS.join('|')}|auto>`)
    if (a === 'parts') return rest.length > 1 ? fail('usage: car parts [<slot>]') : { lines: c.parts(rest[0]).map(out) }
    if (a === 'buy') return rest.length === 1 ? fail('usage: car buy [<slot> <n|name>]') : { lines: c.buy(rest[0], rest.length > 1 ? rest.slice(1).join(' ') : undefined).map(out) }
    if (a === 'reset') return rest.length ? fail(usage('car')) : { lines: c.set({ kind: 'reset' }).map(out) }
    if (a === 'random') {
      if (rest.length > 1) return fail(usage('car'))
      if (rest.length && !/^\d{1,9}$/.test(rest[0])) return fail(`car: the seed must be a number, not '${rest[0]}'`)
      return { lines: c.set({ kind: 'random', seed: rest.length ? Number(rest[0]) : Number.NaN }).map(out) }
    }
    if (a === 'preset') return rest.length ? { lines: c.set({ kind: 'preset', name: rest.join(' ') }).map(out) } : fail(`usage: car preset <${CAR_PRESET_ARGS.join('|')}>`)
    if (a === 'code') return rest.length === 1 ? { lines: c.set({ kind: 'code', code: rest[0] }).map(out) } : fail('usage: car code <CN-XXXXX-...>')
    return rest.length ? { lines: c.set({ kind: 'slot', slot: a, value: rest.join(' ') }).map(out) } : fail(`usage: car ${a} <n|name> (car parts lists the slots)`)
  },

  /** The roster (08_Swarm/roster.ts). A raw line: names and roles keep their spaces. */
  agent(args, b) {
    const a = rosterOf(b)
    const rest = (args[0] ?? '').trim()
    if (!rest) return { lines: a.list().map(out) }
    if (rest === 'voices') return { lines: [sys('voice profiles (the browser tier shapes a voice with them; a provider voice is named instead):'), ...a.voices().map(out)] }
    const m = /^(\S+)\s+(\S+)(?:\s+([\s\S]*))?$/.exec(rest)
    if (!m) return fail(usage('agent'))
    const [, first, second, tail = ''] = m
    const value = tail.trim()
    try {
      if (first === 'new') return value ? fail(usage('agent')) : { lines: a.add(second).map(out) }
      if (first === 'dismiss') return value ? fail(usage('agent')) : { lines: [out(`agent: ${a.dismiss(second)}`)] }
      if (first === 'forget') return value ? fail(usage('agent')) : { lines: [out(`agent: ${a.forget(second)}`)] }
      if (first === 'hire') {
        const skills = b.recruit?.skills() ?? []
        const skill = value || skills[0] || ''
        if (!skill) return fail('agent: name a skill to hire with: agent hire <name> <skill>')
        if (value && skills.length && !skills.some((k) => k.toLowerCase() === value.toLowerCase())) return fail(`agent: unknown skill '${value}': ${skills.join(', ')}`)
        const pending = a.hire(second, skill).then((t) => [out(`agent: ${t}`)], (e: unknown) => [err(`agent: ${message(e)}`)])
        return { lines: [sys(`agent: asking someone with ${skill} over as ${second}...`)], pending }
      }
      // agent <name> <field> <value...>
      if (!isAgentField(second)) return fail(`agent: nothing to set called '${second}': ${AGENT_FIELDS.join(', ')}`, usage('agent'))
      if (!value) return fail(`usage: agent <name> ${second} <${second === 'pronouns' ? PRONOUN_WORDS : second === 'voice' ? 'profile|provider voice> (agent voices lists the profiles' : second === 'look' ? 'code|none' : 'value'}>`)
      return { lines: a.set(first, second, value).map(out) }
    } catch (e) {
      return fail(`agent: ${message(e)}`)
    }
  },

  /** Sloane's spoken voice (onboarding/speaker.ts). A raw line: a voice name or a line to say keeps its spaces. */
  sloane(args, b) {
    const c = conciergeOf(b)
    const rest = (args[0] ?? '').trim()
    if (!rest) return { lines: c.status().map(out) }
    if (rest === 'on' || rest === 'off') return { lines: [out(`sloane: ${c.on(rest === 'on')}`)] }
    if (rest === 'voices') return { lines: c.voices().map(out) }
    const m = /^(voice|say)(?:\s+([\s\S]*))?$/.exec(rest)
    if (!m) return fail(usage('sloane'))
    const value = (m[2] ?? '').trim()
    if (m[1] === 'voice') return { lines: [out(row('voice', c.voice(value)))] }
    if (!value) return fail('usage: sloane say <text...>')
    const pending = c.say(value).then((t) => [sys(`sloane: ${t}`)], (e: unknown) => [err(`sloane: ${message(e)}`)])
    return { lines: [], pending }
  },

  /** The microphone (04_Connect_Hardware/microphone.ts): the pill's state, or the switch (on asks the browser, inside this keydown). */
  mic(args, b) {
    if (args.length > 1) return fail(usage('mic'))
    const a = args[0]
    if (a !== undefined && a !== 'on' && a !== 'off') return fail(`mic: invalid argument '${a}'`, usage('mic'))
    let m: MicBridge
    try {
      m = micOf(b)
    } catch (e) {
      return fail(`mic: ${message(e)}`)
    }
    if (a === undefined) return { lines: m.status().map(out) }
    const r = m.on(a === 'on')
    if (typeof r === 'string') return { lines: [out(`mic: ${r}`)] }
    return { lines: [], pending: r.then((line) => [sys(`mic: ${line}`)], (e: unknown) => [err(`mic: ${message(e)}`)]) }
  },

  /** The page's accessibility settings (07_Execute_Actions/access.ts): the lines, one field set (its line back), or the defaults back. */
  access(args, b) {
    let a: AccessBridge
    try {
      a = accessOf(b)
    } catch (e) {
      return fail(`access: ${message(e)}`)
    }
    if (args.length === 0) return { lines: a.status().map(out) }
    if (args[0] === 'reset') return args.length === 1 ? { lines: [sys(a.reset())] } : fail(usage('access'))
    if (args.length !== 2) return fail(usage('access'))
    const r = a.set(args[0], args[1])
    return 'error' in r ? fail(r.error, usage('access')) : { lines: [sys(`access: ${r.line}`)] }
  },

  /** The page's language (src/lang/browser.ts): where it stands, the list with each one's coverage, or a switch (its line back). */
  lang(args, b) {
    let l: LangBridge
    try {
      l = langOf(b)
    } catch (e) {
      return fail(`lang: ${message(e)}`)
    }
    if (args.length === 0) return { lines: l.status().map(out) }
    if (args.length !== 1) return fail(usage('lang'))
    if (args[0] === 'list') return { lines: l.list().map(out) }
    const r = l.set(args[0])
    return 'error' in r ? fail(`lang: ${r.error}`, usage('lang')) : { lines: [sys(`lang: ${r.line}`)] }
  },

  /** A goal in plain words: the host plans it as Sloane would (06_Make_Decisions/intent.ts) and applies what it can now. */
  goal(args, b) {
    const text = (args[0] ?? '').trim()
    if (!text) return fail(usage('goal'))
    if (text.length > GOAL_CHARS) return fail(`goal: at most ${GOAL_CHARS} characters`)
    if (!b.goal) return fail('goal: not available on this bridge')
    let plan: GoalPlan
    try {
      plan = b.goal(text)
    } catch (e) {
      return fail(`goal: ${message(e)}`)
    }
    // A step's detail is said whatever its state: a dispatch says how many lanes opened and which desks this map has no room for.
    const lines: Line[] = plan.steps.map((st) => (st.state === 'failed' ? err(`  failed   ${st.label}${st.detail ? `: ${st.detail}` : ''}`) : out(`  ${st.state.padEnd(8)} ${st.label}${st.detail ? `: ${st.detail}` : ''}`)))
    for (const n of plan.notes) lines.push(sys(`  ${n}`))
    for (const t of plan.team ?? []) lines.push(sys(`  ${t}`))
    if (!lines.length) lines.push(sys('  nothing in the city maps to that yet'))
    const done = plan.steps.some((st) => st.state === 'done')
    return { lines: [out(plan.root), ...lines, ...(!done && plan.steps.length ? [sys('  nothing could be done now: the rest needs the operator, or a restart')] : [])] }
  },

  /** The team at work (08_Swarm/team.ts; Sloane's for a goal, or the first walk's swarm): its lanes, the fault ledger (verified on request), or stop. */
  lanes(args, b) {
    if (args.length > 2) return fail(usage('lanes'))
    const [sub, more] = args
    let l: LanesBridge
    try {
      l = lanesOf(b)
    } catch (e) {
      return fail(`lanes: ${message(e)}`)
    }
    try {
      if (sub === undefined) return { lines: l.status().map(out) }
      if (sub === 'ledger' && (more === undefined || more === 'verify')) return { lines: l.ledger(more === 'verify').map(out) }
      if (sub === 'stop' && more === undefined) return { lines: [out(l.stop())] }
    } catch (e) {
      return fail(`lanes: ${message(e)}`)
    }
    return fail(usage('lanes'))
  },

  progress(args, b) {
    const [a, ...rest] = args
    if (a === undefined) return { lines: progressOf(b).status().map(out) }
    if (a === 'table') return rest.length ? fail(usage('progress')) : { lines: progressOf(b).table().map(out) }
    if (a === 'reroll') return rest.length ? fail(usage('progress')) : { lines: progressOf(b).reroll().map(out) }
    if (a === 'train') return rest.length === 1 ? { lines: [out(progressOf(b).train(rest[0]))] } : fail(usage('progress'))
    if (a === 'reset') {
      if (rest.length === 1 && rest[0] === '--yes') return { lines: [out(progressOf(b).reset())] }
      if (rest.length) return fail(usage('progress'))
      progressOf(b)
      return { lines: [sys('progress reset --yes starts a new operator: every level, credit, skill rank and purchase is gone for good')] }
    }
    return fail(`progress: unknown command '${a}'`, usage('progress'))
  },

  hal(args, b) {
    if (!args.length) {
      const devices = b.hal.devices()
      // The bus summary is '' while nothing is attached.
      const summary = b.hal.summary()
      const lines = summary ? [out(summary)] : []
      if (devices.length) lines.push(out(`  ${'BUS'.padEnd(10)}${'STATE'.padEnd(13)}DEVICE`), ...devices.map((d) => out(formatDevice(d))))
      else lines.push(sys('no devices; pair one with: hal pair hid|serial|ble'))
      return { lines }
    }
    if (args[0] !== 'pair') return fail(`hal: unknown command '${args[0]}'`, usage('hal'))
    if (args.length !== 2) return fail(usage('hal'))
    const kind = Object.hasOwn(PAIR_KINDS, args[1]) ? PAIR_KINDS[args[1]] : undefined
    if (!kind) return fail(`hal: unknown bus '${args[1]}'`, usage('hal'))
    // Called synchronously: the browser only shows its device picker inside the Enter keydown's user activation.
    // The bus resolves a device in state 'error' (API missing, request refused) rather than rejecting. Inside the
    // Windows app the shell lists the controllers itself and shows no picker (nativeHid.ts): said so.
    const shell = kind === 'hid' && b.hal.shellHid === true
    const pending = Promise.resolve(b.hal.pair(kind)).then(
      (d): Line[] => (!d ? [sys(shell ? 'hal: no controller plugged in or paired' : 'hal: no device selected')]
        : d.state === 'error' ? [err(`hal: pair failed: ${d.detail || d.name}`)]
        : [out(`hal: ${d.name} ${d.state} (${d.transport}${d.detail ? `, ${d.detail}` : ''})`)]),
      (e: unknown): Line[] => [err(`hal: pair failed: ${message(e)}`)],
    )
    return { lines: [sys(shell ? 'hal: asking the app for its controllers...' : `hal: waiting for the browser's ${kind} device picker...`)], pending }
  },

  // The feature inspector, through the operator tier's surface: the rows and one feature's card are read while locked;
  // steering is the operator's, refused here before the tier is asked. A bad name or value is the tier's RangeError.
  feature(args, b) {
    const f = operatorOf(b).features
    const a = args[0]
    if (a === undefined || a === 'list') {
      if (args.length > 1) return fail(usage('feature'))
      return { lines: f.lines().map(out) }
    }
    if (a === 'top') {
      const k = Number(args[1])
      if (args.length !== 2 || !Number.isInteger(k) || k < 1) return fail('usage: feature top <k>')
      return { lines: f.lines(k).map(out) }
    }
    if (a === 'watch') {
      if (args.length > 1) return fail(usage('feature'))
      const frame: LiveFrame = (bridge) => operatorOf(bridge).features.lines()
      return { lines: frame(b).map(out), live: frame }
    }
    if (a === 'prompt') {
      if (args.length > 1) return fail(usage('feature'))
      const lines = f.prompt()
      return { lines: lines.length ? lines.map(out) : [sys('feature: nothing steered; the prompt carries no steering line')] }
    }
    if (a === 'about') {
      if (args.length > 1) return fail(usage('feature'))
      return { lines: f.explain().map(sys) }
    }
    // One person in the crowd, and the crowd's per-person readings: reads, so they work while locked.
    if (a === 'person') {
      const n = Number(args[1])
      if (args.length !== 2 || args[1].trim() === '' || !Number.isInteger(n) || n < 1) return fail('usage: feature person <n> (person 1 or above; 0 is your own body)')
      const card = f.person(n)
      return card ? { lines: card.map(out) } : fail(`feature: nothing measured of person ${n} (no such person, or no crowd has been read: none sent yet, or none in this map)`)
    }
    if (a === 'people') {
      if (args.length > 1) return fail(usage('feature'))
      return { lines: f.people().map(out) }
    }
    if (a === 'steer' || a === 'clamp') {
      if (args.length !== 3) return fail(`usage: feature ${a} <NAME> <value>`)
      if (!operatorOf(b).unlocked()) return locked('feature', b)
      const v = Number(args[2])
      if (args[2].trim() === '' || !Number.isFinite(v)) return fail(`feature: the value must be a number, not '${args[2]}'`)
      return { lines: (a === 'steer' ? f.steer(args[1], v) : [f.clamp(args[1], v)]).map(out) }
    }
    if (a === 'release') {
      if (args.length !== 2) return fail('usage: feature release <NAME>')
      if (!operatorOf(b).unlocked()) return locked('feature', b)
      return { lines: f.release(args[1]).map(out) }
    }
    if (a === 'reset') {
      if (args.length !== 1) return fail(usage('feature'))
      if (!operatorOf(b).unlocked()) return locked('feature', b)
      return { lines: f.reset().map(out) }
    }
    if (args.length === 1) {
      const card = f.about(a)
      return card ? { lines: card.map(out) } : fail(`feature: no feature '${a}'`, usage('feature'))
    }
    return fail(usage('feature'))
  },

  memory(args, b) {
    const m = memoryOf(b)
    const lines = (p: Promise<string[]>, prefix = ''): CommandResult => ({
      lines: [],
      pending: p.then((t) => t.map((l) => out(prefix + l)), (e: unknown): Line[] => [err(`memory: ${message(e)}`)]),
    })
    if (!args.length) return lines(m.status())
    const agent = (a: string): number | null => (/^\d{1,9}$/.test(a) ? Number(a) : null)
    if (args.length === 1) {
      const n = agent(args[0])
      return n === null ? fail(`memory: not a pedestrian's number: '${args[0]}'`, usage('memory')) : lines(m.ledger(n))
    }
    if (args.length === 2 && args[0] === 'forget') {
      // Reading reaches nobody; erasing is for good, so it is the operator's, like every other change.
      if (!operatorOf(b).unlocked()) return locked('memory', b)
      const which = args[1] === 'all' ? 'all' : agent(args[1])
      if (which === null) return fail(`memory: not a pedestrian's number: '${args[1]}'`, usage('memory'))
      return { lines: [], pending: m.forget(which).then((t) => [out(`memory: ${t}`)], (e: unknown): Line[] => [err(`memory: ${message(e)}`)]) }
    }
    return fail(usage('memory'))
  },

  recruit(args, b) {
    const r = recruitOf(b)
    if (!args.length) return { lines: r.status().map(out) }
    const a = args[0]
    const line = (p: Promise<string>): Promise<Line[]> => p.then((t) => [out(`recruit: ${t}`)], (e: unknown) => [err(`recruit: ${message(e)}`)])
    if (args.length === 1 && a === 'listen') {
      // Called synchronously: the browser only asks for the microphone inside the Enter keydown's user activation.
      return { lines: [sys('recruit: opening the microphone (on-device recognition only)...')], pending: line(r.listen()) }
    }
    if (args.length === 1 && a === 'install') {
      return { lines: [sys("recruit: asking the browser to install its on-device speech model (the one download)...")], pending: line(r.install()) }
    }
    if (args.length === 1 && a === 'stop') return { lines: [out(`recruit: ${r.stop()}`)] }
    if (args.length === 1 && a === 'dismiss') return { lines: [out(`recruit: ${r.dismiss()}`)] }
    if (a === 'rally') {
      // An Active recruit to a sidewalk point: the newest ping's, or one typed. The page checks its copy, the worker decides.
      if (args.length !== 2 && args.length !== 4) return fail(usage('recruit'))
      const agent = agentOf(args[1])
      if (agent === null) return fail(`recruit: not a pedestrian's number: '${args[1]}'`, usage('recruit'))
      let x: number, z: number
      if (args.length === 4) {
        if (!NUMBER.test(args[2]) || !NUMBER.test(args[3])) return fail(`recruit: not a point: '${args[2]} ${args[3]}'`, usage('recruit'))
        x = Number(args[2])
        z = Number(args[3])
      } else {
        const p = b.ping.newest()
        if (!p) return fail('recruit: nothing is pinged: ping go where they should stand first (Q), or give a point: recruit rally <agent> <x> <z>')
        x = p.x
        z = p.z
      }
      const pending = r.rally(agent, x, z).then(
        (o): Line[] => [o.ok ? out(`recruit: ${o.message}`) : err(`recruit: ${o.message}`)],
        (e: unknown): Line[] => [err(`recruit: ${message(e)}`)],
      )
      return { lines: [sys(`recruit: asking agent ${agent} to walk to (${fixed(x, 1)}, ${fixed(z, 1)})...`)], pending }
    }
    const skill = args.join(' ')
    const pending = r.ask(skill).then(
      (o): Line[] => [o.ok ? out(`recruit: ${o.message}`) : err(`recruit: ${o.message}`)],
      (e: unknown): Line[] => [err(`recruit: ${message(e)}`)],
    )
    return { lines: [sys(`recruit: asking for ${skill}...`)], pending }
  },

  clear: bare('clear', () => ({ lines: [], clear: true })),

  // The terminal stores a line only when it differs from the previous one; number the list the same way.
  history: bare('history', (_b, history, line) => ({
    lines: (history[history.length - 1] === line ? history : [...history, line])
      .map((h, i) => out(`${String(i + 1).padStart(5)}  ${h.replace(/\n/g, '\n       ')}`)),
  })),

  echo(args) {
    return { lines: [out(args.join(' '))] }
  },

  uname(args, b) {
    const { name, host, version } = b.brand
    const all = 'snrvmi'
    let picked = ''
    for (const a of args) {
      if (!a.startsWith('-') || a.length < 2) return fail(`uname: extra operand '${a}'`, usage('uname'))
      for (const f of a.slice(1)) {
        if (f === 'a') picked = all
        else if (all.includes(f)) picked += f
        else return fail(`uname: unrecognized option: ${f}`, usage('uname'))
      }
    }
    const field: Record<string, () => string> = {
      s: () => name, n: () => host, r: () => version, v: () => '#1 Ring-0', m: () => 'webgpu', i: () => b.adapter() || 'unknown',
    }
    // Fields print in canonical order, each once, whatever order the flags came in.
    const text = [...(picked || 's')].filter((f, i, xs) => xs.indexOf(f) === i).sort((x, y) => all.indexOf(x) - all.indexOf(y))
    return { lines: [out(text.map((f) => field[f]()).join(' '))] }
  },

  whoami: bare('whoami', () => ({ lines: [out('root')] })),

  version: bare('version', (b) => ({ lines: [out(`${b.brand.name} ${b.brand.version} (Ring-0)`)] })),

  exit(args) {
    if (args.length > 1 || (args.length === 1 && !/^\d{1,3}$/.test(args[0]))) return fail(usage('exit'))
    return { lines: [], close: true }
  },

  // The track comes from the brand (the host that mounted the console); a switch is a reload the host performs.
  boot(args, b) {
    if (args.length > 1) return fail(usage('boot'))
    const track = b.brand.track ?? 'gui'
    const a = args[0] ?? 'status'
    if (a === 'status') {
      return { lines: [out(track === 'tty' ? 'boot: tty (Track B: this console alone, no 3D engine; boot gui for the city)' : 'boot: gui (Track A: the city; boot tty for this console alone)')] }
    }
    if (a !== 'gui' && a !== 'tty') return fail(`boot: unknown track '${a}'`, usage('boot'))
    if (a === track) return { lines: [sys(`boot: already on ${a}`)] }
    return { lines: [sys(a === 'tty' ? 'booting tty: reloading as this console alone (no 3D engine)...' : 'booting gui: reloading as the city...')], boot: a }
  },

  /** Which map the city shell walks; a change is a reload (App.tsx remap), like `boot`: the engine is built for one map. */
  map(args, b) {
    const a = args[0]
    const current = b.brand.map
    const described: Record<'city' | 'lakefront' | 'region', string> = {
      city: 'city (the procedural city: people and traffic)',
      lakefront: 'lakefront (the generated metropolis: workplaces, shops and homes across its five regions; people and traffic in the 16 blocks round where you start)',
      region: 'region (the embedded surveyed map: no people or traffic)',
    }
    if (a === undefined || a === 'status') {
      if (b.brand.track === 'tty' || current === undefined) return { lines: [out('map: none (this console alone; boot gui walks a map)')] }
      return { lines: [out(`map: ${described[current]}`)] }
    }
    if (a === 'default') return { lines: [sys('map: choice forgotten; reloading on the default map...')], map: 'default' }
    if (a !== 'city' && a !== 'lakefront') return fail(`map: unknown map '${a}'`, usage('map'))
    if (a === current) return { lines: [sys(`map: already on ${a}`)] }
    return { lines: [sys(a === 'city' ? 'map city: reloading into the procedural city (people and traffic)...' : 'map lakefront: reloading into the metropolis...')], map: a }
  },

  /** The indoor workplaces, one row each in slot order (the slot is the kind's id: what a swarm dispatches by). Read-only. */
  rooms: bare('rooms', (b) => {
    if (!b.rooms) return fail('rooms: no city is running (this console alone; boot gui walks a map)')
    const rows = b.rooms()
    if (rows.length === 0) return { lines: [out('rooms: none (this map has no indoor workplaces)')] }
    const lines: Line[] = [out('slot  kind              lot      door x      z  stations  name')]
    for (const r of rows) {
      lines.push(out(`${String(r.slot).padStart(4)}  ${r.kind.padEnd(16)}  ${`${r.k},${r.m}`.padEnd(7)}  ${r.doorX.toFixed(0).padStart(6)} ${r.doorZ.toFixed(0).padStart(6)}  ${String(r.stations).padStart(8)}  ${r.name}`))
    }
    lines.push(sys(`${rows.length} workplace${rows.length === 1 ? '' : 's'}; door x, z in metres; the slot is the kind's index (interiors.ts WORKPLACE_KINDS), the row of engine.workplaceTable`))
    return { lines }
  }),

  // Raw: the rest of the line is an R0 line for the session's machine. No bridge is touched: the machine is blind.
  r0(args, _b, _history, _line, session) {
    const rest = args[0] ?? ''
    if (!rest) return { lines: [out(usage('r0')), sys("the console's own stack machine: 'r0 1 2 + .' prints 3; ': sq dup * ;' defines sq for this console session")] }
    const m = (session ?? replSession()).machine
    if (rest === 'reset') {
      m.reset()
      return { lines: [out('r0: reset (every definition forgotten, memory zeroed)')] }
    }
    if (rest === 'words') return { lines: [out(m.words().join(' '))] }
    const r = m.run(rest)
    // `.` prints a number and a blank, as the language does; a line's trailing blanks are invisible here, so they go.
    const lines = r.out.map((t) => out(t.replace(/ +$/, '')))
    if (r.error !== undefined) lines.push(err(`r0: ${r.error}`))
    if (r.steps >= R0_NOTE_STEPS) lines.push(sys(`-- ${r.steps} steps --`))
    return { lines }
  },

  // Raw: the rest of the line is Crimson Noir Script for the session's VM. The city's columns (the bridge's `soa`) are
  // read once, as copies, before the run. The write intrinsics reach the city only through the elite tier's surface
  // (`ring0 unlock --elite`): locked, the host hands the VM no writes and each fails with the tier's message; open, the
  // run has the tier's four writes and its raised limits.
  noir(args, b, _history, _line, session) {
    const rest = (args[0] ?? '').trim()
    if (!rest) return { lines: [out(usage('noir')), sys("Crimson Noir Script, the console's typed language: 'noir print(1 + 2);' prints 3; 'noir fn sq(x: i32) -> i32 { x * x }' defines sq for this console session; 'noir print(query cars where speed > 5.0);' counts the cars moving faster than 5 m/s")] }
    const n = (session ?? replSession()).noir
    if (rest === 'reset') {
      n.reset()
      return { lines: [out('noir: reset (every definition forgotten, memory zeroed)')] }
    }
    if (rest === 'words') return { lines: [out(n.words().join(' '))] }
    if (rest === 'asm' || rest.startsWith('asm ')) {
      const source = rest.slice(3).trim()
      if (!source) return fail('usage: noir asm <source>')
      const r = n.asm(source)
      const lines = r.out.map(out)
      if (r.error !== undefined) lines.push(err(`noir: ${r.error}`))
      return { lines }
    }
    let tables: NoirTables = EMPTY_TABLES
    if (b.soa !== undefined) {
      try {
        tables = b.soa.tables()
      } catch (e) {
        return fail(`noir: ${message(e)}`)
      }
    }
    const writes = eliteWritesOf(b)
    // The first walk's exam (bridge.exam): its three intrinsics reach the walk, the kernel's seal and the page's one team
    // runner, and nothing else; what each door said is printed after the run, so the visitor reads why the city stayed shut.
    const exam = b.exam
    const host: NoirHost = {
      tables: () => tables, locked: NOIR_LOCKED, noExam: NOIR_NO_EXAM,
      ...(writes === null ? {} : { write: writes }),
      ...(exam === undefined ? {} : { exam }),
    }
    const r = n.run(rest, host, writes === null ? undefined : ELITE_LIMITS)
    const lines = r.out.map(out)
    if (r.error !== undefined) lines.push(err(`noir: ${r.error}`))
    if (exam !== undefined) for (const line of exam.report()) lines.push(sys(line))
    if (r.steps >= NOIR_NOTE_STEPS) lines.push(sys(`-- ${r.steps} steps --`))
    return { lines }
  },

  // The console lessons (lessons.ts) and the walk: `tutorial` lists the lessons under the walk's stage, `tutorial <n>`
  // starts one (the session then watches each line, dispatch below), hint, next and stop steer it; `status` and
  // `program` read the walk. There is no `tutorial off`: the console, reached on the walk's last stage, is the way out,
  // and the program the shortcut from any stage.
  tutorial(args, b, _history, _line, session) {
    const a = args[0]
    if (args.length > 1) return fail(usage('tutorial'))
    const e = b.exam
    const walk = (): Line => out(e === undefined ? 'tutorial: no first walk in this shell (it runs in the city)' : e.status())
    if (a === undefined) return { lines: [walk(), ...lessonList(finishedOf(b, session))] }
    if (a === 'status') return { lines: [walk()] }
    if (a === 'program') {
      return { lines: [sys("the exit program, from any stage, one 'noir' line at a time (the session keeps seal and swarm between lines):"), ...(e?.program() ?? EXAM_PROGRAM).map((l) => out(`  noir ${l}`))] }
    }
    if (/^\d+$/.test(a)) {
      const n = Number(a)
      if (n < 1 || n > LESSONS.length) return fail(`tutorial: there is no lesson ${a}; there are ${LESSONS.length} (tutorial lists them)`)
      if (!session) return { lines: lessonWhole(n) }
      if (LESSONS[n - 1]!.kind === 'shell' && !session.os) return { lines: [...lessonWhole(n), sys('this console has no files or shell of its own, so it cannot run these lines')] }
      finishedOf(b, session)
      return { lines: lessonStart(session.lesson!, n) }
    }
    if (a !== 'hint' && a !== 'next' && a !== 'stop') return fail(usage('tutorial'))
    const run = session?.lesson
    if (!run?.active) return fail('tutorial: no lesson is running; tutorial lists them, tutorial <n> starts one')
    if (a === 'hint') return { lines: lessonHint(run) }
    if (a === 'stop') return { lines: lessonStop(run) }
    finishedOf(b, session)
    const r = lessonNext(run)
    if (r.finished !== null) keepFinished(b, run)
    return { lines: r.lines }
  },

  // ---- the operator tier ----

  operator(args, b) {
    if (args.length > 1) return fail(usage('operator'))
    const op = operatorOf(b)
    const a = args[0] ?? 'status'
    if (a === 'status') return { lines: [out(op.unlocked() ? 'operator: unlocked' : "operator: locked (type 'operator unlock')")] }
    if (a === 'lock') {
      // Read before the lock: the tier withdraws a waiting proposal as it locks (no proposal waits past a lock), so the
      // console says which one went.
      const waiting = op.acts.pending()
      op.lock()
      return { lines: waiting ? [out('operator: locked'), sys(`act ${waiting.seq}: withdrawn: the operator tier is locked`)] : [out('operator: locked')] }
    }
    if (a !== 'unlock') return fail(`operator: unknown command '${a}'`, usage('operator'))
    if (op.unlocked()) return { lines: [sys('operator: already unlocked')] }
    op.unlock()
    // The console alone: no city runs, so the tier grants the one thing it can, a conversation with Sloane.
    if (b.brand?.track === 'tty') {
      return {
        lines: [
          out('Ring-0 operator tier unlocked.'),
          out('Granted: ask <words> of Sloane, answered through the model on this machine or in this app, as her card'),
          out('         answers in the city; ask alone shows which model that is; ask stop stops an answer.'),
          out("         A line that starts with a setting's name and one value it takes is that setting; ask -- <words>"),
          out('         is always hers. ask file load|unload|forget|log act on the model file already kept in this page.'),
          out('Choosing a file (ask file), ask gpu and everything else that needs the city (run, say, get/set,'),
          out('harness, the crowd) say engine not running here.'),
          sys("Type 'boot gui' for the city, 'operator lock' to close the tier."),
        ],
      }
    }
    return {
      lines: [
        out('Ring-0 operator tier unlocked.'),
        out('Granted: run <skill>: <js> against sim.* (clock, quality, avatar, vehicles, physics and shader tuning,'),
        out('         crowd culling, kernel readouts, the HUD snapshot) while someone tethered to you has the skill;'),
        out('         ask <skill>: <prompt> of the local model, answered as them; say <skill>: <text> aloud, in their'),
        out('         voice, from where they stand; get/set tuning keys; harness run <name>.'),
        out('Still in force: the three laws (every vehicle intent is vetted by the kernel), the Sanctuary'),
        out('(Solid->Sensor on contact) and the crowd safety nudge. Scripts cannot reach or alter any of them.'),
        sys("Type 'api' for the script API, 'harness list' for the harnesses, 'operator lock' to close the tier."),
      ],
    }
  },

  // Raw: the rest of the line keeps a passphrase's inner spaces (its ends are trimmed). Status and lock work while the
  // operator tier is locked; unlock and set need it open, and the console refuses them before the tier is asked. The
  // passphrase is never echoed and never kept in the history (redactForHistory).
  ring0(args, b) {
    const op = operatorOf(b)
    const rest = (args[0] ?? '').trim()
    if (rest === '' || rest === 'status') return { lines: [out(op.elite.status())] }
    if (rest === 'lock') return { lines: [out(op.elite.lock())] }
    const unlock = /^unlock(?:\s+(--elite)(?:\s+([\s\S]+))?)?$/.exec(rest)
    if (unlock) {
      if (!unlock[1] || !unlock[2]) return fail('ring0: say what to unlock and with what: ring0 unlock --elite <passphrase>')
      if (!op.unlocked()) return locked('ring0', b)
      return { lines: op.elite.unlock(unlock[2].trim()).map(out) }
    }
    const set = /^elite(?:\s+set(?:\s+([\s\S]+))?)?$/.exec(rest)
    if (set) {
      if (!set[1]) return fail('usage: ring0 elite set <passphrase>')
      if (!op.unlocked()) return locked('ring0', b)
      return { lines: [out(op.elite.set(set[1].trim()))] }
    }
    return fail(usage('ring0'))
  },

  // Raw: args[0] is the rest of the line, quotes and newlines intact: the skills the script needs, a colon, the script.
  // The gateway decides at once. Authorized says who the script is bound to now; its output, or the abort that stops
  // it when that tether breaks, follows. Rejected never ran.
  run(args, b) {
    const op = operatorOf(b)
    if (!op.unlocked()) return locked('run', b)
    const intent = runIntent(args[0] ?? '')
    if (!intent) return fail('run: name the skill the script needs first, e.g. run rust: sim.physics.tune()', usage('run'))
    if (!intent.script) return fail(usage('run'))
    const r = op.exec(intent.skills, intent.script)
    const pending = Promise.resolve(r.result).then(runLines, (e: unknown): Line[] => [err(`run: ${message(e)}`)])
    return { lines: r.state === 'Authorized' ? [sys(`run: Authorized: bound to ${r.bound.map(tetherText).join(' and ')}`)] : [], pending }
  },

  // Raw, like run: the skills the answer needs, a colon, then the prompt (quotes and newlines kept). Alone, it reports
  // the local model server; `model <name>` and `server <url>` set it up; `stop` stops the answer being generated.
  // `file` and `gpu` come first, before the lock: they keep a model file in this page or a setting, and send no prompt.
  // The console alone (?boot=tty) puts any other line to Sloane, so there a setting is one only in its exact form
  // (ttySetting), and `ask -- <words>` is always hers.
  ask(args, b) {
    const rest = args[0] ?? ''
    const tty = b.brand?.track === 'tty'
    const escaped = tty ? /^--(?:\s+([\s\S]*))?$/.exec(rest) : null
    const talk = escaped !== null || (tty && rest !== '' && rest !== 'stop' && !ttySetting(rest))
    if (!talk) {
      const file = /^file(?:\s+(\S+)(?:\s+([\s\S]*))?)?\s*$/.exec(rest)
      if (file) return askFile(b, file[1], (file[2] ?? '').trim())
      const gpu = /^gpu(?:\s+([\s\S]*))?$/.exec(rest)
      if (gpu) {
        const mode = (gpu[1] ?? '').trim().toLowerCase()
        if (!mode) return fail('usage: ask gpu <auto|on|off>')
        if (!isGpuMode(mode)) return fail('ask: ask gpu takes auto, on or off')
        return { lines: [out(row('gpu', modelOf(b).gpu(mode)))] }
      }
    }
    const op = operatorOf(b)
    if (!op.unlocked()) return locked('ask', b)
    // The console alone: no one is tethered and no crowd runs, so the whole line is put to Sloane
    // (terminal/consoleBridge.ts), streamed in whole words as it comes.
    if (talk) {
      const words = escaped ? (escaped[1] ?? '').trim() : rest
      if (!words) return fail('usage: ask -- <words>')
      const a = op.ask([], words)
      const pending = Promise.resolve(a.result).then(askLines, (e: unknown): Line[] => [err(`ask: ${message(e)}`)])
      return { lines: [sys('ask: asking Sloane')], pending, stream: { subscribe: (fn) => a.follow(fn) } }
    }
    if (!rest) return { lines: [], pending: Promise.resolve(op.askStatus()).then(mindLines, (e: unknown): Line[] => [err(`ask: ${message(e)}`)]) }
    if (rest === 'stop') return { lines: [out(`ask: ${op.askStop()}`)] }
    // A setting is answered at once, or, where the model providers load on first use (the console alone), once they have
    // (a tier locked meanwhile refuses it then, in its own words, which already name `ask`).
    const setting = (line: () => string): CommandResult => {
      const ready = op.ready?.() ?? null
      if (ready === null) return { lines: [out(line())] }
      return { lines: [], pending: ready.then(() => [out(line())]).catch((e: unknown): Line[] => [err(`ask: ${message(e).replace(/^ask: /, '')}`)]) }
    }
    // One line for a provider and its address (and the Claude provider's key): the router checks everything before it changes anything.
    const connect = /^connect(?:\s+(\S+))?(?:\s+(\S+))?(?:\s+(\S+))?\s*$/.exec(rest)
    if (connect) {
      if (!connect[1]) return fail(`usage: ask connect <${PROVIDER_ARGS.join('|')}> [<url>] [<key>]`)
      return setting(() => row('provider', op.askConnect(connect[1], connect[2], connect[3])))
    }
    const set = /^(model|server|think|api|provider|key|effort|vram)(?:\s+([\s\S]*))?$/.exec(rest)
    if (set) {
      const key = set[1] as 'model' | 'server' | 'think' | 'api' | 'provider' | 'key' | 'effort' | 'vram'
      const value = (set[2] ?? '').trim()
      const takes = { model: 'name', server: 'url', api: 'generate|chat', think: 'on|off', provider: PROVIDER_ARGS.join('|'), key: 'key|none', effort: 'low|medium|high|xhigh|max|none', vram: 'GB|auto' }[key]
      if (!value) return fail(`usage: ask ${key} <${takes}>`)
      return setting(() => row(key, op.askSet(key, value)))
    }
    const intent = runIntent(rest)
    if (!intent) return fail('ask: name the skill the answer needs first, e.g. ask rust: how does car.grip work?', usage('ask'))
    if (!intent.script) return fail(usage('ask'))
    const a = op.ask(intent.skills, intent.script)
    // Said aloud as well (say auto on): the answer stays on screen as it streamed until the speech is over.
    const pending = Promise.resolve(a.result).then(
      async (r): Promise<Line[]> => (r.speech ? [...askLines(r), ...sayLines(await r.speech)] : askLines(r)),
      (e: unknown): Line[] => [err(`ask: ${message(e)}`)],
    )
    if (a.state !== 'Authorized') return { lines: [], pending }
    return { lines: [sys(`ask: Authorized: bound to ${a.bound.map(tetherText).join(' and ')}`)], pending, stream: { subscribe: (fn) => a.follow(fn) } }
  },

  // Raw, like ask: the skills the speech needs, a colon, then the text. Alone, it reports the local speech server;
  // `voice`, `model`, `server` and `auto` set it up; `stop` cuts off whatever is being said.
  say(args, b) {
    const op = operatorOf(b)
    if (!op.unlocked()) return locked('say', b)
    const rest = args[0] ?? ''
    if (!rest) return { lines: [], pending: Promise.resolve(op.sayStatus()).then(voiceLines, (e: unknown): Line[] => [err(`say: ${message(e)}`)]) }
    if (rest === 'stop') return { lines: [out(`say: ${op.sayStop()}`)] }
    const set = /^(voice|model|server|auto|provider|key)(?:\s+([\s\S]*))?$/.exec(rest)
    if (set) {
      const key = set[1] as 'voice' | 'model' | 'server' | 'auto' | 'provider' | 'key'
      const value = (set[2] ?? '').trim()
      if (!value) return fail(`usage: say ${key} <${key === 'server' ? 'url' : key === 'auto' ? 'on|off' : key === 'provider' ? 'local|elevenlabs' : key === 'key' ? 'key|none' : 'name'}>`)
      return { lines: [out(row(key, op.saySet(key, value)))] }
    }
    const intent = runIntent(rest)
    if (!intent) return fail('say: name the skill of whoever should say it first, e.g. say rust: over here', usage('say'))
    if (!intent.script) return fail(usage('say'))
    const r = op.say(intent.skills, intent.script)
    const pending = Promise.resolve(r.result).then(sayLines, (e: unknown): Line[] => [err(`say: ${message(e)}`)])
    return { lines: r.state === 'Authorized' ? [sys(`say: Authorized: said by ${tetherText(r.bound[0])}`)] : [], pending }
  },

  // Raw: `run`/`plan` keep the goal as typed (after an optional --agents N). The orchestrator decides each step through
  // the same gate as `ask`; the console shows each step's answer live, then the report, and `swarm audit` the chain.
  swarm(args, b) {
    const op = operatorOf(b)
    if (!op.unlocked()) return locked('swarm', b)
    const rest = (args[0] ?? '').trim()
    const sw = op.swarm
    if (!rest || rest === 'status') return { lines: swarmStatusLines(sw.status()) }
    if (rest === 'stop') return { lines: [out(`swarm: ${sw.stop()}`)] }
    if (rest === 'roles') {
      const width = Math.max(...sw.roles.map((r) => r.title.length)) + 2
      return { lines: [sys('The roles, in the order they are rallied; each step is answered by someone tethered to you with the skill:'), ...sw.roles.map((r) => out(`  ${r.title.padEnd(width)}${r.skill.padEnd(12)}${r.brief.split('. ')[1] ?? ''}`))] }
    }
    if (rest === 'guardrails') {
      const q = sw.quota
      return {
        lines: [
          sys('Every step passes these before a model is asked and after it answers; a failure ends the run and is written to the audit trail:'),
          ...INVARIANT_LINES.map(([name, law, text]) => out(`  ${name.padEnd(22)}${law.padEnd(12)}${text}`)),
          sys(`quota: ${q.agents} roles, ${q.steps} steps, a goal of ${q.goalChars} characters, a prompt of ${q.promptChars}, an answer of ${q.answerChars}, ${q.tokens} tokens a run`),
          sys('These are rules over text, settings and counts, applied the same way every time; they are not a proof about a model, and they never look inside one.'),
        ],
      }
    }
    const audit = /^audit(?:\s+(verify))?$/.exec(rest)
    if (audit) return { lines: auditLines(sw.audit(), sw.verify(), 'swarm: no audit entries yet (swarm run <goal> writes them)') }
    const m = /^(run|plan)(?:\s+--agents\s+(\S+))?(?:\s+([\s\S]*))?$/.exec(rest)
    if (!m) return fail(`swarm: unknown command '${rest.split(/\s+/)[0]}'`, usage('swarm'))
    const agents = m[2] === undefined ? undefined : Number(m[2])
    if (agents !== undefined && !Number.isInteger(agents)) return fail(`swarm: --agents takes a whole number, not '${m[2]}'`)
    const goal = (m[3] ?? '').trim()
    // A flag the pattern above did not take (`--agents` with no number, `--agents=2`, or after the goal) is a typo, not
    // part of the goal: a run on it would send every role a prompt about the flag.
    if (/(?:^|\s)--agents(?:[=\s]|$)/.test(goal)) return fail(`swarm: --agents takes a whole number and goes before the goal: swarm ${m[1]} --agents <1-5> <goal...>`)
    if (!goal) return fail(`usage: swarm ${m[1]} [--agents <1-5>] <goal...>`)
    if (m[1] === 'plan') {
      const plan = sw.plan(goal, agents)
      return { lines: [sys(`swarm plan: ${plan.agents} role${plan.agents === 1 ? '' : 's'} for "${plan.goal}"`), ...plan.steps.map((st) => { const r = sw.roles.find((x) => x.id === st.role)!; return out(`  ${st.id.padEnd(10)}${r.title.padEnd(22)}needs ${r.skill.padEnd(12)}${st.needs.length ? `after ${st.needs.join(', ')}` : 'first'}`) }), sys('swarm run runs it: each step is one gated prompt, answered by someone tethered to you with that skill.')] }
    }
    const run = sw.run(goal, agents)
    const pending = run.result.then(swarmReportLines, (e: unknown): Line[] => [err(`swarm: ${message(e)}`)])
    const stream: TextStream = {
      subscribe: (fn) => run.follow((ev) => {
        if (ev.kind === 'piece') fn(ev.piece)
        else if (ev.kind === 'step' && ev.step.state === 'answered') fn({ kind: 'text', text: '\n' })
      }),
    }
    const first = run.plan.steps[0]
    const role = sw.roles.find((r) => r.id === first.role)!
    return { lines: [sys(`swarm: ${run.plan.agents} role${run.plan.agents === 1 ? '' : 's'} for "${run.plan.goal}"; first the ${role.title} (${role.skill})`)], pending, stream }
  },

  // A city action an agent proposed at the end of an answer (acts.ts, one at a time): alone, what waits for the OK;
  // `ok` lets the tier run it once under the proposer's lease and prints how it ended, `no` refuses it (the proposer is
  // told next time); `log [verify]` prints the hash-chained trail of every proposal, decision and end, `list` the
  // catalogue. The reads work while locked (they change nothing); the two decisions do not. `y` and `n` alone stand for
  // `ok` and `no` while a proposal waits (run(), below).
  act(args, b) {
    if (args.length > 2 || (args.length === 2 && (args[0] !== 'log' || args[1] !== 'verify'))) return fail(usage('act'))
    const op = operatorOf(b)
    const acts = op.acts
    const a = args[0]
    if (a === undefined) {
      const p = acts.pending()
      if (!p) return { lines: [sys('act: nothing is waiting for your OK')] }
      return { lines: [out(`act ${p.seq}: waiting for your OK: ${p.who} proposes: ${p.sentence}${noteOf(p.note)}`), sys('  y allows it, n refuses it; it runs only while they stay tethered')] }
    }
    if (a === 'list') {
      // The offline bridge lists nothing (bridge.ts): the catalogue lives in the tier, so Track B says what the others say.
      const rows = acts.list()
      return rows.length ? { lines: rows.map(out) } : fail('act: engine not running')
    }
    if (a === 'log') return { lines: auditLines(acts.log(), acts.verify(), 'act: no entries yet (an ask that proposes an action writes them)') }
    if (a === 'gate') {
      return {
        lines: [
          sys('Every ask, every proposal and every run passes the twelve that are not a lane\'s, and every sub-agent lane\'s tick and effect passes Contained, GasWithin, MemoryWithin, RealmStanding and LaneCapable, before any state changes; the first failed check names its law in the refusal:'),
          ...GATE_LINES.map(([name, law, text]) => out(`  ${name.padEnd(18)}${law.padEnd(12)}${text}`)),
          sys('These are rules over what the host vouches, the endpoint, the words, the catalogue, the lock, the lease and the chain, and a lane\'s gas, arena and capability word, applied the same way every time; they are not a proof about a model.'),
        ],
      }
    }
    if (a !== 'ok' && a !== 'no') return fail(`act: unknown command '${a}'`, usage('act'))
    if (!op.unlocked()) return locked('act', b)
    if (a === 'no') {
      const p = acts.refuse('console')
      return { lines: [sys(`act ${p.seq}: refused: ${p.sentence} (agent ${p.agent} is told next time)`)] }
    }
    // Allowed: the tier nulls the proposal and runs it once under the proposer's lease; the end follows as `pending`.
    const { act, result } = acts.allow('console')
    const pending = Promise.resolve(result).then((end) => actEndLines(act, end), (e: unknown): Line[] => [err(`act: ${message(e)}`)])
    return { lines: [sys(`act ${act.seq}: allowed: ${act.sentence}`)], pending }
  },

  api(args, b) {
    if (args.length > 1) return fail(usage('api'))
    const docs = operatorOf(b).api()
    if (!args.length) {
      return {
        lines: [
          sys('Script API: run <skill>: <js> with sim.* in scope, bound to someone tethered who has the skill; await is allowed; console output is captured.'),
          sys('An expression prints its value; a script of statements prints what it returns.'),
          ...docs.map((d) => out(`  ${d.signature}`)),
          sys("'api <path>' explains one branch, e.g. api vehicles"),
        ],
      }
    }
    const want = args[0].replace(/^sim\./, '')
    const hits = docs.filter((d) => {
      const p = d.path.replace(/^sim\./, '')
      return p === want || p.startsWith(`${want}.`)
    })
    if (!hits.length) return fail(`api: no member '${args[0]}'`)
    return { lines: hits.flatMap((d) => [out(d.signature), out(`    ${d.summary}`)]) }
  },

  get(args, b) {
    if (args.length > 1) return fail(usage('get'))
    const op = operatorOf(b)
    if (!op.unlocked()) return locked('get', b)
    const prefix = args[0] ?? ''
    const rows = tableRows(op.tuning())
    if (!rows) return fail('get: the tuning tables did not read back as expected')
    const hits = rows.filter(([k]) => k.startsWith(prefix))
    if (!hits.length) return fail(`get: no key matches '${prefix}'`)
    const width = Math.max(...hits.map(([k]) => k.length)) + 2
    return { lines: hits.map(([k, v]) => out(`${k.padEnd(width)}${v}`)) }
  },

  set(args, b) {
    if (args.length !== 2) return fail(usage('set'))
    const op = operatorOf(b)
    if (!op.unlocked()) return locked('set', b)
    const m = /^(physics|shaders)\.(.+)$/.exec(args[0])
    if (!m) return fail(`set: the path must be physics.<key> or shaders.<key>, not '${args[0]}'`, usage('set'))
    const value = Number(args[1])
    if (args[1].trim() === '' || !Number.isFinite(value)) return fail(`set: the value must be a number, not '${args[1]}'`)
    const now = op.tune(m[1] as 'physics' | 'shaders', m[2], value)
    return { lines: [out(`${args[0]} = ${now}`)] }
  },

  harness(args, b) {
    const op = operatorOf(b)
    const a = args[0] ?? 'list'
    if (a === 'list') {
      if (args.length > 1) return fail(usage('harness'))
      const list = op.harnesses()
      const width = Math.max(0, ...list.map((h) => h.name.length)) + 2
      return { lines: [...list.map((h) => out(`  ${h.name.padEnd(width)}${h.summary}`)), sys("'harness run <name>' runs one (operator unlock first)")] }
    }
    if (a !== 'run') return fail(`harness: unknown command '${a}'`, usage('harness'))
    if (args.length !== 2) return fail(usage('harness'))
    if (!op.unlocked()) return locked('harness', b)
    const name = args[1]
    const known = op.harnesses().map((h) => h.name)
    if (!known.includes(name)) return fail(`harness: unknown '${name}'`, `harnesses: ${known.join(', ')}`)
    const pending = Promise.resolve(op.harness(name)).then(reportLines, (e: unknown): Line[] => [err(`harness: ${message(e)}`)])
    return { lines: [sys(`harness: running ${name}... (the avatar and one car may be moved; they are put back after)`)], pending }
  },

  // `status` reads at any time; `start` and `stop` are operator-gated. The file is local: the host's
  // save dialog (or a download at stop); the terminal never sees the bytes.
  record(args, b) {
    if (args.length > 2) return fail(usage('record'))
    const rec = recordOf(b)
    const a = args[0] ?? 'status'
    if (a === 'status') {
      if (args.length > 1) return fail(usage('record'))
      return { lines: [out(`record: ${formatRecording(rec.status())}`)] }
    }
    if (a === 'stop') {
      if (args.length > 1) return fail(usage('record'))
      if (!operatorOf(b).unlocked()) return locked('record', b)
      if (!rec.status().active) return { lines: [sys('record: not recording')] }
      const pending = Promise.resolve(rec.stop()).then(
        (where): Line[] => [out(`record: stopped: ${recordingParts(rec.status())}${where ? `  ${where}` : ''}`)],
        (e: unknown): Line[] => [err(`record: ${message(e)}`)],
      )
      return { lines: [sys('record: stopping (flushing the encoder)...')], pending }
    }
    if (a !== 'start') return fail(`record: unknown command '${a}'`, usage('record'))
    const source = args[1] ?? 'canvas'
    if (source !== 'canvas' && source !== 'camera') return fail(`record: unknown source '${source}'`, usage('record'))
    if (!operatorOf(b).unlocked()) return locked('record', b)
    const support = rec.supported()
    if (!support.ok) return fail(`record: ${support.reason}`)
    const st = rec.status()
    if (st.active) return fail(`record: already ${formatRecording(st)}`)
    // Called synchronously: the save dialog (and the camera prompt) need the Enter keydown's user activation.
    const pending = Promise.resolve(rec.start(source)).then(
      (codec): Line[] => [out(`record: recording ${source} as ${codec}`)],
      (e: unknown): Line[] => [err(`record: ${message(e)}`)],
    )
    return { lines: [sys(`record: choose where to save the .agv file${source === 'camera' ? ', then allow the camera' : ''}...`)], pending }
  },

  // `status` reads at any time; joining, leaving and dropping the kept token are the operator's. The room's address
  // and the token go to the host's client and nowhere else; the token is kept on this machine for the next join.
  net(args, b) {
    const n = netOf(b)
    const a = args[0] ?? 'status'
    if (a === 'status') return args.length > 1 ? fail(usage('net')) : { lines: netLines(n.status()) }
    if (a === 'leave' || a === 'forget') {
      if (args.length > 1) return fail(usage('net'))
      if (!operatorOf(b).unlocked()) return locked('net', b)
      return { lines: [out(`net: ${a === 'leave' ? n.leave() : n.forget()}`)] }
    }
    if (a !== 'join') return fail(`net: unknown command '${a}'`, usage('net'))
    if (args.length < 2 || args.length > 3) return fail(usage('net'))
    const url = args[1]
    if (!/^wss?:\/\/\S+$/.test(url)) return fail(`net: not a room address: '${url}' (ws or wss, on this machine only)`, usage('net'))
    if (!operatorOf(b).unlocked()) return locked('net', b)
    const pending = n.join(url, args[2]).then((t): Line[] => [out(`net: ${t}`)], (e: unknown): Line[] => [err(`net: ${message(e)}`)])
    return { lines: [sys(`net: joining ${url}...`)], pending }
  },

  // The robots (04_Connect_Hardware/robotLink.ts). The list, the demo, a mode, a setpoint, a disarm, a remove, the
  // relay's status or its off, the stations' list and a domain's table run at any time (the stops only ever stop
  // something; the rest only read); the relay, a body into the realm (spawn, cell, shape), a URDF read, arming,
  // calibrating and fitting are the operator's. The async ones report later, as `xr` does; a report of several lines
  // (fit, shape) is printed line by line.
  robot(args, b) {
    const r = robotOf(b)
    const a = args[0]
    if (a === undefined) {
      const rows = r.list()
      if (!rows.length) return { lines: [sys('robot: none (robot demo; robot urdf <url>; a HAL/1 robot on the bus; robot relay <ws url> <token>)')] }
      return { lines: [out(`  ${'ID'.padEnd(24)}${'DOOR'.padEnd(7)}${'MODE'.padEnd(8)}${'JOINTS'.padEnd(8)}NAME  STATE`), ...rows.map((x) => out(formatRobot(x)))] }
    }
    const n = args.length
    const later = (first: string, p: Promise<string>): CommandResult => ({
      lines: [sys(first)],
      pending: p.then((t): Line[] => t.split('\n').map((l, i) => out(i === 0 ? `robot: ${l}` : `  ${l}`)), (e: unknown): Line[] => [err(`robot: ${message(e)}`)]),
    })
    switch (a) {
      case 'cell': {
        if (n !== 1 && n !== 3) return fail(usage('robot'))
        const stations = b.roomStations?.()
        if (!stations) return fail('robot: this host keeps no rooms')
        if (n === 1) {
          if (!stations.length) return { lines: [sys('robot: no rooms on this map (the surveyed region has none)')] }
          const head = out(`  ${'KIND'.padEnd(18)}${'STATION'.padEnd(9)}${'X'.padEnd(9)}${'Z'.padEnd(9)}${'YAW'.padEnd(7)}CELL`)
          return { lines: [head, ...stations.map((s) => out(`  ${s.kind.padEnd(18)}${String(s.station).padEnd(9)}${s.x.toFixed(1).padEnd(9)}${s.z.toFixed(1).padEnd(9)}${s.yaw.toFixed(2).padEnd(7)}${r.cellKind(s.kind)}`))] }
        }
        if (!/^\d{1,4}$/.test(args[2])) return fail(`robot: not a station: '${args[2]}' (a whole number; robot cell lists them)`, usage('robot'))
        const station = Number(args[2])
        const st = stations.find((s) => s.kind === args[1] && s.station === station)
        if (!st) return fail(`robot: no station ${station} in a '${args[1]}' room (robot cell lists them)`)
        if (!operatorOf(b).unlocked()) return locked('robot', b)
        return { lines: [out(r.cell(args[1], station, { x: st.x, z: st.z, yaw: st.yaw }))] }
      }
      case 'shape': {
        if (n !== 2 && n !== 3) return fail(usage('robot'))
        if (n === 2) return { lines: r.shape(args[1]).split('\n').map(out) }
        if (args[2] !== 'off' && !/^\d{1,10}$/.test(args[2])) return fail(`robot: not a seed: '${args[2]}' (a whole number, or off)`, usage('robot'))
        if (!operatorOf(b).unlocked()) return locked('robot', b)
        return { lines: r.shape(args[1], args[2] === 'off' ? 'off' : Number(args[2])).split('\n').map(out) }
      }
      case 'fit': {
        if (n !== 3) return fail(usage('robot'))
        if (!operatorOf(b).unlocked()) return locked('robot', b)
        return later(`robot: fitting ${args[2]} of ${args[1]} (a hold, one small step, two models)...`, r.fit(args[1], args[2]))
      }
      case 'relay': {
        if (n === 1) return { lines: [out(r.relayStatus())] }
        if (args[1] === 'off') return n === 2 ? { lines: [out(r.relayOff())] } : fail(usage('robot'))
        if (n !== 3) return fail(usage('robot'))
        const url = args[1]
        if (!/^wss?:\/\/\S+$/.test(url)) return fail(`robot: not a relay address: '${url}' (ws or wss, on this machine only)`, usage('robot'))
        if (!operatorOf(b).unlocked()) return locked('robot', b)
        return later(`robot: joining ${url}...`, r.relay(url, args[2]))
      }
      case 'spawn': {
        if (n !== 2 && n !== 4) return fail(usage('robot'))
        const x = n === 4 ? Number(args[2]) : undefined, z = n === 4 ? Number(args[3]) : undefined
        if (n === 4 && (!Number.isFinite(x) || !Number.isFinite(z))) return fail('robot: x and z must be numbers', usage('robot'))
        if (!operatorOf(b).unlocked()) return locked('robot', b)
        return { lines: [out(r.spawn(args[1], x, z))] }
      }
      case 'urdf': {
        if (n !== 2 && n !== 3) return fail(usage('robot'))
        if (!/^https?:\/\/\S+$/.test(args[1])) return fail(`robot: not a URL: '${args[1]}' (http or https, on this machine only)`, usage('robot'))
        if (!operatorOf(b).unlocked()) return locked('robot', b)
        return later(`robot: reading ${args[1]}...`, r.urdf(args[1], args[2]))
      }
      case 'demo': return n <= 2 ? { lines: [out(r.demo(args[1]))] } : fail(usage('robot'))
      case 'mode': return n === 3 ? { lines: [out(r.mode(args[1], args[2]))] } : fail(usage('robot'))
      case 'set': {
        if (n !== 4) return fail(usage('robot'))
        const q = Number(args[3])
        if (!Number.isFinite(q)) return fail(`robot: not a number: '${args[3]}'`, usage('robot'))
        return { lines: [out(r.set(args[1], args[2], q))] }
      }
      case 'arm': {
        if (n !== 2) return fail(usage('robot'))
        if (!operatorOf(b).unlocked()) return locked('robot', b)
        return later(`robot: arming ${args[1]}...`, r.arm(args[1]))
      }
      case 'disarm': return n === 2 ? { lines: [out(r.disarm(args[1]))] } : fail(usage('robot'))
      case 'calibrate': {
        if (n !== 3) return fail(usage('robot'))
        if (!operatorOf(b).unlocked()) return locked('robot', b)
        return later(`robot: calibrating ${args[2]} of ${args[1]} (a hold, then one small step)...`, r.calibrate(args[1], args[2]))
      }
      case 'remove': return n === 2 ? { lines: [out(r.remove(args[1]))] } : fail(usage('robot'))
      default: return fail(`robot: unknown command '${a}'`, usage('robot'))
    }
  },

  sim: bare('sim', (b) => {
    const s = b.stats(), r = s.rapier, a = s.agents, k = s.kernel
    const op = b.operator
    return {
      lines: [
        out(row('clock', b.clock())),
        out(row('quality', formatQuality(s.quality))),
        out(row('frame', `${fixed(s.fps, 1)} fps  ${fixed(s.frameMs, 2)} ms  p95 ${fixed(s.p95Ms, 2)} ms  p99 ${fixed(s.p99Ms, 2)} ms`)),
        ...cameraRows(s).map(out),
        out(row('agents', `drawn ${count(a.drawnNear + a.drawnFar)} of ${count(a.population)}  waiting ${count(a.waiting)}  crossing ${count(a.crossing)}${a.working === undefined ? '' : `  at work ${count(a.working)}`}`)),
        out(row('vehicles', count(s.vehicles))),
        out(row('rapier3d', `step ${fixed(r.stepMs, 3)} ms  bodies ${count(r.bodies)}  colliders ${count(r.colliders)}  ccd ${count(r.ccd)}`)),
        out(row('kernel', `law1 ${count(k.law1)}  law2 ${count(k.law2)}  law3 ${count(k.law3)}  flips ${count(k.sensorFlips)}  shielded ${k.shielded ? 'yes' : 'no'}`)),
        out(row('operator', op?.unlocked() ? 'unlocked' : "locked (type 'operator unlock')")),
      ],
    }
  }),
}

function dispatch(name: Name, args: string[], bridge: TerminalBridge, history: readonly string[], line: string, session: ReplSession | null): CommandResult {
  let r: CommandResult
  try {
    r = HANDLERS[name](args, bridge, history, line, session)
  } catch (e) {
    return fail(`${name}: ${message(e)}`)
  }
  return earned(name, args, bridge, watched(name, line, r, bridge, session))
}

/** The lesson's lines after a line it was waiting for (lessons.ts lessonAfter), before any check the line earned; a `tutorial` line, a live view, a clear and a result that settles later are left as they are. */
function watched(name: Name, line: string, r: CommandResult, b: TerminalBridge, session: ReplSession | null): CommandResult {
  const run = session?.lesson
  if (!run?.active || name === 'tutorial' || r.pending || r.live || r.clear) return r
  finishedOf(b, session)
  const after = lessonAfter(run, line, r.lines)
  if (after.finished !== null) keepFinished(b, run)
  return after.lines.length ? { ...r, lines: [...r.lines, ...after.lines] } : r
}

/** The finished marks in the host's store (none without one, or when it refuses). */
function storedFinished(b: TerminalBridge): Set<number> {
  try { return finishedFrom(b.lessons?.load() ?? null) } catch { return new Set() }
}

/**
 * The lessons finished: this console's marks merged with the store's, read again each time (a tab beside this one, or
 * the store arriving after a console opened before the city was up, is never missed), or straight from the store
 * without a session.
 */
function finishedOf(b: TerminalBridge, session: ReplSession | null): ReadonlySet<number> {
  if (!session) return storedFinished(b)
  const run = (session.lesson ??= newLessonRun())
  const mine = (run.finished ??= new Set())
  for (const n of storedFinished(b)) mine.add(n)
  return mine
}

/** The finished marks handed to the host's store, merged with what it holds now; a store that refuses keeps them for this visit only. */
function keepFinished(b: TerminalBridge, run: LessonRun): void {
  if (!b.lessons) return
  const all = storedFinished(b)
  for (const n of run.finished ?? []) all.add(n)
  run.finished = all
  try { b.lessons.save(finishedText(all)) } catch { /* kept for this visit */ }
}

/** Whether a proposed city action waits for the OK; false on a bridge without the tier (so `y` stays an unknown word there). */
function actWaiting(b: TerminalBridge): boolean {
  try {
    return operatorOf(b).acts.pending() !== null
  } catch {
    return false
  }
}

/**
 * Parses and runs one line (or several, joined by newlines, for a script). Pure apart from what the
 * bridge does; never throws (a failing bridge call becomes an error line). `history` is the lines
 * entered before this one, oldest first. `session` is the console's R0 machine (`r0` lines run on it, so
 * definitions persist); without one, each `r0` line runs on a fresh machine.
 */
export function run(input: string, bridge: TerminalBridge, history: readonly string[], session: ReplSession | null = null): CommandResult {
  const os = session?.os ?? null
  if (os) {
    os.bridge = bridge
    os.history = history
    // The line as the history will keep it (Terminal.submit stores the same), for `history` run by the shell. A
    // program's input never enters the history, so the line whose command reads it stays the one listed.
    const capturing = os.system.capturing
    if (!os.system.feeding) {
      // An empty line (one that ends a continuation, say) leaves the line the history holds as it was; a line of blanks
      // typed while the shell reads the rest of a command is stored by the console, so it is the one listed.
      const kept = redactForHistory(capturing ? input : input.trim(), !capturing && runsWhole(input))
      if (kept !== '') os.typed = kept
    }
    // Something already running reads the terminal (a program's input, the rest of a command the shell is reading):
    // the line is its, whatever it says. The rest of a command belongs to the line a lesson waits on, if one does.
    if (os.system.capturing) {
      if (!os.system.feeding) os.continueLine(input)
      return shellLine(os, input, null)
    }
  }
  // `y` and `n` alone are `act ok` and `act no` while a proposal waits; otherwise the console knows no such word (they
  // are in no table, so help, completion and the locked sweep never see them).
  const alias = /^\s*([yn])\s*$/i.exec(input)
  if (alias && actWaiting(bridge)) return dispatch('act', [alias[1].toLowerCase() === 'y' ? 'ok' : 'no'], bridge, history, input.trim(), session)
  const head = /^\s*(\S+)/.exec(input)
  if (head && runsWhole(input)) {
    const rest = input.slice(head.index + head[0].length).trim()
    return dispatch(head[1] as Name, rest ? [rest] : [], bridge, history, input.trim(), session)
  }
  // With the operating layer, a line goes to its shell unless it is one of the console's own commands typed alone,
  // which runs here exactly as it always has (`echo` is the shell's: it expands what it is given). A line that starts
  // with a console command and holds an operator (a pipe, a redirection, a list) is the shell's too, and the shell
  // runs the console command inside it.
  if (os && head && !(head[1] !== 'echo' && Object.hasOwn(HANDLERS, head[1]) && !hasOperator(input))) return shellLine(os, input, bridge, session)
  const words = savedLookLine(input) ?? tokenize(input)
  if (!words) return fail('ash: syntax error: unterminated quoted string')
  if (!words.length) return { lines: [] }
  const [name, ...args] = words
  if (!Object.hasOwn(HANDLERS, name)) return fail(`ash: ${name}: not found`)
  return dispatch(name as Name, args, bridge, history, input.trim(), session)
}

/**
 * Hands a typed line to the operating layer's shell, gives it a moment, and answers with the first of what it
 * printed (the rest, and what arrives later, waits in `os.next()` for a host that follows the layer). With `earn`
 * (a line typed at the prompt, not a program's input), a running lesson judges the line once the shell is back at its
 * prompt with every typed line read: now, or when it gets there (OsSession.whenDone), after everything the line printed,
 * as long as the lesson still waits on the same try then. A line typed while an earlier one still runs waits in the
 * terminal behind it, and what shows next is the earlier line's, so neither of them is judged. And a line that finished
 * now without an error and combined programs earns the check a shell line earns (progress.ts), once, after everything
 * the line printed and the lesson's words; the console commands it ran earn none of their own.
 */
function shellLine(os: OsSession, input: string, earn: TerminalBridge | null, session: ReplSession | null = null): CommandResult {
  // Whether an earlier line is still going: this one then waits behind it (a program's input, earn null, is its own).
  const behind = earn !== null && os.lineGoing
  if (!os.system.type(input)) return fail('ash: too many lines are waiting to be read: wait for the running command, or press Ctrl+C')
  if (earn) os.lineTyped()
  os.pump(LINE_MS, true)
  const r = os.next() ?? { lines: [] }
  // Finished: the shell is back at its prompt and has read every typed line (a job left in the background aside).
  const done = os.system.settled
  let said: Line[] = []
  const lesson = earn && !behind && session?.lesson?.active ? session.lesson : null
  if (earn && lesson) {
    // The try the line was typed for: if the lesson moved on by the time the line ends (tutorial next, stop or <n>), the
    // line answers nothing.
    const asked = lesson.active === null ? null : { ...lesson.active }
    const judge = (printed: readonly Line[], line: string): Line[] => {
      if (lesson.active?.lesson !== asked?.lesson || lesson.active?.at !== asked?.at) return []
      finishedOf(earn, session)
      const after = lessonAfter(lesson, line, printed)
      if (after.finished !== null) keepFinished(earn, lesson)
      return after.lines
    }
    if (done) said = judge([...r.lines, ...os.queued()], input)
    else os.whenDone(input, r.lines, judge)
  }
  let check: Line[] = []
  const p = earn?.progress
  // The check needs what the line printed to hold no error.
  if (p && done && os.clean(r)) {
    try { check = p.command('sh', [input]).map(out) } catch { /* a progression that throws costs the line nothing */ }
  }
  const after = [...said, ...check]
  if (!after.length) return r
  if (os.busy) {
    os.tell(after)
    return r
  }
  return { ...r, lines: [...r.lines, ...after] }
}

/**
 * Where a console command may start inside a line, since the shell runs one anywhere a command goes
 * (`true && ask key <key>`): at the line's start, after `;`, `|`, `&`, `(`, a line end or a backquote, or after a word
 * such as `then` or `do`, with any blanks between. `echo ask key x` holds no command there and is kept as typed. The
 * blanks after the start are spaces, tabs and a byte order mark (the layer's decoder drops one at a line's start, so the
 * shell runs what follows it): a run of line ends is covered from its last line end (itself a start), and a start that
 * could run over line ends would be tried from every one of them, which takes time that grows with the square of the
 * run's length.
 */
const COMMAND_START = String.raw`((?:^|[;&|(\n\x60]|(?:^|\s)(?:if|then|elif|else|do|while|until|!|\{)\s)[ \t\uFEFF]*)`

/** The forms that carry a secret, each as (where the command starts, what is kept), the secret and the rest after it. */
const SECRET_FORMS: readonly RegExp[] = [
  String.raw`(ring0\s+unlock\s+--elite\s+)\S[\s\S]*$`,
  String.raw`(ring0\s+elite\s+set\s+)\S[\s\S]*$`,
  String.raw`((?:ask|say)\s+key\s+)\S[\s\S]*$`,
  String.raw`(ask\s+connect\s+\S+\s+)(?!https?:\/\/[^\s@]*(?:\s|$))\S[\s\S]*$`,
  String.raw`(ask\s+connect\s+\S+\s+\S+\s+)\S[\s\S]*$`,
  String.raw`(net\s+join\s+\S+\s+)\S[\s\S]*$`,
].map((form, i) => new RegExp(COMMAND_START + form, i === 3 ? 'i' : ''))

/**
 * A line as the console's history keeps it: a key given to `ask key`, `say key` or `ask connect`, a token given to
 * `net join`, and the elite tier's passphrase given to `ring0 unlock --elite` or `ring0 elite set`, are replaced by
 * dots with everything after them on the line, at the line's start and wherever else in it the shell would start a
 * command (after `;`, `|`, `&&`, `then` ...), so `history` and the Up arrow never show a secret typed earlier. After
 * `ask connect <provider>` only a leading http(s) address is kept; anything else there (a key typed where the url goes)
 * is dotted with everything after it. With `whole` (a line the console takes whole: runsWhole, and nothing was waiting
 * for more input), only a secret at the line's start is dotted, since nothing later in such a line runs as a command of
 * its own. Every other line is kept as typed. A command the shell reaches in a way this cannot see (a quoted name,
 * `sh -c '...'`) is dotted afterwards from the secret it was given (OsSession.takeSecrets, scrubSecrets).
 */
export function redactForHistory(line: string, whole = false): string {
  let kept = line
    .replace(/^(\s*ring0\s+unlock\s+--elite\s+)\S[\s\S]*$/, '$1••••')
    .replace(/^(\s*ring0\s+elite\s+set\s+)\S[\s\S]*$/, '$1••••')
    .replace(/^(\s*(?:ask|say)\s+key\s+)\S[\s\S]*$/, '$1••••')
    .replace(/^(\s*ask\s+connect\s+\S+\s+)(?!https?:\/\/[^\s@]*(?:\s|$))\S[\s\S]*$/i, '$1••••')
    .replace(/^(\s*ask\s+connect\s+\S+\s+\S+\s+)\S[\s\S]*$/, '$1••••')
    .replace(/^(\s*net\s+join\s+\S+\s+)\S[\s\S]*$/, '$1••••')
  if (whole) return kept
  // The same forms where the shell runs a command later in the line (a form already dotted stays as it is).
  for (const form of SECRET_FORMS) kept = kept.replace(form, '$1$2••••')
  return kept
}

/**
 * Whether `run` hands the line to the console whole, as one argument of its first word, when nothing is waiting for
 * more input: true exactly when that word is one of the commands that take the rest of their line (ask, say, run,
 * noir ...). Nothing after the first word of such a line runs as a command of its own.
 */
export function runsWhole(line: string): boolean {
  const head = /^\s*(\S+)/.exec(line)
  return head !== null && RAW.has(head[1])
}

/** What a secret, and everything after it in its entry, becomes in the history. */
const DOTS = '••••'

/** Whether a UTF-16 unit is one the shell takes out of a word (a quote or the backslash). */
const quoting = (c: number): boolean => c === 0x27 || c === 0x22 || c === 0x5c

/** Whether a UTF-16 unit is a blank, as `\s` counts one (the shell joins words with one space). */
const blank = (c: number): boolean => c <= 32
  ? c === 32 || (c >= 9 && c <= 13)
  : c >= 0xa0 && (c === 0xa0 || c === 0x1680 || (c >= 0x2000 && c <= 0x200a) || c === 0x2028 || c === 0x2029 || c === 0x202f || c === 0x205f || c === 0x3000 || c === 0xfeff)

/**
 * `text` with each run of blanks as one space and, when `loose`, read as the shell reads it: quotes and backslashes
 * taken out, and a backslash before a line end taken out with that line end (the shell joins the two lines). With it,
 * where each character kept stood in `text`. One pass over the UTF-16 units, with no string made per character (the
 * history can hold 200 entries of 8,192 characters).
 */
function squeezed(text: string, loose: boolean): { readonly text: string; readonly stood: Int32Array } {
  const stood = new Int32Array(text.length)
  const codes = new Uint16Array(text.length)
  let n = 0
  let wasBlank = false
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i)
    if (loose) {
      if (c === 0x5c && text.charCodeAt(i + 1) === 0x0a) { i++; continue }
      if (quoting(c)) continue
    }
    const isBlank = blank(c)
    if (isBlank && wasBlank) continue
    wasBlank = isBlank
    stood[n] = i
    codes[n++] = isBlank ? 32 : c
  }
  let kept = ''
  for (let at = 0; at < n; at += 8192) kept += String.fromCharCode(...codes.subarray(at, Math.min(n, at + 8192)))
  return { text: kept, stood: stood.subarray(0, n) }
}

/**
 * Dots secrets in the history, in place. Each entry is kept up to the first place any of `secrets` starts in it, and
 * that place and everything after it become dots; an entry a secret runs into from the one before (a key continued
 * over two lines) is dotted whole. A secret is found as written, with any run of blanks for one (a command that takes
 * the rest of its line is handed its words joined by one space), and as the shell read it, with quotes and backslashes
 * left out of both and a backslash before a line end joining the lines; the earliest place either way is where it
 * starts. The entries are searched as one text, a line end between each, so a secret typed over several of them is
 * found. An empty secret is passed over. For a secret the shell handed a console command (OsSession.takeSecrets) in a
 * form redactForHistory could not see in the typed line. A secret the shell built from parts (`sk-$(...)`, `${P}`) is
 * in no entry as such, and no entry is dotted for it.
 */
export function scrubSecrets(history: string[], secrets: readonly string[]): void {
  const wanted = [...new Set(secrets.map((s) => s.split(/\s+/).filter((w) => w !== '').join(' ')))].filter((s) => s !== '')
  if (wanted.length === 0 || history.length === 0) return
  const text = history.join('\n')
  /** Where each entry starts in `text`. */
  const from: number[] = []
  for (let i = 0, at = 0; i < history.length; at += history[i].length + 1, i++) from.push(at)
  const entryAt = (at: number): number => {
    let lo = 0
    let hi = from.length - 1
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1
      if (from[mid] <= at) lo = mid
      else hi = mid - 1
    }
    return lo
  }
  const cut = new Array<number>(history.length).fill(-1)
  const whole = new Array<boolean>(history.length).fill(false)
  /** The secrets the shell read over a line end it kept (a quote left open over Enter): each may run on into the next entry. */
  const lined = new Set(secrets.filter((s) => s.includes('\n')).map((s) => s.split(/\s+/).filter((w) => w !== '').join(' ')))
  /** Whether an entry ends in an odd run of backslashes, so the shell read the next line on as part of it. */
  const continues = (entry: string): boolean => {
    let n = 0
    while (n < entry.length && entry.charCodeAt(entry.length - 1 - n) === 0x5c) n++
    return n % 2 === 1
  }
  /**
   * Marks every place `secret` stands in `read` (a squeezed `text`): where it starts is cut, an entry it runs into
   * dotted. It runs from one entry into the next only where the shell read on (over a line that ends in a backslash, or
   * over a line end the secret itself holds: `over`); read as the shell read it (`loose`), a place counts only where a
   * quote or a backslash was taken out in it or beside it, since anywhere else it is no copy of the secret, or one the
   * reading as written found already.
   */
  const mark = (read: { readonly text: string; readonly stood: Int32Array }, secret: string, loose: boolean, over: boolean): void => {
    if (secret === '') return
    next: for (let at = read.text.indexOf(secret); at >= 0; at = read.text.indexOf(secret, at + 1)) {
      const start = read.stood[at]
      const end = read.stood[at + secret.length - 1] + 1
      const k = entryAt(start)
      for (let j = k + 1; j < from.length && from[j] < end; j++) if (!over && !continues(history[j - 1])) continue next
      if (loose) {
        const lo = at > 0 ? read.stood[at - 1] + 1 : 0
        const hi = at + secret.length < read.stood.length ? read.stood[at + secret.length] : text.length
        let took = false
        if (hi - lo !== secret.length) for (let i = lo; i < hi && !took; i++) took = quoting(text.charCodeAt(i))
        if (!took) continue
      }
      const inEntry = start - from[k]
      if (cut[k] < 0 || inEntry < cut[k]) cut[k] = inEntry
      for (let j = k + 1; j < from.length && from[j] < end; j++) whole[j] = true
    }
  }
  const asWritten = squeezed(text, false)
  for (const secret of wanted) mark(asWritten, secret, false, lined.has(secret))
  if (/['"\\]/.test(text)) {
    const asRead = squeezed(text, true)
    for (const secret of wanted) mark(asRead, squeezed(secret, true).text.trim(), true, lined.has(secret))
  }
  for (let i = 0; i < history.length; i++) {
    if (whole[i]) history[i] = DOTS
    else if (cut[i] >= 0) history[i] = `${history[i].slice(0, cut[i])}${DOTS}`
  }
}

/**
 * Tab completion over the whole line: returns every full line that completes what is typed, sorted ('h' → hal,
 * harness, help, history; 'hal pair ' → the three buses). The words are looked up as far as they open a list, and the
 * rest of the line is one option begun, since an option may be several words ('look mole left ' → its three places on
 * the left). Empty when nothing matches.
 */
export function complete(prefix: string): string[] {
  const words = prefix.trimStart().split(/[ \t]+/)
  let opens = words.length - 1
  while (opens > 0 && !Object.hasOwn(ARGS, words.slice(0, opens).join(' '))) opens--
  if (opens === 0 && words.length > 1) return []
  const options = opens === 0 ? NAMES : ARGS[words.slice(0, opens).join(' ')]
  const typed = words.slice(opens).join(' ')
  // The words that open the list, as they are on the line, blanks and all.
  const head = new RegExp(String.raw`^\s*(?:[^ \t]+[ \t]+){${opens}}`).exec(prefix)?.[0] ?? ''
  return options.filter((o) => o.startsWith(typed)).map((o) => head + o)
}

/**
 * What the console prints of each completion when there are several: the line from its last blank on, so what is typed
 * already is not said again ('look mole left ' → cheek, cheekbone, upper lip). A completion that rewrote the line (a
 * quoted file name, given back escaped) is cut at its own last blank.
 */
export function completionNames(line: string, options: readonly string[]): string[] {
  const typed = line.slice(0, line.lastIndexOf(' ') + 1)
  return options.map((o) => o.slice(o.startsWith(typed) ? typed.length : o.lastIndexOf(' ') + 1))
}

/** The words after which a command name is expected, so Tab offers programs there, not files. */
const COMMAND_AFTER: ReadonlySet<string> = new Set(['|', '||', '&&', ';', '&', '!', '{', '(', 'if', 'then', 'elif', 'else', 'while', 'until', 'do'])

/** What ends a word for the shell outside quotes: a blank, or the first character of an operator. */
const WORD_ENDS = ' \t\n|&;()<>'

/** Characters the shell reads as something other than themselves outside quotes. */
const SHELL_SPECIAL = /[\s|&;<>()$`\\"'*?[\]{}#~!=]/g

/**
 * A name as it must be typed for the shell to read it back as one word that names exactly it: each special character
 * after a backslash; a name with a control character in single quotes (a backslash before a line end joins two lines).
 */
function shellWord(name: string): string {
  for (let i = 0; i < name.length; i++) {
    const code = name.charCodeAt(i)
    if (code < 32 || code === 127) return `'${name.replace(/'/g, "'\\''")}'`
  }
  return name.replace(SHELL_SPECIAL, (c) => `\\${c}`)
}

/**
 * The last word of a line as the shell would read it: where it starts, what it says with its quotes and backslashes
 * taken out, whether it held a quote, and whether a command goes there (first on the line, or after an operator or a
 * word such as `do`). A blank or an operator inside quotes or after a backslash is part of the word.
 */
function lastWord(line: string): { start: number; text: string; quoted: boolean; command: boolean } {
  let prev: string | null = null
  let start = -1
  let text = ''
  let quoted = false
  let quote = ''
  for (let i = 0; i < line.length; i++) {
    const c = line[i]
    if (quote !== '') {
      if (c === quote) quote = ''
      else if (c === '\\' && quote === '"' && i + 1 < line.length && '$`"\\'.includes(line[i + 1])) text += line[++i]
      else text += c
      continue
    }
    if (WORD_ENDS.includes(c)) {
      if (start >= 0) prev = line.slice(start, i)
      start = -1
      text = ''
      quoted = false
      if (c !== ' ' && c !== '\t' && c !== '\n') {
        // `||`, `&&` and `>>` are one operator each.
        const two = line[i + 1] === c && (c === '|' || c === '&' || c === '>')
        prev = two ? c + c : c
        if (two) i++
      }
      continue
    }
    if (start < 0) start = i
    if (c === '\\') {
      if (i + 1 < line.length) text += line[++i]
    } else if (c === "'" || c === '"') {
      quote = c
      quoted = true
    } else text += c
  }
  return { start: start < 0 ? line.length : start, text, quoted, command: prev === null || COMMAND_AFTER.has(prev) }
}

/**
 * Tab completion with the operating layer: where a command is expected, the console's commands, the shell's own and
 * every program along its path; elsewhere the console's own candidates for that command, and when it has none, the
 * files the word could name (a directory ends in `/`). A name is given back as the shell must read it: a blank, an
 * operator or a quote in it is escaped, so the completed line names that one file and runs nothing else. Without the
 * layer it is `complete`.
 */
export function completeLine(prefix: string, session: ReplSession | null = null): string[] {
  const os = session?.os ?? null
  if (!os) return complete(prefix)
  const word = lastWord(prefix)
  const head = prefix.slice(0, word.start)
  if (word.command && !word.text.includes('/')) {
    const names = new Set<string>()
    for (const n of [...NAMES, ...BUILTIN_NAMES, ...os.system.commands(word.text)]) if (n.startsWith(word.text) && /^[a-z]/.test(n)) names.add(n)
    return [...names].sort().map((o) => head + shellWord(o))
  }
  const own = complete(prefix)
  // Nothing a look takes is a file.
  if (own.length || /^\s*look\s/.test(prefix)) return own
  // The directory part stays as typed (so `~/` is still the home directory); a word begun in quotes is given back
  // escaped instead. What the file system adds is escaped, a directory's slash after it.
  const cut = word.text.lastIndexOf('/') + 1
  const raw = prefix.slice(word.start)
  const typed = word.text.slice(0, cut)
  const kept = !word.quoted ? raw.slice(0, raw.lastIndexOf('/') + 1) : typed.startsWith('~/') ? `~/${shellWord(typed.slice(2))}` : shellWord(typed)
  return os.system.complete(word.text).map((o) => {
    const name = o.slice(cut)
    return name.endsWith('/') ? `${head}${kept}${shellWord(name.slice(0, -1))}/` : `${head}${kept}${shellWord(name)}`
  })
}

/** Longest string every word starts with. */
export function commonPrefix(words: readonly string[]): string {
  if (!words.length) return ''
  let p = words[0]
  for (const w of words) while (!w.startsWith(p)) p = p.slice(0, -1)
  return p
}

/**
 * The console toggle: the key left of 1 (Backquote) or a typed ` or ~. Plain Ctrl and Meta chords are
 * left to the browser; Ctrl+Alt is AltGr on Windows layouts, where ~ often lives. It opens the console from anywhere
 * but a text field of the page; once the console is open, `closesOpenConsole` says which of these close it.
 */
export function isToggleKey(e: { code: string; key: string; ctrlKey: boolean; altKey: boolean; metaKey: boolean }): boolean {
  if (e.metaKey || (e.ctrlKey && !e.altKey)) return false
  return e.code === 'Backquote' || e.key === '`' || e.key === '~'
}

/**
 * What the key left of 1 types, alone, on the boards where it closes the open console: ` (US, UK, Korean, Greek), ^
 * (German, or a dead key there and on US-International), ² (French, Belgian), § (Swiss, Swedish, Finnish), ½ (Danish).
 * None of them begins a command line. Where that key types anything else (Hungarian 0, Russian ё, Italian \, Spanish
 * º, Norwegian |, a Japanese board's input-method key) it is always that layout's character.
 */
const CLOSES_FROM_THE_KEY = new Set(['`', '^', 'Dead', '²', '§', '½'])

/**
 * Whether a toggle key (`isToggleKey`) closes the open console rather than going into its line as a character. It
 * closes it only from an empty line, pressed alone (no Shift, Alt, Ctrl, Meta or AltGr: Linux and ChromeOS report
 * AltGr as AltGraph alone), and only as one of CLOSES_FROM_THE_KEY: Shift makes it ~ on a US board, AltGr makes ~ on
 * many others, and once the line holds anything its ~, ^ or ` is the line's own, as in `cd ~` or `noir 6 ^ 3`. Esc
 * closes the console from any line.
 */
export function closesOpenConsole(e: { code: string; key: string; shiftKey: boolean; ctrlKey: boolean; altKey: boolean; metaKey: boolean; getModifierState?(key: string): boolean }, line: string): boolean {
  if (line !== '' || e.shiftKey || e.altKey || e.ctrlKey || e.metaKey || e.getModifierState?.('AltGraph') === true) return false
  return e.code === 'Backquote' ? CLOSES_FROM_THE_KEY.has(e.key) : e.key === '`'
}

/**
 * The prompt of every line after the first in a multi-line entry: '…' right-aligned under the prompt's
 * last character, the same width as the prompt, so the hidden textarea and its visual mirror stay
 * column-aligned on every line.
 */
export function continuationPrompt(prompt: string): string {
  return prompt.length < 2 ? '… ' : `${'…'.padStart(prompt.length - 1)} `
}

/**
 * Up recalls history only from the first line of the buffer and Down only from the last; anywhere else
 * the arrows move the caret between the lines of a script.
 */
export function recallsHistory(key: 'ArrowUp' | 'ArrowDown', value: string, caret: number): boolean {
  return key === 'ArrowUp' ? !value.slice(0, caret).includes('\n') : !value.slice(caret).includes('\n')
}

/** Message of the day, printed once when the console first mounts; on Track B (?boot=tty) it says no city was built. */
export function motd(brand: TerminalBridge['brand']): Line[] {
  const tty = brand.track === 'tty'
  return [
    sys(`${brand.name} ${brand.version} Ring-0 console`),
    ...(tty ? [sys("Track B: this console alone; no 3D engine was built (?boot=tty). Type 'boot gui' for the city.")] : []),
    sys(tty ? "Sloane can answer here too, through a model on this machine or in this app: type 'operator unlock', then ask and your words." : "Observe and tune; 'operator unlock' opens the scripted tier (the laws stay in force)."),
    sys(tty ? "Type 'help' for commands; 'r0' is the console's own stack machine." : "Type 'help' for commands. Esc closes."),
    sys(''),
  ]
}
