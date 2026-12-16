// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the evidence that the console lessons (lessons.ts, Stage 2 of the two-stage tutorial)
 * teach nothing the console does not do: every line a lesson asks for is run through the real console (commands.ts
 * run, the real Crimson Noir Script session, and the real operating layer: its files, programs and shell), in a console
 * with no city and in one with a small city, lesson by lesson in a fresh console and all of them in one console after
 * each other, twice, and what it prints is what the lesson says. It also pins how a lesson runs (the five W's first,
 * one line at a time, hint, next, stop, the finished marks kept through the host's store, merged with it on every read
 * and write), what a line that is not the lesson's gets (nothing, or a pointer back after an error, on every kind of
 * try), that a yes is only ever for the line the lesson asked for, that a shell line still going after its first moment
 * is judged when it ends, that a try that needs an earlier line says so in its hint, that a check the line earned still
 * follows, the facts the lessons state about the language and the shell, and the words: the language's whole name,
 * five plain W's, no combat words, no third-party names, and nothing that closes the console (a backtick, or a line
 * that starts with ^: on some keyboards that key, on an empty line, closes it).
 * What breaks if it is removed? A lesson could promise an output the console no longer prints, and a newcomer would be
 * stuck on a line that can never pass.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { screen } from '../../02_Define_The_Rules/conduct.ts'
import { BRAND } from '../../brand.ts'
import { offlineBridge, type TerminalBridge } from './bridge.ts'
import { LINE_MS, replSession, run, type DiskStore, type Line, type OsHost, type ReplSession } from './commands.ts'
import { consoleBridge } from './consoleBridge.ts'
import { LANGUAGE_HEADING, LESSONS, LESSONS_KEY, SHELL_HEADING, finishedFrom, finishedText, lessonAfter, newLessonRun, passes, type Try } from './lessons.ts'
import { passedBanner } from '../../09_Cognition/firstWalk.ts'
import { NoirSession, type NoirTables } from './noirscript/index.ts'

/** A store like the page's local storage, counting what it was asked. */
function memoryStore(start: string | null = null) {
  const s = { kept: start, loads: 0, saves: 0, load: () => { s.loads++; return s.kept }, save: (v: string) => { s.saves++; s.kept = v } }
  return s
}
/** A small city: twelve people, three cars (one parked), a law that stepped in twice, a frame rate. */
const CITY: NoirTables = Object.freeze({
  crowd: { n: 12, x: Float32Array.from({ length: 12 }, (_, i) => i * 1.5), z: new Float32Array(12) },
  cars: { n: 3, x: new Float32Array([1, 2, 3]), z: new Float32Array(3), heading: new Float32Array(3), speed: new Float32Array([0, 8, 12]), mode: new Int32Array([2, 0, 0]) },
  kernel: { law1: 2, law2: 0, law3: 1, flips: 3, shielded: true },
  frame: { fps: 59.9, ms: 16.7, p95: 18.2 },
})
const consoleAlone = (): TerminalBridge => offlineBridge(BRAND)
const inTheCity = (): TerminalBridge => ({ ...offlineBridge(BRAND), soa: { tables: () => CITY } })
const outs = (lines: readonly Line[]) => lines.filter((l) => l.kind === 'out').map((l) => l.text)
const said = (lines: readonly Line[]) => lines.filter((l) => l.kind === 'sys').map((l) => l.text)
const texts = (lines: readonly Line[]) => lines.map((l) => l.text)
const NOT_YET = 'not yet: the line to try is this one (tutorial hint helps, tutorial next skips it)'
const THE_LINE = 'not yet: that is the line, but it did not do what this lesson expects (tutorial hint says what it needs)'
/** The list's count line, read as a pattern. */
const counted = (n: number): RegExp => new RegExp(`, ${n} of ${LESSONS.length} finished:$`)
/** The lessons about the console's files, programs and shell. */
const SHELL = LESSONS.flatMap((l, i) => (l.kind === 'shell' ? [i + 1] : []))

/** A host for the console's operating layer, as the page gives one: a clock that moves `step` ms each time it is read (0: it stands still), and a disk store when the test keeps one. */
function host(step = 0, disk: DiskStore | null = null): OsHost & { t: number } {
  const h = { brand: BRAND, t: 0, clock: () => (h.t += step), wall: () => 1794679200000 + h.t, disk }
  return h
}
/** A console with its operating layer (files, programs, the shell), as the page's always has: the shell lessons need it. */
const layered = (step = 0, disk: DiskStore | null = null): ReplSession => replSession(host(step, disk))
/** Everything the layer prints from now until it has nothing left to do (a slow line's rest, and what is said after it). */
function drain(s: ReplSession): Line[] {
  const lines: Line[] = []
  const os = s.os
  if (!os) return lines
  for (let i = 0; i < 1000; i++) {
    for (let r = os.next(); r !== null; r = os.next()) lines.push(...r.lines)
    if (!os.busy) break
    os.pump(LINE_MS)
  }
  return lines
}
/** Everything a line printed: its result, then the rest the layer printed for it. */
const printedAll = (line: string, b: TerminalBridge, s: ReplSession): Line[] => [...run(line, b, [], s).lines, ...drain(s)]
/**
 * How many programs /bin holds today, as the console's own shell counts them, one name to a line (`ls /bin | cat`).
 * The lessons never say the number: a program added to /bin later must leave every lesson true, so the tests read it.
 */
const PROGRAMS = String(outs(printedAll('ls /bin | cat', offlineBridge(BRAND), layered())).length)

/** Every try of a lesson, run on the real console: what it printed meets the try, and an exact `out` is the line's own first lines. */
function checkLesson(b: TerminalBridge, session: ReplSession, n: number, where: string): void {
  LESSONS[n - 1]!.tries.forEach((t, i) => {
    const printed = printedAll(t.type, b, { ...session, lesson: undefined })
    assert.ok(passes(t, t.type, printed), `${where}, lesson ${n} try ${i + 1}: ${t.type}\n${printed.map((l) => `[${l.kind}] ${l.text}`).join('\n')}`)
    if (t.out) assert.deepEqual(outs(printed).slice(0, t.out.length), [...t.out], `${where}, lesson ${n} try ${i + 1}`)
    if (t.err) assert.equal(printed.filter((l) => l.kind === 'err').length, 1, `${where}, lesson ${n} try ${i + 1}: one error`)
  })
}

test('every line a lesson asks for prints what the lesson says, alone and after every lesson before it, twice, with and without a city', () => {
  for (const [where, bridge] of [['the console alone', consoleAlone], ['the city', inTheCity]] as const) {
    LESSONS.forEach((l, i) => {
      checkLesson(bridge(), layered(), i + 1, `${where}, a fresh console`)
      // The language lessons need no shell: a console without the operating layer runs them the same.
      if (l.kind !== 'shell') checkLesson(bridge(), replSession(), i + 1, `${where}, a fresh console with no shell`)
    })
    const shared = layered()
    const b = bridge()
    LESSONS.forEach((_, i) => checkLesson(b, shared, i + 1, `${where}, one console`))
    // Again in the same console: the files the first round made are there, the names are set, and the shell is in
    // whatever folder the last line left it.
    LESSONS.forEach((_, i) => checkLesson(b, shared, i + 1, `${where}, one console, a second time`))
    // From another folder, with a name the visitor set.
    for (const n of SHELL) {
      const s = layered()
      void printedAll('cd /usr/share/man', b, s)
      void printedAll('pet=dog', b, s)
      checkLesson(b, s, n, `${where}, after cd and pet=dog`)
    }
  }
  // The numbers the city lessons read are the city's own: in a city they are its counts, alone they are 0.
  const city = inTheCity(), alone = consoleAlone()
  const reading = LESSONS[5]!.tries
  assert.deepEqual(outs(run(reading[0]!.type, city, []).lines), ['12 3'])
  assert.deepEqual(outs(run(reading[0]!.type, alone, []).lines), ['0 0'])
  assert.deepEqual(outs(run(reading[1]!.type, city, []).lines), ['1'], 'one car parked')
  assert.deepEqual(outs(run(reading[2]!.type, city, []).lines), ['59.9 2'])
  assert.deepEqual(outs(run(LESSONS[8]!.tries[3]!.type, city, []).lines), ['f32x4(0, 1.5, 3, 4.5)'])
  assert.deepEqual(outs(run(LESSONS[8]!.tries[3]!.type, alone, []).lines), ['f32x4(0, 0, 0, 0)'])
})

