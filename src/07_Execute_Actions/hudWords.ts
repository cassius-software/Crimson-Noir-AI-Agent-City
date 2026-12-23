// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It builds the HUD's (Hud.tsx) sentences that take more than one line of the catalogs
 * (../lang/en/hud.ts) or a choice between them: the microphone's word, its name for a screen reader and what a reader
 * is told of it, a ping's line, the sky's word and the cinema camera's line. A plain .ts file, so a Node test can hold
 * the microphone's words in every language to the logic of 04_Connect_Hardware/microphone.ts (pillWord, pillLabel),
 * whose English the console still shows: the two must never tell a player different things.
 * What breaks if it is removed? The HUD's microphone pill, its screen reader's line and the ping and camera lines would
 * have no words.
 */
import { isOpen, tapMeans, type MicPhase } from '../04_Connect_Hardware/microphone.ts'
import type { CameraStats, HudPing, SipocSnapshot } from '../05_Observe_Environment/telemetry.ts'
import { tr } from '../lang/store.ts'

/** What the microphone's catalog lines choose by: a phase, or the pill's own three states over an open device. */
export type MicWordKey = MicPhase | 'speaking' | 'silent' | 'hushed'

/** The pill's state, as microphone.ts pillWord chooses it: Sloane speaking, an open device sending nothing, only silence so far, else the phase. */
export function micWordKey(phase: MicPhase, speaking: boolean, silent = false, hushed = false): MicWordKey {
  if (speaking && (phase === 'listening' || phase === 'speech')) return 'speaking'
  if (silent && phase === 'listening') return 'silent'
  if (hushed && phase === 'listening') return 'hushed'
  return phase
}

/** The pill's word ("Listening", "Mic blocked") in the language in use. */
export function micWord(phase: MicPhase, speaking: boolean, silent = false, hushed = false): string {
  return tr('hud.micWord', { word: micWordKey(phase, speaking, silent, hushed) })
}

/** The pill's (and the badge's) accessible name: the state, why where there is a reason, what a press does, the key. */
export function micLabel(phase: MicPhase, speaking: boolean, detail = '', key = 'V', silent = false, hushed = false): string {
  const state = tr('hud.micState', { word: micWordKey(phase, speaking, silent, hushed) })
  const does = tapMeans(phase)
  return detail ? tr('hud.micLabelDetail', { state, detail, does, key }) : tr('hud.micLabel', { state, does, key })
}

/**
 * The reader's line for the microphone: the state without speech onsets (speech reads as listening) or Sloane's turns,
 * then, while it is open, what the pill shows after its meter when it shows no sentence: "words on-device" while words
 * are read, else where the page's own recogniser stands ("words 40%", "no words"). The sentences themselves are told
 * in a region of their own (Hud.tsx data-mic-heard). The percentage moves in tens, so a download is told some ten
 * times, not a hundred.
 */
export function micTold(voice: NonNullable<SipocSnapshot['supplier']['voice']>): string {
  const phase = voice.phase
  const state = tr('hud.micState', { word: phase === 'speech' ? 'listening' : phase })
  if (!isOpen(phase)) return tr('hud.micTold', { state })
  if (voice.words) return tr('hud.micToldWords', { state })
  const note = (voice.note ?? '').replace(/(\d+)%/, (_, n: string) => `${Math.floor(Number(n) / 10) * 10}%`)
  return note ? tr('hud.micToldNote', { state, note }) : tr('hud.micTold', { state })
}

/** The newest ping's chip: what it asks, what it landed on ('a spot', 'person 12'; a number is a name, never grouped), how far. */
export function pingLine(p: HudPing): string {
  return tr('hud.ping', { kind: p.kind, pick: p.pick, index: String(p.index), distance: p.distance })
}

/** The sky's word under the clock, by the daylight (0 night to 1 noon). */
export function skyWord(daylight: number): string {
  return tr('hud.sky', { sky: daylight > 0.5 ? 'clear' : daylight > 0.05 ? 'twilight' : 'night' })
}

/** The cinema camera's line: presented frames, the shutter (while the post chain runs), the ND as optical density. */
export function cameraLine(cam: CameraStats): string {
  const nd = cam.ndStops * Math.log10(2)
  return cam.shutterS > 0
    ? tr('hud.cameraShutter', { fps: cam.fps, shutter: String(Math.round(1 / cam.shutterS)), nd })
    : tr('hud.camera', { fps: cam.fps, nd })
}

/** A bearing word of captions.ts ('ahead right') as the talk chip's line chooses by it ('ahead-right'). */
export function bearingKey(word: string): string {
  return word.replaceAll(' ', '-')
}
