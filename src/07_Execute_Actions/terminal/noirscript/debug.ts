// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is how a debugger runs a Crimson Noir Script program kept in a file a little at a time
 * and looks inside it: one run with an arena of its own and its own copy of every function's code, marks written into
 * that copy (vm.ts BREAK) by source line, or by fn over each call of the fn (it stops the run once the call has entered
 * the fn, so a loop that opens the fn's body stops it once a call, not once a pass), and the ways a run goes on: to the
 * next mark or its end (`go`, with an optional count of steps), to where the run next comes to a source line (`step`),
 * the same without stopping inside a call it runs into (`over`, even once the fn it began in has returned), until the
 * running fn returns (`out`), or one order (`order`), a mark stopping any of them after its first order. Where the run
 * comes to a line (stopsOf) is read from the line
 * table: each stretch's start, except a stretch that only leaves a line it has a stretch of already, by a jump or a
 * return, and <main>'s own return (where two blocks end on one line, each part of that stretch after a jump counts as a
 * stretch of its own, so an outer for's step is one and an outer jump is not; and a `loop`'s jump back to its body's
 * first line below is one, a statement before the loop on its line or not); where a loop's jump back lands inside its
 * own stretch, so a loop written on one line is come to on each pass, as one over more lines is (a query's loop over
 * its rows is no such loop, and the code after a block in its `where`, under its line again, is no place the run comes
 * to the line: a query's line is come to once, unless a loop is written inside the `where`); and where a jump from
 * another line lands part way through a stretch (the rest of a line after an if's block that ends part way through
 * it). go goes in turns of at most `quantum` steps (made sane: a whole number from 1 to QUANTUM_MAX), the others, which
 * run one order a resume, in turns of an eighth of that; each turn queues at most twice TURN_OUT characters of output,
 * its bytes joined into one piece, and gives the run at most TURN_PIECES pieces of its input, INPUT_PIECE bytes each,
 * as it asks for them; step, over and out give up after STEP_MAX steps, so no word ever holds the page. A mark
 * the run stands on is written back for the one order it covers and then written again, so a run stopped at marks takes
 * exactly the steps of a run without them. It reads the run as it stands, after a failure too: the line and the order
 * it stands before (cut at SHOWN_TEXT characters, its types named only that far), the open calls, a frame's locals by
 * the function's locals table (compiler.ts; at a fn's closing brace, its body's own; after a failure, those that held a
 * value at the failing order), the globals, what a name names where the run stands (inside a query's where, a column of
 * its table at the row the where reads), and a value as print shows it (format.ts), or none past SHOWN_VALUE characters
 * (its elements can be shown), and its type cut at SHOWN_TEXT, each worked out only as far as it is shown, so a value
 * thousands of arrays deep costs what is shown of it; the open calls only as many as are shown, so a recursion 1,024
 * calls deep costs no more to read than one of 64. The program's own code, and every other run's, is never written.
 * What breaks if it is removed? cnsdebug has nothing to run a program with and nothing to show of it.
 */
import type { NoirFault, Ty } from './ast.ts'
import { T, laneTy, tyWidth } from './ast.ts'
import { orderAt, typeName } from './disasm.ts'
import { formatLine } from './format.ts'
import type { NoirOut, NoirStart, NoirStop, ProgramParts } from './program.ts'
import { failedStop, runInput, takeWritten } from './program.ts'
import type { CompiledFn, FileSurface, LocalEntry, NoirTables, RunInput, RunState } from './vm.ts'
import { BREAK, COLUMNS, OPERANDS, Op, TURN_OUT, begin, column, openCall, resume } from './vm.ts'

/** The most steps step, over and out run before they give up and say where the run still is. */
export const STEP_MAX = 1_000_000
/** The most characters of a value shown; a longer one is not shown, and its elements can be. */
export const SHOWN_VALUE = 1_024
/** The most lines locals, globals, calls and marks show before they count the rest. */
export const SHOWN_NAMES = 64
/** The most characters of a source line, a name, a type or an order shown; a longer one is cut there with '...'. */
export const SHOWN_TEXT = 120
/** The most bytes of its input a run is given at once, as cns reads them (cnsbin.ts PIECE). */
export const INPUT_PIECE = 8_192
/**
 * The most pieces of its input one turn gives the run. A read order skips every blank the run holds in one step, so a
 * run given its whole input at once could skip all of it in one order (a mebibyte of blanks, from cnsdebug -i).
 */
export const TURN_PIECES = 8
/** The steps of a go turn when DebugStart.quantum is no finite number: cns's quantum. */
export const QUANTUM_DEFAULT = 16_384
/** The most steps a go turn runs, whatever DebugStart.quantum asks: a longer turn would hold the page. */
export const QUANTUM_MAX = 65_536

/**
 * The steps of a go turn for DebugStart.quantum: a finite number cut to a whole number from 1 to QUANTUM_MAX, anything
 * else QUANTUM_DEFAULT. A quantum that is not a number, or below 1, would let a turn take no step and never end.
 */
export function saneQuantum(quantum: unknown): number {
  return typeof quantum === 'number' && Number.isFinite(quantum) ? Math.min(QUANTUM_MAX, Math.max(1, Math.floor(quantum))) : QUANTUM_DEFAULT
}

