// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It pins the line table a Crimson Noir Script function keeps when compiled with compiler.ts
 * `lines`, as a program file is to be, by listings of small programs that show the line of every order: a statement's
 * own orders, a block tail's, an `else if`'s, the enclosing statement's again after a nested block (a loop's step and
 * its jump back, the jump past an else, the rest of an expression), and a function's closing brace for its RET. It
 * checks that a compile without the option, as every noir line is compiled, has no table and the same code; that a
 * top level with no statements has no pairs; and that the line of the order before a pc, the lookup a failure is to
 * use, names the failing order's line from inside it and the call's line at a return address, even where a block
 * ends right after the call. The fuzz suite (fuzz.test.ts) checks the same table over its whole corpus. It pins the
 * locals table a function keeps when compiled with `locals` as well (a debugger reads a frame's variables by it): each
 * row's name, type, slot and the pcs where it holds its value, and which rows are the body's own (still holding their
 * value at the closing brace's RET), with the code unchanged by it.
 * What breaks if it is removed? A table that put an order under the wrong line would show a program's failure on a
 * line that did not fail, and nothing would say which order had moved.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { tyName, tyWidth } from './ast.ts'
import type { CompiledLine, Layout } from './compiler.ts'
import { compile } from './compiler.ts'
import { disassemble } from './disasm.ts'
import { parse } from './parser.ts'
import { check } from './types.ts'
import type { CompiledFn } from './vm.ts'

const CELLS = 262_144

/** Compiles `src` alone, as a fresh session would, with the given layout options. */
function compiled(src: string, options: Partial<Layout> = { lines: true }): CompiledLine {
  return compile(check(parse(src), { globals: new Map(), fns: new Map(), nextFnIndex: 0 }), { globalTop: 0, cells: CELLS, lineCells: CELLS, ...options })
}

/** The line of the order that starts at or before `pc`: the last pair's whose pc is at most `pc`; 0 before any. */
function lineOf(fn: CompiledFn, pc: number): number {
  const t = fn.lines!
  let line = 0
  for (let k = 0; k < t.length && t[k]! <= pc; k += 2) line = t[k + 1]!
  return line
}

/** The line of the order before `pc`, as a failure is to find it: the last pair whose pc is strictly below `pc`. */
const lineBefore = (fn: CompiledFn, pc: number): number => lineOf(fn, pc - 1)

/** Each function's listing (the functions, then the top level), every order headed by its line. */
function annotated(src: string): string[] {
  const line = compiled(src)
  const out: string[] = []
  for (const fn of [...line.fns, line.main]) {
    const [head, ...orders] = disassemble(fn, (i) => line.fns[i])
    out.push(head!)
    for (const order of orders) out.push(`${String(lineOf(fn, Number(order.slice(0, 4)))).padStart(2)}  ${order}`)
  }
  return out
}

const SQUARES = 'fn square(n: i32) -> i32 {\n  n * n\n}\nlet mut total = 0;\nfor i in 1..4 {\n  print(i, square(i));\n  total += square(i);\n}\nprint(total);\n'
const WALLS = 'fn third(xs: [i32; 3], i: i32) -> i32 {\n  // the element at i\n  xs[i]\n}\nlet xs = [10, 20, 30];\nprint(third(xs, 2));\nprint(third(xs, 3));\n'

test('each order of two small programs lies under the line it was written on: the for loop\'s step and jump back under the for, a RET under its closing brace', () => {
  assert.deepEqual(annotated(SQUARES), [
    'fn square(i32) -> i32  frame 1 stack 2',
    ' 2  0000  LOAD_LOCAL 0 1',
    ' 2  0003  LOAD_LOCAL 0 1',
    ' 2  0006  MUL_I32',
    ' 3  0008  RET 1',
    'fn <main>() -> void  frame 2 stack 2',
    ' 4  0000  PUSH 0',
    ' 4  0002  STORE_GLOBAL 0 1',
    ' 5  0005  PUSH 1',
    ' 5  0007  STORE_LOCAL 0 1',
    ' 5  0010  PUSH 4',
    ' 5  0012  STORE_LOCAL 1 1',
    ' 5  0015  LOAD_LOCAL 0 1',
    ' 5  0018  LOAD_LOCAL 1 1',
    ' 5  0021  LT_I32',
    ' 5  0023  JMP_IF_NOT 0062',
    ' 6  0025  LOAD_LOCAL 0 1',
    ' 6  0028  LOAD_LOCAL 0 1',
    ' 6  0031  CALL square 1',
    ' 6  0033  PRINT 2 i32 i32',
    ' 7  0037  LOAD_GLOBAL 0 1',
    ' 7  0040  LOAD_LOCAL 0 1',
    ' 7  0043  CALL square 1',
    ' 7  0045  ADD_I32',
    ' 7  0047  STORE_GLOBAL 0 1',
    ' 5  0050  LOAD_LOCAL 0 1',
    ' 5  0053  PUSH 1',
    ' 5  0055  ADD_I32',
    ' 5  0057  STORE_LOCAL 0 1',
    ' 5  0060  JMP 0015',
    ' 9  0062  LOAD_GLOBAL 0 1',
    ' 9  0065  PRINT 1 i32',
    ' 9  0068  RET 0',
  ])
  // The table itself: flat (pc, line) pairs, one where the line changes.
  const squares = compiled(SQUARES)
  assert.deepEqual(Array.from(squares.fns[0]!.lines!), [0, 2, 8, 3])
  assert.deepEqual(Array.from(squares.main.lines!), [0, 4, 5, 5, 25, 6, 37, 7, 50, 5, 62, 9])
  assert.deepEqual(annotated(WALLS), [
    'fn third([i32; 3], i32) -> i32  frame 4 stack 1',
    ' 3  0000  LOAD_LOCAL 3 1',
    ' 3  0003  LOAD_LOCAL_ELEM 0 1 3 0',
    ' 4  0008  RET 1',
    'fn <main>() -> void  frame 0 stack 4',
    ' 5  0000  PUSH 10',
    ' 5  0002  PUSH 20',
    ' 5  0004  PUSH 30',
    ' 5  0006  STORE_GLOBAL 0 3',
    ' 6  0009  LOAD_GLOBAL 0 3',
    ' 6  0012  PUSH 2',
    ' 6  0014  CALL third 2',
    ' 6  0016  PRINT 1 i32',
    ' 7  0019  LOAD_GLOBAL 0 3',
    ' 7  0022  PUSH 3',
    ' 7  0024  CALL third 2',
    ' 7  0026  PRINT 1 i32',
    ' 7  0029  RET 0',
  ])
})

test('nested shapes: a loop whose body starts a line below, else if in a statement and in a tail, an if expression across lines, a bare block, a query, an empty function and a tail that starts a line above its operator', () => {
  const src = [
    'fn none() {', //                      1
    '}', //                                2
    'fn sum(a: i32,', //                   3
    '  b: i32) -> i32 {', //               4
    '  a', //                              5
    '    + b', //                          6
    '}', //                                7
    'let mut n = 0;', //                   8
    'loop {', //                           9
    '  n += 1;', //                        10
    '  if n > 3 {', //                     11
    '    break;', //                       12
    '  } else if n == 2 {', //             13
    '    continue;', //                    14
    '  } else {', //                       15
    '    print(n);', //                    16
    '  }', //                              17
    '}', //                                18
    '{', //                                19
    '  let k = 2;', //                     20
    '  print(k);', //                      21
    '}', //                                22
    'let x = if n > 1 {', //               23
    '  sum(1, 2)', //                      24
    '} else if n > 9 {', //                25
    '  4', //                              26
    '} else {', //                         27
    '  3', //                              28
    '} + [1, 2][n];', //                   29
    'print(query cars where if speed > 1.0 {', // 30
    '  mode == 1', //                      31
    '} else {', //                         32
    '  false', //                          33
    '});', //                              34
    'none();', //                          35
  ].join('\n')
  assert.deepEqual(annotated(src), [
    'fn none() -> void  frame 0 stack 0',
    ' 2  0000  RET 0',
    'fn sum(i32, i32) -> i32  frame 2 stack 2',
    ' 5  0000  LOAD_LOCAL 0 1',
    ' 5  0003  LOAD_LOCAL 1 1',
    ' 5  0006  ADD_I32',
    ' 7  0008  RET 1',
    'fn <main>() -> void  frame 2 stack 4',
    ' 8  0000  PUSH 0',
    ' 8  0002  STORE_GLOBAL 0 1',
    // The loop has no order of its own before its body, so pc 5 is line 10's; its jump back is the loop's.
    '10  0005  LOAD_GLOBAL 0 1',
    '10  0008  PUSH 1',
    '10  0010  ADD_I32',
    '10  0012  STORE_GLOBAL 0 1',
    // The loop body's last if chain is parsed as its tail, an if expression: its else if still has its own line.
    '11  0015  LOAD_GLOBAL 0 1',
    '11  0018  PUSH 3',
    '11  0020  GT_I32',
    '11  0022  JMP_IF_NOT 0028',
    '12  0024  JMP 0049',
    '11  0026  JMP 0047',
    '13  0028  LOAD_GLOBAL 0 1',
    '13  0031  PUSH 2',
    '13  0033  EQ_32',
    '13  0035  JMP_IF_NOT 0041',
    '14  0037  JMP 0005',
    '13  0039  JMP 0047',
    '16  0041  LOAD_GLOBAL 0 1',
    '16  0044  PRINT 1 i32',
    ' 9  0047  JMP 0005',
    // The bare block has no order of its own: its first statement takes pc 49.
    '20  0049  PUSH 2',
    '20  0051  STORE_LOCAL 0 1',
    '21  0054  LOAD_LOCAL 0 1',
    '21  0057  PRINT 1 i32',
    '23  0060  LOAD_GLOBAL 0 1',
    '23  0063  PUSH 1',
    '23  0065  GT_I32',
    '23  0067  JMP_IF_NOT 0077',
    '24  0069  PUSH 1',
    '24  0071  PUSH 2',
    '24  0073  CALL sum 2',
    '23  0075  JMP 0092',
    '25  0077  LOAD_GLOBAL 0 1',
    '25  0080  PUSH 9',
    '25  0082  GT_I32',
    '25  0084  JMP_IF_NOT 0090',
    '26  0086  PUSH 4',
    '25  0088  JMP 0092',
    '28  0090  PUSH 3',
    // The rest of the let, after its if expression, is the let's line again.
    '23  0092  PUSH 1',
    '23  0094  PUSH 2',
    '23  0096  LOAD_GLOBAL 0 1',
    '23  0099  INDEX 1 2 0',
    '23  0103  ADD_I32',
    '23  0105  STORE_GLOBAL 1 1',
    '30  0108  PUSH 0',
    '30  0110  STORE_LOCAL 0 1',
    '30  0113  PUSH 0',
    '30  0115  STORE_LOCAL 1 1',
    '30  0118  QNEXT 0 1 0147',
    '30  0122  QCOL 5 0',
    '30  0125  PUSH 1065353216',
    '30  0127  GT_F32',
    '30  0129  JMP_IF_NOT 0140',
    '31  0131  QCOL 6 0',
    '31  0134  PUSH 1',
    '31  0136  EQ_32',
    '30  0138  JMP 0142',
    '33  0140  PUSH 0',
    '30  0142  QACC 1 0',
    '30  0145  JMP 0118',
    '30  0147  LOAD_LOCAL 1 1',
    '30  0150  PRINT 1 i32',
    '35  0153  CALL none 0',
    '35  0155  RET 0',
  ])
})

test('without lines, as every noir line is compiled, a function has no table at all, and with them its code, pools, frame and ceiling are the same', () => {
  for (const src of [SQUARES, WALLS, 'print(1);', 'fn f(x: f32) -> f32 {\n  x * 2.0\n}\nprint(f(1.5), "two\\tthree", 7u);\n', '']) {
    const asTheSessionDoes = compiled(src, {})
    const off = compiled(src, { lines: false })
    const on = compiled(src)
    for (const [k, fn] of [...asTheSessionDoes.fns, asTheSessionDoes.main].entries()) {
      const offFn = [...off.fns, off.main][k]!
      const onFn = [...on.fns, on.main][k]!
      assert.equal('lines' in fn, false, `${JSON.stringify(src)}: ${fn.name}`)
      assert.equal('lines' in offFn, false, `${JSON.stringify(src)}: ${fn.name}`)
      assert.ok(onFn.lines instanceof Int32Array, `${JSON.stringify(src)}: ${fn.name}`)
      assert.deepEqual(offFn, fn)
      const { lines: _lines, ...rest } = onFn
      assert.deepEqual(rest, fn, `${JSON.stringify(src)}: ${fn.name}`)
      assert.ok(Object.isFrozen(onFn), 'frozen, like every compiled function')
    }
  }
})

test('a top level with no statements has no pairs, and an empty function body has its closing brace at pc 0', () => {
  const line = compiled('fn f() {\n\n}\n')
  assert.deepEqual(Array.from(line.main.lines!), [])
  assert.deepEqual(Array.from(line.fns[0]!.lines!), [0, 3])
  assert.deepEqual(Array.from(compiled('').main.lines!), [])
  assert.deepEqual(Array.from(compiled('// only a comment\n').main.lines!), [])
})

test('the line of the order before a pc names a failing order\'s line from anywhere inside it, and the call\'s line at a return address, even where a block ends right after the call', () => {
  const walls = compiled(WALLS)
  const third = walls.fns[0]!
  // LOAD_LOCAL_ELEM 0 1 3 0 starts at 3 and ends at 8; a failure may leave pc anywhere past its opcode.
  for (let pc = 4; pc <= 8; pc++) assert.equal(lineBefore(third, pc), 3, `pc ${pc}`)
  // The two calls return to 16 and 26.
  assert.deepEqual([lineBefore(walls.main, 16), lineBefore(walls.main, 26)], [6, 7])
  // A void call ends the then block, so the if's line is noted again at the call's return address, where the jump
  // past the else is; the order before that address is still the call's.
  const src = 'fn f() {\n}\nif true {\n  f();\n} else {\n  print(2);\n}\nprint(1);\n'
  const line = compiled(src)
  assert.deepEqual(annotated(src).slice(2), [
    'fn <main>() -> void  frame 0 stack 1',
    ' 3  0000  PUSH 1',
    ' 3  0002  JMP_IF_NOT 0008',
    ' 4  0004  CALL f 0',
    ' 3  0006  JMP 0013',
    ' 6  0008  PUSH 2',
    ' 6  0010  PRINT 1 i32',
    ' 8  0013  PUSH 1',
    ' 8  0015  PRINT 1 i32',
    ' 8  0018  RET 0',
  ])
  assert.deepEqual(Array.from(line.main.lines!), [0, 3, 4, 4, 6, 3, 8, 6, 13, 8])
  assert.equal(lineBefore(line.main, 6), 4, 'the call at 4 returns to 6')
})

test('locals: compiled with lines and locals, as compileProgram compiles a file, each function names its parameters from pc 0 to its end, each let from the order after its first store to the end of its block, and a for\'s variable over its loop from its first compare, after its bound (which reads the names outside the loop); the code, pools, frame and ceiling are the same, and without lines there is no table', () => {
  const SRC = 'fn f(a: i32, b: i32) -> i32 {\n  let c = a + b;\n  if c > 3 {\n    let d = c * 2;\n    print(d);\n  }\n  for i in 0..c {\n    let c = i;\n    print(c);\n  }\n  c\n}\nprint(f(1, 2));\n'
  const both = compiled(SRC, { lines: true, locals: true })
  const rows = (fn: CompiledFn): unknown[] => (fn.locals ?? []).map((l) => [l.name, tyName(l.ty), l.slot, l.from, l.to])
  assert.deepEqual(rows(both.fns[0]!), [['a', 'i32', 0, 0, 86], ['b', 'i32', 1, 0, 86], ['c', 'i32', 2, 11, 84], ['d', 'i32', 3, 30, 36], ['i', 'i32', 3, 47, 81], ['c', 'i32', 5, 63, 69]])
  // Only the body's own local is the body's: it still holds its value at the closing brace's RET, at 84.
  assert.deepEqual(both.fns[0]!.locals!.map((l) => l.body), [false, false, true, false, false, false])
  assert.deepEqual(rows(both.main), [])
  assert.deepEqual(rows(compiled(SQUARES, { lines: true, locals: true }).fns[0]!), [['n', 'i32', 0, 0, 10]])
  assert.deepEqual(rows(compiled(SQUARES, { lines: true, locals: true }).main), [['i', 'i32', 0, 15, 62]])
  assert.deepEqual(rows(compiled(WALLS, { lines: true, locals: true }).fns[0]!), [['xs', '[i32; 3]', 0, 0, 10], ['i', 'i32', 3, 0, 10]])
  for (const src of [SQUARES, WALLS, SRC, 'print(1);', 'fn f(x: f32) -> f32 {\n  let mut y = x;\n  { let z = y; y = z * 2.0; }\n  y\n}\nprint(f(1.5), "two\\tthree", 7u);\n', '']) {
    const plain = compiled(src, {})
    const lines = compiled(src)
    const all = compiled(src, { lines: true, locals: true })
    const alone = compiled(src, { locals: true })
    for (const [k, fn] of [...all.fns, all.main].entries()) {
      assert.ok(Array.isArray(fn.locals) && Object.isFrozen(fn.locals) && fn.locals.every((l) => Object.isFrozen(l)), `${JSON.stringify(src)}: ${fn.name}`)
      const { locals: _locals, ...rest } = fn
      assert.deepEqual(rest, [...lines.fns, lines.main][k], `${JSON.stringify(src)}: ${fn.name}`)
      assert.deepEqual([...alone.fns, alone.main][k], [...plain.fns, plain.main][k], `${JSON.stringify(src)}: ${fn.name}: locals without lines`)
      assert.equal('locals' in [...plain.fns, plain.main][k]!, false)
      for (const l of fn.locals!) assert.ok(l.from <= l.to && l.to <= fn.code.length && l.slot + tyWidth(l.ty) <= fn.frameSize, `${fn.name}: ${l.name}`)
    }
  }
})
