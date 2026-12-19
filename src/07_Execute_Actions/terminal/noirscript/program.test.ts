// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It pins Crimson Noir Script's file surface (program.ts, input.ts and the file's orders in
 * vm.ts): a '#!' first line read as empty; a whole file checked before anything runs; the size limit; the error with its
 * source line and caret; the argument grammar, each argument parsed once; exit's status; print, eprint and put_byte in
 * the order written; input that gives the same output and the same steps however it is cut into pieces; the pause once
 * a turn has queued 65,536 characters, and a printed line of at most that many; the city's writes and the exam refused
 * at compile time; when a program reads the city; a file's line table; the failure text with the calls that led to it;
 * a file order on a line run as an internal error; that a run is its own (no memory shared with another run or a
 * session); that a line-compatible file gives a noir line's output and steps; against b1250e7, that a noir line
 * typed at the console still gives exactly what it gave there; and, for a debugger, that BREAK in a run's own copy of
 * the code stops the run before an order without taking a step, that a resume counts what its caller's turn queued,
 * and that a failed run's frame can be read as it stood.
 * What breaks if it is removed? A program in a file could start before its last line was checked, read its input
 * differently in pieces, point an error at the wrong line, reach the city, or move what a noir line gives, unnoticed.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Stmt } from './ast.ts'
import { tyWidth } from './ast.ts'
import { compile } from './compiler.ts'
import type { NoirLimits, NoirOut, NoirProgram, NoirStop, NoirTables } from './index.ts'
import { EMPTY_TABLES, FILE_LIMITS, LIMITS, MAX_SOURCE, NoirSession, compileProgram } from './index.ts'
import { InputBuffer } from './input.ts'
import { parse } from './parser.ts'
import type { ProgramParts } from './program.ts'
import { failedStop, lineBefore, programParts, runInput, takeWritten } from './program.ts'
import { check } from './types.ts'
import type { CompiledFn, FileSurface, RunState } from './vm.ts'
import { BREAK, DEFAULT_LOCKED, DEFAULT_NO_EXAM, OPERANDS, Op, TURN_OUT, begin, execute, makeArena, openCall, resume } from './vm.ts'

const NAME = 'test.cns'

/** An ASCII text as bytes. */
const bytes = (s: string): Uint8Array => Uint8Array.from(s, (c) => c.charCodeAt(0))

/** The program `src` compiles to; the test fails when it does not compile. */
function program(src: string, name = NAME): NoirProgram {
  const c = compileProgram(src, name)
  if (!c.ok) return assert.fail(`${JSON.stringify(src)} did not compile: ${c.shown.join(' / ')}`)
  return c.program
}

/** What a source that does not compile answers. */
function refused(src: string, name = NAME): { readonly line: number; readonly col: number; readonly shown: readonly string[] } {
  const c = compileProgram(src, name)
  if (c.ok) return assert.fail(`${JSON.stringify(src)} compiled`)
  return { line: c.line, col: c.col, shown: c.shown }
}

interface How {
  readonly args?: readonly string[]
  /** The whole standard input, given in pieces of `piece` bytes (all at once by default), then its end. */
  readonly input?: string | Uint8Array
  readonly piece?: number | ((at: number) => number)
  readonly quota?: number
  readonly tables?: NoirTables
  readonly limits?: Partial<NoirLimits>
}

interface Ran {
  readonly stop: NoirStop
  readonly written: readonly NoirOut[]
  readonly steps: number
  /** The resumes that answered paused, and those that answered input. */
  readonly pauses: number
  readonly inputs: number
}

/** Starts a run and resumes it with `quota` until it ends or fails, giving the next piece of its input whenever it asks. */
function drive(p: NoirProgram, how: How = {}): Ran {
  const input = typeof how.input === 'string' ? bytes(how.input) : (how.input ?? new Uint8Array(0))
  const piece = how.piece ?? Infinity
  const run = p.start({ args: how.args ?? [], tables: how.tables, limits: how.limits })
  const written: NoirOut[] = []
  let at = 0
  let pauses = 0
  let inputs = 0
  for (let k = 0; k < 10_000_000; k++) {
    const stop = run.resume(how.quota ?? Infinity)
    written.push(...run.take())
    if (stop.kind === 'paused') { pauses++; continue }
    if (stop.kind === 'input') {
      inputs++
      if (at < input.length) {
        const size = typeof piece === 'number' ? piece : piece(at)
        run.give(input.subarray(at, Math.min(input.length, at + size)))
        at = Math.min(input.length, at + size)
      } else run.give(null)
      continue
    }
    return { stop, written, steps: run.steps, pauses, inputs }
  }
  return assert.fail('the run never ended')
}

/** What a run wrote, as text: `1:line`, `2:line`, or `b:` and the bytes, one entry per take. */
const transcript = (written: readonly NoirOut[]): string[] => written.map((w) => ('text' in w ? `${w.fd}:${w.text}` : `b:${Array.from(w.bytes).join(',')}`))

/** The lines a run printed to fd 1. */
const printed = (written: readonly NoirOut[]): string[] => written.flatMap((w) => ('text' in w && w.fd === 1 ? [w.text] : []))

/** Runs `src` with `how` and answers its stop, steps and transcript. */
const outcome = (src: string, how: How = {}): { stop: NoirStop; steps: number; out: string[] } => {
  const r = drive(program(src), how)
  return { stop: r.stop, steps: r.steps, out: transcript(r.written) }
}

const SQUARES = 'fn square(n: i32) -> i32 {\n  n * n\n}\nlet mut total = 0;\nfor i in 1..4 {\n  print(i, square(i));\n  total += square(i);\n}\nprint(total);\n'
const WALLS = 'fn third(xs: [i32; 3], i: i32) -> i32 {\n  // the element at i\n  xs[i]\n}\nlet xs = [10, 20, 30];\nprint(third(xs, 2));\nprint(third(xs, 3));\n'
const SUM = '#!/bin/cns\n// sum: adds its arguments, or the numbers on its input\nlet mut total = 0;\nif arg_count() > 0 {\n  for i in 0..arg_count() { total += arg_i32(i); }\n} else {\n  while has_input() { total += read_i32(); }\n}\nprint(total);\nif total > 100 { exit(3); }\n'

/** The city of session.test.ts's fake host, copied (a test cannot import another): ten crowd rows, three cars. */
const CITY: NoirTables = {
  crowd: { n: 10, x: Float32Array.from([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]), z: Float32Array.from([0.5, -0.5, 1.5, -1.5, 2.5, -2.5, 3.5, -3.5, 4.5, -4.5]) },
  cars: { n: 3, x: Float32Array.of(0, 10, 20), z: Float32Array.of(0, -10, 5), heading: Float32Array.of(0, 1.5, 3), speed: Float32Array.of(3, 6, 9.5), mode: Int32Array.of(0, 1, 2) },
  kernel: { law1: 1, law2: 2, law3: 3, flips: 4, shielded: true },
  frame: { fps: 60, ms: 16.5, p95: 20.25 },
}

// ---------------------------------------------------------------------------------------------------
// The sum example