/** `text` cut after `most` characters (code points, so a character is never split) with '...' after them. */
export function clip(text: string, most: number): string {
  let units = 0
  for (let n = 0; n < most; n++) {
    if (units >= text.length) return text
    units += (text.codePointAt(units) ?? 0) > 0xffff ? 2 : 1
  }
  return units >= text.length ? text : `${text.slice(0, units)}...`
}

/**
 * A type's name cut after SHOWN_TEXT characters, as clip(tyName(ty), SHOWN_TEXT) gives it, read only that far: a type
 * more than SHOWN_TEXT arrays deep starts with more than SHOWN_TEXT `[`s, and its name is never built (disasm.ts
 * typeName, which the order `here` names reads its types by too).
 */
export function typeText(ty: Ty): string {
  return clip(typeName(ty, SHOWN_TEXT), SHOWN_TEXT)
}

/** How a debugger's run goes on: see the doc comment. */
export type Way = 'go' | 'step' | 'over' | 'out' | 'order'

/** A run's start for a debugger: `start`'s, the whole of its standard input, and the steps of a turn. */
export interface DebugStart extends NoirStart {
  /**
   * The program's whole standard input (its end follows it); empty when absent. The run is given it INPUT_PIECE bytes
   * at a time, when it asks for more, as cns gives what it reads.
   */
  readonly input?: Uint8Array
  /** The most steps one go turn runs (saneQuantum makes it a whole number from 1 to QUANTUM_MAX). */
  readonly quantum: number
}

/** Where a function's order is: the function's place in the run (the fns in order, then `<main>`), and the pc. */
export interface At { readonly fn: number; readonly pc: number }

/** A way the run goes on, as it stands between turns. */
export interface Going {
  readonly way: Way
  /** The calls open when it began (out stops by them). */
  readonly depth: number
  /**
   * The fewest calls open since it began (over stops by them): once the fn it began in has returned, a call its caller
   * makes is run through as well.
   */
  floor: number
  /** The most steps it may take: go N's N, STEP_MAX for step, over and out, unbounded for go. */
  readonly limit: number
  /** The steps and the orders it has taken so far. */
  taken: number
  orders: number
}

/** Where a way stopped: going (another turn), arrived, at a mark, given up (`still`), or the run ended or failed. */
export type Stopped =
  | { readonly kind: 'going' }
  | { readonly kind: 'arrived' }
  /** `entry`: a fn's mark over a call stopped it, the call having entered the fn at `at` (its pc 0). */
  | { readonly kind: 'mark'; readonly at: At; readonly entry: boolean }
  | { readonly kind: 'still' }
  | { readonly kind: 'ended'; readonly status: number }
  | { readonly kind: 'failed'; readonly shown: readonly string[] }

/** A named place in a frame or among the globals, and what it holds as a value of its type. */
export interface Named { readonly name: string; readonly ty: Ty; readonly cell: number }

/**
 * A query's row loop in a function's code (compiler.ts query): its QNEXT's pc, the frame cell of its row counter, its
 * table and where it exits. Its `where` runs from the order after the QNEXT (pc + 4) up to its QACC (exit - 5), the
 * row counter on the row the `where` reads.
 */
interface Query { readonly pc: number; readonly row: number; readonly table: number; readonly exit: number }

/**
 * Where the run comes to a line in `fn`, from its line table: 1 at each such pc, and the (pc, line) pairs of those
 * places in order. Each stretch start is one, except a stretch that only leaves a line which has a stretch before it
 * already, by a jump (a while's jump back, an if's jump past its else) or a return (<main>'s, after its last
 * statement): there the run comes to the line where it lands instead, which is one. Such a stretch is the code the
 * compiler adds after a block nested in a statement, under the statement's line again (compiler.ts block), so its line
 * is below the highest line of the stretches before it; a `break;`, `continue;` or `return;` that starts a later
 * stretch of a line is a statement of its own, on the highest line so far, and is one. So is the code after a loop on
 * the line where the loop's block ends (`} print(n);`, after the loop's step or jump back under the loop's own line):
 * the run comes to the line there when the loop ends, and a `break;` on that line, already on it, comes to it there a
 * second time (telling the two apart would need the path the run took). Where two blocks end on one line (`} }`, the
 * statements around them begun on one line too), the outer statement's code follows the inner one's jump in that
 * stretch (after an inner for's step code and jump back, or an inner while's or if's jump), and is entered only by a
 * jump: each part of the stretch after a jump (a query's jump back to its next row aside) or a return counts as a
 * stretch of its own, as it would be with one statement a line. So an outer for's step is one, and an outer jump only
 * leaves the line: where it lands is one, not the jump itself where a `break` from the inner loop lands on it. A
 * `loop`'s jump back to its body's first line below is one even when a statement before the loop has a stretch of its
 * line already (`let k = 0; loop {`): the run comes to the loop's line there, as at a `loop {` line's only code. And
 * where a loop's jump back lands inside the jump's own stretch (a loop written on one line), the run comes to the line
 * again each pass: one too; a query's jump back to its next row (QNEXT) is not a loop written in the source, and adds
 * none. Nor is a stretch inside a query's row loop on the query's own line one: it is the code the compiler adds after
 * a block in the query's `where` (the rest of the expression, the row's count and the jump back), run once a row; but
 * for the step of a `for` or the jump back of a `loop` written inside the `where` on that line, its body on the lines
 * below (loopsBack), which is one, as it is outside a query, so such a loop comes to the query's line on each pass. And
 * where a jump from another line lands part way through a stretch, the run comes to that stretch's line there: one too.
 * That is the rest of a line after an if's block that ends part way through it (compiler.ts at drops the empty note
 * after the block, then the next statement's note of the same line), where the jump past the block lands; the path
 * through the block, already on the line, comes to it there a second time when the block runs to its end. (Where a
 * loop's block ends right after the if's, the jump past the if's block lands on the loop's step or jump back instead,
 * which takes the run to the loop's line.) So does a path that never left a line where the rest of a statement after an
 * if used as a value comes under the statement's line again (its then block on that line, its else block on later
 * lines: the rest of `let label = if n > 0 { 1 } else {`, then `0` and `};`, is a stretch start of line 1, where the
 * jump past the else lands). A `loop {` whose body has lines of its own has no code of its own on its line but its jump
 * back, which is one: the run comes to that line after a pass that runs to the end of the body, never before the first.
 * <main>'s own return, its last order, is never one: after it the run has ended.
 */
