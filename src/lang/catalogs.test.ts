// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the gate every line of every language passes before it ships. For the English
 * source and each translation: every line parses; a translation has only English's keys, the same values, the same
 * select branches, and for each plural exactly the forms its language has (Intl.PluralRules); its fingerprints are
 * current (a stale one is listed, and shows English, which is the promise); no line carries a direction override, a
 * control character, markup, a web address, a stray `#`, a word the collision tests keep out, or anything the 14A
 * screen (02_Define_The_Rules/conduct.ts) refuses; and a language offered to players is written in a script that
 * screen reads. The rows of locales.ts are checked against the catalogs too: a language with no catalog, a catalog
 * with no row, a complete stage with missing lines, a right-to-left language marked left to right.
 * What breaks if it is removed? A translation could drop a value (shown as `{name}`), give a plural form its language
 * never uses (dead) or miss one it does (wrong grammar), slip a reversing character or an off-machine link into the
 * page, or carry a word the 14A rating forbids, and nothing would notice before a player did.
 */
import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { CONDUCT_LEXICON, screen } from '../02_Define_The_Rules/conduct.ts'
import { englishLines, fingerprint, type Catalog, type MsgKey, type Namespace } from './catalog.ts'
import { TRANSLATIONS } from './catalogs.ts'
import { EN } from './en/index.ts'
import { LOCALES, PSEUDO, PSEUDO_RTL, RTL, SOURCE, offered } from './locales.ts'
import { argsOf, parse, pluralsOf, wordsOf, type Piece } from './message.ts'
import { canonical, partsOf } from './negotiate.ts'

const ENGLISH = new Map(englishLines(EN))
const cp = (...codes: number[]): string => codes.map((c) => String.fromCodePoint(c)).join('')
/** Direction overrides, embeddings, isolates and marks: the page sets direction itself (<html dir>, <bdi>). */
const BIDI = new RegExp(`[${cp(0x200e, 0x200f, 0x061c, 0x202a, 0x202b, 0x202c, 0x202d, 0x202e, 0x2066, 0x2067, 0x2068, 0x2069)}]`, 'u')
/** Control characters, zero-width characters and the byte-order mark: nothing a reader sees, everything a scan misses. */
const HIDDEN = new RegExp(`[${cp(0x00)}-${cp(0x1f)}${cp(0x7f)}-${cp(0x9f)}${cp(0x200b)}-${cp(0x200d)}${cp(0x2060)}${cp(0xfeff)}${cp(0xe0000)}-${cp(0xe007f)}]`, 'u')

/** Each translation's lines by key: [text, fingerprint]. */
function entries(catalog: Catalog): Map<string, readonly [string, string]> {
  const out = new Map<string, readonly [string, string]>()
  for (const ns of Object.keys(catalog) as Namespace[]) {
    for (const [leaf, entry] of Object.entries(catalog[ns] as Record<string, readonly [string, string]>)) out.set(`${ns}.${leaf}`, entry)
  }
  return out
}

/** Every select in a line, by its value's name, with the branch names it gives (sorted). */
function selectsOf(pieces: readonly Piece[], out = new Map<string, string[]>()): Map<string, string[]> {
  for (const p of pieces) {
    if (p.kind === 'select') out.set(p.name, [...p.cases.keys()].sort())
    if (p.kind === 'select' || p.kind === 'plural') for (const branch of p.cases.values()) selectsOf(branch, out)
  }
  return out
}

/** A line with a sample for every value, so the screen reads it as a player would. */
function sample(src: string): string {
  return wordsOf(src).join(' ')
}

