// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is /bin/cns, the program that runs a program written in Crimson Noir Script and kept in
 * a file, and it is the one place where the language (noirscript/) and the console's operating layer (os/) meet:
 * neither folder imports the other, and the types of the layer's programs are derived here from what it exports.
 * `cns` reads the file (refused by its size before it is read, a device refused unread, then decoded as UTF-8 text),
 * has the language check and compile all of it, and only then runs it, in turns of QUANTUM steps with a breath between
 * them (one quantum lasting across its stops for input), so a long program never holds the page and Ctrl+C or `stop`
 * ends it at the end of a turn. What the program writes goes to the task's outputs in the order it was written; its
 * input is read from the task's input only when it asks for more; and a program that reads the city gets one snapshot
 * of the tables, taken when it starts and counted against the console's share of the city per turn
 * (ProgramConsole.paced). Its status is the program's: 0 at its end, n & 255 for exit(n),
 * 1 when it failed while running (or the city's tables could not be read for it), 2 when nothing ran (a wrong call, or
 * a file that could not be read or did not compile). The manual pages `cns` and `noir` are kept here, beside the
 * program they describe. commands.ts builds the console object beside cityFiles and adds the programs and the pages to
 * the system.
 * What breaks if it is removed? /bin/cns and its pages are gone: a program in a file has nothing to run it, and a
 * script whose first line is #!/bin/cns no longer runs.
 */
import { Later, OsError } from './os/index.ts'
import type { SystemOptions } from './os/index.ts'
import { MAX_SOURCE, compileProgram } from './noirscript/index.ts'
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

/** The body of cns. */
function* cns(c: ProgramConsole, sys: Sys, argv: readonly string[]): Task<number> {
  const call = parse(argv)
  if (!('file' in call)) {
    yield* sys.eprint(text(call))
    return 2
  }
  const fromInput = call.file === '-'
  const name = fromInput ? '(standard input)' : call.file
  const tooLarge = (size: string): string => `cns: ${name}: source too large (${size} bytes; the most is ${MAX_SOURCE})\n`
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
      const st = yield* sys.stat(call.file)
      if (st.kind === 'stream') {
        yield* sys.eprint(`cns: ${name}: a device, not a file\n`)
        return 2
      }
      if (st.size > MAX_SOURCE) {
        yield* sys.eprint(tooLarge(String(st.size)))
        return 2
      }
      bytes = yield* sys.readFile(call.file)
      if (bytes.length > MAX_SOURCE) {
        yield* sys.eprint(tooLarge(String(bytes.length)))
        return 2
      }
    }
  } catch (e) {
    if (!(e instanceof OsError)) throw e
    yield* sys.eprint(`cns: ${name}: ${e.message}\n`)
    return 2
  }
  let source: string
  try {
    source = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    yield* sys.eprint(`cns: ${name}: not UTF-8 text\n`)
    return 2
  }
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

/** The programs written in Crimson Noir Script, by the name each runs by under /bin: `cns`. */
export function cnsPrograms(c: ProgramConsole): Readonly<Record<string, Program>> {
  return Object.freeze({ cns: (sys: Sys, argv: readonly string[]) => cns(c, sys, argv) })
}

/** Their manual pages: `cns`, and `noir`, the language's own page, which the console's noir lines share. */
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
    noir, sh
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
    A program kept in a file is run by cns. It is the same language,
    with words only a file has:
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
    cns, sh
`,
})