test('the sum example adds its arguments, or the numbers on its input, and ends with 3 past 100', () => {
  assert.deepEqual(outcome(SUM, { args: ['1', '2', '3'] }), { stop: { kind: 'ended', status: 0 }, steps: 64, out: ['1:6'] })
  const hundred = Array.from({ length: 100 }, (_, i) => `${i + 1}\n`).join('')
  const whole = outcome(SUM, { input: hundred })
  assert.deepEqual([whole.stop, whole.out], [{ kind: 'ended', status: 3 }, ['1:5050']])
  assert.equal(outcome(SUM, { input: hundred, piece: 1, quota: 5 }).steps, whole.steps, 'the same steps, one byte per piece and five steps per turn')
  assert.deepEqual(FILE_LIMITS, { steps: 100_000_000, out: Number.MAX_SAFE_INTEGER, cells: 262_144, depth: 1_024 })
  assert.ok(Object.isFrozen(FILE_LIMITS))
  assert.equal(MAX_SOURCE, 32_768)
})

// ---------------------------------------------------------------------------------------------------
// '#!', the whole file, the size and the caret

test('#!: a first line starting #! reads as empty, so an error on line 3 says 3; a # anywhere else is the line\'s error; a file of only #!/bin/cns runs and ends 0', () => {
  assert.deepEqual(refused('#!/bin/cns\n// a comment\nprint(nope);\n', 'bad.cns'), { line: 3, col: 7, shown: ['bad.cns:3:7: unknown name \'nope\'', '    print(nope);', '          ^'] })
  assert.deepEqual(refused('#!/bin/cns -s 50000000\n\n  print(nope);').shown[0], 'test.cns:3:9: unknown name \'nope\'')
  assert.deepEqual(outcome('#!/bin/cns'), { stop: { kind: 'ended', status: 0 }, steps: 1, out: [] })
  assert.deepEqual(outcome('#!/bin/cns\n'), { stop: { kind: 'ended', status: 0 }, steps: 1, out: [] })
  assert.deepEqual(outcome('#!/bin/cns\r\nprint(1);').out, ['1:1'])
  assert.deepEqual(refused('print(1);\n#!/bin/cns').shown, ['test.cns:2:1: unexpected character \'#\'', '    #!/bin/cns', '    ^'])
  assert.deepEqual(refused(' #!/bin/cns\nprint(1);').shown[0], 'test.cns:1:2: unexpected character \'#\'')
  assert.deepEqual(refused('print(1); # no').shown[0], 'test.cns:1:11: unexpected character \'#\'')
})

test('the whole file is checked before anything runs: an error on the last line leaves nothing to run, and calls may go forward and back', () => {
  const r = refused('print(1);\nprint(2);\nlet x: i32 = true;\n')
  assert.deepEqual(r, { line: 3, col: 14, shown: ['test.cns:3:14: cannot initialize i32 \'x\' with bool', '    let x: i32 = true;', '                 ^'] })
  const mutual = 'print(even(10), odd(7));\nfn even(n: i32) -> bool { if n == 0 { true } else { odd(n - 1) } }\nfn odd(n: i32) -> bool { if n == 0 { false } else { even(n - 1) } }\n'
  assert.deepEqual(outcome(mutual).out, ['1:true true'])
})

test('size: 32768 characters compile, 32769 are refused by count before anything else', () => {
  const fits = `print(1);${' '.repeat(MAX_SOURCE - 9)}`
  assert.equal(fits.length, 32_768)
  assert.deepEqual(outcome(fits).out, ['1:1'])
  assert.deepEqual(refused(`${fits} `, 'big.cns'), { line: 0, col: 0, shown: ['big.cns: source too large (32769 characters; the most is 32768)'] })
  assert.deepEqual(refused(`${'x'.repeat(MAX_SOURCE + 1)}`, 'big.cns').shown, ['big.cns: source too large (32769 characters; the most is 32768)'])
})

test('the caret: a tab is one column and one space, a line over 120 characters is not shown, an error at the end of the file shows its last line, and a refusal with no place has none', () => {
  assert.deepEqual(refused('let a = 1;\n\tprint(nope);').shown, ['test.cns:2:8: unknown name \'nope\'', '     print(nope);', '           ^'])
  assert.deepEqual(refused('\t\tlet x = 1 +\ttrue;').shown, ['test.cns:1:13: type mismatch: i32 + bool', '      let x = 1 + true;', '                ^'])
  const long = (n: number): string => { const head = 'let x = nope; //'; return head + 'c'.repeat(n - head.length) }
  assert.equal(long(121).length, 121)
  assert.deepEqual(refused(long(121)).shown, ['test.cns:1:9: unknown name \'nope\''])
  assert.deepEqual(refused(long(120)).shown, ['test.cns:1:9: unknown name \'nope\'', `    ${long(120)}`, `${' '.repeat(12)}^`])
  assert.deepEqual(refused('let a = 1;\nprint(a').shown, ['test.cns:2:8: expected \')\', got end of input', '    print(a', '           ^'])
  assert.deepEqual(refused('print(1);\r\nprint(nope);\r\n').shown, ['test.cns:2:7: unknown name \'nope\'', '    print(nope);', '          ^'], 'a carriage return before the line end is not shown')
  // A file that ends in a line end (as echo, a heredoc or an editor writes one), in CRLF or in blank lines: an error at
  // the end of the input is placed at the end of its last line that is not blank, as in a file without them, and never
  // on a line past the end with nothing to show.
  assert.deepEqual(refused('let a = 1;\nprint(a\n'), { line: 2, col: 8, shown: ['test.cns:2:8: expected \')\', got end of input', '    print(a', '           ^'] })
  const open = { line: 2, col: 12, shown: ['eof.cns:2:12: expected \'}\', got end of input', '      print(1);', '               ^'] }
  assert.deepEqual(refused('fn f() {\n  print(1);\n', 'eof.cns'), open)
  assert.deepEqual(refused('fn f() {\r\n  print(1);\r\n', 'eof.cns'), open)
  assert.deepEqual(refused('fn f() {\n  print(1);\n\n \t\r\n\n', 'eof.cns'), open)
  assert.deepEqual(refused('#!/bin/cns\nfn f() {\n').shown, ['test.cns:2:9: expected \'}\', got end of input', '    fn f() {', '            ^'])
  // The caret lines up only under ASCII: after a character that is not (U+1D465 is two UTF-16 units and the column
  // counts both, but the screen shows one), the line is shown without it. A line's 120 characters are code points.
  assert.deepEqual(refused('print("\u{1D465}", nope);', 'astral.cns').shown, ['astral.cns:1:13: unknown name \'nope\'', '    print("\u{1D465}", nope);'])
  assert.deepEqual(refused('let a = 1; // \u00e9\nprint(nope); // \u00e9').shown, ['test.cns:2:7: unknown name \'nope\'', '    print(nope); // \u00e9', '          ^'], 'what comes after the column does not move it')
  const smiles = (n: number): string => `let x = nope; //${'\u{1F600}'.repeat(n)}`
  assert.deepEqual([smiles(55).length, Array.from(smiles(55)).length], [126, 71])
  assert.deepEqual(refused(smiles(55)).shown, ['test.cns:1:9: unknown name \'nope\'', `    ${smiles(55)}`, `${' '.repeat(12)}^`])
  assert.deepEqual(refused(smiles(105)).shown, ['test.cns:1:9: unknown name \'nope\''], '121 code points')
  // Memory is refused with no line or column: the globals would not fit the arena.
  assert.deepEqual(refused('let a = [0; 200000];', 'mem.cns'), { line: 0, col: 0, shown: ['mem.cns: memory exhausted'] })
})