/** The problems with one line of any language. */
function lineProblems(src: string): string[] {
  const out: string[] = []
  let pieces: readonly Piece[]
  try {
    pieces = parse(src)
  } catch (e) {
    return [`does not parse: ${e instanceof Error ? e.message : String(e)}`]
  }
  const words = wordsOf(pieces).join('')
  if (BIDI.test(src)) out.push('a direction control character')
  if (HIDDEN.test(src)) out.push('a hidden or control character')
  if (/[<>]/.test(words)) out.push('markup: a line is plain text')
  if (/https?:|www\.|\.(?:com|org|net|io)\b/i.test(words)) out.push('a web address')
  if (words.includes('#')) out.push('a # outside a plural\'s own branch')
  if (/rag ?doll/i.test(words)) out.push('a word the collision tests keep out')
  if (src !== src.trim()) out.push('space at either end')
  if (src.length > 400) out.push('longer than 400 characters')
  const v = screen(sample(src))
  if (!v.admissible) out.push(`the 14A screen refuses it (${v.category}${v.term ? `: ${v.term}` : ''})`)
  return out
}

test('the gate catches each kind of problem it names (lines made here, never shipped)', () => {
  const lexicon = CONDUCT_LEXICON as Readonly<Record<string, readonly string[]>>
  const refused = Object.values(lexicon).flat().find((w) => /^[a-z]+$/.test(w) && !screen(w).admissible)
  assert.ok(refused, 'the lexicon has a plain word the screen refuses')
  const cases: [string, RegExp][] = [
    ['{a', /does not parse/],
    [`Menu${cp(0x202e)}`, /direction control/],
    [`Menu${cp(0x200b)}`, /hidden or control/],
    ['<b>Menu</b>', /markup/],
    ['see https://example.test', /web address/],
    ['item #1', /# outside/],
    ['a ragdoll', /collision/],
    [' Menu', /space at either end/],
    ['x'.repeat(401), /longer than 400/],
    [`the ${refused} menu`, /14A screen refuses/],
  ]
  for (const [line, why] of cases) assert.ok(lineProblems(line).some((p) => why.test(p)), `${JSON.stringify(line.slice(0, 40))}: ${lineProblems(line).join('; ')}`)
  assert.deepEqual(lineProblems('{n, plural, one {# line} other {# lines}} · {on, select, yes {On} other {Off}}'), [])
})

test('every English line parses and is clean', () => {
  assert.ok(ENGLISH.size > 0)
  for (const [key, src] of ENGLISH) assert.deepEqual(lineProblems(src), [], key)
})

test('the rows and the catalogs agree: each language offered has a catalog, each catalog a row, each stage is honest', () => {
  const tags = LOCALES.map((r) => r.tag)
  assert.equal(new Set(tags.map((t) => t.toLowerCase())).size, tags.length, 'no tag twice')
  for (const r of LOCALES) {
    assert.equal(canonical(r.tag), r.tag, `${r.tag} is written canonically`)
    assert.equal(r.dir, RTL.has(partsOf(r.tag).language) ? 'rtl' : 'ltr', `${r.tag}'s direction`)
    assert.ok(r.endonym.trim() === r.endonym && r.endonym.length > 0 && r.english.length > 0, r.tag)
    if (r.tag === SOURCE) assert.equal(r.stage, 'source')
    else if (r.tag === PSEUDO || r.tag === PSEUDO_RTL) assert.equal(r.stage, 'hidden')
    else assert.ok(TRANSLATIONS[r.tag], `${r.tag} has a catalog`)
    if (r.stage === 'auto') {
      const lines = entries(TRANSLATIONS[r.tag])
      for (const [key, english] of ENGLISH) assert.equal(lines.get(key)?.[1], fingerprint(english), `${r.tag} is complete: ${key} must be translated and current`)
    }
  }
  assert.equal(LOCALES.filter((r) => r.stage === 'source').length, 1)
  for (const tag of Object.keys(TRANSLATIONS)) assert.ok(LOCALES.some((r) => r.tag === tag && r.tag !== SOURCE), `${tag} has a row`)
})

test('a language offered to players is written in a script the 14A screen reads (Latin, for now)', () => {
  // conduct.ts refuses text in another script as unreadable until it screens that script natively; a language in
  // one would be offered words its own players could not then type to Sloane. When conduct.ts can say which scripts
  // it reads, this asks it instead.
  for (const r of offered()) assert.equal(partsOf(r.tag).script, 'Latn', r.tag)
  for (const r of offered()) assert.equal(screen(r.endonym).admissible, true, `${r.tag}'s own name passes the screen`)
})

for (const [tag, catalog] of Object.entries(TRANSLATIONS)) {
  test(`${tag}: English's keys only, the same values and select branches, its own plural forms, current, and clean`, (t) => {
    const lines = entries(catalog)
    const categories = new Set(new Intl.PluralRules(tag).resolvedOptions().pluralCategories as string[])
    const stale: string[] = []
    for (const [key, [text, print]] of lines) {
      const english = ENGLISH.get(key as MsgKey)
      assert.ok(english !== undefined, `${tag} ${key}: no such English line`)
      assert.match(print, /^[0-9a-z]{7}$/, `${tag} ${key}: a fingerprint is seven base-36 characters`)
      if (print !== fingerprint(english)) stale.push(`${key} (English now ${fingerprint(english)})`)
      assert.deepEqual(lineProblems(text), [], `${tag} ${key}`)
      assert.deepEqual(argsOf(text), argsOf(english), `${tag} ${key}: the same values as English`)
      assert.deepEqual(selectsOf(parse(text)), selectsOf(parse(english)), `${tag} ${key}: the same select branches as English`)
      for (const p of pluralsOf(text)) {
        const forms = p.keys.filter((k) => !k.startsWith('='))
        assert.deepEqual(forms.filter((k) => !categories.has(k)), [], `${tag} ${key}: {${p.name}} gives a form ${tag} never uses`)
        assert.deepEqual([...categories].filter((k) => !forms.includes(k)), [], `${tag} ${key}: {${p.name}} misses a form ${tag} uses`)
      }
      // A translation runs longer than English in most languages; past this it is something else.
      assert.ok(text.length <= english.length * 3 + 24, `${tag} ${key}: ${text.length} characters for English's ${english.length}`)
    }
    // A stale line shows English (the promise), so it is listed rather than failed; a complete language fails above.
    if (stale.length > 0) t.diagnostic(`${tag}: ${stale.length} line(s) whose English changed since translated: ${stale.join(', ')}`)
  })
}

test('the catalogs\' files: each language a directory of the English namespaces, each file typed against English', () => {
  const root = new URL('./', import.meta.url).pathname
  const namespaces = Object.keys(EN).sort()
  for (const tag of [SOURCE, ...Object.keys(TRANSLATIONS)]) {
    const dir = join(root, tag)
    assert.ok(statSync(dir).isDirectory(), tag)
    const files = readdirSync(dir).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts')).sort()
    assert.deepEqual(files, [...namespaces.map((n) => `${n}.ts`), 'index.ts'].sort(), `${tag}'s files`)
    if (tag === SOURCE) continue
    for (const ns of namespaces) {
      const src = readFileSync(join(dir, `${ns}.ts`), 'utf8')
      assert.match(src, new RegExp(`^import type \\{ ${ns} as en \\} from '\\.\\./en/${ns}\\.ts'$`, 'm'), `${tag}/${ns}.ts reads the English type`)
      assert.match(src, /\} as const satisfies Translation<typeof en>\n/, `${tag}/${ns}.ts is checked against English by the compiler`)
    }
  }
})

test('the catalogs stay small: the page carries every language, so each one\'s text is counted', () => {
  const bytes = (s: string): number => new TextEncoder().encode(s).length
  const english = [...ENGLISH.values()].reduce((n, s) => n + bytes(s), 0)
  for (const [tag, catalog] of Object.entries(TRANSLATIONS)) {
    const own = [...entries(catalog).values()].reduce((n, [s]) => n + bytes(s) + 9, 0)
    assert.ok(own <= english * 2.5, `${tag}: ${own} bytes for English's ${english}`)
  }
})
