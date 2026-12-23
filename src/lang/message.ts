// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the grammar every line of the page's languages is written in, and the one place
 * that turns a written line and its values into the words shown. The grammar is a small part of the ICU message
 * format that translators already know, so a translator's tool reads it as it is, and nothing here is anyone else's
 * code or data: the plural forms, digits and separators of each language come from the browser's own Intl (the
 * device's copy of the Unicode data), never from a file this product ships.
 *
 *   text              any character but `{` and `}` (an apostrophe is an ordinary character: no ICU quoting)
 *   {name}            a value: a string as it is, a number in the language's digits and separators
 *   {name, number}    a number; `{name, number, integer}` rounds it, `{name, number, percent}` writes 0.5 as 50 %,
 *                     `{name, number, ::.0}` and `{name, number, ::.00}` keep exactly one or two decimals (ICU's own
 *                     skeleton for it: 2.5 km as "2.50" in English, "2,50" in French)
 *   {name, plural, =0 {...} one {...} other {...}}
 *                     the branch for the number's plural form in the language (zero one two few many other, or =N
 *                     first); `#` inside a branch is the number itself; `other` is required
 *   {name, select, yes {...} other {...}}
 *                     the branch named by the value (a word, never a boolean); `other` is required
 *
 * A line may not hold a literal brace (the catalog test refuses one: a brace that is meant would be a value), branches
 * nest at most four deep, and nothing here is markup: what comes out is plain text that React draws as text.
 * Formatting never throws. A line that does not parse is an error the catalog test finds before it ships; at run time
 * the caller falls back to the English line, then to the key. A value missing from the call shows as `{name}`, so a
 * forgotten value is seen, not silently empty. A plural or select value with no branch of its own takes `other`.
 * What breaks if it is removed? Every translated line: the menus, the cards and the console's language lines would
 * have no way to put a name, a number or a plural into a sentence in the order each language needs.
 */

/** A value a line can hold. Booleans are not values: a choice is a select over words ('yes' / 'no'). */
export type Arg = string | number
export type Args = Readonly<Record<string, Arg>>

export type PluralKey = 'zero' | 'one' | 'two' | 'few' | 'many' | 'other'
/** How a number is written. `exact` is for code alone (no line can ask for it): every digit the number has, as 0.0625. */
export type NumberStyle = 'plain' | 'integer' | 'percent' | 'fixed1' | 'fixed2' | 'exact'

/** One piece of a parsed line. */
export type Piece =
  | { readonly kind: 'text'; readonly text: string }
  | { readonly kind: 'arg'; readonly name: string }
  | { readonly kind: 'number'; readonly name: string; readonly style: NumberStyle }
  | { readonly kind: 'plural'; readonly name: string; readonly cases: ReadonlyMap<string, readonly Piece[]> }
  | { readonly kind: 'select'; readonly name: string; readonly cases: ReadonlyMap<string, readonly Piece[]> }
  | { readonly kind: 'hash' }

/** A part of a formatted line: plain text, or the text a value became (a caller may wrap it, as a <b> or a <bdi>). */
export type Part = string | { readonly arg: string; readonly text: string }

export class MessageError extends Error {
  readonly at: number
  constructor(message: string, at: number) {
    super(`${message} at ${at}`)
    this.name = 'MessageError'
    this.at = at
  }
}

/** The deepest a branch may nest (a plural in a select in a plural ...). */
export const MAX_DEPTH = 4
const PLURAL_KEYS: ReadonlySet<string> = new Set(['zero', 'one', 'two', 'few', 'many', 'other'])
const NAME = /^[A-Za-z][A-Za-z0-9_]*/
const SELECT_KEY = /^[A-Za-z0-9_-]+/
const EXACT = /^=\d+/

/** Parses a line; throws MessageError where it is not the grammar above. */
export function parse(src: string): readonly Piece[] {
  const r = new Reader(src)
  const pieces = r.pieces(false, 0)
  if (r.i < src.length) throw new MessageError('an unmatched }', r.i)
  return pieces
}

class Reader {
  readonly src: string
  i = 0
  constructor(src: string) {
    this.src = src
  }

  pieces(inPlural: boolean, depth: number): Piece[] {
    const out: Piece[] = []
    let text = ''
    const flush = (): void => {
      if (text !== '') out.push({ kind: 'text', text })
      text = ''
    }
    while (this.i < this.src.length) {
      const c = this.src[this.i]
      if (c === '}') break
      if (c === '{') {
        flush()
        out.push(this.placeholder(depth))
        continue
      }
      if (c === '#' && inPlural) {
        flush()
        out.push({ kind: 'hash' })
        this.i++
        continue
      }
      text += c
      this.i++
    }
    flush()
    return out
  }

