// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is cnsdebug's words as text in and lines out, with no operating layer under it: a host
 * hands it one typed line at a time (`word`), writes the lines it answers (the program's own output among them, in the
 * order the run wrote it), and, while a word that runs the program is still going, gives it another turn (`more`)
 * after the rest of the system has had one. The words are plain English: mark, unmark, marks, go, step, over, out,
 * order, here, lines, show, locals, globals, calls, restart, words and quit; an empty line repeats the last step, over,
 * out or order; a carriage return is a blank, as a space and a tab are. Marks are kept by number across a restart and
 * planted again in the new run (debug.ts); a fn's mark stops the run each time a call enters the fn. show takes a
 * name and any number of indexes, each into the element the ones before it picked, and reads the name as the program
 * reads it where the run stands (inside a query's where, a column's: DebugRun.variable). A word that runs the program,
 * here and restart say where the run stands; a failure's lines are the ones cns gives, on the error output, and the
 * run stays to be read (after a setup that failed there is nothing to read, and it says so). An answer repeats at most
 * ECHO characters of a word, number or name it does not know, shows a name, a type, an order or a source line cut
 * after SHOWN_TEXT characters, and marks, locals, globals and calls list at most SHOWN_NAMES lines, as a line of
 * `lines` names at most SHOWN_NAMES marks. A line the program left part written on its output is ended before the
 * stepper says anything. Nothing thrown inside escapes: it answers `NAME: internal error: MESSAGE` on the error output
 * and ends the session with status 2.
 * What breaks if it is removed? cnsdebug has no words, and a host would have to build them again over debug.ts.
 */
import type { NoirOut, NoirProgram } from './program.ts'
import { programParts } from './program.ts'
import type { At, DebugStart, Going, Named, Way } from './debug.ts'
import { Code, DebugRun, SHOWN_NAMES, SHOWN_TEXT, STEP_MAX, SHOWN_VALUE, clip, keptTables, typeText } from './debug.ts'
import type { CompiledFn } from './vm.ts'

/**
 * How cnsdebug starts a program (debug.ts DebugStart): `start`'s options, its whole input and the steps of a turn; and
 * whether the program's two outputs reach one place.
 */
export interface NoirDebugStart extends DebugStart {
  /**
   * True when the ordinary and the error output reach one place (both the terminal, one file or one pipe, the error
   * output taking writes), where a line on the error output also ends a line the program left part written on the
   * ordinary one. Absent or false, they are taken to go to two places, and only a line end on the ordinary output ends
   * it.
   */
  readonly joined?: boolean
}

/** What one turn of the stepper gave: what to write, in order, and whether the word goes on or the session is over. */
export interface NoirStepperTurn {
  /** The program's output and the stepper's own lines, in order (fd 1; a failure's and an internal error's on fd 2). */
  readonly out: readonly NoirOut[]
  /** The word goes on: call `more` once the rest of the system has had a turn. */
  readonly going: boolean
  /** The session is over (quit, or an internal error): end with `status`. */
  readonly done: boolean
}

/** cnsdebug's words over one program. No method throws. */
export interface NoirStepper {
  /** The lines it starts with: where the run stands before its first order. */
  start(): NoirStepperTurn
  /** One typed line, without its line end. */
  word(line: string): NoirStepperTurn
  /** One more turn of the word still going. */
  more(): NoirStepperTurn
  /** The status to end with: 2 after an internal error; else the run's own once ended, 1 once it failed, 0 before. */
  readonly status: number
  /** The steps the run has taken. */
  readonly steps: number
}

/** The most a step count after go may be. */
const GO_MAX = 1_000_000_000
/** The lines `lines` shows on each side of the one it is about. */
const AROUND = 4

