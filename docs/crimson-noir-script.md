# Crimson Noir Script: the console's typed, compiled language

This is the language the console's `noir` command runs (`MANUAL.md` says how to reach it). The implementation is
`src/07_Execute_Actions/terminal/noirscript/`: `lexer.ts`, `ast.ts`, `parser.ts`, `types.ts`, `compiler.ts`, `vm.ts`,
`intrinsics.ts`, `disasm.ts`, `format.ts`, `program.ts`, `input.ts`, `debug.ts` and `stepper.ts` (a program kept in a
file, and a run of one stepped through: "Programs in files" below), and `index.ts` (the public face), with the tests
`lexer.test.ts`, `parser.test.ts`, `types.test.ts`, `vm.test.ts`, `session.test.ts`, `fuzz.test.ts`, `airgap.test.ts`,
`resume.test.ts`, `lines.test.ts`, `program.test.ts`, `listing.test.ts` and `stepper.test.ts` beside them.
Nothing in that directory imports from outside it (the air gap the console keeps), and every type is defined there.
Where this text said less than the implementation had to decide, the decision is marked **pinned** here and held by
a test.

The language was called NoirScript until 14 November 2026. Only the name a person reads changed: the `noir` command,
the source folder and the type names in it (`NoirSession`, `NoirTables`) keep their spelling, and so does every rule
below.

Crimson Noir Script sits beside R0 (`repl.ts`, the Forth) as the console's second language: statically typed, compiled
to bytecode, run on a bounded VM over one contiguous memory arena (structure-of-arrays, 64-byte-aligned columns), with
128-bit and 256-bit lane types and branchless intrinsics, and read-only typed access to the city's SoA columns (crowd,
cars, kernel, frame) handed in by the host at run time. It is Turing complete (unbounded loops, recursion, addressable
arrays), deterministic (no clock, no randomness; f32 is true IEEE binary32 via Math.fround; i32/u32 wrap), and bounded
(steps, output, memory, call depth), and it never throws out of `run`. There is no JIT and no dynamic code generation:
the console forbids dynamic code; it is a bytecode VM.

A gentle way in: the console's `tutorial` lists ten short lessons in the language, each line of which
`lessons.test.ts` runs on this session, then six on the console's shell, whose lines it runs on the operating layer's
shell (`src/07_Execute_Actions/terminal/lessons.ts`, MANUAL.md "The console lessons").

## Public API (`index.ts`)
```ts
export interface NoirColumns { readonly n: number }               // every table has n (rows)
export interface NoirTables {
  readonly crowd: { readonly n: number; readonly x: Float32Array; readonly z: Float32Array }
  readonly cars:  { readonly n: number; readonly x: Float32Array; readonly z: Float32Array; readonly heading: Float32Array; readonly speed: Float32Array; readonly mode: Int32Array } // mode 0 ai, 1 player, 2 parked
  readonly kernel: { readonly law1: number; readonly law2: number; readonly law3: number; readonly flips: number; readonly shielded: boolean }
  readonly frame: { readonly fps: number; readonly ms: number; readonly p95: number }
}
export const EMPTY_TABLES: NoirTables     // every n 0, every array empty, every scalar 0/false
/** Writes the elite tier allows (absent: every write intrinsic fails with the host's reason). Each may throw: the message becomes the run's error. */
export interface NoirWrites {
  tune(key: string, value: number): number
  intent(car: number, throttle: number, brake: number, steer: number): boolean
  cull(density: number): number
  steer(feature: string, value: number): number
}
/** The first walk's exam (the host wires 07_Execute_Actions/onboarding/exam.ts; absent: every exam intrinsic fails with the host's reason). Each may throw: the message becomes the run's error. */
export interface NoirExam {
  verifyRing0(): number                             // a u32 seal over the live kernel; 0 when it does not hold
  spawnSubagents(n: number, role: string): number   // how many sub-agents are running, never how many were wished for
  unlockCity(seal: number, swarm: number): boolean
}
export interface NoirHost { tables(): NoirTables; readonly write?: NoirWrites; readonly locked?: string; readonly exam?: NoirExam; readonly noExam?: string }
// `locked`: the message a write intrinsic fails with when `write` is absent (default "elite tier locked");
// `noExam`: the message an exam intrinsic fails with when `exam` is absent (default "no first walk here").
export interface NoirLimits { readonly steps: number; readonly out: number; readonly cells: number; readonly depth: number }
export const LIMITS: NoirLimits        // { steps: 1_000_000, out: 16_384, cells: 262_144 (1 MiB of 32-bit cells), depth: 1_024 }
export const ELITE_LIMITS: NoirLimits  // { steps: 50_000_000, out: 65_536, cells: 4_194_304 (16 MiB), depth: 4_096 }
export const MAX_OPS_PER_TICK = 4096    // a sub-agent lane's gas for one tick (08_Swarm/lanes.ts)
export const LANE_LIMITS: NoirLimits   // { steps: MAX_OPS_PER_TICK, out: 256, cells: 65_536 (256 KiB), depth: 32 }
export type NoirFault = 'gas' | 'bounds' | 'memory' | 'depth' | 'output'   // the bound that ended a run, when one did
export interface NoirResult { readonly out: string[]; readonly error?: string; readonly steps: number; readonly defined: readonly string[]; readonly fault?: NoirFault } // defined: fns and globals this line declared
export class NoirSession {
  constructor(limits?: NoirLimits, opts?: { tableRoom?: boolean })
  /** Compiles and runs one line (may hold several statements and newlines). Never throws. */
  run(source: string, host?: NoirHost | null, limits?: NoirLimits): NoirResult   // limits are made sane first (see Session)
  /** Compiles only and returns the bytecode listing (or the compile error as `error`). */
  asm(source: string): NoirResult
  /** Forgets every function and global and zeroes memory. */
  reset(): void
  /** The language: keywords, types, tables, intrinsics, then user fns and globals in order of definition. */
  words(): string[]
}
export const KEYWORDS: readonly string[]; export const TYPE_NAMES: readonly string[]; export const INTRINSIC_NAMES: readonly string[]
export function f32Text(x: number): string   // shortest decimal that round-trips through Math.fround (see Printing)
// A program kept in a file (program.ts; see Programs in files):
export const MAX_SOURCE = 32_768        // the most characters compileProgram takes
export const FILE_LIMITS: NoirLimits   // { steps: 100_000_000, out: Number.MAX_SAFE_INTEGER (no cap), cells: 262_144, depth: 1_024 }
export function compileProgram(source: string, name: string): NoirCompiled   // the whole file, or its first error
export type { NoirCompiled, NoirListing, NoirOut, NoirProgram, NoirRun, NoirStart, NoirStop } from './program.ts'
// NoirProgram.listing(plain): the orders it compiled to as lines, `noir asm`'s when plain ("Listing one: cnslist")
// Stepping through a run (stepper.ts and debug.ts; see "Stepping through one: cnsdebug"):
export function startStepper(program: NoirProgram, opts: NoirDebugStart): NoirStepper   // never throws
export type { NoirDebugStart, NoirStepper, NoirStepperTurn } from './stepper.ts'
// NoirStepper: start(), word(line), more() -> NoirStepperTurn { out, going, done }; status; steps
```

## Lexical structure (`lexer.ts`)
- Whitespace and comments (`// to end of line`, `/* ... */` non-nesting) separate tokens.
- Integer literals: decimal `42`, hex `0xFF`, binary `0b1010`, with `_` separators allowed between digits (each `_`
  has a digit on both sides: `1_`, `1__0`, `0x_F` and `1._5` are "malformed ... literal"); suffix `u`
  makes a u32 literal (`7u`, `0xFFu`). A decimal literal above 2^32-1 is a lexical error; above 2^31-1 unsuffixed
  is a type error unless it adopts u32 (below).
