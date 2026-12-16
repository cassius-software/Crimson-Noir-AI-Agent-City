// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the seeded fuzz suite of Crimson Noir Script: thousands of random lines, half token
 * soup (every keyword, type, operator, literal and stray character the lexer knows, in any order) and half
 * grammar-shaped programs (functions, globals, loops, queries, vectors, casts, host writes, with faults sprinkled in),
 * run against random hosts whose tables and writes may be odd or throw. The properties: `run` and `asm` never throw
 * (every failure is `error` text and never an internal one), a run never takes more than `limits.steps` steps, the
 * session answers `print(1)` afterwards, and a twin session fed the same lines gives the same results. Every case is
 * reproducible from its seed and index; the generator is a copy of the repository's mulberry32, kept inside the folder
 * because nothing here may import from outside it. A golden digest, last, pins what those lines give (with the
 * adversarial shapes, the console lessons' lines and a few probes, at the console's, the elite tier's and a lane's
 * limits too), block by block, so that the file surface slice 2 adds cannot move a noir line by a byte. A slicing check
 * then runs the same corpora in quanta (vm.ts `begin` and `resume`) and asks for exactly what the run in one go gives.
 * A line-table check compiles them once more with the table a program file is to keep (compiler.ts `lines`) and asks
 * for the same code words as without it, and for a table that names the line of every statement. A file-surface check
 * last runs seeded programs kept in files (program.ts) that use every word only a file has, with random arguments and
 * random input cut into random pieces at random quanta, and asks that none throws or fails with an internal error and
 * that each gives what the same run gives with its input all at once and in one go. Two listing checks close the file:
 * every source that compiles both as a noir line and as a file lists plain (program.ts `listing`, cnslist -p) exactly
 * as `asm` lists it, and in every annotated listing each note sits before the order its line-table pair names and
 * shows that line. Two debugger checks follow them: every source compiled as a file with the locals table cnsdebug
 * reads (compiler.ts `locals`) gives the same function as without it, with well-formed rows; and over the grammar
 * programs, their twins, the file programs and programs whose fns are called, a debugger's run (debug.ts) with a mark
 * on every order, or moved by step, over, out and order, or by random mixes of marks and ways, stands at every stop
 * where a plain run stands after as many steps, ends as it ends, leaves no BREAK where no mark is, and after a failure
 * names the variables of the failing order; with a mark on every fn it stops once where each call enters its fn and
 * nowhere else.
 * What breaks if it is removed? A crash, a hang or a runaway line in the console could hide behind the hand-written
 * tests until a player found it, and a change to what a noir line gives, a run that pauses giving other numbers than
 * the same run in one go, a file's line table that moved its code, a program in a file that read its input
 * differently in pieces, a listing that drifted from `asm` or put a note at the wrong order, or a debugger whose marks
 * cost a step or stopped a run where a plain run never stands, could pass unnoticed.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Block, Expr, Stmt } from './ast.ts'
import { tyWidth } from './ast.ts'
import type { CompiledLine } from './compiler.ts'
import { compile } from './compiler.ts'
import type { Stopped, Way } from './debug.ts'
import { Code, DebugRun } from './debug.ts'
import type { NoirHost, NoirLimits, NoirOut, NoirProgram, NoirResult, NoirStop, NoirTables, NoirWrites } from './index.ts'
import { ELITE_LIMITS, EMPTY_TABLES, INTRINSIC_NAMES, KEYWORDS, LANE_LIMITS, NoirSession, TYPE_NAMES, compileProgram } from './index.ts'
import { parse } from './parser.ts'
import { programParts, runInput } from './program.ts'
import type { Checked } from './types.ts'
import { check } from './types.ts'
import type { Arena, CompiledFn, ResumeOutput, RunInput, RunOutput } from './vm.ts'
import { DEFAULT_LOCKED, DEFAULT_NO_EXAM, OPERANDS, Op, begin, execute, makeArena, resume } from './vm.ts'

/** Small limits keep a runaway case to a fraction of a millisecond; the properties hold for any limits. */
const FUZZ_LIMITS: NoirLimits = Object.freeze({ steps: 20_000, out: 4_096, cells: 65_536, depth: 64 })

// ---------------------------------------------------------------------------------------------------
// The seeded source

interface Gen {
  next(): number
  int(lo: number, hi: number): number
  pick<T>(xs: readonly T[]): T
  bool(p?: number): boolean
}

/** Mulberry32, as 02_Define_The_Rules/property.ts has it: the same cases on every machine. */
function gen(seed: number): Gen {
  let s = seed >>> 0
  const next = (): number => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32
  }
  return {
    next,
    int: (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)),
    pick: (xs) => xs[Math.floor(next() * xs.length)]!,
    bool: (p = 0.5) => next() < p,
  }
}

// ---------------------------------------------------------------------------------------------------
// Token soup

