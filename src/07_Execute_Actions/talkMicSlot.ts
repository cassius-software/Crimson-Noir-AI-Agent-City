// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the conversation panel's slot for the microphone's badge: while a conversation is
 * open, TalkLayer.tsx's panel hands the span in its head over by its ref (talkMicSlotRef), and Hud.tsx's MicBadge
 * renders a second badge into it (useSyncExternalStore on talkMicSubscribe and talkMicSlot). The slot is the span, or
 * null: an external store its ref fills. It changes only as a panel comes or goes, inside React's commit, so the
 * badges render then, never as the answer whether the panel lies over the minimap flips (that answer is <html>'s
 * data-talk-mic alone). It lives apart from Hud.tsx so that file exports components only, as fast refresh wants.
 * What breaks if it is removed? The badge has no place in the panel's head, and a phone at a large text size covers
 * the microphone's switch with the panel.
 */
let talkMicHead: HTMLElement | null = null
const talkMicHeard = new Set<() => void>()

/** The ref of the span in the panel's head: fills the slot as the panel mounts, empties it as it goes. */
export function talkMicSlotRef(el: HTMLElement | null): void {
  talkMicHead = el
  for (const fn of talkMicHeard) fn()
}
export function talkMicSubscribe(onChange: () => void): () => void {
  talkMicHeard.add(onChange)
  return () => { talkMicHeard.delete(onChange) }
}
export function talkMicSlot(): HTMLElement | null {
  return talkMicHead
}
export function noTalkMicSlot(): HTMLElement | null {
  return null
}
