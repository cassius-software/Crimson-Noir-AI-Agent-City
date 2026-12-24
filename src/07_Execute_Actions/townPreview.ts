// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the one place that decides whether the town preview is on for this visit. The
 * preview is two pieces that ship switched off until the owner has looked at them on a real phone: Sloane's tiles of
 * city figures ("The city now" on her card) and residents' names over the people beside you. One thing in the URL
 * turns both on, `?town=1`, for one visit; nothing is kept, and no button, key, menu or console command reads or
 * sets it. The page reads this once (App.tsx) and hands the answer down, so no other file looks at the address.
 * What breaks if it is removed? The two pieces have no switch: they would be on for everybody before anyone has
 * said yes to them, or nobody could ever see them.
 */

/** Whether the town preview is on for this visit: only with `?town=1`. Any other value, or none, is off. */
export function townPreview(q: URLSearchParams): boolean {
  return q.get('town') === '1'
}