const OPS: readonly string[] = ['+', '-', '*', '/', '%', '&', '|', '^', '~', '!', '<<', '>>', '==', '!=', '<', '<=', '>', '>=', '&&', '||', '=', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<=', '>>=', '->', '..', '..=', '.', ',', ';', ':', '::', '(', ')', '{', '}', '[', ']']
const WORDS: readonly string[] = ['x', 'y', 'f', 'g', 'i', 'n', 's', 'v', 'crowd', 'cars', 'kernel', 'frame', 'speed', 'mode', 'len', 'x4', '_', 'If', 'letx', ...INTRINSIC_NAMES]
const LITS: readonly string[] = ['0', '1', '2', '42', '7u', '0xFFu', '0b101', '1_000', '1.5', '2.', '1e3', '2.5e-2', '1.0f', '4294967295', '4294967296', '2147483648', '-2147483648', '99999999999', '"s"', '"a\\nb"', '"open', '"\\q"', '0x', '1e', '0b102']
const JUNK: readonly string[] = ['@', '#', '$', '`', '\\', "'", '.5', '\n', '// c\n', '/* c */', '/* open', '\r\n', '\t', 'é', '\u0000']

function soup(g: Gen): string {
  const n = g.int(1, 60)
  const parts: string[] = []
  for (let i = 0; i < n; i++) {
    const roll = g.next()
    parts.push(roll < 0.2 ? g.pick(KEYWORDS) : roll < 0.3 ? g.pick(TYPE_NAMES) : roll < 0.6 ? g.pick(OPS) : roll < 0.75 ? g.pick(WORDS) : roll < 0.95 ? g.pick(LITS) : g.pick(JUNK))
  }
  return parts.join(g.bool(0.8) ? ' ' : '')
}

// ---------------------------------------------------------------------------------------------------
// Grammar-shaped programs

type Ty = 'i32' | 'u32' | 'f32' | 'bool' | 'f32x4' | 'i32x4' | 'u32x4' | 'u32x8' | '[i32; 4]' | 'col<f32>'
const SCALARS: readonly Ty[] = ['i32', 'u32', 'f32', 'bool']
const VECTORS: readonly Ty[] = ['f32x4', 'i32x4', 'u32x4', 'u32x8']
const TYPES: readonly Ty[] = [...SCALARS, ...VECTORS, '[i32; 4]', 'col<f32>']
const isVector = (t: Ty): boolean => VECTORS.includes(t)
const laneOf = (t: Ty): Ty => (t === 'f32x4' ? 'f32' : t === 'i32x4' ? 'i32' : 'u32')
const INT_VECTORS: readonly Ty[] = ['i32x4', 'u32x4', 'u32x8']

interface Var { readonly name: string; readonly ty: Ty; readonly mut: boolean }
interface Fn { readonly name: string; readonly params: readonly Ty[]; readonly ret: Ty | 'void' }
interface Ctx {
  readonly vars: Var[]
  readonly fns: Fn[]
  readonly loop: boolean
  readonly ret: Ty | 'void' | null
  /** The one counter of fresh names for the whole program. */
  readonly names: { n: number }
}

const child = (ctx: Ctx, extra: Partial<Pick<Ctx, 'loop' | 'ret'>> = {}): Ctx => ({ vars: [...ctx.vars], fns: ctx.fns, loop: ctx.loop, ret: ctx.ret, names: ctx.names, ...extra })

function leaf(g: Gen, ctx: Ctx, ty: Ty): string {
  const vars = ctx.vars.filter((v) => v.ty === ty)
  if (vars.length > 0 && g.bool(0.5)) return g.pick(vars).name
  switch (ty) {
    case 'i32': return String(g.pick([0, 1, -1, 2, 3, 7, 42, 255, 65536, 2147483647, -2147483648, g.int(-1000, 1000)]))
    case 'u32': return `${g.pick([0, 1, 2, 7, 255, 4294967295, 2147483648, g.int(0, 100000)])}u`
    case 'f32': return g.pick(['0.0', '1.0', '-1.5', '0.1', '1e3', '2.5e-2', '3.4028235e38', '1e-45', '2.', '4.0f', `${g.int(-100, 100)}.${g.int(0, 99)}`])
    case 'bool': return g.pick(['true', 'false'])
    case 'f32x4': case 'i32x4': case 'u32x4': return g.bool() ? `splat_${ty}(${leaf(g, ctx, laneOf(ty))})` : `${ty}(${[0, 1, 2, 3].map(() => leaf(g, ctx, laneOf(ty))).join(', ')})`
    case 'u32x8': return g.bool() ? `splat_u32x8(${leaf(g, ctx, 'u32')})` : `u32x8(${[0, 1, 2, 3, 4, 5, 6, 7].map(() => leaf(g, ctx, 'u32')).join(', ')})`
    case '[i32; 4]': return g.bool() ? `[${leaf(g, ctx, 'i32')}; 4]` : `[${[0, 1, 2, 3].map(() => leaf(g, ctx, 'i32')).join(', ')}]`
    case 'col<f32>': return g.pick(['crowd.x', 'crowd.z', 'cars.speed', 'cars.x', 'cars.z', 'cars.heading'])
  }
}

function call(g: Gen, ctx: Ctx, ret: Ty | 'void', d: number): string | null {
  const fns = ctx.fns.filter((f) => f.ret === ret)
  if (fns.length === 0) return null
  const f = g.pick(fns)
  return `${f.name}(${f.params.map((p) => expr(g, ctx, p, d - 1)).join(', ')})`
}

/** The columns a `query` puts in scope as the row's scalars. */
const QUERY_COLS: Readonly<Record<'crowd' | 'cars', readonly Var[]>> = {
  crowd: [{ name: 'x', ty: 'f32', mut: false }, { name: 'z', ty: 'f32', mut: false }],
  cars: [{ name: 'x', ty: 'f32', mut: false }, { name: 'z', ty: 'f32', mut: false }, { name: 'speed', ty: 'f32', mut: false }, { name: 'heading', ty: 'f32', mut: false }, { name: 'mode', ty: 'i32', mut: false }],
}

function query(g: Gen, ctx: Ctx, d: number): string {
  const table = g.pick(['crowd', 'cars'] as const)
  const inner: Ctx = { ...child(ctx), vars: [...ctx.vars, ...QUERY_COLS[table]] }
  return `query ${table} where ${expr(g, inner, 'bool', d - 1)}`
}

/** An expression of type `ty`, mostly well typed; a few percent carry a fault so the checker is exercised too. */
function expr(g: Gen, ctx: Ctx, ty: Ty, d: number): string {
  if (g.bool(0.04)) return g.bool() ? expr(g, ctx, g.pick(TYPES), 0) : g.pick(['nothing', 'crowd', 'min', 'print', '"str"', 'ty', 'x4'])
  if (d <= 0 || g.bool(0.3)) return leaf(g, ctx, ty)
  const sub = (t: Ty): string => expr(g, ctx, t, d - 1)
  const roll = g.next()
  const maybeCall = roll > 0.92 ? call(g, ctx, ty, d) : null
  if (maybeCall !== null) return maybeCall
  if (roll > 0.88) return `if ${sub('bool')} { ${sub(ty)} } else { ${sub(ty)} }`
  switch (ty) {
    case 'i32':
      switch (g.int(0, 11)) {
        case 0: return `(${sub('i32')} ${g.pick(['+', '-', '*', '/', '%', '&', '|', '^', '<<', '>>'])} ${sub('i32')})`
        case 1: return `-(${sub('i32')})`
        case 2: return `(${sub(g.pick(['u32', 'f32', 'bool']))}) as i32`
        case 3: return `${g.pick(['min', 'max'])}(${sub('i32')}, ${sub('i32')})`
        case 4: return g.bool() ? `abs(${sub('i32')})` : `clamp(${sub('i32')}, ${sub('i32')}, ${sub('i32')})`
        case 5: return `select(mask(${sub('bool')}), ${sub('i32')}, ${sub('i32')})`
        case 6: return `${sub('[i32; 4]')}[${sub('i32')}]`
        case 7: return `hsum(${sub('i32x4')})`
        case 8: return g.pick(['crowd.n', 'cars.n', 'kernel.law1', 'kernel.law2', 'kernel.law3', 'kernel.flips', 'cars.mode[0]', `cars.mode[${sub('i32')}]`])
        case 9: return query(g, ctx, d)
        case 10: return `${sub(g.pick(['[i32; 4]', 'f32x4', 'u32x8', 'col<f32>']))}.len()`
        default: return `(popcount(${sub('u32')}) as i32)`
      }
    case 'u32':
      switch (g.int(0, 8)) {
        case 0: return `(${sub('u32')} ${g.pick(['+', '-', '*', '/', '%', '&', '|', '^', '<<', '>>'])} ${sub('u32')})`
        case 1: return `(${sub(g.pick(['i32', 'f32', 'bool']))}) as u32`
        case 2: return `${g.pick(['popcount', 'clz', 'ctz', 'demorton2x', 'demorton2y'])}(${sub('u32')})`
        case 3: return `${g.pick(['rotl', 'rotr', 'morton2', 'min', 'max'])}(${sub('u32')}, ${sub('u32')})`
        case 4: return `mask(${sub('bool')})`
        case 5: return `hsum(${sub(g.pick(['u32x4', 'u32x8']))})`
        case 6: return `select(mask(${sub('bool')}), ${sub('u32')}, ${sub('u32')})`
        case 7: return `${sub(g.pick(['u32x4', 'u32x8']))}[${sub('i32')}]`
        default: return `clamp(${sub('u32')}, ${sub('u32')}, ${sub('u32')})`
      }
    case 'f32':
      switch (g.int(0, 9)) {
        case 0: return `(${sub('f32')} ${g.pick(['+', '-', '*', '/', '%'])} ${sub('f32')})`
        case 1: return `-(${sub('f32')})`
        case 2: return `(${sub(g.pick(['i32', 'u32']))}) as f32`
        case 3: return `${g.pick(['sqrt', 'floor', 'ceil', 'trunc', 'abs'])}(${sub('f32')})`
        case 4: return g.bool() ? `${g.pick(['min', 'max'])}(${sub('f32')}, ${sub('f32')})` : `clamp(${sub('f32')}, ${sub('f32')}, ${sub('f32')})`
        case 5: return `hsum(${sub('f32x4')})`
        case 6: return `${sub('f32x4')}${g.pick(['.x', '.y', '.z', '.w', `[${sub('i32')}]`])}`
        case 7: return g.pick(['frame.fps', 'frame.ms', 'frame.p95', `crowd.x[${sub('i32')}]`, `cars.speed[${sub('i32')}]`, `${sub('col<f32>')}[${sub('i32')}]`])
        case 8: return `select(mask(${sub('bool')}), ${sub('f32')}, ${sub('f32')})`
        default: return g.pick(['tune', 'steer']) === 'tune' ? `tune("k${g.int(0, 3)}", ${sub('f32')})` : g.bool() ? `cull(${sub('f32')})` : `steer("f${g.int(0, 3)}", ${sub('f32')})`
      }
    case 'bool':
      switch (g.int(0, 6)) {
        case 0: { const t = g.pick(['i32', 'u32', 'f32'] as const); return `(${sub(t)} ${g.pick(['<', '<=', '>', '>=', '==', '!='])} ${sub(t)})` }
        case 1: return `(${sub('bool')} ${g.pick(['&&', '||', '==', '!='])} ${sub('bool')})`
        case 2: return `!${sub('bool')}`
        case 3: { const v = g.pick(VECTORS); return `${g.pick(['any', 'all'])}(${g.pick(['vlt', 'vle', 'vgt', 'vge', 'veq', 'vne'])}(${sub(v)}, ${sub(v)}))` }
        case 4: return 'kernel.shielded'
        case 5: return `intent(${sub('i32')}, ${sub('f32')}, ${sub('f32')}, ${sub('f32')})`
        default: return `(${sub('bool')} == ${sub('bool')})`
      }
    case 'f32x4': case 'i32x4': case 'u32x4': case 'u32x8': {
      const lane = laneOf(ty)
      switch (g.int(0, 8)) {
        case 0: return `(${sub(ty)} ${g.pick(ty === 'f32x4' ? ['+', '-', '*', '/', '%'] : ['+', '-', '*', '/', '%', '&', '|', '^', '<<', '>>'])} ${sub(ty)})`
        case 1: return ty === 'u32x4' || ty === 'u32x8' ? `~${sub(ty)}` : `-${sub(ty)}`
        case 2: return `${g.pick(['min', 'max'])}(${sub(ty)}, ${sub(ty)})`
        case 3: return ty === 'f32x4' ? `${g.pick(['sqrt', 'abs'])}(${sub(ty)})` : ty === 'i32x4' ? `abs(${sub(ty)})` : `${sub(ty)} ${g.pick(['<<', '>>'])} ${g.int(0, 40)}`
        case 4: { const m = ty === 'u32x8' ? 'u32x8' : g.pick(['f32x4', 'i32x4', 'u32x4']) as Ty; return `select(${g.pick(['vlt', 'vle', 'vgt', 'vge', 'veq', 'vne'])}(${sub(m)}, ${sub(m)}), ${sub(ty)}, ${sub(ty)})` }
        case 5: return ty === 'u32x8' ? `(${sub('u32x8')}) as u32x8` : `(${sub(g.pick(['f32x4', 'i32x4', 'u32x4']))}) as ${ty}`
        case 6: return ty === 'f32x4' ? `load_f32x4(${sub('col<f32>')}, ${sub('i32')})` : ty === 'i32x4' ? `load_i32x4(cars.mode, ${sub('i32')})` : `splat_${ty}(${sub(lane)})`
        case 7: return INT_VECTORS.includes(ty) ? `(${sub(ty)} ${g.pick(['&', '|', '^'])} splat_${ty}(${sub(lane)}))` : `splat_f32x4(${sub('f32')})`
        default: return leaf(g, ctx, ty)
      }
    }
    case '[i32; 4]': return g.bool() ? `[${sub('i32')}, ${sub('i32')}, ${sub('i32')}, ${sub('i32')}]` : `[${sub('i32')}; 4]`
    case 'col<f32>': return leaf(g, ctx, ty)
  }
}

function block(g: Gen, ctx: Ctx, d: number, extra: Partial<Pick<Ctx, 'loop' | 'ret'>> = {}, lead = ''): string {
  const inner = child(ctx, extra)
  const n = g.int(0, d > 0 ? 4 : 2)
  const lines: string[] = lead === '' ? [] : [lead]
  for (let i = 0; i < n; i++) lines.push(stmt(g, inner, d - 1))
  return `{ ${lines.join(' ')} }`
}

const fresh = (ctx: Ctx): string => `v${ctx.names.n++}`

function stmt(g: Gen, ctx: Ctx, d: number): string {
  const roll = g.next()
  if (roll < 0.25) {
    const ty = g.bool(0.6) ? g.pick(SCALARS) : g.pick(TYPES)
    const name = fresh(ctx)
    const mut = g.bool(0.6)
    const src = `let ${mut ? 'mut ' : ''}${name}${g.bool(0.3) ? `: ${ty}` : ''} = ${expr(g, ctx, ty, d)};`
    ctx.vars.push({ name, ty, mut })
    return src
  }
  if (roll < 0.4) {
    const muts = ctx.vars.filter((v) => v.mut)
    const v = muts.length > 0 ? g.pick(muts) : g.pick(ctx.vars.length > 0 ? ctx.vars : [{ name: 'ghost', ty: 'i32', mut: false } as Var])
    if (v.ty === '[i32; 4]' && g.bool(0.7)) return `${v.name}[${expr(g, ctx, 'i32', 1)}] ${g.pick(['=', '+=', '-=', '*=', '<<='])} ${expr(g, ctx, 'i32', d)};`
    if (isVector(v.ty) && g.bool(0.5)) return `${v.name}[${expr(g, ctx, 'i32', 1)}] = ${expr(g, ctx, laneOf(v.ty), d)};`
    const ops = v.ty === 'bool' || v.ty === '[i32; 4]' || v.ty === 'col<f32>' ? ['='] : v.ty === 'f32' || v.ty === 'f32x4' ? ['=', '+=', '-=', '*=', '/=', '%='] : ['=', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<=', '>>=']
    return `${v.name} ${g.pick(ops)} ${expr(g, ctx, v.ty, d)};`
  }
  if (roll < 0.5) {
    const chain = g.bool(0.3) ? ` else if ${expr(g, ctx, 'bool', d)} ${block(g, ctx, d)}` : ''
    return `if ${expr(g, ctx, 'bool', d)} ${block(g, ctx, d)}${chain}${g.bool(0.5) ? ` else ${block(g, ctx, d)}` : ''}`
  }
  if (roll < 0.58) {
    const c = fresh(ctx)
    ctx.vars.push({ name: c, ty: 'i32', mut: true })
    return `let mut ${c} = 0; while ${c} < ${g.int(0, 50)} ${block(g, ctx, d, { loop: true }, `${c} += 1;`)}`
  }
  if (roll < 0.64) {
    const i = fresh(ctx)
    const inner = child(ctx, { loop: true })
    inner.vars.push({ name: i, ty: 'i32', mut: false })
    return `for ${i} in ${expr(g, ctx, 'i32', 1)}${g.bool(0.3) ? '..=' : '..'}${expr(g, ctx, 'i32', 1)} ${block(g, inner, d)}`
  }
  if (roll < 0.68) return `loop ${block(g, ctx, d, { loop: true }, g.bool(0.8) ? `if ${expr(g, ctx, 'bool', 1)} { break; }` : '')}`
  if (roll < 0.73) return ctx.loop || g.bool(0.1) ? g.pick(['break;', 'continue;']) : `print(${expr(g, ctx, 'i32', d)});`
  if (roll < 0.78) {
    if (ctx.ret === null) return g.bool(0.1) ? 'return;' : `print(${expr(g, ctx, 'bool', d)});`
    return ctx.ret === 'void' ? 'return;' : `return ${expr(g, ctx, ctx.ret, d)};`
  }
  if (roll < 0.9) {
    const n = g.int(0, 3)
    const args: string[] = []
    for (let i = 0; i < n; i++) args.push(g.bool(0.15) ? g.pick(['"text"', '"tab\\tnl\\n"', '"q\\"q"']) : expr(g, ctx, g.pick(TYPES), d))
    return `${g.pick(['print', 'println'])}(${args.join(', ')});`
  }
  if (roll < 0.95) {
    const c = call(g, ctx, g.pick(['void', ...TYPES] as const), d)
    return c === null ? `${expr(g, ctx, g.pick(SCALARS), d)};` : `${c};`
  }
  return block(g, ctx, d)
}

function fnDecl(g: Gen, ctx: Ctx, i: number): string {
  const params: Var[] = []
  for (let k = g.int(0, 2); k > 0; k--) params.push({ name: `p${params.length}`, ty: g.pick(TYPES), mut: false })
  const ret: Ty | 'void' = g.bool(0.75) ? g.pick(TYPES) : 'void'
  ctx.fns.push({ name: `f${i}`, params: params.map((p) => p.ty), ret })
  const inner: Ctx = { vars: [...params], fns: ctx.fns, loop: false, ret, names: ctx.names }
  const body: string[] = []
  for (let k = g.int(0, 3); k > 0; k--) body.push(stmt(g, inner, 1))
  const tail = ret === 'void' ? (g.bool(0.3) ? 'print(0)' : '') : expr(g, inner, ret, 2)
  return `fn f${i}(${params.map((p) => `${p.name}: ${p.ty}`).join(', ')})${ret === 'void' ? '' : ` -> ${ret}`} { ${body.join(' ')} ${tail} }`
}

/** One grammar-shaped program; one in twenty is then mangled a little so the parser meets near misses too. */
function program(g: Gen): string {
  const ctx: Ctx = { vars: [], fns: [], loop: false, ret: null, names: { n: 0 } }
  const parts: string[] = []
  for (let i = g.int(0, 2); i > 0; i--) parts.push(fnDecl(g, ctx, parts.length))
  for (let i = g.int(1, 6); i > 0; i--) parts.push(stmt(g, ctx, 2))
  let src = parts.join(g.bool(0.3) ? '\n' : ' ')
  if (g.bool(0.05) && src.length > 2) {
    const at = g.int(0, src.length - 1)
    src = g.bool() ? src.slice(0, at) + src.slice(at + 1) : src.slice(0, at) + g.pick([...OPS, ...JUNK, ...KEYWORDS]) + src.slice(at)
  }
  return src
}

// ---------------------------------------------------------------------------------------------------
// Random hosts

/** The data of a random host; two hosts built from it behave identically, so a twin session can be compared. */
interface HostData {
  readonly kind: 'none' | 'undefined' | 'throwing' | 'tables'
  readonly tables: NoirTables
  readonly write: boolean
  readonly writeThrows: boolean
  readonly locked: string | undefined
  readonly answer: number
}

function hostData(g: Gen): HostData {
  const roll = g.next()
  const kind: HostData['kind'] = roll < 0.15 ? 'none' : roll < 0.25 ? 'undefined' : roll < 0.33 ? 'throwing' : 'tables'
  const odd = (): number => (g.bool(0.1) ? g.pick([Number.NaN, Infinity, -Infinity, 1e38, -0]) : g.next() * 200 - 100)
  const column = (n: number): Float32Array => Float32Array.from({ length: n }, odd)
  const len = (): number => g.pick([0, 1, 4, 10])
  const n = (): number => g.pick([0, 1, 4, 10, -1, Number.NaN, 2.5, 100])
  const ca = len()
  const tables: NoirTables = {
    crowd: { n: n(), x: column(len()), z: column(len()) },
    cars: { n: n(), x: column(ca), z: column(ca), heading: column(ca), speed: column(ca), mode: Int32Array.from({ length: ca }, () => g.int(0, 2)) },
    kernel: { law1: g.int(-5, 5), law2: g.int(0, 3), law3: g.int(0, 3), flips: g.int(0, 1000), shielded: g.bool() },
    frame: { fps: odd(), ms: odd(), p95: odd() },
  }
  return { kind, tables, write: g.bool(0.5), writeThrows: g.bool(0.2), locked: g.bool(0.3) ? g.pick(['no writes here', '']) : undefined, answer: g.next() * 10 - 5 }
}

function host(d: HostData): NoirHost | null | undefined {
  if (d.kind === 'none') return null
  if (d.kind === 'undefined') return undefined
  if (d.kind === 'throwing') return { tables: () => { throw new Error('tables unavailable') } }
  const h: { tables(): NoirTables; write?: NoirHost['write']; locked?: string } = { tables: () => d.tables }
  if (d.locked !== undefined) h.locked = d.locked
  if (d.write) {
    const answer = (): number => { if (d.writeThrows) throw new Error('write refused'); return d.answer }
    h.write = { tune: answer, intent: () => answer() > 0, cull: answer, steer: answer }
  }
  return h
}

// ---------------------------------------------------------------------------------------------------
// The properties

function runNever(s: NoirSession, src: string, h: NoirHost | null | undefined): NoirResult {
  try {
    return s.run(src, h, FUZZ_LIMITS)
  } catch (e) {
    return assert.fail(`run threw ${e instanceof Error ? e.message : String(e)} on ${JSON.stringify(src)}`)
  }
}

function wellFormed(r: NoirResult, src: string): void {
  const why = JSON.stringify(src)
  assert.ok(Array.isArray(r.out), why)
  for (const line of r.out) assert.equal(typeof line, 'string', why)
  assert.ok(Number.isInteger(r.steps) && r.steps >= 0 && r.steps <= FUZZ_LIMITS.steps, `${r.steps} steps on ${why}`)
  assert.ok(Array.isArray(r.defined), why)
  if (r.error !== undefined) {
    assert.equal(typeof r.error, 'string', why)
    assert.ok(!r.error.startsWith('internal error'), `${r.error} on ${why}`)
  }
}

function usable(s: NoirSession, src: string): void {
  const u = s.run('print(1);', null, FUZZ_LIMITS)
  assert.deepEqual([u.out, u.error], [['1'], undefined], `the session is not usable after ${JSON.stringify(src)}`)
}

/** Runs `cases` sources from `make` on a session and its twin (renewed every 50 cases), checking every property. */
function property(name: string, seed: number, cases: number, make: (g: Gen) => string): { ran: number; failed: number; printed: number } {
  const g = gen(seed)
  let s = new NoirSession(FUZZ_LIMITS)
  let twin = new NoirSession(FUZZ_LIMITS)
  let failed = 0
  let printed = 0
  for (let i = 0; i < cases; i++) {
    if (i % 50 === 0) { s = new NoirSession(FUZZ_LIMITS); twin = new NoirSession(FUZZ_LIMITS) }
    const src = make(g)
    const data = hostData(g)
    let r: NoirResult
    let r2: NoirResult
    try {
      r = runNever(s, src, host(data))
      r2 = runNever(twin, src, host(data))
      wellFormed(r, src)
      assert.deepEqual(r2, r, `the twin session disagrees on ${JSON.stringify(src)}`)
      const listing = s.asm(src)
      assert.ok(Array.isArray(listing.out) && (listing.error === undefined ? listing.out.length > 0 : listing.out.length === 0), `asm on ${JSON.stringify(src)}`)
      usable(s, src)
    } catch (e) {
      throw new Error(`property '${name}' failed on case ${i} of seed ${seed}: ${e instanceof Error ? e.message : String(e)}`, { cause: e })
    }
    if (r.error !== undefined) failed++
    printed += r.out.length
  }
  return { ran: cases, failed, printed }
}

test('token soup: 1200 seeded lines never throw out of run or asm, never pass the step budget, and leave the session usable', () => {
  const r = property('soup', 0xc0ffee, 1200, soup)
  assert.equal(r.ran, 1200)
  assert.ok(r.failed > 1000, `${r.failed} of the soups failed to compile, as soup should`)
})

test('grammar-shaped programs: 1200 seeded programs never throw, never pass the step budget, agree with a twin session, and leave the session usable', () => {
  const r = property('grammar', 0x110, 1200, program)
  assert.equal(r.ran, 1200)
  assert.ok(r.failed < 1100, `${r.failed} of 1200 failed: the generator should mostly produce programs that compile`)
  assert.ok(r.failed > 100, `${r.failed} of 1200 failed: the faults should reach the checker and the VM`)
  assert.ok(r.printed > 500, `${r.printed} lines printed: the programs should run`)
})

test('adversarial shapes: deep nesting, long lines, odd characters and runaway programs are all error text or output, never a throw', () => {
  const s = new NoirSession(FUZZ_LIMITS)
  const cases = [
    `print(${'('.repeat(5000)}1${')'.repeat(5000)});`,
    `print(${'-'.repeat(20000)}1);`,
    '{'.repeat(5000) + '}'.repeat(5000),
    `let q = ${'['.repeat(3000)}1${']'.repeat(3000)};`,
    `print(${'abs('.repeat(3000)}1${')'.repeat(3000)});`,
    `let t: ${'['.repeat(400)}i32${'; 1]'.repeat(400)} = 1;`,
    `if true ${'{ if true '.repeat(300)}{ }${' }'.repeat(300)}`,
    `print(${Array(3000).fill('1').join(' + ')});`,
    `print(${Array(2000).fill('1').join(', ')});`,
    ' '.repeat(100_000),
    'x'.repeat(100_000),
    `print(${'"a'.repeat(50)});`,
    '"\u0000ÿ\ud800"',
    'let é = 1;',
    'print(1);\r\nprint(2);\r\n',
    '/*'.repeat(100),
    'fn f() -> i32 { f() } print(f());',
    'loop { let a = [0; 1000]; }',
    'let mut i = 0u; loop { i += 1u; if i == 0u { break; } }',
    'for i in -2147483648..2147483647 { }',
    'fn f(a: [i32; 1048576]) { } f([0; 1048576]);',
    'let a = [[0; 1024]; 1024]; print(a[0][0]);',
    'print([0; 1048576].len(), [[0; 1048576]; 1048576].len());',
    `fn f(${Array.from({ length: 200 }, (_, i) => `p${i}: i32`).join(', ')}) -> i32 { p0 } print(f(${Array(200).fill('1').join(', ')}));`,
    `print(${Array.from({ length: 300 }, (_, i) => `(${i} as f32)`).join(' + ')});`,
    `if true { } ${'else if true { } '.repeat(5000)}`,
    `let x = if true { 1 } ${'else if true { 1 } '.repeat(3000)}else { 2 };`,
    `let mut q = 0; ${'q = q + 1; '.repeat(3000)}print(q);`,
  ]
  for (const src of cases) {
    const r = runNever(s, src, null)
    wellFormed(r, src)
    usable(s, src)
    assert.deepEqual(runNever(new NoirSession(FUZZ_LIMITS), src, null), r, 'deterministic')
  }
  assert.equal(s.run(cases[0]!, null, FUZZ_LIMITS).error, '1:262: nesting deeper than 256 levels')
  assert.equal(s.run(cases[16]!, null, FUZZ_LIMITS).error, 'stack overflow (depth 64)')
  assert.equal(s.run(cases[18]!, null, FUZZ_LIMITS).error, 'step budget exhausted (20000)')
  assert.equal(s.run(cases[20]!, null, FUZZ_LIMITS).error, 'memory exhausted')
  assert.match(s.run(cases[7]!, null, FUZZ_LIMITS).error ?? '', /^1:\d+: nesting deeper than 256 levels$/, 'a long left-leaning chain is as deep as a nest')
  assert.deepEqual(s.run(`print(${Array(200).fill('1').join(' + ')});`, null, FUZZ_LIMITS).out, ['200'], 'two hundred terms are fine')
  assert.match(s.run(cases[25]!, null, FUZZ_LIMITS).error ?? '', /nesting deeper than 256 levels$/)
  assert.deepEqual(s.run(cases[27]!, null, FUZZ_LIMITS).out, ['3000'], 'three thousand statements in a row are not nesting')
})

test('random hosts: tables with odd counts, lengths and values, writes that throw, and no host at all never throw out of run', () => {
  const g = gen(99)
  const s = new NoirSession(FUZZ_LIMITS)
  const probes = [
    'print(crowd.n, cars.n, kernel.law1, kernel.shielded, frame.fps, frame.ms, frame.p95, crowd.x, cars.mode);',
    'let mut t = 0.0; for i in 0..crowd.n { t += crowd.x[i] + crowd.z[i]; } print(t, query crowd where x > z);',
    'let mut acc = splat_f32x4(0.0); let mut i = 0; while i < cars.n { acc = acc + load_f32x4(cars.speed, i); i += 4; } print(acc, load_i32x4(cars.mode, 1), query cars where mode == 1 && speed > 0.0);',
    'print(tune("k", 1.0), intent(0, 0.5, 0.0, 0.0), cull(0.5), steer("s", -1.0));',
    'print(cars.speed[cars.n - 1], crowd.x[0]);',
  ]
  for (let i = 0; i < 400; i++) {
    const data = hostData(g)
    const src = g.pick(probes)
    const r = runNever(s, src, host(data))
    wellFormed(r, src)
    assert.deepEqual(runNever(new NoirSession(FUZZ_LIMITS), src, host(data)), r)
    if (data.kind === 'throwing') assert.equal(r.error, 'tables unavailable')
    if (data.kind === 'none' && src === probes[0]) assert.deepEqual(r.out, ['0 0 0 false 0 0 0 col<f32>[0] col<i32>[0]'])
  }
  usable(s, 'random hosts')
  assert.deepEqual(s.run(probes[0]!, { tables: () => EMPTY_TABLES }, FUZZ_LIMITS).out, ['0 0 0 false 0 0 0 col<f32>[0] col<i32>[0]'])
})

// ---------------------------------------------------------------------------------------------------
// The line surface, pinned by a golden digest

// What this guards: slice 2 gives Crimson Noir Script a second surface, programs kept in files, with words, types and
// orders that only a file has. That file surface must leave the line surface byte for byte as it was: every noir line
// typed at the console gives the same output, error, step count, fault and defined names, and `noir asm` the same
// listing or error. The digests below were computed on the language code of b1250e7 and must never move.

/** Programs per digest, so a failure names the run of programs (by index) whose results changed. */
const BLOCK = 50
const FNV_BASIS = 0x811c9dc5
const FNV_PRIME = 0x01000193

/** FNV-1a, 32 bits, over the UTF-16LE bytes of a text, so every code unit counts, a lone surrogate too. */
function fnv1a(hash: number, text: string): number {
  let h = hash
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i)
    h = Math.imul(h ^ (c & 0xff), FNV_PRIME) >>> 0
    h = Math.imul(h ^ (c >>> 8), FNV_PRIME) >>> 0
  }
  return h
}