function stopsOf(fn: CompiledFn, main: boolean): { readonly at: Uint8Array; readonly pairs: Int32Array } {
  const code = fn.code
  const at = new Uint8Array(code.length + 1)
  const t = fn.lines
  if (t === undefined || t.length === 0) return { at, pairs: new Int32Array(0) }
  // The start of the stretch each pc lies in, and its line (the table's first pair is at pc 0).
  const start = new Int32Array(code.length)
  const lineOf = new Int32Array(code.length)
  for (let k = 0; k < t.length; k += 2) {
    const to = k + 2 < t.length ? t[k + 2]! : code.length
    for (let pc = t[k]!; pc < to; pc++) {
      start[pc] = t[k]!
      lineOf[pc] = t[k + 1]!
    }
  }
  const seen = new Set<number>()
  let highest = 0
  /** The stretches that only leave their line, by their start: where the jump lands, or -1 for a return. */
  const leaves = new Map<number, number>()
  for (let k = 0; k < t.length; k += 2) {
    const pc = t[k]!
    const line = t[k + 1]!
    if (seen.has(line) && line < highest) {
      // The code after a nested block, under the statement's line again. Where two blocks end on one line (`} }`, their
      // statements begun on one line too) it is the inner statement's code, then the outer one's: each part after a
      // jump (but a query's jump back to its next row, after which its expression goes on) or a return is entered only
      // by a jump (the inner loop's exit, a break), as the outer statement's stretch would be with one statement a
      // line, and is taken as one.
      const end = k + 2 < t.length ? t[k + 2]! : code.length
      for (let q = pc, part = true; q < end;) {
        const op = code[q]!
        const to = code[q + 1]!
        // A jump only leaves the line, but for a loop's jump back to its body's first line below (`let k = 0; loop {`):
        // the run comes to the loop's line there, as at a `loop {` line's only code.
        if (part) {
          if (op === Op.RET) leaves.set(q, -1)
          else if (op === Op.JMP && (to > q || lineOf[to] === line)) leaves.set(q, to)
          else at[q] = 1
        }
        part = (op === Op.JMP && code[to] !== Op.QNEXT) || op === Op.RET
        const n = OPERANDS[op] ?? 0
        q += 1 + (n < 0 ? 1 + to : n)
      }
    } else at[pc] = 1
    seen.add(line)
    if (line > highest) highest = line
  }
  for (const to of leaves.values()) {
    // On through any stretch that only jumps on, to where the run comes to a line.
    let land = to
    for (let n = 0; n < leaves.size && leaves.has(land); n++) land = leaves.get(land)!
    if (land >= 0 && !leaves.has(land)) at[land] = 1
  }
  const queries: number[] = []
  for (let pc = 0; pc < code.length;) {
    const op = code[pc]!
    if (op === Op.JMP || op === Op.JMP_IF || op === Op.JMP_IF_NOT) {
      const to = code[pc + 1]!
      if (to <= pc && start[to] === start[pc] && code[to] !== Op.QNEXT) at[to] = 1
      // A jump forward from another line that lands part way through a stretch: the rest of a line after an if's block
      // that ends part way through it (compiler.ts at drops the empty note after the block, then the next statement's
      // note of the same line), where the run comes to that line when it jumps past the block; not a jump that only
      // leaves its line (a break's landing on the outer jump of `} }`), where the run comes to the line it lands on.
      else if (to > pc && to < code.length && start[to] !== to && lineOf[to] !== lineOf[pc] && !leaves.has(to)) at[to] = 1
    }
    if (op === Op.QNEXT) queries.push(pc)
    const n = OPERANDS[op] ?? 0
    pc += 1 + (n < 0 ? 1 + code[pc + 1]! : n)
  }
  // A query's row loop runs from its QNEXT to the jump back to it, just before the QNEXT's exit (compiler.ts query). A
  // stretch there on the query's line is the code after a block in its `where`, run once a row, and no stop; but for
  // the step of a `for` or the jump back of a `loop` written inside the `where` on that line, its body on the lines
  // below, whose first jump goes back inside the `where` (where the query's own goes back to its QNEXT).
  for (const q of queries) {
    for (let pc = q + 1; pc < code[q + 3]! && pc < code.length; pc++) if (start[pc] === pc && lineOf[pc] === lineOf[q] && !loopsBack(code, start, pc, q)) at[pc] = 0
  }
  // <main>'s return is its last order (compiler.ts compileMain); a bare block that ends <main> leaves it starting a
  // stretch of the block's first line.
  if (main && code.length >= 2 && code[code.length - 2] === Op.RET) at[code.length - 2] = 0
  const pairs: number[] = []
  for (let pc = 0; pc < code.length; pc++) if (at[pc] === 1) pairs.push(pc, lineOf[pc]!)
  return { at, pairs: Int32Array.from(pairs) }
}

