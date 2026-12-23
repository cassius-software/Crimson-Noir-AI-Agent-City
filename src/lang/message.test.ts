// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It pins message.ts, the grammar every translated line is written in: values, numbers in
 * each language's digits, plurals by the language's own forms (Intl.PluralRules), selects, `#`, the errors a broken
 * line raises (with where it broke), and the promises the callers lean on: a missing value shows as `{name}`, a value
 * with no branch takes `other`, adjacent text is joined, and formatting a value never throws.
 * What breaks if it is removed? A grammar change that drops a plural form, shows a value in the wrong digits or
 * throws at a player's press would pass unseen until someone read the page in that language.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { argsOf, compiled, format, formatNumber, formatParts, MAX_DEPTH, MessageError, parse, pluralsOf, wordsOf } from './message.ts'

test('text and values: a string as it is, a number in the language\'s digits, a missing value shown by its name', () => {
  assert.equal(format('en', 'Console'), 'Console')
  assert.equal(format('en', 'Language · {name}', { name: 'Français' }), 'Language · Français')
  assert.equal(format('en', '{a} and {b}', { a: 'one' }), 'one and {b}', 'a forgotten value is seen, not silently empty')
  assert.equal(format('en', '{n}', { n: 1234.5 }), '1,234.5')
  assert.equal(format('de', '{n}', { n: 1234.5 }), '1.234,5')
  assert.equal(format('en', 'it\'s {who}\'s', { who: 'Sloane' }), 'it\'s Sloane\'s', 'an apostrophe is an ordinary character')
})

test('numbers: integer rounds, percent multiplies, a value that is not a number is written as it came', () => {
  assert.equal(format('en', 'Text size {size, number, integer} %', { size: 125 }), 'Text size 125 %')
  assert.equal(format('en', '{n, number, integer}', { n: 2.6 }), '3')
  assert.equal(format('en', '{n, number, percent}', { n: 0.5 }), '50%')
  assert.match(format('fr', '{n, number, percent}', { n: 0.5 }), /^50[\u00a0\u202f]%$/u, 'French puts a no-break space before % (which one follows the engine\'s Unicode data)')
  assert.equal(format('en', '{n, number}', { n: '12' }), '12', 'a numeric string is a number')
  assert.equal(format('en', '{n, number}', { n: 'many' }), 'many')
  assert.equal(format('en', '{n, number}', { n: '' }), '')
  assert.equal(format('en', '{n, number}', { n: Number.NaN }), 'NaN')
  assert.equal(format('en', '{n, number}', {}), '{n}')
})

test('fixed decimals: ICU\'s ::.0 and ::.00 keep exactly one or two, in the language\'s digits; exact keeps every digit', () => {
  assert.equal(format('en', '{d, number, ::.00} km', { d: 2.5 }), '2.50 km')
  assert.equal(format('en', '{d, number, ::.00} km', { d: 1234.567 }), '1,234.57 km')
  assert.equal(format('en', '{ms, number, ::.0} ms', { ms: 16.66 }), '16.7 ms')
  assert.equal(format('de', '{d, number, ::.00}', { d: 0.5 }), '0,50')
  assert.equal(format('en', '{d, number,  ::.0 }', { d: 3 }), '3.0', 'blanks around the skeleton')
  assert.equal(formatNumber('en', 0.0625, 'exact'), '0.0625')
  assert.equal(formatNumber('fr', 0.0625, 'exact'), '0,0625')
  assert.equal(formatNumber('en', 0.1, 'exact'), '0.1', 'the shortest digits that are the number')
  assert.equal(formatNumber('en', Number.NaN), 'NaN', 'not a number: written as it came')
})

test('plurals take the language\'s own forms; =N first; # is the number; a missing or odd value takes other', () => {
  const line = '{n, plural, =0 {no lines} one {# line} other {# lines}}'
  assert.equal(format('en', line, { n: 0 }), 'no lines')
  assert.equal(format('en', line, { n: 1 }), '1 line')
  assert.equal(format('en', line, { n: 2 }), '2 lines')
  assert.equal(format('en', line, { n: 1000 }), '1,000 lines')
  assert.equal(format('en', line, {}), '# lines', 'no value: other, and # stays as written')
  assert.equal(format('en', line, { n: 'some' }), 'some lines', 'a word: other, written as it came')
  // French counts 0 and 1.5 as one; English does not.
  const fr = '{n, plural, one {# ligne} other {# lignes}}'
  assert.equal(format('fr', fr, { n: 0 }), '0 ligne')
  assert.equal(format('fr', fr, { n: 1.5 }), '1,5 ligne')
  assert.equal(format('fr', fr, { n: 2 }), '2 lignes')
  // Polish has few and many: the branches a translator gives are the ones the rules pick.
  const pl = '{n, plural, one {# plik} few {# pliki} many {# plików} other {# pliku}}'
  assert.deepEqual([1, 2, 5, 22, 1.5].map((n) => format('pl', pl, { n })), ['1 plik', '2 pliki', '5 plików', '22 pliki', '1,5 pliku'])
  // Arabic has all six forms.
  const ar = '{n, plural, zero {z} one {o} two {t} few {f} many {m} other {x}}'
  assert.deepEqual([0, 1, 2, 3, 11, 100].map((n) => format('ar', ar, { n })), ['z', 'o', 't', 'f', 'm', 'x'])
})