const hex = (h: number): string => h.toString(16).padStart(8, '0')

/** One line's canonical text: what `asm` gave (out, error), then what `run` gave (out, error, steps, fault, defined). */
const canon = (listing: NoirResult, r: NoirResult): string =>
  `${JSON.stringify([listing.out, listing.error ?? null, r.out, r.error ?? null, r.steps, r.fault ?? null, r.defined])}\n`

interface Line { readonly src: string; readonly host: NoirHost | null | undefined }

/**
 * One entry per block of 50 lines, `label first-last digest`. Each line is listed by `asm` and then run, with `limits`
 * when given (as the console passes the elite tier's). The session from `open` is renewed at every block, as the fuzz
 * properties renew theirs every 50 cases, so a line also meets what the lines before it in its block defined; with
 * `each`, every line gets a fresh one.
 */
function blockDigests(label: string, lines: readonly Line[], open: () => NoirSession, limits?: NoirLimits, each = false): string[] {
  const entries: string[] = []
  let s = open()
  let h = FNV_BASIS
  for (let i = 0; i < lines.length; i++) {
    if (i % BLOCK === 0) h = FNV_BASIS
    if (i > 0 && (each || i % BLOCK === 0)) s = open()
    const { src, host: h0 } = lines[i]!
    const listing = s.asm(src)
    const r = limits === undefined ? s.run(src, h0) : s.run(src, h0, limits)
    h = fnv1a(h, canon(listing, r))
    if (i % BLOCK === BLOCK - 1 || i === lines.length - 1) entries.push(`${label} ${i - (i % BLOCK)}-${i} ${hex(h)}`)
  }
  return entries
}

