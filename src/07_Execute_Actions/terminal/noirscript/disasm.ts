// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It lists a compiled Crimson Noir Script function one instruction per line, the way `noir
 * asm` shows it: a header naming the function, its signature and its frame, then `0012 ADD_F32X4`, `0013 CALL fib 1`,
 * `0007 JMP_IF_NOT 0021`. Lane counts become the X4/X8 suffix, jump destinations are printed as addresses, calls name
 * their callee and its parameter count, and `print` names the types it formats (as a program file's EPRINT does). It
 * reads the same opcode tables the VM runs, so the listing cannot disagree with the machine. A function compiled with a
 * line table (a program file's) can also be listed with the table read out (`annotate`): before the first order of each
 * stretch of code the table gives a source line, a note the caller writes for that line (cnslist's `; L  source`).
 * A print's type names are worked out once a function, not once a value. `orderAt` gives the one line of the order at
 * a pc, as the listing reads it and cut after a given number of characters, which cnsdebug shows as the order a run
 * stands before (debug.ts).
 * What breaks if it is removed? `asm` and cnslist have nothing to show and no test can pin the compiler's output by eye.
 */
import type { Ty } from './ast.ts'
import { tyName } from './ast.ts'
import type { CompiledFn } from './vm.ts'
import { LANED, OPERANDS, OP_NAMES, Op } from './vm.ts'

const addr = (a: number): string => String(a).padStart(4, '0')

/** The listing of one function; `callee(index)` names the functions CALL refers to. */
export function disassemble(fn: CompiledFn, callee: (index: number) => CompiledFn | undefined): string[] {
  return listed(fn, callee, null)
}

/**
 * The listing of one function with its line table read out: `note(line)` before the first order of each stretch of
 * code the table gives `line` (a line may have several: the step and the jump back of a loop follow its body). The
 * orders and the header are `disassemble`'s; a function without a table lists exactly as there.
 */
export function annotate(fn: CompiledFn, callee: (index: number) => CompiledFn | undefined, note: (line: number) => string): string[] {
  return listed(fn, callee, note)
}

function listed(fn: CompiledFn, callee: (index: number) => CompiledFn | undefined, note: ((line: number) => string) | null): string[] {
  const lines: string[] = [`fn ${fn.name}(${fn.params.map(tyName).join(', ')}) -> ${tyName(fn.ret)}  frame ${fn.frameSize} stack ${fn.maxStack}`]
  const code = fn.code
  /**
   * The function's types as a PRINT or EPRINT operand shows them (a blank, then the name), each worked out once: one
   * print can name the same deep type thousands of times.
   */
  const shown: string[] = []
  const operand = (t: number): string => (shown[t] ??= ` ${tyName(fn.types[t]!)}`)
  const table = note === null ? undefined : fn.lines
  /** The table's next pair to note: each is noted once, before the first order at or past its pc. */
  let pair = 0
  let pc = 0
  while (pc < code.length) {
    const start = pc
    if (table !== undefined) for (; pair < table.length && table[pair]! <= start; pair += 2) lines.push(note!(table[pair + 1]!))
    const op = code[pc]!
    const operands = operandsAt(code, pc)
    pc += 1 + operands.length
    lines.push(`${addr(start)}  ${render(op, OP_NAMES[op] ?? `OP_${op}`, operands, operand, callee)}`)
  }
  return lines
}

/** The operands of the order that starts at `pc`, as many as OPERANDS gives (for PRINT and EPRINT, the count first). */
function operandsAt(code: Int32Array, pc: number): number[] {
  const op = code[pc++]!
  const count = OPERANDS[op] ?? 0
  const operands: number[] = []
  if (count < 0) {
    const n = code[pc++]!
    operands.push(n)
    for (let k = 0; k < n; k++) operands.push(code[pc++]!)
  } else for (let k = 0; k < count; k++) operands.push(code[pc++]!)
  return operands
}

/**
 * A type's name as tyName gives it; for a type more than `most` arrays deep, only the `[`s it starts with, most + 1 of
 * them, so that the name cut after `most` characters reads the same, and a type thousands of arrays deep is never
 * named in full (tyName goes one call deeper for each array, and so far the host's stack runs out).
 */
export function typeName(t: Ty, most: number): string {
  let depth = 0
  for (let u = t; u.kind === 'array' && depth <= most; u = u.elem) depth++
  return depth > most ? '['.repeat(depth) : tyName(t)
}

/**
 * The one order of `fn` that starts at `pc`, as its line of the listing reads (`0033  PRINT 2 i32 i32`), the order
 * read from `code` (a debugger passes the compiled code, never a copy with its marks in it), cut after `most`
 * characters with '...' (a print of thousands of values would name thousands of types: its names stop being worked out
 * once the line is that long, and a type more than `most` arrays deep is named only by its `[`s, typeName). A
 * debugger shows the order a run stands before with it.
 */
export function orderAt(fn: CompiledFn, code: Int32Array, pc: number, callee: (index: number) => CompiledFn | undefined, most: number): string {
  const op = code[pc]!
  const name = OP_NAMES[op] ?? `OP_${op}`
  const operands = operandsAt(code, pc)
  let line: string
  if (op === Op.PRINT || op === Op.EPRINT) {
    const shown: string[] = []
    line = `${addr(pc)}  ${name} ${operands[0]}`
    for (let k = 1; k < operands.length && line.length <= most; k++) line += (shown[operands[k]!] ??= ` ${typeName(fn.types[operands[k]!]!, most)}`)
  } else line = `${addr(pc)}  ${render(op, name, operands, (t) => ` ${tyName(fn.types[t]!)}`, callee)}`
  return line.length > most ? `${line.slice(0, most)}...` : line
}

function render(op: number, name: string, operands: number[], operand: (t: number) => string, callee: (index: number) => CompiledFn | undefined): string {
  switch (op) {
    case Op.JMP: case Op.JMP_IF: case Op.JMP_IF_NOT: return `${name} ${addr(operands[0]!)}`
    case Op.QNEXT: return `${name} ${operands[0]} ${operands[1]} ${addr(operands[2]!)}`
    case Op.CALL: {
      const f = callee(operands[0]!)
      return f === undefined ? `${name} #${operands[0]}` : `${name} ${f.name} ${f.params.length}`
    }
    case Op.PRINT: case Op.EPRINT: return `${name} ${operands[0]}${operands.slice(1).map((t) => operand(t)).join('')}`
    default: {
      if (LANED.has(op)) {
        const lanes = operands[0]!
        const rest = operands.slice(1)
        return `${name}${lanes > 1 ? `X${lanes}` : ''}${rest.map((o) => ` ${o}`).join('')}`
      }
      return `${name}${operands.map((o) => ` ${o}`).join('')}`
    }
  }
}