- Float literals: `1.5`, `2.`, `.5` is NOT allowed, `1e3`, `2.5e-2`, optional suffix `f` (`1.0f`). Always f32.
- Identifiers `[A-Za-z_][A-Za-z0-9_]*`. Strings `"..."` with escapes `\n \t \" \\`, used only as arguments to
  `print`/`println`, the host write intrinsics (`tune`, `steer`) and the exam's `spawn_subagents` (its role), and in a
  program file to `eprint`/`eprintln` as well; a string anywhere else is a type error. Its message names only the
  first four ("a string can only be an argument of print, println, tune or steer") and stays as it is, since what a
  noir line gives does not change.
- Keywords: `fn let mut if else while for in loop break continue return true false as query where`.
  Types: `i32 u32 f32 bool void f32x4 i32x4 u32x4 u32x8 col`.
- Operators/punctuation: `+ - * / % & | ^ ~ ! << >> == != < <= > >= && || = += -= *= /= %= &= |= ^= <<= >>= -> .. ..= . , ; : :: ( ) { } [ ]`.
- Each token carries line and column (1-based). Lexical errors: "1:5: unexpected character '@'", "unterminated string",
  "integer literal too large".

## Grammar (`parser.ts`, a Pratt parser for expressions; recursive descent for statements)
```
program   := item* ;  item := fnDecl | statement
fnDecl    := 'fn' IDENT '(' params? ')' ( '->' type )? block          // top level only; body returns `type` (void if omitted)
params    := IDENT ':' type ( ',' IDENT ':' type )*
type      := 'i32' | 'u32' | 'f32' | 'bool' | 'void' | 'f32x4' | 'i32x4' | 'u32x4' | 'u32x8'
           | '[' type ';' INT ']'                                     // fixed-size array of scalar or vector type, INT >= 1, <= 1_048_576
           | 'col' '<' ('f32'|'i32'|'u32') '>'                        // a host column (read-only), never an array element
statement := letStmt | assign | ifStmt | whileStmt | loopStmt | forStmt | 'break' ';' | 'continue' ';'
           | 'return' expr? ';' | block | expr ';'
letStmt   := 'let' 'mut'? IDENT ( ':' type )? '=' expr ';'
assign    := lvalue ( '=' | '+=' | '-=' | '*=' | '/=' | '%=' | '&=' | '|=' | '^=' | '<<=' | '>>=' ) expr ';'
lvalue    := IDENT | IDENT '[' expr ']'                                // array element or vector lane of a mutable variable
ifStmt    := 'if' expr block ( 'else' ( ifStmt | block ) )?           // condition type bool; no parentheses needed
whileStmt := 'while' expr block ;  loopStmt := 'loop' block
forStmt   := 'for' IDENT 'in' expr ( '..' | '..=' ) expr block        // bounds i32 or u32 (same type); the variable is immutable in the body
block     := '{' statement* '}'
expr      := Pratt. Binding power, lowest first:
             1 `||`   2 `&&`   3 `== !=`   4 `< <= > >=`   5 `|`   6 `^`   7 `&`   8 `<< >>`   9 `+ -`   10 `* / %`
             11 prefix `- ! ~`   12 `as` type (postfix, left-assoc)   13 postfix: call `f(args)`, index `a[e]`, field `e.name`, method `e.len()`
primary   := INT | FLOAT | STRING | 'true' | 'false' | IDENT | '(' expr ')'
           | '[' expr ';' INT ']'                                      // array filled with a value (array literal form 1)
           | '[' expr ( ',' expr )* ']'                                // array literal form 2 (all same type)
           | 'query' IDENT 'where' expr                                 // see Tables
           | 'if' expr block 'else' block                               // if-expression: both blocks end in an expression of the same type
```
A block used as an expression ends with an expression without `;`. Blocks as statements may end that way too (value
discarded) only when the type is void; otherwise it is an error "value not used: end it with ';'". Keep it simple:
only `if` expressions and fn bodies use block values; a fn body whose last statement is an expression without `;`
returns it.
Parse errors: "2:14: expected ';' after statement, got '}'", "expected expression", "unexpected 'else'".

## Static typing (`types.ts`)
- Every expression has one type from: i32 u32 f32 bool void str f32x4 i32x4 u32x4 u32x8 [T;N] col<T> (str only for
  literals). No implicit conversions. `as` casts between i32/u32/f32 and bool->i32/u32 (0/1); f32->int truncates
  toward zero and SATURATES (NaN -> 0; like a saturating conversion); i32<->u32 reinterpret bits; int->f32 rounds to
  nearest f32. Vectors cast lane-wise between f32x4/i32x4/u32x4 (same rules); u32x8 casts only to u32x8.
- Literal adoption: an UNSUFFIXED integer literal takes the type of the other operand of a binary operator, the
  declared type of a `let x: T =`, a parameter's type, or a return type when that type is u32 (literal must be
  >= 0) or f32 (any integer literal); **pinned**: also the type of the typed elements beside it in an array literal
  (`[1, 2.0]` is `[f32; 2]`) and of the other arm of an if-expression, through an else-if chain in either direction.
  Otherwise it is i32. A float literal is always f32. So `let a: f32 = 2;` ok,
  `x_f32 * 2` ok, `7u + 1` ok (u32), `1 + 1.5` ok (f32), `let k: u32 = -1;` error "literal -1 does not fit u32".
- Arithmetic `+ - * / %` on i32/u32/f32 and on vectors lane-wise (same type both sides); `%` on floats is fmod
  (JS `%`). Bitwise `& | ^ ~ << >>` on i32/u32 and on i32x4/u32x4/u32x8; shift count is the same type as the left
  side (or an adopted literal) and is masked to 5 bits like hardware; `>>` is arithmetic for i32/i32x4, logical for
  u32/u32x4/u32x8. Comparisons on scalars give bool; `== !=` also on bool. `&& || !` only on bool (short-circuit).
  Unary `-` on i32/f32 and f32x4/i32x4 (not u32). Vector comparisons are intrinsics (below), never operators.
- Index `a[i]`: a is [T;N] or col<T> or a vector; i is i32 or u32 (adopted literal ok); bounds-checked at run time.
  `a.len()` -> i32 for arrays/cols/vectors (4 or 8).
- Field access `.x .y .z .w` on 4-lane vectors (lanes 0..3) as read-only sugar for `v[0..3]`.
- `let` without `mut` is immutable (assignment is "cannot assign to immutable 'x'"); array elements and vector
  lanes are assignable only on `mut` variables. Shadowing allowed in inner blocks; redeclaring in the same block is
  an error. Variables must be declared before use. A `for` variable is immutable. **Pinned**: a fn's body is its
  parameters' block and a for loop's body is its variable's block, so `fn f(a: i32) { let a = 2; }` redeclares.
- Functions: top level only, must be declared with full signatures; calls check arity and each argument type;
  recursion and mutual recursion allowed within a line (two passes: collect signatures, then check bodies); a fn
  from an earlier line of the session may be called; redefining a fn or a global in a later line replaces it for the
  code of later lines only. **Pinned**: the session's function table only grows and a redefined global is a new
  cell, so a fn compiled on an earlier line keeps the callees and globals it was compiled against (after
  `fn f() -> i32 { 1 }`, `fn g() -> i32 { f() }` and `fn f() -> i32 { 2 }` on three lines, `print(f(), g());` prints
  `2 1`). Arrays and vectors are passed by VALUE (copied); cols by reference (read-only).
  A non-void fn must return on every path ("missing return in fn 'f' -> i32"); `return;` only in void fns.
- Globals: a top-level `let` persists in the session (name, type, mutability, value). Top-level `let mut` may be
  assigned by later lines. **Pinned**: a table name or an intrinsic name cannot be declared in any scope, and a name
  is a fn or a variable, never both ("'f' is a fn and cannot be declared", "'h' is a variable and cannot be a fn").
