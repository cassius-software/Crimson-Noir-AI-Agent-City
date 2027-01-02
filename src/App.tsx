// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the page's React shell: the city (`GuiShell`) or the console alone (`TtyShell`, under
 * `?boot=tty`), the engine mounted with the page's options, and around it the boot veil, the HUD, the concierge, the
 * wardrobe card and the touch and console overlays. A first visit opens on the concierge's onboarding instead
 * (07_Execute_Actions/onboarding), which builds the lakefront metropolis in the background and hands the city its
 * outcome; the map walked (the metropolis, the embedded region, or the procedural city) is decided here (loadMap). It builds what the engine is handed through its seams instead of
 * importing (the cognition router with the model kept in this page, the network client), keeps the visitor's look and
 * session token, and screens the room's names and chat under 14A once more as they arrive. The model file kept in this
 * page is picked here too: one hidden file input, opened from the console's `ask file` or the Menu, or a file dropped on
 * the city on a desktop. The operator's progression reaches the city here too: the page's one keeper (progress.ts) is
 * earned into by the engine's deeds, the recruiter's arrivals and understood requests, and the wardrobe card, and its one
 * listener cues each success (the engine's chime and tap, the HUD's chip). The homes' furnishing is kept here too: the
 * saved record (05_Observe_Environment/homeStore.ts), saved on every edit the home card commits and handed to the engine
 * with what the shopkeeper says is owned, which draws the homes and makes their furniture solid. A rest at home (the
 * home card's Rest tab) goes through the same keeper, where the engine allows furnishing, with the deed's level and the
 * kinds of furniture the engine draws there. The person near the player can be talked to here too: the conversation
 * (07_Execute_Actions/talk.ts) is built with the engine, ticked after each frame, offered every heard line before Sloane,
 * blocked by the page's own cards, and drawn as a label over their head and a panel where Sloane's card stands.
 * What breaks if it is removed? Nothing is mounted: the page is blank.
 */
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Engine, type EngineOptions } from './07_Execute_Actions/engine.ts'
import { Hud } from './07_Execute_Actions/Hud.tsx'
import { Terminal, type TerminalHandle } from './07_Execute_Actions/terminal/Terminal.tsx'
import { consoleDisk } from './07_Execute_Actions/consoleDisk.ts'
import type { LookBridge, ModelBridge, NetBridge, PendingAct, TerminalBridge } from './07_Execute_Actions/terminal/bridge.ts'
import { consoleBridge } from './07_Execute_Actions/terminal/consoleBridge.ts'
import { LESSONS_KEY } from './07_Execute_Actions/terminal/lessons.ts'
import { hudLine, onDeviceReady, recruitBridge, Recruiter, speechEnv } from './08_Swarm/recruitment.ts'
import {
  isOpen as micIsOpen, Microphone, micConstraints, micEnv, micPlace, recognitionWords, voiceStatus, type MicUtterance,
} from './04_Connect_Hardware/microphone.ts'
import { CityCover, COVER } from './04_Connect_Hardware/cityCover.ts'
import { accessBridge, accessFromQuery, applyAccess, applyGlass, CAPTION_PX, cycleScale, glassOf, glassTurns, highContrast, keepAccess, loadAccess, saveAccess, solidGlass, toggleContrast, toggleGlass, type AccessSettings, type GlassMachine } from './07_Execute_Actions/access.ts'
import { toggleFade } from './07_Execute_Actions/access.ts'
import { fadeFacts, fadeHeldBy, fadeInForce } from './07_Execute_Actions/idleFade.ts'
import { mountIdleFade, type IdleFadeHost } from './07_Execute_Actions/idleFadeHost.ts'
import { screenFactor, uiZoom } from './07_Execute_Actions/screenFit.ts'
import { browserDwellEnv, DwellClicker } from './04_Connect_Hardware/dwell.ts'
import { browserScanEnv, Scanner } from './04_Connect_Hardware/scanning.ts'
import { Announcer } from './07_Execute_Actions/announcer.ts'
import { TEAM_TICK_MS, TeamRunner } from './08_Swarm/team.ts'
import { TaskRouter } from './08_Swarm/taskRouter.ts'
import { deferredLedger, followRecruiter, indexedDbLedger, memoryBridge, SwarmMemory } from './08_Swarm/memory.ts'
import { airgapInstalled, loopbackFetch } from './02_Define_The_Rules/airgap.ts'
import {
  shellGpuMemory, shellModel, shellModelFetch, shellRunner, shellSpeechFetch,
} from './07_Execute_Actions/desktopShell.ts'
import type { InPageMind, InUseLocks } from './09_Cognition/inPage.ts'
import type { PageDevice } from './09_Cognition/pageMind.ts'
import { runtimeMode } from './09_Cognition/inPageCaps.ts'
import { fits, placement, type GpuMode, type PlanEnv } from './09_Cognition/inPagePlan.ts'
import { createModelStore, roomRefusal, workerCopy, workerPart, type KeptModel, type PartSession } from './09_Cognition/modelStore.ts'
import { APP_MODEL, RETIRED, SITE_MANIFEST, SITE_MODEL, downloadSiteModel, fetchSiteModel, launcherServes, parseManifest, siteUrl, type SiteFetch, type SiteModelFrom, type SiteModelHost, type SiteModelLine, type SiteModelOffer, type SiteModelPin, type SiteModelProgress } from './09_Cognition/siteModel.ts'
import {
  AUTO_KEY, createAutoRecord, createLoadedMark, createSiteAuto, formerInUse, formerKept, healChoice, keepReplacing,
  ownChoice, ownModel, readLink, tidyFormer, type AutoFacts, type AutoLocks, type AutoStore, type FormerHost,
  type KeptName, type LoadedMark,
} from './09_Cognition/siteAuto.ts'
import { CONSENT_KEY, GET_IT, NOT_NOW, askLine, createAsk, createConsent, withdrawOnStop, type ModelAsk } from './09_Cognition/modelConsent.ts'
import { createSiteJob, SiteJobHeld, type SiteJobHow } from './09_Cognition/siteJob.ts'
import { bindBrain, createBrainReadout, readBrain, subscribeBrain, type SiteFacts } from './09_Cognition/brainReadout.ts'
import CopyWorker from './09_Cognition/modelStore.worker.ts?worker&inline'
import SpeechWorker from './09_Cognition/speech.worker.ts?worker&inline'
import { SpeechEngine, speechNote, type Heard, type SpeechWorkerLike } from './09_Cognition/speechEngine.ts'
import { APP_NO_SPEECH, speechFrom, speechSize, speechStore } from './09_Cognition/speechPack.ts'
import { createWllamaRuntime } from './09_Cognition/wllamaRuntime.ts'
import { canShareMemory } from './07_Execute_Actions/sharedBridge.ts'
import { trackWorker } from './07_Execute_Actions/longTasks.ts'
import { createLocalSpeech } from './09_Cognition/localSpeech.ts'
import { createNetClient } from './10_Network/netClient.ts'
import { admissibleChat, admissibleName } from './10_Network/replication.ts'
import type { NetControls } from './07_Execute_Actions/engine.ts'
import { GATE_CHECK_NAMES, type GateHandle, type GateLease, type Mind, type SkillGate } from './07_Execute_Actions/operator.ts'
import { TouchControls, type TouchMenuHost } from './04_Connect_Hardware/TouchControls.tsx'
import { menuItems, type MenuItem } from './04_Connect_Hardware/menuItems.ts'
import { expectKeys, keysBlocked, keysHost, summonKeys } from './04_Connect_Hardware/keysHost.ts'
import { PAD_UI } from './04_Connect_Hardware/gamepad.ts'
import { PadMenu } from './07_Execute_Actions/PadMenu.tsx'
import { isEditableTarget } from './04_Connect_Hardware/input.ts'
import type { SipocSnapshot } from './05_Observe_Environment/telemetry.ts'
import { BootVeil } from './07_Execute_Actions/BootVeil.tsx'
import { SoundCheckCard, type SoundCheckHost, type SoundCheckKept } from './07_Execute_Actions/SoundCheckCard.tsx'
import { LockScreen, RecoveryCard } from './07_Execute_Actions/RecoveryCard.tsx'
import { ActCard } from './07_Execute_Actions/ActCard.tsx'
import { usePadNav } from './07_Execute_Actions/padNav.ts'
import { AUTO_RELOAD_KEY, autoReload, BOOT_STAGE, classify, explainHalt, firstScreen, FRAME_FAULT, haltClass, KERNEL_RESTART_KEY, kernelRestartAddress, pageEnv, parseKernelRestart, platformOf, recentGpuLosses, type KernelRestartNote } from './07_Execute_Actions/bootFailure.ts'
import { keptOutput, outputKind, smallSpeaker, soundGrade } from './07_Execute_Actions/speakers.ts'
import { GPU_BACK_FOR_MS, gpuBack, probeGpu, WebGPUUnavailableError, type GpuProbe } from './01_Initialize_World/gpuDevice.ts'
import { crowdKernelOf } from './03_Spawn_Agents/crowdSensor.ts'
import { KernelResetError } from './03_Spawn_Agents/crowdKernelMemory.ts'
import { Concierge, type AppModelLine } from './07_Execute_Actions/Concierge.tsx'
import { TalkController } from './07_Execute_Actions/talk.ts'
import { TalkLabel, TalkPanel } from './07_Execute_Actions/TalkLayer.tsx'
import { talkWho } from './08_Swarm/talkLines.ts'
import { Customizer } from './07_Execute_Actions/Customizer.tsx'
import { StoreCard } from './07_Execute_Actions/StoreCard.tsx'
import { GarageCard } from './07_Execute_Actions/GarageCard.tsx'
import { createCarConsole } from './07_Execute_Actions/carConsole.ts'
import { STOCK, type Build } from './07_Execute_Actions/carBuild.ts'
import type { VehicleKind } from './07_Execute_Actions/car.ts'
import { HomeCard, type FurnishHooks } from './07_Execute_Actions/HomeCard.tsx'
import { createShopkeeper, progressionPurse, type Shopkeeper } from './07_Execute_Actions/shopkeeper.ts'
import { changeLookLocked, heldWords, type Owns } from './07_Execute_Actions/lookLock.ts'
import { itemById, type StoreItem } from './07_Execute_Actions/storeCatalog.ts'
import { DEED_BASE, PROPERTY_KINDS } from './01_Initialize_World/properties.ts'
import { FURNITURE_BASE, SHAPE_IDS, comfortOf } from './02_Define_The_Rules/homeLayout.ts'
import { homePlaced, roomName } from './07_Execute_Actions/homeView.ts'
import { deedOf } from './02_Define_The_Rules/homeGrid.ts'
import { loadHomes, saveHomes, type HomeRecord } from './05_Observe_Environment/homeStore.ts'
import { carry, loadStaff, postOf, postTo, saveStaff, standDownAt, type StaffRecord } from './05_Observe_Environment/staffStore.ts'
import { loadProfile, seedFromName, type Profile } from './05_Observe_Environment/profile.ts'
import { loadLook, saveLook } from './05_Observe_Environment/lookStore.ts'
import { loadGarage, saveGarage, withGarageBuild, type Garage } from './05_Observe_Environment/garageStore.ts'
import { describeLook, heightScale, LOOK_SLOTS, lookFromSeed, lookSwatch, type Look, type LookChange } from './03_Spawn_Agents/look.ts'
import { PLAYER_INDEX } from './03_Spawn_Agents/crowdCompute.ts'
import { clampPlayers } from './07_Execute_Actions/viewports.ts'
import type { PlanStep } from './06_Make_Decisions/intent.ts'
import { BRAND } from './brand.ts'
import embeddedRegion, { regionFirst } from 'virtual:region-pack'
import { validatePack, type RegionPack } from './01_Initialize_World/region/pack.ts'
import { ZONE, type Zone } from './01_Initialize_World/lakefront.ts'
import { LakefrontBuilder } from './01_Initialize_World/lakefrontClient.ts'
import { builderPort } from './01_Initialize_World/lakefrontWorkerPort.ts'
import { screenNames } from './01_Initialize_World/assets/cc0.ts'
import { Onboarding, type Outcome } from './07_Execute_Actions/onboarding/Onboarding.tsx'
import { CONCIERGE_NAME, loadMapChoice, loadOnboarding, mapWanted, needsOnboarding, onboardingPackFor, placeWanted, saveMapChoice, type MapChoice, type SavedOnboarding } from './07_Execute_Actions/onboarding/script.ts'
import { personChat, SLOANE_REWORD_MS, scriptedVoice, sloaneChat, sloaneVoice, type Chat, type Voice } from './07_Execute_Actions/onboarding/voice.ts'
import { ConciergeSpeaker, conciergeBridge, synthEnv, type ConciergeOut } from './07_Execute_Actions/onboarding/speaker.ts'
import { heardNow } from './07_Execute_Actions/onboarding/heard.ts'
import { familyOf, useMentor } from './07_Execute_Actions/onboarding/useMentor.ts'
import { FirstWalkCard } from './07_Execute_Actions/onboarding/FirstWalk.tsx'
import { ASK_LABEL, ModelAskBar } from './07_Execute_Actions/ModelAskBar.tsx'
import { createExam } from './07_Execute_Actions/onboarding/exam.ts'
import { loadFirstWalk, needsFirstWalk } from './07_Execute_Actions/onboarding/firstWalkStore.ts'
import { beaconOf, machineOf, useFirstWalk } from './07_Execute_Actions/onboarding/useFirstWalk.ts'
import { ROOM, toWorld } from './01_Initialize_World/interiors.ts'
import { yawFacing } from './07_Execute_Actions/head.ts'
import { MAX_WALK_MS } from './07_Execute_Actions/scriptedWalk.ts'
import { cueOf, earnFromRecruiter, hudProgress, pageProgress, progressBridge, restOffer, restTake, worthCue, type ProgressCue } from './07_Execute_Actions/progress.ts'
import { SKILL_TITLE } from './02_Define_The_Rules/progression.ts'
import { agentBridge, identityLine, Roster, voiceProfile } from './08_Swarm/roster.ts'
import { parseRequest, SKILLS } from './03_Spawn_Agents/skills.ts'
import { FiveWhys } from './06_Make_Decisions/intent.ts'
import { swarmTeam, teamRows } from './06_Make_Decisions/dispatch.ts'
import type { GoalPlan } from './07_Execute_Actions/terminal/bridge.ts'
import type { Voice as SpeechVoice } from './07_Execute_Actions/operator.ts'
import type { Event as MentorEvent } from './09_Cognition/tutorial.ts'
import { WALK, assistTargetOf, passedBanner, type WalkEvent } from './09_Cognition/firstWalk.ts'
import { cycleLanguage, langBridge } from './lang/browser.ts'
import { tr } from './lang/store.ts'
import { useLang } from './lang/useLang.ts'

const HUD_INTERVAL_MS = 100
/**
 * Frames in a row that may throw once the city is up before it halts as a frame-loop fault (bootFailure.ts): one
 * transient throw costs a frame, not the session; a throw on every frame is a stopped city with a card, not a frozen one.
 */
const FRAME_FAULTS = 30
/** How long the veil waits for the page's own restart on a lighter crowd kernel before the card comes up after all, ms. */
const KERNEL_RESTART_GRACE_MS = 8000

/** This tab's note of its own restart on a lighter crowd kernel, while it counts (bootFailure.ts); null without one. */
function kernelRestartNote(): KernelRestartNote | null {
  try {
    return parseKernelRestart(sessionStorage.getItem(KERNEL_RESTART_KEY), Date.now())
  } catch {
    return null
  }
}

/** Takes ?kernel= off the address without loading anything (the page's own restart put it there). Never throws. */
function dropKernelWord(): void {
  try {
    const url = new URL(window.location.href)
    if (!url.searchParams.has('kernel')) return
    url.searchParams.delete('kernel')
    window.history.replaceState(window.history.state, '', url.toString())
  } catch {
    // An address the browser will not rewrite in place (some file: pages): the word stays, harmlessly.
  }
}

/**
 * Leaves the note for the page this one is about to become. False where this tab already restarted itself within the
 * note's time: a second restart so soon would be a loop (a host that dropped the kernel from the address), and the
 * card is shown instead. False too where the note cannot be read back (no session storage for this page): a page
 * that can keep nothing cannot count its restarts or the GPU's losses, so there the card's own Restart, which goes
 * to the lighter kernel, is the one way on.
 */
function noteKernelRestart(note: Omit<KernelRestartNote, 'at'>): boolean {
  if (kernelRestartNote()) return false
  try {
    sessionStorage.setItem(KERNEL_RESTART_KEY, JSON.stringify({ ...note, at: Date.now() } satisfies KernelRestartNote))
  } catch {
    // No session storage for this page.
  }
  return kernelRestartNote() !== null
}
/** Where the cognition router's settings (the provider, each provider's server and model, the network key) are kept between visits. */
const COGNITION_KEY = 'civic-simulation:cognition:v2'
/** Where the local speech server's settings (its server, voice, model, auto) are kept between visits. */
const SPEECH_KEY = 'civic-simulation:speech:v1'
/** Characters of a streaming answer the HUD shows. */
const ANSWER_TAIL = 72
/** Where the network session token (`net join <url> <token>`) is kept between visits, like the cognition key; never in the page source. */
const NET_TOKEN_KEY = 'civic-simulation:net:v1'
/** The elite tier's passphrase record (operator.ts EliteVault): a salted hash, never the words. */
const ELITE_KEY = 'civic-simulation:elite:v1'

/** The page's own fetch, held to this machine (airgap.ts loopbackFetch): the model and speech clients speak through it. */
const pageFetch = loopbackFetch((url, init) => window.fetch(url, init))
/**
 * The one fetch beyond this machine: a file the web copy serves beside the page (09_Cognition/siteModel.ts siteUrl, a
 * models/ path on the page's own origin, which the air gap main.tsx installed admits as connect-src 'self' does), only
 * for the site's model: its manifest and the model itself, got by the page once the city is on screen where siteAuto.ts
 * says so, or when the visitor taps for it on Sloane's card. The NixOS launcher's page asks the same of its own origin,
 * which is this machine's (launcherSource).
 */
const siteFetch: SiteFetch = (path, init) => window.fetch(siteUrl(path, window.location.href), init)

/**
 * Where this build gets Sloane's model (09_Cognition/siteModel.ts): the web copy from its own site, beside the page
 * (SITE_MODEL over siteFetch, webSource); the Windows app from beside itself, where its installer put it (APP_MODEL
 * over the shell's read of that one file, appSource: desktopShell.ts shellModelFetch); the NixOS package from its
 * launcher, which serves it beside the page on 127.0.0.1 (APP_MODEL over siteFetch, launcherSource: tools/web/launch.mjs,
 * tools/nix/model.nix). Everything after it (the device's and the storage's checks, the pin's size and SHA-256 on every
 * byte, the keep, the page's own start, the card) is one and the same.
 */
interface ModelSource {
  readonly from: SiteModelFrom
  readonly pin: SiteModelPin
  readonly fetch: SiteFetch
  /** This page is one the source serves a model to at all: the web copy (it names a web app manifest), the app's
   *  window, the page the launcher opened with models=1. */
  served(): boolean
  /** The source's offer of the pin: null where it has none; a throw where it could not say just now (asked again later). */
  offer(signal: AbortSignal): Promise<SiteModelOffer | null>
  /** Getting it uses the connection (the site's); the app's own file and the launcher's never leave the machine. */
  readonly online: boolean
  /** The HUD's line while it is got, at `pct` percent. */
  line(pct: number): string
  /** What a pick, a drop or the page's own start is told while it is got. */
  readonly coming: string
}

/**
 * The offer of `pin` in the manifest served beside the page (09_Cognition/siteModel.ts SITE_MANIFEST). A server that
 * answers with the manifest, or says it has none (404, 410), is asked once a visit; one that could not be reached, or
 * could not answer just now (a 429, a 5xx), is asked again next time.
 */
const manifestOffer = (pin: SiteModelPin, who: string) => async (signal: AbortSignal): Promise<SiteModelOffer | null> => {
  const r = await siteFetch(SITE_MANIFEST, { cache: 'no-cache', signal })
  if (r.ok) return parseManifest(await r.text(), pin)
  void r.body?.cancel().catch(() => undefined)
  if (r.status === 404 || r.status === 410) return null
  throw new Error(`${who} answered ${r.status}`)
}

/** The web copy's model, from its own site. */
const webSource = Object.freeze<ModelSource>({
  from: 'site',
  pin: SITE_MODEL,
  fetch: siteFetch,
  // Only the web copy (the page tools/web/pwa.mjs builds, which names a web app manifest) is served with this model
  // beside it: dist/index.html served by a preview has nothing beside it to ask for (the launcher's is launcherSource).
  served: () => /^https?:$/.test(window.location.protocol) && document.querySelector('link[rel="manifest"]') !== null,
  offer: manifestOffer(SITE_MODEL, 'the site'),
  online: true,
  line: (pct) => `getting the model from this site ${pct}%`,
  coming: 'the model this site serves is on its way to this page',
})

/** The Windows app's model, from beside the app, over the shell's read (`fetch`: desktopShell.ts shellModelFetch). */
const appSource = (fetch: SiteFetch): ModelSource => Object.freeze<ModelSource>({
  from: 'app',
  pin: APP_MODEL,
  fetch,
  served: () => true,
  // The shell says whether the file is there with exactly the pin's name and size (none: the bare .exe); asked once a
  // visit, as the site's manifest is, and again later when the shell did not answer in time (shellModel throws).
  offer: () => shellModel(APP_MODEL),
  online: false,
  line: (pct) => `copying the app's model into the page ${pct}%`,
  coming: "the app's model is being copied into this page",
})

/**
 * The NixOS package's model, served beside the page by the launcher that opened it (tools/web/launch.mjs, from the
 * package's tools/nix/model.nix): the desktop's model, as the Windows app's, asked of the page's own origin on
 * 127.0.0.1, so nothing leaves the machine and the connection is not looked at.
 */
const launcherSource = Object.freeze<ModelSource>({
  from: 'launcher',
  pin: APP_MODEL,
  fetch: siteFetch,
  served: () => launcherServes(window.location.href),
  offer: manifestOffer(APP_MODEL, 'the launcher'),
  online: false,
  line: (pct) => `copying the launcher's model into the page ${pct}%`,
  coming: "the launcher's model is being copied into this page",
})

/**
 * Where Sloane's model comes from on this build: the Windows app reads the one its installer put beside it, through
 * the shell; the page the NixOS launcher opened with models=1 asks the launcher; any other page is the web copy's (or
 * has nothing beside it: webSource.served).
 */
const modelSource = (): ModelSource => {
  const shellFetch = shellModelFetch(APP_MODEL)
  return shellFetch ? appSource(shellFetch) : launcherServes(window.location.href) ? launcherSource : webSource
}

/** `make()` the first time it is asked for, and the same value every time after. */
function once<T>(make: () => T): () => T {
  let made: { value: T } | null = null
  return () => (made ??= { value: make() }).value
}

/**
 * One copy worker (modelStore.worker.ts, bundled into this file like the physics worker), counted among the page's
 * live workers (longTasks.ts) until workerCopy (or workerPart, for a download straight into the page) ends it.
 */
function copyWorker(): Worker {
  const worker = new CopyWorker({ name: 'model-copy' })
  const untrack = trackWorker()
  const terminate = worker.terminate.bind(worker)
  worker.terminate = () => { terminate(); untrack() }
  return worker
}

/**
 * The runtime under the model kept in this page (09_Cognition/wllamaRuntime.ts), one per page, made the first time
 * that model is asked about (whether this page can run one included): it starts nothing until a model loads.
 * ?debug lets its native log through.
 */
const PAGE_RUNTIME = once(() => createWllamaRuntime({ debug: new URLSearchParams(window.location.search).has('debug') }))
/**
 * Why this page cannot run the model kept in it (inPageCaps.ts runtimeMode: the browser lacks a piece, or the page was
 * opened from a file), or null: where it cannot, the Menu offers no Model file and `ask file` opens no picker.
 */
const PAGE_MODEL_REFUSAL = once((): string | null => {
  const mode = runtimeMode(PAGE_RUNTIME().caps())
  return mode.ok ? null : mode.reason
})
/**
 * Where the page keeps model files (its own storage, 09_Cognition/modelStore.ts), one per page, each file copied by a
 * worker of its own, and the site's model (or the app's, or the launcher's) downloaded straight into it by another
 * (workerPart). The parts it leaves to be picked up are this build's two pins'; any other part is swept.
 */