  private blanks(): void {
    while (this.i < this.src.length && /\s/.test(this.src[this.i])) this.i++
  }

  private expect(c: string): void {
    if (this.src[this.i] !== c) throw new MessageError(`expected '${c}'`, this.i)
    this.i++
  }

  private word(pattern: RegExp, what: string): string {
    const m = pattern.exec(this.src.slice(this.i))
    if (!m) throw new MessageError(`expected ${what}`, this.i)
    this.i += m[0].length
    return m[0]
  }

  private placeholder(depth: number): Piece {
    const open = this.i
    this.expect('{')
    this.blanks()
    const name = this.word(NAME, 'a value name')
    this.blanks()
    if (this.src[this.i] === '}') {
      this.i++
      return { kind: 'arg', name }
    }
    this.expect(',')
    this.blanks()
    const type = this.word(/^[a-z]+/, 'number, plural or select')
    this.blanks()
    if (type === 'number') {
      let style: NumberStyle = 'plain'
      if (this.src[this.i] === ',') {
        this.i++
        this.blanks()
        if (this.src.startsWith('::', this.i)) {
          // ICU's skeleton for a fixed count of decimals: `.0` one, `.00` two (nothing else of the skeletons is read).
          const s = this.word(/^::[^\s}]*/, 'a skeleton')
          if (s !== '::.0' && s !== '::.00') throw new MessageError(`unknown number skeleton '${s}'`, this.i - s.length)
          style = s === '::.0' ? 'fixed1' : 'fixed2'
        } else {
          const s = this.word(/^[a-z]+/, 'integer, percent or a skeleton')
          if (s !== 'integer' && s !== 'percent') throw new MessageError(`unknown number style '${s}'`, this.i - s.length)
          style = s
        }
        this.blanks()
      }
      this.expect('}')
      return { kind: 'number', name, style }
    }
    if (type !== 'plural' && type !== 'select') throw new MessageError(`unknown type '${type}'`, this.i - type.length)
    if (depth + 1 > MAX_DEPTH) throw new MessageError(`branches nest more than ${MAX_DEPTH} deep`, open)
    this.expect(',')
    const cases = new Map<string, readonly Piece[]>()
    for (;;) {
      this.blanks()
      if (this.src[this.i] === '}') {
        this.i++
        break
      }
      if (this.i >= this.src.length) throw new MessageError('an unclosed {', open)
      const at = this.i
      const key = type === 'plural' && this.src[this.i] === '=' ? this.word(EXACT, '=N') : this.word(type === 'plural' ? /^[a-z]+/ : SELECT_KEY, 'a branch name')
      if (type === 'plural' && !key.startsWith('=') && !PLURAL_KEYS.has(key)) throw new MessageError(`unknown plural form '${key}'`, at)
      if (cases.has(key)) throw new MessageError(`branch '${key}' given twice`, at)
      this.blanks()
      this.expect('{')
      cases.set(key, this.pieces(type === 'plural', depth + 1))
      this.expect('}')
    }
    if (!cases.has('other')) throw new MessageError("a branch 'other' is required", open)
    return { kind: type, name, cases }
  }
}

/** Every value a line names, sorted by code unit and listed once (the catalog test compares them across languages). */
export function argsOf(src: string | readonly Piece[]): string[] {
  const names = new Set<string>()
  const walk = (pieces: readonly Piece[]): void => {
    for (const p of pieces) {
      if (p.kind === 'arg' || p.kind === 'number') names.add(p.name)
      else if (p.kind === 'plural' || p.kind === 'select') {
        names.add(p.name)
        for (const branch of p.cases.values()) walk(branch)
      }
    }
  }
  walk(typeof src === 'string' ? parse(src) : src)
  return [...names].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
}

/** Each plural's name and the branch names it gives, in the order written (the catalog test checks the language's forms). */
export function pluralsOf(src: string | readonly Piece[]): { name: string; keys: string[] }[] {
  const found: { name: string; keys: string[] }[] = []
  const walk = (pieces: readonly Piece[]): void => {
    for (const p of pieces) {
      if (p.kind === 'plural') found.push({ name: p.name, keys: [...p.cases.keys()] })
      if (p.kind === 'plural' || p.kind === 'select') for (const branch of p.cases.values()) walk(branch)
    }
  }
  walk(typeof src === 'string' ? parse(src) : src)
  return found
}

/** The text of every branch's words, without values (the catalog test screens these). */
export function wordsOf(src: string | readonly Piece[]): string[] {
  const out: string[] = []
  const walk = (pieces: readonly Piece[]): void => {
    for (const p of pieces) {
      if (p.kind === 'text') out.push(p.text)
      else if (p.kind === 'plural' || p.kind === 'select') for (const branch of p.cases.values()) walk(branch)
    }
  }
  walk(typeof src === 'string' ? parse(src) : src)
  return out
}

