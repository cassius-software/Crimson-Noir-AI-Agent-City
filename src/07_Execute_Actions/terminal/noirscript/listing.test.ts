// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It pins the listing of a Crimson Noir Script program kept in a file (program.ts `listing`,
 * disasm.ts `annotate`), which /bin/cnslist prints: each function under its header, one order a line, a note
 * `; L  source` before each stretch of code its line table gives a line, an empty line between two functions; the
 * plain listing, which is `noir asm`'s for the same source; how a note shows its source line (the ends trimmed, a tab
 * as a space, cut after 120 code points); the file's own orders by name; a listing that never throws and never
 * changes a run; and the two shapes that once made a listing slow: many functions on one long line, and one print of a
 * deep type thousands of times.
 * What breaks if it is removed? cnslist could show an order under the wrong line, drift from `noir asm`, or stop with a
 * throw on a file it cannot list, and no test would say so.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { NoirListing, NoirProgram } from './index.ts'
import { MAX_SOURCE, NoirSession, compileProgram } from './index.ts'

const NAME = 'test.cns'
const SQUARES = 'fn square(n: i32) -> i32 {\n  n * n\n}\nlet mut total = 0;\nfor i in 1..4 {\n  print(i, square(i));\n  total += square(i);\n}\nprint(total);\n'
const WALLS = 'fn third(xs: [i32; 3], i: i32) -> i32 {\n  // the element at i\n  xs[i]\n}\nlet xs = [10, 20, 30];\nprint(third(xs, 2));\nprint(third(xs, 3));\n'
const SUM = '#!/bin/cns\n// sum: adds its arguments, or the numbers on its input\nlet mut total = 0;\nif arg_count() > 0 {\n  for i in 0..arg_count() { total += arg_i32(i); }\n} else {\n  while has_input() { total += read_i32(); }\n}\nprint(total);\nif total > 100 { exit(3); }\n'

function program(src: string): NoirProgram {
  const c = compileProgram(src, NAME)
  if (!c.ok) return assert.fail(`${JSON.stringify(src)} did not compile: ${c.shown.join(' / ')}`)
  return c.program
}
/** The lines of a listing that worked. */
function lines(l: NoirListing): readonly string[] {
  if (!l.ok) return assert.fail(l.shown.join(' / '))
  return l.lines
}
const listed = (src: string, plain = false): readonly string[] => lines(program(src).listing(plain))

test('annotated: each function under its header, a note before each stretch of code of a line, the loop\'s line again after its body, the closing brace\'s before a RET, an empty line between functions', () => {
  assert.deepEqual(listed(SQUARES), [
    'fn square(i32) -> i32  frame 1 stack 2',
    '; 2  n * n',
    '0000  LOAD_LOCAL 0 1',
    '0003  LOAD_LOCAL 0 1',
    '0006  MUL_I32',
    '; 3  }',
    '0008  RET 1',
    '',
    'fn <main>() -> void  frame 2 stack 2',
    '; 4  let mut total = 0;',
    '0000  PUSH 0',
    '0002  STORE_GLOBAL 0 1',
    '; 5  for i in 1..4 {',
    '0005  PUSH 1',
    '0007  STORE_LOCAL 0 1',
    '0010  PUSH 4',
    '0012  STORE_LOCAL 1 1',
    '0015  LOAD_LOCAL 0 1',
    '0018  LOAD_LOCAL 1 1',
    '0021  LT_I32',
    '0023  JMP_IF_NOT 0062',
    '; 6  print(i, square(i));',
    '0025  LOAD_LOCAL 0 1',
    '0028  LOAD_LOCAL 0 1',
    '0031  CALL square 1',
    '0033  PRINT 2 i32 i32',
    '; 7  total += square(i);',
    '0037  LOAD_GLOBAL 0 1',
    '0040  LOAD_LOCAL 0 1',
    '0043  CALL square 1',
    '0045  ADD_I32',
    '0047  STORE_GLOBAL 0 1',
    '; 5  for i in 1..4 {',
    '0050  LOAD_LOCAL 0 1',
    '0053  PUSH 1',
    '0055  ADD_I32',
    '0057  STORE_LOCAL 0 1',
    '0060  JMP 0015',
    '; 9  print(total);',
    '0062  LOAD_GLOBAL 0 1',
    '0065  PRINT 1 i32',
    '0068  RET 0',
  ])
})

