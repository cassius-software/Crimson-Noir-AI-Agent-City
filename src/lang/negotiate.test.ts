// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It pins negotiate.ts, how a device's list of languages becomes the page's catalog and
 * the tag its numbers are written in: exact tags first, then the same language in the same script, the device's order
 * kept, junk and hostile lists passed over, and a regional catalog never formatted as another region's.
 * What breaks if it is removed? A device asking for Canadian French could get English, a Serbian device in Cyrillic
 * could be handed a Latin catalog, or a list of a thousand tags could stall the start, with nothing failing.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { canonical, formatTagFor, MAX_ASKED, negotiate, partsOf } from './negotiate.ts'

test('canonical: tags in their canonical case, underscores read as hyphens, anything else null', () => {
  assert.equal(canonical('EN-us'), 'en-US')
  assert.equal(canonical('pt_br'), 'pt-BR')
  assert.equal(canonical(' fr '), 'fr')
  assert.equal(canonical('zh-hant-tw'), 'zh-Hant-TW')
  for (const junk of ['', ' ', 'e', 'english please', 'en--US', '../en', 'en-US;q=0.9', 'x'.repeat(80), '1234', '<b>']) assert.equal(canonical(junk), null, junk)
  assert.equal(canonical(42 as unknown as string), null, 'a list from a webview may hold anything')
})

test('partsOf: the likely script filled in, or the subtags as written', () => {
  assert.deepEqual(partsOf('fr'), { language: 'fr', script: 'Latn', region: 'FR' })
  assert.deepEqual(partsOf('pt-BR'), { language: 'pt', script: 'Latn', region: 'BR' })
  assert.deepEqual(partsOf('sr-Cyrl'), { language: 'sr', script: 'Cyrl', region: 'RS' })
  assert.equal(partsOf('zh-TW').script, 'Hant')
  assert.equal(partsOf('zh-CN').script, 'Hans')
})

test('negotiate: an exact tag first, then the same language in a compatible script, in the device\'s order', () => {
  const offered = ['en', 'fr', 'es', 'pt-BR', 'de']
  assert.deepEqual(negotiate(['fr-CA', 'en'], offered), { tag: 'fr', asked: 'fr-CA' })
  assert.deepEqual(negotiate(['de-AT'], offered), { tag: 'de', asked: 'de-AT' })
  assert.deepEqual(negotiate(['pt-br'], offered), { tag: 'pt-BR', asked: 'pt-BR' }, 'exact, whatever the case')
  assert.deepEqual(negotiate(['pt-PT'], offered), { tag: 'pt-BR', asked: 'pt-PT' }, 'the nearest Portuguese there is')
  assert.deepEqual(negotiate(['ja', 'es-MX', 'en'], offered), { tag: 'es', asked: 'es-MX' }, 'the first one the page has')
  assert.deepEqual(negotiate(['en_GB'], offered), { tag: 'en', asked: 'en-GB' })
  assert.equal(negotiate(['ja', 'ko', 'zz-not-a-tag'], offered), null)
  assert.equal(negotiate([], offered), null)
  // A script the catalog is not written in is not the same language to a reader.
  assert.equal(negotiate(['sr-Latn'], ['sr-Cyrl']), null)
  assert.equal(negotiate(['zh-TW'], ['zh-Hans']), null)
  assert.deepEqual(negotiate(['zh-TW'], ['zh-Hans', 'zh-Hant']), { tag: 'zh-Hant', asked: 'zh-TW' })
  assert.deepEqual(negotiate(['sr'], ['sr-Cyrl']), { tag: 'sr-Cyrl', asked: 'sr' }, 'Serbian is Cyrillic by default')
})

test('negotiate reads at most MAX_ASKED of a device\'s tags, and passes over junk', () => {
  const long = [...Array.from({ length: MAX_ASKED }, () => 'ja'), 'fr']
  assert.equal(negotiate(long, ['fr']), null, 'the seventeenth tag is not read')
  assert.deepEqual(negotiate(['', '!!', 'de'], ['de']), { tag: 'de', asked: 'de' })
  const hostile = Array.from({ length: 100_000 }, (_, i) => `x${i}`)
  const t = performance.now()
  assert.equal(negotiate(hostile, ['fr']), null)
  assert.ok(performance.now() - t < 500, 'a hostile list is cut, not walked')
})

test('formatTagFor: the device\'s own region for a catalog of the same language, never another region\'s for a regional catalog', () => {
  assert.equal(formatTagFor('fr', ['fr-CA', 'en']), 'fr-CA', 'Canadian numbers and a Canadian <html lang>')
  assert.equal(formatTagFor('en', ['en-GB']), 'en-GB')
  assert.equal(formatTagFor('en', ['ja', 'en-IN']), 'en-IN', 'the first tag in the catalog\'s language')
  assert.equal(formatTagFor('de', ['fr-CH']), 'de', 'another language: the catalog\'s own tag')
  assert.equal(formatTagFor('pt-BR', ['pt-PT']), 'pt-BR', 'Brazilian Portuguese is not formatted as Portugal\'s')
  assert.equal(formatTagFor('pt-BR', ['pt-br']), 'pt-BR')
  assert.equal(formatTagFor('en-XA', ['en-US']), 'en-XA', 'the pseudo-locale keeps its own tag')
  assert.equal(formatTagFor('fr', []), 'fr')
  assert.equal(formatTagFor('fr', ['not a tag', 'fr-BE']), 'fr-BE')
})