test('a lesson runs on the console: the five W\'s, one line at a time, a yes for each, and the finished mark kept and read back', () => {
  const store = memoryStore()
  const b: TerminalBridge = { ...consoleAlone(), lessons: store }
  const s = replSession()
  const start = run('tutorial 1', b, [], s).lines
  assert.deepEqual(start.map((l) => l.kind), ['out', 'sys', 'sys', 'sys', 'sys', 'sys', 'out', 'out', 'sys'])
  assert.equal(start[0]!.text, `lesson 1 of ${LESSONS.length}: your first line`)
  // Each W, one space, its answer: no column padding for a narrow console to wrap into.
  assert.deepEqual(start.slice(1, 6).map((l) => /^(\w+\?) \S/.exec(l.text)?.[1]), ['Who?', 'What?', 'When?', 'Where?', 'Why?'])
  assert.match(start[2]!.text, /Crimson Noir Script/)
  assert.deepEqual(texts(start.slice(6, 8)), ['try 1 of 3, type this line:', '  noir print("hello");'], 'the line to type on a row of its own')
  // The visitor's own line passes without a word, even one that prints what the lesson's line prints; a line that stops
  // with an error gets a pointer back, the line on its own row.
  assert.deepEqual(said(run('noir print("hi");', b, [], s).lines), [])
  assert.deepEqual(texts(run('noir print("hello"); print(1);', b, [], s).lines), ['hello', '1'], 'a yes is only for the line asked for')
  assert.deepEqual(texts(run('noir print(1 +);', b, [], s).lines).slice(1), [NOT_YET, '  noir print("hello");'])
  assert.deepEqual(texts(run('noir print("hello")', b, [], s).lines).slice(1), [NOT_YET, '  noir print("hello");'], 'the semicolon counts')
  assert.deepEqual(run('help', b, [], s).lines, run('help', b, []).lines, 'another command is the visitor\'s own')
  assert.deepEqual(texts(run('tutorial hint', b, [], s).lines), ['try 1 of 3, type this line:', '  noir print("hello");', 'hint: Type the whole line, from noir to the end, and press Enter. The quotes and the semicolon count.'])
  const [one, two, three] = LESSONS[0]!.tries.map((t, i) => run(i === 0 ? 'noir  print( "hello" ) ;' : t.type, b, [], s).lines)
  assert.deepEqual(outs(one!), ['hello', 'try 2 of 3, type this line:', '  noir print(2 + 3);'], 'spaces aside')
  assert.match(said(one!)[0]!, /^yes: print shows what you give it\./)
  assert.deepEqual(outs(two!), ['5', 'try 3 of 3, type this line:', '  noir print(2 + 3 * 4, (2 + 3) * 4);'])
  assert.deepEqual(said(three!).at(-1), `lesson 1 finished (1 of ${LESSONS.length}); next: tutorial 2, names that remember`)
  assert.equal(store.saves, 1)
  assert.deepEqual(JSON.parse(store.kept!), { v: 1, finished: [1] })
  // The lesson is over: lines pass without a word, and hint, next and stop say there is none.
  assert.deepEqual(said(run('noir print(1 +);', b, [], s).lines), [])
  for (const w of ['hint', 'next', 'stop']) assert.deepEqual(run(`tutorial ${w}`, b, [], s).lines, [{ kind: 'err', text: 'tutorial: no lesson is running; tutorial lists them, tutorial <n> starts one' }], w)
  // The list marks it, here and in a new console reading the same store.
  assert.match(run('tutorial', b, [], s).lines[3]!.text, /^ {5}1 {2}your first line {2}\(finished\)$/)
  const again = replSession()
  const list = run('tutorial', b, [], again).lines.map((l) => l.text)
  assert.equal(list[1], `console lessons, 1 of ${LESSONS.length} finished:`)
  assert.doesNotMatch(list[4]!, /finished/)
})

test('the finished marks are merged with the store on every read and write: a console opened before the city, and two tabs, lose nothing', () => {
  // A console that listed the lessons before the city's bridge (and its store) was there still sees the marks after.
  const store = memoryStore(finishedText(new Set([2, 3, 4])))
  const city: TerminalBridge = { ...consoleAlone(), lessons: store }
  const s = replSession()
  assert.match(texts(run('tutorial', consoleAlone(), [], s).lines)[1]!, counted(0))
  assert.match(texts(run('tutorial', city, [], s).lines)[1]!, counted(3))
  void run('tutorial 1', city, [], s)
  const last = LESSONS[0]!.tries.map((t) => run(t.type, city, [], s).lines).at(-1)!
  assert.equal(said(last).at(-1), `lesson 1 finished (4 of ${LESSONS.length}); next: tutorial 5, your own words`)
  assert.deepEqual(JSON.parse(store.kept!), { v: 1, finished: [1, 2, 3, 4] })
  // Two tabs on one store: what one finishes, the other keeps when it finishes its own, and counts.
  const shared = memoryStore()
  const tab = (): TerminalBridge => ({ ...consoleAlone(), lessons: shared })
  const a = replSession(), b = replSession()
  void run('tutorial', tab(), [], a)
  void run('tutorial 1', tab(), [], b)
  for (const t of LESSONS[0]!.tries) void run(t.type, tab(), [], b)
  void run('tutorial 8', tab(), [], a)
  const end = LESSONS[7]!.tries.map((t) => run(t.type, tab(), [], a).lines).at(-1)!
  assert.equal(said(end).at(-1), `lesson 8 finished (2 of ${LESSONS.length}); next: tutorial 2, names that remember`)
  assert.deepEqual(JSON.parse(shared.kept!), { v: 1, finished: [1, 8] })
  assert.match(texts(run('tutorial', tab(), [], b).lines)[1]!, counted(2))
  // `tutorial next` that finishes a lesson merges too.
  const other = memoryStore(finishedText(new Set([5])))
  const c = replSession()
  void run('tutorial 9', { ...consoleAlone() }, [], c)
  for (let i = 0; i < 3; i++) void run('tutorial next', { ...consoleAlone(), lessons: other }, [], c)
  assert.equal(said(run('tutorial next', { ...consoleAlone(), lessons: other }, [], c).lines).at(-1), `lesson 9 finished (2 of ${LESSONS.length}); next: tutorial 1, your first line`)
  assert.deepEqual(JSON.parse(other.kept!), { v: 1, finished: [5, 9] })
})