const PAGE_MODELS = once(() => createModelStore({ copy: workerCopy(copyWorker), part: workerPart(copyWorker), parts: [SITE_MODEL, APP_MODEL] }))

/** The speech recogniser's worker (speech.worker.ts, bundled into this file like the physics worker), counted among the page's live workers until it is ended. */
function speechWorker(): SpeechWorkerLike {
  const worker = new SpeechWorker({ name: 'speech' })
  const untrack = trackWorker()
  const terminate = worker.terminate.bind(worker)
  worker.terminate = () => { terminate(); untrack() }
  return worker as unknown as SpeechWorkerLike
}
/**
 * The page's own speech recogniser (09_Cognition/speechEngine.ts), one per page: it reads what the microphone hears
 * into words on this device, in any browser or app that runs it, from the speech pack (speechPack.ts speechFrom): the
 * web copy's from its own site, beside the page (over siteFetch: the page's own site and nowhere else); an app's from
 * inside the app, with the same fetch where its page is served over http (Windows, Android) and through the shell
 * where it is not (macOS, Linux, iOS: desktopShell.ts shellSpeechFetch). It starts nothing until the microphone is
 * open. Only the web copy links a web app manifest (the site model's rule too): the launcher and a preview are not
 * asked. In the web copy, where the browser says nothing of its connection (Safari, Firefox), a phone or a tablet is
 * taken as possibly on mobile data: the pack then waits for the visitor's own press. An app carries the pack, so it
 * waits for nothing, and one built without it says so in its own words.
 */
const PAGE_SPEECH = once(() => {
  const linked = document.querySelector('link[rel="manifest"]') !== null
  const from = speechFrom(pageEnv().native, window.location.protocol, linked)
  const app = from === 'app' || from === 'shell'
  return new SpeechEngine({
    fetch: (from === 'shell' ? shellSpeechFetch() : null) ?? siteFetch,
    worker: speechWorker,
    served: () => from !== null,
    ...(app ? { none: APP_NO_SPEECH } : {
      link: () => readLink(navigator),
      unknown: () => (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
        ? 'this browser does not say whether this device is on mobile data'
        : null),
    }),
    store: speechStore(typeof caches === 'undefined' ? null : caches),
  })
})
/** How long the pill shows the sentence it last understood. */
const SAID_MS = 6_000
/** The module that builds the page's cognition router and its providers, for the city and the console alike. */
type PageMindModule = typeof import('./09_Cognition/pageMind.ts')
let pageMindLoad: Promise<PageMindModule> | null = null
/**
 * The page's cognition router and its providers (09_Cognition/pageMind.ts), loaded the first time they are needed: by
 * the city as its engine starts, by the onboarding's first line, and by the console alone at its first `ask`. A dynamic
 * import, so the console starts without any of it; a load that failed is tried again the next time.
 */
const PAGE_MIND = (): Promise<PageMindModule> => (pageMindLoad ??= import('./09_Cognition/pageMind.ts').catch((e: unknown) => {
  pageMindLoad = null
  throw e
}))
/** The toasts' title for the model file kept in this page. */
const MODEL_FILE = 'Model file'
/**
 * When a model file the page kept by itself answers and loads, where an answer or a load was under way as it was kept
 * (it is chosen at once, and the model in use stays until then: inPage.ts chooseWhenIdle).
 */
const ONCE_IDLE = 'once the answer or load under way in this page has ended'
/** The page's local storage for the site model's record (09_Cognition/siteAuto.ts), or null where the browser refuses it. */
const autoStore = (): AutoStore | null => {
  try {
    return window.localStorage
  } catch {
    return null
  }
}
/** The page's Web Locks for that record (one tab gets the model at a time), or null where there are none. */
const autoLocks = (): AutoLocks | null => {
  const l = (navigator as { locks?: Partial<AutoLocks> }).locks
  return l && typeof l.request === 'function' && typeof l.query === 'function' ? (l as AutoLocks) : null
}
/**
 * The page's Web Locks for the in-page mind's in-use locks (09_Cognition/inPage.ts InUseLocks: a tab's forget of the
 * site's former model waits while another tab of this build has it chosen or loaded), or null where there are none.
 */
const inUseLocks = (): InUseLocks | null => {
  const l = (navigator as { locks?: Partial<InUseLocks> }).locks
  return l && typeof l.request === 'function' && typeof l.query === 'function' ? (l as InUseLocks) : null
}
/**
 * What the in-page mind is handed about the model `source` served or carried before (09_Cognition/siteModel.ts
 * RETIRED), in the city and the console alike: the page's Web Locks for its in-use locks (where the browser has Web
 * Locks, another tab's forget of that former model leaves it kept, for a later tidy, while this tab has it chosen or
 * loaded), the heal of a choice of it no longer kept to the source's current pin (siteAuto.ts healChoice), and the
 * pin's load (a file of its name and size) noted in `mark` (siteAuto.ts createLoadedMark: the former copy is
 * forgotten only once the pin has loaded on this device), then `loaded` told of it.
 */
const formerMind = (
  source: ModelSource,
  mark: LoadedMark = createLoadedMark(autoStore(), source.pin),
  loaded: (m: KeptModel) => void = noop,
) => ({
  inUseLocks: inUseLocks(),
  heal: (chosen: string, kept: readonly KeptName[]) => healChoice(chosen, kept, source.pin, RETIRED[source.from]),
  onLoaded: (m: KeptModel) => {
    if (m.name !== source.pin.file || m.bytes !== source.pin.bytes) return
    mark.note()
    loaded(m)
  },
})
/** How long after the page has its focus back a file picker that said nothing (no change, no cancel) counts as closed. */
const PICK_SETTLE_MS = 1000

/**
 * Where the console keeps its disk between visits (07_Execute_Actions/consoleDisk.ts): the page's own IndexedDB, one
 * store for both shells (the city's console and the console alone), opened only when the console first runs a line.
 * A browser that refuses storage gets none, and the console's files then last as long as the page.
 */
const CONSOLE_DISK = once(() => {
  let factory: IDBFactory | null = null
  try {
    factory = window.indexedDB ?? null
  } catch {
    // storage refused
  }
  return consoleDisk(factory, (fn, ms) => window.setTimeout(fn, ms))
})

/** The page's local storage for one key; a browser that refuses storage keeps the settings for this visit only. */
const pageStore = (key: string) => ({
  load: (): string | null => {
    try {
      return localStorage.getItem(key)
    } catch {
      return null
    }
  },
  save: (value: string): void => {
    try {
      localStorage.setItem(key, value)
    } catch {
      // storage refused
    }
  },
})
/** The router's kept settings as they stand (COGNITION_KEY), for the recovery card's line about the console: one function. */
const keptCognition = (): string | null => pageStore(COGNITION_KEY).load()

/** The homes the shopkeeper says the player owns, one bit per property index (bit i: deed DEED_BASE + i). */
function ownedHomes(keeper: Shopkeeper): number {
  let mask = 0
  for (let i = 0; i < PROPERTY_KINDS.length; i++) if (keeper.owns(DEED_BASE + i)) mask |= 1 << i
  return mask
}

/**
 * The furniture lines the shopkeeper says the player owns, one bit per line (bit i: line FURNITURE_BASE + i, the
 * progression record's furniture unlock i, storeCatalog.ts): a line is a licence for every home the player owns.
 */
function ownedLines(keeper: Shopkeeper): number {
  let mask = 0
  for (const id of SHAPE_IDS) if (keeper.owns(id)) mask |= 1 << (id - FURNITURE_BASE)
  return mask
}

/**
 * What a rest at home in room `home` (a hall, or a sky floor) is measured by: its deed's level (the catalogue's, read
 * through homeGrid.ts deedOf) and how many kinds of furniture stand there now, as the engine draws them (homeView.ts
 * homePlaced: the saved layout fitted with what is owned).
 */
function restInputs(home: number, record: HomeRecord, keeper: Shopkeeper): { level: number; kinds: number } {
  return { level: itemById(DEED_BASE + deedOf(home))?.level ?? 0, kinds: comfortOf(homePlaced(home, record, ownedHomes(keeper), ownedLines(keeper))) }
}

/**
 * Why workstation (c, r) of room `home` (a hall, or a sky floor) cannot be staffed now: the engine's furnishing gate, a record a newer build saved
 * (staffStore.ts never writes over it), or no workstation standing there as the engine lists them (engine.homeSeats);
 * null when it can.
 */
function staffRefusal(engine: Engine, home: number, c: number, r: number, rec: StaffRecord): string | null {
  return engine.furnishRefusal(home)
    ?? (rec.newer ? 'Staff was saved by a newer version of the city: reload the page to post or stand down' : null)
    ?? (engine.homeSeats.some((s) => s.home === home && s.c === c && s.r === r) ? null : 'No workstation stands there now')
}

/**
 * The console's network knob over the engine's session controls (NetControls), with the session token kept on this
 * machine: a token given is saved and reused by a later `join` without one; `forget` drops it. Nothing else of the
 * session lives here: the engine joins, draws and leaves.
 */
function netBridge(net: NetControls, store: { load(): string | null; save(value: string): void }): NetBridge {
  return Object.freeze({
    join: (url: string, token?: string): Promise<string> => {
      const kept = store.load()
      const t = token?.trim() || kept || ''
      if (t === '') return Promise.reject(new Error('a session token is required (net join <url> <token>; it is kept for next time)'))
      if (token && token.trim() !== kept) store.save(token.trim())
      return net.join(url, t)
    },
    leave: () => net.leave(),
    status: () => net.status(),
    forget: () => {
      if (!store.load()) return 'no token kept'
      store.save('')
      return 'token forgotten'
    },
  })
}

/**
 * The console's look knob (terminal/bridge.ts LookBridge) over App's own look state, so the React state, the saved
 * look (lookStore.ts) and the player's body stay one thing: a change goes through `wear` (wearLook), which saves
 * it and re-dresses agent PLAYER_INDEX through the engine; `show` reads what is worn now, or what a pedestrian
 * wears (the engine's word, else the hash's look for that index). `random` without a seed draws one here, so the
 * pure change stays deterministic. Every change passes the shops' lock (lookLock.ts changeLookLocked, over `owns`):
 * a slot or a garment a shop sells and nobody bought is refused in the lock's words, and a preset, a code, a seed's
 * look or the reset is worn with what the shops still hold put back, the first line saying what.
 */
function lookBridge(host: { worn(): Look; seed(): number; wear(look: Look): void; lookOf(agent: number): Look | null; agents: number; owns: Owns }): LookBridge {
  return Object.freeze({
    show: (agent?: number): string[] => {
      if (agent === undefined || agent === PLAYER_INDEX) return describeLook(host.worn())
      if (!Number.isInteger(agent) || agent < 0 || agent >= host.agents) throw new Error(`no pedestrian ${agent} (0-${host.agents - 1})`)
      return describeLook(host.lookOf(agent) ?? lookFromSeed(agent))
    },
    set: (change: LookChange): string[] => {
      const seeded = change.kind === 'random' && !Number.isFinite(change.seed) ? { kind: 'random' as const, seed: Math.floor(Math.random() * 0x7fffffff) } : change
      const r = changeLookLocked(host.worn(), seeded, host.seed(), host.owns)
      if (r.look === null) throw new Error(r.error)
      host.wear(r.look)
      return r.held.length ? [`worn without what the shops still hold: ${heldWords(r.held)}`, ...describeLook(r.look)] : describeLook(r.look)
    },
  })
}

/**
 * The HUD's view of the operator's local model and voice: an answer streaming in (its latest words, that the model
 * is still thinking, or what the model in this page is doing first: loading, reading the prompt), what the model in
 * this page is doing with no answer waiting (loading, a file being kept), or who is speaking aloud.
 */
function activityText(a: { thinking: number; tail: string } | null, speaking: number, model: string | null = null): string {
  if (!a) return model ? `${model.charAt(0).toUpperCase()}${model.slice(1)}` : speaking >= 0 ? `Speaking · agent ${speaking}` : ''
  if (a.tail) return `Answering: …${a.tail.replace(/\s+/g, ' ').trimStart()}`
  if (model) return `Answering · ${model}`
  return a.thinking ? `Answering · thinking (${a.thinking})` : 'Answering · waiting for the model'
}

/** An error as the plain words it carries. */
const plain = (e: unknown): string => (e instanceof Error ? e.message : String(e))