test('select: the branch named by the value, else other; # belongs to a plural\'s own branches only, as in ICU', () => {
  const hud = '{shown, select, yes {Hide HUD} other {Show HUD}}'
  assert.equal(format('en', hud, { shown: 'yes' }), 'Hide HUD')
  assert.equal(format('en', hud, { shown: 'no' }), 'Show HUD')
  assert.equal(format('en', hud, {}), 'Show HUD')
  const state = '{item} · {on, select, yes {On} other {Off}}'
  assert.equal(format('en', state, { item: 'Ghost view', on: 'yes' }), 'Ghost view · On')
  const nested = '{n, plural, one {{kind, select, car {# car} other {# thing}}} other {{kind, select, car {# cars} other {# things}}}}'
  // A # inside a select nested in a plural is text (the catalog test refuses a # anywhere but a plural's own branch).
  assert.equal(format('en', nested, { n: 3, kind: 'car' }), '# cars')
  const outer = '{n, plural, one {# {kind, select, car {car} other {thing}}} other {# {kind, select, car {cars} other {things}}}}'
  assert.equal(format('en', outer, { n: 3, kind: 'car' }), '3 cars')
  assert.equal(format('en', outer, { n: 1, kind: 'dog' }), '1 thing')
  assert.equal(format('en', '{k, select, a {#} other {x}}', { k: 'a' }), '#', 'outside a plural # is text')
})

test('parts name each value\'s text and join adjacent text, so a caller can wrap a value', () => {
  assert.deepEqual(formatParts('en', '{choose} choose · {close} close', { choose: 'A', close: 'B' }), [
    { arg: 'choose', text: 'A' }, ' choose · ', { arg: 'close', text: 'B' }, ' close',
  ])
  assert.deepEqual(formatParts('en', 'a{x, select, y {b} other {c}}d', { x: 'y' }), ['abd'])
  assert.deepEqual(formatParts('en', '{n, number}', { n: 5 }), [{ arg: 'n', text: '5' }])
  assert.deepEqual(formatParts('en', ''), [])
})

test('a broken line throws MessageError with where it broke; formatting a value never throws', () => {
  const bad: [string, RegExp][] = [
    ['a } b', /unmatched \}/],
    ['a {b', /expected/],
    ['{n, plural, one {x}}', /'other' is required/],
    ['{n, select, yes {x}}', /'other' is required/],
    ['{n, plural, single {x} other {y}}', /unknown plural form 'single'/],
    ['{n, plural, one {x} one {y} other {z}}', /given twice/],
    ['{n, date}', /unknown type 'date'/],
    ['{n, number, currency}', /unknown number style 'currency'/],
    ['{n, number, ::.000}', /unknown number skeleton '::\.000'/],
    ['{n, number, ::percent}', /unknown number skeleton/],
    ['{n, plural, other {x}', /unclosed|expected/],
    ['{}', /expected/],
    ['{a b}', /expected/],
  ]
  for (const [src, why] of bad) {
    assert.throws(() => parse(src), (e: unknown) => e instanceof MessageError && why.test(e.message) && typeof e.at === 'number' && e.at >= 0 && e.at <= src.length, src)
  }
  let deep = 'x'
  for (let i = 0; i < MAX_DEPTH + 1; i++) deep = `{v${i}, select, a {${deep}} other {y}}`
  assert.throws(() => parse(deep), /nest more than/)
  let fine = 'x'
  for (let i = 0; i < MAX_DEPTH; i++) fine = `{v${i}, select, a {${fine}} other {y}}`
  assert.doesNotThrow(() => parse(fine))
  // A value of any shape, in any tag, formats.
  for (const v of [0, -1, 1e21, Number.POSITIVE_INFINITY, '', 'x', '١٢']) {
    assert.doesNotThrow(() => format('en', '{n} {n, number} {n, number, percent} {n, plural, one {#} other {#}}', { n: v }), String(v))
  }
  assert.equal(format('not a tag!', '{n, number}', { n: 1000 }), '1,000', 'a tag the engine refuses formats as English')
})

test('the readers the catalog test uses: values, plurals and words', () => {
  const src = '{item}: {n, plural, one {# {kind}} other {# {kind}s}} {on, select, yes {On} other {Off}}'
  assert.deepEqual(argsOf(src), ['item', 'kind', 'n', 'on'])
  assert.deepEqual(pluralsOf(src), [{ name: 'n', keys: ['one', 'other'] }])
  assert.deepEqual(wordsOf(src), [': ', ' ', ' ', 's', ' ', 'On', 'Off'])
  assert.equal(compiled(src), compiled(src), 'parsed once')
  assert.deepEqual(argsOf(compiled(src)), argsOf(src))
})