/** The first `count` cases of a fuzz property, made exactly as `property` makes them: the source, then its random host. */
function corpus(seed: number, count: number, make: (g: Gen) => string): Line[] {
  const g = gen(seed)
  const lines: Line[] = []
  for (let i = 0; i < count; i++) {
    const src = make(g)
    lines.push({ src, host: host(hostData(g)) })
  }
  return lines
}

/** The city of session.test.ts's fake host, copied here (a test cannot import another): ten crowd rows, three cars. */
const CITY: NoirTables = {
  crowd: { n: 10, x: Float32Array.from([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]), z: Float32Array.from([0.5, -0.5, 1.5, -1.5, 2.5, -2.5, 3.5, -3.5, 4.5, -4.5]) },
  cars: { n: 3, x: Float32Array.of(0, 10, 20), z: Float32Array.of(0, -10, 5), heading: Float32Array.of(0, 1.5, 3), speed: Float32Array.of(3, 6, 9.5), mode: Int32Array.of(0, 1, 2) },
  kernel: { law1: 1, law2: 2, law3: 3, flips: 4, shielded: true },
  frame: { fps: 60, ms: 16.5, p95: 20.25 },
}
/** Its writes, as the fake answers them. */
const CITY_WRITES: NoirWrites = {
  tune: (_key, value) => value * 2,
  intent: (car) => car === 1,
  cull: (density) => density + 1,
  steer: (feature, value) => { if (feature === 'boom') throw new Error('steer refused'); return -value },
}
/** The elite tier's host at the console: the city and its four writes. */
const ELITE_HOST: NoirHost = { tables: () => CITY, write: CITY_WRITES }
/** A lane's host, as 08_Swarm/lanes.ts builds it: the city, `intent` alone, the operator's knobs refused. */
const LANE_HOST: NoirHost = {
  tables: () => CITY,
  write: { intent: CITY_WRITES.intent, tune: () => { throw new Error('not a lane knob') }, cull: () => { throw new Error('not a lane knob') }, steer: () => { throw new Error('not a lane knob') } },
  locked: 'lane: no write surface',
}

/**
 * The ten console lessons' lines (lessons.ts as of b1250e7), copied as text so that a later edit to a lesson does not
 * move the digest. They run in order on one session, as at the console, through the noir command's own split: words,
 * asm and a line to run.
 */
const LESSON_LINES: readonly string[] = [
  'noir print("hello");',
  'noir print(2 + 3);',
  'noir print(2 + 3 * 4, (2 + 3) * 4);',
  'noir let apples = 3; print(apples);',
  'noir print(apples + 2);',
  'noir apples = 4;',
  'noir let mut count = 0; print(count);',
  'noir count += 1; print(count);',
  'noir print(7 / 2, 7.0 / 2.0);',
  'noir let cats = 3; let cake = 1.5; print(cats + cake);',
  'noir let cats = 3; let cake = 1.5; print(cats as f32 + cake);',
  'noir print(0u - 1u);',
  'noir print(3 > 2, 2 > 3);',
  'noir for i in 0..3 { print(i); }',
  'noir let n = 7; if n % 2 == 0 { print("even"); } else { print("odd"); }',
  'noir let mut total = 0; for i in 1..=10 { total += i; } print(total);',
  'noir let mut k = 1; while k < 100 { k *= 2; } print(k);',
  'noir fn sq(x: i32) -> i32 { x * x } print(sq(4));',
  'noir print(sq(sq(3)));',
  'noir fn sign(x: i32) -> i32 { if x > 0 { 1 } else if x < 0 { -1 } else { 0 } } print(sign(-5), sign(0), sign(9));',
  'noir words',
  'noir print(crowd.n, cars.n);',
  'noir print(query cars where mode == 2);',
  'noir print(frame.fps, kernel.law1);',
  'noir crowd = 1;',
  'noir loop { }',
  'noir let a = [1, 2, 3]; print(a[3]);',
  'noir print(1); print(10 / 0); print(2);',
  'noir fn down(n: i32) -> i32 { down(n + 1) } print(down(0));',
  'noir print(0b0110 & 0b0011, 0b0110 | 0b0011);',
  'noir print(1 << 3, 40 >> 2);',
  'noir print(popcount(0b1011u));',
  'noir print(f32x4(1, 2, 3, 4) + f32x4(10, 20, 30, 40));',
  'noir print(f32x4(1, 2, 3, 4) * splat_f32x4(2.0));',
  'noir print(hsum(f32x4(1, 2, 3, 4)));',
  'noir print(load_f32x4(crowd.x, 0));',
  'noir asm print(1 + 2);',
  'noir asm print(1.5 + 2.5);',
  'noir asm for i in 0..3 { print(i); }',
]

/** The lessons' digest on one console session (LIMITS) with the given host: `words` is its list, `asm X` the listing of X. */
function lessonDigest(label: string, h0: NoirHost | null): string {
  const s = new NoirSession()
  let h = FNV_BASIS
  for (const line of LESSON_LINES) {
    const rest = line.slice('noir'.length).trim()
    if (rest === 'words') h = fnv1a(h, `${JSON.stringify(s.words())}\n`)
    else if (rest.startsWith('asm ')) {
      const listing = s.asm(rest.slice(3).trim())
      h = fnv1a(h, `${JSON.stringify([listing.out, listing.error ?? null])}\n`)
    } else h = fnv1a(h, canon(s.asm(rest), s.run(rest, h0)))
  }
  return `${label} 0-${LESSON_LINES.length - 1} ${hex(h)}`
}

/** The adversarial shapes of the test above, as text (that test keeps its own list and its own pinned errors). */
function adversarial(): Line[] {
  return [
    `print(${'('.repeat(5000)}1${')'.repeat(5000)});`,
    `print(${'-'.repeat(20000)}1);`,
    '{'.repeat(5000) + '}'.repeat(5000),
    `let q = ${'['.repeat(3000)}1${']'.repeat(3000)};`,
    `print(${'abs('.repeat(3000)}1${')'.repeat(3000)});`,
    `let t: ${'['.repeat(400)}i32${'; 1]'.repeat(400)} = 1;`,
    `if true ${'{ if true '.repeat(300)}{ }${' }'.repeat(300)}`,
    `print(${Array(3000).fill('1').join(' + ')});`,
    `print(${Array(2000).fill('1').join(', ')});`,
    ' '.repeat(100_000),
    'x'.repeat(100_000),
    `print(${'"a'.repeat(50)});`,
    '"\u0000ÿ\ud800"',
    'let é = 1;',
    'print(1);\r\nprint(2);\r\n',
    '/*'.repeat(100),
    'fn f() -> i32 { f() } print(f());',
    'loop { let a = [0; 1000]; }',
    'let mut i = 0u; loop { i += 1u; if i == 0u { break; } }',
    'for i in -2147483648..2147483647 { }',
    'fn f(a: [i32; 1048576]) { } f([0; 1048576]);',
    'let a = [[0; 1024]; 1024]; print(a[0][0]);',
    'print([0; 1048576].len(), [[0; 1048576]; 1048576].len());',
    `fn f(${Array.from({ length: 200 }, (_, i) => `p${i}: i32`).join(', ')}) -> i32 { p0 } print(f(${Array(200).fill('1').join(', ')}));`,
    `print(${Array.from({ length: 300 }, (_, i) => `(${i} as f32)`).join(' + ')});`,
    `if true { } ${'else if true { } '.repeat(5000)}`,
    `let x = if true { 1 } ${'else if true { 1 } '.repeat(3000)}else { 2 };`,
    `let mut q = 0; ${'q = q + 1; '.repeat(3000)}print(q);`,
  ].map((src) => ({ src, host: null }))
}

/**
 * Lines that reach the city, its writes and the first walk's exam (the random-host probes above, and three exam
 * calls), then lines built from the words, types and `#!` that only a program file is to have. On a line each must
 * keep giving what it gives now: a working name, or the error it has always had.
 */
const PROBES: readonly string[] = [
  'print(crowd.n, cars.n, kernel.law1, kernel.shielded, frame.fps, frame.ms, frame.p95, crowd.x, cars.mode);',
  'let mut t = 0.0; for i in 0..crowd.n { t += crowd.x[i] + crowd.z[i]; } print(t, query crowd where x > z);',
  'let mut acc = splat_f32x4(0.0); let mut i = 0; while i < cars.n { acc = acc + load_f32x4(cars.speed, i); i += 4; } print(acc, load_i32x4(cars.mode, 1), query cars where mode == 1 && speed > 0.0);',
  'print(tune("k", 1.0), intent(0, 0.5, 0.0, 0.0), cull(0.5), steer("s", -1.0));',
  'print(cars.speed[cars.n - 1], crowd.x[0]);',
  'print(verify_ring0());',
  'print(spawn_subagents(24, "sim2real_workplaces"));',
  'print(1); print(unlock_city(1u, 1)); print(2);',
  'exit(1);',
  'eprint(1);',
  'let exit = 3; print(exit);',
  'let read_byte = 1; let has_input = 2; let put_byte = 3; let arg_count = 4; let read_i32 = 5; let eprintln = 6; print(read_byte + has_input + put_byte + arg_count + read_i32 + eprintln);',
  '#!/bin/cns\nprint(1);',
  'let x: u8 = 1;',
  'let u8 = 1; let struct = 2; print(u8 + struct);',
  'let m = [[0; 2]; 2]; m[1][0] = 3;',
  'print(arg_count(), arg_i32(0), arg_f32(0), read_byte(), has_input(), read_i32(), read_f32());',
  'put_byte(65); eprintln(1);',
]