test('plain: the headers and the orders alone, the fns in the order written and then <main>, exactly noir asm\'s listing of the same source in a fresh session', () => {
  const MUTUAL = 'fn even(n: i32) -> bool { if n == 0 { true } else { odd(n - 1) } }\nfn odd(n: i32) -> bool { if n == 0 { false } else { even(n - 1) } }\nprint(even(10), odd(7));\n'
  for (const src of [SQUARES, WALLS, MUTUAL, 'print(1 + 2);\n', '']) {
    const asm = new NoirSession().asm(src)
    assert.equal(asm.error, undefined, src)
    assert.deepEqual(listed(src, true), asm.out, src)
  }
  // The annotated listing is the plain one with notes and empty lines added, and nothing else.
  for (const src of [SQUARES, WALLS, MUTUAL, SUM]) assert.deepEqual(listed(src).filter((l) => l !== '' && !l.startsWith('; ')), listed(src, true), src)
})

test('notes: the line without the blanks at its ends, a tab inside it a space, a carriage return gone, cut after 120 code points with ...; the #! line counts; a line\'s statements share one note; a statement over more lines comes under its first', () => {
  const notes = (src: string): string[] => listed(src).filter((l) => l.startsWith('; '))
  assert.deepEqual(notes('\t  print(1,\t2);   \r\nprint(3); print(4);\r\n'), ['; 1  print(1, 2);', '; 2  print(3); print(4);'])
  const at120 = `print(${'1+'.repeat(55)}11);`
  assert.equal(at120.length, 120)
  assert.deepEqual(notes(`${at120}\n${at120} \n`), [`; 1  ${at120}`, `; 2  ${at120}`])
  assert.deepEqual(notes(`${at120}//x\n`), [`; 1  ${at120}...`])
  // A character outside the BMP is one code point, not its two UTF-16 units, and is never cut in half.
  const wide = `print(1); // ${'\u{1F319}'.repeat(110)}`
  assert.equal(Array.from(wide).length, 123)
  assert.deepEqual(notes(`${wide}\n`), [`; 1  print(1); // ${'\u{1F319}'.repeat(107)}...`])
  // The #! line is line 1, so the first statement of sum.cns is line 3.
  assert.equal(notes(SUM)[0], '; 3  let mut total = 0;')
  // A file of only its #! line: <main> is its RET, with no note.
  assert.deepEqual(listed('#!/bin/cns\n'), ['fn <main>() -> void  frame 0 stack 0', '0000  RET 0'])
  assert.deepEqual(listed('fn f() {}\nf();\n'), ['fn f() -> void  frame 0 stack 0', '; 1  fn f() {}', '0000  RET 0', '', 'fn <main>() -> void  frame 0 stack 0', '; 2  f();', '0000  CALL f 0', '0002  RET 0'])
  // The blanks dropped at the ends are the lexer's (space, tab, carriage return); other white space in a comment stays.
  assert.deepEqual(notes('print(1); // x\u00a0\u3000 \t\r\n'), ['; 1  print(1); // x\u00a0\u3000'])
  // A statement that goes on over more lines is listed under the line it starts on, and <main>'s RET under the last one.
  assert.deepEqual(listed('print(3,\n  4);\n'), ['fn <main>() -> void  frame 0 stack 2', '; 1  print(3,', '0000  PUSH 3', '0002  PUSH 4', '0004  PRINT 2 i32 i32', '0008  RET 0'])
})

