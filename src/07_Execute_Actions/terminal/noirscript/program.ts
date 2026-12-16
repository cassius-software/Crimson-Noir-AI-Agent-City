// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It compiles and runs a Crimson Noir Script program kept in a file: the language's file
 * surface, beside the noir line's. `compileProgram` checks and compiles the whole file in an environment of its own
 * (the file's words, no writes to the city, no exam; a first line starting '#!' reads as an empty line), with a line
 * table beside the code, and answers a program or the first error, named by file, line and column, with the source line
 * and a caret under the column. A program starts runs: each has a fresh arena of its own (never a session's, never
 * another run's), a copy of the city's tables when the host gives one, its arguments, its standard input and a queue of
 * what it writes. A run goes in turns: `resume` runs a quota of steps and answers paused (go on), input (give more
 * input first), ended (with a status) or failed: the error after the file's name and the line the failing order's
 * statement starts on (or its block tail's, or its `else if`'s: the line table's line), that source line, and the
 * calls that led there, innermost first. The host writes out what `take` gives and passes what it reads to `give`.
 * A program also gives its listing (`listing`, which cnslist prints): the orders it compiled to, each function under
 * its header, either plain, as `noir asm` lists the same source, or with a note `; L  source` before each stretch of
 * code its line table gives a line. Neither `compileProgram`, `resume` nor `listing` throws. Each function also keeps a
 * locals table beside its line table (compiler.ts `locals`), and a debugger (debug.ts) builds a run of its own from the
 * parts a run is built from: `programParts`, `runInput` with its own copy of the code, `takeWritten` and `failedStop`.
 * What breaks if it is removed? A program kept in a file has nothing to compile it, run it or list it.
 */
import type { NoirFault } from './ast.ts'
import { NoirError } from './ast.ts'
import type { CompiledLine } from './compiler.ts'
import { compile } from './compiler.ts'
import { annotate, disassemble } from './disasm.ts'
import { InputBuffer } from './input.ts'
import { parse } from './parser.ts'
import { check } from './types.ts'
import type { CompiledFn, FileSurface, NoirLimits, NoirTables, RunInput, RunState } from './vm.ts'
import { DEFAULT_LOCKED, DEFAULT_NO_EXAM, EMPTY_TABLES, OPERANDS, Op, begin, makeArena, openCall, resume as resumeState, saneLimits } from './vm.ts'

/** The most characters a program file may hold (the host refuses a bigger file by its bytes before reading it). */
export const MAX_SOURCE = 32_768
/** A program file's limits: a line's arena and depth, a step budget its turns share, no total output cap (output streams). */
export const FILE_LIMITS: NoirLimits = Object.freeze({ steps: 100_000_000, out: Number.MAX_SAFE_INTEGER, cells: 262_144, depth: 1_024 })

/** The longest source line a message shows; a longer one is left out. */
const SHOWN_LINE = 120
/** The calls a failure names before it counts the rest. */
const SHOWN_CALLS = 8
/** The most characters (code points) of a source line a listing's note shows before it cuts the line and adds '...'. */
const NOTED_LINE = 120

export type NoirCompiled =
  | { readonly ok: true; readonly program: NoirProgram }
  | { readonly ok: false; readonly line: number; readonly col: number; readonly shown: readonly string[] }
// shown: 'NAME:L:C: message', then the source line (tabs as single spaces), then a caret; lines over 120 characters are
// not shown, and the caret is left out when a character that is not printable ASCII comes before the column (a tab is
// a space). An error at the end of the input, past the file's last line end or its blank last lines, is placed at the
// end of its last line that is not blank. A refusal with no place (a source too large, memory) has line and col 0 and
// reads 'NAME: message'.

export interface NoirProgram {
  /** Whether its code reads the city (a table, column, scalar or query): only then does a host take a snapshot. */
  readonly usesTables: boolean
  /** A fresh run with an arena of its own: never a session's, never another run's. */
  start(opts: NoirStart): NoirRun
  /**
   * The orders it compiled to, as text: each function under its header line (the file's fns in the order written, then
   * its top level, <main>), one order a line, as `noir asm` lists them. Unless `plain`, a note `; L  source` comes before
   * the first order of each stretch of code the line table gives line L, and an empty line parts two functions; plain,
   * it is the listing `noir asm` gives for the same source in a session where nothing is defined. Never throws.
   */
  listing(plain: boolean): NoirListing
}

/**
 * A listing, or why there is none: `shown` is 'NAME: internal error: MESSAGE' when something thrown inside stopped it
 * (no line of it is given then). A note's source is the line without the blanks at either end (spaces, tabs and
 * carriage returns, as the lexer counts blanks), each control character left inside it (U+0000 to U+001F, U+007F to
 * U+009F: a tab, a carriage return, a backspace, an escape) a space, cut after 120 code points with '...' added. So a
 * note holds no control character for the console's screen to act on, and there it starts with its `; L` whatever
 * its line holds.
 */
export type NoirListing =
  | { readonly ok: true; readonly lines: readonly string[] }
  | { readonly ok: false; readonly shown: readonly string[] }

export interface NoirStart {
  readonly args: readonly string[]
  /** Copied into the arena before the first order; EMPTY_TABLES when absent. */
  readonly tables?: NoirTables
  /** Made sane against FILE_LIMITS (saneLimits). */
  readonly limits?: Partial<NoirLimits>
}

export type NoirStop =
  | { readonly kind: 'paused' } // quota or turn output spent: resume again
  | { readonly kind: 'input' } // needs more standard input: give(), then resume
  | { readonly kind: 'ended'; readonly status: number } // 0 at its end, n & 255 for exit(n)
  | { readonly kind: 'failed'; readonly error: string; readonly line: number; readonly fault?: NoirFault; readonly shown: readonly string[] }
// shown: 'NAME:L: error', the source line, then '  in fn F, called from NAME:L' innermost first (at most 8, then
// '  ... and N more'). L is 0, and the first line 'NAME: error', when no order had run (the arena too small to start).

export type NoirOut = { readonly fd: 1 | 2; readonly text: string } | { readonly fd: 1; readonly bytes: Uint8Array }

export interface NoirRun {
  /** Runs at most `quota` more steps (an order's own moves may pass it, as on a line). Never throws. After ended or failed it returns that stop again. */
  resume(quota: number): NoirStop
  /** What it wrote since the last take, in order: lines for fd 1 and 2, raw bytes for fd 1 (put_byte runs merged). */
  take(): readonly NoirOut[]
  /** Appends standard input; null marks its end (for good). */
  give(input: Uint8Array | null): void
  readonly steps: number
}

const PAUSED: NoirStop = Object.freeze({ kind: 'paused' })
const INPUT: NoirStop = Object.freeze({ kind: 'input' })
const NOTHING: readonly NoirOut[] = Object.freeze([])

/**
 * Source line `line` (from 1) as a message shows it: after four spaces, with a final carriage return dropped and each
 * tab as one space, so that a caret below lines up with the column. None when there is no such line or it is longer
 * than SHOWN_LINE characters, counted by code point (a character outside the BMP is one, not its two UTF-16 units).
 */
function shownLine(source: string, line: number): string[] {
  if (line < 1) return []
  let text = source.split('\n')[line - 1]
  if (text === undefined) return []
  if (text.endsWith('\r')) text = text.slice(0, -1)
  text = text.replaceAll('\t', ' ')
  return Array.from(text).length > SHOWN_LINE ? [] : [`    ${text}`]
}

/** Whether a UTF-16 unit is a blank of the lexer's: a space, a tab or a carriage return. */
const blank = (unit: number): boolean => unit === 0x20 || unit === 0x09 || unit === 0x0d
/** Whether a UTF-16 unit is a control character: below 0x20 (a tab among them), DEL, or the second set (0x80 to 0x9f). */
const control = (unit: number): boolean => unit < 0x20 || (unit >= 0x7f && unit <= 0x9f)

/**
 * Source line `text` as a listing's note shows it (see NoirListing): its blanks at either end dropped, each control
 * character left a space, cut after NOTED_LINE code points with '...' added. It reads no more of the line than the note
 * shows, past the blanks at its ends.
 */
function noted(text: string): string {
  let from = 0
  let to = text.length
  while (from < to && blank(text.charCodeAt(from))) from++
  while (to > from && blank(text.charCodeAt(to - 1))) to--
  let shown = ''
  let count = 0
  for (const ch of text.slice(from, to)) {
    if (count === NOTED_LINE) return `${shown}...`
    shown += control(ch.charCodeAt(0)) ? ' ' : ch
    count++
  }
  return shown
}

/** The line of the order before `pc` in `fn`: the line table's last pair whose pc is below it (0 when none is). */
export function lineBefore(fn: CompiledFn, pc: number): number {
  const t = fn.lines
  let line = 0
  if (t !== undefined) for (let k = 0; k < t.length && t[k]! < pc; k += 2) line = t[k + 1]!
  return line
}

/** The orders that read the city's snapshot: a table's rows, a column, a scalar, a column's element, length or lanes, and a query's loop. */
const CITY_ORDERS: ReadonlySet<number> = new Set<number>([Op.TABLE_COL, Op.TABLE_N, Op.TABLE_SCALAR, Op.COL_ELEM, Op.COL_LEN, Op.COL_LOAD, Op.QNEXT, Op.QCOL])

/** Whether any order of `fn` reads the city, its code decoded order by order (an operand never counts as an order). */
function readsCity(fn: CompiledFn): boolean {
  const code = fn.code
  for (let pc = 0; pc < code.length;) {
    const op = code[pc]!
    if (CITY_ORDERS.has(op)) return true
    const n = OPERANDS[op] ?? 0
    pc += 1 + (n < 0 ? 1 + code[pc + 1]! : n)
  }
  return false
}

/**
 * Checks and compiles the whole file in a fresh environment; a first line starting '#!' reads as empty, its line end
 * kept. `name` is how messages name the file. Never throws.
 */
export function compileProgram(source: string, name: string): NoirCompiled {
  const text = String(source)
  const label = String(name)
  if (text.length > MAX_SOURCE) return Object.freeze({ ok: false, line: 0, col: 0, shown: Object.freeze([`${label}: source too large (${text.length} characters; the most is ${MAX_SOURCE})`]) })
  // A '#!' line names the file's interpreter for the kernel; to the language it is an empty line, so the lines below
  // keep their numbers.
  const nl = text.indexOf('\n')
  const src = text.startsWith('#!') ? (nl < 0 ? '' : text.slice(nl)) : text
  let compiled: CompiledLine
  try {
    const checked = check(parse(src), { globals: new Map(), fns: new Map(), nextFnIndex: 0, file: true })
    compiled = compile(checked, { globalTop: 0, cells: FILE_LIMITS.cells, lineCells: FILE_LIMITS.cells, lines: true, locals: true })
  } catch (e) {
    const message = e instanceof NoirError ? e.message : `internal error: ${e instanceof Error ? e.message : String(e)}`
    const at = /^(\d+):(\d+): /.exec(message)
    if (at === null) return Object.freeze({ ok: false, line: 0, col: 0, shown: Object.freeze([`${label}: ${message}`]) })
    let line = Number(at[1])
    let col = Number(at[2])
    // The end of the input lies past the file's last line end, and past any blank lines before it: an error there is
    // placed at the end of the last line that holds more than blanks, where a file without them would place it, so the
    // line shown is that one and not an empty line past the end of the file.
    const lines = src.split('\n')
    let last = lines.length
    while (last > 0 && /^[ \t\r]*$/.test(lines[last - 1]!)) last--
    if (last > 0 && line > last) {
      line = last
      col = lines[last - 1]!.replace(/\r$/, '').length + 1
    }
    const shown = [`${label}:${line}:${col}: ${message.slice(at[0].length)}`, ...shownLine(text, line)]
    // The caret lines up only under printable ASCII (a tab is a space by now): any other character may take one cell
    // on the screen, two or none, or be two UTF-16 units that the column counts but the screen shows as one, so the
    // caret is left out after one.
    if (shown.length > 1 && !/[^\x20-\x7e]/.test(shown[1]!.slice(4, 3 + col))) shown.push(`${' '.repeat(3 + col)}^`)
    return Object.freeze({ ok: false, line, col, shown: Object.freeze(shown) })
  }
  return Object.freeze({ ok: true, program: new FileProgram(compiled, label, text) })
}

/** What a debugger (debug.ts) reads of a program compileProgram made: its code, the name messages give it, and its text. */
export interface ProgramParts { readonly compiled: CompiledLine; readonly name: string; readonly source: string }

/** The parts of a program compileProgram made; undefined for any other object. */
export function programParts(program: NoirProgram): ProgramParts | undefined {
  return program instanceof FileProgram ? program.parts : undefined
}

/**
 * A run's input as `start` sets it up: a fresh arena of its own, its arguments, an empty standard input, the tables
 * (EMPTY_TABLES when absent) and its limits. With `own`, each function's code is a copy kept by this run alone (a
 * debugger writes its marks there, debug.ts), and its CALLs reach those copies; without, the program's code itself.
 */
export function runInput(parts: ProgramParts, opts: NoirStart, own: boolean): RunInput & { readonly file: FileSurface } {
  const limits = saneLimits(opts.limits, FILE_LIMITS)
  let arena
  try {
    arena = makeArena(limits.cells)
  } catch {
    // The machine would not give the cells: with none, a program that needs any fails to start, as "memory exhausted".
    arena = makeArena(0)
  }
  const file: FileSurface = { args: Array.from(opts.args, String), argI32: [], argF32: [], input: new InputBuffer(), written: [] }
  const { compiled } = parts
  const copy = (f: CompiledFn): CompiledFn => (own ? Object.freeze({ ...f, code: f.code.slice() }) : f)
  return {
    arena, fns: own ? compiled.fns.map(copy) : compiled.fns, main: copy(compiled.main), globalTop: compiled.globalTop,
    tables: opts.tables ?? EMPTY_TABLES, write: undefined, locked: DEFAULT_LOCKED, exam: undefined, noExam: DEFAULT_NO_EXAM,
    limits, file,
  }
}

/** What the run wrote since the last take, in order (see NoirRun.take), taken out of its queue. */
export function takeWritten(file: FileSurface): readonly NoirOut[] {
  const written = file.written
  if (written.length === 0) return NOTHING
  return Object.freeze(written.splice(0).map((w): NoirOut => ('bytes' in w ? Object.freeze({ fd: 1, bytes: Uint8Array.from(w.bytes) }) : w)))
}

/** The failed stop: the error on the line table's line of the order that ran last, that line, and each open call's line, innermost first. */
export function failedStop(parts: ProgramParts, st: RunState, error: string, fault: NoirFault | undefined): NoirStop {
  const name = parts.name
  const line = lineBefore(st.fn, st.pc)
  const shown = line > 0 ? [`${name}:${line}: ${error}`, ...shownLine(parts.source, line)] : [`${name}: ${error}`]
  for (let k = 0; k < Math.min(st.depth, SHOWN_CALLS); k++) {
    const call = openCall(st, k)
    shown.push(`  in fn ${call.callee.name}, called from ${name}:${lineBefore(call.caller, call.pc)}`)
  }
  if (st.depth > SHOWN_CALLS) shown.push(`  ... and ${st.depth - SHOWN_CALLS} more`)
  Object.freeze(shown)
  return Object.freeze(fault === undefined ? { kind: 'failed', error, line, shown } : { kind: 'failed', error, line, fault, shown })
}

class FileProgram implements NoirProgram {
  readonly usesTables: boolean
  private readonly compiled: CompiledLine
  private readonly name: string
  private readonly source: string

  /** Its code, name and text, for a debugger (programParts). */
  get parts(): ProgramParts {
    return { compiled: this.compiled, name: this.name, source: this.source }
  }

  constructor(compiled: CompiledLine, name: string, source: string) {
    this.compiled = compiled
    this.name = name
    this.source = source
    this.usesTables = compiled.fns.some(readsCity) || readsCity(compiled.main)
  }

  start(opts: NoirStart): NoirRun {
    return new FileRun(this.parts, opts)
  }

  listing(plain: boolean): NoirListing {
    try {
      const { fns, main } = this.compiled
      const callee = (index: number): CompiledFn | undefined => fns[index]
      const source = plain ? [] : this.source.split('\n')
      // Each line's note is worked out once: many functions on one long line each start with a note for it.
      const notes = new Map<number, string>()
      const note = (line: number): string => {
        let text = notes.get(line)
        if (text === undefined) notes.set(line, (text = `; ${line}  ${noted(source[line - 1] ?? '')}`))
        return text
      }
      const lines: string[] = []
      for (const fn of [...fns, main]) {
        if (!plain && lines.length > 0) lines.push('')
        // One line at a time: a 32 KiB file lists up to about 32,000 lines, more than some engines take as arguments.
        for (const line of plain ? disassemble(fn, callee) : annotate(fn, callee, note)) lines.push(line)
      }
      return Object.freeze({ ok: true, lines: Object.freeze(lines) })
    } catch (e) {
      return Object.freeze({ ok: false, shown: Object.freeze([`${this.name}: internal error: ${e instanceof Error ? e.message : String(e)}`]) })
    }
  }
}

class FileRun implements NoirRun {
  private readonly parts: ProgramParts
  private readonly file: FileSurface
  private readonly input: RunInput
  private readonly state: RunState
  /** The stop the run ended or failed with, which every later resume answers; null while it can go on. */
  private final: NoirStop | null = null

  constructor(parts: ProgramParts, opts: NoirStart) {
    this.parts = parts
    const input = runInput(parts, opts, false)
    this.input = input
    this.file = input.file
    this.state = begin(this.input)
  }

  get steps(): number {
    return this.state.steps
  }

  resume(quota: number): NoirStop {
    if (this.final !== null) return this.final
    const r = resumeState(this.input, this.state, quota)
    if (r.input === true) return INPUT
    if (r.paused === true) return PAUSED
    if (r.error === undefined) return (this.final = Object.freeze({ kind: 'ended', status: r.exit ?? 0 }))
    return (this.final = failedStop(this.parts, this.state, r.error, r.fault))
  }

  take(): readonly NoirOut[] {
    return takeWritten(this.file)
  }

  give(input: Uint8Array | null): void {
    this.file.input.give(input)
  }
}
