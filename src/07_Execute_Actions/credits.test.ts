// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It holds the credits (credits.ts) and their card (CreditsCard.tsx) to what the surveyed
 * region's three licences ask: the region every build carries (world/pilot.region.json.gz) prints each licence's own
 * statement word for word, with the sources its line names and the address of the licence's page, keeps its other
 * lines, and says it was not endorsed and is not a survey; a line already written with its address keeps it; on the
 * generated metropolis and the procedural city, whose own lines name no licence, the same three statements follow,
 * because the build carries the region there too. Every address is written without its scheme, as words: the page names
 * no address off this machine (10_Network/airgap.test.ts reads every source for one). The card, which Node cannot render, is read as source as the other wiring tests do: a dialog
 * that prints every line with its address as selectable words and links nowhere, closes on Esc and its button, keeps
 * the city's keys from the city while open, and the page opens it from `?credits` and from the welcome card's fine
 * print in every build.
 * What breaks if it is removed? A credit could lose its licence's words or its address, and nobody would notice.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { gunzipSync } from 'node:zlib'
import { CREDIT_WORDS, LICENCES, creditLine, creditsAsked, creditsOf } from './credits.ts'
import { METRO } from '../01_Initialize_World/lakefrontPack.ts'

const root = new URL('../../', import.meta.url)
const pilot = JSON.parse(gunzipSync(readFileSync(new URL('world/pilot.region.json.gz', root))).toString('utf8')) as { attribution: string[] }

test('the region every build carries prints each licence\'s own statement with its sources and its address, its other lines as they are, and both notices', () => {
  const c = creditsOf(pilot)
  assert.equal(c.title, 'Map data')
  assert.equal(c.intro, CREDIT_WORDS.surveyed)
  assert.deepEqual(c.lines, [
    { text: 'Contains information licensed under the Open Government Licence – Ontario. (Ontario Road Network; Ontario Hydro Network.)', address: 'www.ontario.ca/page/open-government-licence-ontario' },
    { text: 'Contains information licensed under the Open Government Licence – Canada. (Statistics Canada, Open Database of Buildings.)', address: 'open.canada.ca/en/open-government-licence-canada' },
    { text: 'Contains information licensed under the Open Government Licence – Toronto.', address: 'www.toronto.ca/city-government/data-research-maps/open-data/open-data-licence/' },
    { text: 'Geometry only: every name in this region is fictional, and no source endorses this product.' },
  ])
  assert.deepEqual(c.notice, [
    'No government and no data provider has endorsed, reviewed or approved this product.',
    'The map is not a survey, is not complete or current, and must not be used for navigation or for any safety-critical purpose.',
  ])
  // Every licence the region's data comes under is credited, once.
  for (const l of LICENCES) assert.equal(c.lines.filter((x) => x.address === l.address).length, 1, l.statement)
})