// ---------------------------------------------------------------------------------------------------
// Arguments and exit

/** What `print(arg_KIND(0));` gives for one argument: the line printed, or the first line of the failure. */
function arg(kind: 'i32' | 'f32', text: string): string {
  const r = drive(program(`print(arg_${kind}(0));`), { args: [text] })
  if (r.stop.kind === 'ended') return printed(r.written).join(' ')
  assert.equal(r.stop.kind, 'failed')
  return r.stop.kind === 'failed' ? r.stop.shown[0]! : ''
}

test('arguments: decimal integers within i32 and decimal floats with a finite f32, counted from 0; anything else is refused by name, and an index past them is main\'s bounds error', () => {
  assert.equal(arg('i32', '2147483647'), '2147483647')
  assert.equal(arg('i32', '-2147483648'), '-2147483648')
  assert.equal(arg('i32', '2147483648'), 'test.cns:1: argument 0 is not an i32: \'2147483648\'')
  assert.equal(arg('i32', '+5'), '5')
  assert.equal(arg('i32', '-0'), '0')
  assert.equal(arg('i32', '007'), '7')
  for (const bad of [' 5', '0x10', '5 ', '', '1.5', '1e3', 'x', '--1']) assert.equal(arg('i32', bad), `test.cns:1: argument 0 is not an i32: '${bad}'`, bad)
  assert.equal(arg('i32', 'a\nb\u00e9'), 'test.cns:1: argument 0 is not an i32: \'a?b?\'', 'a character that is not printable ASCII shows as ?')
  assert.equal(arg('f32', '1.5'), '1.5')
  assert.equal(arg('f32', '-2e3'), '-2000')
  assert.equal(arg('f32', '.5'), '0.5')
  assert.equal(arg('f32', '7'), '7')
  assert.equal(arg('f32', '1.'), '1')
  assert.equal(arg('f32', '+0.1'), '0.1')
  assert.equal(arg('f32', '3.4028235e38'), '3.4028235e+38')
  for (const bad of ['1e39', 'nan', 'NaN', 'inf', 'Infinity', '0x10', '.', 'e5', '1e', ' 1.5']) assert.equal(arg('f32', bad), `test.cns:1: argument 0 is not an f32: '${bad}'`, bad)
  const two = program('print(arg_count());\nprint(arg_i32(1));\nprint(arg_i32(arg_count()));\n')
  const r = drive(two, { args: ['1', '22'] })
  assert.deepEqual(printed(r.written), ['2', '22'])
  assert.deepEqual(r.stop, { kind: 'failed', error: 'index 2 out of bounds (len 2)', line: 3, fault: 'bounds', shown: ['test.cns:3: index 2 out of bounds (len 2)', '    print(arg_i32(arg_count()));'] })
  const negative = drive(program('print(arg_f32(-1));'), { args: ['1'] })
  assert.equal(negative.stop.kind === 'failed' && negative.stop.error, 'index -1 out of bounds (len 1)')
  const named = drive(program('let a = arg_i32(0);\nlet b = arg_i32(1);\n'), { args: ['1', 'x'] })
  assert.deepEqual(named.stop, { kind: 'failed', error: 'argument 1 is not an i32: \'x\'', line: 2, shown: ['test.cns:2: argument 1 is not an i32: \'x\'', '    let b = arg_i32(1);'] })
  assert.deepEqual(outcome('print(arg_count());').out, ['1:0'], 'no arguments')
  // An argument is parsed once for each type, however often it is read, so a loop over a long one (the kernel lets an
  // argument be up to 128 KiB) does not parse all of it at every step: 2,000 reads look at its text twice.
  const loop = 'let mut x = 0;\nlet mut y = 0.0;\nfor i in 0..1000 {\n  x = arg_i32(0);\n  y = arg_f32(0);\n}\nprint(x, y);\n'
  const compiled = compile(check(parse(loop), { globals: new Map(), fns: new Map(), nextFnIndex: 0, file: true }), { globalTop: 0, cells: FILE_LIMITS.cells, lineCells: FILE_LIMITS.cells })
  let looked = 0
  const long = `+${'0'.repeat(100_000)}7`
  const args: string[] = []
  Object.defineProperty(args, 0, { get: () => { looked++; return long }, enumerable: true })
  const file: FileSurface = { args, argI32: [], argF32: [], input: new InputBuffer(), written: [] }
  const ran = execute({ arena: makeArena(FILE_LIMITS.cells), fns: compiled.fns, main: compiled.main, globalTop: compiled.globalTop, tables: EMPTY_TABLES, write: undefined, locked: DEFAULT_LOCKED, exam: undefined, noExam: DEFAULT_NO_EXAM, limits: FILE_LIMITS, file })
  assert.deepEqual([ran.error, file.written, looked], [undefined, [{ fd: 1, text: '7 7' }], 2])
  assert.equal(ran.steps, drive(program(loop), { args: ['7'] }).steps, 'and the steps are a short argument\'s')
})

test('exit: the status is n & 255, the output before it is kept, it ends the run from inside a fn, and reaching the end is 0', () => {
  assert.deepEqual(outcome('exit(256);').stop, { kind: 'ended', status: 0 })
  assert.deepEqual(outcome('exit(-1);').stop, { kind: 'ended', status: 255 })
  assert.deepEqual(outcome('exit(3);').stop, { kind: 'ended', status: 3 })
  assert.deepEqual(outcome('print(1);\neprint(2);\nput_byte(65);\nexit(7);\nprint(3);\n'), { stop: { kind: 'ended', status: 7 }, steps: 8, out: ['1:1', '2:2', 'b:65'] })
  assert.deepEqual(outcome('fn quit(n: i32) {\n  print(n);\n  exit(n);\n}\nfor i in 40..50 { if i == 42 { quit(i); } }\nprint(0);\n').stop, { kind: 'ended', status: 42 })
  assert.deepEqual(outcome('print(1);').stop, { kind: 'ended', status: 0 })
  // A run that ended answers the same stop to every later resume, and takes nothing more.
  const run = program('print(1); exit(9);').start({ args: [] })
  const first = run.resume(Infinity)
  assert.deepEqual(first, { kind: 'ended', status: 9 })
  assert.equal(run.resume(Infinity), first)
  assert.equal(run.resume(0), first)
  assert.deepEqual(transcript(run.take()), ['1:1'])
  assert.deepEqual(run.take(), [])
})

// ---------------------------------------------------------------------------------------------------
// Output and input