test('next skips a line and can finish a lesson; stop ends it where it was; a new lesson replaces the running one; there is no lesson 0 or one past the last', () => {
  const store = memoryStore()
  const b: TerminalBridge = { ...consoleAlone(), lessons: store }
  const s = replSession()
  void run('tutorial 8', b, [], s)
  assert.deepEqual(texts(run('tutorial next', b, [], s).lines), ['skipped try 1 of 5', 'try 2 of 5, type this line:', '  noir print(0b0110 ^ 0b0011);'])
  assert.deepEqual(texts(run('tutorial stop', b, [], s).lines), ['lesson 8 stopped at try 2 of 5; tutorial 8 starts it again'])
  assert.equal(store.saves, 0)
  assert.deepEqual(texts(run('tutorial 8', b, [], s).lines).slice(6, 8), ['try 1 of 5, type this line:', '  noir print(0b0110 & 0b0011, 0b0110 | 0b0011);'], 'a stopped lesson starts again at its first line')
  void run('tutorial next', b, [], s)
  assert.deepEqual(texts(run('tutorial 8', b, [], s).lines).slice(6, 7), ['try 1 of 5, type this line:'], 'and so does one part-way through')
  assert.match(run('tutorial 10', b, [], s).lines[0]!.text, new RegExp(`^lesson 10 of ${LESSONS.length}: under the hood$`))
  for (let i = 0; i < 2; i++) void run('tutorial next', b, [], s)
  assert.deepEqual(said(run('tutorial next', b, [], s).lines), ['skipped try 3 of 3', `lesson 10 finished (1 of ${LESSONS.length}); next: tutorial 1, your first line`])
  assert.deepEqual(JSON.parse(store.kept!), { v: 1, finished: [10] })
  for (const n of ['0', String(LESSONS.length + 1), '99']) assert.deepEqual(run(`tutorial ${n}`, b, [], s).lines, [{ kind: 'err', text: `tutorial: there is no lesson ${n}; there are ${LESSONS.length} (tutorial lists them)` }])
  assert.deepEqual(run('tutorial x', b, [], s).lines, [{ kind: 'err', text: 'usage: tutorial [<n>|hint|next|stop|status|program]' }])
  // Every lesson finished: the last one says so.
  const last = LESSONS.length
  const all = memoryStore(finishedText(new Set(LESSONS.map((_, i) => i + 1).filter((n) => n !== last))))
  const done = { ...consoleAlone(), lessons: all }
  const t = layered()
  void run(`tutorial ${last}`, done, [], t)
  for (let i = 1; i < LESSONS[last - 1]!.tries.length; i++) void run('tutorial next', done, [], t)
  assert.deepEqual(said(run('tutorial next', done, [], t).lines).at(-1), `lesson ${last} finished: that is every lesson, ${last} of ${last}`)
})

test('without a console session a lesson prints whole; without a store the marks last as long as the console; a store that throws costs nothing', () => {
  const whole = run('tutorial 3', consoleAlone(), []).lines
  assert.equal(whole.length, 6 + LESSONS[2]!.tries.length)
  assert.deepEqual(whole.slice(6).map((l) => l.text), LESSONS[2]!.tries.map((t, i) => `  ${i + 1}. ${t.type}`))
  const b = consoleAlone()
  const s = replSession()
  void run('tutorial 1', b, [], s)
  for (const t of LESSONS[0]!.tries) void run(t.type, b, [], s)
  assert.match(run('tutorial', b, [], s).lines[1]!.text, counted(1))
  const broken: TerminalBridge = { ...consoleAlone(), lessons: { load: () => { throw new Error('storage refused') }, save: () => { throw new Error('storage refused') } } }
  const u = replSession()
  assert.match(run('tutorial', broken, [], u).lines[1]!.text, counted(0))
  void run('tutorial 1', broken, [], u)
  for (const t of LESSONS[0]!.tries) assert.ok(run(t.type, broken, [], u).lines.every((l) => l.kind !== 'err'), t.type)
  assert.match(run('tutorial', broken, [], u).lines[1]!.text, counted(1), 'kept for this visit')
  // A shell lesson in a console without the operating layer: the whole lesson, and why it cannot run here.
  const bare = replSession()
  const shellWhole = texts(run(`tutorial ${SHELL[0]}`, b, [], bare).lines)
  assert.deepEqual(shellWhole, [...texts(run(`tutorial ${SHELL[0]}`, b, []).lines), 'this console has no files or shell of its own, so it cannot run these lines'])
  assert.deepEqual(texts(run('tutorial hint', b, [], bare).lines), ['tutorial: no lesson is running; tutorial lists them, tutorial <n> starts one'])
  // A session made before lessons existed (no lesson field) gets one on first use.
  const old = { ...replSession(), lesson: undefined }
  assert.deepEqual(texts(run('tutorial 2', consoleAlone(), [], old).lines).slice(-3, -1), ['try 1 of 5, type this line:', '  noir let apples = 3; print(apples);'])
})

test('a check the line earned follows the lesson\'s words, and does not stop the line from passing', () => {
  const b: TerminalBridge = { ...consoleAlone(), progress: { command: (name: string) => (name === 'noir' ? ['Computers: 14 vs DC 13, success'] : []) } as unknown as TerminalBridge['progress'] }
  const s = replSession()
  void run('tutorial 1', b, [], s)
  const lines = run('noir print("hello");', b, [], s).lines
  assert.deepEqual(lines.map((l) => l.kind), ['out', 'sys', 'out', 'out', 'out'])
  assert.equal(lines[0]!.text, 'hello')
  assert.match(lines[1]!.text, /^yes: /)
  assert.match(lines[2]!.text, /^try 2 of 3/)
  assert.equal(lines[4]!.text, 'Computers: 14 vs DC 13, success')
})

test('passes: the line asked for (spaces aside), the right lines, the right stop, and nothing else', () => {
  const t = (over: Partial<Try>): Try => ({ type: 'noir print(2 + 3);', then: 'x', hint: 'y', ...over })
  const o = (...text: string[]): Line[] => text.map((x) => ({ kind: 'out', text: x }))
  const e = (x: string): Line => ({ kind: 'err', text: x })
  assert.equal(passes(t({ out: ['5'] }), 'noir print(2 + 3);', o('5')), true)
  assert.equal(passes(t({ out: ['5'] }), '  noir  print( 2+3 ) ; ', o('5')), true, 'spaces aside')
  assert.equal(passes(t({ out: ['5'] }), 'noir print(5);', o('5')), false, 'the same output from another line is not the lesson\'s line')
  assert.equal(passes(t({ out: ['5'] }), 'noir print(2 + 3)', o('5')), false, 'the semicolon counts')
  assert.equal(passes(t({ out: ['5'] }), 'noir print(2 + 3);', o('5', '-- 9 steps --')), true, 'the first lines are the try\'s')
  assert.equal(passes(t({ out: ['5'] }), 'noir print(2 + 3);', o('6')), false)
  assert.equal(passes(t({ out: ['5'] }), 'noir print(2 + 3);', [...o('5'), e('noir: division by zero')]), false, 'an error the try did not ask for')
  assert.equal(passes(t({ out: ['5'] }), 'noir asm print(2 + 3);', o('5')), false, 'noir asm is another line')
  assert.equal(passes(t({ type: 'noir words', like: /\bsq\b/ }), 'noir words', o('fn let sq')), true)
  assert.equal(passes(t({ type: 'noir words', like: /\bsq\b/ }), 'noir words', o('fn let sqrt')), false)
  assert.equal(passes(t({ type: 'noir words', like: /\bsq\b/ }), 'noir words', []), false)
  assert.equal(passes(t({ type: 'noir print(1 / 0);', err: /division by zero/ }), 'noir print(1 / 0);', [e('noir: division by zero')]), true)
  assert.equal(passes(t({ type: 'noir print(1 / 0);', err: /division by zero/ }), 'noir print(1 / 0);', o('1')), false, 'a stop was asked for')
  assert.equal(passes(t({ type: 'noir print(1); print(1 / 0);', out: ['1'], err: /division by zero/ }), 'noir print(1); print(1 / 0);', [...o('1'), e('noir: division by zero')]), true)
  assert.equal(passes(t({ type: 'noir print(1); print(1 / 0);', out: ['1'], err: /division by zero/ }), 'noir print(1); print(1 / 0);', [e('noir: division by zero')]), false)
  // The watch with no lesson running says nothing.
  assert.deepEqual(lessonAfter(newLessonRun(), 'noir print(1 +);', [e('noir: 1:10: expected expression')]), { lines: [], finished: null })
})