/** "1.2 GB", "640 MB" or "153 KB". */
function sizeText(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`
  if (bytes >= 1024 ** 2) return `${Math.round(bytes / 1024 ** 2)} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

/** navigator.deviceMemory in GB (Chromium only, rounded by the browser), or undefined where the browser does not say. */
function deviceMemory(): number | undefined {
  const m = (navigator as { deviceMemory?: unknown }).deviceMemory
  return typeof m === 'number' && Number.isFinite(m) && m > 0 ? m : undefined
}

/** The console's line for `ask gpu <mode>`: where the model kept in this page runs from its next load. */
function gpuLine(mode: GpuMode): string {
  if (mode === 'on') return 'on: the model runs on the GPU from its next load (one the GPU cannot load runs on the processor)'
  if (mode === 'off') return 'off: the model runs on the processor from its next load'
  return 'auto: the model runs on the GPU from its next load on a desktop whose GPU has shader-f16, else on the processor'
}

/** The browser's file picker over the page's hidden file input (filePicker). */
interface FilePicker {
  open(): Promise<File[] | null>
  dispose(): void
}

/**
 * The browser's file picker over one hidden file input, which has no accept attribute (a phone greys out a .gguf it
 * has no type for). open() clicks the input at once, so it must be called inside the tap or the key that asked (a
 * browser opens its picker only then, and refuses here without one), and resolves with the files chosen, or null for
 * none: on the input's change or cancel, or, where a browser sends neither, PICK_SETTLE_MS after the page has its focus
 * back. The input is emptied after each read, so the same file can be chosen again. A choice that arrives after its
 * picker counted as closed goes to `late`.
 */
function filePicker(input: HTMLInputElement, late: (files: File[]) => void): FilePicker {
  let waiting: ((files: File[] | null) => void) | null = null
  let timer = 0
  const read = (): File[] | null => {
    const files = Array.from(input.files ?? [])
    input.value = ''
    return files.length ? files : null
  }
  const settle = (files: File[] | null): void => {
    window.clearTimeout(timer)
    window.removeEventListener('focus', onFocus)
    const w = waiting
    waiting = null
    if (w) w(files)
    else if (files) late(files)
  }
  const onChange = (): void => settle(read())
  const onCancel = (): void => settle(null)
  function onFocus(): void {
    window.clearTimeout(timer)
    timer = window.setTimeout(() => { if (waiting) settle(read()) }, PICK_SETTLE_MS)
  }
  input.addEventListener('change', onChange)
  input.addEventListener('cancel', onCancel)
  return {
    open: () => {
      const activation = (navigator as { userActivation?: { isActive?: boolean } }).userActivation
      if (activation && activation.isActive === false) return Promise.reject(new Error('the browser opens its file picker only from a tap or a key: Menu › Model file, or ask file at the console'))
      // A picker still waiting (its browser never said how it closed) counts as closed with nothing chosen.
      settle(null)
      const chosen = new Promise<File[] | null>((resolve) => { waiting = resolve })
      input.value = ''
      window.addEventListener('focus', onFocus)
      input.click()
      return chosen
    },
    dispose: () => {
      input.removeEventListener('change', onChange)
      input.removeEventListener('cancel', onCancel)
      settle(null)
    },
  }
}

/**
 * The region every build carries (vite.config.ts regionPack), unpacked and checked when the page walks it: ?region=on
 * in any build, by default in the pilot build. Nothing is fetched: the bytes are in this file. Its names pass the CC0
 * gate (assets/cc0.ts) on the way, as every asset that reaches the page does.
 */
async function loadRegion(): Promise<RegionPack> {
  const bytes = Uint8Array.from(atob(embeddedRegion), (c) => c.charCodeAt(0))
  const text = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text()
  const pack = validatePack(JSON.parse(text))
  const purged = screenNames([pack.name, ...pack.names, ...pack.attribution], 'embedded region')
  if (purged.length) throw new Error(`the embedded region names something after a weapon: ${purged.map((p) => p.asset).join(', ')}`)
  return pack
}

/** Which map the page walks and, for the generated metropolis, the pack the onboarding already built and where it starts. */
interface MapPlan { choice: MapChoice; pack: RegionPack | null; zone: Zone }

/**
 * The map the engine is handed: the embedded region, the lakefront metropolis (the pack the onboarding built, or one
 * built now in the worker for ?map=lakefront, returning visitors and a first visit whose ?place= names another region
 * than the onboarding's answer: onboardingPackFor), or null for the procedural city.
 */
async function loadMap(plan: MapPlan): Promise<RegionPack | null> {
  if (plan.choice === 'region') return loadRegion()
  if (plan.choice !== 'lakefront') return null
  if (plan.pack) return plan.pack
  const b = new LakefrontBuilder(readOptions().seed, builderPort())
  try { return await b.pack(plan.zone) } finally { b.dispose() }
}

/** Which shell the page boots: 'gui' (the city) or 'tty' (?boot=tty: the full-screen console alone, no engine). */
type BootTrack = 'gui' | 'tty'

type Options = EngineOptions & { debug: boolean; boot: BootTrack; vram: string | null }

/**
 * The console's bridge in the TTY shell (terminal/consoleBridge.ts): no engine exists, so everything that needs the
 * city says so, but the operator tier's `ask` puts the person's words to Sloane through the page's cognition router,
 * the one the city builds (09_Cognition/pageMind.ts createPageMind, here over the browser's own hints and with no city
 * to hold), loaded at the first `ask`: the servers on this machine, the model the app runs itself, the model file kept
 * in this page, the gateway on this machine. Its in-page mind answers `ask file load|unload|forget|log` there.
 */
function ttyBridge(vram: string | null): TerminalBridge {
  return consoleBridge({ ...BRAND, track: 'tty' }, {
    contained: () => airgapInstalled(globalThis),
    lessons: pageStore(LESSONS_KEY),
    lang: langBridge(),
    mind: () => PAGE_MIND().then((m) => m.createPageMind({
      fetch: pageFetch,
      store: pageStore(COGNITION_KEY),
      runtime: PAGE_RUNTIME,
      models: PAGE_MODELS,
      device: m.browserDevice,
      runner: shellRunner(),
      gpuMemory: shellGpuMemory,
      vram,
      // The console alone runs no start of its own: its in-page mind heals a stale choice and notes the pin's load.
      ...formerMind(modelSource()),
    })).then(({ router, inPage, native }) => {
      // The brain readout (09_Cognition/brainReadout.ts) over the console's router: `ask` prints its brain row. A
      // forget (ask file forget) is told to it, as the city's console tells its own.
      const brain = createBrainReadout({ router, native, page: inPage })
      bindBrain(brain)
      const file = {
        load: () => inPage.load(),
        unload: () => inPage.unload(),
        forget: (name?: string) => inPage.forget(name).finally(() => brain.refresh()),
        log: () => inPage.log(),
      }
      return { router, inPage: file }
    }),
  })
}

/**
 * Reloads the page on `track` (Track B's `boot gui|tty`): the URL keeps every other option. A reload, not a
 * remount: no engine teardown races, and the single file needs no server. The console's disk is saved first
 * (Terminal.flushAll, LEAVE_MS at most): 'Back to the city' and the cards' way to the console come here straight from
 * a click, and a save the page's going cuts short is lost.
 */
function reboot(track: BootTrack): void {
  const url = new URL(window.location.href)
  if (track === 'tty') url.searchParams.set('boot', 'tty')
  else url.searchParams.delete('boot')
  void Terminal.flushAll().then(() => window.location.assign(url.toString()))
}

/** The cards' 'Open the console': the ?boot=tty shell, which needs no GPU (the only console route on a touch screen). */
const toConsole = (): void => reboot('tty')

/**
 * A graphics reset while the page was hidden (the player was in another app or tab, or switched away while the city
 * loaded): once the page is visible again (at once, if it already is) it restarts by itself, at most once per
 * AUTO_RELOAD_GAP_MS and never where the time of the last restart cannot be kept (bootFailure.ts autoReload); a reset
 * seen while visible keeps the card and its Restart. Returns the unwatch.
 */
function reloadWhenVisible(hiddenAtLoss: boolean): () => void {
  if (!hiddenAtLoss) return noop
  const back = () => {
    if (document.hidden) return
    document.removeEventListener('visibilitychange', back)
    let lastMs: number | null = null
    let storageOk = true
    try {
      const v = localStorage.getItem(AUTO_RELOAD_KEY)
      lastMs = v === null ? null : Number(v)
    } catch {
      storageOk = false
    }
    if (!autoReload({ lastMs, nowMs: Date.now(), hiddenAtLoss, storageOk })) return
    try {
      localStorage.setItem(AUTO_RELOAD_KEY, String(Date.now()))
    } catch {
      return
    }
    window.location.reload()
  }
  // A boot that failed in the background may only report it once the player is back: then it is now.
  if (!document.hidden) {
    back()
    return noop
  }
  document.addEventListener('visibilitychange', back)
  return () => document.removeEventListener('visibilitychange', back)
}

/**
 * Reloads the page on a map (the console's `map city|lakefront|default`): the choice is kept between visits, because
 * the desktop app has no address bar to say `?map=` in, and the URL's own map words are dropped so the kept choice
 * (or, after `default`, the usual order: the onboarding's metropolis, else the procedural city) decides.
 */
function remap(choice: 'city' | 'lakefront' | 'default'): void {
  saveMapChoice(choice === 'default' ? null : choice)
  const url = new URL(window.location.href)
  url.searchParams.delete('map')
  url.searchParams.delete('region')
  window.location.assign(url.toString())
}

const noop = (): void => {}

function readOptions(): Options {
  const q = new URLSearchParams(window.location.search)
  const num = (key: string, fallback: number, min: number, max: number) => {
    const v = Number(q.get(key))
    return q.has(key) && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback
  }
  // Lowercased once so ?quality=Lite or ?quality=AUTO read as the words they are (num() reads the raw value for digits).
  const quality = q.get('quality')?.toLowerCase() ?? null
  return {
    // Absent: the device profile decides (governor.ts defaultAgents: 14,000 on a desktop GPU, fewer on phones).
    agents: q.has('crowd') ? Math.round(num('crowd', 14000, 256, 60000)) : undefined,
    // Absent: the device profile decides (governor.ts defaultCars: 36, or 12 on a lite profile).
    cars: q.has('cars') ? Math.round(num('cars', 36, 0, 48)) : undefined,
    pixelRatio: num('scale', Math.min(window.devicePixelRatio, 1), 0.25, 2),
    seed: Math.round(num('seed', 1337, 0, 2 ** 31)),
    // Golden hour: the sun about 10° up in the west (solar.ts), long warm light for the first look.
    startHour: num('time', 17, 0, 24),
    dayMinutes: num('day', 24, 1, 1440),
    shadows: q.get('shadows') !== '0',
    post: q.get('post') !== '0',
    rigCapsules: q.get('rigs') === 'capsules',
    profile: q.has('profile'),
    // -1 (or the word 'lite') is Lite, below Minimal; 0…4 are Minimal…Ultra; 5 (or the word 'peak') is Peak, above Ultra.
    quality: quality === null || quality === 'auto' ? 'auto' : quality === 'lite' ? -1 : quality === 'peak' ? 5 : Math.round(num('quality', 3, -1, 5)),
    targetFps: Math.round(num('fps', 0, 0, 240)),
    audio: q.get('audio') !== '0',
    // Six speakers where the sound output has them (speakers.ts); ?speakers=2 plays through two channels all the same
    // (headphones on a surround sound card). Read once, at boot.
    speakers: q.get('speakers') === '2' ? 'stereo' : undefined,
    // A phone's or a tablet's own speaker plays no lows: the sound is voiced for it (audio.ts LEVEL.small). The system
    // decides; ?speaker=full (headphones on a phone) or ?speaker=small says otherwise. Read once, at boot.
    smallSpeaker: smallSpeaker(q.get('speaker'), platformOf(navigator.userAgent, navigator.maxTouchPoints).os),
    // The kind of output the sound asks the browser for (speakers.ts outputKind): the steady one on Android, where the
    // quick one is another output of the phone and one Chrome plays into nothing, without a word, if it will not open.
    // ?output=steady or ?output=quick says otherwise, and so does the choice the sound check kept. Read once, at boot.
    steadyOutput: outputKind(q.get('output'), platformOf(navigator.userAgent, navigator.maxTouchPoints).os, keptOutput()).kind === 'steady',
    // How much of itself the city sounds with (speakers.ts soundGrade): a light version on Android, whose processors
    // play the whole of it only in pieces. ?sound=full, ?sound=light or ?sound=least says otherwise. Read once, at boot.
    soundGrade: soundGrade(q.get('sound'), platformOf(navigator.userAgent, navigator.maxTouchPoints).os),
    // Closed captions of every spatial sound (captions.ts); ?captions=0 keeps the HUD's strip empty.
    captions: q.get('captions') !== '0',
    // Controller rumble and phone vibration (the guardrails' feel and a check's tap); ?haptics=0 starts them off.
    haptics: q.get('haptics') !== '0',
    debug: q.has('debug'),
    // Track B: ?boot=tty mounts the full-screen console alone (no canvas, no engine, no WebGPU, no worker, no audio).
    boot: q.get('boot') === 'tty' ? 'tty' : 'gui',
    // The AI fleet on fixed tracks (zero-jam rings); ?tracks=0 restores the random street-hopping routes.
    tracks: q.get('tracks') !== '0',
    // The cinema camera (24 fps, 180° shutter, ND, film response); ?cinema=0 draws every frame with ACES.
    cinema: q.get('cinema') !== '0',
    // The ragdoll balance machine over the pedestrians near the operator; ?ragdoll=0 keeps everyone on the GPU alone.
    ragdoll: q.get('ragdoll') !== '0',
    // Local split screen: ?players=2..4 cuts the canvas into a viewport per player (viewports.ts clamps it to 1..4).
    players: clampPlayers(q.get('players')),
    // The lite profile (governor.ts DeviceProfile.lite): ?lite=1 forces it on any device, ?lite=0 keeps it off; absent,
    // the device profile decides (an entry-level phone GPU such as a Mali-G52 is lite).
    lite: q.get('lite') === '1' ? true : q.get('lite') === '0' ? false : undefined,
    // The Peak candidacy (governor.ts peakCandidate): ?peak=1 lets any desktop's governor try Peak, ?peak=0 keeps it off;
    // absent, the device profile decides. A phone or a lite profile never tries it, and none does without GPU timestamps.
    peak: q.get('peak') === '1' ? true : q.get('peak') === '0' ? false : undefined,
    // The scene's multisampling (governor.ts msaaCandidate): ?msaa=1 draws 4 samples a pixel on any desktop, ?msaa=0
    // never; absent, the device profile decides. A phone or a lite profile never does. Read once, at boot.
    msaa: q.get('msaa') === '1' ? true : q.get('msaa') === '0' ? false : undefined,
    // The post chain's ambient occlusion (governor.ts aoCandidate): ?ao=0 leaves it out; absent (or ?ao=1), any desktop
    // builds it and Ultra and Peak run it. A phone or a lite profile never builds it. Read once, at boot.
    ao: q.get('ao') === '1' ? true : q.get('ao') === '0' ? false : undefined,
    // The GPUs' memory in GB for the size of model auto gives Ollama (09_Cognition/modelFit.ts): the NixOS launcher adds
    // it from nvidia-smi or the amdgpu driver; ask vram at the console beats it, and it beats the Windows app's reading;
    // absent (and with no reading), auto keeps its usual model.
    vram: q.get('vram'),
    // The first crowd kernel asked of the worker's GPU (?kernel=full|narrow|lite): it beats what the page remembers of
    // this GPU (crowdKernelMemory.ts), and the page's own restart after a kernel took the GPU down carries it.
    kernel: crowdKernelOf(q.get('kernel')?.toLowerCase()) ?? undefined,
  }
}

/**
 * Track B: the bare console. Nothing of the city is built: no canvas, no Engine.create, no WebGPU adapter request,
 * no physics worker, no audio, no HUD. The terminal runs over the console's bridge (the identity commands work, and
 * the operator tier's `ask` talks to Sloane; the rest says 'engine not running'); a `boot gui` result reloads into the
 * city, and so does 'Back to the city', the one way back for a player who came here from a recovery card with only a
 * pad or a touch screen (its A presses it).
 */
function TtyShell({ vram }: { vram: string | null }) {
  const [bridge] = useState(() => ttyBridge(vram))
  const back = useRef<HTMLDivElement>(null)
  usePadNav(back)
  return (
    <main className="relative h-full w-full overflow-hidden bg-black">
      <div ref={back} data-way-out="" className="absolute right-[max(0.75rem,env(safe-area-inset-right))] top-[max(0.75rem,env(safe-area-inset-top))] z-[10000]">
        <button type="button" onClick={() => reboot('gui')} className="noir-button min-h-11 bg-noir-ink-3 text-sm hover:bg-noir-titanium-800 active:bg-noir-titanium-800 focus:outline-2 focus:outline-offset-2 focus:outline-noir-crimson-tint pointer-coarse:min-h-[var(--noir-hit)]">
          Back to the city
        </button>
      </div>
      <Terminal bridge={bridge} fullscreen onOpenChange={noop} onBoot={reboot} onMap={remap} disk={CONSOLE_DISK()} />
    </main>
  )
}

/**
 * The voice the onboarding speaks with (09_Cognition/pageMind.ts onboardingVoice: the configured model backend's
 * rewording when it answers in time, else the script), decided at its first line, when the router's module is loaded:
 * the console alone, which says no line, never loads it. Where the module could not load, the script is the voice.
 */
function onboardingVoice(): Voice {
  let voice: Promise<Voice> | null = null
  return {
    say: (line, signal) => (voice ??= PAGE_MIND().then((m) => m.onboardingVoice(pageFetch, pageStore(COGNITION_KEY)), () => scriptedVoice())).then((v) => v.say(line, signal)),
  }
}

/** The operating system's own contrast switch (`prefers-contrast: more`), which the 'auto' contrast setting follows (access.ts). */
const PREFERS_MORE = (() => {
  let list: MediaQueryList | null = null
  const media = () => (list ??= window.matchMedia('(prefers-contrast: more)'))
  return {
    subscribe(onChange: () => void) {
      const m = media()
      m.addEventListener('change', onChange)
      return () => m.removeEventListener('change', onChange)
    },
    matches: () => media().matches,
    server: () => false,
  }
})()

/** A media query as a store for useSyncExternalStore, its list made on first read. */
function mediaStore(query: string) {
  let list: MediaQueryList | null = null
  const media = () => (list ??= window.matchMedia(query))
  return {
    subscribe(onChange: () => void) {
      const m = media()
      m.addEventListener('change', onChange)
      return () => m.removeEventListener('change', onChange)
    },
    matches: () => media().matches,
    server: () => false,
  }
}

/**
 * The operating system's ask for less transparency (`prefers-reduced-transparency: reduce`), which the glass's 'auto'
 * follows, and its forced colours (`forced-colors: active`), which draw every panel flat: tokens.css answers both;
 * these are for the console's line and the Menu's item. Safari passes on no reduced-transparency switch.
 */
const PREFERS_LESS_CLEAR = mediaStore('(prefers-reduced-transparency: reduce)')
const FORCED_COLOURS = mediaStore('(forced-colors: active)')

/** Whether this browser can blur what lies behind a panel at all (tokens.css's other fallback): read once. */
let canBlur: boolean | null = null
const blurs = (): boolean => (canBlur ??= typeof CSS !== 'undefined' && (CSS.supports('backdrop-filter', 'blur(1px)') || CSS.supports('-webkit-backdrop-filter', 'blur(1px)')))

/**
 * The window's size as the factor that fits the overlays to it (screenFit.ts): 1 up to a 1920 by 1080 window, more
 * on a larger one. Followed on every resize, so a window dragged to a larger screen, made full screen or zoomed by
 * the browser is fitted again.
 */
const SCREEN = {
  subscribe(onChange: () => void) {
    window.addEventListener('resize', onChange)
    return () => window.removeEventListener('resize', onChange)
  },
  factor: () => screenFactor(window.innerWidth, window.innerHeight),
  server: () => 1,
}

function App() {
  // Read once: the boot track decides which shell mounts, so the hooks of each shell live in that shell.
  const [options] = useState(readOptions)
  // Accessibility (07_Execute_Actions/access.ts): kept between visits, set for one visit in the URL, and written onto
  // <html> (data-contrast, --ui-zoom) here, above every shell, so the onboarding, the console alone and the way-out
  // card hold it too; 'auto' contrast follows the system's switch. What is kept and what is live are followed by hand:
  // a change keeps only the fields it changes (keepAccess), so a setting the URL gave for one visit is not written down
  // by a later switch of something else; a reset is kept whole.
  const [start] = useState(() => { const kept = loadAccess(); return { kept, live: accessFromQuery(new URLSearchParams(window.location.search), kept) } })
  const [access, setAccessState] = useState(start.live)
  const keptRef = useRef(start.kept)
  const liveRef = useRef(start.live)
  const prefersMore = useSyncExternalStore(PREFERS_MORE.subscribe, PREFERS_MORE.matches, PREFERS_MORE.server)
  const onAccess = useCallback((next: AccessSettings, whole?: boolean) => {
    keptRef.current = whole === true ? next : keepAccess(keptRef.current, liveRef.current, next)
    liveRef.current = next
    setAccessState(next)
    saveAccess(keptRef.current)
  }, [])
  // The text size is a share of the size that fits this screen (screenFit.ts): the two are written as one zoom.
  const fit = useSyncExternalStore(SCREEN.subscribe, SCREEN.factor, SCREEN.server)
  useEffect(() => { applyAccess(access, prefersMore, document.documentElement, fit) }, [access, prefersMore, fit])
  // The hands (access.ts dwell, scan): a pointer resting on a control presses it; the controls offered in turn, Space
  // pressing the one offered. Here above every shell, so the onboarding and the console alone have them too.
  useEffect(() => {
    if (!access.dwell) return
    const dwell = new DwellClicker(browserDwellEnv())
    dwell.start()
    return () => dwell.stop()
  }, [access.dwell])
  useEffect(() => {
    if (!access.scan) return
    const scan = new Scanner(browserScanEnv())
    scan.start()
    return () => scan.stop()
  }, [access.scan])
  // A first visit (no saved onboarding, no profile) opens on the concierge's onboarding, which builds the metropolis in the
  // background and hands its outcome here; a returning visitor goes straight to the map they chose (script.ts).
  const [saved] = useState<SavedOnboarding | null>(loadOnboarding)
  const [onboard] = useState(() => needsOnboarding(new URLSearchParams(window.location.search), saved, loadProfile()))
  // The first walk (onboarding/firstWalkStore.ts): on until it has been passed once (the console reached on its last stage, or its exit program run), unless the URL says otherwise.
  const [walk] = useState(() => needsFirstWalk(new URLSearchParams(window.location.search), loadFirstWalk()))
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  // The page restarted itself a moment ago on a lighter crowd kernel (GuiShell's failed boot): what the visitor had
  // only in the page's memory then (a first visit's onboarding outcome) is taken up from the note it left. Decided
  // once, as the page loads, and only while the address still carries the kernel the restart asked for: a later
  // reload by hand (the word is taken out once the city stands) is a visit of its own.
  const [resumed] = useState(() => (options.kernel ? kernelRestartNote() : null))
  const [voice] = useState(onboardingVoice)
  // Sloane's spoken voice, one for the onboarding and the city (the link is filled in once the engine is up).
  const [link] = useState<SpeakerLink>(() => ({ sound: () => true, source: null }))
  const [speaker] = useState(() => new ConciergeSpeaker({ env: synthEnv(), sound: () => link.sound(), source: () => link.source }))
  // A first visit is asked of nobody until a quick look says this browser can run the city at all (a secure page,
  // navigator.gpu, a core adapter: gpuDevice.ts probeGpu); one that cannot gets the recovery card instead of the whole
  // onboarding and a metropolis build first. The splash stays up meanwhile. Never for ?boot=tty, which needs no GPU.
  const [probe, setProbe] = useState<GpuProbe | null>(null)
  const probing = options.boot !== 'tty' && onboard
  useEffect(() => {
    if (!probing) return
    let live = true
    void probeGpu(navigator.gpu, window.isSecureContext !== false, window.location.origin).then((p) => { if (live) setProbe(p) })
    return () => { live = false }
  }, [probing])
  if (options.boot === 'tty') return <TtyShell vram={options.vram} />
  if (onboard && !outcome) {
    const first = firstScreen({ onboard, probe })
    if (first === 'probing') return <BootVeil ready={false} onDone={noop} onConsole={toConsole} stage={BOOT_STAGE.probe} />
    if (first === 'card' && probe && !probe.ok) return <RecoveryCard failure={classify(probe.error, pageEnv())} onConsole={toConsole} kept={keptCognition} />
    return <Onboarding seed={options.seed} onDone={setOutcome} port={builderPort} voice={voice} speaker={speaker} />
  }
  const chosen = outcome?.saved ?? saved
  const choice = mapWanted(new URLSearchParams(window.location.search), chosen, regionFirst, loadMapChoice())
  const zone = placeWanted(new URLSearchParams(window.location.search), chosen) ?? ZONE.metropolis
  const shellOptions = outcome?.options ? { ...options, ...outcome.options } : resumed ? { ...options, startHour: resumed.startHour, audio: resumed.audio } : options
  // Sloane watches the first minutes of a visitor who has just walked in from the onboarding (never the expert path).
  const mentored = outcome !== null && !outcome.saved.skipped
  // The same visitor, after the page's own restart on a lighter crowd kernel.
  const watched = mentored || (outcome === null && resumed?.mentored === true)
  return <GuiShell options={shellOptions} plan={{ choice, pack: onboardingPackFor(outcome?.pack, zone), zone }} mentored={watched} restarted={resumed !== null} walk={walk} voice={voice} speaker={speaker} link={link} access={access} prefersMore={prefersMore} onAccess={onAccess} adapterHint={probe?.ok ? probe.info : ''} />
}

/**
 * The tier a brief's quality step pins: its own value, or, for a ceiling (a fix for heat or a slow frame), the lower of
 * that and the live tier, so the fix never moves a device onto a heavier tier than the one it is on.
 */
function qualityFor(step: PlanStep, b: Pick<TerminalBridge, 'quality'>): 'auto' | number {
  const v = step.value as 'auto' | number
  return step.ceiling && typeof v === 'number' ? Math.min(v, b.quality().tier) : v
}

/**
 * The console's `goal` (terminal/bridge.ts GoalPlan): the goal planned as Sloane plans one (06_Make_Decisions/intent.ts),
 * its immediate steps applied through the same knobs the Concierge uses (the clock, the quality tier, the sound) and
 * its team, when it has one, opened through the same team runner (the bridge's `lanes`).
 */
function goalPlan(text: string, b: Pick<TerminalBridge, 'setClock' | 'quality' | 'audio' | 'lanes'>): GoalPlan {
  const brief = new FiveWhys(text).brief()
  const steps: { label: string; state: 'done' | 'later' | 'failed'; detail?: string }[] = []
  let team: string[] | undefined
  for (const step of brief.plan) {
    if (!step.immediate) { steps.push({ label: step.label, state: 'later' }); continue }
    try {
      if (step.control === 'time' && typeof step.value === 'number') b.setClock(step.value)
      else if (step.control === 'quality' && (step.value === 'auto' || typeof step.value === 'number')) b.quality(qualityFor(step, b))
      else if (step.control === 'audio' && (step.value === 'on' || step.value === 'off' || typeof step.value === 'number')) b.audio(step.value)
      else if (step.control === 'dispatch' && step.team && b.lanes) {
        const d = b.lanes.dispatch(step.team)
        team = teamRows(step.team)
        const away = d.missing?.length ? `; not on this map: ${d.missing.join(', ')} (nobody asked over, those lanes read around where you started)` : ''
        steps.push({ label: step.label, state: 'done', detail: `${d.lanes} ${d.lanes === 1 ? 'lane' : 'lanes'} open${away}` })
        continue
      }
      else { steps.push({ label: step.label, state: 'later' }); continue }
      steps.push({ label: step.label, state: 'done' })
    } catch (e) {
      steps.push({ label: step.label, state: 'failed', detail: e instanceof Error ? e.message : String(e) })
    }
  }
  return { root: brief.root, steps, notes: brief.unmapped, ...(team ? { team } : {}) }
}

/**
 * What Sloane's voice reads of the page (onboarding/speaker.ts): whether the sound is on (the onboarding before the
 * city is up: yes, the card only asks once sound was chosen on; the city: its soundscape's state), and the operator's
 * speech provider with the soundscape that places it at the player's head, once the engine exists.
 */
interface SpeakerLink { sound(): boolean; source: { voice: SpeechVoice; out: ConciergeOut } | null }

/** The city: the engine over the canvas, the HUD, the Concierge, the touch controls and the drop-down console. */
/** The most "Walk for me" keeps walking for, wall-clock ms (the stage's three metres end it long before on any ordinary frame). */
const SHOW_WALK_MS = 60_000

function GuiShell({ options, plan, mentored, restarted = false, walk, voice, speaker, link, access, prefersMore, onAccess, adapterHint = '' }: {
  options: Options; plan: MapPlan; mentored: boolean; restarted?: boolean; walk: boolean; voice: Voice; speaker: ConciergeSpeaker; link: SpeakerLink
  access: AccessSettings; prefersMore: boolean; onAccess: (next: AccessSettings, whole?: boolean) => void; adapterHint?: string
}) {
  // The words of the Menu, the pad's menu and Sloane's card come from the catalogs (src/lang): a switch draws them again.
  useLang()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  // The city's element (a model file dropped on it is kept, on a desktop) and the hidden file input the picker opens.
  const mainRef = useRef<HTMLElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  // The Menu's Model file: the picker opened inside the tap, then the file kept (set once the engine is up).
  const modelFileRef = useRef<(() => void) | null>(null)
  const onModelFile = useCallback(() => modelFileRef.current?.(), [])
  const engineRef = useRef<Engine | null>(null)
  const termOpenRef = useRef(false)
  const termRef = useRef<TerminalHandle>(null)
  const [engine, setEngine] = useState<Engine | null>(null)
  // The overlays' zoom, for the cards that work out their room from it: the text size times the screen's factor,
  // the same number App writes onto --ui-zoom.
  const zoom = uiZoom(access.scale, useSyncExternalStore(SCREEN.subscribe, SCREEN.factor, SCREEN.server))
  // The glass (brand/tokens.css html[data-glass]): the player's setting (access.ts glass), with 'auto' solid on the lite
  // profile, which has no frame to spare for the blur; solid while there is no city whatever the setting. The page
  // starts solid (index.html), so the onboarding and the probe's way out, drawn before this shell, are solid too:
  // nothing lies behind them to blur. What it rests on besides (the system's switches, a browser that cannot blur, high
  // contrast) is for the console's line and the Menu's item.
  useEffect(() => { applyGlass(glassOf(access.glass, engine ? engine.profile : null), document.documentElement) }, [engine, access.glass])
  const lessClear = useSyncExternalStore(PREFERS_LESS_CLEAR.subscribe, PREFERS_LESS_CLEAR.matches, PREFERS_LESS_CLEAR.server)
  const forced = useSyncExternalStore(FORCED_COLOURS.subscribe, FORCED_COLOURS.matches, FORCED_COLOURS.server)
  const glassMachine = useMemo<GlassMachine>(() => ({ lite: engine ? engine.profile.lite : null, lessClear, blur: blurs(), forced }), [engine, lessClear, forced])
  const glassMachineRef = useRef(glassMachine)
  useEffect(() => { glassMachineRef.current = glassMachine }, [glassMachine])
  const [bridge, setBridge] = useState<TerminalBridge | null>(null)
  // The pad's own menu (PadMenu.tsx), opened and closed by the pad's menu button (the engine's onPadUi).
  const [padMenu, setPadMenu] = useState(false)
  const closePadMenu = useCallback(() => setPadMenu(false), [])
  const [termOpen, setTermOpen] = useState(false)
  const [hud, setHud] = useState<SipocSnapshot | null>(null)
  const [hudVisible, setHudVisible] = useState(true)
  // The adapter's line: the first visit's probe (adapterHint) until the engine's own device names it (onStage, Engine.create).
  const [adapter, setAdapter] = useState(adapterHint)
  // Why the boot failed (whatever was thrown, words from bootFailure.ts classify), or null while nothing has.
  const [error, setError] = useState<{ cause: unknown } | null>(null)
  // What the boot is doing, for the veil's 'Still starting' line (bootFailure.ts BOOT_STAGE).
  const [stage, setStage] = useState<string>(BOOT_STAGE.map)
  // Read synchronously, so the very first render already knows a returning visitor.
  const [profile, setProfile] = useState<Profile | null>(loadProfile)
  // The look the visitor chose (lookStore.ts), or null: then their own seed's look (the first use of profile.seed),
  // or, unnamed, the hash's for the player's body. The wardrobe card is Sloane's to open.
  const [look, setLook] = useState<Look | null>(loadLook)
  const [lookOpen, setLookOpen] = useState(false)
  // The player's own agents (08_Swarm/roster.ts): the card's second tab and the console's `agent` share it; the engine
  // reads who a hired pedestrian goes by for their prompts, and `say` speaks them in their own provider voice.
  const [roster] = useState(() => new Roster())
  const [agents, setAgents] = useState(() => roster.list())
  useEffect(() => roster.onChange(() => setAgents(roster.list())), [roster])
  // The microphone (04_Connect_Hardware/microphone.ts): in a browser, opened as the city starts (MIC_OPEN_BY_DEFAULT,
  // the one line) unless the visitor muted it or said no at the browser's prompt on an earlier visit; in an app (Tauri,
  // as pageEnv's `native` tells), opened as it starts too (MIC_OPEN_IN_APPS), and its words name the app and the
  // settings of the system the user agent names. The pill, V, the right stick's click and the Menu's item mute and
  // unmute it, the switch kept between visits; one per shell, disposed with it. The engine hands the presses here and
  // never opens one itself.
  // On Android the echo canceller is left out of what the device is asked for (micConstraints): with it Chrome puts
  // the phone in call mode and the city's sound goes out at the call volume (microphone.ts MIC_CONSTRAINTS_ANDROID).
  const [mic] = useState(() => {
    const env = pageEnv()
    const os = platformOf(env.ua, env.touchPoints, env.standalone).os
    return new Microphone(micEnv(), undefined, undefined, micPlace(env.native, os), micConstraints(os))
  })
  const onMic = useCallback(() => { void mic.toggle() }, [mic])
  // Closed, not disposed, on unmount: React's development double mount runs this cleanup and then the shell again with
  // the same microphone, which must still open; close() drops any open still in flight and releases the device.
  useEffect(() => () => { mic.close() }, [mic])
  // The city cover (cityCover.ts), only while the microphone runs without an echo canceller (Android: Microphone.echoOff;
  // it hears the phone's own loudspeaker). The city's meter at its exit, in the band a phone's loudspeaker plays (the
  // engine's Soundscape.bandLevel(): level() is filled by the leveller's lifted lows, which such a speaker barely plays,
  // and hardly moves for a ping, a chime or a tyre that the microphone hears plainly), is read every
  // COVER.pollMs into one CityCover while the microphone is open that way and the page is shown, and no longer on a close, a
  // hide or unmount. The cover holds back only the barge-in below; the detector and the shell's ear are main's. A held
  // barge-in leaves her talking, so the words that set it off (the visitor's, or the city's heard as a voice) are
  // dropped by the ear (heardNow) if they end while she still speaks, as anything said over her is. A line said through
  // the city's own sound by the mouth the detector already allows for (a provider voice of Sloane's or of a hired
  // person's: the soundscape speaking while the speaker does) is fed as no reading, so her words never cover the
  // visitor's barge-in; the meter cannot tell her from the city, so a sharp city sound under such a line is not covered
  // and can still cut her off (the guard works with the browser's own voice, which the meter never hears).
  // The output's own latency (the soundscape's audio context reports it) lengthens the hold: the loudspeaker plays what
  // the meter read that much later.
  const [cityCover] = useState(() => new CityCover())
  useEffect(() => {
    let poll: number | null = null
    const read = (): void => {
      const a = engineRef.current?.audio
      cityCover.latencyMs = a ? 1000 * a.latency : 0
      cityCover.feed(performance.now(), a && !(a.speaking && speaker.speaking) ? a.bandLevel() : null)
    }
    const stop = (): void => {
      if (poll !== null) window.clearInterval(poll)
      poll = null
      cityCover.reset()
    }
    const check = (): void => {
      if (!mic.echoOff || document.hidden) {
        stop()
        return
      }
      if (poll === null) poll = window.setInterval(read, COVER.pollMs)
    }
    mic.addEventListener('change', check)
    document.addEventListener('visibilitychange', check)
    check()
    return () => {
      mic.removeEventListener('change', check)
      document.removeEventListener('visibilitychange', check)
      stop()
    }
  }, [mic, speaker, cityCover])
  // While the microphone hears the city that way, the city comes back slowly after a voice it stepped aside for: one that
  // swells at once reads as somebody talking, and the recogniser would be handed the street (audio.ts ASIDE.slow).
  useEffect(() => {
    if (!engine) return
    const tell = () => engine.setOverheard(mic.echoOff)
    mic.addEventListener('change', tell)
    tell()
    return () => mic.removeEventListener('change', tell)
  }, [engine, mic])
  // Accessibility (access.ts): high contrast in force now; the settings behind refs for the console's bridge, which is
  // built once with the engine; the colour-vision filter handed to the post chain as it changes.
  const high = highContrast(access, prefersMore)
  const accessRef = useRef(access)
  const prefersRef = useRef(prefersMore)
  useEffect(() => { accessRef.current = access; prefersRef.current = prefersMore }, [access, prefersMore])
  useEffect(() => { engine?.setVision(access.vision) }, [engine, access.vision])
  useEffect(() => { engine?.input.setHand(access.pad) }, [engine, access.pad])
  // The screen reader's lines (announcer.ts), one per shell: it keeps what it has said.
  const [announcer] = useState(() => new Announcer())
  // Sloane's voice and the microphone: the detector allows for the page's own voice (the pill reads Speaking) and learns
  // her echo at each line's start, a line that cuts the one still playing included; speech starting while Sloane
  // speaks cuts the line (barge-in).
  // Without an echo canceller (Microphone.echoOff) a voice that starts within the cover's hold after a sharp sound of the
  // city (cityCover.ts) does not cut her off: this hears the barge-in first and keeps it from the one below.
  useEffect(() => {
    const held = (ev: Event) => { if (mic.echoOff && cityCover.covered(performance.now())) ev.stopImmediatePropagation() }
    mic.addEventListener('barge', held)
    const untell = speaker.onSpeaking((on) => mic.setSpeaking(on))
    const unline = speaker.onLine(() => mic.newLine())
    const barge = () => speaker.stop()
    mic.addEventListener('barge', barge)
    return () => {
      untell()
      unline()
      mic.setSpeaking(false)
      mic.removeEventListener('barge', barge)
      mic.removeEventListener('barge', held)
    }
  }, [mic, speaker, cityCover])
  // Words the visitor said near the open microphone that were not a recruitment request: Sloane's (Concierge.tsx heard).
  const [heard, setHeard] = useState<{ id: number; text: string } | null>(null)
  useEffect(() => {
    engine?.setIdentities((agent) => { const id = roster.byAgent(agent); return id ? identityLine(id) : null })
    return () => engine?.setIdentities(null)
  }, [engine, roster])
  // The operator tier names who proposes a city action (`Mara (agent 17, Design)`) by the roster's name for the hire.
  useEffect(() => {
    engine?.setNameOf((agent) => roster.byAgent(agent)?.name ?? null)
    return () => engine?.setNameOf(null)
  }, [engine, roster])
  // The card re-dresses a hired agent at once; a profile name is the browser tier's, not a provider voice.
  const wearAgentLook = useCallback((name: string, next: Look | null) => {
    const id = roster.set(name, 'look', next)
    if (id.agent !== null) engineRef.current?.setLook(id.agent, id.look)
  }, [roster])
  // A conversation with someone in the street is open (talk.ts): Sloane's lines are not spoken over it (her words
  // still show), and the person's voice is the one the speaker carries. Nor are they while the sound check's card is
  // open: she greets as the city comes up behind it, just when its last beep can be played, and would be heard for it.
  const talkingRef = useRef(false)
  const checkingRef = useRef(false)
  const onSay = useCallback((text: string) => { if (!talkingRef.current && !checkingRef.current) void speaker.speak(text) }, [speaker])
  /** Sloane's own words for a brief (onboarding/voice.ts sloaneVoice), once the city's mind exists; it keeps the planner's sentence while the provider is scripted. */
  const [sloane, setSloane] = useState<Voice | null>(null)
  /** Sloane in conversation (onboarding/voice.ts sloaneChat), once the city's mind exists: talk on the card is put to it. */
  const [sloaneTalk, setSloaneTalk] = useState<Chat | null>(null)
  /** The model this site serves beside the page, offered on Sloane's card when no model answers (null until the engine is up). */
  const [siteModel, setSiteModel] = useState<SiteModelHost | null>(null)
  /** Gets the site's model by itself (09_Cognition/siteAuto.ts), once the city is on screen: set with siteModel, run once a city. */
  const siteAutoRef = useRef<(() => Promise<string>) | null>(null)
  /** Hands the line that start ended with to the city's brain readout (09_Cognition/brainReadout.ts): set with siteAutoRef. */
  const siteLineRef = useRef<(why: string) => void>(noop)
  /**
   * The web copy's one question before its first download by itself (09_Cognition/modelConsent.ts createAsk): its
   * words while it asks (null otherwise), shown by ModelAskBar.tsx, and the question the bar and the pad's menu
   * answer.
   */
  const [modelAsk, setModelAsk] = useState<string | null>(null)
  const modelAskRef = useRef<ModelAsk | null>(null)
  const answerModelAsk = useCallback((yes: boolean) => { modelAskRef.current?.answer(yes) }, [])
  /** Why the model the app runs itself couldn't start (09_Cognition/nativeMind.ts), said on Sloane's card; null elsewhere. */
  const [appModel, setAppModel] = useState<AppModelLine | null>(null)
  const onHear = useCallback((voice: string, line: string) => { void speaker.preview(line, voice) }, [speaker])
  const lookOpenRef = useRef(false)
  // The storefronts (01_Initialize_World/storefronts.ts): the one shopkeeper every purchase goes through, the shop whose
  // card is open (its index in engine.shops, or null), and the line being tried on (worn on the body, never kept). It buys
  // through the page's one progression keeper: its level, its credits, its purchase gate (progress.ts).
  const [keeper] = useState(() => createShopkeeper({ purse: progressionPurse(pageProgress()) }))
  const [storeOpen, setStoreOpen] = useState<number | null>(null)
  // The frame loop's view of it: the open shop's index, or null.
  const storeOpenRef = useRef<number | null>(null)
  const [trying, setTrying] = useState<{ id: number; look: Look } | null>(null)
  // The Garage (07_Execute_Actions/GarageCard.tsx): the operator's builds, one a body style, kept on this machine
  // (garageStore.ts); whether its card is open; and the build being tried on there (worn by the car, never kept).
  const [garage, setGarage] = useState<Garage>(loadGarage)
  const garageRef = useRef(garage)
  const [garageOpen, setGarageOpen] = useState(false)
  const garageOpenRef = useRef(false)
  // The sound check (07_Execute_Actions/SoundCheckCard.tsx): open from the first render where the address asks for it
  // (?soundcheck), over everything, and on such a visit opened again by a chip among the HUD's. Who reads speech is
  // known only inside the city's own effect, which says so here.
  const [soundAsked, setSoundAsked] = useState(() => { try { return new URLSearchParams(window.location.search).has('soundcheck') } catch { return false } })
  const [soundCheck, setSoundCheck] = useState(soundAsked)
  const soundEars = useRef<() => string>(() => 'the city has not started')
  const adapterRef = useRef(adapter)
  adapterRef.current = adapter
  const soundKept = useRef<SoundCheckKept | null>(null)
  const paceRef = useRef('')
  paceRef.current = hud ? `${Math.round(hud.output.fps)} frames a second, ${hud.quality.label}` : ''
  const [soundHost] = useState<SoundCheckHost>(() => ({
    city: () => engineRef.current?.audio ?? null,
    mic,
    ears: () => soundEars.current(),
    pace: () => paceRef.current,
    get adapter() { return adapterRef.current },
    kept: () => soundKept.current,
    keep: (at) => { soundKept.current = at },
  }))
  const openSoundCheck = useCallback(() => { setSoundAsked(true); setSoundCheck(true) }, [])
  const closeSoundCheck = useCallback(() => setSoundCheck(false), [])
  useEffect(() => {
    checkingRef.current = soundCheck
    if (soundCheck) speaker.stop()
  }, [soundCheck, speaker])
  const [garageTry, setGarageTry] = useState<{ kind: VehicleKind['id']; build: Build } | null>(null)
  // The homes (01_Initialize_World/properties.ts): the room whose doorstep card is open (a hall's property index, 0 to 6,
  // or a sky floor's 7 or 8; its deed is homeGrid.ts deedOf), or null, and the frame loop's view of it.
  const [homeOpen, setHomeOpen] = useState<number | null>(null)
  const homeOpenRef = useRef<number | null>(null)
  // The homes' furnishing (homeStore.ts), read once at mount; homesRef is the shopkeeper listener's view of it. Which
  // deeds are owned (bit i: home i) is kept as state too, so an owner's card asks the engine for its furnishing view.
  const [homes, setHomes] = useState<HomeRecord>(loadHomes)
  const homesRef = useRef<HomeRecord>(homes)
  // Who of the player's own agents stands at which workstation (staffStore.ts), read once at mount; postsRef is the
  // furnishing hooks' view of it, and every change is saved in this browser at once.
  const [posts, setPosts] = useState<StaffRecord>(loadStaff)
  const postsRef = useRef<StaffRecord>(posts)
  const commitStaff = useCallback((next: StaffRecord): null => { postsRef.current = next; setPosts(next); saveStaff(next); return null }, [])
  // A rename keeps the agent's post and a forget lets it go (staffStore.ts carry); a hire or a new agent changes nothing.
  const namesRef = useRef(agents.map((a) => a.name))
  useEffect(() => {
    const after = agents.map((a) => a.name), next = carry(postsRef.current, namesRef.current, after)
    namesRef.current = after
    if (next) commitStaff(next)
  }, [agents, commitStaff])
  // The posts the engine draws and lists: only names on the roster (a post whose name is not, say one another tab
  // renamed, is drawn by nobody until the next post lets it go), each in the agent's body and top's colour (their
  // seed's look while they have none) at their height, standing there unless hired now. The engine keeps its list when
  // nothing in it changed.
  useEffect(() => {
    engine?.setStaff(posts.posts.flatMap((p) => {
      const id = roster.get(p.name)
      if (!id) return []
      const look = id.look ?? lookFromSeed(seedFromName(id.name))
      return [{ ...p, name: id.name, present: id.agent === null, body: look.body, ink: lookSwatch(look, 'top') ?? 0x3f4652, scale: heightScale(look) }]
    }))
  }, [engine, posts, agents, roster])
  const [ownedDeeds, setOwnedDeeds] = useState(() => ownedHomes(keeper))
  const [veilDone, setVeilDone] = useState(false)
  // A Ring-0 kernel panic: the engine is halted and the reason is shown over everything.
  const [locked, setLocked] = useState<string | null>(null)
  const lockedRef = useRef(locked)
  useEffect(() => { lockedRef.current = locked }, [locked])
  // The site's model, got by the page itself (09_Cognition/siteAuto.ts): once a city, when it is first on screen and
  // standing (never under the boot veil or over a halted city). Why it did or did not is one line in the browser's console.
  useEffect(() => {
    if (!veilDone || locked !== null || siteModel === null) return
    void siteAutoRef.current?.().then((why) => {
      siteLineRef.current(why)
      console.info(`Sloane's model: ${why}`)
    }, (err: unknown) => {
      siteLineRef.current(plain(err))
      console.info(`Sloane's model: ${plain(err)}`)
    })
  }, [veilDone, locked, siteModel])
  // A city action an agent proposed, waiting for the operator's OK (07_Execute_Actions/acts.ts; the bridge's acts.follow
  // feeds it): the card, the input shield and the HUD line all derive from this one state, and actRef is the frame
  // loop's view of it. Every proposal, decision and end: the card and the shield come up on `proposed` and go on
  // `ended`; with the console closed a toast says what was proposed and how it ended (open, the lines are in the
  // scrollback). A refusal or a withdrawal toasts nothing (the person did it); an abort is the gate wrapper's `Task aborted`.
  const [act, setAct] = useState<PendingAct | null>(null)
  const actRef = useRef<PendingAct | null>(null)
  useEffect(() => bridge?.operator.acts.follow((ev) => {
    actRef.current = ev.kind === 'proposed' ? ev.act : null
    setAct(actRef.current)
    if (termOpenRef.current) return
    if (ev.kind === 'proposed') engineRef.current?.toast('City action', `${ev.act.who} proposes: ${ev.act.sentence} (Y allows, N refuses)`)
    else if (ev.kind === 'ended' && (ev.end.state === 'done' || ev.end.state === 'failed' || ev.end.state === 'denied')) engineRef.current?.toast('City action', `${ev.end.state === 'denied' ? 'refused' : ev.end.state}: ${ev.end.line}`)
  }), [bridge])
  // While a proposal waits, the pad's edges and the touch taps are the card's (04_Connect_Hardware/input.ts shield): the
  // south face button presses the card, never the car door, so the OK cannot break the proposer's tether. Keys, sticks
  // and the mouse stay the game's.
  useEffect(() => { engineRef.current?.input.shield(act !== null) }, [act])
  // The card's two buttons (and its Y and N): through the operator bridge, so the proposal runs under the proposer's
  // tether like `act ok`; a press after the proposal ended (the console answered first, the tether broke) is nothing.
  const allowAct = useCallback(() => { try { void bridge?.operator.acts.allow('card').result.catch(noop) } catch { /* already ended */ } }, [bridge])
  const refuseAct = useCallback(() => { try { bridge?.operator.acts.refuse('card') } catch { /* already ended */ } }, [bridge])
  // The first walk (onboarding/useFirstWalk.ts): Sloane's six stages before the city is the visitor's, ended the moment
  // the console opens on the last one (or by the console's exit program, from any stage). Its reports come from the
  // Concierge (a goal sent), the console (a line run, its opening), the HUD (the microphone, the captions) and the
  // exam; walkRef is the handlers' view of it.
  const fw = useFirstWalk({ active: walk && veilDone, engine, hud, family: hud?.supplier.glyphs ?? 'keyboard', name: profile?.name ?? '', voice, termOpen })
  const walking = walk && !fw.passed
  // Sloane's card (not her chip) on screen: in a wide window too narrow for both, the walk's card steps aside for it.
  const [sloaneOpen, setSloaneOpen] = useState(false)
  // The quiet screen (idleFade.ts): the HUD, the thumb controls and Sloane's chip rest, faded, while nothing needs them,
  // and come back for their own news, a press on them or a tap on the city. In force by the player's switch (access
  // fade) unless high contrast, scanning or the dwell click need every control at full strength; its host is on the
  // page only while it is and once the boot veil is gone (idleFadeHost.ts; under the veil nothing rests, or the panels
  // would stand faded as it lifts), and is told the city's facts with every snapshot.
  const quiet = fadeInForce(access, high)
  const fadeRef = useRef<IdleFadeHost | null>(null)
  useEffect(() => {
    if (!quiet || !veilDone) return
    const host = mountIdleFade(window)
    fadeRef.current = host
    return () => { fadeRef.current = null; host.dispose() }
  }, [quiet, veilDone])
  useEffect(() => {
    if (hud) fadeRef.current?.facts(fadeFacts(hud, { shown: veilDone && hudVisible, menu: padMenu, guideOpen: sloaneOpen }))
  }, [hud, quiet, veilDone, hudVisible, padMenu, sloaneOpen])
  // The person near the player (talk.ts TalkController, made with the engine; null without one) and whether a
  // conversation with them is open: the walk's card steps aside for its panel as for Sloane's card.
  const [talkCtl, setTalkCtl] = useState<TalkController | null>(null)
  const [talking, setTalking] = useState(false)
  // Talking is the street's: never under the veil or with the HUD hidden, nor while the console, the wardrobe, a shop's
  // card, a home's doorstep card, a city action's card, Sloane's card, the pad's menu (it has player 1's pads while it
  // is open, as a card does) or a halted city's screen is up (the engine adds the wheel, a headset and its own cards:
  // talk.ts TalkHost.blocked). An open conversation then closes as 'away'. The on-screen keys are not among them: they
  // type into the conversation's own field.
  useEffect(() => {
    talkCtl?.setBlocked(!(veilDone && hudVisible && !termOpen && !lookOpen && storeOpen === null && homeOpen === null && act === null && locked === null && error === null && !sloaneOpen && !padMenu))
  }, [talkCtl, veilDone, hudVisible, termOpen, lookOpen, storeOpen, homeOpen, act, locked, error, sloaneOpen, padMenu])
  // The HUD's chip hands back the serial of the proposal it showed, so a stale chip never opens the wrong person.
  const onTalkChip = useCallback((serial: number) => talkCtl?.press('tap', serial), [talkCtl])
  const walkRef = useRef(fw)
  useEffect(() => { walkRef.current = fw }, [fw])
  const onGoalSent = useCallback(() => walkRef.current.note('goal'), [])
  const listening = hud?.supplier.recruiting?.listening === true
  useEffect(() => { if (listening) walkRef.current.note('mic') }, [listening])
  // The captions turned (on or off) since the city came up: a change, not the state, is the visitor's doing.
  const captionsOn = hud !== null && hud.customer.captions !== undefined
  const hasHud = hud !== null
  const captionsRef = useRef<boolean | null>(null)
  useEffect(() => {
    if (!hasHud) return
    if (captionsRef.current !== null && captionsRef.current !== captionsOn) walkRef.current.note('captions')
    captionsRef.current = captionsOn
  }, [captionsOn, hasHud])
  // The walk's lent hand (09_Cognition/firstWalk.ts assistTargetOf): the control the stage asks for, lit on the page
  // while the walk is assisting (index.css draws the ring from the root's data-walk-assist; nothing else reads it).
  const assistTarget = walking && fw.assisting && fw.stage !== null ? assistTargetOf(fw.stage, familyOf(hud?.supplier.glyphs ?? 'keyboard')) : null
  useEffect(() => {
    const root = document.documentElement
    if (assistTarget === null) { delete root.dataset.walkAssist; return }
    root.dataset.walkAssist = assistTarget
    return () => { delete root.dataset.walkAssist }
  }, [assistTarget])
  // The walk's marker (useFirstWalk.ts beaconOf): the nearest parked car on the car stage, the nearest workplace's
  // doorway on the indoor stage, drawn by the HUD over the world and on the minimap (engine.setBeacon: view-only).
  useEffect(() => {
    const e = engineRef.current
    if (!e) return
    e.setBeacon(walking && hud ? beaconOf(fw.stage, {
      cars: hud.map.map((c) => ({ x: c.x, z: c.z, mode: c.player ? 'player' : c.parked ? 'parked' : 'moving' })),
      rooms: e.workplaces(),
    }, hud.customer.x, hud.customer.z) : null)
  }, [walking, fw.stage, hud])
  // The walk passed (the console reached, or the exit program run): Sloane says her line once, and the console prints
  // it with where to go from here.
  const passedSaid = useRef(-1)
  useEffect(() => {
    const b = fw.beat
    if (b === null || b.kind !== 'passed' || passedSaid.current !== -1) return
    passedSaid.current = b.id
    termRef.current?.print(passedBanner(profile?.name ?? '', familyOf(hud?.supplier.glyphs ?? 'keyboard')))
    onSay(b.text)
  }, [fw.beat, profile?.name, onSay, hud?.supplier.glyphs])
  // Sloane's quiet watch over a first visitor (onboarding/useMentor.ts), once the walk is over: its lines reach the
  // Concierge as nudges, and a prompt sent to someone in the city is reported to it from the mind below (noteRef,
  // built once with the engine). It holds its tongue while a conversation with someone in the street is open.
  const { nudge, note: noteMentor } = useMentor({ active: mentored && veilDone && !walking && !talking, engine, hud, family: hud?.supplier.glyphs ?? 'keyboard', name: profile?.name ?? '', voice })
  // The engine's failure handler's view of the mentor's choice (a restart for a lighter crowd carries it across).
  const mentoredRef = useRef(mentored)
  useEffect(() => { mentoredRef.current = mentored }, [mentored])
  // Whether this page is the one a restart for a lighter crowd made (decided as the page loaded, App): it never changes.
  const restartedRef = useRef(restarted)
  const noteRef = useRef<(e: MentorEvent) => void>(noteMentor)
  useEffect(() => { noteRef.current = noteMentor }, [noteMentor])
  const onGoal = useCallback(() => noteRef.current('goal'), [])

  useEffect(() => { engine?.setPlayerName(profile?.name ?? '') }, [engine, profile])
  // The player's own body wears it from the start (agent PLAYER_INDEX; the engine writes the crowd's look word).
  const worn = useMemo(() => look ?? (profile ? lookFromSeed(profile.seed) : null), [look, profile])
  // A line tried on in a shop is worn over it until it is bought or the card closes.
  useEffect(() => { engine?.setLook(PLAYER_INDEX, trying?.look ?? worn) }, [engine, worn, trying])
  const wearLook = useCallback((next: Look) => { setLook(next); saveLook(next) }, [])
  // The console's `look` knob reads these (the bridge is built once, with the engine).
  const wornRef = useRef<Look | null>(null)
  const seedRef = useRef(PLAYER_INDEX)
  useEffect(() => { wornRef.current = worn; seedRef.current = profile?.seed ?? PLAYER_INDEX }, [worn, profile])
  // Whether this visit to the wardrobe has earned its check yet: a new visit (openLook, the only way the card opens)
  // starts again.
  const lookDeedRef = useRef(false)
  const openLook = useCallback(() => { lookDeedRef.current = false; setLookOpen(true); noteRef.current('wardrobe') }, [])
  const closeLook = useCallback(() => setLookOpen(false), [])
  // A shop's card: E, B or the HUD's chip inside a storefront opens it (the engine's onBrowse, the chip's tap); the
  // mirror camera turns round the body while it is open, and closing it gives the eye back and takes any try-on off.
  const openStore = useCallback((index: number) => { setLookOpen(false); setStoreOpen(index) }, [])
  const closeStore = useCallback(() => { setStoreOpen(null); setTrying(null) }, [])
  const onTry = useCallback((id: number | null, next: Look | null) => setTrying(id !== null && next ? { id, look: next } : null), [])
  useEffect(() => { engine?.setShowroom(storeOpen) }, [engine, storeOpen])
  // A home's doorstep card: E, B or the HUD's chip inside a home opens it (the engine's onHome, the chip's tap). The
  // engine holds the avatar still while it is open, and refuses it unless the avatar stands in that home on foot in a
  // city that runs: then nothing opens. The effect keeps the engine's hold on the card as it is (a close from anywhere
  // lets go); a card left open out of its home (a teleport, a new engine) is closed by the HUD's tick below.
  const openHome = useCallback((home: number) => {
    // Never under the console: the card would be hidden there while the engine held the avatar still.
    if (termOpenRef.current || engineRef.current?.setHomeCard(home) !== true) return
    setLookOpen(false); setStoreOpen(null); setTrying(null); setHomeOpen(home)
  }, [])
  const closeHome = useCallback(() => setHomeOpen(null), [])
  // The Garage's card: B at the wheel of a stopped car, the HUD's chip or the Menu's item opens it (the engine's
  // onGarage, after its own checks: at the wheel only, and the car standing still). One card at a time: it puts the
  // others away, and any of them opening, Sloane's card or the console puts it away (the effect below). Closing it
  // takes the try-on off and gives the eye back to the seat.
  const openGarage = useCallback(() => {
    if (termOpenRef.current) return
    setLookOpen(false); setStoreOpen(null); setTrying(null); setHomeOpen(null); setGarageOpen(true)
  }, [])
  const closeGarage = useCallback(() => { setGarageOpen(false); setGarageTry(null) }, [])
  // A build kept: saved, and worn at once by its body style's car (the effect below hands the engine the garage).
  const keepBuild = useCallback((kind: VehicleKind['id'], build: Build) => {
    const next = withGarageBuild(garageRef.current, kind, build)
    if (next === garageRef.current) return
    garageRef.current = next
    saveGarage(next)
    setGarage(next)
  }, [])
  const keepBuildRef = useRef(keepBuild)
  const askGarage = useCallback(() => { engineRef.current?.openGarage() }, [])
  const tryBuild = useCallback((kind: VehicleKind['id'], build: Build | null) => setGarageTry(build ? { kind, build } : null), [])
  const turnGarage = useCallback((turn: number, lift: number) => engineRef.current?.turnCarShow(turn, lift), [])
  const frameGarage = useCallback((x: number, y: number) => engineRef.current?.frameCarShow(x, y), [])
  useEffect(() => { if (engine) engine.onGarage = openGarage }, [engine, openGarage])
  useEffect(() => { engine?.setGarage(garage, garageOpen ? garageTry : null) }, [engine, garage, garageTry, garageOpen])
  useEffect(() => { if (lookOpen || storeOpen !== null || homeOpen !== null || termOpen || sloaneOpen) closeGarage() }, [lookOpen, storeOpen, homeOpen, termOpen, sloaneOpen, closeGarage])
  // The doorstep card is player 1's: in split screen only seat 0's pads press or move through it (input.ts).
  const playerOnePad = useCallback((padIndex: number) => engineRef.current?.input.playerOnePad(padIndex) ?? true, [])
  // Which homes the player owns, for the HUD's chip and the minimaps: the shopkeeper's every change (a purchase here or
  // on a doorstep, a reset from the console) is told to the engine.
  useEffect(() => {
    if (!engine) return
    engine.setOwnedHomes(ownedHomes(keeper))
    return keeper.onChange(() => engine.setOwnedHomes(ownedHomes(keeper)))
  }, [engine, keeper])
  // The homes' furnishing reaches the engine once it exists and on every change of what the shopkeeper says is owned
  // (a deed or a furniture line bought anywhere, a reset): the saved record with the deeds and lines owned, from which
  // it draws every home (an owned one's own layout, a home on sale's show home) and sends the realm their solids.
  useEffect(() => {
    if (!engine) return
    const furnish = () => {
      const deeds = ownedHomes(keeper)
      engine.setFurnishings(homesRef.current, deeds, ownedLines(keeper))
      setOwnedDeeds(deeds)
    }
    furnish()
    return keeper.onChange(furnish)
  }, [engine, keeper])
  // Every edit the home card commits: saved in this browser (homeStore.ts saveHomes) and handed to the engine at once.
  const onRecord = useCallback((next: HomeRecord) => {
    homesRef.current = next
    setHomes(next)
    saveHomes(next)
    engineRef.current?.setFurnishings(next, ownedHomes(keeper), ownedLines(keeper))
  }, [keeper])
  // The engine's hold follows the card, closed from anywhere, and an owner's card asks for the furnishing view (the
  // engine refuses it in a network room, in a headset, at the wheel or outside the home; the card then says why).
  useEffect(() => { engine?.setHomeCard(homeOpen, homeOpen !== null && ((ownedDeeds >>> deedOf(homeOpen)) & 1) === 1) }, [engine, homeOpen, ownedDeeds])
  // What the card needs of the engine to furnish: the refusal, the draft, who stands where, the cell under a pointer
  // on the city's canvas (the draft camera's view), and that canvas.
  const furnishHooks = useMemo((): FurnishHooks | null => (engine ? {
    refusal: (home: number) => engine.furnishRefusal(home),
    begin: (home: number) => { if (!engine.furnishing) engine.setHomeCard(home, true) },
    setDraft: (draft) => engine.setHomeDraft(draft),
    blocked: (home: number) => engine.blockedCells(home),
    pickCell: (x: number, y: number) => engine.pickCell(x, y),
    canvas: () => canvasRef.current,
    // A rest at home: the words from the page's keeper, and the rest itself only where the engine allows furnishing.
    rest: {
      offer: (home: number) => { const r = restInputs(home, homesRef.current, keeper); return restOffer(pageProgress(), r.level, r.kinds) },
      take: (home: number) => { const r = restInputs(home, homesRef.current, keeper); return engine.furnishRefusal(home) ?? restTake(pageProgress(), r.level, r.kinds) },
    },
    // Staffing the workstations: the roster's names and where each is posted, a home's name, and a post or stand-down
    // saved in this browser (staffStore.ts) only where the engine allows furnishing and the workstation still stands,
    // and a post only for a name on the roster.
    staff: {
      agents: () => roster.list().map((a) => ({ name: a.name, out: a.agent !== null, post: postOf(postsRef.current, a.name) })),
      homeName: (home: number) => roomName(engine.homes.find((h) => h.home === deedOf(home))?.name ?? 'another home', home),
      post: (home: number, c: number, r: number, name: string) => staffRefusal(engine, home, c, r, postsRef.current)
        ?? (roster.get(name) ? commitStaff(postTo(postsRef.current, name, home, c, r, roster.list().map((a) => a.name))) : `No agent called ${name} on your roster`),
      standDown: (home: number, c: number, r: number) => staffRefusal(engine, home, c, r, postsRef.current) ?? commitStaff(standDownAt(postsRef.current, home, c, r)),
    },
    // The sky floor's ride (engine.floorWhere, engine.goFloor): where it goes or why it waits, and the ride itself.
    tower: {
      where: (room: number) => engine.floorWhere(room),
      ride: (room: number) => (engine.goFloor(room) ? null : engine.floorWhere(room)?.why ?? 'This home has no sky floor in this map'),
    },
    // roster (made once with the shell) and commitStaff (no deps) never change, so the hooks stay keyed on these two.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  } : null), [engine, keeper])
  // A deed's row at the design house: Visit (Go home once owned) takes the avatar to the home's doorstep, and says why
  // when it cannot; the row says where the home stands. The store card closes by itself once the avatar is out of the shop.
  const goHome = useCallback((item: StoreItem) => {
    const e = engineRef.current
    if (e && item.kind === 'deed' && !e.goHome(item.index)) e.toast('Home', 'Walk there: a shared room replays your steps')
  }, [])
  const whereFor = useCallback((item: StoreItem) => (item.kind === 'deed' ? engine?.homeWhere(item.index) ?? null : null), [engine])
  // The card's changes, worn as the console's are. The card calls this on every swatch and every slider step, so only
  // the first change of a visit that really alters the look earns Architecture and commerce (progress.ts), retried
  // while no action is left. The console's `look` keeps wearLook and earns for itself, so the two never pay twice.
  const wearFromCard = useCallback((next: Look) => {
    const was = wornRef.current ?? lookFromSeed(seedRef.current)
    wearLook(next)
    if (!lookDeedRef.current && LOOK_SLOTS.some((slot) => next[slot] !== was[slot]) && pageProgress().earn('commerce')) lookDeedRef.current = true
  }, [wearLook])

  // A brief's immediate steps go through the terminal bridge (the same four operator knobs), never the engine.
  const applyIntent = useCallback((step: PlanStep): boolean => {
    const b = bridge
    if (!b) return false
    if (step.control === 'time' && typeof step.value === 'number') { b.setClock(step.value); return true }
    if (step.control === 'quality' && (step.value === 'auto' || typeof step.value === 'number')) { b.quality(qualityFor(step, b)); return true }
    if (step.control === 'audio' && (step.value === 'on' || step.value === 'off' || typeof step.value === 'number')) { b.audio(step.value); return true }
    // A team goes to the team runner (08_Swarm/team.ts) through the bridge, as the console's `goal` sends one.
    if (step.control === 'dispatch' && step.team && b.lanes) { b.lanes.dispatch(step.team); return true }
    return false
  }, [bridge])

  /**
   * The walk's accessible path (FirstWalk.tsx's one button per stage): Sloane does the stage's action for a visitor
   * who cannot. A turn of the head and four metres forward, as the keys would do it; a goal planned as the card plans
   * one; the visitor put down at the nearest parked car's door and the door opened; put down just inside the nearest
   * workplace's doorway; the wardrobe card opened (the visitor puts it away, which finishes the stage); the console
   * opened, which ends the walk. Everything goes
   * through the same controls the console's operator tier has (engine.simControls), never past the realm.
   */
  const showWalk = useCallback(() => {
    const e = engineRef.current
    const w = walkRef.current
    if (!e || !w.stage) return
    const c = e.simControls()
    switch (w.stage) {
      case 'move': {
        e.input.yaw += 0.7
        const yaw = e.input.yaw
        // Walks where the visitor now looks (on foot, forward is (-sin yaw, -cos yaw): controls.ts readControls) until
        // the stage is passed or the avatar is a metre past its three metres, asking again every quarter second: a
        // scripted walk is held for wall-clock time, and on a slow frame (a software GPU) the realm's clamped steps
        // fall far behind the clock, so one hold covers less ground than it says. A minute is the most it tries.
        const vx = -Math.sin(yaw) * 1.4, vz = -Math.cos(yaw) * 1.4
        const from = c.avatar.position()
        const until = performance.now() + SHOW_WALK_MS
        c.avatar.walk(vx, vz, MAX_WALK_MS)
        const id = window.setInterval(() => {
          if (engineRef.current !== e) { window.clearInterval(id); return }
          const at = c.avatar.position()
          const far = Math.hypot(at.x - from.x, at.z - from.z) >= WALK.walkMetres + 1
          if (walkRef.current.stage === 'move' && !far && performance.now() < until) { c.avatar.walk(vx, vz, MAX_WALK_MS); return }
          window.clearInterval(id)
          c.avatar.walk(0, 0, 0)
        }, 250)
        return
      }
      case 'voice': {
        const plan = bridge?.goal?.('make it night')
        if (!plan) return
        e.toast('Sloane', `${plan.root}: ${plan.steps.map((st) => `${st.label} (${st.state})`).join(', ')}`)
        w.note('goal')
        return
      }
      case 'fleet': {
        const at = c.avatar.position()
        let pick = -1, best = Number.POSITIVE_INFINITY
        for (let i = 0; i < c.vehicles.count(); i++) {
          const v = c.vehicles.state(i)
          if (v.mode === 'player') continue
          // A parked car first, the nearest moving one only when none is parked.
          const d = Math.hypot(v.x - at.x, v.z - at.z) + (v.mode === 'parked' ? 0 : 1e6)
          if (d < best) { best = d; pick = i }
        }
        if (pick < 0) return
        const v = c.vehicles.state(pick)
        // Beside the car (its forward is (sin h, cos h); this is the side at its left), facing it (head.ts yawFacing turns
        // the heading towards the car into the yaw that looks that way); the door is the realm's to open.
        const px = v.x + Math.cos(v.heading) * 2.2, pz = v.z - Math.sin(v.heading) * 2.2
        c.avatar.teleport(px, pz, yawFacing(Math.atan2(v.x - px, v.z - pz)))
        window.setTimeout(() => { if (engineRef.current === e) e.interact() }, 400)
        return
      }
      case 'work': {
        const at = c.avatar.position()
        let room = null, near = Number.POSITIVE_INFINITY
        for (const r of e.workplaces()) {
          const d = Math.hypot(r.door.x - at.x, r.door.z - at.z)
          if (d < near) { near = d; room = r }
        }
        if (!room) return
        // The hub: the point just inside the doorway every route through the room passes, facing the room.
        const p = toWorld(room, ROOM.hub, 0)
        c.avatar.teleport(p.x, p.z, yawFacing(Math.atan2(room.cx - p.x, room.cz - p.z)))
        return
      }
      case 'style': openLook(); return
      case 'console': termRef.current?.open(); return
    }
  }, [bridge, openLook])

  // The console suspends game input (and releases pointer lock) while it owns the keyboard; the wardrobe card likewise
  // while it is open (the console opening puts the card away). The walk hears of the console opening, and of the
  // wardrobe card put away after it was open (Done, the close button, Escape or the console taking over).
  const onTermOpen = useCallback((open: boolean) => {
    termOpenRef.current = open
    setTermOpen(open)
    if (open) { setLookOpen(false); setStoreOpen(null); setTrying(null); setHomeOpen(null); walkRef.current.note('console') }
    engineRef.current?.input.suspend(open || lookOpenRef.current || storeOpenRef.current !== null || homeOpenRef.current !== null)
  }, [])
  // The walk's look stage hears of the wardrobe card, a shop's card or a home's doorstep card put away after it was open
  // (Done, ×, Escape, the console taking over, or walking out of the shop or the home): what changed or was bought, if
  // anything, is the visitor's choice.
  const lookWas = useRef(false)
  const storeWas = useRef(false)
  const homeWas = useRef(false)
  useEffect(() => {
    lookOpenRef.current = lookOpen
    storeOpenRef.current = storeOpen
    homeOpenRef.current = homeOpen
    engineRef.current?.input.suspend(lookOpen || storeOpen !== null || homeOpen !== null || termOpenRef.current)
    if (lookWas.current && !lookOpen) walkRef.current.note('wardrobe')
    lookWas.current = lookOpen
    if (storeWas.current && storeOpen === null) walkRef.current.note('store')
    storeWas.current = storeOpen !== null
    if (homeWas.current && homeOpen === null) walkRef.current.note('home')
    homeWas.current = homeOpen !== null
  }, [lookOpen, storeOpen, homeOpen])
  // The Garage's card holds the game's input as the other cards do, and the city's camera circles the car at the
  // wheel while it is open. After the effect above, so its word on the input is the last one when both change at
  // once (the Garage opening puts another card away); an engine that arrives under the open card starts suspended.
  useEffect(() => {
    garageOpenRef.current = garageOpen
    engine?.input.suspend(garageOpen || lookOpenRef.current || storeOpenRef.current !== null || homeOpenRef.current !== null || termOpenRef.current)
    engine?.setCarShow(garageOpen)
  }, [garageOpen, engine])
  // Out of the car (a teleport, the console's own moves) or into a headset (the card is not drawn there, and the
  // game's input must not stay suspended), the card goes.
  const garageGone = hud !== null && (hud.customer.car === undefined || hud.supplier.xr.state === 'vr' || hud.supplier.xr.state === 'ar')
  useEffect(() => { if (garageOpen && garageGone) closeGarage() }, [garageOpen, garageGone, closeGarage])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyH' && !e.repeat && !termOpenRef.current && !isEditableTarget(e.target)) setHudVisible((v) => !v)
    }
    // Browsers only start audio from a user gesture; every gesture is a chance to (re)unlock it (every player's soundscape).
    const unlock = () => engineRef.current?.unlockAudio()
    // The microphone's own context, opened at boot without a gesture (a kept switch), wakes on the first one too.
    const wake = () => mic.resume()
    window.addEventListener('keydown', onKey)
    for (const type of ['pointerdown', 'keydown', 'touchend', 'click'] as const) {
      window.addEventListener(type, unlock, { capture: true })
      window.addEventListener(type, wake, { capture: true })
    }
    return () => {
      window.removeEventListener('keydown', onKey)
      for (const type of ['pointerdown', 'keydown', 'touchend', 'click'] as const) {
        window.removeEventListener(type, unlock, { capture: true })
        window.removeEventListener(type, wake, { capture: true })
      }
    }
  }, [mic])

  // What the city was booted with, pinned at mount: App renders again whenever an accessibility setting or the system's
  // contrast switch changes, and hands down a fresh plan object each time, which must not tear the city down and build
  // it again (a remap or a reboot reloads the page, so nothing is lost by reading these once).
  const [boot] = useState(() => ({ options, plan }))
  useEffect(() => {
    const canvas = canvasRef.current
    const { options, plan } = boot
    if (!canvas) return
    let engine: Engine | null = null
    let recruiter: Recruiter | null = null
    let router: TaskRouter | null = null
    /** The team runner (08_Swarm/team.ts): the sub-agents Sloane or the first walk's swarm set to work, stepped every TEAM_TICK_MS from the frame loop. */
    let crew: TeamRunner | null = null
    let lastTeam = 0
    /** Stops following the recruiter: its events into the swarm's memory, its list into the roster's hires. */
    let unfollow: (() => void) | null = null
    /** Unties the microphone from the recogniser and Sloane's ear (set once the engine is up). */
    let unlisten: (() => void) | null = null
    /** The conversation with the person near the player (talk.ts), ticked from the frame loop; null until the engine is up and once it halts. */
    let talk: TalkController | null = null
    // The sentence the page's own recogniser last understood, and when: the pill shows it for SAID_MS.
    const said = { text: '', at: Number.NEGATIVE_INFINITY, n: 0 }
    /** Stops the page's keeper cueing this city's checks (its one listener), and the recruiter's events earning. */
    let uncheck: (() => void) | null = null
    let unearn: (() => void) | null = null
    /** The last success worth a cue (progress.ts cueOf), set by that listener and read by the loop for the HUD's chip:
     *  a plain variable, so a check earned inside a frame or a worker message touches no React state. */
    let cue: ProgressCue | null = null
    /** The answer streaming in from the local model, for the HUD (null when none is). */
    let answering: { thinking: number; tail: string } | null = null
    /** The city router's model kept in this page (inPage.ts), shut down with the city; null until the engine is up. */
    let inPageMind: InPageMind | null = null
    /** What the model in this page is doing, for the HUD's activity line: its own phase (loading, reading the prompt)
     *  and a model file being kept (its copy's progress); null when neither is. */
    let modelPhase: string | null = null
    let keepLine: string | null = null
    /** Takes back what the model's wiring added to the page (the picker, the drop, the page's lifecycle). */
    let unModel = noop
    let raf = 0
    let cancelled = false
    let lastHud = 0
    /** Whether the HUD has had its first snapshot (the veil lifts on it), and how many frames in a row have thrown. */
    let shown = false
    let throws = 0
    /** Stops watching for the page's return after a graphics reset in the background (reloadWhenVisible). */
    let unwatch = noop

    // The single requestAnimationFrame loop: the engine advances one synchronized step per tick and
    // React only sees a snapshot every HUD_INTERVAL_MS, so the HUD never re-renders at frame rate. A frame that throws
    // never ends the loop silently: before the first snapshot it is the boot's failure (the card); after it, the loop
    // carries on, and FRAME_FAULTS throws in a row halt the city as a frame-loop fault (the card again).
    const loop = (now: number) => {
      if (!engine || engine.halted) return
      try {
        engine.frame(now)
        talk?.tick(now)
        // The team's lanes read the city a few times a second, never per frame: their gas is per tick, and the HUD shows
        // their readings on its own interval.
        if (crew && now - lastTeam >= TEAM_TICK_MS) { lastTeam = now; crew.tick() }
        if (now - lastHud > HUD_INTERVAL_MS) {
          lastHud = now
          const s = engine.snapshot()
          // The person near the player for the HUD's chip and the announcer (talk.ts hud(): the same object while unchanged).
          s.supplier.talk = talk?.hud()
          // The operator's progression chip: the keeper's own cache builds its strings only when what it shows changed
          // (a check, a purchase, the round's refill, the cue going stale), so this costs a few comparisons a tick.
          s.supplier.progress = hudProgress(pageProgress(), cue, now)
          // The screen reader's line (announcer.ts): the district, a vehicle beside you, a seat taken or left, a toast.
          if (accessRef.current.announce) { const said = announcer.next(s, now); if (said) s.customer.announce = said }
          // The microphone's pill: its phase, Sloane speaking over it, which detector, and whether words are recognised.
          s.supplier.voice = { phase: mic.phase, detail: mic.silent ? mic.silentDetail : mic.hushed ? mic.hushedDetail : mic.state.detail, speaking: speaker.speaking, path: mic.path, words: (recruiter !== null && recruiter.mic.state === 'listening') || (mic.hearing && PAGE_SPEECH().ready), silent: mic.silent, hushed: mic.hushed, note: speechNote(PAGE_SPEECH().state), speech: PAGE_SPEECH().word(), said: performance.now() - said.at < SAID_MS ? said.text : '', heard: said.n, heardText: said.text }
          // The team at work (08_Swarm/team.ts; Sloane's, or the first walk's swarm): its lanes for the Concierge, its one line for the MIC chip.
          if (crew) { s.supplier.lanes = crew.lines(); s.supplier.team = crew.line() }
          if (recruiter) s.supplier.recruiting = hudLine(recruiter, router?.running ?? 0, activityText(answering, engine.speaking, modelPhase ?? keepLine))
          // A city action waiting for the operator's OK takes the activity line (the MIC chip reads it, console open or closed).
          if (recruiter && actRef.current) s.supplier.recruiting = hudLine(recruiter, router?.running ?? 0, `Waiting for your OK: ${actRef.current.who} proposes: ${actRef.current.sentence}`)
          setHud(s)
          // Out of the open shop (a teleport, the console's own moves) or into a headset (the card is not drawn there, and
          // the game's input must not stay suspended): its card goes.
          if (storeOpenRef.current !== null && ((s.customer.shop?.index ?? -1) !== storeOpenRef.current || s.supplier.xr.state === 'vr' || s.supplier.xr.state === 'ar')) closeStore()
          // Out of the home whose card is open, or into a headset, the doorstep card goes the same way.
          if (homeOpenRef.current !== null && ((s.customer.home?.room ?? -1) !== homeOpenRef.current || s.supplier.xr.state === 'vr' || s.supplier.xr.state === 'ar')) closeHome()
          shown = true
        }
        throws = 0
      } catch (err) {
        // A frame that halted the city itself (a Ring-0 panic throws out of the frame) keeps that halt's own screen.
        if (engine.halted) return
        console.error(err)
        const why = `${FRAME_FAULT} ${err instanceof Error ? `${err.name}: ${err.message}` : String(err)}`
        if (!shown) {
          setError({ cause: err })
          engine.halt(why)
          return
        }
        if (++throws >= FRAME_FAULTS) {
          engine.halt(why)
          return
        }
      }
      raf = requestAnimationFrame(loop)
    }
    const onResize = () => engine?.resize()

    // The adapter's line comes with the stage that learnt it (engine.ts: once the page's device stands), so a card for a
    // boot that fails after that names the GPU.
    const onStage = (st: keyof typeof BOOT_STAGE, adapter?: string) => {
      if (cancelled) return
      setStage(BOOT_STAGE[st])
      if (adapter) setAdapter(adapter)
    }
    // The page's cognition router and its providers load beside the engine (PAGE_MIND): the city's mind is built from
    // them once both are in, and an engine whose router could not load is let go before the card says why.
    const minded = PAGE_MIND()
    minded.catch(noop)
    loadMap(plan).then((region) => Engine.create(canvas, { ...options, region }, onStage)).then((e) => minded.then((m) => ({ e, minds: m }), (err: unknown) => {
      e.dispose()
      throw err
    })).then(
      ({ e, minds }) => {
        if (cancelled) {
          e.dispose()
          return
        }
        onStage('crowd')
        engine = e
        engineRef.current = e
        // The page's own restart put ?kernel= in the address (the failed boot below); the page's record of this GPU now
        // says the same, so the word comes off again: a link copied from here would hold another device to this kernel.
        if (e.kernelKept && restartedRef.current) dropKernelWord()
        // Recruitment: voice (on-device) and the console, over the engine's narrow host. A halt closes the microphone.
        const r = new Recruiter(e.recruitHost())
        recruiter = r
        // The capability gateway over the recruiter's copy of the swarm: every operator script and prompt runs through
        // it, and a task a broken tether stops also toasts, so it shows with the console closed.
        const tasks = new TaskRouter(r)
        router = tasks
        const gate: SkillGate = {
          submit<T>(requires: readonly string[], task: (lease: GateLease) => T | PromiseLike<T>): GateHandle<T> {
            const h = tasks.submit(requires, task)
            void h.verdict.then((v) => { if (v.state === 'Aborted') e.toast('Task aborted', `Spatial tether lost: ${v.message}`) })
            return h
          },
        }
        // The cognition router (only ever asked on the operator's command): the Claude API through a gateway on this
        // machine, a model server on this machine, the model the app runs itself, or the model file kept in this page,
        // swapped at the console, built where the console alone builds it too (09_Cognition/pageMind.ts createPageMind).
        // Its fetch is the page's own (already held to this machine by the air gap main.tsx installed) under the gate's
        // own wrapper once more. Its answer's pieces are shown on the HUD only after the lease let them through.
        // The model kept in this page (09_Cognition/inPage.ts) is this router's one in-page mind, over the page's one
        // runtime and store: it plans by the engine's profile of this device, holds the city's tier down while it loads
        // or answers (inPagePlan.ts holdTier), and says what it is doing on the HUD's activity line. The onboarding's
        // router has none: a model is never loaded while the city is still being built.
        // Tells the brain readout (made below, once the site's model's job exists) that something it shows changed.
        let brainHeard = noop
        // Where Sloane's model comes from on this build (modelSource above), and whether its pin has loaded on this
        // device (siteAuto.ts createLoadedMark), which the in-page mind notes; told once it has (set below).
        const source = modelSource()
        const loadedMark = createLoadedMark(autoStore(), source.pin)
        let onPageLoaded: (m: KeptModel) => void = noop
        const device = (): PageDevice => ({
          mobile: e.profile.mobile, lite: e.profile.lite, gpuClass: e.profile.gpuClass,
          cores: navigator.hardwareConcurrency || 4, memoryGb: deviceMemory(), isolated: canShareMemory(), f16: e.gpuF16,
        })
        const { router: local, inPage, native: appMind } = minds.createPageMind({
          fetch: pageFetch,
          store: pageStore(COGNITION_KEY),
          runtime: PAGE_RUNTIME,
          models: PAGE_MODELS,
          device,
          // The model the app runs itself (09_Cognition/nativeMind.ts), where the shell has a runner (none in a browser):
          // why it cannot start goes to Sloane's card, said there only while it is what answers (auto or native), and on
          // a computer, where a model server can run beside the app, still with the line about starting one (not on a
          // phone or tablet).
          runner: shellRunner(),
          // The Windows app's reading of the GPUs' memory (src-tauri/src/gpu.rs), below the address's figure and the console's.
          gpuMemory: shellGpuMemory,
          // The address's GPU figure (?vram=): auto may give Ollama a bigger model it already has, by what Ollama measured.
          vram: options.vram,
          hold: (tier) => e.holdQuality(tier),
          onPhase: (text) => { modelPhase = text },
          onAppFailed: (why) => setAppModel((was) => why === null ? null : was?.why === why ? was : {
            why,
            servers: !e.profile.mobile,
            blamed: () => local.provider === 'auto' || local.provider === 'native',
          }),
          // Where the browser has Web Locks, each tab's mind of this build holds a lock for each file it has chosen
          // or loaded, so another tab's forget of the site's former model leaves that file kept, for a later tidy
          // (a tab of an earlier build holds none); a choice of a former model's file no longer kept heals to the
          // current pin; the pin's load is noted.
          ...formerMind(source, loadedMark, (m) => onPageLoaded(m)),
        })
        // While the app checks its file (it hashes it on first launch), it is asked again, from memory, about once a
        // second until the check is done, and again after each change the router announces (an answer stopped after the
        // check), so the brain readout (below) follows the check to its end.
        let checkTimer: ReturnType<typeof setTimeout> | undefined
        const followCheck = (): void => {
          clearTimeout(checkTimer)
          if (cancelled || appMind.status()?.status.state !== 'preparing') return
          checkTimer = setTimeout(() => { void appMind.installed().catch(() => []).then(followCheck) }, 1000)
        }
        inPageMind = inPage
        // Whether the app runs a model and how it stands, asked once as the router is built (it answers from memory; a
        // shell without the runner's commands says so at once): the rewording below waits while that model is cold, and
        // the brain readout (below) shows what it said; while the app checks its file, followCheck (above) asks again.
        void appMind.installed().catch(() => []).then(() => { brainHeard(); followCheck() })
        const offCheck = local.onChange(followCheck)
        const mind: Mind = {
          ...local,
          answer: (req, onPiece) => {
            const live = { thinking: 0, tail: '' }
            answering = live
            noteRef.current('talk')
            return local.answer(req, (p) => {
              onPiece(p)
              if (p.kind === 'text') live.tail = (live.tail + p.text).slice(-ANSWER_TAIL)
              else live.thinking++
            }).finally(() => { if (answering === live) answering = null })
          },
        }
        // The swarm's memory for this city (this world seed): in the page's IndexedDB on this machine (for this visit
        // only if the browser refuses it), fed by the recruiter's arrivals and releases and by the operator tier's
        // tasks (its diary). Nothing in it reaches the physics worker.
        const memory = new SwarmMemory(deferredLedger((async () => indexedDbLedger(window.indexedDB))()), options.seed)
        const unfollowMemory = followRecruiter(memory, r)
        // A hire on the roster lasts while that person stays with the operator: one the recruiter's list no longer has
        // (they left, or were dismissed) is let go and dressed as the city dresses them. Every hire ends with the city.
        const unmirror = r.onMirror((list) => { for (const agent of roster.keepOnly(list.map((v) => v.agent))) e.setLook(agent, null) })
        unfollow = () => { unfollowMemory(); unmirror(); roster.keepOnly([]) }
        // The local speech server (only ever asked on the operator's command, only on this machine): the audio it
        // returns is placed by the engine's soundscape at the speaker's head.
        const voice = createLocalSpeech({ fetch: pageFetch, store: pageStore(SPEECH_KEY) })
        // Sloane's voice now reads the city's sound and can speak through the operator's provider at the player's head.
        // Only a running soundscape is sound on: not off, not suspended in a hidden tab, not locked before a gesture.
        link.sound = () => e.audio.status().state === 'running'
        link.source = { voice, out: e.conciergeOut() }
        // A hired agent's own provider voice (a profile name is the browser tier's, not a provider voice).
        const voiceOf = (agent: number): string | null => {
          const v = roster.byAgent(agent)?.voice ?? null
          return v !== null && voiceProfile(v) === null ? v : null
        }
        // A walk ping (go or gather) at a sidewalk point near the operator asks an Active recruit over to it: the engine
        // plans it from its own copies (08_Swarm/ping.ts rallyPlan), the recruiter checks the page's copy, the physics
        // realm decides on its own readings; its answer is a toast either way.
        e.onRally = (req) => { void r.rally(req.agent, req.x, req.z).then((o) => e.toast('Rally', o.message)) }
        // The microphone's presses (V, the right stick's click, the Menu's item) arrive through the engine as one action.
        e.onMute = onMic
        // Words. The page's own recogniser (speechEngine.ts: the speech pack served beside the page, read on this device
        // in a worker) starts when the microphone opens and reads every sentence the microphone marks out, in every
        // browser. The browser's own on-device recogniser (recruitment.ts) stands in only where the page's own is not
        // to be had (no pack beside this page, or it could not start) and the browser promises one, or when
        // `recruit listen` asks for it by name; the two never read the same speech. Neither microphone is ever open
        // without the pill: `recruit listen` opens the pill's microphone too, and a mute stops both. What is heard
        // that is not a recruitment request goes to Sloane (Concierge.tsx heard; heard.ts decides what of it is a goal),
        // unless an open conversation with the person near the player, or a greeting to the person offered, takes it
        // (talk.ts hear; a line said to Sloane closes the conversation and still reaches her).
        const speech = PAGE_SPEECH()
        const words = (): boolean => { const R = speechEnv().Recognition; return R !== null && 'processLocally' in R.prototype }
        const browserLive = (): boolean => { const st = r.mic.state; return st === 'listening' || st === 'starting' }
        // The microphone hands over sentences only while the page's own recogniser is the one reading.
        const hearing = (): void => mic.hear(speech.ready && !browserLive())
        let micWasOpen = false
        // The open the page makes by itself as the city starts is not the visitor's ask: the speech pack then waits on
        // mobile data or a data saver (siteAuto.ts linkHold). An open the visitor pressed for is their ask, and gets it.
        let unasked = false
        const onMicChange = () => {
          const open = mic.open
          const live = browserLive()
          // Settled closed (off, muted, blocked, failed) rather than still opening: the recogniser stops whatever the
          // edge, so a mute pressed while the pill read Opening never leaves it listening behind a Muted pill.
          // A download under way stops with it, and so does a start (it may fetch a bad file again): the pack is fetched
          // only while the microphone is open (what was kept already stays kept, and the next open fetches only the rest).
          if (!open && mic.phase !== 'opening') { micWasOpen = false; speech.flush(); if (speech.fetching) speech.stop(); if (live) r.stop(); unasked = false; return }
          if (open === micWasOpen) return
          micWasOpen = open
          const asked = !unasked
          unasked = false
          if (open) void speech.start(asked)
          // The browser's own reads until the page's is ready (it is stopped then), so nothing said meanwhile is lost:
          // where the page's own is not to be had, always; while it is on its way, only if the browser's needs nothing
          // installed first (else its "run recruit install" line would stand for a model that will not be needed).
          if (open && !live && words() && !speech.ready) {
            if (!speech.claims) void r.listen()
            else void onDeviceReady().then((ok) => { if (ok && mic.open && speech.claims && !speech.ready && !browserLive()) void r.listen() })
          }
        }
        mic.addEventListener('change', onMicChange)
        const onRecruiterMic = (ev: Event) => {
          if ((ev as CustomEvent<{ state: string }>).detail.state === 'listening' && !mic.open && mic.phase !== 'opening') void mic.listen()
          hearing()
        }
        r.addEventListener('mic', onRecruiterMic)
        // The page's own recogniser changed: ready, it takes the sentences (and the browser's own stops, unless it was
        // asked for by name after); not to be had, the browser's own stands in where there is one.
        let speechWas = speech.phase
        let toldHeld = false
        const onSpeechChange = () => {
          const phase = speech.phase
          const edge = phase !== speechWas
          speechWas = phase
          if (edge && phase === 'ready' && browserLive()) r.stop()
          hearing()
          if (edge && (phase === 'absent' || phase === 'failed' || phase === 'waiting') && mic.open && words() && !browserLive()) void r.listen()
          // Held back by the connection: said once, with the way to get it (a phone has no tooltip to read it from).
          if (edge && speech.held && !toldHeld) {
            toldHeld = true
            e.toast('Voice', `Understanding what you say needs a ${speechSize()} speech pack, and ${speech.state.detail}. Mute and unmute the microphone to get it now.`)
          }
        }
        speech.addEventListener('change', onSpeechChange)
        // The sound check's report says who reads speech: the browser's own recogniser, where it runs, is the phone's.
        soundEars.current = () => `the page's own recogniser ${speech.phase}${speech.held ? ' (held back by the connection)' : ''} · the browser's ${r.mic.state}${r.mic.detail ? ` (${r.mic.detail})` : ''} · sentences go to ${mic.hearing ? "the page's own" : browserLive() ? "the browser's" : 'neither'}`
        // Speech starting is the moment to try again for a pack that could not be had a while ago (start() holds off by itself).
        const onMicSpeech = (ev: Event) => { if ((ev as CustomEvent<boolean>).detail && !speech.claims) void speech.start() }
        mic.addEventListener('speech', onMicSpeech)
        let heardId = 0
        // Sloane's own line coming back through the speakers is not the visitor's: nothing heard while she speaks, or
        // within heard.ts HEARD_QUIET_MS of her last line, reaches her.
        let quietAt = Number.NEGATIVE_INFINITY
        // A line the visitor cut (a barge-in: the detector hears speech as she stops) leaves no quiet tail: what follows
        // is theirs, the words they cut her off to say.
        const unquiet = speaker.onSpeaking((on) => { if (!on && !mic.speech) quietAt = performance.now() })
        // A sentence from the microphone, for the page's own recogniser: judged against Sloane's voice now, as it ends
        // (reading it takes a moment, and she may have begun a line by then), so what is read is vouched for.
        const onUtterance = (ev: Event) => {
          const u = (ev as CustomEvent<MicUtterance>).detail
          if (!heardNow(speaker.speaking, performance.now(), quietAt)) return
          speech.read(u.samples, u.cut)
        }
        mic.addEventListener('utterance', onUtterance)
        let vouched = false
        const onHeard = (ev: Event) => {
          const t = (ev as CustomEvent<{ transcript: string }>).detail.transcript
          if (!vouched && !heardNow(speaker.speaking, performance.now(), quietAt)) return
          if (parseRequest(t) === null && !talk?.hear(t)) setHeard({ id: ++heardId, text: t })
        }
        r.addEventListener('heard', onHeard)
        // What the page's own recogniser read goes the way the browser's does: the recruiter's if it asks for a skill,
        // else Sloane's; and the pill shows it for a moment, so the visitor sees they were understood.
        const onSpeechHeard = (ev: Event) => {
          const h = (ev as CustomEvent<Heard>).detail
          said.text = h.text
          said.at = performance.now()
          said.n++
          vouched = true
          try { void r.hear(h.text) } finally { vouched = false }
        }
        speech.addEventListener('heard', onSpeechHeard)
        unlisten = () => {
          mic.removeEventListener('change', onMicChange)
          mic.removeEventListener('speech', onMicSpeech)
          mic.removeEventListener('utterance', onUtterance)
          speech.removeEventListener('change', onSpeechChange)
          speech.removeEventListener('heard', onSpeechHeard)
          mic.hear(false)
          speech.stop()
          r.removeEventListener('mic', onRecruiterMic)
          r.removeEventListener('heard', onHeard)
          unquiet()
          // The conversation goes with the city (a halt, or the city's end): closed, nobody followed, no more presses.
          talk?.dispose()
          talk = null
          e.onTalk = null
        }
        // The microphone opens as the city starts: on a first visit in a browser (the one line) or an app's first
        // launch (its own line, MIC_OPEN_IN_APPS), or as the visitor left it (on, not muted).
        if (mic.opensAtBoot()) { unasked = true; void mic.listen() }
        // The operator's progression (progress.ts, the page's one keeper). The city's own deeds earn into it: the engine
        // says which (a boarding, the clock, ghost and rain keys), someone recruited arriving, a spoken request understood.
        // One listener cues every success, the console's and the city's alike: the chime and the tap (checkCue) at once,
        // and the HUD's chip from the loop. A reroll that climbs to a success is cued as any success is; one that stayed
        // a success paid nothing and is not cued again (worthCue).
        e.onDeed = (skill) => { pageProgress().earn(skill) }
        uncheck = pageProgress().subscribe((c) => {
          if (worthCue(c)) {
            cue = cueOf(c, performance.now())
            e.checkCue(c.degree, SKILL_TITLE[c.skill])
          }
        })
        unearn = earnFromRecruiter(pageProgress(), r)
        // The opt-in network client (10_Network/netClient.ts): built over the page's own socket constructor, never
        // connected at boot, handed to the engine through its NetHost seam (the engine draws the room's poses as
        // ghosts and feeds the client player 1's input) and to the console through the bridge. The room's chat and
        // pings reach the engine's captions only after the core's 14A screen is applied once more here: the host is
        // not trusted either.
        const net = createNetClient({
          onChat: (m) => {
            const name = admissibleName(m.name), text = admissibleChat(m.text)
            if (name !== null && text !== null) e.netChat(m.from, name, text)
          },
          onPing: (m) => e.netPing(m.from, m.kind, m.x, m.y, m.z),
        })
        e.setNet(net)
        // The site's model's job and its own start, stopped by a halt as by the city's end (set once they exist, below).
        let stopSite = noop
        e.onHalt = (reason) => {
          // A graphics reset takes the model in this page off the GPU for good (inPage.ts noteGpuReset), before it is
          // shut down with the rest of the city.
          if (haltClass(reason) === 'gpu-reset') inPage.noteGpuReset()
          stopSite()
          void inPage.dispose()
          unfollow?.()
          uncheck?.()
          unearn?.()
          unlisten?.()
          tasks.dispose()
          r.dispose()
          mic.close()
          setLocked(reason)
          // A graphics reset in the background restarts once the player is back (once per two minutes at most).
          if (haltClass(reason) === 'gpu-reset') unwatch = reloadWhenVisible(document.hidden)
        }
        // The model file kept in this page, picked or dropped: kept (copied into the page's storage, its progress on
        // the HUD's activity line), then chosen, with the inpage provider answering from now on; a desktop loads it at
        // once so the first ask does not wait, a phone only when asked. One file is copied at a time; files kept earlier
        // stay kept until forgotten. Where this page cannot run the model, inPage.keep refuses before anything is copied
        // or chosen, so the provider is left as it was.
        let keeping = false
        let hinted = false
        // Set while the site's model is got (below, by Sloane's card or by the page itself), from its start to its
        // hand-off to keepWith: a pick, a drop or the console is refused until then (it says to wait or stop it), so
        // neither keep throws the other's file away or unchooses it.
        let fetching = false
        // `provider` false: the page got the file by itself, so the provider is left as the visitor had it (auto by
        // default, where a model server on this machine still answers first); the mind has chosen the file all the same.
        const keepPicked = (files: readonly File[], onCopy?: (done: number, total: number) => void, provider = true): Promise<string> =>
          keepWith((progress) => inPage.keep(files, progress), onCopy, provider)
        // The keep itself (`keep`: a picked file's copy, or the site's model's commit from its part) with everything
        // around it: one at a time, the HUD's line, the provider chosen, the hint, the desktop's warm load, the line.
        const keepWith = async (keep: (progress: (done: number, total: number) => void) => Promise<KeptModel>, onCopy?: (done: number, total: number) => void, provider = true): Promise<string> => {
          if (keeping) throw new Error('a model file is being kept in this page already: wait for it to finish')
          if (fetching) throw new Error(`${source.coming}: wait for it to finish, or stop it on Sloane's card`)
          keeping = true
          keepLine = 'keeping the model file in this page'
          let kept: KeptModel
          try {
            kept = await keep((done, total) => {
              keepLine = `keeping the model file in this page ${total > 0 ? Math.min(100, Math.max(0, Math.floor((done / total) * 100))) : 0}%`
              onCopy?.(done, total)
            })
          } finally {
            keeping = false
            keepLine = null
          }
          // Chosen by the keep. Where the page kept it by itself with an answer or load under way, the model in use
          // stays until that has ended (inPage.ts adopt with idle, pending): the router is not told to choose it (the
          // mind has it chosen already; telling the router would unload that model now and stop the answer).
          const now = inPage.pending() !== kept.name
          if (provider || (now && local.settings().provider === 'inpage')) {
            local.setProvider('inpage')
            local.setModel(kept.name)
          }
          // A served page that is not cross-origin isolated but has the service worker gets isolation (the worker adds
          // the headers) by reloading once, and with it more than one thread for the model: said once a visit.
          if (!hinted && /^https?:$/.test(window.location.protocol) && window.crossOriginIsolated !== true && navigator.serviceWorker?.controller) {
            hinted = true
            e.toast(MODEL_FILE, 'reload once to let the model use more than one thread')
          }
          const warm = !e.profile.mobile && !e.profile.lite
          const load = (): void => {
            void inPage.load().then(
              (line) => e.toast(MODEL_FILE, line),
              (err: unknown) => e.toast(MODEL_FILE, plain(err)),
            )
          }
          if (warm && now) load()
          else if (warm) void inPage.chooseWhenIdle(kept.name).then((chosen) => { if (chosen) load() })
          const answers = provider || local.settings().provider === 'inpage'
            ? `the inpage provider answers with it ${now ? 'now' : ONCE_IDLE}`
            : `it answers whenever no model server on this machine does${now ? '' : `, ${ONCE_IDLE}`}`
          const loads = warm ? (now ? ', and it is loading' : ', and it loads then') : ''
          const size = `${sizeText(kept.bytes)}${kept.durable ? '' : ', for this visit only'}`
          return `${kept.name} is kept in this page (${size}): ${answers}${loads}`
        }
        /** A pick from the Menu or a drop: what was kept, or why not, as a toast (the console prints its own). */
        const keepAndSay = (chosen: Promise<File[] | null>): void => {
          void chosen.then((files) => (files ? keepPicked(files) : null)).then((line) => { if (line) e.toast(MODEL_FILE, line) }, (err: unknown) => e.toast(MODEL_FILE, plain(err)))
        }
        const input = fileRef.current
        const picker = input ? filePicker(input, (files) => keepAndSay(Promise.resolve(files))) : null
        // The picker opens at once, inside the tap or the Enter keydown that asked: nothing is awaited before it. Where
        // this page cannot run the model it does not open at all, and the reason is the answer (inPage.keep refuses too).
        const pickFiles = (): Promise<File[] | null> => {
          const cannot = PAGE_MODEL_REFUSAL()
          if (cannot !== null) return Promise.reject(new Error(cannot))
          return picker ? picker.open() : Promise.reject(new Error('this page has no file picker'))
        }
        modelFileRef.current = () => keepAndSay(pickFiles())
        // The model this site serves beside the page (09_Cognition/siteModel.ts), or in the Windows app the one its
        // installer put beside the app (ModelSource above): got by the page itself once the city is on screen where
        // siteAuto.ts says so (below), or on the visitor's tap on Sloane's card when no model answers. The
        // manifest (the app: the shell's word that the file is there) is asked once a visit, when either first needs it, and the model is fetched only after the device's
        // limits (inPagePlan.ts fits) and the storage's room (modelStore.ts roomRefusal) have said yes, so nothing is
        // downloaded that could not be kept or run here. It arrives checked against the pin this page was built with, and
        // is then kept as a picked file is (keepWith: the copy, the model chosen, the desktop's warm load), except
        // that the page's own keep lets an answer or load under way end first (inPage.ts chooseWhenIdle). One job
        // gets it at a time (siteJob.ts), whoever started it: the card and its chip show its progress and its Stop.
        // The city's end stops a download in flight.
        const siteEnd = new AbortController()
        const pin = source.pin
        // What this source served or carried before its pin moved (siteModel.ts RETIRED): a kept file of that name and
        // size is the page's former copy, not the visitor's own, and it is forgotten once the new one is kept and has
        // loaded on this device (loadedMark above, noted by the in-page mind's load of it).
        const retired = RETIRED[source.from]
        let offered: Promise<SiteModelOffer | null> | null = null
        // What the page knows of the site's model for the brain readout (below), as it last read or heard it: whether
        // the source offers it (null: not asked yet), whether it is kept in this page, the former model kept there (its
        // file's name, or null), and the line the page's own start ended with. Each is noted where the page reads it
        // anyway; the readout itself reads nothing but these.
        let siteOffered: boolean | null = null
        let siteKept = false
        let siteFormer: string | null = null
        let siteDecided: string | null = null
        // Whether the pin has loaded on this device, as last read or noted, and the models kept as last listed
        // (Sloane's card reads whether the former model is the one chosen or in use from it: siteHost former).
        let siteLoaded = loadedMark.has()
        let siteList: readonly KeptName[] = []
        const noteFormer = (kept: readonly KeptName[]): void => {
          siteList = kept
          siteFormer = formerKept(kept, retired)?.name ?? null
        }
        // A copy kept for this visit only (the storage refused it) is as good as a lasting one until the page closes.
        const keptSite = async (): Promise<KeptModel | null> => {
          const list = await PAGE_MODELS().list()
          const had = list.find((m) => m.name === pin.file && m.bytes === pin.bytes) ?? null
          siteKept = had !== null
          noteFormer(list)
          brainHeard()
          return had
        }
        // The former model's forget, once the new one is kept and has loaded here (siteAuto.ts keepReplacing), at the
        // pin's load (onPageLoaded below) or at a later visit's start (tidyFormer): by name through the in-page mind,
        // and only where every kept file of that name is the former pin's size, it is neither the file chosen now
        // nor the one this tab's in-page model holds, and no other tab of this build has it chosen or loaded as its
        // Web Locks tell (forgetFormer). Each list is noted for the brain readout as well.
        const formerHost: FormerHost = {
          kept: async () => {
            const list = await PAGE_MODELS().list()
            noteFormer(list)
            brainHeard()
            return list
          },
          chosen: () => inPage.settings().model,
          using: () => inPage.inUse(),
          loaded: () => (siteLoaded = loadedMark.has()),
          inUse: (name) => inPage.othersUse(name),
          forget: (name) => inPage.forget(name),
        }
        // The pin's load in this page (noted in loadedMark already): the former model, kept until a model that runs
        // here replaced it, is forgotten now where the rules allow (said in a toast).
        onPageLoaded = () => {
          siteLoaded = true
          brainHeard()
          void tidyFormer(formerHost, pin, retired).then((line) => { if (line) e.toast(MODEL_FILE, line) })
        }
        /** Why this device cannot run the model at all (its limits: inPagePlan.ts fits), or null; asks nothing. */
        const siteUnfit = (): string | null => {
          const env: PlanEnv = { ...device(), gpuMode: 'auto', gpuFailed: false }
          const fit = fits([{ name: pin.file, bytes: pin.bytes }], env, placement(env))
          return fit.ok ? null : fit.reason
        }
        /**
         * Why this device or its storage cannot take the model now, or null (the same checks a tap meets). A part to
         * pick up counts only what is still to come: its bytes are in the storage's use already.
         */
        const siteRefusal = async (): Promise<string | null> => {
          const unfit = siteUnfit()
          if (unfit !== null) return unfit
          const room = await PAGE_MODELS().usage()
          if (!room) return null
          const part = await PAGE_MODELS().part(pin)
          return part ? roomRefusal(pin.bytes - part.at, room, true) : roomRefusal(pin.bytes, room)
        }
        // The record is about this source's pin: one written under the pin it served before holds nothing back.
        const autoRecord = createAutoRecord(autoStore(), autoLocks(), pin)
        /** What the page's own start decides by (siteAuto.ts AutoFacts), read now, with no request. */
        const siteFacts = async (): Promise<AutoFacts> => {
          // Null: the list could not be read, so no kept file is known to be the site's former model.
          const listed = await PAGE_MODELS().list().catch(() => null)
          const kept = listed ?? []
          const chosen = inPage.settings().model
          const caps = PAGE_RUNTIME().caps()
          // As read now, for the brain readout too.
          siteKept = kept.some((m) => m.name === pin.file && m.bytes === pin.bytes)
          noteFormer(kept)
          brainHeard()
          return {
            cannot: PAGE_MODEL_REFUSAL(),
            provider: local.settings().provider ?? 'auto',
            // The site's former model, kept by that name and size, is not the visitor's own (siteAuto.ts ownModel).
            own: ownModel(chosen, kept, pin, listed !== null ? retired : []),
            busy: keeping ? 'a model file is being kept in this page just now' : fetching ? `${source.coming} already` : null,
            kept: kept.some((m) => m.name === pin.file && m.bytes === pin.bytes),
            // The storage must answer, not only exist: a browser that blocks the site's data has the call and refuses it.
            lasting: caps.opfs && (await navigator.storage.getDirectory().then(() => true, () => false)),
            remembers: autoRecord.remembers(),
            // The app's copy never leaves the machine, so what the connection costs has no say in it.
            link: source.online ? readLink(navigator) : null,
          }
        }
        /**
         * Why the page's own download is not wanted now (the visitor chose a provider or a model of their own since),
         * by the models `kept` as listed when it arrived: the site's former model chosen is not their own (ownChoice).
         * Null (the list could not be read): any chosen file but the pin's counts as theirs, as before.
         */
        const autoChoice = (kept: readonly KeptName[] | null): string | null => {
          const provider = local.settings().provider ?? 'auto'
          if (provider !== 'auto' && provider !== 'inpage') return `the ${provider} provider is chosen`
          const chosen = ownChoice(inPage.settings().model, kept ?? [], pin, kept !== null ? retired : [])
          return chosen !== null ? `a model file of your own (${chosen}) is chosen` : null
        }
        const siteJob = createSiteJob(async (how, onProgress, signal) => {
          const cannot = PAGE_MODEL_REFUSAL()
          if (cannot !== null) throw new Error(cannot)
          if (keeping || fetching) throw new Error('a model file is being kept in this page already: wait for it to finish')
          // A tap holds the page's lock while it is free (the page's own try holds it already), so another tab's page
          // does not start a second download beside this one.
          const release = how === 'tap' ? await autoRecord.claim() : noop
          try {
            return await siteWork(how, onProgress, signal)
          } finally {
            release()
          }
        })
        // The brain readout (09_Cognition/brainReadout.ts): which brain Sloane is using and how the site's model stands,
        // read from memory (the router, the app's model as last heard, this job, the facts noted above), never asking
        // anything; bound for the page's readers (the first walk, the console's ask, ?debug's __SIM__.brain) until this
        // city ends.
        const brain = createBrainReadout({
          router: local,
          native: appMind,
          page: inPage,
          site: {
            facts: (): SiteFacts => ({
              from: source.from, file: pin.file, title: pin.title, bytes: pin.bytes,
              served: source.served(), refusal: PAGE_MODEL_REFUSAL(), offered: siteOffered,
              kept: siteKept || inPage.settings().model === pin.file, decided: siteDecided, former: siteFormer,
              loaded: siteLoaded,
              asking: modelAskRef.current?.line() != null,
            }),
            job: siteJob,
          },
        })
        const unbindBrain = bindBrain(brain)
        brainHeard = () => brain.refresh()
        /**
         * The job's work (siteJob above): the checks, then the download, straight into a part in the page's storage
         * where a worker can write it (modelStore.ts openPart: picked up where an earlier one stopped, with Range and
         * If-Range, siteModel.ts downloadSiteModel) and then kept from there (commitPart, through keepWith); where it
         * cannot (no synchronous handle in a worker, no storage the page may write), downloaded whole and kept
         * through keepWith as a picked file is (inPage.keep), with idle for the page's own (as the commit is). A
         * Stop, the connection turning costly or the city's end leaves the part to be picked up; what is not the
         * pinned model is deleted.
         */
        const siteWork = async (how: SiteJobHow, onProgress: (p: SiteModelProgress) => void, signal: AbortSignal): Promise<string> => {
          if (keeping || fetching) throw new Error('a model file is being kept in this page already: wait for it to finish')
          // Busy from here, before the first wait, so a second tap, a pick or a drop cannot start beside it.
          fetching = true
          let file: File | null = null
          let part: PartSession | null = null
          let listed: readonly KeptName[] | null = null
          let shown = -1
          let shownPct = -1
          const told = (done: number, total: number): void => {
            // Told once a megabyte or a percent, not once a piece: the card and the HUD redraw for what a person can
            // see change (a percent, for a model of a few megabytes).
            const mb = Math.floor(done / 1024 ** 2)
            const pct = Math.floor((done / Math.max(1, total)) * 100)
            if (mb === shown && pct === shownPct && done < total) return
            shown = mb
            shownPct = pct
            keepLine = source.line(pct)
            onProgress({ step: 'download', done, total })
          }
          try {
            const had = await keptSite().catch(() => null)
            if (had) {
              // The provider's own list is read first, so a copy another tab kept since this page last looked is
              // known to it, and choosing it cannot fail halfway with the provider already switched.
              await inPage.installed().catch(() => [])
              local.setProvider('inpage')
              // A tap chooses it at once, as a pick does: a model in use that is not it is unloaded, and an answer it
              // is giving stops (the visitor asked for this one). The page's own start chooses it too, but leaves a
              // model in use that is not it until the answer or load already in flight has ended (inPage.ts
              // chooseWhenIdle), so nothing the visitor did not ask for stops one.
              if (how === 'tap') local.setModel(had.name)
              else void inPage.chooseWhenIdle(had.name)
              const when = inPage.pending() === had.name ? ONCE_IDLE : 'now'
              // Kept already: the site's former model, if it is still kept beside it, goes now where the rules allow
              // (keepReplacing).
              const line = `${had.name} is kept in this page already: the inpage provider answers with it ${when}`
              return await keepReplacing(async () => line, formerHost, pin, retired)
            }
            const refused = await siteRefusal()
            if (refused !== null) throw new Error(refused)
            keepLine = source.line(0)
            const stop = AbortSignal.any([signal, siteEnd.signal])
            part = await PAGE_MODELS().openPart(pin)
            if (part !== null) await downloadSiteModel(source.fetch, pin, part, told, stop, source.from)
            else file = await fetchSiteModel(source.fetch, pin, told, stop, source.from)
            // The models kept now, for the page's own download's choice check below (null: not read, so a former
            // model's name chosen counts as the visitor's own there).
            listed = how === 'auto' ? await PAGE_MODELS().list().catch(() => null) : null
            // A Stop, or the city's end, that came as the last bytes did: nothing is kept or chosen (a whole part
            // waits: the next try reads it back and hashes it again, and keeps it with nothing more asked).
            signal.throwIfAborted()
            siteEnd.signal.throwIfAborted()
          } catch (e) {
            part?.release()
            throw e
          } finally {
            fetching = false
            keepLine = null
          }
          // The page's own download is not kept over a choice the visitor made while it came (a provider, a model of
          // their own): it ends stopped, not short, and the next visit decides again.
          const other = how === 'auto' ? autoChoice(listed) : null
          if (other !== null) {
            part?.release()
            throw new SiteJobHeld('choice', other)
          }
          // Handed to the keep from here, in the same turn as the checks above, so no Stop lands between them: the
          // card drops its Stop now (step 'keep'), not at the copy's first progress after the header check.
          onProgress({ step: 'keep', done: 0, total: pin.bytes })
          const keeps = (done: number, total: number): void => onProgress({ step: 'keep', done, total })
          // The page's own download chooses the file at once but leaves the model in use until the answer or load
          // already in flight has ended (inPage.ts adopt with idle), so an answer the former model is giving runs to
          // its end; a tap's keep unloads it at once, as a pick does (an answer under way then stops: the visitor
          // asked for this).
          const idle = how === 'auto'
          const commit = (progress: (done: number, total: number) => void): Promise<KeptModel> =>
            inPage.adopt(() => PAGE_MODELS().commitPart(part as PartSession, pin, progress), { idle })
          const kept = part !== null
            ? keepWith(commit, keeps, how === 'tap').finally(() => part?.release())
            : keepWith((progress) => inPage.keep([file as File], progress, { idle }), keeps, how === 'tap')
          // Only once it is kept is the site's former model forgotten, and only once the pin has loaded here
          // (siteAuto.ts keepReplacing): a download that failed or was stopped never reaches here, so the former copy
          // stays kept, and chosen where it was.
          return keepReplacing(() => kept.then((line) => {
            // Kept, as the brain readout knows before the job says done (a forget reads it again: modelBridge below).
            siteKept = true
            return line
          }), formerHost, pin, retired)
        }
        const siteHost = Object.freeze<SiteModelHost>({
          offer: async (): Promise<SiteModelLine | null> => {
            if (PAGE_MODEL_REFUSAL() !== null || !source.served()) return null
            // Asked once a visit, unless the source could not say just now (webSource.offer).
            offered ??= source.offer(siteEnd.signal).catch(() => { offered = null; return null })
            const offer = await offered
            // Heard for the brain readout, unless the source could not say just now (asked again then).
            if (offered !== null && siteOffered !== (offer !== null)) {
              siteOffered = offer !== null
              brainHeard()
            }
            if (!offer) return null
            return { title: pin.title, size: sizeText(offer.bytes), kept: (await keptSite().catch(() => null)) !== null }
          },
          job: siteJob,
          from: source.from,
          // The former model's plain name while it is the in-page model chosen or in use (siteAuto.ts formerInUse, by
          // the models as last listed): Sloane's card then offers the current pin under her reply (siteOffer.ts), so
          // the button a held start points to is there while the former model answers. Not where this device cannot
          // run the current pin at all: a tap could only fail, and the start says that reason, not the button.
          former: () => {
            if (siteUnfit() !== null) return null
            return formerInUse(inPage.settings().model, inPage.inUse(), siteList, retired)?.title ?? null
          },
        })
        // The page gets the site's model by itself, once a city, when the city is first on screen (GuiShell's effect
        // below calls it once the veil is gone): siteAuto.ts createSiteAuto runs it (the browser can run and keep it,
        // nothing else was chosen or kept, the connection does not say the data costs, the visitor has not stopped it,
        // it has not kept failing, then the same manifest, device and room checks a tap meets, then the one job, under a
        // Web Lock so one tab gets it, with the facts read again once the lock is held). A page in the background waits
        // until it is seen; a halted city starts nothing. The connection turning costly mid-way (Wi-Fi to mobile data,
        // data saver on) stops it, to be tried again next visit; the visitor's Stop is remembered. It says what it kept
        // in a toast, why it ended short in another (the card says it too in a conversation), and when it waits for a
        // better connection.
        const connection = (): EventTarget | undefined => (navigator as { connection?: EventTarget }).connection
        // The web copy asks once before its first download by itself (modelConsent.ts): the visitor's yes, kept
        // between visits and covering later pins until their own Stop of any download of it (withdrawOnStop), and the
        // line while it waits (ModelAskBar.tsx, and the pad's menu). The app's and the launcher's copies never leave
        // the machine, and ask nothing. Another tab's yes answers the line here too, as a Get it. The line goes away
        // unanswered once a download starts from Sloane's card, once another tab writes a record (its Not now, a
        // Stop, a clear), once the city ends, and once the start finds it moot (another tab began getting the model,
        // the connection turned costly); the start then reads what changed.
        const askWords = askLine(pin.title, sizeText(pin.bytes))
        const consent = source.from === 'site' ? createConsent(autoStore(), askWords) : null
        const unStop = consent ? withdrawOnStop(siteJob, consent) : noop
        const siteAsk = createAsk(askWords)
        modelAskRef.current = siteAsk
        const unAsk = siteAsk.subscribe(() => {
          setModelAsk(siteAsk.line())
          brainHeard()
        })
        const unAskJob = siteJob.subscribe(() => { if (siteJob.state()?.phase === 'running') siteAsk.dismiss() })
        const onAskStorage = (ev: StorageEvent): void => {
          if (ev.key === CONSENT_KEY && consent?.given()) siteAsk.answer(true)
          else if (ev.key === AUTO_KEY || ev.key === null) siteAsk.dismiss()
        }
        window.addEventListener('storage', onAskStorage)
        siteEnd.signal.addEventListener('abort', () => siteAsk.dismiss(), { once: true })
        const siteAuto = createSiteAuto({
          seen: () => (document.hidden ? new Promise<void>((resolve) => {
            const done = (): void => {
              document.removeEventListener('visibilitychange', seen)
              siteEnd.signal.removeEventListener('abort', done)
              resolve()
            }
            const seen = (): void => { if (!document.hidden) done() }
            document.addEventListener('visibilitychange', seen)
            siteEnd.signal.addEventListener('abort', done, { once: true })
          }) : Promise.resolve()),
          ended: () => (siteEnd.signal.aborted ? 'the city ended' : lockedRef.current !== null ? 'the city halted' : null),
          served: source.served,
          facts: siteFacts,
          offer: () => siteHost.offer(),
          refusal: siteRefusal,
          link: () => (source.online ? readLink(navigator) : null),
          onLink: (changed) => {
            const l = source.online ? connection() : undefined
            l?.addEventListener?.('change', changed)
            return () => l?.removeEventListener?.('change', changed)
          },
          offline: () => source.online && navigator.onLine === false,
          record: autoRecord,
          job: siteJob,
          say: (line) => e.toast(MODEL_FILE, line),
          now: Date.now,
          // The web copy's one question first, and the yes it keeps (above); the start takes it away once it is moot.
          ...(consent && {
            consent,
            ask: (moot: AbortSignal) => {
              moot.addEventListener('abort', () => siteAsk.dismiss(), { once: true })
              return siteAsk.open()
            },
          }),
          // A former model an earlier visit left beside the kept pin (the pin had not loaded here yet, this tab or
          // another had it in use, or the page closed between the keep and its forget).
          tidy: () => tidyFormer(formerHost, pin, retired),
        }, pin, 'Sloane', source.from)
        siteAutoRef.current = siteAuto
        // The line it ends with (GuiShell's effect below hears it) is the brain readout's too: the first one, since a
        // second call only says it has looked.
        siteLineRef.current = (why) => {
          siteDecided ??= why
          brain.refresh()
        }
        stopSite = () => {
          siteJob.stop('page')
          siteEnd.abort()
        }
        setSiteModel(siteHost)
        // A .gguf (or every part of a split one) dropped on the city is kept as a pick is, on a desktop (a phone has
        // nothing to drag). Any file dropped is the page's, so the browser never leaves the city to open it.
        const main = mainRef.current
        const onDragOver = (ev: DragEvent): void => {
          if (!ev.dataTransfer?.types.includes('Files')) return
          ev.preventDefault()
          ev.dataTransfer.dropEffect = 'copy'
        }
        const onDrop = (ev: DragEvent): void => {
          const files = Array.from(ev.dataTransfer?.files ?? [])
          if (!files.length) return
          ev.preventDefault()
          const models = files.filter((f) => /\.gguf$/i.test(f.name))
          if (models.length) keepAndSay(Promise.resolve(models))
          else e.toast(MODEL_FILE, 'only a .gguf model file (or every part of a split one) can be dropped on the city')
        }
        if (main && !e.profile.mobile) {
          main.addEventListener('dragover', onDragOver)
          main.addEventListener('drop', onDrop)
        }
        // The page in the background: a phone unloads the model after a minute there (inPage.ts background); the page
        // back in view keeps it. A page that unloads (a reload, a closed tab, the city's own restart) did not die in a
        // load it was running, so it takes that load's crash mark with it (inPage.ts leave): only a page the system
        // kills, which runs no pagehide, leaves one.
        const onVisibility = (): void => { if (document.hidden) inPage.background(); else inPage.foreground() }
        // The same for the site's model: a page that unloads while it is got did not die in the copy (siteAuto.ts).
        const onPageHide = (): void => { inPage.leave(); inPage.background(); autoRecord.leave() }
        document.addEventListener('visibilitychange', onVisibility)
        window.addEventListener('pagehide', onPageHide)
        unModel = () => {
          modelFileRef.current = null
          siteAutoRef.current = null
          siteJob.stop('page')
          siteEnd.abort()
          siteAsk.dismiss()
          unAsk()
          unAskJob()
          unStop()
          window.removeEventListener('storage', onAskStorage)
          modelAskRef.current = null
          setModelAsk(null)
          siteLineRef.current = noop
          clearTimeout(checkTimer)
          offCheck()
          unbindBrain()
          brain.dispose()
          picker?.dispose()
          main?.removeEventListener('dragover', onDragOver)
          main?.removeEventListener('drop', onDrop)
          document.removeEventListener('visibilitychange', onVisibility)
          window.removeEventListener('pagehide', onPageHide)
        }
        // The console's `ask file` and `ask gpu` (terminal/bridge.ts ModelBridge).
        const modelBridge: ModelBridge = Object.freeze({
          pick: () => pickFiles().then((files) => (files ? keepPicked(files) : 'no model file was chosen')),
          // The brain readout hears a forget at once, and again once whether the site's model is still kept is read.
          forget: (name?: string) => inPage.forget(name).finally(() => {
            brainHeard()
            void keptSite().catch(() => null)
          }),
          load: () => inPage.load(),
          unload: () => inPage.unload(),
          gpu: (mode: GpuMode) => gpuLine(inPage.setGpu(mode)),
          log: () => inPage.log(),
        })
        if (termOpenRef.current || lookOpenRef.current || storeOpenRef.current !== null || homeOpenRef.current !== null) e.input.suspend(true)
        // E, B or the HUD's chip inside a storefront opens its card (the chip calls openStore itself), and inside a home
        // its doorstep card (the chip calls openHome itself).
        e.onBrowse = openStore
        e.onHome = openHome
        // The pad's menu button opens or closes its menu; its select button asks for the on-screen keys
        // (04_Connect_Hardware/ScreenKeys.tsx), on the field that has the caret, else the console's prompt.
        e.onPadUi = (ui) => {
          if (ui & PAD_UI.menu) setPadMenu((o) => !o)
          if (ui & PAD_UI.keys) summonKeys()
        }
        setEngine(e)
        const engineBridge = e.terminalBridge(gate, mind, voice, memory.diary(), voiceOf, pageStore(ELITE_KEY))
        // The team runner over what the page already has: the bridge's one reader of the city's columns, the air gap's
        // vouch, the realm's standing, this map's workplaces, and the recruiter for the bodies (the same asks `recruit`
        // makes). A lane the gate isolates toasts, console open or closed.
        const host = e.recruitHost()
        const team = new TeamRunner({
          tables: () => engineBridge.soa?.tables() ?? null,
          contained: () => airgapInstalled(globalThis),
          panic: () => e.panicReason,
          rooms: () => e.teamRooms,
          centre: () => e.teamCentre,
          operator: () => host.operator(),
          recruits: () => r.recruits,
          recruit: (skill) => r.recruit(skill),
          rally: (agent, x, z) => r.rally(agent, x, z),
          log: (line) => { console.error(line); e.toast('Lane isolated', line) },
        })
        crew = team
        const lanes = team.console()
        // Sloane's own words for a brief: the router's order (the local servers, then the model in this page), the
        // planner's sentence on any failure; never with the provider the player set to scripted, asked at every sentence
        // (the console's `ask provider` changes it while the city runs). Never while the model file this page would answer
        // with is still to be loaded either: the rewording's deadline would stop that load with its answer (inPage.ts:
        // an answer's stop ends its load), so the planner's sentence stands until the model is in. Under auto the file
        // answers only when no server does: once a look has found a server the rewording asks again, and until a look has
        // said, one runs (it loads nothing) and the rewording waits for it. Nor while the model the app runs itself is
        // still to be loaded (nativeMind.ts cold): the rewording would be the answer that loads it, and a conversation
        // asked meanwhile would read as waiting for another answer for the whole load.
        let looking = false
        const pageCold = (): boolean => {
          const s = local.settings()
          // The app's model counts as cold until the app says it is loaded, or one answer has run.
          if (s.provider === 'native' || (s.provider === 'auto' && s.found === 'native')) return appMind.cold()
          if (s.provider === 'inpage') return inPage.cold(true)
          // Under auto, until a look has said, the model the app runs itself may be what answers: while it is cold the
          // look runs and the rewording waits for it, as for a file kept in this page.
          if (s.provider !== 'auto' || (!inPage.cold(false) && !(s.found === undefined && appMind.cold()))) return false
          if (s.found === undefined && !looking) {
            looking = true
            void local.installed().catch(() => []).finally(() => { looking = false })
          }
          return s.found === undefined || s.found === 'inpage'
        }
        setSloane(sloaneVoice(mind, SLOANE_REWORD_MS, () => local.settings().provider !== 'scripted' && !pageCold()))
        // Sloane in conversation, in the same order: talk on the card gets the model's reply, with no deadline of its own
        // (the router's waits bound it, a load in this page among them); none with the scripted provider.
        setSloaneTalk(sloaneChat(mind, () => local.settings().provider !== 'scripted'))
        // Whether a passer-by's reply may ask the model at all (onboarding/voice.ts personChat): a model server on this
        // machine answers people on any device; the model in this page or the app's only once warm (never the answer that
        // loads it), and only on a desktop with a discrete GPU, so a passer-by never holds a phone's or a laptop's tier down;
        // the operator's cloud key is never spent on them. Otherwise the person's scripted lines answer at once. This is
        // the early gate only: the router itself never hands a passer-by's request to the claude provider (personChat
        // keeps it on this device, router.ts RouterRequest), even when no look has run yet or the server found stops.
        const peopleThink = (): boolean => {
          const s = local.settings()
          if (s.provider === 'scripted' || s.provider === 'claude' || s.found === 'claude' || pageCold()) return false
          const shared = s.provider === 'inpage' || s.provider === 'native' || (s.provider === 'auto' && (s.found === undefined || s.found === 'inpage' || s.found === 'native'))
          return !shared || (e.profile.gpuClass === 'discrete' && !e.profile.mobile && !e.profile.lite)
        }
        // The person near the player (talk.ts): who is offered and when a conversation opens or closes, over the engine's
        // narrow host. Replies ask the raw router (never the mind above, so no unscreened tail reaches the HUD and no
        // reply counts as the visitor's prompt), each is said through Sloane's own speaker (one mouth: the microphone's
        // echo guard and barge-in cover people too), and a line typed to Sloane reaches her card as a heard one does.
        // It starts blocked: the page's own reasons (the blocked effect above) follow with the next render.
        const talker = new TalkController({
          host: e.talkHost(),
          chat: personChat(local, peopleThink),
          speaker,
          who: (row) => talkWho(row, roster.byAgent(row), r.recruits.find((v) => v.agent === row) ?? null, voiceOf(row)),
          // The staring setter: the person talked with looks the player in the eye, their head easing round on opening and
          // back on closing (engine.ts setTalkingTo, its one call site in the page).
          partner: (row) => e.setTalkingTo(row),
          onOpen: (on) => {
            talkingRef.current = on
            setTalking(on)
            if (on) noteRef.current('talk')
          },
          onSloane: (text) => setHeard({ id: ++heardId, text }),
          toast: (title, body) => e.toast(title, body),
          micOpen: () => mic.open,
        })
        talker.setBlocked(true)
        talk = talker
        // T, the pad's talk button (West, or the d-pad's up one-handed left) arrive through the engine as one press.
        e.onTalk = (how) => talk?.press(how)
        setTalkCtl(talker)
        const recognition = recognitionWords(mic.place)
        setBridge(Object.freeze({
          ...engineBridge,
          // The map this shell walks, for the console's `map` status line (the choice itself is remap's).
          brand: Object.freeze({ ...engineBridge.brand, map: plan.choice }),
          recruit: recruitBridge(r),
          agent: agentBridge(roster, { recruit: (skill) => recruitBridge(r).ask(skill), wear: (agent, look) => e.setLook(agent, look), skills: () => SKILLS }),
          concierge: conciergeBridge(speaker),
          mic: Object.freeze({
            status: () => [
              // In the place's words (microphone.ts recognitionWords): an app's are its system web view's.
              ...voiceStatus(mic, speaker.speaking, words()
                ? r.mic.state === 'listening' ? recognition.listening : recognition.available
                : recognition.none),
              `${speech.word()}${speech.ready ? ` · ${speech.counts.heard} sentence${speech.counts.heard === 1 ? '' : 's'} understood` : speech.claims || speech.phase === 'absent' || !speech.served ? '' : ' · mic on asks for it again'}`,
            ],
            // The visitor's own ask also asks again for the speech pack (past a data saver's wait or an earlier failure),
            // once the microphone is open: a blocked or missing device fetches nothing. An open still under way (the one
            // the city makes as it starts) becomes the visitor's ask too, so the pack is not held when it settles.
            on: (on: boolean) => {
              if (!on) { mic.mute(); return 'muted: the device is released' }
              unasked = false
              return mic.listen().then((st) => { if (micIsOpen(st.phase)) void speech.start(true); return `${st.phase}${st.detail ? ` · ${st.detail}` : ''}` })
            },
          }),
          access: accessBridge(() => accessRef.current, () => prefersRef.current, onAccess, () => engineRef.current?.visionBlocked() ?? null, () => glassMachineRef.current),
          lang: langBridge(),
          goal: (text: string) => goalPlan(text, { ...engineBridge, lanes }),
          lanes,
          // The operator's level, credits and skills (progress.ts): the page's one keeper, which the console earns into.
          progress: progressBridge(pageProgress()),
          memory: memoryBridge(memory, r),
          net: netBridge(e.net, pageStore(NET_TOKEN_KEY)),
          model: modelBridge,
          // The console lessons' finished marks (terminal/lessons.ts), kept like every other key.
          lessons: pageStore(LESSONS_KEY),
          // The first walk's exam, behind Crimson Noir Script's verify_ring0 / spawn_subagents / unlock_city: it reads
          // the kernel (the laws, the host's vouch for the air gap, the audit standing), sets its swarm to work through
          // the page's one team runner (lanes at the sixteen workplaces, from wherever the player stands; anyone within
          // earshot with a desk's skill asked over by the runner), and tells the walk; it has no write surface of its
          // own.
          exam: createExam({
            contained: () => airgapInstalled(globalThis),
            standing: () => lockedRef.current === null,
            laws: () => engineBridge.laws(),
            checks: () => GATE_CHECK_NAMES,
            swarm: (n, role) => {
              // One tick at once, so the count is of lanes still running after their first reading, not of lanes opened.
              const replaced = team.views().length
              const plan = swarmTeam(n, `spawn_subagents(${n}, "${role}")`)
              const d = team.dispatch(plan)
              team.tick()
              const running = team.views().filter((v) => v.state === 'ready').length
              return { running, opened: d.lanes, desks: plan.kinds.length, replaced, missing: d.missing }
            },
            nonce: crypto.getRandomValues(new Uint32Array(1))[0] ?? 1,
            stage: () => walkRef.current.stage,
            on: () => walk,
            note: (ev) => walkRef.current.note(ev),
          }),
          // The player's look: App's state is the one source (the wardrobe card and the console share it).
          look: lookBridge({
            worn: () => wornRef.current ?? lookFromSeed(seedRef.current),
            seed: () => seedRef.current,
            wear: wearLook,
            lookOf: (agent) => e.lookOf(agent),
            agents: e.recruitHost().agents,
            owns: (line) => keeper.owns(line.id),
          }),
          // The operator's car builds: App's state is the one source (the Garage card and the console share it).
          car: createCarConsole({
            atWheel: () => e.garageCar()?.kind ?? null,
            build: (kind) => garageRef.current[kind] ?? STOCK,
            keep: (kind, build) => keepBuildRef.current(kind, build),
            purse: keeper.purse,
          }),
        }))
        // The fallback without a microphone, in the browser's console: recruit("Rust").
        Object.assign(window, { recruit: (skill: string) => r.recruit(skill) })
        setAdapter(e.adapter)
        window.addEventListener('resize', onResize)
        if (options.debug) {
          Object.assign(window, {
            __SIM__: {
              snapshot: () => e.snapshot(),
              // The brain readout (09_Cognition/brainReadout.ts), as the walk reads it: read from memory, never a request.
              brain: () => readBrain(),
              onBrain: (listener: () => void) => subscribeBrain(listener),
              errors: () => e.errors,
              setHour: (h: number) => e.debugSetHour(h),
              teleport: (x: number, z: number, yaw = 0) => e.debugTeleport(x, z, yaw),
              interact: () => e.interact(),
              hold: (code: string, on: boolean) => e.input.hold(code, on),
              look: (yaw: number, pitch: number) => { e.input.yaw = yaw; e.input.pitch = pitch },
              // A ping where the head looks (the Q key's path), as plain data: what it met and where.
              ping: (kind: 'go' | 'look' | 'gather' | 'wait' = 'go') => e.pingAt(kind),
              // The wardrobe (03_Spawn_Agents/look.ts): dress an agent (0 is the player) in a look, or null for the hash's.
              wear: (agent: number, look: Look | null) => e.setLook(agent, look),
              lookOf: (agent = PLAYER_INDEX) => e.lookOf(agent),
              // The storefronts: where they stand, the E key's own path into a shop's card, and the one shopkeeper.
              shops: () => e.shops.map((s, index) => ({ index, kind: s.kind, name: s.name, door: s.door, fitting: s.fitting })),
              browse: () => e.browse(),
              shopkeeper: keeper,
              // The homes: where they stand (the arrival is Go home's spot on the sidewalk), and the E key's own path into a
              // home's doorstep card.
              homes: () => e.homes.map((h) => ({ home: h.home, kind: h.kind, name: h.name, address: h.address, side: h.side, door: h.door, arrival: h.arrival, cx: h.cx, cz: h.cz, sky: h.sky ? { y: h.sky.y } : null })),
              openHome: () => e.openHome(),
              // The network session (10_Network): join a room, leave it, or read it as plain data.
              net: e.net,
              // Headless browsers cannot take pointer lock; this hides the capture hint for screenshots.
              pretendLocked: () => { e.input.locked = true },
              // The first walk (09_Cognition/firstWalk.ts): the stage on the card (null when off or passed), and a report into it.
              walk: () => walkRef.current.stage,
              walkNote: (ev: WalkEvent) => walkRef.current.note(ev),
              // A stand-in partner (talk.ts preview) for the smoke run's layouts: offered, talked with, or let go.
              talk: (what?: 'near' | 'open' | null) => talk?.preview(what ?? null),
              // The physics realm as the harness sees it: the mirrored state, the command queue (dbg* accepted), the next state.
              sim: e.debugSim(),
              engine: e,
              // The sound check's card (SoundCheckCard.tsx), opened as ?soundcheck opens it, the chip that brings it back too.
              soundCheck: () => { setSoundAsked(true); setSoundCheck(true) },
            },
          })
        }
        raf = requestAnimationFrame(loop)
      },
      (err: unknown) => {
        // A crowd kernel took the GPU down as the worker built it (crowdKernelMemory.ts): the page starts again by itself,
        // once, with the lighter kernel in its address. Once: a start whose kernel came from the address never restarts
        // itself (KernelResetError.auto), whatever the browser's storage keeps, and a tab that restarted itself a moment
        // ago does not do so again (noteKernelRestart: a host that dropped the kernel from the address). Nor does a page
        // that already lost the GPU once in the last five minutes before this loss: the restart could be the browser's
        // third crash in its window, at which Chrome gives GPU graphics up, and after two in two minutes it would be
        // handed no GPU anyway (bootFailure.ts gpuPaused). It goes once the browser hands out a GPU again (gpuBack: a
        // new GPU process takes a moment), or after GPU_BACK_FOR_MS regardless. The veil stays up meanwhile; should the
        // browser not go, the card comes after all, and its Restart goes to the same address.
        const lighter = !cancelled && err instanceof KernelResetError && err.auto ? kernelRestartAddress(window.location.href, err.lighter) : null
        if (lighter && recentGpuLosses().length < 2 && noteKernelRestart({ mentored: mentoredRef.current, startHour: options.startHour, audio: options.audio })) {
          console.warn(`[crowd] ${err instanceof Error ? err.message : String(err)} Starting again with the lighter kernel.`)
          setStage(BOOT_STAGE.lighter)
          let card = 0
          let going = true
          unwatch = () => { going = false; window.clearTimeout(card) }
          const go = (): void => {
            if (!going) return
            going = false
            card = window.setTimeout(() => { if (!cancelled) setError({ cause: err }) }, KERNEL_RESTART_GRACE_MS)
            window.location.replace(lighter)
          }
          void Promise.race([gpuBack(navigator.gpu), new Promise((resolve) => window.setTimeout(resolve, GPU_BACK_FOR_MS + KERNEL_RESTART_GRACE_MS))]).then(go, go)
          return
        }
        setError({ cause: err })
        // The phone took the GPU back while the city loaded in the background: restart once the player is back.
        if (!cancelled && err instanceof WebGPUUnavailableError && err.code === 'gpu-reset' && err.background) unwatch = reloadWhenVisible(true)
      },
    ).catch((err: unknown) => {
      // The engine stood, and the wiring above threw before the first frame was asked for (something this browser
      // lacks, which no browser the checks run in does): without this the veil would stay up for good with nothing to
      // press. The card names what threw.
      console.error(err)
      if (!cancelled) setError({ cause: err })
    })
    return () => {
      cancelled = true
      cancelAnimationFrame(raf)
      unwatch()
      window.removeEventListener('resize', onResize)
      engineRef.current = null
      unlisten?.()
      mic.close()
      speaker.stop()
      link.source = null
      link.sound = () => true
      setEngine(null)
      setPadMenu(false)
      setBridge(null)
      setSloane(null)
      setSloaneTalk(null)
      setSiteModel(null)
      setAppModel(null)
      setTalkCtl(null)
      unfollow?.()
      uncheck?.()
      unearn?.()
      crew?.dispose()
      router?.dispose()
      recruiter?.dispose()
      unModel()
      void inPageMind?.dispose()
      if ((window as { recruit?: unknown }).recruit) delete (window as { recruit?: unknown }).recruit
      engine?.dispose()
    }
  }, [boot, wearLook, link, roster, speaker, walk, keeper, openStore, closeStore, openHome, closeHome, mic, onMic, onAccess, announcer])

  // The open home's name and street address as the engine knows them (the city's grid, or a region's own streets).
  const opened = homeOpen !== null ? engine?.homes.find((h) => h.home === deedOf(homeOpen)) : undefined
  const homeInfo = opened && homeOpen !== null ? { name: roomName(opened.name, homeOpen), address: opened.address } : undefined

  // The boot's failure first; else a halt that is not an audit. Words for this device (bootFailure.ts).
  const env = useMemo(() => pageEnv(), [])
  const failure = error !== null ? classify(error.cause, env) : locked !== null && haltClass(locked) !== 'audit' ? explainHalt(locked, env) : null

  // The one-key actions for a pad's menu and a phone's touch Menu alike (TouchControls.tsx menuItems).
  const menuHost: TouchMenuHost | null = engine && hud ? {
    onConsole: () => termRef.current?.open(),
    // No Model file where this page cannot run the model (PAGE_MODEL_REFUSAL).
    onModelFile: PAGE_MODEL_REFUSAL() === null ? onModelFile : undefined,
    onHud: () => setHudVisible((v) => !v),
    hudVisible,
    // The Garage's card, at the wheel (on foot, or with the car still moving, the engine says what to do first).
    onGarage: hud.input.mode === 'vehicle' ? askGarage : undefined,
    ghost: hud.output.ghost === true,
    rain: hud.output.matrix === true,
    // The headset item only where a session can be asked for; the tap itself is the user activation.
    onHeadset: hud.supplier.xr.state === 'unsupported' ? undefined : () => engine.toggleXr(),
    headset: hud.supplier.xr.state === 'vr' || hud.supplier.xr.state === 'ar',
    mic: hud.supplier.voice ? micIsOpen(hud.supplier.voice.phase) : false,
    // Accessibility (access.ts): the three settings most wanted on a phone; the rest is the console's `access`. No
    // Solid glass item where switching it changes nothing drawn (glassTurns): a browser that cannot blur, or every
    // panel flat under high contrast or forced colours.
    contrast: high,
    onContrast: () => onAccess(toggleContrast(access, prefersMore)),
    solidGlass: solidGlass(access, prefersMore, glassMachine),
    onSolidGlass: glassTurns(access, prefersMore, glassMachine) ? () => onAccess(toggleGlass(access, prefersMore, glassMachine)) : undefined,
    textScale: access.scale,
    onTextScale: () => onAccess(cycleScale(access)),
    // The quiet screen's switch (access fade). Left out while high contrast, scanning or the dwell click holds the
    // quiet screen off: there it would change nothing on screen (the console's `access` says what holds it).
    fade: access.fade,
    onFade: fadeHeldBy(access, high) === '' ? () => onAccess(toggleFade(access)) : undefined,
    zoom,
    // The language (src/lang/browser.ts): Auto, then each language in turn, kept between visits.
    onLanguage: () => { cycleLanguage() },
  } : null
  // A card that must be answered first (the action card, the way-out card, the halted city's lock screen) has the pad
  // and the screen, and a headset shows no page at all: the pad's menu closes and the on-screen keys fold to their chip
  // (keysHost.ts keysBlocked), taking no pad, until it is gone.
  const inHeadset = hud !== null && (hud.supplier.xr.state === 'vr' || hud.supplier.xr.state === 'ar')
  const blocked = (act !== null && veilDone && locked === null && bridge !== null) || failure !== null || locked !== null || inHeadset
  useEffect(() => {
    keysBlocked.set(blocked)
    if (blocked) setPadMenu(false)
  }, [blocked])
  useEffect(() => () => keysBlocked.set(false), [])
  // What the on-screen keys need of the running city: player 1's pads as the game reads them, the lending of them (to
  // the keys and the pad's menu, each its own lender: the game has them back once both have given them), the console.
  useEffect(() => {
    if (!engine) return
    const lenders = new Set<string>()
    keysHost.set({
      pads: () => engine.input.padViews,
      polledAt: () => engine.input.polledAt,
      lend: (owner, on) => {
        if (on) lenders.add(owner)
        else lenders.delete(owner)
        engine.input.lend(lenders.size > 0)
      },
      openConsole: () => termRef.current?.open(),
    })
    return () => {
      keysHost.set(null)
      engine.input.lend(false)
    }
  }, [engine])
  // Sloane's card is opened from the pad's menu as her chip's own press opens it, and the goal field it focuses gets the
  // on-screen keys open; where her card is open already, the keys go to its field.
  const sloaneShown = hud !== null && veilDone && hudVisible && !termOpen && !lookOpen && storeOpen === null && homeOpen === null && locked === null
  // The web copy's question (ModelAskBar.tsx) shows where Sloane's chip could, never over a card that must be
  // answered first or the garage; a pad answers it from its menu, Not now first, as on the line. While it waits
  // unseen the bar stays in the page, hidden, so a screen reader is told it once, when it first shows.
  const askShown = sloaneShown && !garageOpen && !blocked
  const padItems: MenuItem[] = menuHost && engine ? [
    ...(modelAsk !== null && askShown ? [
      { id: 'model-not-now', label: `${ASK_LABEL}: ${NOT_NOW}`, run: () => answerModelAsk(false) },
      { id: 'model-get', label: `${ASK_LABEL}: ${GET_IT}`, run: () => answerModelAsk(true) },
    ] : []),
    // With the keys set off (access keys off: never on screen) the menu offers none.
    ...(access.keys === 'off' ? [] : [{ id: 'keyboard', label: tr('menu.keyboard'), run: () => { summonKeys() } }]),
    ...(sloaneShown ? [{
      id: 'sloane',
      label: CONCIERGE_NAME,
      run: () => {
        const chip = document.querySelector<HTMLElement>('[data-concierge="chip"]')
        if (!chip) { summonKeys(); return }
        expectKeys()
        chip.click()
      },
    }] : []),
    // Its Console opens the console with the keys up on the prompt (the touch Menu's, a finger's, opens them on a tap).
    ...menuItems({ ...menuHost, onConsole: () => { expectKeys(); menuHost.onConsole() } }, engine.input),
  ] : []

  return (
    <main ref={mainRef} className="relative h-full w-full overflow-hidden bg-noir-ink">
      <canvas ref={canvasRef} className="block h-full w-full touch-none" />
      {/* The label over the head of the person near (TalkLayer.tsx), under the HUD; its key only where one is pressed. */}
      {talkCtl && <TalkLabel talk={talkCtl} family={hud && !hud.supplier.touch ? hud.supplier.glyphs : undefined} />}
      {/* The picker's file input: no accept (a phone greys out a .gguf it has no type for), and hidden by its size
          and opacity, never by display, so every browser still opens it from a click. */}
      <input ref={fileRef} type="file" multiple tabIndex={-1} aria-hidden="true" className="pointer-events-none absolute left-0 top-0 h-px w-px opacity-0" />
      {/* The Garage's card open: the HUD's panels and Sloane's chip step aside, so the room the card leaves is the car's. */}
      <Hud s={hud} adapter={adapter} visible={hudVisible && !garageOpen} terminalOpen={termOpen} mapLayer={engine?.mapLayer ?? null} highContrast={high} captionPx={CAPTION_PX[access.captions]} mic={mic} onMic={onMic} onBrowse={openStore} onGarage={askGarage} onSoundCheck={soundAsked ? openSoundCheck : undefined} homes={engine?.homes ?? null} onHome={openHome} onTalkChip={onTalkChip} />
      {/* No touch controls under the Garage's card either: its stage takes the drags, and the pedals would stand in it. */}
      {!garageOpen && (
        <>
          {/* No touch controls under a home's doorstep card: the avatar is held still there, and the card takes the taps. */}
          {engine && hud && !termOpen && homeOpen === null && (
            <TouchControls
              input={engine.input}
              driving={hud.input.mode === 'vehicle'}
              nearVehicle={hud.input.nearVehicle}
              menu={menuHost ?? undefined}
            />
          )}
        </>
      )}
      {/* Never over a halted city: the way-out card (RecoveryCard.tsx) holds focus on Restart, and Sloane's name field,
          shown as the veil finishes fading, would take it (a halt in the veil's last second, as the browser smoke's
          thrown frame is). The look card and the action card step aside the same way below. */}
      {/* Under the Garage's card she steps out of the car's room, mounted still (what was said is kept): a box that
          is none of the layout while she shows, and nothing at all while the card is open. */}
      {hud && (
        <div className={garageOpen ? 'hidden' : 'contents'} data-sloane-room={garageOpen ? 'garage' : undefined}>
        <Concierge
          visible={veilDone && hudVisible && !termOpen && !lookOpen && storeOpen === null && homeOpen === null && locked === null}
          profile={profile}
          onProfile={setProfile}
          family={hud.supplier.glyphs}
          overlay={hud.supplier.touch}
          driving={hud.input.mode === 'vehicle'}
          dark={hud.customer.daylight < 0.35}
          onIntent={applyIntent}
          onLook={openLook}
          onLanguage={cycleLanguage}
          nudge={nudge}
          onGoal={onGoal}
          onGoalSent={onGoalSent}
          onSay={onSay}
          heard={heard}
          reword={sloane}
          lanes={hud.supplier.lanes ?? null}
          chat={sloaneTalk}
          onPickModel={onModelFile}
          noPageModel={PAGE_MODEL_REFUSAL()}
          siteModel={siteModel}
          appModel={appModel}
          beside={walking && fw.card !== null}
          zoom={zoom}
          onOpen={setSloaneOpen}
        />
        </div>
      )}
      {/* The conversation with the person near (TalkLayer.tsx), where Sloane's card stands: hers cannot be open meanwhile
          (opening it closes the conversation), and her chip stays. Mounted with the HUD, so its screen-reader line exists
          before the first thing it tells. */}
      {hud && talkCtl && (
        <TalkPanel
          talk={talkCtl}
          family={hud.supplier.glyphs}
          overlay={hud.supplier.touch}
          dark={hud.customer.daylight < 0.35}
          beside={walking && fw.card !== null}
          zoom={zoom}
          voice={hud.supplier.voice ?? null}
        />
      )}
      {/* The first walk's card (onboarding/FirstWalk.tsx): over the HUD, under the console; away while the wardrobe, a
          shop's card or a home's doorstep card is open or the city is halted, and in a wide window under 60 rem across while Sloane's card is open
          or a conversation's panel stands in its place (from 60 rem either stands left of it). It has no close: reaching the console on its last stage ends it. */}
      {hud && walking && fw.card && (
        <FirstWalkCard
          visible={veilDone && !lookOpen && storeOpen === null && homeOpen === null && locked === null}
          card={fw.card}
          beat={fw.beat}
          assisting={fw.assisting}
          family={hud.supplier.glyphs}
          machine={engine ? machineOf(engine.hardware, engine.profile.gpuClass, hud.quality) : null}
          overlay={hud.supplier.touch}
          termOpen={termOpen}
          onShow={showWalk}
          onSay={onSay}
          crowded={sloaneOpen || talking}
          driving={hud.input.mode === 'vehicle'}
          zoom={zoom}
          travelled={hud.experience.distanceWalked + hud.experience.distanceDriven}
        />
      )}
      {hud && (
        <Customizer
          visible={lookOpen && veilDone && !termOpen && locked === null}
          look={worn}
          seed={profile?.seed ?? 0}
          onChange={wearFromCard}
          onClose={closeLook}
          dark={hud.customer.daylight < 0.35}
          agents={agents}
          roster={roster}
          onAgentLook={wearAgentLook}
          onHear={onHear}
          keeper={keeper}
        />
      )}
      {hud && (
        <StoreCard
          visible={storeOpen !== null && veilDone && !termOpen && locked === null}
          shop={storeOpen !== null ? engine?.shops[storeOpen] ?? null : null}
          keeper={keeper}
          look={worn ?? lookFromSeed(PLAYER_INDEX)}
          trying={trying?.id ?? null}
          mirror={hud.customer.shop?.showroom === true}
          onTry={onTry}
          onWear={wearLook}
          onGo={goHome}
          whereFor={whereFor}
          onClose={closeStore}
          dark={hud.customer.daylight < 0.35}
        />
      )}
      {hud && (
        <GarageCard
          visible={garageOpen && veilDone && !termOpen && locked === null}
          purse={keeper.purse}
          garage={garage}
          car={hud.customer.car ? { kind: hud.customer.car.kind as VehicleKind['id'], showroom: hud.customer.car.showroom } : null}
          onTry={tryBuild}
          onKeep={keepBuild}
          onTurn={turnGarage}
          onFrame={frameGarage}
          padFrom={playerOnePad}
          onClose={closeGarage}
        />
      )}
      {hud && (
        <HomeCard
          visible={homeOpen !== null && veilDone && !termOpen && locked === null}
          room={homeOpen}
          keeper={keeper}
          homeInfo={homeInfo}
          pad={act === null || !bridge}
          padFrom={playerOnePad}
          record={homes}
          onRecord={onRecord}
          furnish={furnishHooks}
          onClose={closeHome}
          dark={hud.customer.daylight < 0.35}
        />
      )}
      {/* The web copy's one question before its first download by itself, under the touch Menu's sheet and every card
          that must be answered first, while Sloane's chip could show. */}
      {modelAsk !== null && <ModelAskBar key={modelAsk} line={modelAsk} shown={askShown} onAnswer={answerModelAsk} />}
      {/* The pad's own menu: over the console (a pad player may open it there), under a card that must be answered first,
          which closes it. */}
      <PadMenu open={padMenu && !blocked} items={padItems} onClose={closePadMenu} />
      <Terminal ref={termRef} bridge={bridge} onOpenChange={onTermOpen} onBoot={reboot} onMap={remap} onLine={fw.line} disk={CONSOLE_DISK()} />
      {/* A city action waiting for the operator's OK (ActCard.tsx): over the console, under the recovery card; never
          while the city is halted, never before the veil lifts. The console beneath stays usable (y, n, act ok, act no). */}
      {act && veilDone && locked === null && bridge && <ActCard act={act} termOpen={termOpen} onAllow={allowAct} onRefuse={refuseAct} />}
      {/* From the first render: React swaps index.html's identical splash for this, which fades into the city
          once the first snapshot exists (or lifts to show the recovery card or the lock screen). */}
      <BootVeil ready={hud !== null || error !== null || locked !== null} onDone={() => setVeilDone(true)} onConsole={toConsole} stage={stage} />
      {/* A real Ring-0 audit failure keeps its lock screen; a graphics reset, a realm fault or a frame loop that kept
          failing, like a failed boot, gets the recovery card (bootFailure.ts). Both have Restart, focused. */}
      {failure === null && locked !== null && <LockScreen reason={locked} />}
      {failure && <RecoveryCard failure={failure} adapter={adapter} onConsole={toConsole} kept={keptCognition} />}
      {/* The sound check (?soundcheck), over everything from the first render: a city that never starts can still
          say what its device plays. */}
      {soundCheck && <SoundCheckCard host={soundHost} onClose={closeSoundCheck} />}
    </main>
  )
}

export default App