/**
 * Whether the stretch that starts at `pc` (`start` gives each pc's stretch), inside the row loop of the query whose
 * QNEXT is at `q`, runs on to a `JMP` back to an order of the query's `where` before `pc`, with no `JMP` or `RET`
 * before it: a `for`'s step code, or a `loop`'s jump back, written inside the `where`. The query's own code after a
 * block in it jumps back to the QNEXT instead. Only the stretch is read, so each is read once a query.
 */
function loopsBack(code: Int32Array, start: Int32Array, pc: number, q: number): boolean {
  for (let k = pc; k < code.length && start[k] === pc;) {
    const op = code[k]!
    if (op === Op.RET) return false
    if (op === Op.JMP) {
      const to = code[k + 1]!
      return to > q && to < pc && code[to] !== Op.QNEXT
    }
    const n = OPERANDS[op] ?? 0
    k += 1 + (n < 0 ? 1 + code[k + 1]! : n)
  }
  return false
}

/**
 * The line of the last line-table pair of `fn` before `pc` (0 when it has none): program.ts lineBefore, found by
 * halves, so that reading where each of many open calls stands costs a few looks each, not a walk of the table.
 */
function lineUpTo(fn: CompiledFn, pc: number): number {
  const t = fn.lines
  if (t === undefined) return 0
  let lo = 0
  let hi = t.length >> 1
  // The pairs' pcs rise (compiler.ts at): the first pair at or past pc is found between lo and hi.
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (t[mid * 2]! < pc) lo = mid + 1
    else hi = mid
  }
  return lo === 0 ? 0 : t[lo * 2 - 1]!
}

/** The source's lines, each function's stretch starts and where the run comes to a line, read once a program. */
export class Code {
  readonly parts: ProgramParts
  /** The fns in the order written, then `<main>`: a function's place here is its `At.fn`. */
  readonly fns: readonly CompiledFn[]
  readonly lines: readonly string[]
  /** For each function, 1 at each pc where its line table starts a stretch. */
  private readonly starts: Uint8Array[]
  /** For each function, where the run comes to a line (stopsOf). */
  private readonly stops: { readonly at: Uint8Array; readonly pairs: Int32Array }[]
  /** Each source line as `text` shows it, by line and whether trimmed, kept once made: a line never changes. */
  private readonly shown = new Map<number, string>()
  /** Each fn's calls, by its place: made when first asked for. */
  private calling: At[][] | null = null
  /** Each function's queries, by its place: made when first asked for. */
  private querying: Query[][] | null = null

  constructor(parts: ProgramParts) {
    this.parts = parts
    this.fns = [...parts.compiled.fns, parts.compiled.main]
    // The lines as an editor numbers them: a line end at the very end starts no line of its own.
    const lines = parts.source.split('\n')
    if (lines.length > 1 && lines[lines.length - 1] === '') lines.pop()
    this.lines = lines
    this.starts = this.fns.map((f) => {
      const s = new Uint8Array(f.code.length + 1)
      const t = f.lines
      if (t !== undefined) for (let k = 0; k < t.length; k += 2) s[t[k]!] = 1
      return s
    })
    this.stops = this.fns.map((f, i) => stopsOf(f, i === this.fns.length - 1))
  }

  /** Whether `pc` of function `fn` starts a stretch of its line table. */
  startsStretch(fn: number, pc: number): boolean {
    return this.starts[fn]![pc] === 1
  }

  /** Whether the run comes to a line at `pc` of function `fn` (stopsOf): where step and over arrive. */
  stopsAt(fn: number, pc: number): boolean {
    return this.stops[fn]!.at[pc] === 1
  }

  /** Every place where the run comes to `line`, in every function, in order: where a mark on the line is written. */
  placesOf(line: number): At[] {
    const at: At[] = []
    for (const [f, s] of this.stops.entries()) for (let k = 0; k < s.pairs.length; k += 2) if (s.pairs[k + 1] === line) at.push({ fn: f, pc: s.pairs[k]! })
    return at
  }

  /** The first line after `line` where the run comes to a line (a mark can be written there), or 0. */
  nextWithCode(line: number): number {
    let best = 0
    for (const s of this.stops) for (let k = 1; k < s.pairs.length; k += 2) if (s.pairs[k]! > line && (best === 0 || s.pairs[k]! < best)) best = s.pairs[k]!
    return best
  }

