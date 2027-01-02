// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the evidence for the town preview's switch: off with no word in the URL, on only
 * with `?town=1`, off for every other value, and read from the first value when the link repeats it. It also pins
 * that the switch is one pure function of the address, with nothing kept between visits.
 * What breaks if it is removed? A slip in the switch could show an unapproved piece to every visitor, and nothing
 * would say so.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { townPreview } from './townPreview.ts'

const q = (s: string) => new URLSearchParams(s)

test('the town preview is off unless the link says ?town=1', () => {
  assert.equal(townPreview(q('')), false, 'off with nothing in the URL')
  assert.equal(townPreview(q('town=1')), true, 'on with ?town=1')
  assert.equal(townPreview(q('onboarding=0&town=1&fade=0')), true, 'on beside other switches')
  for (const v of ['0', '', 'on', 'true', 'yes', '2', '01', ' 1', '1 ', 'TOWN'])
    assert.equal(townPreview(q(`town=${encodeURIComponent(v)}`)), false, `off for town=${JSON.stringify(v)}`)
  assert.equal(townPreview(q('Town=1')), false, 'the key is lower case')
  assert.equal(townPreview(q('town=0&town=1')), false, 'the first value decides')
  assert.equal(townPreview(q('town=1&town=0')), true, 'the first value decides')
})

test('the switch keeps nothing: one pure function of the address', () => {
  const src = readFileSync(new URL('./townPreview.ts', import.meta.url), 'utf8')
  for (const word of ['localStorage', 'sessionStorage', 'window', 'document', 'navigator'])
    assert.equal(src.includes(word), false, `townPreview.ts does not touch ${word}`)
})