test('a line already written with its address, or with a hyphen for the dash, gives the same statement; another licence\'s line keeps its words and its address', () => {
  const written = [
    'Contains information licensed under the Open Government Licence – Ontario. (Ontario Road Network; Ontario Hydro Network.) https://www.ontario.ca/page/open-government-licence-ontario',
    'Contains information licensed under the Open Government Licence - Canada. (Statistics Canada, Open Database of Buildings, version 3.0.) https://open.canada.ca/en/open-government-licence-canada',
    'Contains information licensed under the Open Government Licence – Toronto. (City of Toronto building outlines, received through the Open Database of Buildings.) https://www.toronto.ca/city-government/data-research-maps/open-data/open-data-licence/',
    'Data provided by a municipality, under the Creative Commons by 4.0 licence; changes were made. https://creativecommons.org/licenses/by/4.0/',
  ]
  const c = creditsOf({ attribution: written })
  assert.deepEqual(c.lines.map((l) => l.text), [
    'Contains information licensed under the Open Government Licence – Ontario. (Ontario Road Network; Ontario Hydro Network.)',
    'Contains information licensed under the Open Government Licence – Canada. (Statistics Canada, Open Database of Buildings, version 3.0.)',
    'Contains information licensed under the Open Government Licence – Toronto. (City of Toronto building outlines, received through the Open Database of Buildings.)',
    'Data provided by a municipality, under the Creative Commons by 4.0 licence; changes were made.',
  ])
  assert.deepEqual(c.lines.map((l) => l.address), [...LICENCES.map((l) => l.address), 'creativecommons.org/licenses/by/4.0/'])
  // The same licence twice is credited once, and the two its map does not name follow it; an address alone is its own
  // text; a blank line is dropped; an address is printed without its scheme, http or https, and without the stop after it.
  const one = creditsOf({ attribution: [written[0], written[0], ' '] })
  assert.equal(one.intro, CREDIT_WORDS.surveyed)
  assert.deepEqual(one.lines.map((l) => l.address), [LICENCES[0].address, undefined, LICENCES[1].address, LICENCES[2].address])
  assert.deepEqual(creditLine('https://example.org/terms'), { text: 'example.org/terms' })
  assert.deepEqual(creditLine('Terms at http://example.org/terms.'), { text: 'Terms at', address: 'example.org/terms' })
  assert.deepEqual(creditLine('Plain words, no licence.'), { text: 'Plain words, no licence.' })
  for (const l of LICENCES) assert.match(l.address, /^(?:www|open)\.[a-z.]+\.ca\/[^:]*$/)
  for (const line of creditsOf({ attribution: written }).lines) assert.doesNotMatch(`${line.text} ${line.address}`, /:\/\//)
})

test('a generated map keeps its own lines, and the statements of the surveyed region the build carries all the same follow them', () => {
  const carried = [{ text: CREDIT_WORDS.carried }, ...LICENCES.map((l) => ({ text: l.statement, address: l.address }))]
  const metro = creditsOf({ attribution: [...METRO.attribution] })
  assert.equal(metro.intro, '')
  assert.deepEqual(metro.lines, [...METRO.attribution.map((text) => ({ text })), ...carried])
  const city = creditsOf(null)
  assert.equal(city.intro, '')
  assert.deepEqual(city.lines, [{ text: CREDIT_WORDS.procedural }, ...carried])
  assert.deepEqual(LICENCES.map((l) => l.statement), [
    'Contains information licensed under the Open Government Licence – Ontario.',
    'Contains information licensed under the Open Government Licence – Canada.',
    'Contains information licensed under the Open Government Licence – Toronto.',
  ])
  // Whatever map is open: each licence once, and both notices.
  for (const c of [metro, city, creditsOf(pilot)]) {
    for (const l of LICENCES) assert.equal(c.lines.filter((x) => x.address === l.address && x.text.startsWith(l.statement)).length, 1, l.statement)
    assert.deepEqual(c.notice, [CREDIT_WORDS.endorsed, CREDIT_WORDS.survey])
  }
  // The build does carry the region: vite.config.ts embeds the pack in every mode, and the card's words rest on it.
  assert.match(readFileSync(new URL('vite.config.ts', root), 'utf8'), /return regionModule\(mode, readFileSync\(file\)\)/)
  assert.ok(creditsAsked('?credits') && creditsAsked('?map=lakefront&credits=1') && !creditsAsked('?soundcheck') && !creditsAsked(''))
})

test('the card prints every line with its address as words and links nowhere, closes on Esc and its button, holds the keys while open, and the page opens it from ?credits and the welcome card', () => {
  const card = readFileSync(new URL('src/07_Execute_Actions/CreditsCard.tsx', root), 'utf8')
  assert.match(card, /role="dialog"/)
  assert.match(card, /aria-modal="true"/)
  assert.match(card, /credits\.lines\.map\(/)
  assert.match(card, /credits\.notice\.map\(/)
  assert.match(card, /<span data-credit-address="" className="[^"]*\bselect-text\b[^"]*">\n\s+\{line\.address\}/)
  assert.doesNotMatch(card, /<a\b|\bhref=|\btarget=|window\.open/, 'no link: the page names no address off this machine')
  assert.match(card, /e\.key === 'Escape'/)
  assert.match(card, /window\.addEventListener\('keydown', guard, true\)/)
  assert.match(card, /window\.removeEventListener\('keydown', guard, true\)/)
  assert.match(card, /document\.exitPointerLock\(\)/)
  // The focus stays with it: Tab does not leave its one control, what asks for the focus behind it waits until it goes,
  // and a press on its words focuses the card, so that a copy of them is no key for the page to swallow.
  assert.match(card, /if \(e\.key !== 'Tab' && inside\(e\.target\)\) return\n/)
  assert.match(card, /document\.addEventListener\('focusin', hold, true\)/)
  assert.match(card, /document\.removeEventListener\('focusin', hold, true\)/)
  assert.match(card, /if \(e\.target instanceof Element\) next = e\.target\n\s+close\.current\?\.focus\(\)/)
  assert.match(card, /if \(next instanceof HTMLElement && next\.isConnected\) next\.focus\(\{ preventScroll: true \}\)/)
  assert.match(card, /<div tabIndex=\{-1\} className="noir-glass-card /)
  assert.match(card, /data-credits="close"/)
  const app = readFileSync(new URL('src/App.tsx', root), 'utf8')
  assert.match(app, /useState\(\(\) => creditsAsked\(window\.location\.search\)\)/)
  assert.match(app, /setMapCredits\(creditsOf\(region\)\)/)
  assert.match(app, /\{creditsOpen && !soundCheck && <CreditsCard credits=\{mapCredits\} onClose=\{closeCredits\} \/>\}/, 'one card at a time: each holds the focus')
  assert.match(app, /onCredits=\{openCredits\}/)
  const concierge = readFileSync(new URL('src/07_Execute_Actions/Concierge.tsx', root), 'utf8')
  // The fine print shows the way in wherever it shows the ORC Notice: on the card and in the full list.
  assert.equal(concierge.match(/data-notice="orc"/g)?.length, 2)
  assert.equal(concierge.match(/\{orc\}/g)?.length, 2)
  assert.match(concierge, /const orc = <>\{ORC_AFTER === undefined \? ORC_NOTICE : [^\n]*\}\{creditsLink\}<\/>\n/)
  assert.match(concierge, /const creditsLink = onCredits \? [^\n]*onClick=\{onCredits\}[^\n]*data-credits="open">Map credits<\/button><\/> : null\n/)
})