  /** Every call of the fn at place `f`, in every function, in order: each order that is a CALL of it. */
  callsOf(f: number): readonly At[] {
    if (this.calling === null) {
      const calling: At[][] = this.fns.map(() => [])
      for (const [g, fn] of this.fns.entries()) {
        const code = fn.code
        for (let pc = 0; pc < code.length;) {
          const op = code[pc]!
          if (op === Op.CALL) calling[code[pc + 1]!]?.push({ fn: g, pc })
          const n = OPERANDS[op] ?? 0
          pc += 1 + (n < 0 ? 1 + code[pc + 1]! : n)
        }
      }
      this.calling = calling
    }
    return this.calling[f] ?? []
  }

  /** Every query of the function at place `f`, in order. */
  queriesOf(f: number): readonly Query[] {
    if (this.querying === null) {
      this.querying = this.fns.map((fn) => {
        const queries: Query[] = []
        const code = fn.code
        for (let pc = 0; pc < code.length;) {
          const op = code[pc]!
          if (op === Op.QNEXT) queries.push({ pc, row: code[pc + 1]!, table: code[pc + 2]!, exit: code[pc + 3]! })
          const n = OPERANDS[op] ?? 0
          pc += 1 + (n < 0 ? 1 + code[pc + 1]! : n)
        }
        return queries
      })
    }
    return this.querying[f] ?? []
  }

  /** The place of a fn of the file by its name (not `<main>`), or -1. */
  fnNamed(name: string): number {
    const fns = this.parts.compiled.fns
    for (let f = 0; f < fns.length; f++) if (fns[f]!.name === name) return f
    return -1
  }

  /** The line of the stretch that holds `pc` of function `fn` (0 when it has none). */
  lineAt(fn: CompiledFn, pc: number): number {
    return lineUpTo(fn, pc + 1)
  }

  /**
   * Source line `line` as a debugger shows it: control characters as spaces, the blanks at its end dropped, cut after
   * SHOWN_TEXT code points with '...'; `trim` drops the blanks at its start as well. Made once a line and kept, so a
   * word that names one line of thousands of blanks many times (every frame of a recursion) reads it once.
   */
  text(line: number, trim: boolean): string {
    const key = line * 2 + (trim ? 1 : 0)
    let shown = this.shown.get(key)
    if (shown === undefined) {
      shown = this.made(line, trim)
      this.shown.set(key, shown)
    }
    return shown
  }

  private made(line: number, trim: boolean): string {
    let text = this.lines[line - 1] ?? ''
    let to = text.length
    while (to > 0 && blank(text.charCodeAt(to - 1))) to--
    let from = 0
    if (trim) while (from < to && blank(text.charCodeAt(from))) from++
    text = text.slice(from, to)
    let shown = ''
    let count = 0
    for (const ch of text) {
      if (count === SHOWN_TEXT) return `${shown}...`
      const u = ch.charCodeAt(0)
      shown += u < 0x20 || (u >= 0x7f && u <= 0x9f) ? ' ' : ch
      count++
    }
    return shown
  }
}

const blank = (unit: number): boolean => unit === 0x20 || unit === 0x09 || unit === 0x0d

/** The tables a run starts from, copied once, so that every run of a debugger (a restart too) starts from the same. */
export function keptTables(t: NoirTables): NoirTables {
  return Object.freeze({
    crowd: Object.freeze({ n: t.crowd.n, x: Float32Array.from(t.crowd.x), z: Float32Array.from(t.crowd.z) }),
    cars: Object.freeze({ n: t.cars.n, x: Float32Array.from(t.cars.x), z: Float32Array.from(t.cars.z), heading: Float32Array.from(t.cars.heading), speed: Float32Array.from(t.cars.speed), mode: Int32Array.from(t.cars.mode) }),
    kernel: Object.freeze({ ...t.kernel }),
    frame: Object.freeze({ ...t.frame }),
  })
}

/**
 * One run of a program under a debugger: its own arena and its own copy of every function's code, where marks are
 * written; the run goes on a turn at a time (`turn`) and is read as it stands.
 */
export class DebugRun {
  readonly code: Code
  private readonly input: RunInput & { readonly file: FileSurface }
  private readonly state: RunState
  /** The run's own functions, at the places of `code.fns`. */
  private readonly own: readonly CompiledFn[]
  /** For each function, how many marks cover each pc (made when the first is written). */
  private readonly covered: (Uint16Array | undefined)[]
  /** For each function, how many of those are a fn's mark over a call of the fn (made when the first is written). */
  private readonly callMarks: (Uint16Array | undefined)[]
  /** Each of the run's own functions' place among `code.fns`. */
  private readonly places: Map<CompiledFn, number>
  /** The most steps a go turn runs, and a turn of the ways that run one order a resume (an eighth, at least 1). */
  private readonly quantum: number
  private readonly orderQuantum: number
  /** The program's whole input, how many of its bytes the run has been given, and whether its end has been given. */
  private readonly given: Uint8Array
  private fed = 0
  private closed = false
  /** What the run wrote and the debugger has not handed on; `bytes` holds the bytes written since its last line. */
  private out: NoirOut[] = []
  private bytes: Uint8Array[] = []
  /** The stop it ended or failed with, once it has. */
  private outcome: NoirStop | null = null