test('order of output: print and println to fd 1, eprint and eprintln to fd 2 and put_byte\'s bytes come out of take() in the order written, a run of bytes merged', () => {
  const src = 'print(1);\neprint("a", 2);\nput_byte(72);\nput_byte(105);\nput_byte(256 + 10);\nprintln(3, 1.5);\neprintln(true);\nput_byte(-1);\nput_byte(7u);\n'
  const r = drive(program(src))
  assert.deepEqual(r.written, [
    { fd: 1, text: '1' }, { fd: 2, text: 'a 2' }, { fd: 1, bytes: Uint8Array.of(72, 105, 10) }, { fd: 1, text: '3 1.5' }, { fd: 2, text: 'true' }, { fd: 1, bytes: Uint8Array.of(255, 7) },
  ])
  // A take between two bytes splits the run, never the order.
  const slow = drive(program(src), { quota: 1 })
  assert.deepEqual(slow.written.flatMap((w) => ('text' in w ? [`${w.fd}:${w.text}`] : Array.from(w.bytes, (b) => `b:${b}`))), ['1:1', '2:a 2', 'b:72', 'b:105', 'b:10', '1:3 1.5', '2:true', 'b:255', 'b:7'])
  assert.equal(slow.steps, r.steps)
})

test('input: read_byte, has_input, read_i32 and read_f32 give the same output and the same steps one byte per piece, in random pieces or all at once, at any quantum', () => {
  const src = [
    'let a = read_i32();',
    'let b = read_f32();',
    'let c = read_byte();',
    'let d = read_byte();',
    'print(a, b, c, d);',
    'let mut words = 0;',
    'while has_input() {',
    '  let w = read_i32();',
    '  words += 1;',
    '  print(w);',
    '}',
    'print(words, read_byte(), read_byte(), has_input());',
  ].join('\n')
  const input = '  12\t-3.5e1\nx7 +8\n 9  10 \r\n'
  const p = program(src)
  const whole = drive(p, { input })
  assert.deepEqual(whole.stop, { kind: 'ended', status: 0 })
  assert.deepEqual(printed(whole.written), ['12 -35 10 120', '7', '8', '9', '10', '4 -1 -1 false'])
  let seed = 7
  const random = (): number => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return 1 + (seed % 5) }
  for (const piece of [1, 2, 3, 64, random]) {
    for (const quota of [1, 3, 17, Infinity]) {
      const r = drive(p, { input, piece, quota })
      assert.deepEqual([r.stop, transcript(r.written), r.steps], [whole.stop, transcript(whole.written), whole.steps], `pieces of ${String(piece)}, quantum ${quota}`)
      if (piece === 1) assert.ok(r.inputs > input.length, `${r.inputs} input stops`)
    }
  }
  // A word of 64 bytes is a word; its 65th byte is refused, whatever the pieces.
  assert.deepEqual(printed(drive(program('print(read_i32());'), { input: `${'0'.repeat(63)}7` }).written), ['7'])
  for (const piece of [1, 10, 1000]) {
    assert.deepEqual(outcome('print(1);\nprint(read_i32());\nprint(2);', { input: '1'.repeat(65), piece }), {
      stop: { kind: 'failed', error: 'input word too long (the most is 64 bytes)', line: 2, shown: ['test.cns:2: input word too long (the most is 64 bytes)', '    print(read_i32());'] }, steps: 3, out: ['1:1'],
    })
    assert.deepEqual(outcome('print(read_i32());', { input: ` \n${'1'.repeat(200)}`, piece }).stop.kind, 'failed')
  }
  assert.deepEqual(outcome('print(read_i32());', { input: ' \n\t ' }).stop, { kind: 'failed', error: 'input ended', line: 1, shown: ['test.cns:1: input ended', '    print(read_i32());'] })
  assert.deepEqual(outcome('print(read_i32());', { input: ' x ' }).stop, { kind: 'failed', error: 'input word is not an i32: \'x\'', line: 1, shown: ['test.cns:1: input word is not an i32: \'x\'', '    print(read_i32());'] })
  assert.deepEqual(outcome('print(read_f32());', { input: '1e39' }).stop, { kind: 'failed', error: 'input word is not an f32: \'1e39\'', line: 1, shown: ['test.cns:1: input word is not an f32: \'1e39\'', '    print(read_f32());'] })
  assert.deepEqual(outcome('print(read_i32());', { input: bytes('\u00ff\u0001') }).stop, { kind: 'failed', error: 'input word is not an i32: \'??\'', line: 1, shown: ['test.cns:1: input word is not an i32: \'??\'', '    print(read_i32());'] })
  assert.deepEqual(outcome('print(read_byte(), read_byte(), read_byte());', { input: 'A' }).out, ['1:65 -1 -1'], 'read_byte gives -1 once the end is given')
  assert.deepEqual(outcome('while has_input() { put_byte(read_byte()); }', { input: bytes('\u0000\u00ff a') }).out, ['b:0,255,97'], 'has_input skips whitespace before the byte it finds')
})

test('input: a resume at an input stop with nothing given answers input again and takes no step; give(null) is the end for good', () => {
  const run = program('print(1);\nprint(read_byte());\nprint(read_byte());\n').start({ args: [] })
  assert.deepEqual(run.resume(Infinity), { kind: 'input' })
  const at = run.steps
  assert.deepEqual(transcript(run.take()), ['1:1'])
  for (const quota of [Infinity, 1, 0]) {
    // A quota of 0 reaches no order at all, so it pauses before the read as before any order.
    assert.deepEqual(run.resume(quota), { kind: quota === 0 ? 'paused' : 'input' })
    assert.equal(run.steps, at, `quota ${quota} took a step`)
    assert.deepEqual(run.take(), [])
  }
  run.give(new Uint8Array(0))
  assert.deepEqual(run.resume(Infinity), { kind: 'input' }, 'an empty piece is no input')
  run.give(bytes('A'))
  assert.deepEqual(run.resume(Infinity), { kind: 'input' })
  assert.deepEqual(transcript(run.take()), ['1:65'])
  run.give(null)
  run.give(bytes('B'))
  assert.deepEqual(run.resume(Infinity), { kind: 'ended', status: 0 })
  assert.deepEqual(transcript(run.take()), ['1:-1'], 'a piece after the end is not read')
})