test('a try that stops gets the pointer back too: a different stop, the lesson\'s line doing something else, or noir asm in a noir lesson', () => {
  const b = consoleAlone()
  const s = replSession()
  void run('tutorial 2', b, [], s)
  for (const t of LESSONS[1]!.tries.slice(0, 2)) void run(t.type, b, [], s)
  // Lesson 2's third line is meant to stop; a typo stops elsewhere and says so.
  assert.deepEqual(texts(run('noir apples = 4', b, [], s).lines).slice(1), [NOT_YET, '  noir apples = 4;'])
  assert.deepEqual(texts(run('noir apples == 4;', b, [], s).lines).slice(1), [NOT_YET, '  noir apples = 4;'])
  // After noir reset the lesson's own line stops for another reason, and its hint says what it needs.
  void run('noir reset', b, [], s)
  assert.deepEqual(said(run('noir apples = 4;', b, [], s).lines), [THE_LINE])
  assert.match(texts(run('tutorial hint', b, [], s).lines).at(-1)!, /It needs the first line, which made apples\./)
  void run(LESSONS[1]!.tries[0]!.type, b, [], s)
  assert.match(said(run('noir apples = 4;', b, [], s).lines)[0]!, /^yes: A let name cannot be changed with =/)
  // Lesson 7's third line needs the 1 printed first; a line that only divides gets the pointer.
  void run('tutorial 7', b, [], s)
  void run('tutorial next', b, [], s); void run('tutorial next', b, [], s)
  assert.deepEqual(texts(run('noir print(10 / 0);', b, [], s).lines).slice(1), [NOT_YET, '  noir print(1); print(10 / 0); print(2);'])
  // Any noir line that stops points back in a noir lesson, noir asm included, and the other way round.
  void run('tutorial 1', b, [], s)
  assert.deepEqual(said(run('noir asm print(1 +);', b, [], s).lines), [NOT_YET])
  void run('tutorial 10', b, [], s)
  assert.deepEqual(said(run('noir print(1 +);', b, [], s).lines), [NOT_YET])
  // A line of another command that stops is the visitor's own.
  assert.deepEqual(said(run('r0 nope', b, [], s).lines), said(run('r0 nope', b, []).lines))
})

test('a yes only for the line asked for: nearby lines that print the same shape get nothing', () => {
  const b = inTheCity()
  const s = replSession()
  void run('tutorial 6', b, [], s)
  void run(LESSONS[5]!.tries[0]!.type, b, [], s)
  assert.deepEqual(said(run('noir print(cars.n);', b, [], s).lines), [], 'one number, but no query ran')
  assert.deepEqual(said(run('noir print(42);', b, [], s).lines), [])
  void run(LESSONS[5]!.tries[1]!.type, b, [], s)
  assert.deepEqual(said(run('noir print(cars.n, crowd.n);', b, [], s).lines), [], 'two numbers, but not the fps and the law')
  void run('tutorial 9', b, [], s)
  for (let i = 0; i < 3; i++) void run('tutorial next', b, [], s)
  assert.deepEqual(said(run('noir print(f32x4(1, 2, 3, 4));', b, [], s).lines), [], 'an f32x4, but no load')
  assert.match(said(run(LESSONS[8]!.tries[3]!.type, b, [], s).lines)[0]!, /^yes: load_f32x4/)
})

test('lesson 5 finishes whatever order its words were first taught in; every try that needs an earlier line says so', () => {
  const b = consoleAlone()
  const s = replSession()
  void run('noir fn sign(x: i32) -> i32 { x }', b, [], s)
  void run('tutorial 5', b, [], s)
  const lines = LESSONS[4]!.tries.map((t) => run(t.type, b, [], s).lines)
  assert.match(outs(lines[3]!)[0]!, /\bsign sq$/, 'sign was taught first')
  assert.equal(said(lines[3]!).at(-1), `lesson 5 finished (1 of ${LESSONS.length}); next: tutorial 1, your first line`)
  // A try that cannot pass in a fresh console on its own needs an earlier line, and its hint says so.
  for (const [i, l] of LESSONS.entries()) {
    l.tries.forEach((t, j) => {
      const alone = l.kind === 'shell' ? printedAll(t.type, consoleAlone(), layered()) : run(t.type, consoleAlone(), [], replSession()).lines
      if (!passes(t, t.type, alone)) assert.match(t.hint, /It needs the (line before it|first line|lines that|lines before it)/, `lesson ${i + 1} try ${j + 1}: ${t.type}`)
      else assert.doesNotMatch(t.hint, /It needs/, `lesson ${i + 1} try ${j + 1} stands alone`)
    })
  }
})

test('what the lessons say about the language is what it does', () => {
  const noir = (src: string) => new NoirSession().run(src)
  const alone = consoleAlone()
  // Lesson 2: = never changes a let; a new let makes a new one.
  const s = replSession()
  for (const l of ['noir let apples = 3;', 'noir apples = 4;']) void run(l, alone, [], s)
  assert.deepEqual(outs(run('noir let apples = 4; print(apples);', alone, [], s).lines), ['4'])
  // Lesson 3: names of two kinds never mix (the line never starts, so nothing before the mix prints); a bare 3 beside 1.5 is taken as 3.0.
  assert.deepEqual(noir('print(1); let cats = 3; let cake = 1.5; print(cats + cake);').out, [])
  assert.deepEqual(noir('print(3 + 1.5);').out, ['4.5'])
  // Lesson 5: a fn anywhere on a line, never inside { }; taught again, it is the new one.
  assert.deepEqual(noir('print(1); fn late() -> i32 { 7 } print(late());').out, ['1', '7'])
  assert.match(noir('if true { fn inner() -> i32 { 1 } }').error ?? '', /'fn' is only allowed at the top level/)
  const t = new NoirSession()
  t.run('fn sq(x: i32) -> i32 { x * x }'); t.run('fn sq(x: i32) -> i32 { x + x }')
  assert.deepEqual(t.run('print(sq(4));').out, ['8'])
  // Lesson 6: with no city the tables are empty and their numbers read 0.
  assert.deepEqual(outs(run('noir print(crowd.n, cars.n, kernel.law1, frame.fps);', alone, []).lines), ['0 0 0 0'])
  // Lesson 7: a million steps, then the stop.
  assert.equal(noir('loop { }').error, 'step budget exhausted (1000000)')
  // Lesson 9: one f32x4 sum is one order.
  const vec = outs(run('noir asm print(f32x4(1, 2, 3, 4) + f32x4(10, 20, 30, 40));', alone, []).lines)
  assert.equal(vec.filter((l) => /\bADD_/.test(l)).length, 1)
  assert.match(vec.join('\n'), /\bADD_F32X4\n/)
  // Lesson 10: print(1 + 2) is five orders and costs five steps; 1.5 goes in as its 32 switches; the loop jumps back to its question.
  assert.deepEqual(outs(run('noir asm print(1 + 2);', alone, []).lines).slice(1), ['0000  PUSH 1', '0002  PUSH 2', '0004  ADD_I32', '0006  PRINT 1 i32', '0009  RET 0'])
  assert.equal(noir('print(1 + 2);').steps, 5)
  assert.match(outs(run('noir asm print(1.5 + 2.5);', alone, []).lines)[1]!, new RegExp(`PUSH ${new Uint32Array(Float32Array.of(1.5).buffer)[0]}$`))
  const loop = outs(run('noir asm for i in 0..3 { print(i); }', alone, []).lines)
  const back = loop.map((l) => /^(\d{4}) {2}JMP (\d{4})$/.exec(l)).find(Boolean)!
  assert.ok(Number(back[2]) < Number(back[1]), 'the jump goes back')
  assert.match(loop.find((l) => l.startsWith(`${back[2]}  `))!, /LOAD_LOCAL/, 'to the loop\'s question')
  assert.match(loop.find((l) => /JMP_IF_NOT/.test(l))!, /JMP_IF_NOT/)
  // A list copy costs more than its orders: the walls count steps, not orders.
  assert.ok(noir('let a = [0; 1024]; let c = a;').steps > 5)
})