/** The words, as `words` lists them. */
const WORDS: readonly (readonly [string, string, string])[] = [
  ['mark', 'mark LINE|FN', 'stop before the code of a line, or the start of a fn'],
  ['unmark', 'unmark N|all', 'take mark N off, or every mark'],
  ['marks', 'marks', 'list the marks'],
  ['go', 'go [STEPS]', 'run on to a mark or the end, or for STEPS steps'],
  ['step', 'step', 'run to the next line, into a fn if one is called'],
  ['over', 'over', 'run to the next line, calls and all'],
  ['out', 'out', 'run until the running fn returns'],
  ['order', 'order', 'run one order'],
  ['here', 'here', 'where the run stands, its next order and its steps'],
  ['lines', 'lines [LINE]', 'the source around where it stands, or around LINE'],
  ['show', 'show NAME', "a variable's value; show NAME[i] one element"],
  ['locals', 'locals', "the running fn's variables that hold a value"],
  ['globals', 'globals', "the program's globals"],
  ['calls', 'calls', 'the open calls, the running fn first'],
  ['restart', 'restart', 'run the program again from the start, marks kept'],
  ['words', 'words [WORD]', 'this list, or more about one word'],
  ['quit', 'quit', 'leave cnsdebug'],
]

/** More about each word, for `words WORD`. */
const MORE: Readonly<Record<string, readonly string[]>> = {
  mark: [
    'mark 6 stops the run before the code of line 6 each time it comes to it;', 'mark square stops it each time fn square is called, before its first', 'order. A mark changes no step.',
    'On a loop { line with its body on the lines below, a mark stops at the', "loop's jump back, after a pass that runs to the end of its body: never", 'before the first pass, nor after one that ends in continue or break.',
  ],
  unmark: ["unmark 2 takes mark 2 off; unmark all takes every mark off. A mark's", 'number is never given to another.'],
  marks: ['marks lists each mark by its number, with its line.'],
  go: [
    'go runs on until a mark, the end of the run or a failure; go 100 stops', 'once 100 more steps have run, after the order that reaches 100: one that',
    'moves a large array costs a step more for every 16 cells it moves, so it', 'can pass 100 by thousands. It runs in turns, and Ctrl+C ends cnsdebug.',
  ],
  step: ['step runs until the run comes to the code of a line again, the next line', 'or the same one; a call goes into the fn. An empty line repeats it.'],
  over: [
    'over is step, but a call runs to its return without stopping inside it,', 'unless a mark stops it there.',
    'If it gives up inside the call (after 1000000 steps), the next over, or', 'an empty line, starts where the run stands, inside that call, and stops',
    'at its next line; out runs until the fn the run stands in returns.',
  ],
  out: [
    'out runs until the running fn has returned to the fn that called it.',
    'A mark stops it on the way, as it stops go and over: one in that fn, or', 'in a call it makes, stops it before the fn has returned.',
  ],
  order: ['order runs one order, as cnslist lists them.'],
  here: ['here says the line the run stands on, the order it runs next and the', 'steps it has taken.'],
  lines: ['lines shows nine lines of the source around where the run stands, or', 'around LINE, with <- by where it stands and by each mark.'],
  show: [
    'show NAME shows a variable of the running fn, or a global, as print', 'would; show NAME[3] shows one element of an array, a vector or a column,', 'and show NAME[3][1] one element of that element.',
    "Inside a query's where, the name of a column of its table shows the", "column's value at the row the where reads.",
  ],
  locals: [
    'locals shows each variable of the running fn that holds a value where', 'the run stands: its parameters, then its locals.',
    'Each name once: where a block or a for names one again, only the inner', 'one, which show reads too.',
  ],
  globals: ['globals shows each global of the program in the order written; one whose', 'let has not run yet holds zeros.'],
  calls: ['calls shows the running fn and its line, then each fn that called it and', 'the line of the call.'],
  restart: ['restart starts the run again from the start, with the same arguments,', 'input and city; the marks stay.'],
  words: ['words lists the words; words go says more about go.'],
  quit: ["quit leaves cnsdebug. Its status is the program's own if the run ended,", '1 if it failed, and 0 if it did neither.'],
}