/** The pinned digests, computed on b1250e7. A changed entry names its corpus and the index range of its block. */
const GOLDEN: readonly string[] = [
  'token soup 0-49 1c134005',
  'token soup 50-99 895e994d',
  'token soup 100-149 5dfac2b5',
  'token soup 150-199 fb1fb05d',
  'token soup 200-249 25548fa5',
  'token soup 250-299 7a44e255',
  'token soup 300-349 b1a55cc5',
  'token soup 350-399 26a85add',
  'token soup 400-449 a4d7bff5',
  'token soup 450-499 aada70ed',
  'token soup 500-549 ef753345',
  'token soup 550-599 05aa05e5',
  'token soup 600-649 d264d2dd',
  'token soup 650-699 a884c7fd',
  'token soup 700-749 1719ea95',
  'token soup 750-799 25c0eeb5',
  'token soup 800-849 44cbe97d',
  'token soup 850-899 52e510ad',
  'token soup 900-949 81dedb1d',
  'token soup 950-999 406d73bd',
  'token soup 1000-1049 cc88dca5',
  'token soup 1050-1099 52dee31d',
  'token soup 1100-1149 75f55265',
  'token soup 1150-1199 507feddd',
  'grammar 0-49 291f2aa4',
  'grammar 50-99 d6fb7baf',
  'grammar 100-149 1bb7e892',
  'grammar 150-199 c4f96d1b',
  'grammar 200-249 ca94536d',
  'grammar 250-299 84caf157',
  'grammar 300-349 5d6d2810',
  'grammar 350-399 9caee3ec',
  'grammar 400-449 a7040897',
  'grammar 450-499 949b4786',
  'grammar 500-549 46fac7c7',
  'grammar 550-599 5cd00c04',
  'grammar 600-649 79c5bbd7',
  'grammar 650-699 c96bad9b',
  'grammar 700-749 fc3736fd',
  'grammar 750-799 bc6b6033',
  'grammar 800-849 b9872153',
  'grammar 850-899 501683e7',
  'grammar 900-949 67ea0a68',
  'grammar 950-999 84fc6e24',
  'grammar 1000-1049 4c7ae6e4',
  'grammar 1050-1099 d96930c8',
  'grammar 1100-1149 93970f85',
  'grammar 1150-1199 3c17f350',
  'adversarial 0-27 4a1c0900',
  'lessons, no city 0-38 879f2997',
  'lessons, a city 0-38 9033ca9b',
  'grammar, elite 0-49 e39c1d55',
  'grammar, elite 50-99 a23147c3',
  'grammar, elite 100-149 4db7e097',
  'grammar, elite 150-199 644fc101',
  'grammar, lane 0-49 74ff765d',
  'grammar, lane 50-99 a23147c3',
  'grammar, lane 100-149 25c796bf',
  'grammar, lane 150-199 4f865dcd',
  'probes, console 0-17 69c8435d',
  'probes, elite 0-17 f6b458a4',
  'probes, lane 0-17 058bb476',
]

test('golden digest: every noir line of the fuzz corpora, the adversarial shapes, the lessons and the probes, at the fuzz, console, elite and lane limits, gives exactly what it gave on b1250e7', () => {
  const fuzz = (): NoirSession => new NoirSession(FUZZ_LIMITS)
  const prompt = (): NoirSession => new NoirSession()
  const lane = (): NoirSession => new NoirSession(LANE_LIMITS, { tableRoom: true })
  const grammar = corpus(0x110, 1200, program)
  const subset = grammar.slice(0, 200)
  const probes = (h0: NoirHost): Line[] => PROBES.map((src) => ({ src, host: h0 }))
  const actual = [
    ...blockDigests('token soup', corpus(0xc0ffee, 1200, soup), fuzz, FUZZ_LIMITS),
    ...blockDigests('grammar', grammar, fuzz, FUZZ_LIMITS),
    ...blockDigests('adversarial', adversarial(), fuzz, FUZZ_LIMITS),
    lessonDigest('lessons, no city', null),
    lessonDigest('lessons, a city', { tables: () => CITY }),
    ...blockDigests('grammar, elite', subset.map(({ src }) => ({ src, host: ELITE_HOST })), prompt, ELITE_LIMITS),
    ...blockDigests('grammar, lane', subset.map(({ src }) => ({ src, host: LANE_HOST })), lane),
    ...blockDigests('probes, console', probes({ tables: () => CITY }), prompt, undefined, true),
    ...blockDigests('probes, elite', probes(ELITE_HOST), prompt, ELITE_LIMITS, true),
    ...blockDigests('probes, lane', probes(LANE_HOST), lane, undefined, true),
  ]
  assert.deepEqual(actual, GOLDEN)
})

// ---------------------------------------------------------------------------------------------------
// Runs that pause, against the run in one go

// What this guards: a program in a file is to run in turns, a quantum of steps at a time (vm.ts begin and resume), and
// `execute` is itself one resume with no quota. Cut into any quanta, a run must print the same lines, fail with the
// same error and fault, take the same steps and leave the same bytes in its arena as the same run in one go.

/**
 * A corpus line compiled alone, as a fresh session compiles it, with its host's surface as the session passes it; null
 * when it does not compile. A host whose tables throw gives empty tables here (the session would answer the throw and
 * not run the line), so that the line still runs both ways.
 */
function runnable(line: Line, limits: NoirLimits): Omit<RunInput, 'arena'> | null {
  let compiled
  try {
    compiled = compile(check(parse(line.src), { globals: new Map(), fns: new Map(), nextFnIndex: 0 }), { globalTop: 0, cells: limits.cells, lineCells: limits.cells })
  } catch {
    return null
  }
  const h = line.host
  let tables: NoirTables = EMPTY_TABLES
  try {
    tables = h?.tables() ?? EMPTY_TABLES
  } catch {
    // Empty tables, as above.
  }
  const write = h?.write
  const exam = h?.exam
  return {
    fns: compiled.fns, main: compiled.main, globalTop: compiled.globalTop, tables,
    write: typeof write === 'object' && write !== null ? write : undefined, locked: h?.locked ?? DEFAULT_LOCKED,
    exam: typeof exam === 'object' && exam !== null ? exam : undefined, noExam: h?.noExam ?? DEFAULT_NO_EXAM,
    limits,
  }
}

/** Runs `base` on `arena`, zeroed first, in quanta of `quantum` until it ends or fails. A resume that never advances fails the test. */
function sliced(base: Omit<RunInput, 'arena'>, arena: Arena, quantum: number): { r: ResumeOutput; resumes: number } {
  arena.i32.fill(0)
  const input: RunInput = { ...base, arena }
  const st = begin(input)
  for (let resumes = 1; resumes <= base.limits.steps + 2; resumes++) {
    const r = resume(input, st, quantum)
    if (r.paused !== true) return { r, resumes }
  }
  return assert.fail(`quantum ${quantum}: the run never ended`)
}

/** The first cell at which two arenas differ, or -1. */
function firstDiff(a: Int32Array, b: Int32Array): number {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return i
  return -1
}

/** What a run gave, for comparing: its output, error, steps and fault. */
const ran = (r: RunOutput): unknown => ({ out: r.out, error: r.error ?? null, steps: r.steps, fault: r.fault ?? null })

/**
 * Every line of `lines` that compiles, run once by `execute` and once per quantum through begin and resume, each on a
 * zeroed arena of `limits.cells`. Counts the lines that ran, the sliced runs that paused at least once, and the lines
 * that met the budget.
 */
function slicing(label: string, lines: readonly Line[], limits: NoirLimits, quanta: readonly number[]): { ran: number; paused: number; gas: number } {
  const whole = makeArena(limits.cells)
  const cut = makeArena(limits.cells)
  const count = { ran: 0, paused: 0, gas: 0 }
  for (let i = 0; i < lines.length; i++) {
    const base = runnable(lines[i]!, limits)
    if (base === null) continue
    count.ran++
    whole.i32.fill(0)
    const one = execute({ ...base, arena: whole })
    if (one.fault === 'gas') count.gas++
    for (const quantum of quanta) {
      const { r, resumes } = sliced(base, cut, quantum)
      const why = `${label} ${i}, quantum ${quantum}: ${JSON.stringify(lines[i]!.src)}`
      assert.equal(r.paused, undefined, why)
      assert.deepEqual(ran(r), ran(one), why)
      const at = firstDiff(whole.i32, cut.i32)
      assert.equal(at, -1, `${why}: the arenas differ at cell ${at}`)
      if (resumes > 1) count.paused++
    }
  }
  return count
}

test('slicing: every corpus line run in quanta of 7, 64 and 4096 steps (a 20000-step budget), and the first 200 of each corpus in quanta of 1 and 2 (5000), gives the output, error, steps, fault and arena of the run in one go', () => {
  const soups = corpus(0xc0ffee, 1200, soup)
  const programs = corpus(0x110, 1200, program)
  const narrow: NoirLimits = { ...FUZZ_LIMITS, steps: 5_000 }
  assert.equal(FUZZ_LIMITS.steps, 20_000)
  const counts = {
    soup: slicing('token soup', soups, FUZZ_LIMITS, [7, 64, 4096]),
    grammar: slicing('grammar', programs, FUZZ_LIMITS, [7, 64, 4096]),
    adversarial: slicing('adversarial', adversarial(), FUZZ_LIMITS, [7, 64, 4096]),
    soupFine: slicing('token soup', soups.slice(0, 200), narrow, [1, 2]),
    grammarFine: slicing('grammar', programs.slice(0, 200), narrow, [1, 2]),
  }
  // Most corpus lines carry a fault the checker refuses (the soups all do); what compiles must still reach the VM in
  // numbers, pause, and meet the budget while sliced.
  const seen = JSON.stringify(counts)
  assert.ok(counts.grammar.ran > 150 && counts.adversarial.ran > 5 && counts.grammarFine.ran > 20, `${seen}: the corpora should reach the VM`)
  assert.ok(counts.grammar.paused > 150 && counts.grammarFine.paused > 40, `${seen}: the sliced runs should pause`)
  assert.ok(counts.grammar.gas + counts.adversarial.gas > 10 && counts.grammarFine.gas > 0, `${seen}: some sliced runs should meet the budget`)
})

// ---------------------------------------------------------------------------------------------------
// The line table, against the code without it

// What this guards: a program in a file is to be compiled with a line table (compiler.ts `lines`), so that a failure
// can name the line it happened on; a noir line never is. The table sits beside the code: compiled with it, every
// line of the corpora must give the same code words, pools, frame and ceiling (or the same error) as without it, and
// the table must be well formed and name the line of every statement, block tail and `else if` of its function.

/** A source compiled alone, as a fresh session would, with or without the table: the line and tree, or the error. */
function compiledAlone(src: string, lines: boolean): { line: CompiledLine; checked: Checked } | { error: string } {
  try {
    const checked = check(parse(src), { globals: new Map(), fns: new Map(), nextFnIndex: 0 })
    const layout = lines ? { globalTop: 0, cells: FUZZ_LIMITS.cells, lineCells: FUZZ_LIMITS.cells, lines: true } : { globalTop: 0, cells: FUZZ_LIMITS.cells, lineCells: FUZZ_LIMITS.cells }
    return { line: compile(checked, layout), checked }
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) }
  }
}

/** The line an expression starts on: a binary operator and `as` sit after their left side. */
function startLine(e: Expr): number {
  let x = e
  while (x.kind === 'binary' || x.kind === 'cast') x = x.kind === 'binary' ? x.l : x.e
  return x.line
}

/**
 * The lines a function's table names. `must`: each statement's but a loop's or a bare block's, each block tail's first
 * line and each `else if`'s, whose code starts with an order of their own, so that the line is named from that order
 * on. `late`: a loop's, which has no order before its body and is named from its jump back. `may`: a bare block's,
 * which has no order at all but can still be named over what follows it.
 */
interface Expected { readonly must: Set<number>; readonly late: Set<number>; readonly may: Set<number> }

function stmtLines(s: Stmt, x: Expected): void {
  ;(s.kind === 'block' ? x.may : s.kind === 'loop' ? x.late : x.must).add(s.line)
  switch (s.kind) {
    case 'let': exprLines(s.init, x); return
    case 'assign': if (s.index !== null) exprLines(s.index, x); exprLines(s.value, x); return
    case 'if':
      exprLines(s.cond, x)
      blockLines(s.then, x)
      if (s.else !== null) { if ('kind' in s.else) stmtLines(s.else, x); else blockLines(s.else, x) }
      return
    case 'while': exprLines(s.cond, x); blockLines(s.body, x); return
    case 'loop': blockLines(s.body, x); return
    case 'for': exprLines(s.from, x); exprLines(s.to, x); blockLines(s.body, x); return
    case 'return': if (s.value !== null) exprLines(s.value, x); return
    case 'block': blockLines(s.block, x); return
    case 'expr': exprLines(s.e, x); return
    case 'break': case 'continue': return
  }
}

function blockLines(b: Block, x: Expected): void {
  for (const s of b.stmts) stmtLines(s, x)
  if (b.tail !== null) { x.must.add(startLine(b.tail)); exprLines(b.tail, x) }
}