const numberFormats = new Map<string, Intl.NumberFormat>()
const pluralRules = new Map<string, Intl.PluralRules>()

/** The language's number format, made once; a tag the engine refuses falls back to English (never a throw). */
function numberFormat(locale: string, style: NumberStyle): Intl.NumberFormat {
  const key = `${locale}\u0000${style}`
  let f = numberFormats.get(key)
  if (!f) {
    const options: Intl.NumberFormatOptions =
      style === 'integer' ? { maximumFractionDigits: 0 }
        : style === 'percent' ? { style: 'percent' }
          : style === 'fixed1' ? { minimumFractionDigits: 1, maximumFractionDigits: 1 }
            : style === 'fixed2' ? { minimumFractionDigits: 2, maximumFractionDigits: 2 }
              : style === 'exact' ? { maximumFractionDigits: 20 }
                : {}
    try {
      f = new Intl.NumberFormat(locale, options)
    } catch {
      f = new Intl.NumberFormat('en', options)
    }
    numberFormats.set(key, f)
  }
  return f
}

function pluralRule(locale: string): Intl.PluralRules {
  let r = pluralRules.get(locale)
  if (!r) {
    try {
      r = new Intl.PluralRules(locale)
    } catch {
      r = new Intl.PluralRules('en')
    }
    pluralRules.set(locale, r)
  }
  return r
}

/** A number in the language's digits; a value that is not a finite number is written as it came. */
function numberText(locale: string, v: Arg | undefined, style: NumberStyle): string | null {
  if (v === undefined) return null
  const n = typeof v === 'number' ? v : Number(v)
  if (typeof v === 'string' && (v.trim() === '' || !Number.isFinite(n))) return v
  if (!Number.isFinite(n)) return String(v)
  return numberFormat(locale, style).format(n)
}

/**
 * A number on its own in a language's digits and separators, as a line's `{n, number, style}` writes it (a count
 * shown beside a label, with no sentence around it). A value that is not a finite number is written as it came.
 */
export function formatNumber(locale: string, n: number, style: NumberStyle = 'plain'): string {
  return numberText(locale, n, style) ?? ''
}

const parsed = new Map<string, readonly Piece[]>()

/** The parsed form of a line, kept: a line is parsed once however often it is shown. Throws MessageError. */
export function compiled(src: string): readonly Piece[] {
  let p = parsed.get(src)
  if (!p) {
    p = parse(src)
    parsed.set(src, p)
  }
  return p
}

/**
 * The line formatted in a language, as parts: text, and the text each value became (named, so a caller may wrap a
 * name in a <bdi> or a key's name in a <b>). Adjacent text is joined. Throws MessageError for a line that does not
 * parse; never for a value.
 */
export function formatParts(locale: string, src: string | readonly Piece[], args: Args = {}): Part[] {
  const out: Part[] = []
  const push = (p: Part): void => {
    const last = out[out.length - 1]
    if (typeof p === 'string' && typeof last === 'string') out[out.length - 1] = last + p
    else if (p !== '') out.push(p)
  }
  const walk = (pieces: readonly Piece[], hash: string | null): void => {
    for (const p of pieces) {
      switch (p.kind) {
        case 'text': push(p.text); break
        case 'hash': push(hash ?? '#'); break
        case 'arg': {
          const v = args[p.name]
          if (v === undefined) push(`{${p.name}}`)
          else push({ arg: p.name, text: typeof v === 'number' ? numberText(locale, v, 'plain') ?? '' : v })
          break
        }
        case 'number': {
          const text = numberText(locale, args[p.name], p.style)
          push(text === null ? `{${p.name}}` : { arg: p.name, text })
          break
        }
        case 'plural': {
          const v = args[p.name]
          const n = typeof v === 'number' ? v : Number(v)
          let branch: readonly Piece[] | undefined
          if (v !== undefined && Number.isFinite(n)) {
            branch = p.cases.get(`=${n}`) ?? p.cases.get(pluralRule(locale).select(n))
          }
          walk(branch ?? p.cases.get('other') ?? [], v === undefined ? null : numberText(locale, v, 'plain'))
          break
        }
        case 'select': {
          const v = args[p.name]
          walk((v !== undefined ? p.cases.get(String(v)) : undefined) ?? p.cases.get('other') ?? [], hash)
          break
        }
      }
    }
  }
  walk(typeof src === 'string' ? compiled(src) : src, null)
  return out
}

/** The line formatted in a language, as one string. Throws MessageError for a line that does not parse. */
export function format(locale: string, src: string | readonly Piece[], args: Args = {}): string {
  return formatParts(locale, src, args).map((p) => (typeof p === 'string' ? p : p.text)).join('')
}