test('turn output: a resume pauses once it has queued 65536 characters (a line and its end, or a byte), and the run gives what it gives unpaused', () => {
  assert.equal(TURN_OUT, 65_536)
  // 15,000 lines of ten digits and a line end: 165,000 characters, so two pauses, each after 5,958 lines (65,538
  // characters, the first count at or past 65,536), then the end.
  const src = 'for i in 0..15000 {\n  print(1000000000 + i);\n}\n'
  const run = program(src).start({ args: [] })
  const turn = Math.ceil(TURN_OUT / 11)
  assert.equal(turn, 5_958)
  assert.deepEqual(run.resume(Infinity), { kind: 'paused' })
  assert.equal(run.take().length, turn)
  assert.deepEqual(run.resume(Infinity), { kind: 'paused' })
  assert.equal(run.take().length, turn)
  assert.deepEqual(run.resume(Infinity), { kind: 'ended', status: 0 })
  assert.equal(run.take().length, 15_000 - 2 * turn)
  // The same lines and steps as the noir line of the same source, which never pauses (with room for its output).
  const line = new NoirSession().run(src, null, { ...LIMITS, out: 1_000_000 })
  const r = drive(program(src))
  assert.equal(r.pauses, 2)
  assert.deepEqual([printed(r.written), r.steps], [line.out, line.steps])
  // Bytes count one each: 70,000 put_bytes pause once, after exactly 65,536.
  const bytesRun = program('for i in 0..70000 { put_byte(i); }').start({ args: [] })
  assert.deepEqual(bytesRun.resume(Infinity), { kind: 'paused' })
  const out = bytesRun.take()
  assert.equal(out.length, 1)
  assert.equal('bytes' in out[0]! ? out[0].bytes.length : 0, TURN_OUT)
  assert.deepEqual(bytesRun.resume(Infinity), { kind: 'ended', status: 0 })
  const rest = bytesRun.take()
  assert.equal('bytes' in rest[0]! ? rest[0].bytes.length : 0, 70_000 - TURN_OUT)
  // eprint counts the same as print.
  assert.equal(drive(program('for i in 0..15000 { eprintln(1000000000 + i); }')).pauses, 2)
  // One line holds at most TURN_OUT characters, its end aside: a line of exactly that many is printed, as the noir line
  // of the same source prints it; one character more is refused by name.
  const exact = `let a = [[1; 64]; 64];\nlet b = [1; 64];\nprint(a, a, a, a, a, ${Array(17).fill('b').join(', ')}, ${Array(15).fill('1000000000').join(', ')}, 10000);\n`
  const fits = drive(program(exact))
  assert.deepEqual([fits.stop, printed(fits.written).map((l) => l.length)], [{ kind: 'ended', status: 0 }, [TURN_OUT]])
  const asLine = new NoirSession().run(exact, null, { ...LIMITS, out: 1_000_000 })
  assert.deepEqual([printed(fits.written), fits.steps], [asLine.out, asLine.steps])
  const tooLong = 'output line too long (the most is 65536 characters)'
  assert.deepEqual(drive(program(exact.replace('10000);', '100000);'))).stop, { kind: 'failed', error: tooLong, line: 3, fault: 'output', shown: [`test.cns:3: ${tooLong}`] })
  // A print of large arrays (this one would be 1,355,581 characters) is refused before the rest of it is formatted,
  // so the order does not hold the page; the output before it is kept.
  const nested = drive(program('let a = [[[0.1234567; 64]; 64]; 30];\nprint(1);\nprint(a);\nprint(2);\n'))
  assert.deepEqual([nested.stop, transcript(nested.written)], [{ kind: 'failed', error: tooLong, line: 3, fault: 'output', shown: [`test.cns:3: ${tooLong}`, '    print(a);'] }, ['1:1']])
  // A host's own output cap still ends the run in its own words, before a line passes it.
  assert.deepEqual(drive(program('print(1);\nprint([1; 64]);\n'), { limits: { out: 100 } }).stop, { kind: 'failed', error: 'output limit exhausted (100)', line: 2, fault: 'output', shown: ['test.cns:2: output limit exhausted (100)', '    print([1; 64]);'] })
})

// ---------------------------------------------------------------------------------------------------
// The city

test('city calls: the four writes and the exam\'s three calls are refused at compile time in a file, by name, whatever their arguments', () => {
  const writes = ['tune("k", 1.0)', 'intent(0, 0.5, 0.0, 0.0)', 'cull(0.5)', 'steer("s", 1.0)']
  for (const call of writes) {
    const name = call.slice(0, call.indexOf('('))
    assert.deepEqual(refused(`print(1);\nlet r = ${call};\n`).shown, [`test.cns:2:9: '${name}' changes the city; a program in a file cannot (a noir line at the prompt can, with the elite tier open)`, `    let r = ${call};`, '            ^'])
    assert.equal(refused(`fn f() {\n  ${name}();\n}\n`).shown[0], `test.cns:2:3: '${name}' changes the city; a program in a file cannot (a noir line at the prompt can, with the elite tier open)`)
  }
  for (const call of ['verify_ring0()', 'spawn_subagents(24, "role")', 'unlock_city(1u, 1)']) {
    const name = call.slice(0, call.indexOf('('))
    assert.deepEqual(refused(`print(${call});`).shown, [`test.cns:1:7: '${name}' belongs to the first walk's exam, which a program in a file cannot reach`, `    print(${call});`, '          ^'])
  }
  // Still the language's names: not to be declared, and a fn to call.
  assert.equal(refused('let tune = 1;').shown[0], 'test.cns:1:5: \'tune\' is an intrinsic and cannot be declared')
  assert.equal(refused('let f = cull;').shown[0], 'test.cns:1:9: \'cull\' is a fn: call it')
})

test('usesTables: true only for code that reads a table, column, scalar or query; a program started without tables reads empty ones, and one with tables reads the copy taken at start', () => {
  const reads = ['print(crowd.n);', 'print(kernel.law1);', 'print(frame.fps);', 'let c = cars.speed;', 'print(query cars where speed > 1.0);', 'fn f(c: col<f32>) -> i32 { c.len() }', 'fn f(c: col<f32>) -> f32 { c[0] }', 'fn f(c: col<f32>) -> f32x4 { load_f32x4(c, 0) }', 'fn g() -> i32 { cars.mode[1] }']
  for (const src of reads) assert.equal(program(src).usesTables, true, src)
  // Operands that happen to be the numbers of those orders are not orders.
  const plain = ['', 'print(1);', `print(${Op.TABLE_COL}, ${Op.TABLE_N}, ${Op.QNEXT}, ${Op.QCOL}, ${Op.COL_LEN});`, 'let a = [15, 16, 17, 18, 19, 20, 21, 22]; print(a[1]);', 'fn crowds(n: i32) -> i32 { n } print(crowds(15));', 'print(arg_count()); eprint(read_byte());']
  for (const src of plain) assert.equal(program(src).usesTables, false, src)
  const src = 'print(crowd.n, cars.n, kernel.shielded, frame.fps, query cars where speed > 5.0, crowd.x);'
  assert.deepEqual(printed(drive(program(src)).written), ['0 0 false 0 0 col<f32>[0]'])
  assert.deepEqual(printed(drive(program(src), { tables: EMPTY_TABLES }).written), ['0 0 false 0 0 col<f32>[0]'])
  assert.deepEqual(printed(drive(program(src), { tables: CITY }).written), ['10 3 true 60 2 col<f32>[10]'])
  // The copy is taken at start: what the host changes afterwards is not seen.
  const x = Float32Array.from([1, 2, 3])
  const tables: NoirTables = { ...EMPTY_TABLES, crowd: { n: 3, x, z: new Float32Array(3) } }
  const run = program('print(crowd.x[2]);').start({ args: [], tables })
  x[2] = 99
  assert.deepEqual(run.resume(Infinity), { kind: 'ended', status: 0 })
  assert.deepEqual(transcript(run.take()), ['1:3'])
})

// ---------------------------------------------------------------------------------------------------
// The line table and the failure text

/** The order starts of a function, decoded with OPERANDS. */
function orderStarts(fn: CompiledFn): Set<number> {
  const starts = new Set<number>()
  for (let pc = 0; pc < fn.code.length;) {
    starts.add(pc)
    const n = OPERANDS[fn.code[pc]!]!
    pc += 1 + (n < 0 ? 1 + fn.code[pc + 1]! : n)
  }
  return starts
}

