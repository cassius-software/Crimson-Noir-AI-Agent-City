// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? The dials for an agent's nature (NatureEditor.tsx) are React on the wardrobe card
 * (Customizer.tsx), which no Node test can run, and what they promise lives in that wiring: they stand on the tab of
 * one of the player's own agents and never on the player's own; what they show is the nature in force, the name's own
 * until one is set; every press hands the roster one whole nature made by the pure rules (08_Swarm/nature.ts), never a
 * level or a number of the component's own; the dials are folded until asked for; and every control is a button in a
 * labelled group, so a finger, a mouse, a keyboard and switch scanning reach it. These are pins on the source,
 * read as text; what a browser must show is the smoke test's `desktop` and `lite` scenarios (tools/browser/smoke.mjs),
 * whose selectors are pinned here too.
 * What breaks if it is removed? An edit to the card could offer the dials for the player, or drop a refusal, with
 * every other test green.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { LEVELS } from '../08_Swarm/nature.ts'

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8')
/** A source's code: block comments and whole-line comments taken out, so a word in a comment is not taken for code. */
const code = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
const count = (text: string, part: string) => text.split(part).length - 1

const CARD = code(read('./Customizer.tsx'))
const DIALS = code(read('./NatureEditor.tsx'))
const SMOKE = read('../../tools/browser/smoke.mjs')
/** One top-level function of the card, from its name to the brace that closes it at the line's start. */
const fn = (name: string): string => {
  const from = CARD.indexOf(`function ${name}(`)
  assert.ok(from >= 0, `Customizer.tsx has ${name}`)
  return CARD.slice(from, CARD.indexOf('\n}\n', from))
}

test('the dials stand on the tab of one of the player\'s own agents, and nowhere the player\'s own look is', () => {
  assert.equal(count(CARD, '<NatureEditor'), 1, 'mounted once')
  const agent = fn('AgentEditor')
  assert.match(agent, /<NatureEditor name=\{id\.name\} nature=\{natureOfIdentity\(id\)\} own=\{id\.nature !== null\} onChange=\{lean\} /, 'the nature in force, and whether the player set it')
  assert.doesNotMatch(fn('LookEditor'), /nature/i, 'the player has no nature to set')
  assert.match(CARD, /: current && roster\n\s+\? <AgentEditor key=\{current\.name\} /, 'only an agent\'s tab draws that editor, one of its own for each agent')
})