- Unused values: an expression statement whose type is not void is an error unless it is a call ("value not used").
- `print(args...)` / `println(args...)`: any types (str literals allowed); print joins with one space and ends the
  line; println is the same (keep both for ergonomics; both end with a newline). `print()` prints an empty line.
- Errors carry `line:col:` and a clear message. Every type error names both types where two are involved
  ("type mismatch: i32 + f32 (use 'as f32' or 'as i32')"). **Pinned** positions: an error about a value points at
  the expression's first token, except a binary operation or a cast, which point at the operator; an error about a
  field, method or declared name points at that name.

## Tables (the city's SoA columns) and `query`
Identifiers `crowd`, `cars`, `kernel`, `frame` are built-in tables (reserved; cannot be declared). Field access:
`crowd.n: i32`, `crowd.x: col<f32>`, `crowd.z`, `cars.n`, `cars.x cars.z cars.heading cars.speed: col<f32>`,
`cars.mode: col<i32>`, `kernel.law1 .law2 .law3 .flips: i32`, `kernel.shielded: bool`, `frame.fps .ms .p95: f32`.
`let xs = crowd.x;` binds a col<f32> (reference; reads only). A col may be a fn parameter (`fn f(xs: col<f32>)`).
**Pinned**: a col is the column's name, one cell the VM resolves against each run's snapshot, so a col bound on an
earlier line reads the current snapshot (empty under a null host), a fn may return one, an if-expression may choose
one, and a col global whose `let` never ran names no column (`col<f32>[0]`).
The tables are read ONCE at the start of a run from `host.tables()` (null host -> EMPTY_TABLES) and copied into the
arena as 64-byte-aligned columns (so a run is a consistent snapshot and a Float32Array the host hands over is never
written; copy into the arena with `set`). If the copies do not fit the arena, the run fails "memory exhausted".
`query T where <expr>` : T is a table name; inside <expr> the table's columns are in scope by their bare names as
scalars for the current row (`x`, `z`, `speed`, `mode`, ...; `n` is not) and so is everything else in scope; the
expression must be bool; the value is the i32 count of rows where it is true. **Pinned**: a row costs the steps of
its where expression plus three (the loop's own instructions).
`load_f32x4(col, i)` (and `load_i32x4`, `load_u32x4`, `load_u32x8`) read 4 (8) consecutive lanes from a column
starting at i; lanes past the end read as 0 (no error) so a loop can stride by 4 over any length.

## Intrinsics (`intrinsics.ts`; one table drives the checker, the compiler and the VM; INTRINSIC_NAMES exports it)
Scalars: `min(a,b) max(a,b) abs(a) clamp(x,lo,hi)` on i32/f32/u32 (abs not u32); `sqrt floor ceil trunc` f32
(sqrt = Math.fround(Math.sqrt(x)): correctly rounded for f32); `select(mask: u32, a, b)` on i32/u32/f32 where mask
is 0 or 0xFFFFFFFF (bitwise: b ^ ((a ^ b) & mask) on the bit patterns; for f32 operate on the bits via the arena
views so it is branchless and exact); `mask(b: bool) -> u32` (0 or 0xFFFFFFFF); `popcount(u32) clz(u32) ctz(u32)
rotl(u32, u32) rotr(u32, u32)` -> u32; `morton2(x: u32, y: u32) -> u32` (interleave the low 16 bits, x in the even
bits) and `demorton2x(m) demorton2y(m)`; `fmin fmax` not needed (min/max on f32 propagate NaN like Math.min).
Vectors: constructors `f32x4(a,b,c,d) i32x4(...) u32x4(...) u32x8(8 args)`, `splat_f32x4(x) splat_i32x4 splat_u32x4
splat_u32x8`; lane-wise `min max abs(f32x4,i32x4) sqrt(f32x4) select(mask: u32x4|u32x8, a, b)` (mask lanes
0/0xFFFFFFFF; for f32x4 select takes a u32x4 mask); comparisons `vlt(a,b) vle vgt vge veq vne` for f32x4/i32x4/u32x4
-> u32x4 and for u32x8 -> u32x8; horizontals `hsum(v)` (f32x4->f32 summing lanes 0+1+2+3 in order with fround after
each add; int vectors -> their scalar type, wrapping), `hmin hmax`; `any(mask) all(mask)` -> bool for u32x4/u32x8;
`load_*` above; `store` is not needed (write lanes with `v[i] = x` on a mut vector, or write arrays).
Host: `tune(key: str, v: f32) -> f32`, `intent(car: i32, throttle: f32, brake: f32, steer: f32) -> bool`,
`cull(density: f32) -> f32`, `steer(feature: str, v: f32) -> f32`. Without `host.write` these fail at RUN time with
`host.locked ?? 'elite tier locked'` as the error (they still type-check and compile, so `asm` works).
Exam: `verify_ring0() -> u32`, `spawn_subagents(n: i32, role: str) -> i32`, `unlock_city(seal: u32, swarm: i32) -> bool`
(the first walk's exit program, which ends the walk from any stage: `let seal = verify_ring0(); let swarm = spawn_subagents(24, "sim2real_workplaces");
unlock_city(seal, swarm);`, three lines on one session or one). Without `host.exam` these fail at RUN time with
`host.noExam ?? 'no first walk here'`. The results are coerced to their lanes (a seal `>>> 0`, a count `| 0`, an
unlock by truthiness). Neither surface opens the other: an exam is no write, and the console hands the exam over
with or without the elite tier.
Overload resolution is by argument types; a mismatch names the signatures: "min: no form takes (i32, f32)".

## Bytecode and VM (`compiler.ts`, `vm.ts`)
- One `ArrayBuffer` arena of `limits.cells * 4` bytes with `Float32Array`, `Int32Array`, `Uint32Array` views over the
  SAME buffer (so f32 is exact binary32 and `select` on f32 works on bits). Layout (cells): [globals][session arrays and
  table copies, 64-byte aligned][frames + operand stack, growing up]. Vectors occupy 4 or 8 consecutive cells; arrays
  N*width cells. Locals are cells in the frame. A value on the operand stack is 1, 4 or 8 cells by type (a col is 1).
  Globals may fill three quarters of the arena; the last quarter is for the tables and the frames. **Pinned**: a line
  run with larger limits grows the arena for good (so every global stays reachable), but any line adds globals and
  uses frames only within its own limits' cells, so the larger arena is not a larger allowance for the lines after it.
- Bytecode is an `Int32Array` per function with typed opcodes (ADD_I32, ADD_U32, ADD_F32, LT_U32, SELECT, ...),
  operands inline; an arithmetic opcode's first operand is its lane count (1, 4 or 8), so the listing shows ADD_F32
  over four lanes as ADD_F32X4. A constant (an integer, a bool, or an f32 as its bit pattern) is inline in PUSH; each
  function has a pool of its strings, which travel as pool indices, and a pool of the types `print` formats. Each
  function, and a line's top-level code (`<main>`), is a `CompiledFn` with its own code, pools, param cells, frame
  size, operand-stack ceiling and return width, and CALL names its callee by index in the session's function table
  (which only grows: see Functions above). Calls push a frame; `limits.depth` frames at most ("stack overflow (depth
  1024)"). Each executed instruction is a step (a vector op is one step); **pinned**: an instruction that moves w
  cells (an array load, store, fill, copy or return) costs w / 16 steps more, taken before the move, so the budget
  bounds the work and a run never exceeds it; past `limits.steps` -> "step budget exhausted (1000000)". `a.len()`
  builds no pure receiver (a name or a literal), but any other receiver runs (its calls, its bounds checks).
- Division/modulo by zero on integers -> "division by zero"; floats follow IEEE. i32 ops wrap (`| 0`, `Math.imul`),
  u32 ops wrap (`>>> 0`), f32 ops round through `Math.fround` after EVERY operation (never fuse two).
- Out-of-bounds index -> "index 9 out of bounds (len 8)". Output beyond `limits.out` characters -> "output limit
  exhausted (16384)". Arena exhausted -> "memory exhausted".
- A bound that ends a run is named in `fault` too: `gas` (the step budget, in the loop or before a move it cannot
  cover), `bounds` (an index into an array, a vector or a column), `memory` (the arena, at compile time or at a call
  or a table copy), `depth` (the frames), `output` (the cap). A division by zero, a type error, a host write that
  refused and a host whose `tables()` threw carry no `fault`: they are errors, not bounds. The lane runner
  (08_Swarm/lanes.ts) isolates a lane on a fault and keeps it on an error.
- After an error the session stays usable: globals and fns survive; the operand stack and frames are discarded.
- The compiler emits straight-line code for `select`/`mask` (no branch); `&& ||` branch (short-circuit by definition).
- `disasm.ts`: one line per instruction `0012  ADD_F32X4` / `0013  CALL fib 1` / `0007  JMP_IF_NOT 0021`, plus a header
  per function; `asm()` returns these lines as `out`. `annotate` lists a program file's function with its line table
  read out, a note before each stretch of a line's code (`cnslist`: "Listing one: cnslist"). `orderAt` gives the one
  line of the order at a pc, as the listing reads it (`cnsdebug`'s `here`).

## Printing (`format.ts`)
- i32/u32 decimal; bool `true`/`false`; f32 via `f32Text`: the shortest `toPrecision(p)` for p in 1..9 whose
  `Math.fround(Number(text))` equals the value, written as JS writes a number (`0.1`, `2`, `1.5`; **pinned**: exponent
  form below 1e-6 and from 1e21, `1e-7`, `3.4028235e+38`), `NaN`, `inf`, `-inf`; vectors `f32x4(1, 2.5, 0, -1)`,
  `u32x8(...)`; arrays `[1, 2, 3]` (more than 64 elements: the first 64 then `, ... (N more)`); cols `col<f32>[n]`
  with the column's length in this run's snapshot; str as written (escapes decoded).

## Session (`index.ts`)
- `run(source)`: lex, parse, check against the session's env (its fns, globals, the tables, the intrinsics),
  compile, then run top-level statements in order; items of the line are installed in the session only if the WHOLE
  line compiles (a bad line installs nothing). A run-time error keeps the fns and globals declared by the line
  (they compiled) but reports the error. `defined` lists the names.
- `words()` order: KEYWORDS, TYPE_NAMES, table names, INTRINSIC_NAMES, then user fns and globals in definition order.
- Limits (the constructor's and a `run`'s) are made sane before use: a field that is missing or not a finite number
  falls back to the session's (NaN is not "no budget"), negatives become 0, cells are capped at 16,777,216 (64 MiB)
  and depth at 1,048,576; an arena the machine cannot give is "memory exhausted". A host write that calls `run` on
  the same session while a line runs gets `error: "session busy: a host write re-entered run()"` and installs
  nothing. A host `write` that is not an object (null, say) is no write surface: the locked message.
- `LANE_LIMITS` are a sub-agent lane's: `MAX_OPS_PER_TICK` (4,096) steps a tick, 256 characters of output, 65,536
  cells of room for globals and frames, and 32 frames. The city's columns are copied into the lane's own arena each
  tick, below that room: a lane's session is made with `{ tableRoom: true }`, which grows the arena to hold the tables
  (60,000 people are 120,000 cells of columns) and never the room, so a lane reads the city and never another lane's
  arena. One session per lane: a global of one lane is unknown to another.
- No `console.log` anywhere. Nothing async.

## Programs in files
A program can also be kept in a file and run by `cns`, a program in `/bin` of the console's operating layer
(`docs/console-operating-layer.md`). `program.ts` compiles and runs it, `input.ts` holds its input and the number
grammar its arguments share, and `src/07_Execute_Actions/terminal/cnsbin.ts` is `cns` itself, which joins the language
to the layer's programs: neither folder imports the other. `cnslist`, beside it, lists the orders a file compiles to,
and `cnsdebug` steps through a run of one (`debug.ts` and `stepper.ts` hold its runs and its words). `man cns`,
`man cnslist`, `man cnsdebug` and `man noir` are the pages. In the examples, `$ ` starts a line typed at the prompt and
the lines under it are what the terminal shows, both outputs in the order they come. `cnsbin.test.ts` types every
example of this section, in order, into one console with the layer and no city (every table empty, as in the console
alone), and compares what it shows with what is written here.

### Two surfaces, one language
A `noir` line is compiled on the *line surface*, and a file on the *file surface*: the same language with the words
below added. The line surface has not changed for files: a noir line gives the output, errors, steps, faults and
`noir asm` listing it gave before files existed, which the golden digest in `fuzz.test.ts` holds, and `words()`
still lists the same 81 names. Every word a file adds belongs to files alone; on a noir line each is an ordinary
name, as it always was:

```console
$ noir exit(1);
noir: 1:1: unknown fn 'exit'
$ noir let exit = 3; print(exit);
3
$ echo 'exit(300);' > e.cns; cns e.cns; echo $?
44
```

A file is checked and compiled whole, in an environment of its own, before anything runs: a file with an error
anywhere never starts, and a fn may be called above the line that declares it. A first line that starts with `#!`
is read as an empty line (its line end kept), so the lines below keep their numbers and a file whose first line is
`#!/bin/cns` runs by its name once it may be run (`chmod +x`); a `#` anywhere else is the lexer's
`unexpected character '#'`. The kernel passes the words of that line, so `#!/bin/cns -s 50000000` sets the budget.

```cns sum.cns
#!/bin/cns
// sum: adds its arguments, or the numbers on its input
let mut total = 0;
if arg_count() > 0 {
  for i in 0..arg_count() { total += arg_i32(i); }
} else {
  while has_input() { total += read_i32(); }
}
print(total);
if total > 100 { exit(3); }
```

```console
$ cns sum.cns 1 2 3
6
$ seq 100 | cns sum.cns; echo $?
5050
3
$ mkdir -p ~/bin; cp sum.cns ~/bin/sum; chmod +x ~/bin/sum; sum 4 5
9
```

Each run starts afresh, with an arena of its own: it shares no memory with the console's noir session or with
another run, so a program never sees what a noir line defined, and a noir line never sees what a program defined.

```console
$ noir let x = 7;
$ echo 'print(x);' > x.cns; cns x.cns; echo $?
x.cns:1:7: unknown name 'x'
    print(x);
          ^
2
```

### The words only a file has
| word | gives |
|---|---|
| `arg_count() -> i32` | how many arguments it has: the words after the file (never `cns` or the file's own name) |
| `arg_i32(i: i32) -> i32` | argument i (from 0) as an i32: `[+-]?[0-9]+` within i32, so `+5` is one and `0x10` is not |
| `arg_f32(i: i32) -> f32` | argument i as a decimal float (`1.5`, `-2e3`, `.5`) rounded to f32; refused if not finite |
| `exit(status: i32)` | ends the run with status & 255; what it wrote before is kept |
| `eprint(...)`, `eprintln(...)` | `print`'s format, to the error output |
| `put_byte(b)` | writes the byte b & 255 to the output (b an i32 or a u32) |
| `read_byte() -> i32` | the next byte of the input, 0 to 255; -1 at its end |
| `has_input() -> bool` | skips whitespace (a space or a byte from 9 to 13), then whether a byte is left |
| `read_i32() -> i32`, `read_f32() -> f32` | the next word of the input, at most 64 bytes, by the arguments' grammar |

`print` and `println` write lines to the output, as on a line, and everything a program writes reaches its outputs in
the order it wrote it. An argument index outside the arguments fails as an array index does (`index 5 out of bounds
(len 2)`). A read that finds no word before the end of the input fails with `input ended`, a word that is not a
number with `input word is not an i32: 'x'` (or `an f32`), a word over 64 bytes with `input word too long (the most is
64 bytes)`, and an argument with `argument 1 is not an i32: 'x'` (or `an f32`).

```cns upper.cns
// upper: copies its input to its output, with a to z made A to Z
loop {
  let b = read_byte();
  if b < 0 { break; }
  if b >= 97 && b <= 122 { put_byte(b - 32); } else { put_byte(b); }
}
```

```cns mix.cns
print(1);
eprintln(2);
print(3);
```

```console
$ echo 'quiet streets at night' | cns upper.cns
QUIET STREETS AT NIGHT
$ cns mix.cns
1
2
3
$ cns mix.cns 2>/dev/null
1
3
```

### Running one: `cns`
`cns [-n] [-t] [-s steps] file [argument ...]` runs the file; `cns ... - [argument ...]` reads the program from the
input, and its own input is then empty. `-n` checks the file and runs nothing, `-t` writes `-- N steps --` to the
error output once the run has ended or failed, and `-s` sets the step budget, a whole number from 1 to 1,000,000,000.
Options stop at the file, so a program's own arguments may start with `-`. The steps are the language's: a source
that is also a noir line takes as many steps in a file as on the line, in turns or in one go.

```cns squares.cns
fn square(n: i32) -> i32 {
  n * n
}
let mut total = 0;
for i in 1..4 {
  print(i, square(i));
  total += square(i);
}
print(total);
```

```console
$ cns -t squares.cns
1 1
2 4
3 9
14
-- 91 steps --
```

The status a run ends with:

| status | when |
|---|---|
| 0 | it ran to its end |
| n & 255 | `exit(n)`, so `exit(256)` gives 0 and `exit(-1)` gives 255 |
| 1 | it failed while running, or the city's tables could not be read for it |
| 2 | nothing ran: a wrong call, or a file that could not be read, was a device, was too large, was not UTF-8 or did not compile |
| 130, 143, 141 | Ctrl+C, `stop`, and a closed pipe: the kernel's own statuses, as for any program |

### Errors that point at the line
Messages name the file as it was given, by its full path when a `#!` file runs by its name, and as `(standard input)`
for `cns -`. A file that does not compile gives `NAME:L:C:` and the checker's message, the source line after four spaces
(each tab shown as one space) and a caret under the column; a source line over 120 characters (code points) is not
shown, and the caret is left out when a character that is not printable ASCII (a tab aside) comes before the column,
since its width on the screen is not known. An error at the end of the input, in a file that ends in a line end or in
blank lines, is placed at the end of its last line that is not blank. A failure while running gives `NAME:L:` and the
language's message (`division by zero`, `memory exhausted`, `stack overflow (depth 1024)`, a bound or one of the
messages above), on the line where the failing statement starts (or its block tail, or its `else if`: a statement that
goes on over more lines is named by its first line, whichever of them the failing part is on), that source line, and the
calls that led there, innermost first: `  in fn F, called from NAME:L`, named by the line the calling statement starts
on, at most eight, then `  ... and N more`.

```cns bad.cns
#!/bin/cns
// bad: names something it never declared
print(nope);
```

```cns walls.cns
fn third(xs: [i32; 3], i: i32) -> i32 {
  // the element at i
  xs[i]
}
let xs = [10, 20, 30];
print(third(xs, 2));
print(third(xs, 3));
```

```cns spin.cns
loop { }
```

```console
$ cns bad.cns; echo $?
bad.cns:3:7: unknown name 'nope'
    print(nope);
          ^
2
$ cns walls.cns; echo $?
30
walls.cns:3: index 3 out of bounds (len 3)
      xs[i]
  in fn third, called from walls.cns:7
1
$ cns -s 1000 spin.cns; echo $?
spin.cns:1: step budget exhausted (1000)
    loop { }
1
```

### Listing one: `cnslist`
`cnslist [-p] file` reads a file and checks and compiles all of it as `cns` does, then prints the orders it compiled to
instead of running them; `cnslist -` reads the program from the input. Options go before the file, and a second file is
refused. Each function comes under the header `noir asm` gives it (its name, its parameter and return types, its frame
and its operand stack), the file's fns in the order written and then its top level, `<main>`, with an empty line between
two. A note, `; L  source`, comes before the first order of each stretch of code that the line table gives to line L:
the line's number and its text, without the blanks (spaces, tabs, carriage returns) at either end, each control
character left inside it (U+0000 to U+001F and U+007F to U+009F: a tab, a carriage return, a backspace, an escape) a
space, and cut after 120 code points with `...` added, so that on the screen a note always starts with its `; L`. The
table gives a statement's orders to the line it starts on, even when it goes on over more lines, and statements that
share a line share its note; but a block's tail expression and an `else if` each come under the line they start on, and
what follows a nested block (a loop's step and jump back, the jump past an `else`, the rest of the statement) comes
under the line of the statement or tail around it again. So one statement that holds a block can be listed under
several lines, and one line's code can come in more than one stretch. A fn's `RET` comes under its closing brace;
`<main>`'s comes under its last statement's line, or under the last `else if` when that statement is an `if` with one.
A first line that starts with `#!` is read as an empty one, as `cns` reads it, so the notes keep the file's line
numbers.

```console
$ cnslist squares.cns
fn square(i32) -> i32  frame 1 stack 2
; 2  n * n
0000  LOAD_LOCAL 0 1
0003  LOAD_LOCAL 0 1
0006  MUL_I32
; 3  }
0008  RET 1

fn <main>() -> void  frame 2 stack 2
; 4  let mut total = 0;
0000  PUSH 0
0002  STORE_GLOBAL 0 1
; 5  for i in 1..4 {
0005  PUSH 1
0007  STORE_LOCAL 0 1
0010  PUSH 4
0012  STORE_LOCAL 1 1
0015  LOAD_LOCAL 0 1
0018  LOAD_LOCAL 1 1
0021  LT_I32
0023  JMP_IF_NOT 0062
; 6  print(i, square(i));
0025  LOAD_LOCAL 0 1
0028  LOAD_LOCAL 0 1
0031  CALL square 1
0033  PRINT 2 i32 i32
; 7  total += square(i);
0037  LOAD_GLOBAL 0 1
0040  LOAD_LOCAL 0 1
0043  CALL square 1
0045  ADD_I32
0047  STORE_GLOBAL 0 1
; 5  for i in 1..4 {
0050  LOAD_LOCAL 0 1
0053  PUSH 1
0055  ADD_I32
0057  STORE_LOCAL 0 1
0060  JMP 0015
; 9  print(total);
0062  LOAD_GLOBAL 0 1
0065  PRINT 1 i32
0068  RET 0
$ cnslist sum.cns | head -n 2
fn <main>() -> void  frame 2 stack 2
; 3  let mut total = 0;
```

`-p` leaves the notes and the empty lines out, and is then exactly what `noir asm` prints for the same source typed at
the prompt before anything was defined: `fuzz.test.ts` holds that for every source of its corpora, its probes and the
lessons' lines that compiles both ways.

```console
$ noir asm print(1 + 2);
fn <main>() -> void  frame 0 stack 2
0000  PUSH 1
0002  PUSH 2
0004  ADD_I32
0006  PRINT 1 i32
0009  RET 0
$ echo 'print(1 + 2);' | cnslist -p -
fn <main>() -> void  frame 0 stack 2
0000  PUSH 1
0002  PUSH 2
0004  ADD_I32
0006  PRINT 1 i32
0009  RET 0
```

Nothing runs, and the city is never read. A file that cannot be read or does not compile gives the messages and the
status `cns` gives for it, with `cnslist:` where `cns` says `cns:`. The status is 0 when the file was listed and 2
when nothing was (a wrong call, a file that could not be read or did not compile, or an internal error); when the
listing cannot be written (a disk that fills, or `/dev/full`), the system's message and 1, as for `cns`.

```console
$ cnslist bad.cns | head -n 3; cnslist -p walls.cns | head -n 3
bad.cns:3:7: unknown name 'nope'
    print(nope);
          ^
fn third([i32; 3], i32) -> i32  frame 4 stack 1
0000  LOAD_LOCAL 3 1
0003  LOAD_LOCAL_ELEM 0 1 3 0
$ cnslist squares.cns walls.cns; echo $?
cnslist: only one file can be named
usage: cnslist [-p] file
2
$ cnslist squares.cns > /dev/full; echo $?
cnslist: no space left on device
1
```

The listing is built whole after the compile, then written in pieces of at most 1,024 lines and 65,536 characters with a
breath before each, so the rest of the system runs while a long one is written, and Ctrl+C, `stop` and a closed pipe end
it as they end `cns`. The screen keeps only its newest lines, so pipe a long listing to `head`, `grep` or `wc`, or write
it to a file. The file below, a `let` and 4,094 lines of `x += 1;`, is 32,767 bytes, one less than the most `cns` takes;
a program writes it, since the console takes at most 256 typed lines at a time. Its listing is 20,475 lines, written in
20 pieces.

```cns mkbig.cns
print("let mut x = 0;");
for i in 0..4094 { print("x += 1;"); }
```

```console
$ cns mkbig.cns > big.cns; wc -c big.cns
32767 big.cns
$ cnslist big.cns | wc -l
20475
$ cnslist big.cns | head -n 7
fn <main>() -> void  frame 0 stack 2
; 1  let mut x = 0;
0000  PUSH 0
0002  STORE_GLOBAL 0 1
; 2  x += 1;
0005  LOAD_GLOBAL 0 1
0008  PUSH 1
```

### Stepping through one: `cnsdebug`
`cnsdebug [-i input] [-s steps] file [argument ...]` reads a file and checks and compiles all of it as `cns` does, then
starts the program stopped before its first order and reads words from its input, a line at a time, at the prompt
`cnsdebug> `. The words after the file are the program's arguments, `-s` sets the step budget as for `cns`, and the
program's input is the whole file `-i` names, read before the run starts (at most 1,048,576 bytes), or empty. The input
of `cnsdebug` holds the words, so neither the program nor its input can be `-`. After each word that runs the program
(`go`, `step`, `over`, `out`, `order`, and an empty line that repeats one) and after `here` and `restart`, it says where
the run stands: `line 5 of <main>: TEXT` before the first order of a stretch of the line table, `part way through line 6
of <main>: TEXT` anywhere else in one, `the end of <main>` where no line is (an empty file), a fn by `fn NAME`, and each
source line as `cnslist` notes it. What the program writes comes out as it runs, among the lines of `cnsdebug`; when the
program has written part of a line, `cnsdebug` ends that line before it says anything; where the two outputs reach one
place (the terminal, one file, or one pipe, as in `2>&1 | tee log.txt`), a line the program ends on its error output
ends it too. One file opened twice for them (`> out.txt 2>> out.txt`) is taken as one place as well, and there each
output writes over the other whatever `cnsdebug` does. Away from the terminal each line of words is shown after the
prompt, before its answer, so a transcript reads as it would at the terminal; a carriage return before a line end is a
blank, so a words file with CR LF line ends reads as one with LF. A line of words holds at most 1,024 bytes, its line
end and a carriage return before it not counted (a longer one is refused), and away from the terminal a line with no
line end in its first 65,536 bytes ends `cnsdebug` with status 2.

| word | what it does |
|---|---|
| `mark LINE`, `mark FN` | stop each time the run comes to that line, in every fn; or each time a call enters fn FN, before its first order |
| `unmark N`, `unmark all` | take mark N off, or every mark; a mark's number is never given to another |
| `marks` | list the marks |
| `go`, `go STEPS` | run on to a mark, the end of the run or a failure; with STEPS, stop once that many more steps have run |
| `step` | run until the run comes to a line, in any fn: the next line, a call's first line, or the same line on a loop's next pass |
| `over` | as `step`, but never stopping inside a call made since it began, even once its fn has returned (a mark still stops it) |
| `out` | run until the running fn has returned (a mark still stops it, in that fn or in a call it makes); refused in `<main>` |
| `order` | run one order, as `cnslist` lists them |
| `here` | where the run stands, the order it runs next and the steps it has taken |
| `lines`, `lines LINE` | nine lines of the source around where the run stands, or around LINE, with `<- here` and each mark |
| `show NAME`, `show NAME[i]`, `show NAME[i][j]` | a variable of the running fn, or a global, as `print` shows it; or one element of an array, a vector or a column; or an element of that element, as deep as the indexes go; inside a query's `where`, where a column of its table goes by its bare name, the column at the row the `where` reads |
| `locals` | each parameter and local of the running fn that holds a value where the run stands, each name once: where a block or a `for` inside the fn names one again, only the inner one, which `show` reads too |
| `globals` | each global, in the order written (one whose `let` has not run yet holds zeros) |
| `calls` | the running fn and its line, then each fn that called it and the line of the call |
| `restart` | the run again from the start, with the same arguments, input and city; the marks stay |
| `words`, `words WORD` | the list of words, or more about one |
| `quit` | leave `cnsdebug`; the end of its input does the same |

An empty line repeats the last `step`, `over`, `out` or `order`. Each begins where the run stands, a repeat too: after
`over` or `out` gives up inside a call (`still on line 3 of fn spin after 1000000 steps: ...`), another `over` starts
inside that call and stops at its next line, and `out` runs until the fn the run stands in returns. A failure shows
what `cns` shows for it, on the error
output, and the run stays as it stood: `here`, `calls`, `locals` and `show` read the frames and the variables of the
failed run, each variable that held a value at the order that failed (the last order of a block too). A run whose
setup failed (an arena too small to start) ran no order, and `cnsdebug` says so instead of reading it. `marks`,
`locals`, `globals` and `calls` show at most 64 and count the rest, and `lines` names at most 64 marks on a line; an
answer repeats at most 40 characters of a word, a number or a name it does not know, and shows a name, a type, an order
or a source line cut after 120 characters. A value and its type are worked out only as far as they are shown, so a
value thousands of arrays deep costs `locals` what one of 1,024 characters does.

```console
$ printf 'mark third\ngo\nlocals\ngo\nstep\ncalls\nshow i\nshow xs[2]\n' | cnsdebug walls.cns; echo $?
walls.cns: stopped before its first order (words lists what you can type)
line 5 of <main>: let xs = [10, 20, 30];
cnsdebug> mark third
mark 1 on fn third, line 3: xs[i]
cnsdebug> go
mark 1: line 3 of fn third: xs[i]
cnsdebug> locals
xs: [i32; 3] = [10, 20, 30]
i: i32 = 2
cnsdebug> go
30
mark 1: line 3 of fn third: xs[i]
cnsdebug> step
walls.cns:3: index 3 out of bounds (len 3)
      xs[i]
  in fn third, called from walls.cns:7
the run failed after 16 steps: calls, locals and show say how it stood
cnsdebug> calls
line 3 of fn third: xs[i]
  called from line 7 of <main>: print(third(xs, 3));
cnsdebug> show i
i: i32 = 3
cnsdebug> show xs[2]
xs[2]: i32 = 30
1
$ printf 'mark 6\ngo\nstep\n\n\nover\nhere\nlines\nunmark all\ngo\n' | cnsdebug squares.cns
squares.cns: stopped before its first order (words lists what you can type)
line 4 of <main>: let mut total = 0;
cnsdebug> mark 6
mark 1 on line 6: print(i, square(i));
cnsdebug> go
mark 1: line 6 of <main>: print(i, square(i));
cnsdebug> step
line 2 of fn square: n * n
cnsdebug>
line 3 of fn square: }
cnsdebug>
1 1
line 7 of <main>: total += square(i);
cnsdebug> over
line 5 of <main>: for i in 1..4 {
cnsdebug> here
line 5 of <main>: for i in 1..4 {
next order: 0050  LOAD_LOCAL 0 1
steps so far: 27
cnsdebug> lines
    1  fn square(n: i32) -> i32 {
    2    n * n
    3  }
    4  let mut total = 0;
    5  for i in 1..4 {  <- here
    6    print(i, square(i));  <- mark 1
    7    total += square(i);
    8  }
    9  print(total);
cnsdebug> unmark all
mark 1 taken off
cnsdebug> go
2 4
3 9
14
the run ended with status 0 after 91 steps
$ seq 3 > three.txt; printf 'mark 7\ngo\nshow total\nunmark 1\ngo\nquit\n' | cnsdebug -i three.txt sum.cns
sum.cns: stopped before its first order (words lists what you can type)
line 3 of <main>: let mut total = 0;
cnsdebug> mark 7
mark 1 on line 7: while has_input() { total += read_i32(); }
cnsdebug> go
mark 1: line 7 of <main>: while has_input() { total += read_i32(); }
cnsdebug> show total
total: i32 = 0
cnsdebug> unmark 1
mark 1 taken off
cnsdebug> go
6
the run ended with status 0 after 36 steps
cnsdebug> quit
$ cnsdebug - < walls.cns; cnsdebug -i - walls.cns; echo $?
cnsdebug: the program must be a file: the input holds the words
cnsdebug: -i must name a file: the input holds the words
2
```

The run comes to a line, for a mark on it, `step` and `over`, where the line table starts a stretch of the line's code,
except at a stretch that only leaves a line it has a stretch of already: a `while`'s jump back after its body and an
`if`'s jump past its `else`, which the compiler puts under the statement's line again after a block on later lines.
There it comes to the line the jump lands on, or leaves the fn. Where two blocks end on one line (`} }`, the statements
around them begun on one line too), the outer statement's code follows the inner one's jump in that stretch, and is
taken as a stretch of its own: an outer `for`'s step is where the run comes to the line after each pass (as it is with
one statement a line), and an outer jump only leaves the line as well, so a `break;` out of the inner loop that lands
on it comes to the line it goes on to. A `return;`,
`break;` or `continue;` that starts a later stretch of a line (`print(n); } else { return; }`) is that line's own code,
and the run comes to the line there.
`<main>`'s return after its last statement is never where the run comes to a line: after it the run has ended. And
where a loop's jump back lands inside the stretch it jumps from (a loop written on one line), it comes to the line there
on each pass; a `query` loops over its table's rows as well, but it is one expression, and its line is come to once,
even where its `where` holds an `if` over several lines (each row comes to the lines of the branch it runs); only a
loop written inside the `where` comes to its own line again, on each pass, as any loop does.
So a mark on a loop's line stops at a `while`'s compare each time it runs; and before a `for` starts, then at its
compare each time it runs when it is written on one line, or at its step after each pass when its body has lines of
its own. A `loop {` whose body is on the lines below it has no code of its own on its line but its jump back, where
the run comes to the line even when a statement comes before the loop on it: a mark there stops at the jump back after
each pass that runs to the end of the body, so never before the loop's first pass (the statement before it stops it
once), nor after a pass that ends in `continue;` or `break;` (a loop that leaves in its first pass never stops it
there); written on one line, a `loop` is come to before each pass. Where a block of an `if` ends part way through a later line than the `if`'s own
and a statement follows it there (`print(2); } print(3);`), that statement is where the jump past the block lands: the
run comes to the line there on the path that jumps past the block (when the condition skips a `then` block with no
`else`, or after the `then` block, past an `else` block), and on the path through the block, already on that line, it
comes to it a second time when the block runs to its end (not after a `return;` or `continue;` in it, nor after a
`break;` but in the layout below). So does an `if` used as a value whose
`then` block is on the statement's line and whose `else` block goes on over later lines
(`let label = if n == 0 { 1 } else {`, then `0` and `};`): the compiler puts the rest of the statement after it (here
the store into `label`) under the statement's line again, so the run comes back to the line there after the `else`
block, and on the `then` path, which never left the line, it comes to it a second time. Where the block of a loop
around an `if` ends on the line where the `if`'s block does, right after it (`break; } } print(n);`), the jump past
the `if`'s block lands on the loop's step or jump back instead, and the run comes to the loop's line. And the code
after a loop on the line where the loop's block ends, a later line than the loop's own (`} print(n);`), starts a
stretch of that line, where the run comes to the line when the loop ends; a loop that ends by a `break;` on that line
(`break; } print(n);`, or `break; } } print(n);` from an `if`'s block) has come to the line already, so the run comes
to it a second time there, answered `line N` (the start of a stretch), not `part way through`, and `step` and a mark
on the line stop at both.

```cns passes.cns
let mut total = 0;
for i in 0..3 { total += i; }
print(total);
```

```console
$ printf 'mark 2\ngo\ngo\nshow i\ngo\ngo\ngo\ngo\n' | cnsdebug passes.cns
passes.cns: stopped before its first order (words lists what you can type)
line 1 of <main>: let mut total = 0;
cnsdebug> mark 2
mark 1 on line 2: for i in 0..3 { total += i; }
cnsdebug> go
mark 1: line 2 of <main>: for i in 0..3 { total += i; }
cnsdebug> go
mark 1: part way through line 2 of <main>: for i in 0..3 { total += i; }
cnsdebug> show i
i: i32 = 0
cnsdebug> go
mark 1: part way through line 2 of <main>: for i in 0..3 { total += i; }
cnsdebug> go
mark 1: part way through line 2 of <main>: for i in 0..3 { total += i; }
cnsdebug> go
mark 1: part way through line 2 of <main>: for i in 0..3 { total += i; }
cnsdebug> go
3
the run ended with status 0 after 52 steps
```

A mark changes no step. `cnsdebug` writes a mark into its run's own copy of a function's code, never into the program's
(vm.ts `BREAK`, an order the compiler never emits); the VM meets it only in its switch's default case and stops before
it without taking a step, and `cnsdebug` runs the order the mark covers alone before writing the mark again. So a run
stopped at marks takes the steps it takes without them, the steps `cns -t` counts: `stepper.test.ts` holds that over a
corpus with a mark on every line, and `fuzz.test.ts` holds that every stop, with marks on every order or by each word
that runs, stands where a plain run stands after as many steps, over hundreds of seeded programs. A mark on a fn is
written over each call of the fn and stops the run once the call has entered it, before its first order, so a loop that
opens the fn's body stops it once a call, not on each pass (a mark on the loop's line stops it there); `fuzz.test.ts`
holds that a mark on every fn stops the run where each call enters its fn and nowhere else. The variables come
from each function's locals table, which `compileProgram` asks the compiler for beside the line table: each parameter
and local with its type, its cells in the frame and the orders where it holds its value (a local of a fn's body itself
up to the fn's closing brace, where `step` stops before the fn returns); the code is the same with the table as without
it, and a noir line is compiled with neither. `go` runs in turns of 16,384 steps, as `cns` does, and
`step`, `over`, `out` and `order`, which run one order at a time, in turns of 2,048; each turn queues at most 65,536
characters of the program's output and the characters of its last order, its bytes handed on in one piece, and gives
the program at most 65,536 bytes of its input, 8,192 at a time as it asks for more (as `cns` reads it), and `step`,
`over` and `out` give up after 1,000,000 steps and say where the run still is, so a word never holds the page, and
Ctrl+C ends `cnsdebug` (130) at the end of a turn. A program that reads the city gets one snapshot when `cnsdebug`
starts, kept for every `restart`. The status is the program's own once it ended, 1 once it failed, and 0 when the words
ended before the run did; 2 when nothing ran (a wrong call, a file or an input that could not be read, a file that did
not compile), away from the terminal at a line of words with no line end in its first 65,536 bytes, and after an
internal error, which `cnsdebug` answers as `NAME: internal error: MESSAGE` instead of throwing. It is 1 as well when
the city's tables could not be read for the program, and, with the system's message, when what `cnsdebug` writes
cannot be written (a disk that fills, or `/dev/full`) or its words cannot be read (a closed input), as for `cns`.

### Limits
- `FILE_LIMITS`: 100,000,000 steps unless `-s` gives another budget (from 1 to 1,000,000,000); 262,144 cells (1 MiB,
  as a line has); 1,024 frames; and no cap on the output as a whole, since what a program writes streams out
  through the pipes as it goes, the way `yes` does.
- A file holds at most 32,768 bytes of UTF-8 text: `cns` refuses a larger one by its size before reading it, with
  `cns: NAME: source too large (40000 bytes; the most is 32768)`, and `compileProgram` itself takes at most 32,768
  characters (`MAX_SOURCE`). A device has no size and may never end, so `cns /dev/zero` is refused before a byte is
  read, with `cns: /dev/zero: a device, not a file`; `cns - < /dev/zero` reads its pieces and stops past 32,768 bytes.
- An input word holds at most 64 bytes, and arguments and input words are decimal numbers only. An argument is read
  as a number once and kept, so reading it again in a loop costs one step's work however long it is.
- One line a program prints holds at most 65,536 characters (its end aside); a longer one fails with `output line too
  long (the most is 65536 characters)` before most of it is formatted. A run ends its turn early once it has queued
  65,536 characters of output, so one turn queues at most 131,072.

### Turns
A program runs 16,384 steps (`QUANTUM` in `cnsbin.ts`), then lets the rest of the system run (the shell, the other jobs,
the prompt) before its next turn, so a long program never holds the page and `cns spin.cns &` leaves the prompt
answering. The quantum lasts across the program's reads of its input, so one fed from a file, whose reads never wait,
still runs 16,384 steps a turn. A pause takes no step, so a program takes the same steps in turns as in one go:
`resume.test.ts`, the slicing check in `fuzz.test.ts` (corpus lines run in quanta of 1, 2, 7, 64 and 4,096 steps and
compared with one run) and `program.test.ts` hold that. A read of the input that finds nothing yet waits for more
without taking a step, so the steps do not depend on how the input arrives either. Ctrl+C ends a program at the end of
its turn with 130.

### The city
A program that reads the city (a table, a column, a scalar or a `query`) gets one snapshot of the city's tables,
taken once when it starts, read-only, and counted against the console's share of the city per turn, the same share
as a console command or a city file (32 a turn): a shell loop of such programs waits its turn, and a read still owed
when the run is given up (Ctrl+C, `stop`) is dropped, not made. A program that reads no table never reads the city,
and neither does `cns -n`. When the tables cannot be read, the run gives `NAME: the city's tables could not be read:`
and the reason, with status 1.

A file cannot change the city. `tune`, `intent`, `cull` and `steer` are refused when the file is checked, even with
the elite tier open, and so are the first walk's three exam calls, `verify_ring0`, `spawn_subagents` and
`unlock_city` (`'verify_ring0' belongs to the first walk's exam, which a program in a file cannot reach`):

```cns write.cns
tune("physics.gravity", 2.0);
```

```console
$ cns write.cns; echo $?
write.cns:1:1: 'tune' changes the city; a program in a file cannot (a noir line at the prompt can, with the elite tier open)
    tune("physics.gravity", 2.0);
    ^
2
```

## What the tests pin (every bullet is at least one test)
lexer: every token kind with positions; separators; suffixes; hex/binary; errors with line:col; comments.
parser: precedence (`1 + 2 * 3`, `a << 1 + 2`, `-x as f32`, `a && b || c`), right structure for if/else-if chains,
for ranges, array literals, query, if-expression, method calls, and every parse error message pinned.
types: adoption rules; every mismatch message; immutability; shadowing; missing return; arity; unknown names;
reserved table names; query scope; col params; vector lanes; `as` rules; value not used; str misuse.
vm: wrap-around i32/u32 (`2147483647 + 1 == -2147483648`), u32 `0u - 1u == 4294967295u`, f32 exactness
(`0.1 + 0.2` prints `0.3` and `0.1 + 0.2 == 0.3` is true: fround(fround(0.1) + fround(0.2)) is exactly fround(0.3),
unlike the sum of the two doubles, and the test checks the printed text against f32Text of that fround arithmetic),
division by zero, saturating casts, shifts masked, vectors lane-wise with select/mask/compare/hsum, morton round
trip, popcount/clz/ctz/rot, arrays (fill, literal, by value in calls), bounds errors, recursion (fib(20) == 6765,
ackermann(2,3) == 9), mutual recursion, for/while/loop with break/continue, nested blocks and shadowing,
if-expression, globals across lines and `let mut` reassigned by a later line, fn redefinition, step budget (an
endless loop ends with the named error and the next line works), output cap, depth cap (unbounded recursion ->
"stack overflow (depth 1024)" never a JS RangeError), memory cap (a huge array), ELITE_LIMITS raise them, `asm`
listing non-empty and deterministic.
Tables: a fake host with 10 crowd rows and 3 cars; `query cars where speed > 5.0` equals a hand count; a for loop
over `crowd.n` summing `crowd.x[i]`; `load_f32x4` striding by 4 over 10 rows with zero fill; tables are a snapshot
(mutating the host's arrays after `run` started changes nothing); null host -> EMPTY_TABLES; write intrinsics fail
with the locked message without `host.write`, and call through with it (record the calls), a throwing write becomes
the error; exam intrinsics fail with the noExam message without `host.exam`, call through with it in lane types
(u32 seal, i32 count, bool), a throw becomes the error, and the exit program runs as three lines on one session
with `seal` and `swarm` kept as globals.
Turing witness: Rule 110 (a universal cellular automaton) over a 64-cell array for 32 generations, output pinned
against a direct JS implementation in the test; a small tape-machine interpreter written in Crimson Noir Script.
Branchless witness: for 1000 seeded triples, `select(mask(a < b), a, b) == min(a, b)` and the f32 form.
Determinism: two sessions fed the same 30 lines print identical output and steps.
fuzz (seeded, >= 2000 cases): random token soup and random grammar-shaped programs never throw out of
`run` (every failure is `error` text), never take more than `limits.steps` steps, and leave the session usable.
faults: every bound names its kind in `fault`, a plain error and a clean run carry none; `LANE_LIMITS` and
`MAX_OPS_PER_TICK` as pinned; a lane session's spin ends at 4096 steps with `fault: 'gas'`.
airgap: every file in the folder has no import from outside the folder and none of: eval, Function, WebAssembly,
globalThis, window, document, fetch, Date, Math.random, setTimeout, setInterval, import(, localStorage, console.

## Reference examples (session.test.ts runs them line by line on one session)
```
let mut s = 0; for i in 0..10 { s += i * i; } print(s);                      // 285
fn fib(n: i32) -> i32 { if n < 2 { n } else { fib(n - 1) + fib(n - 2) } } print(fib(20));   // 6765
let v = f32x4(1.0, 2.0, 3.0, 4.0); let w = v * splat_f32x4(2.0); print(w, hsum(w));   // f32x4(2, 4, 6, 8) 20
let m = vlt(f32x4(1.0, 5.0, 3.0, 7.0), splat_f32x4(4.0)); print(select(m, splat_f32x4(1.0), splat_f32x4(0.0)));  // f32x4(1, 0, 1, 0)
let near = query cars where speed > 5.0; print(near);
let mut acc = splat_f32x4(0.0); let mut i = 0; while i < crowd.n { acc = acc + load_f32x4(crowd.x, i); i += 4; } print(hsum(acc));
print(morton2(3u, 5u), popcount(0xF0F0u), 7 >> 1, -8 >> 1, (0u - 1u) >> 28);
```