  constructor(code: Code, opts: DebugStart) {
    this.code = code
    this.quantum = saneQuantum(opts.quantum)
    this.orderQuantum = Math.max(1, this.quantum >> 3)
    const input = runInput(code.parts, opts, true)
    this.input = input
    this.given = opts.input ?? new Uint8Array(0)
    this.own = [...input.fns, input.main]
    this.covered = this.own.map(() => undefined)
    this.callMarks = this.own.map(() => undefined)
    this.places = new Map(this.own.map((f, i) => [f, i]))
    this.state = begin(input)
    // A setup that failed (the arena too small) is the run's outcome before any order: the first resume answers it.
    const r = resume(input, this.state, 0)
    if (r.paused !== true) this.settle(r.error, r.fault, r.exit)
  }

  get steps(): number {
    return this.state.steps
  }

  /** How the run ended or failed (failedStop's text for a failure); null while it can go on. */
  get final(): NoirStop | null {
    return this.outcome
  }

  get depth(): number {
    return this.state.depth
  }

  /**
   * Whether the run failed in its setup (an arena too small to start): no order ran, so no line, call or cell holds
   * anything to read, and the arena may be smaller than the globals. A failing order always counted its step first.
   */
  get failedAtSetup(): boolean {
    return this.outcome?.kind === 'failed' && this.state.steps === 0
  }

  /**
   * Writes a mark over the order at `at` (one mark more covers it). A mark stops the run before the order; with `call`,
   * a fn's mark over a CALL of the fn (Code.callsOf), it stops the run once that call has entered the fn instead.
   */
  plant(at: At, call = false): void {
    const code = this.own[at.fn]!.code
    const c = (this.covered[at.fn] ??= new Uint16Array(code.length))
    c[at.pc]!++
    if (call) (this.callMarks[at.fn] ??= new Uint16Array(code.length))[at.pc]!++
    code[at.pc] = BREAK
  }

  /** Takes one mark off the order at `at` (with `call`, a fn's mark); the order is written back once none covers it. */
  lift(at: At, call = false): void {
    const c = this.covered[at.fn]
    const k = this.callMarks[at.fn]
    const calls = k?.[at.pc] ?? 0
    if (c === undefined || (call ? calls : c[at.pc]! - calls) === 0) return
    if (call) k![at.pc]!--
    if (--c[at.pc]! === 0) this.own[at.fn]!.code[at.pc] = this.code.fns[at.fn]!.code[at.pc]!
  }

  /** Whether any of the run's own code still holds a BREAK where no mark covers it, or lacks one where a mark does. */
  marksHold(): boolean {
    for (const [f, fn] of this.own.entries()) {
      const c = this.covered[f]
      const orig = this.code.fns[f]!.code
      for (let pc = 0; pc < fn.code.length; pc++) {
        const want = c !== undefined && c[pc]! > 0 ? BREAK : orig[pc]!
        if (fn.code[pc] !== want) return false
      }
    }
    return true
  }

  /** The words of every function's code as the run has them now (its marks in them). */
  ownCode(): readonly Int32Array[] {
    return this.own.map((f) => f.code)
  }

  /** The place of the running function among `code.fns`. */
  private place(fn: CompiledFn): number {
    return this.places.get(fn) ?? 0
  }

  /**
   * Where the run stands: the function, the pc of the next order, whether a mark covers that order, and whether one
   * that stops the run before it does (any but a fn's mark over a call, which stops it once the call has run).
   */
  where(): { readonly fn: CompiledFn; readonly at: At; readonly marked: boolean; readonly stops: boolean } {
    const st = this.state
    const f = this.place(st.fn)
    const at = { fn: f, pc: st.pc }
    const covered = this.covered[f]?.[st.pc] ?? 0
    return { fn: this.code.fns[f]!, at, marked: covered > 0, stops: covered > (this.callMarks[f]?.[st.pc] ?? 0) }
  }

  /** What the run wrote since this was last asked, each stretch of bytes in one piece. */
  take(): NoirOut[] {
    this.joinBytes()
    const out = this.out
    this.out = []
    return out
  }

  /** Puts the bytes written since the last line into `out` as one piece. */
  private joinBytes(): void {
    const parts = this.bytes
    if (parts.length === 0) return
    this.bytes = []
    let bytes = parts[0]!
    if (parts.length > 1) {
      bytes = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
      let at = 0
      for (const p of parts) {
        bytes.set(p, at)
        at += p.length
      }
    }
    this.out.push(Object.freeze({ fd: 1, bytes }))
  }

  /** Starts a way of going on. */
  going(way: Way, limit?: number): Going {
    const depth = this.state.depth
    return { way, depth, floor: depth, limit: limit ?? (way === 'go' ? Infinity : STEP_MAX), taken: 0, orders: 0 }
  }

