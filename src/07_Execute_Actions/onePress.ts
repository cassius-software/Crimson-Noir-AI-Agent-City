// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? Some presses on the wardrobe card (Customizer.tsx) move what stands under the finger: Save
 * here becomes Wear, Replace and Delete, a deleted look's place folds to one line and the places after it move up, a
 * section opens and the one before it folds, and the card itself comes up over the button that opens it. The second
 * half of a double press then comes down on another look's Delete, in the field of a name, on a colour or on a preset,
 * and does what nobody asked. So a double press on such a button (the card marks its own data-once) is one press: a
 * second, soon after and where the first one was, is not heard, whatever stands there by then. A key or a pad presses
 * what has the focus instead of a spot: there the button's name says whether it is the same one, and the buttons of
 * one saved place share a name, since the focus goes from the one that leaves to the one that comes. Pure: the card
 * says when and where (the times are its own clock's).
 * What breaks if it is removed? Two quick taps on Delete, on a phone, delete two looks.
 */

/** A press within this many milliseconds of another is the second of a double press. */
export const DOUBLE_PRESS = 500
/** A finger comes down again within this of where it was, CSS px; the next place's button stands further off. */
export const SAME_SPOT = 40

/** Where a pointer presses, in the window's own px. */
export interface Spot { readonly clientX: number; readonly clientY: number }

/** The last press on a button that is pressed once, and whether the one after it is its double. */
export class OnePress {
  #at = -Infinity
  #name: string | null = null
  #x = NaN
  #y = NaN
  /** The pointer that is down came down as a second press: its click is not heard either, however long it is held. */
  #second = false

  #near(at: number, spot: Spot): boolean {
    return at - this.#at < DOUBLE_PRESS && Math.hypot(spot.clientX - this.#x, spot.clientY - this.#y) < SAME_SPOT
  }

  /** A pointer comes down at `spot`: whether that is heard. */
  down(at: number, spot: Spot): boolean {
    this.#second = this.#near(at, spot)
    return !this.#second
  }

  /**
   * A click on the button named `name` (null: on none that is pressed once), by a pointer at `spot`, or by a key, a pad
   * or a script (null): whether it is heard. One that is, on a named button, is the first of what may be a double.
   */
  click(at: number, name: string | null, spot: Spot | null): boolean {
    const second = (spot !== null && (this.#second || this.#near(at, spot))) || (name !== null && name === this.#name && at - this.#at < DOUBLE_PRESS)
    this.#second = false
    if (second) return false
    if (name !== null) {
      this.#at = at
      this.#name = name
      this.#x = spot?.clientX ?? NaN
      this.#y = spot?.clientY ?? NaN
    }
    return true
  }
}