function exprLines(e: Expr, x: Expected): void {
  switch (e.kind) {
    case 'unary': case 'cast': case 'field': exprLines(e.e, x); return
    case 'binary': exprLines(e.l, x); exprLines(e.r, x); return
    case 'call': for (const a of e.args) exprLines(a, x); return
    case 'index': exprLines(e.e, x); exprLines(e.index, x); return
    case 'method': exprLines(e.e, x); for (const a of e.args) exprLines(a, x); return
    case 'fill': exprLines(e.value, x); return
    case 'array': for (const a of e.elems) exprLines(a, x); return
    case 'query': exprLines(e.where, x); return
    case 'if':
      exprLines(e.cond, x)
      blockLines(e.then, x)
      if ('stmts' in e.else) blockLines(e.else, x)
      else { x.must.add(e.else.line); exprLines(e.else, x) }
      return
    default: return
  }
}

/**
 * What is wrong with a function's table, or null: its shape, its pcs (each an order start, decoded with OPERANDS), and
 * its lines against `x`. Code is emitted in the order it is written, so the `must` lines are first named in ascending
 * order; one named first further on was noted after its statement's start.
 */
function tableFault(fn: CompiledFn, x: Expected, lastLine: number): string | null {
  const t = fn.lines
  if (t === undefined) return 'no table'
  if (t.length % 2 !== 0) return `odd length ${t.length}`
  const starts = new Set<number>()
  for (let pc = 0; pc < fn.code.length;) {
    starts.add(pc)
    const n = OPERANDS[fn.code[pc]!]!
    pc += 1 + (n < 0 ? 1 + fn.code[pc + 1]! : n)
  }
  const named = new Set<number>()
  let lastFirst = 0
  for (let k = 0; k < t.length; k += 2) {
    const pc = t[k]!
    const line = t[k + 1]!
    if (k === 0 && pc !== 0) return `the first pc is ${pc}`
    if (k > 0 && pc <= t[k - 2]!) return `pc ${pc} after pc ${t[k - 2]}`
    if (!starts.has(pc) || pc >= fn.code.length) return `pc ${pc} is not an order start`
    if (line < 1 || line > lastLine) return `line ${line} outside 1-${lastLine}`
    if (k > 0 && line === t[k - 1]) return `line ${line} twice in a row`
    if (!x.must.has(line) && !x.late.has(line) && !x.may.has(line)) return `line ${line} is no statement's`
    if (!named.has(line) && x.must.has(line)) {
      if (line < lastFirst) return `line ${line} is first named after line ${lastFirst}`
      lastFirst = line
    }
    named.add(line)
  }
  for (const line of [...x.must, ...x.late]) if (!named.has(line)) return `line ${line} is missing`
  return null
}

/** A compiled function without its table, for comparing with the same function compiled without one. */
function withoutTable(fn: CompiledFn): Omit<CompiledFn, 'lines'> {
  const { lines: _lines, ...rest } = fn
  return rest
}

test('line table: every corpus line compiled with a line table gives the code, pools, frame and ceiling (or the error) it gives without one, and a table whose pcs strictly increase from 0, each an order start, naming every statement\'s line', () => {
  const grammar = corpus(0x110, 1200, program).map((l) => l.src)
  const sources = [
    ...corpus(0xc0ffee, 1200, soup).map((l) => l.src),
    ...grammar,
    // The grammar programs again with every space a line break (they hold no comment and no string with a space), so
    // that statements, tails, operators and `else if`s fall on lines of their own.
    ...grammar.map((src) => src.replaceAll(' ', '\n')),
    ...adversarial().map((l) => l.src),
    ...PROBES,
    ...LESSON_LINES.map((l) => l.slice('noir'.length).trim()).filter((l) => l !== 'words').map((l) => (l.startsWith('asm ') ? l.slice(3).trim() : l)),
  ]
  const count = { compiled: 0, refused: 0, multiline: 0, fns: 0 }
  for (const [i, src] of sources.entries()) {
    const why = `source ${i}: ${JSON.stringify(src.length > 300 ? `${src.slice(0, 300)}...` : src)}`
    const plain = compiledAlone(src, false)
    const lined = compiledAlone(src, true)
    if ('error' in plain || 'error' in lined) {
      assert.deepEqual(lined, plain, `${why}: compiled one way and not the other, or with another error`)
      count.refused++
      continue
    }
    count.compiled++
    const lastLine = src.split('\n').length
    const pairs: [CompiledFn, CompiledFn, Expected][] = []
    for (const [k, f] of lined.checked.fns.entries()) {
      const x: Expected = { must: new Set([f.body.end.line]), late: new Set(), may: new Set() }
      blockLines(f.body, x)
      pairs.push([plain.line.fns[k]!, lined.line.fns[k]!, x])
    }
    const top: Expected = { must: new Set(), late: new Set(), may: new Set() }
    for (const it of lined.checked.program.items) if (it.kind !== 'fn') stmtLines(it, top)
    pairs.push([plain.line.main, lined.line.main, top])
    assert.equal(lined.line.fns.length, plain.line.fns.length, why)
    for (const [without, withTable, x] of pairs) {
      assert.equal('lines' in without, false, `${why}: ${without.name} has a table it did not ask for`)
      assert.deepEqual(withoutTable(withTable), without, `${why}: ${without.name} differs beside its table`)
      const fault = tableFault(withTable, x, lastLine)
      assert.equal(fault, null, `${why}: ${withTable.name}: ${fault}`)
      if (new Set(Array.from(withTable.lines!).filter((_, k) => k % 2 === 1)).size > 1) count.multiline++
    }
    assert.deepEqual([lined.line.globals.map((g) => g.slot), lined.line.globalTop, lined.line.defined], [plain.line.globals.map((g) => g.slot), plain.line.globalTop, plain.line.defined], why)
    count.fns += lined.line.fns.length
  }
  const seen = JSON.stringify(count)
  // About 400 of the sources compile and 3,200 are refused; nearly 300 tables span more than one line.
  assert.ok(count.compiled > 300 && count.refused > 2_000, `${seen}: the corpora should reach both the compiler and the checker's errors`)
  assert.ok(count.multiline > 200 && count.fns > 150, `${seen}: the tables should span lines and functions`)
})

// ---------------------------------------------------------------------------------------------------
// Programs in files, fuzzed

// What this guards: a program kept in a file (program.ts) has words a noir line does not (its arguments, its input,
// put_byte, eprint, exit), runs in turns and reads its input in whatever pieces it arrives. Seeded programs that use
// them all, with random arguments and random input given in random pieces at random quanta, must never throw out of
// compileProgram or resume and never fail with an internal error, and each must give the same output, stop and steps
// as the same run given all of its input at once and resumed in one go.

/** The words only a program file has, each of which the corpus must use in programs that compile and run. */
const FILE_WORDS: readonly string[] = ['arg_count', 'arg_i32', 'arg_f32', 'exit', 'read_byte', 'put_byte', 'has_input', 'read_i32', 'read_f32', 'eprint', 'eprintln']

/** One statement built on a file word, its expressions from the grammar generator above. */
function fileStmt(g: Gen, ctx: Ctx): string {
  const int = (): string => expr(g, ctx, 'i32', 1)
  const named = (ty: Ty): string => {
    const v = fresh(ctx)
    ctx.vars.push({ name: v, ty, mut: true })
    return v
  }
  switch (g.int(0, 11)) {
    case 0: return 'print(arg_count());'
    case 1: return `let mut ${named('i32')} = arg_i32(${g.bool(0.8) ? g.int(-1, 3) : int()});`
    case 2: return `let mut ${named('f32')} = arg_f32(${g.int(-1, 3)});`
    case 3: return g.bool(0.2) ? `exit(${int()});` : `if ${expr(g, ctx, 'bool', 1)} { exit(${int()}); }`
    case 4: return `let mut ${named('i32')} = read_byte();`
    case 5: return `put_byte(${g.bool(0.7) ? g.int(-300, 300) : int()});`
    case 6: { const c = fresh(ctx); return `let mut ${c} = 0; while has_input() && ${c} < ${g.int(1, 20)} { ${c} += 1; print(read_i32()); }` }
    case 7: { const c = fresh(ctx); return `let mut ${c} = read_byte(); while ${c} >= 0 { put_byte(${c}); ${c} = read_byte(); }` }
    case 8: return `let mut ${named('f32')} = read_f32();`
    case 9: {
      const args: string[] = []
      for (let i = g.int(0, 3); i > 0; i--) args.push(g.bool(0.2) ? '"err"' : expr(g, ctx, g.pick(TYPES), 1))
      return `${g.pick(['eprint', 'eprintln'])}(${args.join(', ')});`
    }
    case 10: return `if has_input() { print(read_i32() + ${int()}); }`
    default: return 'print(has_input(), read_byte());'
  }
}

/** A program file: a fn or two (one reading the input), then statements, most of them on file words, sometimes an exit
 *  at the end; some start with #!. */
function fileProgram(g: Gen): string {
  const ctx: Ctx = { vars: [], fns: [], loop: false, ret: null, names: { n: 0 } }
  const parts: string[] = []
  for (let i = g.int(0, 1); i > 0; i--) parts.push(fnDecl(g, ctx, parts.length))
  if (g.bool(0.4)) {
    const k = parts.length
    ctx.fns.push({ name: `f${k}`, params: [], ret: 'i32' })
    parts.push(`fn f${k}() -> i32 { if has_input() { read_i32() } else { eprintln("none"); -1 } }`)
  }
  for (let i = g.int(2, 8); i > 0; i--) parts.push(g.bool(0.65) ? fileStmt(g, ctx) : stmt(g, ctx, 2))
  if (g.bool(0.25)) parts.push(`exit(${g.int(-2, 300)});`)
  const src = parts.join(g.bool(0.7) ? '\n' : ' ')
  return g.bool(0.2) ? `#!/bin/cns\n${src}` : src
}

const ARGS: readonly string[] = ['0', '1', '-5', '+7', '42', '2147483647', '2147483648', '-0', 'x', '', ' 5', '1.5', '.5', '-2e3', '1e39', 'nan']
const INPUT_WORDS: readonly string[] = ['0', '7', '-12', '+3', '2147483647', '2147483648', '1.5', '-.25', '1e39', 'x', 'nan', 'ÿ', '9'.repeat(64), '1'.repeat(65), ' ', '\n', '\t', '\r\n', '  ']

/** A random standard input: words and whitespace, a few random bytes; sometimes none at all. */
function randomInput(g: Gen): Uint8Array {
  const parts: number[] = []
  for (let i = g.int(0, 30); i > 0; i--) {
    if (g.bool(0.1)) { parts.push(g.int(0, 255)); continue }
    const word = g.pick(INPUT_WORDS)
    for (let k = 0; k < word.length; k++) parts.push(word.charCodeAt(k) & 255)
    if (g.bool(0.7)) parts.push(g.pick([32, 10, 9]))
  }
  return Uint8Array.from(parts)
}

/** A run's output with the byte runs that takes split merged again, so two runs cut differently compare equal. */
function joined(written: readonly NoirOut[]): string[] {
  const out: string[] = []
  for (const w of written) {
    if ('text' in w) out.push(`${w.fd}:${w.text}`)
    else if (out.length > 0 && out[out.length - 1]!.startsWith('b:')) out[out.length - 1] += `,${Array.from(w.bytes).join(',')}`
    else out.push(`b:${Array.from(w.bytes).join(',')}`)
  }
  return out
}

/** Runs a program with `quantum` steps a turn, giving its input in the pieces `sizes` names (then its end). Never lets a throw pass silently. */
function fileRun(p: NoirProgram, args: readonly string[], input: Uint8Array, sizes: readonly number[], quantum: number, limits: NoirLimits): { stop: NoirStop; out: string[]; steps: number } {
  const run = p.start({ args, limits })
  const written: NoirOut[] = []
  let at = 0
  let piece = 0
  for (let k = 0; k < limits.steps + input.length + 10; k++) {
    const stop = run.resume(quantum)
    written.push(...run.take())
    if (stop.kind === 'paused') continue
    if (stop.kind === 'input') {
      if (at < input.length) {
        const size = sizes[piece++ % sizes.length]!
        run.give(input.subarray(at, Math.min(input.length, at + size)))
        at += size
      } else run.give(null)
      continue
    }
    return { stop, out: joined(written), steps: run.steps }
  }
  return assert.fail('the run never ended')
}