test('a press goes to the roster, which validates and keeps it, and a refusal is shown', () => {
  assert.match(fn('AgentEditor'), /const lean = \(nature: Nature \| null\) => \{\n\s+try \{ roster\.set\(id\.name, 'nature', nature\); setRefused\(null\) \} catch \(e\) \{ setRefused\(e instanceof Error \? e\.message : String\(e\)\) \}\n\s+\}\n/)
  assert.match(fn('AgentEditor'), /\{refused && /)
  // The dials keep nothing of a nature themselves (whether they are open is their one state): no effect, storage or network.
  assert.deepEqual(DIALS.match(/use(?:State|Effect|Ref|Memo|LayoutEffect|Reducer|Context)\([^)]*\)/g), ['useState(false)'])
  assert.doesNotMatch(DIALS, /localStorage|sessionStorage|fetch\(|Date\b|Math\.random/)
})

test('the dials are folded until asked for, so the look below stays near and a keyboard or a switch steps past two buttons, not seventy', () => {
  assert.match(DIALS, /onClick=\{\(\) => setOpen\(!open\)\} aria-expanded=\{open\} aria-controls=\{dials\} /)
  assert.match(DIALS, /<div id=\{dials\} hidden=\{!open\} data-nature-dials>\n\s+\{open && \(/, 'folded, no dial is on the page for a key, a scan or a reader to walk through')
  const shut = DIALS.slice(0, DIALS.indexOf('{open && ('))
  assert.equal(count(shut, '<button'), 2, 'the name\'s own, and the fold')
  assert.match(shut, /data-nature-says/, 'what the nature reads as is there either way')
})

test('every press hands one whole nature, made by the pure rules or null for the name\'s own', () => {
  const handed = [...DIALS.matchAll(/onClick=\{\(\) => (?:onChange|put)\((.*?)\)\} /g)].map((m) => m[1])
  assert.deepEqual(handed, [
    'null',
    'withLevel(nature, i, level)',
    "withMindPart(nature, { outward: turn === 'outward' })",
    'withMindPart(nature, { first: faculty })',
    'withMindPart(nature, { second: faculty })',
    'withDrive(nature, n)',
    'withLead(nature, centre)',
    'withYear(nature, yearNamed(p, animal))',
    'withYear(nature, yearNamed(phase, a))',
    'withKeeps(nature, k)',
  ])
  assert.equal(count(DIALS, 'onClick='), handed.length + 1, 'the only other press is the fold')
  // Everything but the way back to the name's own goes through `put`, so a press on what is chosen already is no change.
  assert.match(DIALS, /const put = \(next: Nature\): void => \{ if \(next !== nature\) onChange\(next\) \}\n/)
  assert.deepEqual(DIALS.match(/onClick=\{\(\) => onChange\([^)]*\)/g), ['onClick={() => onChange(null)'])
})

test('every control is a button in a labelled group that says what is chosen, and nothing here is a list or a field', () => {
  assert.doesNotMatch(DIALS, /<(?:select|option|input|textarea|a|svg|img)\b/)
  const buttons = DIALS.match(/<button\b[^\n]*/g) ?? []
  assert.equal(buttons.length, 11)
  for (const b of buttons) {
    assert.match(b, /^<button (?:key=\{\w+\} )?type="button" /, b.slice(0, 80))
    assert.match(b, /role="radio" aria-checked=\{|aria-pressed=\{!own\}|aria-expanded=\{open\}/, b.slice(0, 80))
  }
  // A stop's marks are drawn; what a screen reader hears is its words.
  assert.match(DIALS, /aria-label=\{cap\(traitWord\(trait, level\)\)\}/)
  assert.match(DIALS, /<span aria-hidden="true">\{MARKS\[Math\.abs\(level\)\]\}<\/span>/)
  const groups = DIALS.match(/<div\b[^\n]*role="radiogroup"[^\n]*/g) ?? []
  assert.equal(groups.length, 9)
  for (const g of groups) assert.match(g, / aria-label=(?:"[^"]+"|\{`[^`]+`\})/, g.slice(0, 120))
})

test('a leaning\'s six stops stand on one row on the narrowest phone: a stop gives up its width there, never its height', () => {
  assert.match(DIALS, /const STOP = 'min-w-0! flex-1 rounded-full py-0\.5 text-\[12px\] @min-\[31rem\]:min-w-\[var\(--noir-hit\)\]! @min-\[31rem\]:flex-none @min-\[31rem\]:px-1\.5'/)
  assert.match(DIALS, /<div className=\{`@container mt-3 /, 'the card\'s own width decides, so a larger text size does too')
  const stop = (DIALS.match(/<button key=\{level\}[^\n]*/) ?? [''])[0]
  assert.match(stop, /className=\{`\$\{STOP\} \$\{pill\}`\}/, 'the pill still sets how tall it is (--noir-hit)')
  // Two halves side by side where the card has 12 rem of its own; under that each half stands under its own word.
  assert.match(DIALS, /const LEANING = 'grid grid-cols-1 [^']*@min-\[12rem\]:grid-cols-2 [^']*@min-\[31rem\]:grid-cols-\[5rem_auto_auto_1fr\]/)
  assert.match(DIALS, /\{SIDES\.map\(\(levels, high\) => \(\n\s*<Fragment key=\{levels\[0\]\}>\n\s*<span [^\n]*\{high \? POLES\[trait\]\.high : POLES\[trait\]\.low\}<\/span>\n\s*<div /)
  // The voice row above wraps on a phone, as every other row does, rather than pushing the whole tab sideways.
  assert.match(fn('AgentEditor'), /change\('voice', voiceText\) \}\} className="flex flex-wrap items-center gap-1\.5">/)
})

test('every stop there is can be reached: the rows, minds, drives, phases, animals and keepings come from the rules\' own lists', () => {
  for (const list of ['TRAITS.map(', 'SIDES.map(', 'levels.map(', 'TURNS.map(', 'FACULTIES.map(', 'secondsTo(mind.first).map(', 'centreDrives(centre).map(', 'PHASES.map(', 'ANIMALS.map(', 'KEEPS_SHORT.map(']) assert.equal(count(DIALS, list), 1, list)
  assert.equal(count(DIALS, 'CENTRES.map('), 2, 'the drives by centre, and which centre leads')
  assert.match(DIALS, /const SIDES = \[LEVELS\.slice\(0, 3\), LEVELS\.slice\(3\)\] as const\n/, 'both sides, three stops each')
  assert.match(DIALS, /const TURNS = \['outward', 'inward'\] as const\n/)
  assert.equal(LEVELS.length, 6)
})

test('the browser check presses what the dials draw: every selector it reads is an attribute here', () => {
  const asked = new Set([...SMOKE.matchAll(/\[(data-nature(?:-[a-z]+)*)[\]=]/g)].map((m) => m[1]))
  assert.ok(asked.size >= 12, `the browser check reads ${asked.size} of them`)
  for (const attr of asked) assert.match(DIALS, new RegExp(` ${attr}(?:=|>| )`), attr)
  for (const action of ['nature-name', 'nature-dials']) {
    assert.ok(DIALS.includes(`data-action="${action}"`), action)
    assert.ok(SMOKE.includes(`[data-action="${action}"]`), action)
  }
})
