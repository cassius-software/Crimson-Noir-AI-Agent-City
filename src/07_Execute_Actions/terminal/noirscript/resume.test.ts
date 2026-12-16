// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It pins how a Crimson Noir Script run pauses and goes on (vm.ts `begin` and `resume`), the
 * machinery a program kept in a file will run on in turns. Run one order at a time, every program here keeps its frame
 * whole between orders: the operand stack sits between the frame's locals and the compiler's ceiling, pc is the start
 * of an order of the running function, and the open calls stay within the depth limit. `resume(0)` takes no step and
 * changes nothing; a run that ended or failed answers the same outcome to every later resume and does nothing more; a
 * move whose cost carries the steps past the quota's end gives the same steps as the run in one go; and the budget
 * fails at exactly limits.steps whatever the quantum. The fuzz suite (fuzz.test.ts) checks the same sameness over its
 * whole corpus; this file holds the hand-made cases and the invariants that need the state between orders. BREAK, a
 * debugger's mark, is an unknown order to a run without a file, as on every noir line.
 * What breaks if it is removed? A paused run could drift from the run in one go (a lost step, a frame left half
 * built, a second end), and nothing would show it until a program in a file gave other numbers than its noir line.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compile } from './compiler.ts'
import { parse } from './parser.ts'
import { check } from './types.ts'
import type { CompiledFn, NoirHost, NoirLimits, NoirTables, ResumeOutput, RunInput, RunOutput, RunState } from './vm.ts'
import { BREAK, DEFAULT_LOCKED, DEFAULT_NO_EXAM, EMPTY_TABLES, OPERANDS, begin, execute, makeArena, resume } from './vm.ts'

/** The console's limits with a smaller budget and arena, so that a run one order at a time stays quick. */
const SMALL: NoirLimits = Object.freeze({ steps: 20_000, out: 16_384, cells: 16_384, depth: 1_024 })

/** The fake city of session.test.ts, copied (a test cannot import another): ten crowd rows, three cars. */
const CITY: NoirTables = {
  crowd: { n: 10, x: Float32Array.from([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]), z: Float32Array.from([0.5, -0.5, 1.5, -1.5, 2.5, -2.5, 3.5, -3.5, 4.5, -4.5]) },
  cars: { n: 3, x: Float32Array.of(0, 10, 20), z: Float32Array.of(0, -10, 5), heading: Float32Array.of(0, 1.5, 3), speed: Float32Array.of(3, 6, 9.5), mode: Int32Array.of(0, 1, 2) },
  kernel: { law1: 1, law2: 2, law3: 3, flips: 4, shielded: true },
  frame: { fps: 60, ms: 16.5, p95: 20.25 },
}

/** A host with the city and the four writes, counting the writes it answers. */
function cityHost(): { host: NoirHost; calls: { n: number } } {
  const calls = { n: 0 }
  const answer = (v: number): number => { calls.n++; return v * 2 }
  return { host: { tables: () => CITY, write: { tune: (_k, v) => answer(v), intent: (car) => answer(car) > 0, cull: answer, steer: (_f, v) => answer(v) } }, calls }
}

/**
 * Compiles `src` alone, as a fresh session would, and returns a maker of run inputs: each call gives a fresh zeroed
 * arena of `limits.cells` and the host's surface as the session passes it.
 */
function prepare(src: string, limits: NoirLimits = SMALL, host: NoirHost | null = null): () => RunInput {
  const line = compile(check(parse(src), { globals: new Map(), fns: new Map(), nextFnIndex: 0 }), { globalTop: 0, cells: limits.cells, lineCells: limits.cells })
  return () => ({
    arena: makeArena(limits.cells), fns: line.fns, main: line.main, globalTop: line.globalTop, tables: host === null ? EMPTY_TABLES : host.tables(),
    write: host?.write, locked: host?.locked ?? DEFAULT_LOCKED, exam: host?.exam, noExam: host?.noExam ?? DEFAULT_NO_EXAM, limits,
  })
}

/** What a run gave, for comparing two runs: its output, error, steps and fault. */
const outcome = (r: RunOutput): unknown => ({ out: [...r.out], error: r.error ?? null, steps: r.steps, fault: r.fault ?? null })

/** The registers a RunState shows. */
const registers = (st: RunState): unknown => ({ fn: st.fn.name, pc: st.pc, fp: st.fp, sp: st.sp, depth: st.depth, steps: st.steps })