test('file surface: 800 seeded programs using every file word, with random arguments and random input in random pieces at random quanta, never throw, never fail with an internal error, and give what the run in one go gives', () => {
  const g = gen(0xf11e)
  const limits: NoirLimits = { ...FUZZ_LIMITS, out: Number.MAX_SAFE_INTEGER }
  const count = { compiled: 0, refused: 0, ended: 0, failed: 0, exited: 0, inputs: 0 }
  const used = new Set<string>()
  for (let i = 0; i < 800; i++) {
    const src = fileProgram(g)
    const args = Array.from({ length: g.int(0, 4) }, () => g.pick(ARGS))
    const input = randomInput(g)
    const sizes = Array.from({ length: g.int(1, 4) }, () => g.pick([1, 1, 2, 3, 7, 64, 4096]))
    const quantum = g.pick([1, 3, 64, 1000, Infinity])
    const why = `program ${i} (${JSON.stringify(args)}, ${input.length} bytes of input, pieces ${sizes.join('/')}, quantum ${quantum}): ${JSON.stringify(src)}`
    try {
      const c = compileProgram(src, 'fuzz.cns')
      if (!c.ok) {
        count.refused++
        assert.ok(c.shown.length >= 1 && c.shown[0]!.startsWith('fuzz.cns:'), why)
        assert.ok(!c.shown[0]!.includes('internal error'), `${c.shown[0]} on ${why}`)
        continue
      }
      count.compiled++
      const cut = fileRun(c.program, args, input, sizes, quantum, limits)
      const whole = fileRun(c.program, args, input, [Math.max(1, input.length)], Infinity, limits)
      assert.ok(Number.isInteger(cut.steps) && cut.steps >= 0 && cut.steps <= limits.steps, `${cut.steps} steps on ${why}`)
      if (cut.stop.kind === 'failed') {
        assert.ok(!cut.stop.error.startsWith('internal error'), `${cut.stop.error} on ${why}`)
        assert.ok(cut.stop.shown[0]!.startsWith('fuzz.cns'), why)
        count.failed++
      } else if (cut.stop.kind === 'ended') {
        count.ended++
        if (cut.stop.status !== 0) count.exited++
      } else assert.fail(`the run stopped with ${cut.stop.kind} on ${why}`)
      assert.deepEqual(cut, whole, `cut into pieces and quanta, the run differs from the run in one go on ${why}`)
      if (input.length > 0 && /read_|has_input/.test(src)) count.inputs++
      for (const word of FILE_WORDS) if (new RegExp(`\\b${word}\\(`).test(src)) used.add(word)
    } catch (e) {
      throw new Error(`file surface failed on ${why}: ${e instanceof Error ? e.message : String(e)}`, { cause: e })
    }
  }
  const seen = JSON.stringify(count)
  // About a third compile (the grammar's statements carry their faults, and a city write is refused in a file), and of
  // those about a third end, a tenth with an exit status, and the rest fail on an argument, the input or a bound.
  assert.ok(count.compiled > 200 && count.refused > 100, `${seen}: many programs should compile, and many be refused`)
  assert.ok(count.ended > 60 && count.failed > 100 && count.exited > 15 && count.inputs > 150, `${seen}: the runs should end, fail, exit and read input`)
  assert.deepEqual([...used].sort(), [...FILE_WORDS].sort(), 'every file word is used by a program that ran')
})

// ---------------------------------------------------------------------------------------------------
// The listing of a program file, against noir asm

// What this guards: cnslist -p gives `noir asm`'s listing. A file is compiled afresh, so the listing it is held to is
// that of a session where nothing is defined; a source compiles on both surfaces unless it calls one of the seven calls a
// file is refused, declares a word only a file has, or is past a file's size. The annotated listing must be the plain
// one with notes and empty lines added, and no listing may throw or fail. Then each note must sit before the order its
// line-table pair names, and show the line it names as a note shows a line.

/** The seven calls a file is refused (types.ts), the file's own words a line may declare, and a file's size: the only ways a line that compiles alone is not a file that compiles. */
const LINE_ONLY = /^p\.cns(:\d+:\d+: '[a-z_0-9]+' (changes the city|belongs to the first walk's exam|is an intrinsic and cannot be declared)|: source too large)/

test('listing: every source of the corpora, the probes and the lessons\' lines that compiles both as a noir line in a fresh session and as a file lists as noir asm lists it, the notes aside; no listing throws or fails', () => {
  const grammar = corpus(0x110, 1200, program).map((l) => l.src)
  const lessons = LESSON_LINES.map((l) => l.slice('noir'.length).trim()).filter((l) => l !== 'words').map((l) => (l.startsWith('asm ') ? l.slice(3).trim() : l))
  const sources = [
    ...corpus(0xc0ffee, 1200, soup).map((l) => l.src),
    ...grammar,
    ...grammar.map((src) => src.replaceAll(' ', '\n')),
    ...adversarial().map((l) => l.src),
    ...PROBES,
    ...lessons,
  ]
  const count = { both: 0, lineOnly: 0, fileOnly: 0, lessons: 0 }
  for (const [i, src] of sources.entries()) {
    const why = `source ${i}: ${JSON.stringify(src.length > 300 ? `${src.slice(0, 300)}...` : src)}`
    const asm = new NoirSession().asm(src)
    const c = compileProgram(src, 'p.cns')
    if (!c.ok) {
      if (asm.error === undefined) {
        assert.match(c.shown[0]!, LINE_ONLY, why)
        count.lineOnly++
      }
      continue
    }
    const plain = c.program.listing(true)
    const annotated = c.program.listing(false)
    assert.ok(plain.ok && annotated.ok, why)
    assert.deepEqual(annotated.lines.filter((l) => l !== '' && !l.startsWith('; ')), plain.lines, why)
    if (asm.error !== undefined) { count.fileOnly++; continue }
    assert.deepEqual(plain.lines, asm.out, why)
    count.both++
    if (lessons.includes(src)) count.lessons++
  }
  // The file programs of the file-surface check above: every word only a file has, listed both ways.
  const g = gen(0xf11e)
  let files = 0
  for (let i = 0; i < 800; i++) {
    const src = fileProgram(g)
    const c = compileProgram(src, 'fuzz.cns')
    if (!c.ok) continue
    const plain = c.program.listing(true)
    const annotated = c.program.listing(false)
    assert.ok(plain.ok && annotated.ok, src)
    assert.deepEqual(annotated.lines.filter((l) => l !== '' && !l.startsWith('; ')), plain.lines, src)
    files++
  }
  const seen = JSON.stringify({ ...count, files })
  // The sources are G1's, frozen with it: 353 compile on both surfaces today. A floor, not the count, because a later
  // word that only a file has may turn a few of them into lines a file refuses; the message gives the count.
  assert.ok(count.both >= 300, `${seen}: the sources that compile on both surfaces`)
  assert.ok(count.lessons >= 30 && files >= 200, `${seen}: enough lessons' lines and file programs should list`)
  assert.ok(count.lineOnly > 0 && count.fileOnly > 0, `${seen}: the probes reach both refusals`)
})

/** A source line as a note shows it, worked out here apart from program.ts: the lexer's blanks (space, tab, carriage return) dropped at either end, each control character left (U+0000 to U+001F, U+007F to U+009F) a space, cut after 120 code points with '...' added. */
function noteText(line: string): string {
  let from = 0
  let to = line.length
  while (from < to && ' \t\r'.includes(line[from]!)) from++
  while (to > from && ' \t\r'.includes(line[to - 1]!)) to--
  const shown = Array.from(line.slice(from, to).replace(/\p{Cc}/gu, ' '))
  return shown.length > 120 ? `${shown.slice(0, 120).join('')}...` : shown.join('')
}

test('listing: in every annotated listing of the corpora, the probes, the lessons\' lines and the file programs, each note sits before the order its line-table pair names, once and in order, and shows that line', () => {
  const grammar = corpus(0x110, 1200, program).map((l) => l.src)
  const sources = [
    ...corpus(0xc0ffee, 1200, soup).map((l) => l.src),
    ...grammar,
    ...grammar.map((src) => src.replaceAll(' ', '\n')),
    ...adversarial().map((l) => l.src),
    ...PROBES,
    ...LESSON_LINES.map((l) => l.slice('noir'.length).trim()).filter((l) => l !== 'words').map((l) => (l.startsWith('asm ') ? l.slice(3).trim() : l)),
  ]
  const g = gen(0xf11e)
  for (let i = 0; i < 800; i++) sources.push(fileProgram(g))
  let listed = 0
  let notes = 0
  for (const [i, src] of sources.entries()) {
    const c = compileProgram(src, 'p.cns')
    if (!c.ok) continue
    const why = `source ${i}: ${JSON.stringify(src.length > 300 ? `${src.slice(0, 300)}...` : src)}`
    // The tables compileProgram keeps, made again as it makes them: a '#!' line read as an empty one, the file's words.
    const nl = src.indexOf('\n')
    const body = src.startsWith('#!') ? (nl < 0 ? '' : src.slice(nl)) : src
    const made = compile(check(parse(body), { globals: new Map(), fns: new Map(), nextFnIndex: 0, file: true }), { globalTop: 0, cells: 262_144, lineCells: 262_144, lines: true })
    const want = [...made.fns, made.main].map((f) => Array.from(f.lines ?? []))
    const annotated = c.program.listing(false)
    assert.ok(annotated.ok, why)
    // Read the listing back into (pc, line) pairs: each note pairs its line with the pc of the order after it.
    const lines = src.split('\n')
    const got: number[][] = []
    let pending: number[] = []
    for (const row of annotated.lines) {
      if (row.startsWith('fn ')) {
        assert.deepEqual(pending, [], `${why}: a note with no order after it`)
        got.push([])
        continue
      }
      if (row === '') continue
      // No line of a listing holds a control character: a note shows each one its line holds as a space. `s`: a note shows
      // a line's line separators (U+2028, U+2029) as they are, and is still a note.
      assert.doesNotMatch(row, /\p{Cc}/u, `${why}: a control character in ${JSON.stringify(row)}`)
      const note = /^; (\d+)  (.*)$/s.exec(row)
      if (note !== null) {
        const at = Number(note[1])
        assert.equal(note[2], noteText(lines[at - 1] ?? ''), `${why}: the note of line ${at}`)
        pending.push(at)
        notes++
        continue
      }
      const pc = Number(row.slice(0, row.indexOf(' ')))
      for (const at of pending) got[got.length - 1]!.push(pc, at)
      pending = []
    }
    assert.deepEqual(pending, [], `${why}: a note with no order after it`)
    assert.deepEqual(got, want, why)
    listed++
  }
  assert.ok(listed >= 500 && notes >= 3_000, `${listed} sources listed with ${notes} notes`)
})

// ---------------------------------------------------------------------------------------------------
// A debugger's tables and marks, against the code and the run without them

// What this guards: a program file is compiled with a locals table beside its line table (compiler.ts `locals`), which
// cnsdebug reads a frame's variables by; the code must not move for it. And cnsdebug (debug.ts) writes BREAK into its
// run's own copy of the code and runs one order a resume for step, over, out and order: at every stop the run must
// stand exactly where a plain run stands after as many steps, end as the plain run ends, leave no BREAK where no mark
// is, and never write the program's own code; after a failure it must name the variables that held a value at the
// failing order.

/** A file's source compiled as compileProgram compiles it (a '#!' line read as an empty one), with or without the locals table. */
function compiledFile(src: string, locals: boolean): CompiledLine | { error: string } {
  const nl = src.indexOf('\n')
  const body = src.startsWith('#!') ? (nl < 0 ? '' : src.slice(nl)) : src
  try {
    const checked = check(parse(body), { globals: new Map(), fns: new Map(), nextFnIndex: 0, file: true })
    return compile(checked, { globalTop: 0, cells: 262_144, lineCells: 262_144, lines: true, locals })
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) }
  }
}

/** The pc of every order of a function's code, and its end. */
function orderStarts(code: Int32Array): Set<number> {
  const starts = new Set<number>()
  let pc = 0
  while (pc < code.length) {
    starts.add(pc)
    const n = OPERANDS[code[pc]!] ?? 0
    pc += 1 + (n < 0 ? 1 + code[pc + 1]! : n)
  }
  starts.add(code.length)
  return starts
}

