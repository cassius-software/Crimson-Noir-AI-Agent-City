// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It wires the causal stages into one frame on the page: input (keyboard, mouse,
 * touch, gamepad, HAL peripherals) → controls sent to the physics realm → the first-person head → the crowd's
 * cull for this camera → solar cycle → post-processed render → spatial audio, while the quality governor keeps
 * the frame inside its budget. In cinema mode (the default) drawing is decoupled from that loop: every animation
 * frame still polls input, sends its step request, drives the haptics, poses the head and feeds the audio, but only
 * the frames the 24 fps pacer presents (cinema.ts) cull, light and render, through the 180° shutter, the ND and the
 * film response (postfx.ts). The simulation itself (Rapier, the fleet and its Ring-0 Bouncer, the avatar, the
 * Sanctuary, the Ring-0 audit, and the GPU pedestrians with their First-Law hazard sensing on a device of their
 * own) runs in a dedicated worker (physics.worker.ts): this file only sends it controls and commands, and draws
 * the plain numbers it sends back — the cars' poses and the pedestrians' render frames. It exposes a SIPOC X
 * snapshot for the HUD, the only bridge the Ring-0 terminal may use, and the narrow host recruitment uses (the
 * operator's position, the states, two commands, a sound cue). The operator's ping (08_Swarm/ping.ts) is resolved
 * here from the head's look ray against the page's own copies (never the realm) and kept on a board the HUD
 * draws; a walk ping is handed to the host's recruiter (onRally) as a plain request the physics realm re-validates.
 * A person's look (03_Spawn_Agents/look.ts) is a word per agent in the crowd's page-only storage attribute: setLook
 * writes it the way the dissolve amounts are written, and nothing of it reaches the physics realm either.
 * Local split screen (?players=2..4; viewports.ts, seats.ts, controls.ts): every player is a head of their own on a
 * camera of their own, an avatar of their own in the physics realm (SimInit.spawns, StepRequest.players, the realm's
 * avatars and drivings), a seat at the input's table, a viewport of the one canvas and a soundscape of their own in
 * head space over one shared audio context; view 0 is player 1's and is this engine's own camera, head and soundscape,
 * so with one player nothing of this changes. The post chain, the ghost view, the passage pulse, the dissolve scans,
 * the ping, the captions, the haptics and the HUD stay player 1's, and the post chain is off while the screen is split.
 * A network session (10_Network, opt-in) reaches the engine only through the NetHost seam: App hands in the page's
 * client the way it hands in the mind, the engine holds no network code, and each frame it offers the client player
 * 1's desired velocity and heading and reads back the room's poses, drawn as pose-only ghosts (netView.ts) that are
 * never bodies in the physics realm; the room's chat and pings become captions, a peer's voice a placed voice.
 * The progression stays the host's too: player 1's own deeds (a car boarded with the door key; the clock, ghost and
 * rain keys) are handed to App through onDeed, and a check App reports back is cued by checkCue as a head-locked chime
 * and, with haptics on, a short tap on the pad or the phone. The engine imports no keeper and keeps no record.
 * So is the homes' furnishing: App hands in its record and what is owned (setFurnishings); the engine draws it
 * (homeView.ts), sends the realm only solids that changed, never in a network room, and poses the draft camera.
 * App.tsx owns the requestAnimationFrame loop and calls frame(). Beside that loop, a PerformanceObserver on the
 * browser's `longtask` entries (longTasks.ts) writes one silent console line per main-thread stall over 50 ms,
 * with the heap and the live worker count, so a micro-stutter leaves evidence; where the API is missing it is a no-op.
 * What breaks if it is removed? Nothing runs; every module is inert without this orchestration.
 */
import { Frustum, Matrix4, Quaternion, Vector3, type PerspectiveCamera, type RenderPipeline, type UniformNode, type Vector4 } from 'three/webgpu'
import { BRAND } from '../brand.ts'
import { GRAPHICS_RESET, gpuPaused, noteGpuLoss, recentGpuLosses } from './bootFailure.ts'
import { watchLongTasks } from './longTasks.ts'
import { buildWorld, createRenderer, FULL_WORLD, gpuBufferOf, LIGHT_TUNE_RANGE, LITE_WORLD, ndStopsFor, releaseGpu, WebGPUUnavailableError, type Gpu, type LightTuning, type PropAmounts, type World } from '../01_Initialize_World/world.ts'
import { CITY, CITY_SIZE, districtName, type Box } from '../01_Initialize_World/city.ts'
import { RegionPlaces, SURFACE, hollowLots, layoutOf, regionPhysics, regionStart } from '../01_Initialize_World/region/regionWorld.ts'
import { regionPlacement } from '../01_Initialize_World/region/placement.ts'
import { doorDir, doorFront, drawRooms, insideRoom, stationTable, toLocal, toWorld, WORKPLACE_KINDS, workplaceTable, workplaces, type Workplace } from '../01_Initialize_World/interiors.ts'
import type { RainShelter } from '../01_Initialize_World/rainField.ts'
import { craftBoxesOf, regionTransit, windowNetwork } from '../01_Initialize_World/region/transit.ts'
import { drawShops, orbitEye, shopAt, shops as cityShops, SHOP, SHOP_ORBIT, type Shop } from '../01_Initialize_World/storefronts.ts'
import { cityHomes, DEED_BASE, drawHomes, homeAt, type Home } from '../01_Initialize_World/properties.ts'
import { deedOf, inMask, ROOM_COUNT, skyRoom } from '../02_Define_The_Rules/homeGrid.ts'
import { cellAt, cellsNear, SHAPE_IDS } from '../02_Define_The_Rules/homeLayout.ts'
import { freshHomes, HOME_COUNT, type HomeRecord } from '../05_Observe_Environment/homeStore.ts'
import { mapStreetGrid, streetCapacity, streetGridOf, type StreetGrid } from '../01_Initialize_World/region/streets.ts'
import { tallestBuilding, type RegionPack } from '../01_Initialize_World/region/pack.ts'
import { LANDMARK } from '../01_Initialize_World/lakefront.ts'
import { METRO } from '../01_Initialize_World/lakefrontPack.ts'
import { formatClock, sunAt, type SunState } from '../01_Initialize_World/solar.ts'
import { SIGNAL, signalFor, TRAFFIC, walkAllowed } from '../02_Define_The_Rules/civic.ts'
import { LAWS } from '../02_Define_The_Rules/laws.ts'
import { CRIT_SUCCESS, SUCCESS } from '../02_Define_The_Rules/degrees.ts'
import type { OperatorSkill } from '../02_Define_The_Rules/progression.ts'
import { airgapInstalled } from '../02_Define_The_Rules/airgap.ts'
import { kernelPanic } from '../02_Define_The_Rules/ring0Panic.ts'
import { CrowdView, FIGURE_QUADS } from '../03_Spawn_Agents/crowd.ts'
import { heelRiseOf, heightScale, LOOK_NONE, LOOK_WORDS, packGenome, packLook, unpackGenome, validateLook, type Look } from '../03_Spawn_Agents/look.ts'
import type { ConciergeOut } from './onboarding/speaker.ts'
import { CONCIERGE_NAME as CONCIERGE_LABEL } from './onboarding/script.ts'
import { kernelSourcesKey, packFrustumPlanes, PLAYER_INDEX, type CrowdStats, type CullSettings } from '../03_Spawn_Agents/crowdCompute.ts'
import { KERNEL_WORDS, type CrowdKernel } from '../03_Spawn_Agents/crowdSensor.ts'
import { heldNone, kernelLostFailure, kernelNoneFailure, KernelWatch, pageKernelStore } from '../03_Spawn_Agents/crowdKernelMemory.ts'
import { LOSS_GRACE_MS, lossOf, processGone, type DeviceLoss } from '../01_Initialize_World/gpuPipelines.ts'
import { CrowdCull } from '../03_Spawn_Agents/crowdCull.ts'
import { ACTIVITY } from '../03_Spawn_Agents/skills.ts'
import { TalkGaze, withinTalk } from '../03_Spawn_Agents/talkGaze.ts'
import { AGENTS_RANGE } from '../03_Spawn_Agents/crowdSensor.ts'
import { PULSE, pulseLevel, type HalOutputs } from '../04_Connect_Hardware/hal.ts'
import { Input, TriggerFeedback } from '../04_Connect_Hardware/input.ts'
import { PAD_UI } from '../04_Connect_Hardware/gamepad.ts'
import { KEYBOARD_SEAT, type Seat } from '../04_Connect_Hardware/seats.ts'
import { FrameClock, type GlyphFamily, type KernelStats, type NetReport, type NetState, type SeatView, type SipocSnapshot, type Toast } from '../05_Observe_Environment/telemetry.ts'
import { MemorySink, Recorder, fileSink, markdownFor, type RecorderSink, type RecorderSource } from '../05_Observe_Environment/recorder.ts'
import { TopicBus, UNS, childLines, publishSnapshot, topicLines } from '../05_Observe_Environment/namespace.ts'
import type { NoirTables } from './terminal/noirscript/index.ts'
import type { AgentTelemetry } from '../05_Observe_Environment/agv.ts'
import {
  Governor, MSAA, aoCandidate, classifyHardware, defaultCars, defaultLanes, knobsOf, laneCeiling, liteCrowd, liteJoinHint, msaaCandidate, peakCandidate, profileDevice,
  readDeviceHints, tierRange,
  type DeviceHints, type DeviceProfile, type HardwareClass, type QualityKnobs,
} from '../05_Observe_Environment/governor.ts'
import { CAR_TUNE_RANGE, chassisBox, clampTuning, kindOf, type CarTuning, type VehicleKind } from './car.ts'
import { itemById } from './storeCatalog.ts'
import { floorRefusal, furnishEye, homeInstances, homePlaced, homeSeats, homeSolids, roomName, staffFigures, type Draft, type FloorWhere, type HomeSeat, type StaffPost } from './homeView.ts'
import { FleetView } from './fleetView.ts'
import { BuiltCars } from './builtCar.ts'
import type { Build } from './carBuild.ts'
import { EMPTY_GARAGE, type Garage } from '../05_Observe_Environment/garageStore.ts'
import { CraftView } from './craftView.ts'
import { buildTrackNetwork } from '../06_Make_Decisions/tracks.ts'
import { RigView } from './rigView.ts'
import { NetView, type RemotePose } from './netView.ts'
import { STAFF_VIEW, StaffView } from './staffView.ts'
import { HeadRig, aimRay, carriedYaw, eyeHeightFor, yawFacing, type AimRay } from './head.ts'
import type { XrSessionMode } from '../04_Connect_Hardware/web-hardware.d.ts'
import { XR_MENU_EDGE, XR_STEP_OUT_SPEED, XrMapper, type XrWords } from '../04_Connect_Hardware/xrInput.ts'
import { xrSystemOf } from '../04_Connect_Hardware/xrSystem.ts'
import { composerFor, XrPresence, type XrHost, type XrRendererLike } from './xrSession.ts'
import { footScale, type XrComfort } from './xrComfort.ts'
import { menuPanel, XrView, type XrViewFrame } from './xrView.ts'
import { captionText as wornCaption } from './xrPlate.ts'
import { XrWearer, type WearerFacts, type WearerQuestion, type WearerReading } from './xrWearer.ts'
import { SimClient } from './simClient.ts'
import { RobotBridge, type BridgeMode } from '../04_Connect_Hardware/robotLink.ts'
import { applyWalk, requestWalk, type ScriptedWalk } from './scriptedWalk.ts'
import {
  doorOf, ENTER_RANGE, failureCode, footWish, MODES, PERSON, POSE, RIG_SLOTS, RUN, WALK, type CarBodyState, type DriveControls, type Door, type FootControls, type PlayerControls,
  type SimCommand, type StepState,
} from './simProtocol.ts'
import { CONTROL_KEYS, readControls, restControls } from './controls.ts'
import { clampPlayers, originBottomLeft, splitScreen, type Rect } from './viewports.ts'
import { buildPost, type AmbientOcclusion, type CinemaPost, type VisionUniform } from './postfx.ts'
import { visionMatrix, visionWord, type Vision } from './access.ts'
import { createGhost, type GhostView } from './ghost.ts'
import { CONTACT, ContactPulse, HIDDEN_Y, PoleIndex, carGap, carsWithin, peopleWithin, peopleWithinBox, personGap, personGapToBox, touching } from './contact.ts'
import { DISSOLVE, DissolveSet, carsOverlapping, copyDirty, poleSlot, type DissolveBuffer } from './dissolve.ts'
import { CINEMA, FramePacer, SHUTTER_SECONDS, exposureFor, type CameraMark } from './cinema.ts'
import { updateVolumetrics, type Volumetrics } from './volumetrics.ts'
import { FrameRate, withCloudFallback } from '../09_Cognition/cloudFallback.ts'
import { withScriptedFallback } from '../09_Cognition/scripted.ts'
import { describeSurroundings, paintWord, ShortTermMemory, type AgentContext } from '../08_Swarm/shortTerm.ts'
import { PersonReadings } from '../09_Cognition/personFeatures.ts'
import { operatorBridge, type Awareness, type Diary, type Mind, type SimControls, type SkillGate, type SpeechClip, type SpeechOut, type Utterance, type Voice, type EliteVault } from './operator.ts'
import type { CityKnobs } from '../06_Make_Decisions/actions.ts'
import { applyQuality, refitPixelRatio, type QualityTargets } from './quality.ts'
import { CAPTION_REFRESH, SPEECH, Soundscape, VOICE, sharedAudioContext, wallsBetween, type AudioFrame, type PeerVoice } from './audio.ts'
import type { SoundGrade } from './speakers.ts'
import { bounces, boxGrid, roomAt, shadowOf, type BoxGrid, type Room } from './acoustics.ts'
import { CaptionTrack, captionText } from './captions.ts'
import { ring0Stats, type HardwareReport, type TerminalBridge } from './terminal/bridge.ts'
import { familyOf, modeGlyph, padWords, type glyph } from './glyphs.ts'
import { OFF_SCREEN, screenPoint, type ScreenPoint } from './screenPoint.ts'
import { PING_KINDS, PING_WORDS, PingBoard, pickPing, pingLine, rallyPlan, type Ping, type Pick, type PingKind, type RallyRequest } from '../08_Swarm/ping.ts'
import { blankScan, CHEST_AT, HEAD_AT, LABEL_ABOVE, nearestPeople, TALK_JUMP, TALK_POOL, TALK_WALL_CHECKS, talkScore, type TalkEye } from '../08_Swarm/talkLink.ts'
import type { TalkHost, TalkScan } from './talk.ts'

/** POSE.mode of a parked car (simProtocol.ts MODES): nobody at its wheel, the kind of car a player may take. */
const PARKED = MODES.indexOf('parked')
/** Past this a car is given no voice (audio.ts assignVoices), so the buildings between are not looked for, m. */
const EARSHOT = VOICE.maxDistance * VOICE.release

/**
 * Where Engine.create has got to, for the boot veil's 'Still starting' line (bootFailure.ts BOOT_STAGE): a player who
 * has waited, and a bug report, can tell a slow shader compile on a phone from a boot that stopped.
 */
export type BootStage = 'gpu' | 'world' | 'physics' | 'shaders' | 'frame'

export interface EngineOptions {
  /** Pedestrians to simulate; absent: as many as the device profile allows (governor.ts defaultAgents). */
  agents?: number
  /** AI cars (?cars, 0–48); absent: the device profile decides (governor.ts defaultCars: 36, or 12 on a lite profile). */
  cars?: number
  pixelRatio: number
  seed: number
  /** Starting local solar time, hours. */
  startHour: number
  /** Real minutes per simulated day. */
  dayMinutes: number
  /** Caps: `false` keeps shadows / post-processing off at every quality tier. */
  shadows: boolean
  post: boolean
  /**
   * ?rigs=capsules: a fallen pedestrian's figure is hidden and the realm's rig drawn as grey capsules in its place
   * (rigView.ts), the physics bare; absent, the figure itself wears the rig (crowd.ts rigPoses).
   */
  rigCapsules?: boolean
  profile: boolean
  /** A fixed quality tier (-1 Lite … 4 Ultra, 5 Peak), or 'auto' for the governor. */
  quality: number | 'auto'
  /** Frame-rate target; 0 = estimate from the display (held within 60–90). */
  targetFps: number
  /** Start with spatial audio enabled (it still waits for a user gesture). */
  audio: boolean
  /**
   * 'stereo' (?speakers=2): play through two channels even where the output has six (audio.ts setSpeakers). Absent,
   * an output with six channels is driven as six speakers and every other output as two. Read once, at boot.
   */
  speakers?: 'stereo'
  /**
   * The output is a small speaker, a phone's or a tablet's own (speakers.ts smallSpeaker; ?speaker=small or
   * ?speaker=full says so outright): its lows come off and the rest is lifted (audio.ts LEVEL.small). Read once, at boot.
   */
  smallSpeaker?: boolean
  /**
   * The city's sound asks the browser for the steady kind of output, the one a video's sound takes (speakers.ts
   * outputKind: Android's default; ?output=steady or ?output=quick, or the choice the sound check kept).
   */
  steadyOutput?: boolean
  /**
   * How much of itself the city sounds with from the start (speakers.ts soundGrade: Android's 'light', 'full'
   * everywhere else; ?sound=full, ?sound=light or ?sound=least). It makes itself lighter if the device loses sound.
   */
  soundGrade?: SoundGrade
  /**
   * Closed captions of every spatial sound (captions.ts; default on, ?captions=0 off): each sound's start, change and
   * stop as a HUD line with its bearing and distance, speech with its words. setCaptions() turns them at run time.
   */
  captions?: boolean
  /**
   * Haptics (default on, ?haptics=0 off): the pad's rumble and the throttle trigger's snap, for the guardrails and for
   * a check's cue (checkCue), and a phone's vibration for that cue. Off, nothing vibrates; the triggers' resistance is
   * force, not vibration, and stays, and so does the lightbar. setHaptics() turns it at run time.
   */
  haptics?: boolean
  /** ?debug: the physics worker also accepts fault-injection commands (the harness's). Fixed at boot; off in production. */
  debug?: boolean
  /**
   * The AI fleet on the fixed track network (default on; ?tracks=0 turns it off): cars seated in headway slots on the
   * right-turn rings of 06_Make_Decisions/tracks.ts. Off, they take the random street-hopping routes.
   */
  tracks?: boolean
  /**
   * The cinema camera (default on; ?cinema=0 turns it off): 24 presented frames per second through a 180° shutter,
   * a variable ND and the film response. Off, every animation frame is drawn and tone-mapped with ACES.
   */
  cinema?: boolean
  /**
   * The ragdoll balance machine (default on; ?ragdoll=0 turns it off): pedestrians within 25 m of the operator may be
   * promoted to a physical body in the realm by a shove, a kerb trip or a slip; their own figure wears the rig here
   * (crowd.ts rigPoses; on ?rigs=capsules the rig is drawn bare in the figure's place, rigView.ts). Never a vehicle's
   * doing. Never in a region.
   */
  ragdoll?: boolean
  /**
   * A surveyed region to walk instead of the procedural city (the pilot build). Its streets have no traffic or crowd
   * yet: the fleet is empty and the GPU crowd, still simulated on the procedural grid far from the region, is not drawn.
   */
  region?: RegionPack | null
  /**
   * Local players on this one canvas, 1 (default) to 4 (?players; viewports.ts PLAYERS_RANGE): each a viewport, a
   * head, an avatar in the physics realm, a seat for a gamepad (seats.ts) and a soundscape of their own. More than
   * one turns the post chain off (it is player 1's alone); the HUD stays player 1's.
   */
  players?: number
  /**
   * The lite profile (?lite=1 on, ?lite=0 off; absent: the device profile decides, governor.ts profileDevice): start at
   * Lite with the automatic range Lite..Minimal, and boot the lighter city (Engine.create).
   */
  lite?: boolean
  /**
   * The Peak candidacy (?peak=1 on, ?peak=0 off; absent: the device profile decides, governor.ts peakCandidate): whether
   * three writes GPU timestamps and, where it then does, whether the governor's automatic range reaches Peak.
   */
  peak?: boolean
  /**
   * The first crowd kernel asked of the worker's GPU (?kernel=full|narrow|lite, 03_Spawn_Agents/crowdSensor.ts
   * CROWD_KERNELS); absent: what the page remembers of this GPU (crowdKernelMemory.ts), else the full one. The page
   * sets it itself for the one restart after a kernel took the GPU down.
   */
  kernel?: CrowdKernel
  /**
   * The scene's multisampling (?msaa=1 on, ?msaa=0 off; absent: the device profile decides, governor.ts msaaCandidate):
   * whether the post chain's scene pass draws 4 samples a pixel (split screen: the renderer's own frame), decided at boot.
   */
  msaa?: boolean
  /**
   * The post chain's ambient occlusion (?ao=0 leaves it out; absent or ?ao=1: built on any desktop, governor.ts
   * aoCandidate), decided at boot. Built, it runs on the tiers with aoTaps (Ultra, Peak) and is skipped on the rest.
   */
  ao?: boolean
}

/**
 * The options as the engine runs them: the crowd's and the fleet's sizes decided, the player count clamped, where the
 * page runs, and whether the device profile is lite.
 */
export type EngineConfig = EngineOptions & {
  agents: number; cars: number; players: number; host: 'browser' | 'native'; lite: boolean
  /** The fleet's size came from the device profile (no ?cars): a lite page's join explains a timeout by it. */
  carsDefaulted: boolean
}

/**
 * Guardrail haptics (rumble 0..1, sent through the HAL bus, which picks WebHID or the Gamepad API and never
 * awaits the device): a steady low hum while the L2 limiter withholds throttle, and a short strong thump on
 * the rising edge of a First-Law hold or a full manual brake (both decided in the physics realm).
 */
const HAPTICS = { limiter: 0.2, pulse: 1, pulseMs: 180, hold: 0.6 } as const
/** The answer to a headset asked for: its safety notice is read first (enterXr). */
const NOTICE_FIRST = 'waiting: read the safety notice on the page, then press Start'
/**
 * The lightbar's words (brand/tokens.json): crimson at rest, amber while the limiter leans on the wheels (caution,
 * the swarm's second role), white for the thump (the First Law taking the car, or a full brake).
 */
const LIGHTBAR = { rest: 0xe8203a, limited: 0xd89a2a, thump: 0xffffff } as const
/**
 * How soon after player 1 pressed the door key a car they sat down in counts as their own boarding, ms. The realm
 * answers within a few steps; a seat taken later than this, or one no key press asked for (a room's correction, a
 * script's interact()), earns nothing.
 */
const DOOR_DEED_MS = 1500
/**
 * The Garage's camera (Engine.garageEye): the distances it tries from the car's centre, farthest first, each times the
 * body's length scale (it stands at the farthest with no wall between it and the car, and at the nearest when none is
 * clear); `keep`, the distance it holds from the car all the same, by rising as a wall brings it in (beside a wall it
 * looks down over the roof, and never from a bumper's length at the nose); how fast it eases back out, 1/s; the
 * heights it may be turned to above the car's centre, and the one it starts at, m (over the heads of the people who
 * walk past a parked car, so a passer-by between the eye and the car never fills the picture); its own turn, rad/s, which waits
 * `rest` seconds after the operator turned it by hand; the speed under which a car counts as stopped for the
 * card, m/s; and `fit`: the least half picture, across the room the card leaves, at one metre (the tangent of half
 * the view across, times the room's share of the screen) under which the camera stands farther out, so a car's
 * length still fits a phone held upright, and the most it stands out by.
 */
const GARAGE_ORBIT = Object.freeze({ radii: Object.freeze([6.4, 5.4, 4.6, 3.9, 3.3, 2.6, 1.9, 1.2]), keep: 5, ease: 2.5, lift: Object.freeze([0.25, 3.4]), start: 1.9, rate: 0.16, rest: 4, stopped: 0.6, fit: Object.freeze([0.4125, 1.7]) })
/** How high the Garage's camera stands above its car's centre at `radius` (already times `reach`), turned to `lift`. */
const garageLift = (lift: number, radius: number, reach: number): number => Math.max(lift, Math.sqrt(Math.max(0, (GARAGE_ORBIT.keep * reach) ** 2 - radius * radius)))
/**
 * How long a boot whose own GPU device was lost waits for the physics worker to say whether its device went too, ms
 * (Engine.create): a driver reset takes the two a moment apart, and the worker's word names the crowd kernel it was
 * building. Paid only on a loss that is not the browser's GPU process going, which says it all at once.
 */
const WORKER_WORD_MS = 1000
/** Longest simulated time one step request carries when the worker fell behind, s. */
const MAX_STEP_DT = 0.1
/** How often the pedestrians' positions are copied out of the crowd frames for SimControls.crowd.positions, ms. */
const CROWD_COPY_MS = 250
/** The u32 of one agent's record in CrowdView.figure (FIGURE_QUADS quads), and where its rig slot word sits in it. */
const FIGURE_STRIDE = FIGURE_QUADS * 4
const RIG_SLOT_WORD = 3
/**
 * Split screen: how far apart players 1..3 spawn along the sidewalk beside player 0, m, and each player's audio pools
 * (audio.ts Design B: smaller car-voice and murmur pools per head keep the panner count near forty for four players).
 */
const SPLIT = { spawnGap: 1.5, voices: 3, beds: 2 } as const
/**
 * Whether three's WebGPU canvas viewport is measured from the bottom-left corner (viewports.ts originBottomLeft). The
 * WebGPU backend hands setViewport/setScissor straight to the pass, whose origin is the top-left corner: no flip.
 */
const ORIGIN_FLIP = false
/**
 * The network session (NetHost): the name a player joins under before the Concierge has one, and how long a peer's
 * voice is kept after its player's pose stops arriving (a voice may arrive before the first snapshot that names them).
 */
const NET = { defaultName: 'Visitor', voiceGraceS: 5 } as const
/** No remote players: the one empty list netFrame holds between sessions. */
const NO_PEERS: readonly RemotePose[] = Object.freeze([])
/** A lite boot's street furniture as the physics realm gets it: none (the page keeps its own lists). */
const NO_FURNITURE = Object.freeze({ lamps: [], trees: [], signals: [] })

/**
 * One local player's view: their head (HeadRig) on a camera of their own, its frustum pack for the crowd cull, the
 * viewport it draws into, the car heading the head is carried by, the controls the realm gets for them, and their
 * soundscape with its frame. View 0 is player 1's and wraps the engine's own camera, rig, frame and soundscape.
 */
interface PlayerView {
  readonly seat: Seat
  readonly camera: PerspectiveCamera
  readonly rig: HeadRig
  readonly frustum: Frustum
  readonly projScreen: Matrix4
  readonly planes: Float32Array
  /** The camera's position for the cull, copied without allocating. */
  readonly eye: { x: number; y: number; z: number }
  /** In logical pixels, y down from the canvas's top edge (resize); the full canvas with one player. */
  rect: Rect
  /** The driven car's heading last frame, so the head turns with the car. */
  carHeading: number
  readonly foot: FootControls
  readonly drive: DriveControls
  readonly sound: AudioFrame
  readonly audio: Soundscape
  /** The 2 m cell this head was last found in (its room). */
  listenerCell: number
}

/** One soundscape's frame, mutated in place every tick; car slots keep fleet order (voice hysteresis is by index). */
function audioFrameOf(cars: number): AudioFrame {
  const list = []
  for (let i = 0; i < cars; i++) list.push({ x: 0, z: 0, heading: 0, speed: 0, player: false })
  return {
    dt: 0,
    listener: { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 },
    cars: list,
    crowd: { near: 0, waiting: 0, crossing: 0 },
    daylight: 1,
    walk: { ew: false, ns: false },
    intersection: { x: 0, z: 0 },
    interior: false,
    speaker: { x: Number.NaN, z: Number.NaN, walls: 0 },
  }
}

const ordinal = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`
/** What a ping landed on, for its caption: 'a spot', 'person 12', 'car 3', 'pole 7'. */
const pingWhat = (p: Ping): string => (p.pick === 'point' ? 'a spot' : `${p.pick} ${p.index}`)
/** The first walk's marker stands this high over its place, metres: over a car's roof and a doorway's lintel, where its chip reads. */
const BEACON_Y = 2.4
/** The city's street address of a point, in the snapshot's own words: '9th Ave & 12th St'. */
const cityAddress = (x: number, z: number): string => `${ordinal(Math.round(x / CITY.pitch) + 1)} Ave & ${ordinal(Math.round(z / CITY.pitch) + 1)} St`
/** The eight compass words, clockwise from north (the engine's north is −z, its east +x, as the minimap draws them). */
const COMPASS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'] as const
/** How far and which way (x, z) lies from (fromX, fromZ), in words: '330 m west', or 'here' within 15 m. */
function wayTo(fromX: number, fromZ: number, x: number, z: number): string {
  const dx = x - fromX, dz = z - fromZ, d = Math.hypot(dx, dz)
  if (!(d >= 15)) return 'here'
  const i = ((Math.round(Math.atan2(dx, -dz) / (Math.PI / 4)) % 8) + 8) % 8
  return `${Math.round(d / 10) * 10} m ${COMPASS[i]}`
}

/**
 * A home as the page knows it (01_Initialize_World/properties.ts Home): its deed's name (the catalogue's, line 224 + its
 * property index), its street address (the city's grid at the doorway, or a region's own street names there), and its
 * arrival: the spot on the sidewalk lane in front of the doorway where Go home puts the avatar (interiors.ts doorFront).
 */
export type PageHome = Home & { name: string; address: string; arrival: { x: number; z: number } }

/** `h` with its name, address and arrival, the sidewalk lane `lane` metres off the street's centre line. */
function pageHome(h: Home, address: string, lane: number): PageHome {
  return { ...h, name: itemById(DEED_BASE + h.home)?.name ?? h.kind, address, arrival: doorFront(h, lane) }
}

/** How far above a home's floor pickCell meets the ray from the draft camera, m: just over the floor finish's top. */
const PICK_FLOOR = 0.05
/** How far past a person's radius someone standing in a home keeps a new piece off them (blockedCells), m. */
const STAND_CLEAR = 0.05
/** Where the ride puts the avatar, u in the room frame (v 0): a sky floor's arrival's centre going up, and the hall's apron going down, m. */
const RIDE = Object.freeze({ up: 6.224, down: 10.892 })
/** Every deed's bit (one per home) and every furniture line's bit (one per line), for the masks setFurnishings takes. */
const DEED_BITS = (1 << HOME_COUNT) - 1
const LINE_BITS = (1 << SHAPE_IDS.length) - 1

/** A furnishing draft as the engine keeps it: a copy, so a card that changes its own object later changes nothing here. */
const draftCopy = (d: Draft): Draft => ({ home: d.home, cursor: { c: d.cursor.c, r: d.cursor.r }, piece: d.piece && { ...d.piece }, ok: d.ok, view: d.view })
/** Whether two drafts would draw and pose the same (the same home, cursor, piece in hand, verdict and side). */
function sameDraft(a: Draft | null, b: Draft | null): boolean {
  if (a === null || b === null) return a === b
  const p = a.piece, q = b.piece
  const piece = p === null || q === null ? p === q : p.id === q.id && p.c === q.c && p.r === q.r && p.rot === q.rot
  return piece && a.home === b.home && a.cursor.c === b.cursor.c && a.cursor.r === b.cursor.r && a.ok === b.ok && a.view === b.view
}

/** One prop's dissolve amounts to the world's list (dirty range only), the meshes drawing that range marked for three's upload, then cleaned. */
function flushProp(b: DissolveBuffer, amounts: PropAmounts): void {
  if (!b.dirty) return
  copyDirty(b, amounts.array)
  amounts.mark(b.dirtyStart, b.dirtyEnd)
  b.clean()
}

/** The 2 m cell of a point as one number (NaN for a point that is not finite), for the room caches. */
const cellOf = (x: number, z: number): number => (Number.isFinite(x + z) ? Math.floor(x / 2) * 1e6 + Math.floor(z / 2) : Number.NaN)


/** Quality state shared by create() and the running engine: what is applied, and where it lands. */
interface QualityRig {
  governor: Governor
  targets: QualityTargets
  applied: QualityKnobs
  /** URL caps (?shadows=0, ?post=0) folded into every tier. */
  mask: (k: QualityKnobs) => QualityKnobs
  live: { post: boolean; volumetrics: boolean; ao: number; cull: CullSettings; crowd: CrowdCull | null }
}

/** The ?debug harness's view of the physics realm: the mirrored state and the command queue, nothing more. */
/**
 * What recruitment (08_Swarm/recruitment.ts) may use of the engine, and nothing more: where the operator's head
 * is, the states the physics realm sends (to read the pedestrians' positions and the answers), a way to send the
 * two recruitment commands, and the soundscape's cue. No body, car, pedestrian buffer or other command is reachable.
 */
export interface RecruitHost {
  /** Pedestrians in each render frame (the first is the player's own body). */
  readonly agents: number
  /** The operator's head position on foot (head.ts), or null while driving or halted. */
  operator(): { x: number; z: number } | null
  /** Queues a recruitment command for the physics realm; any other command is dropped here. */
  send(cmd: Extract<SimCommand, { c: 'recruit' | 'dismiss' | 'rally' }>): void
  /** Calls `fn` with each state the physics realm sends (its render frame still attached); returns the unsubscribe. */
  onState(fn: (s: StepState) => void): () => void
  /** The soundscape's recruitment cue at (x, z); false when it cannot sound. */
  cue(x: number, z: number): boolean
}

/** A remote player as the engine reads it from the client and the view draws it (10_Network's RemotePlayer's shape, without the import). */
export type NetPeer = RemotePose

/** A door player 1 took (10_Network/replication.ts Door's shape; simProtocol.ts doorOf reads it from a step). */
export type NetDoor = Door

/**
 * One step of the physics realm as the network client reports it (10_Network/netClient.ts Move's shape, without the
 * import): the door player 1 took first, if any, then what the room replays for each substep (on foot the walking
 * velocity the request asked for, clamped as the realm clamps it; at the wheel the command the car ran), the substeps
 * the realm ran, the facing, where the realm then had player 1 (the capsule, or the chassis at the wheel), and the
 * correction the realm had applied.
 */
export interface NetMove {
  mode: 'foot' | 'drive'
  x: number
  z: number
  wheels?: { throttle: number; brake: number; steer: number; handbrake: boolean }
  n: number
  heading: number
  at: { x: number; y: number; z: number }
  door?: NetDoor
  fix: number
  /** The newest drift shift the realm had applied (NetHost.drift's epoch). */
  shift: number
}

/**
 * What the engine may use of the page's network client (10_Network/netClient.ts), handed in by App (setNet) the way
 * the mind is: the engine holds no network code and never opens a socket. The room is authoritative and this page's
 * physics realm is the prediction: each new realm state while `status` is 'joined' is reported as one move (player 1's
 * step, paired with the request that ran it), and the room's correction, when a new one arrives, is applied as a
 * teleport to the truth (a drift on foot as a shift of the live body); the room's poses are read for the draw. It never
 * sends a chat line or a ping of its own, and nothing it reads goes to the physics realm but that teleport and shift.
 */
export interface NetHost {
  readonly status: NetState
  /** This page's id in the room (0 until welcomed). */
  readonly id: number
  /** Why the session closed, once it did. */
  readonly reason: string | null
  /** Corrections the room made this session (the welcome's spawn not counted), and the newest one's reason. */
  readonly corrections: number
  readonly corrected: string | null
  /** Starts a session in `world` (the room refuses another), or says why it did not. */
  connect(url: string, token: string, name: string, world: string): string | null
  /**
   * One realm step: 'sent' or 'held' (coalesced into the next input), 'idle' (nothing to say), 'stale' (run before the
   * newest correction was applied: the room would drop it unread) or 'refused' (not a step the room could read).
   */
  move(m: NetMove): 'sent' | 'held' | 'idle' | 'stale' | 'refused'
  /** The newest correction (the truth to snap to and its number; at the wheel the car's state too; `drift` for a kept input the page is only put back after), or null before the welcome. */
  correction(): { fix: number; x: number; y: number; z: number; car?: { index: number; state: CarBodyState }; drift?: true } | null
  /** A drift the room kept on foot, taken once: the live body is carried by it (a 'shift'), nothing rewound; null when none. */
  drift(): { epoch: number; x: number; y: number; z: number } | null
  /** Every other player's pose, carried forward to `now` (ms). */
  poses(now?: number): readonly NetPeer[]
  /** Inputs the room has not yet applied. */
  pending(): readonly unknown[]
  leave(): void
  /** A peer's voice as a MediaStream, when one arrives; returns the unsubscribe. */
  onVoice(cb: (id: number, stream: MediaStream) => void): () => void
}

/**
 * The network session as the console drives it (`net join|leave|status` over the terminal bridge, App adds the kept
 * token): join resolves with the status line once the room has welcomed this page and rejects with why it did not
 * (a refused address, no client, the room's refusal or the socket's end); leave returns what it did; status is plain
 * data (telemetry.ts NetReport).
 */
export interface NetControls {
  join(url: string, token: string): Promise<string>
  leave(): string
  status(): NetReport
}

export interface DebugSim {
  state(): StepState
  send(cmd: SimCommand, first?: boolean): void
  /** Resolves with the next state the worker sends. */
  next(): Promise<StepState>
}

/** The city's one named landmark, in the engine's frame: the tallest tower, which the generated metropolis makes The Spire. */
export interface Landmark { readonly name: string; readonly x: number; readonly z: number; readonly height: number }

/** The landmark of a walked pack: its tallest building, named The Spire in the generated metropolis (lakefrontPack.ts METRO), else 'the tallest tower'. */
export function landmarkOf(pack: RegionPack, offset: { x: number; z: number }): Landmark | null {
  const t = tallestBuilding(pack)
  if (!t) return null
  return Object.freeze({ name: pack.name === METRO.name ? LANDMARK.spire : 'the tallest tower', x: t.x + offset.x, z: t.z + offset.z, height: t.height })
}

/** A topic, filter or prefix as the console types it: a leading '~' stands for the namespace's root, as the rows print it. */
const expandTopic = (t: string): string => (t === '~' ? UNS.root : t.startsWith('~/') ? UNS.root + t.slice(1) : t)

export class Engine {
  readonly errors: string[] = []
  readonly input: Input
  /** Player 1's soundscape (every player has one: views). Over a context of its own alone; in head space over the shared one split. */
  readonly audio: Soundscape
  /** One view per local player (PlayerView); views[0] is player 1's, this engine's own camera, head and soundscape. */
  private readonly views: readonly PlayerView[]
  private readonly canvas: HTMLCanvasElement
  private readonly gpu: Gpu
  private readonly world: World
  /** The page's share of the crowd: its render buffers and the cull pass (the crowd itself lives in the worker). */
  private readonly crowd: CrowdCull
  /** The page's end of the physics realm: numbers in, numbers out. */
  private readonly sim: SimClient
  private readonly view: FleetView
  /** The scheduled craft of the realm's craft stream and the loop's structure (craftView.ts); null without craft (a lite boot, a region). */
  private readonly craftView: CraftView | null
  /** The promoted pedestrians' rigs from the realm's rig stream: who wears which slot, and the capsules on ?rigs=capsules. */
  private readonly rigView: RigView
  /** The first-person head: the only thing that places the camera (future WebXR reads/overrides its pose). */
  private readonly rig = new HeadRig()
  /** The headset's controllers and pinches as pad input (xrInput.ts), merged by Input under the shield. */
  private readonly xrInput = new XrMapper()
  /** The WebXR session (xrSession.ts): off until the player asks, through the console's `xr` or the touch menu. */
  private readonly xr: XrPresence
  /** Which immersive modes the browser offers, asked once at start (false for both until it answers). */
  private xrModes: { vr: boolean; ar: boolean } = { vr: false, ar: false }
  /** What the wearer is told, asked and allowed, and how they play (xrWearer.ts). */
  private readonly wearer = new XrWearer(menuPanel)
  /** Their words, their menu and the black that hides a jump, drawn in the city (xrView.ts): nothing is made before the first session. */
  private readonly xrView: XrView
  private readonly xrShown: XrViewFrame
  /** Rain mode was on as the session began: given back as it ends, unless it was turned off meanwhile. */
  private rainKept = false
  /** The microphone, as the page last said it (setWearerMic). */
  private wearerMic: WearerFacts['mic'] = 'off'
  /** The wearer's own pace on foot, m/s (applyComfort). */
  private readonly wearerPace = { walk: WALK, run: RUN }
  /** What the wearer's hands last felt for: the seat, and the bodies passed through. */
  private readonly felt = { atWheel: false, contacts: 0 }
  private readonly gaze: AimRay = { ox: 0, oy: 0, oz: 0, dx: 0, dy: 0, dz: -1 }
  /** The robots' bridge (robotLink.ts): their frames into the realm's bodies, the bodies' joints out through the gate. */
  private readonly robots: RobotBridge
  /** The driven car's heading last frame, so the head turns with the car. */
  private carHeading = 0
  /** The driven car's speed (whichever way it slides), m/s, and the realm's clock, in the last frame at its wheel. */
  private readonly carSeen = { speed: 0, at: 0 }
  /** Hours the clock has been asked to go and has not gone yet, and where it was put before that, or null (payClock). */
  private clockOwed = 0
  private clockSet: number | null = null
  /** A wearer's press at a door that waits for the flash rule (wearerHands). */
  private doorOwed = false
  /** On foot the body faces where the head looks. */
  private avatarHeading = 0
  private readonly post: RenderPipeline
  private readonly volumetrics: Volumetrics
  /** The cinema camera's pacer and post uniforms (both null with ?cinema=0: every animation frame is drawn). */
  private readonly pacer: FramePacer | null
  private readonly cinema: CinemaPost | null
  /** The colour-vision filter's matrix at the end of the post chain (postfx.ts; 07_Execute_Actions/access.ts sets it through setVision). */
  private readonly vision: VisionUniform
  private visionMode: Vision = 'none'
  /** The span the pedestrians' motion vectors cover (crowd.ts CrowdView.frameSeconds). */
  private readonly crowdFrameSeconds: UniformNode<'float', number>
  /**
   * Why the crowd runs a kernel below the full one (the console's `hardware`): this GPU refused the ones above, now or
   * on an earlier start; a heavier one took the GPU down on an earlier start (crowdKernelMemory.ts); the address
   * asked for it (?kernel=); or this GPU's family starts on it (crowdKernelMemory.ts familyKernel). Null on the full
   * kernel.
   */
  private readonly kernelWhy: 'refused' | 'lost' | 'asked' | 'family' | null
  /**
   * The address asked for the crowd kernel that runs (?kernel=) and the page's own record of this GPU says the same
   * (crowdKernelMemory.ts): the address's word adds nothing, and the page that put it there for its own restart may
   * take it off again (App.tsx), so a link copied from here does not hold another device to this one's kernel.
   */
  readonly kernelKept: boolean
  /** Where the people the operator is talking to look (crowd.ts CrowdView.gazeTarget): the eye, as TalkGaze.look keeps it. */
  private readonly crowdGaze: UniformNode<'vec4', Vector4>
  /** Who the operator is talking to, into the crowd's uniforms (crowd.ts CrowdView.talk): the slots' indices and weights. */
  private readonly crowdTalk: (who: Float32Array, weight: Float32Array) => void
  /** The talk slots (talkGaze.ts): who looks the operator in the eye, each eased round and back. */
  private readonly talk = new TalkGaze()
  /** The person a conversation names (setTalkingTo), or −1 for nobody: nobody until a caller names them. */
  private talkingTo = -1
  /** The recruits standing by at the operator's side in the newest state (standBy): a summons has the operator talking to them. */
  private readonly standingBy: number[] = []
  /** This frame's people the operator is talking to (lookAtOperator; reused). */
  private readonly talkers: number[] = []
  /** The realm's rig stream into the crowd's rig poses (crowd.ts CrowdView.rigs): the fallen wear their rigs. */
  private readonly crowdRigs: (stream: Float32Array | null) => void
  /** The agents whose figure wears a rig slot now (crowd.figure's fourth word, slot + 1), for the release when they are handed back. */
  private readonly wornAgents: number[] = []
  /** Their slots, in the same order; and the pins for the cull: each worn figure's row set to its rig's pelvis (x, y, z, heading). */
  private readonly wornSlots: number[] = []
  private readonly wornRows = new Float32Array(RIG_SLOTS * 4)
  /** The worn figures' own x and z in the crowd frame, kept while the contact scan reads them at the rig instead. */
  private readonly wornSaved = new Float32Array(RIG_SLOTS * 2)
  /** Ghost view: the physics shapes as code over the finished frame (G, or the console's ghost). */
  private readonly ghost: GhostView
  /** Rain mode (01_Initialize_World/matrixMode.ts): on or off as last asked (M, or the console's matrix). */
  private matrixOn = false
  /** The room rain mode's falling code keeps out of this frame (roomOver): the one the avatar stands in on foot, or null. */
  private rainRoom: RainShelter | null = null
  /** When the last frame was drawn, ms (the ghost view's fade runs on drawn frames). */
  private lastDrawnMs = Number.NaN
  /** The region being walked (?region), its places (street names, the minimap), or null in the procedural city. */
  private readonly places: RegionPlaces | null
  /** The region's street window (region/streets.ts): its people and traffic are real; null in the city and in a surveyed region. */
  private readonly streets: StreetGrid | null
  private readonly regionName: string | null
  /** The one landmark the city has (the tallest tower: The Spire in the generated metropolis), in the engine's frame, or null in the procedural city. */
  private readonly landmarkAt: Landmark | null
  /**
   * The world's indoor workplaces (interiors.ts): the city's from its seed, a generated region's on lots all over its
   * map (region/placement.ts), none in a surveyed region. A region's minimap draws them; the HUD counts who is at
   * work in them; the console's `rooms` lists them; `workplaceTable` and `stationTable` hand them to a swarm.
   */
  private readonly rooms: readonly Workplace[]
  /** Where player 1 started (the city's centre sidewalk, the chosen quarter's start in a generated region, a surveyed one's downtown arterial): the team runner's point for a desk this map has no room for. */
  private readonly startAt: { readonly x: number; readonly z: number }
  /** The rooms as the team runner reads them (08_Swarm/team.ts TeamRoom), built on the first read and kept: the rooms never change while the engine lives. */
  private roomDoors: readonly { kind: string; name: string; door: { x: number; z: number } }[] | null = null
  /** The rooms as the flat tables (interiors.ts workplaceTable, stationTable), built on the first read and kept: the rooms never change while the engine lives. */
  private roomTable: Float32Array | null = null
  private roomStations: Float32Array | null = null
  /**
   * The world's storefronts (01_Initialize_World/storefronts.ts): the city's five from its seed, or a generated region's
   * five, one in each of its quarters (region/placement.ts; none in a surveyed region).
   * The page tells which one the avatar stands in (the HUD's chip, E or B opens its catalogue) and circles the body
   * with the mirror camera while the catalogue is open.
   */
  readonly shops: readonly Shop[]
  /** The shop the avatar stood in at the last frame (index into shops), or −1. */
  private shopHere = -1
  /** The mirror camera while a shop's catalogue is open: the shop and the orbit's angle, rad; null in first person. */
  private showroom: { shop: number; angle: number } | null = null
  /** The cars that wear a build (builtCar.ts): at most one a body style, each in the place of the fleet's own instance. */
  private readonly built: BuiltCars
  /** The operator's builds, one a body style (garageStore.ts), as the host last gave them (setGarage). */
  private garage: Garage = EMPTY_GARAGE
  /** A build tried on in the Garage card: worn by its body style's car in the place of the kept one, never saved. */
  private tryBuild: { kind: VehicleKind['id']; build: Build } | null = null
  /**
   * The Garage's camera while its card is open at the wheel: the car it circles, the orbit's angle (rad) and height
   * above the car's centre (m), the distance it stands at now (m; eased out to the farthest clear of every wall), and
   * the seconds since the operator last turned it by hand (it turns by itself after GARAGE_ORBIT.rest); null in first
   * person.
   */
  private carShow: { car: number; angle: number; lift: number; radius: number; idle: number } | null = null
  /** The host's Garage card (GarageCard.tsx): B at the wheel of a stopped car asks for it (openGarage). */
  onGarage: (() => void) | null = null
  private readonly garageFrom = { x: 0, y: 0, z: 0 }
  private readonly garageTo = { x: 0, y: 0, z: 0 }
  private readonly garageView = { eye: { x: 0, y: 0, z: 0 }, at: { x: 0, y: 0, z: 0 } }
  /** Where on the screen the Garage's camera keeps the car's centre: −1 … 1 across and up from the middle (frameCarShow). */
  private readonly garageFrame = { x: 0, y: 0 }
  /**
   * The world's homes (01_Initialize_World/properties.ts): the city's seven from its seed, or a generated region's on
   * lots all over its map (region/placement.ts: up to seven, none in a surveyed region), each with its deed's name, its
   * address and its arrival on the sidewalk. A home is known by its property index (Home.home), the same in every map,
   * never by its place in this list. The page tells which one the avatar stands in (the HUD's chip, E or B opens its
   * doorstep card), and Go home takes the avatar to one.
   */
  readonly homes: readonly PageHome[]
  /** The room the avatar stood in on foot at the last frame (a hall's property index, or a sky floor's 7 or 8: homeRoomAt), or −1. */
  private homeHere = -1
  /** The room whose doorstep card is open (as homeHere), or null: while it is open the avatar is held still. */
  private homeCard: number | null = null
  /**
   * One more frame's drop after a doorstep card closes: the pad's press that closed it (padNav.ts clicks Done or ×
   * after this frame's poll) reaches the next poll as a fresh edge, and must not reopen the card through the E line.
   */
  private drainNext = false
  /** The homes the player owns, one bit per property index (the host's shopkeeper says, through setOwnedHomes). */
  private ownedHomes = 0
  /**
   * The homes' furnishing as the host last handed it over (setFurnishings): the saved record (homeStore.ts), the deeds
   * owned (bit i: deed 224 + i) and the furniture lines owned (bit i: line 160 + i). Nothing furnished and nothing owned
   * until then, so the default finishes and the show homes draw from the first frame.
   */
  private homeRecord: HomeRecord = freshHomes()
  private homeDeeds = 0
  private homeLines = 0
  /** The player's own agents posted at the homes' workstations (setStaff), as the page draws and homeSeats lists them. */
  private homeStaff: readonly StaffPost[] = Object.freeze([])
  /** The posted agents drawn at their workstations (staffView.ts): the page's alone, never in the realm or the crowd. */
  private readonly staffView = new StaffView()
  /** homeSeats as last built, and what it was built from (by identity), so a read between changes costs nothing. */
  private seatsFrom: readonly unknown[] = []
  private seats: readonly HomeSeat[] = Object.freeze([])
  /**
   * Per room (the halls by property index, then the sky floors), the solids last sent to the realm ('home') as text: ''
   * for none (the realm starts with no set), null when the realm's copy is not known. A network room refuses the
   * command, even one queued just before the room began, so joining forgets them all and leaving sends every room afresh.
   */
  private readonly homeSent: (string | null)[] = Array.from({ length: ROOM_COUNT }, () => '')
  /** The floor the homes stand on, m: the street's in the city (0), the paved floors' in a region (SURFACE.sidewalk). */
  private readonly homeBase: number
  /** The room being furnished (as homeHere), or null: the card's furnishing view, the draft camera and pickCell. */
  private furnishHome: number | null = null
  /**
   * The look when furnishing began, held every frame while it lasts and given back when it ends: the card's right stick
   * turns its draft camera, and Input turns the head by the stick even under suspend.
   */
  private furnishYaw = 0
  private furnishPitch = 0
  /** The card's draft (homeView.ts Draft), drawn and posed only while its home is being furnished; null for none. */
  private draft: Draft | null = null
  /**
   * The draft camera as last drawn, for pickCell: a copy of the camera taken in present() before the head's pose goes
   * back, with its world transform and inverse projection. Null until the first such draw.
   */
  private pickCam: PerspectiveCamera | null = null
  /** The home whose draft camera pickCam holds, or −1 (furnishing ended or not drawn yet). */
  private pickHome = -1
  /** pickCell's points, reused: the draft camera's eye and a point on the ray through the page's point. */
  private readonly pickEye = new Vector3()
  private readonly pickAt = new Vector3()
  /** The head's pose while the mirror camera draws a frame (present() alone sees the orbit; the listener keeps the head). */
  private readonly headPos = new Vector3()
  private readonly headRot = new Quaternion()
  /** The swarm's short-term memory (08_Swarm/shortTerm.ts): the last few moments between each recruit and the player, this visit only. */
  private readonly moments = new ShortTermMemory()
  /** Ghost-mode collision's passages (contact.ts): the city's poles, the passage pulse, and the nearest pedestrian's
   *  gap to the user's body as of the newest crowd frame (on foot, and at the wheel). */
  private readonly poles: PoleIndex
  private readonly contactPulse = new ContactPulse()
  private personGapFoot: number = CONTACT.far
  private personGapCar: number = CONTACT.far
  /** The code dissolve: which instances the user's body is inside, and how far each has dissolved (view-only). */
  private readonly dissolve: DissolveSet
  /** The crowd's amounts on the GPU (three's buffer for CrowdView.dissolve), written like the frame upload. */
  private readonly crowdDissolve: GPUBuffer
  /** The crowd's look words on the GPU (three's buffer for CrowdView.look) and the page's copy of them (setLook, lookOf). */
  private readonly crowdLook: GPUBuffer
  private readonly lookWords: Uint32Array
  /**
   * The rest of each agent's genome beside them (CrowdView.figure, FIGURE_STRIDE words per agent: the figure, face and
   * wardrobe words, the rig slot word, then the genome's words 4 to 15, the skin word first), written the same way.
   */
  private readonly crowdFigure: GPUBuffer
  private readonly figureWords: Uint32Array
  private readonly poleOut = new Int32Array(DISSOLVE.maxPoles)
  private readonly carOut = new Int32Array(DISSOLVE.maxCars)
  private readonly overlapOut: Int32Array
  private readonly peopleOut = new Int32Array(DISSOLVE.maxPeople)
  /** The people gathered with the newest crowd frame (received), touched every animation frame until the next. */
  private peopleCount = 0
  /** Where the camera was at the last frame drawn through the velocity buffer (valid while `marked`; not: a cut). */
  private readonly lastMark: CameraMark = { x: 0, y: 0, z: 0, seat: -1 }
  private marked = false
  private readonly mark: CameraMark = { x: 0, y: 0, z: 0, seat: -1 }
  /**
   * Whether present() draws (setRendering). Off is Track B's override: the console has the screen, the canvas is
   * black, and everything else in frame() (the step requests, the head, the haptics, the audio) runs as before.
   */
  private rendering = true
  /** The camera's projection × view at the last presented frame. */
  private readonly lastViewProjection = new Matrix4()
  private lastPresentMs = Number.NaN
  /** Presented frames drawn as cuts (no blur), since boot. */
  private cuts = 0
  /** Operator scale on the sun shafts (0–2; the tier decides whether they run at all). */
  private volumetricsScale = 1
  /** Operator scale on the ambient occlusion (0–1; the tier decides whether it runs at all). */
  private aoScale = 1
  private controls: SimControls | null = null
  /** The .agv recorder: local-only capture of the canvas or the camera, one telemetry record per frame. */
  private readonly recorder = new Recorder(() => this.frameTelemetry())
  /** Kernel/audit counters at the previous recorded frame, so the markdown log names only what changed. */
  private readonly recSeen = { law1: 0, flips: 0, tier: '', panic: null as string | null }
  private cameraTrack: MediaStreamTrack | null = null
  /** Where the current recording goes, for the console's stop line. */
  private recordingWhere = ''
  private readonly options: EngineConfig
  private readonly quality: QualityRig
  private readonly clock = new FrameClock()
  /** The unified namespace (namespace.ts): every snapshot is published into it as retained topics, read by the console's `topic`. */
  private readonly topics = new TopicBus()
  private topicTick = 0
  /** The rolling frame rate the cloud fallback throttle reads (09_Cognition/cloudFallback.ts): pushed every frame. */
  private readonly frameRate = new FrameRate()
  private readonly trigger: TriggerFeedback
  private readonly frustum = new Frustum()
  private readonly projScreen = new Matrix4()
  private readonly planes = new Float32Array(24)
  private readonly toasts: Toast[] = []
  private readonly sound: AudioFrame
  /** Reused haptics request (the bus copies values and writes only on change). */
  /** Everything but the brake trigger, which TriggerFeedback owns (one output call must not overwrite the other's). */
  private readonly haptics: Omit<HalOutputs, 'triggerResistance'> = { rumble: 0, throttleResistance: 0, throttleVibration: 0, lightbar: LIGHTBAR.rest }
  /** The pedestrian whose speech is playing (speechOut), or −1: the voice follows them. */
  private speaker = -1
  /** The 2 m cells the listener and the speaker were last found in: their rooms (acoustics.ts) are recomputed on a change. */
  private listenerCell = Number.NaN
  private speakerCell = Number.NaN
  /** Sloane is speaking (conciergeOut): the voice is kept at the player's own head. */
  private conciergeVoice = false
  /**
   * The person a conversation follows (talk.ts, through talkHost()): their crowd row, −1 for nobody (TalkHost.follow).
   * talkAt is where they stand as every state has them (x, feet y, z; NaN until read). talkLast is the row the last
   * scan measured, where and when (performance.now() ms): a move too far for a walk between two scans means someone
   * else respawned on the row. talkSpot is where the label over them falls, set each presented frame.
   */
  private talkRow = -1
  private readonly talkAt = { x: Number.NaN, y: Number.NaN, z: Number.NaN }
  private readonly talkLast = { row: -1, x: Number.NaN, z: Number.NaN, at: 0 }
  private talkSpot: ScreenPoint = OFF_SCREEN
  /** A partner's own provider voice is the one speaking (talkOut): it follows them, from row talkVoiceRow. */
  private talkVoice = false
  private talkVoiceRow = -1
  /** A scan's scratch, reused so the 4 Hz scan allocates nothing: the nearest rows, their distances and scores, the eye, a speech point, the voice's place. */
  private readonly talkRows = new Int32Array(TALK_POOL)
  private readonly talkDists = new Float32Array(TALK_POOL)
  private readonly talkScores = new Float64Array(TALK_POOL)
  private readonly talkEye: TalkEye = { x: 0, z: 0, feetY: 0, yaw: 0, speed: 0 }
  private readonly talkMouth = { x: 0, y: 0, z: 0 }
  private readonly talkVoiceXZ = { x: Number.NaN, z: Number.NaN }
  /**
   * What hides a person from the player for talking (talkWalls): the world's boxes, and in a generated region with a
   * street window its buildings too (transit.ts craftBoxesOf), whose walls otherwise live in the worker alone.
   */
  private readonly talkBoxes: readonly Box[]
  /** The same buildings by block (acoustics.ts boxGrid), for the shadow they throw on a car's sound (soundFrame). */
  private readonly shadows: BoxGrid
  /** The browser voice whose caption is kept alive (talkCaption): its row (−1 for none), label, last refresh (audio clock, s). */
  private readonly talkCaptioned = { row: -1, label: '', at: 0 }
  /** The soundscape's closed captions (captions.ts), fed by every sound event with the head pose as the listener. */
  private readonly captions = new CaptionTrack()
  private captionsOn: boolean
  /** The six-speaker notice has been shown (unlockAudio). */
  private saidSpeakers = false
  /** Haptics on (EngineOptions.haptics, setHaptics): off, frame() sends no rumble or snap and checkCue no tap. */
  private hapticsOn: boolean
  /** A scripted walk (SimControls.avatar.walk): the velocity it asks for, and until when (performance.now() ms). */
  private readonly scriptedWalk: ScriptedWalk = { x: 0, z: 0, until: 0 }
  private crowdCopiedAt = -Infinity
  /** Every pedestrian's x, z as last read off the bridge for SimControls.crowd.positions (reused: read, then copied out). Empty before the first reading. */
  private crowdXZ = new Float32Array(0)
  /** Every pedestrian's x, y, z, heading copied from a crowd frame at most CROWD_COPY_MS apart (the ping's capsules, 08_Swarm/ping.ts PingWorld.frame). */
  private crowdPose = new Float32Array(0)
  /**
   * What each pedestrian is measured doing (09_Cognition/personFeatures.ts), read from the same crowd frames at the same
   * pace as crowdPose: the feature inspector's `person` and `people`, and the line of what a held person is doing in
   * their prompt. Read-only: nothing of it goes back to the crowd.
   */
  private readonly people = new PersonReadings()
  /** The ping: the head's look ray, the last thing it met, the board of marks standing, and a point to project them. */
  private readonly ray: AimRay = { ox: 0, oy: 0, oz: 0, dx: 0, dy: 0, dz: -1 }
  private readonly lastPick: Pick = { kind: 'point', index: -1, x: 0, y: 0, z: 0, distance: 0 }
  private readonly pings = new PingBoard()
  /** The first walk's marker (setBeacon), or null. */
  private beacon: { x: number; z: number; label: string } | null = null
  /**
   * The network session (NetHost, set by App): the client, the address joined, the poses read this frame (drawn by
   * netView in present(), placed for the peer voices in listen()), inputs the client refused since the join, the
   * peer voices attached (by peer id, with when: a voice outliving its pose by NET.voiceGraceS is let go), the join
   * awaiting the room's welcome, and the state seen last frame (a change is toasted).
   */
  private netClient: NetHost | null = null
  private netUrl: string | null = null
  /**
   * The walking velocity (as the realm clamps it) and the correction of the step request in flight (one at a time):
   * its state is the room's next move.
   */
  private netSent = { x: 0, z: 0, fix: 0, shift: 0 }
  /** The newest drift shift sent to the realm (netClient.ts drift epoch); the steps run after it are stamped with it. */
  private netShift = 0
  /** The newest realm state as a move for the room, until netFrame reports it. */
  private netMove: NetMove | null = null
  /** The newest correction whose teleport has been queued for the realm (0: none this session). */
  private netFix = 0
  /** The realm is in room mode for this session (simCore.ts 'room'). */
  private netRoom = false
  private netPeers: readonly NetPeer[] = NO_PEERS
  private netDropped = 0
  private readonly netVoices = new Map<number, { voice: PeerVoice; since: number }>()
  private netJoin: { resolve: (line: string) => void; reject: (e: Error) => void } | null = null
  private netSeen: NetState = 'idle'
  private netUnvoice: (() => void) | null = null
  private netControls: NetControls | null = null
  /** The peers' places for AudioFrame.peers, reused frame to frame (a room is found again when a peer crosses into another 2 m cell). */
  private readonly peerPlaces: { id: number; x: number; z: number; walls: number; room: Room | undefined; cell: number }[] = []
  /** The other players of a network session, drawn as pose-only ghosts (netView.ts). */
  private readonly netView: NetView
  /**
   * The host's rally hand-off (App.tsx: the recruiter's rally): called with the plain request a walk ping (go or
   * gather) makes for an Active recruit once rallyPlan allows it; the recruiter checks the page's copy and the physics
   * realm decides on its own readings. Null: a ping is a mark and nothing more. The engine never sends a rally itself.
   */
  onRally: ((request: RallyRequest) => void) | null = null
  /**
   * The host's microphone switch (App.tsx: 04_Connect_Hardware/microphone.ts toggle), called once per press of V, the
   * right stick's click (R3) or the touch Menu's item. Null: the press goes nowhere. The engine never opens a microphone.
   */
  onMute: (() => void) | null = null
  /**
   * The host's: a headset was asked for (enterXr). The page shows the safety notice (headsetNotice.ts), whose Start calls
   * startXr(mode) inside the press. `mode` is null when only the notice was asked for, to be read. Null: no notice can
   * be shown, so no session starts.
   */
  onXrNotice: ((mode: XrSessionMode | null) => void) | null = null
  /** The host's: whoever wears the headset sees the city (true), or nobody does: no session, the headset off the head, its
   *  own menu over the city. Until then what the page would ask of them it asks on its own cards. */
  onWorn: ((on: boolean) => void) | null = null
  /** The host's: a wearer changed how they play from inside the headset; the page keeps the choice (xrComfort.ts saveComfort). */
  onComfort: ((c: XrComfort) => void) | null = null
  /**
   * The host's: called at the end of every headset frame, so that what the page does between frames (its readings, the
   * team's lanes, the spoken lines) goes on where a browser stops the page's own animation frames during a session.
   */
  onBeat: ((nowMs: number) => void) | null = null
  /**
   * The host's conversation key (App.tsx: talk.ts TalkController.press), called once per press of T or the pad's talk
   * button (West; d-pad up for a left hand) on foot, with how it was pressed. A press at the wheel is taken and goes
   * nowhere. Null: the press goes nowhere. The engine opens no conversation itself.
   */
  onTalk: ((how: 'keyboard' | 'pad') => void) | null = null
  /**
   * The host's: a shop's catalogue asked for (E or B on foot inside shop `index`, with no car in reach to take the E).
   * Null: nothing opens.
   */
  onBrowse: ((index: number) => void) | null = null
  /**
   * The host's: what player 1's pads asked of the page this frame (04_Connect_Hardware/gamepad.ts PAD_UI: the pad's
   * menu, the on-screen keys), never while a home's doorstep card has the pad (its own menu button closes it). Null:
   * the asks go nowhere.
   */
  onPadUi: ((ui: number) => void) | null = null
  /**
   * The host's: a home's doorstep card asked for (E or B on foot inside home `home`, its property index, with no car in
   * reach to take the E). Null: nothing opens.
   */
  onHome: ((home: number) => void) | null = null
  /**
   * The host's progression hand-off (App.tsx: the page's keeper earns the skill): called with the skill a deed of the
   * player's own earns, from a key frame() takes or a car door the player opened (received()). Null: the city earns
   * nothing. The engine keeps no record of its own, and never calls this per frame or from a setter the console,
   * scripts or agents share.
   */
  onDeed: ((skill: OperatorSkill) => void) | null = null
  /** Real-time end of the current haptic thump (ms, rAF clock). */
  private pulseUntil = 0
  /**
   * A check's cue on the pad (checkCue): when it was stamped (performance.now() ms) and how many taps it plays, 1 for a
   * success and 2 for a critical success (hal.ts pulseLevel). Apart from pulseUntil, so the guardrails' resets leave it.
   */
  private rewardAt = -1e9
  private rewardTaps = 0
  /** When player 1 last pressed the door key (performance.now() ms), for the Piloting a boarding earns (DOOR_DEED_MS). */
  private doorPressedAt = -Infinity
  private readonly foot: FootControls = { x: 0, z: 0, heading: 0 }
  private readonly drive: DriveControls = { steer: 0, fwd: 0, back: 0, handbrake: false }
  /** Simulated seconds not yet sent to the worker (it was still busy with the previous step). */
  private pendingDt = 0
  /** A state arrived since the fleet's instance matrices were last written. */
  private fresh = true
  /** The operator's car tuning as this page set it (the worker clamps identically and is authoritative). */
  private readonly tuning: CarTuning = { power: 1, drag: 1, grip: 1, brake: 1 }
  private readonly carPos = { x: 0, y: 0, z: 0 }
  private readonly carRot = { x: 0, y: 0, z: 0, w: 1 }
  private readonly waiters: ((s: StepState) => void)[] = []
  /** Recruitment's view of each state (recruitHost). */
  private readonly stateListeners = new Set<(s: StepState) => void>()
  /** The name the user gave the Concierge ('' until they do). */
  private playerName = ''
  private bridge: TerminalBridge | null = null
  private toastId = 0
  private hours: number
  private sun: SunState
  private simTime = 0
  private lastMs = -1
  private cpuMs = 0
  /** EMA of posting one step request (structured clone of the controls), ms: the realm crossing's cost here. */
  private postMs = 0
  private gpuRenderMs = 0
  private resolving = false
  /** Pedestrian render frames received from the worker and uploaded. */
  private crowdFrames = 0
  private walked = 0
  private driven = 0
  private disposed = false
  /** Uninstalls the long-task observer (longTasks.ts); a no-op where the browser has none. */
  private readonly stopLongTasks: () => void
  /** Why the simulation halted, when the worker's state could not carry it (a fault in the physics realm). */
  private lockReason: string | null = null
  /** Set by a Ring-0 kernel panic: the frame loop is frozen from then on (App stops scheduling frames). */
  halted = false
  /** The host's lock-screen hook, called once with the panic reason. */
  onHalt: ((reason: string) => void) | null = null
  /** The device as Engine.create profiled it (governor.ts profileDevice, with ?lite applied): the model in this page plans by it. */
  readonly profile: DeviceProfile
  /** The hardware class Engine.create sized the city for (governor.ts classifyHardware): the lanes, and the console's `hardware`. */
  readonly hardware: HardwareClass
  /** What the browser said of the machine at boot (governor.ts readDeviceHints), for the `hardware` command. */
  private readonly hints: DeviceHints
  /** Whether the city's GPU device has shader-f16 (gpuDevice.ts asks for it wherever the adapter offers it): the model in
   *  this page runs on the GPU by default only then (inPagePlan.ts). */
  readonly gpuF16: boolean
  /** The scene's samples per pixel as the boot decided them (governor.ts msaaCandidate; 0 after a refused 4x chain): the
   *  post chain's scene pass, fixed for the engine's life. Split screen's are the renderer's own (renderer.samples). */
  readonly sceneSamples: 0 | 4
  /** The post chain's ambient occlusion where the boot built it (governor.ts aoCandidate): its switch, taps and strength
   *  are written every frame from the tier (frame), and rain mode turns it off. */
  readonly ao: AmbientOcclusion | null

  private constructor(p: {
    canvas: HTMLCanvasElement; gpu: Gpu; world: World; crowd: CrowdCull; sim: SimClient; view: FleetView; built: BuiltCars; craftView: CraftView | null; rigView: RigView; profile: DeviceProfile
    hardware: HardwareClass; hints: DeviceHints; kernelWhy: 'refused' | 'lost' | 'asked' | 'family' | null; kernelKept: boolean
    post: RenderPipeline; volumetrics: Volumetrics; cinema: CinemaPost | null; vision: VisionUniform; sceneSamples: 0 | 4; ao: AmbientOcclusion | null; crowdFrameSeconds: UniformNode<'float', number>; crowdGaze: UniformNode<'vec4', Vector4>; crowdRigs: (stream: Float32Array | null) => void; crowdTalk: (who: Float32Array, weight: Float32Array) => void; ghost: GhostView
    options: EngineConfig; quality: QualityRig; places: RegionPlaces | null; landmark: Landmark | null; streets: StreetGrid | null; rooms: readonly Workplace[]; shops: readonly Shop[]
    start: { x: number; z: number }
    talkBoxes: readonly Box[]
    homes: readonly PageHome[]
    crowdDissolve: GPUBuffer; crowdLook: GPUBuffer; crowdFigure: GPUBuffer; netView: NetView
  }) {
    this.places = p.places
    this.rooms = p.rooms
    this.startAt = Object.freeze({ x: p.start.x, z: p.start.z })
    this.shops = p.shops
    this.homes = p.homes
    this.homeBase = p.places ? SURFACE.sidewalk : 0
    this.streets = p.streets
    this.regionName = p.options.region?.name ?? null
    this.landmarkAt = p.landmark
    this.canvas = p.canvas
    this.gpu = p.gpu
    this.profile = p.profile
    this.gpuF16 = p.gpu.device.features.has('shader-f16')
    this.sceneSamples = p.sceneSamples
    this.ao = p.ao
    this.hardware = p.hardware
    this.hints = p.hints
    this.world = p.world
    this.talkBoxes = p.talkBoxes
    this.shadows = boxGrid(p.talkBoxes)
    this.crowd = p.crowd
    this.sim = p.sim
    this.view = p.view
    this.built = p.built
    this.craftView = p.craftView
    this.rigView = p.rigView
    this.post = p.post
    this.volumetrics = p.volumetrics
    this.cinema = p.cinema
    this.vision = p.vision
    this.pacer = p.cinema ? new FramePacer(CINEMA.fps) : null
    this.crowdFrameSeconds = p.crowdFrameSeconds
    this.kernelWhy = p.kernelWhy
    this.kernelKept = p.kernelKept
    this.crowdGaze = p.crowdGaze
    this.crowdRigs = p.crowdRigs
    this.crowdTalk = p.crowdTalk
    this.ghost = p.ghost
    this.netView = p.netView
    p.world.scene.add(this.staffView.group)
    this.poles = new PoleIndex(p.world.furniture)
    const f = p.world.furniture
    this.dissolve = new DissolveSet({ lamps: f.lamps.length, trees: f.trees.length, signals: f.signals.length, cars: p.sim.meta.suv.length, people: p.options.agents })
    this.crowdDissolve = p.crowdDissolve
    this.crowdLook = p.crowdLook
    this.lookWords = new Uint32Array(p.options.agents)
    this.crowdFigure = p.crowdFigure
    this.figureWords = new Uint32Array(p.options.agents * FIGURE_STRIDE)
    this.overlapOut = new Int32Array(p.sim.meta.suv.length)
    this.options = p.options
    this.quality = p.quality
    this.hours = p.options.startHour
    this.sun = sunAt(this.hours)
    // Input opens the hardware bus and re-attaches previously granted peripherals (never prompts).
    this.input = new Input(p.canvas)
    this.trigger = new TriggerFeedback(this.input.hal)
    // A headset, when the player asks for one: its controllers reach Input like a pad, its session drives the frame.
    this.input.setXr(this.xrInput)
    this.xr = new XrPresence(xrSystemOf((globalThis as { navigator?: object }).navigator), p.gpu.renderer as unknown as XrRendererLike, this.xrHost(), this.xrInput)
    this.xrView = new XrView(p.world.scene)
    this.xrShown = { camera: p.world.camera, exposure: 1, contrast: false, fade: 0, plate: null, dash: null, menu: null }
    void this.xr.supported().then((m) => { this.xrModes = m })
    // The robots: the HAL bus's and the loopback relay's into the realm's joint buffer and back, every setpoint out
    // through the peripheral gate. The operator tier is the console's (the bridge below, none until it is built),
    // the operator stands where the avatar does, and the clock is the wall clock: a setpoint's issuedAt crosses the
    // wire, and the relay and a device judge its age on theirs.
    this.robots = new RobotBridge({
      hal: this.input.hal,
      joints: this.sim.joints,
      send: (c) => this.sim.send(c),
      operatorUnlocked: () => this.bridge?.operator.unlocked() ?? false,
      operatorAt: () => ({ x: this.sim.state.avatar.x, y: this.sim.state.avatar.feetY, z: this.sim.state.avatar.z, heading: this.avatarHeading }),
      now: () => Date.now(),
      log: (line) => this.toast('Robots', line),
    })
    // Split screen: every player's soundscape over one shared context, each in head space (Web Audio has one listener
    // per context); alone, player 1's soundscape owns its context and its listener is the head, as ever.
    const players = p.options.players
    const share = players > 1 ? sharedAudioContext() : null
    const small = p.options.smallSpeaker === true
    const soundscape = () => (share ? new Soundscape({ context: share, space: 'head', voices: SPLIT.voices, beds: SPLIT.beds, small }) : new Soundscape({ small }))
    this.audio = soundscape()
    if (!p.options.audio) this.audio.setEnabled(false)
    if (p.options.speakers === 'stereo') this.audio.setSpeakers('stereo')
    if (p.options.steadyOutput === true) this.audio.setOutputKind('steady')
    if (p.options.soundGrade) this.audio.setGrade(p.options.soundGrade)
    this.captionsOn = p.options.captions !== false
    this.hapticsOn = p.options.haptics !== false
    this.applyComfort()
    // Every sound's start, change and stop, captioned from where the head is (HeadRig.pose is the listener).
    this.audio.onSound = (e) => { if (this.captionsOn) this.captions.push(e, this.rig.pose) }
    // One audio frame, mutated in place every tick; car slots keep fleet order (voice hysteresis is by index).
    this.sound = audioFrameOf(p.sim.meta.suv.length)
    // The views: player 1's wraps this engine's own camera, head, controls, frame and soundscape; every other player
    // gets their own, a seat at the input's table and their controls in every step request (SimClient.setPlayers).
    const cars = p.sim.meta.suv.length
    const views: PlayerView[] = [this.viewOf(KEYBOARD_SEAT, p.world.camera, this.rig, this.foot, this.drive, this.sound, this.audio)]
    for (let k = 1; k < players; k++) {
      const audio = soundscape()
      if (!p.options.audio) audio.setEnabled(false)
      if (p.options.speakers === 'stereo') audio.setSpeakers('stereo')
      if (p.options.steadyOutput === true) audio.setOutputKind('steady')
      if (p.options.soundGrade) audio.setGrade(p.options.soundGrade)
      views.push(this.viewOf(k as Seat, p.world.camera.clone(), new HeadRig(), { x: 0, z: 0, heading: 0 }, { steer: 0, fwd: 0, back: 0, handbrake: false }, audioFrameOf(cars), audio))
    }
    this.views = views
    this.input.setPlayers(players)
    const controls: PlayerControls[] = []
    for (let k = 1; k < views.length; k++) controls.push({ foot: views[k].foot, drive: views[k].drive })
    p.sim.setPlayers(controls)
    if (views.length > 1) this.layout()
    this.recorder.onEnd = (st, error) => {
      this.cameraTrack?.stop()
      this.cameraTrack = null
      if (error) this.toast('Recording stopped', `${error} · ${st.frames} frames kept`)
    }
    p.sim.listen((s, prev) => this.received(s, prev), (reason) => this.panicked(reason))
    this.stopLongTasks = watchLongTasks()
    p.gpu.device.addEventListener('uncapturederror', (e) => this.errors.push((e as GPUUncapturedErrorEvent).error.message))
    // The page's own device lost (a driver reset, the GPU process gone, a phone taking the memory back): three draws
    // nothing from then on, so the city would carry on invisibly under a live HUD. It halts as a graphics reset
    // (bootFailure.ts haltClass), and the host shows the recovery card. Its own destroy() (dispose) is not a loss.
    void p.gpu.device.lost.then((info) => {
      if (this.disposed || info.reason === 'destroyed') return
      // The browser counts its GPU process going, and after two in two minutes hands the page none: the page keeps count too.
      if (processGone(info.message)) noteGpuLoss()
      this.errors.push(`device lost: ${info.message}`)
      this.halt(`${GRAPHICS_RESET} the page's GPU device was lost (${info.reason}): ${info.message || 'no message'}`)
    })
    // The homes from the first frame, before the host hands over its record and what is owned: every home in its
    // default finishes with its show home standing, drawn and solid (setFurnishings again once the host calls it).
    this.setFurnishings(freshHomes(), 0, 0)
  }

  static async create(canvas: HTMLCanvasElement, requested: EngineOptions, onStage: (stage: BootStage, adapter?: string) => void = () => {}): Promise<Engine> {
    onStage('gpu')
    // A Peak candidate's three writes GPU timestamps (governor.ts peakCandidate; the Peak rule's evidence, gpuSample):
    // decided from the adapter line before three is made, by the same profile the city takes below.
    const peakOf = (line: string): boolean => {
      const h = readDeviceHints(line)
      return peakCandidate(h, profileDevice(h, requested.lite), requested.peak)
    }
    // Split screen draws on the direct path alone (the post chain is player 1's, off with more players), so there the
    // renderer's own frame takes the samples, fixed for its life (createRenderer) and so at every tier; the same rule as
    // the scene pass's, ?post=0 included. Unlike the scene pass it has no 1x fallback: three cannot change them later.
    const splitSamplesOf = (line: string): 0 | 4 => {
      const h = readDeviceHints(line)
      return requested.post && clampPlayers(requested.players) > 1 && msaaCandidate(h, profileDevice(h, requested.lite), requested.msaa, requested.pixelRatio) ? MSAA.samples : 0
    }
    // Every crowd kernel took this GPU down a short while ago (crowdKernelMemory.ts heldNone): nothing is asked of it,
    // not even a device. The record is read with no adapter to match, because there may be none to have: a browser
    // that lost the GPU twice in two minutes hands the page no adapter for the next two.
    const where = { sources: kernelSourcesKey(), ua: typeof navigator === 'undefined' ? '' : navigator.userAgent }
    const held = heldNone(pageKernelStore(), where, requested.kernel ?? null, Date.now())
    if (held) throw kernelNoneFailure(held, Date.now())
    // No adapter after two losses in two minutes is that pause (bootFailure.ts gpuPaused), not a GPU the browser has
    // no WebGPU for: said so, with the wait, where 'no-adapter' would send the player to update a phone that is fine.
    const paused = (what: string): WebGPUUnavailableError | null => (gpuPaused(recentGpuLosses(), Date.now())
      ? new WebGPUUnavailableError('gpu-paused', `The browser handed ${what} no GPU adapter after the GPU was lost twice within two minutes; it hands one out again by itself, about two minutes after the first loss.`)
      : null)
    const gpu = await createRenderer(canvas, requested.pixelRatio, requested.profile, peakOf, splitSamplesOf).catch((e: unknown) => {
      throw (e instanceof WebGPUUnavailableError && e.code === 'no-adapter' ? paused('the page') : null) ?? e
    })
    // The adapter's line goes with the stage: a boot that fails after this (the physics worker's crowd, the shaders) can
    // then name the GPU on its card, where before the card said "adapter unknown" until an engine stood.
    onStage('world', gpu.adapterInfo)
    // A boot that fails partway lets go of what it took: the page's GPU device (releaseGpu) and the physics worker, so
    // the recovery card is not left over a device and a worker still running, and the worker's own later rejection is
    // never unhandled. A loss of the device while the city is built fails the boot as a graphics reset.
    // Whether the page was hidden at any time during the boot: a phone takes the GPU back from an app in the
    // background (switching apps while the city loads), and such a loss lets the page restart by itself once it is
    // back (App.tsx). The loss may only be reported after the player has returned, so the whole boot counts.
    let simBoot: Promise<SimClient> | null = null
    const boot: { lost: GPUDeviceLostInfo | null; hidden: boolean } = { lost: null, hidden: document.hidden }
    const onVisibility = (): void => { if (document.hidden) boot.hidden = true }
    document.addEventListener('visibilitychange', onVisibility)
    // What this start asks the worker's GPU for, and what is learnt of it on the way (crowdKernelMemory.ts): a kernel
    // this GPU refused before is not compiled again, and one that took the GPU down is not asked of it again.
    const kernels = new KernelWatch(pageKernelStore(), { ...where, adapter: gpu.adapterInfo }, requested.kernel ?? null)
    /** The realm stands (the worker's world is built, its crowd's first reading in): a loss from here on is no kernel's. */
    let realmUp = false
    // A boot that fails gives its worker up (SimClient.create): nothing is built, and nothing heard, under the card.
    const abandon = new AbortController()
    // The worker has said how its own build ended (its kernel lost, its world ready, or a failure): see `gone` below.
    let saidNow: () => void = () => {}
    const workerSaid = new Promise<void>((resolve) => { saidNow = resolve })
    // The boot's failure for a loss of the page's device. When the browser's GPU process goes, every device of the page
    // goes with it, the worker's too, and the kernel the worker was building is what the page was asking of the GPU:
    // the page keeps where the next start begins and says so ('kernel-lost', or 'kernel-none' after the lightest).
    // A loss of the page's device alone blames no kernel (the worker says so itself when its own went), and is a reset.
    let counted = false
    /** The browser's GPU process went (its words): counted once per boot, as the browser counts it (noteGpuLoss). */
    const count = (words: string): void => {
      if (counted || !processGone(words)) return
      counted = true
      noteGpuLoss()
    }
    const lossError = (l: DeviceLoss): Error => {
      count(l.message)
      const verdict = realmUp ? null : kernels.pageLost(`GPU device lost (${l.reason}): ${l.message || 'no message'}`, !boot.hidden, processGone(l.message))
      return verdict
        ? kernelLostFailure(verdict, kernels.plan)
        : new WebGPUUnavailableError('gpu-reset', `The GPU device was lost while the city was built (${l.reason}): ${l.message || 'no message'}`, boot.hidden)
    }
    /** A loss that is one: a device destroyed on purpose (releaseGpu) is nobody's. */
    const liveLoss = (l: DeviceLoss | null): DeviceLoss | null => (l && l.reason !== 'destroyed' ? l : null)
    // The loss fails the boot at once where it waits longest (alive): for the worker, and for three's compile, which
    // never settles on a dead device (its pipeline promises reject unheard). Anything else that fails once the device is
    // lost is reported as the loss too (the catch below): a scope popped after the GPU process went rejects with
    // "Instance dropped in popErrorScope", which names nothing.
    let lostNow: (e: Error) => void = () => {}
    let over = false
    const gone = new Promise<never>((_, reject) => { lostNow = reject })
    gone.catch(() => {})
    void gpu.device.lost.then(async (info) => {
      // Once the boot is over (the engine stands and keeps its own watch on the device, or the boot failed), a loss
      // is not this boot's to count or report.
      if (info.reason === 'destroyed' || over) return
      boot.lost = info
      // The page's device went for a reason of its own (not the GPU process's words) while the worker builds a kernel: a
      // driver that reset takes the worker's device a moment apart, and the worker then names its kernel itself. Its word
      // is waited for, briefly, so the one event is not a plain reset or a kernel's loss by which message came first.
      if (!realmUp && kernels.building && !processGone(info.message)) await Promise.race([workerSaid, new Promise((resolve) => setTimeout(resolve, WORKER_WORD_MS))])
      lostNow(lossError(info))
    })
    const alive = <T>(work: Promise<T>): Promise<T> => Promise.race([work, gone])
    const stillThere = (): void => {
      if (boot.lost) throw lossError(boot.lost)
    }
    try {
      // The same record of 'none', now matched to this adapter (heldNone above read it before there was one).
      if (kernels.plan.from === null && kernels.memory) throw kernelNoneFailure(kernels.memory, Date.now())
      // The device profile first: it decides the starting tier and, unless the page said (?crowd, ?cars), how many
      // pedestrians and cars the physics realm simulates (the GPU buffers are sized for them at boot; the governor scales
      // how many are drawn). ?lite overrides its lite flag either way.
      const hints = readDeviceHints(gpu.adapterInfo)
      const profile = profileDevice(hints, requested.lite)
      const lite = profile.lite
      // Peak joins the automatic range only where three really writes GPU timestamps: the governor judges Peak on them
      // alone (under the cinema camera the animation frames show no spare power), so without them it stops at Ultra.
      const peak = gpu.timestamps && peakCandidate(hints, profile, requested.peak)
      // The hardware class (governor.ts classifyHardware): the same hints and the adapter's limits, decided once here. It
      // sizes the lanes the realm simulates unless the page said (?crowd, never over the adapter's ceiling), rides on
      // the governor's state for the console and the namespace, and the console's `hardware` names it.
      const hardware = classifyHardware(hints, profile, gpu.limits, requested.peak)
      const pack = requested.region ?? null
      const layout = pack ? layoutOf(pack) : null
      const places = pack && layout ? new RegionPlaces(pack, layout) : null
      const landmark = pack && layout ? landmarkOf(pack, layout.offset) : null
      // A generated region's places (region/placement.ts): its sixteen workplaces, five shops and seven homes shared out
      // over the whole map by quarter, and where a visitor who chose each quarter first stands. Null in the city and in a
      // surveyed region (no street grid).
      const placement = pack && layout ? regionPlacement(pack, layout, requested.seed) : null
      // In a generated region: the sidewalk across from the shop of the quarter the visitor chose (regionWorld.ts
      // regionStart), facing along the street toward that quarter's heart. In a surveyed one: a sidewalk of the arterial
      // nearest the region's origin (its downtown), facing along the street.
      const start = pack && layout && places ? regionStart(pack, layout, places, placement) : null
      const spawn = start ? { x: start.x, z: start.z } : { x: CITY_SIZE / 2 + CITY.lane, z: CITY_SIZE / 2 + 12 }
      // A generated region's street window (region/streets.ts): the CITY.blocks × CITY.blocks blocks around the start that
      // the crowd walks and the fleet drives, so the lakefront metropolis has people and traffic like the city. A surveyed
      // region whose roads are not on the grid has none: its fleet stays empty and its crowd hidden (the AI drives the
      // procedural grid only), so it runs at the smallest size the realm takes (the GPU is the region's).
      const streets = pack && layout ? streetGridOf(pack, layout.offset, spawn) : null
      // The whole map's grid, along every street of which the page stands a generated region's lamps, trees and signals
      // (world.ts, drawn in tiles by distance): the crowd walks the window, the furniture stands everywhere.
      const propMap = pack && layout && streets ? mapStreetGrid(pack, layout.offset) : null
      const empty = pack !== null && streets === null
      // Split screen: the post chain is player 1's alone (one pipeline, one velocity history, one full-screen pass), so
      // with more than one player it is off at every tier, as ?post=0 is, and every viewport takes the direct path. A
      // lite profile caps it off the same way: its tiers never use it, and its boot never compiles it (below).
      const players = clampPlayers(requested.players)
      const cars = requested.cars ?? defaultCars(profile)
      const options: EngineConfig = {
        ...requested, players, post: requested.post && players === 1 && !lite, lite, carsDefaulted: requested.cars === undefined,
        // A region's cars ride the window's rings alone (the street-hopping drivers of ?tracks=0 know the procedural grid only).
        cars: empty ? 0 : streets ? (requested.tracks === false ? 0 : Math.min(cars, streetCapacity(streets, requested.seed))) : cars,
        agents: empty ? AGENTS_RANGE[0] : Math.min(requested.agents ?? defaultLanes(profile, hardware, gpu.limits), laneCeiling(gpu.limits)), host: hints.host ?? 'browser',
      }
      // The scene pass's samples (governor.ts msaaCandidate), decided once here: every scene pipeline three builds keys on
      // them, so no tier change may move them. Only where the post chain can run (not split screen, lite or ?post=0).
      let sceneSamples: 0 | 4 = options.post && msaaCandidate(hints, profile, requested.msaa, requested.pixelRatio) ? MSAA.samples : 0
      // The ambient occlusion (governor.ts aoCandidate), built into the chain once here where the chain can run; the tier
      // then only writes its taps, strength and switch (frame), so no tier change compiles it.
      const aoBuilt = options.post && aoCandidate(profile, requested.ao)
      // A generated region's indoor workplaces, storefronts and homes: the placement's lots (region/placement.ts: all
      // over the map, the same lots whichever quarter the visitor starts in), picked from the pack as it came, then
      // hollowed out of a copy of it (regionWorld.ts hollowLots), which the page draws with the rooms' boxes and paved
      // floors and the worker walls; the worker gets the lots themselves and builds the same rooms from them. The homes'
      // glass reaches the worker as the world's boxes (no car fits through a home's planters); it is handed their lots
      // only to check each home's furniture against that home's room frame (properties.ts homeFrames, the 'home'
      // command). In the city the worker builds the frames from the seed itself. A surveyed region has no window and no
      // lots: its copy is the pack.
      const lots = placement && streets ? placement.workplaces : []
      const shopLots = placement && streets ? placement.shops : []
      const homeLots = placement && streets ? placement.homes : []
      const hollow = pack && layout ? hollowLots(pack, layout, lots, shopLots, homeLots) : null
      // The window's transit (region/transit.ts regionTransit): the zebra crossings and the STOL strip the region draws,
      // the pier the page draws and the worker walls (in the plan with the rooms), and the pier's opening through the
      // shore wall. A surveyed region has no window and none of it.
      const transit = pack && layout && streets && hollow ? regionTransit(hollow.pack, layout, streets) : null
      const plan = hollow ? [...hollow.plan, ...(transit?.plan ?? [])] : []
      // The lots whose floors the painted light shows lit (region/paintedLight.ts): the workplaces', whose
      // ceilings hang real fixtures wherever lamps are lit, and the shops' and the homes', which have none.
      const interiors = hollow ? [...hollow.rooms.map(({ cx, cz }) => ({ cx, cz, fixtures: true })), ...[...hollow.shops, ...hollow.homes].map(({ cx, cz }) => ({ cx, cz, fixtures: false }))] : []
      const world = buildWorld(gpu.renderer, options.seed, pack && layout && hollow ? { pack: hollow.pack, layout: { ...layout, floors: hollow.floors }, streets, map: propMap, plan, rooms: hollow.rooms, transit, interiors } : null, lite ? LITE_WORLD : FULL_WORLD)
      // The craft boxes (transit.ts craftBoxesOf): the window's rectangular buildings, the needles and the plan, from the
      // hollowed pack (a building put out of a room's way is no pad), sent to the worker so that it lays the window's
      // VTOL routes and racetrack as the page does.
      const craftBoxes = pack && layout && streets && hollow ? craftBoxesOf(hollow.pack, layout.offset, streets, world.boxes) : null
      // Players 1..3 (split screen) start beside player 0 along the sidewalk (the city's spawn sidewalk runs along z; a
      // region's along its street heading); the realm moves a spawn out of a building lot itself.
      const along = start ? { x: Math.sin(start.heading), z: Math.cos(start.heading) } : { x: 0, z: 1 }
      const spawns: { x: number; z: number }[] = []
      for (let k = 1; k < players; k++) spawns.push({ x: spawn.x + along.x * SPLIT.spawnGap * k, z: spawn.z + along.z * SPLIT.spawnGap * k })
      // The physics realm boots (Rapier, the city's colliders or the region's, the fleet) while this thread sets up quality.
      // Its street-furniture sensors stand where the city's or the window's furniture does (world.sensors; a generated
      // region's page draws its whole map's, world.furniture, which the pole index, the contact pulse and the dissolve
      // read). A lite boot hands it a lighter world: no street-furniture sensors (every worker query excludes sensors and
      // they exchange no contact, so they only cost the broad phase), no ragdoll, and no scheduled craft (nothing on the
      // page draws them yet).
      simBoot = SimClient.create({
        seed: options.seed, cars: options.cars, agents: options.agents, boxes: world.boxes, furniture: lite ? NO_FURNITURE : world.sensors, spawn,
        debug: options.debug === true, region: hollow && layout ? regionPhysics(hollow.pack, layout, transit?.openings ?? []) : null, streets, tracks: options.tracks !== false,
        ragdoll: options.ragdoll !== false && !pack && !lite, craft: !lite,
        ...(spawns.length > 0 && { spawns }),
        ...(lots.length > 0 && { workplaces: lots }),
        ...(craftBoxes && craftBoxes.length > 0 && { craftBoxes }),
        ...(shopLots.length > 0 && { shops: shopLots }),
        ...(homeLots.length > 0 && { homes: homeLots }),
        ...(kernels.plan.from && kernels.plan.from !== 'full' && { crowdKernel: kernels.plan.from }),
      }, undefined, {
        signal: abandon.signal,
        ladder: (step) => {
          kernels.note(step, !boot.hidden)
          if (step.step === 'refused' || step.step === 'lost') console.warn(`[crowd] ${KERNEL_WORDS[step.rung]} ${step.step === 'lost' ? 'took the GPU down' : 'was refused by this GPU'}: ${step.words ?? 'no message'}`)
          if (step.step === 'lost') saidNow()
        },
        // The worker's world stands, its crowd's first reading in: the kernel that runs is what the page remembers of
        // this GPU from here (crowdKernelMemory.ts stood), and a loss after this is no kernel's.
        ready: (meta) => {
          realmUp = true
          kernels.stood(meta.crowdKernel)
          saidNow()
        },
      })
      // A worker whose crowd device was lost under a kernel (simProtocol.ts 'kernel-lost') fails the boot as the page's
      // own loss does: the kernel is kept against this GPU when the page was in front, a reset when it was not. A worker
      // that failed any other way while the GPU went from under the page (its adapter refused, its device handed over
      // lost) failed of that loss: the page's own device says so, a moment later at most, and the loss is what is said.
      const realm = simBoot.then((sim) => sim, async (e: unknown) => {
        saidNow()
        if (failureCode(e) !== 'kernel-lost') {
          const loss = boot.lost ?? liveLoss(await lossOf(gpu.device, LOSS_GRACE_MS))
          if (loss) throw lossError(loss)
          // The worker was handed no adapter while the browser withholds the GPU from this site: the pause, not a
          // browser without WebGPU in workers (the worker's blob: address stays paused even after the browser's own reload).
          throw (failureCode(e) === 'worker-gpu' ? paused('the physics worker') : null) ?? e
        }
        const words = e instanceof Error ? e.message : String(e)
        count(words)
        const last = kernels.last
        const verdict = kernels.verdict ?? (last ? kernels.lost(last.rung, words, !boot.hidden) : null)
        throw verdict ? kernelLostFailure(verdict, kernels.plan) : new WebGPUUnavailableError('gpu-reset', `The GPU device was lost while the city was built: ${words}`, boot.hidden)
      })
      realm.catch(() => {})

      // Start on the tier the device profile suggests (or the one the URL pins), before anything compiles:
      // the first applyQuality decides which shadow variant the materials are built with. Under the cinema camera the
      // governor holds its 24 presented frames as well as the animation frames' 60 FPS floor.
      const range = tierRange(profile, peak)
      const targetMs = options.targetFps > 0 ? 1000 / options.targetFps : undefined
      const pacerMs = options.cinema === false ? undefined : 1000 / CINEMA.fps
      const governor = options.quality === 'auto'
        ? new Governor({ tier: profile.startTier, auto: true, targetMs, pacerMs, lite, hardware, ...range })
        : new Governor({ tier: options.quality, auto: false, targetMs, pacerMs, lite, hardware, ...range })
      // A lite boot built no clustered lighting (LITE_WORLD), so its lamps stay unlit at every tier it could reach, and
      // its crowd is Lite's on Minimal too (governor.ts liteCrowd: a step up adds pixels, not distant dots for near people).
      const mask = (k: QualityKnobs): QualityKnobs => ({ ...(lite ? liteCrowd(k) : k), shadows: k.shadows && options.shadows, post: k.post && options.post, lampLights: lite ? 0 : k.lampLights })
      const first = mask(governor.knobs())
      // In a region without a street window nobody of the procedural crowd is drawn (they walk the procedural grid,
      // kilometres from the region).
      const hidden = (c: CullSettings): CullSettings => (empty ? { ...c, maxDistance: 0 } : c)
      const live: QualityRig['live'] = {
        post: true,
        volumetrics: false,
        ao: 0,
        cull: hidden({ lodDistance: first.lodDistance, nearRadius: first.nearRadius, density: first.crowdDensity, maxDistance: first.maxDistance }),
        crowd: null,
      }
      const targets: QualityTargets = {
        renderer: gpu.renderer, sun: world.sun, basePixelRatio: options.pixelRatio,
        // The drawing buffer stays within the device's largest 2D texture (WebGPU's default 8192: no limits are asked),
        // whatever ?scale and Peak's 1.25 ask (quality.ts pixelRatioFor).
        fit: { maxEdge: gpu.device.limits.maxTextureDimension2D, cssEdge: () => Math.max(1, canvas.clientWidth, canvas.clientHeight) },
        setCrowd: (c) => { live.cull = hidden(c); live.crowd?.setCull(live.cull) },
        setPost: (on) => { live.post = on },
        setVolumetrics: (on) => { live.volumetrics = on },
        setAmbientOcclusion: (taps) => { live.ao = taps },
        setTextureSize: (size) => world.setTextureSize(size),
        setLampLights: (count) => world.setLampLights(count),
        setPropReach: (metres) => world.setPropReach(metres),
        setShadowTaps: (count) => world.setShadowTaps(count),
        setRainStreams: (streams) => world.setRainStreams(streams),
      }
      const applied = first
      applyQuality(applied, targets)

      const view0 = new CrowdView(options.agents, world.matrixMode.globalState)
      onStage('physics')
      const sim = await alive(realm)
      if (sim.meta.agents !== options.agents) throw new Error(`the physics worker simulates ${sim.meta.agents} pedestrians, the page draws ${options.agents}`)
      const view = new FleetView(sim.meta.kind, sim.meta.paint, world.night, world.matrixMode.globalState)
      view.sync(sim.state.poses)
      // The scheduled craft (the realm's craft stream; craftView.ts): the page builds the realm's own network again, from
      // the same seed and boxes (in a region with a street window, the window's network from the same seed, window, craft
      // boxes and bounds: transit.ts windowNetwork), for the loop's deck, the pads and the cars of a set; the view throws
      // when its count is not the realm's. None on a lite boot or in a surveyed region without a window.
      const network = sim.meta.craft > 0 ? (streets && craftBoxes && layout ? windowNetwork(options.seed, streets, craftBoxes, layout.bounds) : buildTrackNetwork(options.seed, world.boxes)) : null
      const craftView = network ? new CraftView(network, sim.meta.craft, world.night, world.matrixMode.globalState, streets ? streets.furniture : undefined) : null
      if (craftView && sim.state.craft) craftView.sync(sim.state.craft)
      // The rigs of the promoted pedestrians (the realm's rig stream; none with the ragdoll off, in a region or on a lite
      // boot). The figures wear them (crowd.ts rigPoses); the capsules are drawn in the figures' place only on
      // ?rigs=capsules, and otherwise stay out of the lit scene (their thirteen meshes would draw nothing, every frame).
      // The ghost view keeps their shapes as proxies either way: it shows the physics, and a fallen person's rig is
      // physics. Without rig slots there is nothing for either.
      const rigView = new RigView(sim.meta.rigSlots, world.matrixMode.globalState)
      rigView.sync(sim.state.rigs)
      view0.rigs(sim.state.rigs)
      const rigShapes = sim.meta.rigSlots > 0 ? rigView.meshes : []
      const rigMeshes = options.rigCapsules ? rigShapes : []
      world.scene.add(...view0.meshes, ...view.bodies, view.wheels, ...rigMeshes)
      // The cars that wear a build (builtCar.ts): an empty group until the operator takes a car whose body style has one.
      const built = new BuiltCars(view, sim.meta.paint, world.night, world.matrixMode.globalState)
      world.scene.add(built.group)
      if (craftView) world.scene.add(...craftView.meshes)
      // The network ghosts (netView.ts): two hidden instanced meshes until a session's poses arrive, compiled with the rest.
      const netView = new NetView()
      world.scene.add(netView.people, netView.cars)
      const ghost = createGhost({ boxes: world.boxes, furniture: world.sensors, suv: sim.meta.suv, crowdPos: view0.pos, agents: options.agents, rigs: rigShapes })
      const chainOf = (samples: 0 | 4): ReturnType<typeof buildPost> =>
        buildPost(gpu.renderer, world.scene, world.camera, options.cinema === false ? null : { resorted: world.resorted }, ghost, { sceneSamples: samples, ao: aoBuilt })
      let { pipeline: post, volumetrics, cinema, vision, ao, release } = chainOf(sceneSamples)

      const w = Math.max(1, canvas.clientWidth), h = Math.max(1, canvas.clientHeight)
      gpu.renderer.setSize(w, h, false)
      world.camera.aspect = w / h
      world.camera.updateProjectionMatrix()
      world.camera.position.set(spawn.x, 1.7, spawn.z + 4)
      world.update(options.startHour, 0, spawn.x, spawn.z)
      // Compile off the critical path, then draw once so three allocates every storage buffer the
      // compute passes share (crowd state, draw lists, indirect draw arguments).
      onStage('shaders')
      await alive(gpu.renderer.compileAsync(world.scene, world.camera))
      onStage('frame')
      // Draw once on BOTH paths (direct and post), so a later quality step that toggles post never compiles a
      // pipeline mid-game; the boot veil hides these frames. They draw inside a validation scope: a draw the browser's
      // WebGPU refuses, or a device lost meanwhile, fails the boot with its own words instead of lifting the veil onto
      // a city that never presents. With post capped off (?post=0, split screen, a lite profile) the chain can never
      // run, so it is not drawn: three then never compiles its passes or the velocity copies of every material.
      // Each path in a scope of its own, so a refusal is blamed on the path that drew it.
      gpu.device.pushErrorScope('validation')
      gpu.renderer.render(world.scene, world.camera)
      const invalid = await gpu.device.popErrorScope()
      stillThere()
      if (invalid) throw new Error(`the first frame failed WebGPU validation: ${invalid.message}`)
      if (options.post) {
        gpu.device.pushErrorScope('validation')
        post.render()
        const refused = await gpu.device.popErrorScope()
        stillThere()
        // A multisampled chain the browser refuses is let go and built again at one sample, then drawn again in a scope
        // of its own: the city boots without the anti-aliasing rather than not at all. Anything else fails the boot.
        if (refused && sceneSamples > 0) {
          console.warn(`[aa] the 4x scene pass failed WebGPU validation (${refused.message}); the chain is rebuilt at 1x`)
          release()
          sceneSamples = 0
          ;({ pipeline: post, volumetrics, cinema, vision, ao, release } = chainOf(sceneSamples))
          gpu.device.pushErrorScope('validation')
          post.render()
          const retry = await gpu.device.popErrorScope()
          stillThere()
          if (retry) throw new Error(`the first frame failed WebGPU validation: ${retry.message}`)
        } else if (refused) throw new Error(`the first frame failed WebGPU validation: ${refused.message}`)
      }
      // The render buffers exist once three has drawn them (above); the worker's first frame goes straight in. The
      // looks (03_Spawn_Agents/look.ts): every body material reads the attribute, so the draws allocated it as well;
      // the cull reads each agent's body from it, setLook writes it.
      const crowdLook = gpuBufferOf(gpu.renderer, view0.look)
      const crowdFigure = gpuBufferOf(gpu.renderer, view0.figure)
      const crowd = await CrowdCull.create(gpu.device, {
        pos: gpuBufferOf(gpu.renderer, view0.pos),
        vel: gpuBufferOf(gpu.renderer, view0.vel),
        pose: gpuBufferOf(gpu.renderer, view0.pose),
        drawArgs: gpuBufferOf(gpu.renderer, view0.drawArgs),
        drawLists: gpuBufferOf(gpu.renderer, view0.drawLists),
        look: crowdLook,
      }, view0.drawTemplate, options.agents, live.cull)
      live.crowd = crowd
      if (sim.state.crowdFrame) crowd.upload(sim.state.crowdFrame)
      if (options.profile) crowd.enableProfiling()
      // A worker fault while the page compiled (SimClient holds it until someone listens) refuses the boot here, and a
      // device lost since the first frame does too: neither may become a city that stands still.
      if (sim.fault !== null) throw new Error(sim.fault)
      stillThere()
      // Why the crowd runs below the full kernel, for the console: a loss remembered (whether the record or the page's
      // own restart address asked for the kernel it left; a record of 'none' whose hold has passed is one too: every
      // kernel was lost here, none refused), the address's own word, the GPU's family (familyKernel), a refusal.
      const ran = sim.meta.crowdKernel
      const remembered = kernels.memory !== null && kernels.memory.from === ran && ran === kernels.plan.from
      const wasNone = kernels.memory?.from === 'none' && kernels.plan.by === 'memory'
      const kernelWhy = ran === 'full' || ran === 'none' ? null
        : (remembered || wasNone) && kernels.memory?.why === 'lost' ? 'lost'
          : kernels.plan.by === 'address' && ran === kernels.plan.from ? 'asked'
            : kernels.plan.by === 'family' && ran === kernels.plan.from ? 'family' : 'refused'
      const kernelKept = kernels.plan.by === 'address' && remembered
      const engine = new Engine({
        canvas, gpu, world, crowd, sim, view, rigView, profile, hardware, hints, post, volumetrics, cinema, vision, sceneSamples, ao, crowdFrameSeconds: view0.frameSeconds, crowdGaze: view0.gazeTarget, crowdRigs: (stream) => view0.rigs(stream), crowdTalk: (who, weight) => view0.talk(who, weight), ghost, options, kernelWhy, kernelKept,
        quality: { governor, targets, applied, mask, live }, places, landmark, streets, start: spawn,
        // What hides a person for talking: a generated region's window buildings (the craft boxes, the plan among them)
        // as well as the world's boxes, which in a region are the plan alone; the city's boxes are its buildings.
        talkBoxes: craftBoxes ?? world.boxes,
        rooms: hollow ? hollow.rooms : workplaces(options.seed),
        // The city's storefronts, hollowed into its boxes by city.ts (storefronts.ts hollowShops), or a generated region's
        // (regionWorld.ts hollowLots; none in a surveyed region), each given the region's own address for its card: the
        // city's arcades name the city's districts, which a region does not have.
        shops: hollow ? hollow.shops.map((s) => (places ? { ...s, arcade: places.place(s.door.x, s.door.z) } : s)) : cityShops(options.seed),
        // The city's homes, hollowed into its boxes by city.ts (properties.ts hollowProperties), or a generated region's
        // (regionWorld.ts hollowLots), each at the address of its doorway: the city's grid there, or the region's streets.
        homes: hollow ? hollow.homes.map((h) => pageHome(h, places ? places.place(h.door.x, h.door.z) : cityAddress(h.door.x, h.door.z), streets?.lane ?? CITY.lane)) : cityHomes(options.seed).map((h) => pageHome(h, cityAddress(h.door.x, h.door.z), CITY.lane)),
        // The code dissolve's crowd amounts: allocated by the draws above like the frame's buffers, written the same way.
        crowdDissolve: gpuBufferOf(gpu.renderer, view0.dissolve),
        crowdLook,
        crowdFigure,
        netView,
        craftView,
        // The cars that wear the operator's builds (builtCar.ts), over the fleet's view.
        built,
      })
      if (start) engine.input.yaw = yawFacing(start.heading)
      return engine
    } catch (e) {
      // The boot is over: a worker still building its world is stopped where it is, and one that stood is closed.
      abandon.abort()
      void simBoot?.then((s) => s.terminate(), () => {})
      // Whatever else failed as the page's device was lost failed because it was lost, and the device may say so a
      // moment after the failure does (asked before the device is let go: releaseGpu destroys it): the loss is what is said.
      const loss = e instanceof WebGPUUnavailableError ? null : boot.lost ?? liveLoss(await lossOf(gpu.device, LOSS_GRACE_MS))
      releaseGpu(gpu)
      // gpuBufferOf names a loss three saw before the page's own handler ran: the same reset, hidden or not.
      if (e instanceof WebGPUUnavailableError && e.code === 'gpu-reset' && !e.background && boot.hidden) {
        throw new WebGPUUnavailableError('gpu-reset', e.message, true)
      }
      if (loss) throw lossError(loss)
      throw e
    } finally {
      over = true
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }

  /**
   * The workplaces as a flat table for a swarm that dispatches by slot (interiors.ts WORKPLACE_TABLE: one row of eight
   * floats per kind slot, kind −1 where this world has no such room), computed once; read from the page as
   * window.__SIM__.engine.workplaceTable (with ?debug). The same array every time: a reader must not write it.
   */
  get workplaceTable(): Float32Array {
    return (this.roomTable ??= workplaceTable(this.rooms))
  }

  /** Every room's stations as a flat table (interiors.ts STATION_TABLE: ROOM.slots × ROOM.stations rows of x, y, z, yaw), computed once. */
  get stationTable(): Float32Array {
    return (this.roomStations ??= stationTable(this.rooms))
  }

  /** The minimap's layer in a region (its water, buildings and streets near a point, then its workplaces, shops and homes
   * over the footprints they were hollowed from, as the city's map draws its own, the homes the player owns filled in go);
   * null in the procedural city. */
  get mapLayer(): ((ctx: CanvasRenderingContext2D, x: number, z: number, radius: number, dark: boolean) => void) | null {
    const p = this.places, rooms = this.rooms, shops = this.shops, homes = this.homes
    return p ? (ctx, x, z, radius, dark) => { p.drawMap(ctx, x, z, radius, dark); drawRooms(ctx, rooms, x, z, dark, radius); drawShops(ctx, shops, x, z, dark, radius); drawHomes(ctx, homes, x, z, dark, this.ownedHomes, radius) } : null
  }

  resize(): void {
    // Under a headset the eye buffers are the session's (three refuses setSize while presenting); the canvas waits.
    if (this.rig.headset) return
    const w = Math.max(1, this.canvas.clientWidth), h = Math.max(1, this.canvas.clientHeight)
    this.gpu.renderer.setSize(w, h, false)
    // A canvas grown past the device's 2D texture limit draws at a lower ratio, and one shrunk back gets its ratio back.
    refitPixelRatio(this.quality.applied, this.quality.targets)
    this.world.camera.aspect = w / h
    this.world.camera.updateProjectionMatrix()
    // Split: the viewports are cut again and every camera takes its rect's aspect (player 1's included).
    if (this.views.length > 1) this.layout()
    // A new projection moves every pixel without anything moving: the next presented frame is a cut (player 1's: the
    // other viewports take the direct path, which keeps no velocity history to smear from).
    this.marked = false
  }

  /** A view record (PlayerView) over its parts; the rect is the whole canvas until layout() cuts it. */
  private viewOf(seat: Seat, camera: PerspectiveCamera, rig: HeadRig, foot: FootControls, drive: DriveControls, sound: AudioFrame, audio: Soundscape): PlayerView {
    const frustum = seat === KEYBOARD_SEAT ? this.frustum : new Frustum()
    const projScreen = seat === KEYBOARD_SEAT ? this.projScreen : new Matrix4()
    const planes = seat === KEYBOARD_SEAT ? this.planes : new Float32Array(24)
    const w = Math.max(1, this.canvas.clientWidth), h = Math.max(1, this.canvas.clientHeight)
    return {
      seat, camera, rig, frustum, projScreen, planes, eye: { x: 0, y: 0, z: 0 }, rect: { x: 0, y: 0, width: w, height: h },
      carHeading: 0, foot, drive, sound, audio, listenerCell: Number.NaN,
    }
  }

  /**
   * Split screen: cuts the canvas into one rect per player (viewports.ts splitScreen, logical pixels; three scales them
   * by the pixel ratio in setViewport/setScissor), gives each camera its rect's aspect, and sets the renderer up for
   * scissored draws: autoClear off (present() clears the whole canvas once, then draws each rect) and the scissor test
   * on. Called at boot and on every resize, never per frame.
   */
  private layout(): void {
    const w = Math.max(1, this.canvas.clientWidth), h = Math.max(1, this.canvas.clientHeight)
    const rects = splitScreen(this.views.length, w, h)
    for (let k = 0; k < this.views.length; k++) {
      const v = this.views[k]
      v.rect = rects[k]
      v.camera.aspect = v.rect.width / v.rect.height
      v.camera.updateProjectionMatrix()
    }
    this.gpu.renderer.autoClear = false
    this.gpu.renderer.setScissorTest(true)
  }

  /** The renderer's viewport and scissor at a view's rect (split screen only; with one player neither is ever set). */
  private frameView(v: PlayerView): void {
    const r = originBottomLeft(v.rect, Math.max(1, this.canvas.clientHeight), ORIGIN_FLIP)
    this.gpu.renderer.setViewport(r.x, r.y, r.width, r.height)
    this.gpu.renderer.setScissor(r.x, r.y, r.width, r.height)
  }

  /** How many local players share the canvas (1..4). */
  get players(): number {
    return this.views.length
  }

  /** Every player's soundscape takes the gesture (App calls this on each click, key and touch): the shared context opens with the first. */
  unlockAudio(): void {
    for (const v of this.views) v.audio.unlock()
    // Six speakers are taken on the output's word for what it has. Said once, with the way back to two: an output
    // that has six channels and two speakers plugged in would otherwise lose the centre and the back without a word.
    if (!this.saidSpeakers && this.audio.speakers === 6) {
      this.saidSpeakers = true
      this.toast('Sound', 'Six speakers: sound comes from all round you. For two channels, add ?speakers=2 to the address.')
    }
  }

  get adapter(): string {
    return this.gpu.adapterInfo
  }

  toast(title: string, body: string): void {
    this.toasts.unshift({ id: this.toastId++, title, body, time: this.simTime })
    if (this.toasts.length > 3) this.toasts.length = 3
    // The page is not seen inside a headset: the wearer's plate says it too.
    if (this.rig.headset) this.wearer.say(title, body, performance.now())
  }

  /**
   * Drawing on or off (Track B's override: the console takes the screen). Off, present() draws nothing and the
   * canvas is cleared once to black; the physics realm, the step requests, the head, the haptics, the audio and the
   * console keep running, and the governor holds its tier (frames without a draw would read as cheap). On again, the
   * first frame drawn is a cut. View-only: nothing reaches the physics realm. Returns the status line the console
   * prints.
   */
  setRendering(on: boolean): string {
    const off = 'off: physics, audio and the console run; nothing is drawn (render on)'
    if (on === this.rendering) return on ? 'on' : off
    this.rendering = on
    if (on) {
      // The shutter has nothing to smear from: the next presented frame is a cut.
      this.marked = false
      return 'on'
    }
    this.gpu.renderer.clear()
    return off
  }

  /**
   * Ghost view on or off: the physics shapes as code over the finished frame (ghost.ts). View-only: nothing reaches
   * the physics realm. It lives in the post chain, so the chain stays on at every tier while it shows. Returns the
   * status line the toast and the console print.
   */
  setGhost(on: boolean): string {
    if (on && this.rig.headset) return 'needs the post-processing chain, which is off under a headset'
    this.ghost.setOn(on)
    this.applyTier()
    if (on && this.views.length > 1) return 'needs the post-processing chain, which is off while the screen is split'
    if (on && !this.options.post && this.options.lite) return 'needs the post-processing chain, which the lite profile turned off (?lite=0 keeps it)'
    if (on && !this.options.post) return 'needs the post-processing chain, which ?post=0 turned off'
    return on ? 'on: every physics shape as code (G to hide)' : 'off'
  }

  /**
   * Rain mode on or off (01_Initialize_World/matrixMode.ts): binary code falling through the city as particles
   * (rainParticles.ts: streams of 0s and 1s in the air round the eye, as many as the tier's budget), every surface gone
   * dark and gridded in world space by its own material (the sky untouched), and in the physics realm the
   * pedestrians' mask reduced to the static world, so people and cars pass through each other while the ground still
   * holds them. The page's uniform and the realm's crowd take the same global state (the uniform is set every frame;
   * the realm is told now). Returns the status line the toast and the console print.
   */
  setMatrix(on: boolean): string {
    // Not in a headset: a point that the falling marks cross was counted flashing up to six times in a second, and there
    // the flash rule allows three with no exemption for how small it is (docs/headset.md, part 5). The session puts it
    // away as it begins and gives it back as it ends (xrHost).
    if (on && this.rig.headset) return 'off: not drawn in a headset'
    // Turned off while a session has it put away: then it is not given back either.
    this.rainKept = false
    this.matrixOn = on
    this.sim.send({ c: 'matrix', on })
    return on ? 'on: binary code falling through the city; people and cars pass through each other (M to leave)' : 'off'
  }

  /**
   * The room the rain keeps out of (rainField.ts RainShelter): the lot of the shop, home or workplace that (x, z) stands
   * inside, or null out of doors. A room is a lot (interiors.ts insideRoom), so the lot's own square stays dry and the
   * rain still falls in the street past its doorway.
   */
  private roomOver(x: number, z: number): RainShelter | null {
    const room = (this.shopHere >= 0 ? this.shops[this.shopHere] : undefined) ?? this.homes.find((h) => insideRoom(h, x, z)) ?? this.rooms.find((r) => insideRoom(r, x, z))
    return room ? { x: room.cx, z: room.cz, halfX: CITY.lotHalf, halfZ: CITY.lotHalf } : null
  }

  /**
   * Writes the rig slot word (slot + 1, or 0) of every agent the newest rig stream lists into crowd.figure's fourth
   * word, clears the word of those handed back since, and pins each worn figure's row in the render copy to its rig's
   * pelvis (the twin's heading kept) so the cull judges the body where it lies; on ?rigs=capsules nobody is pinned
   * (the hide mask covers them). The player's own figure (0) is never promoted.
   */
  private wearRigs(frame: Float32Array | null): void {
    const by = this.rigView.bySlot, at = this.rigView.pelvisXZ, rows = this.wornRows
    const next: number[] = [], slots: number[] = []
    for (let slot = 0; slot < this.rigView.slots; slot++) {
      const agent = by[slot]
      if (!(agent > 0 && agent < this.lookWords.length)) continue
      const k = next.length
      rows[4 * k] = at[2 * slot]
      rows[4 * k + 1] = 0
      rows[4 * k + 2] = at[2 * slot + 1]
      rows[4 * k + 3] = frame && frame.length >= 4 * (agent + 1) ? frame[4 * agent + 3] : 0
      next.push(agent)
      slots.push(slot)
      this.wearSlot(agent, slot + 1)
    }
    for (const agent of this.wornAgents) if (!next.includes(agent)) this.wearSlot(agent, 0)
    this.wornAgents.length = 0
    this.wornAgents.push(...next)
    this.wornSlots.length = 0
    this.wornSlots.push(...slots)
    this.crowd.pin(this.options.rigCapsules ? [] : next, rows)
  }

  private wearSlot(agent: number, word: number): void {
    const at = agent * FIGURE_STRIDE + RIG_SLOT_WORD
    if (this.figureWords[at] === word) return
    this.figureWords[at] = word
    this.gpu.device.queue.writeBuffer(this.crowdFigure, at * 4, this.figureWords, at, 1)
  }

  /**
   * Dresses an agent (0 is the player's own body; a recruit by their pedestrian number) in a look out of the crowd's
   * closed wardrobe (03_Spawn_Agents/look.ts), or null to dress them as the hash does again. The look word, and the
   * figure word with the face word beside it, go to the crowd's page-only storage attributes the way the dissolve
   * amounts do (queue.writeBuffer; view-only: nothing reaches the physics realm, nobody moves for it). Refused (false)
   * for an agent outside the crowd, a look outside the wardrobe, or once the city has stopped; the eye never sees its
   * own body, but its shadow, the cull's body choice and every other viewer do.
   */
  setLook(agent: number, look: Look | null): boolean {
    if (this.halted || this.disposed) return false
    if (!Number.isInteger(agent) || agent < 0 || agent >= this.lookWords.length) return false
    const word = look === null ? LOOK_NONE : validateLook(look) === null ? -1 : packLook(look)
    if (word < 0) return false
    const genome = look === null ? null : packGenome(look)
    const at = agent * FIGURE_STRIDE
    this.lookWords[agent] = word
    // The genome's words 1 to 3 (the figure, face and wardrobe words) first, the rig slot word kept, then words 4 on.
    for (let w = 1; w < LOOK_WORDS; w++) this.figureWords[at + (w < 4 ? w - 1 : w)] = genome === null ? 0 : genome[w]
    this.gpu.device.queue.writeBuffer(this.crowdLook, agent * 4, this.lookWords, agent, 1)
    this.gpu.device.queue.writeBuffer(this.crowdFigure, at * 4, this.figureWords, at, FIGURE_STRIDE)
    // The player's own body sets the first-person eye: a taller look sees over the crowd, a shorter one looks up at
    // it, and a heel lifts it as it lifts the body (head.ts eyeHeightFor; the hash's body keeps the reference eye).
    if (agent === PLAYER_INDEX) this.rig.setEyeHeight(look === null ? eyeHeightFor(1) : eyeHeightFor(heightScale(look), heelRiseOf(look)))
    return true
  }

  /** The look an agent was dressed in (setLook), or null while the hash dresses them (or for no such agent). */
  lookOf(agent: number): Look | null {
    if (!Number.isInteger(agent) || agent < 0 || agent >= this.lookWords.length) return null
    const at = agent * FIGURE_STRIDE, f = this.figureWords
    return unpackGenome([this.lookWords[agent], f[at], f[at + 1], f[at + 2], ...f.subarray(at + 4, at + FIGURE_STRIDE)])
  }

  /**
   * The page's network client (10_Network/netClient.ts), handed in once by App like the mind: the engine never builds
   * or connects one. Nothing is sent until `net.join`. A peer's voice the client reports is attached to player 1's
   * soundscape (audio.ts attachPeer) under the peer's name and placed at their pose every frame. A second call
   * replaces the first: its session is left and its voices let go.
   */
  setNet(client: NetHost): void {
    if (this.netClient === client) return
    this.netUnvoice?.()
    try { this.netClient?.leave() } catch { /* the old socket may be gone */ }
    this.netLetGo('replaced')
    this.netClient = client
    this.netSeen = client.status
    this.netUnvoice = client.onVoice((id, stream) => {
      if (this.netClient !== client || this.halted || this.disposed) return
      const voice = this.audio.attachPeer(stream, id, this.netName(id))
      this.netVoices.get(id)?.voice.detach()
      if (voice) this.netVoices.set(id, { voice, since: this.simTime })
      else this.netVoices.delete(id)
    })
  }

  /**
   * The console's hold on the session (NetControls): join a room by its address and the operator's session token
   * under the name the Concierge was given ('Visitor' until then), leave it, or read it. Built once, frozen.
   */
  get net(): NetControls {
    if (this.netControls) return this.netControls
    this.netControls = Object.freeze({
      join: (url: string, token: string) => new Promise<string>((resolve, reject) => {
        const c = this.netClient
        if (!c) { reject(new Error('no network client on this page')); return }
        if (this.halted || this.disposed) { reject(new Error('the city has stopped')); return }
        if (this.netJoin) { reject(new Error('a join is already under way')); return }
        // The room's authority holds the procedural city of a seed and its fleet on the track network (10_Network/
        // mirror.node.ts, garage.node.ts); a surveyed region has no mirror yet, and street-hopping traffic no plan.
        if (this.places) { reject(new Error('the room holds the procedural city; open the page without ?region=on to join')); return }
        if (this.options.tracks === false) { reject(new Error('the room holds the fleet on the track network; open the page without ?tracks=0 to join')); return }
        // Whatever the last session left (its end may not have been seen yet): a new session starts from nothing.
        this.netLetGo('a new session')
        const world = `city/${this.options.seed >>> 0}/${this.sim.meta.suv.length}`
        const why = c.connect(url, token, this.playerName.trim() || NET.defaultName, world)
        if (why !== null) { reject(new Error(why)); return }
        this.netUrl = url
        this.netDropped = 0
        this.netSeen = c.status
        this.netJoin = { resolve, reject }
      }),
      leave: () => {
        const c = this.netClient
        if (!c || c.status === 'idle' || c.status === 'closed') return 'no session'
        c.leave()
        this.netLetGo(c.reason ?? 'left')
        return `left ${this.netUrl ?? 'the room'}`
      },
      status: (): NetReport => {
        const c = this.netClient
        return {
          state: c ? c.status : 'idle', url: this.netUrl, id: c ? c.id : 0, peers: this.netPeers.length, dropped: this.netDropped,
          pending: c ? c.pending().length : 0, voices: this.netVoices.size, reason: c ? c.reason : null,
          corrections: c ? c.corrections : 0, corrected: c ? c.corrected : null,
        }
      },
    })
    return this.netControls
  }

  /**
   * A chat line from the room (NetClientOptions.onChat, after the core's 14A screen and App's second one): a caption
   * in the peer's name, placed where the room has them (nowhere if their pose has not arrived), read as speech is.
   * Nothing is spoken aloud and nothing reaches the physics realm.
   */
  netChat(from: number, name: string, text: string): void {
    if (!this.captionsOn || this.halted || this.disposed) return
    const at = this.netPeers.find((p) => p.id === from)
    const e = { kind: 'peer' as const, source: from, x: at ? at.x : Number.NaN, z: at ? at.z : Number.NaN, t: this.audio.clock, text, label: name, agent: from }
    this.captions.push({ ...e, phase: 'start' }, this.rig.pose)
    this.captions.push({ ...e, phase: 'stop' }, this.rig.pose)
  }

  /**
   * A ping from the room (NetClientOptions.onPing): cued where it landed for every player and captioned through the
   * cue's own event ('[ping: Ada: go there]'). It goes on no board here and asks nobody over: a remote ping is heard
   * and read, never acted on by this page's recruits.
   */
  netPing(from: number, kind: PingKind, x: number, _y: number, z: number): void {
    if (this.halted || this.disposed || !PING_KINDS.includes(kind) || !Number.isFinite(x + z)) return
    this.audio.cuePing(x, z, `${this.netName(from)}: ${PING_WORDS[kind]}`)
    for (let k = 1; k < this.views.length; k++) this.views[k].audio.cuePing(x, z)
  }

  /** A peer's name as the room last gave it, else 'player N'. */
  private netName(id: number): string {
    return this.netPeers.find((p) => p.id === id)?.name ?? `player ${id}`
  }

  /**
   * One frame of the session: the client's state watched (a join settled on the room's welcome or the socket's end,
   * a change toasted), then, while joined, the newest realm step reported as a move (player 1's: paired in received()
   * with the request that ran it), a new correction from the room applied (a teleport to the truth, queued for the next
   * step request, whose state is the first under that correction), and the room's poses read, carried forward to now.
   * Between sessions nothing is drawn or placed.
   */
  private netFrame(): void {
    const c = this.netClient
    if (!c) return
    const state = c.status
    if (state !== this.netSeen) {
      this.netSeen = state
      if (state === 'joined') {
        // Player 1 walks and drives as the room's authority does (simCore.ts 'room'): ahead of the welcome's teleport,
        // and of anything the player queued before it.
        this.sim.send({ c: 'room', on: true }, true)
        this.netRoom = true
        // The room's authority knows only the city's own boxes, and the realm switches every home's pieces off: furnishing
        // ends, the homes are drawn again without pieces (their finishes stay), and the realm's copy of each home's
        // solids is forgotten, since a 'home' still queued behind the room's start is refused there. Leaving sends them all.
        this.endFurnish()
        this.homeSent.fill(null)
        this.redrawHomes()
        this.netJoin?.resolve(`joined ${this.netUrl ?? 'the room'} as player ${c.id}`)
        this.netJoin = null
        this.toast('Network', `joined as player ${c.id}`)
      } else if (state === 'closed') {
        const why = c.reason ?? 'closed'
        // A default room refuses a lite page's smaller fleet by its world name without a reply, so that join ends in the
        // host's join timeout: the console's line names the likely cause rather than the bare timeout.
        const hint = why === 'join timeout' ? liteJoinHint(this.options.lite, this.options.carsDefaulted, this.sim.meta.suv.length) : ''
        this.netJoin?.reject(new Error(why + hint))
        this.netJoin = null
        this.netLetGo(why)
        this.toast('Network', `session ended: ${why}`)
      }
    }
    if (state !== 'joined') return
    const m = this.netMove
    this.netMove = null
    // Dropped: a step the room could not have kept (run before a correction was applied, or unreadable); a step held
    // for the next input or with nothing to say is not.
    if (m) {
      const done = c.move(m)
      if (done === 'stale' || done === 'refused') this.netDropped++
    }
    // The room's truth, once per correction: at the wheel the car in the room's state (the realm builds it again from
    // those numbers, as the room did), on foot player 1 put down there (the realm leaves a car for it).
    const fix = c.correction()
    if (fix && fix.fix > this.netFix) {
      this.netFix = fix.fix
      // Ahead of anything the player queued meanwhile (an E pressed on this frame): it then acts on the truth, and the
      // door it takes is reported against the truth (simProtocol.ts doorOf).
      // On foot at the truth's own height: put down where the room has the capsule standing, so nothing hops.
      this.sim.send(fix.car ? { c: 'netCar', i: fix.car.index, state: fix.car.state } : { c: 'teleport', x: fix.x, z: fix.z, y: fix.y }, true)
      if (fix.fix > 1 && !fix.drift) this.toast('Network', 'the room put you back where it has you')
    }
    // A drift the room kept on foot: the live body carried by it, nothing rewound (netClient.ts drift). After any
    // teleport above, so a correction in the same frame still wins.
    const drift = c.drift()
    if (drift) {
      this.netShift = drift.epoch
      this.sim.send({ c: 'shift', dx: drift.x, dy: drift.y, dz: drift.z }, true)
    }
    this.netPeers = c.poses(performance.now())
    // A voice whose player is no longer in the room (or never arrived) is let go after the grace.
    if (this.netVoices.size > 0) {
      for (const [id, v] of this.netVoices) {
        if (this.simTime - v.since >= NET.voiceGraceS && !this.netPeers.some((p) => p.id === id)) {
          v.voice.detach()
          this.netVoices.delete(id)
        }
      }
    }
  }

  /**
   * A realm state as the room's move: the door player 1 took this step, if any; on foot the walking velocity the
   * request asked for and the capsule the step left; at the wheel the command the car ran and the chassis; the
   * substeps it ran; the correction the request carried out.
   */
  private netMoveOf(s: StepState): NetMove {
    const sent = this.netSent
    const door = doorOf(s.events)
    const n = s.physics.steps
    if (s.driving >= 0) {
      const p = s.poses, o = s.driving * POSE.stride
      const at = { x: p[o + POSE.x], y: p[o + POSE.y], z: p[o + POSE.z] }
      return { mode: 'drive', x: 0, z: 0, ...(s.wheels && { wheels: s.wheels }), n, heading: p[o + POSE.heading], at, fix: sent.fix, shift: sent.shift, ...(door && { door }) }
    }
    const a = s.avatar
    return { mode: 'foot', x: sent.x, z: sent.z, n, heading: this.foot.heading, at: { x: a.x, y: a.y, z: a.z }, fix: sent.fix, shift: sent.shift, ...(door && { door }) }
  }

  /** The session over: no poses drawn or placed, every peer voice let go, a join still waiting told why, the room mode off. */
  private netLetGo(why: string): void {
    const inRoom = this.netRoom
    if (this.netRoom && !this.halted && !this.disposed) this.sim.send({ c: 'room', on: false }, true)
    this.netRoom = false
    // Out of the room the homes' pieces come back: drawn again, and every home's solids sent behind the room's end (the
    // realm keeps a set it already had, so sending it again changes nothing).
    if (inRoom) { this.redrawHomes(); this.sendHomes() }
    this.netPeers = NO_PEERS
    this.netMove = null
    this.netFix = 0
    this.netSent.fix = 0
    this.netShift = 0
    this.netSent.shift = 0
    for (const v of this.netVoices.values()) v.voice.detach()
    this.netVoices.clear()
    this.peerPlaces.length = 0
    this.netJoin?.reject(new Error(why))
    this.netJoin = null
  }

  /** Where each peer with a voice stands, for AudioFrame.peers: their pose, the walls from this head, and their room (by 2 m cell). */
  private placePeers(): AudioFrame['peers'] {
    const out = this.peerPlaces
    let n = 0
    for (const p of this.netPeers) {
      if (!this.netVoices.has(p.id)) continue
      const slot = out[n] ?? (out[n] = { id: 0, x: 0, z: 0, walls: 0, room: undefined, cell: Number.NaN })
      const cell = this.places ? Number.NaN : cellOf(p.x, p.z)
      if (slot.id !== p.id || cell !== slot.cell) {
        slot.cell = cell
        slot.room = Number.isNaN(cell) ? undefined : roomAt(this.world.boxes, p.x, p.z)
      }
      slot.id = p.id; slot.x = p.x; slot.z = p.z
      slot.walls = this.wallsTo(p.x, p.z)
      n++
    }
    out.length = n
    return out
  }

  /** The city's one landmark (The Spire in the generated metropolis; the tallest tower of a surveyed region), or null in the procedural city. */
  landmark(): Landmark | null {
    return this.landmarkAt
  }

  /** The map's indoor workplaces (interiors.ts), read-only: the first walk's indoor stage reads where they are; empty in a surveyed region. */
  workplaces(): readonly Workplace[] {
    return this.rooms
  }

  /** Where pedestrian `agent` stands in the newest reading (a recruit's measured place), else where the player's body is. */
  private standingOf(agent: number): { x: number; z: number; isPlayer: boolean } {
    const st = this.sim.state
    const r = st.recruits.find((v) => v.agent === agent)
    if (r && Number.isFinite(r.x + r.z)) return { x: r.x, z: r.z, isPlayer: false }
    return { x: st.avatar.x, z: st.avatar.z, isPlayer: true }
  }

  /** The place under a point in the city's own words: a region's street corner, or the procedural city's district. */
  private placeOf(x: number, z: number): string {
    return this.places ? this.regionPlace(x, z) : districtName(x, z)
  }

  /**
   * What pedestrian `agent` has around them this moment, in one plain sentence (08_Swarm/shortTerm.ts): the place,
   * the landmark and how far, the nearest car and its paint, the people close by, the clock. Read from the page's own
   * copies (the newest state, the fleet's paint); nothing is asked of the physics realm.
   */
  private surroundingsOf(agent: number): string | null {
    const st = this.sim.state
    const at = this.standingOf(agent)
    const l = this.landmarkAt
    const car = this.nearestCar(at.x, at.z, 40)
    const o = car * POSE.stride
    let people = 0
    for (const r of st.recruits) if (r.agent !== agent && r.arrived && Number.isFinite(r.x + r.z) && Math.hypot(r.x - at.x, r.z - at.z) < 8) people++
    const toPlayer = at.isPlayer ? 0 : Math.hypot(st.avatar.x - at.x, st.avatar.z - at.z)
    const d = this.sun.daylight
    return describeSurroundings({
      place: this.placeOf(at.x, at.z),
      landmark: l ? { name: l.name, metres: Math.hypot(l.x - at.x, l.z - at.z) } : null,
      car: car >= 0 ? { colour: paintWord(this.sim.meta.paint[car] ?? Number.NaN), metres: Math.hypot(st.poses[o + POSE.x] - at.x, st.poses[o + POSE.z] - at.z) } : null,
      people,
      withPlayer: toPlayer < 4,
      clock: formatClock(this.hours),
      daylight: d >= 0.35 ? 'day' : d >= 0.1 ? 'dusk' : 'night',
    })
  }

  /** The swarm's here and now for the operator tier (operator.ts Awareness): its contexts read from this page's copies, its moments kept here. */
  private awareness(): Awareness {
    return Object.freeze({
      context: (agent: number): AgentContext | null => ({ agent, identity: this.identityOf?.(agent) ?? null, surroundings: this.surroundingsOf(agent), doing: this.people.sentence(agent), recent: this.moments.recent(agent) }),
      remember: (agent: number, who: string, what: string): void => {
        const at = this.standingOf(agent)
        this.moments.remember(agent, { who, what, where: this.placeOf(at.x, at.z), at: this.simTime, clock: formatClock(this.hours) })
      },
    })
  }

  /**
   * Opens the catalogue of the shop the avatar stands in, through the host (onBrowse), on foot. `interact` is the E
   * key's (and the pad's south button's) ask: then a car in reach keeps the press for its door. Returns whether it did.
   */
  browse(interact = false): boolean {
    const st = this.sim.state
    if (this.halted || this.disposed || !this.onBrowse || st.driving >= 0) return false
    const i = shopAt(this.shops, st.avatar.x, st.avatar.z)
    if (i < 0 || (interact && this.nearestCar(st.avatar.x, st.avatar.z, ENTER_RANGE) >= 0)) return false
    // The catalogue is the page's: opened under a headset it would hold the wearer's controls where they cannot see why.
    if (this.rig.headset) { this.toast('Shop', 'Its catalogue opens on the page, not in the headset.'); return false }
    this.onBrowse(i)
    return true
  }

  /**
   * The mirror camera for shop `index`'s catalogue, or null to give the eye back to the head. Opening it steps the
   * avatar onto the shop's fitting spot, facing the doorway, where nothing is within the orbit (storefronts.ts SHOP);
   * the camera starts on the doorway's side, looking at the body's front. Returns whether it opened (only inside that
   * shop, on foot, without a headset, and never in a network room: the room did not make the step onto the fitting
   * spot and would put the player back, so there the card opens in first person).
   */
  setShowroom(index: number | null): boolean {
    if (index === null) { this.showroom = null; return true }
    const shop = this.shops[index]
    const st = this.sim.state
    if (!shop || this.netRoom || st.driving >= 0 || this.rig.headset || shopAt(this.shops, st.avatar.x, st.avatar.z) !== index) return false
    const f = shop.fitting
    this.sim.send({ c: 'teleport', x: f.x, z: f.z })
    // The body faces where the head looks turned about (avatarHeading = yaw + π), so the head looks back into the shop.
    this.input.yaw = Math.atan2(Math.sin(f.yaw + Math.PI), Math.cos(f.yaw + Math.PI))
    this.input.pitch = 0
    this.showroom = { shop: index, angle: f.yaw }
    return true
  }

  /** The build body style `kind`'s car wears: the one tried on in the Garage card, else the kept one, else none. */
  private buildFor(kind: VehicleKind['id']): Build | null {
    return this.tryBuild && this.tryBuild.kind === kind ? this.tryBuild.build : this.garage[kind] ?? null
  }

  /**
   * The operator's builds from now on (garageStore.ts Garage: one a body style), and the build tried on in the Garage
   * card, if any (worn in the kept one's place, never saved). The car at the wheel and every car that already wears a
   * build put theirs on at once; a body style whose build is stock, or has none, is the fleet's own again.
   */
  setGarage(garage: Garage, trying: { kind: VehicleKind['id']; build: Build } | null = null): void {
    this.garage = garage
    this.tryBuild = trying
    if (this.disposed) return
    const st = this.sim.state, kinds = this.sim.meta.kind
    for (let k = 0; k < this.view.bodies.length; k++) {
      const worn = this.built.carOf(k)
      const car = st.driving >= 0 && this.view.kindOf[st.driving] === k ? st.driving : worn
      if (car < 0) continue
      if (worn >= 0 && worn !== car) this.built.dress(worn, null)
      this.built.dress(car, this.buildFor(kindOf(kinds[car]).id))
    }
    // Drawn at once, whatever the realm's next state: the fleet's own meshes first, then the built cars over them.
    this.view.sync(st.poses)
    this.built.sync(st.poses)
  }

  /** The car the Garage works on: the one at the wheel, with its body style, the build it wears and whether it stands still; null on foot. */
  garageCar(): { index: number; kind: VehicleKind['id']; build: Build | null; stopped: boolean } | null {
    const st = this.sim.state, car = st.driving
    if (this.disposed || car < 0) return null
    return { index: car, kind: kindOf(this.sim.meta.kind[car]).id, build: this.built.buildOf(car), stopped: Math.abs(st.poses[car * POSE.stride + POSE.speed]) < GARAGE_ORBIT.stopped }
  }

  /**
   * Asks the host for the Garage card (onGarage): B at the wheel, the HUD's chip, the Menu's item. It opens at the
   * wheel of a car that stands still: on foot, or with the car still moving, a toast says what to do first. Never in
   * a headset, where nothing would show the card. Returns whether it asked.
   */
  openGarage(): boolean {
    if (this.halted || this.disposed || !this.onGarage || this.rig.headset) return false
    const car = this.garageCar()
    if (!car) { this.toast('Garage', 'Take the wheel of a parked car first.'); return false }
    if (!car.stopped) { this.toast('Garage', 'Stop the car first.'); return false }
    this.onGarage()
    return true
  }

  /**
   * The Garage's camera on (it circles the car at the wheel) or off (the eye goes back to the seat). Returns whether
   * it is on: only at the wheel, and never under a headset.
   */
  setCarShow(on: boolean): boolean {
    if (!on) { this.carShow = null; return false }
    const st = this.sim.state, car = st.driving
    if (this.disposed || car < 0 || this.rig.headset) { this.carShow = null; return false }
    // It starts off the car's front corner, on the driver's side, where the paint, a wheel and the nose all show.
    if (!this.carShow || this.carShow.car !== car) this.carShow = { car, angle: st.poses[car * POSE.stride + POSE.heading] + 0.7, lift: GARAGE_ORBIT.start, radius: 0, idle: GARAGE_ORBIT.rest }
    return true
  }

  /**
   * Where on the screen the Garage's camera keeps the car: `x` across and `y` up from the middle, each −1 … 1 of the
   * half screen (the card tells it the middle of the room it leaves: left of a card that stands on the right, above
   * one that stands at the bottom of a phone). Held to ±0.6, so the car never leaves the picture.
   */
  frameCarShow(x: number, y: number): void {
    this.garageFrame.x = Number.isFinite(x) ? Math.min(0.6, Math.max(-0.6, x)) : 0
    this.garageFrame.y = Number.isFinite(y) ? Math.min(0.6, Math.max(-0.6, y)) : 0
  }

  /** Turns the Garage's camera by hand: `turn` radians round the car and `lift` metres up; its own turn then rests a while. */
  turnCarShow(turn: number, lift = 0): void {
    const lot = this.carShow
    if (!lot || !Number.isFinite(turn) || !Number.isFinite(lift)) return
    lot.angle += turn
    lot.lift = Math.min(GARAGE_ORBIT.lift[1], Math.max(GARAGE_ORBIT.lift[0], lot.lift + lift))
    lot.idle = 0
  }

  /**
   * How much farther out than GARAGE_ORBIT.radii the Garage's camera stands: 1 where the room the card leaves shows a
   * car's length from the farthest of them (a desktop, a phone on its side), more where it does not (a phone held
   * upright sees a third of the width at the same distance), never more than GARAGE_ORBIT.fit allows.
   */
  private garageFit(): number {
    const cam = this.world.camera
    const across = Math.tan((cam.fov * Math.PI) / 360) * cam.aspect * (1 - Math.abs(this.garageFrame.x))
    return Math.min(GARAGE_ORBIT.fit[1], Math.max(1, GARAGE_ORBIT.fit[0] / Math.max(1e-3, across)))
  }

  /**
   * How far the Garage's camera stands from its car this frame: the farthest of GARAGE_ORBIT.radii with no wall
   * between the car and the eye (audio.ts wallsBetween), taken at once when it is nearer than
   * now and eased out to when it is farther, so a wall never comes between and the view never jumps away.
   */
  private garageReach(lot: { car: number; angle: number; lift: number; radius: number }, poses: Float32Array, dt: number): void {
    // What hides a person hides the car: the same boxes the talk layer asks (a region's window buildings among them).
    const o = lot.car * POSE.stride, from = this.garageFrom, to = this.garageTo, walls = this.talkBoxes
    const reach = kindOf(this.sim.meta.kind[lot.car]).scale[0] * this.garageFit()
    from.x = poses[o + POSE.x]; from.y = poses[o + POSE.y] + 0.6; from.z = poses[o + POSE.z]
    const radii = GARAGE_ORBIT.radii
    let clear = radii[radii.length - 1] * reach
    for (let i = 0; i < radii.length; i++) {
      const d = radii[i] * reach
      to.x = from.x + Math.sin(lot.angle) * d; to.y = poses[o + POSE.y] + garageLift(lot.lift, d, reach); to.z = from.z + Math.cos(lot.angle) * d
      if (wallsBetween(walls, from, to, 1) === 0) { clear = d; break }
    }
    lot.radius = lot.radius <= 0 || clear < lot.radius ? clear : Math.min(clear, lot.radius + (clear - lot.radius) * Math.min(1, GARAGE_ORBIT.ease * dt))
  }

  /** The Garage's camera for this draw: its eye on the orbit and the car's centre it looks at; null in first person. */
  private garageEye(poses: Float32Array): { eye: { x: number; y: number; z: number }; at: { x: number; y: number; z: number } } | null {
    const lot = this.carShow
    if (!lot || lot.radius <= 0) return null
    const o = lot.car * POSE.stride, v = this.garageView
    const x = poses[o + POSE.x], y = poses[o + POSE.y], z = poses[o + POSE.z]
    v.eye.x = x + Math.sin(lot.angle) * lot.radius; v.eye.y = y + garageLift(lot.lift, lot.radius, kindOf(this.sim.meta.kind[lot.car]).scale[0] * this.garageFit()); v.eye.z = z + Math.cos(lot.angle) * lot.radius
    // It looks past the car by as much as puts the car's centre at the frame's place on the screen: along the view's
    // own right (level) and up, by the frame's share of the half picture at the car's distance.
    const cy = y + 0.1
    const fx = x - v.eye.x, fy = cy - v.eye.y, fz = z - v.eye.z
    const d = Math.hypot(fx, fy, fz), flat = Math.hypot(fx, fz)
    const cam = this.world.camera
    const tanV = Math.tan((cam.fov * Math.PI) / 360), tanH = tanV * cam.aspect
    const across = this.garageFrame.x * d * tanH, up = this.garageFrame.y * d * tanV
    // Right is (−fz, 0, fx) / flat; up is right × forward.
    const rx = flat > 1e-6 ? -fz / flat : 1, rz = flat > 1e-6 ? fx / flat : 0
    const ux = (-rz * fy) / d, uy = (rz * fx - rx * fz) / d, uz = (rx * fy) / d
    v.at.x = x - rx * across - ux * up; v.at.y = cy - uy * up; v.at.z = z - rz * across - uz * up
    return v
  }

  /**
   * Opens the doorstep card of the home the avatar stands in, through the host (onHome), on foot: browse()'s rule, so
   * `interact` (the E key's and the pad's south button's ask) leaves the press to a car in reach. Never in a headset:
   * the card is the page's, and nothing in the headset would show it. Returns whether it did.
   */
  openHome(interact = false): boolean {
    const st = this.sim.state
    if (this.halted || this.disposed || !this.onHome || st.driving >= 0) return false
    const h = this.homeRoomAt(st.avatar.x, st.avatar.feetY, st.avatar.z)
    if (h < 0 || (interact && this.nearestCar(st.avatar.x, st.avatar.z, ENTER_RANGE) >= 0)) return false
    if (this.rig.headset) { this.toast('Home', 'Its card opens on the page, not in the headset.'); return false }
    this.onHome(h)
    return true
  }

  /**
   * The room whose home the avatar stands in, (x, z) with the feet at `feetY`: the hall's property index, or its sky
   * floor's room (7 or 8) once the feet are over half the floor's height (nothing in a hall stands that high, and a
   * floor is at least 60 m up); −1 outside every home.
   */
  private homeRoomAt(x: number, feetY: number, z: number): number {
    const home = homeAt(this.homes, x, z)
    const sky = this.homes.find((h) => h.home === home)?.sky
    return sky && feetY > sky.y / 2 ? skyRoom(home) : home
  }

  /** The home room `room` is in, when this map has that room (a sky floor only where its home has one). */
  private homeOfRoom(room: number): PageHome | undefined {
    return this.homes.find((h) => h.home === deedOf(room) && (room === h.home || h.sky !== null))
  }

  /** The floor room `room` stands on, m: a sky floor's height, else `hall` (the homes' floor: homeBase). */
  private roomBase(room: number, hall = this.homeBase): number {
    return room === deedOf(room) ? hall : this.homeOfRoom(room)?.sky?.y ?? hall
  }

  /**
   * The doorstep card of room `home` (a hall's property index, or a sky floor's 7 or 8) open, or null for none. While one is open the avatar is held
   * still: each frame drops every queued action after the poll and zeroes the walk (a pad's edges queue and its stick
   * walks even while the host suspends the game's input). Returns whether it took: only while the avatar stands in that
   * home, on foot, out of a headset (the card would not show there), in a city that runs; closing always takes.
   * `furnish` asks for the card's furnishing view as well: it begins only where furnishRefusal allows it (the card
   * stays the deed's otherwise, with the reason), keeps the look's yaw to give back when it ends, and ends with the
   * card, on a card asked for without it, and as soon as it is refused (frame()).
   */
  setHomeCard(home: number | null, furnish = false): boolean {
    if (home === null || !furnish || home !== this.furnishHome || this.furnishRefusal(home) !== null) this.endFurnish()
    if (home === null) {
      if (this.homeCard !== null) this.drainNext = true
      this.homeCard = null
      return true
    }
    const st = this.sim.state
    if (this.halted || this.disposed || st.driving >= 0 || this.rig.headset || this.homeRoomAt(st.avatar.x, st.avatar.feetY, st.avatar.z) !== home) { this.homeCard = null; return false }
    this.homeCard = home
    if (furnish && this.furnishHome === null && this.furnishRefusal(home) === null) this.beginFurnish(home)
    return true
  }

  /**
   * Why furnishing room `home` (a hall's property index, or a sky floor's 7 or 8) is refused now, in the words the card
   * shows, or null when it is allowed. Refused in a network room (its authority replays the player's walk against the
   * city's own boxes and knows nothing of the furniture), in a headset (the plan is drawn on the page), at the wheel,
   * outside that room, and for a room whose deed the player does not own (setFurnishings' deeds).
   */
  furnishRefusal(home: number): string | null {
    const st = this.sim.state
    if (this.halted || this.disposed) return 'The city has stopped'
    if (this.netRoom) return 'Furnishing waits until you leave the shared room: it replays your walk and does not know your furniture'
    if (this.rig.headset) return 'Furnishing waits until the headset is off: the plan is drawn on the page'
    if (st.driving >= 0) return 'Furnishing waits until you step out of the car'
    if (this.homeRoomAt(st.avatar.x, st.avatar.feetY, st.avatar.z) !== home) return 'Furnishing happens inside the home: walk in first'
    if (((this.homeDeeds >>> deedOf(home)) & 1) !== 1) return 'Only the owner furnishes a home: buy or claim the deed first'
    return null
  }

  /** Whether a home is being furnished (setHomeCard with `furnish`, allowed): the draft camera draws and pickCell answers. */
  get furnishing(): boolean {
    return this.furnishHome !== null
  }

  /** Furnishing home `home` begins: the look (yaw and pitch) kept to hold and give back, and the card's draft drawn if it is this home's. */
  private beginFurnish(home: number): void {
    this.furnishHome = home
    this.furnishYaw = this.input.yaw
    this.furnishPitch = this.input.pitch
    this.pickHome = -1
    this.redrawHomes()
  }

  /** Furnishing ends (nothing to do when it is not on): the look given back, the ghost and the cursor gone, no picking. */
  private endFurnish(): void {
    if (this.furnishHome === null) return
    this.furnishHome = null
    this.input.yaw = this.furnishYaw
    this.input.pitch = this.furnishPitch
    this.pickHome = -1
    this.redrawHomes()
  }

  /** The homes the player owns, one bit per property index (bit i: deed 224 + i), for the HUD and the minimaps. */
  setOwnedHomes(mask: number): void {
    this.ownedHomes = Number.isInteger(mask) ? mask & 0x7f : 0
  }

  /**
   * Takes the avatar to home `home` (its property index): onto its arrival spot on the sidewalk in front of the doorway,
   * looking in through it (avatarHeading = yaw + π). Refused when the city has stopped, at the wheel, when the home is
   * not in this map, and in a network room, where the room replays only the steps it saw and would put the player back.
   * Returns whether it went.
   */
  goHome(home: number): boolean {
    const h = this.homes.find((x) => x.home === home)
    if (!h || this.halted || this.disposed || this.netRoom || this.sim.state.driving >= 0) return false
    this.sim.send({ c: 'teleport', x: h.arrival.x, z: h.arrival.z })
    const d = doorDir(h.side)
    this.input.yaw = Math.atan2(d.x, d.z)
    this.input.pitch = 0
    return true
  }

  /**
   * Where home `home` (its property index) stands, for a deed's row: `line` is its address and how far and which way it
   * lies from the player ('9th Ave & 12th St, 330 m west'), and `why` says why Go home cannot take the player there now
   * (in a network room, or the home is not in this map), else null.
   */
  homeWhere(home: number): { line: string; why: string | null } {
    const h = this.homes.find((x) => x.home === home)
    if (!h) return { line: '', why: 'stands in the city, not in this map' }
    const st = this.sim.state
    const o = st.driving * POSE.stride
    const x = st.driving >= 0 ? st.poses[o + POSE.x] : st.avatar.x, z = st.driving >= 0 ? st.poses[o + POSE.z] : st.avatar.z
    return { line: `${h.address}, ${wayTo(x, z, h.door.x, h.door.z)}`, why: this.netRoom ? 'not in a shared room: walk there' : null }
  }

  /**
   * The sky floor of room `room`'s home for the card (homeView.ts FloorWhere): whether the ride from `room` goes up (from
   * the hall) or down, how far up the floor is, and why the ride cannot go now (floorRefusal); null when that home has
   * no sky floor in this map (a region, or a home without one).
   */
  floorWhere(room: number): FloorWhere | null {
    const h = this.homeOfRoom(skyRoom(deedOf(room)))
    if (!h?.sky) return null
    const st = this.sim.state, up = room === h.home
    const why = floorRefusal({ stopped: this.halted || this.disposed, floor: true, shared: this.netRoom, up, driving: st.driving >= 0, inside: this.homeRoomAt(st.avatar.x, st.avatar.feetY, st.avatar.z) === room })
    return { up, metres: Math.round(h.sky.y), why }
  }

  /**
   * The ride between a home's hall and its sky floor, from room `room`: up to the sky floor's arrival, its feet on the
   * floor, or down onto the hall's apron inside the doorway, looking into the room either way. Refused for floorWhere's
   * reasons (a network room replays only the steps it saw and would put the player back). The card is closed first
   * (furnishing ends and the look comes back), then the realm's teleport (which leaves a car first), the look and a
   * toast. Returns whether it went.
   */
  goFloor(room: number): boolean {
    const f = this.floorWhere(room), h = this.homeOfRoom(skyRoom(deedOf(room)))
    if (!f || f.why !== null || !h?.sky) return false
    this.setHomeCard(null)
    const at = toWorld(h, f.up ? RIDE.up : RIDE.down, 0)
    this.sim.send(f.up ? { c: 'teleport', x: at.x, z: at.z, y: h.sky.y + PERSON.halfHeight + PERSON.radius + 0.05 } : { c: 'teleport', x: at.x, z: at.z })
    const d = doorDir(h.side)
    this.input.yaw = Math.atan2(d.x, d.z)
    this.input.pitch = 0
    if (f.up) this.toast('Sky floor', `${h.name}, ${f.metres} m up. The card takes you down.`)
    else this.toast('Home', `${h.name}, inside the doorway.`)
    return true
  }

  /** Enter the nearest car, or leave the current one on the driver's (left) side (decided in the physics realm). */
  interact(): void {
    this.sim.send({ c: 'interact' })
  }

  /**
   * The homes' furnishing as the host keeps it: the saved record (homeStore.ts), the deeds owned (bit i: deed 224 + i)
   * and the furniture lines owned (bit i: line 160 + i), as the shopkeeper's furniture and property spaces say. Every
   * home is drawn again (redrawHomes), and each home whose solids changed is sent to the realm (sendHomes). The host
   * calls it at boot, on every committed edit and on every change of what is owned; the engine draws the default
   * finishes and the show homes by itself before then. In a network room nothing is sent: every home is sent once the
   * room is left.
   */
  setFurnishings(record: HomeRecord, deedMask: number, lineMask: number): void {
    this.homeRecord = record
    this.homeDeeds = Number.isInteger(deedMask) ? deedMask & DEED_BITS : 0
    this.homeLines = Number.isInteger(lineMask) ? lineMask & LINE_BITS : 0
    this.redrawHomes()
    this.sendHomes()
  }

  /**
   * The furnishing card's draft (homeView.ts Draft: the cursor, the piece in hand and whether it fits, the camera's
   * side), or null for none. While its home is being furnished the homes are drawn again with its ghost (only when the
   * piece fits) and its cursor marker, and present() poses the draft camera on its cursor from its side. A draft that
   * would draw and pose the same as the last is not drawn again (the card may send one on every pointer move).
   */
  setHomeDraft(draft: Draft | null): void {
    if (sameDraft(this.draft, draft)) return
    this.draft = draft && draftCopy(draft)
    if (this.furnishHome !== null) this.redrawHomes()
  }

  /**
   * The player's own agents posted at the homes' workstations (App over staffStore.ts and the roster): each post's home,
   * workstation cell, whether they stand there now (not while hired) and how they are dressed. The page alone draws
   * them (staffView.ts) and homeSeats lists them; the realm never hears of them, so nothing is sent. The same posts
   * again (a roster edit that touches none) keep the list as it was, so homeSeats stays the same array.
   */
  setStaff(posts: readonly StaffPost[]): void {
    if (JSON.stringify(posts.slice(0, STAFF_VIEW.max)) === JSON.stringify(this.homeStaff)) return
    this.homeStaff = Object.freeze(posts.slice(0, STAFF_VIEW.max))
    this.redrawHomes()
  }

  /**
   * The cells of room `home`'s floor plan someone stands on or near (canPlace's `blocked`, homeLayout.ts cellsNear):
   * every local avatar on foot inside that room, out to a person's radius and STAND_CLEAR more. None for a room that is
   * not in this map.
   */
  blockedCells(home: number): Uint8Array {
    const h = this.homeOfRoom(home)
    const st = this.sim.state
    const people: { u: number; v: number }[] = []
    if (h) {
      for (let k = 0; k < st.avatars.length; k++) {
        const a = st.avatars[k]
        if ((st.drivings[k] ?? -1) < 0 && this.homeRoomAt(a.x, a.feetY, a.z) === home) people.push(toLocal(h, a.x, a.z))
      }
    }
    return cellsNear(people, PERSON.radius + STAND_CLEAR)
  }

  /**
   * The cell of the room being furnished under a point of the page (clientX, clientY, CSS pixels, as a pointer event
   * gives them), or null: not furnishing, the draft camera not drawn yet, off player 1's view, a ray that never comes
   * down to the floor, or a cell outside the room's floor plan. The point is taken back through the draft camera as it
   * was last drawn (present() keeps a copy), met with the plane PICK_FLOOR over the room's floor (a sky floor's high up)
   * and turned into the room frame.
   */
  pickCell(clientX: number, clientY: number): { c: number; r: number } | null {
    const home = this.furnishHome, cam = this.pickCam
    const h = home === null ? undefined : this.homeOfRoom(home)
    if (home === null || !h || !cam || this.pickHome !== home || !Number.isFinite(clientX) || !Number.isFinite(clientY)) return null
    // Player 1's view: the whole canvas alone (its rect is only cut again for a split screen), else its own rect.
    const b = this.canvas.getBoundingClientRect(), cw = this.canvas.clientWidth, ch = this.canvas.clientHeight
    const view = this.views.length > 1 ? this.views[0].rect : { x: 0, y: 0, width: cw, height: ch }
    if (!(b.width > 0 && b.height > 0 && view.width > 0 && view.height > 0)) return null
    // The point in the canvas's own pixels (whatever CSS scales the element by), then in player 1's view.
    const px = ((clientX - b.left) * cw) / b.width - view.x
    const py = ((clientY - b.top) * ch) / b.height - view.y
    if (!(px >= 0 && px <= view.width && py >= 0 && py <= view.height)) return null
    // The eye, and a point of the ray at a depth inside the frustum (which way the depth buffer runs does not matter).
    const eye = cam.getWorldPosition(this.pickEye)
    const d = this.pickAt.set((px / view.width) * 2 - 1, 1 - (py / view.height) * 2, 0.5).unproject(cam).sub(eye)
    const y = this.roomBase(home) + PICK_FLOOR
    if (!(d.y < 0 && eye.y > y)) return null
    const t = (y - eye.y) / d.y
    const at = toLocal(h, eye.x + d.x * t, eye.z + d.z * t)
    const cell = cellAt(at.u, at.v)
    return cell && inMask(home, cell.c, cell.r) ? cell : null
  }

  /** The draft camera while a room is being furnished: homeView.ts furnishEye on the draft's cursor from its side; else null. */
  private furnishView(): ReturnType<typeof furnishEye> | null {
    const d = this.draft, home = this.furnishHome
    if (home === null || !d || d.home !== home) return null
    const h = this.homeOfRoom(home)
    return h ? furnishEye(h, d.cursor, d.view, home) : null
  }

  /**
   * Every home drawn again (World.setHomes, homeView.ts homeInstances): its finishes always, so a home never shows the
   * street's ground; its pieces, or its show home while its deed is unowned, except in a network room, whose realm
   * keeps every piece off; then the draft's ghost and cursor while its home is being furnished.
   */
  private redrawHomes(): void {
    if (this.disposed) return
    const d = this.draft, draft = d && this.furnishHome !== null && d.home === this.furnishHome ? d : null
    this.world.setHomes(homeInstances(this.homes, this.homeRecord, this.homeDeeds, this.homeLines, { room: this.netRoom, base: this.homeBase, draft }))
    this.staffView.set(staffFigures(this.seatList(), this.homeStaff))
  }

  /**
   * The workstations homeSeats lists, built again only when the furnishing, the owned deeds, the owned lines, the posts
   * or the room changed (by identity); the owner's draft moving while furnishing changes none of them.
   */
  private seatList(): readonly HomeSeat[] {
    const from = [this.homeRecord, this.homeDeeds, this.homeLines, this.homeStaff, this.netRoom]
    if (from.some((v, i) => v !== this.seatsFrom[i])) {
      this.seatsFrom = from
      this.seats = homeSeats(this.homes, this.homeRecord, this.homeDeeds, this.homeLines, this.homeStaff, { room: this.netRoom, base: this.homeBase })
    }
    return this.seats
  }

  /**
   * Each room's solids (homeView.ts homeSolids of the pieces drawn: homePlaced, a sky floor's at its height) to the
   * realm as the 'home' command, only when they differ from what was last sent, so at most one command per room; a room
   * this map does not have is skipped. Never in a network room, whose realm refuses the command (every room is sent
   * again once it is left), and never once the city has stopped.
   */
  private sendHomes(): void {
    if (this.netRoom || this.halted || this.disposed) return
    for (let room = 0; room < ROOM_COUNT; room++) {
      const h = this.homeOfRoom(room)
      if (!h) continue
      const boxes = homeSolids(h, homePlaced(room, this.homeRecord, this.homeDeeds, this.homeLines), this.roomBase(room, 0))
      const key = boxes.join(' ')
      if (this.homeSent[room] === key) continue
      this.homeSent[room] = key
      this.sim.send({ c: 'home', index: room, boxes })
    }
  }

  /**
   * A ping of `kind` where the head looks (08_Swarm/ping.ts): the look ray (head.ts aimRay, on foot or at the wheel)
   * meets the page's own copies — the pedestrians' capsules in the crowd copy, the cars' chassis in the newest poses,
   * the lamps, trees and signal poles, else the ground — and the mark goes on the board, is cued and captioned where
   * it landed, and, for a walk ping (go or gather), is offered to the host's recruiter through onRally. Returns what
   * the ray met as plain data, or null when nothing was within range, the board refused (less than PING_INTERVAL_S
   * after the last, an unknown kind) or the city has stopped. Nothing here reaches the physics realm.
   */
  pingAt(kind: PingKind): Pick | null {
    if (this.halted || this.disposed || !PING_KINDS.includes(kind)) return null
    aimRay(this.rig.pose, this.ray)
    const s = this.sim.state
    const met = pickPing(this.ray, { frame: this.crowdPose, agents: this.options.agents, poses: s.poses, suv: this.sim.meta.suv, furniture: this.world.furniture }, this.lastPick)
    if (!met) return null
    const ping = this.pings.place(kind, this.lastPick, this.simTime)
    if (!ping) return null
    const pick = { kind: ping.pick, index: ping.index, x: ping.x, y: ping.y, z: ping.z, distance: this.lastPick.distance }
    // Cued and captioned where it landed: the cue's own 'ping' event carries this label into the captions.
    this.audio.cuePing(ping.x, ping.z, `${PING_WORDS[kind]}: ${pingWhat(ping)}`)
    if (this.rig.headset) this.xrInput.haptics.fire('ping', this.xrInput.sources)
    for (let k = 1; k < this.views.length; k++) this.views[k].audio.cuePing(ping.x, ping.z)
    if (ping.kind === 'go' || ping.kind === 'gather') this.rallyFor(ping)
    return pick
  }

  /** The kind the key, button or touch asks: 'go', or the kind after the newest ping's when it was placed within a second. */
  private pingKindFor(now: number): PingKind {
    const newest = this.pings.newest(now)
    if (!newest || now - newest.at >= 1) return 'go'
    return PING_KINDS[(PING_KINDS.indexOf(newest.kind) + 1) % PING_KINDS.length]
  }

  /**
   * A walk ping as a rally: rallyPlan (08_Swarm/ping.ts) turns it into the plain request for one Active recruit (a go
   * ping) or one per Active recruit (a gather ping), or says why not; a request goes to the host (onRally), a reason to
   * a toast. Quiet while nobody is tethered: a ping then is a mark and nothing more.
   */
  private rallyFor(ping: Ping): void {
    const st = this.sim.state
    const recruits = st.recruits
    if (!recruits.some((r) => r.arrived)) return
    const operator = st.driving >= 0 ? null : { x: this.rig.pose.x, z: this.rig.pose.z }
    const agents = ping.kind === 'gather' ? recruits.filter((r) => r.arrived).map((r) => r.agent) : [undefined]
    for (const agent of agents) {
      const plan = rallyPlan(this.pings, recruits, operator, this.simTime, agent)
      if (plan.request) {
        const fn = this.onRally
        if (fn) {
          try { fn(plan.request) } catch (e) { this.errors.push(`rally: ${e instanceof Error ? e.message : String(e)}`) }
          // A moment the person will remember in their next few answers: the player waved them over.
          this.awareness().remember(plan.request.agent, 'the player', ping.kind === 'gather' ? 'gathered everyone over to the sidewalk' : 'waved you over to the sidewalk')
        }
      } else {
        this.toast('Rally', plan.reason)
      }
    }
  }

  /** Split screen as the snapshot reports it: the player count, each viewport's rect and each seat (its pad, glyph family and mode). */
  private playersView(st: StepState): NonNullable<SipocSnapshot['output']['players']> {
    const seats: SeatView[] = []
    for (let k = 0; k < this.views.length; k++) {
      const seat = this.views[k].seat
      seats.push({ seat, pad: this.input.seats.padIndexOf(seat), family: this.input.familyOf(seat), mode: (st.drivings[k] ?? -1) >= 0 ? 'vehicle' : 'foot' })
    }
    return { count: this.views.length, rects: this.views.map((v) => ({ x: v.rect.x, y: v.rect.y, width: v.rect.width, height: v.rect.height })), seats }
  }

  /**
   * The first walk's marker (onboarding/useFirstWalk.ts beaconOf): a place the stage sends the visitor to, drawn by the
   * HUD over the world and on the minimap; null takes it away. View-only: it is no ping (nothing rallies to it, no cue,
   * no caption, no slot taken from the Q key) and never reaches the realm or the network. A label is cut to 40
   * characters, and a place that is not finite is no marker.
   */
  setBeacon(b: { x: number; z: number; label: string } | null): void {
    this.beacon = b && Number.isFinite(b.x) && Number.isFinite(b.z) ? { x: b.x, z: b.z, label: String(b.label).slice(0, 40) } : null
  }

  /** The marker as the HUD draws it: its distance from the head and its place on the screen (a little over head height, where a chip reads). */
  private beaconMark(): SipocSnapshot['output']['beacon'] {
    const b = this.beacon
    if (!b) return undefined
    const eye = this.rig.pose, { sx, sy } = this.screenOf(b.x, BEACON_Y, b.z)
    return { label: b.label, x: b.x, z: b.z, distance: Math.hypot(b.x - eye.x, b.z - eye.z), sx, sy }
  }

  /** The pings standing now as the HUD draws them: the board's marks with their distance from the head and their place on the screen. */
  private pingMarks(): SipocSnapshot['output']['pings'] {
    const alive = this.pings.alive(this.simTime)
    if (alive.length === 0) return undefined
    const eye = this.rig.pose, now = this.simTime
    return alive.map((p) => {
      const { sx, sy } = this.screenOf(p.x, p.y, p.z)
      return {
        id: p.id, kind: p.kind, pick: p.pick, index: p.index, x: p.x, z: p.z, age: now - p.at, left: p.until - now,
        distance: Math.hypot(p.x - eye.x, p.y - eye.y, p.z - eye.z), sx, sy,
      }
    })
  }

  /** Where a world point falls on the screen through player 1's camera (screenPoint.ts), in player 1's viewport when the screen is split. */
  private screenOf(x: number, y: number, z: number): ScreenPoint {
    if (this.views.length <= 1) return screenPoint(this.world.camera, x, y, z)
    return screenPoint(this.world.camera, x, y, z, { rect: this.views[0].rect, width: this.canvas.clientWidth, height: this.canvas.clientHeight })
  }

  /**
   * Name the person the operator is talking to, by their index (the crowd frame's row that is theirs), or null when the
   * conversation ends: while it lasts they look the operator in the eye, their head easing round to them and back
   * again after (talkGaze.ts). The conversation with the person near (talk.ts) names them on opening and nobody on
   * closing, through the page's one adapter (App.tsx). Anything that is not a pedestrian's index (the operator's own
   * figure among them) names nobody. The engine stops naming them by itself once they stand out of reach of the
   * operator or on another floor (talkGaze.ts withinTalk), so a conversation nobody closed cannot leave anyone looking;
   * the conversation closes before that (talkLink.ts TALK_RELEASE sits inside the reach). From a car nobody looks, and
   * the person looks again if the operator gets out beside them.
   */
  setTalkingTo(agent: number | null): void {
    this.talkingTo = agent !== null && Number.isInteger(agent) && agent > PLAYER_INDEX && agent < this.options.agents ? agent : -1
  }

  /**
   * The recruits standing by at the operator's side in state `s`: the crowd kernel reports them `interviewing` (called
   * over, beside the operator and facing them) and no rally sends them elsewhere. A summons has the operator talking
   * to them (talkGaze.ts). A step without a crowd frame keeps those still recruited and not sent off.
   */
  private standBy(s: StepState): void {
    const n = this.options.agents, frame = s.crowdFrame, list = this.standingBy
    if (frame && frame.length >= 3 * 4 * n) {
      list.length = 0
      for (const r of s.recruits) if (!r.rally && r.agent > PLAYER_INDEX && r.agent < n && frame[8 * n + 4 * r.agent + 3] === ACTIVITY.interviewing) list.push(r.agent)
    } else {
      for (let k = list.length - 1; k >= 0; k--) if (!s.recruits.some((r) => r.agent === list[k] && !r.rally)) list.splice(k, 1)
    }
  }

  /**
   * Who looks the operator in the eye this frame (talkGaze.ts): the recruits standing by and the person a conversation
   * names (setTalkingTo, first, so it is never the one left waiting for a slot), each within reach of the operator's
   * eye and on its floor, and nobody while the operator drives; the slots eased `dt` toward them and handed to the
   * crowd's uniforms with the place their heads look at (TalkGaze.look: the eye, held where it was through a cut, so
   * getting into a car, riding to another floor or a teleport swings nobody's head after it). A named person out of
   * reach ends their conversation here.
   */
  private lookAtOperator(driving: boolean, dt: number): void {
    const eye = this.rig.pose, talkers = this.talkers
    const seen = Number.isFinite(eye.x + eye.y + eye.z)
    talkers.length = 0
    if (!driving && seen) {
      if (this.talkingTo > PLAYER_INDEX) {
        const near = withinTalk(this.crowdPose, this.talkingTo, eye)
        if (near === false) this.talkingTo = -1
        else if (near === true) talkers.push(this.talkingTo)
      }
      for (const a of this.standingBy) if (a !== this.talkingTo && withinTalk(this.crowdPose, a, eye) === true) talkers.push(a)
    }
    this.talk.look(talkers, eye, driving, dt)
    const at = this.talk.eye
    this.crowdGaze.value.set(at[0], at[1], at[2], 1)
    this.crowdTalk(this.talk.who, this.talk.weight)
  }

  /** A new state from the physics realm: what changed for the player, the distance counters, the haptic edge. */
  private received(s: StepState, prev: StepState): void {
    this.fresh = true
    // The answer to the one request in flight: player 1's step as the room's move (netFrame reports it while joined).
    if (this.netClient?.status === 'joined') this.netMove = this.netMoveOf(s)
    // Where they stand, for SimControls.crowd.positions (the frame's first 4 floats per person are its position), and
    // what each is measured doing (the person readings), a few times a second: before the upload, which hands the
    // buffer back to the worker. A surveyed region without a street window shows no crowd (the telemetry counts
    // nobody there), so nobody in it is read.
    const now = performance.now()
    if (s.crowdFrame && now - this.crowdCopiedAt >= CROWD_COPY_MS) {
      const n = this.options.agents, frame = s.crowdFrame
      if (frame.length >= 4 * n) {
        if (this.crowdPose.length !== 4 * n) this.crowdPose = new Float32Array(4 * n)
        this.crowdPose.set(frame.subarray(0, 4 * n))
        if (!(this.places && !this.streets)) this.people.observe(frame, n, s.simTime)
        this.crowdCopiedAt = now
      }
    }
    // Who a summons has the operator talking to (the recruits standing by at their side), read before the upload
    // hands the frame back.
    this.standBy(s)
    // The promoted pedestrians' rigs: their figures wear the rig's poses (the slot word in crowd.figure, the poses in
    // the crowd's uniform array, their rows in the render copy pinned to the rig's pelvis for the cull), or, on
    // ?rigs=capsules, are hidden in the render copy (before the upload re-applies the mask) with the capsules posed
    // where they stand. View-only: the realm decided who is promoted.
    this.rigView.sync(s.rigs)
    this.crowdRigs(s.rigs)
    this.wearRigs(s.crowdFrame)
    this.crowd.hide(this.options.rigCapsules ? this.rigView.hidden : [])
    // The passage pulse's view of the crowd: who is nearest the user's body in this frame (and, for the code dissolve,
    // whose bodies it is inside), a fallen person read at their rig.
    if (s.crowdFrame) this.contactScan(s)
    // The person a conversation follows (talk.ts), read from every state for the label and a voice at their head.
    if (s.crowdFrame && this.talkRow >= 0) this.talkFollow(s.crowdFrame)
    // The robots: the bodies' joints out of the joint buffer, the newest frames in, the setpoints out through the gate.
    this.robots.tick()
    // The pedestrians the worker simulated: straight into the render buffers (the copy is only ever drawn).
    if (s.crowdFrame && this.crowd.upload(s.crowdFrame)) this.crowdFrames++
    for (const ev of s.events) {
      // Another local player's car: their head sits down facing its windscreen; the toasts and the haptics are player 1's.
      if ((ev.e === 'entered' || ev.e === 'exited') && ev.player > 0) {
        const v = this.views[ev.player]
        if (v && ev.e === 'entered') {
          v.carHeading = ev.heading
          this.input.intent(v.seat).yaw = yawFacing(ev.heading)
        }
        continue
      }
      if (ev.e === 'entered') {
        // Sit down facing the windscreen; the head then turns with the car.
        this.carHeading = ev.heading
        this.input.yaw = yawFacing(ev.heading)
        // The car the operator takes wears their build for its body style from here on (builtCar.ts).
        this.built.dress(ev.index, this.buildFor(kindOf(ev.kind).id))
        const g = (a: Parameters<typeof glyph>[0]) => modeGlyph(a, this.glyphs, true)
        const w = this.rig.headset ? this.wearerWords() : null
        // Touch names its buttons in words, so "Handbrake handbrake" would read twice: it says what each one does.
        // A wearer is told only of the pedals their hands have: a screen's tap has none.
        this.toast(kindOf(ev.kind).name, w ? `${w.drive && `Drive: ${w.drive}. `}${w.brake && `Brake: ${w.brake}. `}Leave, once stopped: ${w.leave}.` : this.glyphs === 'touch'
          ? `${g('throttle')} to drive · ${g('brake')} to brake or reverse · ${g('interact')} to leave`
          : `${g('throttle')} / ${g('brake')} throttle and brake · ${g('handbrake')} handbrake · ${g('interact')} to leave`)
        // Piloting, for a car the player boarded with the door key (stamped where frame() takes it). A room's
        // correction, a script's or a harness's interact() and the debug hook never stamp it, so they earn nothing.
        if (!ev.room && performance.now() - this.doorPressedAt < DOOR_DEED_MS) {
          this.doorPressedAt = -Infinity
          this.deed('piloting')
        }
      } else if (ev.e === 'exited') {
        this.pulseUntil = 0
        this.toast('Vehicle parked', 'Hazards on, doors locked.')
      } else if (ev.e === 'rejected' && ev.reason.startsWith('that car')) {
        // A door tried on a car with a driver (an AI's, another player's): said, never taken from them.
        this.toast('Vehicle', ev.reason)
      }
    }
    const stepDt = Math.max(0, s.simTime - prev.simTime)
    if (s.driving < 0 && prev.driving < 0) {
      const d = Math.hypot(s.avatar.x - prev.avatar.x, s.avatar.z - prev.avatar.z)
      // A teleport is not a walk.
      if (d <= 0.5 + RUN * stepDt * 1.5) this.walked += d
    } else if (s.driving >= 0) {
      this.driven += Math.abs(s.poses[s.driving * POSE.stride + POSE.speed]) * stepDt
    }
    if (s.driving >= 0 && s.haptics.thump) this.pulseUntil = performance.now() + HAPTICS.pulseMs
    const waiters = this.waiters.splice(0)
    for (const w of waiters) w(s)
    for (const l of this.stateListeners) {
      try { l(s) } catch (e) { this.errors.push(`recruitment: ${e instanceof Error ? e.message : String(e)}`) }
    }
  }

  /** Recruitment's narrow view of the engine (RecruitHost). Built per call, frozen. */
  recruitHost(): RecruitHost {
    return Object.freeze({
      agents: this.options.agents,
      operator: () => (this.halted || this.disposed || this.sim.state.driving >= 0 ? null : { x: this.rig.pose.x, z: this.rig.pose.z }),
      send: (cmd: Extract<SimCommand, { c: 'recruit' | 'dismiss' | 'rally' }>) => {
        if (cmd?.c === 'recruit') this.sim.send({ c: 'recruit', id: cmd.id, skill: cmd.skill, agent: cmd.agent })
        else if (cmd?.c === 'dismiss') this.sim.send(cmd.agent === undefined ? { c: 'dismiss' } : { c: 'dismiss', agent: cmd.agent })
        else if (cmd?.c === 'rally') this.sim.send({ c: 'rally', agent: cmd.agent, x: cmd.x, z: cmd.z })
      },
      onState: (fn: (s: StepState) => void) => {
        this.stateListeners.add(fn)
        return () => { this.stateListeners.delete(fn) }
      },
      cue: (x: number, z: number) => {
        const heard = this.audio.cue(x, z)
        for (let k = 1; k < this.views.length; k++) this.views[k].audio.cue(x, z)
        return heard
      },
    })
  }

  /**
   * A check the player just made (App.tsx: the page's keeper's listener, for a success or a critical success). The
   * chime plays in player 1's ears alone (audio.ts chime: head-locked, captioned as text with no place), since the
   * progression is player 1's. With haptics on, the hands feel it too: on a pad, one 50 ms tap for a success and two
   * for a critical success (hal.ts PULSE), played by frame() and only while the screen is not split, because the bus
   * sends one rumble to every pad; on a phone, one short vibration or two. The first tap goes out at once unless a
   * guardrail signal holds the motors, and the guardrails always win; a hidden page gets no tap at all. This can run inside received() or frame()
   * (earn() calls its listeners at once), so it starts a pre-rendered buffer and sets two numbers, nothing more.
   * Nothing once the city has stopped.
   */
  checkCue(degree: number, label?: string): void {
    if (this.halted || this.disposed || !(degree >= SUCCESS)) return
    const critical = degree === CRIT_SUCCESS
    this.audio.chime(critical ? 'critical' : 'success', label)
    if (!this.hapticsOn) return
    const device = this.input.device
    if (device === 'touch') {
      this.input.hal.vibrate(critical ? PULSE.phoneCritical : PULSE.phone)
      return
    }
    // A hidden page runs no frame to end a tap, and the bus would keep it to replay on return: no tap at all then.
    if (device !== 'gamepad' || this.views.length > 1 || this.input.hal.asleep) return
    this.rewardAt = performance.now()
    this.rewardTaps = critical ? 2 : 1
    // The limiter's hum or the thump on the motors: frame() keeps the guardrail and drops the tap.
    const st = this.sim.state
    const guarded = st.driving >= 0 && (this.rewardAt < this.pulseUntil || st.haptics.limited)
    if (!guarded) this.input.hal.output({ rumble: PULSE.level })
  }

  /** Hands a deed's skill to the host (onDeed). A host's error joins the engine's errors and never breaks the frame. */
  private deed(skill: OperatorSkill): void {
    if (this.halted || this.disposed) return
    try { this.onDeed?.(skill) } catch (e) { this.errors.push(`progress: ${e instanceof Error ? e.message : String(e)}`) }
  }

  /**
   * Where Sloane's voice is heard (onboarding/speaker.ts ConciergeOut): the soundscape at the player's own head, the
   * voice following the head while it lasts, with no walls between (it is in the earbuds, not on the street). Only
   * audio flows through it: the bytes come from the host's speech client. Built per call, frozen.
   */
  conciergeOut(): ConciergeOut {
    const clips = new WeakMap<SpeechClip, AudioBuffer>()
    return Object.freeze({
      decode: async (bytes: ArrayBuffer): Promise<SpeechClip> => {
        const buffer = await this.audio.decodeSpeech(bytes)
        const clip: SpeechClip = Object.freeze({ seconds: buffer.duration })
        clips.set(clip, buffer)
        return clip
      },
      play: (clip: SpeechClip, text: string): Utterance => {
        const buffer = clips.get(clip)
        if (!buffer) throw new Error('not speech this soundscape decoded')
        if (this.halted || this.disposed) throw new Error('the city has stopped')
        const eye = this.rig.pose
        // Player 1's soundscape alone: `speaker` stays, so split-screen players still hear the pedestrian where they are.
        const u = this.audio.speak(buffer, eye.x, eye.z, 0, text, { agent: PLAYER_INDEX, label: CONCIERGE_LABEL })
        this.speakerCell = Number.NaN
        this.conciergeVoice = true
        this.talkVoice = false
        return u
      },
    })
  }

  /** The pedestrian speaking aloud now (speechOut), or −1 (also while a conversation's partner speaks over them: talkOut). */
  get speaking(): number {
    return this.speaker >= 0 && this.audio.speaking && !this.talkVoice ? this.speaker : -1
  }

  /**
   * Where the operator tier's speech is heard (operator.ts SpeechOut): the soundscape, at the head of the pedestrian
   * named, following them in every state that lists them. Only audio flows through it: the bytes come from the host's
   * speech client (the engine holds no network code), and the pedestrian is one the gateway bound the text to. Built
   * per call, frozen.
   */
  speechOut(): SpeechOut {
    const clips = new WeakMap<SpeechClip, AudioBuffer>()
    return Object.freeze({
      decode: async (bytes: ArrayBuffer): Promise<SpeechClip> => {
        const buffer = await this.audio.decodeSpeech(bytes)
        const clip: SpeechClip = Object.freeze({ seconds: buffer.duration })
        clips.set(clip, buffer)
        return clip
      },
      play: (clip: SpeechClip, agent: number, text?: string): Utterance => {
        const buffer = clips.get(clip)
        if (!buffer) throw new Error('not speech this soundscape decoded')
        if (this.halted || this.disposed) throw new Error('the city has stopped')
        const at = this.sim.state.recruits.find((r) => r.agent === agent)
        if (!at || !Number.isFinite(at.x + at.z)) throw new Error(`agent ${agent} is not with the operator`)
        // The caption names them by number and skill (pedestrians have no names): 'Pedestrian 1234 (Rust)'.
        const label = at.skill ? `Pedestrian ${agent} (${at.skill})` : `Pedestrian ${agent}`
        const u = this.audio.speak(buffer, at.x, at.z, this.wallsTo(at.x, at.z), text, { agent, label })
        this.speaker = agent
        this.speakerCell = Number.NaN
        this.conciergeVoice = false
        this.talkVoice = false
        if (this.views.length === 1) return u
        // Split: the same clip at the same head for every other player, muffled by the walls from their own head; a
        // soundscape that cannot sound (still locked, failed) is skipped. One utterance: its stop stops them all.
        const others: Utterance[] = []
        for (let k = 1; k < this.views.length; k++) {
          const v = this.views[k]
          try { others.push(v.audio.speak(buffer, at.x, at.z, this.wallsFrom(v.camera, at.x, at.z), text, { agent, label })) } catch { /* that player hears nothing of it */ }
        }
        return Object.freeze({ ended: u.ended, stop: () => { u.stop(); for (const o of others) o.stop() } })
      },
    })
  }

  /**
   * The physics realm halted: its Ring-0 audit found a broken invariant (or the realm faulted). Severs the
   * real-to-sim bridge, freezes this page's frame loop, shows the lock screen and throws SYSTEM LOCKED.
   */
  private panicked(reason: string): void {
    this.lockReason = reason
    this.halt(reason)
    kernelPanic(reason, () => { void Promise.resolve(this.input.hal.dispose()).catch(() => {}) })
  }

  /**
   * The conversation's narrow view of the engine (talk.ts TalkHost), built per call and frozen, as recruitHost is. It
   * reads this page's own copies alone (the crowd's pose copy, the newest state, the head's camera, the world's boxes
   * and a region's buildings) and sends the physics realm nothing: a person talked with keeps walking, and the label
   * and the voice follow them. Every member is safe on a halted or disposed engine: blocked says so, a scan finds
   * nobody, place is off the screen, context is null, a caption is dropped and out's play throws (the speaker then
   * falls back as it does for Sloane).
   */
  talkHost(): TalkHost {
    return Object.freeze({
      agents: this.options.agents,
      blocked: () => this.talkBlocked(),
      eye: () => this.talkEyeNow(),
      scan: (current: number, out: TalkScan) => this.talkScan(current, out),
      follow: (row: number) => {
        const r = Number.isInteger(row) && row > 0 && row < this.options.agents ? row : -1
        if (r === this.talkRow) return
        this.talkRow = r
        this.talkSpot = OFF_SCREEN
        if (r < 0) return
        // Seeded from the pose copy, so the label has a place before the next state is read.
        const o = 4 * r, pose = this.crowdPose, at = this.talkAt, ok = o + 2 < pose.length
        at.x = ok ? pose[o] : Number.NaN
        at.y = ok ? pose[o + 1] : Number.NaN
        at.z = ok ? pose[o + 2] : Number.NaN
      },
      // Off while nothing is drawn (setRendering): the check lives here, never in frame().
      place: () => (this.rendering && !this.halted && !this.disposed ? this.talkSpot : OFF_SCREEN),
      context: (row: number) => (this.halted || this.disposed ? null : this.awareness().context(row)),
      out: (row: number, label: string) => this.talkOut(row, label),
      caption: (row: number, label: string, on: boolean) => this.talkCaption(row, label, on),
      hour: () => this.hours,
    })
  }

  /**
   * Why talking is not possible now: the city stopped, the player at a wheel, or somewhere a conversation cannot
   * follow (a headset, a surveyed region with no street window, where no crowd is drawn, a shop's mirror, a home's
   * card or its furnishing). The host adds its own (cards, the console, the HUD hidden).
   */
  private talkBlocked(): 'car' | 'away' | 'halted' | null {
    if (this.halted || this.disposed) return 'halted'
    if (this.sim.state.driving >= 0) return 'car'
    if (this.rig.headset || (this.places && !this.streets) || this.showroom !== null || this.homeCard !== null || this.furnishHome !== null) return 'away'
    return null
  }

  /** Where the player stands for a scan (talkLink.ts TalkEye): the avatar's feet, its speed, the head's yaw. Reused: read at once. */
  private talkEyeNow(): TalkEye {
    const e = this.talkEye, av = this.sim.state.avatar
    e.x = av.x
    e.z = av.z
    e.feetY = av.feetY
    e.yaw = this.rig.pose.yaw
    e.speed = av.speed
    return e
  }

  /**
   * One scan (TalkHost.scan, a few times a second): the nominee and the measures of row `current` (−1 for none) into
   * `out`. The nearest TALK_POOL people from the pose copy (talkLink.ts nearestPeople, the fallen skipped) are scored by
   * where their head, else their chest, falls across player 1's view (talkScore: off the screen is no one); then the
   * walls are counted for the best TALK_WALL_CHECKS alone, best first, and the first the camera sees unwalled is the
   * nominee. The current row is gone when it is past the crowd's rows, hidden, fallen, not a number, or moved farther
   * than a walk since the last scan (TALK_JUMP a second at the least): someone else respawned on the row.
   */
  private talkScan(current: number, out: TalkScan): void {
    blankScan(out)
    if (this.halted || this.disposed) return
    const eye = this.talkEyeNow(), pose = this.crowdPose
    const rows = this.talkRows, dists = this.talkDists, scores = this.talkScores
    const n = nearestPeople(pose, this.options.agents, eye, this.wornAgents, rows, dists)
    for (let i = 0; i < n; i++) {
      const o = 4 * rows[i]
      scores[i] = talkScore(dists[i], this.talkSx(pose[o], pose[o + 1], pose[o + 2]))
    }
    for (let k = 0; k < TALK_WALL_CHECKS; k++) {
      let best = -1
      for (let i = 0; i < n; i++) if (scores[i] < Infinity && (best < 0 || scores[i] < scores[best])) best = i
      if (best < 0) break
      const o = 4 * rows[best]
      if (this.talkWalls(pose[o], pose[o + 1], pose[o + 2], 1) === 0) {
        out.best = rows[best]
        out.bestScore = scores[best]
        break
      }
      scores[best] = Infinity
    }
    if (current < 0) return
    // The followed row as the newest state has it (talkFollow), else as the pose copy does.
    const at = this.talkAt
    let x = Number.NaN, y = Number.NaN, z = Number.NaN
    if (current === this.talkRow && Number.isFinite(at.x + at.y + at.z)) { x = at.x; y = at.y; z = at.z }
    else if (current > 0 && 4 * current + 2 < pose.length) { x = pose[4 * current]; y = pose[4 * current + 1]; z = pose[4 * current + 2] }
    const last = this.talkLast, now = performance.now()
    const jumped = last.row === current && Math.hypot(x - last.x, z - last.z) > TALK_JUMP * Math.max(1, (now - last.at) / 1000)
    last.row = current
    last.x = x
    last.z = z
    last.at = now
    out.curX = x
    out.curZ = z
    out.curD = Math.hypot(x - eye.x, z - eye.z)
    // Their feet against the player's, so a conversation across floors closes before the gaze lets go (talkLink.ts).
    out.curRise = y - eye.feetY
    out.curGone = jumped || !(current > 0 && current < this.options.agents) || !Number.isFinite(x + y + z) || !(y > HIDDEN_Y) || this.wornAgents.includes(current)
    if (out.curGone) return
    out.curWalls = this.talkWalls(x, y, z, 2)
    out.curScore = talkScore(out.curD, this.talkSx(x, y, z))
  }

  /**
   * Where a person with feet at (x, feet, z) falls across player 1's own view, 0..1, by their head, else their chest
   * (the screen's edge cuts the head off up close); NaN when neither is on the screen. screenPoint.ts places a point
   * across the whole canvas, so a split screen's is brought back to player 1's viewport.
   */
  private talkSx(x: number, feet: number, z: number): number {
    let p = this.screenOf(x, feet + HEAD_AT, z)
    if (!Number.isFinite(p.sx)) p = this.screenOf(x, feet + CHEST_AT, z)
    if (this.views.length <= 1 || !Number.isFinite(p.sx)) return p.sx
    const r = this.views[0].rect
    return (p.sx * Math.max(1, this.canvas.clientWidth) - r.x) / Math.max(1, r.width)
  }

  /**
   * Where the label over the followed person is anchored on the screen: a point over the tallest head (LABEL_ABOVE),
   * else, up close where the screen's top edge cuts that point off, their head, else their chest, as talkSx falls back.
   * talk.ts holds the whole label below the layer's top edge, so it stays on the screen while the head does.
   */
  private talkLabelAt(): ScreenPoint {
    const at = this.talkAt
    let p = this.screenOf(at.x, at.y + LABEL_ABOVE, at.z)
    if (!Number.isFinite(p.sx)) p = this.screenOf(at.x, at.y + HEAD_AT, at.z)
    if (!Number.isFinite(p.sx)) p = this.screenOf(at.x, at.y + CHEST_AT, at.z)
    return p
  }

  /**
   * Walls between the head's camera and the speech point of a person with feet at (x, feet, z), counted up to `limit`
   * (audio.ts wallsBetween), against talkBoxes: a region's buildings count as the city's do.
   */
  private talkWalls(x: number, feet: number, z: number, limit: number): number {
    const m = this.talkMouth
    m.x = x
    m.y = feet + SPEECH.height
    m.z = z
    return wallsBetween(this.talkBoxes, this.world.camera.position, m, limit)
  }

  /** The followed row out of a state's crowd frame (received(), before the upload hands it back): x, feet y, z. */
  private talkFollow(frame: Float32Array): void {
    const o = 4 * this.talkRow, at = this.talkAt, ok = o + 2 < frame.length
    at.x = ok ? frame[o] : Number.NaN
    at.y = ok ? frame[o + 1] : Number.NaN
    at.z = ok ? frame[o + 2] : Number.NaN
  }

  /**
   * Where a partner's provider voice is heard from (listen()): where they stand while they are still the one followed,
   * else NaN, so the voice holds where it was (a line let finish after the conversation closed). Reused: read at once.
   */
  private talkVoiceAt(): { x: number; z: number } {
    const v = this.talkVoiceXZ, mine = this.talkVoiceRow >= 0 && this.talkVoiceRow === this.talkRow
    v.x = mine ? this.talkAt.x : Number.NaN
    v.z = mine ? this.talkAt.z : Number.NaN
    return v
  }

  /**
   * Where a hired agent's own provider voice is heard in a conversation (onboarding/speaker.ts ConciergeOut, for
   * ConciergeSpeaker.person): the soundscape at their head, muffled by the walls between and in the room they stand
   * in, following them while the line lasts. The words are in the panel alone, so the caption says who speaks and
   * where, never what. Player 1's soundscape alone. Only audio flows through it. Built per call, frozen.
   */
  private talkOut(row: number, label: string): ConciergeOut {
    const clips = new WeakMap<SpeechClip, AudioBuffer>()
    return Object.freeze({
      decode: async (bytes: ArrayBuffer): Promise<SpeechClip> => {
        const buffer = await this.audio.decodeSpeech(bytes)
        const clip: SpeechClip = Object.freeze({ seconds: buffer.duration })
        clips.set(clip, buffer)
        return clip
      },
      play: (clip: SpeechClip): Utterance => {
        const buffer = clips.get(clip)
        if (!buffer) throw new Error('not speech this soundscape decoded')
        if (this.halted || this.disposed) throw new Error('the city has stopped')
        const at = this.talkAt
        if (row !== this.talkRow || !Number.isFinite(at.x + at.z)) throw new Error(`${label} is not the one talked with`)
        const u = this.audio.speak(buffer, at.x, at.z, this.wallsTo(at.x, at.z), undefined, { agent: row, label })
        this.speakerCell = Number.NaN
        this.talkVoice = true
        this.talkVoiceRow = row
        this.conciergeVoice = false
        return u
      },
    })
  }

  /**
   * The wordless caption of a person's browser voice (TalkHost.caption), which Web Audio cannot place: the same speech
   * start and stop the soundscape's own voice makes ('[Pedestrian 1234 (Rust) speaking]', with the arrow and metres
   * from the head), where the person stands. It is kept alive until its stop (talkCaptionLive), however long the line
   * runs. Only while captions are on and the city runs, as netChat's.
   */
  private talkCaption(row: number, label: string, on: boolean): void {
    const c = this.talkCaptioned
    if (on) {
      c.row = row
      c.label = String(label)
      c.at = this.audio.clock
    } else if (c.row === row) c.row = -1
    this.talkCaptionPush(row, String(label), on ? 'start' : 'stop')
  }

  /**
   * A live browser voice's caption pushed again every CAPTION_REFRESH s (listen()), where the person stands now, as the
   * soundscape refreshes its own voice's: a caption ends CAPTIONS.ttl after its last start, and a line can run longer.
   */
  private talkCaptionLive(): void {
    const c = this.talkCaptioned
    if (c.row < 0 || this.audio.clock - c.at < CAPTION_REFRESH) return
    c.at = this.audio.clock
    this.talkCaptionPush(c.row, c.label, 'start')
  }

  /** One speech caption event for row `row` where it stands (followed: as the newest state has it; else the pose copy). */
  private talkCaptionPush(row: number, label: string, phase: 'start' | 'stop'): void {
    if (!this.captionsOn || this.halted || this.disposed) return
    const pose = this.crowdPose, o = 4 * row
    const mine = row === this.talkRow, known = row > 0 && o + 2 < pose.length
    const x = mine ? this.talkAt.x : known ? pose[o] : Number.NaN
    const z = mine ? this.talkAt.z : known ? pose[o + 2] : Number.NaN
    this.captions.push({ kind: 'speech', phase, source: row, x, z, t: this.audio.clock, label, agent: row }, this.rig.pose)
  }

  /** Rumble, the throttle trigger's hold and snap, and the lightbar's colour, in one output call. */
  private rumble(level: number, hold = 0, snap = 0, lightbar: number = LIGHTBAR.rest): void {
    const h = this.haptics
    h.rumble = level; h.throttleResistance = hold; h.throttleVibration = snap; h.lightbar = lightbar
    this.input.hal.output(h)
  }

  /**
   * Holds the automatic quality tier at or below `cap` while the model in this page works, or lets it go (null): the
   * governor's hold (governor.ts hold(), on the clock the frame loop feeds it), then the tier applied at once, as the
   * console's quality does after setTier. A manual tier is left as it is. Nothing once the engine is disposed.
   */
  holdQuality(cap: number | null): void {
    if (this.disposed) return
    this.quality.governor.hold(cap, performance.now())
    this.applyTier()
  }

  /** Applies the governor's current tier (minus URL caps) wherever it differs from what is live. */
  private applyTier(): void {
    const q = this.quality
    const k = q.mask(q.governor.knobs())
    // Ghost view and the colour-vision filter live in the post chain: while either is on, the chain runs at every tier
    // (unless the page turned the chain off: ?post=0, the lite profile, a split screen).
    if ((this.ghost.on || this.visionMode !== 'none') && this.options.post) k.post = true
    // The post chain presents one image; a headset wants two eyes, so it is off while presenting (xrSession.ts). The
    // clustered lamps bin into the viewport of the render they are computed for (cityLights.ts); a headset's two eyes
    // are drawn by three's own XR path, which is not that render, so under a headset the lamps are emissive only.
    if (this.rig.headset) { k.post = false; k.lampLights = 0 }
    applyQuality(k, q.targets, q.applied)
    q.applied = k
  }

  frame(nowMs: number): void {
    if (this.disposed || this.halted) return
    // Presenting to a headset: the session's loop drives the frame (xrSession.ts); the page's own animation frames,
    // which carry no headset frame, are let go.
    if (this.xr.presenting && (this.gpu.renderer as unknown as XrRendererLike).xr.getFrame() === null) return
    const cpuStart = performance.now()
    const realDt = this.lastMs < 0 ? 16.7 : nowMs - this.lastMs
    this.lastMs = nowMs
    this.clock.push(realDt)
    this.frameRate.push(nowMs)
    // The governor reads the raw frame interval (not the clamped simulation step); it holds while nothing is drawn
    // (setRendering), since an idle GPU would read as room to step the tier up.
    if (this.rendering && this.quality.governor.sample(realDt, nowMs) !== null) this.applyTier()
    const dt = Math.min(realDt / 1000, 0.05)
    this.simTime += dt
    this.hours = (this.hours + (dt / (this.options.dayMinutes * 60)) * 24) % 24
    const input = this.input
    const sim = this.sim
    // The newest audited state: this frame renders it and reads the player's situation from it.
    const st = sim.state
    const driving = st.driving
    // Gamepads and touch first, so their presses are seen by take() this same frame. Under a headset the sticks are
    // read against the head's own yaw on foot (the pose is the headset's), not the body yaw Input keeps; at the wheel
    // the car's way is forward. The headset's mapper is told what is at hand (xrInput.ts use): the wheel, a parked
    // car's door, or neither, and whether the car is slow enough to step out of.
    const xi = this.xrInput, worn = this.rig.headset
    if (worn) {
      xi.driving = driving >= 0
      xi.headOffset = driving >= 0 ? 0 : this.rig.facing - input.yaw
      xi.nearCar = driving < 0 && this.nearestCar(st.avatar.x, st.avatar.z, ENTER_RANGE, true) >= 0
      xi.stopped = driving < 0 || Math.abs(st.poses[driving * POSE.stride + POSE.speed]) < XR_STEP_OUT_SPEED
      xi.room = this.rig.roomYaw
      xi.menuUp = this.wearer.holding
      xi.mayTurn = this.wearer.mayTurn(nowMs)
    } else {
      xi.driving = false; xi.headOffset = 0; xi.nearCar = false; xi.stopped = true; xi.room = 0; xi.menuUp = false; xi.mayTurn = true
    }
    // Where the body faces as the poll begins: what the poll changes it by is the wearer's own turn (wearerHands).
    const facing = input.yaw
    // Whether this frame's poll is drained below (a home's card open, or the poll right after it closed): its menu and
    // keys buttons are dropped with it, so the start that closed the card does not open the pad's menu too.
    const draining = this.homeCard !== null || this.drainNext
    input.poll(dt)
    // The microphone's mute (V, the right stick's click) is a privacy switch that nothing holds back, an action card's
    // shield included: taken before a home's card drains the rest.
    const mute = input.take('mute')
    // A home's doorstep card holds the avatar still: whatever the poll queued (a pad's edges queue even while the host
    // suspends the game's input) is dropped, so no press reaches a car's door, the clock or a ping. So is the poll
    // right after it closes, which still carries the press that closed it.
    if (this.homeCard !== null || this.drainNext) { input.drain(); this.drainNext = false }
    // A headset's door (a button, a click) that would have stepped out of a moving car: not done (the controller that
    // asked was buzzed), and said (refuseStepOut).
    if (xi.takeRefused()) this.refuseStepOut()
    // The pad's menu and keys buttons, asked of the host (Input.takeUi, which a drain leaves alone): handed over below,
    // unless this poll was drained, or a headset is on (neither the menu nor the keys would show inside it).
    const padUi = input.takeUi()
    // The wearer's own menu and what it holds back, before any press below is taken for the city.
    if (worn) this.wearerHands(nowMs, padUi, input.yaw !== facing)
    // While a home is furnished the card's right stick turns its draft camera, and the head the poll just turned by
    // that stick (Input reads the look even under suspend) is held where it was: the player's figure does not turn in
    // the draft, and no tilt is left over when the card closes.
    if (this.furnishHome !== null) { input.yaw = this.furnishYaw; input.pitch = this.furnishPitch }

    // Player 1's own deeds earn here, once per press: the door key is stamped for the boarding received() pays, and
    // the clock, ghost and rain keys earn Optics and cinema. The setters behind them stay silent, because the console,
    // scripts and agents' acts share them and the console earns for its own commands.
    // Inside a shop on foot, E opens its catalogue unless a car is in reach to take it (storefronts.ts); B opens it
    // whether or not a car is near. Inside a home (properties.ts), E and B open its doorstep card the same way. Only a
    // press that went to the door is stamped.
    if (input.take('interact') && !this.browse(true) && !this.openHome(true)) { this.doorPressedAt = performance.now(); this.interact() }
    // At the wheel B asks for the Garage (nothing else answers it there); the press is taken here, so the line below
    // finds none.
    if (driving >= 0 && input.take('browse')) this.openGarage()
    if (input.take('browse') && !this.browse()) this.openHome()
    if (input.take('timeForward')) { this.clockOwed++; this.deed('optics') }
    if (input.take('timeBack')) { this.clockOwed--; this.deed('optics') }
    this.payClock(nowMs)
    if (input.take('ghost')) {
      const line = this.setGhost(!this.ghost.on)
      this.toast('Ghost view', line)
      // Only a view that showed or went away earns: setGhost's other lines are refusals, and an 'off' in split screen,
      // under a headset or with the post chain off hides a view nobody saw.
      if (line.startsWith('on:') || (line === 'off' && this.views.length === 1 && !this.rig.headset && this.options.post)) this.deed('optics')
    }
    if (input.take('matrix')) { this.toast('Rain mode', this.setMatrix(!this.matrixOn)); if (!worn) this.deed('optics') }
    if (mute) this.onMute?.()
    // T or the pad's talk button opens a conversation with the person near (the host's talk.ts), on foot only. Taken
    // first, so a press at the wheel is used up there and never opens one on the first frame out of the car. How it was
    // pressed is the press's own (Input.takeTalk), never the device in use: T with a pad's stick held is still T.
    const talkBy = input.takeTalk()
    if (talkBy !== null && driving < 0) this.onTalk?.(talkBy)
    if (padUi !== 0 && !draining && !this.rig.headset) this.onPadUi?.(padUi)
    if (input.take('reset') && driving >= 0) sim.send({ c: 'reset' })
    // The other seats' doors and resets, each for its own avatar (their pads queue them on their own intents). In a
    // network room only player 1 drives (simCore.ts 'interact'): the others' presses are taken and go nowhere.
    for (let k = 1; k < this.views.length; k++) {
      const seat = input.intent(this.views[k].seat)
      if (seat.take('interact') && !this.netRoom) sim.send({ c: 'interact', player: k })
      if (seat.take('reset') && (st.drivings[k] ?? -1) >= 0) sim.send({ c: 'reset', player: k })
    }

    // Controls for the physics realm (controls.ts readControls, the same maths for every seat); it applies the set that
    // matches its own state (on foot or at the wheel). The other local players' sets ride in the same request
    // (SimClient.setPlayers holds their records; the realm reads avatars[k] from players[k − 1]).
    const foot = this.foot, drive = this.drive
    // A wearer walks at the pace they chose (xrComfort.ts); while their menu is up, or they cannot see the city, nobody
    // walks and the car is braked.
    if (worn) readControls(input, driving >= 0, foot, drive, this.wearerPace)
    else readControls(input, driving >= 0, foot, drive)
    if (worn && this.wearer.holding) restControls(foot, drive, driving >= 0 ? st.poses[driving * POSE.stride + POSE.speed] : 0)
    // Whether the walk below was asked for by the sticks or the keys, and not by the wearer's own feet (head.ts follow).
    let walking = true
    for (let k = 1; k < this.views.length; k++) {
      const v = this.views[k]
      readControls(input.intent(v.seat), (st.drivings[k] ?? -1) >= 0, v.foot, v.drive)
    }
    let rumble = 0, trigger = 0, hold = 0, snap = 0, lightbar: number = LIGHTBAR.rest
    if (driving < 0) {
      // A script's walk (a harness's, say) overrides the keys while it lasts; the worker still caps it at a run.
      applyWalk(this.scriptedWalk, nowMs, foot)
      // A home's doorstep card holds the avatar still: the stick walks even under suspend, and a script's walk waits.
      if (this.homeCard !== null) { foot.x = 0; foot.z = 0 }
      // With the sticks at rest the body comes after a wearer who has walked in their own room, and their view does not
      // move for it. Never while the body's place goes further than this page (bodyOnRecord), nor while the headset is
      // off the head, where it may be carried about.
      if (worn && !this.bodyOnRecord) {
        walking = foot.x !== 0 || foot.z !== 0
        if (!walking && !this.wearer.away) this.rig.follow(foot, WALK)
      }
      this.pulseUntil = 0
    } else {
      // What the wheels received (vetted, L2-limited) in the audited state: the brake trigger feels it, the rumble
      // reports it; the throttle trigger stiffens while the limiter holds the wheels back and snaps for a thump,
      // and the lightbar says which.
      trigger = st.haptics.trigger
      const thump = nowMs < this.pulseUntil
      rumble = thump ? HAPTICS.pulse : st.haptics.limited ? HAPTICS.limiter : 0
      hold = st.haptics.limited ? HAPTICS.hold : 0
      snap = thump ? HAPTICS.pulse : 0
      lightbar = thump ? LIGHTBAR.thump : st.haptics.limited ? LIGHTBAR.limited : LIGHTBAR.rest
    }
    // A check's taps (checkCue) on the motors alone, and only while no guardrail signal holds them: the limiter's hum
    // and the thump win, and the hold, the snap and the lightbar never carry a cue. Haptics off stills every
    // vibration, the guardrails' too; the triggers' resistance is force, not vibration, and stays.
    if (rumble === 0) rumble = pulseLevel(nowMs - this.rewardAt, this.rewardTaps)
    if (!this.hapticsOn) { rumble = 0; snap = 0 }
    this.pendingDt = Math.min(MAX_STEP_DT, this.pendingDt + dt)
    const physicsStart = performance.now()
    // The step about to go out (one at a time: none is in flight), for the room: the walking velocity it asks for and
    // the correction it carries out (a teleport queued by netFrame rides this request).
    if (!sim.pending) {
      // What the realm applies (simProtocol.ts footWish, the clamp it and the room share): a scripted walk past a run
      // is reported at a run.
      const w = footWish(foot.x, foot.z)
      this.netSent.x = w.x
      this.netSent.z = w.z
      this.netSent.fix = this.netFix
      this.netSent.shift = this.netShift
    }
    if (sim.request({ dt: this.pendingDt, foot, drive })) this.pendingDt = 0
    const postMs = performance.now() - physicsStart
    // Hardware hears only audited states: the worker sends a state after its Ring-0 audit, a panic instead of one.
    this.trigger.set(trigger)
    this.rumble(rumble, hold, snap, lightbar)

    // First person only: the camera is the avatar's head (eye level on foot, the driver's seat in a car). Posed on
    // every animation frame, drawn or not: recruitment reads it, the audio listener is it, and the car carries it.
    const cam = this.world.camera
    const av = st.avatar
    // A wearer's view goes where the body went only when the flash rule lets it (xrWearer.ts mayJump).
    if (worn) this.rig.mayJump = this.wearer.mayJump(nowMs)
    let focusX = av.x, focusZ = av.z
    if (driving >= 0) {
      const p = st.poses, o = driving * POSE.stride
      const t = this.carPos, r = this.carRot
      // A built car's body sits down (or up) on its springs by its stance (builtCar.ts dropOf), and the seat with it.
      t.x = p[o + POSE.x]; t.y = p[o + POSE.y] - this.built.dropOf(driving); t.z = p[o + POSE.z]
      r.x = p[o + POSE.qx]; r.y = p[o + POSE.qy]; r.z = p[o + POSE.qz]; r.w = p[o + POSE.qw]
      focusX = t.x; focusZ = t.z
      const h = p[o + POSE.heading]
      // Under a headset the body faces the car's way and the head turns on its own; otherwise the look is carried.
      input.yaw = this.rig.headset ? yawFacing(h) : carriedYaw(input.yaw, this.carHeading, h)
      this.carHeading = h
      // How far it can have driven since the last frame: a seat found further on was set there (head.ts inVehicle).
      const v = Math.hypot(p[o + POSE.vx], p[o + POSE.vy], p[o + POSE.vz]), was = this.carSeen
      const reach = Math.max(v, was.speed) * Math.max(0, st.simTime - was.at)
      was.speed = v; was.at = st.simTime
      this.rig.inVehicle(cam, t, r, this.sim.meta.kind[driving], input.yaw, input.pitch, dt, reach)
    } else {
      // The body faces where the head looks (forward (sin h, cos h) = the view's horizontal forward).
      this.avatarHeading = input.yaw + Math.PI
      this.rig.onFoot(cam, av.x, av.feetY, av.z, input.yaw, input.pitch, dt, walking)
    }
    if (worn) this.showWearer(nowMs, dt, st)
    // Which shop the avatar stands in, and the mirror camera's turn while its catalogue is open (drawn in present()).
    // Leaving the shop, taking a car, a headset or a network room ends it.
    this.shopHere = driving >= 0 ? -1 : shopAt(this.shops, av.x, av.z)
    const show = this.showroom
    if (show && (this.shopHere !== show.shop || this.rig.headset || this.netRoom)) this.showroom = null
    else if (show) show.angle += (SHOP_ORBIT[this.shops[show.shop].kind] ?? SHOP.orbit).rate * dt
    // The Garage's camera: it ends with the seat (the car left, a headset on) and turns by itself once the operator
    // has let it rest.
    const lot = this.carShow
    if (lot && (driving !== lot.car || this.rig.headset)) this.carShow = null
    else if (lot) {
      lot.idle += dt
      if (lot.idle > GARAGE_ORBIT.rest) lot.angle += GARAGE_ORBIT.rate * dt
      this.garageReach(lot, st.poses, dt)
    }
    // Which home the avatar stands in on foot; out of the home with its card open (a teleport, the console's moves),
    // the hold ends here and the host puts the card away at its next look.
    this.homeHere = driving >= 0 ? -1 : this.homeRoomAt(av.x, av.feetY, av.z)
    // The room the rain keeps out of while rain mode is on: the one the avatar stands in on foot (none at a wheel).
    this.rainRoom = this.matrixOn && driving < 0 ? this.roomOver(av.x, av.z) : null
    if (this.homeCard !== null && (this.homeHere !== this.homeCard || this.rig.headset)) this.homeCard = null
    // Furnishing ends with its card, and as soon as it is refused (a network room, a headset, the deed gone).
    if (this.furnishHome !== null && (this.homeCard !== this.furnishHome || this.furnishRefusal(this.furnishHome) !== null)) this.endFurnish()
    // Nobody stares at the operator: only the people the operator is talking to look them in the eye, each head
    // easing round and back (talkGaze.ts); from a car, nobody.
    this.lookAtOperator(driving >= 0, dt)
    // The other local players' heads, each on its own camera from its own avatar (or the car it drives) and its seat's
    // yaw and pitch; posed every animation frame like player 1's (their listeners read it; the car carries it).
    for (let k = 1; k < this.views.length; k++) this.poseView(this.views[k], k, st, dt)

    // The ping (08_Swarm/ping.ts): the look ray from the head just posed meets the page's own copies, never the realm.
    // A press within a second of the last ping asks the next kind (go, look, gather, wait); the board rates and bounds it.
    if (input.take('ping')) this.pingAt(this.pingKindFor(this.simTime))
    // Pings, and the rallies they ask for, are player 1's alone (skills.ts RECRUITING_PLAYER): the other seats' presses
    // are dropped here, every frame, so none waits to be taken.
    for (let k = 1; k < this.views.length; k++) this.input.intent(this.views[k].seat).take('ping')

    // Ghost-mode collision: what the user's body passes through this frame shapes the passage pulse (telemetry).
    // On the wall clock (the pulse bounds a step itself), not the simulation's capped step: at a low frame rate the
    // wipe must not outlast its passage.
    this.contactPulse.update(this.contactNow(st), realDt / 1000)
    // The code dissolve: every mesh the body is inside this frame goes to code at once; the rest reinstantiate over
    // DISSOLVE.release on the same wall clock. The amounts reach the GPU in present() (view-only: instance data).
    this.dissolveNow(st)
    this.dissolve.update(realDt / 1000)
    // The network session (NetHost): this frame's input offered to the room, the room's poses read for the draw.
    this.netFrame()

    // Drawing: every animation frame, or in cinema mode only those the pacer presents (24 a second). Nothing above
    // waits for it: the step request, the haptics and the head pose ran this frame whether or not it is drawn.
    if (this.pacer === null || this.pacer.tick(nowMs)) {
      // The governor holds the camera's 24 presented frames too (governor.ts present()).
      if (this.pacer !== null) this.quality.governor.present(nowMs)
      this.present(nowMs, st, focusX, focusZ)
    }
    this.listen(dt, st)
    this.cpuMs = this.cpuMs * 0.9 + (performance.now() - cpuStart) * 0.1
    this.postMs = this.postMs * 0.9 + postMs * 0.1
    if (worn) try { this.onBeat?.(nowMs) } catch (e) {
      const why = `beat: ${e instanceof Error ? e.message : String(e)}`
      if (!this.errors.includes(why)) this.errors.push(why)
    }
  }

  /** One drawn frame: the cull for this camera, the city's light, the cinema camera's uniforms, the render. */
  private present(nowMs: number, st: StepState, focusX: number, focusZ: number): void {
    // Render off (setRendering): nothing is drawn, but the sun keeps its place for the listener and the snapshot.
    if (!this.rendering) {
      this.sun = sunAt(this.hours)
      return
    }
    const cam = this.world.camera
    // The mirror camera (a shop's catalogue open): for this draw alone the eye leaves the head and circles the body
    // (on the shop's own orbit where it has one, storefronts.ts SHOP_ORBIT: the ink studio's comes closer, for the
    // tattoos), whose own figure shows once the camera is past crowd.ts OWN_BODY.radius. Its matrices are refreshed before the
    // cull, the sun shafts and the cinema camera's motion read them, and the head's pose is put back after the draw,
    // so the listener, the gaze and the ping keep the head. The draft camera (a home being furnished: furnishView) is
    // posed the same way, looking down at the draft's cursor from the side the card asks for.
    const mirror = this.showroom && orbitEye(st.avatar.x, st.avatar.feetY, st.avatar.z, this.showroom.angle, SHOP_ORBIT[this.shops[this.showroom.shop].kind] ?? SHOP.orbit) || this.furnishView() || this.garageEye(st.poses)
    if (mirror) {
      this.headPos.copy(cam.position)
      this.headRot.copy(cam.quaternion)
      cam.position.set(mirror.eye.x, mirror.eye.y, mirror.eye.z)
      cam.lookAt(mirror.at.x, mirror.at.y, mirror.at.z)
      cam.updateMatrixWorld()
    }
    this.projScreen.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
    // The camera's own conventions: WebGPU's [0, 1] clip depth, reversed since the renderer asked for it (world.ts
    // createRenderer); without them the near and far planes come out as WebGL's and, reversed, swap.
    this.frustum.setFromProjectionMatrix(this.projScreen, cam.coordinateSystem, cam.reversedDepth)
    packFrustumPlanes(this.frustum.planes, this.planes)
    // Where the label over a conversation's partner falls (talk.ts): a point over the tallest head, else up close their
    // head or chest (talkLabelAt), through the head's own camera. Not under the mirror or the draft camera, and not in
    // a headset, which has no flat screen to label.
    this.talkSpot = this.talkRow >= 0 && !mirror && !this.rig.headset ? this.talkLabelAt() : OFF_SCREEN

    if (this.fresh) {
      this.view.sync(st.poses)
      // After the fleet's: each built car to its pose, and its vehicle out of the fleet's meshes.
      this.built.sync(st.poses)
      if (st.craft) this.craftView?.sync(st.craft)
      this.fresh = false
    }
    // Rain mode's global state for this frame: the realm's clock (the one its crowd packs), the mode, and the
    // floating origin anchored to this camera. Every surface's uniform and the cull's Params take it from here.
    this.world.matrixMode.set(st.simTime, this.matrixOn, cam.position.x, cam.position.z)
    // Its falling code: the same clock and mode, and the room the avatar stands in, kept dry (rainParticles.ts).
    this.world.rain.set(st.simTime, this.matrixOn, this.rainRoom)
    // Who is drawn for this camera, over the newest pedestrian frame from the worker.
    this.crowd.step({ camera: { x: cam.position.x, y: cam.position.y, z: cam.position.z }, planes: this.planes, global: this.world.matrixMode.state })
    // The signal lights run on the worker's clock: the same one its cars and its pedestrians obey.
    this.sun = this.world.update(this.hours, st.simTime, focusX, focusZ)
    // Sun shafts: the camera matrices are final (head rig) and the sun colour is this frame's.
    updateVolumetrics(this.volumetrics, cam, this.sun, this.world.sun.color)
    this.volumetrics.strength.value = this.quality.live.volumetrics ? this.volumetricsScale : 0
    // Ambient occlusion: the tier's taps (0 = its passes skipped), off in rain mode (the falling code is light, not a
    // surface in a crease) and at the operator's strength 0 (nothing would be applied, so nothing is drawn).
    if (this.ao) {
      const taps = this.quality.live.ao
      const on = taps > 0 && !this.matrixOn && this.aoScale > 0
      this.ao.node.on = on
      if (on) this.ao.node.samples.value = taps
      this.ao.strength.value = on ? this.aoScale : 0
    }

    // A passage (contact.ts) draws nothing over the frame: the mesh passed through dissolves on its own (flushDissolve
    // below), so the post chain runs on the quality tier alone.
    const post = this.quality.live.post
    if (this.cinema) this.expose(this.cinema, nowMs, st.driving, post)
    this.ghost.update(st.poses, (nowMs - this.lastDrawnMs) / 1000, nowMs / 1000)
    this.lastDrawnMs = nowMs
    // The code dissolve's amounts, to the meshes that read them, before the frame that reads them.
    this.flushDissolve()
    // The room's other players, as the poses read this frame (view-only: instance matrices).
    this.netView.update(this.netPeers)
    const split = this.views.length > 1
    if (split) {
      // One clear of the whole canvas (colour, depth, stencil: a clear pass ignores the scissor), then each viewport is
      // drawn into its own rect with autoClear off (layout); player 1's first.
      this.gpu.renderer.clear(true, true, true)
      this.frameView(this.views[0])
    }
    if (post) this.post.render()
    else this.gpu.renderer.render(this.world.scene, cam)
    if (mirror) {
      // The draft camera as drawn, for pickCell: its world transform and inverse projection, before the head goes back.
      if (!this.showroom && this.furnishHome !== null) {
        this.pickCam = (this.pickCam ?? cam.clone()).copy(cam, false)
        this.pickHome = this.furnishHome
      }
      cam.position.copy(this.headPos)
      cam.quaternion.copy(this.headRot)
      cam.updateMatrixWorld()
    }
    // The other players' viewports: each culled for its own camera, under the sky re-centred on that head, drawn on the
    // direct path. The lamp lights (dimmed for each head as a region's poles fold: World.follow) and the building sort
    // stay player 1's (world.update above); the sun's two shadow cascades are fitted by three to the camera of each
    // render, so each viewport's are fitted to its own head.
    if (split) for (let k = 1; k < this.views.length; k++) this.presentView(this.views[k])
    // GPU timings: for the stats row under ?profile, and while the governor judges Peak (governor.ts wantsGpu, gpuSample);
    // only where three writes them (Gpu.timestamps).
    if (this.gpu.timestamps && (this.options.profile || this.quality.governor.wantsGpu) && !this.resolving) {
      this.resolving = true
      this.gpu.renderer.resolveTimestampsAsync('render').then((ms) => {
        if (typeof ms === 'number' && ms > 0) {
          this.gpuRenderMs = this.gpuRenderMs * 0.9 + ms * 0.1
          this.quality.governor.gpuSample(ms, performance.now())
        }
        this.resolving = false
      }, () => { this.resolving = false })
    }
  }

  /** One split-screen viewport after player 1's: the crowd cull for its camera, the sky on its head, its scissored draw. */
  private presentView(v: PlayerView): void {
    const cam = v.camera
    v.projScreen.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
    v.frustum.setFromProjectionMatrix(v.projScreen, cam.coordinateSystem, cam.reversedDepth)
    packFrustumPlanes(v.frustum.planes, v.planes)
    v.eye.x = cam.position.x; v.eye.y = cam.position.y; v.eye.z = cam.position.z
    this.crowd.step({ camera: v.eye, planes: v.planes, global: this.world.matrixMode.state })
    this.world.follow(cam)
    this.frameView(v)
    this.gpu.renderer.render(this.world.scene, cam)
  }

  /**
   * Player k's head (k ≥ 1) on its view's camera: the driver's seat of the car they drive (the head carried by the car,
   * their seat's yaw turning with it), else eye level over their avatar's feet. The same HeadRig calls as player 1's.
   */
  private poseView(v: PlayerView, k: number, st: StepState, dt: number): void {
    const seat = this.input.intent(v.seat)
    const d = st.drivings[k] ?? -1
    if (d >= 0) {
      const p = st.poses, o = d * POSE.stride
      const t = this.carPos, r = this.carRot
      t.x = p[o + POSE.x]; t.y = p[o + POSE.y]; t.z = p[o + POSE.z]
      r.x = p[o + POSE.qx]; r.y = p[o + POSE.qy]; r.z = p[o + POSE.qz]; r.w = p[o + POSE.qw]
      const h = p[o + POSE.heading]
      seat.yaw = carriedYaw(seat.yaw, v.carHeading, h)
      v.carHeading = h
      v.rig.inVehicle(v.camera, t, r, this.sim.meta.kind[d], seat.yaw, seat.pitch)
    } else {
      const av = st.avatars[k] ?? st.avatar
      v.rig.onFoot(v.camera, av.x, av.feetY, av.z, seat.yaw, seat.pitch, dt)
    }
  }

  /** "Region · Street & Cross Street" (regionWorld.ts RegionPlaces.label): led by the one of the map's five regions the
   *  point stands in, the map's own name where it stands in none; the lead alone where no street is near. */
  private regionPlace(x: number, z: number): string {
    return this.places?.label(x, z) ?? this.regionName ?? ''
  }

  /**
   * The nearest pedestrian to the user's body in a crowd frame: to the avatar's capsule on foot, to the driven car's
   * chassis at the wheel. Read before the frame goes to the render buffers (and back to the worker).
   */
  private contactScan(s: StepState): void {
    const frame = s.crowdFrame, n = this.options.agents
    // A person wearing a rig is where the rig lies, not where the worker's crowd walks their twin: their row reads as
    // the rig's pelvis for the scan and is put back before the frame goes on (to the render copy, then the worker).
    const worn = frame ? this.wornAgents.length : 0
    const saved = this.wornSaved, at = this.rigView.pelvisXZ
    for (let k = 0; k < worn; k++) {
      const o = 4 * this.wornAgents[k], slot = this.wornSlots[k]
      if (o + 3 >= frame!.length) continue
      saved[2 * k] = frame![o]
      saved[2 * k + 1] = frame![o + 2]
      frame![o] = at[2 * slot]
      frame![o + 2] = at[2 * slot + 1]
    }
    try {
      this.personGapFoot = personGap(frame, n, s.avatar.x, s.avatar.z, PERSON.radius)
      const d = s.driving
      if (d >= 0) {
        const o = d * POSE.stride, c = chassisBox(this.sim.meta.suv[d])
        this.personGapCar = personGapToBox(frame, n, s.poses[o + POSE.x], s.poses[o + POSE.z], s.poses[o + POSE.heading], c.hx, c.hz)
        // The code dissolve: the people the chassis (grown by the reach) stands in, by row.
        this.peopleCount = peopleWithinBox(frame, n, s.poses[o + POSE.x], s.poses[o + POSE.z], s.poses[o + POSE.heading], c.hx + DISSOLVE.reach, c.hz + DISSOLVE.reach, this.peopleOut)
      } else {
        this.personGapCar = CONTACT.far
        this.peopleCount = peopleWithin(frame, n, s.avatar.x, s.avatar.z, PERSON.radius + DISSOLVE.reach, this.peopleOut)
      }
    } finally {
      for (let k = 0; k < worn; k++) {
        const o = 4 * this.wornAgents[k]
        if (o + 3 >= frame!.length) continue
        frame![o] = saved[2 * k]
        frame![o + 2] = saved[2 * k + 1]
      }
    }
  }

  /** What the user's body is passing through now (contact.ts touching): poles and people, and cars on foot. */
  private contactNow(st: StepState): ReturnType<typeof touching> {
    const d = st.driving
    if (d >= 0) {
      const o = d * POSE.stride, c = chassisBox(this.sim.meta.suv[d])
      const pole = this.poles.gapToBox(st.poses[o + POSE.x], st.poses[o + POSE.z], st.poses[o + POSE.heading], c.hx, c.hz)
      return touching({ pole, person: this.personGapCar, vehicle: CONTACT.far })
    }
    const x = st.avatar.x, z = st.avatar.z
    return touching({
      pole: this.poles.gap(x, z, PERSON.radius),
      person: this.personGapFoot,
      vehicle: carGap(st.poses, this.sim.meta.suv, x, z, PERSON.radius),
    })
  }

  /**
   * What the user's body is inside this frame, by instance, each put at 1 (dissolve.ts): the poles (lamps, trees,
   * signals) around the avatar's disc or under the driven car's footprint, the cars the avatar on foot stands in (the
   * driven car never dissolves: its shell is drawn from inside by design, as contactNow exempts it), the people
   * gathered with the newest crowd frame, and every car passing through another car (7.1), so neither is seen
   * interpenetrating. Reads poses, the furniture and the frame's rows; nothing crosses to the worker.
   */
  private dissolveNow(st: StepState): void {
    const set = this.dissolve, suv = this.sim.meta.suv, d = st.driving
    let poles = 0
    if (d >= 0) {
      const o = d * POSE.stride, c = chassisBox(suv[d])
      poles = this.poles.withinBox(st.poses[o + POSE.x], st.poses[o + POSE.z], st.poses[o + POSE.heading], c.hx + DISSOLVE.reach, c.hz + DISSOLVE.reach, this.poleOut)
    } else {
      const x = st.avatar.x, z = st.avatar.z, pad = PERSON.radius + DISSOLVE.reach
      poles = this.poles.within(x, z, pad, this.poleOut)
      const cars = carsWithin(st.poses, suv, x, z, pad, this.carOut)
      for (let i = 0; i < cars; i++) set.touch('cars', this.carOut[i])
    }
    for (let i = 0; i < poles; i++) {
      const slot = poleSlot(this.poleOut[i], this.world.furniture)
      if (slot) set.touch(slot.list, slot.index)
    }
    for (let i = 0; i < this.peopleCount; i++) set.touch('people', this.peopleOut[i])
    const overlapping = carsOverlapping(st.poses, suv, DISSOLVE.reach, this.overlapOut, d)
    for (let i = 0; i < overlapping; i++) set.touch('cars', this.overlapOut[i])
  }

  /**
   * The amounts changed since the last drawn frame, to the GPU: the props' and the fleet's instanced attributes are
   * marked for three's upload (whole buffers of a few kilobytes, only when one changed; the wheels take their car's
   * value four times), the crowd's storage buffer is written directly, as the frame upload is (CrowdCull.upload).
   */
  private flushDissolve(): void {
    const set = this.dissolve, props = this.world.dissolve, fleet = this.view.dissolve
    flushProp(set.lamps, props.lamps)
    flushProp(set.trees, props.trees)
    flushProp(set.signals, props.signals)
    if (set.cars.dirty) {
      copyDirty(set.cars, fleet.bodies.array as Float32Array)
      copyDirty(set.cars, fleet.wheels.array as Float32Array, 4)
      // The body amounts are staged by vehicle index; the view scatters them to each silhouette's own attribute.
      this.view.flushDissolve()
      this.built.flushDissolve(fleet.bodies.array as Float32Array, fleet.wheels.array as Float32Array)
      fleet.wheels.needsUpdate = true
      set.cars.clean()
    }
    const people = set.people
    if (people.dirty) {
      this.gpu.device.queue.writeBuffer(this.crowdDissolve, people.dirtyStart * 4, people.values, people.dirtyStart, people.dirtyEnd - people.dirtyStart)
      people.clean()
    }
  }

  /**
   * The cinema camera's uniforms for the frame about to be drawn. The velocity buffer spans the interval since the
   * last presented frame, so the shutter takes SHUTTER_SECONDS of it (shutterScale) and the pedestrians' motion
   * vectors cover exactly it; across a cut (a seat change, a teleport, a stall, a resize, or a last frame drawn
   * without the post chain, whose velocity history is stale) the blur is 0. The ND follows the light.
   */
  private expose(c: CinemaPost, nowMs: number, seat: number, post: boolean): void {
    const cam = this.world.camera
    const interval = nowMs - this.lastPresentMs
    const mark = this.mark
    mark.x = cam.position.x; mark.y = cam.position.y; mark.z = cam.position.z; mark.seat = seat
    const scale = exposureFor(this.marked ? this.lastMark : null, mark, interval, post)
    const cut = scale === 0
    c.shutter.exposure.value = scale
    this.crowdFrameSeconds.value = cut ? 0 : interval / 1000
    c.previousViewProjection.value.copy(this.lastViewProjection)
    c.nd.value = ndStopsFor(this.sun.daylight)
    c.exposure.value = this.world.tuning.exposure
    this.lastViewProjection.copy(this.projScreen)
    this.lastPresentMs = nowMs
    Object.assign(this.lastMark, mark)
    this.marked = post
    if (cut) this.cuts++
  }

  /**
   * One soundscape's frame from a head's final camera pose, the fleet, the crowd and the signals: the listener is that
   * head (HeadRig sets rotation (pitch, yaw, 0, 'YXZ')), `driving` the car that player drives (−1 on foot), whose cabin
   * muffles the city for them. The listener's and the speaker's rooms are the caller's (listen).
   */
  private soundFrame(f: AudioFrame, cam: PerspectiveCamera, st: StepState, dt: number, driving: number): void {
    f.dt = dt
    f.listener.x = cam.position.x; f.listener.y = cam.position.y; f.listener.z = cam.position.z
    f.listener.yaw = cam.rotation.y; f.listener.pitch = cam.rotation.x
    const p = st.poses
    const kinds = this.sim.meta.kind
    const ex = cam.position.x, ey = cam.position.y, ez = cam.position.z
    for (let i = 0; i < f.cars.length; i++) {
      const c = f.cars[i], o = i * POSE.stride
      c.x = p[o + POSE.x]; c.z = p[o + POSE.z]; c.heading = p[o + POSE.heading]; c.speed = p[o + POSE.speed]; c.player = i === driving
      // What it sounds like (carSound.ts): its kind's powertrain, how hard it is driven, how fast it slides, and the
      // exhaust its build wears (a car the fleet draws has the factory pipe).
      c.kind = kinds[i]; c.throttle = p[o + POSE.throttle]; c.vx = p[o + POSE.vx]; c.vz = p[o + POSE.vz]; c.handbrake = false
      c.pipe = this.built.buildOf(i)?.exhaust ?? 0
      // A parked car has nobody at its wheel and its engine is off; taking it starts it.
      c.running = p[o + POSE.mode] !== PARKED
      // How far behind the buildings it is from this head (acoustics.ts shadowOf), asked of a car near enough to be
      // given a voice. Nothing hides a car from its own driver, wherever the camera behind it has got to.
      const dx = c.x - ex, dz = c.z - ez
      c.shade = i === driving || !(dx * dx + dz * dz <= EARSHOT * EARSHOT) ? 0 : shadowOf(this.shadows, ex, ey, ez, c.x, VOICE.height, c.z)
    }
    f.crowd.near = this.crowd.stats.drawnNear; f.crowd.waiting = st.crowd.stats.waiting; f.crowd.crossing = st.crowd.stats.crossing
    f.daylight = this.sun.daylight
    f.walk.ew = walkAllowed('ew', st.simTime); f.walk.ns = walkAllowed('ns', st.simTime)
    // The walk-signal tones sound at the procedural grid's intersections; a region has no signals yet (NaN: silent).
    f.intersection.x = this.places ? Number.NaN : Math.max(0, Math.min(CITY.blocks, Math.round(cam.position.x / CITY.pitch))) * CITY.pitch
    f.intersection.z = this.places ? Number.NaN : Math.max(0, Math.min(CITY.blocks, Math.round(cam.position.z / CITY.pitch))) * CITY.pitch
    // In first person the listener sits in the cabin while driving: the city outside is muffled.
    f.interior = driving >= 0
  }

  /** Feeds the soundscape from the final camera pose, the fleet, the crowd and the signals (then every other player's from theirs). */
  private listen(dt: number, st: StepState): void {
    const f = this.sound
    const cam = this.world.camera
    // HeadRig sets rotation (pitch, yaw, 0, 'YXZ'): the listener is the head, on foot or in the driver's seat.
    this.soundFrame(f, cam, st, dt, st.driving)
    if (st.driving >= 0 && st.driving < f.cars.length) f.cars[st.driving].handbrake = this.drive.handbrake
    // The Garage looks at the car from outside: the listener is out of the cabin, and hears the pipe it has just chosen.
    if (this.carShow !== null) f.interior = false
    // The room the listener stands in (acoustics.ts), found again when the head crosses into another 2 m cell. A region
    // has no page-side geometry (its walls live in the worker): no room there, every voice dry.
    const cell = this.places ? Number.NaN : cellOf(cam.position.x, cam.position.z)
    if (cell !== this.listenerCell) {
      this.listenerCell = cell
      f.room = Number.isNaN(cell) ? undefined : roomAt(this.world.boxes, cam.position.x, cam.position.z)
    }
    this.bounced(f, cam)
    // The person speaking, where the newest state has them (NaN: nobody, or not measured; the voice then holds).
    // Sloane (conciergeOut) is at this head, with no walls between; a conversation's partner (talkOut) where every
    // state has them, so the voice walks with them.
    const pedestrian = this.speaker >= 0 ? st.recruits.find((r) => r.agent === this.speaker) : undefined
    const speaking = !this.audio.speaking ? undefined : this.conciergeVoice ? { x: cam.position.x, z: cam.position.z } : this.talkVoice ? this.talkVoiceAt() : pedestrian
    const sp = f.speaker!
    sp.x = speaking ? speaking.x : Number.NaN
    sp.z = speaking ? speaking.z : Number.NaN
    sp.walls = speaking && !this.conciergeVoice && Number.isFinite(speaking.x + speaking.z) ? this.wallsTo(speaking.x, speaking.z) : 0
    const speakerCell = speaking && !this.places ? cellOf(speaking.x, speaking.z) : Number.NaN
    if (speakerCell !== this.speakerCell) {
      this.speakerCell = speakerCell
      sp.room = Number.isNaN(speakerCell) ? undefined : roomAt(this.world.boxes, speaking!.x, speaking!.z)
    }
    // The peer voices (NetHost.onVoice) follow their players' poses: placed from where the room has them, the walls
    // from this head between (a region has no page-side rooms: dry there, as every voice is).
    f.peers = this.netVoices.size > 0 ? this.placePeers() : undefined
    this.audio.update(f)
    // A conversation's browser voice, which the soundscape does not carry: its caption kept alive while it speaks.
    this.talkCaptionLive()
    // Captions outlive nothing: when the soundscape is not sounding (off, hidden, failed), what it said is gone.
    if (this.captions.size > 0 && this.audio.status().state !== 'running') this.captions.clear()
    // Split: every other player's soundscape from their own head (their room, their cabin, the speaker's walls from
    // them); the speaker's room is the same room whoever listens.
    // Sloane and a conversation's partner speak to player 1 alone: the others go on hearing the pedestrian, wherever
    // they are.
    for (let k = 1; k < this.views.length; k++) {
      if (this.conciergeVoice) this.listenFor(this.views[k], k, st, dt, pedestrian, undefined)
      else if (this.talkVoice) this.listenFor(this.views[k], k, st, dt, pedestrian, undefined)
      else this.listenFor(this.views[k], k, st, dt, speaking, sp.room)
    }
  }

  /** One more player's frame (listenFor): their head's room, the walls from their head to the speaker, then their soundscape. */
  private listenFor(v: PlayerView, k: number, st: StepState, dt: number, speaking: { x: number; z: number } | undefined, speakerRoom: AudioFrame['room']): void {
    const f = v.sound, cam = v.camera
    this.soundFrame(f, cam, st, dt, st.drivings[k] ?? -1)
    const own = st.drivings[k] ?? -1
    if (own >= 0 && own < f.cars.length) f.cars[own].handbrake = v.drive.handbrake
    const cell = this.places ? Number.NaN : cellOf(cam.position.x, cam.position.z)
    if (cell !== v.listenerCell) {
      v.listenerCell = cell
      f.room = Number.isNaN(cell) ? undefined : roomAt(this.world.boxes, cam.position.x, cam.position.z)
    }
    this.bounced(f, cam)
    const sp = f.speaker!
    sp.x = speaking ? speaking.x : Number.NaN
    sp.z = speaking ? speaking.z : Number.NaN
    sp.walls = speaking && Number.isFinite(speaking.x + speaking.z) ? this.wallsFrom(cam, speaking.x, speaking.z) : 0
    sp.room = speakerRoom
    v.audio.update(f)
  }

  /**
   * Which facades of this head's street throw each car's sound back to it (acoustics.ts bounces), for the cars in
   * earshot, once the head's room is known: none outside a street canyon, and none in a region, which has no rooms.
   */
  private bounced(f: AudioFrame, cam: PerspectiveCamera): void {
    const room = f.room, canyon = room !== undefined && room.kind === 'canyon'
    const ex = cam.position.x, ey = cam.position.y, ez = cam.position.z
    for (let i = 0; i < f.cars.length; i++) {
      const c = f.cars[i]
      const dx = c.x - ex, dz = c.z - ez
      c.bounce = !canyon || !(dx * dx + dz * dz <= EARSHOT * EARSHOT) ? 0 : bounces(this.shadows, room, ex, ey, ez, c.x, VOICE.height, c.z)
    }
  }

  /** Walls of the physics realm's own geometry between the listener's head and a speaker's at (x, z) (audio.ts OCCLUSION). */
  private wallsTo(x: number, z: number): number {
    return this.wallsFrom(this.world.camera, x, z)
  }

  /** The same walls from another player's head. */
  private wallsFrom(cam: PerspectiveCamera, x: number, z: number): number {
    const at = cam.position
    return wallsBetween(this.world.boxes, { x: at.x, y: at.y, z: at.z }, { x, y: SPEECH.height, z })
  }

  /**
   * The colour-vision filter (07_Execute_Actions/access.ts): the post chain's last matrix, a daltonisation for a protan,
   * deutan or tritan viewer, or the identity for 'none'. View-only. Returns the word the console prints.
   */
  setVision(mode: Vision): string {
    this.visionMode = mode
    this.vision.value.set(...visionMatrix(mode))
    if (!this.disposed) this.applyTier()
    const blocked = mode === 'none' ? null : this.visionBlocked()
    return blocked ?? visionWord(mode)
  }

  /**
   * Why the colour-vision filter cannot be drawn now, or null when it can: it is the post chain's last matrix, and the
   * chain is off under a headset, while the screen is split, under the lite profile and with ?post=0 (setVision keeps it
   * on at every other tier).
   */
  visionBlocked(): string | null {
    if (this.rig.headset) return 'needs the post-processing chain, which is off under a headset'
    if (this.views.length > 1) return 'needs the post-processing chain, which is off while the screen is split'
    if (!this.options.post && this.options.lite) return 'needs the post-processing chain, which the lite profile turned off (?lite=0 keeps it)'
    if (!this.options.post) return 'needs the post-processing chain, which ?post=0 turned off'
    return null
  }

  /** The colour-vision filter in force. */
  get visionFilter(): Vision { return this.visionMode }

  /** Closed captions on or off (view-only; the soundscape keeps sounding). Returns the status line the console prints. */
  setCaptions(on: boolean): string {
    this.captionsOn = on
    if (!on) this.captions.clear()
    return on ? 'captions: on' : 'captions: off'
  }

  /**
   * Haptics on or off (EngineOptions.haptics): off, the next frame stills the pad's rumble and the throttle's snap,
   * for the guardrails and a check's cue alike, and a phone is never asked to vibrate; the triggers' resistance and the
   * lightbar stay. Returns the status line the console prints.
   */
  setHaptics(on: boolean): string {
    this.hapticsOn = on
    if (!on) this.rewardTaps = 0
    this.applyComfort()
    return on ? 'haptics: on' : 'haptics: off'
  }

  /** The pings standing now, oldest first, one line each (08_Swarm/ping.ts pingLine), for the console. */
  pingLines(): string[] {
    const now = this.simTime
    return this.pings.alive(now).map((p) => pingLine(p, now))
  }

  /** The newest ping standing, as plain data, or null: the point `recruit rally` sends a recruit to. */
  newestPing(): { id: number; kind: PingKind; x: number; z: number } | null {
    const p = this.pings.newest(this.simTime)
    return p ? { id: p.id, kind: p.kind, x: p.x, z: p.z } : null
  }

  /** Takes every ping off the board (view-only; a rally already sent is the recruiter's); returns how many stood. */
  clearPings(): number {
    return this.pings.clear()
  }

  /** The caption lines to show now, in the house style (captions.ts captionText), bearings taken from the head. */
  private captionLines(): string[] {
    const out: string[] = []
    for (const line of this.captions.lines(this.audio.clock, this.rig.pose)) out.push(captionText(line))
    return out
  }

  /** Index of the car nearest (x, z) within `range` in the newest state, or −1; with `parked`, among the parked cars
   *  only: the kind the realm lets a player take (simCore.ts #interact), so the door prompt and a headset's pinch agree. */
  private nearestCar(x: number, z: number, range: number, parked = false): number {
    const p = this.sim.state.poses
    let best = -1, bestD = range
    for (let i = 0; i < this.sim.meta.count; i++) {
      const o = i * POSE.stride
      if (parked && p[o + POSE.mode] !== PARKED) continue
      const d = Math.hypot(p[o + POSE.x] - x, p[o + POSE.z] - z)
      if (d < bestD) { bestD = d; best = i }
    }
    return best
  }

  /**
   * The city's structure-of-arrays columns for Crimson Noir Script (terminal/noirscript): every array a copy taken now,
   * so a run reads one consistent moment and nothing of the realm is handed out by reference. The crowd straight off
   * the zero-copy bridge (as crowd.positions above), split into x and z; the cars from the newest poses (mode 0 ai, 1
   * player, 2 parked, as simProtocol.ts MODES orders them); the kernel's counters; the frame clock.
   */
  private soaTables(): NoirTables {
    const b = this.sim.bridge
    let crowdX = new Float32Array(0), crowdZ = new Float32Array(0)
    if (b.counts.agents > 0 && b.seq > 0) {
      const n = b.counts.agents
      if (this.crowdXZ.length !== 2 * n) this.crowdXZ = new Float32Array(2 * n)
      b.agentXZ(this.crowdXZ)
      crowdX = new Float32Array(n)
      crowdZ = new Float32Array(n)
      for (let i = 0; i < n; i++) { crowdX[i] = this.crowdXZ[2 * i]; crowdZ[i] = this.crowdXZ[2 * i + 1] }
    }
    const p = this.sim.state.poses, cars = this.sim.meta.count
    const x = new Float32Array(cars), z = new Float32Array(cars), heading = new Float32Array(cars), speed = new Float32Array(cars), mode = new Int32Array(cars)
    for (let i = 0; i < cars; i++) {
      const o = i * POSE.stride
      x[i] = p[o + POSE.x]; z[i] = p[o + POSE.z]; heading[i] = p[o + POSE.heading]; speed[i] = p[o + POSE.speed]
      const m = p[o + POSE.mode] | 0
      mode[i] = m >= 0 && m <= 2 ? m : 0
    }
    const k = this.kernelStats()
    const [mean, , p95] = this.clock.stats()
    return {
      crowd: { n: crowdX.length, x: crowdX, z: crowdZ },
      cars: { n: cars, x, z, heading, speed, mode },
      kernel: { law1: k.law1, law2: k.law2, law3: k.law3, flips: k.sensorFlips, shielded: k.shielded },
      frame: { fps: mean > 0 ? 1000 / mean : 0, ms: mean, p95 },
    }
  }

  /** The crowd's figures: what the page drew, and what the worker's crowd did. */
  private crowdStats(): CrowdStats {
    const w = this.sim.state.crowd.stats
    return { drawnNear: this.crowd.stats.drawnNear, drawnFar: this.crowd.stats.drawnFar, nudges: w.nudges, waiting: w.waiting, crossing: w.crossing, retreating: w.retreating, working: w.working }
  }

  /**
   * Room `room` as the snapshot shows it: its home's property index, the room itself, its kind, its name (the deed's,
   * " · sky floor" upstairs), whether the deed is owned, and whether its card is open.
   */
  private homeView(room: number): NonNullable<SipocSnapshot['customer']['home']> {
    const index = deedOf(room), h = this.homes.find((x) => x.home === index)
    return { index, room, kind: h?.kind ?? '', name: h ? roomName(h.name, room) : '', owned: ((this.ownedHomes >>> index) & 1) === 1, card: this.homeCard === room }
  }

  private kernelStats(): KernelStats {
    const k = this.sim.state.kernel
    return { ...k, audit: { ...k.audit, panic: k.audit.panic ?? this.lockReason } }
  }

  /**
   * The indoor workplaces of this map for the team runner (08_Swarm/team.ts): each kind as the map names it, its name,
   * and its door front on this map's sidewalk lane (the city's CITY.lane, a region window's); none in a surveyed region.
   */
  get teamRooms(): readonly { kind: string; name: string; door: { x: number; z: number } }[] {
    return (this.roomDoors ??= Object.freeze(this.rooms.map((r) => Object.freeze({ kind: r.kind, name: r.name, door: doorFront(r, this.streets?.lane ?? CITY.lane) }))))
  }

  /** Where a desk this map has no room for reads from (08_Swarm/team.ts TeamHost.centre): where player 1 started. */
  get teamCentre(): { readonly x: number; readonly z: number } { return this.startAt }

  /**
   * Every workstation (line 168) standing in a home the player owns, read-only (homeView.ts HomeSeat): kind, name and
   * door fit the team runner's rooms (08_Swarm/team.ts TeamRoom), door being the home's arrival on the sidewalk lane;
   * then the home, the workstation's number and cell, where its agent stands (inside the lot) and who is posted there.
   * None in a network room or once the city has stopped. The same frozen list until the furnishing, the owned deeds,
   * the owned lines, the posts or the room change, so a reader can compare by identity.
   */
  get homeSeats(): readonly HomeSeat[] {
    return this.halted || this.disposed ? Object.freeze([]) : this.seatList()
  }

  /** Why the realm no longer stands (the Ring-0 audit's panic, else a halt's reason), or null while it does: the team runner's `panic`. */
  get panicReason(): string | null { return this.sim.state.kernel.audit.panic ?? this.lockReason }

  snapshot(): SipocSnapshot {
    const [mean, p50, p95, p99] = this.clock.stats()
    const s = this.crowdStats()
    const st = this.sim.state
    const p = st.poses, o = st.driving * POSE.stride
    const driving = st.driving >= 0
    const x = driving ? p[o + POSE.x] : st.avatar.x
    const z = driving ? p[o + POSE.z] : st.avatar.z
    const heading = driving ? p[o + POSE.heading] : this.avatarHeading
    const speed = driving ? p[o + POSE.speed] : 0
    const phase = ((st.simTime % SIGNAL.cycle) + SIGNAL.cycle) % SIGNAL.cycle
    const next = [SIGNAL.ewGreen, SIGNAL.ewAmber, SIGNAL.nsGreen, SIGNAL.cycle].find((b) => b > phase) ?? SIGNAL.cycle
    const kernel = this.kernelStats()
    const pings = this.pingMarks()
    const beacon = this.beaconMark()
    const fps = mean > 0 ? 1000 / mean : 0
    const clock = formatClock(this.hours)
    const speedKmh = Math.abs(speed) * 3.6
    const gear = speed < -0.3 ? 'R' : Math.abs(speed) < 0.3 ? 'N' : 'D'
    // HAL/1 peripherals get a telemetry line; the bus drops it when none is ready and caps it at 10 Hz.
    this.input.hal.telemetry({ clock, speedKmh: Math.round(speedKmh), gear, mode: driving ? 'vehicle' : 'foot', law1: kernel.law1, sensorFlips: kernel.sensorFlips, fps: Math.round(fps) })
    const map = []
    for (let i = 0; i < this.sim.meta.count; i++) {
      const q = i * POSE.stride
      map.push({ x: p[q + POSE.x], z: p[q + POSE.z], heading: p[q + POSE.heading], player: i === st.driving, parked: p[q + POSE.mode] === PARKED })
    }
    const snap: SipocSnapshot = {
      supplier: {
        device: this.input.device, pointerLocked: this.input.locked, engaged: this.input.engaged, touch: this.input.touch,
        triggerResistance: this.trigger.level, hal: this.input.hal.summary(),
        glyphs: this.glyphs,
        recording: this.recorder.state,
        xr: { state: this.xr.state, detail: this.xrLine() },
        robots: this.robots.summary(),
      },
      input: { mode: driving ? 'vehicle' : 'foot', nearVehicle: !driving && this.nearestCar(st.avatar.x, st.avatar.z, ENTER_RANGE, true) >= 0 },
      process: {
        // A surveyed region has no pedestrians of its own (the procedural crowd it keeps is hidden, kilometres away); a
        // generated one walks its street window.
        pedestrians: this.places && !this.streets ? 0 : this.options.agents - 1, vehicles: this.options.cars, drawnNear: s.drawnNear, drawnFar: s.drawnFar,
        waiting: this.places && !this.streets ? 0 : s.waiting, crossing: this.places && !this.streets ? 0 : s.crossing, yielding: s.retreating, safetyNudges: s.nudges, gpu: this.gpu.adapterInfo,
        sensingAgeMs: st.crowd.ageMs, sensingLagMs: st.crowd.lagMs, crowdFrames: this.crowdFrames, seed: this.options.seed, host: this.options.host,
        // The indoor workplaces (interiors.ts): the city's, a generated region's; a surveyed region has none.
        ...(this.places && this.rooms.length === 0 ? {} : { working: s.working ?? 0 }),
      },
      output: {
        fps, frameMs: mean, p50Ms: p50, p95Ms: p95, p99Ms: p99, cpuMs: this.cpuMs,
        gpuRenderMs: this.gpuRenderMs, gpuComputeMs: this.crowd.gpuMs, physicsMs: st.physics.workerMs, rapierMs: st.physics.stepMs,
        postMs: this.postMs,
        ghost: this.ghost.on,
        matrix: this.matrixOn,
        rendering: this.rendering,
        contact: { passage: this.contactPulse.value, kind: this.contactPulse.kind, count: this.contactPulse.count },
        dissolve: { active: this.dissolve.active, count: this.dissolve.count },
        ...(pings && { pings }),
        ...(beacon && { beacon }),
        ...(this.netClient && { net: { state: this.netClient.status, peers: this.netPeers.length, dropped: this.netDropped } }),
        ...(this.views.length > 1 && { players: this.playersView(st) }),
        ...(this.pacer && {
          camera: {
            fps: this.pacer.fps(this.lastMs), shutterS: this.quality.live.post ? SHUTTER_SECONDS : 0,
            ndStops: ndStopsFor(this.sun.daylight), cuts: this.cuts,
          },
        }),
      },
      kernel,
      quality: this.quality.governor.state(),
      customer: {
        name: this.playerName,
        clock, daylight: this.sun.daylight, viewYaw: this.input.yaw,
        district: this.places ? this.regionPlace(x, z) : `${districtName(x, z)} · ${ordinal(Math.round(x / CITY.pitch) + 1)} Ave & ${ordinal(Math.round(z / CITY.pitch) + 1)} St`,
        speedKmh, gear,
        x, z, heading, signalEW: signalFor('ew', st.simTime), signalNS: signalFor('ns', st.simTime), signalRemaining: next - phase,
        region: this.regionName,
        streets: this.streets !== null,
        // The shop the avatar stands in (storefronts.ts), for the HUD's chip and the card; absent outside every shop.
        ...(this.shopHere >= 0 && { shop: { index: this.shopHere, kind: this.shops[this.shopHere].kind, name: this.shops[this.shopHere].name, showroom: this.showroom !== null } }),
        // The home the avatar stands in (properties.ts), for the HUD's chip and the card; absent outside every home.
        ...(this.homeHere >= 0 && { home: this.homeView(this.homeHere) }),
        // The car at the wheel, for the HUD's Garage chip and the card; absent on foot.
        ...(st.driving >= 0 && { car: { index: st.driving, kind: kindOf(this.sim.meta.kind[st.driving]).id, built: this.built.buildOf(st.driving) !== null, stopped: Math.abs(speedKmh) < GARAGE_ORBIT.stopped * 3.6, showroom: this.carShow !== null } }),
        ownedHomes: this.ownedHomes,
        ...(this.captionsOn && { captions: this.captionLines() }),
      },
      experience: { sessionSeconds: this.simTime, longFrames: this.clock.longFrames, distanceWalked: this.walked, distanceDriven: this.driven },
      map,
      toasts: this.toasts.filter((t) => this.simTime - t.time < 6),
    }
    // The unified namespace: every reading of this snapshot published as a retained topic (namespace.ts), then the
    // bus's own size on the snapshot for the HUD. In-page only: nothing is transmitted.
    publishSnapshot(this.topics, snap, st.physics, this.topicTick++)
    snap.output.topics = { count: this.topics.count, publishes: this.topics.publishes }
    return snap
  }

  /**
   * The Ring-0 terminal's only way in (the air gap): read-only statistics, the laws, and a short list of
   * operator controls (clock, quality, audio, peripheral pairing). Nothing here can move, spawn or alter
   * an agent, a vehicle or the physics world. Built once, frozen, stable identity. (App.tsx adds `recruit`
   * from the recruiter over recruitHost(): it only asks, and the physics worker decides.) Every operator
   * script and every prompt goes through `gate`, the capability gateway App builds over the recruiter
   * (08_Swarm/taskRouter.ts), and prompts are answered by `mind`, the local model client App builds
   * (09_Cognition/localCompute.ts): the engine never learns who is tethered, and holds no network code.
   * Speech comes the same way: `voice` is the host's local speech client (09_Cognition/localSpeech.ts), and what
   * it returns is played through speechOut(); `diary` is the swarm's memory (08_Swarm/memory.ts), which the engine
   * never reads. The gate, mind, voice and diary given on the first call are the ones kept. The name a hired agent
   * goes by, for who proposes a city action, is the host's too (setNameOf), read when a proposal is made.
   */
  terminalBridge(gate: SkillGate, givenMind: Mind, voice?: Voice, diary?: Diary, voiceOf?: (agent: number) => string | null, vault?: EliteVault): TerminalBridge {
    if (this.bridge) return this.bridge
    // The cloud fallback throttle in front of the mind App built: while this page's frames are slow, a complex prompt
    // bound for a model server on this machine goes to the router's cloud provider instead (nothing when it has none).
    // Behind it, the script (09_Cognition/scripted.ts): with no backend answering, the city's people still answer in
    // a few plain sentences from where they stand and what just happened, and the console says the answer was scripted.
    const mind = withScriptedFallback(withCloudFallback(givenMind, this.frameRate))
    const hal = this.input.hal
    const audio = this.audio
    const governor = this.quality.governor
    const nameOf = (agent: number): string | null => this.nameOfAgent?.(agent) ?? null
    this.bridge = Object.freeze({
      brand: Object.freeze({ name: BRAND.name, version: BRAND.version, host: BRAND.host, track: 'gui' as const }),
      stats: () => ring0Stats(this.snapshot(), this.sim.state.physics),
      laws: () => LAWS,
      clock: () => formatClock(this.askedHour),
      setClock: (h: number) => this.debugSetHour(h),
      quality: (arg?: 'auto' | number) => {
        if (arg === 'auto') governor.setAuto(true)
        else if (typeof arg === 'number') governor.setTier(arg)
        if (arg !== undefined) this.applyTier()
        return governor.state()
      },
      audio: (arg?: 'on' | 'off' | number) => {
        // Every player's soundscape together (setAudio below); the line reads player 1's.
        if (arg !== undefined) this.setAudio(arg)
        const st = audio.status()
        const split = this.views.length > 1 ? ` · ${this.views.length} players` : ''
        const through = st.hrtf ? 'HRTF' : audio.speakers === 6 ? 'six speakers' : 'stereo'
        // Said only where the city sounds with less than all of itself (audio.ts GRADES), as it started or as it had to.
        const grade = audio.graded === 'full' ? '' : ` · ${audio.graded}`
        // What reaches the output at this moment, where it can be read: 'running' alone says nothing about that.
        const heard = audio.level()
        const output = heard ? ` · output ${Math.round(heard.rms)} dB (peak ${Math.round(heard.peak)})` : ''
        return `audio: ${st.state} · ${st.voices} voices · ${through}${grade} · volume ${Math.round(st.volume * 100)}%${output}${split}`
      },
      // pair() must stay synchronous up to requestDevice/requestPort: the Enter keydown is the user gesture.
      hal: Object.freeze({ summary: () => hal.summary(), devices: () => hal.devices(), pair: (k: 'hid' | 'serial' | 'bluetooth') => hal.pair(k), get shellHid() { return hal.shellHid } }),
      adapter: () => this.adapter,
      // The indoor workplaces as rows (the city's sixteen, a region's lots, none in a surveyed region): plain data, the
      // slot being the kind's index, as workplaceTable counts them.
      rooms: () => this.rooms.map((r) => ({ slot: WORKPLACE_KINDS.indexOf(r.kind), kind: r.kind, name: r.name, k: r.k, m: r.m, doorX: r.door.x, doorZ: r.door.z, stations: r.stations.length })),
      // The rooms' stations, read-only, for `robot cell`: kind id, index in the room, where to stand and which way to
      // face (the surveyed region has no rooms: an empty list; Lakefront Metro has its own).
      roomStations: () => this.rooms.flatMap((r) => r.stations.map((s, i) => ({ kind: r.kind as string, station: i, x: s.x, z: s.z, yaw: s.yaw }))),
      hardware: (): HardwareReport => ({
        class: this.hardware, profile: this.profile, adapter: this.adapter, limits: this.gpu.limits,
        tiers: { ...governor.range(), start: this.profile.startTier, startLabel: knobsOf(this.profile.startTier).label },
        lanes: { simulated: this.options.agents, default: defaultLanes(this.profile, this.hardware, this.gpu.limits), ceiling: laneCeiling(this.gpu.limits), kernel: this.sim.meta.crowdKernel, ...(this.kernelWhy && { kernelWhy: this.kernelWhy }) },
        frames: governor.percentiles(),
        host: this.options.host, cores: this.hints.cores, memoryGb: this.hints.memoryGb,
      }),
      ghost: (arg?: 'on' | 'off') => (arg === undefined ? (this.ghost.on ? 'on' : 'off') : this.setGhost(arg === 'on')),
      rain: (arg?: 'on' | 'off') => (arg === undefined ? (this.matrixOn ? 'on' : 'off') : this.setMatrix(arg === 'on')),
      xr: (arg?: 'vr' | 'ar' | 'off' | 'notice' | 'recentre') => this.xrCommand(arg),
      // The robots (robotLink.ts): every line comes from the bridge; the operator tier is read from this same bridge.
      robot: Object.freeze({
        list: () => this.robots.list(),
        relay: (url: string, token: string) => this.robots.relay(url, token),
        relayOff: () => this.robots.relayOff(),
        relayStatus: () => this.robots.relayStatus(),
        spawn: (id: string, x?: number, z?: number) => this.robots.spawn(id, x, z),
        urdf: (url: string, name?: string) => this.robots.urdf(url, name),
        demo: (name?: string) => this.robots.demo(name),
        mode: (id: string, m: string) => this.robots.mode(id, m as BridgeMode),
        set: (id: string, joint: string, q: number) => this.robots.set(id, joint, q),
        arm: (id: string) => this.robots.arm(id),
        disarm: (id: string) => this.robots.disarm(id),
        calibrate: (id: string, joint: string) => this.robots.calibrate(id, joint),
        fit: (id: string, joint: string) => this.robots.fit(id, joint),
        shape: (id: string, seed?: number | 'off') => this.robots.shape(id, seed),
        cellKind: (kind: string) => this.robots.cellKind(kind),
        cell: (kind: string, station: number, at: { x: number; z: number; yaw: number }) => this.robots.cell(kind, station, at),
        remove: (id: string) => this.robots.remove(id),
      }),
      render: (arg?: 'on' | 'off') => (arg === undefined ? (this.rendering ? 'on' : 'off') : this.setRendering(arg === 'on')),
      captions: (arg?: 'on' | 'off') => (arg === undefined ? (this.captionsOn ? 'captions: on' : 'captions: off') : this.setCaptions(arg === 'on')),
      haptics: (arg?: 'on' | 'off') => (arg === undefined ? (this.hapticsOn ? 'haptics: on' : 'haptics: off') : this.setHaptics(arg === 'on')),
      // The unified namespace, read-only: the rows are formatted here, so the console imports nothing of the bus. A
      // leading '~' stands for the root in a filter, a topic or a prefix, as the rows print it.
      topics: Object.freeze({
        list: (filter?: string) => topicLines(this.topics.list(filter === undefined ? '#' : expandTopic(filter))),
        get: (t: string) => {
          const r = this.topics.get(expandTopic(t))
          return r ? topicLines([r])[0] : null
        },
        children: (prefix?: string) => childLines(this.topics, prefix === undefined ? undefined : expandTopic(prefix)),
        status: () => `namespace  ${this.topics.count} topics  ${this.topics.publishes} publishes  head ${this.topics.head().toString(16).padStart(8, '0')}`,
      }),
      soa: Object.freeze({ tables: () => this.soaTables() }),
      // Pings are view-only marks (a walk ping is offered to the host's recruiter through onRally, never sent anywhere).
      ping: Object.freeze({
        at: (kind: PingKind) => this.pingAt(kind),
        list: () => this.pingLines(),
        newest: () => this.newestPing(),
        clear: () => this.clearPings(),
      }),
      // The operator tier: unlockable, sandboxed, built over simControls() and two host knobs handed in as senses
      // (rain mode and the sound, for the city actions an agent proposes), never over the engine itself; its scripts
      // and the allowed actions are bound to the swarm through the gate. `contained` is what this host vouches to the
      // Ring-0 action gate: the air gap main.tsx installed on this page's global is still there (airgap.ts).
      operator: operatorBridge(this.simControls(), gate, mind, undefined, { voice, speech: this.speechOut(), diary, awareness: this.awareness(), people: this.people, nameOf, city: this.cityKnobs(), contained: () => airgapInstalled(globalThis), voiceOf, vault }),
      record: Object.freeze({
        start: (source: RecorderSource) => this.startRecording(source),
        stop: () => this.stopRecording(),
        status: () => this.recorder.state,
        supported: () => Recorder.supported(),
      }),
    })
    return this.bridge
  }

  /**
   * The sound for every player together (they share one context in split screen): on unlocks and enables it, off
   * disables it, a number is the volume in percent. The console's `audio` knob and an allowed city action (`sound`,
   * through cityKnobs) both come here.
   */
  setAudio(arg: 'on' | 'off' | number): void {
    for (const v of this.views) {
      if (arg === 'on') { v.audio.unlock(); v.audio.setEnabled(true) }
      else if (arg === 'off') v.audio.setEnabled(false)
      else if (typeof arg === 'number') v.audio.setVolume(arg / 100)
    }
  }

  /** An open microphone hears the city from this device's loudspeaker, or no longer does (Soundscape.setOverheard): said to every player's sound. */
  setOverheard(on: boolean): void {
    for (const v of this.views) v.audio.setOverheard(on)
  }

  /**
   * The two knobs an allowed city action may turn that are not script facade leaves (06_Make_Decisions/actions.ts
   * CityKnobs): rain mode (the rain-mode switch, the same one the console's `rain` knob and the M key use) and the
   * sound. Handed to the operator tier as senses, so the tier stays built over simControls() and these two closures,
   * never over the engine itself; the tier calls them only under the proposer's lease, after the operator's OK.
   */
  cityKnobs(): CityKnobs {
    return Object.freeze({
      // Refused (in a headset): the action has failed, and says why.
      rain: (on: boolean): void => {
        const said = this.setMatrix(on)
        if (this.matrixOn !== on) throw new Error(`rain mode is ${said}`)
      },
      audio: (level: 'on' | 'off' | number): void => { this.setAudio(level) },
    })
  }

  /** Control glyphs for the input in use; a phone shows touch glyphs even before its first touch. */
  private get glyphs(): GlyphFamily {
    const d = this.input.device
    return familyOf(d === 'gamepad' ? 'gamepad' : this.input.touch ? 'touch' : d, this.input.padFamily)
  }

  /** The Concierge hands over the name the user chose; it labels their avatar in the HUD. */
  setPlayerName(name: string): void {
    this.playerName = name
  }

  /** Who a hired pedestrian goes by (08_Swarm/roster.ts identityLine), for the prompts of the people the operator asks; null for anyone else. */
  private identityOf: ((agent: number) => string | null) | null = null

  /** Hands the engine the roster's view of its pedestrians (App.tsx): read on every prompt, never copied. */
  setIdentities(fn: ((agent: number) => string | null) | null): void {
    this.identityOf = fn
  }

  /** The name a hired pedestrian goes by (08_Swarm/roster.ts), for who proposes a city action (`Mara (agent 17, Design)`); null for anyone else. */
  private nameOfAgent: ((agent: number) => string | null) | null = null

  /** Hands the engine the roster's names for its pedestrians (App.tsx): read when a city action is proposed, never copied. */
  setNameOf(fn: ((agent: number) => string | null) | null): void {
    this.nameOfAgent = fn
  }

  /** One telemetry record for the frame being encoded: real state only, never an invented observation. */
  private frameTelemetry(): AgentTelemetry {
    const s = this.snapshot()
    const k = s.kernel, seen = this.recSeen
    const events = {
      law1: k.law1 > seen.law1 ? k.law1 - seen.law1 : undefined,
      flips: k.sensorFlips > seen.flips ? k.sensorFlips - seen.flips : undefined,
      tier: s.quality.label !== seen.tier ? s.quality.label : undefined,
      panic: k.audit.panic !== seen.panic ? k.audit.panic : undefined,
    }
    seen.law1 = k.law1; seen.flips = k.sensorFlips; seen.tier = s.quality.label; seen.panic = k.audit.panic
    // Under a headset the camera stands where the wearer's own eye is, with their height and their lean: a file gets the
    // body's eye instead (headsetNotice.ts `reads`: nothing measured of a person is saved).
    const at = this.sim.state.avatar, cam = this.rig.headset ? { x: s.customer.x, y: at.feetY + this.rig.eyeHeight, z: s.customer.z } : this.world.camera.position
    return {
      intent: `${s.input.mode === 'vehicle' ? 'Driving' : 'Walking'} · ${s.customer.district}`,
      markdown_log: markdownFor(events),
      confidence: 1,
      spatial_coordinates: [cam.x, cam.y, cam.z],
      state: {
        clock: s.customer.clock, tier: s.quality.label, mode: s.input.mode, heading: s.customer.heading, speedKmh: s.customer.speedKmh,
        kernel: { law1: k.law1, law2: k.law2, law3: k.law3, sensorFlips: k.sensorFlips, shielded: k.shielded, last: k.last },
        audit: { ...k.audit }, fps: Math.round(s.output.fps), drawn: s.process.drawnNear + s.process.drawnFar,
      },
    }
  }

  /**
   * Starts a local-only recording. Called synchronously from the console's Enter keydown so the file picker (and
   * the camera prompt) keep the user activation. Never sends anything anywhere: the sink is a file the user picks,
   * or a download at stop where the picker is unavailable. Resolves with the codec (the console phrases the line).
   */
  private async startRecording(source: RecorderSource): Promise<string> {
    if (this.recorder.state.active) throw new Error('already recording')
    const brand = BRAND.host
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
    const name = `${brand}-${stamp}.agv`
    const picker = (globalThis as { showSaveFilePicker?: (o: unknown) => Promise<FileSystemFileHandle> }).showSaveFilePicker
    // Both prompts are requested before the first await, inside the gesture.
    const filePromise = picker
      ? picker({ suggestedName: name, types: [{ description: 'Agent video', accept: { 'application/octet-stream': ['.agv'] } }] })
      : null
    const camPromise = source === 'camera' ? navigator.mediaDevices.getUserMedia({ video: { width: 1280, height: 720, frameRate: 30 } }) : null
    // A canvas recording under the cinema camera is 24p: the canvas only changes on presented frames.
    const fps = source === 'canvas' && this.pacer ? CINEMA.fps : 30
    // Whichever prompt is refused, the other's grant is released: no camera left on, no empty file left behind.
    const camOff = () => camPromise?.then((m) => m.getTracks().forEach((t) => t.stop()), () => {})
    let sink: RecorderSink
    if (filePromise) {
      let handle: FileSystemFileHandle
      try {
        handle = await filePromise
      } catch (e) {
        void camOff()
        throw e
      }
      // Seekable (the header is finalized at stop) and abortable (a failed start discards the empty file).
      sink = fileSink(await handle.createWritable())
      this.recordingWhere = `saved to ${handle.name || name}`
    } else {
      // MemorySink is seekable too, so the download gets the same finalized header as a picked file.
      sink = new MemorySink((blob) => {
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url; a.download = name; a.click()
        setTimeout(() => URL.revokeObjectURL(url), 10000)
      })
      this.recordingWhere = `downloaded ${name}`
    }
    let track: MediaStreamTrack
    try {
      if (camPromise) {
        track = (await camPromise).getVideoTracks()[0]
        this.cameraTrack = track
      } else {
        track = this.canvas.captureStream(fps).getVideoTracks()[0]
      }
    } catch (e) {
      void camOff()
      await (sink.abort ?? sink.close)()
      throw e
    }
    return this.recorder.start(track, source, sink, { width: 1280, height: 720, framerate: fps, bitrate: 2_000_000, keyframeInterval: 2 * fps })
  }

  private async stopRecording(): Promise<string> {
    if (!this.recorder.state.active) throw new Error('not recording')
    await this.recorder.stop()
    this.cameraTrack?.stop()
    this.cameraTrack = null
    // Resolves with where the file went: the console prints the figures itself from the RecordingState.
    return this.recordingWhere
  }

  /**
   * The Ring-0 operator tier's view of the simulation (operator.ts wraps it in a frozen facade for scripts).
   * Reads come from the newest state the physics realm sent (one step old); writes are commands queued for its
   * next step, validated here for a script's error message and again in the worker, which alone can act on
   * them: vehicle intents are vetted by the Bouncer, tuning is clamped to ranges that can only strengthen
   * stopping, and nothing reaches the laws, the Sanctuary or the crowd's safety nudge.
   */
  simControls(): SimControls {
    if (this.controls) return this.controls
    const sim = this.sim
    const car = (i: number): number => {
      if (!(Number.isInteger(i) && i >= 0 && i < sim.meta.count)) throw new Error(`no vehicle ${i} (0–${sim.meta.count - 1})`)
      return i
    }
    const notDriven = (i: number): number => {
      if (i === sim.state.driving) throw new Error('that car is being driven')
      return i
    }
    const carKeys = Object.keys(CAR_TUNE_RANGE) as (keyof CarTuning)[]
    const lightKeys = Object.keys(LIGHT_TUNE_RANGE) as (keyof LightTuning)[]
    const clampLight = (key: keyof LightTuning, value: number) => {
      const [lo, hi] = LIGHT_TUNE_RANGE[key]
      return Number.isFinite(value) ? Math.min(hi, Math.max(lo, value)) : 1
    }
    this.controls = {
      clock: { hours: () => this.hours, set: (h) => this.debugSetHour(h) },
      quality: {
        state: () => this.quality.governor.state(),
        set: (tier) => { if (tier === 'auto') this.quality.governor.setAuto(true); else this.quality.governor.setTier(tier); this.applyTier() },
      },
      avatar: {
        position: () => ({ x: sim.state.avatar.x, z: sim.state.avatar.z, heading: this.avatarHeading, feetY: sim.state.avatar.feetY }),
        teleport: (x, z, yaw) => this.debugTeleport(x, z, yaw ?? this.input.yaw),
        interact: () => this.interact(),
        walk: (vx, vz, ms) => { requestWalk(this.scriptedWalk, performance.now(), vx, vz, ms) },
      },
      vehicles: {
        count: () => sim.meta.count,
        state: (i) => {
          const p = sim.state.poses, o = car(i) * POSE.stride
          return { x: p[o + POSE.x], z: p[o + POSE.z], heading: p[o + POSE.heading], speed: p[o + POSE.speed], mode: MODES[p[o + POSE.mode]] ?? 'ai', suv: sim.meta.suv[i] }
        },
        setMode: (i, mode) => { sim.send({ c: 'setMode', i: notDriven(car(i)), mode }) },
        recover: (i, x, z, heading) => { sim.send({ c: 'recover', i: car(i), x, z, heading }) },
        // A scripted intent is a player-style command: same Bouncer, same envelope, same latch (in the worker).
        intent: (i, throttle, brake, steer) => { sim.send({ c: 'intent', i: notDriven(car(i)), throttle, brake, steer }) },
        nearest: (x, z) => this.nearestCar(x, z, Infinity),
      },
      physics: {
        tune: () => Object.fromEntries(carKeys.map((k) => [`car.${k}`, this.tuning[k]])),
        set: (key, value) => {
          const k = key.replace(/^car\./, '') as keyof CarTuning
          if (!key.startsWith('car.') || !carKeys.includes(k)) throw new Error(`unknown physics key '${key}' (car.${carKeys.join(', car.')})`)
          this.tuning[k] = clampTuning(k, value)
          sim.send({ c: 'tune', key: k, value })
        },
      },
      shaders: {
        uniforms: () => ({
          ...Object.fromEntries(lightKeys.map((k) => [`light.${k}`, this.world.tuning[k]])),
          'volumetrics.strength': this.volumetricsScale,
          'ao.strength': this.aoScale,
        }),
        set: (key, value) => {
          if (key === 'volumetrics.strength') { this.volumetricsScale = Number.isFinite(value) ? Math.min(2, Math.max(0, value)) : 1; return }
          if (key === 'ao.strength') { this.aoScale = Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 1; return }
          const k = key.replace(/^light\./, '') as keyof LightTuning
          if (!key.startsWith('light.') || !lightKeys.includes(k)) throw new Error(`unknown shader key '${key}' (light.${lightKeys.join(', light.')}, volumetrics.strength, ao.strength)`)
          this.world.tuning[k] = clampLight(k, value)
        },
      },
      crowd: {
        stats: () => this.crowdStats(),
        // Straight off the zero-copy bridge (sharedBridge.ts): the realm's newest publish, no message in between. A
        // publish in progress for every spin (never on the page's thread: it does not block) leaves the last copy.
        positions: () => {
          const b = sim.bridge
          if (b.counts.agents === 0) return new Float32Array(0)
          if (this.crowdXZ.length !== 2 * b.counts.agents) this.crowdXZ = new Float32Array(2 * b.counts.agents)
          if (b.seq === 0) return new Float32Array(0)
          b.agentXZ(this.crowdXZ)
          return this.crowdXZ.slice()
        },
        cull: (c) => {
          const cur = this.quality.live.cull
          this.quality.targets.setCrowd({ lodDistance: c.lodDistance ?? cur.lodDistance, nearRadius: c.nearRadius ?? cur.nearRadius, density: c.density ?? cur.density, maxDistance: c.maxDistance ?? cur.maxDistance })
        },
      },
      kernel: {
        stats: () => this.kernelStats(),
        // Harness-only (never on the script facade), and only on a ?debug page: a production physics worker refuses to
        // weaken the kernel for anyone. Bounded to 20 s in the worker, so a crashed harness cannot leave it on.
        blindSensing: (on, ttlMs = 5000) => {
          if (on && !sim.meta.debug) throw new Error('blinding person sensing is refused by a production physics worker (reload with ?debug to run this harness)')
          sim.send({ c: 'blind', on, ttlMs })
        },
      },
      snapshot: () => this.snapshot(),
    }
    return this.controls
  }

  /** ?debug harness hooks. */
  debugSetHour(h: number): void {
    if (!Number.isFinite(h)) return
    // The console, a brief and a script set the clock here too: in a headset as soon as its light may change (payClock).
    if (this.wearer.worn) { this.clockSet = h; this.clockOwed = 0 }
    else this.hours = ((h % 24) + 24) % 24
  }

  debugTeleport(x: number, z: number, yaw: number): void {
    if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(yaw)) return
    this.sim.send({ c: 'teleport', x, z })
    this.input.yaw = yaw
  }

  /** The ?debug harness's handle on the physics realm (App exposes it only with ?debug; the worker refuses dbg* otherwise). */
  debugSim(): DebugSim {
    return Object.freeze({
      state: () => this.sim.state,
      send: (cmd: SimCommand) => this.sim.send(cmd),
      next: () => new Promise<StepState>((resolve) => { this.waiters.push(resolve) }),
    })
  }

  /**
   * Ring-0 kernel panic: the physics realm's audit found a broken invariant. Severs the real-to-sim bridge (the
   * hardware bus sends its trigger-off report and closes every port), stops the soundscape, freezes the frame
   * loop and tells the host to show the lock screen. The caller then throws SYSTEM LOCKED. Idempotent.
   */
  halt(reason: string): void {
    if (this.halted) return
    this.halted = true
    if (this.lockReason === null) this.lockReason = reason
    // Nobody is left inside a picture that has stopped: the headset goes back to its own room, the page says why.
    try { void this.xr.exit() } catch { /* the halt must complete whatever the headset does */ }
    try { this.netClient?.leave() } catch { /* the halt must complete whatever the socket does */ }
    this.netLetGo('the city has stopped')
    try { this.audio.dispose() } catch { /* the halt must complete whatever the audio stack does */ }
    for (let k = 1; k < this.views.length; k++) try { this.views[k].audio.dispose() } catch { /* likewise */ }
    // DISARM on every robot's door and the relay closed, before the bus closes its ports.
    try { this.robots.panic() } catch { /* likewise */ }
    void Promise.resolve(this.input.hal.dispose()).catch(() => {})
    try { this.onHalt?.(reason) } catch { /* likewise */ }
  }

  // ── The headset (xrSession.ts asks for it, head.ts puts the wearer in the body, xrWearer.ts decides what they are
  //    told and asked, xrView.ts draws it) ──────────────────────────────────────────────────────────────────────────

  /** How the wearer plays (xrComfort.ts). */
  get comfort(): XrComfort {
    return this.wearer.comfort
  }

  /** The page's kept choices, or new ones: in force at once, inside a session too. */
  setComfort(c: XrComfort): void {
    this.wearer.comfort = c
    this.applyComfort()
    this.wearer.refresh()
  }

  private applyComfort(): void {
    const c = this.wearer.comfort, xi = this.xrInput, pace = this.wearerPace
    this.rig.setPosture(c.posture)
    this.rig.ride = c.ride
    xi.snapTo((c.snapDeg * Math.PI) / 180)
    xi.haptics.level = this.hapticsOn ? c.vibration : 'off'
    pace.walk = WALK * footScale(c, false, WALK, RUN)
    pace.run = RUN * footScale(c, true, WALK, RUN)
  }

  /** How the wearer reads: the page's caption size and contrast, the system's wish for less motion (App.tsx). */
  setWearerReading(r: WearerReading): void {
    this.wearer.reading = r
  }

  /** What the microphone is doing, for the wearer's plate: a person must see that they are being heard. */
  setWearerMic(mic: WearerFacts['mic']): void {
    this.wearerMic = mic
  }

  /**
   * A question the city waits on (an agent's proposal: ActCard.tsx) put to whoever wears the headset, or null once it
   * has been answered or withdrawn. It waits here until a session starts and its wearer can see it; the page's own card
   * answers it otherwise.
   */
  askWearer(q: WearerQuestion | null): void {
    this.wearer.put(q)
  }

  /** A headset session is up. */
  get worn(): boolean {
    return this.rig.headset
  }

  /**
   * The body's place goes further than this page: sent to a shared room, or written to a recording. Its steps and its
   * turns are then the sticks' and the keys' alone, never the wearer's own, because what a headset measures of a person
   * is not sent and not saved (headsetNotice.ts `reads`).
   */
  private get bodyOnRecord(): boolean {
    return this.netRoom || this.recorder.state.active
  }

  /**
   * The wearer is put over their body again, facing what they face (the menu's row, or the headset's own recentre). On
   * foot the body turns to where they look, so the view does not turn; at the wheel they face the windscreen. While the
   * body is on record (above) it is not turned by a head: there the view turns to the body. A pinch that was held is
   * over: it was drawn in the space as it stood. False with nobody to put there, or before the headset has said where
   * the head is (the session's first frame with a pose puts them there by itself).
   */
  recentre(): boolean {
    if (!this.rig.headset || !this.rig.posed) return false
    if (this.sim.state.driving < 0 && !this.bodyOnRecord) this.input.yaw = this.rig.facing
    this.rig.recentre()
    this.xrInput.pinches.clear()
    return true
  }

  /** What to press, in words, for what the wearer has in their hands: a pad (glyphs.ts), or the headset's own (xrInput.ts). */
  private wearerWords(): XrWords {
    const input = this.input
    return input.onPad ? padWords(input.padFamily ?? 'generic', input.hand) : this.xrInput.words()
  }

  /** What the plate and the menu read of the city (xrWearer.ts), a few times a second while a headset is worn. */
  private wearerFacts(): WearerFacts {
    const st = this.sim.state, driving = st.driving >= 0, words = this.wearerWords()
    const speed = driving ? st.poses[st.driving * POSE.stride + POSE.speed] : 0
    return {
      prompt: this.xrInput.nearCar ? `Enter the car: ${words.enter}` : null,
      captions: this.captionsOn ? this.captions.lines(this.audio.clock, this.rig.pose).map(wornCaption) : [],
      captionsOn: this.captionsOn,
      mic: this.wearerMic,
      driving: driving ? { kmh: Math.round(Math.abs(speed) * 3.6), gear: speed < -0.3 ? 'R' : Math.abs(speed) < 0.3 ? 'N' : 'D', limitKmh: Math.round(TRAFFIC.speedLimit * 3.6) } : null,
      clock: formatClock(this.hours),
      menuBy: words.menu,
    }
  }

  /**
   * The wearer's hands, once the poll has read them: their menu asked for, steered (a stick, a pad's stick, the forward
   * and back keys, or where they look when nothing with a stick is held) and picked from. While it is up, or they cannot
   * see the city, every other press is dropped here, so none reaches a door or a ping behind it.
   */
  private wearerHands(nowMs: number, padUi: number, turned: boolean): void {
    const w = this.wearer, xi = this.xrInput, input = this.input, held = w.holding
    const asked = xi.takeMenu(), byHand = (asked & XR_MENU_EDGE.toggle) !== 0
    if (byHand || (padUi & PAD_UI.menu) !== 0) w.toggle(nowMs, byHand ? xi.menuFrom : nowMs)
    if (w.menu.open) {
      // The press first: it was made for the row that was lit in the last picture, not for one that lights up in this one.
      if ((asked & XR_MENU_EDGE.pick) !== 0 || input.take('interact')) this.wearerPicked(w.pick(nowMs), true, nowMs)
    }
    if (w.menu.open) {
      const keys = (input.down(CONTROL_KEYS.back) ? 1 : 0) - (input.down(CONTROL_KEYS.forward) ? 1 : 0)
      let y = xi.menuY
      if (Math.abs(input.analog.moveY) > Math.abs(y)) y = -input.analog.moveY
      if (keys !== 0) y = keys
      // Both are told every frame, the head's way too when a stick has just moved the highlight.
      const pushed = w.steer(y, nowMs), looked = w.aim(xi.steers ? null : aimRay(this.rig.pose, this.gaze), nowMs)
      if (pushed || looked) xi.haptics.fire('move', xi.sources)
      // A press that was made for a row the light was still on its way to.
      this.wearerPicked(w.late(nowMs), true, nowMs)
    }
    // The press that sent the menu away is the menu's, whatever else it would have done in the city.
    if (held || w.holding) { input.drain(); this.doorOwed = false }
    else {
      // A seat taken or left moves the whole view: a door pressed again and again waits its turn (xrWearer.ts mayJump).
      if (input.take('interact')) this.doorOwed = true
      if (this.doorOwed && w.mayJump(nowMs)) { this.doorOwed = false; input.press('interact') }
      this.sayUnanswered(padUi)
    }
    if (turned && !xi.driving) {
      w.turned(nowMs)
      xi.haptics.fire('snap', xi.sources, 'right')
      if (w.comfort.snapFade) w.fade.dip(nowMs)
    }
  }

  /**
   * A press that would do nothing in a headset is told so, on the plate and in the hand, before the frame takes it: a door
   * where there is none in reach, a word with a passer-by, the on-screen keys. (A shop's and a home's cards answer for
   * themselves: browse, openHome.)
   */
  private sayUnanswered(padUi: number): void {
    const input = this.input, st = this.sim.state, av = st.avatar, foot = st.driving < 0
    if (foot && input.asks('interact') && this.shopHere < 0 && this.homeHere < 0 && this.nearestCar(av.x, av.z, ENTER_RANGE) < 0) this.toast('Door', 'None in reach.')
    else if (foot && input.asks('talk')) this.toast('Talk', 'Not in the headset yet.')
    else if ((padUi & PAD_UI.keys) !== 0) this.toast('Keys', 'They open on the page, not in the headset.')
    else return
    this.xrInput.haptics.fire('refused', this.xrInput.sources)
  }

  /** A row of the wearer's own menu, taken: `id`, or null where it was a question (xrWearer.ts answers it) or nothing. */
  private wearerPicked(id: string | null, was: boolean, nowMs: number): void {
    const w = this.wearer, xi = this.xrInput
    if (id !== null || (was && !w.menu.open)) xi.haptics.fire('pick', xi.sources)
    // A "More" row has turned the page by itself (xrMenu.ts pick).
    if (id === null || id === 'moreAbove' || id === 'moreBelow') return
    if (id === 'recentre') this.recentre()
    else if (id === 'captions') this.setCaptions(!this.captionsOn)
    else if (id === 'mic') this.onMute?.()
    else if (id === 'clockBack' || id === 'clockForward') this.clockOwed += id === 'clockForward' ? 1 : -1
    else if (id === 'safety') w.safety(nowMs)
    else if (id === 'leave') void this.xr.exit()
    else {
      const c = w.turn(id)
      if (c) { this.applyComfort(); this.onComfort?.(c) }
    }
    w.refresh()
  }

  /**
   * The hours the keys, a pad and the wearer's menu have asked the clock to go: at once on the page. The light of the
   * whole city goes with it, so in a headset what is asked for fast, by a hand or a program (debugSetHour), is one change,
   * made when the flash rule allows it (xrWearer.ts light). The wearer's menu says the time itself.
   */
  private payClock(nowMs: number): void {
    if ((this.clockOwed === 0 && this.clockSet === null) || !this.wearer.light(nowMs)) return
    this.hours = ((this.askedHour % 24) + 24) % 24
    this.clockOwed = 0
    this.clockSet = null
    this.wearer.refresh()
    if (!this.wearer.menu.open) this.toast('Clock', formatClock(this.hours))
  }

  /** Where the clock stands once it has gone as far as it was asked to. */
  private get askedHour(): number {
    return (this.clockSet ?? this.hours) + this.clockOwed
  }

  /** The headset's part of a frame once the head is posed: the black over a jump, what the hands feel, the words and the menu. */
  private showWearer(nowMs: number, dt: number, st: StepState): void {
    const w = this.wearer, xi = this.xrInput, felt = this.felt, driving = st.driving >= 0
    if (this.rig.takeJump()) w.jumped(nowMs)
    if (driving !== felt.atWheel) { felt.atWheel = driving; w.refresh(); xi.haptics.fire('door', xi.sources) }
    if (this.contactPulse.count !== felt.contacts) { felt.contacts = this.contactPulse.count; xi.haptics.fire('contact', xi.sources) }
    // The limiter holding the wheels back is felt through the hands that hold them, as it is on a pad.
    if (driving && st.haptics.limited) xi.haptics.hum(xi.sources, HAPTICS.limiter)
    const v = w.frame(nowMs, dt, this.rig, () => this.wearerFacts(), () => { xi.haptics.fire('notice', xi.sources) })
    this.xrShown.exposure = this.gpu.renderer.toneMappingExposure
    this.xrView.update(Object.assign(this.xrShown, v))
  }

  /** What the ?debug harness and the browser check read of a session: what is shown and set, and nothing measured of the wearer. */
  xrDebug(): object {
    return { state: this.xr.state, posed: this.rig.posed, ...this.wearer.describe() }
  }

  /**
   * A step out of a moving car refused under a headset: the refusal's chime in the wearer's ears (a hand has no
   * actuator to buzz), and the words on their plate and the page.
   */
  private refuseStepOut(): void {
    this.audio.chime('refused', 'step out')
    this.toast('Headset', 'Stop the car to step out')
  }

  /** The headset's side of the engine (xrSession.ts XrHost). */
  private xrHost(): XrHost {
    return {
      frame: (nowMs) => this.frame(nowMs),
      sources: (list) => this.input.hal.setHeadset(list),
      menu: (_src, began) => this.wearer.toggle(performance.now(), began),
      // While the wearer does not see the city the page is told nobody does: what it would ask them it asks there.
      looking: (on) => { this.wearer.looking(on); this.onWorn?.(on) },
      recentred: () => { this.recentre() },
      select: (src, ray) => {
        if (this.wearer.away) return
        if (this.wearer.menu.open) {
          const now = performance.now()
          this.wearerPicked(this.wearer.tap(ray && this.rig.rayToCity(ray, this.gaze), now), true, now)
          return
        }
        // A tap with no controller (a quick pinch, a screen's tap): the interaction at hand, else a ping where the head
        // looks; out of a car only once it has stopped, since a corrective pinch at speed is easily made by mistake
        // (buzzed on a pointer that has an actuator, a stylus or a trigger; told on the monitor).
        const st = this.sim.state
        if (st.driving >= 0 && Math.abs(st.poses[st.driving * POSE.stride + POSE.speed]) >= XR_STEP_OUT_SPEED) {
          this.xrInput.haptics.fireOn('refused', src)
          this.refuseStepOut()
          return
        }
        const near = st.driving >= 0 || this.nearestCar(st.avatar.x, st.avatar.z, ENTER_RANGE, true) >= 0
        this.input.press(near ? 'interact' : 'ping')
      },
      started: (mode, blend) => {
        const raining = this.matrixOn
        if (raining) this.setMatrix(false)
        this.rainKept = raining
        this.toast('Headset', `${mode === 'immersive-ar' ? 'AR' : 'VR'} on${blend !== 'opaque' ? ', passthrough' : ''}`)
        this.rig.setHeadset(composerFor(this.gpu.renderer as unknown as XrRendererLike), this.xr.floorless)
        if (this.pacer) this.pacer.passthrough = true
        this.applyTier()
        this.marked = false
        this.felt.atWheel = this.sim.state.driving >= 0
        this.felt.contacts = this.contactPulse.count
        this.doorOwed = false
        this.wearer.begin(performance.now())
        this.xrView.begin()
        this.onWorn?.(true)
      },
      ended: () => {
        this.rig.setHeadset(null)
        if (this.pacer) this.pacer.passthrough = false
        this.wearer.end()
        this.xrView.end()
        this.applyTier()
        if (this.rainKept) this.setMatrix(true)
        if (!this.disposed) { this.resize(); this.toast('Headset', 'off') }
        this.onWorn?.(false)
      },
    }
  }

  /**
   * The touch menu's Headset item: leaves the headset, or asks for VR (AR where VR is not offered), which brings up the
   * safety notice.
   */
  toggleXr(): void {
    if (this.xr.presenting) { void this.xr.exit(); return }
    const line = this.enterXr(this.xrModes.vr || !this.xrModes.ar ? 'immersive-vr' : 'immersive-ar')
    // A refusal is said; the notice coming up says itself.
    if (line !== NOTICE_FIRST) this.toast('Headset', line)
  }

  /**
   * A headset asked for, from the menu or the console: the page's safety notice comes up, every time (whoever puts the
   * headset on next may be somebody else), and its Start begins the session (startXr). Answers in words what happened.
   */
  enterXr(mode: XrSessionMode): string {
    const refusal = this.xrRefusal()
    if (refusal !== null) return refusal
    if (!this.onXrNotice) return 'refused: the safety notice cannot be shown here'
    this.onXrNotice(mode)
    return NOTICE_FIRST
  }

  /** Why no session can start here whatever is agreed to, or null. */
  private xrRefusal(): string | null {
    if (this.disposed || this.halted) return 'the city has stopped'
    if (this.views.length > 1) return 'no headset while the screen is split'
    return this.xr.refusal
  }

  /**
   * The safety notice's Start (HeadsetNotice.tsx) and nothing else's: the session asked for. Synchronous up to the
   * browser's request, so it is called inside the press. Why not is a toast, and how it went comes back in words for a
   * console that asked. A session that starts earns Optics and cinema here, whoever asked for it: the notice stands
   * between the console's `xr` and the session too.
   */
  startXr(mode: XrSessionMode): Promise<string> {
    const refusal = this.xrRefusal()
    return (refusal === null ? this.xr.enter(mode) : Promise.resolve(refusal)).then((line) => {
      if (!this.xr.presenting) this.toast('Headset', line)
      else this.deed('optics')
      return line
    })
  }

  /** The console's `xr [vr|ar|off|notice|recentre]`: the status line, the session asked for or ended, the safety notice, the wearer put over their body. */
  xrCommand(arg?: 'vr' | 'ar' | 'off' | 'notice' | 'recentre'): string | Promise<string> {
    if (arg === undefined) return this.xrLine()
    if (arg === 'off') return this.xr.presenting ? this.xr.exit().then(() => 'off') : 'off: no session'
    if (arg === 'recentre') return this.recentre() ? 'recentred' : this.rig.headset ? 'not yet: the headset has not said where the head is' : 'off: no session'
    if (arg === 'notice') {
      if (!this.onXrNotice) return 'refused: the safety notice cannot be shown here'
      this.onXrNotice(null)
      return 'notice: on the page'
    }
    return this.enterXr(arg === 'ar' ? 'immersive-ar' : 'immersive-vr')
  }

  /** One line for the HUD and the console: the session's state, or what the browser offers. */
  private xrLine(): string {
    if (!this.xr.possible) return 'unsupported: no WebXR bound to WebGPU in this browser'
    if (this.xr.presenting || this.xr.state === 'entering') return this.xr.describe()
    const m = this.xrModes
    const modes = [m.vr ? 'vr' : '', m.ar ? 'ar' : ''].filter(Boolean)
    return `off: ${modes.length ? `${modes.join(' and ')} available (xr ${modes[0]})` : 'no immersive session offered'}`
  }

  dispose(): void {
    this.disposed = true
    this.stopLongTasks()
    this.xr.dispose()
    this.xrView.dispose()
    if (this.recorder.state.active) void this.recorder.stop().catch(() => {})
    this.cameraTrack?.stop()
    this.netUnvoice?.()
    try { this.netClient?.leave() } catch { /* the socket may be gone */ }
    this.netLetGo('the city has stopped')
    this.audio.dispose()
    for (let k = 1; k < this.views.length; k++) this.views[k].audio.dispose()
    this.netView.dispose()
    this.staffView.dispose()
    this.built.dispose()
    this.craftView?.dispose()
    // Input.dispose() also disposes the hardware bus, which resets trigger effects and closes ports.
    this.input.dispose()
    this.sim.terminate()
    releaseGpu(this.gpu)
  }
}