const line1 = (text: string): NoirOut => Object.freeze({ fd: 1, text })
const DONE: NoirStepperTurn = Object.freeze({ out: Object.freeze([]), going: false, done: true })
/** What locals, globals and show answer after a setup that failed: no order ran, and the arena may not hold globals. */
const SETUP_NOTHING = 'the run failed before its first order: nothing holds a value'
/**
 * The most characters of a person's own text an answer repeats when it is no word, number or name it knows; a longer
 * text is cut there and ends in `...`.
 */
const ECHO = 40
/** A person's text as an answer repeats it: cut after ECHO characters (code points, so a character is never split). */
const cut = (text: string): string => clip(text, ECHO)
/** A name of the program or a type as an answer shows it: cut after SHOWN_TEXT characters. */
const nameText = (text: string): string => clip(text, SHOWN_TEXT)
/** A function as an answer names it: `<main>`, or `fn NAME`. */
const fnText = (fn: CompiledFn): string => (fn.name === '<main>' ? '<main>' : `fn ${nameText(fn.name)}`)
/** The words of something thrown; one whose words cannot be read says so instead of throwing again. */
function why(e: unknown): string {
  try {
    return e instanceof Error ? e.message : String(e)
  } catch {
    return 'an error that cannot be shown'
  }
}

/**
 * A mark: its number, what was marked (a line, or a fn by its name and its place among Code.fns, -1 for a line), and
 * the orders it covers: a line's places, or each call of the fn.
 */
interface Mark {
  readonly id: number
  readonly line: number
  readonly fn: string | null
  readonly place: number
  readonly at: readonly At[]
}

class Stepper implements NoirStepper {
  private readonly code: Code
  private readonly opts: NoirDebugStart
  private run: DebugRun
  private readonly marks: Mark[] = []
  private nextMark = 1
  private last: Way | null = null
  private going: Going | null = null
  private out: NoirOut[] = []
  /** The run's output so far ends part way through a line (put_byte wrote no line end last). */
  private partial = false
  private ended = false
  private broken = false

  constructor(code: Code, opts: NoirDebugStart) {
    this.code = code
    this.opts = opts.tables === undefined ? opts : { ...opts, tables: keptTables(opts.tables) }
    this.run = new DebugRun(code, this.opts)
  }

  get status(): number {
    if (this.broken) return 2
    const f = this.run.final
    return f === null ? 0 : f.kind === 'ended' ? f.status : 1
  }

  get steps(): number {
    return this.run.steps
  }

  start(): NoirStepperTurn {
    return this.guard(() => {
      this.say(`${this.code.parts.name}: stopped before its first order (words lists what you can type)`)
      this.stood()
    })
  }

  word(line: string): NoirStepperTurn {
    return this.guard(() => {
      if (this.going !== null) return this.say('a word is still going')
      // Split on the blanks the lexer counts, so a words file with CR LF line ends reads as one with LF.
      const words = line.split(/[ \t\r]+/).filter((w) => w !== '')
      if (words.length === 0) {
        if (this.last !== null) this.begin(this.last)
        return
      }
      const [w, ...rest] = words as [string, ...string[]]
      const none = (): boolean => {
        if (rest.length === 0) return true
        this.say(`${w} takes nothing after it`)
        return false
      }
      switch (w) {
        case 'mark': return this.mark(rest)
        case 'unmark': return this.unmark(rest)
        case 'marks': if (none()) this.listMarks(); return
        case 'go': return this.go(rest)
        case 'step': case 'over': case 'out': case 'order':
          if (none()) {
            this.last = w
            this.begin(w)
          }
          return
        case 'here': if (none()) this.here(); return
        case 'lines': return this.lines(rest)
        case 'show': return this.show(rest)
        case 'locals': if (none()) this.named(this.run.final?.kind === 'ended' ? null : this.run.locals(), 'no locals hold a value here'); return
        case 'globals': if (none()) this.named(this.run.globals(), 'no globals'); return
        case 'calls': if (none()) this.calls(); return
        case 'restart': if (none()) this.restart(); return
        case 'words': return this.words(rest)
        case 'quit': if (none()) this.ended = true; return
        default: this.say(`no word '${cut(w)}': words lists them`)
      }
    })
  }

