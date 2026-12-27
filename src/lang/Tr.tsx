// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? Some lines draw a value apart from the words around it: a shop's or a person's name in a
 * <bdi> (so a name in another script keeps its own direction) and in bold. Each language puts that value where its
 * grammar wants it, so the wrapper cannot be written around a fixed spot in the sentence: <Tr> draws the line's parts
 * (store.ts trParts) and wraps each value by its name, wherever the language put it. The caller still calls useLang()
 * so a switch of language draws the line again.
 * What breaks if it is removed? A chip with a name in it (the HUD's shop, home and talk chips) would lose its <bdi> or
 * its bold in every language but the one its markup was written for.
 */
import { Fragment, type ReactNode } from 'react'
import type { Args } from './message.ts'
import { trParts, type MsgKey } from './store.ts'

/** How each value is drawn, by its name in the line: the text it became goes in. */
export type Wraps = Readonly<Record<string, (text: string) => ReactNode>>

export function Tr({ k, args, wrap }: { k: MsgKey; args?: Args; wrap?: Wraps }): ReactNode {
  return trParts(k, args).map((p, i) => {
    const drawn = typeof p === 'string' ? p : wrap?.[p.arg] ? wrap[p.arg](p.text) : p.text
    return <Fragment key={i}>{drawn}</Fragment>
  })
}