  /**
   * One turn of a way: at most `quantum` steps for go and an eighth of that for the ways that run one order a resume,
   * about twice TURN_OUT characters of output and TURN_PIECES pieces of input, then `going`; or where it stopped.
   * Never throws past the run: a throw out of here is the caller's internal error.
   */
  turn(g: Going): Stopped {
    const st = this.state
    const from = st.steps
    const most = g.way === 'go' ? this.quantum : this.orderQuantum
    let queued = 0
    let pieces = 0
    /** Where the call the last order made entered a fn, when a fn's mark covered that call. */
    let entered: At | null = null
    for (;;) {
      if (this.outcome !== null) return this.finalStop()
      if (entered !== null) return { kind: 'mark', at: entered, entry: true }
      if (g.orders > 0) {
        const w = this.where()
        if (w.stops) return { kind: 'mark', at: w.at, entry: false }
        if (this.arrived(g, w.at)) return { kind: 'arrived' }
      }
      if (g.taken >= g.limit) return g.way === 'go' ? { kind: 'arrived' } : { kind: 'still' }
      const used = st.steps - from
      if (used >= most || queued >= TURN_OUT || pieces >= TURN_PIECES) return { kind: 'going' }
      const w = this.where()
      const before = st.steps
      let r
      if (g.way === 'go' && !w.marked) {
        r = resume(this.input, st, Math.min(most - used, g.limit - g.taken), queued)
      } else {
        // One order: the mark that covers it, if one does, is lifted for it and written again after.
        const code = this.own[w.at.fn]!.code
        const depth = st.depth
        if (w.marked) code[w.at.pc] = this.code.fns[w.at.fn]!.code[w.at.pc]!
        try {
          r = resume(this.input, st, 1, queued)
        } finally {
          if (w.marked) code[w.at.pc] = BREAK
        }
        // A read that waited for input did not run (vm.ts gave its step back): it runs again once more is given.
        if (r.input !== true) {
          g.orders++
          // A fn's mark covered the call this order made: the run stops where it entered the fn, before its first
          // order.
          if (st.depth > depth && (this.callMarks[w.at.fn]?.[w.at.pc] ?? 0) > 0) entered = this.where().at
        }
      }
      g.taken += st.steps - before
      if (st.depth < g.floor) g.floor = st.depth
      if (g.way === 'go' && st.steps !== before) g.orders++
      // Bytes wait in `bytes` until a line or the take, so an order-a-resume way that writes a byte an order hands on
      // one piece a turn, not one a byte.
      for (const o of takeWritten(this.input.file)) {
        if ('bytes' in o) {
          queued += o.bytes.length
          this.bytes.push(o.bytes)
        } else {
          queued += o.text.length + 1
          this.joinBytes()
          this.out.push(o)
        }
      }
      if (r.paused === true || r.mark === true) continue
      // The run waits for more of its input: the next piece, or its end, and the read runs again.
      if (r.input === true && this.feed()) {
        pieces++
        continue
      }
      // A run that was given the end of its input never waits for more: the input stop is a failure if it comes.
      this.settle(r.input === true ? 'internal error: the run asked for input after its end' : r.error, r.fault, r.exit)
    }
  }

  /** Gives the run the next INPUT_PIECE bytes of its input, or its end after the last; false once the end was given. */
  private feed(): boolean {
    if (this.closed) return false
    const file = this.input.file.input
    if (this.fed < this.given.length) {
      const to = Math.min(this.given.length, this.fed + INPUT_PIECE)
      file.give(this.given.subarray(this.fed, to))
      this.fed = to
    } else {
      file.give(null)
      this.closed = true
    }
    return true
  }

  /** Whether a step, over, out or order has arrived where it was going, the run standing before the order at `at`. */
  private arrived(g: Going, at: At): boolean {
    const depth = this.state.depth
    switch (g.way) {
      case 'order': return true
      case 'step': return this.code.stopsAt(at.fn, at.pc)
      case 'over': return depth <= g.floor && this.code.stopsAt(at.fn, at.pc)
      case 'out': return depth < g.depth
      default: return false
    }
  }

  private settle(error: string | undefined, fault: NoirFault | undefined, exit: number | undefined): void {
    this.outcome = error === undefined ? Object.freeze({ kind: 'ended', status: exit ?? 0 }) : failedStop(this.code.parts, this.state, error, fault)
  }

  private finalStop(): Stopped {
    const f = this.outcome!
    return f.kind === 'ended' ? { kind: 'ended', status: f.status } : f.kind === 'failed' ? { kind: 'failed', shown: f.shown } : { kind: 'going' }
  }

  /**
   * The first `most` (at least 1) of the open calls, innermost first: the function and the line of each (for the
   * innermost, the line it stands on). `depth + 1` calls are open in all; only those asked for are read, so a word that
   * shows a few of a deep recursion's calls never reads the rest.
   */
  calls(most: number): { readonly fn: CompiledFn; readonly line: number }[] {
    const st = this.state
    const f = this.place(st.fn)
    const calls = [{ fn: this.code.fns[f]!, line: this.final?.kind === 'failed' ? this.final.line : this.code.lineAt(st.fn, st.pc) }]
    for (let k = 0; k < st.depth && calls.length < most; k++) {
      const c = openCall(st, k)
      calls.push({ fn: this.code.fns[this.place(c.caller)]!, line: lineUpTo(c.caller, c.pc) })
    }
    return calls
  }

