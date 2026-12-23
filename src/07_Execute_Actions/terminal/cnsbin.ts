// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is /bin/cns, the program that runs a program written in Crimson Noir Script and kept in
 * a file, /bin/cnslist, which lists the orders such a file compiles to, and /bin/cnsdebug, which steps through a run of
 * one; and it is the one place where the language (noirscript/) and the console's operating layer (os/) meet: neither
 * folder imports the other, and the types of the layer's programs are derived here from what it exports.
 * `cns` reads the file (refused by its size before it is read, a device refused unread, then decoded as UTF-8 text),
 * has the language check and compile all of it, and only then runs it, in turns of QUANTUM steps with a breath between
 * them (one quantum lasting across its stops for input), so a long program never holds the page and Ctrl+C or `stop`
 * ends it at the end of a turn. What the program writes goes to the task's outputs in the order it was written; its
 * input is read from the task's input only when it asks for more; and a program that reads the city gets one snapshot
 * of the tables, taken when it starts and counted against the console's share of the city per turn
 * (ProgramConsole.paced). Its status is the program's: 0 at its end, n & 255 for exit(n),
 * 1 when it failed while running (or the city's tables could not be read for it), 2 when nothing ran (a wrong call, or
 * a file that could not be read or did not compile). `cnslist` reads and compiles the file as `cns` does, with the same
 * messages, then writes the program's listing (program.ts `listing`; with -p, `noir asm`'s listing of the same source)
 * in pieces of at most LIST_LINES lines and LIST_CHARS characters, with a breath before each. It never runs the
 * program and never reads the city. Its status is 0 when the file was listed, 2 when nothing was (a wrong call, a file
 * that could not be read or did not compile, or an internal error), and the kernel's 1 when a write failed.
 * `cnsdebug` reads and compiles the file as `cns` does, with the same messages, reads the whole input -i names, takes
 * the one snapshot of the city a run gets and keeps it for every restart, then hands each line of words it reads to the
 * language's stepper (noirscript/stepper.ts) and writes the answer: one word a turn, and a word that runs the program
 * one turn after another (go QUANTUM steps a turn, the others an eighth of that), with a breath between. At the
 * terminal the console shows DEBUG_PROMPT while it reads a line (in the foreground: in the background its words end
 * at once, and the shell's prompt is left as it is); anywhere else it reads a byte at a time, as the shell's `read`
 * does, writes each line after the prompt (the blanks at its end, space, tab and CR, dropped) before its answer, and
 * ends with 2 at a line with no line end in its first WORD_LINE_READ bytes. Its status is the program's
 * once the run ended, 1 once it failed (or the city's tables could not be read for it), 0 before, 2 when nothing ran,
 * at such a line, or after an internal error, and the kernel's 1 when a write failed or the words could not be read.
 * The manual pages `cns`, `cnslist`, `cnsdebug` and `noir` are kept here, beside the programs they describe.
 * commands.ts builds the console object beside cityFiles and adds the programs and the pages to the system.
 * What breaks if it is removed? /bin/cns, /bin/cnslist, /bin/cnsdebug and their pages are gone: a program in a file
 * has nothing to run it, list its orders or step through it, and a script whose first line is #!/bin/cns no longer
 * runs.
 */
import { Later, OsError } from './os/index.ts'
import type { SystemOptions } from './os/index.ts'
import { MAX_SOURCE, compileProgram, startStepper } from './noirscript/index.ts'
import type { NoirOut, NoirTables } from './noirscript/index.ts'

/** A program of the operating layer, its system calls, and what its body yields when it waits (os/kernel.ts, os/task.ts). */
type Program = SystemOptions['programs'][string]
type Sys = Parameters<Program>[0]
type Wait = ReturnType<Program> extends Generator<infer W, number, void> ? W : never
type Task<T> = Generator<Wait, T, void>

/** What these programs need of the console (commands.ts builds it beside cityFiles). */
export interface ProgramConsole {
  /** The city's tables now: this.bridge.soa?.tables() ?? EMPTY_TABLES. A throw is the run's error. */
  tables(): NoirTables
  /** OsSession.paced with the running task's givesUp: now within the turn's share of the city, else a Later. */
  paced<T>(job: () => T): T | Later<T>
}

/** Steps a program runs before it lets the other tasks run. */
export const QUANTUM = 16_384
/** The most steps `-s` may give a run. */
const STEPS_MAX = 1_000_000_000
/** The most bytes one read of the input asks for, for the program's source (`cns -`) or for its input. */
const PIECE = 8_192
const USAGE = 'usage: cns [-n] [-t] [-s steps] file [argument ...]'
const LIST_USAGE = 'usage: cnslist [-p] file'
/** The most lines, and the most characters, one write of a listing holds: cnslist breathes between two writes. */
export const LIST_LINES = 1_024
export const LIST_CHARS = 65_536

/** A call of cns as its options read: check only, count the steps, the step budget, the file and the program's arguments. */
interface Call {
  readonly check: boolean
  readonly count: boolean
  readonly steps: number | null
  readonly file: string
  readonly args: readonly string[]
}

/**
 * The options, by the rules of the layer's own programs: letters may be joined, `-s5` or `-s 5`, `--` ends them, and a
 * lone `-` is the file. They stop at the file, so the program's own arguments may start with '-'. A wrong call is the
 * lines to say instead.
 */
function parse(argv: readonly string[]): Call | readonly string[] {
  let check = false
  let count = false
  let steps: number | null = null
  let i = 1
  for (; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--') { i++; break }
    if (a.length < 2 || a[0] !== '-') break
    if (a.startsWith('--')) return [`cns: unknown option '${a}'`, USAGE]
    for (let j = 1; j < a.length; j++) {
      const c = a[j]
      if (c === 'n') check = true
      else if (c === 't') count = true
      else if (c === 's') {
        const value = j + 1 < a.length ? a.slice(j + 1) : argv[++i]
        if (value === undefined) return ["cns: option '-s' needs a value", USAGE]
        const n = /^[0-9]+$/.test(value) ? Number(value) : 0
        if (n < 1 || n > STEPS_MAX) return [`cns: -s takes a whole number from 1 to ${STEPS_MAX}, not '${value}'`]
        steps = n
        break
      } else return [`cns: unknown option '-${c}'`, USAGE]
    }
  }
  if (i >= argv.length) return [USAGE]
  return { check, count, steps, file: argv[i], args: argv.slice(i + 1) }
}

/** Lines as one text, each ended. */
const text = (lines: readonly string[]): string => lines.map((l) => `${l}\n`).join('')

/** The words of anything thrown. */
const reason = (e: unknown): string => (e instanceof Error ? e.message : String(e))

/** The program's source from the input, a piece at a time; null once it holds more than MAX_SOURCE bytes. */
function* readSource(sys: Sys): Task<Uint8Array | null> {
  const pieces: Uint8Array[] = []
  let total = 0
  for (;;) {
    const piece = yield* sys.read(0, PIECE)
    if (piece.length === 0) break
    total += piece.length
    if (total > MAX_SOURCE) return null
    pieces.push(piece)
  }
  const all = new Uint8Array(total)
  let at = 0
  for (const piece of pieces) {
    all.set(piece, at)
    at += piece.length
  }
  return all
}

/**
 * The city's tables for one run, taken once through the console's share of the city per turn. A share already spent
 * owes the read to a later turn: the run waits for it, and a run given up while it waits (Ctrl+C, `stop`) settles it
 * as interrupted, so the console drops the read instead of making it for nobody (as the shell's wait for a city
 * command does). A refusal, or a throw of the read itself, is thrown here.
 */
function* snapshot(c: ProgramConsole): Task<NoirTables> {
  const got = c.paced(() => c.tables())
  if (!(got instanceof Later)) return got
  try {
    while (!got.done) yield { why: 'city', ready: () => got.done }
  } finally {
    if (!got.done) got.reject(new OsError('EINTR'))
  }
  if (got.error !== null) throw got.error
  return got.value as NoirTables
}

/**
 * Writes what the run wrote, in its order: each stretch of lines for one output as one write, and each run of bytes
 * as it came. A closed pipe on the ordinary output is left to the kernel (141); the error output never fails the run.
 */
function* write(sys: Sys, outs: readonly NoirOut[]): Task<void> {
  for (let i = 0; i < outs.length;) {
    const first = outs[i]
    if ('bytes' in first) {
      yield* sys.write(1, first.bytes)
      i++
      continue
    }
    let lines = ''
    for (; i < outs.length; i++) {
      const o = outs[i]
      if ('bytes' in o || o.fd !== first.fd) break
      lines += `${o.text}\n`
    }
    if (first.fd === 1) yield* sys.print(lines)
    else yield* sys.eprint(lines)
  }
}

/** A program's source as one of these tools read it: the name its messages give, its text, and whether it was the input. */
interface Source {
  readonly name: string
  readonly source: string
  readonly fromInput: boolean
}

/**
 * Reads the program `file` names for `tool` (cns or cnslist): `-` is the input, read in pieces and refused past
 * MAX_SOURCE bytes; a file is refused by its size before a byte is read (a device unread), and again by what was read,
 * for a file that grew in between; then the bytes must be UTF-8 text. A refusal is written to the error output as
 * `tool: NAME: why`, and its status, 2, is answered instead of the source.
 */
function* readProgram(sys: Sys, tool: string, file: string): Task<Source | number> {
  const fromInput = file === '-'
  const name = fromInput ? '(standard input)' : file
  const tooLarge = (size: string): string => `${tool}: ${name}: source too large (${size} bytes; the most is ${MAX_SOURCE})\n`
  let bytes: Uint8Array | null
  try {
    if (fromInput) {
      bytes = yield* readSource(sys)
      if (bytes === null) {
        yield* sys.eprint(tooLarge(`more than ${MAX_SOURCE}`))
        return 2
      }
    } else {
      // Refused by its size before a byte is read; and again by what was read, for a file that grew in between. A
      // device has no size and may never end (/dev/zero), so it is refused before it is read at all.
      const st = yield* sys.stat(file)
      if (st.kind === 'stream') {
        yield* sys.eprint(`${tool}: ${name}: a device, not a file\n`)
        return 2
      }
      if (st.size > MAX_SOURCE) {
        yield* sys.eprint(tooLarge(String(st.size)))
        return 2
      }
      bytes = yield* sys.readFile(file)
      if (bytes.length > MAX_SOURCE) {
        yield* sys.eprint(tooLarge(String(bytes.length)))
        return 2
      }
    }
  } catch (e) {
    if (!(e instanceof OsError)) throw e
    yield* sys.eprint(`${tool}: ${name}: ${e.message}\n`)
    return 2
  }
  let source: string
  try {
    source = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    yield* sys.eprint(`${tool}: ${name}: not UTF-8 text\n`)
    return 2
  }
  return { name, source, fromInput }
}

/** The body of cns. */
function* cns(c: ProgramConsole, sys: Sys, argv: readonly string[]): Task<number> {
  const call = parse(argv)
  if (!('file' in call)) {
    yield* sys.eprint(text(call))
    return 2
  }
  const read = yield* readProgram(sys, 'cns', call.file)
  if (typeof read === 'number') return read
  const { name, source, fromInput } = read
  const compiled = compileProgram(source, name)
  if (!compiled.ok) {
    yield* sys.eprint(text(compiled.shown))
    return 2
  }
  if (call.check) return 0
  const program = compiled.program
  let tables: NoirTables | undefined
  if (program.usesTables) {
    try {
      tables = yield* snapshot(c)
    } catch (e) {
      yield* sys.eprint(`${name}: the city's tables could not be read: ${reason(e)}\n`)
      return 1
    }
  }
  const run = program.start({ args: call.args, tables, limits: call.steps === null ? undefined : { steps: call.steps } })
  // The source came from the input, so the program's own input is empty.
  if (fromInput) run.give(null)
  // One quantum lasts across the stops for input: a read that finds its input ready does not wait, so a fresh quantum
  // after each would let a program fed from a file run many quanta in one turn. The steps are the same either way.
  let left = QUANTUM
  for (;;) {
    const before = run.steps
    const stop = run.resume(left)
    left -= run.steps - before
    yield* write(sys, run.take())
    if (stop.kind === 'paused') {
      yield* sys.breathe()
      left = QUANTUM
    } else if (stop.kind === 'input') {
      const got = yield* sys.read(0, PIECE)
      run.give(got.length === 0 ? null : got)
    } else {
      if (stop.kind === 'failed') yield* sys.eprint(text(stop.shown))
      if (call.count) yield* sys.eprint(`-- ${run.steps} steps --\n`)
      return stop.kind === 'ended' ? stop.status : 1
    }
  }
}

/** A call of cnslist as its options read: plain (noir asm's listing) or with the source's lines, and the one file. */
interface ListCall {
  readonly plain: boolean
  readonly file: string
}

/**
 * cnslist's options, by cns's rules: letters may be joined, `--` ends them, a lone `-` is the file, and they stop at
 * the file. One file only: a word after it is refused, since a listing has no arguments to give. A wrong call is the
 * lines to say instead.
 */
function parseList(argv: readonly string[]): ListCall | readonly string[] {
  let plain = false
  let i = 1
  for (; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--') { i++; break }
    if (a.length < 2 || a[0] !== '-') break
    if (a.startsWith('--')) return [`cnslist: unknown option '${a}'`, LIST_USAGE]
    for (let j = 1; j < a.length; j++) {
      if (a[j] === 'p') plain = true
      else return [`cnslist: unknown option '-${a[j]}'`, LIST_USAGE]
    }
  }
  if (i >= argv.length) return [LIST_USAGE]
  if (i + 1 < argv.length) return ['cnslist: only one file can be named', LIST_USAGE]
  return { plain, file: argv[i] }
}

/**
 * Lines as the texts of the writes that carry them, each line ended: a write holds whole lines, at most LIST_LINES of
 * them and LIST_CHARS characters, and a line longer than that alone comes in parts of LIST_CHARS characters (the
 * terminal joins them; only the last ends the line), never parting the two halves of a character outside the BMP.
 */
export function* listPieces(lines: readonly string[]): Generator<string, void, void> {
  let piece = ''
  let count = 0
  for (const line of lines) {
    let ended = `${line}\n`
    if (count === LIST_LINES || piece.length + ended.length > LIST_CHARS) {
      if (piece !== '') yield piece
      piece = ''
      count = 0
    }
    while (ended.length > LIST_CHARS) {
      const high = ended.charCodeAt(LIST_CHARS - 1)
      const cut = high >= 0xd800 && high <= 0xdbff ? LIST_CHARS - 1 : LIST_CHARS
      yield ended.slice(0, cut)
      ended = ended.slice(cut)
    }
    piece += ended
    count++
  }
  if (piece !== '') yield piece
}

/** The body of cnslist: the file read and compiled as cns reads and compiles it, then its listing, a piece a turn. */
function* cnslist(sys: Sys, argv: readonly string[]): Task<number> {
  const call = parseList(argv)
  if (!('file' in call)) {
    yield* sys.eprint(text(call))
    return 2
  }
  const read = yield* readProgram(sys, 'cnslist', call.file)
  if (typeof read === 'number') return read
  const compiled = compileProgram(read.source, read.name)
  // The compile and the listing are bounded by the file's size and take a turn each. A compile error and an internal
  // error of the listing are written by the one branch below, which every file that does not compile runs.
  if (compiled.ok) yield* sys.breathe()
  const listed = compiled.ok ? compiled.program.listing(call.plain) : compiled
  if (!listed.ok) {
    yield* sys.eprint(text(listed.shown))
    return 2
  }
  for (const piece of listPieces(listed.lines)) {
    yield* sys.breathe()
    yield* sys.print(piece)
  }
  return 0
}

const DEBUG_USAGE = 'usage: cnsdebug [-i input] [-s steps] file [argument ...]'
/** What cnsdebug shows before each line of words it reads. */
export const DEBUG_PROMPT = 'cnsdebug> '
/**
 * The most bytes a line of words may hold; a longer line is refused, but away from the terminal one that runs on for
 * WORD_LINE_READ bytes with no line end ends cnsdebug instead.
 */
export const WORD_LINE = 1_024
/** The most bytes -i may give the program: its whole input is read before the run starts. */
export const DEBUG_INPUT_MAX = 1_048_576
/**
 * The most bytes of one line of words read away from the terminal: a line with no line end in them (a device that never
 * ends one) ends cnsdebug with 2 rather than being read for ever.
 */
export const WORD_LINE_READ = 65_536

/** The answer to a line of words longer than WORD_LINE bytes. */
const TOO_LONG = Object.freeze({ out: Object.freeze([Object.freeze({ fd: 1 as const, text: `a line of words holds at most ${WORD_LINE} bytes` })]), going: false, done: false })

/** A call of cnsdebug as its options read: the program's input file, its step budget, the file and its arguments. */
interface DebugCall {
  readonly input: string | null
  readonly steps: number | null
  readonly file: string
  readonly args: readonly string[]
}

/**
 * cnsdebug's options, by cns's rules: letters may be joined, `-s5` or `-s 5`, `-i name` or `-iname`, `--` ends them,
 * and they stop at the file. The input holds the words, so neither the program nor its input can be `-`. A wrong call
 * is the lines to say instead.
 */
function parseDebug(argv: readonly string[]): DebugCall | readonly string[] {
  let input: string | null = null
  let steps: number | null = null
  let i = 1
  for (; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--') { i++; break }
    if (a.length < 2 || a[0] !== '-') break
    if (a.startsWith('--')) return [`cnsdebug: unknown option '${a}'`, DEBUG_USAGE]
    for (let j = 1; j < a.length; j++) {
      const c = a[j]
      if (c !== 'i' && c !== 's') return [`cnsdebug: unknown option '-${c}'`, DEBUG_USAGE]
      const value = j + 1 < a.length ? a.slice(j + 1) : argv[++i]
      if (value === undefined) return [`cnsdebug: option '-${c}' needs a value`, DEBUG_USAGE]
      if (c === 'i') {
        if (value === '-') return ['cnsdebug: -i must name a file: the input holds the words']
        input = value
      } else {
        const n = /^[0-9]+$/.test(value) ? Number(value) : 0
        if (n < 1 || n > STEPS_MAX) return [`cnsdebug: -s takes a whole number from 1 to ${STEPS_MAX}, not '${value}'`]
        steps = n
      }
      break
    }
  }
  if (i >= argv.length) return [DEBUG_USAGE]
  if (argv[i] === '-') return ['cnsdebug: the program must be a file: the input holds the words']
  return { input, steps, file: argv[i], args: argv.slice(i + 1) }
}

/**
 * The program's whole input for cnsdebug, from the file -i names: refused by its size before a byte is read (a device
 * unread), and again by what was read. A refusal is written as `cnsdebug: NAME: why`, and its status, 2, answered.
 */
function* readInput(sys: Sys, file: string): Task<Uint8Array | number> {
  const tooLarge = (size: number): string => `cnsdebug: ${file}: input too large (${size} bytes; the most is ${DEBUG_INPUT_MAX})\n`
  try {
    const st = yield* sys.stat(file)
    if (st.kind === 'stream') {
      yield* sys.eprint(`cnsdebug: ${file}: a device, not a file\n`)
      return 2
    }
    if (st.size > DEBUG_INPUT_MAX) {
      yield* sys.eprint(tooLarge(st.size))
      return 2
    }
    const bytes = yield* sys.readFile(file)
    if (bytes.length > DEBUG_INPUT_MAX) {
      yield* sys.eprint(tooLarge(bytes.length))
      return 2
    }
    return bytes
  } catch (e) {
    if (!(e instanceof OsError)) throw e
    yield* sys.eprint(`cnsdebug: ${file}: ${e.message}\n`)
    return 2
  }
}

/**
 * One line of words from the input, without its line end; null at the end of the input. At the terminal a read hands
 * one typed line whole, and the console shows DEBUG_PROMPT before it while this task's group holds the terminal (one
 * that does not is told its input has ended, and the prompt is not touched, so the shell's own stays as the shell left
 * it); anywhere else the line is read a byte at a time (as the shell's `read` reads), so nothing after it is taken from
 * the input. `long` is set, and the bytes past WORD_LINE dropped (with the start of a character the cut left
 * unfinished, so the text ends on a whole one), when the line holds more; a carriage return at its end is a blank
 * (stepper.ts word) and is not counted against WORD_LINE, so a words file with CR LF line ends is held to WORD_LINE as
 * one with LF is. Away from the terminal at most WORD_LINE_READ bytes of a line are read, a carriage return among them:
 * `endless` is set when none of them ended it (so a line of 65,535 bytes then CR LF ends cnsdebug, where the same line
 * then LF is refused as too long).
 */
function* readWords(sys: Sys, tty: boolean): Task<{ readonly text: string; readonly long: boolean; readonly endless: boolean } | null> {
  const bytes: number[] = []
  let long = false
  let ended = false
  let read = 0
  // Only a task whose group holds the terminal may read it (the kernel tells any other one its input has ended): the
  // prompt is set and cleared only then, so a cnsdebug in the background never blanks the shell's own.
  const mine = (): boolean => tty && sys.pgid === sys.terminalGroup
  if (mine()) sys.prompt(DEBUG_PROMPT, 'input')
  try {
    for (;;) {
      if (!tty && read >= WORD_LINE_READ) return { text: '', long: true, endless: true }
      const chunk = yield* sys.read(0, tty ? 65_536 : 1)
      if (chunk.length === 0) break
      read += chunk.length
      for (const b of chunk) {
        if (b === 10) { ended = true; break }
        // One byte past WORD_LINE is kept, so that a carriage return there, at the line's end, can be let go.
        if (bytes.length <= WORD_LINE) bytes.push(b)
        else long = true
      }
      if (ended) break
    }
  } finally {
    if (mine()) sys.prompt('')
  }
  if (bytes.length > WORD_LINE) {
    if (long || bytes[WORD_LINE] !== 13) long = true
    bytes.length = WORD_LINE
  }
  if (!ended && bytes.length === 0) return null
  return { text: new TextDecoder('utf-8').decode(Uint8Array.from(long ? whole(bytes) : bytes)), long, endless: false }
}

/** `bytes` without the start of a UTF-8 character that a cut left unfinished at their end. */
function whole(bytes: readonly number[]): readonly number[] {
  let lead = bytes.length - 1
  while (lead >= 0 && bytes.length - lead < 4 && (bytes[lead] & 0xc0) === 0x80) lead--
  if (lead < 0) return bytes
  const b = bytes[lead]
  const needs = b >= 0xf0 ? 4 : b >= 0xe0 ? 3 : b >= 0xc0 ? 2 : 1
  return bytes.length - lead < needs ? bytes.slice(0, lead) : bytes
}

/**
 * `text` without the blanks at its end: only the space, tab and carriage return the stepper splits words on
 * (stepper.ts word), so the echo of a line shows every character of the words it answers.
 */
function blanksDropped(text: string): string {
  let end = text.length
  while (end > 0 && (text[end - 1] === ' ' || text[end - 1] === '\t' || text[end - 1] === '\r')) end--
  return text.slice(0, end)
}

/**
 * Whether the ordinary and the error output reach one place, where a line on the error output also ends a line left
 * part written on the ordinary one: both the terminal, one file (the same device and node), or one pipe (the same
 * `pipe:[N]` among the task's descriptors, as /proc shows them); and only when the error output takes writes, which the
 * terminal's keyboard end (`2<&0`) and a file opened to read refuse, so that what the program writes there is not
 * lost while its line is taken as ended. One file opened twice (`> f 2>> f`) has two positions, and the layer gives a
 * program no way to tell it from one opened once (`> f 2>&1`): it is taken as one place, and each output writes over
 * the other there whatever cnsdebug does.
 */
function* joined(sys: Sys): Task<boolean> {
  if (!sys.isOpen(1) || !sys.isOpen(2)) return false
  try {
    let one = sys.isatty(1) && sys.isatty(2)
    if (!one && !sys.isatty(1) && !sys.isatty(2)) {
      const out = yield* sys.fstat(1)
      const err = yield* sys.fstat(2)
      if (out !== null && err !== null) one = out.dev === err.dev && out.ino === err.ino
      else if (out === null && err === null) {
        // Neither is a file or the terminal, so each is a pipe end: one pipe when both name the same.
        const fds = sys.ps().find((p) => p.pid === sys.pid)?.fds
        const label = fds?.[1]
        one = typeof label === 'string' && label.startsWith('pipe:[') && label === fds?.[2]
      }
    }
    if (!one) return false
    // A write of nothing changes nothing, and is refused where the error output cannot be written.
    yield* sys.write(2, new Uint8Array(0))
    return true
  } catch (e) {
    if (!(e instanceof OsError)) throw e
    return false
  }
}

/**
 * The body of cnsdebug: the file read and compiled as cns reads and compiles it, the input -i names read whole, one
 * snapshot of the city for a program that reads it, kept for every restart; then a line of words at a time, one a
 * turn, each answered (noirscript/stepper.ts), and a word that runs the program given one turn after another (go at
 * most QUANTUM steps a turn, the others an eighth of that), with a breath between. Away from the terminal each line of
 * words is written after the prompt before its answer, so what it writes reads as it would at the terminal, and a line
 * with no line end in its first WORD_LINE_READ bytes ends cnsdebug with 2.
 */
function* cnsdebug(c: ProgramConsole, sys: Sys, argv: readonly string[]): Task<number> {
  const call = parseDebug(argv)
  if (!('file' in call)) {
    yield* sys.eprint(text(call))
    return 2
  }
  const read = yield* readProgram(sys, 'cnsdebug', call.file)
  if (typeof read === 'number') return read
  let input: Uint8Array | undefined
  if (call.input !== null) {
    const got = yield* readInput(sys, call.input)
    if (typeof got === 'number') return got
    input = got
  }
  const { name, source } = read
  const compiled = compileProgram(source, name)
  if (!compiled.ok) {
    yield* sys.eprint(text(compiled.shown))
    return 2
  }
  // The compile, bounded by the file's size, takes a turn of its own, as cnslist's does.
  yield* sys.breathe()
  const program = compiled.program
  let tables: NoirTables | undefined
  if (program.usesTables) {
    try {
      tables = yield* snapshot(c)
    } catch (e) {
      yield* sys.eprint(`${name}: the city's tables could not be read: ${reason(e)}\n`)
      return 1
    }
  }
  const stepper = startStepper(program, { args: call.args, tables, input, limits: call.steps === null ? undefined : { steps: call.steps }, quantum: QUANTUM, joined: yield* joined(sys) })
  const tty = sys.isatty(0)
  // One turn of the stepper each turn of the system: its answer written, then a breath.
  let turn = stepper.start()
  for (;;) {
    yield* write(sys, turn.out)
    if (turn.done) break
    yield* sys.breathe()
    if (turn.going) {
      turn = stepper.more()
      continue
    }
    const line = yield* readWords(sys, tty)
    if (line === null) break
    if (line.endless) {
      yield* sys.eprint(`cnsdebug: a line of words with no line end in its first ${WORD_LINE_READ} bytes\n`)
      return 2
    }
    // The line after the prompt, as the terminal would show it, without the blanks (space, tab, CR) at its end.
    if (!tty) yield* sys.print(`${blanksDropped(`${DEBUG_PROMPT}${line.text}`)}\n`)
    turn = line.long ? TOO_LONG : stepper.word(line.text)
  }
  return stepper.status
}

/** The programs written in Crimson Noir Script, by the name each runs by under /bin: `cns`, `cnslist`, `cnsdebug`. */
export function cnsPrograms(c: ProgramConsole): Readonly<Record<string, Program>> {
  return Object.freeze({
    cns: (sys: Sys, argv: readonly string[]) => cns(c, sys, argv),
    cnslist: (sys: Sys, argv: readonly string[]) => cnslist(sys, argv),
    cnsdebug: (sys: Sys, argv: readonly string[]) => cnsdebug(c, sys, argv),
  })
}

/**
 * Their manual pages: `cns`, `cnslist`, `cnsdebug`, and `noir`, the language's own page, which the console's noir lines
 * share.
 */
export const CNS_MANUAL: Readonly<Record<string, string>> = Object.freeze({
  cns: `NAME
    cns - run a program written in Crimson Noir Script

USAGE
    cns [-n] [-t] [-s steps] file [argument ...]
    cns [-n] [-t] [-s steps] - [argument ...]

WHAT IT DOES
    Reads the file, checks all of it, then runs it: a file with an error
    anywhere never starts. The words after the file are the program's
    arguments. With - the program is read from the input, and its own
    input is then empty.
    print and println write lines to the output, eprint and eprintln to
    the error output, in the order the program wrote them; put_byte
    writes one byte. read_byte, has_input, read_i32 and read_f32 read
    the input. exit(n) ends the program with status n.
    A file whose first line is #!/bin/cns runs by its name once it may
    be run (chmod +x), from ~/bin for example. That line is read as an
    empty one, so line numbers still count it.
    The program runs in turns of 16384 steps and lets the rest of the
    system run between them. Ctrl+C ends it at the end of a turn.

OPTIONS
    -n         check the file and run nothing
    -t         when the run ends, write how many steps it took to the
               error output
    -s steps   the step budget, a whole number from 1 to 1000000000;
               100000000 unless given. Running out is an error.

NOTES
    A program starts afresh each time: it never sees what noir lines
    defined, and they never see it. It reads the city's tables as they
    were when it started, and cannot change the city: tune, intent,
    cull, steer and the first walk's exam are refused in a file. The
    words a file adds are not words of a noir line (man noir lists
    them). Arguments and input words are decimal numbers only. A file
    holds at most 32768 bytes of UTF-8 text. There are no strings,
    bytes, structs or pointers yet, and a program cannot open files:
    it has its arguments, its input and its two outputs.

STATUS
    0 when the program ran to its end; n & 255 for exit(n), so exit(256)
    is 0 and exit(-1) is 255. 1 when it failed while running. 2 when
    nothing ran: a wrong call, or a file that could not be read or did
    not compile. 130 after Ctrl+C, 143 after stop, 141 when what it
    writes to has gone.

EXAMPLE
    echo 'print(arg_i32(0) * 2);' > double.cns; cns double.cns 21

SEE ALSO
    cnsdebug, cnslist, noir, sh
`,
  cnslist: `NAME
    cnslist - list the orders a Crimson Noir Script file compiles to

USAGE
    cnslist [-p] file
    cnslist [-p] -

WHAT IT DOES
    Reads the file and checks and compiles all of it, as cns does, then
    prints the orders it compiled to instead of running them. Each
    function comes under a line that names it and gives its frame and
    its stack, the functions in the order the file has them and then
    the file's top level, <main>, an empty line between two. An order is
    one line: where it starts, its name and its operands. Before the
    orders of a statement comes a line that starts with ; and gives the
    number and the text of the line the statement starts on (statements
    that share a line share it), so the orders can be read against the
    source. With - the program is read from the input.

OPTIONS
    -p     plain: only the headers and the orders, as noir asm lists the
           same source typed at the prompt before anything was defined

NOTES
    Options go before the file, and only one file can be named. A line
    of the file is shown without the blanks at its ends, each tab or
    other control character in it (a carriage return, a backspace, an
    escape) as a space, and cut after 120 characters, with ... added. A
    statement that goes on over more lines is listed under the line it
    starts on, but the value a block ends with and each else if come
    under the lines they start on, and what follows a block under the
    line of the statement around it again. So the orders of one line can
    come in more than one stretch: the step and the jump back of a loop
    follow its body, under the loop's line again, and the end of a
    function comes under its closing brace. Nothing runs, so the city is
    never read. A long listing is written a piece at a time, and the
    rest of the system runs between two pieces.

STATUS
    0 when the file was listed. 1 when the listing could not be written
    (a full disk, say), with the system's message. 2 when nothing was
    listed: a wrong call, a file that could not be read or did not
    compile, or an internal error. 130 after Ctrl+C, 143 after stop, 141
    when what it writes to has gone.

EXAMPLE
    echo 'print(1 + 2);' > three.cns; cnslist three.cns

SEE ALSO
    cns, cnsdebug, noir, sh
`,
  cnsdebug: `NAME
    cnsdebug - step through a run of a Crimson Noir Script file

USAGE
    cnsdebug [-i input] [-s steps] file [argument ...]

WHAT IT DOES
    Reads the file and checks all of it, as cns does, then starts the
    program stopped before its first order and reads words from the
    input, a line at a time, at the prompt cnsdebug>. The words after
    the file are the program's arguments. These are the words:
      mark LINE|FN  stop before the code of a line, or the start of a fn
      unmark N|all  take mark N off, or every mark
      marks         list the marks
      go [STEPS]    run on to a mark or the end, or for STEPS steps
      step          run to the next line, into a fn if one is called
      over          run to the next line, calls and all
      out           run until the running fn returns
      order         run one order
      here          where the run stands, its next order and its steps
      lines [LINE]  the source around where it stands, or around LINE
      show NAME     a variable's value; show NAME[i] one element
      locals        the running fn's variables that hold a value
      globals       the program's globals
      calls         the open calls, the running fn first
      restart       run the program again from the start, marks kept
      words [WORD]  this list, or more about one word
      quit          leave cnsdebug
    An empty line repeats the last step, over, out or order. After each
    word that runs the program, and after here and restart, cnsdebug
    says where the run stands. What the program writes comes out as it
    runs, among cnsdebug's own lines.

OPTIONS
    -i input   the program's input: the whole file, read before the run
               starts, at most 1048576 bytes; empty unless given
    -s steps   the step budget, a whole number from 1 to 1000000000;
               100000000 unless given. Running out is an error.

NOTES
    A mark changes no step: a run stopped at marks takes the steps it
    takes without them, the steps cns -t counts. over and out stop at a
    mark on the way, as go does, so out can stop before the running fn
    returns. go runs in turns of 16384 steps, and step, over, out and
    order in turns of 2048, and the rest of the system runs between
    them, so Ctrl+C ends cnsdebug while it runs. step, over and out give
    up after 1000000 steps and say where the run still is; the next one
    begins there, so after over gives up inside a call, the next over
    stops inside it, and out runs until the fn the run stands in
    returns. When the run fails, cnsdebug shows what cns would show, and
    the run stays as it stood: here, calls, locals and show read it,
    with the variables that held a value at the order that failed.
    restart starts it again, with the same arguments, input and city,
    and the marks kept.
    The input holds the words, so neither the program nor its input can
    be -. Away from the terminal each line of words is shown after the
    prompt, before its answer. A line of words holds at most 1024 bytes,
    and away from the terminal one with no line end in its first 65536
    bytes ends cnsdebug.
    A value longer than 1024 characters is not shown: show NAME[i] shows
    one element. locals, globals, calls and marks show at most 64, and
    locals each name once: where a block or a for names one again, only
    the inner one, which show reads too. When the program has written
    part of a line, cnsdebug ends that line before it says anything; a
    line the program ends on its error output ends it too where both
    outputs reach one place (the terminal, one file, one pipe). One file
    opened twice for them (> f 2>> f) counts as one place, and each
    output writes over the other there.

STATUS
    The program's own status once it ended, 1 once it failed, and 0 when
    the words ended (quit, or the end of the input) before the run did.
    1 when the city's tables could not be read for it, and 1, with the
    system's message, when what it writes could not be written or its
    words could not be read (a full disk, a closed descriptor). 2 when
    nothing ran: a wrong call, a file or an input that could not be
    read, or a file that did not compile; 2 away from the terminal at a
    line of words with no line end in its first 65536 bytes, and after
    an internal error. 130 after Ctrl+C, 143 after stop, 141 when what
    it writes to has gone.

EXAMPLE
    printf 'let x = 6;\\nprint(x * 7);\\n' > six.cns
    printf 'step\\nshow x\\nquit\\n' | cnsdebug six.cns

SEE ALSO
    cns, cnslist, noir, sh
`,
  noir: `NAME
    noir - Crimson Noir Script, typed at the prompt or kept in a file

USAGE
    noir source
    cns file [argument ...]

WHAT IT DOES
    Crimson Noir Script is the console's typed, compiled language. A
    noir line typed at the prompt is checked, compiled and run at once,
    and what it defines lasts for the console session; noir asm shows
    the orders a line turns into. The tutorial teaches it.
    A program kept in a file is run by cns, and cnslist lists the orders
    it turns into. It is the same language, with words only a file has:
      arg_count()            how many arguments it was given
      arg_i32(i), arg_f32(i) argument i (from 0) as a number
      read_byte()            the next byte of the input, -1 at its end
      has_input()            whether a word is left in the input
      read_i32(), read_f32() the next word of the input as a number
      put_byte(b)            writes the byte b & 255 to the output
      eprint(...)            like print, to the error output
      eprintln(...)          like println, to the error output
      exit(n)                ends the program with status n & 255
    A file's first line may be #!/bin/cns, so that it runs by its name.

NOTES
    On a noir line these are ordinary names, as they always were: let
    exit = 3; is a line that works. A program in a file cannot change
    the city. Runs are counted in steps, and the same program takes the
    same steps on every machine.

SEE ALSO
    cns, cnsdebug, cnslist, sh
`,
})
