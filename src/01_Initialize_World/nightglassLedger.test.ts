// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It holds the specification's account of the GPU back end (docs/nightglass.md, "The GPU
 * back end") to the browser check it describes: the ledger's table of approximations lists A1 to A26 once each, in
 * order, each with its rule, why the GPU differs, the tolerance the check uses and its scenes; every A-number a scene
 * of nightglassScenes.ts names in its rules has that scene in its row, and every scene a row lists names that
 * A-number; A12's row names every function WGSL_ACCURACY bounds; and the section names each deferral
 * nightglassCheck.ts keeps in a paragraph of its own, with its adapter in the sentence that names its scene, and the
 * words it waives.
 * What breaks if it is removed? A scene could lean on an approximation the ledger does not give it, a row could claim
 * a scene that no longer exercises it or no longer exists, WGSL_ACCURACY could bound a function the ledger does not
 * name, or a deferral could change, and the specification would go on describing a check that no longer runs as it
 * says.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { DEFERRED } from './nightglassCheck.ts'
import { WGSL_ACCURACY } from './nightglassCompare.ts'
import { SCENES } from './nightglassScenes.ts'

const SPEC = readFileSync(new URL('../../docs/nightglass.md', import.meta.url), 'utf8')
const FROM = SPEC.indexOf('\n## The GPU back end\n')
/** The section, from its heading to the next one of its level. */
const SECTION = FROM < 0 ? '' : SPEC.slice(FROM, SPEC.indexOf('\n## ', FROM + 1))
/** The rows of the approximation table: the cells of each line that starts with an A-number. */
const ROWS: readonly (readonly string[])[] = SECTION.split('\n').filter((l) => /^\| A\d+ \|/.test(l)).map((l) => l.split('|').slice(1, -1).map((c) => c.trim()))
/** The scenes a row names in its last cell ('-' for none). */
const scenesOf = (row: readonly string[]): readonly string[] => (row[4] === '-' ? [] : row[4].split(',').map((s) => s.trim()))

test('the specification has a section on the GPU back end, before its limits', () => {
  assert.ok(FROM >= 0, 'docs/nightglass.md has "## The GPU back end"')
  assert.ok(FROM < SPEC.indexOf('\n## Limits\n'), 'it comes before the limits')
})

test('the ledger lists A1 to A26 once each, in order, each with its rule, why the GPU differs, a tolerance and scenes', () => {
  assert.deepEqual(ROWS.map((r) => r[0]), Array.from({ length: 26 }, (_, i) => `A${i + 1}`))
  for (const r of ROWS) {
    assert.equal(r.length, 5, `${r[0]}: five cells`)
    for (const [i, what] of ['the rule', 'why the GPU differs', 'the tolerance', 'the scenes'].entries()) assert.notEqual(r[i + 1], '', `${r[0]}: ${what}`)
    for (const name of scenesOf(r)) assert.match(name, /^[a-z]+(-[a-z]+)*$/, `${r[0]}: a scene name, not "${name}"`)
  }
})

/** The A-numbers a scene names in its rules. */
const namedBy = (s: (typeof SCENES)[number]): ReadonlySet<number> => new Set(s.rules.flatMap((r) => [...r.matchAll(/\bA(\d+)\b/g)].map((m) => Number(m[1]))))

test('every A-number a scene of the browser check names has that scene in its ledger row, and only those scenes', () => {
  for (const s of SCENES) {
    for (const n of namedBy(s)) {
      const row = ROWS[n - 1]
      assert.ok(row !== undefined, `${s.name} names A${n}, which the ledger has no row for`)
      assert.ok(scenesOf(row).includes(s.name), `${s.name} names A${n}, and the ledger's row A${n} does not list it among its scenes (${row[4]})`)
    }
  }
  for (const row of ROWS) {
    const n = Number(row[0].slice(1))
    for (const name of scenesOf(row)) {
      const s = SCENES.find((x) => x.name === name)
      assert.ok(s !== undefined, `the ledger's row ${row[0]} lists ${name}, which is not a scene of the browser check`)
      assert.ok(namedBy(s).has(n), `the ledger's row ${row[0]} lists ${name}, which does not name ${row[0]} in its rules`)
    }
  }
})

test('A12 names every function WGSL_ACCURACY bounds', () => {
  const rule = ROWS[11][1]
  for (const fn of Object.keys(WGSL_ACCURACY)) assert.ok(rule.includes(`\`${fn}\``), `A12's rule does not name ${fn}`)
})

test('the section names each deferral the browser check keeps in a paragraph of its own: its scene, with its adapter in the same sentence, and the words it waives', () => {
  const paragraphs = SECTION.split(/\n\s*\n/).map((p) => p.replace(/\s+/g, ' ').trim())
  assert.ok(DEFERRED.length > 0, 'a deferral to describe; with none, say so in the section and here')
  for (const d of DEFERRED) {
    const own = paragraphs.filter((p) => /\bdeferral\b/.test(p) && p.includes(`\`${d.scene}\``))
    assert.equal(own.length, 1, `one paragraph tells of the deferral of ${d.scene}`)
    const text = own[0]
    const sentence = text.split(/(?<=\.) /).find((x) => x.includes(`\`${d.scene}\``)) ?? ''
    assert.match(sentence, d.adapter, `the sentence that names ${d.scene} names the adapter ${String(d.adapter)}: "${sentence}"`)
    const words = d.words.known.map(([w]) => w)
    assert.ok(text.includes(`words ${words.slice(0, -1).join(', ')}${words.length > 1 ? ' and ' : ''}${words[words.length - 1]}`), `the paragraph names words ${words.join(', ')} of ${d.scene}`)
  }
})