  more(): NoirStepperTurn {
    return this.guard(() => {
      if (this.going !== null) this.goOn()
    })
  }

  // ---- answers ----

  /** Runs `fn`, then hands over what it said; anything thrown ends the session with an internal error. */
  private guard(fn: () => void): NoirStepperTurn {
    if (this.broken || this.ended) return DONE
    try {
      fn()
      const out = this.out
      this.out = []
      return Object.freeze({ out: Object.freeze(out), going: this.going !== null, done: this.ended })
    } catch (e) {
      this.broken = true
      this.going = null
      const out = this.out
      this.out = []
      out.push(Object.freeze({ fd: 2, text: `${this.code.parts.name}: internal error: ${why(e)}` }))
      return Object.freeze({ out: Object.freeze(out), going: false, done: true })
    }
  }

  /** `NAME has N lines`. */
  private counted(): string {
    const n = this.code.lines.length
    return `${this.code.parts.name} has ${n} ${n === 1 ? 'line' : 'lines'}`
  }

  /** One line of the stepper's own, on a line of its own: a line the run left part written is ended first. */
  private say(text: string): void {
    if (this.partial) this.out.push(line1(''))
    this.partial = false
    this.out.push(line1(text))
  }

  /** Hands on what the run wrote, noting whether it ends part way through a line. */
  private taken(): void {
    for (const o of this.run.take()) {
      if ('bytes' in o) {
        if (o.bytes.length > 0) this.partial = o.bytes[o.bytes.length - 1] !== 10
      } else if (o.fd === 1 || this.opts.joined === true) this.partial = false
      this.out.push(o)
    }
  }

  /** `line 5 of <main>`, `part way through line 6 of <main>`, or `the end of <main>`. */
  private place(): string {
    const w = this.run.where()
    const fn = fnText(w.fn)
    const line = this.code.lineAt(w.fn, w.at.pc)
    if (line === 0) return `the end of ${fn}`
    const start = this.code.startsStretch(w.at.fn, w.at.pc)
    return `${start ? '' : 'part way through '}line ${line} of ${fn}: ${this.code.text(line, true)}`
  }

  /** `still on line 1 of <main> after 1000000 steps: TEXT`: where a step, over or out gave up. */
  private still(): string {
    const w = this.run.where()
    const fn = fnText(w.fn)
    const line = this.code.lineAt(w.fn, w.at.pc)
    if (line === 0) return `still at the end of ${fn} after ${STEP_MAX} steps`
    return `still on line ${line} of ${fn} after ${STEP_MAX} steps: ${this.code.text(line, true)}`
  }

  /** Says where the run stands, or how it ended or failed. */
  private stood(): void {
    const f = this.run.final
    if (f === null) return this.say(this.place())
    if (f.kind === 'ended') return this.say(`the run ended with status ${f.status} after ${this.run.steps} steps`)
    if (this.partial) this.out.push(line1(''))
    this.partial = false
    for (const text of f.kind === 'failed' ? f.shown : []) this.out.push(Object.freeze({ fd: 2, text }))
    // A setup that failed (the arena too small to start) ran no order: there is no line, call or variable to read.
    if (this.run.failedAtSetup) return this.say('the run failed before its first order')
    this.say(`the run failed after ${this.run.steps} steps: calls, locals and show say how it stood`)
  }

  private begin(way: Way, limit?: number): void {
    const f = this.run.final
    if (f !== null) return this.say(`the run has ${f.kind === 'ended' ? 'ended' : 'failed'}: restart runs it again`)
    if (way === 'out' && this.run.depth === 0) return this.say('<main> was called by no fn: go runs on to the end')
    this.going = this.run.going(way, limit)
    this.goOn()
  }