test('locals table: every corpus source compiled as a file with a locals table beside its line table gives the very function it gives without one, and rows within the code and the frame: the parameters first, from pc 0 to the end, then each local from an order start to an order start', () => {
  const grammar = corpus(0x110, 1200, program).map((l) => l.src)
  const sources = [...corpus(0xc0ffee, 1200, soup).map((l) => l.src), ...grammar, ...grammar.map((src) => src.replaceAll(' ', '\n')), ...PROBES]
  const g = gen(0xf11e)
  for (let i = 0; i < 800; i++) sources.push(fileProgram(g))
  const count = { compiled: 0, rows: 0, params: 0, body: 0 }
  for (const [i, src] of sources.entries()) {
    const why = `source ${i}: ${JSON.stringify(src.length > 300 ? `${src.slice(0, 300)}...` : src)}`
    const lined = compiledFile(src, false)
    const both = compiledFile(src, true)
    if ('error' in lined || 'error' in both) {
      assert.deepEqual(both, lined, `${why}: compiled one way and not the other, or with another error`)
      continue
    }
    count.compiled++
    const fns = [...lined.fns, lined.main]
    const tabled = [...both.fns, both.main]
    assert.equal(tabled.length, fns.length, why)
    for (const [k, fn] of tabled.entries()) {
      const { locals, ...rest } = fn
      assert.deepEqual(rest, fns[k], `${why}: fn ${fn.name} moved with the locals table`)
      assert.ok(locals !== undefined && Object.isFrozen(locals), `${why}: fn ${fn.name} has a frozen table`)
      const starts = orderStarts(fn.code)
      let cells = 0
      for (const row of locals) {
        assert.ok(Object.isFrozen(row) && /^[A-Za-z_][A-Za-z0-9_]*$/.test(row.name), `${why}: ${JSON.stringify(row)}`)
        assert.ok(row.slot >= 0 && row.slot + tyWidth(row.ty) <= fn.frameSize, `${why}: ${row.name} outside the frame`)
        assert.ok(starts.has(row.from) && starts.has(row.to) && row.from <= row.to, `${why}: ${row.name} from ${row.from} to ${row.to}`)
        if (cells < fn.paramCells) {
          assert.ok(row.slot === cells && row.from === 0 && row.to === fn.code.length, `${why}: parameter ${row.name}`)
          cells += tyWidth(row.ty)
          count.params++
        } else assert.ok(row.slot >= fn.paramCells && row.from > 0, `${why}: local ${row.name}`)
        // A local of a fn's body itself ends at the fn's closing brace, its last order, a RET; a parameter never is one.
        assert.equal(typeof row.body, 'boolean', `${why}: ${row.name}`)
        if (row.body) {
          assert.ok(fn.name !== '<main>' && row.from > 0 && row.to === fn.code.length - 2 && fn.code[row.to] === Op.RET, `${why}: body local ${row.name}`)
          count.body++
        }
        count.rows++
      }
      assert.equal(cells, fn.paramCells, `${why}: fn ${fn.name} names every parameter cell`)
    }
  }
  const seen = JSON.stringify(count)
  assert.ok(count.compiled > 500 && count.rows > 800 && count.params > 200 && count.body > 100, seen)
})

/** A plain run of a file one step at a time: where it stood at each order boundary, by its steps, and before the order that ended it. */
function boundaries(p: NoirProgram, args: readonly string[], input: Uint8Array, limits: NoirLimits): { at: Map<number, string>; last: { fn: CompiledFn; pc: number } } {
  const run = runInput(programParts(p)!, { args, limits }, false)
  run.file.input.give(input)
  run.file.input.give(null)
  const st = begin(run)
  const at = new Map<number, string>()
  let last = { fn: st.fn, pc: st.pc }
  for (let k = 0; k <= limits.steps; k++) {
    at.set(st.steps, `${st.fn.name}@${st.pc}/${st.depth}`)
    last = { fn: st.fn, pc: st.pc }
    if (resume(run, st, 1).paused !== true) break
  }
  return { at, last }
}

/** A program whose fns are called from <main> (and may call one another, or themselves), so out and over have calls to leave. */
function callingProgram(g: Gen): string {
  const ctx: Ctx = { vars: [], fns: [], loop: false, ret: null, names: { n: 0 } }
  const parts: string[] = []
  for (let i = g.int(1, 3); i > 0; i--) parts.push(fnDecl(g, ctx, parts.length))
  for (let i = g.int(2, 5); i > 0; i--) {
    const f = g.pick(ctx.fns)
    const called = `${f.name}(${f.params.map((t) => expr(g, ctx, t, 1)).join(', ')})`
    if (f.ret === 'void') parts.push(`${called};`)
    else {
      const name = fresh(ctx)
      parts.push(`let mut ${name} = ${called};`)
      ctx.vars.push({ name, ty: f.ret, mut: true })
    }
    if (g.bool(0.4)) parts.push(stmt(g, ctx, 2))
  }
  return parts.join(g.bool(0.7) ? '\n' : ' ')
}

/** Where a debugger's run stands, as `boundaries` names a place. */
const standing = (run: DebugRun): string => `${run.where().fn.name}@${run.where().at.pc}/${run.depth}`

/** Turns of `way` until it stops. */
function drained(run: DebugRun, way: Way, limit?: number): Stopped {
  const g = run.going(way, limit)
  for (;;) {
    const s = run.turn(g)
    if (s.kind !== 'going') return s
  }
}

test('debugger marks: over the grammar programs, their twins with a line break for every space and the file programs, a mark on every order, each of step, over, out and order repeated, and random mixes of marks and ways stop exactly where a plain run stands after as many steps, end with its output, steps and stop, leave no BREAK where no mark is, and read the variables of the failing order after a failure', () => {
  const limits: NoirLimits = { ...FUZZ_LIMITS, out: Number.MAX_SAFE_INTEGER }
  const cases: { src: string; args: readonly string[]; input: Uint8Array }[] = []
  for (const src of corpus(0x110, 1200, program).map((l) => l.src)) cases.push({ src, args: [], input: new Uint8Array(0) }, { src: src.replaceAll(' ', '\n'), args: [], input: new Uint8Array(0) })
  const g = gen(0xf11e)
  for (let i = 0; i < 800; i++) {
    const src = fileProgram(g)
    const args = Array.from({ length: g.int(0, 4) }, () => g.pick(ARGS))
    cases.push({ src, args, input: randomInput(g) })
  }
  // The grammar's faults leave about one calling program in eight that compiles: the first 250 that do are kept.
  const h = gen(0xca11)
  for (let i = 0, kept = 0; i < 4_000 && kept < 250; i++) {
    const src = callingProgram(h)
    if (!compileProgram(src, 'p.cns').ok) continue
    cases.push({ src, args: [], input: new Uint8Array(0) })
    kept++
  }
  const count = { compiled: 0, marks: 0, stops: 0, outs: 0, mixes: 0, failed: 0, entries: 0 }
  for (const [i, { src, args, input }] of cases.entries()) {
    const c = compileProgram(src, 'p.cns')
    if (!c.ok) continue
    count.compiled++
    const why = `case ${i} (${JSON.stringify(args)}, ${input.length} bytes of input): ${JSON.stringify(src.length > 300 ? `${src.slice(0, 300)}...` : src)}`
    const p = c.program
    const parts = programParts(p)!
    const code = new Code(parts)
    const compiled = code.fns.map((f) => Int32Array.from(f.code))
    const opts = { args, limits, input, quantum: 16_384 }
    const plain = fileRun(p, args, input, [Math.max(1, input.length)], Infinity, limits)
    const { at, last } = boundaries(p, args, input, limits)
    const every = code.fns.flatMap((f, fn) => [...orderStarts(f.code)].filter((pc) => pc < f.code.length).map((pc) => ({ fn, pc })))
    /** One stop of a way: where the run stands must be where the plain run stood after as many steps. */
    const stood = (run: DebugRun, what: string): void => {
      count.stops++
      assert.equal(standing(run), at.get(run.steps), `${what}: at step ${run.steps} on ${why}`)
    }
    /** The end of a run: the plain run's output, steps and stop, and no BREAK where no mark is. */
    const ended = (run: DebugRun, out: NoirOut[], what: string): void => {
      out.push(...run.take())
      assert.deepEqual({ stop: run.final, out: joined(out), steps: run.steps }, plain, `${what} on ${why}`)
      assert.ok(run.marksHold(), `${what}: the marks and the code agree on ${why}`)
    }
    // A mark on every order of every function, and go after go.
    {
      const run = new DebugRun(code, opts)
      for (const a of every) run.plant(a)
      const out: NoirOut[] = []
      while (run.final === null) {
        const s = drained(run, 'go')
        out.push(...run.take())
        if (s.kind !== 'mark') continue
        count.marks++
        stood(run, 'a mark')
      }
      ended(run, out, 'go from mark to mark')
      // After a failure in an order, the variables are those of the failing order's function that held a value there.
      if (plain.stop.kind === 'failed' && plain.stop.line > 0) {
        count.failed++
        const held = (last.fn.locals ?? []).filter((l) => l.from <= last.pc && last.pc < l.to)
        const want = held.filter((l) => !held.some((m) => m.name === l.name && m.from > l.from)).map((l) => l.name)
        assert.deepEqual(run.locals().map((l) => l.name), want, `the variables after the failure on ${why}`)
      }
    }
    // A mark on every fn, written over each call of it as `mark FN` writes it, and go after go: the run stops where
    // each call enters its fn, before the fn's first order, and nowhere else (a loop's pass back to that order is no
    // call): at every step where the plain run stands one call deeper than at the order before.
    {
      const entered = new Set<number>()
      let depth = 0
      for (const [steps, place] of at) {
        const d = Number(place.slice(place.lastIndexOf('/') + 1))
        if (d > depth) entered.add(steps)
        depth = d
      }
      const run = new DebugRun(code, opts)
      for (let f = 0; f < parts.compiled.fns.length; f++) for (const a of code.callsOf(f)) run.plant(a, true)
      const out: NoirOut[] = []
      let stops = 0
      while (run.final === null) {
        const s = drained(run, 'go')
        out.push(...run.take())
        if (s.kind !== 'mark') continue
        stops++
        stood(run, 'a fn mark')
        assert.ok(s.entry && entered.has(run.steps) && run.where().at.pc === 0 && run.where().at.fn === s.at.fn, `a fn mark stopped where no call entered, at step ${run.steps} on ${why}`)
      }
      ended(run, out, 'go from call to call')
      assert.equal(stops, entered.size, `a stop for each call on ${why}`)
      count.entries += stops
    }
    // Each way repeated to the end; out begins only inside a call (in <main> a step moves on instead).
    for (const way of ['step', 'over', 'out', 'order'] as const) {
      const run = new DebugRun(code, opts)
      const out: NoirOut[] = []
      while (run.final === null) {
        const depth = run.depth
        const w: Way = way === 'out' && depth === 0 ? 'step' : way
        const s = drained(run, w)
        out.push(...run.take())
        if (run.final !== null) break
        assert.equal(s.kind, 'arrived', `${w} on ${why}`)
        stood(run, w)
        if (w === 'out') {
          assert.ok(run.depth < depth, `out stops shallower than it began on ${why}`)
          count.outs++
        }
      }
      ended(run, out, `${way} after ${way}`)
    }
    // Marks planted and lifted at random among the ways, go with a count among them, then go to the end.
    {
      const r = gen(i)
      const run = new DebugRun(code, opts)
      const planted: { fn: number; pc: number }[] = []
      const out: NoirOut[] = []
      for (let k = 0; k < 60 && run.final === null; k++) {
        const roll = r.int(0, 9)
        if (roll <= 2) {
          const a = r.pick(every)
          run.plant(a)
          planted.push(a)
        } else if (roll === 3 && planted.length > 0) run.lift(planted.splice(r.int(0, planted.length - 1), 1)[0]!)
        else {
          const way = r.pick(['go', 'step', 'over', 'out', 'order'] as const)
          const w: Way = way === 'out' && run.depth === 0 ? 'order' : way
          drained(run, w, w === 'go' && r.bool() ? r.int(1, 50) : undefined)
          out.push(...run.take())
          if (run.final === null) stood(run, `${w} among marks`)
        }
        assert.ok(run.marksHold(), `the marks and the code agree after a mix on ${why}`)
      }
      while (run.final === null) {
        drained(run, 'go')
        out.push(...run.take())
      }
      for (const a of planted) run.lift(a)
      ended(run, out, 'a mix of marks and ways')
      count.mixes++
    }
    assert.deepEqual(code.fns.map((f) => Int32Array.from(f.code)), compiled, `the program's own code was written on ${why}`)
  }
  const seen = JSON.stringify(count)
  assert.ok(count.compiled > 400 && count.marks > 100_000 && count.stops > 500_000 && count.outs > 500 && count.failed > 100, seen)
  assert.ok(count.entries > 1_000, seen)
})