  /**
   * The order the run stands before, as cnslist lists it (from the program's own code, never the marked copy), cut
   * after SHOWN_TEXT characters: a print of thousands of values names thousands of types.
   */
  nextOrder(): string {
    const w = this.where()
    const fns = this.code.parts.compiled.fns
    return orderAt(w.fn, w.fn.code, w.at.pc, (i) => fns[i], SHOWN_TEXT)
  }

  /**
   * The innermost frame's named locals that hold their value where the run stands, each name once (the innermost
   * declaration). A row holds its value from `from` up to its end: `to`, or, for a local of the fn's body itself, the
   * end of the closing brace's RET at `to` (a block nested in the body has ended there). A stopped run stands before
   * the order at pc: a row holds there when from <= pc < end. A failed run's pc is past the failing order's start s,
   * inside that order or just after it (vm.ts RunState), and a row's from and end are order boundaries, so
   * from < pc <= end holds exactly when from <= s < end: the rows that held a value at the failing order, the last
   * order of its block among them (and the body's own locals when the closing brace's RET failed).
   */
  locals(): Named[] {
    const st = this.state
    const live = this.live()
    // Each name's latest start, found in one pass: a fn may hold thousands of rows, and a scan of every row for every
    // row would hold the page.
    const latest = new Map<string, number>()
    for (const l of live) if (l.from > (latest.get(l.name) ?? -1)) latest.set(l.name, l.from)
    const named: Named[] = []
    for (const l of live) if (latest.get(l.name) === l.from) named.push({ name: l.name, ty: l.ty, cell: st.fp + l.slot })
    return named
  }

  /** The rows of the running fn's locals table that hold their value where the run stands (see locals). */
  private live(): LocalEntry[] {
    const pc = this.state.pc
    const table: readonly LocalEntry[] = this.code.fns[this.place(this.state.fn)]!.locals ?? []
    const failed = this.outcome?.kind === 'failed'
    // A local of the fn's body itself holds through the closing brace's RET at `to`, two words long.
    const end = (l: LocalEntry): number => (l.body ? l.to + 2 : l.to)
    return table.filter((l) => (failed ? l.from < pc && pc <= end(l) : l.from <= pc && pc < end(l)))
  }

  /** The program's globals, in the order written. */
  globals(): Named[] {
    return this.code.parts.compiled.globals.map((d) => ({ name: d.name, ty: d.ty, cell: d.slot }))
  }

  /**
   * What `name` names where the run stands, as the program reads it there: the innermost of the running fn's locals
   * that hold a value (`locals`); but inside a query's `where`, a column of the query's table is in scope by its bare
   * name (types.ts query), so the name is that column at the row the `where` reads, where the query began after that
   * local was declared (the innermost such query); else a global of that name. Once the run has ended no fn is
   * running, and the name is only a global's.
   */
  variable(name: string): Named | undefined {
    const global = (): Named | undefined => this.globals().find((g) => g.name === name)
    if (this.outcome?.kind === 'ended') return global()
    const st = this.state
    let local: LocalEntry | undefined
    for (const l of this.live()) if (l.name === name && (local === undefined || l.from > local.from)) local = l
    // The start of the scope that gives the name so far: the local's first order, then a query's QNEXT.
    let start = local?.from ?? -1
    let named: Named | undefined = local === undefined ? undefined : { name, ty: local.ty, cell: st.fp + local.slot }
    for (const q of this.code.queriesOf(this.place(st.fn))) {
      if (q.pc <= start || st.pc < q.pc + 4 || st.pc > q.exit - 5) continue
      const c = COLUMNS.find((k) => k.table === q.table && k.name === name)
      if (c === undefined) continue
      const row = this.input.arena.i32[st.fp + q.row]!
      const col = column(st, c.id + 1)
      if (!(row >= 0 && row < col.len)) continue
      named = { name, ty: T[c.elem], cell: col.base + row }
      start = q.pc
    }
    return named ?? global()
  }

  /** A value as print shows it, or null past SHOWN_VALUE characters, worked out only that far (format.ts formatLine). */
  value(ty: Ty, cell: number): string | null {
    const st = this.state
    return formatLine([ty], cell, this.input.arena, st.fn.strs, (c) => column(st, c).len, SHOWN_VALUE)
  }

  /**
   * Element `i` of a value: its type and first cell; or `len`, the value's length, when i is past its end (the caller
   * names the index as it was typed); or the words of why the value has no elements.
   */
  element(ty: Ty, cell: number, i: number): { readonly ty: Ty; readonly cell: number } | { readonly len: number } | { readonly why: string } {
    if (ty.kind === 'col') {
      const c = column(this.state, this.input.arena.i32[cell]!)
      if (!(i < c.len)) return { len: c.len }
      return { ty: laneTy(ty), cell: c.base + i }
    }
    const n = ty.kind === 'array' ? ty.n : ty.kind === 'f32x4' || ty.kind === 'i32x4' || ty.kind === 'u32x4' ? 4 : ty.kind === 'u32x8' ? 8 : 0
    if (n === 0) return { why: `${typeText(ty)} has no elements` }
    if (!(i < n)) return { len: n }
    const elem = laneTy(ty)
    // The first element starts where the value does: a type thousands of arrays deep is not walked for it.
    return { ty: elem, cell: i === 0 ? cell : cell + i * tyWidth(elem) }
  }
}
