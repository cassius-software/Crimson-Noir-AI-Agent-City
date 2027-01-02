// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? The city is played one way for headphones and another for a loudspeaker (audio.ts): at two
 * ears it stands all round the listener and over them, and through a phone's own speaker it is voiced for the little that
 * can play. No page may ask a browser which of the two is there, so this is how it comes to know: the visitor's word in
 * the address or on the Sound card (SoundCard.tsx), which is kept, and holds for as long as the sound devices are the
 * ones it was said of; and without one their names, which a browser gives a page once its microphone is allowed. The
 * volume the visitor left is kept beside it. Only the names are read (deviceNames): nothing here opens a device, and
 * none of the names is kept or leaves the page. Unit-tested in Node.
 * What breaks if it is removed? Headphones on a phone are given the sound made for its speaker, left and right and
 * nothing else, and every visit starts at the volume the page thinks best.
 */

/** What the city is heard through. */
export type Through = 'headphones' | 'speaker'

/** What that is, and who said so: the address, the visitor, the names of the devices, or nobody (a speaker, then). */
export interface Listening { through: Through; why: 'address' | 'visitor' | 'devices' | 'nobody' }

/** What the visitor said on the card, and the devices it was said of (devicesKey; absent where the browser named none). */
export interface Said { through: Through; of?: string }

/** One sound device as a browser lists it (MediaDeviceInfo): its label is '' until the microphone has been allowed. */
export interface NamedDevice { kind: string; deviceId?: string; label: string }

/**
 * Headphones by the words browsers and systems name them with: Chrome on Android gives its own word for them in the
 * browser's language (chromium media/audio/android/audio_manager_android.cc GetFallbackDeviceNameForType), a computer
 * the maker's or the system's. The page's languages and the most common others.
 */
const HEADPHONES = /head-?\s?(?:phone|set)|ear-?\s?(?:phone|bud)|kopfh(?:ö|oe)rer|casque|écouteur|auricular|audífono|\bcascos\b|fones? de ouvido|auscultador|cuffie|hoofdtelefoon|hörlur|słuchawk|наушник|навушник|ヘッド[フホ]ォ?ン|ヘッドセット|イヤ[フホ]ォ?ン|耳机|耳機|耳麦|헤드폰|헤드셋|이어폰/iu
/** The part of a phone held to the ear in a call: named like headphones by some systems, and none. */
const EARPIECE = /ear-?\s?piece/iu

/**
 * Whether the devices a browser lists have headphones among those the city could be playing through, or null where it
 * names none of them. A computer lists every output it has, and the one in use a second time as its default ("Default -
 * Headphones"): then only that one counts. A phone plays through headphones as soon as they are there, so any count.
 */
export function namesHeadphones(devices: readonly NamedDevice[]): boolean | null {
  const named = devices.filter((d) => (d.kind === 'audiooutput' || d.kind === 'audioinput') && d.label.trim() !== '')
  if (named.length === 0) return null
  const chosen = named.find((d) => d.kind === 'audiooutput' && d.deviceId === 'default' && / - /.test(d.label))
  return (chosen ? [chosen] : named).some((d) => HEADPHONES.test(d.label) && !EARPIECE.test(d.label))
}

/**
 * The sound devices a browser names, as one short word that changes when they do: which are there and, on a computer,
 * which is in use. Undefined where it names none. A number made of the names, from which no name can be read back.
 */
export function devicesKey(devices: readonly NamedDevice[]): string | undefined {
  const names = [...new Set(devices.filter((d) => d.kind.startsWith('audio') && d.label.trim() !== '').map((d) => `${d.kind} ${d.label.trim()}`))].sort()
  if (names.length === 0) return undefined
  let h = 0x811c9dc5
  for (const c of names.join('\n')) h = Math.imul(h ^ (c.codePointAt(0) ?? 0), 0x01000193)
  return (h >>> 0).toString(36)
}

/**
 * What the city is heard through: the address's own say (`word`: ?speaker=full is headphones, ?speaker=small a small
 * speaker), then the visitor's, while the devices are the ones it was said of or either set has no names, then what the
 * devices are called (namesHeadphones), else a speaker. So headphones the page cannot know by their name are said once,
 * and a phone that has lost them is a phone again.
 */
export function listeningThrough(word: string | null | undefined, said: Said | undefined, devices: readonly NamedDevice[]): Listening {
  if (word === 'full' || word === 'small') return { through: word === 'full' ? 'headphones' : 'speaker', why: 'address' }
  const now = devicesKey(devices)
  if (said && (said.of === undefined || now === undefined || said.of === now)) return { through: said.through, why: 'visitor' }
  const named = namesHeadphones(devices)
  return named ? { through: 'headphones', why: 'devices' } : { through: 'speaker', why: named === false ? 'devices' : 'nobody' }
}

/** What the browser calls the sound devices it has, or nothing where it will not say. */
export async function deviceNames(): Promise<readonly NamedDevice[]> {
  try { return await navigator.mediaDevices?.enumerateDevices?.() ?? [] } catch { return [] }
}

/** Calls `fn` as a sound device is plugged in or taken away, where the browser says so; returns the letting go. */
export function onDevices(fn: () => void): () => void {
  const devices = typeof navigator === 'undefined' ? undefined : (navigator.mediaDevices as MediaDevices | undefined)
  devices?.addEventListener?.('devicechange', fn)
  return () => devices?.removeEventListener?.('devicechange', fn)
}

/** Where the visitor's sound settings are kept, and what they are: the volume, percent, and what they said they listen with. */
export const SOUND_KEY = 'civic-simulation:sound:v1'
export interface SoundKept { volume?: number; said?: Said }

/** The part of a key-value store read here (localStorage is one; a test passes its own). */
export interface SoundStore { getItem(key: string): string | null; setItem(key: string, value: string): void }
function pageStore(): SoundStore | null {
  try { return typeof localStorage === 'undefined' ? null : localStorage } catch { return null }
}

/** What was kept, each part only where it is what it should be; nothing where there is no store, or one that will not be read. */
export function keptSound(store: SoundStore | null = pageStore()): SoundKept {
  try {
    const saved: unknown = JSON.parse(store?.getItem(SOUND_KEY) ?? 'null')
    if (typeof saved !== 'object' || saved === null) return {}
    const { volume, said } = saved as { volume?: unknown; said?: { through?: unknown; of?: unknown } | null }
    const through = said?.through, of = said?.of
    return {
      ...(typeof volume === 'number' && volume >= LEAST_KEPT && volume <= 100 ? { volume } : {}),
      ...(through === 'headphones' || through === 'speaker' ? { said: { through, ...(typeof of === 'string' ? { of } : {}) } } : {}),
    }
  } catch { return {} }
}

/** A volume under this is not kept: a city that starts silent on the next visit would seem broken, not quiet. */
export const LEAST_KEPT = 5

/** Keeps `next` beside what is kept already. False where it could not be kept. */
export function keepSound(next: SoundKept, store: SoundStore | null = pageStore()): boolean {
  try {
    if (!store) return false
    const all: SoundKept = keptSound(store)
    if (next.volume !== undefined && next.volume >= LEAST_KEPT && next.volume <= 100) all.volume = Math.round(next.volume)
    if (next.said) all.said = next.said
    store.setItem(SOUND_KEY, JSON.stringify(all))
    return true
  } catch { return false }
}