  private goOn(): void {
    const g = this.going!
    const stop = this.run.turn(g)
    this.taken()
    if (stop.kind === 'going') return
    this.going = null
    switch (stop.kind) {
      case 'mark': {
        // Where a call entered a fn, the fn's mark; anywhere else, the mark of a line that covers the order.
        const m = stop.entry ? this.marks.find((k) => k.place === stop.at.fn) : this.marks.find((k) => k.fn === null && k.at.some((a) => a.fn === stop.at.fn && a.pc === stop.at.pc))
        return this.say(`mark ${m?.id ?? '?'}: ${this.place()}`)
      }
      case 'still': return this.say(this.still())
      default: return this.stood()
    }
  }

  private go(rest: readonly string[]): void {
    if (rest.length > 1) return this.say('go takes one number at most')
    let limit: number | undefined
    if (rest.length === 1) {
      const n = /^[0-9]+$/.test(rest[0]!) ? Number(rest[0]) : 0
      if (n < 1 || n > GO_MAX) return this.say(`go takes a whole number of steps from 1 to ${GO_MAX}, not '${cut(rest[0]!)}'`)
      limit = n
    }
    this.begin('go', limit)
  }

  private mark(rest: readonly string[]): void {
    if (rest.length !== 1) return this.say("mark takes a line's number or a fn's name")
    const what = rest[0]!
    const lines = this.code.lines.length
    if (/^[0-9]+$/.test(what)) {
      const line = Number(what)
      if (line < 1 || line > lines) return this.say(`no line ${cut(what)}: ${this.counted()}`)
      const at = this.code.placesOf(line)
      if (at.length === 0) {
        const next = this.code.nextWithCode(line)
        return this.say(next === 0 ? `no code on line ${line} or after it` : `no code on line ${line}; the next line with code is ${next}`)
      }
      const had = this.marks.find((m) => m.fn === null && m.line === line)
      if (had !== undefined) return this.say(`line ${line} has mark ${had.id} already`)
      return this.add({ id: this.nextMark++, line, fn: null, place: -1, at })
    }
    const f = this.code.fnNamed(what)
    if (f < 0) return this.say(`no fn named '${cut(what)}' in ${this.code.parts.name}`)
    const had = this.marks.find((m) => m.fn === what)
    if (had !== undefined) return this.say(`fn ${nameText(what)} has mark ${had.id} already`)
    const fn = this.code.fns[f]!
    // Written over each call of the fn, it stops the run once the call has entered it: a loop that opens the fn's body
    // comes back to its first order on each pass, and is no call.
    this.add({ id: this.nextMark++, line: this.code.lineAt(fn, 0), fn: what, place: f, at: this.code.callsOf(f) })
  }

  private add(m: Mark): void {
    this.marks.push(m)
    this.plant(m)
    this.say(this.markText(m))
  }

  /** Writes mark `m` into the run, over each order it covers. */
  private plant(m: Mark): void {
    for (const at of m.at) this.run.plant(at, m.fn !== null)
  }

  /** Takes mark `m` out of the run. */
  private lift(m: Mark): void {
    for (const at of m.at) this.run.lift(at, m.fn !== null)
  }

  private markText(m: Mark): string {
    const text = m.line === 0 ? '' : `: ${this.code.text(m.line, true)}`
    return m.fn === null ? `mark ${m.id} on line ${m.line}${text}` : `mark ${m.id} on fn ${nameText(m.fn)}, line ${m.line}${text}`
  }

