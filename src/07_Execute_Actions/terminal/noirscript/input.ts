// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the standard input of a Crimson Noir Script program kept in a file, and the number
 * grammar its arguments share with it. The host gives the input in pieces as they arrive (`give`), and null once it has
 * ended; the VM's read orders take bytes from it: one byte, whether a word is left after the whitespace, or the next
 * word of at most 64 bytes. A read the bytes given so far cannot decide answers MORE instead, and the VM stops the run
 * until more input (or its end) is given and then runs the same order again, so what a program reads, and the steps it
 * takes, never depend on how the input was cut into pieces. A word or an argument is a number only when it is written
 * as one in decimal: `[+-]?[0-9]+` within i32, or a decimal float (an optional exponent) whose f32 is finite.
 * What breaks if it is removed? A program in a file has no input, and its arguments no grammar.
 */
import { NoirError } from './ast.ts'

/** The longest word read_i32 and read_f32 take, in bytes. */
export const MAX_WORD = 64

/** What a read answers when the bytes given so far cannot decide it: more input, or its end, must come first. */
export const MORE = -2

/** Space, tab, line feed, vertical tab, form feed and carriage return separate words. */
const isSpace = (b: number): boolean => b === 32 || (b >= 9 && b <= 13)

/** A program's standard input: the bytes given and not yet read, and whether its end has been given. */
export class InputBuffer {
  /** The unread bytes are buf[start, end). */
  private buf = new Uint8Array(0)
  private start = 0
  private end = 0
  /** Set by give(null): no byte will come after the ones held. */
  private closed = false

  /** Appends a copy of `input`; null marks the end of the input for good (later pieces are ignored). */
  give(input: Uint8Array | null): void {
    if (this.closed) return
    if (input === null) { this.closed = true; return }
    const n = input.length
    if (n === 0) return
    if (this.end + n > this.buf.length) {
      // The bytes already read are dropped first; the buffer grows only when the unread ones need it.
      const live = this.end - this.start
      const next = live + n <= this.buf.length ? this.buf : new Uint8Array(Math.max(live + n, this.buf.length * 2))
      if (next === this.buf) next.copyWithin(0, this.start, this.end)
      else next.set(this.buf.subarray(this.start, this.end))
      this.buf = next
      this.start = 0
      this.end = live
    }
    this.buf.set(input, this.end)
    this.end += n
  }

  /** The next byte (0 to 255), -1 at the end of the input, or MORE. */
  byte(): number {
    if (this.start < this.end) return this.buf[this.start++]!
    return this.closed ? -1 : MORE
  }

  /** Skips whitespace, then 1 when a byte is left, 0 at the end of the input, or MORE. */
  has(): number {
    this.skip()
    if (this.start < this.end) return 1
    return this.closed ? 0 : MORE
  }

  /**
   * Skips whitespace and takes the next word, each byte one character of the text; MORE while the bytes given so far
   * could still go on with the word. Refuses by name, whatever pieces the input came in: no word left before the end
   * ('input ended') and a word's 65th byte ('input word too long').
   */
  word(): string | typeof MORE {
    this.skip()
    const buf = this.buf
    const start = this.start
    const end = this.end
    if (start === end) {
      if (this.closed) throw new NoirError('input ended')
      return MORE
    }
    const limit = Math.min(end, start + MAX_WORD + 1)
    let k = start
    while (k < limit && !isSpace(buf[k]!)) k++
    if (k - start > MAX_WORD) throw new NoirError(`input word too long (the most is ${MAX_WORD} bytes)`)
    if (k === end && !this.closed) return MORE
    this.start = k
    let text = ''
    for (let i = start; i < k; i++) text += String.fromCharCode(buf[i]!)
    return text
  }

  private skip(): void {
    const buf = this.buf
    while (this.start < this.end && isSpace(buf[this.start]!)) this.start++
  }
}

const I32_WORD = /^[+-]?[0-9]+$/
const F32_WORD = /^[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?$/

/** A word as a message shows it: printable ASCII as written, any other character as '?'. */
const shown = (text: string): string => text.replace(/[^\x20-\x7e]/g, '?')

/** `text` as an i32: `[+-]?[0-9]+` within i32 (so '+5' and '-0' are numbers, ' 5' and '0x10' are not). `what` names it when refused. */
export function wordI32(text: string, what: string): number {
  if (I32_WORD.test(text)) {
    const v = Number(text)
    if (v >= -2147483648 && v <= 2147483647) return v | 0
  }
  throw new NoirError(`${what} is not an i32: '${shown(text)}'`)
}

/** `text` as an f32: a decimal float ('1.5', '-2e3', '.5', '7') rounded to f32 as a literal is; a result that is not finite is refused. */
export function wordF32(text: string, what: string): number {
  if (F32_WORD.test(text)) {
    const v = Math.fround(Number(text))
    if (Number.isFinite(v)) return v
  }
  throw new NoirError(`${what} is not an f32: '${shown(text)}'`)
}