/** The lines of a list of statements and of every statement nested in them, bare blocks aside (they have no order). */
function statementLines(stmts: readonly Stmt[], into: Set<number>): void {
  for (const s of stmts) {
    if (s.kind !== 'block') into.add(s.line)
    if (s.kind === 'block') statementLines(s.block.stmts, into)
    if (s.kind === 'while' || s.kind === 'loop' || s.kind === 'for') statementLines(s.body.stmts, into)
    if (s.kind === 'if') {
      statementLines(s.then.stmts, into)
      if (s.else !== null) statementLines('kind' in s.else ? [s.else] : s.else.stmts, into)
    }
  }
}

test('line table: a file\'s functions (the file\'s orders among them) keep tables whose pcs strictly increase from 0, each an order start, naming every statement\'s line, and their code is the code without a table', () => {
  const sources = [
    SQUARES, WALLS, SUM.replace('#!/bin/cns', ''),
    'fn echo() {\n  while has_input() {\n    let w = read_f32();\n    eprintln("got", w);\n    put_byte(10);\n  }\n}\nlet n = arg_count();\nif n > 1 {\n  print(arg_i32(0), arg_f32(1));\n} else if n == 1 {\n  exit(arg_i32(0));\n} else {\n  echo();\n}\nlet mut c = read_byte();\nloop {\n  if c < 0 { break; }\n  put_byte(c);\n  c = read_byte();\n}\neprint(1, 2u, 3.5, true, "four");\n{\n  print(read_i32());\n}\n',
  ]
  for (const src of sources) {
    const env = { globals: new Map(), fns: new Map(), nextFnIndex: 0, file: true as const }
    const layout = { globalTop: 0, cells: FILE_LIMITS.cells, lineCells: FILE_LIMITS.cells }
    const plain = compile(check(parse(src), env), layout)
    const checked = check(parse(src), env)
    const lined = compile(checked, { ...layout, lines: true })
    const fns = [...lined.fns, lined.main]
    const without = [...plain.fns, plain.main]
    const bodies = [...checked.fns.map((f) => f.body.stmts), checked.program.items.filter((it): it is Stmt => it.kind !== 'fn')]
    for (const [k, fn] of fns.entries()) {
      assert.deepEqual(Array.from(fn.code), Array.from(without[k]!.code), `${fn.name}: the same code`)
      const t = fn.lines!
      const starts = orderStarts(fn)
      for (let i = 0; i < t.length; i += 2) {
        assert.ok(i === 0 ? t[0] === 0 : t[i]! > t[i - 2]!, `${fn.name}: pc ${t[i]} in order`)
        assert.ok(starts.has(t[i]!), `${fn.name}: pc ${t[i]} is an order start`)
      }
      const named = new Set(Array.from(t).filter((_, i) => i % 2 === 1))
      const lines = new Set<number>()
      statementLines(bodies[k]!, lines)
      for (const line of lines) assert.ok(named.has(line), `${fn.name}: line ${line} is named`)
    }
  }
})

test('run-time failure text: the walls example, a stack overflow at depth 1024 with 8 calls shown and the rest counted, the calls innermost first, and none at the top level', () => {
  const walls = drive(program(WALLS, 'walls.cns'))
  assert.deepEqual(printed(walls.written), ['30'])
  assert.deepEqual(walls.stop, { kind: 'failed', error: 'index 3 out of bounds (len 3)', line: 3, fault: 'bounds', shown: ['walls.cns:3: index 3 out of bounds (len 3)', '      xs[i]', '  in fn third, called from walls.cns:7'] })
  const deep = drive(program('fn f(n: i32) -> i32 {\n  f(n + 1)\n}\nprint(f(0));\n', 'deep.cns'))
  assert.deepEqual(deep.stop, {
    kind: 'failed', error: 'stack overflow (depth 1024)', line: 2, fault: 'depth',
    shown: ['deep.cns:2: stack overflow (depth 1024)', '      f(n + 1)', ...Array.from({ length: 8 }, () => '  in fn f, called from deep.cns:2'), '  ... and 1016 more'],
  })
  const chain = 'fn a(n: i32) -> i32 {\n  if n == 0 {\n    10 / n\n  } else {\n    b(n - 1)\n  }\n}\nfn b(n: i32) -> i32 {\n  let m = n;\n  a(m)\n}\nlet x = 1;\nprint(a(x + 1));\n'
  assert.deepEqual(drive(program(chain)).stop, {
    kind: 'failed', error: 'division by zero', line: 3,
    shown: ['test.cns:3: division by zero', '        10 / n', '  in fn a, called from test.cns:10', '  in fn b, called from test.cns:5', '  in fn a, called from test.cns:10', '  in fn b, called from test.cns:5', '  in fn a, called from test.cns:13'],
  })
  // A statement over several lines fails on the line it starts on (the line table names statements, not the lines an
  // expression goes on over), and a call in it is named by that line too.
  const spread = drive(program('let xs = [10, 20, 30];\nlet i = 3;\nlet total = xs[0] +\n  xs[i];\nprint(total);\n', 'walls.cns'))
  assert.deepEqual(spread.stop, { kind: 'failed', error: 'index 3 out of bounds (len 3)', line: 3, fault: 'bounds', shown: ['walls.cns:3: index 3 out of bounds (len 3)', '    let total = xs[0] +'] })
  const called = drive(program('fn third(xs: [i32; 3], i: i32) -> i32 {\n  xs[i]\n}\nlet xs = [10, 20, 30];\nprint(\n  third(xs, 2),\n  third(xs, 3)\n);\n', 'walls.cns'))
  assert.deepEqual(called.stop, { kind: 'failed', error: 'index 3 out of bounds (len 3)', line: 2, fault: 'bounds', shown: ['walls.cns:2: index 3 out of bounds (len 3)', '      xs[i]', '  in fn third, called from walls.cns:5'] })
  const top = drive(program('print(1);\nprint(1 / 0);\nprint(2);\n'))
  assert.deepEqual([printed(top.written), top.stop], [['1'], { kind: 'failed', error: 'division by zero', line: 2, shown: ['test.cns:2: division by zero', '    print(1 / 0);'] }])
  // The budget, main's text with the file's budget (or the one a host sets), names the order it could not run, even
  // after a jump back; a line over 120 characters is not shown.
  assert.deepEqual(drive(program('let mut i = 0;\nloop {\n  i += 1;\n}\n'), { limits: { steps: 100 } }).stop, { kind: 'failed', error: 'step budget exhausted (100)', line: 3, fault: 'gas', shown: ['test.cns:3: step budget exhausted (100)', '      i += 1;'] })
  assert.deepEqual(drive(program('loop { }'), { limits: { steps: 100 }, quota: 7 }).stop, { kind: 'failed', error: 'step budget exhausted (100)', line: 1, fault: 'gas', shown: ['test.cns:1: step budget exhausted (100)', '    loop { }'] })
  const wide = `let a = [1, 2];${' '.repeat(110)}print(a[2]);`
  assert.deepEqual(drive(program(wide)).stop, { kind: 'failed', error: 'index 2 out of bounds (len 2)', line: 1, fault: 'bounds', shown: ['test.cns:1: index 2 out of bounds (len 2)'] })
  // A call whose frame does not fit fails before its jump, on the call's line; a run that cannot start (its globals
  // past a host's smaller arena) has no line.
  assert.deepEqual(drive(program('let a = [1; 100000];\nfn f() { let b = a; }\nf();\n', 'mem.cns')).stop, { kind: 'failed', error: 'memory exhausted', line: 3, fault: 'memory', shown: ['mem.cns:3: memory exhausted', '    f();'] })
  assert.deepEqual(drive(program('let a = [0; 100];\nprint(a[1]);\n', 'mem.cns'), { limits: { cells: 64 } }).stop, { kind: 'failed', error: 'memory exhausted', line: 0, fault: 'memory', shown: ['mem.cns: memory exhausted'] })
  assert.deepEqual(drive(program('print(1);'), { limits: { cells: 0 } }).stop, { kind: 'failed', error: 'memory exhausted', line: 0, fault: 'memory', shown: ['test.cns: memory exhausted'] })
  assert.deepEqual(drive(program('// nothing'), { limits: { cells: 0 } }).stop, { kind: 'ended', status: 0 }, 'a program that needs no memory needs no arena')
  // A run that failed answers the same stop to every later resume.
  const run = program('print(1 / 0);').start({ args: [] })
  const failed = run.resume(Infinity)
  assert.equal(run.resume(5), failed)
})