  private unmark(rest: readonly string[]): void {
    if (rest.length !== 1) return this.say("unmark takes a mark's number, or all")
    if (rest[0] === 'all') {
      if (this.marks.length === 0) return this.say('no marks')
      const ids = this.marks.map((m) => m.id)
      for (const m of this.marks) this.lift(m)
      this.marks.length = 0
      const more = ids.length > SHOWN_NAMES ? ` and ${ids.length - SHOWN_NAMES} more` : ''
      return this.say(`${ids.length === 1 ? 'mark' : 'marks'} ${ids.slice(0, SHOWN_NAMES).join(', ')}${more} taken off`)
    }
    const k = /^[0-9]+$/.test(rest[0]!) ? this.marks.findIndex((m) => m.id === Number(rest[0])) : -1
    if (k < 0) return this.say(`no mark ${cut(rest[0]!)}: marks lists them`)
    const [m] = this.marks.splice(k, 1)
    this.lift(m!)
    this.say(`mark ${m!.id} taken off`)
  }

  private listMarks(): void {
    if (this.marks.length === 0) return this.say('no marks')
    for (const m of this.marks.slice(0, SHOWN_NAMES)) this.say(this.markText(m))
    if (this.marks.length > SHOWN_NAMES) this.say(`... and ${this.marks.length - SHOWN_NAMES} more`)
  }

  private here(): void {
    const f = this.run.final
    if (f !== null && f.kind === 'ended') return this.stood()
    if (f !== null && f.kind === 'failed') {
      if (this.run.failedAtSetup) return this.say(`the run failed before its first order: ${f.error}`)
      this.say(`line ${f.line} of ${fnText(this.run.where().fn)}: ${this.code.text(f.line, true)}`)
      return this.say(`the run failed here after ${this.run.steps} steps: ${f.error}`)
    }
    this.say(this.place())
    this.say(`next order: ${this.run.nextOrder()}`)
    this.say(`steps so far: ${this.run.steps}`)
  }

  private lines(rest: readonly string[]): void {
    if (rest.length > 1 || (rest.length === 1 && !/^[0-9]+$/.test(rest[0]!))) return this.say("lines takes a line's number at most")
    const count = this.code.lines.length
    const f = this.run.final
    const w = this.run.where()
    const here = f === null ? this.code.lineAt(w.fn, w.at.pc) : f.kind === 'failed' ? f.line : 0
    const about = rest.length === 1 ? Number(rest[0]) : Math.max(here, 1)
    if (about < 1 || about > count) return this.say(`no line ${cut(rest[0] ?? '')}: ${this.counted()}`)
    const from = Math.max(1, about - AROUND)
    const to = Math.min(count, about + AROUND)
    for (let line = from; line <= to; line++) {
      const notes: string[] = []
      if (line === here) notes.push(f === null ? 'here' : 'failed here')
      // Many fns on one line put their marks on it: at most SHOWN_NAMES are named, the rest counted.
      let marks = 0
      for (const m of this.marks) if (m.line === line && ++marks <= SHOWN_NAMES) notes.push(`mark ${m.id}`)
      const more = marks > SHOWN_NAMES ? ` and ${marks - SHOWN_NAMES} more` : ''
      const text = `${String(line).padStart(5)}  ${this.code.text(line, false)}`
      this.say(notes.length === 0 ? text.trimEnd() : `${text}  <- ${notes.join(', ')}${more}`)
    }
  }

  private show(rest: readonly string[]): void {
    const m = rest.length === 1 ? /^([A-Za-z_][A-Za-z0-9_]*)((?:\[[0-9]+\])*)$/.exec(rest[0]!) : null
    if (m === null) return this.say('show takes a name, or a name and an index: show xs, show xs[2]')
    if (this.run.failedAtSetup) return this.say(SETUP_NOTHING)
    const name = m[1]!
    const v = this.run.variable(name)
    if (v === undefined) return this.say(`no '${cut(name)}' here: not a variable of the running fn, nor a global`)
    // Each index picks an element of what the ones before it picked: show grid[0][1].
    let label = nameText(name)
    let at: Named = v
    for (const [, index] of m[2]!.matchAll(/\[([0-9]+)\]/g)) {
      const e = this.run.element(at.ty, at.cell, Number(index))
      if ('len' in e) return this.say(`${label}[${cut(index!)}]: index ${cut(index!)} out of bounds (len ${e.len})`)
      if ('why' in e) return this.say(`${label}[${cut(index!)}]: ${e.why}`)
      label = `${label}[${Number(index)}]`
      at = { name, ty: e.ty, cell: e.cell }
    }
    this.value(label, at)
  }

