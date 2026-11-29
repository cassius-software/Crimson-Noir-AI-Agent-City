// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the one rule for where Sloane's card (Concierge.tsx) offers the model its source
 * serves (siteModel.ts SiteModelHost) in a conversation, kept apart from siteModel.ts so the card imports a rule and
 * no code that fetches: in place of a reply when no model answered, and under one while the in-page model chosen or
 * in use is the model the source served before (siteModel.ts RETIRED), so a returning visitor whose page waits for
 * the button (siteAuto.ts: a Stop, tries that ended short, pages that closed mid-way) finds it while that former
 * model is the page's model file. It imports nothing.
 * What breaks if it is removed? The card could hide the button the page's own start says it waits for.
 */

/** Where the card offers the site's model: in place of a reply ('none'), under one ('former'), or not (null). */
export type SiteOffer = 'none' | 'former' | null

/**
 * Where Sloane's card offers the site's model (or the app's, or the launcher's) in a conversation whose reply is in
 * `state` (Concierge.tsx Talk): 'none', in place of a reply, when no model answered (as it always has); 'former',
 * under any other reply (said, slow, failed, held or stopped) while the in-page model chosen or in use is the
 * source's former model (`former`, the plain name siteModel.ts SiteModelHost former gives, or null), whichever brain
 * gave the reply; null otherwise (no reply yet, a reply on its way, a reply with `former` null, words the city
 * refused).
 */
export function siteOffer(state: string | undefined, former: string | null): SiteOffer {
  if (state === 'none') return 'none'
  if (former === null || state === undefined || state === 'waiting' || state === 'refused') return null
  return 'former'
}
