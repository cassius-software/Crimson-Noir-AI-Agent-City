// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? The language item wears a globe (our own drawing: a circle, its equator and two
 * meridians), so a player who cannot read the language the page is in can still find the item that changes it. It
 * takes the text's colour, and a screen reader skips it (the item's words say what it is).
 * What breaks if it is removed? The language item would be one line of words among others, in a language the player
 * may not read.
 */
import type { JSX } from 'react'

export function LanguageGlyph(): JSX.Element {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 16 16" width="14" height="14" className="me-2 inline-block shrink-0 align-[-2px]" fill="none" stroke="currentColor" strokeWidth="1.4">
      <circle cx="8" cy="8" r="6.3" />
      <path d="M1.7 8h12.6" />
      <ellipse cx="8" cy="8" rx="2.7" ry="6.3" />
    </svg>
  )
}