test('a file\'s order on a run with no file surface (a noir line\'s) is an internal error, as an unknown order is', () => {
  const line = compile(check(parse('print(1);'), { globals: new Map(), fns: new Map(), nextFnIndex: 0 }), { globalTop: 0, cells: 1_024, lineCells: 1_024 })
  for (const op of [Op.ARGC, Op.ARG_I32, Op.ARG_F32, Op.EXIT, Op.EPRINT, Op.PUT_BYTE, Op.READ_BYTE, Op.HAS_INPUT, Op.READ_I32, Op.READ_F32]) {
    const main: CompiledFn = { ...line.main, code: Int32Array.of(Op.PUSH, 0, op, 0, Op.RET, 0), maxStack: 4 }
    const r = execute({ arena: makeArena(1_024), fns: [], main, globalTop: 0, tables: EMPTY_TABLES, write: undefined, locked: DEFAULT_LOCKED, exam: undefined, noExam: DEFAULT_NO_EXAM, limits: { ...LIMITS, cells: 1_024 } })
    assert.deepEqual([r.error, r.steps], [`internal error: bad opcode ${op}`, 2], `opcode ${op}`)
  }
  assert.deepEqual([Op.ARGC, Op.ARG_I32, Op.ARG_F32, Op.EXIT, Op.EPRINT, Op.PUT_BYTE, Op.READ_BYTE, Op.HAS_INPUT, Op.READ_I32, Op.READ_F32], [117, 118, 119, 120, 121, 122, 123, 124, 125, 126])
  assert.deepEqual([OPERANDS[Op.EPRINT], OPERANDS[Op.PRINT]], [-1, -1])
  for (const op of [Op.ARGC, Op.ARG_I32, Op.ARG_F32, Op.EXIT, Op.PUT_BYTE, Op.READ_BYTE, Op.HAS_INPUT, Op.READ_I32, Op.READ_F32]) assert.equal(OPERANDS[op], 0, `opcode ${op}`)
})

// ---------------------------------------------------------------------------------------------------
// The line surface, isolation and equivalence

test('line surface still frozen: a noir line gives exactly what it gave on b1250e7, with the file\'s words as ordinary names, and words() is main\'s list of 81', () => {
  const frozen: readonly (readonly [string, Record<string, unknown>])[] = [
    ['exit(1);', { out: [], error: '1:1: unknown fn \'exit\'', steps: 0, defined: [] }],
    ['eprint(1);', { out: [], error: '1:1: unknown fn \'eprint\'', steps: 0, defined: [] }],
    ['let exit = 3; print(exit);', { out: ['3'], steps: 5, defined: ['exit'] }],
    ['let read_byte = 1; let has_input = 2; let put_byte = 3; let arg_count = 4; let read_i32 = 5; let eprintln = 6; print(read_byte + has_input + put_byte + arg_count + read_i32 + eprintln);',
      { out: ['21'], steps: 25, defined: ['read_byte', 'has_input', 'put_byte', 'arg_count', 'read_i32', 'eprintln'] }],
    ['#!/bin/cns\nprint(1);', { out: [], error: '1:1: unexpected character \'#\'', steps: 0, defined: [] }],
    ['let x: u8 = 1;', { out: [], error: '1:8: expected a type, got \'u8\'', steps: 0, defined: [] }],
    ['let m = [[0; 2]; 2]; m[1][0] = 3;', { out: [], error: '1:22: cannot assign to this expression (only a name or a name[index])', steps: 0, defined: [] }],
    ['let u8 = 1; let struct = 2; print(u8 + struct);', { out: ['3'], steps: 9, defined: ['u8', 'struct'] }],
    ['print(arg_count());', { out: [], error: '1:7: unknown fn \'arg_count\'', steps: 0, defined: [] }],
    ['fn exit() {} exit();', { out: [], steps: 3, defined: ['exit'] }],
  ]
  for (const [src, main] of frozen) assert.deepEqual({ ...new NoirSession().run(src) }, main, src)
  assert.deepEqual(new NoirSession().asm('exit(1);'), { out: [], error: '1:1: unknown fn \'exit\'', steps: 0, defined: [] })
  const words = new NoirSession().words()
  assert.equal(words.length, 81)
  assert.deepEqual(words, [
    'fn', 'let', 'mut', 'if', 'else', 'while', 'for', 'in', 'loop', 'break', 'continue', 'return', 'true', 'false', 'as', 'query', 'where',
    'i32', 'u32', 'f32', 'bool', 'void', 'f32x4', 'i32x4', 'u32x4', 'u32x8', 'col', 'crowd', 'cars', 'kernel', 'frame',
    'min', 'max', 'abs', 'clamp', 'sqrt', 'floor', 'ceil', 'trunc', 'select', 'mask', 'popcount', 'clz', 'ctz', 'rotl', 'rotr', 'morton2', 'demorton2x', 'demorton2y',
    'f32x4', 'i32x4', 'u32x4', 'u32x8', 'splat_f32x4', 'splat_i32x4', 'splat_u32x4', 'splat_u32x8', 'vlt', 'vle', 'vgt', 'vge', 'veq', 'vne', 'hsum', 'hmin', 'hmax', 'any', 'all',
    'load_f32x4', 'load_i32x4', 'load_u32x4', 'load_u32x8', 'tune', 'intent', 'cull', 'steer', 'verify_ring0', 'spawn_subagents', 'unlock_city', 'print', 'println',
  ])
})

test('equivalence: a line-compatible file gives the output and the steps of the same source as a noir line (squares: 91)', () => {
  const sources: readonly (readonly [string, NoirTables | null])[] = [
    [SQUARES, null],
    ['fn fib(n: i32) -> i32 { if n < 2 { n } else { fib(n - 1) + fib(n - 2) } }\nprint(fib(15));', null],
    ['let v = f32x4(1.0, 2.0, 3.0, 4.0) * splat_f32x4(0.5);\nprint(v, hsum(v), any(vlt(v, splat_f32x4(1.0))));\nprintln("x", 7u, true);', null],
    ['let mut t = 0.0;\nfor i in 0..crowd.n { t += crowd.x[i]; }\nprint(t, query cars where speed > 5.0, kernel.flips, load_f32x4(crowd.x, 8));', CITY],
    ['let a = [1, 2, 3];\nprint(a[0]);\nprint(a[5]);', null],
  ]
  for (const [src, tables] of sources) {
    const line = new NoirSession().run(src, tables === null ? null : { tables: () => tables })
    const r = drive(program(src), tables === null ? {} : { tables })
    assert.deepEqual([printed(r.written), r.steps], [line.out, line.steps], src)
    assert.equal(r.stop.kind === 'failed' ? r.stop.error : undefined, line.error, src)
  }
  assert.equal(drive(program(SQUARES)).steps, 91)
})