/** Resumes with `quota` until the run ends or fails; `each` sees every pause. The resumes are bounded, so a resume that never advances fails the test. */
function slices(input: RunInput, quota: number, each?: (st: RunState, r: ResumeOutput, before: number) => void): { r: ResumeOutput; resumes: number } {
  const st = begin(input)
  for (let resumes = 1; resumes <= input.limits.steps + 2; resumes++) {
    const before = st.steps
    const r = resume(input, st, quota)
    if (r.paused !== true) return { r, resumes }
    each?.(st, r, before)
  }
  return assert.fail(`quantum ${quota}: the run never ended`)
}

/** The index of every order start in a function's code, decoded with OPERANDS (-1: the first operand counts the rest). */
const startsOf = new Map<CompiledFn, Set<number>>()
function starts(fn: CompiledFn): Set<number> {
  let known = startsOf.get(fn)
  if (known !== undefined) return known
  known = new Set<number>()
  const code = fn.code
  for (let pc = 0; pc < code.length;) {
    known.add(pc)
    const n = OPERANDS[code[pc]!]!
    pc += 1 + (n < 0 ? 1 + code[pc + 1]! : n)
  }
  startsOf.set(fn, known)
  return known
}

/** Loops, calls, recursion, arrays by value (with moves that cost extra steps), vectors, the city, writes, and each way a run fails. */
const PROGRAMS: readonly string[] = [
  'let mut s = 0; for i in 0..50 { s += i * i; } print(s);',
  'fn fib(n: i32) -> i32 { if n < 2 { n } else { fib(n - 1) + fib(n - 2) } } print(fib(10));',
  'fn sq(x: i32) -> i32 { x * x } fn sum(a: [i32; 4]) -> i32 { let mut t = 0; for i in 0..4 { t += sq(a[i]); } t } print(sum([1, 2, 3, 4]));',
  'let mut a = [0; 64]; for i in 0..64 { a[i] = i * 3; } let b = a; print(b[63], a.len());',
  'fn grow(a: [i32; 40]) -> [i32; 40] { let mut b = a; b[0] += 1; b } let mut x = [7; 40]; for i in 0..5 { x = grow(x); } print(x[0], x[39]);',
  'let v = f32x4(1.0, 2.0, 3.0, 4.0) * splat_f32x4(0.5); let m = vlt(v, splat_f32x4(1.0)); print(v, hsum(v), any(m), select(m, v, -v));',
  'let mut k = 1; while k < 1000 { k *= 2; if k == 64 { continue; } } print(k);',
  'let mut n = 0; loop { n += 1; if n > 30 { break; } } print(n);',
  'let x = if 3 > 2 { 10 } else { 20 }; println("x", x, 1.5, true, 7u);',
  'print(query crowd where x > 3.0, query cars where mode == 1 && speed > 0.0, crowd.n, cars.speed[2], kernel.law1, frame.fps);',
  'let mut t = 0.0; for i in 0..crowd.n { t += crowd.x[i] + crowd.z[i]; } print(t, load_f32x4(crowd.x, 8));',
  'fn deep(n: i32) -> i32 { if n == 0 { 0 } else { 1 + deep(n - 1) } } print(deep(40));',
  'let mut u = 0u; for i in 0..20 { u = rotl(u + 1u, 3u) ^ morton2(u, 5u); } print(u, popcount(u), clz(u), ctz(u));',
  'fn f(a: [i32; 1000]) -> i32 { a[999] } let big = [5; 1000]; print(f(big), f(big));',
  'print(tune("k", 1.0), cull(0.5));',
  'fn down(n: i32) -> i32 { down(n + 1) } print(down(0));',
  'fn f(n: i32) -> i32 { let a = [n; 100]; f(n + 1) + a[0] } print(f(0));',
  'let a = [1, 2, 3]; let i = 7; print(a[0]); print(a[i]);',
  'print(1); print(10 / 0); print(2);',
  'let mut i = 0; loop { i += 1; }',
]

