// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It pins cnsdebug's words over a program (stepper.ts) and the run under them (debug.ts),
 * with no operating layer: every answer to the letter, over the programs of the language's page; that marks change
 * nothing (a mark on every line with code, and go after go, give the output, the steps and the outcome of a plain run,
 * over a corpus of programs); that order, step and over repeated, and out begun inside a call, stop where a plain run
 * stands after as many steps, step only where the run comes to a line, over never deeper than it began and out only
 * shallower; a loop's line come to on each pass and an if's line not again after its branch, a query's line once each
 * time (never once a row), a return, break or continue that starts a later stretch of a line come to there, no stop at
 * <main>'s return after a bare block, an else block that ends part way through a line coming to the rest of it a second
 * time, over running a call through after the fn it began in returned, and a for's bound reading the name outside the
 * loop; that no BREAK is left where no mark is, after unmark, unmark all and restart, the marks kept across a restart
 * stop the new run, and the program's own code is never written; the bounds of a turn (QUANTUM steps for go and an
 * eighth of that for the others, TURN_OUT characters, bytes in one piece, STEP_MAX for step, over and out, a quantum
 * made sane); a run read after its failure (walls.cns: `i: i32 = 3`; a block's own variables when its last order
 * failed; nothing after a setup that failed); the input, a part-written line ended before the stepper's own, the
 * statuses, the locals table's scopes, values past SHOWN_VALUE not shown, long lists (calls too, read only as far as
 * they are shown) and long echoes cut, a source line made once, a line's place found by halves as lineBefore finds it,
 * a character never split, long names, types and orders cut at SHOWN_TEXT, an empty <main>, and an internal error that
 * answers `NAME: internal error: MESSAGE` instead of throwing. After the third review: a fn's mark stops once a call,
 * never on a pass of a loop that opens the fn's body; a query whose `where` holds an if over lines comes to its line
 * once; a value thousands of arrays deep costs what is shown of it; show takes an index into an element; and lines
 * names at most SHOWN_NAMES marks on a line. After the fourth review: the rest of a line after an if's block that ends
 * part way through it (a then block with no else, an else block after a then block on the if's line) is come to, by
 * step and by a mark, on the path that jumps past the block, and a second time on the path through it. After the fifth
 * review: a fn's body's locals are read at its closing brace, not a global of the same name, and after a failure
 * there too; where two blocks end on one line, a break never stops at the outer one's jump and an outer while's
 * compare is come to each time; an if used as a value with its then block on the statement's line comes to that line a
 * second time (pinned, as documented); a mark on a `loop {` line stops after each full pass, never before the first;
 * show reads a query's column inside its where; and here before a print of one type thousands of arrays deep answers,
 * and the session goes on. After the sixth review: where two blocks end on one line after an inner for, an outer for's
 * step is come to after each pass, an outer while's compare each time it runs, and a break never stops at an if's jump
 * past its else; a mark on a `loop {` line after a statement stops at the loop's jump back after each full pass; and
 * the run is given its input a piece at a time, so an order over a mebibyte of blanks takes many turns. After the
 * seventh review: a loop in a query's where with its body below comes to the query's line each pass; a break whose loop
 * ends on its line comes to the code after the loop a second time (pinned); words go, over and locals say what holds.
 * The fuzz suite (fuzz.test.ts) holds the same marks and ways over hundreds of seeded programs.
 * What breaks if it is removed? A word could answer something else, a mark could cost a step or be left behind in the
 * code, a turn could hold the page, and nothing would show it before a person stepping through a program did.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import type { Ty } from './ast.ts'
import { T } from './ast.ts'
import type { Named, Stopped, Way } from './debug.ts'
import { Code, DebugRun, INPUT_PIECE, QUANTUM_MAX, SHOWN_NAMES, SHOWN_TEXT, SHOWN_VALUE, STEP_MAX, TURN_PIECES, saneQuantum } from './debug.ts'
import type { NoirOut, NoirProgram, NoirStop, NoirTables } from './index.ts'
import { compileProgram, startStepper } from './index.ts'
import type { NoirDebugStart, NoirStepper } from './stepper.ts'
import { lineBefore, programParts, runInput } from './program.ts'
import { BREAK, TURN_OUT, begin, resume } from './vm.ts'

const QUANTUM = 16_384
const SQUARES = 'fn square(n: i32) -> i32 {\n  n * n\n}\nlet mut total = 0;\nfor i in 1..4 {\n  print(i, square(i));\n  total += square(i);\n}\nprint(total);\n'
const WALLS = 'fn third(xs: [i32; 3], i: i32) -> i32 {\n  // the element at i\n  xs[i]\n}\nlet xs = [10, 20, 30];\nprint(third(xs, 2));\nprint(third(xs, 3));\n'
const SUM = '#!/bin/cns\n// sum: adds its arguments, or the numbers on its input\nlet mut total = 0;\nif arg_count() > 0 {\n  for i in 0..arg_count() { total += arg_i32(i); }\n} else {\n  while has_input() { total += read_i32(); }\n}\nprint(total);\nif total > 100 { exit(3); }\n'
const UPPER = '// upper: copies its input to its output, with a to z made A to Z\nloop {\n  let b = read_byte();\n  if b < 0 { break; }\n  if b >= 97 && b <= 122 { put_byte(b - 32); } else { put_byte(b); }\n}\n'
const MIX = 'print(1);\neprintln(2);\nprint(3);\n'

/** Programs with loops, calls, recursion, arrays, input, both outputs, bytes, exit and each way a run fails. */
const CORPUS: readonly (readonly [string, readonly string[], string])[] = [
  [SQUARES, [], ''], [WALLS, [], ''], [SUM, [], '1 2 3 40 50 60'], [SUM, ['4', '5'], ''], [UPPER, [], 'quiet streets at night\n'], [MIX, [], ''],
  ['fn fib(n: i32) -> i32 {\n  if n < 2 { n } else { fib(n - 1) + fib(n - 2) }\n}\nprint(fib(12));\n', [], ''],
  ['fn grow(a: [i32; 40]) -> [i32; 40] {\n  let mut b = a;\n  b[0] += 1;\n  b\n}\nlet mut x = [7; 40];\nfor i in 0..5 {\n  x = grow(x);\n}\nprint(x[0], x[39]);\n', [], ''],
  ['let mut k = 1;\nwhile k < 1000 {\n  k *= 2;\n  if k == 64 { continue; }\n  eprint(k);\n}\nexit(k);\n', [], ''],
  ['fn down(n: i32) -> i32 {\n  down(n + 1)\n}\nprint(down(0));\n', [], ''],
  ['print(1);\nprint(10 / 0);\nprint(2);\n', [], ''],
  ['let mut i = 0;\nloop {\n  i += 1;\n}\n', [], ''],
  ['let v = f32x4(1.0, 2.0, 3.0, 4.0);\nlet m = vlt(v, splat_f32x4(2.5));\nprint(v, hsum(v), any(m), select(m, v, -v));\nfor i in 0..3 { put_byte(48 + i); }\nput_byte(10);\n', [], ''],
]

/** A small budget, so that the programs that never end fail soon. */
const LIMITS = { steps: 200_000 }

function program(src: string, name = 'test.cns'): NoirProgram {
  const c = compileProgram(src, name)
  if (!c.ok) return assert.fail(`${JSON.stringify(src)} did not compile: ${c.shown.join(' / ')}`)
  return c.program
}

/** A plain run of `src` with its whole input, as cns makes it: its output, steps and stop. */
function plain(src: string, args: readonly string[], input: string): { out: NoirOut[]; steps: number; stop: NoirStop } {
  const run = program(src).start({ args, limits: LIMITS })
  run.give(new TextEncoder().encode(input))
  run.give(null)
  const out: NoirOut[] = []
  for (;;) {
    const stop = run.resume(Infinity)
    out.push(...run.take())
    if (stop.kind !== 'paused' && stop.kind !== 'input') return { out, steps: run.steps, stop }
  }
}

/** What was written, as text: `1:line`, `2:line`, or `b:` and the bytes. */
const shown = (out: readonly NoirOut[]): string[] => out.map((o) => ('text' in o ? `${o.fd}:${o.text}` : `b:${Array.from(o.bytes).join(',')}`))

/** Merges runs of bytes, so two outputs cut differently compare equal. */
function merged(out: readonly NoirOut[]): string[] {
  const lines: string[] = []
  let bytes: number[] = []
  for (const o of out) {
    if ('bytes' in o) { bytes.push(...o.bytes); continue }
    if (bytes.length > 0) lines.push(`b:${bytes.join(',')}`)
    bytes = []
    lines.push(`${o.fd}:${o.text}`)
  }
  if (bytes.length > 0) lines.push(`b:${bytes.join(',')}`)
  return lines
}

/** A debugger's run of `src`, and its code. */
function debugRun(src: string, args: readonly string[] = [], input = '', quantum = QUANTUM): DebugRun {
  return new DebugRun(new Code(programParts(program(src))!), { args, input: new TextEncoder().encode(input), limits: LIMITS, quantum })
}

/** Turns of `way` until it stops. */
function drained(run: DebugRun, way: Way, limit?: number): Stopped {
  const g = run.going(way, limit)
  for (;;) {
    const stop = run.turn(g)
    if (stop.kind !== 'going') return stop
  }
}

/** Where a plain run of `src` stands at each order boundary, by its steps: vm.ts resume, one step at a time. */
function boundaries(src: string, args: readonly string[], input: string): Map<number, string> {
  const run = runInput(programParts(program(src))!, { args, limits: LIMITS }, false)
  run.file.input.give(new TextEncoder().encode(input))
  run.file.input.give(null)
  const st = begin(run)
  const at = new Map<number, string>()
  for (let k = 0; k <= LIMITS.steps; k++) {
    at.set(st.steps, `${st.fn.name}@${st.pc}/${st.depth}`)
    if (resume(run, st, 1).paused !== true) break
  }
  return at
}

/** Where a debugger's run stands, as `boundaries` names a place. */
const standing = (run: DebugRun): string => `${run.where().fn.name}@${run.where().at.pc}/${run.depth}`

/** A stepper over `src`, and a way to type a word into it: its answer, every turn of it, fd 2 lines marked with '!'. */
function stepper(src: string, name = 'test.cns', opts: Partial<NoirDebugStart> = {}): { s: NoirStepper; first: string[]; say: (word: string) => string[]; turns: number } {
  const s = startStepper(program(src, name), { args: [], quantum: QUANTUM, ...opts })
  const text = (out: readonly NoirOut[]): string[] => out.map((o) => ('bytes' in o ? `b:${new TextDecoder().decode(o.bytes)}` : o.fd === 2 ? `!${o.text}` : o.text))
  const self = {
    s,
    first: text(s.start().out),
    turns: 0,
    say: (word: string): string[] => {
      let t = s.word(word)
      const out = text(t.out)
      self.turns = 1
      while (t.going) {
        t = s.more()
        out.push(...text(t.out))
        self.turns++
        assert.ok(self.turns < 100_000, 'the word never ended')
      }
      return out
    },
  }
  return self
}

test('squares.cns: every word and its answer, to the letter', () => {
  const t = stepper(SQUARES, 'squares.cns')
  assert.deepEqual(t.first, ['squares.cns: stopped before its first order (words lists what you can type)', 'line 4 of <main>: let mut total = 0;'])
  const said: [string, string[]][] = [
    ['mark 6', ['mark 1 on line 6: print(i, square(i));']],
    ['mark square', ['mark 2 on fn square, line 2: n * n']],
    ['marks', ['mark 1 on line 6: print(i, square(i));', 'mark 2 on fn square, line 2: n * n']],
    ['go', ['mark 1: line 6 of <main>: print(i, square(i));']],
    ['locals', ['i: i32 = 1']],
    ['globals', ['total: i32 = 0']],
    ['go', ['mark 2: line 2 of fn square: n * n']],
    ['locals', ['n: i32 = 1']],
    ['calls', ['line 2 of fn square: n * n', '  called from line 6 of <main>: print(i, square(i));']],
    ['out', ['part way through line 6 of <main>: print(i, square(i));']],
    ['step', ['1 1', 'line 7 of <main>: total += square(i);']],
    ['', ['mark 2: line 2 of fn square: n * n']],
    ['over', ['line 3 of fn square: }']],
    ['', ['line 5 of <main>: for i in 1..4 {']],
    ['here', ['line 5 of <main>: for i in 1..4 {', 'next order: 0050  LOAD_LOCAL 0 1', 'steps so far: 27']],
    ['lines', ['    1  fn square(n: i32) -> i32 {', '    2    n * n  <- mark 2', '    3  }', '    4  let mut total = 0;', '    5  for i in 1..4 {  <- here', '    6    print(i, square(i));  <- mark 1', '    7    total += square(i);', '    8  }', '    9  print(total);']],
    ['unmark 2', ['mark 2 taken off']],
    ['go', ['mark 1: line 6 of <main>: print(i, square(i));']],
    ['order', ['part way through line 6 of <main>: print(i, square(i));']],
    ['unmark all', ['mark 1 taken off']],
    ['go', ['2 4', '3 9', '14', 'the run ended with status 0 after 91 steps']],
    ['here', ['the run ended with status 0 after 91 steps']],
    ['globals', ['total: i32 = 14']],
    ['locals', ['the run has ended: no fn is running']],
    ['calls', ['the run has ended: no calls are open']],
    ['step', ['the run has ended: restart runs it again']],
    ['restart', ['the run starts again', 'line 4 of <main>: let mut total = 0;']],
    ['marks', ['no marks']],
    ['go 20', ['1 1', 'part way through line 7 of <main>: total += square(i);']],
    ['quit', []],
  ]
  for (const [word, answer] of said) assert.deepEqual(t.say(word), answer, word)
  assert.equal(t.s.status, 0)
  assert.equal(t.s.steps, 20)
  assert.deepEqual(t.s.word('here').out, [], 'after quit nothing more')
  assert.equal(t.s.word('here').done, true)
})

test('walls.cns: the failure shows what cns shows, on fd 2, and the run stays as it stood: here, calls, locals, show and lines read it, i: i32 = 3', () => {
  const t = stepper(WALLS, 'walls.cns')
  assert.deepEqual(t.say('mark third'), ['mark 1 on fn third, line 3: xs[i]'])
  assert.deepEqual(t.say('go'), ['mark 1: line 3 of fn third: xs[i]'])
  assert.deepEqual(t.say('show i'), ['i: i32 = 2'])
  assert.deepEqual(t.say('go'), ['30', 'mark 1: line 3 of fn third: xs[i]'])
  assert.deepEqual(t.say('step'), ['!walls.cns:3: index 3 out of bounds (len 3)', '!      xs[i]', '!  in fn third, called from walls.cns:7', 'the run failed after 16 steps: calls, locals and show say how it stood'])
  assert.deepEqual(t.say('here'), ['line 3 of fn third: xs[i]', 'the run failed here after 16 steps: index 3 out of bounds (len 3)'])
  assert.deepEqual(t.say('calls'), ['line 3 of fn third: xs[i]', '  called from line 7 of <main>: print(third(xs, 3));'])
  assert.deepEqual(t.say('locals'), ['xs: [i32; 3] = [10, 20, 30]', 'i: i32 = 3'])
  assert.deepEqual(t.say('show i'), ['i: i32 = 3'])
  assert.deepEqual(t.say('show xs[2]'), ['xs[2]: i32 = 30'])
  assert.deepEqual(t.say('show xs[3]'), ['xs[3]: index 3 out of bounds (len 3)'])
  assert.deepEqual(t.say('globals'), ['xs: [i32; 3] = [10, 20, 30]'])
  assert.deepEqual(t.say('lines'), ['    1  fn third(xs: [i32; 3], i: i32) -> i32 {', '    2    // the element at i', '    3    xs[i]  <- failed here, mark 1', '    4  }', '    5  let xs = [10, 20, 30];', '    6  print(third(xs, 2));', '    7  print(third(xs, 3));'])
  assert.deepEqual(t.say('go'), ['the run has failed: restart runs it again'])
  assert.equal(t.s.status, 1)
  assert.deepEqual(t.say('quit'), [])
  assert.equal(t.s.status, 1)
  // cns -t walls.cns counts the same 16 steps.
  assert.equal(plain(WALLS, [], '').steps, 16)
})

test('a failure in the last order of a block: locals and show read the variables that held a value at the failing order, the block\'s own among them; a setup that failed ran no order, and nothing is read', () => {
  // An index past the end as a fn's tail, after a let of the fn's own.
  const tail = stepper('fn third(i: i32) -> i32 {\n  let xs = [10, 20, 30];\n  xs[i]\n}\nprint(third(2));\nprint(third(3));\n', 'tail.cns')
  assert.deepEqual(tail.say('go'), ['30', '!tail.cns:3: index 3 out of bounds (len 3)', '!      xs[i]', '!  in fn third, called from tail.cns:6', 'the run failed after 18 steps: calls, locals and show say how it stood'])
  assert.deepEqual(tail.say('locals'), ['i: i32 = 3', 'xs: [i32; 3] = [10, 20, 30]'])
  assert.deepEqual(tail.say('show xs[2]'), ['xs[2]: i32 = 30'])
  // A division by zero as the tail of an if's block.
  const half = stepper('fn half(x: i32, n: i32) -> i32 {\n  if x > 0 {\n    let y = x * 2;\n    y / n\n  } else {\n    0\n  }\n}\nprint(half(3, 0));\n', 'half.cns')
  assert.deepEqual(half.say('go'), ['!half.cns:4: division by zero', '!        y / n', '!  in fn half, called from half.cns:9', 'the run failed after 14 steps: calls, locals and show say how it stood'])
  assert.deepEqual(half.say('show y'), ['y: i32 = 6'])
  assert.deepEqual(half.say('locals'), ['x: i32 = 3', 'n: i32 = 0', 'y: i32 = 6'])
  // A call as a fn's tail that finds the calls full.
  const deep = stepper('fn deep(n: i32) -> i32 {\n  let m = n + 1;\n  deep(m)\n}\nprint(deep(0));\n', 'deep.cns')
  assert.deepEqual(deep.say('go').slice(-1), ['the run failed after 6146 steps: calls, locals and show say how it stood'])
  assert.deepEqual(deep.say('locals'), ['n: i32 = 1023', 'm: i32 = 1024'])
  assert.deepEqual(deep.say('here'), ['line 3 of fn deep: deep(m)', 'the run failed here after 6146 steps: stack overflow (depth 1024)'])
  // A run whose arena is too small to start: no order ran, so there is no line, call or variable to read.
  const none = stepper(SQUARES, 'squares.cns', { limits: { cells: 8 } })
  assert.deepEqual(none.first, ['squares.cns: stopped before its first order (words lists what you can type)', '!squares.cns: memory exhausted', 'the run failed before its first order'])
  const nothing = 'the run failed before its first order: nothing holds a value'
  const said: [string, string[]][] = [
    ['here', ['the run failed before its first order: memory exhausted']],
    ['calls', ['the run failed before its first order: no calls are open']],
    ['locals', [nothing]],
    ['globals', [nothing]],
    ['show total', [nothing]],
    ['go', ['the run has failed: restart runs it again']],
    ['restart', ['the run starts again', '!squares.cns: memory exhausted', 'the run failed before its first order']],
  ]
  for (const [word, answer] of said) assert.deepEqual(none.say(word), answer, word)
  assert.deepEqual({ status: none.s.status, steps: none.s.steps }, { status: 1, steps: 0 })
})

test('refusals: every word that cannot do what it was asked says why, to the letter, and changes nothing', () => {
  const t = stepper(WALLS, 'walls.cns')
  const said: [string, string[]][] = [
    ['mark 2', ['no code on line 2; the next line with code is 3']],
    ['mark 99', ['no line 99: walls.cns has 7 lines']],
    ['mark 0', ['no line 0: walls.cns has 7 lines']],
    ['mark nope', ["no fn named 'nope' in walls.cns"]],
    ['mark', ["mark takes a line's number or a fn's name"]],
    ['mark 3 4', ["mark takes a line's number or a fn's name"]],
    ['mark 3', ['mark 1 on line 3: xs[i]']],
    ['mark 3', ['line 3 has mark 1 already']],
    ['mark third', ['mark 2 on fn third, line 3: xs[i]']],
    ['mark third', ['fn third has mark 2 already']],
    ['unmark 7', ['no mark 7: marks lists them']],
    ['unmark x', ['no mark x: marks lists them']],
    ['unmark', ["unmark takes a mark's number, or all"]],
    ['unmark all', ['marks 1, 2 taken off']],
    ['unmark all', ['no marks']],
    ['go x', ["go takes a whole number of steps from 1 to 1000000000, not 'x'"]],
    ['go 0', ["go takes a whole number of steps from 1 to 1000000000, not '0'"]],
    ['go 1000000001', ["go takes a whole number of steps from 1 to 1000000000, not '1000000001'"]],
    ['go 1 2', ['go takes one number at most']],
    ['out', ['<main> was called by no fn: go runs on to the end']],
    ['step now', ['step takes nothing after it']],
    ['here please', ['here takes nothing after it']],
    ['xyz', ["no word 'xyz': words lists them"]],
    ['words xyz', ["no word 'xyz': words lists them"]],
    ['words go here', ['words takes one word at most']],
    ['show', ['show takes a name, or a name and an index: show xs, show xs[2]']],
    ['show 1x', ['show takes a name, or a name and an index: show xs, show xs[2]']],
    ['show xs[-1]', ['show takes a name, or a name and an index: show xs, show xs[2]']],
    ['show zz', ["no 'zz' here: not a variable of the running fn, nor a global"]],
    ['show xs', ['xs: [i32; 3] = [0, 0, 0]']],
    ['lines 99', ['no line 99: walls.cns has 7 lines']],
    ['lines x', ["lines takes a line's number at most"]],
    ['locals', ['no locals hold a value here']],
  ]
  for (const [word, answer] of said) assert.deepEqual(t.say(word), answer, word)
  assert.equal(t.s.steps, 0, 'no word above ran the program')
  assert.equal(t.s.status, 0)
  // A carriage return is a blank, as the lexer counts it: a words file with CR LF line ends reads as one with LF.
  assert.deepEqual(t.say('locals\r'), ['no locals hold a value here'])
  assert.deepEqual(t.say('unmark\tall\r'), ['no marks'])
  // What was typed is repeated cut after 40 characters.
  const long = 'x'.repeat(60)
  const digits = '9'.repeat(60)
  const cut = `${'9'.repeat(40)}...`
  const echoed: [string, string][] = [
    [long, `no word '${'x'.repeat(40)}...': words lists them`],
    [`mark ${long}`, `no fn named '${'x'.repeat(40)}...' in walls.cns`],
    [`mark ${digits}`, `no line ${cut}: walls.cns has 7 lines`],
    [`unmark ${digits}`, `no mark ${cut}: marks lists them`],
    [`go ${digits}`, `go takes a whole number of steps from 1 to 1000000000, not '${cut}'`],
    [`lines ${digits}`, `no line ${cut}: walls.cns has 7 lines`],
    [`show ${long}`, `no '${'x'.repeat(40)}...' here: not a variable of the running fn, nor a global`],
    [`show xs[${digits}]`, `xs[${cut}]: index ${cut} out of bounds (len 3)`],
    [`words ${long}`, `no word '${'x'.repeat(40)}...': words lists them`],
  ]
  for (const [word, answer] of echoed) assert.deepEqual(t.say(word), [answer], word)
  // The cut counts characters, so a character outside the first plane (two halves in a string) is never split.
  const face = '\u{1F600}'
  const wide = `a${face.repeat(45)}`
  const wideCut = `a${face.repeat(39)}...`
  const wides: [string, string][] = [
    [wide, `no word '${wideCut}': words lists them`],
    [`mark ${wide}`, `no fn named '${wideCut}' in walls.cns`],
    [`go ${wide}`, `go takes a whole number of steps from 1 to 1000000000, not '${wideCut}'`],
    [`unmark ${wide}`, `no mark ${wideCut}: marks lists them`],
    [`words ${wide}`, `no word '${wideCut}': words lists them`],
  ]
  for (const [word, answer] of wides) assert.deepEqual(t.say(word), [answer], word)
  assert.equal(t.s.steps, 0)
})

test('words: the list, each word\'s more, and an empty line before any step, over, out or order does nothing', () => {
  const t = stepper(SQUARES)
  assert.deepEqual(t.say(''), [])
  assert.deepEqual(t.say('   '), [])
  const words = t.say('words')
  assert.equal(words.length, 18)
  assert.equal(words[0], 'mark LINE|FN  stop before the code of a line, or the start of a fn')
  assert.equal(words[17], 'An empty line repeats the last step, over, out or order.')
  for (const line of words) assert.ok(line.length <= 72 && /^[\x20-\x7e]*$/.test(line) && !line.endsWith(' '), line)
  for (const w of words.slice(0, 17).map((l) => l.split(' ')[0]!)) {
    const more = t.say(`words ${w}`)
    assert.ok(more.length >= 1 && more.every((l) => l.length <= 72 && !l.endsWith(' ')), w)
    assert.ok(more[0]!.includes(w), `${w}: ${more[0]}`)
  }
  assert.deepEqual(t.say('words toString'), ["no word 'toString': words lists them"])
  assert.equal(t.s.steps, 0)
  // What the more says holds (seventh review): go N passes N by a step for every 16 cells its last order moves, a way
  // that gave up begins again where the run stands, and locals shows each name once.
  assert.deepEqual(t.say('words go').slice(1), [
    'once 100 more steps have run, after the order that reaches 100: one that', 'moves a large array costs a step more for every 16 cells it moves, so it',
    'can pass 100 by thousands. It runs in turns, and Ctrl+C ends cnsdebug.',
  ])
  const fill = stepper('let a = [7; 60000];\nprint(a[3]);\n')
  assert.deepEqual(fill.say('go 1'), ['part way through line 1 of <main>: let a = [7; 60000];'])
  assert.deepEqual(fill.say('here').slice(1), ['next order: 0002  FILL_GLOBAL 0 1 60000', 'steps so far: 1'])
  assert.deepEqual(fill.say('go 1'), ['line 2 of <main>: print(a[3]);'])
  assert.equal(fill.s.steps, 2 + (60_000 >> 4), 'a fill, one order, 3,751 steps past N')
  assert.deepEqual(t.say('words over').slice(2), [
    'If it gives up inside the call (after 1000000 steps), the next over, or', 'an empty line, starts where the run stands, inside that call, and stops',
    'at its next line; out runs until the fn the run stands in returns.',
  ])
  const spin = stepper('fn spin(n: i32) -> i32 {\n  let mut i = 0;\n  while i < n { i += 1; }\n  i\n}\nprint(spin(150000));\nprint(2);\n', 'spin.cns', { limits: { steps: 100_000_000 } })
  assert.deepEqual(spin.say('over'), [`still on line 3 of fn spin after ${STEP_MAX} steps: while i < n { i += 1; }`])
  assert.deepEqual(spin.say(''), ['line 3 of fn spin: while i < n { i += 1; }'], 'the repeat begins inside the call')
  assert.deepEqual(spin.say('calls'), ['line 3 of fn spin: while i < n { i += 1; }', '  called from line 6 of <main>: print(spin(150000));'])
  assert.deepEqual(spin.say('out'), ['part way through line 6 of <main>: print(spin(150000));'])
  assert.deepEqual(spin.say('over'), ['150000', 'line 7 of <main>: print(2);'])
  // Eighth review: a mark stops out on the way, as it stops go and over, before the fn it began in has returned, and
  // words out says so; a fn's mark stops it in each call the fn makes of itself, a call deeper each time, until the mark
  // is taken off.
  assert.deepEqual(t.say('words out'), [
    'out runs until the running fn has returned to the fn that called it.',
    'A mark stops it on the way, as it stops go and over: one in that fn, or', 'in a call it makes, stops it before the fn has returned.',
  ])
  const three = stepper('fn f() -> i32 {\n  let a = 1;\n  let b = 2;\n  a + b\n}\nprint(f());\n')
  assert.deepEqual(three.say('step'), ['line 2 of fn f: let a = 1;'])
  assert.deepEqual(three.say('mark 3'), ['mark 1 on line 3: let b = 2;'])
  assert.deepEqual(three.say('out'), ['mark 1: line 3 of fn f: let b = 2;'])
  assert.deepEqual(three.say('calls'), ['line 3 of fn f: let b = 2;', '  called from line 6 of <main>: print(f());'])
  assert.deepEqual(three.say('out'), ['part way through line 6 of <main>: print(f());'])
  const down = stepper('fn f(n: i32) -> i32 {\n  if n > 0 { return f(n - 1) + 1; }\n  0\n}\nprint(f(3));\n')
  const entry = 'mark 1: line 2 of fn f: if n > 0 { return f(n - 1) + 1; }'
  assert.deepEqual(down.say('mark f'), ['mark 1 on fn f, line 2: if n > 0 { return f(n - 1) + 1; }'])
  assert.deepEqual(['go', 'out', 'out'].map((w) => down.say(w)), [[entry], [entry], [entry]])
  assert.equal(down.say('calls').length, 4, 'f(3), f(2) and f(1) open, and <main>')
  assert.deepEqual(down.say('unmark all'), ['mark 1 taken off'])
  assert.deepEqual(down.say('out'), ['part way through line 2 of fn f: if n > 0 { return f(n - 1) + 1; }'])
  assert.equal(down.say('calls').length, 3)
  assert.deepEqual(t.say('words locals').slice(2), ['Each name once: where a block or a for names one again, only the inner', 'one, which show reads too.'])
  const inner = stepper('fn f(x: i32) -> i32 {\n  if x > 0 {\n    let x = 7;\n    print(x);\n  }\n  x\n}\nprint(f(3));\n')
  assert.deepEqual(inner.say('mark 4'), ['mark 1 on line 4: print(x);'])
  assert.deepEqual(inner.say('go'), ['mark 1: line 4 of fn f: print(x);'])
  assert.deepEqual(inner.say('locals'), ['x: i32 = 7'])
  assert.deepEqual(inner.say('show x'), ['x: i32 = 7'])
  assert.deepEqual(inner.say('step'), ['7', 'line 6 of fn f: x'])
  assert.deepEqual(inner.say('locals'), ['x: i32 = 3'])
})

test('long lists: marks and unmark all name at most SHOWN_NAMES marks and count the rest, as locals, globals and calls do', () => {
  const t = stepper(Array.from({ length: SHOWN_NAMES + 6 }, (_, k) => `let v${k} = ${k};`).join('\n'), 'long.cns')
  for (let k = 1; k <= SHOWN_NAMES + 6; k++) assert.deepEqual(t.say(`mark ${k}`), [`mark ${k} on line ${k}: let v${k - 1} = ${k - 1};`])
  const marks = t.say('marks')
  assert.equal(marks.length, SHOWN_NAMES + 1)
  assert.deepEqual([marks[0], marks[SHOWN_NAMES - 1], marks[SHOWN_NAMES]], ['mark 1 on line 1: let v0 = 0;', `mark ${SHOWN_NAMES} on line ${SHOWN_NAMES}: let v${SHOWN_NAMES - 1} = ${SHOWN_NAMES - 1};`, '... and 6 more'])
  const globals = t.say('globals')
  assert.deepEqual([globals.length, globals[SHOWN_NAMES]], [SHOWN_NAMES + 1, '... and 6 more: show NAME shows one'])
  assert.deepEqual(t.say('unmark all'), [`marks ${Array.from({ length: SHOWN_NAMES }, (_, k) => k + 1).join(', ')} and 6 more taken off`])
  assert.deepEqual(t.say('marks'), ['no marks'])
  // A fn's locals are counted the same way, each name once: the inner block's v0 is the one shown, after the others.
  const lets = Array.from({ length: SHOWN_NAMES + 6 }, (_, k) => `  let v${k} = ${k};`).join('\n')
  const f = stepper(`fn f() {\n${lets}\n  if true {\n    let v0 = 99;\n    print(v0);\n  }\n}\nf();\n`, 'locals.cns')
  const at = SHOWN_NAMES + 10
  assert.deepEqual(f.say(`mark ${at}`), [`mark 1 on line ${at}: print(v0);`])
  assert.deepEqual(f.say('go'), [`mark 1: line ${at} of fn f: print(v0);`])
  const locals = f.say('locals')
  assert.deepEqual([locals.length, locals[0], locals[SHOWN_NAMES - 1], locals[SHOWN_NAMES]], [SHOWN_NAMES + 1, 'v1: i32 = 1', `v${SHOWN_NAMES}: i32 = ${SHOWN_NAMES}`, '... and 6 more: show NAME shows one'])
  assert.deepEqual(f.say('show v0'), ['v0: i32 = 99'])
  // The open calls after a stack overflow: 1,025 of them, the first SHOWN_NAMES named and the rest counted.
  const deep = stepper('fn f(n: i32) -> i32 {\n  f(n + 1)\n}\nprint(f(0));\n', 'deep.cns')
  assert.deepEqual(deep.say('go').at(-1), 'the run failed after 4098 steps: calls, locals and show say how it stood')
  const calls = deep.say('calls')
  assert.deepEqual([calls.length, calls[0], calls[SHOWN_NAMES - 1], calls[SHOWN_NAMES]], [SHOWN_NAMES + 1, 'line 2 of fn f: f(n + 1)', '  called from line 2 of fn f: f(n + 1)', `  ... and ${1_025 - SHOWN_NAMES} more`])
})

test('marks change nothing: a mark on every line with code, and go after go, give the output, the steps and the outcome of a plain run, for every program of the corpus', () => {
  for (const [src, args, input] of CORPUS) {
    const want = plain(src, args, input)
    const run = debugRun(src, args, input)
    const code = run.code
    for (let line = 1; line <= code.lines.length; line++) for (const at of code.placesOf(line)) run.plant(at)
    for (let f = 0; f < code.parts.compiled.fns.length; f++) run.plant({ fn: f, pc: 0 })
    const out: NoirOut[] = []
    let marks = 0
    for (;;) {
      const g = run.going('go')
      let stop = run.turn(g)
      out.push(...run.take())
      while (stop.kind === 'going') { stop = run.turn(g); out.push(...run.take()) }
      if (stop.kind === 'mark') { marks++; continue }
      assert.equal(stop.kind, want.stop.kind, src)
      break
    }
    assert.deepEqual(merged(out), merged(want.out), src)
    assert.equal(run.steps, want.steps, src)
    assert.deepEqual(run.final, want.stop, src)
    assert.ok(marks > 0, `${src}: ${marks} marks`)
  }
})

test('way after way: order, step and over repeated reach the end with the plain run\'s output, steps and outcome; out, begun inside a call, stops shallower; every stop stands where the plain run stands after as many steps, step\'s and over\'s where the run comes to a line', () => {
  let outs = 0
  let deeper = 0
  for (const [src, args, input] of CORPUS) {
    const want = plain(src, args, input)
    const at = boundaries(src, args, input)
    for (const way of ['order', 'step', 'over'] as const) {
      const run = debugRun(src, args, input)
      const out: NoirOut[] = []
      for (;;) {
        const depth = run.depth
        const before = run.steps
        const stop = drained(run, way)
        out.push(...run.take())
        if (stop.kind === 'ended' || stop.kind === 'failed') break
        assert.equal(stop.kind, 'arrived', `${way}: ${src}`)
        assert.ok(run.steps > before, `${way} took a step: ${src}`)
        assert.equal(standing(run), at.get(run.steps), `${way} at step ${run.steps}: ${src}`)
        const w = run.where()
        if (way === 'step') assert.ok(run.code.stopsAt(w.at.fn, w.at.pc), `${src}: step stopped where the run comes to no line`)
        if (way === 'over') assert.ok(run.depth <= depth && run.code.stopsAt(w.at.fn, w.at.pc), `${src}: over`)
      }
      assert.equal(run.steps, want.steps, `${way}: ${src}`)
      assert.deepEqual(merged(out), merged(want.out), `${way}: ${src}`)
      assert.deepEqual(run.final, want.stop, `${way}: ${src}`)
    }
    // out from inside a call: step until the run is in one (a step goes into the fn a line calls), every other time
    // one call deeper still, then out; in <main> out is refused, so it is never asked there.
    const run = debugRun(src, args, input)
    const out: NoirOut[] = []
    for (let n = 0; run.final === null; n++) {
      if (run.depth === 0 || (n % 2 === 1 && run.depth < 3)) {
        drained(run, 'step')
        out.push(...run.take())
        continue
      }
      const depth = run.depth
      const stop = drained(run, 'out')
      out.push(...run.take())
      if (run.final !== null) break
      assert.equal(stop.kind, 'arrived', `out: ${src}`)
      assert.ok(run.depth < depth, `${src}: out stopped at depth ${run.depth}, begun at ${depth}`)
      assert.equal(standing(run), at.get(run.steps), `out at step ${run.steps}: ${src}`)
      outs++
      if (depth > 1) deeper++
    }
    assert.equal(run.steps, want.steps, `out: ${src}`)
    assert.deepEqual(merged(out), merged(want.out), `out: ${src}`)
    assert.deepEqual(run.final, want.stop, `out: ${src}`)
  }
  // squares 3, walls 1 (its second call fails), sum with arguments none, fib 2, grow 5, the vectors none, and so on.
  assert.deepEqual({ outs, deeper }, { outs: 15, deeper: 2 }, 'the outs that arrived, and those begun in a call inside a call')
})

test('no BREAK is left where no mark is: after unmark, unmark all, restart and quit the run\'s own code holds BREAK at the marks and only there, and the program\'s code is as compiled', () => {
  const p = program(SQUARES)
  const fresh = programParts(program(SQUARES))!.compiled
  const t = startStepper(p, { args: [], quantum: QUANTUM })
  t.start()
  const run = (): DebugRun => (t as unknown as { run: DebugRun }).run
  for (const word of ['mark 6', 'mark 7', 'mark square', 'go', 'go', 'unmark 2', 'go', 'step', 'restart', 'go', 'unmark all', 'mark 9', 'go', 'go', 'restart', 'mark 5', 'over', 'over', 'unmark 4']) {
    let r = t.word(word)
    while (r.going) r = t.more()
    assert.ok(run().marksHold(), `${word}: the marks and the code agree`)
  }
  // Mark 5 is left: its BREAKs are the only ones in the run's own code (squares.cns has no operand 127).
  const breaks = run().ownCode().reduce((n, c) => n + c.filter((w) => w === BREAK).length, 0)
  assert.equal(breaks, run().code.placesOf(5).length)
  t.word('quit')
  const parts = programParts(p)!.compiled
  for (const [k, fn] of [...parts.fns, parts.main].entries()) assert.deepEqual(fn.code, [...fresh.fns, fresh.main][k]!.code, 'the program\'s code as compiled')
  // The marks kept across a restart stop the new run.
  const again = stepper(SQUARES, 'squares.cns')
  const said: [string, string[]][] = [
    ['mark 6', ['mark 1 on line 6: print(i, square(i));']],
    ['mark square', ['mark 2 on fn square, line 2: n * n']],
    ['go', ['mark 1: line 6 of <main>: print(i, square(i));']],
    ['restart', ['the run starts again', 'line 4 of <main>: let mut total = 0;']],
    ['go', ['mark 1: line 6 of <main>: print(i, square(i));']],
    ['go', ['mark 2: line 2 of fn square: n * n']],
    ['unmark 1', ['mark 1 taken off']],
    ['restart', ['the run starts again', 'line 4 of <main>: let mut total = 0;']],
    ['go', ['mark 2: line 2 of fn square: n * n']],
  ]
  for (const [word, answer] of said) assert.deepEqual(again.say(word), answer, word)
})

test('bounds: a go turn runs at most QUANTUM steps, and a turn of step, over, out or order an eighth of that (and the moves of its last order); a turn queues at most TURN_OUT characters (and its last order\'s) and hands its bytes on in one piece; step, over and out give up after STEP_MAX steps; a quantum that is no whole number from 1 to QUANTUM_MAX is made one', () => {
  const loop = 'let mut i = 0; while i < 100000000 { i += 1; }'
  /** Types `word` and gives it every turn it asks for: the turns, the most steps one took, and each turn's output. */
  const turnsOf = (s: NoirStepper, word: string): { turns: number; most: number; outs: (readonly NoirOut[])[] } => {
    let before = s.steps
    let r = s.word(word)
    const outs = [r.out]
    let most = s.steps - before
    while (r.going) {
      before = s.steps
      r = s.more()
      outs.push(r.out)
      most = Math.max(most, s.steps - before)
      assert.ok(outs.length < 2_000_000, `${word} never ended`)
    }
    return { turns: outs.length, most, outs }
  }
  // Steps: over from <main> and out from inside a fn whose loop never ends never arrive, and go with a count.
  const spin = 'fn spin() {\n  let mut i = 0;\n  while i < 100000000 { i += 1; }\n}\nspin();\n'
  const spun = `still on line 3 of fn spin after ${STEP_MAX} steps: while i < 100000000 { i += 1; }`
  const ways: readonly (readonly [string, readonly string[], number, number, string])[] = [
    [spin, ['over'], QUANTUM / 8, STEP_MAX, spun],
    [spin, ['step', 'out'], QUANTUM / 8, STEP_MAX, spun],
    [loop, ['go 300000'], QUANTUM, 300_000, `part way through line 1 of <main>: ${loop}`],
  ]
  for (const [src, words, per, limit, last] of ways) {
    const s = startStepper(program(src), { args: [], quantum: QUANTUM })
    s.start()
    for (const word of words.slice(0, -1)) turnsOf(s, word)
    const word = words[words.length - 1]!
    const { turns, most, outs } = turnsOf(s, word)
    assert.equal(most, per, `${word}: the most steps in a turn`)
    assert.equal(turns, Math.ceil(limit / per), word)
    assert.deepEqual(outs[outs.length - 1]!.map((o) => ('text' in o ? o.text : '')), [last])
  }
  // A line whose orders each copy an array of 80,000 cells (5,000 steps a move) has no place where the run comes to a
  // line inside it: step gives up after STEP_MAX steps, in turns of an eighth of the quantum and their last order.
  const copies = 'b = a; '.repeat(110).trimEnd()
  const heavy = startStepper(program(`let a = [0; 80000];\nlet mut b = a;\n${copies}\nprint(b[0]);\n`), { args: [], quantum: QUANTUM })
  heavy.start()
  const said = (out: (readonly NoirOut[])[]): string[] => out.flat().map((o) => ('text' in o ? o.text : ''))
  assert.deepEqual([...said(turnsOf(heavy, 'step').outs), ...said(turnsOf(heavy, 'step').outs)], ['line 2 of <main>: let mut b = a;', `line 3 of <main>: ${copies.slice(0, 120)}...`])
  const copied = turnsOf(heavy, 'step')
  assert.ok(copied.most > QUANTUM / 8 && copied.most <= QUANTUM / 8 + 5_001, `${copied.most} steps in a turn`)
  assert.ok(copied.turns >= STEP_MAX / (QUANTUM / 8 + 5_001), `${copied.turns} turns`)
  assert.deepEqual(copied.outs[copied.outs.length - 1]!.map((o) => ('text' in o ? o.text : '')), [`still on line 3 of <main> after ${STEP_MAX} steps: ${copies.slice(0, 120)}...`])
  // Characters: each print of eight arrays of 64 floats is over 8,000 characters for a few steps.
  const count = (out: readonly NoirOut[]): number => out.reduce((n, o) => n + ('bytes' in o ? o.bytes.length : o.text.length + 1), 0)
  const floats = startStepper(program('let a = [-1.2345678e-30; 64];\nloop { print(a, a, a, a, a, a, a, a); }\n'), { args: [], quantum: QUANTUM })
  floats.start()
  const line = 8 * (64 * 15 + 2) + 8
  const printed = turnsOf(floats, 'go 100000')
  for (const out of printed.outs) assert.ok(count(out) < TURN_OUT + line, `${count(out)} characters in a turn`)
  assert.ok(printed.turns > 100, `${printed.turns} turns`)
  // Bytes: a byte an order, handed on in one piece a turn, under out as under go.
  const bytes = 'fn w() {\n  let mut i = 0;\n  while i < 50000 { put_byte(65); i += 1; }\n}\nw();\nprint(1);\n'
  for (const words of [['step', 'step', 'out'], ['go']]) {
    const s = startStepper(program(bytes), { args: [], quantum: QUANTUM })
    s.start()
    let written = 0
    let turns = 0
    for (const word of words) {
      const t = turnsOf(s, word)
      turns += t.turns
      for (const out of t.outs) {
        assert.ok(out.filter((o) => 'bytes' in o).length <= 1 && out.length <= 3, `${words.join(', ')}: ${out.length} pieces in a turn`)
        written += out.reduce((n, o) => n + ('bytes' in o ? o.bytes.length : 0), 0)
      }
    }
    assert.equal(written, 50_000, words.join(', '))
    assert.ok(turns > (words[0] === 'go' ? 30 : 250), `${words.join(', ')}: ${turns} turns`)
  }
  // A quantum that is no finite number is cns's; one below 1 is 1, one with a fraction is cut, and one past QUANTUM_MAX
  // is QUANTUM_MAX.
  const quanta: readonly (readonly [unknown, number])[] = [[Number.NaN, QUANTUM], [Infinity, QUANTUM], [-Infinity, QUANTUM], ['5', QUANTUM], [undefined, QUANTUM], [0, 1], [-1, 1], [2.5, 2], [1e12, QUANTUM_MAX], [QUANTUM_MAX, QUANTUM_MAX]]
  for (const [quantum, per] of quanta) {
    assert.equal(saneQuantum(quantum), per, String(quantum))
    const s = startStepper(program(spin), { args: [], quantum: quantum as number })
    s.start()
    const limit = per < 16 ? 200 : 300_000
    const { turns, most } = turnsOf(s, `go ${limit}`)
    assert.deepEqual({ turns, most }, { turns: Math.ceil(limit / per), most: Math.min(per, limit) }, `quantum ${String(quantum)}`)
    // The first ten turns of out, from inside spin: an eighth of the quantum each, at least 1 (the word is left going).
    let before = s.steps
    let r = s.word('out')
    for (let k = 0; k < 10; k++) {
      assert.ok(r.going, `quantum ${String(quantum)}: out goes on`)
      assert.equal(s.steps - before, Math.max(1, per >> 3), `quantum ${String(quantum)}: out`)
      before = s.steps
      r = s.more()
    }
  }
})

test('input: the whole of it is given before the first order, and the status is the program\'s once it ended, 1 once it failed, 0 before; the run takes it INPUT_PIECE bytes at a time, at most TURN_PIECES pieces a turn', () => {
  const sum = stepper(SUM, 'sum.cns', { input: new TextEncoder().encode('1 2 3\n') })
  assert.deepEqual(sum.say('go'), ['6', 'the run ended with status 0 after 36 steps'])
  assert.equal(sum.s.status, 0)
  const big = stepper(SUM, 'sum.cns', { input: new TextEncoder().encode('100 1') })
  assert.deepEqual(big.say('go'), ['101', 'the run ended with status 3 after 30 steps'])
  assert.equal(big.s.status, 3)
  const none = stepper(SUM, 'sum.cns')
  assert.deepEqual(none.say('go'), ['0', 'the run ended with status 0 after 15 steps'])
  const args = stepper(SUM, 'sum.cns', { args: ['4', '5'] })
  assert.deepEqual(args.say('go'), ['9', 'the run ended with status 0 after 50 steps'])
  for (const [src, args2, input] of [[SUM, [], '1 2 3\n'], [SUM, [], '100 1'], [SUM, [], ''], [SUM, ['4', '5'], '']] as const) {
    const t = stepper(src, 'sum.cns', { args: args2, input: new TextEncoder().encode(input) })
    t.say('go')
    assert.equal(t.s.steps, plain(src, args2, input).steps)
  }
  const before = stepper(SQUARES)
  before.say('go 5')
  assert.equal(before.s.status, 0)
  // A line the run left part written is ended before the stepper says anything.
  const up = stepper(UPPER, 'upper.cns', { input: new TextEncoder().encode('ab') })
  assert.deepEqual(up.say('mark 4'), ['mark 1 on line 4: if b < 0 { break; }'])
  assert.deepEqual(up.say('go'), ['mark 1: line 4 of <main>: if b < 0 { break; }'])
  assert.deepEqual(up.say('go'), ['b:A', '', 'mark 1: line 4 of <main>: if b < 0 { break; }'])
  assert.deepEqual(up.say('go'), ['b:B', '', 'mark 1: line 4 of <main>: if b < 0 { break; }'])
  assert.deepEqual(up.say('go'), ['the run ended with status 0 after 52 steps'])
  assert.equal(plain(UPPER, [], 'ab').steps, 52)
  // A line on the error output ends a part-written line only where both outputs reach one place (`joined`: the
  // terminal, or one file); elsewhere the stepper still ends it on the ordinary output, so its own line never joins
  // the program's.
  const MIXED = 'put_byte(65); eprintln(2);\nprint(3);\n'
  assert.deepEqual(stepper(MIXED, 'mixed.cns').say('step'), ['b:A', '!2', '', 'line 2 of <main>: print(3);'])
  assert.deepEqual(stepper(MIXED, 'mixed.cns', { joined: false }).say('step'), ['b:A', '!2', '', 'line 2 of <main>: print(3);'])
  // The run is given its input INPUT_PIECE bytes at a time as it asks for more, at most TURN_PIECES pieces a turn (sixth
  // review): a read skips every blank the run holds in one order, so one order over 1 MiB of blanks takes a turn for
  // each TURN_PIECES pieces, and the end of the input one more piece, not one turn for the whole; its steps and its
  // output are a plain run's.
  const READS = 'let mut n = 0;\nwhile has_input() { n += read_i32(); }\nprint(n);\n'
  const blanks = ' '.repeat(1_048_576)
  const wide = stepper(READS, 'reads.cns', { input: new TextEncoder().encode(blanks) })
  assert.deepEqual(wide.say('step'), ['line 2 of <main>: while has_input() { n += read_i32(); }'])
  assert.deepEqual(wide.say('order'), ['part way through line 2 of <main>: while has_input() { n += read_i32(); }'])
  assert.equal(wide.turns, Math.ceil((blanks.length / INPUT_PIECE + 1) / TURN_PIECES))
  assert.deepEqual(wide.say('here').slice(1), ['next order: 0006  JMP_IF_NOT 0019', 'steps so far: 3'])
  assert.deepEqual(wide.say('go'), ['0', 'the run ended with status 0 after 7 steps'])
  assert.equal(plain(READS, [], blanks).steps, 7)
  // Numbers over many pieces, a word cut between two of them among them, read as a plain run reads them.
  const numbers = Array.from({ length: 20_000 }, (_, k) => String(k % 1000)).join('\n')
  const many = stepper(READS, 'reads.cns', { input: new TextEncoder().encode(numbers) })
  const run = plain(READS, [], numbers)
  assert.deepEqual(many.say('go'), [...shown(run.out).map((l) => l.slice(2)), `the run ended with status 0 after ${run.steps} steps`])
  assert.ok(numbers.length > 8 * INPUT_PIECE)
})

test('locals and values: the innermost of two names, a for\'s variable over its loop only, a let once stored, a global before its let, a column of the city, and a value over SHOWN_VALUE characters', () => {
  const src = 'fn f(a: i32) -> i32 {\n  let c = a + 1;\n  for i in 0..2 {\n    let c = i * 10;\n    print(c);\n  }\n  c\n}\nlet g = f(5);\nlet h = [-1.2345678e-30; 100];\nlet xs = crowd.x;\nprint(g, h[0], xs.len());\n'
  const city: NoirTables = {
    crowd: { n: 3, x: Float32Array.of(1.5, -2, 4), z: Float32Array.of(0, 0, 0) },
    cars: { n: 0, x: new Float32Array(0), z: new Float32Array(0), heading: new Float32Array(0), speed: new Float32Array(0), mode: new Int32Array(0) },
    kernel: { law1: 0, law2: 0, law3: 0, flips: 0, shielded: false },
    frame: { fps: 60, ms: 16, p95: 18 },
  }
  const t = stepper(src, 'test.cns', { tables: city })
  assert.deepEqual(t.say('globals'), ['g: i32 = 0', `h: [f32; 100] = [${Array(64).fill('0').join(', ')}, ... (36 more)]`, 'xs: col<f32> = col<f32>[0]'])
  assert.deepEqual(t.say('mark 2'), ['mark 1 on line 2: let c = a + 1;'])
  assert.deepEqual(t.say('mark 5'), ['mark 2 on line 5: print(c);'])
  assert.deepEqual(t.say('go'), ['mark 1: line 2 of fn f: let c = a + 1;'])
  assert.deepEqual(t.say('locals'), ['a: i32 = 5'])
  assert.deepEqual(t.say('go'), ['mark 2: line 5 of fn f: print(c);'])
  assert.deepEqual(t.say('locals'), ['a: i32 = 5', 'i: i32 = 0', 'c: i32 = 0'])
  assert.deepEqual(t.say('go'), ['0', 'mark 2: line 5 of fn f: print(c);'])
  assert.deepEqual(t.say('locals'), ['a: i32 = 5', 'i: i32 = 1', 'c: i32 = 10'])
  assert.deepEqual(t.say('unmark all'), ['marks 1, 2 taken off'])
  assert.deepEqual(t.say('over'), ['10', 'line 3 of fn f: for i in 0..2 {'])
  assert.deepEqual(t.say('over'), ['line 7 of fn f: c'])
  assert.deepEqual(t.say('locals'), ['a: i32 = 5', 'c: i32 = 6'])
  assert.deepEqual(t.say('mark 12'), ['mark 3 on line 12: print(g, h[0], xs.len());'])
  assert.deepEqual(t.say('go'), ['mark 3: line 12 of <main>: print(g, h[0], xs.len());'])
  assert.deepEqual(t.say('show h'), [`h: [f32; 100] is longer than ${SHOWN_VALUE} characters: show h[i] shows one element`])
  assert.deepEqual(t.say('show h[99]'), ['h[99]: f32 = -1.2345678e-30'])
  assert.deepEqual(t.say('show h[100]'), ['h[100]: index 100 out of bounds (len 100)'])
  assert.deepEqual(t.say('show xs'), ['xs: col<f32> = col<f32>[3]'])
  assert.deepEqual(t.say('show xs[1]'), ['xs[1]: f32 = -2'])
  assert.deepEqual(t.say('show xs[3]'), ['xs[3]: index 3 out of bounds (len 3)'])
  assert.deepEqual(t.say('show g[0]'), ['g[0]: i32 has no elements'])
  assert.deepEqual(t.say('go'), ['6 -1.2345678e-30 3', 'the run ended with status 0 after 64 steps'])
  // Eighth review: debug.ts's header says what show h answers above: a value longer than SHOWN_VALUE characters is
  // not shown at all, not cut, and its elements are.
  const header = readFileSync(new URL('./debug.ts', import.meta.url), 'utf8').split('\n */')[0]!.replace(/\n \* ?/g, ' ')
  assert.ok(header.includes('and a value as print shows it (format.ts), or none past SHOWN_VALUE characters (its elements can be shown), and its type cut at SHOWN_TEXT'))
  assert.ok(!header.includes('cut at SHOWN_VALUE'))
})

test('where the run comes to a line: a mark on a loop\'s line stops before a for starts and then once a pass, at a while\'s or a one-line for\'s compare or at a for\'s step, and step stops there too; never twice on one pass, nor on an if\'s line after its branch ran, nor at the end of <main> after its last if', () => {
  /** The steps and the place of each stop of go after go with a mark on `line`. */
  const marked = (src: string, line: number): string[] => {
    const t = stepper(src)
    t.say(`mark ${line}`)
    const stops: string[] = []
    for (let k = 0; k < 20; k++) {
      const said = t.say('go')
      const last = said[said.length - 1]!
      if (!last.startsWith('mark 1: ')) break
      stops.push(`${t.s.steps} ${last.slice('mark 1: '.length)}`)
    }
    return stops
  }
  /** The steps and the place of each stop of step after step, to the end. */
  const stepped = (src: string): string[] => {
    const t = stepper(src)
    const stops: string[] = []
    for (let k = 0; k < 30; k++) {
      const said = t.say('step')
      const last = said[said.length - 1]!
      stops.push(`${t.s.steps} ${last}`)
      if (last.startsWith('the run')) break
    }
    return stops
  }
  const forOne = 'for i in 0..3 { total += i; }'
  const FOR1 = `let mut total = 0;\n${forOne}\nprint(total);\n`
  const part = `part way through line 2 of <main>: ${forOne}`
  // A for on one line: before it starts, then at its compare each time it runs (i = 0, 1, 2 and the 3 that ends it).
  assert.deepEqual(marked(FOR1, 2), [`2 line 2 of <main>: ${forOne}`, `6 ${part}`, `19 ${part}`, `32 ${part}`, `45 ${part}`])
  assert.deepEqual(stepped(FOR1), [`2 line 2 of <main>: ${forOne}`, `6 ${part}`, `19 ${part}`, `32 ${part}`, `45 ${part}`, '49 line 3 of <main>: print(total);', '52 the run ended with status 0 after 52 steps'])
  const t = stepper(FOR1)
  t.say('mark 2')
  assert.deepEqual(['go', 'show i', 'go', 'show i', 'go', 'show i'].map((w) => t.say(w).at(-1)), [`mark 1: line 2 of <main>: ${forOne}`, "no 'i' here: not a variable of the running fn, nor a global", `mark 1: ${part}`, 'i: i32 = 0', `mark 1: ${part}`, 'i: i32 = 1'])
  // A for over more lines: before it starts, then at its step after each pass.
  const FOR3 = 'let mut total = 0;\nfor i in 0..3 {\n  total += i;\n}\nprint(total);\n'
  assert.deepEqual(marked(FOR3, 2), ['2', '14', '27', '40'].map((n) => `${n} line 2 of <main>: for i in 0..3 {`))
  // A while over more lines: at its compare each time it runs, never at its jump back as well.
  const WHILE3 = 'let mut k = 0;\nwhile k < 2 {\n  k += 1;\n}\nprint(k);\n'
  const compare = 'line 2 of <main>: while k < 2 {'
  assert.deepEqual(marked(WHILE3, 2), [`2 ${compare}`, `11 ${compare}`, `20 ${compare}`])
  assert.deepEqual(stepped(WHILE3), [`2 ${compare}`, '6 line 3 of <main>: k += 1;', `11 ${compare}`, '15 line 3 of <main>: k += 1;', `20 ${compare}`, '24 line 5 of <main>: print(k);', '27 the run ended with status 0 after 27 steps'])
  // A while on one line, alone or after a let on the same line.
  assert.deepEqual(marked('let mut k = 0;\nwhile k < 2 { k += 1; }\nprint(k);\n', 2), ['2', '11', '20'].map((n) => `${n} line 2 of <main>: while k < 2 { k += 1; }`))
  assert.deepEqual(marked('let mut k = 0; while k < 2 { k += 1; }\nprint(k);\n', 1), ['2', '11', '20'].map((n) => `${n} part way through line 1 of <main>: let mut k = 0; while k < 2 { k += 1; }`))
  assert.deepEqual(marked('let mut k = 0; while k < 2 {\n  k += 1;\n}\nprint(k);\n', 1), ['2', '11', '20'].map((n) => `${n} part way through line 1 of <main>: let mut k = 0; while k < 2 {`))
  // An if's line is come to once: its jump past the else, and <main>'s return after a last if, are not its line again.
  const SIGN = 'fn sign(x: i32) -> i32 {\n  if x < 0 {\n    -1\n  } else {\n    1\n  }\n}\nprint(sign(0 - 5));\n'
  assert.deepEqual(marked(SIGN, 2), ['4 line 2 of fn sign: if x < 0 {'])
  assert.deepEqual(stepped(SIGN), ['4 line 2 of fn sign: if x < 0 {', '8 line 3 of fn sign: -1', '10 line 7 of fn sign: }', '13 the run ended with status 0 after 13 steps'])
  const LAST = 'let c = true;\nif c {\n  print(1);\n} else {\n  print(2);\n}\n'
  assert.deepEqual(marked(LAST, 2), ['2 line 2 of <main>: if c {'])
  assert.deepEqual(stepped(LAST), ['2 line 2 of <main>: if c {', '4 line 3 of <main>: print(1);', '8 the run ended with status 0 after 8 steps'])
  // Each place a mark by line is written is where the run comes to that line, and every line with code has one.
  for (const src of [FOR1, FOR3, WHILE3, SIGN, LAST, SQUARES, SUM, UPPER]) {
    const code = debugRun(src).code
    for (let line = 1; line <= code.lines.length; line++) {
      const at = code.placesOf(line)
      assert.equal(at.length > 0, code.nextWithCode(line - 1) === line, `${src}: line ${line}`)
      for (const a of at) assert.ok(code.stopsAt(a.fn, a.pc) && code.lineAt(code.fns[a.fn]!, a.pc) === line, `${src}: line ${line}`)
    }
  }
})

test('where the run comes to a line, read again: a query\'s line once each time, never once a row; a return, break or continue that starts a later stretch of a line is that line\'s code; <main>\'s return after a bare block is no line; and an if whose else block ends part way through a line comes to the rest of it on either path, after that block a second time', () => {
  const rows = 6
  const city: NoirTables = {
    crowd: { n: rows, x: Float32Array.from({ length: rows }, (_, k) => k), z: new Float32Array(rows) },
    cars: { n: 0, x: new Float32Array(0), z: new Float32Array(0), heading: new Float32Array(0), speed: new Float32Array(0), mode: new Int32Array(0) },
    kernel: { law1: 0, law2: 0, law3: 0, flips: 0, shielded: false },
    frame: { fps: 60, ms: 16, p95: 18 },
  }
  /** The answers of `words` typed one after another. */
  const said = (t: { say: (word: string) => string[] }, words: readonly string[]): string[][] => words.map((w) => t.say(w))
  // A query loops over its table's rows on one line, but no loop is written there: step and over leave the line at once.
  const Q = 'let n = query crowd where x > 2.0;\nprint(n);\n'
  for (const way of ['step', 'over']) assert.deepEqual(said(stepper(Q, 'query.cns', { tables: city }), [way, way]), [['line 2 of <main>: print(n);'], ['3', 'the run ended with status 0 after 46 steps']], way)
  assert.deepEqual(new Code(programParts(program(Q))!).placesOf(1), [{ fn: 0, pc: 0 }])
  // A mark on a query's line in a loop's body stops once a pass, and a fn's query is one stop of its line.
  const pass = 'mark 1: line 2 of <main>: let n = query crowd where x > 2.0;'
  assert.deepEqual(said(stepper('for i in 0..2 {\n  let n = query crowd where x > 2.0;\n  print(i, n);\n}\n', 'query.cns', { tables: city }), ['mark 2', 'go', 'go', 'go']), [['mark 1 on line 2: let n = query crowd where x > 2.0;'], [pass], ['0 3', pass], ['1 3', 'the run ended with status 0 after 119 steps']])
  assert.deepEqual(said(stepper('fn f() -> i32 {\n  query crowd where x > 2.0\n}\nprint(f());\n', 'query.cns', { tables: city }), ['step', 'step', 'step']), [['line 2 of fn f: query crowd where x > 2.0'], ['line 3 of fn f: }'], ['3', 'the run ended with status 0 after 46 steps']])
  // A loop written on one line whose compare is a query is still come to each time its compare runs.
  const compare = 'mark 1: line 2 of <main>: while k < (query crowd where x > 2.0) { k += 1; }'
  assert.deepEqual(said(stepper('let mut k = 0;\nwhile k < (query crowd where x > 2.0) { k += 1; }\nprint(k);\n', 'query.cns', { tables: city }), ['mark 2', 'go', 'go', 'go', 'go', 'go']).slice(1), [[compare], [compare], [compare], [compare], ['3', 'the run ended with status 0 after 200 steps']])
  // A return, a break and a continue after an if's then block, on its last line: a mark there stops at them, and step
  // comes to the line on the path that runs them.
  const RET = 'fn f(n: i32) {\n  if n > 0 {\n    print(n); } else { return; }\n  print(0);\n}\nf(0);\nprint(9);\n'
  const ret = 'line 3 of fn f: print(n); } else { return; }'
  assert.deepEqual(said(stepper(RET), ['mark 3', 'go', 'go']), [[`mark 1 on line 3: print(n); } else { return; }`], [`mark 1: ${ret}`], ['9', 'the run ended with status 0 after 10 steps']])
  assert.deepEqual(said(stepper(RET), ['step', 'step', 'step']), [['line 2 of fn f: if n > 0 {'], [ret], ['line 7 of <main>: print(9);']])
  const BREAK5 = 'let mut i = 0;\nloop {\n  i += 1;\n  if i < 2 {\n    print(i); } else { break; }\n}\nprint(9);\n'
  const broke = 'mark 1: line 5 of <main>: print(i); } else { break; }'
  assert.deepEqual(said(stepper(BREAK5), ['mark 5', 'go', 'go', 'go']).slice(1), [[broke], ['1', broke], ['9', 'the run ended with status 0 after 26 steps']])
  const CONTINUE5 = 'let mut i = 0;\nwhile i < 3 {\n  i += 1;\n  if i != 2 {\n    print(i); } else { continue; }\n}\nprint(9);\n'
  const went = 'mark 1: line 5 of <main>: print(i); } else { continue; }'
  assert.deepEqual(said(stepper(CONTINUE5), ['mark 5', 'go', 'go', 'go', 'go']).slice(1), [[went], ['1', went], [went], ['3', '9', 'the run ended with status 0 after 54 steps']])
  // A bare block that ends <main>: after its last line the run ends, and its `{` line holds no place to mark.
  const BLOCK = 'let a = 1;\n{\n  let b = a + 1;\n  print(b);\n}\n'
  assert.deepEqual(said(stepper(BLOCK), ['step', 'step', 'step']), [['line 3 of <main>: let b = a + 1;'], ['line 4 of <main>: print(b);'], ['2', 'the run ended with status 0 after 9 steps']])
  assert.deepEqual(stepper(BLOCK).say('mark 2'), ['no code on line 2; the next line with code is 3'])
  // An if whose else block ends part way through a line: the rest of the line is where the jump past the else lands,
  // so the then path comes to it once, and the else path, already on the line, comes to it a second time.
  const LANDS = 'let c = arg_count() > 0;\nif c {\n  print(1);\n} else {\n  print(2); } print(3);\nprint(4);\n'
  const rest = 'part way through line 5 of <main>: print(2); } print(3);'
  assert.deepEqual(said(stepper(LANDS), ['step', 'step', 'step', 'step']), [['line 2 of <main>: if c {'], ['line 5 of <main>: print(2); } print(3);'], ['2', rest], ['3', 'line 6 of <main>: print(4);']])
  assert.deepEqual(said(stepper(LANDS, 'test.cns', { args: ['1'] }), ['step', 'step', 'step', 'step']), [['line 2 of <main>: if c {'], ['line 3 of <main>: print(1);'], ['1', rest], ['3', 'line 6 of <main>: print(4);']])
  assert.deepEqual(said(stepper(LANDS), ['mark 5', 'go', 'go', 'go']).slice(1), [['mark 1: line 5 of <main>: print(2); } print(3);'], ['2', `mark 1: ${rest}`], ['3', '4', 'the run ended with status 0 after 13 steps']])
  // Each place a mark by line is written is where the run comes to that line, and every line with code has one.
  for (const src of [Q, RET, BREAK5, CONTINUE5, BLOCK, LANDS]) {
    const code = debugRun(src).code
    for (let line = 1; line <= code.lines.length; line++) {
      const at = code.placesOf(line)
      assert.equal(at.length > 0, code.nextWithCode(line - 1) === line, `${src}: line ${line}`)
      for (const a of at) assert.ok(code.stopsAt(a.fn, a.pc) && code.lineAt(code.fns[a.fn]!, a.pc) === line, `${src}: line ${line}`)
    }
  }
})

test('where the run comes to the rest of a line after an if\'s block that ends part way through it: the jump past the block lands there, so step and a mark on the line stop there on the path that jumps past the block, and on the path through it, already on the line, a second time; a then block with no else, an else block after a then block on the if\'s line, a fn\'s tail after a return and a break after a continue', () => {
  /** The answers of `words` typed one after another. */
  const said = (t: { say: (word: string) => string[] }, words: readonly string[]): string[][] => words.map((w) => t.say(w))
  const one = { args: ['1'] }
  // A then block with no else that ends part way through a line: with no argument the if jumps to the rest of line 3.
  const THEN = 'let x = arg_count();\nif x > 0 {\n  print(1); } print(2);\nprint(3);\n'
  const then = 'part way through line 3 of <main>: print(1); } print(2);'
  assert.deepEqual(said(stepper(THEN), ['step', 'step', 'step', 'step']), [['line 2 of <main>: if x > 0 {'], [then], ['2', 'line 4 of <main>: print(3);'], ['3', 'the run ended with status 0 after 11 steps']])
  assert.deepEqual(said(stepper(THEN, 'test.cns', one), ['step', 'step', 'step', 'step', 'step']), [['line 2 of <main>: if x > 0 {'], ['line 3 of <main>: print(1); } print(2);'], ['1', then], ['2', 'line 4 of <main>: print(3);'], ['3', 'the run ended with status 0 after 13 steps']])
  assert.deepEqual(said(stepper(THEN), ['mark 3', 'go', 'go']), [['mark 1 on line 3: print(1); } print(2);'], [`mark 1: ${then}`], ['2', '3', 'the run ended with status 0 after 11 steps']])
  assert.deepEqual(said(stepper(THEN, 'test.cns', one), ['mark 3', 'go', 'go', 'go']).slice(1), [['mark 1: line 3 of <main>: print(1); } print(2);'], ['1', `mark 1: ${then}`], ['2', '3', 'the run ended with status 0 after 13 steps']])
  // A then block on the if's line and an else block that ends part way through a line: the then path's jump past the
  // else, from line 2, lands part way through line 3.
  const ELSE = 'let x = arg_count();\nif x == 0 { print(0); } else {\n  print(1); } print(2);\nprint(3);\n'
  const past = 'part way through line 3 of <main>: print(1); } print(2);'
  assert.deepEqual(said(stepper(ELSE), ['step', 'step', 'step', 'step']), [['line 2 of <main>: if x == 0 { print(0); } else {'], ['0', past], ['2', 'line 4 of <main>: print(3);'], ['3', 'the run ended with status 0 after 14 steps']])
  assert.deepEqual(said(stepper(ELSE, 'test.cns', one), ['step', 'step', 'step', 'step', 'step']), [['line 2 of <main>: if x == 0 { print(0); } else {'], ['line 3 of <main>: print(1); } print(2);'], ['1', past], ['2', 'line 4 of <main>: print(3);'], ['3', 'the run ended with status 0 after 13 steps']])
  assert.deepEqual(said(stepper(ELSE), ['mark 3', 'go', 'go']).slice(1), [['0', `mark 1: ${past}`], ['2', '3', 'the run ended with status 0 after 14 steps']])
  assert.deepEqual(said(stepper(ELSE, 'test.cns', one), ['mark 3', 'go', 'go', 'go']).slice(1), [['mark 1: line 3 of <main>: print(1); } print(2);'], ['1', `mark 1: ${past}`], ['2', '3', 'the run ended with status 0 after 13 steps']])
  // A fn's tail after a then block that returns: fib(3) and fib(2) run the tail on line 3, the base cases the return.
  const FIB = 'fn fib(n: i32) -> i32 {\n  if n < 2 {\n    return n; } fib(n - 1) + fib(n - 2)\n}\nprint(fib(3));\n'
  const tail = 'mark 1: part way through line 3 of fn fib: return n; } fib(n - 1) + fib(n - 2)'
  const base = 'mark 1: line 3 of fn fib: return n; } fib(n - 1) + fib(n - 2)'
  assert.deepEqual(said(stepper(FIB), ['mark 3', 'go', 'go', 'go', 'go', 'go', 'go']).slice(1), [[tail], [tail], [base], [base], [base], ['2', 'the run ended with status 0 after 50 steps']])
  assert.deepEqual(said(stepper(FIB), ['step', 'step', 'over', 'over']), [['line 2 of fn fib: if n < 2 {'], [tail.slice('mark 1: '.length)], ['line 4 of fn fib: }'], ['2', 'the run ended with status 0 after 50 steps']])
  // A break after a then block that continues: the pass that breaks comes to line 5 where the if's jump lands.
  const LOOP = 'let mut n = 0;\nloop {\n  n += 1;\n  if n < 3 {\n    continue; } break;\n}\nprint(n);\n'
  const went = 'mark 1: line 5 of <main>: continue; } break;'
  assert.deepEqual(said(stepper(LOOP), ['mark 5', 'go', 'go', 'go', 'go']).slice(1), [[went], [went], ['mark 1: part way through line 5 of <main>: continue; } break;'], ['3', 'the run ended with status 0 after 32 steps']])
  // Where a loop's block ends right after the if's, with code after the loop on that line (documented and pinned, not
  // changed, seventh review): the jump past the if's block lands on the loop's jump back, so that path goes to the
  // loop's line; the code after the loop starts a stretch of line 5, where the run comes when the loop ends, so the
  // break, already on line 5, comes to it a second time, one order later, answered line 5 again.
  const AFTER = 'let mut n = 0;\nwhile n < 5 {\n  n += 1;\n  if n == 2 {\n    break; } } print(n);\nprint(9);\n'
  const five = 'line 5 of <main>: break; } } print(n);'
  const lines = (src: string, n: number): string[] => said(stepper(src), Array(n).fill('step')).map((a) => a.at(-1)!.replace(/ of <main>: .*/, ''))
  assert.deepEqual(said(stepper(AFTER), Array(9).fill('step')).slice(4), [['line 3 of <main>: n += 1;'], ['line 4 of <main>: if n == 2 {'], [five], [five], ['2', 'line 6 of <main>: print(9);']])
  assert.deepEqual(lines(AFTER, 4), ['line 2', 'line 3', 'line 4', 'line 2'])
  assert.deepEqual(said(stepper(AFTER), ['mark 5', 'go', 'here', 'go', 'here', 'go']).slice(1), [
    [`mark 1: ${five}`], [five, 'next order: 0033  JMP 0037', 'steps so far: 27'],
    [`mark 1: ${five}`], [five, 'next order: 0037  LOAD_GLOBAL 0 1', 'steps so far: 28'],
    ['2', '9', 'the run ended with status 0 after 33 steps'],
  ])
  // With no if, and with the if on the break's line, the same: the code after the loop is come to after the break.
  const BARE = 'let mut n = 0;\nwhile true {\n  n += 1;\n  break; } print(n);\nprint(9);\n'
  assert.deepEqual(lines(BARE, 6), ['line 2', 'line 3', 'line 4', 'line 4', 'line 5', 'the run ended with status 0 after 14 steps'])
  const ONE = 'let mut n = 0;\nfor i in 0..5 {\n  n += 1;\n  if i == 1 { break; } } print(n);\nprint(9);\n'
  const four = 'mark 1: line 4 of <main>: if i == 1 { break; } } print(n);'
  assert.deepEqual(said(stepper(ONE), ['mark 4', 'go', 'go', 'go', 'go']).slice(1), [[four], [four], [four], ['2', '9', 'the run ended with status 0 after 41 steps']])
  // Each place a mark by line is written is where the run comes to that line, and every line with code has one.
  for (const src of [THEN, ELSE, FIB, LOOP, AFTER, BARE, ONE]) {
    const code = debugRun(src).code
    for (let line = 1; line <= code.lines.length; line++) {
      const at = code.placesOf(line)
      assert.equal(at.length > 0, code.nextWithCode(line - 1) === line, `${src}: line ${line}`)
      for (const a of at) assert.ok(code.stopsAt(a.fn, a.pc) && code.lineAt(code.fns[a.fn]!, a.pc) === line, `${src}: line ${line}`)
    }
  }
  // A mark there changes no step: with every line marked, go after go ends with a plain run's output and steps.
  for (const [src, args] of [[THEN, []], [THEN, ['1']], [ELSE, []], [ELSE, ['1']], [FIB, []], [LOOP, []], [AFTER, []], [BARE, []], [ONE, []]] as const) {
    const t = stepper(src, 'test.cns', { args })
    const code = debugRun(src).code
    for (let line = 1; line <= code.lines.length; line++) if (code.placesOf(line).length > 0) t.say(`mark ${line}`)
    const out: string[] = []
    for (let k = 0; k < 100; k++) {
      const got = t.say('go')
      out.push(...got.filter((l) => !l.startsWith('mark ')))
      if (got.at(-1)!.startsWith('the run ')) break
    }
    const p = plain(src, args, '')
    assert.deepEqual(out, [...p.out.map((o) => ('text' in o ? o.text : '')), `the run ended with status 0 after ${p.steps} steps`], src)
  }
})

test('over runs every call through: begun on a fn\'s closing brace, it stands next where that fn returned to, never inside a call its caller makes after (a mark still stops it there)', () => {
  const fib = stepper('fn fib(n: i32) -> i32 {\n  if n < 2 { n } else { fib(n - 1) + fib(n - 2) }\n}\nprint(fib(3));\n', 'fib.cns')
  for (const word of ['step', 'step', 'step']) fib.say(word)
  assert.deepEqual(fib.say('locals'), ['n: i32 = 1'])
  const said: [string, string[]][] = [
    ['over', ['line 3 of fn fib: }']],
    ['locals', ['n: i32 = 1']],
    // fib(1) returns into fib(2), which calls fib(0): over runs fib(0) through and stands at fib(2)'s closing brace.
    ['over', ['line 3 of fn fib: }']],
    ['locals', ['n: i32 = 2']],
    ['calls', ['line 3 of fn fib: }', '  called from line 2 of fn fib: if n < 2 { n } else { fib(n - 1) + fib(n - 2) }', '  called from line 4 of <main>: print(fib(3));']],
    ['over', ['line 3 of fn fib: }']],
    ['locals', ['n: i32 = 3']],
    ['over', ['2', 'the run ended with status 0 after 53 steps']],
  ]
  for (const [word, answer] of said) assert.deepEqual(fib.say(word), answer, word)
  const SQUARE = 'fn square(n: i32) -> i32 {\n  n * n\n}\nprint(square(2) + square(3));\n'
  const sq = stepper(SQUARE, 'square.cns')
  assert.deepEqual(['step', 'over', 'over'].map((w) => sq.say(w)), [['line 2 of fn square: n * n'], ['line 3 of fn square: }'], ['13', 'the run ended with status 0 after 15 steps']])
  const marked = stepper(SQUARE, 'square.cns')
  assert.deepEqual(['mark square', 'go', 'over', 'over', 'locals'].map((w) => marked.say(w)), [['mark 1 on fn square, line 2: n * n'], ['mark 1: line 2 of fn square: n * n'], ['line 3 of fn square: }'], ['mark 1: line 2 of fn square: n * n'], ['n: i32 = 3']])
})

test('a for\'s variable holds its value from the loop\'s first compare: its bound reads the name outside the loop, and after a failure there locals and show read that one', () => {
  const inner = stepper('fn f(i: i32) {\n  for i in 1..10 / i {\n    print(i);\n  }\n}\nf(0);\n', 'bound.cns')
  assert.deepEqual(inner.say('go'), ['!bound.cns:2: division by zero', '!      for i in 1..10 / i {', '!  in fn f, called from bound.cns:6', 'the run failed after 7 steps: calls, locals and show say how it stood'])
  assert.deepEqual(inner.say('locals'), ['i: i32 = 0'])
  assert.deepEqual(inner.say('show i'), ['i: i32 = 0'])
  const top = stepper('let n = 0;\nfor n in 1..10 / n { }\n', 'top.cns')
  assert.deepEqual(top.say('go').at(-1), 'the run failed after 7 steps: calls, locals and show say how it stood')
  assert.deepEqual([top.say('locals'), top.say('show n')], [['no locals hold a value here'], ['n: i32 = 0']])
  // Before the failure too: in the bound's code the parameter, in the body the loop's own i.
  const five = stepper('fn f(i: i32) {\n  for i in 1..10 / i {\n    print(i);\n  }\n}\nf(5);\n', 'bound.cns')
  const said: [string, string[]][] = [
    ['mark f', ['mark 1 on fn f, line 2: for i in 1..10 / i {']],
    ['go', ['mark 1: line 2 of fn f: for i in 1..10 / i {']],
    ['order', ['part way through line 2 of fn f: for i in 1..10 / i {']],
    ['order', ['part way through line 2 of fn f: for i in 1..10 / i {']],
    ['here', ['part way through line 2 of fn f: for i in 1..10 / i {', 'next order: 0005  PUSH 10', 'steps so far: 4']],
    ['show i', ['i: i32 = 5']],
    ['mark 3', ['mark 2 on line 3: print(i);']],
    ['go', ['mark 2: line 3 of fn f: print(i);']],
    ['locals', ['i: i32 = 1']],
  ]
  for (const [word, answer] of said) assert.deepEqual(five.say(word), answer, word)
})

test('where no line is: a file with no statement (empty, only comments, only fns) stands at the end of <main>, and calls says so as here does', () => {
  for (const src of ['', 'fn f() {}\n', '// only a comment\n']) {
    const t = stepper(src, 'none.cns')
    assert.deepEqual(t.first, ['none.cns: stopped before its first order (words lists what you can type)', 'the end of <main>'], JSON.stringify(src))
    assert.deepEqual(t.say('here'), ['the end of <main>', 'next order: 0000  RET 0', 'steps so far: 0'], JSON.stringify(src))
    assert.deepEqual(t.say('calls'), ['the end of <main>'], JSON.stringify(src))
    assert.deepEqual(t.say('step'), ['the run ended with status 0 after 1 steps'], JSON.stringify(src))
  }
})

test('long names: a fn, a variable and a type are shown cut after SHOWN_TEXT characters in every answer that names them, and here cuts the order it names', () => {
  const F = 'f'.repeat(130)
  const G = 'g'.repeat(130)
  const H = 'h'.repeat(130)
  let deep = '0'
  for (let k = 0; k < 30; k++) deep = `[${deep}; 1]`
  const src = `fn ${F}(n: i32) -> i32 {\n  let ${H} = n;\n  ${H}\n}\nlet ${G} = ${deep};\nprint(${F}(1));\n`
  const t = stepper(src, 'names.cns')
  const cut = (text: string): string => `${text.slice(0, SHOWN_TEXT)}...`
  const fn = `fn ${cut(F)}`
  const line2 = cut(`let ${H} = n;`)
  let ty = 'i32'
  for (let k = 0; k < 30; k++) ty = `[${ty}; 1]`
  const said: [string, string[]][] = [
    [`mark ${F}`, [`mark 1 on ${fn}, line 2: ${line2}`]],
    [`mark ${F}`, [`${fn} has mark 1 already`]],
    ['marks', [`mark 1 on ${fn}, line 2: ${line2}`]],
    ['go', [`mark 1: line 2 of ${fn}: ${line2}`]],
    ['calls', [`line 2 of ${fn}: ${line2}`, `  called from line 6 of <main>: ${cut(`print(${F}(1));`)}`]],
    ['order', [`part way through line 2 of ${fn}: ${line2}`]],
    ['order', [`line 3 of ${fn}: ${cut(H)}`]],
    ['locals', ['n: i32 = 1', `${cut(H)}: i32 = 1`]],
    [`show ${H}`, [`${cut(H)}: i32 = 1`]],
    ['globals', [`${cut(G)}: ${cut(ty)} = ${'['.repeat(30)}0${']'.repeat(30)}`]],
    [`show ${G}[0]`, [`${cut(G)}[0]: ${cut(ty.slice(1, -4))} = ${'['.repeat(29)}0${']'.repeat(29)}`]],
    ['restart', ['the run starts again', `line 5 of <main>: ${cut(`let ${G} = ${deep};`)}`]],
    ['go 3', [`part way through line 6 of <main>: ${cut(`print(${F}(1));`)}`]],
    ['here', [`part way through line 6 of <main>: ${cut(`print(${F}(1));`)}`, `next order: ${cut(`0007  CALL ${F} 1`)}`, 'steps so far: 3']],
  ]
  for (const [word, answer] of said) assert.deepEqual(t.say(word), answer, word.slice(0, 20))
})

test('here before a print of thousands of values of a deep type answers one short line: the order is cut after SHOWN_TEXT characters, its type names worked out only that far', () => {
  let lit = '0'
  for (let k = 0; k < 200; k++) lit = `[${lit}; 1]`
  let src = `let x = ${lit};\nprint(`
  const n = Math.floor((31_990 - src.length) / 2)
  src += `${Array(n).fill('x').join(',')});\n`
  const t = stepper(src, 'big.cns')
  t.say('step')
  t.say(`go ${n}`)
  const here = t.say('here')
  assert.equal(here.length, 3)
  const m = /^next order: (\d+)  PRINT (\d+) (\[+)\.\.\.$/.exec(here[1]!)
  assert.ok(m !== null && Number(m[2]) === n && here[1]!.length === 'next order: '.length + SHOWN_TEXT + 3, here[1]!.slice(0, 200))
  assert.equal(here[2], `steps so far: ${n + 2}`)
})

test('reading a deep recursion costs what showing it does: calls reads only the calls it shows and counts the rest by the depth, a line\'s place is found by halves (as lineBefore finds it), and a source line is made once however many answers show it', () => {
  // A stack overflow leaves 1,025 calls open: the run gives as many as are asked for, and its depth counts them all.
  const run = debugRun('fn f(n: i32) -> i32 {\n  f(n + 1)\n}\nprint(f(0));\n')
  assert.equal(drained(run, 'go').kind, 'failed')
  assert.deepEqual([run.calls(SHOWN_NAMES).length, run.calls(1).length, run.depth + 1], [SHOWN_NAMES, 1, 1_025])
  // Through a fn of thousands of lines, calls and here after the failure answer as for a short one.
  const body = Array.from({ length: 3_000 }, () => 'x = 1;').join('\n')
  const deep = stepper(`fn r(n: i32) -> i32 {\nlet mut x = 0;\n${body}\nr(n + 1)\n}\nprint(r(0));\n`, 'deep.cns')
  assert.match(deep.say('go')[0]!, /^!deep\.cns:3003: stack overflow/)
  const calls = deep.say('calls')
  assert.deepEqual([calls.length, calls[1], calls[SHOWN_NAMES]], [SHOWN_NAMES + 1, '  called from line 3003 of fn r: r(n + 1)', `  ... and ${1_025 - SHOWN_NAMES} more`])
  assert.deepEqual(deep.say('here')[0], 'line 3003 of fn r: r(n + 1)')
  // The line of every pc of every function, found by halves, is the line lineBefore walks the table to.
  for (const [src] of CORPUS) {
    const code = debugRun(src).code
    for (const fn of code.fns) for (let pc = 0; pc <= fn.code.length; pc++) assert.equal(code.lineAt(fn, pc), lineBefore(fn, pc + 1), `${fn.name}@${pc}`)
  }
  // Sixty-four answers that show one line of thousands of blanks read that line once.
  const code = new Code(programParts(program(`${'\t'.repeat(30_000)}print(1);\n`))!)
  let reads = 0
  const lines = code.lines
  Object.defineProperty(code, 'lines', { value: new Proxy(lines, { get: (to, key, by) => { if (key === '0') reads++; return Reflect.get(to, key, by) } }) })
  for (let k = 0; k < SHOWN_NAMES; k++) assert.equal(code.text(1, true), 'print(1);')
  assert.equal(reads, 1)
})

test('a fn mark stops where a call enters the fn, once a call: never on a pass of a loop that opens its body, so out and over from there reach the caller; a mark on that loop\'s line still stops each pass; restart and unmark keep the marks and the code agreeing', () => {
  const WHILE = 'let mut k = 0;\nfn f() {\n  while k < 3 {\n    k += 1;\n  }\n}\nf();\nprint(k);\n'
  const entry = 'mark 1: line 3 of fn f: while k < 3 {'
  const ended = ['3', 'the run ended with status 0 after 38 steps']
  const once = stepper(WHILE)
  assert.deepEqual(['mark f', 'go', 'go'].map((w) => once.say(w)), [['mark 1 on fn f, line 3: while k < 3 {'], [entry], ended])
  const out = stepper(WHILE)
  assert.deepEqual(['mark f', 'go', 'out', 'step', 'step'].map((w) => out.say(w)), [['mark 1 on fn f, line 3: while k < 3 {'], [entry], ['line 8 of <main>: print(k);'], ended, ['the run has ended: restart runs it again']])
  // A fn that reads its whole input in a while: go stops once, at the call; out and over from <main> run it through.
  const DRAIN = 'fn drain() -> i32 {\n  while has_input() {\n    let b = read_byte();\n  }\n  7\n}\nprint(drain());\n'
  const input = new TextEncoder().encode('abcd')
  const drained = 'mark 1: line 2 of fn drain: while has_input() {'
  const d = stepper(DRAIN, 'drain.cns', { input })
  assert.deepEqual(['mark drain', 'go', 'out', 'go'].map((w) => d.say(w)), [['mark 1 on fn drain, line 2: while has_input() {'], [drained], ['part way through line 7 of <main>: print(drain());'], ['7', 'the run ended with status 0 after 27 steps']])
  const o = stepper(DRAIN, 'drain.cns', { input })
  assert.deepEqual(['mark drain', 'over', 'out', 'over'].map((w) => o.say(w)), [['mark 1 on fn drain, line 2: while has_input() {'], [drained], ['part way through line 7 of <main>: print(drain());'], ['7', 'the run ended with status 0 after 27 steps']])
  // A fn whose while calls the fn again: one stop for each of its four calls, none for its three passes back.
  const DOWN = 'let mut k = 0;\nfn down(n: i32) {\n  while k < n {\n    k += 1;\n    down(n - 1);\n  }\n}\ndown(3);\nprint(k);\n'
  const t = stepper(DOWN, 'down.cns')
  t.say('mark down')
  const called: string[] = []
  for (let k = 0; k < 10; k++) {
    const said = t.say('go')
    if (said.at(-1) !== 'mark 1: line 3 of fn down: while k < n {') break
    called.push(t.say('show n')[0]!)
  }
  assert.deepEqual(called, ['n: i32 = 3', 'n: i32 = 2', 'n: i32 = 1', 'n: i32 = 2'])
  assert.equal(t.s.status, 0)
  assert.equal(t.s.steps, plain(DOWN, [], '').steps)
  // A mark on the loop's line as well: the call's entry is the fn's mark, each pass back the line's.
  const both = stepper(WHILE)
  const pass = 'mark 1: line 3 of fn f: while k < 3 {'
  assert.deepEqual(['mark 3', 'mark f', 'go', 'go', 'go', 'go', 'go'].map((w) => both.say(w)), [['mark 1 on line 3: while k < 3 {'], ['mark 2 on fn f, line 3: while k < 3 {'], ['mark 2: line 3 of fn f: while k < 3 {'], [pass], [pass], [pass], ended])
  // The fn's mark is written over each call of it, and taken off, and written again in a restarted run, with the code
  // and the marks agreeing after each word.
  const s = startStepper(program(DOWN), { args: [], quantum: QUANTUM })
  s.start()
  const run = (): DebugRun => (s as unknown as { run: DebugRun }).run
  const breaks = (): number => run().ownCode().reduce((n, c) => n + c.filter((w) => w === BREAK).length, 0)
  for (const [word, count] of [['mark down', 2], ['go', 2], ['mark 3', 3], ['go', 3], ['unmark 1', 1], ['restart', 1], ['unmark all', 0], ['mark down', 2], ['restart', 2], ['go', 2]] as const) {
    let r = s.word(word)
    while (r.going) r = s.more()
    assert.ok(run().marksHold(), `${word}: the marks and the code agree`)
    assert.equal(breaks(), count, word)
  }
})

test('a query whose where holds an if over several lines: the query\'s line is come to once each time, never once a row, and the if\'s lines once a row', () => {
  const rows = 4
  const city: NoirTables = {
    crowd: { n: rows, x: Float32Array.from({ length: rows }, (_, k) => k), z: new Float32Array(rows) },
    cars: { n: 0, x: new Float32Array(0), z: new Float32Array(0), heading: new Float32Array(0), speed: new Float32Array(0), mode: new Int32Array(0) },
    kernel: { law1: 0, law2: 0, law3: 0, flips: 0, shielded: false },
    frame: { fps: 60, ms: 16, p95: 18 },
  }
  const said = (t: { say: (word: string) => string[] }, words: readonly string[]): string[][] => words.map((w) => t.say(w))
  // Rows 0 and 1 run the else block on line 3, rows 2 and 3 the then block on line 2; line 1 is not come to again.
  const QL = 'let n = query crowd where if x > 1.0 {\n  true\n} else { false };\nprint(n);\n'
  const otherwise = ['line 3 of <main>: } else { false };']
  const then = ['line 2 of <main>: true']
  for (const way of ['step', 'over']) {
    assert.deepEqual(said(stepper(QL, 'query.cns', { tables: city }), Array(6).fill(way)), [otherwise, otherwise, then, then, ['line 4 of <main>: print(n);'], ['2', 'the run ended with status 0 after 44 steps']], way)
  }
  assert.deepEqual(new Code(programParts(program(QL))!).placesOf(1), [{ fn: 0, pc: 0 }])
  assert.deepEqual(said(stepper(QL, 'query.cns', { tables: city }), ['mark 1', 'go']), [['mark 1 on line 1: let n = query crowd where if x > 1.0 {'], ['2', 'the run ended with status 0 after 44 steps']])
  // In a loop's body a mark on the query's line stops once a pass.
  const LOOPED = 'for i in 0..2 {\n  let n = query crowd where if x > 1.0 {\n    true\n  } else { false };\n  print(i, n);\n}\n'
  const pass = 'mark 1: line 2 of <main>: let n = query crowd where if x > 1.0 {'
  assert.deepEqual(said(stepper(LOOPED, 'query.cns', { tables: city }), ['mark 2', 'go', 'go', 'go']).slice(1), [[pass], ['0 2', pass], ['1 2', 'the run ended with status 0 after 115 steps']])
  // An else if on a line of its own: each row comes to the lines of the branch it runs, once each.
  const ELSEIF = 'let n = query crowd where if x > 2.0 {\n  true\n} else if x > 0.5 {\n  true\n} else { false };\nprint(n);\n'
  const steps = said(stepper(ELSEIF, 'query.cns', { tables: city }), Array(9).fill('step')).map((a) => a.at(-1)!.replace(/ of <main>: .*/, ''))
  assert.deepEqual(steps, ['line 3', 'line 5', 'line 3', 'line 4', 'line 3', 'line 4', 'line 2', 'line 6', 'the run ended with status 0 after 57 steps'])
  for (const src of [QL, LOOPED, ELSEIF]) {
    const code = new Code(programParts(program(src))!)
    for (let line = 1; line <= code.lines.length; line++) for (const a of code.placesOf(line)) assert.ok(code.stopsAt(a.fn, a.pc) && code.lineAt(code.fns[a.fn]!, a.pc) === line, `${src}: line ${line}`)
  }
})

test('a loop written inside a query\'s where, on the query\'s line with its body on the lines below, comes to that line on each of its passes, as it does outside a query: a for at its step after each pass, a loop at its jump back after each pass that runs to the end of its body', () => {
  const rows = 4
  const city: NoirTables = {
    crowd: { n: rows, x: Float32Array.from({ length: rows }, (_, k) => k), z: new Float32Array(rows) },
    cars: { n: 0, x: new Float32Array(0), z: new Float32Array(0), heading: new Float32Array(0), speed: new Float32Array(0), mode: new Int32Array(0) },
    kernel: { law1: 0, law2: 0, law3: 0, flips: 0, shielded: false },
    frame: { fps: 60, ms: 16, p95: 18 },
  }
  const said = (t: { say: (word: string) => string[] }, words: readonly string[]): string[][] => words.map((w) => t.say(w))
  // Rows 2 and 3 run the then block, whose for makes two passes; rows 0 and 1 the else block on line 3.
  const FOR = 'let n = query crowd where if x > 1.0 { let mut k = 0; for j in 0..2 {\n  k += j;\n} k > 0 } else { false };\nprint(n);\n'
  const stepped = 'mark 1: line 1 of <main>: let n = query crowd where if x > 1.0 { let mut k = 0; for j in 0..2 {'
  assert.deepEqual(said(stepper(FOR, 'query.cns', { tables: city }), ['mark 1', 'go', 'show j', 'go', 'show j', 'go', 'show j', 'go', 'show j', 'go']).slice(1), [
    [stepped], ['j: i32 = 0'], [stepped], ['j: i32 = 1'], [stepped], ['j: i32 = 0'], [stepped], ['j: i32 = 1'], ['2', 'the run ended with status 0 after 120 steps'],
  ])
  for (const way of ['step', 'over']) {
    const lines = said(stepper(FOR, 'query.cns', { tables: city }), Array(14).fill(way)).map((a) => a.at(-1)!.replace(/ of <main>: .*/, ''))
    assert.deepEqual(lines, ['line 3', 'line 3', 'line 2', 'line 1', 'line 2', 'line 1', 'line 3', 'line 2', 'line 1', 'line 2', 'line 1', 'line 3', 'line 4', 'the run ended with status 0 after 120 steps'], way)
  }
  // The same for outside a query comes to its line at its step after each pass too.
  const lines = said(stepper('let mut k = 0; for j in 0..2 {\n  k += j;\n}\nprint(k);\n'), Array(6).fill('step')).map((a) => a.at(-1)!.replace(/ of <main>: .*/, ''))
  assert.deepEqual(lines, ['line 2', 'line 1', 'line 2', 'line 1', 'line 4', 'the run ended with status 0 after 39 steps'])
  // A loop whose second pass breaks: one stop a row that runs it, at the jump back after the first pass.
  const LOOP = 'let n = query crowd where if x > 1.0 { let mut k = 0; loop {\n  k += 1;\n  if k > 1 { break; }\n} k > 0 } else { false };\nprint(n);\n'
  const back = 'mark 1: line 1 of <main>: let n = query crowd where if x > 1.0 { let mut k = 0; loop {'
  assert.deepEqual(said(stepper(LOOP, 'query.cns', { tables: city }), ['mark 1', 'go', 'show k', 'go', 'show k', 'go']).slice(1), [[back], ['k: i32 = 1'], [back], ['k: i32 = 1'], ['2', 'the run ended with status 0 after 88 steps']])
  // The query's own code after a block in its where is still no stop: rows 0 and 1 never come to line 1.
  for (const src of [FOR, LOOP]) {
    const code = new Code(programParts(program(src))!)
    for (let line = 1; line <= code.lines.length; line++) for (const a of code.placesOf(line)) assert.ok(code.stopsAt(a.fn, a.pc) && code.lineAt(code.fns[a.fn]!, a.pc) === line, `${src}: line ${line}`)
    assert.equal(code.placesOf(1).length, 2, src)
  }
})

test('a value many arrays deep costs what is shown of it: show, locals and globals read its type about once for each level shown, not once for each level below every level shown', () => {
  // A chain of 1,900 arrays of one over an i32, built so that each read of a level's element is counted.
  let reads = 0
  let ty: Ty = T.i32
  for (let k = 0; k < 1_900; k++) {
    const elem = ty
    const level = { kind: 'array', n: 1 }
    Object.defineProperty(level, 'elem', { enumerable: true, get: (): Ty => { reads++; return elem } })
    ty = level as Ty
  }
  const run = debugRun('let g = 7;\nprint(g);\n')
  assert.equal(run.value(ty, run.globals()[0]!.cell), null)
  assert.ok(reads <= SHOWN_VALUE + 8, `one value: ${reads} reads`)
  // Sixty-four of them, as locals shows them.
  const t = stepper('fn f() {\n  print(1);\n}\nf();\n')
  t.say('mark f')
  t.say('go')
  const inner = (t.s as unknown as { run: DebugRun }).run
  Object.defineProperty(inner, 'locals', { value: (): Named[] => Array.from({ length: SHOWN_NAMES }, (_, k) => ({ name: `x${k}`, ty, cell: 0 })) })
  reads = 0
  const said = t.say('locals')
  assert.equal(said.length, SHOWN_NAMES)
  assert.equal(said[0], `x0: ${'['.repeat(SHOWN_TEXT)}... is longer than ${SHOWN_VALUE} characters: show x0[i] shows one element`)
  assert.ok(reads <= SHOWN_NAMES * (SHOWN_VALUE + SHOWN_TEXT + 8), `locals: ${reads} reads`)
  // A program's own chain of lets, each one array deeper: its values are shown as print would show them.
  const names = Array.from({ length: 301 }, (_, k) => `q${k}`)
  const lets = names.slice(1).map((name, k) => `let ${name} = [${names[k]}];`).join('\n')
  const deep = stepper(`let q0 = 5;\n${lets}\nprint(q0);\n`, 'deep.cns')
  deep.say(`mark ${names.length + 1}`)
  deep.say('go')
  assert.deepEqual(deep.say('show q300'), [`q300: ${'['.repeat(SHOWN_TEXT)}... = ${'['.repeat(300)}5${']'.repeat(300)}`])
  assert.deepEqual(deep.say('show q300[0]'), [`q300[0]: ${'['.repeat(SHOWN_TEXT)}... = ${'['.repeat(299)}5${']'.repeat(299)}`])
  assert.deepEqual(deep.say('show q10'), [`q10: ${'['.repeat(10)}i32${'; 1]'.repeat(10)} = ${'['.repeat(10)}5${']'.repeat(10)}`])
})

test('show NAME[i][j]: an element of an element, as deep as the indexes go, so the answer to an element too long to show names a form show takes', () => {
  const GRID = 'let v = f32x4(1.5, 2.5, 3.5, 4.5);\nlet grid = [[v; 64]; 4];\nprint(grid[0][0]);\n'
  const t = stepper(GRID, 'grid.cns')
  t.say('step')
  t.say('step')
  const steps = t.s.steps
  const said: [string, string[]][] = [
    ['show grid', [`grid: [[f32x4; 64]; 4] is longer than ${SHOWN_VALUE} characters: show grid[i] shows one element`]],
    ['show grid[0]', [`grid[0]: [f32x4; 64] is longer than ${SHOWN_VALUE} characters: show grid[0][i] shows one element`]],
    ['show grid[0][1]', ['grid[0][1]: f32x4 = f32x4(1.5, 2.5, 3.5, 4.5)']],
    ['show grid[3][63][2]', ['grid[3][63][2]: f32 = 3.5']],
    ['show grid[0][64]', ['grid[0][64]: index 64 out of bounds (len 64)']],
    ['show grid[4][0]', ['grid[4]: index 4 out of bounds (len 4)']],
    ['show grid[0][1][4]', ['grid[0][1][4]: index 4 out of bounds (len 4)']],
    ['show grid[0][1][2][0]', ['grid[0][1][2][0]: f32 has no elements']],
    [`show grid[0][${'9'.repeat(60)}]`, [`grid[0][${'9'.repeat(40)}...]: index ${'9'.repeat(40)}... out of bounds (len 64)`]],
    ['show grid[0]1]', ['show takes a name, or a name and an index: show xs, show xs[2]']],
    ['show grid[0][]', ['show takes a name, or a name and an index: show xs, show xs[2]']],
  ]
  for (const [word, answer] of said) assert.deepEqual(t.say(word), answer, word.slice(0, 30))
  assert.equal(t.s.steps, steps, 'show ran nothing')
})

test('lines names at most SHOWN_NAMES marks on a line and counts the rest, as marks and unmark all do', () => {
  const count = SHOWN_NAMES + 6
  const clipped = (text: string): string => (text.length > SHOWN_TEXT ? `${text.slice(0, SHOWN_TEXT)}...` : text)
  const fns = Array.from({ length: count }, (_, k) => `fn g${k}() { print(${k}); }`).join(' ')
  const t = stepper(`${fns} g0();\n`, 'one.cns')
  for (let k = 0; k < count; k++) t.say(`mark g${k}`)
  const ids = Array.from({ length: SHOWN_NAMES }, (_, k) => `mark ${k + 1}`).join(', ')
  assert.deepEqual(t.say('lines'), [`    1  ${clipped(`${fns} g0();`)}  <- here, ${ids} and 6 more`])
  assert.deepEqual(t.say('unmark all'), [`marks ${Array.from({ length: SHOWN_NAMES }, (_, k) => k + 1).join(', ')} and 6 more taken off`])
  assert.deepEqual(t.say('lines'), [`    1  ${clipped(`${fns} g0();`)}  <- here`])
})

test('at a fn\'s closing brace the locals of its body still hold their values: locals and show read them there, not a global of the same name, and after a failure there too, while a block nested in the body has ended there and its locals with it', () => {
  /** The answers of `words` typed one after another. */
  const said = (t: { say: (word: string) => string[] }, words: readonly string[]): string[][] => words.map((w) => t.say(w))
  // A void fn's local shadows a global: at the brace, after the fn's last statement ran, the local is still the one.
  const ADD = 'let total = 100;\nfn add(n: i32) {\n  let mut total = 0;\n  total += n;\n}\nadd(5);\nprint(total);\n'
  assert.deepEqual(said(stepper(ADD), ['step', 'step', 'step', 'show total', 'step', 'show total', 'locals', 'step', 'show total', 'locals']), [
    ['line 6 of <main>: add(5);'], ['line 3 of fn add: let mut total = 0;'], ['line 4 of fn add: total += n;'], ['total: i32 = 0'],
    ['line 5 of fn add: }'], ['total: i32 = 5'], ['n: i32 = 5', 'total: i32 = 5'],
    ['line 7 of <main>: print(total);'], ['total: i32 = 100'], ['no locals hold a value here'],
  ])
  // A fn that ends with a value: its local is read at the brace, after the value was worked out.
  const G = 'fn g(n: i32) -> i32 {\n  let d = n * 2;\n  d + 1\n}\nprint(g(3));\n'
  assert.deepEqual(said(stepper(G), ['mark g', 'go', 'step', 'step', 'locals', 'show d']).slice(3), [['line 4 of fn g: }'], ['n: i32 = 3', 'd: i32 = 6'], ['d: i32 = 6']])
  // A local of an if's block, and one of a bare block that shadows the body's: gone at the brace, where the block has
  // ended (it holds a value in the frame still, and a path that skips the block never gave it one).
  const H = 'fn h(c: bool) {\n  let a = 1;\n  if c {\n    let x = 2;\n    print(a, x);\n  }\n}\nh(true);\n'
  assert.deepEqual(said(stepper(H), ['mark h', 'go', 'step', 'step', 'step', 'locals', 'step', 'locals', 'show x']).slice(5), [
    ['c: bool = true', 'a: i32 = 1', 'x: i32 = 2'], ['1 2', 'line 7 of fn h: }'], ['c: bool = true', 'a: i32 = 1'], ["no 'x' here: not a variable of the running fn, nor a global"],
  ])
  const K = 'fn k() {\n  let x = 1;\n  {\n    let x = 2;\n    print(x);\n  }\n}\nk();\n'
  assert.deepEqual(said(stepper(K), ['mark k', 'go', 'step', 'step', 'locals', 'step', 'locals', 'show x']).slice(4), [['x: i32 = 2'], ['2', 'line 7 of fn k: }'], ['x: i32 = 1'], ['x: i32 = 1']])
  // A run whose step budget runs out on the closing brace's RET failed at that order, where the body's own locals
  // held their values and the nested block's did not: the variables of the failing order, as after any failure.
  assert.deepEqual(said(stepper(ADD, 'test.cns', { limits: { steps: 10 } }), ['go', 'here', 'locals', 'show total']), [
    ['!test.cns:5: step budget exhausted (10)', '!    }', '!  in fn add, called from test.cns:6', 'the run failed after 10 steps: calls, locals and show say how it stood'],
    ['line 5 of fn add: }', 'the run failed here after 10 steps: step budget exhausted (10)'], ['n: i32 = 5', 'total: i32 = 5'], ['total: i32 = 5'],
  ])
  assert.deepEqual(said(stepper(H, 'test.cns', { limits: { steps: 11 } }), ['go', 'here', 'locals', 'show x']).slice(1), [
    ['line 7 of fn h: }', 'the run failed here after 11 steps: step budget exhausted (11)'], ['c: bool = true', 'a: i32 = 1'], ["no 'x' here: not a variable of the running fn, nor a global"],
  ])
  // The table says which locals are the body's own: the parameters and the locals of nested blocks are not.
  const rows = (src: string): unknown[] => new Code(programParts(program(src))!).fns.flatMap((fn) => (fn.locals ?? []).map((l) => `${fn.name}.${l.name}:${l.from}-${l.to}${l.body ? ' body' : ''}`))
  const fnH = new Code(programParts(program(H))!).fns[0]!
  assert.deepEqual(rows(H), [`h.c:0-${fnH.code.length}`, `h.a:5-${fnH.code.length - 2} body`, `h.x:15-${fnH.code.length - 2}`])
})

test('where two blocks end on one line (`} }`), the outer statement\'s jump only leaves the line, as the inner one\'s does: a break that lands on it does not stop there, and an outer while\'s compare is where a mark on its line stops each time it runs; after an inner for as well, whose step code starts that stretch, and an outer for\'s step is where the run comes to the line after each pass', () => {
  /** The answers of `words` typed one after another. */
  const said = (t: { say: (word: string) => string[] }, words: readonly string[]): string[][] => words.map((w) => t.say(w))
  // A while in an if's then block, both opened on line 2: the break lands on the if's jump past its else, which goes on
  // to line 7.
  const IF = 'let mut k = 0;\nif k == 0 { while true {\n  if k > 1 { break; } k += 1;\n} } else {\n  print(0);\n}\nprint(k);\n'
  const compare = 'part way through line 2 of <main>: if k == 0 { while true {'
  const body = 'line 3 of <main>: if k > 1 { break; } k += 1;'
  assert.deepEqual(said(stepper(IF), Array(9).fill('step')), [['line 2 of <main>: if k == 0 { while true {'], [compare], [body], [compare], [body], [compare], [body], ['line 7 of <main>: print(k);'], ['2', 'the run ended with status 0 after 39 steps']])
  // A while in a while, both opened on line 3: the break lands on the outer while's jump back, which goes on to its
  // compare, the start of line 3: one stop, not two.
  const WHILE = 'let mut a = 0;\nlet mut b = 0;\nwhile a < 2 { a += 1; while b < 9 {\n  if b > 1 { break; } b += 1;\n} }\nprint(a, b);\n'
  const outer = 'line 3 of <main>: while a < 2 { a += 1; while b < 9 {'
  const inner = 'part way through line 3 of <main>: while a < 2 { a += 1; while b < 9 {'
  const line4 = 'line 4 of <main>: if b > 1 { break; } b += 1;'
  assert.deepEqual(said(stepper(WHILE), Array(14).fill('step')), [
    ['line 2 of <main>: let mut b = 0;'], [outer], [inner], [line4], [inner], [line4], [inner], [line4], [outer], [inner], [line4], [outer], ['line 6 of <main>: print(a, b);'], ['2 2', 'the run ended with status 0 after 74 steps'],
  ])
  // An outer while whose compare is part way through line 1: a mark there stops at it each time it runs (a = 0, 1, 2),
  // and at the inner while's compare each time that runs.
  const LINE = 'let mut a = 0; while a < 2 { a += 1; let mut b = 0; while b < 2 {\n  b += 1;\n} }\nprint(a);\n'
  const t = stepper(LINE)
  t.say('mark 1')
  const stops: string[] = []
  for (let k = 0; k < 12; k++) {
    const g = t.say('go')
    if (!g.at(-1)!.startsWith('mark 1: part way through line 1 of <main>: ')) {
      stops.push(g.join(' / '))
      break
    }
    stops.push(`${t.s.steps} ${t.say('here')[1]!.slice('next order: '.length)} ${t.say('show a')[0]} ${t.say('show b')[0]!.replace(/ here: .*/, '')}`)
  }
  const at = (steps: number, order: string, a: number, b: number | null): string => `${steps} ${order} a: i32 = ${a} ${b === null ? "no 'b'" : `b: i32 = ${b}`}`
  const outerCompare = '0005  LOAD_GLOBAL 0 1'
  const innerCompare = '0029  LOAD_LOCAL 0 1'
  assert.deepEqual(stops, [
    at(2, outerCompare, 0, null), at(12, innerCompare, 1, 0), at(21, innerCompare, 1, 1), at(30, innerCompare, 1, 2),
    at(35, outerCompare, 1, null), at(45, innerCompare, 2, 0), at(54, innerCompare, 2, 1), at(63, innerCompare, 2, 2),
    at(68, outerCompare, 2, null), '2 / the run ended with status 0 after 75 steps',
  ])
  // After an inner for, whose step code starts the stretch under the line again (sixth review): the outer statement's
  // code after the inner for's jump back is entered only by a jump, and is taken as a stretch of its own. A mark on a
  // line that holds both loops stops at each one's place: the inner for's step after each of its passes, and an outer
  // for's step after each of its own (i = 3 too, whose inner loop never runs), as with one statement a line.
  /** Each stop of go after go with a mark on `line`: the steps, the order it stands before and `show NAME`; then the end. */
  const marked = (src: string, line: number, name: string): string[] => {
    const m = stepper(src)
    m.say(`mark ${line}`)
    const seen: string[] = []
    for (let k = 0; k < 40; k++) {
      const g = m.say('go')
      if (!g.at(-1)!.startsWith('mark 1: ')) {
        seen.push(g.join(' / '))
        break
      }
      seen.push(`${m.s.steps} ${m.say('here')[1]!.slice('next order: '.length)} ${m.say(`show ${name}`)[0]!.replace(/ here: .*/, '')}`)
    }
    return seen
  }
  const FOR = 'let mut pairs = 0;\nfor i in 0..4 { for j in i + 1..4 {\n  pairs += 1;\n} }\nprint(pairs);\n'
  const innerStep = '0060  LOAD_LOCAL 2 1'
  const outerStep = '0072  LOAD_LOCAL 0 1'
  const pass = (steps: number, order: string, i: number): string => `${steps} ${order} i: i32 = ${i}`
  assert.deepEqual(marked(FOR, 2, 'i'), [
    "2 0005  PUSH 0 no 'i'", pass(24, innerStep, 0), pass(37, innerStep, 0), pass(50, innerStep, 0), pass(59, outerStep, 0),
    pass(82, innerStep, 1), pass(95, innerStep, 1), pass(104, outerStep, 1), pass(127, innerStep, 2), pass(136, outerStep, 2),
    pass(155, outerStep, 3), '6 / the run ended with status 0 after 167 steps',
  ])
  // An outer while whose compare is part way through line 1, around an inner for: its jump back only leaves the line, and
  // a mark there stops at the compare each time it runs (n = 0, 1, 2, 3), and at the inner for's step after its pass.
  const WHILE_FOR = 'let mut n = 0; while n < 3 { n += 1; for i in 0..n % 2 {\n  print(i);\n} }\nprint(n);\n'
  const whileCompare = '0005  LOAD_GLOBAL 0 1'
  assert.deepEqual(marked(WHILE_FOR, 1, 'n'), [
    `2 ${whileCompare} n: i32 = 0`, '22 0055  LOAD_LOCAL 0 1 n: i32 = 1', `32 ${whileCompare} n: i32 = 1`, `51 ${whileCompare} n: i32 = 2`,
    '71 0055  LOAD_LOCAL 0 1 n: i32 = 3', `81 ${whileCompare} n: i32 = 3`, '3 / the run ended with status 0 after 88 steps',
  ])
  // A for in an if's then block, both opened on line 2: the break lands on the if's jump past its else, which only
  // leaves the line, so step goes from the break's line to line 8, as with the while above.
  const IF_FOR = 'let n = 3;\nif n > 0 { for i in 0..n {\n  if i == 1 { break; }\n  print(i);\n} } else {\n  print(-1);\n}\nprint(n);\n'
  const head = 'line 2 of <main>: if n > 0 { for i in 0..n {'
  const brk = 'line 3 of <main>: if i == 1 { break; }'
  assert.deepEqual(said(stepper(IF_FOR), Array(7).fill('step')), [[head], [brk], ['line 4 of <main>: print(i);'], ['0', head], [brk], ['line 8 of <main>: print(n);'], ['3', 'the run ended with status 0 after 38 steps']])
  for (const src of [FOR, WHILE_FOR, IF_FOR]) {
    const code = debugRun(src).code
    for (let line = 1; line <= code.lines.length; line++) {
      const places = code.placesOf(line)
      assert.equal(places.length > 0, code.nextWithCode(line - 1) === line, `${src}: line ${line}`)
      for (const a of places) assert.ok(code.stopsAt(a.fn, a.pc) && code.lineAt(code.fns[a.fn]!, a.pc) === line, `${src}: line ${line}`)
    }
  }
  // Each place a mark by line is written is where the run comes to that line, and every line with code has one.
  for (const src of [IF, WHILE, LINE]) {
    const code = debugRun(src).code
    for (let line = 1; line <= code.lines.length; line++) {
      const places = code.placesOf(line)
      assert.equal(places.length > 0, code.nextWithCode(line - 1) === line, `${src}: line ${line}`)
      for (const a of places) assert.ok(code.stopsAt(a.fn, a.pc) && code.lineAt(code.fns[a.fn]!, a.pc) === line, `${src}: line ${line}`)
    }
  }
})

test('an if used as a value, its then block on the statement\'s line and its else block on later lines: the rest of the statement comes under that line again, so the else path comes back to the line there, and the then path, which never left it, comes to it a second time (documented, as the if\'s block that ends part way through a line is)', () => {
  /** The answers of `words` typed one after another. */
  const said = (t: { say: (word: string) => string[] }, words: readonly string[]): string[][] => words.map((w) => t.say(w))
  const LABEL = 'let n = arg_count();\nlet label = if n == 0 { 1 } else {\n  0\n};\nprint(label);\n'
  const line2 = 'line 2 of <main>: let label = if n == 0 { 1 } else {'
  const store = [line2, 'next order: 0019  STORE_GLOBAL 1 1']
  assert.deepEqual(said(stepper(LABEL), ['step', 'step', 'here', 'step', 'step']), [[line2], [line2], [...store, 'steps so far: 8'], ['line 5 of <main>: print(label);'], ['1', 'the run ended with status 0 after 12 steps']])
  assert.deepEqual(said(stepper(LABEL, 'test.cns', { args: ['1'] }), ['step', 'step', 'step', 'here', 'step', 'step']), [[line2], ['line 3 of <main>: 0'], [line2], [...store, 'steps so far: 7'], ['line 5 of <main>: print(label);'], ['0', 'the run ended with status 0 after 11 steps']])
  assert.deepEqual(said(stepper(LABEL), ['mark 2', 'go', 'go', 'go']).slice(1), [[`mark 1: ${line2}`], [`mark 1: ${line2}`], ['1', 'the run ended with status 0 after 12 steps']])
  assert.deepEqual(said(stepper(LABEL, 'test.cns', { args: ['1'] }), ['mark 2', 'go', 'go', 'go']).slice(1), [[`mark 1: ${line2}`], [`mark 1: ${line2}`], ['0', 'the run ended with status 0 after 11 steps']])
})

test('a mark on a loop { line whose body is on the lines below stops at the loop\'s jump back after each pass that runs to the end of its body, so never before the first pass (one on a loop written on one line does), and words mark says so; a statement before the loop on its line changes none of that', () => {
  /** The answers of `words` typed one after another. */
  const said = (t: { say: (word: string) => string[] }, words: readonly string[]): string[][] => words.map((w) => t.say(w))
  const LOOP = 'let mut k = 0;\nloop {\n  k += 1;\n  if k > 2 { break; }\n}\nprint(k);\n'
  const back = 'mark 1: line 2 of <main>: loop {'
  assert.deepEqual(said(stepper(LOOP), ['mark 2', 'go', 'show k', 'go', 'show k', 'go']), [['mark 1 on line 2: loop {'], [back], ['k: i32 = 1'], [back], ['k: i32 = 2'], ['3', 'the run ended with status 0 after 32 steps']])
  // A loop that leaves in its first pass never runs its jump back: the mark is taken, and never stops the run.
  assert.deepEqual(said(stepper('let mut k = 0;\nloop {\n  k += 1;\n  break;\n}\nprint(k);\n'), ['mark 2', 'go']), [['mark 1 on line 2: loop {'], ['1', 'the run ended with status 0 after 10 steps']])
  // Written on one line, the loop's line is its body's: a mark there stops before each pass.
  const ONE = 'mark 1: line 2 of <main>: loop { k += 1; if k > 2 { break; } }'
  assert.deepEqual(said(stepper('let mut k = 0;\nloop { k += 1; if k > 2 { break; } }\nprint(k);\n'), ['mark 2', 'go', 'show k', 'go', 'show k', 'go', 'show k', 'go']).slice(1), [[ONE], ['k: i32 = 0'], [ONE], ['k: i32 = 1'], [ONE], ['k: i32 = 2'], ['3', 'the run ended with status 0 after 32 steps']])
  assert.deepEqual(stepper(LOOP).say('words mark').slice(3), ['On a loop { line with its body on the lines below, a mark stops at the', "loop's jump back, after a pass that runs to the end of its body: never", 'before the first pass, nor after one that ends in continue or break.'])
  // A statement before the loop on its line (sixth review): the loop's jump back to its body's first line is still where
  // the run comes to that line, after each pass that runs to the end of the body, as with `loop {` on a line of its own;
  // the mark stops at the statement once, before the loop.
  const BEFORE = 'let mut tries = 0; loop {\n  tries += 1;\n  if tries > 3 { break; }\n}\nprint(tries);\n'
  const shared = 'line 1 of <main>: let mut tries = 0; loop {'
  assert.deepEqual(said(stepper(BEFORE), ['mark 1', 'go', 'show tries', 'here', 'go', 'show tries', 'go', 'show tries', 'go']), [
    [`mark 1 on ${shared.replace(' of <main>', '')}`], [`mark 1: ${shared}`], ['tries: i32 = 1'], [shared, 'next order: 0026  JMP 0005', 'steps so far: 10'],
    [`mark 1: ${shared}`], ['tries: i32 = 2'], [`mark 1: ${shared}`], ['tries: i32 = 3'], ['4', 'the run ended with status 0 after 41 steps'],
  ])
  const body = ['line 2 of <main>: tries += 1;', 'line 3 of <main>: if tries > 3 { break; }']
  assert.deepEqual(said(stepper(BEFORE), Array(13).fill('step')).flat(), [...body, shared, ...body, shared, ...body, shared, ...body, 'line 5 of <main>: print(tries);', '4', 'the run ended with status 0 after 41 steps'])
})

test('inside a query\'s where, show NAME of a column of its table shows the column at the row the where reads, as the where reads the name there: over a global or a local of the same name begun before the query, not over a local declared inside it, and after a failure in the where too', () => {
  const city: NoirTables = {
    crowd: { n: 3, x: Float32Array.of(1.5, -2, 4), z: Float32Array.of(0, 0.5, 0) },
    cars: { n: 2, x: Float32Array.of(7, 8), z: new Float32Array(2), heading: new Float32Array(2), speed: new Float32Array(2), mode: Int32Array.of(5, 6) },
    kernel: { law1: 0, law2: 0, law3: 0, flips: 0, shielded: false },
    frame: { fps: 60, ms: 16, p95: 18 },
  }
  /** The answers of `words` typed one after another. */
  const said = (t: { say: (word: string) => string[] }, words: readonly string[]): string[][] => words.map((w) => t.say(w))
  // A global x, and the crowd's column x in the where: rows 0 and 2 run the then block, row 1 the else block.
  const GLOBAL = 'let x = 99.0;\nlet n = query crowd where if x > 1.0 {\n  true\n} else {\n  false\n};\nprint(n);\n'
  assert.deepEqual(said(stepper(GLOBAL, 'query.cns', { tables: city }), ['show x', 'step', 'step', 'show x', 'show z', 'show x[0]', 'step', 'show x', 'show z', 'step', 'show x', 'step', 'show x']), [
    ['x: f32 = 0'], ['line 2 of <main>: let n = query crowd where if x > 1.0 {'], ['line 3 of <main>: true'], ['x: f32 = 1.5'], ['z: f32 = 0'], ['x[0]: f32 has no elements'],
    ['line 5 of <main>: false'], ['x: f32 = -2'], ['z: f32 = 0.5'], ['line 3 of <main>: true'], ['x: f32 = 4'], ['line 7 of <main>: print(n);'], ['x: f32 = 99'],
  ])
  // In a fn: the column over the fn's own x, and a local x declared inside the where over the column.
  const LOCAL = 'fn f() -> i32 {\n  let x = 7.0;\n  query crowd where if x > 1.0 {\n    let x = 5.0;\n    x > 2.0\n  } else {\n    false\n  }\n}\nprint(f());\n'
  assert.deepEqual(said(stepper(LOCAL, 'query.cns', { tables: city }), ['mark f', 'go', 'step', 'show x', 'step', 'show x', 'step', 'show x', 'step', 'show x']).slice(3), [
    ['x: f32 = 7'], ['line 4 of fn f: let x = 5.0;'], ['x: f32 = 1.5'], ['line 5 of fn f: x > 2.0'], ['x: f32 = 5'], ['line 7 of fn f: false'], ['x: f32 = -2'],
  ])
  // A query inside a where: the inner query's columns over the outer's, and only inside the inner where.
  const NESTED = 'let n = query crowd where if (query cars where if x > 7.5 {\n  true\n} else { false }) > 0 {\n  x > 0.0\n} else { false };\nprint(n);\n'
  assert.deepEqual(said(stepper(NESTED, 'query.cns', { tables: city }), ['step', 'step', 'show x', 'show mode', 'step', 'show x', 'show mode']).slice(1), [
    ['line 2 of <main>: true'], ['x: f32 = 8'], ['mode: i32 = 6'], ['line 4 of <main>: x > 0.0'], ['x: f32 = 1.5'], ["no 'mode' here: not a variable of the running fn, nor a global"],
  ])
  // After a failure in the where, the row it failed on.
  const FAIL = 'let zero = 0;\nlet n = query crowd where if x > 1.0 {\n  10 / zero > 0\n} else {\n  false\n};\nprint(n);\n'
  assert.deepEqual(said(stepper(FAIL, 'query.cns', { tables: city }), ['go', 'show x']), [['!query.cns:3: division by zero', '!      10 / zero > 0', 'the run failed after 14 steps: calls, locals and show say how it stood'], ['x: f32 = 1.5']])
})

test('here before a print of one type thousands of arrays deep answers one short line, and the session goes on: the type is named only as far as SHOWN_TEXT characters show it, never in full', () => {
  // A type far deeper than the host's stack could name one call a level, each level counting the reads of its element.
  let reads = 0
  let ty: Ty = T.i32
  for (let k = 0; k < 100_000; k++) {
    const elem = ty
    const level = { kind: 'array', n: 1 }
    Object.defineProperty(level, 'elem', { enumerable: true, get: (): Ty => { reads++; return elem } })
    ty = level as Ty
  }
  // A program whose print names that type: its parts as compileProgram made them, its types made that deep.
  const real = program('let a = [7];\nprint(a);\n', 'deep.cns')
  const parts = programParts(real)!
  const main = Object.freeze({ ...parts.compiled.main, types: Object.freeze(parts.compiled.main.types.map(() => ty)) })
  const deep = Object.assign(Object.create(Object.getPrototypeOf(real) as object) as NoirProgram, { compiled: { ...parts.compiled, main }, name: parts.name, source: parts.source, usesTables: false })
  assert.equal(programParts(deep)!.compiled.main, main)
  const s = startStepper(deep, { args: [], quantum: QUANTUM })
  const words = (w: string): string[] => {
    let r = s.word(w)
    const out = shown(r.out)
    while (r.going) out.push(...shown((r = s.more()).out))
    return out
  }
  s.start()
  assert.deepEqual(['mark 2', 'go', 'order'].map(words), [['1:mark 1 on line 2: print(a);'], ['1:mark 1: line 2 of <main>: print(a);'], ['1:part way through line 2 of <main>: print(a);']])
  reads = 0
  const order = '0008  PRINT 1 '
  assert.deepEqual(words('here'), ['1:part way through line 2 of <main>: print(a);', `1:next order: ${order}${'['.repeat(SHOWN_TEXT - order.length)}...`, '1:steps so far: 3'])
  assert.ok(reads <= SHOWN_TEXT + 8, `${reads} reads`)
  assert.deepEqual(words('calls'), ['1:line 2 of <main>: print(a);'])
  assert.equal(s.status, 0)
})

test('never throws: a program whose code was broken answers NAME: internal error: MESSAGE on fd 2 and the session is over with status 2; so do an object compileProgram did not make, a revoked proxy, options that throw, and a throw whose words cannot be read', () => {
  const p = program(SQUARES, 'squares.cns')
  const s = startStepper(p, { args: [], quantum: QUANTUM })
  s.start()
  // Break the run's code under it: what was a mark's order becomes a word no order has.
  const run = (s as unknown as { run: DebugRun }).run
  ;(run.ownCode()[1] as Int32Array)[0] = 126 + 2
  const r = s.word('go')
  assert.deepEqual(shown(r.out), ['2:squares.cns:4: internal error: bad opcode 128', '2:    let mut total = 0;', '1:the run failed after 1 steps: calls, locals and show say how it stood'])
  assert.equal(s.status, 1)
  const broken = startStepper(p, { args: [], quantum: QUANTUM })
  ;(broken as unknown as { code: { lines: unknown } }).code.lines = null
  const b = broken.word('lines')
  assert.deepEqual(shown(b.out).map((l) => l.replace(/: internal error: .*/, ': internal error: ...')), ['2:squares.cns: internal error: ...'])
  assert.equal(b.done, true)
  assert.equal(broken.status, 2)
  assert.equal(broken.word('go').done, true)
  const none = startStepper({} as NoirProgram, { args: [], quantum: QUANTUM })
  assert.deepEqual(shown(none.start().out), ['2:cnsdebug: internal error: not a program compileProgram made'])
  assert.equal(none.status, 2)
  assert.equal(none.word('go').done, true)
  // What is handed in may throw when it is only looked at: a revoked proxy, options whose quantum throws, and a throw
  // whose words cannot be read.
  const { proxy, revoke } = Proxy.revocable({}, {})
  revoke()
  const revoked = startStepper(proxy as NoirProgram, { args: [], quantum: QUANTUM })
  assert.deepEqual(shown(revoked.start().out).map((l) => l.replace(/: internal error: .*/, ': internal error: ...')), ['2:cnsdebug: internal error: ...'])
  assert.equal(revoked.status, 2)
  const throwing = startStepper(p, { args: [], get quantum(): number { throw new Error('no quantum') } })
  assert.deepEqual(shown(throwing.start().out), ['2:squares.cns: internal error: no quantum'])
  const unshowable = startStepper(p, { args: [], get quantum(): number { throw { toString: (): string => { throw new Error('no words') } } } })
  assert.deepEqual(shown(unshowable.start().out), ['2:squares.cns: internal error: an error that cannot be shown'])
})
