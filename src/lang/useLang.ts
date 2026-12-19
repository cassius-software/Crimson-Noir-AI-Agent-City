// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? A component that shows words from the catalogs calls useLang() once, so it draws again
 * when the player switches language (store.ts onLang). It returns the language in use. A plain .ts file (no JSX), so
 * a Node test can import it.
 * What breaks if it is removed? A switch of language would show only on the next unrelated redraw, item by item.
 */
import { useSyncExternalStore } from 'react'
import { activeLang, onLang, type LangState } from './store.ts'

export function useLang(): LangState {
  return useSyncExternalStore(onLang, activeLang, activeLang)
}