test('the finished marks as the store keeps them: anything odd reads as none', () => {
  assert.equal(finishedText(new Set([3, 1])), '{"v":1,"finished":[1,3]}')
  assert.deepEqual([...finishedFrom('{"v":1,"finished":[1,3]}')], [1, 3])
  for (const bad of [null, '', 'nope', '{}', '[]', '{"v":2,"finished":[1]}', '{"v":1,"finished":"1"}', `{"v":1,"finished":[${'1,'.repeat(300)}1]}`]) assert.equal(finishedFrom(bad).size, 0, String(bad))
  assert.deepEqual([...finishedFrom(`{"v":1,"finished":[0,1,1.5,${LESSONS.length + 1},-2,"2",10]}`)], [1, 10])
  assert.equal(LESSONS_KEY, 'civic-simulation:lessons:v1')
})

test('the words: ten language lessons then six shell lessons, three to five lines each, five plain W\'s, the language\'s whole name, nothing banned, nothing that closes the console', () => {
  assert.equal(LESSONS.length, 16)
  assert.deepEqual(SHELL, [11, 12, 13, 14, 15, 16], 'the shell lessons come after every language lesson')
  // The walk's last banner line counts them.
  assert.match(passedBanner()[2]!, /\bsixteen short lessons: Crimson Noir Script, then files and the shell\.$/)
  const all: string[] = []
  const prose: string[] = []
  for (const [i, l] of LESSONS.entries()) {
    assert.match(l.title, /^[a-z][a-z ]+$/, `lesson ${i + 1}: a plain lower-case title`)
    assert.equal(l.ws.length, 5)
    for (const w of l.ws) assert.ok(w.length > 10 && w.length <= 150, `lesson ${i + 1}: a short W (${w.length}): ${w}`)
    assert.match(l.ws[4], /^(So|Because) /, `lesson ${i + 1}: why is answered with so or because`)
    assert.ok(l.tries.length >= 3 && l.tries.length <= 5, `lesson ${i + 1}: ${l.tries.length} lines`)
    for (const t of l.tries) {
      assert.ok(t.out || t.like || t.err, `${t.type}: says what it prints`)
      assert.doesNotMatch(t.type, /`|^\s*\^/, `${t.type}: no backtick, and no ^ to start a line (on some keyboards that key closes the console from an empty line)`)
      assert.ok(!t.type.includes('!') || t.type.includes("'#!/bin/sh'"), `${t.type}: a ! only in a script's first line`)
      assert.ok(t.type.length <= 120, `${t.type}: short enough to type`)
      assert.ok(t.then.length <= 200 && t.hint.length <= 200, t.type)
      assert.match(t.hint, l.kind === 'shell' ? /^Type the whole line as it is, spaces too|^Type ls, a space/ : /^Type (the whole line, from noir|noir)/, `${t.type}: the hint says how to type it`)
      all.push(t.type, t.then, t.hint)
      prose.push(t.then, t.hint)
    }
    all.push(l.title, ...l.ws)
    prose.push(l.title, ...l.ws)
  }
  const text = all.join('\n')
  assert.match(text, /Crimson Noir Script/)
  // (The licence gate, tools/license/gate.mjs, holds every file to the one shortening policy.json lists; these are the others.)
  assert.doesNotMatch(text, /NoirScript|(?<!Crimson )Noir Script|Crimson Script|CN Script/, 'the language by its whole name only')
  assert.doesNotMatch(prose.join('\n'), /!/, 'no exclamation marks in what the lessons say')
  assert.doesNotMatch(text, /\b(attack|kill|weapon|target|shoot|gun|violence|injur\w*|damage)\b/i)
  // (compliance.test.ts scrubs the brand names it bans from every file; these are the ebook's other ones.)
  assert.doesNotMatch(text, /\b(clang|llvm|python|java|avx2|arm64)\b/i, 'no third-party names')
  assert.doesNotMatch(text, /five whys|why five times/i, 'the five W\'s, not five whys')
  for (const line of all) assert.equal(screen(line).admissible, true, line)
})

test('the host keeps the marks: the city\'s bridge and the console alone each hand the page\'s store over, and the console bridge passes it on', () => {
  const app = readFileSync(new URL('../../App.tsx', import.meta.url), 'utf8')
  assert.match(app, /^import \{ LESSONS_KEY \} from '\.\/07_Execute_Actions\/terminal\/lessons\.ts'$/m)
  assert.equal(app.match(/lessons: pageStore\(LESSONS_KEY\),/g)?.length, 2, 'the city and the console alone')
  assert.match(app, /return consoleBridge\(\{ \.\.\.BRAND, track: 'tty' \}, \{\n\s+contained: \(\) => airgapInstalled\(globalThis\),\n\s+lessons: pageStore\(LESSONS_KEY\),/)
  const store = memoryStore()
  const deps = { mind: () => Promise.reject(new Error('no mind')), contained: () => true }
  assert.equal(consoleBridge(BRAND, { ...deps, lessons: store }).lessons, store)
  assert.equal(consoleBridge(BRAND, deps).lessons, undefined)
  assert.equal(offlineBridge(BRAND).lessons, undefined)
})

test('the list: the language lessons under their heading, then the shell lessons under theirs', () => {
  const list = texts(run('tutorial', consoleAlone(), [], replSession()).lines)
  assert.equal(list[1], `console lessons, 0 of ${LESSONS.length} finished:`)
  assert.equal(list[2], `  ${LANGUAGE_HEADING}`)
  assert.equal(list[3], '     1  your first line')
  const shell = list.indexOf(`  ${SHELL_HEADING}`)
  assert.equal(shell, 3 + SHELL[0]! - 1, 'right after the last language lesson')
  assert.equal(list[shell + 1], `    ${SHELL[0]}  ${LESSONS[SHELL[0]! - 1]!.title}`)
  // The walk's stage, the count, two headings, a row a lesson, and the line that says how to steer.
  assert.equal(list.length, 1 + 1 + 2 + LESSONS.length + 1)
  // The count, the headings and the lesson rows, every one marked finished: each fits one line of a phone's console
  // (about 50 columns at 12px on a 390px screen). The walk's row and the steering line are sentences, which it wraps.
  const store = memoryStore(JSON.stringify({ v: 1, finished: LESSONS.map((_, i) => i + 1) }))
  const done = texts(run('tutorial', { ...consoleAlone(), lessons: store }, [], replSession()).lines)
  assert.match(done[1]!, counted(LESSONS.length))
  for (const row of done.slice(1, -1)) assert.ok(row.length <= 48, `a phone shows it on one line: ${row}`)
})

test('passes, for a shell line: as the shell reads it, so spaces beside | ; & < > aside, and every other space counts', () => {
  const t: Try = { type: 'ls /bin | wc -l', out: ['67'], then: 'x', hint: 'y' }
  const o = (...text: string[]): Line[] => text.map((x) => ({ kind: 'out', text: x }))
  assert.equal(passes(t, 'ls /bin | wc -l', o('67')), true)
  assert.equal(passes(t, '  ls   /bin|wc  -l ', o('67')), true, 'the shell reads it the same')
  assert.equal(passes(t, 'ls/bin | wc -l', o('67')), false, 'ls/bin is another word')
  assert.equal(passes(t, 'ls /bin | wc -l -c', o('67')), false)
  const q: Try = { type: "echo 'a  b' > ~/x; cat ~/x", out: ['a  b'], then: 'x', hint: 'y' }
  assert.equal(passes(q, "echo 'a  b'>~/x;cat ~/x", o('a  b')), true)
  assert.equal(passes(q, "echo 'a b' > ~/x; cat ~/x", o('a b')), false, 'what a quote holds is printed as typed, so a line that squeezes it prints something else')
  // The lessons' own lines, each with what it prints taken as given: only the comparison of the lines is checked here.
  const same = (n: number, k: number, line: string): boolean => passes({ ...LESSONS[n - 1]!.tries[k - 1]!, out: undefined, like: undefined, err: undefined }, line, [])
  assert.equal(same(12, 1, 'mkdir -p ~/lessons&&cd ~/lessons&&pwd'), true)
  assert.equal(same(12, 1, 'mkdir -p ~/lessons & & cd ~/lessons & & pwd'), false, 'a blank between two signs keeps them apart: & & is a syntax error, not &&')
  assert.equal(same(12, 3, 'echo goodbye>>~/lessons/note.txt ;cat ~/lessons/note.txt'), true)
  assert.equal(same(12, 3, 'echo goodbye > > ~/lessons/note.txt; cat ~/lessons/note.txt'), false, '> > is not >>')
  assert.equal(same(15, 3, 'mkdir /bin/x||echo "/bin is read-only"'), true)
  assert.equal(same(15, 3, 'mkdir /bin/x | | echo "/bin is read-only"'), false, '| | is not ||')
  assert.equal(passes({ type: 'echo 2>f', out: [], then: 'x', hint: 'y' }, 'echo 2 > f', []), false, 'echo 2 > f writes 2 into f; echo 2>f sends its errors there')
  // Inside $(( )), every blank aside; a $( ) inside double quotes is a command, read like any other.
  assert.equal(same(14, 4, 'echo $((6*7))'), true)
  assert.equal(same(14, 4, 'echo $(( 6 * 7 ))'), true)
  assert.equal(same(14, 5, 'echo "there are $(ls /bin|wc -l) programs"'), true)
  assert.equal(same(14, 5, 'echo "there are $( ls /bin | wc -l ) programs"'), true)
  assert.equal(same(14, 5, 'echo "there are  $(ls /bin | wc -l) programs"'), false, 'two blanks inside double quotes print two blanks')
  assert.equal(same(14, 1, 'pet=cat; echo "my  pet is a $pet"'), false)
  assert.equal(same(14, 5, 'echo "there are $(ls/bin | wc -l) programs"'), false, 'ls/bin is another word inside $( ) too')
  // A loop or an if over several rows (Enter after do, or Shift+Enter): a row break is a ; where it ends a command.
  assert.equal(same(15, 1, 'for n in 1 2 3; do\necho "number $n"; done'), true)
  assert.equal(same(15, 1, 'for n in 1 2 3\ndo\necho "number $n"\ndone'), true)
  assert.equal(same(15, 2, 'if test -d /bin\nthen echo "/bin is a folder"\nfi'), true)
  assert.equal(same(15, 1, 'for n in 1 2 3 do echo "number $n"; done'), false, 'without the ; the do is one more word of the list')
})

test('a shell lesson runs on the console\'s shell: a yes after everything the line printed, the visitor\'s own lines pass, a stop of the same program points back', () => {
  const store = memoryStore()
  const b: TerminalBridge = { ...consoleAlone(), lessons: store }
  const s = layered()
  const n = 13
  const start = printedAll(`tutorial ${n}`, b, s)
  assert.equal(start[0]!.text, `lesson ${n} of ${LESSONS.length}: joining programs`)
  assert.deepEqual(texts(start.slice(6, 8)), ['try 1 of 5, type this line:', '  ls /bin | wc -l'])
  assert.deepEqual(said(printedAll('ls /bin | head -n 1', b, s)), [], 'the visitor\'s own line passes without a word')
  assert.deepEqual(texts(printedAll('ls /nowhere | wc -l', b, s)), ['ls: /nowhere: no such file or directory', '0', NOT_YET, '  ls /bin | wc -l'], 'ls stopped: the pointer, after what the line printed')
  assert.deepEqual(texts(printedAll('ls / > /dev/null; whoami; ls /nowhere', b, s)), ['root', 'ls: /nowhere: no such file or directory', NOT_YET, '  ls /bin | wc -l'], 'after everything, however the line printed it')
  const one = printedAll('ls /bin|wc -l', b, s)
  assert.deepEqual(texts(one).slice(0, 1), [PROGRAMS])
  assert.match(said(one)[0]!, /^yes: ls put the names of the programs into the pipe/)
  assert.deepEqual(outs(one).slice(1), ['try 2 of 5, type this line:', '  echo hello | tr a-z A-Z'])
  for (const t of LESSONS[n - 1]!.tries.slice(1)) void printedAll(t.type, b, s)
  assert.deepEqual(JSON.parse(store.kept!), { v: 1, finished: [n] })
  assert.match(texts(run('tutorial', b, [], s).lines).find((r) => r.includes('joining programs'))!, /\(finished\)$/)
  // The lesson's own line doing something else: lesson 12's note, before the folder it goes in was made.
  void printedAll('tutorial 12', b, s)
  void printedAll('tutorial next', b, s)
  void printedAll('rm -r ~/lessons', b, s)
  assert.deepEqual(said(printedAll(LESSONS[11]!.tries[1]!.type, b, s)), [THE_LINE])
  assert.match(texts(run('tutorial hint', b, [], s).lines).at(-1)!, /It needs the line before it, which made the lessons folder\./)
})

test('a shell line still going after its first moment (a slow phone) is judged once it ends, after everything it printed, once', () => {
  const b = consoleAlone()
  // Every read of the clock costs `step` ms: the line's first 30 ms end before the line does (at 10, its last output
  // and its end come in the same turn).
  for (const step of [7, 10, 40]) {
    const s = layered(step)
    void printedAll('tutorial 13', b, s)
    const first = run('ls /bin | wc -l', b, [], s).lines
    assert.deepEqual(said(first), [], `step ${step}: still going, so nothing is said yet`)
    const whole = [...first, ...drain(s)]
    const yes = whole.findIndex(isYes)
    assert.ok(yes > whole.findIndex((l) => l.text === PROGRAMS) && whole.findIndex((l) => l.text === PROGRAMS) >= 0, `step ${step}: the yes after the count\n${texts(whole).join('\n')}`)
    assert.equal(whole.filter(isYes).length, 1, `step ${step}: one yes`)
    assert.deepEqual(outs(whole).slice(-2), ['try 2 of 5, type this line:', '  echo hello | tr a-z A-Z'])
  }
})

const isYes = (l: Line): boolean => l.kind === 'sys' && l.text.startsWith('yes:')
const lessonWords = (l: Line): boolean => isYes(l) || l.text === NOT_YET || l.text === THE_LINE
/** A slow console (each read of its clock costs 40 ms) in lesson 13, with `line` typed and still going. */
function slowLine(b: TerminalBridge, line = 'ls /bin | wc -l'): ReplSession {
  const s = layered(40)
  void printedAll('tutorial 13', b, s)
  assert.deepEqual(said(run(line, b, [], s).lines), [], `${line}: still going`)
  return s
}

test('while a slow shell line runs, an empty Enter, a hint, the list or a line in the language keeps its judgement', () => {
  const b = consoleAlone()
  for (const meanwhile of ['', 'tutorial hint', 'tutorial', 'noir print(1);']) {
    const s = slowLine(b)
    const whole = [...run(meanwhile, b, [], s).lines, ...drain(s)]
    assert.equal(whole.filter(isYes).length, 1, `${JSON.stringify(meanwhile)}: one yes\n${texts(whole).join('\n')}`)
    assert.ok(whole.findIndex(isYes) > whole.findIndex((l) => l.text === PROGRAMS), `${JSON.stringify(meanwhile)}: after the count`)
  }
})

test('a slow shell line is not judged once the lesson moved on, once a line was typed behind it, or after Ctrl+C', () => {
  const b = consoleAlone()
  // The lesson moved on before the line ended: the line answers nothing, not even for the try it now waits on.
  for (const meanwhile of ['tutorial next', 'tutorial stop', 'tutorial 12']) {
    const s = slowLine(b, 'echo hello | tr a-z A-Z')
    const whole = [...run(meanwhile, b, [], s).lines, ...drain(s)]
    assert.ok(!whole.some(lessonWords), `${meanwhile}\n${texts(whole).join('\n')}`)
  }
  // A line typed while an earlier one still runs waits in the terminal behind it, and what shows next is the earlier
  // line's, so neither is judged (no false "not yet" for the lesson's own line), and the lesson still waits on its line.
  {
    const s = slowLine(b, 'seq 10 | grep 1')
    const whole = [...run('ls /bin | wc -l', b, [], s).lines, ...drain(s)]
    assert.deepEqual(outs(whole), ['1', '10', PROGRAMS])
    assert.ok(!whole.some(lessonWords), texts(whole).join('\n'))
    assert.deepEqual(texts(run('tutorial hint', b, [], s).lines).slice(0, 2), ['try 1 of 5, type this line:', '  ls /bin | wc -l'])
    assert.equal(printedAll('ls /bin | wc -l', b, s).filter(isYes).length, 1, 'typed again at the prompt, it is judged')
  }
  // Ctrl+C (the page's interrupt, which the Stop button shares, tells the layer first): the stopped line is never judged.
  {
    const s = slowLine(b)
    s.os!.lineStopped()
    assert.equal(s.os!.system.interrupt(), true)
    const whole = drain(s)
    assert.ok(!whole.some(lessonWords), texts(whole).join('\n'))
  }
})

test('the first line typed in a console still starting up (a slow phone, a disk still loading) is no line behind another: it is judged', async () => {
  const b = consoleAlone()
  const s = layered(40)
  assert.equal(s.os!.system.settled, false, 'the shell is not at its first prompt yet')
  void run('tutorial 13', b, [], s)
  const whole = [...run('ls /bin | wc -l', b, [], s).lines, ...drain(s)]
  assert.equal(whole.filter(isYes).length, 1, texts(whole).join('\n'))
  let release: (bytes: Uint8Array | null) => void = () => {}
  const disk: DiskStore = { load: () => new Promise((done) => { release = done }), save: async () => 'kept', setAside: async () => true }
  const d = layered(7, disk)
  void run('tutorial 13', b, [], d)
  const first = run('ls /bin | wc -l', b, [], d).lines
  assert.deepEqual(said(first), [], 'the disk is still loading, so the line waits')
  release(null)
  for (let i = 0; i < 20; i++) await Promise.resolve()
  const all = [...first, ...drain(d)]
  assert.equal(all.filter(isYes).length, 1, texts(all).join('\n'))
  assert.ok(all.findIndex(isYes) > all.findIndex((l) => l.text === PROGRAMS) && all.some((l) => l.text === PROGRAMS))
})

test('a shell lesson line is judged while a job left in the background still runs', () => {
  const b = consoleAlone()
  const s = layered(7)
  void printedAll('tutorial 13', b, s)
  void run('yes > /dev/null &', b, [], s)
  const os = s.os!
  const lines = [...run('ls /bin | wc -l', b, [], s).lines]
  for (let i = 0; i < 200 && !lines.some(isYes); i++) {
    os.pump(LINE_MS)
    for (let r = os.next(); r !== null; r = os.next()) lines.push(...r.lines)
  }
  assert.equal(lines.filter(isYes).length, 1, texts(lines).join('\n'))
  assert.ok(lines.findIndex(isYes) > lines.findIndex((l) => l.text === PROGRAMS))
  assert.equal(os.system.idle, false, 'the job still runs')
  void run('stop %1', b, [], s)
  void drain(s)
  assert.equal(os.system.idle, true)
})

test('a shell line\'s command is its first word, which ends at a blank, a sign or an =: pet = cat gets the pointer back', () => {
  const b = consoleAlone()
  const s = layered()
  void printedAll('tutorial 14', b, s)
  const lines = printedAll('pet = cat; echo "my pet is a $pet"', b, s)
  assert.deepEqual(texts(lines), ['ash: pet: not found', 'my pet is a ', NOT_YET, `  ${LESSONS[13]!.tries[0]!.type}`])
})

test('a loop typed over several rows is judged as the whole loop', () => {
  const b = consoleAlone()
  const s = layered()
  void printedAll('tutorial 15', b, s)
  // Enter after do: the shell reads the rest of the loop on the next row, then runs it.
  assert.deepEqual(said(run('for n in 1 2 3; do', b, [], s).lines), [])
  const rows = printedAll('echo "number $n"; done', b, s)
  assert.deepEqual(outs(rows).slice(0, 3), ['number 1', 'number 2', 'number 3'])
  assert.equal(rows.filter(isYes).length, 1, texts(rows).join('\n'))
  // Shift+Enter: one line holding row breaks.
  void printedAll('tutorial 15', b, s)
  assert.equal(printedAll('for n in 1 2 3\ndo echo "number $n"\ndone', b, s).filter(isYes).length, 1)
})

test('a check a shell line earned follows the lesson\'s words', () => {
  const b: TerminalBridge = { ...consoleAlone(), progress: { command: (name: string) => (name === 'sh' ? ['Computers: 15 vs DC 13, success'] : []) } as unknown as TerminalBridge['progress'] }
  const s = layered()
  void printedAll('tutorial 13', b, s)
  const lines = printedAll('ls /bin | wc -l', b, s)
  assert.deepEqual(lines.map((l) => l.kind), ['out', 'sys', 'out', 'out', 'out'])
  assert.deepEqual([lines[0]!.text, lines[4]!.text], [PROGRAMS, 'Computers: 15 vs DC 13, success'])
})

test('what the shell lessons say about the console is what it does', () => {
  const b = consoleAlone()
  const s = layered()
  const o = (line: string): string[] => texts(printedAll(line, b, s))
  // Where you are: cd alone goes home, .. is one folder up, and a program is a file.
  void o('cd /usr/share'); void o('cd')
  assert.deepEqual(o('pwd'), ['/home/operator'])
  assert.deepEqual(o('ls /bin/ls'), ['/bin/ls'])
  // Files: > starts a file afresh; rm asks nothing; && runs the next command only when the one before it worked.
  void o('mkdir -p ~/lessons'); void o('echo one > ~/lessons/x'); void o('echo two > ~/lessons/x')
  assert.deepEqual(o('cat ~/lessons/x'), ['two'])
  assert.deepEqual(o('rm ~/lessons/x'), [])
  assert.deepEqual(o('false && echo ran'), [])
  assert.deepEqual(o('true && echo ran'), ['ran'])
  // Programs: dozens of them, each a name ls lists one to a line into a pipe, so wc -l counts the programs;
  // man -k searches the pages' names and one-line summaries only (head's and grep's pages say "count" in their text,
  // yet neither is found, while wc is), and it lists pages that are not programs.
  assert.deepEqual(o('ls /bin | wc -l'), [PROGRAMS])
  assert.ok(Number(PROGRAMS) >= 24, 'dozens of programs')
  assert.deepEqual(o('ls /bin | cat').filter((name) => !o(`test -f /bin/${name} && echo yes`).includes('yes')), [], 'each name is a program file')
  const counts = o('man -k count')
  assert.ok(counts.includes('wc  count the lines, words and bytes of a file'), counts.join('\n'))
  assert.deepEqual(counts.filter((row) => /^(?:head|grep)\s/.test(row)), [], 'pages whose text alone says count are not found')
  assert.match(o('man head').join('\n'), /count/)
  assert.ok(o('man -k file').some((row) => /^files\s/.test(row)), 'files is a page, not a program')
  // ${#name} counts characters, blanks and marks too; unset takes a variable away; * matches any characters.
  assert.deepEqual(o('w="a b."; echo ${#w}'), ['4'])
  assert.deepEqual(o('w=x; unset w; echo "[$w]"'), ['[]'])
  void o('mkdir -p ~/lessons/glob'); void o('echo > ~/lessons/glob/ca-1.x')
  assert.deepEqual(o('echo ~/lessons/glob/ca*'), ['/home/operator/lessons/glob/ca-1.x'])
  void o('rm -r ~/lessons/glob')
  // >> adds a line; one > empties the file first.
  void o("echo 'a' > ~/lessons/x"); void o("echo 'b' > ~/lessons/x")
  assert.deepEqual(o('cat ~/lessons/x'), ['b'])
  void o('rm ~/lessons/x')
  assert.match(o('man wc').join('\n'), /^NAME\n\s+wc - count/)
  // Names: a variable lasts until it is set again; $(( )) is whole numbers.
  void o('pet=cat'); void o('echo x')
  assert.deepEqual(o('echo $pet'), ['cat'])
  void o('pet=dog')
  assert.deepEqual(o('echo $pet'), ['dog'])
  assert.deepEqual(o('echo $((7 / 2))'), ['3'])
  // A # at the start of a word begins a note the shell skips.
  assert.deepEqual(o('echo #!/bin/sh'), [''])
  // A script: its path alone is refused until it is marked to run, sh runs it anyway, and one in ~/bin runs by its name.
  void o("printf '#!/bin/sh\\necho hi\\n' > ~/lessons/s")
  assert.match(o('~/lessons/s').join('\n'), /permission denied/)
  assert.deepEqual(o('sh ~/lessons/s'), ['hi'])
  void o('mkdir -p ~/bin'); void o("printf '#!/bin/sh\\necho from bin\\n' > ~/bin/lessonprobe"); void o('chmod +x ~/bin/lessonprobe')
  assert.deepEqual(o('lessonprobe'), ['from bin'])
  assert.match(o('ls -l ~/bin/lessonprobe')[0]!, /^-rwx\S* root /, 'the first rwx is the owner\'s, and you are root at the prompt')
  // Each lesson-made file is under ~/lessons, and no shell lesson writes, moves or removes anything outside it.
  for (const n of SHELL) {
    for (const t of LESSONS[n - 1]!.tries) {
      for (const m of t.type.matchAll(/(?:>>?|\brm\b(?: -\w+)?|\bchmod \+x|\bmkdir(?: -p)?)\s+(\S+)/g)) {
        assert.match(m[1]!.replace(/;$/, ''), /^~\/lessons(?:\/|$)|^\/bin\/x$/, `${t.type}: touches only ~/lessons (or tries /bin, which refuses)`)
      }
    }
  }
})

test('a program added to /bin later leaves every lesson true: the lines that read /bin as a whole hold for a bigger /bin', () => {
  // The tries that read /bin itself (not one named program in it) are found by their lines, and each is held to what
  // the console prints today and to what it would print with more programs in /bin: one more name that starts with ca,
  // a count past a hundred.
  const reads = LESSONS.flatMap((l) => l.tries).filter((t) => /(?:^|[\s|;$(])ls \/bin(?:\s|$|\))|\/bin\/\w*\*/.test(t.type))
  assert.deepEqual(reads.map((t) => t.type), ['ls /bin | wc -l', 'echo "there are $(ls /bin | wc -l) programs"', 'for f in /bin/ca*; do echo $f; done'])
  for (const t of reads) assert.equal(t.out, undefined, `${t.type}: no exact output, which a new program would change`)
  const o = (...text: string[]): Line[] => text.map((x) => ({ kind: 'out', text: x }))
  const [count, sentence, names] = reads as [Try, Try, Try]
  assert.equal(passes(count, count.type, o('104')), true)
  assert.equal(passes(count, count.type, o('0')), false, 'an empty /bin is no count of programs')
  assert.equal(passes(count, count.type, o('104', '5')), false)
  assert.equal(passes(sentence, sentence.type, o('there are 104 programs')), true)
  assert.equal(passes(sentence, sentence.type, o('there are  programs')), false)
  assert.equal(passes(names, names.type, o('/bin/cal', '/bin/cap', '/bin/cat')), true, 'another name that starts with ca')
  assert.equal(passes(names, names.type, o('/bin/cal', '/bin/cat', '/bin/cns')), false, 'only names that start with ca')
  assert.equal(passes(names, names.type, o('/bin/cal')), false, 'cal and cat, as the lesson says')
  assert.equal(passes(names, names.type, o('/bin/ca*')), false, 'no name matched: the shell leaves the word as it is')
  // And today, on the console: the sorted names that start with ca, cal and cat among them.
  const b = consoleAlone()
  const s = layered()
  const today = outs(printedAll(names.type, b, s))
  assert.deepEqual(today, [...today].sort(), 'in a to z order')
  assert.ok(today.includes('/bin/cal') && today.includes('/bin/cat'), today.join('\n'))
})

test('what the lessons say about what is kept: the home folder outlives a reload, /tmp does not', async () => {
  let saved: Uint8Array | null = null
  const disk: DiskStore = { load: async () => saved, save: async (image) => { saved = image.slice(); return 'kept' }, setAside: async () => true }
  const ticks = async () => { for (let i = 0; i < 20; i++) await Promise.resolve() }
  const b = consoleAlone()
  const s = layered(0, disk)
  await ticks(); void drain(s)
  void printedAll('mkdir -p ~/lessons', b, s)
  void printedAll('echo kept > ~/lessons/k', b, s)
  void printedAll('echo gone > /tmp/k', b, s)
  await s.os!.save({ now: true })
  const next = layered(0, disk)
  await ticks(); void drain(next)
  assert.deepEqual(texts(printedAll('cat ~/lessons/k', b, next)), ['kept'])
  assert.deepEqual(texts(printedAll('cat /tmp/k', b, next)), ['cat: /tmp/k: no such file or directory'])
})
