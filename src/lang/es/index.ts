// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It gathers the Spanish (written for Latin America) namespaces into one catalog (../catalogs.ts registers it).
 * What breaks if it is removed? Spanish (written for Latin America) would not be offered.
 */
import type { Catalog } from '../catalog.ts'
import { act } from './act.ts'
import { controls } from './controls.ts'
import { home } from './home.ts'
import { hud } from './hud.ts'
import { lang } from './lang.ts'
import { looks } from './looks.ts'
import { menu } from './menu.ts'
import { onboarding } from './onboarding.ts'
import { shop } from './shop.ts'
import { sloane } from './sloane.ts'
import { walk } from './walk.ts'
import { wardrobe } from './wardrobe.ts'

export const ES = { act, controls, home, hud, lang, looks, menu, onboarding, shop, sloane, walk, wardrobe } as const satisfies Catalog