test('isolation: two runs of one program share no memory, with each other or with a session, and a run of a program can be started again', () => {
  const p = program('let mut g = 0;\ng += arg_i32(0);\nprint(g);\nlet mut a = [0; 4];\na[1] += arg_i32(0);\nprint(a[1]);\n')
  const one = p.start({ args: ['5'] })
  const two = p.start({ args: ['7'] })
  assert.deepEqual([two.resume(3), one.resume(Infinity), two.resume(Infinity)], [{ kind: 'paused' }, { kind: 'ended', status: 0 }, { kind: 'ended', status: 0 }])
  assert.deepEqual([transcript(one.take()), transcript(two.take())], [['1:5', '1:5'], ['1:7', '1:7']])
  assert.deepEqual(transcript(drive(p, { args: ['5'] }).written), ['1:5', '1:5'], 'a third run starts from zero again')
  const s = new NoirSession()
  s.run('let x = 1; let g = 100;')
  assert.deepEqual(refused('print(x);').shown[0], 'test.cns:1:7: unknown name \'x\'', 'a file never sees what noir lines defined')
  assert.deepEqual(transcript(drive(p, { args: ['1'] }).written), ['1:1', '1:1'])
  assert.deepEqual(s.run('print(g);').out, ['100'], 'and a session never sees what a file did')
  assert.ok(!s.words().includes('a'))
})

/** A run of `src` with its own copy of every function's code, as a debugger makes one (program.ts runInput). */
function ownRun(src: string, args: readonly string[] = [], input = ''): { parts: ProgramParts; run: ReturnType<typeof runInput>; st: RunState } {
  const parts = programParts(program(src))!
  const run = runInput(parts, { args }, true)
  run.file.input.give(bytes(input))
  run.file.input.give(null)
  return { parts, run, st: begin(run) }
}

/** The registers a RunState shows. */
const registersOf = (st: RunState): unknown => ({ fn: st.fn.name, pc: st.pc, fp: st.fp, sp: st.sp, depth: st.depth, steps: st.steps })

test('a mark: BREAK over every order of a run\'s own code stops it before each with mark, no step taken and nothing changed; written back for that order, the run ends with the output and steps of a run never marked, and the program\'s code is never written', () => {
  for (const [src, args, input] of [[SQUARES, [], ''], [WALLS, [], ''], [SUM, [], '1 2 3 40 50 60'], [SUM, ['4', '5'], ''], ['fn f(n: i32) -> i32 { if n < 2 { n } else { f(n - 1) + f(n - 2) } }\nlet a = [3; 40];\nfor i in 0..3 { print(f(10 + i), a); eprint(i); put_byte(65 + i); }\nexit(7);\n', [], '']] as const) {
    const p = program(src)
    const plain = drive(p, { args, input })
    const { parts, run, st } = ownRun(src, args, input)
    const own = [run.main, ...run.fns]
    const orig = [parts.compiled.main, ...parts.compiled.fns]
    const before = orig.map((f) => f.code.slice())
    for (const [k, f] of own.entries()) {
      assert.notEqual(f.code, orig[k]!.code, 'a copy of its own')
      for (const pc of orderStarts(orig[k]!)) f.code[pc] = BREAK
    }
    const written: NoirOut[] = []
    let marks = 0
    for (let n = 0; n < 1_000_000; n++) {
      const regs = registersOf(st)
      const r = resume(run, st, Infinity)
      assert.equal(r.paused, undefined)
      if (r.mark !== true) {
        written.push(...takeWritten(run.file))
        assert.equal(st.steps, plain.steps, src)
        assert.deepEqual(transcript(written), transcript(plain.written), src)
        assert.deepEqual(r.error === undefined ? { kind: 'ended', status: r.exit ?? 0 } : failedStop(parts, st, r.error, r.fault), plain.stop, src)
        break
      }
      marks++
      assert.deepEqual(registersOf(st), regs, 'a mark takes no step and moves nothing')
      // The order the mark covers, written back for one order and the mark written again after it.
      const k = own.indexOf(st.fn)
      const code = own[k]!.code
      const at = st.pc
      assert.equal(code[at], BREAK)
      code[at] = orig[k]!.code[at]!
      assert.notEqual(resume(run, st, 1).mark, true)
      code[at] = BREAK
      written.push(...takeWritten(run.file))
    }
    assert.ok(marks > 10, `${marks} marks met`)
    for (const [k, f] of orig.entries()) assert.deepEqual(f.code, before[k], 'the program\'s own code is as compiled')
  }
})

test('a resume given what its caller\'s turn has queued already pauses once the two reach TURN_OUT; 0, the default, is a resume alone', () => {
  const src = 'for i in 0..20 { print(1234567); }'
  const pauseAt = (queued: number): number => {
    const { run, st } = ownRun(src)
    const r = resume(run, st, Infinity, queued)
    return r.paused === true ? takeWritten(run.file).length : -1
  }
  assert.equal(pauseAt(TURN_OUT - 1), 1, 'the first line reaches TURN_OUT')
  assert.equal(pauseAt(TURN_OUT - 8), 1)
  assert.equal(pauseAt(TURN_OUT - 9), 2, 'eight characters a line: the second one reaches it')
  assert.equal(pauseAt(0), -1, 'twenty lines are far below it')
  const { run, st } = ownRun(src)
  assert.equal(resume(run, st, Infinity).paused, undefined)
})

test('after a failure the registers stay where the failing order left them and the arena as it was, so the frame of the failed call can be read: walls.cns fails in fn third with i = 3', () => {
  const { parts, run, st } = ownRun(WALLS)
  const r = resume(run, st, Infinity)
  assert.equal(r.error, 'index 3 out of bounds (len 3)')
  assert.equal(st.fn.name, 'third')
  assert.equal(st.depth, 1)
  const third = parts.compiled.fns[0]!
  const live = third.locals!.filter((l) => l.from <= st.pc && st.pc < l.to)
  assert.deepEqual(live.map((l) => [l.name, Array.from(run.arena.i32.subarray(st.fp + l.slot, st.fp + l.slot + tyWidth(l.ty)))]), [['xs', [10, 20, 30]], ['i', [3]]])
  assert.equal(openCall(st, 0).caller.name, '<main>')
  assert.equal(lineBefore(third, st.pc), 3)
  // The budget's failure too: the loop's counter as it stood.
  const spin = ownRun('let mut i = 0;\nloop { i += 1; }\n')
  const s = resume(spin.run, spin.st, Infinity)
  assert.equal(s.error, 'step budget exhausted (100000000)')
  assert.ok(spin.run.arena.i32[0]! > 10_000_000, String(spin.run.arena.i32[0]))
})