  /** `LABEL: TYPE = VALUE`, the label's name and the type cut after SHOWN_TEXT characters. */
  private value(label: string, v: Named): void {
    const text = this.run.value(v.ty, v.cell)
    const ty = typeText(v.ty)
    this.say(text === null ? `${label}: ${ty} is longer than ${SHOWN_VALUE} characters: show ${label}[i] shows one element` : `${label}: ${ty} = ${text}`)
  }

  private named(list: readonly Named[] | null, none: string): void {
    if (this.run.failedAtSetup) return this.say(SETUP_NOTHING)
    if (list === null) return this.say('the run has ended: no fn is running')
    if (list.length === 0) return this.say(none)
    for (const v of list.slice(0, SHOWN_NAMES)) this.value(nameText(v.name), v)
    if (list.length > SHOWN_NAMES) this.say(`... and ${list.length - SHOWN_NAMES} more: show NAME shows one`)
  }

  private calls(): void {
    const f = this.run.final
    if (f?.kind === 'ended') return this.say('the run has ended: no calls are open')
    if (this.run.failedAtSetup) return this.say('the run failed before its first order: no calls are open')
    // Only the calls shown are read: a recursion as deep as a run may go costs no more than one of SHOWN_NAMES calls.
    for (const [k, c] of this.run.calls(SHOWN_NAMES).entries()) {
      // A pc with no line (an empty <main>) is the end of its fn, as where the run stands says.
      const at = c.line === 0 ? `the end of ${fnText(c.fn)}` : `line ${c.line} of ${fnText(c.fn)}: ${this.code.text(c.line, true)}`
      this.say(k === 0 ? at : `  called from ${at}`)
    }
    const open = this.run.depth + 1
    if (open > SHOWN_NAMES) this.say(`  ... and ${open - SHOWN_NAMES} more`)
  }

  private restart(): void {
    this.run = new DebugRun(this.code, this.opts)
    for (const m of this.marks) this.plant(m)
    this.say('the run starts again')
    this.stood()
  }

  private words(rest: readonly string[]): void {
    if (rest.length > 1) return this.say('words takes one word at most')
    if (rest.length === 1) {
      const more = MORE[rest[0]!]
      if (more === undefined || !Object.hasOwn(MORE, rest[0]!)) return this.say(`no word '${cut(rest[0]!)}': words lists them`)
      for (const text of more) this.say(text)
      return
    }
    for (const [, usage, what] of WORDS) this.say(`${usage.padEnd(14)}${what}`)
    this.say('An empty line repeats the last step, over, out or order.')
  }
}

/**
 * cnsdebug's words over `program` (which compileProgram made), its run stopped before its first order. Never throws: a
 * program compileProgram did not make gives a stepper whose first answer is an internal error.
 */
export function startStepper(program: NoirProgram, opts: NoirDebugStart): NoirStepper {
  let name = 'cnsdebug'
  try {
    // Inside the try: what is handed in may throw even when only looked at (programParts asks instanceof).
    const parts = programParts(program)
    if (parts === undefined) throw new Error('not a program compileProgram made')
    name = parts.name
    return new Stepper(new Code(parts), opts)
  } catch (e) {
    const text = `${name}: internal error: ${why(e)}`
    const broken: NoirStepperTurn = Object.freeze({ out: Object.freeze([Object.freeze({ fd: 2, text }) as NoirOut]), going: false, done: true })
    return Object.freeze({ start: () => broken, word: () => broken, more: () => broken, status: 2, steps: 0 })
  }
}