test('a file\'s own orders are listed by their names, with print\'s operands for EPRINT', () => {
  const src = 'let n = arg_count();\nlet a = arg_i32(0);\nlet f = arg_f32(1);\nlet b = read_byte();\nlet h = has_input();\nlet i = read_i32();\nlet g = read_f32();\nput_byte(65);\neprint(n, f);\neprintln(h);\nexit(a + b + i);\nprint(g);\n'
  const names = new Set(listed(src, true).slice(1).map((l) => l.split(' ')[2]))
  for (const order of ['ARGC', 'ARG_I32', 'ARG_F32', 'READ_BYTE', 'HAS_INPUT', 'READ_I32', 'READ_F32', 'PUT_BYTE', 'EPRINT', 'EXIT']) assert.ok(names.has(order), order)
  assert.ok(listed(src, true).includes('0041  EPRINT 2 i32 f32'), listed(src, true).join('\n'))
})

test('never throws: anything thrown inside answers NAME: internal error: MESSAGE, with no line of the listing', () => {
  const p = program(SQUARES)
  Object.defineProperty(p, 'compiled', { value: { get fns(): never { throw new Error('the code is gone') } } })
  for (const plain of [false, true]) assert.deepEqual(p.listing(plain), { ok: false, shown: [`${NAME}: internal error: the code is gone`] })
  const q = program(SQUARES)
  Object.defineProperty(q, 'compiled', { value: { get fns(): never { throw 'not an error' } } })
  assert.deepEqual(q.listing(false), { ok: false, shown: [`${NAME}: internal error: not an error`] })
})

test('a listing changes nothing: a program listed first runs exactly as one never listed, and lists the same again', () => {
  const run = (p: NoirProgram): string => {
    const r = p.start({ args: [] })
    const stop = r.resume(Infinity)
    return JSON.stringify([stop, r.take(), r.steps])
  }
  for (const src of [SQUARES, WALLS]) {
    const p = program(src)
    const first = p.listing(false)
    p.listing(true)
    assert.equal(run(p), run(program(src)))
    assert.deepEqual(p.listing(false), first)
  }
})

test('many functions on one line as long as a file may be: each under its header with the same note, the line cut once', () => {
  let src = ''
  for (let i = 0; src.length + `fn g${i}(){}`.length < MAX_SOURCE; i++) src += `fn g${i}(){}`
  src += '\n'
  const fns = src.split('fn ').length - 1
  assert.equal(fns, 2823)
  const note = `; 1  ${src.slice(0, 120)}...`
  const want: string[] = []
  for (let i = 0; i < fns; i++) want.push(`fn g${i}() -> void  frame 0 stack 0`, note, '0000  RET 0', '')
  want.push('fn <main>() -> void  frame 0 stack 0', '0000  RET 0')
  assert.deepEqual(listed(src), want)
})

test('one print of a deep type thousands of times, as long as a file may be: the type named once a value, as noir asm names it', () => {
  let value = '1'
  let type = 'i32'
  for (let k = 0; k < 250; k++) {
    value = `[${value}; 1]`
    type = `[${type}; 1]`
  }
  const head = `let a = ${value};\nprint(a`
  const values = 1 + Math.floor((MAX_SOURCE - 1 - head.length - 3) / 2)
  const src = `${head}${',a'.repeat(values - 1)});\n`
  assert.equal(src.length, MAX_SOURCE - 1)
  const plain = listed(src, true)
  assert.equal(plain.length, 15_754)
  const line = plain[plain.length - 2]!
  assert.equal(line, `47252  PRINT ${values}${` ${type}`.repeat(values)}`)
  assert.equal(line.length, 19_749_264)
  assert.deepEqual(plain, new NoirSession().asm(src).out)
  assert.deepEqual(listed(src).filter((l) => l !== '' && !l.startsWith('; ')), plain)
})