test('one order at a time, every pause finds the frame whole: the stack between the locals and the ceiling, pc on an order start, depth within the limit', () => {
  const ends = new Set<string>()
  for (const src of PROGRAMS) {
    const make = prepare(src, SMALL, cityHost().host)
    const whole = execute(make())
    const { r, resumes } = slices(make(), 1, (st, paused, before) => {
      const why = `${src} at step ${st.steps}`
      assert.ok(st.steps > before, `${why}: a resume of one step took none`)
      assert.ok(st.steps < SMALL.steps, `${why}: paused at the budget`)
      assert.equal(paused.steps, st.steps, why)
      assert.ok(st.fp + st.fn.frameSize <= st.sp, `${why}: sp ${st.sp} below the locals of ${st.fn.name} (fp ${st.fp} + ${st.fn.frameSize})`)
      assert.ok(st.sp <= st.fp + st.fn.frameSize + st.fn.maxStack, `${why}: sp ${st.sp} above the ceiling of ${st.fn.name} (fp ${st.fp} + ${st.fn.frameSize} + ${st.fn.maxStack})`)
      assert.ok(starts(st.fn).has(st.pc), `${why}: pc ${st.pc} is not an order start of ${st.fn.name}`)
      assert.ok(st.depth >= 0 && st.depth <= SMALL.depth, `${why}: depth ${st.depth}`)
    })
    assert.deepEqual(outcome(r), outcome(whole), src)
    // One order per resume, so no more resumes than steps (and one more for the resume that meets the budget).
    assert.ok(resumes <= whole.steps + 1, `${src}: ${resumes} resumes for ${whole.steps} steps`)
    ends.add(r.fault ?? (r.error === undefined ? 'ended' : 'error'))
  }
  assert.deepEqual([...ends].sort(), ['bounds', 'depth', 'ended', 'error', 'gas', 'memory'], 'the programs end in every way a run can')
})

test('resume(0) takes no step and changes nothing, on a fresh run and at a pause; a quota below one, or not a number, is the same', () => {
  const make = prepare('let mut s = 0; for i in 0..50 { s += i; } print(s);')
  const input = make()
  const st = begin(input)
  const fresh = registers(st)
  const arena = Int32Array.from(input.arena.i32)
  for (const quota of [0, 0.5, -1, Number.NaN, -Infinity]) {
    assert.deepEqual(resume(input, st, quota), { out: [], steps: 0, paused: true }, `quota ${quota}`)
    assert.deepEqual(registers(st), fresh, `quota ${quota}`)
  }
  assert.deepEqual(input.arena.i32, arena, 'the arena is as begin left it')
  assert.deepEqual(resume(input, st, 5), { out: [], steps: 5, paused: true })
  const at5 = registers(st)
  const arena5 = Int32Array.from(input.arena.i32)
  for (let k = 0; k < 3; k++) assert.deepEqual(resume(input, st, 0), { out: [], steps: 5, paused: true })
  assert.deepEqual(registers(st), at5)
  assert.deepEqual(input.arena.i32, arena5)
  let r = resume(input, st, 1)
  while (r.paused === true) r = resume(input, st, 1)
  assert.deepEqual(outcome(r), outcome(execute(make())), 'the zero resumes left no trace in the run')
})

test('after a run ended or failed, every resume answers that same outcome and does nothing: no step, no output, no host call, no write to the arena', () => {
  const big: NoirTables = { ...CITY, crowd: { n: 1000, x: new Float32Array(1000), z: new Float32Array(1000) } }
  const cases: readonly { readonly src: string; readonly limits?: NoirLimits; readonly tables?: NoirTables; readonly ends: string }[] = [
    { src: 'print(tune("k", 1.0)); print(cull(0.5));', ends: 'ended' },
    { src: 'print(cull(1.0)); let a = [1, 2, 3]; let i = 3; print(a[i]);', ends: 'bounds' },
    { src: 'print(steer("s", 2.0)); print(1 / 0);', ends: 'error' },
    { src: 'print(intent(1, 0.5, 0.0, 0.0)); loop { }', limits: { ...SMALL, steps: 1_000 }, ends: 'gas' },
    // The setup itself fails: a thousand crowd rows do not fit a 1,024-cell arena, so the first resume answers begin's outcome.
    { src: 'print(tune("k", 1.0));', limits: { ...SMALL, cells: 1_024 }, tables: big, ends: 'memory' },
  ]
  const seen: string[] = []
  for (const c of cases) {
    const { host, calls } = cityHost()
    const make = prepare(c.src, c.limits ?? SMALL, c.tables === undefined ? host : { ...host, tables: () => c.tables! })
    const { r } = slices(make(), 3)
    seen.push(r.fault ?? (r.error === undefined ? 'ended' : 'error'))
    const input = make()
    const mine = begin(input)
    const first = resume(input, mine, Infinity)
    assert.equal(first.paused, undefined, c.src)
    const after = { regs: registers(mine), arena: Int32Array.from(input.arena.i32), out: first.out.length, calls: calls.n }
    for (const quota of [0, 1, 7, Infinity]) {
      assert.equal(resume(input, mine, quota), first, `${c.src}: quota ${quota} answers the same outcome object`)
      assert.deepEqual({ regs: registers(mine), arena: input.arena.i32, out: first.out.length, calls: calls.n }, after, `${c.src}: quota ${quota} did something`)
    }
    assert.deepEqual(outcome(first), outcome(r), `${c.src}: the run in one go and in quanta of 3`)
  }
  assert.deepEqual(seen, cases.map((c) => c.ends))
})

