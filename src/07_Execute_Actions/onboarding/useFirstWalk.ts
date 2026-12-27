// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the page's side of the first walk (09_Cognition/firstWalk.ts): the React hook that
 * starts the walk's steps once the city is on screen (carrying on from the steps a reload kept), feeds the walk what
 * the page sees (the HUD's snapshot a few times a second: where the visitor stands, where the head points, how far
 * they have walked and driven, whether they run, the newest ping, the clock's turns, rain mode, ghost view and the
 * HUD itself, whether they are at a wheel, inside one of the workplaces, or at the console) and what the page reports
 * outright (a goal sent to Sloane, a console line run, the Garage, the wardrobe, a shop's card or a home's doorstep
 * card put away, the exit program's doors), keeps each step as it is done (firstWalkStore.ts saveWalkSteps), asks it
 * once a second whether there is something to say and whether to lend a hand, and hands the line to the card and the
 * voice, in the model's rewording when one answers in time and keeps the words the line needs. The card's words are in
 * the page's language; Sloane's lines are said in English (the voice is English, and a model rewords English only),
 * and in another language each one is shown said again in it (`lineOf`, Beat.shown), with no rewording asked for; a
 * language chosen mid-walk turns the card and the newest line at once. When the walk is passed
 * (the console reached) it writes the one record that keeps the city open on the next visit. It also reads the
 * visitor's machine for the first card (`machineOf`) and finds the walk's marker (`beaconOf`: the nearest parked car,
 * the nearest workplace's, shop's or home's doorway), as plain data the host draws. It listens only; nothing here writes to the engine
 * or the simulation (the card's accessible path and the marker are the host's).
 * What breaks if it is removed? The walk has no clock, no eyes and no mouth on the page, and no pass is ever kept.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { insideRoom } from '../../01_Initialize_World/interiors.ts'
import type { DeviceProfile, HardwareClass } from '../../05_Observe_Environment/governor.ts'
import type { BrainReadout } from '../../09_Cognition/brainReadout.ts'
import type { SipocSnapshot } from '../../05_Observe_Environment/telemetry.ts'
import type { Engine } from '../engine.ts'
import { glyph, isPadFamily, padMenuWord, type GlyphFamily } from '../glyphs.ts'
import type { PadHand } from '../../04_Connect_Hardware/gamepad.ts'
import { pageHand } from '../padNav.ts'
import { FirstWalk, STAGES, lineOf, type Beat, type ControlWords, type Stage, type StageCard, type WalkEvent, type WalkPlace, type WalkReading } from '../../09_Cognition/firstWalk.ts'
import { SOURCE } from '../../lang/locales.ts'
import { tr } from '../../lang/store.ts'
import { useLang } from '../../lang/useLang.ts'
import { loadWalkLeft, loadWalkSteps, saveFirstWalkPassed, saveWalkSteps } from './firstWalkStore.ts'
import { familyOf } from './useMentor.ts'
import { mustKeep, type Voice } from './voice.ts'

/** How often the walk is asked whether it is time to say something, ms. */
export const TICK_MS = 1000

/** The device's words for the controls the walk names, from the glyph family in use (a pad's menu, for the player's hand). */
export function wordsOf(f: GlyphFamily, hand: PadHand = 'both'): ControlWords {
  return {
    move: glyph('move', f), look: glyph('look', f), interact: glyph('interact', f), console: isPadFamily(f) ? padMenuWord(f, hand) : glyph('console', f),
    run: glyph('run', f), ping: glyph('ping', f), throttle: glyph('throttle', f), brake: glyph('brake', f),
  }
}

/** Which way (x, z) lies from (x0, z0), as the compass says it (−z is north, as the minimap draws it). */
export function bearingOf(x0: number, z0: number, x: number, z: number): string {
  const dx = x - x0, dz = z - z0
  return Math.abs(dx) >= Math.abs(dz) ? (dx >= 0 ? 'east' : 'west') : dz >= 0 ? 'south' : 'north'
}

/**
 * The nearest workplace's door from (x, z), named for the hint, or null when there is none. The name is the room's own
 * without a leading "The" (the hint's line puts its own article before it: "the Sanctuary", not "the The Sanctuary").
 */
export function nearestPlace(rooms: readonly { name: string; door: { x: number; z: number } }[], x: number, z: number): WalkPlace | null {
  let best: WalkPlace | null = null
  for (const r of rooms) {
    const metres = Math.hypot(r.door.x - x, r.door.z - z)
    if (best === null || metres < best.metres) best = { name: r.name.replace(/^The /, ''), metres, bearing: bearingOf(x, z, r.door.x, r.door.z) }
  }
  return best
}

/**
 * What the walk reads of the page from a snapshot: where the visitor stands and looks, how far they have come and
 * driven, at a wheel, running, indoors, the newest ping, the clock's turns, the views, whether the HUD shows (the
 * host's, not the snapshot's), at the console.
 */
export function readingOf(hud: SipocSnapshot, engine: Pick<Engine, 'workplaces'>, consoleOpen: boolean, hudShown = true): WalkReading {
  const x = hud.customer.x, z = hud.customer.z
  let ping = 0
  for (const p of hud.output.pings ?? []) if (p.id > ping) ping = p.id
  return {
    x, z, yaw: hud.customer.viewYaw,
    travelled: hud.experience.distanceWalked + hud.experience.distanceDriven,
    driven: hud.experience.distanceDriven,
    driving: hud.input.mode === 'vehicle',
    running: hud.input.running === true,
    inside: engine.workplaces().some((r) => insideRoom(r, x, z)),
    consoleOpen,
    ping,
    turns: hud.input.clockTurns ?? 0,
    rain: hud.output.matrix === true,
    ghost: hud.output.ghost === true,
    hud: hudShown,
  }
}

/**
 * The first card's reading of the visitor's machine, in plain words: the device and the picture (Sloane's row is
 * sloaneOf, read from the brain readout by the card itself, so a change there renders the card and not the page).
 */
export interface MachineReading {
  /** 'A phone', 'A laptop or desktop', 'A workstation'. */
  readonly device: string
  /** The graphics, plainly: 'built-in graphics', 'its own graphics card', 'phone graphics', or '' when unknown. */
  readonly graphics: string
  /** The quality tier the city runs at now (governor.ts labels: Lite, Minimal ... Ultra, Peak). */
  readonly picture: string
  /** The tier as a share of the scale, 0..1 (Lite the least, Peak the most), for the card's bar. */
  readonly level: number
}

/** The quality tiers' range (governor.ts: −1 Lite up to 5 Peak). */
const TIER_LOW = -1, TIER_HIGH = 5

/**
 * The machine as the first card says it, in the page's language (the walk's catalog: machineDevice, machineGraphics):
 * what the engine sized the city for and the tier it runs at now (the tier's own name, as the governor gives it).
 */
export function machineOf(hardware: HardwareClass, gpu: DeviceProfile['gpuClass'], quality: { label: string; tier: number }): MachineReading {
  const tier = Number.isFinite(quality.tier) ? Math.min(TIER_HIGH, Math.max(TIER_LOW, Math.round(quality.tier))) : TIER_LOW
  return Object.freeze({
    device: tr('walk.machineDevice', { device: hardware }),
    graphics: gpu === 'mobile' || gpu === 'integrated' || gpu === 'discrete' ? tr('walk.machineGraphics', { gpu }) : '',
    picture: quality.label,
    level: (tier - TIER_LOW + 1) / (TIER_HIGH - TIER_LOW + 1),
  })
}

/** Sloane's row on the first card: a few words for the card, and the readout's whole line for a closer look. */
export interface SloaneRow {
  readonly text: string
  /** The readout's own line (brainReadout.ts where), the same one the console's `ask` prints as its brain row. */
  readonly detail: string
}

/** A share in whole percent, 0 with nothing to count. */
/** Whether the device asks for less motion (prefers-reduced-motion): the steps of moving lights are then left out. */
function calm(): boolean {
  try { return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches } catch { return false }
}

const percent = (done: number, total: number): number => (total > 0 ? Math.min(100, Math.floor((done / total) * 100)) : 0)

/**
 * Sloane's row from the brain readout (09_Cognition/brainReadout.ts readBrain): which model she thinks with, where one
 * answers; else how her default model is coming, while it comes; else ready to plan, which is always true (her
 * scripted planner runs on every device, with no model and no network). Pure over a readout the card read: reading
 * the readout starts no look and no download, and this asks nothing of anything.
 */
export function sloaneOf(b: BrainReadout): SloaneRow {
  const d = b.default
  const state = b.brain === 'page' || b.brain === 'app' ? 'device'
    : b.brain === 'server' ? (b.gateway ? 'off' : 'server')
      : d?.state === 'getting' ? (d.step === 'keep' ? 'keeping' : 'getting')
        : d?.state === 'checking' ? 'checking'
          : 'ready'
  // The share as the language writes a percentage (42% in English, 42 % in French), from the whole percent counted.
  const pct = d && (d.state === 'getting' || d.state === 'checking') ? percent(d.done, d.total) / 100 : 0
  return Object.freeze({ text: tr('walk.brain', { state, pct }), detail: b.where })
}

/** The walk's marker: a place over the world and on the minimap the stage sends the visitor to (engine.ts setBeacon). */
export interface WalkBeacon { readonly x: number; readonly z: number; readonly label: string }

/** What the marker reads from the city: the cars, and the workplaces', shops' and homes' doorways. */
export interface BeaconCity {
  cars: readonly { readonly x: number; readonly z: number; readonly mode: string }[]
  rooms: readonly { readonly name: string; readonly door: { readonly x: number; readonly z: number } }[]
  shops?: readonly { readonly door: { readonly x: number; readonly z: number } }[]
  homes?: readonly { readonly door: { readonly x: number; readonly z: number } }[]
}

/** The doorway nearest (x, z), or null with none. */
function nearestDoor(doors: readonly { readonly door: { readonly x: number; readonly z: number } }[], x: number, z: number): { x: number; z: number } | null {
  let best: { x: number; z: number } | null = null, near = Number.POSITIVE_INFINITY
  for (const r of doors) {
    const d = Math.hypot(r.door.x - x, r.door.z - z)
    if (d < near) { near = d; best = r.door }
  }
  return best
}

/**
 * The marker for a step, from where the visitor stands: on the car step the nearest parked car (the nearest one not at
 * the visitor's own wheel when none is parked, labelled for what it is: a car in traffic is no parked car), and on the
 * drive and Garage steps the same while the visitor is on foot (`driving` false: they got out); on the indoor, shop and
 * home steps the nearest such doorway; null on every other step, or when the map has none.
 */
export function beaconOf(stage: Stage | null, city: BeaconCity, x: number, z: number, driving = false): WalkBeacon | null {
  if (stage === 'fleet' || ((stage === 'drive' || stage === 'garage') && !driving)) {
    let best: BeaconCity['cars'][number] | null = null, near = Number.POSITIVE_INFINITY
    for (const c of city.cars) {
      if (c.mode === 'player') continue
      const d = Math.hypot(c.x - x, c.z - z) + (c.mode === 'parked' ? 0 : 1e6)
      if (d < near) { near = d; best = c }
    }
    return best ? { x: best.x, z: best.z, label: tr('walk.beacon', { kind: best.mode === 'parked' ? 'parked' : 'car' }) } : null
  }
  if (stage === 'work') {
    let best: BeaconCity['rooms'][number] | null = null, near = Number.POSITIVE_INFINITY
    for (const r of city.rooms) {
      const d = Math.hypot(r.door.x - x, r.door.z - z)
      if (d < near) { near = d; best = r }
    }
    // One short word for every room: the names run to fifty letters, too wide for a chip over the world on a phone
    // (Sloane's hint names the nearest one in full).
    return best ? { x: best.door.x, z: best.door.z, label: tr('walk.beacon', { kind: 'door' }) } : null
  }
  if (stage === 'shop' || stage === 'home') {
    const door = nearestDoor((stage === 'shop' ? city.shops : city.homes) ?? [], x, z)
    return door ? { x: door.x, z: door.z, label: tr('walk.beacon', { kind: stage }) } : null
  }
  return null
}

export interface FirstWalkProps {
  /** Whether the walk is on at all (firstWalkStore.ts needsFirstWalk), with the city on screen. */
  active: boolean
  engine: Engine | null
  hud: SipocSnapshot | null
  family: GlyphFamily
  /** The visitor's name, or ''. */
  name: string
  /** Who says the lines: the script, or the configured model over it (onboarding/voice.ts). */
  voice: Voice
  /** The Ring-0 console is open. */
  termOpen: boolean
  /** The HUD shows (H, or the Menu's Hide HUD, hides it): the walk's HUD step reads it. Absent counts as shown. */
  hudShown?: boolean
  /** The clock the walk runs on (performance.now by default; tests inject one). */
  now?: () => number
  /** When the pass is written (Date.now by default). */
  wallClock?: () => number
  /** Tests shorten the waits. */
  timing?: { assistMs?: number; hintMs?: number; stuckMs?: number; cooldownMs?: number; tickMs?: number }
}

/** The walk as React state: the card to show, Sloane's newest line, whether it lends a hand, whether it is passed, and the reports the host makes. */
export interface FirstWalkState {
  /** The card for the stage the visitor is on; null before the walk starts and once it is passed. */
  card: StageCard | null
  stage: Stage | null
  /** Sloane's newest line (null when none yet; a new one has a new id; the line that ends the walk is kind 'passed'). */
  beat: Beat | null
  /** The walk is lending a hand on this step (09_Cognition/firstWalk.ts WALK.assistMs with nothing done on it). */
  assisting: boolean
  /** The card's button should stand out: Sloane has offered to do the step (WALK.stuckMs with nothing done on it). */
  offering: boolean
  /** The steps this walk has, in order, and those done so far (for the card's path); empty before it starts. */
  steps: readonly Stage[]
  done: readonly Stage[]
  passed: boolean
  /** The host reports what readings cannot show (a goal sent, a door of the exit). */
  note(e: WalkEvent): void
  /** The host found it cannot show a step after all (ghost view refused, the Garage refused): it is passed over. */
  passOver(s: Stage): void
  /** The visitor passes a step that fills the screen with moving lights (the card's own button; firstWalk.ts LEAVABLE). */
  leave(s: Stage): void
  /** The host reports a console line run (the console open on the last stage ends the walk). */
  line(text: string): void
}

/**
 * The default clocks, made once. A default written inline would be a new function on every render, and the hook
 * restarts its once-a-second tick whenever the clock changes: the page renders on every HUD snapshot (ten a second),
 * so the tick never came round and Sloane's lines, the hint, the lent hand and the closing line waited for a slow frame.
 */
const PERF_NOW = (): number => performance.now()
const WALL_NOW = (): number => Date.now()

export function useFirstWalk({ active, engine, hud, family, name, voice, termOpen, hudShown = true, now = PERF_NOW, wallClock = WALL_NOW, timing }: FirstWalkProps): FirstWalkState {
  // The page's language: the card's words follow it. Sloane's lines are said in English (the voice is English, and a
  // model rewords English only) and, in another language, shown in it (Beat.shown).
  const lang = useLang()
  const english = lang.tag === SOURCE
  const walk = useRef<FirstWalk | null>(null)
  const [beat, setBeat] = useState<Beat | null>(null)
  const [stage, setStage] = useState<Stage | null>(null)
  const [card, setCard] = useState<StageCard | null>(null)
  const [assisting, setAssisting] = useState(false)
  const [offering, setOffering] = useState(false)
  const [steps, setSteps] = useState<readonly Stage[]>(NO_STEPS)
  const [done, setDone] = useState<readonly Stage[]>(NO_STEPS)
  const [passed, setPassed] = useState(false)
  /** The pass written once, whatever renders follow. */
  const kept = useRef(false)
  /** How many steps the record of steps done holds (it is written again only when one more is done). */
  const keptSteps = useRef(0)
  const latest = useRef({ hud, family, name, voice, timing, termOpen, hudShown, wallClock, english })
  useEffect(() => { latest.current = { hud, family, name, voice, timing, termOpen, hudShown, wallClock, english } }, [hud, family, name, voice, timing, termOpen, hudShown, wallClock, english])

  /** The React state follows the walk (its stage, whether it lends a hand, the pass), without a render per reading. */
  const sync = useCallback(() => {
    const w = walk.current
    if (!w) return
    const next = w.passed ? null : w.stage
    setStage((s) => (s === next ? s : next))
    setCard((c) => ((c?.stage ?? null) === next ? c : next === null ? null : w.card))
    setAssisting(w.assisting)
    setOffering(w.offering)
    setSteps((cur) => (same(cur, w.steps) ? cur : w.steps))
    setDone((cur) => (cur.length === w.done.size ? cur : STAGES.filter((x) => w.done.has(x))))
    // Each step kept as it is done, so a reload carries on from here (the pass, below, clears the record).
    if (!w.passed && w.did.size + w.left.size !== keptSteps.current) {
      keptSteps.current = w.did.size + w.left.size
      saveWalkSteps(w.did, undefined, w.left)
    }
    if (w.passed && !kept.current) {
      kept.current = true
      saveFirstWalkPassed(latest.current.wallClock())
      setPassed(true)
    }
  }, [])

  // Every snapshot is a reading (once the walk has started).
  useEffect(() => {
    const w = walk.current
    if (!w || !hud || !engine) return
    w.read(readingOf(hud, engine, termOpen, hudShown), now())
    sync()
  }, [hud, engine, termOpen, hudShown, now, sync])

  // The walk: started once the city is on screen for an active visitor, then once a second the question whether there
  // is something to say. The script's line shows at once; the model's rewording replaces it if it comes in time and
  // keeps the words the line needs.
  const ready = active && engine !== null && hud !== null
  useEffect(() => {
    if (!ready || !engine) return
    if (!walk.current) {
      const { hud: h, family: f, name: n, timing: t } = latest.current
      const rooms = engine.workplaces()
      const w = new FirstWalk({
        family: familyOf(f),
        words: wordsOf(f, pageHand()),
        name: n,
        // What this map and device have: cars, workplaces, shops (the city's five, Lakefront Metro's up to five, a
        // surveyed region's none), homes for sale (the city's seven, Lakefront Metro's up to seven, a surveyed
        // region's none), the Garage (not under a headset) and ghost view (it needs the post-processing chain). A step
        // with nothing to do is passed over. Rain mode and ghost view fill the screen with moving lights: where the
        // device asks for less motion they are left out (firstWalk.ts LEAVABLE).
        city: {
          fleet: engine.simControls().vehicles.count() > 0, rooms: rooms.length > 0, stores: engine.shops.length > 0, homes: engine.homes.length > 0,
          garage: engine.garageShows, rain: !calm(), ghost: engine.ghostShows && !calm(),
        },
        // The steps a reload kept: the walk carries on from the first one not done or passed.
        done: loadWalkSteps(),
        left: loadWalkLeft(),
        place: () => { const s = latest.current.hud ?? h; return s ? nearestPlace(rooms, s.customer.x, s.customer.z) : null },
        ...(t?.assistMs !== undefined && { assistMs: t.assistMs }),
        ...(t?.hintMs !== undefined && { hintMs: t.hintMs }),
        ...(t?.stuckMs !== undefined && { stuckMs: t.stuckMs }),
        ...(t?.cooldownMs !== undefined && { cooldownMs: t.cooldownMs }),
      })
      keptSteps.current = w.did.size + w.left.size
      w.start(now())
      walk.current = w
      // The first reading anchors the head and the odometer, taken now, before the card is on screen: a turn made
      // before the next snapshot (the card's Walk for me, pressed at once) would otherwise be the anchor itself, and
      // the first stage would wait for a second turn that button never makes.
      if (h) w.read(readingOf(h, engine, latest.current.termOpen, latest.current.hudShown), now())
      sync()
    }
    let ctl: AbortController | null = null
    const id = window.setInterval(() => {
      const w = walk.current
      if (!w) return
      const b = w.tick(now())
      sync()
      if (!b) { if (w.passed) window.clearInterval(id); return }
      const inEnglish = latest.current.english
      setBeat(inEnglish ? b : { ...b, shown: lineOf(b, w.options) })
      ctl?.abort()
      ctl = null
      // A model rewords English lines only: in another language the card keeps the script's line, in that language.
      if (!inEnglish) return
      const own = new AbortController()
      ctl = own
      void latest.current.voice.say(b.text, own.signal).then((s) => {
        if (own.signal.aborted || s === b.text || !mustKeep(s, b.keep)) return
        setBeat((cur) => (cur && cur.id === b.id ? { ...cur, text: s } : cur))
      })
    }, latest.current.timing?.tickMs ?? TICK_MS)
    return () => {
      window.clearInterval(id)
      ctl?.abort()
    }
  }, [ready, engine, now, sync])

  // A language chosen mid-walk: the card's words, and Sloane's newest line said again in it (or the English line again,
  // the model's rewording if one came).
  useEffect(() => {
    const w = walk.current
    if (!w) return
    setCard(w.passed ? null : w.card)
    setBeat((cur) => (cur === null ? null : english ? (cur.shown === null ? cur : { ...cur, shown: null }) : { ...cur, shown: lineOf(cur, w.options) }))
  }, [lang, english])

  const note = useCallback((e: WalkEvent) => { walk.current?.note(e, now()); sync() }, [now, sync])
  const line = useCallback((_text: string) => { note('console') }, [note])
  const passOver = useCallback((s: Stage) => { walk.current?.passOver(s, now()); sync() }, [now, sync])
  const leave = useCallback((s: Stage) => { walk.current?.leave(s, now()); sync() }, [now, sync])
  return { card, stage, beat, assisting, offering, steps, done, passed, note, line, passOver, leave }
}

/** No steps (before the walk starts): one frozen list, so a render with none is no change. */
const NO_STEPS: readonly Stage[] = Object.freeze([])
/** Two lists of steps with the same steps in the same order. */
function same(a: readonly Stage[], b: readonly Stage[]): boolean {
  return a.length === b.length && a.every((s, i) => s === b[i])
}
