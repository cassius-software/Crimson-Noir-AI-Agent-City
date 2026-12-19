// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the rule that says whether a click on a phone's header opens the progress card. The
 * header is a panel first: under the quiet screen (idleFade.ts) it rests, and a press on a resting header wakes it
 * while the look area under it takes the touch as ever. It is also the way in to the progress card, through a clear
 * button over it (Hud.tsx), but only while it is lit: at rest that button takes no pointer (index.css), so the first
 * tap on a faded header wakes it and the next one opens the card, the way a video's controls come back before they
 * are pressed. One thing can slip through that: the waking press lights the header as the finger goes down, the
 * button is pressable by the time the finger lifts, and a browser may hand that same tap's click to the button
 * though the press began on the city. So a click counts only when a pointer went down on the button itself and was
 * still there, or left it a moment ago at most; a click with no pointer behind it (a key, a switch, a screen reader:
 * `detail` 0) always counts. Pure, so every case runs in a Node test.
 * What breaks if it is removed? In such a browser the tap that wakes a resting header also opens the card over the
 * city, and the header can no longer be glanced at.
 */

/** When a pointer last went down on the header's button and when it last came up, left or was taken away (event stamps, ms); −1 for never. */
export interface HeaderPress { downAt: number; endAt: number }

/** A new record: no pointer has pressed the button. */
export const noHeaderPress = (): HeaderPress => ({ downAt: -1, endAt: -1 })

/** How long after its pointer came up or left a click is still that press's own, ms (the browser sends it within a frame or two). */
export const HEADER_CLICK_GRACE_MS = 400

/**
 * Whether a click at `clickAt` with the event's `detail` is the button's own: begun by a pointer on the button that is
 * still down there or ended within HEADER_CLICK_GRACE_MS, or made with no pointer at all.
 */
export function ownHeaderClick(press: Readonly<HeaderPress>, clickAt: number, detail: number): boolean {
  if (detail === 0) return true
  if (press.downAt < 0) return false
  return press.endAt < press.downAt || clickAt - press.endAt <= HEADER_CLICK_GRACE_MS
}
