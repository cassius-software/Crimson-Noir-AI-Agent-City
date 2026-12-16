// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? Every overlay of the page is laid out in CSS pixels, so on a window larger than a
 * 1920 by 1080 screen (a 1440p or 4K monitor the system does not scale, a wall display) the HUD and the cards kept
 * their pixel size and shrank into the corners of the picture: at 3840 by 2160 each was half as large, against the
 * screen, as at 1920 by 1080. This is the one rule that fits the interface to the screen: above
 * the base size the overlays are drawn as on a 1920 by 1080 screen and enlarged to fill the window's tighter side,
 * so the interface keeps the share of the picture it has there. It is a factor on the text size
 * (access.ts scale): the page writes scale times this onto --ui-zoom, so a person's 150 % is 150 % of the size that
 * fits their screen, and every length the overlays already divide by --ui-zoom holds.
 * At or under the base size the factor is 1: a laptop, a tablet and a phone are as they were (a phone's own controls
 * are sized by the touch layout's ladder, touchLayout.ts). A television is not known from a monitor here: the
 * browser says nothing of how far away the viewer sits, so a 1080p television gets a desk's sizes.
 * What it leaves alone: the touch buttons (TouchControls.tsx) and the on-screen keyboard's own keys (ScreenKeys.tsx)
 * are in no zoomed layer and keep their size in CSS px on a larger screen too, as they do under a larger text size
 * (the keyboard's folded chip is in one, and the legend it shows a pad is enlarged by up to 1.25: index.css). The
 * page cannot tell a larger screen from a denser one; on a denser one they are small against the picture, as before.
 * What follows from reading the window in CSS px: above the base the browser's own zoom, out or in, changes the
 * count of CSS px and so the factor by as much the other way, and what the factor enlarges keeps its size on the
 * screen until the zoom passes the factor (200 % in a 3840 by 2160 window, 133 % in a 2560 by 1440 one). The text
 * size is the setting that enlarges it at once.
 * What breaks if it is removed? On a 4K screen the interface is half the size, in the picture, that it is at 1080p.
 */

/** The screen the overlays are designed on, CSS px, and how far the factor may go (an 8K wall is 4). */
export const SCREEN_FIT = Object.freeze({ width: 1920, height: 1080, max: 4 })

/**
 * The factor for a window of `width` by `height` CSS px: the smaller of its two ratios to the base screen, never
 * under 1 nor over SCREEN_FIT.max, cut (never rounded up) to three decimals. A size that is no number (a window
 * not yet laid out) is 1. So above the base the overlays' own layout box, the window divided by the factor, is never
 * smaller than 1920 by 1080: until the factor reaches its most it is the base on the window's tighter side, within
 * two pixels (what the cut leaves), and more on the other.
 */
export function screenFactor(width: number, height: number): number {
  if (!Number.isFinite(width) || !Number.isFinite(height)) return 1
  const f = Math.min(width / SCREEN_FIT.width, height / SCREEN_FIT.height)
  if (!(f > 1)) return 1
  return Math.floor(Math.min(f, SCREEN_FIT.max) * 1000) / 1000
}

/** The overlays' zoom: the text size (percent) times the screen's factor, as --ui-zoom carries it (no float dust). */
export function uiZoom(scale: number, fit: number): number {
  return Math.round((scale / 100) * fit * 1e5) / 1e5
}