test('a move whose cost carries the steps past the quota\'s end pauses after it, and the run takes the same steps for every quantum', () => {
  // `let b = a;` moves 1,000 cells twice (LOAD_GLOBAL, then STORE_LOCAL), each order costing 1 + 62 steps; passing
  // `big` to f loads its 1,000 cells the same way, and filling an array of 1,000 costs 62 more.
  const srcs = [
    'let a = [1; 1000]; let mut s = 0; for i in 0..20 { let b = a; s += b[i]; } print(s);',
    'fn f(a: [i32; 1000]) -> i32 { a[999] } let big = [5; 1000]; print(f(big), f(big));',
  ]
  for (const src of srcs) {
    const make = prepare(src)
    const whole = execute(make())
    assert.equal(whole.error, undefined, src)
    for (let quantum = 1; quantum <= 130; quantum++) {
      let crossed = 0
      const { r } = slices(make(), quantum, (st, _r, before) => { if (st.steps - before > quantum) crossed++ })
      assert.deepEqual(outcome(r), outcome(whole), `${src}: quantum ${quantum}`)
      if (quantum < 63) assert.ok(crossed > 0, `${src}: quantum ${quantum} never crossed its end by a move's cost`)
    }
  }
})

test('the budget fails at exactly limits.steps, with its fault, for every quantum: by the orders themselves and by a move\'s cost', () => {
  const limits: NoirLimits = { ...SMALL, steps: 300 }
  const srcs = [
    'loop { }',
    'let mut i = 0; loop { i += 1; print(i); }',
    'loop { let a = [0; 1000]; }',
    'fn f(n: i32) -> i32 { f(n + 1) + 1 } print(f(0));',
  ]
  for (const src of srcs) {
    const make = prepare(src, limits)
    const whole = execute(make())
    assert.deepEqual([whole.error, whole.steps, whole.fault], ['step budget exhausted (300)', 300, 'gas'], src)
    for (const quantum of [...Array.from({ length: limits.steps + 1 }, (_, k) => k + 1), 1_000, Infinity]) {
      const { r, resumes } = slices(make(), quantum, (st) => assert.ok(st.steps < limits.steps, `${src}: quantum ${quantum} paused at ${st.steps}`))
      assert.deepEqual(outcome(r), outcome(whole), `${src}: quantum ${quantum}`)
      if (quantum >= limits.steps) assert.equal(resumes, 1, `${src}: quantum ${quantum}`)
    }
  }
})

test('BREAK is no order of a run without a file (a noir line, a lane): there it is an unknown order like any other, internal error: bad opcode 127, and the compiler never emits it', () => {
  assert.equal(OPERANDS[BREAK], undefined, 'no operand count: no order of Op')
  for (const src of PROGRAMS) {
    const make = prepare(src, SMALL, cityHost().host)
    for (const fn of [make().main, ...make().fns]) for (const pc of starts(fn)) assert.notEqual(fn.code[pc], BREAK, `${src}: ${fn.name} at ${pc}`)
  }
  const input = prepare('print(1); print(2);')()
  const code = input.main.code.slice()
  // Over the third order, the second print's PUSH 2.
  code[[...starts(input.main)][2]!] = BREAK
  const marked = { ...input, main: { ...input.main, code } }
  assert.deepEqual(outcome(execute(marked)), { out: ['1'], error: 'internal error: bad opcode 127', steps: 3, fault: null })
  const st = begin(marked)
  assert.equal(resume(marked, st, Infinity).error, 'internal error: bad opcode 127')
})
