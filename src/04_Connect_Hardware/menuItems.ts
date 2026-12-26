// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the one list of the keyboard's one-key actions that a phone's touch Menu
 * (TouchControls.tsx MenuSheet) and a pad's menu (07_Execute_Actions/PadMenu.tsx) both draw, so the two never drift
 * apart: the console, the progress card, the Garage, the model file, the clock, ghost view, rain mode, the microphone,
 * the headset, high contrast, solid glass, the text size, the quiet screen's switch, the language and the HUD. Their
 * words come from the catalogs (src/lang/en/menu.ts and each language's), read as the menu is drawn, so a switch of
 * language redraws them.
 * What breaks if it is removed? Both menus lose their items.
 */
import type { Input } from './input.ts'
import type { TouchMenuHost } from './TouchControls.tsx'
import { languageName, tr } from '../lang/store.ts'

/**
 * One of the Menu's items. `id` names it whatever its words in whatever language (React's key, so a press that
 * changes its words, the text size or the language, keeps the same button with its focus and the scan's place; and
 * the hook a page's styles and checks find it by, data-menu-item). `keep` leaves the menu open after it (another
 * hour on the clock); `gesture` marks an item the browser only allows inside a person's own press (a file picker, a
 * headset session), which a pad's button is not (the pad's menu, PadMenu.tsx, says so); `icon` marks the language
 * item with a globe, which a player who cannot read the language in use can still find.
 */
export interface MenuItem { id: string; label: string; on?: boolean; run: () => void; keep?: boolean; gesture?: boolean; icon?: 'language' }

/** An item's words as a menu shows them: a switch with its state ("Ghost view · On"), in the language in use. */
export function menuText(it: Pick<MenuItem, 'label' | 'on'>): string {
  return it.on === undefined ? it.label : tr('menu.state', { item: it.label, on: it.on ? 'yes' : 'no' })
}

/**
 * The Menu's items: the keyboard's one-key actions, for a phone's touch Menu and a pad's menu (PadMenu.tsx) alike, so
 * the two never drift apart. Each runs its action at once; neither engages the touch controls (the touch sheet does
 * that itself, for its own taps).
 */
export function menuItems(host: TouchMenuHost, input: Pick<Input, 'press'>): MenuItem[] {
  return [
    { id: 'console', label: tr('menu.console'), run: host.onConsole },
    // The progress card (07_Execute_Actions/ProgressCard.tsx): the standing, the skills, Train and Reroll with no console.
    ...(host.onProgress ? [{ id: 'progress', label: tr('menu.progress'), run: host.onProgress }] : []),
    // The Garage's card, at the wheel: a pad has no key for it.
    ...(host.onGarage ? [{ id: 'garage', label: tr('menu.garage'), run: host.onGarage }] : []),
    ...(host.onModelFile ? [{ id: 'model-file', label: tr('menu.modelFile'), run: host.onModelFile, gesture: true }] : []),
    { id: 'clock-back', label: tr('menu.clockBack'), run: () => input.press('timeBack'), keep: true },
    { id: 'clock-forward', label: tr('menu.clockForward'), run: () => input.press('timeForward'), keep: true },
    { id: 'ghost', label: tr('menu.ghost'), on: host.ghost, run: () => input.press('ghost') },
    { id: 'rain', label: tr('menu.rain'), on: host.rain, run: () => input.press('matrix') },
    // The microphone: the same press as V and the right stick's click (the engine hands it to the host's switch).
    { id: 'mic', label: tr('menu.mic'), on: host.mic === true, run: () => input.press('mute') },
    ...(host.onHeadset ? [{ id: 'headset', label: tr('menu.headset'), on: host.headset === true, run: host.onHeadset, gesture: true }] : []),
    // Accessibility (access.ts): the three settings most wanted on a phone; the rest is the console's `access`.
    ...(host.onContrast ? [{ id: 'contrast', label: tr('menu.contrast'), on: host.contrast === true, run: host.onContrast }] : []),
    ...(host.onSolidGlass ? [{ id: 'solid-glass', label: tr('menu.solidGlass'), on: host.solidGlass === true, run: host.onSolidGlass }] : []),
    ...(host.onTextScale ? [{ id: 'text-size', label: tr('menu.textSize', { size: host.textScale ?? 100 }), run: host.onTextScale, keep: true }] : []),
    // The quiet screen (07_Execute_Actions/idleFade.ts): the interface rests, faded, while nothing needs it.
    ...(host.onFade ? [{ id: 'auto-fade', label: tr('menu.autoFade'), on: host.fade === true, run: host.onFade }] : []),
    // The language (src/lang/browser.ts cycleLanguage): Auto, then each language in turn; open while it cycles.
    ...(host.onLanguage ? [{ id: 'language', label: tr('menu.language', { name: languageName() }), run: host.onLanguage, keep: true, icon: 'language' as const }] : []),
    { id: 'hud', label: tr('menu.hud', { shown: host.hudVisible ? 'yes' : 'no' }), run: host.onHud },
  ]
}
