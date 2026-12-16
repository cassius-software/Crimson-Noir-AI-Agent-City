// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It pins cnsdebug's words over a program (stepper.ts) and the run under them (debug.ts),
 * with no operating layer: every answer to the letter, over the programs of the language's page; that marks change
 * nothing (a mark on every line with code, and go after go, give the output, the steps and the outcome of a plain run,
 * over a corpus of programs); that order, step and over repeated, and out begun inside a call, stop where a plain run
 * stands after as many steps, step only where a line's stretch starts, over never deeper than it began and out only
 * shallower; that no BREAK is left where no mark is, after unmark, unmark all and restart, and the program's own code
 * is never written; the bounds of a turn (QUANTUM steps for go and an eighth of that for the others, TURN_OUT
 * characters, bytes in one piece, STEP_MAX for step, over and out, a quantum made sane); a run read after its failure
 * (walls.cns: `i: i32 = 3`; a block's own variables when its last order failed; nothing after a setup that failed); the
 * input, the statuses, the locals table's scopes, values cut at SHOWN_VALUE, long lists and long echoes cut, and an
 * internal error that answers `NAME: internal error: MESSAGE` instead of throwing.
 * The fuzz suite (fuzz.test.ts) holds the same marks and ways over hundreds of seeded programs.
 * What breaks if it is removed? A word could answer something else, a mark could cost a step or be left behind in the
 * code, a turn could hold the page, and nothing would show it before a person stepping through a program did.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Stopped, Way } from './debug.ts'
import { Code, DebugRun, QUANTUM_MAX, SHOWN_NAMES, SHOWN_VALUE, STEP_MAX, saneQuantum } from './debug.ts'
import type { NoirOut, NoirProgram, NoirStop, NoirTables } from './index.ts'
import { compileProgram, startStepper } from './index.ts'
import type { NoirDebugStart, NoirStepper } from './stepper.ts'
import { programParts, runInput } from './program.ts'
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

test('way after way: order, step and over repeated reach the end with the plain run\'s output, steps and outcome; out, begun inside a call, stops shallower; every stop stands where the plain run stands after as many steps, step\'s and over\'s where a stretch starts', () => {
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
        if (way === 'step') assert.ok(run.code.startsStretch(w.at.fn, w.at.pc), `${src}: step stopped inside a stretch`)
        if (way === 'over') assert.ok(run.depth <= depth && run.code.startsStretch(w.at.fn, w.at.pc), `${src}: over`)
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
  // Steps: a loop on one line, so step and over never arrive.
  for (const word of ['step', 'over', 'go 300000']) {
    const s = startStepper(program(loop), { args: [], quantum: QUANTUM })
    s.start()
    const per = word === 'go 300000' ? QUANTUM : QUANTUM / 8
    const { turns, most, outs } = turnsOf(s, word)
    assert.equal(most, per, `${word}: the most steps in a turn`)
    const limit = word === 'go 300000' ? 300_000 : STEP_MAX
    assert.equal(turns, Math.ceil(limit / per), word)
    assert.deepEqual(outs[outs.length - 1]!.map((o) => ('text' in o ? o.text : '')), [word === 'go 300000' ? `part way through line 1 of <main>: ${loop}` : `still on line 1 of <main> after ${STEP_MAX} steps: ${loop}`])
  }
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
    const s = startStepper(program(loop), { args: [], quantum: quantum as number })
    s.start()
    const limit = per < 16 ? 200 : 300_000
    const { turns, most } = turnsOf(s, `go ${limit}`)
    assert.deepEqual({ turns, most }, { turns: Math.ceil(limit / per), most: Math.min(per, limit) }, `quantum ${String(quantum)}`)
    // step's first ten turns: an eighth of the quantum each, at least 1 (the word is left going).
    let before = s.steps
    let r = s.word('step')
    for (let k = 0; k < 10 && r.going; k++) {
      assert.equal(s.steps - before, Math.max(1, per >> 3), `quantum ${String(quantum)}: step`)
      before = s.steps
      r = s.more()
    }
  }
})

test('input: the whole of it is given before the first order, and the status is the program\'s once it ended, 1 once it failed, 0 before', () => {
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
